/**
 * The backpack: a grid of slots over the bag (the bag itself stays a plain list of things and how many: farm/viewer.ts
 * `inventory`), and what stands near you to put things in.
 *
 *  - A slot holds up to `STACK` of one thing. Seeds and arrows go in a pouch and a quiver, and take no slot.
 *  - It is never full in a way that loses anything: past its last slot it gets heavy, and you walk slower and can't run
 *    (`burden`) until something is eaten, sold or put away.
 *  - `PACKS`: what you begin with, and bigger ones to make (game/making.ts). They are owned like deeds.
 *  - `Hold`: anything near you that takes things out of the pack (a crate, a chest, a cart's load, the home stores, a
 *    storehouse), so they are all filled and emptied on the same screen (game/game.ts `stowPanel`).
 *
 * Only a land that asks for it has one (setting.ts `pack`).
 */
import { ARROW, SEEDS } from "./kit";

/** how many of one thing a slot holds */
export const STACK = 20;
export type PackKind = { id: string; name: string; slots: number };
/** smallest first; the first is yours from the start */
export const PACKS: PackKind[] = [
  { id: "pack-first", name: "Backpack", slots: 16 },
  { id: "pack-large", name: "Large backpack", slots: 24 },
  { id: "pack-frame", name: "Pedlar's pack frame", slots: 36 },
];
/** room each friend online adds: the household shares one bag, and everybody carries some of it */
export const FRIEND_SLOTS = 8;
/** the pack you carry: the biggest you have */
export const packOf = (has: (id: string) => boolean) => [...PACKS].reverse().find((p) => has(p.id)) ?? PACKS[0]!;

const seeds = new Set(SEEDS.map((s) => s.item));
/** it goes in the seed pouch or the quiver, not in a slot */
export const inPouch = (k: string) => k === ARROW || seeds.has(k);
type Bag = Readonly<Record<string, number>>;
export const slotsFor = (k: string, n: number) => (inPouch(k) || n < 1 ? 0 : Math.ceil(Math.floor(n) / STACK));
export const slotsUsed = (bag: Bag) => Object.entries(bag).reduce((a, [k, n]) => a + slotsFor(k, n), 0);
/** the pack's slots, one after another: a big heap of one thing fills several */
export const stacks = (bag: Bag, only: (k: string) => boolean = () => true) => Object.entries(bag).flatMap(([k, n0]) => {
  const out: { k: string; n: number }[] = []; if (!only(k)) return out;
  for (let n = Math.floor(n0); n >= 1; n -= STACK) out.push({ k, n: Math.min(n, STACK) });
  return out;
});

/** how fast you walk with so many slots too many (a share), 1 when it all fits */
export const burden = (over: number) => (over <= 0 ? 1 : Math.max(0.5, 0.9 - 0.04 * over));

/**
 * What to leave behind so the rest fits in `slots`: whole heaps, goods before food, and food before what you use (the
 * first time an older save, with a bag that had no end, is opened: game/game.ts `firstPack`).
 */
export function overflow(bag: Bag, slots: number, worth: (k: string) => number) {
  const out: Record<string, number> = {}; let used = slotsUsed(bag);
  for (const k of Object.keys(bag).filter((e) => slotsFor(e, bag[e]!) > 0).sort((a, b) => worth(a) - worth(b))) {
    if (used <= slots) break;
    out[k] = Math.floor(bag[k]!); used -= slotsFor(k, bag[k]!);
  }
  return out;
}

/** something near you with room for what is in the pack */
export type Hold = {
  id: string; name: string; icon: string;
  /** how much is in it, and how much goes in */
  n: number; cap: number;
  items: Bag; ages?: Bag;
  /** why this can't go in (null: it can) */
  no(k: string): string | null;
  /** move so many between the pack and it; how many went */
  put(k: string, n: number): number; take(k: string, n: number): number;
  /** a line about how things keep in it */
  tip?: string };
