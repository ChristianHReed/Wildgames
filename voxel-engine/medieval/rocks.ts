/**
 * The realm's rocks: boulders and tors of granite on the heights, columns of basalt along the black shores, slabs and stacks
 * of pale limestone in the south, and cobbles in the river beds. Where each stands is `rockIn` and `stoneIn` in land.ts; every
 * one of them can be worked (diggings.ts).
 *
 * How they are shaped follows SeedRock (github.com/reed-soul/SeedRock, MIT; none of its code is here): a ball pushed about by
 * noise and then cut flat along a few joints, basalt as a close pack of six-sided columns of uneven height, limestone in
 * beds. A rock is 60 to 400 triangles close to, and a plain lump further off.
 */
import { Tris, hex, noise, part, rng, type Part } from "../farm/farm-scene";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];
type Look = { tones: readonly RGB[]; /** what grows on top, and how level a face must be for it (over 1: nowhere) */ top: RGB; level: number };
const GRANITE: Look = { tones: [hex("#8f8a82"), hex("#7f7a73"), hex("#9d988e"), hex("#86807a")], top: hex("#6f8a46"), level: 0.8 };
const FELL: Look = { tones: [hex("#8a8780"), hex("#77756f"), hex("#98948a"), hex("#a3a08f")], top: hex("#a5a56c"), level: 0.88 };
const BASALT: Look = { tones: [hex("#4c4e53"), hex("#404247"), hex("#595b60"), hex("#474a4c")], top: hex("#66703f"), level: 0.95 };
const LIME: Look = { tones: [hex("#ddd5c1"), hex("#cdc3ab"), hex("#e8e1d0"), hex("#c4b99f")], top: hex("#8a9a52"), level: 0.9 };
const COBBLE: Look = { tones: [hex("#8d8a84"), hex("#a19c91"), hex("#77787a"), hex("#96897a"), hex("#6d6a66")], top: hex("#8d8a84"), level: 2 };

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
/** the faces of a ball: an icosahedron, each face cut in four `n` times */
const balls: V3[][][] = [];
function ball(n: number): V3[][] {
  if (balls[n]) return balls[n]!;
  if (n) return (balls[n] = ball(n - 1).flatMap(([a, b, c]) => { const ab = unit(add(a!, b!)), bc = unit(add(b!, c!)), ca = unit(add(c!, a!)); return [[a!, ab, ca], [ab, b!, bc], [ca, bc, c!], [ab, bc, ca]]; }));
  const t = (1 + Math.sqrt(5)) / 2, v = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(unit);
  return (balls[0] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => v[i]!)));
}
/** a boulder at `p`, `r` its half sizes: `cuts` flat faces along its joints, `rough` how uneven it is between them */
function boulder(t: Tris, r: ReturnType<typeof rng>, p: V3, s: V3, look: Look, detail: number, cuts: number, rough: number) {
  const seed = Math.floor(r() * 900), yaw = r() * 6.3, planes: [V3, number][] = [];
  for (let k = 0; k < cuts; k++) { const a = yaw + (k % 4) * 1.57 + (r() - 0.5) * 0.5, y = k % 5 === 4 ? 1.6 : (r() - 0.35) * 0.7; planes.push([unit([Math.cos(a), y, Math.sin(a)]), 0.62 + r() * 0.24]); }
  const at = (v: V3): V3 => {
    let q: V3 = add([0, 0, 0], v, 1 + (noise(v[0] * 1.7 + v[1] * 2.3 + 9, v[2] * 1.7 - v[1] * 1.1 + 9, seed) - 0.5) * rough);
    for (const [n, d] of planes) { const o = dot(q, n) - d; if (o > 0) q = add(q, n, -o); }
    return [p[0] + q[0] * s[0], p[1] + q[1] * s[1], p[2] + q[2] * s[2]];
  };
  for (const f of ball(detail)) {
    const [a, b, c] = f.map(at) as [V3, V3, V3]; if (Math.max(a[1], b[1], c[1]) < -0.35) continue; // (well under the ground)
    face(t, a, b, c, look, seed);
  }
}
/** one facet, in the stone's own tones, with moss or turf where it lies level */
function face(t: Tris, a: V3, b: V3, c: V3, look: Look, seed: number) {
  const u = add(b, a, -1), v = add(c, a, -1), n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); if (l < 1e-6) return;
  const m: V3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  if (n[1] / l > look.level && m[1] > 0.45) t.tri(a, b, c, look.top);
  else t.tri(a, b, c, look.tones[Math.floor(noise(m[0] * 1.3 + n[0] / l * 2 + 7, m[1] * 1.6 + n[2] / l * 2 + 7, seed) * look.tones.length * 0.999)]!);
}
/** a six-sided column, its broken top a little aslant */
function column(t: Tris, x: number, z: number, y0: number, y1: number, r: number, look: Look, k: number, lean: number) {
  const at = (i: number, y: number): V3 => { const a = (i / 6) * Math.PI * 2 + 0.2; return [x + Math.cos(a) * r + (y - y0) * lean, y + (y === y1 ? Math.cos(a + k) * r * 0.25 : 0), z + Math.sin(a) * r]; }, top: V3 = [x + (y1 - y0) * lean, y1, z];
  for (let i = 0; i < 6; i++) { const c = look.tones[(k + i * 5) % look.tones.length]!; t.tri(at(i, y0), at(i, y1), at(i + 1, y1), c); t.tri(at(i, y0), at(i + 1, y1), at(i + 1, y0), c); t.tri(top, at(i + 1, y1), at(i, y1), look.tones[2]!); }
}
/** beds of stone one on another, each worn back a little differently, up to `tall` */
function stack(t: Tris, r: ReturnType<typeof rng>, p: V3, wide: number, tall: number, look: Look, sides: number, taper: number) {
  const seed = Math.floor(r() * 900), rings: V3[][] = []; let y = p[1];
  const ring = (y: number, w: number, k: number) => rings.push(Array.from({ length: sides }, (_, i) => { const a = (i / sides) * Math.PI * 2, q = w * (0.78 + 0.44 * noise(Math.cos(a) * 1.4 + 5, Math.sin(a) * 1.4 + 5 + k * 0.12, seed)); return [p[0] + Math.cos(a) * q, y, p[2] + Math.sin(a) * q * 0.82] as V3; }));
  for (let k = 0; y < p[1] + tall; k++) { const h = 0.45 + r() * 0.7, w = wide * (1 - taper * ((y - p[1]) / tall)) * (k % 2 ? 0.86 : 1 + r() * 0.08); ring(y, w, k); y += h; ring(y, w * 0.97, k); }
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < sides; i++) { const a = rings[j]![i]!, b = rings[j]![(i + 1) % sides]!, c = rings[j + 1]![(i + 1) % sides]!, d = rings[j + 1]![i]!; face(t, a, d, c, { ...look, level: 2 }, seed); face(t, a, c, b, { ...look, level: 2 }, seed); }
  const last = rings[rings.length - 1]!, m: V3 = [p[0], y + 0.12, p[2]]; for (let i = 0; i < sides; i++) t.tri(m, last[(i + 1) % sides]!, last[i]!, look.top);
}
const made = (t: Tris, coarse: Tris): Part[] => [{ ...part(t, false), coarse: coarse.a }];
/** a rock of boulders: each `[x, y, z, half sizes…]`, the biggest first */
function heap(seed: number, look: Look, l: readonly (readonly [number, number, number, number, number, number])[], cuts = 6, rough = 0.35, detail = 2): Part[] {
  const t = new Tris(), c = new Tris(); l.forEach((b, i) => { const p: V3 = [b[0], b[1], b[2]], s: V3 = [b[3], b[4], b[5]]; boulder(t, rng(seed + i), p, s, look, i ? 1 : detail, cuts, rough); boulder(c, rng(seed + i), p, s, look, 0, cuts, rough); });
  return made(t, c);
}
function columns(seed: number, n: number, tall: number, r0 = 0.42): Part[] {
  const t = new Tris(), c = new Tris(), r = rng(seed); let k = 0;
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = (i + (j & 1) * 0.5) * r0 * 1.74, z = j * r0 * 1.5, d = Math.hypot(x, z) / (n * r0 * 1.7); if (d > 1.02) continue;
    const h = Math.max(0.25, tall * (1 - d * d * 0.75) * (0.6 + 0.5 * r())); column(t, x, z, -0.5, h, r0, BASALT, k, 0.05); if (!(k % 2)) column(c, x, z, -0.5, h, r0 * 1.45, BASALT, k, 0.05); k++;
  }
  return made(t, c);
}
function stacks(seed: number, look: Look, wide: number, tall: number, sides: number, taper: number, foot = true): Part[] {
  const t = new Tris(), c = new Tris(); stack(t, rng(seed), [0, -1, 0], wide, tall + 1, look, sides, taper); stack(c, rng(seed), [0, -1, 0], wide, tall + 1, look, 5, taper);
  if (foot) for (let k = 0; k < 4; k++) { const r = rng(seed + 9 + k), a = k * 1.7 + r(), d = wide * (1.05 + r() * 0.35), s = 0.4 + r() * 0.5; boulder(t, r, [Math.cos(a) * d, 0, Math.sin(a) * d], [s, s * 0.7, s * 0.9], look, 1, 5, 0.3); }
  return made(t, c);
}
function cobbles(seed: number): Part[] {
  const t = new Tris(), c = new Tris(), r = rng(seed);
  for (let k = 0; k < 9; k++) { const a = r() * 6.3, d = Math.sqrt(r()) * 1.25, s = 0.14 + r() * r() * 0.34, p: V3 = [Math.cos(a) * d, s * 0.2, Math.sin(a) * d], h: V3 = [s * 1.15, s * 0.68, s]; const look = { ...COBBLE, tones: [COBBLE.tones[k % 5]!] }; boulder(t, rng(seed + k), p, h, look, 1, 0, 0.2); if (k < 5) boulder(c, rng(seed + k), p, h, look, 0, 0, 0.2); }
  return made(t, c);
}

