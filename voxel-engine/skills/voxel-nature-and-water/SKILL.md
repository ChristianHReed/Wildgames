---
name: voxel-nature-and-water
description: Make nature and water for Christian's voxel engine: terrain and ground colour, spruce/oak/birch trees, single-stalk wheat, meadow grass and flowers, melon vines, wind sway, and flowing cellular water with its shader.
---

# Voxel nature and water

How the land, plants and water of the Wildgames voxel engine are made, so new nature looks and behaves the same. Reference code in `ChristianHReed/Wildgames/voxel-engine/`: `farm/farm-scene.ts` (terrain, trees, crops, layout, palette, `SWAY`), `farm/stalks.ts` (cutting single stalks), `farm/water.ts` (fluid), `farm/viewer.ts` (`VS` wind, `WATER_FS`), `farm/world.ts` (`markSway`). Read them before changing anything.

Units metres, y up, hex colours sRGB. Every random choice is a **seeded RNG** (mulberry32-style `rng(seed)`) or **world-space value noise**, so the scene is identical every run and neighbouring patches join up.

Companion skills: **voxel-engine-core** (grid, meshing, shells, LOD, lighting) and **voxel-assets-and-tools** (authoring primitives, buildings, tools).

## How plants are authored

- Each kind is a triangle list (6 floats a vertex) built with the `Tris` helpers: `tri`, `quad`, `box`, `obox`, `cylinder`, `tube(a,b,ra,rb,seg)` (any direction), `prism(a,b,ra,rb,spin,cap)` (3-sided, for stalks and vines), `cone(…, rnd)` (ragged radius), `ellipsoid(…, col(lat,lon))` (colour per facet).
- A kind is a list of **parts**: `solid` (fill inside) or shell, `soft` (walk through, still cuttable: crops), `detail` (voxelize cell size, whole number of grid cells: **foliage at 20 cm**), `maxFloor` (only on fine grids: meadow only at 10 cm), `stalks` (list of single stalks).
- Everything is a **smooth thing**: drawn as its triangles, cut like voxels (see engine skill). Author once, place many: random yaw, **scale 0.85–1.2**, **sunk 5 cm** into the ground. Crops reuse a handful of 2×2 m patches across many places (fields turn patches only by 0 or 180° so rows stay aligned).

## Terrain and ground

- The ground is a **height function and colour function written straight into the grid**, not a model. Height steps are **20 cm** (`GU`).
- The grid ground is **drawn smooth**: each top corner follows a soft average of the ground's height (~60 cm round), so one-cube terraces become an even hillside (voxelcore `shapeAt` with `rules.ground`, see the core skill; `?smooth=0` gives the older 45° wedges and bevels). Gentle hills read as smooth land; drops of three cubes or more stay as cliffs. Author heights for that: a hillside should change by at most one grid cell per cell to come out smooth, a quay or cliff by two or more to keep a hard edge. Things stand on the cube tops, up to one cell above the drawn slope on its low side: sink trunks and posts 0.1–0.2 m into a slope.
- Yard and fields are flat at y = 0. Forest ground rises: `round(noise(x·0.18, z·0.18) · 2.4 · edge)` steps, where `edge` ramps 0→1 over 4 m in from the forest edge.
- Pond bed: shelving 1, 2, then 3 steps deep (20/40/60 cm) toward the middle (`dp < r−1.2` → −3, `< r−0.5` → −2, else −1). Water line `WATER_Y = −0.06`.
- Colours: grass `#6aa84f` / `#5b9a43` (noise < 0.38) / `#7bb85a` (> 0.68) from `noise(x·0.25, z·0.25)`; fields alternate 30 cm rows of soil `#6b4a2f` and furrow `#553a24`; dirt track `#a4895f` 1.9 m wide along a polyline; gravel pad `#9a9384` where vehicles park; sand `#cdb57d` within 0.6 m of water; pond bed sand / dark sand `#b39a63` / pebble `#8f8a7c` by `noise(x·2.2)`.
- Value noise: hash `fract(sin(i·127.1 + j·311.7 + seed·74.7)·43758.5453)` at integer corners, smoothstep-blended.
- Built on the island: a hill, rock outcrops, cliffs, a sea (see below). Planned, not built: snowy mountains on the horizon. Visual target is Christian's inspiration shots: warm sun, clear turquoise water, organic twisted birches, dense wheat, flower meadows, snowy peaks, Mediterranean stone.

