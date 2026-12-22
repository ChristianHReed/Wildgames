/**
 * Your home island grows with your house. Each step up the upgrade path (game/progress.ts) is a level of the estate:
 *
 *  1. Fisher's hut: an outdoor kitchen under a lean-to on the hut's side, one fenced garden, a short jetty.
 *  2. Cottage: the lean-to becomes a walled kitchen with a tiled roof, a counter, shelves and copper pans; a third
 *     garden plot, a timber store shed by the path (shelves for your goods, which the kitchen cooks from) and a skiff moored at the pier.
 *  3. Farmhouse: the kitchen grows a scullery with a second bread oven and a big copper (two more cooking spots), a
 *     brick chimney; a wheat plot, a stone granary and a sailing dinghy moored at the pier.
 *  4. Island estate: a canning hall behind the kitchen (a steam boiler, a smokestack, a canning line that is a second
 *     preserving bench), a fifth plot, a cannery on the shore, a stone quay with a crane and a trading cog alongside.
 *
 * The dock grows on its own (deeds "dock2" and "dock3", game/fleet.ts DOCKS): how big a boat you can keep at home.
 *
 * Everything here is drawn by the game into the house's mesh (game/property.ts `build`) and its walls are boxes the
 * walker bumps into or stands on (game/deck.ts), so it all appears the moment you buy the step. The plots are real
 * garden plots (game/garden.ts), the extra kitchen spots real stations (game/kitchen.ts), the moored boats real boats
 * that rock on the swell (islanders' boats: you can walk their decks but not take the helm).
 *
 * The kitchen wing is part of the house, on its foundation. The rest are pieces: you put them where you like in build mode, and
 * move them (game/grounds.ts). A step you buy adds its pieces to build mode's strip; nothing of them is there until placed.
 *
 * The plan of where it all goes is the island's (island/chain/home.ts `ESTATE`). The kitchen is built in the house's
 * frame on its -x side and assumes the house faces +z (yaw 0), as it does on the home isle.
 */
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import type { DoorSpec, Seat } from "../farm/fittings";
import type { Hanging } from "../farm/world";
import { put, puffs, breadOven, stewPot, K } from "./models";
import { MED } from "../island/med-kit";
import { placeBoxes, type WorldBox } from "./property";
import type { Rect } from "./layout";
import type { Crop } from "./kit";
import type { Station } from "./items";
import type { BoatSpec } from "./boat";
import { dockLevel } from "./fleet";
import type { Grounds } from "./grounds";

type RGB = readonly [number, number, number];
type B = [number, number, number, number, number, number];
export type Spot = { x: number; z: number; yaw: number };

export type EstatePlan = {
  /** where each piece stands: the plots ("plot0".."plot4"), the stores (by kind) and the dock can be moved, or not be placed yet.
   * The places below are where the island has them (game/grounds.ts `Piece.at`) */
  grounds: Grounds;
  /** the house's -x wall at the cottage's size (x), and the house's middle (z): the kitchen wing is built onto it */
  kitchen: { x: number; z: number };
  /** the garden plots: the first (level 1), the second (the "beds" deed) and those each level adds */
  plots: { r: Rect; level: number; deed?: string; crops?: Crop[] }[];
  stores: { kind: "shed" | "granary" | "cannery"; at: Spot; level: number }[];
  /** the jetty (a scene kind) runs along +x from x0 to x1 at z, its deck at y; the quay of level 4 */
  dock: { x0: number; x1: number; z: number; y: number; head: { w: number; z0: number; z1: number }; quay: Rect & { y: number } };
  boats: { cls: "skiff" | "smack" | "cog"; at: Spot; level: number; paint: string }[];
  /** the cooking spots each level adds (drawn here; worked like any station) */
  stations: { at: Station; x: number; z: number; yaw: number; level: number }[];
};

/** the estate's level from the deeds you own (1 hut .. 4 island estate) */
export function estateLevel(owned: ReadonlySet<string>) {
  const tier = owned.has("farmhouse") ? 3 : owned.has("cottage") ? 2 : 1;
  return tier + (tier === 3 && owned.has("estate") ? 1 : 0);
}
export const LEVEL_NAME = ["", "Fisher's hut", "Cottage", "Farmhouse", "Island estate"];

const C = {
  post: hex("#7a5636"), thatch: hex("#b49a68"), thatchB: hex("#a08655"), reedTie: hex("#7d6a45"),
  brick: hex("#a9583c"), brickB: hex("#954a32"), copper: hex("#c07a45"), copperB: hex("#a5623a"),
  tin: hex("#c9cfd2"), tinB: hex("#aab3b8"), label: hex("#d24b3a"), labelB: hex("#3d7fb0"),
  sack: hex("#e3d6b5"), sackB: hex("#cdbd96"), fence: hex("#efe7d6"), fenceB: hex("#d8cdb8"),
  shingle: hex("#7d6550"), shingleB: hex("#6c5643"), board: hex("#a27a4f"), boardB: hex("#8f6a43"),
  rope: hex("#c9b48a"), garlic: hex("#efe6d2"), ham: hex("#a8553f"), plate: hex("#f4f1ea"), glass: hex("#a9c7c0"), lid: hex("#c9a24a"),
  lamp: hex("#f6d27a"),
};

/** a slab between two edges at heights (a sloping roof), along x from xa (height ya) to xb (height yb), z0..z1 */
function slopeX(t: Tris, xa: number, ya: number, xb: number, yb: number, z0: number, z1: number, th: number, col: RGB) {
  const dx = xb - xa, dy = yb - ya, L = Math.hypot(dx, dy), a: [number, number, number] = [dx / L, dy / L, 0];
  const n: [number, number, number] = [-a[1], a[0], 0], up = n[1] < 0 ? -1 : 1;
  t.obox([(xa + xb) / 2 + (n[0] * up * th) / 2, (ya + yb) / 2 + (n[1] * up * th) / 2, (z0 + z1) / 2], a, [0, 0, 1], [n[0] * up, n[1] * up, 0], [L / 2, (z1 - z0) / 2, th / 2], col);
}
/** the same along z */
function slopeZ(t: Tris, za: number, ya: number, zb: number, yb: number, x0: number, x1: number, th: number, col: RGB) {
  const dz = zb - za, dy = yb - ya, L = Math.hypot(dz, dy), a: [number, number, number] = [0, dy / L, dz / L];
  const n: [number, number, number] = [0, a[2], -a[1]], up = n[1] < 0 ? -1 : 1;
  t.obox([(x0 + x1) / 2, (ya + yb) / 2 + (n[1] * up * th) / 2, (za + zb) / 2 + (n[2] * up * th) / 2], [1, 0, 0], a, [0, n[1] * up, n[2] * up], [(x1 - x0) / 2, L / 2, th / 2], col);
}
/** a tiled roof sloping along x: the slab, then a channel of tiles every 0.25 m across it */
function tiledX(t: Tris, xa: number, ya: number, xb: number, yb: number, z0: number, z1: number) {
  slopeX(t, xa, ya, xb, yb, z0, z1, 0.1, MED.tileB);
  for (let z = z0 + 0.06, k = 0; z < z1 - 0.1; z += 0.25, k++) slopeX(t, xa, ya + 0.1, xb, yb + 0.1, z, z + 0.13, 0.06, k % 3 === 0 ? MED.tileC : k % 3 === 1 ? MED.tileA : MED.tileD);
}
/** a gable roof with its ridge along x, tiled, over x0..x1, z0..z1, eaves at y, ridge `rise` higher */
function gableX(t: Tris, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, tile = true) {
  const zm = (z0 + z1) / 2;
  for (const [za, zb] of [[z0, zm], [z1, zm]] as const) {
    slopeZ(t, za, y, zb, y + rise, x0, x1, 0.1, tile ? MED.tileB : C.shingleB);
    for (let x = x0 + 0.06, k = 0; x < x1 - 0.1; x += 0.25, k++) slopeZ(t, za, y + 0.1, zb, y + rise + 0.1, x, x + 0.13, 0.06, tile ? (k % 3 === 0 ? MED.tileC : k % 3 === 1 ? MED.tileA : MED.tileD) : k % 2 ? C.shingle : C.shingleB);
  }
  t.box(x0, y + rise + 0.05, zm - 0.12, x1, y + rise + 0.22, zm + 0.12, tile ? MED.channel : C.shingleB);
}
/** a jar on a shelf, a tin, a plate */
const jarAt = (t: Tris, x: number, y: number, z: number, fill: RGB) => { t.cylinder("y", x, y + 0.09, z, 0.06, 0.18, 6, C.glass); t.cylinder("y", x, y + 0.07, z, 0.05, 0.12, 6, fill); t.cylinder("y", x, y + 0.19, z, 0.062, 0.03, 6, C.lid); };
const tinAt = (t: Tris, x: number, y: number, z: number, k: number) => t.cylinder("y", x, y + 0.05, z, 0.045, 0.1, 5, k % 2 ? C.label : C.labelB, C.tin);
const sackAt = (t: Tris, x: number, y: number, z: number, s = 1) => { t.ellipsoid(x, y + 0.24 * s, z, 0.22 * s, 0.26 * s, 0.18 * s, x * 3, 8, (lat) => (lat < 0.15 ? C.rope : lat > 0.6 ? C.sackB : C.sack)); };

