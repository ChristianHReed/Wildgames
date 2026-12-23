/**
 * Gull Skerry, the fishing islet a short row east of home: a crescent of rock wrapped round a round little bay in
 * its south-west, closed by a stone breakwater with a light tower on its end. A stone quay runs round the inside of
 * the crescent with two wooden jetties out into the bay; the fishermen's cottages face the water from behind it,
 * between racks of fish drying in the sun and nets hung out on poles; boats drawn up on the quay, more moored in the
 * bay. The houses are northern: painted boards (red, ochre, white) under steep roofs of slate or living turf, with
 * white-cased windows; a red wooden chapel with a spire stands on the ridge behind.
 *
 * North is -z; the world is 96 m square.
 */
import { pier, boat, lowWall, bench } from "../harbour";
import { spotsAt, spotsAround } from "../../game/storage";
import { medHouse, medTower, MED } from "../med-kit";
import { bush } from "../plants";
import { birch, spruce } from "../../farm/farm-scene";
import type { Placement } from "../../voxelcore";
import type { Layout } from "../../game/layout";
import { aroundStall, type Mooring } from "../island-scene";
import { fishRack, netRack, crates, CRATE_STACK, woodChapel } from "./props";
import { dockside } from "./dockside";
import {
  G, INNER, Flats, Placer, KindList, isleScene, streetLamp, seabed, seaColor, q, smooth, noise, hash, hex, rect, inR, seg, disc, WATER_Y, type RGB, type Rect, type P2,
} from "./kit";

const HALF = 48, QUAY_Y = 0.6, BASIN = -2.0;
const MAIN = { x: 4, z: -2, r: 30 }, BAY = { x: -14, z: 14, r: 19 };
/** a point round the bay: angle m (atan2's, +x = 0) and distance from its middle */
const B = (m: number, R: number): P2 => [BAY.x + Math.cos(m) * R, BAY.z + Math.sin(m) * R];
const deg = Math.PI / 180;
/** the breakwater, from the west tip of the crescent round to the bay's mouth */
const MOLE: P2[] = [[-25, -9], [-29, 4], [-26, 18], [-17, 29]];
const MOLE_W = 2.2;
const moleDist = (x: number, z: number) => { let d = Infinity; for (let i = 1; i < MOLE.length; i++) d = Math.min(d, seg(x, z, MOLE[i - 1]!, MOLE[i]!)[0]); return d; };
const mainR = (x: number, z: number) => MAIN.r + 3 * noise(Math.atan2(z - MAIN.z, x - MAIN.x) * 1.3 + 5, 3, 401);
/** metres inside the coast of the crescent (negative: at sea, or in the bay) */
const edge = (x: number, z: number) => Math.min(mainR(x, z) - Math.hypot(x - MAIN.x, z - MAIN.z), Math.hypot(x - BAY.x, z - BAY.z) - BAY.r);
/** how far in from the bay's shore (the quay is the first 7 m) */
const fromBay = (x: number, z: number) => Math.hypot(x - BAY.x, z - BAY.z) - BAY.r;

const HOUSE_M = [-92, -70, -48, -26, -4].map((d) => d * deg), HOUSE_R = BAY.r + 11.2;
const HOUSES = HOUSE_M.map((m, i) => { const [x, z] = B(m, HOUSE_R); return { x, z, yaw: Math.atan2(-Math.cos(m), -Math.sin(m)), i }; });
const CHAPEL = { x: 14, z: -12 };
export const GARDEN: Rect = { x0: 16, z0: 2, x1: 24, z1: 8 };
export const COOK: Rect = rect(...B(-112 * deg, BAY.r + 8.5), 2, 2);
const JETTIES = [-62, -18].map((d) => d * deg);
const MARKET = B(-37 * deg, BAY.r + 4.5);

