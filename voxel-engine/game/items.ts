/**
 * The cozy loop's things and recipes. Everything lives in the viewer's bag (the same one the scythe and axe gather
 * into), keyed by name. Raw things come from the garden (tomatoes, onions, basil), the wheat field (the scythe) and
 * the sea (fish); the kitchen turns them into food, and food fills you up.
 */

import { CROP_FOOD, CROP_ICONS } from "./crops";

export const ICONS: Record<string, string> = {
  ...CROP_ICONS, // (the garden's crops and their seeds: crops.ts)
  Fish: "🐟", Flour: "🥡", Bread: "🍞", Pizza: "🍕", "Fish stew": "🍲", "Grilled fish": "🍢",
  "Jar of sardines": "🥫", Passata: "🫙", "Pickled onions": "🧆", Coins: "🪙",
  Olives: "🫒", "Olive oil": "🏺", "Fried fish": "🍤",
  Crab: "🦀", Octopus: "🐙", Squid: "🦑", Lobster: "🦞", Tuna: "🐟", Swordfish: "🗡️",
  "Grilled octopus": "🍢", "Fried squid": "🍤", "Seafood stew": "🥘", "Jar of tuna": "🥫",
  // the garden's seeds, and keeping food (game/kit.ts, game/pantry.ts)
  Salt: "🧂", "Dried fish": "🐠", "Sun-dried tomatoes": "🍂", "Dried herbs": "🍃", "Boiled crab": "🦀",
  "Spoiled food": "🤢", Compost: "🪱", Flowers: "🌼",
  // from the animals and the vines (game/flock.ts, game/vines.ts)
  Egg: "🥚", Milk: "🥛", Wool: "🧶", "Goat's cheese": "🧀", Omelette: "🍳", Grapes: "🍇", Wine: "🍷",
  // fruit from the trees and bushes you plant at home (game/yard.ts); the saplings and the rest take their icons from YARD
  Apple: "🍎", Cherries: "🍒", Peach: "🍑", Orange: "🍊", Lemon: "🍋", Coconut: "🥥", Blueberries: "🫐",
  "Vegetable stew": "🥣", "Pumpkin soup": "🥣", "Strawberry jam": "🍓", Sauerkraut: "🥬", "Smoked fish": "🐡", "Smoked tuna": "🍣", "Smoked cheese": "🧀",
  // from the bee bench in your garden (game/yard.ts)
  Honey: "🍯", "Honey cake": "🍰",
};

/** how much each food fills you up (the hunger bar runs 0..100) */
export const FOOD: Record<string, number> = { ...CROP_FOOD, Bread: 25, Pizza: 55, "Fish stew": 65, "Grilled fish": 20, "Vegetable stew": 50, "Pumpkin soup": 45, Olives: 3, "Fried fish": 45,
  "Grilled octopus": 35, "Fried squid": 40, "Seafood stew": 85,
  "Boiled crab": 30,
  // put up to keep: eaten as they are they tide you over on a long trip, but they fill you more in a dish (cook.ts IN_DISH)
  "Dried fish": 14, "Sun-dried tomatoes": 5, "Dried herbs": 1,
  "Jar of sardines": 30, "Jar of tuna": 18, Passata: 10, "Pickled onions": 5, "Goat's cheese": 24, "Strawberry jam": 10, Sauerkraut: 10, "Smoked fish": 20, "Smoked tuna": 20, "Smoked cheese": 26, Honey: 8, "Honey cake": 46,
  Milk: 8, Omelette: 32, Grapes: 3,
  Apple: 8, Cherries: 5, Peach: 9, Orange: 8, Lemon: 2, Coconut: 12, Blueberries: 4 };

/** where a recipe is made */
export type Station = "quern" | "oven" | "pot" | "press" | "jars" | "rack" | "compost" | "vat" | "smoke";
export const STATION_NAME: Record<Station, string> = { quern: "Hand mill", oven: "Bread oven", pot: "Stew pot", press: "Olive press", jars: "Preserving bench", rack: "Drying rack", compost: "Compost heap", smoke: "Smokehouse", vat: "Treading vat" };

