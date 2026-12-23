/**
 * The home isle, where the game starts: a small rocky island (about 70 x 55 m) with your fisher's hut (it grows
 * into a cottage and a farmhouse as you buy them: game/property.ts), a kitchen garden and an outdoor kitchen, a cove of sand in the south where the rowboat is drawn up,
 * and a rocky point in the east with a short wooden jetty out over deep water, the place to fish from land.
 * Olives, a stone pine and a pair of cypresses by the house; dry grass and wild flowers over the rest.
 *
 * Only the house's foundation stays put: the plots, the stores, the dock, the rowboat's landing and every tree and rock can be
 * moved (game/grounds.ts); the places here are where they stand until you move them.
 *
 * North is -z. The world is 96 m square (half 48); the sea runs on past it.
 */
import { stonePine, cypress, olive, bush } from "../plants";
import { pier, bench, outcrop } from "../harbour";
import { spotsAt } from "../../game/storage";
import { meadowPatch } from "../../farm/farm-scene";
import type { Placement } from "../../voxelcore";
import type { Layout } from "../../game/layout";
import { estateLevel, type EstatePlan } from "../../game/estate";
import { Land, type Patch } from "../../game/land";
import { Grounds, fromLocal, toLocal, within, wildName, type Place, type Piece } from "../../game/grounds";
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
/** the house's foundation, paved: the only ground that never changes, as big as the house will ever be */
const FOUND: Rect = { x0: -19, z0: -15, x1: 4, z1: -1.4 };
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
const BOATHOUSE0: NonNullable<Layout["boathouse"]> = { x: 38.6, y: 0.55, z: JETTY.z + 3.06, yaw: Math.PI, piles: true, slip: { x: 39.4, z: JETTY.z - 2.0, yaw: 0 } };
const FERRY0: NonNullable<Layout["ferry"]> = {
  stand: { x: 32.3, y: 0.8, z: 5.1, yaw: Math.PI }, boat: { x: 47.2, z: JETTY.z + 2.65, yaw: 0 }, land: [47.2, 0.55, JETTY.z + 0.4],
  out: [[47.6, 8.6], [51, 14.5], [60, 21], [74, 26], [90, 30]],
};
/** ... and where they are now that the dock may have been moved (`moveDock`) */
const BOATHOUSE = structuredClone(BOATHOUSE0) as NonNullable<Layout["boathouse"]>, FERRY = structuredClone(FERRY0) as NonNullable<Layout["ferry"]>;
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
  for (const p of PLOTS) { // (turned soil in every plot, wherever it is)
    const at = GROUNDS.of(p.id); if (!at || Math.abs(at[0] - x) > 5 || Math.abs(at[1] - z) > 5) continue;
    const [lx, lz] = toLocal(at, x, z); if (within(lx, lz, p.g, -PLOT_ROOM)) return Math.floor(lz / 0.5) % 2 ? G.soil : G.furrow;
  }
  if (inR(x, z, FOUND)) return !inR(x, z, FOUND, -0.4) ? G.kerb : (Math.floor(x / 0.5) + Math.floor(z / 0.5)) % 2 ? G.paveA : G.paveB;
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

