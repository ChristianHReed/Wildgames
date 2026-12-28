/**
 * What the realm's two harbours share (town.ts, saltmouth.ts): the harbourmaster's booth, the quay's wall, its crane and
 * bollards, the pier head at Lakeby's dock, a boat building on the slip; and the river barge that takes you between them.
 *
 * A model's own space as everywhere: metres, its front to +z, y = 0 the ground (or the deck) it stands on.
 */
import { Tris, rng, type Part } from "../farm/farm-scene";
import { spot, type Place, type Row } from "../game/places";
import { ISLE_NAME } from "../game/kit";
import { M, built, pick } from "./kit";
import type { H } from "./town-life";

/** the harbourmaster's booth: a desk under a lean-to of shingles, with his flag over it (front to +z, you stand before it) */
export function harbourBooth(seed: number): Part[] {
  const t = new Tris(2, true), r = rng(seed);
  for (const x of [-1.1, 1.0]) { t.box(x, 0, -0.75, x + 0.1, 2.5, -0.65, M.oak); t.box(x, 0, 0.55, x + 0.1, 2.15, 0.65, M.oak); }
  for (let y = 0.05, k = 0; y < 2.3; y += 0.2, k++) t.box(-1.1, y, -0.72, 1.1, y + 0.19, -0.67, k % 2 ? M.plank : M.plankB);
  for (const x of [-1.08, 1.03]) for (let y = 0.05, k = 0; y < 1.0; y += 0.2, k++) t.box(x, y, -0.7, x + 0.05, y + 0.19, 0.6, k % 2 ? M.plankB : M.plank);
  t.box(-1.0, 0.92, 0.2, 1.0, 0.98, 0.7, M.plank); t.box(-0.98, 0.1, 0.5, 0.98, 0.92, 0.55, M.oakC); // the desk
  const S = [M.shingleA, M.shingleB, M.shingleC, M.shingleD];
  for (let k = 0; k < 6; k++) for (let x = -1.3; x < 1.29; x += 0.26) { const z = -0.95 + k * 0.32, y = 2.62 - k * 0.075; t.box(x + 0.005, y - 0.05, z, x + 0.255, y + 0.02 + r() * 0.015, z + 0.36, pick(r, S)); }
  // his book, a lamp, and a rack of rolled charts behind
  t.box(-0.35, 0.98, 0.3, 0.1, 1.02, 0.6, M.cream); t.box(-0.37, 0.975, 0.28, 0.12, 0.99, 0.62, M.red); t.box(0.62, 0.98, 0.36, 0.78, 1.22, 0.52, M.gold); t.box(0.6, 1.22, 0.34, 0.8, 1.26, 0.54, M.iron);
  t.box(-0.95, 1.45, -0.66, 0.95, 1.5, -0.42, M.plank); for (let x = -0.85; x < 0.9; x += 0.17) t.cylinder("z", x, 1.56, -0.52, 0.055, 0.22, 7, pick(r, [M.cream, M.cloth, M.sack]));
  t.box(1.12, 0, -0.75, 1.2, 4.1, -0.67, M.oakB); t.box(1.2, 3.45, -0.72, 2.0, 4.0, -0.7, M.blue); t.box(1.2, 3.65, -0.725, 2.0, 3.8, -0.695, M.cream);
  return built(t);
}

/** the head of Lakeby's dock: boards wide enough to work on either side of the jetty, `w` out from it on both sides, mooring posts along the edge */
export function pierHead(w: number, d: number, deep: number): Part[] {
  const t = new Tris(2, true), IN = 1.1;
  for (const s of [-1, 1]) {
    const a = s < 0 ? -IN - w : IN, b = a + w;
    for (const x of [a + 0.15, a + w / 2, b - 0.15]) for (const z of [0.2, d / 2, d - 0.2]) t.cylinder("y", x, (0.5 - deep) / 2 - 0.25, z, 0.13, deep, 7, M.oakB, M.oakC);
    for (const z of [0.2, d / 2, d - 0.2]) t.box(a, -0.3, z - 0.08, b, -0.05, z + 0.08, M.oak);
    for (let x = a, k = 0; x < b - 1e-6; x += 0.25, k++) t.box(x + 0.005, -0.05, 0, Math.min(b, x + 0.245), 0, d, k % 3 ? M.plank : M.plankB);
    const e = s < 0 ? a + 0.14 : b - 0.14; for (const z of [0.35, d - 0.35]) { t.cylinder("y", e, 0.3, z, 0.12, 0.6, 8, M.oakB, M.oakC); t.cylinder("y", e, 0.36, z, 0.15, 0.09, 8, M.rope); }
  }
  return built(t);
}
/** mooring posts along a jetty's side (`zs`: how far along) */
export function mooringPosts(zs: readonly number[], x = 1.0): Part[] {
  const t = new Tris(2, true); for (const z of zs) for (const s of [-1, 1]) { t.cylinder("y", s * x, 0.26, z, 0.1, 0.52, 8, M.oakB, M.oakC); t.cylinder("y", s * x, 0.32, z, 0.125, 0.07, 8, M.rope); } return built(t);
}

