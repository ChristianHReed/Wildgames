/**
 * Lakeby, the test town: a market square above the lake's north shore, a dozen timber houses round it, a watchtower
 * on its mound, fields to the west and pasture to the east, and a jetty to fish from. Your own hut stands by the west
 * road with its garden and kitchen (they are the game's: Fair Shores' home, in the realm's dress).
 *
 * Metres from the middle of the square: x east, z south, toward the lake. Only the plan is here and what stands on
 * it; the land under it is land.ts.
 */
import { fenceSegment, wheatPatch, type Kind } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import { barrel, bench } from "../island/harbour";
import { haystack, vegRow, well } from "../island/chain/props";
import { Flats, KindList, Paths, Placer, inR, lampsAlong, rect, hash, noise, type P2, type Rect, type RGB } from "../island/chain/kit";
import { hex } from "../farm/farm-scene";
import { spotsAt } from "../game/storage";
import { noticeBoard } from "../game/jobdesk";
import { furnish, type Room } from "./rooms";
import type { Harbour, Layout } from "../game/layout";
import type { Butt } from "../game/drill";
import { bollard, deskOf, harbourBooth, mooringPosts, netRack, pierHead } from "./quays";
import { M, STORE, storehouse, hitchingRail, jetty, lampPole, marketHall, stall, wagon, watchtower, type TownHouse } from "./kit";
import { dwelling, woodshed } from "./longhouse";

type H = (x: number, z: number) => number;
const S0 = Math.PI * 0.9;
/** nothing of the town (its roads aside) is further than this from the square */
export const TOWN_R = 170;

export const SQUARE = rect(0, 0, 13, 10), GREEN = rect(39, 16, 9.5, 8.5);
const HOME = { x: -36, z: -11, yaw: 0 };
const HOME_R: Rect = { x0: HOME.x - 4.4, z0: HOME.z - 3.6, x1: HOME.x + 5.9, z1: HOME.z + 4.4 };
const COOK: Rect = { x0: -44.4, z0: -13, x1: -40.4, z1: -9 }, GARDEN: Rect = { x0: -57, z0: -14, x1: -49, z1: -8 }, PLOT2: Rect = { x0: -57, z0: -22.5, x1: -49, z1: -16.5 };
/** the barn stands behind your house, facing it; what grazes on your ground is yours */
const BARN = { x: -36, z: -21.5, yaw: 0 }, BARN_R: Rect = { x0: BARN.x - 2.8, z0: BARN.z - 2.4, x1: BARN.x + 2.8, z1: BARN.z + 3.6 }, HOMESTEAD: Rect = { x0: -62, z0: -32, x1: -24.5, z1: -1.5 };
/** the trader's storehouse for sale, at the square's north-west corner (game/network.ts) */
const DEPOT = { x: -16.2, z: -17, yaw: 0 }, DEPOT_R: Rect = { x0: DEPOT.x - STORE.hx - 0.4, z0: DEPOT.z - STORE.hz - 0.4, x1: DEPOT.x + STORE.hx + 0.4, z1: DEPOT.z + STORE.hz + 1.6 };
/** the green's fair: the middle of its ring, how wide, how far out its tables stand */
export const FAIR = { x: 39, z: 16, r: 4.2, gap: 2.4 };
const TOWER = { x: 35, z: -28 }, JETTY = { x: -8, z: 50.4, len: 29 };
/** the dock's head: boards out to both sides of the jetty's end (quays.ts `pierHead`): how far, and how deep it is */
export const HEAD = { w: 3.6, d: 5 }, BOOTH = { x: -2.6, z: 47.6, yaw: S0 };
const WHEAT: Rect[] = [{ x0: -78, z0: 7, x1: -62, z1: 19 }];
/** open strips of the town's fields, seen as colour from afar: [where, its two colours] */
export const STRIPS: [Rect, RGB, RGB][] = [
  [{ x0: -112, z0: -40, x1: -68, z1: -27 }, hex("#c9b06a"), hex("#b99f5a")], [{ x0: -112, z0: -25.5, x1: -68, z1: -14 }, hex("#7d6040"), hex("#6d5236")],
  [{ x0: -112, z0: -12.5, x1: -68, z1: -5 }, hex("#86a24c"), hex("#7a9642")], [{ x0: -112, z0: 7, x1: -80, z1: 19 }, hex("#c9b06a"), hex("#b99f5a")],
  [{ x0: -112, z0: 21, x1: -72, z1: 30 }, hex("#7d6040"), hex("#6d5236")],
];
const PASTURE: Rect = { x0: 58, z0: 2, x1: 78, z1: 18 };

