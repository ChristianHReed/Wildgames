/**
 * Saltwick, the sea port: where the river that leaves Lakeby's lake runs out past Millwath into the gulf, on the west
 * bank, below the hill with the beacon on it. A stone quay deep enough for the biggest ships there are, the harbourmaster
 * who sells them, a shipwright, a sail loft, a cooperage, a salter with his pans on the shore, and a market that is rich
 * in fish, salt and foreign wine and has no bread.
 *
 * Only the plan is here, in metres from the middle of its square (`O`; x east, toward the quay and the river, z south,
 * toward the sea); what there is to do in it is saltmouth-life.ts.
 */
import { fenceSegment, hex, type Kind } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import { bench, boat } from "../island/harbour";
import { vegRow, well } from "../island/chain/props";
import { Flats, KindList, Placer, inR, lampsAlong, rect, type P2, type Rect } from "../island/chain/kit";
import { spotsAt, type BoxSpot } from "../game/storage";
import type { Harbour } from "../game/layout";
import { M, STORE, hitchingRail, lampPole, stall, storehouse, watchtower } from "./kit";
import { dwelling, woodshed } from "./longhouse";
import { E, N, S, W, pad, paved, within, type Built, type Post } from "./plan";
import { WALL_RUN, bollard, crane, deskOf, greatAnchor, harbourBooth, netRack, quayWall, stocks } from "./quays";
import { SALTMOUTH, TOWN3 } from "./terms";
import { PATHS, cobbles, plot, roadColor } from "./town";
import { fitOut } from "./workshops";
import type { Site } from "./towns";

export const O = { x: -964, z: 1836 };
/** a point of the plan in the world */
export const p = (x: number, z: number): P2 => [O.x + x, O.z + z];
const post = (x: number, z: number, yaw: number): Post => ({ x: O.x + x, z: O.z + z, yaw });
/** the quay: its edge (x), its two ends (z), and how high it and the square stand over the water */
const EDGE = 38, HEAD = -36, FOOT = 30, TOP = 1.2;

