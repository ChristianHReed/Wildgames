/**
 * The island: a small Mediterranean town on the south shore of an island in a clear turquoise sea.
 *
 * Like the farm this file only DESCRIBES the scene (see farm/scene.ts): a height and colour function written
 * straight into the world grid in 20 cm steps, and kinds of things placed many times. North is -z.
 *  - The land: a rough round island (radius 27–38 m round (0, -2)) with a hill in the north-west (a windmill on
 *    top), rocky shores and cliffs to the north, a sandy beach by the harbour, a shallow shelf of sand and sea
 *    grass round it that falls to 2.2 m deep.
 *  - The town climbs from the quay (0.6 m) to the church (2.2 m): a paved square with a fountain, the church and its
 *    bell tower, nine stone houses (five kinds: plastered white, ochre, pink, yellow, rose; gable roofs of barrel
 *    tiles or flat terraces), cobbled lanes, a path of cypresses up to the windmill.
 *  - The harbour: a stone quay and mole round a cove, a wooden pier, fishing boats, barrels.
 *  - Nature: stone pines, cypresses, an olive grove, a birch grove, spruces on the north slope, flower meadows
 *    (the farm's), and a small wheat field.
 * The sea is not cellular water: the viewer draws one surface out to the horizon at the water line, so anything
 * below it (a hole dug on the beach too) is under water. The fountain's basin is cellular water.
 */
import { Tris, hex, rng, noise, part, birch, spruce, meadowPatch, wheatPatch, fenceSegment, smoothKinds, SWAY, type Kind, type Part } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import type { Scene } from "../farm/scene";
import { medHouse, medChurch, medTower, medFountain, medWindmill, MED, FOUNTAIN } from "./med-kit";
import { pier, boat, barrel, bench } from "./harbour";
import { stonePine, cypress, olive, LEAVES } from "./plants";

type RGB = readonly [number, number, number];
void Tris; void part;

const HALF = 52, WATER_Y = -0.06, GU = 0.2, FLOOR_Y = -2.2;
const CX = 0, CZ = -2;
const q = (h: number) => Math.round(h / GU) * GU;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number, s: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

// ───────────────────────── layout ─────────────────────────

type Rect = { x0: number; z0: number; x1: number; z1: number };
const inR = (x: number, z: number, r: Rect, m = 0) => x >= r.x0 - m && x < r.x1 + m && z >= r.z0 - m && z < r.z1 + m;
const QUAY: Rect = { x0: 4.5, z0: 19, x1: 24, z1: 21.4 };
const MOLE: Rect = { x0: 24, z0: 19, x1: 26.4, z1: 34 };
const COVE = { x0: 0, x1: 24, z0: 21.4 };
const PLAZA: Rect = { x0: 6, z0: 5, x1: 18, z1: 12 };
const STREET: Rect = { x0: 10.6, z0: 11, x1: 13.4, z1: 19 };
const FIELD: Rect = { x0: -20, z0: 8, x1: -10, z1: 16 };
const FOUNT = { x: 12, z: 8 };
const MILL = { x: -10, z: -12 };
/** the path from the square up to the windmill */
const PATH: [number, number][] = [[6, 8], [-1, 4.5], [-7.5, -1.5], [-10.5, -7.5], [-10, -9.5]];

/** the town's level: the quay at 0.6 m, rising to 2.2 m at the church */
const townY = (z: number) => q(0.6 + 1.6 * smooth(19, 2, z));

