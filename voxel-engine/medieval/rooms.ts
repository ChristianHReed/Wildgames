/**
 * What stands in Lakeby's houses: each trade's own fittings along the left wall (the forge, the loom, the inn's kegs),
 * a hearth and a bed in the homes. In the house's own space (its front door to +z), on its floor at 0.2 m; the table,
 * the stair and the lamps are the house's (island/med-kit.ts medHouse).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { cullCovered } from "../farm/structures";
import { PI } from "../island/med-kit";
import { M } from "./kit";
import { board, bunch, hammer, jar, lid, looseParts, plane, roll, tankard, tongs, wool, type Loose } from "./loose";

export type Room = "home" | "smithy" | "bakery" | "inn" | "weaver" | "carpenter" | "herbs";
const F = 0.2, done = (t: Tris, l: Loose[]): Part[] => { cullCovered(t); return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }, ...looseParts(l)]; };
const COAL = hex("#ff7a2a"), COALB = hex("#d9481c"), LEAF = hex("#6f8f4a");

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

type Plan = { seed: number; hx: number; hz: number; floors: number; roof?: string };
/** the smithy's three stands for body armor, each facing into the room */
export const ARMOR_STANDS = (o: { hx: number; hz: number }) => { const ix = o.hx - PI, iz = o.hz - PI; return [{ x: ix - 0.66, z: iz - 0.32, yaw: 0 }, { x: -ix + 0.55, z: iz - 0.32, yaw: 0 }, { x: ix - 0.3, z: -0.97, yaw: Math.PI / 2 }]; };
/** the loose things in a room, in the house's space: what lies on the shelves and hangs on the walls */
export function looseIn(room: Room, o: Plan): Loose[] {
  const r = rng(o.seed * 53), ix = o.hx - PI, iz = o.hz - PI, L = -ix, out: Loose[] = [], add = (what: string, x: number, y: number, z: number, tris: readonly number[], yaw = 0) => out.push({ what, x, y: F + y, z, yaw, tris });
  if (room === "home") {
    for (const z of [-0.2, 0.1, 1.2]) add("mantel-jar", L + 0.24, 1.68, z, jar(z > 1 ? M.red : M.thatchC, 0.06));
    add("lid", L + 0.4, 0.38, iz - 0.08, lid(0.74, 0.49, false), Math.PI);
  } else if (room === "smithy") {
    add("hammer", ix - 0.12, 1.36, 1.07, hammer()); add("tongs", ix - 0.12, 1.36, 1.39, tongs()); add("hammer", ix - 0.12, 1.36, 1.71, hammer());
  } else if (room === "bakery") {
    for (const y of [0.8, 1.3]) for (let z = 0.62; z < iz - 1.15; z += 0.24) add("loaf", ix - 0.17, y, z, roll());
  } else if (room === "inn") {
    for (const z of [-0.3, 0.15, 1.1]) add("tankard", L + 1.5, 1.02, z, tankard());
  } else if (room === "weaver") {
    for (let k = 0; k < 5; k++) add("wool", ix - 0.35 + (k % 2) * 0.2, k > 2 ? 0.2 : 0, iz - 0.4 - k * 0.16, wool());
  } else if (room === "carpenter") {
    add("plane", L + 0.37, 0.95, 0.52, plane());
    for (let k = 0; k < 5; k++) add("plank", ix - 0.34 + (k % 2) * 0.03, 0.02 + k * 0.07, 1.5, board());
  } else {
    for (const y of [0.55, 1.0, 1.45]) for (let z = -0.28; z < 1.45; z += 0.22) add("herb-jar", L + 0.16, y, z, jar([M.red, M.cream, M.thatchC, M.stoneB][Math.floor(r() * 4)]!, 0.05 + Math.floor(r() * 3) * 0.01));
    for (let x = -ix + 0.4; x < ix - 0.3; x += 0.42) add("bunch", x, 2.0, iz - 0.25, bunch(r() < 0.7 ? LEAF : M.cabbage));
  }
  return out;
}
/** a house's fittings; `bare`: without its loose things, which lie there to be used instead (shown.ts) */
export function furnish(room: Room, o: Plan, bare = false): Part[] {
  const t = new Tris(2, true), r = rng(o.seed * 31), ix = o.hx - PI, iz = o.hz - PI, L = -ix;
  if (room === "home") {
    // the hearth: a stone back and a mantel over the fire
    t.box(L, F, -0.35, L + 0.14, F + 1.55, 1.45, M.stone); for (let y = 0; y < 1.4; y += 0.24) for (let z = -0.33; z < 1.2; z += 0.36) t.box(L + 0.14, F + y + 0.01, z, L + 0.155 + r() * 0.015, F + y + 0.22, z + 0.33, [M.stoneA, M.stoneB, M.stoneC][Math.floor(r() * 3)]!);
    t.box(L, F + 1.55, -0.45, L + 0.42, F + 1.68, 1.55, M.oakC);
    if (o.floors === 1) bed(t, ix - 0.5, -iz + 1.02, F, [M.red, M.blue, M.green][o.seed % 3]!);
    // a longhouse has a sleeping end: a plank screen across it, the way through by the front wall
    if (o.roof === "turf" && o.floors === 1) {
      const x = ix - 1.65, z1 = iz - 1.15;
      for (let z = -iz, k = 0; z < z1 - 0.01; z += 0.24, k++) t.box(x - 0.03 - (k % 2) * 0.006, F, z, x + 0.03 + (k % 2) * 0.006, F + 2.1, Math.min(z1, z + 0.23), k % 2 ? M.oakC : M.plankB);
      t.box(x - 0.07, F, z1 - 0.04, x + 0.07, F + 2.3, z1 + 0.08, M.oakB); t.box(x - 0.06, F + 2.1, -iz, x + 0.06, F + 2.24, iz, M.oakB);
    }
    // a chest by the door wall
    t.box(L + 0.05, F, iz - 0.55, L + 0.75, F + 0.38, iz - 0.1, M.oakC);
  } else if (room === "smithy") {
    t.box(L, F, -0.4, L + 0.95, F + 0.75, 1.1, M.stone); t.box(L, F + 0.75, -0.4, L + 0.16, F + 2.0, 1.1, M.stoneB); t.box(L + 0.12, F + 1.6, -0.35, L + 0.8, F + 1.75, 1.05, M.stoneD);
    for (let k = 0; k < 16; k++) t.ellipsoid(L + 0.35 + r() * 0.42, F + 0.77, -0.15 + r() * 0.95, 0.08, 0.05, 0.08, r() * 3, 5, () => (r() < 0.6 ? COAL : r() < 0.5 ? COALB : M.iron));
    const ax = L + 1.55, az = 1.55; // the anvil on its stump
    t.cylinder("y", ax, F + 0.28, az, 0.24, 0.56, 9, M.oakC, M.plank); t.box(ax - 0.09, F + 0.56, az - 0.13, ax + 0.09, F + 0.7, az + 0.13, M.iron); t.box(ax - 0.11, F + 0.7, az - 0.28, ax + 0.11, F + 0.82, az + 0.22, M.iron); t.box(ax - 0.05, F + 0.73, az + 0.22, ax + 0.05, F + 0.8, az + 0.4, M.iron);
    t.box(ix - 0.08, F + 1.3, 0.9, ix + 0.01, F + 1.38, iz - 0.2, M.oak); // the rail for the tools
    // where his arms and armor stand (shown.ts armsAt): a rail either side of the door, two shelves under the window, three stands
    for (const e of [-1, 1]) for (const y of [0.62, 1.5]) t.box(e > 0 ? 0.62 : -1.72, F + y, iz - 0.04, e > 0 ? 1.72 : -0.62, F + y + 0.06, iz, M.oak);
    for (const y of [0.25, 0.8]) t.box(ix - 0.42, F + y - 0.05, -0.56, ix, F + y, 0.72, M.plank); for (const z of [-0.56, 0.67]) t.box(ix - 0.4, F, z, ix - 0.34, F + 0.75, z + 0.05, M.oak);
    for (const s of ARMOR_STANDS(o)) { t.box(s.x - 0.17, F, s.z - 0.17, s.x + 0.17, F + 0.05, s.z + 0.17, M.oakB); t.box(s.x - 0.025, F + 0.05, s.z - 0.025, s.x + 0.025, F + 0.95, s.z + 0.025, M.oak); }
  } else if (room === "bakery") {
    // loaves on two shelves on the right wall
    for (const y of [0.75, 1.25]) { t.box(ix - 0.34, F + y, 0.5, ix, F + y + 0.05, iz - 1.05, M.plank); }
  } else if (room === "inn") {
    // kegs on a rack behind a counter
    t.box(L, F, -0.7, L + 0.62, F + 0.3, 1.7, M.oakB);
    for (let k = 0; k < 4; k++) { const z = -0.42 + k * 0.6; t.cylinder("x", L + 0.32, F + 0.57, z, 0.27, 0.56, 10, M.oakC, M.plank); t.cylinder("x", L + 0.16, F + 0.57, z, 0.28, 0.04, 10, M.iron); t.cylinder("x", L + 0.5, F + 0.57, z, 0.28, 0.04, 10, M.iron); t.cylinder("x", L + 0.64, F + 0.45, z, 0.025, 0.1, 5, M.gold); }
    t.box(L + 1.35, F, -0.6, L + 1.65, F + 0.95, 1.5, M.oakC); t.box(L + 1.28, F + 0.95, -0.68, L + 1.74, F + 1.02, 1.58, M.plank);
    for (const b of innBeds(o.hx, o.hz)) if (b.y < o.floors * 2.9) bed(t, b.x, b.z, b.y, b.y > 4 ? M.blue : M.red);
  } else if (room === "weaver") {
    // an upright loom with a cloth half done
    for (const z of [-0.3, 1.1]) { t.box(L + 0.35, F, z, L + 0.45, F + 1.8, z + 0.1, M.oak); t.box(L + 0.1, F, z, L + 0.8, F + 0.08, z + 0.1, M.oak); }
    for (const y of [0.45, 1.7]) t.cylinder("z", L + 0.4, F + y, 0.45, 0.06, 1.4, 8, M.oakC);
    t.box(L + 0.385, F + 0.48, -0.15, L + 0.415, F + 1.05, 1.05, M.blue); for (const y of [0.6, 0.8]) t.box(L + 0.38, F + y, -0.15, L + 0.42, F + y + 0.06, 1.05, M.gold);
    for (let z = -0.13; z < 1.04; z += 0.06) t.box(L + 0.395, F + 1.05, z, L + 0.405, F + 1.68, z + 0.012, M.cream);
  } else if (room === "carpenter") {
    t.box(L + 0.1, F + 0.78, -0.4, L + 0.8, F + 0.88, 1.5, M.plank); for (const z of [-0.3, 1.3]) for (const x of [0.15, 0.68]) t.box(L + x, F, z, L + x + 0.09, F + 0.78, z + 0.09, M.oak);
    t.box(L + 0.3, F + 0.88, 0, L + 0.5, F + 0.95, 1.2, M.plankB);
    for (let k = 0; k < 9; k++) t.ellipsoid(L + 0.95 + r() * 0.5, F + 0.02, -0.2 + r() * 1.6, 0.06, 0.02, 0.04, r() * 3, 5, () => M.hay);
  } else {
    // herbs: shelves of jars, and bunches drying from a rail
    for (const y of [0.5, 0.95, 1.4]) { t.box(L, F + y, -0.4, L + 0.32, F + y + 0.05, 1.5, M.plank); }
    for (const z of [-0.4, 1.45]) t.box(L, F, z, L + 0.3, F + 1.9, z + 0.05, M.oak);
    t.cylinder("x", 0, F + 2.0, iz - 0.25, 0.02, 2 * ix + 0.03, 5, M.oak);
  }
  return done(t, bare ? [] : looseIn(room, o));
}
