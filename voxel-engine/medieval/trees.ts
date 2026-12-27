/**
 * The realm's trees: full height, with crowns of many leaf clumps that close up into a canopy.
 *
 * Their shapes are ProcThreeTree's (medieval/plant-shapes.ts, made by tools/plants/bake.mjs): where the trunk and the big limbs run, and
 * where the leaves are. Here they are built as light models: each clump of leaves is a crumpled ball as wide each way as the
 * leaves there reach, with single leaves standing off it, which break up the outline for one triangle each; a spruce is its boughs.
 * The parts are not joined to each other: each clump is a closed shape of its own, so that when the tree falls
 * (farm/timber.ts) whole clumps can snap off it. A tree is 300 to 850 triangles.
 */
import { C, Tris, hex, rng, part, type Part } from "../farm/farm-scene";
import { TREE_SHAPES, type TreeShape } from "./plant-shapes";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const L = {
  oakDeep: hex("#2f5a26"), oakLow: hex("#3b6e2d"), oakMid: hex("#4a8135"), oakTop: hex("#5f983f"), oakSun: hex("#76aa4a"),
  ashLow: hex("#467a30"), ashMid: hex("#5a9038"), ashTop: hex("#74a845"), ashSun: hex("#8dba55"),
  elmDeep: hex("#36592a"), elmLow: hex("#456d30"), elmMid: hex("#588239"), elmTop: hex("#6d9645"),
  rowanLow: hex("#33602e"), rowanMid: hex("#437638"), rowanTop: hex("#588c43"), berry: hex("#c8371f"),
  pineDeep: hex("#24462f"), pineLow: hex("#31593a"), pineMid: hex("#3f6b45"), pineTop: hex("#548055"),
  juniperDeep: hex("#2c4b3a"), juniperLow: hex("#3b5f49"), juniperMid: hex("#4c735a"), juniperTop: hex("#628a6e"),
  firDeep: hex("#17331f"), firLow: hex("#1d3f27"), firMid: hex("#254d2e"), firTop: hex("#305e38"), firTip: hex("#417245"),
};
/** the colours that drift in the wind */
export const FOLIAGE: RGB[] = Object.values(L);
const bark = { oak: hex("#5a4632"), oakB: hex("#4c3a29"), ash: hex("#7c7364"), ashB: hex("#6b6356"), elm: hex("#665443"), elmB: hex("#574738"), rowan: hex("#77706a"), rowanB: hex("#655f59"), pine: hex("#6b4a35"), pineB: hex("#5b3f2e"), pineRed: hex("#a5623a"), pineRedB: hex("#94552f"), fir: hex("#5c4130"), firB: hex("#4b3426") };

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

/** a clump of leaves as the bake has it (plant-shapes.ts): a crumpled ball, lighter on top, each facet a shade of its own (from afar two five-sided cones, base to base) */
function clump({ t, far }: Leaves, r: () => number, m: readonly number[], shades: readonly RGB[], fat: number) {
  const [x, y, z, up, down] = m.map((v) => v / 100) as [number, number, number, number, number], n = shades.length - 1, sh = (k: number) => shades[Math.max(0, Math.min(n, Math.round(k * n + (r() - 0.5) * 1.5)))]!;
  const ring = (o: number, h: number, turn: number) => Array.from({ length: 6 }, (_, k): V3 => { const a = ((k + turn) / 6) * Math.PI * 2, w = (m[o + k]! / 100) * fat; return [x + Math.cos(a) * w, y + h * (0.85 + r() * 0.3), z + Math.sin(a) * w]; });
  const A = ring(5, up * 0.42, 0), B = ring(11, -down * 0.4, 0.5), top: V3 = [x, y + up * fat, z], low: V3 = [x, y - down * fat, z];
  for (let k = 0; k < 6; k++) { const q = (k + 1) % 6; t.tri(top, A[q]!, A[k]!, sh(0.95)); t.tri(A[k]!, A[q]!, B[k]!, sh(0.62)); t.tri(A[q]!, B[q]!, B[k]!, sh(0.4)); t.tri(low, B[k]!, B[q]!, sh(0.05)); }
  const wide = (m.slice(5).reduce((s, v) => s + v, 0) / 1200) * fat, mid = Array.from({ length: 5 }, (_, k): V3 => { const a = (k / 5) * Math.PI * 2 + x; return [x + Math.cos(a) * wide * 1.08, y, z + Math.sin(a) * wide * 1.08]; });
  for (let k = 0; k < 5; k++) { far.tri(top, mid[(k + 1) % 5]!, mid[k]!, shades[Math.max(0, n - (k % 2 ? 2 : 1))]!); far.tri(low, mid[k]!, mid[(k + 1) % 5]!, shades[Math.min(n, k % 2)]!); }
  return { c: [x, y, z] as V3, wide, flat: (up + down) / 2 / Math.max(0.05, wide / fat) };
}
/** single leaves (a spray each) standing off a clump */
function sprays({ t }: Leaves, r: () => number, c: V3, size: number, flat: number, n: number, shades: readonly RGB[], big = 1) {
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, h = -0.5 + r() * 1.35, w = Math.sqrt(Math.max(0, 1 - h * h)), d: V3 = [Math.cos(a) * w, h, Math.sin(a) * w];
    const p: V3 = [c[0] + d[0] * size * 0.84, c[1] + d[1] * size * flat * 0.84, c[2] + d[2] * size * 0.84], s = (0.27 + r() * 0.24) * big, b = r() * Math.PI * 2;
    const side: V3 = [Math.cos(b) * s * 0.6, (r() - 0.5) * s * 0.8, Math.sin(b) * s * 0.6];
    t.tri(add(p, side, 1), add(p, side, -1), add([p[0], p[1] - s * 0.35, p[2]], d, s * 1.7), shades[Math.max(0, Math.min(shades.length - 1, Math.round((h * 0.5 + 0.5) * (shades.length - 1) + (r() - 0.3))))]!);
  }
}

