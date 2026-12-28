/**
 * What The Realm's people wear over their clothes (style.ts `TOON`), cut in the same flat planes as the rest of them:
 * belts with square buckles and pouches, split tunics with ragged hems under a pointed panel, fur mantles and capelets,
 * cloaks in long folds, a strap across the chest, leather bracers and turned boot cuffs. Which of these a look wears
 * goes by its clothes, so the same clothes always come with the same layers. clothes.ts puts them on each part.
 */
import { Low, along, box, hx, lerp, loft, mix, oval, ring, shade, sheet, type RGB, type V2, type V3 } from "./lowmesh";
import { wearOf, type Body, type Look } from "./looks";

/** the dyed cloths and the furs the layers come in */
const TONES = ["#2d6b70", "#4d6b3b", "#8e3a2d", "#6b4a2e", "#455a70", "#94702c"].map(hx);
const FURS = ["#cbb894", "#8b775e", "#b5a084", "#6d6054"].map(hx);
const STRAP = hx("#452a1a"), LEATHER = hx("#6c4428"), BRASS = hx("#c19a48"), DARK = hx("#2a2119");

export type Outfit = { mantle: "fur" | "cape" | null; cloak: boolean; strap: boolean; tabard: boolean; bracers: boolean; pouches: boolean; tone: RGB; other: RGB; fur: RGB };
export function outfitOf(L: Look): Outfit {
  // (by body and clothes alone, so changing your hair never changes your cloak, and every part agrees)
  const w = wearOf(L).top, top = w.kind, h = L.skin * 7 + Math.round(w.rgb[0] * 23 + w.rgb[1] * 41 + w.rgb[2] * 13) + (L.build ?? 0) * 3 + (L.sex === "f" ? 1 : 0) + (L.age === "old" ? 2 : 0);
  const o: Outfit = { mantle: null, cloak: false, strap: false, tabard: false, bracers: false, pouches: true, tone: TONES[h % TONES.length]!, other: TONES[(h + 2) % TONES.length]!, fur: FURS[h % FURS.length]! };
  switch (top) {
    case "tunic": return { ...o, mantle: "fur", strap: true, tabard: true, bracers: true };
    case "shirt": return { ...o, mantle: h % 3 === 0 ? "cape" : null, cloak: h % 3 === 1, strap: h % 3 !== 0, tabard: h % 2 === 0, bracers: true };
    case "check": return { ...o, mantle: h % 2 ? "cape" : null, strap: h % 2 === 0, bracers: true };
    case "waistcoat": return { ...o, cloak: true };
    case "jumper": case "snowknit": return { ...o, mantle: "fur" };
    case "peacoat": case "captain": return { ...o, cloak: true, mantle: h % 2 ? "fur" : null, bracers: false };
    case "bodice": return { ...o, mantle: h % 3 ? "cape" : "fur", bracers: true };
    case "blouse": case "smock": return { ...o, mantle: h % 2 ? "cape" : null, strap: h % 2 === 0 };
    default: return { ...o, strap: true };
  }
}