// ── what can be moved (game/grounds.ts) ──
const at0 = (r: Rect): Place => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, 0];
/** a plot's fence stands this far out from its beds */
const PLOT_ROOM = 0.8;
const box = (hx: number, hz: number): Rect => ({ x0: -hx, z0: -hz, x1: hx, z1: hz });
const PLOTS: Piece[] = [[GARDEN, "Garden plot", "🥕"], [PLOT2, "Second plot", "🌱"], [PLOT3, "Third plot", "🍅"], [PLOT4, "Wheat plot", "🌾"], [PLOT5, "Fifth plot", "🧅"]].map(([r, name, icon], i) => {
  const q = r as Rect;
  return { id: `plot${i}`, name: name as string, icon: icon as string, kind: "plot" as const, plot: i, start: i === 0, at: at0(q), g: box((q.x1 - q.x0) / 2 + PLOT_ROOM, (q.z1 - q.z0) / 2 + PLOT_ROOM) };
});
/** the dock's own frame: its place is the jetty's root, and it runs out along +x */
const dockLocal = (r: Rect): Rect => ({ x0: r.x0 - JETTY.x, z0: r.z0 - JETTY.z, x1: r.x1 - JETTY.x, z1: r.z1 - JETTY.z });
const ROOT_L = dockLocal(ROOT), WATER_L = dockLocal(DOCK);
/** (the cog at the quay lies with her stern a little inshore of the rest) */
const STERN_L: Rect = { x0: -2.4, z0: -13.5, x1: WATER_L.x0, z1: -8.3 };
const PIECES: Piece[] = [
  ...PLOTS,
  { id: "shed", name: "Store shed", icon: "🛖", kind: "store", at: [SHED.x, SHED.z, SHED.yaw], g: { x0: -2.5, z0: -2, x1: 3, z1: 3 } },
  { id: "granary", name: "Granary", icon: "🌾", kind: "store", at: [GRANARY.x, GRANARY.z, GRANARY.yaw], g: { x0: -4.2, z0: -3, x1: 4.2, z1: 4.2 } },
  { id: "cannery", name: "Cannery", icon: "🥫", kind: "store", at: [CANNERY.x, CANNERY.z, CANNERY.yaw], g: { x0: -4.4, z0: -3.9, x1: 4.4, z1: 4.4 } },
  { id: "compost", name: "Compost heap", icon: "🪱", kind: "yard", start: true, at: [3.4, -15.6, 0], g: { x0: -0.9, z0: -0.6, x1: 0.9, z1: 1 } },
  { id: "rack", name: "Drying rack", icon: "🎏", kind: "yard", at: [HOUSE.x - 11.2, HOUSE.z + 6.3, 0], g: box(1.1, 0.65) },
  { id: "smoke", name: "Smokehouse", icon: "💨", kind: "yard", at: [HOUSE.x - 14.4, HOUSE.z + 6.5, 0], g: { x0: -0.95, z0: -0.9, x1: 1.35, z1: 1.2 } },
  { id: "barn", name: "Barn", icon: "🐐", kind: "yard", at: [HOUSE.x + 0.5, HOUSE.z + 11.5, 0], g: { x0: -2.8, z0: -2.3, x1: 2.8, z1: 3.2 } },
  { id: "dock", name: "Dock", icon: "⚓", kind: "dock", start: true, needed: true, at: [JETTY.x, JETTY.z, 0], g: { x0: ROOT_L.x0, z0: WATER_L.z0, x1: WATER_L.x1, z1: WATER_L.z1 }, parts: [ROOT_L, WATER_L, STERN_L] },
  { id: "beach", name: "Rowboat's landing", icon: "🚣", kind: "landing", start: true, needed: true, at: [BEACH.x, BEACH.z, BEACH.yaw], g: { x0: -3.6, z0: -1.8, x1: 11, z1: 1.8 } },
];
const isDock = /^(home-jetty|boathouse|ferry-stand)/;
export const GROUNDS: Grounds = new Grounds({
  isle: "home", pieces: PIECES, foundation: FOUND,
  wild: [
    { like: /^olive/, name: "Olive tree", icon: "🫒", r: 0.5, tall: 3.4, crown: 1.5, tree: true },
    { like: /^pine/, name: "Stone pine", icon: "🌲", r: 0.6, tall: 8, crown: 2.6, tree: true },
    { like: /^cypress/, name: "Cypress", icon: "🌲", r: 0.5, tall: 6, crown: 0.7, tree: true },
    { like: /^bush/, name: "Bush", icon: "🌿", r: 0.5, tall: 0.9, crown: 0.7 },
    { like: /^outcrop/, name: "Rocks", icon: "🪨", r: 1.3, tall: 1.2, crown: 1.3 },
    { like: /^street-lamp/, name: "Street lamp", icon: "🏮", r: 0.3, tall: 3, crown: 0.35 },
    { like: /^bench/, name: "Bench", icon: "🪑", r: 0.8, tall: 0.6, crown: 0.7 },
    { like: /^net-rack/, name: "Net rack", icon: "🥅", r: 1.1, tall: 1.5, crown: 1.1 },
  ],
  owned: (deeds) => {
    const level = estateLevel(deeds);
    return [...ESTATE.plots.flatMap((p, i) => (p.level <= level && (!p.deed || deeds.has(p.deed)) ? [`plot${i}`] : [])), ...ESTATE.stores.filter((s) => s.level <= level).map((s) => s.kind), ...["rack", "smoke", "barn"].filter((id) => deeds.has(id))];
  },
  moved: (id, at) => {
    if (id === "beach" && at) Object.assign(HOME_LAYOUT.beach, { x: at[0], z: at[1], yaw: at[2] });
    if (id === "dock") moveDock();
  },
  snap: (p, at, face) => (p.kind === "dock" || p.kind === "landing" ? snapShore(p, at, face) : at),
  shore: (p, at, free) => (p.kind === "dock" ? dockGround(at, free) : p.kind === "landing" ? landing(at, free) : null),
});

