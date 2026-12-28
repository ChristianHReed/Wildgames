/**
 * The realm's bare ground: 8 km by 6 km shaped after the reference map, one height every 4 m with the relief that
 * Terrain Diffusion's detailed stage made (terrain/: how realm.bin is baked), read as a smooth surface, plus a little
 * noise for what is smaller than that. x runs east, z south, (0, 0) is the middle of the map.
 *
 * The map's edges are finished here: a wall of mountains along the east, and on the other sides the land comes down to
 * a ragged coast with open sea past it. Rivers are cut through it too, from the hills and the lake down to the sea.
 * The coast, the bogs and the heights get their shapes here as well ("the country's shapes").
 */
import bytes from "./realm.bin";
import { noise } from "../farm/farm-scene";
import { inDen, ironWood } from "./ironwood";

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
  // (its banks change as you go along: flat bars of gravel here, a steep cut bank there)
  let up = 0.24;
  if (past > 0) { const n = noise(x * 0.021, z * 0.021, 331); up += (0.07 + 1.1 * ease(0.52, 0.66, n) - up) * (1 - calmAt(x, z)); }
  const c = past < 0 ? -(0.9 + wide * 0.13) * (1 - ((past + wide) / wide) ** 2) : past * up + past * past * 0.012;
  const a = Math.max(0, 1.2 - Math.abs(h - c)); // (rounded where the bank meets the meadow)
  return Math.min(h, c) - (a * a) / 4.8;
}

/** which way a river runs at a place, and how strongly (0 at its edge and in still water): x, z */
export function flowAt(x: number, z: number): [number, number] {
  const l = reaches.get(Math.floor(z / REACH) * 4096 + Math.floor(x / REACH)); if (!l) return [0, 0];
  const px = x + (noise(x * 0.014, z * 0.014, 321) - 0.5) * 46, pz = z + (noise(x * 0.014, z * 0.014, 322) - 0.5) * 46;
  let fx = 0, fz = 0, sum = 0;
  for (const s of l) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, n = Math.hypot(dx, dz), t = Math.min(1, Math.max(0, ((px - s.ax) * dx + (pz - s.az) * dz) / (n * n))), w = s.wa + (s.wb - s.wa) * t, d = Math.hypot(px - s.ax - dx * t, pz - s.az - dz * t);
    if (d < w * 1.3) { const k = 1 - (d / (w * 1.3)) ** 2; fx -= (dx / n) * k; fz -= (dz / n) * k; sum += k; } // (each is listed from its mouth up)
  }
  return sum ? [fx / Math.max(1, sum), fz / Math.max(1, sum)] : [0, 0];
}

