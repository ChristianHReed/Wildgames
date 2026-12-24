/**
 * The towns and the castle seen from afar, where their voxels are not loaded (farm/far.ts): each building as a plain block
 * with its roof on, in its own colours, so there is a town on the horizon and a castle on its hill to ride toward.
 */
import { M, type RGB } from "./kit";
import { DRUM, GATE, HALL, KEEP, WALL, CHURCH } from "./masonry";
import { C, GATE_AT, HALL_AT, KEEP_AT, LEVEL, ROOMS, TOWERS, TX, TZ } from "./castle";
import { BELL_AT, CHURCH_AT, HOUSES as MILLFORD_HOUSES } from "./millford";
import { BEACON, HOUSES as SALTMOUTH_HOUSES } from "./saltmouth";
import { HOUSES, TOWER } from "./town";
import { within, type Post } from "./plan";
import type { TownHouse } from "./kit";

type H = (x: number, z: number) => number;
type V3 = [number, number, number];
/** a thing's far shape: its origin (it goes with the ground tile that is under), and its triangles (6 floats a corner) */
type Shape = { x: number; z: number; tris: number[] };
const ROOF = { thatch: M.thatchB, shingle: M.shingleA, slate: M.slateA }, dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** draws in a thing's own space, set in the world */
function shape(o: Post, y0: number, draw: (tri: (a: V3, b: V3, c: V3, col: RGB) => void, box: (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: RGB, top?: RGB) => void) => void): Shape {
  const tris: number[] = [], put = (p: V3, c: RGB) => { const [x, z] = within(o, p[0], p[2]); tris.push(x, y0 + p[1], z, c[0], c[1], c[2]); };
  const tri = (a: V3, b: V3, c: V3, col: RGB) => { put(a, col); put(b, col); put(c, col); };
  const quad = (a: V3, b: V3, c: V3, d: V3, col: RGB) => { tri(a, b, c, col); tri(a, c, d, col); };
  draw(tri, (xa, ya, za, xb, yb, zb, side, top = side) => {
    quad([xa, ya, zb], [xb, ya, zb], [xb, yb, zb], [xa, yb, zb], side); quad([xb, ya, za], [xa, ya, za], [xa, yb, za], [xb, yb, za], side);
    quad([xb, ya, zb], [xb, ya, za], [xb, yb, za], [xb, yb, zb], dim(side, 0.93)); quad([xa, ya, za], [xa, ya, zb], [xa, yb, zb], [xa, yb, za], dim(side, 0.93)); quad([xa, yb, zb], [xb, yb, zb], [xb, yb, za], [xa, yb, za], top);
  });
  return { x: o.x, z: o.z, tris };
}
/** walls to `yw` and a pitched roof over them, its ridge along x (or z) */
function gabled(o: Post, y0: number, hx: number, hz: number, yw: number, rise: number, wall: RGB, foot: RGB, roof: RGB, alongZ = false) {
  return shape(o, y0, (tri, box) => {
    box(-hx, -1, -hz, hx, Math.min(yw, 2.7), hz, foot); if (yw > 2.7) box(-hx, 2.7, -hz, hx, yw, hz, wall);
    const a = alongZ ? hz : hx, s = alongZ ? hx : hz, v = (l: number, y: number, n: number): V3 => (alongZ ? [-n, y, l] : [l, y, n]), e = 0.35, eave = yw - e * rise / s;
    for (const g of [-1, 1]) { const p: [V3, V3, V3] = [v(g * a, yw, -g * s), v(g * a, yw, g * s), v(g * a, yw + rise, 0)]; if (alongZ === g > 0) tri(p[0], p[1], p[2], wall); else tri(p[0], p[2], p[1], wall); }
    for (const g of [-1, 1]) { const p = v(-a - e, eave, g * (s + e)), q = v(a + e, eave, g * (s + e)), r = v(a + e, yw + rise, 0), u = v(-a - e, yw + rise, 0); if (g > 0) { tri(p, q, r, roof); tri(p, r, u, roof); } else { tri(q, p, u, dim(roof, 0.92)); tri(q, u, r, dim(roof, 0.92)); } }
  });
}
const house = (h: H) => (o: TownHouse & Post): Shape => gabled(o, h(o.x, o.z), o.hx, o.hz, 0.2 + o.floors * 2.9 - 0.2, o.hz * 1.1, o.daub, o.floors > 1 ? M.stone : o.daub, ROOF[o.roof]);
/** a round tower: a drum of eight sides, wider at its battlements */
const drum = (o: Post, y0: number, r: number, top: number) => shape(o, y0, (tri) => {
  const n = 8, at = (k: number, R: number, y: number): V3 => { const a = (k / n) * Math.PI * 2 + 0.39; return [Math.cos(a) * R, y, Math.sin(a) * R]; };
  for (let k = 0; k < n; k++) for (const [R, a, b] of [[r, -2, top], [r + 0.35, top, top + 1.6]] as const) { const c = dim(M.stone, k % 2 ? 1 : 0.95); tri(at(k, R, a), at(k, R, b), at(k + 1, R, b), c); tri(at(k, R, a), at(k + 1, R, b), at(k + 1, R, a), c); tri([0, b, 0], at(k + 1, R, b), at(k, R, b), M.stoneB); }
});
/** a row of merlons along x at z */
function teeth(box: (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: RGB) => void, a0: number, a1: number, z0: number, z1: number, y: number) { box(a0, y, z0, a1, y + 0.95, z1, M.stone); const n = Math.round((a1 - a0) / 2); for (let k = 0; k < n; k++) { const x = a0 + ((k + 0.25) * (a1 - a0)) / n; box(x, y + 0.95, z0, x + 1.05, y + 1.7, z1, M.stoneA); } }

