/**
 * The island: a harbour town on the south shore of a hilly island in a clear turquoise sea, about 220 m across
 * (the world is 256 m square). Like the farm this file only DESCRIBES the scene (see farm/scene.ts): a height and
 * colour function written straight into the world grid in 20 cm steps, and kinds of things placed many times.
 * North is -z.
 *
 * Layout, after the references Christian sent and the places they come from:
 *  - The port follows a floor plan of Carthage's harbours (Christian's, 2026-12-14): a long rectangular trade
 *    harbour between two broad quays lined with warehouses, short jetties and moored boats, towers at both ends of
 *    each quay and a chain across the mouth, opens straight into a round naval harbour. That is ringed by covered
 *    ship sheds, a slip with a boat drawn up every 7.5 degrees; the round island in the middle has the admiral's
 *    tower in a court ringed by more sheds, and a stone causeway north to a gateway through the ring. Town houses
 *    face the street round the ring and back onto the quays; west of the ring, the square with its fountain,
 *    the church and bell tower.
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
import type { Look } from "../game/hulls";
import { hex, rng, noise, birch, spruce, meadowPatch, wheatPatch, fenceSegment, smoothKinds, SWAY, type Kind, type Part } from "../farm/farm-scene";
import type { Placement } from "../voxelcore";
import type { Scene } from "../farm/scene";
import { medHouse, medChurch, medTower, medFountain, medWindmill, medWarehouse, MED, FOUNTAIN } from "./med-kit";
import { pier, boat, bench, slipSheds, causeway, harbourChain, cargo, CARGO_CRATES, lowWall, outcrop } from "./harbour";
import { spotsAt, spotsAround } from "../game/storage";
import { stonePine, cypress, olive, bush, LEAVES } from "./plants";
import { streetLamp } from "./chain/kit";
import { boathouse, boathousePiles, ferryStand, warehouse } from "./chain/dockside";

type RGB = readonly [number, number, number];

const HALF = 128, WATER_Y = -0.06, GU = 0.2, FLOOR_Y = -2.2, BASIN = -2.0, QUAY_Y = 0.6;
const q = (h: number) => Math.round(h / GU) * GU;
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number, s: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
const r10 = (v: number) => Math.round(v * 10) / 10;

// ───────────────────────── layout ─────────────────────────

type Rect = { x0: number; z0: number; x1: number; z1: number };
const inR = (x: number, z: number, r: Rect, m = 0) => x >= r.x0 - m && x < r.x1 + m && z >= r.z0 - m && z < r.z1 + m;
/** how far outside a rectangle */
const out = (x: number, z: number, r: Rect) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));

/** the land out in the country is PR 24's island scaled by S (to make room for the bigger harbour) */
const S = 1.1, sc = (x: number, z: number): [number, number] => [r10(x * S), r10(z * S)];
/**
 * The round naval harbour, after the floor plan of Carthage's: a basin ringed by ship sheds (one covered slip for
 * a boat every 7.5 degrees, RING_R0 to RING_R1), a street round them, and in the middle a round island (the
 * admiral's: his tower in a court, ringed by more sheds, ISLE_IN to ISLE_R) joined to the ring by a causeway in
 * the north. The ring opens south (OPEN either side of +z) into the trade harbour.
 */
const HC = { x: 0, z: 20 }, ISLE_R = 10, ISLE_IN = 5, RING_R0 = 22, RING_R1 = 28, RING_ST = 3, OPEN = Math.PI / 8;
/** the angle round the harbour's middle (atan2's, +x = 0, +z = 90 degrees) */
const angH = (x: number, z: number) => Math.atan2(z - HC.z, x - HC.x);
/** how far round from a direction, in radians (0..pi) */
const offA = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
const NORTH = -Math.PI / 2, SOUTH = Math.PI / 2;
/** the slips' floors (stone, sloping into the water at their feet); the quay */
const SLIP_Y = 0.2;
/** the coast's distance from the middle, by direction */
function coastR(x: number, z: number) {
  const a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a);
  return (84 + 12 * noise(c * 1.5 + 20, s * 1.5 + 20, 41) + 6 * Math.max(0, s) ** 3) * S;
}
/** metres inside the coast (negative: out at sea): the island's round coast, less the east bay */
const edge = (x: number, z: number) => Math.min(coastR(x, z) - Math.hypot(x, z), Math.hypot(x - BAY.x, z - BAY.z) - BAY.r);
/** 0 in the south, 1 along the high north shore */
const rocky = (z: number) => smooth(-48 * S, -68 * S, z);

/**
 * The trade harbour: a long basin from the round harbour's mouth south out to sea, between two broad quays (moles)
 * with warehouses on them, towers at both ends of each, and a chain across the mouth (MOUTH: a few metres out from
 * the coast).
 */
const BAY = { x: 100 * S, z: 4 * S, r: 30 * S };
const MOUTH = (() => { let m = 0; for (let x = -24.5; x <= 24.5; x += 1) for (let z = 60; z < 140; z += 0.5) if (edge(x, z) < 0) { m = Math.max(m, z); break; } return Math.ceil(m) + 4; })();
const TW = 8.5, QW = 16;
const TRADE: Rect = { x0: -TW, z0: HC.z + 15, x1: TW, z1: MOUTH + 26 };
const QUAYW: Rect = { x0: -TW - QW, z0: HC.z + 15, x1: -TW, z1: MOUTH }, QUAYE: Rect = { x0: TW, z0: HC.z + 15, x1: TW + QW, z1: MOUTH };
const MOLES: Rect = { x0: -TW - QW, z0: HC.z + 15, x1: TW + QW, z1: MOUTH };
const PLAZA: Rect = { x0: -63, z0: 13, x1: -49, z1: 25 };
const FOUNT = { x: -56, z: 19 };
const HILL = { x: -42 * S, z: -38 * S, r: 46 * S, h: 12 }, RIDGE = { x: 30, z: -30, r: 26, h: 6 };
const MILLS = [{ x: 24, z: -24 }, { x: 32, z: -30 }, { x: 40, z: -36 }];
/** reserved for the cooking game: a vegetable garden, an oven and cooking spot, a launch for a rowboat */
const GARDEN: Rect = { x0: -44, z0: 57, x1: -36, z1: 63 }, COOK: Rect = { x0: -42, z0: 50, x1: -38, z1: 54 };
/** the olive press, by the garden on the way up to the grove */
const PRESS: Rect = { x0: -50, z0: 56.5, x1: -46, z1: 60.5 };
/** every olive tree (the game hangs olives on them to pick), filled in when the trees are placed */
const OLIVES: { x: number; y: number; z: number; yaw: number; scale: number; seed: number }[] = [];
/** a campfire's clearing in each section out of town, off the roads: flat ground for the fire (island/chain/chart.ts) */
export const CAMPS: Record<"wood" | "ridge" | "bay", Rect> = { wood: { x0: -31, z0: -44, x1: -27, z1: -40 }, ridge: { x0: 17, z0: -62, x1: 21, z1: -58 }, bay: { x0: 77, z0: 38, x1: 81, z1: 42 } };
const FIELDS: Rect[] = [{ x0: 37, z0: -57, x1: 51, z1: -46 }, { x0: -90, z0: 24, x1: -77, z1: 35 }];

/** where the ring of ship sheds is (not across its opening) */
const inSheds = (r: number, a: number) => r >= RING_R0 && r < RING_R1 && offA(a, SOUTH) >= OPEN;
const harbourWater = (x: number, z: number) => {
  const r = Math.hypot(x - HC.x, z - HC.z);
  return r > ISLE_R && (r < RING_R0 || (inR(x, z, TRADE) && !inSheds(r, angH(x, z))));
};
/** how far from the harbour (the ring's outside, the trade harbour and its quays) */
const harbourDist = (x: number, z: number) => Math.max(0, Math.min(Math.hypot(x - HC.x, z - HC.z) - RING_R1, out(x, z, MOLES), out(x, z, TRADE)));

