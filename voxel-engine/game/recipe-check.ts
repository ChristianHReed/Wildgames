/**
 * The survival loop's ladder, checked as data (the "check it" step of skills/voxel-game-design):
 *  - every recipe's ingredients can be had: bought, caught, grown, picked or cooked from things that can;
 *  - no recipe needs its own output, or only things made later from it;
 *  - every food and every priced thing can be had (nothing sells that nobody can get);
 *  - every food and ingredient cooks in the pot and the oven, alone and with any others (game/cook.ts): the dish's name
 *    reads back to what went in, it fills you up and it sells for no less than its ingredients;
 *  - preserved food can be eaten, fills more in a dish, and stands in for fresh food in the recipes;
 *  - what the islands pay (game/demand.ts), over a whole year: nothing from a shop sells back for more than it cost, every
 *    good sells everywhere, every island has things it pays more and less for;
 *  - the delivery jobs (game/jobs.ts), over a whole year: what they ask for can be had, they pay more than the stall, and
 *    every board has one that needs no more than the rowboat or the ferry;
 *  - the hunger clock against the day: how long a full bar lasts, and how much food a day of play takes.
 *
 *   npm run recipes
 * Exit code 1 when something can't be had. Add a new source of items to SOURCES below when the game gains one.
 */
import { RECIPES, FOOD } from "./items";
import { SHOP, PRICES, PRESERVED, priceOf } from "./economy";
import { SPECIES } from "./catches";
import { SEEDS } from "./kit";
import { CROPS, FINE_PRICE, fineChance, fineOf, inSeason, paceOf } from "./crops";
import { YARD } from "./yard";
import { COOKABLE, IN_DISH, STANDS_IN, canFill, cookMix, cooksAnything, withKept, dishOf, dishName, fillOf, type Mix } from "./cook";
import { KEEPS, SPOILED } from "./pantry";
import { useOf, buyBack } from "./things";
import { GIFTS } from "./flock";
import { takes } from "./storage";
import { pricesNow, TRADING, wants } from "./demand";
import { lotAt, type Market } from "./economy";
import { offers, REP } from "./jobs";
import { isParcel } from "./parcels";
import { DAYS } from "./seasons";

