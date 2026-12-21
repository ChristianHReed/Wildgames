# Voxel engine API

Two standalone modules, zero dependencies, plain TypeScript (also built to JavaScript in `dist/`):

- **`voxelcore`**: the box-voxel look. Any triangle mesh (or a grid of cells) becomes a few long boxes of whole cubes. Only faces open to the air are meshed. Damage carves blocks out and throws them as debris.
- **`shellcore`**: smooth look, voxel logic. A thing draws as its own smooth triangles until it is hurt, then breaks into voxel-sized pieces with flat cut faces; what is no longer joined to the ground falls whole and shatters where it lands.

Both speak the same formats and know nothing about rendering, so they drop into WebGL, WebGPU, three.js, Babylon or a server.

## Getting it

| How | What to do |
| --- | --- |
| Script tag | `<script src="dist/voxel-engine.min.js"></script>`, then `const { voxelize, faces } = VoxelEngine;` |
| ES module | `import { voxelize, faces } from "./dist/voxel-engine.js";` (types in `dist/index.d.ts`) |
| From this folder with a bundler | `npm install path/to/voxel-engine`, then `import { voxelize } from "voxel-engine";` |
| TypeScript source | Copy `voxelcore.ts` and/or `shellcore.ts` into your project. Each is one self-contained file |

`examples/hello.html` is a complete page in about 200 lines: a box-voxel tower and a smooth tree you can click to break. Open it straight from the folder in a browser (no server needed).

## Formats

- **Input triangles**: a flat triangle list, 6 floats a vertex: `x, y, z, r, g, b` (colours 0..1). Indexed meshes must be expanded first. y is up.
- **Output triangles**: a flat triangle list, 7 floats a vertex: `x, y, z, r, g, b, a` (`V = 7`). Upload it as one vertex buffer and draw `TRIANGLES`; compute flat normals in the fragment shader from screen derivatives (`cross(dFdx(p), dFdy(p))`), since none are emitted.
- **Placement**: `{ x, y, z, yaw, scale? }`, a turn about y and then a scale. `Placement` (voxelcore) and `Place` (shellcore) are the same shape.
- **Cube coordinates**: a `Model`'s grid starts at `(ox, oy, oz)` in metres with cubes of size `u`; cube `(i, j, k)` spans `ox + i·u` to `ox + (i+1)·u`. A `Box` holds whole cubes, end-exclusive: `x0 ≤ i < x1`.
- **Colour keys**: `encode(r, g, b, steps = 7)` packs a colour into one int (0 = empty), `decode` unpacks it. Fewer `steps` means fewer shades and longer merged boxes.

## voxelcore

| Call | What it does |
| --- | --- |
| `voxelize(tris, u, { origin?, dims?, solid?, steps? })` → `Model` | Samples a triangle list into cubes of size `u`, gives each cube its majority colour, and greedy-merges runs into boxes. `solid` fills each column between its lowest and highest cube (walls, rocks). `origin`/`dims` fix the grid so variants line up |
| `fromCells(cells, u, origin, dims, { surface? })` → `Model` | The same kind of model from a grid of colour keys you painted yourself, index `(y·nz + z)·nx + x`. Use it for terrain, world chunks and edited voxels |
| `smoothCells(cells, u, origin, dims, { relax?, err?, border?, steps?, alpha? })` → `Float32Array` | The same colour grid meshed as one smooth closed surface: surface nets, relaxed inside each cell, then greedily simplified (flat runs of one colour merged into big triangles; colour borders held). For characters and other things that should look smooth |
| `faces(model, boxes, out, at?, alpha = 1, steps = 7, beyond?)` | Meshes only the faces open to the outside (sealed hollows and joins cost nothing), merged into the fewest rectangles, counter-clockwise from outside, into `out`. `beyond(i, j, k)` says whether a cube just outside the grid is solid, so chunks don't mesh their seams |
| `carve(boxes, x0, y0, z0, x1, y1, z1)` → `Box[]` | Cuts a block (cube coords, end-exclusive) out of `boxes` in place. Boxes it touches split at its edges. Returns what was removed |
| `blow(model, boxes, seed, k, hash, size = 0.15)` → `Box[]` | A deterministic hit: the same `(seed, k)` always cuts the same hole, so every client agrees. `hash(a, b, c)` returns 0..1 |
| `new Out()` | A growing vertex list: `vert(...)`, `quad(...)`, `verts`, `floats` (a view, copy it if you keep it) |
| `new Debris(ground?, max?, gravity?)` | Flying box pieces. `throwBoxes(model, removed, at, want?, speed?)`, `throwBox(...)`, `step(dt, waterY?)`, `mesh()` → `Out` |

