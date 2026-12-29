/**
 * Food keeps, or it goes off. Fresh things (fish and the rest of the catch, ripe vegetables, cooked food) last a
 * while in your bag and then spoil one by one into Spoiled food (the compost heap by your garden turns it into compost). What is put up
 * keeps: jars, oil, salt, flour and grain, and anything dried on the drying rack.
 *
 * Where you keep it matters:
 *  - in your bag, food lasts its plain time (`KEEPS`, game seconds)
 *  - in a crate, produce and bread last 3× as long; in a barrel, the catch lasts 2× as long
 *  - a barrel with salt in it (1 salt for every 6 of what it keeps) keeps the catch, and raw meat, for good
 *  - by hand, 1 salt turns 3 fish or 3 pieces of meat into salt fish and salt meat, which keep anywhere (`SALTS`, The Realm)
 *  - on the shelves of your home store (the shed), everything lasts 3× as long
 *  - the store, and crates and barrels by your house, once you have a cellar (bought at Vinara) last 4× longer again
 *
 * How old a stack is, is kept per kind: adding n fresh ones to m that are a minutes old makes them a·m/(m+n) old,
 * so topping up freshens the stack. Moving things between your bag and a box takes their age along.
 */
import { SEAFOOD } from "./economy";
import { dishOf } from "./cook";
import { CROP_KEEPS } from "./crops";

/** how long fresh things keep in the bag (game seconds); anything not here keeps for good */
export const KEEPS: Record<string, number> = {
  Fish: 420, Crab: 420, Squid: 360, Octopus: 360, Lobster: 420, Tuna: 420, Swordfish: 420,
  ...CROP_KEEPS, Olives: 1800, "Vegetable stew": 720, "Pumpkin soup": 720,
  Bread: 1200, Pizza: 720, "Fish stew": 720, "Grilled fish": 540, "Fried fish": 540, "Seafood stew": 720,
  "Grilled octopus": 540, "Fried squid": 540, "Boiled crab": 540,
  Egg: 3600, Milk: 900, Omelette: 720, "Honey cake": 1800, Grapes: 1800,
  Apple: 3600, Cherries: 1200, Peach: 1500, Orange: 3600, Lemon: 4800, Coconut: 7200, Blueberries: 900,
};
/** ... and any dish you made up keeps as long as a stew */
export const keepsOf = (k: string): number | undefined => KEEPS[k] ?? (dishOf(k) ? KEEPS["Fish stew"] : undefined);
/** what can be salted by hand, what it becomes and how many each one makes (none in the islands: medieval/terms.ts fills it) */
export const SALTS: Record<string, { out: string; n: number }> = {};
/** how many 1 salt does by hand, and in a barrel */
export const PER_SALT = 3, PER_SALT_KEG = 6;
/** what salt in a barrel keeps */
export const CURED = new Set<string>(SEAFOOD);
/** how much salt a barrel wants for what is in it, and is still short of */
export function kegSalt(items: Record<string, number>) {
  let n = 0; for (const k of CURED) n += items[k] ?? 0;
  const need = Math.ceil(n / PER_SALT_KEG); return { need, short: Math.max(0, need - (items.Salt ?? 0)) };
}
/** salting n of k by hand with so much salt: how many get done, the salt it takes and what comes of it */
export function saltDown(k: string, n: number, salt: number) {
  const s = SALTS[k]; if (!s) return null;
  const done = Math.min(Math.floor(n), Math.floor((Math.floor(salt) * PER_SALT) / s.n)); // (a big fish is cut up, and each piece wants its salt)
  return { done, salt: Math.ceil((done * s.n) / PER_SALT), out: s.out, makes: done * s.n };
}
export const SPOILED = "Spoiled food";
/** once a stack is past its time, one goes off this often (s) */
const EACH = 20;

/** how fast things age in a box (0: not at all) */
export function boxRate(kind: string, items: Record<string, number>, k: string, cellar: boolean) {
  let r = 1;
  if (kind === "crate" || kind === "chest" || kind === "store") r = 1 / 3;
  else if (kind === "barrel") {
    if (CURED.has(k) && !kegSalt(items).short) return 0;
    r = 1 / 2;
  }
  return cellar ? r / 4 : r;
}

/**
 * Ages a store of things (the bag, or a box's items) by dt seconds at `rate(k)`; what has gone off turns into
 * Spoiled food in the same store. Returns what spoiled. `seen` remembers the counts last time, so new arrivals
 * (picked, caught, cooked: added anywhere) are noticed and freshen their stack.
 */
export function age(items: Record<string, number>, ages: Record<string, number>, seen: Record<string, number>, dt: number, rate: (k: string) => number = () => 1) {
  const spoiled: string[] = [];
  for (const k of Object.keys(ages)) if (!((items[k] ?? 0) >= 1)) { delete ages[k]; delete seen[k]; }
  for (const [k, n] of Object.entries(items)) {
    const keeps = keepsOf(k);
    if (!keeps || n < 1) continue;
    const was = seen[k] ?? 0, a = ages[k] ?? 0;
    if (n > was) ages[k] = (a * was) / n; // fresh ones in: the stack is younger
    ages[k] = (ages[k] ?? 0) + dt * rate(k);
    if (ages[k]! >= keeps) {
      items[k] = n - 1; if (items[k]! < 1) delete items[k];
      items[SPOILED] = (items[SPOILED] ?? 0) + 1;
      ages[k] = keeps - EACH;
      spoiled.push(k);
    }
    seen[k] = items[k] ?? 0;
  }
  return spoiled;
}

/** move n of k from one store to another, taking their age along (call before moving the items themselves) */
export function carryAge(k: string, n: number, from: { items: Record<string, number>; ages: Record<string, number> }, to: { items: Record<string, number>; ages: Record<string, number> }) {
  if (!keepsOf(k) || n <= 0) return;
  const m = to.items[k] ?? 0, a = from.ages[k] ?? 0, b = to.ages[k] ?? 0;
  to.ages[k] = (b * m + a * n) / (m + n);
}

/** how fresh, in words: for the bag and box panels */
export function freshness(k: string, ageS: number | undefined, rate = 1) {
  const keeps = keepsOf(k);
  if (!keeps) return "Keeps";
  if (rate === 0) return "Salted: keeps for good";
  const left = Math.max(0, (keeps - (ageS ?? 0)) / Math.max(rate, 1e-6));
  if (left < 60) return "⚠️ Going off!";
  const min = Math.round(left / 60);
  return `Fresh · keeps ~${min} min${rate < 1 ? " here" : ""}`;
}