/** where the chest's surface is, so a layer lies on it */
export type Fit = { B: Body; front: (x: number, y: number) => number; back: (x: number, y: number) => number; hair: number; beard: number };
/** the styles that hang over the shoulders, and the beards over the chest (looks.ts HAIRS, BEARDS) */
const LONG_HAIR = new Set([4, 5, 7, 11, 12, 16, 17, 18]), LONG_BEARDS = new Set([6, 9, 11, 12, 13]);
/** a shade of its own for each facet of a fur or a cloth */
const fleck = (k: RGB, i: number, j: number, by = 0.08) => shade(k, 1 + (((i * 7 + j * 13 + ((i * j) % 5)) % 9) / 8 - 0.5) * by * 2);
/** a flat band along a path, `w` wide, its edges running `into` (along z) what it lies on, so it never floats */
function ribbon(out: Low, p: V3[], w: number, k: RGB, into: number) {
  const side = p.map((c, i): V2 => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y) || 1; return [(-y / l) * (w / 2), (x / l) * (w / 2)]; });
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i]!, b = p[i + 1]!, s = side[i]!, t = side[i + 1]!;
    const A: V3 = [a[0] + s[0], a[1] + s[1], a[2]], B: V3 = [b[0] + t[0], b[1] + t[1], b[2]], C: V3 = [b[0] - t[0], b[1] - t[1], b[2]], D: V3 = [a[0] - s[0], a[1] - s[1], a[2]], c = fleck(k, i, 1, 0.06), deep = (q: V3): V3 => [q[0], q[1], q[2] + into];
    out.quad(A, B, C, D, c); out.quad(A, B, deep(B), deep(A), shade(c, 0.7)); out.quad(D, C, deep(C), deep(D), shade(c, 0.7));
  }
}
/** a raised square (or diamond) plate, its face toward -z (`dir` -1) or +z */
export function squarePlate(out: Low, x: number, y: number, z: number, r: number, k: RGB, diamond = false, dir = -1) {
  const at = (q: number, d: number): V3[] => (diamond ? [[0, q], [q, 0], [0, -q], [-q, 0]] : [[-q, q], [q, q], [q, -q], [-q, -q]]).map(([u, v]) => [x + u!, y + v! * 0.92, z + dir * d] as V3);
  out.add(loft([at(r, 0), at(r * 0.92, 0.008), at(r * 0.5, 0.009), at(0.0005, 0.009)], (row) => (row === 2 ? shade(k, 0.55) : k)));
}

