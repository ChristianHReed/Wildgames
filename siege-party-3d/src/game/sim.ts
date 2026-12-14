import { aiAnswer, aiThink, LEVEL } from "./ai";
import {
  BUILDINGS,
  COLS,
  FARM_RATE,
  FISH_RATE,
  AGES,
  TECHS,
  type TechKind,
  GATHER,
  ROWS,
  START_RES,
  STORE_STEPS,
  SHELTER,
  CREW,
  FOLK_ARROW,
  keeps,
  storeKeeps,
  storeName,
  UNITS,
  canAfford,
  pay,
  type BuildingKind,
  type Res,
  type UnitKind,
  SEATS,
  isNorth,
  HOLD,
  MAX_SEATS,
  STYLE,
  berth,
  central,
  soldier,
  GOODS,
  BASE_PRICE,
  MARKET_HOLD,
  MARKET_BITE,
  MARKET_CUT,
  MINE_RATE,
  MINE_TECHS,
  UPKEEP,
  type Good,
  type Cost,
  vs,
  ROLE,
  tough,
  NEAR_PICK,
  REPAIR_SHARE,
  REPAIR_RATE,
  REPAIR_CREW,
  HALL_WORTH,
  HALL_GAP,
  NO_BUILD,
  BRIDGE_REACH,
} from "./content";
import { BASES, GRID, GROUND, assertMap, groundAt, nodeSpawns, terrainAt, tileChar, topHalf } from "./map";
import { findPath } from "./path";
import { BEASTS, DAY, animalById, cropYield, dayNumber, daylight, freshSky, hurtAnimal, nearestBeast, prey, spawnWild, stepWild, type Animal, type AnimalKind, type Sky, type WildPlan } from "./wild";

export type PlayerId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export const IDS: readonly PlayerId[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
/** one slot per seat */
export type Seats<T> = [T, T, T, T, T, T, T, T, T, T];
export const seats = <T>(make: (p: PlayerId) => T): Seats<T> => IDS.map(make) as Seats<T>;
/** duel: one shared screen. solo: you against computers. online: each person on their own device. */
export type Mode = "duel" | "solo" | "online";
/**
 * partners: for each extra seat after the kingdoms, the kingdom it helps run (co-op).
 * reveal: 0 the map is explored as you go, 1 the whole map is shown from the start (armies
 * only seen near your own people), 2 everything is in sight all game.
 */
export type Setup = { ai?: boolean[]; styles?: number[]; level?: number; partners?: number[]; reveal?: number };
export type Phase = "menu" | "play" | "pause" | "end";

/** what can be attacked: people, buildings and wild animals */
export type Target = "unit" | "building" | "animal";

export type Order =
  | { t: "idle" }
  | { t: "move"; x: number; y: number; hunt: boolean }
  | { t: "gather"; node: number }
  | { t: "drop"; node: number }
  | { t: "build"; id: number }
  /** walk to a transport and get on; x, y is where to wait for it */
  | { t: "board"; id: number; x: number; y: number }
  /** a transport sailing to the water at x, y to set people down near lx, ly (or any ship its crew) */
  | { t: "unload"; x: number; y: number; lx: number; ly: number; crew?: boolean }
  /** walk to a ship and go aboard as its crew */
  | { t: "crew"; id: number }
  /** go into a Hall, Castle or Tower and stay there, safe */
  | { t: "shelter"; id: number }
  /** archers: climb onto a stone wall and walk along it to x, y */
  | { t: "wall"; x: number; y: number }
  | {
      t: "attack";
      kind: Target;
      id: number;
      resume: { x: number; y: number; hunt: boolean } | null;
      /** order to return to once a wall in the way is down */
      after?: Order;
    };

export type Unit = {
  id: number;
  owner: PlayerId;
  kind: UnitKind;
  x: number;
  y: number;
  hp: number;
  order: Order;
  path: { x: number; y: number }[];
  goalKey: string;
  repath: number;
  carry: number;
  carryType: Res | null;
  cd: number;
  flash: number;
  anim: number;
  fx: number;
  fy: number;
  stuck: number;
  /** who is riding on this transport */
  cargo?: Unit[];
  /** who sails this ship: without its full crew it cannot move, fish or fight */
  crew?: Unit[];
  aboard?: boolean;
  /** who last hurt it, and when */
  hitBy?: Hit;
  /** the time of the last blow it has already answered */
  answered?: number;
  /** a sentry runs to defend buildings and people near its post that come under attack */
  sentry?: boolean;
  post?: { x: number; y: number };
  /** a sentry's route, walked there and back; `leg` is the point it is making for, `back` the way */
  route?: { x: number; y: number }[];
  leg?: number;
  back?: boolean;
  /** an archer up on a stone wall, walking along it */
  onWall?: boolean;
  /** sent to shelter by the alarm: it comes out again when all is clear, and goes back to `fled` */
  alarm?: boolean;
  /** sent into shelter by hand (Take shelter, the bell): stays in until let out */
  held?: boolean;
  fled?: Order;
};

/** A blow or a shot, and where it came from. */
export type Hit = { kind: Target; id: number; at: number };

export type Building = {
  id: number;
  owner: PlayerId;
  kind: BuildingKind;
  tx: number;
  ty: number;
  hp: number;
  progress: number;
  queue: { kind: UnitKind; left: number }[];
  cd: number;
  seen: number;
  work: number;
  research: { tech: TechKind; left: number } | null;
  /** where units it makes go: a spot, or a resource for new Folk to work */
  rally?: { x: number; y: number; node?: number } | null;
  /** who last hurt it, and when */
  hitBy?: Hit;
  /** a cottage being enlarged into a manor: seconds left */
  upgrade?: { left: number } | null;
  /** who is sheltering inside (off the map, safe), and how long all has been quiet outside */
  inside?: Unit[];
  calm?: number;
  /** a mine's ore: what the vein or seam under it gives */
  ore?: "gold" | "stone";
  /** how many times a Storehouse has been enlarged (0 to 3) */
  level?: number;
};

export type Node = {
  id: number;
  kind: "wood" | "food" | "gold" | "stone";
  x: number;
  y: number;
  amount: number;
  farm: boolean;
  /** fish: only boats can gather it, and it does not block the water */
  sea: boolean;
  /** a hunted animal's carcass: quick food, and people walk over it */
  meat?: AnimalKind;
  /** when it grew back (or fell, for a carcass), so it can be shown growing */
  grew?: number;
  /** a gold vein or stone seam at a mountain's foot: nothing until a mine is dug into it */
  seam?: boolean;
  /** a mine's workings (it is also a farm: worked without end, by its owner's Folk) */
  mine?: boolean;
};

export type Arrow = {
  x: number;
  y: number;
  tx: number;
  ty: number;
  owner: PlayerId;
  dmg: number;
  kind: Target;
  id: number;
  /** a bombard's cannonball */
  ball?: boolean;
  /** who shot it */
  src?: { kind: Target; id: number };
};

export type Particle = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number };
export type Floater = { x: number; y: number; text: string; life: number; color: string };

export type SideSnap = {
  food: number;
  wood: number;
  gold: number;
  stone: number;
  pop: number;
  cap: number;
  /** how much of each good the stores keep */
  keep: number;
  army: number;
  armyCap: number;
  place: BuildingKind | null;
  placeOk: boolean;
  placeReason: string;
  sel: "none" | "folk" | "boats" | "host" | "mix" | "hall" | "carrier";
  /** places taken on the selected transports */
  load: number;
  hold: number;
  /** crew aboard the selected ships that need one, and how many they need */
  crew: number;
  crewNeed: number;
  age: number;
  ships: number;
  anchored: boolean;
  selCount: number;
  selName: string;
  /** for a group of one kind of soldier: what it is good against */
  selRole: string;
  building: BuildingKind | null;
  train: UnitKind[];
  queue: number;
  hp: string;
  hunt: boolean;
  note: string;
};

export type Snap = {
  phase: Phase;
  mode: Mode | null;
  winner: PlayerId | -1 | null;
  clock: number;
  sound: boolean;
  players: Seats<SideSnap>;
};

export type Bad = { tx: number; ty: number; w: number; h: number; t: number };

export type Sim = {
  phase: Phase;
  mode: Mode | null;
  winner: PlayerId | -1 | null;
  /** kingdoms in this game: 2 to 10 */
  count: number;
  /** the kingdom each seat plays for: itself, or (for a co-op partner after the kingdoms) the one it helps run */
  lead: Seats<PlayerId>;
  /** co-op partners: extra seats after the kingdoms, sharing a kingdom's people, buildings, stock and sight */
  partners: number;
  /** how much of the map is seen: 0 explore it, 1 shown from the start, 2 all of it in sight (see Setup) */
  reveal: number;
  /** where a mouse points on the map, for the outline of a building about to be placed (this device only) */
  hover: Seats<{ x: number; y: number } | null>;
  /** whether a seat's view is turned round, its own side nearest (set by the screen it plays on) */
  flip: Seats<boolean>;
  ai: Seats<boolean>;
  style: Seats<number>;
  /** computer difficulty: 0 Easy, 1 Normal, 2 Hard */
  level: number;
  /** bit q is set in allies[p] while p and q are allies */
  allies: Seats<number>;
  /** bit q is set in offers[p] while p is asking q to be allies */
  offers: Seats<number>;
  offerAge: Seats<number>;
  /** alliances that have been called off and are counting down */
  breaks: { a: PlayerId; b: PlayerId; t: number }[];
  /** bit p is set for everyone who shares the victory */
  winners: number;
  out: Seats<boolean>;
  clock: number;
  sound: boolean;
  nextId: number;
  units: Unit[];
  buildings: Building[];
  nodes: Node[];
  /** the wild animals, and the weather; how many of each animal the map keeps, and when they were last topped up */
  animals: Animal[];
  sky: Sky;
  wildPlan: WildPlan;
  wildSeason: number;
  arrows: Arrow[];
  particles: Particle[];
  floaters: Floater[];
  res: Seats<Record<Res, number>>;
  sel: Seats<{ units: number[]; building: number | null }>;
  place: Seats<BuildingKind | null>;
  /** a sentry route being marked out, point by point */
  route?: Seats<{ x: number; y: number }[] | null>;
  hunt: Seats<boolean>;
  /** each player's market prices: gold for 100 of each good at the going rate, before the market's cut (from its stock) */
  prices: Seats<Record<Good, number>>;
  /** what each player's market holds of each good: its prices follow this */
  market: Seats<Record<Good, number>>;
  /** the last day upkeep was paid for */
  paidDay: number;
  note: Seats<{ text: string; t: number }>;
  cam: Seats<{ x: number; y: number }>;
  view: Seats<{ w: number; h: number }>;
  explored: Seats<Uint8Array>;
  visible: Seats<Uint8Array>;
  shake: Seats<number>;
  visionAcc: number;
  aiAcc: Seats<number>;
  aiAttack: Seats<boolean>;
  /** when a computer may next attack, after resting from its last wave */
  aiRest: Seats<number>;
  needFocus: boolean;
  sfxCd: number;
  fxQueue: string[];
  uiDirty: boolean;
  mapVer: number;
  tech: Seats<TechKind[]>;
  /** last wall tile placed, so the next tap draws a line from it */
  anchor: Seats<{ x: number; y: number } | null>;
  bad: Seats<Bad | null>;
  lastTap: Seats<{ id: number; at: number; n?: number }>;
  /** what each kingdom did, for the table at the end */
  stats: Seats<Stats>;
};

const REACH = 0.8;

const emptyStock = (): Record<Res, number> => ({ food: 0, wood: 0, gold: 0, stone: 0 });

/** One kingdom's record of the match. */
export type Stats = {
  gathered: Record<Res, number>;
  /** Folk, soldiers and ships trained */
  folk: number;
  soldiers: number;
  ships: number;
  /** enemy units it defeated and units of its own it lost */
  killed: number;
  lost: number;
  /** buildings (not walls) it raised, destroyed of others, and lost */
  built: number;
  razed: number;
  fallen: number;
  walls: number;
  techs: number;
  /** when it reached the Town and Castle ages, in seconds */
  ages: number[];
  /** the most soldiers and warships it had at once */
  peak: number;
};
export const freshStats = (): Stats => ({ gathered: emptyStock(), folk: 0, soldiers: 0, ships: 0, killed: 0, lost: 0, built: 0, razed: 0, fallen: 0, walls: 0, techs: 0, ages: [], peak: 0 });

export function createSim(): Sim {
  assertMap();
  const sim: Sim = {
    phase: "menu",
    mode: null,
    winner: null,
    count: 2,
    ai: seats(() => false),
    style: seats((p) => p % 4),
    lead: seats((p) => p),
    partners: 0,
    reveal: 0,
    hover: seats(() => null),
    flip: seats((p) => isNorth(p)),
    level: 1,
    allies: seats(() => 0),
    offers: seats(() => 0),
    offerAge: seats(() => 0),
    breaks: [],
    winners: 0,
    out: seats(() => false),
    clock: 0,
    sound: true,
    nextId: 1,
    units: [],
    buildings: [],
    nodes: [],
    animals: [],
    sky: freshSky(),
    wildPlan: { deer: 0, rabbit: 0, boar: 0, wolf: 0 },
    wildSeason: 0,
    arrows: [],
    particles: [],
    floaters: [],
    res: seats(emptyStock),
    sel: seats(() => ({ units: [], building: null })),
    place: seats(() => null),
    route: seats(() => null),
    hunt: seats(() => false),
    prices: seats(() => ({ food: BASE_PRICE, wood: BASE_PRICE, stone: BASE_PRICE })),
    market: seats(() => ({ food: MARKET_HOLD, wood: MARKET_HOLD, stone: MARKET_HOLD })),
    paidDay: 1,
    note: seats(() => ({ text: "", t: 0 })),
    cam: seats(() => ({ x: COLS / 2, y: ROWS / 2 })),
    view: seats(() => ({ w: 264, h: 200 })),
    explored: seats(() => new Uint8Array(COLS * ROWS)),
    visible: seats(() => new Uint8Array(COLS * ROWS)),
    shake: seats(() => 0),
    visionAcc: 0,
    aiAcc: seats(() => 0),
    aiAttack: seats(() => false),
    aiRest: seats(() => 0),
    needFocus: true,
    sfxCd: 0,
    fxQueue: [],
    uiDirty: true,
    mapVer: 0,
    tech: seats(() => []),
    anchor: seats(() => null),
    bad: seats(() => null),
    lastTap: seats(() => ({ id: 0, at: -9 })),
    stats: seats(freshStats),
  };
  rebuild(sim);
  sim.phase = "menu";
  return sim;
}

export function allied(sim: Sim, a: number, b: number) {
  a = sim.lead[a as PlayerId] ?? a;
  b = sim.lead[b as PlayerId] ?? b;
  return a === b || !!(sim.allies[a as PlayerId] & (1 << b));
}

/** A building's full health with its owner's strengths applied. */
export function maxHp(sim: Sim, owner: PlayerId, kind: BuildingKind) {
  return Math.round(BUILDINGS[kind].hp * (sim.style[owner] === STYLE.stone ? 1.2 : 1));
}

/** What a unit costs this player. */
export function unitCost(sim: Sim, p: PlayerId, kind: UnitKind): Cost {
  const style = sim.style[p];
  const cheap = (style === STYLE.forest && UNITS[kind].naval) || (style === STYLE.horse && kind === "rider");
  if (!cheap) return UNITS[kind].cost;
  const out: Cost = {};
  for (const [k, v] of Object.entries(UNITS[kind].cost) as [Res, number][]) out[k] = Math.round(v * 0.8);
  return out;
}

/** How fast this player works a resource, counting their style and the computer's level. */
function workBonus(sim: Sim, p: PlayerId, n: Node) {
  const style = sim.style[p];
  let k = sim.ai[p] ? LEVEL[sim.level]!.gather : 1;
  if (style === STYLE.forest && n.kind === "wood") k *= 1.2;
  if (style === STYLE.stone && n.kind === "stone") k *= 1.25;
  if (style === STYLE.sun && n.kind === "gold") k *= 1.15;
  if (style === STYLE.sun && ((n.farm && !n.mine) || n.sea)) k *= 1.2;
  return k;
}

/** places taken on a transport */
export const loadOf = (u: Unit) => (u.cargo ?? []).reduce((n, c) => n + berth(c.kind), 0);

export function has(sim: Sim, p: PlayerId, tech: TechKind) {
  return sim.tech[p].includes(tech);
}

/** 1 Village, 2 Town, 3 Castle */
export function ageOf(sim: Sim, p: PlayerId) {
  return has(sim, p, "age3") ? 3 : has(sim, p, "age2") ? 2 : 1;
}

/** How much of each good a kingdom's stores keep: its Halls (more each age), Castles and Storehouses. */
export function keepOf(sim: Sim, p: PlayerId) {
  const lead = sim.lead[p];
  const age = ageOf(sim, lead);
  let n = 0;
  for (const b of sim.buildings) if (b.owner === lead && b.hp > 0 && b.progress >= 1) n += b.kind === "store" ? storeKeeps(b.level) : keeps(b.kind, age);
  return n;
}

/** How much more of a good there is room for. (A stock can sit above the limit, after a store is lost: then there is none.) */
export function roomFor(sim: Sim, p: PlayerId, good: Res) {
  return Math.max(0, Math.floor(keepOf(sim, p) - sim.res[p][good]));
}

/** Gives back what was paid, as far as there is room for it: what does not fit is lost. */
function giveBack(sim: Sim, p: PlayerId, cost: Cost) {
  const keep = keepOf(sim, p);
  const res = sim.res[p];
  for (const k of Object.keys(cost) as Res[]) res[k] = Math.max(res[k], Math.min(keep, res[k] + (cost[k] ?? 0)));
}

/** Tells a kingdom its store of a good is full (once a while, not every moment Folk wait). */
function fullNote(sim: Sim, p: PlayerId, good: Res, x: number, y: number) {
  const text = `No room for more ${good}: build a Storehouse, or spend some`;
  const now = sim.note[p];
  if (now && now.text === text && now.t > 0.6) return;
  setNote(sim, p, text);
  floatText(sim, x, y, "full", "#e0705a");
}

const SOLDIERS: UnitKind[] = ["militia", "archer", "rider", "ram"];
const WARSHIPS: UnitKind[] = ["galley", "bombard"];
/** units that cannot attack at all */
const unarmed = (k: UnitKind) => k === "fisher" || k === "transport";
/** units that pick their own fights */
const fights = (k: UnitKind) => k !== "villager" && k !== "ram" && !unarmed(k);
const naval = (k: UnitKind) => !!UNITS[k].naval;

/** A unit's numbers with its owner's upgrades applied. */
export function unitStats(sim: Sim, p: PlayerId, kind: UnitKind) {
  const base = UNITS[kind];
  let { hp, dmg, range, speed, carry } = base;
  if (kind === "villager" && has(sim, p, "cart")) {
    carry += 5;
    speed *= 1.15;
  }
  if (kind === "militia" && has(sim, p, "swords")) {
    hp += 30;
    dmg += 3;
  }
  if (kind === "archer" && has(sim, p, "longbow")) {
    range += 1;
    dmg += 2;
  }
  if (kind === "rider" && has(sim, p, "lances")) {
    hp += 40;
    dmg += 2;
  }
  if (kind === "fisher" && has(sim, p, "nets")) carry += 8;
  if (sim.style[p] === STYLE.horse && (kind === "villager" || kind === "rider")) speed *= 1.12;
  if (base.naval && has(sim, p, "hulls")) hp = Math.round(hp * 1.3);
  if (SOLDIERS.includes(kind)) dmg *= 1 + (has(sim, p, "blades") ? 0.2 : 0) + (has(sim, p, "blades2") ? 0.2 : 0);
  if (WARSHIPS.includes(kind) && has(sim, p, "fireshot")) dmg *= 1.3;
  return { hp, dmg, range, speed, carry };
}

function uid(sim: Sim) {
  return sim.nextId++;
}
export const newId = uid;

/** A co-op partner shares its kingdom's stock, upgrades, prices and sight: the very same objects. */
export function linkPartners(sim: Sim) {
  for (const q of IDS) {
    const k = sim.lead[q];
    if (k === q) continue;
    sim.res[q] = sim.res[k];
    sim.tech[q] = sim.tech[k];
    sim.prices[q] = sim.prices[k];
    sim.market[q] = sim.market[k];
    sim.explored[q] = sim.explored[k];
    sim.visible[q] = sim.visible[k];
    sim.out[q] = sim.out[k];
  }
}

/** the seats playing for a kingdom: the kingdom and its co-op partners */
export const crew = (sim: Sim, k: number) => IDS.filter((q) => sim.lead[q] === k && q < sim.count + sim.partners);

export function rebuild(sim: Sim) {
  sim.units = [];
  sim.buildings = [];
  sim.nodes = [];
  sim.arrows = [];
  sim.particles = [];
  sim.floaters = [];
  sim.winner = null;
  sim.clock = 0;
  sim.mapVer++;
  sim.out = seats(() => false);
  sim.tech = seats(() => []);
  sim.anchor = seats(() => null);
  sim.bad = seats(() => null);
  sim.aiAttack = seats(() => false);
  sim.aiRest = seats(() => 0);
  // computers take turns thinking so they never all land on the same moment
  sim.aiAcc = seats((p) => p * 0.23);
  sim.allies = seats(() => 0);
  sim.offers = seats(() => 0);
  sim.offerAge = seats(() => 0);
  sim.breaks = [];
  sim.winners = 0;
  sim.place = seats(() => null);
  sim.hunt = seats(() => false);
  sim.prices = seats(() => ({ food: BASE_PRICE, wood: BASE_PRICE, stone: BASE_PRICE }));
  sim.market = seats(() => ({ food: MARKET_HOLD, wood: MARKET_HOLD, stone: MARKET_HOLD }));
  sim.paidDay = 1;
  sim.note = seats(() => ({ text: "", t: 0 }));
  sim.shake = seats(() => 0);
  sim.lastTap = seats(() => ({ id: 0, at: -9 }));
  sim.stats = seats(freshStats);
  sim.sel = seats(() => ({ units: [], building: null }));
  sim.res = seats(() => ({ ...START_RES }));
  sim.explored = seats(() => new Uint8Array(COLS * ROWS));
  sim.visible = seats(() => new Uint8Array(COLS * ROWS));
  linkPartners(sim);
  for (const s of nodeSpawns()) {
    sim.nodes.push({ id: uid(sim), kind: s.kind, x: s.x, y: s.y, amount: s.amount, farm: false, sea: !!s.sea, ...(s.seam ? { seam: true } : {}) });
  }
  for (const owner of IDS.slice(0, sim.count)) {
    const tc = BASES[owner]!;
    const north = topHalf(owner);
    spawnBuilding(sim, owner, "town", tc.x, tc.y, true);
    for (const dx of [-4, 5]) spawnBuilding(sim, owner, "house", tc.x + dx, north ? tc.y : tc.y + 1, true);
    for (const [dx, dy] of [[0.5, 3.65], [1.5, 3.8], [2.5, 3.65]] as const) {
      spawnUnit(sim, owner, "villager", tc.x + dx, north ? tc.y + dy : tc.y + 3 - dy);
    }
  }
  spawnWild(sim);
  // a map shown from the start: every tile explored, every town on it known
  if (sim.reveal > 0) {
    for (const p of IDS) sim.explored[p].fill(1);
    for (const b of sim.buildings) b.seen = (1 << MAX_SEATS) - 1;
  }
  sim.needFocus = true;
  sim.uiDirty = true;
}

