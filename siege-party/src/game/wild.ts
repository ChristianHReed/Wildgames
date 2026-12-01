/**
 * The living world around the kingdoms: the seasons, day and night, the weather (rain brings
 * back berry bushes and trees) and the wild animals: deer and rabbits to hunt, boar that fight
 * back and wolves that prowl, bolder at night and in winter.
 */
import { BUILDINGS, COLS, ROWS } from "./content";
import { findPath } from "./path";
import { paceAt, blockedCell, burst, floatText, hurtUnit, newId, ping, takenCell, type Node, type Sim, type Unit } from "./sim";

// ── time

/** seconds in a day, and in a season: an hour each (a year is four seasons) */
export const DAY = 360;
export const SEASON_LEN = 3600;
/** how often the map's animals are topped up */
const RESTOCK = 300;
export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
/** the game opens on a spring morning */
const DAWN = 0.3;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/** 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk */
export const dayTime = (clock: number) => (((clock / DAY + DAWN) % 1) + 1) % 1;
/** how high the sun is: 1 at noon, -1 at midnight */
export const sunHeight = (clock: number) => -Math.cos(dayTime(clock) * Math.PI * 2);
/** 1 in full day, 0 in the dark of night; nights are about a quarter of each day */
export const daylight = (clock: number) => smooth((sunHeight(clock) + 0.95) / 0.5);
export const isNight = (clock: number) => daylight(clock) < 0.5;
export const dayNumber = (clock: number) => Math.floor(clock / DAY + DAWN) + 1;
export const seasonOf = (clock: number) => Math.floor(clock / SEASON_LEN) % 4;
/** the season with how far into it we are, for blending one look into the next: 0 to 4 */
export const seasonAt = (clock: number) => (clock / SEASON_LEN) % 4;

/** How much each season shows now, easing from one to the next over the last part of each. */
export function seasonMix(clock: number): [number, number, number, number] {
  const at = seasonAt(clock);
  const now = Math.floor(at);
  const into = at - now;
  const blend = smooth((into - 0.82) / 0.18);
  const mix: [number, number, number, number] = [0, 0, 0, 0];
  mix[now] = 1 - blend;
  mix[(now + 1) % 4] += blend;
  return mix;
}

/** How well fields yield in each season: most in summer, least in winter, never nothing. */
export const CROP_YIELD = [1, 1.35, 0.9, 0.5] as const;

/** How well fields yield now, easing from one season's yield into the next's. */
export function cropYield(clock: number) {
  const mix = seasonMix(clock);
  return mix.reduce((n, w, i) => n + w * CROP_YIELD[i]!, 0);
}

export function partOfDay(clock: number) {
  const t = dayTime(clock);
  if (t < 0.2 || t >= 0.83) return "Night";
  if (t < 0.29) return "Dawn";
  if (t < 0.45) return "Morning";
  if (t < 0.7) return "Day";
  return "Dusk";
}

// ── weather

export const WEATHERS = ["clear", "cloudy", "rain", "storm", "snow", "fog"] as const;
export type Weather = (typeof WEATHERS)[number];
export const WEATHER_NAMES: Record<Weather, string> = { clear: "Clear", cloudy: "Cloudy", rain: "Rain", storm: "Storm", snow: "Snow", fog: "Fog" };

/** kind: the weather now; k: how strongly (it eases in and out); snow: how white the ground is; flash: lightning */
export type Sky = { kind: Weather; want: Weather; k: number; left: number; snow: number; flash: number; regrow: number; season: number };
export const freshSky = (): Sky => ({ kind: "clear", want: "clear", k: 0, left: 70, snow: 0, flash: 0, regrow: 0, season: 0 });

/** how likely each weather is in each season */
const ODDS: [Weather, number][][] = [
  [["clear", 3], ["cloudy", 2.5], ["rain", 3], ["storm", 1], ["fog", 0.5]],
  [["clear", 6], ["cloudy", 2], ["rain", 1], ["storm", 1]],
  [["clear", 3], ["cloudy", 3], ["rain", 2.5], ["fog", 1.5]],
  [["clear", 3], ["cloudy", 2], ["snow", 4], ["fog", 1]],
];

function choose<T>(odds: [T, number][]) {
  let r = Math.random() * odds.reduce((n, o) => n + o[1], 0);
  for (const [v, w] of odds) if ((r -= w) <= 0) return v;
  return odds[0]![0];
}

function stepSky(sim: Sim, dt: number) {
  const s = sim.sky;
  const season = seasonOf(sim.clock);
  s.left -= dt;
  // a new season brings new weather: winter always opens with a snowfall
  if (season !== s.season) {
    s.season = season;
    s.left = season === 3 ? -1 : Math.min(s.left, 10);
  }
  if (s.left <= 0 && season === 3 && s.snow < 0.05) {
    s.want = "snow";
    s.left = 60 + Math.random() * 40;
  } else if (s.left <= 0) {
    s.want = choose(ODDS[season]!);
    s.left = 45 + Math.random() * 55;
  }
  // rain falls as snow in winter, and snow as rain once winter is over
  if (season === 3 && (s.want === "rain" || s.want === "storm")) s.want = "snow";
  if (season !== 3 && s.want === "snow") s.want = "rain";
  if (s.kind !== s.want) {
    s.k -= dt / 6;
    if (s.k <= 0) {
      s.k = 0;
      s.kind = s.want;
    }
  } else s.k = Math.min(1, s.k + dt / 8);
  // snow settles through winter and melts in spring
  if (season === 3) s.snow = clamp(s.snow + (s.kind === "snow" ? (dt * s.k) / 35 : -dt / 500));
  else s.snow = Math.max(0, s.snow - dt / 25);
  s.flash = Math.max(0, s.flash - dt * 2.5);
  if (s.kind === "storm" && s.k > 0.6 && Math.random() < dt * 0.1) {
    s.flash = 1;
    sim.fxQueue.push("thunder");
  }
  // rain brings back berry bushes and trees
  if ((s.kind === "rain" || s.kind === "storm") && season !== 3) {
    s.regrow += dt * s.k;
    if (s.regrow > 7) {
      s.regrow = 0;
      if (Math.random() < 0.65) regrowOne(sim);
    }
  }
}

