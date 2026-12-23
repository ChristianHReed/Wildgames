/**
 * The island upgrade path: everything you can buy, in the order a player meets it, grouped into six chapters
 * from a fisher's hut with a rowboat to an island estate with a quay, a cannery and a merchant vessel and her crew. Each step says what it
 * costs, what it opens up, and where to buy it, so the next goal is always plain.
 *
 * This file only knows the plan and works out where you are on it. The game (game.ts) gives it what you own and
 * where you stand, and the HUD (hud.ts `path`) draws it.
 */
import { DEEDS } from "./property";
import { CREW_FEE, DOCKS, TRADE_IN, classOf } from "./fleet";
import { CLOTHES } from "./weather";
import { RODS, rodTier } from "./catches";
import { toolOf, ISLE_NAME } from "./kit";

export type StepKind = "deed" | "boat" | "crew" | "clothes" | "rod" | "tool";
export type PathStep = {
  id: string; kind: StepKind; icon: string; name: string; price: number;
  /** what it opens up, one short line each */
  unlocks: string[];
  /** a step that must come first (by id) */
  needs?: string;
  /** sold only at this island's market (tools, and the upgrades for keeping food) */
  isle?: string;
};
export type Chapter = { icon: string; title: string; blurb: string; steps: PathStep[] };

const deed = (id: string, unlocks: string[]): PathStep => {
  const d = DEEDS.find((e) => e.id === id)!;
  return { id, kind: "deed", icon: d.icon, name: d.name, price: d.price, unlocks, needs: d.needs, isle: d.isle };
};
const boat = (id: string, unlocks: string[]): PathStep => {
  const c = classOf(id)!;
  return { id, kind: "boat", icon: c.icon, name: c.name, price: c.price, unlocks, needs: DOCKS[c.dock - 1]!.id ?? undefined };
};

const tool = (id: string, unlocks: string[]): PathStep => {
  const t = toolOf(id)!;
  return { id, kind: "tool", icon: t.icon, name: t.name, price: t.price, unlocks, isle: t.isle };
};
const clothes = (id: string, unlocks: string[]): PathStep => {
  const c = CLOTHES.find((e) => e.id === id)!;
  return { id, kind: "clothes", icon: c.icon, name: c.name, price: c.price, unlocks };
};
const rod = (id: string, unlocks: string[]): PathStep => {
  const i = rodTier(id), r = RODS[i]!;
  return { id, kind: "rod", icon: r.icon, name: r.name, price: r.price, unlocks, needs: i > 1 ? RODS[i - 1]!.id : undefined };
};