/** points of a baked line: x y z (m) and the radius there (m) */
const points = (l: readonly number[]) => { const p: V3[] = [], w: number[] = []; for (let i = 0; i < l.length; i += 4) { p.push([l[i]! / 100, l[i + 1]! / 100, l[i + 2]! / 100]); w.push(Math.max(0.02, l[i + 3]! / 1000)); } return { p, w }; };

type Dress = {
  shades: readonly RGB[]; /** the trunk's colour, by how far up it is (0..1), and which facet */ bark: (up: number, i: number) => RGB;
  /** single leaves off each clump, and how big; how much wider than its leaves a clump is drawn, to close the crown; how stout the trunk is against the design's */
  leaves: number; leaf?: number; fat?: number; stout?: number; /** bunches of berries a clump */ berries?: number; /** no dark heart in the crown */ open?: boolean; /** a birch's bark: long pale stretches with a thin dark band between */ bands?: boolean };
/** a tree whose crown is clumps of leaves: the design's trunk, limbs and clumps, in this dress */
function crowned(seed: number, s: TreeShape, o: Dress): Part[] {
  const r = rng(seed), wood = leaves(), leaf = leaves(), H = s.tall / 100, stout = o.stout ?? 1, fat = o.fat ?? 1.16, T = points(s.trunk);
  T.p[0] = [T.p[0]![0], -0.3, T.p[0]![2]];
  if (o.bands) {
    const P: V3[] = [], W: number[] = [], top = T.p[T.p.length - 1]![1];
    for (let y = -0.3, k = 0; y < top; y += k++ % 2 ? 0.09 : 0.85 + r() * 0.3) { let i = 1; while (T.p[i]![1] < y) i++; const a = T.p[i - 1]!, b = T.p[i]!, f = (y - a[1]) / (b[1] - a[1]); P.push([a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f]); W.push((T.w[i - 1]! + (T.w[i]! - T.w[i - 1]!) * f) * stout); }
    stem(wood.t, P, W, 5, (i) => (Math.floor(i / 5) % 2 ? (r() < 0.75 ? C.birchMark : C.birchGrey) : r() < 0.2 ? C.birchGrey : C.birch));
  } else stem(wood.t, T.p, T.w.map((w) => w * stout), 7, (i) => o.bark(T.p[Math.floor(i / 7)]![1] / H, i));
  stem(wood.far, [T.p[0]!, T.p[3]!, T.p[5]!], [T.w[1]!, T.w[3]!, T.w[5]!].map((w) => w * stout), 4, () => o.bark(0.2, 0));
  for (const l of s.limbs) { const q = points(l); stem(wood.t, q.p, q.w.map((w) => w * stout), 4, () => o.bark(q.p[0]![1] / H, 0)); }
  // (a dark one in the middle, so the sky does not show through)
  if (!o.open) {
    const n = s.clumps.length, mid = [0, 1, 2].map((k) => s.clumps.reduce((v, c) => v + c[k]!, 0) / n), w = s.clumps.reduce((v, c) => v + Math.hypot(c[0]! - mid[0]!, c[2]! - mid[2]!), 0) / n, h = s.clumps.reduce((v, c) => v + Math.abs(c[1]! - mid[1]!), 0) / n;
    clump(leaf, r, [...mid, h * 1.35, h * 1.1, ...Array.from({ length: 12 }, () => w * 0.95)], o.shades.slice(0, 2), 1);
  }
  for (const m of s.clumps) {
    const k = clump(leaf, r, m, o.shades, fat); sprays(leaf, r, k.c, k.wide, k.flat, o.leaves, o.shades, o.leaf);
    for (let i = 0; i < (o.berries ?? 0); i++) { // (a bunch hangs under the clump's edge)
      const a = r() * 6.28, x = k.c[0] + Math.cos(a) * k.wide * 0.98, z = k.c[2] + Math.sin(a) * k.wide * 0.98, y = k.c[1] - 0.05 - r() * 0.2, b = 0.1 + r() * 0.05;
      leaf.t.tri([x - b, y, z], [x + b, y, z + b * 0.4], [x, y - b * 1.5, z], L.berry); leaf.t.tri([x, y, z - b], [x, y, z + b], [x, y - b * 1.5, z], L.berry);
    }
  }
  return done(wood, leaf);
}
const two = (a: RGB, b: RGB) => (_: number, i: number) => ((i * 5) % 7 < 4 ? a : b);
/** a Scots pine's: grey-brown below, fox red above */
const pineBark = (up: number, i: number) => (up < 0.2 ? two(bark.pine, bark.pineB) : two(bark.pineRed, bark.pineRedB))(up, i);

