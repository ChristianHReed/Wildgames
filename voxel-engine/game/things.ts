/**
 * What each thing in the bag is for, and what a market gives for the things that are not goods. Together with the
 * prices (economy.ts) and the food (cook.ts) this makes sure nothing you can hold is a dead end: the bag says what to
 * do with it, and whatever you have too much of can go. `npm run recipes` checks that every thing has both.
 */
import { SEAFOOD, priceOf } from "./economy";
import { CROP_USES, plainOf } from "./crops";
import { SEEDS } from "./kit";
import { PER_SALT, SALTS, SPOILED } from "./pantry";
import { YARD, yardOf } from "./yard";
import { IN_DISH, cookable, dishOf, standsFor } from "./cook";
import { isParcel } from "./parcels";
import type { DecorItem } from "./decor";

const USES: Record<string, string> = {
  [SPOILED]: "2 make 1 compost at the compost heap by your garden at home",
  Compost: "Goes in with the next seed you plant · or feed a growing plant with the 🌱 trowel",
  Flowers: "4 rot down into compost at your heap",
  Salt: "Salt a barrel of fish so it keeps · or dry fish with it",
  ...CROP_USES,
  Flour: "Bake bread or pizza in an oven",
  Olives: "8 press into olive oil in Carthage town",
  "Olive oil": "For frying fish and squid",
  Egg: "2 and an onion make an omelette", Milk: "3 and some salt make goat's cheese",
  Wool: "Sell it: Vinara pays best", Honey: "Sell it on the far islands · or bake a honey cake with flour and 2 eggs", Grapes: "10 make wine in the treading vat on Vinara", Wine: "Sell it away from Vinara, a crate at a time · or cook with it",
  Wood: "From trees you fell with the 🪓 axe: sell it, best in autumn",
};
/** say what a thing is for that only one setting has */
export const tellUse = (k: string, text: string) => { USES[k] = text; };
/** what a thing in the bag is for, in a few words ("" when eating it says it all) */
export function useOf(k: string) {
  if (USES[k]) return USES[k]!;
  if (isParcel(k)) return "Somebody's goods: see ☰ ▸ 📜 Jobs for where they go";
  if (SEEDS.some((s) => s.item === k)) return "Plant it with the 🌱 trowel";
  if (YARD.some((y) => y.item === k)) return "Put it out at home in 🔨 Build";
  if (SEAFOOD.includes(k)) return "Cook it";
  if (IN_DISH[k]) { const f = standsFor(k); return `More filling in a dish${f ? `: use it for ${({ Tomato: "tomatoes", Onion: "onions" } as Record<string, string>)[f] ?? f.toLowerCase()} in recipes` : ""}`; }
  return cookable(k) && !dishOf(k) ? "Good in a dish" : "";
}

/** how to keep a food that goes off, for when one just did */
export function keepTip(k: string) {
  k = plainOf(k);
  if (SALTS[k]) return `cook it, or tap it in your pack and salt it (1 🧂 salt for every ${PER_SALT})`;
  if (k === "Fish") return "cook it, dry it, or salt it in a barrel";
  if (SEAFOOD.includes(k)) return "cook it, or salt it in a barrel";
  if (k === "Tomato" || k === "Basil") return "a crate keeps it 3× longer, dried it keeps for good";
  if (k === "Onion" || k === "Cabbage") return "a crate keeps it 3× longer, pickled it keeps for good";
  if (k === "Strawberries") return "a crate keeps them 3× longer, and jam keeps for good";
  return "a crate keeps it 3× longer";
}

/**
 * What a market gives for a thing that isn't goods (0: it is goods, or nobody wants it): spare seeds, and what you
 * would have planted or set out at home, at half its price. A fruit tree's sapling goes for a fruit, since a fruit
 * planted and dug up again is a sapling.
 */
export function buyBack(k: string) {
  if (SEEDS.some((s) => s.item === k)) return 1;
  const y = YARD.find((e) => e.item === k);
  if (!y) return 0;
  return y.fruit && yardOf(y.id)!.kind === "tree" ? priceOf(y.fruit) : Math.max(1, Math.floor(y.price / 2));
}
/** ... and for a spare thing of the house's: half what it cost, or by how rare a beach find is (0: not for sale) */
export function decorBack(d: DecorItem) {
  if (d.price) return Math.floor(d.price / 2);
  return d.collect === "beach" || d.collect === "wood" ? Math.max(1, Math.round(3 / (d.w ?? 1))) : 0;
}

/** empty containers a market sells, and what they cost */
export const EMPTY_BOXES = [{ kind: "crate", price: 6 }, { kind: "barrel", price: 8 }, { kind: "jar", price: 10 }] as const;
