# How a big voxel map with many assets loads and draws fast

This guide explains how this voxel engine loads and draws a large farm map with thousands of things in it (trees, a framed house, a truck, wheat fields, meadows, bales, fences, water) and still runs on an iPhone. It is written so another game, in any engine, can do the same. It gives each technique, why it helps, how to build it, and the numbers measured here.

It goes with [ASSET_RULES.md](ASSET_RULES.md), which covers how each asset is made. This guide covers how the whole map gets onto the screen.

Units are metres and y is up. "Cell" means one cube of the world grid (10 cm by default). The source files are named so you can check each rule; the full measurement log is [PERFORMANCE.md](PERFORMANCE.md).

---

## 1. The short version

The map is fast because the engine does as little as it can, as late as it can:

1. **One world grid, cut into 4 m chunks.** Each chunk is one mesh and one draw call. Edits only re-mesh the chunks they touch.
2. **Stretch blocks.** Flat surfaces of one colour become one big quad, however many voxels they are made of.
3. **Hidden faces are never built.** A face is only meshed if air is on its other side, and that check looks into the neighbouring chunk too, so there are no faces along chunk seams.
4. **Back faces are culled.** Every voxel quad is wound counter-clockwise from outside, so the GPU skips the half that faces away.
5. **Nearest first, then occlusion queries.** Chunks are drawn front to back, so walls hide what is behind them before the costly pixel shader runs. A chunk that drew nothing is skipped and only its bounding box is tested until it shows again.
6. **Detail rings.** Every 25 ft (7.62 m) away from the player, a chunk is drawn with voxels 25% bigger. Far chunks cost a fraction of their full detail.
7. **Single stalks with wind in the vertex shader.** Wheat, grass and flowers are thin 13-triangle stalks. Wind costs nothing on the CPU: a number in each vertex's alpha tells the shader how much it sways.
8. **Lazy loading.** The map starts with only what is needed to draw. Walking and cutting data for each chunk is built when the player comes near, a few milliseconds a frame. Identical copies are built once and shared.
9. **Budgets per frame.** Every background job (new detail rings, collision cells, shadow map) gets a small time slice each frame, nearest first, so nothing causes a long freeze.

Together these took the 144 m farm from **4.0 million** triangles at full detail to **~150–166k triangles in view**, fewer than the original 72 m farm drew before any of this.

---

## 2. Results

Measured in Node 22 (`npm run sizes`) and in desktop Chromium with software rendering (SwiftShader, 844x390, like a phone in landscape), 10 cm grid, seen from the house porch.

| Map | Across | Things | Full-detail triangles | Triangles with rings (whole map) | Drawn in view, porch / field | Build (Node) | Page load (Chromium, software GPU) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 72 m | 370 | 679k | 303k | 101k / 109k | 2.8 s | 6.7 s |
| 1.5 | 112 m | 721 | 1.1M | 436k | 120k / 125k | 3.2 s | 9.3 s |
| 2 | 144 m | 1,936 | 4.0M | 581k | 149k / 166k | 4.6 s | 11.7 s |
| 3 | 216 m | 5,815 | 12.7M | 776k | 153k / 168k | 9.3 s | 17.7 s |

What to notice:

- The triangles **in view** barely grow with the map (101k → 168k while the map grows 9× in area and 19× in full-detail triangles). That is what keeps the frame rate steady.
- Page load times are on a software GPU, which is much slower than a real phone GPU. They show the trend, not phone timings.
- Before the culling work, the 72 m farm drew 205k triangles from the porch and 372k facing the field.

How each step helped (72 m farm, 10 cm grid):

| Step | Before | After |
| --- | --- | --- |
| Hidden faces and seams culled: ground triangles | 87.5k | 48.6k |
| Hidden faces culled: meshing every chunk | 1.2 s | 0.18 s |
| Hidden faces culled: whole build | 3.2 s | 2.1 s |
| Front to back + occlusion: drawn at start view (facing the house) | 96k | 29k (43 chunks behind the house skipped) |
| Stretch blocks: whole world triangles | 450k | 426k |
| Stretch blocks: ground triangles | 48.6k | 45.3k |
| Shared voxelization of identical copies + lazy cells: collision memory | 35 MB | 7 MB |

