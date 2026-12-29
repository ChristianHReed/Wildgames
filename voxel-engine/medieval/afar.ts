/**
 * The towns and the castle seen from afar, where their voxels are not loaded (farm/far.ts): each building as a plain block
 * with its roof on, in its own colours, so there is a town on the horizon and a castle on its hill to ride toward.
 */
import { M, type RGB } from "./kit";
import { ASH, ashFar } from "./ash";
import { serpentFar, SKULL } from "./serpent";
import { CHURCH } from "./masonry";
import { BEACON_AT, CLIFF, CUT, D, GATE_AT, HALL_AT, LEVEL, ROOMS, RUNS } from "./castle";
import { CRAG, GATEWAY, RAMPART } from "./giant";
import { HALL } from "./jarlhall";
import { TURF } from "./longhouse";
import { BELL_AT, CHURCH_AT, HOUSES as MILLFORD_HOUSES } from "./millford";
import { BEACON, HOUSES as SALTMOUTH_HOUSES } from "./saltmouth";
import { HOUSES, TOWER } from "./town";
import { BARROWS, LEVEL as BARROW_Y, SIGN, STONES } from "./barrows";
import { turfAt } from "./mounds";
import { within, type Post } from "./plan";
import type { TownHouse } from "./kit";

type H = (x: number, z: number) => number;
type V3 = [number, number, number];
/** a thing's far shape: its origin (it goes with the ground tile that is under), and its triangles (6 floats a corner) */
type Shape = { x: number; z: number; tris: number[] };
const ROOF = { thatch: M.thatchB, shingle: M.shingleA, slate: M.slateA, turf: TURF[0] as RGB }, dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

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
const house = (h: H) => (o: TownHouse & Post): Shape => { const turf = o.roof === "turf"; return gabled(o, h(o.x, o.z), o.hx, o.hz, 0.2 + o.floors * 2.9 - 0.2, o.hz * (turf ? 0.95 : 1.1), turf ? M.oak : o.daub, turf ? M.stoneB : o.floors > 1 ? M.stone : o.daub, ROOF[o.roof]); };
/** a row of merlons along x at z */
function teeth(box: (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, side: RGB) => void, a0: number, a1: number, z0: number, z1: number, y: number) { box(a0, y, z0, a1, y + 0.95, z1, M.stone); const n = Math.round((a1 - a0) / 2); for (let k = 0; k < n; k++) { const x = a0 + ((k + 0.25) * (a1 - a0)) / n; box(x, y + 0.95, z0, x + 1.05, y + 1.7, z1, M.stoneA); } }

