/**
 * The faceted head (style.ts `TOON`): what head.ts uses in place of its own for The Realm. A low-poly figure in flat
 * planes: a cut jaw, a heavy brow over sunk eyes, a straight wedge of a nose, and hair in chunky pointed locks.
 */
import { headAt, type HeadShape } from "./head";
import { Low, along, clamp, hx, lerp, loft, mix, norm, rad, round, shade, sq, sub, cross, type RGB, type V2, type V3 } from "./lowmesh";
import { EYES, HAIR_COLOURS, LIPS, SKINS, type Look, beardDye } from "./looks";

const CZ = 0.005;
type Row = [y: number, w: number, f: number, b: number];

// ───────────────────────── the skull ─────────────────────────
/** its rows from the chin up: height, half width (his, hers), how far the face and the back of the skull stand out,
 * and how square it is there. The row of the eyes sits back under the brow's */
const FACET: [y: number, his: number, hers: number, f: number, b: number, q: number][] = [
  [0.004, 0.034, 0.022, 0.092, 0.03, 2.7], [0.024, 0.058, 0.044, 0.1, 0.05, 3], [0.05, 0.075, 0.065, 0.1, 0.07, 2.9],
  [0.079, 0.087, 0.082, 0.1, 0.088, 2.6], [0.1, 0.093, 0.092, 0.101, 0.099, 2.45], [0.114, 0.092, 0.09, 0.101, 0.103, 2.45],
  [0.132, 0.095, 0.094, 0.107, 0.108, 2.55], [0.17, 0.095, 0.094, 0.102, 0.109, 2.3], [0.206, 0.08, 0.079, 0.085, 0.09, 2.2],
  [0.232, 0.049, 0.049, 0.053, 0.058, 2.2], [0.243, 0, 0, 0, 0, 2.2],
];
/** the corners round the head (degrees from the front) */
const ROUND = [0, 23, 47, 74, 103, 140, 180, 220, 257, 286, 313, 337];
/** the skull for one face shape: `wide(y)` is how much wider than plain it is there, `chin` how much further the
 * chin comes, `drop` how much lower it sits */
export function facetShape(L: Look, wide: (y: number) => number, chin: number, drop: number): HeadShape {
  const f = L.sex === "f";
  return {
    drop, cut: 0, square: FACET.map((r) => (f ? lerp(2.2, r[5], 0.5) : r[5])),
    rows: FACET.map(([y, his, hers, front, back]): Row => {
      const low = clamp((0.066 - y) / 0.06, 0, 1);
      return [y - drop * low, (f ? hers : his) * (1 + (wide(y) - 1) * 0.6), front + chin * low - (f ? 0.004 * low : 0), back * (f ? 0.98 : 1)];
    }),
  };
}
/** how far forward the face's own facets are at (x, y): the flat planes, not the round they stand for */
export function facetZ(H: HeadShape, x: number, y: number): number {
  const R = H.rows;
  let i = 0; while (i + 2 < R.length && y > R[i + 1]![0]) i++;
  const t = clamp((y - R[i]![0]) / (R[i + 1]![0] - R[i]![0]), 0, 1);
  const front = ROUND.filter((a) => a <= 103 || a >= 257).map((a) => (a > 180 ? a - 360 : a)).sort((a, b) => a - b);
  const at = front.map((a) => { const p = headAt(H, rad(a), R[i]![0]), q = headAt(H, rad(a), R[i + 1]![0]); return [lerp(p[0], q[0], t), lerp(p[2], q[2], t)] as V2; });
  return along(at, x);
}

/** where the eyes are: how far from the middle, how high, half width, and how far the lids open above and below */
export function toonEyes(L: Look) {
  const woman = L.sex === "f", old = L.age === "old";
  return { x: 0.0355, y: 0.1135, rx: woman ? 0.0158 : 0.0145, up: (woman ? 0.0074 : 0.0058) * (old ? 0.8 : 1), lo: woman ? 0.0054 : 0.0045, tilt: woman ? 0.0016 : 0.0006 };
}

