/**
 * The Ash: a giant tree on the plain north-west of Lakeby, seen from far off, with a well at its roots. It stands for
 * Yggdrasil, which the old poems say is green all year.
 *
 * Nothing is built on it: you climb it by hand (farm/climb.ts). Three broken boughs up its trunk are wide enough to stand
 * on and get your breath back, and the great boughs of the crown, from 50 m up, are wide enough to walk out along and look
 * about you. At its foot are the well and the slab beside it (land-spirits.ts), a seat and a lamp.
 *
 * It is one model: what you walk on, hold and walk into is made of plain cells of its own (the trunk, the roots, the lower
 * boughs), and the leaves have none, so a tree 90 m tall costs little more than a house. What it costs on a phone was
 * measured before the rest was built: PERFORMANCE.md.
 */
import { LAMP_NIGHT } from "../farm/fittings";
import { Tris, hex, rng, type Kind, type Part } from "../farm/farm-scene";
import { bench } from "../island/harbour";
import { Flats, KindList, rect, type P2, type RGB, type Rect } from "../island/chain/kit";
import { M } from "./kit";
import { PATHS, roadColor } from "./town";
import { GROW } from "./trees";
import type { Site } from "./towns";

type V3 = [number, number, number];
/** where its trunk stands: the middle of a tile, so its roots reach no further than the tiles round it */
export const ASH = { x: -688, z: -688 };
/** how high the lowest great boughs leave the trunk, and the tree's top */
export const BOUGHS = 50, TALL = 92;
/** the way round, from east toward south: where the road comes to the trunk (there is no root there), and where the well lies */
const START = (78 / 180) * Math.PI, WELL_A = 0.3, WELL_R = 12.6;
/** the broken boughs you can rest on: how high, which way round, how far they stand out from the trunk's middle */
export const STUBS = [[13.5, START + 0.5, 6.4], [27, START - 0.9, 6.2], [40, START + 0.7, 5.9]] as const;
const STUB_R = 0.62;
const on = (a: number, r: number, y = 0): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
const place = (a: number, r: number): P2 => [ASH.x + Math.cos(a) * r, ASH.z + Math.sin(a) * r];
export const WELL = place(WELL_A, WELL_R), SLAB = place(WELL_A + 0.24, WELL_R - 0.4);
/** where the road ends, at the trunk */
export const FOOT = place(START, 6.2);
/** are you standing up among the great boughs (`y`: over the ground)? */
export const aloft = (x: number, z: number, y: number) => y > BOUGHS - 1 && y < TALL && Math.hypot(x - ASH.x, z - ASH.z) < 36;

/** the trunk's thickness by height */
const GIRTH: [number, number][] = [[-0.6, 5.5], [1.2, 4.75], [4, 4.3], [10, 4.1], [20, 3.95], [30, 3.75], [44, 3.45], [54, 2.9], [64, 2.1], [74, 1.2], [84, 0.35]];
const girth = (y: number) => { let i = 1; while (i < GIRTH.length - 1 && GIRTH[i]![0] < y) i++; const [a, p] = GIRTH[i - 1]!, [b, q] = GIRTH[i]!, k = Math.max(0, Math.min(1, (y - a) / (b - a))); return p + (q - p) * k; };

/** a thin rope or stick: three sides, no ends */
function rod(t: Tris, a: V3, b: V3, r: number, c: RGB) {
  const d = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(d[0]!, d[1]!), s: V3 = l < 0.02 ? [1, 0, 0] : [-d[1]! / l, 0, d[0]! / l], up: V3 = l < 0.02 ? [0, 0, 1] : [0, 1, 0];
  const P = (o: V3, k: number): V3 => { const q = (k / 3) * Math.PI * 2 + 0.5; return [o[0] + (s[0] * Math.cos(q) + up[0] * Math.sin(q)) * r, o[1] + (s[1] * Math.cos(q) + up[1] * Math.sin(q)) * r, o[2] + (s[2] * Math.cos(q) + up[2] * Math.sin(q)) * r]; };
  for (let k = 0; k < 3; k++) t.quad(P(a, k), P(a, k + 1), P(b, k + 1), P(b, k), c);
}