/** a building: kind, middle, turn (quarter turns), half sizes before turning */
type B = { kind: string; x: number; z: number; yaw: number };
const SIZE: Record<string, [number, number]> = {
  "house-a": [3.755, 2.755], "house-b": [2.755, 2.755], "house-c": [3.755, 2.755], "house-d": [2.255, 3.255], "house-e": [3.255, 3.255],
  "house-f": [3.255, 2.755], "house-g": [2.255, 3.255], "house-h": [3.255, 2.755], "house-i": [3.755, 2.755], church: [6.255, 4.255], tower: [1.755, 1.755],
  "wh-a": [6.5, 4.0], "wh-b": [5.5, 4.0],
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
/** the warehouses along each quay of the trade harbour, fronts 4 m back from the water, big and smaller by turns */
function warehouses(side: -1 | 1) {
  const list: B[] = [], front = side * (TW + 4);
  for (let z = HC.z + 33, k = side > 0 ? 1 : 0; ; k++) {
    const kind = k % 2 ? "wh-b" : "wh-a", [hx, hz] = SIZE[kind]!;
    if (z + 2 * hx > MOUTH - 5) break;
    list.push({ kind, x: front + side * hz, z: z + hx, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2 });
    z += 2 * hx + 1.6;
  }
  return list;
}
const BUILDINGS: B[] = [
  ...warehouses(-1), ...warehouses(1),
  // behind each quay, a row of town houses facing it across the quay's back lane (the west one leaves the garden and the oven clear)
  ...row("z", HC.z + 46, MOUTH - 8, -TW - QW - 0.6, "+x"), ...row("z", HC.z + 22, MOUTH - 8, TW + QW + 0.6, "-x"),
  // the square: the church and its tower on the north side, houses round it
  { kind: "church", x: -56, z: 6.3, yaw: -Math.PI / 2 }, { kind: "tower", x: -47.6, z: 7.2, yaw: 0 },
  ...row("z", 13.5, 25, -63.8, "+x", [[16.5, 21.5]]), ...row("x", -63, -49, 25.8, "-z"),
  // towers at both ends of each quay (the chain hangs between the outer two), the admiral's tower on the round island
  { kind: "tower", x: -TW - 2.1, z: MOUTH - 2.2, yaw: Math.PI }, { kind: "tower", x: TW + 2.1, z: MOUTH - 2.2, yaw: Math.PI },
  { kind: "tower", x: -TW - 2.5, z: HC.z + 28, yaw: Math.PI / 2 }, { kind: "tower", x: TW + 2.5, z: HC.z + 28, yaw: -Math.PI / 2 },
  { kind: "tower", x: HC.x, z: HC.z, yaw: Math.PI },
  // the fishing hamlet above the east bay, facing the sea
  ...[[60.6, 24], [57.2, 13], [56, 1.6], [57.4, -9.4], [61.6, -19.6]].map(([x, z], i) => { const [X, Z] = sc(x!, z!); return { kind: i % 2 ? "house-h" : "house-i", x: X, z: Z, yaw: Math.PI / 2 }; }),
  // white farmhouses out among the fields
  ...([["house-h", 52, -45, 0], ["house-i", 63, -40, -Math.PI / 2], ["house-h", 47, 36, Math.PI / 2], ["house-i", -70, 42, 0], ["house-h", -86, 12, Math.PI / 2],
    ["house-i", -64, -6, Math.PI], ["house-h", -22, -66, 0]] as const).map(([kind, x, z, yaw]) => { const [X, Z] = sc(x, z); return { kind, x: X, z: Z, yaw }; }),
];
/**
 * The houses round the ring street, fronts on a circle facing the harbour (so turned any way, not by quarters:
 * they stand on the flat town ground and need no pads), with lanes out west to the square, north to the windmills
 * and east to the hamlet.
 */
const RING_HOUSES: B[] = (() => {
  const list: B[] = [], RF = RING_R1 + RING_ST + 0.4, lanes = [Math.PI, NORTH, 0], deg = Math.PI / 180;
  for (let a = 140 * deg; a < 400 * deg; ) {
    const kind = nextKind(), [hx, hz] = SIZE[kind]!, w = (hx + 0.6) / RF;
    if (lanes.some((l) => offA(a + w, l) < (3.2 + hx) / RF)) { a += 1 * deg; kindN--; continue; }
    const m = a + w, R = RF + hz;
    if (m + w > 400 * deg) break;
    list.push({ kind, x: r10(HC.x + Math.cos(m) * R), z: r10(HC.z + Math.sin(m) * R), yaw: Math.atan2(-Math.cos(m), -Math.sin(m)) });
    a = m + w;
  }
  return list;
})();
const MILL_R = 2.6;

// ───────────────────────── roads ─────────────────────────

/** dirt roads: town to the windmills and on to the cliffs, the square to the west farms, the ring to the hamlet */
const ROADS: [number, number][][] = [
  [[0, HC.z - RING_R1 - RING_ST], [3, -17], [12, -20], [24, -24], [32, -30], [40, -36], [41, -44], sc(28, -50), sc(16, -62), sc(4, -70)],
  [[PLAZA.x0, FOUNT.z], [-68, 21], sc(-68, 14), sc(-76, 4), sc(-80, -8), sc(-74, -26), sc(-60, -40)],
  [[HC.x + RING_R1 + RING_ST, HC.z], sc(36, 22), sc(48, 14), sc(56, 7.6), sc(62, 6)],
  [[32, -30], sc(42, -28), sc(52, -34), sc(62, -36)],
  [[-68, 21], sc(-64, 34), sc(-70, 38)],
];
/** the cliff path: along the north shore, 7 m in from the edge of the cliffs */
const CLIFF: [number, number][] = [];
for (let a = -150; a <= -32; a += 5) { const t = (a * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), R = coastR(c * 80, s * 80) - 7.5 * S; CLIFF.push([c * R, s * R]); }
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
const townY = (x: number, z: number) => q(QUAY_Y + Math.min(2.4, Math.max(0, harbourDist(x, z) - 9) * 0.07));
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
  ...Object.values(CAMPS).map((r) => ({ r, y: q(natural((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2)), m: 0.4 })),
  { r: PRESS, y: q(natural((PRESS.x0 + PRESS.x1) / 2, (PRESS.z0 + PRESS.z1) / 2)), m: 0.4 },
];
type Flat = (typeof FLATS)[number];
// round every flat place the ground climbs or falls at most 0.36 m a metre (steps of one 20 cm cube), which
// reaches no further than ~40 m on this island's heights: each flat is looked up only from the tiles that near
const flatTiles = new Tiles<Flat>(), inFlat = new Tiles<Flat>();
for (const f of FLATS) { flatTiles.add(f.r.x0 - 40, f.r.z0 - 40, f.r.x1 + 40, f.r.z1 + 40, f); inFlat.add(f.r.x0 - f.m, f.r.z0 - f.m, f.r.x1 + f.m, f.r.z1 + f.m, f); }

/** the harbour's own levels: the basins, the slips (falling into the water at their feet), the island, the quays */
function harbourLevel(x: number, z: number): number | null {
  if (harbourWater(x, z)) return BASIN;
  const r = Math.hypot(x - HC.x, z - HC.z), a = angH(x, z);
  if (r <= ISLE_R) {
    if (r < ISLE_IN || offA(a, NORTH) < Math.PI / 8) return QUAY_Y; // the court round the tower, and the way in from the causeway
    return r > ISLE_R - 0.6 ? 0 : SLIP_Y;
  }
  if (inSheds(r, a)) {
    if (offA(a, NORTH) < Math.PI / 24) return QUAY_Y; // the gateway through the sheds to the causeway (two slips wide)
    return r < RING_R0 + 0.6 ? 0 : SLIP_Y;
  }
  if (inR(x, z, QUAYW) || inR(x, z, QUAYE)) return QUAY_Y;
  return null;
}

function level(x: number, z: number) {
  const hl = harbourLevel(x, z);
  if (hl !== null) return hl;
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
  slip: hex("#b3a993"), slipB: hex("#a69c86"), slipWet: hex("#7f7a6a"),
  dirt: hex("#cdb58a"), dirtB: hex("#bea57a"), soil: hex("#7a5a3a"), furrow: hex("#654a30"),
  wheat: hex("#d4b45c"), wheatB: hex("#c7a64f"), stubble: hex("#c9b47a"), stubbleB: hex("#b9a46c"), pasture: hex("#7fae4c"), pastureB: hex("#74a345"),
  plough: hex("#8d6a47"), ploughB: hex("#7b5b3c"), vine: hex("#6d8c3e"), vineSoil: hex("#a68a62"),
};
const PLOTS = [[G.wheat, G.wheatB], [G.pasture, G.pastureB], [G.plough, G.ploughB], [G.stubble, G.stubbleB], [G.vine, G.vineSoil], [G.pasture, G.lush]] as const;
/** farmland: the two patchworks of small fields, east and west of the town */
const FARM_E: Rect = { x0: 40, z0: -68, x1: 86, z1: 51 }, FARM_W: Rect = { x0: -108, z0: -24, x1: -70, z1: 73 };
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
  if (h >= QUAY_Y - 0.01 && (rH <= RING_R1 + RING_ST + 0.5 || harbourDist(x, z) < 3.6)) {
    const onMole = inR(x, z, MOLES);
    if ((rH > ISLE_R - 0.35 && rH <= ISLE_R) || (rH >= RING_R0 && rH < RING_R0 + 0.3) || (onMole && (Math.abs(x) < TW + 0.3 || z >= MOUTH - 0.3 || Math.abs(x) > TW + QW - 0.3))) return G.kerb;
    const v = hash(Math.floor(x / 0.6), Math.floor(z / 0.4 + (Math.floor(x / 0.6) % 2) * 0.5), 3);
    return v < 0.33 ? G.quayA : v < 0.66 ? G.quayB : G.quayC;
  }
  // the slips under the sheds: worn stone in bands across, darker where the water washes up them
  if (h > WATER_Y && h < QUAY_Y - 0.01 && (rH <= ISLE_R || inSheds(rH, angH(x, z)))) return h < 0.1 ? G.slipWet : Math.floor(rH / 0.6) % 2 ? G.slip : G.slipB;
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
  for (const c of Object.values(CAMPS)) if (inR(x, z, c)) return G.dirtB;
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
  if (harbourWater(x, z) || inR(x, z, MOLES) || Math.hypot(x - HC.x, z - HC.z) < RING_R1 + RING_ST + 1 || townMask(x, z, e) > 0.5) return IN.stone;
  if (rk > 0.4 && e > -3) return IN.cliff;
  if (h < 0.7 || e < 9) return rk > 0.4 ? IN.rock : IN.sand;
  return IN.soil;
}

