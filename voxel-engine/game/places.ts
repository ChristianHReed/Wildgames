/**
 * The things of a town you can use, and its trades.
 *
 * A `Place` is a spot (or a room) with what you can do there: draw water, climb the tower, trade with the smith. A town
 * is a list of them (medieval/lakeside.ts), so another town is another list. `Places` is the game's extra that finds the
 * ones in reach, and keeps what each remembers (when a bed of cabbages was last picked, how much bread is left today).
 *
 * A `Trade` is a shop: what it sells and buys, how many a day, its hours, a day's odd job and anything special. A trade
 * pays more than the market for the few things it needs, and more again the better your name in its town (errands.ts).
 * What one sells costs at least `DEAR` times its worth, over the most anyone ever pays, so nothing can be sold back at a gain.
 */
import { setting } from "./setting";
import { priceOf } from "./economy";
import { label } from "./cook";
import { nums } from "./nums";
import type { Player } from "../farm/player";
import type { Extra, ExtraCtx } from "./layout";
import type { NetPart } from "../farm/scene";
import type { Box, Stores } from "./storage";
import type { Path } from "./ranks";
import type { ToolId } from "./kit";

export type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
/** somewhere to sleep: the mattress's middle and top, the floor, which way the head lies, where to stand beside it */
export type Bed = { x: number; z: number; y: number; floor: number; head: [number, number]; side: { x: number; z: number } };
/** what a place can see and do, besides what every extra can */
export type PlaceCtx = ExtraCtx & {
  readonly me: Player; readonly bag: Record<string, number>; readonly hunger: number; readonly stores: Stores;
  give(k: string, n: number): void;
  /** take things out of the bag (false: not that many) */
  take(k: string, n: number): boolean;
  /** coins into the purse */
  paid(n: number): void;
  /** fill the hunger bar by this much (or empty it) */
  feed(n: number): void;
  /** drink this much (0..100), or at a well your fill, and the waterskin's (game/survival.ts; not in every land) */
  drink?(n: number | "fill"): void;
  /** the barrel in your arms, or else beside you, that could be filled with water here (game/survival.ts); and fill it */
  barrel?(): boolean; fillBarrel?(): void;
  /** well rested for some hours */
  rest(hours: number): void;
  /** show rows, worked out afresh after each press; it closes when you walk off */
  panel(title: string, rows: () => Row[], here?: boolean): void;
  close(): void;
  /** talk to somebody close by, by name */
  meet?(name: string): void;
  sleep(bed: Bed): void;
  /** stand somewhere else (up a tower) */
  put(x: number, y: number, z: number, yaw: number): void;
  /** the watering can: none, full, or room in it; and fill it */
  can(): "none" | "full" | "low"; fillCan(): void;
  icon(k: string): string; sound(name: string): void;
  /** have you bought this (a deed's id: property.ts)? and it is yours from now on, paid for already */
  has?(deed: string): boolean; gain?(deed: string): void;
  /** do you own this tool (kit.ts)? it is yours from now on; and use it here and now: it goes into your hand, and you swing it */
  owns?(tool: ToolId): boolean; learnTool?(tool: ToolId): void; wield?(tool: ToolId): void;
  /** what your boats carry, as a cart's load (game/errands.ts) */
  holds?(): { load: Box[]; x: number; z: number; hand(b: Box): void }[];
  /** what a blacksmith of this name does for your weapons, as rows; a weapon came off the anvil under your own hammer */
  mends?(who: string): Row[]; forged?(): void;
  /** is yours of this weapon worn, so that a whole one is worth the change; and change them */
  renews?(gear: string): boolean; renew?(gear: string): void;
  /** your rank on a path (ranks.ts) */
  rank?(p: Path): number;
  /** lay a campfire where you stand (false: not here; it has said why) */
  fire?(): boolean;
  /** tell the tour something was done */
  done?(what: string): void;
  /** haul on a rope: so many response circles, then `done` with the share of them you met (0..1) */
  heave?(times: number, done: (share: number) => void): void;
  /** show what came up, large; and a find for the 🐚 collection (true: the first of its kind) */
  caught?(icon: string, title: string, text: string): void; keep?(decor: string): boolean;
};
/** `when`: with empty hands (unless told otherwise), with a box in your arms, holding a cart, or driving one */
export type PlaceAct = { id: string; icon: string; label: string; when?: readonly ("free" | "carry" | "cart" | "drive")[]; /** anything else to do here comes before it */ last?: boolean; /** only where a button would stand empty, the tool in hand's own too */ spare?: boolean; go(c: PlaceCtx): void };
export type Marks = {
  /** a number kept for this place (0 if none), and keeping one */
  get(k: string): number; set(k: string, v: number): void;
};
export type Place = { id: string; near(x: number, y: number, z: number): boolean; acts(c: PlaceCtx, m: Marks): PlaceAct[] };

/** within `r` of a point, on about its level */
export const spot = (x: number, y: number, z: number, r: number) => (px: number, py: number, pz: number) => Math.hypot(px - x, pz - z) < r && Math.abs(py - y) < 1.6;
const today = (c: ExtraCtx) => Math.floor(c.clock().day);
/** something that can be done once a day */
export const onceADay = (c: ExtraCtx, m: Marks, k: string) => ({ ready: m.get(k) !== today(c) + 1, done: () => m.set(k, today(c) + 1) });

