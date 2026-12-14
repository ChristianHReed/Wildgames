/**
 * The island: a harbour town on the south shore of a hilly island in a clear turquoise sea, about 200 m across
 * (the world is 232 m square). Like the farm this file only DESCRIBES the scene (see farm/scene.ts): a height and
 * colour function written straight into the world grid in 20 cm steps, and kinds of things placed many times.
 * North is -z.
 *
 * Layout, after the references Christian sent and the places they come from:
 *  - The port is Carthage's: a long rectangular trade harbour opens to the sea between two moles with towers at
 *    their heads, and leads through a channel into a round naval harbour, ringed by covered ship sheds, with a
 *    round island in the middle (the admiral's tower) joined to the ring by a footbridge. Town houses line the
 *    quays and the street round the ring; west of it, the square with its fountain, the church and bell tower.
 *  - The land is a Greek island's: a wooded hill in the north-west, a ridge of windmills above the town (a row
 *    of them on the skyline, as on Mykonos or Ios), the rest a patchwork of small fields (wheat, pasture, ploughed
 *    earth, stubble) edged with hedgerows and dotted with white farmhouses with red roofs.
 *  - The east coast has a curved bay of white sand with a fishing hamlet above it.
 *  - The north coast is high cliffs, with a sandy path along the top between low dry-stone walls, wild flowers,
 *    a lone fir on a headland and a rock outcrop.
 * Dirt roads join the town, the windmills, the farms, the hamlet and the cliff path. The sea is not cellular
 * water: the viewer draws one surface out to the horizon at the water line, so anything below it is under water
 * (the harbour basins are the ground dug down). The fountain's basin is cellular water.
 */
import { hex, rng, noise, birch, spruce, meadowPatch, wheatPatch, fenceSegment, smoothKinds, SWAY, type Kind, type Part } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import type { Scene } from "../farm/scene";
import { medHouse, medChurch, medTower, medFountain, medWindmill, MED, FOUNTAIN } from "./med-kit";
import { pier, boat, barrel, bench, boatDry, shipSheds, lowWall, outcrop } from "./harbour";
import { stonePine, cypress, olive, bush, LEAVES } from "./plants";

type RGB = readonly [number, number, number];

const HALF = 116, WATER_Y = -0.06, GU = 0.2, FLOOR_Y = -2.2, BASIN = -2.0, QUAY_Y = 0.6;
const q = (h: number) => Math.round(h / GU) * GU;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number, s: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const r10 = (v: number) => Math.round(v * 10) / 10;

// ───────────────────────── layout ─────────────────────────

type Rect = { x0: number; z0: number; x1: number; z1: number };
const inR = (x: number, z: number, r: Rect, m = 0) => x >= r.x0 - m && x < r.x1 + m && z >= r.z0 - m && z < r.z1 + m;
/** how far outside a rectangle */
const out = (x: number, z: number, r: Rect) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

/** the round naval harbour: its middle, the island in it, the water, the ring of ship sheds */
const HC = { x: 0, z: 30 }, ISLE_R = 6.5, RING_R0 = 15.5, RING_R1 = 19.5;
/** the channel into it from the trade harbour, and the trade harbour, which runs out to the sea */
const CHAN: Rect = { x0: -4.5, z0: 38, x1: 4.5, z1: 46 };
const TRADE: Rect = { x0: -8.5, z0: 44, x1: 8.5, z1: 130 };
/** the quays along the trade harbour, running out into the sea as moles */
const QUAYW: Rect = { x0: -12.6, z0: 40, x1: -8.5, z1: 106 }, QUAYE: Rect = { x0: 8.5, z0: 40, x1: 12.6, z1: 106 };
const PLAZA: Rect = { x0: -48, z0: 19, x1: -34, z1: 31 };
const FOUNT = { x: -41, z: 25 };
const BAY = { x: 100, z: 4, r: 30 };
const HILL = { x: -42, z: -38, r: 46, h: 12 }, RIDGE = { x: 22, z: -18, r: 24, h: 6 };
const MILLS = [{ x: 13, z: -11 }, { x: 21, z: -17 }, { x: 29, z: -23 }];
/** reserved for the cooking game: a vegetable garden, an oven and cooking spot, a launch for a rowboat */
const GARDEN: Rect = { x0: -31, z0: 51, x1: -23, z1: 57 }, COOK: Rect = { x0: -31, z0: 44, x1: -27, z1: 48 };
const FIELDS: Rect[] = [{ x0: 34, z0: -52, x1: 46, z1: -42 }, { x0: -82, z0: 22, x1: -70, z1: 32 }];

const harbourWater = (x: number, z: number) => {
  const r = Math.hypot(x - HC.x, z - HC.z);
  return r > ISLE_R && ((r < RING_R0) || inR(x, z, CHAN) || inR(x, z, TRADE));
};
/** how far from the harbour (the ring's outside, the channel, the trade harbour and its quays) */
const harbourDist = (x: number, z: number) => Math.max(0, Math.min(Math.hypot(x - HC.x, z - HC.z) - RING_R1, out(x, z, CHAN), out(x, z, { x0: -12.6, z0: 44, x1: 12.6, z1: 106 })));

/** the coast's distance from the middle, by direction */
function coastR(x: number, z: number) {
  const a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a);
  return 84 + 12 * noise(c * 1.5 + 20, s * 1.5 + 20, 41) + 6 * Math.max(0, s) ** 3;
}
/** metres inside the coast (negative: out at sea): the island's round coast, less the east bay */
const edge = (x: number, z: number) => Math.min(coastR(x, z) - Math.hypot(x, z), Math.hypot(x - BAY.x, z - BAY.z) - BAY.r);
/** 0 in the south, 1 along the high north shore */
const rocky = (z: number) => smooth(-48, -68, z);

