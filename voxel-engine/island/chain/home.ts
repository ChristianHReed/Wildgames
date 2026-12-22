/**
 * The home isle, where the game starts: a small rocky island (about 70 x 55 m) with your fisher's hut (it grows
 * into a cottage and a farmhouse as you buy them: game/property.ts), a kitchen garden and an outdoor kitchen, a cove of sand in the south where the rowboat is drawn up,
 * and a rocky point in the east with a short wooden jetty out over deep water, the place to fish from land.
 * Olives, a stone pine and a pair of cypresses by the house; dry grass and wild flowers over the rest.
 *
 * North is -z. The world is 96 m square (half 48); the sea runs on past it.
 */
import { stonePine, cypress, olive, bush } from "../plants";
import { pier, bench, outcrop } from "../harbour";
import { spotsAt } from "../../game/storage";
import { meadowPatch } from "../../farm/farm-scene";
import type { Placement } from "../../voxelcore";
import type { Layout } from "../../game/layout";
import type { EstatePlan } from "../../game/estate";
import { Land } from "../../game/land";
import { netRack } from "./props";
import { dockside } from "./dockside";
import {
  G, INNER, Flats, Paths, Placer, KindList, isleScene, lampsAlong, streetLamp, seabed, seaColor, q, qu, smooth, noise, hash, rect, inR, disc, WATER_Y, type RGB, type Rect, type P2,
} from "./kit";

const HALF = 48;
/** the coast's distance from the middle by direction: a rough round islet, a cove in the south, a point east */
function coastR(a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  let r = 27 + 5 * noise(c * 1.6 + 7, s * 1.6 + 7, 301) + 3 * Math.max(0, -s) ** 2; // (a broader north)
  r += 9 * Math.exp(-(((a - 0.08) / 0.32) ** 2)); // the east point
  return r;
}
const COVE = { x: 3, z: 31, r: 11 };
/** metres inside the coast (negative: out at sea) */
const edge = (x: number, z: number) => Math.min(coastR(Math.atan2(z, x)) - Math.hypot(x, z), Math.hypot(x - COVE.x, z - COVE.z) - COVE.r);
/** how rocky the shore is here (0 in the cove, 1 on the north and east shores) */
const rocky = (x: number, z: number) => 1 - smooth(14, 4, Math.hypot(x - COVE.x, z - COVE.z + 9));

const HOUSE: Placement = { x: -3, y: 0, z: -7, yaw: 0 };
/** room for the house to grow: the hut, the cottage's room and pergola east of it, the kitchen wing on its west side
 * (a lean-to, then a walled kitchen, a scullery, and a canning hall behind: game/estate.ts) */
const HOUSE_R: Rect = { x0: HOUSE.x - 15, z0: HOUSE.z - 7.4, x1: HOUSE.x + 5.9, z1: HOUSE.z + 4.6 };
export const GARDEN: Rect = { x0: 5, z0: -11, x1: 13, z1: -5 };
export const PLOT2: Rect = { x0: 5, z0: -18.5, x1: 13, z1: -13.5 };
/** the plots the estate adds as the house grows (cottage, farmhouse, island estate) */
const PLOT3: Rect = { x0: 15.2, z0: -11, x1: 21.4, z1: -5 }, PLOT4: Rect = { x0: 15.2, z0: -18.5, x1: 21.4, z1: -13.5 }, PLOT5: Rect = { x0: -4.5, z0: -21.5, x1: 2.5, z1: -16.5 };
/** the outdoor kitchen: against the house's west wall, where its wing is built round it */
export const COOK: Rect = { x0: HOUSE.x - 8.4, z0: HOUSE.z - 1.9, x1: HOUSE.x - 4.4, z1: HOUSE.z + 2.1 };
/** the store shed (cottage), the granary (farmhouse) and the cannery (estate), by the track to the jetty */
const SHED = { x: 17.2, z: 5.6, yaw: Math.PI }, GRANARY = { x: 26.2, z: -3.9, yaw: 0 }, CANNERY = { x: 26.4, z: 7.7, yaw: Math.PI };
/** the jetty: its root on the east point, running east over deep water */
const JETTY = { x: 33.5, z: 1.6, len: 9.2 };
/** the pier runs on out from the jetty over open water, past the edge of the island's grid (so the game draws it:
 * game/estate.ts `dock`), to where any ship has sea all round her; the head a bigger dock adds along its end, and how
 * far north and south that runs */
