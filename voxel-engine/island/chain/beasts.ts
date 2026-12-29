/**
 * The farm animals: sheep, lambs, goats and hens, how they look and how they move (ashore: folk.ts; aboard a boat
 * and in your arms: game/livestock.ts).
 *
 * MODELS. They are stylized, toy-like: a big head with big dark eyes, a round body, short sturdy legs. Each kind is a handful of low-poly parts (farm/lowmesh.ts) hung on a small skeleton: a body, a neck, a head
 * with its eyes and ears, a tail (a hen: wings), and legs in two pieces. A sheep also has a shorn body for after its
 * fleece is taken. Every kind comes in a few coats, chosen by the animal's number so it keeps it for life, and in a
 * plainer version (about a third of the triangles) for when it is far off.
 *
 * MOVEMENT. `moveBeast` is told only where the animal is now; from that it works out how fast it goes and turns, and
 * steps to match. A foot on the ground stays exactly where it was put until it is its turn to lift, then swings to
 * where the body will be (so feet never slide, also in a turn, at a start or a stop). At a walk the feet fall one
 * after the other (left hind, left fore, right hind, right fore); faster, in diagonal pairs, a trot. A horse goes on to
 * a canter (three beats: a hind, the other hind with the fore across from it, the leading fore) and a gallop (four quick
 * beats, both hinds and then both fores), with a moment off the ground after each. Each foot finds
 * its own ground, and the body leans to the slope. Over that lie the neck (grazing, looking round, watching you), lying
 * down fore end first and getting up hind end first, breathing, blinking, ears and tail. A hen walks on two legs,
 * holding its head still in the air while its body goes on under it, then darting it forward.
 *
 * Own frame: +z ahead, y up, metres, standing on y = 0.
 */
import { Low, ball, loft, tube, mix, type RGB, type V3 } from "../../farm/lowmesh";
import { hx } from "../../farm/lowmesh";
import { softNormals, writeSoft } from "../../farm/soft";

export type Kind = "sheep" | "goat" | "hen" | "lamb";
export type BeastState = "graze" | "walk" | "look" | "lie";
/** what an animal is doing, its own beat (`ph`: no two blink together), its coat, and how it stands just now */
export type BeastPose<K extends string = Kind> = { kind: K; state: BeastState; ph: number; coat?: number; rig?: Rig };

// ───────────────────────── maths ─────────────────────────
type M3 = number[];
/** a frame: rotation (and scale), and origin */
export type Frame = { m: M3; t: V3 };
const TAU = Math.PI * 2;
export const mm = (a: M3, b: M3): M3 => {
  const o = new Array(9) as M3;
  for (let c = 0; c < 9; c += 3) for (let r = 0; r < 3; r++) o[c + r] = a[r]! * b[c]! + a[3 + r]! * b[c + 1]! + a[6 + r]! * b[c + 2]!;
  return o;
};
export const rx = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
export const ry = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
export const rz = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };
const grow = (x: number, y = x, z = x): M3 => [x, 0, 0, 0, y, 0, 0, 0, z];
export const child = (p: Frame, x: number, y: number, z: number, r: M3): Frame => {
  const m = p.m; return { m: mm(m, r), t: [p.t[0] + m[0]! * x + m[3]! * y + m[6]! * z, p.t[1] + m[1]! * x + m[4]! * y + m[7]! * z, p.t[2] + m[2]! * x + m[5]! * y + m[8]! * z] };
};
export const standing = (x: number, y: number, z: number, yaw: number): Frame => ({ m: ry(yaw), t: [x, y, z] });
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => { const u = clamp(k, 0, 1); return u * u * (3 - 2 * u); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const toward = (v: number, to: number, dt: number, rate: number) => v + (to - v) * (1 - Math.exp(-dt * rate));
/** 0..1, the same for the same number */
export const chance = (k: number) => { const v = Math.sin(k * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

// ───────────────────────── models ─────────────────────────
/** the measures the movement needs */
export type Build = {
  /** a leg: its joint on the body (x; z of the fore and the hind pair; height), and the lengths of its two pieces */
  legX: number; foreZ: number; hindZ: number; hip: number; upper: number; lower: number;
  /** the neck: where it leaves the body, how long; how steeply it stands (radians up from level); the head to the lips */
  neck: V3; neckL: number; neckUp: number; headL: number;
  ear: V3; tail: V3; /** how far the body goes down to lie */ drop: number;
  /** a stride: its length standing and what each m/s adds; how high a foot lifts */
  stride: number; reach: number; lift: number;
  /** it canters and gallops, from these speeds on (m/s); without, it trots however fast it goes */
  gallop?: readonly [number, number];
  /** it goes on two legs and pecks, and where its wings are fixed (+x side) */
  bird?: V3;
};
const BUILDS: Record<string, Build> = {
  sheep: { legX: 0.125, foreZ: 0.185, hindZ: -0.225, hip: 0.315, upper: 0.15, lower: 0.18, neck: [0, 0.5, 0.215], neckL: 0.2, neckUp: 0.95, headL: 0.24, ear: [0.108, 0.06, -0.005], tail: [0, 0.55, -0.385], drop: 0.17, stride: 0.2, reach: 0.34, lift: 0.07 },
  lamb: { legX: 0.078, foreZ: 0.095, hindZ: -0.115, hip: 0.222, upper: 0.106, lower: 0.13, neck: [0, 0.315, 0.1], neckL: 0.12, neckUp: 1.1, headL: 0.215, ear: [0.097, 0.055, -0.008], tail: [0, 0.35, -0.19], drop: 0.12, stride: 0.15, reach: 0.3, lift: 0.055 },
  goat: { legX: 0.105, foreZ: 0.2, hindZ: -0.235, hip: 0.4, upper: 0.187, lower: 0.228, neck: [0, 0.57, 0.225], neckL: 0.26, neckUp: 1.0, headL: 0.275, ear: [0.1, 0.05, -0.015], tail: [0, 0.655, -0.345], drop: 0.23, stride: 0.24, reach: 0.38, lift: 0.08 },
  hen: { legX: 0.046, foreZ: 0, hindZ: 0, hip: 0.142, upper: 0.074, lower: 0.084, neck: [0, 0.255, 0.055], neckL: 0.095, neckUp: 1.3, headL: 0.1, ear: [0, 0, 0], tail: [0, 0, 0], drop: 0.085, stride: 0.11, reach: 0.2, lift: 0.04, bird: [0.108, 0.272, 0.025] },
};

/** a hoop round the z axis: half width, height above and below its middle */
const hoop = (n: number, z: number, y: number, w: number, up: number, down = up, bump = (_: number) => 1): V3[] =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, s = Math.sin(a), c = Math.cos(a), k = bump(i); return [w * s * k, y + (c > 0 ? up : down) * c * k, z] as V3; });
export type Row = [z: number, y: number, w: number, up: number, down?: number];
/** a body, neck or head from hoops along z */
export const hull = (n: number, rows: Row[], k: RGB | ((row: number, side: number) => RGB)) => loft(rows.map(([z, y, w, u, d]) => hoop(n, z, y, w, u, d)), k);
/** (a leg far off needs only its ends) */
const ends = <T>(r: T[], lo: boolean, keep: number[]) => (lo ? keep.map((i) => r[i]!) : r);
/** a leg piece straight down from its joint: [y, half width, half depth, how far ahead] */
export const post = (n: number, rows: [number, number, number, number?][], k: RGB | ((row: number, side: number) => RGB)) =>
  loft(rows.map(([y, w, d, z]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [w * Math.sin(a), y, (z ?? 0) + d * Math.cos(a)] as V3; })), k);
