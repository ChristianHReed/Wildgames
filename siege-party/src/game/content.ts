export const TILE = 32;
export const SIZE = { minW: 32, maxW: 256, minH: 48, maxH: 384, w: 64, h: 96 };

/** Current map size in tiles. Change it only through setSize, then load a map of that size. */
export let COLS = SIZE.w;
export let ROWS = SIZE.h;

/** Keeps a size even (the two halves must match) and inside the limits. */
export function fitSize(w: number, h: number) {
  const fit = (v: number, lo: number, hi: number, or: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v / 2) * 2)) : or);
  return { w: fit(w, SIZE.minW, SIZE.maxW, SIZE.w), h: fit(h, SIZE.minH, SIZE.maxH, SIZE.h) };
}

export function setSize(w: number, h: number) {
  const s = fitSize(w, h);
  COLS = s.w;
  ROWS = s.h;
}

export const MAX_SEATS = 10;

/** Seats 1, 2, 4, 6 and 8 start at the top of the map; 0, 3, 5, 7 and 9 at the bottom. Seats 0 and 2 start on the left (with four). */
export const isNorth = (p: number) => p === 1 || p === 2 || p === 4 || p === 6 || p === 8;
export const isLeft = (p: number) => p === 0 || p === 2;
export const SEATS = [
  { name: "Blue", main: "#2f9fb0", dark: "#17606c", light: "#8fe0ea" },
  { name: "Red", main: "#d4503f", dark: "#852c21", light: "#ffab9c" },
  { name: "Green", main: "#5aa83c", dark: "#33671f", light: "#b4ee94" },
  { name: "Gold", main: "#d29a1e", dark: "#855d0a", light: "#ffdc82" },
  { name: "Purple", main: "#9a5fd0", dark: "#5c3485", light: "#d9b8f7" },
  { name: "Orange", main: "#e8792b", dark: "#8f4512", light: "#ffc08f" },
  { name: "Pink", main: "#d95f9f", dark: "#863661", light: "#ffb6da" },
  { name: "Navy", main: "#4060cc", dark: "#22357a", light: "#a9bcff" },
  { name: "Silver", main: "#9aa6b2", dark: "#58626c", light: "#e2e9f0" },
  { name: "Coal", main: "#4b4b55", dark: "#25252b", light: "#a3a3b0" },
] as const;

/** The four peoples a player can choose between. Each has its own look and strengths. */
export const STYLES = [
  { name: "Forest Folk", bonus: "chop wood 20% faster · ships cost 20% less" },
  { name: "Stone Holds", bonus: "buildings 20% tougher · mine stone 25% faster" },
  { name: "Horse Clans", bonus: "Folk and Riders 12% faster · Riders cost 20% less" },
  { name: "Sun Harbor", bonus: "farm and fish 20% faster · mine gold 15% faster" },
] as const;
export const STYLE = { forest: 0, stone: 1, horse: 2, sun: 3 } as const;

export const LEVELS = ["Easy", "Normal", "Hard"] as const;
/** how many places each unit takes on a transport (everyone else takes one) */
export const HOLD = 10;
export const berth = (k: string) => (k === "ram" ? 3 : 1);

export const UNIT_KINDS = ["villager", "militia", "archer", "rider", "ram", "fisher", "transport", "galley", "bombard"] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];

export const BUILD_KINDS = ["town", "house", "farm", "barracks", "range", "tower", "palisade", "wall", "gate", "store", "stable", "workshop", "smithy", "dock", "manor", "market", "castle", "bridge", "mine"] as const;
export type BuildingKind = (typeof BUILD_KINDS)[number];

export type Res = "food" | "wood" | "gold" | "stone";
export type Cost = Partial<Record<Res, number>>;

export type UnitSpec = {
  name: string;
  cost: Cost;
  train: number;
  hp: number;
  speed: number;
  dmg: number;
  range: number;
  cd: number;
  vision: number;
  siege: number;
  carry: number;
  /** the age needed to train it: 1 Village, 2 Town, 3 Castle */
  age: number;
  /** moves on water only */
  naval?: boolean;
};

export type BuildSpec = {
  name: string;
  cost: Cost;
  build: number;
  hp: number;
  w: number;
  h: number;
  /** Folk it houses */
  pop: number;
  /** soldiers it houses */
  room?: number;
  vision: number;
  attack?: { dmg: number; range: number; cd: number };
  trains?: UnitKind[];
  place?: boolean;
  need?: BuildingKind;
  wall?: boolean;
  age: number;
  /** must touch water */
  shore?: boolean;
  /** built over narrow water, joined to the shore or to more bridge */
  bridge?: boolean;
};

