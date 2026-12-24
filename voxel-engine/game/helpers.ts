/**
 * Helpers: people you hire once you are well up a path, who go on working while you do something else.
 *
 *  - farmhand: at home by day he waters what is dry, picks what is ripe, sows again from the seed in your stores, fills
 *    the barn's trough and gathers from the animals (`chore`, `CHORE`: one thing at a time, so he keeps up with a few
 *    plots, not with an estate). While you are away he goes on (garden.ts `load` grows the garden on with him in it)
 *  - deckhand: out in the rowboat before dawn off your home island; the night's fish are in your stores in the morning.
 *    By day they haul your net with you, and nothing slips out of it (game.ts `haulNet`)
 *  - captain: comes with a second cog and sails one round a day between two markets you choose (`voyage`), buying and
 *    selling at the stalls' own prices. What she sells there eases those prices for you too
 *
 * Each costs a fee to hire (property.ts DEEDS). The two at home have a wage at every dawn for the day before, and stay away
 * until you call them back when you can't pay it; the captain keeps half of what each round makes. They bring in less than you do yourself (`npm run loops`), and their work earns you
 * no rank. Kept in localStorage "cozy-island-helpers-1". Online the host's game does the work.
 */
import { setting } from "./setting";
import { CRATE_FILL } from "./economy";
import { pricesNow, TRADING } from "./demand";
import { inSeason } from "./crops";
import { SEEDS, seedFor } from "./kit";
import { bite, landed, RODS } from "./catches";
import { mood, type Sea } from "./running";
import { crateCost, GOODS, type Trade } from "./trade";
import type { Garden, Plant } from "./garden";
import type { Path } from "./ranks";

export type HelperId = "farmhand" | "deckhand" | "captain";
export const HELPERS: Record<HelperId, { icon: string; title: string; name: string; path: Path; wage: number; does: string }> = {
  farmhand: { icon: "🧑‍🌾", title: "Farmhand", name: "Tomas", path: "farmer", wage: 60, does: "Waters, picks and sows at home, and sees to the barn" },
  deckhand: { icon: "🎣", title: "Deckhand", name: "Nilo", path: "fisher", wage: 60, does: "Fishes off your island before dawn, and hauls the net with you" },
  captain: { icon: "🧑‍✈️", title: "Captain", name: "Ines", path: "trader", wage: 0, does: "Sails your second cog between two markets, a round a day, for half of what it makes" },
};
export const HELPER_IDS = Object.keys(HELPERS) as HelperId[];
export const isHelper = (id: string): id is HelperId => id in HELPERS;

// ── the farmhand ──
/** his hours, and how long each thing takes him with the walk to it (s) */
export const FROM = 7, TILL = 18;
export const CHORE = { pick: 12, water: 6, sow: 9 };
/** the most a helper's own baskets hold, when your stores are full or you have none */
export const BASKET = 60;
/** how far round him he reaches at each */
const REACH = 0.95;
/** `n`: how many seeds there are to sow */
export type Chore = { what: keyof typeof CHORE; p: Plant; seed?: string; n: number };
export const atWork = (hour: number) => hour >= FROM && hour < TILL;
/** the next thing to do in the garden: what is ripe, then what is dry, then an empty spot there is seed for */
export function chore(g: Garden, now: number, season: number, seeds: Record<string, number>, room: number, from?: { x: number; z: number }): Chore | null {
  const here = g.plants.filter((p) => Math.abs(p.x) < 1e5), near = (l: Plant[]) => (from ? l.reduce((a, b) => (Math.hypot(b.x - from.x, b.z - from.z) < Math.hypot(a.x - from.x, a.z - from.z) ? b : a)) : l[0]!);
  const ripe = room > 4 ? here.filter((p) => p.crop && p.g >= 1) : [], dry = here.filter((p) => p.crop && p.g < 1 && p.wet <= now), bare = here.filter((p) => !p.crop);
  if (ripe.length) return { what: "pick", p: near(ripe), n: 0 };
  if (dry.length) return { what: "water", p: near(dry), n: 0 };
  const s = bare.length ? SEEDS.filter((e) => (seeds[e.item] ?? 0) >= 1).sort((a, b) => +inSeason(b.crop, season) - +inSeason(a.crop, season))[0] : null;
  return s ? { what: "sow", p: near(bare), seed: s.item, n: Math.floor(seeds[s.item]!) } : null;
}
/** ... done, with everything in his reach: what came of it (n < 0: seeds used) */
export function finish(c: Chore, g: Garden, now: number, r = Math.random): Record<string, number> {
  const out: Record<string, number> = {}, add = (k: string, n: number) => { out[k] = (out[k] ?? 0) + n; };
  if (c.what === "water") g.water(c.p.x, c.p.z, now, REACH);
  else if (c.what === "sow") {
    const crop = SEEDS.find((s) => s.item === c.seed)!.crop;
    for (const p of g.plants) if (-(out[c.seed!] ?? 0) < c.n && !p.crop && Math.hypot(p.x - c.p.x, p.z - c.p.z) < REACH && g.plant(p, crop, false)) add(c.seed!, -1);
  } else for (const p of g.ripeAround(c.p.x, c.p.z, REACH)) {
    const got = g.pick(p, now, r), seed = got.seed ?? (p.crop ? null : seedFor(got.crop)); // (a careful hand: what he pulls up he can always sow again)
    add(got.item, got.n); if (seed) add(seed, 1);
  }
  return out;
}
/** the hour it was `secs` of the game's clock ago (the night's hours pass twice as fast) */
export function hourAgo(hour: number, secs: number) {
  let h = hour;
  for (let left = secs % 1443.75; left > 0;) { const step = h > 20.5 || h <= 6 ? 37.5 : 75, d = Math.min(left / step, 0.25); h -= d; left -= d * step; if (h < 0) h += 24; }
  return h;
}

