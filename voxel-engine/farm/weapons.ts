/**
 * The weapons' models (game/arms.ts has what they do), by id: hard flat planes and few of them, like the people and their armor.
 *
 * Tool space, as farm/tools.ts has it: metres, the grip at the origin, the handle along +y, the working side toward +z. A sword
 * lies flat, its edges at its sides (±x); a knife has its one edge toward +x; what chops has its edge toward +z, and a
 * long thing for both hands is held at the origin by the right and further up by the left.
 *
 * A model is made of a few parts: `blade` (a bevel to each edge and a hollow down the middle), `knife`, `bit` (an axe's
 * blade), `haft`, `wrap` (leather or cord wound on), `bands`, `stave` (a bow's limb). A new weapon is a line or two in `MODELS`.
 */
import { ball, box, hx, Low, loft, mix, ring, shade, tube, type RGB, type V3 } from "./lowmesh";

const STEEL = hx("#8f9ba4"), BRIGHT = hx("#d3dce1"), DARK = hx("#66727b"), IRON = hx("#4d555c"), IROND = hx("#363c42");
const GOLD = hx("#cf9d3f"), GOLDD = hx("#94692a"), BRONZE = hx("#a8713a"), SILVER = hx("#c3d3d5");
const LEATHER = hx("#6d4329"), LEATHERD = hx("#452a1a"), CORD = hx("#b39a6b"), HIDE = hx("#8f6a42");
const ASH = hx("#b98f5d"), ASHD = hx("#94703f"), OAK = hx("#6f4c2f"), OAKD = hx("#4f3521"), YEW = hx("#9a5e2e"), PALE = hx("#d9cba6"), BARK = hx("#54402f");
const TEAL = hx("#1f7a72"), TEALD = hx("#15534f"), RED = hx("#a5302a"), GREEN = hx("#3f6b3a");
const FLINT = hx("#4b4f58"), FLINTL = hx("#747a86"), BONE = hx("#e5dabd"), BONED = hx("#b9a986"), HORN = hx("#3a2c24"), RUST = hx("#8a5233"), OLD = hx("#6a7274"), OLDL = hx("#98a3a2");
const ROCK = hx("#6b6761"), ROCKL = hx("#8a857c"), ROCKD = hx("#514e4a"), GLOW = hx("#d8452b"), MOSS = hx("#5f7a3a"), ICE = hx("#bfe0ea"), ICED = hx("#86b4c8");

type Tone = { edge: RGB; flat: RGB; hollow: RGB };
const NEW: Tone = { edge: BRIGHT, flat: STEEL, hollow: DARK }, AGED: Tone = { edge: OLDL, flat: OLD, hollow: RUST }, BLACK: Tone = { edge: hx("#aab4ba"), flat: IRON, hollow: IROND }, WAVED: Tone = { edge: hx("#dde6e8"), flat: hx("#7d8d97"), hollow: hx("#a9b8bf") };