export const PATHS = new Paths();
const road = (pts: P2[], w = 1.5) => PATHS.add(pts, w);
road([[0, -9], [0, -24], [-1, -48], [4, -72], [2, -100], [14, -150], [6, -210], [22, -290], [12, -380]]);
road([[-12, 0], [-30, 1.5], [-55, 1], [-84, 0], [-116, 2], [-170, 14], [-240, 8], [-320, 26], [-420, 14], [-500, 60], [-580, 130], [-650, 220], [-700, 310], [-745, 400], [-770, 440], [-770, 469]]);
road([[12, 0], [30, 1], [54, -4], [84, -9], [116, -20], [170, -34], [250, -30], [330, -60]]);
road([[-2, 9], [-3, 24], [-7, 38], [-8, JETTY.z + 0.5]], 1.2);
road([[HOME.x, HOME.z + 4], [HOME.x, 0]], 0.7); road([[HOME.x, -5.6], [-45, -6.2], [-53, -7]], 0.6);
road([[TOWER.x - 1, 0], [TOWER.x - 0.5, -14], [TOWER.x, -24]], 0.8); road([[36, 1], [38, 8]], 0.8);

/** `room`: what goes on inside (rooms.ts), `who` lives there, and `what` it is called */
type House = TownHouse & { x: number; z: number; yaw: number; room: Room; who: string; what: string; shed?: 1 | -1 };
const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2;
/** the way each front door looks: N(orth side) houses face south over the square, and so on round it */
export const HOUSES: House[] = [
  { x: -9, z: -15.4, yaw: N, seed: 11, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daub, chimney: true, sign: M.iron, room: "smithy", who: "Godfrey", what: "The smithy, north of the square" },
  { x: 9.5, z: -15.4, yaw: N, seed: 12, hx: 3.755, hz: 2.755, floors: 2, roof: "slate", daub: M.daubB, chimney: true, sign: M.bread, room: "bakery", who: "Mabel", what: "The bakery, north of the square" },
  { x: -19, z: -7.8, yaw: E, seed: 13, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daubC, sign: M.blue, room: "weaver", who: "Rosamund", what: "The weaver's, west of the square" },
  { x: -19, z: 8.2, yaw: E, seed: 14, hx: 2.755, hz: 2.755, floors: 1, roof: "thatch", daub: M.daub, chimney: true, room: "home", who: "Agnes", what: "The thatched cottage west of the square" },
  { x: 19.4, z: -8.6, yaw: W, seed: 15, hx: 3.755, hz: 3.255, floors: 3, roof: "shingle", daub: M.daub, chimney: true, sign: M.red, room: "inn", who: "Edric", what: "The inn, east of the square" },
  { x: 19, z: 8.2, yaw: W, seed: 16, hx: 3.255, hz: 2.755, floors: 2, roof: "thatch", daub: M.daubD, sign: M.plank, room: "carpenter", who: "Piers", what: "The carpenter's, east of the square" },
  { x: -10.6, z: 16.4, yaw: S, seed: 17, hx: 3.255, hz: 2.755, floors: 2, roof: "slate", daub: M.daubB, sign: M.green, room: "herbs", who: "Hilda", what: "The herb house, south of the square" },
  { x: 7.5, z: 16.4, yaw: S, seed: 18, hx: 3.255, hz: 2.755, floors: 1, roof: "thatch", daub: M.daub, chimney: true, room: "home", who: "Joan", what: "The thatched cottage south of the square" },
  { x: -14, z: 29, yaw: E, seed: 19, hx: 4.755, hz: 2.255, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: -1, room: "home", who: "Wat", what: "The low longhouse on the lake road" },
  { x: 4.6, z: 31, yaw: W, seed: 20, hx: 4.755, hz: 2.255, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: 1, room: "home", who: "Cecily", what: "The longhouse on the lake road, east side" },
  { x: -8.2, z: -33, yaw: E, seed: 21, hx: 4.755, hz: 2.755, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: 1, room: "home", who: "Alard", what: "The longhouse on the north road" },
  { x: 8.4, z: -40, yaw: W, seed: 22, hx: 4.755, hz: 2.755, floors: 2, roof: "turf", daub: M.plank, chimney: true, shed: -1, room: "home", who: "Simon", what: "The tall longhouse on the north road" },
];
/** a point in a house's own space (rooms.ts), in the town */
export const inHouse = (o: { x: number; z: number; yaw: number }, lx: number, lz: number): P2 => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
export const houseOf = (room: Room) => HOUSES.find((h) => h.room === room)!;
/** the ground a house takes up, `m` more all round (a longhouse's bellied walls and porch, and its woodshed, take more) */
export const plot = (h: { x: number; z: number; yaw: number; hx: number; hz: number; roof?: string }, m: number): Rect => {
  const ax = h.hx + m + (h.roof === "turf" ? 1.6 : 0), az = h.hz + m + (h.roof === "turf" ? 1.2 : 0);
  return Math.abs(Math.sin(h.yaw)) > 0.5 ? rect(h.x, h.z, az, ax) : rect(h.x, h.z, ax, az);
};
export const FLATS = new Flats(26);
const KEEP: Rect[] = [];
/** level the ground for the town (given the land as it lies) */
export function levelTown(h: H) {
  FLATS.add(SQUARE, h(0, 0), 0.8);
  for (const o of HOUSES) { const r = plot(o, 0.5); FLATS.add(r, h(o.x, o.z), 0.5); KEEP.push(r); }
  FLATS.add(HOME_R, h(HOME.x, HOME.z), 0.6); FLATS.add(COOK, h(HOME.x, HOME.z), 0.6); FLATS.add(BARN_R, h(BARN.x, BARN.z), 0.5); FLATS.add(DEPOT_R, h(DEPOT.x, DEPOT.z), 0.5);
  FLATS.add(GARDEN, h(-53, -11), 0.5); FLATS.add(PLOT2, h(-53, -19), 0.5);
  FLATS.add(rect(TOWER.x, TOWER.z, 4, 4), h(TOWER.x, TOWER.z) + 1.6, 0.6);
  FLATS.add(GREEN, h(39, 16), 0.8);
  FLATS.add(DRILL, h(60, -30), 0.4);
  KEEP.push(DRILL, SQUARE, HOME_R, BARN_R, DEPOT_R, COOK, GARDEN, PLOT2, rect(TOWER.x, TOWER.z, 5, 5), GREEN, ...WHEAT, PASTURE, ...STRIPS.map((s) => s[0]), ...STABLES.flatMap((s) => s.stand.map((b) => rect(b.x + 2, b.z, 5.5, 2))), ...STABLES.map((s) => rect(s.x, s.z, 2.4, 1.6)), rect(JETTY.x, JETTY.z, 3, 6), rect(BOOTH.x, BOOTH.z, 2, 1.6), rect(4, 47, 4, 2.6));
}

