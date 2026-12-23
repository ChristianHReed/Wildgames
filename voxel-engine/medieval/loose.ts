/**
 * The loose things of the realm's rooms, stalls and racks: loaves, cabbages, bolts of cloth, jars, the smith's tools.
 * Each is a model of its own about its own origin, and a place in the space of what it lies on, so it can be drawn as
 * part of a still model (`looseParts`) or lie there to be taken, bought and used (shown.ts, game/shown.ts).
 */
import { Tris, hex, type Part } from "../farm/farm-scene";
import { M } from "./kit";

type RGB = readonly [number, number, number];
/** `what` it is (shown.ts WHAT), where it lies, and its model (6 floats a vertex, standing on or hanging at its origin) */
export type Loose = { what: string; x: number; y: number; z: number; yaw?: number; tris: readonly number[] };

const kept = new Map<string, readonly number[]>();
/** a model made once */
const once = (key: string, make: (t: Tris) => void) => { let a = kept.get(key); if (!a) { const t = new Tris(); make(t); kept.set(key, (a = t.a)); } return a; };
export const loaf = () => once("loaf", (t) => t.ellipsoid(0, 0.08, 0, 0.13, 0.1, 0.17, 0, 7, () => M.bread));
export const roll = () => once("roll", (t) => t.ellipsoid(0, 0.06, 0, 0.13, 0.08, 0.1, 0.3, 7, () => M.bread));
export const apple = (green: boolean) => once(`apple${green}`, (t) => t.ellipsoid(0, 0.045, 0, 0.055, 0.045, 0.055, 0, 6, () => (green ? M.green : M.apple)));
export const cabbage = () => once("cabbage", (t) => t.ellipsoid(0, 0.08, 0, 0.12, 0.09, 0.12, 0, 7, () => M.cabbage));
export const bolt = (c: RGB) => once(`bolt${c.join()}`, (t) => t.cylinder("z", 0, 0.1, 0, 0.1, 0.7, 8, c, M.cream));
export const fish = () => once("fish", (t) => { t.ellipsoid(0, 0.03, 0, 0.17, 0.03, 0.05, 0, 7, () => M.slateC); t.quad([0.15, 0.03, 0], [0.23, 0.03, -0.05], [0.21, 0.03, 0], [0.23, 0.03, 0.05], M.slateB); });
export const jar = (c: RGB, R: number, h = 0.18) => once(`jar${c.join()}:${R}:${h}`, (t) => { t.cylinder("y", 0, h / 2, 0, R, h, 7, c, M.oakB); });
export const bunch = (c: RGB) => once(`bunch${c.join()}`, (t) => t.cone(0, -0.32, 0, 0.1, 0.32, 6, c));
export const wool = () => once("wool", (t) => t.ellipsoid(0, 0.14, 0, 0.17, 0.14, 0.17, 0, 7, () => hex("#ece6d6")));
export const board = () => once("board", (t) => t.box(-0.16, 0, -0.72, 0.16, 0.06, 0.72, M.plank));
export const tankard = () => once("tankard", (t) => { t.cylinder("y", 0, 0.07, 0, 0.055, 0.14, 7, M.oak); t.box(0.05, 0.03, -0.01, 0.09, 0.11, 0.01, M.iron); });
/** the smith's tools hang from their hooks (the wall behind them, to +x) */
export const hammer = () => once("hammer", (t) => { t.box(-0.02, -0.42, -0.02, 0.02, 0.06, 0.02, M.plank); t.box(-0.045, -0.02, -0.1, 0.045, 0.07, 0.1, M.iron); });
export const tongs = () => once("tongs", (t) => { for (const e of [-1, 1]) t.obox([0, -0.26, e * 0.035], [0, 0.99, e * 0.14], [1, 0, 0], [0, -e * 0.14, 0.99], [0.3, 0.012, 0.014], M.iron); t.box(-0.02, -0.12, -0.03, 0.02, -0.06, 0.03, M.slateD); });
export const plane = () => once("plane", (t) => { t.box(-0.04, 0, -0.13, 0.04, 0.07, 0.13, M.oakC); t.box(-0.015, 0.07, -0.09, 0.015, 0.13, -0.05, M.oakB); t.obox([0, 0.09, 0.03], [1, 0, 0], [0, 0.8, 0.6], [0, -0.6, 0.8], [0.025, 0.06, 0.006], M.iron); });
/** a spear standing on its butt */
export const spear = () => once("spear", (t) => { t.cylinder("y", 0, 1.1, 0, 0.02, 2.2, 5, M.plank); t.cone(0, 2.05, 0, 0.05, 0.26, 4, M.stoneC); });
/** a chest's lid, its hinge at the origin along x and the lid toward +z; `open`: thrown back */
export const lid = (w: number, d: number, open: boolean) => once(`lid${w}:${d}:${open}`, (t) => { const a = open ? 1.9 : 0, c = Math.cos(a), s = Math.sin(a); t.obox([0, 0.045 * c + (d / 2) * s, (d / 2) * c - 0.045 * s], [1, 0, 0], [0, c, -s], [0, s, c], [w / 2, 0.045, d / 2], M.oakB); });
/** a stook: sheaves stood together to dry */
export const stook = () => once("stook", (t) => { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2, x = Math.cos(a) * 0.24, z = Math.sin(a) * 0.24; t.cone(x, 0, z, 0.2, 0.95, 6, k % 2 ? M.hay : M.thatchA); t.ellipsoid(x * 0.55, 0.95, z * 0.55, 0.13, 0.15, 0.13, a, 6, () => M.thatchB); } });
/** a plough on its beam, heading +z */
export const plough = () => once("plough", (t) => {
  t.obox([0, 0.42, 0.55], [0, 0.12, 0.993], [1, 0, 0], [0, 0.993, -0.12], [1.15, 0.05, 0.05], M.oak);
  for (const e of [-1, 1]) { t.obox([e * 0.18, 0.62, -0.75], [e * 0.2, 0.55, -0.81], [1, 0, 0], [0, 0.81, 0.55], [0.55, 0.03, 0.03], M.oakC); }
  t.obox([0.08, 0.17, 0.1], [0, 0.25, 0.968], [0.35, 0.9, -0.23], [0.93, -0.35, 0.09], [0.34, 0.17, 0.02], M.iron); t.box(-0.05, 0, -0.3, 0.05, 0.42, -0.2, M.oakB);
});
/** the tower's banner: flying from the top of its pole (the origin at the pole's foot), or furled about it */
export const banner = (up: boolean) => once(`banner${up}`, (t) => {
  if (!up) { t.cylinder("y", 0.02, 1.7, 0, 0.11, 1.3, 7, M.red, M.gold); return; }
  for (let k = 0; k < 4; k++) t.box(0.05 + k * 0.42, 3.75 + k * 0.06, -0.012 + Math.sin(k * 1.6) * 0.05, 0.05 + (k + 1) * 0.42, 5.0 - k * 0.06, 0.012 + Math.sin(k * 1.6) * 0.05, k % 2 ? M.gold : M.red);
});