/** whether something may grow on this tile: nothing on it or anyone standing there, and clear of buildings */
function growRoom(sim: Sim, x: number, y: number) {
  if (takenCell(sim, x, y)) return false;
  const cx = x + 0.5;
  const cy = y + 0.5;
  if (sim.units.some((u) => u.hp > 0 && !u.aboard && Math.abs(u.x - cx) < 1 && Math.abs(u.y - cy) < 1)) return false;
  if (sim.animals.some((a) => Math.abs(a.x - cx) < 0.8 && Math.abs(a.y - cy) < 0.8)) return false;
  for (const b of sim.buildings) {
    const s = BUILDINGS[b.kind];
    if (x >= b.tx - 1 && x <= b.tx + s.w && y >= b.ty - 1 && y <= b.ty + s.h) return false;
  }
  return true;
}

/** Where a tree was felled or a bush picked clean, one comes back; sometimes a bush spreads. */
export function regrowOne(sim: Sim) {
  const spent = sim.nodes.filter((n) => !n.farm && !n.sea && !n.meat && n.amount <= 0 && (n.kind === "wood" || n.kind === "food"));
  for (let i = 0; i < 14 && spent.length; i++) {
    const n = spent[Math.floor(Math.random() * spent.length)]!;
    if (!growRoom(sim, n.x, n.y)) continue;
    n.amount = n.kind === "wood" ? 100 : 150;
    n.grew = sim.clock;
    sim.mapVer++;
    burst(sim, n.x + 0.5, n.y + 0.5, "#7cc45a", 6);
    return n;
  }
  // nothing to come back: a berry bush spreads to the ground beside it
  const bushes = sim.nodes.filter((n) => n.kind === "food" && !n.farm && !n.sea && !n.meat && n.amount > 0);
  for (let i = 0; i < 10 && bushes.length; i++) {
    const b = bushes[Math.floor(Math.random() * bushes.length)]!;
    const dx = Math.floor(Math.random() * 3) - 1;
    const dy = Math.floor(Math.random() * 3) - 1;
    if ((!dx && !dy) || !growRoom(sim, b.x + dx, b.y + dy)) continue;
    const n: Node = { id: newId(sim), kind: "food", x: b.x + dx, y: b.y + dy, amount: 150, farm: false, sea: false, grew: sim.clock };
    sim.nodes.push(n);
    sim.mapVer++;
    burst(sim, n.x + 0.5, n.y + 0.5, "#7cc45a", 6);
    return n;
  }
  return null;
}

// ── wild animals

export const ANIMAL_KINDS = ["deer", "rabbit", "boar", "wolf"] as const;
export type AnimalKind = (typeof ANIMAL_KINDS)[number];
/**
 * shy: how close anyone may come before it runs; wary: how close before it looks up and watches
 * (and, if they stay, walks off); roam: how far it wanders from home; leash: how far from home it
 * will chase; food: what its carcass gives.
 */
export const BEASTS: Record<AnimalKind, { name: string; hp: number; walk: number; run: number; dmg: number; cd: number; food: number; shy: number; wary: number; roam: number; leash: number; herd: [number, number] }> = {
  deer: { name: "Deer", hp: 18, walk: 0.8, run: 2.7, dmg: 0, cd: 1, food: 140, shy: 2.3, wary: 4.6, roam: 5, leash: 0, herd: [3, 4] },
  rabbit: { name: "Rabbit", hp: 6, walk: 0.7, run: 3.1, dmg: 0, cd: 1, food: 40, shy: 1.9, wary: 3.2, roam: 3, leash: 0, herd: [1, 2] },
  boar: { name: "Boar", hp: 110, walk: 0.6, run: 2.1, dmg: 4.5, cd: 1.3, food: 240, shy: 0, wary: 2.2, roam: 3, leash: 9, herd: [1, 1] },
  wolf: { name: "Wolf", hp: 45, walk: 0.9, run: 2.4, dmg: 4, cd: 1.1, food: 0, shy: 0, wary: 0, roam: 6, leash: 12, herd: [2, 3] },
};

