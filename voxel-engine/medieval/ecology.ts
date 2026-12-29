/**
 * What lives off what in the realm: one food web, in two halves.
 *
 * THE LIST (`EATS`): what each kind of animal eats, best liked first: grass, the plants of undergrowth.ts in their season,
 * fish, other animals. wildlife.ts goes by it when an animal looks for its next meal.
 *
 * THE NUMBERS (`Ecology`): the land in squares of 256 m, each with how green it is, how many live there of each grazer (`GRAZERS`) and
 * of each small hunter (`PROWLERS`: foxes, otters, seals), how the wolves, bears and lynxes do, and how full its water is of fish. What a
 * square can feed comes from its country (biomes.ts) and its water. Then everything leans on everything else:
 *
 *   rain and the season -> green -> deer, elk, reindeer, boar, goats, hares, geese, grouse, beavers -> wolves, lynxes, bears, foxes
 *   what they leave feeds the green; green banks -> fish -> otters, bears (and you)
 *
 * The sea is the same web, in its own squares (`SEA`), and there "green" is weed and plankton:
 *
 *   light and the season -> plankton -> small fish -> tuna and cod, dolphins, seals (and you) -> orcas; whales live on plankton and fish
 *
 * Shoot too many deer and the green comes up, the boar and hares do better, and the wolves go hungry: hungry ones look at
 * you, and in time there are fewer of them. Shoot the wolves and the deer graze the land thin. Net a bay empty and the tuna, the seals
 * and the dolphins leave it, and then the orcas. Left alone, a square finds its balance again within a season or two, helped by what
 * wanders in from round about.
 *
 * Only the squares near somebody go on; one you come back to catches up on the days between. They are saved with the game.
 */
import { seasonAt, seasonOf } from "../game/seasons";
import { setting } from "../game/setting";
import type { Biome } from "./biomes";
import { bears, seen } from "./forage";
import type { PlantName } from "./undergrowth";

export type Grazer = "deer" | "boar" | "goat" | "hare" | "elk" | "reindeer" | "beaver" | "grouse" | "goose";
/** hunters of small things and of fish, no danger to anybody */
export type Prowler = "fox" | "otter" | "seal";
export type Headed = Grazer | Prowler;
export type Hunter = "wolf" | "bear" | "lion";
/** ... and the great wolves, who are not counted: there is one pack, in Ironwood (ironwood.ts) */
export type Lot = Headed | Hunter | "greatwolf";
export const GRAZERS: readonly Grazer[] = ["deer", "boar", "goat", "hare", "elk", "reindeer", "beaver", "grouse", "goose"], PROWLERS: readonly Prowler[] = ["fox", "otter", "seal"], HUNTERS: readonly Hunter[] = ["wolf", "bear", "lion"];
export const HEADS: readonly Headed[] = [...GRAZERS, ...PROWLERS];
/** who lives out at sea, besides the shoals of small fish: tuna and cod, and the pods (game/sealife.ts) */
export type SeaKind = "big" | "dolphin" | "orca" | "whale";
export const SEA: readonly SeaKind[] = ["big", "dolphin", "orca", "whale"];