/** the kitchen wing, in the frame of the house's -x wall (x0 = that wall, -x away from the house, +z the front) */
export function kitchenWing(level: number) {
  const t = new Tris(), walls: B[] = [], roofs: Rect[] = [], smoke: [number, number, number][] = [], doors: DoorSpec[] = [];
  const r = (i: number) => { const v = Math.sin(i * 91.7 + level * 13.1) * 43758.5; return v - Math.floor(v); };
  if (level === 1) {
    // a lean-to off the hut's wall (the hut is a metre narrower than the cottage): four posts, a reed roof
    const xw = 1.0, x0 = -6.6;
    for (const [x, z] of [[x0 + 0.15, -2.4], [x0 + 0.15, 2.45], [-3.0, 2.45]] as const) { t.box(x - 0.07, 0, z - 0.07, x + 0.07, 2.4 + (x - x0) * 0.08, z + 0.07, C.post); walls.push([x - 0.07, 0, z - 0.07, x + 0.07, 2.4, z + 0.07]); }
    t.box(x0, 2.32, 2.38, xw, 2.44, 2.52, C.post);
    t.box(x0 + 0.08, 2.32, -2.5, x0 + 0.22, 2.44, 2.5, C.post);
    for (let z = -2.7, k = 0; z < 2.6; z += 0.45, k++) slopeX(t, xw, 2.86, x0 - 0.3, 2.36, z, z + 0.45, 0.12, k % 2 ? C.thatch : C.thatchB);
    slopeX(t, xw, 2.99, x0 - 0.3, 2.49, -0.04, 0.04, 0.03, C.reedTie);
    // a work table at the back by the wall: a board, onions, a knife; garlic hung from the front beam
    t.box(-0.6, 0.82, -2.3, 0.8, 0.88, -1.5, K.plank); for (const x of [-0.52, 0.72]) for (const z of [-2.22, -1.58]) t.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.82, z + 0.04, K.plankB);
    walls.push([-0.6, 0, -2.3, 0.8, 0.88, -1.5]);
    t.box(-0.3, 0.88, -2.1, 0.2, 0.91, -1.75, K.logEnd);
    for (let i = 0; i < 4; i++) t.ellipsoid(0.35 + (i % 2) * 0.14, 0.94, -2.05 + i * 0.12, 0.06, 0.055, 0.06, i, 6, () => K.onion);
    for (let i = 0; i < 5; i++) { const x = -5.0 + i * 0.5; t.box(x - 0.006, 1.85, 2.44, x + 0.006, 2.32, 2.46, C.rope); for (let k = 0; k < 4; k++) t.ellipsoid(x, 1.9 + k * 0.1, 2.45, 0.045, 0.05, 0.045, k, 5, () => C.garlic); }
    roofs.push({ x0: x0 - 0.3, z0: -2.7, x1: xw, z1: 2.6 });
    return { t, walls, roofs, smoke, doors };
  }
  // ── a walled kitchen (and, at level 3, its scullery): stone-footed plaster walls, an open front of arches ──
  const W = level >= 3 ? -10.0 : -6.7, H = 2.45, plaster = MED.ochre, foot = MED.stoneB;
  const wall = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, solid = true) => {
    if (y0 < 0.5) { t.box(x0 - 0.02, y0, z0 - 0.02, x1 + 0.02, Math.min(0.5, y1), z1 + 0.02, foot); if (y1 > 0.5) t.box(x0, 0.5, z0, x1, y1, z1, plaster); }
    else t.box(x0, y0, z0, x1, y1, z1, plaster);
    if (solid) walls.push([x0, y0, z0, x1, y1, z1]);
  };
  // back wall (a door through it to the canning hall at level 4), stepping up under the roof
  const door4 = level >= 4 ? [-1.4, -0.5] as const : null;
  // (the roof slopes from 2.95 m at the house down to 2.5 m at the west eaves: the walls' tops step up under it)
  const RX0 = W - 0.35;
  const under = (a: number, b: number, z0: number, z1: number) => { for (let k = 0; k < 4; k++) { const y = H + k * 0.11, xa = Math.max(a, RX0 + ((y + 0.11 - 2.5) / 0.45) * (0.15 - RX0)); if (xa < b) t.box(xa, y, z0, b, y + 0.11, z1, plaster); } };
  const back = (a: number, b: number) => { wall(a, 0, -2.9, b, H, -2.5); under(a, b, -2.9, -2.5); };
  if (door4) { back(W, door4[0]); back(door4[1], 0); wall(door4[0], 2.1, -2.9, door4[1], H, -2.5); t.box(door4[0] - 0.05, 2.05, -2.95, door4[1] + 0.05, 2.15, -2.45, MED.beam); }
  else back(W, 0);
  // the west wall with a window (green shutters folded open)
  wall(W, 0, -2.9, W + 0.4, H, -0.6); wall(W, 0, 0.6, W + 0.4, H, 2.9); wall(W, 0, -0.6, W + 0.4, 1.0, 0.6); wall(W, 2.0, -0.6, W + 0.4, H, 0.6);
  t.box(W - 0.06, 0.95, -0.65, W + 0.46, 1.02, 0.65, MED.dressed);
  for (const s of [-1, 1]) t.box(W - 0.08, 1.02, s * 0.62 + (s < 0 ? -0.55 : 0), W - 0.03, 1.98, s * 0.62 + (s > 0 ? 0.55 : 0), MED.shGreen);
  t.box(W - 0.35, 0.95, -0.5, W - 0.06, 1.15, 0.5, MED.pot); for (let i = 0; i < 5; i++) t.ellipsoid(W - 0.2, 1.22, -0.4 + i * 0.2, 0.09, 0.07, 0.09, i, 6, () => (i % 2 ? MED.geranium : MED.potLeaf));
  // the front: piers and a timber lintel, open between them
  const piers = level >= 3 ? [W, -6.9, -3.6] : [W, -3.6];
  for (const x of piers) wall(x, 0, 2.5, x + 0.4, H, 2.9);
  t.box(W, 2.1, 2.45, 0, 2.3, 2.95, MED.beam); t.box(W, 2.3, 2.5, 0, H, 2.9, plaster);
  under(W, 0, 2.5, 2.9);
  // a floor of terracotta tiles
  for (let x = W + 0.4, i = 0; x < -0.01; x += 0.7, i++) for (let z = -2.5, j = 0; z < 2.49; z += 0.7, j++) t.box(x + 0.01, 0, z + 0.01, Math.min(0, x + 0.7) - 0.01, 0.035, Math.min(2.5, z + 0.7) - 0.01, (i + j) & 1 ? MED.floorA : MED.floorB);
  // the roof: tiles sloping down from the house to the west eaves
  tiledX(t, 0.15, 2.95, W - 0.35, 2.5, -3.2, 3.2);
  roofs.push({ x0: W, z0: -2.9, x1: 0, z1: 2.9 });
  // a flue from the oven up through the roof
  t.box(-4.2, 1.75, -0.45, -3.9, 3.3, -0.15, MED.base); smoke.push([-4.05, 3.35, -0.3]);
  // the counter along the back wall: a stone top, a basin, shelves of jars and plates above, copper pans on a rail
  const cx1 = door4 ? -1.5 : -0.2;
  t.box(-3.0, 0, -2.5, cx1, 0.86, -1.9, MED.plank, MED.plank); t.box(-3.02, 0.86, -2.52, cx1 + 0.02, 0.92, -1.86, MED.slab);
  walls.push([-3.0, 0, -2.5, cx1, 0.92, -1.9]);
  for (let x = -2.9; x < cx1 - 0.3; x += 0.55) t.box(x, 0.12, -1.91, x + 0.48, 0.78, -1.88, MED.board);
  t.box(-2.6, 0.92, -2.4, -2.0, 1.0, -2.0, MED.dressed); t.box(-2.55, 0.92, -2.35, -2.05, 0.99, -2.05, hex("#6d8f98"));
  for (const y of [1.45, 1.95]) {
    t.box(-3.0, y, -2.5, cx1, y + 0.04, -2.2, MED.board);
    for (let x = -2.85; x < cx1 - 0.1; x += 0.2) { const k = Math.floor(r(x * 10 + y) * 4); if (k === 0) t.cylinder("z", x, y + 0.15, -2.42, 0.12, 0.02, 10, C.plate); else jarAt(t, x, y + 0.04, -2.33, k === 1 ? K.red : k === 2 ? hex("#c9a84a") : hex("#8aa65a")); }
  }
  t.box(-3.0, 2.12, -2.38, cx1, 2.15, -2.35, K.iron);
  for (let i = 0; i < 4; i++) { const x = -2.7 + i * 0.5; t.box(x - 0.005, 1.85, -2.37, x + 0.005, 2.12, -2.36, K.iron); t.cylinder("z", x, 1.72, -2.3, 0.13 - i * 0.015, 0.05, 10, i % 2 ? C.copper : C.copperB); t.box(x - 0.015, 1.85, -2.31, x + 0.015, 1.86, -2.29, C.copperB); }
  // a bench along the house wall to sit on, and a little table
  t.box(-0.45, 0.42, -1.2, -0.05, 0.48, 0.8, K.plank); for (const z of [-1.1, 0.7]) t.box(-0.4, 0, z - 0.05, -0.1, 0.42, z + 0.05, K.plankB);
  walls.push([-0.45, 0, -1.2, -0.05, 0.48, 0.8]);
  if (level >= 3) {
    // the scullery: a brick hood and chimney over the second oven, hams from a beam, flour sacks by the wall
    t.box(-8.7, 1.85, -1.0, -7.2, 2.1, 0.05, C.brick); t.box(-8.5, 2.1, -0.85, -7.4, 2.4, -0.1, C.brickB);
    for (let y = 2.4, k = 0; y < 5.4; y += 0.25, k++) t.box(-8.3, y, -0.8, -7.6, y + 0.25, -0.15, k % 2 ? C.brick : C.brickB);
    t.box(-8.4, 5.4, -0.9, -7.5, 5.55, -0.05, MED.stoneC); smoke.push([-7.95, 5.6, -0.5]);
    t.box(-9.6, 2.0, 0.8, -6.9, 2.1, 0.9, MED.beam);
    for (let i = 0; i < 4; i++) { const x = -9.3 + i * 0.6; t.box(x - 0.005, 1.6, 0.845, x + 0.005, 2.0, 0.855, C.rope); t.ellipsoid(x, 1.42, 0.85, 0.1, 0.2, 0.09, i, 7, (lat) => (lat < 0.2 ? C.rope : C.ham)); }
    for (let i = 0; i < 5; i++) sackAt(t, -9.35 + (i % 2) * 0.1, i < 3 ? 0 : 0.45, 1.0 + (i % 3) * 0.45, 0.95);
    walls.push([-9.6, 0, 0.75, -9.0, 0.9, 2.3]);
    roofs.push({ x0: W, z0: -2.9, x1: -6.7, z1: 2.9 });
  }
  if (level >= 4) {
    // ── the canning hall behind: a boiler on a brick firebox, a smokestack, a canning line, stacks of tins ──
    const z0 = -6.9, zb = -2.9, Hh = 3.0;
    wall(W, 0, z0, 0, Hh, z0 + 0.4); wall(W, 0, z0, W + 0.4, Hh, -4.0); wall(W, 0, -3.0, W + 0.4, Hh, zb);
    t.box(W, 2.2, -4.0, W + 0.4, Hh, -3.0, plaster); t.box(W - 0.04, 2.2, -4.1, W + 0.44, 2.32, -2.9, MED.beam); // (over the side door)
    doors.push({ p: [W, 0.045, -3.985], a: [0, 0, 1], n: [-1, 0, 0], w: 0.97, h: 2.14, rgb: MED.door }); // it swings out
    walls.push([W, 2.2, -4.0, W + 0.4, Hh, -3.0]);
    for (let k = 0; k < 5; k++) { const y = Hh + k * 0.2, s = (k + 1) * 0.35; t.box(W, y, z0 + s, W + 0.4, y + 0.12, zb - s, plaster); }
    gableX(t, W - 0.3, 0.3, z0 - 0.35, zb + 0.15, Hh, 1.2);
    for (let x = W + 0.4, i = 0; x < -0.01; x += 0.8, i++) for (let z = z0 + 0.4, j = 0; z < zb - 0.01; z += 0.8, j++) t.box(x + 0.01, 0, z + 0.01, Math.min(0, x + 0.8) - 0.01, 0.035, Math.min(zb, z + 0.8) - 0.01, (i + j) & 1 ? MED.slab : MED.slabB);
    roofs.push({ x0: W, z0, x1: 0, z1: zb });
    // the boiler
    for (let y = 0, k = 0; y < 0.7; y += 0.175, k++) t.box(-9.3, y, -6.3, -6.9, y + 0.175, -4.5, k % 2 ? C.brick : C.brickB);
    t.box(-8.5, 0.1, -4.52, -7.7, 0.5, -4.48, K.soot); t.box(-8.4, 0.12, -4.5, -7.8, 0.3, -4.46, K.ember);
    t.cylinder("x", -8.1, 1.3, -5.4, 0.72, 2.3, 14, K.ironB, K.iron);
    for (const x of [-8.9, -8.1, -7.3]) t.cylinder("x", x, 1.3, -5.4, 0.75, 0.06, 14, C.copperB);
    t.cylinder("y", -7.4, 2.2, -5.4, 0.12, 0.5, 8, C.copper); t.ellipsoid(-7.4, 2.5, -5.4, 0.16, 0.12, 0.16, 0, 8, () => C.copper);
    t.tube([-7.0, 1.5, -5.2], [-6.0, 1.5, -5.0], 0.05, 0.05, 6, C.copper); t.tube([-6.0, 1.5, -5.0], [-5.8, 1.1, -4.95], 0.05, 0.05, 6, C.copper);
    walls.push([-9.3, 0, -6.3, -6.9, 2.0, -4.5]);
    // the smokestack, banded with iron, up through the roof
    for (let y = 0, k = 0; y < 7.6; y += 0.3, k++) t.box(-9.55, y, -6.85, -8.75, y + 0.3, -6.05, k % 2 ? C.brick : C.brickB);
    for (const y of [3.0, 5.0, 7.0]) t.box(-9.6, y, -6.9, -8.7, y + 0.08, -6.0, K.iron);
    t.box(-9.7, 7.6, -7.0, -8.6, 7.8, -5.9, MED.stoneC); smoke.push([-9.15, 7.85, -6.45]);
    walls.push([-9.55, 0, -6.85, -8.75, 3.0, -6.05]);
    // the canning line: a long table of rollers, tins running down it, a press at its head
    t.box(-6.0, 0.86, -5.3, -1.0, 0.92, -4.5, MED.board); for (const x of [-5.9, -3.5, -1.1]) for (const z of [-5.22, -4.58]) t.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.86, z + 0.04, K.ironB);
    for (let x = -5.8; x < -1.1; x += 0.22) t.cylinder("z", x, 0.95, -4.9, 0.03, 0.7, 6, K.iron);
    for (let i = 0; i < 16; i++) tinAt(t, -5.6 + i * 0.28, 0.98, -4.9 + ((i % 2) - 0.5) * 0.2, i);
    t.box(-6.4, 0, -5.4, -5.9, 1.7, -4.4, K.ironB); t.box(-6.5, 1.7, -5.5, -5.8, 1.85, -4.3, K.iron); t.cylinder("y", -6.15, 1.3, -4.9, 0.08, 0.7, 6, C.copper);
    walls.push([-6.5, 0, -5.4, -1.0, 0.98, -4.4]);
    // tins stacked by the back wall, ready to go down to the quay
    for (let row = 0; row < 4; row++) for (let i = 0; i < 9 - row; i++) for (let d = 0; d < 2; d++) tinAt(t, -4.6 + i * 0.1 + row * 0.05 + (i > 4 ? 0.6 : 0), row * 0.1, -6.35 + d * 0.1, i + row + d);
    walls.push([-4.7, 0, -6.5, -3.0, 0.4, -6.15]);
    for (let i = 0; i < 4; i++) sackAt(t, -2.2 + i * 0.45, 0, -6.2, 0.9);
    walls.push([-2.45, 0, -6.45, -0.5, 0.5, -5.95]);
  }
  return { t, walls, roofs, smoke, doors };
}