## Trees (foliage voxelized at 20 cm)

Forests: minimum spacing 2.3 m (dense) to 2.9 m, or a jittered 3 m grid with 15% empty. Mix ≈ 48% spruce, 30% birch, 22% oak. A few hero trees by hand (yard shade tree, birches by the water). Keep yards, tracks, ponds and fields clear.

**Spruce** (`spruce(seed, tall)`): trunk cylinder radius 0.17, 1.6·tall high, colour `#6b4a2e`. **8 tiers**: tier i, f = i/8, at y = 1.1·tall + f·(H − 2.3·tall), radius (1.6·(1−f) + 0.28)·(0.88..1.12)·tall, height (1.5 − 0.45f)·tall, 8 segments, ragged radius 0.75–1.25 per branch, colour randomly `#22472c` / `#2b5634` / `#1b3a25`. Tip cone r 0.3, h 1.4·tall `#3b6a3a`. H = 7.4·tall. One solid part, detail 0.2.

**Oak** (`oak(seed)`): trunk r 0.26, 2.4 m; one side-branch box; main crown ellipsoid 1.7 × 1.35 × 1.6 at y 3.2 (14 seg) plus **4 lobes** (0.9–1.2 × 0.8 at 0.9–1.3 m out, y 2.8–3.7). Colour per facet by latitude band, lighter on top and darker underneath: lat < 0.3 → `#6aa646` or `#5c9c3c` (by longitude), < 0.65 → `#4f8f3a`, else `#3f7a30`.

**Birch** (`birch(seed, stems)`, 1–3 stems): each stem starts near the origin at y −0.2, leaning out (multi-stem lean 0.22–0.37, single 0.06–0.18) and **wanders**: 13–16 segments of ~0.42 m, each turning ±0.15 in x/z, never flatter than ~40° from vertical (if dir.y < 0.65, pull it up). Tube radius tapers 0.10 → 0.04. Bark `#ece8dc`, 25% grey `#bdb9ad`, **black marks** `#2b2b2b` (a short tube 1.2 cm proud, 9 cm long) on ~45% of segments. In the upper 55%, 55% of segments sprout a grey branch 0.4–0.9 m ending in a **leaf cluster**: an ellipsoid (s, 0.75s, s) plus two smaller ones below; cluster size 0.30–0.48, a bigger one (0.45–0.6) at each stem tip. Leaves `#97bf4e` 35%, `#b4c85a` 27%, `#78a944` 28%, gold `#d6b847` 10%. Two parts: bark (shell, cut at the world grid) and leaves (solid, detail 0.2); one shell for both so leaves stay held up.

## Crops of single stalks

Every stalk is its own object `{from, to, base, top}` (its triangle range and the line it stands on), so a cut works stalk by stalk.

**Wheat** (`wheatPatch(cx, cz)`): 2 × 2 m, 16 × 16 cells, row 0 left empty (**tramlines every 2 m**), one or two stalks a cell (55% two) ≈ **50/m²**. Height `0.78 + noise(wx·0.6)·0.32 ± 0.06`; 1.5% are 0.3 shorter, 6% are 0.1 taller. Lean 4–11 cm in a noise-driven direction. Stem: prism radius 9 → 7 mm, `#b9a04a` (30% `#8e8a3e`). Ear: prism 15 → 7 mm, 13–19 cm long, capped; colour from `noise(wx·2.5)` among `#c99a36 #d3a53a #e3bb4f #efd27c`, unripe `#b8b35a` in low-noise patches. **13 triangles a stalk.** Part: solid, soft.

