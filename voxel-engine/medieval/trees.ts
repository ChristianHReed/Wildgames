/**
 * The realm's trees: full height, with crowns of many leaf clumps that close up into a canopy.
 *
 * Their shapes are ProcThreeTree's (medieval/plant-shapes.ts, made by tools/plants/bake.mjs): where the trunk and the big limbs run, and
 * where the leaves are. Here they are built as light models: each clump of leaves is a crumpled ball as wide each way as the
 * leaves there reach, with single leaves standing off it, which break up the outline for one triangle each; a spruce is its boughs.
 * The parts are not joined to each other: each clump is a closed shape of its own, so that when the tree falls
 * (farm/timber.ts) whole clumps can snap off it. A tree is 300 to 1100 triangles, an old giant some 2,000.
 *
 * Each has its four seasons in one model (farm/year.ts): every colour of `pal` says what becomes of it in spring, summer, autumn
 * and winter. The blossom and the berries are always there, and so is a fan of bare twigs inside each clump, which shows
 * when the leaves are down.
 */
import { C, Tris, hex, rng, part, type Part } from "../farm/farm-scene";
import type { Look } from "../farm/year";
import { SNOWY, bare, falls, fruit, h, palette, stays } from "./looks";
import { TREE_SHAPES, type TreeShape } from "./plant-shapes";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const { pal, list: LOOKED } = palette();
const L = {
  oak: pal(falls("#7f9c3a", "#b0702a", "#8d5226"), "#2f5a26", "#3b6e2d", "#4a8135", "#5f983f", "#76aa4a"),
  ash: pal(falls("#8ab048", "#d6b23a", "#b9a53c"), "#3b6e2e", "#467a30", "#5a9038", "#74a845", "#8dba55"),
  elm: pal(falls("#86a844", "#cf9e2e", "#a97a2a"), "#36592a", "#456d30", "#588239", "#6d9645"),
  birch: pal(falls("#97bb4c", "#e2b62f", "#d08f28"), "#4d7a34", "#5f8f3c", "#5f8f3d", "#7dab4a"),
  rowan: pal(falls("#7da346", "#c9482a", "#d9812e", "#f3efdf", 0.3), "#33602e", "#437638", "#437639", "#588c43"),
  hazel: pal(falls("#97b04a", "#d2a93a", "#b98a34", "#d8c25a", 0.2), "#3c6c2d", "#477b31", "#5b9139", "#75a946"),
  alder: pal(falls("#6f9440", "#6c6a32", "#7d6433"), "#2c5429", "#386630", "#467a38", "#589044"),
  willow: pal(falls("#a5bf58", "#d3bd4c", "#b9a852"), "#5a7a4c", "#6d8f5a", "#83a56c", "#9cba84"),
  aspen: pal(falls("#8db44c", "#eeb62a", "#e8932a"), "#4c7a3c", "#5f9048", "#78a858", "#94bd70"),
  cherry: pal(falls("#8fb04e", "#c65a34", "#dd9a3c", "#fbf7f0", 0.62), "#3a6a30", "#4a7e38", "#5f9443", "#76a850"),
  thorn: pal(falls("#7fa044", "#a5562e", "#b98238", "#fbf3ee", 0.55), "#345f2c", "#437234", "#55873c", "#6b9a49"),
  elder: pal(falls("#7ea243", "#b6a84a", "#a77f52", "#f4eed4", 0.3), "#335e2c", "#427335", "#55883e", "#6a9b4a"),
  rose: pal(falls("#7fa348", "#b5532f", "#c98a3a"), "#3c672f", "#4c7b38", "#5f9043", "#77a453"),
  thornsea: pal(falls("#8a9f68", "#a3a069", "#94905c"), "#5d7857", "#728d6a", "#88a27e", "#a2b996"),
  dwarf: pal(falls("#84a545", "#c23f24", "#d8702a"), "#41652e", "#527a37", "#668e42", "#7ea14f"),
  larch: pal(falls("#9cc455", "#e3a92c", "#cf8a26"), "#4a7440", "#5a8648", "#6c9851", "#82ab5e"),
  pine: pal(stays("#4f7d4a", 0.3), "#24462f", "#31593a", "#3f6b45", "#548055"),
  juniper: pal(stays("#55805f", 0.28), "#2c4b3a", "#3b5f49", "#4c735a", "#628a6e"),
  yew: pal(stays("#486f38", 0.24), "#1c3a22", "#26492a", "#325a33", "#42703f"),
  holly: pal(stays("#4c8040", 0.26), "#1d4427", "#28562f", "#356a3a", "#4b8550"),
  gorse: pal({ spring: { to: h("#5f7d3a"), alt: h("#f6cf2a"), share: 0.6 }, summer: { alt: h("#f2c92c"), share: 0.18 }, autumn: { to: h("#5c6f3c") }, winter: { alt: SNOWY, share: 0.35 } }, "#3c5a2f", "#4a6b36", "#5b7d40", "#6d8f4a"),
  /** a spruce's: the dark under a bough, the bough, and the tips, which are bright in spring and white in winter */
  firDeep: pal({}, "#17331f")[0]!, fir: pal(stays("#264f2e", 0.3), "#1d3f27", "#254d2e", "#254d2f", "#305e38"), firTip: pal(stays("#7fae4c", 0.72), "#417245")[0]!,
  /** Ironwood's spruces: blue-black, rusty at the tips; and the grey beard on its dead trees */
  ironDeep: pal({}, "#0d1a1e")[0]!, iron: pal(stays("#2b4746", 0.22), "#14262b", "#1a2f33", "#203a3c", "#294544"), ironTip: pal(stays("#6d6a44", 0.6), "#5b4a34")[0]!,
  beard: pal({ winter: { alt: SNOWY, share: 0.4 } }, "#66725f", "#566253", "#768069"),
  berry: pal(fruit(0.45), "#c8371f")[0]!, haw: pal(fruit(0.3), "#a92a22")[0]!, hip: pal(fruit(0.6), "#d2411f")[0]!, orange: pal(fruit(0.35), "#ee8a1e")[0]!, elderberry: pal(fruit(0), "#2c1c34")[0]!, hollyberry: pal({ spring: { keep: 0 }, summer: { keep: 0 }, autumn: { keep: 0.8 } }, "#d02a20")[0]!,
  /** a wild rose's flowers, open in early summer */
  rosebloom: pal({ spring: { keep: 0.5 }, autumn: { keep: 0 }, winter: { keep: 0 } }, "#f0a9c0")[0]!,
  /** the Ash's own (ash.ts): green all year, as the old poems have it, with new leaves in spring and some snow in winter */
  world: pal(stays("#93b84c", 0.2), "#437a31", "#4d8836", "#5b983d", "#72a948", "#8fbe56"),
  twig: pal(bare(), "#5a4636", "#6b5544"), twigGrey: pal(bare(), "#75695d", "#867a6d"), twigBirch: pal(bare(0.34), "#5b3f3c", "#6f4e49"), twigGold: pal(bare(0.2), "#a5893f", "#8d7440"), twigRed: pal(bare(0.25), "#7b4632", "#8f5a3e"),
};
/** leaves that stay green all winter, for things made of living wood (grove-shapes.ts) */
export const EVERGREEN = { holly: L.holly, yew: L.yew };
/** what the crowns turn to from afar (far.ts), by land.ts: `broad` are gone in winter, when `twig` shows; `wood`, further off still, turn to the grey of bare woods */
const crowns = [["#4b8437", "#b5722b"], ["#578f3e", "#d2a02f"], ["#669b46", "#c2562b"]] as const;
export const FAR = {
  broad: crowns.map(([c, a]) => pal({ spring: { to: h("#83ab48") }, autumn: { to: h(a) }, winter: { to: h("#8d8176"), keep: 0 } }, c)[0]!),
  wood: crowns.map(([c, a]) => pal({ spring: { to: h("#83ab48") }, autumn: { to: h(a) }, winter: { to: h("#8a7f77"), alt: h("#b9b6b4"), share: 0.35 } }, c)[0]!),
  twig: pal(bare(0.35), "#6b594b")[0]!,
  iron: ["#16292d", "#1b3134", "#22393a"].map((c) => pal({ winter: { to: h("#33494b"), alt: SNOWY, share: 0.22 } }, c)[0]!),
  fir: ["#264c30", "#2c5636", "#213f28"].map((c) => pal({ winter: { to: h("#4f7263"), alt: SNOWY, share: 0.3 } }, c)[0]!),
};
/** the colours that drift in the wind */
export const FOLIAGE: RGB[] = LOOKED.map(([c]) => c);
/** and what the seasons make of each */
export const TREE_YEAR: readonly (readonly [RGB, Look])[] = LOOKED;
const bark = { oak: hex("#5a4632"), oakB: hex("#4c3a29"), ash: hex("#7c7364"), ashB: hex("#6b6356"), elm: hex("#665443"), elmB: hex("#574738"), rowan: hex("#77706a"), rowanB: hex("#655f59"), pine: hex("#6b4a35"), pineB: hex("#5b3f2e"), pineRed: hex("#a5623a"), pineRedB: hex("#94552f"), fir: hex("#5c4130"), firB: hex("#4b3426"), alder: hex("#4f463d"), alderB: hex("#433b33"), willow: hex("#6e6250"), willowB: hex("#5c5142"), aspen: hex("#a7a690"), aspenB: hex("#8f8e7a"), cherry: hex("#54423a"), cherryB: hex("#46362f"), larch: hex("#77594a"), larchB: hex("#654a3d"), yew: hex("#7b4a38"), yewB: hex("#643b2d"), iron: hex("#4a2c22"), ironB: hex("#38231e"), dead: hex("#77706a"), deadB: hex("#5e5853"), rust: hex("#7a4630"), moss: hex("#5f7a35"), mossB: hex("#4c6a2e") };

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

