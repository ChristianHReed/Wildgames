/**
 * The survival loop's ladder, checked as data (the "check it" step of skills/voxel-game-design):
 *  - every recipe's ingredients can be had: bought, caught, grown, picked or cooked from things that can;
 *  - no recipe needs its own output, or only things made later from it;
 *  - every food and every priced thing can be had (nothing sells that nobody can get);
 *  - the hunger clock against the day: how long a full bar lasts, and how much food a day of play takes.
 *
 *   npm run recipes
 * Exit code 1 when something can't be had. Add a new source of items to SOURCES below when the game gains one.
 */
import { RECIPES, FOOD } from "./items";
import { SHOP, PRICES } from "./economy";
import { SPECIES } from "./catches";
import { SEEDS } from "./kit";
import { YARD } from "./yard";
import { SPOILED } from "./pantry";

/** where things come from without a recipe, and how (the game's code is the source of truth: keep this in step) */
const SOURCES: Record<string, string[]> = {
  shop: Object.values(SHOP).flatMap((l) => l.map((s) => s.item)),
  "fishing and crab pots (catches.ts)": SPECIES.map((s) => s.item),
  "the garden (seeds → crops)": SEEDS.map((s) => s.crop),
  "planted trees and bushes (yard.ts)": YARD.filter((y) => y.fruit).map((y) => y.fruit!),
  "olive trees (olives.ts)": ["Olives"],
  "the axe": ["Wood"],
  "food left to spoil (pantry.ts)": [SPOILED],
};

const have = new Map<string, string>();
for (const [how, items] of Object.entries(SOURCES)) for (const k of items) if (!have.has(k)) have.set(k, how);
// grow the set: a recipe whose needs are all had makes its output (until nothing new appears)
const made = new Map<string, number>(); // output → round first made
for (let round = 1, grew = true; grew; round++) {
  grew = false;
  for (const r of RECIPES) if (!have.has(r.out) && Object.keys(r.needs).every((k) => have.has(k))) { have.set(r.out, `${r.at} (round ${round})`); made.set(r.out, round); grew = true; }
}

const problems: string[] = [];
for (const r of RECIPES) {
  const missing = Object.keys(r.needs).filter((k) => !have.has(k));
  if (missing.length) problems.push(`${r.out} at the ${r.at}: needs ${missing.join(", ")}, which can't be had`);
  if (r.needs[r.out]) problems.push(`${r.out} needs itself`);
}
for (const k of Object.keys(FOOD)) if (!have.has(k)) problems.push(`food "${k}" can't be had`);
for (const k of Object.keys(PRICES)) if (!have.has(k)) problems.push(`"${k}" has a price but can't be had`);

// the clock: game/game.ts — the bar runs 0..100 and empties in 15 minutes; a day is ~24 minutes (game/seasons.ts)
const BAR_MIN = 15, DAY_MIN = 24;
const best = Object.entries(FOOD).sort((a, b) => b[1] - a[1]);
const perDay = (100 * DAY_MIN) / BAR_MIN;
console.log(`${have.size} things can be had: ${[...have.values()].filter((h) => !h.includes("round")).length} gathered or bought, ${made.size} made (${Math.max(0, ...made.values())} recipe steps deep at most)`);
console.log(`hunger: a full bar lasts ${BAR_MIN} min, a day ${DAY_MIN} min, so a day takes ~${Math.round(perDay)} points of food: ${best.slice(0, 3).map(([k, v]) => `${(perDay / v).toFixed(1)} × ${k}`).join(", ")}, or ${(perDay / FOOD.Bread!).toFixed(1)} × Bread`);
for (const r of RECIPES) {
  const worth = Object.entries(r.needs).reduce((a, [k, n]) => a + (PRICES[k] ?? 0) * n, 0), out = (PRICES[r.out] ?? 0) * r.n;
  if (out && worth && out < worth) console.log(`  note: ${r.out} sells for ${out}, less than its ingredients (${worth})`);
}
if (problems.length) { for (const p of problems) console.log(`FAIL ${p}`); process.exitCode = 1; }
else console.log("PASS: every recipe, food and priced thing can be had");
