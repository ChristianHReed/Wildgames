/**
 * What stands in Lakeside's houses: each trade's own fittings along the left wall (the forge, the loom, the inn's kegs),
 * a hearth and a bed in the homes. In the house's own space (its front door to +z), on its floor at 0.2 m; the table,
 * the stair and the lamps are the house's (island/med-kit.ts medHouse).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { cullCovered } from "../farm/structures";
import { PI } from "../island/med-kit";
import { M } from "./kit";

export type Room = "home" | "smithy" | "bakery" | "inn" | "weaver" | "carpenter" | "herbs";
const F = 0.2, done = (t: Tris): Part[] => { cullCovered(t); return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }]; };
const COAL = hex("#ff7a2a"), COALB = hex("#d9481c"), LEAF = hex("#6f8f4a"), WOOL = hex("#ece6d6");

/** a bed along z with its head to -z: its middle at (x, z), its floor at y */
export function bed(t: Tris, x: number, z: number, y: number, blanket: readonly [number, number, number]) {
  for (const a of [-0.44, 0.38]) for (const b of [-0.98, 0.92]) t.box(x + a, y, z + b, x + a + 0.06, y + (b < 0 ? 0.85 : 0.55), z + b + 0.06, M.oakB);
  t.box(x - 0.44, y + 0.22, z - 0.96, x + 0.44, y + 0.32, z + 0.96, M.oakC); t.box(x - 0.4, y + 0.42, z - 0.985, x + 0.4, y + 0.8, z - 0.945, M.plank);
  t.box(x - 0.42, y + 0.32, z - 0.93, x + 0.42, y + 0.46, z + 0.93, M.cream); t.box(x - 0.445, y + 0.3, z - 0.35, x + 0.445, y + 0.49, z + 0.945, blanket);
  t.box(x - 0.3, y + 0.46, z - 0.88, x + 0.3, y + 0.56, z - 0.52, M.cloth);
}
/** where the inn's beds stand, on its two upper floors, in the house's space (x, z, the floor's height) */
export const innBeds = (hx: number, hz: number) => [2.9, 5.8].map((y) => ({ x: hx - PI - 0.52, z: hz - PI - 1.05, y }));
/** where a home's pot hangs, the bakery's oven and mill */
export const hearthAt = (hx: number) => ({ x: -(hx - PI) + 0.78, z: 0.55 });
export const ovenAt = (hx: number) => ({ x: -(hx - PI) + 0.95, z: 0.65 });
export const millAt = (hx: number, hz: number) => ({ x: hx - PI - 0.6, z: hz - PI - 0.6 });

