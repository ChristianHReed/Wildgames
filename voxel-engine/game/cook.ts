/**
 * Cook anything: every food and ingredient can go in the stew pot or the bread oven, alone or with any others, any
 * number of each. A mix that is exactly what a recipe needs (items.ts RECIPES) makes that recipe; anything else makes
 * a dish of its own, named after what went in: "Boiled apple", "2 tomatoes, crab & lemon stew", "Peach & flour bake".
 *
 * There are far too many mixes to list, so a dish is its name: the bag, the boxes, the saves and online play keep
 * things by name, and `dishOf` reads what is in it (and where it was cooked) back out of the name. What it fills,
 * fetches and how it looks follow from that. A dish put back in the pot counts as what is in it, so cooking on from
 * a stew adds to the stew.
 *
 * Preserved food (jars, dried things, cheese) can be eaten as it is, but fills you more in a dish (`IN_DISH`), and it
 * stands in for fresh food in the recipes (`withKept`): passata for the tomatoes on a pizza, dried fish in a stew.
 *
 * Adding a food to the game: give it a line in `WORDS` (and in `RAW_FILL` if it can't be eaten raw).
 * `npm run recipes` checks both, and that every name reads back.
 */
import { FOOD, ICONS, RECIPES, type Recipe, type Station } from "./items";
import { CROPS, CROP_RAW, FINE_WORDS, cropOf, fineOf, isFine, plainOf } from "./crops";

/** what goes in a dish (item → how many), in the order a dish's name lists them; [one, several] */
const WORDS: Record<string, readonly [string, string]> = {
  Fish: ["fish", "fish"], Crab: ["crab", "crabs"], Squid: ["squid", "squid"], Octopus: ["octopus", "octopuses"],
  Lobster: ["lobster", "lobsters"], Tuna: ["tuna", "tuna"], Swordfish: ["swordfish", "swordfish"],
  Tomato: ["tomato", "tomatoes"], Onion: ["onion", "onions"], Olives: ["olive", "olives"],
  Apple: ["apple", "apples"], Cherries: ["cherry", "cherries"], Peach: ["peach", "peaches"], Orange: ["orange", "oranges"],
  Lemon: ["lemon", "lemons"], Coconut: ["coconut", "coconuts"], Blueberries: ["blueberry", "blueberries"],
  Wheat: ["wheat", "wheat"], Flour: ["flour", "flour"], Basil: ["basil", "basil"], "Olive oil": ["olive oil", "olive oil"], Salt: ["salt", "salt"],
  "Dried fish": ["dried fish", "dried fish"], "Sun-dried tomatoes": ["sun-dried tomato", "sun-dried tomatoes"], "Dried herbs": ["dried herb", "dried herbs"],
  "Jar of sardines": ["sardine", "sardines"], "Jar of tuna": ["jarred tuna", "jarred tuna"], Passata: ["passata", "passata"], "Pickled onions": ["pickled onion", "pickled onions"],
  Bread: ["bread", "bread"], Pizza: ["pizza", "pizzas"], "Fish stew": ["fish stew", "fish stews"], "Seafood stew": ["seafood stew", "seafood stews"],
  "Grilled fish": ["grilled fish", "grilled fish"], "Fried fish": ["fried fish", "fried fish"], "Grilled octopus": ["grilled octopus", "grilled octopuses"],
  "Fried squid": ["fried squid", "fried squid"], "Boiled crab": ["boiled crab", "boiled crabs"],
  // (new foods go at the end: a dish is kept by its name, which lists them in this order)
  Egg: ["egg", "eggs"], Milk: ["milk", "milk"], "Goat's cheese": ["goat's cheese", "goat's cheese"], Omelette: ["omelette", "omelettes"], Grapes: ["grape", "grapes"], Wine: ["wine", "wine"],
  Carrot: cropOf("Carrot").words, Strawberries: cropOf("Strawberries").words, Watermelon: cropOf("Watermelon").words, Pumpkin: cropOf("Pumpkin").words, Cabbage: cropOf("Cabbage").words,
  "Vegetable stew": ["vegetable stew", "vegetable stews"], "Pumpkin soup": ["pumpkin soup", "pumpkin soups"], "Strawberry jam": ["strawberry jam", "strawberry jam"], Sauerkraut: ["sauerkraut", "sauerkraut"],
  ...FINE_WORDS,
  "Smoked fish": ["smoked fish", "smoked fish"], "Smoked tuna": ["smoked tuna", "smoked tuna"], "Smoked cheese": ["smoked cheese", "smoked cheeses"], Honey: ["honey", "honey"], "Honey cake": ["honey cake", "honey cakes"],
};
/** everything that can be cooked */
export const COOKABLE = Object.keys(WORDS);
const BY_WORD = new Map(COOKABLE.flatMap((k) => WORDS[k]!.map((w) => [w, k] as const)));

/** a food of another setting (medieval/terms.ts), to cook with like the rest */
export function addFood(k: string, words: readonly [string, string]) {
  if (WORDS[k]) return;
  WORDS[k] = words; COOKABLE.push(k); for (const w of words) BY_WORD.set(w, k);
}

