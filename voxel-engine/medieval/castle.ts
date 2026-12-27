/**
 * Aldermere Castle, on the hill over Millwath: a curtain wall you can walk all the way round, with a round tower on
 * each corner and a gatehouse to the east, where a ramp comes up from the town. Inside it, a keep of four storeys, the great
 * hall, the kitchen, the barracks and the armoury, a stable, and a yard to train in.
 *
 * Only the plan is here, in metres from the middle of the yard (`C`; x east, z south): what it is built of is masonry.ts,
 * and what there is to do in it castle-life.ts.
 */
import type { Kind } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import { bench } from "../island/harbour";
import { well, vegRow } from "../island/chain/props";
import { Flats, KindList, inR, noise, rect, type P2, type Rect, type RGB } from "../island/chain/kit";
import { hex } from "../farm/farm-scene";
import { noticeBoard } from "../game/jobdesk";
import { M, hitchingRail, townHouse } from "./kit";
import { GATE, HALL, KEEP, WALL, brazier, curtain, drumTower, gatehouse, greatHall, keep, leanTo, wallSteps } from "./masonry";
import { E, N, S, W, pad, paved, type Built, type Post } from "./plan";
import { PATHS, cobbles, roadColor } from "./town";
import { fitOut } from "./workshops";
import type { Site } from "./towns";

export const C = { x: -1058, z: 455 }, LEVEL = 19.2;
/** a point of the plan in the world */
export const c = (x: number, z: number): P2 => [C.x + x, C.z + z];
const post = (x: number, z: number, yaw: number): Post => ({ x: C.x + x, z: C.z + z, yaw });
/** the wall's middle line: half its length east to west, and north to south */
export const TX = 31.3, TZ = 26.8;

const YARD = rect(C.x, C.z, 36, 31), RAMP = { x0: C.x + 36, x1: C.x + 94, z: C.z };
/** the houses along the walls */
export const ROOMS: Built[] = [
  { ...post(-4, 19.4, S), seed: 101, hx: 3.755, hz: 2.755, floors: 1, roof: "slate", daub: M.daubD, chimney: true, room: "kitchen", who: "Marjory", what: "The castle kitchen, by the great hall" },
  { ...post(10, 19.4, S), seed: 102, hx: 4.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daubC, sign: M.blue, room: "barracks", who: "Serjeant Oda", what: "The barracks, on the south wall" },
  { ...post(8, -19.4, N), seed: 103, hx: 3.755, hz: 2.755, floors: 2, roof: "slate", daub: M.daubB, chimney: true, sign: M.iron, room: "armoury", who: "Ulric", what: "The armoury, on the north wall" },
];
export const KEEP_AT = { ...post(-21, -14, E), hx: KEEP.hx, hz: KEEP.hz }, HALL_AT = { ...post(-20, 10, E), hx: HALL.hx, hz: HALL.hz }, GATE_AT = post(TX, 0, E), STABLE_AT = post(21, -19, N);
/** each corner's tower: walls meet it from its own +x and +z */
export const TOWERS: Post[] = [post(-TX, -TZ, N), post(-TX, TZ, E), post(TX, TZ, S), post(TX, -TZ, W)];
/** steps up to the wall walk */
export const FLIGHTS: Post[] = [post(-6, -TZ + WALL.half + 0.08, S), post(22, TZ - WALL.half - 0.08, N)];
export const CWELL = c(2, 6), CBOARD = post(24.5, -4.6, N), CRAIL = post(16, -13.2, S), CSTANDS: Post[] = [post(12, -6.4, E), post(12, -10, E)];
export const HERBS = [[81, "cabbage", -4, -8], [82, "lettuce", -10, -20.5]] as const;
const BRAZIERS: P2[] = [c(24.6, 4.2), c(39, -4.4), c(39, 4.4), c(-13.6, -10.2), c(-13.6, -17.8), c(-10, 6.6), c(-10, 13.4)];
const FOLD = [...ROOMS, KEEP_AT, HALL_AT].map((o) => pad(o, 0.9));

const road = (pts: P2[], w: number) => PATHS.add(pts, w);
// up from Millwath's square, and the ways about the yard
road([[-784, 478], [-810, 478], [-860, 474], [-920, 462], [RAMP.x1, C.z], [RAMP.x0 - 6, C.z]], 1.8);
road([c(30, 0), c(8, 0), c(-6, -2), c(-15, -12)], 1.5); road([c(-6, -2), c(-10, 6), c(-11.6, 10)], 1.1); road([c(2, 0), c(2, 12), c(8, 15.6)], 0.9); road([c(8, 0), c(9, -8), c(8, -15.6)], 0.9);

