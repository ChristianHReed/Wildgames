/**
 * The realm's wild animals, as models: red deer (stag and hind), boar, hare, wolf, bear and lynx, and the ravens that find what is dead (the rest are in fauna.ts). They are made and
 * they move like the farm's (island/chain/beasts.ts): low-poly parts on the same skeleton, two coats each, and a plain
 * version for far off. Own frame: +z ahead, y up, metres, standing on y = 0.
 */
import { DESIGNS, greatWolf } from "./greatwolf";
import { addBeast, done, eyes, hull, post, INK, type Build, type Parts, type Row } from "../island/chain/beasts";
import { Low, ball, hx, mix, tube, type RGB, type V3 } from "../farm/lowmesh";
import { newcomers, type Newcomer } from "./fauna";

export type WildKind = "stag" | "hind" | "boar" | "wolf" | "bear" | "lion" | "hare" | "greatwolf" | Newcomer;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k, unit = (v: number) => Math.max(0, Math.min(1, v));

type Coat = { back: RGB; side: RGB; belly: RGB; leg: RGB; face: RGB; muzzle: RGB; ear: RGB };
export type Look = {
  build: Build; coats: Coat[];
  body: Row[]; neck: Row[]; head: Row[];
  /** where the eyes are on the head, how big, the ring round them */
  eye: [number, number, number, number]; rim: RGB;
  /** an ear standing up from its root: length, half width, how far it leans out; round-tipped */
  ear: [number, number, number, boolean];
  /** a tuft of long hair off the tip of each ear (the lynx) */
  tuft?: RGB;
  tail: { at: V3[]; r: number[]; tip: RGB };
  /** a tail as thick as a brush, from hoops along z (in place of `tail`) */
  brush?: Row[];
  /** half widths of the leg: thigh of the fore and the hind, knee, foot */
  leg: [number, number, number, number];
  more?(head: Low, body: Low, c: Coat, lo: boolean): void;
};

export function build(L: Look, c: Coat, lo: boolean): Parts {
  const take = <T>(r: T[]) => (lo ? r.filter((_, i) => i % 2 === 0 || i === r.length - 1) : r), B = L.build;
  // darker down the back, pale underneath
  const shade = (n: number) => (_j: number, i: number) => { const a = Math.min(i, n - i) / (n / 2); return a < 0.24 ? c.back : a > 0.76 ? c.belly : c.side; };
  const nb = lo ? 8 : 14, nn = lo ? 6 : 10, nh = lo ? 6 : 12;
  const body = hull(nb, take(L.body), shade(nb)), neck = hull(nn, L.neck, shade(nn));
  const low = Math.min(...L.body.map(([, y, , u, d]) => y - (d ?? u))), high = Math.max(...L.body.map(([, y, , u]) => y + u));
  body.wash((p) => lerp(0.84, 1.04, unit((p[1] - low) / (high - low))));
  const long = L.head[L.head.length - 1]![0], head = hull(nh, L.head, (j, i) => { const z = L.head[Math.min(j, L.head.length - 1)]![0], a = Math.min(i, nh - i) / (nh / 2); return z > long * 0.52 ? c.muzzle : a > 0.72 ? c.belly : c.face; });
  const last = L.head[L.head.length - 1]!, prev = L.head[L.head.length - 2]!;
  head.add(ball([0, last[1] + prev[3] * 0.35, prev[0] + 0.006], prev[2] * 0.5, prev[3] * 0.42, 0.018, INK, lo ? 5 : 7, lo ? 2 : 4));
  L.more?.(head, body, c, lo);
  const [el, ew, out, round] = L.ear;
  const ear = tube([[0, -0.01, 0], [out * 0.4, el * 0.4, 0], [out * 0.8, el * 0.78, -0.004], [out, el, -0.008]], [ew * 0.8, ew, ew * (round ? 0.85 : 0.55), round ? ew * 0.3 : 0.003], c.ear, lo ? 4 : 6, 0.4);
  if (!lo) ear.colour((_p, n) => (n[2] > 0.45 ? mix(c.ear, hx("#c99a86"), 0.55) : null));
  if (L.tuft) ear.add(tube([[out * 0.96, el * 0.93, -0.008], [out * 1.12, el + 0.034, -0.011], [out * 1.2, el + 0.062, -0.016]], [0.0085, 0.0055, 0.001], L.tuft, 4));
  const T = L.tail, tail = L.brush ? hull(lo ? 5 : 7, L.brush, (j) => (j < 2 ? T.tip : c.side)) : tube(T.at, T.r, (j) => (j >= T.at.length - 2 ? T.tip : c.back), lo ? 5 : 7);
  const sides = lo ? 4 : 7, U = B.upper, D = B.lower, [tf, th, kn, ft] = L.leg;
  const thigh = (w: number, deep: number) => done(post(sides, [[w * 0.9, w * 0.7, w * 0.8 * deep], [0, w, w * 1.2 * deep], [-U * 0.5, w * 0.78, w * 0.9 * deep], [-U - 0.012, kn * 1.05, kn * 1.1]], c.side).wash((p) => lerp(0.88, 1, unit(1 + p[1] / U))));
  const shin = done(post(sides, [[0.012, kn * 0.9, kn * 0.95], [-0.02, kn, kn * 1.05], [-D * 0.5, kn * 0.78, kn * 0.85], [-D + 0.06, ft * 0.85, ft * 0.9, 0.004], [-D + 0.045, ft, ft * 1.15, ft * 0.2], [-D, ft * 1.05, ft * 1.3, ft * 0.35]].filter((_, i) => !lo || i !== 3) as [number, number, number, number?][], (j) => (j >= (lo ? 3 : 4) ? mix(c.leg, INK, 0.5) : c.leg)));
  const [ex, ey, ez, er] = L.eye;
  return { body: done(body), shorn: null, neck: done(neck), neckShorn: null, head: done(head), eyes: done(eyes(ex, ey, ez, er, lo, L.rim)), eye: [ey, ez], earR: done(ear), earL: done(ear.mirrored()), tail: done(tail), wingL: null, wingR: null, fore: [thigh(tf, 1), shin], hind: [thigh(th, 1.25), shin], foot: null };
}

