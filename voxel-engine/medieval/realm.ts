/**
 * The realm's bare ground: 8 km by 6 km shaped after the reference map, one height every 4 m with the relief that
 * Terrain Diffusion's detailed stage made (terrain/: how realm.bin is baked), read as a smooth surface, plus a little
 * noise for what is smaller than that. x runs east, z south, (0, 0) is the middle of the map.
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
/** the ground's height without its small detail: a smooth surface through the samples (a quadratic B-spline) */
export function broadAt(x: number, z: number) {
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
  return ((wood[o]! * (1 - a) + wood[o + 1]! * a) * (1 - b) + (wood[o + FW]! * (1 - a) + wood[o + FW + 1]! * a) * b) / 255;
}