// ───────────────────────── things ─────────────────────────

/** where a rowboat can be pushed off the south beach, west of the harbour mouth (found on the terrain) */
const BEACH = (() => {
  for (let x = -TW - QW - 6; x > -80; x -= 1) {
    const z0 = Math.sqrt(Math.max(0, coastR(x, 95 * S) ** 2 - x * x));
    for (let z = z0 - 12; z < z0 + 4; z += 0.5) if (edge(x, z) < 3 && edge(x, z) > 1 && heightAt(x, z) > 0.05 && heightAt(x, z) < 0.5) return { x: r10(x), z: r10(z), yaw: -Math.PI / 2 }; // (bow out to sea, south: the bow lies along (cos yaw, 0, -sin yaw))
  }
  return { x: -40, z: 88, yaw: -Math.PI / 2 };
})();

/**
 * The boats moored afloat in the basins: not scene things but the game's (game/boat.ts), so you can take any of
 * them out. `seed` and `paint` make the hull (harbour.ts `boat`); the two big merchantmen (scale 1.6) carry a sail.
 * A sailing dinghy waits by the west quay, next to where you start.
 */
export type Mooring = { x: number; z: number; yaw: number; scale: number; seed: number; paint: RGB; rig: "oars" | "sail" | "dinghy"; look?: Look };
/** Carthage's boats: bright hulls, a gold or white strake, and an eye each side of the bow to see the way */
const PUNIC: Record<string, Look> = { "boat-a": { hull: "#2f6fa8", trim: "#e0a93c", bottom: "#8a2f35", eyes: true, sail: "stripes" }, "boat-b": { hull: "#8a2f35", trim: "#efe6d0", bottom: "#3a3633", eyes: true, sail: "stripes" }, "boat-c": { hull: "#e0a93c", trim: "#8a2f35", bottom: "#2f4470", eyes: true, sail: "ochre" } };
const MOORINGS: Mooring[] = [];
/** reserved spots, for the cooking game and anything else that builds on the island */
/** the trade loop (game/economy.ts, fleet.ts, property.ts): the market stall on the west quay between the tower and
 * the first warehouse, the berth for the ship you buy along the quay below it (bow north), your hut up from the
 * beach (door to the south), a second garden plot north of the first, the preserving bench beside the kitchen */
const MARKET = { x: -18, z: 49.6, yaw: Math.PI / 2, name: "Harbour market" }, BERTH = { x: -TW + 2.3, z: HC.z + 32, yaw: Math.PI / 2, edge: [-TW, HC.z + 32] as const };
const HOME = { x: -40, z: 74, yaw: 0 }, PLOT2: Rect = { x0: -44, z0: 64.5, x1: -36, z1: 69.5 }, JARS = { x: -35.6, z: 52, yaw: 0 };
/** the boathouse, on piles beside the west quay's first jetty (below the berth), and the ferry along the quay south of it with her stand
 * against the warehouse */
