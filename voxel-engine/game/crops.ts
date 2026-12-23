/**
 * The garden's crops as data: when each grows, how fast, and what it gives.
 *
 *  - Every crop has its seasons (`seasons`). In them it grows a little quicker than usual; out of them it lives but grows
 *    slowly, slowest in winter (`paceOf`). There is something for every season, so a farmer plants with the year
 *  - A harvest comes up in two grades: the usual, and Fine (`fineOf`), which fetches twice as much and cooks like the
 *    other. A plant can only come up fine when it is picked in its season and was watered for most of its growing; compost
 *    and a farmer's rank make it likelier (`fineChance`)
 *
 * The other tables (prices, food, icons, how long things keep, what a crate takes) read their lines for the new crops and
 * the fine ones from here. To add a crop: a line in `CROPS`, a model in crop-models.ts, its seed in a shop (economy.ts
 * SHOP). `npm run recipes` checks the rest.
 */
import type { SeasonId } from "./seasons";

export type Crop = "Tomato" | "Onion" | "Basil" | "Wheat" | "Carrot" | "Strawberries" | "Watermelon" | "Pumpkin" | "Cabbage";
export type CropSpec = {
  crop: Crop; icon: string; seed: string; seasons: SeasonId[];
  /** what one harvest gives, and seconds from seed to ripe in watered soil */
  gives: number; secs: number;
  /** crops again: picked, it is back at this much grown */
  again?: number;
  price: number;
  /** how filling: eaten as it is (0: it has to be cooked), and in a dish */
  eat: number; dish: number;
  /** seconds it keeps in the bag (none: for good) */
  keeps?: number;
  /** [one, several], as a dish's name says them */
  words: readonly [string, string];
  /** what it is for */
  use: string;
};
export const CROPS: CropSpec[] = [
  { crop: "Tomato", icon: "🍅", seed: "Tomato seeds", seasons: ["summer", "autumn"], gives: 2, secs: 150, again: 0.55, price: 1, eat: 4, dish: 4, keeps: 900, words: ["tomato", "tomatoes"], use: "Pizza, stews, passata" },
  { crop: "Onion", icon: "🧅", seed: "Onion sets", seasons: ["spring", "autumn"], gives: 2, secs: 120, price: 1, eat: 2, dish: 2, keeps: 2400, words: ["onion", "onions"], use: "Stews and soup, or pickle 3" },
  { crop: "Basil", icon: "🌿", seed: "Basil seeds", seasons: ["spring", "summer"], gives: 1, secs: 90, again: 0.45, price: 1, eat: 0, dish: 1, keeps: 600, words: ["basil", "basil"], use: "Pizza and passata" },
  { crop: "Wheat", icon: "🌾", seed: "Wheat seed", seasons: ["summer", "autumn"], gives: 3, secs: 130, price: 1, eat: 0, dish: 3, words: ["wheat", "wheat"], use: "3 grind into flour" },
  { crop: "Carrot", icon: "🥕", seed: "Carrot seeds", seasons: ["autumn", "winter"], gives: 2, secs: 120, price: 1, eat: 5, dish: 5, keeps: 2400, words: ["carrot", "carrots"], use: "Vegetable stew" },
  { crop: "Strawberries", icon: "🍓", seed: "Strawberry runners", seasons: ["spring", "summer"], gives: 2, secs: 130, again: 0.4, price: 1, eat: 4, dish: 4, keeps: 600, words: ["strawberry", "strawberries"], use: "4 make a jar of jam" },
  { crop: "Watermelon", icon: "🍉", seed: "Watermelon seeds", seasons: ["summer"], gives: 1, secs: 200, price: 4, eat: 16, dish: 16, keeps: 2400, words: ["watermelon", "watermelons"], use: "Sell it, or eat it on a hot day" },
  { crop: "Pumpkin", icon: "🎃", seed: "Pumpkin seeds", seasons: ["autumn"], gives: 1, secs: 200, price: 4, eat: 0, dish: 14, keeps: 4800, words: ["pumpkin", "pumpkins"], use: "Pumpkin soup" },
  { crop: "Cabbage", icon: "🥬", seed: "Cabbage seeds", seasons: ["winter", "spring"], gives: 1, secs: 130, price: 2, eat: 5, dish: 7, keeps: 2400, words: ["cabbage", "cabbages"], use: "Vegetable stew, or 2 and some salt make sauerkraut" },
];
const BY = new Map(CROPS.map((c) => [c.crop, c]));
export const cropOf = (crop: Crop) => BY.get(crop)!;

// ── the seasons ──
const ORDER: SeasonId[] = ["spring", "summer", "autumn", "winter"];
const IN = 1.25, OUT = 0.5, WINTER = 0.3;
/** how fast a crop grows at a point of the year (seasons.ts seasonAt), beside its usual; blended as a season turns */
export function paceOf(crop: Crop, season: number) {
  const s = cropOf(crop).seasons, at = (i: number) => (s.includes(ORDER[i % 4]!) ? IN : i % 4 === 3 ? WINTER : OUT), i = Math.floor(season), f = season - i;
  return at(i) + (at(i + 1) - at(i)) * f;
}
export const inSeason = (crop: Crop, season: number) => cropOf(crop).seasons.includes(ORDER[Math.round(season) % 4]!);

// ── fine ones ──
/** a fine one fetches this many times the usual */
export const FINE_PRICE = 2;
export const fineOf = (crop: Crop) => `Fine ${crop.toLowerCase()}`;
const FINE = new Map(CROPS.map((c) => [fineOf(c.crop), c.crop]));
/** the plain crop a fine one is (anything else: itself) */
export const plainOf = (k: string): string => FINE.get(k) ?? k;
export const isFine = (k: string) => FINE.has(k);
/** how much of its growing must have been in wet soil */
export const KEPT_WET = 0.6;
/** the chance a harvest is fine: `wet` the share of its growing done in wet soil, `extra` what your rank adds (ranks.ts) */
export const fineChance = (crop: Crop, season: number, wet: number, fed: boolean, extra = 0) => (inSeason(crop, season) && wet >= KEPT_WET ? Math.min(1, (fed ? 0.65 : 0.35) + extra) : 0);

// ── lines for the other tables ──
const lines = <T>(of: (c: CropSpec, fine: boolean) => T | undefined) => {
  const out: Record<string, T> = {};
  for (const fine of [false, true]) for (const c of CROPS) { const v = of(c, fine); if (v !== undefined) out[fine ? fineOf(c.crop) : c.crop] = v; }
  return out;
};
export const CROP_PRICES = lines((c, fine) => c.price * (fine ? FINE_PRICE : 1));
export const CROP_ICONS: Record<string, string> = { ...lines((c) => c.icon), ...Object.fromEntries(CROPS.map((c) => [c.seed, "🌱"])) };
export const CROP_FOOD = lines((c) => c.eat || undefined);
export const CROP_RAW = lines((c) => (c.eat ? undefined : c.dish));
export const CROP_KEEPS = lines((c) => c.keeps);
export const CROP_USES = lines((c, fine) => (fine ? `Sells for twice as much · cooks like any other: ${c.use.charAt(0).toLowerCase()}${c.use.slice(1)}` : c.use));
export const FINE_WORDS: Record<string, readonly [string, string]> = Object.fromEntries(CROPS.map((c) => [fineOf(c.crop), [`fine ${c.words[0]}`, `fine ${c.words[1]}`] as const]));
/** every crop, plain and fine, and every seed */
export const CROP_THINGS = [...CROPS.map((c) => c.crop as string), ...CROPS.map((c) => fineOf(c.crop)), ...CROPS.map((c) => c.seed)];