/** 6 m of the port's quay wall, its face to +z, the top at y = 0: dressed stone down into the water, a timber fender, a coping */
export const WALL_RUN = 6;
export function quayWall(seed: number, deep = 4.2): Part[] {
  const t = new Tris(2, true), r = rng(seed), S = [M.stone, M.stoneA, M.stoneB, M.stoneC, M.stoneD], R = WALL_RUN / 2;
  t.box(-R, -deep, -0.5, R, -0.16, -0.12, M.stoneD);
  for (let y = -deep, k = 0; y < -0.2; y += 0.4, k++) for (let x = -R - (k % 2) * 0.4; x < R - 0.05; x += 0.8) { const a = Math.max(-R, x), b = Math.min(R, x + 0.785); if (b - a > 0.1) t.box(a, y, -0.14, b, Math.min(-0.16, y + 0.385), -0.02 + r() * 0.03, y < -1.3 ? M.stoneD : pick(r, S)); }
  for (let x = -R; x < R - 0.05; x += 1) t.box(x + 0.01, -0.16, -0.7, x + 0.99, 0.02, 0.06, pick(r, [M.stoneA, M.stoneC]));
  for (let z = -3.1, k = 0; z < -0.8; z += 0.8, k++) for (let x = -R - (k % 2) * 0.75; x < R - 0.05; x += 1.5) { const a = Math.max(-R, x), b = Math.min(R, x + 1.48); if (b - a > 0.1) t.box(a, -0.16, z, b, 0.01, z + 0.785, pick(r, [M.stone, M.stoneA, M.stoneB])); }
  for (const x of [-2, 0, 2]) t.box(x - 0.12, -2.4, 0.02, x + 0.12, -0.1, 0.16, M.oakB);
  return built(t);
}
/** an iron-hooped bollard with a turn of rope */
export function bollard(): Part[] { const t = new Tris(2, true); t.cylinder("y", 0, 0.24, 0, 0.17, 0.6, 10, M.oakB, M.oakC); t.cylinder("y", 0, 0.56, 0, 0.21, 0.09, 10, M.iron); t.cylinder("y", 0, 0.2, 0, 0.215, 0.12, 10, M.rope); return built(t); }
/** the quay's crane: a post with a long arm out over the water to +z, and a wheel to walk in that winds it */
export function crane(): Part[] {
  const t = new Tris(2, true);
  t.box(-0.9, 0, -0.9, 0.9, 0.2, 0.9, M.oakB); t.box(-0.17, 0.2, -0.17, 0.17, 5.2, 0.17, M.oak);
  t.obox([0, 5.15, 1.4], [0, 0.26, 0.966], [1, 0, 0], [0, -0.966, 0.26], [2.9, 0.11, 0.13], M.oakC); t.obox([0, 3.9, 0.85], [0, 0.75, 0.66], [1, 0, 0], [0, -0.66, 0.75], [1.15, 0.08, 0.08], M.oak);
  t.box(-0.02, 2.0, 3.95, 0.02, 5.8, 3.99, M.rope); t.box(-0.14, 1.75, 3.83, 0.14, 2.02, 4.11, M.iron);
  t.obox([0, 3.6, -0.95], [0, 0.93, 0.36], [1, 0, 0], [0, -0.36, 0.93], [1.95, 0.02, 0.02], M.rope);
  // the treadwheel
  const cy = 1.75, cz = -1.9, R = 1.45; for (const x of [-0.5, 0.5]) { t.box(x - 0.05, 0, cz - 0.08, x + 0.05, cy + 0.1, cz + 0.08, M.oak); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; t.obox([x * 0.84, cy, cz], [0, Math.cos(a), Math.sin(a)], [1, 0, 0], [0, -Math.sin(a), Math.cos(a)], [R, 0.03, 0.045], M.oakC); } }
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; t.obox([0, cy + Math.cos(a) * R, cz + Math.sin(a) * R], [0, -Math.sin(a), Math.cos(a)], [1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0.26, 0.46, 0.03], k % 2 ? M.plank : M.plankB); }
  t.cylinder("x", 0, cy, cz, 0.14, 1.3, 10, M.oakB, M.oakC);
  return built(t);
}
/** a great anchor on a stone step: what the port's square has for a cross */
export function greatAnchor(): Part[] {
  const t = new Tris(2, true); for (let k = 0; k < 3; k++) t.box(-1.3 + k * 0.35, k * 0.22, -1.3 + k * 0.35, 1.3 - k * 0.35, k * 0.22 + 0.22, 1.3 - k * 0.35, [M.stoneB, M.stone, M.stoneA][k]!);
  const y = 0.55; t.tube([0, y + 0.1, 0], [0, y + 2.5, 0], 0.1, 0.08, 8, M.iron); t.box(-0.75, y + 2.05, -0.07, 0.75, y + 2.2, 0.07, M.oakB);
  for (const s of [-1, 1]) { t.tube([0, y + 0.12, 0], [s * 0.55, y + 0.3, 0], 0.1, 0.09, 8, M.iron); t.tube([s * 0.55, y + 0.3, 0], [s * 0.86, y + 0.85, 0], 0.09, 0.05, 8, M.iron); t.obox([s * 0.8, y + 0.72, 0], [s * 0.45, 0.89, 0], [0, 0, 1], [0.89, -s * 0.45, 0], [0.22, 0.17, 0.03], M.iron); }
  for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283, b = ((k + 1) / 10) * 6.283; t.tube([Math.cos(a) * 0.2, y + 2.68 + Math.sin(a) * 0.2, 0], [Math.cos(b) * 0.2, y + 2.68 + Math.sin(b) * 0.2, 0], 0.035, 0.035, 6, M.iron); }
  return built(t);
}
/** the shipwright's slip: the stocks a boat stands on, and the shores that hold her upright, her keel along z (the boat is `boat`, harbour.ts, 0.24 m up) */
export function stocks(): Part[] {
  const t = new Tris(2, true);
  for (let z = -2.6; z <= 2.61; z += 1.3) t.box(-0.9, 0, z - 0.12, 0.9, 0.22, z + 0.12, M.oakB);
  for (const s of [-1, 1]) for (const z of [-0.9, 0, 0.9]) t.tube([s * 1.7, 0, z], [s * 0.78, 0.8, z], 0.06, 0.05, 6, M.plank);
  return built(t);
}
/** nets hung up to dry over a rail, 4 m along x, with corks */
export function netRack(): Part[] {
  const t = new Tris(2, true); for (const x of [-2, 0, 2]) t.box(x - 0.05, 0, -0.05, x + 0.05, 1.75, 0.05, M.oak); t.box(-2.1, 1.7, -0.04, 2.1, 1.78, 0.04, M.oakC);
  for (const z of [-0.045, 0.045]) { for (let x = -1.9; x <= 1.9; x += 0.19) { const l = 0.9 + 0.35 * Math.sin(x * 2.1 + z * 20); t.box(x - 0.006, 1.72 - l, z - 0.005, x + 0.006, 1.785, z + 0.005, M.rope); if (z > 0) t.box(x - 0.006, 1.778, -0.05, x + 0.006, 1.79, 0.05, M.rope); } for (let y = 0.95; y < 1.7; y += 0.16) t.box(-1.9, y, z - 0.005, 1.9, y + 0.011, z + 0.005, M.rope); }
  for (let x = -1.8; x < 1.9; x += 0.45) t.cylinder("x", x, 1.8, 0, 0.055, 0.12, 7, M.bread, M.cream);
  return built(t);
}