/** the warehouse for sale by the market (game/network.ts), behind the stall */
const DEPOT = { x: -23.5, y: 0.55, z: 49.1, yaw: Math.PI / 2 };
const BOATHOUSE = { x: -TW + 2.35, y: QUAY_Y - 0.05, z: HC.z + 45.06, yaw: Math.PI, piles: true, slip: { x: -TW + 5.65, z: HC.z + 42, yaw: Math.PI / 2 } };
const FERRY = {
  stand: { x: -TW - 3.05, y: QUAY_Y, z: HC.z + 54.5, yaw: Math.PI / 2 }, boat: { x: -TW + 1.75, z: HC.z + 52, yaw: -Math.PI / 2 }, land: [-TW - 0.7, QUAY_Y, HC.z + 52] as const,
  out: [[-2.6, 74], [-2, 82], [-1.8, 92], [-2.4, 104], [-1.5, 116], [0, 136]] as const, turn: 2.5,
};
/** by every warehouse door on the trade quays: a heap of cargo and two barrels */
function quayCargo() {
  const at = (x: number, z: number, yaw = 0): Placement => ({ x, y: heightAt(x, z), z, yaw });
  const cg: Placement[] = [], bar: Placement[] = [];
  for (const w of BUILDINGS) if (w.kind.startsWith("wh-")) {
    const side = Math.sign(w.x), fx = w.x - side * (SIZE[w.kind]![1] + 1.6), r = hash(Math.round(w.z), 3, 7);
    cg.push({ x: fx, y: QUAY_Y, z: w.z + (r - 0.5) * 4, yaw: side > 0 ? 0 : Math.PI });
    bar.push(at(fx - side * 0.3, w.z + 3.6 + r, r * 6), at(fx, w.z + 4.3 + r, 1 + r));
  }
  bar.push(at(HC.x + 2.4, HC.z - 3.0), at(HC.x + 3.0, HC.z - 2.4, 0.8), at(COOK.x0 + 0.6, COOK.z0 - 0.6));
  return { cg, bar };
}
/** the town's crates and barrels (on the quays, on the admiral's isle, by the kitchen): carryable, game/storage.ts */
const townBoxes = () => { const { cg, bar } = quayCargo(); return [...spotsAt("barrel", bar), ...cg.flatMap((p) => spotsAround(p, CARGO_CRATES))]; };
/** spots round a market stall: `side` along its counter, `front` out from it */
export const aroundStall = (m: { x: number; z: number; yaw?: number }, at: [number, number][]) => at.map(([s, f]): [number, number] => { const c = Math.cos(m.yaw ?? 0), n = Math.sin(m.yaw ?? 0); return [m.x + s * c + f * n, m.z - s * n + f * c]; });
export const ISLAND_LAYOUT = { roads: ROADS, cliffPath: CLIFF, garden: GARDEN, cook: COOK, beach: BEACH, plaza: PLAZA, harbour: { ...HC, isle: ISLE_R, ring: [RING_R0, RING_R1] }, trade: TRADE, moorings: MOORINGS, wheat: FIELDS,
  market: MARKET, regulars: aroundStall(MARKET, [[-2.6, 2.0], [2.9, 2.6], [0.6, 4.2]]), berth: BERTH, boathouse: BOATHOUSE, ferry: FERRY, depot: DEPOT, home: HOME, plot2: PLOT2, jars: JARS, press: PRESS, olives: OLIVES, boxes: townBoxes,
  // the festivals' fair (game/festivals.ts): a ring dance round the fountain in the square
  fair: { x: FOUNT.x, z: FOUNT.z, r: 3.3, gap: 1.8 } };

const BOATS: { k: string; at: Placement }[] = [];
/**
 * The island's things. Every section places the whole island (the same dice each time, so nothing moves from one
 * section to the next), but makes the models only of what stands inside its own window; the rest goes to `far`,
 * for the view from afar (`farView`).
 */