const PIER_END = 56, HEAD = { w: 2.2, z0: -7.0, z1: 9.4 };
/** the dock's water: dug out and clear of rocks, so the boats that lie there float */
const DOCK: Rect = { x0: 34.6, z0: -14, x1: 60, z1: 12 };
/** the stone quay of the island estate, north of the jetty (a little basin between them), and the ground at its root */
const QUAY: Rect & { y: number } = { x0: 30.5, z0: -7.4, x1: 40.5, z1: -3.0, y: 0.75 };
const ROOT: Rect = { x0: 30, z0: -7.6, x1: 34.5, z1: 6.2 };
/** the boathouse, on piles over the water on the jetty's south side; the ferry stand on the shore by the jetty's root, and
 * the ferry lying further out along the pier's south side */
const BOATHOUSE: Layout["boathouse"] = { x: 38.6, y: 0.55, z: JETTY.z + 3.06, yaw: Math.PI, piles: true, slip: { x: 39.4, z: JETTY.z - 2.0, yaw: 0 } };
const FERRY: Layout["ferry"] = {
  stand: { x: 32.3, y: 0.8, z: 5.1, yaw: Math.PI }, boat: { x: 47.2, z: JETTY.z + 2.65, yaw: 0 }, land: [47.2, 0.55, JETTY.z + 0.4],
  out: [[47.6, 8.6], [51, 14.5], [60, 21], [74, 26], [90, 30]],
};
const PATHS = new Paths();
PATHS.add([[-3, -3.6], [-1, 4], [2, 12], [3, 19]]);
PATHS.add([[0, 0], [10, 1], [20, 2], [JETTY.x - 1.5, JETTY.z]], 0.9);
PATHS.add([[20, 2.2], [SHED.x, SHED.z - 2.2]], 0.7);

function natural(x: number, z: number) {
  const e = edge(x, z), rk = rocky(x, z);
  if (e < 0) {
    const steep = Math.hypot(x - JETTY.x - 6, z - JETTY.z) < 14 ? 5 : 14 - 8 * rk; // deep water off the jetty
    let h = seabed(e, -2.6, steep);
    if (inR(x, z, DOCK)) return Math.min(h, -1.3 * smooth(DOCK.x0, DOCK.x0 + 1.6, x));
    if (rk > 0.5 && -e < 5 && noise(x * 0.5, z * 0.5, 311) > 0.66) h = Math.max(h, 0.6 - (-e) * 0.2); // rocks awash
    return h;
  }
  const r = Math.hypot(x + 4, z + 6), hill = 4.2 * Math.max(0, 1 - (r / 30) ** 2) ** 1.5;
  let inland = 1.2 + hill + (noise(x * 0.07, z * 0.07, 303) - 0.5) * 1.6;
  inland = Math.max(0.6, inland);
  const ramp = smooth(0, 1.2 + 9 * (1 - rk), e);
  let h = inland * ramp;
  if (rk > 0.4) h += (noise(x * 0.35, z * 0.35, 305) - 0.35) * 0.9 * rk * smooth(0, 2.5, e);
  return h;
}

