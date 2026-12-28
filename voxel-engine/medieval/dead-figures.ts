/**
 * The barrow-dead as figures: what they look like, and how they stand, walk, strike, fall and burn (dead.ts moves them).
 *
 * They were people once, and are not now: grey-blue and gaunt, too long in the arm, the nose gone and the jaw hanging,
 * ribs open on one side, turf and roots grown into the shoulders. What is left of their grave goods hangs on them. The eyes
 * tell you which is which: cold green, and it will come for you; warm amber, and it has kept its wits.
 *
 * Crisp flat facets, as the realm's figures are to be. Each is some rigid parts hung on joints (`JOINTS`), made once; each frame
 * they are set in place by a `Stance`. Own frame: +z ahead, y up, metres, standing on y = 0.
 */
import { Low, ball, box, hx, loft, mix, shade, tube, type RGB, type V3 } from "../farm/lowmesh";
import { child, mm, rx, ry, rz, type Frame } from "../island/chain/beasts";

export type DeadKind = "axe" | "sword" | "shroud" | "king" | "steersman" | "weaver";
type Bone = "hips" | "chest" | "head" | "jaw" | "armL" | "armR" | "foreL" | "foreR" | "legL" | "legR" | "shinL" | "shinR";

const lit = (c: RGB): RGB => [c[0] + 2, c[1] + 2, c[2] + 2]; // (gives off its own light: farm/viewer.ts)
export const COLD = lit(hx("#7dffc8")), WARM = lit(hx("#ffb84a"));
const SKIN = hx("#6f8791"), SKIND = hx("#4d636e"), HOLLOW = hx("#1a2228"), BONE = hx("#ddd0b0"), BONED = hx("#b39b78"), TOOTH = hx("#cfc098");
const IRON = hx("#6b737b"), RUST = hx("#8d5636"), EDGE = hx("#a9b2b8"), HIDE = hx("#4d3627"), HIDED = hx("#36261d"), GOLD = hx("#d9a43a"), GOLDD = hx("#a87728");
const LINEN = hx("#8c8268"), LINEND = hx("#665e4b"), TEAL = hx("#2f5a5c"), TEALD = hx("#23454a"), MADDER = hx("#6e2f2a"), MOSS = hx("#5e7a38"), MOSSD = hx("#465f2c"), PEAT = hx("#2b2320"), ASH = hx("#a7a69c"), WHITE = hx("#d5d6cd"), ROOT = hx("#6a4e35"), WOOD = hx("#6c4c31");

/** 0..1, the same for the same place */
const speck = (x: number, y: number, z: number) => { const v = Math.sin(x * 91.7 + y * 47.3 + z * 73.1) * 43758.5453; return v - Math.floor(v); };
/** each facet a little lighter or darker than the next */
const grain = (m: Low, k = 0.13) => { const t = m.t; for (let i = 0; i < t.length; i += 12) { const f = 1 + (speck(t[i]! + t[i + 3]!, t[i + 1]! + t[i + 7]!, t[i + 2]! + t[i + 8]!) - 0.5) * 2 * k; for (let a = 9; a < 12; a++) if (t[i + a]! < 1.5) t[i + a] = Math.min(1, t[i + a]! * f); } return m; };
/** a hoop round the y axis: half width, half depth, how far ahead */
const hoop = (n: number, y: number, w: number, d: number, z = 0, x = 0, turn = 0): V3[] => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * Math.PI * 2; return [x + w * Math.sin(a), y, z + d * Math.cos(a)] as V3; });
type Row = [y: number, w: number, d: number, z?: number, x?: number];
const pillar = (n: number, rows: Row[], k: RGB | ((row: number, side: number) => RGB), turn = 0) => loft(rows.map(([y, w, d, z, x]) => hoop(n, y, w, d, z, x, turn)), k);
/** a flat pointed strip hanging from `top` (its middle) to `hem`, `w` wide, its face to `n` */
function rag(m: Low, top: V3, hem: V3, w: number, n: V3, k: RGB, thick = 0.012) {
  const sx = n[2], sz = -n[0], mid: V3 = [top[0] + (hem[0] - top[0]) * 0.72 + n[0] * 0.02, top[1] + (hem[1] - top[1]) * 0.72, top[2] + (hem[2] - top[2]) * 0.72 + n[2] * 0.02];
  const at = (c: V3, s: number, o: number): V3 => [c[0] + sx * s * w + n[0] * o, c[1], c[2] + sz * s * w + n[2] * o];
  const slab = (c: V3, half: number) => [at(c, -half, thick), at(c, half, thick), at(c, half, -thick), at(c, -half, -thick)];
  m.add(loft([slab(top, 0.5), slab(mid, 0.46), slab(hem, 0.04)], k));
}
/** a ring of rags about the hips or the shoulders */
function skirt(m: Low, n: number, y: number, w: number, d: number, hem: (a: number, i: number) => number, k: readonly RGB[], flare = 1.25, z = 0) {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), o = i % 2 ? 1.05 : 1; rag(m, [w * o * s, y, z + d * o * c], [w * flare * o * s, hem(a, i), z + d * flare * o * c], ((w + d) * Math.PI * 1.3) / n, [s, 0, c], k[i % k.length]!); }
}
const spike = (from: V3, to: V3, r: number, k: RGB, n = 5) => tube([from, to], [r, 0.002], k, n);