// ── the country's shapes ──
/** squares of the map (16 m) by how far they are left as they lie: 1 at the towns, the roads and other places that need their ground, 0 out in the wild */
const QS = 16, QW = (2 * HX) / QS, QH = (2 * HZ) / QS, calm = new Float32Array(QW * QH);
/** keep the ground as it lies within `r` metres of a line (or a point), easing off over `fade` more */
export function keepCalm(ax: number, az: number, bx: number, bz: number, r: number, fade: number) {
  const R = r + fade, dx = bx - ax, dz = bz - az, n = dx * dx + dz * dz || 1;
  for (let j = Math.max(0, Math.floor((Math.min(az, bz) - R + HZ) / QS)); j <= Math.min(QH - 1, (Math.max(az, bz) + R + HZ) / QS); j++) for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - R + HX) / QS)); i <= Math.min(QW - 1, (Math.max(ax, bx) + R + HX) / QS); i++) {
    const x = (i + 0.5) * QS - HX, z = (j + 0.5) * QS - HZ, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / n)), k = 1 - ease(r, R, Math.hypot(x - ax - dx * t, z - az - dz * t)), o = j * QW + i;
    if (k > calm[o]!) calm[o] = k;
  }
}
function calmAt(x: number, z: number) {
  const gx = Math.min(QW - 1.001, Math.max(0, (x + HX) / QS - 0.5)), gz = Math.min(QH - 1.001, Math.max(0, (z + HZ) / QS - 0.5)), i = Math.floor(gx), j = Math.floor(gz), a = gx - i, b = gz - j, o = j * QW + i;
  return (calm[o]! * (1 - a) + calm[o + 1]! * a) * (1 - b) + (calm[o + QW]! * (1 - a) + calm[o + QW + 1]! * a) * b;
}
/** the rock and the sand: -1 the black north (basalt), 1 the white south (limestone), 0 the golden west and all inland heights (granite) */
export function countryAt(x: number, z: number) {
  const v = z + (noise(x * 0.004, z * 0.004, 332) - 0.5) * 420;
  return v < -1000 ? -ease(1520, 1640, -v) : ease(1480, 1600, v);
}
/** how far from the sea a place is (m, up to some 400; 0 on the water) */
function offSea(x: number, z: number) {
  if (!coast) findCoast();
  const gx = Math.min(SW - 1.001, Math.max(0, (x + HX) / SQ - 0.5)), gz = Math.min(SH - 1.001, Math.max(0, (z + HZ) / SQ - 0.5)), i = Math.floor(gx), j = Math.floor(gz), a = gx - i, b = gz - j, o = j * SW + i, c = coast!;
  return (c[o]! * (1 - a) + c[o + 1]! * a) * (1 - b) + (c[o + SW]! * (1 - a) + c[o + SW + 1]! * a) * b;
}
/** the land as it was made, before its coast, bogs and heights are shaped */
function plainAt(x: number, z: number) {
  const h = bakedAt(x, z);
  return x > 3000 || x < 700 - HX || z < 700 - HZ || z > HZ - 700 ? edged(x, z, h) : h;
}
const steepness = (x: number, z: number) => Math.hypot(plainAt(x + 4, z) - plainAt(x - 4, z), plainAt(x, z + 4) - plainAt(x, z - 4)) / 8;
/** the low bogs: how wet the ground is, 0 to 1 (`h`: the plain land's height) */
export function lowBogAt(x: number, z: number, h = plainAt(x, z)) {
  if (h < 0.25 || h > 7) return 0;
  const low = (1 - ease(1.5, 9, h)) * ease(0.24, 0.5, h), u = x - 2100, v = z - 160; // (the noise is the game's: biomes.ts has the same for the uplands)
  const w = ease(0.5, 0.66, noise(u * 0.011, v * 0.011, 941) * 0.75 + noise(u * 0.05, v * 0.05, 942) * 0.25 + low * 0.14) * low;
  if (w < 0.01) return 0;
  const wood = 1 - ease(0.35, 0.6, woodAt(x, z)), c = 1 - calmAt(x, z);
  if (wood * c < 0.01) return 0;
  const off = offSea(x, z), dry = off < 320 ? 1 - ease(0.3, 2, headland(x, z, h) * (1 - ease(110, 320, off))) : 1; // (none on a headland)
  return w * wood * c * dry * (1 - ease(0.1, 0.24, steepness(x, z)));
}
/** benches and risers: a hillside in beds of rock `t` metres thick */
const beds = (h: number, t: number) => { const k = Math.floor(h / t); return (k + ease(0.34, 0.86, h / t - k)) * t; };
/** a headland's rise over the shore */
const headland = (x: number, z: number, h: number) => 15 * ease(0.52, 0.62, noise(x * 0.0034, z * 0.0034, 333) * 0.8 + noise(x * 0.013, z * 0.013, 334) * 0.2) * (1 - ease(16, 34, h));
/**
 * Rock faces are made of blocks. A face steeper than the voxels can be smoothed over would be all teeth; and rock breaks along
 * its joints anyway, into blocks (granite, limestone) or six-sided columns (basalt). So where it is steep, the ground
 * is as high as it is in the middle of its block: a grid of six-sided cells `size` across, each remembered once worked out.
 * NaN: no rock face here, the ground stays smooth.
 */