function natural(x: number, z: number) {
  const e = edge(x, z), md = moleDist(x, z);
  if (md < MOLE_W) return QUAY_Y + 0.4 * smooth(MOLE_W, MOLE_W - 0.6, md); // the breakwater: big stones, a walk along its top
  if (e < 0) {
    if (Math.hypot(x - BAY.x, z - BAY.z) < BAY.r) return md < MOLE_W + 3 ? QUAY_Y - (md - MOLE_W) : BASIN; // the bay, dredged
    return Math.max(seabed(e, -2.6, 10), md < MOLE_W + 4 ? 1.0 - (md - MOLE_W) * 0.8 : -9); // (the breakwater's rubble foot)
  }
  const fb = fromBay(x, z);
  if (fb < 14 && fb >= 0) return QUAY_Y; // the quay and the lane of houses
  const ridge = 7.5 * Math.max(0, 1 - (Math.hypot(x - 12, z + 10) / 26) ** 2) ** 1.3;
  let h = QUAY_Y + ridge * smooth(14, 24, fb) + (noise(x * 0.1, z * 0.1, 403) - 0.4) * 1.4;
  h = Math.max(0.5, h);
  return h * smooth(0, 3.5, e) + Math.max(0, (noise(x * 0.4, z * 0.4, 405) - 0.5) * 1.5) * smooth(0, 3, e) * smooth(8, 3, e);
}
const FLATS = new Flats(24);
const cpad = FLATS.add(rect(CHAPEL.x, CHAPEL.z, 2.5, 3.5), natural(CHAPEL.x, CHAPEL.z), 1);
FLATS.add(GARDEN, natural(20, 5), 0.4);

let lastX = NaN, lastZ = NaN, lastH = 0;
export function heightAt(x: number, z: number) {
  if (x === lastX && z === lastZ) return lastH;
  let h = natural(x, z);
  if (edge(x, z) > 1 && fromBay(x, z) > 14) h = FLATS.clamp(x, z, h);
  lastX = x; lastZ = z; lastH = q(h);
  return lastH;
}

const QUAY = [G.quayA, G.quayB, G.quayC];
function groundColor(x: number, z: number): RGB {
  const h = heightAt(x, z), e = edge(x, z), md = moleDist(x, z), fb = fromBay(x, z);
  if (md < MOLE_W + 0.3 && h > WATER_Y) return md < MOLE_W - 0.7 ? QUAY[Math.floor(hash(Math.floor(x / 0.6), Math.floor(z / 0.4), 3) * 3)]! : noise(x, z, 407) < 0.5 ? G.rockA : G.rockB;
  if (h < WATER_Y) {
    if (Math.hypot(x - BAY.x, z - BAY.z) < BAY.r - 0.2 && md > MOLE_W + 2) return G.deep;
    return md < MOLE_W + 4 ? G.rockB : seaColor(x, h);
  }
  if (e > -0.5 && fb >= -0.5 && fb < 14) {
    if (fb < 0.4) return G.kerb;
    if (fb < 7) return QUAY[Math.floor(hash(Math.floor(x / 0.6), Math.floor(z / 0.4 + (Math.floor(x / 0.6) % 2) * 0.5), 3) * 3)]!;
    const v = noise(x * 0.45, z * 0.45, 21); return v < 0.5 ? G.paveA : G.paveB;
  }
  if (FLATS.on(x, z) === cpad) return G.paveA;
  if (inR(x, z, GARDEN)) return Math.floor(z / 0.5) % 2 ? G.soil : G.furrow;
  if (e < 3.5) { const v = noise(x * 0.7, h * 1.6, 335); return v < 0.35 ? G.rockB : v < 0.7 ? G.rockA : G.rockC; }
  const n = noise(x * 0.25, z * 0.25, 409);
  return n < 0.35 ? G.dry : n > 0.65 ? G.grassB : G.grassC;
}
function innerOf(x: number, z: number): readonly RGB[] {
  return moleDist(x, z) < MOLE_W + 1 || (fromBay(x, z) < 14 && fromBay(x, z) > -1) ? INNER.stone : edge(x, z) < 4 ? INNER.rock : INNER.soil;
}

/** a rowboat drawn up on the shingle of the east shore, bow to the sea */
const BEACH = (() => {
  for (let z = -6; z < 10; z += 1) for (let x = 20; x < 46; x += 0.5) {
    const e = edge(x, z), h = heightAt(x, z);
    if (e < 3 && e > 1 && h > 0.05 && h < 0.6) return { x, z, yaw: 0 };
  }
  return { x: 32, z: 2, yaw: 0 };
})();