// ── deer ──
const DEER: Coat[] = [
  { back: hx("#7a4b2c"), side: hx("#a5683c"), belly: hx("#e2cba6"), leg: hx("#8a5835"), face: hx("#96603a"), muzzle: hx("#6b4a36"), ear: hx("#8a5835") },
  { back: hx("#6b4630"), side: hx("#8f6240"), belly: hx("#d8c29e"), leg: hx("#76503a"), face: hx("#85593c"), muzzle: hx("#5c4334"), ear: hx("#76503a") },
];
const RUMP = hx("#f0e4c8"), ANTLER = hx("#cdb48a");
const deer = (stag: boolean): Look => {
  const s = stag ? 1.12 : 1, S = (r: Row[]) => r.map((q) => q.map((v) => v! * s) as unknown as Row);
  return {
    build: { legX: 0.13 * s, foreZ: 0.33 * s, hindZ: -0.36 * s, hip: 0.74 * s, upper: 0.35 * s, lower: 0.42 * s, neck: [0, 1.0 * s, 0.37 * s], neckL: 0.5 * s, neckUp: 1.02, headL: 0.4 * s, ear: [0.07 * s, 0.09 * s, -0.03 * s], tail: [0, 1.02 * s, -0.53 * s], drop: 0.5 * s, stride: 0.5, reach: 0.24, lift: 0.14 },
    coats: DEER,
    body: S([[-0.57, 0.95, 0.04, 0.05], [-0.54, 0.94, 0.13, 0.13, 0.14], [-0.44, 0.92, 0.19, 0.17, 0.22], [-0.28, 0.9, 0.2, 0.17, 0.24], [-0.08, 0.89, 0.2, 0.16, 0.22], [0.12, 0.89, 0.205, 0.17, 0.25], [0.3, 0.91, 0.19, 0.18, 0.27], [0.42, 0.95, 0.14, 0.16, 0.2], [0.49, 0.97, 0.05, 0.08]]),
    neck: S([[-0.12, -0.01, 0.07, 0.09], [-0.04, 0, 0.12, stag ? 0.17 : 0.15], [0.16, 0, stag ? 0.105 : 0.085, stag ? 0.15 : 0.115], [0.34, 0, 0.075, 0.09], [0.48, 0, 0.066, 0.074], [0.54, 0, 0.04, 0.045]]),
    head: S([[-0.09, 0, 0.03, 0.035], [-0.065, 0.006, 0.075, 0.075], [0, 0.014, 0.1, 0.095], [0.07, 0.004, 0.092, 0.085], [0.14, -0.018, 0.068, 0.064], [0.21, -0.034, 0.053, 0.049], [0.265, -0.04, 0.047, 0.041], [0.29, -0.042, 0.02, 0.018]]),
    eye: [0.09 * s, 0.022 * s, 0.045 * s, 0.026 * s], rim: hx("#e0c69c"), ear: [0.2 * s, 0.052 * s, 0.12 * s, false],
    tail: { at: [[0, 0.02, 0.02], [0, 0, -0.06], [0, -0.06, -0.11], [0, -0.13, -0.12]], r: [0.03, 0.045, 0.036, 0.004], tip: RUMP }, leg: [0.07 * s, 0.1 * s, 0.034 * s, 0.034 * s],
    more(head, body, _c, lo) {
      if (!lo) body.add(ball([0, 0.95 * s, -0.53 * s], 0.12 * s, 0.13 * s, 0.055 * s, RUMP, 9, 5));
      if (!stag) return;
      // antlers: a long beam sweeping back, out and up, with tines ahead of it
      const beam: V3[] = [[0.045, 0.09, -0.02], [0.1, 0.24, -0.08], [0.21, 0.4, -0.13], [0.27, 0.58, -0.1], [0.25, 0.74, -0.02]], a = tube(beam, [0.026, 0.021, 0.018, 0.014, 0.003], ANTLER, lo ? 4 : 6);
      for (const [p, q] of [[beam[0]!, [0.08, 0.17, 0.15]], [beam[1]!, [0.16, 0.34, 0.1]], [beam[2]!, [0.28, 0.55, 0.06]], [beam[3]!, [0.38, 0.72, -0.12]]] as [V3, V3][]) a.add(tube([p, [(p[0] + q[0]) / 2 + 0.01, (p[1] + q[1]) / 2 - 0.02, (p[2] + q[2]) / 2 + 0.01], q], [0.017, 0.014, 0.002], ANTLER, 4));
      head.add(a, a.mirrored());
    },
  };
};

