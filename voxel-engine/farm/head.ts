/**
 * The head: face, hair, facial hair, hats and glasses, as low-poly parts that all grow from one head surface.
 *
 * `headAt(angle, height, out)` is the head: a stack of seven-odd rows (chin, mouth, nose, eyes, brow, forehead, crown),
 * each a rounded oval. Hair is a cap over the scalp from the crown down to a hairline that changes with the angle;
 * a beard is a sheet over the jaw; a beanie is a thicker cap. So whatever the head's shape, they fit it. Hats are
 * turned profiles sized to the head with short hair on; the hair under a hat's band is pressed flat to the head, so
 * any hat goes with any hair. Head space: y up from the neck joint, facing −z, right +x (metres, before the cozy
 * style's bigger head).
 */
import { Low, along, ball, clamp, hx, lerp, loft, mix, norm, oval, rad, round, shade, sheet, sq, sub, tube, wedge, type RGB, type V2, type V3 } from "./lowmesh";
import { chestBack } from "./clothes";
import { HEAD, TOON } from "./style";
import { CHEEK_ROW, TOON_CHIN, TOON_HERS, TOON_WIDTH, shine, smoothRows, toonEyes, toonFeatures, toonLocks, toonNose, toonShade } from "./toon";
import { DEFAULT_LOOK, tidy, EYES, HAIR_COLOURS, LIPS, SKINS, beardDye, bodyOf, faceOf, wearOf, type Body, type HatKind, type Look, type Weather } from "./looks";

const CZ = 0.005, TOP = 0.243, OIL: RGB = hx("#edb826"), OIL_D: RGB = hx("#c9941a");
type Row = [y: number, w: number, f: number, b: number];
/** the head's rows: height, half width, how far the face and the back of the skull stand from the middle */
const ROWS: Row[] = [
  [0.006, 0.034, 0.07, 0.022], [0.016, 0.058, 0.088, 0.044], [0.038, 0.0785, 0.0985, 0.066], [0.066, 0.0905, 0.1035, 0.084],
  [0.094, 0.0955, 0.1035, 0.097], [0.122, 0.0965, 0.1015, 0.105], [0.15, 0.0955, 0.1035, 0.109], [0.18, 0.089, 0.099, 0.107],
  [0.207, 0.073, 0.083, 0.09], [0.229, 0.046, 0.053, 0.058], [TOP, 0, 0, 0],
];
/** a face shape: how wide each row from the chin up is (shares of ROWS), how square its corners are, how far the chin
 * comes forward (m) and how much lower it sits (m), and how sharply the jaw is cut: how far its edge climbs
 * toward the ears, and how hollow the cheeks are (0..1; 0 is a soft jaw). Eyes, nose and mouth stay where they are, and from the brow up the
 * head hardly changes, so hats and glasses fit them all */
type Shape = { w: number[]; square: number[]; chin?: number; drop?: number; cut?: number };
const SHAPES: Shape[] = [ // (in the order of FACES, looks.ts)
  { w: [], square: [] }, // round
  { w: [0.82, 0.85, 0.89, 0.935, 0.975, 1], square: [], drop: 0.008 }, // oval
  { w: [2.1, 1.3, 1.08, 1.02, 0.995, 1], square: [3, 3, 3, 2.8, 2.5], chin: 0.003, drop: 0.012, cut: 0.8 }, // square jaw
  { w: [1.6, 1.05, 0.96, 0.965, 0.95, 0.985], square: [2.7, 2.7, 2.7, 2.5, 2.35], chin: 0.006, drop: 0.018, cut: 1 }, // chiselled
  { w: [0.55, 0.66, 0.8, 0.93, 1.015, 1.025, 1.01], square: [2, 2, 2.1, 2.2], drop: 0.009 }, // heart
  { w: [1, 0.93, 0.92, 0.92, 0.935, 0.95, 0.955, 0.965], square: [2.6, 2.6, 2.5], drop: 0.02 }, // long
  { w: [1.3, 1.24, 1.17, 1.105, 1.055, 1.01], square: [], chin: -0.002 }, // full cheeks
];
export type HeadShape = { rows: Row[]; square: number[]; drop: number; cut: number };
export function headShape(L: Look): HeadShape {
  const f = L.sex === "f", old = L.age === "old", S = SHAPES[faceOf(L)]!;
  const H: HeadShape = { drop: S.drop ?? 0, cut: S.cut ?? 0, square: ROWS.map((_, i) => S.square[i] ?? 2.35), rows: ROWS.map(([y, w, fr, b], i) => {
    const jaw = clamp((0.1 - y) / 0.08, 0, 1), low = clamp((0.066 - y) / 0.06, 0, 1);
    return [y - (S.drop ?? 0) * low, w * (S.w[i] ?? 1) * (f ? 0.98 - 0.045 * jaw : old ? 1 + 0.035 * jaw : 1), (Math.max(fr, lerp(fr, 0.099 - 0.004 * low, low > 0 ? S.cut ?? 0 : 0)) + (S.chin ?? 0) * low) * (f ? 0.985 : 1), b * (f ? 0.98 : 1)];
  }) };
  if (TOON) { // soft all round, the face's own shape telling a little less; then many rows for a smooth outline
    H.cut *= 0.4;
    H.square = H.square.map((q, i) => (i < 5 ? lerp(2.18, q, 0.4) : q));
    H.rows = H.rows.map(([y, w, fr, b], i) => [y, lerp(ROWS[i]![1], w, f ? 0.4 : 0.65) * TOON_WIDTH[i]! * (f ? TOON_HERS[i] ?? 1 : 1), fr + (TOON_CHIN[i] ?? 0), b]);
    Object.assign(H, smoothRows(H.rows, H.square, ROWS.map((r) => r[0])));
  }
  return H;
}
/** half width, front, back and the front's squareness at a height */
const rowAt = (H: HeadShape, y: number): [number, number, number, number] => {
  const R = H.rows, q = H.square; if (y <= R[0]![0]) return [R[0]![1], R[0]![2], R[0]![3], q[0]!];
  for (let i = 1; i < R.length; i++) if (y <= R[i]![0]) { const a = R[i - 1]!, b = R[i]!, t = (y - a[0]) / (b[0] - a[0]); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t), lerp(q[i - 1]!, q[i]!, t)]; }
  return [0, 0, 0, 2.35];
};
/** a point of the head's surface, `out` metres proud of it */
export function headAt(H: HeadShape, a: number, y: number, out = 0): V3 {
  const [w, f, b, q] = rowAt(H, y), [x, z] = oval(a, w, f, b, Math.cos(a) > 0 ? q : 2.1);
  if (!out) return [x, y, CZ + z];
  const n = norm([x / 0.0086, (y - 0.12) / 0.0145 + 1e-6, z / 0.0112]);
  return [x + n[0] * out, y + n[1] * out, CZ + z + n[2] * out];
}
/** where the face is at (x, y), seen from the front */
const faceZ = (H: HeadShape, x: number, y: number) => {
  let lo = 0, hi = Math.PI / 2; const s = Math.sign(x) || 1;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (headAt(H, m, y)[0] < Math.abs(x)) lo = m; else hi = m; }
  return headAt(H, s * lo, y)[2];
};