/** the bare twigs of a clump: they fan out from its middle to where its leaves reach, each with a side shoot. From afar, a few broad ones */
function twigs({ t, far }: Leaves, r: () => number, c: V3, wide: number, flat: number, n: number, rgb: readonly RGB[], thick = 1) {
  const root: V3 = [c[0], c[1] - wide * flat * 0.55, c[2]];
  const ray = (o: Tris, a: V3, b: V3, w: number, k: number) => { const s: V3 = Math.abs(b[1] - a[1]) > 0.8 * Math.hypot(b[0] - a[0], b[2] - a[2]) ? [w, 0, w * 0.4] : [0, w, 0]; o.tri(add(a, s, 1), b, add(a, s, -1), rgb[k % rgb.length]!); };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.7, up = -0.15 + r() * 1.15, out = Math.sqrt(Math.max(0.1, 1 - up * up * 0.8)) * (0.85 + r() * 0.35), end: V3 = [c[0] + Math.cos(a) * wide * out, c[1] + up * wide * flat, c[2] + Math.sin(a) * wide * out];
    ray(t, root, end, 0.034 * thick, i);
    const m: V3 = [root[0] + (end[0] - root[0]) * 0.5, root[1] + (end[1] - root[1]) * 0.5, root[2] + (end[2] - root[2]) * 0.5], b = a + (i % 2 ? 0.7 : -0.7);
    ray(t, m, [m[0] + Math.cos(b) * wide * 0.55, m[1] + wide * flat * (0.25 + r() * 0.35), m[2] + Math.sin(b) * wide * 0.55], 0.02 * thick, i + 1);
    if (i % 2 === 0) ray(far, root, end, 0.075 * thick, i);
  }
}

