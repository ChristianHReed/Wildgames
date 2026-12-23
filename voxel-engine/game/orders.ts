/**
 * Great orders: what a whole island wants at once, too much and too mixed for one way of living. Each asks for something
 * from the sea, something you grow and something another island makes, so it takes all three loops.
 *
 *  - feast: a festival's table (festivals.ts). Asked for on its island from `AHEAD` days before, and wanted there when the
 *    dancing starts. Kept in time, the table at the fair is laden with it (island/chain/fair.ts)
 *  - work: a big delivery for something the island is doing, `DAYS_FOR` days to bring it all. Asked for again a year later
 *
 * They are for those who are some way up the paths: your three ranks together (`WANTED`) open them, and make them bigger
 * (`SIZES`), so there is always one worth working for. You bring the goods bit by bit, and the pay, agreed when you take it
 * on, comes when the last is in: `OVER` times what the goods are worth there, a good name, and the first time a gift for
 * your home (decor.ts `collect: "great"`). Out of time, you are paid the plain worth of what you brought, and no more.
 *
 * Kept in localStorage "cozy-island-orders-1". `npm run loops` checks what they ask, what they pay and how much work they are.
 */
import { setting } from "./setting";
import { priceOf } from "./economy";
import { mulNow } from "./demand";
import { FESTS, nextFest } from "./festivals";
import { DAYS } from "./seasons";
import { later, type When } from "./jobs";
import type { Path } from "./ranks";

export type GreatSpec = {
  id: string; isle: string; icon: string; name: string;
  /** the festival whose table it is; else it is a work */
  fest?: string;
  /** what they want it for, and what they say when it is all there */
  tell: string; done: string;
  /** what it asks: whose work, and its share of the worth */
  wants: readonly { path: Path; item: string; share: number }[];
  /** the gift for the first time */
  gift: string;
};
const w = (path: Path, item: string, share: number) => ({ path, item, share });
export const GREAT: GreatSpec[] = [
  { id: "blossom", fest: "blossom", isle: "porto", icon: "🌸", name: "The Blossom feast", tell: "A table for the whole town, round the fountain", done: "There will be a place for the whole town", gift: "gift-platter",
    wants: [w("fisher", "Fried fish", 0.3), w("farmer", "Strawberry jam", 0.34), w("trader", "Goat's cheese", 0.36)] },
  { id: "derby", fest: "derby", isle: "skerry", icon: "🎣", name: "The Derby feast", tell: "Supper for every crew that fishes the Derby", done: "Every crew will eat its fill", gift: "gift-platter",
    wants: [w("fisher", "Grilled fish", 0.3), w("farmer", "Passata", 0.32), w("trader", "Bread", 0.38)] },
  { id: "vintage", fest: "vintage", isle: "vinara", icon: "🍇", name: "The Vintage feast", tell: "The long table on the green, for all who picked", done: "The pickers will eat till the lamps burn low", gift: "gift-platter",
    wants: [w("fisher", "Fish stew", 0.34), w("farmer", "Pumpkin soup", 0.28), w("trader", "Goat's cheese", 0.38)] },
  { id: "lantern", fest: "lantern", isle: "porto", icon: "🏮", name: "The Lantern feast", tell: "Something hot for everyone who comes to see the lanterns", done: "Nobody will go cold under the lanterns", gift: "gift-platter",
    wants: [w("fisher", "Fish stew", 0.34), w("farmer", "Vegetable stew", 0.28), w("trader", "Wine", 0.38)] },
  { id: "fleet", isle: "porto", icon: "⛵", name: "Fit out the fleet", tell: "Twelve ships sail for the far coast, and every hold is empty", done: "The fleet is ready to sail", gift: "gift-ship",
    wants: [w("fisher", "Dried fish", 0.36), w("farmer", "Sauerkraut", 0.26), w("trader", "Bread", 0.38)] },
  { id: "light", isle: "skerry", icon: "🗼", name: "Stores for the lighthouse", tell: "The keepers can't come ashore in the storms: food and lamp oil for all of them", done: "The lighthouse can burn through any storm", gift: "gift-light",
    wants: [w("fisher", "Jar of sardines", 0.36), w("farmer", "Pickled onions", 0.26), w("trader", "Olive oil", 0.38)] },
  { id: "gathering", isle: "highfield", icon: "🐑", name: "The shepherds' gathering", tell: "Every shepherd of the hills comes down with their flock", done: "The hills are full of singing", gift: "gift-bell",
    wants: [w("fisher", "Fish stew", 0.3), w("farmer", "Vegetable stew", 0.26), w("trader", "Wine", 0.44)] },
  { id: "wedding", isle: "vinara", icon: "💍", name: "A wedding at the villa", tell: "Two families, a hundred guests and a blanket for every bed", done: "The bells ring all over Vinara", gift: "gift-knot",
    wants: [w("fisher", "Grilled octopus", 0.32), w("farmer", "Strawberry jam", 0.24), w("trader", "Wool", 0.44)] },
];
export const greatOf = (id: string) => GREAT.find((g) => g.id === id);