/** the dock's parts where the dock is now: the same objects, so everything that looks at them follows */
function moveDock() {
  const c = (x: number, z: number) => GROUNDS.carry("dock", x, z)!, put = (o: { x: number; z: number; yaw: number }, b: { x: number; z: number; yaw: number }) => { const [x, z, t] = c(b.x, b.z); o.x = x; o.z = z; o.yaw = b.yaw + t; };
  put(BOATHOUSE, BOATHOUSE0); put(BOATHOUSE.slip, BOATHOUSE0.slip);
  put(FERRY.stand, FERRY0.stand); put(FERRY.boat, FERRY0.boat);
  const l = c(FERRY0.land[0], FERRY0.land[2]); FERRY.land = [l[0], FERRY0.land[1], l[1]];
  FERRY.out = FERRY0.out.map(([x, z]) => { const q = c(x, z); return [q[0], q[1]] as const; });
  const e = c(PIER_END, JETTY.z), b = HOME_LAYOUT.berth!; put(b, { x: PIER_END + 2.8, z: JETTY.z, yaw: Math.PI / 2 }); b.edge = [e[0], e[1]];
  const j = c(JETTY.x + JETTY.len - 0.6, JETTY.z); HOME_LAYOUT.jetty = [j[0], j[1]];
}
const QT = Math.PI / 2;
/** metres from (x, z) along a heading to the waterline (negative: it is behind, (x, z) being in the sea), or null */
function toWater(x: number, z: number, yaw: number) {
  const wet = (d: number) => { const [a, b] = fromLocal([x, z, yaw], d, 0); return LAND.heightAt(a, b) < 0; }, w0 = wet(0);
  for (let d = 0.25; d < 22; d += 0.25) if (wet(w0 ? -d : d) !== w0) return w0 ? -d : d;
  return null;
}
/** how far the waterline is ahead of the jetty's root, and of the rowboat's middle, where the island had them */
const AHEAD = { dock: 2.2, landing: 2.6 };
/** the dock and the landing lie square to the shore: moved along their heading to the waterline (`face`: whichever way the sea is nearest) */
function snapShore(p: Piece, [x, z, yaw]: Place, face: boolean): Place {
  const ahead = AHEAD[p.kind as keyof typeof AHEAD];
  let best: { yaw: number; d: number } | null = null;
  for (const y of face ? [0, QT, 2 * QT, 3 * QT] : [yaw]) { const d = toWater(x, z, y); if (d !== null && (!best || (d < 0 ? 1 : d) < (best.d < 0 ? 1 : best.d) || (d < 0 && best.d < 0 && d > best.d))) best = { yaw: y, d }; }
  if (!best) return [x, z, yaw];
  const [a, b] = fromLocal([x, z, best.yaw], best.d - ahead, 0);
  return [Math.round(a * 10) / 10, Math.round(b * 10) / 10, best.yaw];
}
/** the ground a dock needs: a level root on the shore, and water deep enough for the boats that lie at it */
function dockGround(at: Place, free: (x: number, z: number) => boolean): Patch | string {
  const out: Patch = [], half = HALF, seen = PIECES.find((p) => p.id === "dock")!.g;
  let dry = 0, root = 0;
  for (let k = -half; k < half; k++) for (let i = -half; i < half; i++) {
    const x = i + 0.5, z = k + 0.5, [lx, lz] = toLocal(at, x, z);
    if (lx < seen.x0 - 2.5 || lx > seen.x1 || lz < seen.z0 || lz > seen.z1) continue;
    const c = LAND.at(x, z), m = LAND.mid(c), pond = LAND.water(c) !== undefined && LAND.water(c)! > 0;
    const stern = within(lx, lz, STERN_L);
    if (!stern && lx < 0.3 && lz > ROOT_L.z0 - 0.5 && lz < ROOT_L.z1 + 0.5) {
      if (lx < ROOT_L.x0) { // (eased into the land behind)
        if (pond || !free(x, z)) continue;
        const u = Math.min(1, (ROOT_L.x0 - lx) / 2.5), t = Math.round((0.8 * (1 - u) + m * u) * 10); if (Math.abs(t - m * 10) > 1.5 && m > 0) out.push([c, LAND.cells.get(c)?.g ?? 0, -99, t]);
        continue;
      }
      root++; if (m > 0.1) dry++;
      if (m > 3.2) return "Too steep here for the dock: lower the shore first (⛰️ Land)";
      if (m < 0.1 && !(lx < 0 && lz > -1.8 && lz < 5)) continue; // (only the jetty's root and the ferry stand need ground under them)
      if (m < -1.2) return "The dock starts from the shore: move it nearer the land";
      if (Math.abs(m - 0.8) > 0.25) out.push([c, LAND.cells.get(c)?.g ?? 0, -99, 8]);
    } else if (lx > WATER_L.x0 - 0.05 || stern) {
      const want = lx >= WATER_L.x0 + 1.6 ? -1.4 : lz < STERN_L.z1 ? -1.1 : -0.7;
      const top = Math.max(...[[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]].map(([a, b]) => LAND.heightAt(i + a!, k + b!))); // (a rock may stick up beside the middle)
      if (m > 1.8) return "There's land in the way of the boats here";
      if (top > want) out.push([c, 0, -99, Math.round(want * 10)]);
    }
  }
  if (root < 40 || dry < root * 0.45) return "The dock starts from the shore: tap the land's edge";
  // the ferry's way out to sea, and the berth, in open water
  const p: Place = [JETTY.x, JETTY.z, 0], sea = (x: number, z: number, d: number) => { const [a, b] = fromLocal(at, ...toLocal(p, x, z)), [lx, lz] = toLocal(at, a, b); return within(lx, lz, WATER_L) || LAND.heightAt(a, b) < d; };
  for (let i = 0; i + 1 < FERRY0.out.length; i++) for (let u = 0; u < 1; u += 0.1) {
    const [a, b] = FERRY0.out[i]!, [c, d] = FERRY0.out[i + 1]!, x = a + (c - a) * u, z = b + (d - b) * u;
    for (const w of [-2, 0, 2]) if (!sea(x, z + w, -0.9)) return "The ferry couldn't sail out from here";
  }
  for (let z = -13; z <= 13; z += 2) if (!sea(PIER_END + 3, JETTY.z + z, -1.2)) return "Your ship couldn't lie here: there's land too near";
  return out;
}
/** the rowboat's beach along her keel: how high the sand is, `lx` m ahead of her middle (as in the cove) */
const SLIP: P2[] = [[-3, 1.1], [-2, 0.75], [-1, 0.45], [0, 0.28], [1.5, 0.1], [2.6, -0.05], [4, -0.25], [6, -0.55], [8, -0.9], [11, -1.4]];
const slip = (lx: number) => { const i = Math.max(1, SLIP.findIndex((p) => p[0] >= lx)), [a, h] = SLIP[i - 1]!, [b, k] = SLIP[i]!; return h + (k - h) * Math.max(0, Math.min(1, (lx - a) / (b - a))); };
/** the ground the rowboat needs: sand running gently down to the sea, and open water ahead to push out into */
function landing(at: Place, free: (x: number, z: number) => boolean): Patch | string {
  const out: Patch = [], g = PIECES.find((p) => p.id === "beach")!.g, SAND = 2;
  for (let k = -HALF; k < HALF; k++) for (let i = -HALF; i < HALF; i++) {
    const x = i + 0.5, z = k + 0.5, [lx, lz] = toLocal(at, x, z);
    if (lx < g.x0 - 2 || lx > g.x1 || Math.abs(lz) > g.z1 + 0.5) continue;
    const c = LAND.at(x, z), m = LAND.mid(c), w = LAND.water(c);
    if (lx < g.x0 && (!free(x, z) || m < 0.1 || (w ?? 0) > 0)) continue;
    if (lx < 1 && m > 3.6) return "Too steep here for the rowboat: lower the shore first (⛰️ Land)";
    if (lx < 1 && m < -1) return "The rowboat is drawn up on the shore: tap the land's edge";
    if (lx > 5 && m > 1.4) return "There isn't enough open water in front of it to push off";
    const u = lx < g.x0 ? Math.min(1, (g.x0 - lx) / 2) : 0; // (eased into the land behind)
    const to = (cx: number, cz: number) => Math.round((slip(toLocal(at, cx, cz)[0]) * (1 - u) + m * u) * 10), t = slip(lx) * (1 - u) + m * u;
    const top = Math.max(m, ...[[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]].map(([a, b]) => LAND.heightAt(i + a!, k + b!)));
    if (lx > 3 ? top > t + 0.08 : Math.abs(m - t) > 0.2) out.push([c, lx < 3 && u < 0.6 ? SAND : 0, -99, to(i, k), to(i + 1, k), to(i + 1, k + 1), to(i, k + 1)]);
  }
  return out;
}

