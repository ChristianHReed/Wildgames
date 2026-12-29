/**
 * The boats you can own, smallest first, and the docks they need. You start with the rowboat on the beach; the boat
 * list (game.ts `boatsPanel`: at your own dock, any harbour quay or market) sells the rest,
 * one ship at sea at a time. You may own a fishing lugger and a trading ship together: the one you are not sailing is laid
 * up in the boatyard (game.ts `laid`), and the boat list swaps them. A bigger ship of the same trade takes the smaller in
 * part exchange (`TRADE_IN` of what you paid), and any ship takes the little fishing sailboat (`tradedFor`).
 *
 * Where harbours sell the boats (The Realm, `yard.keep`) nothing is taken: you keep every boat you buy, all afloat, and may sell any
 * of them to a harbourmaster for `TRADE_IN` of her price (game.ts `sellBoat`).
 *
 * - `seaworthy` is the roughest water the boat can take (the sea chart's swell: 0 calm water round the home
 *   islands only, 1 a fresh sea to the near islands, 2 open water, 3 the far islands' big swell). Rougher water
 *   than that pushes the boat back.
 * - `crates`, `deckCrates`: more than none and she takes cargo, as much as there is room to stand (game/boat.ts `room`); the numbers
 *   are what a trader fills in a usual run, for the trade check (loop-check.ts) and nothing else.
 * - `crew`: hands needed to sail her. With them aboard the ship holds her course while you leave the helm and walk
 *   the deck; hiring is paid once per hand (`CREW_FEE`).
 * - `dock`: the dock at home she needs (`DOCKS`): too long for the one you have, and she isn't sold to you.
 * - `decked`: a flat deck over the hull at a quarter of its depth (the big ones), instead of floorboards in the bilge.
 */
import { hex } from "../farm/farm-scene";
import type { BoatSpec, Rig } from "./boat";

type RGB = readonly [number, number, number];
export type BoatClass = {
  id: string; name: string; icon: string; blurb: string;
  price: number; rig: Rig; scale: number; seaworthy: number; crates: number; crew: number; decked: boolean; paint: RGB;
  /** how many more she takes for having a deck: she carries `crates` and these together, stood wherever you like */
  deckCrates: number;
  /** how many animals she takes */
  beasts: number;
  /** her length on the water line (m), and the level of dock she needs at home */
  len: number; dock: number;
  /** fish bite this much sooner from it (bigger boats carry better gear) */
  bites?: number;
  /** what she is for: you keep one fishing boat and one trading ship (`tradedFor`) */
  trade: "fish" | "cargo";
  /** the net she can tow (game/net.ts): how many fish it holds, and how many shoals' worth it takes a second */
  net?: { cap: number; rate: number };
  /** a live well, and how many of the catch it holds: they keep fresh in it, and in your bag while you are aboard */
  well?: number;
  /** too small to carry a hired hand */
  solo?: boolean;
};

export const FLEET: BoatClass[] = [
  { id: "rowboat", name: "Rowboat", icon: "🚣", blurb: "A clinker church boat · calm water by the home islands · room for about 3 crates, 1 animal", price: 0, len: 4.6, dock: 1, rig: "oars", scale: 1, seaworthy: 0, crates: 1, deckCrates: 0, beasts: 1, crew: 0, decked: false, paint: hex("#c0452f"), trade: "fish" },
  { id: "smack", name: "Fishing sailboat", icon: "⛵", blurb: "A small dhow: a tall grey lateen sail, a jib, a deckhouse under a canopy · near islands · fish bite sooner · room for about 45 crates, 2 animals", price: 150, len: 8.4, dock: 1, rig: "dinghy", scale: 1.2, seaworthy: 1, crates: 2, deckCrates: 0, beasts: 2, crew: 0, decked: false, paint: hex("#925f41"), bites: 0.6, trade: "fish", solo: true, net: { cap: 16, rate: 0.22 } },
  { id: "lugger", name: "Fishing lugger", icon: "🛥️", blurb: "A painted bragozzo with a wide working deck: a big net, a live well that keeps your catch fresh, fish bite soonest · open water · room for about 90 crates, 2 animals · room for hands", price: 700, len: 10.6, dock: 2, rig: "dinghy", scale: 1.6, seaworthy: 2, crates: 3, deckCrates: 0, beasts: 2, crew: 0, decked: false, paint: hex("#2f6f8f"), bites: 0.5, trade: "fish", net: { cap: 40, rate: 0.42 }, well: 40 },
  { id: "cog", name: "Trading cog", icon: "📦", blurb: "Castles fore and aft, a square sail to brace, a hold below: room for about 280 crates, 5 animals · open water", price: 600, len: 11.2, dock: 2, rig: "sail", scale: 2.4, seaworthy: 2, crates: 4, deckCrates: 2, beasts: 5, crew: 0, decked: true, paint: hex("#8b6a45"), bites: 0.75, trade: "cargo" },
  { id: "merchant", name: "Merchant vessel", icon: "🚢", blurb: "A three-masted xebec: three lateen sails, a carved stern gallery, galley and bunks below: room for about 300 crates, 10 animals · the far islands · needs 2 hands", price: 1800, len: 17.4, dock: 3, rig: "sail", scale: 3.3, seaworthy: 3, crates: 12, deckCrates: 4, beasts: 10, crew: 2, decked: true, paint: hex("#a08463"), bites: 0.75, trade: "cargo" },
];
/** the dock at home, a step at a time: `id` is the deed that builds it (game/property.ts DEEDS; the first is there from the
 * start), `fits` the longest boat that can lie at it (m). Drawn by game/estate.ts `dock` */
