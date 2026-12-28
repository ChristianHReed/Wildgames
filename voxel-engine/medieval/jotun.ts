/**
 * The giants of the eastern pass, the jötnar: four times as tall as you, and not people. This is how they are made and
 * how they move; what they do is giants-pass-life.ts.
 *
 * A giant is a dozen stiff pieces (`Piece`), each a flat-coloured, faceted mesh made about its own joint, set one on
 * another by `pose`. They overlap at the joints, so nothing has to bend. It faces +z and stands on y = 0; its joints are
 * in `J`, in metres.
 */
import { ball, box, clamp, hx, loft, Low, mix, norm, shade, tube, type RGB, type V3 } from "../farm/lowmesh";

export type GiantKind = "rime" | "stone" | "elk";
export type GiantRole = "guard" | "trader" | "wrestler" | "eater" | "rider";
export type Piece = "hips" | "chest" | "head" | "jaw" | "armL" | "armR" | "foreL" | "foreR" | "legL" | "legR" | "shinL" | "shinR";
export const PIECES: readonly Piece[] = ["hips", "chest", "head", "jaw", "armL", "armR", "foreL", "foreR", "legL", "legR", "shinL", "shinR"];
/** the joints, from the one they hang on (the hips from the ground) */
export const J = { hips: [0, 3.0, 0], chest: [0, 0.35, 0], head: [0, 2.35, 0.42], jaw: [0, -0.02, 0.18], arm: [1.42, 1.72, 0.02], fore: [0.16, -1.42, 0], leg: [0.58, -0.12, 0], shin: [0.06, -1.42, 0.04] } as const;
/** how tall one stands (m) */
export const TALL = 6.9;

const lit = (c: RGB): RGB => [c[0] + 2, c[1] + 2, c[2] + 2];
type Look = { skin: readonly [RGB, RGB, RGB]; rough: number; eye: RGB; hide: RGB; hideD: RGB; fur: readonly [RGB, RGB]; cloth: RGB; clothD: RGB; trim: RGB; hair: readonly [RGB, RGB, RGB]; nail: RGB };
const IRON = hx("#5c6068"), IRONL = hx("#7f858e"), OAK = hx("#6b4b30"), OAKD = hx("#4c3422"), BONE = hx("#dccfae"), BONED = hx("#b9a67e"), DARK = hx("#231d1c");
const LOOKS: Record<GiantKind, Look> = {
  rime: { skin: [hx("#7d9fb4"), hx("#64879f"), hx("#9dbccb")], rough: 0.05, eye: lit(hx("#a8ecff")), hide: hx("#54423a"), hideD: hx("#3b2e2a"), fur: [hx("#e2ddd0"), hx("#c2bbac")], cloth: hx("#2d6a74"), clothD: hx("#204d58"), trim: hx("#c9a24a"), hair: [hx("#dff3f8"), hx("#b5dbe8"), hx("#8fc3d8")], nail: hx("#3f5868") },
  stone: { skin: [hx("#8b8478"), hx("#746d63"), hx("#a29b8d")], rough: 0.12, eye: lit(hx("#ffb347")), hide: hx("#5a4532"), hideD: hx("#403023"), fur: [hx("#6f8a42"), hx("#577035")], cloth: hx("#8a3f2c"), clothD: hx("#682d21"), trim: hx("#c08a3c"), hair: [hx("#6d8a3e"), hx("#587233"), hx("#84a04e")], nail: hx("#4d4842") },
  elk: { skin: [hx("#7a6352"), hx("#625043"), hx("#93785f")], rough: 0.06, eye: lit(hx("#e8d25a")), hide: hx("#6a432b"), hideD: hx("#4a2e20"), fur: [hx("#c9b48c"), hx("#a58f69")], cloth: hx("#2f6350"), clothD: hx("#23493c"), trim: hx("#cf9f3e"), hair: [hx("#4a3a31"), hx("#372b25"), hx("#5e4a3d")], nail: hx("#2f2824") },
};

// ── a few shapes ──
/** always the same number for a place: 0 to 1 */
const chance = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const key = (v: number) => Math.round(v * 500) / 500;
/** knock every corner a little out of true (the same corner always the same way, so nothing comes apart) */
const chisel = (m: Low, by: number) => m.move((p) => { const [x, y, z] = [key(p[0]), key(p[1]), key(p[2])]; return [p[0] + (chance(x, y, z) - 0.5) * 2 * by, p[1] + (chance(y, z, x) - 0.5) * 2 * by, p[2] + (chance(z, x, y) - 0.5) * 2 * by]; });
/** one row of a trunk or limb: how high, half as wide, and how far forward and back it goes; `x`, `z` move its middle */
type Row = readonly [y: number, w: number, front: number, back: number, x?: number, z?: number];
/** a body lofted through rows, `n` sides, a flat side facing front */
function hull(rows: readonly Row[], n: number, k: RGB | ((row: number, side: number) => RGB), square = 2.5): Low {
  return loft(rows.map(([y, w, f, b, x = 0, z = 0]) => Array.from({ length: n }, (_, i): V3 => {
    const a = ((i + 0.5) / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), r = (Math.abs(s) ** square + Math.abs(c) ** square) ** (-1 / square);
    return [x + w * s * r, y, z + (c > 0 ? f : b) * c * r];
  })), k);
}
/** three tones of one colour, dealt out facet by facet, darker toward the feet of the piece */
const tones = (c: readonly [RGB, RGB, RGB], seed: number) => (j: number, i: number) => c[[0, 0, 1, 2, 0, 1][Math.floor(chance(j + seed, i * 3.1, seed) * 6)]!]!;
/** a lock, a horn, an icicle: thick at the root, a point at the end */
const spike = (pts: V3[], r: number, k: RGB, n = 5, flat = 1, blunt = 0.02) => tube(pts, pts.map((_, i) => r * (i === pts.length - 1 ? blunt : 1 - (i / pts.length) * 0.55)), k, n, flat);
/** a flat thing (a strip of cloth, a plate) through rows of [middle, half width], `d` thick */
function strap(rows: [V3, number][], d: number, k: RGB | ((row: number) => RGB)): Low {
  return loft(rows.map(([[x, y, z], w]): V3[] => [[x - w, y, z], [x, y, z + d], [x + w, y, z], [x, y, z - d * 0.4]]), typeof k === "function" ? (j) => k(j) : k);
}
/** a ruff of ragged points round a ring: a fur's edge */
function ruff(m: Low, at: (a: number) => { p: V3; out: V3 }, n: number, len: number, r: number, cols: readonly RGB[], from = 0, to = Math.PI * 2) {
  for (let i = 0; i < n; i++) {
    const a = from + ((i + 0.5) / n) * (to - from), { p, out } = at(a), l = len * (0.75 + 0.5 * chance(i, n, len)), d = norm(out);
    m.add(spike([p, [p[0] + d[0] * l * 0.5, p[1] + d[1] * l * 0.5, p[2] + d[2] * l * 0.5], [p[0] + d[0] * l, p[1] + d[1] * l - l * 0.12, p[2] + d[2] * l]], r, cols[i % cols.length]!, 4, 0.6));
  }
}