// ── the island as you shape it (game/land.ts, 🔨 ▸ Land) ──
/** why the ground can't be shaped at a point (or painted): only the house's foundation stays as it is */
function locked(x: number, z: number, _paint: boolean): string | null {
  if (Math.abs(x) > HALF - 1 || Math.abs(z) > HALF - 1) return "That's too far out to sea";
  return within(x, z, FOUND) ? "This is your home's foundation: it stays, so the house can grow" : null;
}
const PAINT: readonly (readonly [RGB, RGB])[] = [[G.grassA, G.grassA], [G.grassA, G.grassC], [G.sand, G.shelf], [G.dirt, G.dirtB], [G.paveA, G.paveB], [G.lush, G.grassA]];
export const LAND = new Land({
  isle: "home", half: HALF, waterY: WATER_Y, height: made, color: madeColor, inner: madeInner, locked,
  paint: (g, x, z) => PAINT[g]![g === 4 ? (Math.floor(x / 0.5) + Math.floor(z / 0.5)) & 1 : noise(x * 0.5, z * 0.5, 23) < 0.5 ? 0 : 1]!,
  sand: G.sand, wet: G.sandWet, bed: G.mid, cliff: (x, z) => (edge(x, z) >= 5 ? INNER.cliff : madeInner(x, z)),
});
export const heightAt = LAND.heightAt;
/** everything goes up and down with the ground, or stands where it has been moved to; the wild flowers give way where the
 * ground is shaped, painted or built on */
