/**
 * Keeping animals: the barn on your home isle (a piece you place, bought at Highfield), the animals the stalls sell, and
 * what looking after them brings.
 *
 *  - every animal of your home isle belongs to the barn, up to `ROOM`; the rest graze outside and look after themselves
 *  - each dawn they eat from the trough (`RATION`). One that has eaten grows fonder of you, a heart a day; one that went
 *    without loses a heart, and nothing worse. What you take by hand (an egg, the milk, the wool) warms it a heart too,
 *    once a day; `Collect` in the barn takes it all in one go, but nobody is stroked by it
 *  - at `HEARTS` it gives twice as much. Two contented sheep have a lamb every few days while there is room, and a lamb
 *    that has eaten `GROWN` times is a sheep
 *
 * Dawns are counted by the calendar, so they are caught up on after a voyage. Everything follows from the day and the
 * animals' numbers, never from chance, so friends online see the same lamb. Kept in localStorage "cozy-island-barn-1".
 */
import { FEED } from "./livestock";
import type { AnimalTarget } from "./layout";
import { setting } from "./setting";

type Kind = AnimalTarget["kind"];
export const ROOM = 12, TROUGH = 60, HEARTS = 3, GROWN = 3;
/** what each eats at dawn */
export const RATION: Record<Kind, number> = { hen: 0.5, lamb: 0.5, goat: 1, sheep: 1 };
/** a lamb every so many days */
const LAMBING = 4;
/** what the stalls sell, and which: you carry it aboard and home yourself (livestock.ts) */
export const LIVESTOCK: Record<string, { kind: Kind; price: number }[]> = {
  porto: [{ kind: "hen", price: 45 }, { kind: "goat", price: 140 }],
  skerry: [{ kind: "goat", price: 120 }],
  highfield: [{ kind: "hen", price: 40 }, { kind: "lamb", price: 90 }, { kind: "sheep", price: 150 }],
  vinara: [{ kind: "goat", price: 130 }],
};
export const WHAT_FOR: Record<Kind, string> = { hen: "An egg every few hours", goat: "Milk every few hours, for cheese", sheep: "Wool every day; two of them have lambs", lamb: `A sheep after ${GROWN} days at a full trough` };
const NAMES = ["Daisy", "Clover", "Juno", "Pepper", "Olive", "Biscuit", "Hazel", "Fig", "Poppy", "Nettle", "Saffron", "Bramble", "Thyme", "Marigold", "Pip", "Sorrel", "Almond", "Fern", "Honey", "Tansy", "Plum", "Willow", "Basil", "Cricket"];
/** the same name for life */
export const nameOf = (id: number) => NAMES[(id * 7 + Math.floor(id / 24)) % NAMES.length]!;
/** a new animal's number for life: clear of the islands' own (livestock.ts `beastId`) */
export const newId = (r = Math.random()) => 1e6 + Math.floor(r * 1e8);

export type Care = { love: number; ate: number; met: number };
export type Dawn = { hungry: number; fed: number; born: { id: number; by: number }[]; grown: number[] };
const SAVE = `${setting.save}island-barn-1`;

export class Barn {
  trough = 0;
  /** the last dawn that was seen to */
  private day = -1;
  private care = new Map<number, Care>();

  of(id: number): Care { return this.care.get(id) ?? { love: 0, ate: 0, met: -1 }; }
  love(id: number) { return this.of(id).love; }
  /** what an animal gives now, for each one of its plain gift */
  gives(id: number) { return this.love(id) >= HEARTS ? 2 : 1; }
  /** which of the isle's animals the barn has room for: the first come */
  residents<T extends { id: number }>(herd: readonly T[]) { return [...herd].sort((a, b) => a.id - b.id).slice(0, ROOM); }
  ration(herd: readonly { id: number; kind: Kind }[]) { return this.residents(herd).reduce((n, a) => n + RATION[a.kind], 0); }

  /** seen to by hand: fonder of you, once a day (true: a new heart) */
  meet(id: number, day: number) {
    const c = this.of(id), up = c.met !== day && c.love < HEARTS;
    this.care.set(id, { ...c, met: day, love: up ? c.love + 1 : c.love }); return up;
  }
  /** what would go in from a bag: one kind of feed at a time, wheat first, so nothing goes to the goats unasked */
  feedFrom(bag: Record<string, number>) {
    const k = FEED.find((f) => (bag[f] ?? 0) >= 1), n = k ? Math.min(Math.floor(bag[k]!), Math.ceil(TROUGH - this.trough)) : 0;
    return k && n > 0 ? { k, n } : null;
  }
  pour(n: number) { this.trough = Math.min(TROUGH, this.trough + n); }

  /** the dawns since last time, one by one (a lamb born on the way eats with the others from the next);
   * `fill`: whoever sees to the trough before they eat, told how much is wanting */
  dawns(day: number, herd: readonly { id: number; kind: Kind }[], fill?: (day: number, need: number) => void): Dawn {
    const out: Dawn = { hungry: 0, fed: 0, born: [], grown: [] };
    if (this.day < 0) this.day = day; // (the barn is new)
    let all = herd.map((a) => ({ id: a.id, kind: a.kind }));
    for (const id of this.care.keys()) if (!all.some((a) => a.id === id)) this.care.delete(id);
    if (day - this.day > 28) this.day = day - 28; // (a year away: the last season tells)
    while (this.day < day) {
      this.day++; out.hungry = 0; out.fed = 0;
      const here = this.residents(all);
      fill?.(this.day, Math.ceil(this.ration(here) - this.trough));
      for (const a of here) {
        const c = this.of(a.id), eats = this.trough >= RATION[a.kind];
        if (eats) { this.trough -= RATION[a.kind]; out.fed++; } else out.hungry++;
        this.care.set(a.id, { met: c.met, ate: c.ate + (eats ? 1 : 0), love: Math.max(0, Math.min(HEARTS, c.love + (eats ? 1 : -1))) });
        if (a.kind === "lamb" && eats && c.ate + 1 >= GROWN) { a.kind = "sheep"; out.grown.push(a.id); }
      }
      const ewes = here.filter((a) => a.kind === "sheep" && !out.grown.includes(a.id) && this.love(a.id) >= HEARTS);
      if (this.day % LAMBING === 0 && ewes.length >= 2 && all.length < ROOM) {
        const by = ewes[(this.day / LAMBING) % ewes.length]!.id, id = newId((((by % 9973) * 31 + this.day * 7919) % 99991) / 99991);
        if (!all.some((a) => a.id === id)) { all = [...all, { id, kind: "lamb" }]; out.born.push({ id, by }); }
      }
    }
    return out;
  }

  save() {
    if (this.day < 0) return;
    try { localStorage.setItem(SAVE, JSON.stringify({ day: this.day, trough: this.trough, care: [...this.care].map(([id, c]) => [id, c.love, c.ate, c.met]) })); } catch { /* private mode */ }
  }
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null"); if (!s) return;
      const n = (v: unknown, lo: number, hi: number) => Math.max(lo, Math.min(hi, +(v as number) || 0));
      this.day = typeof s.day === "number" ? s.day : -1; this.trough = n(s.trough, 0, TROUGH);
      for (const [id, love, ate, met] of s.care ?? []) this.care.set(+id, { love: n(love, 0, HEARTS), ate: n(ate, 0, 1e6), met: n(met, -1, 1e9) });
    } catch { /* an empty barn */ }
  }
}
