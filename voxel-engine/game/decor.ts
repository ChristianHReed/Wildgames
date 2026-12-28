/**
 * Making the house a home: a bed to sleep in, and things to put up and set out — a prize fish mounted on the wall,
 * rugs, a lemon tree in a pot, a ship in a bottle, the cups you win at the fishing contests, the shells and sea glass
 * you pick up on the beaches.
 *
 * Every house tier has a fixed set of places (`SLOTS`): spots on the walls, on the floor, and on the table and a
 * plank shelf. Decorating is picking what goes in each place from a list (phone friendly: no dragging things about),
 * and the house is redrawn with them (game/property.ts asks for `decorTris`). Bought and found things live in one
 * store of what you own (`own`, counts), what goes where in `at`; both are kept in the save.
 *
 * Every model here is on the 10 cm smooth plan (ASSET_RULES 10c): real parts at real sizes (a frame and its canvas,
 * a pot, its soil and the tree's crown, the cup's bowl, stem and foot), a few hundred triangles each, no cell-by-cell
 * colour. A mounted fish is the catch model itself (game/catches.ts) on an oak plaque.
 */
import { glow as litColour } from "../farm/fittings";
import { Tris, hex } from "../farm/farm-scene";
import { SPECIES, catchModel } from "./catches";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];
const glow = (h: string): RGB => litColour(hex(h), true);

export type SlotKind = "wall" | "floor" | "shelf";
/** what can be owned and put somewhere in the house */
export type DecorItem = {
  id: string; name: string; icon: string; slot: SlotKind; blurb: string;
  /** sold at any market for this (else found, won or got at a fair) */
  price?: number;
  /** sold on this island only (the market's ✨ Only here tab) */
  only?: "porto" | "skerry" | "highfield" | "vinara";
  /** sold at this festival's fair stall (game/festivals.ts) */
  fair?: string;
  /** one of the collectables: shown in the 🐚 collection, with a hint where to find it */
  collect?: "beach" | "wood" | "keepsake" | "trophy" | "great" | "deep"; hint?: string;
  /** a beach find's island (null: any) and how rare it is (1 common) */
  isles?: string[]; w?: number;
};
export const DECOR: DecorItem[] = [
  // ── sold at the markets ──
  { id: "rug-woven", name: "Woven rug", icon: "🟫", slot: "floor", price: 25, blurb: "Undyed wool with blue stripes" },
  { id: "rug-red", name: "Red kilim", icon: "🟥", slot: "floor", price: 45, blurb: "Madder red with a diamond pattern" },
  { id: "lemon", name: "Lemon tree in a pot", icon: "🍋", slot: "floor", price: 40, blurb: "Smells of summer all year" },
  { id: "chest", name: "Sea chest", icon: "🧳", slot: "floor", price: 35, blurb: "Iron-bound, for a sailor's things" },
  { id: "anchor", name: "Old anchor", icon: "⚓", slot: "floor", price: 60, blurb: "Hauled up from the harbour mud" },
  { id: "net", name: "Fishing net & floats", icon: "🕸️", slot: "wall", price: 20, blurb: "Hung with cork floats" },
  { id: "painting", name: "Painting of the harbour", icon: "🖼️", slot: "wall", price: 50, blurb: "Blue sea, white houses, a red boat" },
  { id: "wheel", name: "Ship's wheel", icon: "☸️", slot: "wall", price: 55, blurb: "Oak and brass, off an old trader" },
  { id: "oars", name: "Crossed oars", icon: "🚣", slot: "wall", price: 18, blurb: "Your first rowboat's spares" },
  { id: "vase", name: "Jug of wild flowers", icon: "💐", slot: "shelf", price: 10, blurb: "Poppies and daisies from the meadow" },
  { id: "bottle-ship", name: "Ship in a bottle", icon: "⛵", slot: "shelf", price: 45, blurb: "How did they get it in there?" },
  // ── sold on one island only ──
  { id: "sk-trunk", name: "Painted trunk", icon: "🧰", slot: "floor", only: "skerry", price: 70, blurb: "Blue pine with painted roses, a bride's chest" },
  { id: "sk-hanging", name: "Star wall rug", icon: "❄️", slot: "wall", only: "skerry", price: 60, blurb: "White stars on red wool, for long nights" },
  { id: "sk-puffin", name: "Carved puffin", icon: "🐧", slot: "shelf", only: "skerry", price: 40, blurb: "Whittled from driftwood, with a fish in its beak" },
  { id: "hf-wheel", name: "Spinning wheel", icon: "🧵", slot: "floor", only: "highfield", price: 80, blurb: "Turned oak, with wool on the spindle" },
  { id: "hf-sheaf", name: "Lucky harvest sheaf", icon: "🌾", slot: "wall", only: "highfield", price: 45, blurb: "The last wheat of the harvest and a horseshoe" },
  { id: "hf-skep", name: "Straw beehive", icon: "🐝", slot: "shelf", only: "highfield", price: 40, blurb: "A little woven skep, the bees moved out" },
  { id: "vi-cask", name: "Wine cask", icon: "🛢️", slot: "floor", only: "vinara", price: 75, blurb: "On its cradle, with a brass tap" },
  { id: "vi-plates", name: "Blue painted plates", icon: "🍽️", slot: "wall", only: "vinara", price: 55, blurb: "A fish, a sun and a flower" },
  { id: "vi-grapes", name: "Bowl of grapes", icon: "🍇", slot: "shelf", only: "vinara", price: 35, blurb: "Glazed clay, and never empty" },
  { id: "po-lamp", name: "Bronze oil lamp", icon: "🪔", slot: "floor", only: "porto", price: 85, blurb: "Three flames on a tall stand, lit at all hours" },
  { id: "po-mosaic", name: "Dolphin mosaic", icon: "🐬", slot: "wall", only: "porto", price: 90, blurb: "Hundreds of little stones" },
  { id: "po-elephant", name: "Bronze elephant", icon: "🐘", slot: "shelf", only: "porto", price: 60, blurb: "One of Hannibal's, they'll swear to it" },
  // ── only at a festival's fair stall ──
  { id: "wreath", name: "Blossom wreath", icon: "🌸", slot: "wall", fair: "blossom", price: 30, blurb: "Almond blossom woven on willow" },
  { id: "derby-reel", name: "Brass reel on a board", icon: "🎣", slot: "wall", fair: "derby", price: 40, blurb: "An old champion's reel" },
  { id: "amphora", name: "Painted amphora", icon: "🏺", slot: "floor", fair: "vintage", price: 45, blurb: "Black figures dancing round it" },
  { id: "lantern-string", name: "String of lanterns", icon: "🏮", slot: "wall", fair: "lantern", price: 35, blurb: "Paper lanterns that glow at night" },
  // ── keepsakes: join the dance at each festival ──
  { id: "garland", name: "Flower garland", icon: "💮", slot: "shelf", collect: "keepsake", hint: "Dance at the Blossom Dance (spring, Carthage town)", blurb: "From the Blossom Dance" },
  { id: "rosette", name: "Derby rosette", icon: "🎗️", slot: "shelf", collect: "keepsake", hint: "Dance at the Fishing Derby (summer, Gull Skerry)", blurb: "From the Fishing Derby" },
  { id: "wine-cup", name: "Vintage cup", icon: "🍷", slot: "shelf", collect: "keepsake", hint: "Dance at the Vintage Feast (autumn, Vinara)", blurb: "From the Vintage Feast" },
  { id: "lantern", name: "Paper lantern", icon: "🏮", slot: "shelf", collect: "keepsake", hint: "Dance at Lantern Night (winter, Carthage town)", blurb: "From Lantern Night" },
  // ── trophies: the fishing contests ──
  { id: "derby-gold", name: "Derby gold cup", icon: "🏆", slot: "shelf", collect: "trophy", hint: "Win the Fishing Derby: the biggest fish", blurb: "Champion of the Fishing Derby" },
  { id: "derby-silver", name: "Derby silver cup", icon: "🥈", slot: "shelf", collect: "trophy", hint: "Come second in the Fishing Derby", blurb: "Second at the Fishing Derby" },
  { id: "derby-bronze", name: "Derby bronze cup", icon: "🥉", slot: "shelf", collect: "trophy", hint: "Come third in the Fishing Derby", blurb: "Third at the Fishing Derby" },
  { id: "winter-gold", name: "Winter cup", icon: "🏆", slot: "shelf", collect: "trophy", hint: "Win the Winter Cup: the most fish", blurb: "Champion of the Winter Cup" },
  { id: "winter-silver", name: "Winter silver cup", icon: "🥈", slot: "shelf", collect: "trophy", hint: "Come second in the Winter Cup", blurb: "Second at the Winter Cup" },
  { id: "winter-bronze", name: "Winter bronze cup", icon: "🥉", slot: "shelf", collect: "trophy", hint: "Come third in the Winter Cup", blurb: "Third at the Winter Cup" },
  // ── gifts for a great order (game/orders.ts) ──
  { id: "gift-platter", name: "Feast platter", icon: "🍽️", slot: "shelf", collect: "great", hint: "Lay a festival's whole table", blurb: "Everyone who ate there scratched their name on the back" },
  { id: "gift-ship", name: "Silver ship", icon: "⛵", slot: "shelf", collect: "great", hint: "Fit out the fleet at Carthage town", blurb: "From twelve grateful captains" },
  { id: "gift-light", name: "Little lighthouse", icon: "🗼", slot: "shelf", collect: "great", hint: "Fill the lighthouse stores at Gull Skerry", blurb: "Its lamp really burns" },
  { id: "gift-bell", name: "Shepherds' bell", icon: "🔔", slot: "shelf", collect: "great", hint: "Feed the shepherds' gathering on Highfield", blurb: "From the oldest ewe on the hill" },
  { id: "gift-knot", name: "Wedding jug", icon: "💍", slot: "shelf", collect: "great", hint: "Provide for the wedding on Vinara", blurb: "Two handles, for two" },
  // ── beach finds (game/beachcomb.ts) ──
  { id: "cockle", name: "Cockle shell", icon: "🐚", slot: "shelf", collect: "beach", w: 3, hint: "Any beach", blurb: "Ribbed and creamy" },
  { id: "scallop", name: "Scallop shell", icon: "🐚", slot: "shelf", collect: "beach", w: 2, hint: "Any beach", blurb: "A pilgrim's fan, pink and orange" },
  { id: "glass-green", name: "Green sea glass", icon: "🟢", slot: "shelf", collect: "beach", w: 2, hint: "Any beach", blurb: "An old bottle, worn smooth by the sea" },
  { id: "starfish", name: "Starfish", icon: "⭐", slot: "shelf", collect: "beach", w: 1, isles: ["home", "skerry"], hint: "The home isle and Gull Skerry", blurb: "Dried in the sun" },
  { id: "glass-blue", name: "Blue sea glass", icon: "🔵", slot: "shelf", collect: "beach", w: 1, isles: ["skerry", "porto"], hint: "Gull Skerry and Carthage town", blurb: "Cobalt, from a poison bottle" },
  { id: "conch", name: "Conch", icon: "🐚", slot: "shelf", collect: "beach", w: 0.8, isles: ["porto", "vinara"], hint: "Carthage town and Vinara", blurb: "Hold it to your ear" },
  { id: "coin", name: "Old silver coin", icon: "🪙", slot: "shelf", collect: "beach", w: 0.35, isles: ["porto", "highfield"], hint: "Carthage town and Highfield, rarely", blurb: "An owl on one side: very old" },
  { id: "glass-red", name: "Red sea glass", icon: "🔴", slot: "shelf", collect: "beach", w: 0.25, isles: ["highfield", "vinara"], hint: "The far islands, rarely", blurb: "The rarest colour of all" },
  { id: "bottle-note", name: "Message in a bottle", icon: "🍾", slot: "shelf", collect: "beach", w: 0.2, isles: ["skerry", "vinara", "highfield"], hint: "Washed up now and then on an outer island", blurb: "\"Whoever finds this: the fish bite best at dusk\"" },
];
export const decorOf = (id: string): DecorItem | null => {
  if (id.startsWith("fish:")) { const s = SPECIES.find((e) => e.name === id.slice(5).split("@")[0]); return s ? { id, name: `Mounted ${s.name.toLowerCase()}`, icon: s.icon, slot: "wall", blurb: "Your best catch, on an oak plaque" } : null; }
  return DECOR.find((d) => d.id === id) ?? null;
};
/** what mounting a fish costs at the market: more for a bigger one */
export const mountPrice = (cm: number) => Math.round(15 + cm / 4);

