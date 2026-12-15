/**
 * The cozy loop's things and recipes. Everything lives in the viewer's bag (the same one the scythe and axe gather
 * into), keyed by name. Raw things come from the garden (tomatoes, onions, basil), the wheat field (the scythe) and
 * the sea (fish); the kitchen turns them into food, and food fills you up.
 */

export const ICONS: Record<string, string> = {
  Fish: "🐟", Tomato: "🍅", Onion: "🧅", Basil: "🌿", Flour: "🥡", Bread: "🍞", Pizza: "🍕", "Fish stew": "🍲", "Grilled fish": "🍢",
  "Jar of sardines": "🥫", Passata: "🫙", "Pickled onions": "🧆", Coins: "🪙",
  Olives: "🫒", "Olive oil": "🏺", "Fried fish": "🍤",
};

/** how much each food fills you up (the hunger bar runs 0..100) */
export const FOOD: Record<string, number> = { Bread: 25, Pizza: 55, "Fish stew": 65, "Grilled fish": 20, Tomato: 4, Onion: 2, Olives: 3, "Fried fish": 45 };

/** where a recipe is made */
export type Station = "quern" | "oven" | "pot" | "press" | "jars";
export const STATION_NAME: Record<Station, string> = { quern: "Hand mill", oven: "Bread oven", pot: "Stew pot", press: "Olive press", jars: "Preserving bench" };

export type Recipe = { out: string; n: number; at: Station; needs: Record<string, number>; secs: number };
export const RECIPES: Recipe[] = [
  { out: "Flour", n: 1, at: "quern", needs: { Wheat: 3 }, secs: 3 },
  { out: "Bread", n: 1, at: "oven", needs: { Flour: 2 }, secs: 8 },
  { out: "Pizza", n: 1, at: "oven", needs: { Flour: 1, Tomato: 2, Basil: 1 }, secs: 10 },
  { out: "Fish stew", n: 1, at: "pot", needs: { Fish: 2, Tomato: 2, Onion: 1 }, secs: 12 },
  { out: "Grilled fish", n: 1, at: "pot", needs: { Fish: 1 }, secs: 5 },
  // the preserving bench (bought: game/property.ts): jars keep, so they sell best and travel in crates
  { out: "Jar of sardines", n: 1, at: "jars", needs: { Fish: 3 }, secs: 10 },
  { out: "Passata", n: 1, at: "jars", needs: { Tomato: 4, Basil: 1 }, secs: 10 },
  { out: "Pickled onions", n: 1, at: "jars", needs: { Onion: 3 }, secs: 8 },
  { out: "Fried fish", n: 1, at: "pot", needs: { Fish: 1, "Olive oil": 1 }, secs: 6 },
  { out: "Olive oil", n: 1, at: "press", needs: { Olives: 8 }, secs: 10 },
];

export const has = (bag: Record<string, number>, needs: Record<string, number>) => Object.entries(needs).every(([k, n]) => (bag[k] ?? 0) >= n - 1e-6);
export function take(bag: Record<string, number>, needs: Record<string, number>) {
  for (const [k, n] of Object.entries(needs)) { bag[k] = (bag[k] ?? 0) - n; if (bag[k]! <= 1e-6) delete bag[k]; }
}
export const give = (bag: Record<string, number>, k: string, n = 1) => { bag[k] = (bag[k] ?? 0) + n; };

/** the fish of these waters: deeper water, bigger fish */
export type Species = { name: string; min: number; max: number; deep: number; pull: number; rgb: [number, number, number]; belly: [number, number, number] };
export const SPECIES: Species[] = [
  { name: "Sardine", min: 14, max: 22, deep: 0, pull: 1, rgb: [0.42, 0.52, 0.6], belly: [0.85, 0.87, 0.88] },
  { name: "Mackerel", min: 25, max: 38, deep: 0.8, pull: 2, rgb: [0.22, 0.42, 0.4], belly: [0.88, 0.88, 0.84] },
  { name: "Sea bream", min: 25, max: 45, deep: 1.2, pull: 2, rgb: [0.62, 0.62, 0.58], belly: [0.9, 0.86, 0.78] },
  { name: "Red mullet", min: 18, max: 30, deep: 0.5, pull: 1, rgb: [0.78, 0.36, 0.3], belly: [0.93, 0.8, 0.72] },
  { name: "Sea bass", min: 35, max: 70, deep: 1.6, pull: 3, rgb: [0.5, 0.54, 0.56], belly: [0.9, 0.9, 0.88] },
];
/** a fish for water this deep (metres under the bobber), and how long it is */
export function bite(depth: number, r = Math.random) {
  const ok = SPECIES.filter((s) => s.deep <= depth + 0.2);
  const s = ok[Math.floor(r() * ok.length)] ?? SPECIES[0]!;
  return { s, cm: Math.round(s.min + (s.max - s.min) * Math.pow(r(), 1.6)) };
}