/** loose things as one still part of a model */
export function looseParts(l: readonly Loose[]): Part[] {
  const a: number[] = [];
  for (const o of l) {
    const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0);
    for (let i = 0; i < o.tris.length; i += 6) { const x = o.tris[i]!, z = o.tris[i + 2]!; a.push(o.x + x * c + z * s, o.y + o.tris[i + 1]!, o.z - x * s + z * c, o.tris[i + 3]!, o.tris[i + 4]!, o.tris[i + 5]!); }
  }
  return a.length ? [{ tris: a, solid: false }] : [];
}

// ── on the stalls ──
export type Goods = "bread" | "apple" | "cabbage" | "cloth";
/** what lies on a table of goods `w` wide whose left end is at (x, y, z): two filled trays, or a row of cloth */
export function goodsOn(x: number, y: number, z: number, what: Goods, w = 1.9): Loose[] {
  if (what === "cloth") return [M.red, M.blue, M.green, M.gold, M.cream].map((c, k) => ({ what, x: x + 0.22 + k * 0.36, y: y + 0.84, z, tris: bolt(c) }));
  const out: Loose[] = [], s = what === "bread" ? 0.13 : what === "cabbage" ? 0.12 : 0.055;
  for (let i = 0; i < 2; i++) {
    const x0 = x + 0.08 + i * (w / 2), x1 = x0 + w / 2 - 0.16;
    for (let a = x0 + s + 0.02; a < x1 - s; a += s * 2.05) for (let b = z - 0.3 + s; b < z + 0.3; b += s * 2.05) out.push({ what, x: a, y: y + 0.88, z: b, yaw: what === "bread" ? 0 : a * 9 + b * 5, tris: what === "bread" ? loaf() : what === "cabbage" ? cabbage() : apple(!i) });
  }
  return out;
}
export const onStall = (what: Goods) => goodsOn(-1, 0, 0.2, what, 2);
export const HALL_TABLES = [{ x: -2.6, what: "bread" }, { x: 0.2, what: "apple" }] as const;
export const inHall = () => HALL_TABLES.flatMap((q) => goodsOn(q.x, 0.19, -1.2, q.what));
/** the box of fish at a jetty's end */
export const onJetty = (len: number): Loose[] => [0, 1, 2].map((k) => ({ what: "fish", x: 0.72, y: 0.34, z: len - 1.3 + k * 0.12, yaw: 0.2 * k, tris: fish() }));
/** the watchtower's rack, chest and banner (`ii`: its inner half width) */
export const inTower = (ii: number, top: number): Loose[] => [
  ...[0, 1, 2, 3].map((k): Loose => ({ what: "spear", x: -ii + 0.14, y: 0.2, z: -1.3 + k * 0.42, tris: spear() })),
  { what: "guard-lid", x: 1.45, y: 0.68, z: -ii + 0.03, tris: lid(0.96, 0.61, false) }, { what: "banner", x: 0, y: top, z: 0, tris: banner(true) },
];
