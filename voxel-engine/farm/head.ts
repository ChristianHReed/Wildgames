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
import { Low, along, ball, clamp, hx, lerp, loft, mix, norm, oval, rad, ring, round, shade, sheet, sq, sub, tube, type RGB, type V2, type V3 } from "./lowmesh";
import { chestBack } from "./clothes";
import { EYES, HAIR_COLOURS, LIPS, SKINS, bodyOf, wearOf, type Body, type HatKind, type Look, type Weather } from "./looks";

const CZ = 0.005, TOP = 0.243, OIL: RGB = hx("#edb826"), OIL_D: RGB = hx("#c9941a");
type Row = [y: number, w: number, f: number, b: number];
/** the head's rows: height, half width, how far the face and the back of the skull stand from the middle */
const ROWS: Row[] = [
  [0.004, 0.03, 0.074, 0.02], [0.018, 0.05, 0.091, 0.04], [0.045, 0.069, 0.098, 0.062], [0.075, 0.081, 0.1015, 0.081],
  [0.1, 0.0885, 0.1025, 0.095], [0.122, 0.092, 0.1015, 0.104], [0.15, 0.0935, 0.105, 0.109], [0.18, 0.089, 0.1, 0.107],
  [0.207, 0.073, 0.083, 0.09], [0.229, 0.046, 0.053, 0.058], [TOP, 0, 0, 0],
];
export type HeadShape = { rows: Row[] };
export function headShape(L: Look): HeadShape {
  const f = L.sex === "f", old = L.age === "old";
  return { rows: ROWS.map(([y, w, fr, b]) => {
    const jaw = clamp((0.1 - y) / 0.08, 0, 1);
    return [y, w * (f ? 0.965 - 0.09 * jaw : old ? 1 + 0.06 * jaw : 1), fr * (f ? 0.985 : 1), b * (f ? 0.98 : 1)];
  }) };
}
const rowAt = (H: HeadShape, y: number): [number, number, number] => {
  const R = H.rows; if (y <= R[0]![0]) return [R[0]![1], R[0]![2], R[0]![3]];
  for (let i = 1; i < R.length; i++) if (y <= R[i]![0]) { const a = R[i - 1]!, b = R[i]!, t = (y - a[0]) / (b[0] - a[0]); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }
  return [0, 0, 0];
};
/** a point of the head's surface, `out` metres proud of it */
export function headAt(H: HeadShape, a: number, y: number, out = 0): V3 {
  const [w, f, b] = rowAt(H, y), [x, z] = oval(a, w, f, b, Math.cos(a) > 0 ? 2.35 : 2.1);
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
function face(L: Look, H: HeadShape): Low {
  const skin = SKINS[L.skin]!.rgb, hair = HAIR_COLOURS[L.hairColour]!.rgb, old = L.age === "old";
  const m = loft(H.rows.slice(0, -1).map(([y]) => Array.from({ length: SIDES }, (_, i) => headAt(H, (i / SIDES) * Math.PI * 2, y))).concat([Array.from({ length: SIDES }, () => [0, TOP, CZ] as V3)]), skin);
  // stubble: the jaw and lip shaded
  if (L.beard === 1) {
    const stub = mix(skin, hair, 0.38);
    m.slice((p) => p[1] - 0.05 - 0.55 * p[0], (p) => p[1] - 0.05 + 0.55 * p[0]);
    m.colour((c) => (c[2] < 0.02 && c[1] < 0.05 + 0.55 * Math.abs(c[0]) ? stub : null));
    m.front([[-0.03, 0.079], [0.03, 0.079], [0.024, 0.089], [-0.024, 0.089]], stub);
  }
  // the eyes: tall dark ovals, the iris glowing in their lower half, a white glint (the cozy-game look)
  const iris = EYES[L.eyes]!.rgb, dark: RGB = mix(iris, [0.07, 0.05, 0.05], 0.8);
  const brow = L.hairColour === 6 || L.hairColour === 7 ? shade(hair, 0.85) : shade(hair, 0.68);
  for (const s of [-1, 1]) {
    const ex = s * 0.035, ey = 0.12;
    if (L.blush) m.front(round(s * 0.056, 0.092, 0.013, 0.0085), mix(skin, hx("#e9736b"), 0.42));
    m.front(round(ex, ey, 0.0135, 0.018, 10), dark);
    m.front(round(ex, ey - 0.0055, 0.0098, 0.0105, 8), mix(iris, dark, 0.18));
    m.front(round(ex, ey - 0.0005, 0.0062, 0.008, 6), [0.06, 0.05, 0.05]);
    m.front(round(ex + 0.005, ey + 0.0075, 0.0044, 0.0048, 6), [0.98, 0.98, 0.96]);
    if (L.lashes ?? L.sex === "f") m.line([[ex - s * 0.013, ey + 0.0125], [ex - s * 0.004, ey + 0.0195], [ex + s * 0.008, ey + 0.0185], [ex + s * 0.0205, ey + 0.021]], (t) => 0.0035 + 0.003 * t * (1.4 - t), [0.09, 0.07, 0.07]);
    const by = ey + 0.0345; // brows
    if (L.brows === 0) m.line([[ex - s * 0.013, by], [ex + s * 0.003, by + 0.004], [ex + s * 0.017, by - 0.001]], (t) => 0.0042 - 0.002 * t, brow);
    else if (L.brows === 1) m.line([[ex - s * 0.015, by - 0.001], [ex + s * 0.003, by + 0.003], [ex + s * 0.018, by - 0.002]], (t) => 0.0085 - 0.0035 * t, brow);
    if (old) { // crow's feet
      m.line([[s * 0.06, 0.126], [s * 0.07, 0.13]], 0.0025, shade(skin, 0.82)); m.line([[s * 0.06, 0.117], [s * 0.071, 0.115]], 0.0025, shade(skin, 0.82));
    }
  }
  if (old) m.line([[-0.026, 0.176], [0, 0.178], [0.026, 0.176]], 0.0028, shade(skin, 0.86));
  // the mouth: a little smile
  const lip = LIPS[L.lips]!.rgb ?? mix(skin, hx("#8f3f36"), 0.6);
  m.line([[-0.025, 0.0745], [-0.014, 0.067], [0, 0.0645], [0.014, 0.067], [0.025, 0.0745]], (t) => (L.lips ? 0.0045 : 0.003) + (L.lips ? 0.006 : 0.003) * Math.sin(Math.PI * t), lip);

  // what stands proud: brows, nose, ears
  if (L.brows >= 2) for (const s of [-1, 1]) {
    const z = (x: number, y: number) => faceZ(H, x, y) - 0.002;
    const p: V2[] = [[0.017, 0.1535], [0.032, 0.158], [0.046, 0.157], [0.056, 0.1505]];
    m.add(tube(p.map(([x, y]) => [s * x, y, z(s * x, y)]), L.brows === 3 ? [0.0065, 0.009, 0.0085, 0.003] : [0.004, 0.0062, 0.0058, 0.0025], brow, 6));
  }
  m.add(nose(L, H, skin));
  const ear = shade(skin, 0.97);
  for (const s of [-1, 1]) {
    const e = ball([0, 0, 0], 0.0095, 0.0225, 0.0155, ear, 8, 5).lean(-s * 0.18, 0, 0).shift(s * 0.0925 * (L.sex === "f" ? 0.965 : 1), 0.116, 0.014);
    const c: V3 = [s * 0.1, 0.117, 0.01];
    e.dot(c, [s, 0, -0.35], 0.007, shade(skin, 0.8), 6);
    m.add(e);
  }
  // the neck runs up into the head
  const B = bodyOf(L), nk = B.neck / 1.2;
  m.add(loft([ring(12, -0.05, nk * 1.02, nk, nk), ring(12, -0.01, nk * 0.96, nk * 0.94, nk * 0.98), ring(12, 0.045, nk * 0.96, nk * 0.9, nk)].map((r) => r.map((p) => [p[0], p[1], p[2] + 0.008] as V3)), shade(skin, 0.95)));
  return m;
}
/** the nose: a bridge from between the eyes down to a tip, with two wings */
function nose(L: Look, H: HeadShape, skin: RGB): Low {
  const m = new Low(), S = [ // bridge top, bridge width, tip height, how far it stands out, wing width, underside
    { top: 0.112, bw: 0.005, tip: 0.1005, out: 0.012, w: 0.0095, base: 0.092 }, // button
    { top: 0.118, bw: 0.006, tip: 0.1, out: 0.017, w: 0.0135, base: 0.089 }, // round
    { top: 0.13, bw: 0.0085, tip: 0.099, out: 0.024, w: 0.0185, base: 0.086 }, // big
    { top: 0.136, bw: 0.006, tip: 0.095, out: 0.022, w: 0.0115, base: 0.086 }, // long
    { top: 0.13, bw: 0.0055, tip: 0.104, out: 0.021, w: 0.01, base: 0.09 }, // upturned
  ][L.nose] ?? { top: 0.118, bw: 0.006, tip: 0.1, out: 0.017, w: 0.0135, base: 0.089 };
  const z = (x: number, y: number, o: number): V3 => [x, y, faceZ(H, x, y) - o];
  const r = (y: number, w: number, o: number): V3[] => [z(-w, y, -0.004), z(-w * 0.8, y, o * 0.45), z(-w * 0.32, y, o), z(w * 0.32, y, o), z(w * 0.8, y, o * 0.45), z(w, y, -0.004)];
  m.add(loft([r(S.top, S.bw, 0.0015), r(lerp(S.top, S.tip, 0.6), lerp(S.bw, S.w, 0.55), S.out * 0.62), r(S.tip, S.w, S.out), r(lerp(S.tip, S.base, 0.6), S.w * 0.95, S.out * 0.82), r(S.base, S.w * 0.6, S.out * 0.25)], skin));
  return m;
}

// ───────────────────────── hair ─────────────────────────
/** a hairline: the hair's lower edge by angle from the front (degrees, both sides alike) */
type Line = [number, number][];
const SHORT: Line = [[0, 0.194], [38, 0.19], [52, 0.176], [64, 0.148], [72, 0.112], [80, 0.112], [86, 0.146], [104, 0.146], [114, 0.104], [130, 0.066], [180, 0.05]];
const HIGH: Line = [[0, 0.198], [40, 0.194], [56, 0.178], [68, 0.16], [80, 0.152], [104, 0.15], [120, 0.128], [180, 0.112]];
const deg = (a: number) => { const d = Math.abs(((a * 180) / Math.PI) % 360); return d > 180 ? 360 - d : d; };
/** columns of the hair: every 15°, closer where a face opening needs a clean edge */
const COLS = Array.from({ length: 24 }, (_, i) => rad(i * 15));
const OPEN = [0, 15, 30, 42, 50, 57, 66, 80, 95, 112, 130, 146, 163, 180].flatMap((d) => (d === 0 || d === 180 ? [d] : [d, 360 - d])).sort((a, b) => a - b).map(rad);

type Cap = { cols?: number[]; line: Line | ((a: number) => number); out: (a: number, y: number, t: number, i: number, j: number) => number; k: RGB | ((row: number, col: number) => RGB); rows?: number; edge?: number; hang?: (a: number, y: number) => V3; pow?: number };
/** how a hat presses the hair: out at a height becomes at most so much under the band */
type Press = (y: number) => number;
/** hair grown from the scalp: from the crown down to the hairline, following the head; below the ears it can `hang` */
function capOf(H: HeadShape, c: Cap, press: Press | null): Low {
  const cols = c.cols ?? COLS, R = c.rows ?? 6, lineAt = typeof c.line === "function" ? c.line : (a: number) => along(c.line as Line, deg(a));
  const outer: V3[][] = [], inner: V3[][] = [];
  cols.forEach((a, i) => {
    const y1 = lineAt(a), o: V3[] = [], n: V3[] = [];
    for (let j = 0; j <= R; j++) {
      const t = j / R, y = TOP - (TOP - y1) * Math.pow(t, c.pow ?? 1.9);
      let d = c.out(a, y, t, i, j) * (j === R ? c.edge ?? 0.55 : 1); if (j === 0) d = c.out(0, y, 0, 0, 0) * 0.7;
      if (press) d = Math.min(d, press(y));
      if (c.hang && y < 0.125) { const p = c.hang(a, y); o.push(p); const k = 0.012 / Math.max(0.03, Math.hypot(p[0], p[2])); n.push([p[0] * (1 - k), p[1], p[2] * (1 - k)]); }
      else { o.push(headAt(H, a, y, d)); n.push(headAt(H, a, y, -0.005)); }
    }
    outer.push(o); inner.push(n);
  });
  // (the inside only shows where the hair hangs clear of the head)
  return sheet(outer, inner, c.k, true, (j, i) => !c.hang || inner[i]![j + 1]![1] > 0.12);
}
const wobble = (i: number, j: number) => { const x = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return x - Math.floor(x); };

/** a thick coat or jumper: long hair and beards lie further out over it */
const bulky = (L: Look) => { const t = wearOf(L).top.kind; return t === "peacoat" || t === "jumper"; };
function hairOf(L: Look, H: HeadShape, hat: Hat | null, w: Weather): Low {
  const m = new Low(), k = HAIR_COLOURS[L.hairColour]!.rgb, d = shade(k, 0.8), st = L.hair, press = hat?.press ?? null, bare = !hat || hat.open;
  const cap = (c: Omit<Cap, "k"> & { k?: Cap["k"] }) => m.add(capOf(H, { k, ...c }, press));
  /** clumps: every other column a shade darker, for the look of locks */
  const locks: Cap["k"] = (_r, c) => (c % 3 === 1 ? d : k);
  // how far the back of the neck and shoulders reach at a height, so long hair lies outside the clothes
  const B = bodyOf(L), bulk = w.oilskin ? 0.022 : bulky(L) ? 0.038 : 0.01;
  // (and further out the lower it hangs, the more so on a rounded back: the head turns against the shoulders)
  const clear = (y: number) => (y > 0.03 ? 0 : 0.014 * B.stoop + (chestBack(B, y * 1.2 + 0.46) * 1.06 + 0.035 + bulk + 0.014) / 1.2 - y * (0.1 + 0.3 * B.stoop));
  /** hair falling straight from the widest part of the head; `flare` widens it, `under` turns the ends in */
  const fall = (bottom: number, out: number, flare = 0, under = 0.16, wave = 0) => (a: number, y: number): V3 => {
    const p = headAt(H, a, 0.125, out), e = clamp((bottom + 0.035 - y) / 0.035, 0, 1), s = 1 + flare * clamp((0.12 - y) / 0.2, 0, 1) - under * e + wave * Math.sin(y * 75 + deg(a) * 0.04);
    let x = p[0] * s, z = CZ + (p[2] - CZ) * s;
    if (deg(a) > 95) { const c = clear(y) * (0.8 + 0.2 * clamp((deg(a) - 95) / 45, 0, 1)); if (z < c) z = c; if (y < 0) x *= 1 - 0.1 * clamp(-y / 0.1, 0, 1); }
    return [x, y, z];
  };
  /** the lower edge of open hair: a fringe over the face, the sides down to `side`, the back to `back` */
  const open = (fringe: number, side: number, back: number, from = 57): ((a: number) => number) => (a) => {
    const g = deg(a); return g <= from - 6 ? fringe - 0.012 * Math.max(0, g - 25) / 25 : g < from ? fringe - 0.02 : g < 100 ? side : along([[100, side], [116, back + (side - back) * 0.25], [140, back]], g);
  };
  /** a swept fringe or quiff over the forehead */
  const quiff = (h: number, back = 0) => { if (bare) for (let i = 0; i < 4; i++) { const z = i * 0.021 + back; m.add(tube([[-0.062, 0.196 - i * 0.002, -0.064 + z], [-0.032, 0.219 + h * 0.8, -0.089 + z], [0.012, 0.225 + h, -0.09 + z], [0.052, 0.212 + h * 0.5, -0.07 + z], [0.077, 0.185, -0.045 + z]], [0.006, 0.019, 0.0215, 0.0175, 0.004], i & 1 ? d : k, 6)); } };
  switch (st) {
    case 20: break; // bald
    case 0: { // balding: a horseshoe round the back
      const o: V3[][] = [], n: V3[][] = [];
      for (let i = 0; i <= 14; i++) { const a = rad(72 + (i / 14) * 216), g = deg(a), lo = along(SHORT, g), hi = along([[70, 0.135], [84, 0.163], [180, 0.168]], g); const col = [lo, (lo + hi) / 2, hi];
        o.push(col.map((y, j) => headAt(H, a, y, Math.min(press?.(y) ?? 1, j === 1 ? 0.012 : 0.005)))); n.push(col.map((y) => headAt(H, a, y, -0.004))); }
      m.add(sheet(o, n, k, false, () => true)); break;
    }
    case 1: cap({ line: SHORT, out: () => 0.0085 }); break; // cropped
    case 8: cap({ line: HIGH, out: () => 0.0035, k: mix(k, SKINS[L.skin]!.rgb, 0.25) }); break; // buzz cut
    case 2: cap({ line: SHORT, out: (a, y) => 0.008 + 0.012 * clamp((y - 0.15) / 0.06, 0, 1) }); quiff(0.014); break; // swept
    case 9: // side parting: combed over from a dark line on the left
      cap({ line: SHORT, out: (a, y) => 0.009 + clamp((y - 0.14) / 0.08, 0, 1) * (Math.sin(a) > -0.35 ? 0.014 : 0.003), k: (r, c) => ((c === 21 || c === 22) && r > 0 && r < 5 ? d : k) });
      if (bare) for (let i = 0; i < 4; i++) m.add(tube([[-0.034 + i * 0.008, 0.222 - i * 0.004, -0.05 + i * 0.012], [0.004 + i * 0.01, 0.226 - i * 0.003, -0.083 + i * 0.01], [0.05 + i * 0.004, 0.2, -0.078 + i * 0.012], [0.079, 0.172, -0.045 + i * 0.013]], [0.007, 0.016, 0.0145, 0.004], i & 1 ? d : k, 6));
      break;
    case 10: // afro
      cap({ cols: COLS, rows: 7, line: [[0, 0.19], [40, 0.186], [58, 0.155], [70, 0.105], [90, 0.078], [120, 0.06], [180, 0.045]], out: (a, y, t, i, j) => (0.05 + 0.007 * wobble(i, j)) * lerp(0.92, 1, Math.min(1, t * 2)) , edge: 0.72 }); break;
    case 3: { // curly
      cap({ line: SHORT, out: (_a, _y, _t, i, j) => 0.013 + 0.006 * wobble(i, j) });
      const curl: [number, number][] = [[-36, 0.2], [-12, 0.21], [14, 0.207], [38, 0.198], [-66, 0.172], [68, 0.17], [-100, 0.172], [100, 0.175], [-135, 0.15], [135, 0.152], [180, 0.14], [-155, 0.095], [155, 0.095], [180, 0.19], [-60, 0.215], [62, 0.215], [-120, 0.21], [120, 0.21], [0, 0.236]];
      curl.forEach(([g, y], i) => { if (press && y > 0.155) return; const p = headAt(H, rad(g), y, 0.012); m.add(ball(p, 0.021, 0.018, 0.021, i % 3 ? k : d, 6, 4)); });
      break;
    }
    case 14: // pixie
      cap({ line: [[0, 0.176], [30, 0.17], [48, 0.156], [60, 0.142], [70, 0.098], [82, 0.104], [92, 0.13], [108, 0.12], [128, 0.055], [180, 0.04]], out: (a, y, t) => 0.012 + 0.007 * Math.sin(Math.PI * t), k: locks }); break;
    case 4: cap({ cols: OPEN, rows: 8, line: open(0.172, 0.022, 0.012), out: () => 0.0145, hang: fall(0.015, 0.0145, 0.1, 0.12), k: locks }); break; // bob
    case 5: cap({ cols: OPEN, rows: 9, line: open(0.19, 0.0, -0.13), out: () => 0.013, hang: fall(-0.13, 0.013, 0.08, 0.05), k: locks }); break; // long
    case 16: cap({ cols: OPEN, rows: 12, line: open(0.19, -0.008, -0.12), out: (_a, y) => 0.015 + 0.004 * Math.sin(y * 75), hang: fall(-0.12, 0.016, 0.22, 0.1, 0.045), k: locks }); break; // long and wavy
    case 17: { // shoulder curls
      cap({ cols: OPEN, rows: 8, line: open(0.188, 0.02, 0.0), out: () => 0.014, hang: fall(0.0, 0.016, 0.22, 0) });
      for (const s of [-1, 1]) for (const [g, y, r] of [[62, 0.05, 0.021], [70, 0.012, 0.023], [92, 0.07, 0.023], [98, 0.018, 0.026], [128, 0.05, 0.025], [140, 0.002, 0.027], [166, 0.045, 0.024], [170, -0.006, 0.026]] as const) { const p = fall(0, 0.018, 0.22, 0)(rad(s * g), y); m.add(ball(p, r, r * 0.9, r, (g + r * 1000) % 3 > 1 ? d : k, 6, 4)); }
      break;
    }
    case 6: case 15: case 7: case 12: { // pulled back: a bun, a top knot, a ponytail, a braid
      cap({ line: SHORT, out: () => 0.0075, k: locks });
      if (st === 15) { if (bare) { m.add(ball([0, 0.274, 0.03], 0.034, 0.03, 0.034, k, 8, 5), tube([[0, 0.232, 0.024], [0, 0.252, 0.027]], [0.02, 0.017], d, 8)); } break; }
      const y0 = hat ? 0.09 : st === 6 ? 0.2 : 0.175, back = headAt(H, Math.PI, y0, 0)[2];
      if (st === 6) { m.add(ball([0, y0 + (hat ? 0 : 0.022), back + 0.026], 0.045, 0.041, 0.037, k, 9, 6), tube([[0, y0, back - 0.004], [0, y0 + (hat ? 0 : 0.008), back + 0.012]], [0.033, 0.035], d, 9)); break; }
      const zAt = (y: number, o: number) => Math.max(back + o, clear(y) + 0.014);
      m.add(tube([[0, y0, back - 0.006], [0, y0 - 0.004, back + 0.02]], [0.018, 0.019], hx("#b5443a"), 8));
      if (st === 7) m.add(tube([[0, y0 - 0.002, back + 0.014], [0, y0 - 0.02, back + 0.042], [0, 0.07, zAt(0.07, 0.046)], [0, 0.0, zAt(0, 0.036)], [0, -0.075, zAt(-0.075, 0.03)]], [0.014, 0.027, 0.031, 0.027, 0.004], (_r, c) => (c % 3 ? k : d), 8));
      else { for (let i = 0; i < 7; i++) { const y = lerp(y0 - 0.012, -0.1, i / 6); m.add(ball([(i & 1 ? 1 : -1) * 0.006, y, zAt(y, 0.03) + 0.004], 0.026 - i * 0.0014, 0.021, 0.02, i & 1 ? d : k, 7, 4)); }
        m.add(tube([[0, -0.108, zAt(-0.108, 0.03) + 0.004], [0, -0.122, zAt(-0.122, 0.03) + 0.004]], [0.0135, 0.0135], hx("#b5443a"), 7), tube([[0, -0.12, zAt(-0.12, 0.03) + 0.004], [0, -0.15, zAt(-0.15, 0.03) + 0.004]], [0.014, 0.004], k, 6)); }
      break;
    }
    case 13: // two braids, over the shoulders in front
      cap({ line: [...SHORT.filter(([g]) => g < 70), [72, 0.1], [100, 0.085], [180, 0.05]], out: () => 0.009, k: (r, c) => (c === 0 || c === 23 ? (r < 5 ? d : k) : k) });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) { const t = i / 5; m.add(ball([s * (0.094 + 0.012 * Math.sin(t * 2.2)), lerp(0.082, -0.05, t), 0.028 - 0.075 * t * t], 0.0215 - i * 0.001, 0.0195, 0.0205, i & 1 ? d : k, 7, 4)); }
        m.add(ball([s * 0.104, -0.066, -0.05], 0.013, 0.008, 0.013, hx("#b5443a"), 7, 3), tube([[s * 0.104, -0.068, -0.05], [s * 0.104, -0.095, -0.054]], [0.013, 0.003], k, 6));
      }
      break;
    case 19: // puffs: two round bunches high at the back
      cap({ line: SHORT, out: () => 0.007, k: (_r, c) => (c === 0 || c === 23 || c === 12 || c === 11 ? d : k) });
      for (const s of [-1, 1]) { const y = hat && !hat.open ? 0.085 : 0.205, c: V3 = [s * (hat && !hat.open ? 0.112 : 0.092), y, 0.05]; const b = ball(c, 0.042, 0.04, 0.042, k, 9, 6); let q = 0; b.move((p) => p).colour(() => (q++ % 7 === 0 ? d : null)); m.add(b); }
      break;
    case 11: { // locs
      cap({ line: SHORT, out: (_a, _y, _t, i) => 0.0095 + (i & 1) * 0.004, k: (_r, c) => (c & 1 ? d : k) });
      const gs = [66, 82, 98, 114, 130, 146, 162, 180];
      gs.forEach((g, i) => { for (const s of g === 180 ? [1] : [-1, 1]) { const a = rad(s * g), end = g < 90 ? 0.0 : -0.065 - 0.02 * wobble(i, s + 3), f = fall(end, 0.012, 0.12, 0); const top = headAt(H, a, 0.175, 0.003); m.add(tube([top, f(a, 0.115), f(a, 0.045), f(a, lerp(0.045, end, 0.6)), f(a, end)], [0.009, 0.0155, 0.0155, 0.014, 0.007], (i + (s > 0 ? 1 : 0)) & 1 ? d : k, 6)); } });
      break;
    }
    case 18: // mullet
      cap({ cols: OPEN, rows: 8, line: (a) => { const g = deg(a); return g < 104 ? along(SHORT, g) : along([[104, 0.14], [118, 0.03], [140, -0.04], [180, -0.05]], g); }, out: (_a, y) => 0.01 + 0.01 * clamp((y - 0.16) / 0.05, 0, 1), hang: fall(-0.05, 0.012, 0.1, -0.05), k: locks }); quiff(0.004); break;
    case 21: // mohawk
      cap({ line: HIGH, out: () => 0.003, k: mix(k, SKINS[L.skin]!.rgb, 0.4) });
      if (bare) { // the crest: a fin from the forehead over to the nape, its edge cut in points
        const n = 12, sec = Array.from({ length: n + 1 }, (_, i) => { const a = rad(-58 + i * 14.5), c = Math.cos(a), q = Math.sin(a), y = 0.13 + 0.108 * c, z = CZ + 0.103 * q, h = (0.034 + (i & 1) * 0.022) * Math.sin(Math.PI * (0.12 + (0.8 * i) / n)) + 0.004, up = (o: number, x: number): V3 => [x, y + c * o, z + q * o + (o > 0.01 ? 0.008 : 0)]; return [up(-0.012, -0.017), up(h * 0.55, -0.0125), up(h, 0), up(h * 0.55, 0.0125), up(-0.012, 0.017)]; });
        m.add(loft(sec, (r) => (r & 1 ? d : k)));
      }
      break;
    case 22: { // slicked back
      cap({ line: [[0, 0.2], [30, 0.202], [46, 0.19], [60, 0.156], [72, 0.116], [80, 0.116], [86, 0.146], [104, 0.146], [116, 0.09], [180, 0.022]], rows: 8, out: (a, y, t) => 0.01 + 0.007 * Math.sin(Math.PI * t), k: (_r, c) => (c & 1 ? d : k), hang: fall(0.02, 0.012, 0, 0.0) }); break;
    }
  }
  return m;
}

