/**
 * What the elves' grove is made of (grove.ts is its plan): living wood, bent, woven and pegged. Nothing hangs in the air: a
 * bower is a ring of young trees bent in to a hoop at the top, tied by three hoops on the way, with wattle between the feet
 * and leaf thatch laid on the hoops; the hedge is posts, woven rods and the thorn grown through them.
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { M, built, pick, type RGB } from "./kit";
import { beam, carving } from "./longhouse";
import { EVERGREEN } from "./trees";

type V3 = [number, number, number];
const BARK = hex("#7a6a50"), BARK_B = hex("#685a44"), PALE = hex("#c9b48a"), ROD = hex("#8d7a56"), ROD_B = hex("#7c6a49"), MOSS = [hex("#5f8a3c"), hex("#6f9a48"), hex("#527c35")], EARTH = hex("#5a4430");
const STONE = [hex("#8f9488"), hex("#7f857a"), hex("#9da295")], WATER = hex("#79b8bd"), SILVER = hex("#c9d6da"), LINEN = hex("#dfe6d8"), GREY_GREEN = hex("#7f9a86"), GOLD = hex("#d8b45a");
/** leaves laid like shingles: they stay green, and some turn gold */
const LEAF = [...EVERGREEN.holly, EVERGREEN.yew[3]!, EVERGREEN.yew[2]!, hex("#b3a04a")] as RGB[];
const lerp = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// ── the hedge ──
/** one length of the thorn hedge, 4 m along x, its outside to +z */
export function hedge(seed: number): Part[] {
  const t = new Tris(2, true), r = rng(seed), H = EVERGREEN.holly, X = [-1.75, -0.6, 0.6, 1.75];
  for (let k = 0; k < 8; k++) { const x = -1.75 + k * 0.5; t.box(x - 0.26, -0.4, -0.36 - r() * 0.08, x + 0.26, 2.7 + r() * 0.5, 0.36 + r() * 0.08, k % 2 ? H[0]! : EVERGREEN.yew[1]!); } // the thorn, grown solid
  for (const x of X) { const a: V3 = [x, -0.4, 0.42], b: V3 = [x + (r() - 0.5) * 0.3, 1.7, 0.5], c: V3 = [b[0] + (r() - 0.5) * 0.3, 3.4, 0.2]; for (const s of [1, -1]) { const m = (p: V3): V3 => [p[0], p[1], p[2] * s]; t.tube(m(a), m(b), 0.13, 0.1, 6, BARK); t.tube(m(b), m(c), 0.1, 0.05, 6, BARK_B); } }
  for (let j = 0; j < 4; j++) for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const y = 0.35 + j * 0.42, w = (q: number) => s * (0.46 + ((q + j) % 2 ? 0.1 : -0.02)); t.tube([X[i]! - 0.05, y, w(i)], [X[i + 1]! + 0.05, y + 0.05, w(i + 1)], 0.035, 0.035, 5, j % 2 ? ROD : ROD_B); }
  for (let k = 0; k < 20; k++) { const s = k % 2 ? 1 : -1, y = 1.5 + r() * 1.7, R = 0.42 + r() * 0.22; t.ellipsoid(-1.9 + ((k * 0.62) % 3.8) + r() * 0.2, y, s * (0.34 + r() * 0.2), R, R * 0.72, R * 0.8, r() * 3, 7, () => pick(r, H)); }
  for (let k = 0; k < 7; k++) { const s = k % 2 ? 1 : -1, x = -1.7 + k * 0.56; t.ellipsoid(x, 0.25, s * 0.5, 0.36, 0.34, 0.3, r() * 3, 7, () => pick(r, EVERGREEN.yew)); }
  for (let k = 0; k < 14; k++) { const s = k % 2 ? 1 : -1, x = -1.8 + r() * 3.6, y = 0.6 + r() * 1; t.tube([x, y, s * 0.38], [x + (r() - 0.5) * 0.2, y + 0.1, s * 0.78], 0.03, 0.003, 4, PALE); }
  return built(t);
}

