/**
 * Highfield, the plateau farm island out west: a round table of land some 20 m above the sea, cliffs all round.
 * The only way up is from the little stone quay in the south cove: a long stair of some 120 steps zig-zagging up
 * a gully in the cliff, whitewashed parapets on its outer side and landings at the turns (like the stair up the
 * caldera cliff on Santorini).
 *
 * On top it is mostly fields: wheat (two fields standing, the rest stubble and golden bands), a big vegetable
 * ground of cabbages, lettuces and pumpkins, and in the north two sheep pastures inside dry-stone walls with a
 * fold. The farmstead in the middle: a two-storey farmhouse, a big barn, haystacks, a well and a round threshing
 * floor; a windmill near the south-west rim grinds the grain.
 *
 * The farm is built the inland way: oak frames with limewashed walls between, under thick straw thatch, and two
 * more cottages stand round the farmstead.
 *
 * North is -z; the world is 192 m square (half 96).
 */
import { stonePine, cypress, olive, bush } from "../plants";
import { pier, boat, lowWall, bench } from "../harbour";
import { spotsAt, spotsAround } from "../../game/storage";
import { medHouse, medWarehouse, medWindmill, MED } from "../med-kit";
import { wheatPatch, meadowPatch } from "../../farm/farm-scene";
import type { Placement } from "../../voxelcore";
import { aroundStall, type Mooring } from "../island-scene";
import type { Layout } from "../../game/layout";
import { haystack, well, vegRow, crates, CRATE_STACK, parapet } from "./props";
import { dockside } from "./dockside";
import {
  G, INNER, hex, Flats, Paths, Stair, Placer, KindList, isleScene, lampsAlong, streetLamp, seabed, seaColor, q, smooth, noise, hash, rect, inR, out, disc, inRect, WATER_Y, type RGB, type Rect, type P2,
} from "./kit";

const HALF = 96, QUAY_Y = 0.6;
/** the stair: three flights across the gully, from the quay up to the rim */
export const STAIR = new Stair([[-9, 55.4], [7.5, 49.7], [-7.5, 44.0], [7.5, 38.3], [7.5, 35.4]], QUAY_Y, 1.0, 1.3);
/** the plateau's level: where the stair comes out */
const TOP = STAIR.top;
/** the gully the stair climbs: open to the cove in the south */
const GULLY = { x0: -13, x1: 13, z0: 34, z1: 56 };
const COVE = { x: 0, z: 71, rx: 19, rz: 11 };
/** the way in to the cove from the sea, kept deep and clear of rocks */
const FAIRWAY: Rect = { x0: -5.5, z0: 72, x1: 3.5, z1: 95 };
const QUAY: Rect = { x0: -13, z0: 54.6, x1: 13, z1: 60.6 };
/** the boathouse on piles beside the jetty; the ferry alongside the quay west of it, her stand on the quay */
const BOATHOUSE: Layout["boathouse"] = { x: 2.94, y: QUAY_Y - 0.05, z: 63.3, yaw: Math.PI / 2, piles: true, slip: { x: 8.05, z: 63.4, yaw: -Math.PI / 2 } };
const FERRY: Layout["ferry"] = {
  stand: { x: -4.6, y: QUAY_Y, z: 58.1, yaw: 0 }, boat: { x: -4, z: QUAY.z1 + 1.75, yaw: 0 }, land: [-4, QUAY_Y, QUAY.z1 - 0.7],
  out: [[-5.5, 66.5], [-4.8, 72], [-2.2, 79], [-1, 86], [-1, 98], [-2, 116]],
};