/** a building: kind, middle, turn (quarter turns), half sizes before turning */
type B = { kind: string; x: number; z: number; yaw: number; hx: number; hz: number; y?: number };
const BUILDINGS: B[] = [
  { kind: "house-d", x: -0.5, z: 15.7, yaw: 0, hx: 2.255, hz: 3.255 },
  { kind: "house-a", x: 5.7, z: 16.2, yaw: 0, hx: 3.755, hz: 2.755 },
  { kind: "house-b", x: 16.4, z: 16.2, yaw: 0, hx: 2.755, hz: 2.755 },
  { kind: "house-g", x: 21.6, z: 15.7, yaw: 0, hx: 2.255, hz: 3.255 },
  { kind: "house-e", x: 2.4, z: 8, yaw: Math.PI / 2, hx: 3.255, hz: 3.255 },
  { kind: "house-c", x: 21.2, z: 8, yaw: -Math.PI / 2, hx: 3.755, hz: 2.755 },
  { kind: "house-b", x: 2.8, z: -1.0, yaw: 0, hx: 2.755, hz: 2.755 },
  { kind: "house-f", x: 23.5, z: -0.4, yaw: -Math.PI / 2, hx: 3.255, hz: 2.755 },
  { kind: "house-c", x: -6.0, z: 6.0, yaw: Math.PI / 2, hx: 3.755, hz: 2.755 },
  { kind: "house-d", x: -3.2, z: -4.5, yaw: 0, hx: 2.255, hz: 3.255 },
  { kind: "church", x: 12, z: -2.6, yaw: -Math.PI / 2, hx: 6.255, hz: 4.255 },
  { kind: "tower", x: 19.0, z: -5.5, yaw: 0, hx: 1.755, hz: 1.755 },
];
/** a building's footprint in the world (turned by quarter turns) */
const foot = (b: B): Rect => {
  const turned = Math.abs(Math.sin(b.yaw)) > 0.5, ex = turned ? b.hz : b.hx, ez = turned ? b.hx : b.hz;
  return { x0: b.x - ex, z0: b.z - ez, x1: b.x + ex, z1: b.z + ez };
};

// ───────────────────────── terrain ─────────────────────────

/** the coast's distance from the middle, by direction: rough, and never too close on the town's side */
function coastR(x: number, z: number) {
  const a = Math.atan2(z - CZ, x - CX), c = Math.cos(a), s = Math.sin(a);
  return 27 + 8 * noise(c * 1.7 + 20, s * 1.7 + 20, 41) + 3 * Math.max(0, s) ** 2;
}
/** 0 in the south, 1 along the rocky north shore */
const rocky = (z: number) => smooth(-8, -20, z);

/** the land before the town is cut into it */
function natural(x: number, z: number) {
  const d = Math.hypot(x - CX, z - CZ), R = coastR(x, z), e = R - d, rk = rocky(z);
  if (e < 0) { // the sea bed: a shelf of sand that falls to FLOOR_Y; rocks off the north shore
    let h = -0.2 - 2.0 * smooth(0, 14 - 6 * rk, -e);
    if (rk > 0.3 && -e < 7 && noise(x * 0.45, z * 0.45, 77) > 0.7) h = Math.max(h, 0.6 * rk - (-e) * 0.12);
    return h;
  }
  let h = 1.6 * smooth(0, 9 - 5 * rk, e) + rk * 1.6 * smooth(0, 3.5, e);
  h += 4.4 * Math.max(0, 1 - (Math.hypot(x - MILL.x, z - MILL.z) / 19) ** 2) ** 2;
  h += (noise(x * 0.07, z * 0.07, 5) - 0.5) * 1.2 * smooth(0, 6, e);
  if (rk > 0.2) h += (noise(x * 0.35, z * 0.35, 9) - 0.4) * 1.1 * rk * smooth(0, 3, e);
  return h;
}

const PADS = BUILDINGS.map((b) => ({ r: foot(b), y: b.kind === "church" || b.kind === "tower" ? townY(-2.6) : townY(b.z) }));
const MILLPAD = { r: { x0: MILL.x - 2.6, z0: MILL.z - 2.6, x1: MILL.x + 2.6, z1: MILL.z + 2.6 }, y: q(natural(MILL.x, MILL.z)) };
const FIELDY = q(natural((FIELD.x0 + FIELD.x1) / 2, (FIELD.z0 + FIELD.z1) / 2));
const townMask = (x: number, z: number) => z > 21.4 ? 0 : smooth(0, 4, Math.min(x + 9, 28 - x, z + 10));