/** a building: kind, middle, turn (quarter turns), half sizes before turning */
type B = { kind: string; x: number; z: number; yaw: number };
const SIZE: Record<string, [number, number]> = {
  "house-a": [3.755, 2.755], "house-b": [2.755, 2.755], "house-c": [3.755, 2.755], "house-d": [2.255, 3.255], "house-e": [3.255, 3.255],
  "house-f": [3.255, 2.755], "house-g": [2.255, 3.255], "house-h": [3.255, 2.755], "house-i": [3.755, 2.755], church: [6.255, 4.255], tower: [1.755, 1.755],
};
const foot = (b: B): Rect => {
  const [hx, hz] = SIZE[b.kind]!, turned = Math.abs(Math.sin(b.yaw)) > 0.5, ex = turned ? hz : hx, ez = turned ? hx : hz;
  return { x0: b.x - ex, z0: b.z - ez, x1: b.x + ex, z1: b.z + ez };
};
const TOWN_KINDS = ["house-a", "house-d", "house-b", "house-f", "house-g", "house-c", "house-e", "house-b", "house-d", "house-f"];
let kindN = 0;
const nextKind = () => TOWN_KINDS[kindN++ % TOWN_KINDS.length]!;
/**
 * A row of houses with their fronts on a line: along x (axis "x") or z, from `from` to `to`, fronts at `at`
 * facing `face` ("+x" etc.), leaving the gaps listed clear (lanes), with an alley of 0.8 m between houses.
 */
function row(axis: "x" | "z", from: number, to: number, at: number, face: "+x" | "-x" | "+z" | "-z", gaps: [number, number][] = []) {
  const yaw = face === "+z" ? 0 : face === "-z" ? Math.PI : face === "+x" ? Math.PI / 2 : -Math.PI / 2;
  const list: B[] = [];
  for (let p = from; ;) {
    const kind = nextKind(), [hx, hz] = SIZE[kind]!;
    if (p + 2 * hx > to) break;
    if (gaps.some(([g0, g1]) => p + 2 * hx > g0 && p < g1)) { p = Math.max(...gaps.filter(([g0, g1]) => p + 2 * hx > g0 && p < g1).map((g) => g[1])) + 0.4; kindN--; continue; }
    const mid = r10(p + hx), depth = face[0] === "+" ? -hz : hz, c = r10(at + depth);
    list.push(axis === "z" ? { kind, x: c, z: mid, yaw } : { kind, x: mid, z: c, yaw });
    p = mid + hx + 0.8;
  }
  return list;
}
const BUILDINGS: B[] = [
  // the trade harbour's quays
  ...row("z", 44, 92, -12.7, "+x"), ...row("z", 44, 92, 12.7, "-x"),
  // a back street behind each quay row, with a second row facing it (the west one leaves the garden and the oven clear)
  ...row("z", 60, 90, -23.4, "+x"), ...row("z", 44, 90, 23.4, "-x"),
  // round the ring of ship sheds: north, west (a lane through to the square), east
  ...row("x", -17, 17, HC.z - RING_R1 - 3.6, "+z"), ...row("z", 13, 42, -RING_R1 - 3.8, "+x", [[22.5, 28]]), ...row("z", 13, 42, RING_R1 + 3.8, "-x"),
  // the square: the church and its tower on the north side, houses round it
  { kind: "church", x: -41, z: 12.3, yaw: -Math.PI / 2 }, { kind: "tower", x: -32.6, z: 13.2, yaw: 0 },
  ...row("z", 19.5, 31, -48.8, "+x", [[22.5, 27.5]]), ...row("x", -48, -34, 31.8, "-z"),
  // the towers at the moles' heads, the admiral's tower on the round island
  { kind: "tower", x: -10.6, z: 103.8, yaw: Math.PI }, { kind: "tower", x: 10.6, z: 103.8, yaw: Math.PI }, { kind: "tower", x: HC.x, z: HC.z, yaw: 0 },
  // the fishing hamlet above the east bay, facing the sea
  ...[[60.6, 24], [57.2, 13], [56, 1.6], [57.4, -9.4], [61.6, -19.6]].map(([x, z], i) => ({ kind: i % 2 ? "house-h" : "house-i", x: x!, z: z!, yaw: Math.PI / 2 })),
  // white farmhouses out among the fields
  { kind: "house-h", x: 52, z: -45, yaw: 0 }, { kind: "house-i", x: 63, z: -40, yaw: -Math.PI / 2 }, { kind: "house-h", x: 47, z: 36, yaw: Math.PI / 2 },
  { kind: "house-i", x: -70, z: 42, yaw: 0 }, { kind: "house-h", x: -86, z: 12, yaw: Math.PI / 2 }, { kind: "house-i", x: -64, z: -6, yaw: Math.PI },
  { kind: "house-h", x: -22, z: -66, yaw: 0 },
];
const MILL_R = 2.6;

// ───────────────────────── roads ─────────────────────────

/** dirt roads: town to the windmills and on to the cliffs, the square to the west farms, the ring to the hamlet */
const ROADS: [number, number][][] = [
  [[0, 7], [5, -2], [9, -9], [17, -14], [25, -20], [33, -27], [33, -34], [28, -50], [16, -62], [4, -70]],
  [[-48, 25], [-58, 22], [-68, 14], [-76, 4], [-80, -8], [-74, -26], [-60, -40]],
  [[23.8, 26], [36, 22], [48, 14], [56, 7.6], [62, 6]],
  [[33, -27], [42, -28], [52, -34], [62, -36]],
  [[-58, 22], [-64, 34], [-70, 38]],
];
/** the cliff path: along the north shore, 7 m in from the edge of the cliffs */
const CLIFF: [number, number][] = [];
for (let a = -150; a <= -32; a += 5) { const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), R = coastR(c * 80, s * 80) - 7.5; CLIFF.push([c * R, s * R]); }
ROADS.push(CLIFF);
type Seg = { a: [number, number]; b: [number, number]; w: number };
const SEGS: Seg[] = [];
for (const r of ROADS) for (let i = 1; i < r.length; i++) SEGS.push({ a: r[i - 1]!, b: r[i]!, w: r === CLIFF ? 0.9 : 1.3 });
function segDist(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}

