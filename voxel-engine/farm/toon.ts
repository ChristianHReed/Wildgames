/**
 * The toon head (style.ts `useToon`): the face, the locks of hair and the head's lines that head.ts uses in place of
 * its own. Big almond eyes with a bright iris under a heavy upper lid, thin brows, a small mouth and nose, a soft
 * pointed chin, and hair that hangs in sharp locks with a band of shine round the crown.
 */
import { headAt, type HeadShape } from "./head";
import { Low, clamp, hx, lerp, loft, mix, norm, rad, round, shade, sub, type RGB, type V2, type V3 } from "./lowmesh";
import { EYES, HAIR_COLOURS, LIPS, SKINS, type Look } from "./looks";

const CZ = 0.005;
/** how the head's rows are drawn in and out, chin to crown: a narrow chin, a fuller skull */
export const TOON_WIDTH = [0.5, 0.6, 0.77, 0.9, 0.98, 1.01, 1.03, 1.04, 1.03, 1, 1];
/** how much further forward the lowest rows come (m) */
export const TOON_CHIN = [0.004, 0.005, 0.003];
/** where the eyes are: how far from the middle, how high, half width and height */
export function toonEyes(L: Look) {
  const woman = L.sex === "f", old = L.age === "old";
  return { x: 0.0405, y: 0.108, rx: woman ? 0.0228 : 0.0212, ry: (woman ? 0.0215 : 0.0168) * (old ? 0.74 : 1) };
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
  const ink: RGB = [0.09, 0.055, 0.07], lid: RGB = mix(shade(skin, 0.32), ink, 0.7), white: RGB = [0.98, 0.97, 0.95];
  const brow = shade(hair, L.hairColour === 6 || L.hairColour === 7 ? 0.82 : 0.66);
  for (const s of [-1, 1]) {
    const cx = s * E.x, at = (u: number, v: number): V2 => [cx + s * u * E.rx, E.y + v * E.ry]; // (u: outward, v: up)
    const eye = ([[-1, -0.2], [-0.72, 0.55], [-0.15, 0.95], [0.45, 1], [0.93, 0.66], [1.1, 0.18], [0.85, -0.56], [0.36, -0.92], [-0.3, -0.9], [-0.76, -0.62]] as V2[]).map(([u, v]) => at(u, v));
    if (L.blush) m.front(round(s * 0.063, 0.078, 0.015, 0.0075, 12), mix(skin, hx("#ee6f66"), 0.24));
    m.front(eye, white);
    // the iris: tall, dark at the top under the lid, lighter and lighter toward its foot
    const disc = (v: number, rx: number, ry: number, n = 14) => round(cx + s * 0.04 * E.rx, E.y + v * E.ry, rx * E.rx, ry * E.ry, n);
    const all = disc(-0.02, 0.64, 1.02, 16);
    const lay = (q: V2[], k: RGB) => { const c = clip(q, eye); if (c.length > 2) m.front(c, k); };
    lay(all, mix(iris, ink, 0.5));
    lay(clip(disc(-0.3, 0.56, 0.68), all), iris);
    lay(clip(disc(-0.55, 0.44, 0.38), all), mix(iris, white, 0.45));
    lay(disc(0.08, 0.24, 0.38, 10), ink);
    // two glints, on the same side of both eyes
    lay(round(cx - 0.25 * E.rx, E.y + 0.4 * E.ry, 0.21 * E.rx, 0.24 * E.ry, 9), [1, 1, 1]);
    lay(round(cx + 0.24 * E.rx, E.y - 0.46 * E.ry, 0.1 * E.rx, 0.12 * E.ry, 7), [1, 1, 1]);
    // the upper lid: heavy, thickest toward the outer corner; hers ends in a flick
    const top: V2[] = [[-1.06, -0.18], [-0.74, 0.6], [-0.15, 1.04], [0.47, 1.1], [0.98, 0.74], [1.2, 0.24]].map(([u, v]) => at(u!, v!));
    if (woman) top.push(at(1.46, 0.5));
    const thick = woman ? 0.0062 : 0.0046;
    m.line(top, (t) => 0.0016 + thick * Math.sin(Math.PI * Math.pow(clamp(t * 0.94, 0, 1), 1.35)), lid);
    m.line([at(-0.5, 1.5), at(0.2, 1.66), at(0.85, 1.42)], (t) => 0.0007 + 0.0012 * Math.sin(Math.PI * t), shade(skin, 0.8)); // the fold
    m.line([at(0.3, -1.02), at(0.66, -0.92), at(0.94, -0.64)], 0.0017, mix(skin, ink, 0.55)); // the lower lashes, at the outer end
    if (L.brows !== 4) {
      const heavy = [0.0026, 0.0036, 0.0052, 0.0068][L.brows] ?? 0.0036, by = E.y + E.ry + (woman ? 0.0155 : 0.0128);
      m.line([[cx - s * 0.017, by - (woman ? 0.001 : 0.0022)], [cx - s * 0.004, by + 0.0018], [cx + s * 0.011, by + 0.0042], [cx + s * 0.0235, by + 0.0012]],
        (t) => heavy * (1.05 - 0.75 * t), brow);
    }
    if (old) { m.line([[s * 0.066, E.y], [s * 0.076, E.y + 0.004]], 0.0016, shade(skin, 0.83)); m.line([at(-0.45, -1.55), at(0.35, -1.7), at(0.9, -1.35)], 0.0012, shade(skin, 0.86)); }
  }
  if (old) m.line([[-0.022, 0.172], [0, 0.174], [0.022, 0.172]], 0.0018, shade(skin, 0.87));
  // the mouth: small and simple
  const lip = LIPS[L.lips]!.rgb ?? mix(skin, hx("#8a332c"), 0.6), my = 0.05;
  m.line([[-0.0125, my + 0.0035], [-0.006, my + 0.0004], [0, my + 0.0008], [0.006, my + 0.0004], [0.0125, my + 0.0035]], (t) => 0.001 + (L.lips || woman ? 0.0036 : 0.0018) * Math.sin(Math.PI * t), lip);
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
const WIDE = [0.72, 1, 0.98, 0.8, 0.56, 0.3, 0.03];
/** a lock of hair along `p`: flat, ridged down its middle, running out to a point. `w` half its width, `th` how thick */
export function blade(p: V3[], w: number, th: number, k: RGB, heart: V3 = [0, 0.12, CZ]): Low {
  const P = curve(p, WIDE.length - 1);
  return loft(P.map((c, i) => {
    const along = norm(sub(P[Math.min(P.length - 1, i + 1)]!, P[Math.max(0, i - 1)]!)), out = norm([c[0] - heart[0], (c[1] - heart[1]) * 0.6, c[2] - heart[2]]);
    const side = norm([along[1] * out[2] - along[2] * out[1], along[2] * out[0] - along[0] * out[2], along[0] * out[1] - along[1] * out[0]]);
    const W = w * WIDE[i]!, T = th * WIDE[i]!;
    return [[-W, -0.1 * T], [0, T], [W, -0.1 * T], [0, -0.45 * T]].map(([x, e]) => [c[0] + side[0] * x! + out[0] * e!, c[1] + side[1] * x! + out[1] * e!, c[2] + side[2] * x! + out[2] * e!] as V3);
  }), k);
}

/** one bang: from the crown at [angle, height] down to a tip; degrees from the front, + toward the right hand */
type Bang = [a0: number, y0: number, a1: number, y1: number, w: number];
const BANGS: Record<"parted" | "swept" | "full", Bang[]> = {
  // swept across from a parting on one side: long locks over one brow, one between the eyes
  swept: [[28, 0.236, -58, 0.118, 0.024], [20, 0.24, -34, 0.138, 0.025], [30, 0.238, -10, 0.146, 0.022], [30, 0.236, 6, 0.112, 0.012], [36, 0.234, 30, 0.148, 0.02], [42, 0.232, 60, 0.132, 0.019]],
  // parted in the middle, framing the face
  parted: [[-4, 0.24, -30, 0.152, 0.022], [-8, 0.238, -52, 0.108, 0.023], [4, 0.24, 30, 0.152, 0.022], [8, 0.238, 52, 0.108, 0.023], [-2, 0.238, -12, 0.138, 0.013]],
  // a full fringe of points
  full: [[-30, 0.232, -48, 0.128, 0.02], [-18, 0.238, -26, 0.142, 0.022], [-4, 0.24, -7, 0.128, 0.022], [8, 0.24, 13, 0.146, 0.022], [22, 0.236, 33, 0.132, 0.021], [34, 0.23, 52, 0.12, 0.019]],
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
    const mid: V3 = at(lerp(a0, a1, 0.55), lerp(y0, y1, 0.42), 0.024 + (i & 1) * 0.004);
    m.add(blade([at(a0, y0, 0.006), mid, at(a1, y1, 0.014)], w, 0.011, i & 1 ? mix(k, d, 0.55) : k));
  });
  // a lock in front of each ear, longer on long hair and on hers
  const woman = L.sex === "f", foot = long ? -0.035 : tied ? (woman ? 0.035 : 0.075) : st === 1 || st === 2 || st === 9 ? 0.085 : 0.05;
  for (const s of [-1, 1]) {
    m.add(blade([at(s * 56, 0.196, 0.012), at(s * 64, 0.13, 0.022), at(s * 58, lerp(0.13, foot, 0.62), 0.02), at(s * (long ? 46 : 52), foot, long ? 0.022 : 0.012)], long ? 0.019 : 0.013, 0.01, k));
    if (long || st === 14 || st === 2) m.add(blade([at(s * 70, 0.19, 0.012), at(s * 84, 0.12, 0.028), at(s * 82, lerp(0.12, foot, 0.75), 0.032), at(s * 74, foot - 0.01, 0.03)], 0.017, 0.01, d));
  }
  // points at the nape, flicked out
  if (!long) for (const a of [108, 134, 158, 184, 208, 234, 256]) {
    const low = a === 108 || a === 256 ? 0.062 : 0.022 + 0.014 * ((a / 26) & 1);
    m.add(blade([at(a - 6, 0.15, 0.008), at(a, lerp(0.15, low, 0.55), 0.022), at(a + 5, low, 0.03)], 0.02, 0.011, ((a / 26) & 1) ? d : k));
  }
  // one stray lock that stands up from the crown
  if (bare && (st === 2 || st === 5)) m.add(blade([at(8, 0.236, 0.004), [0.004, 0.268, -0.008], [-0.022, 0.276, -0.04], [-0.034, 0.262, -0.062]], 0.007, 0.006, k));
  return m;
}
/** a band of shine round the crown, ragged like a brush stroke, and darker hair underneath */
export function shine(m: Low): Low {
  const edge = (p: V3) => Math.atan2(p[0], CZ - p[2]), lo = (p: V3) => 0.197 + 0.006 * Math.sin(edge(p) * 9) + 0.004 * Math.sin(edge(p) * 23);
  return m.wash((p) => {
    const t = clamp(1 - Math.abs(p[1] - lo(p) - 0.006) / 0.012, 0, 1);
    return lerp(0.8, 1.06, clamp((p[1] - 0.02) / 0.19, 0, 1)) + 0.34 * t * (p[2] < CZ + 0.05 ? 1 : 0.5);
  });
}