const cob = [hex("#aaa088"), hex("#999988"), hex("#bbaa99"), hex("#99907a")], dirt = [hex("#a58a62"), hex("#98805a"), hex("#b0946a")], soil = hex("#6b4a2f"), furrow = hex("#553a24");
/** the ground's colour on a road (ragged at its edges), else null; `wide`: metres it is broader (so coarse land far off still has it whole) */
export function roadColor(x: number, z: number, wide = 0): RGB | null {
  return PATHS.dist(x, z) + (noise(x * 0.7, z * 0.7, 21) - 0.5) * 0.5 - wide < 0 ? dirt[Math.floor(noise(x * 0.5, z * 0.5, 23) * 2.99)]! : null;
}
/** the cobbles of a square or a yard */
export const cobbles = (x: number, z: number): RGB => cob[Math.floor(hash(Math.floor(x / 0.4), Math.floor(z / 0.4), 5) * 4)]!;
/** the ground's colour where the town has its own, else null; `wide` as for a road */
const PAVED = HOUSES.map((h) => plot(h, 0.7));
export function townColor(x: number, z: number, wide = 0): RGB | null {
  if (inR(x, z, GARDEN) || inR(x, z, PLOT2)) return Math.floor(z / 0.5) % 2 ? soil : furrow;
  if (inR(x, z, SQUARE, 0.4) || inR(x, z, COOK, 0.2)) return cob[Math.floor(hash(Math.floor(x / 0.4), Math.floor(z / 0.4), 5) * 4)]!;
  for (const r of PAVED) if (inR(x, z, r)) return cob[Math.floor(hash(Math.floor(x / 0.4), Math.floor(z / 0.4), 6) * 4)]!;
  const d = roadColor(x, z, wide); if (d) return d;
  for (const w of WHEAT) if (inR(x, z, w)) return Math.floor(z / 0.3) % 2 ? soil : furrow;
  for (const [r, a, b] of STRIPS) if (inR(x, z, r)) return Math.floor(z / 0.6) % 2 ? a : b;
  return null;
}
/** is this kept clear of wild trees and flowers? (the roads are, by towns.ts) */
export const townKeeps = (x: number, z: number, m: number) => PATHS.dist(x, z) < m || (Math.abs(x) < TOWN_R && Math.abs(z) < 90 && KEEP.some((r) => inR(x, z, r, m)));