/** how far along a fresh foundation is before anyone works on it */
const FOUNDATION = 0.08;

function spawnBuilding(sim: Sim, owner: PlayerId, kind: BuildingKind, tx: number, ty: number, done: boolean) {
  const spec = BUILDINGS[kind];
  const b: Building = {
    id: uid(sim),
    owner,
    kind,
    tx,
    ty,
    hp: maxHp(sim, owner, kind) * (done ? 1 : FOUNDATION),
    progress: done ? 1 : FOUNDATION,
    queue: [],
    cd: 0,
    seen: 1 << owner,
    work: 0,
    research: null,
  };
  sim.mapVer++;
  sim.buildings.push(b);
  if ((kind === "farm" || kind === "mine") && done) addFarmNode(sim, b);
  return b;
}

/** A finished farm's field, or a finished mine's workings: worked without end by its owner's Folk. */
function addFarmNode(sim: Sim, b: Building) {
  if (b.kind === "mine") {
    sim.nodes.push({ id: uid(sim), kind: b.ore ?? "stone", x: b.tx, y: b.ty, amount: 1e9, farm: true, sea: false, mine: true });
    return;
  }
  sim.nodes.push({
    id: uid(sim),
    kind: "food",
    x: b.tx,
    y: b.ty,
    amount: 1e9,
    farm: true,
    sea: false,
  });
}

function spawnUnit(sim: Sim, owner: PlayerId, kind: UnitKind, x: number, y: number) {
  const u: Unit = {
    id: uid(sim),
    owner,
    kind,
    x,
    y,
    hp: unitStats(sim, owner, kind).hp,
    order: { t: "idle" },
    path: [],
    goalKey: "",
    repath: 0,
    carry: 0,
    carryType: null,
    cd: 0,
    flash: 0,
    anim: Math.random() * 10,
    fx: 0,
    fy: topHalf(owner) ? 1 : -1,
    stuck: 0,
  };
  sim.units.push(u);
  return u;
}

/** The map for this many players must already be loaded. */
export function begin(sim: Sim, mode: Mode, count = 2, setup: Setup = {}) {
  sim.count = Math.max(2, Math.min(MAX_SEATS, count));
  // co-op partners take the seats after the kingdoms
  const partners = (setup.partners ?? []).slice(0, MAX_SEATS - sim.count).map((k) => Math.max(0, Math.min(sim.count - 1, k | 0)) as PlayerId);
  sim.partners = partners.length;
  sim.lead = seats((p) => (p < sim.count ? p : partners[p - sim.count] ?? p));
  // each player sees the map turned so that their own Hall is nearest them
  sim.flip = seats((p) => topHalf(sim.lead[p]));
  sim.reveal = Math.max(0, Math.min(2, setup.reveal ?? 0));
  // against the computer, you are seat 0 and everyone else is a computer
  sim.ai = seats((p) => p < sim.count && (setup.ai ? !!setup.ai[p] : mode === "solo" && p > 0));
  sim.style = seats((p) => (((setup.styles?.[sim.lead[p]] ?? sim.lead[p]) % 4) + 4) % 4);
  sim.level = Math.max(0, Math.min(2, setup.level ?? 1));
  rebuild(sim);
  sim.mode = mode;
  sim.phase = "play";
  updateVision(sim);
  sim.uiDirty = true;
}

export function togglePause(sim: Sim) {
  if (sim.phase === "play") sim.phase = "pause";
  else if (sim.phase === "pause") sim.phase = "play";
  sim.uiDirty = true;
}

/** A player's finished Halls, then Castles, oldest first. */
export function hallsOf(sim: Sim, p: PlayerId) {
  const mine = sim.buildings.filter((b) => b.owner === sim.lead[p] && central(b.kind) && b.hp > 0 && b.progress >= 1);
  return [...mine.filter((b) => b.kind === "town"), ...mine.filter((b) => b.kind !== "town")];
}

/** A player's first Hall, or failing that a finished Castle. */
export function hallOf(sim: Sim, p: PlayerId): Building | undefined {
  return hallsOf(sim, p)[0];
}

export function livingTown(sim: Sim, p: PlayerId) {
  return sim.buildings.some((b) => b.owner === sim.lead[p] && central(b.kind) && b.hp > 0 && b.progress >= 1);
}

/** Room for Folk: the homes a player has. There is no limit beyond building more. */
export function popCap(sim: Sim, p: PlayerId) {
  let n = 0;
  for (const b of sim.buildings) if (b.owner === sim.lead[p] && b.hp > 0 && b.progress >= 1) n += BUILDINGS[b.kind].pop;
  return n;
}

/** Room for soldiers: the barracks (and castles) a player has. */
export function armyCap(sim: Sim, p: PlayerId) {
  let n = 0;
  for (const b of sim.buildings) if (b.owner === sim.lead[p] && b.hp > 0 && b.progress >= 1) n += BUILDINGS[b.kind].room ?? 0;
  return n;
}

/** How many of a player's people of one kind (soldiers, or everyone else) there are, counting those in training and aboard ships. */
function headcount(sim: Sim, p: PlayerId, army: boolean) {
  let n = 0;
  for (const u of sim.units) {
    if (u.owner !== sim.lead[p] || u.hp <= 0) continue;
    if (soldier(u.kind) === army) n++;
    for (const c of u.cargo ?? []) if (soldier(c.kind) === army) n++;
    for (const c of u.crew ?? []) if (soldier(c.kind) === army) n++;
  }
  for (const b of sim.buildings) if (b.owner === sim.lead[p] && b.hp > 0) for (const c of b.inside ?? []) if (soldier(c.kind) === army) n++;
  for (const b of sim.buildings) if (b.owner === sim.lead[p] && b.hp > 0) for (const q of b.queue) if (soldier(q.kind) === army) n++;
  return n;
}
export const popUsed = (sim: Sim, p: PlayerId) => headcount(sim, p, false);
export const armyUsed = (sim: Sim, p: PlayerId) => headcount(sim, p, true);

function setNote(sim: Sim, p: PlayerId, text: string) {
  // news for a kingdom reaches everyone running it
  for (const q of p < sim.count ? crew(sim, p) : [p]) sim.note[q] = { text, t: 2.4 };
  sim.uiDirty = true;
}

const gridCache = new WeakMap<Sim, { ver: number; grid: Uint8Array; regions: (Int16Array | null)[]; sea: Int16Array | null }>();

/** which tiles are water, worked out once for each map */
let waterFor: string[] | null = null;
let water = new Uint8Array(0);
function waterMask() {
  if (waterFor !== GRID || water.length !== COLS * ROWS) {
    waterFor = GRID;
    water = new Uint8Array(COLS * ROWS);
    for (let i = 0; i < water.length; i++) {
      const c = tileChar(i % COLS, (i / COLS) | 0);
      water[i] = c === "~" || c === "F" ? 1 : 0;
    }
  }
  return water;
}

/** which tiles no one can walk over (water, mountains, gorges, lava), and which can be bridged (water and gorges) */
let groundFor: string[] | null = null;
let noWalk = new Uint8Array(0);
let spanable = new Uint8Array(0);
/** how fast people cross each tile, and which tiles are high ground or tall rock */
let pace = new Float64Array(0);
let high = new Uint8Array(0);
let tall = new Uint8Array(0);
/** whether any tall rock lies in each 8×8 block (so sight only has to be traced near mountains) */
let tallNear = new Uint8Array(0);
function groundMasks() {
  if (groundFor !== GRID || noWalk.length !== COLS * ROWS) {
    groundFor = GRID;
    const n = COLS * ROWS;
    noWalk = new Uint8Array(n);
    spanable = new Uint8Array(n);
    pace = new Float64Array(n);
    high = new Uint8Array(n);
    tall = new Uint8Array(n);
    tallNear = new Uint8Array(Math.ceil(COLS / 8) * Math.ceil(ROWS / 8));
    for (let i = 0; i < n; i++) {
      const gr = GROUND[terrainAt(i % COLS, (i / COLS) | 0)];
      noWalk[i] = gr.walk ? 0 : 1;
      spanable[i] = gr.bridge ? 1 : 0;
      pace[i] = gr.walk ? gr.speed : 1;
      high[i] = gr.high ? 1 : 0;
      tall[i] = gr.tall ? 1 : 0;
      if (gr.tall) tallNear[(((i / COLS) | 0) >> 3) * Math.ceil(COLS / 8) + ((i % COLS) >> 3)] = 1;
    }
  }
  return noWalk;
}
/** how fast people go over the ground at (x, y): 1 on grass, less on hills, marsh, swamp, fords and rock, more on ice; 1 on a bridge */
export function paceAt(sim: Sim, x: number, y: number) {
  groundMasks();
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return 1;
  const i = ty * COLS + tx;
  return pace[i] !== 1 && occupancy(sim).grid[i] === BRIDGE ? 1 : pace[i]!;
}
/** whether (x, y) is high ground */
export function onHigh(x: number, y: number) {
  groundMasks();
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && !!high[ty * COLS + tx];
}

/** A field: people walk across it, but nothing can be built on it. */
/** in the map of what stands where: 0 open, 1 solid, 2 and up a gate (2 + its owner), FIELD a farm */
const FIELD = 20;
/** a finished bridge: water underneath, but people walk across it (and ships sail under) */
const BRIDGE = 21;
/** 0 open, 1 solid, 2 to 6 a finished gate that its owner (0 to 4) and allies can walk through, 7 a field. */
function occupancy(sim: Sim) {
  let c = gridCache.get(sim);
  if (c && c.ver === sim.mapVer) return c;
  const grid = groundMasks().slice();
  for (const n of sim.nodes) if (!n.farm && !n.sea && !n.meat && n.amount > 0) grid[n.y * COLS + n.x] = 1;
  for (const b of sim.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    // a foundation nobody has started on can be walked over (like a field) but not built on
    const v = spec.bridge
      ? b.progress >= 1 ? BRIDGE : 1
      : b.kind === "gate" && b.progress >= 1 ? 2 + b.owner : b.kind === "farm" || b.progress <= FOUNDATION ? FIELD : 1;
    for (let y = b.ty; y < b.ty + spec.h; y++) grid.fill(v, y * COLS + b.tx, y * COLS + b.tx + spec.w);
    // a field or an unstarted foundation over a gorge is no way across it
    if (v === FIELD) for (let y = b.ty; y < b.ty + spec.h; y++) for (let x = b.tx; x < b.tx + spec.w; x++) if (noWalk[y * COLS + x]) grid[y * COLS + x] = 1;
  }
  c = { ver: sim.mapVer, grid, regions: [null, null, null, null, null], sea: null };
  gridCache.set(sim, c);
  return c;
}

export function blockedCell(sim: Sim, x: number, y: number, owner?: PlayerId) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  const v = occupancy(sim).grid[y * COLS + x]!;
  return v !== 0 && v !== FIELD && v !== BRIDGE && (v === 1 || owner === undefined || !allied(sim, owner, v - 2));
}

/** Whether anything at all stands on this tile (fields included), so nothing new can be built there. */
export function takenCell(sim: Sim, x: number, y: number) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  return occupancy(sim).grid[y * COLS + x] !== 0;
}

function distToRect(x: number, y: number, tx: number, ty: number, w: number, h: number) {
  const cx = Math.max(tx, Math.min(x, tx + w));
  const cy = Math.max(ty, Math.min(y, ty + h));
  return Math.hypot(x - cx, y - cy);
}

/** Gives every open tile the number of the connected area it belongs to. */
function label(open: (i: number) => boolean) {
  const map = new Int16Array(COLS * ROWS);
  let count = 0;
  const visit = (n: number, q: number[]) => {
    if (map[n] || !open(n)) return;
    map[n] = count;
    q.push(n);
  };
  for (let i = 0; i < map.length; i++) {
    if (!open(i) || map[i]) continue;
    map[i] = ++count;
    const q = [i];
    while (q.length) {
      const at = q.pop()!;
      const x = at % COLS;
      if (x > 0) visit(at - 1, q);
      if (x < COLS - 1) visit(at + 1, q);
      if (at >= COLS) visit(at - COLS, q);
      if (at + COLS < map.length) visit(at + COLS, q);
    }
  }
  return map;
}

/** Where a player can walk. */
function regions(sim: Sim, owner: PlayerId) {
  const c = occupancy(sim);
  return (c.regions[owner] ??= label((i) => {
    const v = c.grid[i]!;
    return v === 0 || v === FIELD || v === BRIDGE || (v > 1 && v < FIELD && allied(sim, owner, v - 2));
  }));
}

/** Where ships can sail. */
export function seaRegions(sim: Sim) {
  const c = occupancy(sim);
  return (c.sea ??= label((i) => wet(i % COLS, (i / COLS) | 0)));
}

let lands: { mask: ReturnType<typeof waterMask>; id: Int16Array } | null = null;
/** Which piece of land a tile is on, walls and buildings ignored: 0 for water. Two Halls with different numbers are across the sea. */
export function landOf(x: number, y: number) {
  const mask = waterMask();
  if (!lands || lands.mask !== mask) lands = { mask, id: label((i) => !mask[i]) };
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? 0 : lands.id[ty * COLS + tx]!;
}

let seas: { mask: ReturnType<typeof waterMask>; id: Int16Array; shores: Map<number, Set<number>> } | null = null;
/** Which body of water a tile is in: 0 for dry ground. */
export function seaOf(x: number, y: number) {
  const mask = waterMask();
  if (!seas || seas.mask !== mask) seas = { mask, id: label((i) => !!mask[i]), shores: new Map() };
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? 0 : seas.id[ty * COLS + tx]!;
}

/** The bodies of water that wash the shore of one piece of land. */
export function shoresOf(land: number): Set<number> {
  seaOf(0, 0);
  const known = seas!.shores.get(land);
  if (known) return known;
  const out = new Set<number>();
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      if (landOf(x, y) !== land) continue;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        const w = seaOf(nx, ny);
        if (w && wet(nx, ny)) out.add(w);
      }
    }
  seas!.shores.set(land, out);
  return out;
}

/** Whether a finished bridge stands over this tile. */
export function bridgeAt(sim: Sim, x: number, y: number) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && occupancy(sim).grid[ty * COLS + tx] === BRIDGE;
}

/** How many steps out from dry ground each tile of water is (0 on land), for how far a bridge can reach. */
let reachFor: Uint8Array | null = null;
let reachMap = new Uint8Array(0);
function shoreSteps() {
  groundMasks();
  const mask = spanable;
  if (reachFor === mask) return reachMap;
  reachFor = mask;
  reachMap = new Uint8Array(COLS * ROWS).fill(255);
  const q: number[] = [];
  for (let i = 0; i < mask.length; i++) if (!mask[i]) {
    reachMap[i] = 0;
    q.push(i);
  }
  for (let h = 0; h < q.length; h++) {
    const at = q[h]!;
    const x = at % COLS;
    const d = reachMap[at]! + 1;
    for (const n of [x > 0 ? at - 1 : -1, x < COLS - 1 ? at + 1 : -1, at - COLS, at + COLS]) {
      if (n < 0 || n >= mask.length || reachMap[n]! <= d) continue;
      reachMap[n] = Math.min(254, d);
      q.push(n);
    }
  }
  return reachMap;
}

/** Why a bridge cannot go on this tile, or null if it can. */
function bridgeReason(sim: Sim, p: PlayerId, x: number, y: number): string | null {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "Off the field";
  if (!spans(x, y)) return "A bridge goes over water or a gorge";
  // (water always reads as taken in the map of what stands where, so look for buildings themselves)
  if (sim.buildings.some((b) => b.hp > 0 && x >= b.tx && y >= b.ty && x < b.tx + BUILDINGS[b.kind].w && y < b.ty + BUILDINGS[b.kind].h)) return "Blocked";
  if (shoreSteps()[y * COLS + x]! > BRIDGE_REACH) return "Too far from the shore to bridge";
  // it must join dry ground or more of this player's bridge
  for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
    if (!spans(nx, ny) && groundAt(nx, ny).walk) return null;
    if (sim.buildings.some((b) => b.hp > 0 && b.kind === "bridge" && b.tx === nx && b.ty === ny && allied(sim, p, b.owner))) return null;
  }
  return "A bridge must start from the shore";
}

/** whether a bridge could stand over this tile: water or a gorge */
function spans(x: number, y: number) {
  groundMasks();
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && !!spanable[y * COLS + x];
}

function wet(x: number, y: number) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && !!waterMask()[y * COLS + x];
}

type Mover = { owner: PlayerId; kind: UnitKind; onWall?: boolean };

/** Whether this unit cannot be on this tile. (Up on a wall, only the wall's top is open.) */
function solid(sim: Sim, u: Mover, x: number, y: number) {
  if (u.onWall) return !wallTop(sim, u.owner, x, y);
  return naval(u.kind) ? !wet(x, y) : blockedCell(sim, x, y, u.owner);
}

const topCache = new WeakMap<Sim, { ver: number; cells: Int16Array }>();
/** Whether archers of this side can walk along the top of what stands on a tile: a finished stone wall or gate of theirs or an ally's. */
export function wallTop(sim: Sim, owner: PlayerId, x: number, y: number) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
  let c = topCache.get(sim);
  if (!c || c.ver !== sim.mapVer) {
    const cells = new Int16Array(COLS * ROWS);
    for (const b of sim.buildings) {
      if (b.hp <= 0 || b.progress < 1 || (b.kind !== "wall" && b.kind !== "gate")) continue;
      const s = BUILDINGS[b.kind];
      for (let ty = b.ty; ty < b.ty + s.h; ty++) for (let tx = b.tx; tx < b.tx + s.w; tx++) cells[ty * COLS + tx] = b.owner + 1;
    }
    // a Tower built along a stone wall (touching it, or a gate, or a Tower that does) is part of it:
    // archers walk across its top
    const towers = sim.buildings.filter((b) => b.kind === "tower" && b.hp > 0 && b.progress >= 1);
    for (let grew = true; grew; ) {
      grew = false;
      for (const b of towers) {
        if (cells[b.ty * COLS + b.tx]) continue;
        const s = BUILDINGS.tower;
        let joined = false;
        for (let ty = b.ty - 1; ty <= b.ty + s.h && !joined; ty++)
          for (let tx = b.tx - 1; tx <= b.tx + s.w && !joined; tx++) {
            const side = (tx < b.tx || tx >= b.tx + s.w) !== (ty < b.ty || ty >= b.ty + s.h);
            if (side && tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && cells[ty * COLS + tx] === b.owner + 1) joined = true;
          }
        if (!joined) continue;
        for (let ty = b.ty; ty < b.ty + s.h; ty++) for (let tx = b.tx; tx < b.tx + s.w; tx++) cells[ty * COLS + tx] = b.owner + 1;
        grew = true;
      }
    }
    c = { ver: sim.mapVer, cells };
    topCache.set(sim, c);
  }
  const v = c.cells[y * COLS + x]!;
  return v > 0 && allied(sim, owner, v - 1);
}

/** The wall top nearest a point (within 2 tiles), for archers sent up onto a wall. */
function topNear(sim: Sim, owner: PlayerId, x: number, y: number) {
  let best: { x: number; y: number } | null = null;
  let bd = 2.6;
  for (let ty = Math.floor(y) - 2; ty <= Math.floor(y) + 2; ty++)
    for (let tx = Math.floor(x) - 2; tx <= Math.floor(x) + 2; tx++) {
      if (!wallTop(sim, owner, tx, ty)) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d < bd) {
        bd = d;
        best = { x: tx, y: ty };
      }
    }
  return best;
}

/** Brings an archer down off a wall onto the open ground beside it nearest (x, y). */
function climbDown(sim: Sim, u: Unit, x: number, y: number) {
  const cx = Math.floor(u.x);
  const cy = Math.floor(u.y);
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let r = 1; r <= 3 && !best; r++)
    for (let ty = cy - r; ty <= cy + r; ty++)
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (wet(tx, ty) || blockedCell(sim, tx, ty, u.owner)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d < bd) {
          bd = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
  u.onWall = false;
  if (best) {
    u.x = best.x;
    u.y = best.y;
  }
  u.path = [];
  u.goalKey = "";
}

/** Whether a unit standing at (ux, uy) can travel to tile (x, y). */
function reaches(sim: Sim, u: Mover, ux: number, uy: number, x: number, y: number) {
  if (!naval(u.kind)) return connected(sim, ux, uy, x, y, u.owner);
  const map = seaRegions(sim);
  const from = map[Math.floor(uy) * COLS + Math.floor(ux)];
  return !!from && x >= 0 && y >= 0 && x < COLS && y < ROWS && map[y * COLS + x] === from;
}

/** The nearest reachable water to a point, for ships told to go somewhere. */
function seaSpot(sim: Sim, u: Unit, x: number, y: number) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  if (reaches(sim, u, u.x, u.y, fx, fy)) return { x, y };
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let r = 1; r <= 24 && r <= bd + 1; r++) {
    for (let ty = fy - r; ty <= fy + r; ty++) {
      for (let tx = fx - r; tx <= fx + r; tx++) {
        if (Math.max(Math.abs(tx - fx), Math.abs(ty - fy)) !== r || !reaches(sim, u, u.x, u.y, tx, ty)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d < bd) {
          bd = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
  }
  return best ?? { x: u.x, y: u.y };
}

/** Water right beside a rectangle (a dock) that this ship can sail to. */
function mooring(sim: Sim, u: Mover, ux: number, uy: number, tx: number, ty: number, w: number, h: number, anyPool = false) {
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let y = ty - 1; y <= ty + h; y++) {
    for (let x = tx - 1; x <= tx + w; x++) {
      if (x >= tx && x < tx + w && y >= ty && y < ty + h) continue;
      if (!wet(x, y) || (!anyPool && !reaches(sim, u, ux, uy, x, y))) continue;
      const d = (x + 0.5 - ux) ** 2 + (y + 0.5 - uy) ** 2;
      if (d < bd) {
        bd = d;
        best = { x: x + 0.5, y: y + 0.5 };
      }
    }
  }
  return best;
}

/** The nearest place this unit can get to from which a rectangle is within reach. */
function firingSpot(sim: Sim, u: Unit, tx: number, ty: number, w: number, h: number, range: number) {
  const pad = Math.ceil(range);
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let y = Math.floor(ty) - pad; y <= Math.ceil(ty + h) + pad; y++) {
    for (let x = Math.floor(tx) - pad; x <= Math.ceil(tx + w) + pad; x++) {
      if (distToRect(x + 0.5, y + 0.5, tx, ty, w, h) > range - 0.1) continue;
      const d = (x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2;
      if (d >= bd || solid(sim, u, x, y) || !reaches(sim, u, u.x, u.y, x, y)) continue;
      bd = d;
      best = { x: x + 0.5, y: y + 0.5 };
    }
  }
  return best;
}

function connected(sim: Sim, ux: number, uy: number, x: number, y: number, owner: PlayerId) {
  const map = regions(sim, owner);
  const from = map[Math.floor(uy) * COLS + Math.floor(ux)];
  return !from || map[y * COLS + x] === from;
}

export function freeSpot(sim: Sim, x: number, y: number, owner?: PlayerId) {
  if (!blockedCell(sim, Math.floor(x), Math.floor(y), owner)) return { x, y };
  let best = { x, y };
  let bd = 1e9;
  for (let r = 1; r <= 5 && bd === 1e9; r++) {
    for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r; ty++) {
      for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r; tx++) {
        if (blockedCell(sim, tx, ty, owner)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d < bd) {
          bd = d;
          best = { x: tx + 0.5, y: ty + 0.5 };
        }
      }
    }
  }
  return best;
}