// ───────────────────────── the pieces ─────────────────────────
type Make = Partial<Record<Bone, Low>>;
/** a skull of a head, its neck at the origin: `k` its skin, `eye` its light */
function skull(k: RGB, dark: RGB, eye: RGB, g = 1): { head: Low; jaw: Low } {
  const m = new Low();
  m.add(pillar(6, [[-0.07, 0.05, 0.055, -0.02], [0.07, 0.047, 0.052, 0.01]], dark));
  // the skull: narrow at the cheek, broad at the brow, long behind
  m.add(pillar(10, [[0.045, 0.045, 0.045, 0.055], [0.075, 0.062, 0.072, 0.035], [0.12, 0.078, 0.088, 0.018], [0.165, 0.083, 0.098, 0.006], [0.215, 0.088, 0.108, -0.004], [0.262, 0.074, 0.094, -0.012], [0.295, 0.036, 0.048, -0.016]], k, 0.5));
  for (const q of [-1, 1]) {
    // a socket: a dark pit under a heavy brow, a light deep in it; a sharp cheekbone below
    m.add(ball([q * 0.037, 0.157, 0.0705], 0.0265, 0.021, 0.022, HOLLOW, 6, 4), ball([q * 0.036, 0.156, 0.0905], 0.0088, 0.0075, 0.005, eye, 6, 3));
    m.add(loft([[[q * 0.004, 0.176, 0.092], [q * 0.004, 0.198, 0.092], [q * 0.004, 0.186, 0.124]], [[q * 0.046, 0.18, 0.082], [q * 0.046, 0.21, 0.074], [q * 0.044, 0.188, 0.117]], [[q * 0.086, 0.166, 0.03], [q * 0.082, 0.198, 0.02], [q * 0.088, 0.186, 0.048]]] as V3[][], shade(k, 1.12)));
    m.add(loft([[[q * 0.026, 0.108, 0.096], [q * 0.026, 0.13, 0.094], [q * 0.024, 0.12, 0.108]], [[q * 0.066, 0.112, 0.066], [q * 0.066, 0.142, 0.064], [q * 0.076, 0.128, 0.078]], [[q * 0.08, 0.134, 0.004], [q * 0.08, 0.15, 0.004], [q * 0.088, 0.142, 0.01]]] as V3[][], shade(k, 1.08)));
  }
  // no nose: two dark slits; the upper teeth, bare
  m.add(loft([[[-0.013, 0.108, 0.1], [0.013, 0.108, 0.1], [0, 0.108, 0.088]], [[-0.002, 0.148, 0.106], [0.002, 0.148, 0.106], [0, 0.148, 0.09]]] as V3[][], HOLLOW));
  m.add(pillar(8, [[0.07, 0.042, 0.043, 0.055], [0.1, 0.046, 0.045, 0.055]], shade(k, 0.92)));
  for (let i = -3; i <= 3; i++) { const a = i * 0.3; m.add(box(Math.sin(a) * 0.043 - 0.005, 0.05 + (i & 1) * 0.006, 0.055 + Math.cos(a) * 0.043 - 0.005, Math.sin(a) * 0.043 + 0.005, 0.078, 0.055 + Math.cos(a) * 0.043 + 0.005, TOOTH)); }
  // the jaw, hinged under the ear
  const j = new Low(), rim = (y: number, w: number, z0: number, z1: number): V3[] => [[-w, y, z0], [-w * 0.62, y, z1], [w * 0.62, y, z1], [w, y, z0]];
  j.add(loft([rim(-0.055, 0.05, 0.02, 0.082), rim(-0.02, 0.062, -0.012, 0.09), rim(0.004, 0.064, -0.018, 0.084)], shade(k, 0.95)));
  for (let i = -2; i <= 2; i++) j.add(box(i * 0.0145 - 0.0048, 0.002, 0.074 - Math.abs(i) * 0.004, i * 0.0145 + 0.0048, 0.024 - (i & 1) * 0.006, 0.083 - Math.abs(i) * 0.004, TOOTH));
  const big = (l: Low) => l.move((p) => [p[0] * g, p[1] * g, p[2] * g]);
  return { head: big(m), jaw: big(j) };
}
/** wet locks falling from the crown: `len` long, open at the face */
function locks(m: Low, n: number, len: number, k: readonly RGB[], g = 1) {
  for (let i = 0; i < n; i++) {
    const a = 0.75 + (i / (n - 1)) * (Math.PI * 2 - 1.5), s = Math.sin(a), c = Math.cos(a), l = len * (0.75 + 0.45 * speck(i, 1, len));
    m.add(tube([[0.02 * s * g, 0.3 * g, (-0.016 + 0.03 * c) * g], [0.084 * s * g, 0.262 * g, (-0.008 + 0.104 * c) * g], [0.107 * s * g, 0.13 * g, (-0.012 + 0.125 * c) * g], [0.122 * s * g, (0.13 - l * 0.62) * g, (-0.035 + 0.13 * c) * g], [0.118 * s * g, (0.13 - l) * g, (-0.03 + 0.135 * c) * g]], [0.012 * g, 0.03 * g, 0.032 * g, 0.024 * g, 0.001], k[i % k.length]!, 4, 0.5));
  }
}
function beard(j: Low, len: number, k: RGB, g = 1, braid = false) {
  for (const [x, l] of braid ? [[0, 1], [-0.034, 0.62], [0.034, 0.62]] as const : [[-0.04, 0.6], [-0.02, 0.9], [0.002, 1], [0.022, 0.84], [0.042, 0.55]] as const) {
    const L = len * l, rows = braid && !x ? 7 : 3, path: V3[] = Array.from({ length: rows + 1 }, (_, i) => [x * g * (1 + 0.3 * (i / rows)), (-0.03 - L * (i / rows)) * g, (0.082 - Math.abs(x) * 0.5 + 0.02 * Math.sin((i / rows) * 2.4)) * g]);
    j.add(tube(path, path.map((_, i) => (i === rows ? 0.001 : (braid && !x ? (i % 2 ? 0.026 : 0.018) : 0.022 * (1 - (i / rows) * 0.5)) * g)), k, 5, 0.75));
  }
  if (braid) j.add(pillar(6, [[(-0.03 - len * 0.72) * g, 0.026 * g, 0.026 * g, 0.092 * g], [(0 - len * 0.72) * g, 0.026 * g, 0.026 * g, 0.092 * g]], GOLD));
}
/** the trunk of one: skin over ribs, open on its left side */
function trunk(k: RGB, dark: RGB, whole = false): Low {
  const m = new Low(), f = whole ? 0.82 : 1; // (slimmer under clothes, so the skin stays inside them)
  m.add(pillar(9, [[-0.02, 0.1, 0.075, 0], [0.1, 0.095, 0.07, 0.012], [0.22, 0.158 * f, 0.104 * f, 0.008], [0.36, 0.205 * f, 0.126 * f, -0.006], [0.47, 0.205 * f, 0.112 * f, -0.026], [0.55, 0.1, 0.074, -0.022]], (r, s) => (r === 2 && (s === 0 || s === 1) ? HOLLOW : r < 2 ? dark : k)));
  if (!whole) for (let i = 0; i < 4; i++) { // (the open ribs)
    const y = 0.21 + i * 0.058, w = 0.158 + i * 0.012, z = 0.112 + i * 0.007;
    m.add(tube([[0.012, y + 0.02, z + 0.006], [w * 0.55, y - 0.006, z * 0.96], [w * 0.98, y + 0.012, z * 0.42], [w * 1.0, y + 0.034, -0.03]], [0.012, 0.0145, 0.014, 0.01], i % 2 ? BONE : BONED, 4));
  }
  if (!whole) m.add(box(-0.016, 0.2, 0.108, 0.018, 0.44, 0.14, BONED));
  for (let i = 0; i < 5; i++) m.add(spike([0, 0.08 + i * 0.09, -0.07 - Math.sin(i * 0.7) * 0.045], [0, 0.065 + i * 0.09, -0.112 - Math.sin(i * 0.7) * 0.055], 0.021, BONED, 4)); // (the spine shows through)
  return m;
}
/** an arm from the shoulder, and from the elbow down to a clawed hand: long, all sinew */
function arm(k: RGB, dark: RGB, q: number, g = 1): { up: Low; fore: Low } {
  const up = new Low(), fore = new Low();
  up.add(ball([0, -0.005, 0], 0.078 * g, 0.074 * g, 0.078 * g, k, 7, 4), pillar(7, [[-0.33 * g, 0.038 * g, 0.041 * g], [-0.19 * g, 0.051 * g, 0.056 * g, 0.006], [-0.05 * g, 0.062 * g, 0.066 * g]], k));
  fore.add(ball([0, 0, -0.006], 0.042 * g, 0.045 * g, 0.046 * g, dark, 6, 4), pillar(7, [[-0.34 * g, 0.024 * g, 0.021 * g], [-0.12 * g, 0.052 * g, 0.048 * g, 0.004], [-0.01, 0.042 * g, 0.043 * g]], k));
  fore.add(loft([[-0.33, 0.026, 0.018], [-0.38, 0.044, 0.02], [-0.425, 0.04, 0.017]].map(([y, d, w]) => [[-w! * g, y! * g, -d! * g], [w! * g, y! * g, -d! * g], [w! * g, y! * g, d! * g], [-w! * g, y! * g, d! * g]] as V3[]), dark));
  for (let i = 0; i < 4; i++) { const z = (-0.031 + i * 0.0205) * g; fore.add(tube([[0, -0.415 * g, z], [q * 0.012 * g, -0.465 * g, z * 1.25], [-q * 0.012 * g, -0.505 * g, z * 1.3], [-q * 0.034 * g, -0.54 * g, z * 1.3]], [0.0115 * g, 0.0105 * g, 0.009 * g, 0.001], i % 2 ? dark : shade(dark, 0.85), 4)); }
  fore.add(tube([[0, -0.365 * g, 0.035 * g], [-q * 0.012 * g, -0.4 * g, 0.068 * g], [-q * 0.026 * g, -0.45 * g, 0.07 * g]], [0.012 * g, 0.011 * g, 0.001], dark, 4));
  return { up, fore };
}
/** a leg from the hip, and from the knee to a bony foot */
function leg(k: RGB, dark: RGB, g = 1): { up: Low; shin: Low } {
  const up = pillar(7, [[-0.44 * g, 0.044 * g, 0.048 * g], [-0.22 * g, 0.068 * g, 0.075 * g, 0.006], [0.02 * g, 0.082 * g, 0.088 * g]], k), shin = new Low();
  shin.add(ball([0, 0, 0.012 * g], 0.05 * g, 0.052 * g, 0.05 * g, dark, 6, 4), pillar(7, [[-0.4 * g, 0.029 * g, 0.032 * g, -0.008], [-0.15 * g, 0.051 * g, 0.064 * g, -0.014], [-0.02 * g, 0.042 * g, 0.044 * g]], k));
  shin.add(loft([[-0.05, 0.036, 0.075], [0.035, 0.046, 0.06], [0.12, 0.05, 0.03]].map(([z, w, h]) => [[-w! * g, -0.46 * g, z! * g], [w! * g, -0.46 * g, z! * g], [w! * 0.6 * g, (-0.46 + h!) * g, z! * g], [-w! * 0.6 * g, (-0.46 + h!) * g, z! * g]] as V3[]), dark));
  for (let i = -1; i <= 1; i++) shin.add(spike([i * 0.028 * g, -0.445 * g, 0.11 * g], [i * 0.036 * g, -0.458 * g, 0.175 * g], 0.0145 * g, BONED, 4));
  return { up, shin };
}
const wraps = (m: Low, y0: number, y1: number, r: number, n: number, k: readonly RGB[]) => { for (let i = 0; i < n; i++) { const y = y0 + ((y1 - y0) * i) / n, h = Math.abs(y1 - y0) / n; m.add(pillar(7, [[y - h, r * 0.98, r * 1.02], [y - h * 0.1, r * 1.12, r * 1.16]], k[i % k.length]!, i * 0.4)); } };
/** turf and roots grown over a shoulder */
function overgrown(m: Low, x: number, y: number) {
  for (const [dx, dy, dz, r, k] of [[0, 0.02, 0, 0.082, MOSSD], [0.045, -0.006, 0.045, 0.05, MOSS], [-0.04, 0.03, -0.035, 0.055, MOSS]] as const) m.add(ball([x + dx, y + dy, dz], r, r * 0.55, r, k, 6, 4));
  for (let i = 0; i < 6; i++) { const a = i * 1.1; m.add(spike([x + 0.04 * Math.cos(a), y + 0.04, 0.04 * Math.sin(a)], [x + 0.075 * Math.cos(a), y + 0.13 + 0.05 * speck(i, x, y), 0.07 * Math.sin(a)], 0.011, i % 2 ? MOSS : MOSSD, 3)); }
  m.add(tube([[x, y, 0.06], [x * 0.75, y - 0.09, 0.125], [x * 0.5, y - 0.2, 0.135], [x * 0.55, y - 0.3, 0.12]], [0.015, 0.012, 0.009, 0.001], ROOT, 4));
}
const rings = (m: Low, y: number, r: number, n = 2) => { for (let i = 0; i < n; i++) m.add(pillar(8, [[y - i * 0.036 - 0.018, r, r], [y - i * 0.036, r * 1.06, r * 1.06], [y - i * 0.036 + 0.006, r * 0.98, r * 0.98]], i % 2 ? GOLDD : GOLD)); };
/** what is held in the right hand: it stands out ahead of the fist (the forearm's own frame: −y toward the hand, +z ahead) */
const GRIP = -0.44;
function axe(m: Low) {
  const y = GRIP; m.add(tube([[0, y, -0.2], [0, y - 0.015, 0.2], [0, y - 0.005, 0.56]], [0.016, 0.015, 0.017], WOOD, 6));
  m.add(loft([[[-0.02, y + 0.03, 0.45], [0.02, y + 0.03, 0.45], [0.02, y + 0.03, 0.54], [-0.02, y + 0.03, 0.54]], [[-0.014, y - 0.08, 0.45], [0.014, y - 0.08, 0.45], [0.014, y - 0.08, 0.55], [-0.014, y - 0.08, 0.55]], [[-0.002, y - 0.2, 0.36], [0.002, y - 0.2, 0.36], [0.002, y - 0.17, 0.62], [-0.002, y - 0.17, 0.62]]] as V3[][], (r) => (r ? EDGE : RUST)));
}
function sword(m: Low, long = 0.74, k: RGB = IRON, trim: RGB = RUST) {
  const y = GRIP; m.add(tube([[0, y, -0.09], [0, y, 0.07]], [0.016, 0.016], HIDED, 6), ball([0, y, -0.115], 0.03, 0.022, 0.026, trim, 6, 4), box(-0.016, y - 0.075, 0.07, 0.016, y + 0.075, 0.1, trim));
  const at = (z: number, w: number): V3[] => [[0, y - w, z], [0.009, y, z], [0, y + w, z], [-0.009, y, z]];
  m.add(loft([at(0.1, 0.034), at(0.1 + long * 0.4, 0.031), at(0.1 + long * 0.55, 0.024), at(0.1 + long * 0.6, 0.029), at(0.1 + long * 0.9, 0.024), at(0.1 + long, 0.002)], (r, s) => (r === 1 || r === 2 ? RUST : s % 2 ? k : shade(k, 1.2))));
}
/** a round shield, a bite out of it, on the left forearm (its face to `q` x) */
function broken(m: Low, r = 0.33) {
  const N = 11, x = 0.075, y = -0.2; const planks = [TEALD, TEAL, WOOD, TEAL, TEALD];
  for (let i = 0; i < N; i++) {
    if (i === 2 || i === 3) continue; const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, R = i === 1 || i === 4 ? r * 0.82 : r, p = (a: number, q: number, o: number): V3 => [x + o, y + Math.sin(a) * q, Math.cos(a) * q], mid = p(0, 0, 0.03);
    m.add(loft([[p(a0, R, -0.012), p(a1, R, -0.012), [mid[0] - 0.026, mid[1], mid[2]]], [p(a0, R, 0.012), p(a1, R, 0.012), mid]] as V3[][], planks[i % 5]!)); m.add(tube([p(a0, R, 0), p(a1, R, 0)], [0.016, 0.016], i % 3 ? IRON : RUST, 4));
  }
  m.add(ball([x + 0.03, y, 0], 0.045, 0.075, 0.075, IRON, 7, 4));
}
function helm(m: Low) { // (an iron cap with guards about the eyes)
  m.add(pillar(10, [[0.196, 0.1, 0.124, -0.004], [0.226, 0.104, 0.128, -0.006], [0.23, 0.098, 0.122, -0.006], [0.285, 0.078, 0.098, -0.012], [0.325, 0.02, 0.026, -0.014]], (r, s) => (r < 2 ? RUST : s % 4 === 0 ? RUST : s % 2 ? IRON : shade(IRON, 0.85)), 0.5));
  for (const q of [-1, 1]) m.add(tube([[q * 0.006, 0.2, 0.122], [q * 0.008, 0.142, 0.125], [q * 0.044, 0.126, 0.114], [q * 0.08, 0.146, 0.082], [q * 0.092, 0.2, 0.062]], [0.009, 0.009, 0.009, 0.009, 0.009], IRON, 4));
  m.add(box(-0.01, 0.105, 0.116, 0.01, 0.2, 0.134, RUST));
}
function mail(chest: Low, hips: Low, k = IRON) {
  chest.add(pillar(10, [[-0.03, 0.128, 0.1, 0.004], [0.12, 0.135, 0.108, 0.01], [0.3, 0.208, 0.144, 0.002], [0.44, 0.224, 0.136, -0.018], [0.54, 0.115, 0.092, -0.022]], (r, s) => (speck(r, s, 3) < 0.3 ? RUST : (r + s) % 2 ? k : shade(k, 0.84)), 0.5));
  skirt(hips, 14, 0.03, 0.128, 0.1, (_a, i) => -0.24 - 0.11 * speck(i, 5, 2), [k, shade(k, 0.82), RUST, shade(k, 0.9)], 1.32);
}
const belt = (m: Low, w: number, d: number, y = 0.02, buckle = IRON) => { m.add(pillar(10, [[y - 0.03, w, d], [y + 0.03, w, d]], HIDE, 0.5), box(-0.034, y - 0.034, d * 0.96, 0.034, y + 0.034, d + 0.02, buckle)); };
const cloak = (m: Low, k: readonly RGB[], hem: number, w = 0.2) => { for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.34, s = Math.sin(a), c = Math.cos(a); rag(m, [s * w, 0.5 - Math.abs(i - 3) * 0.012, c * 0.12 - 0.02], [s * w * 1.5, hem + 0.14 * speck(i, 9, hem), c * 0.24 - 0.08], 0.135, [s, 0, c], k[i % k.length]!); } };