/** a fleece: a round body in soft curls, darker in the hollows between them and underneath */
function fleece(n: number, rows: Row[], wool: RGB, curl: number): Low {
  const at = (j: number, i: number) => 1 + curl * ((i + j) % 2 ? 1 : -1) * (0.75 + 0.5 * chance(i * 7 + j * 31));
  const low = Math.min(...rows.map(([, y, , u, d]) => y - (d ?? u))), high = Math.max(...rows.map(([, y, , u]) => y + u));
  const m = loft(rows.map(([z, y, w, u, d], j) => hoop(n, z, y, w, u, d, (i) => (j === 0 || j === rows.length - 1 ? 1 : at(j, i)))), wool);
  // (how far out a corner stands from the plain body tells a curl from a hollow)
  const plain = (p: V3) => {
    let j = 0; while (j < rows.length - 2 && rows[j + 1]![0] < p[2]) j++;
    const a = rows[j]!, b = rows[j + 1]!, k = clamp((p[2] - a[0]) / (b[0] - a[0] || 1), 0, 1), y = lerp(a[1], b[1], k), w = lerp(a[2], b[2], k), v = p[1] > y ? lerp(a[3], b[3], k) : lerp(a[4] ?? a[3], b[4] ?? b[3], k);
    return Math.hypot(p[0] / w, (p[1] - y) / v);
  };
  return m.wash((p) => { const h = clamp((p[1] - low) / (high - low), 0, 1), c = clamp((plain(p) - 1) / (curl * 2 || 1), -0.5, 0.5); const k = lerp(0.76, 1.03, Math.sqrt(h)) * (1 + 0.13 * c); return [k, k, lerp(k, 1, 0.12)]; });
}
export const INK = hx("#1d1816"), GLINT: RGB = [1, 1, 1], PINK = hx("#e3a596");
/** an eye on each side of a head: dark and round, with a glint up and ahead (`rim`: a paler ring, on a dark face) */
export function eyes(x: number, y: number, z: number, r: number, lo: boolean, rim?: RGB): Low {
  const e = new Low(), h = r * 1.22;
  if (rim && !lo) e.add(ball([x - r * 0.3, y, z], r * 0.7, h * 1.2, r * 1.22, rim, 8, 4));
  e.add(ball([x, y, z], r * 0.68, h, r, INK, lo ? 4 : 8, lo ? 2 : 5));
  if (!lo) e.add(ball([x + r * 0.5, y + h * 0.42, z + r * 0.36], r * 0.3, r * 0.4, r * 0.38, GLINT, 6, 3), ball([x + r * 0.55, y - h * 0.4, z - r * 0.25], r * 0.14, r * 0.17, r * 0.17, GLINT, 4, 2));
  return new Low().add(e, e.mirrored()).shift(0, -y, -z);
}
/** a body made rounder: stretched about its middle (at height `y`), and let down by `dy` to its short legs */
const plump = (m: Low, y: number, x: number, up: number, along: number, dy: number) => m.move((p) => [p[0] * x, y + (p[1] - y) * up - dy, p[2] * along]);
/** a rosy cheek on each side of a head */
const blush = (x: number, y: number, z: number, r: number, k: RGB) => { const c = ball([x, y, z], r * 0.35, r * 0.75, r, k, 7, 3); return new Low().add(c, c.mirrored()); };
/** a leaf-shaped ear out to the +x side, pink inside (below and ahead) */
function earOf(L: number, w: number, droop: number, c: RGB, lo: boolean): Low {
  const m = tube([[-0.01, 0, 0], [L * 0.35, -droop * 0.15, 0], [L * 0.72, -droop * 0.55, 0], [L, -droop, 0]], [w * 0.45, w, w * 0.8, 0.002], c, lo ? 4 : 6, 0.34);
  if (!lo) m.colour((_p, n) => (n[2] > 0.45 ? mix(c, PINK, 0.7) : null));
  return m;
}

/** every part of one animal, as the drawing wants it: 7 floats a corner, normals worked out */
export type Parts = { body: Float32Array; shorn: Float32Array | null; neck: Float32Array; neckShorn: Float32Array | null; head: Float32Array; eyes: Float32Array; eye: [number, number]; earL: Float32Array | null; earR: Float32Array | null; tail: Float32Array | null; wingL: Float32Array | null; wingR: Float32Array | null; fore: [Float32Array, Float32Array]; hind: [Float32Array, Float32Array]; foot: Float32Array | null };
export const done = (m: Low) => { const a = m.mesh(); softNormals(a); return a; };