function segDist(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
const pathDist = (x: number, z: number) => Math.min(...PATH.slice(1).map((p, i) => segDist(x, z, PATH[i]!, p)));

/** flat places (with the margin they are flat for): building pads, the square, the windmill's knoll, the field */
const FLATS = [
  ...PADS.map((p) => ({ r: p.r, y: p.y, m: 0.6 })),
  { r: PLAZA, y: townY(8), m: 0 }, { r: MILLPAD.r, y: MILLPAD.y, m: 0 }, { r: FIELD, y: FIELDY, m: 0.6 },
];
/** how far outside a rectangle */
const out = (x: number, z: number, r: Rect) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

function level(x: number, z: number) {
  for (const f of FLATS) if (inR(x, z, f.r, f.m)) return f.y;
  if (inR(x, z, QUAY) || inR(x, z, MOLE)) return 0.6;
  let h = natural(x, z);
  const b = townMask(x, z);
  if (b > 0) h = h * (1 - b) + townY(z) * b;
  // round every flat place the ground climbs or falls at most 0.36 m a metre: steps of one 20 cm cube, never more,
  // so every door, the square and the windmill can be walked up to
  for (const f of FLATS) {
    const d = out(x, z, f.r) - f.m;
    const k = 0.36 * d + 0.08; h = f.y + Math.max(-k, Math.min(k, h - f.y));
  }
  if (x > COVE.x0 && x < COVE.x1 && z >= COVE.z0) { // the cove: a beach in its west, deep water by the quay
    const hc = -0.5 - 1.1 * smooth(21.4, 25, z), w = smooth(0.5, 5.5, x);
    h = Math.min(h, 0.1 * (1 - w) + hc * w);
  }
  return h;
}
export const heightAt = (x: number, z: number) => q(level(x, z));

// ───────────────────────── colours ─────────────────────────

const G = {
  grassA: hex("#8aa94f"), grassB: hex("#7a9a45"), grassC: hex("#9fb65e"), dry: hex("#b4b06d"),
  sand: hex("#e6d6a8"), sandWet: hex("#d2c08e"), shelf: hex("#ddcd9d"), shelfB: hex("#cbbf92"), mid: hex("#b4b08a"), deep: hex("#5f8a88"), deepest: hex("#3f6a74"),
  weed: hex("#56704a"), weedB: hex("#4a6442"), pebble: hex("#a59d8a"),
  rockA: hex("#9b958b"), rockB: hex("#878178"), rockC: hex("#aba497"),
  cobA: hex("#ab9f8b"), cobB: hex("#9c907c"), cobC: hex("#b8ac96"),
  paveA: hex("#d5ccb8"), paveB: hex("#c9bfaa"), quayA: hex("#bcb19b"), quayB: hex("#ada28d"), quayC: hex("#c8bea9"), kerb: hex("#d9d0bc"),
  dirt: hex("#b9a079"), dirtB: hex("#a88f69"), soil: hex("#7a5a3a"), furrow: hex("#654a30"),
};

export function groundColor(x: number, z: number): RGB {
  const h = heightAt(x, z), d = Math.hypot(x - CX, z - CZ), e = coastR(x, z) - d, rk = rocky(z);
  const cell = (s: number, seed: number) => hash(Math.floor(x / s), Math.floor(z / s), seed);
  if (inR(x, z, QUAY) || inR(x, z, MOLE)) { // big paving stones, a kerb along the water
    const edge = (inR(x, z, QUAY) && z > QUAY.z1 - 0.3 && x < MOLE.x0) || (inR(x, z, MOLE) && z > QUAY.z1 && (x < MOLE.x0 + 0.3 || x > MOLE.x1 - 0.3 || z > MOLE.z1 - 0.3));
    if (edge) return G.kerb;
    const v = hash(Math.floor(x / 0.6), Math.floor(z / 0.4 + (Math.floor(x / 0.6) % 2) * 0.5), 3);
    return v < 0.33 ? G.quayA : v < 0.66 ? G.quayB : G.quayC;
  }
  if (h < WATER_Y) {
    const dep = -h;
    if (x > COVE.x0 && x < COVE.x1 && z > COVE.z0 && dep > 0.4) return cell(0.3, 5) < 0.5 ? G.pebble : G.shelfB;
    if (rk > 0.4 && h > -1.2 && noise(x * 0.45, z * 0.45, 77) > 0.62) return cell(0.4, 7) < 0.5 ? G.rockA : G.rockB;
    if (dep < 0.45) return noise(x * 1.7, z * 1.7, 11) < 0.5 ? G.shelf : G.sand;
    if (dep < 1.2) return noise(x * 0.3, z * 0.3, 13) > 0.62 ? (cell(0.4, 9) < 0.5 ? G.weed : G.weedB) : noise(x * 1.3, z * 1.3, 15) < 0.5 ? G.shelfB : G.mid;
    return dep < 1.8 ? G.deep : G.deepest;
  }
  for (const p of PADS) if (inR(x, z, p.r, 0.6)) return cell(0.5, 17) < 0.5 ? G.paveA : G.paveB;
  if (inR(x, z, PLAZA, 0.2)) {
    const r = Math.hypot(x - FOUNT.x, z - FOUNT.z);
    if (r > 2.3 && r < 2.7) return G.kerb; // a ring of light stone round the fountain
    return (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
  }
  if (inR(x, z, FIELD)) return Math.floor(z / 0.3) % 2 ? G.soil : G.furrow;
  if (townMask(x, z) > 0.5 && !(x > COVE.x0 && z > COVE.z0)) { const v = cell(0.2, 21); return v < 0.33 ? G.cobA : v < 0.66 ? G.cobB : G.cobC; }
  if (inR(x, z, MILLPAD.r) || pathDist(x, z) < 1.0) return cell(0.3, 23) < 0.6 ? G.dirt : G.dirtB;
  if (rk > 0.3 && (e < 5 || noise(x * 0.3, z * 0.3, 31) > 0.66)) { const v = noise(x * 0.9, z * 0.9, 33); return v < 0.4 ? G.rockB : v < 0.7 ? G.rockA : G.rockC; }
  if (h <= 0.4 && e < 6) return h <= 0 ? G.sandWet : G.sand;
  if (x > COVE.x0 && z > COVE.z0 - 1) return G.sand;
  const n = noise(x * 0.25, z * 0.25, 9);
  return n < 0.3 ? G.grassB : n > 0.72 ? G.dry : n > 0.58 ? G.grassC : G.grassA;
}

// ───────────────────────── things ─────────────────────────

function islandKinds(): Kind[] {
  const kinds: Kind[] = [];
  const add = (name: string, parts: Part[], at: Placement[]) => { if (at.length) kinds.push({ name, parts, at }); };
  const at = (x: number, z: number, yaw = 0, scale = 1, dy = 0): Placement => ({ x, y: heightAt(x, z) + dy, z, yaw, scale });

  // the town
  const house: Record<string, () => Part[]> = {
    "house-a": () => medHouse({ seed: 11, hx: 3.755, hz: 2.755, floors: 2, roof: "gable", plaster: MED.white, shutter: MED.shBlue, balcony: true, chimney: true, pots: true }),
    "house-b": () => medHouse({ seed: 12, hx: 2.755, hz: 2.755, floors: 2, roof: "flat", plaster: MED.ochre, shutter: MED.shGreen, pots: true }),
    "house-c": () => medHouse({ seed: 13, hx: 3.755, hz: 2.755, floors: 1, roof: "gable", plaster: MED.pink, shutter: MED.shBrown, chimney: true, pots: true }),
    "house-d": () => medHouse({ seed: 14, hx: 2.255, hz: 3.255, floors: 3, roof: "gable", plaster: MED.yellow, shutter: MED.shTeal, balcony: true, door: 0 }),
    "house-e": () => medHouse({ seed: 15, hx: 3.255, hz: 3.255, floors: 2, roof: "flat", plaster: MED.white, shutter: MED.shBlue, balcony: true, pots: true }),
    "house-f": () => medHouse({ seed: 16, hx: 3.255, hz: 2.755, floors: 2, roof: "gable", plaster: MED.rose, shutter: MED.shGreen, balcony: true, chimney: true }),
    "house-g": () => medHouse({ seed: 17, hx: 2.255, hz: 3.255, floors: 3, roof: "gable", plaster: MED.pink, shutter: MED.shGreen, balcony: true, door: 1, pots: true }),
    church: medChurch, tower: medTower,
  };
  const byKind = new Map<string, Placement[]>();
  for (const b of BUILDINGS) { const l = byKind.get(b.kind) ?? []; l.push({ x: b.x, y: PADS[BUILDINGS.indexOf(b)]!.y, z: b.z, yaw: b.yaw }); byKind.set(b.kind, l); }
  for (const [k, l] of byKind) add(k, house[k]!(), l);
  const PY = townY(8);
  add("fountain", medFountain(), [{ x: FOUNT.x, y: PY, z: FOUNT.z, yaw: 0 }]);
  add("windmill", medWindmill(), [{ x: MILL.x, y: MILLPAD.y, z: MILL.z, yaw: 0.25 }]);
  add("bench", bench(), [{ x: 8.2, y: PY, z: 5.0, yaw: 0 }, { x: 15.8, y: PY, z: 5.0, yaw: 0 }, { x: 7.0, y: PY, z: 10.5, yaw: Math.PI / 2 }, { x: 14.5, y: 0.6, z: 19.6, yaw: 0 }]);

  // the harbour
  add("pier", pier(8), [{ x: 12, y: 0.55, z: QUAY.z1, yaw: 0 }]);
  add("boat-a", boat(61, hex("#2f6fa8")), [{ x: 8.2, y: WATER_Y, z: 24.6, yaw: 0.12 }, { x: 19.4, y: WATER_Y, z: 28.2, yaw: 1.45 }]);
  add("boat-b", boat(62, hex("#3b7d5c")), [{ x: 15.9, y: WATER_Y, z: 25.2, yaw: Math.PI - 0.08 }, { x: 1.6, y: heightAt(1.6, 24.2) + 0.36, z: 24.2, yaw: 2.0 }]);
  add("boat-c", boat(63, hex("#e0b43c")), [{ x: 21.4, y: WATER_Y, z: 23.4, yaw: 0.05 }]);
  add("barrel", barrel(), [at(7.4, 20.1), at(7.95, 20.5, 0.7), at(18.6, 20.0, 0.3), at(25.2, 22.5, 1.1)]);

  // nature: keep clear of the town, the square, paths, the field, the beach and each other
  const busy = (x: number, z: number, m: number) => BUILDINGS.some((b) => inR(x, z, foot(b), m)) || inR(x, z, PLAZA, m) || inR(x, z, STREET, m) || inR(x, z, QUAY, m) ||
    inR(x, z, FIELD, m + 0.6) || inR(x, z, MILLPAD.r, m) || pathDist(x, z) < 1.2 + m * 0.5 || (x > COVE.x0 - 2 && z > COVE.z0 - 1);
  const land = (x: number, z: number, m: number) => coastR(x, z) - Math.hypot(x - CX, z - CZ) > m && heightAt(x, z) > 0.35;
  const placed: [number, number, number][] = [];
  const free = (x: number, z: number, r: number) => placed.every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > Math.max(r, pr));
  const put = (list: Placement[], x: number, z: number, r: number, scale: number, rot: number) => { placed.push([x, z, r]); list.push(at(x, z, rot, scale, -0.05)); };

  // cypresses along the path to the windmill, and by the church
  const cyp: Placement[][] = [[], []], cr = rng(71);
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1]!, b = PATH[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    for (let t = 2; t < L; t += 4.2) for (const sg of [-1, 1]) {
      const x = a[0] + ((b[0] - a[0]) * t) / L + nx * sg * 1.9, z = a[1] + ((b[1] - a[1]) * t) / L + nz * sg * 1.9;
      if (BUILDINGS.some((bb) => inR(x, z, foot(bb), 0.8)) || inR(x, z, PLAZA, 0.5) || inR(x, z, MILLPAD.r, 0.8) || !land(x, z, 2)) continue;
      put(cyp[Math.floor(cr() * 2)]!, x, z, 1.4, 0.9 + cr() * 0.2, cr() * 6);
    }
  }
  for (const [x, z] of [[7.0, -8.0], [16.9, -9.7], [16.6, 2.6]] as const) put(cyp[0]!, x, z, 1.4, 1, 1);
  add("cypress-a", cypress(81), cyp[0]!); add("cypress-b", cypress(82, 1.15), cyp[1]!);

  // an olive grove on the east slope, in loose rows
  const olv: Placement[][] = [[], [], []], orr = rng(72);
  for (let x = 6; x < 30; x += 4.3) for (let z = -26; z < -10; z += 4.3) {
    const tx = x + (orr() - 0.5) * 1.4, tz = z + (orr() - 0.5) * 1.4;
    if (orr() < 0.12 || busy(tx, tz, 1.5) || !land(tx, tz, 3.5) || !free(tx, tz, 3)) continue;
    put(olv[Math.floor(orr() * 3)]!, tx, tz, 3, 0.9 + orr() * 0.3, orr() * 6);
  }
  olv.forEach((l, i) => add(`olive-${i}`, olive(91 + i), l));
  // olives in the town's corners
  for (const [x, z] of [[-4.0, 10.5], [26.5, 6.0]] as const) put(olv[0]!, x, z, 2.5, 0.85, 2);

  // a birch grove in the west, spruces on the cold north slope
  const bir: Placement[][] = [[], [], []], br = rng(73);
  for (let k = 0; k < 400 && bir.flat().length < 12; k++) {
    const a = br() * Math.PI * 2, d = br() * 7, x = -24 + Math.cos(a) * d, z = 2 + Math.sin(a) * d;
    if (busy(x, z, 0.5) || !land(x, z, 2.5) || !free(x, z, 2.3)) continue;
    put(bir[Math.floor(br() * 3)]!, x, z, 2.3, 0.85 + br() * 0.3, br() * 6);
  }
  bir.forEach((l, i) => add(`birch-${i}`, birch(131 + i, i + 1), l));
  const spr: Placement[][] = [[], []], sr = rng(74);
  for (let k = 0; k < 600 && spr.flat().length < 14; k++) {
    const x = -30 + sr() * 26, z = -34 + sr() * 14;
    if (busy(x, z, 0.5) || !land(x, z, 3) || !free(x, z, 2.6) || Math.hypot(x - MILL.x, z - MILL.z) < 6) continue;
    put(spr[Math.floor(sr() * 2)]!, x, z, 2.6, 0.75 + sr() * 0.3, sr() * 6);
  }
  add("spruce-a", spruce(141, 0.9), spr[0]!); add("spruce-b", spruce(142, 1.05), spr[1]!);

  // stone pines over the rest of the island, well apart
  const pin: Placement[][] = [[], [], []], pr = rng(75);
  for (let k = 0; k < 3000 && pin.flat().length < 22; k++) {
    const x = -HALF + pr() * HALF * 2, z = -HALF + pr() * HALF * 2;
    if (busy(x, z, 2.5) || !land(x, z, 4) || !free(x, z, 6.5) || Math.hypot(x - MILL.x, z - MILL.z) < 7) continue;
    put(pin[Math.floor(pr() * 3)]!, x, z, 6.5, 0.85 + pr() * 0.3, pr() * 6);
  }
  // two pines framing the beach by the harbour, one by the square
  put(pin[0]!, -3.6, 21.0, 4, 1.0, 0.4); put(pin[1]!, -7.5, 15.5, 4, 0.95, 2.2);
  pin.forEach((l, i) => add(`pine-${i}`, stonePine(151 + i), l));

  // a small wheat field behind a wooden fence, in the west
  const wheat: Placement[][] = [[], [], [], []], wr = rng(76);
  for (let x = FIELD.x0 + 1; x < FIELD.x1; x += 2) for (let z = FIELD.z0 + 1; z < FIELD.z1; z += 2) wheat[Math.floor(wr() * 4)]!.push({ x, y: FIELDY, z, yaw: wr() < 0.5 ? 0 : Math.PI });
  wheat.forEach((l, i) => add("wheat", wheatPatch(3000 + i * 17, 3000 - i * 23), l));
  const fence: Placement[] = [], F = { x0: FIELD.x0 - 0.5, x1: FIELD.x1 + 0.5, z0: FIELD.z0 - 0.5, z1: FIELD.z1 + 0.5 };
  for (let x = F.x0; x < F.x1 - 0.1; x += 2) { fence.push({ x, y: FIELDY, z: F.z0, yaw: 0 }); if (Math.abs(x + 1 - (F.x0 + F.x1) / 2) > 1.5) fence.push({ x, y: FIELDY, z: F.z1, yaw: 0 }); }
  for (let z = F.z0; z < F.z1 - 0.1; z += 2) { fence.push({ x: F.x0, y: FIELDY, z: z + 2, yaw: Math.PI / 2 }); fence.push({ x: F.x1, y: FIELDY, z: z + 2, yaw: Math.PI / 2 }); }
  add("fence", fenceSegment(), fence);

  // flower meadows on the open hillsides (the farm's meadow patches, a few kinds reused)
  const mead: Placement[][] = [[], [], [], [], [], []], mr = rng(77);
  let nm = 0;
  for (let x = -40; x < 40 && nm < 90; x += 2) for (let z = -40; z < 30 && nm < 90; z += 2) {
    if (noise(x * 0.11, z * 0.11, 51) < 0.56 || busy(x, z, 1) || !land(x, z, 3) || rocky(z) > 0.6) continue;
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.8)) continue;
    mead[Math.floor(mr() * 6)]!.push(at(x, z, Math.floor(mr() * 4) * (Math.PI / 2))); nm++;
  }
  mead.forEach((l, i) => add("meadow", meadowPatch(4000 + i * 13, 4000 + i * 29, () => true), l));
  return smoothKinds(kinds);
}

/** the island as a scene (see farm/scene.ts) */
export const islandScene: Scene = {
  name: "island", label: "island",
  half: HALF, haze: 0.4, ymin: -2.4, ymax: 13.6, waterY: WATER_Y,
  heightAt, groundColor, kinds: islandKinds,
  sway: { stalk: SWAY.stalk, leaf: () => [...SWAY.leaf(), ...LEAVES] },
  pools: [[FOUNT.x - FOUNTAIN.r, townY(8) + 0.1, FOUNT.z - FOUNTAIN.r, FOUNT.x + FOUNTAIN.r, townY(8) + FOUNTAIN.water, FOUNT.z + FOUNTAIN.r, 1]],
  sea: { floorY: FLOOR_Y, floor: G.deepest, wade: 1.15 },
  spawn: { x: 12, y: 0.8, z: 20.4, yaw: 0, pitch: 0.06 },
  orbit: { yaw: 0.55, pitch: 0.62, dist: 72, tx: 4, tz: 2 },
};