/** how wide (from the middle) and how high the tunnel is inside: you go through it crouched, or not at all */
export const GAP = { half: 0.6, high: 1.4 };
/** the way through the hedge, 4 m wide along x: root arches carry the thorn over it */
export function thornTunnel(): Part[] {
  const t = new Tris(2, true), r = rng(921), H = EVERGREEN.holly, g = GAP.half + 0.02, y = GAP.high + 0.02;
  for (const s of [1, -1]) { t.box(s * g, -0.4, -1.3, s * 2.1, 2.9, 1.3, H[0]!); t.box(s * (g + 0.5), -0.4, -1.5, s * 2.1, 2.5, 1.5, EVERGREEN.yew[1]!); }
  t.box(-g, y + 0.1, -1.3, g, 2.8, 1.3, H[0]!);
  for (let k = 0; k < 6; k++) { // the root arches
    const z = -1.42 + k * 0.568, j = (k % 2) * 0.05, p: V3[] = [[-0.98 - j, -0.3, z], [-0.72, 0.6, z], [-0.68, y - 0.04, z], [-0.34, y + 0.1, z], [0.34, y + 0.1, z], [0.68, y - 0.04, z], [0.72, 0.6, z], [0.98 + j, -0.3, z]];
    for (let i = 0; i + 1 < p.length; i++) t.tube(p[i]!, p[i + 1]!, 0.08, 0.08, 6, k % 2 ? BARK : BARK_B);
  }
  for (const s of [1, -1]) for (let k = 0; k < 9; k++) { const x = -1.8 + k * 0.45, R = 0.4 + r() * 0.14, over = Math.abs(x) < 1.25; t.ellipsoid(x, over ? 2.15 + r() * 0.5 : 0.5 + r() * 2, s * (1.25 + r() * 0.15), R, R * 0.7, R * 0.7, r() * 3, 7, () => pick(r, H)); }
  for (const s of [1, -1]) for (let k = 0; k < 16; k++) { const R = 0.3 + r() * 0.12, e = k % 2 ? 1 : -1; t.ellipsoid(e * (1.32 + (k % 3) * 0.28), 0.2 + Math.floor(k / 2) * 0.33, s * (1.47 + r() * 0.08), R, R * 0.8, R * 0.7, r() * 3, 7, () => pick(r, H)); } // (over the shoulders of it, clear of the way through)
  for (let k = 0; k < 12; k++) t.ellipsoid(-1.7 + (k % 6) * 0.68, 2.85 + r() * 0.2, k < 6 ? -0.6 : 0.6, 0.55, 0.36, 0.6, r() * 3, 7, () => pick(r, H));
  for (const s of [1, -1]) for (const e of [1, -1]) t.tube([s * 1.5, -0.4, e * 1.6], [s * 1.2, 3.2, e * 1.2], 0.16, 0.07, 6, BARK);
  return built(t);
}
/** a spray of thorn that reaches over the tunnel's mouth from one side, `k` of the way (0..1): 6 floats a vertex, the mouth's middle at the origin */
export function thorns(k: number): number[] {
  const t = new Tris(), r = rng(931);
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1, y = 0.12 + i * 0.155, reach = (GAP.half + 0.62) * k, a: V3 = [s * 0.66, y, (r() - 0.5) * 0.14], b: V3 = [s * (0.66 - reach), y + (r() - 0.3) * 0.3 * k, (r() - 0.5) * 0.2];
    t.tube(a, b, 0.045, 0.014, 5, i % 3 ? BARK : BARK_B);
    for (let j = 1; j < 6; j++) { const p = lerp(a, b, j / 6); t.tube(p, [p[0] + (r() - 0.5) * 0.1, p[1] + (j % 2 ? 0.11 : -0.09), p[2] + 0.06], 0.014, 0.002, 4, PALE); if (j % 2) t.ellipsoid(p[0], p[1] + 0.03, p[2], 0.1, 0.05, 0.07, i + j, 6, () => pick(r, EVERGREEN.holly)); }
  }
  return t.a;
}