let made: Map<string, number[]> | null = null;
const SQ = 32;
function all(h: H): Shape[] {
  const out: Shape[] = [...HOUSES, ...MILLFORD_HOUSES, ...SALTMOUTH_HOUSES].map(house(h)), y = LEVEL;
  // the castle's longhouses: plank walls under turf
  for (const o of ROOMS) { const yw = 0.2 + o.floors * 2.9 - 0.2; out.push(gabled(o, h(o.x, o.z), o.hx, o.hz, yw, o.hz * 0.95, M.oak, M.stoneB, TURF[0])); }
  for (const o of [TOWER, BEACON]) out.push(shape({ x: o.x, z: o.z, yaw: 0 }, h(o.x, o.z), (_t, box) => { box(-2.75, -1, -2.75, 2.75, 10, 2.75, M.stone); for (const s of [-1, 1]) { teeth(box, -3.1, 3.1, s * 3 - 0.2, s * 3 + 0.2, 10); box(s * 3 - 0.2, 10, -3, s * 3 + 0.2, 11, 3, M.stone); } }));
  out.push(gabled(CHURCH_AT, h(CHURCH_AT.x, CHURCH_AT.z), CHURCH.hx, CHURCH.hz, CHURCH.wall, CHURCH.hx * 1.05, M.stone, M.stone, M.slateA, true));
  out.push(shape(BELL_AT, h(CHURCH_AT.x, CHURCH_AT.z), (tri, box) => { box(-1.95, -1, -1.95, 1.95, 11, 1.95, M.stone); const q = 2.25, c: V3[] = [[-q, 11, -q], [q, 11, -q], [q, 11, q], [-q, 11, q]]; for (let k = 0; k < 4; k++) tri(c[(k + 1) % 4]!, c[k]!, [0, 15.6, 0], k % 2 ? M.slateA : M.slateB); }));
  // the castle: the giants' wall run by run, the gate with its two standing stones, the cut hill, the jarl's hall
  for (const w of RUNS) out.push(shape(w.at, y, (_t, box) => { const L = w.len / 2; box(-L, -2, -RAMPART.half, L, RAMPART.walk, RAMPART.half, M.stone); teeth(box, -L, L, RAMPART.half - 0.45, RAMPART.half, RAMPART.walk); }));
  out.push(shape(GATE_AT, y, (_t, box) => {
    const { hx, way, arch } = GATEWAY, z = RAMPART.half, W = RAMPART.walk;
    for (const e of [-1, 1]) { box(e < 0 ? -hx : way, -2, -z, e < 0 ? -way : hx, W, z, M.stone); box(e * 3.7 - 0.95, -1, z, e * 3.7 + 0.95, 8.2, z + 1.1, M.stoneB); }
    box(-way, arch, -z, way, W, z, M.stone); box(-2.8, W, -1.2, 2.8, W + 2.5, 0.9, M.plankB); box(-3.1, W + 2.5, -1.45, 3.1, W + 3.3, 1.45, TURF[1]);
  }));
  for (const [x, z, a, b] of [[-24, CUT - 1, 16, 1], [24, CUT - 1, 16, 1], [0, CUT - 11, 8.4, 1], [-9.4, CUT - 5.5, 1, 5.5], [9.4, CUT - 5.5, 1, 5.5]] as const) out.push(shape(D(x, z), y, (_t, box) => { box(-a, -1, -b, a, CLIFF, b, CRAG[0]!, CRAG[2]!); }));
  out.push(shape(BEACON_AT, y + CLIFF, (_t, box) => { box(-0.9, 0, -0.9, 0.9, 2.6, 0.9, CRAG[1]!); box(-0.4, 2.9, -0.4, 0.4, 3.8, 0.4, M.gold); }));
  out.push(gabled(HALL_AT, y, HALL.hx, HALL.hz, HALL.wall, HALL.hx * 0.95, M.oak, M.stoneB, TURF[0], true));
  out.push(shape({ ...ASH, yaw: 0 }, h(ASH.x, ASH.z), (tri) => ashFar(tri)));
  out.push(shape({ ...SKULL, yaw: 0 }, 0, (tri) => serpentFar(tri)));
  // the grave mounds, and the stones between them
  for (const o of BARROWS) out.push(shape(o, BARROW_Y, (tri, box) => {
    const n = 14, R = o.m.R, at = (k: number, r: number): V3 => { const a = (k / n) * Math.PI * 2; return [Math.sin(a) * r, r >= R ? -0.5 : turfAt(o.m, r), Math.cos(a) * r]; }, rs = [R, R * 0.72, R * 0.4];
    for (let k = 0; k < n; k++) { for (let i = 0; i < 2; i++) { const a = at(k, rs[i]!), b = at(k + 1, rs[i]!), c = at(k + 1, rs[i + 1]!), e = at(k, rs[i + 1]!); tri(a, b, c, TURF[(k + i) % 2]!); tri(a, c, e, TURF[(k + i) % 2]!); } tri(at(k, rs[2]!), at(k + 1, rs[2]!), [0, turfAt(o.m, 0), 0], TURF[k % 2]!); }
    box(-o.m.pw - 0.5, -0.5, o.m.mouth - 1.5, o.m.pw + 0.5, o.m.ph, o.m.mouth + 0.4, M.stoneB);
  }));
  for (const s of [...STONES, { ...SIGN, high: 2.3 }]) out.push(shape(s, BARROW_Y, (_t, box) => box(-0.32, -0.5, -0.16, 0.32, s.high, 0.16, M.stoneA)));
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