// ───────────────────────── where things go ─────────────────────────
/** a place in the house (its own frame: x along the wall, y up, z out into the room; on the floor, z forward) */
export type Slot = { id: string; name: string; kind: SlotKind; x: number; y: number; z: number; yaw: number; w?: number };
const BACK = 0, RIGHT = -Math.PI / 2, LEFT = Math.PI / 2, FRONT = Math.PI;
/** the inside half sizes of each tier (game/property.ts homeShape less the walls) and its floors' heights */
const IN = [null, { ix: 1.845, iz: 1.845 }, { ix: 2.845, iz: 2.345 }, { ix: 2.845, iz: 2.345 }] as const;
const F0 = 0.2, F1 = 2.9;
/** the table's top (the house's furniture, island/med-kit.ts medHouse): the same in every tier */
const TABLE = [{ id: "t1", name: "On the table", kind: "shelf", x: 0.32, y: F0 + 0.75, z: 0.42, yaw: 0 }, { id: "t2", name: "On the table, far end", kind: "shelf", x: 0.92, y: F0 + 0.75, z: 0.38, yaw: 0 }] as Slot[];
/** the plank shelf put up on a wall: its middle, along-wall extent and heading, and the slots on it */
type Shelf = { x: number; y: number; z: number; yaw: number; half: number };
export const SHELF: Record<number, Shelf> = {
  1: { x: 1.845, y: F0 + 1.05, z: -1.1, yaw: RIGHT, half: 0.62 },
  2: { x: 2.845, y: F0 + 1.05, z: -1.45, yaw: RIGHT, half: 0.65 },
  3: { x: 1.15, y: F0 + 1.05, z: 2.345, yaw: FRONT, half: 0.55 },
};
function shelfSlots(t: number): Slot[] {
  const s = SHELF[t]!, c = Math.cos(s.yaw), sn = Math.sin(s.yaw), out: Slot[] = [];
  [-0.7, 0, 0.7].forEach((k, i) => { const a = k * s.half * 0.95, lx = a, lz = 0.12; out.push({ id: `s${i + 1}`, name: ["Shelf, left", "Shelf, middle", "Shelf, right"][i]!, kind: "shelf", x: s.x + lx * c + lz * sn, y: s.y + 0.04, z: s.z - lx * sn + lz * c, yaw: s.yaw }); });
  return out;
}
/** the bed: its middle on the floor, which way the head is (yaw: the bed's +x points to the head), its floor */
export const BED: Record<number, { x: number; z: number; yaw: number; y: number }> = {
  1: { x: -0.86, z: -1.36, yaw: Math.PI, y: F0 },
  2: { x: -1.84, z: -1.86, yaw: Math.PI, y: F0 },
  3: { x: 1.8, z: 1.86, yaw: 0, y: F1 },
};
export const BED_L = 1.96, BED_W = 0.96, MATTRESS = 0.5;

export function slots(tier: number): Slot[] {
  const I = IN[tier] ?? IN[1]!, ix = I.ix, iz = I.iz;
  if (tier <= 1) return [
    { id: "w1", name: "Wall over the bed", kind: "wall", x: -0.86, y: F0 + 1.38, z: -iz, yaw: BACK, w: 1.5 },
    { id: "w2", name: "Wall by the table", kind: "wall", x: ix, y: F0 + 1.4, z: 0.75, yaw: RIGHT, w: 1.1 },
    { id: "w3", name: "Wall by the door", kind: "wall", x: -ix, y: F0 + 1.4, z: 0.45, yaw: LEFT, w: 1.3 },
    { id: "f1", name: "Floor by the door", kind: "floor", x: -0.62, y: F0, z: 0.95, yaw: 0 },
    { id: "f2", name: "Back corner", kind: "floor", x: 1.4, y: F0, z: -1.45, yaw: -0.6 },
    { id: "f3", name: "Front corner", kind: "floor", x: 1.4, y: F0, z: 1.42, yaw: 0.5 },
    ...TABLE, ...shelfSlots(1),
  ];
  if (tier === 2) return [
    { id: "w1", name: "Wall over the bed", kind: "wall", x: -1.84, y: F0 + 1.38, z: -iz, yaw: BACK, w: 1.6 },
    { id: "w2", name: "Back wall", kind: "wall", x: 1.15, y: F0 + 1.45, z: -iz, yaw: BACK, w: 1.5 },
    { id: "w3", name: "West wall", kind: "wall", x: -ix, y: F0 + 1.4, z: 0.55, yaw: LEFT, w: 1.5 },
    { id: "w4", name: "By the front door", kind: "wall", x: -1.13, y: F0 + 1.55, z: iz, yaw: FRONT, w: 1.0 },
    { id: "f1", name: "Floor by the door", kind: "floor", x: -0.95, y: F0, z: 1.25, yaw: 0 },
    { id: "f2", name: "Back corner", kind: "floor", x: 2.35, y: F0, z: -1.9, yaw: -0.6 },
    { id: "f3", name: "Front corner", kind: "floor", x: -2.35, y: F0, z: 1.85, yaw: 0.7 },
    ...TABLE, ...shelfSlots(2),
  ];
  return [
    { id: "w1", name: "West wall", kind: "wall", x: -ix, y: F0 + 1.4, z: 0.6, yaw: LEFT, w: 1.5 },
    { id: "w2", name: "By the front door", kind: "wall", x: -1.13, y: F0 + 1.55, z: iz, yaw: FRONT, w: 1.0 },
    { id: "w3", name: "East wall", kind: "wall", x: ix, y: F0 + 1.45, z: 1.4, yaw: RIGHT, w: 1.2 },
    { id: "w4", name: "Upstairs, over the bed", kind: "wall", x: ix, y: F1 + 1.2, z: 1.86, yaw: RIGHT, w: 0.9 },
    { id: "w5", name: "Upstairs, back wall", kind: "wall", x: 0.2, y: F1 + 1.5, z: -iz, yaw: BACK, w: 1.6 },
    { id: "f1", name: "Floor by the door", kind: "floor", x: -0.95, y: F0, z: 1.25, yaw: 0 },
    { id: "f2", name: "Front corner", kind: "floor", x: 2.35, y: F0, z: 1.9, yaw: 0.6 },
    { id: "f3", name: "Upstairs, by the bed", kind: "floor", x: 1.45, y: F1, z: 0.75, yaw: 0 },
    { id: "f4", name: "Upstairs corner", kind: "floor", x: 2.3, y: F1, z: -0.6, yaw: -0.5 },
    ...TABLE, ...shelfSlots(3),
  ];
}

// ───────────────────────── models ─────────────────────────
const C = {
  oak: hex("#8a6040"), oakD: hex("#6b4a30"), pine: hex("#b48a5a"), linen: hex("#efe8d8"), linenD: hex("#ddd3bf"), brass: hex("#c9a24a"), iron: hex("#3b3a3a"),
  cork: hex("#c79b62"), netc: hex("#b86a3a"), terracotta: hex("#c46e45"), soil: hex("#4e3722"), leaf: hex("#3f7a34"), leafB: hex("#56923f"), lemon: hex("#f2d43a"),
  wool: hex("#e6dcc4"), blue: hex("#2f5f9a"), red: hex("#a8322a"), redD: hex("#7a2420"), ochre: hex("#d9a640"), glass: hex("#a9d0c6"), cream: hex("#efe2c2"),
};
const cache = new Map<string, number[]>();
const once = (k: string, f: () => number[]) => { let m = cache.get(k); if (!m) { m = f(); cache.set(k, m); } return m; };

/** the bed (its own frame: +x to the head, y up from the floor): an oak frame on four posts, a tall headboard, a
 * mattress in linen, a patchwork quilt over the lower two thirds and a plump pillow */