// ── boar ──
const BRISTLE = hx("#2e2723"), TUSK = hx("#efe6d0");
const BOAR: Look = {
  build: { legX: 0.13, foreZ: 0.24, hindZ: -0.3, hip: 0.4, upper: 0.18, lower: 0.235, neck: [0, 0.58, 0.36], neckL: 0.16, neckUp: 0.12, headL: 0.42, ear: [0.08, 0.11, -0.02], tail: [0, 0.66, -0.5], drop: 0.27, stride: 0.3, reach: 0.22, lift: 0.08 },
  coats: [{ back: hx("#3f332c"), side: hx("#5f4c3f"), belly: hx("#74604f"), leg: hx("#3b302a"), face: hx("#574539"), muzzle: hx("#7a6456"), ear: hx("#443730") }, { back: hx("#4a3a2e"), side: hx("#735a45"), belly: hx("#8a7058"), leg: hx("#46382e"), face: hx("#664f3e"), muzzle: hx("#856c5a"), ear: hx("#4f3f34") }],
  body: [[-0.52, 0.56, 0.05, 0.05], [-0.48, 0.56, 0.15, 0.14, 0.16], [-0.34, 0.55, 0.215, 0.18, 0.22], [-0.12, 0.55, 0.24, 0.21, 0.24], [0.1, 0.57, 0.25, 0.26, 0.26], [0.28, 0.59, 0.23, 0.25, 0.25], [0.4, 0.59, 0.17, 0.18, 0.2], [0.46, 0.59, 0.07, 0.08]],
  neck: [[-0.12, 0, 0.12, 0.13], [-0.02, 0, 0.18, 0.19], [0.08, -0.004, 0.165, 0.175], [0.17, -0.01, 0.1, 0.12]],
  head: [[-0.1, 0.01, 0.06, 0.06], [-0.05, 0.012, 0.13, 0.13], [0.05, 0, 0.13, 0.125], [0.15, -0.03, 0.1, 0.095], [0.25, -0.055, 0.072, 0.066], [0.34, -0.065, 0.06, 0.055], [0.37, -0.066, 0.058, 0.055], [0.378, -0.066, 0.03, 0.03]],
  eye: [0.112, 0.035, 0.09, 0.02], rim: hx("#8a7058"), ear: [0.13, 0.05, 0.05, false], tail: { at: [[0, 0, 0.02], [0, -0.04, -0.05], [0, -0.14, -0.07], [0, -0.2, -0.05]], r: [0.02, 0.016, 0.012, 0.018], tip: BRISTLE }, leg: [0.085, 0.11, 0.04, 0.04],
  more(head, body, _c, lo) {
    const mane = tube([[0, 0.74, -0.2], [0, 0.82, 0.02], [0, 0.86, 0.2], [0, 0.76, 0.4]], [0.01, 0.045, 0.05, 0.015], BRISTLE, lo ? 4 : 6); body.add(mane);
    const t = tube([[0.052, -0.09, 0.27], [0.092, -0.07, 0.29], [0.1, -0.015, 0.285]], [0.014, 0.012, 0.002], TUSK, 4); head.add(t, t.mirrored());
  },
};

