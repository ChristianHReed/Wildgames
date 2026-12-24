/**
 * The realm's trees: full height, with crowns of many leaf clumps that close up into a canopy.
 *
 * A tree is a trunk that tapers and flares at the foot, limbs that reach into the crown, and foliage. Broad-leaved
 * crowns are crumpled clumps set over an egg shape, a dark one in the middle so the sky never shows through, and single leaves
 * standing off them, which break up the outline for one triangle each. Conifers are ragged skirts of drooping boughs.
 * The parts are not joined to each other: each clump is a closed shape of its own, so that when the tree falls
 * (farm/timber.ts) whole clumps can snap off it. A tree is 300 to 850 triangles.
 */
import { C, Tris, hex, rng, part, type Part } from "../farm/farm-scene";
import { bush } from "../island/plants";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const L = {
  oakDeep: hex("#2f5a26"), oakLow: hex("#3b6e2d"), oakMid: hex("#4a8135"), oakTop: hex("#5f983f"), oakSun: hex("#76aa4a"),
  beechLow: hex("#467a30"), beechMid: hex("#5a9038"), beechTop: hex("#74a845"), beechSun: hex("#8dba55"),
  firDeep: hex("#17331f"), firLow: hex("#1d3f27"), firMid: hex("#254d2e"), firTop: hex("#305e38"), firTip: hex("#417245"),
};
/** the colours that drift in the wind */
export const FOLIAGE: RGB[] = Object.values(L);
const bark = { oak: hex("#5a4632"), oakB: hex("#4c3a29"), beech: hex("#7c7364"), beechB: hex("#6b6356"), fir: hex("#5c4130"), firB: hex("#4b3426") };

const add = (p: V3, d: V3, k: number): V3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const norm = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** an open tube through a list of points, `r` wide at each: one closed-looking stem in 2 triangles a side a stretch */
function stem(t: Tris, pts: readonly V3[], r: readonly number[], sides: number, col: (i: number) => RGB, twist = 0) {
  const ring = (i: number, k: number): V3 => { const a = twist + (k / sides) * Math.PI * 2; return [pts[i]![0] + Math.cos(a) * r[i]!, pts[i]![1], pts[i]![2] + Math.sin(a) * r[i]!]; };
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < sides; k++) t.quad(ring(i, k), ring(i, k + 1), ring(i + 1, k + 1), ring(i + 1, k), col(i * sides + k));
}

/** the triangles go into `t`, and a plainer version for the distance into `far` */
type Leaves = { t: Tris; far: Tris };
const leaves = (): Leaves => ({ t: new Tris(), far: new Tris() });
const done = (wood: Leaves, leaf: Leaves): Part[] => [{ ...part(wood.t, true), coarse: wood.far.a }, { ...part(leaf.t, true, true, 0.2), foliage: true, coarse: leaf.far.a }];