// ───────────────────────── the face ─────────────────────────
const SIDES = 18;
/** the eyes: how far from the middle, how high, and their half width and height */
const EX = 0.0375, EY = 0.1115, ERX = 0.0158, ERY = 0.0208;
function face(L: Look, H: HeadShape): Low {
  const skin = SKINS[L.skin]!.rgb, hair = HAIR_COLOURS[L.hairColour]!.rgb, old = L.age === "old";
  const sides = TOON ? 30 : SIDES, K = TOON ? CHEEK_ROW : 4;
  const turn = (at: (a: number) => V3) => Array.from({ length: sides }, (_, i) => at((i / sides) * Math.PI * 2)), rows = H.rows.slice(0, -1);
  // a cut jaw: its edge climbs from the chin to under the ears, and the underside goes in and up to the neck, so the edge is crisp
  const edge = (a: number) => { const t = clamp((deg(a) - 8) / 92, 0, 1); return rows[0]![0] + 0.004 + H.cut * 0.042 * Math.pow(t, 1.25); }, cheek = rows[K]![0];
  const low = H.cut ? [turn((a) => { const p = headAt(H, a, edge(a)); return [p[0] * 0.45, p[1] + 0.03, CZ + 0.008 + (p[2] - CZ) * 0.45]; }), ...(TOON ? [0, 0.14, 0.3, 0.48, 0.66, 0.84] : [0, 0.36, 0.7]).map((t) => turn((a) => headAt(H, a, lerp(edge(a), cheek, t))))] : rows.slice(0, K).map(([y]) => turn((a) => headAt(H, a, y)));
  const m = loft([...low, ...rows.slice(K).map(([y]) => turn((a) => headAt(H, a, y)))].concat([Array.from({ length: sides }, () => [0, TOP, CZ] as V3)]), skin);
  // stubble: the jaw and lip shaded
  if (L.beard === 1 && !TOON) { // (the painted film's is washed on soft, toon.ts)
    const stub = mix(skin, HAIR_COLOURS[beardDye(L)]!.rgb, 0.26);
    const jaw = 0.05, lift = 0, up = 0.079;
    m.slice((p) => p[1] - jaw - 0.55 * p[0], (p) => p[1] - jaw + 0.55 * p[0]);
    m.colour((c) => (c[2] < 0.02 && c[1] < jaw + 0.55 * Math.abs(c[0]) ? stub : null));
    m.front([[-0.03 + lift, up], [0.03 - lift, up], [0.024 - lift, up + 0.009], [-0.024 + lift, up + 0.009]], stub);
  }
  const brow = L.hairColour === 6 || L.hairColour === 7 ? shade(hair, 0.85) : shade(hair, 0.72);
  if (TOON) toonFeatures(L, H, m); else {
  // the eyes: big, low and wide apart. A dark oval, the iris lighter toward its foot, a pupil, a large glint and a small one
  const iris = EYES[L.eyes]!.rgb, dark: RGB = mix(iris, [0.08, 0.05, 0.05], 0.82), lid: RGB = mix(shade(skin, 0.4), [0.1, 0.06, 0.06], 0.6);
  const rose = (t: number) => mix(skin, L.skin === 5 || L.skin === 8 || L.skin === 9 ? hx("#b8433a") : hx("#ee6f66"), t);
  for (const s of [-1, 1]) {
    const ex = s * EX, ey = EY;
    if (L.blush) { m.front(round(s * 0.059, 0.082, 0.0165, 0.0115, 12), rose(0.18)); m.front(round(s * 0.0595, 0.082, 0.0115, 0.0078, 10), rose(0.29)); }
    m.front(round(ex, ey, ERX, ERY, 14), dark);
    m.front(round(ex, ey - 0.0035, ERX * 0.8, ERY * 0.76, 12), mix(iris, dark, 0.35));
    m.front(round(ex, ey - 0.0095, ERX * 0.56, ERY * 0.4, 10), mix(iris, [1, 1, 0.95], 0.18));
    m.front(round(ex, ey + 0.0005, ERX * 0.42, ERY * 0.42, 10), [0.07, 0.05, 0.06]);
    m.front(round(ex + 0.0052, ey + 0.0085, 0.0052, 0.0058, 9), [1, 1, 0.98]);
    m.front(round(ex - 0.0056, ey - 0.0085, 0.0026, 0.0029, 7), [0.95, 0.96, 0.97]);
    // the upper lid follows the eye; long lashes thicken it outward and end in a flick up
    const lash = L.lashes ?? L.sex === "f", rim = (g: number, o = 1): V2 => [ex + s * ERX * o * Math.sin(rad(g)), ey + ERY * o * Math.cos(rad(g))];
    if (lash) { m.line([rim(-62), rim(-30), rim(2), rim(32), rim(60, 1.04), [ex + s * (ERX + 0.0068), ey + 0.0155]], (t) => 0.0024 + 0.0046 * Math.sin(Math.PI * Math.pow(t, 1.5)), lid); }
    else m.line([rim(-60), rim(-28), rim(4), rim(36), rim(66)], (t) => 0.0018 + 0.0018 * Math.sin(Math.PI * t), lid);
    const by = ey + ERY + 0.0165; // brows: a gentle arch, higher over the middle of the eye
    if (L.brows === 0) m.line([[ex - s * 0.0155, by - 0.001], [ex - s * 0.004, by + 0.0035], [ex + s * 0.009, by + 0.003], [ex + s * 0.0185, by - 0.0035]], (t) => 0.0042 - 0.0024 * t, brow);
    else if (L.brows === 1) m.line([[ex - s * 0.017, by - 0.001], [ex - s * 0.005, by + 0.0035], [ex + s * 0.009, by + 0.0035], [ex + s * 0.02, by - 0.0035]], (t) => 0.0062 + 0.0024 * Math.sin(Math.PI * Math.min(1, t + 0.2)) - 0.0035 * t, brow);
    if (old) for (const [y0, y1] of [[0.118, 0.1225], [0.1085, 0.1065]] as const) m.line([[s * 0.062, y0], [s * 0.071, y1]], 0.0022, shade(skin, 0.86)); // crow's feet
  }
  if (old) m.line([[-0.024, 0.169], [0, 0.171], [0.024, 0.169]], 0.0024, shade(skin, 0.88));
  // the mouth: a small smile, its corners tucked up
  const lip = LIPS[L.lips]!.rgb ?? mix(skin, hx("#8a332c"), 0.62), my = 0.059;
  if (L.lips) m.line([[-0.0195, my + 0.0075], [-0.011, my + 0.0015], [0, my], [0.011, my + 0.0015], [0.0195, my + 0.0075]], (t) => 0.0028 + 0.0066 * Math.sin(Math.PI * t), lip);
  else m.line([[-0.0215, my + 0.009], [-0.0165, my + 0.0045], [-0.0085, my + 0.001], [0, my], [0.0085, my + 0.001], [0.0165, my + 0.0045], [0.0215, my + 0.009]], (t) => 0.0026 + 0.0018 * Math.sin(Math.PI * t), lip);
  }
  // warmth where the blood is near: the cheeks; and shade under the chin
  if (TOON) toonShade(L, m); else m.wash((p) => { const x = Math.abs(p[0]), hollow = H.cut && p[2] < 0.03 ? H.cut * 0.1 * Math.exp(-sq((x - 0.082) / 0.02) - sq((p[1] - 0.056) / 0.02)) : 0, c = 0.5 * Math.exp(-sq((Math.abs(p[0]) - 0.06) / 0.03) - sq((p[1] - 0.076) / 0.03)) * (p[2] < 0 ? 1 : 0), u = 1 - 0.14 * clamp((0.03 - H.drop - p[1]) / 0.03, 0, 1) - hollow - (H.cut && p[1] < edge(Math.atan2(p[0], CZ - p[2])) - 0.002 + (Math.hypot(p[0], p[2] - CZ) < 0.06 ? 0.02 : 0) ? 0.1 : 0); return [u, u * (1 - 0.1 * c), u * (1 - 0.13 * c)]; });

  // what stands proud: brows, nose, ears
  if (!TOON && L.brows >= 2 && L.brows < 4) for (const s of [-1, 1]) {
    const z = (x: number, y: number) => faceZ(H, x, y) - 0.002;
    const p: V2[] = [[0.018, 0.1475], [0.031, 0.1535], [0.046, 0.153], [0.0585, 0.145]];
    m.add(tube(p.map(([x, y]) => [s * x, y, z(s * x, y)]), L.brows === 3 ? [0.0062, 0.0088, 0.0082, 0.003] : [0.0038, 0.006, 0.0056, 0.0022], brow, 6));
  }
  m.add(nose(L, H, skin));
  const ear = shade(skin, 0.97);
  if (![4, 5, 16, 17].includes(L.hair)) for (const s of [-1, 1]) { // (long loose hair lies over them)
    const e = ball([0, 0, 0], 0.0105, 0.0235, 0.0165, ear, TOON ? 11 : 8, TOON ? 7 : 5).lean(-s * 0.18, 0, 0).shift(s * rowAt(H, 0.108)[0], 0.108, 0.014);
    const c: V3 = [s * (rowAt(H, 0.108)[0] + 0.0085), 0.109, 0.01];
    e.dot(c, [s, 0, -0.35], 0.0075, mix(shade(skin, 0.82), hx("#c0564a"), 0.12), 8);
    m.add(e);
  }
  return m;
}
/** the nose: a bridge from between the eyes down to a tip, with two wings */
function nose(L: Look, H: HeadShape, skin: RGB): Low {
  const m = new Low(), S = [ // bridge top, bridge width, tip height, how far it stands out, wing width, underside
    { top: 0.103, bw: 0.004, tip: 0.0905, out: 0.011, w: 0.0095, base: 0.081 }, // button
    { top: 0.11, bw: 0.005, tip: 0.0905, out: 0.0155, w: 0.0135, base: 0.0785 }, // round
    { top: 0.12, bw: 0.0075, tip: 0.0905, out: 0.0215, w: 0.0185, base: 0.0765 }, // big
    { top: 0.126, bw: 0.0055, tip: 0.0865, out: 0.0205, w: 0.0115, base: 0.0765 }, // long
    { top: 0.119, bw: 0.005, tip: 0.0945, out: 0.0185, w: 0.0105, base: 0.0805 }, // upturned
  ][L.nose] ?? { top: 0.11, bw: 0.005, tip: 0.0905, out: 0.0155, w: 0.0135, base: 0.0785 };
  const N = S;
  const z = (x: number, y: number, o: number): V3 => [x, y, faceZ(H, x, y) - o];
  if (TOON) return toonNose(L, S, z);
  const r = (y: number, w: number, o: number): V3[] => [z(-w, y, -0.004), z(-w * 0.8, y, o * 0.45), z(-w * 0.32, y, o), z(w * 0.32, y, o), z(w * 0.8, y, o * 0.45), z(w, y, -0.004)];
  m.add(loft([r(N.top, N.bw, 0.0015), r(lerp(N.top, N.tip, 0.6), lerp(N.bw, N.w, 0.55), N.out * 0.62), r(N.tip, N.w, N.out), r(lerp(N.tip, N.base, 0.6), N.w * 0.95, N.out * 0.82), r(N.base, N.w * 0.6, N.out * 0.25)], skin).wash((p) => { const t = clamp((N.top - p[1]) / (N.top - N.tip), 0, 1); return [1, 1 - 0.045 * t, 1 - 0.06 * t]; })); // (a little rosy at the tip)
  return m;
}

// ───────────────────────── hair ─────────────────────────
/** a hairline: the hair's lower edge by angle from the front (degrees, both sides alike) */
type Line = [number, number][];
const SHORT: Line = [[0, 0.192], [30, 0.19], [45, 0.181], [57, 0.158], [66, 0.118], [76, 0.112], [85, 0.142], [98, 0.147], [110, 0.112], [126, 0.068], [142, 0.052], [180, 0.046]];
const HIGH: Line = [[0, 0.198], [40, 0.194], [56, 0.178], [68, 0.16], [80, 0.152], [104, 0.15], [120, 0.128], [180, 0.112]];
const deg = (a: number) => { const d = Math.abs(((a * 180) / Math.PI) % 360); return d > 180 ? 360 - d : d; };
/** columns of the hair, closer together where the hairline turns: round the ears, or at the edge of a face opening */
const COLS = [0, 15, 30, 45, 57, 66, 76, 85, 98, 110, 126, 142, 161, 180].flatMap((d) => (d === 0 || d === 180 ? [d] : [d, 360 - d])).sort((a, b) => a - b).map(rad);
const OPEN = [0, 15, 30, 42, 50, 57, 66, 80, 95, 112, 130, 146, 163, 180].flatMap((d) => (d === 0 || d === 180 ? [d] : [d, 360 - d])).sort((a, b) => a - b).map(rad);

type Cap = { cols?: number[]; line: Line | ((a: number) => number); out: (a: number, y: number, t: number, i: number, j: number) => number; k: RGB | ((row: number, col: number) => RGB); rows?: number; edge?: number; hang?: (a: number, y: number, i: number) => V3; pow?: number; ys?: (t: number, y1: number) => number };
/** how a hat presses the hair: out at a height becomes at most so much under the band */
type Press = (y: number) => number;
/** hair grown from the scalp: from the crown down to the hairline, following the head; below the ears it can `hang` */
function capOf(H: HeadShape, c: Cap, press: Press | null): Low {
  const cols = c.cols ?? COLS, R = c.rows ?? 6, lineAt = typeof c.line === "function" ? c.line : (a: number) => along(c.line as Line, deg(a));
  const outer: V3[][] = [], inner: V3[][] = [];
  cols.forEach((a, i) => {
    const y1 = lineAt(a), o: V3[] = [], n: V3[] = [];
    for (let j = 0; j <= R; j++) {
      const t = j / R, y = c.ys ? c.ys(t, y1) : TOP - (TOP - y1) * Math.pow(t, c.pow ?? 1.9);
      let d = c.out(a, y, t, i, j) * (j === R ? c.edge ?? 0.55 : 1); if (j === 0) d = c.out(0, y, 0, 0, 0) * 0.7;
      if (press) d = Math.min(d, press(y));
      if (c.hang && y < 0.125) { const p = c.hang(a, y, i); o.push(p); const k = 0.012 / Math.max(0.03, Math.hypot(p[0], p[2])); n.push([p[0] * (1 - k), p[1], p[2] * (1 - k)]); }
      else { o.push(headAt(H, a, y, d)); n.push(headAt(H, a, y, -0.005)); }
    }
    outer.push(o); inner.push(n);
  });
  // (the inside only shows where the hair hangs clear of the head)
  return sheet(outer, inner, c.k, true, (j, i) => !c.hang || inner[i]![j + 1]![1] > 0.12);
}
/** rows spread evenly along the hair's way: round the dome of the crown, then straight down */
const overDome = (t: number, y1: number) => {
  const mid = 0.125, r = TOP - mid, dome = y1 < mid ? (Math.PI / 2) * r : Math.acos((y1 - mid) / r) * r, s = t * (dome + Math.max(0, mid - y1));
  return s <= dome ? mid + r * Math.cos(s / r) : mid - (s - dome);
};
/** the painted film's hair: twice the columns and more rows, its clumps rounded into waves, a little fuller all over */
function smoothCap(c: Cap): Cap {
  const cols = c.cols ?? COLS, two: number[] = [];
  cols.forEach((a, i) => { two.push(a); const b = i + 1 < cols.length ? cols[i + 1]! : cols[0]! + 2 * Math.PI; two.push((a + b) / 2); });
  /** a column between two is as far out as the two are on average */
  const mid = <T>(i: number, f: (k: number) => T, mean: (a: T, b: T) => T) => (i & 1 ? mean(f((i - 1) / 2), f(((i + 1) / 2) % cols.length)) : f(i / 2));
  const out: Cap["out"] = (a, y, t, i, j) => mid(i, (k) => c.out(a, y, t, k, j), (p, q) => (p + q) / 2) + 0.004 * Math.sin(Math.PI * Math.min(1, t * 1.1));
  const hang = c.hang;
  // hanging hair ends in soft points rather than a straight hem
  const at = typeof c.line === "function" ? c.line : (a: number) => along(c.line as Line, deg(a));
  const line = hang ? (a: number) => at(a) - (deg(a) > 70 ? 0.012 * Math.max(0, Math.cos(a * 7)) : 0) : c.line;
  return { ...c, line, cols: two, rows: (c.rows ?? 6) + 2, ys: overDome, out, hang: hang && ((a, y, i) => (i < 0 ? hang(a, y, i) : mid(i, (k) => hang(a, y, k), (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] as V3))) };
}
const wobble = (i: number, j: number) => { const x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); };