export function bedModel(): number[] {
  return once("bed", () => {
    const t = new Tris(), L = BED_L / 2, W = BED_W / 2, quilt = [hex("#3f6fa8"), hex("#e8dcc0"), hex("#b5533c"), hex("#6f8f4a"), hex("#d9a640")];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.box(sx * L - 0.04, 0, sz * W - 0.04, sx * L + 0.04, sx > 0 ? 1.0 : 0.62, sz * W + 0.04, C.oakD, C.oak);
    for (const sz of [-1, 1]) t.box(-L, 0.18, sz * W - 0.03, L, 0.32, sz * W + 0.03, C.oak); // side rails
    t.box(L - 0.03, 0.32, -W, L + 0.03, 0.92, W, C.oak); // headboard
    t.box(L - 0.035, 0.6, -W * 0.8, L + 0.035, 0.66, W * 0.8, C.oakD);
    t.box(-L - 0.03, 0.32, -W, -L + 0.03, 0.55, W, C.oak); // footboard
    t.box(-L + 0.03, 0.3, -W + 0.02, L - 0.03, 0.44, W - 0.02, C.linenD, C.linen); // mattress
    // the quilt: squares in five colours, hanging over the sides
    const n = 6, m = 4, x0 = -L + 0.04, x1 = L * 0.32;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, c0 = -W + (2 * W * j) / m, c1 = -W + (2 * W * (j + 1)) / m;
      t.box(a, 0.44, c0 - (j === 0 ? 0.03 : 0), b, MATTRESS, c1 + (j === m - 1 ? 0.03 : 0), quilt[(i * 3 + j * 2) % quilt.length]!);
    }
    for (const sz of [-1, 1]) t.box(x0, 0.24, sz * (W + 0.02) - 0.01, x1, 0.5, sz * (W + 0.02) + 0.01, quilt[sz > 0 ? 0 : 2]!);
    t.box(x1 - 0.02, 0.44, -W, x1 + 0.1, 0.505, W, C.linen); // the sheet turned down
    t.ellipsoid(L - 0.24, 0.52, 0, 0.17, 0.07, 0.34, 0, 10, () => C.linen); // pillow
    return t.a;
  });
}

/** a bedroll laid out on the ground (its own frame: +x to the head): a straw mat, a blanket turned down, a rolled pillow */
export function bedrollModel(): number[] {
  return once("bedroll", () => {
    const t = new Tris(), L = 0.98, W = 0.4;
    t.box(-L, 0, -W, L, 0.05, W, C.linenD, C.linen);
    for (let i = 0; i < 6; i++) { const a = -L + 0.02 + i * 0.22; t.box(a, 0.05, -W - 0.02, a + 0.22, 0.11, W + 0.02, i % 2 ? C.red : C.cream); }
    t.box(0.34, 0.05, -W - 0.02, 0.44, 0.125, W + 0.02, C.linen);
    t.cylinder("z", L - 0.16, 0.12, 0, 0.09, 0.6, 10, C.wool, C.cream);
    return t.a;
  });
}

/** what holds a bedroll up across a boat's benches: two boards and three battens (the same frame, tops at 0) */
export function cotBoards(): number[] {
  return once("cot-boards", () => {
    const t = new Tris(), L = 1.02;
    for (const z of [-0.38, 0.02]) t.box(-L, -0.035, z, L, 0, z + 0.36, C.oakD, C.oak);
    for (const x of [-0.8, 0, 0.8]) t.box(x - 0.04, -0.06, -0.36, x + 0.04, -0.035, 0.36, C.oakD);
    return t.a;
  });
}

