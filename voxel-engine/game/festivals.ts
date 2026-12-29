/**
 * The islands' year of festivals: one in each season, on the season's last day, on one island. The fair is up all
 * that day (bunting, lanterns, a table of food, a stall selling things you can only get there); in the evening a
 * musician plays and the islanders dance round the square, and you can join in (the first dance each year gives the
 * festival's keepsake, game/decor.ts). Two of them hold a fishing contest by day:
 *
 *   spring  Blossom Dance   Carthage town, round the fountain
 *   summer  Fishing Derby   Gull Skerry: the biggest fish from 7:00 to 15:00, then a dance on the quay
 *   autumn  Vintage Feast   Vinara, on the green by the villa
 *   winter  Lantern Night   Carthage town: the Winter Cup (the most fish) from 9:00 to 15:00, then lanterns and a dance
 *
 * A contest: talk to the judge at the fair and pay the entry; every fish you land on that island till the end
 * counts. Three islanders fish it too (their catches come in through the day, and the judge calls them out). At the
 * end the judge hands out the prizes: coins and a cup, and the winner's best fish mounted for the wall.
 *
 * The islanders talk about the next festival in the days before it (talk.ts).
 */
import { DAYS, seasonAt, seasonOf, dayOfSeason, type SeasonId } from "./seasons";
import { SPECIES } from "./catches";

export type ContestSpec = {
  id: string; name: string; /** the biggest fish, the most fish, or the most points (`sport`) */ kind: "biggest" | "most" | "points"; from: number; to: number; fee: number; rivals: string[];
  /** not fishing: game brought down, or arrows at the butts (`shots` of them, from at least `stand` metres off) */
  sport?: "hunt" | "archery"; shots?: number; stand?: number;
  /** what counts is what is done within `r` of here (none: anywhere on the festival's island); fished for in the sea */
  at?: { x: number; z: number; r: number }; sea?: boolean;
  /** in the judge's words: what you are doing, the rule, how to go about it, the prizes */
  words?: { doing: string; rule: string; how: string; prizes: string; icon: string };
};
export type Fest = {
  id: string; name: string; icon: string; season: SeasonId; isle: string; where: string;
  /** the dancing: from, to (hours) */
  dance: [number, number];
  keepsake: string; contest?: ContestSpec;
  /** the bunting's colours, the music, what's on the table */
  colours: string[]; tell: string;
  /** the island whose market wants things for it, if there is none where it is held */
  /** its name stands without a "the" */
  bare?: boolean;
  market?: string;
  /** who keeps the stall, judges and plays; what stands in the middle of the ring (island/chain/fair.ts) */
  folk?: { stall: string; judge: string; plays: string }; middle?: "maypole" | "kettle" | "sheaf" | "bonfire";
};
/** the island whose market gets ready for a festival */
export const marketOf = (f: Fest) => f.market ?? f.isle;
export const FESTS: Fest[] = [
  { id: "blossom", name: "Blossom Dance", icon: "🌸", season: "spring", isle: "porto", where: "the square in Carthage town", dance: [17, 23.5], keepsake: "garland",
    colours: ["#f4c6d4", "#fbeef2", "#e0b43c", "#8fc07a"], tell: "Blossom on every tree and a dance round the fountain" },
  { id: "derby", name: "Fishing Derby", icon: "🎣", season: "summer", isle: "skerry", where: "the quay at Gull Skerry", dance: [18, 23.5], keepsake: "rosette",
    contest: { id: "derby", name: "Fishing Derby", kind: "biggest", from: 7, to: 15, fee: 5, rivals: ["Old Bram", "Nikos", "Rosa"] },
    colours: ["#2f5f9a", "#f3efe6", "#c0452f", "#e0b43c"], tell: "The biggest fish wins a cup, then a dance on the quay" },
  { id: "vintage", name: "Vintage Feast", icon: "🍇", season: "autumn", isle: "vinara", where: "the green by the villa on Vinara", dance: [17, 23.5], keepsake: "wine-cup",
    colours: ["#7a3b5c", "#e0b43c", "#6f8f3a", "#f3efe6"], tell: "New wine, a long table, and dancing till late" },
  { id: "lantern", name: "Lantern Night", icon: "🏮", season: "winter", isle: "porto", where: "the square in Carthage town", dance: [17, 23.5], keepsake: "lantern",
    contest: { id: "winter", name: "Winter Cup", kind: "most", from: 9, to: 15, fee: 5, rivals: ["Matteo", "Elena", "Yannis"] },
    colours: ["#ff8a3c", "#ffd24a", "#c0452f", "#f3efe6"], tell: "The Winter Cup for the most fish, then lanterns over the square" },
];
export const ISLE_TITLE: Record<string, string> = { home: "the home isle", skerry: "Gull Skerry", porto: "Carthage town", highfield: "Highfield", vinara: "Vinara" };
/** a festival by name in a sentence: "the Lake Fair", but "May Day" */
export const calledFest = (f: Fest) => (f.bare ? f.name : `the ${f.name}`);

