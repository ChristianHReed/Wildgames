# Performance notes

## Baseline (Node 22, farm test, before any optimisation)
16 meshes · ~48k unique triangles · ~590k drawn (instanced) · ~0.7–0.8 s total build. The ground takes 0.45 s, the house 0.16 s, everything else under 60 ms each.
Trees make up ~70% of drawn triangles. Pines were 6.6–9.3k tris at u=0.12. At u=0.15 with `solid:true` and no jittered cone they drop to 2.3–2.7k.

## Issues found in voxelcore.ts (not fixed yet)
1. **Inconsistent winding.** `faces` emits + and − faces with the same corner order, so about a third of triangles are CW from outside (checked on a test box). That rules out back-face culling. The fix is to reverse the corner order when `!plus`, then turn on `CULL_FACE`. That roughly halves rasterised triangles.
2. **Unindexed output, 28 bytes per vertex.** Each quad becomes 6 float vertices. Four vertices plus a shared index buffer, with colour packed into RGBA8 (16 B/vertex), would cut vertex memory by about 60%.
3. **`faces` redoes the full-grid work every call.** It reallocates `fillOcc` + `outside` (nx·ny·nz arrays plus a flood fill on a JS `number[]` stack) on every call, even after a small `carve`. Cache occupancy and air per model, update them locally after a carve, and use an `Int32Array` stack.
4. **Greedy merge stops at box edges.** Faces only merge inside one box, so neighbouring same-colour boxes give separate quads. A per-slice greedy mesh over the whole model would merge across boxes. The ground (6k boxes → 14k tris) and trees would gain the most.
5. **Fixed merge order (x, z, y).** Trying all orders per model and keeping the fewest boxes is cheap at build time.
6. **Sampling cap (correctness).** `voxelize` caps samples at 160 per edge, so any triangle edge longer than 64·u leaves holes. The scene works around this by splitting quads (`Tris.maxEdge`). The engine should subdivide large triangles itself, or rasterise per cube instead of sampling.
7. **Sampling cost.** `voxelize` samples about n²/2 points per triangle, which is most of the ground's 0.45 s. A heightfield or direct box input path (skip triangles entirely for box-built models) would make this close to free.
8. **Hollow shells.** Models voxelized without `solid:true` (the house, most props) are hollow inside. Walking collision is fine, but a chunk broken off a wall opens the hollow, and `faces` then meshes its inside faces. Building props with `solid:true`, or filling sealed hollows in `voxelize`, would make breaking look solid and keep `surface` honest.
9. **No distance LOD or frustum culling.** The viewer draws everything every frame. Per-instance culling and a coarser far LOD for trees (as the README suggests) are the next big wins.

## Walking mode notes
- The shadow map is drawn only when something is broken or placed, not every frame.
- A hurt object gets its own mesh. A hit costs a full `faces` call on that object (about 20–40 ms for the house grid, see 3. above), which is the main hitch while breaking.
- Collision probes the instance occupancy grids directly (about 40 point tests per step through a 4 m spatial hash), so it doesn't depend on the triangle count.

## Unified world (one grid for the farm and for placed pieces)
Measured in Node 22 (`npm run stats`):

| Grid | Boxes | Triangles | Cells kept for collision | Build |
| --- | --- | --- | --- | --- |
| 10 cm | ~145k | ~451k | 29 MB | ~3.0–3.8 s |
| 20 cm | ~113k | ~340k | 3.8 MB | ~1.0 s |
| 40 cm | ~28k | ~121k | 0.5 MB | ~0.4 s |

An edit (carve, then `faces` on each touched 4 m chunk) costs about 5–8 ms at 10 cm.
- **No more instancing.** Every tree is its own voxels now, so drawn triangles equal unique triangles. Trees are ~80% of them, even at 20 cm detail. Per-chunk view culling draws only about half the world from the start point.
- **Build time at 10 cm** is mostly `voxelize` on about 200 objects, plus `faces` flooding each chunk. Ideas: voxelize each kind once and stamp it (only works for yaw multiples of 90°), build chunks lazily near the player, or move building to a worker.
- **Collision cells**: one byte per cell, kept only up to each chunk's tallest thing. A bitset (two bits per cell, solid/soft) would cut it 4×.
- **Chunk seams**: `faces` treats a chunk's edge as open air, so faces along seams that touch the next chunk's solids get meshed even though nobody sees them. Passing neighbours into `faces` would drop them.
- **A grid below 10 cm** isn't offered yet. At 5 cm, cells take 8× the memory and the build is several times slower. It needs the bitset and lazy chunks first.
- **Interior colour**: `voxelize`'s `solid` fill colours each column by its top cell. Hidden insides then vary in colour and merge into more boxes than they need.