export const AGES = ["", "Village", "Town", "Castle"] as const;

/** Soldiers and warships live in barracks; everyone else (Folk and their boats) in homes. */
export const soldier = (k: UnitKind) => k === "militia" || k === "archer" || k === "rider" || k === "ram" || k === "galley" || k === "bombard";

/** A Hall or a Castle: where Folk are made and anything can be dropped off. Losing every one loses the game. */
export const central = (k: BuildingKind) => k === "town" || k === "castle";

/**
 * Who beats whom. Damage is multiplied when the attacker (outer key) hits the target (inner key);
 * anything not listed hits for its normal damage. Levies' spears stop Riders, Archers thin out Levies,
 * Riders run Archers down, arrows barely scratch a Ram and anyone with a blade can hack one apart.
 */
export const VS: Partial<Record<UnitKind | BuildingKind, Partial<Record<UnitKind, number>>>> = {
  militia: { rider: 1.5, ram: 1.6 },
  archer: { militia: 1.9, rider: 0.8, ram: 0.25 },
  rider: { archer: 1.8, ram: 1.4, bombard: 1, villager: 1 },
  villager: { ram: 1.5 },
  galley: { ram: 0.25 },
  town: { ram: 0.35 },
  castle: { ram: 0.35 },
  tower: { ram: 0.35 },
};

export function vs(attacker: UnitKind | BuildingKind, target: UnitKind) {
  return VS[attacker]?.[target] ?? 1;
}

/**
 * Defences are built to be hard to hack at: soldiers, archers, Folk, warships and towers only do
 * this share of their damage to them. Rams and bombard ships are made for it and do it all.
 */
export const TOUGH: Partial<Record<BuildingKind, number>> = { palisade: 0.3, wall: 0.3, gate: 0.3, tower: 0.4, castle: 0.4, bridge: 0.4 };
/** How far out from the shore a bridge can reach: so a bridge spans water up to twice this wide. */
export const BRIDGE_REACH = 3;
export const SIEGE: readonly (UnitKind | BuildingKind)[] = ["ram", "bombard"];

export function tough(attacker: UnitKind | BuildingKind, target: BuildingKind) {
  return SIEGE.includes(attacker) ? 1 : TOUGH[target] ?? 1;
}

/**
 * Shelter in a siege: who each building takes in, and how many. Those inside are safe, and every
 * Folk or archer inside adds an arrow to the building's shots (Folk a light one, archers their own).
 * A Tower shoots only with archers in it. Cottages and Manors (last) only hide Folk, who go there
 * once the Halls and Castles nearby are full.
 */
export const SHELTER: Partial<Record<BuildingKind, { room: number; takes: readonly UnitKind[]; last?: boolean }>> = {
  town: { room: 10, takes: ["villager", "archer"] },
  castle: { room: 20, takes: ["villager", "archer", "militia"] },
  tower: { room: 5, takes: ["archer"] },
  house: { room: 5, takes: ["villager"], last: true },
  manor: { room: 12, takes: ["villager"], last: true },
};

/**
 * Ships that need people aboard to sail and work: how many, and who. Fishing boats need a villager
 * aboard; warships need soldiers. Without a full crew a ship lies where it is.
 */
export const CREW: Partial<Record<UnitKind, { need: number; takes: readonly UnitKind[] }>> = {
  fisher: { need: 1, takes: ["villager"] },
  galley: { need: 2, takes: ["militia", "archer"] },
  bombard: { need: 3, takes: ["militia", "archer"] },
};
/** the arrow each Folk inside adds */
export const FOLK_ARROW = 4;

/** How far apart Halls must stand (the gap between them, in tiles), so a new one opens new ground. */
export const HALL_GAP = 10;

/** How far, in tiles, a double tap reaches for more of the same kind. A third tap picks them all. */
export const NEAR_PICK = 5;

/** One line for each soldier: what it is good against and what to fear. */
export const ROLE: Partial<Record<UnitKind, string>> = {
  militia: "strong against Riders and Rams, weak to Archers",
  archer: "strong against Levies, weak to Riders",
  rider: "fast; strong against Archers, weak to Levies",
  ram: "breaks buildings and shrugs off arrows; weak to Levies and Riders",
  galley: "fights ships and the shore",
  bombard: "smashes buildings from far off",
};