const blocks = new Map<number, number>();
function blockAt(x: number, z: number, size: number, of: (x: number, z: number, r: number) => number) {
  // (which cell: the nearer of two staggered rows)
  const w = size * 0.866, u = x + (noise(x * 0.5, z * 0.5, 346) - 0.5) * size * 0.45, v = z + (noise(x * 0.5, z * 0.5, 347) - 0.5) * size * 0.45;
  let bi = 0, bj = 0, bd = 1e9; const j0 = Math.floor(v / w);
  for (let j = j0; j <= j0 + 1; j++) { const s = (j & 1) * 0.5, i = Math.round(u / size - s), d = (u - (i + s) * size) ** 2 + (v - j * w) ** 2; if (d < bd) { bd = d; bi = i; bj = j; } }
  const key = ((bj + 8192) * 16384 + bi + 8192) * 4 + (size > 2 ? 2 : size > 1.6 ? 1 : 0); let h = blocks.get(key);
  if (h === undefined) { if (blocks.size > 60000) blocks.clear(); blocks.set(key, (h = of((bi + (bj & 1) * 0.5) * size, bj * w, noise(bi * 7.3, bj * 5.1, 336)))); }
  return h;
}
/** how far up its cliff a place is, by the height it had */
const RISE = [0.3, 0.95] as const;
/** how high the block of rock round (a, c) stands, where the ground is a rock face; `r`: 0 to 1, each block's own */
function faceAt(a: number, c: number, r: number) {
  const at = (x: number, z: number) => between(wilds, x, z), d = 1.6;
  const gx = (at(a + d, c) - at(a - d, c)) / (2 * d), gz = (at(a, c + d) - at(a, c - d)) / (2 * d), s = Math.hypot(gx, gz); if (s < 0.95) return NaN;
  const p = at(a, c), k = countryAt(a, c), t = k > 0.4 ? 1.9 : 1.2, dip = (a % 400) * 0.02;
  if (p < 0.5 || (p < 2.6 && offSea(a, c) > 200)) return NaN; // (a river's cut bank is earth, not rock)
  return k < -0.4 && p < 60 ? p + (r - 0.5) * Math.min(4, 1 + s) : (Math.floor((p + dip) / t + r * 0.7) + 0.3) * t - dip; // (columns each of their own height; beds that run through)
}
/** the shaped land without its blocks: the headlands, beaches and dunes, and the ledges of the heights */
function smooth(x: number, z: number, h: number, wild: number) {
  if (wild < 0.01 || h < -4 || h > 200) return h;
  if (h < 34) {
    const off = offSea(x, z), top = off < 320 ? headland(x, z, h) * wild * (1 - ease(110, 320, off)) : 0;
    const up = top > 0 ? top * ease(RISE[0], RISE[1], h) : 0;
    if (off < 150) {
      const w = wild * (1 - ease(80, 150, off)) * (1 - ease(0, 2.5, top));
      // a beach: wide and flat at the water, low dunes behind it (the water line itself stays where it is)
      if (Math.abs(h) < 2.4) { const a = Math.abs(h) / 2.4, f = 0.34 + 0.66 * a * a * (3 - 2 * a); h += (h * f - h) * w * 0.9; }
      if (h > 0.8 && h < 4.2) h += (ridge(x + z * 0.4, z, 0.045, 338) - 0.35) * 0.9 * ease(0.8, 1.7, h) * (1 - ease(2.6, 4.2, h)) * w * ease(0.42, 0.6, noise(x * 0.006, z * 0.006, 339));
    }
    h += up;
  }
  return ledges(x, z, h, wild);
}
/** the heights: ledges in stretches, plain slopes between */
function ledges(x: number, z: number, h: number, wild: number) {
  const k = ease(34, 46, h) * ease(0.4, 0.62, noise(x * 0.009, z * 0.009, 341)) * wild; if (k < 0.01) return h;
  const tilt = x * 0.05 - z * 0.03 + (noise(x * 0.03, z * 0.03, 342) - 0.5) * 5; return h + (beds(h + tilt, 4.6) - tilt - h) * 0.6 * k;
}
/** a bog's floor: flat and quaking, a hand over the lake's level, with dark pools in it */
function boggy(x: number, z: number, h: number, plain: number) {
  if (h > 4 || h < 0.1) return h;
  const w = lowBogAt(x, z, plain); if (w < 0.02) return h;
  const k = ease(0.15, 0.6, w) * (1 - ease(2.4, 4, h)), pool = ease(0.55, 0.68, noise(x * 0.085, z * 0.085, 343) * 0.75 + noise(x * 0.23, z * 0.23, 344) * 0.25);
  return h + (Math.min(h, 0.34 + 0.36 * noise(x * 0.4, z * 0.4, 345)) - h) * k - 0.95 * pool * ease(0.7, 1, k);
}

