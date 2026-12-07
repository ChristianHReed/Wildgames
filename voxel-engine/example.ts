// Smoke test / usage example. Run: npx esbuild example.ts --bundle --platform=node | node
import { voxelize, faces, blow, Out, Debris } from "./voxelcore";

// 1. any triangle list, 6 floats/vertex (x,y,z,r,g,b). Here: a 1x1x4 red pole.
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, g: number, b: number) => {
  const c = (i: number) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  const out: number[] = [];
  for (const f of [[1,3,7,5],[0,4,6,2],[2,6,7,3],[0,1,5,4],[4,5,7,6],[0,2,3,1]])
    for (const k of [0,1,2,0,2,3]) out.push(...c(f[k]!), r, g, b);
  return out;
};
const tris = box(0, 0, 0, 0.2, 2, 0.2, 0.8, 0.2, 0.2);

// 2. voxelize: cube size 0.05 -> merged into stretched boxes
const m = voxelize(tris, 0.05);
console.log("cubes", m.cubes, "boxes", m.boxes.length);   // pole = 1 box

// 3. mesh the intact thing once (share it between many instances)
const whole = new Out(); faces(m, m.boxes, whole);
console.log("intact tris", whole.verts / 3);

// 4. damage: carve a block out where a blow lands, mesh what is left, throw the removed boxes
const hash = (a: number, b: number, c: number) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };
const left = m.boxes.slice(), debris = new Debris(() => 0);
const gone = blow(m, left, /*seed*/ 42, /*blow number*/ 0, hash);
debris.throwBoxes(m, gone, { x: 0, y: 0, z: 0, yaw: 0 }, 20);
const hurt = new Out(); faces(m, left, hurt, { x: 0, y: 0, z: 0, yaw: 0 });
console.log("pole split into", left.length, "boxes;", debris.bits.length, "pieces thrown; tris", hurt.verts / 3);

// 5. each frame: debris.step(dt); const d = debris.mesh(); upload d.floats (7 floats/vertex: xyz rgba)
debris.step(0.016); console.log("debris tris", debris.mesh().verts / 3);
