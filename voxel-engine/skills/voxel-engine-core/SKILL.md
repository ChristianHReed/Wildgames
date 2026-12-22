---
name: voxel-engine-core
description: Build or extend Christian's box-voxel engine core (one world grid, 4 m chunks, greedy boxes, per-plane face merging, hidden-face and seam culling, smooth shells that break like voxels, LOD rings, lighting look, perf).
---

# Voxel engine core

How the core of the Wildgames voxel engine works, so it can be rebuilt, extended or ported to another game. The reference code lives in `ChristianHReed/Wildgames`, folder `voxel-engine/`: `voxelcore.ts` (box voxels), `shellcore.ts` (smooth things that break like voxels), `farm/world.ts` (chunks and edits), `farm/lod.ts` (detail rings), `farm/viewer.ts` (WebGL2 renderer). Read those files before changing them; they are the source of truth. `voxel-engine/PERFORMANCE_GUIDE.md` has the measured numbers.

Units are metres, y is up, colours are 0..1 floats (sRGB in, linear in shaders). "Cell" = one cube of the world grid.

Companion skills: **voxel-nature-and-water** (terrain, trees, crops, wind, water) and **voxel-assets-and-tools** (how each thing is authored: house, truck, props, tools, weapons).

## The rules that never change

1. **One kind of voxel.** Ground, buildings, trees, vehicles, crops and every player-placed block are boxes of whole cells on **one world grid**. Never add a separate "world voxel" and "player voxel" type.
2. **The cell is the minimum piece size**: 10 cm (default), 20 cm or 40 cm. Changing it rebuilds the world and replays the player's edits (keep an edit log in metres).
3. **Boxes, not fixed cubes ("stretch blocks").** Merge cells greedily into the biggest one-colour boxes; split only where something cuts. A plank is one box.
4. **Smooth look, voxel logic.** Authored things draw as their smooth triangles while whole; their cells exist on the grid for walking, aiming and cutting. A break cuts the smooth surface with the grid region and closes the cut with flat caps. Only ground and placed blocks draw as plain cubes.
5. **Fall whole, break on landing.** Never burst things into a cloud of cubes.
6. **Deterministic.** Seeded RNG and world-space noise only, so every client gets the same scene and the same hole.
7. **Drawing changes with distance; gameplay never does.** Walking, aiming, breaking and water always use the full-detail grid.

## Data formats

- Input triangles: flat list, **6 floats a vertex** `x,y,z,r,g,b`. Indexed meshes are expanded.
- Output triangles: **7 floats a vertex** `x,y,z,r,g,b,a` (28 bytes). No normals: the fragment shader takes `normalize(cross(dFdx(p), dFdy(p)))`.
- Alpha is a flag channel: `1` still; `2+h` swaying stalk; `20+h` swaying leaf (h = metres above ground, ≤15); `+40` smooth thing (skip per-cell shading); `+100·ring` LOD ring. The vertex shader peels them off in that order (ring first, then 40, then sway).
- `Placement = { x, y, z, yaw, scale? }`: yaw about y, then uniform scale.
- `Model = { u, ox, oy, oz, nx, ny, nz, boxes, surface, cubes }`; `Box = { x0,y0,z0,x1,y1,z1,c }` in cube coords, end-exclusive. Cell index is `(y*nz + z)*nx + x` (y-major, so growing a chunk upward is a plain copy).
- Colour key: `encode(r,g,b,steps)` packs into one int (0 = empty). The farm uses **steps = 15** so greens and golds stay distinct while near-equal colours still merge.

## voxelcore: cells → boxes → faces

**voxelize(tris, u, opts)**: sample each triangle on a barycentric lattice with spacing `u*0.4` (no sample cap), give each cell its **majority colour** (vote counter: same colour +1, different −1, replace at 0), then `fromCells`. `solid: true` fills each column between its lowest and highest cube with the top colour × 0.82. Fixed `origin`/`dims` so variants line up on the world grid. Pull authored boxes in by 1 mm (EPS) on every side so 0 to 0.3 m fills exactly 3 cells of 10 cm.