// ── the pieces ──
function hips(L: Look, kind: GiantKind, role: GiantRole): Low {
  const m = new Low();
  m.add(chisel(hull([[-0.55, 0.62, 0.46, 0.5], [-0.2, 1.0, 0.66, 0.7], [0.25, 1.0, 0.68, 0.68], [0.6, 0.94, 0.66, 0.6]], 10, L.hideD), 0.03));
  // a kilt of hide strips, the front one of cloth with a border
  const N = 11;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2; if (Math.cos(a) > 0.93) continue;
    const s = Math.sin(a), c = Math.cos(a), len = 1.25 + 0.3 * chance(i, 4, 2), w = 0.36, U: V3 = [c, 0, -s], k = i & 1 ? L.hide : mix(L.hide, L.hideD, 0.6);
    const row = (y: number, r: number, h: number): V3[] => [[s * r - U[0] * h, y, c * r * 0.72 - U[2] * h], [s * (r + 0.07), y - (h < 0.2 ? 0.12 : 0), c * (r + 0.07) * 0.72], [s * r + U[0] * h, y, c * r * 0.72 + U[2] * h], [s * (r - 0.05), y, c * (r - 0.05) * 0.72]];
    m.add(loft([row(0.28, 1.0, w * 0.8), row(-0.45, 1.16, w), row(-len + 0.3, 1.24, w * 1.02), row(-len, 1.24, w * 0.35)], k));
  }
  m.add(strap([[[0, 0.3, 0.78], 0.4], [[0, -0.5, 0.95], 0.46], [[0, -1.25, 0.99], 0.5], [[0, -1.62, 0.97], 0.06]], 0.07, L.trim));
  m.add(strap([[[0, 0.3, 0.8], 0.32], [[0, -0.5, 0.97], 0.38], [[0, -1.2, 1.01], 0.42], [[0, -1.5, 0.99], 0.05]], 0.09, (j) => (j === 1 ? L.cloth : j === 0 ? L.clothD : L.cloth)));
  for (const y of [-0.25, -0.7, -1.12]) m.add(tube([[-0.17, y, 0.97 + (-0.25 - y) * 0.055], [0, y - 0.14, 1.07 + (-0.25 - y) * 0.055], [0.17, y, 0.97 + (-0.25 - y) * 0.055]], [0.02, 0.045, 0.02], L.trim, 4));
  // the belt, and its buckle
  m.add(hull([[0.2, 1.05, 0.76, 0.76], [0.28, 1.1, 0.8, 0.8], [0.55, 1.08, 0.8, 0.76], [0.62, 1.02, 0.74, 0.7]], 12, L.hideD));
  m.add(tube([[0, 0.42, 0.78], [0, 0.42, 0.93]], [0.32, 0.27], IRON, 8), tube([[0, 0.42, 0.9], [0, 0.42, 0.98]], [0.19, 0.12], L.trim, 6));
  if (role !== "guard") { // a pouch and a knife the length of a sword
    m.add(chisel(hull([[-0.45, 0.2, 0.12, 0.12, 0.72, 0.72], [-0.25, 0.27, 0.16, 0.16, 0.72, 0.74], [0.12, 0.2, 0.12, 0.12, 0.72, 0.72]], 6, L.hide), 0.02), box(0.52, 0.0, 0.86, 0.92, 0.12, 0.93, L.trim));
  } else for (const [x, y] of [[-0.72, 0.0], [0.7, -0.04]] as const) m.add(ball([x, y - 0.16, 0.78], 0.18, 0.2, 0.17, BONE, 6, 4), box(x - 0.1, y - 0.42, 0.76, x + 0.1, y - 0.26, 0.92, BONED), ball([x - 0.07, y - 0.15, 0.94], 0.045, 0.05, 0.03, DARK, 5, 3), ball([x + 0.07, y - 0.15, 0.94], 0.045, 0.05, 0.03, DARK, 5, 3));
  void kind;
  return m;
}