## Look pass (step 1 of the visual direction)
- **Fragment cost** went up. Each voxel pixel now does 12 shadow taps, 8 trilinear AO taps and a hash. The sky does two 5-octave fbm noises for each sky pixel, and the water three value noises. To compensate, the canvas is capped at 2× device pixels (an iPhone is 3×), which cuts fill by about 55%. If phones struggle, lower `?scale=`, cut the shadow taps to 6, or move clouds to a small cached texture.
- **AO texture**: 20 cm cells (7.3 MB at the 10 cm grid). Edits upload only the touched sub-box with `texSubImage3D`.
- The shadow map is still drawn only after an edit. The sky, clouds and water animate, so every frame is now rendered, including in the overview.

## Nature pass (step 2 of the visual direction)
Measured in Node 22 (`npm run stats`), whole world:

| Grid | Boxes | Triangles | Cells | Build |
| --- | --- | --- | --- | --- |
| 10 cm | ~170k | ~620k (was ~451k) | 35 MB | ~3.7–4.0 s |
| 20 cm | ~121k | ~392k | 4.5 MB | ~1.4 s |
| 40 cm | ~30k | ~138k | 0.6 MB | ~0.7 s |

Triangles by kind at 10 cm: spruces ~188k, birches ~142k, ground ~88k, meadow ~64k, oaks ~57k, wheat ~47k, melons ~27k.
- **Wheat** is now one stalk per cell but packed as a solid carpet, so only the tops and the steps between heights are meshed. It costs fewer triangles than the old rows did.
- **Meadow** tufts and flowers are single cells, so every one shows 5 faces. They are left out on 20 and 40 cm grids (`Part.maxFloor`), and only drawn near the farm.
- **Birch bark** is cut at the world floor so the stems stay thin. The leaves stay at 20 cm.
- **Wind** costs nothing on the CPU. Swaying vertices are marked in the mesh's alpha (2+h stalks, 20+h leaves). The vertex shader bends them with a travelling gust wave. Shading, shadows, AO, collision and picking all use the still position, so nothing shimmers or drifts out of its cell.
- Next costs to cut: spruce tiers (staircased cone sides) and the chunk seam faces. Trees are now ~2/3 of all triangles.

## Smooth things (shellcore)
- **Drawing**: the truck and three bales are ~3.1k smooth triangles while whole. A hurt thing draws from its pieces plus caps, so the truck grows to ~7–10k triangles after a few hits. All smooth things share one buffer, which is re-uploaded only when one changes.
- **A hit** takes ~10–15 ms in the browser (blowIn ~1 ms, collapse ~1 ms, surface with caps ~4 ms, plus placing it in the world and the occupancy/AO update). `surface()` rebuilds every cap each time, so it grows with the cut. If big cuts get slow, cache caps per cut cube and redo only the new ones and their neighbours.
- **Inside of a shell** (`prepare`, a 1/3-piece grid flooded from outside) costs ~80 ms for the truck, once per shell at build time.
- **Falling pieces**: a broken part falls as one lump with its real surface, then breaks into parts where it lands. Capped by `Chunks.maxTris` (60k) and `maxBits` (1500). Felling the yard oak drops a ~2.8k triangle crown that becomes ~380 bits and up to ~7k triangles; a step costs under 1 ms in Node.

## Everything smooth (the farm's things are shells, only ground and placed pieces are grid voxels)
Measured in Node 22 (`npm run stats`):

| Grid | Triangles | Cells | Build |
| --- | --- | --- | --- |
| 10 cm | ~489k (was ~620k) | 35 MB | ~3.0 s |
| 20 cm | ~373k | 4.5 MB | ~1.0 s |
| 40 cm | ~351k | 0.6 MB | ~0.5 s |