/** what of one convex outline lies inside another (both wound the same way once turned) */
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

const INK: RGB = [0.13, 0.07, 0.06];

// ───────────────────────── the face ─────────────────────────
/** eyes and mouth, laid on the head `m` */
function features(L: Look, m: Low) {
  const skin = SKINS[L.skin]!.rgb, iris = EYES[L.eyes]!.rgb, woman = L.sex === "f", old = L.age === "old", E = toonEyes(L);
  const lid: RGB = mix(shade(skin, 0.3), INK, 0.8);
  for (const s of [-1, 1]) {
    const cx = s * E.x, P = (u: number, v: number): V2 => [cx + s * u * E.rx, E.y + E.tilt * u + (v > 0 ? v * E.up : v * E.lo)];
    const eye = [P(-1, -0.1), P(-0.5, 0.9), P(0.4, 1), P(1.05, 0.35), P(0.5, -0.9), P(-0.45, -0.95)];
    m.front(eye, [0.92, 0.89, 0.85]);
    const lay = (q: V2[], k: RGB) => { const c = clip(q, eye); if (c.length > 2) m.front(c, k); };
    const r = E.rx * 0.46, ix = cx - s * 0.04 * E.rx;
    lay(round(ix, E.y, r, r * 1.08, 6), mix(iris, INK, 0.45));
    lay(round(ix, E.y + r * 0.1, r * 0.46, r * 0.5, 6), INK);
    lay(round(ix - r * 0.34, E.y + r * 0.36, r * 0.2, r * 0.2, 4), [1, 1, 0.97]);
    // a strong upper lid, running out past the corner
    m.line([P(-1.08, -0.05), P(-0.5, 1.02), P(0.42, 1.12), P(1.12, 0.45), P(1.34, woman ? 0.66 : 0.36)], (t) => (woman ? 0.0031 : 0.0024) * (t < 0.8 ? 1 : 0.55), lid);
    if (old) {
      m.line([[cx + s * 0.02, E.y - 0.001], [cx + s * 0.03, E.y + 0.004]], 0.0013, shade(skin, 0.8));
      m.line([[cx - s * 0.008, E.y - 0.013], [cx + s * 0.013, E.y - 0.012]], 0.0013, shade(skin, 0.82));
      m.line([[s * 0.017, 0.072], [s * 0.027, 0.059], [s * 0.029, 0.048]], 0.0015, shade(skin, 0.8));
    }
  }
  if (old) m.line([[-0.026, 0.168], [0, 0.171], [0.026, 0.168]], 0.0016, shade(skin, 0.84));
  // the mouth: a straight parting, a full lower lip under it (hers both lips, in colour)
  const red = LIPS[L.lips]!.rgb, rose = red ?? mix(skin, hx("#9c3c34"), woman ? 0.6 : 0.34), my = 0.0505, w = woman ? 0.0158 : 0.018;
  if (woman) m.front([[-w * 0.9, my + 0.0012], [w * 0.9, my + 0.0012], [w * 0.36, my + 0.0064], [0, my + 0.0048], [-w * 0.36, my + 0.0064]], shade(rose, 0.88));
  m.front([[-w * 0.72, my - 0.0006], [w * 0.72, my - 0.0006], [w * 0.4, my - (woman ? 0.0068 : 0.0054)], [-w * 0.4, my - (woman ? 0.0068 : 0.0054)]], mix(rose, skin, woman ? 0.08 : 0.32));
  m.line([[-w, my - 0.0006], [-w * 0.4, my + 0.0008], [0, my], [w * 0.4, my + 0.0008], [w, my - 0.0006]], 0.0022, mix(rose, INK, 0.6));
}
/** a wedge of brow over each eye, proud of the face and set at a frown (his heavier) */
function brows(L: Look, H: HeadShape): Low {
  const m = new Low(), hair = HAIR_COLOURS[L.hairColour]!.rgb, woman = L.sex === "f", E = toonEyes(L);
  if (L.brows === 4) return m;
  const k = shade(hair, L.hairColour === 6 || L.hairColour === 7 ? 0.82 : 0.6), th = ([0.0034, 0.0046, 0.0064, 0.0082][L.brows] ?? 0.0046) * (woman ? 0.72 : 1.1);
  const by = E.y + E.up + (woman ? 0.0122 : 0.0098);
  for (const s of [-1, 1]) {
    const path: [number, number, number][] = [[0.011, by - (woman ? 0.001 : 0.0042), 0.9], [0.031, by + (woman ? 0.0042 : 0.0026), 1], [0.059, by - 0.0012, 0.35]];
    m.add(loft(path.map(([x, y, q]) => { const z = facetZ(H, s * x, y), t = th * q; return [[s * x, y - t, z - 0.0035], [s * x, y + t * 0.6, z - 0.0062], [s * x, y + t, z + 0.002], [s * x, y - t * 0.8, z + 0.002]] as V3[]; }), k));
  }
  return m;
}
/** a straight nose in four planes: the bridge's two sides and the two under its tip */
function nose(L: Look, H: HeadShape): Low {
  const skin = SKINS[L.skin]!.rgb, woman = L.sex === "f", old = L.age === "old";
  const size = [0.82, 1, 1.22, 1.12, 0.94][L.nose] ?? 1, k = size * (woman ? 0.78 : old ? 1.08 : 1);
  const tipY = L.nose === 3 ? 0.078 : L.nose === 4 ? 0.087 : 0.082;
  const B: V3 = [0, 0.128, facetZ(H, 0, 0.128) - 0.001], T: V3 = [0, tipY, facetZ(H, 0, tipY) - 0.023 * k], U: V3 = [0, tipY - 0.0115, facetZ(H, 0, tipY - 0.0115) - 0.002];
  const w = 0.0145 * k, l: V3 = [-w, tipY - 0.004, facetZ(H, -w, tipY - 0.004) - 0.001], r: V3 = [w, tipY - 0.004, facetZ(H, w, tipY - 0.004) - 0.001];
  const m = new Low();
  m.tri(B, l, T, skin); m.tri(B, T, r, skin); m.tri(l, U, T, shade(skin, 0.92)); m.tri(T, U, r, shade(skin, 0.92)); m.tri(B, r, l, skin); m.tri(l, r, U, skin);
  return m.solid();
}
/** flat ears, a hollow in each */
function ears(L: Look, H: HeadShape): Low {
  const skin = SKINS[L.skin]!.rgb, m = new Low();
  for (const s of [-1, 1]) {
    const x = Math.abs(headAt(H, rad(s * 90), 0.108)[0]);
    const O: [number, number][] = [[0.078, 0.008], [0.092, -0.004], [0.128, -0.003], [0.137, 0.016], [0.112, 0.033], [0.084, 0.022]];
    const ring = (out: number, q: number) => O.map(([y, z]) => [s * (x + out + Math.max(0, z) * 0.22), 0.108 + (y - 0.108) * q, 0.012 + (z - 0.012) * q] as V3);
    m.add(loft([ring(-0.012, 1), ring(0.008, 1), ring(0.01, 0.62), ring(0.002, 0.45)], (row) => (row === 2 ? shade(skin, 0.8) : skin)));
  }
  return m;
}
/** the whole head but its hair */
export function facetFace(L: Look, H: HeadShape): Low {
  const skin = SKINS[L.skin]!.rgb;
  const m = loft([...H.rows.slice(0, -1).map(([y]) => ROUND.map((a) => headAt(H, rad(a), y))), ROUND.map(() => [0, H.rows[H.rows.length - 1]![0], CZ] as V3)], skin);
  features(L, m);
  // stubble: a shadow over the jaw and upper lip
  if (L.beard === 1) {
    const stub = mix(skin, HAIR_COLOURS[beardDye(L)]!.rgb, 0.3);
    m.colour((c) => (c[2] < 0.01 && c[1] < 0.045 && (Math.abs(c[0]) > 0.022 || c[1] < 0.034) ? stub : null));
    m.front([[-0.026, 0.0565], [0.026, 0.0565], [0.02, 0.068], [-0.02, 0.068]], stub);
  }
  // (only a little warmth at the cheeks: the planes do the shaping)
  const blush = L.blush ? 0.16 : 0.07;
  m.wash((p) => { const c = p[2] < 0.01 ? blush * Math.exp(-sq((Math.abs(p[0]) - 0.058) / 0.022) - sq((p[1] - 0.08) / 0.018)) : 0; return [1, 1 - c, 1 - c * 1.1]; });
  return m.add(brows(L, H), nose(L, H), ears(L, H));
}

