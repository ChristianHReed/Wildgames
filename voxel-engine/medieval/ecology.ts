/**
 * What lives off what in the realm: one food web, in two halves.
 *
 * THE LIST (`EATS`): what each kind of animal eats, best liked first: grass, the plants of undergrowth.ts in their season,
 * fish, other animals. wildlife.ts goes by it when an animal looks for its next meal.
 *
 * THE NUMBERS (`Ecology`): the land in squares of 256 m, each with how green it is, how many deer, boar, goats and hares
 * live there, how the wolves, bears and lynxes do, and how full its water is of fish. What a square can feed comes from its
 * country (biomes.ts) and its water. Then everything leans on everything else:
 *
 *   rain and the season -> green -> deer, boar, goats, hares -> wolves, lynxes, bears -> what they leave feeds the green
 *   green banks -> fish -> bears (and you)
 *
 * Shoot too many deer and the green comes up, the boar and hares do better, and the wolves go hungry: hungry ones look at
 * you, and in time there are fewer of them. Shoot the wolves and the deer graze the land thin. Left alone, a square finds
 * its balance again within a season or two, helped by what wanders in from round about.
 *
 * Only the squares near somebody go on; one you come back to catches up on the days between. They are saved with the game.
 */
import { seasonAt, seasonOf } from "../game/seasons";
import { setting } from "../game/setting";
import type { Biome } from "./biomes";
import { bears, seen } from "./forage";
import type { PlantName } from "./undergrowth";

export type Grazer = "deer" | "boar" | "goat" | "hare";
export type Hunter = "wolf" | "bear" | "lion";
/** ... and the great wolves, who are not counted: there is one pack, in Ironwood (ironwood.ts) */
export type Lot = Grazer | Hunter | "greatwolf";
export const GRAZERS: readonly Grazer[] = ["deer", "boar", "goat", "hare"], HUNTERS: readonly Hunter[] = ["wolf", "bear", "lion"];

type Food = {
  /** grass fills it (a lawn of it, or a bite now and then) */
  grass?: number;
  /** the plants it likes, best first: their greenery, or with "ripe" only what they bear (forage.ts says when) */
  plants: readonly (readonly [PlantName, "ripe"?])[];
  /** the animals it hunts, best liked first */
  prey?: readonly Grazer[];
  /** it stands in the shallows for fish; it eats what others left dead */
  fish?: boolean; carrion?: boolean;
};
export const EATS: Record<Lot, Food> = {
  deer: { grass: 1, plants: [["bluebells", "ripe"], ["bilberry"], ["heather"], ["cloudberry"], ["lingonberry"]] },
  boar: { grass: 0.3, plants: [["cep", "ripe"], ["chanterelle", "ripe"], ["garlic", "ripe"], ["bracken"], ["fern"]] },
  goat: { grass: 0.8, plants: [["saxifrage"], ["avens"], ["heather"], ["crowberry"]] },
  hare: { grass: 1, plants: [["cowparsley", "ripe"], ["thistle"], ["thrift"], ["marram"], ["heather"]] },
  wolf: { plants: [], prey: ["deer", "boar", "goat", "hare"], carrion: true },
  bear: { plants: [["bilberry", "ripe"], ["cloudberry", "ripe"], ["lingonberry", "ripe"], ["crowberry", "ripe"], ["garlic", "ripe"]], prey: ["deer", "boar"], fish: true, carrion: true },
  lion: { plants: [], prey: ["hare", "goat", "deer"], carrion: true },
  greatwolf: { plants: [], prey: ["deer", "boar", "goat"], carrion: true },
};
/** what a kind likes to eat now, best first: only what is to be seen, and what has to be ripe only when it is */
export const likes = (k: Lot, season: number): PlantName[] => {
  const now = seasonOf(season).id;
  return EATS[k].plants.filter(([n, ripe]) => (ripe ? bears(n, now) !== null : seen(n, now))).map(([n]) => n);
};