/** points of a baked line: x y z (m) and the radius there (m) */
const points = (l: readonly number[]) => { const p: V3[] = [], w: number[] = []; for (let i = 0; i < l.length; i += 4) { p.push([l[i]! / 100, l[i + 1]! / 100, l[i + 2]! / 100]); w.push(Math.max(0.02, l[i + 3]! / 1000)); } return { p, w }; };

type Dress = {
  shades: readonly RGB[]; /** the trunk's colour, by how far up it is (0..1), and which facet */ bark: (up: number, i: number) => RGB;
  /** single leaves off each clump, and how big; how much wider than its leaves a clump is drawn, to close the crown; how stout the trunk is against the design's */
  leaves: number; /** open flowers a clump */ blooms?: RGB; leaf?: number; fat?: number; stout?: number; /** bunches of berries a clump, and their colour */ berries?: number; berry?: RGB;
  /** the colours of its bare twigs, if its leaves fall */ twigs?: readonly RGB[];
  /** an old one: its trunk flares into this many roots, with moss on its foot and along its limbs */ roots?: number; /** no dark heart in the crown */ open?: boolean; /** a birch's bark: long pale stretches with a thin dark band between */ bands?: boolean };
/** a tree whose crown is clumps of leaves: the design's trunk, limbs and clumps, in this dress */
function crowned(seed: number, s: TreeShape, o: Dress): Part[] {
  const r = rng(seed), wood = leaves(), leaf = leaves(), H = s.tall / 100, stout = o.stout ?? 1, fat = o.fat ?? 1.16, T = points(s.trunk);
  T.p[0] = [T.p[0]![0], -0.3, T.p[0]![2]];
  if (o.bands) {
    const P: V3[] = [], W: number[] = [], top = T.p[T.p.length - 1]![1];
    for (let y = -0.3, k = 0; y < top; y += k++ % 2 ? 0.09 : 0.85 + r() * 0.3) { let i = 1; while (T.p[i]![1] < y) i++; const a = T.p[i - 1]!, b = T.p[i]!, f = (y - a[1]) / (b[1] - a[1]); P.push([a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f]); W.push((T.w[i - 1]! + (T.w[i]! - T.w[i - 1]!) * f) * stout); }
    stem(wood.t, P, W, 5, (i) => (Math.floor(i / 5) % 2 ? (r() < 0.75 ? C.birchMark : C.birchGrey) : r() < 0.2 ? C.birchGrey : C.birch));
  } else stem(wood.t, T.p, T.w.map((w) => w * stout), o.roots ? 10 : 7, (i) => (o.roots && mossy(i, Math.floor(i / 10)) ? (i % 3 ? bark.moss : bark.mossB) : o.bark(T.p[Math.floor(i / (o.roots ? 10 : 7))]![1] / H, i)));
  if (o.roots) rooted(wood, r, o.roots, T.w[1]! * stout, (i) => (i % 3 === 0 ? bark.moss : o.bark(0, i)));
  stem(wood.far, [T.p[0]!, T.p[3]!, T.p[5]!], [T.w[1]!, T.w[3]!, T.w[5]!].map((w) => w * stout), 4, () => o.bark(0.2, 0));
  for (const l of s.limbs) { const q = points(l); stem(wood.t, q.p, q.w.map((w) => w * stout), o.roots ? 5 : 4, (i) => (o.roots && i % 5 === 1 ? bark.moss : o.bark(q.p[0]![1] / H, 0))); }
  // (a dark one in the middle, so the sky does not show through)
  if (!o.open) {
    const n = s.clumps.length, mid = [0, 1, 2].map((k) => s.clumps.reduce((v, c) => v + c[k]!, 0) / n), w = s.clumps.reduce((v, c) => v + Math.hypot(c[0]! - mid[0]!, c[2]! - mid[2]!), 0) / n, h = s.clumps.reduce((v, c) => v + Math.abs(c[1]! - mid[1]!), 0) / n;
    clump(leaf, r, [...mid, h * 1.35, h * 1.1, ...Array.from({ length: 12 }, () => w * 0.95)], o.shades.slice(0, 2), 1);
  }
  for (const m of s.clumps) {
    const k = clump(leaf, r, m, o.shades, fat); sprays(leaf, r, k.c, k.wide, k.flat, o.leaves, o.shades, o.leaf);
    if (o.twigs) twigs(leaf, r, k.c, k.wide, k.flat, k.wide > 0.9 ? 8 : 5, o.twigs, Math.min(1.5, 0.45 + k.wide * 0.5));
    if (o.blooms) for (let i = 0; i < 5; i++) { // (a flower lies open on the clump: a triangle and its half turn)
      const a = r() * 6.28, up = r() * 0.8, w = Math.sqrt(1 - up * up) * k.wide * 1.02, p: V3 = [k.c[0] + Math.cos(a) * w, k.c[1] + up * k.wide * k.flat * 1.05 + 0.03, k.c[2] + Math.sin(a) * w], z = 0.055;
      for (const q of [0, 1.05]) { const at = (n: number): V3 => [p[0] + Math.cos(q + n * 2.094) * z, p[1] + Math.sin(a + n) * z * 0.4 + q * 0.004, p[2] + Math.sin(q + n * 2.094) * z]; leaf.t.tri(at(0), at(1), at(2), o.blooms); }
    }
    for (let i = 0; i < (o.berries ?? 0); i++) { // (a bunch hangs under the clump's edge)
      const a = r() * 6.28, x = k.c[0] + Math.cos(a) * k.wide * 0.98, z = k.c[2] + Math.sin(a) * k.wide * 0.98, y = k.c[1] - 0.05 - r() * 0.2 * k.wide, b = (0.1 + r() * 0.05) * Math.min(1, 0.4 + k.wide * 0.6);
      leaf.t.tri([x - b, y, z], [x + b, y, z + b * 0.4], [x, y - b * 1.5, z], o.berry ?? L.berry); leaf.t.tri([x, y, z - b], [x, y, z + b], [x, y - b * 1.5, z], o.berry ?? L.berry);
    }
  }
  return done(wood, leaf);
}
/** moss on an old trunk: all round its foot, on one side further up */
const mossy = (i: number, up: number) => up < 2 ? (i * 7) % 5 < 2 : up < 3 && i % 10 < 3;
/** the roots of an old tree: ridges that run out from the trunk's foot into the ground */
function rooted(w: Leaves, r: () => number, n: number, R: number, col: (i: number) => RGB) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5, len = R * (2 + r() * 0.9), c = Math.cos(a), s = Math.sin(a), wide = R * 0.42, top: V3 = [c * R * 0.82, R * (1 + r() * 0.5), s * R * 0.82], mid: V3 = [c * len * 0.6, R * 0.42, s * len * 0.6], end: V3 = [c * len, -0.25, s * len];
    for (const d of [-1, 1]) { const f: V3 = [c * R * 0.8 - s * wide * d, -0.3, s * R * 0.8 + c * wide * d], g: V3 = [mid[0] - s * wide * 0.75 * d, -0.3, mid[2] + c * wide * 0.75 * d]; w.t.tri(top, mid, f, col(i * 2 + (d > 0 ? 1 : 0))); w.t.tri(mid, g, f, col(i + 1)); w.t.tri(mid, end, g, col(i + 2)); }
  }
}
const two = (a: RGB, b: RGB) => (_: number, i: number) => ((i * 5) % 7 < 4 ? a : b);
/** a Scots pine's: grey-brown below, fox red above */
const pineBark = (up: number, i: number) => (up < 0.2 ? two(bark.pine, bark.pineB) : two(bark.pineRed, bark.pineRedB))(up, i);

