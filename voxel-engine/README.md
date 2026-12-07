# Voxel engine

A standalone box-voxel engine (`voxelcore.ts`), plus a farm test scene that runs as a web app and is rebuilt from the engine in this folder.

**Farm test, online:** https://christianhreed.github.io/Wildgames/voxel-engine/
It shows a farmhouse beside a forest, a pickup truck, a wheat field and a watermelon field. You start on foot in front of the house.

| | Computer | iPhone / iPad |
| --- | --- | --- |
| Walk, look | Click to capture the mouse, then WASD + mouse. Shift runs | Left thumb is a joystick (push it all the way to run), right thumb looks |
| Jump | Space | Jump button |
| Break | Left click | Tap with the ⛏ tool |
| Place a block | Right click | Pick a colour (switches to 🧱), then tap |
| Block colour | 1–7 or the mouse wheel | Colour buttons |
| Overview camera | F or the Overview button (drag to orbit, right-drag to pan, scroll or pinch to zoom) | Overview button |

Breaking cuts a chunk out of whatever is under the cross with the engine's `carve`, re-meshes just that object with `faces`, and throws the pieces as `Debris`. Placed blocks sit on a 0.5 m grid. You can walk through the crops but cut them with a click or a tap. `?view=orbit` opens in the overview, and `?yaw=&pitch=&dist=&tx=&tz=` set its camera. The bar at the bottom shows triangle counts, build time and frame rate, so you can compare before and after an engine change.

## Working on it

```sh
cd voxel-engine
npm install        # esbuild only
npm run build      # farm/*.ts + voxelcore.ts -> index.html (commit it; GitHub Pages serves it)
npm run stats      # boxes, triangles and build ms per model, in Node
npm run example    # the engine's smoke test
```

The farm test imports `voxelcore.ts` directly, so `npm run build` after any engine change keeps the app in step. Compare `npm run stats` before and after an optimisation. Known performance issues to work through are in [PERFORMANCE.md](PERFORMANCE.md).

| File | What it is |
| --- | --- |
| `voxelcore.ts` | The engine. Start here |
| `example.ts` | Smoke test and usage walk-through |
| `reference-siege-party-voxel.ts` | How it was wired into Siege Party. Read it for ideas, don't import it (its imports point into the game) |
| `farm/farm-scene.ts` | The farm scene: each thing is a triangle list, voxelized once and meshed once, then drawn as many instances |
| `farm/viewer.ts` | WebGL2 app: instanced draws, flat normals from screen derivatives, sun shadow map (redrawn only when the world changes), fog, controls |
| `farm/world.ts` | The live world: solid-point test, ray picking, breaking (carve + own mesh) and placing blocks |
| `farm/player.ts` | First-person walker: collision, gravity, jump, step-up |
| `farm/stats.ts` | Prints per-model stats |
| `index.html` | The built app (generated) |

---


Voxels that are **boxes, not fixed cubes**. A long pole or plank is one voxel; a roof course is one flat voxel.
Every box edge sits on a whole-cube boundary, so any box can still be cut into cubes.

Files
- `voxelcore.ts` — the engine. Standalone, zero dependencies, plain TypeScript. **Start here.**
- `example.ts` — runnable smoke test and usage walk-through.
- `reference-siege-party-voxel.ts` — how it was wired into the Siege Party game (hp→blows, hurt-only meshes, watching a sim). Game-specific; read for ideas, don't import.

## How the engine works
1. `voxelize(tris, u)` — triangle list (6 floats/vertex: x,y,z,r,g,b) → sampled into cubes of size `u` → each cube takes its majority colour (colours snap to `steps` shades, default 7, so shades merge) → greedy-merged into long boxes (x, then z, then y). `solid:true` fills columns (walls, rocks). `origin`/`dims` fix the grid so variants line up.
2. `faces(model, boxes, out, placement)` — meshes **only faces open to the outside air** (flood-fill, so sealed hollows and joins between boxes cost nothing), merged into the fewest rectangles. Output: 7 floats/vertex (x,y,z,r,g,b,a), triangle list.
3. `carve(boxes, x0..z1)` / `blow(model, boxes, seed, k, hash)` — cut a block out in place. Boxes it touches split at its edges (a plank becomes two planks); the removed boxes are returned. `blow` is deterministic per (seed, k): same hit → same hole on every client.
4. `Debris` — flying/bouncing/fading box pieces. `throwBoxes(model, removed, placement)`, `step(dt)`, `mesh()`.

## Pattern for a game (what worked)
- Intact things: voxelize once per model variant, mesh once, draw as shared/instanced geometry.
- Hurt things only: keep a per-object `boxes` copy; apply `blow` once per N% of hp lost (blow count = floor(lostFraction / 0.03)); re-run `faces` and draw that object's own mesh instead of the shared one. Cap re-meshes per frame (~4).
- Destroyed: `throwBoxes` the remaining boxes with a piece cap (`want`).
- Keep it view-only: derive damage from hp so saves/networking/AI never change.

## Tuning (cost vs look)
- Cube size `u`: ~0.05 of a building tile for buildings, 0.12 for blobby trees (big win), 0.06 small props.
- `steps` (colour shades): fewer = longer boxes = fewer triangles.
- Measured in Siege Party: fixed cubes ≈ 695k tris for the test scene; boxes ≈ 189k; smooth meshes ≈ 72k. Trees (blobby foliage) are the worst case.

## Vertex format notes
Input from other formats: expand indexed meshes to a flat triangle list and use per-triangle colour in all three vertices' r,g,b (the first vertex's colour is used). Output y is up; yaw rotates about Y.

## Known limits / ideas
- No collapse of floating chunks after a carve.
- Shadow-pass proxy meshes and distance LOD (smooth far, voxel near) not done.
- Memory: grid arrays are per-model (nx·ny·nz); keep `u` coarse for big objects.