const SQUARE = rect(O.x, O.z, 13, 10);
export const APRON: Rect = { x0: O.x + 12, z0: O.z + HEAD, x1: O.x + EDGE, z1: O.z + FOOT };
export const HOUSES: Built[] = [
  { ...post(-7.4, -16.4, N), seed: 301, hx: 4.755, hz: 3.255, floors: 3, roof: "slate", daub: M.daubD, chimney: true, sign: M.blue, room: "guild", who: "Master Godwin", what: "The custom house, north of the square" },
  { ...post(8.4, -16.4, N), seed: 302, hx: 4.255, hz: 3.255, floors: 3, roof: "shingle", daub: M.daub, chimney: true, sign: M.gold, room: "inn", who: "Hawise", what: "The Mermaid, north of the square" },
  { ...post(-19.4, -4, E), seed: 303, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daubB, chimney: true, sign: M.cream, room: "salter", who: "Odo", what: "The salt house, west of the square" },
  { ...post(-19.4, 9.4, E), seed: 304, hx: 3.255, hz: 2.755, floors: 2, roof: "slate", daub: M.daubC, sign: M.oakB, room: "cooper", who: "Hamond", what: "The cooperage, west of the square" },
  { ...post(8.4, 16.4, S), seed: 305, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daub, sign: M.red, room: "fishmonger", who: "Gunnora", what: "The fishmonger's, south of the square" },
  { ...post(-8, 16.6, S), seed: 306, hx: 4.255, hz: 2.755, floors: 2, roof: "slate", daub: M.daubB, chimney: true, sign: M.green, room: "sailmaker", who: "Jocelyn", what: "The sail loft, south of the square" },
  { ...post(-35.6, -37, E), seed: 307, hx: 4.755, hz: 2.755, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: 1, room: "home", who: "Marjory", what: "The longhouse on the Millwath road" },
  { ...post(-18.4, -34, W), seed: 308, hx: 3.255, hz: 2.755, floors: 2, roof: "shingle", daub: M.daubC, chimney: true, room: "home", who: "Tobias", what: "The tall house on the Millwath road" },
  { ...post(-35, -8.6, N), seed: 309, hx: 2.755, hz: 2.255, floors: 1, roof: "thatch", daub: M.daubB, chimney: true, room: "home", who: "Lettice", what: "The cottage on the west lane, north side" },
  { ...post(-37, 9, S), seed: 310, hx: 4.755, hz: 2.755, floors: 1, roof: "turf", daub: M.plank, chimney: true, shed: -1, room: "home", who: "Barnaby", what: "The longhouse on the west lane" },
  { ...post(-8.4, 28.4, E), seed: 311, hx: 2.755, hz: 2.255, floors: 1, roof: "thatch", daub: M.daubD, chimney: true, room: "home", who: "Emmot", what: "The cottage on the lane to the shore" },
];
export const houseOf = (room: Built["room"]) => HOUSES.find((h) => h.room === room)!;
export const MARKET = post(-7, -6.6, N), REGULARS: P2[] = [p(-9.9, -4.9), p(-4.2, -4.6), p(-11.1, -2.4)];
export const BOARD = post(-1.6, -8.7, N), WELL = p(8, 3), ANCHOR = p(0, 0.6);
/** the trader's storehouse for sale, on the quay */
export const DEPOT = { ...post(21, 21.5, N), ...STORE };
export const STALLS = { fish: post(-5, 6.9, S), spices: post(5.2, 6.7, S), wine: post(3.8, -7, N) };
export const STANDS: Post[] = [post(-31, 1.4, W), post(-31, -1.8, W)], RAIL = post(-26, 5.4, S);
/** the beacon, on the hill over the town */
export const BEACON = post(-49, -26, N);
export const VEG = [[95, "cabbage", -41, -36], [96, "lettuce", -44, 12]] as const;
/** the salt pans by the shore: sea water let in to dry in the sun */
export const PANS: Rect[] = [0, 1, 2].map((k) => ({ x0: O.x - 62 + k * 9, z0: O.z + 18, x1: O.x - 55 + k * 9, z1: O.z + 25 }));
export const CRANE = post(34, 2, E), BOOTH = post(28, -9, E), YARD = post(27, -27, N), WRIGHT = post(21.6, -24, E), RACKS = [post(19, 11, N), post(26, 11.6, 0.2)];
/** where the barge puts in, and the water's three berths along the quay */
export const BARGE = post(35, 13, W);
const edge = (z: number) => ({ x: O.x + EDGE + 3, z: O.z + z, yaw: E, edge: p(EDGE, z) });
/** the height you stand at: the quay's own top where its coping covers the drop behind the wall */
export const quayTop = (h: (x: number, z: number) => number) => (x: number, z: number) => (inR(x, z, APRON) ? Math.max(TOP, h(x, z)) : h(x, z));
export const HARBOUR = (h: (x: number, z: number) => number): Harbour => ({
  id: "saltmouth", name: `${TOWN3} quay`, isle: SALTMOUTH, x: O.x + EDGE + 2, z: O.z - 2, r: 46, sells: ["cog", "knarr", "merchant", "longship"],
  berths: { cargo: edge(-14), fish: edge(20) }, slip: { x: O.x + EDGE + 1.6, z: O.z + 30, yaw: E }, desk: deskOf(BOOTH, h), wright: { ...WRIGHT, y: h(WRIGHT.x, WRIGHT.z) },
});

const road = (pts: P2[], w = 1.4) => PATHS.add(pts, w);
// from Millwath: along the castle road's foot, over the shoulder of the hills, and down to the river's mouth
road([[-818, 480], [-836, 530], [-852, 600], [-862, 660], [-916, 716], [-948, 764], [-956, 796], [-996, 884], [-1012, 956], [-1020, 1068], [-1030, 1140], [-1036, 1228], [-1052, 1276], [-1076, 1332], [-1108, 1388], [-1148, 1452], [-1160, 1508], [-1138, 1564], [-1092, 1612], [-1060, 1650], [-1026, 1682], [-1010, 1712], [-1012, 1748], p(-32, -48), p(-27, -34), p(-22, -20), p(-15.4, -11), p(-11, -5)], 1.6);
road([p(-13, 0), p(-30, 0), p(-44, -1), p(-52, -8), p(-51, -18), p(-49, -22.4)], 1.1); road([p(0, 10), p(-1, 24), p(-3, 32), p(-20, 34), p(-40, 28)], 1);

