/**
 * The living world around the kingdoms: the seasons, day and night, the weather (rain brings
 * back berry bushes and trees) and the wild animals: deer and rabbits to hunt, boar that fight
 * back and wolves that prowl, bolder at night and in winter.
 */
import { BUILDINGS, COLS, ROWS } from "./content";
import { findPath } from "./path";
import { blockedCell, burst, floatText, hurtUnit, newId, ping, takenCell, type Node, type Sim, type Unit } from "./sim";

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
 * shy: how close anyone may come before it runs; roam: how far it wanders from home;
 * leash: how far from home it will chase; food: what its carcass gives.
 */
export const BEASTS: Record<AnimalKind, { name: string; hp: number; walk: number; run: number; dmg: number; cd: number; food: number; shy: number; roam: number; leash: number; herd: [number, number] }> = {
  deer: { name: "Deer", hp: 18, walk: 0.8, run: 2.7, dmg: 0, cd: 1, food: 140, shy: 2.3, roam: 5, leash: 0, herd: [3, 4] },
  rabbit: { name: "Rabbit", hp: 6, walk: 0.7, run: 3.1, dmg: 0, cd: 1, food: 40, shy: 1.9, roam: 3, leash: 0, herd: [1, 2] },
  boar: { name: "Boar", hp: 110, walk: 0.6, run: 2.1, dmg: 4.5, cd: 1.3, food: 240, shy: 0, roam: 3, leash: 9, herd: [1, 1] },
  wolf: { name: "Wolf", hp: 45, walk: 0.9, run: 2.4, dmg: 4, cd: 1.1, food: 0, shy: 0, roam: 6, leash: 12, herd: [2, 3] },
};