/** the ranks (all three together) that open them, and the worth of what each size asks: from how many ranks */
export const WANTED = 5;
export const SIZES = [{ from: WANTED, name: "", worth: 450 }, { from: 8, name: "big", worth: 1000 }, { from: 12, name: "grand", worth: 2000 }];
export const OVER = 1.6, AHEAD = 5, DAYS_FOR = 5, MOST_GREAT = 2;
const YEAR = DAYS * 4;

export type GreatLine = { path: Path; item: string; n: number; got: number };
export type Great = { id: string; by: When; pay: number; size: number; lines: GreatLine[] };
export const sizeFor = (ranks: number) => { let s = -1; while (SIZES[s + 1] && ranks >= SIZES[s + 1]!.from) s++; return s; };
const good = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** a great order as it would be taken on now */
export function draw(g: GreatSpec, day: number, by: When, size: number): Great {
  const worth = SIZES[size]!.worth, lines = g.wants.map((x) => ({ path: x.path, item: x.item, n: Math.max(4, Math.round((worth * x.share) / priceOf(x.item) / 2) * 2), got: 0 }));
  // (the island's price over the days it runs, so a shortage on one of them doesn't set it)
  const mul = (k: string) => { let m = 0; for (let d = 0; d < DAYS_FOR; d++) m += Math.min(1.6, mulNow(g.isle, k, Math.floor(day) + d, 12)) / DAYS_FOR; return m; };
  return { id: g.id, by, size, lines, pay: Math.round((lines.reduce((a, l) => a + l.n * priceOf(l.item) * Math.max(1, mul(l.item)), 0) * OVER) / 10) * 10 };
}
/** what an island asks for now, before what you have done with it */
export function greatAt(isle: string, now: When, size: number): Great[] {
  if (size < 0) return [];
  const out: Great[] = [];
  for (const g of GREAT) {
    if (g.isle !== isle) continue;
    if (!g.fest) { out.push(draw(g, now.day, { day: Math.floor(now.day) + DAYS_FOR, hour: 20 }, size)); continue; }
    // (its own next festival: the ones before it are looked past)
    const f = FESTS.find((x) => x.id === g.fest)!;
    for (let d = Math.floor(now.day), n = nextFest(now.day, now.hour); n && n.day - Math.floor(now.day) <= AHEAD; d = n.day + 1, n = nextFest(d, 0)) {
      const by = { day: n.day, hour: f.dance[0] };
      if (n.f.id === g.fest) { if (!later(now, by)) out.push(draw(g, now.day, by, size)); break; }
    }
  }
  return out;
}

/** the festival whose table you have laid, and on what day (for the fair) */
export const laden = { fest: "", day: -1 };
export type GreatWord = { g: GreatSpec; pay: number };
const KEY = `${setting.save}island-orders-1`;
export class GreatOrders {
  active: Great[] = [];
  /** how often each was done, and the day each was last taken on */
  done: Record<string, number> = {}; private taken: Record<string, number> = {};

  load() {
    laden.fest = ""; laden.day = -1;
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (!s) return this;
      if (Array.isArray(s.active)) this.active = s.active.filter((o: Great) => greatOf(o?.id) && good(o.pay) && good(o.by?.day) && good(o.by?.hour) && Array.isArray(o.lines) && o.lines.every((l) => priceOf(l.item) && good(l.n) && good(l.got)));
      for (const g of GREAT) { if (good(s.done?.[g.id])) this.done[g.id] = s.done[g.id]; if (good(s.taken?.[g.id])) this.taken[g.id] = s.taken[g.id]; }
      if (typeof s.laden?.fest === "string" && good(s.laden.day)) Object.assign(laden, { fest: s.laden.fest, day: s.laden.day });
    } catch { /* none yet */ }
    return this;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ active: this.active, done: this.done, taken: this.taken, laden })); } catch { /* private mode */ } }

  offers(isle: string, now: When, size: number) { return greatAt(isle, now, size).filter((o) => !this.active.some((a) => a.id === o.id) && !(now.day - (this.taken[o.id] ?? -99) < (greatOf(o.id)!.fest ? AHEAD + 1 : YEAR))); }
  take(o: Great, day: number) { this.active.push(o); this.taken[o.id] = Math.floor(day); this.save(); }
  /** n of a line brought; true when that was the last of it all */
  bring(o: Great, l: GreatLine, n: number) { l.got = Math.min(l.n, l.got + n); const all = o.lines.every((x) => x.got >= x.n); if (!all) this.save(); return all; }
  /** all there: true the first time ever */
  finish(o: Great) {
    this.active = this.active.filter((a) => a !== o); const first = !this.done[o.id]; this.done[o.id] = (this.done[o.id] ?? 0) + 1;
    const g = greatOf(o.id)!; if (g.fest) Object.assign(laden, { fest: g.fest, day: o.by.day });
    this.save(); return first;
  }
  /** given up, or out of time: the plain worth of what was brought */
  end(o: Great): GreatWord { this.active = this.active.filter((a) => a !== o); this.save(); return { g: greatOf(o.id)!, pay: Math.round(o.lines.reduce((a, l) => a + l.got * priceOf(l.item), 0)) }; }
  late(now: When): GreatWord[] { return this.active.filter((o) => later(now, o.by)).map((o) => this.end(o)); }
  /** how many of them all you have done at least once */
  get kinds() { return GREAT.filter((g) => this.done[g.id]).length; }
}