/** a white picket fence round a garden plot (a gate gap in the middle of its -x side) */
export function fence(r: Rect, m = 0.6) {
  const t = new Tris(), walls: B[] = [], x0 = r.x0 - m, x1 = r.x1 + m, z0 = r.z0 - m, z1 = r.z1 + m, gz = (z0 + z1) / 2;
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.24)), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let i = 0; i <= n; i++) { const x = ax + (ux * L * i) / n, z = az + (uz * L * i) / n, h = i % 6 === 0 ? 0.95 : 0.78; t.box(x - 0.035, 0, z - 0.035, x + 0.035, h, z + 0.035, i % 6 === 0 ? C.fenceB : C.fence); }
    for (const y of [0.3, 0.62]) t.box(Math.min(ax, bx) - 0.02, y, Math.min(az, bz) - 0.02, Math.max(ax, bx) + 0.02, y + 0.06, Math.max(az, bz) + 0.02, C.fenceB);
    walls.push([Math.min(ax, bx) - 0.05, 0, Math.min(az, bz) - 0.05, Math.max(ax, bx) + 0.05, 0.9, Math.max(az, bz) + 0.05]);
  };
  run(x0, z0, x1, z0); run(x0, z1, x1, z1); run(x1, z0, x1, z1); run(x0, z0, x0, gz - 0.8); run(x0, gz + 0.8, x0, z1);
  return { t, walls };
}

