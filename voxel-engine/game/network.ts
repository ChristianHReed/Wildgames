/**
 * The trader's network: a warehouse on each market island, and standing contracts with the islands' merchants.
 *
 *  - warehouse: a stone store by the quay (island/chain/dockside.ts `warehouse`), bought once (game/property.ts
 *    `depot-…`). It holds `ROOM` things, loose; crates are unpacked into it and packed again as you load. It is cool
 *    in there: fresh food keeps `COOL` times as long. What is in it can be sold at that island's stall a crate at a
 *    time, so a big cargo can wait for its price to come back, and it counts for that island's jobs and contracts
 *  - contract: an island wants the same thing every `EVERY` days, `RUNS` times. The price is agreed when you sign and
 *    never eases. Each delivery kept in a row adds `KEPT` to the pay, up to `MOST_KEPT`. One delivery to each round, by
 *    20:00 on its day. A warehouse with enough in it sends the goods over by itself when the time comes, wherever you
 *    are. A missed round starts the count again, two running and the contract is off (nothing is owed)
 *
 * The board offers two contracts an island, new ones every `BOARD` days, to a trader it knows (jobs.ts `REP`), and a
 * trader's rank says how many can run at once (`mostContracts`). Kept in localStorage "cozy-island-network-1".
 */
import { setting } from "./setting";
import { CRATE_FILL, priceOf } from "./economy";
import { TRADING, mulNow } from "./demand";
import { age, keepsOf } from "./pantry";
import { later, type When } from "./jobs";

export const ROOM = 160, COOL = 12;
export const EVERY = 2, RUNS = 6, BY = 20, KEPT = 0.05, MOST_KEPT = 0.25;
const BOARD = 4, OVER = 1.35;
export const depotId = (isle: string) => `depot-${isle}`;
export const mostContracts = (level: number) => [0, 0, 1, 2, 2, 3][level] ?? 3;

/** what each island takes regularly: nothing its own stall sells */
export const REGULAR: Record<string, string[]> = {
  porto: ["Goat's cheese", "Wine", "Wool", "Bread", "Smoked fish", "Honey"],
  skerry: ["Bread", "Flour", "Wine", "Olive oil", "Tomato"],
  highfield: ["Fish", "Olive oil", "Wine", "Smoked fish", "Goat's cheese"],
  vinara: ["Flour", "Wool", "Goat's cheese", "Bread", "Fish"],
};
/** what a delivery comes to at the usual price, by your good name there, and the most crates it may take */
const WORTH_OF = [0, 130, 230, 320], CRATES = [0, 2, 4, 6];

export type Contract = { id: string; isle: string; item: string; n: number; pay: number;
  /** the day the next delivery is due, those made, those made in a row, and those missed running */
  due: number; done: number; kept: number; missed: number };

/** the contracts an island offers now to a trader of this standing (0: a new face, who is offered none) */
export function contractsAt(isle: string, day: number, tier: number): Contract[] {
  const list = REGULAR[isle]; if (!list || tier < 1 || !TRADING.includes(isle)) return [];
  // (they go round the list, so each thing comes up in its turn)
  const block = Math.floor(day / BOARD), a = (block + isle.length) % list.length, b = (a + 2) % list.length, t = Math.min(tier, 3);
  return [a, b].map((i) => {
    const item = list[i]!, crates = Math.max(1, Math.min(CRATES[t]!, Math.round(WORTH_OF[t]! / (priceOf(item) * CRATE_FILL)))), n = crates * CRATE_FILL;
    // (the island's price over the weeks the contract runs, so a shortage on the day doesn't set it)
    let mul = 0; for (let d = 0; d < RUNS * EVERY; d++) mul += mulNow(isle, item, block * BOARD + d, 12) / (RUNS * EVERY);
    return { id: `${block}:${isle}:${item}`, isle, item, n, pay: Math.round(priceOf(item) * n * Math.min(1.8, mul) * OVER), due: Math.floor(day) + EVERY, done: 0, kept: 0, missed: 0 };
  });
}
/** what the next delivery pays */
export const payOf = (c: Contract) => Math.round(c.pay * (1 + Math.min(MOST_KEPT, c.kept * KEPT)));
const dueAt = (c: Contract): When => ({ day: c.due, hour: BY });
/** its round has begun (the last one's time is past) */
export const openNow = (c: Contract, now: When) => later(now, { day: c.due - EVERY, hour: c.done || c.missed ? BY : 0 });