type Clump = { c: V3; wide: number };
/** where the boughs run and the clumps of leaves sit: always the same */
function crown(): { boughs: { pts: V3[]; r: number[] }[]; clumps: Clump[] } {
  const r = rng(9117), boughs: { pts: V3[]; r: number[] }[] = [], clumps: Clump[] = [];
  // four tiers of boughs, the lowest reaching widest; each rises from the trunk, runs out and bends down a little at its end
  for (const [y, n, out, up, wide] of [[BOUGHS, 6, 34, 9, 6.6], [57, 7, 30, 12, 6.2], [65, 6, 23, 12, 5.8], [73, 5, 14, 11, 5.2]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + (y % 2) * 0.5) / n) * Math.PI * 2 + (r() - 0.5) * 0.35, len = out * (0.86 + r() * 0.26), rise = up * (0.8 + r() * 0.4), b = girth(y) * 0.36, bend = (r() - 0.5) * 0.5;
    const at = (u: number): V3 => { const q = a + bend * u * u; return [Math.cos(q) * len * u, y + rise * Math.sin(u * 2.1), Math.sin(q) * len * u]; };
    boughs.push({ pts: [0, 0.3, 0.62, 1].map(at), r: [b, b * 0.72, b * 0.42, 0.12] });
    // (clumps along its outer two thirds, a wider one at the end, and one each side)
    for (const u of [0.45, 0.74, 1]) { const p = at(u); clumps.push({ c: [p[0], p[1] + 1.4, p[2]], wide: wide * (0.8 + r() * 0.35) }); }
    for (const s of [-1, 1]) { const p = at(0.78), q = a + bend * 0.6 + s * Math.PI / 2, d = wide * 1.15; clumps.push({ c: [p[0] + Math.cos(q) * d, p[1] - 0.6 + r() * 2, p[2] + Math.sin(q) * d], wide: wide * (0.62 + r() * 0.25) }); }
  }
  for (const [y, w] of [[82, 6.4], [87, 4.4]] as const) clumps.push({ c: [(r() - 0.5) * 2, y, (r() - 0.5) * 2], wide: w });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 5 + (i % 3) * 3.5; clumps.push({ c: [Math.cos(a) * d, 62 + i * 2, Math.sin(a) * d], wide: 5.4 }); }
  return { boughs, clumps };
}
/** the ridges its roots make: which way each runs, how far and how high it leaves the trunk. (None where the road comes in) */
const ROOTS = [[2.25, 15, 3.1], [2.8, 12, 2.7], [3.35, 16, 3.2], [3.9, 12.5, 2.6], [4.5, 15.5, 3], [5.15, 13, 2.8], [5.8, 14, 2.5]] as const;

const stones = [M.stone, M.stoneA, M.stoneB, M.stoneC] as const;
const WATER = hex("#5d95a3") as RGB, WATER_B = hex("#79b0ba") as RGB;