/** a thick coat or jumper: long hair and beards lie further out over it */
const bulky = (L: Look) => { const t = wearOf(L).top.kind; return t === "peacoat" || t === "jumper"; };
function hairOf(L: Look, H: HeadShape, hat: Hat | null, w: Weather): Low {
  const m = new Low(), k = HAIR_COLOURS[L.hairColour]!.rgb, d = shade(k, 0.8), st = L.hair, press = hat?.press ?? null, bare = !hat || hat.open;
  let drape: Cap["hang"] | null = null; // (where long hair hangs: the painted film's locks lie on it)
  /** the scalp's hair; `comb`: how much darker the furrows between its clumps are painted (soft streaks from the crown down) */
  const cap = (c: Omit<Cap, "k"> & { k?: Cap["k"]; comb?: number }) => {
    const cols = c.cols ?? COLS, q = c.comb ?? 0.13, plain = typeof c.line === "function" ? c.line : (a: number) => along(c.line as Line, deg(a));
    if (c.hang) drape = c.hang;
    m.add(capOf(H, TOON ? smoothCap({ k, ...c, line: plain }) : { k, ...c, line: plain }, press).wash((p) => {
      const a = Math.atan2(p[0], CZ - p[2]); let best = 9, at = 0; for (let i = 0; i < cols.length; i++) { const g = Math.abs(cols[i]! - a) % (2 * Math.PI), e = Math.min(g, 2 * Math.PI - g); if (e < best) { best = e; at = i; } }
      return at & 1 ? 1.02 : 1 - q * clamp((0.236 - p[1]) / 0.03, 0, 1);
    }));
  };
  /** the hair falls in clumps: every other column stands out, more toward the ends */
  const ridge = (i: number, t: number, deep = 0.003) => (i & 1 ? deep : -deep) * clamp(t * 1.8, 0, 1) * (TOON ? 0.3 : 1); // (the painted film's hair is smooth)
  /** one lock of hair lying on the head: from (angle, height) to (angle, height), `w` wide and tapering to a point, its
   * middle lifted by `up`; `o` is how far out it lies */
  const lock = (a0: number, y0: number, a1: number, y1: number, w: number, o = 0.014, up = 0.006, c: RGB = k) => {
    const n = 4, P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = rad(lerp(a0, a1, t * t * 0.45 + t * 0.55)), y = lerp(y0, y1, t); return headAt(H, a, y, Math.min(press?.(y) ?? 1, o + up * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.1)) - 0.004 * t)); });
    const R = [0.5, 0.92, 1, 0.72, 0.1];
    m.add(loft(P.map((p, i) => {
      const q = norm(sub(P[Math.min(n, i + 1)]!, P[Math.max(0, i - 1)]!)), u = norm([p[0], (p[1] - 0.11) * 0.8, p[2] - CZ]), v: V3 = norm([q[1] * u[2] - q[2] * u[1], q[2] * u[0] - q[0] * u[2], q[0] * u[1] - q[1] * u[0]]), W = w * R[i]!, h = 0.0075 * R[i]!;
      return ([[-1, -0.35], [-0.55, 0.7], [0.55, 0.7], [1, -0.35]] as const).map(([x, e]) => [p[0] + v[0] * x * W + u[0] * e * h, p[1] + v[1] * x * W + u[1] * e * h, p[2] + v[2] * x * W + u[2] * e * h] as V3);
    }), c));
  };
  /** a fringe of locks: each [from angle, from height, to angle, to height, width] */
  const fringe = (l: [number, number, number, number, number][], o = 0.014, up = 0.007) => { if (bare && !TOON) l.forEach(([a0, y0, a1, y1, w], i) => lock(a0, y0, a1, y1, w, o + i * 0.0015, up, i & 1 ? mix(k, d, 0.2) : k)); };
  // how far the back of the neck and shoulders reach at a height, so long hair lies outside the clothes
  const B = bodyOf(L), bulk = w.oilskin ? 0.022 : bulky(L) ? 0.038 : 0.01;
  // (and further out the lower it hangs, the more so on a rounded back: the head turns against the shoulders)
  const clear = (y: number) => (y > 0.03 ? 0 : 0.014 * B.stoop + (chestBack(B, y * HEAD + B.headY) * 1.06 + 0.035 + bulk + 0.014 - 0.035 - B.headZ) / HEAD - y * (0.1 + 0.3 * B.stoop));
  /** hair falling straight from the widest part of the head; `flare` widens it, `under` turns the ends in */
  const fall = (bottom: number, out: number, spread = 0, under = 0.16, wave = 0) => (a: number, y: number, i = -1): V3 => {
    const flare = TOON ? spread * 1.5 + 0.09 : spread, curl = TOON ? under + 0.09 : under; // (the painted film's long hair swings out in a soft bell and curls under)
    const p = headAt(H, a, 0.125, out + (i < 0 ? 0 : ridge(i, 1))), e = clamp((bottom + 0.035 - y) / 0.035, 0, 1), s = 1 + flare * clamp((0.12 - y) / 0.2, 0, 1) - curl * e + wave * Math.sin(y * 75 + deg(a) * 0.04);
    let x = p[0] * s, z = CZ + (p[2] - CZ) * s;
    if (deg(a) > 95) { const c = clear(y) * (0.8 + 0.2 * clamp((deg(a) - 95) / 45, 0, 1)); if (z < c + (i & 1 ? 0.004 : 0)) z = c + (i > 0 && i & 1 ? 0.004 : 0); if (y < 0) x *= 1 - 0.1 * clamp(-y / 0.1, 0, 1); }
    return [x, y, z];
  };
  /** the lower edge of open hair: a fringe over the face, the sides down to `side`, the back to `back` */
  const open = (fringe: number, side: number, back: number, from = 57): ((a: number) => number) => (a) => {
    const g = deg(a); return g <= from - 6 ? fringe - 0.012 * Math.max(0, g - 25) / 25 : g < from ? fringe - 0.02 : g < 100 ? side : along([[100, side], [116, back + (side - back) * 0.25], [140, back]], g);
  };
  /** a swept fringe or quiff over the forehead */
  const quiff = (h: number, back = 0) => { if (bare && !TOON) for (let i = 0; i < 4; i++) { const z = i * 0.021 + back; m.add(tube([[-0.062, 0.196 - i * 0.002, -0.064 + z], [-0.032, 0.219 + h * 0.8, -0.089 + z], [0.012, 0.225 + h, -0.09 + z], [0.052, 0.212 + h * 0.5, -0.07 + z], [0.077, 0.185, -0.045 + z]], [0.006, 0.019, 0.0215, 0.0175, 0.004], i & 1 ? d : k, 6)); } };
  switch (st) {
    case 20: break; // bald
    case 0: { // balding: a horseshoe round the back
      const o: V3[][] = [], n: V3[][] = [];
      for (let i = 0; i <= 14; i++) { const a = rad(72 + (i / 14) * 216), g = deg(a), lo = along(SHORT, g), hi = along([[70, 0.135], [84, 0.163], [180, 0.168]], g); const col = [lo, (lo + hi) / 2, hi];
        o.push(col.map((y, j) => headAt(H, a, y, Math.min(press?.(y) ?? 1, j === 1 ? 0.012 : 0.005)))); n.push(col.map((y) => headAt(H, a, y, -0.004))); }
      m.add(sheet(o, n, k, false, () => true)); break;
    }
    case 1: cap({ line: SHORT, out: (a, _y, t, i) => 0.0095 + ridge(i, t, 0.0015) }); fringe([[-52, 0.214, -30, 0.18, 0.017], [-30, 0.22, -8, 0.179, 0.018], [-6, 0.222, 14, 0.18, 0.018], [18, 0.22, 36, 0.179, 0.018], [38, 0.212, 54, 0.168, 0.016]], 0.008, 0.005); break; // cropped
    case 8: cap({ line: HIGH, comb: 0, out: () => 0.0035, k: mix(k, SKINS[L.skin]!.rgb, 0.25) }); break; // buzz cut
    case 2: cap({ line: SHORT, out: (a, y) => 0.008 + 0.012 * clamp((y - 0.15) / 0.06, 0, 1) }); quiff(0.014); break; // swept
    case 9: // side parting: combed over from a dark line on the left
      cap({ line: SHORT, out: (a, y) => 0.009 + clamp((y - 0.14) / 0.08, 0, 1) * (Math.sin(a) > -0.35 ? 0.014 : 0.003) });
      if (bare) for (let i = 0; i < 4; i++) m.add(tube([[-0.034 + i * 0.008, 0.222 - i * 0.004, -0.05 + i * 0.012], [0.004 + i * 0.01, 0.226 - i * 0.003, -0.083 + i * 0.01], [0.05 + i * 0.004, 0.2, -0.078 + i * 0.012], [0.079, 0.172, -0.045 + i * 0.013]], [0.007, 0.016, 0.0145, 0.004], i & 1 ? d : k, 6));
      break;
    case 10: // afro
      cap({ cols: COLS, comb: 0, rows: 7, line: [[0, 0.19], [40, 0.186], [58, 0.155], [70, 0.105], [90, 0.078], [120, 0.06], [180, 0.045]], out: (a, y, t, i, j) => (0.05 + 0.007 * wobble(i, j)) * lerp(0.92, 1, Math.min(1, t * 2)) , edge: 0.72 }); break;
    case 3: { // curly
      cap({ line: SHORT, comb: 0, out: (_a, _y, _t, i, j) => 0.018 + 0.008 * wobble(i, j) });
      const curl: [number, number][] = [[-36, 0.2], [-12, 0.21], [14, 0.207], [38, 0.198], [-66, 0.172], [68, 0.17], [-100, 0.172], [100, 0.175], [-135, 0.15], [135, 0.152], [180, 0.14], [-155, 0.095], [155, 0.095], [180, 0.19], [-60, 0.215], [62, 0.215], [-120, 0.21], [120, 0.21], [-165, 0.12], [150, 0.19], [-150, 0.17]];
      curl.forEach(([g, y], i) => { if (press && y > 0.155) return; const p = headAt(H, rad(g), y, 0.0085); m.add(ball(p, 0.0295, 0.026, 0.0295, i % 3 ? k : mix(k, d, 0.5), 7, 4)); });
      break;
    }
    case 14: // pixie
      cap({ line: [[0, 0.19], [30, 0.186], [45, 0.172], [57, 0.148], [66, 0.1], [76, 0.094], [85, 0.124], [98, 0.13], [110, 0.1], [126, 0.05], [180, 0.034]], out: (a, y, t, i) => 0.012 + 0.007 * Math.sin(Math.PI * t) + ridge(i, t) });
      fringe([[-34, 0.226, -56, 0.142, 0.017], [-34, 0.232, -30, 0.166, 0.02], [-30, 0.236, -4, 0.157, 0.0225], [-26, 0.238, 20, 0.155, 0.0235], [-18, 0.238, 42, 0.15, 0.022], [0, 0.234, 60, 0.128, 0.019]]); break;
    case 4: cap({ cols: OPEN, rows: 8, line: open(0.18, 0.022, 0.012), out: (a, _y, t, i) => 0.0145 + ridge(i, t, 0.0035), hang: fall(0.015, 0.0145, 0.12, 0.14) });
      fringe([[-46, 0.216, -52, 0.135, 0.0165], [-34, 0.224, -36, 0.153, 0.0175], [-18, 0.23, -19, 0.156, 0.0185], [0, 0.232, 0, 0.158, 0.019], [18, 0.23, 19, 0.156, 0.0185], [34, 0.224, 36, 0.153, 0.0175], [46, 0.216, 52, 0.135, 0.0165]], 0.0155, 0.003); break; // bob
    case 5: cap({ cols: OPEN, rows: 9, line: open(0.193, 0.0, -0.13), out: (a, _y, t, i) => 0.013 + ridge(i, t, 0.0035), hang: fall(-0.13, 0.013, 0.1, 0.07) });
      fringe([[14, 0.229, 58, 0.128, 0.023], [6, 0.231, 34, 0.164, 0.022], [-24, 0.229, -60, 0.122, 0.024], [-8, 0.232, -42, 0.154, 0.025]]); break; // long
    case 16: cap({ cols: OPEN, rows: TOON ? 10 : 12, line: open(0.19, -0.008, -0.12), out: (a, y, t, i) => 0.015 + 0.004 * Math.sin(y * 75) + ridge(i, t, 0.003), hang: fall(-0.12, 0.016, 0.22, 0.1, 0.045) });
      fringe([[-14, 0.229, -58, 0.126, 0.023], [-4, 0.231, -34, 0.164, 0.022], [24, 0.229, 60, 0.12, 0.024], [8, 0.232, 42, 0.154, 0.025]]); break; // long and wavy
    case 17: { // shoulder curls
      cap({ cols: OPEN, rows: 8, line: open(0.188, 0.02, 0.0), out: () => 0.014, hang: fall(0.0, 0.016, 0.22, 0) });
      fringe([[-6, 0.23, -58, 0.13, 0.024], [4, 0.231, -34, 0.162, 0.024], [30, 0.228, 60, 0.124, 0.023], [18, 0.232, 44, 0.158, 0.023]]);
      for (const s of [-1, 1]) for (const [g, y, r] of [[62, 0.05, 0.021], [70, 0.012, 0.023], [92, 0.07, 0.023], [98, 0.018, 0.026], [128, 0.05, 0.025], [140, 0.002, 0.027], [166, 0.045, 0.024], [170, -0.006, 0.026]] as const) { const p = fall(0, 0.018, 0.22, 0)(rad(s * g), y); m.add(ball(p, r, r * 0.9, r, (g + r * 1000) % 3 > 1 ? mix(k, d, 0.5) : k, 6, 4)); }
      break;
    }
    case 6: case 15: case 7: case 12: { // pulled back: a bun, a top knot, a ponytail, a braid
      cap({ line: SHORT, out: (a, _y, t, i) => 0.0085 + ridge(i, t, 0.0022) });
      fringe([[-8, 0.236, -50, 0.176, 0.019], [-4, 0.237, -26, 0.186, 0.02], [4, 0.237, 24, 0.186, 0.02], [8, 0.236, 50, 0.176, 0.019]], 0.008, 0.004);
      if (st === 15) { if (bare) { m.add(ball([0, 0.274, 0.03], 0.034, 0.03, 0.034, k, 8, 5), tube([[0, 0.232, 0.024], [0, 0.252, 0.027]], [0.02, 0.017], d, 8)); } break; }
      const y0 = hat ? 0.09 : st === 6 ? 0.2 : 0.175, back = headAt(H, Math.PI, y0, 0)[2];
      if (st === 6) { m.add(ball([0, y0 + (hat ? 0 : 0.022), back + 0.026], 0.045, 0.041, 0.037, k, 9, 6), tube([[0, y0, back - 0.004], [0, y0 + (hat ? 0 : 0.008), back + 0.012]], [0.033, 0.035], d, 9)); break; }
      const zAt = (y: number, o: number) => Math.max(back + o, clear(y) + 0.014);
      m.add(tube([[0, y0, back - 0.006], [0, y0 - 0.004, back + 0.02]], [0.018, 0.019], hx("#b5443a"), 8));
      if (st === 7) m.add(tube([[0, y0 - 0.002, back + 0.014], [0, y0 - 0.02, back + 0.042], [0, 0.07, zAt(0.07, 0.046)], [0, 0.0, zAt(0, 0.036)], [0, -0.075, zAt(-0.075, 0.03)]], [0.016, 0.033, 0.0385, 0.032, 0.004], k, 8));
      else { for (let i = 0; i < 7; i++) { const y = lerp(y0 - 0.012, -0.1, i / 6); m.add(ball([(i & 1 ? 1 : -1) * 0.006, y, zAt(y, 0.03) + 0.004], 0.0315 - i * 0.0017, 0.0275, 0.0245, i & 1 ? mix(k, d, 0.5) : k, 7, 4)); }
        m.add(tube([[0, -0.108, zAt(-0.108, 0.03) + 0.004], [0, -0.122, zAt(-0.122, 0.03) + 0.004]], [0.0135, 0.0135], hx("#b5443a"), 7), tube([[0, -0.12, zAt(-0.12, 0.03) + 0.004], [0, -0.15, zAt(-0.15, 0.03) + 0.004]], [0.014, 0.004], k, 6)); }
      break;
    }
    case 13: // two braids, over the shoulders in front
      cap({ line: [...SHORT.filter(([g]) => g < 60), [66, 0.1], [100, 0.085], [180, 0.05]], out: (a, _y, t, i) => 0.009 + ridge(i, t, 0.0025) });
      fringe([[0, 0.238, -24, 0.184, 0.02], [-3, 0.237, -52, 0.166, 0.02], [0, 0.238, 24, 0.184, 0.02], [3, 0.237, 52, 0.166, 0.02]], 0.0085, 0.004);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) { const t = i / 5; m.add(ball([s * (0.094 + 0.012 * Math.sin(t * 2.2)), lerp(0.082, -0.05, t), 0.028 - 0.075 * t * t], 0.0245 - i * 0.0012, 0.022, 0.0235, i & 1 ? mix(k, d, 0.5) : k, 7, 4)); }
        m.add(ball([s * 0.104, -0.066, -0.05], 0.013, 0.008, 0.013, hx("#b5443a"), 7, 3), tube([[s * 0.104, -0.068, -0.05], [s * 0.104, -0.095, -0.054]], [0.013, 0.003], k, 6));
      }
      break;
    case 19: // puffs: two round bunches high at the back
      cap({ line: SHORT, out: (a, _y, t, i) => 0.0085 + ridge(i, t, 0.0022) });
      fringe([[0, 0.237, -26, 0.186, 0.02], [-4, 0.236, -52, 0.174, 0.019], [0, 0.237, 26, 0.186, 0.02], [4, 0.236, 52, 0.174, 0.019]], 0.008, 0.004);
      for (const s of [-1, 1]) { const y = hat && !hat.open ? 0.085 : 0.205, c: V3 = [s * (hat && !hat.open ? 0.112 : 0.092), y, 0.05]; m.add(ball(c, 0.045, 0.043, 0.045, k, 9, 6)); }
      break;
    case 11: { // locs
      cap({ line: SHORT, out: (_a, _y, _t, i) => 0.0095 + (i & 1) * 0.0055 });
      const gs = [66, 82, 98, 114, 130, 146, 162, 180];
      gs.forEach((g, i) => { for (const s of g === 180 ? [1] : [-1, 1]) { const a = rad(s * g), end = g < 90 ? 0.0 : -0.065 - 0.02 * wobble(i, s + 3), f = fall(end, 0.012, 0.12, 0); const top = headAt(H, a, 0.175, 0.003); m.add(tube([top, f(a, 0.115), f(a, lerp(0.045, end, 0.35)), f(a, end)], [0.009, 0.0155, 0.0155, 0.007], (i + (s > 0 ? 1 : 0)) & 1 ? mix(k, d, 0.6) : k, 6)); } });
      break;
    }
    case 18: // mullet
      cap({ cols: OPEN, rows: 8, line: (a) => { const g = deg(a); return g < 104 ? along(SHORT, g) : along([[104, 0.14], [118, 0.03], [140, -0.04], [180, -0.05]], g); }, out: (_a, y) => 0.01 + 0.01 * clamp((y - 0.16) / 0.05, 0, 1), hang: fall(-0.05, 0.012, 0.1, -0.05) }); quiff(0.004); break;
    case 21: // mohawk
      cap({ line: HIGH, comb: 0, out: () => 0.003, k: mix(k, SKINS[L.skin]!.rgb, 0.4) });
      if (bare) { // the crest: a fin from the forehead over to the nape, its edge cut in points
        const n = 12, sec = Array.from({ length: n + 1 }, (_, i) => { const a = rad(-58 + i * 14.5), c = Math.cos(a), q = Math.sin(a), y = 0.13 + 0.108 * c, z = CZ + 0.103 * q, h = (0.034 + (i & 1) * 0.022) * Math.sin(Math.PI * (0.12 + (0.8 * i) / n)) + 0.004, up = (o: number, x: number): V3 => [x, y + c * o, z + q * o + (o > 0.01 ? 0.008 : 0)]; return [up(-0.012, -0.017), up(h * 0.55, -0.0125), up(h, 0), up(h * 0.55, 0.0125), up(-0.012, 0.017)]; });
        m.add(loft(sec, (r) => (r & 1 ? d : k)));
      }
      break;
    case 22: { // slicked back
      cap({ line: [[0, 0.2], [30, 0.202], [46, 0.19], [60, 0.156], [72, 0.116], [80, 0.116], [86, 0.146], [104, 0.146], [116, 0.09], [180, 0.022]], rows: 8, out: (a, y, t, i) => 0.011 + 0.007 * Math.sin(Math.PI * t) + ridge(i, t, 0.0035), hang: fall(0.02, 0.012, 0, 0.0) }); break;
    }
  }
  if (TOON) return shine(m.add(toonLocks(H, L, press, !!bare, drape)));
  // darker toward the nape and the inside, catching the light over the crown
  return m.wash((p) => lerp(0.86, 1.1, clamp((p[1] - 0.02) / 0.2, 0, 1)));
}