function islandKinds(win: Rect, far: Map<string, Placement[]>): Kind[] {
  MOORINGS.length = 0; BOATS.length = 0; // (made again after a voyage away and back)
  const kinds: Kind[] = [];
  const add = (name: string, parts: () => Part[], at: Placement[]) => {
    const here = at.filter((p) => inR(p.x, p.z, win)), away = at.filter((p) => !inR(p.x, p.z, win));
    if (away.length) far.set(name, [...(far.get(name) ?? []), ...away]);
    if (here.length) kinds.push({ name, parts: parts(), at: here });
  };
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
    "wh-a": () => medWarehouse({ seed: 21, hx: 6.5, hz: 4.0, plaster: MED.ochre }), "wh-b": () => medWarehouse({ seed: 22, hx: 5.5, hz: 4.0, plaster: MED.white }),
  };
  const byKind = new Map<string, Placement[]>();
  BUILDINGS.forEach((b, i) => { const l = byKind.get(b.kind) ?? []; l.push({ x: b.x, y: PADS[i]!.y, z: b.z, yaw: b.yaw }); byKind.set(b.kind, l); });
  for (const b of RING_HOUSES) { const l = byKind.get(b.kind) ?? []; l.push({ x: b.x, y: QUAY_Y, z: b.z, yaw: b.yaw }); byKind.set(b.kind, l); }
  for (const [k, l] of byKind) add(k, house[k]!, l);
  const PY = townY(FOUNT.x, FOUNT.z);
  add("fountain", () => medFountain(), [{ x: FOUNT.x, y: PY, z: FOUNT.z, yaw: 0 }]);
  add("windmill", () => medWindmill(), MILLS.map((m, i) => ({ x: m.x, y: MILLPADS[i]!.y, z: m.z, yaw: 0.25 + i * 0.4 })));
  add("bench", () => bench(), [{ x: -59.5, y: PY, z: 14.6, yaw: 0 }, { x: -52.5, y: PY, z: 14.6, yaw: 0 }, { x: -61.6, y: PY, z: 20, yaw: Math.PI / 2 }, { x: -50.4, y: PY, z: 20, yaw: Math.PI / 2 },
    { x: -TW - 2.2, y: QUAY_Y, z: HC.z + 38, yaw: Math.PI / 2 }, { x: TW + 2.2, y: QUAY_Y, z: HC.z + 58, yaw: Math.PI / 2 }, { x: HC.x - 2.9, y: QUAY_Y, z: HC.z + 3.2, yaw: 0.8 }]);

  // the round harbour (Carthage's plan): seven sectors of the ring of sheds (the eighth is the mouth to the trade
  // harbour; the north one has the gateway to the causeway), eight round the island (the north one open to it)
  const ring: Placement[] = [], ringGate: Placement[] = [], isle: Placement[] = [], isleGate: Placement[] = [];
  const Rm = (RING_R0 + RING_R1) / 2, Im = (ISLE_IN + ISLE_R) / 2, A8 = Math.PI / 4;
  for (let k = 0; k < 8; k++) {
    const phi = k * A8, n = offA(phi, NORTH) < 0.1;
    if (offA(phi, SOUTH) > 0.1) (n ? ringGate : ring).push({ x: HC.x + Math.cos(phi) * Rm, y: QUAY_Y, z: HC.z + Math.sin(phi) * Rm, yaw: -phi });
    (n ? isleGate : isle).push({ x: HC.x + Math.cos(phi) * Im, y: QUAY_Y, z: HC.z + Math.sin(phi) * Im, yaw: -phi });
  }
  const ringO = { rw: RING_R0, rb: RING_R1, span: A8, bays: 6, floor: SLIP_Y - QUAY_Y }, isleO = { rw: ISLE_R, rb: ISLE_IN, span: A8, bays: 2, floor: SLIP_Y - QUAY_Y, h0: 3.0, h1: 4.4 };
  add("sheds", () => slipSheds(ringO), ring); add("sheds-gate", () => slipSheds({ ...ringO, gate: true }), ringGate);
  add("isle-sheds", () => slipSheds(isleO), isle); add("isle-sheds-gate", () => slipSheds({ ...isleO, gate: true }), isleGate);
  add("causeway", () => causeway(RING_R0 - ISLE_R + 0.8), [{ x: HC.x, y: QUAY_Y, z: HC.z - ISLE_R + 0.4, yaw: Math.PI }]);
  // the trade harbour: short jetties out from the quays, the chain across the mouth between the outer towers
  const JW = [HC.z + 42, HC.z + 64], JE = [HC.z + 52, HC.z + 74];
  add("pier", () => pier(4.6), [...JW.map((z) => ({ x: -TW - 0.2, y: QUAY_Y - 0.05, z, yaw: Math.PI / 2 })), ...JE.map((z) => ({ x: TW + 0.2, y: QUAY_Y - 0.05, z, yaw: -Math.PI / 2 }))]);
  add("boathouse", boathouse, [BOATHOUSE]); add("boathouse-piles", boathousePiles, [BOATHOUSE]); add("ferry-stand", ferryStand, [FERRY.stand]); add("warehouse", warehouse, [DEPOT]);
  add("chain", () => harbourChain(2 * TW + 0.4, 1.3), [{ x: 0, y: 0.35, z: MOUTH - 2.2, yaw: 0 }]); // let down, so boats pass over it

  // boats: drawn up in the sheds (bow to the water), moored in the basins, and on the beaches
  const paint: Record<string, RGB> = { "boat-a": hex("#2f6fa8"), "boat-b": hex("#3b7d5c"), "boat-c": hex("#e0b43c") };
  const seedOf = (k: string) => 61 + Object.keys(paint).indexOf(k);
  const afloat = (k: string, x: number, z: number, yaw: number, scale = 1) => MOORINGS.push({ x, z, yaw, scale, seed: seedOf(k), paint: paint[k]!, rig: scale > 1.2 ? "sail" : "oars", look: PUNIC[k] });
  const ashore = (k: string, x: number, z: number, yaw: number) => BOATS.push({ k, at: { x, y: heightAt(x, z) + 0.36, z, yaw } });
  const kinds3 = ["boat-a", "boat-b", "boat-c"];
  for (const p of ring) for (let i = 0; i < 6; i++) {
    const t = -p.yaw - A8 / 2 + ((i + 0.5) * A8) / 6, h = hash(Math.round(t * 100), 1, 5);
    if (h < 0.3) continue; // an empty slip here and there
    const R = RING_R0 + 2.75;
    ashore(kinds3[Math.floor(h * 30) % 3]!, HC.x + Math.cos(t) * R, HC.z + Math.sin(t) * R, Math.PI - t);
  }
  for (const p of isle) for (let i = 0; i < 2; i++) {
    const t = -p.yaw - A8 / 2 + ((i + 0.5) * A8) / 2, h = hash(Math.round(t * 100), 2, 5);
    if (h < 0.25) continue;
    const R = Im + 0.2;
    ashore(kinds3[Math.floor(h * 30) % 3]!, HC.x + Math.cos(t) * R, HC.z + Math.sin(t) * R, -t);
  }
  for (const [k, deg, R] of [["boat-b", 200, 16], ["boat-a", 330, 15.5], ["boat-c", 40, 17]] as const) {
    const t = (deg * Math.PI) / 180;
    afloat(k, HC.x + Math.cos(t) * R, HC.z + Math.sin(t) * R, -t + Math.PI / 2);
  }
  // along the trade harbour's quays (a big merchantman among them; the ferry and the boathouse have the west quay by the first jetty) and beside the jetties
  const zq = HC.z + 34;
  afloat("boat-b", -TW + 1.2, JW[1]! + 7, Math.PI / 2 - 0.04);
  afloat("boat-c", TW - 1.2, zq + 4, -Math.PI / 2); afloat("boat-b", TW - 1.5, JE[0]! + 10, -Math.PI / 2 + 0.03, 1.6); afloat("boat-a", TW - 1.2, JE[1]! + 8, -Math.PI / 2);
  afloat("boat-a", -TW + 2.6, JW[1]! - 1.9, 0.04); afloat("boat-c", TW - 2.6, JE[0]! - 1.9, Math.PI); afloat("boat-b", TW - 2.6, JE[1]! + 2.1, Math.PI - 0.05);
  afloat("boat-a", 2.4, MOUTH - 12.5, 0.25);
  ashore("boat-b", BEACH.x - 4, BEACH.z - 1.5, 1.2); ashore("boat-c", BEACH.x + 5, BEACH.z - 0.5, 1.9);
  for (const z of [-4, 6]) { const x = BAY.x - BAY.r - 2.5; ashore(z < 0 ? "boat-a" : "boat-c", x, BAY.z + z, z * 0.05); }
  for (const k of ["boat-a", "boat-b", "boat-c"]) add(k, () => boat(seedOf(k), paint[k]!), BOATS.filter((b) => b.k === k).map((b) => b.at));
  // cargo on the quays, by the warehouse doors (its crates and the barrels there are the game's: quayBoxes)
  add("cargo", () => cargo(31), quayCargo().cg);

  // nature: keep clear of the town, the square, roads, fields, beaches and each other
  const busy = (x: number, z: number, m: number) => townMask(x, z, edge(x, z)) > 0.05 || FLATS.some((f) => inR(x, z, f.r, f.m + m)) || roadDist(x, z) < 0.8 + m * 0.5;
  const land = (x: number, z: number, m: number) => edge(x, z) > m && heightAt(x, z) > 0.7;
  const placed: [number, number, number][] = [];
  const near = new Tiles<[number, number, number]>();
  const free = (x: number, z: number, r: number) => near.at(x, z).every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > Math.max(r, pr));
  const put = (list: Placement[], x: number, z: number, r: number, scale: number, rot: number) => {
    const p: [number, number, number] = [x, z, r]; placed.push(p); near.add(x - 8, z - 8, x + 8, z + 8, p); list.push(at(x, z, rot, scale, -0.05));
  };
  // (no tree in front of a door: the 2 m before every house's front)
  const atDoor = (x: number, z: number) => BUILDINGS.some((b) => { const d = (SIZE[b.kind]?.[1] ?? 3) + 2; return Math.hypot(b.x + Math.sin(b.yaw) * d - x, b.z + Math.cos(b.yaw) * d - z) < 3; });
  const scatter = (lists: Placement[][], n: number, tries: number, pick: (r: () => number) => [number, number], r: number, m: number, sc: [number, number], seed: number, ok = (_x: number, _z: number) => true) => {
    const rr = rng(seed);
    for (let k = 0; k < tries && lists.flat().length < n; k++) {
      const [x, z] = pick(rr);
      if (busy(x, z, m) || !land(x, z, m + 1) || !free(x, z, r) || !ok(x, z) || atDoor(x, z)) continue;
      put(lists[Math.floor(rr() * lists.length)]!, x, z, r, sc[0] + rr() * (sc[1] - sc[0]), rr() * 6);
    }
  };
  const disc = (cx: number, cz: number, R: number) => (r: () => number): [number, number] => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R; return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; };
  const anywhere = (r: () => number): [number, number] => [-HALF + r() * HALF * 2, -HALF + r() * HALF * 2];

  // street lamps (lit at dusk): along the trade quays' edges, round the ring street, at the square's corners and
  // out along the roads near town; kept clear of the cargo, the market stall, the bikes and the berth
  const lamps: Placement[] = [], { cg, bar } = quayCargo();
  const keepOff = [...cg, ...bar, MARKET, BERTH, ...BIKES];
  const lamp = (x: number, z: number, yaw: number) => {
    if (!free(x, z, 1.2) || keepOff.some((p) => Math.hypot(p.x - x, p.z - z) < 2.6) || edge(x, z) < 0.5) return;
    put(lamps, x, z, 1.2, 1, yaw);
  };
  for (let z = HC.z + 19; z < MOUTH - 2; z += 13) { lamp(-TW - 0.9, z, Math.PI); lamp(TW + 0.9, z + 6.5, 0); }
  for (let a = -Math.PI; a < Math.PI; a += Math.PI / 7) {
    if (offA(a, SOUTH) < OPEN + 0.12) continue;
    const R = RING_R1 + RING_ST - 0.45;
    lamp(HC.x + Math.cos(a) * R, HC.z + Math.sin(a) * R, Math.atan2(Math.sin(a), -Math.cos(a)));
  }
  for (const [x, z] of [[PLAZA.x0 + 0.9, PLAZA.z0 + 0.9], [PLAZA.x1 - 0.9, PLAZA.z0 + 0.9], [PLAZA.x0 + 0.9, PLAZA.z1 - 0.9], [PLAZA.x1 - 0.9, PLAZA.z1 - 0.9]] as const)
    lamp(x, z, Math.atan2(-(FOUNT.z - z), FOUNT.x - x));
  for (const rd of ROADS.slice(0, 4)) {
    let along = 0;
    for (let i = 1; i < rd.length && along < 70; i++) {
      const a = rd[i - 1]!, b = rd[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      for (let t = 4; t < L && along + t < 70; t += 14) {
        const sg = (i + Math.round(t)) % 2 ? 1 : -1, x = a[0] + ((b[0] - a[0]) * t) / L + nx * sg * 1.9, z = a[1] + ((b[1] - a[1]) * t) / L + nz * sg * 1.9;
        if (FLATS.some((f) => inR(x, z, f.r, f.m + 0.6))) continue;
        lamp(x, z, Math.atan2(nz * sg, -nx * sg));
      }
      along += L;
    }
  }
  add("street-lamp", () => streetLamp(), lamps);

  // the lone fir on a headland of the cliff path, a rock outcrop beside it (photo 3)
  const head = CLIFF[Math.floor(CLIFF.length * 0.55)]!, hx = head[0] * 1.04, hz = head[1] * 1.04;
  const fir: Placement[] = [], rocks: Placement[] = [];
  put(fir, hx, hz, 3, 1.25, 0.4); put(rocks, hx + 3.2, hz + 1.4, 3, 1, 1.0);
  add("spruce-lone", () => spruce(149, 1.1), fir);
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
  for (const [x, z] of [[-45.4, 3.2], [-66, 8], [-66, 24]] as const) put(cyp[0]!, x, z, 1.4, 1, 1);
  add("cypress-a", () => cypress(81), cyp[0]!); add("cypress-b", () => cypress(82, 1.15), cyp[1]!);

  // the wooded hill: spruces and birches up top, stone pines round its foot
  const spr: Placement[][] = [[], [], []], bir: Placement[][] = [[], [], []], pin: Placement[][] = [[], [], []], olv: Placement[][] = [[], [], []];
  scatter(spr, 50, 3000, disc(HILL.x, HILL.z, 26), 2.8, 0.5, [0.8, 1.1], 74);
  scatter(bir, 22, 2000, disc(HILL.x + 15, HILL.z + 11, 18), 2.4, 0.5, [0.85, 1.15], 73);
  scatter(pin, 26, 3000, disc(HILL.x, HILL.z, 44), 6.5, 2, [0.85, 1.15], 75, (x, z) => Math.hypot(x - HILL.x, z - HILL.z) > 22);
  // stone pines dotted over the rest of the island, olive groves on the south-west slopes and round the hamlet
  scatter(pin, 60, 6000, anywhere, 7, 2.5, [0.85, 1.15], 76);
  scatter(olv, 40, 3000, disc(-58 * S, 58 * S, 24), 3.2, 1.5, [0.9, 1.2], 72);
  scatter(olv, 58, 2000, disc(66 * S, -2 * S, 24), 3.2, 1.5, [0.9, 1.2], 78, (x, z) => edge(x, z) > 8);
  spr.forEach((l, i) => add(`spruce-${i}`, () => spruce(141 + i, 0.9 + i * 0.1), l));
  bir.forEach((l, i) => add(`birch-${i}`, () => birch(131 + i, i + 1), l));
  pin.forEach((l, i) => add(`pine-${i}`, () => stonePine(151 + i), l));
  olv.forEach((l, i) => add(`olive-${i}`, () => olive(91 + i), l));
  OLIVES.length = 0;
  olv.forEach((l, i) => { for (const o of l) if (inR(o.x, o.z, win)) OLIVES.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw, scale: o.scale ?? 1, seed: 91 + i }); });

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
  hed.forEach((l, i) => add(`bush-${i}`, () => bush(171 + i), l));

  // two wheat fields behind fences, by the farmhouses
  const wheat: Placement[][] = [[], [], [], []], wr = rng(76), fence: Placement[] = [];
  for (const [n, F] of FIELDS.entries()) {
    const y = FLATS.find((f) => f.r === F)!.y;
    for (let x = F.x0 + 1; x < F.x1; x += 2) for (let z = F.z0 + 1; z < F.z1; z += 2) wheat[Math.floor(wr() * 4)]!.push({ x, y, z, yaw: wr() < 0.5 ? 0 : Math.PI });
    const E = { x0: F.x0 - 0.5, x1: F.x1 + 0.5, z0: F.z0 - 0.5, z1: F.z1 + 0.5 };
    for (let x = E.x0; x < E.x1 - 0.1; x += 2) { fence.push({ x, y, z: E.z0, yaw: 0 }); if (Math.abs(x + 1 - (E.x0 + E.x1) / 2) > 1.5 || n) fence.push({ x, y, z: E.z1, yaw: 0 }); }
    for (let z = E.z0; z < E.z1 - 0.1; z += 2) { fence.push({ x: E.x0, y, z: z + 2, yaw: Math.PI / 2 }); fence.push({ x: E.x1, y, z: z + 2, yaw: Math.PI / 2 }); }
  }
  wheat.forEach((l) => add("wheat", () => wheatPatch(3000 + wheat.indexOf(l) * 17, 3000 - wheat.indexOf(l) * 23), l));
  add("fence", () => fenceSegment(), fence);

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
  add("wall-a", () => lowWall(2.4, 95), walls[0]!); add("wall-b", () => lowWall(2.4, 96), walls[1]!);
  add("outcrop", () => outcrop(97), rocks);

  // flower meadows: on the cliff tops along the path, and on the open hillsides
  const mead: Placement[][] = [[], [], [], [], [], []], mr = rng(77), mtiles = new Tiles<[number, number]>();
  let nm = 0;
  const meadow = (x: number, z: number) => {
    if (nm >= 300 || busy(x, z, 0.6) || !land(x, z, 2.5) || plotOf(x, z)) return;
    if (near.at(x, z).some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.8) || mtiles.at(x, z).some(([px, pz]) => Math.abs(px - x) < 2 && Math.abs(pz - z) < 2)) return;
    mtiles.add(x, z, x, z, [x, z]); mead[Math.floor(mr() * 6)]!.push(at(x, z, Math.floor(mr() * 4) * (Math.PI / 2))); nm++;
  };
  for (const [x, z] of CLIFF) for (let k = 0; k < 6; k++) meadow(x + (mr() - 0.5) * 12, z + (mr() - 0.5) * 12);
  for (let x = -100; x < 100 && nm < 300; x += 2) for (let z = -100; z < 88 && nm < 300; z += 2) if (noise(x * 0.09, z * 0.09, 51) > 0.64) meadow(x, z);
  mead.forEach((l, i) => add("meadow", () => meadowPatch(4000 + i * 13, 4000 + i * 29, () => true), l));
  return smoothKinds(kinds);
}