/** Push units out from under a new foundation so they are not trapped. */
function clearFoot(sim: Sim, b: Building) {
  const { w, h } = BUILDINGS[b.kind];
  for (const u of sim.units) {
    if (naval(u.kind)) continue;
    if (u.x < b.tx || u.y < b.ty || u.x >= b.tx + w || u.y >= b.ty + h) continue;
    const spot = freeSpot(sim, u.x, u.y, u.owner);
    u.x = spot.x;
    u.y = spot.y;
    u.path = [];
    u.goalKey = "";
  }
}

export function farmOwner(sim: Sim, n: Node) {
  return sim.buildings.find((b) => (b.kind === "farm" || b.kind === "mine") && b.tx === n.x && b.ty === n.y)?.owner;
}

/** How fast a player's miners dig: slow at first, 40% faster with each of the mine's upgrades. */
export function mineRate(sim: Sim, p: PlayerId, kind: "gold" | "stone") {
  let k = GATHER[kind] * MINE_RATE;
  for (const t of MINE_TECHS) if (has(sim, p, t)) k *= 1.4;
  return k;
}

/** The gold vein or stone seam under a square of ground, if there is one. */
export function seamUnder(sim: Sim, tx: number, ty: number, w = 2, h = 2) {
  return sim.nodes.find((n) => n.seam && n.x >= tx && n.y >= ty && n.x < tx + w && n.y < ty + h);
}

/** Closest source of the same kind, so folk keep working when one runs out. */
function nextNode(sim: Sim, u: Unit, kind: Node["kind"]) {
  let best: Node | null = null;
  let bd = naval(u.kind) ? 24 : 9;
  for (const n of sim.nodes) {
    if (n.kind !== kind || (!n.farm && n.amount <= 0) || n.sea !== naval(u.kind)) continue;
    if (n.farm && farmOwner(sim, n) !== u.owner) continue;
    const d = Math.hypot(n.x + 0.5 - u.x, n.y + 0.5 - u.y);
    if (d < bd && canReachNode(sim, u, n)) {
      bd = d;
      best = n;
    }
  }
  return best;
}

function nearestStand(sim: Sim, owner: PlayerId, ux: number, uy: number, tx: number, ty: number, w: number, h: number) {
  let best: { x: number; y: number } | null = null;
  let bd = 1e9;
  for (let y = ty - 1; y <= ty + h; y++) {
    for (let x = tx - 1; x <= tx + w; x++) {
      const inside = x >= tx && x < tx + w && y >= ty && y < ty + h;
      if (inside) continue;
      if (blockedCell(sim, x, y, owner)) continue;
      if (!connected(sim, ux, uy, x, y, owner)) continue;
      const cx = x + 0.5;
      const cy = y + 0.5;
      const d = (cx - ux) ** 2 + (cy - uy) ** 2;
      if (d < bd) {
        bd = d;
        best = { x: cx, y: cy };
      }
    }
  }
  return best;
}

const nodeCache = new WeakMap<Node[], { size: number; map: Map<number, Node> }>();
export function anyNode(sim: Sim, id: number) {
  let c = nodeCache.get(sim.nodes);
  if (!c || c.size !== sim.nodes.length) {
    c = { size: sim.nodes.length, map: new Map(sim.nodes.map((n) => [n.id, n])) };
    nodeCache.set(sim.nodes, c);
  }
  return c.map.get(id);
}

function unitById(sim: Sim, id: number) {
  return sim.units.find((u) => u.id === id && u.hp > 0);
}
function buildingById(sim: Sim, id: number) {
  return sim.buildings.find((b) => b.id === id && b.hp > 0);
}
function nodeById(sim: Sim, id: number) {
  const n = anyNode(sim, id);
  return n && (n.amount > 0 || n.farm) ? n : undefined;
}

export function selectedUnits(sim: Sim, p: PlayerId) {
  return sim.sel[p].units.map((id) => unitById(sim, id)).filter((u): u is Unit => !!u);
}

function tryMove(sim: Sim, u: Unit, dx: number, dy: number) {
  const nx = u.x + dx;
  const ny = u.y + dy;
  if (!solid(sim, u, Math.floor(nx), Math.floor(ny))) {
    u.x = nx;
    u.y = ny;
    return true;
  }
  if (!solid(sim, u, Math.floor(nx), Math.floor(u.y))) {
    u.x = nx;
    return true;
  }
  if (!solid(sim, u, Math.floor(u.x), Math.floor(ny))) {
    u.y = ny;
    return true;
  }
  return false;
}

function moveToward(sim: Sim, u: Unit, x: number, y: number, dt: number) {
  const spec = unitStats(sim, u.owner, u.kind);
  const key = `${x.toFixed(1)},${y.toFixed(1)}`;
  u.repath = Math.max(0, u.repath - dt);
  const dist = Math.hypot(u.x - x, u.y - y);
  if (u.goalKey !== key && u.repath <= 0) {
    // (people go round slow ground when that is quicker)
    u.path = findPath((cx, cy) => solid(sim, u, cx, cy), u.x, u.y, x, y, naval(u.kind) ? undefined : (cx, cy) => 1 / Math.min(1, paceAt(sim, cx, cy)));
    u.goalKey = key;
    u.repath = 0.45;
  }
  let tx = x;
  let ty = y;
  if (u.path.length) {
    const wp = u.path[0]!;
    if (Math.hypot(u.x - wp.x, u.y - wp.y) < 0.18) u.path.shift();
    if (u.path.length) {
      tx = u.path[0]!.x;
      ty = u.path[0]!.y;
    }
  }
  const dx = tx - u.x;
  const dy = ty - u.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) {
    if (dist < 0.28) return true;
    return dist < 0.45;
  }
  // slower up hills and through marsh, swamp, fords and rock; quicker across ice
  const step = Math.min(d, spec.speed * dt * (naval(u.kind) ? 1 : paceAt(sim, u.x, u.y)));
  const ox = u.x;
  const oy = u.y;
  const moved = tryMove(sim, u, (dx / d) * step, (dy / d) * step);
  const travel = Math.hypot(u.x - ox, u.y - oy);
  if (travel > 0.004) {
    u.fx = (u.x - ox) / travel;
    u.fy = (u.y - oy) / travel;
    u.anim += dt * 8;
    u.stuck = 0;
  } else {
    u.stuck += dt;
    if (u.stuck > 0.45) {
      u.repath = 0;
      u.goalKey = "";
      u.path.shift();
      u.stuck = 0;
    }
  }
  if (!moved && dist < 0.6) return true;
  return dist < 0.22;
}

/**
 * People standing close together drift apart. Anyone on the move walks straight through
 * others (no jams in gaps or on paths); those standing still step aside for them.
 */
function separate(sim: Sim) {
  const list = sim.units.filter((u) => u.hp > 0 && !u.aboard);
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    if (a.order.t === "move" || (a.order.t !== "idle" && a.path.length > 0)) continue;
    let px = 0;
    let py = 0;
    for (let j = 0; j < list.length; j++) {
      if (i === j) continue;
      const b = list[j]!;
      if (!!a.onWall !== !!b.onWall) continue;
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      if (!dx && !dy) {
        // exactly on top of each other: part in a direction set by who they are
        const ang = (a.id - b.id) * 2.399963;
        dx = Math.cos(ang) * 0.01;
        dy = Math.sin(ang) * 0.01;
      }
      const d = Math.hypot(dx, dy);
      const room = naval(a.kind) && naval(b.kind) ? 0.85 : 0.46;
      if (d < room) {
        const push = (room - d) / room;
        px += (dx / d) * push;
        py += (dy / d) * push;
      }
    }
    if (px || py) tryMove(sim, a, px * 0.08, py * 0.08);
  }
}

export function ping(sim: Sim, name: string) {
  if (sim.sfxCd > 0) return;
  sim.fxQueue.push(name);
  sim.sfxCd = 0.07;
}

export function burst(sim: Sim, x: number, y: number, color: string, n: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.4 + Math.random() * 1.6;
    sim.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.35,
      max: 0.7,
      color,
      size: 2 + Math.random() * 2,
    });
  }
  if (sim.particles.length > 180) sim.particles.splice(0, sim.particles.length - 180);
}

export function floatText(sim: Sim, x: number, y: number, text: string, color: string) {
  sim.floaters.push({ x, y, text, life: 0.9, color });
  if (sim.floaters.length > 48) sim.floaters.splice(0, sim.floaters.length - 48);
}

export function destroyBuilding(sim: Sim, b: Building) {
  b.hp = 0;
  sim.mapVer++;
  shelterFell(sim, b);
  for (const q of b.queue) giveBack(sim, b.owner, unitCost(sim, b.owner, q.kind));
  b.queue = [];
  if (b.kind === "farm" || b.kind === "mine") {
    sim.nodes = sim.nodes.filter((n) => !(n.farm && n.x === b.tx && n.y === b.ty));
  }
  burst(sim, b.tx + BUILDINGS[b.kind].w / 2, b.ty + BUILDINGS[b.kind].h / 2, "#c4a574", 16);
  if (BUILDINGS[b.kind].bridge) {
    // whoever was on the span scrambles to the nearest footing, or is lost to the water
    for (const u of sim.units) {
      if (u.hp <= 0 || naval(u.kind) || u.aboard || Math.floor(u.x) !== b.tx || Math.floor(u.y) !== b.ty) continue;
      let best: { x: number; y: number } | null = null;
      let bd = 1e9;
      for (let y = b.ty - 3; y <= b.ty + 3; y++)
        for (let x = b.tx - 3; x <= b.tx + 3; x++) {
          if (blockedCell(sim, x, y, u.owner)) continue;
          const d = Math.hypot(x + 0.5 - u.x, y + 0.5 - u.y);
          if (d < bd) {
            bd = d;
            best = { x: x + 0.5, y: y + 0.5 };
          }
        }
      if (best) {
        u.x = best.x;
        u.y = best.y;
        u.path = [];
        u.goalKey = "";
      } else hurtUnit(sim, u, u.hp + 1);
    }
  }
  for (const u of sim.units) {
    if (u.order.t === "build" && u.order.id === b.id) u.order = { t: "idle" };
    if (u.order.t === "attack" && u.order.kind === "building" && u.order.id === b.id) {
      u.order = u.order.after ?? (u.order.resume ? { t: "move", ...u.order.resume } : { t: "idle" });
      u.goalKey = "";
    }
  }
}

export function hurtUnit(sim: Sim, u: Unit, dmg: number, src?: { kind: Target; id: number }, from?: PlayerId) {
  if (src) u.hitBy = { ...src, at: sim.clock };
  if (u.kind !== "ram" && SOLDIERS.includes(u.kind)) {
    if (has(sim, u.owner, "armor")) dmg *= 0.8;
    if (has(sim, u.owner, "armor2")) dmg *= 0.8;
  }
  u.hp -= dmg;
  u.flash = 0.16;
  floatText(sim, u.x, u.y - 0.2, String(Math.round(dmg)), "#f0e2c4");
  ping(sim, "hit");
  if (u.hp <= 0) {
    u.hp = 0;
    burst(sim, u.x, u.y, SEATS[u.owner].main, 8);
    const gone = 1 + (u.cargo?.length ?? 0) + (u.crew?.length ?? 0);
    sim.stats[u.owner].lost += gone;
    const by = from ?? (src?.kind === "unit" ? unitById(sim, src.id)?.owner : src?.kind === "building" ? buildingById(sim, src.id)?.owner : undefined);
    if (by !== undefined && by !== u.owner) sim.stats[by].killed += gone;
    if (u.cargo?.length) setNote(sim, u.owner, `Your transport sank with ${u.cargo.length} aboard`);
    else if (u.crew?.length) setNote(sim, u.owner, `Your ${UNITS[u.kind].name.toLowerCase()} sank with its crew of ${u.crew.length}`);
    u.cargo = undefined;
    u.crew = undefined;
    for (const o of sim.units) {
      if (o.order.t === "attack" && o.order.kind === "unit" && o.order.id === u.id) {
        o.order = o.order.after ?? (o.order.resume ? { t: "move", ...o.order.resume } : { t: "idle" });
        o.goalKey = "";
      }
    }
  }
}

function hurtBuilding(sim: Sim, b: Building, dmg: number, from: PlayerId, src?: { kind: Target; id: number }) {
  if (src) b.hitBy = { ...src, at: sim.clock };
  b.hp -= dmg;
  floatText(sim, b.tx + BUILDINGS[b.kind].w / 2, b.ty, String(Math.round(dmg)), "#e2b045");
  if (central(b.kind)) sim.shake[b.owner] = Math.min(1, sim.shake[b.owner] + 0.45);
  if (from !== b.owner) b.seen |= 1 << from;
  if (b.hp <= 0) {
    if (!BUILDINGS[b.kind].wall && b.progress >= 1) {
      sim.stats[b.owner].fallen++;
      if (from !== b.owner) sim.stats[from].razed++;
    }
    destroyBuilding(sim, b);
  }
}

function launchArrow(sim: Sim, owner: PlayerId, x: number, y: number, kind: Target, id: number, dmg: number, ball = false, src?: { kind: Target; id: number }) {
  let tx = x;
  let ty = y;
  if (kind === "unit" || kind === "animal") {
    const u = kind === "unit" ? unitById(sim, id) : animalById(sim, id);
    if (!u) return;
    tx = u.x;
    ty = u.y;
  } else {
    const b = buildingById(sim, id);
    if (!b) return;
    tx = b.tx + BUILDINGS[b.kind].w / 2;
    ty = b.ty + BUILDINGS[b.kind].h / 2;
  }
  sim.arrows.push({ x, y, tx, ty, owner, dmg, kind, id, ball, src });
}

function nearestEnemy(sim: Sim, u: Unit, radius: number) {
  let best: Unit | null = null;
  let bd = Infinity;
  for (const o of sim.units) {
    if (o.hp <= 0 || o.aboard || allied(sim, u.owner, o.owner)) continue;
    // archers up on a wall are out of reach of blades: only arrows and shot get at them
    if (o.onWall && !shoots(u.kind)) continue;
    const d = Math.hypot(o.x - u.x, o.y - u.y);
    if (d >= radius) continue;
    // soldiers lean towards what they are good against: a Rider looks past a Levy to an Archer
    const score = d / vs(u.kind, o.kind);
    // across the shoreline, only what is already within reach counts
    const inReach = d <= unitStats(sim, u.owner, u.kind).range + 0.25;
    if (score < bd && (inReach || (naval(o.kind) === naval(u.kind) && reaches(sim, u, u.x, u.y, Math.floor(o.x), Math.floor(o.y))))) {
      bd = score;
      best = o;
    }
  }
  return best;
}

/** The enemy behind a blow, if this unit can get at them. */
function answerable(sim: Sim, u: Unit, hit: { kind: Target; id: number }): Unit | Building | Animal | null {
  const range = unitStats(sim, u.owner, u.kind).range;
  if (hit.kind === "animal") {
    const a = animalById(sim, hit.id);
    return a && !naval(u.kind) && Math.hypot(a.x - u.x, a.y - u.y) < 12 ? a : null;
  }
  if (hit.kind === "unit") {
    const o = unitById(sim, hit.id);
    if (!o || o.hp <= 0 || o.aboard || allied(sim, u.owner, o.owner)) return null;
    const d = Math.hypot(o.x - u.x, o.y - u.y);
    if (d <= range + 0.5) return o;
    if (naval(o.kind) !== naval(u.kind) || d > 14) return null;
    return reaches(sim, u, u.x, u.y, Math.floor(o.x), Math.floor(o.y)) ? o : null;
  }
  const b = buildingById(sim, hit.id);
  if (!b || b.hp <= 0 || allied(sim, u.owner, b.owner)) return null;
  const s = BUILDINGS[b.kind];
  const d = distToRect(u.x, u.y, b.tx, b.ty, s.w, s.h);
  return d <= 14 && (!naval(u.kind) || d <= range + 1.5) ? b : null;
}

/** How far from its post a sentry will run to defend. */
const SENTRY_REACH = 12;

/** A sentry looks for its own side's buildings and people under attack near its post, and goes to help. */
function defend(sim: Sim, u: Unit) {
  const home = u.post ?? { x: u.x, y: u.y };
  let best: { kind: Target; id: number } | null = null;
  let bd = SENTRY_REACH;
  const consider = (hit: Hit | undefined, d: number) => {
    if (!hit || sim.clock - hit.at > 4 || d >= bd) return;
    const foe = answerable(sim, u, hit);
    if (foe) {
      best = { kind: hit.kind, id: hit.id };
      bd = d;
    }
  };
  for (const b of sim.buildings) {
    if (b.hp <= 0 || !allied(sim, u.owner, b.owner) || !b.hitBy) continue;
    const s = BUILDINGS[b.kind];
    consider(b.hitBy, distToRect(home.x, home.y, b.tx, b.ty, s.w, s.h));
  }
  for (const o of sim.units) {
    if (o === u || o.hp <= 0 || !o.hitBy || !allied(sim, u.owner, o.owner)) continue;
    consider(o.hitBy, Math.hypot(o.x - home.x, o.y - home.y));
  }
  const go = best as { kind: Target; id: number } | null;
  if (go) {
    u.order = { t: "attack", kind: go.kind, id: go.id, resume: { x: home.x, y: home.y, hunt: true } };
    u.path = [];
    u.goalKey = "";
  }
}

/**
 * Sentry: soldiers (or warships) already on duty are stood down. Otherwise a route is marked out:
 * each tap on the map adds a point, and Done sets them walking it there and back, fighting what
 * comes near and going back to it after. Done with no points: they guard where they stand.
 */
export function toggleSentry(sim: Sim, p: PlayerId) {
  const army = selectedUnits(sim, p).filter((u) => fights(u.kind));
  if (!army.length) return;
  sim.route ??= seats(() => null);
  if (army.every((u) => u.sentry)) {
    for (const u of army) {
      u.sentry = false;
      u.post = undefined;
      u.route = undefined;
    }
    sim.route[p] = null;
    setNote(sim, p, "Sentry duty is off");
  } else {
    setPlace(sim, p, null);
    sim.route[p] = [];
    setNote(sim, p, "Tap the map to mark their route, then Done");
  }
  sim.uiDirty = true;
}

/** The most points a sentry route can have. */
export const ROUTE_POINTS = 8;

/** Ends marking a sentry route: with `keep`, the chosen soldiers take it up; otherwise it is dropped. */
export function finishRoute(sim: Sim, p: PlayerId, keep: boolean) {
  const marked = sim.route?.[p];
  if (!marked) return;
  sim.route![p] = null;
  sim.uiDirty = true;
  if (!keep) return setNote(sim, p, "No route marked");
  const army = selectedUnits(sim, p).filter((u) => fights(u.kind));
  for (const u of army) {
    u.sentry = true;
    // archers on a wall keep to it: each point is the bit of wall nearest it
    const points = marked
      .map((q) => (u.onWall ? ((t) => (t ? { x: t.x + 0.5, y: t.y + 0.5 } : null))(topNear(sim, u.owner, q.x, q.y)) : naval(u.kind) ? seaSpot(sim, u, q.x, q.y) : q))
      .filter((q): q is { x: number; y: number } => !!q);
    if (points.length) {
      u.route = [{ x: u.x, y: u.y }, ...points];
      u.leg = 1;
      u.back = false;
      u.post = points[0];
      u.order = { t: "idle" };
    } else {
      u.route = undefined;
      u.post = u.order.t === "move" ? { x: u.order.x, y: u.order.y } : { x: u.x, y: u.y };
    }
    u.path = [];
    u.goalKey = "";
  }
  setNote(sim, p, marked.length ? `On sentry: walking a route of ${marked.length + 1} points` : "On sentry: guarding where they stand");
}

/** A sentry on its route: on to the next point, turning back at either end. */
function walkRoute(sim: Sim, u: Unit) {
  const route = u.route!;
  let leg = Math.max(0, Math.min(u.leg ?? 1, route.length - 1));
  if (Math.hypot(u.x - route[leg]!.x, u.y - route[leg]!.y) < 0.9) {
    let next = leg + (u.back ? -1 : 1);
    if (next >= route.length) {
      u.back = true;
      next = route.length - 2;
    } else if (next < 0) {
      u.back = false;
      next = 1;
    }
    leg = next;
  }
  u.leg = leg;
  const at = route[leg]!;
  u.post = { x: at.x, y: at.y };
  u.order = u.onWall ? { t: "wall", x: at.x, y: at.y } : { t: "move", x: at.x, y: at.y, hunt: true };
  u.path = [];
  u.goalKey = "";
}

/** When walls seal off a target, attack the wall or building that is in the way. */
function breach(sim: Sim, u: Unit, gx: number, gy: number) {
  let best: Building | null = null;
  let bd = 1e9;
  for (const b of sim.buildings) {
    if (b.hp <= 0 || allied(sim, u.owner, b.owner)) continue;
    const spec = BUILDINGS[b.kind];
    const d = Math.hypot(b.tx + spec.w / 2 - u.x, b.ty + spec.h / 2 - u.y) + Math.hypot(b.tx + spec.w / 2 - gx, b.ty + spec.h / 2 - gy);
    if (d < bd && nearestStand(sim, u.owner, u.x, u.y, b.tx, b.ty, spec.w, spec.h)) {
      bd = d;
      best = b;
    }
  }
  const before = u.order;
  u.order = best ? { t: "attack", kind: "building", id: best.id, resume: null, after: before.t === "attack" ? { ...before, after: undefined } : before } : { t: "idle" };
  u.path = [];
  u.goalKey = "";
}

