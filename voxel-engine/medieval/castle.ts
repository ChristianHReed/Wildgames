/**
 * Aldermere Castle, on the hill over Millwath. The hill is cut straight down behind it; the jarl's hall runs into the
 * rock, a mead cellar is cut beside it, and a wall the giants built rings the yard from cliff to cliff, with its gate to
 * the east where the ramp comes up from the town. Inside are the kitchen and its garden, the barracks and the armoury
 * (all turf-roofed longhouses), a stable, and a yard to train in.
 *
 * Only the plan is here: what it is built of is giant.ts, jarlhall.ts and longhouse.ts, and what there is to do in it
 * castle-life.ts. The plan has its own way round (`ORIGIN`): +z out through the gate, +x to the north, the cliff at -z.
 */
import type { Placement } from "../voxelcore";
import { bench } from "../island/harbour";
import { well, vegRow } from "../island/chain/props";
import { Flats, KindList, inR, noise, rect, type P2, type Rect } from "../island/chain/kit";
import { hex } from "../farm/farm-scene";
import { noticeBoard } from "../game/jobdesk";
import { M, hitchingRail } from "./kit";
import { GATEWAY, RAMPART, beacon, crag, flagPole, giantGate, ladder, rampart } from "./giant";
import { CELLAR, HALL, jarlHall, meadCellar } from "./jarlhall";
import { longhouse } from "./longhouse";
import { brazier, leanTo, wallSteps } from "./masonry";
import { E, pad, paved, within, type Built, type Post } from "./plan";
import { PATHS, cobbles, roadColor } from "./town";
import { fitOut } from "./workshops";
import type { Site } from "./towns";

/** the middle of the castle's ground and the yard's height; how far the hill stands over the yard */
export const C = { x: -1058, z: 455 }, LEVEL = 19.2, CLIFF = 13;
export const ORIGIN: Post = { x: C.x + 4.3, z: C.z, yaw: E };
/** a point of the plan in the world, and a thing stood there facing `yaw` in the plan's way round */
export const d = (x: number, z: number): P2 => within(ORIGIN, x, z);
export const D = (x: number, z: number, yaw = 0): Post => { const [a, b] = d(x, z); return { x: a, z: b, yaw: ORIGIN.yaw + yaw }; };
/** a box of the plan, as ground (it stands along the world's axes) */
const area = (x0: number, z0: number, x1: number, z1: number): Rect => { const a = d(x0, z0), b = d(x1, z1); return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) }; };
const PI2 = Math.PI / 2;

/** where the hill is cut; the gate; how far out the side walls stand */
export const CUT = -24, GATE_Z = 27, SIDE = 31.5;
const YARD = area(-36, CUT, 36, 31.7), RAMP = { x0: C.x + 36, x1: C.x + 94, z: C.z };
export const HALL_AT = { ...D(0, -21), hx: HALL.hx, hz: HALL.hz }, GATE_AT = D(0, GATE_Z), STABLE_AT = D(-20, -17);
/** how far along the cliff the cellar is cut */
const CELLAR_X = -13;
export const CELLAR_AT = { ...D(CELLAR_X, CUT - CELLAR.D), hx: CELLAR.W, hz: CELLAR.D };
/** the longhouses round the yard */
export const ROOMS: Built[] = [
  { ...D(-23, 4, PI2), seed: 101, hx: 3.755, hz: 2.755, floors: 1, roof: "shingle", daub: M.plank, chimney: true, room: "kitchen", who: "Marjory", what: "The castle kitchen, on the south side of the yard" },
  { ...D(23, 8, -PI2), seed: 102, hx: 4.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.plank, sign: M.blue, room: "barracks", who: "Serjeant Oda", what: "The barracks, on the north side of the yard" },
  { ...D(19, -16), seed: 103, hx: 3.755, hz: 2.755, floors: 2, roof: "shingle", daub: M.plank, chimney: true, sign: M.iron, room: "armoury", who: "Ulric", what: "The armoury, under the cliff" },
];
/** steps up to the wall walk, on each side (they climb toward their own +x) */
export const FLIGHTS: Post[] = [D(-(SIDE - RAMPART.half - 0.02), -10, -PI2), D(SIDE - RAMPART.half - 0.02, -8, PI2)];
/** the ladders from the ends of the wall walk up to the hill's top, and the beacon up there */
export const LADDERS: readonly number[] = [-SIDE, SIDE];
export const BEACON_AT = D(-24, -29);
export const CWELL = d(-9, 11), CBOARD = D(8.5, 21.5, Math.PI), CRAIL = D(-18.5, -10, Math.PI), CSTANDS: Post[] = [D(-14.5, -6), D(-10.5, -6)];
export const HERBS = [[81, "cabbage", -24, 10.6], [82, "lettuce", -24, 14.4]] as const;
/** the first five are ones you can warm your hands at */
export const BRAZIERS: P2[] = [d(4.6, -6.6), d(-4.6, -6.6), d(-10.2, -22.4), d(-4.4, 23.4), d(4.4, 23.4), d(-6.6, 31), d(6.6, 31)];
/** flags on the wall's corners */
export const FLAGS: readonly Post[] = [D(-32.5, 14.4), D(32.5, 14.4), D(-20.5, 25.9), D(20.5, 25.9)];

