/**
 * Vinara, the vineyard island out north-east: a long hill (about 130 x 85 m, 16 m high) whose south and west
 * slopes are terraced in steps of 1.2 m behind dry-stone walls, every terrace a row of vines on a trellis heavy
 * with grapes. A walled track climbs straight up through the terraces to the top. On the flat east end stand the
 * winery (a big whitewashed store full of barrels), the vintner's villa and the treading vat under the open sky;
 * a cypress avenue runs from there down to a long wooden pier with a T-head. An olive grove covers the north
 * slope, where goats graze.
 *
 * The buildings are whitewashed all over with blue doors and shutters: cubes with flat roofs stepped round the green
 * by the pier, and a chapel with a blue vault.
 *
 * North is -z; the world is 160 m square (half 80).
 */
import { stonePine, cypress, olive, bush } from "../plants";
import { pier, boat, bench } from "../harbour";
import { spotsAt, spotsAround } from "../../game/storage";
import { medHouse, medWarehouse, MED } from "../med-kit";
import { meadowPatch } from "../../farm/farm-scene";
import type { Placement } from "../../voxelcore";
import { aroundStall, type Mooring } from "../island-scene";
import type { Layout } from "../../game/layout";
import { vineRow, treadVat, crates, CRATE_STACK, VINE_LEAVES, chapel } from "./props";
import { dockside } from "./dockside";
import {
  G, INNER, hex, Flats, Paths, Placer, KindList, isleScene, lampsAlong, streetLamp, seabed, seaColor, q, smooth, noise, hash, rect, inR, disc, WATER_Y, type RGB, type Rect, type P2,
} from "./kit";

const HALF = 80;
const HILL = { x: -10, z: -2, rx: 50, rz: 34, h: 16 };
const STEP = 1.2;
/** the coast: a long oval, a little ragged */
const coastS = (x: number, z: number) => Math.hypot(x / 64, z / 42) * (1 - 0.08 * (noise(Math.atan2(z, x) * 1.5 + 9, 1, 601) - 0.5));
const edge = (x: number, z: number) => (1 - coastS(x, z)) * 50;
/** the hill before it is terraced: 0 at its foot, h at the top */
const hillD = (x: number, z: number) => Math.hypot((x - HILL.x) / HILL.rx, (z - HILL.z) / HILL.rz);
const hillH = (x: number, z: number) => HILL.h * Math.max(0, 1 - hillD(x, z) ** 2) ** 1.2;
/** the terraced side of the hill: south and west of its top */
const angle = (x: number, z: number) => Math.atan2(z - HILL.z, x - HILL.x);
const terraced = (x: number, z: number) => { const a = angle(x, z); return (a > 0.35 && a < Math.PI) || a < -2.6 ? 1 : 0; };
/** the track up through the terraces (it climbs the slope, not the steps) */
const TRACK: P2[] = [[HILL.x - 4, 30], [HILL.x - 2, 18], [HILL.x, 6], [HILL.x, -2]];
const PATHS = new Paths();
PATHS.add(TRACK, 1.3);
const VILLA = { x: 40, z: -6 }, WINERY = { x: 38, z: 10 }, VAT = { x: 28, z: 4 };
/** the white village between the green and the pier, and its chapel */
const CUBES = [{ x: 50, z: -9, yaw: -Math.PI / 2, k: 0 }, { x: 50, z: 12, yaw: Math.PI / 2, k: 1 }, { x: 33, z: -19.5, yaw: 0, k: 0 }, { x: 43.4, z: 20.6, yaw: Math.PI, k: 2 }] as const, CHAPEL = { x: 36, z: 20.5 };
const PIER = { x: 58, z: 4, len: 14 };
export const GARDEN: Rect = { x0: 24, z0: -16, x1: 32, z1: -10 };
export const COOK: Rect = rect(26, 14, 2, 2);
export const GROVE = { x: -6, z: -28, r: 16 };
const MARKET: P2 = [PIER.x - 3, PIER.z - 3];
/** the warehouse for sale by the market (game/network.ts) */
const DEPOT = { x: 60.5, y: 0.15, z: -2, yaw: -Math.PI / 2 };
/** the boathouse on piles on the pier's north side; the ferry inside the pier's head, south of it, her stand on the shore by the pier's root */
const BOATHOUSE: Layout["boathouse"] = { x: 67.4, y: 0.55, z: PIER.z - 3.06, yaw: 0, piles: true, slip: { x: 70.9, z: 0.3, yaw: Math.PI / 2 } };
PATHS.add([[PIER.x, PIER.z], [50, 3], [44, 2], [36, 0], [30, 1], [24, 4], [16, 10], [HILL.x - 4, 30]], 1.2);
PATHS.add([[44, 2], [VILLA.x, -2.5]], 1.0);