export type Animal = {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  hp: number;
  home: { x: number; y: number };
  /**
   * rest: grazing or lying low; walk: wandering; alert: head up, watching someone; flee;
   * chase: after someone (or, for wolves, after prey); home: going back; eat: wolves at a kill
   */
  mode: "rest" | "walk" | "alert" | "flee" | "chase" | "home" | "eat";
  tx: number;
  ty: number;
  /** seconds left in this mode */
  t: number;
  /** who it is after, or running from */
  foe: number;
  cd: number;
  anim: number;
  fx: number;
  fy: number;
  flash: number;
  path: { x: number; y: number }[];
  repath: number;
  stuck: number;
  /** the herd or pack it belongs to: they share a home and run together */
  herd?: number;
  /** for a hunting wolf: the animal it is after */
  prey?: number;
  /** for a pack's leader: seconds until the pack is hungry enough to hunt */
  hunger?: number;
  /** walking off from someone it has been watching (so it does not stop to look again) */
  away?: boolean;
  /** how worn out it is from running: 0 fresh to 1 spent; a long chase wears down even a deer */
  tire?: number;
};

/** what a town keeps an eye out for: wolves, and a boar that has been angered */
export const hostile = (a: Animal) => a.kind === "wolf" || (a.kind === "boar" && (a.mode === "chase" || a.hp < BEASTS.boar.hp));
export const prey = (a: Animal) => a.kind === "deer" || a.kind === "rabbit";

/** where trees stand, for animals: they slip between the trunks where people cannot pass */
let woods: { sim: Sim; ver: number; at: Uint8Array } | null = null;
function treeAt(sim: Sim, x: number, y: number) {
  if (!woods || woods.sim !== sim || woods.ver !== sim.mapVer || woods.at.length !== COLS * ROWS) {
    const at = new Uint8Array(COLS * ROWS);
    for (const n of sim.nodes) if (n.kind === "wood" && !n.farm && !n.sea && !n.meat && n.amount > 0) at[n.y * COLS + n.x] = 1;
    woods = { sim, ver: sim.mapVer, at };
  }
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && woods.at[y * COLS + x] === 1;
}
/** whether an animal can go on this tile: anywhere people can, and through the woods too */
const wayFor = (sim: Sim, cx: number, cy: number) => !blockedCell(sim, cx, cy) || treeAt(sim, cx, cy);
const open = (sim: Sim, x: number, y: number) => wayFor(sim, Math.floor(x), Math.floor(y));
/** open ground where people can go too: animals pass through the woods but stop and graze out in the open */
const ground = (sim: Sim, x: number, y: number) => !blockedCell(sim, Math.floor(x), Math.floor(y));

function freeTile(sim: Sim, x: number, y: number) {
  return !takenCell(sim, x, y);
}

/** a random open tile that passes the test */
function spot(sim: Sim, test: (x: number, y: number) => boolean, tries = 400) {
  for (let i = 0; i < tries; i++) {
    const x = 1 + Math.floor(Math.random() * (COLS - 2));
    const y = 1 + Math.floor(Math.random() * (ROWS - 2));
    if (freeTile(sim, x, y) && test(x, y)) return { x, y };
  }
  return null;
}

const farFrom = (sim: Sim, d: number, halls = false) => (x: number, y: number) =>
  sim.buildings.every((b) => (halls && b.kind !== "town" && b.kind !== "castle") || Math.hypot(b.tx + 1.5 - x, b.ty + 1.5 - y) >= d);

function addAnimal(sim: Sim, kind: AnimalKind, x: number, y: number, home: { x: number; y: number }, herd?: number) {
  const id = newId(sim);
  const a: Animal = {
    id, kind, x, y, hp: BEASTS[kind].hp, home: { ...home }, mode: "rest", tx: x, ty: y, t: Math.random() * 4,
    foe: 0, cd: 0, anim: Math.random() * 10, fx: Math.random() < 0.5 ? -1 : 1, fy: 0, flash: 0, path: [], repath: 0, stuck: 0,
    herd: herd ?? id,
  };
  sim.animals.push(a);
  return a;
}

/** A herd (or a pack, or one alone) around an open spot that passes the test. */
function herd(sim: Sim, kind: AnimalKind, test: (x: number, y: number) => boolean) {
  const at = spot(sim, test);
  if (!at) return false;
  const [lo, hi] = BEASTS[kind].herd;
  const n = lo + Math.floor(Math.random() * (hi - lo + 1));
  const home = { x: at.x + 0.5, y: at.y + 0.5 };
  let band: number | undefined;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 12; j++) {
      const x = at.x + Math.floor(Math.random() * 3) - 1;
      const y = at.y + Math.floor(Math.random() * 3) - 1;
      if (!freeTile(sim, x, y)) continue;
      band = addAnimal(sim, kind, x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, home, band).herd;
      break;
    }
  }
  return true;
}

export type WildPlan = Record<AnimalKind, number>;

/** How many of each the map holds: more on bigger maps, a boar near each town. */
function plan(sim: Sim): WildPlan {
  const area = COLS * ROWS;
  return {
    deer: Math.max(2, Math.round(area / 1700)),
    rabbit: Math.max(2, Math.round(area / 1100)),
    boar: sim.buildings.filter((b) => b.kind === "town").length,
    wolf: Math.max(1, Math.round(area / 4500)),
  };
}