/** the end of the quay Yule is held on, north of the square (feasts.ts) */
export const FAIR = { x: O.x + 21, z: O.z - 15.5, r: 3, gap: 2.1, at: { judge: [0.55, 0.83], stall: [0.3, -0.95], food: [-1, 0.1] } as const };
export const FLATS = new Flats(26);
const KEEP: Rect[] = [], PLOTS = HOUSES.map((o) => plot(o, 0.7));
export const SALTMOUTH_SITE: Site = {
  id: "saltmouth", bounds: { x0: O.x - 72, z0: O.z - 62, x1: O.x + EDGE + 8, z1: O.z + 42 }, streets: { x0: O.x - 44, z0: O.z - 40, x1: O.x + EDGE, z1: O.z + FOOT }, flats: FLATS,
  level(h) {
    FLATS.add(SQUARE, TOP, 0.8); FLATS.add({ x0: APRON.x0, z0: APRON.z0 + 2, x1: APRON.x1 - 2, z1: APRON.z1 - 2 }, TOP, 0); // (the wall's broad coping hides where the ground drops away behind it)
    FLATS.add({ x0: O.x + EDGE - 1, z0: O.z - 34, x1: O.x + EDGE + 7, z1: O.z + 28 }, -2.4, 0); // (dug out along the wall: a laden ship draws 1.25 m)
    for (const o of HOUSES) { const r = plot(o, 0.5); FLATS.add(r, Math.max(1, Math.abs(o.x - O.x) < 24 && o.room !== "home" ? TOP + (o.x < O.x - 14 ? 0.4 : 0) : h(o.x, o.z)), 0.5); KEEP.push(r); }
    FLATS.add(rect(BEACON.x, BEACON.z, 4, 4), h(BEACON.x, BEACON.z) + 1.2, 0.6);
    for (const r of PANS) FLATS.add(r, 0.8, 0.6);
    KEEP.push(SQUARE, APRON, ...PANS, rect(BEACON.x, BEACON.z, 5, 5), ...STANDS.map((s) => rect(s.x - 2, s.z, 5.5, 2)), rect(RAIL.x, RAIL.z, 2.4, 1.6));
  },
  color(x, z, wide) {
    if (inR(x, z, SQUARE, 0.4) || inR(x, z, APRON)) return cobbles(x, z);
    const c = paved(x, z, PLOTS); if (c) return c;
    const d = roadColor(x, z, wide); if (d) return d;
    for (const r of PANS) if (inR(x, z, r, 0.4)) return inR(x, z, r, -0.5) ? hex(Math.floor((x + z) / 1.6) % 2 ? "#dfe6e2" : "#cfdcd9") : hex("#a58a62");
    return null;
  },
  keeps: (x, z, m) => KEEP.some((r) => inR(x, z, r, m)),
  kinds(ground) {
    const h = quayTop(ground), K = new KindList(), P = new Placer(h), at = (o: Post): Placement => P.at(o.x, o.z, o.yaw), pt = ([x, z]: P2, yaw = 0) => P.at(x, z, yaw);
    HOUSES.forEach((o, i) => { K.add(`shouse-${i}`, () => dwelling(o), [at(o)]); K.add(`sroom-${i}`, () => fitOut(o.room, o), [at(o)]); });
    // the longhouses' woodsheds, against a gable end
    HOUSES.forEach((o, i) => { if (!o.shed) return; const [x, z] = within(o, o.shed * o.hx, 0); K.add(`swoodshed-${i}`, () => woodshed(o.seed), [P.at(x, z, o.yaw + (o.shed < 0 ? Math.PI : 0))]); });
    K.add("beacon", () => watchtower(true), [at(BEACON)]); K.add("storehouse-s", () => storehouse(73), [at(DEPOT)]); K.add("great-anchor", () => greatAnchor(), [pt(ANCHOR)]); K.add("well", () => well(33), [pt(WELL)]);
    K.add("stall-fish", () => stall(54, "cloth", M.blue, true), [at(STALLS.fish)]); K.add("stall-spices", () => stall(55, "cloth", M.gold, true), [at(STALLS.spices)]); K.add("stall-wine", () => stall(56, "cloth", M.red, true), [at(STALLS.wine)]);
    K.add("hitching-rail", () => hitchingRail(), [at(RAIL)]);
    // the quay: its wall along the water and round its two ends, bollards at the berths, the crane, the booth, the yard
    const wall: Placement[] = [], y = TOP;
    for (let z = HEAD + WALL_RUN / 2; z < FOOT; z += WALL_RUN) { const [x, w] = p(EDGE, z); wall.push({ x, y, z: w, yaw: E }); }
    for (let x = EDGE - WALL_RUN / 2; x > 15; x -= WALL_RUN) { const [a, b] = p(x, HEAD), [c, d] = p(x, FOOT); wall.push({ x: a, y, z: b, yaw: S }, { x: c, y, z: d, yaw: N }); }
    K.add("quay-wall", () => quayWall(81), wall);
    K.add("bollard", () => bollard(), [-32, -23, -5, 6, 15, 26].map((z) => pt(p(EDGE - 0.8, z))));
    K.add("crane", () => crane(), [at(CRANE)]); K.add("harbour-booth", () => harbourBooth(91), [at(BOOTH)]);
    K.add("stocks", () => stocks(), [at(YARD)]); K.add("stocks-boat", () => boat(9, M.green), [{ ...at(YARD), y: TOP + 0.24, yaw: E }]);
    K.add("net-rack", () => netRack(), RACKS.map(at));
    K.add("bench", () => bench(), [at(post(12.2, 6, E)), at(post(-12.2, 3.4, E)), at(post(33, 18, E)), at(post(33.6, -18, E)), at(post(-2.6, 33.6, N))]);
    for (const [n, kind, x, z] of VEG) K.add(`veg-${kind}`, () => vegRow(n, kind), [0, 1, 2].map((k) => pt(p(x, z + k))));
    const fence: Placement[] = []; for (let x = PANS[0]!.x0 - 1; x < PANS[2]!.x1; x += 2) fence.push(pt([x, PANS[0]!.z0 - 1.6]));
    K.add("fence", () => fenceSegment(), fence);
    const near = PATHS.lines.map((l) => ({ w: l.w, pts: l.pts.filter(([x, z]) => Math.abs(x - O.x) < 60 && Math.abs(z - O.z) < 60) })).filter((l) => l.pts.length > 1 && l.w > 1);
    const lamps = lampsAlong(near, P, 13, (x, z) => h(x, z) > 0.4 && !KEEP.some((r) => inR(x, z, r, 0.5)), 6);
    for (const [x, z, yaw] of [[-12.4, 9, 0.8], [12.4, 9, 2.4], [12.6, -8.8, -2.4], [36.4, -9.5, E], [36.4, 9, E], [36.4, 24, E], [36.4, -27, E]] as const) lamps.push(pt(p(x, z), yaw));
    K.add("street-lamp", () => lampPole(), lamps);
    return K.list;
  },
};
/** the crates and barrels set out on the quay */
export const saltmouthBoxes = (ground: (x: number, z: number) => number): BoxSpot[] => {
  const h = quayTop(ground);
  const on = (x: number, z: number, yaw = 0): Placement => ({ x: O.x + x, y: h(O.x + x, O.z + z), z: O.z + z, yaw });
  return [...spotsAt("barrel", [on(14.6, -13, 0), on(30.4, 6, 0.4), on(31.2, 6.4, 0), on(30.6, 6.9, 0.8)]), ...spotsAt("crate", [on(29.6, 0.4, 0.1), on(29.6, 1.4, 0), on(12.2, 0.6, -0.3), on(26, -14, 0.2), on(33, 23, 0)])];
};
