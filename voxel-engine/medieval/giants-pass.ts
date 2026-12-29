/**
 * The giants' pass, in the mountain wall at the far east of the realm: a road over the open country from Lakeby's east
 * road, a gate of standing stones where the cliff comes down to it, and the shelf of level ground behind, under the wall,
 * where the giants who will talk to you live: a trader under a roof of one stone, the levers they lift with, the trough
 * they eat from, their fire. Above that, up a path past the toll stone, is the frost giants' own ground, with the iron in
 * the cliff and what they have hoarded. Those two hurt you, and only up there.
 *
 * Only the plan is here, and what it is built of; the giants themselves are jotun.ts, and what they do giants-pass-life.ts.
 */
import type { Placement } from "../voxelcore";
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { glow } from "../farm/fittings";
import { Flats, KindList, inR, noise, rect, type P2, type Rect } from "../island/chain/kit";
import { CRAG, boulder } from "./giant";
import { M, built, pick, type RGB } from "./kit";
import { CARVE, beam, carving } from "./longhouse";
import { within, type Post } from "./plan";
import { PATHS, roadColor } from "./town";
import type { Site } from "./towns";

type V3 = [number, number, number];
const PI2 = Math.PI / 2;
/** the giants' shelf (the moot) and how high it lies; the frost giants' ground, and how high; and where they will hurt you */
export const MOOT: Rect = { x0: 1307, z0: -63, x1: 1348, z1: -45 }, MOOT_Y = 60, RIME: Rect = { x0: 1350, z0: -21, x1: 1377, z1: 3 }, RIME_Y = 68.4, THEIRS: Rect = { x0: 1348, z0: -25, x1: 1379.5, z1: 5 };
/** the ramp up from the open country: its foot and its top */
const RAMP = { x0: 1297, z0: -95, y0: 54.6, x1: 1313, z1: -65.6 }, RAMP_YAW = Math.atan2(RAMP.x1 - RAMP.x0, RAMP.z1 - RAMP.z0);
const up = (k: number): P2 => [RAMP.x0 + (RAMP.x1 - RAMP.x0) * k, RAMP.z0 + (RAMP.z1 - RAMP.z0) * k];

/** the gate stands across the ramp, its carved side to the open country */
export const GATE_AT: Post = { x: up(0.58)[0], z: up(0.58)[1], yaw: RAMP_YAW + Math.PI }, GATE_Y = 54.6 + 0.58 * (MOOT_Y - 54.6);
export const SHELTER_AT: Post = { x: 1330, z: -59, yaw: 0 }, FIRE_AT: P2 = [1319.5, -56.5];
/** the trough lies along x; the giant eats from its east end, you from its west */
export const TROUGH_AT: Post = { x: 1318, z: -48.4, yaw: 0 }, TROUGH = { half: 3.6, top: 0.95 };
/** the two levers: yours, and beside it theirs, `big` times as big; each is held down at its -x end */
export const LEVERS: readonly (Post & { big: number })[] = [{ x: 1335, z: -52, yaw: 0, big: 1 }, { x: 1337, z: -47.6, yaw: 0, big: 1.9 }];
export const LEVER = { arm: 2.7, far: 1.7, pivot: 0.92, stone: 0.62 };
export const GLOVE_AT: Post = { x: 1310.4, z: -51.6, yaw: 0.25 }, GLOVE = { hx: 1.5, back: -2.2, front: 2.1 };
export const HORN_AT: Post = { x: 1343.6, z: -58.2, yaw: -0.5 };
/** the way up to the frost giants, and what stands on it: the toll stone, and the two stones that mark their ground */
const WAY: readonly P2[] = [[1346, -52], [1354, -48], [1361, -42], [1367, -37], [1371.6, -31], [1373, -25], [1372, -21.8]];
export const TOLL_AT: Post = { x: 1364.4, z: -34.6, yaw: 0.9 }, MARKS: readonly Post[] = [{ x: 1369.4, z: -26.6, yaw: 0.1 }, { x: 1376.6, z: -25.4, yaw: -0.1 }];
export const SEAMS: readonly Post[] = [{ x: 1376.4, z: -15.6, yaw: -PI2 }, { x: 1376.6, z: -8.6, yaw: -PI2 - 0.15 }, { x: 1376.2, z: -1.2, yaw: -PI2 + 0.2 }];
export const HOARD_AT: Post = { x: 1355, z: -2.4, yaw: 1.1 }, BONFIRE_AT: P2 = [1362, -9];

