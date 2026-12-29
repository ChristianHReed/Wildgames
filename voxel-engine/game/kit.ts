/**
 * The tools slot: what is in your hand, and the tools you own.
 *
 * Instead of the engine's builder tools (break, place, axe, scythe, sword, bow), the game gives you one slot for
 * the tool in hand and a small kit you add to: your hands, the gardener's tools and the fisher's. Each has a use in
 * the world:
 *
 *   ✋ Hands          pick a ripe plant, open and carry boxes, talk (they always can, whatever you hold)
 *   🎣 Fishing rod    tap the water to cast there (your best rod: game/catches.ts RODS, bought on the upgrade path)
 *   🌱 Trowel         tap an empty spot in a bed or a tilled patch to plant the seed you chose
 *   🌙 Sickle         reap the ripe plants in front of you, and cut a little wheat
 *   🚿 Watering can   water the plants round where you tap (watered plants grow 3× as fast); fill it at a rain butt
 *   🪏 Hoe            turn a patch of open ground into soil to plant in, anywhere on any island
 *   🦀 Crab pots      drop one in the water from a quay, a beach or a boat; come back later and haul it up
 *   🌾 Scythe         Highfield's: a wide sweep that reaps whole rows and mows a field of wheat
 *   🌳 Spade          on your home isle: digs up what you tap, whole: trees, rocks, bushes, fences (they wait in build mode's
 *                     strip or your bag, to be put out anywhere); on open ground it opens build mode (game/build.ts)
 *   🪓 Axe            on your home isle: three blows fell a tree, for its wood; it is gone for good
 *   🔦 Lantern        only in The Realm (`LANTERN`): lights the dark round you, in the hand or on the belt (farm/viewer.ts `lanternsLit`)
 *   🏹 Bow            only in a land with game to hunt (medieval/terms.ts adds it): hold to draw, let go to shoot (`BOW`)
 *
 * You start with the first four, the spade and the axe. The rest are sold at the islands' markets (each island its own: see `TOOLS[].isle`
 * and game/progress.ts, where they are steps on the upgrade path).
 */
import { CROPS, type Crop } from "./crops";
import type { ToolKind } from "../farm/tools";
import type { Hands, Side } from "./hands";

export type ToolId = "hands" | "rod" | "trowel" | "sickle" | "can" | "hoe" | "pots" | "scythe" | "spade" | "axe" | "bow" | "sword" | "spear" | "waraxe" | "seax" | "great" | "throw" | "pick" | "lantern";

/** the islands of the chain, by id, as people call them */
export const ISLE_NAME: Record<string, string> = { home: "your home isle", porto: "Carthage town", "porto-wood": "Pinewood Hill", "porto-ridge": "Windmill Ridge", "porto-bay": "White Bay", skerry: "Gull Skerry", highfield: "Highfield", vinara: "Vinara", cay: "Turtle Cay", wreck: "Wreck Rock", ember: "Ember Rock", seals: "Seal Skerries" };

export type ToolSpec = {
  id: ToolId; name: string; icon: string;
  /** the engine model and swing (farm/tools.ts) */
  kind: ToolKind;
  /** what it does, one line, for the tray and the shop */
  use: string;
  /** 0: in your kit from the start */
  price: number;
  /** where it is sold (an island id) */
  isle?: string;
};
export const TOOLS: ToolSpec[] = [
  { id: "hands", name: "Hands", icon: "✋", kind: "hands", price: 0, use: "Pick, carry, open, talk" },
  { id: "rod", name: "Fishing rod", icon: "🎣", kind: "rod", price: 0, use: "Tap the water to cast there" },
  { id: "trowel", name: "Trowel", icon: "🌱", kind: "trowel", price: 0, use: "Tap empty soil to plant a seed" },
  { id: "sickle", name: "Sickle", icon: "🌙", kind: "sickle", price: 0, use: "Reap ripe plants and wheat in front of you" },
  { id: "spade", name: "Spade", icon: "🌳", kind: "spade", price: 0, use: "At home: dig up trees and rocks whole, to put them elsewhere" },
  { id: "axe", name: "Axe", icon: "🪓", kind: "axe", price: 0, use: "At home: fell a tree in three blows, for its wood" },
  { id: "can", name: "Watering can", icon: "🚿", kind: "can", price: 20, isle: "porto", use: "Water plants: they grow 3× as fast" },
  { id: "hoe", name: "Hoe", icon: "🪏", kind: "hoe", price: 35, isle: "porto", use: "Turn open ground into soil to plant in" },
  { id: "pots", name: "Crab pots", icon: "🦀", kind: "pots", price: 40, isle: "skerry", use: "Drop in the water, haul up crabs later" },
  { id: "scythe", name: "Scythe", icon: "🌾", kind: "scythe", price: 120, isle: "highfield", use: "Reap whole rows and mow wheat fields" },
];
/** the bow, for a land with game to hunt: its page puts it in TOOLS */
export const BOW: ToolSpec = { id: "bow", name: "Bow", icon: "🏹", kind: "bow", price: 0, use: "Hold to draw, drag to aim, let go to shoot" };
/** the sword, for a land with something to fight: its page puts it in TOOLS too */
export const SWORD: ToolSpec = { id: "sword", name: "Sword", icon: "⚔️", kind: "sword", price: 0, use: "Tap to strike, three cuts in a row. Hold for a heavy blow" };
/** the other weapons' classes (game/arms.ts): in your kit once you have a weapon of the class, whatever it is; never "still to find" among the tools */
export const SPEAR: ToolSpec = { id: "spear", name: "Spear", icon: "🔱", kind: "spear", price: 1, use: "Tap to thrust: the longest reach there is. Hold for a heavy one" };
export const WARAXE: ToolSpec = { id: "waraxe", name: "Axe or mace", icon: "🪓", kind: "waraxe", price: 1, use: "Tap to swing: slow, but it stops them. Hold for a heavy blow" };
export const SEAX: ToolSpec = { id: "seax", name: "Seax", icon: "⟦seax⟧", kind: "seax", price: 1, use: "Tap to stab: the quickest there is. Crouch and strike what hasn't noticed you" };
export const GREATW: ToolSpec = { id: "great", name: "Great weapon", icon: "⟦daneaxe⟧", kind: "great", price: 1, use: "Tap to swing with both hands: slow, wide, and hard. Hold for a heavy blow" };
export const THROWN: ToolSpec = { id: "throw", name: "Throwing weapon", icon: "⟦throwaxe⟧", kind: "throw", price: 1, use: "Hold to aim, let go to throw, then pick it up again. Tap to strike close by" };
/** the miner's pick, for a land with stone and ore to break: made, never bought (game/making.ts) */
export const PICK: ToolSpec = { id: "pick", name: "Miner's pick", icon: "⛏️", kind: "pick", price: 1, use: "Breaks stone and iron ore out of the rocks in the hills" };
/** a lantern to carry in the dark, for a land with two hands: yours from the start. It hangs lit on your belt while you use the other hand */
export const LANTERN: ToolSpec = { id: "lantern", name: "Lantern", icon: "🔦", kind: "lantern", price: 0, use: "Lights the dark round you. Use your other hand and it shines on from your belt" };
/** the arrows in your bag, and how many you begin with */
export const ARROW = "Arrow", FIRST_ARROWS = 12;
export const toolOf = (id: string | undefined) => TOOLS.find((t) => t.id === id);

