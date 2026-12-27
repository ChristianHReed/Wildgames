/**
 * The painted-film head (style.ts `TOON`): the face, the locks of hair and the head's lines that head.ts uses in place
 * of its own, after the hand-drawn European stories of the Japanese studios: a soft round face, plain clear eyes with
 * one glint under a single drawn lid, a gentle mouth, rosy cheeks, and hair in a few soft rounded locks.
 */
import { headAt, type HeadShape } from "./head";
import { Low, clamp, hx, lerp, loft, mix, norm, rad, round, shade, sub, type RGB, type V2, type V3 } from "./lowmesh";
import { EYES, HAIR_COLOURS, LIPS, SKINS, type Look } from "./looks";

const CZ = 0.005;
/** how the head's rows are drawn in and out, chin to crown: a soft, round chin */
export const TOON_WIDTH = [0.68, 0.78, 0.9, 0.98, 1.01, 1.02, 1.02, 1.02, 1.01, 1, 1];
/** how much further forward the lowest rows come (m) */
export const TOON_CHIN = [0.002, 0.002, 0.001];
/** where the eyes are: how far from the middle, how high, half width and height */
export function toonEyes(L: Look) {
  const woman = L.sex === "f", old = L.age === "old";
  return { x: 0.039, y: 0.11, rx: woman ? 0.0172 : 0.0162, ry: (woman ? 0.0168 : 0.0146) * (old ? 0.72 : 1) };
}

/** what of one outward-or-not convex outline lies inside another (both wound the same way once turned) */
function clip(poly: V2[], by: V2[]): V2[] {
  const area = (q: V2[]) => q.reduce((a, p, i) => a + p[0] * q[(i + 1) % q.length]![1] - p[1] * q[(i + 1) % q.length]![0], 0);
  const B = area(by) < 0 ? [...by].reverse() : by;
  let out = area(poly) < 0 ? [...poly].reverse() : poly;
  for (let e = 0; e < B.length && out.length > 2; e++) {
    const a = B[e]!, b = B[(e + 1) % B.length]!, side = (p: V2) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    const next: V2[] = [];
    for (let i = 0; i < out.length; i++) {
      const p = out[i]!, q = out[(i + 1) % out.length]!, d = side(p), f = side(q);
      if (d >= 0) next.push(p);
      if (d * f < 0) { const t = d / (d - f); next.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t)]); }
    }
    out = next;
  }
  return out;
}