// ── the deckhand ──
/** so many casts in a night: with a cane rod, over the shelf */
const CASTS = 28, SHELF = 9;
/** (a lake is shallower, and has its own fish) */
const LAKE = 3, LAKE_CASTS = 14;
export function nightsFish(sea: Sea, r = Math.random, lake = setting.lake) {
  const out: Record<string, number> = {};
  for (let i = 0; i < (lake ? LAKE_CASTS : CASTS); i++) { const { s, cm } = bite(lake ? LAKE : SHELF, RODS[1]!, r, (x) => mood(x, sea), lake ? "fresh" : undefined); out[s.item] = (out[s.item] ?? 0) + landed(s, cm); }
  return out;
}

// ── the captain ──
export type Route = readonly [string, string];
export const ROUTES: Route[] = TRADING.flatMap((a, i) => TRADING.slice(i + 1).map((b) => [a, b] as const));
/** the crates her cog takes, and the share of a round's profit that is yours: the rest is hers and her crew's */
export const HOLD = 6, YOURS = 0.5;
export type Leg = { from: string; to: string; items: Record<string, number>; cost: number; paid: number };
/** a day's round: out with what `a` sells, home with what `b` sells; `tier`: your good name on an island (she trades in it) */
export function voyage(t: Trade, [a, b]: Route, day: number, tier: (isle: string) => number): { made: number; legs: Leg[] } {
  const legs = ([[a, b, 9, 13], [b, a, 13, 17]] as const).map(([from, to, buy, sell]): Leg => {
    const m = { x: 0, z: 0, name: to, prices: pricesNow(to, day, sell) }, load: string[] = [], now = day + sell / 24;
    const worth = (l: string[]) => t.cargo(to, m, l.map((k) => ({ items: { [k]: CRATE_FILL } })), now), cost = (k: string) => crateCost(from, k, day, buy);
    while (load.length < HOLD) {
      const best = (GOODS[from] ?? []).filter((k) => load.filter((x) => x === k).length < Math.floor(t.left(from, k, day, tier(from)) / CRATE_FILL))
        .map((k) => ({ k, gain: worth([...load, k]) - worth(load) - cost(k) })).sort((p, q) => q.gain - p.gain)[0];
      if (!best || best.gain <= 0) break;
      load.push(best.k);
    }
    const items: Record<string, number> = {}; for (const k of load) items[k] = (items[k] ?? 0) + CRATE_FILL;
    return { from, to, items, cost: load.reduce((n, k) => n + cost(k), 0), paid: worth(load) };
  });
  return { made: Math.round(legs.reduce((n, l) => n + l.paid - l.cost, 0) * YOURS), legs };
}
/** the round that would pay best on a day */
export const bestRoute = (t: Trade, day: number, tier: (isle: string) => number) => ROUTES.map((r) => ({ r, made: voyage(t, r, day, tier).made })).sort((p, q) => q.made - p.made)[0]!.r;

// ── who works for you ──
export type Morning = { day: number; paid: number; fish: Record<string, number>; round: { made: number; legs: Leg[] } | null; left: HelperId[] };
const KEY = `${setting.save}island-helpers-1`;
const items = (o: unknown) => Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0));