function natural(x: number, z: number) {
  const e = edge(x, z);
  if (e < 0) return seabed(e * 1.4, -2.6, 12);
  let h = 0.6 + hillH(x, z) + (noise(x * 0.06, z * 0.06, 603) - 0.5) * 1.4;
  h *= smooth(0, 5, e);
  return Math.max(0.2, h);
}
const FLATS = new Flats(30);
const vpad = FLATS.add(rect(VILLA.x, VILLA.z, 3.755, 2.755), 2.0, 0.8), wpad = FLATS.add(rect(WINERY.x, WINERY.z, 6.5, 4.0), 1.6, 0.8);
const cpads = CUBES.map((c) => FLATS.add(rect(c.x, c.z, 3.3, 3.3), Math.max(1, Math.round(natural(c.x, c.z) * 5) / 5), 0.8)), hpad = FLATS.add(rect(CHAPEL.x, CHAPEL.z, 2.5, 3.6), 1.4, 0.8);
const tpad = FLATS.add(rect(VAT.x, VAT.z, 3, 3), 1.8, 0.4);
FLATS.add(GARDEN, 2.4, 0.4); FLATS.add(COOK, 2.0, 0.4);

/** which terrace a point is on (its floor), or null off the terraces */
function terrace(x: number, z: number) {
  if (!terraced(x, z) || edge(x, z) < 6) return null;
  const h = natural(x, z);
  if (h < 1.4 || h > HILL.h - 1) return null;
  return Math.floor(h / STEP) * STEP + 0.2;
}
const standPad = FLATS.add(rect(56.9, PIER.z + 2.9, 1.7, 1.6), natural(56.9, PIER.z + 2.9), 0.3);
const FERRY: Layout["ferry"] = {
  stand: { x: 56.9, y: standPad.y, z: PIER.z + 2.9, yaw: Math.PI }, boat: { x: 70.35, z: PIER.z + 5.0, yaw: -Math.PI / 2 }, land: [73.2, 0.55, PIER.z + 2.0],
  out: [[69.4, 14.6], [71, 20], [78, 27], [90, 32], [108, 36]],
};

let lastX = NaN, lastZ = NaN, lastH = 0;
export function heightAt(x: number, z: number) {
  if (x === lastX && z === lastZ) return lastH;
  let h = natural(x, z);
  const t = terrace(x, z), pd = PATHS.dist(x, z);
  if (t !== null && pd > 0.6) h = t;
  else if (t !== null) h = Math.max(t, h - 0.1);
  if (edge(x, z) > 2) h = FLATS.clamp(x, z, h);
  lastX = x; lastZ = z; lastH = q(h);
  return lastH;
}