/** where things come from without a recipe, and how (the game's code is the source of truth: keep this in step) */
const SOURCES: Record<string, string[]> = {
  shop: Object.values(SHOP).flatMap((l) => l.map((s) => s.item)),
  "fishing and crab pots (catches.ts)": SPECIES.map((s) => s.item),
  "the garden (seeds → crops)": SEEDS.flatMap((s) => [s.crop, fineOf(s.crop)]),
  "planted trees and bushes (yard.ts)": YARD.filter((y) => y.fruit).map((y) => y.fruit!),
  "olive trees (olives.ts)": ["Olives"],
  "the axe": ["Wood"],
  "the animals (flock.ts)": Object.values(GIFTS).map((g) => g.item),
  "the vines on Vinara (vines.ts)": ["Grapes"],
  "the sickle and the scythe (meadow flowers)": ["Flowers"],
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

// the garden's crops (crops.ts): a seed in some shop, a price that pays for it, and something to grow in every season
for (const c of CROPS) {
  const cost = Math.min(...Object.values(SHOP).flatMap((l) => l.filter((s) => s.item === c.seed).map((s) => s.price)));
  if (!isFinite(cost)) problems.push(`no shop sells ${c.seed}`);
  if (!c.again && c.crop !== "Wheat" && c.price * c.gives <= cost * 0.65) problems.push(`${c.crop} sells for less than its seed costs`);
  if (PRICES[c.crop] !== c.price || PRICES[fineOf(c.crop)] !== c.price * FINE_PRICE) problems.push(`${c.crop} is priced twice: crops.ts and economy.ts disagree`);
  if (withKept({ out: "x", n: 1, at: "jars", needs: { [c.crop]: 2 }, secs: 1 }, { [fineOf(c.crop)]: 2 }).needs[fineOf(c.crop)] !== 2) problems.push(`a fine ${c.crop} can't be put in a jar`);
  for (let s = 0; s < 4; s++) {
    if (inSeason(c.crop, s) !== (paceOf(c.crop, s) > 1)) problems.push(`${c.crop} grows out of step with its seasons`);
    if (!inSeason(c.crop, s) && fineChance(c.crop, s, 1, true, 1)) problems.push(`${c.crop} comes up fine out of season`);
  }
}
for (let s = 0; s < 4; s++) if (CROPS.filter((c) => inSeason(c.crop, s)).length < 2) problems.push(`fewer than two crops grow well in season ${s}`);

// anything cooks with anything: every single thing, pair and three, and many bigger mixes with several of each
const NOT_FOOD = new Set(["Wood", "Wool", "Flowers", "Compost", SPOILED, ...SEEDS.map((s) => s.item)]);
for (const k of have.keys()) if (!NOT_FOOD.has(k) && !COOKABLE.includes(k)) problems.push(`"${k}" can't be cooked: give it a line in cook.ts WORDS (or in NOT_FOOD here)`);
for (const k of COOKABLE) if (!canFill(k)) problems.push(`"${k}" has no filling value for a dish: cook.ts RAW_FILL`);
let mixes = 0;
const tryMix = (mix: Mix) => {
  for (const at of ["pot", "oven"] as const) {
    mixes++;
    const what = `${Object.entries(mix).map(([k, n]) => `${n} ${k}`).join(" + ")} in the ${at}`, r = cookMix(mix, at);
    if (!r) { problems.push(`${what}: makes nothing`); continue; }
    const cost = Object.entries(mix).reduce((a, [k, n]) => a + (PRICES[k] ?? 0) * n, 0);
    if (!RECIPES.some((x) => x.out === r.out)) {
      const d = dishOf(r.out), same = d && d.at === at && Object.keys(d.parts).length === Object.keys(mix).length && Object.entries(mix).every(([k, n]) => d.parts[k] === n);
      if (!same || dishName(d) !== r.out) problems.push(`${what}: "${r.out}" doesn't read back`);
    }
    if (!(fillOf(r.out) >= 1)) problems.push(`${what}: ${r.out} can't be eaten`);
    if (priceOf(r.out) * r.n < cost) problems.push(`${what}: ${r.out} sells for ${priceOf(r.out)}, its ingredients for ${cost}`);
  }
};
COOKABLE.forEach((a, i) => { tryMix({ [a]: 1 }); tryMix({ [a]: 3 }); COOKABLE.slice(i + 1).forEach((b, j) => { tryMix({ [a]: 1, [b]: 1 }); COOKABLE.slice(i + j + 2).forEach((c) => tryMix({ [a]: 1, [b]: 1, [c]: 1 })); }); });
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let k = 0; k < 5000; k++) { const p = rnd(); const mix: Mix = {}; for (const c of COOKABLE) if (rnd() < p) mix[c] = 1 + Math.floor(rnd() * 12); if (Object.keys(mix).length) tryMix(mix); }
tryMix(Object.fromEntries(COOKABLE.map((k) => [k, 1])));
console.log(`${COOKABLE.length} foods and ingredients cook alone or together: ${mixes} mixes tried in the pot and the oven`);
// cooking on from a dish adds to it
const first = cookMix({ Apple: 2, Fish: 1 }, "pot")!, then = cookMix({ [first.out]: 2, Onion: 1 }, "oven")!;
if (then.out !== dishName({ at: "oven", parts: { Fish: 2, Apple: 4, Onion: 1 } })) problems.push(`cooking on from ${first.out} made ${then.out}`);
for (const k of have.keys()) if (dishOf(k)) problems.push(`"${k}" is read as a dish`);

// preserved food: eaten as it is it fills you, but less than in any dish; and every recipe that takes it in place of fresh
// food is worth making (more filling than eating what went in)
for (const k of PRESERVED) if (k !== "Olive oil" && k !== "Wine") { // (those two are for cooking with)
  if (!FOOD[k]) problems.push(`preserved "${k}" can't be eaten`);
  if (!((IN_DISH[k] ?? 0) > FOOD[k]!)) problems.push(`preserved "${k}" is no more filling in a dish: cook.ts IN_DISH`);
  for (const at of ["pot", "oven"] as const) if (!(fillOf(cookMix({ [k]: 1 }, at)!.out) > fillOf(k))) problems.push(`"${k}" cooked in the ${at} fills no more than eaten as it is`);
}
let swaps = 0;
for (const r of RECIPES) if (cooksAnything(r.at) && !r.fresh) {
  let bags: Mix[] = [{}];
  for (const [k, n] of Object.entries(r.needs)) {
    const ways: Mix[] = [{ [k]: n }, ...(STANDS_IN[k] ?? []).flatMap((s) => Array.from({ length: n }, (_, f): Mix => ({ ...(f ? { [k]: f } : {}), [s.item]: 9 })))];
    bags = bags.flatMap((b) => ways.map((w) => ({ ...b, ...w })));
  }
  for (const bag of bags) {
    const { needs } = withKept(r, bag), what = `${r.out} from ${JSON.stringify(needs)}`; swaps++;
    if (Object.entries(needs).some(([k, n]) => !(n >= 1) || (bag[k] ?? 0) < n)) problems.push(`${what}: more than the bag has (${JSON.stringify(bag)})`);
    for (const [k, n] of Object.entries(r.needs)) if ((needs[k] ?? 0) + (STANDS_IN[k] ?? []).reduce((a, s) => a + (needs[s.item] ?? 0) * s.n, 0) < n) problems.push(`${what}: short of ${k}`);
    const raw = Object.entries(needs).reduce((a, [k, n]) => a + fillOf(k) * n, 0);
    if (needs !== r.needs && fillOf(r.out) <= raw) problems.push(`${what}: fills ${fillOf(r.out)}, eating what goes in ${raw}`);
    const mix = cookMix(needs, r.at as "pot" | "oven");
    if (mix && fillOf(mix.out) < fillOf(r.out)) problems.push(`${what}: mixed by hand it fills less (${fillOf(mix.out)})`);
  }
}
console.log(`preserved food stands in for fresh: ${swaps} ways to make the pot and oven recipes`);

