/**
 * Mediterranean trees, made like the farm's (voxel-nature-and-water skill): bark is a shell cut at the world grid,
 * foliage is voxelized at 20 cm, and a tree's parts are one shell so the crown stays held up. Every leaf colour is
 * its own and is listed in LEAVES, so it drifts in the wind; bark and boat paint never use them.
 */
import { Tris, hex, rng, part, type Part } from "../farm/farm-scene";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

export const P = {
  pineBark: hex("#7b5236"), pineBarkB: hex("#68452d"), pineTop: hex("#4e7b39"), pineMid: hex("#3c6a2f"), pineLow: hex("#2c5027"),
  cypA: hex("#25492a"), cypB: hex("#1e3e23"), cypC: hex("#2f5733"), cypTrunk: hex("#5a4330"),
  hedgeA: hex("#4f7436"), hedgeB: hex("#5f8640"), hedgeC: hex("#43662f"),
  oliveBark: hex("#756e5d"), oliveBarkB: hex("#5f594b"), oliveA: hex("#8c9a6a"), oliveB: hex("#a0ac7e"), oliveC: hex("#74845a"), oliveD: hex("#b2ba90"),
  palmA: hex("#a08a68"), palmB: hex("#8a7355"), frondA: hex("#6f9a42"), frondB: hex("#86ab4e"), frondC: hex("#5c873a"), nut: hex("#7a5a34"),
};
/** foliage colours that sway (leaves) */
export const LEAVES: RGB[] = [P.pineTop, P.pineMid, P.pineLow, P.cypA, P.cypB, P.cypC, P.oliveA, P.oliveB, P.oliveC, P.oliveD, P.hedgeA, P.hedgeB, P.hedgeC, P.frondA, P.frondB, P.frondC];

const norm = (v: number[]): V3 => { const l = Math.hypot(v[0]!, v[1]!, v[2]!); return [v[0]! / l, v[1]! / l, v[2]! / l]; };
const add = (p: V3, d: V3, k: number): V3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];

/**
 * A stone pine (umbrella pine): a tall bare trunk that leans and wanders, a few big limbs fanning out near the
 * top, and a broad flat crown of overlapping cushions, lighter on top and dark underneath.
 */
export function stonePine(seed: number): Part[] {
  const r = rng(seed), bark = new Tris(0.6), leaf = new Tris(0.6);
  const lean = r() * Math.PI * 2, tilt = 0.12 + r() * 0.18, H = 5.2 + r() * 1.6;
  let p: V3 = [0, -0.2, 0], dir = norm([Math.cos(lean) * tilt, 1, Math.sin(lean) * tilt]);
  const n = 9, seg = H / n;
  for (let i = 0; i < n; i++) {
    dir = norm([dir[0] + (r() - 0.5) * 0.16, dir[1], dir[2] + (r() - 0.5) * 0.16]);
    const q = add(p, dir, seg);
    bark.tube(p, q, 0.26 - 0.1 * (i / n), 0.26 - 0.1 * ((i + 1) / n), 7, i % 3 ? P.pineBark : P.pineBarkB);
    p = q;
  }
  const cushion = (c: V3, s: number) => leaf.ellipsoid(c[0], c[1], c[2], s, s * 0.36, s * (0.85 + r() * 0.3), r() * 3, 12,
    (lat) => (lat < 0.3 ? P.pineTop : lat < 0.6 ? P.pineMid : P.pineLow));
  const limbs = 4 + Math.floor(r() * 2);
  for (let k = 0; k < limbs; k++) {
    const a = (k / limbs) * Math.PI * 2 + r() * 0.7, from = add(p, dir, -0.6 - r() * 0.8);
    const d = norm([Math.cos(a), 0.55 + r() * 0.35, Math.sin(a)]), L = 1.3 + r() * 0.9, e = add(from, d, L);
    bark.tube(from, e, 0.12, 0.06, 6, P.pineBark);
    cushion([e[0], e[1] + 0.35, e[2]], 1.3 + r() * 0.6);
  }
  cushion([p[0], p[1] + 0.55, p[2]], 2.0 + r() * 0.5);
  return [{ ...part(bark, false), detail: 0 }, part(leaf, true, false, 0.2)];
}

/** a cypress: a short trunk inside a tall narrow spindle of dark foliage, ragged, coming to a point */
export function cypress(seed: number, tall = 1): Part[] {
  const r = rng(seed), bark = new Tris(0.6), leaf = new Tris(0.6), H = (6.2 + r() * 1.8) * tall, cols = [P.cypA, P.cypB, P.cypC];
  bark.cylinder("y", 0, 0.5, 0, 0.13, 1.2, 7, P.cypTrunk);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, y = 0.7 + f * (H - 1.3), rad = 0.75 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * f)), 0.7) * (0.9 + r() * 0.2) + 0.12;
    const c = cols[Math.floor(r() * 3)]!;
    leaf.ellipsoid((r() - 0.5) * 0.12, y, (r() - 0.5) * 0.12, rad, (H / n) * 0.9, rad * (0.9 + r() * 0.2), r() * 3, 10, () => c);
  }
  leaf.cone(0, H - 1.1, 0, 0.32, 1.3, 7, P.cypC);
  return [{ ...part(bark, true), detail: 0 }, part(leaf, true, false, 0.2)];
}