// ── wolf ──
const WOLF: Look = {
  build: { legX: 0.1, foreZ: 0.27, hindZ: -0.3, hip: 0.56, upper: 0.265, lower: 0.315, neck: [0, 0.71, 0.3], neckL: 0.27, neckUp: 0.55, headL: 0.36, ear: [0.062, 0.085, -0.02], tail: [0, 0.7, -0.43], drop: 0.38, stride: 0.42, reach: 0.24, lift: 0.1 },
  coats: [{ back: hx("#4d4f55"), side: hx("#83858a"), belly: hx("#d5d2c8"), leg: hx("#a9a59b"), face: hx("#74767c"), muzzle: hx("#cfcbc0"), ear: hx("#56585e") }, { back: hx("#4a4038"), side: hx("#8b7a66"), belly: hx("#d8ccb4"), leg: hx("#a99a80"), face: hx("#7b6b5a"), muzzle: hx("#d3c7b0"), ear: hx("#574a3f") }],
  body: [[-0.46, 0.67, 0.04, 0.04], [-0.43, 0.67, 0.1, 0.1, 0.11], [-0.32, 0.66, 0.135, 0.12, 0.15], [-0.14, 0.655, 0.135, 0.12, 0.13], [0.04, 0.65, 0.155, 0.135, 0.17], [0.2, 0.66, 0.175, 0.16, 0.21], [0.32, 0.68, 0.145, 0.15, 0.17], [0.39, 0.7, 0.05, 0.07]],
  neck: [[-0.1, 0, 0.08, 0.09], [-0.03, 0, 0.145, 0.155], [0.09, 0, 0.142, 0.15], [0.2, 0, 0.11, 0.115], [0.28, 0, 0.06, 0.065]],
  head: [[-0.09, 0, 0.04, 0.04], [-0.06, 0.004, 0.095, 0.085], [0, 0.01, 0.112, 0.098], [0.065, 0, 0.09, 0.08], [0.115, -0.022, 0.058, 0.052], [0.18, -0.032, 0.047, 0.04], [0.235, -0.036, 0.038, 0.032], [0.25, -0.037, 0.018, 0.016]],
  eye: [0.083, 0.02, 0.063, 0.02], rim: hx("#e2b84a"), ear: [0.13, 0.05, 0.02, false], tail: { at: [[0, 0.01, 0.03], [0, -0.03, -0.08], [0, -0.14, -0.2], [0, -0.28, -0.27], [0, -0.38, -0.29]], r: [0.03, 0.055, 0.075, 0.06, 0.005], tip: hx("#3a3a3e") }, leg: [0.066, 0.085, 0.036, 0.042],
};