// ───────────────────────── facial hair ─────────────────────────
/** how far the chest stands out under a long beard (a deeper chest pushes the beard forward) */
const chestFront = (B: Body) => B.depth + B.belly[0] * Math.exp(-sq((0.3 - B.belly[1]) / B.belly[2]));
/** a beard grown over the jaw: its top edge (the cheek line) and bottom by angle, how thick, how it narrows below the chin */
function jawHair(H: HeadShape, o: { to: number; top: Line; bottom: (g: number) => number; out: (g: number, t: number) => number; taper?: number; fwd?: number; k: RGB | ((r: number, c: number) => RGB); cols?: number; rows?: number; point?: (p: V3, g: number, t: number) => V3 }): Low {
  const C = o.cols ?? 12, R = o.rows ?? 5, foot = H.cut ? H.rows[0]![0] + 0.003 : 0.028 - H.drop * 0.6, /* (the chin's height: below it the beard hangs free) */ outer: V3[][] = [], inner: V3[][] = [];
  for (let i = 0; i <= C; i++) {
    const g = -o.to + (2 * o.to * i) / C, a = rad(g), y0 = along(o.top, Math.abs(g)), y1 = o.bottom(Math.abs(g)) - H.drop, po: V3[] = [], pi: V3[] = [];
    for (let j = 0; j <= R; j++) {
      const t = j / R, y = lerp(y0, y1, t), d = o.out(Math.abs(g), t) * (j === 0 ? 0.45 : 1), s = clamp((foot - y) / 0.13, 0, 1);
      let p = headAt(H, a, Math.max(foot, y), d);
      // (drawn in slowly at first, so the beard keeps the jaw's width before it comes to its end)
      if (y < foot) { const kx = 1 - (o.taper ?? 0.5) * s * (0.45 + 0.55 * Math.min(1, s * 1.6)), z = -0.05; p = [p[0] * kx, y, z + (p[2] - z) * kx - (o.fwd ?? 0) * Math.min(1, s * 1.6)]; }
      if (o.point) p = o.point(p, g, t);
      po.push(p);
      pi.push(y < foot - 0.008 ? [p[0] * 0.35, y + 0.008, lerp(p[2], -0.045, 0.65)] : headAt(H, a, Math.max(foot - 0.008, y), -0.004));
    }
    outer.push(po); inner.push(pi);
  }
  return sheet(outer, inner, o.k, false, () => true);
}
const CHEEK: Line = [[0, 0.049], [12, 0.05], [22, 0.066], [38, 0.074], [55, 0.082], [68, 0.1], [80, 0.12]];
const FULL: Line = [[0, 0.07], [18, 0.072], [38, 0.078], [55, 0.085], [68, 0.102], [80, 0.12]];
function beardOf(L: Look, H: HeadShape): Low {
  const m = new Low(), dye = beardDye(L), hair = HAIR_COLOURS[dye]!.rgb, bd = L.beard, proud = Math.max(0, chestFront(bodyOf(L)) - chestFront(bodyOf({ ...L, build: 0 }))) / HEAD + Math.max(0, bodyOf(L).headZ + 0.035) / HEAD, coat = (bulky(L) ? 0.026 : 0) + proud, k: RGB = dye === 2 ? hx("#6b4224") : shade(hair, 0.93), d = shade(k, 0.92), mo = shade(k, dye === 0 ? 1.5 : 0.78);
  const strands = (_r: number, c: number) => (c % 3 === 1 ? d : k);
  const z = (x: number, o: number) => faceZ(H, clamp(x, -0.075, 0.075), 0.084) - o + sq(Math.max(0, Math.abs(x) - 0.06)) * 8;
  /** a moustache: each half a tapering tube from under the nose along `p` */
  const stache = (p: V2[], r: number[], o: number, flat = 0.75) => { for (const s of [-1, 1]) m.add(tube(p.map(([x, y]) => [s * x, y - (TOON ? 0.011 : 0.0055), z(x, o)]), TOON ? r.map((q) => q * 0.82) : r, mo, 7, flat)); }; // (the painted film's nose ends lower and finer)
  const plain = (o = 0.004) => stache([[0.001, 0.0865], [0.013, 0.0865], [0.027, 0.081], [0.038, 0.071]], [0.0075, 0.0088, 0.0074, 0.002], o);
  const curly = (o: number) => stache([[0.001, 0.0865], [0.02, 0.086], [0.045, 0.079], [0.068, 0.0775], [0.087, 0.0855], [0.0965, 0.1], [0.092, 0.1125], [0.081, 0.1125], [0.0785, 0.1035]], [0.009, 0.0122, 0.0112, 0.0092, 0.0074, 0.0058, 0.0048, 0.0038, 0.0025], o, 0.9);
  switch (bd) {
    case 2: plain(); break;
    case 3: curly(0.006); break;
    case 4: plain(); m.add(jawHair(H, { to: 26, cols: 6, rows: 4, top: [[0, 0.046], [26, 0.05]], bottom: (g) => along([[0, -0.022], [13, -0.008], [26, 0.026]], g), out: (g, t) => 0.009 + 0.004 * t, taper: 1.6, k })); break; // goatee
    case 5: plain(0.007); m.add(jawHair(H, { to: 82, top: CHEEK, bottom: (g) => along([[0, -0.008], [40, 0.0], [82, 0.055]], g), out: () => 0.0095, taper: 1.2, k: strands })); break; // short beard
    case 6: curly(0.021); m.add(jawHair(H, { to: 84, rows: 7, top: FULL, bottom: (g) => along([[0, -0.082], [14, -0.066], [28, -0.07], [42, -0.046], [58, -0.026], [84, 0.045]], g), out: (g, t) => 0.012 + 0.016 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)) + 0.003 * Math.cos(g * 0.22) * t, taper: 0.62, fwd: coat, k: strands, cols: 14 })); break; // big beard
    case 7: stache([[0.001, 0.089], [0.016, 0.0885], [0.034, 0.081], [0.046, 0.066], [0.049, 0.053]], [0.0115, 0.0142, 0.0135, 0.0105, 0.004], 0.006, 0.8); break; // walrus
    case 8: for (const s of [-1, 1]) { // mutton chops
      const o: V3[][] = [], n: V3[][] = []; for (let i = 0; i <= 5; i++) { const g = lerp(34, 82, i / 5), y0 = along([[34, 0.062], [55, 0.084], [70, 0.112], [82, 0.13]], g), y1 = along([[34, 0.034], [60, 0.024], [82, 0.05]], g); const c = [0, 1, 2, 3].map((j) => lerp(y0, y1, j / 3)); o.push(c.map((y, j) => headAt(H, rad(s * g), y, j === 0 ? 0.005 : 0.014))); n.push(c.map((y) => headAt(H, rad(s * g), y, -0.004))); }
      m.add(sheet(o, n, (_r, c) => (c & 1 ? d : k), false, () => true)); } break;
    case 9: m.add(jawHair(H, { to: 84, top: [[0, 0.035], [22, 0.037], [45, 0.05], [62, 0.078], [74, 0.112], [84, 0.13]], bottom: (g) => along([[0, -0.035], [40, -0.02], [84, 0.05]], g), out: () => 0.012, taper: 0.8, fwd: proud, k: strands })); break; // sailor's beard: no moustache
    case 10: stache([[0.001, 0.0855], [0.018, 0.087], [0.036, 0.0835], [0.052, 0.087], [0.06, 0.094]], [0.006, 0.0072, 0.0055, 0.0035, 0.0015], 0.004); m.add(jawHair(H, { to: 15, cols: 4, rows: 4, top: [[0, 0.045], [15, 0.046]], bottom: (g) => along([[0, -0.036], [15, 0.012]], g), out: (_g, t) => 0.008 + 0.003 * t, taper: 3, k })); break; // Van Dyke
    case 11: case 12: case 13: { // long: a wizard's point, a fork, a braid
      plain(0.017);
      const len = bd === 11 ? -0.2 : bd === 12 ? -0.13 : -0.045;
      m.add(jawHair(H, { to: 84, rows: bd === 13 ? 6 : 9, top: FULL, bottom: (g) => along([[0, len], [25, len + (bd === 11 ? 0.03 : 0.01)], [55, bd === 13 ? -0.01 : -0.05], [84, 0.05]], g), out: (g, t) => 0.012 + 0.011 * Math.sin(Math.PI * t), taper: bd === 11 ? 0.62 : 0.5, fwd: (bd === 13 ? 0 : 0.015) + coat, k: strands,
        point: bd === 12 ? (p, g, t) => (Math.abs(g) < 12 && p[1] < 0.0 ? [p[0], p[1] + 0.075 * clamp((t - 0.55) / 0.45, 0, 1), p[2] + 0.012] : p) : undefined }));
      if (bd === 13) { for (let i = 0; i < 5; i++) m.add(ball([(i & 1 ? 1 : -1) * 0.004, -0.043 - i * 0.026, -0.09 - i * 0.006], 0.0215 - i * 0.0022, 0.0175, 0.019 - i * 0.0015, i & 1 ? d : k, 7, 4)); m.add(ball([0, -0.168, -0.117], 0.0125, 0.007, 0.0125, hx("#c4993f"), 7, 3), tube([[0, -0.17, -0.117], [0, -0.195, -0.12]], [0.011, 0.003], k, 6)); }
      break;
    }
    case 14: m.add(jawHair(H, { to: 9, cols: 3, rows: 2, top: [[0, 0.049], [9, 0.049]], bottom: (g) => 0.02 + g * 0.001, out: () => 0.006, k })); break; // soul patch
  }
  if (TOON) m.move((p) => (p[1] > 0 ? [p[0] * 0.92, p[1] * 0.77, p[2]] : [p[0] * 0.95, p[1], p[2]])); // (the toon mouth sits a little lower)
  return m.wash((p) => lerp(1.06, 0.88, clamp((0.08 - p[1]) / 0.16, 0, 1)));
}