// ── a bower ──
/** how wide a bower is to the middle of its wall, and how high under its hoop; its way in is to +z */
export const BOWER = { r: 2.6, high: 3.5 };
const LINE: readonly (readonly [number, number])[] = [[2.6, -0.4], [2.62, 1.2], [2.42, 2.3], [1.5, 3.15], [0.36, 3.55]], BAYS = 10;
export function bower(seed: number): Part[] {
  const t = new Tris(2, true), r = rng(seed), door = (b: number) => b === 0 || b === BAYS - 1;
  // (the poles stand either side of +z: bays 0 and 9 are the way in, and the pole between them starts at the first hoop above it)
  const P = (b: number, i: number, out = 0): V3 => { const a = (b / BAYS) * Math.PI * 2, [R, y] = LINE[i]!; return [Math.sin(a) * (R + out), y, Math.cos(a) * (R + out)]; };
  for (let b = 0; b < BAYS; b++) for (let i = b ? 0 : 2; i + 1 < LINE.length; i++) t.tube(P(b, i), P(b, i + 1), 0.1 - i * 0.012, 0.088 - i * 0.012, 6, b % 2 ? BARK : BARK_B);
  for (let i = 1; i < LINE.length; i++) for (let b = 0; b < BAYS; b++) if (i > 1 || !door(b)) t.tube(P(b, i), P(b + 1, i), 0.05, 0.05, 5, PALE); // the hoops
  t.tube(P(1, 2, 0.03), P(BAYS - 1, 2, 0.03), 0.055, 0.055, 6, PALE); // (and a rod across the way in, that carries the short pole)
  for (let b = 0; b < BAYS; b++) {
    if (!door(b)) for (let j = 0; j < 7; j++) { // the wattle: rods woven before and behind the poles, thick enough to lean on
      const y = 0.06 + j * 0.17, k = (y + 0.4) / 1.6, q = (c: number, o: number) => { const a = lerp(P(c, 0, o), P(c, 1, o), k); return a; }, o = (b + j) % 2 ? 0.05 : -0.05;
      beam(t, q(b, o), q(b + 1, -o), 0.07, 0.155, j % 2 ? ROD : ROD_B);
    }
    for (let i = door(b) ? 2 : 1; i + 1 < LINE.length; i++) { // the leaf thatch, laid on the hoops from the eave up
      const rows = i === 1 ? 3 : i === 2 ? 3 : 3, A = P(b, i, 0.05), B = P(b + 1, i, 0.05), C = P(b, i + 1, 0.05), D = P(b + 1, i + 1, 0.05);
      for (let j = 0; j < rows; j++) {
        const lo = (j - 0.3) / rows, hi = Math.min(1.04, (j + 1.05) / rows), n = i === 3 ? 2 : 4;
        for (let q = 0; q < n; q++) {
          const u0 = q / n - 0.02, u1 = (q + 1) / n + 0.02, um = (u0 + u1) / 2, lift = 0.02 + (q % 2) * 0.02 + r() * 0.015;
          const S = (u: number, v: number, w: number): V3 => { const e = lerp(lerp(A, B, u), lerp(C, D, u), v), l = Math.hypot(e[0], e[2]) || 1; return [e[0] + (e[0] / l) * w, e[1] + w * 0.7, e[2] + (e[2] / l) * w]; };
          const c = pick(r, LEAF), foot = S(um, lo - 0.12, lift + 0.07), a = S(u0, lo + 0.06, lift + 0.05), d = S(u1, lo + 0.06, lift + 0.05), e = S(u0, hi, 0), f = S(u1, hi, 0);
          t.quad(a, d, f, e, c); t.tri(a, foot, d, c);
        }
        // (what the leaves are laid on: a mat of rushes from hoop to hoop, seen from inside)
        if (!j) { // (the shape of the bay itself, a little over its edges, so no snow comes through)
          const S = (u: number, v: number, dy: number): V3 => { const e = lerp(lerp(A, B, u), lerp(C, D, u), v); return [e[0], e[1] + dy, e[2]]; }, [p, q, m, n] = [[-0.03, -0.03], [1.03, -0.03], [1.03, 1.03], [-0.03, 1.03]].map(([u, v]) => [S(u!, v!, -0.06), S(u!, v!, -0.09)] as const) as [readonly [V3, V3], readonly [V3, V3], readonly [V3, V3], readonly [V3, V3]];
          t.quad(p[0], q[0], m[0], n[0], M.thatchC); t.quad(p[1], n[1], m[1], q[1], M.thatchC);
        }
      }
    }
  }
  t.cylinder("y", 0, 3.57, 0, 0.6, 0.1, 10, PALE, M.thatchC); // the crown, wide enough to keep the snow out
  t.cylinder("y", 0, 0.06, 0, 2.5, 0.12, 20, M.thatchB, M.thatchA); // rushes on the floor, thick enough to keep the ground and the snow out
  // a lamp of horn in a woven cage, hung from the crown: what burns in it is no candle (grove-life.ts)
  t.box(-0.01, 2.62, -0.01, 0.01, 3.55, 0.01, ROD); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, X = Math.cos(a), Z = Math.sin(a); t.tube([0, 2.64, 0], [X * 0.13, 2.45, Z * 0.13], 0.012, 0.012, 4, ROD); t.tube([X * 0.13, 2.45, Z * 0.13], [X * 0.05, 2.24, Z * 0.05], 0.012, 0.012, 4, ROD); } t.cylinder("y", 0, 2.23, 0, 0.07, 0.03, 8, ROD);
  return built(t, { lights: [{ p: [0, 2.42, 0], box: [-4.5, -0.6, -4.5, 4.5, 4, 5.5], k: 2.6, rgb: [0.75, 1, 0.8], fixed: true }] });
}

