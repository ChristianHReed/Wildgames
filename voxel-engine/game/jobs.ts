/**
 * Delivery jobs: what the notice board by each market offers (game/jobdesk.ts shows it and carries it out).
 *
 *  - errand: a mail sack or a medicine chest for another island. It goes in your bag, so any boat will do, or the ferry
 *  - supply: an island needs so many of a thing by a day. You find or make them; it pays better than the stall there
 *  - crates: somebody's goods, set out on the quay in crates. You need a boat that carries them
 *  - passenger: someone to take to another island in your own boat
 *
 * Before a festival (game/festivals.ts) every board also asks for what the festival needs: food for its table, its
 * decorations by the crate, and a performer who must be there before the dancing starts. Those pay more.
 *
 * The board is worked out from the day and the island (`offers`), so it is the same all day and nothing of it needs
 * saving; only the jobs you took, the ones done today and your good name on each island are kept (`Jobs`). A job past
 * its time is lost, but costs nothing. Jobs done for an island make your good name there (`REP`): its market pays more.
 */
import { setting } from "./setting";
import { CRATE_FILL, priceOf } from "./economy";
import { TRADING, mulNow } from "./demand";
import { marketOf, nextFest, type Fest } from "./festivals";

export type JobKind = "errand" | "supply" | "crates" | "passenger";
/** a moment: day count and hour */
export type When = { day: number; hour: number };
export type Job = {
  id: string; kind: JobKind; from: string; to: string; by: When; pay: number;
  /** the thing to bring and how many (all but a passenger) */
  item?: string; n?: number;
  /** a passenger: who, and what they are going for; `look`: a seed for how they look */
  who?: string; why?: string; look?: number; sex?: "m" | "f";
  /** the festival it is for */
  fest?: string;
  /** a passenger: the boat of yours they sit in (null: they wait by the board they came from), and the island she is at */
  boat?: string | null; at?: string;
};

/** in the home waters, where a rowboat may go */
const NEAR = ["porto", "skerry"];
/** a boat fit for the way to the far islands (fleet.ts seaworthy) */
const FAR_SEA = 2;
export const seaFor = (a: string, b: string) => (NEAR.includes(a) && NEAR.includes(b) ? 0 : FAR_SEA);

/** what each island asks for on its board, all of it worth bringing there */
const NEEDS: Record<string, string[]> = {
  porto: ["Egg", "Goat's cheese", "Wine", "Grapes", "Bread", "Grilled fish"],
  skerry: ["Tomato", "Onion", "Carrot", "Cabbage", "Bread", "Flour", "Wine"],
  highfield: ["Fish", "Crab", "Fish stew", "Olive oil", "Grilled fish", "Dried fish", "Smoked fish"],
  vinara: ["Fish", "Bread", "Flour", "Wool", "Jar of sardines", "Pizza"],
};
/** what each island ships out by the crate */
const SHIPS: Record<string, string> = { porto: "Roof tiles", skerry: "Fishing nets", highfield: "Barley sacks", vinara: "Vine cuttings" };
const FEST_JOBS: Record<string, { crates: string; table: [string, number][]; who: readonly [string, "m" | "f"]; why: string }> = {
  blossom: { crates: "Paper garlands", table: [["Bread", 4], ["Egg", 12]], who: ["Livia the harpist", "f"], why: "to play for the Blossom Dance" },
  derby: { crates: "Prize cups", table: [["Bread", 4], ["Onion", 16]], who: ["Old Kosta the weigher", "m"], why: "to weigh the fish at the Derby" },
  vintage: { crates: "Wine cups", table: [["Bread", 4], ["Fish stew", 2]], who: ["Dario the juggler", "m"], why: "to juggle at the Vintage Feast" },
  lantern: { crates: "Paper lanterns", table: [["Fish stew", 2], ["Bread", 4]], who: ["Zarifa the fire dancer", "f"], why: "to dance on Lantern Night" },
};
const RIDERS = [["Selene", "f"], ["Bastian", "m"], ["Tamsin", "f"], ["Leandro", "m"], ["Ione", "f"], ["Caspian", "m"], ["Marit", "f"], ["Rufus", "m"]] as const;
const rider = ([who, sex]: readonly [string, "m" | "f"]) => ({ who, sex });
const WHYS = ["to see a sister", "for a wedding", "to look at a house", "to start work there", "for a rest by the sea", "to visit an old friend"];

/** a supply job pays this much more than the market there; a festival's table more again */
export const SUPPLY = 1.4, FEST_SUPPLY = 1.6, FEST_FARE = 1.5;
/** the pay for a way of `d` metres: a passenger, an errand, and each crate */
export const fareFor = (d: number) => Math.round(8 + d / 20);
export const errandFor = (d: number) => Math.round(6 + d / 25);
export const crateFor = (d: number) => Math.round(8 + d / 25);

const seedOf = (day: number, isle: string) => { let h = Math.floor(day) * 7919 + 13; for (const c of isle) h = (h * 31 + c.charCodeAt(0)) % 2147483647; return h || 1; };
const rng = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
export const later = (a: When, b: When) => a.day * 24 + a.hour >= b.day * 24 + b.hour;