// made when the world is first built from the island (and let go again by `release` when you sail away from it,
// as one island of a chain: island/chain/)


// ───────────────────────── the four sections ─────────────────────────

/**
 * The island is too big for a phone to hold whole (about 750 MB), so it is four sections, each a world of its own:
 * the harbour town with the west farms, the wooded hill, the windmill ridge with the north cliffs, and the east bay.
 * They share one set of coordinates, ground and dice; a section only builds its own `window` (whole 4 m chunks), a
 * few metres wider than its ground on every side, so you can step over the line and back without going to and fro.
 * The rest of the island is drawn from afar (`farView`). Walking or sailing over the line travels to the next one
 * (island/chain/voyage.ts), and only one is ever in memory.
 */
export type SectionId = "town" | "wood" | "ridge" | "bay";
export const SECTIONS: Record<SectionId, { label: string; window: Rect }> = {
  town: { label: "Carthage town", window: { x0: -112, z0: -28, x1: 56, z1: 128 } },
  wood: { label: "Pinewood Hill", window: { x0: -112, z0: -112, x1: 8, z1: -12 } },
  ridge: { label: "Windmill Ridge", window: { x0: -8, z0: -112, x1: 104, z1: -12 } },
  bay: { label: "White Bay", window: { x0: 40, z0: -36, x1: 128, z1: 100 } },
};
/** which section's ground a point is on (every point of the island and the sea round it is one's) */
export const sectionAt = (x: number, z: number): SectionId => (x >= 48 ? (z >= -28 ? "bay" : "ridge") : z >= -20 ? "town" : x < 0 ? "wood" : "ridge");
/** how far over the line you go before the next section takes over */
const OVER = 4;
/** the section to go on to from `here`, once you are well over the line; null while you are still in this one */
export function sectionPast(here: SectionId, x: number, z: number): SectionId | null {
  const to = sectionAt(x, z);
  if (to === here) return null;
  for (const [dx, dz] of [[OVER, 0], [-OVER, 0], [0, OVER], [0, -OVER]] as const) if (sectionAt(x + dx, z + dz) === here) return null;
  return to;
}
/** metres inside the island's coast (negative: out at sea) */
export const coastEdge = edge;