/** a spruce: a straight trunk and the design's boughs, each a piece of its own that droops to its tip, dark beneath */
function boughed(seed: number, s: TreeShape, spread = 1, o: { tops?: readonly RGB[]; tip?: RGB; deep?: RGB; twigs?: readonly RGB[]; bark?: [RGB, RGB]; roots?: number } = {}): Part[] {
  const r = rng(seed), wood = leaves(), leaf = leaves(), H = s.tall / 100, T = points(s.trunk), tops = o.tops ?? L.fir, tipC = o.tip ?? L.firTip, deep = o.deep ?? L.firDeep, [barkA, barkB] = o.bark ?? [bark.fir, bark.firB];
  T.p[0] = [T.p[0]![0], -0.3, T.p[0]![2]];
  stem(wood.t, [0, 1, 2, 4, 6].map((i) => T.p[i]!), [0, 1, 2, 4, 6].map((i) => T.w[i]! * (o.roots ? 1.15 : 0.85)), o.roots ? 9 : 7, (i) => (o.roots && mossy(i, Math.floor(i / 9)) ? bark.moss : i % 3 ? barkA : barkB));
  if (o.roots) rooted(wood, r, o.roots, T.w[1]! * 1.15, (i) => (i % 3 === 0 ? bark.mossB : i % 2 ? barkA : barkB));
  stem(wood.far, [T.p[0]!, T.p[4]!], [T.w[1]! * 0.85, T.w[4]!], 4, () => barkA);
  const on = (y: number): V3 => { let i = 1; while (i < T.p.length - 1 && T.p[i]![1] < y) i++; const a = T.p[i - 1]!, b = T.p[i]!, k = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1))); return [a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k]; };
  for (const m of s.boughs) {
    const y = m[0]! / 100, a = m[1]! / 100, len = (m[2]! / 100) * spread + 0.18, tipY = Math.min(y - len * 0.08, m[3]! / 100 - len * 0.3), tall = len * 0.42 + Math.min(0.55, H * 0.05), w = 0.44, q = on(y);
    // (each starts a hair out from the trunk's middle its own way: boughs that shared a corner would be one piece)
    const at = (up: number): V3 => [q[0] + Math.cos(a) * 0.02, y + up, q[2] + Math.sin(a) * 0.02], tip: V3 = [q[0] + Math.cos(a) * len, tipY, q[2] + Math.sin(a) * len], side = (d: number): V3 => [q[0] + Math.cos(a + w * d) * len * 0.68, y + (tipY - y) * 0.45, q[2] + Math.sin(a + w * d) * len * 0.68];
    const c = tops[Math.floor(r() * 4)]!, l = side(-1), n = side(1), apex = at(tall), heart = at(-0.05);
    leaf.t.tri(apex, tip, l, c); leaf.t.tri(apex, n, tip, r() < 0.3 ? tipC : c); leaf.t.tri(heart, l, tip, deep); leaf.t.tri(heart, tip, n, deep);
    if (o.twigs) { // (a larch's bare boughs: a rod, and shoots along it)
      const b0 = at(0.1), b1 = at(0.02), e: V3 = [tip[0], tip[1] + len * 0.16, tip[2]], k = o.twigs[Math.floor(r() * o.twigs.length)]!; leaf.t.tri(b0, e, b1, k); leaf.far.tri([b0[0], b0[1] + 0.06, b0[2]], e, b1, k);
      for (const d of [-1, 1]) for (const u of [0.45, 0.72]) { const p: V3 = [q[0] + (e[0] - q[0]) * u, y + 0.06 + (e[1] - y) * u, q[2] + (e[2] - q[2]) * u], g = a + d * 0.9; leaf.t.tri([p[0], p[1] + 0.03, p[2]], [p[0] + Math.cos(g) * len * 0.3, p[1] - 0.12, p[2] + Math.sin(g) * len * 0.3], [p[0], p[1] - 0.03, p[2]], k); }
    }
  }
  // from afar: plain skirts, as wide as the boughs there
  const lo = Math.min(...s.boughs.map((b) => b[0]!)) / 100, n = 6;
  for (let i = 0; i < n; i++) {
    const y = lo + ((H - lo) * i) / n, y1 = lo + ((H - lo) * (i + 1)) / n, here = s.boughs.filter((b) => b[0]! / 100 >= y && b[0]! / 100 < y1), R = (here.length ? here.reduce((v, b) => v + b[2]!, 0) / here.length / 100 : 0.3) * spread + 0.18, q = on(y), top = on(Math.min(H, y1 + R * 0.5));
    const p = (k: number): V3 => [q[0] + Math.cos(k * 1.0472 + y) * R * (k % 2 ? 1.05 : 0.8), y - R * 0.12, q[2] + Math.sin(k * 1.0472 + y) * R * (k % 2 ? 1.05 : 0.8)];
    for (let k = 0; k < 6; k++) { leaf.far.tri(top, p((k + 1) % 6), p(k), k % 2 ? (i % 2 ? tops[3]! : tops[0]!) : k % 4 ? tipC : tops[1]!); leaf.far.tri([q[0], y + R * 0.2, q[2]], p(k), p((k + 1) % 6), deep); }
  }
  const tipAt = on(H - Math.min(1.4, H * 0.2));
  for (const [t, k] of [[leaf.t, 5], [leaf.far, 3]] as const) t.cone(tipAt[0], H - Math.min(1.4, H * 0.2), tipAt[2], 0.3 * Math.min(1, H / 7), Math.min(1.4, H * 0.2), k, tipC);
  return done(wood, leaf);
}