const FLATS = new Flats(24);
FLATS.add(HOUSE_R, natural(HOUSE.x, HOUSE.z), 0.8);
FLATS.add(GARDEN, natural(8, -8), 0.4); FLATS.add(PLOT2, natural(9, -16), 0.4);
FLATS.add(PLOT3, natural(18, -8), 0.4); FLATS.add(PLOT4, natural(18, -16), 0.4); FLATS.add(PLOT5, natural(-1, -19), 0.4);
FLATS.add(rect(SHED.x, SHED.z, 2.8, 2.2), natural(SHED.x, SHED.z - 1.6), 0.4);
FLATS.add(rect(GRANARY.x, GRANARY.z, 4.2, 3.0), natural(GRANARY.x - 2.5, GRANARY.z), 0.6);
FLATS.add(rect(CANNERY.x, CANNERY.z, 4.4, 3.2), natural(CANNERY.x, CANNERY.z), 0.6);
FLATS.add(ROOT, 0.75, 0.5);
/** the estate's ground, kept clear of trees and flowers */
const KEEP: Rect[] = [PLOT3, PLOT4, PLOT5, rect(SHED.x, SHED.z, 3.4, 2.6), rect(GRANARY.x, GRANARY.z, 4.6, 3.4), rect(CANNERY.x, CANNERY.z, 4.8, 3.6), ROOT, HOUSE_R];
const housePad = FLATS.list[0]!;

let lastX = NaN, lastZ = NaN, lastH = 0;
function made(x: number, z: number) {
  if (x === lastX && z === lastZ) return lastH;
  let h = natural(x, z);
  if (edge(x, z) > 0.5) h = FLATS.clamp(x, z, h);
  lastX = x; lastZ = z; lastH = qu(h, 0.1); // (to the 10 cm grid: the smoothed slopes even the steps out)
  return lastH;
}

function madeColor(x: number, z: number, h: number): RGB {
  const e = edge(x, z), rk = rocky(x, z);
  if (h < WATER_Y) return rk > 0.5 && h > -1.2 && noise(x * 0.5, z * 0.5, 311) > 0.6 ? G.rockB : seaColor(x, h);
  if (inR(x, z, GARDEN) || inR(x, z, PLOT2)) return Math.floor(z / 0.5) % 2 ? G.soil : G.furrow;
  if (inR(x, z, COOK, 0.2) || inR(x, z, HOUSE_R, 0.8)) return (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
  if (PATHS.dist(x, z) < 0) return noise(x * 0.5, z * 0.5, 23) < 0.55 ? G.dirt : G.dirtB;
  if (rk > 0.45 && e < 3.5) { const v = noise(x * 0.7, h * 1.6, 335); return v < 0.35 ? G.rockB : v < 0.7 ? G.rockA : G.rockC; }
  if (h <= 0.7 && e < 7) return h <= 0 ? G.sandWet : G.sand;
  const n = noise(x * 0.25, z * 0.25, 9);
  return n < 0.3 ? G.grassB : n > 0.72 ? G.dry : n > 0.58 ? G.grassC : G.grassA;
}
function madeInner(x: number, z: number): readonly RGB[] {
  const e = edge(x, z), rk = rocky(x, z);
  if (rk > 0.45 && e < 4) return INNER.rock;
  return e < 7 ? INNER.sand : INNER.soil;
}

/** where the rowboat is drawn up in the cove, bow to the sea (south) */
const BEACH = (() => {
  for (let dx = 0; dx < 8; dx += 1) for (const x of [COVE.x - dx, COVE.x + dx]) for (let z = 10; z < 34; z += 0.5) {
    const e = edge(x, z), h = made(x, z);
    if (e < 3 && e > 1 && h > 0.05 && h < 0.5) return { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, yaw: -Math.PI / 2 };
  }
  return { x: 3, z: 21, yaw: -Math.PI / 2 };
})();

// ── the island as you shape it (game/land.ts, 🔨 ▸ Land) ──
/** why the ground can't be shaped at a point (or painted): what is built there, the ways to it, and room for the boats */
function locked(x: number, z: number, paint: boolean): string | null {
  if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4 || edge(x, z) < -9) return "That's too far out to sea";
  if (HOME_LAYOUT.keep!.some((r) => inR(x, z, r, 0.5))) return "Keep this ground: your home, its plots and stores grow here";
  if (paint) return null;
  if (inR(x, z, WATERWAY)) return "Keep the dock's water clear for the boats";
  if (Math.hypot(x - BEACH.x, z - BEACH.z) < 4.5 || (z > BEACH.z && Math.abs(x - BEACH.x) < 4.5)) return "Keep the cove clear: your rowboat goes out here";
  if (PATHS.dist(x, z) < 0.55) return "Keep the track: it's the way to the dock and the beach";
  if (FIXED.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) return "Something is built here";
  return null;
}
/** open water kept for the ships and the ferry, east of the island */
const WATERWAY: Rect = { x0: 34, z0: -18, x1: HALF, z1: 26 };
/** what the scene built that must stay where it is (x, z, how much ground round it), noted as the kinds are made */
let FIXED: [number, number, number][] = [];
const PAINT: readonly (readonly [RGB, RGB])[] = [[G.grassA, G.grassA], [G.grassA, G.grassC], [G.sand, G.shelf], [G.dirt, G.dirtB], [G.paveA, G.paveB], [G.lush, G.grassA]];
export const LAND = new Land({
  isle: "home", half: HALF, waterY: WATER_Y, height: made, color: madeColor, inner: madeInner, locked,
  paint: (g, x, z) => PAINT[g]![g === 4 ? (Math.floor(x / 0.5) + Math.floor(z / 0.5)) & 1 : noise(x * 0.5, z * 0.5, 23) < 0.5 ? 0 : 1]!,
  sand: G.sand, wet: G.sandWet, bed: G.mid, cliff: (x, z) => (edge(x, z) >= 5 ? INNER.cliff : madeInner(x, z)),
});
export const heightAt = LAND.heightAt;
/** trees, bushes and rocks go up and down with the ground; the wild flowers give way where it is shaped or painted */
function standAt(kind: string, at: Placement): Placement | null {
  if (kind === "meadow") return LAND.touched(at.x - 1, at.z - 1, at.x + 1, at.z + 1, true) ? null : at;
  if (!/^(olive|cypress|pine|bush|outcrop)/.test(kind)) return at;
  const dy = heightAt(at.x, at.z) - made(at.x, at.z);
  return dy ? { ...at, y: at.y + dy } : at;
}