function chest(L: Look, kind: GiantKind, role: GiantRole): Low {
  const m = new Low(), skin = tones(L.skin, kind === "stone" ? 5 : 2);
  // belly and ribs, narrow at the waist, and the great shoulders
  const fat = role === "eater" ? 1.22 : 1;
  m.add(chisel(hull([[0, 0.92 * fat, 0.68 * fat, 0.6], [0.45, 1.0 * fat, 0.8 * fat, 0.66], [0.95, 1.16, 0.84 * (0.5 + fat / 2), 0.76], [1.45, 1.42, 0.86, 0.84], [1.9, 1.38, 0.74, 0.86], [2.2, 0.92, 0.56, 0.74], [2.42, 0.5, 0.5, 0.46, 0, 0.12]], 12, skin), L.rough));
  // the breast: two slabs, and the ridge between belly's halves
  for (const q of [-1, 1]) m.add(chisel(loft([[[q * 0.08, 1.18, 0.86], [q * 0.8, 1.12, 0.8], [q * 1.12, 1.5, 0.62], [q * 0.9, 1.92, 0.62], [q * 0.08, 1.9, 0.72]], [[q * 0.12, 1.26, 1.0], [q * 0.7, 1.22, 0.96], [q * 0.92, 1.5, 0.8], [q * 0.74, 1.8, 0.78], [q * 0.12, 1.78, 0.88]]].map((r) => (q > 0 ? r : [...r].reverse())) as V3[][], L.skin[2]), L.rough * 0.5));
  // a baldric from the right shoulder to the left hip
  if (role !== "eater") m.add(strap([[[-0.86, 2.06, 0.62], 0.13], [[-0.45, 1.6, 0.98], 0.15], [[0.2, 1.0, 1.02], 0.15], [[0.72, 0.35, 0.82], 0.13]], 0.06, L.hideD), tube([[-0.14, 1.32, 1.0], [-0.14, 1.32, 1.12]], [0.17, 0.12], L.trim, 6));
  if (kind === "rime") {
    // a white bear's skin over the shoulders, and hoarfrost standing in shards off them
    m.add(chisel(hull([[1.72, 1.56, 0.6, 1.02], [2.02, 1.42, 0.5, 0.98], [2.3, 0.86, 0.36, 0.76], [2.44, 0.5, 0.2, 0.5]], 12, (j, i) => L.fur[(i + j) & 1]!), 0.05));
    ruff(m, (a) => ({ p: [1.5 * Math.sin(a), 1.82, (Math.cos(a) > 0 ? 0.62 : 0.98) * Math.cos(a)], out: [Math.sin(a), -1.1, Math.cos(a) * 0.7] }), 18, 0.62, 0.2, L.fur);
    for (const q of [-1, 1]) for (const [x, z, h, r, dx] of [[1.18, -0.1, 0.95, 0.17, 0.35], [0.92, -0.34, 1.15, 0.16, 0.14], [1.36, 0.2, 0.62, 0.13, 0.5], [1.05, 0.22, 0.55, 0.11, 0.18], [0.62, -0.55, 0.8, 0.13, 0.05]] as const) m.add(spike([[q * x, 1.95, z], [q * (x + dx * 0.4), 2.1 + h * 0.5, z - 0.08], [q * (x + dx), 2.1 + h, z - 0.2]], r, L.hair[(Math.round(x * 10) + (q > 0 ? 1 : 0)) % 3]!, 5));
  } else if (kind === "stone") {
    // turf on the shoulders with heather in it, slabs of rock breaking through, and a young pine
    m.add(chisel(hull([[1.78, 1.5, 0.52, 0.96], [2.06, 1.36, 0.42, 0.92], [2.32, 0.8, 0.3, 0.7], [2.42, 0.46, 0.18, 0.46]], 12, (j, i) => L.fur[chance(i, j, 7) > 0.45 ? 0 : 1]!), 0.07));
    ruff(m, (a) => ({ p: [1.44 * Math.sin(a), 1.86, (Math.cos(a) > 0 ? 0.55 : 0.92) * Math.cos(a)], out: [Math.sin(a) * 0.5, -1.4, Math.cos(a) * 0.4] }), 16, 0.5, 0.13, [L.fur[1], L.fur[0], hx("#6a5236")]);
    const slab = (x: number, y: number, z: number, h: number, r: number, lean: number) => m.add(chisel(loft([[-1, -1], [1, -1], [1.1, 0.6], [0, 1.1], [-1, 0.7]].map(([a, b]) => [a! * r, b! * r] as const).reduce<V3[][]>((rs, [a, b]) => { rs[0]!.push([x + a, y, z + b]); rs[1]!.push([x + a * 0.85 + lean * 0.6, y + h * 0.6, z + b * 0.85]); rs[2]!.push([x + a * 0.35 + lean, y + h, z + b * 0.4]); return rs; }, [[], [], []]), L.skin[1]), 0.04));
    slab(-1.12, 1.9, -0.1, 0.85, 0.3, -0.22); slab(-0.72, 2.0, -0.45, 1.0, 0.24, -0.08); slab(1.2, 1.9, 0.12, 0.45, 0.26, 0.2); slab(0.55, 2.0, -0.62, 0.65, 0.24, 0.05);
    for (const [y, r, h] of [[2.45, 0.44, 0.62], [2.8, 0.34, 0.56], [3.12, 0.23, 0.56]] as const) m.add(chisel(hull([[y, r, r, r, 1.0, -0.32], [y + h, 0.01, 0.01, 0.01, 1.0, -0.32]], 7, (_, i) => (i & 1 ? hx("#3f6438") : hx("#345330"))), 0.03));
    m.add(tube([[1.0, 2.05, -0.32], [1.0, 2.6, -0.32]], [0.08, 0.06], OAKD, 5));
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.55 + 0.75 * chance(i, 2, 3); m.add(ball([Math.sin(a) * r * 1.1, 2.18 - (r - 0.55) * 0.3, Math.cos(a) * r * 0.5 - 0.2], 0.11, 0.09, 0.11, i % 3 ? hx("#93649a") : hx("#d8c65a"), 5, 3)); }
  } else {
    // its own mane, and a green cloak pinned with gold
    m.add(chisel(hull([[1.7, 1.56, 0.66, 1.04], [2.02, 1.42, 0.56, 1.0], [2.3, 0.88, 0.44, 0.78], [2.46, 0.52, 0.3, 0.5]], 12, (j, i) => L.fur[(i + j) & 1]!), 0.06));
    ruff(m, (a) => ({ p: [1.5 * Math.sin(a), 1.84, (Math.cos(a) > 0 ? 0.68 : 1.0) * Math.cos(a)], out: [Math.sin(a) * 0.8, -1.3, Math.cos(a) * 0.7] }), 20, 0.72, 0.19, L.fur);
    m.add(loft([[2.0, 0.92, 0.9], [1.2, 1.2, 1.08], [0.1, 1.3, 1.18], [-1.3, 1.42, 1.3]].map(([y, w, d]): V3[] => [[-w!, y!, -d! * 0.55], [-w! * 0.5, y!, -d!], [0, y! - 0.05, -d! * 0.93], [w! * 0.5, y!, -d!], [w!, y!, -d! * 0.55], [w! * 0.5, y!, -d! + 0.09], [0, y!, -d! * 0.93 + 0.09], [-w! * 0.5, y!, -d! + 0.09]]), (_, i) => (i & 1 ? L.cloth : L.clothD)));
    for (const q of [-1, 1]) m.add(tube([[q * 0.8, 2.02, 0.6], [q * 0.8, 2.02, 0.76]], [0.2, 0.13], L.trim, 7));
  }
  if (role === "trader") {
    // a pack as big as a cottage's chimney: a frame, a rolled hide, pots and a cage
    const Z = -1.55;
    m.add(box(-0.95, 0.1, Z - 0.45, 0.95, 1.7, Z + 0.45, L.hide), box(-1.0, 0.45, Z - 0.5, 1.0, 0.6, Z + 0.5, L.hideD), box(-1.0, 1.2, Z - 0.5, 1.0, 1.35, Z + 0.5, L.hideD));
    m.add(tube([[-1.25, 1.98, Z], [1.25, 1.98, Z]], [0.34, 0.34], (_, i) => (i & 1 ? L.cloth : L.fur[1]), 8), tube([[-1.05, -0.2, Z], [-1.05, 2.6, Z]], [0.07, 0.07], OAK, 5), tube([[1.05, -0.2, Z], [1.05, 2.6, Z]], [0.07, 0.07], OAK, 5));
    for (const [x, y, r, k] of [[-1.2, 0.95, 0.24, IRONL], [-1.2, 0.35, 0.18, hx("#b86f3c")], [1.22, 1.0, 0.22, hx("#b86f3c")]] as const) m.add(ball([x, y, Z + 0.05], r, r * 1.1, r, k, 7, 4));
    m.add(box(-0.4, 0.72, Z - 0.75, 0.4, 1.12, Z - 0.44, OAK));
  }
  return m;
}

