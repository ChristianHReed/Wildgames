/**
 * The road maps (The Realm, `setting.roads`): every way there is to move up, each drawn as one road from where everybody
 * starts to the top. A road's stops are its ranks in order; each says what it takes, what it gives you and what it opens,
 * and one of them is where you are now.
 *
 *  - the ranks and the things you buy are progress.ts and ranks.ts (`rankRoad`, `buyRoad`), the weapon skills arms.ts
 *    (`skillRoad`), your good name in each town jobs.ts (`nameRoad`); a part of the world with a way up of its own gives
 *    its road itself (layout.ts `Extra.road`: the quests, the elves)
 *  - `Pinned` keeps which of them the badge on the screen shows. Until you choose, it is the work you do most just now
 *
 * This file knows only the plan. The game (game.ts `roads`) says what you own and where you stand; the HUD draws it (hud.ts `roads`).
 */
import { setting } from "./setting";
import { isWeapon, GEAR, LEARN, MASTER, PRACTICE_TO, SKILLS, tell, type Arms, type SkillId } from "./arms";
import { REP, repOf } from "./jobs";
import { mostContracts } from "./network";
import { OVER, SIZES, sizeFor } from "./orders";
import type { ChapterId, PathStep } from "./progress";
import { STEPS_ALL } from "./progress";
import { AT, PERK, RANKS, TOP, WORTH, type Path } from "./ranks";
import { crateStock } from "./trade";

/** something a stop opens: to buy, to make, or to do */
export type RoadItem = { icon: string; name: string; state: "own" | "next" | "open" | "locked";
  /** its price, or what it waits for; what it does for you; where it is to be had */
  note: string; does: string[]; where?: string; btn?: string; ok?: boolean; go?: () => void };
export type Stop = { name: string; need: string; state: "done" | "here" | "next" | "later"; gives: string[]; items: RoadItem[] };
export type Road = { id: string; group: string; icon: string; title: string;
  /** what you are on it now, and which stop of how many that is */
  rank: string; at: number; of: number;
  /** how far to the next stop (0..1), and in words ("320 points to Boatman") */
  share: number; left: string;
  /** what moves you along it, a line each */
  how: string[]; stops: Stop[];
  /** what else belongs to it, in no order */
  more?: { title: string; items: RoadItem[] };
  /** things for sale to you now */
  open?: number };

/** the stops of a road, given the one you are at and what each is and takes */
export const stopsOf = (at: number, list: readonly { name: string; need: string; gives: string[]; items?: RoadItem[] }[]): Stop[] =>
  list.map((s, i) => ({ items: [], ...s, state: i < at ? "done" : i === at ? "here" : i === at + 1 ? "next" : "later" }));

/** the rank a step opens at: its own, or that of what must come first */
export function rankOf(s: PathStep): number { const n = s.needs ? STEPS_ALL.find((o) => o.id === s.needs) : undefined; return Math.max(s.rank ?? 0, n ? rankOf(n) : 0); }