/** a clump of leaves: a crumpled ball, lighter on top, each facet a shade of its own (from afar two five-sided cones, base to base) */
function clump({ t, far }: Leaves, r: () => number, c: V3, size: number, flat: number, sides: number, shades: readonly RGB[]) {
  const rings = [0.62, -0.42], P: V3[][] = rings.map((h, i) => Array.from({ length: sides }, (_, k) => {
    const a = ((k + i * 0.5) / sides) * Math.PI * 2 + (r() - 0.5) * 0.35, w = size * Math.sqrt(1 - h * h) * (0.86 + r() * 0.3);
    return [c[0] + Math.cos(a) * w, c[1] + (h + (r() - 0.5) * 0.26) * size * flat, c[2] + Math.sin(a) * w] as const;
  }));
  const top: V3 = [c[0] + (r() - 0.5) * size * 0.3, c[1] + size * flat * 1.02, c[2] + (r() - 0.5) * size * 0.3], low: V3 = [c[0], c[1] - size * flat * 0.86, c[2]];
  const n = shades.length - 1, sh = (up: number) => shades[Math.max(0, Math.min(n, Math.round(up * n + (r() - 0.5) * 1.5)))]!;
  const mid = Array.from({ length: 5 }, (_, k): V3 => { const a = (k / 5) * Math.PI * 2 + c[0]; return [c[0] + Math.cos(a) * size, c[1] - size * flat * 0.06, c[2] + Math.sin(a) * size]; });
  for (let k = 0; k < 5; k++) { far.tri(top, mid[(k + 1) % 5]!, mid[k]!, shades[Math.max(0, n - (k % 2 ? 2 : 1))]!); far.tri(low, mid[k]!, mid[(k + 1) % 5]!, shades[Math.min(n, k % 2)]!); }
  for (let k = 0; k < sides; k++) {
    const q = (k + 1) % sides, [a, b] = [P[0]![k]!, P[0]![q]!], [d, e] = [P[1]![k]!, P[1]![q]!];
    t.tri(top, b, a, sh(0.95)); t.tri(a, b, d, sh(0.62)); t.tri(b, e, d, sh(0.4)); t.tri(low, d, e, sh(0.05));
  }
}
/** single leaves (a spray each) standing off a clump */
function sprays({ t }: Leaves, r: () => number, c: V3, size: number, flat: number, n: number, shades: readonly RGB[]) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, h = -0.5 + r() * 1.35, w = Math.sqrt(Math.max(0, 1 - h * h)), d: V3 = [Math.cos(a) * w, h, Math.sin(a) * w];
    const p: V3 = [c[0] + d[0] * size * 0.84, c[1] + d[1] * size * flat * 0.84, c[2] + d[2] * size * 0.84], s = 0.27 + r() * 0.24, b = r() * Math.PI * 2;
    const side: V3 = [Math.cos(b) * s * 0.6, (r() - 0.5) * s * 0.8, Math.sin(b) * s * 0.6];
    t.tri(add(p, side, 1), add(p, side, -1), add([p[0], p[1] - s * 0.35, p[2]], d, s * 1.7), shades[Math.max(0, Math.min(shades.length - 1, Math.round((h * 0.5 + 0.5) * (shades.length - 1) + (r() - 0.3))))]!);
  }
}

type Broad = { H: number; bare: number; wide: number; trunk: number; n: number; size: number; shades: readonly RGB[]; bark: readonly RGB[]; leaves: number };
/** a broad-leaved tree `H` metres tall, its trunk bare up to `bare` */
function broad(seed: number, o: Broad): Part[] {
  const r = rng(seed), wood = leaves(), t = wood.t, leaf = leaves(), a0 = r() * 6.28, lean = 0.02 + r() * 0.03;
  const at = (y: number): V3 => [Math.cos(a0) * lean * y + Math.sin(y * 0.7 + a0) * 0.06, y, Math.sin(a0) * lean * y + Math.cos(y * 0.6) * 0.06];
  const mid = (o.bare + o.H) / 2, hs = [-0.3, 0.12, 0.55, o.bare * 0.6, o.bare + 0.4, mid, o.H - o.size * 1.2], R = o.trunk;
  stem(t, hs.map(at), [R * 1.75, R * 1.4, R * 1.05, R * 0.9, R * 0.78, R * 0.45, R * 0.15], 7, (i) => o.bark[(i * 5) % 7 < 4 ? 0 : 1]!, a0);
  stem(wood.far, [at(-0.3), at(o.bare * 0.6), at(mid)], [R * 1.45, R * 0.9, R * 0.4], 4, () => o.bark[0]!);
  const ry = (o.H - o.bare) / 2, c = at(mid);
  clump(leaf, r, [c[0], c[1] - ry * 0.05, c[2]], o.wide * 0.8, (ry * 0.8) / (o.wide * 0.8), 7, o.shades.slice(0, 2));
  for (let i = 0; i < o.n; i++) {
    // (over an egg: heavier below the middle, its underside left open for the trunk)
    const h = 0.86 - (i / (o.n - 1)) * 1.5, a = i * 2.39996 + a0, w = Math.sqrt(1 - h * h) * (h < 0 ? 1 : 0.94), s = o.size * (0.82 + r() * 0.36);
    const p: V3 = [c[0] + Math.cos(a) * (o.wide - s * 0.55) * w, c[1] + h * (ry - s * 0.4), c[2] + Math.sin(a) * (o.wide - s * 0.55) * w];
    clump(leaf, r, p, s, 0.74, 6, o.shades); sprays(leaf, r, p, s, 0.74, o.leaves, o.shades);
    if (h < 0.12 && i % 2 === 0) { const y = Math.max(o.bare * 0.72, p[1] - 1.5 - r()); stem(t, [at(y), add(at(y), [p[0] - at(y)[0], p[1] - y, p[2] - at(y)[2]], 0.92)], [R * 0.42, R * 0.16], 4, () => o.bark[0]!); }
  }
  return done(wood, leaf);
}