// ── the river barge ──
/** the barge's landings, down the river: [where you wait for it (and step off), the way you face] */
export type Landing = { isle: string; x: number; y: number; z: number; yaw: number };
/** what a passage costs, landing to landing down the river */
const FARE = 6;
/** at a landing: the barge to either of the others (you step off there: no wagon and no crate goes with you) */
export function bargePlace(here: string, l: readonly Landing[]): Place {
  const at = l.find((q) => q.isle === here)!, i = l.indexOf(at);
  return { id: "barge", near: spot(at.x, at.y, at.z, 2.4), acts: () => [{ id: "barge", icon: "🛶", label: "River barge", go: (c) => c.panel("🛶 The river barge", () => [
    ...l.filter((q) => q !== at).map((q): Row => { const fare = FARE * Math.abs(l.indexOf(q) - i); return { icon: "🛶", name: ISLE_NAME[q.isle]!, sub: `${l.indexOf(q) > i ? "Down" : "Up"} the river, there before you know it. Your boats, carts and horse stay here`, btn: `Go ${fare} 🪙`, ok: c.coins() >= fare, go: () => {
      if (!c.pay(fare)) return; c.close(); c.put(q.x, q.y + 0.05, q.z, q.yaw); c.sound("splash"); c.say(`🛶 ${ISLE_NAME[q.isle]}! Mind the gap`, 2.4); c.save();
    } }; }),
  ]) }] };
}
export const deskOf = (o: { x: number; z: number; yaw: number }, h: H) => ({ x: o.x + Math.sin(o.yaw) * 1.5, y: h(o.x, o.z), z: o.z + Math.cos(o.yaw) * 1.5, yaw: o.yaw });