const each = (n: number) => (n === 1 ? "1 point for every 🪙" : n > 1 ? `${n === 1.5 ? "3 points for every 2 🪙" : `${n} points for every 🪙`}` : `1 point for every ${Math.round((1 / n) * 10) / 10} 🪙`);
const EARN: Record<Path, string[]> = {
  fisher: [`Every fish, crab and creel you bring in: ${each(WORTH.caught)} it's worth`],
  farmer: [`Everything you pick, reap, milk and gather: ${each(WORTH.grown)} it's worth`],
  trader: [`Work and cartloads off a notice board: ${each(WORTH.job)} it pays`, `A standing contract, or a great order: ${each(WORTH.contract)} a contract pays`, `Goods sold by the crate: ${each(WORTH.cargo)}. Out of your pack: ${each(WORTH.loose)}`],
};
/** a path you rank up on; `items`: its steps as the game sees them, in the order of the plan */
export function rankRoad(p: Path, points: number, level: number, steps: readonly PathStep[], items: readonly RoadItem[]): Road {
  const R = RANKS[p], to = level < TOP ? AT[level + 1]! - points : 0;
  return { id: p, group: "Your work", icon: R.icon, title: R.title, rank: R.names[level]!, at: level, of: TOP, share: level < TOP ? (points - AT[level]!) / (AT[level + 1]! - AT[level]!) : 1,
    left: level < TOP ? `${Math.max(1, Math.ceil(to))} points to ${R.names[level + 1]}` : "The top rank", how: EARN[p], open: items.filter((i) => i.state === "next" || i.state === "open").length,
    stops: stopsOf(level, R.names.map((name, l) => ({ name, need: l ? `${AT[l]} points` : "Where everyone starts",
      gives: [...(R.adds[l] ? [R.adds[l]!] : []), ...(p === "farmer" && l ? [`${Math.round(PERK.fine(l) * 100)}% more of your crops come up fine`] : [])],
      items: items.filter((_, i) => Math.min(TOP, rankOf(steps[i]!)) === l) }))) };
}
/** a road you only pay for: each thing on it is a stop of its own, in no fixed order */
export function buyRoad(id: ChapterId, title: string, icon: string, blurb: string, items: readonly RoadItem[]): Road {
  const own = items.filter((i) => i.state === "own").length, all = items.length, next = items.find((i) => i.state === "next") ?? items.find((i) => i.state === "open");
  return { id, group: id === "start" ? "Start here" : "Your home", icon, title, rank: own === all ? "All yours" : `${own} of ${all} yours`, at: own, of: all, share: own / all, left: next ? `Next: ${next.name}, ${next.note}` : own === all ? "Nothing left to buy" : "", how: [blurb],
    open: items.filter((i) => i.state === "next" || i.state === "open").length, stops: [], more: { title: "", items: [...items] } };
}
/** a weapon skill, or shooting from the saddle; `sold`: where arms are sold */
export function skillRoad(id: SkillId, A: Arms, sold: string): Road {
  const S = SKILLS[id], l = A.level(id), pts = A.points[id], mend = id === "mend", bows = id === "saddle" || mend;
  const gear = GEAR.filter((g) => isWeapon(g) && (mend ? A.has(g) && A.left(g) < 0.995 : bows ? g.saddle : g.cls === id));
  return { id: `skill-${id}`, group: "Fighting and riding", icon: S.icon, title: S.name, rank: l ? `Level ${l}` : "Untrained", at: l, of: MASTER, share: A.share(id),
    left: l >= MASTER ? "Mastered" : `${Math.max(1, Math.ceil(LEARN[l + 1]! - pts))} points to level ${l + 1}`, how: [S.how, ...(mend ? ["Godfrey at Lakeby's smithy and Ulric in the castle's armoury give the first lesson, or mend for coins"] : bows ? [] : [`Practice posts and targets teach you as far as level ${PRACTICE_TO}. After that it takes a real fight or a hunt`])],
    stops: stopsOf(l, S.adds.map((a, i) => ({ name: i ? `Level ${i}` : "Untrained", need: i ? `${LEARN[i]} points` : "Where everyone starts", gives: a ? [a] : [] }))),
    more: { title: mend ? "Worn weapons of yours" : bows ? "Made for the saddle" : `${S.name} you can have`, items: gear.map((g): RoadItem => { const own = A.has(g), w = isWeapon(g) ? g : null; return { icon: g.icon, name: g.name, state: own ? "own" : "open", note: mend && w ? A.state(w) : own ? "" : g.made ? "Made, not sold" : w?.won ? "Won, not sold" : `${g.price} 🪙`, does: [tell(g)], where: own ? undefined : g.made || w?.won ? g.blurb : sold }; }) } };
}
/** your good name in a town, by the jobs you have done for it */
export function nameRoad(isle: string, town: string, jobs: number): Road {
  const at = REP.indexOf(repOf(jobs)), next = REP[at + 1], n = next ? next.from - jobs : 0;
  return { id: `name-${isle}`, group: "Your good name", icon: "⭐", title: town, rank: REP[at]!.name, at, of: REP.length - 1, share: next ? (jobs - REP[at]!.from) / (next.from - REP[at]!.from) : 1,
    left: next ? `${n} more job${n === 1 ? "" : "s"} to “${next.name}”` : "They couldn't think more of you", how: [`Every job off ${town}'s notice board, and every quest for its people, counts as one`],
    stops: stopsOf(at, REP.map((r, i) => ({ name: r.name, need: i ? `${r.from} jobs` : "Where everyone starts", gives: i ? [`The market pays you ${Math.round(r.add * 1000) / 10}% more`,
      ...(i === 1 ? [`Signs standing contracts with you, once you're a ${RANKS.trader.names[[0, 1, 2, 3, 4, 5].find((l) => mostContracts(l) > 0)!]}`] : []),
      ...(crateStock(i) > crateStock(i - 1) ? [`Sells you ${crateStock(i)} crates of each thing a day`] : [])] : [] }))) };
}

/** the three ranks together, which the great orders go by */
export function greatRoad(total: number): Road {
  const at = sizeFor(total) + 1, next = SIZES[at], from = SIZES[at - 1]?.from ?? 0, names = ["None yet", ...SIZES.map((s) => (s.name ? `${s.name[0]!.toUpperCase()}${s.name.slice(1)} orders` : "Great orders"))];
  return { id: "great", group: "Your work", icon: "🎁", title: "Great orders", rank: names[at]!, at, of: SIZES.length, share: next ? (total - from) / (next.from - from) : 1,
    left: next ? `${next.from - total} more rank${next.from - total === 1 ? "" : "s"} for ${names[at + 1]!.toLowerCase()}` : "The grandest there are", how: [`Your ranks as fisherman, farmer and trader count together: you have ${total} of ${3 * TOP}`],
    stops: stopsOf(at, names.map((name, i) => { const s = SIZES[i - 1]; return { name, need: s ? `${s.from} ranks in all` : "Where everyone starts", gives: s ? [`A town asks for about ${s.worth} 🪙 of fish, food and goods, and pays you about ${Math.round((s.worth * OVER) / 10) * 10}`, ...(i === 1 ? ["The first of each brings a gift for your home. Ask at a notice board"] : [])] : [] }; })) };
}

/** the road the badge shows: the one you chose, or none yet */
export class Pinned {
  private key = `${setting.save}island-road-1`; id = "";
  constructor() { try { this.id = localStorage.getItem(this.key) ?? ""; } catch { /* private mode */ } }
  set(id: string) { this.id = id; try { if (id) localStorage.setItem(this.key, id); else localStorage.removeItem(this.key); } catch { /* private mode */ } }
}
