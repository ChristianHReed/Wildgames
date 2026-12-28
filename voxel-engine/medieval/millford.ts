/**
 * Millwath, west of Lakeby by the wagon road: a market town on a river, under the castle's hill. Its square has a stone cross and a church beside it; the miller, the brewer, the tanner, the potter, the
 * chandler and the butcher sell what Lakeby hasn't got, and buy what it has.
 *
 * Only the plan is here, in metres from the middle of its square (`O`; x east, z south, toward the river); what there is to
 * do in it is millford-life.ts.
 */
import { fenceSegment, wheatPatch, hex, type Kind } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import { bench } from "../island/harbour";
import { haystack, vegRow, well } from "../island/chain/props";
import { Flats, KindList, Placer, inR, lampsAlong, rect, type P2, type Rect, type RGB } from "../island/chain/kit";
import { spotsAt, type BoxSpot } from "../game/storage";
import type { Harbour } from "../game/layout";
import { M, STORE, storehouse, hitchingRail, jetty, lampPole, stall, wagon } from "./kit";
import { dwelling, woodshed } from "./longhouse";
import { CHURCH, bellTower, church, marketCross } from "./masonry";
import { E, N, S, W, pad, paved, within, type Built, type Post } from "./plan";
import { PATHS, cobbles, plot, roadColor } from "./town";
import { fitOut } from "./workshops";
import { MILL_FOOT, millFooting } from "./works";
import type { Site } from "./towns";

export const O = { x: -770, z: 478 };
/** a point of the plan in the world */
export const p = (x: number, z: number): P2 => [O.x + x, O.z + z];
const post = (x: number, z: number, yaw: number): Post => ({ x: O.x + x, z: O.z + z, yaw });