/** a coconut palm: a ringed trunk that leans and curves up, a head of long drooping fronds, a few nuts under it */
export function palm(seed: number, tall = 1): Part[] {
  const r = rng(seed), bark = new Tris(0.6), leaf = new Tris(0.6), H = (4.6 + r() * 1.2) * tall, lean = r() * 6.28, bend = 0.9 + r() * 1.1, n = 9;
  let p: V3 = [0, -0.2, 0];
  for (let i = 1; i <= n; i++) {
    const f = i / n, q: V3 = [Math.cos(lean) * bend * f * f, H * f, Math.sin(lean) * bend * f * f];
    bark.tube(p, q, 0.2 - 0.09 * f + 0.02, 0.2 - 0.09 * f - 0.012, 7, i % 2 ? P.palmA : P.palmB); p = q; // (each ring flares a little over the one above it)
  }
  for (let j = 0; j < 11; j++) {
    const a = (j / 11) * Math.PI * 2 + r() * 0.35, ca = Math.cos(a), sa = Math.sin(a), L = 2.1 + r() * 0.5, rise = j % 2 ? 0.75 : 0.25, col = j % 3 ? P.frondA : P.frondB;
    let c: V3 = [p[0], p[1] + 0.05, p[2]], w0 = 0.12;
    for (let s = 1; s <= 5; s++) { // (a frond: two blades folded down from the rib, arching out and over)
      const f = s / 5, q: V3 = [p[0] + ca * L * f, p[1] + rise * Math.sin(f * 2.2) - 1.5 * f * f, p[2] + sa * L * f], w = 0.42 * Math.sin(Math.PI * Math.min(0.96, 0.18 + f * 0.8));
      for (const e of [-1, 1]) leaf.quad(c, q, [q[0] - sa * w * e, q[1] - w * 0.45, q[2] + ca * w * e], [c[0] - sa * w0 * e, c[1] - w0 * 0.45, c[2] + ca * w0 * e], s % 2 ? col : P.frondC);
      c = q; w0 = w;
    }
  }
  for (let k = 0; k < 4; k++) { const a = k * 1.6 + r(); bark.ellipsoid(p[0] + Math.cos(a) * 0.2, p[1] - 0.16, p[2] + Math.sin(a) * 0.2, 0.13, 0.15, 0.13, a, 7, () => P.nut); }
  return [{ ...part(bark, true), detail: 0 }, part(leaf, false, false, 0.2)];
}

/** an olive: a short gnarled trunk of two or three twisting stems, a low wide crown of small silvery clumps */
export function olive(seed: number): Part[] {
  const { bark, leaf } = oliveShape(seed);
  return [{ ...part(bark, false), detail: 0 }, part(leaf, true, false, 0.2)];
}
/** an olive tree's leaf clumps (middle and radius, the tree's own space): where the game hangs its olives */
export function oliveCanopy(seed: number) { return oliveShape(seed).blobs; }
function oliveShape(seed: number) {
  const r = rng(seed), bark = new Tris(0.6), leaf = new Tris(0.6), cols = [P.oliveA, P.oliveB, P.oliveC, P.oliveD];
  const blobs: { c: V3; s: number }[] = [];
  const stems = 2 + Math.floor(r() * 2), tips: V3[] = [];
  for (let k = 0; k < stems; k++) {
    const a0 = (k / stems) * Math.PI * 2 + r();
    let p: V3 = [Math.cos(a0) * 0.08, -0.15, Math.sin(a0) * 0.08], dir = norm([Math.cos(a0) * 0.45, 1, Math.sin(a0) * 0.45]);
    for (let i = 0; i < 6; i++) {
      dir = norm([dir[0] + (r() - 0.5) * 0.7, dir[1], dir[2] + (r() - 0.5) * 0.7]);
      const q = add(p, dir, 0.42);
      bark.tube(p, q, 0.17 - i * 0.018, 0.17 - (i + 1) * 0.018, 6, r() < 0.5 ? P.oliveBark : P.oliveBarkB);
      p = q;
    }
    tips.push(p);
  }
  for (const tp of tips) for (let j = 0; j < 4; j++) {
    const a = r() * Math.PI * 2, d = 0.3 + r() * 0.7, s = 0.55 + r() * 0.35, c = cols[Math.floor(r() * 4)]!, c2 = cols[Math.floor(r() * 4)]!;
    const c3: V3 = [tp[0] + Math.cos(a) * d, tp[1] + 0.1 + (r() - 0.4) * 0.5, tp[2] + Math.sin(a) * d];
    leaf.ellipsoid(c3[0], c3[1], c3[2], s, s * 0.62, s, r() * 3, 9, (lat) => (lat < 0.45 ? c2 : c));
    blobs.push({ c: c3, s });
  }
  return { bark, leaf, blobs };
}

/**
 * A hedgerow bush (the fields' borders, photo 4's patchwork): a few overlapping clumps, a darker heart, no
 * visible trunk. About 1.4 m tall and 2.4 m long along x, so a row of them along a field's edge closes up.
 */
export function bush(seed: number): Part[] {
  const r = rng(seed), leaf = new Tris(0.6), bark = new Tris(0.6), cols = [P.hedgeA, P.hedgeB, P.hedgeC];
  bark.tube([0, -0.1, 0], [0.1, 0.5, 0.05], 0.07, 0.05, 5, P.oliveBarkB);
  for (let k = 0; k < 4; k++) {
    const x = -0.9 + k * 0.6 + (r() - 0.5) * 0.3, s = 0.55 + r() * 0.25, c = cols[Math.floor(r() * 3)]!;
    leaf.ellipsoid(x, 0.55 + r() * 0.25, (r() - 0.5) * 0.3, s, s * 0.95, s * 0.85, r() * 3, 9, (lat) => (lat < 0.4 ? c : P.hedgeC));
  }
  return [{ ...part(bark, true), detail: 0 }, part(leaf, true, false, 0.2)];
}