// nothing you can hold is a dead end: it can be eaten, or the bag says what it is for; a market takes it (but for what
// went off: that is the compost heap's); and all food that goes off can be put in a crate or a barrel to keep longer
for (const k of new Set([...have.keys(), ...YARD.map((y) => y.item), ...SEEDS.map((s) => s.item)])) {
  if (!fillOf(k) && !useOf(k)) problems.push(`"${k}" can't be eaten and the bag doesn't say what it is for: things.ts useOf`);
  if (k !== SPOILED && k !== "Flowers" && !priceOf(k) && !buyBack(k)) problems.push(`"${k}" can't be sold: economy.ts PRICES or things.ts buyBack`);
}
for (const k of [...Object.keys(KEEPS), SPOILED]) if (!takes("crate", k) && !takes("barrel", k)) problems.push(`"${k}" goes off but fits in no crate or barrel: storage.ts HOLDS`);

// what the islands pay, and the jobs on their boards, every day of a year at the best good name
const cost = new Map<string, number>();
for (const l of Object.values(SHOP)) for (const g of l) cost.set(g.item, Math.min(cost.get(g.item) ?? Infinity, g.price));
const YEAR = DAYS * 4, top = REP[REP.length - 1]!.add, kinds: Record<string, number> = {}, paid: Record<string, number[]> = {};
for (let day = 0; day < YEAR; day++) for (const isle of TRADING) for (const hour of [6, 12, 20]) {
  const m: Market = { x: 0, z: 0, name: isle, prices: pricesNow(isle, day, hour, 1 + top) }, at = `${isle} on day ${day} at ${hour}:00`;
  for (const [k, c] of cost) if (lotAt(m, k, 100) >= c * 100) problems.push(`${k}: bought for ${c}, 100 sell for ${lotAt(m, k, 100)} (${at})`);
  for (const k of Object.keys(PRICES)) if (!(lotAt(m, k, 1) >= 1)) problems.push(`"${k}" can't be sold: ${at}`);
  const w = wants(isle, day, hour);
  if (w.up.length < 5 || !w.down.length) problems.push(`${at}: pays more for ${w.up.length} things and less for ${w.down.length}`);
  for (const dist of [300, 1500]) {
    const jobs = offers(isle, day, hour, () => dist);
    if (!jobs.some((j) => j.kind === "errand" || j.kind === "supply")) problems.push(`${at}: no job without a bigger boat`);
    if (new Set(jobs.map((j) => j.id)).size !== jobs.length) problems.push(`${at}: two jobs with one id`);
    for (const j of jobs) {
      if (hour === 12) { kinds[j.kind] = (kinds[j.kind] ?? 0) + 1; (paid[j.kind] ??= []).push(j.pay); }
      if (!(j.pay > 0)) problems.push(`${at}: ${j.id} pays ${j.pay}`);
      if (j.kind !== "passenger" && j.to === isle && j.kind !== "supply") problems.push(`${at}: ${j.id} goes nowhere`);
      if (j.kind === "supply") {
        const t: Market = { x: 0, z: 0, name: j.to, prices: pricesNow(j.to, day, 12) };
        if (!have.has(j.item!)) problems.push(`${at}: asks for ${j.item}, which can't be had`);
        if (j.pay <= lotAt(t, j.item!, j.n!)) problems.push(`${at}: pays ${j.pay} for ${j.n} ${j.item}, the stall ${lotAt(t, j.item!, j.n!)}`);
      } else if (j.item && (!isParcel(j.item) || !takes("crate", j.item) || !useOf(j.item) || priceOf(j.item))) problems.push(`${at}: ${j.item} isn't a parcel that fits a crate`);
    }
  }
}
console.log(`a year of prices and boards on ${TRADING.length} islands: ${Object.entries(kinds).map(([k, n]) => `${n / 2} ${k} (${Math.min(...paid[k]!)} to ${Math.max(...paid[k]!)} coins)`).join(", ")}`);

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