const SQUARE = rect(O.x, O.z, 14, 10);
export const HOUSES: Built[] = [
  { ...post(-10, -15.6, N), seed: 201, hx: 3.755, hz: 2.755, floors: 2, roof: "slate", daub: M.daubB, chimney: true, sign: M.gold, room: "brewery", who: "Osbert", what: "The brewhouse, north of the square" },
  { ...post(8.5, -16, N), seed: 202, hx: 4.255, hz: 3.255, floors: 3, roof: "shingle", daub: M.daub, chimney: true, sign: M.oakB, room: "inn", who: "Winifred", what: "The Black Swan, north of the square" },
  { ...post(-19.4, -8.4, E), seed: 203, hx: 3.255, hz: 2.755, floors: 2, roof: "thatch", daub: M.daubC, chimney: true, sign: M.red, room: "potter", who: "Ysolt", what: "The potter's, west of the square" },
  { ...post(-19.4, 8.6, E), seed: 204, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daubB, chimney: true, sign: M.cream, room: "chandler", who: "Perkin", what: "The chandler's, west of the square" },
  { ...post(19.4, 8.8, W), seed: 205, hx: 3.255, hz: 2.755, floors: 2, roof: "slate", daub: M.daub, sign: M.red, room: "butcher", who: "Drew", what: "The butcher's, east of the square" },
  { ...post(-9.5, 17, S), seed: 206, hx: 4.755, hz: 3.255, floors: 2, roof: "slate", daub: M.daubD, chimney: true, sign: M.blue, room: "guild", who: "Master Lambert", what: "The guildhall, south of the square" },
  { ...post(48, 22, S), seed: 207, hx: 3.255, hz: 2.755, floors: 1, roof: "thatch", daub: M.daubC, sign: M.plank, room: "tanner", who: "Beric", what: "The tannery, downwind of everybody" },
  { ...post(77.5, 36, W), seed: 208, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daub, room: "mill", who: "Hob", what: "The watermill, down by the river" },
  { ...post(6.5, 16.6, S), seed: 209, hx: 3.255, hz: 2.755, floors: 1, roof: "thatch", daub: M.daub, chimney: true, room: "home", who: "Avice", what: "The thatched cottage south of the square" },
  { ...post(-9, 31, E), seed: 210, hx: 2.755, hz: 2.255, floors: 1, roof: "thatch", daub: M.daubB, chimney: true, room: "home", who: "Dunstan", what: "The first cottage on the south lane" },
  { ...post(8.5, 33, W), seed: 211, hx: 2.755, hz: 2.255, floors: 1, roof: "thatch", daub: M.daubC, chimney: true, room: "home", who: "Meriel", what: "The cottage across the south lane" },
  { ...post(-10, 43, E), seed: 212, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daub, chimney: true, room: "home", who: "Gervase", what: "The tall house at the end of the south lane" },
  { ...post(-9.5, -33, E), seed: 213, hx: 4.755, hz: 2.755, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: 1, room: "home", who: "Edony", what: "The longhouse on the Lakeby road" },
  { ...post(8, -36, W), seed: 214, hx: 2.755, hz: 2.755, floors: 2, roof: "thatch", daub: M.daubB, chimney: true, door: 1, room: "home", who: "Ralf", what: "The tall cottage on the Lakeby road" },
  { ...post(-38, -9, N), seed: 215, hx: 2.755, hz: 2.255, floors: 1, roof: "thatch", daub: M.daub, chimney: true, door: 1, room: "home", who: "Sabina", what: "The cottage on the castle road, north side" },
  { ...post(-40, 10, S), seed: 216, hx: 4.755, hz: 2.755, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: -1, room: "home", who: "Walter", what: "The longhouse on the castle road" },
];
export const houseOf = (room: Built["room"]) => HOUSES.find((h) => h.room === room)!;
export const CHURCH_AT = { ...post(24, -9, W), hx: CHURCH.hx, hz: CHURCH.hz }, BELL_AT = { ...post(28.6, -15.8, W), hx: 1.955, hz: 1.955 };
export const MARKET = post(-8, -6.6, N), REGULARS: P2[] = [p(-10.9, -4.9), p(-5.2, -4.6), p(-12.1, -2.4)];
export const BOARD = post(-3.4, -8.7, N), WELL = p(8.4, 2.4), CROSS = p(0, 0.8);
/** the trader's storehouse for sale, between the potter's and the brewhouse */
export const DEPOT = { ...post(-17.2, -17.6, N), ...STORE };
/** stalls on the square: what each is, and where */
export const STALLS = { ale: post(-5, 6.9, S), pots: post(5.4, 6.7, S), hides: post(3.6, -7, N) };
export const STANDS: Post[] = [post(27, 5.6, E), post(27, 9.2, E)], RAIL = post(31, 13, S);
export const JETTY = { x: O.x + 61.6, z: O.z + 65.2, yaw: Math.PI / 4, len: 9 };
export const QUAY = p(56, 60);
/** boats on the river tie up here, and trade at the market (game/layout.ts `Harbour`: nobody keeps one here) */
export const LANDING = (_h: (x: number, z: number) => number): Harbour => ({ id: "millford", name: "Millwath's landing", isle: "millford", x: JETTY.x + 6, z: JETTY.z + 6, r: 34, sells: [], berths: {} });
export const VEG = [[91, "cabbage", 14, 21], [92, "lettuce", -17, 29], [93, "pumpkin", -18.5, 41]] as const;
export const HAY: P2[] = [p(-52, 6.4), p(-33, 14), p(22, 40), p(20, 43)];
const WHEAT: Rect[] = [{ x0: O.x - 82, z0: O.z + 8, x1: O.x - 60, z1: O.z + 20 }];
export const PASTURE: Rect = { x0: O.x + 22, z0: O.z + 34, x1: O.x + 44, z1: O.z + 54 };
const strip = (x0: number, z0: number, x1: number, z1: number, a: string, b: string): [Rect, RGB, RGB] => [{ x0: O.x + x0, z0: O.z + z0, x1: O.x + x1, z1: O.z + z1 }, hex(a), hex(b)];
/** the open fields, as colours: cut wheat, ploughland, greens, cut wheat, ploughland, greens */
/** the meadow Winter Nights is held on, east of the square (feasts.ts) */
export const FAIR = { x: O.x + 33, z: O.z + 24, r: 4, gap: 2.4 };
export const STRIPS = [strip(-104, -50, -58, -38, "#c9b06a", "#b99f5a"), strip(-104, -36, -58, -26, "#7d6040", "#6d5236"), strip(-104, -24, -58, -14, "#86a24c", "#7a9642"), strip(-56, -50, -20, -24, "#c9b06a", "#b99f5a"), strip(14, -62, 58, -46, "#7d6040", "#6d5236"), strip(40, -44, 66, -16, "#86a24c", "#7a9642")];