function plaque(t: Tris, w: number, h: number) {
  t.box(-w / 2, -h / 2, 0, w / 2, h / 2, 0.03, C.oakD);
  t.box(-w / 2 + 0.03, -h / 2 + 0.03, 0.03, w / 2 - 0.03, h / 2 - 0.03, 0.04, C.oak);
}
/** a decoration's model in its slot's frame (wall: z out of the wall; floor: on the floor; shelf: on the board) */
export function decorModel(id: string, w = 1.4): number[] {
  if (id.startsWith("fish:")) {
    const s = SPECIES.find((e) => e.name === id.slice(5).split("@")[0]), cm = Number(id.split("@")[1] ?? 0) || (s ? Math.round((s.min + s.max) / 2) : 40);
    if (!s) return [];
    return once(`${id}|${w}`, () => {
      const t = new Tris(), len = cm / 100, k = Math.min(1, (w - 0.1) / Math.max(0.2, len)), fish = catchModel(s, cm), L = len * k;
      plaque(t, Math.max(0.4, L * 0.85), Math.max(0.26, L * 0.36));
      const out = t.a;
      for (let i = 0; i < fish.length; i += 6) out.push(fish[i]! * k, fish[i + 1]! * k, 0.06 + Math.max(0, fish[i + 2]! * k + 0.04 * k), fish[i + 3]!, fish[i + 4]!, fish[i + 5]!);
      t.box(-0.07, -L * 0.14 - 0.06, 0.04, 0.07, -L * 0.14 - 0.02, 0.05, C.brass); // the brass plate
      return out;
    });
  }
  return once(id, () => {
    const t = new Tris();
    switch (id) {
      case "rug-woven": case "rug-red": {
        const red = id === "rug-red", W = red ? 0.8 : 0.7, D = red ? 0.55 : 0.48;
        t.box(-W, 0, -D, W, 0.012, D, red ? C.red : C.wool);
        if (red) { for (let i = -2; i <= 2; i++) { const x = i * 0.28; t.quad([x - 0.12, 0.014, 0], [x, 0.014, -0.22], [x + 0.12, 0.014, 0], [x, 0.014, 0.22], i % 2 ? C.ochre : C.cream); } t.box(-W, 0.012, -D, W, 0.014, -D + 0.06, C.redD); t.box(-W, 0.012, D - 0.06, W, 0.014, D, C.redD); }
        else for (let i = 0; i < 5; i++) { const x = -W + 0.15 + i * ((2 * W - 0.3) / 4); t.box(x - 0.04, 0.012, -D, x + 0.04, 0.014, D, C.blue); }
        for (const sx of [-1, 1]) for (let j = 0; j < 7; j++) { const z = -D + 0.06 + j * ((2 * D - 0.12) / 6); t.box(sx * W, 0, z - 0.008, sx * (W + 0.06), 0.006, z + 0.008, C.wool); } // fringe
        break;
      }
      case "lemon": case "amphora": {
        if (id === "lemon") {
          t.tube([0, 0, 0], [0, 0.34, 0], 0.16, 0.22, 10, C.terracotta); t.cylinder("y", 0, 0.34, 0, 0.235, 0.05, 10, C.terracotta);
          t.cylinder("y", 0, 0.335, 0, 0.2, 0.02, 10, C.soil);
          t.tube([0, 0.34, 0], [0.02, 0.85, 0.01], 0.03, 0.022, 6, C.oakD);
          t.ellipsoid(0.02, 1.02, 0, 0.32, 0.26, 0.3, 0.4, 10, (a, b) => ((a * 7 + b * 5) % 1 > 0.5 ? C.leaf : C.leafB));
          for (const [x, y, z] of [[0.2, 0.95, 0.18], [-0.18, 1.05, 0.2], [0.1, 0.86, -0.25], [-0.25, 0.92, -0.1], [0.27, 1.1, -0.05]] as const) t.ellipsoid(x, y, z, 0.045, 0.035, 0.035, 0, 6, () => C.lemon);
        } else {
          t.ellipsoid(0, 0.36, 0, 0.21, 0.3, 0.21, 0, 12, (a) => (a > 0.4 && a < 0.58 ? hex("#2a2420") : C.terracotta));
          t.tube([0, 0.6, 0], [0, 0.78, 0], 0.07, 0.06, 10, C.terracotta); t.cylinder("y", 0, 0.79, 0, 0.09, 0.03, 10, C.terracotta);
          for (const s of [-1, 1]) t.tube([s * 0.06, 0.74, 0], [s * 0.17, 0.56, 0], 0.018, 0.018, 5, C.terracotta);
          t.tube([0, 0.02, 0], [0, 0.1, 0], 0.07, 0.1, 10, C.terracotta);
        }
        break;
      }
      case "chest": {
        t.box(-0.42, 0, -0.24, 0.42, 0.36, 0.24, C.oakD, C.oak);
        t.cylinder("x", 0, 0.36, 0, 0.24, 0.84, 10, C.oak);
        for (const x of [-0.3, 0, 0.3]) { t.box(x - 0.025, 0, -0.25, x + 0.025, 0.36, 0.25, C.iron); t.cylinder("x", x, 0.36, 0, 0.25, 0.05, 10, C.iron); }
        t.box(-0.05, 0.22, 0.24, 0.05, 0.34, 0.27, C.brass);
        break;
      }
      case "anchor": {
        t.tube([0, 0.06, 0], [0, 0.95, 0], 0.04, 0.035, 6, C.iron);
        t.tube([-0.25, 0.8, 0], [0.25, 0.8, 0], 0.025, 0.025, 6, C.iron);
        for (const s of [-1, 1]) { t.tube([0, 0.06, 0], [s * 0.24, 0.12, 0], 0.035, 0.035, 6, C.iron); t.tube([s * 0.24, 0.12, 0], [s * 0.36, 0.34, 0], 0.035, 0.02, 6, C.iron); t.tube([s * 0.36, 0.34, 0], [s * 0.3, 0.3, 0.05], 0.04, 0.01, 4, C.iron); }
        t.cylinder("z", 0, 1.02, 0, 0.07, 0.03, 10, C.iron);
        t.box(-0.4, 0, -0.18, 0.4, 0.06, 0.18, hex("#5a4a3a")); // a block to stand it on
        break;
      }
      case "net": {
        for (let i = 0; i <= 8; i++) { const x = -0.6 + i * 0.15; t.box(x - 0.006, -0.5 + Math.abs(i - 4) * 0.03, 0.01, x + 0.006, 0.4, 0.02, C.netc); }
        for (let j = 0; j <= 6; j++) { const y = -0.42 + j * 0.13; t.box(-0.6, y - 0.006, 0.01, 0.6, y + 0.006, 0.02, C.netc); }
        for (let i = 0; i < 5; i++) t.ellipsoid(-0.5 + i * 0.25, 0.32 - (i % 2) * 0.5, 0.05, 0.05, 0.035, 0.035, 0, 8, () => C.cork);
        t.cylinder("x", 0, 0.42, 0.03, 0.02, 1.3, 6, C.oakD);
        break;
      }
      case "painting": {
        t.box(-0.5, -0.36, 0, 0.5, 0.36, 0.04, C.oakD);
        const q = (x0: number, y0: number, x1: number, y1: number, c: RGB) => t.box(x0, y0, 0.04, x1, y1, 0.05, c);
        q(-0.44, 0.02, 0.44, 0.3, hex("#9fc7e3")); q(-0.44, -0.3, 0.44, 0.02, hex("#2f73a8")); // sky, sea
        q(-0.44, -0.04, -0.05, 0.12, hex("#f3efe6")); q(-0.36, 0.12, -0.12, 0.2, hex("#c46e45")); q(-0.02, -0.04, 0.2, 0.06, hex("#f3efe6")); // houses
        q(0.1, -0.2, 0.32, -0.15, hex("#c0452f")); q(0.2, -0.15, 0.21, 0.0, hex("#2b2a29")); // a red boat
        q(0.24, 0.18, 0.32, 0.26, hex("#f5d77a")); // the sun
        break;
      }
      case "wheel": {
        t.cylinder("z", 0, 0, 0.05, 0.08, 0.1, 10, C.brass);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); t.tube([c * 0.06, s * 0.06, 0.05], [c * 0.5, s * 0.5, 0.05], 0.018, 0.015, 5, C.oak); t.tube([c * 0.5, s * 0.5, 0.05], [c * 0.6, s * 0.6, 0.05], 0.025, 0.018, 5, C.oakD); }
        for (let k = 0; k < 16; k++) { const a0 = (k / 16) * Math.PI * 2, a1 = ((k + 1) / 16) * Math.PI * 2; t.tube([Math.cos(a0) * 0.38, Math.sin(a0) * 0.38, 0.05], [Math.cos(a1) * 0.38, Math.sin(a1) * 0.38, 0.05], 0.03, 0.03, 5, C.oak); }
        break;
      }
      case "oars": {
        for (const s of [-1, 1]) {
          const a: V3 = [-s * 0.55, -0.45, 0.04], b: V3 = [s * 0.4, 0.33, 0.04 + (s > 0 ? 0.04 : 0)];
          t.tube(a, b, 0.022, 0.022, 6, C.pine);
          const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(d[0]!, d[1]!), ux = d[0]! / l, uy = d[1]! / l;
          t.obox([b[0] + ux * 0.18, b[1] + uy * 0.18, b[2]], [ux, uy, 0], [-uy, ux, 0], [0, 0, 1], [0.2, 0.065, 0.012], hex("#c0452f"));
        }
        break;
      }
      case "wreath": case "garland": {
        const n = 16, R = id === "wreath" ? 0.3 : 0.12, y0 = id === "wreath" ? 0 : 0.03;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R;
          if (id === "wreath") { t.ellipsoid(x, y, 0.04, 0.06, 0.06, 0.035, 0, 6, () => (k % 2 ? hex("#f4c6d4") : hex("#fbeef2"))); t.ellipsoid(x * 1.15, y * 1.15, 0.03, 0.05, 0.025, 0.02, a, 5, () => C.leaf); }
          else t.ellipsoid(x, y0, y, 0.035, 0.03, 0.035, 0, 6, () => (k % 3 ? hex("#f4c6d4") : hex("#f2e36a")));
        }
        if (id === "wreath") t.box(-0.02, 0.28, 0.03, 0.02, 0.42, 0.05, hex("#c0452f"));
        break;
      }
      case "derby-reel": {
        plaque(t, 0.5, 0.36);
        t.cylinder("z", -0.04, 0, 0.08, 0.11, 0.06, 12, C.brass, hex("#e0c070")); t.tube([0.06, 0.07, 0.08], [0.16, 0.12, 0.1], 0.012, 0.012, 5, C.oakD);
        t.box(-0.18, 0.09, 0.05, 0.2, 0.11, 0.06, C.brass);
        break;
      }
      case "lantern-string": {
        t.tube([-0.65, 0.25, 0.03], [0, 0.05, 0.03], 0.006, 0.006, 4, C.oakD); t.tube([0, 0.05, 0.03], [0.65, 0.25, 0.03], 0.006, 0.006, 4, C.oakD);
        const cols = [glow("#ff8a3c"), glow("#ffd24a"), glow("#ff5a4a"), glow("#ffd24a"), glow("#ff8a3c")];
        cols.forEach((c, i) => { const x = -0.52 + i * 0.26, y = 0.05 + Math.abs(x) * 0.31 - 0.12; t.ellipsoid(x, y, 0.08, 0.07, 0.09, 0.07, 0, 8, () => c); });
        break;
      }
      case "gift-platter": { // a painted platter stood up on a little easel
        const blue = C.blue, rim = hex("#f3ead6");
        t.box(-0.1, 0, -0.05, 0.1, 0.02, 0.07, C.oakD); t.tube([0, 0.02, -0.04], [0, 0.17, -0.07], 0.01, 0.01, 5, C.oakD);
        t.cylinder("z", 0, 0.17, 0.005, 0.15, 0.02, 20, rim); t.cylinder("z", 0, 0.17, 0.018, 0.118, 0.012, 20, blue); t.cylinder("z", 0, 0.17, 0.026, 0.1, 0.012, 20, rim);
        t.ellipsoid(-0.01, 0.17, 0.034, 0.055, 0.024, 0.008, 0, 10, () => blue); t.tri([0.035, 0.17, 0.036], [0.075, 0.145, 0.036], [0.075, 0.195, 0.036], C.red);
        break;
      }
      case "gift-ship": {
        const sil = hex("#cfd4d8"), dark = hex("#a9b0b6");
        t.box(-0.09, 0, -0.045, 0.09, 0.025, 0.045, C.oakD); t.tube([0, 0.025, 0], [0, 0.06, 0], 0.012, 0.012, 6, dark);
        t.ellipsoid(0, 0.085, 0, 0.12, 0.035, 0.04, 0, 10, (lat) => (lat < 0.5 ? dark : sil)); t.box(-0.075, 0.1, -0.026, 0.075, 0.124, 0.026, sil);
        t.box(-0.004, 0.12, -0.004, 0.004, 0.3, 0.004, dark); t.box(-0.003, 0.26, -0.075, 0.003, 0.266, 0.075, dark);
        t.box(0.006, 0.155, -0.07, 0.012, 0.258, 0.07, sil); t.box(-0.002, 0.3, 0, 0.002, 0.318, 0.035, C.red);
        break;
      }
      case "gift-keep": { // (the realm's: medieval/terms.ts)
        const sil = hex("#cfd4d8"), dark = hex("#a9b0b6"), pit = hex("#4c5258");
        t.box(-0.11, 0, -0.08, 0.11, 0.022, 0.08, C.oakD); t.box(-0.085, 0.022, -0.055, 0.085, 0.1, 0.055, dark);
        for (const x of [-0.085, 0.085]) for (const z of [-0.055, 0.055]) { t.cylinder("y", x, 0.08, z, 0.024, 0.116, 10, sil); t.tube([x, 0.138, z], [x, 0.185, z], 0.03, 0.002, 10, dark); }
        t.box(-0.042, 0.1, -0.036, 0.042, 0.215, 0.036, sil); for (const x of [-0.036, 0, 0.036]) for (const z of [-0.03, 0.03]) t.box(x - 0.009, 0.215, z - 0.008, x + 0.009, 0.232, z + 0.008, sil);
        t.box(-0.017, 0.022, 0.055, 0.017, 0.07, 0.0575, pit); for (const x of [-0.02, 0.02]) for (const y of [0.13, 0.17]) t.box(x - 0.005, y, 0.036, x + 0.005, y + 0.02, 0.038, pit);
        t.box(-0.002, 0.215, -0.002, 0.002, 0.3, 0.002, dark); t.box(0.002, 0.27, -0.0015, 0.05, 0.298, 0.0015, C.red);
        break;
      }
      case "deep-ring": { // (the realm's: medieval/deep.ts) a twisted silver arm ring, open at the ends, on a block of driftwood
        const sil = hex("#cfd4d8"), dark = hex("#9aa1a8"); t.box(-0.1, 0, -0.045, 0.1, 0.035, 0.045, C.oakD);
        for (let k = 0; k < 18; k++) { const p = (i: number, s: number): [number, number, number] => { const a = -1.2 + (i / 18) * 5.5, w = i * 1.25 + s * Math.PI, r = 0.075 + Math.cos(w) * 0.008; return [Math.cos(a - Math.PI / 2 + 0.05) * r, 0.118 + Math.sin(a - Math.PI / 2 + 0.05) * r, Math.sin(w) * 0.008]; }; for (const s of [0, 1]) t.tube(p(k, s), p(k + 1, s), 0.0085, 0.0085, 5, s ? sil : dark); }
        for (const i of [0, 18]) { const a = -1.2 + (i / 18) * 5.5 - Math.PI / 2 + 0.05; t.ellipsoid(Math.cos(a) * 0.075, 0.118 + Math.sin(a) * 0.075, 0, 0.016, 0.016, 0.016, 0, 8, () => sil); }
        break;
      }
      case "deep-cup": { // a horn cup banded in gold, with sea growth on its foot
        const gold = hex("#e2b43c"), horn = hex("#6b4a30"); t.cylinder("y", 0, 0.012, 0, 0.055, 0.024, 12, gold); t.tube([0, 0.024, 0], [0, 0.075, 0], 0.018, 0.014, 8, gold); t.ellipsoid(0, 0.055, 0, 0.026, 0.012, 0.026, 0, 8, () => hex("#3f7f8a"));
        t.tube([0, 0.075, 0], [0, 0.125, 0], 0.026, 0.056, 12, horn); t.tube([0, 0.125, 0], [0, 0.205, 0], 0.056, 0.07, 12, horn); t.cylinder("y", 0, 0.13, 0, 0.061, 0.014, 12, gold); t.cylinder("y", 0, 0.203, 0, 0.074, 0.02, 12, gold, hex("#3a2718"));
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; t.ellipsoid(Math.cos(a) * 0.066, 0.167, Math.sin(a) * 0.066, 0.009, 0.009, 0.009, 0, 6, () => (k % 2 ? hex("#b0392c") : hex("#3f7f8a"))); }
        break;
      }
      case "deep-comb": { // whalebone, its back carved as two beasts, on a scrap of sail
        const bone = hex("#e6dcc0"), line = hex("#8f7f5c"); t.box(-0.11, 0, -0.05, 0.11, 0.012, 0.05, hex("#8f3b30")); t.box(-0.08, 0.075, -0.008, 0.08, 0.13, 0.008, bone); t.box(-0.074, 0.098, -0.0095, 0.074, 0.104, 0.0095, line);
        for (let k = 0; k < 15; k++) { const x = -0.075 + k * 0.0107; t.box(x - 0.003, 0.012, -0.005, x + 0.003, 0.078, 0.005, bone); }
        for (const s of [-1, 1]) { t.tube([s * 0.02, 0.13, 0], [s * 0.065, 0.155, 0], 0.012, 0.01, 6, bone); t.tube([s * 0.065, 0.155, 0], [s * 0.1, 0.14, 0], 0.012, 0.004, 6, bone); t.ellipsoid(s * 0.066, 0.158, 0.008, 0.003, 0.003, 0.004, 0, 5, () => line); }
        break;
      }
      case "gift-light": {
        const wht = hex("#f3efe6");
        t.cylinder("y", 0, 0.015, 0, 0.075, 0.03, 12, hex("#7d8288"));
        for (let k = 0; k < 4; k++) t.tube([0, 0.026 + k * 0.05, 0], [0, 0.08 + k * 0.05, 0], 0.052 - k * 0.006, 0.045 - k * 0.006, 12, k % 2 ? C.red : wht);
        t.cylinder("y", 0, 0.236, 0, 0.045, 0.012, 12, C.iron); t.tube([0, 0.242, 0], [0, 0.285, 0], 0.024, 0.024, 8, glow("#ffd24a")); t.tube([0, 0.279, 0], [0, 0.32, 0], 0.036, 0.004, 10, C.red);
        break;
      }
      case "gift-bell": {
        t.box(-0.1, 0, -0.04, 0.1, 0.02, 0.04, C.oakD); for (const x of [-0.085, 0.085]) t.box(x - 0.01, 0.02, -0.012, x + 0.01, 0.23, 0.012, C.oak);
        t.box(-0.105, 0.23, -0.016, 0.105, 0.25, 0.016, C.oak); t.tube([0, 0.19, 0], [0, 0.23, 0], 0.012, 0.012, 6, C.redD);
        t.tube([0, 0.1, 0], [0, 0.17, 0], 0.056, 0.034, 12, C.brass); t.ellipsoid(0, 0.17, 0, 0.034, 0.022, 0.034, 0, 10, () => C.brass); t.cylinder("y", 0, 0.098, 0, 0.06, 0.012, 12, hex("#e0c070")); t.ellipsoid(0, 0.082, 0, 0.012, 0.016, 0.012, 0, 6, () => C.iron);
        break;
      }
      case "gift-knot": {
        const clay = hex("#efe2c2");
        t.tube([0, 0, 0], [0, 0.05, 0], 0.045, 0.07, 12, clay); t.tube([0, 0.046, 0], [0, 0.124, 0], 0.074, 0.07, 12, C.blue); t.tube([0, 0.118, 0], [0, 0.19, 0], 0.066, 0.032, 12, clay); t.tube([0, 0.19, 0], [0, 0.24, 0], 0.032, 0.044, 12, clay);
        for (const s of [-1, 1]) { t.tube([s * 0.036, 0.215, 0], [s * 0.095, 0.2, 0], 0.009, 0.009, 6, C.brass); t.tube([s * 0.095, 0.2, 0], [s * 0.1, 0.15, 0], 0.009, 0.009, 6, C.brass); t.tube([s * 0.1, 0.15, 0], [s * 0.06, 0.115, 0], 0.009, 0.009, 6, C.brass); }
        break;
      }
      case "vase": {
        t.tube([0, 0, 0], [0, 0.16, 0], 0.07, 0.05, 8, hex("#e8e1d0")); t.tube([0, 0.16, 0], [0, 0.2, 0], 0.035, 0.045, 8, hex("#e8e1d0"));
        for (let k = 0; k < 7; k++) { const a = k * 2.4, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07, y = 0.32 + (k % 3) * 0.04; t.tube([0, 0.18, 0], [x, y, z], 0.005, 0.004, 3, C.leaf); t.ellipsoid(x, y, z, 0.03, 0.02, 0.03, 0, 6, () => (k % 3 === 0 ? hex("#d63a26") : k % 3 === 1 ? hex("#f6f2e4") : hex("#f2d43a"))); }
        break;
      }
      case "bottle-ship": {
        t.box(-0.12, 0, -0.04, 0.12, 0.02, 0.04, C.oakD);
        for (const x of [-0.08, 0.08]) t.box(x - 0.015, 0.02, -0.035, x + 0.015, 0.05, 0.035, C.oakD);
        t.ellipsoid(0, 0.11, 0, 0.13, 0.06, 0.06, 0, 10, () => C.glass, true);
        t.tube([0.13, 0.11, 0], [0.2, 0.11, 0], 0.025, 0.02, 6, C.glass); t.cylinder("x", 0.21, 0.11, 0, 0.022, 0.025, 6, C.cork);
        t.box(-0.07, 0.07, -0.015, 0.07, 0.09, 0.015, hex("#c0452f")); t.box(-0.003, 0.09, -0.003, 0.003, 0.16, 0.003, C.oakD);
        t.quad([0, 0.1, 0], [0, 0.155, 0], [0.05, 0.1, 0], [0.05, 0.1, 0], hex("#f3efe6")); t.quad([0, 0.1, 0], [0.05, 0.1, 0], [0.05, 0.1, 0], [0, 0.155, 0], hex("#f3efe6"));
        break;
      }
      case "sk-trunk": {
        const blue = hex("#3f6d8c"), blueD = hex("#33596f"), red = hex("#b8432f"), y1 = 0.38;
        t.box(-0.45, 0.04, -0.25, 0.45, y1, 0.25, blueD, blue);
        for (const x of [-0.4, 0.4]) for (const z of [-0.2, 0.2]) t.box(x - 0.046, 0, z - 0.046, x + 0.046, 0.05, z + 0.046, C.oakD);
        t.box(-0.48, y1, -0.28, 0.48, y1 + 0.07, 0.28, blueD, blue); t.box(-0.44, y1 + 0.07, -0.24, 0.44, y1 + 0.11, 0.24, blue);
        for (const x of [-0.3, 0.3]) { t.box(x - 0.02, 0.05, 0.25, x + 0.02, y1, 0.262, C.iron); t.box(x - 0.02, y1, 0.28, x + 0.02, y1 + 0.07, 0.292, C.iron); }
        for (const x of [-0.13, 0.13]) { for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; t.ellipsoid(x + Math.cos(a) * 0.035, 0.21 + Math.sin(a) * 0.035, 0.252, 0.026, 0.026, 0.01, 0, 6, () => red); } t.ellipsoid(x, 0.21, 0.26, 0.018, 0.018, 0.008, 0, 6, () => C.ochre); for (const s of [-1, 1]) t.ellipsoid(x + s * 0.05, 0.13, 0.252, 0.035, 0.014, 0.008, 0, 6, () => C.cream); }
        t.box(-0.03, y1 - 0.07, 0.25, 0.03, y1 + 0.02, 0.3, C.brass);
        break;
      }
      case "sk-hanging": {
        const red = hex("#a23f2e"), W = 0.42, H = 0.5;
        t.cylinder("x", 0, H + 0.02, 0.03, 0.018, 2 * W + 0.14, 8, C.oakD); t.box(-W, -H, 0.012, W, H, 0.03, red);
        const at = (x: number, y: number, w: number, h: number, c: RGB) => t.box(x - w, y - h, 0.03, x + w, y + h, 0.036, c);
        for (const y of [-0.42, 0.42]) at(0, y, W, 0.025, C.cream);
        const S = ["1100011", "1110111", "0111110", "0011100", "0111110", "1110111", "1100011"], star = (cx: number, cy: number, p: number, c: RGB) => S.forEach((r, j) => { for (let i = 0; i < 7; ) { if (r[i] === "0") { i++; continue; } let e = i; while (e < 7 && r[e] === "1") e++; t.box(cx + (i - 3.5) * p, cy + (2.5 - j) * p, 0.03, cx + (e - 3.5) * p, cy + (3.5 - j) * p, 0.036, c); i = e; } });
        star(0, 0, 0.066, C.cream); for (const x of [-0.29, 0.29]) for (const y of [-0.31, 0.31]) star(x, y, 0.022, hex("#e0b04a"));
        for (let i = 0; i < 12; i++) t.box(-W + 0.02 + i * 0.07, -H - 0.07, 0.016, -W + 0.035 + i * 0.07, -H, 0.024, C.cream);
        break;
      }
      case "sk-puffin": {
        const black = hex("#2b2c33"), white = hex("#f2eee4"), orange = hex("#e07a2e");
        t.cylinder("y", 0, 0.012, 0, 0.07, 0.024, 10, C.oakD);
        t.ellipsoid(0, 0.11, 0, 0.055, 0.08, 0.06, 0, 9, () => black); t.ellipsoid(0, 0.105, 0.018, 0.043, 0.066, 0.05, 0, 8, () => white);
        t.ellipsoid(0, 0.198, 0.004, 0.04, 0.038, 0.042, 0, 9, () => black); for (const s of [-1, 1]) { t.ellipsoid(s * 0.021, 0.2, 0.018, 0.023, 0.025, 0.026, 0, 7, () => white); t.ellipsoid(s * 0.038, 0.207, 0.032, 0.005, 0.006, 0.006, 0, 5, () => black); t.ellipsoid(s * 0.056, 0.11, -0.006, 0.014, 0.055, 0.034, 0, 6, () => black); t.box(s * 0.024 - 0.016, 0.022, 0.0, s * 0.024 + 0.016, 0.032, 0.05, orange); }
        t.tube([0, 0.194, 0.035], [0, 0.187, 0.085], 0.022, 0.006, 6, orange); t.tube([-0.045, 0.182, 0.066], [0.05, 0.178, 0.066], 0.007, 0.003, 5, hex("#9fb4bd"));
        break;
      }
      case "hf-wheel": {
        const R = 0.3, cy = 0.55, cx = -0.12;
        t.obox([0.05, 0.27, 0], [0.98, -0.18, 0], [0.18, 0.98, 0], [0, 0, 1], [0.36, 0.022, 0.07], C.oak);
        for (const [x, z] of [[-0.25, 0.14], [-0.25, -0.14], [0.36, 0]] as const) t.tube([x, 0, z], [x * 0.85, 0.28, z * 0.4], 0.018, 0.022, 6, C.oakD);
        for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, b = ((k + 1) / 14) * Math.PI * 2; t.tube([cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0], [cx + Math.cos(b) * R, cy + Math.sin(b) * R, 0], 0.022, 0.022, 6, C.oak); if (k % 2) t.tube([cx, cy, 0], [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0], 0.01, 0.012, 5, C.pine); }
        t.cylinder("z", cx, cy, 0, 0.045, 0.1, 8, C.oakD); for (const z of [-0.055, 0.055]) t.tube([cx + 0.05, 0.28, z], [cx, cy, z], 0.016, 0.014, 6, C.oakD);
        t.tube([0.32, 0.22, 0], [0.32, 0.62, 0], 0.016, 0.014, 6, C.oakD); t.cylinder("x", 0.32, 0.6, 0, 0.035, 0.14, 8, C.wool); t.tube([0.36, 0.24, 0.05], [0.38, 0.88, 0.05], 0.012, 0.01, 5, C.oakD); t.ellipsoid(0.38, 0.86, 0.05, 0.065, 0.1, 0.065, 0, 8, () => C.wool);
        break;
      }
      case "hf-sheaf": {
        for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.095, c = Math.cos(a), s = Math.sin(a), z = 0.03 + (i % 3) * 0.014, x = s * 0.4, y = c * 0.36; t.tube([-s * 0.28, -c * 0.3, z], [x, y, z], 0.007, 0.006, 4, C.ochre); t.tube([x, y, z], [x + s * 0.13, y + c * 0.13, z + 0.01], 0.02, 0.005, 5, i % 2 ? hex("#e0b85a") : hex("#c99a3a")); }
        t.box(-0.075, -0.035, 0.014, 0.075, 0.035, 0.085, C.red); for (const s of [-1, 1]) t.obox([s * 0.05, -0.12, 0.09], [0.3 * s, -0.954, 0], [0.954, 0.3 * s, 0], [0, 0, s], [0.1, 0.02, 0.005], C.red);
        const p = (k: number): V3 => { const a = (-220 + k * 26) * (Math.PI / 180); return [Math.cos(a) * 0.085, 0.13 - Math.sin(a) * 0.095 - 0.02, 0.1]; }; for (let k = 0; k < 10; k++) t.tube(p(k), p(k + 1), 0.016, 0.016, 5, C.iron);
        break;
      }
      case "hf-skep": {
        const a = hex("#d9b060"), b = hex("#c0954a"); t.box(-0.12, 0, -0.12, 0.12, 0.018, 0.12, C.oak);
        [0.098, 0.1, 0.097, 0.089, 0.075, 0.053, 0.026].forEach((r, i) => t.ellipsoid(0, 0.035 + i * 0.026, 0, r, 0.018, r, 0, 12, () => (i % 2 ? b : a)));
        t.ellipsoid(0, 0.04, 0.09, 0.022, 0.02, 0.014, 0, 7, () => hex("#3a2c1c")); for (const [x, y, z] of [[0.07, 0.13, 0.08], [-0.05, 0.19, 0.06], [0.03, 0.09, 0.115]] as const) { t.ellipsoid(x, y, z, 0.012, 0.008, 0.008, 0, 6, () => hex("#e8b52c")); t.ellipsoid(x, y + 0.008, z, 0.006, 0.003, 0.012, 0, 5, () => C.cream); }
        break;
      }
      case "vi-cask": {
        const R = [0.2, 0.235, 0.25, 0.235, 0.2]; for (let i = 0; i < 4; i++) { const x = -0.36 + i * 0.18; for (const [r0, r1, c] of [[R[i]!, R[i + 1]!, C.oak]] as const) t.tube([x, 0.32, 0], [x + 0.18, 0.32, 0], r0, r1, 14, c); }
        for (const [x, r] of [[-0.33, 0.21], [-0.14, 0.247], [0.14, 0.247], [0.33, 0.21]] as const) t.cylinder("x", x, 0.32, 0, r + 0.004, 0.03, 14, C.iron);
        for (const x of [-0.24, 0.24]) { t.box(x - 0.04, 0, -0.26, x + 0.04, 0.1, 0.26, C.oakD); for (const s of [-1, 1]) t.box(x - 0.04, 0.1, s * 0.2 - 0.05, x + 0.04, 0.2, s * 0.2 + 0.05, C.oakD); }
        t.cylinder("y", 0, 0.575, 0, 0.03, 0.04, 8, C.cork); t.tube([0.34, 0.2, 0], [0.45, 0.2, 0], 0.016, 0.014, 6, C.brass); t.tube([0.44, 0.2, 0], [0.44, 0.15, 0], 0.012, 0.012, 6, C.brass); t.box(0.42, 0.21, -0.03, 0.436, 0.226, 0.03, C.brass);
        break;
      }
      case "vi-plates": {
        const blue = hex("#2f6ea5"), white = hex("#f4f0e4");
        for (const [x, y, r] of [[-0.34, 0.06, 0.17], [0, -0.08, 0.2], [0.35, 0.09, 0.16]] as const) { t.cylinder("z", x, y, 0.02, r, 0.025, 18, blue); t.cylinder("z", x, y, 0.028, r - 0.025, 0.022, 18, white); }
        const z = 0.039; // a fish, a sun, a flower
        t.ellipsoid(-0.355, 0.06, z, 0.075, 0.035, 0.006, 0, 8, () => blue); t.obox([-0.265, 0.06, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0.012, 0.035, 0.004], blue); t.ellipsoid(-0.4, 0.068, z + 0.005, 0.007, 0.007, 0.003, 0, 5, () => white);
        t.cylinder("z", 0, -0.08, z, 0.06, 0.008, 12, C.ochre); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); t.obox([c * 0.105, -0.08 + s * 0.105, z], [c, s, 0], [-s, c, 0], [0, 0, 1], [0.024, 0.008, 0.003], blue); }
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; t.ellipsoid(0.35 + Math.cos(a) * 0.05, 0.09 + Math.sin(a) * 0.05, z, 0.028, 0.028, 0.005, 0, 7, () => blue); } t.ellipsoid(0.35, 0.09, z + 0.004, 0.024, 0.024, 0.006, 0, 7, () => C.ochre);
        break;
      }
      case "vi-grapes": {
        const blue = hex("#2f6ea5"), g = [hex("#5b2f6b"), hex("#73407f"), hex("#8fae4a")];
        t.tube([0, 0, 0], [0, 0.02, 0], 0.045, 0.04, 10, blue); t.tube([0, 0.02, 0], [0, 0.07, 0], 0.05, 0.115, 12, blue); t.cylinder("y", 0, 0.072, 0, 0.118, 0.01, 12, hex("#f4f0e4"));
        for (let k = 0; k < 24; k++) { const a = k * 2.4, r = 0.088 * Math.sqrt((k + 0.5) / 24), y = 0.088 + (0.088 - r) * 0.55; t.ellipsoid(Math.cos(a) * r, y, Math.sin(a) * r, 0.019, 0.019, 0.019, 0, 6, () => g[k % 7 === 3 ? 2 : k % 2]!); }
        t.tube([0, 0.14, 0], [0.02, 0.185, 0], 0.005, 0.004, 4, C.oakD); t.ellipsoid(0.05, 0.165, 0.01, 0.036, 0.006, 0.027, 0.4, 6, () => C.leafB);
        break;
      }
      case "po-lamp": {
        const br = hex("#a9762f"), brD = hex("#86591f");
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a); t.tube([0, 0.12, 0], [c * 0.17, 0.02, s * 0.17], 0.018, 0.022, 6, brD); }
        t.tube([0, 0.1, 0], [0, 1.15, 0], 0.024, 0.018, 8, br); for (const y of [0.16, 0.62, 1.08]) t.ellipsoid(0, y, 0, 0.038, 0.022, 0.038, 0, 8, () => brD);
        t.tube([0, 1.15, 0], [0, 1.2, 0], 0.05, 0.13, 12, br);
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a); t.tube([c * 0.09, 1.19, s * 0.09], [c * 0.18, 1.215, s * 0.18], 0.032, 0.02, 6, br); t.ellipsoid(c * 0.18, 1.262, s * 0.18, 0.02, 0.042, 0.02, 0, 6, () => glow("#ffb24a")); }
        break;
      }
      case "po-mosaic": {
        // (little stones in rows, a letter a colour: runs of one colour are one tile)
        const K: Record<string, RGB> = { ".": hex("#cfe3e2"), w: hex("#5fa5b5"), W: hex("#2f7488"), d: hex("#3a4f6e"), g: hex("#7d95ab"), o: hex("#d9a640"), e: hex("#f2eee4") };
        const M = ["....................", ".............o......", "..........dd........", ".......ddddddd......", ".....dddddddddd.....", "....dddddddddded....", "...dddggggggddddddd.", "..dddgg....ggggdd...", ".ddd........gg......", "dddd...o............", "d..d......ww....ww..", "ww..www.wwWWwwwwWWww", "WWwwWWWwWWWWWWwWWWWW", "WWWWWWWWWWWWWWWWWWWW"];
        const p = 0.05, W = (20 * p) / 2, H = (M.length * p) / 2; t.box(-W - 0.04, -H - 0.04, 0, W + 0.04, H + 0.04, 0.03, hex("#8a4a30"));
        M.forEach((r, j) => [...r].forEach((ch, i) => { const c = K[ch]!, k = 0.93 + 0.12 * (((i * 7 + j * 13) % 5) / 4); const x0 = -W + i * p + 0.003, x1 = x0 + p - 0.006, y0 = H - (j + 1) * p + 0.003, y1 = y0 + p - 0.006; t.quad([x0, y0, 0.034], [x1, y0, 0.034], [x1, y1, 0.034], [x0, y1, 0.034], [c[0] * k, c[1] * k, c[2] * k]); }));
        break;
      }
      case "po-elephant": {
        const br = hex("#a9762f"), brD = hex("#86591f"), red = C.red;
        t.box(-0.11, 0, -0.06, 0.11, 0.018, 0.06, C.oakD); t.ellipsoid(-0.01, 0.115, 0, 0.082, 0.055, 0.05, 0, 10, () => br);
        for (const x of [-0.055, 0.035]) for (const z of [-0.026, 0.026]) t.tube([x, 0.018, z], [x, 0.1, z], 0.019, 0.021, 7, br);
        t.ellipsoid(0.085, 0.145, 0, 0.04, 0.042, 0.036, 0, 8, () => br); for (const s of [-1, 1]) { t.ellipsoid(0.068, 0.145, s * 0.043, 0.026, 0.036, 0.009, 0, 7, () => brD); t.tube([0.108, 0.122, s * 0.02], [0.142, 0.118, s * 0.024], 0.006, 0.003, 5, C.cream); }
        t.tube([0.115, 0.14, 0], [0.135, 0.09, 0], 0.017, 0.013, 7, br); t.tube([0.135, 0.09, 0], [0.142, 0.045, 0], 0.013, 0.01, 7, br); t.tube([-0.088, 0.13, 0], [-0.1, 0.08, 0], 0.005, 0.004, 4, brD);
        t.box(-0.045, 0.155, -0.045, 0.03, 0.178, 0.045, red); t.box(-0.035, 0.178, -0.03, 0.02, 0.21, 0.03, C.ochre);
        break;
      }
      case "rosette": {
        t.box(-0.05, 0, -0.04, 0.05, 0.012, 0.04, C.oakD);
        t.cylinder("z", 0, 0.13, 0, 0.07, 0.012, 12, hex("#2f5f9a")); t.cylinder("z", 0, 0.13, 0.008, 0.04, 0.012, 10, hex("#f3efe6"));
        for (const s of [-1, 1]) t.obox([s * 0.025, 0.04, 0], [Math.cos(s * 0.25), Math.sin(s * 0.25), 0], [0, 0, 1], [0, 1, 0].map((v, i) => (i === 0 ? -Math.sin(s * 0.25) : i === 1 ? Math.cos(s * 0.25) : v)) as V3, [0.02, 0.006, 0.05], hex("#2f5f9a"));
        break;
      }
      case "wine-cup": case "derby-gold": case "derby-silver": case "derby-bronze": case "winter-gold": case "winter-silver": case "winter-bronze": {
        const big = id.endsWith("gold"), mat = id === "wine-cup" ? hex("#7a3b5c") : id.endsWith("gold") ? hex("#e2b43c") : id.endsWith("silver") ? hex("#cfd4d8") : hex("#b8763e");
        const s = id === "wine-cup" ? 0.7 : big ? 1.25 : 1;
        if (id !== "wine-cup") t.box(-0.07 * s, 0, -0.07 * s, 0.07 * s, 0.05 * s, 0.07 * s, hex("#2f2a26"));
        const y0 = id === "wine-cup" ? 0 : 0.05 * s;
        t.cylinder("y", 0, y0 + 0.01 * s, 0, 0.05 * s, 0.02 * s, 10, mat); t.tube([0, y0 + 0.02 * s, 0], [0, y0 + 0.1 * s, 0], 0.014 * s, 0.012 * s, 6, mat);
        t.tube([0, y0 + 0.1 * s, 0], [0, y0 + 0.2 * s, 0], 0.03 * s, 0.075 * s, 12, mat);
        if (id !== "wine-cup") for (const sx of [-1, 1]) t.tube([sx * 0.05 * s, y0 + 0.18 * s, 0], [sx * 0.11 * s, y0 + 0.13 * s, 0], 0.01 * s, 0.01 * s, 5, mat);
        break;
      }
      case "archery-gold": case "archery-silver": case "archery-bronze": { // (the realm's: an arrow on a stand, point up)
        const gold = id.endsWith("gold"), mat = gold ? hex("#e3e8ec") : id.endsWith("silver") ? hex("#b9c0c6") : hex("#a8794a"), oak = hex("#4a3524"), fl = gold ? hex("#3d6485") : hex("#b04a35"), y0 = 0.05;
        t.box(-0.08, 0, -0.06, 0.08, y0, 0.06, oak); t.tube([0, y0, 0], [0, y0 + 0.3, 0], 0.006, 0.006, 6, mat); t.tube([0, y0 + 0.3, 0], [0, y0 + 0.35, 0], 0.017, 0.001, 4, mat);
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), p: [number, number, number][] = [[x * 0.005, y0 + 0.02, z * 0.005], [x * 0.034, y0 + 0.015, z * 0.034], [x * 0.028, y0 + 0.08, z * 0.028], [x * 0.005, y0 + 0.1, z * 0.005]]; t.tri(p[0]!, p[1]!, p[2]!, fl); t.tri(p[0]!, p[2]!, p[3]!, fl); t.tri(p[2]!, p[1]!, p[0]!, fl); t.tri(p[3]!, p[2]!, p[0]!, fl); }
        break;
      }
      case "hunt-gold": case "hunt-silver": case "hunt-bronze": { // (a hunting horn on a cradle)
        const mat = id.endsWith("gold") ? hex("#e2b43c") : id.endsWith("silver") ? hex("#cfd4d8") : hex("#b8763e"), oak = hex("#4a3524"), horn = hex("#5b4634"), n = 9, at = (k: number): [number, number, number] => { const a = -2.5 + (k / n) * 1.9; return [Math.cos(a) * 0.17 + 0.02, 0.27 + Math.sin(a) * 0.17, 0]; };
        t.box(-0.11, 0, -0.05, 0.11, 0.04, 0.05, oak); for (const x of [-0.05, 0.07]) t.tube([x, 0.04, 0], [x, 0.11, 0], 0.012, 0.01, 6, oak);
        for (let k = 0; k < n; k++) t.tube(at(k), at(k + 1), 0.008 + k * 0.0045, 0.0125 + k * 0.0045, 9, k === 0 || k === 4 || k === n - 1 ? mat : horn);
        break;
      }
      case "lantern": {
        t.box(-0.03, 0, -0.03, 0.03, 0.02, 0.03, C.oakD);
        t.ellipsoid(0, 0.13, 0, 0.08, 0.11, 0.08, 0, 10, (a) => (a < 0.08 || a > 0.92 ? hex("#2b2a29") : glow("#ff7a3c")));
        t.box(-0.004, 0.02, -0.004, 0.004, 0.03, 0.004, hex("#2b2a29"));
        break;
      }
      case "cockle": case "scallop": case "conch": {
        const col = id === "cockle" ? hex("#efe2c2") : id === "scallop" ? hex("#ee9a6a") : hex("#f0c9a8");
        if (id === "conch") { t.ellipsoid(0, 0.05, 0, 0.09, 0.05, 0.05, 0.3, 10, () => col, true); t.cone(-0.07, 0.05, 0.02, 0.035, 0.07, 8, hex("#e8b48a")); t.ellipsoid(0.03, 0.06, 0.04, 0.05, 0.03, 0.02, 0, 8, () => hex("#f6d8c8")); }
        else { const r = id === "cockle" ? 0.05 : 0.065; for (let k = 0; k < 7; k++) { const a = -1 + (k / 6) * 2; t.obox([Math.sin(a) * r * 0.5, 0.012, Math.cos(a) * r * 0.5], [Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)], [r * 0.12, 0.012 + 0.006 * Math.cos(a), r * 0.5], k % 2 ? col : col.map((v) => v * 0.9) as unknown as RGB); } }
        break;
      }
      case "glass-green": case "glass-blue": case "glass-red": {
        const col = id === "glass-green" ? hex("#7fc8a0") : id === "glass-blue" ? hex("#4f7fd8") : hex("#d8504a");
        t.ellipsoid(0, 0.018, 0, 0.04, 0.018, 0.03, 0.5, 8, () => col); t.ellipsoid(0.05, 0.014, 0.02, 0.025, 0.014, 0.02, 1.2, 6, () => col);
        break;
      }
      case "starfish": {
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; t.tube([0, 0.014, 0], [Math.cos(a) * 0.08, 0.008, Math.sin(a) * 0.08], 0.022, 0.006, 5, hex("#e07a42")); }
        break;
      }
      case "oak-sprig": {
        const cap = hex("#7a5a38"), nut = hex("#b8893f"), leaf = hex("#8a7a34"), leafB = hex("#a5722e");
        t.tube([-0.09, 0.012, 0], [0.07, 0.02, 0.01], 0.006, 0.004, 5, C.oakD);
        for (const [x, z, a] of [[-0.03, 0.035, 0.5], [0.03, -0.035, -0.6], [0.075, 0.012, 0.1]] as const) t.ellipsoid(x, 0.014, z, 0.045, 0.004, 0.02, a, 9, (_a, b) => (b % 0.25 > 0.12 ? leaf : leafB));
        for (const [x, z] of [[-0.05, -0.03], [0.005, 0.045]] as const) { t.ellipsoid(x, 0.02, z, 0.024, 0.016, 0.016, 0.3, 8, () => nut); t.ellipsoid(x - 0.016, 0.021, z + 0.004, 0.013, 0.018, 0.018, 0.3, 8, () => cap); }
        break;
      }
      case "pine-cone": {
        const a = hex("#7d5a3c"), b = hex("#5c402b");
        for (let k = 0; k < 6; k++) { const x = -0.05 + k * 0.021, r = [0.022, 0.034, 0.038, 0.034, 0.025, 0.013][k]!; t.tube([x, 0.038, 0], [x + 0.024, 0.038, 0], r, r * 0.55, 9, k % 2 ? a : b); }
        t.cylinder("x", -0.062, 0.038, 0, 0.006, 0.03, 5, C.oakD);
        break;
      }
      case "feather": {
        const pale = hex("#d9c9a8"), bar = hex("#6e5236"), n = 9;
        t.tube([-0.13, 0.012, 0], [0.12, 0.02, 0], 0.004, 0.002, 5, C.cream);
        for (let k = 0; k < n; k++) { const x = -0.07 + k * 0.02, w = 0.026 * Math.sin(((k + 1.2) / (n + 1)) * Math.PI) + 0.006, y = 0.015 + k * 0.0006; for (const s of [-1, 1]) { const p: [number, number, number][] = [[x, y, 0], [x + 0.021, y, 0], [x + 0.034, y + 0.003, s * w], [x + 0.013, y + 0.003, s * w]]; const c = k % 3 === 1 ? bar : pale; t.quad(p[0]!, p[1]!, p[2]!, p[3]!, c); t.quad(p[3]!, p[2]!, p[1]!, p[0]!, c); } }
        break;
      }
      case "toadstool": {
        const red = hex("#c8352a"), white = hex("#f4ecdc");
        for (const [x, z, h, r] of [[0, 0, 0.1, 0.06], [0.075, 0.03, 0.06, 0.038]] as const) {
          t.tube([x, 0, z], [x, h, z], r * 0.28, r * 0.2, 8, white); t.cylinder("y", x, h * 0.72, z, r * 0.4, 0.006, 8, white);
          t.cone(x, h - 0.004, z, r, r * 0.72, 11, red); t.cylinder("y", x, h - 0.006, z, r * 0.98, 0.008, 11, white);
          for (let k = 0; k < 6; k++) { const a = k * 1.05 + x * 9, q = k % 2 ? 0.62 : 0.34; t.ellipsoid(x + Math.cos(a) * r * q, h - 0.004 + r * 0.72 * (1 - q), z + Math.sin(a) * r * q, r * 0.12, r * 0.07, r * 0.12, 0, 5, () => white); }
        }
        break;
      }
      case "antler": {
        const bone = hex("#c9b48c"), tip = hex("#ece0c4"), b: [number, number, number][] = [[-0.2, 0.02, 0.05], [-0.1, 0.03, 0], [0.03, 0.04, -0.015], [0.15, 0.05, 0.03], [0.23, 0.07, 0.09]];
        t.cylinder("x", -0.2, 0.022, 0.05, 0.026, 0.02, 8, hex("#8a7350"));
        for (let k = 0; k < 4; k++) t.tube(b[k]!, b[k + 1]!, 0.019 - k * 0.003, 0.016 - k * 0.003, 7, bone);
        for (const [k, x, y, z] of [[1, -0.13, 0.06, -0.11], [2, 0.05, 0.08, -0.13], [3, 0.2, 0.09, -0.06]] as const) { const p = b[k]!, m: [number, number, number] = [(p[0] + x) / 2, (p[1] + y) / 2, (p[2] + z) / 2]; t.tube(p, m, 0.012, 0.009, 6, bone); t.tube(m, [x, y, z], 0.009, 0.002, 6, tip); }
        break;
      }
      case "flint": {
        const a = hex("#5e6268"), b = hex("#7c8188"), P: [number, number][] = [[0.07, 0], [0.02, 0.028], [-0.035, 0.034], [-0.025, 0.012], [-0.05, 0], [-0.025, -0.012], [-0.035, -0.034], [0.02, -0.028]];
        P.forEach((p, i) => { const q = P[(i + 1) % P.length]!; t.tri([0, 0.016, 0], [q[0], 0.006, q[1]], [p[0], 0.006, p[1]], i % 2 ? a : b); t.tri([0, 0, 0], [p[0], 0.006, p[1]], [q[0], 0.006, q[1]], a); });
        break;
      }
      case "horseshoe": {
        const rust = hex("#6e4a38"), n = 9, at = (k: number): [number, number, number] => { const a = -2.35 + (k * 4.7) / n; return [Math.cos(a) * 0.065, 0.008, Math.sin(a) * 0.055]; };
        for (let k = 0; k < n; k++) { const p = at(k), q = at(k + 1), L = Math.hypot(q[0] - p[0], q[2] - p[2]), u: [number, number, number] = [(q[0] - p[0]) / L, 0, (q[2] - p[2]) / L]; t.obox([(p[0] + q[0]) / 2, 0.008, (p[2] + q[2]) / 2], u, [0, 1, 0], [-u[2], 0, u[0]], [L / 2 + 0.004, 0.007, 0.012], k % 3 === 1 ? C.iron : rust); }
        break;
      }
      case "coin": {
        t.cylinder("y", 0, 0.004, 0, 0.022, 0.008, 12, hex("#c8c8c0")); t.cylinder("y", 0.035, 0.004, 0.01, 0.018, 0.008, 12, hex("#b8b8ae"));
        break;
      }
      case "bottle-note": {
        t.ellipsoid(0, 0.045, 0, 0.11, 0.045, 0.045, 0, 10, () => hex("#9cc4a8"), true); t.tube([0.1, 0.045, 0], [0.17, 0.045, 0], 0.02, 0.016, 6, hex("#9cc4a8"));
        t.cylinder("x", 0.18, 0.045, 0, 0.018, 0.025, 6, C.cork); t.cylinder("x", 0, 0.045, 0, 0.025, 0.12, 8, hex("#efe2c2"));
        break;
      }
    }
    return t.a;
  });
}

