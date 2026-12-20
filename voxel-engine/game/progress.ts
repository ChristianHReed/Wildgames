/**
 * The island upgrade path: everything you can buy, in the order a player meets it, grouped into five chapters
 * from a fisher's hut with a rowboat to a farmhouse with a merchant vessel and her crew. Each step says what it
 * costs, what it opens up, and where to buy it, so the next goal is always plain.
 *
 * This file only knows the plan and works out where you are on it. The game (game.ts) gives it what you own and
 * where you stand, and the HUD (hud.ts `path`) draws it.
 */
import { DEEDS } from "./property";
import { CREW_FEE, TRADE_IN, classOf } from "./fleet";
<<<<<<< HEAD
import { RODS, rodTier } from "./catches";

export type StepKind = "deed" | "boat" | "crew" | "rod";
=======
import { CLOTHES } from "./weather";

export type StepKind = "deed" | "boat" | "crew" | "clothes";
>>>>>>> 48e361379ec3ee132234d0d3dc7bc932b8f523a2
export type PathStep = {
  id: string; kind: StepKind; icon: string; name: string; price: number;
  /** what it opens up, one short line each */
  unlocks: string[];
  /** a step that must come first (by id) */
  needs?: string;
};
export type Chapter = { icon: string; title: string; blurb: string; steps: PathStep[] };

const deed = (id: string, unlocks: string[]): PathStep => {
  const d = DEEDS.find((e) => e.id === id)!;
  return { id, kind: "deed", icon: d.icon, name: d.name, price: d.price, unlocks, needs: d.needs };
};
const boat = (id: string, unlocks: string[]): PathStep => {
  const c = classOf(id)!;
  return { id, kind: "boat", icon: c.icon, name: c.name, price: c.price, unlocks };
};