/** what a building looks like from afar: half sizes, wall height, walls, roof (null: flat) */
const FAR_WALL: Record<string, [number, RGB, boolean]> = {
  "house-a": [6, MED.white, true], "house-b": [6.7, MED.ochre, false], "house-c": [3.1, MED.pink, true], "house-d": [8.9, MED.yellow, true], "house-e": [6.7, MED.white, false],
  "house-f": [6, MED.rose, true], "house-g": [8.9, MED.pink, true], "house-h": [3.1, MED.white, true], "house-i": [6, MED.white, true],
  "wh-a": [4.8, MED.ochre, true], "wh-b": [4.8, MED.white, true], church: [6.6, MED.white, true], tower: [11, MED.stoneA, false],
};
/** a tree from afar: trunk height, crown's middle height, its half width and half height, colour */
const FAR_TREE: [RegExp, number, number, number, number, RGB][] = [
  [/^pine/, 4.6, 5.6, 2.7, 1.1, hex("#5f8a3e")], [/^cypress/, 0.6, 3.4, 0.6, 3.0, hex("#3f6238")], [/^olive/, 1.2, 2.4, 1.6, 1.1, hex("#8b9a68")],
  [/^spruce/, 0.8, 4.2, 1.6, 3.6, hex("#3f6a48")], [/^birch/, 2.4, 4.6, 1.4, 2.2, hex("#8fb04e")], [/^bush/, 0, 0.6, 1.0, 0.6, hex("#6d8c3e")],
];
/**
 * The rest of the island as seen from one section: its ground as one smooth sheet on 2 m squares (the sea bed too,
 * so the bays look as deep as they are), and a few dozen triangles for each house and tree. Made once, never
 * changed; 7 floats a vertex.
 */
function farView(win: Rect, far: Map<string, Placement[]>): Float32Array {
  const v: number[] = [], ST = 2, N = (2 * HALF) / ST, N1 = N + 1, H = new Float32Array(N1 * N1), X = (i: number) => -HALF + i * ST;
  for (let k = 0; k <= N; k++) for (let i = 0; i <= N; i++) { // (the corners' heights: the mean of the cells round each, as the smoothed ground is drawn)
    const x = X(i), z = X(k); let h = 0;
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const) h += heightAt(x + dx, z + dz);
    H[k * N1 + i] = h / 4;
  }
  const tri = (a: readonly number[], b: readonly number[], c: readonly number[], col: RGB, s = 1) => { for (const p of [a, b, c]) v.push(p[0]!, p[1]!, p[2]!, col[0] * s, col[1] * s, col[2] * s, 41); };
  const quad = (a: number[], b: number[], c: number[], d: number[], col: RGB, s = 1) => { tri(a, b, c, col, s); tri(a, c, d, col, s); };
  const out = (i: number, k: number) => { const x = X(i) + 1, z = X(k) + 1; return !inR(x, z, win); };
  const P = (i: number, k: number) => [X(i), H[k * N1 + i]!, X(k)];
  for (let k = 0; k < N; k++) for (let i = 0; i < N; ) {
    if (!out(i, k)) { i++; continue; }
    const c = groundColor(X(i) + 1, X(k) + 1), h = H[k * N1 + i]!;
    const level = (n: number) => H[k * N1 + n] === h && H[(k + 1) * N1 + n] === h;
    let e = i + 1; // (a level run of one colour, the sea bed or a quay, is one quad)
    if (level(i)) while (e < N && level(e) && out(e, k)) { const q = groundColor(X(e) + 1, X(k) + 1); if (q[0] !== c[0] || q[1] !== c[1]) break; e++; }
    if (e > i + 1 && !level(e)) e--;
    quad(P(i, k), P(i, k + 1), P(e, k + 1), P(e, k), c);
    // a hem down where it meets the section's own ground, so no crack shows between the two
    for (let m = i; m < e; m++) for (const [di, dk, a, b] of [[1, 0, [m + 1, k], [m + 1, k + 1]], [-1, 0, [m, k + 1], [m, k]], [0, 1, [m + 1, k + 1], [m, k + 1]], [0, -1, [m, k], [m + 1, k]]] as const) {
      const ni = m + di, nk = k + dk;
      if (ni < 0 || nk < 0 || ni >= N || nk >= N || out(ni, nk)) continue;
      const p = P(a[0]!, a[1]!), q = P(b[0]!, b[1]!);
      quad(p, [p[0]!, p[1]! - 1.5, p[2]!], [q[0]!, q[1]! - 1.5, q[2]!], q, c, 0.85); quad(p, q, [q[0]!, q[1]! - 1.5, q[2]!], [p[0]!, p[1]! - 1.5, p[2]!], c, 0.85);
    }
    i = e;
  }
  /** a block with a gable roof (ridge along its x), or a flat one */
  const block = (p: Placement, hx: number, hz: number, h: number, wall: RGB, roof: boolean, y0 = -1) => {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), W = (x: number, y: number, z: number) => [p.x + x * c + z * s, p.y + y, p.z - x * s + z * c];
    const b = [[-hx, hz], [hx, hz], [hx, -hz], [-hx, -hz]] as const;
    for (let n = 0; n < 4; n++) { const [ax, az] = b[n]!, [bx, bz] = b[(n + 1) % 4]!; quad(W(ax, y0, az), W(bx, y0, bz), W(bx, h, bz), W(ax, h, az), wall, n % 2 ? 0.93 : 1); }
    if (!roof) { quad(W(-hx, h, hz), W(hx, h, hz), W(hx, h, -hz), W(-hx, h, -hz), MED.slab); return; }
    const r = h + hz * 0.36 + 0.2, ox = hx + 0.25, oz = hz + 0.35, e = h - 0.05;
    quad(W(-ox, e, oz), W(ox, e, oz), W(ox, r, 0), W(-ox, r, 0), MED.tileA); quad(W(ox, e, -oz), W(-ox, e, -oz), W(-ox, r, 0), W(ox, r, 0), MED.tileB);
    for (const g of [-1, 1]) { const a = W(g * hx, h, hz), t = W(g * hx, r - 0.1, 0), d = W(g * hx, h, -hz); if (g > 0) tri(a, d, t, wall); else tri(d, a, t, wall); }
  };
  /** a round thing: a spindle of six sides from y0 up to y1, `rad` wide at `ym` */
  const spindle = (x: number, z: number, y0: number, ym: number, y1: number, rad: number, col: RGB) => {
    for (let n = 0; n < 6; n++) {
      const a = (n / 6) * Math.PI * 2, b = ((n + 1) / 6) * Math.PI * 2, p = [x + Math.cos(a) * rad, ym, z + Math.sin(a) * rad], q = [x + Math.cos(b) * rad, ym, z + Math.sin(b) * rad];
      tri(q, p, [x, y1, z], col); tri(p, q, [x, y0, z], col, 0.8);
    }
  };
  for (const [name, at] of far) for (const p of at) {
    const w = FAR_WALL[name], k = p.scale ?? 1;
    if (w) {
      const [hx, hz] = SIZE[name]!;
      block(p, hx, hz, w[0], w[1], w[2]);
      // the door and the shuttered windows, front and back, a storey every 2.9 m
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), Q = (x: number, y: number, z: number) => [p.x + x * c + z * s, p.y + y, p.z - x * s + z * c];
      const pane = (x: number, y: number, side: number, hw: number, h: number, col: RGB) => { const z = side * (hz + 0.04), l = -side * hw; quad(Q(x + l, y, z), Q(x - l, y, z), Q(x - l, y + h, z), Q(x + l, y + h, z), col); };
      for (const side of [1, -1]) {
        if (side > 0) pane(0, 0.1, side, 0.5, 2.1, MED.shBrown);
        for (let y = 1.1; y + 1.5 < w[0]; y += 2.9) for (const x of [-0.55, 0.55]) pane(x * hx, y, side, 0.5, 1.15, name.length % 2 ? MED.shGreen : MED.shBlue);
      }
      continue;
    }
    if (name === "windmill") { spindle(p.x, p.z, p.y + 5, p.y + 6.2, p.y + 8.6, 2.4, MED.thatch); block(p, 1.8, 1.8, 6, MED.white, false); for (const d of [-1, 1]) block({ ...p, y: p.y + 5.6, x: p.x + Math.sin(p.yaw) * 2.4, z: p.z + Math.cos(p.yaw) * 2.4 }, d > 0 ? 3.4 : 0.35, 0.05, d > 0 ? 0.35 : 3.4, MED.canvas, false, d > 0 ? -0.35 : -3.4); continue; }
    if (name.startsWith("sheds")) { // the ring of ship sheds: a bay for every slip, tiled roofs
      for (let n = 0; n < 6; n++) { const t = -p.yaw - Math.PI / 8 + ((n + 0.5) * Math.PI) / 24, R = (RING_R0 + RING_R1) / 2; block({ x: HC.x + Math.cos(t) * R, y: QUAY_Y, z: HC.z + Math.sin(t) * R, yaw: -t }, 2.9, 1.6, 3.4, MED.ochre, true, 1.6); }
      continue;
    }
    const tr = FAR_TREE.find((t) => t[0].test(name));
    if (tr) {
      const [, th, cy, rw, rh, col] = tr;
      if (th > 0.7) block({ ...p, yaw: 0 }, 0.14 * k, 0.14 * k, th * k, hex("#6b5540"), false, -0.3);
      spindle(p.x, p.z, p.y + (cy - rh) * k, p.y + (cy - rh * (rh > 2 ? 0.55 : 0)) * k, p.y + (cy + rh) * k, rw * k, col);
    }
  }
  return new Float32Array(v);
}