/** how filling the things you can't eat as they are become in a dish (the rest: FOOD) */
export const RAW_FILL: Record<string, number> = {
  Fish: 14, Crab: 20, Squid: 14, Octopus: 24, Lobster: 30, Tuna: 45, Swordfish: 60,
  ...CROP_RAW, Flour: 10, Salt: 0, "Olive oil": 8, "Dried herbs": 2,
  Egg: 10, Wine: 4,
};
/** what is put up to keep fills you more in a dish than eaten as it is (FOOD) */
export const IN_DISH: Record<string, number> = {
  "Jar of sardines": 45, "Jar of tuna": 28, "Dried fish": 24, Passata: 18, "Sun-dried tomatoes": 9, "Pickled onions": 9, "Dried herbs": 2, "Goat's cheese": 32, "Strawberry jam": 17, Sauerkraut: 18, "Smoked fish": 32, "Smoked tuna": 34, "Smoked cheese": 35, Honey: 14,
};
const inDish = (k: string) => IN_DISH[k] ?? FOOD[k] ?? RAW_FILL[k] ?? 0;
export const canFill = (k: string) => k in RAW_FILL || k in FOOD;

/**
 * Jars and dried food that stand in for fresh things in a recipe, and how many of the fresh one each is worth
 * (what went into it). The ones that fetch least are used first.
 */
export const STANDS_IN: Record<string, { item: string; n: number }[]> = {
  Fish: [{ item: "Dried fish", n: 2 }, { item: "Jar of sardines", n: 3 }, { item: "Jar of tuna", n: 2 }, { item: "Smoked fish", n: 2 }],
  Tomato: [{ item: "Sun-dried tomatoes", n: 3 }, { item: "Passata", n: 4 }],
  Onion: [{ item: "Pickled onions", n: 3 }],
  Basil: [{ item: "Dried herbs", n: 2 }],
  Cabbage: [{ item: "Sauerkraut", n: 2 }],
};
// (a fine crop cooks like a plain one, and goes in before anything put up to keep)
for (const c of CROPS) STANDS_IN[c.crop] = [{ item: fineOf(c.crop), n: 1 }, ...(STANDS_IN[c.crop] ?? [])];
/** the fresh thing a preserved one stands in for, if any */
export const standsFor = (k: string) => isFine(k) ? plainOf(k) : Object.keys(STANDS_IN).find((f) => STANDS_IN[f]!.some((s) => s.item === k));
/**
 * A recipe with what is in the bag: fresh things first, then fine ones, and in the pot and the oven jars or dried food for
 * what is still short. What can't be made up either way stays as the recipe has it.
 */
export function withKept(r: Recipe, bag: Mix): Recipe {
  if (r.fresh || holds(bag, r.needs)) return r;
  const needs: Mix = {}, any = cooksAnything(r.at);
  for (const [k, n] of Object.entries(r.needs)) {
    const kept: Mix = {}; let short = n - Math.floor(bag[k] ?? 0);
    for (const s of STANDS_IN[k] ?? []) if (short > 0 && (any || isFine(s.item))) {
      const c = Math.min(Math.ceil(short / s.n), Math.floor(bag[s.item] ?? 0));
      if (c > 0) { kept[s.item] = c; short -= c * s.n; }
    }
    if (short > 0 || !Object.keys(kept).length) { needs[k] = n; continue; }
    // (a jar may cover more than was short: then fewer fresh ones go in)
    const fresh = Math.floor(bag[k] ?? 0) + short;
    if (fresh > 0) needs[k] = fresh;
    Object.assign(needs, kept);
  }
  return { ...r, needs };
}

export type Mix = Record<string, number>;
export type CookAt = "pot" | "oven";
export type Dish = { at: CookAt; parts: Mix };
export const cooksAnything = (at: Station): at is CookAt => at === "pot" || at === "oven";

/** made by a recipe already, so cooking it again adds nothing but the company it is in */
const MADE = new Set(RECIPES.map((r) => r.out).filter((k) => k !== "Flour"));
/** cooked food (not the jars and dried things) */
const MEAL = new Set(RECIPES.filter((r) => r.at === "pot" || r.at === "oven").map((r) => r.out));

// ── names ──