function coastR(a: number) { const c = Math.cos(a), s = Math.sin(a); return 74 + 7 * noise(c * 1.4 + 3, s * 1.4 + 3, 501); }
const inCove = (x: number, z: number) => ((x - COVE.x) / COVE.rx) ** 2 + ((z - COVE.z) / COVE.rz) ** 2 < 1;
/** metres inside the coast */
const edge = (x: number, z: number) => coastR(Math.atan2(z, x)) - Math.hypot(x, z);
/** the face of the gully: from the quay up to the plateau, following the stair's corners */
function faceY(z: number) {
  const zs = [56, 55.4, 49.7, 44.0, 38.3, 34.8], ys = [QUAY_Y, QUAY_Y, ...[1, 2, 3].map((i) => STAIR.yAt(stairS(i))), TOP];
  if (z >= zs[0]!) return QUAY_Y;
  for (let i = 1; i < zs.length; i++) if (z >= zs[i]!) { const t = (zs[i - 1]! - z) / (zs[i - 1]! - zs[i]!); return ys[i - 1]! + (ys[i]! - ys[i - 1]!) * t; }
  return TOP;
}
function stairS(i: number) { let s = 0; for (let k = 1; k <= i; k++) s += Math.hypot(STAIR.pts[k]![0] - STAIR.pts[k - 1]![0], STAIR.pts[k]![1] - STAIR.pts[k - 1]![1]); return s; }

// ── the farm on top ──
const HOUSE = { x: -6, z: 10 }, BARN = { x: 12, z: 6 }, THRESH = { x: 2, z: 24, r: 4 }, WELL = { x: -1, z: 18 }, MILL = { x: -24, z: 36 };
/** the farmhands' cottages */
const COTTAGES = [{ x: -18, z: 14, yaw: 0 }, { x: 14, z: 23, yaw: -Math.PI / 2 }] as const;
export const WHEAT: Rect[] = [{ x0: 20, z0: -26, x1: 34, z1: -12 }, { x0: 24, z0: 12, x1: 38, z1: 26 }];
/** golden fields without standing stalks (cut, or painted bands of ripe wheat seen from afar) */
const STUBBLE: Rect[] = [{ x0: 38, z0: -30, x1: 56, z1: -6 }, { x0: 20, z0: -6, x1: 40, z1: 8 }, { x0: 40, z0: 4, x1: 56, z1: 28 }];
export const VEG: Rect = { x0: -34, z0: -8, x1: -14, z1: 6 };
export const PASTURES: Rect[] = [{ x0: -54, z0: -44, x1: -22, z1: -16 }, { x0: -16, z0: -58, x1: 16, z1: -32 }];
const FOLD = { x: -27, z: -20 };
export const GARDEN: Rect = { x0: -20, z0: 22, x1: -12, z1: 28 };
export const COOK: Rect = rect(-6, 26, 2, 2);
const MARKET: P2 = [4, 57.5];
const PATHS = new Paths();
PATHS.add([[7.5, 35.4], [6, 30], [4, 24], [2, 16], [0, 14], [-4, 13]], 1.2);
PATHS.add([[2, 16], [8, 12], [12, 10]], 1.0);
PATHS.add([[0, 14], [-2, 0], [0, -14], [0, -30]], 1.1);
PATHS.add([[-2, 0], [-12, -2]], 0.9);
PATHS.add([[0, -14], [-20, -14], [-24, -16]], 0.9);
PATHS.add([[2, 0], [18, -2], [36, -4]], 0.9);
PATHS.add([[4, 24], [-12, 30], [-21, 34]], 0.9);

/** the plateau's gentle swell, before anything is levelled on it */
const plateau = (x: number, z: number) => TOP + (noise(x * 0.025, z * 0.025, 503) - 0.5) * 0.8 + (noise(x * 0.08, z * 0.08, 504) - 0.5) * 0.3;