/** a double-edged blade up from `y0`: [height over it, half its width, how far it leans aside] from the guard to the point */
function blade(y0: number, rows: readonly (readonly [number, number, number?])[], t: number, c: Tone, fuller = 0.75): Low {
  const last = rows.length - 1, top = rows[last]![0];
  return loft(rows.map(([y, w, x = 0], j): V3[] => {
    const k = j === last ? 0.12 : 1 - 0.35 * (y / top), T = t * k, h = y / top < fuller ? 0.35 : 1.05, Y = y0 + y;
    return [[x - w, Y, 0], [x - w * 0.52, Y, T], [x, Y, T * h], [x + w * 0.52, Y, T], [x + w, Y, 0], [x + w * 0.52, Y, -T], [x, Y, -T * h], [x - w * 0.52, Y, -T]];
  }), (r, s) => (s === 0 || s === 3 || s === 4 || s === 7 ? (s === 0 || s === 4 ? c.edge : mix(c.edge, c.flat, 0.25)) : rows[Math.min(last, r + 1)]![0] / top > fuller + 0.02 ? (s === 1 || s === 5 ? c.flat : shade(c.flat, 1.14)) : s === 1 || s === 5 ? c.hollow : shade(c.hollow, 1.15)));
}
/** a knife: a thick straight back toward −x and one edge toward +x: [height, where its back is, where its edge is] */
function knife(y0: number, rows: readonly (readonly [number, number, number])[], t: number, c: Tone): Low {
  return loft(rows.map(([y, b, e], j): V3[] => { const T = j === rows.length - 1 ? t * 0.15 : t, m = b + (e - b) * 0.5, Y = y0 + y; return [[b, Y, T], [m, Y, T * 0.8], [e, Y, 0], [m, Y, -T * 0.8], [b, Y, -T]]; }),
    (_r, s) => (s === 1 || s === 2 ? (s === 1 ? c.edge : mix(c.edge, c.flat, 0.25)) : s === 4 ? c.hollow : s === 0 ? c.flat : shade(c.flat, 1.12)));
}
/** an axe's blade toward `way` (1: +z, −1: the other side): at the haft it is `root` high (from, to), its edge goes from `edge[0]` up to `edge[1]`, bowed out by `bow`; it starts at `z0` and its edge is at `z1` */
function bit(root: readonly [number, number], edge: readonly [number, number], z0: number, z1: number, bow: number, t: number, c: Tone, way = 1, tips = 0): Low {
  const N = 6, rings: V3[][] = [];
  for (let j = 0; j <= N; j++) {
    const q = j / N, yr = root[0] + (root[1] - root[0]) * q, ye = edge[0] + (edge[1] - edge[0]) * q, e = z1 + bow * Math.sin(Math.PI * q) - bow * 0.2 - tips * (q > 0.99 || q < 0.01 ? 1 : 0), m = z0 + (e - z0) * 0.7, k = Math.pow(0.7, 1.6), ym = yr + (ye - yr) * k, T = t * (j === 0 || j === N ? 0.55 : 1);
    rings.push([[-T, yr, z0 * way], [-T * 0.62, ym, m * way], [0, ye, e * way], [T * 0.62, ym, m * way], [T, yr, z0 * way]]);
  }
  return loft(rings, (r, s) => (s === 1 || s === 2 ? (r % 2 ? c.edge : shade(c.edge, 0.94)) : r % 2 ? c.flat : shade(c.flat, 1.12)));
}
/** a wooden (or iron) shaft, eight-sided, from y0 to y1 */
const haft = (y0: number, y1: number, r: number, k: RGB, r1 = r, bend = 0): Low => { const n = 4; return loft(Array.from({ length: n + 1 }, (_, j) => { const q = j / n; return ring(6, y0 + (y1 - y0) * q, r + (r1 - r) * q, r * 1.15 + (r1 - r) * q, undefined, 2, 0, bend * Math.sin(Math.PI * q)); }), (j, s) => ((s + j) % 3 === 0 ? shade(k, 0.86) : s % 2 ? k : shade(k, 1.1))); };
/** strips wound round it from y0 to y1, `n` turns in two colours */
const wrap = (y0: number, y1: number, r: number, n: number, a: RGB, b: RGB): Low => { const h = (y1 - y0) / n, m = new Low(); for (let i = 0; i < n; i++) { const y = y0 + i * h; m.add(loft([ring(6, y, r * 1.02, r * 1.16), ring(6, y + h * 0.5, r * 1.16, r * 1.32), ring(6, y + h * 0.98, r * 1.04, r * 1.18)], i % 2 ? a : b)); } return m; };
/** a ring of metal */
const band = (y: number, h: number, r: number, k: RGB, r2 = r): Low => loft([ring(6, y, r * 0.94, r * 1.08), ring(6, y + h * 0.25, r, r * 1.15), ring(6, y + h * 0.75, r2, r2 * 1.15), ring(6, y + h, r2 * 0.94, r2 * 1.08)], (j, s) => (s % 2 ? k : shade(k, 1.18 - j * 0.05)));
/** a bar across (a guard): its middle at y, `w` out to each side, bowed up (or down) at its ends */
const bar = (y: number, w: number, h: number, d: number, k: RGB, bow = 0, end = 0.8): Low => loft([-1, -0.55, 0, 0.55, 1].map((q): V3[] => { const s = Math.abs(q) === 1 ? end : 1, Y = y + bow * q * q, x = q * w; return [[x, Y - h * s, 0], [x, Y - h * 0.3 * s, d * s], [x, Y + h * 0.5 * s, d * 0.8 * s], [x, Y + h * s, 0], [x, Y + h * 0.5 * s, -d * 0.8 * s], [x, Y - h * 0.3 * s, -d * s]]; }), (j, s) => (s === 1 || s === 4 ? shade(k, 1.18) : j % 2 ? k : shade(k, 0.88)));
/** a stone: a ball knocked about */
const stone = (c: V3, rx: number, ry: number, rz: number, cs: readonly RGB[], seed = 1, n = 7, m = 5): Low => { return ball(c, rx, ry, rz, (j, s) => cs[(j * 3 + s * 5 + seed) % cs.length]!, n, m).move((p) => { const h = Math.sin(p[0] * 91 + p[1] * 57 + p[2] * 133 + seed) * 0.5; return [c[0] + (p[0] - c[0]) * (1 + h * 0.16), c[1] + (p[1] - c[1]) * (1 + h * 0.12), c[2] + (p[2] - c[2]) * (1 + h * 0.14)]; }); };
const spike = (a: V3, b: V3, r: number, k: RGB, n = 4): Low => tube([a, b], [r, 0.0015], (_j, s) => (s % 2 ? k : shade(k, 1.2)), n);
/** marks cut and filled along a blade's hollow, on both sides: a stave and a twig or two each */
const marks = (y0: number, n: number, step: number, z: number, k: RGB, s = 1): Low => { const m = new Low(); for (let i = 0; i < n; i++) for (const q of [-1, 1]) { const y = y0 + i * step, Z = q * z, B = (x0: number, a: number, x1: number, b: number) => { const w = 0.0024 * s; m.add(loft([[[x0 - w, a, Z - 0.0012], [x0 + w, a, Z - 0.0012], [x0 + w, a, Z + 0.0012], [x0 - w, a, Z + 0.0012]], [[x1 - w, b, Z - 0.0012], [x1 + w, b, Z - 0.0012], [x1 + w, b, Z + 0.0012], [x1 - w, b, Z + 0.0012]]], k)); }; B(-0.003 * s, y, -0.003 * s, y + 0.03 * s); B(-0.003 * s, y + (i % 2 ? 0.03 : 0.014) * s, 0.007 * s, y + (i % 3 ? 0.02 : 0.026) * s); if (i % 3 === 0) B(-0.003 * s, y + 0.004 * s, 0.007 * s, y + 0.012 * s); } return m; };
/** the end of a sword's grip: flat bars with lobes on them */
const lobes = (y: number, w: number, k: RGB, k2: RGB, n = 3): Low => { const m = new Low().add(bar(y, w, 0.011, 0.018, k)); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * ((w * 1.7) / n), big = i === (n - 1) / 2 ? 1.35 : 1; m.add(ball([x, y - 0.014 * big, 0], (w * 0.86) / n, 0.02 * big, 0.016, (j, s) => (s % 2 ? k2 : shade(k2, 1.2)), 6, 4)); } return m; };

