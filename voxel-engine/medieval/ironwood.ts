/**
 * Ironwood, the dark forest in the north: where it lies. The one map of it that everything goes by.
 *
 *  - `ironAt` says how far inside the forest a place is, 0 to 1. The land goes by it: the woods close up there (realm.ts
 *    `woodAt`), black spruces, bare dead trees and rusty ground take the place of what would grow (land.ts, trees.ts), and
 *    the great wolves live there and nowhere else (wildlife.ts). They never set foot outside it.
 *  - In the middle is the great wolves' den (den.ts), in a clearing.
 *
 * Places are in the game's metres, Lakeby's square at 0, 0.
 */
import { noise } from "../farm/farm-scene";

/** the middle of the forest, and about how far it goes each way (m) */
export const IRON = { x: -500, z: -2350, rx: 400, rz: 285 };
/** the den: the middle of its clearing, and how wide that is */
export const DEN = { x: -500, z: -2350, r: 15 };
const ease = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** how far inside Ironwood a place is: 0 outside, over a half among its own trees, 1 deep inside. Its edge is ragged */
export function ironAt(x: number, z: number): number {
  const d = Math.hypot((x - IRON.x) / IRON.rx, (z - IRON.z) / IRON.rz); if (d > 1.25) return 0;
  return 1 - ease(0.72, 1, d + (noise(x * 0.009, z * 0.009, 961) - 0.5) * 0.42);
}
/** how wooded it makes the land there: close, with thinner stands here and there, and none in the den's clearing */
export function ironWood(x: number, z: number): number {
  const k = ironAt(x, z); if (k <= 0) return 0;
  return k * (0.6 + 0.35 * noise(x * 0.022, z * 0.022, 962)) * ease(DEN.r, DEN.r + 9, Math.hypot(x - DEN.x, z - DEN.z));
}
/** the den's clearing: no trees at all */
export const inDen = (x: number, z: number) => Math.hypot(x - DEN.x, z - DEN.z) < DEN.r;
/** what is skinned off a great wolf (wildlife.ts, terms.ts) */
export const PELT = "Great wolf pelt";