**Meadow** (`meadowPatch`): 2 × 2 m on a 10 cm grid of spots, only on open meadow ground. Per spot: tuft probability `0.06 + 0.22·m` (m = `noise(·0.35)`), flower probability `0.24·fl²` (fl = `noise(·0.8)`).
- Tuft: 3–5 blades fanning out, 12–49 cm; each blade is **two crossed tapering strips (4 triangles)** bending to a leaning tip. Greens `#5fa03c #4c8c33 #7ab44d #93c25c`.
- Flower: prism stem 6 → 5 mm `#4c8c33`, 20–48 cm, then **five petals** (each a point between two notches, tilted 0.25) round an **eye** (a short prism). Colours in **drifts** chosen by low-frequency hue noise (`·0.18`): daisy `#f5f2e6`, buttercup `#f3cd30`, poppy `#d9412c`, clover `#a46fd2` (smaller), cornflower `#5b7ddb`, pink `#e98bb6`; eye `#f0b51e` for daisy/cornflower, `#3d2c1c` for the rest.
- Part: shell, soft, `maxFloor 0.1`.

**Watermelons** (`melonPatch`): 2 × 2 m, **two plants from one root each** (root crown cone). Each root sends 5–7 vines wandering in **10 cm steps** (turn ±0.35 a step, 6–11 steps, prism radius 8 mm tapering). Every other step a **lobed leaf** on a short stalk (five lobes at 0.55 rad apart, middle longest, tipped up; `#4e9a34` / `#3b7f28`), 7% a yellow flower `#f2d43a`. One or two vines end beside a melon: ellipsoid ~0.64 × 0.40 × 0.42 m, **8 stripes** `#285a1c` / `#77a84d` by longitude, lying along the vine. Part: solid, soft.

**Cutting** (`farm/stalks.ts` `Field`): sample each stalk's line at 24 steps; the first point inside the cut shape is the cut. The stub stays (triangles clipped below y = cut); the part above is clipped off **whole** and handed to `Chunks.topple`, which tips it over on its foot to **lie down**. It never shatters. `stuffNear` answers 0/1/2 like a shell, so occupancy cells no stalk reaches any more are cleared. Stalks lean, so look 0.3 m past the cut box sideways and all the way up.

## Wind

- Things that sway are recognised **by exact colour**: `SWAY.stalk` (wheat stems and ears, tuft greens, flower colours and eyes) and `SWAY.leaf` (oak and birch leaf colours). Smooth things match the colour exactly (unrounded), so straw that is close to an ear colour doesn't sway. **Never reuse a sway colour on something rigid** (round bales were nudged off them).
- `markSway` writes alpha `2 + h` (stalk) or `20 + h` (leaf), h = height above ground (max 15).
- Vertex shader: travelling gust `wave = sin(dot(xz, (0.42, 0.27)) − t·1.7)`, `gust = 0.55 + 0.45·wave + 0.25·sin(dot(xz, (−0.9, 1.3)) − t·2.9)`, `flutter = sin(t·4.3 + x·3.1 + z·2.3)`. Stalk amplitude `0.11·h²·gust + 0.012·h·flutter` and dip `y −= 0.03·h²·gust²`; leaf amplitude `clamp((h−1)·0.5, 0, 1)·(0.035·gust + 0.012·flutter)`. Offset along xz `(0.84, 0.54)·amp`.
- Shading, shadows, AO, collision and picking all use the **still** position. Zero CPU work per frame.

## Layout of a bigger world

The original farm is a 72 m square. Bigger maps add **24 m plots** round it, chosen by a hash of the plot index: 30% fenced wheat, 10% fenced melons, 20% meadow, 40% forest (with glades where `noise(·0.09) ≤ 0.22`). Fields are 18 m squares fenced 1 m outside. Reuse ~6 crop patch variants across all fields.

## Water (`farm/water.ts`)

A **cellular fluid on the world grid**. Each open cell (occupancy 0, 2 or 4: air or walk-through) holds 0..1 of water in a `Map<cellIndex, amount>`. **Water is never created or lost** (`volume()` is the test).

- **Active set only.** Only cells that may move are stepped; water at rest costs nothing. Breaking next to water calls `wake(region)` (adds wet cells in and around it). Placing a block in water calls `displace(region)`: the water in now-solid cells is pushed **up** into the first open cells above (the pond rises a little).
- **Rate**: about 3 m/s whatever the cell size (`steps/s = 3/u`), at most 4 steps of backlog. At most **6000 cells a step**, the rest carried to next step.
- **One step**, active cells sorted lowest first:
  1. **Down**: if the cell below is open and not full, move `min(w, 1 − below)` down; mark it falling.
  2. **Sideways** only on a floor (solid below, or full water below). If `w < FILM (0.04)`: a film only runs off an edge where it can fall, else it **gathers** into the neighbouring film that holds most (puddles form instead of endless thin sheets).
  3. Otherwise share with each open side neighbour lower by more than `SPREAD (0.005)`: each gets `(w − h)/(lower + 1)`. A dry neighbour over a drop counts as holding ~0 so water runs over edges. If the share would be a film, only already-wet neighbours get water.
  4. Every touched cell and its 6 wet neighbours go into next step's active set.