/** The nearest unfinished building, so builders carry on down a row of walls. */
function nextSite(sim: Sim, u: Unit) {
  let best: Building | null = null;
  let bd = 16;
  for (const b of sim.buildings) {
    if (b.owner !== u.owner || b.hp <= 0 || b.progress >= 1) continue;
    const spec = BUILDINGS[b.kind];
    const d = Math.hypot(b.tx + spec.w / 2 - u.x, b.ty + spec.h / 2 - u.y);
    if (d < bd && nearestStand(sim, u.owner, u.x, u.y, b.tx, b.ty, spec.w, spec.h)) {
      bd = d;
      best = b;
    }
  }
  return best;
}

/** Where this unit would stand (or moor) beside a rectangle. */
function standBy(sim: Sim, u: Unit, tx: number, ty: number, w: number, h: number) {
  return naval(u.kind) ? mooring(sim, u, u.x, u.y, tx, ty, w, h) : nearestStand(sim, u.owner, u.x, u.y, tx, ty, w, h);
}

function dropSite(sim: Sim, u: Unit) {
  let best: Building | null = null;
  let bd = 1e9;
  for (const b of sim.buildings) {
    // (a mine takes in its own ore, so its miners need not walk far)
    const takes = naval(u.kind) ? b.kind === "dock" : central(b.kind) || b.kind === "store" || (b.kind === "mine" && !!u.carryType && u.carryType === b.ore);
    if (b.owner !== u.owner || !takes || b.hp <= 0 || b.progress < 1) continue;
    const spec = BUILDINGS[b.kind];
    const d = distToRect(u.x, u.y, b.tx, b.ty, spec.w, spec.h);
    if (d < bd && standBy(sim, u, b.tx, b.ty, spec.w, spec.h)) {
      bd = d;
      best = b;
    }
  }
  return best;
}

const shoots = (k: UnitKind) => k === "archer" || k === "galley" || k === "bombard";

const BOARD_REACH = 1.9;

/** Water this ship can sail to, beside dry ground, as close as possible to a point. */
export function landing(sim: Sim, boat: Unit, x: number, y: number, walker?: Unit) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  let best: { x: number; y: number; lx: number; ly: number } | null = null;
  let bd = 1e9;
  const far = Math.max(COLS, ROWS);
  for (let r = 0; r <= far && r <= bd + 1.5; r++) {
    for (let ty = fy - r; ty <= fy + r; ty++) {
      for (let tx = fx - r; tx <= fx + r; tx += Math.abs(ty - fy) === r ? 1 : Math.max(1, 2 * r)) {
        // tx, ty is dry ground; look for sailable water next to it
        if (wet(tx, ty) || blockedCell(sim, tx, ty, boat.owner)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d >= bd || (walker && !connected(sim, walker.x, walker.y, tx, ty, walker.owner))) continue;
        for (const [wx, wy] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]] as const) {
          if (!wet(wx, wy) || !reaches(sim, boat, boat.x, boat.y, wx, wy)) continue;
          bd = d;
          best = { x: wx + 0.5, y: wy + 0.5, lx: tx + 0.5, ly: ty + 0.5 };
          break;
        }
      }
    }
  }
  return best;
}

/** Sets everyone aboard (or, with crew, its crew) down on dry ground beside the ship, nearest to (x, y). */
function disembark(sim: Sim, boat: Unit, x: number, y: number, crew = false) {
  const riders = (crew ? boat.crew : boat.cargo) ?? [];
  if (!riders.length) return;
  const open: { x: number; y: number; d: number }[] = [];
  for (let ty = Math.floor(boat.y) - 3; ty <= Math.floor(boat.y) + 3; ty++) {
    for (let tx = Math.floor(boat.x) - 3; tx <= Math.floor(boat.x) + 3; tx++) {
      if (wet(tx, ty) || blockedCell(sim, tx, ty, boat.owner)) continue;
      if (Math.hypot(tx + 0.5 - boat.x, ty + 0.5 - boat.y) > 3) continue;
      open.push({ x: tx + 0.5, y: ty + 0.5, d: Math.hypot(tx + 0.5 - x, ty + 0.5 - y) });
    }
  }
  if (!open.length) {
    setNote(sim, boat.owner, "No room to land here");
    return;
  }
  open.sort((a, b) => a.d - b.d);
  // keep the party on one shore: only ground joined to the chosen spot
  const first = open[0]!;
  const spots = open.filter((s) => connected(sim, first.x, first.y, Math.floor(s.x), Math.floor(s.y), boat.owner));
  riders.forEach((u, i) => {
    const at = spots[i % spots.length]!;
    u.aboard = false;
    u.x = at.x + (i >= spots.length ? 0.2 : 0);
    u.y = at.y;
    u.order = { t: "idle" };
    u.path = [];
    u.goalKey = "";
    sim.units.push(u);
  });
  if (crew) boat.crew = [];
  else boat.cargo = [];
  sim.uiDirty = true;
}

/** Send people to a transport, bringing it in to shore if they cannot reach it where it is. */
export function orderBoard(sim: Sim, p: PlayerId, boat: Unit, riders: Unit[]) {
  let room = HOLD - loadOf(boat);
  const going = riders.filter((u) => !naval(u.kind) && (room -= berth(u.kind)) >= 0);
  const lead = going[0];
  if (!lead) {
    setNote(sim, p, "The transport is full");
    return;
  }
  const close = !!firingSpot(sim, lead, boat.x, boat.y, 0, 0, BOARD_REACH - 0.15);
  const mid = { x: (lead.x + boat.x) / 2, y: (lead.y + boat.y) / 2 };
  const meet = close ? null : landing(sim, boat, mid.x, mid.y, lead);
  if (!close && !meet) {
    setNote(sim, p, "The transport cannot reach your shore");
    return;
  }
  if (meet) {
    boat.order = { t: "move", x: meet.x, y: meet.y, hunt: false };
    boat.path = [];
    boat.goalKey = "";
  }
  for (const u of going) {
    u.order = { t: "board", id: boat.id, x: meet?.lx ?? u.x, y: meet?.ly ?? u.y };
    u.path = [];
    u.goalKey = "";
  }
  if (going.length < riders.length) setNote(sim, p, `Room for ${going.length} of ${riders.length}`);
}

/** Sail to the shore nearest (x, y) and put everyone off. */
export function orderUnload(sim: Sim, p: PlayerId, boat: Unit, x: number, y: number) {
  const at = landing(sim, boat, x, y);
  if (!at) {
    setNote(sim, p, "No shore the ship can reach");
    return false;
  }
  boat.order = { t: "unload", x: at.x, y: at.y, lx: at.lx, ly: at.ly };
  boat.path = [];
  boat.goalKey = "";
  return true;
}

export function unloadSelected(sim: Sim, p: PlayerId) {
  for (const boat of selectedUnits(sim, p)) if (boat.cargo?.length) orderUnload(sim, p, boat, boat.x, boat.y);
  sim.uiDirty = true;
}

// ── ships' crews ───────────────────────────────────────────────────────────────────────────

/** Whether a ship has the crew it needs to sail (ships that need none always do). */
export function manned(u: Unit) {
  const c = CREW[u.kind];
  return !c || (u.crew?.length ?? 0) >= c.need;
}