/** where the rowboat lies: on the shore east of the jetty, bow to the lake */
function shore(h: H) {
  for (let dx = 0; dx < 20; dx += 1) for (let z = 40; z < 66; z += 0.5) if (h(12 + dx, z) < 0.22 && h(12 + dx, z) > 0.02) return { x: 12 + dx, z, yaw: -Math.PI / 2 };
  return { x: 12, z: 50, yaw: -Math.PI / 2 };
}

/** where things to use stand: the notice board, the veg rows, the carts (lakeside.ts) */
export const BOARD = { x: -3.6, z: -8.7 }, WELL: P2 = [-6.4, 2.6];
export const VEG = [[71, "cabbage", 13.6, 18], [72, "lettuce", 9, 21.6], [73, "pumpkin", -17.6, 17.4]] as const;
export const CARTS = [{ id: "square", x: 10.6, z: 6.9, yaw: -0.6 }, { id: "lake", x: -11.4, z: 42, yaw: 2.6 }];
export const STALLS = { bread: [-1.6, 6.6] as P2, greens: [-6.2, 7.2] as P2, cloth: [3.8, -7] as P2 }, PEDLAR: P2 = [27, 4.2], HALL: P2 = [5.4, 1.2];
/** the houses' heading, for what stands on the stalls: the two south of the square face north */
export const STALL_YAW = { bread: S, greens: S, cloth: N };
export const HAY: P2[] = [[-59.5, 5.4], [-24, -14.5], [-66, 3.6], [-71, 3.4], [54.6, 14]];
/** where carts and wagons stand (lakeside.ts): a hitching rail across the road from your house, and one by the inn's road.
 * `stand`: the places for them, heading along the road */
export const STABLES: { id: string; x: number; z: number; yaw: number; stand: { x: number; z: number; yaw: number }[] }[] = [
  { id: "home", x: -36, z: 11.6, yaw: S, stand: [{ x: -38, z: 5.6, yaw: E }, { x: -40, z: 8.8, yaw: E }] },
  { id: "town", x: 45, z: -14, yaw: N, stand: [{ x: 41, z: -7.6, yaw: E }, { x: 41, z: -11, yaw: E }] },
];
/** the practice ground east of the watchtower: three straw targets in a row, with a strip of grass before them to ride along, and two posts */
const DRILL = rect(60, -30, 12, 7);
export const TILTS: Butt[] = [...[52, 60, 68].map((x) => ({ x, z: -35, yaw: S, kind: "target" as const })), { x: 50, z: -27, yaw: E, kind: "post" }, { x: 53, z: -25, yaw: E, kind: "post" }];
/** loads to fetch (game/errands.ts), at the ends of the three roads out of town */
export const FAR = [
  { id: "woodcutters", what: "the woodcutters' camp, out on the west road", x: -398, z: 19.5, yaw: E, item: "Cut timber", to: ["carpenter", "smithy"] },
  { id: "fold", what: "the shepherds' fold, up the north road", x: 21, z: -330, yaw: 0, item: "Wool fleeces", to: ["weaver"] },
  { id: "quarry", what: "the quarry, along the east road", x: 318, z: -50, yaw: E, item: "Building stone", to: ["smithy", "carpenter"] },
];
export { TOWER, JETTY };