function natural(x: number, z: number) {
  if (inR(x, z, FAIRWAY) && !inCove(x, z)) return -2.2;
  if (inCove(x, z) && z > QUAY.z1) return seabed(-(((x / COVE.rx) ** 2 + ((z - COVE.z) / COVE.rz) ** 2 < 0.6 ? 12 : 4)), -2.4, 6);
  const e = edge(x, z);
  if (e < 0) {
    let h = seabed(e, -2.8, 8);
    if (-e < 6 && noise(x * 0.4, z * 0.4, 505) > 0.6) h = Math.max(h, 0.9 - (-e) * 0.2); // fallen rocks at the cliff foot
    return h;
  }
  if (inR(x, z, QUAY)) return QUAY_Y;
  let h = Math.min(plateau(x, z), 0.8 + (TOP + 1) * smooth(0.5, 11, e) + (noise(x * 0.3, z * 0.3, 507) - 0.5) * 2.2 * smooth(0, 4, e) * smooth(12, 6, e));
  if (inR(x, z, GULLY)) h = Math.min(h, faceY(z) + (noise(x * 0.5, z * 0.5, 509) - 0.5) * 0.8 + 0.5); // the gully, cut into the cliff
  if (inCove(x, z)) h = Math.min(h, 0.4);
  return Math.max(h, inCove(x, z) ? -2.4 : 0.2);
}