/** eyes, brows and mouth, laid on the head `m` */
export function toonFeatures(L: Look, H: HeadShape, m: Low) {
  const skin = SKINS[L.skin]!.rgb, hair = HAIR_COLOURS[L.hairColour]!.rgb, iris = EYES[L.eyes]!.rgb;
  const woman = L.sex === "f", old = L.age === "old", E = toonEyes(L);
  const ink: RGB = [0.16, 0.09, 0.08], lid: RGB = mix(shade(skin, 0.3), ink, 0.75), white: RGB = [0.96, 0.95, 0.92];
  const brow = shade(hair, L.hairColour === 6 || L.hairColour === 7 ? 0.82 : 0.68);
  const rose = mix(skin, L.skin === 5 || L.skin === 8 || L.skin === 9 ? hx("#b8433a") : hx("#e8685c"), L.blush ? 0.3 : 0.14);
  for (const s of [-1, 1]) {
    const cx = s * E.x, at = (u: number, v: number): V2 => [cx + s * u * E.rx, E.y + v * E.ry]; // (u: outward, v: up)
    const eye = ([[-1, -0.05], [-0.72, 0.64], [-0.1, 0.96], [0.56, 0.86], [1.02, 0.28], [0.82, -0.52], [0.28, -0.9], [-0.36, -0.88], [-0.82, -0.56]] as V2[]).map(([u, v]) => at(u, v));
    m.front(round(s * 0.058, 0.082, 0.016, 0.0095, 8), rose);
    m.front(eye, white);
    const lay = (q: V2[], k: RGB) => { const c = clip(q, eye); if (c.length > 2) m.front(c, k); };
    const disc = (v: number, rx: number, ry: number, n = 10) => round(cx + s * 0.05 * E.rx, E.y + v * E.ry, rx, ry, n);
    const r = Math.min(E.rx * 0.66, E.ry * 0.9);
    lay(disc(0.02, r, r * 1.08, 13), mix(iris, ink, 0.38));
    lay(disc(-0.28, r * 0.66, r * 0.6), mix(iris, ink, 0.05));
    lay(disc(0.06, r * 0.46, r * 0.52, 8), ink);
    lay(round(cx - 0.2 * E.rx, E.y + 0.3 * E.ry, r * 0.3, r * 0.3, 7), [1, 1, 0.98]); // one glint, the same side on both
    // the drawn upper lid, a little heavier outward; hers with two short lashes
    const top: V2[] = [[-1.06, -0.04], [-0.64, 0.8], [0.34, 1.02], [1.12, 0.3]].map(([u, v]) => at(u!, v!));
    m.line(top, (t) => 0.0015 + (woman ? 0.0026 : 0.002) * Math.sin(Math.PI * clamp(t * 0.9 + 0.05, 0, 1)), lid);
    if (woman) { m.line([at(0.95, 0.55), at(1.42, 0.68)], (t) => 0.002 - 0.0014 * t, lid); m.line([at(1.1, 0.28), at(1.48, 0.26)], (t) => 0.0017 - 0.0012 * t, lid); }
    if (!woman || old) m.line([at(-0.3, -1.04), at(0.3, -1.08), at(0.7, -0.84)], 0.0009, mix(skin, ink, 0.34)); // a faint lower lid
    if (L.brows !== 4) {
      const heavy = [0.0024, 0.0034, 0.0052, 0.0072][L.brows] ?? 0.0034, by = E.y + E.ry + (woman ? 0.014 : 0.012);
      m.line([[cx - s * 0.015, by - (woman ? 0.0002 : 0.0012)], [cx + s * 0.003, by + 0.0032], [cx + s * 0.021, by - 0.0006]],
        (t) => heavy * (1 - 0.55 * t), brow);
    }
    if (old) { m.line([[s * 0.062, E.y - 0.002], [s * 0.073, E.y + 0.003]], 0.0015, shade(skin, 0.84)); m.line([at(-0.5, -1.75), at(0.4, -1.95), at(1.05, -1.4)], 0.0013, shade(skin, 0.86)); m.line([[s * 0.017, 0.073], [s * 0.029, 0.055]], 0.0013, shade(skin, 0.85)); }
  }
  if (old) m.line([[-0.026, 0.166], [0, 0.169], [0.026, 0.166]], 0.0017, shade(skin, 0.87));
  // the mouth: an easy smile
  const lip = LIPS[L.lips]!.rgb ?? mix(skin, hx("#8a332c"), 0.62), my = 0.054;
  m.line([[-0.0165, my + 0.0058], [-0.0095, my + 0.0012], [0, my - 0.0004], [0.0095, my + 0.0012], [0.0165, my + 0.0058]], (t) => 0.0017 + (L.lips || woman ? 0.0036 : 0.0012) * Math.sin(Math.PI * t), lip);
}

// ───────────────────────── hair in locks ─────────────────────────
/** a smooth way through `p`, in `n` steps */
function curve(p: V3[], n: number): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = (i / n) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(u)), t = u - k;
    const a = p[Math.max(0, k - 1)]!, b = p[k]!, c = p[k + 1]!, d = p[Math.min(p.length - 1, k + 2)]!;
    return [0, 1, 2].map((j) => 0.5 * (2 * b[j]! + (c[j]! - a[j]!) * t + (2 * a[j]! - 5 * b[j]! + 4 * c[j]! - d[j]!) * t * t + (3 * b[j]! - a[j]! - 3 * c[j]! + d[j]!) * t * t * t)) as V3;
  });
}
const WIDE = [0.72, 1.0, 1.09, 1.04, 0.86, 0.44], NAPE = [0.8, 1.08, 0.95, 0.42]; // (ends rounded off, not pointed)
/** a soft lock of hair along `p`: rounded, full, drawing in at its end. `w` half its width, `th` how thick */
export function blade(p: V3[], w: number, th: number, k: RGB, heart: V3 = [0, 0.12, CZ], wide = WIDE): Low {
  const P = curve(p, wide.length - 1);
  return loft(P.map((c, i) => {
    const along = norm(sub(P[Math.min(P.length - 1, i + 1)]!, P[Math.max(0, i - 1)]!)), out = norm([c[0] - heart[0], (c[1] - heart[1]) * 0.6, c[2] - heart[2]]);
    const side = norm([along[1] * out[2] - along[2] * out[1], along[2] * out[0] - along[0] * out[2], along[0] * out[1] - along[1] * out[0]]);
    const W = w * wide[i]!, T = th * wide[i]!;
    return [[-W, 0], [-0.58 * W, 0.82 * T], [0.58 * W, 0.82 * T], [W, 0], [0, -0.5 * T]].map(([x, e]) => [c[0] + side[0] * x! + out[0] * e!, c[1] + side[1] * x! + out[1] * e!, c[2] + side[2] * x! + out[2] * e!] as V3);
  }), k);
}