export const DOCKS: { level: number; id: string | null; name: string; fits: number }[] = [
  { level: 1, id: null, name: "Long jetty", fits: 9 },
  { level: 2, id: "dock2", name: "Pier head", fits: 12 },
  { level: 3, id: "dock3", name: "Harbour dock", fits: 18 },
];
/** the level of dock you have, from the deeds you own */
export const dockLevel = (owned: ReadonlySet<string>) => (owned.has("dock3") ? 3 : owned.has("dock2") ? 2 : 1);
/** the deeds a game saved before docks were sold apart should have: what stood there with the house, and what your ship needs */
export function docksOwed(deeds: ReadonlySet<string>, ship: string | undefined) {
  const n = Math.max(deeds.has("farmhouse") ? 3 : deeds.has("cottage") ? 2 : 1, FLEET.find((c) => c.id === ship)?.dock ?? 1);
  return DOCKS.filter((d) => d.id && d.level <= n).map((d) => d.id!);
}
export const classOf = (id: string | undefined) => FLEET.find((c) => c.id === id);
/** what a ship fetches when you trade it in for a bigger one */
export const TRADE_IN = 0.5;
/** `keep`: no boat is ever taken for another, you own as many as you like (a land with harbours: layout.ts `harbours`) */
export const yard = { keep: false };
/** o is a smaller boat than c, of the same trade (or the little sailboat, which any ship of the islands takes) */
const under = (o: BoatClass, c: BoatClass) => o.price > 0 && o.price < c.price && ((o.id === "smack" && !yard.keep) || o.trade === c.trade);
/** what a harbourmaster gives for her */
export const sellsFor = (c: BoatClass) => Math.round(c.price * TRADE_IN);
/** the ship you give in part exchange for this one, of those you own (null: none, you keep them both) */
export const tradedFor = (c: BoatClass, owned: readonly string[]) => (yard.keep ? null : owned.map(classOf).find((o) => o && under(o, c)) ?? null);
/** what she costs you now */
export const shipCost = (c: BoatClass, owned: readonly string[]) => c.price - Math.round((tradedFor(c, owned)?.price ?? 0) * TRADE_IN);
/** a ship you have, or have gone past: a bigger one of her trade is yours */
export const past = (c: BoatClass, owned: readonly string[]) => owned.some((id) => id === c.id || under(c, classOf(id)!));
/** a hand's fee, paid once when they sign on */
export const CREW_FEE = 40;

/** a ship of this class moored at a berth */
export function specOf(c: BoatClass, at: { x: number; z: number; yaw: number }): BoatSpec {
  return { x: at.x, z: at.z, yaw: at.yaw, scale: c.scale, seed: 80 + FLEET.indexOf(c), paint: c.paint, rig: c.rig, id: c.id, seaworthy: c.seaworthy, crates: c.crates, deckCrates: c.deckCrates, beasts: c.beasts, decked: c.decked, well: c.well, owned: true };
}