/** a spruce: a straight trunk and the design's boughs, each a piece of its own that droops to its tip, dark beneath */
function boughed(seed: number, s: TreeShape, spread = 1): Part[] {
  const r = rng(seed), wood = leaves(), leaf = leaves(), H = s.tall / 100, T = points(s.trunk), tops = [L.firLow, L.firMid, L.firMid, L.firTop];
  T.p[0] = [T.p[0]![0], -0.3, T.p[0]![2]];
  stem(wood.t, [0, 1, 2, 4, 6].map((i) => T.p[i]!), [0, 1, 2, 4, 6].map((i) => T.w[i]! * 0.85), 7, (i) => (i % 3 ? bark.fir : bark.firB));
  stem(wood.far, [T.p[0]!, T.p[4]!], [T.w[1]! * 0.85, T.w[4]!], 4, () => bark.fir);
  const on = (y: number): V3 => { let i = 1; while (i < T.p.length - 1 && T.p[i]![1] < y) i++; const a = T.p[i - 1]!, b = T.p[i]!, k = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1))); return [a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k]; };
  for (const m of s.boughs) {
    const y = m[0]! / 100, a = m[1]! / 100, len = (m[2]! / 100) * spread + 0.18, tipY = Math.min(y - len * 0.08, m[3]! / 100 - len * 0.3), tall = len * 0.42 + 0.55, w = 0.44, q = on(y);
    // (each starts a hair out from the trunk's middle its own way: boughs that shared a corner would be one piece)
    const at = (up: number): V3 => [q[0] + Math.cos(a) * 0.02, y + up, q[2] + Math.sin(a) * 0.02], tip: V3 = [q[0] + Math.cos(a) * len, tipY, q[2] + Math.sin(a) * len], side = (d: number): V3 => [q[0] + Math.cos(a + w * d) * len * 0.68, y + (tipY - y) * 0.45, q[2] + Math.sin(a + w * d) * len * 0.68];
    const c = tops[Math.floor(r() * 4)]!, l = side(-1), n = side(1), apex = at(tall), heart = at(-0.05);
    leaf.t.tri(apex, tip, l, c); leaf.t.tri(apex, n, tip, r() < 0.3 ? L.firTip : c); leaf.t.tri(heart, l, tip, L.firDeep); leaf.t.tri(heart, tip, n, L.firDeep);
  }
  // from afar: plain skirts, as wide as the boughs there
  const lo = Math.min(...s.boughs.map((b) => b[0]!)) / 100, n = 6;
  for (let i = 0; i < n; i++) {
    const y = lo + ((H - lo) * i) / n, y1 = lo + ((H - lo) * (i + 1)) / n, here = s.boughs.filter((b) => b[0]! / 100 >= y && b[0]! / 100 < y1), R = (here.length ? here.reduce((v, b) => v + b[2]!, 0) / here.length / 100 : 0.3) * spread + 0.18, q = on(y), top = on(Math.min(H, y1 + R * 0.5));
    const p = (k: number): V3 => [q[0] + Math.cos(k * 1.0472 + y) * R * (k % 2 ? 1.05 : 0.8), y - R * 0.12, q[2] + Math.sin(k * 1.0472 + y) * R * (k % 2 ? 1.05 : 0.8)];
    for (let k = 0; k < 6; k++) { leaf.far.tri(top, p((k + 1) % 6), p(k), k % 2 ? (i % 2 ? L.firTop : L.firLow) : L.firMid); leaf.far.tri([q[0], y + R * 0.2, q[2]], p(k), p((k + 1) % 6), L.firDeep); }
  }
  const tipAt = on(H - 1.4);
  for (const [t, k] of [[leaf.t, 5], [leaf.far, 3]] as const) t.cone(tipAt[0], H - 1.4, tipAt[2], 0.3, 1.4, k, L.firTip);
  return done(wood, leaf);
}

