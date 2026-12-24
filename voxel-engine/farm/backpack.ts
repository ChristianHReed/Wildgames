/**
 * The backpack on the back (game/pack.ts), in three sizes: a leather one with a bedroll under its flap, a larger one with side
 * pockets, and a pedlar's frame with more tied on above. In the space of the chest (facing -z), fitted to the wearer's girth.
 */
import { chestBack, chestRing } from "./clothes";
import { ball, box, hx, loft, Low, ring, tube, type RGB, type V3 } from "./lowmesh";
import type { Body } from "./looks";

const HIDE: RGB = hx("#8a5a34"), DARK: RGB = hx("#5b3a24"), FLAP: RGB = hx("#74492a"), WOOL: RGB = hx("#7d8a6a"), WOOL2: RGB = hx("#a7584a"), ASH: RGB = hx("#b08d5b"), BRASS: RGB = hx("#c79a45"), SACK: RGB = hx("#c2ac7f");
/** how wide (half), how high and how deep each is */
const SIZE = [{ w: 0.135, y0: 0.05, y1: 0.35, d: 0.15 }, { w: 0.15, y0: 0.0, y1: 0.37, d: 0.175 }, { w: 0.15, y0: -0.02, y1: 0.36, d: 0.18 }] as const;
const sizeOf = (n: number) => SIZE[Math.max(0, Math.min(2, n))]!;
/** how far it stands out from the back: what else hangs there lies outside it (m) */
export const packDepth = (n: number) => sizeOf(n).d - 0.012;

/** a strap along the body from the pack over the shoulder and back under the arm */
function strap(B: Body, g: number, side: 1 | -1, back: number): Low {
  const x = Math.min(0.125, B.shoulder * 0.56) * side;
  const front = (y: number, at = x): V3 => { const l = chestRing(B, y, g + 0.012).filter((q) => q[2] < 0.001).sort((p, q) => p[0] - q[0]), i = Math.max(1, l.findIndex((q) => q[0] >= at)), p = l[i - 1]!, q = l[i]!, k = (at - p[0]) / (q[0] - p[0] || 1); return [at, y, p[2] + (q[2] - p[2]) * k]; };
  const rib = chestRing(B, 0.1, g + 0.012).reduce((a, q) => (q[0] * side > a[0] * side ? q : a)), top = front(0.385);
  return tube([[x * 0.85, 0.34, back], [x * 0.92, 0.428 + g, 0.06], [x * 0.95, 0.446 + g, 0], [x * 0.98, 0.428 + g, top[2] * 0.62], top, front(0.29), front(0.2, x * 1.08), front(0.13, x + (rib[0] - x) * 0.55), [rib[0], 0.095, rib[2]], [x, 0.08, back]], [0.021, 0.021, 0.021, 0.021, 0.021, 0.021, 0.018, 0.015, 0.014, 0.012], DARK, 6, 0.5);
}
const made = new Map<string, Float32Array>();
/** the pack of size `n` (0..2) on this body, over clothes or armor so thick (m) */
export function packMesh(n: number, B: Body, thick: number): Float32Array {
  const key = `${n}|${thick}|${B.depth.toFixed(3)}|${B.bulge.toFixed(3)}|${B.back.toFixed(3)}|${B.shoulder.toFixed(3)}|${B.belly[0].toFixed(3)}|${B.bust[0].toFixed(3)}|${B.w[1]![1].toFixed(3)}`;
  const had = made.get(key); if (had) return had;
  const S = sizeOf(n), g = 0.014 + thick, back = Math.max(...[0.08, 0.2, 0.3, 0.36].map((y) => chestBack(B, y))) + g, m = new Low(), mid = back + S.d / 2, H = S.y1 - S.y0;
  const r = (y: number, w: number, d: number, z = mid) => ring(10, y, w, d, d, 3.2, 0, z), h = S.d / 2;
  // the bag, a little fuller low down; its flap over the top and halfway down
  m.add(loft([r(S.y0, S.w * 0.82, h * 0.8), r(S.y0 + 0.03, S.w, h), r(S.y0 + H * 0.45, S.w * 1.03, h * 1.04), r(S.y1 - 0.03, S.w * 0.92, h * 0.92), r(S.y1, S.w * 0.7, h * 0.66)], (row) => (row === 0 ? DARK : HIDE)));
  m.add(loft([r(S.y0 + H * 0.5, S.w * 0.96, 0.03, back + S.d * 0.86), r(S.y0 + H * 0.54, S.w * 1.02, 0.05, back + S.d * 0.8), r(S.y1 - 0.025, S.w * 0.99, h * 1.02), r(S.y1 + 0.016, S.w * 0.76, h * 0.74)], FLAP));
  for (const s of [-1, 1] as const) {
    m.add(strap(B, g, s, back + 0.01));
    const x = s * S.w * 0.5, z = back + S.d * 1.03; // two buckled straps down the flap
    m.add(box(x - 0.012, S.y0 + H * 0.3, z - 0.02, x + 0.012, S.y0 + H * 0.72, z + 0.008, DARK), box(x - 0.017, S.y0 + H * 0.42, z, x + 0.017, S.y0 + H * 0.42 + 0.026, z + 0.013, BRASS));
    if (n >= 1) m.add(loft([[S.y0 + 0.02, 0.7], [S.y0 + 0.05, 1], [S.y0 + H * 0.42, 1], [S.y0 + H * 0.48, 0.7]].map(([y, k]) => ring(7, y!, 0.036 * k!, h * 0.62 * k!, h * 0.62 * k!, 2.6, s * (S.w + 0.016), mid)), FLAP)); // side pockets
  }
  // the bedroll: under the bag, or on top of the bigger ones
  const roll = (y: number, z: number, w: number, k: RGB, q = 0.047) => { m.add(tube([[-w, y, z], [w, y, z]], [q, q], k, 8)); for (const x of [-w * 0.6, w * 0.6]) m.add(tube([[x - 0.009, y, z], [x + 0.009, y, z]], [q + 0.005, q + 0.005], DARK, 8)); };
  if (n < 2) roll(n ? S.y1 + 0.052 : S.y0 - 0.032, mid + (n ? -0.01 : 0), S.w * 1.1, WOOL);
  else { // the pedlar's frame: two ash uprights, rungs, and a sack and a roll tied above the bag
    for (const s of [-1, 1]) m.add(tube([[s * S.w * 1.06, S.y0 - 0.05, back + 0.008], [s * S.w * 1.02, 0.61, back + 0.02]], [0.013, 0.011], ASH, 6));
    for (const y of [S.y0 - 0.025, 0.4, 0.585]) m.add(tube([[-S.w * 1.12, y, back + 0.014], [S.w * 1.12, y, back + 0.014]], [0.01, 0.01], ASH, 5));
    roll(S.y1 + 0.06, mid, S.w * 1.12, WOOL2); m.add(ball([0.01, S.y1 + 0.155, mid - 0.02], S.w * 0.72, 0.072, h * 0.8, SACK, 8, 4), tube([[-S.w * 0.95, S.y1 + 0.12, back + 0.02], [0, S.y1 + 0.236, mid - 0.02], [S.w * 0.95, S.y1 + 0.12, back + 0.02]], [0.007, 0.007, 0.007], DARK, 4));
  }
  const out = m.mesh(); made.set(key, out); return out;
}