/** a model moved into a parent frame: turned by yaw about y, then moved to (x, y, z) (6 floats a vertex) */
export function place(tris: readonly number[], x: number, y: number, z: number, yaw: number, out: number[]) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < tris.length; i += 6) {
    const lx = tris[i]!, lz = tris[i + 2]!;
    out.push(x + lx * c + lz * s, y + tris[i + 1]!, z - lx * s + lz * c, tris[i + 3]!, tris[i + 4]!, tris[i + 5]!);
  }
}

/** the bed, the plank shelf and whatever is in each place, in the house's own frame (6 floats a vertex) */
export function decorTris(tier: number, at: Record<string, string>, turn: Record<string, number> = {}, hide: string | null = null): number[] {
  const out: number[] = [], b = BED[tier] ?? BED[1]!, sh = SHELF[tier] ?? SHELF[1]!;
  place(bedModel(), b.x, b.y, b.z, b.yaw, out);
  const t = new Tris(); // the shelf: a plank on two iron brackets
  t.box(-sh.half, -0.03, 0, sh.half, 0.0, 0.24, C.oak);
  for (const x of [-sh.half * 0.7, sh.half * 0.7]) { t.box(x - 0.015, -0.2, 0, x + 0.015, -0.03, 0.02, C.iron); t.box(x - 0.015, -0.05, 0.02, x + 0.015, -0.03, 0.2, C.iron); }
  place(t.a, sh.x, sh.y, sh.z, sh.yaw, out);
  for (const s of slots(tier)) {
    const id = at[s.id]; if (!id || s.id === hide) continue;
    const m = decorModel(id, s.w ?? 1.4); if (!m.length) continue;
    place(m, s.x, s.y, s.z, s.yaw + (turns(s.kind) ? turn[s.id] ?? 0 : 0), out);
  }
  return out;
}