/** the road there, from the end of Lakeby's */
const ROAD: readonly P2[] = [[330, -60], [337, -95], [342, -132], [366, -166], [392, -180], [430, -187], [468, -195], [510, -196], [552, -214], [604, -246], [664, -272], [726, -302], [796, -316], [852, -318], [886, -318], [928, -300], [992, -276], [1040, -250], [1072, -228], [1108, -196], [1138, -174], [1172, -160], [1200, -142], [1240, -128], [1274, -112], up(-0.04)];
/** the race runs from the stone before the gate to the one with a flag on it, down the road, and back */
export const RACE: readonly P2[] = [up(-0.04), [1274, -112], [1240, -128], [1200, -142], [1172, -160], [1138, -174], [1108, -196]];
export const START_AT: Post = { x: 1291.4, z: -99.4, yaw: 0 }, TURN_AT: Post = { x: 1104.6, z: -200.4, yaw: 0.7 };
PATHS.add([...ROAD], 1.8); PATHS.add([up(-0.04), up(0.5), up(1), [1314.6, -60.6], [1315.4, -53.4], [1324, -52.8], [1338, -54.6], ...WAY], 1.6);

/** level ground among cliffs: beside it the rock is cut or banked up steeply and is soon as wild as it was, with none of a town's long green slopes */
class Shelves extends Flats {
  constructor(private far: number) { super(far); }
  override clamp(x: number, z: number, h: number) {
    const f = this.on(x, z); if (f) return f.y;
    let best = Infinity, y = 0;
    for (const g of this.list) { const d = Math.max(g.r.x0 - x, x - g.r.x1, 0) + Math.max(g.r.z0 - z, z - g.r.z1, 0) - g.m; if (d < best) { best = d; y = g.y; } }
    return best > this.far ? h : Math.max(y - best * 1.5 - 0.05, Math.min(y + best * 3 + 0.05, h));
  }
}
export const FLATS = new Shelves(11);
/** how high the way up to the frost giants is at each of its points */
const WAY_Y = [60, 60.6, 61.4, 62.8, 65.2, 67.3, 68.3];
const earth = [hex("#8a7a58"), hex("#7d6e50"), hex("#96885f"), hex("#857a5c")], frost = [hex("#dfe6ee"), hex("#cfdcea"), hex("#eef2f6")], rock = [hex("#777788"), hex("#888899"), hex("#666677")];
const near = (x: number, z: number, p: readonly [number, number], r: number) => Math.hypot(x - p[0], z - p[1]) < r;
/** it is snow underfoot on the frost giants' ground, trodden to rock where they walk */
const rimeColor = (x: number, z: number): RGB => (noise(x * 0.16, z * 0.16, 881) < 0.34 || near(x, z, BONFIRE_AT, 2.6) ? rock[Math.floor(noise(x * 0.7, z * 0.7, 882) * 2.99)]! : frost[Math.floor(noise(x * 0.4, z * 0.4, 883) * 2.99)]!);
export const GIANTS_PASS: Site = {
  id: "giants-pass", wild: true, craggy: true, bounds: { x0: 1284, z0: -106, x1: 1386, z1: 12 }, streets: rect(1327, -54, 0, 0), flats: FLATS,
  level() {
    FLATS.add(MOOT, MOOT_Y, 0.6); FLATS.add(RIME, RIME_Y, 0.6);
    // the ramp: short level pieces, a step of the ground's grid between them
    const n = Math.round((MOOT_Y - RAMP.y0) / 0.2), run = (RAMP.z1 - RAMP.z0) / n;
    for (let k = 0; k < n; k++) { const [x, z] = up((k + 0.5) / n); FLATS.add({ x0: x - 3.4, x1: x + 3.4, z0: z - run / 2, z1: z + run / 2 }, RAMP.y0 + k * 0.2, 0); }
    FLATS.add({ x0: TOLL_AT.x - 1.6, x1: TOLL_AT.x + 1.6, z0: TOLL_AT.z - 1.5, z1: TOLL_AT.z + 1.5 }, 62.6, 0);
    // the way up, the same: half a metre or so at a time
    for (let i = 1; i < WAY.length; i++) { const a = WAY[i - 1]!, b = WAY[i]!, m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.55);
      for (let k = 0; k < m; k++) { const t = (k + 0.5) / m, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; FLATS.add({ x0: x - 1.7, x1: x + 1.7, z0: z - 1.7, z1: z + 1.7 }, WAY_Y[i - 1]! + (WAY_Y[i]! - WAY_Y[i - 1]!) * t, 0); } }
  },
  color(x, z, wide) {
    if (inR(x, z, THEIRS)) return rimeColor(x, z);
    const c = roadColor(x, z, wide); if (c) return c;
    return inR(x, z, MOOT, -0.6) && noise(x * 0.12, z * 0.12, 880) < 0.72 ? earth[Math.floor(noise(x * 0.35, z * 0.35, 884) * 3.99)]! : null;
  },
  keeps: (x, z, m) => inR(x, z, MOOT, m + 1) || inR(x, z, THEIRS, m) || [START_AT, TOLL_AT].some((o) => Math.hypot(o.x - x, o.z - z) < m + 2.5),
  kinds(h) {
    const K = new KindList(), at = (o: Post, dy = 0): Placement => ({ x: o.x, y: h(o.x, o.z) + dy, z: o.z, yaw: o.yaw, scale: 1 }), on = (o: Post, y: number): Placement => ({ x: o.x, y, z: o.z, yaw: o.yaw, scale: 1 }), spot = ([x, z]: P2, yaw = 0) => ({ x, z, yaw });
    K.add("pass-gate", () => passGate(), [on(GATE_AT, GATE_Y)]);
    K.add("giant-shelter", () => shelter(), [on(SHELTER_AT, MOOT_Y)]); K.add("giant-fire", () => giantFire(true), [on(spot(FIRE_AT), MOOT_Y)]);
    K.add("giant-trough", () => trough(), [on(TROUGH_AT, MOOT_Y)]); LEVERS.forEach((o) => K.add(`lever-rest-${o.big}`, () => leverRest(o.big), [on(o, MOOT_Y)]));
    K.add("giant-glove", () => glove(), [on(GLOVE_AT, MOOT_Y)]); K.add("echo-horn", () => echoHorn(), [on(HORN_AT, MOOT_Y)]);
    K.add("toll-stone", () => tollStone(), [at(TOLL_AT)]); MARKS.forEach((o, i) => K.add(`frost-mark-${i}`, () => frostMark(911 + i), [at(o)]));
    SEAMS.forEach((o, i) => K.add(`iron-seam-${i}`, () => seam(921 + i), [on(o, RIME_Y)]));
    K.add("giant-hoard", () => hoardBox(), [on(HOARD_AT, RIME_Y)]); K.add("frost-fire", () => giantFire(false), [on(spot(BONFIRE_AT), RIME_Y)]);
    K.add("race-start", () => raceStone(false), [at(START_AT)]); K.add("race-turn", () => raceStone(true), [at(TURN_AT)]);
    return K.list;
  },
};
/** a point in one of these things' own space, in the world */
export const by = (o: Post, x: number, z: number): P2 => within(o, x, z);