/**
 * Repairs are not free: putting back a building's full health costs this share of what it cost to
 * build (the Hall counts as 250 wood and 100 stone). The first worker mends REPAIR_RATE health a
 * second and each extra worker adds half as much again, up to REPAIR_CREW workers.
 */
export const REPAIR_SHARE = 0.5;
export const REPAIR_RATE = 10;
export const REPAIR_CREW = 4;
export const HALL_WORTH: Cost = { wood: 250, stone: 100 };

/** Nothing can be built this close (in tiles) to a rival's Hall or Castle, so no towers on their doorstep. */
export const NO_BUILD = 8;

/** what can be bought and sold at a market, for gold */
export const GOODS = ["food", "wood", "stone"] as const;
export type Good = (typeof GOODS)[number];
/** gold for 100 of a good, before the market's cut, at the start */
export const BASE_PRICE = 100;

export type TechSpec = {
  name: string;
  effect: string;
  cost: Cost;
  time: number;
  /** the building that researches it */
  at: BuildingKind;
  /** the age needed before it can be researched */
  age: number;
  /** an earlier upgrade that must come first */
  after?: TechKind;
  /** at least one of these must be finished */
  needs?: BuildingKind[];
};

export type TechKind =
  | "age2" | "age3"
  | "tools" | "cart"
  | "blades" | "blades2" | "armor" | "armor2"
  | "swords" | "longbow" | "lances"
  | "nets" | "hulls" | "fireshot"
  | "picks" | "shoring" | "winch";

export const TECHS: Record<TechKind, TechSpec> = {
  age2: { name: "Town age", effect: "unlocks archers, riders, galleys, stone walls", cost: { food: 300, wood: 100 }, time: 35, at: "town", age: 1, needs: ["barracks", "dock"] },
  age3: { name: "Castle age", effect: "unlocks rams, bombard ships, top upgrades", cost: { food: 450, gold: 200 }, time: 50, at: "town", age: 2, after: "age2", needs: ["smithy"] },
  tools: { name: "Tools", effect: "+30% gathering", cost: { food: 80, wood: 120 }, time: 25, at: "store", age: 1 },
  cart: { name: "Handcart", effect: "folk carry +5, walk faster", cost: { food: 120, wood: 150 }, time: 30, at: "store", age: 2, after: "tools" },
  blades: { name: "Blades", effect: "soldiers +20% attack", cost: { food: 100, gold: 80 }, time: 30, at: "smithy", age: 2 },
  blades2: { name: "Blades II", effect: "soldiers +20% more attack", cost: { food: 200, gold: 150 }, time: 40, at: "smithy", age: 3, after: "blades" },
  armor: { name: "Armor", effect: "soldiers take 20% less", cost: { food: 100, gold: 80 }, time: 30, at: "smithy", age: 2 },
  armor2: { name: "Armor II", effect: "soldiers take 20% less again", cost: { food: 200, gold: 150 }, time: 40, at: "smithy", age: 3, after: "armor" },
  swords: { name: "Swordsmen", effect: "levies +30 health, +3 attack", cost: { food: 150, gold: 100 }, time: 30, at: "barracks", age: 2 },
  longbow: { name: "Longbows", effect: "archers +1 reach, +2 attack", cost: { wood: 180, gold: 120 }, time: 35, at: "range", age: 3 },
  lances: { name: "Lancers", effect: "riders +40 health, +2 attack", cost: { food: 220, gold: 120 }, time: 35, at: "stable", age: 3 },
  nets: { name: "Big nets", effect: "boats fish 40% faster, carry +8", cost: { wood: 100, food: 50 }, time: 20, at: "dock", age: 1 },
  hulls: { name: "Oak hulls", effect: "ships +30% health", cost: { wood: 200, food: 100 }, time: 30, at: "dock", age: 2 },
  fireshot: { name: "Fire shot", effect: "warships +30% attack", cost: { wood: 150, gold: 150 }, time: 35, at: "dock", age: 3 },
  // a mine starts slow: each of these makes its miners dig faster
  picks: { name: "Iron picks", effect: "mines +40%", cost: { food: 100, wood: 120 }, time: 25, at: "mine", age: 2 },
  shoring: { name: "Shoring", effect: "mines +40% more", cost: { wood: 200, gold: 100 }, time: 35, at: "mine", age: 3, after: "picks" },
  winch: { name: "Winch", effect: "mines +40% more", cost: { wood: 250, gold: 200 }, time: 45, at: "mine", age: 3, after: "shoring" },
};