function standAt(kind: string, at: Placement): Placement | null {
  if (kind === "meadow") return LAND.touched(at.x - 1, at.z - 1, at.x + 1, at.z + 1, true) || GROUNDS.under(at.x, at.z, 1) ? null : at;
  const set = isDock.test(kind) ? "dock" : /^(garden-bed|rain-butt)/.test(kind) ? "plot0" : null;
  if (set) {
    const o = GROUNDS.of(set), q = GROUNDS.carry(set, at.x, at.z); if (!q || !o) return null;
    return { ...at, x: q[0], z: q[1], yaw: at.yaw + q[2], y: set === "dock" ? at.y : heightAt(o[0], o[1]) };
  }
  if (!GROUNDS.look(kind)) return at;
  const w = GROUNDS.wild(wildName(kind, at));
  if (w === null || w === 0) return null;
  const [x, z, yaw] = w ?? [at.x, at.z, at.yaw], y = at.y + heightAt(x, z) - made(at.x, at.z);
  return w || y !== at.y ? { ...at, x, y, z, yaw } : at;
}

function kinds() {
  const K = new KindList(), P = new Placer(made);
  const hy = housePad.y;
  P.hold(HOUSE.x - 2, HOUSE.z, 9); // (the house itself is the game's: it grows)
  K.add("home-jetty", pier(JETTY.len), [{ x: JETTY.x, y: 0.55, z: JETTY.z, yaw: Math.PI / 2 }]);
  dockside(K, { boathouse: BOATHOUSE0, ferry: FERRY0 }); // (where the island has them: `standAt` moves them)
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
  // an olive grew in front of the smokehouse door: it stands at the nearest good spot instead (moved after the scatter, so the others keep their places)
  const smoke = { x: HOUSE.x - 14.4, z: HOUSE.z + 6.5 }, apart = (x: number, z: number, t: { x: number; z: number }, d: number) => Math.hypot(t.x - x, t.z - z) > d;
  for (const l of olv) l.forEach((t, i) => {
    if (apart(t.x, t.z, smoke, 3.2)) return;
    for (let r = 3; r < 10; r += 0.5) for (let a = 0; a < 6.28; a += 0.4) {
      const x = t.x + Math.cos(a) * r, z = t.z + Math.sin(a) * r;
      if (!ok(3)(x, z) || !apart(x, z, smoke, 5) || !apart(x, z, { x: HOUSE.x - 11.2, z: HOUSE.z + 6.3 }, 4) || olv.some((o) => o.some((u) => u !== t && !apart(x, z, u, 3.4))) || cyp.some((u) => !apart(x, z, u, 2.5))) continue;
      l[i] = { ...t, ...P.at(x, z, t.yaw) }; P.hold(x, z, 1.7); return;
    }
  });
  P.scatter(bsh, 9, 400, disc(0, -4, 30), 2.2, [0.8, 1.1], 48, ok(2));
  rocks.push(P.at(18, -14, 0.5, 0.8));
  K.add("cypress-a", cypress(81), cyp); K.add("pine-0", stonePine(151), pin);
  olv.forEach((l, i) => K.add(`olive-${i}`, olive(91 + i), l)); bsh.forEach((l, i) => K.add(`bush-${i}`, bush(171 + i), l));
  K.add("outcrop", outcrop(97), rocks);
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
  begin: () => { GROUNDS.load(); LAND.load(); }, standAt, still: LAND.still,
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
  grounds: GROUNDS,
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
  garden: GARDEN, cook: COOK, beach: { ...BEACH }, land: LAND, grounds: GROUNDS, plot2: PLOT2, boxes: homeBoxes, estate: ESTATE,
  // the preserving bench inside the kitchen's west end
  jars: { x: KX - 5.75, z: HOUSE.z + 1.4, yaw: Math.PI / 2 },
  home: { x: HOUSE.x, z: HOUSE.z, yaw: 0 }, boathouse: BOATHOUSE, ferry: FERRY,
  // your ship's berth: off the end of the pier, 20 m out from the shore in open water, bow north, her gangplank at the pier's end
  berth: { x: PIER_END + 2.8, z: JETTY.z, yaw: Math.PI / 2, edge: [PIER_END, JETTY.z] },
  jetty: [JETTY.x + JETTY.len - 0.6, JETTY.z],
};