- **Levelling**: side flow alone evens a pool slowly (like heat). Every **4 steps** each moving pool surface (connected surface cells in one layer) is set to its average at once, keeping total water.
- Limits: the world edge holds water in; no pressure (no climbing a U-bend); no swimming yet.
- Fill a pond at load with `fillColumn(I, K, J0, WATER_Y)` over the pond bed.

**Water mesh** (rebuilt ≤ ~12×/s while changing): a **top** where nothing wet is above (tops of the same height merged into runs along x), **sides** where it stands higher than an open neighbour (waterfalls, pool edges in air), a **bottom** under falling water. The vertex colour carries the face normal (`n·0.5 + 0.5`); alpha is `1 − flow` (1 still, 0.1 falling top, 0.1 falling sides).

**Water shader** (`WATER_FS`, with the normal `VS`):
- Ripple normal from two scrolling value-noise layers (`q·2.2 + t·(0.5,0.3)` and `0.5·noise(q·5.1 − t·(0.4,0.7))`), finite differences e = 0.05, strength 0.9. Sides use the face normal plus a little ripple (a curtain).
- Fresnel `0.03 + 0.97·(1 − dot(−v, n))^5`. Body colour **linear `(0.004, 0.19, 0.17)`** (clear turquoise) dimmed to 45% in shadow; mix to `sky(reflect)·0.9` by Fresnel; sun glint `SUN·pow(dot(r, sun), 400)·6·shadow`.
- Alpha `mix(0.7, 0.96, fres)` so the sand and pebble bed shows through.
- Running water (`flow > 0.05`): white streaks `(0.85, 0.92, 0.95)` from noise that slides **down** sides (`y·2.5 + t·3.5`) or **along** tops; foam raises alpha toward 0.95.
- Then haze and filmic like everything else. Draw water after opaque chunks, blended.

Test hook: `__farm.water(n)` runs n steps and redraws. Debris and flying pieces that land below the water line slow, sink and fade.

## Walkable ground