/** a section as a scene (see farm/scene.ts). Its things are made when its world is first built and let go again by
 * `release` when you leave it; `far` is the rest of the island, to draw behind it */
export type SectionScene = Scene & { release(): void; far(): Float32Array };
function sectionScene(id: SectionId, spawn: Scene["spawn"], orbit: Scene["orbit"]): SectionScene {
  const { label, window: win } = SECTIONS[id];
  let K: Kind[] | null = null, F: Float32Array | null = null;
  const away = new Map<string, Placement[]>();
  const here = (b: Placement) => inR(b.x, b.z, win);
  const make = () => { away.clear(); return (K = islandKinds(win, away)); };
  return {
    name: "island", label, thirdPerson: true, window: win,
    half: HALF, haze: 0.35, ymin: -2.4, ymax: 28.0, waterY: WATER_Y,
    heightAt, groundColor, innerOf, kinds: () => K ?? make(),
    // the AO grid spans the section: at 20 cm it would be eight times as big
    aoCell: 0.4,
    // ... and it opens on the 20 cm grid: at 10 cm the ground alone takes three times as long to build
    floor: 0.2,
    sway: { stalk: SWAY.stalk, leaf: () => [...SWAY.leaf(), ...LEAVES] },
    pools: id === "town" ? [[FOUNT.x - FOUNTAIN.r, townY(FOUNT.x, FOUNT.z) + 0.1, FOUNT.z - FOUNTAIN.r, FOUNT.x + FOUNTAIN.r, townY(FOUNT.x, FOUNT.z) + FOUNTAIN.water, FOUNT.z + FOUNTAIN.r, 1]] : [],
    sea: { floorY: FLOOR_Y, floor: G.deepest, wade: 1.15 },
    bikes: BIKES.filter(here),
    spawn, orbit,
    release: () => { K = null; F = null; away.clear(); },
    far: () => { if (!F) { if (!K) make(); F = farView(win, away); away.clear(); } return F; },
  };
}
const BIKES: Placement[] = [{ x: -TW - 2.4, y: QUAY_Y, z: HC.z + 47, yaw: 0 }, { x: 60, y: 0, z: 8.6, yaw: Math.PI / 2 }, { x: 14.5, y: 0, z: -21.4, yaw: 0.6 }].map((b) => ({ ...b, y: heightAt(b.x, b.z) }));
const on = (x: number, z: number, yaw: number, pitch = -0.08) => ({ x, y: heightAt(x, z) + 0.2, z, yaw, pitch });

/** the harbour town (the section you arrive at by ferry, with the market and the berth) */
export const islandScene = sectionScene("town", { x: -TW - 2.2, y: 0.8, z: HC.z + 50, yaw: 0, pitch: -0.12 }, { yaw: 0.5, pitch: 0.78, dist: 260, tx: 0, tz: 8 });
export const woodScene = sectionScene("wood", on(-26, -38, 0.6), { yaw: 0.5, pitch: 0.7, dist: 150, tx: -46, tz: -50 });
export const ridgeScene = sectionScene("ridge", on(20, -27, 0.4), { yaw: 0.5, pitch: 0.7, dist: 150, tx: 40, tz: -50 });
export const bayScene = sectionScene("bay", on(75, 20, 0.9), { yaw: 0.8, pitch: 0.7, dist: 150, tx: 78, tz: 10 });
/** a beach in a section for the rowboat, its bow out to sea and no rocks or bars before it: the first level sand going
 * round the coast between two directions (degrees) */
function landing(id: SectionId, from: number, to: number) {
  for (let d = from; from < to ? d <= to : d >= to; d += from < to ? 1 : -1) {
    const a = (d * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    for (let R = 125; R > 60; R -= 0.5) {
      const x = c * R, z = s * R, e = edge(x, z);
      if (e < 1) continue;
      if (e < 3.5 && sectionAt(x, z) === id && heightAt(x, z) > 0.05 && heightAt(x, z) < 0.55 && heightAt(x + c * 4, z + s * 4) < -0.2 && [5, 6, 7, 8, 9, 10].every((o) => [-1, 0, 1].every((l) => heightAt(x + c * o - s * l, z + s * o + c * l) < -0.35))) return { x: r10(x), z: r10(z), yaw: Math.atan2(-s, c) };
      break;
    }
  }
  return null;
}
export const BEACHES = { wood: landing("wood", 196, 235) ?? { x: -98, z: -30, yaw: Math.PI }, ridge: landing("ridge", -20, -50) ?? { x: 96, z: -40, yaw: 0 }, bay: landing("bay", 14, 45) ?? { x: 96, z: 34, yaw: 0 } };
export { ROADS, CLIFF, FIELDS, MILLS, BUILDINGS };