/** herds of each kind to keep the map stocked with */
function topUp(sim: Sim, kind: AnimalKind, start: boolean) {
  const want = sim.wildPlan[kind];
  const [lo, hi] = BEASTS[kind].herd;
  const have = Math.round(sim.animals.filter((a) => a.kind === kind && a.hp > 0).length / ((lo + hi) / 2));
  for (let i = have; i < want; i++) {
    let ok = false;
    if (kind === "boar" && start) {
      // one near each town: a little way out, nearer to it than to any other
      const town = sim.buildings.filter((b) => b.kind === "town")[i];
      if (town) {
        const cx = town.tx + 1.5;
        const cy = town.ty + 1.5;
        ok = herd(sim, kind, (x, y) => {
          const d = Math.hypot(x - cx, y - cy);
          return d >= 12 && d <= 20 && farFrom(sim, 12)(x, y);
        });
      }
    } else if (kind === "wolf") ok = herd(sim, kind, farFrom(sim, 24)) || herd(sim, kind, farFrom(sim, 18));
    else ok = herd(sim, kind, farFrom(sim, kind === "rabbit" ? 9 : start ? 13 : 12));
    if (!ok) break;
  }
}

export function spawnWild(sim: Sim) {
  sim.animals = [];
  sim.sky = freshSky();
  sim.wildPlan = plan(sim);
  sim.wildSeason = 0;
  for (const k of ANIMAL_KINDS) topUp(sim, k, true);
}

export const animalById = (sim: Sim, id: number) => sim.animals.find((a) => a.id === id && a.hp > 0);

/** Steps an animal toward a point. smart: find a way round obstacles (for chasing and going home). */
function go(sim: Sim, a: Animal, x: number, y: number, speed: number, dt: number, smart: boolean) {
  let tx = x;
  let ty = y;
  if (smart) {
    a.repath -= dt;
    if (a.repath <= 0) {
      a.path = findPath((cx, cy) => !wayFor(sim, cx, cy), a.x, a.y, x, y);
      a.repath = 0.6;
    }
    if (a.path.length) {
      const wp = a.path[0]!;
      if (Math.hypot(a.x - wp.x, a.y - wp.y) < 0.2) a.path.shift();
      if (a.path.length) {
        tx = a.path[0]!.x;
        ty = a.path[0]!.y;
      }
    }
  }
  const dx = tx - a.x;
  const dy = ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.05) return Math.hypot(x - a.x, y - a.y) < 0.3;
  const step = Math.min(d, speed * dt * paceAt(sim, a.x, a.y));
  const nx = a.x + (dx / d) * step;
  const ny = a.y + (dy / d) * step;
  const ox = a.x;
  const oy = a.y;
  if (open(sim, nx, ny)) {
    a.x = nx;
    a.y = ny;
  } else if (open(sim, nx, a.y)) a.x = nx;
  else if (open(sim, a.x, ny)) a.y = ny;
  const moved = Math.hypot(a.x - ox, a.y - oy);
  if (moved > 0.002) {
    a.fx = (a.x - ox) / moved;
    a.fy = (a.y - oy) / moved;
    a.anim += dt * speed * 5;
    a.stuck = 0;
  } else a.stuck += dt;
  return Math.hypot(x - a.x, y - a.y) < 0.3;
}

/** what the wild is doing this moment: who is about, which animals run together, day or night */
type Wild = { people: Unit[]; wolves: Animal[]; bands: Map<number, Animal[]>; night: boolean; winter: boolean };

/** ground close to buildings and fields, which deer and rabbits keep away from */
let towns: { sim: Sim; ver: number; near: Uint8Array } | null = null;
function nearTown(sim: Sim, x: number, y: number) {
  if (!towns || towns.sim !== sim || towns.ver !== sim.mapVer || towns.near.length !== COLS * ROWS) {
    const near = new Uint8Array(COLS * ROWS);
    for (const b of sim.buildings) {
      const { w, h } = BUILDINGS[b.kind];
      for (let ty = Math.max(0, b.ty - 3); ty < Math.min(ROWS, b.ty + h + 3); ty++)
        for (let tx = Math.max(0, b.tx - 3); tx < Math.min(COLS, b.tx + w + 3); tx++) near[ty * COLS + tx] = 1;
    }
    towns = { sim, ver: sim.mapVer, near };
  }
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && towns.near[ty * COLS + tx] === 1;
}

/** whether it can walk from where it is to (x, y) in a straight line (through the trees is fine) */
function line(sim: Sim, a: Animal, x: number, y: number) {
  const steps = Math.max(4, Math.ceil(Math.hypot(x - a.x, y - a.y) * 2));
  for (let s = 1; s <= steps; s++) if (!open(sim, a.x + ((x - a.x) * s) / steps, a.y + ((y - a.y) * s) / steps)) return false;
  return true;
}

/** a spot an animal would settle: open ground, and (for deer and rabbits) not by anyone's buildings */
const settle = (sim: Sim, a: Animal, x: number, y: number) =>
  x >= 1 && y >= 1 && x <= COLS - 1 && y <= ROWS - 1 && ground(sim, x, y) && (!prey(a) || !nearTown(sim, x, y));

/** how far it wanders from home just now: deer and rabbits keep close at night, wolves range wide */
function roamOf(a: Animal, w: Wild) {
  const roam = BEASTS[a.kind].roam;
  if (a.kind === "wolf") return roam * (w.night ? 1.8 : 0.8);
  return prey(a) && w.night ? roam * 0.6 : roam;
}

/** a clear point within reach of home to wander to */
function wanderTo(sim: Sim, a: Animal, w: Wild) {
  const roam = roamOf(a, w);
  for (let i = 0; i < 8; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.random() * roam;
    const x = a.home.x + Math.cos(ang) * r;
    const y = a.home.y + Math.sin(ang) * r;
    if (settle(sim, a, x, y) && line(sim, a, x, y)) return { x, y };
  }
  return null;
}

