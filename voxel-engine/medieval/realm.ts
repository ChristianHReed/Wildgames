/**
 * The realm's bare ground: 8 km by 6 km shaped after the reference map, one height every 4 m with the relief that
 * Terrain Diffusion's detailed stage made (terrain/: how realm.bin is baked), read as a smooth surface, plus a little
 * noise for what is smaller than that. x runs east, z south, (0, 0) is the middle of the map.
 *
 * The map's edges are finished here: a wall of mountains along the east, and on the other sides the land comes down to
 * a ragged coast with open sea past it. Rivers are cut through it too, from the hills and the lake down to the sea.
 */
import bytes from "./realm.bin";
import { noise } from "../farm/farm-scene";

/** metres a height sample; the realm's size in samples */
export const CELL = 4;
let W = 0, H = 0, FW = 0, FH = 0, ground = new Int16Array(0), wood = new Uint8Array(0);

/** unpack the map (once, before the world is built) */
export async function loadRealm() {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  [W, H, FW, FH] = [6, 8, 10, 12].map((o) => v.getUint16(o, true)) as [number, number, number, number];
  const raw = new Uint8Array(await new Response(new Blob([bytes.subarray(14) as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer());
  const n = W * H;
  ground = new Int16Array(n);
  for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) {
    const d = ((raw[i]! | (raw[n + i]! << 8)) << 16) >> 16;
    ground[i] = d + (k ? ground[i - 1]! : 0) + (j ? ground[i - W]! : 0) - (j && k ? ground[i - W - 1]! : 0);
  }
  wood = raw.slice(2 * n, 2 * n + FW * FH);
}

const at = (i: number, j: number) => ground[(j < 0 ? 0 : j >= H ? H - 1 : j) * W + (i < 0 ? 0 : i >= W ? W - 1 : i)]!;
/** the map's own height: a smooth surface through the samples (a quadratic B-spline) */
function bakedAt(x: number, z: number) {
  const gx = x / CELL + W / 2, gz = z / CELL + H / 2, i = Math.floor(gx), j = Math.floor(gz), a = gx - i, b = gz - j;
  const u0 = 0.5 * (1 - a) * (1 - a), u2 = 0.5 * a * a, u1 = 1 - u0 - u2, v0 = 0.5 * (1 - b) * (1 - b), v2 = 0.5 * b * b, v1 = 1 - v0 - v2;
  if (i > 0 && j > 0 && i < W - 1 && j < H - 1) {
    const o = j * W + i, g = ground;
    return 0.1 * (v0 * (u0 * g[o - W - 1]! + u1 * g[o - W]! + u2 * g[o - W + 1]!) + v1 * (u0 * g[o - 1]! + u1 * g[o]! + u2 * g[o + 1]!) + v2 * (u0 * g[o + W - 1]! + u1 * g[o + W]! + u2 * g[o + W + 1]!));
  }
  let s = 0;
  for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) s += (q === 0 ? v0 : q === 1 ? v1 : v2) * (p === 0 ? u0 : p === 1 ? u1 : u2) * at(i + p - 1, j + q - 1);
  return s * 0.1;
}
const ease = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// ── the edges ──
/** half the map's size (m) */
const HX = 4096, HZ = 2896;
/** the open sea's bed */
const SEA_BED = -11;
/** how far the mountain wall has risen here, 0 (its foot) .. 1 */
const wallAt = (x: number, z: number) => x < 3000 ? 0 : ease(3330, 3900, x + (noise(z * 0.0045, x * 0.002, 311) - 0.5) * 420 + (noise(x * 0.016, z * 0.016, 312) - 0.5) * 130);
const ridge = (x: number, z: number, f: number, seed: number) => 1 - Math.abs(2 * noise(x * f, z * f, seed) - 1);
/** past the mountains the land ends too, though nobody gets there */
const BEYOND = 5050;
/** how far inside the coast (m, ragged) a place near an edge is */
function inland(x: number, z: number) {
  const d = Math.min(z + HZ, HZ - z, x + HX, BEYOND - x);
  return d > 700 ? d : d - 130 + (noise(x * 0.004, z * 0.004, 314) - 0.5) * 300 + (noise(x * 0.017, z * 0.017, 315) - 0.5) * 90 + (noise(x * 0.06, z * 0.06, 316) - 0.5) * 22;
}
function edged(x: number, z: number, h: number) {
  const w = wallAt(x, z);
  if (w > 0) {
    const u = x + (noise(x * 0.006, z * 0.006, 324) - 0.5) * 190, v = z + (noise(x * 0.006, z * 0.006, 325) - 0.5) * 190;
    const big = ridge(u, v, 0.0031, 317), top = 56 + 50 * big + 28 * ridge(v, u, 0.0083, 318) + 13 * ridge(u, v, 0.021, 319) + 7 * ridge(x, z, 0.055, 320);
    // a cliff runs along it a third of the way up: nobody walks over
    h += (top + Math.max(0, h - top) * (1 - w) - h) * (w * 0.62 + 0.38 * ease(0.36, 0.42, w));
  }
  const k = ease(0, 330, inland(x, z));
  return k < 1 ? Math.min(h, SEA_BED + (h - SEA_BED) * k) : h;
}

// ── the rivers ──
/** each from its mouth up to where it rises: points on the map (m), and how wide it is at either end */
const RIVERS: { wide: [number, number]; at: [number, number][] }[] = [
  // out of the lake, through a gorge, to the southern gulf
  { wide: [12, 9], at: [[1175, 1800], [1132, 1690], [1138, 1570], [1112, 1450], [1130, 1320], [1112, 1190], [1150, 1070], [1190, 960], [1262, 890], [1324, 815], [1376, 745], [1440, 680], [1540, 596]] },
  // down from the snows into the lake
  { wide: [8, 3], at: [[2440, 545], [2540, 632], [2612, 684], [2690, 690], [2760, 672], [2828, 612], [2876, 556], [2920, 490]] },
  // the long one across the north, to the inlets
  { wide: [12, 4], at: [[600, -1080], [692, -1076], [800, -1052], [908, -1068], [1052, -1050], [1196, -1092], [1340, -1172], [1484, -1284], [1628, -1322], [1772, -1306], [1916, -1276], [2060, -1244]] },
  // the south-west
  { wide: [11, 4], at: [[-790, 1915], [-736, 1828], [-692, 1756], [-620, 1684], [-548, 1612], [-476, 1570], [-332, 1556], [-188, 1570], [-44, 1546], [100, 1492]] },
];
type Reach = { ax: number; az: number; bx: number; bz: number; wa: number; wb: number };
/** the stretches of river near each 128 m square of the map */
const REACH = 128, reaches = new Map<number, Reach[]>();
for (const r of RIVERS) for (let i = 0; i + 1 < r.at.length; i++) {
  const [ax, az] = r.at[i]!, [bx, bz] = r.at[i + 1]!, n = r.at.length - 1, wide = (k: number) => r.wide[0] + (r.wide[1] - r.wide[0]) * (k / n), s: Reach = { ax, az, bx, bz, wa: wide(i), wb: wide(i + 1) };
  for (let v = Math.floor((Math.min(az, bz) - 90) / REACH); v <= Math.floor((Math.max(az, bz) + 90) / REACH); v++) for (let u = Math.floor((Math.min(ax, bx) - 90) / REACH); u <= Math.floor((Math.max(ax, bx) + 90) / REACH); u++) {
    const k = v * 4096 + u; let l = reaches.get(k); if (!l) reaches.set(k, (l = [])); l.push(s);
  }
}
function carved(x: number, z: number, h: number) {
  const l = reaches.get(Math.floor(z / REACH) * 4096 + Math.floor(x / REACH));
  if (!l || h < -2.6) return h;
  // (it winds: the ground is looked up a little to one side of where it is)
  const px = x + (noise(x * 0.014, z * 0.014, 321) - 0.5) * 46, pz = z + (noise(x * 0.014, z * 0.014, 322) - 0.5) * 46;
  let past = 1e9, wide = 1;
  for (const s of l) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.min(1, Math.max(0, ((px - s.ax) * dx + (pz - s.az) * dz) / (dx * dx + dz * dz))), w = s.wa + (s.wb - s.wa) * t;
    const d = Math.hypot(px - s.ax - dx * t, pz - s.az - dz * t) - w;
    if (d < past) { past = d; wide = w; }
  }
  if (past > 60) return h;
  const c = past < 0 ? -(0.9 + wide * 0.13) * (1 - ((past + wide) / wide) ** 2) : past * 0.24 + past * past * 0.012;
  const a = Math.max(0, 1.2 - Math.abs(h - c)); // (rounded where the bank meets the meadow)
  return Math.min(h, c) - (a * a) / 4.8;
}