// ───────────────────────── on the chest ─────────────────────────
export function chestGear(f: Fit, o: Outfit, out: Low) {
  const { B } = f, n = B.neck, a = B.arm;
  if (o.strap) { // across from the right shoulder to the left hip, front and back
    const P = Array.from({ length: 9 }, (_, i): V2 => { const t = i / 8; return [lerp(B.shoulder * 0.56, -0.105, t), lerp(0.43, 0.02, t)]; });
    ribbon(out, P.map(([x, y]) => [x, y, f.front(x, y) - 0.007] as V3), 0.036, STRAP, 0.014);
    ribbon(out, P.map(([x, y]) => [x, y, f.back(x, y) + 0.007] as V3), 0.036, STRAP, -0.014);
    const [x, y] = P[3]!; squarePlate(out, x, y, f.front(x, y) - 0.012, 0.024, BRASS);
  }
  if (o.cloak) { // hanging from the shoulders down the back in long folds, its hem in points
    const C = 9, R = 6, outer: V3[][] = [], inner: V3[][] = [];
    for (let i = 0; i < C; i++) {
      const th = ((96 + (i / (C - 1)) * 168) * Math.PI) / 180, edge = i === 0 || i === C - 1;
      outer.push([]); inner.push([]);
      for (let j = 0; j < R; j++) {
        const t = j / (R - 1), y = j === R - 1 ? (i & 1 ? -0.34 : -0.27) : lerp(0.45, -0.27, t);
        const w = j === 0 ? n + 0.035 : j === 1 ? B.shoulder * 0.98 : B.shoulder + 0.02 + 0.09 * t;
        const deep = (j === 0 ? n + 0.026 : f.back(0, Math.max(0.02, y)) + 0.028 + 0.1 * t * t) + (i & 1 ? 0.034 : -0.004) * t;
        const [x, z] = oval(th, w, 0.02, deep, 2.4);
        outer[i]!.push([x, y - (edge && j === 1 ? 0.02 : 0), z]); inner[i]!.push([x * 0.95, y - (edge && j === 1 ? 0.02 : 0), z - 0.012]);
      }
    }
    out.add(sheet(outer, inner, (j, i) => fleck(i & 1 ? o.tone : shade(o.tone, 0.9), i, j, 0.04)));
    for (const s of [-1, 1]) { const x = s * (n + 0.05); squarePlate(out, x, 0.425, f.front(x, 0.415) - 0.012, 0.022, BRASS, true); }
    ribbon(out, [[-(n + 0.05), 0.425], [-0.02, 0.405], [0.02, 0.405], [n + 0.05, 0.425]].map(([x, y]) => [x!, y!, f.front(x!, y!) - 0.012] as V3), 0.012, LEATHER, 0.012);
  }
  if (o.mantle) { // over the shoulders: fur in ragged tufts, or a short cape cut in points
    const fur = o.mantle === "fur", k = fur ? o.fur : o.tone, N = fur ? 24 : 16;
    // (close to the chest where long hair or a long beard lies over it, so neither is swallowed)
    const front = -f.front(0, 0.38), back = f.back(0, 0.38), hair = LONG_HAIR.has(f.hair), beard = LONG_BEARDS.has(f.beard), fr = beard ? 0.014 : 0.032, bk = hair ? 0.016 : 0.032;
    const at = (i: number, w: number, fr: number, bk: number, y: number, sq: number): V3 => { const [x, z] = oval((i / N) * Math.PI * 2, w, fr, bk, sq); return [x, y, z]; };
    const each = (make: (i: number, c: number, s: number) => V3) => Array.from({ length: N }, (_, i) => { const th = (i / N) * Math.PI * 2; return make(i, Math.cos(th), Math.abs(Math.sin(th))); });
    const hem = (c: number, s: number) => lerp(c > 0 ? (fur ? 0.33 : 0.3) : fur ? 0.29 : 0.25, 0.345, s * s);
    const jag = fur ? 0.045 : 0.032;
    out.add(loft([
      each((i, c) => at(i, n + 0.012, n + 0.014, n + 0.02, 0.478 + 0.018 * Math.max(0, -c), 2)),
      each((i, c) => at(i, n + (fur ? 0.052 : 0.036), n + (fur ? 0.062 : 0.04), n + (fur ? 0.06 : 0.046), 0.462 + 0.012 * Math.max(0, -c) - (i & 1 ? 0.007 : 0), 2)),
      each((i) => at(i, B.shoulder * 0.9, front + fr * 0.75, back + bk * 0.75, 0.428 - (fur && i & 1 ? 0.012 : 0), 2.5)),
      each((i, c, s) => at(i, B.shoulder + 0.066 * a + (i & 1 ? 0.008 : 0), front + fr, back + bk, hem(c, s) - (i & 1 ? jag : 0), 2.3)),
      each((i, c, s) => at(i, B.shoulder + 0.03 * a, front + 0.01, back + 0.01, hem(c, s) + 0.02, 2.3)),
    ], (row, i) => (row === 3 ? shade(k, 0.66) : fleck(k, i, row, fur ? 0.11 : 0.04))));
    if (!fur && !hair) { // the hood thrown back (long hair hides where it would lie)
      const h = (w: number, d: number, y: number, z: number): V3[] => ring(8, y, w, d, d, 2.2, 0, z);
      out.add(loft([h(0.075, 0.03, 0.465, back + 0.015), h(0.092, 0.052, 0.42, back + 0.045), h(0.062, 0.04, 0.35, back + 0.055), h(0.001, 0.001, 0.27, back + 0.055)], (row, i) => fleck(shade(k, 0.92), i, row, 0.05)));
    }
  }
}