const SHEEP: { wool: RGB; face: RGB; skin: RGB; rim?: RGB }[] = [
  { wool: hx("#f3ecdc"), face: hx("#4d433e"), skin: hx("#efe2cf"), rim: hx("#c9b79c") },
  { wool: hx("#f0e7d2"), face: hx("#ead9c2"), skin: hx("#efddc8") },
  { wool: hx("#f3ecdc"), face: hx("#4d433e"), skin: hx("#efe2cf"), rim: hx("#c9b79c") },
  { wool: hx("#e6d6b8"), face: hx("#7a5f4b"), skin: hx("#e4cfb0"), rim: hx("#d9c4a4") },
  { wool: hx("#f3ecdc"), face: hx("#ead9c2"), skin: hx("#efddc8") },
  { wool: hx("#75655a"), face: hx("#4a3d37"), skin: hx("#84736a"), rim: hx("#b39c84") },
];
const HORN = hx("#b9a789"), HOOF = hx("#3d342e");
function sheepParts(coat: number, lamb: boolean, lo: boolean): Parts {
  const C = SHEEP[coat % SHEEP.length]!, B = BUILDS[lamb ? "lamb" : "sheep"]!, n = lo ? 7 : lamb ? 10 : 12, leg = mix(C.face, C.skin, 0.08), s = lamb ? 0.86 : 1.18;
  const take = (r: Row[]) => (lo ? r.filter((_, i) => i % 2 === 0 || i === r.length - 1) : r);
  const wool = lamb
    ? fleece(n, take([[-0.235, 0.41, 0.03, 0.03], [-0.215, 0.405, 0.078, 0.075], [-0.165, 0.4, 0.112, 0.108], [-0.1, 0.395, 0.126, 0.12], [-0.03, 0.392, 0.128, 0.118], [0.04, 0.392, 0.126, 0.116], [0.105, 0.395, 0.115, 0.112], [0.155, 0.402, 0.085, 0.09], [0.18, 0.405, 0.035, 0.035]]), C.wool, 0.05)
    : fleece(n, take([[-0.45, 0.575, 0.05, 0.05], [-0.425, 0.575, 0.13, 0.13], [-0.365, 0.575, 0.195, 0.2, 0.185], [-0.25, 0.575, 0.24, 0.245, 0.21], [-0.11, 0.572, 0.256, 0.252, 0.215], [0.03, 0.57, 0.252, 0.245, 0.212], [0.165, 0.572, 0.234, 0.238, 0.208], [0.305, 0.58, 0.165, 0.18, 0.165], [0.35, 0.585, 0.1, 0.11, 0.1], [0.37, 0.585, 0.035, 0.035]]), C.wool, 0.055);
  if (lamb) plump(wool, 0.39, 1.12, 1.08, 0.9, 0.075); else plump(wool, 0.575, 1.12, 1.08, 0.88, 0.075);
  // shorn: the slim beast that was under it, a little ridged from the shears
  const bare = lamb ? null : hull(lo ? 8 : 12, take([[-0.4, 0.56, 0.03, 0.03], [-0.38, 0.56, 0.095, 0.1], [-0.3, 0.55, 0.142, 0.155, 0.15], [-0.18, 0.54, 0.15, 0.155, 0.17], [-0.05, 0.535, 0.158, 0.15, 0.178], [0.08, 0.535, 0.155, 0.152, 0.172], [0.2, 0.545, 0.138, 0.158, 0.158], [0.29, 0.555, 0.095, 0.12, 0.115], [0.325, 0.56, 0.035, 0.035]]), (j) => (j % 2 ? C.skin : mix(C.skin, C.wool, 0.55)))
    .wash((p) => lerp(0.78, 1.03, clamp((p[1] - 0.37) / 0.3, 0, 1)));
  if (bare) plump(bare, 0.55, 1.15, 1.08, 0.88, 0.075);
  const L = B.neckL, nk = (w: number, k: number, c: RGB, curly: boolean) => {
    const rows: Row[] = [[-0.07 * s, 0, w * 0.6, w * 0.6], [-0.02 * s, 0, w * 1.12, w * 1.18], [L * 0.32, 0, w, w * 1.05], [L * 0.62, 0, w * 0.86, w * 0.9], [L * 0.88, 0, w * 0.72, w * 0.74], [L * 1.02, 0, w * k, w * k]];
    return curly ? fleece(lo ? 6 : 12, rows, c, 0.045) : hull(lo ? 6 : 10, rows, c).wash((p) => lerp(0.86, 1.02, clamp(p[1] / w + 0.5, 0, 1)));
  };
  // the head: a short broad skull, a soft muzzle, a woolly cap
  const h = lamb ? 1.06 : 1.2, face = C.face, nose = mix(face, lamb || C.rim === undefined ? PINK : INK, 0.45);
  const head = hull(lo ? 6 : 12, ([[-0.088, 0.0, 0.03, 0.03], [-0.066, 0.006, 0.075, 0.075], [-0.005, 0.012, 0.104, 0.099], [0.055, 0.004, 0.1, 0.092], [0.1, -0.014, 0.081, 0.073], [0.14, -0.028, 0.066, 0.056], [0.172, -0.033, 0.052, 0.042], [0.19, -0.034, 0.03, 0.024], [0.196, -0.034, 0.01, 0.008]] as Row[]).filter((_, i) => !lo || i % 2 === 0).map((r) => r.map((v) => v! * h) as Row), (j) => (j >= (lo ? 2 : 4) ? mix(face, nose, 0.5) : face)).wash((p) => lerp(0.86, 1.06, clamp((p[1] + 0.06 * h) / (0.14 * h), 0, 1)));
  if (!lo) { const no = ball([0.02 * h, -0.02 * h, 0.187 * h], 0.009 * h, 0.007 * h, 0.008 * h, mix(nose, INK, 0.65), 5, 3); head.add(no, no.mirrored(), C.rim ? null : blush(0.088 * h, -0.024 * h, 0.088 * h, 0.021 * h, mix(face, PINK, 0.8))); }
  const cap = fleece(lo ? 6 : 10, ([[-0.125, 0.035, 0.04, 0.04], [-0.105, 0.04, 0.088, 0.082], [-0.05, 0.056, 0.113, 0.09, 0.062], [0.002, 0.072, 0.1, 0.075, 0.05], [0.042, 0.084, 0.064, 0.046, 0.032], [0.06, 0.086, 0.02, 0.016]] as Row[]).map((r) => r.map((v) => v! * h) as Row), C.wool, lo ? 0 : 0.07);
  head.add(cap);
  const X = 0.097 * h, Y = 0.014 * h, Z = 0.05 * h, eye = eyes(X, Y, Z, (lamb ? 0.031 : 0.03), lo, C.rim), ear = earOf(lamb ? 0.13 : 0.15, lamb ? 0.042 : 0.048, lamb ? 0.045 : 0.055, face, lo);
  const tail = lamb ? hull(lo ? 5 : 7, [[-0.02, 0.0, 0.016, 0.016], [0.03, -0.004, 0.024, 0.022], [0.09, -0.02, 0.022, 0.021], [0.14, -0.045, 0.017, 0.016], [0.155, -0.055, 0.005, 0.005]], C.wool) : fleece(lo ? 5 : 8, [[-0.03, 0.02, 0.03, 0.03], [0.0, 0.015, 0.05, 0.05], [0.045, -0.015, 0.052, 0.055], [0.085, -0.055, 0.036, 0.042], [0.1, -0.075, 0.01, 0.01]], C.wool, 0.05);
  tail.move((p) => [-p[0], p[1], -p[2]]).solid(); // (it points back)
  const sides = lo ? 4 : 7, U = B.upper, D = B.lower, wo = mix(C.wool, C.skin, 0.4);
  const upper = (z: number) => post(sides, [[0.05 * s, 0.045 * s, 0.05 * s * z], [0, 0.058 * s, 0.07 * s * z], [-U * 0.5, 0.047 * s, 0.05 * s * z], [-U - 0.012, 0.03 * s, 0.032 * s]].filter((_, i) => !lo || i !== 1) as [number, number, number][], (j) => (j < (lo ? 1 : 2) ? wo : leg)).wash((p) => lerp(0.86, 1, clamp(1 + p[1] / U, 0, 1)));
  const lower = post(sides, ends([[0.012, 0.022 * s, 0.024 * s], [-0.02, 0.031 * s, 0.033 * s], [-D * 0.5, 0.025 * s, 0.026 * s], [-D + 0.049 * s, 0.031 * s, 0.033 * s, 0.004], [-D + 0.044 * s, 0.033 * s, 0.036 * s, 0.006], [-D, 0.037 * s, 0.044 * s, 0.012]] as [number, number, number, number?][], lo, [1, 3, 5]), (j) => (j >= (lo ? 1 : 3) ? HOOF : leg));
  const low = done(lower);
  return { body: done(wool), shorn: bare && done(bare), neck: done(nk(lamb ? 0.072 : 0.125, 0.42, C.wool, true)), neckShorn: lamb ? null : done(nk(0.078, 0.55, C.skin, false)), head: done(head), eyes: done(eye), eye: [Y, Z], earR: done(ear), earL: done(ear.mirrored()), tail: done(tail), wingL: null, wingR: null, fore: [done(upper(0.9)), low], hind: [done(upper(1.35)), low], foot: null };
}