/** a bow: how long a limb is, how far it bends away from the archer (+z is ahead) and how far its tip flicks back again, how thick it is */
type BowShape = { limb: number; bend: number; flick: number; r: number; /** how flat its limbs are */ wide: number; k: RGB; k2: RGB; tip: RGB; grip: RGB; dress?: RGB };
export const BOWS: Record<string, BowShape> = {
  "hunting-bow": { limb: 0.5, bend: 0.1, flick: 0.3, r: 0.014, wide: 1.15, k: OAK, k2: ASHD, tip: HORN, grip: LEATHER },
  longbow: { limb: 0.74, bend: 0.16, flick: 0, r: 0.017, wide: 1, k: YEW, k2: PALE, tip: HORN, grip: LEATHERD, dress: RED },
  "horn-bow": { limb: 0.4, bend: 0.17, flick: 1.1, r: 0.017, wide: 1.5, k: HORN, k2: hx("#7a5136"), tip: BONE, grip: RED, dress: GOLD },
  "elf-bow": { limb: 0.56, bend: 0.2, flick: 0.8, r: 0.0125, wide: 1.4, k: PALE, k2: GREEN, tip: SILVER, grip: TEALD, dress: SILVER },
  "watch-bow": { limb: 0.62, bend: 0.13, flick: 0.45, r: 0.016, wide: 1.9, k: ASHD, k2: ASH, tip: IRON, grip: LEATHERD, dress: TEAL },
};
const limbZ = (b: BowShape, q: number) => 0.02 + b.bend * q * q - b.flick * Math.max(0, q - 0.85);
/** where the string is tied (tool space) */
export const bowTips = (id: string): [V3, V3] | null => { const b = BOWS[id]; return b ? [[0, 0.06 + b.limb, limbZ(b, 1)], [0, -0.06 - b.limb, limbZ(b, 1)]] : null; };
function bow(id: string): Low {
  const b = BOWS[id]!, m = new Low(), N = 9;
  m.add(loft([ring(6, -0.065, 0.017, 0.02, 0.02, 2, 0, 0.012), ring(6, -0.02, 0.021, 0.024), ring(6, 0.02, 0.021, 0.024), ring(6, 0.065, 0.017, 0.02, 0.02, 2, 0, 0.012)], (_j, s) => (s % 2 ? b.grip : shade(b.grip, 1.2))));
  for (const s of [1, -1]) {
    m.add(loft(Array.from({ length: N + 1 }, (_, i): V3[] => { const q = i / N, y = s * (0.055 + q * (b.limb + 0.005)), z = limbZ(b, q), w = b.r * b.wide * (1 - q * q * 0.6) * (i === 0 ? 0.8 : 1), d = b.r * (1 - q * 0.45); return [[-w, y, z - d * 0.5], [-w * 0.6, y, z + d], [w * 0.6, y, z + d], [w, y, z - d * 0.5], [0, y, z - d]]; }),
      (r, f) => (r >= N - 1 ? b.tip : f === 1 ? b.k2 : f === 0 || f === 2 ? shade(b.k, 1.18) : b.k)));
    const y = s * (0.06 + b.limb * 0.97), z = limbZ(b, 0.97); m.add(spike([0, y, z], [0, y + s * 0.045, z + (b.flick > 0.5 ? 0.03 : 0.008)], b.r * 0.8, b.tip));
    if (b.dress) for (const q of [0.1, 0.62]) { const yy = s * (0.06 + q * b.limb), zz = limbZ(b, q), w = b.r * b.wide * (1 - q * q * 0.6) * 1.12; m.add(loft([-0.011, 0.011].map((o): V3[] => [[-w, yy + o, zz - b.r], [-w, yy + o, zz + b.r * 1.05], [w, yy + o, zz + b.r * 1.05], [w, yy + o, zz - b.r]]), b.dress)); }
  }
  return m;
}

/** a sword's blade: where it starts, how long and how wide it is (its scabbard is made to it: farm/slung.ts) */
export const SHEATHED: Record<string, { y0: number; len: number; w: number; /** from its back (−x) to its edge */ off?: number }> = {
  "arming-sword": { y0: 0.082, len: 0.71, w: 0.031 }, longsword: { y0: 0.085, len: 0.96, w: 0.033 }, "barrow-sword": { y0: 0.072, len: 0.78, w: 0.036 },
  "hewing-sword": { y0: 0.07, len: 0.72, w: 0.034 }, "grave-sword": { y0: 0.075, len: 0.74, w: 0.034 }, "river-sword": { y0: 0.075, len: 0.75, w: 0.034 }, "ring-sword": { y0: 0.078, len: 0.8, w: 0.037 },
  "flint-knife": { y0: 0.06, len: 0.17, w: 0.026 }, seax: { y0: 0.065, len: 0.3, w: 0.026 }, "war-seax": { y0: 0.075, len: 0.5, w: 0.029 }, "smiths-seax": { y0: 0.07, len: 0.4, w: 0.028 },
};
/** a two-handed axe's or hammer's haft, wound where the hands go */
const long = (y0: number, y1: number, k: RGB, a: RGB, b: RGB, r = 0.018): Low => haft(y0, y1, r, k).add(wrap(-0.1, 0.1, r * 1.12, 6, a, b), wrap(0.26, 0.44, r * 1.12, 5, a, b), band(y0 - 0.02, 0.05, r * 1.35, IRON));