let made: Map<string, number[]> | null = null;
const SQ = 32;
function all(h: H): Shape[] {
  const out: Shape[] = [...HOUSES, ...MILLFORD_HOUSES, ...SALTMOUTH_HOUSES, ...ROOMS].map(house(h)), y = LEVEL;
  for (const o of [TOWER, BEACON]) out.push(shape({ x: o.x, z: o.z, yaw: 0 }, h(o.x, o.z), (_t, box) => { box(-2.75, -1, -2.75, 2.75, 10, 2.75, M.stone); for (const s of [-1, 1]) { teeth(box, -3.1, 3.1, s * 3 - 0.2, s * 3 + 0.2, 10); box(s * 3 - 0.2, 10, -3, s * 3 + 0.2, 11, 3, M.stone); } }));
  out.push(gabled(CHURCH_AT, h(CHURCH_AT.x, CHURCH_AT.z), CHURCH.hx, CHURCH.hz, CHURCH.wall, CHURCH.hx * 1.05, M.stone, M.stone, M.slateA, true));
  out.push(shape(BELL_AT, h(CHURCH_AT.x, CHURCH_AT.z), (tri, box) => { box(-1.95, -1, -1.95, 1.95, 11, 1.95, M.stone); const q = 2.25, c: V3[] = [[-q, 11, -q], [q, 11, -q], [q, 11, q], [-q, 11, q]]; for (let k = 0; k < 4; k++) tri(c[(k + 1) % 4]!, c[k]!, [0, 15.6, 0], k % 2 ? M.slateA : M.slateB); }));
  // the castle: its walls, module by module as they stand
  const wall = (x: number, z: number, yaw: number): Shape => shape({ x: C.x + x, z: C.z + z, yaw }, y, (_t, box) => { box(-WALL.run / 2, -2, -WALL.half, WALL.run / 2, WALL.walk, WALL.half, M.stone); teeth(box, -WALL.run / 2, WALL.run / 2, WALL.half - 0.18, WALL.half + 0.24, WALL.walk); });
  for (let k = -3; k <= 3; k++) out.push(wall(k * WALL.run, -TZ, Math.PI), wall(k * WALL.run, TZ, 0));
  for (let k = -2.5; k <= 2.5; k++) out.push(wall(-TX, k * WALL.run, -Math.PI / 2));
  for (const s of [-1, 1]) for (const k of [0.5, 1.5]) out.push(wall(TX, s * (GATE.hx + k * WALL.run), Math.PI / 2));
  for (const o of TOWERS) out.push(drum(o, y, DRUM.r, DRUM.top));
  out.push(shape(GATE_AT, y, (_t, box) => { const { hx, hz, way, arch, roof } = GATE; for (const e of [-1, 1]) { box(e < 0 ? -hx : way, -2, -hz, e < 0 ? -way : hx, roof, hz, M.stone); box(e * (hx - 2) - 1.4, -2, hz, e * (hx - 2) + 1.4, roof, hz + 0.8, M.stone); box(e * 3 - 0.42, 4.6, hz + 0.03, e * 3 + 0.42, 8.2, hz + 0.1, M.blue); } box(-way, arch, -hz, way, roof, hz, M.stone); teeth(box, -hx, hx, hz - 0.1, hz + 0.3, roof); teeth(box, -hx, hx, -hz - 0.3, -hz + 0.1, roof); }));
  out.push(shape(KEEP_AT, y, (tri, box) => {
    const { hx, hz, floors } = KEEP, t = floors * 2.9 + 1; box(-hx, -1, -hz, hx, t, hz, M.stone, M.stoneB); for (const s of [-1, 1]) teeth(box, -hx - 0.3, hx + 0.3, s * hz - 0.2, s * hz + 0.2, t);
    for (const e of [-1, 1]) { const x = e * (hx - 0.35), z = hz - 0.35, q = 0.95; box(x - q, t - 1, z - q, x + q, t + 2.4, z + q, M.stoneA); const c: V3[] = [[x - q, t + 2.4, z - q], [x + q, t + 2.4, z - q], [x + q, t + 2.4, z + q], [x - q, t + 2.4, z + q]]; for (let k = 0; k < 4; k++) tri(c[(k + 1) % 4]!, c[k]!, [x, t + 4.6, z], M.slateB); }
  }));
  out.push(gabled(HALL_AT, y, HALL.hx, HALL.hz, HALL.wall, HALL.hx * 1.05, M.stone, M.stone, M.slateA, true));
  return out;
}
/** what stands in a square of ground (32 m or a multiple of it), as triangles: x y z r g b a corner */
export function farThings(x0: number, z0: number, size: number, h: H): number[] {
  if (!made) { made = new Map(); for (const s of all(h)) { const k = `${Math.floor(s.x / SQ)}:${Math.floor(s.z / SQ)}`; const l = made.get(k); if (l) l.push(...s.tris); else made.set(k, s.tris); } }
  const out: number[] = [], i0 = Math.floor(x0 / SQ), j0 = Math.floor(z0 / SQ), n = size / SQ;
  if (n < 4) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push(...(made.get(`${i0 + i}:${j0 + j}`) ?? []));
  else for (const [k, l] of made) { const [i, j] = k.split(":").map(Number) as [number, number]; if (i >= i0 && i < i0 + n && j >= j0 && j < j0 + n) for (const v of l) out.push(v); }
  return out;
}