/** the middle of the yard, for the Spring Gathering; the rope is what the archers stand behind (feasts.ts) */
export const FAIR = { x: C.x + 8, z: C.z + 1, r: 2.9, gap: 1.9, at: { judge: [0.75, 0.66], stall: [-0.3, -0.95], food: [-1, -0.1], fiddler: [-0.6, 0.8] } as const, rope: [c(16.6, 6), c(16.6, 16)] as const };
export const FLATS = new Flats(40);
const packed = [hex("#a08a64"), hex("#96805c"), hex("#8f9a58"), hex("#aa9670")];
export const CASTLE: Site = {
  id: "aldermere", bounds: { x0: C.x - 64, z0: C.z - 58, x1: RAMP.x1 + 4, z1: C.z + 58 }, streets: rect(C.x, C.z, 40, 31), flats: FLATS,
  level(h) {
    FLATS.add(YARD, LEVEL, 0.6);
    // the ramp: short level pieces, a step of the ground's grid between them
    const foot = h(RAMP.x1, RAMP.z), n = Math.round((LEVEL - foot) / 0.2), run = (RAMP.x1 - RAMP.x0) / n;
    for (let k = 1; k < n; k++) FLATS.add({ x0: RAMP.x0 + (k - 1) * run + 0.6, x1: RAMP.x0 + k * run + 0.6, z0: RAMP.z - 2.6, z1: RAMP.z + 2.6 }, LEVEL - k * 0.2, 0);
  },
  color(x, z, wide) {
    const d = roadColor(x, z, wide); if (d) return d;
    const p = paved(x, z, FOLD); if (p) return p;
    if (inR(x, z, rect(C.x + 2, C.z + 1, 9, 7))) return noise(x * 0.4, z * 0.4, 81) < 0.72 ? cobbles(x, z) : packed[0]!;
    if (inR(x, z, rect(C.x, C.z, TX, TZ))) return packed[Math.floor(noise(x * 0.3, z * 0.3, 83) * 3.99)]!;
    return null;
  },
  keeps: (x, z, m) => inR(x, z, YARD, m + 6),
  kinds(h) {
    const K = new KindList(), at = (o: Post, dy = 0): Placement => ({ x: o.x, y: h(o.x, o.z) + dy, z: o.z, yaw: o.yaw, scale: 1 }), y = LEVEL;
    const wall: Placement[][] = [[], [], []], put = (x: number, z: number, yaw: number) => { const l = wall[(wall[0]!.length + wall[1]!.length + wall[2]!.length) % 3]!; l.push({ x: C.x + x, y, z: C.z + z, yaw }); };
    for (let k = -3; k <= 3; k++) { put(k * WALL.run, -TZ, S); put(k * WALL.run, TZ, N); }
    for (let k = -2.5; k <= 2.5; k++) put(-TX, k * WALL.run, W);
    for (const s of [-1, 1]) for (const k of [0.5, 1.5]) put(TX, s * (GATE.hx + k * WALL.run), E);
    wall.forEach((l, i) => K.add("curtain", () => curtain(601 + i), l));
    K.add("drum-tower", () => drumTower(), TOWERS.map((o) => at(o))); K.add("gatehouse", () => gatehouse(), [at(GATE_AT)]); K.add("wall-steps", () => wallSteps(), FLIGHTS.map((o) => at(o)));
    K.add("keep", () => keep(), [at(KEEP_AT)]); K.add("keep-rooms", () => fitOut("keep", { seed: 651, ...KEEP }), [at(KEEP_AT)]); K.add("great-hall", () => greatHall(), [at(HALL_AT)]); K.add("castle-stable", () => leanTo(), [at(STABLE_AT)]);
    ROOMS.forEach((o, i) => { K.add(`castle-house-${i}`, () => townHouse(o), [at(o)]); K.add(`castle-room-${i}`, () => fitOut(o.room, o), [at(o)]); });
    K.add("notice-board", () => noticeBoard(), [at(CBOARD)]); K.add("well", () => well(33), [at({ x: CWELL[0], z: CWELL[1], yaw: 0 })]); K.add("hitching-rail", () => hitchingRail(), [at(CRAIL)]);
    K.add("brazier", () => brazier(), BRAZIERS.map(([x, z]) => at({ x, z, yaw: 0 })));
    K.add("bench", () => bench(), [at(post(-3, 9.6, N)), at(post(17.4, 16.6, N)), at(post(-13.4, -2.4, E))]);
    for (const [n, kind, x, z] of HERBS) K.add(`veg-${kind}`, () => vegRow(n, kind), [0, 1, 2].map((k) => at(post(x, z + k, N))));
    return K.list;
  },
};