function head(L: Look, kind: GiantKind): Low {
  const m = new Low(), skin = tones(L.skin, 11);
  if (kind === "elk") {
    // an elk's long face on a heavy skull, broad soft nose, ears out to the sides, and antlers like a felled oak
    m.add(chisel(hull([[-0.32, 0.34, 0.3, 0.4], [0.0, 0.46, 0.42, 0.52], [0.36, 0.5, 0.46, 0.52], [0.66, 0.4, 0.34, 0.42], [0.82, 0.18, 0.16, 0.22]], 9, skin), 0.03));
    m.add(chisel(loft([[0.3, 0.36, 0.34, 0.2], [0.62, 0.3, 0.26, 0.08], [0.95, 0.25, 0.2, -0.06], [1.22, 0.29, 0.24, -0.14], [1.4, 0.2, 0.15, -0.16]].map(([z, w, h, y]): V3[] => [[-w!, y!, z!], [-w! * 0.72, y! + h!, z! - 0.02], [w! * 0.72, y! + h!, z! - 0.02], [w!, y!, z!], [w! * 0.6, y! - h! * 0.75, z! - 0.04], [-w! * 0.6, y! - h! * 0.75, z! - 0.04]]), (j) => [L.skin[0], L.skin[2], L.skin[2], hx("#4a3a34")][j]!), 0.02));
    for (const q of [-1, 1]) {
      m.add(ball([q * 0.13, -0.1, 1.4], 0.055, 0.06, 0.04, DARK, 5, 3), ball([q * 0.36, 0.3, 0.42], 0.1, 0.08, 0.1, DARK, 6, 4), ball([q * 0.38, 0.3, 0.47], 0.065, 0.055, 0.07, L.eye, 6, 4));
      m.add(spike([[q * 0.14, 0.52, 0.52], [q * 0.34, 0.47, 0.54], [q * 0.56, 0.34, 0.36]], 0.13, L.skin[1], 4, 0.7, 0.3)); // brow
      m.add(spike([[q * 0.44, 0.42, 0.0], [q * 0.78, 0.5, -0.06], [q * 1.08, 0.38, -0.12]], 0.17, L.skin[1], 5, 0.45), spike([[q * 0.5, 0.42, 0.06], [q * 0.76, 0.48, 0.0], [q * 0.98, 0.4, -0.04]], 0.1, L.skin[2], 4, 0.4));
      const beam: V3[] = [[q * 0.24, 0.68, 0.0], [q * 0.62, 0.98, -0.12], [q * 1.15, 1.2, -0.1], [q * 1.6, 1.62, 0.02], [q * 1.72, 2.05, 0.1]];
      m.add(tube(beam, [0.13, 0.12, 0.12, 0.09, 0.01], BONE, 6));
      m.add(loft([[1.02, 1.14, 0.1], [1.35, 1.5, 0.3], [1.52, 1.85, 0.28], [1.5, 2.1, 0.06]].map(([x, y, w]): V3[] => [[q * (x! - w!), y! + w! * 0.6, -0.08], [q * x!, y!, -0.01], [q * (x! + w!), y! - w! * 0.4, 0.0], [q * x!, y!, -0.11]]), BONED));
      for (const [x, y, dx, dy, dz, l] of [[0.5, 0.88, 0.1, 0.8, 0.5, 0.6], [0.95, 1.12, -0.1, 1, 0.25, 0.7], [1.25, 1.45, -0.25, 1, 0.1, 0.72], [1.68, 1.72, 0.7, 0.6, 0.2, 0.5], [1.38, 1.36, 0.8, 0.15, 0.3, 0.55]] as const) { const d = norm([q * dx, dy, dz]); m.add(spike([[q * x, y, -0.04], [q * x + d[0] * l * 0.5, y + d[1] * l * 0.5, -0.04 + d[2] * l * 0.4], [q * x + d[0] * l, y + d[1] * l, -0.04 + d[2] * l]], 0.08, BONE, 5)); }
      m.add(tube([[q * 1.15, 1.12, -0.1], [q * 1.15, 0.86, -0.1]], [0.012, 0.012], IRON, 3), tube([[q * 1.15, 0.9, -0.14], [q * 1.15, 0.9, -0.06]], [0.13, 0.13], L.trim, 7));
    }
    ruff(m, (a) => ({ p: [0.46 * Math.sin(a), 0.42, 0.4 * Math.cos(a) - 0.12], out: [Math.sin(a) * 0.7, -0.9, Math.cos(a) * 0.8 - 0.2] }), 9, 0.8, 0.17, L.hair, Math.PI * 0.55, Math.PI * 1.45);
    return m;
  }
  // rime and stone: a small, heavy head set low, all brow, nose and jaw
  m.add(chisel(hull([[-0.3, 0.42, 0.4, 0.4], [-0.05, 0.5, 0.52, 0.5], [0.22, 0.52, 0.5, 0.54], [0.46, 0.5, 0.5, 0.52], [0.72, 0.42, 0.36, 0.46], [0.88, 0.2, 0.16, 0.24]], 10, skin), kind === "stone" ? 0.05 : 0.025));
  // the brow: one long ledge that comes down over the eyes in the middle
  m.add(chisel(loft([[-0.56, 0.44, 0.3, 0.09], [-0.32, 0.42, 0.56, 0.13], [0, 0.34, 0.66, 0.12], [0.32, 0.42, 0.56, 0.13], [0.56, 0.44, 0.3, 0.09]].map(([x, y, z, r]): V3[] => [[x!, y! - r!, z! - 0.02], [x!, y! - r! * 0.4, z! + r!], [x!, y! + r! * 0.8, z! + r! * 0.3], [x!, y! + r!, z! - 0.2], [x!, y! - r!, z! - 0.25]]), L.skin[1]), 0.015));
  // the nose: a wedge, broken once
  m.add(chisel(loft([[0.36, 0.085, 0.6], [0.16, 0.11, 0.8], [-0.04, 0.17, 0.9], [-0.12, 0.13, 0.7]].map(([y, w, z]): V3[] => [[-w!, y!, 0.46], [-w! * 0.55, y!, z! - 0.05], [0, y! + 0.01, z!], [w! * 0.55, y!, z! - 0.05], [w!, y!, 0.46]]), (j) => (j === 1 ? L.skin[2] : L.skin[0])), 0.012));
  for (const q of [-1, 1]) {
    m.add(chisel(loft([[0.16, 0.06, 0.52], [0.36, 0.05, 0.5], [0.54, 0.06, 0.26]].map(([x, y, z]): V3[] => { const s: V3[] = [[q * x!, y! - 0.12, z!], [q * x!, y!, z! + 0.1], [q * x!, y! + 0.09, z! + 0.02], [q * x!, y!, z! - 0.15]]; return s; }), L.skin[2]), 0.01)); // cheekbone
    m.add(ball([q * 0.25, 0.23, 0.47], 0.14, 0.09, 0.09, DARK, 6, 4), ball([q * 0.25, 0.22, 0.52], 0.075, 0.048, 0.06, L.eye, 6, 4));
    m.add(spike([[q * 0.48, 0.16, -0.02], [q * 0.72, 0.24, -0.1], [q * 0.92, 0.42, -0.2]], 0.15, L.skin[0], 5, 0.5, 0.05)); // ear
    m.add(tube([[q * 0.66, 0.1, -0.02], [q * 0.66, -0.06, -0.02]], [0.05, 0.05], L.trim, 5));
  }
  if (kind === "rime") {
    // hair of ice, swept back and up; a circlet
    for (let i = 0; i < 13; i++) { const a = (i / 12 - 0.5) * 3.6, s = Math.sin(a), c = Math.cos(a), l = 0.72 + 0.4 * chance(i, 1, 9); m.add(spike([[s * 0.44, 0.58 + (i & 1) * 0.12, -c * 0.38 + 0.1], [s * 0.62, 0.8 + (i & 1) * 0.16, -c * 0.62], [s * 0.74, 0.62 + l * 0.55 - Math.abs(s) * 0.45, -c * (0.62 + l * 0.55)]], 0.19, L.hair[i % 3]!, 5, 0.75)); }
    m.add(hull([[0.6, 0.48, 0.47, 0.5], [0.72, 0.46, 0.44, 0.48]], 10, L.trim), tube([[0, 0.66, 0.42], [0, 0.66, 0.54]], [0.1, 0.05], lit(hx("#7fd6f2")), 5));
  } else {
    // a cap of moss with a birch sapling, stone knots on the skull
    m.add(chisel(hull([[0.56, 0.5, 0.34, 0.56], [0.74, 0.48, 0.32, 0.52], [0.92, 0.26, 0.2, 0.3], [1.0, 0.1, 0.08, 0.1]], 10, (j, i) => L.hair[(i * 2 + j) % 3]!), 0.05));
    ruff(m, (a) => ({ p: [0.48 * Math.sin(a), 0.62, 0.46 * Math.cos(a) - 0.05], out: [Math.sin(a) * 0.45, -1.2, Math.cos(a) * 0.45] }), 9, 0.75, 0.13, L.hair, Math.PI * 0.5, Math.PI * 1.5);
    m.add(tube([[0.12, 0.9, -0.05], [0.16, 1.3, -0.08], [0.1, 1.7, -0.05]], [0.045, 0.035, 0.015], hx("#e6e2d6"), 5));
    for (const [x, y, z, r] of [[0.02, 1.5, 0.05, 0.2], [0.28, 1.45, -0.14, 0.17], [0.1, 1.76, -0.06, 0.18]] as const) m.add(chisel(ball([x, y, z], r, r * 0.9, r, hx("#9ab04a"), 6, 4), 0.03));
  }
  return m;
}