/** the side of a square (m), and how many places a side it is looked at in */
export const SQUARE = 256;
const LOOKS = 4;
/** how many of each a square all of one country feeds */
const FEEDS: Partial<Record<Biome, Partial<Record<Grazer, number>>>> = {
  meadow: { deer: 4, hare: 5 }, greenwood: { deer: 3.5, boar: 3.5 }, pinewood: { deer: 2.5, boar: 1.5, goat: 1 }, oldwood: { deer: 2, boar: 4 },
  ironwood: { deer: 4, boar: 5 }, heath: { deer: 1.5, goat: 4, hare: 4 }, fell: { goat: 5 }, bog: { deer: 1, hare: 1 }, bank: { deer: 1.5 }, shore: { hare: 2 },
};
/** how quickly each breeds (a day), how much one eats (a deer: 1), and what share of them a full lot of hunters takes in a day */
const BREED: Record<Grazer, number> = { deer: 0.6, boar: 0.8, goat: 0.5, hare: 1.4 }, BITES: Record<Grazer, number> = { deer: 1, boar: 0.6, goat: 0.6, hare: 0.15 };
const TAKES: Record<Hunter, Partial<Record<Grazer, number>>> = { wolf: { deer: 0.16, boar: 0.1, goat: 0.06, hare: 0.05 }, bear: { deer: 0.03, boar: 0.03 }, lion: { hare: 0.28, goat: 0.08, deer: 0.03 } };
/** what the green does in each season: how it grows; and what a bear finds on it */
const GROWS = [1.4, 1.1, 0.6, 0.12], BERRIES = [0.35, 0.8, 1, 0];
/** days it takes a square nobody has seen to settle, and the most it catches up on; one step (days) */
const SETTLE = 12, STEP = 0.1;

export type Square = {
  i: number; j: number;
  /** what it can feed; is there water in it or by it (0..1 of the places looked at), and is it the sea's */
  most: Record<Grazer, number>; wet: number; sea: boolean;
  /** when it was last brought up to date (days) */
  at: number;
  /** how green it is (0..1), and how full of fish its water is (0..1) */
  green: number; fish: number;
  /** how many of each grazer; how each hunter does, against what is usual (1) */
  herd: Record<Grazer, number>; pack: Record<Hunter, number>;
};
export type Country = { heightAt(x: number, z: number): number; biome(x: number, z: number): Biome; /** the water here is the sea's */ salt(x: number, z: number): boolean };

/** how well a grazer does in a kind of country (0: not at all) */
export const suits = (k: Grazer, b: Biome) => FEEDS[b]?.[k] ?? 0;
const unit = (v: number) => Math.max(0, Math.min(1, v));
const round = (v: number) => Math.round(v * 1000) / 1000;