// ───────────────────────── hats ─────────────────────────
type Hat = { mesh: Low; press: Press; /** the crown of the head shows (a flower crown): hair on top stays */ open?: boolean;
  /** it covers all the hair (mail); and the face too (a great helm) */ bald?: boolean; shut?: boolean };
const N = 16, SZ = 1.13;
type Turn = { p: [r: number, y: number, k: RGB][]; warp?: (a: number, r: number, y: number) => [number, number]; n?: number; sz?: number; cz?: number };
/** a turned profile: rings from inside the band, out round the brim and up over the crown (each colour is the strip up to that point) */
function turn(o: Turn): Low {
  const n = o.n ?? N, sz = o.sz ?? SZ, cz = o.cz ?? CZ + 0.004;
  return loft(o.p.map(([r, y]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, [rr, yy] = o.warp && r ? o.warp(a, r, y) : [r, y]; return [rr * Math.sin(a), yy, cz - rr * sz * Math.cos(a)] as V3; })), (j) => o.p[j + 1]![2]);
}
/** a peak in front: an arc from the band, `len` long */
function peak(len: number, y: number, drop: number, k: RGB, r = 0.098, spread = 60): Low {
  const o: V3[][] = [], n: V3[][] = [];
  for (let i = 0; i <= 8; i++) { const g = lerp(-spread, spread, i / 8), a = rad(g), e = Math.pow(Math.cos((g / spread) * (Math.PI / 2)), 0.6), x = Math.sin(a), c = -Math.cos(a) * SZ;
    const at = (q: number): V3 => [x * (r + q * len * e * 0.55), y - drop * q * e, CZ + 0.004 + c * r - q * len * e];
    const col = [at(-0.1), at(0.55), at(1)]; o.push(col); n.push(col.map((p) => [p[0], p[1] - 0.007, p[2]] as V3)); }
  return sheet(o, n, k);
}
const pressAt = (band: number, under = 0.0035, above = 0.03): Press => (y) => (y >= band ? under : lerp(under, 0.06, clamp((band - y) / above, 0, 1)));