const GOATS: { coat: RGB; dark: RGB; light: RGB; patch?: boolean }[] = [
  { coat: hx("#b07b4c"), dark: hx("#5d3f2b"), light: hx("#efe2c8") },
  { coat: hx("#f0e8d8"), dark: hx("#cdbb9e"), light: hx("#fbf6ea") },
  { coat: hx("#5b4a42"), dark: hx("#352c29"), light: hx("#e9dcc5"), patch: true },
  { coat: hx("#c9a67c"), dark: hx("#7d5c40"), light: hx("#f4ead6"), patch: true },
  { coat: hx("#8d7f74"), dark: hx("#4c433e"), light: hx("#ece4d6") },
];
function goatParts(coat: number, lo: boolean): Parts {
  const C = GOATS[coat % GOATS.length]!, B = BUILDS.goat!, n = lo ? 8 : 14, take = (r: Row[]) => (lo ? r.filter((_, i) => i % 2 === 0 || i === r.length - 1) : r);
  const rows = take([[-0.42, 0.665, 0.03, 0.035], [-0.4, 0.66, 0.095, 0.09, 0.1], [-0.33, 0.645, 0.142, 0.14, 0.16], [-0.22, 0.63, 0.155, 0.138, 0.185], [-0.09, 0.62, 0.172, 0.14, 0.2], [0.05, 0.62, 0.172, 0.142, 0.195], [0.17, 0.63, 0.152, 0.15, 0.18], [0.27, 0.645, 0.122, 0.135, 0.15], [0.33, 0.655, 0.075, 0.09, 0.1], [0.35, 0.66, 0.025, 0.03]]);
  // a dark line down the back, a pale belly; some have a white saddle
  const body = hull(n, rows, (j, i) => { const a = Math.min(i, n - 1 - i) / (n / 2), saddle = C.patch && j >= rows.length * 0.36 && j < rows.length * 0.6; return a < 0.12 ? (saddle ? C.light : C.dark) : a > 0.7 ? C.light : saddle ? C.light : C.coat; }).wash((p) => lerp(0.84, 1.05, clamp((p[1] - 0.45) / 0.28, 0, 1)));
  if (!lo) { const bag = ball([0, 0.435, -0.2], 0.062, 0.055, 0.075, mix(C.light, PINK, 0.65), 8, 4), teat = ball([0.026, 0.385, -0.185], 0.012, 0.024, 0.012, PINK, 5, 3); body.add(bag, teat, teat.mirrored()); }
  plump(body, 0.63, 1.2, 1.1, 0.85, 0.075);
  const L = B.neckL, neck = hull(lo ? 6 : 10, [[-0.1, 0.0, 0.05, 0.05], [-0.04, 0.0, 0.092, 0.1], [L * 0.35, -0.002, 0.076, 0.09], [L * 0.7, 0, 0.066, 0.076], [L * 0.95, 0, 0.06, 0.066], [L * 1.06, 0, 0.036, 0.038]], (_j, i) => { const q = lo ? 6 : 10, a = Math.min(i, q - 1 - i) / (q / 2); return a < 0.15 ? C.dark : C.coat; }).wash((p) => lerp(0.86, 1.04, clamp(p[1] / 0.2 + 0.5, 0, 1)));
  const hn = lo ? 6 : 10, stripe = mix(C.dark, C.coat, 0.15);
  const head = hull(hn, ([[-0.078, 0.0, 0.025, 0.03], [-0.058, 0.004, 0.062, 0.062], [-0.003, 0.012, 0.087, 0.083], [0.052, 0.004, 0.081, 0.077], [0.098, -0.013, 0.062, 0.06], [0.14, -0.026, 0.051, 0.048], [0.175, -0.032, 0.046, 0.041], [0.194, -0.034, 0.03, 0.027], [0.201, -0.034, 0.01, 0.01]] as Row[]).filter((_, i) => !lo || i % 2 === 0), (j, i) => { const a = Math.min(i, hn - 1 - i) / (hn / 2); return j >= (lo ? 3 : 5) ? mix(C.light, C.coat, 0.2) : a < 0.15 ? stripe : C.coat; }).wash((p) => lerp(0.84, 1.05, clamp((p[1] + 0.05) / 0.12, 0, 1)));
  const horn = tube([[0.03, 0.066, -0.01], [0.038, 0.112, -0.022], [0.049, 0.148, -0.052], [0.061, 0.162, -0.094], [0.072, 0.152, -0.13]], [0.029, 0.026, 0.021, 0.014, 0.003], lo ? HORN : (j) => (j % 2 ? HORN : mix(HORN, INK, 0.18)), lo ? 4 : 7);
  const beard = tube([[0, -0.055, 0.125], [0, -0.088, 0.134], [0, -0.122, 0.122], [0, -0.142, 0.108]], [0.022, 0.028, 0.018, 0.001], mix(C.light, C.dark, coat % GOATS.length === 1 ? 0.35 : 0.25), lo ? 4 : 6);
  head.add(horn, horn.mirrored(), beard);
  if (!lo) { const no = ball([0.018, -0.022, 0.19], 0.008, 0.006, 0.008, INK, 5, 3); head.add(no, no.mirrored(), blush(0.071, -0.026, 0.083, 0.018, mix(C.coat, PINK, 0.7))); }
  const G = 1.32; head.move((p) => [p[0] * G, p[1] * G, p[2] * G]);
  const X = 0.0795 * G, Y = 0.014 * G, Z = 0.046 * G, ear = earOf(0.155, 0.042, 0.012, mix(C.coat, C.dark, 0.3), lo);
  const tail = hull(lo ? 5 : 7, [[-0.02, -0.01, 0.018, 0.018], [0.025, 0.01, 0.03, 0.02], [0.07, 0.045, 0.028, 0.018], [0.105, 0.085, 0.004, 0.004]], C.dark).move((p) => [-p[0], p[1], -p[2]]).solid();
  const sides = lo ? 4 : 7, U = B.upper, D = B.lower, sock = mix(C.dark, INK, 0.1);
  const upper = (z: number) => post(sides, [[0.06, 0.04, 0.045 * z], [0, 0.06, 0.072 * z], [-U * 0.5, 0.05, 0.057 * z], [-U - 0.012, 0.035, 0.038]].filter((_, i) => !lo || i !== 1) as [number, number, number][], C.coat).wash((p) => lerp(0.86, 1, clamp(1 + p[1] / U, 0, 1)));
  const low = done(post(sides, ends([[0.012, 0.028, 0.03], [-0.02, 0.036, 0.038], [-D * 0.5, 0.03, 0.032], [-D + 0.054, 0.036, 0.038, 0.004], [-D + 0.049, 0.039, 0.043, 0.006], [-D, 0.044, 0.052, 0.012]] as [number, number, number, number?][], lo, [1, 3, 5]), (j) => (j >= (lo ? 1 : 3) ? HOOF : lo || j >= 1 ? sock : C.coat)));
  return { body: done(body), shorn: null, neck: done(neck), neckShorn: null, head: done(head), eyes: done(eyes(X, Y, Z, 0.028, lo, hx("#dba94a"))), eye: [Y, Z], earR: done(ear), earL: done(ear.mirrored()), tail: done(tail), wingL: null, wingR: null, fore: [done(upper(0.9)), low], hind: [done(upper(1.3)), low], foot: null };
}