// ───────────────────────── hair in locks ─────────────────────────
/** a lock of hair along `p`, `w` half its width at each point (times `wide`), `th` how thick: two planes on top and
 * one beneath, drawn out to a point */
export function chunk(p: V3[], w: number, th: number, k: RGB, wide: number[], heart: V3 = [0, 0.12, CZ]): Low {
  return loft(p.map((c, i) => {
    const run = norm(sub(p[Math.min(p.length - 1, i + 1)]!, p[Math.max(0, i - 1)]!)), out = norm([c[0] - heart[0], (c[1] - heart[1]) * 0.6, c[2] - heart[2]]);
    const side = norm(cross(run, out)), W = w * wide[i]!, T = th * Math.max(0.15, wide[i]!);
    return [[-W, 0], [-W * 0.18, T], [W, 0], [0, -T * 0.45]].map(([x, e]) => [c[0] + side[0] * x! + out[0] * e!, c[1] + side[1] * x! + out[1] * e!, c[2] + side[2] * x! + out[2] * e!] as V3);
  }), k);
}

/** one bang: from [angle, height] by way of the second to a tip at the third; degrees from the front, + toward the
 * right hand; `w` half its width */
type Bang = [a0: number, y0: number, a1: number, y1: number, a2: number, y2: number, w: number];
const both = (b: Bang[]): Bang[] => b.flatMap((q): Bang[] => [q, [-q[0], q[1], -q[2], q[3], -q[4], q[5], q[6]]]);
const BANGS: Record<"parted" | "swept" | "full", Bang[]> = {
  // swept across from a parting on one side
  swept: [[34, 0.24, -8, 0.224, -48, 0.168, 0.044], [30, 0.242, -30, 0.212, -68, 0.126, 0.032], [36, 0.24, 50, 0.218, 62, 0.158, 0.03]],
  // parted in the middle, swept back to either side
  parted: both([[2, 0.241, 24, 0.222, 52, 0.168, 0.042], [10, 0.243, 46, 0.208, 70, 0.122, 0.03]]),
  // a full fringe
  full: [[-30, 0.234, -38, 0.204, -46, 0.146, 0.034], [-6, 0.243, -12, 0.213, -16, 0.156, 0.038], [18, 0.242, 20, 0.212, 20, 0.158, 0.036], [36, 0.232, 46, 0.2, 52, 0.146, 0.03]],
};
/** the styles with no locks of their own: bald, buzzed, balding, afro, curls, locs, a mohawk */
const PLAIN = new Set([0, 3, 8, 10, 11, 20, 21]);
/** which fringe a style wears */
export const bangsOf = (st: number): keyof typeof BANGS => ([2, 5, 9, 14, 16, 18].includes(st) ? "swept" : [4, 17].includes(st) ? "full" : "parted");
/** where the loose locks down the back end, for the styles that hang */
const ENDS: Partial<Record<number, number>> = { 4: 0.02, 5: -0.13, 16: -0.12, 18: -0.05, 17: 0.02 };
/** the locks a style wears over its cap: the fringe, the locks by the ears, points at the nape, and long hair's locks
 * down the back. `press`: under a hat's band the hair lies flat; `bare`: the crown is uncovered, so the fringe shows;
 * `drape`: where long hair hangs clear of the shoulders (head.ts), if this style's does */