---

## 3. The world grid and chunks

**Rule:** everything (ground, buildings, trees, crops, player-placed blocks) lives on one world grid. The grid is cut into square **4 m chunks** (40 x 40 cells across at 10 cm). Height is only as tall as the chunk's tallest thing plus a little headroom.

Each chunk holds:

- its **boxes** (runs of cells merged into the biggest boxes of one colour),
- one **byte per cell** for walking and aiming (0 air, 1 solid, 2 walk-through such as crops, 3 solid smooth thing, 4 walk-through smooth thing),
- the **smooth things** that stand in it (drawn from their real triangles, see ASSET_RULES.md),
- its **bounding box**, which grows to include anything that leans over its edge (a tree crown),
- one **GPU buffer** with its voxel faces first, then its smooth things.

Why 4 m: small enough that an edit re-meshes in a few milliseconds (5–8 ms at 10 cm), big enough that the draw call count stays manageable. One draw call per visible chunk.

**An edit** (break or place) carves the region out of every chunk it touches, then re-meshes only those chunks. If an edit reaches a chunk's edge, the neighbour is re-meshed too, because its seam faces may now be visible.

Code: `farm/world.ts` (`World` constructor, `apply`, `voxMesh`).

---

## 4. Stretch blocks: merge faces per plane

Plain greedy meshing merges faces inside one box. That leaves seams wherever two boxes meet. This engine goes one step further:

1. For every box, look at each of its 6 faces, one cell at a time. Keep only cell faces with air on the other side (see section 5).
2. Group those cell faces by the **plane** they lie in: axis, direction (+ or −) and layer.
3. Inside each plane, merge the cell faces into the **fewest rectangles of one colour**, across box edges.
4. Emit each rectangle as one quad (2 triangles).

So a flat field of one colour is one quad, however many boxes it is made of. A wall or a truck panel authored as one quad stays two triangles; never pre-tile big faces into small ones.

Two smaller rules that help:

- **Snap colours** to about 15 shades per channel before merging, so near-equal colours merge but greens and golds stay distinct.
- **Skip faces under the world floor** (the bottom face at y = 0 is never seen).

Code: `voxelcore.ts` `faces()`.

---

## 5. Hidden faces are never built (including chunk seams)

A face is only meshed if the cell on its other side is **air that can be seen**. Two parts:

**Air flood.** Inside a chunk, work out which empty cells are open to the outside. A sealed hollow inside a solid is not "air" for meshing. The fast way: in each column, every cell above the highest solid cube is air at once; flood only the empty cells below that (overhangs, rooms). That made meshing about **7× faster**.

**Neighbour callback.** When the cell on the other side of a face is outside this chunk, ask the world: "is there something solid at this world cell?" If yes, the face is pressed against the next chunk's ground and is skipped. Without this, every chunk treats its edges as open air and meshes a wall of faces along every seam. Those seam faces were **48% of the ground's triangles**.

Build all chunks' boxes first, then mesh them, so every neighbour exists when it is asked.

Code: `voxelcore.ts` `faces(..., beyond)`; `farm/world.ts` `voxMesh`.

---

## 6. Back-face culling

Wind every voxel quad **counter-clockwise when seen from outside** (reverse the corner order for faces on the minus side). Then turn on back-face culling for voxel geometry. The GPU drops every face that points away before rasterising it, which is about half of them.

Smooth authored models in this repo are not wound consistently, so they are drawn two-sided. Each chunk's buffer keeps its voxel faces first and its smooth triangles after, so one chunk is two draw calls: voxels with culling on, smooth things with culling off. If your authored models are wound consistently, cull everything.

Code: `farm/viewer.ts` draw loop (`gl.enable(gl.CULL_FACE)` around the voxel range).