// ───────────────────────── trades ─────────────────────────
export const DEAR = 1.6;
/** what a good name in a town adds to what its trades pay, at most */
export const NAME_MOST = 0.2;
export type Trade = {
  id: string; name: string; icon: string; who: string;
  /** open from, to (hours) */
  hours: readonly [number, number];
  /** what it sells, how many a day, and the price (else DEAR times its worth) */
  sells?: readonly { item: string; n: number; price?: number }[];
  /** what it wants, how many a day, and what one is worth to it */
  buys?: readonly { item: string; n: number; price: number }[];
  /** work for an hour, once a day: it makes you hungry, and pays in coins or in kind */
  chore?: { icon: string; name: string; sub: string; pay?: number; item?: string; hunger: number; done: string };
  /** anything else on offer */
  more?(c: PlaceCtx, m: Marks, again: () => void): Row[];
};
export const sellPrice = (s: { item: string; price?: number }) => s.price ?? Math.ceil(priceOf(s.item) * DEAR);

/** how many were bought or sold today */
function tally(c: ExtraCtx, m: Marks, k: string) {
  const d = today(c) + 1, v = m.get(k), n = Math.floor(v / 1000) === d ? v % 1000 : 0;
  return { n, add: (a: number) => m.set(k, d * 1000 + n + a) };
}
export const isOpen = (t: Trade, hour: number) => hour >= t.hours[0] && hour < t.hours[1];

function tradeRows(c: PlaceCtx, t: Trade, m: Marks, name: () => number): Row[] {
  const rows: Row[] = [], none = () => {}, row = (icon: string, n: string, sub: string, btn = "", ok = false, go: () => void = none) => rows.push({ icon, name: n, sub, btn, ok, go });
  if (!isOpen(t, c.clock().hour)) { row("🌙", "Closed for the night", `${t.who} opens again at ${t.hours[0]}:00`); return rows; }
  rows.push(...(t.more?.(c, m, none) ?? []));
  for (const b of t.buys ?? []) {
    const k = tally(c, m, `buy:${b.item}`), left = b.n - k.n, have = Math.floor(c.bag[b.item] ?? 0), n = Math.min(left, have), each = b.price * (1 + name()), sum = Math.max(1, Math.round(each * n));
    row(c.icon(b.item), `Wants ${label(b.item).toLowerCase()}`, left <= 0 ? "That's enough for today" : `${Math.round(each * 10) / 10} each, ${left} more today · you have ${have}`, n > 0 ? `Sell ${n} for ${sum}` : left > 0 ? "Sell" : "", n > 0, () => {
      if (c.take(b.item, n)) { k.add(n); c.paid(sum); }
    });
  }
  for (const s of t.sells ?? []) {
    const k = tally(c, m, `sell:${s.item}`), left = s.n - k.n, cost = sellPrice(s);
    row(c.icon(s.item), label(s.item), left > 0 ? `${left} left today` : "Sold out till tomorrow", left > 0 ? `Buy ${cost}` : "", c.coins() >= cost, () => { if (c.pay(cost)) { k.add(1); c.give(s.item, 1); } });
  }
  const w = t.chore, job = choreOf(c, t, m);
  if (w && job) row(w.icon, w.name, job.ready ? `${w.sub} · ${w.pay ? `pays ${w.pay} 🪙` : `you keep ${label(w.item!).toLowerCase()}`}, hungry work` : "Done for today", job.ready ? "Lend a hand" : "", job.fit, job.go);
  return rows;
}
/** a trade's odd job: is it still to do today, are you fit for it, and doing it (from its panel, or at the forge itself) */
export function choreOf(c: PlaceCtx, t: Trade, m: Marks) {
  const w = t.chore; if (!w) return null;
  const once = onceADay(c, m, "chore");
  return { ready: once.ready, fit: c.hunger > w.hunger + 5, go: () => { once.done(); c.feed(-w.hunger); c.sound("knock"); if (w.pay) c.paid(w.pay); if (w.item) c.give(w.item, 1); c.say(w.done, 2.4); } };
}
/** a place that is a shop's room or its stall; several places can share one trade (and what is left of its day) */
export function tradePlace(t: Trade, near: Place["near"], verb = `${t.name}`, name: () => number = () => 0): Place {
  return { id: `trade:${t.id}`, near, acts: (_c, m) => [{ id: `trade:${t.id}`, icon: t.icon, label: verb, go: (c) => { c.sound("bell"); c.panel(`${t.icon} ${t.name} · ${t.who}`, () => tradeRows(c, t, m, name)); } }] };
}

// ───────────────────────── the extra ─────────────────────────
export class Places implements Extra {
  readonly mesh = new Float32Array(0); readonly v = 0;
  private marks: Record<string, number> = {};
  private key: string;
  constructor(town: string, private list: readonly Place[]) {
    this.key = `${setting.save}island-places-1:${town}`; this.net.id = `places:${town}`;
    try { Object.assign(this.marks, JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* nothing remembered */ }
  }
  /** (online: a day's bread and a day's odd job are everyone's together) */
  readonly net: NetPart = { id: "", tell: () => ({ marks: this.marks }), hear: (m) => { this.marks = nums(m.marks); this.save(); } };
  update() {}
  /** what a place remembers */
  of(id: string): Marks { return { get: (k) => this.marks[`${id}/${k}`] ?? 0, set: (k, v) => { this.marks[`${id}/${k}`] = v; this.save(); } }; }
  acts(c: PlaceCtx) { const p = c.me; return this.list.flatMap((l) => (l.near(p.x, p.footY, p.z) ? l.acts(c, this.of(l.id)) : [])); }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.marks)); } catch { /* private mode */ } }
}
