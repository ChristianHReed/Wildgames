/**
 * The great wolves of Ironwood (ironwood.ts): the brood the giantess of the forest raised, half as big again as any other wolf.
 * Models on the beasts' skeleton (island/chain/beasts.ts), so they stand, run, crouch and lie as the others do (wildlife.ts).
 *
 * They follow the game's look for creatures: crisp flat facets, angular outlines, fur in thick wedges. Every facet has a shade
 * of its own and is lit flat (`crisp`), where the other animals are shaded round. Drawn up in the measures of a common wolf
 * and scaled by `G` at the end. About 1200 triangles near, a third of that far off.
 */
import { addBeast, hull, post, INK, type Build, type Parts, type Row } from "../island/chain/beasts";
import { Low, cross, hx, mix, norm, shade as shadeOf, sub, wedge, type RGB, type V3 } from "../farm/lowmesh";
import { setNormals } from "../farm/soft";

/** how much bigger than a common wolf */
const G = 1.62, /** ... and its head besides */ HEAD = 1.14;
/** what one design has of its own */
export type Design = {
  back: RGB; side: RGB; belly: RGB; leg: RGB; muzzle: RGB; mane: RGB; tip: RGB; eye: RGB;
  /** how thick its mane and its body are, and how long its legs (1: usual) */
  fur: number; bulk: number; tall: number;
  /** thorns of old wood and moss along its back */
  thorns?: boolean;
  /** its ribs show, and old scars */
  gaunt?: boolean;
};
export const DESIGNS = {
  mane: { back: hx("#33363d"), side: hx("#5b5f68"), belly: hx("#a39c90"), leg: hx("#7d7a76"), muzzle: hx("#b9b1a2"), mane: hx("#4c5059"), tip: hx("#a3a6ab"), eye: hx("#f2a91f"), fur: 1, bulk: 1, tall: 1 },
  thorn: { back: hx("#33291f"), side: hx("#5a4836"), belly: hx("#8a7558"), leg: hx("#4c3d2f"), muzzle: hx("#8f7a5e"), mane: hx("#4c3b2a"), tip: hx("#94774d"), eye: hx("#b9e07a"), fur: 0.85, bulk: 1.06, tall: 0.97, thorns: true },
  gaunt: { back: hx("#1c1c22"), side: hx("#34343d"), belly: hx("#5a5659"), leg: hx("#2b2b32"), muzzle: hx("#6d676a"), mane: hx("#2a2a33"), tip: hx("#666676"), eye: hx("#ff6a1e"), fur: 0.72, bulk: 0.86, tall: 1.12, gaunt: true },
} satisfies Record<string, Design>;

/** a mesh lit flat, facet by facet */
function crisp(m: Low): Float32Array {
  const a = m.mesh(), n = new Float32Array((a.length / 7) * 3);
  for (let t = 0; t < a.length / 21; t++) {
    const p = (k: number): V3 => [a[t * 21 + k * 7]!, a[t * 21 + k * 7 + 1]!, a[t * 21 + k * 7 + 2]!], f = norm(cross(sub(p(1), p(0)), sub(p(2), p(0))));
    for (let k = 0; k < 3; k++) n.set(f, t * 9 + k * 3);
  }
  setNormals(a, n); return a;
}
/** the same number for the same place */
const grain = (p: V3) => { const v = Math.sin(p[0] * 91.7 + p[1] * 47.3 + p[2] * 133.1) * 43758.5; return v - Math.floor(v); };
/** each facet a little lighter or darker than the next */
const grained = (m: Low, much = 0.14) => { const t = m.t; for (let i = 0; i < t.length; i += 12) { const k = 1 - much / 2 + much * grain([t[i]! + t[i + 3]!, t[i + 1]! + t[i + 4]!, t[i + 2]! + t[i + 5]!]); for (let c = 9; c < 12; c++) t[i + c] = Math.min(1, t[i + c]! * k); } return m; };

/** wedges round a body or a neck at `z`, laid back along it: `n` of them from the angle `a0` to `a1` (0: the top, turning to +x) on both sides */
function ruff(m: Low, z: number, y: number, rx: number, ry: number, n: number, a0: number, a1: number, len: number, out: number, wide: number, root: RGB, tip: RGB) {
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / Math.max(1, n - 1), l = len * (0.85 + 0.3 * grain([z, a, 1])), s = Math.sin(a), c = Math.cos(a);
    for (const g of a < 0.05 ? [1] : [1, -1]) wedge(m, [g * s * rx * 0.86, y + c * ry * 0.86, z], [g * s * (rx + out), y + c * (ry + out) - l * 0.12, z - l], wide * 1.22, wide * 0.8, root, tip);
  }
}

