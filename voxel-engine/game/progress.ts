/**
 * The island upgrades: everything you can buy. A short start that everyone shares, then a path each for the fisherman, the
 * farmer and the trader, whose steps open at a rank you earn by doing that work (ranks.ts), and your house, which only
 * takes coins. Nobody has to choose: all of it can be yours. Each step says what it costs, what it opens up, and where to
 * buy it, so the next goal is always plain.
 *
 * This file only knows the plan and works out where you are on it. The game (game.ts) gives it what you own and
 * where you stand, and the HUD (hud.ts `path`) draws it.
 */
import { DEEDS } from "./property";
import { CREW_FEE, DOCKS, classOf, past, shipCost } from "./fleet";
import { CLOTHES } from "./weather";
import { RODS, rodTier } from "./catches";
import { toolOf, ISLE_NAME } from "./kit";
import { PATHS, RANKS, type Path } from "./ranks";

export type StepKind = "deed" | "boat" | "crew" | "clothes" | "rod" | "tool";
export type PathStep = {
  id: string; kind: StepKind; icon: string; name: string; price: number;
  /** what it opens up, one short line each */
  unlocks: string[];
  /** a step that must come first (by id) */
  needs?: string;
  /** sold only at this island's market (tools, and the upgrades for keeping food) */
  isle?: string;
  /** the rank of its chapter's path it opens at */
  rank?: number;
  /** where it is sold, in words, if not where such things usually are */
  where?: string;
};
export type ChapterId = "start" | "home" | Path;
export type Chapter = { id: ChapterId; icon: string; title: string; blurb: string; steps: PathStep[] };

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

/** a step that opens at a rank of its path */
const at = (rank: number, s: PathStep): PathStep => ({ ...s, rank });