const HENS: { coat: RGB; wing: RGB; tail: RGB; neck: RGB }[] = [
  { coat: hx("#f6f0e2"), wing: hx("#e8dec9"), tail: hx("#ddd0b8"), neck: hx("#f8f3e8") },
  { coat: hx("#b5683a"), wing: hx("#93502d"), tail: hx("#3f3a35"), neck: hx("#d08a4a") },
  { coat: hx("#e2b36a"), wing: hx("#cc9850"), tail: hx("#8a6238"), neck: hx("#eec483") },
  { coat: hx("#6e6a6b"), wing: hx("#575355"), tail: hx("#3c3a3d"), neck: hx("#c9bfae") },
];
function henParts(coat: number, lo: boolean): Parts {
  const C = HENS[coat % HENS.length]!, n = lo ? 7 : 12, RED = hx("#d0382c"), YEL = hx("#e8a93a"), B = BUILDS.hen!;
  // a plump boat of a body: a full breast, the back dipping, up to the tail
  const body = hull(n, ([[-0.175, 0.315, 0.012, 0.012], [-0.15, 0.297, 0.042, 0.033, 0.036], [-0.105, 0.268, 0.077, 0.055, 0.072], [-0.05, 0.245, 0.098, 0.068, 0.092], [0.01, 0.235, 0.104, 0.075, 0.098], [0.065, 0.238, 0.094, 0.077, 0.093], [0.105, 0.248, 0.068, 0.064, 0.072], [0.128, 0.255, 0.034, 0.036, 0.036], [0.136, 0.256, 0.01, 0.01]] as Row[]).filter((_, i) => !lo || i % 2 === 0), C.coat).wash((p) => lerp(0.8, 1.04, clamp((p[1] - 0.14) / 0.14, 0, 1)));
  // the tail: a fan of feathers standing up behind
  for (const [i, a] of (lo ? [0] : [-1, 0, 1]).entries()) {
    const f = loft([[-0.105, 0.27, 0.034], [-0.15, 0.32, 0.054], [-0.19, 0.37, 0.058], [-0.212, 0.402, 0.03]].map(([z, y, r]) => { const w = lo ? 0.034 : 0.018; return [[-w, y! - r! * 0.6, z! - r! * 0.7], [w, y! - r! * 0.6, z! - r! * 0.7], [w * 0.6, y! + r! * 0.6, z! + r! * 0.7], [-w * 0.6, y! + r! * 0.6, z! + r! * 0.7]] as V3[]; }), i === (lo ? 0 : 1) ? C.tail : mix(C.tail, C.wing, 0.35));
    body.add(f.lean(a * 0.36, 0, 0.27).shift(a * 0.008, a ? -0.012 : 0, 0));
  }
  plump(body, 0.245, 1.17, 1.1, 0.95, 0.02);
  // the ruff of the neck, widening to the shoulders
  const L = B.neckL, neck = hull(lo ? 6 : 10, [[-0.05, 0.012, 0.035, 0.035], [-0.02, 0.006, 0.07, 0.068], [L * 0.3, 0, 0.061, 0.063], [L * 0.7, 0, 0.05, 0.051], [L * 1.05, 0, 0.037, 0.038]], C.neck).wash((p) => lerp(0.86, 1.04, clamp(p[2] / L + 0.2, 0, 1)));
  const head = hull(lo ? 6 : 10, [[-0.035, 0.0, 0.012, 0.012], [-0.022, 0.003, 0.03, 0.03], [0.004, 0.005, 0.038, 0.038], [0.03, 0.002, 0.03, 0.031], [0.045, -0.001, 0.014, 0.016]], C.neck);
  head.add(tube([[0, -0.002, 0.03], [0, -0.004, 0.05], [0, -0.012, 0.07]], [0.018, 0.0145, 0.001], YEL, lo ? 4 : 6));
  if (lo) head.add(ball([0, 0.05, 0.004], 0.008, 0.02, 0.034, RED, 4, 3));
  else for (const [y, z, r] of [[0.047, 0.027, 0.016], [0.056, 0.004, 0.02], [0.046, -0.019, 0.0165]] as const) head.add(ball([0, y, z], 0.0085, r * 1.15, r * 0.85, RED, 6, 4));
  const wat = ball([0.009, -0.03, 0.036], 0.0085, 0.016, 0.012, RED, lo ? 4 : 6, 3); head.add(wat, wat.mirrored());
  // a wing folded on the side: a long drop, the flight feathers darker toward its tip
  const wing = loft([[0.055, 0.018, 0.03], [0.035, 0.024, 0.05], [-0.02, 0.026, 0.058], [-0.085, 0.018, 0.045], [-0.135, 0.008, 0.02], [-0.15, 0.002, 0.004]].filter((_, i) => !lo || i % 2 === 0 || i === 5).map(([z, w, h]) => hoop(lo ? 5 : 7, z! - 0.03, -0.03 + (z! < 0 ? -z! * 0.18 : 0), w!, h!)), (j) => (j >= (lo ? 1 : 3) ? mix(C.wing, C.tail, 0.3) : C.wing)).wash((p) => lerp(0.88, 1.05, clamp(p[1] / 0.1 + 0.8, 0, 1)));
  const up = done(post(lo ? 5 : 8, [[0.03, 0.03, 0.036], [0, 0.034, 0.042], [-B.upper * 0.6, 0.02, 0.024], [-B.upper - 0.004, 0.0095, 0.01]], mix(C.coat, C.wing, 0.3)));
  const down = done(post(lo ? 4 : 6, [[0.008, 0.0115, 0.012], [-B.lower + 0.004, 0.0105, 0.011]], YEL));
  const toe = (a: number, l: number) => tube([[0, 0.006, 0], [Math.sin(a) * l * 0.55, 0.0075, Math.cos(a) * l * 0.55], [Math.sin(a) * l, 0.003, Math.cos(a) * l]], [0.0105, 0.0095, 0.003], YEL, 4);
  const foot = new Low().add(toe(0, 0.052), toe(0.62, 0.044), toe(-0.62, 0.044), lo ? null : toe(Math.PI, 0.024));
  const G = 1.5, Y = 0.008 * G, Z = 0.013 * G; if (!lo) head.add(blush(0.0335, -0.012, 0.012, 0.0075, mix(C.neck, RED, 0.4))); head.move((p) => [p[0] * G, p[1] * G, p[2] * G]);
  return { body: done(body), shorn: null, neck: done(neck), neckShorn: null, head: done(head), eyes: done(eyes(0.0355 * G, Y, Z, 0.0145, lo, C.neck === HENS[3]!.neck ? undefined : hx("#e6843a"))), eye: [Y, Z], earL: null, earR: null, tail: null, wingR: done(wing), wingL: done(wing.mirrored()), fore: [up, down], hind: [up, down], foot: done(foot) };
}
const COATS: Record<string, number> = { sheep: SHEEP.length, lamb: SHEEP.length, goat: GOATS.length, hen: HENS.length };
const PARTS = new Map<string, Parts>(), OTHERS = new Map<string, (coat: number, lo: boolean) => Parts>();
/** a kind of animal that is not of the farm (medieval/beasts.ts): its measures (or one for each coat, where they are built differently), how many coats it has, and its parts */
export function addBeast(kind: string, build: Build | readonly Build[], coats: number, make: (coat: number, lo: boolean) => Parts) { const l = Array.isArray(build) ? (build as readonly Build[]) : null; BUILDS[kind] = l ? l[0]! : (build as Build); if (l) OWN.set(kind, l); COATS[kind] = coats; OTHERS.set(kind, make); }
const OWN = new Map<string, readonly Build[]>();
const buildOf = (a: { kind: string; coat?: number }) => { const l = OWN.get(a.kind); return l ? l[Math.floor(a.coat ?? 0) % l.length]! : BUILDS[a.kind]!; };
function partsOf(k: string, coat: number, lo: boolean): Parts {
  const N = COATS[k]!, c = ((Math.floor(coat) % N) + N) % N, key = `${k}${c}${lo ? "-" : ""}`; let p = PARTS.get(key);
  if (!p) PARTS.set(key, (p = OTHERS.has(k) ? OTHERS.get(k)!(c, lo) : k === "hen" ? henParts(c, lo) : k === "goat" ? goatParts(c, lo) : sheepParts(c, k === "lamb", lo)));
  return p;
}
/** an animal's coat, from its number (the same ashore and aboard: game/livestock.ts keeps the last two digits) */
export const coatOf = (id: number) => { const n = id % 100; return n + Math.floor(n / 6) * 5; };
/** every kind in every coat, for the asset check (npm run asset -- animals all) */
export function beastKinds() {
  const all: { name: string; tris: number[] }[] = [];
  for (const kind of ["sheep", "lamb", "goat", "hen"] as const) for (let coat = 0; coat < COATS[kind]!; coat++) for (const [tag, o] of [["", {}], ["-far", { lo: true }], ...(kind === "sheep" ? [["-shorn", { shorn: true }] as const] : [])] as [string, Drawn][]) {
    const m: number[] = [], tris: number[] = []; drawBeast(m, 0, { kind, state: "look", ph: 0.3, coat }, standing(0, 0, 0, 0), 0, o);
    m.forEach((v, i) => { if (i % 7 < 6) tris.push(v); }); all.push({ name: `${kind}-${coat}${tag}`, tris });
  }
  return all;
}
/** how many triangles one is */
export function beastTris(k: Kind, coat = 0, lo = false) { const out: number[] = []; return drawBeast(out, 0, { kind: k, state: "look", ph: 0, coat }, standing(0, 0, 0, 0), 0, { lo }) / 21; }