/** the wall from the cliff to the gate: each straight run's ends, in the plan */
const HALF: readonly (readonly [number, number])[] = [[SIDE, CUT], [SIDE, 14], [20, 25], [GATEWAY.hx - 0.4, GATE_Z]];
export const RUNS = [1, -1].flatMap((side) => HALF.slice(1).map((b, i) => {
  const a = HALF[i]!, x0 = side * a[0], z0 = a[1], x1 = side * b[0], z1 = b[1], dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  let yaw = Math.atan2(-dz, dx); if (Math.sin(yaw) * mx + Math.cos(yaw) * mz < 0) yaw += Math.PI; // (its outside to the yard's outside)
  const over = i === 0 ? 0.5 : 0.7, shift = i === 0 ? over / 2 : 0; // (runs meet past their corners; the first stops at the cliff)
  return { at: D(mx + (shift * dx) / len, mz + (shift * dz) / len, yaw), len: len + over, seed: 601 + i + (side > 0 ? 0 : 3), lift: i % 2 ? 0.006 : 0 };
}));

const FOLD = [...ROOMS, HALL_AT, CELLAR_AT].map((o) => pad(o, 0.9));
const road = (pts: P2[], w: number) => PATHS.add(pts, w);
// up from Millwath's square, and the ways about the yard
road([[-784, 478], [-810, 478], [-860, 474], [-920, 462], [RAMP.x1, C.z], [RAMP.x0 - 6, C.z]], 1.8);
road([d(0, 26), d(0, 8), d(0, -5)], 1.6); road([d(0, 8), d(-10, 4), d(-19.5, 4)], 1.1); road([d(0, 8), d(10, 9), d(19.5, 8)], 1.1); road([d(0, -2), d(12, -6), d(19, -12.4)], 0.9); road([d(0, -4), d(-8, -12), d(-13, -23)], 0.9);

