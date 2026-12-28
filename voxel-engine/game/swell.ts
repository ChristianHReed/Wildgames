/**
 * Rough water, for any land's sea: how high the swell runs for how rough it is, what a storm adds, and what it does to a
 * boat that can't take it. Fair Shores' open sea (island/chain/seas.ts) and the realm's own deep (medieval/deep.ts)
 * both go by it, on the same scale as a boat's `seaworthy` (game/fleet.ts): 0 calm, 1 moderate, 2 rough, 3 the open ocean.
 */
import type { Boat } from "./boat";

/** a crest's height (m) for each step */
const SWELL_M = [0.07, 0.38, 0.8, 1.45];
export const swellOf = (rough: number) => {
  const r = Math.max(0, Math.min(3, rough)), i = Math.min(2, Math.floor(r));
  return SWELL_M[i]! + (SWELL_M[i + 1]! - SWELL_M[i]!) * (r - i);
};
/** how much rougher a storm makes the sea, out of the land's lee */
export const stormBump = (rough: number, storm: number) => Math.min(1, rough * 2) * storm * 0.9;

/** too rough for this boat by so much (0: she takes it): she slows and is pushed back toward calmer water */
export function pushBack(dt: number, b: Boat, over: number, x: number, z: number, roughAt: (x: number, z: number) => number) {
  if (over <= 0) return false;
  const e = 6, gx = roughAt(x + e, z) - roughAt(x - e, z), gz = roughAt(x, z + e) - roughAt(x, z - e), gl = Math.hypot(gx, gz) || 1;
  const push = Math.min(2.6, 0.9 + over * 2.2);
  b.x -= (gx / gl) * push * dt; b.z -= (gz / gl) * push * dt;
  b.speed *= Math.exp(-dt * (0.6 + over * 2));
  return true;
}