type Goods = { items: Record<string, number>; ages: Record<string, number> };
export type Word = { c: Contract; what: "sent" | "missed" | "lost" | "over"; pay: number };
const KEY = `${setting.save}island-network-1`;
const good = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export class Network {
  /** what each island's warehouse holds */
  private goods: Record<string, Goods> = {};
  contracts: Contract[] = [];
  /** signed lately: the board doesn't offer them again */
  private signed: string[] = [];

  load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (!s) return this;
      for (const [isle, g] of Object.entries((s.goods ?? {}) as Record<string, Partial<Goods>>)) this.goods[isle] = { items: Object.fromEntries(Object.entries(g.items ?? {}).filter(([, n]) => good(n) && n > 0)), ages: { ...(g.ages ?? {}) } };
      if (Array.isArray(s.contracts)) this.contracts = s.contracts.filter((c: Contract) => c?.id && REGULAR[c.isle] && good(c.n) && good(c.pay) && good(c.due));
      if (Array.isArray(s.signed)) this.signed = s.signed;
    } catch { /* a fresh start */ }
    return this;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ goods: this.goods, contracts: this.contracts, signed: this.signed })); } catch { /* private mode */ } }

  // ── the warehouses ──
  at(isle: string): Goods { return (this.goods[isle] ??= { items: {}, ages: {} }); }
  count(isle: string) { return Object.values(this.at(isle).items).reduce((a, n) => a + n, 0); }
  room(isle: string) { return ROOM - this.count(isle); }
  /** n of a thing in (as old as `aged`), or out (n < 0); how many went */
  move(isle: string, k: string, n: number, aged = 0) {
    const g = this.at(isle), had = g.items[k] ?? 0, m = n > 0 ? Math.min(n, this.room(isle)) : Math.max(n, -had); if (!m) return 0;
    if (m > 0 && keepsOf(k)) g.ages[k] = ((g.ages[k] ?? 0) * had + aged * m) / (had + m);
    g.items[k] = had + m; if (g.items[k]! < 1) { delete g.items[k]; delete g.ages[k]; }
    return Math.abs(m);
  }
  /** time goes by in all of them (s) */
  keep(dt: number) { for (const g of Object.values(this.goods)) age(g.items, g.ages, { ...g.items }, dt, () => 1 / COOL); }

  // ── the contracts ──
  offers(isle: string, day: number, tier: number) { return contractsAt(isle, day, tier).filter((c) => !this.signed.includes(c.id) && !this.contracts.some((o) => o.isle === isle && o.item === c.item)); }
  sign(c: Contract) { this.contracts.push({ ...c }); this.signed = [...this.signed, c.id].slice(-24); this.save(); }
  leave(c: Contract) { this.contracts = this.contracts.filter((o) => o !== c); this.save(); }
  /** a delivery made: what it pays, and whether it was the last */
  deliver(c: Contract) {
    const pay = payOf(c); c.done++; c.kept++; c.missed = 0; c.due += EVERY;
    const over = c.done >= RUNS; if (over) this.contracts = this.contracts.filter((o) => o !== c);
    this.save(); return { pay, over };
  }
  /** rounds whose time is up: the warehouse there sends its goods over (`has`: you own one), or the round is missed */
  settle(now: When, has: (isle: string) => boolean): Word[] {
    const out: Word[] = [];
    for (const c of [...this.contracts]) while (this.contracts.includes(c) && later(now, dueAt(c))) {
      if (has(c.isle) && (this.at(c.isle).items[c.item] ?? 0) >= c.n) {
        this.move(c.isle, c.item, -c.n); const d = this.deliver(c); out.push({ c, what: d.over ? "over" : "sent", pay: d.pay });
      } else {
        c.kept = 0; c.missed++; c.due += EVERY; const lost = c.missed >= 2;
        if (lost) this.leave(c);
        out.push({ c, what: lost ? "lost" : "missed", pay: 0 });
      }
    }
    if (out.length) this.save();
    return out;
  }
}