/** a value for every metre of the land, each worked out once and kept while you are near it (a table that wraps round) */
function perMetre(of: (i: number, j: number) => number) {
  const N = 512, val = new Float32Array(N * N), who = new Float64Array(N * N).fill(-1);
  return (i: number, j: number) => { const o = (j & (N - 1)) * N + (i & (N - 1)), key = (j + 32768) * 65536 + i + 32768; if (who[o] !== key) { val[o] = of(i, j); who[o] = key; } return val[o]!; };
}
/** the same between the metres */
const between = (t: (i: number, j: number) => number, x: number, z: number) => {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j; if (!a && !b) return t(i, j);
  return (t(i, j) * (1 - a) + t(i + 1, j) * a) * (1 - b) + (t(i, j + 1) * (1 - a) + t(i + 1, j + 1) * a) * b;
};
/** the ground's height without its small detail */
export function broadAt(x: number, z: number) {
  const wild = 1 - calmAt(x, z), s = wild < 1 ? flowing(x, z, plainAt(x, z), wild) : between(wilds, x, z); if (wild < 0.5 || s < 0.4 || s > 200 || gentle(x, z)) return s;
  const c = lands(Math.round(x), Math.round(z)), b = blockAt(x, z, s > 60 ? 1.8 : c < -0.4 ? 1.5 : c > 0.4 ? 2.3 : 1.8, faceAt);
  return b === b ? b : s;
}
const lands = perMetre(countryAt);
/** (out in the wild the shaped land is kept by the metre: it takes a good deal of noise to work out, and has nothing finer in it) */
const wilds = perMetre((x, z) => flowing(x, z, plainAt(x, z), 1 - calmAt(x, z)));
/** whether there can be no rock face near: remembered for every 4 m square, for most of the country has none */
const slack = new Map<number, boolean>();
function gentle(x: number, z: number) {
  const i = Math.floor(x / 4), j = Math.floor(z / 4), key = (j + 4096) * 8192 + i + 4096; let g = slack.get(key);
  if (g === undefined) {
    let lo = 1e9, hi = -1e9;
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const h = wilds(i * 4 - 1 + a * 3, j * 4 - 1 + b * 3); if (h < lo) lo = h; if (h > hi) hi = h; }
    if (slack.size > 60000) slack.clear(); slack.set(key, (g = hi - lo < 1.8));
  }
  return g;
}
/** the same before its rock faces are broken into blocks (`h`: the plain land's height) */
function flowing(x: number, z: number, h: number, wild: number) { return carved(x, z, boggy(x, z, smooth(x, z, h, wild), h)); }