// ───────────────────────── round the hips ─────────────────────────
export type Hips = { wide: (y: number) => number; deep: (y: number) => number; round: (y: number, q: number, g: number) => V3[] };
/** the belt, what hangs from it */
export function beltGear(h: Hips, o: Outfit, out: Low) {
  out.add(loft([h.round(-0.006, 1.03, 0.004), h.round(-0.004, 1.04, 0.013), h.round(0.068, 1.01, 0.013), h.round(0.07, 1.0, 0.004)], STRAP));
  const z = -h.deep(0.03) - 0.02;
  squarePlate(out, 0, 0.031, z, 0.043, BRASS);
  ribbon(out, [[0.05, 0.03, z - 0.002], [0.062, -0.035, z - 0.008], [0.066, -0.11, z - 0.012], [0.066, -0.135, z - 0.012]], 0.03, LEATHER, 0.014);
  if (o.pouches) for (const [s, q] of [[-1, 1], [1, 0.78]] as const) {
    const x = s * h.wide(0) * 0.98, w = 0.033 * q;
    out.add(box(x - w, -0.075 * q, -0.075, x + w, 0.012, -0.015, LEATHER), box(x - w - 0.003, -0.025 * q, -0.081, x + w + 0.003, 0.02, -0.009, shade(LEATHER, 0.72)));
    out.add(box(x - 0.007, -0.033 * q, -0.086, x + 0.007, -0.019 * q, -0.08, BRASS));
  }
}
/** a tunic's skirt below the belt, ragged at the hem, and a pointed panel before and behind */
export function tabardGear(h: Hips, o: Outfit, cloth: RGB, out: Low) {
  const at = (y: (i: number) => number, q: number, g: number): V3[] => h.round(0, q, g).map((p, i) => [p[0], y(i), p[2]]);
  out.add(loft([at(() => 0.012, 1.02, 0.006), at(() => -0.085, 1.12, 0.014), at((i) => (i & 1 ? -0.215 : -0.165), 1.16, 0.026), at((i) => (i & 1 ? -0.195 : -0.15), 1.06, 0.014)], (row, i) => (row === 2 ? shade(cloth, 0.6) : fleck(row === 1 && i % 5 > 1 ? shade(cloth, 0.93) : cloth, i, row, 0.05))));
  for (const d of [-1, 1]) { // (d -1: the front; each row lies just off the skirt at that height)
    const q: [number, number][] = [[-0.32, 1.19], [-0.2, 1.16], [-0.085, 1.12], [0.012, 1.02]], g: [number, number][] = [[-0.32, 0.03], [-0.2, 0.026], [-0.085, 0.014], [0.012, 0.012]];
    const z = (y: number) => d * ((h.deep(0) - (d > 0 ? 0.012 : 0)) * along(q, y) + along(g, y) + 0.008);
    const rows: [number, number][] = [[0.012, 0.07], [-0.085, 0.069], [-0.165, 0.065], [-0.245, 0.062]];
    const pt = (x: number, y: number, more = 0): V3 => [x, y, z(y) + d * more], in_ = (x: number, y: number): V3 => pt(x, y, -0.02);
    const edge = (a: [number, number], b: [number, number]) => out.quad(pt(...a), pt(...b), in_(...b), in_(...a), shade(o.tone, 0.7));
    for (let i = 0; i + 1 < rows.length; i++) {
      const [y0, w0] = rows[i]!, [y1, w1] = rows[i + 1]!;
      out.quad(pt(-w0, y0), pt(w0, y0), pt(w1, y1), pt(-w1, y1), fleck(o.tone, i, d + 1, 0.05));
      for (const s of [-1, 1]) edge([s * w0, y0], [s * w1, y1]);
    }
    out.tri(pt(-0.062, -0.245), pt(0.062, -0.245), pt(0, -0.318), o.tone);
    for (const s of [-1, 1]) edge([s * 0.062, -0.245], [0, -0.318]);
    ribbon(out, [pt(-0.053, -0.232, 0.004), pt(0, -0.296, 0.004), pt(0.053, -0.232, 0.004)], 0.012, BRASS, -d * 0.008);
    if (d < 0) squarePlate(out, 0, -0.135, z(-0.135) - 0.002, 0.026, mix(o.fur, BRASS, 0.3), true); // (a device on the front)
  }
}