---

## 7. Draw nearest first, then occlusion queries

Every frame:

1. **View culling.** Skip chunks whose bounding box is outside the camera's view.
2. **Sort nearest first.** Distance from the eye to the nearest point of each chunk's box. Drawing near things first means the depth test rejects hidden pixels before the expensive pixel shader (shadows, ambient occlusion, haze) runs on them.
3. **Occlusion query per chunk.** Wrap each chunk's draw in an "any samples passed" query. If the answer comes back "nothing passed", mark the chunk hidden.
4. **Hidden chunks** are not drawn next frame. Instead, draw only their bounding box (grown by 0.5 m for swaying leaves) with colour and depth writes off, inside a query. As soon as any pixel of that box would show, draw the chunk again.

Rules that keep it from showing holes:

- Results arrive a frame or two late. Never wait for them; use the last answer you have.
- A chunk that leaves the view **forgets it was hidden**. Turning around never shows a missing chunk.
- If the eye is inside or right next to a chunk's box, always draw it.
- Keep a URL or debug switch to turn queries off (`?occl=0` here) and compare.

Facing the house at the start, this skipped **43 chunks** and cut drawn triangles from 96k to 29k.

Code: `farm/viewer.ts` (`Draw.q`, `Draw.hidden`, the box pass after the chunk loop).

---

## 8. Detail rings by distance

**Rule:** every **25 ft (7.62 m)** from the player, voxels get **25% bigger**, compounding. Ring 0 is full detail; ring 1 uses 1.25× cells, ring 2 1.56×, ring 4 2.44×, and so on.

- A chunk's ring comes from the distance between the player and the **nearest point of the chunk's 4 m square** (flat, x and z only).
- **Hysteresis:** a chunk keeps its ring while the distance stays within 1 m of the ring's edge, so standing on a boundary doesn't make it flicker.
- All coarse grids are aligned to the **same world origin**, so neighbouring chunks of one ring line up cell for cell.
- **Only drawing changes.** Walking, aiming, breaking and water always use the fine grid. A far chunk that gets hit is cut at full detail, then drawn coarse again.

How a coarse chunk is made:

- **Grid voxels** (ground, placed blocks): a coarse cell is solid if any fine cell's middle falls in it, coloured by the highest one. Then mesh it with the same `faces` as section 4–5.
- **Smooth things**, by their mean triangle area:
  - **Fine stuff** (mean triangle under 0.004 m²: wheat, grass, flowers, vines, straw) is turned into coarse voxels. Uncut crops are sampled along each stalk's line instead of its 13 triangles (2.5× faster). A coarse cell that thin stuff covers less than 15% of is dropped, so lone flowers fade out by ~20 m while dense wheat stays a solid surface.
  - **Big shapes** (trunks, crowns, the house, the truck) keep their triangles, but each corner is **snapped to the ring's grid** and triangles that collapse to nothing are dropped (vertex clustering). Voxelizing a spruce would cost ~30× its triangles; snapping never adds any.
  - **Tiny things** of 400 triangles or fewer (a fence segment) are drawn as they are at every ring, because snapping would collapse thin posts.
- The ring number is written into each vertex's alpha (+100 × ring) so the shader knows the cell size for its per-cell shading.

When the player moves, chunks whose ring changed are rebuilt **nearest first, about 4 ms of it a frame**. The shadow map is redrawn at most every 0.4 s while rings change.

Rebuilding one chunk at ring 1 costs ~7 ms for a wheat chunk and ~18–24 ms for the three straw bales; further rings are cheaper.

Code: `farm/lod.ts` (`RING`, `GROW`, `ringFor`, `coarseMesh`); `farm/viewer.ts` `updateLod`.

---

## 9. Single stalks and free wind

Crops look dense but are cheap:

- Each wheat stalk is a **3-sided stem plus a pointed ear: 13 triangles**, about **50 per square metre**. Grass and flowers are the same idea. Never use solid blobs or camera-facing cards.
- **Wind runs in the vertex shader.** When a mesh is built, each vertex whose colour is in the "sways" list gets an alpha of **2 + h** (stalks) or **20 + h** (leaves), where h is its height above the ground in metres (up to 15). Alpha 1 means still.
- The shader bends marked vertices with a **travelling gust wave** (two sine waves across x/z over time, plus a small flutter). Stalks bend with h² (the tip moves most, the base not at all) and dip slightly. Leaves move less and only above 1 m.
- **Shading, shadows, ambient occlusion, collision and picking all use the still position.** Nothing shimmers or drifts out of its cell, and no CPU work is done per frame.
- Things that must not sway (round bales rolled from straw) are nudged to a colour that is not on the sway list.

The same alpha channel also carries "+40 = smooth thing" and "+100 × ring", so one float per vertex holds every flag.

Code: `farm/world.ts` `markSway`; `farm/viewer.ts` vertex shader `VS`; `farm/stalks.ts`.

---

## 10. Loading: build only what drawing needs

At load the world does this, in order:

1. **Each copy of each asset.** Smooth things get a breakable shell object, but their walk/aim cells are **not voxelized yet**.
2. **Copies that land the same way on the grid share one voxelization.** The key is (part, yaw, scale, offset inside a cell, size). A field of reused crop patches is voxelized once a patch, not once a copy.
3. **Each chunk:** fill ground columns from the height function, add the non-smooth objects, merge into boxes.
4. **Mesh every chunk's voxels** (after all chunks exist, so seams can look at neighbours).
5. **Attach each smooth thing** to the chunk under its origin, and grow that chunk's box to fit it.
6. **Water** fills columns below the water line; replayed edits (if the grid size changed) are applied.
7. **Coarse occupancy** (20 cm cells) for ambient occlusion, uploaded once as a 3D texture. Later edits upload only the changed sub-box.

What is done **later, a little at a time**:

- **Smooth things' cells** (to walk into, aim at, cut) are made per chunk when first needed, or warmed ahead within **12 m of the player, ~3 ms a frame**, nearest first. A far tree is never voxelized unless someone goes near it.
- **The inside of big breakable shells** (the house, the truck) is worked out after load, **one every 50 ms**, so the first hit doesn't stall. Holding an axe or scythe warms the nearest tree or crop patch ahead.
- **Detail-ring meshes** are built nearest first, ~4 ms a frame (section 8).

Memory rules:

- **Don't keep what the GPU holds.** Chunk meshes and untouched things' world-space triangles are made, uploaded and dropped. An untouched thing is re-placed from its shared shape when it is needed again.
- **Crops keep no per-copy stalk data** until one is first cut.
- Collision cells went from 35 MB to **7 MB** on the 72 m farm.

Code: `farm/world.ts` constructor, `ensure`, `warmCells`, `warm`, `warmNear`, `fineMesh`, `lodMesh`.

---

## 11. iPhone-specific settings

- **Cap the canvas at 2× device pixels.** iPhones are 3×; 2× looks the same in motion and cuts pixel shader work by about 55%. A `?scale=` switch lowers it further.
- **Redraw the shadow map only when something changes:** after an edit, when the player walks 8 m from its centre (it covers 104 m round them), or at most every 0.4 s while detail rings change. Not every frame.
- **Normals from screen-space derivatives.** The vertex format is 7 floats (x, y, z, r, g, b, a), no normals, so buffers are smaller.
- **Keep the expensive pixel shader rare** by drawing front to back (section 7). Each voxel pixel does 12 shadow taps and 8 ambient-occlusion taps, so overdraw is the main cost. If a phone struggles, cut shadow taps to 6 or move clouds to a small cached texture.
- **Every background job has a time budget per frame** (3–4 ms) and works nearest first, so the frame never freezes for long.

---

## 12. Checklist to copy