/** the plan, cheapest first (each chapter's steps can be bought in any order unless one `needs` another) */
export const CHAPTERS: Chapter[] = [
  {
    icon: "🛖", title: "Fisher's hut", blurb: "Where you start: a hut, a garden, a rowboat, a rod, a trowel and a sickle",
    steps: [
      tool("can", ["Water your plants: they grow 3× as fast", "Fill it at the rain butt by the garden"]),
      tool("hoe", ["Dig a patch of soil anywhere on open ground", "Grow as much as you like, on any island"]),
    ],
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
      deed("beds", ["3 more beds, to place where you like: tomatoes, onions, basil", "Twice the harvest to cook or sell"]),
      deed("jars", ["Make jars of sardines and passata", "Jars sell best: up to 28 🪙 each, more on far islands"]),
      tool("pots", ["Three pots to set in the water", "Come back for crabs, now and then a lobster"]),
      deed("rack", ["Dried fish, sun-dried tomatoes, dried herbs", "Dried food never goes off"]),
    ],
  },
  {
    icon: "⛵", title: "Sailor", blurb: "Your first sail",
    steps: [
      boat("smack", ["Sail with the wind, faster than rowing", "Fish bite sooner", "Takes a moderate swell · 2 crates, 2 animals"]),
      deed("bedroll", ["Sleep away from home: roll it out on any island after dark", "Wake rested, and hungry slower all day"]),
      rod("brass", ["Fishes 12 m down, past the edge of the shelf", "Grouper, moray, lobster, dorado, amberjack", "4 slips before a fish gets away"]),
    ],
  },
  {
    icon: "📦", title: "Trader", blurb: "A bigger home and a ship for the far islands",
    steps: [
      deed("cottage", ["A second room and a vine pergola", "The kitchen gets walls, a tiled roof, shelves and pans", "To place where you like: a store shed (room for 120 things, and your kitchen cooks from them) and a garden plot", "A neighbour's skiff at your dock"]),
      deed("dock2", ["Your dock takes boats up to 12 m long", "Room at home for a trading cog"]),
      boat("cog", ["Reach the far islands: Highfield and Vinara", "6 crates and 5 animals: crates pay 30% more", "A deck to walk on"]),
      rod("deep", ["The open deep, far past the shelf: bluefin tuna and swordfish", "Casts 24 m · 5 slips · rare fish bite more"]),
      tool("scythe", ["Reap a whole row of ripe plants in one sweep", "Mow wide swathes of wheat"]),
      deed("compost", ["Your compost heap makes twice as much from what goes off", "And twice as quick: plants with compost grow twice as fast"]),
    ],
  },
  {
    icon: "🚢", title: "Merchant", blurb: "The finest house on the islands, and a ship with a crew",
    steps: [
      deed("farmhouse", ["Two storeys, a wing and a roof terrace", "A scullery: a second oven and a big copper to cook two at once", "To place where you like: a stone granary (your stores hold 240) and a wheat plot", "A neighbour's fishing boat at your dock"]),
      deed("dock3", ["Your dock takes boats up to 18 m long", "A second arm to the pier and a crane", "Room at home for a merchant vessel"]),
      boat("merchant", ["16 crates and 10 animals: the biggest trade runs", "Takes the open ocean's swell"]),
      { id: "hands", kind: "crew", icon: "🧑‍✈️", name: "Two hired hands", price: 2 * CREW_FEE, needs: "merchant",
        unlocks: ["The merchant vessel needs 2 to sail", "They hold her course while you walk the deck"] },
      deed("bigcan", ["20 waterings in a fill instead of 8"]),
      deed("cellar", ["Your stores hold 80 more", "Food in them, and in boxes by your house, keeps 4× longer"]),
    ],
  },
  {
    icon: "🏭", title: "Island estate", blurb: "Your island at its grandest",
    steps: [
      deed("estate", ["A canning hall: a boiler, a smokestack and a canning line (a second preserving bench)", "To place where you like: a cannery (your stores hold 480) and a fifth garden plot", "A stone quay with a crane at your dock, and a trader's cog moored there"]),
    ],
  },
];
export const STEPS_ALL = CHAPTERS.flatMap((c) => c.steps);

/** what you have, for working out the path */
export type Holdings = { deeds: Set<string>; ship: string | null; crew: number; coins: number; clothes: Set<string>; rod?: number; tools?: Set<string> };

export type StepState = "own" | "next" | "open" | "locked";

/** whether a step is yours already */
export function owns(s: PathStep, h: Holdings) {
  if (s.kind === "deed") return h.deeds.has(s.id);
  if (s.kind === "tool") return !!h.tools?.has(s.id);
  if (s.kind === "clothes") return h.clothes.has(s.id);
  if (s.kind === "rod") return (h.rod ?? 0) >= rodTier(s.id); // (a better rod means the ones before it are behind you)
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
  if (s.isle) return `Only at ${ISLE_NAME[s.isle] ?? s.isle}'s market${s.kind === "deed" && s.id !== "bigcan" ? ": built at your home" : ""}`;
  return s.id === "bedroll" ? "At any market's Upgrades, or at your house" : s.kind === "deed" ? "At your house, or any market's Upgrades" : s.kind === "clothes" ? "At any market" : s.kind === "rod" ? "At any market: the teller sells tackle" : s.kind === "boat" ? "From the ⛵ boat list: at your dock, a harbour quay or a market" : "At any market, with her moored there";
}