// ───────────────────────── over armor ─────────────────────────
/** shoulder plates, one lapping the next, pointed at the side (arm space; the same for either arm) */
export function pauldrons(a: number, layers: number, k: RGB, edge: RGB, out: Low) {
  for (let i = layers - 1; i >= 0; i--) {
    const y = 0.012 - i * 0.05, r = (0.108 - i * 0.008) * a, at = (yy: number, q: number, point = 0): V3[] => ring(8, yy, r * q, r * q * 1.02, r * q * 1.02).map((p, c) => [p[0], p[1] - (c % 4 === 2 ? point : c & 1 ? point * 0.3 : 0), p[2]]);
    out.add(loft([at(y + 0.052 - i * 0.012, 0.28), at(y + 0.032, 0.82), at(y - 0.028, 1, 0.026), at(y - 0.044, 0.99, 0.028), at(y - 0.034, 0.82, 0.02)], (row, c) => (row === 2 ? edge : row === 3 ? shade(k, 0.55) : fleck(k, c, row + i, 0.06))));
  }
}
/** a round shield: boards (or paint) within an iron rim, an iron boss and rivets; its face toward −z */
export function roundShield(R: number, paint: RGB[] | null, out: Low) {
  const IRON = hx("#5d646c"), LIGHT = hx("#8d959c"), WOODS = ["#8a5f38", "#99703f", "#7d5431", "#a2794a"].map(hx), N = 6;
  for (let i = 0; i < N; i++) { // the boards, each its own plane
    const x0 = -R + (i * 2 * R) / N, x1 = x0 + (2 * R) / N, xs = [x0, (x0 + x1) / 2, x1], h = (x: number) => Math.sqrt(Math.max(0, R * R - x * x)), z = -0.024 - (i & 1 ? 0.004 : 0);
    const face: V2[] = [...xs.map((x): V2 => [x, h(x)]), ...[...xs].reverse().map((x): V2 => [x, -h(x)])];
    for (const up of [1, -1]) {
      const half: V2[] = [[x0, 0], ...face.filter(([, y]) => y * up > 0).map(([x, y]): V2 => [x, y]), [x1, 0]];
      const k = paint ? paint[((i < N / 2 ? 0 : 1) + (up > 0 ? 0 : 1)) % paint.length]! : WOODS[i % WOODS.length]!;
      const P = [...(up > 0 ? half : [half[0]!, ...half.slice(1, -1).reverse(), half[half.length - 1]!])].map(([x, y]) => [x, y, z] as V3);
      for (let j = 1; j + 1 < P.length; j++) out.tri(P[0]!, P[j]!, P[j + 1]!, shade(k, i & 1 ? 0.92 : 1));
    }
  }
  const at = (r: number, z: number, n = 14): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [r * Math.sin(a), r * Math.cos(a), z]; });
  out.add(loft([at(R * 0.9, -0.022), at(R * 0.93, -0.042), at(R * 1.02, -0.034), at(R * 1.05, -0.008), at(R * 1.0, 0.012), at(R * 0.9, 0.014)], (row, c) => fleck(row === 1 ? LIGHT : IRON, c, row, 0.09)));
  out.add(loft([at(R * 0.96, 0.008), at(0.012, 0.01)], (_r, c) => fleck(WOODS[2]!, c, 1, 0.07)));
  if (paint) for (const [w, h] of [[0.022, R * 0.92], [R * 0.92, 0.022]] as const) out.add(box(-w, -h, -0.042, w, h, -0.026, IRON));
  out.add(loft([at(0.094, -0.026, 8), at(0.082, -0.052, 8), at(0.05, -0.084, 8), at(0.006, -0.098, 8)], (row, c) => fleck(row ? LIGHT : IRON, c, row, 0.1)));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.39, x = R * 0.975 * Math.sin(a), y = R * 0.975 * Math.cos(a); out.add(box(x - 0.011, y - 0.011, -0.05, x + 0.011, y + 0.011, -0.034, BRASS)); }
  out.add(box(-0.055, -0.022, 0.018, 0.055, 0.022, 0.038, LEATHER));
}