/** a point by jetty `j`: `R` from the bay's middle along it, `side` metres off its middle line (+ clockwise, seen from above) */
const by = (j: number, R: number, side: number): P2 => { const m = JETTIES[j]!, [x, z] = B(m, R); return [x - Math.sin(m) * side, z + Math.cos(m) * side]; };
/** the boathouse on piles beside the second jetty (where your ship lies), and the ferry beside the first, her stand on the quay */
const BOATHOUSE: Layout["boathouse"] = (() => {
  const m = JETTIES[1]!, [x, z] = by(1, 16.4, -3.06), [sx, sz] = by(1, 16.2, 1.95);
  return { x, y: QUAY_Y - 0.05, z, yaw: Math.atan2(-Math.sin(m), Math.cos(m)), piles: true, slip: { x: sx, z: sz, yaw: Math.PI - m } };
})();
const FERRY: Layout["ferry"] = (() => {
  const m = JETTIES[0]!, [bx, bz] = by(0, 14.6, -2.65), [sx, sz] = B(-67.5 * deg, BAY.r + 3.6), [lx, lz] = by(0, 15, -0.4);
  return {
    stand: { x: sx, y: QUAY_Y, z: sz, yaw: Math.atan2(-Math.cos(-67.5 * deg), -Math.sin(-67.5 * deg)) }, boat: { x: bx, z: bz, yaw: Math.PI - m }, land: [lx, QUAY_Y, lz],
    out: [[-14, 4], [-15, 11], [-14, 18], [-10.5, 25], [-9, 32], [-9, 42], [-8, 60]],
  };
})();

