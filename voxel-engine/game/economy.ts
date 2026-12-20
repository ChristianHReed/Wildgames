/**
 * Money and trade. Coins (🪙) come from selling at a market stall on a quay; they buy boats (game/fleet.ts), hired
 * hands, land and buildings (game/property.ts). What you sell is worth more the more work went into it: raw fish
 * and vegetables fetch little, cooked food more, preserved food in jars the most (it keeps, so it travels), and a
 * whole crate sells for more than its contents one by one (`CRATE_BONUS`). Each island's market may pay more or less
 * for things (`Market.prices`, multipliers): the far islands pay well for preserves.
 */
import type { Cargo } from "./boat";

/** what one of each thing fetches at a home market (coins) */
export const PRICES: Record<string, number> = {
  Fish: 5, Tomato: 1, Onion: 1, Basil: 1, Wheat: 1, Wood: 1, Olives: 2,
  Flour: 4, Bread: 10, Pizza: 22, "Fish stew": 26, "Grilled fish": 8, "Fried fish": 9,
  "Olive oil": 16, "Jar of sardines": 28, Passata: 16, "Pickled onions": 10,
  Crab: 7, Squid: 9, Octopus: 14, Lobster: 40, Tuna: 45, Swordfish: 90,
  "Grilled octopus": 30, "Fried squid": 26, "Seafood stew": 60, "Jar of tuna": 34,
};
/** preserved things: in jars, they keep (a crate of them pays the far islands' premium) */
export const PRESERVED = new Set(["Jar of sardines", "Jar of tuna", "Passata", "Pickled onions", "Olive oil"]);
/** a full crate sells for this much more than its contents sold loose */
export const CRATE_BONUS = 1.3;
/** how many go in a crate */
export const CRATE_FILL = 8;

/** a market stall on a quay: where it is and what its island pays (multipliers on PRICES; "preserved" for all jars) */
export type Market = { x: number; z: number; yaw?: number; name: string; prices?: Record<string, number> };

export const priceAt = (m: Market | null, k: string) => {
  const base = PRICES[k]; if (!base) return 0;
  const mul = m?.prices?.[k] ?? (PRESERVED.has(k) ? m?.prices?.preserved : undefined) ?? 1;
  return Math.max(1, Math.round(base * mul));
};
/** what a crate fetches here */
export const crateValue = (m: Market | null, c: Cargo) =>
  Math.round(Object.entries(c.items).reduce((s, [k, n]) => s + priceAt(m, k) * n, 0) * CRATE_BONUS);
/** what goes in: fish (and all the sea's catch) in barrels, preserves and oil in a case of jars, the rest in a crate */
/** what comes out of the sea raw goes in a barrel */
export const SEAFOOD = ["Fish", "Crab", "Squid", "Octopus", "Lobster", "Tuna", "Swordfish"];
export const crateKind = (k: string) => (SEAFOOD.includes(k) ? "barrel" : PRESERVED.has(k) ? "jar" : "crate");