/** things looked up by where they are: a list per 16 m tile */
class Tiles<T> {
  private m = new Map<number, T[]>();
  add(x0: number, z0: number, x1: number, z1: number, v: T) {
    for (let j = Math.floor(z0 / 16); j <= Math.floor(z1 / 16); j++) for (let i = Math.floor(x0 / 16); i <= Math.floor(x1 / 16); i++) {
      const k = (i + 64) * 256 + j + 64; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(v);
    }
  }
  at(x: number, z: number): T[] { return this.m.get((Math.floor(x / 16) + 64) * 256 + Math.floor(z / 16) + 64) ?? []; }
}
const roadTiles = new Tiles<Seg>();
for (const s of SEGS) roadTiles.add(Math.min(s.a[0], s.b[0]) - 2, Math.min(s.a[1], s.b[1]) - 2, Math.max(s.a[0], s.b[0]) + 2, Math.max(s.a[1], s.b[1]) + 2, s);
/** how far from the middle of a road, less its half width (negative: on it) */
const roadDist = (x: number, z: number) => { let d = 9; for (const s of roadTiles.at(x, z)) d = Math.min(d, segDist(x, z, s.a, s.b) - s.w); return d; };

// ───────────────────────── terrain ─────────────────────────

/** the land before the town and the flat places are cut into it */
function natural(x: number, z: number) {
  const e = edge(x, z), rk = rocky(z);
  if (e < 0) { // the sea bed: a shelf of sand that falls to FLOOR_Y, steep under the cliffs; rocks off the north shore
    let h = -0.2 - 2.0 * smooth(0, 14 - 9 * rk, -e);
    if (rk > 0.3 && -e < 8 && noise(x * 0.4, z * 0.4, 77) > 0.68) h = Math.max(h, 0.8 * rk - (-e) * 0.1);
    return h;
  }
  const dh = Math.hypot(x - HILL.x, z - HILL.z), dr = Math.hypot(x - RIDGE.x, z - RIDGE.z);
  let inland = 1.4 + 7.5 * rk + HILL.h * Math.max(0, 1 - (dh / HILL.r) ** 2) ** 2 + RIDGE.h * Math.max(0, 1 - (dr / RIDGE.r) ** 2) ** 2;
  inland += (noise(x * 0.035, z * 0.035, 5) - 0.5) * 4 + (noise(x * 0.09, z * 0.09, 6) - 0.5) * 1.2;
  inland = Math.max(0.4, inland);
  // a beach ramp in the south and east, a cliff of a couple of metres in the north
  const ramp = smooth(0, 2.2 + 11 * (1 - rk), e);
  let h = inland * ramp;
  if (rk > 0.4) h += (noise(x * 0.3, z * 0.3, 9) - 0.4) * 0.9 * rk * smooth(0, 3, e);
  return h;
}

/** the town's level: the quays at 0.6 m, rising gently away from the water */
const townY = (x: number, z: number) => q(QUAY_Y + Math.min(2.4, Math.max(0, harbourDist(x, z) - 7) * 0.07));
/** 1 in the town, 0 out in the country (and never out at sea) */
const townMask = (x: number, z: number, e: number) => smooth(30, 22, harbourDist(x, z)) * smooth(-0.5, 2, e);

const PADS = BUILDINGS.map((b) => {
  const f = foot(b), x = (f.x0 + f.x1) / 2, z = (f.z0 + f.z1) / 2;
  const nat = q(natural(x, z)), t = townMask(x, z, edge(x, z));
  return { r: f, y: b.kind === "tower" && harbourDist(x, z) < 1 ? QUAY_Y : t > 0.5 ? townY(x, z) : Math.max(0.6, nat) };
});
for (const p of PADS) p.y = q(p.y);
const MILLPADS = MILLS.map((m) => ({ r: { x0: m.x - MILL_R, z0: m.z - MILL_R, x1: m.x + MILL_R, z1: m.z + MILL_R }, y: q(natural(m.x, m.z)) }));