const MOORINGS: Mooring[] = [];
/** the northern timber houses: boards, white casings, a green door */
const NORTH = { skin: "boards" as const, casing: hex("#efe9dc"), doorRgb: hex("#2f5d57") };
/** the skerry's boats: tarred or oiled boards under one bright strake, high ends */
const CLINKER: { hull: string; trim: string; bottom: string }[] = [{ hull: "#7a5636", trim: "#a23f2e", bottom: "#2f2a26" }, { hull: "#39332e", trim: "#d9a441", bottom: "#2f2a26" }, { hull: "#8a6a45", trim: "#e9e6dc", bottom: "#3a342e" }];
function kinds() {
  const K = new KindList(), P = new Placer(heightAt);
  const kindsOf = [
    () => medHouse({ seed: 61, hx: 3.255, hz: 2.755, floors: 1, roof: "gable", plaster: hex("#a23f2e"), shutter: MED.shBlue, chimney: true, ...NORTH, cover: "turf", pitch: 0.62 }),
    () => medHouse({ seed: 62, hx: 2.755, hz: 2.755, floors: 2, roof: "gable", plaster: hex("#c99a4a"), shutter: MED.shTeal, chimney: true, ...NORTH, cover: "slate", pitch: 0.85, doorRgb: hex("#8a3226") }),
    () => medHouse({ seed: 63, hx: 3.255, hz: 2.755, floors: 1, roof: "gable", plaster: hex("#e9e6dc"), shutter: MED.shGreen, chimney: true, ...NORTH, cover: "slate", pitch: 0.75, casing: hex("#4c6f86"), doorRgb: hex("#4c6f86") }),
  ];
  const byK: Placement[][] = [[], [], []];
  for (const h of HOUSES) { byK[h.i % 3]!.push({ x: h.x, y: QUAY_Y, z: h.z, yaw: h.yaw }); P.hold(h.x, h.z, 5); }
  byK.forEach((l, i) => K.add(`sk-house-${i}`, kindsOf[i]!(), l));
  K.add("chapel", woodChapel(), [{ x: CHAPEL.x, y: cpad.y, z: CHAPEL.z, yaw: Math.PI / 2 }]); P.hold(CHAPEL.x, CHAPEL.z, 5);
  const end = MOLE[MOLE.length - 1]!;
  K.add("tower", medTower(), [{ x: end[0], y: QUAY_Y + 0.4, z: end[1], yaw: 0.6 }]);
  K.add("pier", pier(6), JETTIES.map((m) => { const [x, z] = B(m, BAY.r + 0.2); return { x, y: QUAY_Y - 0.05, z, yaw: Math.atan2(-Math.cos(m), -Math.sin(m)) }; }));
  // racks of fish and nets along the quay, barrels and crates by the doors, a bench looking out
  const racks: Placement[] = [], nets: Placement[] = [];
  for (const d of [-98, -81, -59, -37, -14, 4]) { const m = d * deg, [x, z] = B(m, BAY.r + 5); (d % 2 ? racks : nets).push({ x, y: QUAY_Y, z, yaw: -m + Math.PI / 2 }); }
  dockside(K, { boathouse: BOATHOUSE, ferry: FERRY, depot: DEPOT });
  K.add("fish-rack", fishRack(65), racks); K.add("net-rack", netRack(66), nets); K.add("crates", crates(67), doorCargo().cr);
  K.add("bench", bench(), [{ x: B(-48 * deg, BAY.r + 1.4)[0], y: QUAY_Y, z: B(-48 * deg, BAY.r + 1.4)[1], yaw: -(-48 * deg) - Math.PI / 2 }]);
  // street lamps along the quay's edge (lit at dusk), arms over the quay, and two out along the breakwater
  const lamps: Placement[] = [];
  for (const d of [-104, -84, -71, -52, -27, -6, 12]) {
    const m = d * deg, [x, z] = B(m, BAY.r + 1.0);
    if (!P.free(x, z, 1)) continue;
    P.hold(x, z, 1); lamps.push({ x, y: QUAY_Y, z, yaw: Math.atan2(-Math.sin(m), Math.cos(m)) });
  }
  for (const i of [1, 2]) { const a = MOLE[i]!, b = MOLE[i + 1]!, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; lamps.push({ x, y: natural(x, z), z, yaw: 0 }); }
  K.add("street-lamp", streetLamp(), lamps);
  // boats: drawn up on the quay, and moored in the bay (those you can take out: game/boat.ts)
  const paint = [hex("#a23f2e"), hex("#7a5636"), hex("#d9a441"), hex("#e9e6dc")];
  const ashore: Placement[][] = [[], []];
  for (const d of [12, 20]) { const m = d * deg, [x, z] = B(m, BAY.r + 3); ashore[d === 12 ? 0 : 1]!.push({ x, y: QUAY_Y + 0.36, z, yaw: -m + Math.PI }); }
  K.add("boat-a", boat(61, paint[0]!), ashore[0]!); K.add("boat-b", boat(62, paint[1]!), ashore[1]!);
  MOORINGS.length = 0;
  for (const [d, R, k] of [[-100, 15.5, 2], [20, 15.5, 1], [42, 15.5, 3]] as const) { const m = d * deg, [x, z] = B(m, R); MOORINGS.push({ x, z, yaw: -m + Math.PI / 2, scale: 1, seed: 63 + k, paint: paint[k]!, rig: "oars", look: CLINKER[k - 1]! }); }
  // a few low walls, wind-bent spruces and birches on the ridge, bushes in the rocks
  const ok = (x: number, z: number) => edge(x, z) > 3 && fromBay(x, z) > 16 && !FLATS.on(x, z) && !inR(x, z, GARDEN, 1.5);
  const fir: Placement[][] = [[], []], bsh: Placement[][] = [[], []], walls: Placement[] = [];
  P.scatter(fir, 9, 400, disc(14, -6, 18), 3.0, [0.6, 0.85], 411, ok);
  P.scatter(bsh, 14, 500, disc(6, -4, 30), 2.2, [0.7, 1.0], 412, ok);
  for (let x = GARDEN.x0 + 1.2; x < GARDEN.x1; x += 2.4) walls.push(P.at(x, GARDEN.z1 + 0.6, 0, 1, -0.08));
  K.add("spruce-0", spruce(141, 0.9), fir[0]!); K.add("birch-0", birch(131, 1), fir[1]!); bsh.forEach((l, i) => K.add(`bush-${i}`, bush(171 + i), l)); K.add("wall-a", lowWall(2.4, 45), walls);
  return K.list;
}

