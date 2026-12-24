/**
 * What stands in the workshops of Millford and the castle's rooms, as rooms.ts does for Lakeside: each trade's own
 * fittings along the left wall (the vats, the kiln, the mill's stones), in the house's own space (its front door to +z),
 * on its floor at 0.2 m. The table, the stair and the lamps are the house's (island/med-kit.ts medHouse).
 *
 * Only what is fixed is here. Whatever can be picked up, bought or used is a list of its own (goods.ts).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { glow } from "../farm/fittings";
import { cullCovered } from "../farm/structures";
import { PI } from "../island/med-kit";
import { M, pick } from "./kit";
import { bed, furnish, type Room } from "./rooms";

export type Shop = "brewery" | "potter" | "chandler" | "butcher" | "tanner" | "guild" | "mill" | "kitchen" | "barracks" | "armoury" | "keep" | "salter" | "cooper" | "sailmaker" | "fishmonger";
export type AnyRoom = Room | Shop;
type Size = { seed: number; hx: number; hz: number; floors: number };
const F = 0.2, FIRE = glow(hex("#ff8a34")), FIREB = glow(hex("#ffc25a")), BRICK = [hex("#9a5a42"), hex("#8a4e3a"), hex("#a8664c")] as const;
export const COPPER = hex("#b8703e"), BREW = hex("#a8722e"), TAN = hex("#5c3b22"), WAX = hex("#ead9a4"), CLAY = hex("#b5714a"), BRINE = hex("#a9c4c2"), HIDE = hex("#a97c52"), IRON = hex("#56585c"), STEEL = hex("#a9b0b6");

/** where you work in each room (its own space) */
export const benchOf = (room: AnyRoom, hx: number): { x: number; z: number } => (room === "mill" ? { x: -(hx - PI) + 1.9, z: 0.6 } : room === "kitchen" ? { x: -(hx - PI) + 1.25, z: 0.5 } : { x: -(hx - PI) + 1.3, z: 0.6 });
/** the kitchen's fire and its oven; the mill's stones; the barracks' beds: [x, z, the floor's height] */
export const kitchenPot = (hx: number) => ({ x: -(hx - PI) + 0.85, z: 0.2 }), kitchenOven = (hx: number) => ({ x: -(hx - PI) + 1.0, z: 1.75 }), stonesAt = (hx: number) => ({ x: -(hx - PI) + 1.0, z: 0.5 });
/** in the keep: where the beds stand (on its second and fourth storeys), and the chess table (on its third) */
export const keepBed = (hx: number, hz: number) => ({ x: hx - PI - 0.6, z: hz - PI - 1.1 }), CHESS = (hx: number) => ({ x: hx - PI - 1.5, z: 2.6 });
export const barrackBeds = (hx: number, hz: number) => { const ix = hx - PI, iz = hz - PI, l: { x: number; z: number; y: number }[] = []; for (const x of [ix - 0.55, ix - 2.0]) for (const z of [iz - 1.05]) l.push({ x, z, y: 2.9 }); return l; };

/** courses of brick over a box's face to the room (+x) */
function bricks(t: Tris, x: number, z0: number, z1: number, y0: number, y1: number, r: () => number) {
  for (let y = y0, k = 0; y < y1 - 0.05; y += 0.11, k++) for (let z = z0 - (k % 2) * 0.13; z < z1; z += 0.27) { const a = Math.max(z0, z), b = Math.min(z1, z + 0.255); if (b - a > 0.05) t.box(x, y + 0.008, a, x + 0.012 + r() * 0.01, y + 0.1, b, pick(r, BRICK)); }
}
/** an upright tub of staves with hoops, filled to near its rim */
function vat(t: Tris, x: number, y: number, z: number, R: number, h: number, fill: readonly [number, number, number]) {
  t.cylinder("y", x, y + h / 2, z, R, h, 14, M.oakC, M.plank); for (const q of [0.18, 0.78]) t.cylinder("y", x, y + h * q, z, R + 0.018, 0.05, 14, M.iron); t.cylinder("y", x, y + h + 0.004, z, R - 0.05, 0.008, 14, fill);
}
/** a counter to serve over: boards on a panelled front, along z */
function counter(t: Tris, x: number, z0: number, z1: number) { t.box(x - 0.16, F, z0 + 0.06, x + 0.16, F + 0.92, z1 - 0.06, M.oakC); for (let z = z0 + 0.12; z < z1 - 0.3; z += 0.42) t.box(x + 0.16, F + 0.14, z, x + 0.175, F + 0.78, z + 0.32, M.oakB); t.box(x - 0.24, F + 0.92, z0, x + 0.24, F + 0.98, z1, M.plank); }
/** shelves on the right wall, for goods.ts to fill: their tops */
export const SHELVES = [0.6, 1.1, 1.6];
function shelves(t: Tris, ix: number, z0: number, z1: number) { for (const y of SHELVES) t.box(ix - 0.36, F + y - 0.05, z0, ix, F + y, z1, M.plank); for (const z of [z0, z1 - 0.06]) t.box(ix - 0.34, F, z, ix - 0.28, F + 1.75, z + 0.06, M.oak); }