/** The herd's leader now and then moves the herd on to fresh grazing, and away from any town that has grown up close. */
function drift(sim: Sim, a: Animal, band: Animal[], w: Wild) {
  const crowded = prey(a) && nearTown(sim, a.home.x, a.home.y);
  if (!crowded && Math.random() > (a.kind === "wolf" ? 0.04 : w.night ? 0.08 : 0.3)) return;
  // away from the nearest building when crowded, else anywhere
  let away = Math.random() * Math.PI * 2;
  if (crowded) {
    let bd = Infinity;
    for (const b of sim.buildings) {
      const d = Math.hypot(b.tx + 1 - a.home.x, b.ty + 1 - a.home.y);
      if (d < bd) {
        bd = d;
        away = Math.atan2(a.home.y - b.ty - 1, a.home.x - b.tx - 1);
      }
    }
  }
  for (let i = 0; i < 10; i++) {
    const ang = away + (Math.random() - 0.5) * (crowded ? 1.4 : Math.PI * 2);
    const r = crowded ? 4 + Math.random() * 4 : 2 + Math.random() * 3;
    const x = a.home.x + Math.cos(ang) * r;
    const y = a.home.y + Math.sin(ang) * r;
    if (!settle(sim, a, x, y)) continue;
    for (const o of band) o.home = { x, y };
    return;
  }
}

/** Runs from a threat: the most open direction away from it. A rabbit darts this way and that. */
function flee(sim: Sim, a: Animal, fromX: number, fromY: number, time = 1.4) {
  const away = Math.atan2(a.y - fromY, a.x - fromX);
  const darts = a.kind === "rabbit";
  let best: { x: number; y: number } | null = null;
  let bd = -Infinity;
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const ang = away + off;
    // run on through any trees in the way, to open ground beyond if there is some
    let reach = 0;
    let clear = 0;
    for (let s = 1; s <= 12; s++) {
      const px = a.x + Math.cos(ang) * s * 0.5;
      const py = a.y + Math.sin(ang) * s * 0.5;
      if (!open(sim, px, py)) break;
      reach = s;
      if (ground(sim, px, py)) clear = s;
    }
    if (clear >= 3) reach = clear;
    const score = reach - Math.abs(off) * 1.5 - (clear >= 3 ? 0 : 3) + (darts ? (Math.random() - 0.5) * 4 : 0);
    if (reach >= 3 && score > bd) {
      bd = score;
      best = { x: a.x + Math.cos(ang) * reach * 0.5, y: a.y + Math.sin(ang) * reach * 0.5 };
    }
  }
  if (!best) return;
  a.mode = "flee";
  a.tx = best.x;
  a.ty = best.y;
  a.t = darts ? Math.min(time, 0.8) : time;
  a.away = false;
}

/** One bolts, and those of its herd close by bolt with it. */
function scatter(sim: Sim, a: Animal, band: Animal[], fromX: number, fromY: number) {
  flee(sim, a, fromX, fromY);
  for (const o of band) if (o !== a && o.mode !== "flee" && o.hp > 0 && Math.hypot(o.x - a.x, o.y - a.y) < 6) flee(sim, o, fromX, fromY, 1.4 + Math.random() * 0.5);
}

/** Head up, watching someone: the herd close by looks up too. */
function look(a: Animal, x: number, y: number, band: Animal[]) {
  for (const o of band) {
    if (o !== a && (o.mode !== "rest" || Math.hypot(o.x - a.x, o.y - a.y) > 5)) continue;
    o.mode = "alert";
    o.tx = x;
    o.ty = y;
    o.t = 1.2 + Math.random() * 1.2;
    face(o, x, y);
  }
}

/** Walks calmly off from someone who will not go away, and the herd's home moves off with it. */
function walkAway(sim: Sim, a: Animal, band: Animal[], fromX: number, fromY: number) {
  const away = Math.atan2(a.y - fromY, a.x - fromX);
  for (let i = 0; i < 14; i++) {
    const ang = away + (Math.random() - 0.5) * (i < 7 ? 1.4 : 3.2);
    const r = 2.5 + Math.random() * 2;
    const x = a.x + Math.cos(ang) * r;
    const y = a.y + Math.sin(ang) * r;
    if (!settle(sim, a, x, y) || !line(sim, a, x, y)) continue;
    a.mode = "walk";
    a.tx = x;
    a.ty = y;
    a.t = 6;
    a.away = true;
    if (Math.hypot(a.home.x - fromX, a.home.y - fromY) < BEASTS[a.kind].wary + 1) for (const o of band) o.home = { x, y };
    return;
  }
  // nowhere calm to go: it runs
  flee(sim, a, fromX, fromY);
}

function face(a: Animal, x: number, y: number) {
  const d = Math.hypot(x - a.x, y - a.y);
  if (d < 0.01) return;
  a.fx = (x - a.x) / d;
  a.fy = (y - a.y) / d;
}

const landUnits = (sim: Sim) => sim.units.filter((u) => u.hp > 0 && !u.aboard && u.kind !== "fisher" && u.kind !== "transport" && u.kind !== "galley" && u.kind !== "bombard");