/** one bang: from the crown at [angle, height] down to a tip; degrees from the front, + toward the right hand */
type Bang = [a0: number, y0: number, a1: number, y1: number, w: number];
const BANGS: Record<"parted" | "swept" | "full", Bang[]> = {
  // swept across from a parting on one side
  swept: [[28, 0.236, -54, 0.138, 0.028], [22, 0.24, -24, 0.154, 0.031], [30, 0.238, 6, 0.162, 0.027], [38, 0.234, 40, 0.154, 0.025], [44, 0.23, 62, 0.136, 0.022]],
  // parted in the middle, falling to either side
  parted: [[-3, 0.24, -26, 0.166, 0.027], [-10, 0.238, -54, 0.128, 0.029], [3, 0.24, 26, 0.166, 0.027], [10, 0.238, 54, 0.128, 0.029]],
  // a straight fringe
  full: [[-34, 0.232, -46, 0.146, 0.026], [-18, 0.238, -23, 0.157, 0.028], [0, 0.24, 1, 0.153, 0.029], [18, 0.238, 24, 0.157, 0.028], [34, 0.232, 46, 0.146, 0.026]],
};
/** the styles with no locks of their own: bald, buzzed, balding, afro, curls, locs, a mohawk */
const PLAIN = new Set([0, 3, 8, 10, 11, 20, 21]);
/** which fringe a style wears */
export const bangsOf = (st: number): keyof typeof BANGS => ([2, 9, 14, 18, 22, 7].includes(st) ? "swept" : [4, 17].includes(st) ? "full" : "parted");
/** the locks a style wears over its cap: the fringe, the locks by the ears, and points at the nape.
 * `press`: under a hat's band the hair lies flat; `bare`: the crown is uncovered, so the fringe shows */
export function toonLocks(H: HeadShape, L: Look, press: ((y: number) => number) | null, bare: boolean): Low {
  const m = new Low(), st = L.hair;
  if (PLAIN.has(st)) return m;
  const k = HAIR_COLOURS[L.hairColour]!.rgb, d = shade(k, 0.82);
  const at = (a: number, y: number, out: number): V3 => headAt(H, rad(a), y, Math.min(press?.(y) ?? 1, out));
  const long = [4, 5, 13, 16, 17].includes(st), tied = [6, 7, 12, 13, 15, 19].includes(st);
  if (bare && st !== 22) BANGS[bangsOf(st)].forEach(([a0, y0, a1, y1, w], i) => {
    const mid: V3 = at(lerp(a0, a1, 0.55), lerp(y0, y1, 0.42), 0.02 + (i & 1) * 0.004);
    m.add(blade([at(a0, y0, 0.005), mid, at(a1, y1, 0.012)], w, 0.012, i & 1 ? mix(k, d, 0.3) : k));
  });
  // a lock in front of each ear, longer on long hair and on hers
  const woman = L.sex === "f", foot = long ? (st === 4 ? 0.04 : 0.024) : tied ? (woman ? 0.045 : 0.08) : st === 1 || st === 2 || st === 9 ? 0.09 : 0.055;
  for (const s of [-1, 1]) {
    m.add(blade([at(s * 58, 0.196, 0.01), at(s * 68, 0.13, 0.018), at(s * 64, lerp(0.13, foot, 0.62), 0.017), at(s * (long ? 66 : 60), foot, long ? 0.02 : 0.01)], long ? 0.029 : 0.018, 0.013, k));
    if (long || st === 14 || st === 2) m.add(blade([at(s * 72, 0.19, 0.01), at(s * 88, 0.12, 0.024), at(s * 90, lerp(0.12, foot, 0.75), 0.028), at(s * 82, foot, 0.022)], 0.024, 0.014, mix(k, d, 0.45)));
  }
  // soft ends at the nape
  if (!long) for (const [i, a] of [116, 158, 202, 244].entries()) {
    const low = a === 116 || a === 244 ? 0.064 : 0.03 + 0.008 * (i & 1);
    m.add(blade([at(a - 6, 0.15, 0.006), at(a, lerp(0.15, low, 0.55), 0.018), at(a + 4, low, 0.018)], 0.036, 0.013, i & 1 ? mix(k, d, 0.45) : k, [0, 0.12, CZ], NAPE));
  }
  return m;
}
/** flat painted colour, only a shade deeper toward the nape */
export function shine(m: Low): Low {
  return m.wash((p) => lerp(0.88, 1.05, clamp((p[1] - 0.02) / 0.2, 0, 1)));
}