/** what each rock is: its model, how far from its middle you stand to work it (m), and whether it has the big rocks' plenty */
export const ROCKS = {
  /** the ones in the hills, with flint or iron on their faces */
  tor: { parts: () => heap(97, GRANITE, [[0, 0.55, 0, 1.35, 1.35, 1.15], [1.25, 0.25, 0.5, 0.85, 0.75, 0.8], [-0.9, 0.2, 0.95, 0.75, 0.6, 0.7], [-0.7, 0.15, -1, 0.6, 0.5, 0.65]]), reach: 3.1 },
  boulder: { parts: () => heap(31, GRANITE, [[0, 0.35, 0, 1.05, 0.85, 0.9], [0.95, 0.1, 0.55, 0.45, 0.38, 0.4]]), reach: 2.5 },
  flat: { parts: () => heap(53, GRANITE, [[0, 0.12, 0, 1.5, 0.5, 1.05], [-1.2, 0.05, 0.75, 0.55, 0.32, 0.5]], 7, 0.3), reach: 2.7 },
  scree: { parts: () => heap(71, FELL, [[0, 0.25, 0, 0.8, 0.6, 0.65], [1.05, 0.1, 0.3, 0.5, 0.42, 0.45], [-0.8, 0.1, 0.7, 0.45, 0.35, 0.5], [0.2, 0.05, -0.95, 0.5, 0.36, 0.4], [-1.1, 0.02, -0.5, 0.32, 0.28, 0.3], [0.9, 0.02, 1.1, 0.3, 0.24, 0.28]], 6, 0.3, 1), reach: 2.8 },
  crag: { parts: () => stacks(83, FELL, 1.7, 3.6, 9, 0.35), reach: 3.6 },
  basalt: { parts: () => columns(11, 3, 2.3), reach: 3 },
  causeway: { parts: () => columns(23, 3, 0.75, 0.5), reach: 3 },
  basaltStack: { parts: () => columns(37, 4, 7.5, 0.62), reach: 4.4 },
  lime: { parts: () => heap(43, LIME, [[0, 0.3, 0, 1.3, 0.75, 1], [1.15, 0.12, -0.5, 0.6, 0.45, 0.6], [-1, 0.08, 0.7, 0.5, 0.36, 0.55]], 8, 0.25), reach: 2.8 },
  limeStack: { parts: () => stacks(59, LIME, 2.6, 8, 11, 0.42), reach: 4.6 },
  stack: { parts: () => stacks(67, GRANITE, 2.4, 6.5, 10, 0.5), reach: 4.4 },
  cobbles: { parts: () => cobbles(5), reach: 2.2 },
} satisfies Record<string, { parts: () => Part[]; reach: number }>;
export type RockKind = keyof typeof ROCKS;