/** the plan: a start everyone shares, a path for each way of living, and the house they all pay for */
export const CHAPTERS: Chapter[] = [
  {
    id: "start", icon: "🛖", title: "First steps", blurb: "What everyone needs: tools, warm clothes and a first sail",
    steps: [
      tool("can", ["Water your plants: they grow 3× as fast", "Fill it at the rain butt by the garden"]),
      tool("hoe", ["Dig a patch of soil anywhere on open ground", "Grow as much as you like, on any island"]),
      clothes("jumper", ["Warm on cold nights, in fog and in storms", "Cold makes you hungry nearly twice as fast"]),
      rod("cane", ["Fishes water down to 4 m: octopus, squid, rays", "Casts farther, a little more time on each circle"]),
      clothes("oilskins", ["Dry in rain and storms", "Soaked, you get hungry nearly twice as fast"]),
      boat("smack", ["Sail with the wind, faster than rowing", "Fish bite sooner", "Takes a moderate swell · cargo as long as it fits, 2 animals"]),
      deed("bedroll", ["Sleep away from home: roll it out on any island after dark", "Wake rested, and hungry slower all day"]),
    ],
  },
  {
    id: "fisher", icon: RANKS.fisher.icon, title: RANKS.fisher.title, blurb: RANKS.fisher.how,
    steps: [
      at(1, tool("pots", ["Three pots to set in the water", "Come back for crabs, now and then a lobster"])),
      at(1, deed("rack", ["Dried fish, sun-dried tomatoes, dried herbs", "Dried food never goes off"])),
      at(2, rod("brass", ["Fishes 12 m down, past the edge of the shelf", "Grouper, moray, lobster, dorado, amberjack", "4 slips before a fish gets away"])),
      at(2, deed("net", ["Shoot it from a fishing sailboat and sail: it fills with whatever is running", "16 fish in one haul from the sailboat, 40 from a lugger"])),
      at(3, boat("lugger", ["A wide working deck, a big net and a live well: your catch stays fresh aboard", "Fish bite soonest from her · open water, out to the far islands", "You keep her and a trading ship both: swap them in the boat list"])),
      at(3, rod("deep", ["The open deep, far past the shelf: bluefin tuna and swordfish", "Casts 24 m · 5 slips · rare fish bite more"])),
      at(4, deed("smoke", ["Smoke fish, tuna and cheese, 8 fish at a time", "Smoked fish keeps for good and sells for 25 🪙"])),
      at(4, deed("deckhand", ["Fish in your stores every morning", "Your net comes in whole, without the circles", "60 🪙 a day"])),
    ],
  },
  {
    id: "farmer", icon: RANKS.farmer.icon, title: RANKS.farmer.title, blurb: RANKS.farmer.how,
    steps: [
      deed("beds", ["3 more beds, to place where you like: tomatoes, onions, basil", "Twice the harvest to cook or sell"]),
      at(1, deed("jars", ["Make jars of sardines and passata", "Jars sell best: up to 28 🪙 each, more on far islands"])),
      at(2, deed("barn", ["Fill the trough: hens, goats and sheep that eat well give twice as much", "Buy more animals at the markets, and sheep have lambs · room for 12"])),
      at(2, deed("compost", ["Your compost heap makes twice as much from what goes off", "And twice as quick: plants with compost grow twice as fast"])),
      at(2, tool("scythe", ["Reap a whole row of ripe plants in one sweep", "Mow wide swathes of wheat"])),
      at(3, deed("bigcan", ["20 waterings in a fill instead of 8"])),
      at(4, deed("farmhand", ["Your garden and barn are seen to while you are away", "What is picked goes in your stores, and is sown again from the seed there", "60 🪙 a day"])),
    ],
  },
  {
    id: "trader", icon: RANKS.trader.icon, title: RANKS.trader.title, blurb: RANKS.trader.how,
    steps: [
      at(1, deed("dock2", ["Your dock takes boats up to 12 m long", "Room at home for a trading cog"])),
      at(2, boat("cog", ["Reach the far islands: Highfield and Vinara", "As many crates as fit, and 5 animals: crates pay 30% more", "A deck to walk on"])),
      at(3, deed("dock3", ["Your dock takes boats up to 18 m long", "A second arm to the pier and a crane", "Room at home for a merchant vessel"])),
      at(3, deed("depot-skerry", ["Room for 160 things by the quay: they keep 12× longer", "Sell from it a crate at a time, as prices come back", "It sends your contracts' goods over by itself"])),
      at(3, deed("depot-highfield", ["The same on Highfield's quay"])),
      at(4, boat("merchant", ["As many crates as fit, and 10 animals: the biggest trade runs", "Takes the open ocean's swell"])),
      at(4, deed("depot-vinara", ["The same by Vinara's pier"])),
      at(4, deed("depot-porto", ["The same on Carthage's harbour, where the best prices are"])),
      at(4, deed("captain", ["A second ship that trades while you do something else", "You choose her two islands", "She keeps half of what each round makes, and you get the rest at dawn"])),
      { id: "hands", kind: "crew", icon: "🧑‍✈️", name: "Two hired hands", price: 2 * CREW_FEE, needs: "merchant",
        unlocks: ["The merchant vessel needs 2 to sail", "They hold her course while you walk the deck"] },
    ],
  },
  {
    id: "home", icon: "🏡", title: "Your home", blurb: "For coins alone, however you earn them",
    steps: [
      deed("cottage", ["A second room and a vine pergola", "The kitchen gets walls, a tiled roof, shelves and pans", "To place where you like: a store shed (room for 120 things, and your kitchen cooks from them) and a garden plot", "A neighbour's skiff at your dock"]),
      deed("cellar", ["Your stores hold 80 more", "Food in them, and in boxes by your house, keeps 4× longer"]),
      deed("farmhouse", ["Two storeys, a wing and a roof terrace", "A scullery: a second oven and a big copper to cook two at once", "To place where you like: a stone granary (your stores hold 240) and a wheat plot", "A neighbour's fishing boat at your dock"]),
      deed("estate", ["A canning hall: a boiler, a smokestack and a canning line (a second preserving bench)", "To place where you like: a cannery (your stores hold 480) and a fifth garden plot", "A stone quay with a crane at your dock, and a trader's cog moored there"]),
    ],
  },
];
export const STEPS_ALL = CHAPTERS.flatMap((c) => c.steps);

/** what you have, for working out the path */
export type Holdings = { deeds: Set<string>; ship: string | null; laid?: string | null; /** the rest of your boats, and those you ever had (The Realm: you keep them all, and may sell them) */ fleet?: readonly string[]; had?: readonly string[]; crew: number; coins: number; clothes: Set<string>; rod?: number; tools?: Set<string>;
  /** your ranks, and the path you are on just now */
  ranks: Record<Path, number>; lean: Path };

export type StepState = "own" | "next" | "open" | "locked";