export function ashTree(): Part[] {
  const wood = GROW.leaves(), leaf = GROW.leaves(), cells = new Tris(), r = rng(9118), spray = rng(9124), t = wood.t, [barkA, barkB] = GROW.bark, moss = hex("#66793f"), mossB = hex("#7b8a50");
  const hide = (i: number): RGB => ((i * 5) % 7 < 4 ? barkA : barkB);
  // the trunk: ridged, mossy at its foot. (Its cells are the same tube)
  const ys = GIRTH.map(([y]) => y), trunk = ys.map((y): V3 => [0, y, 0]), RIB = 18;
  for (let i = 0; i + 1 < ys.length; i++) for (let k = 0; k < RIB; k++) {
    const P = (j: number, m: number): V3 => { const a = (m / RIB) * Math.PI * 2 + ys[j]! * 0.012; return on(a, GIRTH[j]![1] * (m % 2 ? 1.05 : 0.94), ys[j]!); };
    t.quad(P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k), i < (k % 4 ? 1 : 2) && (k * 7) % 5 < 3 ? (k % 5 ? mossB : moss) : hide(i * RIB + k));
  }
  const solid = new Tris(); GROW.stem(solid, trunk.slice(0, 11), GIRTH.slice(0, 11).map(([, w]) => w), 14, hide);
  // the roots
  for (const [a, len, high] of ROOTS) {
    const c = Math.cos(a), s = Math.sin(a), at = (d: number, side: number, y: number): V3 => [c * d - s * side, y, s * d + c * side], rows = [[4, high + 1.4, 1.5], [6.4, high * 0.72, 1.25], [len * 0.68, high * 0.36, 0.95], [len, -0.3, 0.4]] as const;
    for (const o of [t, solid]) for (let i = 0; i < 3; i++) {
      const [d0, h0, w0] = rows[i]!, [d1, h1, w1] = rows[i + 1]!, k = o === t ? (n: number): RGB => (n % 3 === 0 ? moss : hide(i * 3 + n)) : () => barkA;
      o.quad(at(d0, 0, h0), at(d1, 0, h1), at(d1, w1, -0.4), at(d0, w0, -0.4), k(i)); o.quad(at(d1, 0, h1), at(d0, 0, h0), at(d0, -w0, -0.4), at(d1, -w1, -0.4), k(i + 1));
      if (o === solid) { o.quad(at(d0, w0, -0.4), at(d1, w1, -0.4), at(d1, -w1, -0.4), at(d0, -w0, -0.4), barkA); if (i === 0) o.tri(at(d0, 0, h0), at(d0, w0, -0.4), at(d0, -w0, -0.4), barkA); }
    }
  }
  // the crown
  const { boughs, clumps } = crown();
  for (const b of boughs) {
    for (let i = 0; i < 3; i++) { // (they run level, so each is a tube set across its own way)
      const sides = 6, p = b.pts[i]!, q = b.pts[i + 1]!, d = [q[0] - p[0], q[2] - p[2]], l = Math.hypot(d[0]!, d[1]!), s: V3 = [-d[1]! / l, 0, d[0]! / l], P = (e: V3, w: number, k: number): V3 => { const g = (k / sides) * Math.PI * 2; return [e[0] + s[0] * Math.cos(g) * w, e[1] + Math.sin(g) * w, e[2] + s[2] * Math.cos(g) * w]; };
      for (let k = 0; k < sides; k++) t.quad(P(p, b.r[i]!, k), P(p, b.r[i]!, k + 1), P(q, b.r[i + 1]!, k + 1), P(q, b.r[i + 1]!, k), k === 1 && i < 2 ? moss : hide(i + k));
    }
  }
  for (const { c, wide } of clumps) {
    const m = [c[0], c[1], c[2], wide * 0.62, wide * 0.5, ...Array.from({ length: 12 }, () => wide * (0.82 + r() * 0.36))].map((v) => v * 100), k = GROW.clump(leaf, r, m, GROW.leaf, 1);
    GROW.sprays(leaf, spray, k.c, k.wide, k.flat, 26, GROW.leaf, 4.2);
  }
  // the boughs you can walk out along are solid as far as they are thick, and so are the broken ones on the way up
  const limb = (p: V3, q: V3, w: number) => { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), n: V3 = [d[0]! / l, d[1]! / l, d[2]! / l], f = Math.hypot(n[0], n[2]), side: V3 = [-n[2] / f, 0, n[0] / f], up: V3 = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]]; solid.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], side, up, n, [w * 0.78, w * 0.84, l / 2 + 0.2], barkA); };
  for (const b of boughs) if (b.pts[0]![1] < 60) for (let i = 0; i < 2; i++) limb(b.pts[i]!, b.pts[i + 1]!, (b.r[i]! + b.r[i + 1]!) / 2);
  for (const [y, a, out] of STUBS) {
    const p = on(a, girth(y) - 0.8, y - 0.25), q = on(a, out, y), sides = 7, s: V3 = [-Math.sin(a), 0, Math.cos(a)], P = (e: V3, w: number, k: number, jag = 0): V3 => { const g = (k / sides) * Math.PI * 2, o = jag * ((k * 5) % 3 - 1); return [e[0] + s[0] * Math.cos(g) * w + Math.cos(a) * o, e[1] + Math.sin(g) * w, e[2] + s[2] * Math.cos(g) * w + Math.sin(a) * o]; };
    for (let k = 0; k < sides; k++) { t.quad(P(p, 0.86, k), P(p, 0.86, k + 1), P(q, STUB_R, k + 1, 0.18), P(q, STUB_R, k, 0.18), k === 1 || k === 2 ? (k % 2 ? moss : mossB) : hide(k)); t.tri(on(a, out + 0.05, y), P(q, STUB_R, k, 0.18), P(q, STUB_R, k + 1, 0.18), M.plankB); }
    limb(p, q, 0.74);
  }
  // lamps: on a post where the road comes in, and hung under each broken bough, so you find them in the dark
  const lights: NonNullable<NonNullable<Part["fit"]>["lights"]> = [];
  const lamp = (a: number, R: number, y: number) => {
    const p = on(a, R, y), h = y + 2.2; t.box(p[0] - 0.06, y - 0.3, p[2] - 0.06, p[0] + 0.06, h, p[2] + 0.06, M.oakC);
    t.box(p[0] - 0.13, h, p[2] - 0.13, p[0] + 0.13, h + 0.05, p[2] + 0.13, M.iron); t.box(p[0] - 0.1, h + 0.05, p[2] - 0.1, p[0] + 0.1, h + 0.32, p[2] + 0.1, LAMP_NIGHT); t.box(p[0] - 0.14, h + 0.32, p[2] - 0.14, p[0] + 0.14, h + 0.38, p[2] + 0.14, M.iron);
    lights.push({ p: [p[0], h + 0.18, p[2]], box: [p[0] - 8, y - 3, p[2] - 8, p[0] + 8, h + 3, p[2] + 8], k: 4.2, night: true });
  };
  lamp(START - 0.35, 7.6, 0);
  for (const [y, a, out] of STUBS) {
    const p = on(a, out - 0.45, y - 1.25); rod(t, [p[0], p[1] + 0.3, p[2]], [p[0], y - 0.3, p[2]], 0.03, M.iron);
    t.box(p[0] - 0.12, p[1] - 0.05, p[2] - 0.12, p[0] + 0.12, p[1], p[2] + 0.12, M.iron); t.box(p[0] - 0.1, p[1], p[2] - 0.1, p[0] + 0.1, p[1] + 0.27, p[2] + 0.1, LAMP_NIGHT); t.box(p[0] - 0.13, p[1] + 0.27, p[2] - 0.13, p[0] + 0.13, p[1] + 0.33, p[2] + 0.13, M.iron);
    lights.push({ p: [p[0], p[1] + 0.14, p[2]], box: [p[0] - 8, p[1] - 4, p[2] - 8, p[0] + 8, p[1] + 5, p[2] + 8], k: 4.2, night: true });
  }
  // the well: a ring of rough stones round water that is never low, and the flat stone where gifts are laid
  const w = on(WELL_A, WELL_R), s = on(WELL_A + 0.24, WELL_R - 0.4);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), h = 0.34 + r() * 0.14, k = stones[i % 4]!;
    for (const o of [t, cells]) o.obox([w[0] + c * 1.45, h - 0.2, w[2] + q * 1.45], [-q, 0, c], [0, 1, 0], [c, 0, q], [0.36, h, 0.26], k);
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2; t.tri([w[0], 0.36, w[2]], [w[0] + Math.cos(b) * 1.3, 0.36, w[2] + Math.sin(b) * 1.3], [w[0] + Math.cos(a) * 1.3, 0.36, w[2] + Math.sin(a) * 1.3], i % 3 ? WATER : WATER_B); }
  for (const o of [t, cells]) { o.box(s[0] - 0.75, -0.3, s[2] - 0.5, s[0] + 0.75, 0.42, s[2] + 0.5, M.stoneB); o.box(s[0] - 0.95, 0.42, s[2] - 0.68, s[0] + 0.95, 0.6, s[2] + 0.68, M.stoneA, M.stoneC); }
  // (drawn as one thing; walked on and into as the plain shapes)
  return [
    { tris: solid.a, solid: true, cellsOnly: true }, { tris: cells.a, solid: false, cellsOnly: true },
    { tris: [...t.a, ...leaf.t.a], solid: true, shellOnly: true, fit: { lights } },
  ];
}