/** a pair of doors filling an opening from x0 to x1 (y0 up, h high) in a front wall whose face is at z: they swing out */
const pairOut = (x0: number, x1: number, y0: number, h: number, z: number, rgb: RGB): DoorSpec[] => {
  const w = (x1 - x0) / 2 - 0.006, n = [0, 0, 1] as const;
  return [{ p: [x0, y0, z], a: [1, 0, 0], n, w, h, rgb, pair: true }, { p: [x1, y0, z], a: [-1, 0, 0], n, w, h, rgb }];
};
/** the shed's shelves (a game box of kind "store": game/storage.ts), in its own space: along the back wall */
export const SHELF = { x: 0, y: 0.15, z: -1.16 };
/** half the floor inside a store building (its own space), to tell when you are in it */
const FLOOR = { shed: [1.94, 1.44], granary: [3.38, 2.18], cannery: [3.58, 2.38] } as const;
export const STORE_NAME = { shed: "Store shed", granary: "Granary", cannery: "Cannery" } as const;

/** a timber store shed, 4 x 3 m, its double doors to +z: board walls, a shingle roof, firewood stacked on its side.
 * Inside: room for the store's shelves along the back, garden tools on one wall, a stool and sacks by the other */
export function shed() {
  const t = new Tris(), hx = 2.0, hz = 1.5, h = 2.3, F = 0.15, D = 0.75, DH = 2.0;
  t.box(-hx - 0.1, -0.4, -hz - 0.1, hx + 0.1, 0.12, hz + 0.1, MED.stoneB);
  for (let x = -hx + 0.06, k = 0; x < hx - 0.07; x += 0.2425, k++) t.box(x, 0.12, -hz + 0.06, x + 0.2375, F, hz, k % 3 ? MED.board : MED.plank); // the floor
  // the gable ends are the front and the back (the ridge runs front to back): their boards rise under the roof's
  // slope; the sides stop at the eaves
  const ER = hx + 0.3, RISE = 0.75, under = (x: number) => h + ((ER - x) * RISE) / ER - 0.03;
  for (let x = -hx, k = 0; x < hx - 0.01; x += 0.25, k++) {
    const top = under(Math.max(Math.abs(x), Math.abs(x + 0.25))), c = k % 2 ? C.board : C.boardB;
    t.box(x, 0.12, -hz, x + 0.25, top, -hz + 0.06, c); t.box(x, Math.abs(x + 0.125) < D ? DH + 0.02 : 0.12, hz - 0.06, x + 0.25, top, hz, c);
  }
  for (let z = -hz, k = 0; z < hz - 0.01; z += 0.25, k++) for (const x of [-hx, hx - 0.06]) t.box(x, 0.12, z, x + 0.06, h, z + 0.25, k % 2 ? C.board : C.boardB);
  // the doorway's posts and lintel, the corner posts, tie beams
  for (const s of [-1, 1]) t.box(Math.min(s * D, s * (D + 0.09)), 0.12, hz - 0.08, Math.max(s * D, s * (D + 0.09)), DH + 0.1, hz + 0.03, MED.beam);
  t.box(-D, DH, hz - 0.08, D, DH + 0.1, hz + 0.03, MED.beam);
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]] as const) t.box(x - 0.07, 0.12, z - 0.07, x + 0.07, h, z + 0.07, MED.beam);
  for (const z of [-0.75, 0.75]) t.box(-hx + 0.05, h - 0.12, z - 0.05, hx - 0.05, h, z + 0.05, MED.beam);
  gableXZ(t, ER, hz + 0.35, h, RISE);
  // firewood under the eaves on the +x side, and a cart wheel leaning on it
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) t.cylinder("x", hx + 0.35, 0.22 + row * 0.18, -hz + 0.2 + i * 0.32 + (row % 2) * 0.12, 0.085, 0.55, 7, K.log, K.logEnd);
  t.cylinder("z", -0.9, 0.55, -hz - 0.12, 0.55, 0.07, 14, MED.wood, MED.board);
  // on the -x wall: a rail with a rake, a spade and a coil of rope
  const wx = -hx + 0.06;
  t.box(wx, 1.62, -0.6, wx + 0.05, 1.72, 1.2, MED.beam);
  for (const [z, head] of [[-0.35, "rake"], [0.1, "spade"]] as const) {
    t.box(wx + 0.06, 0.6, z - 0.016, wx + 0.092, 1.9, z + 0.016, MED.wood);
    if (head === "rake") { t.box(wx + 0.05, 0.56, z - 0.2, wx + 0.09, 0.6, z + 0.2, K.iron); for (let i = 0; i < 6; i++) t.box(wx + 0.09, 0.565, z - 0.19 + i * 0.07, wx + 0.16, 0.585, z - 0.175 + i * 0.07, K.iron); }
    else t.box(wx + 0.065, 0.32, z - 0.1, wx + 0.085, 0.62, z + 0.1, K.ironB);
  }
  for (const r of [0.2, 0.165]) for (let i = 0; i < 10; i++) { const p = (i / 10) * Math.PI * 2, q = ((i + 1) / 10) * Math.PI * 2; t.tube([wx + 0.09, 1.42 + r * Math.sin(p), 0.75 + r * Math.cos(p)], [wx + 0.09, 1.42 + r * Math.sin(q), 0.75 + r * Math.cos(q)], 0.022, 0.022, 5, C.rope); }
  // by the +x wall: sacks and a stool
  for (let i = 0; i < 3; i++) sackAt(t, hx - 0.34, F, -0.35 + i * 0.4, 0.85);
  const W: B[] = [
    [-hx - 0.1, -0.4, -hz - 0.1, hx + 0.1, F, hz + 0.1], [-hx, F, -hz - 0.1, hx, h, -hz + 0.06], [-hx - 0.05, F, -hz, -hx + 0.06, h, hz], [hx - 0.06, F, -hz, hx + 0.05, h, hz],
    [-hx, F, hz - 0.08, -D, h, hz + 0.03], [D, F, hz - 0.08, hx, h, hz + 0.03], [-D, DH, hz - 0.08, D, h, hz + 0.03],
    [-ER, h, -hz - 0.35, ER, h + 0.25, hz + 0.35], [-1.2, h + 0.25, -hz - 0.35, 1.2, h + 0.7, hz + 0.35], // (the roof)
    [hx, -0.4, -hz + 0.05, hx + 0.65, 1.05, hz + 0.05], [hx - 0.58, F, -0.55, hx, 0.6, 0.7],
  ];
  return { t, walls: W, doors: pairOut(-D, D, F + 0.01, DH - F - 0.02, hz + 0.01, MED.door) };
}
/** a shingle gable roof with its ridge along z (a shed's) */
function gableXZ(t: Tris, hx: number, hz: number, y: number, rise: number) {
  for (const s of [-1, 1]) {
    for (let z = -hz, k = 0; z < hz - 0.01; z += 0.3, k++) {
      const dx = -s * hx, dy = rise, L = Math.hypot(dx, dy), a: [number, number, number] = [dx / L, dy / L, 0], n: [number, number, number] = [-a[1] * -s, a[0] * -s, 0];
      t.obox([(s * hx) / 2 + n[0] * 0.05, y + rise / 2 + n[1] * 0.05, z + 0.15], a, [0, 0, 1], n, [L / 2, 0.15, 0.05], k % 2 ? C.shingle : C.shingleB);
    }
  }
  t.box(-0.1, y + rise - 0.02, -hz, 0.1, y + rise + 0.12, hz, C.shingleB);
}