**fromCells(cells, u, origin, dims)**: greedy merge, along **x, then z, then y**, into boxes of one colour. Used for terrain, chunks, edited voxels and tools painted cell by cell.

**faces(model, boxes, out, at, alpha, steps, beyond)** is the mesher. Keep all of this:
1. **Air flood that skips the easy part.** Per column, every cell above the highest solid is air immediately. Seed the flood only from the grid's open sides, the bottom layer, and empty cells beside a column's air (below a neighbour column's top). Then flood. Sealed hollows are not air, so their faces are never built. This was ~7× faster than a full flood.
2. For each box, each of 6 faces, each cell on that face: emit it only if the cell on the other side is open air. If that cell is **outside the grid**, ask `beyond(i,j,k)`; the world answers from the neighbouring chunk. No `beyond` = outside is air. Seam faces were 48% of ground triangles before this.
3. Skip the bottom face at y index 0 (never seen).
4. **Group open cell faces by plane** (axis, side, layer), then merge each plane into the **fewest one-colour rectangles across box edges** (run along a, grow along b). A flat field of one colour is one quad however many boxes made it.
5. Wind every quad **counter-clockwise from outside** (reverse corner order on minus faces) so back faces cull.
6. A quad stays one quad however big. Never pre-tile.

**Shapes (slopes, corners, bevels)**: `shapeAt(rules, x, y, z)` says how a cube's top is drawn. Each top corner stands at its own height in sixteenths of a cube (`LEVELS` = 16): 0 is the cube's bottom, 16 its top, up to 32 where a smoothed step is filled in; a code packs the four corners (x0,z0) (x1,z0) (x1,z1) (x0,z1), 6 bits each (`cornerOf(code, k)`), and `CUBE_CODE` (all 16) is a plain cube. Stepped rule (no `rules.ground`) per corner, over the 4 columns round it: anything solid one layer up → full (never dig under a higher neighbour); else a column open at y but solid at y−1 (a one-cube step) → down; else a column open at y and y−1 (a cliff) → half (bevel, `bevel: false` turns it off); else full. Only cubes `rules.can` allows are shaped (the world: natural ground below the column's original height `Chunk.top0`, occupancy 1, so placed blocks stay square). The shape is worked out from neighbours only: no memory per cube, it updates itself after an edit, and cubes meeting at a corner always agree (no cracks). Collision, picking and breaking use the whole cube; the walker moves its feet and eye onto the drawn ground (`World.surfaceY`, `Player.sink`, `footY`).

**Smooth ground** (`rules.ground(x, z)` = the ground's top in cubes, `reach`, `fill`): each corner stands at a binomial-weighted average of the ground's height over `reach` columns each way (`smoothGround`; the world uses ~60 cm, `World.reach`), rounded to sixteenths, so terraces of one-cube steps become an even hillside and staircase outlines curve. It stays watertight: every smoothed column at a corner shares one height held between (highest top − 1) and (lowest top, +1 where `fill` lets that column rise), so no plain cube under a top pokes out; it never digs under a higher neighbour; where no shared height fits (a cliff) each column keeps to its own cube and the side shows. `fill` (the world: only columns still at their first top `Chunk.top0`) keeps dug holes as holes. Sides are drawn only where a cube stands above what is next door (a filled-in neighbour hides a side's foot), and `faces` skips a plain cube's face that a filled cube below the cell in front covers. `shapeFaces` merges cells whose tops lie in one plane (flats and even slopes) along x, else z. The world precomputes each chunk's averages (`rules.average`, two separable passes). Cost on the home isle (10 cm): about +15% ground triangles and +1 s build for the whole isle. `Scene.smooth = false` or `?smooth=0` goes back to 45° steps. Author natural heights on the world's own grid (home isle: 10 cm, `qu(h, 0.1)`): a ground quantised coarser than the grid makes two-cube steps whose corners are pinned and crease.
- `shapeCodes(model, boxes, rules)` looks only at the top layer of each box and returns `{ code (code+1 per cube, 0 = cube), col, n }`.
- `faces(..., beyond, shapes)`: a shaped cube's own top and sides are skipped; a face looking into a shaped cube is drawn when that cube's side is lowered there; the face under a shaped cube stays hidden. `shapes.beyond(x,y,z)` gives a neighbouring chunk's codes at the seams.
- `shapeFaces(model, shapes, solid, out)`: top = 2 triangles split along the diagonal whose ends are level (the higher one), else the one that bends least, so a wedge is one plane and a corner is a flat part plus a slope; sides run from what is next door (its bottom when open, its top or shaped top when solid) up to the corners. Tops that are the same all along x (or z) merge with same-shape same-colour neighbours in that row. Cost on the island (20 cm): +6% voxel triangles, +0.2 s build.
- Coarse rings shape their ground too (a coarse cell is ground when its middle is under `heightAt`), then move every corner within ¾ of a coarse cell of the fine ground height onto it, so rings meet without steps.
- `Scene.slopes = false` or `?slopes=0` turns shapes off.

**carve(boxes, region)** cuts a block out in place: each touched box splits into up to 6 boxes round the cut (x sides full height/depth, then z sides, then y caps). Returns the removed boxes to throw as debris. **blow(model, boxes, seed, k, hash)** picks the highest of 3 hashed surface cells and carves a hashed box, so the same `(seed, k)` always makes the same hole.

**Debris**: simple bouncing boxes (gravity 11, bounce ×0.4 when |vy| ≥ 1.2, else rest; in water slow ×0.2 and sink; shrink over the last 0.8 s). `throwBoxes` splits big removed boxes into ≤3 pieces per axis and keeps `want` of them, scaling up the kept ones.

## World: chunks and edits (`farm/world.ts`)

- World is cut into **4 m square chunks** (40×40 cells at 10 cm). Height is the chunk's tallest thing + 3 cells headroom (world y from −0.8 to 10.4 m). One mesh and one draw call per chunk.
- Each chunk holds: its `Model` and boxes, one **occupancy byte per cell** (0 air, 1 solid voxel, 2 walk-through voxel, 3 solid smooth thing, 4 walk-through smooth thing such as crops), its smooth things, a bounding box grown to fit anything leaning over its edge, and one GPU buffer with **voxel faces first, smooth triangles after**.
- Build order at load: (1) a breakable shell per thing copy, cells not voxelized yet; (2) copies that land identically on the grid (key = part, yaw, scale, sub-cell offset, size) share one voxelization; (3) fill ground columns from the height/colour functions, add non-smooth objects, merge to boxes; (4) mesh all chunks **after** all exist so `beyond` works; (5) attach each smooth thing to the chunk under its origin; (6) fill water, replay edits; (7) build the coarse AO occupancy texture.
- **One edit operation** (`apply(region, key)`): for every chunk the region touches, `carve` it out, then if placing push one new box of the colour (and grow the chunk upward if needed). Never dig the bottom layer. Re-mesh touched chunks, plus the neighbour when the edit reaches a chunk edge (its seam faces change). Then refresh AO for the region, cut smooth things (`breakThings`), wake water (break) or displace water (place).
- **Snap and stretch.** Raycast to a cell face (DDA, 7 m). A tap places one cell or breaks a ~30 cm cube. Hold, then look around: the piece stretches across the hit face in whole cells; depth (wheel, Q/E, −/+) sets how far out (or in when breaking). 1×1 face + depth 12 = rod; wide face + depth 1 = plate. Preview with a thin outline (white when breaking). Every tap or click acts **where the finger or cursor is**, never screen centre; desktop has no pointer lock (drag to look).
- Refuse a place that would trap the player's body.

## shellcore: smooth things that break like voxels

- `shellOf(tris6, smin, vol?, hid?)`: the surface is cut by a grid of cubes **8× smin** (three halvings above the smallest piece). Each piece keeps the real clipped triangles inside it.
- A blow splits big pieces near it into eight, again and again down to `smin`, and knocks off the smallest ones inside (`blowIn(lo, hi, inside)` for any shape). Near a blow pieces are small, far away they stay big.
- The inside is found lazily (`prepare` / first hit): flood the air round the skin on a grid of tiny cubes **⅓ of smin** (2 or 1 for big things, keeping the grid under 2.5 M cubes). Built things pass `vol` (a list of boxes, cylinders, ellipsoids) instead, so rooms and wall cavities stay hollow.
- Cuts are closed with flat **caps** where solid stuff meets a knocked-out cube, coloured from what was cut.
- `collapse()` takes off everything no longer joined to the ground; `fallCaps` holds the faces that close that cut.
- `hid` flags triangles nobody sees while whole (studs, backs of boards); they draw only near a hole once broken.
- A kind made of several parts (house walls + roof, birch bark + leaves) is **one shell**, so the roof stays held up.
- `stuffNear(x,y,z,r)`: 0 nothing, 1 something still here (a hit), 2 only cut-away stuff. Use it to aim and to clear occupancy cells after a cut.

**Flying pieces (`Chunks`)**: `drop(pieces, at, cluster, spin, caps)` lets a cut-off part fall as **one rigid lump** with its cut faces, tipping over; where it hits the ground it breaks into parts about `cluster` across (knocked-out bits: 2·smin; a falling top: max(0.3, 4·smin)). Bigger bits may break again on a hard landing (two generations). `topple(tris, bottom, top)` makes a cut stalk fall over on its foot and lie down. Pieces bounce, sink in water and fade. Cut things lie ~15 s to be gathered, rubble ~12 s. Phone budgets: ~1500 flying pieces, ~30k debris triangles, a per-frame throw budget shared between everything hit that frame.

## Detail rings (`farm/lod.ts`)

- `RING = 7.62` m (25 ft), `GROW = 1.25`: ring cell = `u * 1.25^ring` (10 cm grid: 10, 12.5, 15.6, 19.5, 24.4 cm …).
- Full detail out to `Scene.detail` metres (default **12**, `?detail=`), then ring = `floor((flat distance from player to the nearest point of the chunk's square − detail) / 7.62)`, kept while within **1 m** of the edge (hysteresis).
- All coarse grids share **one world origin** so neighbouring chunks line up.
- Grid voxels: a coarse cell is solid if any fine cell's middle falls in it, coloured by the highest; mesh with `faces`.
- Smooth things by mean triangle area: **< 0.004 m²** (wheat, grass, flowers, vines, straw) → coarse voxels; uncut crops sample each stalk's line instead of its triangles; drop a coarse cell covered less than **15%** of a face (lone flowers fade by ~20 m, dense wheat stays solid). Bigger shapes → keep triangles, **snap corners to the ring grid**, drop collapsed triangles. **≤ 400 triangles** (a fence segment) → draw as is.
- Write `+100·ring` into alpha. Rebuild changed-ring chunks nearest first, ~4 ms a frame. `?lod=0` turns rings off.

## Rendering look (`farm/viewer.ts`, WebGL2)

Target: shader-style voxel renders with warm sun, soft shadows, AO, big clouds, haze, filmic tone. All lighting in linear light. Full GLSL is in `references/shaders.md` next to this file (or in `viewer.ts`).

- Sun: `SUN = vec3(1.0, 0.86, 0.68) * 2.7`, direction `normalize(0.55, 0.75, 0.38)`.
- **Soft shadows**: one shadow map covering 104 m round the player, 12 Poisson taps (radius 2.2 texels), normal offset 0.04, bias 0.0006. Redraw only after an edit, when the player walks 8 m from its centre, or at most every 0.4 s while rings change.
- **Ambient**: sky `mix(0.30,0.40,0.55 → 0.45,0.62,0.95)` by normal y, plus warm bounce `0.32,0.27,0.18` from below; both occluded by a **coarse 3D occupancy texture** (≥20 cm a cell, sub-box re-uploaded on edit). AO = 4 side taps + centre; sky visibility = 3 taps up and out. `lit = base*(SUN*ndl*shadow + (sky*skyVis + bounce)*ao*0.78)`.
- **Per-cell shade**: hash the cell coordinate (`floor((p - origin)/cell - n*0.5)`) for brightness 0.84–1.12 and a slight warm tint, so surfaces read as textured. Smooth things skip it.
- **Sky**: gradient (horizon `0.70,0.80,0.94·1.25` → zenith `0.16,0.36,0.86`), sun glow `pow(s,6)*0.45 + pow(s,48)*0.8`, drifting domain-warped fbm clouds lit brighter on the sun side.
- **Haze**: `f = 1 - exp(-d*0.0035 - d²*0.000035)`, less with height, toward the sky colour of that direction, max 0.9, then whole from 70% to 100% of the view distance `uFar` (`Scene.view`, default 320 m, `?view=`). Chunks past it are not drawn while walking.
- **Under the sea** (`underwater()`, scenes with `sea`): along the part of the sight line under the water line plus 0.7 × depth, `k = (path + 0.7·depth) / clear` (`sea.clear`, default 9 m): colour × `exp(-(1.1, 0.32, 0.24)·k)` (red goes first), then toward deep water `(0.004, 0.085, 0.10)` by `1 - exp(-1.3k)`. The sea surface's alpha drops to 0.4 head on (0.96 glancing) so the shallows are clear and the bed carries the depth. Chunks wholly below `waterY − 4·clear` are not drawn from above the water. Past the world the sea bed falls from `floorY` to `waterY − sea.deep` (40 m) over `sea.shelf` (160 m), as a grid of ~8 m squares, then lies flat.
- **Filmic**: slight desaturation (0.96), ×0.56 exposure, ACES-style curve, then gamma 1/2.2.
- Draw: view-cull chunk boxes, sort **nearest first**, voxels with **back-face culling on**, smooth triangles two-sided (authored models aren't wound consistently). **Occlusion query per chunk**: a chunk that drew nothing is hidden next frame and only its box (grown 0.5 m) is tested, colour and depth writes off. Never wait for results; forget "hidden" when a chunk leaves view; always draw a chunk the eye is in or beside. `?occl=0` disables.
- Cap canvas at **2× device pixels** (iPhones are 3×). `?scale=` lowers further.

## Performance rules

1. Only re-mesh chunks an edit touches (5–8 ms per 4 m chunk at 10 cm).
2. Lazy everything: smooth things' cells are voxelized per chunk when first needed or warmed within **12 m** of the player at ~3 ms a frame; big shells' insides are prepared one per 50 ms after load; holding a tool warms the nearest tree/crop.
3. Don't keep CPU copies of meshes the GPU has; re-place untouched things from their shared shape when needed.
4. Every background job gets a 3–4 ms slice a frame, nearest first.
5. Measure with `npm run stats` and `npm run sizes` before and after. Results so far: the 144 m farm went from 4.0 M full-detail triangles to ~150–166k in view.
6. Known open items: draw calls grow with map size (batch far chunks), LOD meshing on the main thread (move to a worker), unindexed 28-byte vertices (index + pack colour → 16 bytes), occupancy as bytes (→ bitset).

## Scenes (more than one map)

- A World is built from a **scene** (`farm/scene.ts`): `half` (ground runs ±half, whole 4 m chunks), `ymin`/`ymax` (grid bottom and top; y = 0 must stay on a grid line), `waterY`, `heightAt`, `groundColor`, `kinds()`, `sway` colour lists, and optionally `pondArea` (cellular water filled below the water line at load), `pools` (basins filled with cellular water, `[x0,y0,z0,x1,y1,z1,round]`), `sea` (an endless sea, see the nature skill), `haze` (1 = the farm's), `spawn`, `orbit`, `sizes` (a size button, the farm's).
- `useScene(scene)` (world.ts) picks the scene the next World is built from; nothing else in the engine may import a scene's height or colour functions directly. The viewer is `start(scene)` (`farm/viewer.ts`); each page is a tiny entry (`farm/app.ts`, `island/app.ts`) that build.mjs bundles into its own `index.html`. Add a page by adding an entry and a line to the `pages` list in build.mjs.
- `smoothKinds(kinds)` (farm-scene.ts) is the last step of every scene's `kinds()`: everything smooth, multi-part kinds one shell.
- Shared GLSL: `uHaze` scales the haze; outside the shadow map a surface counts as lit (no stripes at the edge of the 104 m map over open sea).
- Built shells with thousands of pieces (stone houses: ~4000) cost 60 to 400 ms to prepare on a desktop; `builtOf` looks each smallest cube's bucket up once and tests its middle first. Watch this on a phone when adding big built things: `World.warm()` prepares them one per 50 ms after load.

Scene options for big maps (island v2, 232 m): `floor` (the grid a page opens at: 0.2 on the island; at 10 cm the ground alone is ~190 MB of cells), `aoCell` (0.4 m AO cells: the AO grid spans the whole world), `innerOf(x, z)` (the colours under the top cell in 0.6 m strata, by material: few lists so whole hills merge into big boxes; this halved the island's boxes), `dry` (world triangles drawn depth-only just before the sea, so it doesn't show inside floating hulls), `bikes` (bicycles to ride).

Night and lamps: `uDay` (1 day, 0 night; N key or the 🌙 button, `?night=1`) scales the sun (to a dim blue moon), sky, ambient, water and exposure; stars and a moon in the sky. Lamps come from `Part.fit.lights` (`farm/fittings.ts`): each is a point plus the box it lights; the fragment shader adds the 16 nearest to the eye only inside their boxes (no light through walls), each in its own colour (`rgb`, default honey); a `night` light (a street lamp) is off by day. A game adds its own lights (`Game.lights()`: fires, lanterns). Lamp glass painted `LAMP` glows; any colour marked with `glow()` (+2 always lit, +4 lit at night only) is drawn as light. `Game.glows()` adds soft round glowing points (8 floats: x y z, size m, rgb, strength) in an additive point-sprite pass after the glass (fireflies, halos); the viewer adds a halo round every night lamp. `Game.seaGlow()` gives up to 24 stirred places (x z strength radius) where the water pass adds sparkling bioluminescence. Glass painted `GLASS` (or the farm's old pane colour) is split out of each chunk mesh when it is shown and drawn in a blended pass after the water (`GLASS_FS`: Fresnel sky reflection, warm glow at night).

Doors (`Part.fit.doors`) are not in the building's mesh: the World keeps them (`world.doors`), the viewer draws them all as one small mesh made again only while one swings; a shut door makes its cells solid (occupancy 3), an open one clears them. Doors have their own action button (`game.ts` `wayHere`, `world.doorNear`; a door the game draws itself is hung with `world.hang`), never a tap; a tap that first meets a bike within 3.5 m rides it (`useThing`). Detail rings stop at ~1 m cells (past that far hills melted into blobs).

## Working in the repo

- `cd voxel-engine && npm install && npm run build` after every engine change; commit the built `index.html` and `dist/` (GitHub Pages serves `/Wildgames/voxel-engine/`). There is no CI.
- Screenshots: Playwright with the preinstalled Chromium (SwiftShader: `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). Both pages: `index.html` (farm) and `island/index.html`. After a scripted `world.breakRegion`, call `__farm.sync()` or GPU meshes won't update. Tap-timing tests need a longer window in SwiftShader.
- Test hooks on `window.__farm`: `cut`, `water(n)`, `sync`. URL switches: `?floor=0.2`, `?view=orbit`, `?farm=1|1.5|2|3`, `?lod=0`, `?occl=0`, `?scale=`.
- Christian tests on iPhone/iPad: touch controls and phone budgets matter. One PR per step; update `ASSET_RULES.md` / `PERFORMANCE_GUIDE.md` when rules or perf techniques change.