export type Animal = {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  hp: number;
  home: { x: number; y: number };
  /** rest: grazing or lying low; walk: wandering; flee; chase: after someone; home: going back */
  mode: "rest" | "walk" | "flee" | "chase" | "home";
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

function addAnimal(sim: Sim, kind: AnimalKind, x: number, y: number, home: { x: number; y: number }) {
  const a: Animal = {
    id: newId(sim), kind, x, y, hp: BEASTS[kind].hp, home, mode: "rest", tx: x, ty: y, t: Math.random() * 4,
    foe: 0, cd: 0, anim: Math.random() * 10, fx: Math.random() < 0.5 ? -1 : 1, fy: 0, flash: 0, path: [], repath: 0, stuck: 0,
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
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 12; j++) {
      const x = at.x + Math.floor(Math.random() * 3) - 1;
      const y = at.y + Math.floor(Math.random() * 3) - 1;
      if (!freeTile(sim, x, y)) continue;
      addAnimal(sim, kind, x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, home);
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
  const step = Math.min(d, speed * dt);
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

/** a clear point within reach of home to wander to */
function wanderTo(sim: Sim, a: Animal) {
  const roam = BEASTS[a.kind].roam;
  for (let i = 0; i < 8; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.random() * roam;
    const x = a.home.x + Math.cos(ang) * r;
    const y = a.home.y + Math.sin(ang) * r;
    if (x < 1 || y < 1 || x > COLS - 1 || y > ROWS - 1 || !ground(sim, x, y)) continue;
    // only somewhere it can walk to in a straight line (through the trees is fine)
    let clear = true;
    for (let s = 1; s <= 6 && clear; s++) clear = open(sim, a.x + ((x - a.x) * s) / 6, a.y + ((y - a.y) * s) / 6);
    if (clear) return { x, y };
  }
  return null;
}

/** Runs from a threat: the most open direction away from it. */
function flee(sim: Sim, a: Animal, fromX: number, fromY: number, time = 1.4) {
  const away = Math.atan2(a.y - fromY, a.x - fromX);
  let best: { x: number; y: number } | null = null;
  let bd = -1;
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const ang = away + off;
    const x = a.x + Math.cos(ang) * 4.5;
    const y = a.y + Math.sin(ang) * 4.5;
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
    const score = reach - Math.abs(off) * 1.5 - (clear >= 3 ? 0 : 3);
    if (reach >= 3 && score > bd) {
      bd = score;
      best = { x: a.x + Math.cos(ang) * reach * 0.5, y: a.y + Math.sin(ang) * reach * 0.5 };
    }
    void x;
    void y;
  }
  if (!best) return;
  a.mode = "flee";
  a.tx = best.x;
  a.ty = best.y;
  a.t = time;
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

/** how far off a wolf notices someone: further at night and in winter */
export const wolfSight = (sim: Sim) => 3.2 + (1 - daylight(sim.clock)) * 3 + (seasonOf(sim.clock) === 3 ? 1 : 0);

function stepAnimal(sim: Sim, a: Animal, people: Unit[], dt: number) {
  const spec = BEASTS[a.kind];
  a.t -= dt;
  a.cd = Math.max(0, a.cd - dt);
  a.flash = Math.max(0, a.flash - dt);
  const fromHome = Math.hypot(a.x - a.home.x, a.y - a.home.y);

  if (prey(a)) {
    if (a.mode !== "flee") {
      const near = nearest(people, a.x, a.y, spec.shy);
      if (near) flee(sim, a, near.x, near.y);
    }
  } else if (a.kind === "wolf" && a.mode !== "chase" && a.mode !== "home" && a.hp > spec.hp * 0.35) {
    // a wolf goes for anyone who comes near its ground
    const sight = wolfSight(sim);
    const near = nearest(people, a.x, a.y, sight);
    if (near && Math.hypot(near.x - a.home.x, near.y - a.home.y) < spec.leash) {
      a.mode = "chase";
      a.foe = near.id;
      a.repath = 0;
    }
  }

  if (a.mode === "chase") {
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
  if (a.mode === "home") {
    if (go(sim, a, a.home.x, a.home.y, spec.walk * 1.8, dt, true) || fromHome < 1.2 || a.stuck > 1.5) {
      a.mode = "rest";
      a.t = 2 + Math.random() * 3;
    }
    return;
  }
  if (a.mode === "flee") {
    if (go(sim, a, a.tx, a.ty, spec.run * (a.hp < spec.hp * 0.5 ? 0.85 : 1), dt, false) || a.t <= 0 || a.stuck > 0.4) {
      a.mode = "rest";
      a.t = 1 + Math.random() * 2;
      // a frightened herd settles where it ran to
      if (fromHome > spec.roam + 2 && ground(sim, a.x, a.y)) a.home = { x: a.x, y: a.y };
    }
    return;
  }
  // resting animals heal
  a.hp = Math.min(spec.hp, a.hp + dt * (a.kind === "rabbit" ? 0.2 : 0.6));
  if (a.mode === "walk") {
    if (go(sim, a, a.tx, a.ty, spec.walk, dt, false) || a.t <= 0 || a.stuck > 0.8) {
      a.mode = "rest";
      a.t = 2 + Math.random() * 5;
    }
    return;
  }
  if (a.t <= 0) {
    const to = wanderTo(sim, a);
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
  if (a.hp <= 0) return killAnimal(sim, a);
  if (!by) return;
  if (prey(a)) {
    flee(sim, a, by.x, by.y, 1.0);
    for (const o of sim.animals) if (o !== a && o.kind === a.kind && o.mode !== "flee" && Math.hypot(o.x - a.x, o.y - a.y) < 5) flee(sim, o, by.x, by.y, 1.6);
  } else if (a.mode !== "home" || a.kind === "boar") {
    a.mode = "chase";
    a.foe = by.id;
    a.repath = 0;
    // the rest of the pack joins in
    if (a.kind === "wolf") for (const o of sim.animals) if (o !== a && o.kind === "wolf" && o.mode !== "chase" && Math.hypot(o.x - a.x, o.y - a.y) < 6) Object.assign(o, { mode: "chase", foe: by.id, repath: 0 });
  }
}

function killAnimal(sim: Sim, a: Animal) {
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
  const people = landUnits(sim);
  for (const a of sim.animals) if (a.hp > 0) stepAnimal(sim, a, people, dt);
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