/** the jaw and what hangs on it: it opens about its joint, under the ears */
function jaw(L: Look, kind: GiantKind): Low {
  const m = new Low();
  if (kind === "elk") {
    m.add(chisel(loft([[-0.1, 0.32, 0.12, -0.1], [0.4, 0.22, 0.1, -0.16], [0.85, 0.18, 0.09, -0.26], [1.08, 0.12, 0.05, -0.28]].map(([z, w, h, y]): V3[] => [[-w!, y! + h!, z!], [w!, y! + h!, z!], [w! * 0.7, y! - h!, z!], [-w! * 0.7, y! - h!, z!]]), L.skin[1]), 0.02));
    for (const [x, z, l, r] of [[0, 0.62, 1.0, 0.19], [-0.17, 0.4, 0.85, 0.17], [0.17, 0.4, 0.85, 0.17], [0, 0.22, 1.1, 0.2], [-0.24, 0.12, 0.8, 0.16], [0.24, 0.12, 0.8, 0.16]] as const) m.add(spike([[x, -0.2, z], [x * 1.1, -0.25 - l * 0.55, z + 0.06], [x * 0.8, -0.25 - l, z]], r, L.hair[(Math.round(z * 10)) % 3]!, 5, 0.8));
    m.add(tube([[0, -0.98, 0.62], [0, -1.1, 0.62]], [0.09, 0.09], L.trim, 6));
    return m;
  }
  m.add(chisel(loft([[-0.22, 0.42, 0.16, -0.06], [0.12, 0.42, 0.2, -0.14], [0.36, 0.32, 0.2, -0.17], [0.5, 0.2, 0.14, -0.16]].map(([z, w, h, y]): V3[] => [[-w!, y! + h!, z!], [w!, y! + h!, z!], [w! * 0.82, y! - h!, z!], [-w! * 0.82, y! - h!, z!]]), (j) => (j === 2 ? L.skin[2] : L.skin[1])), 0.02));
  m.add(box(-0.2, 0.0, 0.42, 0.2, 0.035, 0.535, DARK));
  for (const q of [-1, 1]) m.add(spike([[q * 0.17, -0.05, 0.5], [q * 0.19, 0.1, 0.55], [q * 0.2, 0.22, 0.53]], 0.055, BONE, 4)); // tusks
  // the beard: icicles, or roots and moss
  const n = kind === "rime" ? 13 : 15;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1) - 0.5) * 2, a = u * 1.5, x = Math.sin(a) * 0.38, z = 0.12 + Math.cos(a) * 0.34, l = (kind === "rime" ? 1.25 : 1.15) * (1 - Math.abs(u) * 0.55) * (0.8 + 0.4 * chance(i, 3, 5));
    const bend = kind === "stone" ? (chance(i, 8, 1) - 0.5) * 0.3 : 0;
    m.add(spike([[x, -0.12, z], [x * 1.15 + bend, -0.2 - l * 0.5, z + 0.14], [x * 0.8 - bend, -0.22 - l, z + 0.1]], kind === "rime" ? 0.14 : 0.1, kind === "rime" ? L.hair[i % 3]! : i % 3 === 0 ? L.hair[1] : i % 3 === 1 ? hx("#5f4730") : hx("#735a3e"), kind === "rime" ? 5 : 4, 0.85));
  }
  for (const q of [-1, 1]) m.add(spike([[q * 0.04, 0.1, 0.56], [q * 0.26, 0.0, 0.54], [q * 0.42, -0.36, 0.42]], 0.1, kind === "rime" ? L.hair[0] : L.hair[2], 5, 0.8)); // moustache
  return m;
}