/** the ships you own: the one you sail, the one laid up, and the rest */
export const ships = (h: Pick<Holdings, "ship" | "laid" | "fleet">) => [h.ship, h.laid, ...(h.fleet ?? [])].filter((id): id is string => !!id);
/** whether a step is yours already */
export function owns(s: PathStep, h: Holdings) {
  if (s.kind === "deed") return h.deeds.has(s.id);
  if (s.kind === "tool") return !!h.tools?.has(s.id);
  if (s.kind === "clothes") return h.clothes.has(s.id);
  if (s.kind === "rod") return (h.rod ?? 0) >= rodTier(s.id); // (a better rod means the ones before it are behind you)
  if (s.kind === "boat") return past(classOf(s.id)!, [...ships(h), ...(h.had ?? [])]); // (one you sold counts as done; a bigger one of the same trade means the smaller is behind you)
  return ships(h).includes("merchant") ? h.crew >= 2 : !!h.had?.includes("merchant");
}
/** what the step costs you now (a ship takes your old one in part exchange; hands already aboard count) */
export function costNow(s: PathStep, h: Holdings) {
  if (s.kind === "boat") return shipCost(classOf(s.id)!, ships(h));
  if (s.kind === "crew") return Math.max(0, 2 - (ships(h).includes("merchant") ? h.crew : 0)) * CREW_FEE;
  return s.price;
}
const isPath = (id: ChapterId): id is Path => id !== "start" && id !== "home";
const chapterWith = (id: string) => CHAPTERS.find((c) => c.steps.some((s) => s.id === id));
/** the rank an upgrade still waits for ("Deckhand"), or null when you have it */
export function rankShort(id: string, ranks: Record<Path, number>) {
  const c = chapterWith(id), rank = c?.steps.find((s) => s.id === id)?.rank;
  return c && rank && isPath(c.id) && ranks[c.id] < rank ? { path: c.id, icon: c.icon, name: RANKS[c.id].names[rank]! } : null;
}
/** what must come before it: another upgrade, or a rank (null: it can be bought) */
export function waitsFor(s: PathStep, h: Holdings) {
  const first = s.needs ? STEPS_ALL.find((o) => o.id === s.needs)! : null;
  if (first && !owns(first, h)) return `First: ${first.name}`;
  const r = rankShort(s.id, h.ranks);
  return r ? `Opens when you're a${/^[AEIOU]/.test(r.name) ? "n" : ""} ${r.name}` : null;
}
export function stateOf(s: PathStep, h: Holdings): StepState {
  if (owns(s, h)) return "own";
  if (waitsFor(s, h)) return "locked";
  return nextStep(h) === s ? "next" : "open";
}
/** the goal: the next thing you can buy, looking first at the shared start, then the path you are on, your home, and the other two */
export function nextStep(h: Holdings): PathStep | null {
  const order: ChapterId[] = ["start", h.lean, "home", ...PATHS.filter((p) => p !== h.lean)];
  for (const id of order) for (const s of CHAPTERS.find((c) => c.id === id)?.steps ?? []) if (!owns(s, h) && !waitsFor(s, h)) return s;
  return null;
}
/** the chapter to show first: the one with the goal in it, or the path you are on */
export const chapterOf = (h: Holdings): ChapterId => { const n = nextStep(h); return n ? chapterWith(n.id)!.id : h.lean; };
/** how much of it all is yours, 0..1 */
export const doneShare = (h: Holdings) => STEPS_ALL.filter((s) => owns(s, h)).length / STEPS_ALL.length;
/** the ranks a save from before them starts with: what it owns took that rank, and the next one is open too */
export function ranksOwed(h: Holdings): Record<Path, number> {
  const of = (p: Path) => Math.max(0, ...(CHAPTERS.find((c) => c.id === p)?.steps ?? []).filter((s) => s.rank && owns(s, h)).map((s) => s.rank! + 1));
  return { fisher: of("fisher"), farmer: of("farmer"), trader: of("trader") };
}

/** where a step is bought, in words */
export function whereToBuy(s: PathStep) {
  if (s.where) return s.where;
  if (s.isle) return `Only at ${ISLE_NAME[s.isle] ?? s.isle}'s market${s.kind === "deed" && s.id !== "bigcan" ? ": built at your home" : ""}`;
  return s.id === "bedroll" ? "At any market's Upgrades, or at your house" : s.kind === "deed" ? "At your house, or any market's Upgrades" : s.kind === "clothes" ? "At any market" : s.kind === "rod" ? "At any market: the teller sells tackle" : s.kind === "boat" ? "From the ⛵ boat list: at your dock, a harbour quay or a market" : "At any market, with her moored there";
}