/** where the pieces sit on a rock's face: points of its own mesh, well out and at hand height, all round it */
const spots = new Map<RockKind, [number, number, number][]>();
export function spotsOf(kind: RockKind) {
  const had = spots.get(kind); if (had) return had;
  const t = ROCKS[kind].parts()[0]!.tris, best = new Map<number, [number, number, number, number]>(); let top = 0; for (let i = 1; i < t.length; i += 6) top = Math.max(top, t[i]!);
  const lo = Math.min(0.75, top * 0.35), hi = Math.min(1.35, top * 0.9);
  for (let i = 0; i < t.length; i += 18) {
    const x = (t[i]! + t[i + 6]! + t[i + 12]!) / 3, y = (t[i + 1]! + t[i + 7]! + t[i + 13]!) / 3, z = (t[i + 2]! + t[i + 8]! + t[i + 14]!) / 3; if (y < lo || y > hi) continue;
    const a = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8) % 8, d = Math.hypot(x, z), o = best.get(a); if (!o || d > o[3]) best.set(a, [x, y, z, d]);
  }
  const out = [0, 4, 2, 6, 1, 5, 3, 7].flatMap((a) => { const b = best.get(a); return b ? [[b[0], b[1], b[2]] as [number, number, number]] : []; });
  spots.set(kind, out); return out;
}
