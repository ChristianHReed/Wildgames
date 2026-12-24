/**
 * What each island pays, today: the reason to carry goods from one to another.
 *
 *  - `ISLE_PRICES`: what an island always pays more or less for (multipliers on economy.ts PRICES). It pays well for
 *    what it can't grow or catch, and little for what everyone there has. The one place these are kept.
 *  - the season moves some prices everywhere (`SEASON_WANTS`), a festival makes its island want things for the table
 *    on the day before and the day itself (`FEST_WANTS`), and each island is short of one thing each day (`shortOf`)
 *  - your good name on an island (jobs.ts) adds a little to everything it pays
 *
 * `pricesNow` puts them together for a market (`Market.prices`); `wants` is the same told as a list, for the market's
 * panel, the price list and the tellers. `npm run recipes` checks that nothing sold in a shop can be sold back for more.
 */
import { plainOf } from "./crops";
import { PRICES, PRESERVED } from "./economy";
import { marketOf, nextFest, type Fest } from "./festivals";
import { seasonAt, seasonOf, type SeasonId } from "./seasons";

/** multipliers by thing; "preserved" is every jar and dried thing not named itself */
type Mul = Record<string, number>;
export const ISLE_PRICES: Record<string, Mul> = {
  // the harbour town: farm goods and drink for its tables; oil is pressed there, the mills grind, and oranges grow by the walls
  porto: { Flour: 0.85, Orange: 0.8, Lemon: 0.8, Egg: 1.3, Milk: 1.3, "Goat's cheese": 1.4, Wine: 1.4, Grapes: 1.5, Lobster: 1.3, Apple: 1.3, Cherries: 1.3, Peach: 1.3, Strawberries: 1.3, Watermelon: 1.2, "Olive oil": 0.85, Olives: 0.8 },
  // the fishing rock: nothing grows there but goats
  skerry: { Tomato: 1.4, Onion: 1.4, Carrot: 1.4, Cabbage: 1.4, Pumpkin: 1.3, Bread: 1.3, Flour: 1.3, "Olive oil": 1.3, Wine: 1.3, Wool: 1.2, Lemon: 1.4, Orange: 1.4, preserved: 1.2, Fish: 0.8, "Grilled fish": 0.9, Crab: 0.8, Squid: 0.8, "Goat's cheese": 0.8, Milk: 0.8 },
  // the plateau farm: far from the sea, and all the grain and wool it wants
  highfield: { Fish: 1.4, Crab: 1.4, Octopus: 1.4, "Grilled fish": 1.3, "Fish stew": 1.3, "Seafood stew": 1.3, "Olive oil": 1.4, preserved: 1.7, Wool: 0.7, Wheat: 0.7, Flour: 0.8, Bread: 0.9, Tomato: 0.8, Onion: 0.8, Carrot: 0.8, Cabbage: 0.8, Milk: 0.8 },
  // the vineyards: vines on every slope, no wheat, no boats to spare
  vinara: { Fish: 1.5, Bread: 1.4, Flour: 1.3, Pizza: 1.3, Wool: 1.5, Egg: 1.3, Squid: 1.4, Octopus: 1.4, Watermelon: 1.4, Pumpkin: 1.3, preserved: 1.8, Wine: 0.6, Grapes: 0.6, Olives: 0.8, "Olive oil": 0.9 },
};
/** the islands with a market, in the order they are listed */
export const TRADING = Object.keys(ISLE_PRICES);