export class Ecology {
  private squares = new Map<string, Square>(); private readonly key = `${setting.save}ecology-1`; private day = 0;
  private kept = new Map<string, number[]>();
  constructor(private country: Country) {
    try { for (const r of JSON.parse(localStorage.getItem(this.key) ?? "[]")) if (this.sound(r)) this.kept.set(`${r[0]}:${r[1]}`, r); } catch { /* the land as it is without you */ }
  }
  private sound(r: unknown): r is number[] { return Array.isArray(r) && r.length === 12 && r.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e6); }
  save() {
    for (const s of this.squares.values()) this.kept.set(`${s.i}:${s.j}`, this.row(s));
    // (the ones seen last; the rest will have healed by the time you are back)
    const l = [...this.kept.values()].sort((a, b) => b[2]! - a[2]!).slice(0, 150);
    try { localStorage.setItem(this.key, JSON.stringify(l)); } catch { /* private mode */ }
  }
  private row = (s: Square): number[] => [s.i, s.j, s.at, s.green, s.fish, s.herd.deer, s.herd.boar, s.herd.goat, s.herd.hare, s.pack.wolf, s.pack.bear, s.pack.lion].map(round);
  private read(s: Square, r: readonly number[]) {
    s.at = Math.min(r[2]!, this.day); s.green = unit(r[3]!); s.fish = unit(r[4]!);
    GRAZERS.forEach((k, n) => { s.herd[k] = Math.max(0, Math.min(s.most[k] * 2, r[5 + n]!)); }); HUNTERS.forEach((k, n) => { s.pack[k] = Math.max(0, Math.min(3, r[9 + n]!)); });
  }

  /** the clock (days since the start) */
  now(day: number) { if (day < this.day - 0.5) for (const s of this.squares.values()) s.at = Math.min(s.at, day); this.day = day; }
  /** the square a place is in, up to date */
  by(x: number, z: number): Square { return this.of(Math.floor(x / SQUARE), Math.floor(z / SQUARE)); }
  private of(i: number, j: number): Square {
    const key = `${i}:${j}`; let s = this.squares.get(key);
    if (!s) {
      this.squares.set(key, (s = this.survey(i, j))); const was = this.kept.get(key); if (was) this.read(s, was);
      if (this.squares.size > 120) for (const [k, o] of this.squares) if (this.day - o.at > 0.2) { this.kept.set(k, this.row(o)); this.squares.delete(k); }
    }
    if (s.at < this.day) this.pass(s, this.day);
    return s;
  }
  /** the squares whose middle is within `r` of a place */
  round(x: number, z: number, r: number): Square[] {
    const out: Square[] = [], lo = (v: number) => Math.floor((v - r) / SQUARE), hi = (v: number) => Math.floor((v + r) / SQUARE);
    for (let j = lo(z); j <= hi(z); j++) for (let i = lo(x); i <= hi(x); i++) if (Math.hypot((i + 0.5) * SQUARE - x, (j + 0.5) * SQUARE - z) <= r) out.push(this.of(i, j));
    return out.length ? out : [this.by(x, z)];
  }
  private survey(i: number, j: number): Square {
    const most: Record<Grazer, number> = { deer: 0, boar: 0, goat: 0, hare: 0 }; let wet = 0, salt = 0;
    for (let a = 0; a < LOOKS; a++) for (let b = 0; b < LOOKS; b++) {
      const x = (i + (a + 0.5) / LOOKS) * SQUARE, z = (j + (b + 0.5) / LOOKS) * SQUARE;
      if (this.country.heightAt(x, z) < 0) { wet++; if (this.country.salt(x, z)) salt++; continue; }
      const f = FEEDS[this.country.biome(x, z)]; if (f) for (const k of GRAZERS) most[k] += (f[k] ?? 0) / LOOKS ** 2;
    }
    // (away from the water there is less of everything: they have to go and drink)
    const fresh = wet > salt, drink = fresh ? 1 : 0.8; for (const k of GRAZERS) most[k] *= drink;
    return { i, j, most, wet: wet / LOOKS ** 2, sea: wet > 0 && salt * 2 >= wet, at: this.day - SETTLE, green: 0.6, fish: 0.9, herd: { deer: most.deer * 0.7, boar: most.boar * 0.7, goat: most.goat * 0.7, hare: most.hare * 0.7 }, pack: { wolf: 0.8, bear: 0.8, lion: 0.8 } };
  }

  /** what a hunter finds to eat in a square, 0 (nothing) to 1 (all the land could have) */
  private larder(s: Square, k: Hunter, season: number): number {
    const T = TAKES[k]; let sum = 0, all = 0;
    for (const g of GRAZERS) { const w = T[g] ?? 0; if (w && s.most[g] > 0.1) { all += w; sum += w * Math.min(1, s.herd[g] / s.most[g]); } }
    let v = all ? sum / all : 0;
    if (k === "bear") { const fish = s.wet > 0 && !s.sea ? s.fish : 0; v = Math.max(v * 0.6, 0.35 * v + 0.35 * fish + 0.45 * BERRIES[Math.round(season) % 4]! * s.green); }
    return v;
  }
  /** how hungry a kind of hunter is here (0 well fed .. 1 starving): too little to eat, or too many mouths */
  lean(x: number, z: number, k: Hunter): number { return this.hungry(this.by(x, z), k); }
  private hungry(s: Square, k: Hunter) { return unit(1.15 - this.larder(s, k, seasonAt(Math.floor(this.day), (this.day % 1) * 24)) / Math.max(0.5, s.pack[k] * 0.75)); }

  /** time goes by in a square, up to `to` (days) */
  private pass(s: Square, to: number) {
    if (to - s.at > SETTLE) s.at = to - SETTLE;
    for (; s.at < to - 1e-9;) {
      const dt = Math.min(STEP, to - s.at), T = Math.max(0, s.at), season = Math.round(seasonAt(Math.floor(T), (T % 1) * 24)) % 4; s.at += dt;
      let eats = 0, room = 0; for (const g of GRAZERS) { eats += s.herd[g] * BITES[g]; room += s.most[g] * BITES[g]; }
      const crowd = room > 0.05 ? eats / room : 0, H = s.pack, green = s.green, food = Math.min(1, green / 0.7);
      s.green = unit(green + dt * (0.9 * GROWS[season]! * green * (1 - green) + 0.03 * GROWS[season]! - 0.5 * crowd * green));
      // (what each hunter finds, before anything is taken)
      const found = HUNTERS.map((k) => this.larder(s, k, season));
      for (const g of GRAZERS) {
        const K = s.most[g]; if (K < 0.05) { s.herd[g] = 0; continue; }
        const n = s.herd[g]; let gone = 0; for (const k of HUNTERS) gone += (TAKES[k][g] ?? 0) * H[k];
        // (young come with the green; some wander in from the land round about)
        s.herd[g] = Math.max(0, n + dt * (BREED[g] * n * (0.25 + 0.75 * food - n / K) - gone * n + 0.05 * K * (1 - Math.min(1, n / K))));
      }
      HUNTERS.forEach((k, i) => { H[k] = Math.max(0, H[k] + dt * (0.45 * H[k] * (found[i]! - 0.1 - 0.6 * H[k]) + 0.02 * (room > 0.05 ? 1 : 0))); });
      s.fish = unit(s.fish + dt * (0.7 * s.fish * (1 - s.fish) * (0.5 + 0.5 * s.green) + 0.02 - (s.sea ? 0 : 0.06 * H.bear * s.fish)));
    }
  }

  // ── what happens to it ──
  /** one was killed at a place; `share`: how much of it counts (a hunter's kill is for the most part in the numbers already, `TAKES`) */
  lost(k: Lot, x: number, z: number, share = 1) {
    if (k === "greatwolf") return;
    if (HUNTERS.includes(k as Hunter)) { const s = this.by(x, z); s.pack[k as Hunter] = Math.max(0, s.pack[k as Hunter] - 0.35 * share); return; }
    // (a herd ranges over several squares: what this one hasn't got is missing from the next)
    let one = share; const off = (s: Square) => Math.hypot((s.i + 0.5) * SQUARE - x, (s.j + 0.5) * SQUARE - z);
    for (const s of [this.by(x, z), ...this.round(x, z, SQUARE * 1.5).sort((a, b) => off(a) - off(b))]) { const n = Math.min(one, s.herd[k as Grazer]); s.herd[k as Grazer] -= n; if ((one -= n) <= 0) return; }
  }
  /** a plant was eaten; a body was left to lie, and the ground is the better for it */
  grazed(x: number, z: number) { const s = this.by(x, z); s.green = unit(s.green - 0.002); }
  fed(x: number, z: number) { const s = this.by(x, z); s.green = unit(s.green + 0.03); }
  /** fish were taken out of the water at a place */
  fished(x: number, z: number, n: number) { const s = this.by(x, z); s.fish = Math.max(0.03, s.fish - n * (s.sea ? 0.004 : 0.02)); }
  stock(x: number, z: number) { return this.by(x, z).fish; }
  /** how the living is round here, in a few words */
  tell(x: number, z: number): string {
    const l = this.round(x, z, SQUARE * 1.2), sum = (f: (s: Square) => number) => l.reduce((a, s) => a + f(s), 0), out: string[] = [];
    const say = (k: Grazer, one: string) => { const most = sum((s) => s.most[k]); if (most < 1.5) return; const v = sum((s) => s.herd[k]) / most; out.push(`${v > 0.6 ? "plenty of" : v > 0.32 ? "some" : "hardly any"} ${one}`); };
    say("deer", "deer"); say("boar", "boar"); say("goat", "goats"); say("hare", "hares");
    if (!out.length) return "";
    const lean = sum((s) => this.hungry(s, "wolf")) / l.length, green = sum((s) => s.green) / l.length;
    return `Round here: ${out.join(", ")}. ${green < 0.25 ? "The ground is grazed thin. " : ""}${lean > 0.6 ? "The wolves are going hungry" : lean > 0.35 ? "The wolves have to work for their food" : "The wolves are eating well"}`;
  }

  // ── playing together ── (the host's numbers are everyone's)
  rows(at: readonly { x: number; z: number }[]): number[][] { const l = new Set<Square>(); for (const p of at) for (const s of this.round(p.x, p.z, SQUARE * 1.3)) l.add(s); return [...l].map(this.row); }
  hear(rows: unknown) { if (Array.isArray(rows)) for (const r of rows.slice(0, 80)) if (this.sound(r) && Number.isInteger(r[0]) && Number.isInteger(r[1])) { const s = this.of(r[0]!, r[1]!); this.read(s, r); s.at = this.day; } }
}