```js
const m = voxelize(tris, 0.1);                 // a model: m.boxes are its boxes
const left = m.boxes.slice();                  // keep a copy per copy you can hurt
const out = new Out(); faces(m, left, out, { x: 0, y: 0, z: 0, yaw: 0 });
draw(out.floats);

const gone = carve(left, 4, 10, 4, 8, 14, 8);  // a 40 cm hole at cube (4..8, 10..14, 4..8)
debris.throwBoxes(m, gone, at, 20);
// re-run faces(m, left, ...) and draw that; each frame: debris.step(dt); draw(debris.mesh().floats)
```

## shellcore

| Call | What it does |
| --- | --- |
| `shellOf(tris, smin, vol?, hid?)` → `Shell` | A kind of thing from its triangles (6-float input, in its own space). `smin` is the smallest piece it breaks into (your grid size). `vol` (a list of `Stuff`: boxes, cylinders, ellipsoids) says what it is made of, so rooms and cavities stay hollow when it breaks; `hid` flags triangles nobody sees while it is whole |
| `prepare(shell)` | Works out the shell's inside now, so the first hit doesn't stall |
| `new Breakable(shell)` | One copy that can be hurt. Positions are in its own space (`toLocal(at, x, y, z)` converts a world point) |
| `b.blow(x, y, z, R)` / `b.blowIn(lo, hi, inside)` → `Piece[]` | Knock out a ball, or any shape (`inside(x, y, z)` within the bounds `lo..hi`). Returns the smallest pieces knocked off |
| `b.collapse()` → `Piece[]` | Takes off whatever is no longer joined to the ground. `b.fallCaps` then holds the faces that close its cut |
| `b.surface()` → `Float32Array` | What to draw (own space): the smooth triangles while whole, then the pieces plus flat caps over every cut |
| `b.stuffNear(x, y, z, r)` | 0 none of the thing here, 1 some still here, 2 only cut-away stuff. Use it to aim (`=== 1` is a hit). `b.holds(x, y, z)` only says whether that cube has not been cut |
| `place(tris, at)` → `Float32Array` | A 7-float triangle list moved from own space into the world |
| `new Chunks(ground?, waterY?, maxBits?, maxTris?, gravity?)` | Flying smooth pieces: they bounce, split on hard landings, sink in water and fade |
| `chunks.throwPieces(pieces, at, want?, speed?, life?, cubes?)` | Fling pieces. Pass the `Shell` as `cubes` to throw each as a solid chunk shaped like the thing; `true` throws plain cubes |
| `chunks.drop(pieces, at, cluster, spin?, extra?, solidOf?, life?)` | Let pieces fall as one lump that breaks into parts about `cluster` across where it hits the ground (a felled tree). Pass `b.fallCaps` as `extra` |
| `chunks.topple(tris, bottom, top, life?, push?)` | A cut stalk falls over on its foot and lies down |
| `chunks.step(dt)`, `chunks.mesh()` | Advance and draw (7-float world-space triangles) |
| `clipPoly`, `clipToBox`, `split`, `chunkOf`, `cellKey` | The building blocks above, for your own breaking rules |

```js
const shell = shellOf(treeTris, 0.1); prepare(shell);
const tree = new Breakable(shell), at = { x: 3, y: 0, z: 0, yaw: 0.4 };
// on a hit at world point p:
const [x, y, z] = toLocal(at, p[0], p[1], p[2]);
if (tree.stuffNear(x, y, z, 0.05) === 1) {
  chunks.throwPieces(tree.blow(x, y, z, 0.3), at, 30, 1.5, 6, shell);
  const falling = tree.collapse();
  if (falling.length) chunks.drop(falling, at, 0.5, 1.1, tree.fallCaps);
}
// each frame: chunks.step(dt); draw(place(tree.surface(), at)); draw(chunks.mesh())
```

## Doing more with it

The farm demo (`farm/`, built to `index.html`) shows the engine running a whole world: 4 m chunk models on one grid, snap-and-stretch building, structures made of real parts, crops of single stalks, flowing water, tools, and distance detail rings. Its code is app code, not part of the library, but it is the best reference for how far the engine goes. `PERFORMANCE.md` lists what has been measured and what is still slow.