const MODELS: Record<string, () => Low> = {
  // ── swords ──
  "arming-sword": () => new Low().add(haft(-0.115, 0.06, 0.0145, LEATHERD), wrap(-0.11, 0.055, 0.0155, 6, LEATHER, LEATHERD), bar(-0.128, 0.034, 0.018, 0.02, GOLDD, 0, 0.6), ball([0, -0.142, 0], 0.024, 0.02, 0.019, (_j, s) => (s % 2 ? GOLD : shade(GOLD, 1.2)), 6, 4),
    bar(0.068, 0.088, 0.014, 0.019, GOLD, 0.012), blade(0.082, [[0, 0.031], [0.4, 0.029], [0.58, 0.025], [0.66, 0.017], [0.71, 0.001]], 0.0085, NEW)),
  longsword: () => new Low().add(haft(-0.215, 0.06, 0.015, LEATHERD), wrap(-0.21, 0.055, 0.0158, 9, TEALD, LEATHERD), band(-0.09, 0.018, 0.0205, STEEL), ball([0, -0.24, 0], 0.031, 0.03, 0.02, (_j, s) => (s % 2 ? STEEL : BRIGHT), 8, 4), ball([0, -0.24, 0], 0.012, 0.012, 0.0235, GOLD, 6, 4),
    bar(0.07, 0.135, 0.014, 0.018, STEEL, 0.03, 1.25), blade(0.085, [[0, 0.033], [0.12, 0.029], [0.55, 0.027], [0.8, 0.022], [0.9, 0.015], [0.96, 0.001]], 0.0095, NEW, 0.6)),
  "barrow-sword": () => new Low().add(haft(-0.1, 0.05, 0.0145, LEATHERD), wrap(-0.095, 0.045, 0.0152, 5, BRONZE, LEATHERD), lobes(-0.11, 0.046, GOLDD, BRONZE), bar(0.058, 0.07, 0.015, 0.02, BRONZE, 0, 0.75), bar(0.058, 0.05, 0.009, 0.0225, GOLD, 0, 0.8),
    blade(0.072, [[0, 0.036], [0.5, 0.034], [0.64, 0.028], [0.73, 0.017], [0.78, 0.001]], 0.0095, BLACK, 0.8), marks(0.13, 8, 0.055, 0.0052, GOLD, 1.25)),
  "hewing-sword": () => new Low().add(haft(-0.13, 0.05, 0.015, OAKD), wrap(-0.09, 0.045, 0.0158, 5, HIDE, LEATHER), bar(-0.125, 0.026, 0.012, 0.018, IRON), bar(0.058, 0.045, 0.012, 0.019, IRON, 0),
    knife(0.07, [[0, -0.02, 0.026], [0.2, -0.02, 0.028], [0.45, -0.02, 0.036], [0.58, -0.02, 0.041], [0.67, -0.012, 0.032], [0.72, 0.004, 0.006]], 0.0075, NEW)), // (one edge, and heavy toward the point)
  "grave-sword": () => new Low().add(haft(-0.1, 0.05, 0.0145, OAKD), wrap(-0.09, 0.03, 0.0152, 4, HIDE, LEATHERD), lobes(-0.112, 0.043, RUST, OLD), bar(0.06, 0.073, 0.014, 0.019, RUST, -0.006, 0.7),
    blade(0.075, [[0, 0.034], [0.2, 0.032], [0.24, 0.025, 0.003], [0.28, 0.031], [0.44, 0.03], [0.47, 0.023, -0.003], [0.51, 0.028], [0.66, 0.022], [0.74, 0.002, 0.006]], 0.0085, AGED, 0.86)), // (notched, and rusted down the middle)
  "river-sword": () => new Low().add(haft(-0.105, 0.05, 0.0145, LEATHERD), wrap(-0.1, 0.045, 0.0152, 7, CORD, TEALD), lobes(-0.116, 0.047, SILVER, GOLD, 5), bar(0.06, 0.06, 0.015, 0.0205, SILVER, 0, 0.72), bar(0.06, 0.044, 0.008, 0.023, TEAL, 0, 0.8),
    blade(0.075, [[0, 0.034], [0.35, 0.031], [0.55, 0.027], [0.68, 0.018], [0.75, 0.001]], 0.009, WAVED, 0.78), marks(0.125, 9, 0.048, 0.005, hx("#4a5a66"), 1.2)),
  "ring-sword": () => { // the jarl's: a gold ring through its hilt, garnets in the guard
    const m = new Low().add(haft(-0.115, 0.05, 0.015, LEATHERD), wrap(-0.11, 0.045, 0.016, 7, GOLD, RED), lobes(-0.127, 0.05, GOLDD, GOLD), bar(0.062, 0.078, 0.0165, 0.022, GOLD, 0.008, 0.85), blade(0.078, [[0, 0.037], [0.3, 0.034], [0.6, 0.029], [0.73, 0.019], [0.8, 0.001]], 0.0098, NEW, 0.8), marks(0.12, 11, 0.045, 0.0055, GOLD, 1.25));
    for (const x of [-0.05, -0.02, 0.02, 0.05]) for (const z of [-1, 1]) m.add(ball([x, 0.0645, z * 0.0195], 0.0085, 0.0085, 0.005, RED, 5, 3));
    return m.add(tube(Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * Math.PI * 2; return [0.05 + 0.017 * Math.sin(a), -0.15 + 0.017 * Math.cos(a), 0]; }), Array(9).fill(0.0048), GOLD, 4));
  },
  // ── knives and seaxes ──
  "flint-knife": () => new Low().add(haft(-0.09, 0.04, 0.0155, HORN, 0.0165), wrap(0.012, 0.068, 0.0165, 4, HIDE, CORD), knife(0.06, [[0, -0.016, 0.022], [0.05, -0.02, 0.03], [0.09, -0.017, 0.027], [0.13, -0.011, 0.02], [0.17, 0, 0.002]], 0.0085, { edge: FLINTL, flat: FLINT, hollow: hx("#363a42") })),
  seax: () => new Low().add(haft(-0.095, 0.055, 0.015, OAK, 0.0165), band(0.045, 0.024, 0.0185, BRONZE), band(-0.105, 0.02, 0.0185, BRONZE), knife(0.065, [[0, -0.02, 0.021], [0.19, -0.022, 0.026], [0.23, -0.014, 0.025], [0.3, 0.022, 0.024]], 0.0065, NEW)),
  "war-seax": () => new Low().add(haft(-0.13, 0.06, 0.0155, LEATHERD, 0.0165), wrap(-0.12, 0.045, 0.0162, 7, RED, LEATHERD), band(0.05, 0.028, 0.0195, GOLD), band(-0.145, 0.026, 0.02, GOLD, 0.017), knife(0.075, [[0, -0.022, 0.024], [0.33, -0.026, 0.03], [0.39, -0.018, 0.03], [0.5, 0.025, 0.028]], 0.0075, NEW)),
  "smiths-seax": () => new Low().add(haft(-0.11, 0.06, 0.0155, hx("#2a2a30"), 0.0165), wrap(-0.1, 0.045, 0.016, 5, TEAL, hx("#23262b")), band(0.048, 0.026, 0.0195, GOLD), band(-0.122, 0.024, 0.02, GOLD, 0.017), knife(0.07, [[0, -0.021, 0.023], [0.25, -0.024, 0.028], [0.31, -0.015, 0.027], [0.4, 0.022, 0.025]], 0.0075, { edge: BRIGHT, flat: IRON, hollow: IROND }), marks(0.09, 6, 0.036, 0.0062, GOLD, 0.95)),
  // ── spears ──
  "boar-spear": () => new Low().add(haft(-0.75, 0.95, 0.0145, ASHD), wrap(-0.1, 0.1, 0.0152, 6, LEATHER, LEATHERD), band(-0.78, 0.07, 0.017, IRON, 0.02), band(0.87, 0.14, 0.022, IRON, 0.018), bar(0.945, 0.075, 0.011, 0.012, IRON, 0.014, 0.75), blade(0.99, [[0, 0.013], [0.06, 0.034], [0.11, 0.036], [0.19, 0.022], [0.26, 0.001]], 0.0115, NEW, 0.4)),
  "winged-spear": () => {
    const m = new Low().add(haft(-0.85, 1.02, 0.0145, ASH), wrap(-0.11, 0.11, 0.0152, 7, RED, LEATHERD), band(-0.89, 0.08, 0.017, STEEL, 0.02), wrap(0.86, 0.97, 0.0155, 4, RED, GOLD), band(0.96, 0.17, 0.023, STEEL, 0.018), blade(1.12, [[0, 0.014], [0.07, 0.037], [0.14, 0.04], [0.28, 0.024], [0.38, 0.001]], 0.012, NEW, 0.7), marks(1.18, 3, 0.05, 0.0072, GOLD, 1.1));
    for (const s of [1, -1]) m.add(loft([[0.014, 1.0, 1.09], [0.05, 1.035, 1.095], [0.085, 1.08, 1.105], [0.105, 1.12, 1.122]].map(([x, a, b], i): V3[] => { const d = 0.009 - i * 0.0022; return [[s * x!, a!, 0], [s * x!, (a! + b!) / 2, d], [s * x!, b!, 0], [s * x!, (a! + b!) / 2, -d]]; }), (_j, f) => (f % 2 ? BRIGHT : STEEL)));
    return m;
  },
  "flint-spear": () => new Low().add(haft(-0.75, 0.94, 0.0145, OAK, 0.013), wrap(0.82, 0.96, 0.0165, 6, HIDE, LEATHER), blade(0.93, [[0, 0.016], [0.05, 0.036], [0.085, 0.032], [0.11, 0.034], [0.15, 0.02], [0.19, 0.001]], 0.0125, { edge: FLINTL, flat: FLINT, hollow: hx("#363a42") }, 0.2), tube([[0.012, 0.84, 0.014], [0.035, 0.76, 0.02], [0.03, 0.68, 0.016]], [0.006, 0.012, 0.001], PALE, 4, 0.4), tube([[-0.01, 0.84, 0.015], [-0.03, 0.75, 0.025], [-0.036, 0.66, 0.02]], [0.006, 0.012, 0.001], TEAL, 4, 0.4)),
  "serpent-spear": () => {
    const m = new Low().add(haft(-0.85, 1.05, 0.0145, ASHD), wrap(-0.11, 0.11, 0.0152, 7, TEAL, LEATHERD), band(-0.89, 0.07, 0.016, BONED, 0.02), wrap(0.9, 1.08, 0.0175, 7, TEAL, CORD));
    m.add(blade(1.05, [[0, 0.018], [0.07, 0.036, 0.002], [0.18, 0.034, 0.01], [0.29, 0.026, 0.028], [0.38, 0.015, 0.044], [0.46, 0.001, 0.062]], 0.013, { edge: BONE, flat: shade(BONE, 0.9), hollow: BONED }, 0.7));
    for (let i = 0; i < 4; i++) { const y = 1.13 + i * 0.075, x = -0.032 + i * i * 0.0042; m.add(spike([x + 0.012, y, 0], [x - 0.024, y - 0.026, 0], 0.012, BONE)); } // (barbs down one side)
    return m;
  },
  "hewing-spear": () => new Low().add(haft(-0.8, 0.95, 0.0155, OAKD), wrap(-0.11, 0.11, 0.0162, 7, TEALD, LEATHERD), band(-0.84, 0.08, 0.018, IRON, 0.021), wrap(0.7, 0.8, 0.0165, 4, TEAL, CORD), band(0.88, 0.15, 0.024, IRON, 0.019), blade(1.02, [[0, 0.015], [0.05, 0.045], [0.12, 0.053], [0.28, 0.046], [0.4, 0.027], [0.47, 0.001]], 0.0125, WAVED, 0.75)), // (a blade like a short sword's: it cuts as well)
  // ── axes, clubs, maces ──
  "oak-club": () => { // a root end, left thick
    const m = new Low().add(loft([[-0.22, 0.02], [-0.18, 0.0175], [0.0, 0.0165], [0.18, 0.022], [0.32, 0.04], [0.44, 0.055], [0.53, 0.052], [0.57, 0.03]].map(([y, r], j) => ring(7, y!, r! * (1 + (j % 2) * 0.06), r! * (1.05 - (j % 3) * 0.06), undefined, 2, Math.sin(y! * 7) * 0.008, 0)), (j, s) => [OAK, OAKD, shade(OAK, 1.15)][(j + s * 2) % 3]!), wrap(-0.19, -0.02, 0.0182, 5, HIDE, LEATHERD));
    for (const [x, y, z] of [[0.05, 0.42, 0.012], [-0.052, 0.49, -0.01], [0.012, 0.36, 0.045], [-0.012, 0.47, -0.054], [0.03, 0.52, 0.04]] as const) m.add(spike([x * 0.7, y, z * 0.7], [x * 1.45, y + 0.012, z * 1.45], 0.02, ASHD, 5)); return m;
  },
  "war-axe": () => new Low().add(haft(-0.24, 0.55, 0.0155, OAKD, 0.0165), wrap(-0.2, -0.01, 0.0168, 6, RED, LEATHERD), band(-0.26, 0.035, 0.021, IRON), box(-0.021, 0.385, -0.046, 0.021, 0.495, 0.036, STEEL), bit([0.4, 0.49], [0.27, 0.545], 0.03, 0.155, 0.03, 0.016, NEW), band(0.525, 0.04, 0.0195, IRON, 0.013)),
  "bearded-axe": () => new Low().add(haft(-0.24, 0.52, 0.0155, ASHD, 0.016), wrap(-0.19, -0.02, 0.0165, 5, GREEN, LEATHERD), box(-0.02, 0.41, -0.038, 0.02, 0.5, 0.032, IRON), bit([0.42, 0.495], [0.235, 0.515], 0.026, 0.135, 0.012, 0.0145, { edge: BRIGHT, flat: IRON, hollow: IROND })),
  "grave-axe": () => new Low().add(haft(-0.24, 0.53, 0.0165, BARK, 0.016, 0.012), wrap(-0.17, -0.05, 0.0172, 4, HIDE, LEATHERD), box(-0.02, 0.4, -0.036, 0.02, 0.49, 0.034, RUST), bit([0.41, 0.485], [0.27, 0.52], 0.028, 0.14, 0.022, 0.0145, { edge: OLDL, flat: RUST, hollow: OLD }), wrap(0.33, 0.39, 0.0172, 2, CORD, HIDE)),
  mace: () => {
    const m = new Low().add(haft(-0.22, 0.42, 0.0135, IRON), wrap(-0.19, 0.0, 0.0155, 6, LEATHER, LEATHERD), band(-0.245, 0.035, 0.0235, GOLD, 0.02), band(0.02, 0.02, 0.019, GOLD), band(0.35, 0.03, 0.022, GOLD), loft([ring(6, 0.38, 0.02, 0.02), ring(6, 0.47, 0.031, 0.031), ring(6, 0.56, 0.02, 0.02)], DARK), spike([0, 0.55, 0], [0, 0.625, 0], 0.017, GOLD, 6));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), P = (r: number, y: number, t: number): V3 => [c * r - s * t, y, s * r + c * t]; m.add(loft([[0.385, 0.028], [0.44, 0.062], [0.475, 0.08], [0.51, 0.062], [0.555, 0.026]].map(([y, r]): V3[] => [P(0.012, y!, -0.0065), P(r! * 0.8, y!, -0.0055), P(r!, y!, 0), P(r! * 0.8, y!, 0.0055), P(0.012, y!, 0.0065)]), (_j, f) => (f === 1 || f === 2 ? BRIGHT : f === 0 ? STEEL : shade(STEEL, 1.12)))); }
    return m;
  },
  "troll-maul": () => { // two heartstones, bound back to back in iron
    const m = new Low().add(haft(-0.42, 0.72, 0.0195, ASHD), wrap(-0.24, 0.02, 0.0205, 7, HIDE, LEATHERD), wrap(0.2, 0.38, 0.0205, 5, HIDE, LEATHERD), band(-0.45, 0.05, 0.026, IRON));
    for (const q of [-1, 1]) { m.add(stone([0, 0.6, q * 0.105], 0.082, 0.088, 0.092, [ROCK, ROCKL, ROCKD], q + 3)); for (const [x, y, z] of [[0.074, 0.62, 0.1], [-0.074, 0.585, 0.12], [0.02, 0.675, 0.12], [-0.01, 0.54, 0.16]] as const) m.add(ball([x, y, q * z], 0.017, 0.022, 0.02, (_j, s) => (s % 2 ? GLOW : shade(GLOW, 1.35)), 5, 3)); m.add(loft([0.03, 0.055].map((z) => ring(8, 0, 0.086, 0.092).map((p): V3 => [p[0], 0.6 + p[2], q * z])), (_j, s) => (s % 2 ? IRON : shade(IRON, 1.25)))); }
    return m.add(box(-0.03, 0.51, -0.032, 0.03, 0.69, 0.032, IROND), band(0.69, 0.05, 0.028, IRON, 0.02));
  },
  "jotun-axe": () => { // a giant child's hatchet: a haft like a fence post, a blade as wide as a shield
    const m = new Low().add(haft(-0.3, 0.74, 0.021, OAK, 0.023), wrap(-0.26, 0.02, 0.0225, 7, TEALD, LEATHERD), band(-0.34, 0.055, 0.03, GOLD, 0.026), box(-0.034, 0.5, -0.072, 0.034, 0.68, 0.05, STEEL), bit([0.52, 0.665], [0.51, 0.675], 0.06, 0.125, 0.0, 0.026, NEW, -1), bit([0.52, 0.665], [0.33, 0.815], 0.045, 0.225, 0.045, 0.024, NEW), band(0.7, 0.05, 0.027, IRON, 0.018));
    for (const s of [-1, 1]) for (const [y, z] of [[0.59, -0.01], [0.555, 0.09], [0.63, 0.09], [0.59, 0.14]] as const) m.add(ball([s * (z > 0.05 ? 0.021 : 0.034), y, z], 0.008, 0.013, 0.013, GOLD, 5, 3)); return m;
  },
  "smiths-hammer": () => { // short and square, with a dwarf's gold work on its cheeks
    const m = new Low().add(haft(-0.23, 0.46, 0.0165, hx("#2f2a2b"), 0.0175), wrap(-0.2, -0.01, 0.018, 6, TEAL, hx("#23262b")), band(-0.26, 0.04, 0.025, GOLD, 0.021), band(0.29, 0.03, 0.0225, GOLD));
    m.add(loft([[-0.135, 0.034], [-0.11, 0.045], [-0.055, 0.045], [-0.04, 0.036], [0.04, 0.036], [0.055, 0.045], [0.11, 0.045], [0.135, 0.034]].map(([z, r]): V3[] => [[-r!, 0.41 - r!, z!], [r!, 0.41 - r!, z!], [r!, 0.41 + r!, z!], [-r!, 0.41 + r!, z!]]), (j, s) => (j === 0 || j === 6 ? BRIGHT : j === 2 || j === 4 ? GOLD : s % 2 ? IRON : shade(IRON, 1.25))));
    for (const s of [-1, 1]) for (const z of [-0.083, 0.083]) m.add(loft([[0, 0.026], [0.004, 0.018]].map(([o, r]): V3[] => [[s * (0.0445 + o!), 0.41 - r!, z], [s * (0.0445 + o!), 0.41, z + r!], [s * (0.0445 + o!), 0.41 + r!, z], [s * (0.0445 + o!), 0.41, z - r!]]), GOLD)); return m.add(band(0.45, 0.03, 0.0215, GOLD, 0.014));
  },
  // ── great weapons: for both hands ──
  "dane-axe": () => long(-0.36, 1.0, ASHD, RED, LEATHERD).add(box(-0.022, 0.86, -0.045, 0.022, 0.965, 0.036, STEEL), bit([0.875, 0.96], [0.76, 1.1], 0.03, 0.185, 0.045, 0.0165, NEW), band(0.985, 0.05, 0.021, IRON, 0.013), wrap(0.76, 0.85, 0.0195, 3, RED, CORD)),
  "long-hammer": () => long(-0.36, 0.98, OAKD, TEALD, LEATHERD).add(loft([[-0.12, 0.004], [-0.07, 0.024], [-0.036, 0.04], [0.05, 0.043], [0.062, 0.05], [0.115, 0.05], [0.125, 0.043]].map(([z, r]): V3[] => [[-r!, 0.9 - r!, z!], [r!, 0.9 - r!, z!], [r!, 0.9 + r!, z!], [-r!, 0.9 + r!, z!]]), (j, s) => (j === 4 || j === 5 || j === 0 ? BRIGHT : s % 2 ? STEEL : DARK)), spike([0, 0.95, 0], [0, 1.12, 0], 0.017, BRIGHT), box(-0.03, 0.62, -0.006, 0.03, 0.86, 0.006, IRON).move((p) => [p[0] * 0.8, p[1], p[2] * 3.6])),
  "kings-glaive": () => { // the king under the hill's own: a great beast's jaw on a long haft
    const m = long(-0.4, 0.82, BARK, HIDE, LEATHERD).add(wrap(0.68, 0.88, 0.022, 6, HIDE, CORD));
    m.add(loft([[0.8, -0.022, 0.03], [0.9, -0.03, 0.075], [1.08, -0.026, 0.1], [1.24, -0.012, 0.085], [1.38, 0.02, 0.06], [1.5, 0.062, 0.066]].map(([y, a, b], j): V3[] => { const t = 0.017 - j * 0.0026; return [[0, y!, a!], [t, y!, a! + (b! - a!) * 0.4], [0, y!, b!], [-t, y!, a! + (b! - a!) * 0.4]]; }), (j, s) => (s === 1 || s === 2 ? (j % 2 ? BONE : shade(BONE, 0.93)) : j % 2 ? BONED : shade(BONED, 1.1))));
    for (let i = 0; i < 5; i++) { const y = 0.93 + i * 0.075, z = 0.082 + 0.018 * Math.sin(i * 0.9); m.add(spike([0, y, z - 0.012], [0, y - 0.012, z + 0.038], 0.013, BONE)); } // (its teeth, for an edge)
    return m.add(tube([[0, 0.8, -0.02], [0, 0.9, -0.075], [0, 0.99, -0.1]], [0.016, 0.013, 0.001], BONED, 5));
  },
  "troll-club": () => { // a young tree, roots and all, cut down to a size you can lift
    const m = new Low().add(loft([[-0.38, 0.024], [-0.2, 0.021], [0.1, 0.022], [0.45, 0.034], [0.75, 0.055], [0.95, 0.07], [1.04, 0.05]].map(([y, r], j) => ring(7, y!, r! * (1 + (j % 2) * 0.08), r!, undefined, 2, Math.sin(y! * 5) * 0.012, 0)), (j, s) => [BARK, OAKD, shade(BARK, 1.25)][(j + s * 2) % 3]!), wrap(-0.12, 0.1, 0.0235, 6, HIDE, LEATHERD), wrap(0.24, 0.4, 0.0305, 4, HIDE, LEATHERD));
    for (let k = 0; k < 7; k++) { const a = k * 0.9, s = Math.sin(a), c = Math.cos(a); m.add(tube([[s * 0.03, 0.94, c * 0.03], [s * 0.12, 1.03, c * 0.12], [Math.sin(a + 0.4) * 0.17, 1.09 + (k % 3) * 0.03, Math.cos(a + 0.4) * 0.17]], [0.034, 0.024, 0.002], k & 1 ? BARK : OAKD, 5)); }
    return m.add(stone([0.02, 1.02, 0.03], 0.075, 0.07, 0.07, [ROCK, ROCKL], 2), ball([0, 0.72, 0.05], 0.045, 0.06, 0.02, MOSS, 5, 3), ball([-0.04, 0.6, -0.02], 0.022, 0.05, 0.03, shade(MOSS, 0.8), 5, 3));
  },
  "oar-scythe": () => { // a ship's oar once, with a stolen scythe's blade lashed on
    const m = new Low().add(haft(-0.42, 1.02, 0.0195, hx("#8a6a45"), 0.021), wrap(-0.1, 0.1, 0.0215, 5, LEATHER, LEATHERD), wrap(0.26, 0.42, 0.0215, 4, LEATHER, LEATHERD), wrap(0.86, 1.0, 0.0235, 5, CORD, LEATHERD));
    m.add(loft([[-0.03, 0.93, 1.005], [0.1, 0.955, 1.05], [0.24, 0.96, 1.05], [0.38, 0.91, 0.985], [0.5, 0.82, 0.865], [0.57, 0.74, 0.745]].map(([z, a, b], j): V3[] => { const t = 0.008 - j * 0.0011; return [[0, a!, z!], [t, a! + (b! - a!) * 0.45, z!], [t * 1.2, b!, z!], [-t * 1.2, b!, z!], [-t, a! + (b! - a!) * 0.45, z!]]; }), (j, s) => (s === 0 || s === 4 ? BRIGHT : s === 2 ? DARK : j % 2 ? STEEL : shade(STEEL, 1.1))));
    return m.add(loft([[-0.39, 0.02, 0.012], [-0.5, 0.05, 0.01], [-0.66, 0.056, 0.008], [-0.72, 0.045, 0.006]].map(([y, w, d]) => ring(6, y!, w!, d!)), (_j, s) => (s % 2 ? hx("#8a6a45") : hx("#a5835a")))); // (what is left of the oar's own blade)
  },
  "boulder-club": () => { // a boulder on a trunk, held on with straps
    const m = new Low().add(haft(-0.4, 0.86, 0.024, BARK, 0.034), wrap(-0.12, 0.1, 0.0265, 6, HIDE, LEATHERD), wrap(0.24, 0.4, 0.031, 4, HIDE, LEATHERD), stone([0, 0.93, 0], 0.145, 0.15, 0.14, [ROCK, ROCKL, ROCKD, ROCK], 5, 8, 6), stone([0.07, 1.04, 0.06], 0.075, 0.07, 0.075, [ROCKL, ROCKD], 1));
    for (const a of [0.4, 2.0, 3.6, 5.2]) m.add(tube([[Math.sin(a) * 0.035, 0.7, Math.cos(a) * 0.035], [Math.sin(a) * 0.13, 0.84, Math.cos(a) * 0.13], [Math.sin(a) * 0.155, 0.95, Math.cos(a) * 0.15], [Math.sin(a) * 0.08, 1.075, Math.cos(a) * 0.08]], [0.012, 0.014, 0.014, 0.01], LEATHERD, 4)); return m;
  },
  "rime-club": () => { // the thick end of a frost giant's club: shod with iron, and never quite thawed
    const m = new Low().add(loft([[-0.42, 0.026], [-0.2, 0.024], [0.15, 0.026], [0.5, 0.044], [0.8, 0.07], [1.02, 0.085], [1.12, 0.055]].map(([y, r]) => ring(8, y!, r!, r!)), (j, s) => [OAKD, OAK, shade(OAKD, 1.2)][(j * 2 + s) % 3]!), wrap(-0.12, 0.1, 0.0275, 6, TEALD, LEATHERD), wrap(0.24, 0.42, 0.035, 5, TEALD, LEATHERD), band(0.72, 0.05, 0.072, IRON, 0.076), band(0.94, 0.05, 0.088, IRON, 0.09));
    for (let i = 0; i < 9; i++) { const a = i * 2.2, y = 0.81 + (i % 3) * 0.055; m.add(spike([Math.cos(a) * 0.055, y, Math.sin(a) * 0.055], [Math.cos(a) * 0.145, y + 0.01, Math.sin(a) * 0.145], 0.02, i % 3 === 1 ? IRON : ICE, 4)); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05; m.add(spike([Math.cos(a) * 0.04, 1.08, Math.sin(a) * 0.04], [Math.cos(a) * 0.07, 1.18 + (i % 2) * 0.05, Math.sin(a) * 0.07], 0.022, i % 2 ? ICE : ICED, 4), spike([Math.cos(a) * 0.05, 0.66, Math.sin(a) * 0.05], [Math.cos(a) * 0.075, 0.56 - (i % 2) * 0.05, Math.sin(a) * 0.075], 0.014, i % 2 ? ICED : ICE, 4)); } return m;
  },
  // ── for throwing ──
  "throwing-axe": () => new Low().add(haft(-0.17, 0.27, 0.0135, ASHD, 0.0145, -0.008), wrap(-0.15, -0.04, 0.0146, 4, TEAL, LEATHERD), box(-0.0165, 0.195, -0.028, 0.0165, 0.26, 0.026, IRON), bit([0.2, 0.258], [0.15, 0.33], 0.02, 0.125, 0.018, 0.012, { edge: BRIGHT, flat: IRON, hollow: IROND })),
  javelin: () => new Low().add(haft(-0.62, 0.62, 0.0105, ASH, 0.0105), wrap(-0.07, 0.07, 0.0115, 5, RED, LEATHERD), band(0.56, 0.1, 0.014, IRON, 0.011), blade(0.65, [[0, 0.008], [0.03, 0.021], [0.06, 0.019], [0.14, 0.001]], 0.0085, NEW, 0.3), ...[0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return loft([[-0.6, 0.012, 0.03], [-0.52, 0.01, 0.034], [-0.42, 0.009, 0.012]].map(([y, r0, r1]): V3[] => [[c * r0! - s * 0.002, y!, s * r0! + c * 0.002], [c * r1!, y! - 0.02, s * r1!], [c * r0! + s * 0.002, y!, s * r0! - c * 0.002]]), i ? PALE : RED); })),
  harpoon: () => {
    const m = new Low().add(haft(-0.7, 0.6, 0.0145, OAK, 0.0135), wrap(-0.08, 0.08, 0.0152, 5, TEAL, CORD), wrap(0.48, 0.62, 0.0155, 6, CORD, TEALD), tube([[0, 0.6, 0], [0, 0.78, 0], [0, 0.94, 0]], [0.011, 0.0095, 0.008], (_j, s) => (s % 2 ? BONED : BONE), 5), spike([0, 0.9, 0], [0, 1.05, 0], 0.019, BONE, 4));
    for (const [y, s] of [[0.9, 1], [0.84, -1], [0.78, 1]] as const) m.add(spike([0, y, 0], [0, y - 0.045, s * 0.045], 0.011, BONE, 4)); // (barbs, that keep it where it went in)
    return m.add(tube([[0.014, 0.5, 0], [0.034, 0.3, 0.012], [0.02, 0.05, 0.022], [0.034, -0.2, 0.01], [0.015, -0.45, 0]], [0.005, 0.005, 0.005, 0.005, 0.005], CORD, 4));
  },
};
export const hasModel = (id: string) => id in MODELS || id in BOWS;
export const WEAPON_IDS = [...Object.keys(MODELS), ...Object.keys(BOWS)];
const SKIN = hx("#deab85"), made = new Map<string, Float32Array>();
/** where the hand is on it (m along the handle) */
export const gripOf = (id: string) => (/(-axe|mace|club|maul|hammer)$/.test(id) && !isGreat(id) ? (id === "throwing-axe" ? -0.09 : -0.1) : /sword$/.test(id) && id !== "longsword" ? -0.03 : /(seax|knife)$/.test(id) ? -0.02 : 0);
/** held by both hands along a long haft, the left above the right */
export const isGreat = (id: string) => GREAT.has(id);
const GREAT = new Set(["dane-axe", "long-hammer", "kings-glaive", "troll-club", "oar-scythe", "boulder-club", "rime-club"]);
/** long and light, and used with its point: for throwing */
export const isPole = (id: string) => id === "javelin" || id === "harpoon";
/** where the left hand takes hold of one (m over the right) */
export const LEFT_AT = 0.34;
/** its edges are at its sides (a sword's), or the one is toward +x (a knife's) */
export const isFlat = (id: string) => /(sword|seax|knife)$/.test(id);
/** a weapon's model (7 floats a corner); `fist`: with the hand that holds it, as our own eyes see it; a bow has its string */
export function weaponMesh(id: string, fist = false): Float32Array | null {
  const key = fist ? `${id}+` : id; let m = made.get(key); if (m) return m; if (!hasModel(id)) return null;
  const l = BOWS[id] ? bow(id) : MODELS[id]!();
  if (fist) { const y = gripOf(id); l.add(loft([ring(6, y - 0.038, 0.024, 0.021, 0.024), ring(6, y - 0.03, 0.033, 0.03, 0.033), ring(6, y + 0.03, 0.034, 0.03, 0.034), ring(6, y + 0.038, 0.025, 0.021, 0.024)], (_j, s) => (s % 2 ? SKIN : shade(SKIN, 0.92)))); }
  else if (BOWS[id]) { const [a, b] = bowTips(id)!; l.add(tube([b, a], [0.0022, 0.0022], hx("#e5dcc4"), 3)); }
  m = l.mesh(); made.set(key, m); return m;
}