function kinds() {
  const K = new KindList(), P = new Placer(made);
  const hy = housePad.y;
  P.hold(HOUSE.x - 2, HOUSE.z, 9); // (the house itself is the game's: it grows)
  K.add("home-jetty", pier(JETTY.len), [{ x: JETTY.x, y: 0.55, z: JETTY.z, yaw: Math.PI / 2 }]);
  dockside(K, { boathouse: BOATHOUSE, ferry: FERRY });
  K.add("bench", bench(), [{ x: HOUSE.x + 7.2, y: P.at(HOUSE.x + 7.2, HOUSE.z + 5.4).y, z: HOUSE.z + 5.4, yaw: 0 }]);
  void hy;
  K.add("net-rack", netRack(43), [P.at(BEACH.x - 5, BEACH.z - 5, 0.4)]);
  P.hold(BEACH.x, BEACH.z, 5); P.hold(BEACH.x - 5, BEACH.z - 5, 2);
  // (the garden plots are fenced by the game, a plot at a time: game/estate.ts)
  for (const r of KEEP) P.hold((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / 2);
  // street lamps along the tracks (lit at dusk), and one at the jetty's root
  const lampOk = (x: number, z: number) => edge(x, z) > 1.2 && made(x, z) > 0.3 && !FLATS.on(x, z) && !KEEP.some((r) => inR(x, z, r, 0.4)) && !inR(x, z, GARDEN, 0.6) && !inR(x, z, COOK, 0.6);
  const lamps = lampsAlong(PATHS.lines, P, 11, lampOk, 5);
  if (P.free(JETTY.x - 1.2, JETTY.z - 1.6, 1)) { P.hold(JETTY.x - 1.2, JETTY.z - 1.6, 1); lamps.push({ ...P.at(JETTY.x - 1.2, JETTY.z - 1.6), yaw: Math.PI / 2 }); }
  K.add("street-lamp", streetLamp(), lamps);
  // trees: cypresses by the door, olives round the house, a stone pine on the hill, bushes on the rocks
  const ok = (m: number) => (x: number, z: number) => edge(x, z) > m && made(x, z) > 0.6 && PATHS.dist(x, z) > 0.8 && !FLATS.on(x, z) && !inR(x, z, GARDEN, 1.5) && !inR(x, z, PLOT2, 1.5) && !inR(x, z, COOK, 1.5) && !KEEP.some((r) => inR(x, z, r, 1.2));
  const cyp: Placement[] = [], pin: Placement[] = [], olv: Placement[][] = [[], []], bsh: Placement[][] = [[], []], rocks: Placement[] = [];
  for (const [x, z] of [[HOUSE.x - 15.4, HOUSE.z + 4.4], [HOUSE.x + 6.8, HOUSE.z - 1.5]] as P2[]) { cyp.push(P.at(x, z, 0.3)); P.hold(x, z, 1.4); }
  pin.push(P.at(-14, -21.5, 1.1, 1.05)); P.hold(-14, -21.5, 6);
  P.scatter(olv, 7, 400, disc(-4, -2, 24), 3.4, [0.9, 1.15], 47, ok(4));
  P.scatter(bsh, 9, 400, disc(0, -4, 30), 2.2, [0.8, 1.1], 48, ok(2));
  rocks.push(P.at(18, -14, 0.5, 0.8));
  K.add("cypress-a", cypress(81), cyp); K.add("pine-0", stonePine(151), pin);
  olv.forEach((l, i) => K.add(`olive-${i}`, olive(91 + i), l)); bsh.forEach((l, i) => K.add(`bush-${i}`, bush(171 + i), l));
  K.add("outcrop", outcrop(97), rocks);
  FIXED = [...lamps.map((l): [number, number, number] => [l.x, l.z, 1.1]), [HOUSE.x + 7.2, HOUSE.z + 5.4, 1.5], [BEACH.x - 5, BEACH.z - 5, 2]];
  // wild flowers in drifts over the grass
  const mead: Placement[][] = [[], [], []];
  for (let x = -26; x < 30; x += 2) for (let z = -30; z < 22; z += 2) {
    if (noise(x * 0.12, z * 0.12, 351) < 0.6 || !ok(3)(x, z) || !P.free(x, z, 1.8) || hash(x, z, 352) < 0.3) continue;
    mead[Math.floor(hash(x, z, 353) * 3)]!.push(P.at(x, z, Math.floor(hash(x, z, 354) * 4) * (Math.PI / 2)));
  }
  mead.forEach((l, i) => K.add("meadow", meadowPatch(5000 + i * 13, 5000 + i * 29, () => true), l));
  return K.list;
}

export const homeScene = isleScene({
  name: "home", label: "Home isle",
  half: HALF, ymin: -3.0, ymax: 16, waterY: WATER_Y,
  heightAt, groundColor: LAND.colorAt, innerOf: LAND.innerAt, kinds,
  begin: LAND.load, standAt, still: LAND.still,
  sea: { floorY: -2.6, floor: G.deepest, wade: 1.15 },
  spawn: { x: HOUSE.x + 0.5, y: housePad.y + 0.2, z: HOUSE.z + 5.2, yaw: -0.3, pitch: -0.1 },
  orbit: { yaw: 0.6, pitch: 0.7, dist: 90, tx: 2, tz: 0 },
  floor: 0.1, aoCell: 0.2,
});

/** the barrels by the kitchen and at the jetty's root (carryable: game/storage.ts) */
const homeBoxes = () => spotsAt("barrel", [{ x: COOK.x1 + 0.9, y: heightAt(COOK.x1 + 0.9, COOK.z1 + 2.0), z: COOK.z1 + 2.0, yaw: 0 }, { x: JETTY.x - 2.2, y: heightAt(JETTY.x - 2.2, JETTY.z + 1.4), z: JETTY.z + 1.4, yaw: 0.7 }]);

/** how the home isle grows with the house (game/estate.ts): the kitchen wing on the house's west wall, the plots in
 * order, the stores by the track, the jetty's pier head and the quay, and the islanders' boats that come to moor there */
const KX = HOUSE.x - 3.255;
export const ESTATE: EstatePlan = {
  kitchen: { x: KX, z: HOUSE.z },
  plots: [
    { r: GARDEN, level: 1 }, { r: PLOT2, level: 1, deed: "beds" },
    { r: PLOT3, level: 2 }, { r: PLOT4, level: 3, crops: ["Wheat", "Wheat", "Wheat"] }, { r: PLOT5, level: 4, crops: ["Tomato", "Wheat", "Onion"] },
  ],
  stores: [{ kind: "shed", at: SHED, level: 2 }, { kind: "granary", at: GRANARY, level: 3 }, { kind: "cannery", at: CANNERY, level: 4 }],
  dock: { x0: JETTY.x + JETTY.len, x1: PIER_END, z: JETTY.z, y: 0.55, head: HEAD, quay: QUAY },
  boats: [
    { cls: "skiff", at: { x: 46, z: JETTY.z - 2.0, yaw: 0 }, level: 2, paint: "#2a8686" },
    { cls: "smack", at: { x: 50.9, z: JETTY.z - 2.2, yaw: 0 }, level: 3, paint: "#d9a93a" },
    { cls: "cog", at: { x: QUAY.x0 + 6.0, z: QUAY.z0 - 2.0, yaw: 0 }, level: 4, paint: "#8a3b3b" },
  ],
  stations: [
    { at: "oven", x: KX - 7.95, z: HOUSE.z - 0.9, yaw: 0, level: 3 },
    { at: "pot", x: KX - 7.75, z: HOUSE.z + 1.6, yaw: 0, level: 3 },
    { at: "jars", x: KX - 3.5, z: HOUSE.z - 4.9, yaw: 0, level: 4 },
  ],
};

export const HOME_LAYOUT: Layout & { jetty: P2 } = {
  garden: GARDEN, cook: COOK, beach: BEACH, land: LAND, plot2: PLOT2, boxes: homeBoxes, estate: ESTATE,
  // (kept clear of your planting: the house as it grows, every plot, the stores, the rack and compost, the jetty's root)
  keep: [HOUSE_R, COOK, GARDEN, PLOT2, PLOT3, PLOT4, PLOT5, ROOT, QUAY,
    ...[SHED, GRANARY, CANNERY].map((s) => ({ x0: s.x - 3.8, z0: s.z - 3.8, x1: s.x + 3.8, z1: s.z + 3.8 })),
    ...[{ x: HOUSE.x - 11.2, z: HOUSE.z + 6.3 }, { x: 3.4, z: -15.6 }].map((s) => ({ x0: s.x - 1.5, z0: s.z - 1.5, x1: s.x + 1.5, z1: s.z + 1.5 }))].map((r) => ({ x0: r.x0 - 0.6, z0: r.z0 - 0.6, x1: r.x1 + 0.6, z1: r.z1 + 0.6 })),
  // the preserving bench inside the kitchen's west end; the drying rack in the yard; the compost by the second plot
  jars: { x: KX - 5.75, z: HOUSE.z + 1.4, yaw: Math.PI / 2 },
  rack: { x: HOUSE.x - 11.2, z: HOUSE.z + 6.3, yaw: 0 }, compost: { x: 3.4, z: -15.6, yaw: 0 },
  home: { x: HOUSE.x, z: HOUSE.z, yaw: 0 }, boathouse: BOATHOUSE, ferry: FERRY,
  // your ship's berth: off the end of the pier, 20 m out from the shore in open water, bow north, her gangplank at the pier's end
  berth: { x: PIER_END + 2.8, z: JETTY.z, yaw: Math.PI / 2, edge: [PIER_END, JETTY.z] },
  jetty: [JETTY.x + JETTY.len - 0.6, JETTY.z],
};