const oak: Dress = { shades: [L.oakDeep, L.oakLow, L.oakMid, L.oakTop, L.oakSun], bark: two(bark.oak, bark.oakB), leaves: 8, stout: 0.75 };
const birch: Dress = { shades: [C.birchLeafC, C.birchLeafA, C.birchLeafA, C.birchLeafB], bark: () => C.birchGrey, bands: true, leaves: 8, fat: 1.1, stout: 0.95 };

/** a kind of tree: its model, how tall it stands (m), and whether it is a conifer; `low`: brush, too small to count as a tree from afar */
export type TreeKind = { parts: () => Part[]; tall: number; fir?: boolean; low?: boolean };
const kind = (s: TreeShape, parts: () => Part[], more: Partial<TreeKind> = {}): TreeKind => ({ parts, tall: s.tall / 100, ...more });
const S = TREE_SHAPES;
/** the woods' trees, by name */
const WOODS = {
  spruceA: kind(S.spruceA, () => boughed(201, S.spruceA, 1.4), { fir: true }), spruceB: kind(S.spruceB, () => boughed(202, S.spruceB, 1.4), { fir: true }),
  pine: kind(S.pine, () => crowned(203, S.pine, { shades: [L.pineDeep, L.pineLow, L.pineMid, L.pineTop], bark: pineBark, leaves: 9, leaf: 0.8, stout: 0.7 }), { fir: true }),
  oakA: kind(S.oakA, () => crowned(211, S.oakA, oak)), oakB: kind(S.oakB, () => crowned(212, S.oakB, oak)),
  ash: kind(S.ash, () => crowned(213, S.ash, { shades: [L.oakLow, L.ashLow, L.ashMid, L.ashTop, L.ashSun], bark: two(bark.ash, bark.ashB), leaves: 8, stout: 0.85 })),
  elm: kind(S.elm, () => crowned(214, S.elm, { shades: [L.elmDeep, L.elmLow, L.elmMid, L.elmTop], bark: two(bark.elm, bark.elmB), leaves: 8, stout: 0.75 })),
  birchA: kind(S.birchA, () => crowned(221, S.birchA, birch)), birchB: kind(S.birchB, () => crowned(222, S.birchB, birch)),
  rowan: kind(S.rowan, () => crowned(231, S.rowan, { shades: [L.rowanLow, L.rowanMid, L.rowanMid, L.rowanTop], bark: two(bark.rowan, bark.rowanB), leaves: 7, leaf: 0.85, stout: 0.8, berries: 3 })),
  hazel: kind(S.hazel, () => crowned(232, S.hazel, { shades: [L.oakLow, L.ashLow, L.ashMid, L.ashTop], bark: two(bark.oak, bark.oakB), leaves: 9, leaf: 0.4, open: true, stout: 0.6 }).map((p, i) => (i ? { ...p, soft: true } : p)), { low: true }),
  juniper: kind(S.juniper, () => crowned(233, S.juniper, { shades: [L.juniperDeep, L.juniperLow, L.juniperMid, L.juniperTop], bark: two(bark.fir, bark.firB), leaves: 8, leaf: 0.4, fat: 1.25, open: true }), { fir: true, low: true }),
};
type Name = keyof typeof WOODS;
const names = Object.keys(WOODS) as Name[], ids = (...l: Name[]) => l.map((n) => names.indexOf(n));
export const TREES: readonly TreeKind[] = names.map((n) => WOODS[n]);
/** which of TREES grow where (a kind named twice grows twice as often): the low woods, the high ones, and the brush of each */
export const GROWS = { low: ids("oakA", "oakB", "ash", "elm", "birchA", "birchB", "birchA", "rowan"), high: ids("spruceA", "spruceB", "spruceA", "spruceB", "pine"), brush: ids("hazel")[0]!, highBrush: ids("juniper")[0]! };