/** A finished dock of the ship's own side that it lies by (within 6 tiles): crew can go aboard from it. */
function dockBy(sim: Sim, ship: Unit) {
  let best: Building | null = null;
  let bd = 6;
  for (const b of sim.buildings) {
    if (b.kind !== "dock" || b.owner !== ship.owner || b.hp <= 0 || b.progress < 1) continue;
    const d = distToRect(ship.x, ship.y, b.tx, b.ty, BUILDINGS.dock.w, BUILDINGS.dock.h);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

/** How near a ship its crew go aboard (as near as they are set down from it). */
const CREW_REACH = 2.9;

/** Where one of the crew walks to go aboard: the shore beside the ship, or else the dock it lies by. */
function gangway(sim: Sim, u: Unit, ship: Unit) {
  const near = firingSpot(sim, u, ship.x, ship.y, 0, 0, CREW_REACH - 0.15);
  if (near) return { ...near, dock: null };
  const dock = dockBy(sim, ship);
  const stand = dock && standBy(sim, u, dock.tx, dock.ty, BUILDINGS.dock.w, BUILDINGS.dock.h);
  return stand ? { ...stand, dock } : null;
}

/** How many are on their way to crew a ship. */
const crewComing = (sim: Sim, ship: Unit) => sim.units.filter((u) => u.order.t === "crew" && u.order.id === ship.id && u.hp > 0).length;

/** What a ship still wants, said for its owner. */
function crewWant(ship: Unit) {
  const c = CREW[ship.kind]!;
  const short = c.need - (ship.crew?.length ?? 0);
  const who = ship.kind === "fisher" ? (short === 1 ? "a villager" : `${short} villagers`) : `${short} soldier${short === 1 ? "" : "s"}`;
  return `Your ${UNITS[ship.kind].name.toLowerCase()} needs ${who} aboard to sail: pick ${ship.kind === "fisher" ? "Folk" : "Levies or Archers"} and tap it`;
}

/**
 * Calls the nearest of a ship's own people who can crew it and are free to come aboard: idle ones,
 * and with `pull`, Folk at work too. Returns how many were called.
 */
export function callCrew(sim: Sim, ship: Unit, pull = false) {
  const c = CREW[ship.kind];
  if (!c || ship.hp <= 0) return 0;
  let want = c.need - (ship.crew?.length ?? 0) - crewComing(sim, ship);
  if (want <= 0) return 0;
  const free = (u: Unit) => {
    if (u.owner !== ship.owner || u.hp <= 0 || u.aboard || u.onWall || !c.takes.includes(u.kind)) return false;
    if (u.order.t === "idle") return true;
    return pull && u.kind === "villager" && (u.order.t === "gather" || u.order.t === "drop");
  };
  const near = sim.units
    .filter(free)
    .map((u) => ({ u, d: Math.hypot(u.x - ship.x, u.y - ship.y) }))
    .filter((q) => q.d < 40)
    .sort((a, b) => a.d - b.d);
  let sent = 0;
  for (const { u } of near) {
    if (want <= 0) break;
    if (!gangway(sim, u, ship)) continue;
    u.order = { t: "crew", id: ship.id };
    u.path = [];
    u.goalKey = "";
    u.stuck = 0;
    want--;
    sent++;
  }
  return sent;
}

/** Sends people to crew a ship. */
function orderCrew(sim: Sim, p: PlayerId, ship: Unit, people: Unit[]) {
  const c = CREW[ship.kind]!;
  const room = c.need - (ship.crew?.length ?? 0) - crewComing(sim, ship);
  if (room <= 0) {
    setNote(sim, p, "Its crew is on the way");
    return;
  }
  const going = people.filter((u) => c.takes.includes(u.kind)).slice(0, room);
  for (const u of going) {
    u.order = { t: "crew", id: ship.id };
    u.path = [];
    u.goalKey = "";
    u.stuck = 0;
    u.onWall = false;
  }
  setNote(sim, p, `${going.length} going aboard`);
}

/** Calls crew for the chosen ships that lack it, taking Folk from their work if need be. */
export function findCrew(sim: Sim, p: PlayerId) {
  let sent = 0;
  let short = 0;
  for (const ship of selectedUnits(sim, p)) {
    if (manned(ship)) continue;
    sent += callCrew(sim, ship, true);
    const c = CREW[ship.kind]!;
    if ((ship.crew?.length ?? 0) + crewComing(sim, ship) < c.need) short++;
  }
  setNote(sim, p, short ? (sent ? `${sent} going aboard, but not enough free nearby` : "No one free nearby to crew it") : `${sent} going aboard`);
  sim.uiDirty = true;
}

/** The chosen ships sail to the nearest shore and set their crews down (a ship short of crew does it where it is). */
export function crewAshore(sim: Sim, p: PlayerId) {
  for (const ship of selectedUnits(sim, p)) {
    if (!ship.crew?.length) continue;
    if (!manned(ship)) {
      disembark(sim, ship, ship.x, ship.y, true);
      continue;
    }
    const at = landing(sim, ship, ship.x, ship.y);
    if (!at) {
      setNote(sim, p, "No shore the ship can reach");
      continue;
    }
    ship.order = { t: "unload", x: at.x, y: at.y, lx: at.lx, ly: at.ly, crew: true };
    ship.path = [];
    ship.goalKey = "";
  }
  sim.uiDirty = true;
}

// ── shelter in a siege ─────────────────────────────────────────────────────────────────────

/** Whether a building takes this unit in now: its own side's, finished, standing, the right kind, with room. */
export function shelters(b: Building, u: { kind: UnitKind; owner: PlayerId }) {
  const s = SHELTER[b.kind];
  return !!s && b.owner === u.owner && b.hp > 0 && b.progress >= 1 && s.takes.includes(u.kind) && (b.inside?.length ?? 0) < s.room;
}

/**
 * The nearest shelter with room for this unit, within `reach` tiles (and not `not`): a Hall, Castle
 * or Tower if one has room, and only if none has a Cottage or Manor.
 */
function shelterFor(sim: Sim, u: Unit, reach = Infinity, not?: Building) {
  let best: Building | null = null;
  let bd = reach;
  let spare: Building | null = null;
  let sd = reach;
  for (const b of sim.buildings) {
    if (b === not || !shelters(b, u)) continue;
    const s = BUILDINGS[b.kind];
    const d = distToRect(u.x, u.y, b.tx, b.ty, s.w, s.h);
    if (SHELTER[b.kind]!.last) {
      if (d < sd) {
        sd = d;
        spare = b;
      }
    } else if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best ?? spare;
}

/** Whether soldiers or warships of another side, who could hurt Folk, are within r of a point. */
function danger(sim: Sim, owner: PlayerId, x: number, y: number, r: number) {
  for (const o of sim.units) {
    if (o.hp <= 0 || !fights(o.kind) || allied(sim, owner, o.owner)) continue;
    if (Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r && Math.hypot(o.x - x, o.y - y) <= r) return true;
  }
  return false;
}

/** when each kingdom was last told of an alarm or an all-clear, so as not to keep saying so */
const told = new WeakMap<Sim, Record<string, number>>();
function tell(sim: Sim, p: PlayerId, key: string, text: string, every = 12) {
  const at = told.get(sim) ?? {};
  told.set(sim, at);
  if (sim.clock - (at[`${p}${key}`] ?? -1e9) < every) return;
  at[`${p}${key}`] = sim.clock;
  setNote(sim, p, text);
}

/** Sends Folk running for a shelter because enemies are near: once all is clear they go back to what they were doing. */
function raiseAlarm(sim: Sim, u: Unit, b: Building) {
  if (!u.alarm) {
    u.fled = u.order.t === "shelter" ? u.fled : u.order;
    u.alarm = true;
  }
  u.order = { t: "shelter", id: b.id };
  u.path = [];
  u.goalKey = "";
}

/** Takes a unit inside a building, off the map. */
function enter(sim: Sim, u: Unit, b: Building) {
  (b.inside ??= []).push(u);
  // (taken out of the list of those on the map at the end of this step, like those boarding a ship)
  u.aboard = true;
  u.onWall = false;
  u.order = { t: "idle" };
  u.path = [];
  u.goalKey = "";
  b.calm = 0;
  if (sim.sel[u.owner]?.units.includes(u.id)) sim.sel[u.owner]!.units = sim.sel[u.owner]!.units.filter((id) => id !== u.id);
  sim.uiDirty = true;
}

/**
 * Lets people out of a building onto open ground round it: those `which` picks (everyone, by
 * default). Folk sent in by the alarm go back to what they were doing. With `force` they come out
 * even with nowhere to stand (the building has fallen). Returns those let out.
 */
function letOut(sim: Sim, b: Building, which: (u: Unit) => boolean = () => true, force = false) {
  const going = (b.inside ?? []).filter(which);
  if (!going.length) return [];
  const s = BUILDINGS[b.kind];
  const open: { x: number; y: number }[] = [];
  for (let r = 1; r <= 4 && open.length < going.length; r++) {
    for (let ty = b.ty - r; ty < b.ty + s.h + r; ty++) {
      for (let tx = b.tx - r; tx < b.tx + s.w + r; tx++) {
        const ring = Math.max(b.tx - tx, tx - (b.tx + s.w - 1), b.ty - ty, ty - (b.ty + s.h - 1));
        if (ring !== r || wet(tx, ty) || blockedCell(sim, tx, ty, b.owner)) continue;
        open.push({ x: tx + 0.5, y: ty + 0.5 });
      }
    }
  }
  if (!open.length && !force) return [];
  going.forEach((u, i) => {
    const at = open.length ? open[i % open.length]! : { x: b.tx + s.w / 2, y: b.ty + s.h / 2 };
    u.aboard = false;
    u.x = at.x + (i >= open.length ? 0.15 * (i % 3) : 0);
    u.y = at.y;
    u.order = u.alarm && u.fled ? u.fled : { t: "idle" };
    u.alarm = false;
    u.held = false;
    u.fled = undefined;
    u.path = [];
    u.goalKey = "";
    sim.units.push(u);
  });
  b.inside = (b.inside ?? []).filter((u) => !going.includes(u));
  sim.uiDirty = true;
  return going;
}

/** A fallen shelter: everyone inside comes out, and Folk run for the next one if enemies are still about. */
function shelterFell(sim: Sim, b: Building) {
  if (!b.inside?.length) return;
  const out = letOut(sim, b, () => true, true);
  let ran = false;
  for (const u of out) {
    if (u.kind !== "villager" || !danger(sim, u.owner, u.x, u.y, 10)) continue;
    const next = shelterFor(sim, u, Infinity, b);
    if (next) {
      raiseAlarm(sim, u, next);
      ran = true;
    }
  }
  setNote(sim, b.owner, `Your ${BUILDINGS[b.kind].name.toLowerCase()} has fallen: ${ran ? "those inside run for the next shelter" : "those inside are out"}`);
}

/** Folk (or the chosen people) go into the nearest shelter with room for them. From the button, they come out again when all is clear. */
export function takeShelter(sim: Sim, p: PlayerId) {
  const who = selectedUnits(sim, p).filter((u) => !naval(u.kind));
  let sent = 0;
  for (const u of who) {
    const b = shelterFor(sim, u);
    if (!b) continue;
    if (u.kind === "villager") {
      raiseAlarm(sim, u, b);
      u.held = true;
    } else {
      u.order = { t: "shelter", id: b.id };
      u.path = [];
      u.goalKey = "";
    }
    sent++;
  }
  setNote(sim, p, sent ? (sent < who.length ? "Not all of them have a shelter with room" : "Into shelter: Let out sends them back") : "No shelter with room for them");
  sim.uiDirty = true;
}

/** Rings the bell at the chosen Hall or Castle: Folk round about run for shelter (and come out once all is clear). */
export function ringBell(sim: Sim, p: PlayerId) {
  const b = sim.sel[p].building !== null ? buildingById(sim, sim.sel[p].building) : undefined;
  if (!b || b.owner !== sim.lead[p] || !central(b.kind) || b.progress < 1) return;
  const s = BUILDINGS[b.kind];
  let sent = 0;
  for (const u of sim.units) {
    if (u.owner !== b.owner || u.kind !== "villager" || u.hp <= 0 || u.aboard || u.order.t === "shelter") continue;
    if (distToRect(u.x, u.y, b.tx, b.ty, s.w, s.h) > 22) continue;
    const to = shelterFor(sim, u);
    if (to) {
      raiseAlarm(sim, u, to);
      u.held = true;
      sent++;
    }
  }
  ping(sim, "raise");
  setNote(sim, p, sent ? `The bell rings: ${sent} Folk run for shelter. Let out sends them back` : "No Folk near to call in");
  sim.uiDirty = true;
}

/** Lets everyone out of the chosen building. */
export function letOutAll(sim: Sim, p: PlayerId) {
  const b = sim.sel[p].building !== null ? buildingById(sim, sim.sel[p].building) : undefined;
  if (!b || b.owner !== sim.lead[p] || !b.inside?.length) return;
  const out = letOut(sim, b);
  setNote(sim, p, out.length ? `${out.length} come out` : "No room outside to come out");
}

function stepUnit(sim: Sim, u: Unit, dt: number) {
  if (u.hp <= 0) return;
  u.cd = Math.max(0, u.cd - dt);
  u.flash = Math.max(0, u.flash - dt);
  const spec = { ...unitStats(sim, u.owner, u.kind), cd: UNITS[u.kind].cd, siege: UNITS[u.kind].siege };
  const ship = naval(u.kind);
  // a ship without its full crew lies where it is, keeping its orders for when they come aboard
  if (ship && !manned(u)) {
    u.path = [];
    return;
  }
  // archers and bombards on high ground shoot a tile farther
  if (shoots(u.kind) && !ship && onHigh(u.x, u.y)) spec.range += 1;
  // and from up on a wall, a tile farther too
  if (u.onWall) {
    spec.range += 1;
    if (!wallTop(sim, u.owner, Math.floor(u.x), Math.floor(u.y))) {
      // the wall has gone from under it
      u.onWall = false;
      hurtUnit(sim, u, 10);
      if (u.hp <= 0) return;
    } else {
      const o = u.order;
      if (o.t === "move") {
        // along the wall if the spot is on it; anywhere else, down to the ground first
        if (wallTop(sim, u.owner, Math.floor(o.x), Math.floor(o.y))) u.order = { t: "wall", x: o.x, y: o.y };
        else climbDown(sim, u, o.x, o.y);
      } else if (o.t !== "idle" && o.t !== "wall" && o.t !== "attack") climbDown(sim, u, u.x, u.y);
    }
  }

  // whoever just hurt a soldier gets an answer, unless it was told to go somewhere
  if (u.hitBy && u.hitBy.at !== u.answered) {
    const hit = u.hitBy;
    u.answered = hit.at;
    const o = u.order;
    // Folk turn on a wild animal that goes for them, then get back to work
    const folkVsBeast = hit.kind === "animal" && u.kind === "villager" && o.t !== "board" && !(o.t === "attack" && o.kind === "animal");
    if (sim.clock - hit.at < 3 && (folkVsBeast || (fights(u.kind) && (o.t === "idle" || (o.t === "move" && o.hunt) || (o.t === "attack" && o.kind === "building" && hit.kind !== "building"))))) {
      const foe = answerable(sim, u, hit);
      if (foe) {
        const resume = folkVsBeast ? null : o.t === "move" ? { x: o.x, y: o.y, hunt: true } : o.t === "idle" ? { x: u.x, y: u.y, hunt: true } : null;
        u.order = { t: "attack", kind: hit.kind, id: hit.id, resume, after: o.t === "attack" || (folkVsBeast && o.t !== "idle") ? o : undefined };
        u.path = [];
        u.goalKey = "";
      }
    }
  }

  if (u.order.t === "idle" && fights(u.kind)) {
    const foe = nearestEnemy(sim, u, ship ? spec.range + 0.2 : Math.max(3.3, spec.range + 0.6));
    if (foe) u.order = { t: "attack", kind: "unit", id: foe.id, resume: u.sentry ? { x: u.x, y: u.y, hunt: true } : null };
    // soldiers deal with wolves and angry boar that come near
    const beast = foe || ship ? null : nearestBeast(sim, u.x, u.y, Math.max(3.6, spec.range + 0.6));
    if (beast) u.order = { t: "attack", kind: "animal", id: beast.id, resume: { x: u.x, y: u.y, hunt: true } };
  }

  if (u.sentry && u.order.t === "idle" && fights(u.kind)) defend(sim, u);
  // a sentry with a route walks it, there and back, when nothing needs seeing to
  if (u.sentry && u.route && u.route.length > 1 && u.order.t === "idle") walkRoute(sim, u);

  if (u.order.t === "wall") {
    const o = u.order;
    if (u.kind !== "archer") {
      u.order = { t: "move", x: o.x, y: o.y, hunt: false };
      return;
    }
    if (!u.onWall) {
      // up at the bit of wall nearest the spot, from the ground beside it (or any bit already beside them)
      const by = topNear(sim, u.owner, u.x, u.y);
      const top = by && Math.hypot(u.x - by.x - 0.5, u.y - by.y - 0.5) < 1.3 ? by : topNear(sim, u.owner, o.x, o.y);
      if (!top) {
        u.order = { t: "move", x: o.x, y: o.y, hunt: false };
        return;
      }
      if (Math.hypot(u.x - top.x - 0.5, u.y - top.y - 0.5) < 1.3) {
        u.onWall = true;
        u.x = top.x + 0.5;
        u.y = top.y + 0.5;
        u.path = [];
        u.goalKey = "";
        if (Math.hypot(top.x + 0.5 - o.x, top.y + 0.5 - o.y) < 0.8) u.order = { t: "idle" };
        return;
      }
      const stand = nearestStand(sim, u.owner, u.x, u.y, top.x, top.y, 1, 1);
      if (stand) moveToward(sim, u, stand.x, stand.y, dt);
      else u.order = { t: "idle" };
      return;
    }
    // along the top, shooting at anyone who comes within reach on the way
    const foe = nearestEnemy(sim, u, spec.range + 0.2);
    if (foe) {
      u.order = { t: "attack", kind: "unit", id: foe.id, resume: { x: o.x, y: o.y, hunt: true } };
      return;
    }
    if (moveToward(sim, u, o.x, o.y, dt) || (!u.path.length && Math.hypot(u.x - o.x, u.y - o.y) > 1.5 && u.repath > 0.3)) u.order = { t: "idle" };
    return;
  }

  if (u.order.t === "move" && u.order.hunt && fights(u.kind)) {
    const foe = nearestEnemy(sim, u, 4.4);
    const beast = foe || ship ? null : nearestBeast(sim, u.x, u.y, 4.4);
    if (foe) {
      u.order = { t: "attack", kind: "unit", id: foe.id, resume: { x: u.order.x, y: u.order.y, hunt: true } };
    } else if (beast) u.order = { t: "attack", kind: "animal", id: beast.id, resume: { x: u.order.x, y: u.order.y, hunt: true } };
  }

  if (u.order.t === "move" && u.order.hunt && u.kind !== "villager" && !unarmed(u.kind)) {
    const notice = ship ? spec.range : 3.5;
    const near = sim.buildings.find((b) => !allied(sim, u.owner, b.owner) && b.hp > 0 && !BUILDINGS[b.kind].wall && distToRect(u.x, u.y, b.tx, b.ty, BUILDINGS[b.kind].w, BUILDINGS[b.kind].h) < notice);
    if (near) u.order = { t: "attack", kind: "building", id: near.id, resume: { x: u.order.x, y: u.order.y, hunt: true } };
  }

  // Folk at work see soldiers coming and run for the nearest shelter (checked a few times a second)
  if (u.kind === "villager" && !u.alarm && u.order.t !== "shelter" && u.order.t !== "board" && !(u.order.t === "attack" && u.order.kind !== "animal") && (u.id + Math.round(sim.clock * 30)) % 8 === 0 && danger(sim, u.owner, u.x, u.y, 5)) {
    const b = shelterFor(sim, u, 16);
    if (b) {
      raiseAlarm(sim, u, b);
      tell(sim, u.owner, "alarm", "Enemies near: Folk run for shelter");
    }
  }

  if (u.order.t === "shelter") {
    let b = buildingById(sim, u.order.id);
    if (!b || !shelters(b, u)) {
      // gone, or full: the next one, or back out to work if there is none
      b = shelterFor(sim, u, u.alarm ? 24 : Infinity, b) ?? undefined;
      if (b) u.order = { t: "shelter", id: b.id };
      else {
        u.order = u.alarm && u.fled ? u.fled : { t: "idle" };
        u.alarm = false;
        u.fled = undefined;
      }
      return;
    }
    const sb = BUILDINGS[b.kind];
    if (distToRect(u.x, u.y, b.tx, b.ty, sb.w, sb.h) < REACH + 0.15) return enter(sim, u, b);
    const stand = nearestStand(sim, u.owner, u.x, u.y, b.tx, b.ty, sb.w, sb.h);
    if (stand) moveToward(sim, u, stand.x, stand.y, dt);
    else u.order = { t: "idle" };
    return;
  }

  if (u.order.t === "gather") {
    const id = u.order.node;
    const n = nodeById(sim, id);
    if (!n) {
      const spent = anyNode(sim, id);
      const next = spent ? nextNode(sim, u, spent.kind) : null;
      u.order = next ? { t: "gather", node: next.id } : u.carry > 0 ? { t: "drop", node: id } : { t: "idle" };
      return;
    }
    // (another's field or mine is not ours to work)
    if (n.farm && farmOwner(sim, n) !== u.owner) {
      u.order = u.carry > 0 ? { t: "drop", node: id } : { t: "idle" };
      return;
    }
    const near = n.farm
      ? distToRect(u.x, u.y, n.x, n.y, 2, 2) < REACH
      : distToRect(u.x, u.y, n.x, n.y, 1, 1) < REACH;
    if (near) {
      u.path = [];
      if (u.carryType !== n.kind) u.carry = 0;
      const rate = (n.sea
        ? FISH_RATE * (has(sim, u.owner, "nets") ? 1.4 : 1)
        : (n.mine ? mineRate(sim, u.owner, n.kind === "gold" ? "gold" : "stone") : n.farm ? FARM_RATE * cropYield(sim.clock) : GATHER[n.kind] * (n.meat ? 1.3 : 1)) * (has(sim, u.owner, "tools") ? 1.3 : 1)) * workBonus(sim, u.owner, n);
      const space = Math.max(0, spec.carry - u.carry);
      let got = Math.min(space, rate * dt);
      if (!n.farm) got = Math.min(got, n.amount);
      if (!n.farm) n.amount = Math.max(0, n.amount - got);
      u.carry += got;
      u.carryType = n.kind === "food" ? "food" : n.kind;
      if (n.kind === "wood") u.fx = n.x + 0.5 - u.x;
      if (u.carry >= spec.carry - 0.01) u.order = { t: "drop", node: n.id };
      if (!n.farm && n.amount <= 0) {
        sim.mapVer++;
        n.grew = sim.clock;
        burst(sim, n.x + 0.5, n.y + 0.5, "#6b8f4e", 6);
        if (u.carry > 0) u.order = { t: "drop", node: n.id };
        else u.order = { t: "idle" };
      }
    } else {
      const stand = n.sea
        ? reaches(sim, u, u.x, u.y, n.x, n.y) ? { x: n.x + 0.5, y: n.y + 0.5 } : null
        : nearestStand(sim, u.owner, u.x, u.y, n.x, n.y, n.farm ? 2 : 1, n.farm ? 2 : 1);
      if (stand) moveToward(sim, u, stand.x, stand.y, dt);
      else {
        const other = nextNode(sim, u, n.kind);
        u.order = other && other.id !== n.id ? { t: "gather", node: other.id } : { t: "idle" };
      }
    }
    return;
  }

  if (u.order.t === "drop") {
    const hall = dropSite(sim, u);
    if (!hall) {
      u.order = { t: "idle" };
      return;
    }
    const size = BUILDINGS[hall.kind];
    if (distToRect(u.x, u.y, hall.tx, hall.ty, size.w, size.h) < (ship ? 1.2 : REACH)) {
      if (u.carryType && u.carry > 0) {
        // into the stores, as far as there is room
        const load = Math.round(u.carry);
        const amt = Math.min(load, roomFor(sim, u.owner, u.carryType));
        if (amt > 0) {
          sim.res[u.owner][u.carryType] += amt;
          sim.stats[u.owner].gathered[u.carryType] += amt;
          floatText(sim, u.x, u.y, `+${amt}`, "#e2b045");
          ping(sim, "coin");
        }
        if (load > amt) {
          // no room for the rest: wait here with it until there is (a new Storehouse, or some spent)
          u.carry = load - amt;
          fullNote(sim, u.owner, u.carryType, u.x, u.y);
          return;
        }
      }
      u.carry = 0;
      const backId = u.order.node;
      const spent = anyNode(sim, backId);
      const back = nodeById(sim, backId) ?? (spent ? nextNode(sim, u, spent.kind) : null);
      u.order = back ? { t: "gather", node: back.id } : { t: "idle" };
    } else {
      const stand = standBy(sim, u, hall.tx, hall.ty, size.w, size.h);
      if (stand) moveToward(sim, u, stand.x, stand.y, dt);
    }
    return;
  }

  if (u.order.t === "crew") {
    const boat = unitById(sim, u.order.id);
    const c = boat ? CREW[boat.kind] : undefined;
    if (!boat || !c || boat.owner !== u.owner || boat.hp <= 0 || !c.takes.includes(u.kind) || (boat.crew?.length ?? 0) >= c.need) {
      u.order = { t: "idle" };
      return;
    }
    const dock = dockBy(sim, boat);
    if (Math.hypot(boat.x - u.x, boat.y - u.y) <= CREW_REACH || (dock && distToRect(u.x, u.y, dock.tx, dock.ty, BUILDINGS.dock.w, BUILDINGS.dock.h) < 1.2)) {
      (boat.crew ??= []).push(u);
      u.order = { t: "idle" };
      u.path = [];
      u.goalKey = "";
      u.aboard = true;
      if (manned(boat)) burst(sim, boat.x, boat.y, "#9fd8ff", 5);
      sim.uiDirty = true;
      return;
    }
    const near = gangway(sim, u, boat);
    if (!near || u.stuck > 3) {
      tell(sim, u.owner, "nocrew", `They cannot reach the ${UNITS[boat.kind].name.toLowerCase()} from here`, 6);
      u.order = { t: "idle" };
      return;
    }
    moveToward(sim, u, near.x, near.y, dt);
    return;
  }

  if (u.order.t === "board") {
    const boat = unitById(sim, u.order.id);
    if (!boat || boat.owner !== u.owner || loadOf(boat) + berth(u.kind) > HOLD) {
      if (boat) setNote(sim, u.owner, "The transport is full");
      u.order = { t: "idle" };
      return;
    }
    if (Math.hypot(boat.x - u.x, boat.y - u.y) <= BOARD_REACH) {
      (boat.cargo ??= []).push(u);
      u.order = { t: "idle" };
      u.path = [];
      u.goalKey = "";
      u.aboard = true;
      sim.uiDirty = true;
      return;
    }
    const near = firingSpot(sim, u, boat.x, boat.y, 0, 0, BOARD_REACH - 0.15);
    moveToward(sim, u, near?.x ?? u.order.x, near?.y ?? u.order.y, dt);
    return;
  }

  if (u.order.t === "unload") {
    const there = Math.hypot(u.x - u.order.x, u.y - u.order.y) < 0.4;
    if (there || moveToward(sim, u, u.order.x, u.order.y, dt) || u.stuck > 0.4) {
      disembark(sim, u, u.order.lx, u.order.ly, !!u.order.crew);
      u.order = { t: "idle" };
    }
    return;
  }

  if (u.order.t === "build") {
    const b = buildingById(sim, u.order.id);
    if (!b || (b.progress >= 1 && b.hp >= maxHp(sim, b.owner, b.kind))) {
      if (b && b.progress >= 1) burst(sim, u.x, u.y, "#e2b045", 4);
      const field = b?.kind === "farm" || b?.kind === "mine" ? sim.nodes.find((n) => n.farm && n.x === b.tx && n.y === b.ty) : undefined;
      const site = nextSite(sim, u);
      u.order = site ? { t: "build", id: site.id } : field ? { t: "gather", node: field.id } : { t: "idle" };
      return;
    }
    const specB = BUILDINGS[b.kind];
    if (distToRect(u.x, u.y, b.tx, b.ty, specB.w, specB.h) < REACH) {
      u.path = [];
      b.work += 1;
    } else {
      const stand = nearestStand(sim, u.owner, u.x, u.y, b.tx, b.ty, specB.w, specB.h);
      if (stand) moveToward(sim, u, stand.x, stand.y, dt);
      else {
        const site = nextSite(sim, u);
        u.order = site && site.id !== b.id ? { t: "build", id: site.id } : { t: "idle" };
      }
    }
    return;
  }

  if (u.order.t === "attack") {
    const resume = u.order.resume;
    if (u.order.kind === "animal") {
      const target = animalById(sim, u.order.id);
      if (!target || ship) {
        u.order = u.order.after ?? (resume ? { t: "move", ...resume } : { t: "idle" });
        return;
      }
      // Folk hunt with thrown spears
      const folk = u.kind === "villager";
      const range = folk ? 2.8 : spec.range;
      const d = Math.hypot(target.x - u.x, target.y - u.y);
      u.fx = target.x - u.x;
      u.fy = target.y - u.y;
      if (d <= range + 0.25) {
        u.path = [];
        if (u.cd <= 0) {
          const dmg = folk ? 6 : spec.dmg;
          if (folk || shoots(u.kind)) launchArrow(sim, u.owner, u.x, u.y, "animal", target.id, dmg, false, { kind: "unit", id: u.id });
          else hurtAnimal(sim, target, dmg, u);
          u.cd = spec.cd;
        }
      } else if (d > 16 && !u.order.after) {
        // it got away
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
      } else moveToward(sim, u, target.x, target.y, dt);
      return;
    }
    if (u.order.kind === "unit") {
      const target = unitById(sim, u.order.id);
      if (!target) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
        return;
      }
      const d = Math.hypot(target.x - u.x, target.y - u.y);
      u.fx = target.x - u.x;
      u.fy = target.y - u.y;
      // from a wall, an archer only shoots what is within reach: it does not come down to chase
      if (u.onWall && d > spec.range + 0.25) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
        return;
      }
      if (d <= spec.range + 0.25) {
        u.path = [];
        if (u.cd <= 0 && spec.dmg > 0) {
          const hit = spec.dmg * vs(u.kind, target.kind);
          if (shoots(u.kind)) launchArrow(sim, u.owner, u.x, u.y, "unit", target.id, hit, u.kind === "bombard", { kind: "unit", id: u.id });
          else hurtUnit(sim, target, hit, { kind: "unit", id: u.id }, u.owner);
          u.cd = spec.cd;
        }
      } else if (naval(target.kind) === ship && reaches(sim, u, u.x, u.y, Math.floor(target.x), Math.floor(target.y))) {
        moveToward(sim, u, target.x, target.y, dt);
      } else {
        // the target is over water, on land (for a ship) or behind walls
        const spot = ship || naval(target.kind) ? firingSpot(sim, u, target.x, target.y, 0, 0, spec.range + 0.25) : null;
        if (spot) moveToward(sim, u, spot.x, spot.y, dt);
        else if (!ship && !naval(target.kind)) breach(sim, u, target.x, target.y);
        else u.order = resume ? { t: "move", ...resume } : { t: "idle" };
      }
    } else {
      const target = buildingById(sim, u.order.id);
      if (!target) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
        return;
      }
      const specB = BUILDINGS[target.kind];
      const d = distToRect(u.x, u.y, target.tx, target.ty, specB.w, specB.h);
      const reach = Math.max(spec.range, REACH);
      if (u.onWall && d > reach) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
        return;
      }
      if (d <= reach) {
        u.path = [];
        if (u.cd <= 0 && spec.dmg > 0) {
          const dmg = spec.dmg * spec.siege * tough(u.kind, target.kind);
          if (shoots(u.kind)) launchArrow(sim, u.owner, u.x, u.y, "building", target.id, dmg, u.kind === "bombard", { kind: "unit", id: u.id });
          else hurtBuilding(sim, target, dmg, u.owner, { kind: "unit", id: u.id });
          u.cd = spec.cd;
        }
      } else if (ship) {
        const spot = firingSpot(sim, u, target.tx, target.ty, specB.w, specB.h, reach);
        if (spot) moveToward(sim, u, spot.x, spot.y, dt);
        else u.order = resume ? { t: "move", ...resume } : { t: "idle" };
      } else {
        const stand = nearestStand(sim, u.owner, u.x, u.y, target.tx, target.ty, specB.w, specB.h);
        // a dock may only be open to attack from further off, for those who shoot
        const spot = stand ?? (shoots(u.kind) ? firingSpot(sim, u, target.tx, target.ty, specB.w, specB.h, reach) : null);
        if (spot) moveToward(sim, u, spot.x, spot.y, dt);
        else breach(sim, u, target.tx + specB.w / 2, target.ty + specB.h / 2);
      }
    }
    return;
  }

  if (u.order.t === "move") {
    const goal = ship ? seaSpot(sim, u, u.order.x, u.order.y) : freeSpot(sim, u.order.x, u.order.y, u.owner);
    u.order.x = goal.x;
    u.order.y = goal.y;
    const arrived = moveToward(sim, u, goal.x, goal.y, dt) || (u.stuck > 0.4 && Math.hypot(u.x - goal.x, u.y - goal.y) < 1.2);
    if (arrived) u.order = { t: "idle" };
  }
}

function finishTech(sim: Sim, p: PlayerId, tech: TechKind) {
  const mine = [
    ...sim.units.filter((u) => u.owner === sim.lead[p]).flatMap((u) => [u, ...(u.cargo ?? []), ...(u.crew ?? [])]),
    ...sim.buildings.filter((b) => b.owner === sim.lead[p]).flatMap((b) => b.inside ?? []),
  ];
  const before = mine.map((u) => unitStats(sim, p, u.kind).hp);
  sim.tech[p].push(tech);
  const st = sim.stats[sim.lead[p]];
  if (tech === "age2") st.ages[0] = sim.clock;
  else if (tech === "age3") st.ages[1] = sim.clock;
  else st.techs++;
  // a tougher kind of unit gains the extra health straight away
  mine.forEach((u, i) => (u.hp += unitStats(sim, p, u.kind).hp - before[i]!));
  setNote(sim, p, tech === "age2" || tech === "age3" ? `You have reached the ${TECHS[tech].name}` : `${TECHS[tech].name} ready`);
  if (tech === "age2" || tech === "age3") {
    for (const other of IDS.slice(0, sim.count)) if (other !== p) setNote(sim, other, `${SEATS[p].name} reached the ${TECHS[tech].name}`);
  }
}

/** Workers mend a finished building, paying a share of its cost for the health they put back. */
function mend(sim: Sim, b: Building, full: number, dt: number) {
  const n = Math.min(REPAIR_CREW, b.work);
  const heal = Math.min(full - b.hp, dt * REPAIR_RATE * (1 + (n - 1) * 0.5));
  const worth = b.kind === "town" ? HALL_WORTH : BUILDINGS[b.kind].cost;
  const res = sim.res[b.owner];
  const bill: Cost = {};
  for (const k of Object.keys(worth) as Res[]) bill[k] = ((worth[k] ?? 0) * REPAIR_SHARE * heal) / full;
  if (!canAfford(res, bill)) {
    if ((sim.note[b.owner]?.t ?? 0) <= 0) setNote(sim, b.owner, `Repairs need ${Object.keys(worth).join(" and ")}`);
    return;
  }
  pay(res, bill);
  b.hp = Math.min(full, b.hp + heal);
}