/** the bow maker's: a shaving bench with a stave in it, and a rack of pegs for the bows, against the back wall */
export const SHAVE = { x: 0, y: 0.66, z: -0.9 }, RACK = { x: 0, y: 1.3, z: -2.1 };
export function bowyerRoom(): Part[] {
  const t = new Tris(2, true), { x, z } = SHAVE;
  t.box(x - 0.75, 0.5, z - 0.17, x + 0.75, 0.57, z + 0.17, PALE); for (const [a, b] of [[-0.62, -0.13], [-0.62, 0.13], [0.62, -0.13], [0.62, 0.13]] as const) t.tube([x + a * 1.08, 0.02, z + b * 1.5], [x + a, 0.52, z + b], 0.035, 0.03, 6, BARK);
  t.box(x + 0.1, 0.57, z - 0.06, x + 0.5, 0.68, z + 0.06, ROD); beam(t, [x + 0.3, 0.68, z], [x + 0.3, 0.95, z], 0.05, 0.05, BARK); t.box(x + 0.2, 0.74, z - 0.1, x + 0.4, 0.82, z + 0.1, BARK_B); // the clamp
  beam(t, [x - 0.55, 0.6, z], [x + 0.6, 0.71, z], 0.045, 0.035, hex("#d9a765"));
  for (const s of [-1, 1]) { t.tube([s * 0.9, 0.02, -2.18], [s * 0.86, 1.95, -2.02], 0.045, 0.035, 6, BARK); } // the rack: two posts, two rails, pegs
  for (const y of [0.95, 1.65]) { t.box(-0.92, y, -2.13, 0.92, y + 0.07, -2.06, PALE); for (const q of [-0.6, -0.2, 0.2, 0.6]) t.tube([q, y + 0.03, -2.06], [q, y + 0.07, -1.93], 0.016, 0.014, 5, BARK); }
  t.cylinder("y", 1.35, 0.22, -1.35, 0.17, 0.42, 9, ROD, EARTH); for (let k = 0; k < 6; k++) { const a = k * 1.05; t.tube([1.35 + Math.cos(a) * 0.06, 0.4, -1.35 + Math.sin(a) * 0.06], [1.35 + Math.cos(a) * 0.14, 1.35, -1.35 + Math.sin(a) * 0.14], 0.014, 0.012, 5, k % 2 ? PALE : hex("#d9a765")); } // staves seasoning in a basket
  return built(t);
}