- The walker steps up at most **0.36 m** (`STEP` in player.ts). Ground made of 20 cm steps is walkable only where it rises **one step at a time**: quantizing a smooth slope steeper than ~0.35 m/m gives 0.4 m jumps that block the player.
- Round every flat place (a building's pad, a square, a field, a knoll for a windmill) clamp the ground to **±(0.36·d + 0.08) m** of the flat's level at distance d outside it (island-scene.ts `level`), applied for every flat at any distance (a cut-off makes a cliff where it stops). That turns any change of level into stairs of single 20 cm steps up to every door.
- Check a new map with a script that walks its paths in 5 cm steps and reports the biggest height change (must be ≤ 0.2).

## Islands and the sea (`island/island-scene.ts`)

- **The sea is not cellular water.** A sea of 10 cm cells would be tens of millions of cells. The scene sets `sea`; the viewer draws one water quad out to 390 m at the water line with `WATER_FS` (colour = normal (0.5, 1, 0.5)), plus a sea bed quad frame beyond the world at `floorY` in `floor` colour. Anything below the water line is under water, a hole dug on the beach too. Cellular water stays for ponds and basins (`pools`).
- Sea bed: a shelf of sand to ~0.45 m deep (bright, so the water reads turquoise), sea grass patches `#56704a`/`#4a6442` from 0.45 to 1.2 m, then darker `#5f8a88` and `#3f6a74` down to `floorY` (-2.2 m) over ~14 m. Keep the deepest colour equal to `sea.floor` so the world's edge doesn't show. Haze 0.4 so the island doesn't wash out across open water.
- **Wading**: the player may walk out until the ground is `wade` (1.15 m) under the water line, then only toward shallower ground (a pier or boat deck still carries them). Under the water line a blue-green tint (`#under`) covers the view.
- Coast: radius by direction from value noise on a circle (`noise(cos a·1.7, sin a·1.7)`), a rocky side (cliffs rise 1.6 m within 3.5 m of the shore, bumps of rock `#9b958b #878178 #aba497`, rocks breaking the surface off the shore), a sandy side (`#e6d6a8`, wet `#d2c08e` at the water line), dry Mediterranean grass `#8aa94f #7a9a45 #9fb65e #b4b06d`.
- A harbour: cut a cove out of the land (min with a deep bed, a beach where it shelves at one end), quay and mole as flat stone at 0.6 m with a light kerb along the water.
- **Depth**: the sea bed shows clear near the island and fades into deep water with depth and distance (`sea.clear`, 9 m); past the world it falls to 40 m over 160 m (`sea.deep`, `sea.shelf`). An island chain wants deeper water between islands: give each island's edge the same `floorY` and let the outer bed carry on down.
- Ground colours must not encode (15 steps) to a sway colour, or the ground waves in the wind: check with a script.

Island v2 (256 m world, ~220 m island; the land is scaled by `S` = 1.1 to fit the harbour): Carthage's harbours after a floor plan (trade harbour between broad quays with warehouses, jetties and a mouth chain, opening straight into a round naval harbour ringed by slip sheds, the admiral's tower on a round island ringed by its own sheds, a causeway; the slips are ground at 0.2 m falling to 0 at the water, the houses round the ring stand turned any way on flat town ground without pads), a wooded hill, a windmill ridge, patchwork fields with hedgerows (`plotOf`, `bush`), white farmhouses, a white-sand east bay with a hamlet, high north cliffs with a walled path (photo references from Christian). Lessons: (1) flats must be clamped as an envelope (max of lower bounds, min of upper), and where two flats conflict the nearer wins; clamping one after another let a later flat undo an earlier one and made 0.6 to 1.6 m steps. Keep pads well apart on slopes (move a farmhouse rather than fight it). (2) Look flats and roads up from 16 m tiles; memo the last heightAt (the World asks height then colour). (3) Don't randomise ground colour per cell (the shader already shades each cell): use noise at 1 m or more, or the ground won't merge. (4) Check every road with a step walk (no step over 0.2 m). `ISLAND_LAYOUT` exports reserved spots (garden, cook, beach) and the roads for other code.

## Mediterranean trees (`island/plants.ts`)

- **Stone pine**: a bare trunk 5.2–6.8 m that leans 0.12–0.3 and wanders (9 tube segments, r 0.26 → 0.16, bark `#7b5236`/`#68452d`), 4–5 limbs fanning out near the top, each ending in a flat cushion (ellipsoid s × 0.36s, s 1.3–1.9) plus one wide cushion on top; foliage by latitude `#4e7b39` (top) / `#3c6a2f` / `#2c5027` (under).
- **Cypress**: trunk r 0.13, 1.2 m; nine stacked ellipsoids along 6–8 m, radius `0.75·sin(π(0.12 + 0.88f))^0.7 + 0.12`, ragged, `#25492a #1e3e23 #2f5733`, a cone tip. Line paths with them about 4 m apart.
- **Olive**: 2–3 stems twisting out of one root (6 segments of 0.42 m, turning ±0.35, r 0.17 → 0.06, grey bark `#756e5d`/`#5f594b`), four small silvery clumps per stem tip (`#8c9a6a #a0ac7e #74845a #b2ba90`). Plant in loose rows 4.3 m apart.
- All their leaf colours are in the scene's `sway.leaf`, bark never.

## Checklist for new nature

1. Seeded RNG and world-space noise; a few variants placed many times with yaw and 0.85–1.2 scale.
2. Foliage at 20 cm detail; bark/stems at the world grid; multi-part plants are one shell.
3. Anything that gets cut is **single stalks or vines**, with `stalks` metadata; cut stalks topple whole.
4. Sway colours only on things that should sway; rigid things get distinct colours.
5. Mean triangle area under 0.004 m² means it turns to coarse voxels at distance; make sure it still reads as a mass (dense wheat) or fades gracefully (lone flowers).
6. Ground changes go through the height/colour functions in 20 cm steps, and keep water bodies below `WATER_Y` with a shelving bed.