/** a house tier's bed in its own frame: where the hips go lying in it and the box it fills (for the walls) */
export function bedSpot(tier: number) {
  const b = BED[tier] ?? BED[1]!, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  const hx = Math.abs(c) * BED_L / 2 + Math.abs(s) * BED_W / 2, hz = Math.abs(s) * BED_L / 2 + Math.abs(c) * BED_W / 2;
  return { ...b, head: [c, -s] as [number, number], box: [b.x - hx, b.y - 0.2, b.z - hz, b.x + hx, b.y + MATTRESS - 0.06, b.z + hz] as [number, number, number, number, number, number] };
}

/** things on the floor and on the table or shelf can be turned in build mode (game/build.ts); a wall's things hang flat */
export const turns = (k: SlotKind) => k !== "wall";
/** what you own: counts by id (a mounted fish: "fish:Name@cm"); what is in each place; how far each place's thing is
 * turned (radians, only when turned: older saves have no `turn`) */
export type DecorSave = { own: Record<string, number>; at: Record<string, string>; turn?: Record<string, number> };
export class Decor {
  own: Record<string, number> = {};
  at: Record<string, string> = {};
  turn: Record<string, number> = {};
  load(s: Partial<DecorSave> | undefined) {
    if (!s) return;
    if (s.own && typeof s.own === "object") for (const [k, n] of Object.entries(s.own)) if (typeof n === "number" && n > 0) this.own[k] = n;
    if (s.at && typeof s.at === "object") for (const [k, v] of Object.entries(s.at)) if (typeof v === "string") this.at[k] = v;
    if (s.turn && typeof s.turn === "object") for (const [k, v] of Object.entries(s.turn)) if (typeof v === "number" && isFinite(v) && v) this.turn[k] = v;
  }
  save(): DecorSave {
    const turn = Object.fromEntries(Object.entries(this.turn).filter(([k, v]) => v && this.at[k]));
    return { own: { ...this.own }, at: { ...this.at }, ...(Object.keys(turn).length ? { turn } : {}) };
  }
  has(id: string) { return (this.own[id] ?? 0) > 0; }
  give(id: string, n = 1) { this.own[id] = (this.own[id] ?? 0) + n; }
  /** how many of a thing are put up somewhere (other than in `except`) */
  placed(id: string, except?: string) { return Object.entries(this.at).filter(([k, v]) => v === id && k !== except).length; }
  /** how many are left to put somewhere */
  free(id: string, except?: string) { return (this.own[id] ?? 0) - this.placed(id, except); }
  /** the owned things that go in a slot, with how many are free */
  choices(kind: SlotKind, slot: string) {
    return Object.keys(this.own).filter((id) => itemOf(id)?.slot === kind && this.free(id, slot) > 0);
  }
  /** a mounted fish you own for this species (any size) */
  mountOf(name: string) { return Object.keys(this.own).find((k) => k.startsWith(`fish:${name}@`)) ?? null; }
}
/** the item behind an owned id (a mount's size dropped) */
export const itemOf = (id: string) => decorOf(id);