/** the weaver's: a tall loom leaning on the back wall, its cloth half woven, and a basket of wool */
export const LOOM = { x: -0.15, y: 1.25, z: -1.65 }, CLOAK_PEG = { x: 1.45, y: 1.55, z: -1.62 };
export function weaverRoom(): Part[] {
  const t = new Tris(2, true), z0 = -1.35, z1 = -1.95, X = LOOM.x;
  for (const s of [-1, 1]) t.tube([X + s * 0.75, 0.02, z0], [X + s * 0.75, 2.02, z1], 0.05, 0.045, 6, BARK);
  t.tube([X - 0.9, 1.92, -1.9], [X + 0.9, 1.92, -1.9], 0.045, 0.045, 7, PALE); t.tube([X - 0.8, 0.5, -1.49], [X + 0.8, 0.5, -1.49], 0.035, 0.035, 6, PALE);
  t.quad([X - 0.6, 1.9, -1.84], [X + 0.6, 1.9, -1.84], [X + 0.6, 1.1, -1.61], [X - 0.6, 1.1, -1.61], GREY_GREEN); for (let k = 0; k < 4; k++) t.quad([X - 0.6, 1.84 - k * 0.19, -1.815 + k * 0.055], [X + 0.6, 1.84 - k * 0.19, -1.815 + k * 0.055], [X + 0.6, 1.8 - k * 0.19, -1.803 + k * 0.055], [X - 0.6, 1.8 - k * 0.19, -1.803 + k * 0.055], k % 2 ? GOLD : SILVER);
  for (let k = 0; k < 13; k++) { const x = X - 0.58 + k * 0.0967; t.tube([x, 1.12, -1.62], [x, 0.3, -1.4], 0.006, 0.006, 3, LINEN); if (k % 3 === 0) t.cylinder("y", x, 0.26, -1.4, 0.05, 0.05, 7, STONE[0]!); } // the warp and its weights
  t.cylinder("y", 1.25, 0.19, -0.75, 0.28, 0.36, 10, ROD, ROD_B); for (const [a, b, c] of [[0, 0, LINEN], [0.13, 0.1, GREY_GREEN], [-0.12, 0.08, SILVER], [0.02, -0.13, LINEN]] as const) t.ellipsoid(1.25 + a, 0.42, -0.75 + b, 0.12, 0.11, 0.12, a * 9, 8, () => c);
  t.tube([1.45, 1.62, -1.98], [1.45, 1.66, -1.6], 0.022, 0.018, 5, BARK); // a peg in the wall's pole for a cloak
  return built(t);
}

/** two beds of moss on hazel frames, their heads to the back; and where they are */
export const MOSS_BEDS = [{ x: -0.95, z: -0.55 }, { x: 0.95, z: -0.55 }] as const;
export function mossBeds(): Part[] {
  const t = new Tris(2, true), r = rng(941);
  for (const { x, z } of MOSS_BEDS) {
    for (const s of [-1, 1]) { t.box(x + s * 0.42 - 0.04, 0.16, z - 0.98, x + s * 0.42 + 0.04, 0.3, z + 0.98, BARK); for (const e of [-0.9, 0.9]) t.cylinder("y", x + s * 0.42, 0.13, z + e, 0.05, 0.3, 6, BARK_B); }
    for (const e of [-0.94, 0.94]) t.box(x - 0.42, 0.16, z + e - 0.04, x + 0.42, 0.3, z + e + 0.04, BARK);
    t.box(x - 0.4, 0.18, z - 0.92, x + 0.4, 0.4, z + 0.92, MOSS[2]!);
    for (let k = 0; k < 10; k++) t.ellipsoid(x + (k % 2 ? 0.2 : -0.2), 0.39, z - 0.78 + Math.floor(k / 2) * 0.39, 0.23, 0.075, 0.22, r() * 3, 7, () => pick(r, MOSS));
    t.ellipsoid(x, 0.47, z - 0.7, 0.3, 0.08, 0.16, 0, 8, () => LINEN);
  }
  return built(t);
}

/** the spring: a round of old stones with clear water to the brim, welling up over a taller one */
export function spring(): Part[] {
  const t = new Tris(2, true), r = rng(951);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, C = Math.cos(a), S = Math.sin(a), y = 0.4 + r() * 0.08; t.obox([C * 1.75, y / 2 - 0.15, S * 1.75], [-S, 0, C], [0, 1, 0], [C, 0, S], [0.42, y / 2 + 0.15, 0.22], pick(r, STONE)); if (k % 3 === 0) t.ellipsoid(C * 1.75, y, S * 1.75, 0.3, 0.06, 0.2, -a, 7, () => pick(r, MOSS)); }
  t.cylinder("y", 0, 0.1, 0, 1.62, 0.4, 14, STONE[1]!, WATER);
  t.obox([0, 0.42, -0.95], [0.98, 0.1, 0.17], [-0.12, 0.99, 0], [-0.17, 0, 0.98], [0.36, 0.62, 0.24], STONE[2]!); t.obox([0, 0.62, -0.69], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.09, 0.36, 0.02], WATER); t.ellipsoid(0, 1.02, -0.95, 0.3, 0.07, 0.22, 0.2, 7, () => MOSS[1]!);
  carving(t, [0.26, 0.4, -0.7], [0.26, 0.9, -0.7], 0.12, [0, 0, 1], SILVER, GOLD);
  return built(t);
}