function nearest(units: Unit[], x: number, y: number, r: number) {
  let best: Unit | null = null;
  let bd = r;
  for (const u of units) {
    const d = Math.hypot(u.x - x, u.y - y);
    if (d < bd) {
      bd = d;
      best = u;
    }
  }
  return best;
}

/** What a deer or rabbit is wary of: people, and wolves (seen a little further off). */
function threat(a: Animal, w: Wild, r: number) {
  let best: { x: number; y: number; d: number; wolf: boolean } | null = null;
  for (const u of w.people) {
    const d = Math.hypot(u.x - a.x, u.y - a.y);
    if (d < r && (!best || d < best.d)) best = { x: u.x, y: u.y, d, wolf: false };
  }
  for (const o of w.wolves) {
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d < r + 1 && (!best || d < best.d)) best = { x: o.x, y: o.y, d, wolf: true };
  }
  return best;
}

/** how far off a wolf notices someone: further at night and in winter */
export const wolfSight = (sim: Sim) => 3.2 + (1 - daylight(sim.clock)) * 3 + (seasonOf(sim.clock) === 3 ? 1 : 0);

/** A hungry pack, at night or in winter, goes after a carcass left lying or hunts the nearest deer or rabbit. */
function packHunts(sim: Sim, a: Animal, band: Animal[], w: Wild, dt: number) {
  a.hunger = (a.hunger ?? 90 + Math.random() * 240) - dt;
  if (a !== band[0] || a.hunger > 0 || !(w.night || w.winter) || (a.mode !== "rest" && a.mode !== "walk")) return;
  const meat = sim.nodes.find((n) => n.meat && n.amount > 0 && Math.hypot(n.x + 0.5 - a.x, n.y + 0.5 - a.y) < 10);
  if (meat) {
    for (const o of band) eatAt(o, meat);
    return;
  }
  let quarry: Animal | null = null;
  let bd = 13;
  for (const o of sim.animals) {
    if (o.hp <= 0 || !prey(o)) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d < bd && Math.hypot(o.x - a.home.x, o.y - a.home.y) < BEASTS.wolf.leash + 4) {
      bd = d;
      quarry = o;
    }
  }
  if (!quarry) {
    a.hunger = 40;
    return;
  }
  for (const o of band) {
    if (o.hp <= 0 || Math.hypot(o.x - a.x, o.y - a.y) > 8 || o.mode === "chase") continue;
    Object.assign(o, { mode: "chase", prey: quarry.id, foe: 0, t: 30, repath: 0, stuck: 0 });
  }
}

function eatAt(a: Animal, meat: Node) {
  a.mode = "eat";
  a.foe = meat.id;
  a.prey = undefined;
  a.tx = meat.x + 0.5 + (Math.random() - 0.5) * 1.2;
  a.ty = meat.y + 0.5 + (Math.random() - 0.5) * 1.2;
  a.t = 18 + Math.random() * 10;
  a.repath = 0;
}

/** A wolf after a deer or rabbit: it bites when it catches up; the kill is left as a carcass the pack eats from. */
function chasePrey(sim: Sim, a: Animal, band: Animal[], w: Wild, dt: number) {
  const spec = BEASTS[a.kind];
  const q = animalById(sim, a.prey!);
  // a pack follows a running deer a good way, but not for ever
  if (!q || a.t <= 0 || a.stuck > 3 || Math.hypot(q.x - a.home.x, q.y - a.home.y) > spec.leash * 3.5) {
    a.prey = undefined;
    a.mode = "home";
    a.repath = 0;
    if (a === band[0]) a.hunger = 90 + Math.random() * 60;
    return;
  }
  const d = Math.hypot(q.x - a.x, q.y - a.y);
  if (d > 0.62) {
    go(sim, a, q.x, q.y, spec.run, dt, true);
    return;
  }
  face(a, q.x, q.y);
  if (a.cd > 0) return;
  a.cd = spec.cd;
  q.hp -= spec.dmg;
  q.flash = 0.2;
  if (q.hp > 0) {
    const theirs = (q.herd && w.bands.get(q.herd)) || [q];
    scatter(sim, q, theirs, a.x, a.y);
    return;
  }
  const meat = killAnimal(sim, q);
  for (const o of band) {
    if (o.prey !== q.id) continue;
    if (meat) eatAt(o, meat);
    else Object.assign(o, { mode: "home", prey: undefined, repath: 0 });
  }
  band[0]!.hunger = 300 + Math.random() * 240;
}