// ───────────────────────── movement ─────────────────────────
/** a foot: where it is (y: its ground above the animal's), and, while it swings, where from and how far along */
type Foot = { x: number; y: number; z: number; fx: number; fy: number; fz: number; gy: number; up: number; swing: boolean };
type Rig = {
  x: number; y: number; z: number; yaw: number; vx: number; vz: number; speed: number; turn: number; cycle: number; feet: Foot[];
  /** the ground under it: its height off the animal's own, the slope along and across */
  lift: number; pitch: number; roll: number;
  /** head down to the grass, the head's turn and its tilt, lying down, alarm: each 0..1 or radians, eased */
  down: number; look: number; nod: number; lie: number; alarm: number; hop: number;
};
/** the legs in the order they are kept: left hind, left fore, right hind, right fore (a hen: left, right) */
const LEGS = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const, HEN_LEGS = [[-1, 1], [1, 1]] as const;
const WALK = [0, 0.25, 0.5, 0.75], TROT = [0, 0.5, 0.5, 1], CANTER = [0, 0.32, 0.32, 0.58], GALLOP = [0, 0.4, 0.1, 0.52];
/** how far into a canter and a gallop it is at a speed (0..1 each) */
const flying = (B: Build, speed: number): [number, number] => (B.gallop ? [ease((speed - B.gallop[0]) / 0.9), ease((speed - B.gallop[1]) / 1.4)] : [0, 0]);
const newRig = (B: Build, hen: boolean, x: number, y: number, z: number, yaw: number): Rig => {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return { x, y, z, yaw, vx: 0, vz: 0, speed: 0, turn: 0, cycle: 0, lift: 0, pitch: 0, roll: 0, down: 0, look: 0, nod: 0, lie: 0, alarm: 0, hop: 0,
    feet: (hen ? HEN_LEGS : LEGS).map(([sx, sz]) => { const lx = sx * B.legX, lz = sz > 0 ? B.foreZ : B.hindZ, X = x + lx * c + lz * s, Z = z - lx * s + lz * c; return { x: X, y: 0, z: Z, fx: X, fy: 0, fz: Z, gy: 0, up: 0, swing: false }; }) };
};
export type Around = {
  /** the ground's height at a place (none: level, as on a deck) */
  ground?: (x: number, z: number) => number;
  /** something worth watching (you), if it is near */
  watch?: { x: number; z: number } | null;
  scared?: boolean;
};

/** time goes by for one animal, now standing at (x, y, z) facing `yaw`: its feet, its neck and the rest follow */
export function moveBeast(a: BeastPose<string>, x: number, y: number, z: number, yaw: number, t: number, dt: number, o: Around = {}) {
  if (dt <= 0) return;
  const B = buildOf(a), hen = !!B.bird;
  let r = a.rig;
  if (!r || Math.hypot(x - r.x, z - r.z) > 1.2) { const was = r; r = a.rig = newRig(B, hen, x, y, z, yaw); if (was) r.lie = was.lie; if (o.ground) for (const f of r.feet) f.y = f.gy = clamp(o.ground(f.x, f.z) - y, -0.25, 0.25); }
  // how it moves, from where it was
  const k = 1 - Math.exp(-dt * 14);
  r.vx += ((x - r.x) / dt - r.vx) * k; r.vz += ((z - r.z) / dt - r.vz) * k; r.turn += (wrap(yaw - r.yaw) / dt - r.turn) * k;
  const rise = y - r.y; if (rise) for (const f of r.feet) { f.y -= rise; f.fy -= rise; f.gy -= rise; } // (a planted foot stays at its own height)
  r.x = x; r.y = y; r.z = z; r.yaw = yaw; r.speed = Math.hypot(r.vx, r.vz);
  const s = Math.sin(yaw), c = Math.cos(yaw), restAt = (i: number, ahead: number): [number, number] => {
    const [sx, sz] = (hen ? HEN_LEGS : LEGS)[i]!, w = yaw + clamp(r!.turn * ahead, -0.5, 0.5), S = Math.sin(w), C = Math.cos(w), lx = sx * B.legX, lz = sz > 0 ? B.foreZ : B.hindZ;
    return [x + lx * C + lz * S + r!.vx * ahead, z - lx * S + lz * C + r!.vz * ahead];
  };
  // stepping: as often as the speed and the turn ask; stopped, only a foot left out of place comes home
  const pace = r.speed + Math.abs(r.turn) * (hen ? 0.07 : 0.24), going = pace > 0.035;
  const trot = hen ? 0 : ease((r.speed - 0.75) / 0.5), [canter, gallop] = flying(B, r.speed), duty = hen ? 0.62 : lerp(lerp(lerp(0.7, 0.52, trot), 0.32, canter), 0.23, gallop);
  let away = false;
  for (let i = 0; i < r.feet.length; i++) { const f = r.feet[i]!, [hx0, hz0] = restAt(i, 0); if (f.swing || Math.hypot(f.x - hx0, f.z - hz0) > 0.03 * (hen ? 0.5 : 1)) away = true; }
  const freq = going ? Math.max(0.7, pace / (B.stride + B.reach * pace + canter * 0.6 + gallop * 0.4)) : away && r.lie < 0.02 ? 1.1 : 0;
  r.cycle = (r.cycle + freq * dt) % 1;
  if (r.lie > 0.5) for (let i = 0; i < r.feet.length; i++) { const f = r.feet[i]!, [X, Z] = restAt(i, 0); f.x = X; f.z = Z; f.y = f.gy; f.up = 0; f.swing = false; } // (tucked under)
  else if (freq) for (let i = 0; i < r.feet.length; i++) {
    const f = r.feet[i]!, off = hen ? i * 0.5 : lerp(lerp(lerp(WALK[i]!, TROT[i]!, trot), CANTER[i]!, canter), GALLOP[i]!, gallop), p = (r.cycle - off + 2) % 1, sw = 1 - duty, u = p / sw;
    if (u < 1) {
      const left = ((1 - u) * sw) / freq + (going ? (duty / freq) * 0.5 : 0), [X, Z] = restAt(i, left);
      if (!f.swing) { if (u > 0.5 || (!going && Math.hypot(f.x - X, f.z - Z) < 0.015)) continue; f.swing = true; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.gy = o.ground ? clamp(o.ground(X, Z) - y, -0.25, 0.25) : 0; }
      const e = ease(u); f.x = lerp(f.fx, X, e); f.z = lerp(f.fz, Z, e); f.y = lerp(f.fy, f.gy, e); f.up = Math.sin(Math.PI * Math.min(1, u * 1.05)) * B.lift * clamp(0.45 + pace * 0.9, 0.45, 1.25);
    } else if (f.swing) { f.swing = false; f.y = f.gy; f.up = 0; }
  }
  // the body over them: its height, and the lie of the land
  let mean = 0, fore = 0, side = 0; const N = r.feet.length;
  for (let i = 0; i < N; i++) { const h = r.feet[i]!.swing ? lerp(r.feet[i]!.fy, r.feet[i]!.gy, 0.5) : r.feet[i]!.y, [sx, sz] = (hen ? HEN_LEGS : LEGS)[i]!; mean += h / N; fore += hen ? 0 : (h * sz) / 2; side += (h * sx * 2) / N; }
  r.lift = toward(r.lift, clamp(mean, -0.2, 0.2), dt, 9);
  r.pitch = toward(r.pitch, hen ? 0 : clamp(Math.atan2(fore, B.foreZ - B.hindZ), -0.45, 0.45), dt, 7); r.roll = toward(r.roll, hen ? 0 : clamp(Math.atan2(side, B.legX * 2) * 0.35, -0.2, 0.2), dt, 7);
  // the head: down to eat (up a moment now and then to chew), round to what it watches
  const scared = !!o.scared, beat = Math.floor((t + a.ph * 3) / 5.5), chew = !hen && a.state === "graze" && r.speed < 0.02 && (t + a.ph * 3) / 5.5 - beat < 0.28 && chance(beat + a.ph) < 0.55;
  r.down = toward(r.down, a.state === "graze" && !chew && !scared ? 1 : 0, dt, hen ? 9 : 3.4);
  r.alarm = toward(r.alarm, scared ? 1 : 0, dt, 6);
  let look = 0, nod = 0;
  const w = o.watch ? wrap(Math.atan2(o.watch.x - x, o.watch.z - z) - yaw) : 9;
  if (a.state !== "graze" && Math.abs(w) < 2) { look = clamp(w, -1.25, 1.25); nod = 0.12; }
  else if (a.state === "look" || a.state === "lie") { // glancing about: a hen in quick jerks, the others slowly
    const q = Math.floor((t + a.ph * 5) * (hen ? 1.5 : 0.35)); look = (chance(q + a.ph * 9) - 0.5) * (hen ? 2 : 1.3); nod = (chance(q * 3.1 + a.ph) - 0.5) * (hen ? 0.5 : 0.24);
  } else if (a.state === "walk") look = clamp(r.turn * 0.35, -0.5, 0.5); // (it looks where it is going to turn)
  r.look = toward(r.look, look, dt, hen ? 22 : 4); r.nod = toward(r.nod, nod, dt, hen ? 22 : 4);
  const lie = a.state === "lie" ? 1 : 0; r.lie = clamp(r.lie + Math.sign(lie - r.lie) * Math.min(Math.abs(lie - r.lie), dt / (hen ? 0.7 : 1.7)), 0, 1);
  // a glad lamb springs off all fours at a run
  if (a.kind === "lamb" && r.speed > 1.05) r.hop = (r.hop + dt * 1.9) % 1; else r.hop = r.hop > 0.02 ? Math.min(1, r.hop + dt * 1.9) % 1 : 0;
}