/** a big stone storehouse (the granary or the cannery): plastered walls on a stone footing, two pairs of wide doors to +z
 * that swing out (you walk in), slit windows, a tiled gable roof; the granary has a hoist over its doors */
export function storehouse(kind: "granary" | "cannery") {
  const hx = kind === "granary" ? 3.8 : 4.0, hz = kind === "granary" ? 2.6 : 2.8, th = 0.42, Yw = 4.2, Y0 = 0.2;
  const plaster = kind === "granary" ? MED.ochre : MED.white, t = new Tris(), walls: B[] = [];
  const wb = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    if (y0 < 0.6) { t.box(x0 - 0.03, y0, z0 - 0.03, x1 + 0.03, Math.min(0.6, y1), z1 + 0.03, MED.stoneB); if (y1 > 0.6) t.box(x0, 0.6, z0, x1, y1, z1, plaster); }
    else t.box(x0, y0, z0, x1, y1, z1, plaster);
    walls.push([x0, y0, z0, x1, y1, z1]);
  };
  t.box(-hx - 0.15, -0.4, -hz - 0.15, hx + 0.15, Y0, hz + 0.15, MED.stoneD, MED.slab); walls.push([-hx, -0.4, -hz, hx, Y0, hz]);
  wb(-hx, Y0, -hz, hx, Yw, -hz + th); wb(-hx, Y0, -hz, -hx + th, Yw, hz); wb(hx - th, Y0, -hz, hx, Yw, hz);
  // the gable ends, stepped up under the roof
  for (let k = 0; k < 6; k++) { const y = Yw + k * 0.25, s = (k + 1) * (hz / 6.5); for (const x of [-hx, hx - th]) t.box(x, y, -hz + s, x + th, y + 0.25, hz - s, plaster); }
  // the front: two wide doorways with double doors, a lintel over each
  const nd = 2, at = (i: number) => -hx + ((i + 0.5) * 2 * hx) / nd, dw = 1.2, dh = 3.0;
  let a = -hx; const doors: DoorSpec[] = [];
  for (let i = 0; i < nd; i++) {
    const c = at(i);
    wb(a, Y0, hz - th, c - dw, Yw, hz); t.box(c - dw, Y0 + dh, hz - th, c + dw, Yw, hz, plaster); walls.push([c - dw, Y0 + dh, hz - th, c + dw, Yw, hz]);
    t.box(c - dw - 0.08, Y0 + dh - 0.05, hz - 0.05, c + dw + 0.08, Y0 + dh + 0.15, hz + 0.06, MED.beam);
    doors.push(...pairOut(c - dw, c + dw, Y0 + 0.01, dh - 0.07, hz + 0.035, MED.shBrown));
    a = c + dw;
  }
  wb(a, Y0, hz - th, hx, Yw, hz);
  // slit windows, dark, high on the back and the sides
  for (let x = -hx + 1.4; x < hx - 1; x += 2.2) t.box(x - 0.2, 2.8, -hz - 0.02, x + 0.2, 3.6, -hz + 0.05, K.soot);
  for (const x of [-hx - 0.02, hx - 0.05]) t.box(x, 2.8, -0.25, x + 0.07, 3.6, 0.25, K.soot);
  // dressed corner stones
  for (const x of [-hx - 0.04, hx - 0.3]) for (const z of [-hz - 0.04, hz - 0.3]) for (let y = 0.6, k = 0; y < Yw - 0.1; y += 0.45, k++) t.box(x, y, z, x + 0.34, y + 0.4, z + 0.34, k % 2 ? MED.dressed : MED.dressedB);
  // the roof, its ridge along x, eaves over the walls; tie beams inside
  gableX(t, -hx - 0.35, hx + 0.35, -hz - 0.4, hz + 0.4, Yw, hz * 0.62);
  for (let x = -hx + 1.3; x < hx - 0.6; x += 2.5) t.box(x - 0.1, Yw - 0.3, -hz + th, x + 0.1, Yw - 0.08, hz - th, MED.beam);
  if (kind === "granary") { // the hoist: a beam out over the doors' middle, a pulley, a rope and a hook
    t.box(-0.1, Yw - 0.25, hz - 1.0, 0.1, Yw - 0.05, hz + 1.1, MED.beam); t.cylinder("x", 0, Yw - 0.4, hz + 0.95, 0.12, 0.08, 10, MED.wood);
    t.box(-0.015, Y0 + 2.2, hz + 1.06, 0.015, Yw - 0.4, hz + 1.09, C.rope); t.box(-0.04, Y0 + 2.05, hz + 1.03, 0.04, Y0 + 2.2, hz + 1.12, MED.iron);
  }
  const ix = hx - th - 0.1, iz = hz - th - 0.1;
  if (kind === "granary") {
    // grain in sacks along the back, a heap of loose wheat, amphorae of oil, a hayfork
    for (let i = 0; i < 12; i++) sackAt(t, -ix + 0.3 + (i % 6) * 0.48, 0.2 + Math.floor(i / 6) * 0.42, -iz + 0.3, 1.05);
    t.ellipsoid(ix - 1.4, 0.2, -iz + 1.3, 1.2, 0.7, 1.0, 0.3, 12, (lat) => (lat < 0.5 ? hex("#e2c063") : hex("#d1ab4e")));
    for (let i = 0; i < 5; i++) { const x = i < 3 ? -0.5 + i * 0.5 : -ix + 0.3, z = i < 3 ? iz - 0.2 : -0.5 + (i - 3) * 0.5; t.ellipsoid(x, 0.65, z, 0.22, 0.38, 0.22, i, 8, () => MED.pot); t.cylinder("y", x, 1.05, z, 0.08, 0.12, 8, MED.pot); }
    walls.push([-ix, 0.2, -iz, -ix + 3.0, 1.0, -iz + 0.6], [ix - 2.6, 0.2, -iz + 0.3, ix - 0.2, 0.8, -iz + 2.3], [-0.72, 0.2, iz - 0.42, 0.72, 1.0, iz + 0.1], [-ix, 0.2, -0.72, -ix + 0.52, 1.0, 0.22]);
  } else {
    // shelves of tins up the back wall, a second canning table, nets drying on the side wall
    for (const y of [0.25, 0.85, 1.45, 2.05]) { t.box(-ix, y + 0.2, -iz, ix - 1.0, y + 0.24, -iz + 0.45, MED.board); for (let x = -ix + 0.1, k = 0; x < ix - 1.1; x += 0.13, k++) tinAt(t, x, y + 0.44, -iz + 0.22, k); }
    walls.push([-ix, 0.2, -iz, ix - 1.0, 2.5, -iz + 0.5]);
    t.box(-2.0, 1.06, -0.4, 2.0, 1.12, 0.4, MED.board); for (const x of [-1.9, 1.9]) for (const z of [-0.32, 0.32]) t.box(x - 0.04, 0.2, z - 0.04, x + 0.04, 1.06, z + 0.04, K.ironB);
    for (let i = 0; i < 12; i++) tinAt(t, -1.7 + i * 0.3, 1.12, (i % 2) * 0.2 - 0.1, i);
    walls.push([-2.0, 0.2, -0.4, 2.0, 1.12, 0.4]);
    for (let i = 0; i < 6; i++) t.box(ix - 0.05, 1.2 + (i % 2) * 0.1, -iz + 0.4 + i * 0.55, ix, 3.0, -iz + 0.85 + i * 0.55, hex("#b6a98a"));
    // a brick chimney on its back corner, and a painted sign over the middle
    for (let y = -0.3, k = 0; y < 8.2; y += 0.3, k++) t.box(hx - 1.3, y, -hz - 0.9, hx - 0.4, y + 0.3, -hz, k % 2 ? C.brick : C.brickB);
    t.box(hx - 1.4, 8.2, -hz - 1.0, hx - 0.3, 8.4, -hz + 0.1, MED.stoneC);
    walls.push([hx - 1.3, -0.3, -hz - 0.9, hx - 0.4, 8.2, -hz]);
    t.box(-1.6, 3.35, hz + 0.02, 1.6, 4.1, hz + 0.08, hex("#2f6ea5")); for (let i = 0; i < 5; i++) tinAt(t, -1.0 + i * 0.5, 3.6, hz + 0.1, i);
  }
  return { t, walls, doors, chimney: kind === "cannery" ? [hx - 0.85, 8.45, -hz - 0.45] as [number, number, number] : null };
}