Smooth triangles don't shrink on coarser grids. Triangles by kind at 10 cm: birches ~148k, ground ~88k, meadow ~75k, wheat ~66k (a height-map surface, not boxes; now single stalks, see below), melons ~59k, oaks ~21k, spruces ~14k, house ~10k.
- **A hit** costs ~20–35 ms on the house and ~20 ms on a tree, in Node. That covers the cut, the support check, the caps (only the changed ones are redone), and re-assembling the chunk's mesh. Felling a whole tree costs ~0.3 s, because the canopy falls and every cell of it is cleared. Phones will be slower. Ideas: keep the support grid between hits, and split a chunk's mesh into voxel and smooth buffers so a hit uploads less.
- **Single wheat stalks and a straw bale** (this step): each stalk is a 3-sided stem plus a pointed ear, 13 triangles, about 50 a square metre, so the field is ~169k triangles (was ~66k). The three round bales are rolled from straw stalks, ~11k triangles each. The total at 10 cm is ~625k triangles. Hidden-surface culling is the next lever.
- **A shell's inside** is worked out on its first hit. Big shells (the house, the truck) are worked out after loading, one per 50 ms (`World.warm`). A big shell uses one tiny cube per grid cell instead of 3x3x3, so the house's grid is 0.2M cells rather than 5.8M.
- **Cells**: a smooth thing's cells are occupancy 3 (solid) or 4 (walk-through). After a hit, a cell empties once nothing of its thing is left within one cell of it (`Breakable.stuffNear`).


## Hidden blocks are not drawn
Measured in Node 22 (`npm run stats`) and in Chromium (SwiftShader) at the 10 cm grid, before → after:

| | Before | After |
| --- | --- | --- |
| Triangles, whole world (10 / 20 / 40 cm) | 489k / 373k / 351k | 450k / 347k / 335k |
| Grid-voxel (ground) triangles, 10 cm | 87.5k | 48.6k |
| Meshing every chunk (`faces`), 10 cm | 1.2 s | 0.18 s |
| World build, 10 cm | 3.2 s | 2.1 s |
| Drawn at the start view (facing the house) | 96k | 29k (43 chunks behind the house skipped) |
| Drawn turned toward the field | 62k | 51k |

- **Chunk seams**: `faces` takes a `beyond(x, y, z)` callback for cubes just outside the model. The world passes its neighbouring chunks, so faces pressed against the next chunk's ground are gone (they were 48% of the ground's triangles). An edit that reaches a chunk's edge re-meshes the neighbour too.
- **Winding**: every `faces` quad is now counter-clockwise from outside, so grid voxels draw with back faces culled. Smooth things are still drawn two-sided (the scene's triangles aren't wound consistently).
- **Air flood**: everything above a column's highest cube is air at once; the flood only walks the empty cubes below (overhangs, rooms). That made `faces` about 7× faster.
- **Front to back**: chunks in view are drawn nearest first, so the depth test rejects the pixels behind before the (costly) fragment shader runs.
- **Occlusion queries**: each drawn chunk asks the GPU whether any of its pixels passed the depth test. A chunk that drew nothing is skipped next frame, and only its bounding box (no colour, no depth writes) is tested until part of it shows again. Results arrive a frame or two late, so a chunk stepping out from behind the house can appear a frame late. A chunk that leaves the view forgets it was hidden, so turning around never shows a hole. `?occl=0` turns it off to compare.

## Stretch blocks (one big face where a surface is flat, small pieces only where broken)
Measured in Node 22 (`npm run stats`), on top of the hidden-block pass above:

| | Before | After |
| --- | --- | --- |
| Triangles, whole world (10 / 20 / 40 cm) | 450k / 347k / 335k | 426k / 325k / 314k |
| Ground voxel triangles, 10 cm | 48.6k | 45.3k |
| Smooth things' triangles, 10 cm | 402k | 380k |

- **Faces merge across boxes**: `faces` gathers every open cube face by plane, then merges each plane into the fewest rectangles of one colour. A flat stretch of one colour is one quad, however many boxes it is made of. The ground's colour patches (grass shades, furrows) still split it.
- **Scene quads stay whole**: `Tris.quad` used to tile every quad into ≤0.3–0.8 m pieces because `voxelize` capped its samples per edge. The cap is gone (a long triangle just gets more samples), so a wall or a truck panel is two triangles. Cells are identical (same box count).
- **Broken pieces keep their shape**: smooth things now throw `chunkOf` pieces: the piece's own bit of the real surface, closed by flat sides where it was cut from the thing's stuff. A bit of a round bale flies as a curved wedge, not a cube. They cost more triangles than a cube (~36 on average instead of 12), still capped by `Chunks.maxTris`.
- What is left is mostly the scene's own detail: birches ~146k, melons ~59k, meadow ~75k, wheat ~66k. Those come from many small leaf clusters, stalks and flowers, not from tiling.