/** a harp on a stump, its strings to +z */
export const STRINGS = { y: 1.05 };
export function harpStump(): Part[] {
  const t = new Tris(2, true); t.cylinder("y", 0, 0.12, 0, 0.42, 0.7, 10, BARK, PALE); for (let k = 0; k < 5; k++) { const a = k * 1.257; t.tube([Math.cos(a) * 0.36, 0.2, Math.sin(a) * 0.36], [Math.cos(a) * 0.72, -0.1, Math.sin(a) * 0.72], 0.11, 0.04, 5, BARK_B); }
  const W = hex("#a8743e"); beam(t, [-0.24, 0.46, 0], [0.16, 1.32, 0], 0.16, 0.09, W); beam(t, [-0.27, 0.5, 0], [0.3, 0.5, 0], 0.13, 0.08, W); t.tube([0.29, 0.5, 0], [0.42, 1.0, 0], 0.035, 0.035, 6, W); t.tube([0.42, 1.0, 0], [0.36, 1.45, 0], 0.035, 0.04, 6, W); t.tube([0.14, 1.3, 0], [0.37, 1.44, 0], 0.04, 0.04, 6, W); t.ellipsoid(0.36, 1.5, 0, 0.06, 0.07, 0.05, 0, 7, () => GOLD);
  for (let k = 0; k < 8; k++) { const q = (k + 0.6) / 8.4, x = -0.2 + q * 0.34, y = 0.55 + q * 0.74, x1 = -0.12 + q * 0.42; t.tube([x, y, 0], [Math.min(0.4, x1 + 0.1), 0.53, 0], 0.004, 0.004, 3, SILVER); }
  return built(t);
}

/** the stone for gifts: knee high, hollowed on top, with a band of knots; three small stones wedge it upright */
export const HOLLOW = { y: 0.86 };
export function giftStone(): Part[] {
  const t = new Tris(2, true), r = rng(961); t.obox([0, 0.3, 0], [0.99, 0.05, 0], [-0.05, 0.99, 0], [0, 0, 1], [0.52, 0.52, 0.4], STONE[0]!); t.obox([0, 0.76, 0], [0.99, 0.04, 0.1], [-0.04, 1, 0], [-0.1, 0, 0.99], [0.58, 0.09, 0.46], STONE[2]!);
  t.cylinder("y", 0, 0.85, 0, 0.27, 0.03, 10, STONE[1]!, hex("#5f665c")); for (const [x, z] of [[-0.55, 0.3], [0.56, 0.22], [0.1, -0.46]] as const) t.ellipsoid(x, 0.02, z, 0.22, 0.17, 0.18, r() * 3, 7, () => pick(r, STONE));
  carving(t, [-0.42, 0.45, 0.4], [0.42, 0.45, 0.4], 0.2, [0, 0, 1], SILVER, GOLD); t.ellipsoid(-0.42, 0.86, -0.2, 0.2, 0.05, 0.16, 0, 7, () => MOSS[0]!);
  return built(t);
}