/** the right side (−x): the other is its mirror image */
function arm(L: Look, kind: GiantKind): Low {
  const m = new Low(), skin = tones(L.skin, 21), [ex, ey] = J.fore;
  m.add(chisel(hull([[0.34, 0.24, 0.24, 0.24, 0.05], [0.16, 0.44, 0.44, 0.44, -0.04], [-0.3, 0.46, 0.44, 0.44, -0.06], [-0.8, 0.38, 0.38, 0.36, -0.1], [ey, 0.32, 0.3, 0.32, -ex], [ey - 0.16, 0.2, 0.2, 0.2, -ex]], 8, skin), L.rough * 0.7));
  if (kind !== "stone") for (const y of [-0.62, -0.78]) m.add(hull([[y, 0.44, 0.44, 0.42, -0.09], [y - 0.1, 0.43, 0.43, 0.41, -0.09]], 8, L.trim));
  else m.add(chisel(hull([[0.44, 0.2, 0.2, 0.2, 0], [0.22, 0.5, 0.46, 0.46, -0.08], [-0.05, 0.5, 0.48, 0.48, -0.12]], 7, L.skin[1]), 0.07));
  return m;
}
function fore(L: Look, kind: GiantKind): Low {
  const m = new Low(), skin = tones(L.skin, 31);
  m.add(chisel(hull([[0.2, 0.22, 0.2, 0.24], [0.02, 0.34, 0.32, 0.34], [-0.35, 0.42, 0.4, 0.4, -0.02, 0.04], [-0.95, 0.3, 0.28, 0.28, 0, 0.08], [-1.2, 0.24, 0.24, 0.22, 0, 0.1]], 8, skin), L.rough * 0.6));
  // a bracer of hide laced with rope, fur (or moss) at its top
  m.add(chisel(hull([[-0.42, 0.46, 0.45, 0.43, 0, 0.05], [-0.95, 0.35, 0.34, 0.32, 0, 0.08], [-1.1, 0.31, 0.3, 0.29, 0, 0.09]], 8, L.hide), 0.015));
  for (const y of [-0.55, -0.72, -0.89]) m.add(hull([[y, 0.46 + (y + 0.55) * 0.24, 0.45 + (y + 0.55) * 0.24, 0.42 + (y + 0.55) * 0.22, 0, 0.06], [y - 0.06, 0.45 + (y + 0.55) * 0.24, 0.44 + (y + 0.55) * 0.24, 0.41 + (y + 0.55) * 0.22, 0, 0.06]], 8, L.hideD));
  ruff(m, (a) => ({ p: [0.4 * Math.sin(a), -0.4, 0.05 + 0.4 * Math.cos(a)], out: [Math.sin(a) * 0.8, 0.9, Math.cos(a) * 0.8] }), 8, 0.32, 0.14, L.fur);
  // the hand: a palm, four fingers half closed, a thumb
  m.add(chisel(hull([[-1.12, 0.2, 0.24, 0.24, 0, 0.1], [-1.34, 0.2, 0.36, 0.32, 0, 0.12], [-1.66, 0.18, 0.36, 0.32, 0.03, 0.12], [-1.74, 0.12, 0.3, 0.26, 0.04, 0.12]], 8, L.skin[0]), 0.02));
  for (let i = 0; i < 4; i++) { const z = 0.38 - i * 0.18; m.add(tube([[0.0, -1.62, z], [-0.02, -1.92, z], [0.16, -2.08, z], [0.28, -1.98, z]], [0.1, 0.1, 0.085, 0.05], i & 1 ? L.skin[0] : L.skin[1], 5), ball([0.29, -1.97, z], 0.05, 0.07, 0.05, L.nail, 4, 3)); }
  m.add(tube([[0.1, -1.36, 0.36], [0.24, -1.62, 0.5], [0.34, -1.82, 0.42]], [0.11, 0.1, 0.05], L.skin[2], 5));
  void kind;
  return m;
}
/** what the right hand holds, in the forearm's own frame: a club made of a tree, a staff, a drinking horn */
export function held(kind: GiantKind, role: GiantRole): Low | null {
  const m = new Low(), L = LOOKS[kind], at: V3 = [0.16, -1.82, 0.12];
  if (role === "guard") {
    // a trunk with the stubs of its boughs on it, shod with iron, going out forward from the fist
    m.add(chisel(tube([[at[0], at[1], -0.9], [at[0], at[1], 0.6], [at[0], at[1] + 0.05, 2.0], [at[0], at[1] + 0.12, 3.4], [at[0], at[1] + 0.12, 3.7]], [0.13, 0.17, 0.27, 0.42, 0.26], (_, i) => (i & 1 ? OAK : OAKD), 8), 0.03));
    for (const z of [2.3, 3.0]) m.add(tube([[at[0], at[1] + 0.07, z], [at[0], at[1] + 0.09, z + 0.16]], [0.36 + (z - 2.3) * 0.12, 0.38 + (z - 2.3) * 0.12], IRON, 8));
    for (let i = 0; i < 8; i++) { const a = i * 2.2, z = 2.65 + (i % 3) * 0.32; m.add(spike([[at[0] + Math.cos(a) * 0.3, at[1] + 0.1 + Math.sin(a) * 0.3, z], [at[0] + Math.cos(a) * 0.5, at[1] + 0.1 + Math.sin(a) * 0.5, z], [at[0] + Math.cos(a) * 0.72, at[1] + 0.1 + Math.sin(a) * 0.72, z]], 0.09, IRONL, 4)); }
  } else if (role === "trader") {
    m.add(chisel(tube([[at[0], at[1], -2.4], [at[0], at[1], 0], [at[0], at[1], 2.4]], [0.1, 0.12, 0.1], OAK, 6), 0.02), tube([[at[0], at[1], 2.35], [at[0], at[1], 2.6]], [0.18, 0.15], L.trim, 6));
  } else if (role === "eater") {
    m.add(tube([[at[0], at[1] - 0.35, -0.6], [at[0], at[1] - 0.1, 0.1], [at[0], at[1] + 0.35, 0.7], [at[0], at[1] + 1.0, 1.0]], [0.03, 0.14, 0.24, 0.34], (j) => (j === 2 ? BONE : BONED), 8), tube([[at[0], at[1] + 0.92, 0.97], [at[0], at[1] + 1.1, 1.04]], [0.37, 0.37], L.trim, 8));
  } else return null;
  return m;
}
function leg(L: Look, kind: GiantKind): Low {
  const [kx, ky, kz] = J.shin; void kind;
  return chisel(hull([[0.2, 0.42, 0.46, 0.46], [-0.15, 0.55, 0.56, 0.56], [-0.7, 0.5, 0.52, 0.5, 0, 0.02], [ky, 0.36, 0.38, 0.36, -kx, kz], [ky - 0.18, 0.22, 0.24, 0.22, -kx, kz]], 8, tones(L.skin, 41)), L.rough * 0.7);
}
function shin(L: Look, kind: GiantKind): Low {
  const m = new Low(), B = -1.34; // (the ground, from the knee)
  m.add(chisel(hull([[0.24, 0.24, 0.3, 0.2], [0.05, 0.38, 0.42, 0.36], [-0.4, 0.44, 0.38, 0.48, 0, -0.03], [-1.0, 0.3, 0.3, 0.3], [B + 0.1, 0.32, 0.34, 0.32]], 8, tones(L.skin, 51)), L.rough * 0.7));
  // wrapped in hide, cross-gartered, with fur over the top
  m.add(chisel(hull([[-0.34, 0.49, 0.44, 0.52, 0, -0.03], [-0.95, 0.38, 0.38, 0.38], [B + 0.12, 0.4, 0.42, 0.38]], 8, L.hide), 0.02));
  for (const y of [-0.5, -0.72, -0.94]) m.add(hull([[y, 0.5 + (y + 0.5) * 0.2, 0.46 + (y + 0.5) * 0.12, 0.52 + (y + 0.5) * 0.25, 0, -0.02], [y - 0.07, 0.49 + (y + 0.5) * 0.2, 0.45 + (y + 0.5) * 0.12, 0.51 + (y + 0.5) * 0.25, 0, -0.02]], 8, L.hideD));
  ruff(m, (a) => ({ p: [0.45 * Math.sin(a), -0.3, 0.45 * Math.cos(a)], out: [Math.sin(a), -0.7, Math.cos(a)] }), 10, 0.42, 0.17, L.fur);
  // the foot: bare toes out of the wrapping, or a cloven hoof
  m.add(chisel(loft([[-0.42, 0.24, 0.2], [-0.1, 0.36, 0.36], [0.4, 0.4, 0.3], [0.72, 0.42, 0.2]].map(([z, w, h]): V3[] => [[-w!, B, z!], [w!, B, z!], [w! * 0.8, B + h!, z!], [-w! * 0.8, B + h!, z!]]), kind === "elk" ? L.hideD : L.hide), 0.02));
  if (kind === "elk") for (const q of [-1, 1]) m.add(chisel(loft([[0.6, 0.2, 0.32], [0.98, 0.18, 0.24], [1.2, 0.08, 0.08]].map(([z, w, h]): V3[] => [[q * 0.22 - w!, B, z!], [q * 0.22 + w!, B, z!], [q * 0.22 + w! * 0.7, B + h!, z!], [q * 0.22 - w! * 0.7, B + h!, z!]]), L.nail), 0.01));
  else for (let i = 0; i < 4; i++) { const x = -0.3 + i * 0.2; m.add(chisel(box(x - 0.09, B, 0.62, x + 0.09, B + 0.18, 0.96 - Math.abs(i - 1.2) * 0.05, i & 1 ? L.skin[0] : L.skin[2]), 0.012), box(x - 0.055, B + 0.1, 0.86, x + 0.055, B + 0.185, 0.975 - Math.abs(i - 1.2) * 0.05, L.nail)); }
  return m;
}