## Crops of single stalks

- Wheat ~169k triangles, meadow ~140k (was ~75k as boxes), melons ~84k (was ~59k). The total at 10 cm is ~680k.
- A cut through a 1x1 m patch of wheat takes ~35 ms in Node and drops ~84 stalks (~1.3k triangles), which lie still within a second. Toppling stalks cost almost nothing to step, and they stay for 14–20 s.
- Crop cells are cleared by checking the stalk lines near the cut (`Field.stuffNear`), not the shell.

## Detail by distance, and a bigger farm
Every 25 ft (7.62 m) from the player, voxels get 25% bigger (`farm/lod.ts`). A chunk's ring is measured from the player to the nearest point of its 4 m square, held for 1 m past a ring's edge so it doesn't flicker. A chunk whose ring changed gets its new mesh nearest first, ~4 ms of that a frame; the shadow map is redrawn at most every 0.4 s when rings change, and follows the player (104 m square).

How a coarse chunk is made: its grid voxels are resampled (a coarse cell is solid if any fine cell's middle is in it, coloured by the highest one). Each smooth thing goes one of three ways. Fine stuff (mean triangle area under 0.004 m²: wheat, meadow, melon leaves, straw) is sampled into coarse voxels; untouched crops are sampled along each stalk's line instead of its 13 triangles (2.5x faster). A coarse cell that thin stuff covers less than 15% of is dropped, so lone flowers fade out by ~20 m and dense wheat stays solid. Bigger shapes are vertex-clustered on the ring's grid: voxelizing a spruce would cost ~30x its triangles, while snapping never adds any. Things of 400 triangles or fewer (fence segments) are kept as they are, because snapping collapses thin posts.

Measured in Node 22 (`npm run sizes`) and in Chromium (SwiftShader, 844x390, the page's own load), 10 cm grid, seen from the porch:

| Farm | Across | Things | Full-detail triangles | Drawn with rings (whole world) | In view, porch / field | Build (Node) | Rings meshed (Node) | Page load (Chromium) | JS heap (Chromium) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 72 m | 370 | 679k | 303k | 101k / 109k | 2.8 s | 0.7 s | 6.7 s | 386 MB |
| 1.5 | 112 m | 721 | 1.1M | 436k | 120k / 125k | 3.2 s | 1.0 s | 9.3 s | 435 MB |
| 2 | 144 m | 1,936 | 4.0M | 581k | 149k / 166k | 4.6 s | 2.3 s | 11.7 s | 521 MB |
| 3 | 216 m | 5,815 | 12.7M | 776k | 153k / 168k | 9.3 s | 4.5 s | 17.7 s | 588 MB |

Before this, the 72 m farm drew 205k triangles in view from the porch and 372k facing the field (1280x800). The 144 m farm with rings draws fewer than that.

- **Rebuild cost** of one chunk at ring 1 (Node, warm): ~7 ms for a wheat chunk, ~18–24 ms for the three straw bales; further rings are cheaper. On a phone the worst of these will show as a short hitch when that chunk changes ring.
- **Load**: what used to dominate was voxelizing every copy of every thing at 10 cm for its cells. Now copies that land the same way on the grid share one voxelization (reused crop patches), and smooth things' cells are made lazily per chunk (on first need, or warmed ~3 ms a frame within 12 m of the player). Ambient occlusion of a far chunk's things fills in when its cells are made.
- **Memory**: chunk meshes and untouched things' world-space triangles are no longer kept on the CPU (the GPU holds them); crops keep no per-copy stalk data until first cut. Cells held: 7 MB at 72 m instead of 35 MB. What is left is mostly each unique part's triangle data (the original farm's wheat and meadow patches are all different), ~310 MB of JS heap in Node.
- **Next**: draw calls grow with the farm (one per 4 m chunk in view; ~1,300 chunks at 144 m before culling). Merging far chunks into bigger draw batches, building ring meshes in a worker, and freeing cells of far chunks nobody has touched would be the next steps for 216 m and beyond.

## Shaped ground, view distance and the sea's depth
Measured in Node 22 on the island at 20 cm (scratch script, whole world):

| | Voxel triangles | Build |
| --- | --- | --- |
| cubes only (`?slopes=0`) | ~568k | ~9.5 s |
| slopes, per cube | ~720k | ~9.7 s |
| slopes, rows of one shape merged | ~603k | ~9.7–11 s |

- **Smooth ground** (`rules.ground`, default on): home isle (10 cm) ~465k → ~535k chunk triangles, all-chunk meshing ~1.5 → ~2.5 s in headless Chromium; vinara (20 cm, steep vineyard) ~217k → ~350k. The cost is in the 12 m full-detail ring only: far rings are coarse cells snapped onto the scene's ground. Hidden sides under filled steps are skipped and flat or even tops merge, which took vinara down from ~548k.
- **Shapes** (voxelcore `shapeAt`) cost no memory: a cube's shape comes from its neighbours each time a chunk is meshed, and only the top layer of each box is looked at.
- **Detail**: full detail now reaches 12 m before the 25 ft rings start (was 0). On the island from a hillside, about 46k triangles in view in third person. `?detail=0` is the old behaviour if a phone struggles.
- **Not drawn**: chunks past the view distance (320 m, haze whole there) and chunks wholly under deep water seen from above. The HUD counts them ("past the view").
- **Ring seams**: coarse rings rounded the ground up or down by up to a coarse cell, so a flat sea bed showed every ring edge through clear water. Coarse ground corners are now moved onto the fine ground height. A few hairline cracks are left where rings of different cell sizes meet.

## Phones: graphics quality and Auto (farm/quality.ts)
Christian's iPhone 11 ran the island at a steady ~14 fps. In headless Chromium the island is limited by its pixels, not its triangles: only ~32k triangles are in view from the home isle, and a quarter of the pixels draws 2.3x faster. So the levers are the resolution and the work each pixel does.

Four shader tiers, picked by `#define`s (`tierDefines`):

| Tier | Shadow taps | Shadow map | AO taps | Cloud octaves | Water ripples | View distance |
| --- | --- | --- | --- | --- | --- | --- |
| High | 12 | 4096 | 8 | 5 | 2 octaves + sparkles | 100% |
| Medium | 8 | 2048 | 4 | 4 | 2 octaves + sparkles | 100% |
| Low | 4 | 2048 | 4 | 3 | 1 octave | 80% |
| Lowest | 1 | 1024 | 2 | 3 | 1 octave | 62% |

Auto moves through eight steps (a tier and the most device pixels per CSS pixel: High 2x/1.7x, Medium 1.7x/1.45x, Low 1.45x/1.2x, Lowest 1.0x/0.8x). A phone starts at Medium 1.45x, a tablet at Medium 1.7x, a desktop at High. Every 2 s it checks the frame rate. Under 27 fps, when our own JS is under 3/4 of the frame (otherwise a cheaper picture would not help), it steps down. Over 50 fps for 6 s, it steps up, but not into a step it gave up within the last minute. A resolution step is free; a new tier compiles its programs once. The ☰ menu's Graphics button (and `?quality=auto|high|medium|low|lowest`) fixes a tier instead (saved as localStorage "voxel-gfx-1"). The builder stats line shows the tier, the taps, the pixel ratio and the JS ms a frame.

Measured in headless Chromium (SwiftShader, 414x896 at 2x, home isle start view, median frame): before 983 ms · High 983 ms · Medium 417 ms (2.4x faster) · Low 283 ms (3.5x) · Lowest 117 ms (8.4x). SwiftShader is not a phone GPU, so take these as ratios. If an iPhone 11 scales the same way, Medium lands around 30 fps and Low around 45.

Also changed, on every tier:
- **No `preserveDrawingBuffer`**: it cost phones a copy of the whole screen every frame. Each view now clears colour and depth, so a tiled GPU starts the frame fresh.
- **Sky last**: it is drawn after the solid world at the far plane (`LEQUAL`, no depth writes), so its fbm clouds run only where sky shows.
- **No `discard` in the main shader**, in any season. A shader that can discard stops Apple GPUs from skipping hidden pixels.
- **Shadow pass culled** to the chunks inside the map's 104 m box (it drew the whole world). Redraws while the rings move are spaced 0.4–1.4 s by tier.
- **Uniform locations cached** per program (`loc`). The stats line (`world.stats()` and a text change that a MutationObserver watches) is updated twice a second, and only while it shows.

## The Realm: people, far towns and hitches
Measured in headless Chromium (SwiftShader, 414x896, processor slowed 4x), the main thread's own work a frame, before → after. The graphics chip was not measured, and none of it on a real phone.

| | Before | After |
| --- | --- | --- |
| Page ready | 17.0 s | 10.2 s |
| Lakeside, standing: median / slowest 5% | 106 / 144 ms | 53 / 76 ms |
| Castle, standing: median / slowest 5% | 66 / 98 ms | 42 / 55 ms |
| Running through Lakeside: median / slowest 5% / worst | 114 / 391 / 662 ms | 66 / 141 / 289 ms |
| Along the road at 9 m/s: median / slowest 5% / worst | 119 / 227 / 334 ms | 73 / 135 / 161 ms |
| Sent to the graphics chip a frame, Lakeside | 12.2 MB | 3.9 MB |
| JS heap after loading | 364 MB | 239 MB |

- **People and animals only in view** (`farm/sight.ts`): whatever is posed and meshed every frame asks whether it can be seen first. They cast no shadow in the sun's map, so nothing on screen changes.
- **People in fewer triangles further off** (`island/chain/folk.ts` `COARSER`): from 13 m a part's corners are drawn together in 3 cm cells, from 32 m in 6 cm ones, colour by colour (else hair sinks into the head).
- **The game's still layers have a box** (`gameBox` in `farm/viewer.ts`): the goods on show, the garden and your house were drawn wherever you were. Now only in view and, in a streamed land, within 170 m.
- **A town's models are made when needed** (`laterKind`): give `KindList.add` a function. Those further on are made one by one while nothing else loads (`Scene.stream.ahead`).
- **Voxelizing in slices** (`voxelizing` in `voxelcore.ts`): a house's cells took a quarter of a second in one go as you walked up to it. `World.ensure` with a time limit now spreads it.
- **Leaving tiles behind**: one tile is let go a frame, and at least 24 columns of the ambient occlusion texture are sent a frame.
- **Next**: a person's looks are still built in one go the first time they come near (`personParts`, ~20 ms unslowed).

**With the dense woods of `medieval/trees.ts`**, against main just before them (with the grass): the same kind of simulated phone (processor slowed 4x, draw calls skipped), one run each. Not measured: the graphics chip's own work, or a real phone.

| Median ms a frame / thousand triangles sent | Before | After |
| --- | --- | --- |
| Standing in the thickest wood | 42 / 81 | 50 / 112 |
| Walking through it | 54 / 82 | 52 / 103 |
| Walking through firs | 60 / 65 | 57 / 77 |
| Lakeside, standing | 70 / 151 | 69 / 156 |

- The first tree of each kind you come near has its inside worked out (`solidOf`). Several at once made a 1.7 s frame; now it is one kind a look (`warmNear`), with a row-by-row flood and a coarser grid for trees: 0.38 s at worst, slowed 4x.
- The blow that fells a tree takes about 50 ms, up to 170 ms, on a desktop that is not slowed.

**With the grass and flowers of `farm/grass.ts`**, against main just before it: the same kind of simulated phone (processor slowed 4x, draw calls skipped), both versions side by side. The graphics chip's own work was not measured, and none of it on a real phone.

| | Before | After |
| --- | --- | --- |
| Page ready | 16.3 s | 17.0 s |
| Lakeside, standing: median | 88 ms | 92 ms |
| Through the meadows at 9 m/s: median / slowest 5% | 50 / 69 ms | 52 / 79 ms |

- Triangles of grass in view on Medium (a phone's setting) in the thickest meadow: about 135,000; on High up to 305,000 in a wide window. They are lit at their corners, so each pixel of grass costs next to nothing.
- Making a patch took 1.5 ms at first, nearly all of it asking `World.surfaceY` for the ground; the land's own height without its steps is as good and brought it to 0.2 ms.

**With the backpack, quests, boats, Saltmouth and music (PR 128)**, against main just before it. The same simulated phone with draw calls skipped, both versions side by side, two runs each (so the numbers don't compare with the table above):

| | Before | After |
| --- | --- | --- |
| Page ready (four loads) | 11.4 to 14.0 s | 11.8 to 14.1 s |
| Lakeside, standing: median | 60 to 63 ms | 65 to 66 ms |
| Running through Lakeside: median / worst | 59 to 61 / 155 ms | 61 to 63 / 172 ms |
| Along the road at 9 m/s: median / worst | 49 to 51 / 121 ms | 51 / 134 ms |
| Castle, standing: median | 33 ms | 38 ms (a profile put both at 49 ms, so this is noise) |
| Saltmouth, standing: median / slowest 5% | none | 43 / 61 ms |
| JS heap after loading | 44 MB | 46 to 48 MB |

**With the plants from ProcThreeTree's designs** (new tree shapes, and bracken, heather, cotton grass, thistles and cattails), against main just before them: headless, a phone-sized page, processor slowed 4x, standing still, one run each. Not measured: a real phone.

| Place | Triangles a frame, before | after | Frame's own work, before | after |
| --- | --- | --- | --- | --- |
| Thickest bracken, under trees | 154k | 212k | 54 ms | 46 ms |
| Heather on the heights | 261k | 264k | 39 ms | 37 ms |
| Cattails at the lake | 121k | 122k | 42 ms | 37 ms |
| Birch and oak wood | 217k | 230k | 44 ms | 41 ms |

- The differences in time are within what one run varies by. The undergrowth is at most one plant in a 2.3 m square, and from some 27 m on each stalk is one triangle (`Part.coarse`). If the woods are slow on a phone, lower `full` in `UNDER` (`undergrowth.ts`) first.

**With plants for each kind of country, four seasons and old giants**, against the page before the plants above: the same way, 32 s after arriving, in summer, one run each. Not measured: a real phone.

| Place | Triangles a frame, before | after | Frame's own work, before | after | Slowest frame while loading, before | after |
| --- | --- | --- | --- | --- | --- | --- |
| Old greenwood by the lake | 202k | 204k | 37 ms | 39 ms | 307 ms | 671 ms |
| Old pinewood on the hill | 240k | 225k | 30 ms | 31 ms | 278 ms | 527 ms |

- Loading a new stretch of wood takes about a quarter more script time in all, as there are about twice as many things in it. The slowest frame is after a jump to a far place; it was not looked into further.
- The seasons cost a few steps for each corner and no pixels: what is out of season is dropped before it is drawn. The looks are one uniform block, filled only while a season turns.

**With the new shores, cliffs, bogs and rocks**, against main just before them: the same kind of simulated phone (844x390, processor slowed 4x, draw calls skipped, Low), both versions side by side, moving at 6 to 9 m/s, two runs before and three after. Not measured: the graphics chip's own work (the water shader does more near a shore), or a real phone.

| | Median, before | after | Slowest 5%, before | after |
| --- | --- | --- | --- | --- |
| Under the southern cliffs | 36 to 37 ms | 35 ms | 50 to 55 ms | 78 to 85 ms |
| Along a beach | 24 ms | 25 to 30 ms | 34 to 36 ms | 48 to 66 ms |
| Through the woods | 29 to 30 ms | 31 to 34 ms | 42 to 44 ms | 47 to 57 ms |
| On the heights | 25 to 27 ms | 32 ms | 40 to 46 ms | 60 to 66 ms |
| Page ready | 10.1 to 10.6 s | 11.1 to 12.5 s | | |

- The longer frames are those in which new ground comes in: rock faces have more sides to build. The shaped land is worked out once a metre and kept (`perMetre` in `medieval/realm.ts`), and the far hills use a cheaper height (`Scene.stream.farHeight`); without these two, the slow frames took about half as long again.
- Once more after joining the plants above, against main with those plants, two runs each: the median is 26 to 39 ms against 26 to 45 ms; the slowest 5% are 92 to 94 ms against 50 to 65 ms under the cliffs, 72 to 92 ms against 48 to 58 ms on the heights, 51 to 67 ms against 41 to 42 ms on the beach, and about the same in the woods. The page is ready about 1 s later.

**With the Ash and the serpent's bones**, against main just before them: the same kind of simulated phone (844x390, processor slowed 4x), one run each. Not measured on a real phone.

| Median / slowest 5% / worst ms a frame | Before | After |
| --- | --- | --- |
| Standing 380 m from the tree | 31 / 36 / 41 | 31 / 37 / 62 |
| Walking up to it | 43 / 65 / 124 | 43 / 56 / 161 |
| Standing at its foot | 31 / 43 / 285 | 31 / 37 / 45 |
| On the deck | (none) | 32 / 41 / 173 |

- A thing 92 m high made one 3.3 s freeze when its coarser shapes were worked out. Things taller than 45 m now keep their own shape at every distance (`giant` in `farm/lod.ts` and `farm/world.ts`).