function parts(D: Design, B: Build, lo: boolean): Parts {
  const b = D.bulk, f = D.fur, n = lo ? 6 : 8, T = D.tall, up = (T - 1) * 0.56, scale = (m: Low) => crisp(grained(m).move((p) => [p[0] * G, p[1] * G, p[2] * G]));
  const take = (r: Row[]) => (lo ? r.filter((_, i) => i % 2 === 0 || i === r.length - 1) : r);
  const shade = (_j: number, i: number) => { const a = Math.min(i, n - 1 - i) / ((n - 1) / 2); return a < 0.3 ? D.back : a > 0.8 ? D.belly : D.side; };
  // deep in the chest, high in the shoulder, tucked up behind the ribs
  const body = hull(n, take(([[-0.47, 0.66, 0.05, 0.05], [-0.42, 0.66, 0.12, 0.11, 0.13], [-0.3, 0.655, 0.15, 0.13, 0.16], [-0.12, 0.655, D.gaunt ? 0.105 : 0.135, 0.12, D.gaunt ? 0.09 : 0.12], [0.03, 0.655, 0.165, 0.15, 0.2], [0.18, 0.67, 0.195, 0.19, 0.25], [0.31, 0.69, 0.165, 0.18, 0.21], [0.4, 0.7, 0.06, 0.08]] as Row[]).map((r) => [r[0], r[1] + up, r[2] * b, r[3] * b, (r[4] ?? r[3]) * b] as Row)), shade);
  const Y = 0.67 + up;
  if (!lo) {
    // the mane over the shoulders, in rows like slates, and a ridge down to the tail
    ruff(body, 0.36, Y + 0.02, 0.16 * b, 0.17 * b, 5, 0, 2.5, 0.24 * f, 0.05 * f, 0.062, D.mane, D.tip);
    ruff(body, 0.22, Y, 0.19 * b, 0.19 * b, 5, 0.3, 2.3, 0.24 * f, 0.045 * f, 0.066, D.mane, D.tip);
    ruff(body, 0.07, Y, 0.17 * b, 0.16 * b, 4, 0, 1.6, 0.2 * f, 0.03 * f, 0.06, D.back, mix(D.side, D.tip, 0.4));
    for (const [z, l] of [[-0.08, 0.17], [-0.2, 0.17], [-0.32, 0.16]] as const) wedge(body, [0, Y + 0.1 * b, z], [0, Y + (0.17 + 0.02 * f) * b, z - l], 0.05, 0.03, D.back, D.side);
    ruff(body, -0.3, Y - 0.02, 0.15 * b, 0.12 * b, 3, 0.9, 1.9, 0.15 * f, 0.02, 0.055, D.side, mix(D.side, D.tip, 0.5));
  } else { ruff(body, 0.34, Y, 0.17 * b, 0.18 * b, 3, 0, 1.9, 0.3 * f, 0.05 * f, 0.1, D.mane, D.tip); }
  if (D.gaunt && !lo) for (const [k, z] of [0.02, -0.05, -0.115].entries()) for (const s of [-1, 1]) { const x = (0.155 - k * 0.018) * b * s; wedge(body, [x, Y + 0.07, z], [x * 0.75, Y - 0.12, z - 0.05], 0.014, 0.02, D.tip, D.belly); }
  if (D.thorns) {
    const wood = hx("#6e6353"), pale = hx("#a3937a"), moss = hx("#5f7a35"), rust = hx("#8c4a2a");
    const l: [number, number, number, number][] = [[0, 0.3, 0.2, 0], [0.07, 0.2, 0.25, 0.35], [-0.07, 0.17, 0.22, -0.35], [0, 0.08, 0.24, 0], [0.05, -0.04, 0.17, 0.3], [-0.05, -0.08, 0.17, -0.3], [0, -0.2, 0.15, 0], [0, -0.33, 0.1, 0]];
    for (const [i, [x, z, len, out]] of (lo ? l.filter((_, i) => i % 3 === 0) : l).entries()) {
      const y = Y + 0.14 * b, e: V3 = [x + out * len, y + len, z - len * 0.55]; wedge(body, [x, y - 0.04, z], e, 0.034, 0.034, wood, i % 3 ? pale : rust);
      if (!lo) { wedge(body, [x + out * len * 0.45, y + len * 0.4, z - len * 0.2], [x + out * len * 0.5 + (i % 2 ? 0.07 : -0.07), y + len * 0.75, z - len * 0.05], 0.016, 0.016, wood, pale); if (i % 2) wedge(body, [x, y - 0.005, z + 0.03], [x + 0.05, y + 0.02, z - 0.1], 0.05, 0.022, moss, mix(moss, D.tip, 0.3)); }
    }
  }
  // the neck, thick with fur, carried low
  const nw = 0.92 + 0.08 * f, neck = hull(n, take(([[-0.1, 0, 0.09, 0.1], [-0.02, 0, 0.15, 0.17], [0.1, 0, 0.14, 0.16], [0.21, 0, 0.105, 0.12], [0.28, 0, 0.06, 0.07]] as Row[]).map((r) => [r[0], r[1], r[2] * nw, r[3] * nw] as Row)), (_j, i) => { const a = Math.min(i, n - 1 - i) / ((n - 1) / 2); return a > 0.8 ? D.belly : D.mane; });
  if (!lo) {
    ruff(neck, 0.24, 0, 0.115 * nw, 0.125 * nw, 6, 0, 2.95, 0.2 * f, 0.075 * f, 0.055, D.mane, D.tip);
    ruff(neck, 0.13, 0, 0.14 * nw, 0.155 * nw, 6, 0.25, 2.8, 0.22 * f, 0.075 * f, 0.062, D.mane, D.tip);
  } else ruff(neck, 0.22, 0, 0.12, 0.13, 4, 0, 2.9, 0.26 * f, 0.08 * f, 0.085, D.mane, D.tip);

  // the head: a flat broad skull, a square muzzle, heavy brows, the jaw a little open
  const head = new Low(), slab = (rows: [number, number, number, number, number, number][], k: (j: number, side: number) => RGB) => { // [z, half width on top, half width below, bottom, top]
    const R = rows.map(([z, wt, wb, y0, y1, ym]): V3[] => [[-wt * 0.55, y1, z], [wt * 0.55, y1, z], [wt, ym, z], [wb, y0, z], [-wb, y0, z], [-wt, ym, z]]);
    for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < 6; i++) { const q = (i + 1) % 6; head.quad(R[j]![i]!, R[j + 1]![i]!, R[j + 1]![q]!, R[j]![q]!, k(j, i)); }
    for (const [r, end] of [[R[0]!, 0], [R[R.length - 1]!, 1]] as const) for (let i = 1; i < 5; i++) end ? head.tri(r[0]!, r[i + 1]!, r[i]!, k(rows.length - 2, 0)) : head.tri(r[0]!, r[i]!, r[i + 1]!, k(0, 0));
  };
  const face = mix(D.side, D.back, 0.35), long = D.gaunt ? 1.12 : 1;
  slab([[-0.1, 0.07, 0.06, -0.055, 0.06, 0.01], [-0.03, 0.118, 0.085, -0.07, 0.098, 0.02], [0.055, 0.112, 0.08, -0.06, 0.092, 0.018], [0.105, 0.072, 0.062, -0.045, 0.05, 0.002], [0.19 * long, 0.052, 0.05, -0.05, 0.022, -0.012], [0.265 * long, 0.045, 0.04, -0.05, 0.008, -0.018]], (j, i) => (i === 0 ? (j > 2 ? face : D.back) : i === 3 ? D.muzzle : i === 2 || i === 4 ? (j > 1 ? D.muzzle : mix(D.side, D.muzzle, 0.4)) : j > 2 ? mix(face, D.muzzle, 0.45) : face));
  slab([[-0.02, 0.055, 0.045, -0.105, -0.058, -0.08], [0.1, 0.05, 0.036, -0.105, -0.07, -0.085], [0.235 * long, 0.034, 0.024, -0.1, -0.078, -0.088]], (_j, i) => (i === 0 ? hx("#5c2f2f") : D.muzzle));
  const nose = new Low(); { const z = 0.262 * long, w = 0.03; nose.quad([-w, 0.014, z - 0.02], [w, 0.014, z - 0.02], [w * 0.8, -0.006, z + 0.024], [-w * 0.8, -0.006, z + 0.024], hx("#2b2628")); nose.quad([-w * 0.8, -0.006, z + 0.024], [w * 0.8, -0.006, z + 0.024], [w * 0.5, -0.03, z + 0.006], [-w * 0.5, -0.03, z + 0.006], INK); for (const s of [1, -1]) nose[s > 0 ? "tri" : "tri"](...(s > 0 ? [[w, 0.014, z - 0.02], [w * 0.5, -0.03, z + 0.006], [w * 0.8, -0.006, z + 0.024]] : [[-w, 0.014, z - 0.02], [-w * 0.8, -0.006, z + 0.024], [-w * 0.5, -0.03, z + 0.006]]) as [V3, V3, V3], INK); }
  head.add(nose);
  const tooth = hx("#efe6cf");
  for (const s of [1, -1]) {
    // (fangs, brows, and the fur of the cheeks)
    wedge(head, [s * 0.036, -0.044, 0.24 * long], [s * 0.037, -0.098, 0.236 * long], 0.0085, 0.0085, tooth, tooth);
    if (!lo) { wedge(head, [s * 0.026, -0.08, 0.222 * long], [s * 0.029, -0.042, 0.226 * long], 0.007, 0.007, tooth, tooth); wedge(head, [s * 0.046, -0.044, 0.16], [s * 0.047, -0.07, 0.158], 0.012, 0.007, tooth, tooth); }
    wedge(head, [s * 0.036, 0.062, 0.118], [s * 0.118, 0.094, 0.01], 0.018, 0.022, D.back, D.back);
    if (!lo) { wedge(head, [s * 0.09, 0.0, 0.03], [s * 0.185, -0.03, -0.12], 0.04, 0.03, face, D.tip); wedge(head, [s * 0.08, -0.05, 0.03], [s * 0.15, -0.125, -0.09], 0.04, 0.03, mix(face, D.muzzle, 0.4), D.muzzle); wedge(head, [s * 0.06, 0.07, -0.02], [s * 0.1, 0.1, -0.16], 0.04, 0.03, D.back, D.mane); }
    else wedge(head, [s * 0.085, -0.02, 0.02], [s * 0.17, -0.07, -0.12], 0.05, 0.04, face, D.tip);
  }
  if (D.gaunt && !lo) for (const [y, z] of [[0.03, 0.13], [0.012, 0.165]] as const) wedge(head, [0.02, y + 0.012, z], [0.066, y - 0.03, z - 0.05], 0.006, 0.005, hx("#8f7c7c"), hx("#8f7c7c"));

  // (an ear is a broad cupped leaf, leaning out and back)
  const ear = new Low(), el = 0.105 * (D.gaunt ? 1.2 : 1); {
    const o: V3 = [-0.044, -0.012, 0.016], q: V3 = [0.046, -0.03, 0.004], e: V3 = [0.046, el, -0.034], r: V3 = [0.004, -0.02, -0.048], i: V3 = [0.004, -0.012, -0.004], u: V3 = [-0.03, el * 0.52, 0], v: V3 = [0.062, el * 0.42, -0.014], m: V3 = [0.018, el * 0.45, -0.018], w: V3 = [0.022, el * 0.5, -0.05], inn = mix(D.back, D.belly, 0.5), rim = mix(D.back, D.side, 0.3);
    ear.quad(o, i, m, u, inn); ear.tri(u, m, e, inn); ear.quad(i, q, v, m, shadeOf(inn, 0.85)); ear.tri(m, v, e, shadeOf(inn, 0.85)); ear.quad(q, r, w, v, rim); ear.tri(v, w, e, rim); ear.quad(r, o, u, w, rim); ear.tri(w, u, e, rim);
  }
  // slanted eyes under the brow, that glow a little: a bright facet each, dark round it
  const EY = 0.034, EZ = 0.092, eye = new Low();
  for (const s of [1, -1]) {
    const P = (x: number, y: number, z: number): V3 => [s * x, y - EY, z - EZ], fan = (l: V3[], k: RGB) => { for (let i = 1; i + 1 < l.length; i++) s > 0 ? eye.tri(l[0]!, l[i]!, l[i + 1]!, k) : eye.tri(l[0]!, l[i + 1]!, l[i]!, k); };
    fan([P(0.05, 0.024, 0.126), P(0.079, 0.016, 0.113), P(0.112, 0.046, 0.072), P(0.108, 0.062, 0.07), P(0.066, 0.05, 0.119)], INK);
    fan([P(0.058, 0.028, 0.129), P(0.079, 0.024, 0.119), P(0.107, 0.05, 0.08), P(0.074, 0.046, 0.121)], D.eye);
    if (!lo) fan([P(0.077, 0.029, 0.124), P(0.085, 0.031, 0.117), P(0.086, 0.044, 0.114), P(0.079, 0.043, 0.121)], INK);
  }
  // the tail: wedges one out of another
  const tail = new Low(), at: V3[] = [[0, 0.01, 0.03], [0, -0.03, -0.08], [0, -0.13, -0.2], [0, -0.26, -0.29], [0, -0.42, -0.34]], w = [0.03, 0.055, 0.075, 0.06].map((v) => v * (0.75 + 0.25 * f));
  tail.add(hull(lo ? 4 : 6, [[-0.03, 0.02, 0.03, 0.03], [0.08, -0.03, w[1]!, w[1]!], [0.2, -0.13, w[2]!, w[2]!], [0.3, -0.27, w[3]!, w[3]!], [0.35, -0.44, 0.005, 0.005]], (j) => (j > 2 ? D.back : D.side)).move((p) => [-p[0], p[1], -p[2]]).solid());
  if (!lo) for (const [i, s] of [[1, 1], [1, -1], [2, 1], [2, -1], [3, 1], [3, -1]] as const) wedge(tail, [s * w[i]! * 0.6, at[i]![1], at[i]![2]], [s * (w[i]! + 0.035), at[i]![1] - 0.15, at[i]![2] - 0.07], 0.04, 0.03, i > 2 ? D.back : D.side, i > 2 ? D.back : D.tip);
  // the legs: heavy thighs, lean shins, broad paws with claws
  const sides = lo ? 4 : 6, U = B.upper / G, L = B.lower / G;
  const thigh = (wd: number, deep: number) => { const m = post(sides, [[wd * 0.9, wd * 0.6, wd * 0.8 * deep], [0, wd, wd * 1.25 * deep], [-U * 0.55, wd * 0.72, wd * 0.85 * deep], [-U - 0.012, 0.038, 0.044]], (j) => (j > 1 ? D.leg : D.side)); if (!lo) for (const s of [-1, 1]) wedge(m, [s * wd * 0.4, -U * 0.2, -wd * 0.9 * deep], [s * wd * 0.5, -U * 0.75, -wd * 1.45 * deep - 0.02], 0.034, 0.026, D.side, D.tip); return m; };
  const shin = () => {
    const m = post(sides, [[0.014, 0.036, 0.04], [-0.03, 0.038, 0.046], [-L * 0.55, 0.027, 0.032], [-L + 0.055, 0.034, 0.038, 0.008], [-L + 0.035, 0.05, 0.062, 0.024], [-L, 0.054, 0.074, 0.032]], (j) => (j > 2 ? mix(D.leg, D.back, 0.4) : D.leg));
    if (!lo) for (const x of [-0.032, 0, 0.032]) wedge(m, [x, -L + 0.018, 0.09 - Math.abs(x) * 0.3], [x * 1.15, -L + 0.003, 0.13 - Math.abs(x) * 0.3], 0.009, 0.01, INK, hx("#4a4038"));
    return m;
  };
  const big = (p: V3): V3 => [p[0] * HEAD, p[1] * HEAD, p[2] * HEAD], low = scale(shin()), e = scale(ear.move((p) => [p[0] * 0.8 * HEAD, p[1] * 0.9 * HEAD, p[2] * HEAD]));
  return { body: scale(body), shorn: null, neck: scale(neck), neckShorn: null, head: scale(head.move(big)), eyes: crisp(eye.move(big).move((p) => [p[0] * G, p[1] * G, p[2] * G])), eye: [EY * G * HEAD, EZ * G * HEAD], earR: e, earL: scale(ear.mirrored()), tail: scale(tail), wingL: null, wingR: null, fore: [scale(thigh(0.082 * b, 1)), low], hind: [scale(thigh(0.1 * b, 1.2)), low], foot: null };
}
const measures = (D: Design): Build => { const t = D.tall, hip = 0.57 * t; return { legX: 0.115 * D.bulk * G, foreZ: 0.27 * G, hindZ: -0.32 * G, hip: hip * G, upper: 0.265 * t * G, lower: 0.325 * t * G, neck: [0, (0.72 + (t - 1) * 0.56) * G, 0.32 * G], neckL: 0.27 * G, neckUp: D.gaunt ? 0.12 : 0.34, headL: 0.36 * G * HEAD, ear: [0.078 * G * HEAD, 0.088 * G * HEAD, -0.03 * G * HEAD], tail: [0, (0.7 + (t - 1) * 0.56) * G, -0.44 * G], drop: 0.38 * G, stride: 0.6, reach: 0.27, lift: 0.14, gallop: [5, 7.5] }; };
/** make them known to the animals' drawing and movement as `kind`: a coat for each design, in order */
export function greatWolf(kind: string, ...D: Design[]) { const B = D.map(measures); addBeast(kind, B, D.length, (c, lo) => parts(D[c]!, B[c]!, lo)); }
