/**
 * The boats you can own, smallest first. You start with the rowboat on the beach; the harbour office sells the rest,
 * one ship at a time (a bigger one takes the smaller in part exchange: `TRADE_IN` of what you paid).
 *
 * - `seaworthy` is the roughest water the boat can take (the sea chart's swell: 0 calm water round the home
 *   islands only, 1 a fresh sea to the near islands, 2 open water, 3 the far islands' big swell). Rougher water
 *   than that pushes the boat back.
 * - `crates`: how many crates its hold takes (loaded at a market quay, sold at any market).
 * - `crew`: hands needed to sail her. With them aboard the ship holds her course while you leave the helm and walk
 *   the deck; hiring is paid once per hand (`CREW_FEE`).
 * - `decked`: a flat deck over the hull at a quarter of its depth (the big ones), instead of floorboards in the bilge.
 */
import { hex } from "../farm/farm-scene";
import type { BoatSpec, Rig } from "./boat";

type RGB = readonly [number, number, number];
export type BoatClass = {
  id: string; name: string; icon: string; blurb: string;
  price: number; rig: Rig; scale: number; seaworthy: number; crates: number; crew: number; decked: boolean; paint: RGB;
  /** fish bite this much sooner from it (bigger boats carry better gear) */
  bites?: number;
};

export const FLEET: BoatClass[] = [
  { id: "rowboat", name: "Rowboat", icon: "🚣", blurb: "Calm water by the home islands", price: 0, rig: "oars", scale: 1, seaworthy: 0, crates: 0, crew: 0, decked: false, paint: hex("#c0452f") },
  { id: "smack", name: "Fishing sailboat", icon: "⛵", blurb: "Sails to the near islands · fish bite sooner", price: 150, rig: "dinghy", scale: 1.05, seaworthy: 1, crates: 1, crew: 0, decked: false, paint: hex("#2f6fa8"), bites: 0.6 },
  { id: "cog", name: "Trading cog", icon: "📦", blurb: "A decked trader: 4 crates in the hold, open water", price: 600, rig: "sail", scale: 1.7, seaworthy: 2, crates: 4, crew: 0, decked: true, paint: hex("#3b7d5c"), bites: 0.75 },
  { id: "merchant", name: "Merchant vessel", icon: "🚢", blurb: "12 crates, the far islands' swell · needs 2 hired hands", price: 1800, rig: "sail", scale: 2.5, seaworthy: 3, crates: 12, crew: 2, decked: true, paint: hex("#7a3b2a"), bites: 0.75 },
];
export const classOf = (id: string | undefined) => FLEET.find((c) => c.id === id);
/** what a ship fetches when you trade it in for a bigger one */
export const TRADE_IN = 0.5;
/** a hand's fee, paid once when they sign on */
export const CREW_FEE = 40;

/** a ship of this class moored at a berth */
export function specOf(c: BoatClass, at: { x: number; z: number; yaw: number }): BoatSpec {
  return { x: at.x, z: at.z, yaw: at.yaw, scale: c.scale, seed: 80 + FLEET.indexOf(c), paint: c.paint, rig: c.rig, id: c.id, seaworthy: c.seaworthy, crates: c.crates, decked: c.decked, owned: true };
}