export const UNITS: Record<UnitKind, UnitSpec> = {
  villager: {
    name: "Folk",
    cost: { food: 50 },
    train: 9,
    hp: 40,
    speed: 2.2,
    dmg: 3,
    range: 0.42,
    cd: 1.05,
    vision: 4.6,
    siege: 1,
    carry: 10,
    age: 1,
  },
  militia: {
    name: "Levy",
    cost: { food: 60, gold: 20 },
    train: 11,
    hp: 85,
    speed: 1.95,
    dmg: 8,
    range: 0.48,
    cd: 0.95,
    vision: 5.4,
    siege: 0.9,
    carry: 0,
    age: 1,
  },
  archer: {
    name: "Archer",
    cost: { wood: 30, gold: 40 },
    train: 13,
    hp: 60,
    speed: 1.85,
    dmg: 8,
    range: 4.35,
    cd: 1.15,
    vision: 6.4,
    siege: 0.7,
    carry: 0,
    age: 2,
  },
  rider: {
    name: "Rider",
    cost: { food: 80, gold: 40 },
    train: 14,
    hp: 130,
    speed: 3.5,
    dmg: 10,
    range: 0.55,
    cd: 1.0,
    vision: 6.5,
    siege: 0.8,
    carry: 0,
    age: 2,
  },
  ram: {
    name: "Ram",
    cost: { wood: 160, gold: 60 },
    train: 20,
    hp: 300,
    speed: 1.25,
    dmg: 9,
    range: 0.7,
    cd: 2.0,
    vision: 4,
    siege: 9,
    carry: 0,
    age: 3,
  },
  fisher: { name: "Fishing boat", cost: { wood: 70 }, train: 10, hp: 80, speed: 2.3, dmg: 0, range: 0.5, cd: 1, vision: 5, siege: 0, carry: 15, age: 1, naval: true },
  transport: { name: "Transport", cost: { wood: 120 }, train: 14, hp: 240, speed: 2.5, dmg: 0, range: 0.5, cd: 1, vision: 5.5, siege: 0, carry: 0, age: 1, naval: true },
  galley: { name: "Galley", cost: { wood: 100, gold: 40 }, train: 14, hp: 180, speed: 2.6, dmg: 9, range: 4.5, cd: 1.2, vision: 6.8, siege: 0.7, carry: 0, age: 2, naval: true },
  bombard: { name: "Bombard ship", cost: { wood: 160, gold: 110 }, train: 22, hp: 220, speed: 1.7, dmg: 13, range: 6, cd: 2.8, vision: 6.8, siege: 5.5, carry: 0, age: 3, naval: true },
};