function stepBuildings(sim: Sim, dt: number) {
  for (const b of sim.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    const full = maxHp(sim, b.owner, b.kind);
    if (b.progress >= 1 && b.work > 0 && b.hp < full) mend(sim, b, full, dt);
    if (b.progress < 1 && b.work > 0) {
      const n = Math.min(4, b.work);
      const before = b.progress;
      b.progress = Math.min(1, b.progress + (dt * n) / spec.build);
      // a foundation only blocks the way once work on it starts
      if (before <= FOUNDATION && b.progress > FOUNDATION) {
        sim.mapVer++;
        clearFoot(sim, b);
      }
      b.hp = Math.min(full, b.hp + (b.progress - before) * full);
      if (b.progress >= 1) {
        b.hp = full;
        if (spec.wall) sim.stats[b.owner].walls++;
        else sim.stats[b.owner].built++;
        if (b.kind === "farm" || b.kind === "mine") addFarmNode(sim, b);
        if (b.kind === "gate" || spec.bridge) sim.mapVer++;
        burst(sim, b.tx + spec.w / 2, b.ty + spec.h / 2, "#e2b045", 10);
        ping(sim, "raise");
      }
    }
    b.work = 0;
    if (b.progress < 1) continue;
    if (b.upgrade) {
      b.upgrade.left -= dt;
      if (b.upgrade.left <= 0 && b.kind === "store") {
        // a Storehouse enlarged: room for more of everything
        b.level = (b.level ?? 0) + 1;
        b.upgrade = null;
        burst(sim, b.tx + 1, b.ty + 1, "#e2b045", 12);
        ping(sim, "raise");
        setNote(sim, b.owner, `A storehouse is now a ${storeName(b.level).toLowerCase()}: room for ${storeKeeps(b.level)} of each`);
        sim.uiDirty = true;
      } else if (b.upgrade.left <= 0) {
        const gain = maxHp(sim, b.owner, "manor") - maxHp(sim, b.owner, b.kind);
        b.kind = "manor";
        b.hp += gain;
        b.upgrade = null;
        burst(sim, b.tx + 1, b.ty + 1, "#e2b045", 12);
        ping(sim, "raise");
        setNote(sim, b.owner, "A cottage has become a manor");
        sim.uiDirty = true;
      }
    }
    if (b.research) {
      b.research.left -= dt;
      if (b.research.left <= 0) {
        finishTech(sim, b.owner, b.research.tech);
        b.research = null;
        ping(sim, "raise");
      }
    }
    if (b.queue.length) {
      b.queue[0]!.left -= dt;
      if (b.queue[0]!.left <= 0) {
        const kind = b.queue[0]!.kind;
        b.queue.shift();
        const preferY = topHalf(b.owner) ? b.ty + spec.h + 0.2 : b.ty - 0.2;
        let made: Unit | null = null;
        if (naval(kind)) {
          const at = mooring(sim, { owner: b.owner, kind }, b.tx + spec.w / 2, preferY, b.tx, b.ty, spec.w, spec.h, true);
          if (at) made = spawnUnit(sim, b.owner, kind, at.x, at.y);
        } else {
          const spot = nearestStand(sim, b.owner, b.tx + spec.w / 2, preferY, b.tx, b.ty, spec.w, spec.h);
          const sx = spot?.x ?? b.tx + spec.w / 2;
          const sy = spot?.y ?? preferY;
          made = spawnUnit(sim, b.owner, kind, sx, sy);
          const toward = topHalf(b.owner) ? 1.4 : -1.4;
          made.order = { t: "move", x: sx, y: sy + toward, hunt: false };
        }
        if (made) {
          const st = sim.stats[b.owner];
          if (kind === "villager") st.folk++;
          else if (naval(kind)) st.ships++;
          else st.soldiers++;
        }
        if (made && b.rally) sendToRally(sim, made, b.rally);
        // a new ship calls for its crew: a villager for a fishing boat (even from work), free soldiers for a warship
        if (made && CREW[made.kind]) {
          callCrew(sim, made, made.kind === "fisher");
          if (!crewComing(sim, made)) tell(sim, b.owner, `crew${made.kind}`, crewWant(made), 8);
        }
        // the computer's soldiers stand guard where they are sent
        if (made && sim.ai[b.owner] && fights(made.kind)) {
          made.sentry = true;
          made.post = made.order.t === "move" ? { x: made.order.x, y: made.order.y } : { x: made.x, y: made.y };
        }
      }
    }
    // Folk who ran in by themselves come out once it has been quiet round about for a while
    // (those sent in by hand stay until let out)
    if (b.inside?.some((u) => u.alarm && !u.held)) {
      if (danger(sim, b.owner, b.tx + spec.w / 2, b.ty + spec.h / 2, 10)) b.calm = 0;
      else if ((b.calm = (b.calm ?? 0) + dt) > 5) {
        if (letOut(sim, b, (u) => !!u.alarm && !u.held).length) tell(sim, b.owner, "clear", "All clear: Folk go back to work", 6);
      }
    }
    if (spec.attack && b.cd > 0) b.cd -= dt;
    // a tower shoots only with archers in it
    if (spec.attack && b.cd <= 0 && (b.kind !== "tower" || b.inside?.some((c) => c.kind === "archer"))) {
      // a tower on a hill shoots a tile farther
      const reach = spec.attack.range + (onHigh(b.tx + spec.w / 2, b.ty + spec.h / 2) ? 1 : 0);
      let best: { kind: Target; id: number; d: number } | null = null;
      for (const u of sim.units) {
        if (u.hp <= 0 || u.aboard || allied(sim, b.owner, u.owner)) continue;
        const d = Math.hypot(u.x - (b.tx + spec.w / 2), u.y - (b.ty + spec.h / 2));
        if (d <= reach && (!best || d < best.d)) best = { kind: "unit", id: u.id, d };
      }
      if (!best) {
        const beast = nearestBeast(sim, b.tx + spec.w / 2, b.ty + spec.h / 2, reach);
        if (beast) best = { kind: "animal", id: beast.id, d: 0 };
      }
      if (!best && b.kind === "tower") {
        for (const o of sim.buildings) {
          if (o.hp <= 0 || allied(sim, b.owner, o.owner)) continue;
          const d = distToRect(b.tx + spec.w / 2, b.ty + spec.h / 2, o.tx, o.ty, BUILDINGS[o.kind].w, BUILDINGS[o.kind].h);
          if (d <= reach && (!best || d < best.d)) best = { kind: "building", id: o.id, d };
        }
      }
      if (best) {
        const aim = best.kind === "unit" ? unitById(sim, best.id) : undefined;
        const wall = best.kind === "building" ? buildingById(sim, best.id) : undefined;
        const hit = spec.attack.dmg * (aim ? vs(b.kind, aim.kind) : wall ? tough(b.kind, wall.kind) : 1);
        launchArrow(sim, b.owner, b.tx + spec.w / 2, b.ty + spec.h / 2, best.kind, best.id, hit, false, { kind: "building", id: b.id });
        b.cd = spec.attack.cd;
        // and an arrow from everyone inside who can shoot one, spread over the nearest foes
        const crew = (b.inside ?? []).filter((c) => c.kind === "villager" || c.kind === "archer");
        if (crew.length) {
          const cx = b.tx + spec.w / 2;
          const cy = b.ty + spec.h / 2;
          const foes = sim.units
            .filter((o) => o.hp > 0 && !o.aboard && !allied(sim, b.owner, o.owner) && Math.hypot(o.x - cx, o.y - cy) <= reach)
            .sort((m, n) => Math.hypot(m.x - cx, m.y - cy) - Math.hypot(n.x - cx, n.y - cy))
            .slice(0, 4);
          crew.forEach((c, i) => {
            const dmg = c.kind === "archer" ? unitStats(sim, b.owner, "archer").dmg : FOLK_ARROW;
            const foe = foes.length ? foes[i % foes.length]! : null;
            if (foe) launchArrow(sim, b.owner, cx, cy, "unit", foe.id, dmg * vs(c.kind, foe.kind), false, { kind: "building", id: b.id });
            else launchArrow(sim, b.owner, cx, cy, best!.kind, best!.id, dmg * (wall ? tough(c.kind, wall.kind) : 1), false, { kind: "building", id: b.id });
          });
        }
      }
    }
  }
}

function stepArrows(sim: Sim, dt: number) {
  for (const a of sim.arrows) {
    const speed = a.ball ? 6.5 : 9;
    if (a.kind === "unit" || a.kind === "animal") {
      const u = a.kind === "unit" ? unitById(sim, a.id) : animalById(sim, a.id);
      if (u) {
        a.tx = u.x;
        a.ty = u.y;
      }
    }
    const dx = a.tx - a.x;
    const dy = a.ty - a.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.22) {
      if (a.kind === "unit") {
        const u = unitById(sim, a.id);
        if (u) hurtUnit(sim, u, a.dmg, a.src, a.owner);
      } else if (a.kind === "animal") {
        const beast = animalById(sim, a.id);
        const by = a.src?.kind === "unit" ? unitById(sim, a.src.id) : undefined;
        if (beast) hurtAnimal(sim, beast, a.dmg, by);
      } else {
        const b = buildingById(sim, a.id);
        if (b) hurtBuilding(sim, b, a.dmg, a.owner, a.src);
      }
      burst(sim, a.tx, a.ty, a.ball ? "#ff9a3c" : "#f0e2c4", a.ball ? 10 : 4);
      a.dmg = -1;
    } else {
      a.x += (dx / d) * speed * dt;
      a.y += (dy / d) * speed * dt;
    }
  }
  sim.arrows = sim.arrows.filter((a) => a.dmg >= 0);
}

/** Whether two players may join up: each must have someone left to fight. */
export function canAlly(sim: Sim, a: PlayerId, b: PlayerId) {
  if (a === b || sim.out[a] || sim.out[b] || a >= sim.count || b >= sim.count) return false;
  const left = IDS.slice(0, sim.count).filter((p) => !sim.out[p]);
  const joined = (x: PlayerId, y: PlayerId) => allied(sim, x, y) || (x === a && y === b) || (x === b && y === a);
  // each of the two must still have an opponent afterwards
  return [a, b].every((x) => left.some((y) => !joined(x, y)));
}

export function setAlliance(sim: Sim, a: PlayerId, b: PlayerId, on: boolean) {
  for (const [x, y] of [[a, b], [b, a]] as const) {
    sim.allies[x] = on ? sim.allies[x] | (1 << y) : sim.allies[x] & ~(1 << y);
    sim.offers[x] &= ~(1 << y);
  }
  sim.breaks = sim.breaks.filter((k) => !((k.a === a && k.b === b) || (k.a === b && k.b === a)));
  sim.mapVer++;
  if (on) {
    // lay down arms: drop any attack the new friends had on each other
    const owner = (kind: Target, id: number) => (kind === "unit" ? unitById(sim, id)?.owner : kind === "building" ? buildingById(sim, id)?.owner : undefined);
    for (const u of sim.units) {
      if (u.order.t !== "attack" || (u.owner !== a && u.owner !== b)) continue;
      const them = owner(u.order.kind, u.order.id);
      if (them !== undefined && allied(sim, u.owner, them)) {
        u.order = { t: "idle" };
        u.path = [];
      }
    }
    sim.arrows = sim.arrows.filter((x) => {
      const them = owner(x.kind, x.id);
      return them === undefined || !allied(sim, x.owner, them);
    });
  }
  for (const p of IDS.slice(0, sim.count)) {
    const other = p === a ? b : p === b ? a : null;
    setNote(sim, p, other === null
      ? `${SEATS[a].name} and ${SEATS[b].name} ${on ? "are now allies" : "are no longer allies"}`
      : on ? `You are allied with ${SEATS[other].name}` : `Your alliance with ${SEATS[other].name} is over`);
  }
  updateVision(sim);
}

export const WARNING = 10;

/** The one diplomacy button: ask, take back the request, accept, or call an alliance off. */
export function diplomacy(sim: Sim, p: PlayerId, other: PlayerId) {
  if (sim.phase !== "play" || p === other || sim.out[p] || sim.out[other] || other >= sim.count) return;
  if (allied(sim, p, other)) {
    if (sim.breaks.some((k) => (k.a === p && k.b === other) || (k.a === other && k.b === p))) return;
    sim.breaks.push({ a: p, b: other, t: WARNING });
    setNote(sim, p, `Alliance with ${SEATS[other].name} ends in ${WARNING}s`);
    setNote(sim, other, `${SEATS[p].name} is ending your alliance in ${WARNING}s`);
  } else if (!canAlly(sim, p, other)) {
    setNote(sim, p, "Someone must be left to fight");
  } else if (sim.offers[other] & (1 << p)) {
    setAlliance(sim, p, other, true);
  } else if (sim.offers[p] & (1 << other)) {
    sim.offers[p] &= ~(1 << other);
    setNote(sim, p, "Request taken back");
  } else {
    sim.offers[p] |= 1 << other;
    sim.offerAge[p] = 0;
    setNote(sim, p, `You asked ${SEATS[other].name} to be allies`);
    setNote(sim, other, `${SEATS[p].name} wants to be allies`);
  }
  sim.uiDirty = true;
}

function stepDiplomacy(sim: Sim, dt: number) {
  for (const k of sim.breaks) k.t -= dt;
  for (const k of sim.breaks.filter((k) => k.t <= 0)) setAlliance(sim, k.a, k.b, false);
  for (const p of IDS.slice(0, sim.count)) {
    if (!sim.offers[p]) continue;
    sim.offerAge[p] += dt;
    if (sim.offerAge[p] < 3) continue;
    // computers answer after a moment's thought
    for (const q of IDS.slice(0, sim.count)) {
      if (!(sim.offers[p] & (1 << q)) || !sim.ai[q]) continue;
      if (canAlly(sim, p, q) && aiAnswer(sim, q, p)) setAlliance(sim, p, q, true);
      else {
        sim.offers[p] &= ~(1 << q);
        setNote(sim, p, `${SEATS[q].name} said no`);
      }
    }
  }
}

/** A player whose hall has fallen is out, and their people and buildings leave the field. */
function checkWin(sim: Sim) {
  const players = IDS.slice(0, sim.count);
  const fallen = players.filter((p) => !sim.out[p] && !livingTown(sim, p));
  if (!fallen.length && !sim.allies.some(Boolean)) return;
  for (const p of fallen) {
    sim.out[p] = true;
    for (const q of crew(sim, p)) {
      sim.out[q] = true;
      sim.place[q] = null;
      sim.anchor[q] = null;
      sim.sel[q] = { units: [], building: null };
    }
    for (const q of players) {
      sim.allies[q] &= ~(1 << p);
      sim.offers[q] &= ~(1 << p);
    }
    sim.allies[p] = sim.offers[p] = 0;
    sim.breaks = sim.breaks.filter((k) => k.a !== p && k.b !== p);
    for (const b of sim.buildings) if (b.owner === sim.lead[p] && b.hp > 0) destroyBuilding(sim, b);
    for (const u of sim.units) if (u.owner === sim.lead[p]) u.hp = 0;
    for (const other of players) if (other !== p) setNote(sim, other, `${SEATS[p].name} is out`);
  }
  if (fallen.length) {
    sim.units = sim.units.filter((u) => u.hp > 0);
    sim.buildings = sim.buildings.filter((b) => b.hp > 0);
    sim.mapVer++;
    sim.uiDirty = true;
  }
  const left = players.filter((p) => !sim.out[p]);
  // it is over when everyone still standing is on the same side, or no person is left playing
  const oneSide = left.every((a) => left.every((b) => allied(sim, a, b)));
  const peopleGone = players.some((p) => !sim.ai[p]) && !left.some((p) => !sim.ai[p]);
  if (!oneSide && !peopleGone) return;
  sim.phase = "end";
  sim.winner = left[0] ?? -1;
  sim.winners = oneSide ? left.reduce<number>((m, p) => m | (1 << p), 0) : 0;
  if (!oneSide) sim.winner = -1;
  sim.uiDirty = true;
}

export function step(sim: Sim, dt: number) {
  if (sim.phase !== "play") return;
  sim.clock += dt;
  for (const p of IDS) {
    sim.shake[p] = Math.max(0, sim.shake[p] - dt * 1.4);
    sim.note[p].t = Math.max(0, sim.note[p].t - dt);
  }
  sim.sfxCd = Math.max(0, sim.sfxCd - dt);
  // people stepping off a transport join the end of the list, so walk a copy
  for (const u of sim.units.slice()) if (!u.aboard) stepUnit(sim, u, dt);
  if (sim.units.some((u) => u.aboard)) sim.units = sim.units.filter((u) => !u.aboard);
  separate(sim);
  stepBuildings(sim, dt);
  settlePrices(sim, dt);
  // a new day: upkeep is paid at dawn
  const day = dayNumber(sim.clock);
  if (day > (sim.paidDay ?? 1)) {
    sim.paidDay = day;
    payUpkeep(sim);
  }
  stepArrows(sim, dt);
  stepWild(sim, dt);
  sim.units = sim.units.filter((u) => u.hp > 0);
  // once a second: the biggest army each kingdom has had
  if (Math.floor(sim.clock) !== Math.floor(sim.clock - dt)) {
    const army = IDS.map(() => 0);
    for (const u of sim.units) if (u.kind !== "villager" && !unarmed(u.kind)) army[u.owner]!++;
    for (const p of IDS) sim.stats[p].peak = Math.max(sim.stats[p].peak, army[p]!);
  }
  const standing = sim.buildings.length;
  sim.buildings = sim.buildings.filter((b) => b.hp > 0);
  if (sim.buildings.length !== standing) sim.mapVer++;
  for (const p of IDS) {
    const bad = sim.bad[p];
    if (bad && (bad.t -= dt) <= 0) sim.bad[p] = null;
  }
  for (const p of sim.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  sim.particles = sim.particles.filter((p) => p.life > 0);
  for (const f of sim.floaters) {
    f.life -= dt;
    f.y -= dt * 0.35;
  }
  sim.floaters = sim.floaters.filter((f) => f.life > 0);
  sim.visionAcc += dt;
  if (sim.visionAcc > 0.25) {
    sim.visionAcc = 0;
    updateVision(sim);
  }
  for (const p of IDS.slice(0, sim.count)) {
    if (!sim.ai[p] || sim.out[p]) continue;
    sim.aiAcc[p] += dt;
    if (sim.aiAcc[p] > LEVEL[sim.level]!.think) {
      sim.aiAcc[p] = 0;
      aiThink(sim, p);
    }
  }
  stepDiplomacy(sim, dt);
  checkWin(sim);
  for (const p of IDS) {
    sim.sel[p].units = sim.sel[p].units.filter((id) => unitById(sim, id));
    if (sim.sel[p].building && !buildingById(sim, sim.sel[p].building!)) sim.sel[p].building = null;
  }
}

export function updateVision(sim: Sim) {
  // everything in sight, all game
  if (sim.reveal === 2) {
    for (const p of IDS) {
      sim.visible[p].fill(1);
      sim.explored[p].fill(1);
    }
    for (const b of sim.buildings) b.seen = (1 << MAX_SEATS) - 1;
    return;
  }
  const night = 0.8 + 0.2 * daylight(sim.clock);
  for (const p of IDS) sim.visible[p].fill(0);
  const players = IDS.slice(0, sim.count);
  const mark = (owner: PlayerId, x: number, y: number, r: number) => {
    // allies see what each other see
    for (const p of players) if (allied(sim, p, owner)) markFor(p, x, y, r);
  };
  groundMasks();
  const BW = Math.ceil(COLS / 8);
  /** whether tall rock stands between (x, y) and the middle of tile (tx, ty) (the rock face itself can be seen) */
  const hidden = (x: number, y: number, tx: number, ty: number) => {
    const ex = tx + 0.5;
    const ey = ty + 0.5;
    const n = Math.ceil(Math.hypot(ex - x, ey - y) * 2);
    const sx0 = Math.floor(x);
    const sy0 = Math.floor(y);
    for (let k = 1; k < n; k++) {
      const px = Math.floor(x + ((ex - x) * k) / n);
      const py = Math.floor(y + ((ey - y) * k) / n);
      if ((px === tx && py === ty) || (px === sx0 && py === sy0)) continue;
      if (tall[py * COLS + px]) return true;
    }
    return false;
  };
  const markFor = (p: PlayerId, x: number, y: number, r: number) => {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(x - r));
    const x1 = Math.min(COLS - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r));
    const y1 = Math.min(ROWS - 1, Math.ceil(y + r));
    // mountains hide what is behind them: only worth tracing where there are any
    let rocks = false;
    for (let by = y0 >> 3; by <= y1 >> 3 && !rocks; by++) for (let bx = x0 >> 3; bx <= x1 >> 3; bx++) if (tallNear[by * BW + bx]) rocks = true;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const dx = tx + 0.5 - x;
        const dy = ty + 0.5 - y;
        if (dx * dx + dy * dy <= r2 && !(rocks && hidden(x, y, tx, ty))) {
          const i = ty * COLS + tx;
          sim.visible[p][i] = 1;
          sim.explored[p][i] = 1;
        }
      }
    }
  };
  for (const u of sim.units) {
    if (u.hp <= 0) continue;
    // people see less far at night, and farther from a hill
    mark(u.owner, u.x, u.y, UNITS[u.kind].vision * (naval(u.kind) ? 1 : night) + (!naval(u.kind) && onHigh(u.x, u.y) ? 2 : 0));
  }
  for (const b of sim.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    mark(b.owner, b.tx + spec.w / 2, b.ty + spec.h / 2, b.progress < 1 ? 1.5 : spec.vision + (onHigh(b.tx + spec.w / 2, b.ty + spec.h / 2) ? 2 : 0));
    for (const p of IDS.slice(0, sim.count)) {
      let see = false;
      for (let y = b.ty; y < b.ty + spec.h && !see; y++) {
        for (let x = b.tx; x < b.tx + spec.w; x++) {
          if (sim.visible[p][y * COLS + x]) see = true;
        }
      }
      if (see) b.seen |= 1 << p;
    }
  }
}

export function canReachNode(sim: Sim, u: Unit, n: Node) {
  if (n.sea !== naval(u.kind)) return false;
  if (n.sea) return reaches(sim, u, u.x, u.y, n.x, n.y);
  const size = n.farm ? 2 : 1;
  return !!nearestStand(sim, u.owner, u.x, u.y, n.x, n.y, size, size);
}

export function canSee(sim: Sim, p: PlayerId, x: number, y: number) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
  return sim.visible[p][ty * COLS + tx] === 1;
}

function formation(i: number, n: number, x: number, y: number, spread = 0.45) {
  if (n <= 1) return { x, y };
  const ang = i * 2.399963;
  const rad = spread * Math.ceil(Math.sqrt(i + 1));
  return { x: x + Math.cos(ang) * rad, y: y + Math.sin(ang) * rad };
}

/**
 * What is under a tap at (wx, wy): the nearest unit, building, resource and animal, each within its
 * reach. `reach` (tiles) widens them to a fingertip when the map is zoomed out and things are small.
 */
export function pick(sim: Sim, wx: number, wy: number, reach = 0) {
  let unit: Unit | null = null;
  let ud = Math.max(0.72, reach);
  for (const u of sim.units) {
    if (u.hp <= 0) continue;
    const d = Math.hypot(u.x - wx, u.y - wy);
    if (d < ud) {
      ud = d;
      unit = u;
    }
  }
  let building: Building | null = null;
  let bd = Math.max(0.35, reach * 0.5);
  for (const b of sim.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    const d = distToRect(wx, wy, b.tx, b.ty, spec.w, spec.h);
    if (d < bd) {
      bd = d;
      building = b;
    }
  }
  let animal: Animal | null = null;
  let ad = Math.max(0.7, reach);
  for (const a of sim.animals) {
    const d = Math.hypot(a.x - wx, a.y - wy);
    if (a.hp > 0 && d < ad && d < ud) {
      ad = d;
      animal = a;
    }
  }
  let node: Node | null = null;
  let nd = Math.max(0.8, reach);
  for (const n of sim.nodes) {
    if (n.amount <= 0 && !n.farm) continue;
    const d = n.farm
      ? distToRect(wx, wy, n.x, n.y, 2, 2)
      : Math.hypot(n.x + 0.5 - wx, n.y + 0.5 - wy);
    if (d < nd) {
      nd = d;
      node = n;
    }
  }
  return { unit, building, node, animal, ud, nd, ad, bd };
}

/** what a tap on a wild animal says, when nobody who could hunt it is chosen */
const BEAST_NOTES: Record<AnimalKind, string> = {
  deer: "Deer: send Folk to hunt it for food",
  rabbit: "Rabbit: a little food for Folk who catch it",
  boar: "Boar: it fights back. Send several Folk, or soldiers",
  wolf: "Wolf: dangerous to Folk. Send soldiers",
};

/**
 * A tap on the map does whatever fits: picks your own people and buildings, or sends the
 * picked ones there. With a mouse the two are split: mode "pick" (left click) only picks
 * (add: Shift, adding to or taking from the group), and "order" (right click) only sends.
 */
/**
 * Picking one of your own: a single tap picks it, a quick second tap adds the others of its kind
 * within NEAR_PICK tiles, and a third picks every one of its kind.
 */