export function toonLocks(H: HeadShape, L: Look, press: ((y: number) => number) | null, bare: boolean, drape: ((a: number, y: number, i: number) => V3) | null): Low {
  const m = new Low(), st = L.hair;
  if (PLAIN.has(st)) return m;
  const k = HAIR_COLOURS[L.hairColour]!.rgb, d = shade(k, 0.82), l = shade(k, 1.12);
  const at = (a: number, y: number, out: number): V3 => headAt(H, rad(a), y, Math.min(press?.(y) ?? 1, out));
  /** a point on hair that hangs (below the ears), `out` proud of it; on the head above that */
  const fall = (a: number, y: number, out: number): V3 => {
    if (!drape || y > 0.115) return at(a, y, out + 0.01);
    const p = drape(rad(a), y, 0), n = Math.hypot(p[0], p[2] - CZ) || 1;
    return [p[0] * (1 + out / n), p[1], CZ + (p[2] - CZ) * (1 + out / n)];
  };
  const long = [4, 5, 13, 16, 17].includes(st), tied = [6, 7, 12, 13, 15, 19].includes(st), woman = L.sex === "f", slim = bare ? 1 : 0.4;
  if (bare && st !== 22) BANGS[bangsOf(st)].forEach(([a0, y0, a1, y1, a2, y2, w], i) => {
    m.add(chunk([at(a0, y0, 0.008), at(a1, y1, 0.024), at(a2, y2, 0.014)], w, 0.015, i % 3 === 0 ? l : i % 3 === 1 ? k : d, [0.7, 1, 0.06]));
  });
  const foot = long ? (st === 4 ? 0.03 : -0.03) : tied ? (woman ? 0.072 : 0.1) : st === 2 ? 0.1 : 0.084;
  if (st !== 1 && st !== 9 && st !== 22) for (const s of [-1, 1]) { // (cropped and slicked hair have no locks by the ears)
    if (drape) m.add(chunk([at(s * 42, 0.228, 0.01), at(s * 68, 0.17, 0.022), fall(s * 70, 0.095, 0.008), fall(s * 58, foot, 0.012)], 0.026, 0.014 * slim, s > 0 ? k : d, [0.6, 1, 0.82, 0.05]));
    else m.add(chunk([at(s * 48, 0.22, 0.008), at(s * 68, 0.168, 0.013), at(s * 72, lerp(0.168, foot, 0.55), 0.01), at(s * 64, foot, 0.008)], 0.026, 0.012 * slim, s > 0 ? k : d, [0.7, 1, 0.8, 0.08]));
  }
  const end = ENDS[st];
  if (drape && end !== undefined) for (const [i, a] of [108, 144, 180, 216, 252].entries()) { // long hair's locks down the back
    const low = end + [0.028, -0.006, -0.03, 0.008, 0.02][i]!, sway = (st === 16 ? 10 : 4) * (i & 1 ? 1 : -1);
    m.add(chunk([at(a, 0.222, 0.006), fall(a + sway, 0.15, 0.016), fall(a - sway, lerp(0.12, low, 0.5), 0.012), fall(a + sway * 0.5, low, 0.008)], 0.05, 0.016, i & 1 ? d : k, [0.55, 1, 0.82, 0.05]));
  }
  // points at the nape
  if (!long && !drape) for (const [i, a] of [116, 148, 180, 212, 244].entries()) {
    const low = a === 116 || a === 244 ? 0.064 : 0.028 + 0.014 * (i & 1);
    m.add(chunk([at(a - 6, 0.16, 0.008), at(a, lerp(0.16, low, 0.55), 0.022), at(a + 6, low, 0.022)], 0.038, 0.012, i & 1 ? d : k, [0.8, 1, 0.05]));
  }
  return m;
}