// ───────────────────────── facial hair ─────────────────────────
/** how far the chest stands out under a long beard (a deeper chest pushes the beard forward) */
const chestFront = (B: Body) => B.depth + B.belly[0] * Math.exp(-sq((0.3 - B.belly[1]) / B.belly[2]));
/** a beard grown over the jaw: its top edge (the cheek line) and bottom by angle, how thick, how it narrows below the chin */
function jawHair(H: HeadShape, o: { to: number; top: Line; bottom: (g: number) => number; out: (g: number, t: number) => number; taper?: number; fwd?: number; k: RGB | ((r: number, c: number) => RGB); cols?: number; rows?: number; point?: (p: V3, g: number, t: number) => V3 }): Low {
  const C = o.cols ?? 12, R = o.rows ?? 5, outer: V3[][] = [], inner: V3[][] = [];
  for (let i = 0; i <= C; i++) {
    const g = -o.to + (2 * o.to * i) / C, a = rad(g), y0 = along(o.top, Math.abs(g)), y1 = o.bottom(Math.abs(g)), po: V3[] = [], pi: V3[] = [];
    for (let j = 0; j <= R; j++) {
      const t = j / R, y = lerp(y0, y1, t), d = o.out(Math.abs(g), t) * (j === 0 ? 0.45 : 1), s = clamp((0.028 - y) / 0.13, 0, 1);
      let p = headAt(H, a, Math.max(0.028, y), d);
      if (y < 0.028) { const kx = 1 - (o.taper ?? 0.5) * Math.pow(s, 0.8) - 0.12 * Math.min(1, s * 6), z = -0.05; p = [p[0] * kx, y, z + (p[2] - z) * kx - (o.fwd ?? 0) * Math.min(1, s * 1.6)]; }
      if (o.point) p = o.point(p, g, t);
      po.push(p);
      pi.push(y < 0.02 ? [p[0] * 0.35, y + 0.008, lerp(p[2], -0.045, 0.65)] : headAt(H, a, Math.max(0.02, y), -0.004));
    }
    outer.push(po); inner.push(pi);
  }
  return sheet(outer, inner, o.k, false, () => true);
}
const CHEEK: Line = [[0, 0.056], [14, 0.058], [24, 0.074], [40, 0.082], [58, 0.092], [70, 0.112], [80, 0.128]];
const FULL: Line = [[0, 0.076], [18, 0.078], [40, 0.086], [58, 0.094], [70, 0.112], [80, 0.128]];
function beardOf(L: Look, H: HeadShape): Low {
  const m = new Low(), hair = HAIR_COLOURS[L.hairColour]!.rgb, bd = L.beard, proud = Math.max(0, chestFront(bodyOf(L)) - chestFront(bodyOf({ ...L, build: 0 }))) / 1.2, coat = (bulky(L) ? 0.026 : 0) + proud, k: RGB = L.hairColour === 2 ? hx("#6b4224") : shade(hair, 0.93), d = shade(k, 0.82), mo = shade(k, L.hairColour === 0 ? 1.7 : 0.66);
  const strands = (_r: number, c: number) => (c % 3 === 1 ? d : k);
  const z = (x: number, o: number) => faceZ(H, clamp(x, -0.075, 0.075), 0.084) - o + sq(Math.max(0, Math.abs(x) - 0.06)) * 8;
  /** a moustache: each half a tapering tube from under the nose along `p` */
  const stache = (p: V2[], r: number[], o: number, flat = 0.75) => { for (const s of [-1, 1]) m.add(tube(p.map(([x, y]) => [s * x, y, z(x, o)]), r, mo, 7, flat)); };
  const plain = (o = 0.004) => stache([[0.001, 0.0865], [0.013, 0.0865], [0.027, 0.081], [0.038, 0.071]], [0.0075, 0.0088, 0.0074, 0.002], o);
  const curly = (o: number) => stache([[0.001, 0.0865], [0.02, 0.086], [0.045, 0.079], [0.068, 0.0775], [0.087, 0.0855], [0.0965, 0.1], [0.092, 0.1125], [0.081, 0.1125], [0.0785, 0.1035]], [0.009, 0.0122, 0.0112, 0.0092, 0.0074, 0.0058, 0.0048, 0.0038, 0.0025], o, 0.9);
  switch (bd) {
    case 2: plain(); break;
    case 3: curly(0.006); break;
    case 4: plain(); m.add(jawHair(H, { to: 26, cols: 6, rows: 4, top: [[0, 0.053], [26, 0.056]], bottom: () => -0.012, out: (g, t) => 0.009 + 0.004 * t, taper: 1.6, k })); break; // goatee
    case 5: plain(0.007); m.add(jawHair(H, { to: 82, top: CHEEK, bottom: (g) => along([[0, -0.008], [40, 0.0], [82, 0.055]], g), out: () => 0.0095, taper: 1.2, k: strands })); break; // short beard
    case 6: curly(0.021); m.add(jawHair(H, { to: 84, rows: 7, top: FULL, bottom: (g) => along([[0, -0.085], [30, -0.075], [58, -0.03], [84, 0.05]], g), out: (g, t) => 0.012 + 0.017 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.12)), taper: 0.42, fwd: coat, k: strands })); break; // big beard
    case 7: stache([[0.001, 0.089], [0.016, 0.0885], [0.034, 0.081], [0.046, 0.066], [0.049, 0.053]], [0.0115, 0.0142, 0.0135, 0.0105, 0.004], 0.006, 0.8); break; // walrus
    case 8: for (const s of [-1, 1]) { // mutton chops
      const o: V3[][] = [], n: V3[][] = []; for (let i = 0; i <= 5; i++) { const g = lerp(34, 82, i / 5), y0 = along([[34, 0.062], [55, 0.084], [70, 0.112], [82, 0.13]], g), y1 = along([[34, 0.034], [60, 0.024], [82, 0.05]], g); const c = [0, 1, 2, 3].map((j) => lerp(y0, y1, j / 3)); o.push(c.map((y, j) => headAt(H, rad(s * g), y, j === 0 ? 0.005 : 0.014))); n.push(c.map((y) => headAt(H, rad(s * g), y, -0.004))); }
      m.add(sheet(o, n, (_r, c) => (c & 1 ? d : k), false, () => true)); } break;
    case 9: m.add(jawHair(H, { to: 84, top: [[0, 0.035], [22, 0.037], [45, 0.05], [62, 0.078], [74, 0.112], [84, 0.13]], bottom: (g) => along([[0, -0.035], [40, -0.02], [84, 0.05]], g), out: () => 0.012, taper: 0.8, fwd: proud, k: strands })); break; // sailor's beard: no moustache
    case 10: stache([[0.001, 0.0855], [0.018, 0.087], [0.036, 0.0835], [0.052, 0.087], [0.06, 0.094]], [0.006, 0.0072, 0.0055, 0.0035, 0.0015], 0.004); m.add(jawHair(H, { to: 15, cols: 4, rows: 4, top: [[0, 0.05], [15, 0.05]], bottom: () => -0.03, out: (_g, t) => 0.008 + 0.003 * t, taper: 3, k })); break; // Van Dyke
    case 11: case 12: case 13: { // long: a wizard's point, a fork, a braid
      plain(0.017);
      const len = bd === 11 ? -0.2 : bd === 12 ? -0.13 : -0.045;
      m.add(jawHair(H, { to: 84, rows: bd === 13 ? 6 : 9, top: FULL, bottom: (g) => along([[0, len], [25, len + (bd === 11 ? 0.03 : 0.01)], [55, bd === 13 ? -0.01 : -0.05], [84, 0.05]], g), out: (g, t) => 0.012 + 0.011 * Math.sin(Math.PI * t), taper: bd === 11 ? 0.62 : 0.5, fwd: (bd === 13 ? 0 : 0.015) + coat, k: strands,
        point: bd === 12 ? (p, g, t) => (Math.abs(g) < 12 && p[1] < 0.0 ? [p[0], p[1] + 0.075 * clamp((t - 0.55) / 0.45, 0, 1), p[2] + 0.012] : p) : undefined }));
      if (bd === 13) { for (let i = 0; i < 5; i++) m.add(ball([(i & 1 ? 1 : -1) * 0.004, -0.043 - i * 0.026, -0.09 - i * 0.006], 0.0215 - i * 0.0022, 0.0175, 0.019 - i * 0.0015, i & 1 ? d : k, 7, 4)); m.add(ball([0, -0.168, -0.117], 0.0125, 0.007, 0.0125, hx("#c4993f"), 7, 3), tube([[0, -0.17, -0.117], [0, -0.195, -0.12]], [0.011, 0.003], k, 6)); }
      break;
    }
    case 14: m.add(jawHair(H, { to: 9, cols: 3, rows: 2, top: [[0, 0.053], [9, 0.053]], bottom: () => 0.026, out: () => 0.006, k })); break; // soul patch
  }
  return m;
}