/** flat places (with the margin they are flat for): building pads, the square, windmill knolls, fields, the reserved plots */
const FLATS = [
  ...PADS.map((p) => ({ r: p.r, y: p.y, m: 0.6 })),
  { r: PLAZA, y: townY(FOUNT.x, FOUNT.z), m: 0 }, ...MILLPADS.map((p) => ({ ...p, m: 0 })),
  ...FIELDS.map((r) => ({ r, y: q(natural((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2)), m: 0.6 })),
  { r: GARDEN, y: townY((GARDEN.x0 + GARDEN.x1) / 2, (GARDEN.z0 + GARDEN.z1) / 2), m: 0.4 },
  { r: COOK, y: townY((COOK.x0 + COOK.x1) / 2, (COOK.z0 + COOK.z1) / 2), m: 0.4 },
];
type Flat = (typeof FLATS)[number];
// round every flat place the ground climbs or falls at most 0.36 m a metre (steps of one 20 cm cube), which
// reaches no further than ~40 m on this island's heights: each flat is looked up only from the tiles that near
const flatTiles = new Tiles<Flat>(), inFlat = new Tiles<Flat>();
for (const f of FLATS) { flatTiles.add(f.r.x0 - 40, f.r.z0 - 40, f.r.x1 + 40, f.r.z1 + 40, f); inFlat.add(f.r.x0 - f.m, f.r.z0 - f.m, f.r.x1 + f.m, f.r.z1 + f.m, f); }

function level(x: number, z: number) {
  if (harbourWater(x, z)) return BASIN;
  if (inR(x, z, QUAYW) || inR(x, z, QUAYE)) return QUAY_Y;
  if (Math.hypot(x - HC.x, z - HC.z) <= ISLE_R) return QUAY_Y;
  for (const f of inFlat.at(x, z)) if (inR(x, z, f.r, f.m)) return f.y;
  const e = edge(x, z);
  let h = natural(x, z);
  const b = townMask(x, z, e);
  if (b > 0) h = h * (1 - b) + townY(x, z) * b;
  // (all at once, as an envelope: clamping to one flat after another let a later one undo an earlier one)
  // Where two flats ask for more than the slope allows between them, the nearer one wins.
  let lo = -Infinity, hi = Infinity, nk = Infinity, ny = 0;
  for (const f of flatTiles.at(x, z)) {
    const k = 0.36 * (out(x, z, f.r) - f.m) + 0.08;
    lo = Math.max(lo, f.y - k); hi = Math.min(hi, f.y + k);
    if (k < nk) { nk = k; ny = f.y; }
  }
  if (lo > hi) { lo = ny - nk; hi = ny + nk; }
  h = Math.max(lo, Math.min(hi, h));
  // the harbour's edges: a quay wall straight down into the basins
  if (harbourDist(x, z) < 4 && e > -1) h = Math.max(h, QUAY_Y * smooth(-1, 1, e));
  return h;
}
let lastX = NaN, lastZ = NaN, lastH = 0;
/** (the world asks for the height of a cell and then its colour, which asks again: the last answer is kept) */
export const heightAt = (x: number, z: number) => {
  if (x === lastX && z === lastZ) return lastH;
  lastX = x; lastZ = z; lastH = q(level(x, z));
  return lastH;
};

// ───────────────────────── colours ─────────────────────────

const G = {
  grassA: hex("#8aa94f"), grassB: hex("#7a9a45"), grassC: hex("#9fb65e"), dry: hex("#b4b06d"), lush: hex("#6f9c44"),
  sand: hex("#ece2c0"), sandWet: hex("#d8c99c"), shelf: hex("#e2d6aa"), shelfB: hex("#cfc398"), mid: hex("#b4b08a"), deep: hex("#5f8a88"), deepest: hex("#3f6a74"),
  weed: hex("#56704a"), weedB: hex("#4a6442"), pebble: hex("#a59d8a"),
  rockA: hex("#9b958b"), rockB: hex("#878178"), rockC: hex("#aba497"), cliffA: hex("#b08a63"), cliffB: hex("#9d7a57"), cliffC: hex("#c29c72"),
  cobA: hex("#ab9f8b"), cobB: hex("#9c907c"), cobC: hex("#b8ac96"),
  paveA: hex("#d5ccb8"), paveB: hex("#c9bfaa"), quayA: hex("#bcb19b"), quayB: hex("#ada28d"), quayC: hex("#c8bea9"), kerb: hex("#d9d0bc"),
  dirt: hex("#cdb58a"), dirtB: hex("#bea57a"), soil: hex("#7a5a3a"), furrow: hex("#654a30"),
  wheat: hex("#d4b45c"), wheatB: hex("#c7a64f"), stubble: hex("#c9b47a"), stubbleB: hex("#b9a46c"), pasture: hex("#7fae4c"), pastureB: hex("#74a345"),
  plough: hex("#8d6a47"), ploughB: hex("#7b5b3c"), vine: hex("#6d8c3e"), vineSoil: hex("#a68a62"),
};
const PLOTS = [[G.wheat, G.wheatB], [G.pasture, G.pastureB], [G.plough, G.ploughB], [G.stubble, G.stubbleB], [G.vine, G.vineSoil], [G.pasture, G.lush]] as const;
/** farmland: the two patchworks of small fields, east and west of the town */
const FARM_E: Rect = { x0: 26, z0: -62, x1: 78, z1: 46 }, FARM_W: Rect = { x0: -98, z0: -22, x1: -50, z1: 66 };
const PW = 13, PD = 10;
const plotOf = (x: number, z: number) => {
  const F = inR(x, z, FARM_E) ? FARM_E : inR(x, z, FARM_W) ? FARM_W : null;
  if (!F) return null;
  const i = Math.floor((x - F.x0) / PW), j = Math.floor((z - F.z0) / PD), hsh = hash(i, j, F === FARM_E ? 61 : 62);
  if (hsh < 0.12) return null; // a few left as rough grass
  return { i, j, F, type: Math.floor(hash(i, j, 63) * PLOTS.length), along: hash(i, j, 64) < 0.5, lx: x - F.x0 - i * PW, lz: z - F.z0 - j * PD };
};

export function groundColor(x: number, z: number): RGB {
  const h = heightAt(x, z), e = edge(x, z), rk = rocky(z);
  const cell = (s: number, seed: number) => hash(Math.floor(x / s), Math.floor(z / s), seed);
  const rH = Math.hypot(x - HC.x, z - HC.z);
  // quays and the harbour's paving: big stones, a kerb along the water
  if (h >= QUAY_Y - 0.01 && (inR(x, z, QUAYW) || inR(x, z, QUAYE) || rH <= RING_R1 + 3.5 || harbourDist(x, z) < 3.6)) {
    if (harbourDist(x, z) < 0.3 || (rH > ISLE_R - 0.35 && rH <= ISLE_R) || (rH >= RING_R0 && rH < RING_R0 + 0.3)) return G.kerb;
    const v = hash(Math.floor(x / 0.6), Math.floor(z / 0.4 + (Math.floor(x / 0.6) % 2) * 0.5), 3);
    return v < 0.33 ? G.quayA : v < 0.66 ? G.quayB : G.quayC;
  }
  if (h < WATER_Y) {
    const dep = -h;
    if (harbourWater(x, z)) return G.deep;
    if (rk > 0.4 && h > -1.4 && noise(x * 0.4, z * 0.4, 77) > 0.6) return noise(x * 0.5, z * 0.5, 7) < 0.5 ? G.rockA : G.rockB;
    if (dep < 0.45) return noise(x * 0.4, z * 0.4, 11) < 0.5 ? G.shelf : G.sand;
    if (dep < 1.2) return noise(x * 0.3, z * 0.3, 13) > 0.62 ? (noise(x * 0.8, z * 0.8, 9) < 0.5 ? G.weed : G.weedB) : noise(x * 0.35, z * 0.35, 15) < 0.5 ? G.shelfB : G.mid;
    return dep < 1.8 ? G.deep : G.deepest;
  }
  for (const f of inFlat.at(x, z)) if (inR(x, z, f.r, f.m) && PADS.some((p) => p.r === f.r)) return (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
  if (inR(x, z, PLAZA, 0.2)) {
    const r = Math.hypot(x - FOUNT.x, z - FOUNT.z);
    if (r > 2.3 && r < 2.7) return G.kerb; // a ring of light stone round the fountain
    return (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
  }
  if (inR(x, z, GARDEN)) return Math.floor(z / 0.5) % 2 ? G.soil : G.furrow;
  if (inR(x, z, COOK, 0.2)) return G.paveB;
  for (const F of FIELDS) if (inR(x, z, F)) return Math.floor(z / 0.3) % 2 ? G.soil : G.furrow;
  if (townMask(x, z, e) > 0.5) { const v = noise(x * 0.45, z * 0.45, 21); return v < 0.38 ? G.cobA : v < 0.62 ? G.cobB : G.cobC; }
  if (MILLPADS.some((p) => inR(x, z, p.r)) || roadDist(x, z) < 0) return noise(x * 0.5, z * 0.5, 23) < 0.55 ? G.dirt : G.dirtB;
  // the cliffs: bare rock, banded
  if (rk > 0.4 && e < 2.6) { const v = noise(x * 0.6, h * 1.4, 35); return v < 0.35 ? G.cliffB : v < 0.7 ? G.cliffA : G.cliffC; }
  if (rk > 0.4 && noise(x * 0.3, z * 0.3, 31) > 0.74) { const v = noise(x * 0.9, z * 0.9, 33); return v < 0.4 ? G.rockB : v < 0.7 ? G.rockA : G.rockC; }
  // beaches: the white sand of the east bay, the south shore's
  if (h <= 0.6 && e < 9) return h <= 0 ? G.sandWet : G.sand;
  const p = plotOf(x, z);
  if (p) {
    const [A, Bc] = PLOTS[p.type]!, s = p.along ? p.lx : p.lz;
    if (p.lx < 0.3 || p.lz < 0.3) return G.grassB; // a grass margin round each field
    return Math.floor(s / (p.type === 4 ? 1.2 : 0.5)) % 2 ? A : Bc;
  }
  const n = noise(x * 0.25, z * 0.25, 9);
  if (Math.hypot(x - HILL.x, z - HILL.z) < 30) return n < 0.45 ? G.lush : G.grassB;
  return n < 0.3 ? G.grassB : n > 0.72 ? G.dry : n > 0.58 ? G.grassC : G.grassA;
}

/** what is under the top cell, by material, in strata (see Scene.innerOf): few lists, so whole hills merge into big boxes */
const IN = { soil: [hex("#6e5238"), hex("#644a33")], sand: [hex("#c9b98c")], stone: [hex("#9a907e")], cliff: [G.cliffB, G.cliffA, G.cliffC, G.cliffA], rock: [G.rockB] };
export function innerOf(x: number, z: number): readonly RGB[] {
  const e = edge(x, z), rk = rocky(z), h = heightAt(x, z);
  if (harbourWater(x, z) || inR(x, z, QUAYW) || inR(x, z, QUAYE) || Math.hypot(x - HC.x, z - HC.z) < RING_R1 + 4 || townMask(x, z, e) > 0.5) return IN.stone;
  if (rk > 0.4 && e > -3) return IN.cliff;
  if (h < 0.7 || e < 9) return rk > 0.4 ? IN.rock : IN.sand;
  return IN.soil;
}

// ───────────────────────── things ─────────────────────────

/** where a rowboat can be pushed off the south beach, west of the harbour mouth (found on the terrain) */
const BEACH = (() => {
  for (let x = -24; x > -70; x -= 1) {
    const z0 = Math.sqrt(Math.max(0, coastR(x, 95) ** 2 - x * x));
    for (let z = z0 - 12; z < z0 + 4; z += 0.5) if (edge(x, z) < 3 && edge(x, z) > 1 && heightAt(x, z) > 0.05 && heightAt(x, z) < 0.5) return { x: r10(x), z: r10(z), yaw: -Math.PI / 2 }; // (bow out to sea, south: the bow lies along (cos yaw, 0, -sin yaw))
  }
  return { x: -40, z: 88, yaw: -Math.PI / 2 };
})();

/** reserved spots, for the cooking game and anything else that builds on the island */
export const ISLAND_LAYOUT = { roads: ROADS, cliffPath: CLIFF, garden: GARDEN, cook: COOK, beach: BEACH, plaza: PLAZA, harbour: { ...HC, isle: ISLE_R, ring: [RING_R0, RING_R1] }, trade: TRADE };

const BOATS: { k: string; at: Placement }[] = [];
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
    // the country's whitewashed houses with red roofs
    "house-h": () => medHouse({ seed: 18, hx: 3.255, hz: 2.755, floors: 1, roof: "gable", plaster: MED.white, shutter: MED.shBlue, chimney: true, pots: true }),
    "house-i": () => medHouse({ seed: 19, hx: 3.755, hz: 2.755, floors: 2, roof: "gable", plaster: MED.white, shutter: MED.shGreen, chimney: true }),
    church: medChurch, tower: medTower,
  };
  const byKind = new Map<string, Placement[]>();
  BUILDINGS.forEach((b, i) => { const l = byKind.get(b.kind) ?? []; l.push({ x: b.x, y: PADS[i]!.y, z: b.z, yaw: b.yaw }); byKind.set(b.kind, l); });
  for (const [k, l] of byKind) add(k, house[k]!(), l);
  const PY = townY(FOUNT.x, FOUNT.z);
  add("fountain", medFountain(), [{ x: FOUNT.x, y: PY, z: FOUNT.z, yaw: 0 }]);
  add("windmill", medWindmill(), MILLS.map((m, i) => ({ x: m.x, y: MILLPADS[i]!.y, z: m.z, yaw: 0.25 + i * 0.4 })));
  add("bench", bench(), [{ x: -44.5, y: PY, z: 20.6, yaw: 0 }, { x: -37.5, y: PY, z: 20.6, yaw: 0 }, { x: -46.6, y: PY, z: 26, yaw: Math.PI / 2 }, { x: -35.4, y: PY, z: 26, yaw: Math.PI / 2 },
    { x: -10.6, y: QUAY_Y, z: 58, yaw: Math.PI / 2 }, { x: 10.6, y: QUAY_Y, z: 76, yaw: Math.PI / 2 }, { x: HC.x - 3, y: QUAY_Y, z: HC.z + 4, yaw: 0.6 }]);

  // the round harbour: the ring of ship sheds (no shed over the channel; a gateway in the north one for the bridge)
  const sheds: Placement[] = [], gate: Placement[] = [], Rm = (RING_R0 + RING_R1) / 2;
  for (let k = 0; k < 8; k++) {
    const phi = (k * Math.PI) / 4;
    if (k === 2) continue; // +z: the channel
    (k === 6 ? gate : sheds).push({ x: HC.x + Math.cos(phi) * Rm, y: QUAY_Y, z: HC.z + Math.sin(phi) * Rm, yaw: -phi });
  }
  add("sheds", shipSheds(RING_R0, RING_R1), sheds); add("sheds-gate", shipSheds(RING_R0, RING_R1, true), gate);
  add("pier", pier(9.2), [{ x: HC.x, y: QUAY_Y - 0.05, z: HC.z - ISLE_R + 0.2, yaw: Math.PI }, { x: -4.5, y: QUAY_Y - 0.05, z: 70, yaw: -Math.PI / 2 }]);

  // boats: in the basins, at the quays, drawn up in the sheds and on the beaches
  const afloat = (k: string, x: number, z: number, yaw: number) => BOATS.push({ k, at: { x, y: WATER_Y, z, yaw } });
  const ashore = (k: string, x: number, z: number, yaw: number) => BOATS.push({ k, at: { x, y: heightAt(x, z) + 0.36, z, yaw } });
  afloat("boat-a", -6.6, 52, Math.PI / 2 + 0.05); afloat("boat-b", -6.5, 61, Math.PI / 2 - 0.04); afloat("boat-c", 6.6, 56, -Math.PI / 2); afloat("boat-a", 6.5, 66, -Math.PI / 2 + 0.06);
  afloat("boat-c", -6.4, 80, Math.PI / 2); afloat("boat-b", 6.6, 88, -Math.PI / 2 - 0.05); afloat("boat-a", 0.4, 96, 0.2);
  for (const [k, deg] of [["boat-b", 200], ["boat-a", 250], ["boat-c", 320], ["boat-b", 350], ["boat-a", 20], ["boat-c", 150]] as const) {
    const t = (deg * Math.PI) / 180, R = (ISLE_R + RING_R0) / 2 + 1.2;
    afloat(k, HC.x + Math.cos(t) * R, HC.z + Math.sin(t) * R, -t + Math.PI / 2);
  }
  for (const [k, deg] of [["boat-a", 205], ["boat-c", 340], ["boat-b", 0]] as const) { // drawn up in a shed, bow to the water
    const t = (deg * Math.PI) / 180, R = RING_R0 + 2.4;
    ashore(k, HC.x + Math.cos(t) * R, HC.z + Math.sin(t) * R, -t + Math.PI);
  }
  ashore("boat-b", BEACH.x - 4, BEACH.z - 1.5, 1.2); ashore("boat-c", BEACH.x + 5, BEACH.z - 0.5, 1.9);
  for (const z of [-4, 6]) { const x = BAY.x - BAY.r - 2.5; ashore(z < 0 ? "boat-a" : "boat-c", x, BAY.z + z, z * 0.05); }
  const paint: Record<string, RGB> = { "boat-a": hex("#2f6fa8"), "boat-b": hex("#3b7d5c"), "boat-c": hex("#e0b43c") };
  for (const k of ["boat-a", "boat-b", "boat-c"]) add(k, boat(61 + Object.keys(paint).indexOf(k), paint[k]!), BOATS.filter((b) => b.k === k).map((b) => b.at));
  add("barrel", barrel(), [at(-11.2, 47.5), at(-11.8, 48.1, 0.7), at(11.4, 61.0, 0.3), at(11.9, 61.6), at(-11.6, 84.0, 1.1), at(HC.x + 2.4, HC.z - 3.0), at(-29.6, 47.4)]);

  // nature: keep clear of the town, the square, roads, fields, beaches and each other
  const busy = (x: number, z: number, m: number) => townMask(x, z, edge(x, z)) > 0.05 || FLATS.some((f) => inR(x, z, f.r, f.m + m)) || roadDist(x, z) < 0.8 + m * 0.5;
  const land = (x: number, z: number, m: number) => edge(x, z) > m && heightAt(x, z) > 0.7;
  const placed: [number, number, number][] = [];
  const near = new Tiles<[number, number, number]>();
  const free = (x: number, z: number, r: number) => near.at(x, z).every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > Math.max(r, pr));
  const put = (list: Placement[], x: number, z: number, r: number, scale: number, rot: number) => {
    const p: [number, number, number] = [x, z, r]; placed.push(p); near.add(x - 8, z - 8, x + 8, z + 8, p); list.push(at(x, z, rot, scale, -0.05));
  };
  const scatter = (lists: Placement[][], n: number, tries: number, pick: (r: () => number) => [number, number], r: number, m: number, sc: [number, number], seed: number, ok = (_x: number, _z: number) => true) => {
    const rr = rng(seed);
    for (let k = 0; k < tries && lists.flat().length < n; k++) {
      const [x, z] = pick(rr);
      if (busy(x, z, m) || !land(x, z, m + 1) || !free(x, z, r) || !ok(x, z)) continue;
      put(lists[Math.floor(rr() * lists.length)]!, x, z, r, sc[0] + rr() * (sc[1] - sc[0]), rr() * 6);
    }
  };
  const disc = (cx: number, cz: number, R: number) => (r: () => number): [number, number] => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R; return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; };
  const anywhere = (r: () => number): [number, number] => [-HALF + r() * HALF * 2, -HALF + r() * HALF * 2];

  // the lone fir on a headland of the cliff path, a rock outcrop beside it (photo 3)
  const head = CLIFF[Math.floor(CLIFF.length * 0.55)]!, hx = head[0] * 1.04, hz = head[1] * 1.04;
  const fir: Placement[] = [], rocks: Placement[] = [];
  put(fir, hx, hz, 3, 1.25, 0.4); put(rocks, hx + 3.2, hz + 1.4, 3, 1, 1.0);
  add("spruce-lone", spruce(149, 1.1), fir);
  // cypresses along the roads (two kinds)
  const cyp: Placement[][] = [[], []], cr = rng(71);
  for (const rd of ROADS.slice(0, 4)) for (let i = 1; i < rd.length; i++) {
    const a = rd[i - 1]!, b = rd[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    for (let t = 2; t < L; t += 5.5) for (const sg of [-1, 1]) {
      if (cr() < 0.35) continue;
      const x = a[0] + ((b[0] - a[0]) * t) / L + nx * sg * 2.4, z = a[1] + ((b[1] - a[1]) * t) / L + nz * sg * 2.4;
      if (townMask(x, z, edge(x, z)) > 0.3 || FLATS.some((f) => inR(x, z, f.r, f.m + 0.8)) || !land(x, z, 2) || !free(x, z, 1.4)) continue;
      put(cyp[Math.floor(cr() * 2)]!, x, z, 1.4, 0.9 + cr() * 0.2, cr() * 6);
    }
  }
  for (const [x, z] of [[-30.4, 9.2], [-51, 14], [-51, 30]] as const) put(cyp[0]!, x, z, 1.4, 1, 1);
  add("cypress-a", cypress(81), cyp[0]!); add("cypress-b", cypress(82, 1.15), cyp[1]!);

  // the wooded hill: spruces and birches up top, stone pines round its foot
  const spr: Placement[][] = [[], [], []], bir: Placement[][] = [[], [], []], pin: Placement[][] = [[], [], []], olv: Placement[][] = [[], [], []];
  scatter(spr, 46, 3000, disc(HILL.x, HILL.z, 24), 2.8, 0.5, [0.8, 1.1], 74);
  scatter(bir, 22, 2000, disc(HILL.x + 14, HILL.z + 10, 16), 2.4, 0.5, [0.85, 1.15], 73);
  scatter(pin, 26, 3000, disc(HILL.x, HILL.z, 40), 6.5, 2, [0.85, 1.15], 75, (x, z) => Math.hypot(x - HILL.x, z - HILL.z) > 20);
  // stone pines dotted over the rest of the island, olive groves on the south-west slopes and round the hamlet
  scatter(pin, 60, 6000, anywhere, 7, 2.5, [0.85, 1.15], 76);
  scatter(olv, 40, 3000, disc(-58, 58, 22), 3.2, 1.5, [0.9, 1.2], 72);
  scatter(olv, 58, 2000, disc(66, -2, 22), 3.2, 1.5, [0.9, 1.2], 78, (x, z) => edge(x, z) > 8);
  spr.forEach((l, i) => add(`spruce-${i}`, spruce(141 + i, 0.9 + i * 0.1), l));
  bir.forEach((l, i) => add(`birch-${i}`, birch(131 + i, i + 1), l));
  pin.forEach((l, i) => add(`pine-${i}`, stonePine(151 + i), l));
  olv.forEach((l, i) => add(`olive-${i}`, olive(91 + i), l));

  // hedgerows along some edges of the fields (only where nothing else stands)
  const hed: Placement[][] = [[], [], []], hr = rng(79);
  for (const F of [FARM_E, FARM_W]) for (let i = 0; i * PW < F.x1 - F.x0; i++) for (let j = 0; j * PD < F.z1 - F.z0; j++) {
    for (const side of [0, 1]) {
      if (hash(i, j, 80 + side + (F === FARM_E ? 0 : 5)) < 0.55) continue;
      const L = side ? PD : PW;
      for (let t = 1.2; t < L - 0.6; t += 2.3) {
        const x = side ? F.x0 + i * PW : F.x0 + i * PW + t, z = side ? F.z0 + j * PD + t : F.z0 + j * PD;
        if (busy(x, z, 0.3) || !land(x, z, 3) || !free(x, z, 1.1) || hed.flat().length >= 420) continue;
        put(hed[Math.floor(hr() * 3)]!, x, z, 1.1, 0.9 + hr() * 0.25, side ? Math.PI / 2 + (hr() - 0.5) * 0.3 : (hr() - 0.5) * 0.3);
      }
    }
  }
  hed.forEach((l, i) => add(`bush-${i}`, bush(171 + i), l));

  // two wheat fields behind fences, by the farmhouses
  const wheat: Placement[][] = [[], [], [], []], wr = rng(76), fence: Placement[] = [];
  for (const [n, F] of FIELDS.entries()) {
    const y = FLATS.find((f) => f.r === F)!.y;
    for (let x = F.x0 + 1; x < F.x1; x += 2) for (let z = F.z0 + 1; z < F.z1; z += 2) wheat[Math.floor(wr() * 4)]!.push({ x, y, z, yaw: wr() < 0.5 ? 0 : Math.PI });
    const E = { x0: F.x0 - 0.5, x1: F.x1 + 0.5, z0: F.z0 - 0.5, z1: F.z1 + 0.5 };
    for (let x = E.x0; x < E.x1 - 0.1; x += 2) { fence.push({ x, y, z: E.z0, yaw: 0 }); if (Math.abs(x + 1 - (E.x0 + E.x1) / 2) > 1.5 || n) fence.push({ x, y, z: E.z1, yaw: 0 }); }
    for (let z = E.z0; z < E.z1 - 0.1; z += 2) { fence.push({ x: E.x0, y, z: z + 2, yaw: Math.PI / 2 }); fence.push({ x: E.x1, y, z: z + 2, yaw: Math.PI / 2 }); }
  }
  wheat.forEach((l) => add("wheat", wheatPatch(3000 + wheat.indexOf(l) * 17, 3000 - wheat.indexOf(l) * 23), l));
  add("fence", fenceSegment(), fence);

  // the cliff path's low dry-stone walls, both sides along stretches of it (photo 3)
  const walls: Placement[][] = [[], []];
  for (let i = 1; i < CLIFF.length; i++) {
    if (hash(i, 0, 90) < 0.35) continue;
    const a = CLIFF[i - 1]!, b = CLIFF[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (let t = 1.2; t < L - 1.2; t += 2.4) for (const sg of [-1, 1]) {
      if (hash(i, Math.round(t * 10) + sg, 91) < 0.3) continue;
      const x = a[0] + dx * t - dz * sg * 1.6, z = a[1] + dz * t + dx * sg * 1.6;
      if (edge(x, z) < 1.5) continue;
      walls[sg > 0 ? 0 : 1]!.push(at(x, z, Math.atan2(-dz, dx), 1, -0.08));
    }
  }
  add("wall-a", lowWall(2.4, 95), walls[0]!); add("wall-b", lowWall(2.4, 96), walls[1]!);
  add("outcrop", outcrop(97), rocks);

  // flower meadows: on the cliff tops along the path, and on the open hillsides
  const mead: Placement[][] = [[], [], [], [], [], []], mr = rng(77), mtiles = new Tiles<[number, number]>();
  let nm = 0;
  const meadow = (x: number, z: number) => {
    if (nm >= 300 || busy(x, z, 0.6) || !land(x, z, 2.5) || plotOf(x, z)) return;
    if (near.at(x, z).some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.8) || mtiles.at(x, z).some(([px, pz]) => Math.abs(px - x) < 2 && Math.abs(pz - z) < 2)) return;
    mtiles.add(x, z, x, z, [x, z]); mead[Math.floor(mr() * 6)]!.push(at(x, z, Math.floor(mr() * 4) * (Math.PI / 2))); nm++;
  };
  for (const [x, z] of CLIFF) for (let k = 0; k < 6; k++) meadow(x + (mr() - 0.5) * 12, z + (mr() - 0.5) * 12);
  for (let x = -90; x < 90 && nm < 300; x += 2) for (let z = -90; z < 80 && nm < 300; z += 2) if (noise(x * 0.09, z * 0.09, 51) > 0.64) meadow(x, z);
  mead.forEach((l, i) => add("meadow", meadowPatch(4000 + i * 13, 4000 + i * 29, () => true), l));
  return smoothKinds(kinds);
}