/** the Ash from afar (afar.ts), where its voxels are not loaded: the trunk and the boughs' clumps, in its own colours so it turns with the year */
export function ashFar(tri: (a: V3, b: V3, c: V3, col: RGB) => void) {
  const at = GIRTH.filter((_, i) => i % 3 === 0 || i === 1), [barkA, barkB] = GROW.bark, L = GROW.leaf;
  for (let i = 0; i + 1 < at.length; i++) for (let k = 0; k < 7; k++) { const P = (j: number, m: number) => on((m / 7) * Math.PI * 2, at[j]![1], at[j]![0]), a = P(i, k), b = P(i, k + 1), c = P(i + 1, k + 1), d = P(i + 1, k), col = k % 3 ? barkA : barkB; tri(a, c, b, col); tri(a, d, c, col); }
  const { boughs, clumps } = crown();
  for (const b of boughs) { const p = b.pts[0]!, q = b.pts[2]!, w = b.r[1]!; tri([p[0], p[1] - w, p[2]], q, [p[0], p[1] + w, p[2]], barkB); tri([p[0], p[1] - w, p[2]], [p[0], p[1] + w, p[2]], q, barkB); }
  clumps.forEach(({ c, wide }, i) => {
    const R = wide * 1.12, top: V3 = [c[0], c[1] + wide * 0.66, c[2]], low: V3 = [c[0], c[1] - wide * 0.5, c[2]], P = (k: number): V3 => { const a = (k / 5) * Math.PI * 2 + i; return [c[0] + Math.cos(a) * R, c[1], c[2] + Math.sin(a) * R]; };
    for (let k = 0; k < 5; k++) { tri(top, P(k + 1), P(k), L[(i + k) % 3 ? 3 : 2]!); tri(low, P(k), P(k + 1), L[k % 2]!); }
  });
}