// ── bear ──
const BEAR: Look = {
  build: { legX: 0.2, foreZ: 0.4, hindZ: -0.46, hip: 0.56, upper: 0.27, lower: 0.32, neck: [0, 0.86, 0.5], neckL: 0.24, neckUp: 0.15, headL: 0.42, ear: [0.125, 0.125, -0.02], tail: [0, 0.86, -0.72], drop: 0.36, stride: 0.5, reach: 0.26, lift: 0.1 },
  coats: [{ back: hx("#4a3223"), side: hx("#6b4a33"), belly: hx("#5a3e2b"), leg: hx("#3f2b1f"), face: hx("#6f4e37"), muzzle: hx("#a98258"), ear: hx("#4a3223") }, { back: hx("#3a2a21"), side: hx("#54402f"), belly: hx("#463527"), leg: hx("#31241c"), face: hx("#5a4432"), muzzle: hx("#96734e"), ear: hx("#3a2a21") }],
  body: [[-0.74, 0.78, 0.08, 0.08], [-0.69, 0.78, 0.24, 0.22, 0.24], [-0.5, 0.77, 0.34, 0.3, 0.34], [-0.2, 0.76, 0.37, 0.31, 0.37], [0.1, 0.78, 0.365, 0.34, 0.37], [0.36, 0.82, 0.34, 0.38, 0.36], [0.54, 0.84, 0.26, 0.28, 0.28], [0.64, 0.85, 0.1, 0.12]],
  neck: [[-0.16, 0, 0.16, 0.17], [-0.04, 0, 0.25, 0.26], [0.12, 0, 0.22, 0.23], [0.25, 0, 0.12, 0.13]],
  head: [[-0.14, 0, 0.07, 0.07], [-0.09, 0.006, 0.165, 0.15], [0, 0.012, 0.185, 0.168], [0.09, -0.006, 0.15, 0.135], [0.155, -0.04, 0.092, 0.082], [0.235, -0.055, 0.08, 0.068], [0.3, -0.058, 0.066, 0.056], [0.32, -0.058, 0.03, 0.028]],
  eye: [0.137, 0.03, 0.095, 0.021], rim: hx("#8a6444"), ear: [0.095, 0.058, 0.03, true], tail: { at: [[0, 0, 0.03], [0, -0.02, -0.04], [0, -0.06, -0.08]], r: [0.05, 0.055, 0.01], tip: hx("#4a3223") }, leg: [0.15, 0.18, 0.085, 0.095],
};