/** an iron hat, mail or a helmet (game/arms.ts, by id), for a head */
function helmOf(id: string, H: HeadShape): Hat | null {
  const m = new Low(), steel: RGB = hx("#a9b0b6"), dark: RGB = hx("#6d757c"), brass: RGB = hx("#c9a045");
  if (id === "kettle-hat") {
    m.add(turn({ n: 20, p: [[0.092, 0.181, dark], [0.172, 0.152, dark], [0.175, 0.157, steel], [0.112, 0.189, steel], [0.1115, 0.204, dark], [0.106, 0.232, steel], [0.086, 0.26, steel], [0.045, 0.279, steel], [0, 0.284, steel]], warp: (a, r, y) => [r, y - (r > 0.15 ? 0.008 * Math.max(0, Math.cos(a)) : 0)] }));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3; m.add(ball([0.112 * Math.sin(a), 0.1965, CZ + 0.004 - 0.112 * SZ * Math.cos(a)], 0.0045, 0.0045, 0.0045, brass, 5, 3)); }
    return { mesh: m, press: pressAt(0.172) };
  }
  if (id === "mail-coif") {
    const cols = [0, 14, 28, 40, 50, 58, 68, 82, 100, 122, 150, 180].flatMap((d) => (d === 0 || d === 180 ? [d] : [d, 360 - d])).sort((a, b) => a - b).map(rad), ring = (r: number, c: number): RGB => ((r + c) & 1 ? hx("#878f96") : hx("#7a828a"));
    m.add(capOf(H, { cols, rows: 9, pow: 1.4, line: [[0, 0.196], [28, 0.19], [40, 0.172], [50, 0.125], [58, 0.07], [68, 0.012], [82, -0.012], [180, -0.02]], out: (_a, y) => 0.012 + 0.012 * clamp((0.06 - y) / 0.06, 0, 1), k: ring, edge: 1.15 }, null));
    // (and up from the collar under the chin)
    m.add(jawHair(H, { to: 66, cols: 8, rows: 3, top: [[0, 0.018], [30, 0.028], [50, 0.052], [58, 0.075], [66, 0.09]], bottom: () => -0.03, out: () => 0.014, taper: 0.9, k: (r: number, c: number) => ring(r, c) }));
    return { mesh: m, press: () => 0.003, bald: true };
  }
  if (id === "great-helm") { // the spectacle helm: an iron cap with guards round the eyes and mail at the neck; the face shows
    const band: RGB = hx("#59616a"), cz = CZ + 0.004, sz = 1.16;
    const dome: [number, number][] = [[0.121, 0.188], [0.115, 0.222], [0.1, 0.254], [0.073, 0.278], [0.038, 0.292], [0.012, 0.296]];
    m.add(turn({ n: 18, sz, p: [[0.106, 0.164, dark], [0.121, 0.163, dark], [0.124, 0.168, band], [0.124, 0.188, band], ...dome.map(([r, y]) => [r, y, steel] as [number, number, RGB]), [0.007, 0.318, band], [0, 0.32, band]] }));
    // the bands over the crown, front to back and side to side
    const over = (at: (r: number, y: number, q: number) => V3) => { const path = [...dome.map(([r, y]) => at(r + 0.002, y + 0.002, -1)), at(0, 0.299, 1), ...dome.slice().reverse().map(([r, y]) => at(r + 0.002, y + 0.002, 1))]; m.add(tube(path, path.map(() => 0.0065), band, 4)); };
    over((r, y, q) => [0, y, cz + q * r * sz]); over((r, y, q) => [q * r, y, cz]);
    // the spectacles: a ring round each eye, joined to the brow, and a guard down the nose
    const eye = TOON ? 0.112 : 0.13; // (the painted film's eyes sit lower: toon.ts toonEyes)
    for (const q of [-1, 1]) m.add(tube(Array.from({ length: 13 }, (_, i) => { const t = (i / 12) * Math.PI * 2; return headAt(H, rad(q * (20 + 15 * Math.cos(t))), eye + 0.023 * Math.sin(t), 0.014); }), Array(13).fill(0.006), band, 5));
    m.add(tube([headAt(H, 0, 0.168, 0.016), headAt(H, 0, 0.135, 0.018), headAt(H, 0, 0.1, 0.03)], [0.009, 0.008, 0.006], band, 5));
    // mail hanging over the neck, from the temples round the back
    const ys = [0.012, 0.045, 0.08, 0.115, 0.145, 0.17], o: V3[][] = [], n: V3[][] = [];
    for (let i = 0; i <= 16; i++) { const a = rad(72 + i * (216 / 16)); o.push(ys.map((y, j) => headAt(H, a, y, 0.022 - j * 0.0018))); n.push(ys.map((y) => headAt(H, a, y, 0.008))); }
    m.add(sheet(o, n, (r, c) => ((r + c) & 1 ? hx("#878f96") : hx("#6f777f"))));
    return { mesh: m, press: () => 0.003, bald: true };
  }
  if (id === "wolf-hood") { // the scalp of a great wolf: its brow over yours, its ears up, and its mane down your neck
    const back: RGB = hx("#33363d"), fur: RGB = hx("#5b5f68"), pale: RGB = hx("#a3a6ab"), snout: RGB = hx("#b9b1a2"), ink: RGB = hx("#1d1c20");
    m.add(capOf(H, { line: [[0, 0.186], [30, 0.18], [48, 0.15], [62, 0.1], [80, 0.06], [110, 0.03], [180, 0.02]], out: (_a, y) => 0.014 + 0.01 * clamp((y - 0.2) / 0.05, 0, 1), k: (r, c) => ((r * 3 + c) % 4 ? (r < 3 ? back : fur) : shade(fur, 0.85)), rows: 7, edge: 1 }, null));
    // (the muzzle, without its jaw: a blunt wedge over the brow)
    const f = headAt(H, 0, 0.2, 0.01)[2], P = (x: number, y: number, z: number): V3 => [x, y, f - z], L = [P(-0.07, 0.198, -0.03), P(-0.046, 0.19, 0.045), P(-0.03, 0.182, 0.1), P(0.03, 0.182, 0.1), P(0.046, 0.19, 0.045), P(0.07, 0.198, -0.03)], U = [P(-0.05, 0.262, -0.035), P(-0.03, 0.226, 0.04), P(-0.018, 0.206, 0.096), P(0.018, 0.206, 0.096), P(0.03, 0.226, 0.04), P(0.05, 0.262, -0.035)], z = new Low();
    for (const [i, k] of [[0, fur], [1, snout], [2, ink], [3, snout], [4, fur]] as const) z.quad(L[i]!, U[i]!, U[i + 1]!, L[i + 1]!, k);
    z.quad(U[0]!, U[5]!, U[4]!, U[1]!, back); z.quad(U[1]!, U[4]!, U[3]!, U[2]!, fur); z.quad(L[0]!, L[1]!, L[4]!, L[5]!, shade(fur, 0.6)); z.quad(L[1]!, L[2]!, L[3]!, L[4]!, shade(snout, 0.6)); z.quad(L[0]!, L[5]!, U[5]!, U[0]!, back); m.add(z.solid());
    for (const s of [-1, 1]) {
      wedge(m, P(s * 0.04, 0.222, 0.012), P(s * 0.066, 0.236, -0.028), 0.012, 0.008, ink, ink); // (its shut eyes)
      const q: V3 = [s * 0.066, 0.238, CZ - 0.012]; wedge(m, q, [q[0] + s * 0.04, q[1] + 0.112, q[2] + 0.012], 0.034, 0.036, back, fur); wedge(m, [q[0], q[1] + 0.02, q[2] - 0.02], [q[0] + s * 0.033, q[1] + 0.09, q[2] - 0.006], 0.014, 0.022, hx("#8f7f78"), hx("#8f7f78"));
      for (const [g, y, l] of [[62, 0.1, 0.09], [72, 0.065, 0.1], [84, 0.045, 0.1]] as const) { const p = headAt(H, rad(s * g), y, 0.012), e = headAt(H, rad(s * g), y - l, 0.042); wedge(m, p, e, 0.024, 0.014, fur, pale); }
    }
    for (const [y, n, l, o] of [[0.2, 7, 0.09, 0.05], [0.13, 9, 0.1, 0.055], [0.06, 9, 0.11, 0.06]] as const) for (let i = 0; i < n; i++) { const g = rad(98 + (i / (n - 1)) * 164), v = 0.85 + 0.3 * Math.abs(Math.sin(i * 7.7 + y * 40)); wedge(m, headAt(H, g, y, 0.01), headAt(H, g, y - l * v, o * v), 0.03, 0.018, back, i % 2 ? fur : pale); }
    return { mesh: m, press: () => 0.003, bald: true };
  }
  return null;
}
/** a helmet by itself, for a head like most */
export const helmet = (id: string) => { const h = helmOf(id, headShape(tidy({ ...DEFAULT_LOOK }))); return h ? h.mesh : null; };
export function hatOf(L: Look, H: HeadShape, w: Weather): Hat | null {
  if (w.helm) return helmOf(w.helm, H);
  const W = wearOf(L), kind: HatKind = w.oilskin ? "souwester" : W.hat, own = W.hatRgb;
  const m = new Low(), tilt = (t: Low, a = 0.07) => t.tilt(a, 0.19, 0);
  const over = TOON ? 0.0025 : 0; // (close cloth stands a hair further out on the painted film's finer head)
  const grown = (line: Line, out: number, k: Cap["k"], rows = 5, edge = 1) => capOf(H, { line, out: () => out, k, rows, edge }, null);
  switch (kind) {
    case "none": return null;
    case "straw": case "sunhat": {
      const sun = kind === "sunhat", R = sun ? 0.235 : 0.2, ribbon: RGB = own ?? (sun ? W.top.rgb : hx("#2b4579")), a: RGB = hx("#e3c680"), b: RGB = hx("#d0b06a");
      m.add(tilt(turn({ n: 20, p: [[0.074, 0.18, b], [R, 0.176, b], [R + 0.003, 0.181, a], [lerp(R, 0.107, 0.45), 0.1885, a], [0.107, 0.193, b], [0.1055, 0.215, ribbon], [0.104, 0.238, a], [0.096, sun ? 0.262 : 0.272, b], [sun ? 0.062 : 0.082, sun ? 0.279 : 0.279, a], [0, sun ? 0.284 : 0.281, a]],
        warp: (an, r, y) => (r > 0.12 ? [r, y - (r - 0.11) * (sun ? 0.22 : 0.1) + (sun ? 0.006 * Math.sin(an * 5) : 0.012 * sq(Math.sin(an)))] : [r, y]) })));
      return { mesh: m, press: pressAt(0.172) };
    }
    case "cap": { // a flat cap: the cloth pulled forward onto a short peak
      const k: RGB = own ?? hx("#7a5a3c"), kd = shade(k, 0.78);
      m.add(peak(0.05, 0.184, 0.014, kd, 0.1, 62));
      m.add(turn({ p: [[0.086, 0.172, kd], [0.1, 0.172, kd], [0.1045, 0.186, kd], [0.117, 0.21, k], [0.111, 0.24, k], [0.074, 0.26, k], [0, 0.265, k]], warp: (a, r, y) => { const f = Math.max(0, Math.cos(a)); return [r * (1 + 0.1 * f * (y > 0.2 ? 1 : 0)), y - 0.013 * f * clamp((y - 0.19) / 0.04, 0, 1) - 0.006 * Math.max(0, -Math.cos(a))]; } }), ball([0, 0.265, 0.006], 0.008, 0.005, 0.008, kd, 6, 3));
      return { mesh: m, press: pressAt(0.17) };
    }
    case "captain": {
      const k: RGB = own ?? hx("#f2eee4"), band: RGB = hx("#22232c"), gold: RGB = hx("#c4993f");
      m.add(peak(0.052, 0.184, 0.018, band, 0.1, 60));
      m.add(tilt(turn({ p: [[0.086, 0.174, band], [0.1, 0.174, band], [0.103, 0.181, band], [0.104, 0.187, gold], [0.1035, 0.208, band], [0.128, 0.236, k], [0.125, 0.253, k], [0.066, 0.264, k], [0, 0.266, k]], warp: (a, r, y) => [r, y + (y > 0.22 ? 0.012 * Math.cos(a) : 0)] }), 0.04));
      const f = headAt(H, 0, 0.2, 0)[2] - 0.03;
      m.add(ball([0, 0.215, f], 0.0125, 0.0135, 0.006, gold, 8, 4));
      return { mesh: m, press: pressAt(0.17) };
    }
    case "scarf": { // a headscarf over the crown, knotted at the nape
      const k: RGB = own ?? W.top.rgb, kd = shade(k, 0.78);
      const s = grown([[0, 0.198], [40, 0.192], [60, 0.165], [78, 0.13], [100, 0.1], [130, 0.07], [180, 0.055]], 0.013 + over, (r) => (r >= 5 ? kd : k), 6, 0.9);
      m.add(s, ball([0, 0.062, 0.113], 0.02, 0.016, 0.015, kd, 7, 4));
      for (const q of [-1, 1]) m.add(tube([[q * 0.006, 0.058, 0.118], [q * 0.022, 0.035, 0.128], [q * 0.034, 0.0, 0.135]], [0.008, 0.017, 0.004], k, 6, 0.45));
      return { mesh: m, press: (y) => (y > 0.07 ? 0.004 : 0.012) };
    }
    case "beanie": case "bobble": {
      const k: RGB = own ?? (kind === "beanie" ? hx("#35507a") : hx("#b5443a")), kd = shade(k, 0.78), white: RGB = hx("#f2eee4");
      m.add(capOf(H, { line: [[0, 0.176], [180, 0.15]], out: (_a, y) => 0.0145 + over + 0.02 * clamp((y - 0.21) / 0.03, 0, 1), k: kind === "bobble" ? (r) => (r === 2 ? white : k) : (_r, c) => (c & 1 ? k : shade(k, 0.93)), rows: 6, edge: 1 }, null));
      const o: V3[][] = [], n: V3[][] = []; // the turned-up edge
      for (let i = 0; i < 24; i++) { const a = rad(i * 15), y = along([[0, 0.172], [180, 0.144]], deg(a)), r = [y, y + 0.014, y + 0.03]; o.push(r.map((q, j) => headAt(H, a, q, j === 1 ? 0.0235 : 0.0205))); n.push(r.map((q) => headAt(H, a, q, 0.002))); }
      m.add(sheet(o, n, (_r, c) => (kind === "bobble" ? white : c & 1 ? kd : shade(kd, 0.9)), true));
      if (kind === "bobble") { let q = 0; m.add(ball([0, 0.294, 0.006], 0.032, 0.03, 0.032, white, 8, 6).colour(() => (q++ % 5 === 0 ? shade(white, 0.86) : null))); }
      return { mesh: m, press: pressAt(0.14) };
    }
    case "beret": {
      const k: RGB = own ?? hx("#2e3350"), kd = shade(k, 0.78);
      m.add(turn({ p: [[0.088, 0.178, kd], [0.1, 0.178, kd], [0.1025, 0.192, kd], [0.134, 0.21, k], [0.13, 0.226, k], [0.075, 0.243, k], [0, 0.247, k]], cz: CZ + 0.01 }).lean(-0.13, 0, 0.19).tilt(0.05, 0.19, 0), tube([[0.007, 0.243, 0.016], [0.011, 0.262, 0.017]], [0.005, 0.003], kd, 5));
      return { mesh: m, press: pressAt(0.165) };
    }
    case "bucket": {
      const k: RGB = own ?? hx("#8c9a6a"), kd = shade(k, 0.82);
      m.add(tilt(turn({ p: [[0.092, 0.182, kd], [0.146, 0.151, kd], [0.149, 0.156, k], [0.106, 0.196, k], [0.105, 0.207, kd], [0.098, 0.25, k], [0.089, 0.257, k], [0, 0.259, k]] }), 0.03));
      return { mesh: m, press: pressAt(0.145, 0.0035, 0.02) };
    }
    case "felt": case "drover": { // a felt hat with a pinched crown; a drover's hat, its wide brim rolled up at the sides
      const dr = kind === "drover", k: RGB = own ?? hx(dr ? "#8a5f3a" : "#5b5148"), kd = shade(k, 0.82), rib: RGB = dr ? shade(k, 0.55) : hx("#2a2622"), R = dr ? 0.205 : 0.162;
      m.add(tilt(turn({ n: 20, p: [[0.08, 0.181, kd], [R, 0.178, kd], [R + 0.002, 0.184, k], [0.107, 0.192, k], [0.1055, 0.212, rib], [0.1, 0.25, k], [0.088, 0.277, k], [0.05, 0.281, k], [0, 0.262, kd]],
        warp: (a, r, y) => { if (r > 0.12) return [r * (dr ? 1 - 0.06 * sq(Math.sin(a)) : 1), y + (dr ? 0.052 * Math.pow(Math.abs(Math.sin(a)), 3) - 0.014 * Math.max(0, Math.cos(a)) : 0.014 * Math.max(0, -Math.cos(a)) - 0.012 * Math.max(0, Math.cos(a)))]; const p = clamp((y - 0.235) / 0.04, 0, 1), f = Math.max(0, Math.cos(a)); return [r * (1 - 0.14 * p * f * Math.abs(Math.sin(a)) * 2), y - 0.012 * p * f]; } })));
      return { mesh: m, press: pressAt(0.17) };
    }
    case "bandana": {
      const k: RGB = own ?? hx("#c0392b"), kd = shade(k, 0.75);
      const b = grown([[0, 0.182], [50, 0.17], [90, 0.152], [180, 0.118]], 0.0125 + over, k, 5);
      for (const [g, y] of [[-34, 0.203], [0, 0.216], [34, 0.203], [70, 0.186], [-70, 0.186], [105, 0.2], [-105, 0.2], [145, 0.17], [-145, 0.17], [180, 0.205]] as const) { const p = headAt(H, rad(g), y, 0.0125 + over); b.dot(p, sub(p, [0, 0.12, CZ]), 0.0065, hx("#f2eee4"), 6); }
      m.add(b, ball([0.03, 0.128, 0.116], 0.016, 0.013, 0.013, kd, 7, 4), tube([[0.03, 0.126, 0.12], [0.042, 0.098, 0.136], [0.05, 0.062, 0.135]], [0.007, 0.015, 0.004], k, 6, 0.45), tube([[0.03, 0.126, 0.12], [0.022, 0.09, 0.138], [0.016, 0.05, 0.138]], [0.007, 0.014, 0.004], kd, 6, 0.45));
      return { mesh: m, press: pressAt(0.12) };
    }
    case "flowers": {
      const leaf: RGB = hx("#5f8a45"), o: V3[][] = [], n: V3[][] = [], petal: RGB[] = own ? [own, shade(own, 1.2), hx("#f2eee4")] : [hx("#e8829a"), hx("#f2eee4"), hx("#f0c23a"), hx("#b48ad0")];
      const y = (a: number) => 0.196 - 0.018 * (deg(a) / 180);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, r = [y(a) - 0.009, y(a), y(a) + 0.009]; o.push(r.map((q, j) => headAt(H, a, q, (j === 1 ? 0.026 : 0.019) + (i & 1) * 0.003))); n.push(r.map((q) => headAt(H, a, q, 0.001))); }
      m.add(sheet(o, n, (_r, c) => (c & 1 ? leaf : shade(leaf, 0.82)), true));
      for (let i = 0; i < 11; i++) { const a = (i / 11) * Math.PI * 2 + 0.0, big = i % 2 === 0, p = headAt(H, a, y(a) + (big ? 0.003 : -0.002), 0.027), r = big ? 0.0175 : 0.0135; m.add(ball(p, r, r * 0.85, r, petal[i % petal.length]!, 6, 3), ball(headAt(H, a, y(a) + (big ? 0.004 : -0.002), 0.027 + r * 0.72), r * 0.4, r * 0.4, r * 0.4, hx("#e0a52c"), 4, 2)); }
      return { mesh: m, press: (q) => (q > 0.165 && q < 0.212 ? 0.0145 : 1), open: true };
    }
    case "earflaps": { // a knitted cap with a star band, flaps over the ears and their plaits
      const k: RGB = own ?? hx("#a23f2e"), kd = shade(k, 0.78), white: RGB = hx("#f2eee4");
      m.add(capOf(H, { line: [[0, 0.176], [48, 0.168], [66, 0.12], [80, 0.066], [100, 0.062], [116, 0.112], [134, 0.146], [180, 0.146]], out: (_a, y) => 0.0165 + 0.02 * clamp((y - 0.21) / 0.03, 0, 1), k: (r, c) => (r === 3 ? white : r === 2 ? (c & 1 ? white : k) : r >= 6 ? kd : k), rows: 7, edge: 1 }, null), ball([0, 0.292, 0.006], 0.029, 0.027, 0.029, white, 8, 6));
      for (const s of [-1, 1]) { const p = headAt(H, rad(s * 90), 0.066, 0.014); m.add(tube([p, [p[0] * 1.02, 0.03, p[2] - 0.004], [p[0] * 1.0, -0.012, p[2] - 0.01]], [0.007, 0.0075, 0.006], (r) => (r & 1 ? white : k), 6), ball([p[0], -0.024, p[2] - 0.011], 0.011, 0.014, 0.011, white, 6, 4)); }
      return { mesh: m, press: pressAt(0.13) };
    }
    case "harvest": { // a wide straw hat, wheat ears and poppies tucked in its band
      const a: RGB = hx("#e6c877"), b: RGB = hx("#cfae62"), ribbon: RGB = own ?? hx("#a8322a"), wheat: RGB = hx("#d9a640"), R = 0.222;
      m.add(tilt(turn({ n: 20, p: [[0.074, 0.18, b], [R, 0.176, b], [R + 0.003, 0.181, a], [0.16, 0.187, b], [0.107, 0.193, a], [0.1055, 0.215, ribbon], [0.101, 0.244, a], [0.074, 0.266, b], [0, 0.272, a]], warp: (an, r, y) => (r > 0.12 ? [r, y - (r - 0.11) * 0.16 + 0.008 * Math.sin(an * 3 + 1)] : [r, y]) })));
      for (const [g, l] of [[34, 0.075], [44, 0.09], [54, 0.08]] as const) { const c = Math.sin(rad(g)), d = -Math.cos(rad(g)) * SZ, p: V3 = [0.108 * c, 0.2, CZ + 0.108 * d], q: V3 = [0.125 * c, 0.2 + l, CZ + 0.125 * d]; m.add(tube([p, [lerp(p[0], q[0], 0.5), lerp(p[1], q[1], 0.5), lerp(p[2], q[2], 0.5)], q], [0.002, 0.0085, 0.002], wheat, 5)); }
      for (const g of [28, 60, 14]) { const p: V3 = [0.112 * Math.sin(rad(g)), 0.204, CZ - 0.112 * SZ * Math.cos(rad(g))]; m.add(ball(p, 0.0165, 0.0145, 0.0165, hx("#d8402e"), 6, 3), ball([p[0] * 1.13, p[1], CZ + (p[2] - CZ) * 1.13], 0.006, 0.006, 0.006, hx("#2a2622"), 5, 3)); }
      return { mesh: m, press: pressAt(0.172) };
    }
    case "vine": { // vine leaves all round, a bunch of grapes over each temple
      const leaf: RGB = own ?? hx("#5f8a45"), o: V3[][] = [], n: V3[][] = [], grape: RGB = hx("#6b3a78"), y = (a: number) => 0.196 - 0.018 * (deg(a) / 180);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, r = [y(a) - 0.007, y(a), y(a) + 0.007]; o.push(r.map((q, j) => headAt(H, a, q, j === 1 ? 0.023 : 0.018))); n.push(r.map((q) => headAt(H, a, q, 0.001))); }
      m.add(sheet(o, n, hx("#7a5a38"), true));
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + 0.22, up = i & 1 ? 1 : -1; m.add(ball(headAt(H, a, y(a) + up * 0.007, 0.0265), 0.0155, 0.0165, 0.0125, i % 3 ? leaf : shade(leaf, 0.8), 5, 3)); }
      for (const s of [-1, 1]) for (const [g, dy] of [[46, 0], [55, 0], [50, -0.014], [58, -0.013], [53, -0.027]] as const) m.add(ball(headAt(H, rad(s * g), 0.186 + dy, 0.033), 0.0085, 0.0085, 0.0085, shade(grape, g & 1 ? 1.2 : 1), 6, 4));
      return { mesh: m, press: (q) => (q > 0.165 && q < 0.212 ? 0.0145 : 1), open: true };
    }
    case "turban": { // cloth wound round and round, a gold pin in front
      const k: RGB = own ?? hx("#e8dcc0"), b: RGB = own ? shade(own, 0.78) : hx("#6b2f63"), gold: RGB = hx("#d9a640");
      m.add(turn({ n: 15, p: [[0.086, 0.168, b], [0.104, 0.166, b], [0.122, 0.178, k], [0.124, 0.19, b], [0.132, 0.203, k], [0.131, 0.215, b], [0.128, 0.23, k], [0.116, 0.244, b], [0.096, 0.258, k], [0.05, 0.268, b], [0, 0.27, k]], warp: (a, r, y) => [r, y + (r > 0.1 ? 0.012 * Math.cos(a) : 0)] }).tilt(0.05, 0.19, 0));
      const z = CZ + 0.004 - 0.134 * SZ; m.add(ball([0, 0.218, z], 0.015, 0.018, 0.008, gold, 8, 4), ball([0, 0.218, z - 0.007], 0.007, 0.009, 0.005, hx("#3f9aa0"), 6, 4), tube([[0, 0.232, z + 0.002], [0.006, 0.268, z + 0.004], [0.002, 0.302, z + 0.016]], [0.005, 0.013, 0.002], hx("#f2eee4"), 6, 0.4));
      return { mesh: m, press: pressAt(0.16) };
    }
    case "tricorn": {
      const k: RGB = own ?? hx("#33302e"), gold: RGB = hx("#c4993f");
      const up = (a: number) => 0.5 + 0.5 * Math.cos(3 * a + Math.PI); // the brim turned up on three sides, a corner in front
      m.add(tilt(turn({ n: 24, p: [[0.082, 0.181, k], [0.13, 0.184, shade(k, 0.8)], [0.196, 0.187, shade(k, 0.8)], [0.198, 0.194, gold], [0.128, 0.193, k], [0.107, 0.192, k], [0.103, 0.23, k], [0.086, 0.252, k], [0, 0.258, k]],
        warp: (a, r, y) => (r > 0.12 ? (r > 0.15 ? [lerp(r, 0.142, up(a)), y + 0.062 * up(a)] : [lerp(r, 0.127, up(a)), y + 0.006 * up(a)]) : [r, y]) })));
      return { mesh: m, press: pressAt(0.17) };
    }
    case "souwester": {
      const k: RGB = w.oilskin ? OIL : own ?? OIL, kd = shade(k, 0.82);
      m.add(turn({ n: 18, p: [[0.088, 0.18, kd], [0.152, 0.17, kd], [0.155, 0.176, k], [0.109, 0.193, k], [0.107, 0.204, kd], [0.1, 0.24, k], [0.066, 0.266, k], [0, 0.274, k]], warp: (a, r, y) => { const b = Math.max(0, -Math.cos(a)); return r > 0.12 ? [r * (1 + 0.32 * b), y - 0.055 * b + 0.012 * Math.max(0, Math.cos(a))] : [r, y]; } }));
      return { mesh: m, press: pressAt(0.165, 0.0035, 0.02) };
    }
  }
}