export function furnish(room: Room, o: { seed: number; hx: number; hz: number; floors: number }): Part[] {
  const t = new Tris(2, true), r = rng(o.seed * 31), ix = o.hx - PI, iz = o.hz - PI, L = -ix;
  if (room === "home") {
    // the hearth: a stone back and a mantel over the fire
    t.box(L, F, -0.35, L + 0.14, F + 1.55, 1.45, M.stone); for (let y = 0; y < 1.4; y += 0.24) for (let z = -0.33; z < 1.2; z += 0.36) t.box(L + 0.14, F + y + 0.01, z, L + 0.155 + r() * 0.015, F + y + 0.22, z + 0.33, [M.stoneA, M.stoneB, M.stoneC][Math.floor(r() * 3)]!);
    t.box(L, F + 1.55, -0.45, L + 0.42, F + 1.68, 1.55, M.oakC); for (const z of [-0.2, 0.1, 1.2]) t.cylinder("y", L + 0.24, F + 1.77, z, 0.06, 0.18, 7, z > 1 ? M.red : M.thatchC);
    if (o.floors === 1) bed(t, ix - 0.5, -iz + 1.02, F, [M.red, M.blue, M.green][o.seed % 3]!);
    // a chest by the door wall
    t.box(L + 0.05, F, iz - 0.55, L + 0.75, F + 0.38, iz - 0.1, M.oakC); t.box(L + 0.03, F + 0.38, iz - 0.57, L + 0.77, F + 0.47, iz - 0.08, M.oakB);
  } else if (room === "smithy") {
    t.box(L, F, -0.4, L + 0.95, F + 0.75, 1.1, M.stone); t.box(L, F + 0.75, -0.4, L + 0.16, F + 2.0, 1.1, M.stoneB); t.box(L + 0.12, F + 1.6, -0.35, L + 0.8, F + 1.75, 1.05, M.stoneD);
    for (let k = 0; k < 16; k++) t.ellipsoid(L + 0.35 + r() * 0.42, F + 0.77, -0.15 + r() * 0.95, 0.08, 0.05, 0.08, r() * 3, 5, () => (r() < 0.6 ? COAL : r() < 0.5 ? COALB : M.iron));
    const ax = L + 1.55, az = 1.55; // the anvil on its stump
    t.cylinder("y", ax, F + 0.28, az, 0.24, 0.56, 9, M.oakC, M.plank); t.box(ax - 0.09, F + 0.56, az - 0.13, ax + 0.09, F + 0.7, az + 0.13, M.iron); t.box(ax - 0.11, F + 0.7, az - 0.28, ax + 0.11, F + 0.82, az + 0.22, M.iron); t.box(ax - 0.05, F + 0.73, az + 0.22, ax + 0.05, F + 0.8, az + 0.4, M.iron);
    t.box(ix - 0.08, F + 1.3, 0.9, ix - 0.02, F + 1.38, iz - 0.2, M.oak); for (let k = 0; k < 3; k++) t.box(ix - 0.12, F + 0.85, 1.05 + k * 0.32, ix - 0.08, F + 1.42, 1.09 + k * 0.32, k % 2 ? M.plank : M.iron); // tongs and hammers on the wall
  } else if (room === "bakery") {
    // loaves on two shelves on the right wall
    for (const y of [0.75, 1.25]) { t.box(ix - 0.34, F + y, 0.5, ix, F + y + 0.05, iz - 1.05, M.plank); for (let z = 0.62; z < iz - 1.15; z += 0.24) t.ellipsoid(ix - 0.17, F + y + 0.11, z, 0.13, 0.08, 0.1, r(), 7, () => M.bread); }
  } else if (room === "inn") {
    // kegs on a rack behind a counter
    t.box(L, F, -0.7, L + 0.62, F + 0.3, 1.7, M.oakB);
    for (let k = 0; k < 4; k++) { const z = -0.42 + k * 0.6; t.cylinder("x", L + 0.32, F + 0.57, z, 0.27, 0.56, 10, M.oakC, M.plank); t.cylinder("x", L + 0.16, F + 0.57, z, 0.28, 0.04, 10, M.iron); t.cylinder("x", L + 0.5, F + 0.57, z, 0.28, 0.04, 10, M.iron); t.cylinder("x", L + 0.64, F + 0.45, z, 0.025, 0.1, 5, M.gold); }
    t.box(L + 1.35, F, -0.6, L + 1.65, F + 0.95, 1.5, M.oakC); t.box(L + 1.28, F + 0.95, -0.68, L + 1.74, F + 1.02, 1.58, M.plank);
    for (const z of [-0.3, 0.15, 1.1]) t.cylinder("y", L + 1.5, F + 1.09, z, 0.055, 0.14, 7, M.oak);
    for (const b of innBeds(o.hx, o.hz)) if (b.y < o.floors * 2.9) bed(t, b.x, b.z, b.y, b.y > 4 ? M.blue : M.red);
  } else if (room === "weaver") {
    // an upright loom with a cloth half done
    for (const z of [-0.3, 1.1]) { t.box(L + 0.35, F, z, L + 0.45, F + 1.8, z + 0.1, M.oak); t.box(L + 0.1, F, z, L + 0.8, F + 0.08, z + 0.1, M.oak); }
    for (const y of [0.45, 1.7]) t.cylinder("z", L + 0.4, F + y, 0.45, 0.06, 1.4, 8, M.oakC);
    t.box(L + 0.385, F + 0.48, -0.15, L + 0.415, F + 1.05, 1.05, M.blue); for (const y of [0.6, 0.8]) t.box(L + 0.38, F + y, -0.15, L + 0.42, F + y + 0.06, 1.05, M.gold);
    for (let z = -0.13; z < 1.04; z += 0.06) t.box(L + 0.395, F + 1.05, z, L + 0.405, F + 1.68, z + 0.012, M.cream);
    for (let k = 0; k < 5; k++) t.ellipsoid(ix - 0.35 + (k % 2) * 0.2, F + 0.14 + (k > 2 ? 0.2 : 0), iz - 0.4 - k * 0.16, 0.17, 0.14, 0.17, r() * 3, 7, () => WOOL);
  } else if (room === "carpenter") {
    t.box(L + 0.1, F + 0.78, -0.4, L + 0.8, F + 0.88, 1.5, M.plank); for (const z of [-0.3, 1.3]) for (const x of [0.15, 0.68]) t.box(L + x, F, z, L + x + 0.09, F + 0.78, z + 0.09, M.oak);
    t.box(L + 0.3, F + 0.88, 0, L + 0.5, F + 0.95, 1.2, M.plankB); t.box(L + 0.33, F + 0.95, 0.4, L + 0.41, F + 1.03, 0.65, M.oakC);
    for (let k = 0; k < 9; k++) t.ellipsoid(L + 0.95 + r() * 0.5, F + 0.02, -0.2 + r() * 1.6, 0.06, 0.02, 0.04, r() * 3, 5, () => M.hay);
    for (let k = 0; k < 5; k++) t.box(ix - 0.5 + (k % 2) * 0.03, F + 0.02 + k * 0.07, 0.8, ix - 0.18 + (k % 2) * 0.03, F + 0.08 + k * 0.07, iz - 0.1, k % 2 ? M.plank : M.plankB);
  } else {
    // herbs: shelves of jars, and bunches drying from a rail
    for (const y of [0.5, 0.95, 1.4]) { t.box(L, F + y, -0.4, L + 0.32, F + y + 0.05, 1.5, M.plank); for (let z = -0.28; z < 1.45; z += 0.22) t.cylinder("y", L + 0.16, F + y + 0.14, z, 0.05 + r() * 0.025, 0.18, 7, [M.red, M.cream, M.thatchC, M.stoneB][Math.floor(r() * 4)]!, M.oakB); }
    for (const z of [-0.4, 1.45]) t.box(L, F, z, L + 0.3, F + 1.9, z + 0.05, M.oak);
    t.cylinder("x", 0, F + 2.0, iz - 0.25, 0.02, 2 * ix - 0.1, 5, M.oak); for (let x = -ix + 0.4; x < ix - 0.3; x += 0.42) t.cone(x, F + 1.68, iz - 0.25, 0.1, 0.32, 6, r() < 0.7 ? LEAF : M.cabbage);
  }
  return done(t);
}