export type Giant = Record<Piece, Low> & { held: Low | null };
/** all the pieces of a giant */
export function giant(kind: GiantKind, role: GiantRole): Giant {
  const L = LOOKS[kind], A = arm(L, kind), F = fore(L, kind), G = leg(L, kind), S = shin(L, kind);
  // (made for the right side, −x)
  const mir = (m: Low) => m.mirrored();
  return { hips: hips(L, kind, role), chest: chest(L, kind, role), head: head(L, kind), jaw: jaw(L, kind), armR: A, armL: mir(A), foreR: F, foreL: mir(F), legR: G, legL: mir(G), shinR: S, shinL: mir(S), held: held(kind, role) };
}

// ── how it stands ──
/** each piece's turn at its joint: about x (+ tips its top forward), y (+ turns to its left) and z (+ leans to its right), and how far the hips are moved */
export type Pose = Partial<Record<Piece, readonly [number, number, number]>> & { shift?: readonly [number, number, number] };
type M3 = [number, number, number, number, number, number, number, number, number];
/** a piece's place: a turn (rows) and a move */
export type Set3 = { m: M3; t: V3 };
const mul = (a: M3, b: M3): M3 => { const o = [] as unknown as M3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!; return o; };
const turn = ([x, y, z]: readonly [number, number, number]): M3 => {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return mul([cy, 0, sy, 0, 1, 0, -sy, 0, cy], mul([1, 0, 0, 0, cx, -sx, 0, sx, cx], [cz, -sz, 0, sz, cz, 0, 0, 0, 1]));
};
export const apply = (s: Set3, p: readonly number[]): V3 => [s.m[0] * p[0]! + s.m[1] * p[1]! + s.m[2] * p[2]! + s.t[0], s.m[3] * p[0]! + s.m[4] * p[1]! + s.m[5] * p[2]! + s.t[1], s.m[6] * p[0]! + s.m[7] * p[1]! + s.m[8] * p[2]! + s.t[2]];
const HANGS: Record<Piece, [Piece | null, V3]> = {
  hips: [null, [...J.hips]], chest: ["hips", [...J.chest]], head: ["chest", [...J.head]], jaw: ["head", [...J.jaw]],
  armL: ["chest", [...J.arm]], armR: ["chest", [-J.arm[0], J.arm[1], J.arm[2]]], foreL: ["armL", [...J.fore]], foreR: ["armR", [-J.fore[0], J.fore[1], J.fore[2]]],
  legL: ["hips", [...J.leg]], legR: ["hips", [-J.leg[0], J.leg[1], J.leg[2]]], shinL: ["legL", [...J.shin]], shinR: ["legR", [-J.shin[0], J.shin[1], J.shin[2]]],
};
/** where each piece goes, for a giant standing at `at`, turned `yaw`, `size` times as big */
export function posed(p: Pose, at: V3 = [0, 0, 0], yaw = 0, size = 1): Record<Piece, Set3> {
  const out = {} as Record<Piece, Set3>, S: M3 = [size, 0, 0, 0, size, 0, 0, 0, size];
  for (const k of PIECES) {
    const [on, j] = HANGS[k], r = p[k] ?? [0, 0, 0];
    if (!on) { const base: Set3 = { m: mul(turn([0, yaw, 0]), S), t: at }, d = p.shift ?? [0, 0, 0]; out[k] = { m: mul(base.m, turn(r)), t: apply(base, [j[0] + d[0], j[1] + d[1], j[2] + d[2]]) }; }
    else { const o = out[on]; out[k] = { m: mul(o.m, turn(r)), t: apply(o, j) }; }
  }
  return out;
}
void clamp; void shade;