const counted = (k: string, n: number) => (n > 1 ? `${n} ${WORDS[k]![1]}` : WORDS[k]![0]);
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} & ${l[l.length - 1]}` : l[0]!);
const inOrder = (parts: Mix) => COOKABLE.filter((k) => (parts[k] ?? 0) >= 1);

/** the dish's full name: what it is kept by */
export function dishName({ at, parts }: Dish) {
  const ks = inOrder(parts), words = ks.map((k) => counted(k, parts[k]!));
  if (ks.length > 1) return upper(`${list(words)} ${at === "pot" ? "stew" : "bake"}`);
  const k = ks[0]!, how = at === "pot" ? (MEAL.has(k) ? "Reheated" : "Boiled") : k === "Bread" ? "Toasted" : "Baked";
  return `${how} ${words[0]}`;
}

function readParts(text: string): Mix | null {
  const parts: Mix = {};
  for (const bit of text.split(/, | & /)) {
    const m = /^(?:(\d{1,4}) )?(.+)$/.exec(bit), k = m && BY_WORD.get(m[2]!);
    if (!k || parts[k]) return null;
    parts[k] = m![1] ? +m![1] : 1;
  }
  return parts;
}
const read = new Map<string, Dish | null>();
/** what is in a dish, from its name; null for anything that isn't one (a plain item, a recipe's food) */
export function dishOf(name: string): Dish | null {
  const got = read.get(name); if (got !== undefined) return got;
  let d: Dish | null = null;
  if (!(name in ICONS)) {
    const s = name.toLowerCase(), many = /^(.+) (stew|bake)$/.exec(s), one = /^(boiled|reheated|baked|toasted) (.+)$/.exec(s);
    const tries: [CookAt, string][] = [];
    if (many) tries.push([many[2] === "stew" ? "pot" : "oven", many[1]!]);
    if (one) tries.push([one[1] === "boiled" || one[1] === "reheated" ? "pot" : "oven", one[2]!]);
    // (only a name this file would write itself counts, so one dish never goes by two names)
    for (const [at, text] of tries) { const parts = readParts(text); if (parts && dishName({ at, parts }) === name) { d = { at, parts }; break; } }
  }
  if (read.size > 2000) read.clear();
  read.set(name, d);
  return d;
}

/** a name short enough to show: a dish of many things lists the first few */
export function label(name: string) {
  const d = dishOf(name); if (!d) return name;
  const ks = inOrder(d.parts);
  if (ks.length <= 4) return name;
  return upper(`${ks.slice(0, 3).map((k) => counted(k, d.parts[k]!)).join(", ")} & ${ks.length - 3} more ${d.at === "pot" ? "stew" : "bake"}`);
}
export const iconOf = (k: string) => { const d = dishOf(k); return d ? (d.at === "pot" ? "🍲" : "🥧") : ICONS[k]; };

// ── what a dish is worth ──

const holds = (parts: Mix, needs: Mix) => Object.entries(needs).every(([k, n]) => (parts[k] ?? 0) >= n);
/**
 * A dish's worth, from its parts' (`of`: how filling, or the price): cooking raw things adds to them, and so does
 * each different thing in it. A recipe with extras in is never worth less than the recipe and the extras.
 */
export function worth({ at, parts }: Dish, of: (k: string) => number) {
  const sum = (p: Mix) => Object.entries(p).reduce((a, [k, n]) => a + n * of(k) * (MADE.has(k) ? 1 : 1.3), 0);
  let best = sum(parts) * Math.min(1.4, 1 + 0.08 * (Object.keys(parts).length - 1));
  for (const r0 of RECIPES) if (r0.at === at) {
    const r = withKept(r0, parts); if (!holds(parts, r.needs)) continue;
    const rest = { ...parts }; for (const [k, n] of Object.entries(r.needs)) rest[k]! -= n;
    best = Math.max(best, of(r.out) * r.n + sum(rest));
  }
  return Math.max(1, Math.round(best));
}
/** how much eating it fills you up (0: not something you eat as it is) */
export function fillOf(k: string) {
  const d = dishOf(k);
  return d ? Math.min(100, worth(d, inDish)) : (FOOD[k] ?? 0);
}

// ── cooking ──

/** what cooking `mix` (things from the bag, dishes too) at a station makes; null: nothing in it, or it is that dish already */
export function cookMix(mix: Mix, at: CookAt): Recipe | null {
  const parts: Mix = {}, needs: Mix = {};
  for (const [k, n] of Object.entries(mix)) {
    if (!(n >= 1)) continue;
    const inside = WORDS[k] ? { [k]: 1 } : dishOf(k)?.parts;
    if (!inside) continue;
    needs[k] = n;
    for (const [p, m] of Object.entries(inside)) parts[p] = (parts[p] ?? 0) + m * n;
  }
  const kinds = Object.keys(parts).length;
  if (!kinds) return null;
  const known = RECIPES.find((r) => r.at === at && Object.keys(r.needs).length === kinds && Object.entries(r.needs).every(([k, n]) => parts[k] === n));
  if (known) return { ...known, needs };
  const out = dishName({ at, parts });
  return needs[out] ? null : { out, n: 1, at, needs, secs: Math.min(16, 5 + kinds) };
}
/** the recipe that makes `out` at a station: a listed one, or a dish's own (reloading, or a friend online cooking) */
export function recipeOf(out: string, at: string): Recipe | null {
  const known = RECIPES.find((r) => r.out === out && r.at === at); if (known) return known;
  const d = dishOf(out);
  return d && d.at === at ? cookMix(d.parts, d.at) : null;
}
export const cookable = (k: string) => k in WORDS || !!dishOf(k);