// ── which water is the sea ──
/** squares of the map (32 m) that are sea: open water wide enough for a whale, reached from the map's edge, and the shores round it */
const SQ = 32, SW = (2 * HX) / SQ, SH = (2 * HZ) / SQ;
let salt: Uint8Array | null = null;
function findSea() {
  const n = SW * SH, far = new Float32Array(n), sea = new Uint8Array(n), at = (i: number, j: number) => j * SW + i;
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) far[at(i, j)] = carved((i + 0.5) * SQ - HX, (j + 0.5) * SQ - HZ, plainAt((i + 0.5) * SQ - HX, (j + 0.5) * SQ - HZ)) < 0 ? 99 : 0;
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
let coast: Float32Array | null = null;
/** every square's way to the sea, from square to square (two sweeps) */
function findCoast() {
  const sea = (salt ??= findSea()), c = (coast = new Float32Array(SW * SH)), at = (i: number, j: number) => (i < 0 || j < 0 || i >= SW || j >= SH ? 400 : c[j * SW + i]!);
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) c[j * SW + i] = sea[j * SW + i] && carved((i + 0.5) * SQ - HX, (j + 0.5) * SQ - HZ, plainAt((i + 0.5) * SQ - HX, (j + 0.5) * SQ - HZ)) < 0 ? 0 : 400;
  for (const d of [1, -1]) for (let v = 0; v < SH; v++) for (let u = 0; u < SW; u++) { const j = d > 0 ? v : SH - 1 - v, i = d > 0 ? u : SW - 1 - u, k = j * SW + i; c[k] = Math.min(c[k]!, at(i - d, j) + 32, at(i, j - d) + 32, at(i - d, j - d) + 45, at(i + d, j - d) + 45); }
}
/** whether water here would be the sea's (not a lake's or a river's) */
export function seaAt(x: number, z: number) {
  const i = Math.floor((x + HX) / SQ), j = Math.floor((z + HZ) / SQ);
  return i < 0 || j < 0 || i >= SW || j >= SH || !!(salt ??= findSea())[j * SW + i];
}
const metre = perMetre(broadAt), tilts = perMetre((i, j) => Math.hypot(metre(i + 2, j) - metre(i - 2, j), metre(i, j + 2) - metre(i, j - 2)) / 4);
/** how steep the broad ground is (metres up a metre along): between the four whole metres round a place, as everything that grows and every colour asks for it */
export function slopeAt(x: number, z: number) { return between(tilts, x, z); }
/** how far the ground drops from a height within a metre or so (a block's side) */
export function dropAt(x: number, z: number, h: number) { const i = Math.round(x), j = Math.round(z); return h - Math.min(metre(i + 1, j), metre(i - 1, j), metre(i, j + 1), metre(i, j - 1)); }
/** the same two from far off, without the blocks of the rock faces: a good deal cheaper, for places looked at one by one */
export const farAt = (x: number, z: number) => flowing(x, z, plainAt(x, z), 1 - calmAt(x, z));
export function farSlope(x: number, z: number) { const i = Math.round(x), j = Math.round(z); return Math.hypot(wilds(i + 2, j) - wilds(i - 2, j), wilds(i, j + 2) - wilds(i, j - 2)) / 4; }
/** the small detail: soft humps in the meadows; ledges and lumps where it is high and steep */
export function detailAt(x: number, z: number, h: number) {
  const soft = (noise(x * 0.09, z * 0.09, 301) - 0.5) * 0.5;
  const rough = h > 14 ? Math.min(1, (h - 14) / 30) * ((noise(x * 0.16, z * 0.16, 302) - 0.5) * 2.2 + (noise(x * 0.4, z * 0.4, 303) - 0.5) * 0.7) : 0;
  return (soft + rough) * Math.min(1, Math.max(0, (h - 0.4) / 1.6));
}
/** Lakeby's square on the map (the forest of Ironwood is laid out from it) */
const TOWN = [2100, 160] as const;
/** how wooded the land is here, 0..1: the map's woods, and Ironwood closed up */
export function woodAt(x: number, z: number) { const k = ironWood(x - TOWN[0], z - TOWN[1]); return k > 0 ? k + mapWood(x, z) * (1 - k) : inDen(x - TOWN[0], z - TOWN[1]) ? 0 : mapWood(x, z); }
function mapWood(x: number, z: number) {
  const gx = Math.max(0, Math.min(FW - 1.001, (x / CELL / W + 0.5) * FW - 0.5)), gz = Math.max(0, Math.min(FH - 1.001, (z / CELL / H + 0.5) * FH - 0.5));
  const i = Math.floor(gx), j = Math.floor(gz), a = gx - i, b = gz - j, o = j * FW + i;
  const w = ((wood[o]! * (1 - a) + wood[o + 1]! * a) * (1 - b) + (wood[o + FW]! * (1 - a) + wood[o + FW + 1]! * a) * b) / 255;
  // (past the map, along the foot of the mountain wall, in stands)
  const out = wallAt(x, z);
  return out > 0 ? w + (0.75 * ease(0.4, 0.6, noise(x * 0.008, z * 0.008, 323)) - w) * out : w;
}