export const BUILDINGS: Record<BuildingKind, BuildSpec> = {
  // every kingdom starts with a Hall, ready built; from the Town age Folk can raise more
  town: {
    age: 2,
    name: "Hall",
    cost: { wood: 275, stone: 100 },
    build: 60,
    place: true,
    hp: 2600,
    w: 3,
    h: 3,
    pop: 5,
    vision: 8,
    // sturdy enough to see off an early raid of a few soldiers on its own
    attack: { dmg: 10, range: 5.1, cd: 0.9 },
    trains: ["villager"],
  },
  house: {
    age: 1,
    name: "Cottage",
    cost: { wood: 50 },
    build: 8,
    hp: 420,
    w: 2,
    h: 2,
    pop: 5,
    vision: 4,
    place: true,
  },
  farm: {
    age: 1,
    name: "Field",
    cost: { wood: 60 },
    build: 9,
    hp: 260,
    w: 2,
    h: 2,
    pop: 0,
    vision: 3.5,
    place: true,
  },
  barracks: {
    age: 1,
    name: "Barracks",
    cost: { wood: 170 },
    build: 18,
    hp: 980,
    w: 3,
    h: 2,
    pop: 0,
    room: 10,
    vision: 5,
    place: true,
    trains: ["militia"],
  },
  range: {
    age: 2,
    name: "Range",
    cost: { wood: 150 },
    build: 18,
    hp: 860,
    w: 3,
    h: 2,
    pop: 0,
    vision: 5,
    place: true,
    need: "barracks",
    trains: ["archer"],
  },
  tower: {
    age: 2,
    name: "Tower",
    cost: { wood: 80, stone: 80 },
    build: 20,
    hp: 1000,
    w: 2,
    h: 2,
    pop: 0,
    vision: 6.2,
    place: true,
    attack: { dmg: 12, range: 4.7, cd: 0.88 },
  },
  palisade: {
    age: 1,
    name: "Palisade",
    cost: { wood: 6 },
    build: 3,
    hp: 450,
    w: 1,
    h: 1,
    pop: 0,
    vision: 2.5,
    place: true,
    wall: true,
  },
  wall: {
    age: 2,
    name: "Stone wall",
    cost: { stone: 8 },
    build: 5,
    hp: 1500,
    w: 1,
    h: 1,
    pop: 0,
    vision: 2.5,
    place: true,
    wall: true,
  },
  gate: {
    age: 1,
    name: "Gate",
    cost: { wood: 30 },
    build: 7,
    hp: 1100,
    w: 1,
    h: 1,
    pop: 0,
    vision: 3,
    place: true,
    wall: true,
  },
  store: {
    age: 1,
    name: "Storehouse",
    cost: { wood: 80 },
    build: 10,
    hp: 500,
    w: 2,
    h: 2,
    pop: 0,
    vision: 5,
    place: true,
  },
  stable: {
    age: 2,
    name: "Stable",
    cost: { wood: 180 },
    build: 20,
    hp: 860,
    w: 3,
    h: 2,
    pop: 0,
    vision: 5,
    place: true,
    need: "barracks",
    trains: ["rider"],
  },
  workshop: {
    age: 3,
    name: "Workshop",
    cost: { wood: 200, stone: 50 },
    build: 22,
    hp: 900,
    w: 3,
    h: 2,
    pop: 0,
    vision: 5,
    place: true,
    need: "barracks",
    trains: ["ram"],
  },
  smithy: {
    age: 2,
    name: "Smithy",
    cost: { wood: 120 },
    build: 15,
    hp: 620,
    w: 2,
    h: 2,
    pop: 0,
    vision: 4,
    place: true,
  },
  /** buy and sell food, wood and stone for gold */
  market: { age: 3, name: "Market", cost: { wood: 175, gold: 50 }, build: 30, hp: 1200, w: 3, h: 3, pop: 0, vision: 5, place: true },
  /** a fortress that does everything a Hall does, and more */
  castle: {
    age: 3, name: "Castle", cost: { stone: 450, wood: 200 }, build: 60, hp: 4800, w: 4, h: 4, pop: 10, room: 10, vision: 10, place: true,
    attack: { dmg: 14, range: 6.5, cd: 0.9 }, trains: ["villager", "militia", "archer", "rider"],
  },
  /** not built from scratch: a cottage is enlarged into one */
  manor: { age: 2, name: "Manor", cost: { wood: 120, stone: 80 }, build: 20, hp: 780, w: 2, h: 2, pop: 12, vision: 4 },
  bridge: { age: 1, name: "Bridge", cost: { wood: 25 }, build: 6, hp: 700, w: 1, h: 1, pop: 0, vision: 2.5, place: true, bridge: true },
  /** dug into a gold vein or a stone seam at the foot of a mountain: it never runs out, but is slow until improved */
  mine: { age: 2, name: "Mine", cost: { wood: 175 }, build: 35, hp: 900, w: 2, h: 2, pop: 0, vision: 4, place: true },
  dock: { age: 1, name: "Dock", cost: { wood: 120 }, build: 14, hp: 650, w: 2, h: 2, pop: 0, vision: 6, place: true, shore: true, trains: ["fisher", "transport", "galley", "bombard"] },
};

export const BUILD_MENU: { name: string; hint: string; kinds: BuildingKind[] }[] = [
  { name: "Town", hint: "homes, food, mines, upgrades", kinds: ["house", "farm", "store", "dock", "smithy", "mine"] },
  { name: "Military", hint: "train an army", kinds: ["barracks", "range", "stable", "workshop"] },
  { name: "Defence", hint: "walls, gates, towers, bridges", kinds: ["palisade", "wall", "gate", "tower", "bridge"] },
  { name: "Expand", hint: "another Hall, market, castle", kinds: ["town", "market", "castle"] },
];

export const GATHER: Record<"wood" | "food" | "gold" | "stone", number> = {
  wood: 6.5,
  food: 7.5,
  gold: 5.5,
  stone: 5.5,
};