/** a timber crane: a post, a jib, a rope, a hook with a bundle of sacks */
function crane(h = 4.2, jib = 2.6) {
  const t = new Tris();
  t.box(-0.4, 0, -0.4, 0.4, 0.3, 0.4, MED.stoneC);
  t.box(-0.13, 0.3, -0.13, 0.13, h, 0.13, MED.beam);
  t.obox([jib / 2, h - 0.35, 0], [Math.cos(0.25), Math.sin(0.25), 0], [0, 0, 1], [-Math.sin(0.25), Math.cos(0.25), 0], [jib / 2 + 0.25, 0.09, 0.09], MED.beam);
  t.tube([0, 1.4, 0.08], [jib * 0.6, h - 0.3, 0.08], 0.05, 0.05, 5, MED.beam);
  t.cylinder("z", 0, 1.1, 0.2, 0.25, 0.12, 10, MED.wood);
  const tip = jib * Math.cos(0.25), top = h - 0.35 + jib * Math.sin(0.25) / 2 + 0.25;
  t.box(tip - 0.01, 1.4, -0.01, tip + 0.01, top, 0.01, C.rope);
  t.box(tip - 0.03, 1.25, -0.03, tip + 0.03, 1.4, 0.03, K.iron);
  for (let i = 0; i < 3; i++) sackAt(t, tip - 0.2 + i * 0.2, 0.55, (i % 2) * 0.12 - 0.06, 0.8);
  t.box(tip - 0.35, 1.12, -0.25, tip + 0.35, 1.2, 0.25, C.rope);
  return t;
}
/** a lamp post (an iron post, a glass lantern) */
function lampPost(t: Tris, x: number, y: number, z: number) {
  t.cylinder("y", x, y + 1.2, z, 0.05, 2.4, 6, K.iron); t.box(x - 0.13, y + 2.4, z - 0.13, x + 0.13, y + 2.75, z + 0.13, K.iron); t.box(x - 0.1, y + 2.43, z - 0.1, x + 0.1, y + 2.72, z + 0.1, C.lamp);
}
/** 6-float triangles placed at (x, y, z) turned by yaw, into another 6-float list */
function place6(src: number[], x: number, y: number, z: number, yaw: number, dst: number[]) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < src.length; i += 6) { const lx = src[i]!, lz = src[i + 2]!; dst.push(x + lx * c + lz * s, y + src[i + 1]!, z - lx * s + lz * c, src[i + 3]!, src[i + 4]!, src[i + 5]!); }
}
const bollard = (t: Tris, x: number, y: number, z: number) => { t.cylinder("y", x, y + 0.22, z, 0.12, 0.44, 8, K.iron); t.cylinder("y", x, y + 0.46, z, 0.16, 0.06, 8, K.iron); };

/**
 * The dock: the pier on from the jetty out to deep water (1), a pier head along its end (2), a second arm the other way
 * and a crane (3); and with the island estate (`stone`) a stone quay with a crane and lamps. The head's outer side is kept clear for your ship (home.ts `berth`: any of them fits), and the islanders'
 * boats lie inside it and at the quay (home.ts ESTATE.boats). The way out between the jetty and the quay stays open.
 */