type Food = {
  /** grass fills it (a lawn of it, or a bite now and then) */
  grass?: number;
  /** the plants it likes, best first: their greenery, or with "ripe" only what they bear (forage.ts says when) */
  plants: readonly (readonly [PlantName, "ripe"?])[];
  /** the animals it hunts, best liked first */
  prey?: readonly Headed[];
  /** it takes fish out of the water; it eats what others left dead */
  fish?: boolean; carrion?: boolean;
};
export const EATS: Record<Lot, Food> = {
  deer: { grass: 1, plants: [["bluebells", "ripe"], ["bilberry"], ["heather"], ["cloudberry"], ["lingonberry"]] },
  boar: { grass: 0.3, plants: [["cep", "ripe"], ["chanterelle", "ripe"], ["garlic", "ripe"], ["bracken"], ["fern"]] },
  goat: { grass: 0.8, plants: [["saxifrage"], ["avens"], ["heather"], ["crowberry"]] },
  hare: { grass: 1, plants: [["cowparsley", "ripe"], ["thistle"], ["thrift"], ["marram"], ["heather"]] },
  elk: { grass: 0.2, plants: [["marigold"], ["bilberry"], ["horsetail"], ["heather"], ["lingonberry"]] },
  reindeer: { grass: 0.5, plants: [["cep", "ripe"], ["moss"], ["crowberry"], ["avens"], ["heather"]] },
  beaver: { grass: 0.2, plants: [["waterlily"], ["cattail"], ["iris"], ["softrush"], ["horsetail"]] },
  grouse: { grass: 0.1, plants: [["bilberry", "ripe"], ["crowberry", "ripe"], ["lingonberry", "ripe"], ["heather"], ["bilberry"]] },
  goose: { grass: 1, plants: [["marigold"], ["softrush"], ["cottongrass"], ["thrift"]] },
  fox: { plants: [["bilberry", "ripe"], ["crowberry", "ripe"], ["lingonberry", "ripe"]], prey: ["hare", "grouse", "goose"], carrion: true },
  otter: { plants: [], fish: true },
  seal: { plants: [], fish: true },
  wolf: { plants: [], prey: ["deer", "reindeer", "elk", "boar", "goat", "beaver", "hare"], carrion: true },
  bear: { plants: [["bilberry", "ripe"], ["cloudberry", "ripe"], ["lingonberry", "ripe"], ["crowberry", "ripe"], ["garlic", "ripe"]], prey: ["deer", "reindeer", "elk", "boar"], fish: true, carrion: true },
  lion: { plants: [], prey: ["hare", "grouse", "reindeer", "goat", "deer"], carrion: true },
  greatwolf: { plants: [], prey: ["deer", "elk", "boar", "goat"], carrion: true },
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
const FEEDS: Partial<Record<Biome, Partial<Record<Headed, number>>>> = {
  meadow: { deer: 4, hare: 5, fox: 1, goose: 0.6 }, greenwood: { deer: 3.5, boar: 3.5, fox: 0.8, grouse: 0.6 }, pinewood: { deer: 1.6, boar: 1.2, elk: 1.4, grouse: 4, goat: 0.6 }, oldwood: { deer: 2, boar: 4, grouse: 4, fox: 0.6 },
  ironwood: { deer: 4, boar: 5, elk: 0.8 }, heath: { deer: 0.8, goat: 3, hare: 4, reindeer: 2, grouse: 3, fox: 0.9 }, fell: { goat: 4, reindeer: 4, grouse: 3, fox: 0.6 }, snow: { reindeer: 2.5, grouse: 3, fox: 1, goat: 0.6 },
  bog: { elk: 3.2, goose: 4, hare: 1, deer: 0.5, grouse: 1 }, bank: { deer: 1.5, elk: 0.6 }, shore: { hare: 2, goose: 1 },
};
/** ... and what its water feeds, where it has a shore: fresh water, and the sea */
const WATERS: { fresh: Partial<Record<Headed, number>>; salt: Partial<Record<Headed, number>> } = { fresh: { beaver: 4, otter: 2, goose: 5 }, salt: { seal: 7, goose: 1 } };
/** the ones that swim, live by the water and are put out at its edge (geese also come to the bogs and meadows) */
export const WATERSIDE: Partial<Record<Lot, "fresh" | "salt">> = { beaver: "fresh", otter: "fresh", seal: "salt" };
/** how quickly each breeds (a day), how much one eats (a deer: 1), and what share of them a full lot of hunters takes in a day */
const BREED: Record<Headed, number> = { deer: 0.6, boar: 0.8, goat: 0.5, hare: 1.4, elk: 0.45, reindeer: 0.5, beaver: 0.5, grouse: 1.2, goose: 0.9, fox: 0.6, otter: 0.5, seal: 0.45 };
const BITES: Record<Grazer, number> = { deer: 1, boar: 0.6, goat: 0.6, hare: 0.15, elk: 2, reindeer: 0.8, beaver: 0.2, grouse: 0.05, goose: 0.1 };
const TAKES: Record<Hunter, Partial<Record<Headed, number>>> = {
  wolf: { deer: 0.16, reindeer: 0.14, elk: 0.1, boar: 0.1, goat: 0.06, beaver: 0.05, hare: 0.05 }, bear: { deer: 0.03, reindeer: 0.03, elk: 0.05, boar: 0.03 }, lion: { hare: 0.28, grouse: 0.2, reindeer: 0.06, goat: 0.08, deer: 0.03 },
};
/** ... and a full lot of foxes; and what share of the fish in a square goes to each that lives on them, a day */
const FOXED: Partial<Record<Grazer, number>> = { hare: 0.22, grouse: 0.2, goose: 0.12 }, FISHED = { bear: 0.06, otter: 0.07, seal: 0.08, big: 0.14, dolphin: 0.07, whale: 0.05 };
/** what the green does in each season: how it grows; and what a bear finds on it */
const GROWS = [1.4, 1.1, 0.6, 0.12], BERRIES = [0.35, 0.8, 1, 0], BLOOM = [1.5, 1.2, 0.8, 0.45];
/** days it takes a square nobody has seen to settle, and the most it catches up on; one step (days) */
const SETTLE = 12, STEP = 0.1;

export type Square = {
  i: number; j: number;
  /** what it can feed; is there water in it or by it (0..1 of the places looked at), and is it the sea's */
  most: Record<Headed, number>; wet: number; sea: boolean;
  /** when it was last brought up to date (days) */
  at: number;
  /** how green it is (0..1), and how full of fish its water is (0..1) */
  green: number; fish: number;
  /** how many of each grazer and prowler; how each hunter does, and each that lives out at sea, against what is usual (1) */
  herd: Record<Headed, number>; pack: Record<Hunter, number>; swim: Record<SeaKind, number>;
};
export type Country = { heightAt(x: number, z: number): number; biome(x: number, z: number): Biome; /** the water here is the sea's */ salt(x: number, z: number): boolean };

/** how well one does in a kind of country (0: not at all) */
export const suits = (k: Headed, b: Biome) => FEEDS[b]?.[k] ?? 0;
const unit = (v: number) => Math.max(0, Math.min(1, v));
const round = (v: number) => Math.round(v * 1000) / 1000;
const each = <K extends string>(l: readonly K[], f: (k: K) => number) => Object.fromEntries(l.map((k) => [k, f(k)])) as Record<K, number>;
const ROW = 5 + HEADS.length + HUNTERS.length + SEA.length;

export class Ecology {
  private squares = new Map<string, Square>(); private readonly key = `${setting.save}ecology-2`; private day = 0;
  private kept = new Map<string, number[]>();
  constructor(private country: Country) {
    try { for (const r of JSON.parse(localStorage.getItem(this.key) ?? "[]")) if (this.sound(r)) this.kept.set(`${r[0]}:${r[1]}`, r); } catch { /* the land as it is without you */ }
  }
  private sound(r: unknown): r is number[] { return Array.isArray(r) && r.length === ROW && r.every((v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e6); }
  save() {
    for (const s of this.squares.values()) this.kept.set(`${s.i}:${s.j}`, this.row(s));
    // (the ones seen last; the rest will have healed by the time you are back)
    const l = [...this.kept.values()].sort((a, b) => b[2]! - a[2]!).slice(0, 150);
    try { localStorage.setItem(this.key, JSON.stringify(l)); } catch { /* private mode */ }
  }
  private row = (s: Square): number[] => [s.i, s.j, s.at, s.green, s.fish, ...HEADS.map((k) => s.herd[k]), ...HUNTERS.map((k) => s.pack[k]), ...SEA.map((k) => s.swim[k])].map(round);
  private read(s: Square, r: readonly number[]) {
    s.at = Math.min(r[2]!, this.day); s.green = unit(r[3]!); s.fish = unit(r[4]!);
    let n = 5; const next = (top: number) => Math.max(0, Math.min(top, r[n++]!));
    for (const k of HEADS) s.herd[k] = next(s.most[k] * 2); for (const k of HUNTERS) s.pack[k] = next(3); for (const k of SEA) s.swim[k] = next(3);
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
    const most = each(HEADS, () => 0); let wet = 0, salt = 0;
    for (let a = 0; a < LOOKS; a++) for (let b = 0; b < LOOKS; b++) {
      const x = (i + (a + 0.5) / LOOKS) * SQUARE, z = (j + (b + 0.5) / LOOKS) * SQUARE;
      if (this.country.heightAt(x, z) < 0) { wet++; if (this.country.salt(x, z)) salt++; continue; }
      const f = FEEDS[this.country.biome(x, z)]; if (f) for (const k of HEADS) most[k] += (f[k] ?? 0) / LOOKS ** 2;
    }
    // (away from the water there is less of everything: they have to go and drink)
    const all = LOOKS ** 2, fresh = wet - salt, drink = fresh > 0 ? 1 : 0.8; for (const k of HEADS) most[k] *= drink;
    // (a shore: water and dry land both; a few looks of either are enough for one)
    for (const [n, f] of [[fresh, WATERS.fresh], [salt, WATERS.salt]] as const) { const edge = Math.min(1, (n / all) * 5) * Math.min(1, ((all - wet) / all) * 5); if (edge) for (const k of HEADS) most[k] += (f[k] ?? 0) * edge; }
    const sea = wet > 0 && salt * 2 >= wet;
    return { i, j, most, wet: wet / all, sea, at: this.day - SETTLE, green: 0.6, fish: 0.8, herd: each(HEADS, (k) => most[k] * 0.7), pack: each(HUNTERS, () => 0.8), swim: each(SEA, () => (sea ? 0.8 : 0)) };
  }

  /** what a hunter finds to eat in a square, 0 (nothing) to 1 (all the land could have) */
  private larder(s: Square, k: Hunter, season: number): number {
    const T = TAKES[k]; let sum = 0, all = 0;
    for (const g of HEADS) { const w = T[g] ?? 0; if (w && s.most[g] > 0.1) { all += w; sum += w * Math.min(1, s.herd[g] / s.most[g]); } }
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
      const crowd = room > 0.05 ? eats / room : 0, H = s.pack, green = s.green, food = Math.min(1, green / 0.7), F = s.fish, share = (k: Headed) => (s.most[k] > 0.05 ? s.herd[k] / s.most[k] : 0);
      // (what each hunter finds, before anything is taken; and what the foxes find, and those who fish)
      const found = HUNTERS.map((k) => this.larder(s, k, season)); let small = 0, kinds = 0; for (const g of GRAZERS) if (FOXED[g] && s.most[g] > 0.1) { small += share(g); kinds++; }
      const larder: Record<Prowler, number> = { fox: kinds ? unit((small / kinds) * 1.4) : 0.3, otter: unit(F * 1.4), seal: unit(F * 1.4) }, foxes = share("fox");
      if (s.sea) s.green = unit(green + dt * (1.1 * BLOOM[season]! * green * (1 - green) + 0.03 - 0.55 * F * green));
      else s.green = unit(green + dt * (0.9 * GROWS[season]! * green * (1 - green) + 0.03 * GROWS[season]! - 0.5 * crowd * green));
      const taken = FISHED.seal * share("seal") + FISHED.otter * share("otter");
      if (s.sea) {
        const W = s.swim, live = (k: SeaKind, rate: number, eat: number) => { W[k] = Math.max(0, W[k] + dt * (rate * W[k] * (1.5 * eat - 0.25 - 0.75 * W[k]) + 0.02)); }, seals = s.most.seal > 0.5 ? share("seal") : W.big;
        s.fish = unit(F + dt * (1.0 * F * (1 - F) * (0.3 + 0.9 * green) + 0.02 - F * (taken + FISHED.big * W.big + FISHED.dolphin * W.dolphin + FISHED.whale * W.whale)));
        live("big", 0.5, F); W.big = Math.max(0, W.big - dt * 0.08 * W.orca * W.big);
        live("dolphin", 0.35, F * 0.8 + 0.2 * Math.min(1, W.big)); live("orca", 0.3, unit(0.45 * W.big + 0.45 * seals)); live("whale", 0.3, unit(0.6 * green + 0.55 * F));
      } else s.fish = unit(F + dt * (0.7 * F * (1 - F) * (0.5 + 0.5 * s.green) + 0.02 - F * (taken + FISHED.bear * H.bear)));
      for (const g of HEADS) {
        const K = s.most[g]; if (K < 0.05) { s.herd[g] = 0; continue; }
        const n = s.herd[g]; let gone = (FOXED[g as Grazer] ?? 0) * foxes; for (const k of HUNTERS) gone += (TAKES[k][g] ?? 0) * H[k]; if (g === "seal" && s.sea) gone += 0.08 * s.swim.orca;
        // (young come with what there is to eat; some wander in from the land round about)
        const eat = (larder as Partial<Record<Headed, number>>)[g] ?? food;
        s.herd[g] = Math.max(0, n + dt * (BREED[g] * n * (0.25 + 0.75 * eat - (eat < 0.35 ? 0.35 - eat : 0) - n / K) - gone * n + 0.05 * K * (1 - Math.min(1, n / K))));
      }
      HUNTERS.forEach((k, i) => { H[k] = Math.max(0, H[k] + dt * (0.45 * H[k] * (found[i]! - 0.1 - 0.6 * H[k]) + 0.02 * (room > 0.05 ? 1 : 0))); });
    }
  }

  // ── what happens to it ──
  /** one was killed at a place; `share`: how much of it counts (a hunter's kill is for the most part in the numbers already, `TAKES`) */
  lost(k: Lot, x: number, z: number, share = 1) {
    if (k === "greatwolf") return;
    if (HUNTERS.includes(k as Hunter)) { const s = this.by(x, z); s.pack[k as Hunter] = Math.max(0, s.pack[k as Hunter] - 0.35 * share); return; }
    // (a herd ranges over several squares: what this one hasn't got is missing from the next)
    let one = share; const off = (s: Square) => Math.hypot((s.i + 0.5) * SQUARE - x, (s.j + 0.5) * SQUARE - z);
    for (const s of [this.by(x, z), ...this.round(x, z, SQUARE * 1.5).sort((a, b) => off(a) - off(b))]) { const n = Math.min(one, s.herd[k as Headed]); s.herd[k as Headed] -= n; if ((one -= n) <= 0) return; }
  }
  /** a plant was eaten; a body was left to lie, and the ground is the better for it */
  grazed(x: number, z: number) { const s = this.by(x, z); s.green = unit(s.green - 0.002); }
  fed(x: number, z: number) { const s = this.by(x, z); s.green = unit(s.green + 0.03); }
  /** fish were taken out of the water at a place; `big`: tuna, or another of the big ones that live on the small */
  fished(x: number, z: number, n: number, big = false) {
    const s = this.by(x, z); if (big && s.sea) { s.swim.big = Math.max(0.05, s.swim.big - n * 0.05); return; }
    s.fish = Math.max(0.03, s.fish - n * (s.sea ? 0.004 : 0.02));
  }
  stock(x: number, z: number) { return this.by(x, z).fish; }
  /** who lives in the sea at a place: how many against the usual (1), of the shoals (0..1) and of each kind */
  waters(x: number, z: number): Record<SeaKind | "fish" | "green", number> { const s = this.by(x, z); return { fish: s.fish, green: s.green, ...s.swim }; }
  /** how the living is round here, in a few words */
  tell(x: number, z: number): string {
    const l = this.round(x, z, SQUARE * 1.2), sum = (f: (s: Square) => number) => l.reduce((a, s) => a + f(s), 0), out: [number, string][] = [], here = this.by(x, z);
    const word = (v: number) => (v > 0.6 ? "plenty of" : v > 0.32 ? "some" : "hardly any");
    for (const [k, name] of [["deer", "deer"], ["boar", "boar"], ["goat", "goats"], ["hare", "hares"], ["elk", "elk"], ["reindeer", "reindeer"], ["beaver", "beavers"], ["grouse", "grouse"], ["goose", "geese"], ["fox", "foxes"], ["otter", "otters"], ["seal", "seals"]] as const) {
      const most = sum((s) => s.most[k]); if (most >= (k === "fox" || k === "otter" || k === "elk" ? 1 : 2)) out.push([most * (k in BITES ? 1 : 2), `${word(sum((s) => s.herd[k]) / most)} ${name}`]);
    }
    const land = out.length ? `Round here: ${out.sort((a, b) => b[0] - a[0]).slice(0, 5).map((o) => o[1]).join(", ")}` : "", said: string[] = land ? [land] : [];
    if (here.sea && here.wet > 0.2) said.push(`In the sea: ${word(here.fish)} fish, ${word(here.swim.big)} tuna${here.swim.orca < 0.4 ? ", and the orcas have gone elsewhere" : here.swim.dolphin > 0.6 ? ", and dolphins after them" : ""}`);
    if (sum((s) => s.most.deer + s.most.reindeer + s.most.elk + s.most.boar) >= 1.5) {
      const lean = sum((s) => this.hungry(s, "wolf")) / l.length, green = sum((s) => s.green) / l.length;
      if (green < 0.25) said.push("The ground is grazed thin");
      said.push(lean > 0.6 ? "The wolves are going hungry" : lean > 0.35 ? "The wolves have to work for their food" : "The wolves are eating well");
    }
    return said.join(". ");
  }

  // ── playing together ── (the host's numbers are everyone's)
  rows(at: readonly { x: number; z: number }[]): number[][] { const l = new Set<Square>(); for (const p of at) for (const s of this.round(p.x, p.z, SQUARE * 1.3)) l.add(s); return [...l].map(this.row); }
  hear(rows: unknown) { if (Array.isArray(rows)) for (const r of rows.slice(0, 80)) if (this.sound(r) && Number.isInteger(r[0]) && Number.isInteger(r[1])) { const s = this.of(r[0]!, r[1]!); this.read(s, r); s.at = this.day; } }
}