const FLATS = new Flats(30);
const hpad = FLATS.add(rect(HOUSE.x, HOUSE.z, 3.755, 2.755), TOP, 0.8), bpad = FLATS.add(rect(BARN.x, BARN.z, 4.0, 6.5), TOP, 0.8);
const tpad = FLATS.add(rect(THRESH.x, THRESH.z, THRESH.r, THRESH.r), TOP, 0.6), mpad = FLATS.add(rect(MILL.x, MILL.z, 2.6, 2.6), plateau(MILL.x, MILL.z), 0.4);
const cpads = COTTAGES.map((c) => FLATS.add(c.yaw ? rect(c.x, c.z, 2.755, 3.255) : rect(c.x, c.z, 3.255, 2.755), TOP, 0.8));
const fpad = FLATS.add(rect(FOLD.x, FOLD.z, 2.755, 2.255), plateau(FOLD.x, FOLD.z), 0.6);
for (const r of [...WHEAT, VEG, GARDEN, COOK]) FLATS.add(r, plateau((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2), 1.6);

let lastX = NaN, lastZ = NaN, lastH = 0;
export function heightAt(x: number, z: number) {
  if (x === lastX && z === lastZ) return lastH;
  let h: number;
  const st = STAIR.at(x, z);
  if (st && st[0] <= STAIR.w) h = st[1];
  else {
    h = natural(x, z);
    if (st) h = Math.max(h, st[1] + 0.8); // the stair's walls (cut into the rock on the inside; the parapet on the outside)
    else if (h > TOP - 3 && edge(x, z) > 10 && !inR(x, z, GULLY, 1)) h = FLATS.clamp(x, z, h);
  }
  lastX = x; lastZ = z; lastH = q(h);
  return lastH;
}

const QC = [G.quayA, G.quayB, G.quayC];
function groundColor(x: number, z: number): RGB {
  const h = heightAt(x, z), e = edge(x, z);
  if (h < WATER_Y) return seaColor(x, h);
  const st = STAIR.at(x, z);
  if (st && st[0] <= STAIR.w) return st[0] > STAIR.w - 0.25 ? G.stepEdge : Math.floor(z * 2.5 + x * 0.3) % 2 ? G.stepA : G.stepB;
  if (inR(x, z, QUAY)) return z > QUAY.z1 - 0.35 ? G.kerb : QC[Math.floor(hash(Math.floor(x / 0.6), Math.floor(z / 0.4), 3) * 3)]!;
  if (h < TOP - 2.5) { // the cliffs: banded ochre rock, scrub on the ledges
    if (h < 1.2 && e < 1) return G.sandWet;
    const v = noise(x * 0.6, h * 1.3, 511);
    return noise(x * 0.3, z * 0.3 + h * 0.2, 513) > 0.72 ? G.grassB : v < 0.35 ? G.cliffB : v < 0.7 ? G.cliffA : G.cliffC;
  }
  const f = FLATS.on(x, z);
  if (f === tpad) { const r = Math.hypot(x - THRESH.x, z - THRESH.z); return r < THRESH.r - 0.3 ? (Math.floor(r / 0.6) % 2 ? G.paveA : G.paveB) : r < THRESH.r ? G.kerb : G.grassB; }
  if (f === hpad || f === bpad || f === fpad || f === mpad || (f && cpads.some((c) => c === f))) return (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
  if (inR(x, z, GARDEN) || inR(x, z, VEG)) return Math.floor(z / 0.5) % 2 ? G.soil : G.furrow;
  if (inR(x, z, COOK, 0.2)) return G.paveB;
  if (PATHS.dist(x, z) < 0) return noise(x * 0.5, z * 0.5, 23) < 0.55 ? G.dirt : G.dirtB;
  for (const w of WHEAT) if (inR(x, z, w)) return Math.floor(z / 0.3) % 2 ? G.soil : G.furrow;
  for (const s of STUBBLE) if (inR(x, z, s)) return s.x0 < 30 && s.z0 > -10 ? (Math.floor(x / 0.5) % 2 ? G.wheat : G.wheatB) : Math.floor(z / 0.5) % 2 ? G.stubble : G.stubbleB;
  for (const p of PASTURES) if (inR(x, z, p)) return noise(x * 0.3, z * 0.3, 515) < 0.5 ? G.pasture : G.pastureB;
  const n = noise(x * 0.25, z * 0.25, 517);
  return n < 0.3 ? G.grassB : n > 0.72 ? G.dry : n > 0.58 ? G.grassC : G.grassA;
}
function innerOf(x: number, z: number): readonly RGB[] {
  return inR(x, z, QUAY) || STAIR.at(x, z) ? INNER.stone : edge(x, z) < 14 || inR(x, z, GULLY, 2) ? INNER.cliff : INNER.soil;
}

/** a rowboat on the shingle at the west end of the cove */
const BEACH = (() => {
  for (let x = -14; x > -22; x -= 0.5) for (let z = 58; z < 72; z += 0.5) {
    const h = heightAt(x, z);
    if (h > 0.05 && h < 0.5 && heightAt(x, z + 2) < 0) return { x, z, yaw: -Math.PI / 2 };
  }
  return { x: -15, z: 62, yaw: -Math.PI / 2 };
})();

/** oak frames, limewash and thatch */
const FARM = { skin: "frame" as const, cover: "thatch" as const, casing: hex("#4a3424") };
/** the cove's boats: farm green under tan sails, and a plain oak one for the milk */
const MOORINGS: Mooring[] = [
  { x: -4.6, z: 63.0, yaw: 0, scale: 1.2, seed: 91, paint: hex("#4d7a3f"), rig: "dinghy", look: { hull: "#4d7a3f", trim: "#e3cf9a", bottom: "#5a4630", sail: "tan" } },
  { x: 11.4, z: 63.4, yaw: Math.PI, scale: 1, seed: 92, paint: hex("#8a6a45"), rig: "oars", look: { hull: "#a07c4e", trim: "#4d7a3f", bottom: "#5a4630" } },
];

function kinds() {
  const K = new KindList(), P = new Placer(heightAt);
  // the farmstead
  K.add("farmhouse", medHouse({ seed: 71, hx: 3.755, hz: 2.755, floors: 2, roof: "gable", plaster: hex("#efe6cf"), shutter: MED.shGreen, chimney: true, pots: true, ...FARM, pitch: 0.9 }), [{ x: HOUSE.x, y: hpad.y, z: HOUSE.z, yaw: 0 }]);
  K.add("barn", medWarehouse({ seed: 72, hx: 6.5, hz: 4.0, plaster: hex("#e6d6ae"), ...FARM, pitch: 0.8 }), [{ x: BARN.x, y: bpad.y, z: BARN.z, yaw: Math.PI / 2 }]);
  K.add("fold", medHouse({ seed: 73, hx: 2.755, hz: 2.255, floors: 1, roof: "gable", plaster: MED.stoneC, shutter: MED.shBrown, door: 0, cover: "thatch", pitch: 0.75, casing: hex("#4a3424") }), [{ x: FOLD.x, y: fpad.y, z: FOLD.z, yaw: 0 }]);
  K.add("cottage", medHouse({ seed: 74, hx: 3.255, hz: 2.755, floors: 1, roof: "gable", plaster: hex("#f1e7d0"), shutter: MED.shGreen, chimney: true, pots: true, ...FARM, pitch: 0.95, doorRgb: hex("#4d7a3f") }), COTTAGES.map((c, i) => ({ ...c, y: cpads[i]!.y })));
  for (const c of COTTAGES) { P.hold(c.x, c.z, 5); P.hold(c.x + Math.sin(c.yaw) * 5, c.z + Math.cos(c.yaw) * 5, 3); }
  K.add("windmill", medWindmill(), [{ x: MILL.x, y: mpad.y, z: MILL.z, yaw: 0.8 }]);
  K.add("well", well(74), [{ x: WELL.x, y: P.at(WELL.x, WELL.z).y, z: WELL.z, yaw: 0.2 }]);
  K.add("haystack", haystack(75), [P.at(BARN.x + 7, BARN.z - 5), P.at(BARN.x + 8, BARN.z + 1), P.at(BARN.x + 6.5, BARN.z + 6.5)]);
  for (const [x, z, r] of [[HOUSE.x, HOUSE.z, 6], [BARN.x, BARN.z, 8], [MILL.x, MILL.z, 4], [WELL.x, WELL.z, 2], [FOLD.x, FOLD.z, 4], [BARN.x + 7, BARN.z, 6]] as const) P.hold(x, z, r);
  K.add("bench", bench(), [P.at(HOUSE.x + 2.5, HOUSE.z + 3.8)]);
  // the quay below: a jetty out into the cove, cargo, a boat drawn up
  K.add("pier", pier(6), [{ x: 6, y: QUAY_Y - 0.05, z: QUAY.z1 - 0.2, yaw: 0 }]);
  dockside(K, { boathouse: BOATHOUSE, ferry: FERRY });
  K.add("crates", crates(76), [{ x: -11, y: QUAY_Y, z: 58.6, yaw: 1.2 }]);
  K.add("boat-a", boat(61, hex("#4d7a3f")), [{ x: -10, y: QUAY_Y + 0.36, z: 58.5, yaw: 0.2 }]);
  // the stair's parapets: on the outer (downhill, south) side of each flight, stepped with it
  const par: Placement[][] = [], rises: number[] = [];
  for (let i = 1; i < STAIR.pts.length - 1; i++) {
    const a = STAIR.pts[i - 1]!, b = STAIR.pts[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    let nx = -dz, nz = dx;
    if (nz < 0) { nx = -nx; nz = -nz; } // (the outer side: downhill, toward the sea in the south)
    const s0 = stairS(i - 1);
    for (let s = 1.4; s + 2 < L - 1.2; s += 2) {
      const rise = STAIR.yAt(s0 + s + 2) - STAIR.yAt(s0 + s), k = Math.round(rise * 5);
      while (rises.length <= k) { rises.push(rises.length / 5); par.push([]); }
      par[k]!.push({ x: a[0] + dx * (s + 1) + nx * 1.25, y: STAIR.yAt(s0 + s), z: a[1] + dz * (s + 1) + nz * 1.25, yaw: Math.atan2(-dz, dx) });
    }
  }
  par.forEach((l, k) => K.add(`parapet-${k}`, parapet(2, rises[k]!, 77 + k), l));
  // the fields: wheat standing in two, vegetable rows, walls round the pastures
  const wheat: Placement[][] = [[], [], [], []];
  for (const [n, F] of WHEAT.entries()) { const y = P.at((F.x0 + F.x1) / 2, (F.z0 + F.z1) / 2).y; for (let x = F.x0 + 1; x < F.x1; x += 2) for (let z = F.z0 + 1; z < F.z1; z += 2) wheat[(Math.floor(x) + Math.floor(z) + n) & 3]!.push({ x, y, z, yaw: hash(x, z, 9) < 0.5 ? 0 : Math.PI }); }
  wheat.forEach((l, i) => K.add("wheat", wheatPatch(3000 + i * 17, 3000 - i * 23), l));
  const veg: Placement[][] = [[], [], []], vy = P.at(-24, -1).y;
  for (let z = VEG.z0 + 1, j = 0; z < VEG.z1 - 0.5; z += 1.6, j++) for (let x = VEG.x0 + 1.2; x < VEG.x1 - 1; x += 2.2) veg[Math.floor(j / 3) % 3]!.push({ x, y: vy, z, yaw: 0 });
  K.add("cabbages", vegRow(81, "cabbage"), veg[0]!); K.add("lettuces", vegRow(82, "lettuce"), veg[1]!); K.add("pumpkins", vegRow(83, "pumpkin"), veg[2]!);
  const walls: Placement[][] = [[], []];
  for (const [n, p] of PASTURES.entries()) {
    const gate = (x: number, z: number) => Math.abs(x - (p.x0 + p.x1) / 2) < 1.6 && Math.abs(z - p.z1) < 0.1; // (a gap in the south wall)
    for (let x = p.x0 + 1.2; x < p.x1; x += 2.4) for (const z of [p.z0, p.z1]) if (!gate(x, z)) walls[n]!.push(P.at(x, z, 0, 1, -0.08));
    for (let z = p.z0 + 1.2; z < p.z1; z += 2.4) for (const x of [p.x0, p.x1]) walls[n]!.push(P.at(x, z, Math.PI / 2, 1, -0.08));
  }
  K.add("wall-a", lowWall(2.4, 95), walls[0]!); K.add("wall-b", lowWall(2.4, 96), walls[1]!);
  for (const p of PASTURES) P.hold((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2, 0); // (pastures stay open: see `ok`)
  // street lamps along the tracks round the farmstead (lit at dusk)
  K.add("street-lamp", streetLamp(), lampsAlong(PATHS.lines, P, 14, (x, z) => edge(x, z) > 2 && !FLATS.on(x, z) && ![...WHEAT, ...STUBBLE, VEG, ...PASTURES, GARDEN, COOK].some((r) => inR(x, z, r, 0.6)) && !inR(x, z, GULLY, 2), 6));
  // trees: cypresses up the track, olives and stone pines round the edges, a few bushes on the cliff tops
  const busy = (x: number, z: number) => [...WHEAT, ...STUBBLE, VEG, ...PASTURES, GARDEN, COOK].some((r) => inR(x, z, r, 1.5)) || PATHS.dist(x, z) < 1 || !!FLATS.on(x, z) || inR(x, z, GULLY, 3);
  const ok = (m: number) => (x: number, z: number) => edge(x, z) > m && heightAt(x, z) > TOP - 2 && !busy(x, z);
  const cyp: Placement[] = [], pin: Placement[][] = [[], []], olv: Placement[][] = [[], [], []], bsh: Placement[][] = [[], []];
  for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const x = 1.2 + s * 2.6 - k * 0.3, z = 32 - k * 3.4; if (ok(4)(x, z) && P.free(x, z, 1.2)) { cyp.push(P.at(x, z, k)); P.hold(x, z, 1.2); } }
  P.scatter(pin, 10, 2000, disc(0, 0, 64), 7, [0.9, 1.15], 521, ok(6));
  P.scatter(olv, 26, 3000, disc(-36, 18, 26), 3.4, [0.9, 1.2], 522, ok(5));
  P.scatter(bsh, 40, 3000, disc(0, 0, 70), 2.2, [0.8, 1.1], 523, ok(3));
  K.add("cypress-a", cypress(81), cyp);
  pin.forEach((l, i) => K.add(`pine-${i}`, stonePine(151 + i), l)); olv.forEach((l, i) => K.add(`olive-${i}`, olive(91 + i), l)); bsh.forEach((l, i) => K.add(`bush-${i}`, bush(171 + i), l));
  // wild flowers along the field margins and on the rim
  const mead: Placement[][] = [[], [], []];
  for (let x = -64; x < 64; x += 2) for (let z = -64; z < 34; z += 2) {
    if (noise(x * 0.1, z * 0.1, 531) < 0.62 || !ok(4)(x, z) || !P.free(x, z, 1.8) || hash(x, z, 532) < 0.4) continue;
    mead[Math.floor(hash(x, z, 533) * 3)]!.push(P.at(x, z, Math.floor(hash(x, z, 534) * 4) * (Math.PI / 2)));
    if (mead.flat().length > 160) break;
  }
  mead.forEach((l, i) => K.add("meadow", meadowPatch(6000 + i * 13, 6000 + i * 29, () => true), l));
  return K.list;
}

export const highfieldScene = isleScene({
  name: "highfield", label: "Highfield",
  half: HALF, ymin: -3.2, ymax: TOP + 14, waterY: WATER_Y,
  heightAt, groundColor, innerOf, kinds,
  sea: { floorY: -2.8, floor: G.deepest, wade: 1.15 },
  spawn: { x: 0, y: QUAY_Y + 0.2, z: 57.5, yaw: 0, pitch: 0.1 },
  orbit: { yaw: 0.3, pitch: 0.7, dist: 200, tx: 0, tz: 6 },
});

/** the barrels by the barn and the house, and the crates on the quay (carryable: game/storage.ts) */
function highfieldBoxes() {
  const at = (x: number, z: number, yaw = 0) => ({ x, y: heightAt(x, z), z, yaw });
  return [
    ...spotsAt("barrel", [at(BARN.x - 4.8, BARN.z + 2), at(BARN.x - 4.6, BARN.z + 2.8, 1), at(HOUSE.x - 3.2, HOUSE.z + 3.4)]),
    ...spotsAround({ x: -11, y: QUAY_Y, z: 58.6, yaw: 1.2 }, CRATE_STACK),
  ];
}

export const HIGHFIELD_LAYOUT: Layout = {
  garden: GARDEN, cook: COOK, beach: BEACH, wheat: WHEAT, boxes: highfieldBoxes, moorings: MOORINGS,
  // (across the end of the short pier: alongside the quay her bow lay against that pier; bow west, where the cove is open)
  boathouse: BOATHOUSE, ferry: FERRY,
  berth: { x: 6, z: QUAY.z1 + 8.6, yaw: Math.PI, edge: [6, QUAY.z1 + 5.8] },
  regulars: aroundStall({ x: MARKET[0], z: MARKET[1] }, [[-2.7, 1.2], [2.4, 1.9], [-0.6, 2.2]]),
  market: { x: MARKET[0], z: MARKET[1], yaw: 0, name: "Highfield quay", prices: { Wool: 0.7, Wheat: 0.7, Flour: 0.8, Bread: 0.9, Tomato: 0.8, Onion: 0.8, Fish: 1.4, "Fish stew": 1.3, preserved: 1.7, "Olive oil": 1.4 } },
};
/** where things are, for the islanders (folk.ts) */
export const HIGHFIELD_SPOTS = {
  top: TOP, quayY: QUAY_Y, stair: STAIR, house: HOUSE, barn: BARN, thresh: THRESH, well: WELL, mill: MILL, fold: FOLD, veg: VEG, wheat: WHEAT, pastures: PASTURES, market: MARKET, paths: PATHS,
};
void out; void inRect;