/** an oak: a stout trunk under a broad heavy crown */
export const oakTree = (seed: number) => broad(seed, { H: 10.4, bare: 3.1, wide: 3.35, trunk: 0.33, n: 17, size: 1.38, leaves: 8, shades: [L.oakDeep, L.oakLow, L.oakMid, L.oakTop, L.oakSun], bark: [bark.oak, bark.oakB] });
/** a beech: taller, grey, the crown higher and narrower */
export const beechTree = (seed: number) => broad(seed, { H: 13.2, bare: 4.4, wide: 2.75, trunk: 0.28, n: 17, size: 1.27, leaves: 8, shades: [L.oakLow, L.beechLow, L.beechMid, L.beechTop, L.beechSun], bark: [bark.beech, bark.beechB] });

/** a birch: one thin white stem with dark marks, and small light clumps up most of it */
export function birchTree(seed: number): Part[] {
  const r = rng(seed), wood = leaves(), t = wood.t, leaf = leaves(), a0 = r() * 6.28, H = 11.2;
  const at = (y: number): V3 => [Math.cos(a0) * 0.07 * y + Math.sin(y * 0.9) * 0.12, y, Math.sin(a0) * 0.07 * y + Math.cos(y * 0.8 + a0) * 0.12];
  // (long pale stretches with a thin dark band between)
  const ys = [-0.2]; while (ys.length < 21) { const y = ys[ys.length - 1]!; ys.push(ys.length % 2 ? y + 0.95 + r() * 0.2 : y + 0.09); }
  stem(t, ys.map(at), ys.map((y) => Math.max(0.03, 0.18 * (1 - (y / H) * 0.8))), 5, (i) => (Math.floor(i / 5) % 2 ? (r() < 0.75 ? C.birchMark : C.birchGrey) : r() < 0.2 ? C.birchGrey : C.birch));
  stem(wood.far, [0, 3, 6, 9].map((y) => at(y - 0.2)), [0.18, 0.15, 0.1, 0.05], 3, () => C.birch);
  const shades = [C.birchLeafC, C.birchLeafA, C.birchLeafA, C.birchLeafB];
  for (let i = 0; i < 13; i++) {
    const f = i / 12, y = 4 + f * (H - 4.4), a = i * 2.4 + a0, out = i === 12 ? 0 : 1.35 * Math.sin(Math.PI * (0.25 + f * 0.62)), b = at(y - 0.5), p: V3 = [b[0] + Math.cos(a) * out, y, b[2] + Math.sin(a) * out], s = 0.7 + r() * 0.3 + (1 - f) * 0.14;
    clump(leaf, r, p, s, 0.85, 5, shades); sprays(leaf, r, [p[0], p[1] - s * 0.2, p[2]], s, 1, 7, shades);
    if (i % 2 === 0 && i < 11) stem(t, [b, p], [0.05, 0.03], 3, () => C.birchGrey);
  }
  return done(wood, leaf);
}