/** the ground's height without its small detail */
export function broadAt(x: number, z: number) {
  let h = bakedAt(x, z);
  if (x > 3000 || x < 700 - HX || z < 700 - HZ || z > HZ - 700) h = edged(x, z, h);
  return carved(x, z, h);
}

// ── which water is the sea ──
/** squares of the map (32 m) that are sea: open water wide enough for a whale, reached from the map's edge, and the shores round it */
const SQ = 32, SW = (2 * HX) / SQ, SH = (2 * HZ) / SQ;
let salt: Uint8Array | null = null;
function findSea() {
  const n = SW * SH, far = new Float32Array(n), sea = new Uint8Array(n), at = (i: number, j: number) => j * SW + i;
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) far[at(i, j)] = broadAt((i + 0.5) * SQ - HX, (j + 0.5) * SQ - HZ) < 0 ? 99 : 0;
  // how many squares to the nearest land (two sweeps)
  const relax = (k: number, i: number, j: number, c: number) => { if (i >= 0 && j >= 0 && i < SW && j < SH) far[k] = Math.min(far[k]!, far[at(i, j)]! + c); };
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) { const k = at(i, j); relax(k, i - 1, j, 1); relax(k, i, j - 1, 1); relax(k, i - 1, j - 1, 1.4); relax(k, i + 1, j - 1, 1.4); }
  for (let j = SH - 1; j >= 0; j--) for (let i = SW - 1; i >= 0; i--) { const k = at(i, j); relax(k, i + 1, j, 1); relax(k, i, j + 1, 1); relax(k, i + 1, j + 1, 1.4); relax(k, i - 1, j + 1, 1.4); }
  const q: number[] = [], wide = 3;
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) if ((!i || !j || i === SW - 1 || j === SH - 1) && far[at(i, j)]! > wide) { sea[at(i, j)] = 1; q.push(at(i, j)); }
  const open = (k: number, on: (m: number) => boolean) => { const i = k % SW; for (const m of [i ? k - 1 : -1, i < SW - 1 ? k + 1 : -1, k - SW, k + SW]) if (m >= 0 && m < n && !sea[m] && on(m)) { sea[m] = 1; q.push(m); } };
  for (let c = 0; c < q.length; c++) open(q[c]!, (m) => far[m]! > wide);
  for (let step = 0, from = 0; step < wide + 3; step++) { const to = q.length; for (let c = step ? from : 0; c < to; c++) open(q[c]!, () => true); from = to; }
  return sea;
}
/** whether water here would be the sea's (not a lake's or a river's) */
export function seaAt(x: number, z: number) {
  const i = Math.floor((x + HX) / SQ), j = Math.floor((z + HZ) / SQ);
  return i < 0 || j < 0 || i >= SW || j >= SH || !!(salt ??= findSea())[j * SW + i];
}
/** how steep the broad ground is (metres up a metre along) */
export function slopeAt(x: number, z: number) { return Math.hypot(broadAt(x + 2, z) - broadAt(x - 2, z), broadAt(x, z + 2) - broadAt(x, z - 2)) / 4; }
/** the small detail: soft humps in the meadows; ledges and lumps where it is high and steep */
export function detailAt(x: number, z: number, h: number) {
  const soft = (noise(x * 0.09, z * 0.09, 301) - 0.5) * 0.5;
  const rough = h > 14 ? Math.min(1, (h - 14) / 30) * ((noise(x * 0.16, z * 0.16, 302) - 0.5) * 2.2 + (noise(x * 0.4, z * 0.4, 303) - 0.5) * 0.7) : 0;
  return (soft + rough) * Math.min(1, Math.max(0, (h - 0.4) / 1.6));
}
/** how wooded the map is here, 0..1 */
export function woodAt(x: number, z: number) {
  const gx = Math.max(0, Math.min(FW - 1.001, (x / CELL / W + 0.5) * FW - 0.5)), gz = Math.max(0, Math.min(FH - 1.001, (z / CELL / H + 0.5) * FH - 0.5));
  const i = Math.floor(gx), j = Math.floor(gz), a = gx - i, b = gz - j, o = j * FW + i;
  const w = ((wood[o]! * (1 - a) + wood[o + 1]! * a) * (1 - b) + (wood[o + FW]! * (1 - a) + wood[o + FW + 1]! * a) * b) / 255;
  // (past the map, along the foot of the mountain wall, in stands)
  const out = wallAt(x, z);
  return out > 0 ? w + (0.75 * ease(0.4, 0.6, noise(x * 0.008, z * 0.008, 323)) - w) * out : w;
}