// ───────────────────────── who they are ─────────────────────────
type Spec = { size: number; make(): Make };
const pair = (b: Make, k: RGB, dark: RGB, g = 1) => {
  const L = arm(k, dark, 1, g), R = arm(k, dark, -1, g), l = leg(k, dark), r = leg(k, dark);
  Object.assign(b, { armL: L.up, armR: R.up, foreL: L.fore, foreR: R.fore, legL: l.up, legR: r.up, shinL: l.shin, shinR: r.shin });
};
function body(k: RGB, dark: RGB, eye: RGB, whole = false): Required<Make> {
  const s = skull(k, dark, eye), b: Make = { head: s.head, jaw: s.jaw, chest: trunk(k, dark, whole), hips: pillar(9, [[-0.11, 0.09, 0.07], [-0.02, 0.118, 0.088], [0.05, 0.1, 0.076]], dark) };
  pair(b, k, dark); return b as Required<Make>;
}
const SPECS: Record<DeadKind, Spec> = {
  /** a warrior with a bearded axe and what is left of his shield */
  axe: { size: 1, make() {
    const b = body(SKIN, SKIND, COLD); locks(b.head, 11, 0.34, [PEAT, shade(PEAT, 1.35)]); beard(b.jaw, 0.2, PEAT);
    b.chest.add(pillar(9, [[-0.03, 0.118, 0.092, 0], [0.12, 0.112, 0.088, 0.012], [0.2, 0.15, 0.105, 0.008]], (r, s) => ((r + s) % 3 ? HIDE : HIDED)));
    b.chest.add(tube([[-0.19, 0.5, -0.02], [-0.09, 0.36, 0.135], [0.06, 0.16, 0.12], [0.12, 0.06, 0.05]], [0.022, 0.022, 0.022, 0.02], HIDE, 4, 0.5)); overgrown(b.chest, -0.23, 0.52);
    skirt(b.hips, 13, 0.02, 0.122, 0.096, (_a, i) => -0.3 - 0.16 * speck(i, 2, 7), [MADDER, HIDED, shade(MADDER, 0.75), HIDE]); belt(b.hips, 0.13, 0.104);
    axe(b.foreR); broken(b.foreL); wraps(b.shinL, -0.06, -0.38, 0.045, 5, [LINEND, LINEN]); wraps(b.shinR, -0.16, -0.38, 0.042, 3, [LINEN, LINEND]); wraps(b.foreR, -0.1, -0.3, 0.041, 3, [HIDE, HIDED]);
    return b;
  } },
  /** one in a rusted mail coat and a helm with guards about the eyes */
  sword: { size: 1.04, make() {
    const k = hx("#62767c"), d = hx("#435761"), b = body(k, d, COLD, true); helm(b.head); locks(b.head, 8, 0.24, [ASH, shade(ASH, 0.75)]); beard(b.jaw, 0.26, ASH, 1, true); mail(b.chest, b.hips); belt(b.hips, 0.14, 0.114, 0.03, GOLDD);
    for (const q of [-1, 1]) for (let i = 0; i < 3; i++) (q > 0 ? b.armL : b.armR).add(pillar(8, [[-0.075 - i * 0.055, 0.098 - i * 0.008, 0.102 - i * 0.008, 0, q * 0.012], [0.0 - i * 0.05, 0.088 - i * 0.008, 0.09 - i * 0.008], [0.07 - i * 0.06, 0.04, 0.042]], (r, s) => (speck(r + i, s, q) < 0.28 ? RUST : i % 2 ? shade(IRON, 0.85) : IRON), 0.5));
    cloak(b.chest, [TEALD, shade(TEALD, 0.8), TEAL], -0.42); sword(b.foreR); wraps(b.shinL, -0.04, -0.36, 0.047, 4, [HIDED, HIDE]); wraps(b.shinR, -0.04, -0.36, 0.047, 4, [HIDED, HIDE]);
    return b;
  } },
  /** one still half in the winding sheet, with nothing but its claws */
  shroud: { size: 0.97, make() {
    const k = hx("#7f9292"), d = hx("#596d70"), b = body(k, d, COLD); locks(b.head, 13, 0.5, [LINEND, ASH]);
    // (the sheet: a hood fallen back, turns of it round the breast, the rest trailing)
    b.head.add(pillar(9, [[0.17, 0.103, 0.118, -0.03], [0.255, 0.1, 0.118, -0.026], [0.315, 0.05, 0.062, -0.03]], (r, s) => ((r + s) % 2 ? LINEN : LINEND), 0.5));
    for (let i = 0; i < 4; i++) b.chest.add(pillar(9, [[0.0 + i * 0.075, 0.122 + i * 0.012, 0.094 + i * 0.008, 0.008], [0.062 + i * 0.075, 0.131 + i * 0.012, 0.103 + i * 0.008, 0.008]], i % 2 ? LINEN : LINEND, i * 0.35));
    b.chest.add(tube([[0.2, 0.5, -0.03], [0.08, 0.4, 0.135], [-0.12, 0.27, 0.12], [-0.17, 0.2, 0]], [0.034, 0.04, 0.04, 0.03], LINEN, 4, 0.4)); overgrown(b.chest, 0.23, 0.51);
    skirt(b.hips, 14, 0.03, 0.122, 0.096, (a, i) => -0.46 - 0.2 * speck(i, 3, 1) - 0.12 * (Math.cos(a) < 0 ? 1 : 0), [LINEN, LINEND, shade(LINEN, 0.88)], 1.4);
    wraps(b.foreL, -0.08, -0.33, 0.041, 4, [LINEN, LINEND]); wraps(b.armR, -0.08, -0.26, 0.05, 3, [LINEND, LINEN]);
    for (const f of [b.foreL, b.foreR]) f.move((p) => (p[1] < -0.41 ? [p[0], -0.41 + (p[1] + 0.41) * 1.35, p[2] * 1.12] : p));
    return b;
  } },
  /** the king under the hill: all bone and horn now, half as tall again as he was */
  king: { size: 1.42, make() {
    const s = skull(BONE, BONED, COLD, 1.35), b = { head: s.head, jaw: s.jaw, chest: new Low(), hips: new Low() } as Required<Make>; pair(b, BONE, BONED, 1.06);
    // horns grown out of the skull, a ring of thorns between them, his gold still on it
    for (const q of [-1, 1]) b.head.add(tube([[q * 0.09, 0.32, 0], [q * 0.19, 0.335, 0.005], [q * 0.285, 0.4, 0.02], [q * 0.31, 0.52, 0.045], [q * 0.262, 0.635, 0.07]], [0.054, 0.05, 0.043, 0.028, 0.002], (r) => (r < 1 ? HIDE : r < 2 ? BONED : BONE), 7));
    b.head.add(pillar(10, [[0.292, 0.122, 0.148, -0.006], [0.325, 0.124, 0.15, -0.006]], (_r, i) => (i % 3 ? GOLD : GOLDD), 0.5)); for (let i = -2; i <= 2; i++) b.head.add(spike([i * 0.045, 0.32, 0.13 - Math.abs(i) * 0.016], [i * 0.055, 0.4 - Math.abs(i) * 0.014, 0.135 - Math.abs(i) * 0.02], 0.015, GOLD, 4));
    locks(b.head, 14, 0.42, [hx("#1c1b22"), hx("#2a2831")], 1.35);
    // a cage of ribs about a dark hollow with a cold light in it
    const c = b.chest; c.add(pillar(8, [[0.0, 0.07, 0.06, -0.02], [0.2, 0.1, 0.075, -0.02], [0.44, 0.12, 0.08, -0.03], [0.54, 0.07, 0.06, -0.03]], HOLLOW), ball([0, 0.33, 0.055], 0.035, 0.05, 0.02, COLD, 6, 4));
    for (let i = 0; i < 6; i++) for (const q of [-1, 1]) { const y = 0.12 + i * 0.066, w = 0.15 + 0.075 * Math.sin((i / 5) * 2.2); c.add(tube([[q * 0.018, y - 0.03, 0.15 + i * 0.003], [q * w * 0.72, y - 0.012, 0.13], [q * w * 1.08, y + 0.02, 0.02], [q * w * 0.72, y + 0.05, -0.1], [q * 0.02, y + 0.05, -0.125]], [0.013, 0.018, 0.019, 0.017, 0.012], (i + (q > 0 ? 1 : 0)) % 2 ? BONE : mix(BONE, BONED, 0.5), 4)); }
    c.add(loft([[0.07, 0.02], [0.24, 0.032], [0.46, 0.046]].map(([y, w]) => [[-w!, y!, 0.142], [w!, y!, 0.142], [w!, y!, 0.176], [-w!, y!, 0.176]] as V3[]), BONE));
    for (let i = 0; i < 7; i++) c.add(spike([0, 0.02 + i * 0.075, -0.1], [0, 0.0 + i * 0.075, -0.18], 0.028, i % 2 ? BONE : BONED, 4));
    for (const q of [-1, 1]) {
      c.add(tube([[q * 0.03, 0.49, 0.13], [q * 0.13, 0.52, 0.1], [q * 0.24, 0.5, 0]], [0.02, 0.024, 0.03], BONE, 5));
      const a = q > 0 ? b.armL : b.armR; a.add(ball([q * 0.03, 0.025, 0], 0.115, 0.1, 0.115, (r) => (r % 2 ? BONE : mix(BONE, BONED, 0.6)), 8, 5));
      for (const [x, y, z] of [[0.03, 0.2, 0.02], [0.13, 0.15, 0.04], [0.09, 0.14, -0.09], [0.17, 0.05, -0.02]] as const) a.add(spike([q * x * 0.55, y * 0.45, z * 0.5], [q * x * 1.25, y * 1.1, z * 1.3], 0.034, BONE, 5));
      const f = q > 0 ? b.foreL : b.foreR; wraps(f, -0.1, -0.33, 0.052, 3, [HIDE, HIDED]); for (let i = 0; i < 6; i++) { const t = i * 1.05; f.add(spike([Math.cos(t) * 0.05, -0.16 - (i % 3) * 0.06, Math.sin(t) * 0.05], [Math.cos(t) * 0.115, -0.15 - (i % 3) * 0.06, Math.sin(t) * 0.115], 0.014, BONED, 4)); }
      wraps(q > 0 ? b.shinL : b.shinR, -0.14, -0.4, 0.058, 4, [HIDED, HIDE]);
    }
    rings(b.armR, -0.2, 0.055, 3);
    // a skirt of hide with a skull at the belt, and a wolf's grey skin about the shoulders
    b.hips.add(pillar(9, [[-0.12, 0.1, 0.08], [-0.02, 0.13, 0.1], [0.05, 0.11, 0.085]], HIDED)); skirt(b.hips, 15, 0.03, 0.145, 0.115, (_a, i) => -0.3 - 0.15 * speck(i, 8, 4), [HIDE, HIDED, hx("#5c382a")], 1.3); belt(b.hips, 0.155, 0.125, 0.025, GOLDD);
    const t = skull(BONE, BONED, HOLLOW, 0.62).head.move((p) => [p[0], p[1] - 0.12, p[2] + 0.13]); t.t = t.t.slice(); b.hips.add(t);
    // a glaive made of a great beast's jaw
    const y = GRIP * 1.06, blade = (z: number, lo: number, hi: number, w: number): V3[] => [[0, y - lo, z], [w, y, z], [0, y + hi, z], [-w, y, z]]; b.foreR.add(tube([[0, y, -0.26], [0, y, 0.16]], [0.02, 0.023], HIDED, 6));
    b.foreR.add(loft([blade(0.14, 0.035, 0.035, 0.022), blade(0.26, 0.085, 0.05, 0.022), blade(0.62, 0.11, 0.045, 0.017), blade(0.82, 0.07, 0.03, 0.011), blade(0.98, -0.02, 0.026, 0.002)], (r, i) => (i % 2 ? BONE : r % 2 ? BONED : shade(BONE, 0.92))));
    return b;
  } },
  /** Ketil, who steered the buried ship: a sea-cloak, his gold, a braided beard */
  steersman: { size: 1, make() {
    const k = hx("#7c9296"), d = hx("#566d75"), b = body(k, d, WARM, true); locks(b.head, 10, 0.26, [ASH, WHITE]); beard(b.jaw, 0.34, WHITE, 1, true);
    b.head.add(pillar(10, [[0.215, 0.098, 0.121, -0.006], [0.24, 0.1, 0.123, -0.006]], (_r, i) => (i % 2 ? TEAL : TEALD), 0.5));
    b.chest.add(pillar(9, [[-0.03, 0.124, 0.098, 0], [0.13, 0.12, 0.096, 0.012], [0.31, 0.206, 0.136, 0.002], [0.45, 0.212, 0.126, -0.018], [0.545, 0.106, 0.084, -0.022]], (r, s) => (s === 0 ? shade(MADDER, 1.25) : (r + s) % 2 ? MADDER : shade(MADDER, 0.86)), 0.5));
    cloak(b.chest, [TEAL, TEALD, shade(TEAL, 1.15)], -0.72, 0.215);
    for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.42, s = Math.sin(a), c = Math.cos(a); rag(b.chest, [s * 0.12, 0.56, c * 0.09 - 0.02], [s * 0.3, 0.36 + 0.05 * speck(i, 1, 1), c * 0.19 - 0.02], 0.15, [s, 0, c], i % 2 ? hx("#7d6a51") : hx("#64533f"), 0.022); } // (a fur collar)
    b.chest.add(ball([-0.12, 0.47, 0.115], 0.032, 0.032, 0.014, GOLD, 7, 3), ball([-0.12, 0.47, 0.127], 0.013, 0.013, 0.008, MADDER, 6, 3));
    skirt(b.hips, 13, 0.02, 0.128, 0.102, (_a, i) => -0.34 - 0.08 * speck(i, 6, 6), [MADDER, shade(MADDER, 0.82), shade(MADDER, 1.15)], 1.3); belt(b.hips, 0.136, 0.11, 0.02, GOLD);
    rings(b.foreL, -0.2, 0.046, 3); rings(b.armR, -0.2, 0.054, 2); for (const s of [b.shinL, b.shinR]) wraps(s, -0.05, -0.38, 0.046, 5, [LINEN, LINEND]);
    b.shinL.add(ball([0.04, -0.2, 0.03], 0.016, 0.018, 0.016, WHITE, 5, 3), ball([0.035, -0.25, 0.04], 0.013, 0.014, 0.013, WHITE, 5, 3)); // (barnacles)
    return b;
  } },
  /** Asa, who wove: a long grave-gown with its tablet-woven edge, white hair to the waist, two brooches with their beads */
  weaver: { size: 0.95, make() {
    const k = hx("#8fa3a3"), d = hx("#657c80"), b = body(k, d, WARM, true); locks(b.head, 15, 0.62, [WHITE, ASH, hx("#e6e6dc")]);
    b.head.add(pillar(10, [[0.232, 0.096, 0.119, -0.006], [0.25, 0.097, 0.12, -0.006]], (_r, i) => (i % 2 ? GOLD : GOLDD), 0.5));
    b.chest.add(pillar(9, [[-0.03, 0.112, 0.09, 0], [0.12, 0.104, 0.086, 0.01], [0.3, 0.206, 0.134, 0.004], [0.42, 0.214, 0.122, -0.016], [0.55, 0.106, 0.08, -0.022]], (r, s) => (r === 3 ? LINEN : (r + s) % 2 ? TEAL : TEALD), 0.5));
    for (const q of [-1, 1]) { b.chest.add(ball([q * 0.085, 0.4, 0.118], 0.03, 0.038, 0.016, GOLD, 8, 3), tube([[q * 0.085, 0.4, 0.105], [q * 0.13, 0.52, 0.02]], [0.014, 0.014], TEAL, 4)); }
    for (let i = 0; i < 7; i++) { const u = i / 6; b.chest.add(ball([-0.07 + 0.14 * u, 0.385 - 0.075 * Math.sin(u * Math.PI), 0.134], 0.0125, 0.0125, 0.0125, [MADDER, WARM, GOLD, TEALD][i % 4]!, 5, 3)); }
    b.hips.add(pillar(12, [[-0.86, 0.27, 0.25, -0.02], [-0.8, 0.262, 0.24, -0.02], [-0.4, 0.19, 0.165, -0.01], [0.04, 0.112, 0.092, 0]], (r, s) => (r === 0 ? (s % 2 ? GOLDD : MADDER) : (s % 3 ? TEAL : TEALD)), 0.5)); belt(b.hips, 0.118, 0.098, 0.03, GOLD);
    for (const f of [b.armL, b.armR]) f.add(pillar(7, [[-0.31, 0.066, 0.072], [-0.04, 0.09, 0.094], [0.05, 0.088, 0.092], [0.09, 0.03, 0.03]], (_r, i) => (i % 2 ? LINEN : LINEND)));
    for (const f of [b.foreL, b.foreR]) f.add(pillar(7, [[-0.26, 0.068, 0.074, -0.01], [-0.02, 0.05, 0.054]], (_r, i) => (i % 2 ? LINEN : LINEND))); rings(b.foreR, -0.285, 0.04, 2);
    b.foreR.add(tube([[0, GRIP - 0.12, 0.02], [0, GRIP + 0.12, 0.03]], [0.006, 0.008], WOOD, 5), ball([0, GRIP - 0.06, 0.02], 0.026, 0.055, 0.026, hx("#c9bfa2"), 7, 4)); // (her spindle, with wool on it)
    return b;
  } },
};
export const SIZE = (k: DeadKind) => SPECS[k].size;
const PARTS = new Map<DeadKind, [Bone, Float32Array][]>();
const partsOf = (k: DeadKind) => { let p = PARTS.get(k); if (!p) PARTS.set(k, (p = Object.entries(SPECS[k].make()).map(([b, m]) => [b as Bone, grain(m).mesh()]))); return p; };
/** how many numbers one takes in a mesh */
export const roomOf = (k: DeadKind) => partsOf(k).reduce((n, [, m]) => n + m.length, 0);