const road = (pts: P2[], w = 1.4) => PATHS.add(pts, w);
road([p(14, 0), p(34, 1), p(52, 8), p(63, 20), p(72.6, 32), p(73, 36)], 1.6); road([p(52, 8), p(54, 30), p(57, 52), p(61, 64.5)], 1.1); road([p(46, 6), p(47.8, 18)], 0.8);
road([p(0, 10), p(-1, 30), p(-2, 48)], 1.2); road([p(20, 1), p(16.6, -5)], 0.9);

export const FLATS = new Flats(26);
const KEEP: Rect[] = [], PLOTS = [...HOUSES, CHURCH_AT, BELL_AT].map((o) => plot(o, 0.7));
export const MILLFORD: Site = {
  id: "millford", bounds: { x0: O.x - 112, z0: O.z - 72, x1: O.x + 96, z1: O.z + 84 }, streets: { x0: O.x - 46, z0: O.z - 40, x1: O.x + 40, z1: O.z + 48 }, flats: FLATS,
  level(h) {
    FLATS.add(SQUARE, h(O.x, O.z), 0.8);
    for (const o of [...HOUSES, CHURCH_AT, BELL_AT]) { const r = plot(o, o === BELL_AT ? 0.3 : 0.5), mill = "room" in o && o.room === "mill"; FLATS.add(mill ? pad(o, 0.05) : r, mill ? MILL_FOOT : o === BELL_AT ? h(CHURCH_AT.x, CHURCH_AT.z) : h(o.x, o.z), mill ? 0 : 0.5); KEEP.push(r); }
    const d = rect(DEPOT.x, DEPOT.z + 0.6, STORE.hx + 0.4, STORE.hz + 1); FLATS.add(d, h(DEPOT.x, DEPOT.z), 0.5);
    const fair = rect(FAIR.x, FAIR.z, 8, 7.4); FLATS.add(fair, h(FAIR.x, FAIR.z), 1.2);
    KEEP.push(d, fair, SQUARE, ...WHEAT, PASTURE, ...STRIPS.map((s) => s[0]), ...STANDS.map((s) => rect(s.x + 2, s.z, 5.5, 2)), rect(RAIL.x, RAIL.z, 2.4, 1.6), rect(JETTY.x, JETTY.z, 6, 6));
  },
  color(x, z, wide) {
    if (inR(x, z, SQUARE, 0.4)) return cobbles(x, z);
    const c = paved(x, z, PLOTS); if (c) return c;
    const d = roadColor(x, z, wide); if (d) return d;
    for (const w of WHEAT) if (inR(x, z, w)) return Math.floor(z / 0.3) % 2 ? hex("#6b4a2f") : hex("#553a24");
    for (const [r, a, b] of STRIPS) if (inR(x, z, r)) return Math.floor(z / 0.6) % 2 ? a : b;
    return null;
  },
  keeps: (x, z, m) => KEEP.some((r) => inR(x, z, r, m)),
  kinds(h) {
    const K = new KindList(), P = new Placer(h), at = (o: Post): Placement => P.at(o.x, o.z, o.yaw), pt = ([x, z]: P2, yaw = 0) => P.at(x, z, yaw);
    HOUSES.forEach((o, i) => { K.add(`mhouse-${i}`, () => dwelling(o), [at(o)]); K.add(`mroom-${i}`, () => fitOut(o.room, o), [at(o)]); });
    // the longhouses' woodsheds, against a gable end
    HOUSES.forEach((o, i) => { if (!o.shed) return; const [x, z] = within(o, o.shed * o.hx, 0); K.add(`mwoodshed-${i}`, () => woodshed(o.seed), [P.at(x, z, o.yaw + (o.shed < 0 ? Math.PI : 0))]); });
    K.add("mill-footing", () => millFooting(), [at(houseOf("mill"))]);
    K.add("church", () => church(), [at(CHURCH_AT)]); K.add("bell-tower", () => bellTower(), [at(BELL_AT)]); K.add("storehouse-m", () => storehouse(72), [at(DEPOT)]); K.add("market-cross", () => marketCross(), [pt(CROSS)]); K.add("well", () => well(32), [pt(WELL)]);
    K.add("stall-ale", () => stall(51, "cloth", M.gold, true), [at(STALLS.ale)]); K.add("stall-pots", () => stall(52, "cloth", M.red, true), [at(STALLS.pots)]); K.add("stall-hides", () => stall(53, "cloth", M.oakC, true), [at(STALLS.hides)]);
    K.add("hitching-rail", () => hitchingRail(), [at(RAIL)]); K.add("wagon-hay", () => wagon("hay"), [pt(HAY[0]!, 1.45), pt(HAY[1]!, 0.4)]); K.add("haystack", () => haystack(62), [pt(HAY[2]!), pt(HAY[3]!)]);
    K.add("jetty", () => jetty(JETTY.len, 5, true), [{ x: JETTY.x, y: 0.62, z: JETTY.z, yaw: JETTY.yaw }]);
    K.add("bench", () => bench(), [at(post(12.6, 6, E)), at(post(-13, 2, E)), at(post(15.6, -3.6, E)), at(post(3.4, 24, E)), at(post(54.6, 58, 0.6))]);
    for (const [n, kind, x, z] of VEG) K.add(`veg-${kind}`, () => vegRow(n, kind), [0, 1, 2].map((k) => pt(p(x, z + k))));
    const fence: Placement[] = [], F = PASTURE;
    for (let x = F.x0; x < F.x1; x += 2) { if (Math.abs(x - F.x0 - 10) > 1) fence.push(pt([x, F.z0])); fence.push(pt([x, F.z1])); }
    for (let z = F.z0 + 2; z <= F.z1; z += 2) fence.push(pt([F.x0, z], E), pt([F.x1, z], E));
    K.add("fence", () => fenceSegment(), fence);
    const wheat: Placement[][] = [[], [], [], []];
    for (const R of WHEAT) for (let x = R.x0 + 1; x < R.x1; x += 2) for (let z = R.z0 + 1; z < R.z1; z += 2) wheat[(Math.floor(x) + Math.floor(z) + 4000) & 3]!.push({ x, y: Math.round(h(x, z) / 0.2) * 0.2, z, yaw: 0 });
    wheat.forEach((l, i) => K.add("wheat", () => wheatPatch(4000 + i * 17, 4000 - i * 23), l));
    const near = PATHS.lines.map((l) => ({ w: l.w, pts: l.pts.filter(([x, z]) => Math.abs(x - O.x) < 60 && Math.abs(z - O.z) < 60) })).filter((l) => l.pts.length > 1 && l.w > 1);
    const lamps = lampsAlong(near, P, 13, (x, z) => h(x, z) > 0.4 && !KEEP.some((r) => inR(x, z, r, 0.5)), 6);
    for (const [x, z, yaw] of [[-13, -9, -0.8], [13, 9, 2.4], [-13, 9.2, 0.8], [13, -8.6, -2.4]] as const) lamps.push(pt(p(x, z), yaw));
    K.add("street-lamp", () => lampPole(), lamps);
    return K.list;
  },
};
/** the crates and barrels set out in the town */
export const millfordBoxes = (h: (x: number, z: number) => number): BoxSpot[] => {
  const on = (x: number, z: number, yaw = 0): Placement => ({ x: O.x + x, y: h(O.x + x, O.z + z), z: O.z + z, yaw });
  return [...spotsAt("barrel", [on(-5.6, -12, 0), on(-5.4, -11.2, 0.5), on(14.6, -12.6, 0)]), ...spotsAt("crate", [on(12.4, 1.4, 0.1), on(12.4, 0.4, 0), on(13, -5.4, -0.3), on(70.4, 38.6, 0.2)])];
};
export const WHEAT_AT = WHEAT[0]!;