// ───────────────────────── glasses and earrings ─────────────────────────
function extras(L: Look, H: HeadShape): Low {
  const t = TOON ? toonEyes(L) : null, EX_ = t?.x ?? EX, EY_ = t?.y ?? EY, m = new Low(), g = L.glasses ?? 0, e = L.earrings ?? 0, gold: RGB = hx("#d1a544");
  if (g === 1 || g === 2 || g === 3) {
    const k: RGB = g === 1 ? hx("#b08a3c") : hx("#2c2422"), n = g === 2 ? 4 : 10, r = 0.0245, z = headAt(H, 0, 0.122)[2] - 0.0125, th = g === 1 ? 0.0021 : 0.0032;
    for (const s of [-1, 1]) {
      const at = (i: number): V3 => { if (g === 2) { const c = [[-1, 0.8], [1, 0.8], [0.88, -0.78], [-0.88, -0.78]][i % 4]!; return [s * EX_ + s * c[0]! * r * 1.05, EY_ + c[1]! * r * 0.92, z + Math.max(0, c[0]!) * 0.01]; } const a = ((i + 0.5) / n) * Math.PI * 2; return [s * EX_ + r * Math.sin(a), EY_ + r * Math.cos(a), z + Math.max(0, s * Math.sin(a)) * 0.01]; };
      for (let i = 0; i < n; i++) m.add(tube([at(i), at(i + 1)], [th, th], k, 4));
      if (g === 3) { const f = Array.from({ length: n }, (_, i) => at(i)); m.add(loft([f, f.map((p) => [p[0], p[1], p[2] + 0.0025] as V3)], hx("#2f3a44"))); } // dark lenses
      m.add(tube([[s * (EX_ + r - 0.0005), EY_ + 0.005, z + 0.01], [s * 0.098, EY_ + 0.008, z + 0.036], [s * 0.104, EY_ + 0.012, 0.016]], [th, th, th], k, 4));
    }
    m.add(tube([[r - EX_, EY_ + 0.004, z], [0, EY_ + 0.0075, z - 0.001], [EX_ - r, EY_ + 0.004, z]], [th, th, th], k, 4));
  } else if (g === 4) { // an eye patch on its strap
    const k: RGB = hx("#241f1f"), o: V3[][] = [], n: V3[][] = [];
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, y = 0.137 + 0.03 * Math.sin(a + 2.6) ; o.push([y - 0.004, y + 0.004].map((q) => headAt(H, a, q, 0.0185))); n.push([y - 0.004, y + 0.004].map((q) => headAt(H, a, q, -0.003))); }
    m.add(sheet(o, n, k, true));
    const c = round(EX_, EY_, 0.023, 0.026, 12), f = c.map(([x, y]) => [x, y, faceZ(H, x, y) - 0.006] as V3);
    m.add(loft([f.map((p) => [p[0], p[1], p[2] + 0.008] as V3), f, f.map((p) => [EX_ + (p[0] - EX_) * 0.6, EY_ + (p[1] - EY_) * 0.6, p[2] - 0.005] as V3)], k));
  }
  if (e) for (const s of [-1, 1]) {
    const x = s * (rowAt(H, 0.108)[0] + 0.0045), y = 0.086;
    if (e === 1) m.add(ball([x, y, 0.008], 0.0052, 0.0052, 0.0052, gold, 6, 4));
    else if (e === 2) for (let i = 0; i < 8; i++) { const p = (q: number): V3 => { const a = (q / 8) * Math.PI * 2; return [x + s * 0.004, y - 0.011 + 0.0125 * Math.cos(a), 0.012 + 0.0125 * Math.sin(a)]; }; m.add(tube([p(i), p(i + 1)], [0.0022, 0.0022], gold, 4)); }
    else m.add(ball([x, y, 0.01], 0.004, 0.004, 0.004, gold, 6, 3), ball([x, y - 0.014, 0.01], 0.0065, 0.009, 0.0065, hx("#3f9aa0"), 6, 4));
  }
  return m;
}

/** the head by its pieces (the checks look at them one by one) */
export function headPieces(L: Look, w: Weather = {}) {
  const H = headShape(L), hat = hatOf(L, H, w);
  return { face: face(L, H), hair: hat?.bald ? new Low() : hairOf(L, H, hat, w), beard: hat?.shut ? new Low() : beardOf(L, H), hat: hat?.mesh ?? new Low(), extras: hat?.shut ? new Low() : extras(L, H) };
}
export function headModel(L: Look, w: Weather = {}): Float32Array {
  const p = headPieces(L, w);
  return new Low().add(p.face, p.hair, p.beard, p.hat, p.extras).mesh();
}