/** the seeds the trowel plants, and what each grows */
export const SEEDS: { item: string; crop: Crop; icon: string }[] = CROPS.map((c) => ({ item: c.seed, crop: c.crop, icon: c.icon }));
export type { Crop };
export const seedFor = (crop: Crop) => SEEDS.find((s) => s.crop === crop)!.item;

/** how many waterings a can holds (the brass one from Vinara holds more) */
export const CAN_SIZE = 8, BIG_CAN_SIZE = 20;
/** how many crab pots you have to set */
export const POTS = 3;

/** your kit: which tools you own, which is in your hand, the seed the trowel plants, and the water in the can */
export class Kit {
  own = new Set<ToolId>(TOOLS.filter((t) => t.price === 0).map((t) => t.id));
  held: ToolId = "rod";
  seed = SEEDS[0]!.item;
  water = CAN_SIZE;
  /** the brass can (an upgrade bought at Vinara) */
  big = false;
  get spec() { return toolOf(this.held)!; }
  get canSize() { return this.big ? BIG_CAN_SIZE : CAN_SIZE; }
  has(id: ToolId) { return this.own.has(id); }
  /** the tools you own, in the catalogue's order */
  list() { return TOOLS.filter((t) => this.own.has(t.id)); }
  /** where there is a backpack, what is out of it, a thing for each hand (game/hands.ts); null: whatever you own is at hand */
  hands: Hands | null = null;
  /** the save had no hands in it: they are filled from what was in use (game/game.ts `firstHands`) */
  handless = true;
  hold(id: ToolId, side?: Side) { if (!this.own.has(id)) return; if (id !== "hands") this.hands?.take(id, side, this.held); this.held = id; }
  /** the seed to plant: the chosen one if you have any, else the first you do have (null: none) */
  seedToPlant(bag: Record<string, number>) {
    if ((bag[this.seed] ?? 0) >= 1) return this.seed;
    const s = SEEDS.find((x) => (bag[x.item] ?? 0) >= 1);
    return s ? s.item : null;
  }
  /** the next seed you have (the trowel's chip cycles through them) */
  nextSeed(bag: Record<string, number>) {
    const have = SEEDS.filter((x) => (bag[x.item] ?? 0) >= 1);
    if (!have.length) return;
    const i = have.findIndex((x) => x.item === this.seed);
    this.seed = have[(i + 1) % have.length]!.item;
  }
  /** what the spade puts down next (a bag item: game/yard.ts yardFor) */
  yard = "";
  save() { return { own: [...this.own], held: this.held, seed: this.seed, water: this.water, big: this.big, yard: this.yard, ...(this.hands ? { hands: this.hands.save() } : {}) }; }
  load(s: { own?: string[]; held?: string; seed?: string; water?: number; big?: boolean; yard?: string; hands?: { now?: unknown; before?: unknown } } | undefined) {
    this.handless = !!this.hands && !this.hands.load(s?.hands);
    if (!s) return;
    for (const id of s.own ?? []) if (toolOf(id)) this.own.add(id as ToolId);
    if (s.held && this.own.has(s.held as ToolId)) this.held = s.held as ToolId;
    if (s.seed && SEEDS.some((x) => x.item === s.seed)) this.seed = s.seed;
    this.big = !!s.big;
    if (typeof s.yard === "string") this.yard = s.yard;
    this.water = Math.max(0, Math.min(this.canSize, s.water ?? this.canSize));
  }
}