export const skerryScene = isleScene({
  name: "skerry", label: "Gull Skerry",
  half: HALF, ymin: -3.0, ymax: 16, waterY: WATER_Y,
  heightAt, groundColor, innerOf, kinds,
  sea: { floorY: -2.6, floor: G.deepest, wade: 1.15 },
  spawn: { x: B(-40 * deg, BAY.r + 3)[0], y: QUAY_Y + 0.2, z: B(-40 * deg, BAY.r + 3)[1], yaw: 2.3, pitch: -0.1 },
  orbit: { yaw: 0.9, pitch: 0.75, dist: 90, tx: -6, tz: 6 },
  floor: 0.1, aoCell: 0.2,
});

/** by each house's door on the quay: a barrel, and at every other house a heap of cargo (its sacks are a scene
 * kind, its crates and the barrels are carryable: game/storage.ts) */
function doorCargo() {
  const bar: Placement[] = [], cr: Placement[] = [];
  for (const h of HOUSES) { const m = HOUSE_M[h.i]!, [x, z] = B(m + 5.5 * deg, BAY.r + 7.8); bar.push({ x, y: QUAY_Y, z, yaw: h.i }); if (h.i % 2) cr.push({ x: B(m - 6 * deg, BAY.r + 7.5)[0], y: QUAY_Y, z: B(m - 6 * deg, BAY.r + 7.5)[1], yaw: -m }); }
  return { bar, cr };
}
const skerryBoxes = () => { const { bar, cr } = doorCargo(); return [...spotsAt("barrel", bar), ...cr.flatMap((p) => spotsAround(p, CRATE_STACK))]; };

const STALL = { x: MARKET[0], z: MARKET[1], yaw: Math.atan2(-Math.cos(-37 * deg), -Math.sin(-37 * deg)) };
/** the warehouse for sale by the market (game/network.ts) */
const DEPOT = { x: 10.8, y: 0.55, z: -5.1, yaw: STALL.yaw };
export const SKERRY_LAYOUT: Layout = {
  regulars: aroundStall(STALL, [[-2.7, 1.6], [2.7, 1.9], [0.4, 2.9]]),
  garden: GARDEN, cook: COOK, beach: BEACH, moorings: MOORINGS, harbour: { x: BAY.x, z: BAY.z }, boxes: skerryBoxes,
  // (across the end of the second jetty, bow to the bay's mouth; the islanders' boats lie further round the quay)
  berth: { x: B(JETTIES[1]!, BAY.r - 8.6)[0], z: B(JETTIES[1]!, BAY.r - 8.6)[1], yaw: -JETTIES[1]! - Math.PI / 2, edge: B(JETTIES[1]!, BAY.r - 5.8) },
  boathouse: BOATHOUSE, ferry: FERRY, depot: DEPOT,
  // the Fishing Derby's fair (game/festivals.ts): on the open quay south of the cottages, the boats drawn up west of it
  fair: { x: 13, z: 21.5, r: 2.4, at: { food: [-0.75, -0.66], fiddler: [0.55, -0.83] } },
  market: { ...STALL, name: "Gull Skerry fish quay" },
};
/** where things are, for the islanders (folk.ts) */
export const SKERRY_SPOTS = {
  quay: (d: number, fromShore = 3): [number, number, number] => { const [x, z] = B(d * deg, BAY.r + fromShore); return [x, QUAY_Y, z]; },
  jettyEnd: JETTIES.map((m) => { const [x, z] = B(m, BAY.r - 5.6); return [x, QUAY_Y, z, Math.atan2(-Math.cos(m), -Math.sin(m))] as const; }),
  houseDoor: HOUSES.map((h) => { const m = HOUSE_M[h.i]!, [x, z] = B(m, HOUSE_R - 3.6); return [x, QUAY_Y, z] as const; }),
  racks: [-81, -59, -37].map((d) => B(d * deg, BAY.r + 4)),
  nets: [-98, -14, 4].map((d) => B(d * deg, BAY.r + 3.6)),
  moleEnd: MOLE[MOLE.length - 2]!, mole: MOLE, garden: GARDEN, chapel: CHAPEL, market: MARKET, beach: BEACH,
};