export type Recipe = { out: string; n: number; at: Station; needs: Record<string, number>; secs: number; /** made with fresh things only: no jars or dried food in their place (cook.ts withKept) */ fresh?: true };
export const RECIPES: Recipe[] = [
  { out: "Flour", n: 1, at: "quern", needs: { Wheat: 3 }, secs: 3 },
  { out: "Bread", n: 1, at: "oven", needs: { Flour: 2 }, secs: 8 },
  { out: "Pizza", n: 1, at: "oven", needs: { Flour: 1, Tomato: 2, Basil: 1 }, secs: 10 },
  { out: "Fish stew", n: 1, at: "pot", needs: { Fish: 2, Tomato: 2, Onion: 1 }, secs: 12 },
  { out: "Grilled fish", n: 1, at: "pot", needs: { Fish: 1 }, secs: 5, fresh: true },
  // the preserving bench (bought: game/property.ts): jars keep, so they sell best and travel in crates
  { out: "Jar of sardines", n: 1, at: "jars", needs: { Fish: 3 }, secs: 10 },
  { out: "Passata", n: 1, at: "jars", needs: { Tomato: 4, Basil: 1 }, secs: 10 },
  { out: "Pickled onions", n: 1, at: "jars", needs: { Onion: 3 }, secs: 8 },
  { out: "Fried fish", n: 1, at: "pot", needs: { Fish: 1, "Olive oil": 1 }, secs: 6, fresh: true },
  { out: "Olive oil", n: 1, at: "press", needs: { Olives: 8 }, secs: 10 },
  // from the sea life the better rods bring up (game/catches.ts)
  { out: "Grilled octopus", n: 1, at: "pot", needs: { Octopus: 1 }, secs: 8 },
  { out: "Fried squid", n: 1, at: "pot", needs: { Squid: 2, "Olive oil": 1 }, secs: 7 },
  { out: "Seafood stew", n: 1, at: "pot", needs: { Fish: 1, Crab: 1, Squid: 1, Tomato: 2 }, secs: 14 },
  { out: "Jar of tuna", n: 3, at: "jars", needs: { Tuna: 1, "Olive oil": 1 }, secs: 12 },
  { out: "Boiled crab", n: 1, at: "pot", needs: { Crab: 1 }, secs: 6 },
  // eggs from the hens, milk from the goats, wine from Vinara's grapes
  { out: "Omelette", n: 1, at: "pot", needs: { Egg: 2, Onion: 1 }, secs: 6 },
  { out: "Goat's cheese", n: 1, at: "pot", needs: { Milk: 3, Salt: 1 }, secs: 12 },
  { out: "Wine", n: 1, at: "vat", needs: { Grapes: 10 }, secs: 12 },
  // the drying rack (bought at Gull Skerry): sun and sea wind dry food so it keeps for good
  { out: "Dried fish", n: 1, at: "rack", needs: { Fish: 2, Salt: 1 }, secs: 40 },
  { out: "Sun-dried tomatoes", n: 1, at: "rack", needs: { Tomato: 3 }, secs: 40 },
  { out: "Dried herbs", n: 1, at: "rack", needs: { Basil: 2 }, secs: 30 },
  // the smokehouse (bought at Gull Skerry): a net's worth at a time over a slow wood fire
  { out: "Smoked fish", n: 4, at: "smoke", needs: { Fish: 8, Wood: 1 }, secs: 40 },
  { out: "Smoked tuna", n: 4, at: "smoke", needs: { Tuna: 1, Wood: 1 }, secs: 40 },
  { out: "Smoked cheese", n: 2, at: "smoke", needs: { "Goat's cheese": 2, Wood: 1 }, secs: 40 },
  { out: "Honey cake", n: 1, at: "oven", needs: { Flour: 1, Egg: 2, Honey: 1 }, secs: 10 },
  // what the other seasons grow (crops.ts)
  { out: "Vegetable stew", n: 1, at: "pot", needs: { Carrot: 2, Cabbage: 1, Onion: 1 }, secs: 11 },
  { out: "Pumpkin soup", n: 1, at: "pot", needs: { Pumpkin: 1, Onion: 1 }, secs: 10 },
  { out: "Strawberry jam", n: 1, at: "jars", needs: { Strawberries: 4 }, secs: 10 },
  { out: "Sauerkraut", n: 1, at: "jars", needs: { Cabbage: 2, Salt: 1 }, secs: 10 },
  // the compost heap (at home from the start): what went off, and cut flowers, feed the garden (a plant with compost grows twice as fast)
  { out: "Compost", n: 1, at: "compost", needs: { "Spoiled food": 2 }, secs: 30 },
  { out: "Compost", n: 1, at: "compost", needs: { Flowers: 4 }, secs: 30 },
];
/** a compost recipe in the hot bin (bought at Highfield): twice as much, twice as quick */
export const hotCompost = (r: Recipe): Recipe => ({ ...r, n: r.n * 2, secs: r.secs / 2 });
/** a recipe k times over in one go (the compost heap takes all you have): a little longer for each */
export const batch = (r: Recipe, k: number): Recipe => ({ ...r, n: r.n * k, needs: Object.fromEntries(Object.entries(r.needs).map(([i, n]) => [i, n * k])), secs: Math.min(90, Math.round(r.secs * (1 + (k - 1) * 0.2))) });

export const has = (bag: Record<string, number>, needs: Record<string, number>) => Object.entries(needs).every(([k, n]) => (bag[k] ?? 0) >= n - 1e-6);
export function take(bag: Record<string, number>, needs: Record<string, number>) {
  for (const [k, n] of Object.entries(needs)) { bag[k] = (bag[k] ?? 0) - n; if (bag[k]! <= 1e-6) delete bag[k]; }
}
export const give = (bag: Record<string, number>, k: string, n = 1) => { bag[k] = (bag[k] ?? 0) + n; };

/** the fish and the rest of the sea life, and the rods that catch them: game/catches.ts */
export { SPECIES, bite, type Species } from "./catches";