/** a dead spruce, still standing: a bare grey trunk snapped off at the top, the stubs of its boughs, and grey beard hanging off them */
function snag(seed: number, s: TreeShape): Part[] {
  const r = rng(seed), wood = leaves(), leaf = leaves(), T = points(s.trunk), col = (i: number) => ((i * 5) % 9 === 0 ? bark.rust : i % 3 ? bark.dead : bark.deadB);
  T.p[0] = [T.p[0]![0], -0.3, T.p[0]![2]];
  stem(wood.t, [0, 1, 2, 3, 4].map((i) => T.p[i]!), [0, 1, 2, 3, 4].map((i) => T.w[i]! * 0.95), 6, col);
  // (the break: a crown of splinters)
  const top = T.p[4]!, w = T.w[4]! * 0.95;
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283, b = ((k + 1) / 6) * 6.283, p: V3 = [top[0] + Math.cos(a) * w, top[1], top[2] + Math.sin(a) * w], q: V3 = [top[0] + Math.cos(b) * w, top[1], top[2] + Math.sin(b) * w]; wood.t.tri(q, p, [(p[0] + q[0]) / 2, top[1] + 0.25 + r() * 0.8, (p[2] + q[2]) / 2], bark.rust); wood.t.tri(p, q, [top[0], top[1] + 0.1, top[2]], bark.ironB); }
  stem(wood.far, [T.p[0]!, T.p[2]!, top], [T.w[1]!, T.w[2]!, w], 4, col);
  const boughs = s.boughs.filter((b) => b[0]! / 100 < top[1] - 0.3 && b[0]! / 100 > 1.6), step = Math.max(1, Math.floor(boughs.length / 13));
  boughs.forEach((m, n) => {
    if (n % step) return;
    const y = m[0]! / 100, a = m[1]! / 100, len = (m[2]! / 100) * (0.45 + r() * 0.75); let i = 1; while (i < 4 && T.p[i]![1] < y) i++;
    const A = T.p[i - 1]!, B = T.p[i]!, k = (y - A[1]) / (B[1] - A[1]), at = (d: number, up: number, g = a): V3 => [A[0] + (B[0] - A[0]) * k + Math.cos(g) * d, y + up, A[2] + (B[2] - A[2]) * k + Math.sin(g) * d], mid = at(len * 0.55, -len * 0.1), end = at(len, len * 0.05, a + 0.12);
    stem(wood.t, [at(0.02, 0.06), mid, end], [0.06, 0.04, 0.012], 3, col, 1); wood.far.tri(at(0, 0.09), end, at(0, -0.05), bark.deadB);
    if (len > 0.7) stem(wood.t, [mid, at(len * 0.8, len * 0.16, a - 0.4)], [0.028, 0.008], 3, col, 1);
    for (let h = 0; h < 5; h++) { const f = 0.3 + h * 0.15, p = at(len * f, -len * 0.1 * Math.min(1, f * 1.8) + 0.02), z = 0.03 + r() * 0.04, dx = Math.cos(a) * z, dz = Math.sin(a) * z; leaf.t.tri([p[0] - dx, p[1], p[2] - dz], [p[0] + dx, p[1], p[2] + dz], [p[0] + (r() - 0.5) * 0.1, p[1] - 0.25 - r() * 0.5, p[2] + (r() - 0.5) * 0.1], L.beard[Math.floor(r() * 3)]!); }
  });
  return done(wood, leaf);
}
const ironclad = { tops: L.iron, tip: L.ironTip, deep: L.ironDeep, bark: [bark.iron, bark.ironB] as [RGB, RGB] };