export class Helpers {
  /** the last dawn that was seen to */
  private day = -1;
  /** since what day each has worked for you (-1: hired today, or called back) */
  private since: Partial<Record<HelperId, number>> = {};
  /** staying at home, since what day */
  private rest: Partial<Record<HelperId, number>> = {};
  /** what they have brought in that is not in your stores yet */
  basket: Record<string, number> = {};
  /** the room there was in your stores when last seen (you may be away for days) */
  space = 0;
  route: Route | null = null;
  /** the last day the farmhand went round the animals */
  gathered = -1;
  /** the last morning's news, for the panel */
  last: { day: number; fish: number; made: number | null } = { day: -1, fish: 0, made: null };
  
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (!s) return this;
      if (typeof s.day === "number") this.day = s.day;
      for (const id of HELPER_IDS) { if (typeof s.since?.[id] === "number") this.since[id] = s.since[id]; if (typeof s.rest?.[id] === "number") this.rest[id] = s.rest[id]; }
      this.basket = items(s.basket); this.route = ROUTES.find((r) => r[0] === s.route?.[0] && r[1] === s.route?.[1]) ?? null;
      this.space = +s.space || 0;
      if (typeof s.gathered === "number") this.gathered = s.gathered;
      if (typeof s.last?.day === "number") this.last = { day: s.last.day, fish: +s.last.fish || 0, made: typeof s.last.made === "number" ? s.last.made : null };
    } catch { /* nobody hired */ }
    return this;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ day: this.day, since: this.since, rest: this.rest, basket: this.basket, space: this.space, route: this.route, gathered: this.gathered, last: this.last })); } catch { /* private mode */ } }

  resting(id: HelperId) { return this.rest[id] !== undefined; }
  /** at work on this day (it may be one gone by, while you were away) */
  works(id: HelperId, day: number) { return this.since[id] !== undefined && day >= this.since[id]! && (this.rest[id] === undefined || day < this.rest[id]!); }
  hire(id: HelperId, day: number) { this.since[id] = day; delete this.rest[id]; if (id === "farmhand") this.gathered = day; if (this.day < 0) this.day = day; this.save(); }
  /** send one home for now (no wage), or call them back */
  setRest(id: HelperId, on: boolean, day: number) { if (on) this.rest[id] = day; else { delete this.rest[id]; this.since[id] = day; if (id === "farmhand") this.gathered = day; } this.save(); }
  get count() { return Object.values(this.basket).reduce((a, n) => a + n, 0); }
  /** how much more they can bring in */
  get room() { return Math.max(BASKET, this.space) - this.count; }
  add(k: string, n: number) { const v = (this.basket[k] ?? 0) + n; if (v > 0) this.basket[k] = v; else delete this.basket[k]; }

  /**
   * The dawns since last time, one by one: each is paid for the day before out of `coins`, the deckhand's fish are landed
   * (as many as there is room for) and the captain's round is counted. `sell` hears of each round, so prices ease before the next.
   */
  dawns(day: number, coins: number, h: { hired: (id: HelperId) => boolean; sea: (day: number) => Sea; round: (r: Route | null, day: number) => { made: number; legs: Leg[] } }): Morning[] {
    const out: Morning[] = [], team = HELPER_IDS.filter((id) => h.hired(id));
    let room = this.room;
    if (!team.length) { this.day = day; return out; }
    for (const id of team) if (this.since[id] === undefined) this.hire(id, day);
    if (day - this.day > 28) this.day = day - 28;
    while (this.day < day) {
      const d = this.day++, m: Morning = { day: d + 1, paid: 0, fish: {}, round: null, left: [] };
      for (const id of team) {
        if (!this.works(id, d)) continue;
        if (id === "captain") { m.round = h.round(this.route, d); coins += m.round.made; }
        if (coins < HELPERS[id].wage) { this.rest[id] = d + 1; m.left.push(id); continue; }
        coins -= HELPERS[id].wage; m.paid += HELPERS[id].wage;
        if (id === "deckhand") for (const [k, n] of Object.entries(nightsFish(h.sea(d + 1)))) { const take = Math.min(n, room); if (take > 0) { m.fish[k] = (m.fish[k] ?? 0) + take; room -= take; this.add(k, take); } }
      }
      if (m.paid || m.round || m.left.length) { out.push(m); this.last = { day: d + 1, fish: Object.values(m.fish).reduce((a, n) => a + n, 0), made: m.round?.made ?? null }; }
    }
    if (out.length) this.save();
    return out;
  }
}