// ── lynx ── (its kind is still "lion" inside, so that saved games and bounties carry on)
const TUFT = hx("#231c17"), SPOT = hx("#6a5039"), RUFF = hx("#f3ecda");
/** a hoop half way between every two, so the spots come out small */
const finer = (rows: Row[]): Row[] => { const five = (q: Row) => [q[0], q[1], q[2], q[3], q[4] ?? q[3]] as unknown as Row; return rows.flatMap((q, i) => (i ? [five(q).map((v, k) => (v! + five(rows[i - 1]!)[k]!) / 2) as unknown as Row, five(q)] : [five(q)])); };
const LYNX: Look = {
  build: { legX: 0.105, foreZ: 0.25, hindZ: -0.29, hip: 0.53, upper: 0.255, lower: 0.295, neck: [0, 0.66, 0.29], neckL: 0.19, neckUp: 0.62, headL: 0.24, ear: [0.072, 0.082, -0.02], tail: [0, 0.68, -0.41], drop: 0.36, stride: 0.4, reach: 0.24, lift: 0.09 },
  coats: [{ back: hx("#8f7152"), side: hx("#b59670"), belly: hx("#efe6d2"), leg: hx("#ab8c68"), face: hx("#b09270"), muzzle: hx("#f2ead8"), ear: hx("#4a382a") }, { back: hx("#7a6c5a"), side: hx("#a4947c"), belly: hx("#e8e2d4"), leg: hx("#998870"), face: hx("#9d8d76"), muzzle: hx("#ece5d5"), ear: hx("#3f362c") }],
  // short in the body and high behind
  body: finer([[-0.43, 0.65, 0.04, 0.04], [-0.4, 0.65, 0.11, 0.11], [-0.31, 0.64, 0.152, 0.14, 0.16], [-0.21, 0.62, 0.148, 0.132, 0.155], [-0.11, 0.6, 0.14, 0.12, 0.15], [-0.01, 0.59, 0.14, 0.12, 0.16], [0.09, 0.59, 0.146, 0.126, 0.17], [0.18, 0.6, 0.15, 0.135, 0.18], [0.27, 0.61, 0.14, 0.135, 0.17], [0.34, 0.62, 0.115, 0.118, 0.14], [0.39, 0.63, 0.05, 0.06]]),
  neck: [[-0.1, 0, 0.075, 0.08], [-0.03, 0, 0.115, 0.12], [0.08, 0, 0.1, 0.105], [0.16, 0, 0.09, 0.092], [0.2, 0, 0.05, 0.05]],
  head: [[-0.09, 0, 0.04, 0.04], [-0.062, 0.006, 0.1, 0.087], [0, 0.012, 0.12, 0.102], [0.055, 0, 0.107, 0.09], [0.088, -0.022, 0.07, 0.058], [0.112, -0.028, 0.054, 0.043], [0.126, -0.028, 0.026, 0.022]],
  eye: [0.092, 0.022, 0.053, 0.023], rim: hx("#d9b44a"), ear: [0.092, 0.048, 0.028, false], tuft: TUFT,
  tail: { at: [[0, 0, 0.03], [0, -0.025, -0.06], [0, -0.065, -0.11], [0, -0.1, -0.128]], r: [0.038, 0.047, 0.045, 0.012], tip: TUFT }, leg: [0.074, 0.104, 0.044, 0.064],
  more(head, body, c, lo) {
    // a spotted coat (the same spots every time), thinning out to the belly and none along the spine
    body.colour((p) => { const r = Math.sin(p[0] * 127.1 + p[1] * 311.7 + p[2] * 74.7) * 43758.5453; return p[1] > 0.5 && p[1] < 0.73 && r - Math.floor(r) < (p[1] < 0.6 ? 0.1 : 0.19) ? SPOT : null; });
    // the ruff: two points of pale fur hanging off each cheek, the lower one dark at the tip
    const a = tube([[0.08, 0.002, 0.012], [0.14, -0.038, 0], [0.182, -0.092, -0.016]], [0.046, 0.033, 0.002], RUFF, lo ? 4 : 5, 0.45), b = tube([[0.068, -0.036, 0.002], [0.106, -0.086, -0.006], [0.118, -0.14, -0.018]], [0.036, 0.025, 0.002], lo ? RUFF : c.belly, lo ? 4 : 5, 0.45);
    head.add(a, a.mirrored(), b, b.mirrored());
    if (!lo) { const t = tube([[0.166, -0.074, -0.011], [0.192, -0.11, -0.02]], [0.011, 0.001], TUFT, 4); head.add(t, t.mirrored()); }
  },
};