const oak: Dress = { shades: L.oak, bark: two(bark.oak, bark.oakB), leaves: 8, stout: 0.75, twigs: L.twig };
const birch: Dress = { shades: L.birch, bark: () => C.birchGrey, bands: true, leaves: 8, fat: 1.1, stout: 0.95, twigs: L.twigBirch };
const soft = (p: Part[]) => p.map((q, i) => (i ? { ...q, soft: true } : q));

/** a kind of tree: its model, how tall it stands (m), and whether it is a conifer; `low`: brush, too small to count as a tree from
 * afar; `old`: a giant, how thick its foot is (m from its middle) */
export type TreeKind = { parts: () => Part[]; tall: number; fir?: boolean; low?: boolean; old?: number };
const kind = (s: TreeShape, parts: () => Part[], more: Partial<TreeKind> = {}): TreeKind => ({ parts, tall: s.tall / 100, ...more });
const S = TREE_SHAPES;
const tree = (n: keyof typeof S, seed: number, o: Dress, more: Partial<TreeKind> = {}) => kind(S[n], () => crowned(seed, S[n], o), more);
/** brush: you push through it */
const bush = (n: keyof typeof S, seed: number, o: Dress, more: Partial<TreeKind> = {}) => kind(S[n], () => soft(crowned(seed, S[n], { open: true, leaf: 0.4, stout: 0.6, ...o })), { low: true, ...more });
/** the woods' trees, by name */
const WOODS = {
  spruceA: kind(S.spruceA, () => boughed(201, S.spruceA, 1.4), { fir: true }), spruceB: kind(S.spruceB, () => boughed(202, S.spruceB, 1.4), { fir: true }),
  pine: tree("pine", 203, { shades: L.pine, bark: pineBark, leaves: 9, leaf: 0.8, stout: 0.7 }, { fir: true }),
  oakA: tree("oakA", 211, oak), oakB: tree("oakB", 212, oak),
  ash: tree("ash", 213, { shades: L.ash, bark: two(bark.ash, bark.ashB), leaves: 8, stout: 0.85, twigs: L.twigGrey }),
  elm: tree("elm", 214, { shades: L.elm, bark: two(bark.elm, bark.elmB), leaves: 8, stout: 0.75, twigs: L.twig }),
  birchA: tree("birchA", 221, birch), birchB: tree("birchB", 222, birch),
  rowan: tree("rowan", 231, { shades: L.rowan, bark: two(bark.rowan, bark.rowanB), leaves: 7, leaf: 0.85, stout: 0.8, berries: 3, twigs: L.twigGrey }),
  hazel: bush("hazel", 232, { shades: L.hazel, bark: two(bark.oak, bark.oakB), leaves: 9, twigs: L.twig }),
  juniper: kind(S.juniper, () => crowned(233, S.juniper, { shades: L.juniper, bark: two(bark.fir, bark.firB), leaves: 8, leaf: 0.4, fat: 1.25, open: true }), { fir: true, low: true }),
  // by the water
  alder: tree("alder", 241, { shades: L.alder, bark: two(bark.alder, bark.alderB), leaves: 8, stout: 0.8, twigs: L.twigRed }),
  willow: tree("willow", 242, { shades: L.willow, bark: two(bark.willow, bark.willowB), leaves: 10, leaf: 1.1, stout: 0.8, twigs: L.twigGold }),
  // the edge of the woods, and lone trees in the meadows
  aspen: tree("aspen", 243, { shades: L.aspen, bark: two(bark.aspen, bark.aspenB), leaves: 9, leaf: 0.8, stout: 0.85, twigs: L.twigGrey }),
  birdcherry: tree("birdcherry", 244, { shades: L.cherry, bark: two(bark.cherry, bark.cherryB), leaves: 9, leaf: 0.8, stout: 0.8, twigs: L.twig }),
  hawthorn: tree("hawthorn", 245, { shades: L.thorn, bark: two(bark.oak, bark.oakB), leaves: 8, leaf: 0.6, stout: 0.8, berries: 2, berry: L.haw, twigs: L.twig }),
  // the high woods and the last trees below the fells
  larch: kind(S.larch, () => boughed(246, S.larch, 1.25, { tops: L.larch, tip: L.larch[3], deep: L.larch[0], twigs: L.twigGold, bark: [bark.larch, bark.larchB] }), { fir: true }),
  fellbirch: tree("fellbirch", 247, { ...birch, leaf: 0.6, stout: 0.9 }),
  yew: tree("yew", 248, { shades: L.yew, bark: two(bark.yew, bark.yewB), leaves: 9, leaf: 0.7, stout: 0.75, berries: 1, berry: L.hollyberry }, { fir: true }),
  // brush, and the young trees that come up under the old
  elder: bush("elder", 251, { shades: L.elder, bark: two(bark.elm, bark.elmB), leaves: 8, leaf: 0.55, berries: 2, berry: L.elderberry, twigs: L.twigGrey }),
  holly: bush("holly", 252, { shades: L.holly, bark: two(bark.alder, bark.alderB), leaves: 9, leaf: 0.45, berries: 2, berry: L.hollyberry }),
  dogrose: bush("dogrose", 253, { shades: L.rose, bark: two(bark.oak, bark.oakB), leaves: 7, leaf: 0.35, berries: 2, berry: L.hip, blooms: L.rosebloom, twigs: L.twigRed }),
  seabuckthorn: bush("seabuckthorn", 254, { shades: L.thornsea, bark: two(bark.elm, bark.elmB), leaves: 8, leaf: 0.4, berries: 4, berry: L.orange, twigs: L.twigGrey }),
  gorse: bush("gorse", 255, { shades: L.gorse, bark: two(bark.oak, bark.oakB), leaves: 10, leaf: 0.35 }),
  dwarfbirch: bush("dwarfbirch", 256, { shades: L.dwarf, bark: two(bark.cherry, bark.cherryB), leaves: 7, leaf: 0.28, twigs: L.twigBirch }),
  youngspruce: kind(S.youngspruce, () => soft(boughed(257, S.youngspruce, 1.15)), { fir: true, low: true }),
  youngash: bush("youngash", 258, { shades: L.ash, bark: two(bark.ash, bark.ashB), leaves: 8, leaf: 0.5, stout: 0.8, twigs: L.twigGrey }),
  // the old ones, deep in the big woods
  oldoak: tree("oldoak", 261, { ...oak, leaves: 9, leaf: 1.7, stout: 1.3, roots: 7 }, { old: 1.3 }),
  oldash: tree("oldash", 262, { shades: L.ash, bark: two(bark.ash, bark.ashB), leaves: 9, leaf: 1.7, stout: 1.15, roots: 6, twigs: L.twigGrey }, { old: 1 }),
  oldspruce: kind(S.oldspruce, () => boughed(263, S.oldspruce, 1.75, { roots: 7 }), { fir: true, old: 0.9 }),
  oldpine: tree("oldpine", 264, { shades: L.pine, bark: pineBark, leaves: 10, leaf: 1.5, stout: 1.35, roots: 6 }, { fir: true, old: 0.8 }),
  // Ironwood's
  ironspruceA: kind(S.spruceA, () => boughed(271, S.spruceA, 1.25, ironclad), { fir: true }), ironspruceB: kind(S.spruceB, () => boughed(272, S.spruceB, 1.6, ironclad), { fir: true }),
  irondead: { fir: true, parts: () => snag(273, S.spruceB), tall: S.spruceB.trunk[4 * 4 + 1]! / 100 }, youngiron: kind(S.youngspruce, () => soft(boughed(274, S.youngspruce, 1.1, ironclad)), { fir: true, low: true }),
  oldiron: kind(S.oldspruce, () => boughed(275, S.oldspruce, 1.7, { ...ironclad, roots: 7 }), { fir: true, old: 0.9 }),
};
export type TreeName = keyof typeof WOODS;
const names = Object.keys(WOODS) as TreeName[];
export const TREES: readonly TreeKind[] = names.map((n) => WOODS[n]);
/** a tree's place in TREES */
export const treeNo = Object.fromEntries(names.map((n, i) => [n, i])) as Record<TreeName, number>;
/** what a kind is called in the world: "tree-old" ones take more blows of the axe (farm/world.ts) */
export const treeName = (i: number) => (TREES[i]!.old ? `tree-old-${i}` : `tree-${i}`);
/** which trees grow in each kind of country (biomes.ts), and which brush; one named twice grows twice as often */
type Stand = { trees: readonly TreeName[]; brush: readonly TreeName[] };
export const GROWS: Record<"low" | "high" | "water" | "field" | "fell" | "shore" | "iron", Stand> & { old: { low: readonly TreeName[]; high: readonly TreeName[]; iron: readonly TreeName[] } } = {
  low: { trees: ["oakA", "oakB", "ash", "elm", "birchA", "birchB", "aspen", "rowan", "birdcherry"], brush: ["hazel", "hazel", "holly", "elder", "youngash", "youngash", "dogrose"] },
  high: { trees: ["spruceA", "spruceB", "spruceA", "spruceB", "pine", "pine", "larch"], brush: ["youngspruce", "youngspruce", "juniper", "holly"] },
  water: { trees: ["alder", "alder", "willow", "birchA"], brush: ["elder", "hazel"] },
  field: { trees: ["hawthorn", "birdcherry", "rowan", "oakA", "hawthorn"], brush: ["dogrose", "elder", "hazel"] },
  fell: { trees: ["fellbirch", "fellbirch", "larch"], brush: ["dwarfbirch", "dwarfbirch", "juniper", "gorse"] },
  shore: { trees: ["pine"], brush: ["seabuckthorn", "seabuckthorn", "gorse"] },
  iron: { trees: ["ironspruceA", "ironspruceB", "ironspruceA", "ironspruceB", "ironspruceB", "irondead"], brush: ["youngiron", "youngiron", "juniper"] },
  old: { iron: ["oldiron"], low: ["oldoak", "oldoak", "oldash"], high: ["oldspruce", "oldspruce", "oldpine"] },
};

/** what the Ash (ash.ts) is grown from: its leaves' and bark's colours, and how a stem, a clump and its loose leaves are made */
export const GROW = { leaf: L.world, bark: [bark.ash, bark.ashB] as const, moss: [bark.moss, bark.mossB] as const, stem, clump, sprays, leaves };