1. One world grid, one voxel type, square chunks (4 m worked well at 10 cm cells).
2. Merge faces per plane into the fewest one-colour rectangles, across box edges.
3. Mesh a face only if air that can be seen is on the other side; look into neighbouring chunks for faces at the edge.
4. Fast air flood: everything above a column's top is air; flood only below.
5. Counter-clockwise winding from outside; cull back faces.
6. View-cull chunks by bounding box; sort nearest first.
7. Occlusion queries per chunk; hidden chunks test only their box; forget "hidden" when out of view.
8. Detail rings every 7.62 m, cells ×1.25 per ring, aligned to one origin, with 1 m hysteresis. Thin stuff → coarse voxels with a 15% coverage cut-off; big shapes → vertex snapping; tiny things unchanged. Drawing only; gameplay stays fine.
9. Crops as single 13-triangle stalks; wind in the vertex shader from per-vertex alpha; everything else uses the still position.
10. Build only drawing data at load; share voxelization of identical copies; make collision cells lazily near the player.
11. Don't keep CPU copies of meshes the GPU holds.
12. Cap device pixel ratio at 2; redraw shadows only when something changes; give every background job a few ms a frame, nearest first.

---

## 13. Known limits and next steps

These are not done yet, so another game can plan for them:

- **Draw calls grow with the map:** one per visible 4 m chunk (about 1,300 chunks at 144 m before culling). Merging far chunks into bigger batches is the next step for 216 m and beyond.
- **Detail-ring meshes are built on the main thread.** Moving them to a worker would remove the short hitch when an expensive chunk changes ring.
- **Far chunks nobody touched keep their cells** once made. Freeing them would cut memory on big maps.
- **Vertices are unindexed, 28 bytes each.** Four vertices per quad with an index buffer and colour packed into 4 bytes (16 bytes a vertex) would cut vertex memory by about 60%.
- **Collision is one byte per cell.** A bitset would cut it by 4×.
- **Phone frame rates at each map size have not been measured yet.** The page load numbers above come from a software GPU.

## A sea, and big built things (the island)

- A sea is **one water quad to the horizon** at the water line, drawn by the viewer, over a sea-bed frame beyond the world; never cellular water (a 100 m sea of 10 cm cells would be tens of millions of cells). Cellular water stays for ponds and basins. The sea bed inside the world is ordinary ground columns, so open sea chunks mesh to a few merged quads each.
- Stone buildings carry ~2000–4500 pieces each. Their insides (`builtOf`) take 60–400 ms on a desktop, prepared one per 50 ms after load (`World.warm`); `builtOf` fetches each smallest cube's bucket once and tests its middle first (1.2–2× faster than before: the farmhouse 214 → 174 ms, a stone house 186 → 98 ms, the church 552 → 391 ms). The island (104 m, 676 chunks) builds in ~3.5 s and draws ~25–140k triangles walking, ~300k in the overview.

## A world five times bigger (island v2, 232 m)

Measured in Node (build at 20 cm / 10 cm): first try 7.9 s / 24.8 s, heap 523 MB / 1.09 GB. After the fixes below: 20 cm grid 5.5–6 s, ~490 MB heap, 93 MB buffers, 195k boxes, ~1.5M full triangles (~0.5M ground); 10 cm still 19 s and 1 GB, so the island opens at 20 cm (`Scene.floor`). In the browser 25–60k triangles in view on foot, ~350k drawn in the overview.
- Under-ground colours by material in strata (`Scene.innerOf`), not "top colour, darker": boxes halved.
- No per-cell random ground colours (cobbles, roads, sea bed): noise at 1–3 m instead.
- AO cells of 0.4 m on a big world (`Scene.aoCell`): 26 MB instead of 205 MB.
- A door shutting at build must not voxelize the house's cells (it did: 2.7 s); door cells go into the occupancy without `ensure`.
- Detail rings capped at ~1 m cells.
- Glass split out of chunk meshes once per re-mesh, drawn blended only for chunks in view; doors and bikes are small dynamic meshes rebuilt only while they move.
