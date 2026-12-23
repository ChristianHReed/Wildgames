/**
 * Money and trade. Coins (🪙) come from selling at a market stall on a quay; they buy boats (game/fleet.ts), hired
 * hands, land and buildings (game/property.ts). What you sell is worth more the more work went into it: raw fish
 * and vegetables fetch little, cooked food more, preserved food in jars the most (it keeps, so it travels), and a
 * whole crate sells for more than its contents one by one (`CRATE_BONUS`). What a stall sells of its own island's goods, and
 * how its prices ease the more you sell it, is in game/trade.ts. Each island's market may pay more or less
 * for things (`Market.prices`, multipliers, worked out for the day by game/demand.ts): the far islands pay well for preserves.
 */
import { dishOf, worth } from "./cook";
import { CROP_PRICES } from "./crops";

/** what one of each thing fetches at a home market (coins) */
export const PRICES: Record<string, number> = {
  ...CROP_PRICES, // (the garden's crops, plain and fine: crops.ts)
  Fish: 5, Wood: 1, Olives: 2,
  Flour: 4, Bread: 10, Pizza: 22, "Fish stew": 26, "Grilled fish": 8, "Fried fish": 25,
  "Olive oil": 16, "Jar of sardines": 28, Passata: 16, "Pickled onions": 10,
  Crab: 7, Squid: 9, Octopus: 14, Lobster: 40, Tuna: 45, Swordfish: 90,
  "Grilled octopus": 30, "Fried squid": 40, "Seafood stew": 60, "Jar of tuna": 34,
  "Boiled crab": 12, Salt: 1, "Dried fish": 18, "Sun-dried tomatoes": 9, "Dried herbs": 6, Compost: 1,
  Egg: 3, Milk: 4, Wool: 8, "Goat's cheese": 22, Omelette: 14, Grapes: 1, Wine: 24,
  // fruit from your own trees (game/yard.ts): the town pays a little more for what doesn't grow there
  Apple: 3, Cherries: 4, Peach: 4, Orange: 4, Lemon: 3, Coconut: 6, Blueberries: 3,
  "Vegetable stew": 13, "Pumpkin soup": 14, "Strawberry jam": 9, Sauerkraut: 12, "Smoked fish": 25, "Smoked tuna": 28, "Smoked cheese": 30, Honey: 12, "Honey cake": 36,
};
/** preserved things: in jars, they keep (a crate of them pays the far islands' premium) */
export const PRESERVED = new Set(["Jar of sardines", "Jar of tuna", "Passata", "Pickled onions", "Olive oil", "Dried fish", "Sun-dried tomatoes", "Dried herbs", "Goat's cheese", "Wine", "Strawberry jam", "Sauerkraut", "Smoked fish", "Smoked tuna", "Smoked cheese", "Honey"]);
/** a full crate sells for this much more than its contents sold loose */
export const CRATE_BONUS = 1.3;
/** how many go in a crate */
export const CRATE_FILL = 8;

/** containers by what is in them */
export type Cargoes = readonly { items: Record<string, number> }[];

/** a market stall on a quay: where it is and what its island pays (multipliers on PRICES; "preserved" for all jars, "*" for everything else) */
export type Market = { x: number; z: number; yaw?: number; name: string; prices?: Record<string, number> };

/** what one of a thing fetches at a home market: a dish of your own goes by what is in it (game/cook.ts); 0: nobody buys it */
export const priceOf = (k: string) => { const d = dishOf(k); return d ? worth(d, (p) => PRICES[p] ?? 0) : (PRICES[k] ?? 0); };

/** what n of a thing fetch at a market, rounded once for the lot (so 40% more on ten 1-coin tomatoes is 14, not 10) */
export const lotAt = (m: Market | null, k: string, n: number) => (priceOf(k) && n > 0 ? Math.max(1, Math.round(rateAt(m, k) * n)) : 0);
/** the exact price of one, in parts of a coin */
export const rateAt = (m: Market | null, k: string) => priceOf(k) * (m?.prices?.[k] ?? (PRESERVED.has(k) ? m?.prices?.preserved : undefined) ?? m?.prices?.["*"] ?? 1);
export const priceAt = (m: Market | null, k: string) => lotAt(m, k, 1);
/** what goes in: fish (and all the sea's catch) in barrels, preserves and oil in a case of jars, the rest in a crate */
/** what comes out of the sea raw goes in a barrel */
export const SEAFOOD = ["Fish", "Crab", "Squid", "Octopus", "Lobster", "Tuna", "Swordfish"];
export const crateKind = (k: string) => (SEAFOOD.includes(k) ? "barrel" : PRESERVED.has(k) ? "jar" : "crate");

/**
 * What each island's market sells besides tools and upgrades (game/kit.ts TOOLS, game/progress.ts): seeds and salt.
 * The town has everything; the fishing islet salt and cabbages; Highfield cheap wheat, carrot and pumpkin seed and
 * compost; Vinara cheap tomato, basil, strawberry and melon. Bought one at a time (or five).
 */
export const SHOP: Record<string, { item: string; price: number }[]> = {
  porto: [{ item: "Tomato seeds", price: 3 }, { item: "Onion sets", price: 2 }, { item: "Basil seeds", price: 2 }, { item: "Wheat seed", price: 2 },
    { item: "Carrot seeds", price: 2 }, { item: "Strawberry runners", price: 3 }, { item: "Watermelon seeds", price: 4 }, { item: "Pumpkin seeds", price: 4 }, { item: "Cabbage seeds", price: 2 }, { item: "Salt", price: 3 }],
  skerry: [{ item: "Salt", price: 2 }, { item: "Onion sets", price: 3 }, { item: "Cabbage seeds", price: 2 }],
  highfield: [{ item: "Wheat seed", price: 1 }, { item: "Onion sets", price: 2 }, { item: "Carrot seeds", price: 1 }, { item: "Pumpkin seeds", price: 3 }, { item: "Cabbage seeds", price: 1 }, { item: "Compost", price: 4 }, { item: "Salt", price: 3 }],
  vinara: [{ item: "Tomato seeds", price: 2 }, { item: "Basil seeds", price: 1 }, { item: "Strawberry runners", price: 2 }, { item: "Watermelon seeds", price: 3 }, { item: "Salt", price: 3 }],
};