// ── the herbs ──
/** a bed of dark earth in a low woven border, 3 m along x */
export function herbBed(): Part[] {
  const t = new Tris(2, true); t.box(-1.45, -0.3, -0.5, 1.45, 0.14, 0.5, EARTH);
  for (const y of [0.02, 0.1, 0.18]) { for (const z of [-0.54, 0.54]) t.tube([-1.55, y, z], [1.55, y, z], 0.04, 0.04, 5, y === 0.1 ? ROD : ROD_B); for (const x of [-1.5, 1.5]) t.tube([x, y, -0.58], [x, y, 0.58], 0.04, 0.04, 5, y === 0.1 ? ROD_B : ROD); }
  for (const x of [-1.5, -0.5, 0.5, 1.5]) for (const z of [-0.55, 0.55]) t.cylinder("y", x, 0.08, z, 0.035, 0.46, 5, BARK);
  return built(t);
}
/** where the plants stand in a bed, and which: two of Baldr's brow and one of angelica in each */
export const ROWS = [[-1, "brow"], [0, "angelica"], [1, "brow"]] as const;
const WHITE = hex("#fbfaf2"), YOLK = hex("#f0c232"), STEM = hex("#6f9a4a"), STEM_P = hex("#8a5f7a"), FROTH = [hex("#dfe9b8"), hex("#eef2d2"), hex("#c9dc94")];
const once = new Map<string, number[]>(), kept = (k: string, make: (t: Tris) => void) => { let l = once.get(k); if (!l) { const t = new Tris(); make(t); once.set(k, (l = t.a)); } return l; };
/** Baldr's brow, whitest of all flowers: a cushion of fine leaves and a dozen daisies */
export const brow = () => kept("brow", (t) => {
  const r = rng(971);
  for (let k = 0; k < 18; k++) { const a = r() * 6.28, d = 0.1 + r() * 0.2, h = 0.1 + r() * 0.14; t.tri([Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a + 0.25) * d, h, Math.sin(a + 0.25) * d], [Math.cos(a - 0.12) * d * 1.1, h * 0.7, Math.sin(a - 0.12) * d * 1.1], k % 2 ? STEM : hex("#5d8a3e")); }
  for (let k = 0; k < 12; k++) {
    const a = k * 2.4, d = 0.06 + (k / 12) * 0.2, x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.44 - d * 0.55 + r() * 0.05, tilt = 0.35;
    t.tube([x * 0.3, 0, z * 0.3], [x, y, z], 0.006, 0.005, 4, STEM);
    for (let j = 0; j < 9; j++) { const b = (j / 9) * 6.283, e = b + 0.3, R = 0.062, p = (q: number, l: number): V3 => [x + Math.cos(q) * l, y + 0.006 + Math.cos(q - a) * l * -tilt, z + Math.sin(q) * l]; t.tri([x, y + 0.004, z], p(b - 0.3, R), p(e, R), WHITE); }
    t.ellipsoid(x, y + 0.01, z, 0.02, 0.013, 0.02, 0, 6, () => YOLK);
  }
});
/** angelica: chest high, hollow stems and round green-white heads */
export const angelica = () => kept("angelica", (t) => {
  const r = rng(981);
  for (const [x, z, h] of [[0, 0, 1.15], [0.16, 0.08, 0.85], [-0.12, 0.13, 0.7]] as const) {
    const top: V3 = [x * 1.7, h, z * 1.7]; t.tube([x * 0.5, 0, z * 0.5], top, 0.024, 0.014, 6, STEM_P);
    for (let k = 0; k < 7; k++) { const a = k * 0.9, l = k ? 0.12 : 0, p: V3 = [top[0] + Math.cos(a) * l, h + 0.1 - l * 0.35, top[2] + Math.sin(a) * l]; t.tube(top, p, 0.007, 0.005, 4, STEM); t.ellipsoid(p[0], p[1], p[2], 0.06, 0.04, 0.06, a, 6, () => pick(r, FROTH)); }
  }
  for (let k = 0; k < 7; k++) { const a = k * 0.9, h = 0.18 + (k % 3) * 0.16, X = Math.cos(a), Z = Math.sin(a); t.tube([0, h * 0.5, 0], [X * 0.22, h, Z * 0.22], 0.01, 0.007, 4, STEM_P); for (const q of [-0.5, 0, 0.5]) { const b = a + q, l = q ? 0.2 : 0.26; t.tri([X * 0.2, h, Z * 0.2], [X * 0.2 + Math.cos(b - 0.35) * l * 0.6, h + 0.03, Z * 0.2 + Math.sin(b - 0.35) * l * 0.6], [X * 0.2 + Math.cos(b) * l, h - 0.05, Z * 0.2 + Math.sin(b) * l], k % 2 ? STEM : hex("#5d8a3e")); t.tri([X * 0.2, h, Z * 0.2], [X * 0.2 + Math.cos(b) * l, h - 0.05, Z * 0.2 + Math.sin(b) * l], [X * 0.2 + Math.cos(b + 0.35) * l * 0.6, h + 0.03, Z * 0.2 + Math.sin(b + 0.35) * l * 0.6], STEM); } }
});
