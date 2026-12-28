/**
 * The painted-film head (style.ts `TOON`): what head.ts uses in place of its own. After Studio Ghibli's European-set
 * films with a little more realism, and the soft painted colour of an open-air adventure: a smooth head with a soft
 * jaw, almond eyes under a drawn lid, a small true nose, shaped lips, warmth in the cheeks, and hair in full flowing
 * locks that end in soft points and catch the light over the crown.
 */
import { headAt, type HeadShape } from "./head";
import { Low, clamp, hx, lerp, loft, mix, norm, rad, round, shade, sq, sub, type RGB, type V2, type V3 } from "./lowmesh";
import { EYES, HAIR_COLOURS, LIPS, SKINS, type Look, beardDye } from "./looks";

const CZ = 0.005;
/** how the head's eleven rows are drawn in and out, chin to crown: a soft, narrow chin under full cheekbones */
export const TOON_WIDTH = [0.6, 0.7, 0.85, 0.955, 1.01, 1.025, 1.025, 1.02, 1.01, 1, 1];
/** the lower face drawn in a little more for her */
export const TOON_HERS = [0.9, 0.91, 0.94, 0.965, 0.99];
/** how much further forward the lowest rows come (m) */
export const TOON_CHIN = [0.004, 0.0035, 0.001];
/** the heights of the smooth head's rows (m, before a long face's drop); `CHEEK` is where a cut jaw's rows end */
const HEIGHTS = [0.006, 0.011, 0.018, 0.027, 0.038, 0.051, 0.066, 0.08, 0.094, 0.108, 0.122, 0.136, 0.15, 0.165, 0.18, 0.194, 0.207, 0.218, 0.229, 0.237, 0.243];
export const CHEEK_ROW = 8;

type Row = [y: number, w: number, f: number, b: number];
/** a smooth way through four values */
const spline = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
/** the head's few rows made many, so its outline and its shading run smoothly; `base`: the rows' heights as built */
export function smoothRows(rows: Row[], square: number[], base: number[]): { rows: Row[]; square: number[] } {
  const out: Row[] = [], sq2: number[] = [];
  for (const y of HEIGHTS) {
    let i = 0; while (i + 2 < base.length && y >= base[i + 1]!) i++;
    const t = clamp((y - base[i]!) / (base[i + 1]! - base[i]!), 0, 1);
    const a = rows[Math.max(0, i - 1)]!, b = rows[i]!, c = rows[i + 1]!, d = rows[Math.min(rows.length - 1, i + 2)]!;
    out.push([lerp(b[0], c[0], t), ...[1, 2, 3].map((k) => Math.max(0, spline(a[k]!, b[k]!, c[k]!, d[k]!, t)))] as Row);
    sq2.push(lerp(square[i]!, square[i + 1]!, t));
  }
  return { rows: out, square: sq2 };
}