<<<<<<< HEAD
const rod = (id: string, unlocks: string[]): PathStep => {
  const i = rodTier(id), r = RODS[i]!;
  return { id, kind: "rod", icon: r.icon, name: r.name, price: r.price, unlocks, needs: i > 1 ? RODS[i - 1]!.id : undefined };
=======
const clothes = (id: string, unlocks: string[]): PathStep => {
  const c = CLOTHES.find((e) => e.id === id)!;
  return { id, kind: "clothes", icon: c.icon, name: c.name, price: c.price, unlocks };
>>>>>>> 48e361379ec3ee132234d0d3dc7bc932b8f523a2
};

/** the plan, cheapest first (each chapter's steps can be bought in any order unless one `needs` another) */
export const CHAPTERS: Chapter[] = [
  {
    icon: "🛖", title: "Fisher's hut", blurb: "Where you start: a hut, a garden, a rowboat",
    steps: [],
  },
  {
    icon: "🧥", title: "Dressed for weather", blurb: "Keep warm and dry through nights, rain and storms",
    steps: [
      clothes("jumper", ["Warm on cold nights, in fog and in storms", "Cold makes you hungry nearly twice as fast"]),
      clothes("oilskins", ["Dry in rain and storms", "Soaked, you get hungry nearly twice as fast"]),
    ],
  },
  {
    icon: "🌱", title: "Smallholder", blurb: "Grow more and make food that keeps",
    steps: [
      rod("cane", ["Fishes water down to 4 m: octopus, squid, rays", "Casts farther, a little more time on each circle"]),
      deed("beds", ["3 more beds: tomatoes, onions, basil", "Twice the harvest to cook or sell"]),
      deed("jars", ["Make jars of sardines and passata", "Jars sell best: up to 28 🪙 each, more on far islands"]),
    ],
  },
  {
    icon: "⛵", title: "Sailor", blurb: "Your first sail",
    steps: [
      boat("smack", ["Sail with the wind, faster than rowing", "Fish bite sooner", "Takes a moderate swell · 1 crate"]),
      rod("brass", ["Fishes 12 m down, past the edge of the shelf", "Grouper, moray, lobster, dorado, amberjack", "4 slips before a fish gets away"]),
    ],
  },
  {
    icon: "📦", title: "Trader", blurb: "A bigger home and a ship for the far islands",
    steps: [
      deed("cottage", ["A second room and a vine pergola"]),
      boat("cog", ["Reach the far islands: Highfield and Vinara", "4 crates in the hold: crates pay 30% more", "A deck to walk on"]),
      rod("deep", ["The open deep, far past the shelf: bluefin tuna and swordfish", "Casts 24 m · 5 slips · rare fish bite more"]),
    ],
  },
  {
    icon: "🚢", title: "Merchant", blurb: "The finest house on the islands, and a ship with a crew",
    steps: [
      deed("farmhouse", ["Two storeys, a wing and a roof terrace"]),
      boat("merchant", ["12 crates: the biggest trade runs", "Takes the open ocean's swell"]),
      { id: "hands", kind: "crew", icon: "🧑‍✈️", name: "Two hired hands", price: 2 * CREW_FEE, needs: "merchant",
        unlocks: ["The merchant vessel needs 2 to sail", "They hold her course while you walk the deck"] },
    ],
  },
];
export const STEPS_ALL = CHAPTERS.flatMap((c) => c.steps);

/** what you have, for working out the path */
<<<<<<< HEAD
export type Holdings = { deeds: Set<string>; ship: string | null; crew: number; coins: number; rod?: number };
=======
export type Holdings = { deeds: Set<string>; ship: string | null; crew: number; coins: number; clothes: Set<string> };
>>>>>>> 48e361379ec3ee132234d0d3dc7bc932b8f523a2

export type StepState = "own" | "next" | "open" | "locked";

/** whether a step is yours already */
export function owns(s: PathStep, h: Holdings) {
  if (s.kind === "deed") return h.deeds.has(s.id);
<<<<<<< HEAD
  if (s.kind === "rod") return (h.rod ?? 0) >= rodTier(s.id); // (a better rod means the ones before it are behind you)
=======
  if (s.kind === "clothes") return h.clothes.has(s.id);
>>>>>>> 48e361379ec3ee132234d0d3dc7bc932b8f523a2
  const mine = classOf(h.ship ?? undefined);
  if (s.kind === "boat") return !!mine && mine.price >= s.price; // (one ship at a time: a bigger one means the smaller is behind you)
  return mine?.id === "merchant" && h.crew >= 2;
}
/** what the step costs you now (a ship takes your old one in part exchange; hands already aboard count) */
export function costNow(s: PathStep, h: Holdings) {
  if (s.kind === "boat") { const mine = classOf(h.ship ?? undefined); return Math.max(0, s.price - (mine ? Math.round(mine.price * TRADE_IN) : 0)); }
  if (s.kind === "crew") return Math.max(0, 2 - (classOf(h.ship ?? undefined)?.id === "merchant" ? h.crew : 0)) * CREW_FEE;
  return s.price;
}
export function stateOf(s: PathStep, h: Holdings): StepState {
  if (owns(s, h)) return "own";
  if (s.needs && !owns(STEPS_ALL.find((o) => o.id === s.needs)!, h)) return "locked";
  return nextStep(h) === s ? "next" : "open";
}
/** the goal: the first step on the path you don't have yet and can buy (nothing left: null) */
export function nextStep(h: Holdings): PathStep | null {
  for (const s of STEPS_ALL) {
    if (owns(s, h)) continue;
    if (s.needs && !owns(STEPS_ALL.find((o) => o.id === s.needs)!, h)) continue;
    return s;
  }
  return null;
}
/** which chapter you are in: the first with anything left in it (all done: the last) */
export function chapterOf(h: Holdings) {
  const i = CHAPTERS.findIndex((c) => c.steps.some((s) => !owns(s, h)));
  return i < 0 ? CHAPTERS.length - 1 : i;
}
/** how much of the whole path is done, 0..1 */
export const doneShare = (h: Holdings) => STEPS_ALL.filter((s) => owns(s, h)).length / STEPS_ALL.length;

/** where a step is bought, in words */
export function whereToBuy(s: PathStep) {
<<<<<<< HEAD
  return s.kind === "deed" ? "At your house, or any market's Upgrades" : s.kind === "rod" ? "At any market: the teller sells tackle" : s.kind === "boat" ? "At any market: your ship waits at its quay" : "At any market, with her moored there";
=======
  return s.kind === "deed" ? "At your house, or any market's Upgrades" : s.kind === "clothes" ? "At any market" : s.kind === "boat" ? "At any market: your ship waits at its quay" : "At any market, with her moored there";
>>>>>>> 48e361379ec3ee132234d0d3dc7bc932b8f523a2
}