// the way there, off the road west of Lakeby and round the foot of the hills
PATHS.add([[-420, 14], [-436, -4], [-468, -36], [-492, -84], [-528, -156], [-564, -228], [-588, -282], [-612, -354], [-624, -414], [-634, -470], [-637, -528], [-658, -585], [-671, -636], [-674, -664], [FOOT[0], FOOT[1] + 1.2]], 1.4);
PATHS.add([[-671, -648], [WELL[0] - 0.5, WELL[1] + 2.4]], 0.9);
/** the seat by the well */
const SEAT = { at: place(WELL_A - 0.22, WELL_R + 0.6), yaw: Math.PI / 2 - (WELL_A - 0.22), up: 0 };

export const FLATS = new Flats(60);
const GREEN: Rect = rect(ASH.x, ASH.z, 17, 17), litter = [hex("#6f6a3c"), hex("#7a6b45"), hex("#5f7a35")] as const;
export const ASH_SITE: Site = {
  id: "ash", bounds: rect(ASH.x, ASH.z, 34, 34), streets: { x0: 1, z0: 1, x1: 0, z1: 0 }, flats: FLATS, wild: true, noFire: "Not under the Ash: the land spirits would never forgive it",
  level(h) { FLATS.add(GREEN, h(ASH.x, ASH.z), 0.6); },
  color(x, z, wide) {
    const c = roadColor(x, z, wide); if (c) return c;
    const d = Math.hypot(x - ASH.x, z - ASH.z), k = Math.sin(x * 1.7 + z * 0.6) * Math.cos(z * 1.3 - x * 0.4);
    return d < 9.5 + k * 1.6 ? litter[k > 0.35 ? 1 : k < -0.4 ? 2 : 0]! : null;
  },
  keeps: (x, z, m) => { const d = Math.hypot(x - ASH.x, z - ASH.z); return d < 9 + m || (m >= 2 && d < 30); },
  kinds(h) {
    const K = new KindList(), y = h(ASH.x, ASH.z);
    K.add("the-ash", ashTree, [{ x: ASH.x, y, z: ASH.z, yaw: 0, scale: 1 }]);
    K.add("bench", () => bench(), [SEAT].map((b) => ({ x: b.at[0], y: y + b.up, z: b.at[1], yaw: b.yaw, scale: 1 })));
    return K.list as Kind[];
  },
};