/** a fir: a straight trunk, bare below, and skirts of boughs that droop at their ends, up to a spike */
export function firTree(seed: number, H: number, wide: number, bare = 2.7 + H * 0.05): Part[] {
  const r = rng(seed), wood = leaves(), t = wood.t, leaf = leaves(), R = 0.13 + H * 0.0125, tiers = Math.round(H * 0.72);
  stem(t, [[0, -0.3, 0], [0, 0.15, 0], [0, 0.7, 0], [0, H * 0.45, 0], [0, H * 0.92, 0]], [R * 1.6, R * 1.3, R, R * 0.7, 0.04], 7, (i) => (i % 3 ? bark.fir : bark.firB));
  stem(wood.far, [[0, -0.3, 0], [0, H * 0.6, 0]], [R * 1.2, R * 0.5], 4, () => bark.fir);
  const tops = [L.firLow, L.firMid, L.firMid, L.firTop];
  const cone = (y: number, rad: number, top: number, c: RGB) => { const p = (k: number): V3 => [Math.cos(k * 1.0472 + y) * rad * (k % 2 ? 1.05 : 0.8), y - rad * 0.12, Math.sin(k * 1.0472 + y) * rad * (k % 2 ? 1.05 : 0.8)]; for (let k = 0; k < 6; k++) { leaf.far.tri([0, top, 0], p((k + 1) % 6), p(k), k % 2 ? c : L.firMid); leaf.far.tri([0, y + rad * 0.2, 0], p(k), p((k + 1) % 6), L.firDeep); } };
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, y = bare + 0.5 + f * (H - bare - 1.7), rad = (wide * Math.pow(1 - f, 0.85) + 0.32) * (0.9 + r() * 0.2), n = f < 0.55 ? 8 : 6, tall = rad * 0.5 + 0.75, a0 = r() * 6.28;
    if (i % 2 === 0) cone(y, rad, y + tall * 1.7, i % 4 ? L.firLow : L.firTop); // (from afar: every other skirt, plain)
        for (let k = 0; k < n; k++) {
      // (a bough, a piece of its own: two facets down from the trunk to its drooping tip, a notch between it and the next, dark beneath)
      const a = a0 + (k / n) * 6.283, w = (Math.PI / n) * 0.98, len = rad * (0.82 + r() * 0.36), ca = Math.cos(a) * 0.02, sa = Math.sin(a) * 0.02, apex: V3 = [ca, y + tall, sa], heart: V3 = [ca, y + tall * 0.1, sa], tip: V3 = [Math.cos(a) * len, y - len * (0.16 + r() * 0.16), Math.sin(a) * len];
      const N = (s: number): V3 => [Math.cos(a + w * s) * rad * 0.62, y + tall * 0.2, Math.sin(a + w * s) * rad * 0.62], c = tops[Math.floor(r() * 4)]!;
      leaf.t.tri(apex, tip, N(-1), c); leaf.t.tri(apex, N(1), tip, r() < 0.3 ? L.firTip : c);
      leaf.t.tri(heart, N(-1), tip, L.firDeep); leaf.t.tri(heart, tip, N(1), L.firDeep);
    }
  }
  for (const [q, n] of [[leaf.t, 5], [leaf.far, 3]] as const) q.cone(0, H - 1.7, 0, 0.34, 1.7, n, L.firTip);
  return done(wood, leaf);
}

/** a kind of tree: its model, how tall it stands (m), and whether it is a conifer; `low`: brush, too small to count as a tree from afar */
export type TreeKind = { parts: () => Part[]; tall: number; fir?: boolean; low?: boolean };
export const TREES: readonly TreeKind[] = [
  { parts: () => firTree(201, 11, 2.0), tall: 11, fir: true }, { parts: () => firTree(202, 14, 2.35), tall: 14, fir: true }, { parts: () => firTree(203, 17, 2.6), tall: 17, fir: true },
  { parts: () => oakTree(211), tall: 10.4 }, { parts: () => oakTree(212), tall: 10.4 }, { parts: () => beechTree(213), tall: 13.2 }, { parts: () => birchTree(221), tall: 11.2 },
  { parts: () => bush(231).map((p, i) => (i ? { ...p, soft: true, foliage: true } : p)), tall: 1.2, low: true }, { parts: () => firTree(204, 4.2, 1.15, 0.25), tall: 4.2, fir: true, low: true }];