export function dock(level: number, d: EstatePlan["dock"], stone: boolean) {
  const t = new Tris(), walls: WorldBox[] = [];
  const H = { pile: hex("#5e4a36"), deck: hex("#a68660"), deckB: hex("#957652"), joist: hex("#6f5a42") };
  { // the pier: piles, joists and boards like the jetty's (island/harbour.ts `pier`), a lamp half way
    const y = d.y, za = d.z - 1.0, zb = d.z + 1.0;
    for (let x = d.x0 + 0.9; x < d.x1; x += 1.9) { for (const z of [za + 0.15, zb - 0.15]) t.cylinder("y", x, y - 1.6, z, 0.11, 3.1, 8, H.pile); t.box(x - 0.08, y - 0.36, za, x + 0.08, y - 0.2, zb, H.joist); }
    for (const z of [za + 0.1, d.z, zb - 0.1]) t.box(d.x0, y - 0.2, z - 0.04, d.x1, y - 0.04, z + 0.04, H.joist);
    for (let x = d.x0, k = 0; x < d.x1 - 1e-6; x += 0.155, k++) t.box(x + 0.008, y - 0.04, za, Math.min(d.x1, x + 0.147), y, zb, k % 4 ? H.deck : H.deckB);
    lampPost(t, (d.x0 + d.x1) / 2 - 3, y, za + 0.15);
    for (const z of [za + 0.2, zb - 0.2]) bollard(t, d.x1 - 0.3, y, z);
    walls.push([d.x0 - 0.05, y - 0.6, za, d.x1, y, zb]);
  }
  const y = d.y, x0 = d.x1 - d.head.w, x1 = d.x1, z0 = d.z + 1.0, z1 = d.head.z1;
  if (level >= 2) {
  for (let z = z0 + 0.3; z < z1; z += 1.6) for (const x of [x0 + 0.3, x1 - 0.2]) t.cylinder("y", x, y - 1.6, z, 0.12, 3.2, 8, H.pile);
  for (let z = z0, k = 0; z < z1 - 1e-6; z += 0.16, k++) t.box(x0, y - 0.05, z + 0.008, x1, y, Math.min(z1, z + 0.15), k % 4 ? H.deck : H.deckB);
  t.box(x0, y - 0.3, z0, x1, y - 0.05, z1, H.joist);
  for (const z of [z0 + 2.4, z1 - 0.4]) { bollard(t, x1 - 0.3, y, z); bollard(t, x0 + 0.3, y, z); }
  lampPost(t, x0 + 0.3, y, (z0 + z1) / 2 + 1.0);
  walls.push([x0, y - 0.6, z0, x1, y, z1]);
  }
  if (level >= 3) { // the second arm, north of the pier, and stout mooring posts along both
    const a = d.head.z0, b = d.z - 1.0;
    for (let z = b - 0.3; z > a; z -= 1.6) for (const x of [x0 + 0.3, x1 - 0.2]) t.cylinder("y", x, y - 1.6, z, 0.12, 3.2, 8, H.pile);
    for (let z = a, k = 0; z < b - 1e-6; z += 0.16, k++) t.box(x0, y - 0.05, z + 0.008, x1, y, Math.min(b, z + 0.15), k % 4 ? H.deck : H.deckB);
    t.box(x0, y - 0.3, a, x1, y - 0.05, b, H.joist);
    for (const z of [a + 0.4, b - 2.4]) { bollard(t, x1 - 0.3, y, z); bollard(t, x0 + 0.3, y, z); }
    lampPost(t, x0 + 0.3, y, (a + b) / 2 - 1.0);
    for (const z of [a + 0.1, z1 - 0.1]) t.cylinder("y", x1 - 0.15, y + 0.1, z, 0.16, 2.0, 8, H.pile);
    walls.push([x0, y - 0.6, a, x1, y, b]);
  }
  if (level >= 3) { const c = crane(); place6(c.a, x0 + 1.1, y, z1 - 1.3, -Math.PI / 2, t.a); walls.push([x0 + 0.7, y, z1 - 1.7, x0 + 1.5, y + 4.2, z1 - 0.9]); }
  if (stone) {
    const q = d.quay, qy = q.y;
    for (let x = q.x0, i = 0; x < q.x1 - 0.01; x += 1.0, i++) for (let yy = -2.4, k = 0; yy < qy - 0.01; yy += 0.5, k++) {
      const c = [MED.stoneA, MED.stoneB, MED.stoneC, MED.stoneD][(i * 3 + k * 7) % 4]!, o = k % 2 ? 0.5 : 0, xa = Math.max(q.x0, x - o), xb = Math.min(q.x1, x - o + 1.0);
      t.box(xa + 0.01, yy, q.z0, xb - 0.01, Math.min(qy - 0.15, yy + 0.49), q.z0 + 0.3, c);
    }
    for (let z = q.z0, k = 0; z < q.z1 - 0.01; z += 1.0, k++) for (let yy = -2.4; yy < qy - 0.01; yy += 0.5) t.box(q.x1 - 0.3, yy, z + 0.01, q.x1, Math.min(qy - 0.15, yy + 0.49), Math.min(q.z1, z + 1.0) - 0.01, [MED.stoneA, MED.stoneB, MED.stoneC][Math.abs(k + Math.round(yy * 2)) % 3]!);
    t.box(q.x0, -2.4, q.z0 + 0.3, q.x1 - 0.3, qy - 0.15, q.z1, MED.stoneD);
    for (let x = q.x0; x < q.x1 - 0.01; x += 0.8) for (let z = q.z0; z < q.z1 - 0.01; z += 0.8) t.box(x + 0.01, qy - 0.15, z + 0.01, Math.min(q.x1, x + 0.8) - 0.01, qy, Math.min(q.z1, z + 0.8) - 0.01, (Math.round(x / 0.8) + Math.round(z / 0.8)) & 1 ? MED.slab : MED.dressed);
    for (let x = q.x0 + 1.5; x < q.x1; x += 2.5) bollard(t, x, qy, q.z0 + 0.35);
    bollard(t, q.x1 - 0.35, qy, q.z1 - 0.6);
    for (const x of [q.x0 + 2.2, q.x1 - 2.0]) lampPost(t, x, qy, q.z1 - 0.4);
    const c = crane(4.8, 3.0); place6(c.a, q.x1 - 3.6, qy, q.z0 + 1.2, Math.PI / 2, t.a);
    walls.push([q.x0, -2.4, q.z0, q.x1, qy, q.z1], [q.x1 - 4.0, qy, q.z0 + 0.8, q.x1 - 3.2, qy + 4.8, q.z0 + 1.6]);
    // sacks and tins waiting to be loaded
    for (let i = 0; i < 6; i++) sackAt(t, q.x0 + 4.0 + (i % 3) * 0.48, qy + Math.floor(i / 3) * 0.42, q.z1 - 1.0, 1);
    walls.push([q.x0 + 3.7, qy, q.z1 - 1.3, q.x0 + 5.2, qy + 0.85, q.z1 - 0.7]);
  }
  return { t, walls };
}

/** a rectangle moved to lie round (0, 0); triangles moved by (-x, -z) */
const middled = (r: Rect): Rect => { const w = (r.x1 - r.x0) / 2, d = (r.z1 - r.z0) / 2; return { x0: -w, z0: -d, x1: w, z1: d }; };
const aside = (a: number[], x: number, z: number) => { const o = a.slice(); for (let i = 0; i < o.length; i += 6) { o[i]! -= x; o[i + 2]! -= z; } return o; };
/** what each store building adds to the home stores (items) */
const HOLD = { shed: 120, granary: 120, cannery: 240 } as const;