/** where the eyes are: how far from the middle, how high, half width, and how far the lids open above and below */
export function toonEyes(L: Look) {
  const woman = L.sex === "f", old = L.age === "old";
  return { x: 0.0385, y: 0.11, rx: woman ? 0.0201 : 0.0187, up: (woman ? 0.0138 : 0.0115) * (old ? 0.74 : 1), lo: (woman ? 0.0099 : 0.0088) * (old ? 0.8 : 1), tilt: woman ? 0.0017 : 0.0005 };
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

const INK: RGB = [0.17, 0.09, 0.08];
const rosy = (L: Look) => (L.skin === 5 || L.skin === 8 || L.skin === 9 ? hx("#a8423c") : hx("#e06a62"));

/** eyes, brows and mouth, laid on the head `m` */
export function toonFeatures(L: Look, H: HeadShape, m: Low) {
  const skin = SKINS[L.skin]!.rgb, hair = HAIR_COLOURS[L.hairColour]!.rgb, iris = EYES[L.eyes]!.rgb;
  const woman = L.sex === "f", old = L.age === "old", E = toonEyes(L);
  const lid: RGB = mix(shade(skin, 0.32), INK, 0.78), white: RGB = [0.95, 0.93, 0.9];
  const brow = shade(hair, L.hairColour === 6 || L.hairColour === 7 ? 0.8 : 0.66);
  for (const s of [-1, 1]) {
    const cx = s * E.x;
    // the eye's own space: u outward from its middle (-1 the inner corner, 1 the outer)
    const upper = (u: number, more = 0): V2 => [cx + s * u * E.rx, E.y + E.tilt * u + E.up * Math.pow(Math.max(0, 1 - u * u), 0.55) + more];
    const lower = (u: number): V2 => [cx + s * u * E.rx, E.y + E.tilt * u - E.lo * Math.pow(Math.max(0, 1 - u * u), 0.72)];
    const US = [-1, -0.9, -0.68, -0.37, 0, 0.37, 0.68, 0.9, 1];
    const eye = [...US.map((u) => upper(u)), ...US.slice(1, -1).reverse().map(lower)];
    m.front(eye, white);
    const lay = (q: V2[], k: RGB) => { const c = clip(q, eye); if (c.length > 2) m.front(c, k); };
    // the upper lid throws a little shade on the white
    lay([[cx - E.rx * 1.2, E.y + E.up * 0.42], [cx + E.rx * 1.2, E.y + E.up * 0.42], [cx + E.rx * 1.2, E.y + E.up * 2], [cx - E.rx * 1.2, E.y + E.up * 2]], [0.77, 0.73, 0.76]);
    // the iris, its top and foot under the lids: a deep rim, the colour, a light rising from below, the pupil, the glint
    const r = Math.min(E.rx * 0.57, (E.up + E.lo) * 0.55), ix = cx + s * 0.02 * E.rx, iy = E.y + E.up * 0.06;
    lay(round(ix, iy, r, r * 1.04, 14), mix(iris, INK, 0.6));
    lay(round(ix, iy - r * 0.06, r * 0.82, r * 0.84, 12), mix(iris, INK, 0.16));
    lay(round(ix, iy - r * 0.46, r * 0.56, r * 0.34, 10), mix(iris, [1, 0.96, 0.82], 0.34));
    lay(round(ix, iy + r * 0.04, r * 0.4, r * 0.43, 9), [0.07, 0.04, 0.05]);
    lay(round(ix - r * 0.36, iy + r * 0.34, r * 0.25, r * 0.25, 7), [1, 1, 0.98]); // one glint, the same side on both
    // the upper lid, heavier toward the outer corner; hers runs out into lashes
    const top = [-1.04, -0.74, -0.38, 0, 0.38, 0.72, 1.02].map((u) => upper(u, 0.0004));
    if (woman) top.push([cx + s * E.rx * 1.3, E.y + E.tilt + 0.0042]);
    m.line(top, (t) => 0.0009 + (woman ? 0.0031 : 0.0017) * Math.sin(Math.PI * clamp(t * 0.82 + 0.08, 0, 1)), lid);
    m.line([-0.6, -0.15, 0.35, 0.8].map((u) => upper(u, 0.0046)), 0.0007, mix(skin, shade(skin, 0.6), 0.62)); // the fold above it
    m.line([0.15, 0.55, 0.92].map(lower), 0.0007, mix(skin, INK, 0.3)); // a little of the lower lid
    if (L.brows !== 4) {
      const heavy = [0.0021, 0.0031, 0.0047, 0.0062][L.brows] ?? 0.0031, by = E.y + E.up + (woman ? 0.0118 : 0.0098);
      const p: V2[] = [[cx - s * 0.017, by - (woman ? 0.0012 : 0.0018)], [cx - s * 0.007, by + 0.0012], [cx + s * 0.004, by + (woman ? 0.0029 : 0.002)], [cx + s * 0.014, by + (woman ? 0.0024 : 0.0016)], [cx + s * 0.0225, by - 0.002]];
      m.line(p, (t) => heavy * (t < 0.3 ? 0.85 + t * 0.5 : 1.2 - t * 0.85), brow);
    }
    if (old) {
      m.line([[cx + s * 0.022, E.y - 0.001], [cx + s * 0.031, E.y + 0.0035]], 0.001, shade(skin, 0.83));
      m.line([[cx + s * 0.022, E.y - 0.005], [cx + s * 0.031, E.y - 0.007]], 0.001, shade(skin, 0.83));
      m.line([[cx - s * 0.011, E.y - 0.017], [cx + s * 0.002, E.y - 0.02], [cx + s * 0.015, E.y - 0.016]], 0.001, shade(skin, 0.86));
      m.line([[s * 0.0165, 0.07], [s * 0.025, 0.06], [s * 0.028, 0.049]], 0.0011, shade(skin, 0.83));
    }
  }
  if (old) for (const y of [0.165, 0.176]) m.line([[-0.026, y - 0.001], [0, y + 0.0015], [0.026, y - 0.001]], 0.001, shade(skin, 0.87));
  // the mouth: two shaped lips and the line between them, its corners lifting
  const red = LIPS[L.lips]!.rgb, rose = red ?? mix(skin, hx("#a8433c"), woman ? 0.52 : 0.3);
  const my = 0.0495, w = woman ? 0.0162 : 0.0178, full = red || woman ? 1 : 0.72;
  for (const s of [-1, 1]) m.front([[0, my + 0.0007], [s * w * 0.55, my + 0.0005], [s * w * 0.9, my + 0.0024], [s * w * 0.34, my + 0.0007 + 0.0048 * full], [0, my + 0.0007 + 0.0036 * full]], shade(rose, 0.86));
  m.front([[-w * 0.74, my + 0.0006], [w * 0.74, my + 0.0006], [w * 0.46, my - 0.0046 * full], [0, my - 0.0062 * full], [-w * 0.46, my - 0.0046 * full]], mix(rose, skin, 0.12));
  if (woman) m.front(round(-w * 0.2, my - 0.0027, 0.0035, 0.0012, 7), mix(rose, [1, 0.95, 0.92], 0.34));
  // (the parting of the lips lifts at its corners: a small smile)
  m.line([[-w * 1.06, my + 0.0058], [-w * 0.66, my + 0.0016], [0, my + 0.0005], [w * 0.66, my + 0.0016], [w * 1.06, my + 0.0058]], (t) => 0.0006 + 0.0009 * Math.sin(Math.PI * t), mix(rose, INK, 0.55));
}

/** the painter's washes over a finished head: warm cheeks, shade in the eye sockets, under the nose's side and the chin */
export function toonShade(L: Look, m: Low) {
  const E = toonEyes(L), blush = (L.blush ? 1 : 0.5) * (L.age === "old" ? 0.8 : 1), r = rosy(L), skin = SKINS[L.skin]!.rgb;
  const tint = [0, 1, 2].map((i) => clamp(r[i]! / Math.max(0.05, skin[i]!), 0.5, 1.15));
  const shadow = L.beard === 1 ? mix(skin, HAIR_COLOURS[beardDye(L)]!.rgb, 0.24).map((c, i) => clamp(c / Math.max(0.05, skin[i]!), 0.4, 1.1)) : null;
  return m.wash((p) => {
    const x = Math.abs(p[0]), y = p[1], front = p[2] < 0.01 ? 1 : 0;
    const cheek = front * blush * 0.62 * Math.exp(-sq((x - 0.057) / 0.019) - sq((y - 0.077) / 0.014));
    const socket = front * 0.13 * Math.exp(-sq((x - E.x * 0.7) / 0.022) - sq((y - E.y - 0.017) / 0.01));
    const jaw = 1 - 0.14 * clamp((0.036 - y) / 0.03, 0, 1);
    const brow = 1 + 0.035 * front * Math.exp(-sq(x / 0.04) - sq((y - 0.17) / 0.03));
    const at = (i: number, less: number, j: number) => lerp(1, tint[i]!, cheek) * (1 - socket * less) * j * brow;
    // stubble: a soft shadow over the jaw and upper lip, not the lips themselves
    const beard = shadow ? front * Math.max(clamp((0.042 + 0.5 * x - y) / 0.016 + 0.5, 0, 1) * (x < 0.022 && y > 0.041 && y < 0.057 ? 0 : 1), Math.exp(-sq(x / 0.02) - sq((y - 0.062) / 0.006))) : 0;
    const s = (i: number) => (shadow ? lerp(1, shadow[i]!, beard) : 1);
    return [at(0, 0.8, lerp(jaw, 1, 0.3)) * s(0), at(1, 1, jaw) * s(1), at(2, 0.9, jaw) * s(2)];
  });
}

/** the nose: a soft bridge running down to a rounded tip and two small wings, warm at the tip and shaded beneath.
 * `S`: its measures (head.ts); `z`: a point `o` metres proud of the face */
export function toonNose(L: Look, S: { top: number; bw: number; tip: number; out: number; w: number; base: number }, z: (x: number, y: number, o: number) => V3): Low {
  const skin = SKINS[L.skin]!.rgb, old = L.age === "old", woman = L.sex === "f";
  const k = old ? 1.08 : woman ? 0.78 : 0.92, top = S.top + 0.001, tip = S.tip - 0.009, base = S.base - 0.009, out = S.out * k, bw = S.bw * 0.72 * k, w = S.w * 0.8 * k;
  const r = (y: number, half: number, o: number): V3[] => [z(-half * 1.25, y, -0.004), z(-half, y, o * 0.28), z(-half * 0.62, y, o * 0.76), z(-half * 0.24, y, o), z(half * 0.24, y, o), z(half * 0.62, y, o * 0.76), z(half, y, o * 0.28), z(half * 1.25, y, -0.004)];
  const rows = [r(top, bw, 0.0008), r(lerp(top, tip, 0.34), bw * 0.9, out * 0.3), r(lerp(top, tip, 0.7), lerp(bw, w, 0.4), out * 0.68), r(tip + 0.0035, w * 0.78, out * 0.96), r(tip, w * 0.9, out), r(lerp(tip, base, 0.55), w, out * 0.72), r(base, w * 0.62, out * 0.16)];
  return loft(rows, skin).wash((p) => {
    const tipward = Math.exp(-sq((p[1] - tip - 0.001) / 0.006)), under = clamp((tip - 0.001 - p[1]) / Math.max(0.003, tip - base), 0, 1), side = clamp(Math.abs(p[0]) / Math.max(0.004, w), 0, 1);
    const f = (1 - 0.17 * under) * (1 - 0.07 * side);
    return [f * (1 + 0.015 * tipward), f * (1 - 0.06 * tipward), f * (1 - 0.07 * tipward)];
  });
}

// ───────────────────────── hair in locks ─────────────────────────
/** a smooth way through `p`, in `n` steps */
function curve(p: V3[], n: number): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = (i / n) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(u)), t = u - k;
    const a = p[Math.max(0, k - 1)]!, b = p[k]!, c = p[k + 1]!, d = p[Math.min(p.length - 1, k + 2)]!;
    return [0, 1, 2].map((j) => spline(a[j]!, b[j]!, c[j]!, d[j]!, t)) as V3;
  });
}
/** a lock's width along its length: full through the middle, drawn out to a soft point */
const LOCK = [0.55, 0.82, 0.99, 1.06, 1.03, 0.92, 0.72, 0.45, 0.08], NAPE = [0.8, 1.05, 0.9, 0.5, 0.1];
/** a lock of hair along `p`: rounded outside, flat against what it lies on. `w` half its width, `th` how thick */
export function blade(p: V3[], w: number, th: number, k: RGB, heart: V3 = [0, 0.12, CZ], wide = LOCK): Low {
  const P = curve(p, wide.length - 1);
  return loft(P.map((c, i) => {
    const along = norm(sub(P[Math.min(P.length - 1, i + 1)]!, P[Math.max(0, i - 1)]!)), out = norm([c[0] - heart[0], (c[1] - heart[1]) * 0.6, c[2] - heart[2]]);
    const side = norm([along[1] * out[2] - along[2] * out[1], along[2] * out[0] - along[0] * out[2], along[0] * out[1] - along[1] * out[0]]);
    const W = w * wide[i]!, T = th * Math.sqrt(wide[i]!);
    return [[-W, -0.1 * T], [-0.62 * W, 0.66 * T], [0, T], [0.62 * W, 0.66 * T], [W, -0.1 * T], [0, -0.4 * T]].map(([x, e]) => [c[0] + side[0] * x! + out[0] * e!, c[1] + side[1] * x! + out[1] * e!, c[2] + side[2] * x! + out[2] * e!] as V3);
  }), k);
}