// ───────────────────────── arms and legs ─────────────────────────
/** a leather bracer on the forearm, two straps round it (forearm space: the wrist at -0.23) */
export function bracer(a: number, out: Low) {
  const at = (y: number, r: number, point = 0): V3[] => ring(8, y, r * a, r * a).map((p, i) => [p[0], p[1] + (i % 4 === 2 ? point : 0), p[2]]);
  out.add(loft([at(-0.092, 0.05), at(-0.092, 0.063, 0.028), at(-0.15, 0.06), at(-0.214, 0.053), at(-0.218, 0.04)], (row, i) => fleck(LEATHER, i, row, 0.06)));
  for (const [y, r] of [[-0.128, 0.0625], [-0.19, 0.0568]] as const) out.add(loft([at(y + 0.01, r - 0.006), at(y + 0.008, r + 0.003), at(y - 0.008, r + 0.002), at(y - 0.01, r - 0.007)], STRAP));
}
/** the top of a boot turned down (fur, or leather) in points, and a strap at the ankle (shin space) */
export function bootCuff(o: Outfit, top: number, r: number, leather: RGB, out: Low) {
  const fur = o.mantle === "fur", k = fur ? o.fur : shade(leather, 1.3);
  const at = (y: (i: number) => number, q: number): V3[] => ring(10, 0, q * r, q * r, q * r, 2, 0, 0.004).map((p, i) => [p[0], y(i), p[2]]);
  out.add(loft([at(() => top + 0.022, 0.066), at(() => top + 0.026, 0.085), at((i) => top - (i & 1 ? 0.062 : 0.026), 0.089), at((i) => top - (i & 1 ? 0.04 : 0.016), 0.07)], (row, i) => (row === 2 ? shade(k, 0.65) : fleck(k, i, row, fur ? 0.11 : 0.05))));
  out.add(loft([at(() => -0.372, 0.052), at(() => -0.374, 0.063), at(() => -0.398, 0.061), at(() => -0.4, 0.049)], DARK));
}

// ───────────────────────── the facets' own shades ─────────────────────────
/** each larger facet a shade of its own, as a hand-painted low-poly figure has, and the whitest cloth toned to cream
 * (the bare `skin` is left even: broken up, a face reads as blotched) */
export function weathered(m: Float32Array, skin: RGB): Float32Array {
  for (let t = 0; t < m.length; t += 21) {
    const ux = m[t + 7]! - m[t]!, uy = m[t + 8]! - m[t + 1]!, uz = m[t + 9]! - m[t + 2]!, vx = m[t + 14]! - m[t]!, vy = m[t + 15]! - m[t + 1]!, vz = m[t + 16]! - m[t + 2]!;
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    const h = Math.sin((m[t]! + m[t + 7]! + m[t + 14]!) * 127.1 + (m[t + 1]! + m[t + 8]! + m[t + 15]!) * 311.7 + (m[t + 2]! + m[t + 9]! + m[t + 16]!) * 74.7) * 43758.5453;
    const bare = Math.hypot(m[t + 3]! - skin[0], m[t + 4]! - skin[1], m[t + 5]! - skin[2]) < 0.09;
    const j = area > 4e-4 && !bare ? 1 + (h - Math.floor(h) - 0.5) * 0.1 : 1;
    for (let p = t; p < t + 21; p += 7) {
      let r = m[p + 3]!, g = m[p + 4]!, b = m[p + 5]!; if (r > 1.5) continue; // (a glowing colour)
      if (Math.min(r, g, b) > 0.76) { r *= 0.93; g *= 0.89; b *= 0.8; }
      if (!bare) { const l = 0.3 * r + 0.55 * g + 0.15 * b; r += (l - r) * 0.1; g += (l - g) * 0.1; b += (l - b) * 0.1; } // (dyes a little earthy)
      m[p + 3] = Math.min(1, r * j); m[p + 4] = Math.min(1, g * j); m[p + 5] = Math.min(1, b * j);
    }
  }
  return m;
}