function stepAnimal(sim: Sim, a: Animal, w: Wild, dt: number) {
  const spec = BEASTS[a.kind];
  a.t -= dt;
  a.cd = Math.max(0, a.cd - dt);
  a.flash = Math.max(0, a.flash - dt);
  const fromHome = Math.hypot(a.x - a.home.x, a.y - a.home.y);
  const band = (a.herd !== undefined && w.bands.get(a.herd)) || [a];
  const people = w.people;
  if (a.mode !== "flee" && a.tire) a.tire = Math.max(0, a.tire - dt * 0.05);

  if (prey(a)) {
    if (a.mode !== "flee") {
      const th = threat(a, w, spec.wary * (w.night ? 0.8 : 1));
      // close, or a wolf: bolt, and the herd with it
      if (th && (th.d < spec.shy || th.wolf)) {
        scatter(sim, a, band, th.x, th.y);
        return;
      }
      // further off: look up and watch
      if (th && (a.mode === "rest" || (a.mode === "walk" && !a.away))) look(a, th.x, th.y, band);
    }
  } else if (a.kind === "boar") {
    // a boar stops rooting and stares at anyone who comes close, but only fights if hurt
    if (a.mode === "rest" || a.mode === "walk") {
      const near = nearest(people, a.x, a.y, spec.wary);
      if (near) look(a, near.x, near.y, [a]);
    }
  } else if (a.kind === "wolf") {
    if (a.mode !== "chase" && a.mode !== "home" && a.hp > spec.hp * 0.35) {
      // a wolf goes for anyone who comes near its ground
      const near = nearest(people, a.x, a.y, wolfSight(sim));
      if (near && Math.hypot(near.x - a.home.x, near.y - a.home.y) < spec.leash) {
        a.mode = "chase";
        a.foe = near.id;
        a.prey = undefined;
        a.repath = 0;
      }
    }
    packHunts(sim, a, band, w, dt);
  }

  if (a.mode === "chase") {
    if (a.prey) return chasePrey(sim, a, band, w, dt);
    const foe = people.find((u) => u.id === a.foe);
    // a badly hurt wolf, or one led too far, goes home
    if (!foe || Math.hypot(foe.x - a.home.x, foe.y - a.home.y) > spec.leash || (a.kind === "wolf" && a.hp < spec.hp * 0.35)) {
      a.mode = "home";
      a.foe = 0;
      a.repath = 0;
    } else {
      const d = Math.hypot(foe.x - a.x, foe.y - a.y);
      if (d < 0.62) {
        a.fx = foe.x - a.x;
        a.fy = foe.y - a.y;
        if (a.cd <= 0) {
          hurtUnit(sim, foe, spec.dmg, { kind: "animal", id: a.id });
          a.cd = spec.cd;
        }
      } else go(sim, a, foe.x, foe.y, spec.run, dt, true);
    }
    return;
  }
  if (a.mode === "eat") {
    const meat = sim.nodes.find((n) => n.id === a.foe && n.meat);
    if (!meat || meat.amount <= 0 || a.t <= 0) {
      a.mode = "home";
      a.foe = 0;
      a.repath = 0;
      return;
    }
    if (Math.hypot(a.tx - a.x, a.ty - a.y) > 0.3) go(sim, a, a.tx, a.ty, spec.walk * 2, dt, true);
    else {
      face(a, meat.x + 0.5, meat.y + 0.5);
      meat.amount = Math.max(0, meat.amount - dt * 1.5);
    }
    return;
  }
  if (a.mode === "home") {
    if (go(sim, a, a.home.x, a.home.y, spec.walk * 1.8, dt, true) || fromHome < 1.2 || a.stuck > 1.5) {
      a.mode = "rest";
      a.t = 2 + Math.random() * 3;
    }
    return;
  }
  if (a.mode === "flee") {
    a.tire = Math.min(1, (a.tire ?? 0) + dt * 0.07);
    const legs = (a.hp < spec.hp * 0.5 ? 0.85 : 1) * (1 - 0.45 * a.tire);
    if (go(sim, a, a.tx, a.ty, spec.run * legs, dt, false) || a.t <= 0 || a.stuck > 0.4) {
      a.mode = "rest";
      a.t = 1 + Math.random() * 2;
      // a frightened herd settles where it ran to
      if (fromHome > spec.roam + 2 && ground(sim, a.x, a.y)) for (const o of band) o.home = { x: a.x, y: a.y };
    }
    return;
  }
  if (a.mode === "alert") {
    face(a, a.tx, a.ty);
    if (a.t > 0) return;
    // still there: deer and rabbits move off; a boar goes back to rooting about
    const th = prey(a) ? threat(a, w, spec.wary) : null;
    if (th) walkAway(sim, a, band, th.x, th.y);
    else {
      a.mode = "rest";
      a.t = 1 + Math.random() * 2;
    }
    return;
  }
  // resting animals heal
  a.hp = Math.min(spec.hp, a.hp + dt * (a.kind === "rabbit" ? 0.2 : 0.6));
  if (a.mode === "walk") {
    if (go(sim, a, a.tx, a.ty, spec.walk * (a.away ? 1.3 : 1), dt, false) || a.t <= 0 || a.stuck > 0.8) {
      a.mode = "rest";
      a.away = false;
      // deer and rabbits lie low through the night; wolves doze through the day
      const lazy = (prey(a) && w.night) || (a.kind === "wolf" && !w.night) ? 2 : a.kind === "wolf" ? 0.6 : 1;
      a.t = (2 + Math.random() * 5) * lazy;
    }
    return;
  }
  // a little room between those resting together
  for (const o of band) {
    if (o === a) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d > 0.001 && d < 0.45) {
      const nx = a.x - ((o.x - a.x) / d) * dt * 0.3;
      const ny = a.y - ((o.y - a.y) / d) * dt * 0.3;
      if (open(sim, nx, ny)) {
        a.x = nx;
        a.y = ny;
      }
    }
  }
  if (a.t <= 0) {
    if (a === band[0]) drift(sim, a, band, w);
    // strayed from the herd (or the herd moved on): find the way back to it
    if (Math.hypot(a.x - a.home.x, a.y - a.home.y) > roamOf(a, w) + 2) {
      a.mode = "home";
      a.repath = 0;
      return;
    }
    const to = wanderTo(sim, a, w);
    if (to) {
      a.mode = "walk";
      a.tx = to.x;
      a.ty = to.y;
      a.t = 8;
    } else a.t = 2;
  }
}