/** what each season asks for, on every island */
export const SEASON_WANTS: Record<SeasonId, { mul: Mul; why: string }> = {
  spring: { mul: { Tomato: 1.3, Onion: 1.3, Basil: 1.3, "Pickled onions": 1.15 }, why: "the winter stores are bare" },
  summer: { mul: { Lemon: 1.3, Orange: 1.3, Blueberries: 1.3, Watermelon: 1.2, "Grilled fish": 1.15 }, why: "it's hot" },
  autumn: { mul: { Wood: 1.5, Flour: 1.2, "Jar of sardines": 1.1, "Jar of tuna": 1.1, "Dried fish": 1.1, "Smoked fish": 1.1 }, why: "everyone is laying in for winter" },
  winter: { mul: { Wool: 1.25, "Fish stew": 1.2, "Seafood stew": 1.2, "Vegetable stew": 1.2, "Pumpkin soup": 1.2, Wine: 1.15 }, why: "it's cold" },
};
/** what a festival's island wants for it, the day before and on the day */
export const FEST_WANTS: Record<string, Mul> = {
  blossom: { Bread: 1.4, Egg: 1.4, Cherries: 1.4 },
  derby: { Bread: 1.4, Onion: 1.4, Wine: 1.4 },
  vintage: { Bread: 1.3, "Goat's cheese": 1.3, "Grilled octopus": 1.4 },
  lantern: { "Fish stew": 1.3, Wine: 1.4, Bread: 1.4 },
};
/** an island short of a thing pays this much more for it that day; no price goes past `TOP` times the usual */
const SHORT = 1.4, TOP = 2.2;
export const SHORT_OF = ["Fish", "Bread", "Flour", "Wool", "Egg", "Olive oil", "Wine", "Crab", "Pizza", "Grilled fish", "Passata", "Dried fish", "Goat's cheese", "Tomato"];

const hash = (a: number, b: number) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const lookup = (m: Mul | undefined, k0: string, k = plainOf(k0)) => m?.[k] ?? (PRESERVED.has(k) ? m?.preserved : undefined) ?? 1;

/** what an island is short of today: never something it has plenty of */
export function shortOf(isle: string, day: number) {
  const list = SHORT_OF.filter((k) => lookup(ISLE_PRICES[isle], k) >= 1);
  return list[Math.floor(hash(Math.floor(day), isle.length * 13 + isle.charCodeAt(0)) * list.length)]!;
}
/** the festival this island is getting ready for (from the day before till the fair closes) */
export function festSoon(isle: string, day: number, hour: number): Fest | null {
  const n = nextFest(day, hour);
  return n && n.in <= 1 && marketOf(n.f) === isle ? n.f : null;
}
/** what an island pays for a thing now, against the usual */
export function mulNow(isle: string, k: string, day: number, hour: number, rep = 1) {
  const fest = festSoon(isle, day, hour), se = seasonOf(seasonAt(day, hour)).id;
  const m = lookup(ISLE_PRICES[isle], k) * lookup(SEASON_WANTS[se].mul, k) * lookup(fest ? FEST_WANTS[fest.id] : undefined, k) * (shortOf(isle, day) === k ? SHORT : 1);
  return Math.min(TOP, m) * rep;
}
/** a market's prices now ("*": everything not listed, the dishes of your own) */
export function pricesNow(isle: string, day: number, hour: number, rep = 1): Mul {
  const out: Mul = { "*": rep };
  for (const k of Object.keys(PRICES)) out[k] = mulNow(isle, k, day, hour, rep);
  return out;
}

export type Want = { item: string; by: number };
/** the same as a list: what it pays most over the usual for, best first, what it has plenty of, and why today is different */
export function wants(isle: string, day: number, hour: number) {
  const base = ISLE_PRICES[isle] ?? {}, fest = festSoon(isle, day, hour), se = seasonOf(seasonAt(day, hour)), short = shortOf(isle, day);
  const keys = new Set([...Object.keys(base), ...Object.keys(SEASON_WANTS[se.id].mul), ...Object.keys(fest ? FEST_WANTS[fest.id]! : {}), short]);
  const all = [...keys].map((k): Want => ({ item: k, by: k === "preserved" ? base.preserved! : mulNow(isle, k, day, hour) }));
  return {
    up: all.filter((w) => w.by > 1.05).sort((a, b) => b.by - a.by),
    down: all.filter((w) => w.by < 0.95).sort((a, b) => a.by - b.by),
    short, fest, season: { name: se.name, icon: se.icon, items: Object.keys(SEASON_WANTS[se.id].mul), why: SEASON_WANTS[se.id].why },
  };
}
/** the island that pays most for a thing today; `eased`: the share of its price each still pays (game/trade.ts) */
export function bestIsle(k: string, day: number, hour: number, eased: (isle: string) => number = () => 1) {
  return TRADING.map((isle) => ({ isle, by: mulNow(isle, k, day, hour) * eased(isle) })).sort((a, b) => b.by - a.by)[0]!;
}
/** "+40%" */
export const percent = (by: number) => `${by >= 1 ? "+" : "−"}${Math.round(Math.abs(by - 1) * 100)}%`;