export const FARM_RATE = 4.6;
/** a mine's miners, as a share of gathering from a pile (before its upgrades: each adds 40%) */
export const MINE_RATE = 0.45;
export const MINE_TECHS = ["picks", "shoring", "winch"] as const;

/**
 * What keeping people costs, each day, paid at dawn: Folk eat, soldiers eat and are paid, and
 * machines and warships need gold to keep up. Whoever cannot be paid for goes hungry and loses
 * a quarter of their health.
 */
export const UPKEEP: Record<UnitKind, { food: number; gold: number }> = {
  villager: { food: 2, gold: 0 },
  militia: { food: 3, gold: 1 },
  archer: { food: 3, gold: 1 },
  rider: { food: 4, gold: 2 },
  ram: { food: 0, gold: 2 },
  fisher: { food: 0, gold: 0 },
  transport: { food: 0, gold: 0 },
  galley: { food: 0, gold: 2 },
  bombard: { food: 0, gold: 3 },
};

/**
 * The market: it holds a stock of each good and its price follows that stock. Selling adds to
 * it and buying takes from it, so each sale fetches less than the last and each purchase costs
 * more; the stock drifts back to what the market wants over about a day. Food is dearer when
 * crops are poor (winter) and cheaper when they are good (summer).
 */
export const MARKET_HOLD = 1000;
/** how sharply price answers stock: (wanted / held) to this power */
export const MARKET_BITE = 1.5;
/** the market's cut: what a sale fetches and a purchase costs, against the going price */
export const MARKET_CUT = { sell: 0.85, buy: 1.15 };
export const FISH_RATE = 6;

/**
 * How much of each good a kingdom's stores keep, building by building (only once built). A Hall
 * holds enough for the next age, and more with each age; a Castle holds a great deal; every
 * Storehouse adds some. What is gathered beyond that has nowhere to go: Folk wait with it.
 */
export const HALL_KEEPS = [0, 400, 650, 900];
export const KEEPS: Partial<Record<BuildingKind, number>> = { castle: 1500, store: 250 };
export const keeps = (kind: BuildingKind, age: number) => (kind === "town" ? HALL_KEEPS[Math.max(1, Math.min(3, age))]! : (KEEPS[kind] ?? 0));

/**
 * A Storehouse can be enlarged three times, each step keeping more of every good. Like a Cottage
 * becoming a Manor, each step takes a while and needs its age.
 */
export const STORE_STEPS: { name: string; keeps: number; cost: Cost; time: number; age: number }[] = [
  { name: "Large storehouse", keeps: 500, cost: { wood: 90 }, time: 15, age: 1 },
  { name: "Warehouse", keeps: 800, cost: { wood: 140, stone: 60 }, time: 20, age: 2 },
  { name: "Great warehouse", keeps: 1200, cost: { wood: 200, stone: 120 }, time: 25, age: 3 },
];
/** what a Storehouse keeps, enlarged `level` times */
export const storeKeeps = (level = 0) => (level > 0 ? STORE_STEPS[Math.min(level, STORE_STEPS.length) - 1]!.keeps : KEEPS.store!);
/** a Storehouse's name, enlarged `level` times */
export const storeName = (level = 0) => (level > 0 ? STORE_STEPS[Math.min(level, STORE_STEPS.length) - 1]!.name : BUILDINGS.store.name);

export const START_RES: Record<Res, number> = {
  food: 200,
  wood: 220,
  gold: 80,
  stone: 60,
};

export function costLabel(cost: Cost): string {
  const bits: string[] = [];
  if (cost.food) bits.push(`${cost.food}f`);
  if (cost.wood) bits.push(`${cost.wood}w`);
  if (cost.gold) bits.push(`${cost.gold}g`);
  if (cost.stone) bits.push(`${cost.stone}s`);
  return bits.join(" ") || "—";
}

export function canAfford(stock: Record<Res, number>, cost: Cost): boolean {
  return (Object.keys(cost) as Res[]).every((k) => stock[k] >= (cost[k] ?? 0));
}

export function pay(stock: Record<Res, number>, cost: Cost) {
  (Object.keys(cost) as Res[]).forEach((k) => {
    stock[k] -= cost[k] ?? 0;
  });
}

export function refund(stock: Record<Res, number>, cost: Cost) {
  (Object.keys(cost) as Res[]).forEach((k) => {
    stock[k] += cost[k] ?? 0;
  });
}