function groundColor(x: number, z: number): RGB {
  const h = heightAt(x, z), e = edge(x, z);
  if (h < WATER_Y) return seaColor(x, h);
  const f = FLATS.on(x, z);
  if (f === vpad || f === wpad || f === tpad || f === hpad || (f && cpads.some((c) => c === f))) return (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
  if (inR(x, z, GARDEN)) return Math.floor(z / 0.5) % 2 ? G.soil : G.furrow;
  if (inR(x, z, COOK, 0.2)) return G.paveB;
  if (PATHS.dist(x, z) < 0) return noise(x * 0.5, z * 0.5, 23) < 0.55 ? G.dirt : G.dirtB;
  if (h <= 0.7 && e < 6) return h <= 0 ? G.sandWet : G.sand;
  const t = terrace(x, z);
  if (t !== null) return noise(x * 0.6, z * 0.6, 605) < 0.5 ? G.vineSoil : G.vineSoilB;
  if (Math.hypot(x - GROVE.x, z - GROVE.z) < GROVE.r + 6) return noise(x * 0.3, z * 0.3, 607) < 0.5 ? G.dry : G.grassC;
  const n = noise(x * 0.25, z * 0.25, 609);
  return n < 0.3 ? G.grassB : n > 0.7 ? G.dry : G.grassA;
}
function innerOf(x: number, z: number): readonly RGB[] {
  if (terrace(x, z) !== null) return INNER.terrace;
  return edge(x, z) < 6 ? INNER.sand : INNER.soil;
}

/** a rowboat on the sand of the south-east shore */
const BEACH = (() => {
  for (let x = 30; x < 56; x += 1) for (let z = 10; z < 50; z += 0.5) {
    const e = edge(x, z), h = heightAt(x, z);
    if (e < 3 && e > 1 && h > 0.05 && h < 0.5) return { x, z, yaw: -Math.PI / 2 };
  }
  return { x: 40, z: 34, yaw: -Math.PI / 2 };
})();

/** the vine rows: along each terrace, in 4 m lengths turned to follow it */
let ROWS_: { x: number; y: number; z: number; yaw: number }[] | null = null;
export function rows() {
  if (ROWS_) return ROWS_;
  const ROWS: { x: number; y: number; z: number; yaw: number }[] = [];
  const near = new Map<number, { x: number; y: number; z: number }[]>(), key = (x: number, z: number) => Math.floor(x / 4) * 1000 + Math.floor(z / 4);
  const close = (x: number, z: number, f: (r: { x: number; y: number; z: number }) => boolean) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of near.get(key(x + i * 4, z + j * 4)) ?? []) if (f(r)) return true;
    return false;
  };
for (let a = -Math.PI; a < Math.PI; a += 0.005) {
  for (let d = 0.2; d < 1.05; d += 0.004) {
    const x = HILL.x + Math.cos(a) * d * HILL.rx, z = HILL.z + Math.sin(a) * d * HILL.rz;
    const t = terrace(x, z);
    if (t === null || PATHS.dist(x, z) < 1.4) continue;
    // the middle of a terrace: the same floor 0.9 m either way across it
    const nx = Math.cos(a) / HILL.rx, nz = Math.sin(a) / HILL.rz, nl = Math.hypot(nx, nz), ux = nx / nl, uz = nz / nl;
    if (terrace(x + ux * 0.9, z + uz * 0.9) !== t || terrace(x - ux * 0.9, z - uz * 0.9) !== t) continue;
    if (close(x, z, (r) => Math.hypot(r.x - x, r.z - z) < (Math.abs(r.y - t) < 0.1 ? 3.9 : 1.6))) continue;
    const row = { x, y: t, z, yaw: Math.atan2(-ux, -uz) }; // (along the terrace, across the slope: the row's x)
    ROWS.push(row); const k = key(x, z); near.set(k, [...(near.get(k) ?? []), row]);
  }
  if (ROWS.length > 320) break;
}
  return (ROWS_ = ROWS);
}

const BLUE = hex("#2f6ea5");
/** white boats with a blue strake and an eye painted each side of the bow, by the long pier */
const MOORINGS: Mooring[] = [
  { x: 69.4, z: 6.9, yaw: 0, scale: 1, seed: 95, paint: hex("#f1ede2"), rig: "oars", look: { hull: "#f1ede2", trim: "#2f6ea5", bottom: "#2f6ea5", eyes: true } },
  { x: 69.2, z: 1.0, yaw: Math.PI, scale: 1.2, seed: 96, paint: hex("#2f6ea5"), rig: "dinghy", look: { hull: "#2f6ea5", trim: "#f1ede2", bottom: "#c0452f", sail: "white", eyes: true } },
];