/** writes a part into a mesh (7 floats a corner), lit softly or with one flat alpha; returns the new end
 * (`bend`: how much higher each corner stands, by its z: a supple body) */
type Out = Float32Array | number[];
export function put(out: Out, at: number, part: Float32Array, f: Frame, soft: boolean, alpha: number, bend?: (z: number) => number): number {
  const m = f.m, [a0, a1, a2, b0, b1, b2, c0, c1, c2] = m as [number, number, number, number, number, number, number, number, number], [tx, ty, tz] = f.t; let n = at;
  for (let i = 0; i < part.length; i += 7) {
    const x = part[i]!, z = part[i + 2]!, y = part[i + 1]! + (bend ? bend(z) : 0);
    out[n++] = tx + a0 * x + b0 * y + c0 * z; out[n++] = ty + a1 * x + b1 * y + c1 * z; out[n++] = tz + a2 * x + b2 * y + c2 * z;
    out[n++] = part[i + 3]!; out[n++] = part[i + 4]!; out[n++] = part[i + 5]!; out[n++] = alpha;
  }
  if (soft) writeSoft(softNormals(part), m, out, at, alpha - 41);
  return n;
}
/** a quick twitch now and then (an ear, a tail): −1..1, mostly 0 */
const twitch = (t: number, seed: number, every: number, often: number) => { const q = t / every + seed * 7.3, i = Math.floor(q), u = (q - i) * every; return chance(i + seed * 13) < often && u < 0.55 ? Math.sin(u * 26) * (1 - u / 0.55) : 0; };