export class Estate {
  /** chimney tops smoking (world), the roofed parts of the kitchen (to keep you dry) */
  private smokes: [number, number, number][] = [];
  private roofs: Rect[] = [];
  /** the doors of what stands here now, for the world to hang (World.hang) */
  hangings: Hanging[] = [];
  /** the dock's solid parts (also in the property's walls): the boats keep off them, and you can step out onto them */
  private dockWalls: WorldBox[] = [];
  dockAt(x: number, y: number, z: number) { for (const b of this.dockWalls) if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && y >= b[1] && y < b[4]) return true; return false; }
  level = 1;
  constructor(private scene: Scene, readonly plan: EstatePlan) {}
  /** add this level's buildings, plots' fences and dock to the house's mesh, walls and seats */
  build(owned: ReadonlySet<string>, out: number[], boxes: WorldBox[], seats: Seat[]) {
    const level = (this.level = estateLevel(owned)), P = this.plan, g = (x: number, z: number) => this.scene.heightAt(x, z);
    this.smokes = []; this.roofs = []; this.hangings = [];
    // the kitchen, on the house's floor (the pad round the house is flat)
    const kx = P.kitchen.x, kz = P.kitchen.z, ky = g(kx - 3, kz), k = kitchenWing(level);
    put(k.t.a, kx, ky, kz, 0, out); boxes.push(...placeBoxes(k.walls, kx, ky, kz, 0));
    for (const r of k.roofs) this.roofs.push({ x0: kx + r.x0, z0: kz + r.z0, x1: kx + r.x1, z1: kz + r.z1 });
    if (k.doors.length) this.hangings.push({ key: "kitchen", doors: k.doors, at: { x: kx, y: ky, z: kz, yaw: 0 } });
    for (const s of k.smoke) this.smokes.push([kx + s[0], ky + s[1], kz + s[2]]);
    if (level >= 2) seats.push({ p: [kx - 0.25, ky + 0.48, kz - 0.2], hx: 0.2, hz: 1.0, h: 0.48, kind: "bench", yaw: 0 });
    // the cooking spots this level adds: an oven and a copper drawn here (the first ones are the world's)
    for (const s of P.stations) if (s.level <= level && (s.at === "oven" || s.at === "pot")) {
      const y = g(s.x, s.z), m = (s.at === "oven" ? breadOven() : stewPot())[0]!;
      put(m.tris, s.x, y, s.z, s.yaw, out);
      if (s.at === "oven") boxes.push(...placeBoxes([[-0.92, 0, -0.92, 0.92, 1.3, 0.92]], s.x, y, s.z, s.yaw));
    }
    // fences round the garden plots you have placed
    for (const p of this.plots(owned)) {
      const at = P.grounds.of(`plot${p.order}`); if (!at) continue;
      const f = fence(middled(p.r)), y = g(at[0], at[1]);
      put(f.t.a, at[0], y, at[1], at[2], out); boxes.push(...placeBoxes(f.walls, at[0], y, at[1], at[2]));
    }
    // the store shed, the granary, the cannery
    for (const s of this.stores()) {
      const y = g(s.at.x, s.at.z);
      const b = s.kind === "shed" ? shed() : storehouse(s.kind), at = { x: s.at.x, y, z: s.at.z, yaw: s.at.yaw };
      put(b.t.a, at.x, y, at.z, at.yaw, out); boxes.push(...placeBoxes(b.walls, at.x, y, at.z, at.yaw));
      this.hangings.push({ key: s.kind, doors: b.doors, at });
      const top = "chimney" in b ? b.chimney as [number, number, number] | null : null;
      if (top) { const c = Math.cos(s.at.yaw), sn = Math.sin(s.at.yaw), [lx, ly, lz] = top; this.smokes.push([s.at.x + lx * c + lz * sn, y + ly, s.at.z - lx * sn + lz * c]); }
    }
    const d = dock(dockLevel(owned), P.dock, level >= 4), to = P.grounds.of("dock")!, [ax, az] = P.grounds.piece("dock")!.at;
    put(aside(d.t.a, ax, az), to[0], 0, to[1], to[2], out);
    this.dockWalls = placeBoxes(d.walls.map(([x0, y0, z0, x1, y1, z1]) => [x0 - ax, y0, z0 - az, x1 - ax, y1, z1 - az]), to[0], 0, to[1], to[2]); boxes.push(...this.dockWalls);
  }
  /** the store buildings that stand, and where */
  private stores() { return this.plan.stores.flatMap((s) => { const at = s.level <= this.level ? this.plan.grounds.of(s.kind) : null; return at ? [{ ...s, at: { x: at[0], z: at[1], yaw: at[2] } }] : []; }); }
  /** how much the stores that stand hold together */
  get cap() { return this.stores().reduce((n, s) => n + HOLD[s.kind], 0); }
  /** a piece's model in its own frame (6 floats a vertex), for build mode's ghost */
  model(id: string, owned: ReadonlySet<string>): number[] {
    const p = /^plot(\d)$/.exec(id), level = estateLevel(owned);
    if (p) return fence(middled(this.plan.plots[+p[1]!]!.r)).t.a;
    if (id === "shed") return shed().t.a;
    if (id === "granary" || id === "cannery") return storehouse(id).t.a;
    if (id !== "dock") return [];
    const [ax, az] = this.plan.grounds.piece("dock")!.at;
    return aside(dock(dockLevel(owned), { ...this.plan.dock, x0: ax }, level >= 4).t.a, ax, az);
  }
  /** the garden plots this level has (in a fixed order, so the garden's save lines up) */
  plots(owned: ReadonlySet<string>) { const level = estateLevel(owned); return this.plan.plots.map((p, i) => ({ ...p, order: i })).filter((p) => p.level <= level && (!p.deed || owned.has(p.deed))); }
  /** the cooking spots this level has (the canning line is a second preserving bench) */
  stations(owned: ReadonlySet<string>) { const level = estateLevel(owned); return this.plan.stations.filter((s) => s.level <= level); }
  /** the islanders' boats moored at your dock at this level */
  boats(owned: ReadonlySet<string>): (BoatSpec & { key: string })[] {
    const level = estateLevel(owned);
    return this.plan.boats.filter((b) => b.level <= level).map((b, i) => ({ b, i, at: this.plan.grounds.carry("dock", b.at.x, b.at.z)! })).map(({ b, i, at }) => ({
      key: `estate-${b.cls}-${i}`, x: at[0], z: at[1], yaw: b.at.yaw + at[2], paint: hex(b.paint), seed: 71 + i * 3,
      rig: b.cls === "skiff" ? "oars" : b.cls === "smack" ? "dinghy" : "sail", scale: b.cls === "skiff" ? 0.92 : b.cls === "smack" ? 1.05 : 1.7,
      decked: b.cls === "cog", crates: b.cls === "cog" ? 4 : 0, owned: false,
    }));
  }
  /** the store building you are in at (x, z), if any */
  storeAt(x: number, z: number) {
    for (const s of this.stores()) {
      const c = Math.cos(s.at.yaw), sn = Math.sin(s.at.yaw), dx = x - s.at.x, dz = z - s.at.z, [hx, hz] = FLOOR[s.kind] as readonly [number, number];
      if (Math.abs(dx * c - dz * sn) < hx && Math.abs(dx * sn + dz * c) < hz) return s.kind;
    }
    return null;
  }
  /** where the store's shelves stand (in the shed), once there is one */
  get shelf() {
    const s = this.stores().find((o) => o.kind === "shed"); if (!s) return null;
    const c = Math.cos(s.at.yaw), sn = Math.sin(s.at.yaw);
    return { x: s.at.x + SHELF.x * c + SHELF.z * sn, y: this.scene.heightAt(s.at.x, s.at.z) + SHELF.y, z: s.at.z - SHELF.x * sn + SHELF.z * c, yaw: s.at.yaw };
  }
  /** under the kitchen's roof */
  inside(x: number, z: number) { return this.roofs.some((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1); }
  /** smoke from the chimneys (more of it the bigger the place) */
  smoke(out: number[], time: number) {
    this.smokes.forEach(([x, y, z], i) => { const t = new Tris(); puffs(t, time * 0.7 + i * 1.3, 5, [0.66, 0.64, 0.62]); for (let j = 0; j < t.a.length; j += 6) t.a[j + 1] = t.a[j + 1]! * 2.2; put(t.a, x, y, z, 0, out); });
  }
}