// ── hare ── (long hind legs, a round rump, ears as long as its head)
const HARE: Look = {
  build: { legX: 0.05, foreZ: 0.115, hindZ: -0.11, hip: 0.135, upper: 0.065, lower: 0.085, neck: [0, 0.215, 0.135], neckL: 0.075, neckUp: 0.8, headL: 0.13, ear: [0.02, 0.042, -0.028], tail: [0, 0.225, -0.2], drop: 0.06, stride: 0.2, reach: 0.32, lift: 0.07, gallop: [1.2, 3.2] },
  coats: [{ back: hx("#6e5a45"), side: hx("#94795a"), belly: hx("#ece3d2"), leg: hx("#8d7254"), face: hx("#937858"), muzzle: hx("#c4ab8a"), ear: hx("#7a624a") }, { back: hx("#625549"), side: hx("#857564"), belly: hx("#e6dfd2"), leg: hx("#7d6d5c"), face: hx("#85745f"), muzzle: hx("#b8a78f"), ear: hx("#675848") }],
  // (high and round behind, falling away to the shoulders)
  body: [[-0.225, 0.19, 0.025, 0.025], [-0.205, 0.192, 0.075, 0.075, 0.07], [-0.14, 0.198, 0.108, 0.108, 0.1], [-0.05, 0.19, 0.105, 0.098, 0.092], [0.05, 0.18, 0.088, 0.076, 0.082], [0.125, 0.182, 0.072, 0.066, 0.074], [0.17, 0.19, 0.028, 0.034]],
  neck: [[-0.05, 0, 0.045, 0.05], [0, 0, 0.066, 0.068], [0.045, 0, 0.056, 0.058], [0.085, 0, 0.034, 0.036]],
  head: [[-0.05, 0, 0.022, 0.022], [-0.034, 0.005, 0.05, 0.05], [0.004, 0.009, 0.061, 0.058], [0.042, 0, 0.052, 0.05], [0.073, -0.012, 0.035, 0.032], [0.089, -0.015, 0.016, 0.015]],
  eye: [0.054, 0.014, 0.018, 0.015], rim: hx("#e6d3ac"), ear: [0.185, 0.03, 0.03, true], tuft: hx("#2b231d"),
  tail: { at: [[0, -0.01, 0.015], [0, 0.005, -0.025], [0, 0.03, -0.044], [0, 0.06, -0.036]], r: [0.026, 0.042, 0.038, 0.008], tip: hx("#f7f1e4") }, leg: [0.036, 0.066, 0.02, 0.024],
};

// ── ravens ──
const COAL = hx("#1f2026"), SHEEN = hx("#343a4a"), BILL = hx("#2c2a2a");
let raven: { body: Float32Array; wing: Float32Array; left: Float32Array; shut: Float32Array } | null = null;
/** a raven's parts: its body with the fan of its tail, a wing held out (to +x), and both wings folded */
export const ravenParts = () => (raven ??= (() => {
  const body = hull(6, [[-0.34, 0, 0.06, 0.008], [-0.2, 0, 0.035, 0.022], [-0.08, 0, 0.065, 0.06], [0.06, 0.005, 0.068, 0.066], [0.15, 0.02, 0.045, 0.048], [0.21, 0.03, 0.042, 0.043], [0.25, 0.028, 0.02, 0.022]], (j) => (j < 2 ? COAL : SHEEN));
  body.add(tube([[0, 0.03, 0.235], [0, 0.024, 0.28], [0, 0.008, 0.31]], [0.018, 0.013, 0.002], BILL, 4));
  const slab = (x0: number, x1: number, z0: number, z1: number, z2: number, z3: number, k: RGB) => hull(4, [[0, 0, 0.5, 0.008], [1, 0, 0.5, 0.004]], k).move(([x, y, s]) => { const t = x + 0.5; return [x0 + (x1 - x0) * s, y, (z0 + (z1 - z0) * t) * (1 - s) + (z2 + (z3 - z2) * t) * s]; });
  const wing = new Low().add(slab(0.03, 0.27, -0.12, 0.11, -0.13, 0.12, SHEEN), slab(0.26, 0.56, -0.13, 0.12, -0.17, 0.0, COAL)).solid(), side = hull(4, [[-0.27, -0.005, 0.008, 0.012], [-0.05, 0.005, 0.016, 0.05], [0.1, 0.01, 0.01, 0.03]], COAL).shift(0.066, 0.01, 0);
  return { body: done(body), wing: done(wing), left: done(wing.mirrored()), shut: done(new Low().add(side, side.mirrored())) };
})());

const LOOKS: Record<Exclude<WildKind, "greatwolf" | Newcomer>, Look> = { stag: deer(true), hind: deer(false), boar: BOAR, wolf: WOLF, bear: BEAR, lion: LYNX, hare: HARE };
/** make them known to the farm animals' drawing and movement */
export function wildBeasts() { newcomers(); greatWolf("greatwolf", DESIGNS.mane, DESIGNS.thorn, DESIGNS.gaunt); for (const [k, L] of Object.entries(LOOKS)) addBeast(k, L.build, L.coats.length, (c, lo) => build(L, L.coats[c]!, lo)); }