function pickSame(sim: Sim, p: PlayerId, own: Unit): number[] {
  const last = sim.lastTap[p];
  const taps = last.id === own.id && sim.clock - last.at < 0.45 ? (last.n ?? 1) + 1 : 1;
  sim.lastTap[p] = { id: own.id, at: sim.clock, n: taps };
  if (taps === 1) return [own.id];
  const all = sim.units.filter((u) => u.owner === sim.lead[p] && u.hp > 0 && !u.aboard && u.kind === own.kind);
  const near = all.filter((u) => Math.hypot(u.x - own.x, u.y - own.y) <= NEAR_PICK);
  const name = UNITS[own.kind].name;
  if (taps === 2 && near.length < all.length) {
    setNote(sim, p, `${near.length} ${name} close by · tap once more for all ${all.length}`);
    return near.map((u) => u.id);
  }
  if (taps > 2 && all.length > near.length) setNote(sim, p, `All ${all.length} ${name}`);
  return all.map((u) => u.id);
}

/** what a tap was aimed at, when the screen knows (the 3D view finds it by what is drawn there) */
export type TapAim = { kind: "unit" | "building" | "node" | "animal" | "ground"; id?: number };

export function commandTap(sim: Sim, p: PlayerId, wx: number, wy: number, mode: "tap" | "pick" | "order" = "tap", add = false, reach = 0, aim?: TapAim) {
  if (sim.phase !== "play") return;
  if (sim.place[p]) {
    // a right click puts the building away
    if (mode === "order") setPlace(sim, p, null);
    else placeAt(sim, p, wx, wy);
    return;
  }
  const marking = sim.route?.[p];
  if (marking) {
    // marking a sentry route: each tap a point (a right click finishes it)
    if (mode === "order") return finishRoute(sim, p, true);
    if (marking.length >= ROUTE_POINTS) return setNote(sim, p, `A route has up to ${ROUTE_POINTS} points: Done`);
    marking.push({ x: wx, y: wy });
    setNote(sim, p, `${marking.length} point${marking.length > 1 ? "s" : ""}: tap more, or Done`);
    sim.uiDirty = true;
    return;
  }
  const hit = pick(sim, wx, wy, Math.min(3, Math.max(0, reach)));
  const sel = selectedUnits(sim, p);
  if (aim?.kind === "ground") {
    // nobody drawn there: the ground (with its fields, walls and the like)
    hit.unit = null;
    hit.animal = null;
  } else if (aim) {
    // the screen saw what was tapped: that, and nothing else nearby
    if (aim.kind !== "unit") hit.unit = null;
    else if (aim.id !== undefined) hit.unit = sim.units.find((u) => u.id === aim.id && u.hp > 0) ?? hit.unit;
    if (aim.kind !== "building") hit.building = null;
    if (aim.kind !== "node") hit.node = null;
    if (aim.kind !== "animal") hit.animal = null;
  } else if (sel.length && hit.unit && hit.unit.owner === sim.lead[p]) {
    // with people chosen, a tap near one of your own that is also near something to work or fight
    // (a tree they are felling, a foe) is for that, unless it is right on your own
    const other = Math.min(hit.node ? hit.nd : 9, hit.animal ? hit.ad : 9, hit.building && hit.building.owner !== sim.lead[p] ? hit.bd : 9);
    if (other < 9 && !(hit.ud < 0.35 && hit.ud < other)) hit.unit = null;
  }
  // allies are not targets: a tap on them is a tap on the ground
  if (hit.unit && hit.unit.owner !== sim.lead[p] && allied(sim, p, hit.unit.owner)) hit.unit = null;
  if (hit.building && hit.building.owner !== sim.lead[p] && allied(sim, p, hit.building.owner)) hit.building = null;
  if (hit.unit && hit.unit.owner !== sim.lead[p] && !canSee(sim, p, hit.unit.x, hit.unit.y)) hit.unit = null;
  if (hit.building && hit.building.owner !== sim.lead[p] && !(hit.building.seen & (1 << sim.lead[p]))) hit.building = null;
  if (hit.node?.farm && farmOwner(sim, hit.node) !== p) hit.node = null;
  if (hit.animal && !canSee(sim, p, hit.animal.x, hit.animal.y)) hit.animal = null;
  if (mode === "pick") {
    const own = hit.unit && hit.unit.owner === sim.lead[p] ? hit.unit : null;
    if (own && add) {
      // Shift-click: in or out of the group
      const ids = sim.sel[p].units;
      sim.sel[p] = { units: ids.includes(own.id) ? ids.filter((id) => id !== own.id) : [...ids, own.id], building: null };
    } else if (own) {
      // a double click picks those of its kind nearby, a third every one of them
      sim.sel[p] = { units: pickSame(sim, p, own), building: null };
    } else if (hit.building && hit.building.owner === sim.lead[p] && !add) sim.sel[p] = { units: [], building: hit.building.id };
    else if (!add) sim.sel[p] = { units: [], building: null };
    sim.uiDirty = true;
    return;
  }
  // people who can crew one of your ships that wants them go aboard it
  const crewing = hit.unit && hit.unit.owner === sim.lead[p] && CREW[hit.unit.kind] && !manned(hit.unit) ? sel.filter((u) => CREW[hit.unit!.kind]!.takes.includes(u.kind)) : [];
  if (hit.unit && crewing.length) {
    orderCrew(sim, p, hit.unit, crewing);
    sim.uiDirty = true;
    return;
  }
  if (hit.unit && hit.unit.owner === sim.lead[p] && CREW[hit.unit.kind] && !manned(hit.unit) && sel.some((u) => !naval(u.kind))) {
    setNote(sim, p, `Only ${hit.unit.kind === "fisher" ? "Folk" : "Levies and Archers"} can crew a ${UNITS[hit.unit.kind].name.toLowerCase()}`);
    return;
  }
  // sending people: your own people under the pointer are just ground (unless it's a transport to board)
  if (mode === "order" && hit.unit && hit.unit.owner === sim.lead[p] && !(hit.unit.kind === "transport" && sel.some((u) => !naval(u.kind)))) hit.unit = null;
  if (hit.unit && hit.unit.owner === sim.lead[p] && hit.unit.kind === "transport" && sel.some((u) => !naval(u.kind))) {
    orderBoard(sim, p, hit.unit, sel.filter((u) => !naval(u.kind)));
    sim.uiDirty = true;
    return;
  }
  if (hit.unit && hit.unit.owner === sim.lead[p]) {
    sim.sel[p] = { units: pickSame(sim, p, hit.unit), building: null };
    sim.uiDirty = true;
    return;
  }
  const picked = sim.sel[p].building !== null ? buildingById(sim, sim.sel[p].building) : undefined;
  const trainer = !sel.length && picked && picked.owner === sim.lead[p] && picked.progress >= 1 && BUILDINGS[picked.kind].trains?.length ? picked : undefined;
  if (trainer && hit.building === trainer) {
    // tapping the building again clears its gathering point
    if (trainer.rally) {
      trainer.rally = null;
      setNote(sim, p, "New units will wait by the building");
    }
    sim.uiDirty = true;
    return;
  }
  if (trainer && hit.building?.owner === sim.lead[p] && (hit.building.kind === "farm" || hit.building.kind === "mine") && central(trainer.kind)) {
    const field = sim.nodes.find((n) => n.farm && n.x === hit.building!.tx && n.y === hit.building!.ty);
    if (field) return setRally(sim, p, trainer, wx, wy, field);
  }
  if (trainer && !(hit.building && hit.building.owner === sim.lead[p]) && !(hit.unit && hit.unit.owner === sim.lead[p])) {
    const n = hit.node && !hit.node.farm ? hit.node : null;
    return setRally(sim, p, trainer, wx, wy, n);
  }
  // a wild animal: Folk hunt it, soldiers attack it
  if (hit.animal && !hit.unit && !(hit.building && hit.building.owner === sim.lead[p])) {
    const hunters = sel.filter((u) => !naval(u.kind) && u.kind !== "ram" && !unarmed(u.kind));
    if (!hunters.length) {
      setNote(sim, p, BEAST_NOTES[hit.animal.kind]);
      return;
    }
    for (const u of hunters) {
      u.order = { t: "attack", kind: "animal", id: hit.animal.id, resume: null };
      u.path = [];
      u.goalKey = "";
    }
    sim.uiDirty = true;
    return;
  }
  if (hit.building && hit.building.owner === sim.lead[p]) {
    const folks = sel.filter((u) => u.kind === "villager");
    if (folks.length && (hit.building.progress < 1 || hit.building.hp < maxHp(sim, p, hit.building.kind) - 0.5)) {
      for (const f of folks) {
        f.order = { t: "build", id: hit.building.id };
        f.path = [];
        f.goalKey = "";
      }
      sim.uiDirty = true;
      return;
    }
    if (folks.length && (hit.building.kind === "farm" || hit.building.kind === "mine")) {
      const field = sim.nodes.find((n) => n.farm && n.x === hit.building!.tx && n.y === hit.building!.ty);
      if (field) {
        orderGather(sim, folks, field.id);
        sim.uiDirty = true;
        return;
      }
    }
    // into a Hall, Castle or Tower: soldiers it takes in go inside and shoot from it
    // (Folk go in only when the bell rings or they come under attack, never by a tap)
    const goers = SHELTER[hit.building.kind] && hit.building.progress >= 1 ? sel.filter((u) => u.kind !== "villager" && SHELTER[hit.building!.kind]!.takes.includes(u.kind)) : [];
    if (goers.length) {
      const room = SHELTER[hit.building.kind]!.room - (hit.building.inside?.length ?? 0);
      for (const u of goers.slice(0, Math.max(0, room))) {
        u.order = { t: "shelter", id: hit.building.id };
        u.alarm = false;
        u.fled = undefined;
        u.path = [];
        u.goalKey = "";
      }
      // a Tower that is part of a wall: archers it has no room for go up on its top
      const over = goers.slice(Math.max(0, room)).filter((u) => u.kind === "archer");
      if (over.length && hit.building.kind === "tower" && wallTop(sim, sim.lead[p], hit.building.tx, hit.building.ty)) {
        for (const u of over) {
          u.order = { t: "wall", x: hit.building.tx + 1, y: hit.building.ty + 1 };
          u.path = [];
          u.goalKey = "";
        }
        setNote(sim, p, room > 0 ? `${room} into the tower, ${over.length} up on its top` : "The tower is full: up on its top");
        sim.uiDirty = true;
        return;
      }
      setNote(sim, p, room <= 0 ? `The ${BUILDINGS[hit.building.kind].name.toLowerCase()} is full` : goers.length > room ? `Room inside for ${room} more` : `Into the ${BUILDINGS[hit.building.kind].name.toLowerCase()}`);
      sim.uiDirty = true;
      return;
    }
    // archers onto a stone wall, to walk along its top
    if ((hit.building.kind === "wall" || hit.building.kind === "gate") && hit.building.progress >= 1 && sel.some((u) => u.kind === "archer")) {
      for (const u of sel.filter((v) => v.kind === "archer")) {
        u.order = { t: "wall", x: wx, y: wy };
        u.path = [];
        u.goalKey = "";
      }
      setNote(sim, p, "Archers up onto the wall");
      sim.uiDirty = true;
      return;
    }
    // sending people to one of your buildings they've no work at: they walk over to it
    if (mode !== "order") {
      sim.sel[p] = { units: [], building: hit.building.id };
      sim.uiDirty = true;
      return;
    }
    hit.building = null;
  }
  if (!sel.length) {
    if (mode !== "order") sim.sel[p] = { units: [], building: null };
    sim.uiDirty = true;
    return;
  }
  if (hit.unit && hit.unit.owner !== sim.lead[p]) {
    sel.forEach((u) => {
      u.order = u.kind === "ram" || unarmed(u.kind) ? { t: "move", x: wx, y: wy, hunt: false } : { t: "attack", kind: "unit", id: hit.unit!.id, resume: null };
      u.path = [];
      u.goalKey = "";
    });
    sim.uiDirty = true;
    return;
  }
  if (hit.building && hit.building.owner !== sim.lead[p]) {
    for (const u of sel) {
      u.order = unarmed(u.kind) ? { t: "move", x: wx, y: wy, hunt: false } : { t: "attack", kind: "building", id: hit.building!.id, resume: null };
      u.path = [];
      u.goalKey = "";
    }
    sim.uiDirty = true;
    return;
  }
  // trees and ore are for folk, fish are for boats
  const workers = hit.node ? sel.filter((u) => u.kind === (hit.node!.sea ? "fisher" : "villager")) : [];
  if (hit.node && workers.length) {
    for (const f of workers) {
      f.order = { t: "gather", node: hit.node.id };
      f.path = [];
      f.goalKey = "";
    }
    sim.uiDirty = true;
    return;
  }
  // loaded transports told to go ashore sail in and unload there
  const carriers = sel.filter((u) => u.cargo?.length);
  if (carriers.length && !wet(Math.floor(wx), Math.floor(wy))) {
    for (const boat of carriers) orderUnload(sim, p, boat, wx, wy);
    sim.uiDirty = true;
    return;
  }
  const armed = (u: Unit) => u.kind !== "villager" && !unarmed(u.kind);
  const hunt = sim.hunt[p] && sel.some(armed);
  const ships = sel.every((u) => naval(u.kind));
  sel.forEach((u, i) => {
    const spot = formation(i, sel.length, wx, wy, ships ? 0.8 : 0.45);
    u.order = { t: "move", x: spot.x, y: spot.y, hunt: hunt && armed(u) };
    // a sentry sent somewhere stands guard there instead
    if (u.sentry) u.post = { x: spot.x, y: spot.y };
    u.path = [];
    u.goalKey = "";
  });
  sim.uiDirty = true;
}

export function selectGroup(sim: Sim, p: PlayerId, which: "folk" | "host" | "idle" | "fleet") {
  const units = sim.units.filter((u) => u.owner === sim.lead[p] && u.hp > 0);
  const warships = units.filter((u) => WARSHIPS.includes(u.kind));
  const picked =
    which === "folk"
      ? units.filter((u) => u.kind === "villager")
      : which === "host"
        ? units.filter((u) => SOLDIERS.includes(u.kind))
        : which === "fleet"
          // tap Fleet again to cycle: warships, then transports, then fishing boats
          ? nextFleet(sim, p, [warships, units.filter((u) => u.kind === "transport"), units.filter((u) => u.kind === "fisher")])
          : units.filter((u) => (u.kind === "villager" || u.kind === "fisher") && u.order.t === "idle");
  sim.sel[p] = { units: picked.map((u) => u.id), building: null };
  if (!picked.length) setNote(sim, p, which === "idle" ? "No idle workers" : "None in the field");
  sim.uiDirty = true;
}

function nextFleet(sim: Sim, p: PlayerId, groups: Unit[][]) {
  const full = groups.filter((g) => g.length);
  const now = sim.sel[p].units.join();
  const at = full.findIndex((g) => g.map((u) => u.id).join() === now);
  return full[(at + 1) % Math.max(1, full.length)] ?? [];
}

export function toggleHunt(sim: Sim, p: PlayerId) {
  sim.hunt[p] = !sim.hunt[p];
  sim.uiDirty = true;
}

export function setPlace(sim: Sim, p: PlayerId, kind: BuildingKind | null) {
  sim.place[p] = kind;
  sim.anchor[p] = null;
  sim.uiDirty = true;
}

/** Tiles of open ground between a rectangle and a building. */
function rectGap(tx: number, ty: number, w: number, h: number, o: Building) {
  const s = BUILDINGS[o.kind];
  const gx = Math.max(0, o.tx - (tx + w), tx - (o.tx + s.w));
  const gy = Math.max(0, o.ty - (ty + h), ty - (o.ty + s.h));
  return Math.hypot(gx, gy);
}

export function placeReason(sim: Sim, p: PlayerId, kind: BuildingKind, tx: number, ty: number): string | null {
  if (sim.out[p]) return "Your Hall has fallen";
  const spec = BUILDINGS[kind];
  if (spec.age > ageOf(sim, p)) return `Needs the ${AGES[spec.age]} age`;
  if (spec.need) {
    const ok = sim.buildings.some((b) => b.owner === sim.lead[p] && b.kind === spec.need && b.hp > 0 && b.progress >= 1);
    if (!ok) return `Raise a ${BUILDINGS[spec.need].name.toLowerCase()} first`;
  }
  if (!canAfford(sim.res[p], spec.cost)) return "Need resources";
  if (spec.bridge) {
    const why = bridgeReason(sim, p, tx, ty);
    if (why) return why;
    if (!sim.ai[p] && !sim.explored[p][ty * COLS + tx]) return "Explore there first";
    return null;
  }
  // a mine goes on a vein or seam
  if (kind === "mine" && !seamUnder(sim, tx, ty)) return "A mine goes on a gold vein or stone seam, at a mountain's foot";
  for (let y = ty; y < ty + spec.h; y++) {
    for (let x = tx; x < tx + spec.w; x++) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "Off the field";
      // water never clears; a tree, bush or rock only blocks until it has been used up (takenCell knows)
      const gr = groundAt(x, y);
      if (!gr.walk && gr.bridge && terrainAt(x, y) === "water") return "Blocked ground";
      if (!gr.build) return `Can't build on ${gr.name}`;
      // (a gorge reads as taken in the map of what stands where, so look for buildings themselves there)
      const chasm = groundMasks()[y * COLS + x] && !sim.buildings.some((o) => o.hp > 0 && x >= o.tx && y >= o.ty && x < o.tx + BUILDINGS[o.kind].w && y < o.ty + BUILDINGS[o.kind].h);
      // (a gate, or a Tower, can go up in place of your own wall)
      if (!chasm && takenCell(sim, x, y) && !((kind === "gate" || kind === "tower") && ownWall(sim, p, x, y))) return "Blocked ground";
    }
  }
  if (spec.shore && !mooring(sim, { owner: sim.lead[p], kind: "fisher" }, tx, ty, tx, ty, spec.w, spec.h, true)) return "A dock must touch water";
  // people build only where they have been, and never on a rival's doorstep
  if (!sim.ai[p]) {
    for (let y = ty; y < ty + spec.h; y++) for (let x = tx; x < tx + spec.w; x++) if (!sim.explored[p][y * COLS + x]) return "Explore there first";
  }
  // (on a crowded map the ground halfway between two Halls is split: your half stays yours)
  // (only a finished Hall or Castle holds ground: a foundation does not)
  let home = Infinity;
  for (const o of sim.buildings) if (o.hp > 0 && o.progress >= 1 && central(o.kind) && allied(sim, p, o.owner)) home = Math.min(home, rectGap(tx, ty, spec.w, spec.h, o));
  const rival = sim.buildings.find((o) => {
    if (o.hp <= 0 || o.progress < 1 || !central(o.kind) || allied(sim, p, o.owner)) return false;
    const gap = rectGap(tx, ty, spec.w, spec.h, o);
    return gap < NO_BUILD && gap < home;
  });
  if (rival) return `Too close to ${SEATS[rival.owner].name}'s ${BUILDINGS[rival.kind].name}`;
  // a new Hall opens new ground: not hard by another one (or one going up)
  if (kind === "town" && sim.buildings.some((o) => o.hp > 0 && o.kind === "town" && rectGap(tx, ty, spec.w, spec.h, o) < HALL_GAP)) {
    return `Halls stand ${HALL_GAP} tiles apart`;
  }
  // a foundation cannot be dropped on top of the other player's people
  if (sim.units.some((u) => !allied(sim, p, u.owner) && u.hp > 0 && !naval(u.kind) && u.x >= tx && u.y >= ty && u.x < tx + spec.w && u.y < ty + spec.h)) {
    return "Someone is standing there";
  }
  for (let y = ty - 1; y <= ty + spec.h; y++) {
    for (let x = tx - 1; x <= tx + spec.w; x++) {
      const inside = x >= tx && x < tx + spec.w && y >= ty && y < ty + spec.h;
      if (!inside && !blockedCell(sim, x, y, p)) return null;
    }
  }
  return "No room to stand";
}

function ownWall(sim: Sim, p: PlayerId, x: number, y: number) {
  return sim.buildings.find((b) => b.owner === sim.lead[p] && (b.kind === "wall" || b.kind === "palisade") && b.hp > 0 && b.tx === x && b.ty === y);
}

/** Lays a foundation (paying for it) without choosing builders. */
function found(sim: Sim, p: PlayerId, kind: BuildingKind, tx: number, ty: number) {
  // a gate or a Tower put on your own wall takes the place of the wall under it
  const spec = BUILDINGS[kind];
  const under: Building[] = [];
  if (kind === "gate" || kind === "tower") {
    for (let y = ty; y < ty + spec.h; y++) for (let x = tx; x < tx + spec.w; x++) {
      const old = ownWall(sim, p, x, y);
      if (old) under.push(old);
    }
  }
  for (const old of under) {
    destroyBuilding(sim, old);
    sim.buildings = sim.buildings.filter((b) => b !== old);
  }
  pay(sim.res[p], BUILDINGS[kind].cost);
  const b = spawnBuilding(sim, sim.lead[p], kind, tx, ty, false);
  if (kind === "mine") b.ore = seamUnder(sim, tx, ty)?.kind === "gold" ? "gold" : "stone";
  clearFoot(sim, b);
  return b;
}

/** Selected folk go to work; otherwise the two nearest who are free. Busy builders reach it in turn. */
function assignBuilders(sim: Sim, p: PlayerId, b: Building) {
  let folks = selectedUnits(sim, p).filter((u) => u.kind === "villager");
  if (!folks.length) {
    const all = sim.units.filter((u) => u.owner === sim.lead[p] && u.kind === "villager" && u.hp > 0);
    if (all.some((u) => u.order.t === "build")) return;
    folks = all.sort((a, c) => Math.hypot(a.x - b.tx, a.y - b.ty) - Math.hypot(c.x - b.tx, c.y - b.ty)).slice(0, 2);
  }
  for (const f of folks) {
    if (f.order.t === "build" && (buildingById(sim, f.order.id)?.progress ?? 1) < 1) continue;
    f.order = { t: "build", id: b.id };
    f.path = [];
    f.goalKey = "";
  }
}

/** Tiles from a to b with no diagonal gaps. */
export function wallLine(ax: number, ay: number, bx: number, by: number) {
  const out = [{ x: ax, y: ay }];
  const nx = Math.abs(bx - ax);
  const ny = Math.abs(by - ay);
  let x = ax;
  let y = ay;
  for (let ix = 0, iy = 0; ix < nx || iy < ny; ) {
    if (iy >= ny || (ix < nx && (0.5 + ix) / nx < (0.5 + iy) / ny)) {
      x += Math.sign(bx - ax);
      ix++;
    } else {
      y += Math.sign(by - ay);
      iy++;
    }
    out.push({ x, y });
  }
  return out;
}