// ───────────────────────── how they stand ─────────────────────────
/** what one is doing, each eased by whoever moves it: `walk` the beat of its steps (rad) and `pace` how much of a step (0..1);
 * `draw` its weapon drawn back (0..1) and `hit` brought down (0..1); `down` fallen (0..1); `rest` laid out on its back, arms crossed;
 * `look` its head turned (rad); `sway` seconds, for its breathing that is no breath; `talk` its jaw going (0..1); `hurt` thrown back */
export type Stance = { walk?: number; pace?: number; draw?: number; hit?: number; down?: number; rest?: number; look?: number; sway?: number; talk?: number; hurt?: number };
const ease = (k: number) => { const u = Math.max(0, Math.min(1, k)); return u * u * (3 - 2 * u); };
const calm = (k: DeadKind) => k === "steersman" || k === "weaver";

/** draw one into `out` from `n` on, standing at `at`; returns where it ends */
export function drawDead(out: Float32Array | number[], n: number, kind: DeadKind, x: number, y: number, z: number, yaw: number, s: Stance = {}): number {
  const g = SPECS[kind].size, t = s.sway ?? 0, wits = calm(kind), P = s.pace ?? 0, w = s.walk ?? 0, D = ease(s.draw ?? 0), H = ease(s.hit ?? 0), F = ease(s.down ?? 0), R = ease(s.rest ?? 0), hurt = s.hurt ?? 0, up = (1 - F) * (1 - R);
  const swing = Math.sin(w) * P, breath = Math.sin(t * 1.3) * 0.02, stoop = (wits ? 0.1 : kind === "king" ? 0.26 : 0.46) * up;
  // on its back: laid out whole, or crumpled where it fell
  const flat = Math.max(F, R), bob = Math.abs(Math.cos(w)) * 0.03 * P, crouch = (wits ? 0.02 : 0.07) * up + 0.05 * D, hipY = (0.9 - crouch + bob) * (1 - flat) + 0.13 * flat;
  const root: Frame = { m: mm(ry(yaw), [g, 0, 0, 0, g, 0, 0, 0, g]), t: [x, y, z] };
  const hips = child(root, Math.sin(w) * 0.02 * P, hipY, 0, mm(rx(-1.5 * flat), rz(swing * 0.05 + F * 0.12)));
  const chest = child(hips, 0, 0.04, 0, mm(mm(rx(stoop + breath - D * 0.12 + H * 0.35 - hurt * 0.5 + F * 0.12), ry((-0.5 * D + 0.45 * H) * up - swing * 0.12)), rz(F * 0.2)));
  const head = child(chest, 0, 0.55, -0.015 + stoop * 0.08, mm(ry((s.look ?? 0) * up + F * 0.7), mm(rx(-stoop * 0.8 - H * 0.2 + hurt * 0.3 + (wits ? Math.sin(t * 0.9) * 0.03 : 0)), rz(wits ? 0 : 0.1 * Math.sin(t * 0.7)))));
  const k = kind === "king" ? 1.35 : 1, open = (wits ? 0.08 : 0.3) * (1 - R) + (s.talk ?? 0) * (0.18 + 0.16 * Math.sin(t * 13)) + 0.35 * Math.max(D, H), jaw = child(head, 0, 0.052 * k, 0.012 * k, rx(open));
  const sh = kind === "king" ? 0.27 : kind === "weaver" ? 0.205 : 0.24;
  const claws = kind === "shroud" ? 1 : 0, reach = up * (wits ? 0 : kind === "king" ? 0.12 : 0.28 + 0.5 * claws);
  const arm = (q: 1 | -1): [Frame, Frame] => {
    const right = q < 0, a = right || claws ? 1 : 0, still = 1 - Math.max(D, H) * a;
    let fwd = -(reach + swing * (right ? -0.4 : 0.4) + 0.04 * Math.sin(t * 1.1 + q)) * still - (2.5 * D * (1 - H) + 1.0 * H) * a * up, bend = -(0.35 + 0.25 * (1 - claws) * (right ? 1 : 1.6)) * up * still - (0.9 * D * (1 - H) + 0.15 * H) * a * up, out = q * (0.13 + (kind === "king" ? 0.12 : 0) + 0.12 * D * a);
    if (kind === "steersman") { fwd = -0.25 * up; bend = -(q > 0 ? 1.25 : 0.55) * up; if (q > 0) fwd -= 0.35 * up; }
    if (kind === "weaver") { fwd = -0.45 * up; bend = -(q > 0 ? 1.35 : 1.0) * up; out = q * 0.05; }
    // laid out: the hands folded on the breast; fallen: flung wide
    fwd += R * -0.25 + F * (right ? 0.05 : 0.2); bend += R * -1.9 + F * (right ? -0.08 : -0.5); out = out * (1 - flat) + R * q * 0.28 + F * q * (right ? 1.0 : 0.7);
    const u = child(chest, q * sh, 0.48, -0.02, mm(rz(out), rx(fwd))), inward = R * -q * 0.95 + (kind === "steersman" && q > 0 ? -0.75 * up : 0) + (right ? F * -1.45 : 0); // (what it held lies flat by its hand)
    return [u, child(u, 0, -0.33 * (kind === "king" ? 1.06 : 1), 0, mm(ry(inward), rx(bend)))];
  };
  const legOf = (q: 1 | -1): [Frame, Frame] => {
    const o = q > 0 ? 0 : Math.PI, sw = Math.sin(w + o) * P, lift = Math.max(0, Math.cos(w + o)) * P, kn = 0.22 * up * (wits ? 0.3 : 1) + 0.2 * D * up, th = -sw * 0.5 - lift * 0.35 - kn + (q > 0 ? -0.24 : 0.16) * up * (wits ? 0.35 : 0.5 + 0.5 * Math.max(D, H));
    const u = child(hips, q * 0.075, -0.06, 0, mm(rz(q * (0.04 + F * 0.22)), rx(th + F * (q > 0 ? -0.55 : -0.1)))); return [u, child(u, 0, -0.42, 0, rx(kn * 1.9 + lift * 0.9 + 0.12 * P + F * (q > 0 ? 0.9 : 0.2)))];
  };
  const [aL, fL] = arm(1), [aR, fR] = arm(-1), [lL, sL] = legOf(1), [lR, sR] = legOf(-1);
  const at: Record<Bone, Frame> = { hips, chest, head, jaw, armL: aL, foreL: fL, armR: aR, foreR: fR, legL: lL, shinL: sL, legR: lR, shinR: sR };
  // (standing, the lower foot is on the ground)
  let dy = 0; if (up > 0) { const foot = (f: Frame) => f.t[1] + f.m[4]! * -0.46; dy = (y - Math.min(foot(sL), foot(sR))) * up; }
  for (const [b, m] of partsOf(kind)) {
    const { m: M, t: T } = at[b], ty = T[1] + dy;
    for (let i = 0; i < m.length; i += 7) {
      const a = m[i]!, c = m[i + 1]!, e = m[i + 2]!;
      out[n++] = T[0] + M[0]! * a + M[3]! * c + M[6]! * e; out[n++] = ty + M[1]! * a + M[4]! * c + M[7]! * e; out[n++] = T[2] + M[2]! * a + M[5]! * c + M[8]! * e;
      out[n++] = m[i + 3]!; out[n++] = m[i + 4]!; out[n++] = m[i + 5]!; out[n++] = m[i + 6]!;
    }
  }
  return n;
}
