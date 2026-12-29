/**
 * Trading between the islands: what each stall sells of its own island's goods, and how its prices ease as you sell.
 *
 *  - `GOODS`: an island sells what it has plenty of (it pays little for the same things: demand.ts `ISLE_PRICES`), by
 *    the crate at a little over what it pays itself, or a few loose for the kitchen, which cost more. So many crates a
 *    day, more as your good name there grows (jobs.ts `REP`)
 *  - prices ease: the more of a thing an island has just had from you, the less it pays for the next (`share`), down to
 *    half and no further. It is measured in money, so a hold of wine tells sooner than a bag of tomatoes. After
 *    two days the price is back
 *  - a crate's bonus (economy.ts `CRATE_BONUS`) is for goods that come from somewhere else: an island pays none for its own
 *
 * What a customer or a job pays is agreed beforehand and never eases. Kept in localStorage "cozy-island-trade-1".
 * `npm run loops` checks that every island has a cargo worth carrying to another, and that none can be sold back where
 * it was bought.
 */
import { setting } from "./setting";
import { CRATE_BONUS, CRATE_FILL, priceOf, rateAt, type Cargoes, type Market } from "./economy";
import { dishOf } from "./cook";
import { mulNow } from "./demand";

/** what each island's stall sells of its own */
export const GOODS: Record<string, string[]> = {
  porto: ["Olive oil", "Flour", "Orange", "Lemon", "Olives"],
  skerry: ["Goat's cheese", "Milk", "Fish", "Crab", "Squid"],
  highfield: ["Wool", "Bread", "Flour", "Milk", "Tomato", "Onion", "Wheat"],
  vinara: ["Wine", "Olive oil", "Olives", "Grapes"],
};
/** a stall asks this much more than the island's price for the day: by the crate, and loose */
const CRATE_ASK = 1.25, LOOSE_ASK = 1.5;
/** crates of a thing a day, by the steps of your good name (jobs.ts `REP`: from a new face to one of them); twice as many of the cheap things */
const CRATES = [1, 2, 2, 3];
/** crates of a thing a day to somebody of that name */
export const crateStock = (tier: number) => CRATES[Math.min(tier, CRATES.length - 1)]!;
export const stockOf = (k: string, tier: number, extra = 0) => (CRATES[Math.min(tier, CRATES.length - 1)]! * (priceOf(k) <= 5 ? 2 : 1) + extra) * CRATE_FILL;
export const sellsHere = (isle: string, k: string) => !!GOODS[isle]?.includes(k);

/** what n cost at the stall now, loose or by the crate (`off`: a trader of rank pays less, ranks.ts) */
export const crateCost = (isle: string, k: string, day: number, hour: number, off = 1) => Math.ceil(priceOf(k) * mulNow(isle, k, day, hour) * CRATE_ASK * off * CRATE_FILL);
export const looseCost = (isle: string, k: string, day: number, hour: number) => Math.ceil(priceOf(k) * mulNow(isle, k, day, hour) * LOOSE_ASK);
/** what a crate adds to a thing's price on an island */
export const bonusFor = (isle: string, k: string) => (sellsHere(isle, k) ? 1 : CRATE_BONUS);

// ── how prices ease ──
/** the lowest a price goes, against the day's */
const LOWEST = 0.5;
/** coins' worth of a thing (at the usual price) that takes an island about two thirds of the way there; dear things, at least 8 of them */
const DEPTH = 600, FEWEST = 8;
/** how fast an island uses up what you sold it: days for it to fall to about a third */
const USED_UP = 0.6;
const depth = (k: string) => Math.max(DEPTH, FEWEST * priceOf(k));
/** all your own mixed dishes count as one thing (or a new name each time would dodge it) */
const keyOf = (k: string) => (dishOf(k) ? "*" : k);
/** the share of the price paid for the next one, when an island has had `x` depths of it */
export const shareAt = (x: number) => LOWEST + (1 - LOWEST) * Math.exp(-x);
/** ... and for the next n together, as a number of full-price ones */
export function worthOf(k: string, n: number, x: number) {
  const d = depth(k) / priceOf(k);
  return LOWEST * n + (1 - LOWEST) * d * (Math.exp(-x) - Math.exp(-x - n / d));
}

type Had = { x: number; at: number };
const KEY = `${setting.save}island-trade-1`;
export class Trade {
  /** what each island has had from you lately, in depths, and when that was so (days) */
  private had: Record<string, Record<string, Had>> = {};
  /** what you bought of each island's stock, and on what day */
  private got: Record<string, { day: number; n: Record<string, number> }> = {};

  load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (s?.had && typeof s.had === "object") this.had = s.had;
      if (s?.got && typeof s.got === "object") this.got = s.got;
    } catch { /* a fresh start */ }
    return this;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ had: this.had, got: this.got })); } catch { /* private mode */ } }

  /** how many depths of a thing an island still has from you; `now` in days */
  private level(isle: string, k: string, now: number) {
    const h = this.had[isle]?.[keyOf(k)]; if (!h) return 0;
    const x = h.x * Math.exp(-Math.max(0, now - h.at) / USED_UP);
    return x < 0.02 ? 0 : x;
  }
  /** the share of its price an island pays for the next one */
  share(isle: string, k: string, now: number) { return priceOf(k) ? shareAt(this.level(isle, k, now)) : 1; }
  /** you sold an island n of a thing */
  sold(isle: string, k: string, n: number, now: number) {
    if (!priceOf(k) || !(n > 0)) return;
    (this.had[isle] ??= {})[keyOf(k)] = { x: this.level(isle, k, now) + (n * priceOf(k)) / depth(k), at: now };
    this.save();
  }
  /** what n loose ones fetch */
  lot(isle: string, m: Market | null, k: string, n: number, now: number) {
    return priceOf(k) && n > 0 ? Math.max(1, Math.round(rateAt(m, k) * worthOf(k, n, this.level(isle, k, now)))) : 0;
  }
  /** what crates fetch, sold together */
  cargo(isle: string, m: Market | null, list: Cargoes, now: number) {
    let v = 0; const sum: Record<string, number> = {}, x: Record<string, number> = {};
    for (const c of list) for (const [k, n] of Object.entries(c.items)) sum[k] = (sum[k] ?? 0) + n;
    for (const [k, n] of Object.entries(sum)) {
      if (!priceOf(k)) continue;
      const key = keyOf(k), at = (x[key] ??= this.level(isle, k, now)); // (two dishes in one cargo ease each other)
      v += rateAt(m, k) * bonusFor(isle, k) * worthOf(k, n, at); x[key] = at + (n * priceOf(k)) / depth(k);
    }
    return Math.round(v);
  }
  soldCargo(isle: string, list: Cargoes, now: number) { for (const c of list) for (const [k, n] of Object.entries(c.items)) this.sold(isle, k, n, now); }

  /** how many of a thing the stall has left today */
  left(isle: string, k: string, day: number, tier: number, extra = 0) {
    const g = this.got[isle];
    return Math.max(0, stockOf(k, tier, extra) - (g && g.day === Math.floor(day) ? g.n[k] ?? 0 : 0));
  }
  bought(isle: string, k: string, n: number, day: number) {
    const d = Math.floor(day); let g = this.got[isle];
    if (!g || g.day !== d) g = this.got[isle] = { day: d, n: {} };
    g.n[k] = (g.n[k] ?? 0) + n; this.save();
  }
}