/** one bang: from [angle, height] by way of the second to a tip at the third; degrees from the front, + toward the
 * right hand; `w` half its width */
type Bang = [a0: number, y0: number, a1: number, y1: number, a2: number, y2: number, w: number];
const both = (b: Bang[]): Bang[] => b.flatMap((q): Bang[] => [q, [-q[0], q[1], -q[2], q[3], -q[4], q[5], q[6]]]);
const BANGS: Record<"parted" | "swept" | "full", Bang[]> = {
  // swept across from a parting on one side
  swept: [[30, 0.241, -2, 0.217, -44, 0.154, 0.037], [24, 0.244, -32, 0.211, -64, 0.118, 0.031], [34, 0.241, 10, 0.21, -18, 0.163, 0.029], [30, 0.243, 46, 0.214, 57, 0.15, 0.031], [40, 0.232, 60, 0.19, 71, 0.112, 0.022]],
  // parted in the middle, falling away to either side
  parted: both([[1, 0.243, 14, 0.217, 39, 0.158, 0.036], [8, 0.243, 40, 0.209, 65, 0.114, 0.029], [2, 0.242, 7, 0.214, 15, 0.172, 0.018]]),
  // a full soft fringe
  full: [[-30, 0.232, -44, 0.202, -52, 0.142, 0.029], [-14, 0.241, -24, 0.209, -29, 0.156, 0.031], [-2, 0.243, -6, 0.212, -3, 0.154, 0.032], [12, 0.242, 18, 0.21, 24, 0.157, 0.031], [28, 0.233, 42, 0.203, 51, 0.142, 0.029]],
};
/** the styles with no locks of their own: bald, buzzed, balding, afro, curls, locs, a mohawk */
const PLAIN = new Set([0, 3, 8, 10, 11, 20, 21]);
/** which fringe a style wears */
export const bangsOf = (st: number): keyof typeof BANGS => ([2, 5, 9, 14, 16, 18, 22, 7].includes(st) ? "swept" : [4, 17].includes(st) ? "full" : "parted");
/** where the loose locks down the back end, for the styles that hang */
const ENDS: Partial<Record<number, number>> = { 5: -0.128, 16: -0.118, 18: -0.048, 17: 0.02 };
/** the locks a style wears over its cap: the fringe, the locks by the ears, soft points at the nape, and long hair's
 * locks down the back. `press`: under a hat's band the hair lies flat; `bare`: the crown is uncovered, so the fringe
 * shows; `drape`: where long hair hangs clear of the shoulders (head.ts), if this style's does */