/** Build the chosen thing where the player tapped. Walls: each further tap runs a line from the last one. */
export function placeAt(sim: Sim, p: PlayerId, wx: number, wy: number) {
  const kind = sim.place[p];
  if (!kind || sim.phase !== "play") return;
  const spec = BUILDINGS[kind];
  let tx = Math.round(wx - spec.w / 2);
  let ty = Math.round(wy - spec.h / 2);
  sim.uiDirty = true;
  if (kind === "wall" || kind === "palisade" || spec.bridge) {
    const from = sim.anchor[p] ?? { x: tx, y: ty };
    let first: Building | null = null;
    let why: string | null = null;
    for (const t of wallLine(from.x, from.y, tx, ty)) {
      const no = placeReason(sim, p, kind, t.x, t.y);
      if (no) {
        if (!ownWall(sim, p, t.x, t.y)) why = no;
        if (no === "Need resources") break;
        continue;
      }
      const b = found(sim, p, kind, t.x, t.y);
      first ??= b;
    }
    if (first) assignBuilders(sim, p, first);
    if (why) setNote(sim, p, why);
    if (first || ownWall(sim, p, tx, ty) || (spec.bridge && sim.buildings.some((b) => b.kind === "bridge" && b.hp > 0 && b.tx === tx && b.ty === ty && b.owner === sim.lead[p]))) sim.anchor[p] = { x: tx, y: ty };
    else sim.bad[p] = { tx, ty, w: 1, h: 1, t: 0.8 };
    return;
  }
  let why = placeReason(sim, p, kind, tx, ty);
  // a dock tapped a little off the shoreline slides onto the nearest spot that works
  if (why && spec.shore) {
    const near = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) near.push({ x: tx + dx, y: ty + dy, d: Math.hypot(tx + dx + spec.w / 2 - wx, ty + dy + spec.h / 2 - wy) });
    const fit = near.sort((a, b) => a.d - b.d).find((s) => !placeReason(sim, p, kind, s.x, s.y));
    if (fit) {
      tx = fit.x;
      ty = fit.y;
      why = null;
    }
  }
  if (why) {
    setNote(sim, p, why);
    sim.bad[p] = { tx, ty, w: spec.w, h: spec.h, t: 0.8 };
    return;
  }
  assignBuilders(sim, p, found(sim, p, kind, tx, ty));
  // gates are often placed several at a time; other buildings are one per choice
  if (kind !== "gate") sim.place[p] = null;
}

/** Sends a newly made unit to its building's gathering point. */
function sendToRally(sim: Sim, u: Unit, r: { x: number; y: number; node?: number }) {
  const n = r.node !== undefined ? nodeById(sim, r.node) : undefined;
  if (n && (u.kind === "villager" || u.kind === "fisher") && n.sea === naval(u.kind)) {
    u.order = { t: "gather", node: n.id };
    u.path = [];
    u.goalKey = "";
    return;
  }
  // a little apart, so a crowd does not form on one spot
  const a = u.id * 2.399963;
  const spread = Math.min(0.9, 0.25 + (u.id % 5) * 0.15);
  const x = r.x + Math.cos(a) * spread;
  const y = r.y + Math.sin(a) * spread;
  const at = naval(u.kind) ? seaSpot(sim, u, x, y) : { x, y };
  if (!at) return;
  u.order = { t: "move", x: at.x, y: at.y, hunt: !unarmed(u.kind) && u.kind !== "villager" };
  u.path = [];
  u.goalKey = "";
}

/** Sets or clears where the selected building sends the units it makes. */
function setRally(sim: Sim, p: PlayerId, b: Building, wx: number, wy: number, n: Node | null) {
  if (n) b.rally = { x: n.x + (n.farm ? 1 : 0.5), y: n.y + (n.farm ? 1 : 0.5), node: n.id };
  else b.rally = { x: wx, y: wy };
  setNote(sim, p, n && b.kind !== "barracks" && b.kind !== "range" && b.kind !== "stable" && b.kind !== "workshop" ? "New Folk will work there" : "New units will go there");
  sim.uiDirty = true;
}

/** The going rate for 100 of a good when the market holds `stock` of it: dearer the less it has (and food, the poorer the crops). */
export function goingRate(sim: Sim, good: Good, stock: number) {
  const scarce = (MARKET_HOLD / Math.max(50, stock)) ** MARKET_BITE;
  const season = good === "food" ? (1 / cropYield(sim.clock)) ** 0.6 : 1;
  return Math.max(4, Math.min(900, BASE_PRICE * scarce * season));
}

/** What 100 of a good costs to buy, and fetches when sold, at a player's market: the rate moves as the 100 change hands. */
export function quote(sim: Sim, p: PlayerId, good: Good) {
  const stock = sim.market?.[p]?.[good] ?? MARKET_HOLD;
  const now = goingRate(sim, good, stock);
  return {
    buy: stock - 100 < 100 ? Infinity : Math.round(((now + goingRate(sim, good, stock - 100)) / 2) * MARKET_CUT.buy),
    sell: Math.max(1, Math.round(((now + goingRate(sim, good, stock + 100)) / 2) * MARKET_CUT.sell)),
  };
}

/** Buys or sells 100 of a good for gold at the player's market: what the market holds changes, and its price with it. */
export function trade(sim: Sim, p: PlayerId, good: Good, buy: boolean) {
  if (!GOODS.includes(good)) return;
  if (!sim.buildings.some((b) => b.owner === sim.lead[p] && b.kind === "market" && b.progress >= 1 && b.hp > 0)) return setNote(sim, p, "Build a market first");
  const q = quote(sim, p, good);
  const res = sim.res[p];
  const held = sim.market[p];
  if (buy) {
    if (!Number.isFinite(q.buy)) return setNote(sim, p, `The market has no ${good} to spare: wait for it to come in`);
    if (res.gold < q.buy) return setNote(sim, p, `Need ${q.buy} gold`);
    if (roomFor(sim, p, good) < 100) return setNote(sim, p, `No room for 100 more ${good}: build a Storehouse`);
    res.gold -= q.buy;
    res[good] += 100;
    held[good] -= 100;
  } else {
    if (res[good] < 100) return setNote(sim, p, `Need 100 ${good} to sell`);
    if (roomFor(sim, p, "gold") < q.sell) return setNote(sim, p, "No room for more gold: build a Storehouse");
    res[good] -= 100;
    res.gold += q.sell;
    held[good] += 100;
    if (held[good] > MARKET_HOLD * 2.5) setNote(sim, p, `The market is full of ${good}: it fetches little until it is sold on`);
  }
  priceUp(sim);
  ping(sim, "click");
  sim.uiDirty = true;
}

/** The prices shown: each market's going rates, from what it holds. */
function priceUp(sim: Sim) {
  for (const p of IDS) for (const g of GOODS) sim.prices[p][g] = Math.round(goingRate(sim, g, sim.market[p][g]));
}

/** Each market sells on what it holds too much of and brings in what it lacks, over about a day. */
function settlePrices(sim: Sim, dt: number) {
  // partners in co-op share one market: settle it once
  for (const held of new Set(sim.market)) for (const g of GOODS) held[g] += (MARKET_HOLD - held[g]) * Math.min(1, dt / DAY);
  priceUp(sim);
}

/** What a kingdom's people cost to keep each day, as things stand. */
export function upkeepOf(sim: Sim, p: PlayerId) {
  const k = sim.lead[p];
  const people = [
    ...sim.units.filter((u) => u.owner === k && u.hp > 0).flatMap((u) => [u, ...(u.cargo ?? []), ...(u.crew ?? [])]),
    ...sim.buildings.filter((b) => b.owner === k).flatMap((b) => b.inside ?? []),
  ];
  return people.reduce((t, u) => ({ food: t.food + UPKEEP[u.kind].food, gold: t.gold + UPKEEP[u.kind].gold }), { food: 0, gold: 0 });
}

/**
 * Upkeep, at dawn: every kingdom feeds its people and pays its soldiers (UPKEEP). If the stores
 * run short, those left unpaid lose a quarter of their health, Folk first fed, then soldiers.
 */
function payUpkeep(sim: Sim) {
  for (const p of IDS.slice(0, sim.count)) {
    if (sim.out[p]) continue;
    const res = sim.res[p];
    const people = [
      ...sim.units.filter((u) => u.owner === p && u.hp > 0).flatMap((u) => [u, ...(u.cargo ?? []), ...(u.crew ?? [])]),
      ...sim.buildings.filter((b) => b.owner === p).flatMap((b) => b.inside ?? []),
    ];
    // Folk eat first
    people.sort((a, b) => +(a.kind !== "villager") - +(b.kind !== "villager"));
    let food = 0;
    let gold = 0;
    let unpaid = 0;
    for (const u of people) {
      const cost = UPKEEP[u.kind];
      if (res.food >= cost.food && res.gold >= cost.gold) {
        res.food -= cost.food;
        res.gold -= cost.gold;
        food += cost.food;
        gold += cost.gold;
      } else {
        unpaid++;
        const loss = unitStats(sim, u.owner, u.kind).hp * 0.25;
        // (those sheltering or aboard are weakened, not killed)
        if (sim.units.includes(u)) hurtUnit(sim, u, loss);
        else u.hp = Math.max(1, u.hp - loss);
      }
    }
    if (!food && !gold && !unpaid) continue;
    const paid = [food && `${food} food`, gold && `${gold} gold`].filter(Boolean).join(" and ");
    setNote(sim, p, unpaid ? `Upkeep: not enough to keep everyone. ${unpaid} went hungry${paid ? ` (paid ${paid})` : ""}` : `Upkeep for the day: ${paid}`);
    sim.uiDirty = true;
  }
}

/** Starts enlarging the selected cottage into a manor, which houses more people. */
export function enlarge(sim: Sim, p: PlayerId) {
  const b = sim.sel[p].building !== null ? buildingById(sim, sim.sel[p].building) : undefined;
  if (b && b.owner === sim.lead[p] && b.kind === "store" && b.progress >= 1 && !b.upgrade) {
    // a Storehouse, three times over
    const next = STORE_STEPS[b.level ?? 0];
    if (!next) return setNote(sim, p, "This storehouse is as big as it gets");
    if (ageOf(sim, p) < next.age) return setNote(sim, p, `${AGES[next.age]} age is needed first`);
    if (!canAfford(sim.res[p], next.cost)) return setNote(sim, p, `Not enough to make a ${next.name.toLowerCase()}`);
    pay(sim.res[p], next.cost);
    b.upgrade = { left: next.time };
    setNote(sim, p, "The storehouse is being enlarged");
    ping(sim, "click");
    sim.uiDirty = true;
    return;
  }
  if (!b || b.owner !== sim.lead[p] || b.kind !== "house" || b.progress < 1 || b.upgrade) return;
  const spec = BUILDINGS.manor;
  if (ageOf(sim, p) < spec.age) return setNote(sim, p, `${AGES[spec.age]} age is needed first`);
  if (!canAfford(sim.res[p], spec.cost)) return setNote(sim, p, "Not enough to build a manor");
  pay(sim.res[p], spec.cost);
  b.upgrade = { left: spec.build };
  setNote(sim, p, "The cottage is being enlarged");
  ping(sim, "click");
  sim.uiDirty = true;
}

/** Tear down the selected building. An unfinished one returns its cost. */
export function demolish(sim: Sim, p: PlayerId) {
  const id = sim.sel[p].building;
  const b = id ? buildingById(sim, id) : undefined;
  if (!b || b.owner !== sim.lead[p] || b.kind === "town") return;
  if (b.progress < 1) giveBack(sim, p, BUILDINGS[b.kind].cost);
  for (const q of b.queue) giveBack(sim, p, unitCost(sim, p, q.kind));
  b.queue = [];
  if (b.research) giveBack(sim, p, TECHS[b.research.tech].cost);
  if (b.upgrade) giveBack(sim, p, b.kind === "store" ? STORE_STEPS[b.level ?? 0]?.cost ?? {} : BUILDINGS.manor.cost);
  destroyBuilding(sim, b);
  sim.buildings = sim.buildings.filter((o) => o !== b);
  sim.sel[p] = { units: [], building: null };
  sim.uiDirty = true;
}

/** Why an upgrade cannot be started yet, or null if it can (resources aside). */
export function techBlock(sim: Sim, p: PlayerId, tech: TechKind): string | null {
  const t = TECHS[tech];
  if (has(sim, p, tech)) return "Done";
  if (sim.buildings.some((o) => o.owner === sim.lead[p] && o.research?.tech === tech)) return "Under way";
  if (t.after && !has(sim, p, t.after)) return `Research ${TECHS[t.after].name} first`;
  if (t.age > ageOf(sim, p)) return `Needs the ${AGES[t.age]} age`;
  if (t.needs && !t.needs.some((k) => hasComplete(sim, p, k))) return `Build a ${t.needs.map((k) => BUILDINGS[k].name.toLowerCase()).join(" or ")} first`;
  return null;
}

export function research(sim: Sim, p: PlayerId, tech: TechKind) {
  const id = sim.sel[p].building;
  const b = id ? buildingById(sim, id) : undefined;
  if (!b || b.owner !== sim.lead[p] || b.kind !== TECHS[tech].at || b.progress < 1 || b.research) return;
  const no = techBlock(sim, p, tech);
  if (no) {
    setNote(sim, p, no);
    return;
  }
  if (!canAfford(sim.res[p], TECHS[tech].cost)) {
    setNote(sim, p, "Need resources");
    return;
  }
  pay(sim.res[p], TECHS[tech].cost);
  b.research = { tech, left: TECHS[tech].time };
  sim.uiDirty = true;
}

export function trainUnit(sim: Sim, p: PlayerId, kind: UnitKind) {
  const id = sim.sel[p].building;
  const b = id ? buildingById(sim, id) : undefined;
  if (!b || b.owner !== sim.lead[p] || b.progress < 1) return;
  const trains = BUILDINGS[b.kind].trains ?? [];
  if (!trains.includes(kind)) return;
  if (UNITS[kind].age > ageOf(sim, p)) {
    setNote(sim, p, `Needs the ${AGES[UNITS[kind].age]} age`);
    return;
  }
  if (b.queue.length >= 6) {
    setNote(sim, p, "Queue is full");
    return;
  }
  if (soldier(kind) ? armyUsed(sim, p) + 1 > armyCap(sim, p) : popUsed(sim, p) + 1 > popCap(sim, p)) {
    setNote(sim, p, soldier(kind) ? "Need room in a barracks" : "Need a cottage");
    return;
  }
  const cost = unitCost(sim, p, kind);
  if (!canAfford(sim.res[p], cost)) {
    setNote(sim, p, "Need resources");
    return;
  }
  pay(sim.res[p], cost);
  b.queue.push({ kind, left: UNITS[kind].train });
  sim.uiDirty = true;
}

export function orderGather(sim: Sim, units: Unit[], nodeId: number) {
  const sea = !!anyNode(sim, nodeId)?.sea;
  for (const u of units) {
    if (u.kind !== (sea ? "fisher" : "villager")) continue;
    u.order = { t: "gather", node: nodeId };
    u.path = [];
    u.goalKey = "";
  }
}

export function orderMove(sim: Sim, units: Unit[], x: number, y: number, hunt: boolean) {
  const ships = units.every((u) => naval(u.kind));
  units.forEach((u, i) => {
    const spot = formation(i, units.length, x, y, ships ? 0.8 : 0.45);
    u.order = { t: "move", x: spot.x, y: spot.y, hunt: hunt && u.kind !== "villager" && !unarmed(u.kind) };
    if (u.sentry) u.post = { x: spot.x, y: spot.y };
    u.path = [];
    u.goalKey = "";
  });
}

export function aiTryBuild(sim: Sim, p: PlayerId, kind: BuildingKind, near?: { x: number; y: number }) {
  const spec = BUILDINGS[kind];
  const hall = hallOf(sim, p);
  if (!hall) return false;
  const at = near ?? { x: hall.tx, y: hall.ty };
  // a mine goes right on its vein or seam (at the foot of a mountain, so not with room all round)
  const spots: { x: number; y: number }[] = kind === "mine" ? [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([dx, dy]) => ({ x: at.x + dx!, y: at.y + dy! })) : [];
  for (const q of spots) {
    if (placeReason(sim, p, kind, q.x, q.y)) continue;
    const b = found(sim, p, kind, q.x, q.y);
    const folks = sim.units
      .filter((u) => u.owner === sim.lead[p] && u.kind === "villager" && u.hp > 0 && (u.order.t === "idle" || u.order.t === "gather"))
      .sort((a, c) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(c.x - q.x, c.y - q.y))
      .slice(0, 2);
    for (const f of folks) {
      f.order = { t: "build", id: b.id };
      f.path = [];
      f.goalKey = "";
    }
    return true;
  }
  if (kind === "mine") return false;
  for (let r = 2; r <= 14; r++) {
    for (let y = at.y - r; y <= at.y + r; y++) {
      for (let x = at.x - r; x <= at.x + r; x++) {
        if (Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) !== r) continue;
        let roomy = true;
        for (let yy = y - 1; yy <= y + spec.h && roomy && !spec.shore; yy++) {
          for (let xx = x - 1; xx <= x + spec.w; xx++) if (blockedCell(sim, xx, yy)) roomy = false;
        }
        if (!roomy || placeReason(sim, p, kind, x, y)) continue;
        const b = found(sim, p, kind, x, y);
        const folks = sim.units
          .filter((u) => u.owner === sim.lead[p] && u.kind === "villager" && u.hp > 0 && (u.order.t === "idle" || u.order.t === "gather"))
          .sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y))
          .slice(0, 2);
        for (const f of folks) {
          f.order = { t: "build", id: b.id };
          f.path = [];
          f.goalKey = "";
        }
        return true;
      }
    }
  }
  return false;
}

export function focusHall(sim: Sim, p: PlayerId) {
  // the Hall (or Castle) picked, if one is: the Hall button goes round them all
  const id = sim.sel[p].building;
  const picked = id ? buildingById(sim, id) : undefined;
  const hall = picked && hallsOf(sim, p).includes(picked) ? picked : hallOf(sim, p);
  if (!hall) return;
  const spec = BUILDINGS[hall.kind];
  const v = sim.view[p];
  const tilesH = Math.max(4, v.h / 32);
  // keep the hall and the folk in front of it in view
  const cx = hall.tx + spec.w / 2;
  const cy = hall.ty + spec.h / 2;
  sim.cam[p].x = cx;
  sim.cam[p].y = topHalf(sim.lead[p]) ? cy + tilesH * 0.12 : cy - tilesH * 0.12;
  clampCam(sim, p);
}

export function clampCam(sim: Sim, p: PlayerId) {
  const v = sim.view[p];
  const hw = v.w / 32 / 2;
  const hh = v.h / 32 / 2;
  const minX = Math.min(COLS / 2, hw - 0.4);
  const maxX = Math.max(COLS / 2, COLS - hw + 0.4);
  const minY = Math.min(ROWS / 2, hh - 0.4);
  const maxY = Math.max(ROWS / 2, ROWS - hh + 0.4);
  sim.cam[p].x = Math.max(minX, Math.min(maxX, sim.cam[p].x));
  sim.cam[p].y = Math.max(minY, Math.min(maxY, sim.cam[p].y));
}

export function panCam(sim: Sim, p: PlayerId, dx: number, dy: number) {
  sim.cam[p].x += dx;
  sim.cam[p].y += dy;
  clampCam(sim, p);
}

function sideSnap(sim: Sim, p: PlayerId): SideSnap {
  const sel = selectedUnits(sim, p);
  const b = sim.sel[p].building ? buildingById(sim, sim.sel[p].building!) : undefined;
  let selKind: SideSnap["sel"] = "none";
  if (b) selKind = "hall";
  else if (sel.length && sel.every((u) => u.kind === "villager")) selKind = "folk";
  else if (sel.length && sel.every((u) => u.kind === "fisher")) selKind = "boats";
  else if (sel.length && sel.every((u) => u.kind === "transport")) selKind = "carrier";
  else if (sel.length && sel.every((u) => u.kind !== "villager" && !unarmed(u.kind))) selKind = "host";
  else if (sel.length) selKind = "mix";
  const names = sel.reduce<Record<string, number>>((acc, u) => {
    acc[UNITS[u.kind].name] = (acc[UNITS[u.kind].name] ?? 0) + 1;
    return acc;
  }, {});
  const selName = b
    ? b.kind === "store" ? storeName(b.level) : BUILDINGS[b.kind].name
    : Object.entries(names)
        .map(([n, c]) => `${c} ${n.toLowerCase()}`)
        .join(", ");
  const kinds = new Set(sel.map((u) => u.kind));
  const selRole = !b && kinds.size === 1 ? ROLE[sel[0]!.kind] ?? "" : "";
  const placing = sim.place[p];
  const anchored = !!sim.anchor[p];
  const isWall = placing === "wall" || placing === "palisade";
  const isBridge = placing === "bridge";
  const placeReasonText = !placing
    ? ""
    : isBridge
      ? anchored
        ? "Tap across the water to run the bridge there"
        : "Tap the water by a shore to start a bridge"
    : isWall
      ? anchored
        ? "Tap again to run the wall to that spot"
        : "Tap the map to start a wall"
      : placing === "dock"
        ? "Tap the shore to place the dock"
        : placing === "gate"
        ? "Tap open ground or your own wall"
        : `Tap the map to place the ${BUILDINGS[placing].name.toLowerCase()}`;
  const placeOk = !!placing;
  return {
    food: Math.floor(sim.res[p].food),
    wood: Math.floor(sim.res[p].wood),
    gold: Math.floor(sim.res[p].gold),
    stone: Math.floor(sim.res[p].stone),
    pop: popUsed(sim, p),
    cap: popCap(sim, p),
    keep: keepOf(sim, p),
    army: armyUsed(sim, p),
    armyCap: armyCap(sim, p),
    place: placing,
    placeOk,
    placeReason: placeReasonText,
    sel: selKind,
    load: sel.reduce((n, u) => n + loadOf(u), 0),
    hold: sel.filter((u) => u.kind === "transport").length * HOLD,
    crew: sel.reduce((n, u) => n + (CREW[u.kind] ? (u.crew?.length ?? 0) : 0), 0),
    crewNeed: sel.reduce((n, u) => n + (CREW[u.kind]?.need ?? 0), 0),
    age: ageOf(sim, p),
    ships: sim.units.filter((u) => u.owner === sim.lead[p] && u.hp > 0 && naval(u.kind)).length,
    anchored,
    selCount: sel.length,
    selName,
    selRole,
    building: b ? b.kind : null,
    train: b && b.progress >= 1 ? (BUILDINGS[b.kind].trains ?? []) : [],
    queue: b ? b.queue.length : 0,
    hp: b ? `${Math.max(0, Math.ceil(b.hp))}/${maxHp(sim, b.owner, b.kind)}` : "",
    hunt: sim.hunt[p],
    note: sim.note[p].t > 0 ? sim.note[p].text : "",
  };
}

export function takeSnap(sim: Sim): Snap {
  return {
    phase: sim.phase,
    mode: sim.mode,
    winner: sim.winner,
    clock: sim.clock,
    sound: sim.sound,
    players: seats((p) => sideSnap(sim, p)),
  };
}

export function hasComplete(sim: Sim, p: PlayerId, kind: BuildingKind) {
  return sim.buildings.some((b) => b.owner === sim.lead[p] && b.kind === kind && b.hp > 0 && b.progress >= 1);
}