/** everything that stands in the town */
export function townKinds(h: H): Kind[] {
  const K = new KindList(), P = new Placer(h), at = (x: number, z: number, yaw = 0, dy = 0): Placement => P.at(x, z, yaw, 1, dy);
  HOUSES.forEach((o, i) => K.add(`house-${i}`, () => dwelling(o), [at(o.x, o.z, o.yaw)]));
  // the longhouses' woodsheds, against a gable end
  HOUSES.forEach((o, i) => { if (!o.shed) return; const [x, z] = inHouse(o, o.shed * o.hx, 0); K.add(`woodshed-${i}`, () => woodshed(o.seed), [at(x, z, o.yaw + (o.shed < 0 ? Math.PI : 0))]); });
  HOUSES.forEach((o, i) => K.add(`room-${i}`, () => furnish(o.room, o, true), [at(o.x, o.z, o.yaw)]));
  K.add("notice-board", () => noticeBoard(), [at(BOARD.x, BOARD.z)]);
  K.add("watchtower", () => watchtower(true), [at(TOWER.x, TOWER.z)]);
  K.add("storehouse", () => storehouse(71), [at(DEPOT.x, DEPOT.z, DEPOT.yaw)]);
  K.add("market-hall", () => marketHall(true), [at(HALL[0], HALL[1])]);
  K.add("well", () => well(31), [at(-6.4, 2.6)]);
  K.add("stall-a", () => stall(41, "bread", M.blue, true), [at(...STALLS.bread, S)]);
  K.add("stall-b", () => stall(42, "cabbage", M.green, true), [at(...STALLS.greens, S)]);
  K.add("stall-c", () => stall(43, "cloth", M.gold, true), [at(...STALLS.cloth, 0)]);
  K.add("wagon-hay", () => wagon("hay"), [at(-59.5, 5.4, 1.45), at(-24, -14.5, 0.3)]); K.add("wagon-tilt", () => wagon("tilt"), [at(27, 4.2, 1.5)]);
  K.add("hitching-rail", () => hitchingRail(), STABLES.map((s) => at(s.x, s.z, s.yaw)));
  for (const f of FAR) K.add("hitching-rail", () => hitchingRail(), [at(f.x - 4, f.z + (f.yaw ? 3.6 : -5), 0)]);
  K.add("jetty-long", () => jetty(JETTY.len, 6.5, true), [{ x: JETTY.x, y: 0.62, z: JETTY.z, yaw: 0 }]);
  // the harbour's side of it: a head to work on, posts to tie up to, the harbourmaster's booth, nets drying
  K.add("pier-head", () => pierHead(HEAD.w, HEAD.d, 6.5), [{ x: JETTY.x, y: 0.62, z: JETTY.z + JETTY.len - HEAD.d, yaw: 0 }]);
  K.add("mooring-posts", () => mooringPosts([6.5, 12, 17.5, 22.5]), [{ x: JETTY.x, y: 0.62, z: JETTY.z, yaw: 0 }]);
  K.add("harbour-booth", () => harbourBooth(90), [at(BOOTH.x, BOOTH.z, BOOTH.yaw)]); K.add("net-rack", () => netRack(), [at(RACK.x, RACK.z, RACK.yaw)]); K.add("bollard", () => bollard(), [at(-5.7, 49.2), at(-10.4, 49.2)]);
  K.add("street-lamp", () => lampPole(), [{ x: JETTY.x - 4.2, y: 0.62, z: JETTY.z + JETTY.len - 0.5, yaw: 0 }, { x: JETTY.x + 4.2, y: 0.62, z: JETTY.z + JETTY.len - 0.5, yaw: 0 }]);
  K.add("bench", () => bench(), [at(-11.4, 4.5, E), at(12, -3.6, E), at(30.6, 14, E), at(-11.2, 46.6), at(HOME.x + 3.4, -5.6)]);
  K.add("haystack", () => haystack(61), [at(-66, 3.6), at(-71, 3.4), at(54.6, 14)]);
  // vegetables behind the houses, in short rows
  for (const [n, kind, x, z] of VEG) K.add(`veg-${kind}`, () => vegRow(n, kind), [0, 1, 2].map((k) => at(x, z + k * 1.0)));
  // the sheep's fence (2 m lengths, from each post along +x), open at a gate on the road side
  const fence: Placement[] = [], F = PASTURE;
  for (let x = F.x0; x < F.x1; x += 2) { if (Math.abs(x - 66) > 1) fence.push(at(x, F.z0)); fence.push(at(x, F.z1)); }
  for (let z = F.z0 + 2; z <= F.z1; z += 2) fence.push(at(F.x0, z, E), at(F.x1, z, E));
  for (let x = GARDEN.x0 - 1; x < GARDEN.x1 + 1; x += 2) fence.push(at(x, PLOT2.z0 - 1));
  for (let z = PLOT2.z0 + 1; z <= GARDEN.z1; z += 2) fence.push(at(GARDEN.x0 - 1, z, E));
  K.add("fence", () => fenceSegment(), fence);
  const wheat: Placement[][] = [[], [], [], []];
  for (const R of WHEAT) for (let x = R.x0 + 1; x < R.x1; x += 2) for (let z = R.z0 + 1; z < R.z1; z += 2) wheat[(Math.floor(x) + Math.floor(z) + 400) & 3]!.push({ x, y: Math.round(h(x, z) / 0.2) * 0.2, z, yaw: 0 });
  wheat.forEach((l, i) => K.add("wheat", () => wheatPatch(3000 + i * 17, 3000 - i * 23), l));
  // lanterns on posts along the streets, lit at dusk
  const near = { ...PATHS, lines: PATHS.lines.map((l) => ({ w: l.w, pts: l.pts.filter(([x, z]) => Math.abs(x) < 90 && Math.abs(z) < 80) })).filter((l) => l.pts.length > 1 && l.w > 1) };
  P.hold(27, 4.2, 3.4);
  const lamps = lampsAlong(near.lines, P, 13, (x, z) => h(x, z) > 0.4 && !KEEP.some((r) => inR(x, z, r, 0.5)), 6);
  for (const [x, z, yaw] of [[-12, -9, -0.8], [12, 9, 2.4], [-12, 9.2, 0.8], [30, 8.4, 0]] as const) lamps.push(at(x, z, yaw));
  K.add("street-lamp", () => lampPole(), lamps);
  return K.list;
}