function kinds() {
  const K = new KindList(), P = new Placer(heightAt);
  K.add("villa", medHouse({ seed: 81, hx: 3.755, hz: 2.755, floors: 2, roof: "gable", plaster: MED.white, shutter: MED.shBlue, balcony: true, chimney: true, pots: true, cover: "lime", pitch: 0.2, doorRgb: BLUE }), [{ x: VILLA.x, y: vpad.y, z: VILLA.z, yaw: 0 }]);
  K.add("winery", medWarehouse({ seed: 82, hx: 6.5, hz: 4.0, plaster: MED.white, cover: "lime", pitch: 0.24, doorRgb: BLUE }), [{ x: WINERY.x, y: wpad.y, z: WINERY.z, yaw: Math.PI }]);
  const cube = [
    () => medHouse({ seed: 84, hx: 2.755, hz: 2.755, floors: 2, roof: "flat", plaster: MED.white, shutter: MED.shBlue, balcony: true, pots: true, doorRgb: BLUE }),
    () => medHouse({ seed: 85, hx: 3.255, hz: 2.755, floors: 1, roof: "flat", plaster: MED.white, shutter: MED.shBlue, pots: true, doorRgb: BLUE }),
    () => medHouse({ seed: 86, hx: 3.255, hz: 3.255, floors: 1, roof: "flat", plaster: MED.white, shutter: MED.shTeal, pots: true, doorRgb: MED.shTeal }),
  ];
  cube.forEach((f, i) => K.add(`vi-house-${i}`, f(), CUBES.flatMap((c, n) => (c.k === i ? [{ x: c.x, y: cpads[n]!.y, z: c.z, yaw: c.yaw }] : []))));
  K.add("chapel", chapel(), [{ x: CHAPEL.x, y: hpad.y, z: CHAPEL.z, yaw: Math.PI }]);
  for (const c of [...CUBES, CHAPEL]) P.hold(c.x, c.z, 5);
  K.add("vat", treadVat(), [{ x: VAT.x, y: tpad.y, z: VAT.z, yaw: 0 }]);
  for (const [x, z, r] of [[VILLA.x, VILLA.z, 6], [WINERY.x, WINERY.z, 8], [VAT.x, VAT.z, 3]] as const) P.hold(x, z, r);
  K.add("crates", crates(83), [P.at(WINERY.x - 4, WINERY.z - 5.5, 0.4)]);
  K.add("bench", bench(), [P.at(VILLA.x - 2, VILLA.z + 3.6)]);
  // the pier and its T-head, boats
  dockside(K, { boathouse: BOATHOUSE, ferry: FERRY, depot: DEPOT });
  K.add("pier-long", pier(PIER.len), [{ x: PIER.x, y: 0.55, z: PIER.z, yaw: Math.PI / 2 }]);
  K.add("pier", pier(8), [{ x: PIER.x + PIER.len + 1, y: 0.55, z: PIER.z - 4, yaw: 0 }]);
  K.add("boat-a", boat(62, hex("#2f6ea5")), [P.at(BEACH.x - 3, BEACH.z - 2, 1.3, 1, 0.36)]);
  // vines on every terrace (white grapes on the west slope)
  const vines: Placement[][] = [[], [], [], []];
  for (const r of rows()) vines[(r.x < HILL.x - 20 ? 2 : 0) + (hash(Math.round(r.x), Math.round(r.z), 611) < 0.5 ? 0 : 1)]!.push(r), P.hold(r.x, r.z, 2.2);
  vines.forEach((l, i) => K.add(`vines-${i}`, vineRow(4, 611 + i, i >= 2), l));
  // the cypress avenue from the pier up to the winery, the olive grove, pines on the hilltop, bushes
  const cyp: Placement[] = [];
  for (let x = 52; x > 22; x -= 4) for (const s of [-1, 1]) { const z = 3 + (x - 44) * -0.05 + s * 2.8; if (P.free(x, z, 1.2)) { cyp.push(P.at(x, z, x)); P.hold(x, z, 1.2); } }
  K.add("cypress-a", cypress(81), cyp.filter((_, i) => i % 2 === 0)); K.add("cypress-b", cypress(82, 1.15), cyp.filter((_, i) => i % 2 === 1));
  const ok = (m: number) => (x: number, z: number) => edge(x, z) > m && terrace(x, z) === null && PATHS.dist(x, z) > 1 && !FLATS.on(x, z) && heightAt(x, z) > 0.7;
  // street lamps up the track from the pier (lit at dusk)
  K.add("street-lamp", streetLamp(), lampsAlong(PATHS.lines, P, 13, (x, z) => edge(x, z) > 1.5 && terrace(x, z) === null && !FLATS.on(x, z) && heightAt(x, z) > 0.5, 4));
  const olv: Placement[][] = [[], [], []], pin: Placement[][] = [[]], bsh: Placement[][] = [[], []];
  for (let x = GROVE.x - GROVE.r; x <= GROVE.x + GROVE.r; x += 5) for (let z = GROVE.z - GROVE.r; z <= GROVE.z + GROVE.r; z += 5) {
    const jx = x + (hash(x, z, 613) - 0.5) * 1.5, jz = z + (hash(x, z, 614) - 0.5) * 1.5;
    if (Math.hypot(jx - GROVE.x, jz - GROVE.z) > GROVE.r || !ok(4)(jx, jz) || !P.free(jx, jz, 3)) continue;
    P.hold(jx, jz, 3); olv[Math.floor(hash(x, z, 615) * 3)]!.push(P.at(jx, jz, hash(x, z, 616) * 6, 0.9 + hash(x, z, 617) * 0.3));
  }
  P.scatter(pin, 4, 400, disc(HILL.x, HILL.z, 8), 6, [0.9, 1.1], 619, ok(6));
  P.scatter(bsh, 30, 2000, disc(0, 0, 66), 2.2, [0.8, 1.1], 620, ok(3));
  olv.forEach((l, i) => K.add(`olive-${i}`, olive(91 + i), l)); K.add("pine-0", stonePine(151), pin[0]!); bsh.forEach((l, i) => K.add(`bush-${i}`, bush(171 + i), l));
  const mead: Placement[][] = [[], []];
  for (let x = -60; x < 60; x += 2) for (let z = -40; z < 40; z += 2) {
    if (noise(x * 0.1, z * 0.1, 621) < 0.64 || !ok(3)(x, z) || !P.free(x, z, 1.8) || hash(x, z, 622) < 0.4) continue;
    mead[Math.floor(hash(x, z, 623) * 2)]!.push(P.at(x, z, Math.floor(hash(x, z, 624) * 4) * (Math.PI / 2)));
  }
  mead.forEach((l, i) => K.add("meadow", meadowPatch(7000 + i * 13, 7000 + i * 29, () => true), l));
  return K.list;
}