export function fitOut(room: AnyRoom, o: Size): Part[] {
  if (room === "home" || room === "smithy" || room === "bakery" || room === "inn" || room === "weaver" || room === "carpenter" || room === "herbs") return furnish(room, o, true);
  const t = new Tris(2, true), r = rng(o.seed * 37), ix = o.hx - PI, iz = o.hz - PI, L = -ix;
  if (room === "brewery") {
    t.box(L, F, -0.5, L + 1.05, F + 0.55, 0.6, M.stone); bricks(t, L + 1.05, -0.5, 0.6, F, F + 0.55, r); t.box(L + 1.04, F + 0.06, -0.15, L + 1.07, F + 0.4, 0.25, M.dark); for (let k = 0; k < 4; k++) t.cone(L + 1.02, F + 0.08, -0.08 + k * 0.09, 0.05, 0.2 + (k % 2) * 0.08, 5, k % 2 ? FIRE : FIREB);
    t.cylinder("y", L + 0.53, F + 0.85, 0.05, 0.46, 0.6, 16, COPPER, COPPER); t.cylinder("y", L + 0.53, F + 1.13, 0.05, 0.49, 0.05, 16, COPPER); t.cylinder("y", L + 0.53, F + 1.157, 0.05, 0.42, 0.008, 16, BREW);
    vat(t, L + 0.6, F, 1.25, 0.48, 0.95, BREW); if (iz > 2.2) vat(t, L + 1.72, F, 1.55, 0.42, 0.85, BREW);
    t.box(ix - 0.62, F, 0.3, ix, F + 0.24, iz - 0.1, M.oakB);
  } else if (room === "potter") {
    // the kiln: a dome of bricks with its fire mouth to the room
    t.box(L, F, -0.45, L + 1.1, F + 0.4, 0.95, M.stoneB); for (let k = 0; k < 7; k++) { const a = k / 7, R = 0.56 * Math.cos(a * 1.25); t.cylinder("y", L + 0.56, F + 0.47 + k * 0.14, 0.25, R, 0.142, 14, BRICK[k % 3]!); } t.cylinder("y", L + 0.56, F + 1.75, 0.25, 0.14, 0.75, 9, BRICK[1]);
    t.box(L + 1.02, F + 0.42, 0.02, L + 1.13, F + 0.78, 0.48, M.dark); for (let k = 0; k < 4; k++) t.cone(L + 1.1, F + 0.42, 0.1 + k * 0.1, 0.05, 0.2 + (k % 2) * 0.1, 5, k % 2 ? FIRE : FIREB);
    // the kick wheel, a lump of clay on it, and the potter's stool
    const x = L + 0.75, z = 1.6; t.cylinder("y", x, F + 0.12, z, 0.38, 0.09, 14, M.oakC, M.plank); t.cylinder("y", x, F + 0.42, z, 0.04, 0.6, 6, M.iron); t.cylinder("y", x, F + 0.74, z, 0.24, 0.05, 14, M.plank); t.ellipsoid(x, F + 0.83, z, 0.11, 0.09, 0.11, 0, 9, () => CLAY);
    shelves(t, ix, 0.35, iz - 0.15);
  } else if (room === "chandler") {
    t.box(L, F, -0.3, L + 0.9, F + 0.45, 0.6, M.stone); bricks(t, L + 0.9, -0.3, 0.6, F, F + 0.45, r); t.cylinder("y", L + 0.45, F + 0.68, 0.15, 0.36, 0.45, 14, IRON); t.cylinder("y", L + 0.45, F + 0.905, 0.15, 0.31, 0.01, 14, WAX);
    t.box(L + 0.89, F + 0.05, 0, L + 0.91, F + 0.3, 0.32, M.dark); for (let k = 0; k < 3; k++) t.cone(L + 0.88, F + 0.06, 0.07 + k * 0.09, 0.045, 0.2, 5, FIRE);
    // the dipping frame: rods with candles hanging in rows
    for (const z of [0.95, 1.9]) t.box(L + 0.3, F, z, L + 0.38, F + 1.5, z + 0.08, M.oak); for (const x of [0.12, 0.5]) t.box(L + x, F + 1.4, 0.95, L + x + 0.05, F + 1.45, 1.98, M.plank); t.box(L + 0.1, F + 1.36, 0.97, L + 0.6, F + 1.4, 1.01, M.oak); t.box(L + 0.1, F + 1.36, 1.92, L + 0.6, F + 1.4, 1.96, M.oak);
    shelves(t, ix, 0.35, iz - 0.15);
  } else if (room === "butcher") {
    counter(t, L + 1.5, -0.4, 1.6); t.cylinder("y", L + 0.5, F + 0.36, 0.4, 0.36, 0.72, 12, M.oakC, M.plankB);
    t.box(L + 0.02, F + 1.95, -0.4, L + 0.08, F + 2.02, 1.7, M.oak); for (let z = -0.25; z < 1.6; z += 0.42) t.box(L + 0.08, F + 1.8, z, L + 0.2, F + 1.83, z + 0.015, M.iron); // the rail of hooks
    t.box(ix - 0.75, F, 0.5, ix - 0.05, F + 0.55, iz - 0.3, M.oakC); t.box(ix - 0.7, F + 0.55, 0.55, ix - 0.1, F + 0.565, iz - 0.35, M.cream); // the salting trough
  } else if (room === "tanner") {
    vat(t, L + 0.62, F, -0.1, 0.55, 0.62, TAN); vat(t, L + 0.62, F, 1.15, 0.55, 0.62, TAN);
    // a hide laced in a frame, and the beam it is scraped over
    for (const z of [0.35, iz - 0.35]) t.box(ix - 0.16, F, z, ix - 0.08, F + 1.9, z + 0.08, M.oak); for (const y of [0.25, 1.8]) t.box(ix - 0.16, F + y, 0.35, ix - 0.08, F + y + 0.08, iz - 0.27, M.oak); t.box(ix - 0.135, F + 0.5, 0.62, ix - 0.115, F + 1.62, iz - 0.52, HIDE); for (let z = 0.7; z < iz - 0.5; z += 0.25) for (const y of [0.33, 1.62]) t.box(ix - 0.13, F + y, z, ix - 0.12, F + y + 0.18, z + 0.012, M.rope);
    t.obox([L + 2.0, F + 0.5, 1.6], [0.8, 0.6, 0], [-0.6, 0.8, 0], [0, 0, 1], [0.6, 0.05, 0.2], M.plankB); t.box(L + 2.35, F, 1.45, L + 2.43, F + 0.75, 1.75, M.oak);
  } else if (room === "guild") {
    counter(t, L + 1.45, -0.5, 1.9);
    for (const y of [0.5, 1.0, 1.5]) { t.box(L, F + y, -0.5, L + 0.34, F + y + 0.05, 1.8, M.plank); for (let z = -0.42; z < 1.7;) { const w = 0.05 + r() * 0.05, h = 0.26 + r() * 0.12; if (r() < 0.85) t.box(L + 0.05, F + y + 0.05, z, L + 0.28, F + y + 0.05 + h, z + w, pick(r, [M.red, M.blue, M.green, M.oakC, M.gold])); z += w + 0.012; } }
    t.box(ix - 0.7, F, 1.2, ix - 0.05, F + 0.55, 2.2, M.oakC); for (const z of [1.3, 1.65, 2.0]) t.box(ix - 0.72, F, z, ix - 0.03, F + 0.57, z + 0.07, M.iron); t.box(ix - 0.73, F + 0.3, 1.62, ix - 0.71, F + 0.42, 1.76, M.gold);
    t.box(ix - 0.02, F + 0.9, -0.9, ix, F + 2.3, 0.1, M.blue); t.box(ix - 0.03, F + 1.4, -0.6, ix - 0.015, F + 1.75, -0.2, M.gold); // the guild's cloth
  } else if (room === "mill") {
    const p = stonesAt(o.hx); // the stones in their wooden tun, the hopper over them, and the spout down to a sack
    t.box(L, F, p.z - 0.95, L + 1.95, F + 0.35, p.z + 0.95, M.oakC); for (let k = 0; k < 9; k++) t.box(L, F + 0.35, p.z - 0.95 + k * 0.211, L + 1.95, F + 0.38, p.z - 0.945 + k * 0.211 + 0.2, k % 2 ? M.plank : M.plankB);
    t.cylinder("y", p.x, F + 0.56, p.z, 0.72, 0.36, 18, M.plankB, M.stoneC); t.cylinder("y", p.x, F + 0.8, p.z, 0.62, 0.12, 18, M.stoneA, M.stoneC); t.cylinder("y", p.x, F + 0.87, p.z, 0.1, 0.05, 8, M.dark);
    for (const [a, b] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]] as const) t.box(p.x + a - 0.04, F + 0.38, p.z + b - 0.04, p.x + a + 0.04, F + 1.5, p.z + b + 0.04, M.oak);
    for (let k = 0; k < 4; k++) { const w = 0.16 + k * 0.13, y = F + 1.05 + k * 0.13; t.box(p.x - w, y, p.z - w, p.x + w, y + 0.13, p.z + w, k % 2 ? M.plank : M.plankB); } t.box(p.x - 0.46, F + 1.56, p.z - 0.46, p.x + 0.46, F + 1.58, p.z + 0.46, M.hay);
    t.cylinder("y", p.x, F + 2.1, p.z, 0.07, 1.1, 8, M.oak);
    for (let k = 0; k < 5; k++) t.box(ix - 0.62 + (k % 2) * 0.04, F + (k > 2 ? 0.34 : 0), 0.5 + (k % 3) * 0.5, ix - 0.14 + (k % 2) * 0.04, F + 0.34 + (k > 2 ? 0.34 : 0), 0.92 + (k % 3) * 0.5, M.sack);
  } else if (room === "salter") { // two lead pans over a long fire, and the drained salt in baskets
    t.box(L, F, -0.6, L + 1.2, F + 0.5, 1.7, M.stone); bricks(t, L + 1.2, -0.6, 1.7, F, F + 0.5, r); for (const z of [-0.05, 1.1]) { t.box(L + 1.19, F + 0.05, z - 0.18, L + 1.22, F + 0.36, z + 0.18, M.dark); for (let k = 0; k < 3; k++) t.cone(L + 1.17, F + 0.06, z - 0.1 + k * 0.1, 0.05, 0.2 + (k % 2) * 0.08, 5, k % 2 ? FIRE : FIREB); t.box(L + 0.1, F + 0.5, z - 0.5, L + 1.1, F + 0.68, z + 0.5, IRON); t.box(L + 0.14, F + 0.68, z - 0.46, L + 1.06, F + 0.685, z + 0.46, BRINE); }
    shelves(t, ix, 0.35, iz - 0.15);
  } else if (room === "cooper") { // a cask half raised in its hoop, the shaving horse, and staves against the wall
    const x = L + 0.75, z = 0.5; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; if (k % 5 !== 4) t.obox([x + Math.cos(a) * 0.34, F + 0.42, z + Math.sin(a) * 0.34], [Math.cos(a) * 0.12, 0.99, Math.sin(a) * 0.12], [-Math.sin(a), 0, Math.cos(a)], [Math.cos(a), -0.12, Math.sin(a)], [0.42, 0.085, 0.02], k % 2 ? M.plank : M.plankB); } t.cylinder("y", x, F + 0.2, z, 0.37, 0.05, 14, IRON);
    t.box(L + 0.4, F + 0.42, 1.55, L + 1.7, F + 0.5, 1.85, M.plank); for (const q of [0.5, 1.6]) for (const e of [1.58, 1.8]) t.box(L + q, F, e, L + q + 0.06, F + 0.42, e + 0.05, M.oak);
    for (let k = 0; k < 7; k++) t.obox([L + 0.12, F + 0.62, -0.75 + k * 0.11], [0.12, 0.99, 0], [0, 0, 1], [0.99, -0.12, 0], [0.6, 0.045, 0.015], k % 2 ? M.plankB : M.oakC);
  } else if (room === "sailmaker") { // the long bench with a sail across it, and rolls of canvas
    t.box(L + 0.35, F + 0.62, -0.6, L + 1.25, F + 0.7, iz - 0.35, M.plank); for (const q of [L + 0.4, L + 1.14]) for (const z of [-0.55, iz - 0.45]) t.box(q, F, z, q + 0.07, F + 0.62, z + 0.07, M.oak);
    t.box(L + 0.3, F + 0.7, -0.3, L + 1.32, F + 0.72, iz - 0.7, M.cream); t.box(L + 1.3, F + 0.25, -0.3, L + 1.33, F + 0.72, iz - 0.7, M.cream); for (let z = 0; z < iz - 0.8; z += 0.5) t.box(L + 0.3, F + 0.72, z, L + 1.32, F + 0.725, z + 0.03, M.rope);
    shelves(t, ix, 0.35, iz - 0.15);
  } else if (room === "fishmonger") { // a counter, the gutting trough, and fish on lines under the beams
    counter(t, L + 1.5, -0.4, 1.6); t.box(L + 0.1, F, -0.2, L + 0.8, F + 0.55, 1.1, M.oakC); t.box(L + 0.16, F + 0.55, -0.14, L + 0.74, F + 0.56, 1.04, BRINE);
    t.box(ix - 0.5, F + 1.95, 0.4, ix - 0.46, F + 1.99, iz - 0.1, M.oak); t.box(ix - 0.75, F, 0.5, ix - 0.05, F + 0.55, iz - 0.3, M.oakC); t.box(ix - 0.7, F + 0.55, 0.55, ix - 0.1, F + 0.565, iz - 0.35, M.cream);
  } else if (room === "kitchen") {
    const p = kitchenPot(o.hx), q = kitchenOven(o.hx);
    t.box(L, F, -0.75, L + 0.75, F + 0.14, 1.05, M.stoneB); t.box(L, F, -0.95, L + 0.8, F + 1.6, -0.7, M.stoneC); t.box(L, F, 1.05, L + 0.8, F + 1.6, 1.2, M.stoneC); t.box(L, F + 1.6, -1.0, L + 0.9, F + 1.82, 1.25, M.stoneC); t.box(L, F + 1.82, -0.8, L + 0.6, F + 2.6, 1.05, M.stone);
    for (let k = 0; k < 4; k++) t.cylinder("z", L + 0.3 + (k % 2) * 0.16, F + 0.2 + (k > 1 ? 0.12 : 0), p.z - 0.05, 0.07, 1.0, 6, M.oakB); for (let k = 0; k < 7; k++) t.cone(L + 0.36 + (k % 2) * 0.1, F + 0.24, p.z - 0.45 + k * 0.14, 0.08, 0.3 + (k % 3) * 0.1, 5, k % 2 ? FIRE : FIREB);
    t.cylinder("y", L + 0.4, F + 0.82, p.z - 0.4, 0.21, 0.3, 12, M.iron, BREW); t.box(L + 0.39, F + 0.95, p.z - 0.41, L + 0.41, F + 1.6, p.z - 0.39, M.iron); t.cylinder("z", L + 0.4, F + 0.75, p.z + 0.4, 0.015, 0.9, 5, M.iron);
    t.box(L, F, q.z - 0.55, L + 0.85, F + 0.9, q.z + 0.45, M.stone); t.cylinder("z", L + 0.42, F + 0.9, q.z - 0.05, 0.42, 0.98, 14, BRICK[0], BRICK[1]); t.box(L + 0.84, F + 0.86, q.z - 0.28, L + 0.87, F + 1.18, q.z + 0.18, M.dark);
    shelves(t, ix, 0.35, iz - 0.2);
  } else if (room === "barracks") {
    for (const b of barrackBeds(o.hx, o.hz)) if (b.y < o.floors * 2.9) bed(t, b.x, b.z, b.y, M.blue);
   
    t.box(ix - 0.12, F + 0.9, 0.4, ix - 0.05, F + 1.0, iz - 0.2, M.oak); t.box(ix - 0.2, F, 0.4, ix - 0.02, F + 0.1, iz - 0.2, M.oak); // a rack for spears
  } else if (room === "armoury") {
    t.box(L + 0.02, F + 0.9, -0.5, L + 0.1, F + 1.0, iz - 0.2, M.oak); t.box(L + 0.02, F + 1.6, -0.5, L + 0.1, F + 1.7, iz - 0.2, M.oak); t.box(L, F, -0.5, L + 0.2, F + 0.1, iz - 0.2, M.oak); // racks on both walls
    t.box(ix - 0.1, F + 0.9, 0.35, ix - 0.02, F + 1.0, iz - 0.2, M.oak); t.box(ix - 0.1, F + 1.6, 0.35, ix - 0.02, F + 1.7, iz - 0.2, M.oak);
    t.box(-0.6, F, iz - 0.62, 0.35 - 0.6, F + 0.5, iz - 0.1, M.oakC);
  }
  if (room === "keep") { // a room to a storey, in the corner the stairs leave free: the steward's desk, a guest's bed, the chess table, the lord's own bed
    t.box(ix - 2.6, F + 0.7, 0.9, ix - 1.2, F + 0.77, 1.6, M.plank); for (const x of [ix - 2.55, ix - 1.32]) for (const z of [0.94, 1.48]) t.box(x, F, z, x + 0.08, F + 0.7, z + 0.08, M.oak);
    t.box(ix - 0.6, F, 0.2, ix - 0.05, F + 0.5, 1.1, M.oakC); for (const z of [0.3, 0.9]) t.box(ix - 0.62, F, z, ix - 0.03, F + 0.52, z + 0.06, M.iron);
    for (const [y, c] of [[2.9, M.green], [8.7, M.blue]] as const) { const b = keepBed(o.hx, o.hz); bed(t, b.x, b.z, y, c); t.box(ix - 0.6, y, -0.6, ix - 0.05, y + 0.42, 0.3, M.oakC); }
    const q = CHESS(o.hx); t.box(q.x - 0.4, 5.8 + 0.66, q.z - 0.4, q.x + 0.4, 5.8 + 0.72, q.z + 0.4, M.oak); t.box(q.x - 0.06, 5.8, q.z - 0.06, q.x + 0.06, 5.8 + 0.66, q.z + 0.06, M.oakB); t.box(q.x - 0.25, 5.8, q.z - 0.25, q.x + 0.25, 5.8 + 0.05, q.z + 0.25, M.oakB);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) t.box(q.x - 0.28 + i * 0.07, 6.52, q.z - 0.28 + j * 0.07, q.x - 0.21 + i * 0.07, 6.53, q.z - 0.21 + j * 0.07, (i + j) % 2 ? M.cream : M.dark);
    for (const e of [-1, 1]) { t.cylinder("y", q.x + e * 0.72, 6.02, q.z, 0.18, 0.44, 9, M.oakC, M.blue); }
    for (const [y, c] of [[2.9, M.red], [5.8, M.blue], [8.7, M.gold]] as const) t.box(-1.4, y + 0.004, 0.4, 1.4, y + 0.012, 2.4, c); // a rug to each
  }
  cullCovered(t); return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}