export type Drawn = {
  /** times its size; its fleece is off; further off (the plainer model; further still, lit flat and without its eyes and ears: too small to see) */
  k?: number; shorn?: boolean; lo?: boolean; flat?: boolean;
  /** in somebody's arms: the legs hang */
  held?: boolean;
  /** gathered to spring, close to the ground (0..1); in its leap, fore end up (0..-1) */
  crouch?: number;
  /** a bird in the air: its wings (folded at its sides) are left off, and its legs, tucked up */
  aloft?: boolean;
  /** what its corners' alpha says (soft.ts): 41, or 77 for a thing that rides the swell */
  alpha?: number;
};
/** the most floats one animal takes */
export const BEAST_ROOM = 7 * 3 * 2100;
/** draw an animal standing in `at` into `out` from `n` on; returns the new end */
export function drawBeast(out: Out, n: number, a: BeastPose<string>, at: Frame, t: number, o: Drawn = {}): number {
  const B = buildOf(a), hen = !!B.bird, P = partsOf(a.kind, a.coat ?? 0, !!o.lo), soft = !o.flat, alpha = o.alpha ?? 41, held = !!o.held;
  const r = held ? null : a.rig ?? null, k = o.k ?? 1, root: Frame = k === 1 ? at : { m: mm(at.m, grow(k)), t: at.t };
  const emit = (part: Float32Array | null, f: Frame) => { if (part) n = put(out, n, part, f, soft, alpha); };
  const speed = r?.speed ?? 0, cyc = (r?.cycle ?? 0) * TAU, moving = clamp(speed / 0.35, 0, 1), T = t + a.ph * 2.3, down = r?.down ?? 0, lie = r?.lie ?? 0, alarm = r?.alarm ?? 0, look = r?.look ?? 0, nod = r?.nod ?? 0;
  // a hen pecks in bouts: three quick dabs, then up to look round
  const bout = (T * 0.42) % 1, peck = !hen ? 0 : down * (bout < 0.6 ? 0.62 + 0.38 * Math.max(0, Math.sin(bout * TAU * 6.2)) : ease((bout < 0.8 ? 0.72 - bout : bout - 0.94) / 0.06) * 0.62);
  // lying down goes fore end first, getting up hind end first
  const foreD = ease(lie / 0.62), hindD = ease((lie - 0.38) / 0.62), span = B.foreZ - B.hindZ || 1;
  const hopU = r && r.hop > 0 ? r.hop : 0, hop = hopU ? Math.max(0, Math.sin(hopU * Math.PI)) * 0.13 * clamp(speed, 0.4, 1.2) : 0;
  const spring = o.crouch ?? 0;
  // (at a canter and a gallop it rocks, once a stride: up in the air between the fores and the hinds, and over from one pair to the other)
  const [canter, gallop] = flying(B, speed), rock = canter * lerp(0.075, 0.095, gallop) * Math.cos(cyc - 0.86 * TAU), rise = canter * 0.05 * Math.cos(cyc - 0.66 * TAU);
  const trot = hen ? 0 : clamp((speed - 0.75) / 0.5, 0, 1), bob = rise + (1 - canter) * moving * (hen ? 0.006 * Math.sin(cyc * 2) : lerp(0.006, 0.02, trot) * Math.sin(cyc * 2 + 0.8));
  const pitch = (r?.pitch ?? 0) + rock + (hen ? -peck * 0.62 + 0.05 * moving : (hindD - foreD) * (B.drop / span) * 0.8 - down * 0.055 + Math.cos(hopU * Math.PI) * (hop ? 0.22 : 0)) - spring * (spring > 0 ? 0.13 : 0.3);
  const bodyY = (r?.lift ?? 0) + bob + hop - (hen ? ease(lie) * B.drop : ((foreD + hindD) / 2) * B.drop) - down * (hen ? 0 : 0.008) - Math.max(0, spring) * B.hip * 0.24;
  const roll = -(r?.roll ?? 0) + moving * (hen ? 0.055 : 0.022) * Math.sin(cyc);
  // (it tips about its hips, not about the ground)
  const hub = hen ? B.hip + 0.02 : B.hip, base = child(root, 0, bodyY + hub, 0, mm(rx(-pitch), rz(-roll))), body: Frame = child(base, 0, -hub, 0, I);
  const breath = 1 + 0.009 * Math.sin(T * (alarm > 0.5 ? 6 : 1.9)), shorn = !!o.shorn && !!P.shorn;
  emit(shorn ? P.shorn : P.body, { m: mm(body.m, grow(breath, 1, 1)), t: body.t });

  // the neck and the head
  const thrust = hen && moving > 0 ? (() => { const q = ((r!.cycle * 2) % 1 + 1) % 1, amp = Math.min(0.028, (speed * 0.62) / Math.max(1, speed / (B.stride + B.reach * speed)) / 4); return (q < 0.68 ? 1 - (q / 0.68) * 2 : ease((q - 0.68) / 0.32) * 2 - 1) * amp; })() : 0;
  // (down: so far that the lips just reach the grass, whatever the ground and the lean of the body)
  const lips = B.headL * 0.93, reachY = B.neck[1] - lips - 0.02, downNeck = hen ? lerp(B.neckUp, -0.62, peck) : lerp(B.neckUp + alarm * 0.25 + 0.05 * Math.sin(T * 0.9), -Math.asin(clamp(reachY / B.neckL, 0, 1)), ease(down));
  const walkNod = moving * (1 - down) * (hen ? 0 : 0.055) * (1 - canter) * Math.sin(cyc * 2), neckA = downNeck - walkNod - foreD * (1 - down) * 0.12 - trot * 0.18 - canter * 0.06 - gallop * 0.24 - rock * 1.3; // (stretched out at a gallop, reaching as the fore end comes down)
  const neck = child(body, B.neck[0], B.neck[1], B.neck[2] + thrust, mm(ry(look * 0.45), rx(-neckA)));
  emit(shorn ? P.neckShorn : P.neck, neck);
  // the head's own tilt, from level: nose a little down; at the grass nearly straight down, tearing at it
  const chewT = !hen && !r ? 0 : Math.sin(T * 5.2), level = hen ? lerp(0.05, 1.05, peck) : lerp(0.3 - alarm * 0.25, 1.18 + 0.07 * Math.sin(T * 2.6) * down, ease(down)), headA = level + nod + (hen ? 0 : walkNod * 0.6 + (down < 0.3 && a.state !== "walk" ? 0.018 * chewT : 0));
  const head = child(neck, 0, 0, B.neckL, mm(mm(rx(neckA), ry(look * 0.55)), mm(rx(headA + (hen ? 0 : pitch * 0.5)), rz(hen ? nod * 0.7 : look * 0.08))));
  emit(P.head, head);
  // the eyes blink; an animal lying quiet dozes with them shut
  const doze = a.state === "lie" && lie > 0.95 && chance(Math.floor(T / 7) + a.ph) < 0.6 && Math.abs(look) < 0.7, shut = doze || (T * (hen ? 0.5 : 0.31)) % 1 < 0.035;
  if (soft) emit(P.eyes, child(head, 0, P.eye[0], P.eye[1], shut ? grow(1, 0.16, 1) : I));
  if (P.earR && soft) {
    const set = down * 0.1 + alarm * 0.35 + foreD * 0.05, e = (side: number) => mm(rz(side * (0.12 - set * 0.4 + 0.4 * twitch(t, a.ph + side * 0.31, 2.3, 0.4))), ry(side * (0.32 - alarm * 0.5 + 0.12 * Math.sin(T * 0.7 + side))));
    emit(P.earR, child(head, B.ear[0], B.ear[1], B.ear[2], e(1))); emit(P.earL, child(head, -B.ear[0], B.ear[1], B.ear[2], e(-1)));
  }
  if (P.tail && (soft || a.kind === "lamb")) { const glad = a.kind === "sheep" ? 0.25 : 0.6, wag = glad * twitch(t, a.ph + 3.7, 3.1, 0.55) + moving * 0.12 * Math.sin(cyc); emit(P.tail, child(body, B.tail[0], B.tail[1], B.tail[2], mm(ry(wag), rx(a.kind === "goat" ? 0.1 * alarm : canter * 0.45 + gallop * 0.45 + rock)))); }
  if (P.wingR && !o.aloft) { // folded; beaten when it takes fright, half shaken out now and then
    const f = held ? 0 : Math.max(alarm, Math.abs(twitch(t, a.ph + 1.9, 6, 0.25)) * 0.45), beat = f * (0.85 + 0.6 * Math.sin(t * 30)), W = (side: number) => child(body, side * B.bird![0], B.bird![1], B.bird![2], mm(rz(side * beat), ry(-side * f * 0.35 + side * 0.06)));
    emit(P.wingR, W(1)); emit(P.wingL, W(-1));
  }

  // the legs: from the hip to where each foot stands, bent at the knee (forward) or the hock (back)
  if (o.aloft) return n;
  const bm = base.m, inv = 1 / (k * k * (at.m[0]! ** 2 + at.m[1]! ** 2 + at.m[2]! ** 2)), U = B.upper, D = B.lower;
  (hen ? HEN_LEGS : LEGS).forEach(([sx, sz], i) => {
    const hz0 = sz > 0 ? B.foreZ : B.hindZ, foot = r?.feet[i], fore = sz > 0 && !hen;
    // where the foot is, in the body's own frame about its hub
    let lx = sx * B.legX, ly = 0, lz = hz0;
    if (foot && r) { const dx = foot.x - r.x, dz = foot.z - r.z, s = Math.sin(r.yaw), c = Math.cos(r.yaw); lx = dx * c - dz * s; lz = dx * s + dz * c; ly = foot.y + foot.up + hop * 0.92; }
    if (hen && lie > 0) { ly = Math.max(ly, 0); lz = lerp(lz, 0.03, lie); }
    const wx = root.m[0]! * lx + root.m[3]! * ly + root.m[6]! * lz + root.t[0] - base.t[0], wy = root.m[1]! * lx + root.m[4]! * ly + root.m[7]! * lz + root.t[1] - base.t[1], wz = root.m[2]! * lx + root.m[5]! * ly + root.m[8]! * lz + root.t[2] - base.t[2];
    const px = (bm[0]! * wx + bm[1]! * wy + bm[2]! * wz) * inv - sx * B.legX, py = (bm[3]! * wx + bm[4]! * wy + bm[5]! * wz) * inv - (B.hip - hub), pz = (bm[6]! * wx + bm[7]! * wy + bm[8]! * wz) * inv - hz0;
    const splay = Math.atan2(px, Math.max(0.02, -py)), dn = Math.hypot(px, py), d = clamp(Math.hypot(dn, pz), Math.abs(U - D) + 0.004, U + D - 0.0015), phi = Math.atan2(pz, dn);
    const bend = Math.acos(clamp((U * U + d * d - D * D) / (2 * U * d), -1, 1)), out2 = Math.acos(clamp((D * D + d * d - U * U) / (2 * D * d), -1, 1)), g = fore ? 1 : -1;
    let up = phi + g * bend, lo = phi - g * out2, sp = splay; // (angles forward from straight down)
    // folded to lie on them; or hanging, in your arms
    const q = held ? 1 : hen ? 0 : fore ? foreD : hindD;
    if (q > 0) { const [fu, fl] = held ? (fore ? [0.55, -0.5] : [-0.35, 0.35]) : fore ? [1.25, -1.5] : [-0.95, 1.45]; up = lerp(up, fu!, q); lo = lerp(lo, fl!, q); sp = lerp(sp, held ? 0 : sx * 0.12, q); }
    const hip = child(base, sx * B.legX, B.hip - hub, hz0, mm(rz(sp), rx(-up))), L = sz > 0 ? P.fore : P.hind; emit(L[0], hip);
    const knee = child(hip, 0, -U, 0, rx(up - lo)); emit(L[1], knee);
    if (P.foot) { const tip = child(knee, 0, -D, 0, I), curl = held ? 0.9 : foot?.swing ? clamp(foot.up / B.lift, 0, 1) * 0.8 : 0; emit(P.foot, { m: mm(root.m, rx(curl)), t: tip.t }); }
  });
  return n;
}
const I: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