/** nets drying by the dock */
export const RACK = { x: 4, z: 47.2, yaw: 0.15 };
/** the harbour at Lakeby: the mid-size boats lie along the jetty's east side, off the shallows (game/layout.ts) */
const dockOf = (h: H): Harbour => ({
  id: "lakeside", name: "Lakeby dock", isle: "realm", x: JETTY.x, z: JETTY.z + 17, r: 38, sells: ["faering", "smack", "lugger"],
  berths: { fish: { x: JETTY.x + 4, z: JETTY.z + 16.5, yaw: -Math.PI / 2, edge: [JETTY.x + 1.12, JETTY.z + 16.5] } }, slip: { x: JETTY.x - 2.4, z: JETTY.z + 13, yaw: -Math.PI / 2 }, desk: deskOf(BOOTH, h),
});
/** the town as the game sees it (game/layout.ts) */
export function townLayout(h: H): Layout {
  const on = (x: number, z: number, yaw = 0): Placement => ({ x, y: h(x, z), z, yaw });
  return {
    isle: "realm",
    garden: GARDEN, plot2: PLOT2, cook: COOK, home: HOME, barn: BARN, homestead: HOMESTEAD, wheat: WHEAT, beach: shore(h),
    jars: { x: -42.4, z: -15.2, yaw: 0 }, rack: { x: -42.4, z: -6.4, yaw: 0 }, smoke: { x: -45.6, z: -6.4, yaw: 0 }, compost: { x: -46.8, z: -16, yaw: 0 },
    market: { x: -8, z: -6.6, yaw: 0, name: "Lakeby market", prices: {} }, regulars: [[-10.9, -4.9], [-5.2, -4.6], [-12.1, -2.4]],
    depot: { ...DEPOT, y: h(DEPOT.x, DEPOT.z) }, angler: { mend: [JETTY.x + 0.7, 0.62, JETTY.z + 2.4], fish: [JETTY.x - 0.75, 0.62, JETTY.z + 16], face: -Math.PI / 2 }, harbours: [dockOf(h)],
    boxes: () => [
      ...spotsAt("barrel", [on(15.2, -4, 0), on(15.3, -3.2, 0.5), on(-10.2, 47.6, 0)]),
      ...spotsAt("crate", [on(10.9, 0, 0.1), on(10.9, -1, 0), on(11, 3.4, -0.4), on(11.1, 2.7, 0.2)]),
      ...spotsAt("barrel", [on(-5.4, 47, 0.7)]),
      ...spotsAt("chest", [on(HOME.x - 2.6, HOME.z + 4.6, 0)]), // (by your door: for what the backpack has no room for)
    ],
  };
}
void barrel;
/** where the townsfolk go about their day (folk.ts) */
export const SPOTS = { well: [-6.4, 2.6] as P2, hall: [0, 1.4] as P2, inn: [15.4, -8.6] as P2, jettyEnd: [JETTY.x, 0.62, JETTY.z + JETTY.len - 0.8] as [number, number, number], jetty: [JETTY.x, 0.62, JETTY.z + 1] as [number, number, number], shore: [-8, 46] as P2,
  wheat: WHEAT[0]!, pasture: PASTURE, tower: [TOWER.x, TOWER.z + 5] as P2, green: [38, 9] as P2, home: [HOME.x + 5, HOME.z + 5] as P2 };