// ───────────────────────── what stands there ─────────────────────────
const STONE: readonly RGB[] = [M.stone, M.stoneB, M.stoneD, ...CRAG], ICE: readonly RGB[] = [hex("#b7d0e0"), hex("#d5e6ef"), hex("#94b6cc")], RUST: readonly RGB[] = [hex("#9a4a26"), hex("#b65c2c"), hex("#7c3a20")], HIDE = hex("#7a5434"), HIDED = hex("#5c3e27"), FUR = [hex("#cdbf9f"), hex("#b3a27f"), hex("#ddd2b8")] as const;
const EMBER = glow(hex("#ff9a3c")), EMBERB = glow(hex("#ffcf6a"));
/** half the way through the gate, and how high that is: a giant goes through upright */
export const PASS_GATE = { way: 2.5, arch: 8.0 };
/** two standing stones to a side, one across them, and wedges at their feet */
export function passGate(): Part[] {
  const r = rng(901), t = new Tris(2, true), { way, arch } = PASS_GATE;
  for (const e of [-1, 1]) {
    boulder(t, [e * (way + 1.15), arch / 2 - 1.2, 0], 1.12, arch / 2 + 1.2, 1.0, r, M.stoneB, 0.012);
    carving(t, [e * (way + 1.15), 0.8, 1.05], [e * (way + 1.15), arch - 1.0, 1.05], 0.9, [0, 0, 1], M.stoneC, CARVE.gold);
    for (const [x, y, z, a] of [[2.1, 0, 0.5, 0.75], [1.4, -0.1, -1.2, 0.8], [0.5, -0.2, 1.3, 0.5], [2.0, 0.9, -0.3, 0.5]] as const) boulder(t, [e * (way + x), y, z], a, 0.75, a * 0.8, r, pick(r, STONE), 0.4);
  }
  boulder(t, [0, arch + 0.75, 0], way + 2.7, 0.78, 1.2, r, M.stone, 0.006);
  carving(t, [-3.6, arch + 0.75, 1.24], [3.6, arch + 0.75, 1.24], 0.8, [0, 0, 1], M.stoneC, CARVE.gold);
  boulder(t, [0.2, arch + 2.0, 0], 1.7, 0.5, 0.95, r, M.stoneD, 0.04);
  return built(t);
}
/** a roof of one great slab on four stones, a slab at its back, and before it the low one the trader lays goods out on, at your height */
export const COUNTER = { z: 3.6, hx: 2.7, hz: 0.55, top: 0.95 };
export function shelter(): Part[] {
  const r = rng(903), t = new Tris(2, true), H = 8.2;
  for (const [x, z] of [[-4.1, 2.0], [4.1, 2.1], [-4.0, -2.2], [4.0, -2.2]] as const) boulder(t, [x, H / 2 - 0.7, z], 0.85, H / 2 + 0.7, 0.8, r, pick(r, STONE), 0.02);
  for (const [x, w] of [[-1.7, 1.5], [1.6, 1.6]] as const) boulder(t, [x, H / 2 - 0.7, -2.7], w, H / 2 + 0.7, 0.4, r, pick(r, STONE), 0.015);
  boulder(t, [0, H + 0.5, -0.1], 5.4, 0.55, 3.5, r, M.stoneB, 0.012);
  for (let k = 0; k < 16; k++) { const x = (r() - 0.5) * 9, z = (r() - 0.5) * 5.6; boulder(t, [x, H + 1.06, z], 0.5 + r() * 0.7, 0.09, 0.4 + r() * 0.5, r, pick(r, [hex("#5f7a38"), hex("#6f8a40"), hex("#4f6a32")]), 0.06); }
  const C = COUNTER; for (const x of [-C.hx + 0.5, 0, C.hx - 0.5]) boulder(t, [x, 0.3, C.z], 0.42, 0.42, 0.42, r, pick(r, STONE), 0.05);
  boulder(t, [0, C.top - 0.14, C.z], C.hx, 0.14, C.hz, r, M.stoneA, 0);
  // a pole across the front stones with a row of skins to dry on it
  t.cylinder("x", 0, 6.7, 2.95, 0.11, 9.0, 7, M.oak); for (const e of [-1, 1]) t.box(e * 4.1 - 0.14, 6.45, 2.75, e * 4.1 + 0.14, 6.6, 3.1, M.oakB);
  for (const [x, w, l, c] of [[-3.0, 0.7, 1.7, HIDE], [3.0, 0.75, 1.9, HIDED]] as const) { t.box(x - w, 6.7 - l * 0.7, 2.99, x + w, 6.78, 3.07, c); t.box(x - w * 0.7, 6.7 - l, 3.0, x + w * 0.7, 6.7 - l * 0.7, 3.06, c); }
  return built(t);
}
/** logs burning in a ring of stones; `kettle`: a cauldron over it on three poles, low enough for you to cook at */
export function giantFire(kettle: boolean): Part[] {
  const r = rng(kettle ? 905 : 906), t = new Tris(2, true);
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; boulder(t, [Math.cos(a) * 1.55, 0.12, Math.sin(a) * 1.55], 0.42, 0.3, 0.32, r, pick(r, CRAG), 0.3); }
  for (let k = 0; k < 6; k++) { const a = k * 1.05; t.tube([Math.cos(a) * 1.15, 0.12, Math.sin(a) * 1.15], [Math.cos(a) * 0.1, 0.6, Math.sin(a) * 0.1], 0.14, 0.11, 7, k % 2 ? M.oak : hex("#2f2620")); }
  for (let k = 0; k < 10; k++) t.cone(Math.cos(k * 2.4) * 0.5 * r(), 0.3, Math.sin(k * 2.4) * 0.5 * r(), 0.24, 0.5 + r() * (kettle ? 0.4 : 0.9), 5, k % 2 ? EMBER : EMBERB);
  if (kettle) {
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; t.tube([Math.cos(a) * 2.3, -0.1, Math.sin(a) * 2.3], [Math.cos(a) * -0.22, 4.3, Math.sin(a) * -0.22], 0.12, 0.08, 6, M.oakC); }
    t.cylinder("y", 0, 4.05, 0, 0.2, 0.22, 8, M.oakB); t.cylinder("y", 0, 2.95, 0, 0.035, 2.1, 5, M.iron); // (bound at the top, and the chain down)
    const P: readonly (readonly [number, number])[] = [[1.05, 0.35], [1.16, 0.72], [1.42, 0.8], [1.72, 0.74], [1.8, 0.8]];
    for (let j = 0; j + 1 < P.length; j++) t.tube([0, P[j]![0], 0], [0, P[j + 1]![0], 0], P[j]![1], P[j + 1]![1], 12, j === 3 ? hex("#5c6068") : M.iron);
    t.cylinder("y", 0, 1.76, 0, 0.7, 0.1, 12, hex("#8a5a2e")); t.box(-0.76, 1.8, -0.03, 0.76, 1.95, 0.03, M.iron);
  }
  return built(t, { lights: [{ p: [0, 2.4, 0], box: [-9, -1, -9, 9, 7, 9], k: 3.6, night: true, rgb: [1, 0.6, 0.25] }] });
}
/** half a great log, hollowed, on three stones: what is in it to eat is drawn by the life file */
export function trough(): Part[] {
  const r = rng(907), t = new Tris(2, true), L = TROUGH.half, Y = TROUGH.top;
  for (const x of [-L + 0.8, 0, L - 0.8]) boulder(t, [x, 0.12, 0], 0.5, 0.36, 0.62, r, pick(r, STONE), 0.08);
  t.box(-L, 0.42, -0.62, L, 0.62, 0.62, M.oakC); for (const e of [-1, 1]) { t.box(-L, 0.55, e * 0.62 - 0.1, L, Y, e * 0.62 + 0.1, M.oak); t.box(e * L - 0.12, 0.5, -0.62, e * L + 0.12, Y, 0.62, M.oakB); }
  for (const x of [-1.8, 1.8]) for (const e of [-1, 1]) t.box(x - 0.07, 0.42, e * 0.73 - 0.02, x + 0.07, Y + 0.02, e * 0.73 + 0.02, M.iron);
  return built(t);
}
/** what a lever turns on, and the stone its far end lies on between lifts */
export function leverRest(big: number): Part[] {
  const r = rng(908), t = new Tris(2, true), b = big, P = LEVER.pivot * b;
  boulder(t, [0, P * 0.42, 0], 0.55 * b, P * 0.58 - 0.07, 0.5 * b, r, M.stoneB, 0.04);
  for (const e of [-1, 1]) boulder(t, [0, P * 0.5, e * 0.42 * b], 0.26 * b, P * 0.72, 0.16 * b, r, pick(r, STONE), 0.05); // (cheeks, so the log can't roll off)
  boulder(t, [LEVER.far * b, 0.05, 0], 0.62 * b, 0.14, 0.62 * b, r, M.stoneD, 0.04);
  return built(t);
}
/** a glove one of the old giants dropped, big enough to sleep in: its cuff is the door (+z), its fingers lie out behind */
export function glove(): Part[] {
  const t = new Tris(2, true), { hx, back, front } = GLOVE, N = 9, H = 2.7;
  const ring = (z: number, k: number) => Array.from({ length: N + 1 }, (_, i): V3 => { const a = Math.PI * (1 - i / N), s = Math.sin(a); return [Math.cos(a) * hx * k * (1 + 0.1 * s), s ** 0.72 * H * k, z]; });
  // the palm and the back of the hand: panels of hide over an arch, thick, sewn along the seams
  const Z = [front, 1.0, -0.2, -1.4, back], S = [1.04, 0.96, 1.0, 0.97, 0.8];
  for (let j = 0; j + 1 < Z.length; j++) { const a = ring(Z[j]!, S[j]!), b = ring(Z[j + 1]!, S[j + 1]!);
    for (let i = 0; i < N; i++) {
      const c = [0, 1, 2].map((q) => (a[i]![q]! + a[i + 1]![q]! + b[i]![q]! + b[i + 1]![q]!) / 4) as V3, u = a[i + 1]!.map((v, q) => v - a[i]![q]!), l = Math.hypot(...u), ux: V3 = [u[0]! / l, u[1]! / l, 0], n: V3 = [-ux[1], ux[0], 0];
      t.obox(c, ux, [0, 0, 1], n, [l / 2 + 0.05, Math.abs(Z[j]! - Z[j + 1]!) / 2 + 0.04, 0.08], (i + j) % 3 ? HIDE : HIDED);
    } }
  t.box(-hx - 0.05, -0.12, back, hx + 0.05, 0.05, front, HIDED); t.box(-hx * 0.8, -0.05, back - 0.1, hx * 0.8, H * 0.76, back + 0.08, HIDED);
  // the cuff: fur all round the mouth
  for (const [dz, k] of [[0.02, 1.07], [0.26, 1.1]] as const) { const C = ring(front + dz, k); for (let i = 0; i < N; i++) t.tube([C[i]![0], Math.max(0.1, C[i]![1]), C[i]![2]], [C[i + 1]![0], Math.max(0.1, C[i + 1]![1]), C[i + 1]![2]], 0.2, 0.2, 7, FUR[(i + (dz > 0.1 ? 1 : 0)) % 3]!); }
  // four fingers and a thumb, stuffed with what the wind has blown into them
  for (const [x, len, k] of [[-1.0, 1.7, 0.36], [-0.34, 2.1, 0.4], [0.36, 2.0, 0.4], [1.02, 1.4, 0.34]] as const) { t.tube([x, 0.42, back + 0.15], [x * 1.12, 0.36, back - len * 0.6], k + 0.05, k, 8, HIDE); t.tube([x * 1.12, 0.36, back - len * 0.6], [x * 1.18, 0.24, back - len], k, k * 0.55, 8, HIDED); }
  t.tube([hx * 0.85, 0.5, -0.2], [hx + 0.95, 0.4, -1.0], 0.42, 0.36, 8, HIDE); t.tube([hx + 0.95, 0.4, -1.0], [hx + 1.25, 0.26, -1.75], 0.36, 0.2, 8, HIDED);
  // a bed in it: moss with a fleece over it
  t.box(-0.62, 0.04, -2.0, 0.62, 0.3, 0.1, hex("#6f8a40")); t.box(-0.58, 0.3, -1.96, 0.58, 0.44, 0.06, FUR[0]); t.box(-0.4, 0.44, -1.92, 0.4, 0.56, -1.5, FUR[2]);
  return built(t);
}
/** a horn from no beast you know, slung between two posts, its small end at your height */
export function echoHorn(): Part[] {
  const t = new Tris(2, true), H = [[-1.35, 1.42, 0.05], [-0.8, 1.4, 0.09], [-0.1, 1.55, 0.17], [0.6, 1.95, 0.29], [1.15, 2.6, 0.43], [1.4, 3.2, 0.58]] as const;
  for (let i = 0; i + 1 < H.length; i++) { const a = H[i]!, b = H[i + 1]!; t.tube([a[0], a[1], 0], [b[0], b[1], 0], a[2], b[2], 10, i % 2 ? hex("#d9cba6") : hex("#c4b083")); }
  t.tube([1.38, 3.14, 0], [1.44, 3.3, 0], 0.61, 0.62, 10, CARVE.gold); t.tube([-0.14, 1.53, 0], [0.04, 1.6, 0], 0.2, 0.22, 10, CARVE.gold); t.tube([-1.37, 1.42, 0], [-1.27, 1.42, 0], 0.07, 0.07, 8, CARVE.gold);
  for (const [x, y, w] of [[-0.5, 1.4, 0.16], [0.95, 2.1, 0.4]] as const) { for (const e of [-1, 1]) beam(t, [x, -0.3, e * (w + 0.45)], [x, y + 0.75, -e * 0.12], 0.13, 0.13, e > 0 ? M.oak : M.oakC); beam(t, [x, y - w * 0.4, -w - 0.3], [x, y - w * 0.4, w + 0.3], 0.1, 0.1, M.oakB); }
  return built(t);
}
/** a flat stone with a hollow in the top, for what is left for the frost giants */
export function tollStone(): Part[] {
  const r = rng(913), t = new Tris(2, true);
  boulder(t, [0, 0.3, 0], 0.95, 0.55, 0.8, r, M.stoneB, 0.03); for (const [x, z, a, b] of [[0, 0.62, 0.9, 0.14], [0, -0.62, 0.9, 0.14], [0.78, 0, 0.14, 0.5], [-0.78, 0, 0.14, 0.5]] as const) t.box(x - a, 0.8, z - b, x + a, 0.98, z + b, M.stoneA);
  carving(t, [-0.6, 0.45, 0.81], [0.6, 0.45, 0.81], 0.4, [0, 0, 1], M.stoneC, CARVE.gold);
  for (const [x, z] of [[1.3, 0.3], [-1.25, -0.4]] as const) boulder(t, [x, 0.1, z], 0.4, 0.35, 0.35, r, pick(r, STONE), 0.4);
  return built(t);
}
/** a tall stone cased in ice: past this you are on their ground */
export function frostMark(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true);
  boulder(t, [0, 1.6, 0], 0.55, 2.4, 0.42, r, CRAG[3]!, 0.08); boulder(t, [0, 3.75, 0], 0.62, 0.35, 0.5, r, ICE[1]!, 0.12);
  for (let k = 0; k < 9; k++) { const a = k * 2.3, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.42; t.tube([x, 3.7, z], [x * 1.05, 3.7 - 0.6 - r() * 0.9, z * 1.05], 0.12, 0.01, 5, pick(r, ICE)); }
  for (let k = 0; k < 6; k++) { const a = k * 1.05; boulder(t, [Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.65], 0.34, 0.3, 0.28, r, pick(r, [...ICE, CRAG[0]!]), 0.6); }
  return built(t);
}
/** iron in the foot of the cliff: rust-red rock in grey, with lumps of it broken off below */
export function seam(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true);
  for (let k = 0; k < 4; k++) boulder(t, [-1.6 + k * 1.07, 0.9 + r() * 0.5, -0.4], 0.72, 1.5 + r() * 0.5, 0.75, r, pick(r, CRAG), 0.2);
  for (let k = 0; k < 6; k++) boulder(t, [-1.5 + k * 0.6, 0.75 + Math.sin(k + seed) * 0.35 + k * 0.08, 0.32], 0.36, 0.2, 0.24, r, RUST[k % 3]!, 0.4);
  for (let k = 0; k < 6; k++) boulder(t, [-1.4 + r() * 2.8, 0.1, 0.75 + r() * 0.5], 0.2, 0.16, 0.17, r, k % 2 ? RUST[1]! : CRAG[k % 5]!, 0.8);
  return built(t);
}
/** the giants' box, made of a split trunk bound with iron: their lunch box, but a chest to you (its lid is drawn by the life file) */
export const HOARD = { hx: 1.15, hz: 0.6, top: 0.92 };
export function hoardBox(): Part[] {
  const t = new Tris(2, true), { hx, hz, top } = HOARD;
  t.box(-hx, 0, -hz, hx, 0.14, hz, M.oakB); for (const e of [-1, 1]) { t.box(-hx, 0.1, e * hz - 0.07, hx, top, e * hz + 0.07, M.oak); t.box(e * hx - 0.07, 0.1, -hz, e * hx + 0.07, top, hz, M.oakC); }
  for (const x of [-0.75, 0.75]) for (const e of [-1, 1]) t.box(x - 0.08, 0, e * (hz + 0.07) - 0.02, x + 0.08, top, e * (hz + 0.07) + 0.02, M.iron);
  t.box(-hx + 0.08, 0.14, -hz + 0.08, hx - 0.08, 0.5, hz - 0.08, hex("#6b4b30")); for (let k = 0; k < 22; k++) t.cylinder("y", Math.cos(k * 2.4) * 0.9 * ((k % 7) / 7), 0.5 + (k % 3) * 0.015, Math.sin(k * 2.4) * 0.4 * ((k % 5) / 5), 0.09, 0.05, 8, M.gold);
  return built(t);
}
/** a cairn beside the road that the race starts from, or (with a flag on it) turns round */
export function raceStone(flag: boolean): Part[] {
  const r = rng(flag ? 931 : 930), t = new Tris(2, true);
  for (let k = 0; k < 5; k++) boulder(t, [0, 0.25 + k * 0.5, 0], 0.95 - k * 0.15, 0.29, 0.9 - k * 0.15, r, pick(r, STONE), 0.16);
  if (flag) { t.cylinder("y", 0, 4.4, 0, 0.07, 4.0, 6, M.oak); for (let k = 0; k < 5; k++) t.box(0.05 + k * 0.36, 5.1 + k * 0.08, -0.02 + Math.sin(k * 1.6) * 0.03, 0.07 + (k + 1) * 0.36, 6.3 - k * 0.1, 0.02 + Math.sin(k * 1.6) * 0.03, k % 2 ? CARVE.red : M.cream); }
  else boulder(t, [0, 2.75, 0], 0.5, 0.2, 0.42, r, M.stoneC, 0.05);
  return built(t);
}