// built once, here, so the scene can list the boats' dry insides
const KINDS = islandKinds();

/** the island as a scene (see farm/scene.ts) */
export const islandScene: Scene = {
  name: "island", label: "island",
  half: HALF, haze: 0.35, ymin: -2.4, ymax: 28.0, waterY: WATER_Y,
  heightAt, groundColor, innerOf, kinds: () => KINDS,
  // the AO grid spans the whole 232 m world: at 40 cm it is 27 MB, at 20 cm it would be eight times that
  aoCell: 0.4,
  // ... and it opens on the 20 cm grid: at 10 cm the ground alone is ~190 MB of cells and takes three times as long to build
  floor: 0.2,
  sway: { stalk: SWAY.stalk, leaf: () => [...SWAY.leaf(), ...LEAVES] },
  pools: [[FOUNT.x - FOUNTAIN.r, townY(FOUNT.x, FOUNT.z) + 0.1, FOUNT.z - FOUNTAIN.r, FOUNT.x + FOUNTAIN.r, townY(FOUNT.x, FOUNT.z) + FOUNTAIN.water, FOUNT.z + FOUNTAIN.r, 1]],
  sea: { floorY: FLOOR_Y, floor: G.deepest, wade: 1.15 },
  dry: BOATS.filter((b) => b.at.y === WATER_Y).flatMap((b) => boatDry(b.at)),
  bikes: [{ x: -10.6, y: QUAY_Y, z: 61.5, yaw: 0 }, { x: 54.6, y: 0, z: 7.8, yaw: Math.PI / 2 }].map((b) => ({ ...b, y: heightAt(b.x, b.z) })),
  spawn: { x: -10.4, y: 0.8, z: 66, yaw: 0, pitch: -0.12 },
  orbit: { yaw: 0.5, pitch: 0.78, dist: 235, tx: 0, tz: 8 },
};