/** A blow to an animal. Deer and rabbits run (the herd with them); a boar or wolf turns on whoever did it. */
export function hurtAnimal(sim: Sim, a: Animal, dmg: number, by?: Unit) {
  if (a.hp <= 0) return;
  a.hp -= dmg;
  a.flash = 0.2;
  floatText(sim, a.x, a.y - 0.2, String(Math.round(dmg)), "#f0e2c4");
  ping(sim, "hit");
  if (a.hp <= 0) {
    killAnimal(sim, a);
    return;
  }
  if (!by) return;
  if (prey(a)) {
    flee(sim, a, by.x, by.y, 1.0);
    for (const o of sim.animals) if (o !== a && (a.herd !== undefined ? o.herd === a.herd : o.kind === a.kind) && o.mode !== "flee" && Math.hypot(o.x - a.x, o.y - a.y) < 6) flee(sim, o, by.x, by.y, 1.6);
  } else if (a.mode !== "home" || a.kind === "boar") {
    a.mode = "chase";
    a.foe = by.id;
    a.prey = undefined;
    a.repath = 0;
    // the rest of the pack joins in
    if (a.kind === "wolf") for (const o of sim.animals) if (o !== a && o.kind === "wolf" && o.mode !== "chase" && Math.hypot(o.x - a.x, o.y - a.y) < 6) Object.assign(o, { mode: "chase", foe: by.id, prey: undefined, repath: 0 });
  }
}

function killAnimal(sim: Sim, a: Animal): Node | null {
  a.hp = 0;
  burst(sim, a.x, a.y, "#8a5a3a", 8);
  const food = BEASTS[a.kind].food;
  let carcass: Node | null = null;
  if (food > 0) {
    let tx = Math.max(0, Math.min(COLS - 1, Math.floor(a.x)));
    let ty = Math.max(0, Math.min(ROWS - 1, Math.floor(a.y)));
    // one that falls among the trees is left at the edge of the wood, where hunters can reach it
    if (takenCell(sim, tx, ty)) {
      let best: { x: number; y: number; d: number } | null = null;
      for (let y = ty - 4; y <= ty + 4; y++)
        for (let x = tx - 4; x <= tx + 4; x++) {
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS || takenCell(sim, x, y)) continue;
          const d = Math.hypot(x + 0.5 - a.x, y + 0.5 - a.y);
          if (!best || d < best.d) best = { x, y, d };
        }
      if (best) {
        tx = best.x;
        ty = best.y;
      }
    }
    carcass = { id: newId(sim), kind: "food", x: tx, y: ty, amount: food, farm: false, sea: false, meat: a.kind, grew: sim.clock };
    sim.nodes.push(carcass);
    sim.mapVer++;
  }
  // hunters set to work on what they caught; anyone else goes back to what they were doing
  for (const u of sim.units) {
    if (u.order.t !== "attack" || u.order.kind !== "animal" || u.order.id !== a.id) continue;
    if (carcass && u.kind === "villager" && !u.order.after) u.order = { t: "gather", node: carcass.id };
    else u.order = u.order.after ?? (u.order.resume ? { t: "move", ...u.order.resume } : { t: "idle" });
    u.path = [];
    u.goalKey = "";
  }
  return carcass;
}

/** The world's turn: weather, the seasons bringing animals back, and every animal. */
export function stepWild(sim: Sim, dt: number) {
  stepSky(sim, dt);
  const slot = Math.floor(sim.clock / RESTOCK);
  if (slot !== sim.wildSeason) {
    sim.wildSeason = slot;
    // every few minutes new animals wander in: deer and rabbits (not in winter), and now and then wolves and boar
    if (seasonOf(sim.clock) !== 3) for (const k of ["deer", "rabbit"] as const) topUp(sim, k, false);
    if (slot % 2 === 0) for (const k of ["wolf", "boar"] as const) topUp(sim, k, false);
  }
  const bands = new Map<number, Animal[]>();
  for (const a of sim.animals) {
    if (a.hp <= 0 || a.herd === undefined) continue;
    const band = bands.get(a.herd);
    if (band) band.push(a);
    else bands.set(a.herd, [a]);
  }
  const w: Wild = {
    people: landUnits(sim),
    wolves: sim.animals.filter((a) => a.kind === "wolf" && a.hp > 0),
    bands,
    night: daylight(sim.clock) < 0.5,
    winter: seasonOf(sim.clock) === 3,
  };
  for (const a of sim.animals) if (a.hp > 0) stepAnimal(sim, a, w, dt);
  if (sim.animals.some((a) => a.hp <= 0)) sim.animals = sim.animals.filter((a) => a.hp > 0);
  // picked-clean carcasses are cleared away after a while
  if (sim.nodes.some((n) => n.meat && n.amount <= 0 && sim.clock - (n.grew ?? 0) > 40)) {
    sim.nodes = sim.nodes.filter((n) => !(n.meat && n.amount <= 0 && sim.clock - (n.grew ?? 0) > 40));
  }
}

/** the nearest animal a soldier should deal with: wolves and angry boar */
export function nearestBeast(sim: Sim, x: number, y: number, r: number) {
  let best: Animal | null = null;
  let bd = r;
  for (const a of sim.animals) {
    if (a.hp <= 0 || !hostile(a)) continue;
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}
