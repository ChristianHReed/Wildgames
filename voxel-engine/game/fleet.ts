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
  /** crates lashed on deck besides the hold's */
  deckCrates: number;
  /** fish bite this much sooner from it (bigger boats carry better gear) */
  bites?: number;
};

export const FLEET: BoatClass[] = [
  { id: "rowboat", name: "Rowboat", icon: "🚣", blurb: "A clinker church boat · calm water by the home islands", price: 0, rig: "oars", scale: 1, seaworthy: 0, crates: 0, deckCrates: 0, crew: 0, decked: false, paint: hex("#c0452f") },
  { id: "smack", name: "Fishing sailboat", icon: "⛵", blurb: "A Dutch jol: gaff main and jib you trim yourself · near islands · fish bite sooner", price: 150, rig: "dinghy", scale: 1.2, seaworthy: 1, crates: 1, deckCrates: 0, crew: 0, decked: false, paint: hex("#2f6fa8"), bites: 0.6 },
  { id: "cog", name: "Trading cog", icon: "📦", blurb: "Castles fore and aft, a square sail to brace, a hold below: 4 crates + 2 on deck · open water", price: 600, rig: "sail", scale: 2.4, seaworthy: 2, crates: 4, deckCrates: 2, crew: 0, decked: true, paint: hex("#8b6a45"), bites: 0.75 },
  { id: "merchant", name: "Merchant vessel", icon: "🚢", blurb: "Two masts, a quarterdeck, galley and bunks below: 12 crates + 4 on deck · the far islands · needs 2 hands", price: 1800, rig: "sail", scale: 3.3, seaworthy: 3, crates: 12, deckCrates: 4, crew: 2, decked: true, paint: hex("#2a2624"), bites: 0.75 },
];
export const classOf = (id: string | undefined) => FLEET.find((c) => c.id === id);
/** what a ship fetches when you trade it in for a bigger one */
export const TRADE_IN = 0.5;
/** a hand's fee, paid once when they sign on */
export const CREW_FEE = 40;

/** a ship of this class moored at a berth */
export function specOf(c: BoatClass, at: { x: number; z: number; yaw: number }): BoatSpec {
  return { x: at.x, z: at.z, yaw: at.yaw, scale: c.scale, seed: 80 + FLEET.indexOf(c), paint: c.paint, rig: c.rig, id: c.id, seaworthy: c.seaworthy, crates: c.crates, deckCrates: c.deckCrates, decked: c.decked, owned: true };
}