// ───────────────────────── hats ─────────────────────────
type Hat = { mesh: Low; press: Press; /** the crown of the head shows (a flower crown): hair on top stays */ open?: boolean };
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

export function hatOf(L: Look, H: HeadShape, w: Weather): Hat | null {
  const W = wearOf(L), kind: HatKind = w.oilskin ? "souwester" : W.hat, own = W.hatRgb;
  const m = new Low(), tilt = (t: Low, a = 0.07) => t.tilt(a, 0.19, 0);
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
      const s = grown([[0, 0.198], [40, 0.192], [60, 0.165], [78, 0.13], [100, 0.1], [130, 0.07], [180, 0.055]], 0.013, (r) => (r >= 5 ? kd : k), 6, 0.9);
      m.add(s, ball([0, 0.062, 0.113], 0.02, 0.016, 0.015, kd, 7, 4));
      for (const q of [-1, 1]) m.add(tube([[q * 0.006, 0.058, 0.118], [q * 0.022, 0.035, 0.128], [q * 0.034, 0.0, 0.135]], [0.008, 0.017, 0.004], k, 6, 0.45));
      return { mesh: m, press: (y) => (y > 0.07 ? 0.004 : 0.012) };
    }
    case "beanie": case "bobble": {
      const k: RGB = own ?? (kind === "beanie" ? hx("#35507a") : hx("#b5443a")), kd = shade(k, 0.78), white: RGB = hx("#f2eee4");
      m.add(capOf(H, { line: [[0, 0.176], [180, 0.15]], out: (_a, y) => 0.0145 + 0.02 * clamp((y - 0.21) / 0.03, 0, 1), k: kind === "bobble" ? (r) => (r === 2 ? white : k) : (_r, c) => (c & 1 ? k : shade(k, 0.93)), rows: 6, edge: 1 }, null));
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
      const b = grown([[0, 0.182], [50, 0.17], [90, 0.152], [180, 0.118]], 0.0125, k, 5);
      for (const [g, y] of [[-34, 0.203], [0, 0.216], [34, 0.203], [70, 0.186], [-70, 0.186], [105, 0.2], [-105, 0.2], [145, 0.17], [-145, 0.17], [180, 0.205]] as const) { const p = headAt(H, rad(g), y, 0.0125); b.dot(p, sub(p, [0, 0.12, CZ]), 0.0065, hx("#f2eee4"), 6); }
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
  const m = new Low(), g = L.glasses ?? 0, e = L.earrings ?? 0, gold: RGB = hx("#d1a544");
  if (g === 1 || g === 2 || g === 3) {
    const k: RGB = g === 1 ? hx("#b08a3c") : hx("#2c2422"), n = g === 2 ? 4 : 10, r = 0.0225, z = headAt(H, 0, 0.122)[2] - 0.0135, th = g === 1 ? 0.0021 : 0.0032;
    for (const s of [-1, 1]) {
      const at = (i: number): V3 => { if (g === 2) { const c = [[-1, 0.8], [1, 0.8], [0.88, -0.78], [-0.88, -0.78]][i % 4]!; return [s * 0.035 + s * c[0]! * r * 1.05, 0.12 + c[1]! * r * 0.92, z + Math.max(0, c[0]!) * 0.01]; } const a = ((i + 0.5) / n) * Math.PI * 2; return [s * 0.035 + r * Math.sin(a), 0.12 + r * Math.cos(a), z + Math.max(0, s * Math.sin(a)) * 0.01]; };
      for (let i = 0; i < n; i++) m.add(tube([at(i), at(i + 1)], [th, th], k, 4));
      if (g === 3) { const f = Array.from({ length: n }, (_, i) => at(i)); m.add(loft([f, f.map((p) => [p[0], p[1], p[2] + 0.0025] as V3)], hx("#2f3a44"))); } // dark lenses
      m.add(tube([[s * 0.0585, 0.126, z + 0.01], [s * 0.093, 0.127, z + 0.034], [s * 0.1, 0.128, 0.016]], [th, th, th], k, 4));
    }
    m.add(tube([[-0.0135, 0.124, z], [0, 0.1275, z - 0.001], [0.0135, 0.124, z]], [th, th, th], k, 4));
  } else if (g === 4) { // an eye patch on its strap
    const k: RGB = hx("#241f1f"), o: V3[][] = [], n: V3[][] = [];
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, y = 0.142 + 0.03 * Math.sin(a + 2.6) ; o.push([y - 0.004, y + 0.004].map((q) => headAt(H, a, q, 0.0185))); n.push([y - 0.004, y + 0.004].map((q) => headAt(H, a, q, -0.003))); }
    m.add(sheet(o, n, k, true));
    const c = round(0.035, 0.121, 0.021, 0.023, 10), f = c.map(([x, y]) => [x, y, faceZ(H, x, y) - 0.006] as V3);
    m.add(loft([f.map((p) => [p[0], p[1], p[2] + 0.008] as V3), f, f.map((p) => [0.035 + (p[0] - 0.035) * 0.6, 0.121 + (p[1] - 0.121) * 0.6, p[2] - 0.005] as V3)], k));
  }
  if (e) for (const s of [-1, 1]) {
    const x = s * (L.sex === "f" ? 0.093 : 0.096), y = 0.094;
    if (e === 1) m.add(ball([x, y, 0.008], 0.0052, 0.0052, 0.0052, gold, 6, 4));
    else if (e === 2) for (let i = 0; i < 8; i++) { const p = (q: number): V3 => { const a = (q / 8) * Math.PI * 2; return [x + s * 0.004, y - 0.011 + 0.0125 * Math.cos(a), 0.012 + 0.0125 * Math.sin(a)]; }; m.add(tube([p(i), p(i + 1)], [0.0022, 0.0022], gold, 4)); }
    else m.add(ball([x, y, 0.01], 0.004, 0.004, 0.004, gold, 6, 3), ball([x, y - 0.014, 0.01], 0.0065, 0.009, 0.0065, hx("#3f9aa0"), 6, 4));
  }
  return m;
}

/** the head by its pieces (the checks look at them one by one) */
export function headPieces(L: Look, w: Weather = {}) {
  const H = headShape(L), hat = hatOf(L, H, w);
  return { face: face(L, H), hair: hairOf(L, H, hat, w), beard: beardOf(L, H), hat: hat?.mesh ?? new Low(), extras: extras(L, H) };
}
export function headModel(L: Look, w: Weather = {}): Float32Array {
  const p = headPieces(L, w);
  return new Low().add(p.face, p.hair, p.beard, p.hat, p.extras).mesh();
}