/** what an island's board offers on a day; `dist`: metres of sea between two islands */
export function offers(isle: string, day: number, hour: number, dist: (a: string, b: string) => number): Job[] {
  if (!TRADING.includes(isle)) return [];
  const d0 = Math.floor(day), r = rng(seedOf(d0, isle)), pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)]!;
  r(); r(); // (a small seed's first numbers are all alike)
  const others = TRADING.filter((i) => i !== isle), near = others.filter((i) => NEAR.includes(i)), by = (days: number): When => ({ day: d0 + days, hour: 20 });
  const id = (k: string) => `${d0}:${isle}:${k}`, list: Job[] = [];
  const f = nextFest(day, hour);
  if (f && f.in <= 1 && !later({ day, hour }, { day: f.day, hour: f.f.dance[0] })) list.push(...festJobs(f.f, f.day, isle, dist));
  { const to = pick(near); list.push({ id: id("errand"), kind: "errand", from: isle, to, by: by(2), item: pick(["Mail sack", "Medicine chest"]), n: 1, pay: errandFor(dist(isle, to)) }); }
  { // (the first is for here or next door, so there is always one within a rowboat's reach)
    const to = NEAR.includes(isle) ? pick(NEAR) : pick(TRADING), taken = new Set(list.map((j) => j.item)), item = pick(NEEDS[to]!.filter((k) => !taken.has(k))), n = Math.max(2, Math.min(12, Math.round(42 / priceOf(item))));
    list.push(supply(id("supply"), isle, to, item, n, by(3), SUPPLY, day));
  }
  { const to = r() < 0.5 ? pick(near) : pick(others); list.push({ id: id("rider"), kind: "passenger", from: isle, to, by: by(2), pay: fareFor(dist(isle, to)), ...rider(pick(RIDERS)), why: pick(WHYS), look: 1 + Math.floor(r() * 9999) }); }
  { const to = pick(others), n = 1 + Math.floor(r() * 3); list.push({ id: id("crates"), kind: "crates", from: isle, to, by: by(3), item: SHIPS[isle]!, n: n * CRATE_FILL, pay: n * crateFor(dist(isle, to)) }); }
  return list;
}
const supply = (id: string, from: string, to: string, item: string, n: number, by: When, more: number, day: number): Job =>
  ({ id, kind: "supply", from, to, by, item, n, pay: Math.round(priceOf(item) * Math.min(1.8, mulNow(to, item, Math.floor(day), 12)) * n * more) + 5 });

/** a festival's own jobs: the same on every board, till the dancing starts */
function festJobs(f: Fest, day: number, isle: string, dist: (a: string, b: string) => number): Job[] {
  const j = FEST_JOBS[f.id]!, by = { day, hour: f.dance[0] }, to = marketOf(f), list: Job[] = [];
  j.table.forEach(([item, n], i) => {
    // (priced for the day itself, so it doesn't change overnight)
    list.push({ ...supply(`fest:${day}:table${i}`, isle, to, item, n, by, FEST_SUPPLY, day), fest: f.id });
  });
  if (isle !== to) {
    list.push({ id: `fest:${day}:crates`, kind: "crates", from: isle, to, by, item: j.crates, n: 2 * CRATE_FILL, pay: Math.round(2 * crateFor(dist(isle, to)) * FEST_FARE), fest: f.id });
    list.push({ id: `fest:${day}:rider`, kind: "passenger", from: isle, to, by, pay: Math.round(fareFor(dist(isle, to)) * FEST_FARE), ...rider(j.who), why: j.why, look: 500 + day, fest: f.id });
  }
  return list;
}

/** how many jobs you can have at once */
export const MOST = 4;
/** your good name on an island: from how many jobs' worth (a festival's counts 2), what they call you, what the market adds */
export const REP = [{ from: 0, name: "A new face", add: 0 }, { from: 2, name: "Known here", add: 0.03 }, { from: 6, name: "A friend", add: 0.06 }, { from: 12, name: "One of us", add: 0.1 }];
/** (a town on a road has shops of its own beside the market, so its market can only go up by half as much, or what they sell could be sold back at a gain:
 * medieval/check.ts) */
if (setting.lake) for (const r of REP) r.add /= 2;
export const repOf = (n: number) => REP.filter((r) => n >= r.from).pop()!;

const KEY = `${setting.save}island-jobs-1`;
/** the jobs you have, those done (so the board doesn't offer them again) and your good name; kept in localStorage */
export class Jobs {
  active: Job[] = []; done: string[] = []; rep: Record<string, number> = {};
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (!s) return;
      if (Array.isArray(s.active)) this.active = s.active.filter((j: Job) => j?.id && j.to && j.by);
      if (Array.isArray(s.done)) this.done = s.done;
      if (s.rep && typeof s.rep === "object") this.rep = s.rep;
    } catch { /* a fresh start */ }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ active: this.active, done: this.done, rep: this.rep })); } catch { /* private mode */ } }
  /** what the board still has for you: not taken, and no two jobs with the same thing to carry (they'd be mixed up) */
  open(list: Job[]) { return list.filter((j) => !this.done.includes(j.id) && !this.active.some((a) => a.id === j.id)); }
  clash(j: Job) { return !!j.item && this.active.some((a) => a.item === j.item); }
  add(j: Job) { this.active.push({ ...j, ...(j.kind === "passenger" ? { at: j.from, boat: null } : {}) }); this.save(); }
  /** a job is over: done (`paid`), given up or too late */
  end(j: Job, paid: boolean) {
    this.active = this.active.filter((a) => a !== j);
    this.done = [...this.done, j.id].slice(-40); // (boards change daily: only the last few days' matter)
    if (paid) this.rep[j.to] = (this.rep[j.to] ?? 0) + (j.fest ? 2 : 1);
    this.save();
  }
  /** what a market adds for your good name (1 = nothing) */
  bonus(isle: string) { return 1 + repOf(this.rep[isle] ?? 0).add; }
}