/** the middle of the yard, for the Spring Gathering; the rope is what the archers stand behind (feasts.ts) */
export const FAIR = { x: d(-3, 13)[0], z: d(-3, 13)[1], r: 2.9, gap: 1.9, at: { judge: [0.75, 0.66], stall: [-0.3, -0.95], food: [-1, -0.1], fiddler: [-0.6, 0.8] } as const, rope: [d(-13, 8), d(-13, 19)] as const };
/** the butts the archers shoot at, along the south wall, and the two posts to strike */
export const BUTTS: readonly P2[] = [d(-25, 11), d(-25, 14), d(-25, 17)], STRIKE: readonly P2[] = [d(-15, 21.5), d(-11.5, 22.5)];
export const FLATS = new Flats(40);
const packed = [hex("#a08a64"), hex("#96805c"), hex("#8f9a58"), hex("#aa9670")];
const INSIDE = area(-SIDE, CUT, SIDE, GATE_Z - 1), GREEN = area(-9, 2, 9, 19);
export const CASTLE: Site = {
  id: "aldermere", bounds: { x0: C.x - 92, z0: C.z - 84, x1: RAMP.x1 + 4, z1: C.z + 84 }, streets: rect(C.x, C.z, 40, 33), flats: FLATS,
  level(h) {
    // (the first flat a point is on has it: the cuts into the hill, then the yard, then the hill's top)
    FLATS.add(area(-8.4, CUT - 10.2, 8.4, CUT), LEVEL, 0);
    FLATS.add(area(CELLAR_X - CELLAR.W - 0.5, CUT - CELLAR.D * 2 - 0.5, CELLAR_X + CELLAR.W + 0.5, CUT), LEVEL, 0);
    FLATS.add(YARD, LEVEL, 0);
    FLATS.add(area(-38, CUT - 22, 38, CUT), LEVEL + CLIFF, 0);
    // the ramp: short level pieces, a step of the ground's grid between them
    const foot = h(RAMP.x1, RAMP.z), n = Math.round((LEVEL - foot) / 0.2), run = (RAMP.x1 - RAMP.x0) / n;
    for (let k = 1; k < n; k++) FLATS.add({ x0: RAMP.x0 + (k - 1) * run + 0.6, x1: RAMP.x0 + k * run + 0.6, z0: RAMP.z - 2.6, z1: RAMP.z + 2.6 }, LEVEL - k * 0.2, 0);
  },
  color(x, z, wide) {
    const c = roadColor(x, z, wide); if (c) return c;
    const p = paved(x, z, FOLD); if (p) return p;
    if (inR(x, z, GREEN)) return noise(x * 0.4, z * 0.4, 81) < 0.72 ? cobbles(x, z) : packed[0]!;
    if (inR(x, z, INSIDE)) return packed[Math.floor(noise(x * 0.3, z * 0.3, 83) * 3.99)]!;
    return null;
  },
  keeps: (x, z, m) => inR(x, z, YARD, m + 4) || inR(x, z, area(-38, CUT - 9, 38, CUT), m),
  kinds(h) {
    const K = new KindList(), at = (o: Post, dy = 0): Placement => ({ x: o.x, y: h(o.x, o.z) + dy, z: o.z, yaw: o.yaw, scale: 1 }), on = (o: Post, y = LEVEL): Placement => ({ x: o.x, y, z: o.z, yaw: o.yaw, scale: 1 });
    // the giants' wall and gate
    RUNS.forEach((w, i) => K.add(`giant-wall-${i}`, () => rampart(w.len, w.seed, w.lift), [on(w.at)]));
    K.add("giant-gate", () => giantGate(), [on(GATE_AT)]); K.add("wall-steps", () => wallSteps(), FLIGHTS.map((o) => on(o))); K.add("wall-flag", () => flagPole(), FLAGS.map((o) => on(o, LEVEL + RAMPART.walk)));
    // the cut face of the hill: across the back of the yard, and round the notch the hall stands in
    K.add("crag", () => crag(80, CLIFF, 781, { flat: LADDERS.map((x) => [x - 1.1, x + 1.1] as const), gap: [[-8.4, 8.4], ...LADDERS.map((x) => [x - 1.1, x + 1.1] as const)], open: [[CELLAR_X - CELLAR.W - 0.4, CELLAR_X + CELLAR.W + 0.4, CELLAR.up], [-8.4, 8.4, CLIFF]] }), [on(D(0, CUT))]);
    K.add("crag-back", () => crag(16.8, CLIFF, 783, { flat: [[-9, 9]] }), [on(D(0, CUT - 10))]);
    K.add("crag-side", () => crag(10, CLIFF, 785, { flat: [[-6, 6]] }), [on(D(-8.4, CUT - 5, PI2)), on(D(8.4, CUT - 5, -PI2))]);
    K.add("cliff-ladder", () => ladder(CLIFF - RAMPART.walk), LADDERS.map((x) => on(D(x, CUT + 0.45), LEVEL + RAMPART.walk)));
    K.add("beacon", () => beacon(), [on(BEACON_AT, LEVEL + CLIFF)]);
    // the hall, the cellar, the longhouses, the stable
    K.add("jarl-hall", () => jarlHall(), [on(HALL_AT)]); K.add("mead-cellar", () => meadCellar(CLIFF), [on(CELLAR_AT)]); K.add("castle-stable", () => leanTo(), [at(STABLE_AT)]);
    ROOMS.forEach((o, i) => { K.add(`castle-house-${i}`, () => longhouse(o), [at(o)]); K.add(`castle-room-${i}`, () => fitOut(o.room, o), [at(o)]); });
    // the yard
    K.add("notice-board", () => noticeBoard(), [at(CBOARD)]); K.add("well", () => well(33), [at({ x: CWELL[0], z: CWELL[1], yaw: 0 })]); K.add("hitching-rail", () => hitchingRail(), [at(CRAIL)]);
    K.add("brazier", () => brazier(), BRAZIERS.map(([x, z]) => at({ x, z, yaw: 0 })));
    K.add("bench", () => bench(), [at(D(-13, 1, PI2)), at(D(13, 19, Math.PI)), at(D(12, -9, -PI2))]);
    for (const [n, kind, x, z] of HERBS) K.add(`veg-${kind}`, () => vegRow(n, kind), [0, 1, 2].map((k) => at(D(x, z + k))));
    return K.list;
  },
};