export const vinaraScene = isleScene({
  name: "vinara", label: "Vinara",
  half: HALF, ymin: -3.0, ymax: 30, waterY: WATER_Y,
  heightAt, groundColor, innerOf, kinds, leaves: VINE_LEAVES,
  sea: { floorY: -2.6, floor: G.deepest, wade: 1.15 },
  spawn: { x: PIER.x + 4, y: 0.75, z: PIER.z, yaw: Math.PI / 2, pitch: -0.05 },
  orbit: { yaw: 0.6, pitch: 0.7, dist: 170, tx: 0, tz: 0 },
});

/** the barrels by the treading vat, at the winery door and on the pier's end, and the crates by the winery
 * (carryable: game/storage.ts) */
function vinaraBoxes() {
  const at = (x: number, z: number, yaw = 0) => ({ x, y: heightAt(x, z), z, yaw });
  return [
    ...spotsAt("barrel", [at(VAT.x + 2.2, VAT.z - 1), at(VAT.x + 2.6, VAT.z, 1), at(VAT.x + 2.2, VAT.z + 1, 2), at(WINERY.x - 7.5, WINERY.z + 2), at(WINERY.x - 7.6, WINERY.z + 3, 1),
      { x: PIER.x + PIER.len - 2, y: 0.55, z: PIER.z + 0.5, yaw: 0 }]),
    ...spotsAround(at(WINERY.x - 4, WINERY.z - 5.5, 0.4), CRATE_STACK),
  ];
}

export const VINARA_LAYOUT: Layout = {
  garden: GARDEN, cook: COOK, beach: BEACH, boxes: vinaraBoxes, moorings: MOORINGS,
  // (along the outer side of the pier head, in deep water: beside the long pier she lay on the shore)
  boathouse: BOATHOUSE, ferry: FERRY, depot: DEPOT,
  berth: { x: PIER.x + PIER.len + 4.8, z: PIER.z, yaw: Math.PI / 2, edge: [PIER.x + PIER.len + 2, PIER.z] },
  // the Vintage Feast's fair (game/festivals.ts): the green north of the villa
  fair: { x: 44, z: -17, r: 3.2 },
  regulars: aroundStall({ x: MARKET[0], z: MARKET[1], yaw: Math.PI / 2 }, [[2.9, 1.4], [-2.4, 1.6], [0.4, 3.0]]),
  market: { x: MARKET[0], z: MARKET[1], yaw: Math.PI / 2, name: "Vinara pier" },
};
/** where things are, for the islanders (folk.ts) */
export const VINARA_SPOTS = { rows, vat: VAT, winery: WINERY, villa: VILLA, pier: PIER, grove: GROVE, market: MARKET, track: TRACK };