/** the festival on this day (on its island), if there is one */
export function festOn(day: number): Fest | null {
  const d = Math.floor(day);
  if (dayOfSeason(d) !== DAYS) return null;
  const s = seasonOf(seasonAt(d, 12)).id;
  return FESTS.find((f) => f.season === s) ?? null;
}
/** the next festival from now: which, on which day, and in how many days (0: today, not over yet) */
export function nextFest(day: number, hour: number): { f: Fest; day: number; in: number } | null {
  for (let d = Math.floor(day), k = 0; k < DAYS * 4 + 1; d++, k++) {
    const f = festOn(d);
    if (f && !(k === 0 && hour >= f.dance[1])) return { f, day: d, in: k };
  }
  return null;
}
/** what is on here and now: the fair is up from 6:00 on the day, the contest and the dance in their hours */
export function festHere(isle: string, day: number, hour: number) {
  const f = festOn(day);
  if (!f || f.isle !== isle || hour < 6) return null;
  const c = f.contest;
  return { f, dancing: hour >= f.dance[0] && hour < f.dance[1], contest: !!c && hour >= c.from && hour < c.to, contestOver: !!c && hour >= c.to };
}
/** the year (for the keepsakes and contests: once a year each) */
export const yearOf = (day: number) => Math.floor(day / (DAYS * 4));
export const hourText = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60) % 24}:${String(m % 60).padStart(2, "0")}`; };
/** a line for when it is: "today", "tomorrow", "in 3 days" */
export const whenText = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

// ───────────────────────── the contest ─────────────────────────
/** a rival's catches through the contest: when (0..1 of its hours) and how big (cm) */
type RivalCatch = { at: number; cm: number; name: string };
export type Rival = { name: string; catches: RivalCatch[] };
export type Entry = { fest: string; contest: ContestSpec["id"]; day: number; best: number; bestName: string; n: number; rivals: Rival[]; told: number[]; /** arrows shot in it; and it is over for you already (they are all shot) */ shots?: number; over?: boolean };

const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
/** what a kind of game counts for in a hunting contest */
export const GAME_POINTS: Record<string, number> = { hare: 1, beaver: 1, otter: 1, grouse: 2, goose: 2, fox: 2, goat: 2, hind: 3, seal: 3, reindeer: 4, boar: 4, stag: 5, wolf: 5, elk: 6, lion: 6, bear: 10 };
/** what an arrow counts for, by how far from the middle of the target it went in (m): the gold, the red, the white, the blue, the straw */
export const RINGS = [{ off: 0.14, points: 10, name: "gold" }, { off: 0.28, points: 7, name: "red" }, { off: 0.42, points: 5, name: "white" }, { off: 0.56, points: 3, name: "blue" }, { off: 9, points: 1, name: "straw" }];
export const ringOf = (off: number) => RINGS.find((r) => off < r.off)!;
const hunted = (r: () => number, k: number): RivalCatch[] => Array.from({ length: 1 + k + Math.floor(r() * 2) }, () => { const name = ["goat", "hind", "boar", "stag"][Math.floor(r() * 4)]!; return { at: 0.15 + 0.8 * r(), cm: GAME_POINTS[name]!, name }; }).sort((a, b) => a.at - b.at);
const shotBy = (r: () => number, k: number, n: number): RivalCatch[] => Array.from({ length: n }, () => { const x = RINGS[Math.min(RINGS.length - 1, Math.floor(r() * (5.2 - k * 0.5)))]!; return { at: 0, cm: x.points, name: x.name }; });

/** sign up: the rivals' day is worked out now (the same each time for that day) */
export function enter(f: Fest, day: number): Entry {
  const c = f.contest!, r = rnd(day * 7919 + 17), shallow = SPECIES.filter((s) => (s.water === "sea") === !!c.sea && s.rod <= 1 && s.item === "Fish");
  if (c.sport) { const rivals = c.rivals.map((name, k) => ({ name, catches: c.sport === "hunt" ? hunted(r, k) : shotBy(r, k, c.shots ?? 6) })); return { fest: f.id, contest: c.id, day, best: 0, bestName: "", n: 0, rivals, told: rivals.map((x) => (c.sport === "archery" ? x.catches.length : 0)) }; }
  const rivals = c.rivals.map((name, k): Rival => {
    const n = c.kind === "most" ? 4 + k * 2 + Math.floor(r() * 4) : 3 + Math.floor(r() * 3), catches: RivalCatch[] = [];
    for (let i = 0; i < n; i++) {
      const s = shallow[Math.floor(r() * shallow.length)]!, cm = Math.round(s.min + (s.max - s.min) * Math.pow(r(), 1.4 - k * 0.3));
      catches.push({ at: 0.05 + 0.9 * r(), cm, name: s.name });
    }
    return { name, catches: catches.sort((a, b) => a.at - b.at) };
  });
  return { fest: f.id, contest: c.id, day, best: 0, bestName: "", n: 0, rivals, told: rivals.map(() => 0) };
}
/** how far through its hours the contest is (0..1, past the day: 1) */
export function progress(e: Entry, day: number, hour: number) {
  const c = FESTS.find((f) => f.id === e.fest)!.contest!;
  if (e.over || Math.floor(day) > e.day) return 1;
  return Math.max(0, Math.min(1, (hour - c.from) / (c.to - c.from)));
}
/** a rival's score so far */
export function rivalScore(r: Rival, kind: ContestSpec["kind"], p: number) {
  const got = r.catches.filter((c) => c.at <= p);
  return kind === "most" ? got.length : kind === "points" ? got.reduce((a, c) => a + c.cm, 0) : got.reduce((a, c) => Math.max(a, c.cm), 0);
}
/** everyone's scores, best first (you are "You") */
export function standings(e: Entry, p: number) {
  const c = FESTS.find((f) => f.id === e.fest)!.contest!;
  const you = c.kind === "biggest" ? e.best : e.n;
  const list = [{ name: "You", score: you, you: true }, ...e.rivals.map((r) => ({ name: r.name, score: rivalScore(r, c.kind, p), you: false }))];
  // (a tie goes to whoever got there first: the islanders, by the judge's book)
  return list.sort((a, b) => b.score - a.score || (a.you ? 1 : b.you ? -1 : 0));
}
export const scoreText = (kind: ContestSpec["kind"], n: number) => (kind === "most" ? `${n} fish` : kind === "points" ? `${n} point${n === 1 ? "" : "s"}` : n ? `${n} cm` : "nothing yet");
export const place = (n: number) => ["1st", "2nd", "3rd", "4th"][n] ?? `${n + 1}th`;
/** the prize for a place: coins and the cup */
export function prizeFor(c: ContestSpec, rank: number): { coins: number; cup: string } | null {
  if (rank > 2) return null;
  return { coins: [60, 30, 15][rank]!, cup: `${c.id}-${["gold", "silver", "bronze"][rank]}` };
}