export function toonLocks(H: HeadShape, L: Look, press: ((y: number) => number) | null, bare: boolean, drape: ((a: number, y: number, i: number) => V3) | null): Low {
  const m = new Low(), st = L.hair;
  if (PLAIN.has(st)) return m;
  const k = HAIR_COLOURS[L.hairColour]!.rgb, d = shade(k, 0.84);
  const at = (a: number, y: number, out: number): V3 => headAt(H, rad(a), y, Math.min(press?.(y) ?? 1, out));
  /** a point on hair that hangs (below the ears), `out` proud of it; on the head above that */
  const fall = (a: number, y: number, out: number): V3 => {
    if (!drape || y > 0.115) return at(a, y, out + 0.008);
    const p = drape(rad(a), y, 0), l = Math.hypot(p[0], p[2] - CZ) || 1;
    return [p[0] * (1 + out / l), p[1], CZ + (p[2] - CZ) * (1 + out / l)];
  };
  const long = [4, 5, 13, 16, 17].includes(st), tied = [6, 7, 12, 13, 15, 19].includes(st);
  if (bare && st !== 22) BANGS[bangsOf(st)].forEach(([a0, y0, a1, y1, a2, y2, w], i) => {
    const lift = (i % 3) * 0.0016; // (lying close on the cap, so the crown stays round)
    m.add(blade([at(a0, y0, 0.006), at((a0 + a1) / 2, lerp(y0, y1, 0.45), 0.012 + lift), at(a1, y1, 0.0125 + lift), at(a2, y2, 0.008 + lift)], w, 0.01, i & 1 ? mix(k, d, 0.3) : k));
  });
  // a lock before each ear: long hair's lies along the edge of the curtain, shorter hair's flows out over the cheek
  const woman = L.sex === "f", foot = long ? (st === 4 ? 0.03 : -0.02) : tied ? (woman ? 0.042 : 0.08) : st === 2 ? 0.1 : 0.048;
  const slim = bare ? 1 : 0.45; // (under a covering hat the locks lie flat)
  if (st !== 1 && st !== 9 && st !== 22) for (const s of [-1, 1]) { // (cropped and slicked hair have no locks by the ears)
    if (drape) { m.add(blade([at(s * 38, 0.228, 0.006), at(s * 58, 0.18, 0.0115), fall(s * 62, 0.112, 0.001), fall(s * 61, lerp(0.112, foot, 0.55), 0.001), fall(s * 53, foot, 0.004)], 0.022, 0.009 * slim, k)); continue; }
    m.add(blade([at(s * 44, 0.222, 0.006), at(s * 64, 0.168, 0.012), at(s * 70, lerp(0.168, foot, 0.5), 0.01), at(s * 63, lerp(0.168, foot, 0.82), 0.01), at(s * 56, foot, 0.008)], 0.019, 0.009 * slim, k));
    if (st === 14 || st === 2) m.add(blade([at(s * 58, 0.226, 0.006), at(s * 84, 0.175, 0.02), at(s * 90, lerp(0.175, foot, 0.55), 0.016), at(s * 82, lerp(0.175, foot, 0.85), 0.012), at(s * 68, foot - 0.006, 0.01)], 0.034 * slim, 0.014 * slim, mix(k, d, 0.4)));
  }
  const end = ENDS[st];
  if (drape && end !== undefined) for (const [i, a] of [112, 146, 180, 214, 248].entries()) { // long hair's locks down the back
    const low = end + [0.012, -0.004, -0.012, -0.004, 0.012][i]!, sway = st === 16 ? (i & 1 ? 9 : -9) : i & 1 ? 4 : -4;
    m.add(blade([at(a, 0.215, 0.004), fall(a + sway, 0.14, 0.003), fall(a - sway, lerp(0.115, low, 0.3), 0.002), fall(a + sway, lerp(0.115, low, 0.68), 0.002), fall(a - sway * 0.5, low, 0.002)], 0.03, 0.012, i & 1 ? mix(k, d, 0.5) : mix(k, d, 0.15)));
  }
  // soft ends at the nape
  if (!long && !drape) for (const [i, a] of [112, 146, 180, 214, 248].entries()) {
    const low = a === 112 || a === 248 ? 0.062 : 0.03 + 0.008 * (i & 1);
    m.add(blade([at(a - 8, 0.158, 0.006), at(a, lerp(0.158, low, 0.55), 0.02), at(a + 5, low, 0.02)], 0.032, 0.012, i & 1 ? mix(k, d, 0.5) : k, [0, 0.12, CZ], NAPE));
  }
  return m;
}
/** the painted light in the hair: deeper toward the nape, and a soft broken sheen round the crown */
export function shine(m: Low): Low {
  return m.wash((p) => {
    const a = Math.atan2(p[0], CZ - p[2]), ring = 0.212 + 0.006 * Math.sin(a * 7) + 0.004 * Math.sin(a * 17);
    const sheen = 0.2 * Math.exp(-sq((p[1] - ring) / 0.013)) * (0.65 + 0.35 * Math.sin(a * 11 + 1));
    return lerp(0.8, 1.04, clamp((p[1] - 0.02) / 0.19, 0, 1)) + sheen;
  });
}
