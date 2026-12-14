// Siege Party world server: built from siege-world/src. Run: node world.mjs

// src/server.ts
import { createServer } from "node:http";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

// ../siege-party-3d/src/game/content.ts
var SIZE = { minW: 32, maxW: 256, minH: 48, maxH: 384, w: 64, h: 96 };
var COLS = SIZE.w;
var ROWS = SIZE.h;
function fitSize(w, h) {
  const fit = (v, lo, hi, or) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v / 2) * 2)) : or;
  return { w: fit(w, SIZE.minW, SIZE.maxW, SIZE.w), h: fit(h, SIZE.minH, SIZE.maxH, SIZE.h) };
}
function setSize(w, h) {
  const s = fitSize(w, h);
  COLS = s.w;
  ROWS = s.h;
}
var MAX_SEATS = 10;
var isNorth = (p) => p === 1 || p === 2 || p === 4 || p === 6 || p === 8;
var isLeft = (p) => p === 0 || p === 2;
var SEATS = [
  { name: "Blue", main: "#2f9fb0", dark: "#17606c", light: "#8fe0ea" },
  { name: "Red", main: "#d4503f", dark: "#852c21", light: "#ffab9c" },
  { name: "Green", main: "#5aa83c", dark: "#33671f", light: "#b4ee94" },
  { name: "Gold", main: "#d29a1e", dark: "#855d0a", light: "#ffdc82" },
  { name: "Purple", main: "#9a5fd0", dark: "#5c3485", light: "#d9b8f7" },
  { name: "Orange", main: "#e8792b", dark: "#8f4512", light: "#ffc08f" },
  { name: "Pink", main: "#d95f9f", dark: "#863661", light: "#ffb6da" },
  { name: "Navy", main: "#4060cc", dark: "#22357a", light: "#a9bcff" },
  { name: "Silver", main: "#9aa6b2", dark: "#58626c", light: "#e2e9f0" },
  { name: "Coal", main: "#4b4b55", dark: "#25252b", light: "#a3a3b0" }
];
var STYLE = { forest: 0, stone: 1, horse: 2, sun: 3 };
var HOLD = 10;
var berth = (k) => k === "ram" ? 3 : 1;
var UNIT_KINDS = ["villager", "militia", "archer", "rider", "ram", "fisher", "transport", "galley", "bombard"];
var BUILD_KINDS = ["town", "house", "farm", "barracks", "range", "tower", "palisade", "wall", "gate", "store", "stable", "workshop", "smithy", "dock", "manor", "market", "castle", "bridge", "mine"];
var AGES = ["", "Village", "Town", "Castle"];
var soldier = (k) => k === "militia" || k === "archer" || k === "rider" || k === "ram" || k === "galley" || k === "bombard";
var central = (k) => k === "town" || k === "castle";
var VS = {
  militia: { rider: 1.5, ram: 1.6 },
  archer: { militia: 1.9, rider: 0.8, ram: 0.25 },
  rider: { archer: 1.8, ram: 1.4, bombard: 1, villager: 1 },
  villager: { ram: 1.5 },
  galley: { ram: 0.25 },
  town: { ram: 0.35 },
  castle: { ram: 0.35 },
  tower: { ram: 0.35 }
};
function vs(attacker, target) {
  return VS[attacker]?.[target] ?? 1;
}
var TOUGH = { palisade: 0.3, wall: 0.3, gate: 0.3, tower: 0.4, castle: 0.4, bridge: 0.4 };
var BRIDGE_REACH = 3;
var SIEGE = ["ram", "bombard"];
function tough(attacker, target) {
  return SIEGE.includes(attacker) ? 1 : TOUGH[target] ?? 1;
}
var SHELTER = {
  town: { room: 10, takes: ["villager", "archer"] },
  castle: { room: 20, takes: ["villager", "archer", "militia"] },
  tower: { room: 5, takes: ["archer"] },
  house: { room: 5, takes: ["villager"], last: true },
  manor: { room: 12, takes: ["villager"], last: true }
};
var CREW = {
  fisher: { need: 1, takes: ["villager"] },
  galley: { need: 2, takes: ["militia", "archer"] },
  bombard: { need: 3, takes: ["militia", "archer"] }
};
var FOLK_ARROW = 4;
var HALL_GAP = 10;
var NEAR_PICK = 5;
var REPAIR_SHARE = 0.5;
var REPAIR_RATE = 10;
var REPAIR_CREW = 4;
var HALL_WORTH = { wood: 250, stone: 100 };
var NO_BUILD = 8;
var GOODS = ["food", "wood", "stone"];
var BASE_PRICE = 100;
var TECHS = {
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
  winch: { name: "Winch", effect: "mines +40% more", cost: { wood: 250, gold: 200 }, time: 45, at: "mine", age: 3, after: "shoring" }
};
var UNITS = {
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
    age: 1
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
    age: 1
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
    age: 2
  },
  rider: {
    name: "Rider",
    cost: { food: 80, gold: 40 },
    train: 14,
    hp: 130,
    speed: 3.5,
    dmg: 10,
    range: 0.55,
    cd: 1,
    vision: 6.5,
    siege: 0.8,
    carry: 0,
    age: 2
  },
  ram: {
    name: "Ram",
    cost: { wood: 160, gold: 60 },
    train: 20,
    hp: 300,
    speed: 1.25,
    dmg: 9,
    range: 0.7,
    cd: 2,
    vision: 4,
    siege: 9,
    carry: 0,
    age: 3
  },
  fisher: { name: "Fishing boat", cost: { wood: 70 }, train: 10, hp: 80, speed: 2.3, dmg: 0, range: 0.5, cd: 1, vision: 5, siege: 0, carry: 15, age: 1, naval: true },
  transport: { name: "Transport", cost: { wood: 120 }, train: 14, hp: 240, speed: 2.5, dmg: 0, range: 0.5, cd: 1, vision: 5.5, siege: 0, carry: 0, age: 1, naval: true },
  galley: { name: "Galley", cost: { wood: 100, gold: 40 }, train: 14, hp: 180, speed: 2.6, dmg: 9, range: 4.5, cd: 1.2, vision: 6.8, siege: 0.7, carry: 0, age: 2, naval: true },
  bombard: { name: "Bombard ship", cost: { wood: 160, gold: 110 }, train: 22, hp: 220, speed: 1.7, dmg: 13, range: 6, cd: 2.8, vision: 6.8, siege: 5.5, carry: 0, age: 3, naval: true }
};
var BUILDINGS = {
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
    trains: ["villager"]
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
    place: true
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
    place: true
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
    trains: ["militia"]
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
    trains: ["archer"]
  },
  tower: {
    age: 2,
    name: "Tower",
    cost: { wood: 80, stone: 80 },
    build: 20,
    hp: 1e3,
    w: 2,
    h: 2,
    pop: 0,
    vision: 6.2,
    place: true,
    attack: { dmg: 12, range: 4.7, cd: 0.88 }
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
    wall: true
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
    wall: true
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
    wall: true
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
    place: true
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
    trains: ["rider"]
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
    trains: ["ram"]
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
    place: true
  },
  /** buy and sell food, wood and stone for gold */
  market: { age: 3, name: "Market", cost: { wood: 175, gold: 50 }, build: 30, hp: 1200, w: 3, h: 3, pop: 0, vision: 5, place: true },
  /** a fortress that does everything a Hall does, and more */
  castle: {
    age: 3,
    name: "Castle",
    cost: { stone: 450, wood: 200 },
    build: 60,
    hp: 4800,
    w: 4,
    h: 4,
    pop: 10,
    room: 10,
    vision: 10,
    place: true,
    attack: { dmg: 14, range: 6.5, cd: 0.9 },
    trains: ["villager", "militia", "archer", "rider"]
  },
  /** not built from scratch: a cottage is enlarged into one */
  manor: { age: 2, name: "Manor", cost: { wood: 120, stone: 80 }, build: 20, hp: 780, w: 2, h: 2, pop: 12, vision: 4 },
  bridge: { age: 1, name: "Bridge", cost: { wood: 25 }, build: 6, hp: 700, w: 1, h: 1, pop: 0, vision: 2.5, place: true, bridge: true },
  /** dug into a gold vein or a stone seam at the foot of a mountain: it never runs out, but is slow until improved */
  mine: { age: 2, name: "Mine", cost: { wood: 175 }, build: 35, hp: 900, w: 2, h: 2, pop: 0, vision: 4, place: true },
  dock: { age: 1, name: "Dock", cost: { wood: 120 }, build: 14, hp: 650, w: 2, h: 2, pop: 0, vision: 6, place: true, shore: true, trains: ["fisher", "transport", "galley", "bombard"] }
};
var GATHER = {
  wood: 6.5,
  food: 7.5,
  gold: 5.5,
  stone: 5.5
};
var FARM_RATE = 4.6;
var MINE_RATE = 0.45;
var MINE_TECHS = ["picks", "shoring", "winch"];
var UPKEEP = {
  villager: { food: 2, gold: 0 },
  militia: { food: 3, gold: 1 },
  archer: { food: 3, gold: 1 },
  rider: { food: 4, gold: 2 },
  ram: { food: 0, gold: 2 },
  fisher: { food: 0, gold: 0 },
  transport: { food: 0, gold: 0 },
  galley: { food: 0, gold: 2 },
  bombard: { food: 0, gold: 3 }
};
var MARKET_HOLD = 1e3;
var MARKET_BITE = 1.5;
var MARKET_CUT = { sell: 0.85, buy: 1.15 };
var FISH_RATE = 6;
var HALL_KEEPS = [0, 400, 650, 900];
var KEEPS = { castle: 1500, store: 250 };
var keeps = (kind, age) => kind === "town" ? HALL_KEEPS[Math.max(1, Math.min(3, age))] : KEEPS[kind] ?? 0;
var STORE_STEPS = [
  { name: "Large storehouse", keeps: 500, cost: { wood: 90 }, time: 15, age: 1 },
  { name: "Warehouse", keeps: 800, cost: { wood: 140, stone: 60 }, time: 20, age: 2 },
  { name: "Great warehouse", keeps: 1200, cost: { wood: 200, stone: 120 }, time: 25, age: 3 }
];
var storeKeeps = (level = 0) => level > 0 ? STORE_STEPS[Math.min(level, STORE_STEPS.length) - 1].keeps : KEEPS.store;
var storeName = (level = 0) => level > 0 ? STORE_STEPS[Math.min(level, STORE_STEPS.length) - 1].name : BUILDINGS.store.name;
var START_RES = {
  food: 200,
  wood: 220,
  gold: 80,
  stone: 60
};
function canAfford(stock, cost) {
  return Object.keys(cost).every((k) => stock[k] >= (cost[k] ?? 0));
}
function pay(stock, cost) {
  Object.keys(cost).forEach((k) => {
    stock[k] -= cost[k] ?? 0;
  });
}

// ../siege-party-3d/src/game/path.ts
var DIRS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414]
];
var gScore = new Float32Array(0);
var prev = new Int32Array(0);
var closed = new Uint8Array(0);
function findPath(blocked, sx, sy, gx, gy, slow) {
  let x0 = Math.floor(sx);
  let y0 = Math.floor(sy);
  const x1 = Math.max(0, Math.min(COLS - 1, Math.floor(gx)));
  const y1 = Math.max(0, Math.min(ROWS - 1, Math.floor(gy)));
  if (blocked(x0, y0)) {
    let found2 = false;
    for (let r = 1; r <= 2 && !found2; r++) {
      for (let y = y0 - r; y <= y0 + r && !found2; y++) {
        for (let x = x0 - r; x <= x0 + r; x++) {
          if (!blocked(x, y)) {
            x0 = x;
            y0 = y;
            found2 = true;
            break;
          }
        }
      }
    }
    if (!found2) return [];
  }
  if (x0 === x1 && y0 === y1) return [{ x: x1 + 0.5, y: y1 + 0.5 }];
  if (gScore.length !== COLS * ROWS) {
    gScore = new Float32Array(COLS * ROWS);
    prev = new Int32Array(COLS * ROWS);
    closed = new Uint8Array(COLS * ROWS);
  }
  gScore.fill(1e9);
  prev.fill(-1);
  closed.fill(0);
  const heur = (x, y) => {
    const dx = Math.abs(x - x1);
    const dy = Math.abs(y - y1);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  const heap = [];
  const push = (i, f) => {
    let c = heap.length;
    heap.push({ i, f });
    while (c > 0) {
      const up = c - 1 >> 1;
      if (heap[up].f <= f) break;
      heap[c] = heap[up];
      c = up;
    }
    heap[c] = { i, f };
  };
  const pop = () => {
    const top = heap[0];
    const last2 = heap.pop();
    if (heap.length) {
      let c = 0;
      for (; ; ) {
        let k = c * 2 + 1;
        if (k >= heap.length) break;
        if (k + 1 < heap.length && heap[k + 1].f < heap[k].f) k++;
        if (heap[k].f >= last2.f) break;
        heap[c] = heap[k];
        c = k;
      }
      heap[c] = last2;
    }
    return top.i;
  };
  const trace = (end2) => {
    const path = [];
    for (let p = end2; p >= 0; p = prev[p]) path.push({ x: p % COLS + 0.5, y: (p / COLS | 0) + 0.5 });
    path.reverse();
    path.shift();
    return path;
  };
  const start = y0 * COLS + x0;
  gScore[start] = 0;
  push(start, heur(x0, y0));
  let near = start;
  let nearH = heur(x0, y0);
  while (heap.length) {
    const cur = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % COLS;
    const cy = cur / COLS | 0;
    if (cx === x1 && cy === y1) return trace(cur);
    const h = heur(cx, cy);
    if (h < nearH) {
      nearH = h;
      near = cur;
    }
    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const ni = ny * COLS + nx;
      if (closed[ni] || blocked(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (blocked(cx + dx, cy) || blocked(cx, cy + dy))) continue;
      const ng = gScore[cur] + (slow ? cost * slow(nx, ny) : cost);
      if (ng < gScore[ni]) {
        gScore[ni] = ng;
        prev[ni] = cur;
        push(ni, ng + heur(nx, ny));
      }
    }
  }
  return trace(near);
}

// ../siege-party-3d/src/game/wild.ts
var DAY = 360;
var SEASON_LEN = 3600;
var RESTOCK = 300;
var SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
var DAWN = 0.3;
var clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
var smooth = (v) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
var dayTime = (clock) => ((clock / DAY + DAWN) % 1 + 1) % 1;
var sunHeight = (clock) => -Math.cos(dayTime(clock) * Math.PI * 2);
var daylight = (clock) => smooth((sunHeight(clock) + 0.95) / 0.5);
var dayNumber = (clock) => Math.floor(clock / DAY + DAWN) + 1;
var seasonOf = (clock) => Math.floor(clock / SEASON_LEN) % 4;
var seasonAt = (clock) => clock / SEASON_LEN % 4;
function seasonMix(clock) {
  const at = seasonAt(clock);
  const now = Math.floor(at);
  const into = at - now;
  const blend = smooth((into - 0.82) / 0.18);
  const mix = [0, 0, 0, 0];
  mix[now] = 1 - blend;
  mix[(now + 1) % 4] += blend;
  return mix;
}
var CROP_YIELD = [1, 1.35, 0.9, 0.5];
function cropYield(clock) {
  const mix = seasonMix(clock);
  return mix.reduce((n, w, i) => n + w * CROP_YIELD[i], 0);
}
var WEATHERS = ["clear", "cloudy", "rain", "storm", "snow", "fog"];
var freshSky = () => ({ kind: "clear", want: "clear", k: 0, left: 70, snow: 0, flash: 0, regrow: 0, season: 0 });
var ODDS = [
  [["clear", 3], ["cloudy", 2.5], ["rain", 3], ["storm", 1], ["fog", 0.5]],
  [["clear", 6], ["cloudy", 2], ["rain", 1], ["storm", 1]],
  [["clear", 3], ["cloudy", 3], ["rain", 2.5], ["fog", 1.5]],
  [["clear", 3], ["cloudy", 2], ["snow", 4], ["fog", 1]]
];
function choose(odds) {
  let r = Math.random() * odds.reduce((n, o) => n + o[1], 0);
  for (const [v, w] of odds) if ((r -= w) <= 0) return v;
  return odds[0][0];
}
function stepSky(sim2, dt) {
  const s = sim2.sky;
  const season = seasonOf(sim2.clock);
  s.left -= dt;
  if (season !== s.season) {
    s.season = season;
    s.left = season === 3 ? -1 : Math.min(s.left, 10);
  }
  if (s.left <= 0 && season === 3 && s.snow < 0.05) {
    s.want = "snow";
    s.left = 60 + Math.random() * 40;
  } else if (s.left <= 0) {
    s.want = choose(ODDS[season]);
    s.left = 45 + Math.random() * 55;
  }
  if (season === 3 && (s.want === "rain" || s.want === "storm")) s.want = "snow";
  if (season !== 3 && s.want === "snow") s.want = "rain";
  if (s.kind !== s.want) {
    s.k -= dt / 6;
    if (s.k <= 0) {
      s.k = 0;
      s.kind = s.want;
    }
  } else s.k = Math.min(1, s.k + dt / 8);
  if (season === 3) s.snow = clamp(s.snow + (s.kind === "snow" ? dt * s.k / 35 : -dt / 500));
  else s.snow = Math.max(0, s.snow - dt / 25);
  s.flash = Math.max(0, s.flash - dt * 2.5);
  if (s.kind === "storm" && s.k > 0.6 && Math.random() < dt * 0.1) {
    s.flash = 1;
    sim2.fxQueue.push("thunder");
  }
  if ((s.kind === "rain" || s.kind === "storm") && season !== 3) {
    s.regrow += dt * s.k;
    if (s.regrow > 7) {
      s.regrow = 0;
      if (Math.random() < 0.65) regrowOne(sim2);
    }
  }
}
function growRoom(sim2, x, y) {
  if (takenCell(sim2, x, y)) return false;
  const cx = x + 0.5;
  const cy = y + 0.5;
  if (sim2.units.some((u) => u.hp > 0 && !u.aboard && Math.abs(u.x - cx) < 1 && Math.abs(u.y - cy) < 1)) return false;
  if (sim2.animals.some((a) => Math.abs(a.x - cx) < 0.8 && Math.abs(a.y - cy) < 0.8)) return false;
  for (const b of sim2.buildings) {
    const s = BUILDINGS[b.kind];
    if (x >= b.tx - 1 && x <= b.tx + s.w && y >= b.ty - 1 && y <= b.ty + s.h) return false;
  }
  return true;
}
function regrowOne(sim2) {
  const spent = sim2.nodes.filter((n) => !n.farm && !n.sea && !n.meat && n.amount <= 0 && (n.kind === "wood" || n.kind === "food"));
  for (let i = 0; i < 14 && spent.length; i++) {
    const n = spent[Math.floor(Math.random() * spent.length)];
    if (!growRoom(sim2, n.x, n.y)) continue;
    n.amount = n.kind === "wood" ? 100 : 150;
    n.grew = sim2.clock;
    sim2.mapVer++;
    burst(sim2, n.x + 0.5, n.y + 0.5, "#7cc45a", 6);
    return n;
  }
  const bushes = sim2.nodes.filter((n) => n.kind === "food" && !n.farm && !n.sea && !n.meat && n.amount > 0);
  for (let i = 0; i < 10 && bushes.length; i++) {
    const b = bushes[Math.floor(Math.random() * bushes.length)];
    const dx = Math.floor(Math.random() * 3) - 1;
    const dy = Math.floor(Math.random() * 3) - 1;
    if (!dx && !dy || !growRoom(sim2, b.x + dx, b.y + dy)) continue;
    const n = { id: newId(sim2), kind: "food", x: b.x + dx, y: b.y + dy, amount: 150, farm: false, sea: false, grew: sim2.clock };
    sim2.nodes.push(n);
    sim2.mapVer++;
    burst(sim2, n.x + 0.5, n.y + 0.5, "#7cc45a", 6);
    return n;
  }
  return null;
}
var ANIMAL_KINDS = ["deer", "rabbit", "boar", "wolf"];
var BEASTS = {
  deer: { name: "Deer", hp: 18, walk: 0.8, run: 2.7, dmg: 0, cd: 1, food: 140, shy: 2.3, wary: 4.6, roam: 5, leash: 0, herd: [3, 4] },
  rabbit: { name: "Rabbit", hp: 6, walk: 0.7, run: 3.1, dmg: 0, cd: 1, food: 40, shy: 1.9, wary: 3.2, roam: 3, leash: 0, herd: [1, 2] },
  boar: { name: "Boar", hp: 110, walk: 0.6, run: 2.1, dmg: 4.5, cd: 1.3, food: 240, shy: 0, wary: 2.2, roam: 3, leash: 9, herd: [1, 1] },
  wolf: { name: "Wolf", hp: 45, walk: 0.9, run: 2.4, dmg: 4, cd: 1.1, food: 0, shy: 0, wary: 0, roam: 6, leash: 12, herd: [2, 3] }
};
var hostile = (a) => a.kind === "wolf" || a.kind === "boar" && (a.mode === "chase" || a.hp < BEASTS.boar.hp);
var prey = (a) => a.kind === "deer" || a.kind === "rabbit";
var woods = null;
function treeAt(sim2, x, y) {
  if (!woods || woods.sim !== sim2 || woods.ver !== sim2.mapVer || woods.at.length !== COLS * ROWS) {
    const at = new Uint8Array(COLS * ROWS);
    for (const n of sim2.nodes) if (n.kind === "wood" && !n.farm && !n.sea && !n.meat && n.amount > 0) at[n.y * COLS + n.x] = 1;
    woods = { sim: sim2, ver: sim2.mapVer, at };
  }
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && woods.at[y * COLS + x] === 1;
}
var wayFor = (sim2, cx, cy) => !blockedCell(sim2, cx, cy) || treeAt(sim2, cx, cy);
var open = (sim2, x, y) => wayFor(sim2, Math.floor(x), Math.floor(y));
var ground = (sim2, x, y) => !blockedCell(sim2, Math.floor(x), Math.floor(y));
function freeTile(sim2, x, y) {
  return !takenCell(sim2, x, y);
}
function spot(sim2, test, tries = 400) {
  for (let i = 0; i < tries; i++) {
    const x = 1 + Math.floor(Math.random() * (COLS - 2));
    const y = 1 + Math.floor(Math.random() * (ROWS - 2));
    if (freeTile(sim2, x, y) && test(x, y)) return { x, y };
  }
  return null;
}
var farFrom = (sim2, d, halls = false) => (x, y) => sim2.buildings.every((b) => halls && b.kind !== "town" && b.kind !== "castle" || Math.hypot(b.tx + 1.5 - x, b.ty + 1.5 - y) >= d);
function addAnimal(sim2, kind, x, y, home, herd2) {
  const id = newId(sim2);
  const a = {
    id,
    kind,
    x,
    y,
    hp: BEASTS[kind].hp,
    home: { ...home },
    mode: "rest",
    tx: x,
    ty: y,
    t: Math.random() * 4,
    foe: 0,
    cd: 0,
    anim: Math.random() * 10,
    fx: Math.random() < 0.5 ? -1 : 1,
    fy: 0,
    flash: 0,
    path: [],
    repath: 0,
    stuck: 0,
    herd: herd2 ?? id
  };
  sim2.animals.push(a);
  return a;
}
function herd(sim2, kind, test) {
  const at = spot(sim2, test);
  if (!at) return false;
  const [lo, hi] = BEASTS[kind].herd;
  const n = lo + Math.floor(Math.random() * (hi - lo + 1));
  const home = { x: at.x + 0.5, y: at.y + 0.5 };
  let band;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 12; j++) {
      const x = at.x + Math.floor(Math.random() * 3) - 1;
      const y = at.y + Math.floor(Math.random() * 3) - 1;
      if (!freeTile(sim2, x, y)) continue;
      band = addAnimal(sim2, kind, x + 0.2 + Math.random() * 0.6, y + 0.2 + Math.random() * 0.6, home, band).herd;
      break;
    }
  }
  return true;
}
function plan(sim2) {
  const area = COLS * ROWS;
  return {
    deer: Math.max(2, Math.round(area / 1700)),
    rabbit: Math.max(2, Math.round(area / 1100)),
    boar: sim2.buildings.filter((b) => b.kind === "town").length,
    wolf: Math.max(1, Math.round(area / 4500))
  };
}
function topUp(sim2, kind, start) {
  const want = sim2.wildPlan[kind];
  const [lo, hi] = BEASTS[kind].herd;
  const have = Math.round(sim2.animals.filter((a) => a.kind === kind && a.hp > 0).length / ((lo + hi) / 2));
  for (let i = have; i < want; i++) {
    let ok = false;
    if (kind === "boar" && start) {
      const town = sim2.buildings.filter((b) => b.kind === "town")[i];
      if (town) {
        const cx = town.tx + 1.5;
        const cy = town.ty + 1.5;
        ok = herd(sim2, kind, (x, y) => {
          const d = Math.hypot(x - cx, y - cy);
          return d >= 12 && d <= 20 && farFrom(sim2, 12)(x, y);
        });
      }
    } else if (kind === "wolf") ok = herd(sim2, kind, farFrom(sim2, 24)) || herd(sim2, kind, farFrom(sim2, 18));
    else ok = herd(sim2, kind, farFrom(sim2, kind === "rabbit" ? 9 : start ? 13 : 12));
    if (!ok) break;
  }
}
function spawnWild(sim2) {
  sim2.animals = [];
  sim2.sky = freshSky();
  sim2.wildPlan = plan(sim2);
  sim2.wildSeason = 0;
  for (const k of ANIMAL_KINDS) topUp(sim2, k, true);
}
var animalById = (sim2, id) => sim2.animals.find((a) => a.id === id && a.hp > 0);
function go(sim2, a, x, y, speed, dt, smart) {
  let tx = x;
  let ty = y;
  if (smart) {
    a.repath -= dt;
    if (a.repath <= 0) {
      a.path = findPath((cx, cy) => !wayFor(sim2, cx, cy), a.x, a.y, x, y);
      a.repath = 0.6;
    }
    if (a.path.length) {
      const wp = a.path[0];
      if (Math.hypot(a.x - wp.x, a.y - wp.y) < 0.2) a.path.shift();
      if (a.path.length) {
        tx = a.path[0].x;
        ty = a.path[0].y;
      }
    }
  }
  const dx = tx - a.x;
  const dy = ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.05) return Math.hypot(x - a.x, y - a.y) < 0.3;
  const step2 = Math.min(d, speed * dt * paceAt(sim2, a.x, a.y));
  const nx = a.x + dx / d * step2;
  const ny = a.y + dy / d * step2;
  const ox = a.x;
  const oy = a.y;
  if (open(sim2, nx, ny)) {
    a.x = nx;
    a.y = ny;
  } else if (open(sim2, nx, a.y)) a.x = nx;
  else if (open(sim2, a.x, ny)) a.y = ny;
  const moved = Math.hypot(a.x - ox, a.y - oy);
  if (moved > 2e-3) {
    a.fx = (a.x - ox) / moved;
    a.fy = (a.y - oy) / moved;
    a.anim += dt * speed * 5;
    a.stuck = 0;
  } else a.stuck += dt;
  return Math.hypot(x - a.x, y - a.y) < 0.3;
}
var towns = null;
function nearTown(sim2, x, y) {
  if (!towns || towns.sim !== sim2 || towns.ver !== sim2.mapVer || towns.near.length !== COLS * ROWS) {
    const near = new Uint8Array(COLS * ROWS);
    for (const b of sim2.buildings) {
      const { w, h } = BUILDINGS[b.kind];
      for (let ty2 = Math.max(0, b.ty - 3); ty2 < Math.min(ROWS, b.ty + h + 3); ty2++)
        for (let tx2 = Math.max(0, b.tx - 3); tx2 < Math.min(COLS, b.tx + w + 3); tx2++) near[ty2 * COLS + tx2] = 1;
    }
    towns = { sim: sim2, ver: sim2.mapVer, near };
  }
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && towns.near[ty * COLS + tx] === 1;
}
function line(sim2, a, x, y) {
  const steps = Math.max(4, Math.ceil(Math.hypot(x - a.x, y - a.y) * 2));
  for (let s = 1; s <= steps; s++) if (!open(sim2, a.x + (x - a.x) * s / steps, a.y + (y - a.y) * s / steps)) return false;
  return true;
}
var settle = (sim2, a, x, y) => x >= 1 && y >= 1 && x <= COLS - 1 && y <= ROWS - 1 && ground(sim2, x, y) && (!prey(a) || !nearTown(sim2, x, y));
function roamOf(a, w) {
  const roam = BEASTS[a.kind].roam;
  if (a.kind === "wolf") return roam * (w.night ? 1.8 : 0.8);
  return prey(a) && w.night ? roam * 0.6 : roam;
}
function wanderTo(sim2, a, w) {
  const roam = roamOf(a, w);
  for (let i = 0; i < 8; i++) {
    const ang = Math.random() * Math.PI * 2;
    const r = Math.random() * roam;
    const x = a.home.x + Math.cos(ang) * r;
    const y = a.home.y + Math.sin(ang) * r;
    if (settle(sim2, a, x, y) && line(sim2, a, x, y)) return { x, y };
  }
  return null;
}
function drift(sim2, a, band, w) {
  const crowded = prey(a) && nearTown(sim2, a.home.x, a.home.y);
  if (!crowded && Math.random() > (a.kind === "wolf" ? 0.04 : w.night ? 0.08 : 0.3)) return;
  let away = Math.random() * Math.PI * 2;
  if (crowded) {
    let bd = Infinity;
    for (const b of sim2.buildings) {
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
    if (!settle(sim2, a, x, y)) continue;
    for (const o of band) o.home = { x, y };
    return;
  }
}
function flee(sim2, a, fromX, fromY, time = 1.4) {
  const away = Math.atan2(a.y - fromY, a.x - fromX);
  const darts = a.kind === "rabbit";
  let best = null;
  let bd = -Infinity;
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const ang = away + off;
    let reach = 0;
    let clear = 0;
    for (let s = 1; s <= 12; s++) {
      const px = a.x + Math.cos(ang) * s * 0.5;
      const py = a.y + Math.sin(ang) * s * 0.5;
      if (!open(sim2, px, py)) break;
      reach = s;
      if (ground(sim2, px, py)) clear = s;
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
function scatter(sim2, a, band, fromX, fromY) {
  flee(sim2, a, fromX, fromY);
  for (const o of band) if (o !== a && o.mode !== "flee" && o.hp > 0 && Math.hypot(o.x - a.x, o.y - a.y) < 6) flee(sim2, o, fromX, fromY, 1.4 + Math.random() * 0.5);
}
function look(a, x, y, band) {
  for (const o of band) {
    if (o !== a && (o.mode !== "rest" || Math.hypot(o.x - a.x, o.y - a.y) > 5)) continue;
    o.mode = "alert";
    o.tx = x;
    o.ty = y;
    o.t = 1.2 + Math.random() * 1.2;
    face(o, x, y);
  }
}
function walkAway(sim2, a, band, fromX, fromY) {
  const away = Math.atan2(a.y - fromY, a.x - fromX);
  for (let i = 0; i < 14; i++) {
    const ang = away + (Math.random() - 0.5) * (i < 7 ? 1.4 : 3.2);
    const r = 2.5 + Math.random() * 2;
    const x = a.x + Math.cos(ang) * r;
    const y = a.y + Math.sin(ang) * r;
    if (!settle(sim2, a, x, y) || !line(sim2, a, x, y)) continue;
    a.mode = "walk";
    a.tx = x;
    a.ty = y;
    a.t = 6;
    a.away = true;
    if (Math.hypot(a.home.x - fromX, a.home.y - fromY) < BEASTS[a.kind].wary + 1) for (const o of band) o.home = { x, y };
    return;
  }
  flee(sim2, a, fromX, fromY);
}
function face(a, x, y) {
  const d = Math.hypot(x - a.x, y - a.y);
  if (d < 0.01) return;
  a.fx = (x - a.x) / d;
  a.fy = (y - a.y) / d;
}
var landUnits = (sim2) => sim2.units.filter((u) => u.hp > 0 && !u.aboard && u.kind !== "fisher" && u.kind !== "transport" && u.kind !== "galley" && u.kind !== "bombard");
function nearest(units, x, y, r) {
  let best = null;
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
function threat(a, w, r) {
  let best = null;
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
var wolfSight = (sim2) => 3.2 + (1 - daylight(sim2.clock)) * 3 + (seasonOf(sim2.clock) === 3 ? 1 : 0);
function packHunts(sim2, a, band, w, dt) {
  a.hunger = (a.hunger ?? 90 + Math.random() * 240) - dt;
  if (a !== band[0] || a.hunger > 0 || !(w.night || w.winter) || a.mode !== "rest" && a.mode !== "walk") return;
  const meat = sim2.nodes.find((n) => n.meat && n.amount > 0 && Math.hypot(n.x + 0.5 - a.x, n.y + 0.5 - a.y) < 10);
  if (meat) {
    for (const o of band) eatAt(o, meat);
    return;
  }
  let quarry = null;
  let bd = 13;
  for (const o of sim2.animals) {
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
function eatAt(a, meat) {
  a.mode = "eat";
  a.foe = meat.id;
  a.prey = void 0;
  a.tx = meat.x + 0.5 + (Math.random() - 0.5) * 1.2;
  a.ty = meat.y + 0.5 + (Math.random() - 0.5) * 1.2;
  a.t = 18 + Math.random() * 10;
  a.repath = 0;
}
function chasePrey(sim2, a, band, w, dt) {
  const spec = BEASTS[a.kind];
  const q = animalById(sim2, a.prey);
  if (!q || a.t <= 0 || a.stuck > 3 || Math.hypot(q.x - a.home.x, q.y - a.home.y) > spec.leash * 3.5) {
    a.prey = void 0;
    a.mode = "home";
    a.repath = 0;
    if (a === band[0]) a.hunger = 90 + Math.random() * 60;
    return;
  }
  const d = Math.hypot(q.x - a.x, q.y - a.y);
  if (d > 0.62) {
    go(sim2, a, q.x, q.y, spec.run, dt, true);
    return;
  }
  face(a, q.x, q.y);
  if (a.cd > 0) return;
  a.cd = spec.cd;
  q.hp -= spec.dmg;
  q.flash = 0.2;
  if (q.hp > 0) {
    const theirs = q.herd && w.bands.get(q.herd) || [q];
    scatter(sim2, q, theirs, a.x, a.y);
    return;
  }
  const meat = killAnimal(sim2, q);
  for (const o of band) {
    if (o.prey !== q.id) continue;
    if (meat) eatAt(o, meat);
    else Object.assign(o, { mode: "home", prey: void 0, repath: 0 });
  }
  band[0].hunger = 300 + Math.random() * 240;
}
function stepAnimal(sim2, a, w, dt) {
  const spec = BEASTS[a.kind];
  a.t -= dt;
  a.cd = Math.max(0, a.cd - dt);
  a.flash = Math.max(0, a.flash - dt);
  const fromHome = Math.hypot(a.x - a.home.x, a.y - a.home.y);
  const band = a.herd !== void 0 && w.bands.get(a.herd) || [a];
  const people = w.people;
  if (a.mode !== "flee" && a.tire) a.tire = Math.max(0, a.tire - dt * 0.05);
  if (prey(a)) {
    if (a.mode !== "flee") {
      const th = threat(a, w, spec.wary * (w.night ? 0.8 : 1));
      if (th && (th.d < spec.shy || th.wolf)) {
        scatter(sim2, a, band, th.x, th.y);
        return;
      }
      if (th && (a.mode === "rest" || a.mode === "walk" && !a.away)) look(a, th.x, th.y, band);
    }
  } else if (a.kind === "boar") {
    if (a.mode === "rest" || a.mode === "walk") {
      const near = nearest(people, a.x, a.y, spec.wary);
      if (near) look(a, near.x, near.y, [a]);
    }
  } else if (a.kind === "wolf") {
    if (a.mode !== "chase" && a.mode !== "home" && a.hp > spec.hp * 0.35) {
      const near = nearest(people, a.x, a.y, wolfSight(sim2));
      if (near && Math.hypot(near.x - a.home.x, near.y - a.home.y) < spec.leash) {
        a.mode = "chase";
        a.foe = near.id;
        a.prey = void 0;
        a.repath = 0;
      }
    }
    packHunts(sim2, a, band, w, dt);
  }
  if (a.mode === "chase") {
    if (a.prey) return chasePrey(sim2, a, band, w, dt);
    const foe = people.find((u) => u.id === a.foe);
    if (!foe || Math.hypot(foe.x - a.home.x, foe.y - a.home.y) > spec.leash || a.kind === "wolf" && a.hp < spec.hp * 0.35) {
      a.mode = "home";
      a.foe = 0;
      a.repath = 0;
    } else {
      const d = Math.hypot(foe.x - a.x, foe.y - a.y);
      if (d < 0.62) {
        a.fx = foe.x - a.x;
        a.fy = foe.y - a.y;
        if (a.cd <= 0) {
          hurtUnit(sim2, foe, spec.dmg, { kind: "animal", id: a.id });
          a.cd = spec.cd;
        }
      } else go(sim2, a, foe.x, foe.y, spec.run, dt, true);
    }
    return;
  }
  if (a.mode === "eat") {
    const meat = sim2.nodes.find((n) => n.id === a.foe && n.meat);
    if (!meat || meat.amount <= 0 || a.t <= 0) {
      a.mode = "home";
      a.foe = 0;
      a.repath = 0;
      return;
    }
    if (Math.hypot(a.tx - a.x, a.ty - a.y) > 0.3) go(sim2, a, a.tx, a.ty, spec.walk * 2, dt, true);
    else {
      face(a, meat.x + 0.5, meat.y + 0.5);
      meat.amount = Math.max(0, meat.amount - dt * 1.5);
    }
    return;
  }
  if (a.mode === "home") {
    if (go(sim2, a, a.home.x, a.home.y, spec.walk * 1.8, dt, true) || fromHome < 1.2 || a.stuck > 1.5) {
      a.mode = "rest";
      a.t = 2 + Math.random() * 3;
    }
    return;
  }
  if (a.mode === "flee") {
    a.tire = Math.min(1, (a.tire ?? 0) + dt * 0.07);
    const legs = (a.hp < spec.hp * 0.5 ? 0.85 : 1) * (1 - 0.45 * a.tire);
    if (go(sim2, a, a.tx, a.ty, spec.run * legs, dt, false) || a.t <= 0 || a.stuck > 0.4) {
      a.mode = "rest";
      a.t = 1 + Math.random() * 2;
      if (fromHome > spec.roam + 2 && ground(sim2, a.x, a.y)) for (const o of band) o.home = { x: a.x, y: a.y };
    }
    return;
  }
  if (a.mode === "alert") {
    face(a, a.tx, a.ty);
    if (a.t > 0) return;
    const th = prey(a) ? threat(a, w, spec.wary) : null;
    if (th) walkAway(sim2, a, band, th.x, th.y);
    else {
      a.mode = "rest";
      a.t = 1 + Math.random() * 2;
    }
    return;
  }
  a.hp = Math.min(spec.hp, a.hp + dt * (a.kind === "rabbit" ? 0.2 : 0.6));
  if (a.mode === "walk") {
    if (go(sim2, a, a.tx, a.ty, spec.walk * (a.away ? 1.3 : 1), dt, false) || a.t <= 0 || a.stuck > 0.8) {
      a.mode = "rest";
      a.away = false;
      const lazy = prey(a) && w.night || a.kind === "wolf" && !w.night ? 2 : a.kind === "wolf" ? 0.6 : 1;
      a.t = (2 + Math.random() * 5) * lazy;
    }
    return;
  }
  for (const o of band) {
    if (o === a) continue;
    const d = Math.hypot(o.x - a.x, o.y - a.y);
    if (d > 1e-3 && d < 0.45) {
      const nx = a.x - (o.x - a.x) / d * dt * 0.3;
      const ny = a.y - (o.y - a.y) / d * dt * 0.3;
      if (open(sim2, nx, ny)) {
        a.x = nx;
        a.y = ny;
      }
    }
  }
  if (a.t <= 0) {
    if (a === band[0]) drift(sim2, a, band, w);
    if (Math.hypot(a.x - a.home.x, a.y - a.home.y) > roamOf(a, w) + 2) {
      a.mode = "home";
      a.repath = 0;
      return;
    }
    const to = wanderTo(sim2, a, w);
    if (to) {
      a.mode = "walk";
      a.tx = to.x;
      a.ty = to.y;
      a.t = 8;
    } else a.t = 2;
  }
}
function hurtAnimal(sim2, a, dmg, by) {
  if (a.hp <= 0) return;
  a.hp -= dmg;
  a.flash = 0.2;
  floatText(sim2, a.x, a.y - 0.2, String(Math.round(dmg)), "#f0e2c4");
  ping(sim2, "hit");
  if (a.hp <= 0) {
    killAnimal(sim2, a);
    return;
  }
  if (!by) return;
  if (prey(a)) {
    flee(sim2, a, by.x, by.y, 1);
    for (const o of sim2.animals) if (o !== a && (a.herd !== void 0 ? o.herd === a.herd : o.kind === a.kind) && o.mode !== "flee" && Math.hypot(o.x - a.x, o.y - a.y) < 6) flee(sim2, o, by.x, by.y, 1.6);
  } else if (a.mode !== "home" || a.kind === "boar") {
    a.mode = "chase";
    a.foe = by.id;
    a.prey = void 0;
    a.repath = 0;
    if (a.kind === "wolf") {
      for (const o of sim2.animals) if (o !== a && o.kind === "wolf" && o.mode !== "chase" && Math.hypot(o.x - a.x, o.y - a.y) < 6) Object.assign(o, { mode: "chase", foe: by.id, prey: void 0, repath: 0 });
    }
  }
}
function killAnimal(sim2, a) {
  a.hp = 0;
  burst(sim2, a.x, a.y, "#8a5a3a", 8);
  const food = BEASTS[a.kind].food;
  let carcass = null;
  if (food > 0) {
    let tx = Math.max(0, Math.min(COLS - 1, Math.floor(a.x)));
    let ty = Math.max(0, Math.min(ROWS - 1, Math.floor(a.y)));
    if (takenCell(sim2, tx, ty)) {
      let best = null;
      for (let y = ty - 4; y <= ty + 4; y++)
        for (let x = tx - 4; x <= tx + 4; x++) {
          if (x < 0 || y < 0 || x >= COLS || y >= ROWS || takenCell(sim2, x, y)) continue;
          const d = Math.hypot(x + 0.5 - a.x, y + 0.5 - a.y);
          if (!best || d < best.d) best = { x, y, d };
        }
      if (best) {
        tx = best.x;
        ty = best.y;
      }
    }
    carcass = { id: newId(sim2), kind: "food", x: tx, y: ty, amount: food, farm: false, sea: false, meat: a.kind, grew: sim2.clock };
    sim2.nodes.push(carcass);
    sim2.mapVer++;
  }
  for (const u of sim2.units) {
    if (u.order.t !== "attack" || u.order.kind !== "animal" || u.order.id !== a.id) continue;
    if (carcass && u.kind === "villager" && !u.order.after) u.order = { t: "gather", node: carcass.id };
    else u.order = u.order.after ?? (u.order.resume ? { t: "move", ...u.order.resume } : { t: "idle" });
    u.path = [];
    u.goalKey = "";
  }
  return carcass;
}
function stepWild(sim2, dt) {
  stepSky(sim2, dt);
  const slot = Math.floor(sim2.clock / RESTOCK);
  if (slot !== sim2.wildSeason) {
    sim2.wildSeason = slot;
    if (seasonOf(sim2.clock) !== 3) for (const k of ["deer", "rabbit"]) topUp(sim2, k, false);
    if (slot % 2 === 0) for (const k of ["wolf", "boar"]) topUp(sim2, k, false);
  }
  const bands = /* @__PURE__ */ new Map();
  for (const a of sim2.animals) {
    if (a.hp <= 0 || a.herd === void 0) continue;
    const band = bands.get(a.herd);
    if (band) band.push(a);
    else bands.set(a.herd, [a]);
  }
  const w = {
    people: landUnits(sim2),
    wolves: sim2.animals.filter((a) => a.kind === "wolf" && a.hp > 0),
    bands,
    night: daylight(sim2.clock) < 0.5,
    winter: seasonOf(sim2.clock) === 3
  };
  for (const a of sim2.animals) if (a.hp > 0) stepAnimal(sim2, a, w, dt);
  if (sim2.animals.some((a) => a.hp <= 0)) sim2.animals = sim2.animals.filter((a) => a.hp > 0);
  if (sim2.nodes.some((n) => n.meat && n.amount <= 0 && sim2.clock - (n.grew ?? 0) > 40)) {
    sim2.nodes = sim2.nodes.filter((n) => !(n.meat && n.amount <= 0 && sim2.clock - (n.grew ?? 0) > 40));
  }
}
function nearestBeast(sim2, x, y, r) {
  let best = null;
  let bd = r;
  for (const a of sim2.animals) {
    if (a.hp <= 0 || !hostile(a)) continue;
    const d = Math.hypot(a.x - x, a.y - y);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

// ../siege-party-3d/src/game/ai.ts
var NEVER = 1e9;
var LEVEL = [
  { think: 3.5, gather: 0.6, folk: 8, army: 6, farms: 1, town: 420, castle: NEVER, tower: NEVER, navy: NEVER, upgrades: 900, early: [720, 5], late: [1080, 4], rest: 300, fishers: 1 },
  { think: 1.8, gather: 0.85, folk: 10, army: 12, farms: 1, town: 240, castle: 600, tower: 480, navy: 600, upgrades: 480, early: [540, 6], late: [840, 5], rest: 180, fishers: 2 },
  { think: 1.1, gather: 1.05, folk: 14, army: 20, farms: 2, town: 160, castle: 360, tower: 300, navy: 360, upgrades: 260, early: [360, 8], late: [600, 5], rest: 90, fishers: 3 }
];
function strength(sim2, p) {
  const army = sim2.units.filter((u) => u.owner === p && u.hp > 0 && u.kind !== "villager" && u.kind !== "fisher" && u.kind !== "transport").length;
  return army + sim2.buildings.filter((b) => b.owner === p && !BUILDINGS[b.kind].wall).length * 0.5 + ageOf(sim2, p) * 3;
}
function aiAnswer(sim2, p, from) {
  if (sim2.allies[p]) return false;
  if (sim2.level === 0) return true;
  const rivals = IDS.slice(0, sim2.count).filter((q) => q !== p && q !== from && !sim2.out[q]);
  const top = Math.max(0, ...rivals.map((q) => strength(sim2, q)));
  const mine = strength(sim2, p);
  const theirs = strength(sim2, from);
  if (sim2.level === 2) return top > Math.max(mine, theirs);
  return theirs <= mine * 1.4 + 6 || top > mine;
}
function portSpot(at, land, crossing) {
  for (let r = 2; r < Math.max(COLS, ROWS); r++)
    for (let y = Math.floor(at.y) - r; y <= at.y + r; y++)
      for (let x = Math.floor(at.x) - r; x <= at.x + r; x++) {
        if (Math.max(Math.abs(x - Math.floor(at.x)), Math.abs(y - Math.floor(at.y))) !== r || landOf(x, y) !== land) continue;
        if ([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].some(([nx, ny]) => crossing.includes(seaOf(nx, ny)))) return { x, y };
      }
  return void 0;
}
function aiThink(sim2, p) {
  if (sim2.phase !== "play") return;
  const level = LEVEL[sim2.level];
  const foes = IDS.slice(0, sim2.count).filter((q) => !sim2.out[q] && !allied(sim2, p, q));
  const mine = sim2.buildings.filter((b) => b.owner === p && b.hp > 0);
  const folks = sim2.units.filter((u) => u.owner === p && u.hp > 0 && u.kind === "villager");
  const military = sim2.units.filter((u) => u.owner === p && u.hp > 0 && u.kind !== "villager" && !UNITS[u.kind].naval);
  const fishers = sim2.units.filter((u) => u.owner === p && u.hp > 0 && u.kind === "fisher");
  const warships = sim2.units.filter((u) => u.owner === p && u.hp > 0 && (u.kind === "galley" || u.kind === "bombard"));
  const age = ageOf(sim2, p);
  const theirs = { militia: 0, archer: 0, rider: 0 };
  if (sim2.level > 0) {
    for (const u of sim2.units) if (u.hp > 0 && foes.includes(u.owner) && (u.kind === "militia" || u.kind === "archer" || u.kind === "rider")) theirs[u.kind]++;
  }
  const seen = theirs.militia + theirs.archer + theirs.rider;
  const share = seen < 4 ? { rider: 0.2, archer: 0.3, militia: 0.4 } : { rider: 0.1 + 0.6 * theirs.archer / seen, archer: 0.15 + 0.6 * theirs.militia / seen, militia: 0.2 + 0.6 * theirs.rider / seen };
  const archerHeavy = seen >= 4 && theirs.archer / seen > 0.4;
  const hall = hallOf(sim2, p);
  if (!hall) return;
  const home = { x: hall.tx + 1.5, y: hall.ty + 1.5 };
  const enemy = sim2.buildings.filter((b) => foes.includes(b.owner) && central(b.kind) && b.hp > 0).sort((a, b) => Math.hypot(a.tx - home.x, a.ty - home.y) - Math.hypot(b.tx - home.x, b.ty - home.y))[0];
  const myLand = landOf(home.x, home.y);
  const overSea = !!enemy && landOf(enemy.tx + 1.5, enemy.ty + 1.5) !== myLand;
  const crossing = overSea ? [...shoresOf(myLand)].filter((w) => shoresOf(landOf(enemy.tx + 1.5, enemy.ty + 1.5)).has(w)) : [];
  const onCrossing = (b) => {
    const { w, h } = BUILDINGS[b.kind];
    for (let y = b.ty - 1; y <= b.ty + h; y++) for (let x = b.tx - 1; x <= b.tx + w; x++) if (crossing.includes(seaOf(x, y))) return true;
    return false;
  };
  const port = mine.find((b) => b.kind === "dock" && onCrossing(b));
  const ferries = sim2.units.filter((u) => u.owner === p && u.hp > 0 && u.kind === "transport" && crossing.includes(seaOf(u.x, u.y)));
  const aboard = ferries.reduce((n, u) => n + (u.cargo?.length ?? 0), 0);
  const nearestNode = (kind, x, y) => {
    let best = null;
    let bd = 1e9;
    for (const n of sim2.nodes) {
      if (n.kind !== kind || n.sea || !n.farm && n.amount <= 0 || n.farm && farmOwner(sim2, n) !== p) continue;
      const d = Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y);
      if (d < bd && d < 38 && (!folks[0] || canReachNode(sim2, folks[0], n))) {
        bd = d;
        best = n;
      }
    }
    return best;
  };
  const mineOf = (ore) => mine.some((b) => b.kind === "mine" && b.ore === ore);
  const freeSeam = (ore) => {
    let best = null;
    let bd = 40;
    for (const n of sim2.nodes) {
      if (!n.seam || n.kind !== ore) continue;
      const d = Math.hypot(n.x - hall.tx, n.y - hall.ty);
      if (d >= bd || sim2.buildings.some((b) => b.hp > 0 && n.x >= b.tx && n.y >= b.ty && n.x < b.tx + BUILDINGS[b.kind].w && n.y < b.ty + BUILDINGS[b.kind].h)) continue;
      if (folks[0] && !canReachNode(sim2, folks[0], n)) continue;
      bd = d;
      best = n;
    }
    return best;
  };
  const tally = { food: 0, wood: 0, gold: 0, stone: 0 };
  const job = (u) => {
    if (u.order.t === "attack" && u.order.kind === "animal") return "food";
    if (u.order.t !== "gather" && u.order.t !== "drop") return null;
    const id = u.order.node;
    return sim2.nodes.find((n) => n.id === id)?.kind ?? null;
  };
  for (const u of folks) {
    const k = job(u);
    if (k) tally[k] += 1;
  }
  const want = { food: 4, wood: 4, gold: 3, stone: 1 };
  const crew2 = level.folk;
  const limit = keepOf(sim2, p);
  const full = (k) => sim2.res[p][k] >= limit - 15;
  for (const u of folks) {
    const k = job(u);
    if (k && full(k) && (u.order.t === "gather" || u.order.t === "drop" && u.carryType === k)) {
      u.order = { t: "idle" };
      tally[k] -= 1;
    }
  }
  const order = ["wood", "food", "gold", "stone"].filter((k) => !full(k));
  if (!order.length) order.push("wood");
  const shortest = () => order.reduce((a, b) => tally[a] / want[a] <= tally[b] / want[b] ? a : b);
  const lacking = order.find((k) => tally[k] === 0);
  if (lacking && folks.length >= 4 && !folks.some((u) => u.order.t === "idle")) {
    const spare = folks.find((u) => u.carry < 1 && u.order.t === "gather" && tally[job(u) ?? lacking] > 1);
    if (spare) spare.order = { t: "idle" };
  }
  for (const u of folks) {
    if (u.order.t !== "idle") continue;
    const need = shortest();
    const game = need === "food" && Math.random() < 0.5 ? sim2.animals.find((a) => prey(a) && a.hp > 0 && Math.hypot(a.x - home.x, a.y - home.y) < 14) : void 0;
    if (game) {
      u.order = { t: "attack", kind: "animal", id: game.id, resume: null };
      tally.food += 1;
      continue;
    }
    const node = nearestNode(need, home.x, home.y) ?? nearestNode("wood", home.x, home.y);
    if (!node) continue;
    orderGather(sim2, [u], node.id);
    tally[need] += 1;
  }
  const count = (k) => mine.filter((b) => b.kind === k).length;
  const enlargeStore = () => {
    if (count("store") < 2) return false;
    const st = mine.filter((b) => b.kind === "store" && b.progress >= 1 && !b.upgrade && (b.level ?? 0) < STORE_STEPS.length).sort((a, b) => (a.level ?? 0) - (b.level ?? 0))[0];
    const next = st && STORE_STEPS[st.level ?? 0];
    if (!st || !next || next.age > age || !canAfford(sim2.res[p], next.cost)) return false;
    const keepSel = sim2.sel[p];
    sim2.sel[p] = { units: [], building: st.id };
    enlarge(sim2, p);
    sim2.sel[p] = keepSel;
    return true;
  };
  const nextAge = age === 1 && sim2.clock > level.town && folks.length >= Math.min(8, crew2) ? "age2" : age === 2 && sim2.clock > level.castle && folks.length >= Math.min(10, crew2) ? "age3" : null;
  const wanted = nextAge && !techBlock(sim2, p, nextAge) ? nextAge : null;
  const saving = !!wanted && !canAfford(sim2.res[p], TECHS[wanted].cost);
  const shoal = sim2.nodes.filter((n) => n.sea && n.amount > 0).map((n) => ({ n, d: Math.hypot(n.x - home.x, n.y - home.y) })).filter((o) => o.d < 30).sort((a, b) => a.d - b.d)[0]?.n;
  if (!mine.some((b) => b.progress < 1)) {
    const wood = sim2.res[p].wood;
    let far = null;
    if (wood >= 80 && count("store") < 3) {
      for (const k of ["wood", "gold"]) {
        const n = nearestNode(k, home.x, home.y);
        if (!n) continue;
        const walk = Math.min(...mine.filter((b) => central(b.kind) || b.kind === "store").map((b) => Math.hypot(b.tx - n.x, b.ty - n.y)));
        if (walk > 12) far = n;
      }
    }
    const navyRoom = 5;
    const crowded = limit < [0, 700, 1300, 2200][age] && ["food", "wood", "gold", "stone"].some((k) => sim2.res[p][k] >= limit * 0.85);
    if (popUsed(sim2, p) >= popCap(sim2, p) - 2 && popCap(sim2, p) < crew2 + 8) aiTryBuild(sim2, p, "house");
    else if (crowded && enlargeStore()) {
    } else if (crowded && wood >= 80 && count("store") < 8) aiTryBuild(sim2, p, "store");
    else if (count("barracks") && !mine.some((b) => b.kind === "barracks" && b.progress < 1) && armyUsed(sim2, p) >= armyCap(sim2, p) - 1 && armyCap(sim2, p) < level.army + navyRoom && wood >= 190) aiTryBuild(sim2, p, "barracks");
    else if (far) aiTryBuild(sim2, p, "store", far);
    else if (count("farm") < level.farms && folks.length >= 5) aiTryBuild(sim2, p, "farm");
    else if (!count("barracks") && folks.length >= 6) aiTryBuild(sim2, p, "barracks");
    else if (!count("dock") && shoal && sim2.clock > 120 && wood >= 120 && aiTryBuild(sim2, p, "dock", shoal)) {
    } else if (crossing.length && !port && sim2.clock > 150 && wood >= 120 && aiTryBuild(sim2, p, "dock", portSpot(home, myLand, crossing))) {
    } else if (age >= 2 && hasComplete(sim2, p, "barracks") && !count("range")) aiTryBuild(sim2, p, "range");
    else if (age >= 2 && hasComplete(sim2, p, "range") && !count("smithy")) aiTryBuild(sim2, p, "smithy");
    else if (age >= 2 && wood >= 180 && !mineOf("gold") && freeSeam("gold") && aiTryBuild(sim2, p, "mine", freeSeam("gold"))) {
    } else if (age >= 2 && wood >= 180 && !mineOf("stone") && freeSeam("stone") && aiTryBuild(sim2, p, "mine", freeSeam("stone"))) {
    } else if (age >= 2 && archerHeavy && !count("stable") && wood >= 200) aiTryBuild(sim2, p, "stable");
    else if (age >= 2 && sim2.clock > level.tower && !count("tower")) aiTryBuild(sim2, p, "tower");
    else if (age >= 2 && sim2.clock > level.tower + 20 && !count("stable") && wood >= 200) aiTryBuild(sim2, p, "stable");
    else if (sim2.level === 2 && count("barracks") < 2 && wood >= 260) aiTryBuild(sim2, p, "barracks");
    else if (age >= 3 && !count("workshop") && wood >= 220) aiTryBuild(sim2, p, "workshop");
    else if (age >= 3 && !count("market") && wood >= 260) aiTryBuild(sim2, p, "market");
    else if (age >= 3 && !count("castle") && sim2.level > 0 && sim2.res[p].stone >= 520 && wood >= 260) aiTryBuild(sim2, p, "castle");
  }
  for (const u of fishers) {
    if (full("food")) {
      if (u.order.t === "gather" || u.order.t === "drop") u.order = { t: "idle" };
      continue;
    }
    if (u.order.t !== "idle") continue;
    let best = null;
    let bd = 1e9;
    for (const n of sim2.nodes) {
      if (!n.sea || n.amount <= 0) continue;
      const d = Math.hypot(n.x - u.x, n.y - u.y);
      if (d < bd && canReachNode(sim2, u, n)) {
        bd = d;
        best = n;
      }
    }
    if (best) orderGather(sim2, [u], best.id);
  }
  for (const u of [...fishers, ...warships]) if (!manned(u)) callCrew(sim2, u, true);
  for (const t of mine) {
    if (t.kind !== "tower" || t.progress < 1) continue;
    const coming = military.filter((u) => u.order.t === "shelter" && u.order.id === t.id).length;
    const want2 = (sim2.level === 2 ? 3 : 2) - (t.inside?.length ?? 0) - coming;
    if (want2 <= 0) continue;
    const at = { x: t.tx + 0.5, y: t.ty + 0.5 };
    const free = military.filter((u) => u.kind === "archer" && u.order.t === "idle" && !u.onWall && shelters(t, u) && Math.hypot(u.x - at.x, u.y - at.y) < 30).sort((m, n) => Math.hypot(m.x - at.x, m.y - at.y) - Math.hypot(n.x - at.x, n.y - at.y));
    for (const u of free.slice(0, want2)) {
      u.order = { t: "shelter", id: t.id };
      u.path = [];
      u.goalKey = "";
    }
  }
  const keep = sim2.sel[p];
  const train = (kind, unit) => {
    const b = mine.find((o) => o.kind === kind && o.progress >= 1 && o.queue.length < 2);
    if (!b) return;
    sim2.sel[p] = { units: [], building: b.id };
    trainUnit(sim2, p, unit);
  };
  const research1 = (at, tech) => {
    const b = mine.find((o) => o.kind === at && o.progress >= 1 && !o.research);
    if (!b || techBlock(sim2, p, tech) || !canAfford(sim2.res[p], TECHS[tech].cost)) return;
    sim2.sel[p] = { units: [], building: b.id };
    research(sim2, p, tech);
  };
  if (wanted) research1("town", wanted);
  if (!saving && mine.some((o) => o.kind === "mine" && o.progress >= 1)) for (const t of MINE_TECHS) research1("mine", t);
  if (mine.some((o) => o.kind === "market" && o.progress >= 1)) {
    const res = sim2.res[p];
    const rich = GOODS.filter((g) => res[g] > Math.min(900, limit * 0.85)).sort((x, y) => res[y] - res[x])[0];
    const poor = GOODS.filter((g) => res[g] < 150).sort((x, y) => res[x] - res[y])[0];
    if (rich) trade(sim2, p, rich, false);
    if (poor && res.gold > quote(sim2, p, poor).buy + 150) trade(sim2, p, poor, true);
  }
  const cottage = mine.find((o) => o.kind === "house" && o.progress >= 1 && !o.upgrade);
  if (cottage && age >= 2 && !mine.some((o) => o.upgrade) && popUsed(sim2, p) >= popCap(sim2, p) - 3 && canAfford(sim2.res[p], { wood: 160, stone: 110 })) {
    sim2.sel[p] = { units: [], building: cottage.id };
    enlarge(sim2, p);
  }
  if (folks.length + hall.queue.length < crew2 && !(saving && folks.length >= 9)) train(hall.kind, "villager");
  const have = (k) => military.filter((u) => u.kind === k).length;
  const queued = (kinds) => mine.some((b) => b.queue.some((q) => kinds.includes(q.kind)));
  if (fishers.length < level.fishers && fishers.every(manned) && !queued(["fisher"])) train("dock", "fisher");
  if (port && port.progress >= 1 && !ferries.length && !port.queue.some((q) => q.kind === "transport") && military.length >= Math.min(level.early[1], level.army) - 2) {
    sim2.sel[p] = { units: [], building: port.id };
    trainUnit(sim2, p, "transport");
  }
  if (!saving || military.length < 4) {
    if (military.length < level.army) {
      if (have("ram") < (sim2.level === 0 ? 0 : 2)) train("workshop", "ram");
      if (have("rider") < level.army * share.rider) train("stable", "rider");
      if (have("archer") < level.army * share.archer) train("range", "archer");
      if (have("militia") < level.army * share.militia) train("barracks", "militia");
      const top = share.rider > share.archer && share.rider > share.militia ? "stable" : share.archer > share.militia ? "range" : "barracks";
      if (sim2.level > 0 && military.length < level.army * 0.6 && !hasComplete(sim2, p, top)) train("barracks", "militia");
    }
    if (sim2.clock > level.navy && warships.every(manned) && !queued(["galley", "bombard"])) {
      if (warships.filter((u) => u.kind === "bombard").length < 2) train("dock", "bombard");
      else if (warships.filter((u) => u.kind === "galley").length < 3) train("dock", "galley");
    }
    if (sim2.clock > level.upgrades) {
      for (const t of Object.keys(TECHS)) if (t !== "age2" && t !== "age3") research1(TECHS[t].at, t);
    }
  }
  sim2.sel[p] = keep;
  if (warships.length >= 2) {
    const prey3 = sim2.buildings.find((b) => foes.includes(b.owner) && b.kind === "dock" && b.hp > 0 && b.seen & 1 << p) ?? null;
    const boat = sim2.units.find((u) => foes.includes(u.owner) && u.hp > 0 && UNITS[u.kind].naval);
    const goal = prey3 ? { x: prey3.tx + 1, y: prey3.ty + 1 } : boat ? { x: boat.x, y: boat.y } : null;
    if (goal) {
      for (const u of warships) {
        if (u.order.t !== "idle") continue;
        u.order = { t: "move", ...goal, hunt: true };
        u.goalKey = "";
      }
    }
  }
  const due = ([after, size]) => sim2.clock > after && military.length >= size;
  if (!sim2.aiAttack[p] && sim2.clock >= sim2.aiRest[p] && (due(level.early) || due(level.late))) sim2.aiAttack[p] = true;
  if (sim2.aiAttack[p] && military.length + aboard <= 2) {
    sim2.aiAttack[p] = false;
    sim2.aiRest[p] = sim2.clock + level.rest;
  }
  if (sim2.aiAttack[p] && enemy && overSea) {
    for (const boat of ferries) {
      if (boat.order.t === "unload") continue;
      const coming = military.filter((u) => u.order.t === "board" && u.order.id === boat.id).length;
      if (boat.cargo?.length && !coming) {
        orderUnload(sim2, p, boat, enemy.tx + 1.5, enemy.ty + 1.5);
        continue;
      }
      const waiting = military.filter((u) => landOf(u.x, u.y) === myLand && (u.order.t === "idle" || u.order.t === "move" && u.order.hunt));
      if (waiting.length && !coming) orderBoard(sim2, p, boat, waiting);
    }
  }
  if (sim2.aiAttack[p]) {
    if (!enemy) return;
    const side = home.y < enemy.ty ? -0.5 : BUILDINGS.town.h + 0.5;
    for (const u of military) {
      if (u.order.t !== "idle") continue;
      if (overSea && landOf(u.x, u.y) === myLand) continue;
      u.order = { t: "move", x: enemy.tx + BUILDINGS.town.w / 2, y: enemy.ty + side, hunt: true };
      if (Math.hypot(enemy.tx - u.x, enemy.ty - u.y) < 6 || u.kind === "ram") u.order = { t: "attack", kind: "building", id: enemy.id, resume: null };
      u.goalKey = "";
    }
  }
}

// ../siege-party-3d/src/game/mapgen.ts
var walkable = (t) => t === "." || t === "D" || t === "h" || t === "m" || t === "w" || t === "f" || t === "r" || t === "i";
var CLEAR = 7;
var open2 = (t) => walkable(t);
var sea = (t) => t === "~" || t === "F";
function resample(raw, w, h, toW, toH) {
  const out = [];
  for (let y = 0; y < toH; y++)
    for (let x = 0; x < toW; x++) out.push(raw[Math.floor((y + 0.5) * h / toH) * w + Math.floor((x + 0.5) * w / toW)]);
  return out;
}
var layoutFor = (players) => players <= 2 ? 2 : players <= 4 ? 4 : Math.min(10, players);
var TOP = [2, 4, 1, 6, 8];
var BOTTOM = [0, 3, 5, 7, 9];
function column(seat, count) {
  const row = (isNorth(seat) ? TOP : BOTTOM).filter((s) => s < count);
  const i = Math.max(0, row.indexOf(seat));
  const n = row.length;
  return [Math.floor(i * COLS / n), Math.floor((i + 1) * COLS / n)];
}
function clampBase(s, seat, count) {
  const HALF = ROWS / 2;
  let x0 = 5;
  let x1 = COLS - 8;
  if (count > 4) {
    const [a, b] = column(seat, count);
    x0 = a + 5;
    x1 = b - 8;
  } else if (count > 2) {
    if (isLeft(seat)) x1 = COLS / 2 - 9;
    else x0 = COLS / 2 + 6;
  }
  const y0 = isNorth(seat) ? 3 : HALF + 8;
  const y1 = isNorth(seat) ? HALF - 11 : ROWS - 6;
  return { x: Math.max(x0, Math.min(x1, Math.round(s.x))), y: Math.max(y0, Math.min(y1, Math.round(s.y))) };
}
function onMap(s) {
  return { x: Math.max(5, Math.min(COLS - 8, Math.round(s.x))), y: Math.max(3, Math.min(ROWS - 6, Math.round(s.y))) };
}
var topSpot = (s) => s.y + 1.5 < ROWS / 2;
var freeBases = (mirror, count) => !mirror && count <= 4;
function zonesOf(bases, fixed) {
  const count = bases.length;
  const zone = new Int8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      let seat = 0;
      if (fixed) {
        const top = y < ROWS / 2;
        if (count > 4) seat = Array.from({ length: count }, (_, k) => k).find((k) => isNorth(k) === top && x >= column(k, count)[0] && x < column(k, count)[1]) ?? 0;
        else if (count > 2) seat = Array.from({ length: count }, (_, k) => k).find((k) => isNorth(k) === top && isLeft(k) === x < COLS / 2) ?? 0;
        else seat = top ? 1 : 0;
      } else {
        let best = Infinity;
        bases.forEach((b, k) => {
          const d = Math.hypot(x - (b.x + 1), y - (b.y + 1));
          if (d < best) [best, seat] = [d, k];
        });
      }
      zone[y * COLS + x] = seat;
    }
  return zone;
}
function mirrorSpot(s, from, to, count) {
  const flipX = count > 2 && isLeft(from) !== isLeft(to);
  const flipY = isNorth(from) !== isNorth(to);
  return { x: flipX ? COLS - 3 - s.x : s.x, y: flipY ? ROWS - 3 - s.y : s.y };
}
var lead = (count) => count > 2 ? 2 : 1;
function evenBases(one, count) {
  return Array.from({ length: count }, (_, seat) => mirrorSpot(one, lead(count), seat, count));
}
function startSpots(count) {
  if (count > 4)
    return Array.from({ length: count }, (_, seat) => {
      const [a, b] = column(seat, count);
      return clampBase({ x: Math.round((a + b) / 2) - 1, y: isNorth(seat) ? 9 : ROWS - 12 }, seat, count);
    });
  const x = count > 2 ? Math.round(COLS * 0.22) - 1 : COLS / 2 - 1;
  const first = clampBase({ x, y: 9 }, lead(count), count);
  return evenBases(first, count);
}
function finishMap(raw, wanted, mirror, extra = 2, water2 = {}) {
  const HALF = ROWS / 2;
  const MIDX = COLS / 2;
  const count = wanted.length;
  const four = count > 2;
  const five = count > 4;
  const t = raw.slice();
  const free = freeBases(mirror, count);
  const clamped = wanted.map((s, seat) => free ? onMap(s) : clampBase(s, seat, count));
  const bases = mirror ? evenBases(clamped[lead(count)], count) : clamped;
  const inside = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const zone = zonesOf(bases, !free);
  const areas = bases.map((base, seat) => {
    let x0 = COLS, x1 = 0, y0 = ROWS, y1 = 0;
    for (let i = 0; i < zone.length; i++) {
      if (zone[i] !== seat) continue;
      const x = i % COLS;
      const y = (i - x) / COLS;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x + 1);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y + 1);
    }
    return { base, seat, f: (free ? topSpot(base) : isNorth(seat)) ? 1 : -1, x0, x1: Math.max(x0, x1), y0, y1: Math.max(y0, y1) };
  });
  const own = (a, x, y) => inside(x, y) && zone[y * COLS + x] === a.seat;
  let seed = 7919;
  const rand = () => (seed = seed * 1664525 + 1013904223 >>> 0) / 4294967296;
  const dist = (x, y, b) => Math.hypot(x - (b.x + 1), y - (b.y + 1));
  for (const b of bases) {
    for (let y = b.y - CLEAR; y <= b.y + 2 + CLEAR; y++)
      for (let x = b.x - CLEAR; x <= b.x + 2 + CLEAR; x++)
        if (inside(x, y) && dist(x, y, b) <= CLEAR + 0.3 && !(t[y * COLS + x] === "." || t[y * COLS + x] === "D" || t[y * COLS + x] === "h")) t[y * COLS + x] = ".";
  }
  const wy = 3;
  const wx = five ? 2 : 3;
  const channel = (x, y) => {
    if (!water2.moat) return false;
    const z = zone[y * COLS + x];
    const other = (nx, ny) => inside(nx, ny) && zone[ny * COLS + nx] !== z;
    return other(x, y - wy) || other(x, y + wy) || other(x - wx, y) || other(x + wx, y);
  };
  const flood = () => {
    if (water2.moat) {
      for (let i = 0; i < t.length; i++) if (channel(i % COLS, Math.floor(i / COLS))) t[i] = "~";
    }
  };
  flood();
  const clearOfBases = (x, y, by) => bases.every((b) => dist(x, y, b) > by);
  const blob = (cx, cy, r, c, a) => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!own(a, x, y) || Math.hypot(x - cx, y - cy) > r + 0.3) continue;
        const was = t[y * COLS + x];
        if (clearOfBases(x, y, CLEAR + 0.5) && !channel(x, y) && !sea(was) && was !== "M" && was !== "L" && was !== "g") t[y * COLS + x] = c;
      }
  };
  const tally = (c, a, near) => {
    let n = 0;
    for (let y = a.y0; y < a.y1; y++)
      for (let x = a.x0; x < a.x1; x++) if (t[y * COLS + x] === c && own(a, x, y) && (!near || dist(x, y, a.base) <= near)) n++;
    return n;
  };
  const starters = [
    { c: "B", need: 5, at: [[-9, 3, 1.3]] },
    { c: "T", need: 24, at: [[-10, -3, 2.6], [10, 4, 2.4]] },
    { c: "G", need: 4, at: [[10, -3, 1.2]] },
    { c: "S", need: 3, at: [[-7, 9, 1.1]] }
  ];
  const totals = four ? [["T", 60], ["B", 8], ["G", 10], ["S", 8]] : [["T", 100], ["B", 12], ["G", 18], ["S", 14]];
  const worked = mirror ? [areas[lead(count)]] : areas;
  for (const a of extra ? worked : []) {
    for (const s of starters) {
      if (tally(s.c, a, 15) >= s.need) continue;
      for (const [dx, dy, r] of s.at) {
        const cx = a.base.x + 1 + dx;
        const flip = !own(a, cx - 2, a.base.y + 1 + dy * a.f) || !own(a, cx + 2, a.base.y + 1 + dy * a.f) ? -1 : 1;
        blob(a.base.x + 1 + dx * flip, a.base.y + 1 + dy * a.f, r, s.c, a);
      }
    }
    for (const [c, need] of extra > 1 ? totals : []) {
      for (let tries = 0; tries < 80 && tally(c, a) < need; tries++) {
        const x = a.x0 + 2 + Math.floor(rand() * (a.x1 - a.x0 - 4));
        const y = a.y0 + 3 + Math.floor(rand() * (a.y1 - a.y0 - 6));
        if (own(a, x, y) && open2(t[y * COLS + x]) && dist(x, y, a.base) > 12) blob(x, y, c === "T" ? 2.8 : 1.3, c, a);
      }
    }
  }
  const resource = (c) => c === "B" || c === "G" || c === "S";
  for (const a of extra > 1 ? worked : []) {
    for (const [c, min] of [["B", 4], ["G", 4], ["S", 3], ["T", 12]]) {
      let short = min - tally(c, a);
      if (short <= 0) continue;
      const spots = [];
      for (let y = a.y0 + 1; y < a.y1 - 2; y++)
        for (let x = a.x0 + 1; x < a.x1 - 1; x++) {
          const i = y * COLS + x;
          if (own(a, x, y) && t[i] !== c && !resource(t[i]) && !sea(t[i]) && clearOfBases(x, y, CLEAR + 0.5) && !channel(x, y)) spots.push({ i, d: dist(x, y, a.base) });
        }
      spots.sort((m, n) => m.d - n.d);
      for (const spot2 of spots) {
        if (short-- <= 0) break;
        t[spot2.i] = c;
      }
    }
  }
  const copyOut = () => {
    if (!mirror) return;
    if (four) for (let y = 0; y < HALF; y++) for (let x = 0; x < MIDX; x++) t[y * COLS + COLS - 1 - x] = t[y * COLS + x];
    for (let y = 0; y < HALF; y++) for (let x = 0; x < COLS; x++) t[(ROWS - 1 - y) * COLS + x] = t[y * COLS + x];
  };
  copyOut();
  const carve = (from, goal, within) => {
    const N = COLS * ROWS;
    const cost = new Int32Array(N).fill(1e9);
    const prev2 = new Int32Array(N).fill(-1);
    const start = from.y * COLS + from.x;
    cost[start] = 0;
    let now = [start];
    let later = [];
    for (let level = 0; now.length || later.length; level++) {
      while (now.length) {
        const c = now.pop();
        if (cost[c] !== level) continue;
        if (goal(c)) {
          for (let i = prev2[c]; i >= 0; i = prev2[i]) {
            if (open2(t[i])) continue;
            t[i] = "D";
            const beside = i % COLS < COLS - 1 ? i + 1 : i - 1;
            if (!open2(t[beside]) && !resource(t[beside]) && !sea(t[beside]) && !goal(beside) && (!within || within(beside))) t[beside] = "D";
          }
          return;
        }
        const x = c % COLS;
        for (const n of [x > 0 ? c - 1 : -1, x < COLS - 1 ? c + 1 : -1, c - COLS, c + COLS]) {
          if (n < 0 || n >= N || within && !within(n) || t[n] === "~" || t[n] === "F") continue;
          const step2 = open2(t[n]) || goal(n) ? 0 : 1;
          if (level + step2 < cost[n]) {
            cost[n] = level + step2;
            prev2[n] = c;
            (step2 ? later : now).push(n);
          }
        }
      }
      now = later;
      later = [];
    }
  };
  const front = (a) => ({ x: a.base.x + 1, y: a.f > 0 ? a.base.y + 3 : a.base.y - 1 });
  const has2 = (a, i) => {
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    return own(a, x, y);
  };
  for (const a of worked) {
    for (const c of ["T", "B", "G", "S"]) carve(front(a), (i) => t[i] === c && has2(a, i), mirror ? (i) => has2(a, i) : void 0);
  }
  for (const a of extra ? worked : []) {
    const reach = new Uint8Array(COLS * ROWS);
    const f = front(a);
    const q = [f.y * COLS + f.x];
    reach[q[0]] = 1;
    while (q.length) {
      const c = q.pop();
      const x = c % COLS;
      for (const n of [x > 0 ? c - 1 : -1, x < COLS - 1 ? c + 1 : -1, c - COLS, c + COLS]) {
        if (n < 0 || n >= COLS * ROWS || reach[n] || !has2(a, n) || channel(n % COLS, Math.floor(n / COLS))) continue;
        const k = t[n];
        if (k === "~" || k === "F") continue;
        reach[n] = 1;
        if (open2(k) || k === "T") q.push(n);
      }
    }
    for (const [c, need] of [["T", 12], ["B", 4], ["G", 4], ["S", 3]]) {
      let got = 0;
      for (let i = 0; i < reach.length; i++) if (reach[i] && t[i] === c) got++;
      if (got >= Math.min(need, 2)) continue;
      const spots = [];
      for (let i = 0; i < reach.length; i++) {
        const x = i % COLS;
        const y = Math.floor(i / COLS);
        const d = dist(x, y, a.base);
        if (reach[i] && open2(t[i]) && d > 3.6) spots.push({ i, d: Math.abs(d - 6) });
      }
      spots.sort((m, n) => m.d - n.d);
      for (const sp of spots.slice(0, need - got)) t[sp.i] = c;
    }
  }
  for (const a of areas.slice(1)) {
    const to = front(a);
    carve(front(areas[0]), (i) => i === to.y * COLS + to.x);
  }
  copyOut();
  flood();
  if (mirror) {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (t[y * COLS + x] !== "D") continue;
        for (const mx of four ? [x, COLS - 1 - x] : [x]) t[y * COLS + mx] = t[(ROWS - 1 - y) * COLS + mx] = "D";
      }
    }
  }
  const grid = [];
  for (let y = 0; y < ROWS; y++) grid.push(t.slice(y * COLS, (y + 1) * COLS).join(""));
  return { grid, bases };
}

// ../siege-party-3d/src/game/map.ts
var GROUND = {
  grass: { name: "grass", speed: 1, walk: true, build: true, bridge: false },
  dirt: { name: "road", speed: 1, walk: true, build: true, bridge: false },
  water: { name: "water", speed: 0, walk: false, build: false, bridge: true },
  hill: { name: "a hill", speed: 0.78, walk: true, build: true, bridge: false, high: true },
  mountain: { name: "a mountain", speed: 0, walk: false, build: false, bridge: false, tall: true },
  gorge: { name: "a gorge", speed: 0, walk: false, build: true, bridge: true },
  marsh: { name: "a marsh", speed: 0.65, walk: true, build: true, bridge: false },
  swamp: { name: "a swamp", speed: 0.45, walk: true, build: true, bridge: false },
  ford: { name: "a ford", speed: 0.6, walk: true, build: true, bridge: false },
  rock: { name: "rocky ground", speed: 0.72, walk: true, build: true, bridge: false },
  // nothing is built on lava (or on a mountain)
  lava: { name: "lava", speed: 0, walk: false, build: false, bridge: false },
  ice: { name: "ice", speed: 1.2, walk: true, build: true, bridge: false }
};
var BY_TILE = { "~": "water", F: "water", D: "dirt", h: "hill", M: "mountain", g: "gorge", m: "marsh", w: "swamp", f: "ford", r: "rock", L: "lava", i: "ice" };
function makeGrid() {
  const hw = SIZE.w / 2;
  const hh = SIZE.h / 2;
  const q = Array.from({ length: hh }, () => Array(hw).fill("."));
  let seed = 20261127;
  const rand = () => {
    seed = seed * 1664525 + 1013904223 >>> 0;
    return seed / 4294967296;
  };
  const blob = (cx, cy, r, c, density = 1) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        if (x < 0 || y < 0 || x >= hw || y >= hh) continue;
        if (Math.hypot(x - cx, y - cy) <= r + rand() * 0.7 - 0.35 && rand() < density) q[y][x] = c;
      }
    }
  };
  for (let y = 0; y < hh; y++) {
    const shore = 5 + Math.round(Math.sin(y / 5) * 1.2);
    for (let x = 0; x < shore; x++) q[y][x] = "~";
  }
  for (let x = 3; x <= 19; x++) {
    const mid = 12 + Math.round(Math.sin(x / 4));
    for (let y = mid - 2; y <= mid + 1; y++) q[y][x] = "~";
  }
  blob(25, 30, 2.4, "h");
  blob(23, 28, 1.6, "h");
  blob(14, 42, 1.8, "h");
  for (let y = 25; y <= 37; y++) {
    const x = 16 + Math.round(Math.sin(y / 2.3) * 0.8);
    q[y][x] = "g";
    q[y][x + 1] = "g";
  }
  blob(22, 41, 1.6, "M");
  blob(24.5, 43, 1.2, "M");
  blob(16, 44, 2.2, "m");
  blob(4.5, 41, 1.5, "m");
  blob(9, 28, 3.8, "m");
  blob(7, 20.5, 1.6, "w");
  blob(27, 35.5, 1.4, "r");
  blob(10.5, 10.5, 1.1, "r");
  blob(23, 14, 1.3, "B");
  blob(19, 6, 3, "T", 0.85);
  blob(23, 21, 2.2, "T", 0.85);
  blob(24, 5, 1.1, "G");
  blob(18, 13, 1.1, "S");
  blob(11, 3, 4, "T", 0.85);
  blob(12, 19, 4, "T", 0.8);
  blob(11, 33, 3.5, "T", 0.85);
  blob(19, 33, 3.5, "T", 0.8);
  blob(30, 28, 2, "T", 0.8);
  blob(13, 39, 3, "T", 0.8);
  blob(9, 28, 2.6, "~");
  blob(14, 23, 1.7, "G");
  blob(10, 40, 1.9, "G");
  blob(27, 38, 1.5, "G");
  blob(9, 8, 1.4, "S");
  blob(22, 41, 1.5, "S");
  blob(25, 28, 1.2, "B");
  blob(9, 25, 1.2, "B");
  const road = (x0, y0, x1, y1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n);
      const y = Math.round(y0 + (y1 - y0) * i / n);
      for (const dx of [0, 1]) if (x + dx < hw) q[y][x + dx] = "D";
    }
  };
  road(30, 17, 30, hh - 1);
  road(30, 22, 9, hh - 8);
  road(9, hh - 8, 9, hh - 1);
  for (let y = hh - 2; y < hh; y++) {
    for (let x = 0; x < hw; x++) q[y][x] = x >= 8 && x <= 11 || x >= hw - 2 ? "f" : "~";
  }
  const north = q.map((r) => r.join("") + [...r].reverse().join(""));
  return [...north, ...[...north].reverse()];
}
var DESIGN = {
  grid: makeGrid(),
  // blue at the bottom, red at the top
  bases: [{ x: 31, y: SIZE.h - 12 }, { x: 31, y: 9 }]
};
function builtIn(players) {
  if (players === 2 && COLS === SIZE.w && ROWS === SIZE.h) return DESIGN;
  const raw = resample([...DESIGN.grid.join("")], SIZE.w, SIZE.h, COLS, ROWS);
  const layout = layoutFor(players);
  return finishMap(raw, startSpots(layout), layout <= 4);
}
var GRID = DESIGN.grid;
var BASES = DESIGN.bases;
function topHalf(seat) {
  const b = BASES[seat];
  return b ? b.y + 1.5 < ROWS / 2 : isNorth(seat);
}
function setMap(custom, players = 2) {
  const next = custom ?? builtIn(players);
  GRID = next.grid;
  BASES = next.bases;
}
var FISH = 420;
function fishSpawns() {
  const wet2 = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS && (GRID[y][x] === "~" || GRID[y][x] === "F");
  const roll = (x, y) => {
    const a = Math.min(x, COLS - 1 - x);
    const b = Math.min(y, ROWS - 1 - y);
    const v = Math.sin(a * 91.7 + b * 47.3 + 11.1) * 43758.5453;
    return v - Math.floor(v);
  };
  const out = [];
  const taken = /* @__PURE__ */ new Set();
  const add = (x, y) => {
    out.push({ kind: "food", x, y, amount: FISH, sea: true });
    taken.add(y * COLS + x);
  };
  const crowded = (x, y) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < COLS && taken.has((y + dy) * COLS + x + dx)) return true;
    return false;
  };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (GRID[y][x] === "F") add(x, y);
  const spots = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (wet2(x, y) && !taken.has(y * COLS + x)) spots.push({ x, y, r: roll(x, y) });
  for (const s of spots) if (s.r < 0.16 && !crowded(s.x, s.y)) add(s.x, s.y);
  const seen = /* @__PURE__ */ new Set();
  for (const s of spots) {
    const start = s.y * COLS + s.x;
    if (seen.has(start)) continue;
    seen.add(start);
    const pool = [start];
    for (let i = 0; i < pool.length; i++) {
      const x = pool[i] % COLS;
      const y = pool[i] / COLS | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const n = ny * COLS + nx;
        if (wet2(nx, ny) && !seen.has(n)) {
          seen.add(n);
          pool.push(n);
        }
      }
    }
    if (pool.length >= 6 && !pool.some((i) => taken.has(i))) {
      const i = pool[pool.length >> 1];
      add(i % COLS, i / COLS | 0);
    }
  }
  return out;
}
var AMOUNT = {
  wood: 120,
  food: 220,
  gold: 400,
  stone: 340
};
function tileChar(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "~";
  return GRID[y][x];
}
function terrainAt(x, y) {
  return BY_TILE[tileChar(x, y)] ?? "grass";
}
var groundAt = (x, y) => GROUND[terrainAt(x, y)];
function nodeSpawns() {
  const out = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = GRID[y][x];
      if (c === "T") out.push({ kind: "wood", x, y, amount: AMOUNT.wood });
      else if (c === "B") out.push({ kind: "food", x, y, amount: AMOUNT.food });
      else if (c === "G") out.push({ kind: "gold", x, y, amount: AMOUNT.gold });
      else if (c === "S") out.push({ kind: "stone", x, y, amount: AMOUNT.stone });
    }
  }
  return out.concat(fishSpawns(), seamSpawns());
}
var MINE_GROUND = /* @__PURE__ */ new Set([".", "D", "h", "r", "m", "w", "f", "i"]);
function seamSpawns() {
  const at = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS ? GRID[y][x] : "~";
  const fits = (x, y) => {
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      let open3 = true;
      for (let j = 0; j < 2 && open3; j++) for (let i = 0; i < 2 && open3; i++) if (!MINE_GROUND.has(at(x + dx + i, y + dy + j))) open3 = false;
      if (open3) return true;
    }
    return false;
  };
  const spots = [];
  for (let y = 1; y < ROWS - 1; y++)
    for (let x = 1; x < COLS - 1; x++) {
      if (!MINE_GROUND.has(at(x, y)) || !fits(x, y)) continue;
      let foot = false;
      for (let j = -1; j <= 1 && !foot; j++) for (let i = -1; i <= 1 && !foot; i++) if (at(x + i, y + j) === "M") foot = true;
      if (foot && BASES.every((b) => Math.hypot(b.x + 1.5 - x, b.y + 1.5 - y) > 11)) spots.push({ x, y });
    }
  const out = [];
  const apart = (q) => out.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 5);
  for (const b of BASES) {
    const near = spots.map((q) => ({ ...q, d: Math.hypot(q.x - b.x - 1.5, q.y - b.y - 1.5) })).filter((q) => q.d < 55).sort((m, n) => m.d - n.d || m.y - n.y || m.x - n.x);
    for (const kind of ["gold", "stone"]) {
      const q = near.find(apart);
      if (q) out.push({ kind, x: q.x, y: q.y, amount: 0, seam: true });
    }
  }
  return out;
}
function assertMap() {
  if (GRID.length !== ROWS || GRID.some((r) => r.length !== COLS)) throw new Error("map size");
}

// ../siege-party-3d/src/game/sim.ts
var IDS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
var seats = (make) => IDS.map(make);
var REACH = 0.8;
var emptyStock = () => ({ food: 0, wood: 0, gold: 0, stone: 0 });
var freshStats = () => ({ gathered: emptyStock(), folk: 0, soldiers: 0, ships: 0, killed: 0, lost: 0, built: 0, razed: 0, fallen: 0, walls: 0, techs: 0, ages: [], peak: 0 });
function createSim() {
  assertMap();
  const sim2 = {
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
    stats: seats(freshStats)
  };
  rebuild(sim2);
  sim2.phase = "menu";
  return sim2;
}
function allied(sim2, a, b) {
  a = sim2.lead[a] ?? a;
  b = sim2.lead[b] ?? b;
  return a === b || !!(sim2.allies[a] & 1 << b);
}
function maxHp(sim2, owner, kind) {
  return Math.round(BUILDINGS[kind].hp * (sim2.style[owner] === STYLE.stone ? 1.2 : 1));
}
function unitCost(sim2, p, kind) {
  const style = sim2.style[p];
  const cheap = style === STYLE.forest && UNITS[kind].naval || style === STYLE.horse && kind === "rider";
  if (!cheap) return UNITS[kind].cost;
  const out = {};
  for (const [k, v] of Object.entries(UNITS[kind].cost)) out[k] = Math.round(v * 0.8);
  return out;
}
function workBonus(sim2, p, n) {
  const style = sim2.style[p];
  let k = sim2.ai[p] ? LEVEL[sim2.level].gather : 1;
  if (style === STYLE.forest && n.kind === "wood") k *= 1.2;
  if (style === STYLE.stone && n.kind === "stone") k *= 1.25;
  if (style === STYLE.sun && n.kind === "gold") k *= 1.15;
  if (style === STYLE.sun && (n.farm && !n.mine || n.sea)) k *= 1.2;
  return k;
}
var loadOf = (u) => (u.cargo ?? []).reduce((n, c) => n + berth(c.kind), 0);
function has(sim2, p, tech) {
  return sim2.tech[p].includes(tech);
}
function ageOf(sim2, p) {
  return has(sim2, p, "age3") ? 3 : has(sim2, p, "age2") ? 2 : 1;
}
function keepOf(sim2, p) {
  const lead2 = sim2.lead[p];
  const age = ageOf(sim2, lead2);
  let n = 0;
  for (const b of sim2.buildings) if (b.owner === lead2 && b.hp > 0 && b.progress >= 1) n += b.kind === "store" ? storeKeeps(b.level) : keeps(b.kind, age);
  return n;
}
function roomFor(sim2, p, good) {
  return Math.max(0, Math.floor(keepOf(sim2, p) - sim2.res[p][good]));
}
function giveBack(sim2, p, cost) {
  const keep = keepOf(sim2, p);
  const res = sim2.res[p];
  for (const k of Object.keys(cost)) res[k] = Math.max(res[k], Math.min(keep, res[k] + (cost[k] ?? 0)));
}
function fullNote(sim2, p, good, x, y) {
  const text = `No room for more ${good}: build a Storehouse, or spend some`;
  const now = sim2.note[p];
  if (now && now.text === text && now.t > 0.6) return;
  setNote(sim2, p, text);
  floatText(sim2, x, y, "full", "#e0705a");
}
var SOLDIERS = ["militia", "archer", "rider", "ram"];
var WARSHIPS = ["galley", "bombard"];
var unarmed = (k) => k === "fisher" || k === "transport";
var fights = (k) => k !== "villager" && k !== "ram" && !unarmed(k);
var naval = (k) => !!UNITS[k].naval;
function unitStats(sim2, p, kind) {
  const base = UNITS[kind];
  let { hp, dmg, range, speed, carry } = base;
  if (kind === "villager" && has(sim2, p, "cart")) {
    carry += 5;
    speed *= 1.15;
  }
  if (kind === "militia" && has(sim2, p, "swords")) {
    hp += 30;
    dmg += 3;
  }
  if (kind === "archer" && has(sim2, p, "longbow")) {
    range += 1;
    dmg += 2;
  }
  if (kind === "rider" && has(sim2, p, "lances")) {
    hp += 40;
    dmg += 2;
  }
  if (kind === "fisher" && has(sim2, p, "nets")) carry += 8;
  if (sim2.style[p] === STYLE.horse && (kind === "villager" || kind === "rider")) speed *= 1.12;
  if (base.naval && has(sim2, p, "hulls")) hp = Math.round(hp * 1.3);
  if (SOLDIERS.includes(kind)) dmg *= 1 + (has(sim2, p, "blades") ? 0.2 : 0) + (has(sim2, p, "blades2") ? 0.2 : 0);
  if (WARSHIPS.includes(kind) && has(sim2, p, "fireshot")) dmg *= 1.3;
  return { hp, dmg, range, speed, carry };
}
function uid(sim2) {
  return sim2.nextId++;
}
var newId = uid;
function linkPartners(sim2) {
  for (const q of IDS) {
    const k = sim2.lead[q];
    if (k === q) continue;
    sim2.res[q] = sim2.res[k];
    sim2.tech[q] = sim2.tech[k];
    sim2.prices[q] = sim2.prices[k];
    sim2.market[q] = sim2.market[k];
    sim2.explored[q] = sim2.explored[k];
    sim2.visible[q] = sim2.visible[k];
    sim2.out[q] = sim2.out[k];
  }
}
var crew = (sim2, k) => IDS.filter((q) => sim2.lead[q] === k && q < sim2.count + sim2.partners);
function rebuild(sim2) {
  sim2.units = [];
  sim2.buildings = [];
  sim2.nodes = [];
  sim2.arrows = [];
  sim2.particles = [];
  sim2.floaters = [];
  sim2.winner = null;
  sim2.clock = 0;
  sim2.mapVer++;
  sim2.out = seats(() => false);
  sim2.tech = seats(() => []);
  sim2.anchor = seats(() => null);
  sim2.bad = seats(() => null);
  sim2.aiAttack = seats(() => false);
  sim2.aiRest = seats(() => 0);
  sim2.aiAcc = seats((p) => p * 0.23);
  sim2.allies = seats(() => 0);
  sim2.offers = seats(() => 0);
  sim2.offerAge = seats(() => 0);
  sim2.breaks = [];
  sim2.winners = 0;
  sim2.place = seats(() => null);
  sim2.hunt = seats(() => false);
  sim2.prices = seats(() => ({ food: BASE_PRICE, wood: BASE_PRICE, stone: BASE_PRICE }));
  sim2.market = seats(() => ({ food: MARKET_HOLD, wood: MARKET_HOLD, stone: MARKET_HOLD }));
  sim2.paidDay = 1;
  sim2.note = seats(() => ({ text: "", t: 0 }));
  sim2.shake = seats(() => 0);
  sim2.lastTap = seats(() => ({ id: 0, at: -9 }));
  sim2.stats = seats(freshStats);
  sim2.sel = seats(() => ({ units: [], building: null }));
  sim2.res = seats(() => ({ ...START_RES }));
  sim2.explored = seats(() => new Uint8Array(COLS * ROWS));
  sim2.visible = seats(() => new Uint8Array(COLS * ROWS));
  linkPartners(sim2);
  for (const s of nodeSpawns()) {
    sim2.nodes.push({ id: uid(sim2), kind: s.kind, x: s.x, y: s.y, amount: s.amount, farm: false, sea: !!s.sea, ...s.seam ? { seam: true } : {} });
  }
  for (const owner of IDS.slice(0, sim2.count)) {
    const tc = BASES[owner];
    const north = topHalf(owner);
    spawnBuilding(sim2, owner, "town", tc.x, tc.y, true);
    for (const dx of [-4, 5]) spawnBuilding(sim2, owner, "house", tc.x + dx, north ? tc.y : tc.y + 1, true);
    for (const [dx, dy] of [[0.5, 3.65], [1.5, 3.8], [2.5, 3.65]]) {
      spawnUnit(sim2, owner, "villager", tc.x + dx, north ? tc.y + dy : tc.y + 3 - dy);
    }
  }
  spawnWild(sim2);
  if (sim2.reveal > 0) {
    for (const p of IDS) sim2.explored[p].fill(1);
    for (const b of sim2.buildings) b.seen = (1 << MAX_SEATS) - 1;
  }
  sim2.needFocus = true;
  sim2.uiDirty = true;
}
var FOUNDATION = 0.08;
function spawnBuilding(sim2, owner, kind, tx, ty, done) {
  const spec = BUILDINGS[kind];
  const b = {
    id: uid(sim2),
    owner,
    kind,
    tx,
    ty,
    hp: maxHp(sim2, owner, kind) * (done ? 1 : FOUNDATION),
    progress: done ? 1 : FOUNDATION,
    queue: [],
    cd: 0,
    seen: 1 << owner,
    work: 0,
    research: null
  };
  sim2.mapVer++;
  sim2.buildings.push(b);
  if ((kind === "farm" || kind === "mine") && done) addFarmNode(sim2, b);
  return b;
}
function addFarmNode(sim2, b) {
  if (b.kind === "mine") {
    sim2.nodes.push({ id: uid(sim2), kind: b.ore ?? "stone", x: b.tx, y: b.ty, amount: 1e9, farm: true, sea: false, mine: true });
    return;
  }
  sim2.nodes.push({
    id: uid(sim2),
    kind: "food",
    x: b.tx,
    y: b.ty,
    amount: 1e9,
    farm: true,
    sea: false
  });
}
function spawnUnit(sim2, owner, kind, x, y) {
  const u = {
    id: uid(sim2),
    owner,
    kind,
    x,
    y,
    hp: unitStats(sim2, owner, kind).hp,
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
    stuck: 0
  };
  sim2.units.push(u);
  return u;
}
function begin(sim2, mode, count = 2, setup = {}) {
  sim2.count = Math.max(2, Math.min(MAX_SEATS, count));
  const partners = (setup.partners ?? []).slice(0, MAX_SEATS - sim2.count).map((k) => Math.max(0, Math.min(sim2.count - 1, k | 0)));
  sim2.partners = partners.length;
  sim2.lead = seats((p) => p < sim2.count ? p : partners[p - sim2.count] ?? p);
  sim2.flip = seats((p) => topHalf(sim2.lead[p]));
  sim2.reveal = Math.max(0, Math.min(2, setup.reveal ?? 0));
  sim2.ai = seats((p) => p < sim2.count && (setup.ai ? !!setup.ai[p] : mode === "solo" && p > 0));
  sim2.style = seats((p) => ((setup.styles?.[sim2.lead[p]] ?? sim2.lead[p]) % 4 + 4) % 4);
  sim2.level = Math.max(0, Math.min(2, setup.level ?? 1));
  rebuild(sim2);
  sim2.mode = mode;
  sim2.phase = "play";
  updateVision(sim2);
  sim2.uiDirty = true;
}
function togglePause(sim2) {
  if (sim2.phase === "play") sim2.phase = "pause";
  else if (sim2.phase === "pause") sim2.phase = "play";
  sim2.uiDirty = true;
}
function hallsOf(sim2, p) {
  const mine = sim2.buildings.filter((b) => b.owner === sim2.lead[p] && central(b.kind) && b.hp > 0 && b.progress >= 1);
  return [...mine.filter((b) => b.kind === "town"), ...mine.filter((b) => b.kind !== "town")];
}
function hallOf(sim2, p) {
  return hallsOf(sim2, p)[0];
}
function livingTown(sim2, p) {
  return sim2.buildings.some((b) => b.owner === sim2.lead[p] && central(b.kind) && b.hp > 0 && b.progress >= 1);
}
function popCap(sim2, p) {
  let n = 0;
  for (const b of sim2.buildings) if (b.owner === sim2.lead[p] && b.hp > 0 && b.progress >= 1) n += BUILDINGS[b.kind].pop;
  return n;
}
function armyCap(sim2, p) {
  let n = 0;
  for (const b of sim2.buildings) if (b.owner === sim2.lead[p] && b.hp > 0 && b.progress >= 1) n += BUILDINGS[b.kind].room ?? 0;
  return n;
}
function headcount(sim2, p, army) {
  let n = 0;
  for (const u of sim2.units) {
    if (u.owner !== sim2.lead[p] || u.hp <= 0) continue;
    if (soldier(u.kind) === army) n++;
    for (const c of u.cargo ?? []) if (soldier(c.kind) === army) n++;
    for (const c of u.crew ?? []) if (soldier(c.kind) === army) n++;
  }
  for (const b of sim2.buildings) if (b.owner === sim2.lead[p] && b.hp > 0) {
    for (const c of b.inside ?? []) if (soldier(c.kind) === army) n++;
  }
  for (const b of sim2.buildings) if (b.owner === sim2.lead[p] && b.hp > 0) {
    for (const q of b.queue) if (soldier(q.kind) === army) n++;
  }
  return n;
}
var popUsed = (sim2, p) => headcount(sim2, p, false);
var armyUsed = (sim2, p) => headcount(sim2, p, true);
function setNote(sim2, p, text) {
  for (const q of p < sim2.count ? crew(sim2, p) : [p]) sim2.note[q] = { text, t: 2.4 };
  sim2.uiDirty = true;
}
var gridCache = /* @__PURE__ */ new WeakMap();
var waterFor = null;
var water = new Uint8Array(0);
function waterMask() {
  if (waterFor !== GRID || water.length !== COLS * ROWS) {
    waterFor = GRID;
    water = new Uint8Array(COLS * ROWS);
    for (let i = 0; i < water.length; i++) {
      const c = tileChar(i % COLS, i / COLS | 0);
      water[i] = c === "~" || c === "F" ? 1 : 0;
    }
  }
  return water;
}
var groundFor = null;
var noWalk = new Uint8Array(0);
var spanable = new Uint8Array(0);
var pace = new Float64Array(0);
var high = new Uint8Array(0);
var tall = new Uint8Array(0);
var tallNear = new Uint8Array(0);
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
      const gr = GROUND[terrainAt(i % COLS, i / COLS | 0)];
      noWalk[i] = gr.walk ? 0 : 1;
      spanable[i] = gr.bridge ? 1 : 0;
      pace[i] = gr.walk ? gr.speed : 1;
      high[i] = gr.high ? 1 : 0;
      tall[i] = gr.tall ? 1 : 0;
      if (gr.tall) tallNear[((i / COLS | 0) >> 3) * Math.ceil(COLS / 8) + (i % COLS >> 3)] = 1;
    }
  }
  return noWalk;
}
function paceAt(sim2, x, y) {
  groundMasks();
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return 1;
  const i = ty * COLS + tx;
  return pace[i] !== 1 && occupancy(sim2).grid[i] === BRIDGE ? 1 : pace[i];
}
function onHigh(x, y) {
  groundMasks();
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS && !!high[ty * COLS + tx];
}
var FIELD = 20;
var BRIDGE = 21;
function occupancy(sim2) {
  let c = gridCache.get(sim2);
  if (c && c.ver === sim2.mapVer) return c;
  const grid = groundMasks().slice();
  for (const n of sim2.nodes) if (!n.farm && !n.sea && !n.meat && n.amount > 0) grid[n.y * COLS + n.x] = 1;
  for (const b of sim2.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    const v = spec.bridge ? b.progress >= 1 ? BRIDGE : 1 : b.kind === "gate" && b.progress >= 1 ? 2 + b.owner : b.kind === "farm" || b.progress <= FOUNDATION ? FIELD : 1;
    for (let y = b.ty; y < b.ty + spec.h; y++) grid.fill(v, y * COLS + b.tx, y * COLS + b.tx + spec.w);
    if (v === FIELD) {
      for (let y = b.ty; y < b.ty + spec.h; y++) for (let x = b.tx; x < b.tx + spec.w; x++) if (noWalk[y * COLS + x]) grid[y * COLS + x] = 1;
    }
  }
  c = { ver: sim2.mapVer, grid, regions: [null, null, null, null, null], sea: null };
  gridCache.set(sim2, c);
  return c;
}
function blockedCell(sim2, x, y, owner) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  const v = occupancy(sim2).grid[y * COLS + x];
  return v !== 0 && v !== FIELD && v !== BRIDGE && (v === 1 || owner === void 0 || !allied(sim2, owner, v - 2));
}
function takenCell(sim2, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
  return occupancy(sim2).grid[y * COLS + x] !== 0;
}
function distToRect(x, y, tx, ty, w, h) {
  const cx = Math.max(tx, Math.min(x, tx + w));
  const cy = Math.max(ty, Math.min(y, ty + h));
  return Math.hypot(x - cx, y - cy);
}
function label(open3) {
  const map = new Int16Array(COLS * ROWS);
  let count = 0;
  const visit = (n, q) => {
    if (map[n] || !open3(n)) return;
    map[n] = count;
    q.push(n);
  };
  for (let i = 0; i < map.length; i++) {
    if (!open3(i) || map[i]) continue;
    map[i] = ++count;
    const q = [i];
    while (q.length) {
      const at = q.pop();
      const x = at % COLS;
      if (x > 0) visit(at - 1, q);
      if (x < COLS - 1) visit(at + 1, q);
      if (at >= COLS) visit(at - COLS, q);
      if (at + COLS < map.length) visit(at + COLS, q);
    }
  }
  return map;
}
function regions(sim2, owner) {
  const c = occupancy(sim2);
  return c.regions[owner] ??= label((i) => {
    const v = c.grid[i];
    return v === 0 || v === FIELD || v === BRIDGE || v > 1 && v < FIELD && allied(sim2, owner, v - 2);
  });
}
function seaRegions(sim2) {
  const c = occupancy(sim2);
  return c.sea ??= label((i) => wet(i % COLS, i / COLS | 0));
}
var lands = null;
function landOf(x, y) {
  const mask = waterMask();
  if (!lands || lands.mask !== mask) lands = { mask, id: label((i) => !mask[i]) };
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? 0 : lands.id[ty * COLS + tx];
}
var seas = null;
function seaOf(x, y) {
  const mask = waterMask();
  if (!seas || seas.mask !== mask) seas = { mask, id: label((i) => !!mask[i]), shores: /* @__PURE__ */ new Map() };
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS ? 0 : seas.id[ty * COLS + tx];
}
function shoresOf(land) {
  seaOf(0, 0);
  const known = seas.shores.get(land);
  if (known) return known;
  const out = /* @__PURE__ */ new Set();
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      if (landOf(x, y) !== land) continue;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const w = seaOf(nx, ny);
        if (w && wet(nx, ny)) out.add(w);
      }
    }
  seas.shores.set(land, out);
  return out;
}
var reachFor = null;
var reachMap = new Uint8Array(0);
function shoreSteps() {
  groundMasks();
  const mask = spanable;
  if (reachFor === mask) return reachMap;
  reachFor = mask;
  reachMap = new Uint8Array(COLS * ROWS).fill(255);
  const q = [];
  for (let i = 0; i < mask.length; i++) if (!mask[i]) {
    reachMap[i] = 0;
    q.push(i);
  }
  for (let h = 0; h < q.length; h++) {
    const at = q[h];
    const x = at % COLS;
    const d = reachMap[at] + 1;
    for (const n of [x > 0 ? at - 1 : -1, x < COLS - 1 ? at + 1 : -1, at - COLS, at + COLS]) {
      if (n < 0 || n >= mask.length || reachMap[n] <= d) continue;
      reachMap[n] = Math.min(254, d);
      q.push(n);
    }
  }
  return reachMap;
}
function bridgeReason(sim2, p, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "Off the field";
  if (!spans(x, y)) return "A bridge goes over water or a gorge";
  if (sim2.buildings.some((b) => b.hp > 0 && x >= b.tx && y >= b.ty && x < b.tx + BUILDINGS[b.kind].w && y < b.ty + BUILDINGS[b.kind].h)) return "Blocked";
  if (shoreSteps()[y * COLS + x] > BRIDGE_REACH) return "Too far from the shore to bridge";
  for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
    if (!spans(nx, ny) && groundAt(nx, ny).walk) return null;
    if (sim2.buildings.some((b) => b.hp > 0 && b.kind === "bridge" && b.tx === nx && b.ty === ny && allied(sim2, p, b.owner))) return null;
  }
  return "A bridge must start from the shore";
}
function spans(x, y) {
  groundMasks();
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && !!spanable[y * COLS + x];
}
function wet(x, y) {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && !!waterMask()[y * COLS + x];
}
function solid(sim2, u, x, y) {
  if (u.onWall) return !wallTop(sim2, u.owner, x, y);
  return naval(u.kind) ? !wet(x, y) : blockedCell(sim2, x, y, u.owner);
}
var topCache = /* @__PURE__ */ new WeakMap();
function wallTop(sim2, owner, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return false;
  let c = topCache.get(sim2);
  if (!c || c.ver !== sim2.mapVer) {
    const cells = new Int16Array(COLS * ROWS);
    for (const b of sim2.buildings) {
      if (b.hp <= 0 || b.progress < 1 || b.kind !== "wall" && b.kind !== "gate") continue;
      const s = BUILDINGS[b.kind];
      for (let ty = b.ty; ty < b.ty + s.h; ty++) for (let tx = b.tx; tx < b.tx + s.w; tx++) cells[ty * COLS + tx] = b.owner + 1;
    }
    const towers = sim2.buildings.filter((b) => b.kind === "tower" && b.hp > 0 && b.progress >= 1);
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
    c = { ver: sim2.mapVer, cells };
    topCache.set(sim2, c);
  }
  const v = c.cells[y * COLS + x];
  return v > 0 && allied(sim2, owner, v - 1);
}
function topNear(sim2, owner, x, y) {
  let best = null;
  let bd = 2.6;
  for (let ty = Math.floor(y) - 2; ty <= Math.floor(y) + 2; ty++)
    for (let tx = Math.floor(x) - 2; tx <= Math.floor(x) + 2; tx++) {
      if (!wallTop(sim2, owner, tx, ty)) continue;
      const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (d < bd) {
        bd = d;
        best = { x: tx, y: ty };
      }
    }
  return best;
}
function climbDown(sim2, u, x, y) {
  const cx = Math.floor(u.x);
  const cy = Math.floor(u.y);
  let best = null;
  let bd = 1e9;
  for (let r = 1; r <= 3 && !best; r++)
    for (let ty = cy - r; ty <= cy + r; ty++)
      for (let tx = cx - r; tx <= cx + r; tx++) {
        if (wet(tx, ty) || blockedCell(sim2, tx, ty, u.owner)) continue;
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
function reaches(sim2, u, ux, uy, x, y) {
  if (!naval(u.kind)) return connected(sim2, ux, uy, x, y, u.owner);
  const map = seaRegions(sim2);
  const from = map[Math.floor(uy) * COLS + Math.floor(ux)];
  return !!from && x >= 0 && y >= 0 && x < COLS && y < ROWS && map[y * COLS + x] === from;
}
function seaSpot(sim2, u, x, y) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  if (reaches(sim2, u, u.x, u.y, fx, fy)) return { x, y };
  let best = null;
  let bd = 1e9;
  for (let r = 1; r <= 24 && r <= bd + 1; r++) {
    for (let ty = fy - r; ty <= fy + r; ty++) {
      for (let tx = fx - r; tx <= fx + r; tx++) {
        if (Math.max(Math.abs(tx - fx), Math.abs(ty - fy)) !== r || !reaches(sim2, u, u.x, u.y, tx, ty)) continue;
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
function mooring(sim2, u, ux, uy, tx, ty, w, h, anyPool = false) {
  let best = null;
  let bd = 1e9;
  for (let y = ty - 1; y <= ty + h; y++) {
    for (let x = tx - 1; x <= tx + w; x++) {
      if (x >= tx && x < tx + w && y >= ty && y < ty + h) continue;
      if (!wet(x, y) || !anyPool && !reaches(sim2, u, ux, uy, x, y)) continue;
      const d = (x + 0.5 - ux) ** 2 + (y + 0.5 - uy) ** 2;
      if (d < bd) {
        bd = d;
        best = { x: x + 0.5, y: y + 0.5 };
      }
    }
  }
  return best;
}
function firingSpot(sim2, u, tx, ty, w, h, range) {
  const pad = Math.ceil(range);
  let best = null;
  let bd = 1e9;
  for (let y = Math.floor(ty) - pad; y <= Math.ceil(ty + h) + pad; y++) {
    for (let x = Math.floor(tx) - pad; x <= Math.ceil(tx + w) + pad; x++) {
      if (distToRect(x + 0.5, y + 0.5, tx, ty, w, h) > range - 0.1) continue;
      const d = (x + 0.5 - u.x) ** 2 + (y + 0.5 - u.y) ** 2;
      if (d >= bd || solid(sim2, u, x, y) || !reaches(sim2, u, u.x, u.y, x, y)) continue;
      bd = d;
      best = { x: x + 0.5, y: y + 0.5 };
    }
  }
  return best;
}
function connected(sim2, ux, uy, x, y, owner) {
  const map = regions(sim2, owner);
  const from = map[Math.floor(uy) * COLS + Math.floor(ux)];
  return !from || map[y * COLS + x] === from;
}
function freeSpot(sim2, x, y, owner) {
  if (!blockedCell(sim2, Math.floor(x), Math.floor(y), owner)) return { x, y };
  let best = { x, y };
  let bd = 1e9;
  for (let r = 1; r <= 5 && bd === 1e9; r++) {
    for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r; ty++) {
      for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r; tx++) {
        if (blockedCell(sim2, tx, ty, owner)) continue;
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
function clearFoot(sim2, b) {
  const { w, h } = BUILDINGS[b.kind];
  for (const u of sim2.units) {
    if (naval(u.kind)) continue;
    if (u.x < b.tx || u.y < b.ty || u.x >= b.tx + w || u.y >= b.ty + h) continue;
    const spot2 = freeSpot(sim2, u.x, u.y, u.owner);
    u.x = spot2.x;
    u.y = spot2.y;
    u.path = [];
    u.goalKey = "";
  }
}
function farmOwner(sim2, n) {
  return sim2.buildings.find((b) => (b.kind === "farm" || b.kind === "mine") && b.tx === n.x && b.ty === n.y)?.owner;
}
function mineRate(sim2, p, kind) {
  let k = GATHER[kind] * MINE_RATE;
  for (const t of MINE_TECHS) if (has(sim2, p, t)) k *= 1.4;
  return k;
}
function seamUnder(sim2, tx, ty, w = 2, h = 2) {
  return sim2.nodes.find((n) => n.seam && n.x >= tx && n.y >= ty && n.x < tx + w && n.y < ty + h);
}
function nextNode(sim2, u, kind) {
  let best = null;
  let bd = naval(u.kind) ? 24 : 9;
  for (const n of sim2.nodes) {
    if (n.kind !== kind || !n.farm && n.amount <= 0 || n.sea !== naval(u.kind)) continue;
    if (n.farm && farmOwner(sim2, n) !== u.owner) continue;
    const d = Math.hypot(n.x + 0.5 - u.x, n.y + 0.5 - u.y);
    if (d < bd && canReachNode(sim2, u, n)) {
      bd = d;
      best = n;
    }
  }
  return best;
}
function nearestStand(sim2, owner, ux, uy, tx, ty, w, h) {
  let best = null;
  let bd = 1e9;
  for (let y = ty - 1; y <= ty + h; y++) {
    for (let x = tx - 1; x <= tx + w; x++) {
      const inside = x >= tx && x < tx + w && y >= ty && y < ty + h;
      if (inside) continue;
      if (blockedCell(sim2, x, y, owner)) continue;
      if (!connected(sim2, ux, uy, x, y, owner)) continue;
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
var nodeCache = /* @__PURE__ */ new WeakMap();
function anyNode(sim2, id) {
  let c = nodeCache.get(sim2.nodes);
  if (!c || c.size !== sim2.nodes.length) {
    c = { size: sim2.nodes.length, map: new Map(sim2.nodes.map((n) => [n.id, n])) };
    nodeCache.set(sim2.nodes, c);
  }
  return c.map.get(id);
}
function unitById(sim2, id) {
  return sim2.units.find((u) => u.id === id && u.hp > 0);
}
function buildingById(sim2, id) {
  return sim2.buildings.find((b) => b.id === id && b.hp > 0);
}
function nodeById(sim2, id) {
  const n = anyNode(sim2, id);
  return n && (n.amount > 0 || n.farm) ? n : void 0;
}
function selectedUnits(sim2, p) {
  return sim2.sel[p].units.map((id) => unitById(sim2, id)).filter((u) => !!u);
}
function tryMove(sim2, u, dx, dy) {
  const nx = u.x + dx;
  const ny = u.y + dy;
  if (!solid(sim2, u, Math.floor(nx), Math.floor(ny))) {
    u.x = nx;
    u.y = ny;
    return true;
  }
  if (!solid(sim2, u, Math.floor(nx), Math.floor(u.y))) {
    u.x = nx;
    return true;
  }
  if (!solid(sim2, u, Math.floor(u.x), Math.floor(ny))) {
    u.y = ny;
    return true;
  }
  return false;
}
function moveToward(sim2, u, x, y, dt) {
  const spec = unitStats(sim2, u.owner, u.kind);
  const key = `${x.toFixed(1)},${y.toFixed(1)}`;
  u.repath = Math.max(0, u.repath - dt);
  const dist = Math.hypot(u.x - x, u.y - y);
  if (u.goalKey !== key && u.repath <= 0) {
    u.path = findPath((cx, cy) => solid(sim2, u, cx, cy), u.x, u.y, x, y, naval(u.kind) ? void 0 : (cx, cy) => 1 / Math.min(1, paceAt(sim2, cx, cy)));
    u.goalKey = key;
    u.repath = 0.45;
  }
  let tx = x;
  let ty = y;
  if (u.path.length) {
    const wp = u.path[0];
    if (Math.hypot(u.x - wp.x, u.y - wp.y) < 0.18) u.path.shift();
    if (u.path.length) {
      tx = u.path[0].x;
      ty = u.path[0].y;
    }
  }
  const dx = tx - u.x;
  const dy = ty - u.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.08) {
    if (dist < 0.28) return true;
    return dist < 0.45;
  }
  const step2 = Math.min(d, spec.speed * dt * (naval(u.kind) ? 1 : paceAt(sim2, u.x, u.y)));
  const ox = u.x;
  const oy = u.y;
  const moved = tryMove(sim2, u, dx / d * step2, dy / d * step2);
  const travel = Math.hypot(u.x - ox, u.y - oy);
  if (travel > 4e-3) {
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
function separate(sim2) {
  const list = sim2.units.filter((u) => u.hp > 0 && !u.aboard);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a.order.t === "move" || a.order.t !== "idle" && a.path.length > 0) continue;
    let px = 0;
    let py = 0;
    for (let j = 0; j < list.length; j++) {
      if (i === j) continue;
      const b = list[j];
      if (!!a.onWall !== !!b.onWall) continue;
      let dx = a.x - b.x;
      let dy = a.y - b.y;
      if (!dx && !dy) {
        const ang = (a.id - b.id) * 2.399963;
        dx = Math.cos(ang) * 0.01;
        dy = Math.sin(ang) * 0.01;
      }
      const d = Math.hypot(dx, dy);
      const room = naval(a.kind) && naval(b.kind) ? 0.85 : 0.46;
      if (d < room) {
        const push = (room - d) / room;
        px += dx / d * push;
        py += dy / d * push;
      }
    }
    if (px || py) tryMove(sim2, a, px * 0.08, py * 0.08);
  }
}
function ping(sim2, name2) {
  if (sim2.sfxCd > 0) return;
  sim2.fxQueue.push(name2);
  sim2.sfxCd = 0.07;
}
function burst(sim2, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 0.4 + Math.random() * 1.6;
    sim2.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.35 + Math.random() * 0.35,
      max: 0.7,
      color,
      size: 2 + Math.random() * 2
    });
  }
  if (sim2.particles.length > 180) sim2.particles.splice(0, sim2.particles.length - 180);
}
function floatText(sim2, x, y, text, color) {
  sim2.floaters.push({ x, y, text, life: 0.9, color });
  if (sim2.floaters.length > 48) sim2.floaters.splice(0, sim2.floaters.length - 48);
}
function destroyBuilding(sim2, b) {
  b.hp = 0;
  sim2.mapVer++;
  shelterFell(sim2, b);
  for (const q of b.queue) giveBack(sim2, b.owner, unitCost(sim2, b.owner, q.kind));
  b.queue = [];
  if (b.kind === "farm" || b.kind === "mine") {
    sim2.nodes = sim2.nodes.filter((n) => !(n.farm && n.x === b.tx && n.y === b.ty));
  }
  burst(sim2, b.tx + BUILDINGS[b.kind].w / 2, b.ty + BUILDINGS[b.kind].h / 2, "#c4a574", 16);
  if (BUILDINGS[b.kind].bridge) {
    for (const u of sim2.units) {
      if (u.hp <= 0 || naval(u.kind) || u.aboard || Math.floor(u.x) !== b.tx || Math.floor(u.y) !== b.ty) continue;
      let best = null;
      let bd = 1e9;
      for (let y = b.ty - 3; y <= b.ty + 3; y++)
        for (let x = b.tx - 3; x <= b.tx + 3; x++) {
          if (blockedCell(sim2, x, y, u.owner)) continue;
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
      } else hurtUnit(sim2, u, u.hp + 1);
    }
  }
  for (const u of sim2.units) {
    if (u.order.t === "build" && u.order.id === b.id) u.order = { t: "idle" };
    if (u.order.t === "attack" && u.order.kind === "building" && u.order.id === b.id) {
      u.order = u.order.after ?? (u.order.resume ? { t: "move", ...u.order.resume } : { t: "idle" });
      u.goalKey = "";
    }
  }
}
function hurtUnit(sim2, u, dmg, src, from) {
  if (src) u.hitBy = { ...src, at: sim2.clock };
  if (u.kind !== "ram" && SOLDIERS.includes(u.kind)) {
    if (has(sim2, u.owner, "armor")) dmg *= 0.8;
    if (has(sim2, u.owner, "armor2")) dmg *= 0.8;
  }
  u.hp -= dmg;
  u.flash = 0.16;
  floatText(sim2, u.x, u.y - 0.2, String(Math.round(dmg)), "#f0e2c4");
  ping(sim2, "hit");
  if (u.hp <= 0) {
    u.hp = 0;
    burst(sim2, u.x, u.y, SEATS[u.owner].main, 8);
    const gone = 1 + (u.cargo?.length ?? 0) + (u.crew?.length ?? 0);
    sim2.stats[u.owner].lost += gone;
    const by = from ?? (src?.kind === "unit" ? unitById(sim2, src.id)?.owner : src?.kind === "building" ? buildingById(sim2, src.id)?.owner : void 0);
    if (by !== void 0 && by !== u.owner) sim2.stats[by].killed += gone;
    if (u.cargo?.length) setNote(sim2, u.owner, `Your transport sank with ${u.cargo.length} aboard`);
    else if (u.crew?.length) setNote(sim2, u.owner, `Your ${UNITS[u.kind].name.toLowerCase()} sank with its crew of ${u.crew.length}`);
    u.cargo = void 0;
    u.crew = void 0;
    for (const o of sim2.units) {
      if (o.order.t === "attack" && o.order.kind === "unit" && o.order.id === u.id) {
        o.order = o.order.after ?? (o.order.resume ? { t: "move", ...o.order.resume } : { t: "idle" });
        o.goalKey = "";
      }
    }
  }
}
function hurtBuilding(sim2, b, dmg, from, src) {
  if (src) b.hitBy = { ...src, at: sim2.clock };
  b.hp -= dmg;
  floatText(sim2, b.tx + BUILDINGS[b.kind].w / 2, b.ty, String(Math.round(dmg)), "#e2b045");
  if (central(b.kind)) sim2.shake[b.owner] = Math.min(1, sim2.shake[b.owner] + 0.45);
  if (from !== b.owner) b.seen |= 1 << from;
  if (b.hp <= 0) {
    if (!BUILDINGS[b.kind].wall && b.progress >= 1) {
      sim2.stats[b.owner].fallen++;
      if (from !== b.owner) sim2.stats[from].razed++;
    }
    destroyBuilding(sim2, b);
  }
}
function launchArrow(sim2, owner, x, y, kind, id, dmg, ball = false, src) {
  let tx = x;
  let ty = y;
  if (kind === "unit" || kind === "animal") {
    const u = kind === "unit" ? unitById(sim2, id) : animalById(sim2, id);
    if (!u) return;
    tx = u.x;
    ty = u.y;
  } else {
    const b = buildingById(sim2, id);
    if (!b) return;
    tx = b.tx + BUILDINGS[b.kind].w / 2;
    ty = b.ty + BUILDINGS[b.kind].h / 2;
  }
  sim2.arrows.push({ x, y, tx, ty, owner, dmg, kind, id, ball, src });
}
function nearestEnemy(sim2, u, radius) {
  let best = null;
  let bd = Infinity;
  for (const o of sim2.units) {
    if (o.hp <= 0 || o.aboard || allied(sim2, u.owner, o.owner)) continue;
    if (o.onWall && !shoots(u.kind)) continue;
    const d = Math.hypot(o.x - u.x, o.y - u.y);
    if (d >= radius) continue;
    const score = d / vs(u.kind, o.kind);
    const inReach = d <= unitStats(sim2, u.owner, u.kind).range + 0.25;
    if (score < bd && (inReach || naval(o.kind) === naval(u.kind) && reaches(sim2, u, u.x, u.y, Math.floor(o.x), Math.floor(o.y)))) {
      bd = score;
      best = o;
    }
  }
  return best;
}
function answerable(sim2, u, hit) {
  const range = unitStats(sim2, u.owner, u.kind).range;
  if (hit.kind === "animal") {
    const a = animalById(sim2, hit.id);
    return a && !naval(u.kind) && Math.hypot(a.x - u.x, a.y - u.y) < 12 ? a : null;
  }
  if (hit.kind === "unit") {
    const o = unitById(sim2, hit.id);
    if (!o || o.hp <= 0 || o.aboard || allied(sim2, u.owner, o.owner)) return null;
    const d2 = Math.hypot(o.x - u.x, o.y - u.y);
    if (d2 <= range + 0.5) return o;
    if (naval(o.kind) !== naval(u.kind) || d2 > 14) return null;
    return reaches(sim2, u, u.x, u.y, Math.floor(o.x), Math.floor(o.y)) ? o : null;
  }
  const b = buildingById(sim2, hit.id);
  if (!b || b.hp <= 0 || allied(sim2, u.owner, b.owner)) return null;
  const s = BUILDINGS[b.kind];
  const d = distToRect(u.x, u.y, b.tx, b.ty, s.w, s.h);
  return d <= 14 && (!naval(u.kind) || d <= range + 1.5) ? b : null;
}
var SENTRY_REACH = 12;
function defend(sim2, u) {
  const home = u.post ?? { x: u.x, y: u.y };
  let best = null;
  let bd = SENTRY_REACH;
  const consider = (hit, d) => {
    if (!hit || sim2.clock - hit.at > 4 || d >= bd) return;
    const foe = answerable(sim2, u, hit);
    if (foe) {
      best = { kind: hit.kind, id: hit.id };
      bd = d;
    }
  };
  for (const b of sim2.buildings) {
    if (b.hp <= 0 || !allied(sim2, u.owner, b.owner) || !b.hitBy) continue;
    const s = BUILDINGS[b.kind];
    consider(b.hitBy, distToRect(home.x, home.y, b.tx, b.ty, s.w, s.h));
  }
  for (const o of sim2.units) {
    if (o === u || o.hp <= 0 || !o.hitBy || !allied(sim2, u.owner, o.owner)) continue;
    consider(o.hitBy, Math.hypot(o.x - home.x, o.y - home.y));
  }
  const go2 = best;
  if (go2) {
    u.order = { t: "attack", kind: go2.kind, id: go2.id, resume: { x: home.x, y: home.y, hunt: true } };
    u.path = [];
    u.goalKey = "";
  }
}
function toggleSentry(sim2, p) {
  const army = selectedUnits(sim2, p).filter((u) => fights(u.kind));
  if (!army.length) return;
  sim2.route ??= seats(() => null);
  if (army.every((u) => u.sentry)) {
    for (const u of army) {
      u.sentry = false;
      u.post = void 0;
      u.route = void 0;
    }
    sim2.route[p] = null;
    setNote(sim2, p, "Sentry duty is off");
  } else {
    setPlace(sim2, p, null);
    sim2.route[p] = [];
    setNote(sim2, p, "Tap the map to mark their route, then Done");
  }
  sim2.uiDirty = true;
}
var ROUTE_POINTS = 8;
function finishRoute(sim2, p, keep) {
  const marked = sim2.route?.[p];
  if (!marked) return;
  sim2.route[p] = null;
  sim2.uiDirty = true;
  if (!keep) return setNote(sim2, p, "No route marked");
  const army = selectedUnits(sim2, p).filter((u) => fights(u.kind));
  for (const u of army) {
    u.sentry = true;
    const points = marked.map((q) => u.onWall ? ((t) => t ? { x: t.x + 0.5, y: t.y + 0.5 } : null)(topNear(sim2, u.owner, q.x, q.y)) : naval(u.kind) ? seaSpot(sim2, u, q.x, q.y) : q).filter((q) => !!q);
    if (points.length) {
      u.route = [{ x: u.x, y: u.y }, ...points];
      u.leg = 1;
      u.back = false;
      u.post = points[0];
      u.order = { t: "idle" };
    } else {
      u.route = void 0;
      u.post = u.order.t === "move" ? { x: u.order.x, y: u.order.y } : { x: u.x, y: u.y };
    }
    u.path = [];
    u.goalKey = "";
  }
  setNote(sim2, p, marked.length ? `On sentry: walking a route of ${marked.length + 1} points` : "On sentry: guarding where they stand");
}
function walkRoute(sim2, u) {
  const route = u.route;
  let leg = Math.max(0, Math.min(u.leg ?? 1, route.length - 1));
  if (Math.hypot(u.x - route[leg].x, u.y - route[leg].y) < 0.9) {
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
  const at = route[leg];
  u.post = { x: at.x, y: at.y };
  u.order = u.onWall ? { t: "wall", x: at.x, y: at.y } : { t: "move", x: at.x, y: at.y, hunt: true };
  u.path = [];
  u.goalKey = "";
}
function breach(sim2, u, gx, gy) {
  let best = null;
  let bd = 1e9;
  for (const b of sim2.buildings) {
    if (b.hp <= 0 || allied(sim2, u.owner, b.owner)) continue;
    const spec = BUILDINGS[b.kind];
    const d = Math.hypot(b.tx + spec.w / 2 - u.x, b.ty + spec.h / 2 - u.y) + Math.hypot(b.tx + spec.w / 2 - gx, b.ty + spec.h / 2 - gy);
    if (d < bd && nearestStand(sim2, u.owner, u.x, u.y, b.tx, b.ty, spec.w, spec.h)) {
      bd = d;
      best = b;
    }
  }
  const before = u.order;
  u.order = best ? { t: "attack", kind: "building", id: best.id, resume: null, after: before.t === "attack" ? { ...before, after: void 0 } : before } : { t: "idle" };
  u.path = [];
  u.goalKey = "";
}
function nextSite(sim2, u) {
  let best = null;
  let bd = 16;
  for (const b of sim2.buildings) {
    if (b.owner !== u.owner || b.hp <= 0 || b.progress >= 1) continue;
    const spec = BUILDINGS[b.kind];
    const d = Math.hypot(b.tx + spec.w / 2 - u.x, b.ty + spec.h / 2 - u.y);
    if (d < bd && nearestStand(sim2, u.owner, u.x, u.y, b.tx, b.ty, spec.w, spec.h)) {
      bd = d;
      best = b;
    }
  }
  return best;
}
function standBy(sim2, u, tx, ty, w, h) {
  return naval(u.kind) ? mooring(sim2, u, u.x, u.y, tx, ty, w, h) : nearestStand(sim2, u.owner, u.x, u.y, tx, ty, w, h);
}
function dropSite(sim2, u) {
  let best = null;
  let bd = 1e9;
  for (const b of sim2.buildings) {
    const takes = naval(u.kind) ? b.kind === "dock" : central(b.kind) || b.kind === "store" || b.kind === "mine" && !!u.carryType && u.carryType === b.ore;
    if (b.owner !== u.owner || !takes || b.hp <= 0 || b.progress < 1) continue;
    const spec = BUILDINGS[b.kind];
    const d = distToRect(u.x, u.y, b.tx, b.ty, spec.w, spec.h);
    if (d < bd && standBy(sim2, u, b.tx, b.ty, spec.w, spec.h)) {
      bd = d;
      best = b;
    }
  }
  return best;
}
var shoots = (k) => k === "archer" || k === "galley" || k === "bombard";
var BOARD_REACH = 1.9;
function landing(sim2, boat, x, y, walker) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  let best = null;
  let bd = 1e9;
  const far = Math.max(COLS, ROWS);
  for (let r = 0; r <= far && r <= bd + 1.5; r++) {
    for (let ty = fy - r; ty <= fy + r; ty++) {
      for (let tx = fx - r; tx <= fx + r; tx += Math.abs(ty - fy) === r ? 1 : Math.max(1, 2 * r)) {
        if (wet(tx, ty) || blockedCell(sim2, tx, ty, boat.owner)) continue;
        const d = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
        if (d >= bd || walker && !connected(sim2, walker.x, walker.y, tx, ty, walker.owner)) continue;
        for (const [wx, wy] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
          if (!wet(wx, wy) || !reaches(sim2, boat, boat.x, boat.y, wx, wy)) continue;
          bd = d;
          best = { x: wx + 0.5, y: wy + 0.5, lx: tx + 0.5, ly: ty + 0.5 };
          break;
        }
      }
    }
  }
  return best;
}
function disembark(sim2, boat, x, y, crew2 = false) {
  const riders = (crew2 ? boat.crew : boat.cargo) ?? [];
  if (!riders.length) return;
  const open3 = [];
  for (let ty = Math.floor(boat.y) - 3; ty <= Math.floor(boat.y) + 3; ty++) {
    for (let tx = Math.floor(boat.x) - 3; tx <= Math.floor(boat.x) + 3; tx++) {
      if (wet(tx, ty) || blockedCell(sim2, tx, ty, boat.owner)) continue;
      if (Math.hypot(tx + 0.5 - boat.x, ty + 0.5 - boat.y) > 3) continue;
      open3.push({ x: tx + 0.5, y: ty + 0.5, d: Math.hypot(tx + 0.5 - x, ty + 0.5 - y) });
    }
  }
  if (!open3.length) {
    setNote(sim2, boat.owner, "No room to land here");
    return;
  }
  open3.sort((a, b) => a.d - b.d);
  const first = open3[0];
  const spots = open3.filter((s) => connected(sim2, first.x, first.y, Math.floor(s.x), Math.floor(s.y), boat.owner));
  riders.forEach((u, i) => {
    const at = spots[i % spots.length];
    u.aboard = false;
    u.x = at.x + (i >= spots.length ? 0.2 : 0);
    u.y = at.y;
    u.order = { t: "idle" };
    u.path = [];
    u.goalKey = "";
    sim2.units.push(u);
  });
  if (crew2) boat.crew = [];
  else boat.cargo = [];
  sim2.uiDirty = true;
}
function orderBoard(sim2, p, boat, riders) {
  let room = HOLD - loadOf(boat);
  const going = riders.filter((u) => !naval(u.kind) && (room -= berth(u.kind)) >= 0);
  const lead2 = going[0];
  if (!lead2) {
    setNote(sim2, p, "The transport is full");
    return;
  }
  const close = !!firingSpot(sim2, lead2, boat.x, boat.y, 0, 0, BOARD_REACH - 0.15);
  const mid = { x: (lead2.x + boat.x) / 2, y: (lead2.y + boat.y) / 2 };
  const meet = close ? null : landing(sim2, boat, mid.x, mid.y, lead2);
  if (!close && !meet) {
    setNote(sim2, p, "The transport cannot reach your shore");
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
  if (going.length < riders.length) setNote(sim2, p, `Room for ${going.length} of ${riders.length}`);
}
function orderUnload(sim2, p, boat, x, y) {
  const at = landing(sim2, boat, x, y);
  if (!at) {
    setNote(sim2, p, "No shore the ship can reach");
    return false;
  }
  boat.order = { t: "unload", x: at.x, y: at.y, lx: at.lx, ly: at.ly };
  boat.path = [];
  boat.goalKey = "";
  return true;
}
function unloadSelected(sim2, p) {
  for (const boat of selectedUnits(sim2, p)) if (boat.cargo?.length) orderUnload(sim2, p, boat, boat.x, boat.y);
  sim2.uiDirty = true;
}
function manned(u) {
  const c = CREW[u.kind];
  return !c || (u.crew?.length ?? 0) >= c.need;
}
function dockBy(sim2, ship) {
  let best = null;
  let bd = 6;
  for (const b of sim2.buildings) {
    if (b.kind !== "dock" || b.owner !== ship.owner || b.hp <= 0 || b.progress < 1) continue;
    const d = distToRect(ship.x, ship.y, b.tx, b.ty, BUILDINGS.dock.w, BUILDINGS.dock.h);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}
var CREW_REACH = 2.9;
function gangway(sim2, u, ship) {
  const near = firingSpot(sim2, u, ship.x, ship.y, 0, 0, CREW_REACH - 0.15);
  if (near) return { ...near, dock: null };
  const dock = dockBy(sim2, ship);
  const stand = dock && standBy(sim2, u, dock.tx, dock.ty, BUILDINGS.dock.w, BUILDINGS.dock.h);
  return stand ? { ...stand, dock } : null;
}
var crewComing = (sim2, ship) => sim2.units.filter((u) => u.order.t === "crew" && u.order.id === ship.id && u.hp > 0).length;
function crewWant(ship) {
  const c = CREW[ship.kind];
  const short = c.need - (ship.crew?.length ?? 0);
  const who = ship.kind === "fisher" ? short === 1 ? "a villager" : `${short} villagers` : `${short} soldier${short === 1 ? "" : "s"}`;
  return `Your ${UNITS[ship.kind].name.toLowerCase()} needs ${who} aboard to sail: pick ${ship.kind === "fisher" ? "Folk" : "Levies or Archers"} and tap it`;
}
function callCrew(sim2, ship, pull = false) {
  const c = CREW[ship.kind];
  if (!c || ship.hp <= 0) return 0;
  let want = c.need - (ship.crew?.length ?? 0) - crewComing(sim2, ship);
  if (want <= 0) return 0;
  const free = (u) => {
    if (u.owner !== ship.owner || u.hp <= 0 || u.aboard || u.onWall || !c.takes.includes(u.kind)) return false;
    if (u.order.t === "idle") return true;
    return pull && u.kind === "villager" && (u.order.t === "gather" || u.order.t === "drop");
  };
  const near = sim2.units.filter(free).map((u) => ({ u, d: Math.hypot(u.x - ship.x, u.y - ship.y) })).filter((q) => q.d < 40).sort((a, b) => a.d - b.d);
  let sent = 0;
  for (const { u } of near) {
    if (want <= 0) break;
    if (!gangway(sim2, u, ship)) continue;
    u.order = { t: "crew", id: ship.id };
    u.path = [];
    u.goalKey = "";
    u.stuck = 0;
    want--;
    sent++;
  }
  return sent;
}
function orderCrew(sim2, p, ship, people) {
  const c = CREW[ship.kind];
  const room = c.need - (ship.crew?.length ?? 0) - crewComing(sim2, ship);
  if (room <= 0) {
    setNote(sim2, p, "Its crew is on the way");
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
  setNote(sim2, p, `${going.length} going aboard`);
}
function findCrew(sim2, p) {
  let sent = 0;
  let short = 0;
  for (const ship of selectedUnits(sim2, p)) {
    if (manned(ship)) continue;
    sent += callCrew(sim2, ship, true);
    const c = CREW[ship.kind];
    if ((ship.crew?.length ?? 0) + crewComing(sim2, ship) < c.need) short++;
  }
  setNote(sim2, p, short ? sent ? `${sent} going aboard, but not enough free nearby` : "No one free nearby to crew it" : `${sent} going aboard`);
  sim2.uiDirty = true;
}
function crewAshore(sim2, p) {
  for (const ship of selectedUnits(sim2, p)) {
    if (!ship.crew?.length) continue;
    if (!manned(ship)) {
      disembark(sim2, ship, ship.x, ship.y, true);
      continue;
    }
    const at = landing(sim2, ship, ship.x, ship.y);
    if (!at) {
      setNote(sim2, p, "No shore the ship can reach");
      continue;
    }
    ship.order = { t: "unload", x: at.x, y: at.y, lx: at.lx, ly: at.ly, crew: true };
    ship.path = [];
    ship.goalKey = "";
  }
  sim2.uiDirty = true;
}
function shelters(b, u) {
  const s = SHELTER[b.kind];
  return !!s && b.owner === u.owner && b.hp > 0 && b.progress >= 1 && s.takes.includes(u.kind) && (b.inside?.length ?? 0) < s.room;
}
function shelterFor(sim2, u, reach = Infinity, not) {
  let best = null;
  let bd = reach;
  let spare = null;
  let sd = reach;
  for (const b of sim2.buildings) {
    if (b === not || !shelters(b, u)) continue;
    const s = BUILDINGS[b.kind];
    const d = distToRect(u.x, u.y, b.tx, b.ty, s.w, s.h);
    if (SHELTER[b.kind].last) {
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
function danger(sim2, owner, x, y, r) {
  for (const o of sim2.units) {
    if (o.hp <= 0 || !fights(o.kind) || allied(sim2, owner, o.owner)) continue;
    if (Math.abs(o.x - x) <= r && Math.abs(o.y - y) <= r && Math.hypot(o.x - x, o.y - y) <= r) return true;
  }
  return false;
}
var told = /* @__PURE__ */ new WeakMap();
function tell(sim2, p, key, text, every = 12) {
  const at = told.get(sim2) ?? {};
  told.set(sim2, at);
  if (sim2.clock - (at[`${p}${key}`] ?? -1e9) < every) return;
  at[`${p}${key}`] = sim2.clock;
  setNote(sim2, p, text);
}
function raiseAlarm(sim2, u, b) {
  if (!u.alarm) {
    u.fled = u.order.t === "shelter" ? u.fled : u.order;
    u.alarm = true;
  }
  u.order = { t: "shelter", id: b.id };
  u.path = [];
  u.goalKey = "";
}
function enter(sim2, u, b) {
  (b.inside ??= []).push(u);
  u.aboard = true;
  u.onWall = false;
  u.order = { t: "idle" };
  u.path = [];
  u.goalKey = "";
  b.calm = 0;
  if (sim2.sel[u.owner]?.units.includes(u.id)) sim2.sel[u.owner].units = sim2.sel[u.owner].units.filter((id) => id !== u.id);
  sim2.uiDirty = true;
}
function letOut(sim2, b, which = () => true, force = false) {
  const going = (b.inside ?? []).filter(which);
  if (!going.length) return [];
  const s = BUILDINGS[b.kind];
  const open3 = [];
  for (let r = 1; r <= 4 && open3.length < going.length; r++) {
    for (let ty = b.ty - r; ty < b.ty + s.h + r; ty++) {
      for (let tx = b.tx - r; tx < b.tx + s.w + r; tx++) {
        const ring = Math.max(b.tx - tx, tx - (b.tx + s.w - 1), b.ty - ty, ty - (b.ty + s.h - 1));
        if (ring !== r || wet(tx, ty) || blockedCell(sim2, tx, ty, b.owner)) continue;
        open3.push({ x: tx + 0.5, y: ty + 0.5 });
      }
    }
  }
  if (!open3.length && !force) return [];
  going.forEach((u, i) => {
    const at = open3.length ? open3[i % open3.length] : { x: b.tx + s.w / 2, y: b.ty + s.h / 2 };
    u.aboard = false;
    u.x = at.x + (i >= open3.length ? 0.15 * (i % 3) : 0);
    u.y = at.y;
    u.order = u.alarm && u.fled ? u.fled : { t: "idle" };
    u.alarm = false;
    u.held = false;
    u.fled = void 0;
    u.path = [];
    u.goalKey = "";
    sim2.units.push(u);
  });
  b.inside = (b.inside ?? []).filter((u) => !going.includes(u));
  sim2.uiDirty = true;
  return going;
}
function shelterFell(sim2, b) {
  if (!b.inside?.length) return;
  const out = letOut(sim2, b, () => true, true);
  let ran = false;
  for (const u of out) {
    if (u.kind !== "villager" || !danger(sim2, u.owner, u.x, u.y, 10)) continue;
    const next = shelterFor(sim2, u, Infinity, b);
    if (next) {
      raiseAlarm(sim2, u, next);
      ran = true;
    }
  }
  setNote(sim2, b.owner, `Your ${BUILDINGS[b.kind].name.toLowerCase()} has fallen: ${ran ? "those inside run for the next shelter" : "those inside are out"}`);
}
function takeShelter(sim2, p) {
  const who = selectedUnits(sim2, p).filter((u) => !naval(u.kind));
  let sent = 0;
  for (const u of who) {
    const b = shelterFor(sim2, u);
    if (!b) continue;
    if (u.kind === "villager") {
      raiseAlarm(sim2, u, b);
      u.held = true;
    } else {
      u.order = { t: "shelter", id: b.id };
      u.path = [];
      u.goalKey = "";
    }
    sent++;
  }
  setNote(sim2, p, sent ? sent < who.length ? "Not all of them have a shelter with room" : "Into shelter: Let out sends them back" : "No shelter with room for them");
  sim2.uiDirty = true;
}
function ringBell(sim2, p) {
  const b = sim2.sel[p].building !== null ? buildingById(sim2, sim2.sel[p].building) : void 0;
  if (!b || b.owner !== sim2.lead[p] || !central(b.kind) || b.progress < 1) return;
  const s = BUILDINGS[b.kind];
  let sent = 0;
  for (const u of sim2.units) {
    if (u.owner !== b.owner || u.kind !== "villager" || u.hp <= 0 || u.aboard || u.order.t === "shelter") continue;
    if (distToRect(u.x, u.y, b.tx, b.ty, s.w, s.h) > 22) continue;
    const to = shelterFor(sim2, u);
    if (to) {
      raiseAlarm(sim2, u, to);
      u.held = true;
      sent++;
    }
  }
  ping(sim2, "raise");
  setNote(sim2, p, sent ? `The bell rings: ${sent} Folk run for shelter. Let out sends them back` : "No Folk near to call in");
  sim2.uiDirty = true;
}
function letOutAll(sim2, p) {
  const b = sim2.sel[p].building !== null ? buildingById(sim2, sim2.sel[p].building) : void 0;
  if (!b || b.owner !== sim2.lead[p] || !b.inside?.length) return;
  const out = letOut(sim2, b);
  setNote(sim2, p, out.length ? `${out.length} come out` : "No room outside to come out");
}
function stepUnit(sim2, u, dt) {
  if (u.hp <= 0) return;
  u.cd = Math.max(0, u.cd - dt);
  u.flash = Math.max(0, u.flash - dt);
  const spec = { ...unitStats(sim2, u.owner, u.kind), cd: UNITS[u.kind].cd, siege: UNITS[u.kind].siege };
  const ship = naval(u.kind);
  if (ship && !manned(u)) {
    u.path = [];
    return;
  }
  if (shoots(u.kind) && !ship && onHigh(u.x, u.y)) spec.range += 1;
  if (u.onWall) {
    spec.range += 1;
    if (!wallTop(sim2, u.owner, Math.floor(u.x), Math.floor(u.y))) {
      u.onWall = false;
      hurtUnit(sim2, u, 10);
      if (u.hp <= 0) return;
    } else {
      const o = u.order;
      if (o.t === "move") {
        if (wallTop(sim2, u.owner, Math.floor(o.x), Math.floor(o.y))) u.order = { t: "wall", x: o.x, y: o.y };
        else climbDown(sim2, u, o.x, o.y);
      } else if (o.t !== "idle" && o.t !== "wall" && o.t !== "attack") climbDown(sim2, u, u.x, u.y);
    }
  }
  if (u.hitBy && u.hitBy.at !== u.answered) {
    const hit = u.hitBy;
    u.answered = hit.at;
    const o = u.order;
    const folkVsBeast = hit.kind === "animal" && u.kind === "villager" && o.t !== "board" && !(o.t === "attack" && o.kind === "animal");
    if (sim2.clock - hit.at < 3 && (folkVsBeast || fights(u.kind) && (o.t === "idle" || o.t === "move" && o.hunt || o.t === "attack" && o.kind === "building" && hit.kind !== "building"))) {
      const foe = answerable(sim2, u, hit);
      if (foe) {
        const resume = folkVsBeast ? null : o.t === "move" ? { x: o.x, y: o.y, hunt: true } : o.t === "idle" ? { x: u.x, y: u.y, hunt: true } : null;
        u.order = { t: "attack", kind: hit.kind, id: hit.id, resume, after: o.t === "attack" || folkVsBeast && o.t !== "idle" ? o : void 0 };
        u.path = [];
        u.goalKey = "";
      }
    }
  }
  if (u.order.t === "idle" && fights(u.kind)) {
    const foe = nearestEnemy(sim2, u, ship ? spec.range + 0.2 : Math.max(3.3, spec.range + 0.6));
    if (foe) u.order = { t: "attack", kind: "unit", id: foe.id, resume: u.sentry ? { x: u.x, y: u.y, hunt: true } : null };
    const beast = foe || ship ? null : nearestBeast(sim2, u.x, u.y, Math.max(3.6, spec.range + 0.6));
    if (beast) u.order = { t: "attack", kind: "animal", id: beast.id, resume: { x: u.x, y: u.y, hunt: true } };
  }
  if (u.sentry && u.order.t === "idle" && fights(u.kind)) defend(sim2, u);
  if (u.sentry && u.route && u.route.length > 1 && u.order.t === "idle") walkRoute(sim2, u);
  if (u.order.t === "wall") {
    const o = u.order;
    if (u.kind !== "archer") {
      u.order = { t: "move", x: o.x, y: o.y, hunt: false };
      return;
    }
    if (!u.onWall) {
      const by = topNear(sim2, u.owner, u.x, u.y);
      const top = by && Math.hypot(u.x - by.x - 0.5, u.y - by.y - 0.5) < 1.3 ? by : topNear(sim2, u.owner, o.x, o.y);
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
      const stand = nearestStand(sim2, u.owner, u.x, u.y, top.x, top.y, 1, 1);
      if (stand) moveToward(sim2, u, stand.x, stand.y, dt);
      else u.order = { t: "idle" };
      return;
    }
    const foe = nearestEnemy(sim2, u, spec.range + 0.2);
    if (foe) {
      u.order = { t: "attack", kind: "unit", id: foe.id, resume: { x: o.x, y: o.y, hunt: true } };
      return;
    }
    if (moveToward(sim2, u, o.x, o.y, dt) || !u.path.length && Math.hypot(u.x - o.x, u.y - o.y) > 1.5 && u.repath > 0.3) u.order = { t: "idle" };
    return;
  }
  if (u.order.t === "move" && u.order.hunt && fights(u.kind)) {
    const foe = nearestEnemy(sim2, u, 4.4);
    const beast = foe || ship ? null : nearestBeast(sim2, u.x, u.y, 4.4);
    if (foe) {
      u.order = { t: "attack", kind: "unit", id: foe.id, resume: { x: u.order.x, y: u.order.y, hunt: true } };
    } else if (beast) u.order = { t: "attack", kind: "animal", id: beast.id, resume: { x: u.order.x, y: u.order.y, hunt: true } };
  }
  if (u.order.t === "move" && u.order.hunt && u.kind !== "villager" && !unarmed(u.kind)) {
    const notice = ship ? spec.range : 3.5;
    const near = sim2.buildings.find((b) => !allied(sim2, u.owner, b.owner) && b.hp > 0 && !BUILDINGS[b.kind].wall && distToRect(u.x, u.y, b.tx, b.ty, BUILDINGS[b.kind].w, BUILDINGS[b.kind].h) < notice);
    if (near) u.order = { t: "attack", kind: "building", id: near.id, resume: { x: u.order.x, y: u.order.y, hunt: true } };
  }
  if (u.kind === "villager" && !u.alarm && u.order.t !== "shelter" && u.order.t !== "board" && !(u.order.t === "attack" && u.order.kind !== "animal") && (u.id + Math.round(sim2.clock * 30)) % 8 === 0 && danger(sim2, u.owner, u.x, u.y, 5)) {
    const b = shelterFor(sim2, u, 16);
    if (b) {
      raiseAlarm(sim2, u, b);
      tell(sim2, u.owner, "alarm", "Enemies near: Folk run for shelter");
    }
  }
  if (u.order.t === "shelter") {
    let b = buildingById(sim2, u.order.id);
    if (!b || !shelters(b, u)) {
      b = shelterFor(sim2, u, u.alarm ? 24 : Infinity, b) ?? void 0;
      if (b) u.order = { t: "shelter", id: b.id };
      else {
        u.order = u.alarm && u.fled ? u.fled : { t: "idle" };
        u.alarm = false;
        u.fled = void 0;
      }
      return;
    }
    const sb = BUILDINGS[b.kind];
    if (distToRect(u.x, u.y, b.tx, b.ty, sb.w, sb.h) < REACH + 0.15) return enter(sim2, u, b);
    const stand = nearestStand(sim2, u.owner, u.x, u.y, b.tx, b.ty, sb.w, sb.h);
    if (stand) moveToward(sim2, u, stand.x, stand.y, dt);
    else u.order = { t: "idle" };
    return;
  }
  if (u.order.t === "gather") {
    const id = u.order.node;
    const n = nodeById(sim2, id);
    if (!n) {
      const spent = anyNode(sim2, id);
      const next = spent ? nextNode(sim2, u, spent.kind) : null;
      u.order = next ? { t: "gather", node: next.id } : u.carry > 0 ? { t: "drop", node: id } : { t: "idle" };
      return;
    }
    if (n.farm && farmOwner(sim2, n) !== u.owner) {
      u.order = u.carry > 0 ? { t: "drop", node: id } : { t: "idle" };
      return;
    }
    const near = n.farm ? distToRect(u.x, u.y, n.x, n.y, 2, 2) < REACH : distToRect(u.x, u.y, n.x, n.y, 1, 1) < REACH;
    if (near) {
      u.path = [];
      if (u.carryType !== n.kind) u.carry = 0;
      const rate = (n.sea ? FISH_RATE * (has(sim2, u.owner, "nets") ? 1.4 : 1) : (n.mine ? mineRate(sim2, u.owner, n.kind === "gold" ? "gold" : "stone") : n.farm ? FARM_RATE * cropYield(sim2.clock) : GATHER[n.kind] * (n.meat ? 1.3 : 1)) * (has(sim2, u.owner, "tools") ? 1.3 : 1)) * workBonus(sim2, u.owner, n);
      const space = Math.max(0, spec.carry - u.carry);
      let got = Math.min(space, rate * dt);
      if (!n.farm) got = Math.min(got, n.amount);
      if (!n.farm) n.amount = Math.max(0, n.amount - got);
      u.carry += got;
      u.carryType = n.kind === "food" ? "food" : n.kind;
      if (n.kind === "wood") u.fx = n.x + 0.5 - u.x;
      if (u.carry >= spec.carry - 0.01) u.order = { t: "drop", node: n.id };
      if (!n.farm && n.amount <= 0) {
        sim2.mapVer++;
        n.grew = sim2.clock;
        burst(sim2, n.x + 0.5, n.y + 0.5, "#6b8f4e", 6);
        if (u.carry > 0) u.order = { t: "drop", node: n.id };
        else u.order = { t: "idle" };
      }
    } else {
      const stand = n.sea ? reaches(sim2, u, u.x, u.y, n.x, n.y) ? { x: n.x + 0.5, y: n.y + 0.5 } : null : nearestStand(sim2, u.owner, u.x, u.y, n.x, n.y, n.farm ? 2 : 1, n.farm ? 2 : 1);
      if (stand) moveToward(sim2, u, stand.x, stand.y, dt);
      else {
        const other = nextNode(sim2, u, n.kind);
        u.order = other && other.id !== n.id ? { t: "gather", node: other.id } : { t: "idle" };
      }
    }
    return;
  }
  if (u.order.t === "drop") {
    const hall = dropSite(sim2, u);
    if (!hall) {
      u.order = { t: "idle" };
      return;
    }
    const size = BUILDINGS[hall.kind];
    if (distToRect(u.x, u.y, hall.tx, hall.ty, size.w, size.h) < (ship ? 1.2 : REACH)) {
      if (u.carryType && u.carry > 0) {
        const load2 = Math.round(u.carry);
        const amt = Math.min(load2, roomFor(sim2, u.owner, u.carryType));
        if (amt > 0) {
          sim2.res[u.owner][u.carryType] += amt;
          sim2.stats[u.owner].gathered[u.carryType] += amt;
          floatText(sim2, u.x, u.y, `+${amt}`, "#e2b045");
          ping(sim2, "coin");
        }
        if (load2 > amt) {
          u.carry = load2 - amt;
          fullNote(sim2, u.owner, u.carryType, u.x, u.y);
          return;
        }
      }
      u.carry = 0;
      const backId = u.order.node;
      const spent = anyNode(sim2, backId);
      const back = nodeById(sim2, backId) ?? (spent ? nextNode(sim2, u, spent.kind) : null);
      u.order = back ? { t: "gather", node: back.id } : { t: "idle" };
    } else {
      const stand = standBy(sim2, u, hall.tx, hall.ty, size.w, size.h);
      if (stand) moveToward(sim2, u, stand.x, stand.y, dt);
    }
    return;
  }
  if (u.order.t === "crew") {
    const boat = unitById(sim2, u.order.id);
    const c = boat ? CREW[boat.kind] : void 0;
    if (!boat || !c || boat.owner !== u.owner || boat.hp <= 0 || !c.takes.includes(u.kind) || (boat.crew?.length ?? 0) >= c.need) {
      u.order = { t: "idle" };
      return;
    }
    const dock = dockBy(sim2, boat);
    if (Math.hypot(boat.x - u.x, boat.y - u.y) <= CREW_REACH || dock && distToRect(u.x, u.y, dock.tx, dock.ty, BUILDINGS.dock.w, BUILDINGS.dock.h) < 1.2) {
      (boat.crew ??= []).push(u);
      u.order = { t: "idle" };
      u.path = [];
      u.goalKey = "";
      u.aboard = true;
      if (manned(boat)) burst(sim2, boat.x, boat.y, "#9fd8ff", 5);
      sim2.uiDirty = true;
      return;
    }
    const near = gangway(sim2, u, boat);
    if (!near || u.stuck > 3) {
      tell(sim2, u.owner, "nocrew", `They cannot reach the ${UNITS[boat.kind].name.toLowerCase()} from here`, 6);
      u.order = { t: "idle" };
      return;
    }
    moveToward(sim2, u, near.x, near.y, dt);
    return;
  }
  if (u.order.t === "board") {
    const boat = unitById(sim2, u.order.id);
    if (!boat || boat.owner !== u.owner || loadOf(boat) + berth(u.kind) > HOLD) {
      if (boat) setNote(sim2, u.owner, "The transport is full");
      u.order = { t: "idle" };
      return;
    }
    if (Math.hypot(boat.x - u.x, boat.y - u.y) <= BOARD_REACH) {
      (boat.cargo ??= []).push(u);
      u.order = { t: "idle" };
      u.path = [];
      u.goalKey = "";
      u.aboard = true;
      sim2.uiDirty = true;
      return;
    }
    const near = firingSpot(sim2, u, boat.x, boat.y, 0, 0, BOARD_REACH - 0.15);
    moveToward(sim2, u, near?.x ?? u.order.x, near?.y ?? u.order.y, dt);
    return;
  }
  if (u.order.t === "unload") {
    const there = Math.hypot(u.x - u.order.x, u.y - u.order.y) < 0.4;
    if (there || moveToward(sim2, u, u.order.x, u.order.y, dt) || u.stuck > 0.4) {
      disembark(sim2, u, u.order.lx, u.order.ly, !!u.order.crew);
      u.order = { t: "idle" };
    }
    return;
  }
  if (u.order.t === "build") {
    const b = buildingById(sim2, u.order.id);
    if (!b || b.progress >= 1 && b.hp >= maxHp(sim2, b.owner, b.kind)) {
      if (b && b.progress >= 1) burst(sim2, u.x, u.y, "#e2b045", 4);
      const field = b?.kind === "farm" || b?.kind === "mine" ? sim2.nodes.find((n) => n.farm && n.x === b.tx && n.y === b.ty) : void 0;
      const site = nextSite(sim2, u);
      u.order = site ? { t: "build", id: site.id } : field ? { t: "gather", node: field.id } : { t: "idle" };
      return;
    }
    const specB = BUILDINGS[b.kind];
    if (distToRect(u.x, u.y, b.tx, b.ty, specB.w, specB.h) < REACH) {
      u.path = [];
      b.work += 1;
    } else {
      const stand = nearestStand(sim2, u.owner, u.x, u.y, b.tx, b.ty, specB.w, specB.h);
      if (stand) moveToward(sim2, u, stand.x, stand.y, dt);
      else {
        const site = nextSite(sim2, u);
        u.order = site && site.id !== b.id ? { t: "build", id: site.id } : { t: "idle" };
      }
    }
    return;
  }
  if (u.order.t === "attack") {
    const resume = u.order.resume;
    if (u.order.kind === "animal") {
      const target = animalById(sim2, u.order.id);
      if (!target || ship) {
        u.order = u.order.after ?? (resume ? { t: "move", ...resume } : { t: "idle" });
        return;
      }
      const folk = u.kind === "villager";
      const range = folk ? 2.8 : spec.range;
      const d = Math.hypot(target.x - u.x, target.y - u.y);
      u.fx = target.x - u.x;
      u.fy = target.y - u.y;
      if (d <= range + 0.25) {
        u.path = [];
        if (u.cd <= 0) {
          const dmg = folk ? 6 : spec.dmg;
          if (folk || shoots(u.kind)) launchArrow(sim2, u.owner, u.x, u.y, "animal", target.id, dmg, false, { kind: "unit", id: u.id });
          else hurtAnimal(sim2, target, dmg, u);
          u.cd = spec.cd;
        }
      } else if (d > 16 && !u.order.after) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
      } else moveToward(sim2, u, target.x, target.y, dt);
      return;
    }
    if (u.order.kind === "unit") {
      const target = unitById(sim2, u.order.id);
      if (!target) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
        return;
      }
      const d = Math.hypot(target.x - u.x, target.y - u.y);
      u.fx = target.x - u.x;
      u.fy = target.y - u.y;
      if (u.onWall && d > spec.range + 0.25) {
        u.order = resume ? { t: "move", ...resume } : { t: "idle" };
        return;
      }
      if (d <= spec.range + 0.25) {
        u.path = [];
        if (u.cd <= 0 && spec.dmg > 0) {
          const hit = spec.dmg * vs(u.kind, target.kind);
          if (shoots(u.kind)) launchArrow(sim2, u.owner, u.x, u.y, "unit", target.id, hit, u.kind === "bombard", { kind: "unit", id: u.id });
          else hurtUnit(sim2, target, hit, { kind: "unit", id: u.id }, u.owner);
          u.cd = spec.cd;
        }
      } else if (naval(target.kind) === ship && reaches(sim2, u, u.x, u.y, Math.floor(target.x), Math.floor(target.y))) {
        moveToward(sim2, u, target.x, target.y, dt);
      } else {
        const spot2 = ship || naval(target.kind) ? firingSpot(sim2, u, target.x, target.y, 0, 0, spec.range + 0.25) : null;
        if (spot2) moveToward(sim2, u, spot2.x, spot2.y, dt);
        else if (!ship && !naval(target.kind)) breach(sim2, u, target.x, target.y);
        else u.order = resume ? { t: "move", ...resume } : { t: "idle" };
      }
    } else {
      const target = buildingById(sim2, u.order.id);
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
          if (shoots(u.kind)) launchArrow(sim2, u.owner, u.x, u.y, "building", target.id, dmg, u.kind === "bombard", { kind: "unit", id: u.id });
          else hurtBuilding(sim2, target, dmg, u.owner, { kind: "unit", id: u.id });
          u.cd = spec.cd;
        }
      } else if (ship) {
        const spot2 = firingSpot(sim2, u, target.tx, target.ty, specB.w, specB.h, reach);
        if (spot2) moveToward(sim2, u, spot2.x, spot2.y, dt);
        else u.order = resume ? { t: "move", ...resume } : { t: "idle" };
      } else {
        const stand = nearestStand(sim2, u.owner, u.x, u.y, target.tx, target.ty, specB.w, specB.h);
        const spot2 = stand ?? (shoots(u.kind) ? firingSpot(sim2, u, target.tx, target.ty, specB.w, specB.h, reach) : null);
        if (spot2) moveToward(sim2, u, spot2.x, spot2.y, dt);
        else breach(sim2, u, target.tx + specB.w / 2, target.ty + specB.h / 2);
      }
    }
    return;
  }
  if (u.order.t === "move") {
    const goal = ship ? seaSpot(sim2, u, u.order.x, u.order.y) : freeSpot(sim2, u.order.x, u.order.y, u.owner);
    u.order.x = goal.x;
    u.order.y = goal.y;
    const arrived = moveToward(sim2, u, goal.x, goal.y, dt) || u.stuck > 0.4 && Math.hypot(u.x - goal.x, u.y - goal.y) < 1.2;
    if (arrived) u.order = { t: "idle" };
  }
}
function finishTech(sim2, p, tech) {
  const mine = [
    ...sim2.units.filter((u) => u.owner === sim2.lead[p]).flatMap((u) => [u, ...u.cargo ?? [], ...u.crew ?? []]),
    ...sim2.buildings.filter((b) => b.owner === sim2.lead[p]).flatMap((b) => b.inside ?? [])
  ];
  const before = mine.map((u) => unitStats(sim2, p, u.kind).hp);
  sim2.tech[p].push(tech);
  const st = sim2.stats[sim2.lead[p]];
  if (tech === "age2") st.ages[0] = sim2.clock;
  else if (tech === "age3") st.ages[1] = sim2.clock;
  else st.techs++;
  mine.forEach((u, i) => u.hp += unitStats(sim2, p, u.kind).hp - before[i]);
  setNote(sim2, p, tech === "age2" || tech === "age3" ? `You have reached the ${TECHS[tech].name}` : `${TECHS[tech].name} ready`);
  if (tech === "age2" || tech === "age3") {
    for (const other of IDS.slice(0, sim2.count)) if (other !== p) setNote(sim2, other, `${SEATS[p].name} reached the ${TECHS[tech].name}`);
  }
}
function mend(sim2, b, full, dt) {
  const n = Math.min(REPAIR_CREW, b.work);
  const heal = Math.min(full - b.hp, dt * REPAIR_RATE * (1 + (n - 1) * 0.5));
  const worth = b.kind === "town" ? HALL_WORTH : BUILDINGS[b.kind].cost;
  const res = sim2.res[b.owner];
  const bill = {};
  for (const k of Object.keys(worth)) bill[k] = (worth[k] ?? 0) * REPAIR_SHARE * heal / full;
  if (!canAfford(res, bill)) {
    if ((sim2.note[b.owner]?.t ?? 0) <= 0) setNote(sim2, b.owner, `Repairs need ${Object.keys(worth).join(" and ")}`);
    return;
  }
  pay(res, bill);
  b.hp = Math.min(full, b.hp + heal);
}
function stepBuildings(sim2, dt) {
  for (const b of sim2.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    const full = maxHp(sim2, b.owner, b.kind);
    if (b.progress >= 1 && b.work > 0 && b.hp < full) mend(sim2, b, full, dt);
    if (b.progress < 1 && b.work > 0) {
      const n = Math.min(4, b.work);
      const before = b.progress;
      b.progress = Math.min(1, b.progress + dt * n / spec.build);
      if (before <= FOUNDATION && b.progress > FOUNDATION) {
        sim2.mapVer++;
        clearFoot(sim2, b);
      }
      b.hp = Math.min(full, b.hp + (b.progress - before) * full);
      if (b.progress >= 1) {
        b.hp = full;
        if (spec.wall) sim2.stats[b.owner].walls++;
        else sim2.stats[b.owner].built++;
        if (b.kind === "farm" || b.kind === "mine") addFarmNode(sim2, b);
        if (b.kind === "gate" || spec.bridge) sim2.mapVer++;
        burst(sim2, b.tx + spec.w / 2, b.ty + spec.h / 2, "#e2b045", 10);
        ping(sim2, "raise");
      }
    }
    b.work = 0;
    if (b.progress < 1) continue;
    if (b.upgrade) {
      b.upgrade.left -= dt;
      if (b.upgrade.left <= 0 && b.kind === "store") {
        b.level = (b.level ?? 0) + 1;
        b.upgrade = null;
        burst(sim2, b.tx + 1, b.ty + 1, "#e2b045", 12);
        ping(sim2, "raise");
        setNote(sim2, b.owner, `A storehouse is now a ${storeName(b.level).toLowerCase()}: room for ${storeKeeps(b.level)} of each`);
        sim2.uiDirty = true;
      } else if (b.upgrade.left <= 0) {
        const gain = maxHp(sim2, b.owner, "manor") - maxHp(sim2, b.owner, b.kind);
        b.kind = "manor";
        b.hp += gain;
        b.upgrade = null;
        burst(sim2, b.tx + 1, b.ty + 1, "#e2b045", 12);
        ping(sim2, "raise");
        setNote(sim2, b.owner, "A cottage has become a manor");
        sim2.uiDirty = true;
      }
    }
    if (b.research) {
      b.research.left -= dt;
      if (b.research.left <= 0) {
        finishTech(sim2, b.owner, b.research.tech);
        b.research = null;
        ping(sim2, "raise");
      }
    }
    if (b.queue.length) {
      b.queue[0].left -= dt;
      if (b.queue[0].left <= 0) {
        const kind = b.queue[0].kind;
        b.queue.shift();
        const preferY = topHalf(b.owner) ? b.ty + spec.h + 0.2 : b.ty - 0.2;
        let made = null;
        if (naval(kind)) {
          const at = mooring(sim2, { owner: b.owner, kind }, b.tx + spec.w / 2, preferY, b.tx, b.ty, spec.w, spec.h, true);
          if (at) made = spawnUnit(sim2, b.owner, kind, at.x, at.y);
        } else {
          const spot2 = nearestStand(sim2, b.owner, b.tx + spec.w / 2, preferY, b.tx, b.ty, spec.w, spec.h);
          const sx = spot2?.x ?? b.tx + spec.w / 2;
          const sy = spot2?.y ?? preferY;
          made = spawnUnit(sim2, b.owner, kind, sx, sy);
          const toward = topHalf(b.owner) ? 1.4 : -1.4;
          made.order = { t: "move", x: sx, y: sy + toward, hunt: false };
        }
        if (made) {
          const st = sim2.stats[b.owner];
          if (kind === "villager") st.folk++;
          else if (naval(kind)) st.ships++;
          else st.soldiers++;
        }
        if (made && b.rally) sendToRally(sim2, made, b.rally);
        if (made && CREW[made.kind]) {
          callCrew(sim2, made, made.kind === "fisher");
          if (!crewComing(sim2, made)) tell(sim2, b.owner, `crew${made.kind}`, crewWant(made), 8);
        }
        if (made && sim2.ai[b.owner] && fights(made.kind)) {
          made.sentry = true;
          made.post = made.order.t === "move" ? { x: made.order.x, y: made.order.y } : { x: made.x, y: made.y };
        }
      }
    }
    if (b.inside?.some((u) => u.alarm && !u.held)) {
      if (danger(sim2, b.owner, b.tx + spec.w / 2, b.ty + spec.h / 2, 10)) b.calm = 0;
      else if ((b.calm = (b.calm ?? 0) + dt) > 5) {
        if (letOut(sim2, b, (u) => !!u.alarm && !u.held).length) tell(sim2, b.owner, "clear", "All clear: Folk go back to work", 6);
      }
    }
    if (spec.attack && b.cd > 0) b.cd -= dt;
    if (spec.attack && b.cd <= 0 && (b.kind !== "tower" || b.inside?.some((c) => c.kind === "archer"))) {
      const reach = spec.attack.range + (onHigh(b.tx + spec.w / 2, b.ty + spec.h / 2) ? 1 : 0);
      let best = null;
      for (const u of sim2.units) {
        if (u.hp <= 0 || u.aboard || allied(sim2, b.owner, u.owner)) continue;
        const d = Math.hypot(u.x - (b.tx + spec.w / 2), u.y - (b.ty + spec.h / 2));
        if (d <= reach && (!best || d < best.d)) best = { kind: "unit", id: u.id, d };
      }
      if (!best) {
        const beast = nearestBeast(sim2, b.tx + spec.w / 2, b.ty + spec.h / 2, reach);
        if (beast) best = { kind: "animal", id: beast.id, d: 0 };
      }
      if (!best && b.kind === "tower") {
        for (const o of sim2.buildings) {
          if (o.hp <= 0 || allied(sim2, b.owner, o.owner)) continue;
          const d = distToRect(b.tx + spec.w / 2, b.ty + spec.h / 2, o.tx, o.ty, BUILDINGS[o.kind].w, BUILDINGS[o.kind].h);
          if (d <= reach && (!best || d < best.d)) best = { kind: "building", id: o.id, d };
        }
      }
      if (best) {
        const aim = best.kind === "unit" ? unitById(sim2, best.id) : void 0;
        const wall = best.kind === "building" ? buildingById(sim2, best.id) : void 0;
        const hit = spec.attack.dmg * (aim ? vs(b.kind, aim.kind) : wall ? tough(b.kind, wall.kind) : 1);
        launchArrow(sim2, b.owner, b.tx + spec.w / 2, b.ty + spec.h / 2, best.kind, best.id, hit, false, { kind: "building", id: b.id });
        b.cd = spec.attack.cd;
        const crew2 = (b.inside ?? []).filter((c) => c.kind === "villager" || c.kind === "archer");
        if (crew2.length) {
          const cx = b.tx + spec.w / 2;
          const cy = b.ty + spec.h / 2;
          const foes = sim2.units.filter((o) => o.hp > 0 && !o.aboard && !allied(sim2, b.owner, o.owner) && Math.hypot(o.x - cx, o.y - cy) <= reach).sort((m, n) => Math.hypot(m.x - cx, m.y - cy) - Math.hypot(n.x - cx, n.y - cy)).slice(0, 4);
          crew2.forEach((c, i) => {
            const dmg = c.kind === "archer" ? unitStats(sim2, b.owner, "archer").dmg : FOLK_ARROW;
            const foe = foes.length ? foes[i % foes.length] : null;
            if (foe) launchArrow(sim2, b.owner, cx, cy, "unit", foe.id, dmg * vs(c.kind, foe.kind), false, { kind: "building", id: b.id });
            else launchArrow(sim2, b.owner, cx, cy, best.kind, best.id, dmg * (wall ? tough(c.kind, wall.kind) : 1), false, { kind: "building", id: b.id });
          });
        }
      }
    }
  }
}
function stepArrows(sim2, dt) {
  for (const a of sim2.arrows) {
    const speed = a.ball ? 6.5 : 9;
    if (a.kind === "unit" || a.kind === "animal") {
      const u = a.kind === "unit" ? unitById(sim2, a.id) : animalById(sim2, a.id);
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
        const u = unitById(sim2, a.id);
        if (u) hurtUnit(sim2, u, a.dmg, a.src, a.owner);
      } else if (a.kind === "animal") {
        const beast = animalById(sim2, a.id);
        const by = a.src?.kind === "unit" ? unitById(sim2, a.src.id) : void 0;
        if (beast) hurtAnimal(sim2, beast, a.dmg, by);
      } else {
        const b = buildingById(sim2, a.id);
        if (b) hurtBuilding(sim2, b, a.dmg, a.owner, a.src);
      }
      burst(sim2, a.tx, a.ty, a.ball ? "#ff9a3c" : "#f0e2c4", a.ball ? 10 : 4);
      a.dmg = -1;
    } else {
      a.x += dx / d * speed * dt;
      a.y += dy / d * speed * dt;
    }
  }
  sim2.arrows = sim2.arrows.filter((a) => a.dmg >= 0);
}
function canAlly(sim2, a, b) {
  if (a === b || sim2.out[a] || sim2.out[b] || a >= sim2.count || b >= sim2.count) return false;
  const left = IDS.slice(0, sim2.count).filter((p) => !sim2.out[p]);
  const joined = (x, y) => allied(sim2, x, y) || x === a && y === b || x === b && y === a;
  return [a, b].every((x) => left.some((y) => !joined(x, y)));
}
function setAlliance(sim2, a, b, on) {
  for (const [x, y] of [[a, b], [b, a]]) {
    sim2.allies[x] = on ? sim2.allies[x] | 1 << y : sim2.allies[x] & ~(1 << y);
    sim2.offers[x] &= ~(1 << y);
  }
  sim2.breaks = sim2.breaks.filter((k) => !(k.a === a && k.b === b || k.a === b && k.b === a));
  sim2.mapVer++;
  if (on) {
    const owner = (kind, id) => kind === "unit" ? unitById(sim2, id)?.owner : kind === "building" ? buildingById(sim2, id)?.owner : void 0;
    for (const u of sim2.units) {
      if (u.order.t !== "attack" || u.owner !== a && u.owner !== b) continue;
      const them = owner(u.order.kind, u.order.id);
      if (them !== void 0 && allied(sim2, u.owner, them)) {
        u.order = { t: "idle" };
        u.path = [];
      }
    }
    sim2.arrows = sim2.arrows.filter((x) => {
      const them = owner(x.kind, x.id);
      return them === void 0 || !allied(sim2, x.owner, them);
    });
  }
  for (const p of IDS.slice(0, sim2.count)) {
    const other = p === a ? b : p === b ? a : null;
    setNote(sim2, p, other === null ? `${SEATS[a].name} and ${SEATS[b].name} ${on ? "are now allies" : "are no longer allies"}` : on ? `You are allied with ${SEATS[other].name}` : `Your alliance with ${SEATS[other].name} is over`);
  }
  updateVision(sim2);
}
var WARNING = 10;
function diplomacy(sim2, p, other) {
  if (sim2.phase !== "play" || p === other || sim2.out[p] || sim2.out[other] || other >= sim2.count) return;
  if (allied(sim2, p, other)) {
    if (sim2.breaks.some((k) => k.a === p && k.b === other || k.a === other && k.b === p)) return;
    sim2.breaks.push({ a: p, b: other, t: WARNING });
    setNote(sim2, p, `Alliance with ${SEATS[other].name} ends in ${WARNING}s`);
    setNote(sim2, other, `${SEATS[p].name} is ending your alliance in ${WARNING}s`);
  } else if (!canAlly(sim2, p, other)) {
    setNote(sim2, p, "Someone must be left to fight");
  } else if (sim2.offers[other] & 1 << p) {
    setAlliance(sim2, p, other, true);
  } else if (sim2.offers[p] & 1 << other) {
    sim2.offers[p] &= ~(1 << other);
    setNote(sim2, p, "Request taken back");
  } else {
    sim2.offers[p] |= 1 << other;
    sim2.offerAge[p] = 0;
    setNote(sim2, p, `You asked ${SEATS[other].name} to be allies`);
    setNote(sim2, other, `${SEATS[p].name} wants to be allies`);
  }
  sim2.uiDirty = true;
}
function stepDiplomacy(sim2, dt) {
  for (const k of sim2.breaks) k.t -= dt;
  for (const k of sim2.breaks.filter((k2) => k2.t <= 0)) setAlliance(sim2, k.a, k.b, false);
  for (const p of IDS.slice(0, sim2.count)) {
    if (!sim2.offers[p]) continue;
    sim2.offerAge[p] += dt;
    if (sim2.offerAge[p] < 3) continue;
    for (const q of IDS.slice(0, sim2.count)) {
      if (!(sim2.offers[p] & 1 << q) || !sim2.ai[q]) continue;
      if (canAlly(sim2, p, q) && aiAnswer(sim2, q, p)) setAlliance(sim2, p, q, true);
      else {
        sim2.offers[p] &= ~(1 << q);
        setNote(sim2, p, `${SEATS[q].name} said no`);
      }
    }
  }
}
function checkWin(sim2) {
  const players = IDS.slice(0, sim2.count);
  const fallen = players.filter((p) => !sim2.out[p] && !livingTown(sim2, p));
  if (!fallen.length && !sim2.allies.some(Boolean)) return;
  for (const p of fallen) {
    sim2.out[p] = true;
    for (const q of crew(sim2, p)) {
      sim2.out[q] = true;
      sim2.place[q] = null;
      sim2.anchor[q] = null;
      sim2.sel[q] = { units: [], building: null };
    }
    for (const q of players) {
      sim2.allies[q] &= ~(1 << p);
      sim2.offers[q] &= ~(1 << p);
    }
    sim2.allies[p] = sim2.offers[p] = 0;
    sim2.breaks = sim2.breaks.filter((k) => k.a !== p && k.b !== p);
    for (const b of sim2.buildings) if (b.owner === sim2.lead[p] && b.hp > 0) destroyBuilding(sim2, b);
    for (const u of sim2.units) if (u.owner === sim2.lead[p]) u.hp = 0;
    for (const other of players) if (other !== p) setNote(sim2, other, `${SEATS[p].name} is out`);
  }
  if (fallen.length) {
    sim2.units = sim2.units.filter((u) => u.hp > 0);
    sim2.buildings = sim2.buildings.filter((b) => b.hp > 0);
    sim2.mapVer++;
    sim2.uiDirty = true;
  }
  const left = players.filter((p) => !sim2.out[p]);
  const oneSide = left.every((a) => left.every((b) => allied(sim2, a, b)));
  const peopleGone = players.some((p) => !sim2.ai[p]) && !left.some((p) => !sim2.ai[p]);
  if (!oneSide && !peopleGone) return;
  sim2.phase = "end";
  sim2.winner = left[0] ?? -1;
  sim2.winners = oneSide ? left.reduce((m, p) => m | 1 << p, 0) : 0;
  if (!oneSide) sim2.winner = -1;
  sim2.uiDirty = true;
}
function step(sim2, dt) {
  if (sim2.phase !== "play") return;
  sim2.clock += dt;
  for (const p of IDS) {
    sim2.shake[p] = Math.max(0, sim2.shake[p] - dt * 1.4);
    sim2.note[p].t = Math.max(0, sim2.note[p].t - dt);
  }
  sim2.sfxCd = Math.max(0, sim2.sfxCd - dt);
  for (const u of sim2.units.slice()) if (!u.aboard) stepUnit(sim2, u, dt);
  if (sim2.units.some((u) => u.aboard)) sim2.units = sim2.units.filter((u) => !u.aboard);
  separate(sim2);
  stepBuildings(sim2, dt);
  settlePrices(sim2, dt);
  const day = dayNumber(sim2.clock);
  if (day > (sim2.paidDay ?? 1)) {
    sim2.paidDay = day;
    payUpkeep(sim2);
  }
  stepArrows(sim2, dt);
  stepWild(sim2, dt);
  sim2.units = sim2.units.filter((u) => u.hp > 0);
  if (Math.floor(sim2.clock) !== Math.floor(sim2.clock - dt)) {
    const army = IDS.map(() => 0);
    for (const u of sim2.units) if (u.kind !== "villager" && !unarmed(u.kind)) army[u.owner]++;
    for (const p of IDS) sim2.stats[p].peak = Math.max(sim2.stats[p].peak, army[p]);
  }
  const standing = sim2.buildings.length;
  sim2.buildings = sim2.buildings.filter((b) => b.hp > 0);
  if (sim2.buildings.length !== standing) sim2.mapVer++;
  for (const p of IDS) {
    const bad = sim2.bad[p];
    if (bad && (bad.t -= dt) <= 0) sim2.bad[p] = null;
  }
  for (const p of sim2.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  sim2.particles = sim2.particles.filter((p) => p.life > 0);
  for (const f of sim2.floaters) {
    f.life -= dt;
    f.y -= dt * 0.35;
  }
  sim2.floaters = sim2.floaters.filter((f) => f.life > 0);
  sim2.visionAcc += dt;
  if (sim2.visionAcc > 0.25) {
    sim2.visionAcc = 0;
    updateVision(sim2);
  }
  for (const p of IDS.slice(0, sim2.count)) {
    if (!sim2.ai[p] || sim2.out[p]) continue;
    sim2.aiAcc[p] += dt;
    if (sim2.aiAcc[p] > LEVEL[sim2.level].think) {
      sim2.aiAcc[p] = 0;
      aiThink(sim2, p);
    }
  }
  stepDiplomacy(sim2, dt);
  checkWin(sim2);
  for (const p of IDS) {
    sim2.sel[p].units = sim2.sel[p].units.filter((id) => unitById(sim2, id));
    if (sim2.sel[p].building && !buildingById(sim2, sim2.sel[p].building)) sim2.sel[p].building = null;
  }
}
function updateVision(sim2) {
  if (sim2.reveal === 2) {
    for (const p of IDS) {
      sim2.visible[p].fill(1);
      sim2.explored[p].fill(1);
    }
    for (const b of sim2.buildings) b.seen = (1 << MAX_SEATS) - 1;
    return;
  }
  const night = 0.8 + 0.2 * daylight(sim2.clock);
  for (const p of IDS) sim2.visible[p].fill(0);
  const players = IDS.slice(0, sim2.count);
  const mark = (owner, x, y, r) => {
    for (const p of players) if (allied(sim2, p, owner)) markFor(p, x, y, r);
  };
  groundMasks();
  const BW = Math.ceil(COLS / 8);
  const hidden = (x, y, tx, ty) => {
    const ex = tx + 0.5;
    const ey = ty + 0.5;
    const n = Math.ceil(Math.hypot(ex - x, ey - y) * 2);
    const sx0 = Math.floor(x);
    const sy0 = Math.floor(y);
    for (let k = 1; k < n; k++) {
      const px = Math.floor(x + (ex - x) * k / n);
      const py = Math.floor(y + (ey - y) * k / n);
      if (px === tx && py === ty || px === sx0 && py === sy0) continue;
      if (tall[py * COLS + px]) return true;
    }
    return false;
  };
  const markFor = (p, x, y, r) => {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(x - r));
    const x1 = Math.min(COLS - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r));
    const y1 = Math.min(ROWS - 1, Math.ceil(y + r));
    let rocks = false;
    for (let by = y0 >> 3; by <= y1 >> 3 && !rocks; by++) for (let bx = x0 >> 3; bx <= x1 >> 3; bx++) if (tallNear[by * BW + bx]) rocks = true;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const dx = tx + 0.5 - x;
        const dy = ty + 0.5 - y;
        if (dx * dx + dy * dy <= r2 && !(rocks && hidden(x, y, tx, ty))) {
          const i = ty * COLS + tx;
          sim2.visible[p][i] = 1;
          sim2.explored[p][i] = 1;
        }
      }
    }
  };
  for (const u of sim2.units) {
    if (u.hp <= 0) continue;
    mark(u.owner, u.x, u.y, UNITS[u.kind].vision * (naval(u.kind) ? 1 : night) + (!naval(u.kind) && onHigh(u.x, u.y) ? 2 : 0));
  }
  for (const b of sim2.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    mark(b.owner, b.tx + spec.w / 2, b.ty + spec.h / 2, b.progress < 1 ? 1.5 : spec.vision + (onHigh(b.tx + spec.w / 2, b.ty + spec.h / 2) ? 2 : 0));
    for (const p of IDS.slice(0, sim2.count)) {
      let see = false;
      for (let y = b.ty; y < b.ty + spec.h && !see; y++) {
        for (let x = b.tx; x < b.tx + spec.w; x++) {
          if (sim2.visible[p][y * COLS + x]) see = true;
        }
      }
      if (see) b.seen |= 1 << p;
    }
  }
}
function canReachNode(sim2, u, n) {
  if (n.sea !== naval(u.kind)) return false;
  if (n.sea) return reaches(sim2, u, u.x, u.y, n.x, n.y);
  const size = n.farm ? 2 : 1;
  return !!nearestStand(sim2, u.owner, u.x, u.y, n.x, n.y, size, size);
}
function canSee(sim2, p, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
  return sim2.visible[p][ty * COLS + tx] === 1;
}
function formation(i, n, x, y, spread = 0.45) {
  if (n <= 1) return { x, y };
  const ang = i * 2.399963;
  const rad = spread * Math.ceil(Math.sqrt(i + 1));
  return { x: x + Math.cos(ang) * rad, y: y + Math.sin(ang) * rad };
}
function pick(sim2, wx, wy, reach = 0) {
  let unit = null;
  let ud = Math.max(0.72, reach);
  for (const u of sim2.units) {
    if (u.hp <= 0) continue;
    const d = Math.hypot(u.x - wx, u.y - wy);
    if (d < ud) {
      ud = d;
      unit = u;
    }
  }
  let building = null;
  let bd = Math.max(0.35, reach * 0.5);
  for (const b of sim2.buildings) {
    if (b.hp <= 0) continue;
    const spec = BUILDINGS[b.kind];
    const d = distToRect(wx, wy, b.tx, b.ty, spec.w, spec.h);
    if (d < bd) {
      bd = d;
      building = b;
    }
  }
  let animal = null;
  let ad = Math.max(0.7, reach);
  for (const a of sim2.animals) {
    const d = Math.hypot(a.x - wx, a.y - wy);
    if (a.hp > 0 && d < ad && d < ud) {
      ad = d;
      animal = a;
    }
  }
  let node = null;
  let nd = Math.max(0.8, reach);
  for (const n of sim2.nodes) {
    if (n.amount <= 0 && !n.farm) continue;
    const d = n.farm ? distToRect(wx, wy, n.x, n.y, 2, 2) : Math.hypot(n.x + 0.5 - wx, n.y + 0.5 - wy);
    if (d < nd) {
      nd = d;
      node = n;
    }
  }
  return { unit, building, node, animal, ud, nd, ad, bd };
}
var BEAST_NOTES = {
  deer: "Deer: send Folk to hunt it for food",
  rabbit: "Rabbit: a little food for Folk who catch it",
  boar: "Boar: it fights back. Send several Folk, or soldiers",
  wolf: "Wolf: dangerous to Folk. Send soldiers"
};
function pickSame(sim2, p, own) {
  const last2 = sim2.lastTap[p];
  const taps = last2.id === own.id && sim2.clock - last2.at < 0.45 ? (last2.n ?? 1) + 1 : 1;
  sim2.lastTap[p] = { id: own.id, at: sim2.clock, n: taps };
  if (taps === 1) return [own.id];
  const all = sim2.units.filter((u) => u.owner === sim2.lead[p] && u.hp > 0 && !u.aboard && u.kind === own.kind);
  const near = all.filter((u) => Math.hypot(u.x - own.x, u.y - own.y) <= NEAR_PICK);
  const name2 = UNITS[own.kind].name;
  if (taps === 2 && near.length < all.length) {
    setNote(sim2, p, `${near.length} ${name2} close by \xB7 tap once more for all ${all.length}`);
    return near.map((u) => u.id);
  }
  if (taps > 2 && all.length > near.length) setNote(sim2, p, `All ${all.length} ${name2}`);
  return all.map((u) => u.id);
}
function commandTap(sim2, p, wx, wy, mode = "tap", add = false, reach = 0, aim) {
  if (sim2.phase !== "play") return;
  if (sim2.place[p]) {
    if (mode === "order") setPlace(sim2, p, null);
    else placeAt(sim2, p, wx, wy);
    return;
  }
  const marking = sim2.route?.[p];
  if (marking) {
    if (mode === "order") return finishRoute(sim2, p, true);
    if (marking.length >= ROUTE_POINTS) return setNote(sim2, p, `A route has up to ${ROUTE_POINTS} points: Done`);
    marking.push({ x: wx, y: wy });
    setNote(sim2, p, `${marking.length} point${marking.length > 1 ? "s" : ""}: tap more, or Done`);
    sim2.uiDirty = true;
    return;
  }
  const hit = pick(sim2, wx, wy, Math.min(3, Math.max(0, reach)));
  const sel = selectedUnits(sim2, p);
  if (aim?.kind === "ground") {
    hit.unit = null;
    hit.animal = null;
  } else if (aim) {
    if (aim.kind !== "unit") hit.unit = null;
    else if (aim.id !== void 0) hit.unit = sim2.units.find((u) => u.id === aim.id && u.hp > 0) ?? hit.unit;
    if (aim.kind !== "building") hit.building = null;
    if (aim.kind !== "node") hit.node = null;
    if (aim.kind !== "animal") hit.animal = null;
  } else if (sel.length && hit.unit && hit.unit.owner === sim2.lead[p]) {
    const other = Math.min(hit.node ? hit.nd : 9, hit.animal ? hit.ad : 9, hit.building && hit.building.owner !== sim2.lead[p] ? hit.bd : 9);
    if (other < 9 && !(hit.ud < 0.35 && hit.ud < other)) hit.unit = null;
  }
  if (hit.unit && hit.unit.owner !== sim2.lead[p] && allied(sim2, p, hit.unit.owner)) hit.unit = null;
  if (hit.building && hit.building.owner !== sim2.lead[p] && allied(sim2, p, hit.building.owner)) hit.building = null;
  if (hit.unit && hit.unit.owner !== sim2.lead[p] && !canSee(sim2, p, hit.unit.x, hit.unit.y)) hit.unit = null;
  if (hit.building && hit.building.owner !== sim2.lead[p] && !(hit.building.seen & 1 << sim2.lead[p])) hit.building = null;
  if (hit.node?.farm && farmOwner(sim2, hit.node) !== p) hit.node = null;
  if (hit.animal && !canSee(sim2, p, hit.animal.x, hit.animal.y)) hit.animal = null;
  if (mode === "pick") {
    const own = hit.unit && hit.unit.owner === sim2.lead[p] ? hit.unit : null;
    if (own && add) {
      const ids = sim2.sel[p].units;
      sim2.sel[p] = { units: ids.includes(own.id) ? ids.filter((id) => id !== own.id) : [...ids, own.id], building: null };
    } else if (own) {
      sim2.sel[p] = { units: pickSame(sim2, p, own), building: null };
    } else if (hit.building && hit.building.owner === sim2.lead[p] && !add) sim2.sel[p] = { units: [], building: hit.building.id };
    else if (!add) sim2.sel[p] = { units: [], building: null };
    sim2.uiDirty = true;
    return;
  }
  const crewing = hit.unit && hit.unit.owner === sim2.lead[p] && CREW[hit.unit.kind] && !manned(hit.unit) ? sel.filter((u) => CREW[hit.unit.kind].takes.includes(u.kind)) : [];
  if (hit.unit && crewing.length) {
    orderCrew(sim2, p, hit.unit, crewing);
    sim2.uiDirty = true;
    return;
  }
  if (hit.unit && hit.unit.owner === sim2.lead[p] && CREW[hit.unit.kind] && !manned(hit.unit) && sel.some((u) => !naval(u.kind))) {
    setNote(sim2, p, `Only ${hit.unit.kind === "fisher" ? "Folk" : "Levies and Archers"} can crew a ${UNITS[hit.unit.kind].name.toLowerCase()}`);
    return;
  }
  if (mode === "order" && hit.unit && hit.unit.owner === sim2.lead[p] && !(hit.unit.kind === "transport" && sel.some((u) => !naval(u.kind)))) hit.unit = null;
  if (hit.unit && hit.unit.owner === sim2.lead[p] && hit.unit.kind === "transport" && sel.some((u) => !naval(u.kind))) {
    orderBoard(sim2, p, hit.unit, sel.filter((u) => !naval(u.kind)));
    sim2.uiDirty = true;
    return;
  }
  if (hit.unit && hit.unit.owner === sim2.lead[p]) {
    sim2.sel[p] = { units: pickSame(sim2, p, hit.unit), building: null };
    sim2.uiDirty = true;
    return;
  }
  const picked = sim2.sel[p].building !== null ? buildingById(sim2, sim2.sel[p].building) : void 0;
  const trainer = !sel.length && picked && picked.owner === sim2.lead[p] && picked.progress >= 1 && BUILDINGS[picked.kind].trains?.length ? picked : void 0;
  if (trainer && hit.building === trainer) {
    if (trainer.rally) {
      trainer.rally = null;
      setNote(sim2, p, "New units will wait by the building");
    }
    sim2.uiDirty = true;
    return;
  }
  if (trainer && hit.building?.owner === sim2.lead[p] && (hit.building.kind === "farm" || hit.building.kind === "mine") && central(trainer.kind)) {
    const field = sim2.nodes.find((n) => n.farm && n.x === hit.building.tx && n.y === hit.building.ty);
    if (field) return setRally(sim2, p, trainer, wx, wy, field);
  }
  if (trainer && !(hit.building && hit.building.owner === sim2.lead[p]) && !(hit.unit && hit.unit.owner === sim2.lead[p])) {
    const n = hit.node && !hit.node.farm ? hit.node : null;
    return setRally(sim2, p, trainer, wx, wy, n);
  }
  if (hit.animal && !hit.unit && !(hit.building && hit.building.owner === sim2.lead[p])) {
    const hunters = sel.filter((u) => !naval(u.kind) && u.kind !== "ram" && !unarmed(u.kind));
    if (!hunters.length) {
      setNote(sim2, p, BEAST_NOTES[hit.animal.kind]);
      return;
    }
    for (const u of hunters) {
      u.order = { t: "attack", kind: "animal", id: hit.animal.id, resume: null };
      u.path = [];
      u.goalKey = "";
    }
    sim2.uiDirty = true;
    return;
  }
  if (hit.building && hit.building.owner === sim2.lead[p]) {
    const folks = sel.filter((u) => u.kind === "villager");
    if (folks.length && (hit.building.progress < 1 || hit.building.hp < maxHp(sim2, p, hit.building.kind) - 0.5)) {
      for (const f of folks) {
        f.order = { t: "build", id: hit.building.id };
        f.path = [];
        f.goalKey = "";
      }
      sim2.uiDirty = true;
      return;
    }
    if (folks.length && (hit.building.kind === "farm" || hit.building.kind === "mine")) {
      const field = sim2.nodes.find((n) => n.farm && n.x === hit.building.tx && n.y === hit.building.ty);
      if (field) {
        orderGather(sim2, folks, field.id);
        sim2.uiDirty = true;
        return;
      }
    }
    const goers = SHELTER[hit.building.kind] && hit.building.progress >= 1 ? sel.filter((u) => u.kind !== "villager" && SHELTER[hit.building.kind].takes.includes(u.kind)) : [];
    if (goers.length) {
      const room = SHELTER[hit.building.kind].room - (hit.building.inside?.length ?? 0);
      for (const u of goers.slice(0, Math.max(0, room))) {
        u.order = { t: "shelter", id: hit.building.id };
        u.alarm = false;
        u.fled = void 0;
        u.path = [];
        u.goalKey = "";
      }
      const over = goers.slice(Math.max(0, room)).filter((u) => u.kind === "archer");
      if (over.length && hit.building.kind === "tower" && wallTop(sim2, sim2.lead[p], hit.building.tx, hit.building.ty)) {
        for (const u of over) {
          u.order = { t: "wall", x: hit.building.tx + 1, y: hit.building.ty + 1 };
          u.path = [];
          u.goalKey = "";
        }
        setNote(sim2, p, room > 0 ? `${room} into the tower, ${over.length} up on its top` : "The tower is full: up on its top");
        sim2.uiDirty = true;
        return;
      }
      setNote(sim2, p, room <= 0 ? `The ${BUILDINGS[hit.building.kind].name.toLowerCase()} is full` : goers.length > room ? `Room inside for ${room} more` : `Into the ${BUILDINGS[hit.building.kind].name.toLowerCase()}`);
      sim2.uiDirty = true;
      return;
    }
    if ((hit.building.kind === "wall" || hit.building.kind === "gate") && hit.building.progress >= 1 && sel.some((u) => u.kind === "archer")) {
      for (const u of sel.filter((v) => v.kind === "archer")) {
        u.order = { t: "wall", x: wx, y: wy };
        u.path = [];
        u.goalKey = "";
      }
      setNote(sim2, p, "Archers up onto the wall");
      sim2.uiDirty = true;
      return;
    }
    if (mode !== "order") {
      sim2.sel[p] = { units: [], building: hit.building.id };
      sim2.uiDirty = true;
      return;
    }
    hit.building = null;
  }
  if (!sel.length) {
    if (mode !== "order") sim2.sel[p] = { units: [], building: null };
    sim2.uiDirty = true;
    return;
  }
  if (hit.unit && hit.unit.owner !== sim2.lead[p]) {
    sel.forEach((u) => {
      u.order = u.kind === "ram" || unarmed(u.kind) ? { t: "move", x: wx, y: wy, hunt: false } : { t: "attack", kind: "unit", id: hit.unit.id, resume: null };
      u.path = [];
      u.goalKey = "";
    });
    sim2.uiDirty = true;
    return;
  }
  if (hit.building && hit.building.owner !== sim2.lead[p]) {
    for (const u of sel) {
      u.order = unarmed(u.kind) ? { t: "move", x: wx, y: wy, hunt: false } : { t: "attack", kind: "building", id: hit.building.id, resume: null };
      u.path = [];
      u.goalKey = "";
    }
    sim2.uiDirty = true;
    return;
  }
  const workers = hit.node ? sel.filter((u) => u.kind === (hit.node.sea ? "fisher" : "villager")) : [];
  if (hit.node && workers.length) {
    for (const f of workers) {
      f.order = { t: "gather", node: hit.node.id };
      f.path = [];
      f.goalKey = "";
    }
    sim2.uiDirty = true;
    return;
  }
  const carriers = sel.filter((u) => u.cargo?.length);
  if (carriers.length && !wet(Math.floor(wx), Math.floor(wy))) {
    for (const boat of carriers) orderUnload(sim2, p, boat, wx, wy);
    sim2.uiDirty = true;
    return;
  }
  const armed = (u) => u.kind !== "villager" && !unarmed(u.kind);
  const hunt = sim2.hunt[p] && sel.some(armed);
  const ships = sel.every((u) => naval(u.kind));
  sel.forEach((u, i) => {
    const spot2 = formation(i, sel.length, wx, wy, ships ? 0.8 : 0.45);
    u.order = { t: "move", x: spot2.x, y: spot2.y, hunt: hunt && armed(u) };
    if (u.sentry) u.post = { x: spot2.x, y: spot2.y };
    u.path = [];
    u.goalKey = "";
  });
  sim2.uiDirty = true;
}
function selectGroup(sim2, p, which) {
  const units = sim2.units.filter((u) => u.owner === sim2.lead[p] && u.hp > 0);
  const warships = units.filter((u) => WARSHIPS.includes(u.kind));
  const picked = which === "folk" ? units.filter((u) => u.kind === "villager") : which === "host" ? units.filter((u) => SOLDIERS.includes(u.kind)) : which === "fleet" ? nextFleet(sim2, p, [warships, units.filter((u) => u.kind === "transport"), units.filter((u) => u.kind === "fisher")]) : units.filter((u) => (u.kind === "villager" || u.kind === "fisher") && u.order.t === "idle");
  sim2.sel[p] = { units: picked.map((u) => u.id), building: null };
  if (!picked.length) setNote(sim2, p, which === "idle" ? "No idle workers" : "None in the field");
  sim2.uiDirty = true;
}
function nextFleet(sim2, p, groups) {
  const full = groups.filter((g) => g.length);
  const now = sim2.sel[p].units.join();
  const at = full.findIndex((g) => g.map((u) => u.id).join() === now);
  return full[(at + 1) % Math.max(1, full.length)] ?? [];
}
function toggleHunt(sim2, p) {
  sim2.hunt[p] = !sim2.hunt[p];
  sim2.uiDirty = true;
}
function setPlace(sim2, p, kind) {
  sim2.place[p] = kind;
  sim2.anchor[p] = null;
  sim2.uiDirty = true;
}
function rectGap(tx, ty, w, h, o) {
  const s = BUILDINGS[o.kind];
  const gx = Math.max(0, o.tx - (tx + w), tx - (o.tx + s.w));
  const gy = Math.max(0, o.ty - (ty + h), ty - (o.ty + s.h));
  return Math.hypot(gx, gy);
}
function placeReason(sim2, p, kind, tx, ty) {
  if (sim2.out[p]) return "Your Hall has fallen";
  const spec = BUILDINGS[kind];
  if (spec.age > ageOf(sim2, p)) return `Needs the ${AGES[spec.age]} age`;
  if (spec.need) {
    const ok = sim2.buildings.some((b) => b.owner === sim2.lead[p] && b.kind === spec.need && b.hp > 0 && b.progress >= 1);
    if (!ok) return `Raise a ${BUILDINGS[spec.need].name.toLowerCase()} first`;
  }
  if (!canAfford(sim2.res[p], spec.cost)) return "Need resources";
  if (spec.bridge) {
    const why = bridgeReason(sim2, p, tx, ty);
    if (why) return why;
    if (!sim2.ai[p] && !sim2.explored[p][ty * COLS + tx]) return "Explore there first";
    return null;
  }
  if (kind === "mine" && !seamUnder(sim2, tx, ty)) return "A mine goes on a gold vein or stone seam, at a mountain's foot";
  for (let y = ty; y < ty + spec.h; y++) {
    for (let x = tx; x < tx + spec.w; x++) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "Off the field";
      const gr = groundAt(x, y);
      if (!gr.walk && gr.bridge && terrainAt(x, y) === "water") return "Blocked ground";
      if (!gr.build) return `Can't build on ${gr.name}`;
      const chasm = groundMasks()[y * COLS + x] && !sim2.buildings.some((o) => o.hp > 0 && x >= o.tx && y >= o.ty && x < o.tx + BUILDINGS[o.kind].w && y < o.ty + BUILDINGS[o.kind].h);
      if (!chasm && takenCell(sim2, x, y) && !((kind === "gate" || kind === "tower") && ownWall(sim2, p, x, y))) return "Blocked ground";
    }
  }
  if (spec.shore && !mooring(sim2, { owner: sim2.lead[p], kind: "fisher" }, tx, ty, tx, ty, spec.w, spec.h, true)) return "A dock must touch water";
  if (!sim2.ai[p]) {
    for (let y = ty; y < ty + spec.h; y++) for (let x = tx; x < tx + spec.w; x++) if (!sim2.explored[p][y * COLS + x]) return "Explore there first";
  }
  let home = Infinity;
  for (const o of sim2.buildings) if (o.hp > 0 && o.progress >= 1 && central(o.kind) && allied(sim2, p, o.owner)) home = Math.min(home, rectGap(tx, ty, spec.w, spec.h, o));
  const rival = sim2.buildings.find((o) => {
    if (o.hp <= 0 || o.progress < 1 || !central(o.kind) || allied(sim2, p, o.owner)) return false;
    const gap = rectGap(tx, ty, spec.w, spec.h, o);
    return gap < NO_BUILD && gap < home;
  });
  if (rival) return `Too close to ${SEATS[rival.owner].name}'s ${BUILDINGS[rival.kind].name}`;
  if (kind === "town" && sim2.buildings.some((o) => o.hp > 0 && o.kind === "town" && rectGap(tx, ty, spec.w, spec.h, o) < HALL_GAP)) {
    return `Halls stand ${HALL_GAP} tiles apart`;
  }
  if (sim2.units.some((u) => !allied(sim2, p, u.owner) && u.hp > 0 && !naval(u.kind) && u.x >= tx && u.y >= ty && u.x < tx + spec.w && u.y < ty + spec.h)) {
    return "Someone is standing there";
  }
  for (let y = ty - 1; y <= ty + spec.h; y++) {
    for (let x = tx - 1; x <= tx + spec.w; x++) {
      const inside = x >= tx && x < tx + spec.w && y >= ty && y < ty + spec.h;
      if (!inside && !blockedCell(sim2, x, y, p)) return null;
    }
  }
  return "No room to stand";
}
function ownWall(sim2, p, x, y) {
  return sim2.buildings.find((b) => b.owner === sim2.lead[p] && (b.kind === "wall" || b.kind === "palisade") && b.hp > 0 && b.tx === x && b.ty === y);
}
function found(sim2, p, kind, tx, ty) {
  const spec = BUILDINGS[kind];
  const under = [];
  if (kind === "gate" || kind === "tower") {
    for (let y = ty; y < ty + spec.h; y++) for (let x = tx; x < tx + spec.w; x++) {
      const old = ownWall(sim2, p, x, y);
      if (old) under.push(old);
    }
  }
  for (const old of under) {
    destroyBuilding(sim2, old);
    sim2.buildings = sim2.buildings.filter((b2) => b2 !== old);
  }
  pay(sim2.res[p], BUILDINGS[kind].cost);
  const b = spawnBuilding(sim2, sim2.lead[p], kind, tx, ty, false);
  if (kind === "mine") b.ore = seamUnder(sim2, tx, ty)?.kind === "gold" ? "gold" : "stone";
  clearFoot(sim2, b);
  return b;
}
function assignBuilders(sim2, p, b) {
  let folks = selectedUnits(sim2, p).filter((u) => u.kind === "villager");
  if (!folks.length) {
    const all = sim2.units.filter((u) => u.owner === sim2.lead[p] && u.kind === "villager" && u.hp > 0);
    if (all.some((u) => u.order.t === "build")) return;
    folks = all.sort((a, c) => Math.hypot(a.x - b.tx, a.y - b.ty) - Math.hypot(c.x - b.tx, c.y - b.ty)).slice(0, 2);
  }
  for (const f of folks) {
    if (f.order.t === "build" && (buildingById(sim2, f.order.id)?.progress ?? 1) < 1) continue;
    f.order = { t: "build", id: b.id };
    f.path = [];
    f.goalKey = "";
  }
}
function wallLine(ax, ay, bx, by) {
  const out = [{ x: ax, y: ay }];
  const nx = Math.abs(bx - ax);
  const ny = Math.abs(by - ay);
  let x = ax;
  let y = ay;
  for (let ix = 0, iy = 0; ix < nx || iy < ny; ) {
    if (iy >= ny || ix < nx && (0.5 + ix) / nx < (0.5 + iy) / ny) {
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
function placeAt(sim2, p, wx, wy) {
  const kind = sim2.place[p];
  if (!kind || sim2.phase !== "play") return;
  const spec = BUILDINGS[kind];
  let tx = Math.round(wx - spec.w / 2);
  let ty = Math.round(wy - spec.h / 2);
  sim2.uiDirty = true;
  if (kind === "wall" || kind === "palisade" || spec.bridge) {
    const from = sim2.anchor[p] ?? { x: tx, y: ty };
    let first = null;
    let why2 = null;
    for (const t of wallLine(from.x, from.y, tx, ty)) {
      const no = placeReason(sim2, p, kind, t.x, t.y);
      if (no) {
        if (!ownWall(sim2, p, t.x, t.y)) why2 = no;
        if (no === "Need resources") break;
        continue;
      }
      const b = found(sim2, p, kind, t.x, t.y);
      first ??= b;
    }
    if (first) assignBuilders(sim2, p, first);
    if (why2) setNote(sim2, p, why2);
    if (first || ownWall(sim2, p, tx, ty) || spec.bridge && sim2.buildings.some((b) => b.kind === "bridge" && b.hp > 0 && b.tx === tx && b.ty === ty && b.owner === sim2.lead[p])) sim2.anchor[p] = { x: tx, y: ty };
    else sim2.bad[p] = { tx, ty, w: 1, h: 1, t: 0.8 };
    return;
  }
  let why = placeReason(sim2, p, kind, tx, ty);
  if (why && spec.shore) {
    const near = [];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) near.push({ x: tx + dx, y: ty + dy, d: Math.hypot(tx + dx + spec.w / 2 - wx, ty + dy + spec.h / 2 - wy) });
    const fit = near.sort((a, b) => a.d - b.d).find((s) => !placeReason(sim2, p, kind, s.x, s.y));
    if (fit) {
      tx = fit.x;
      ty = fit.y;
      why = null;
    }
  }
  if (why) {
    setNote(sim2, p, why);
    sim2.bad[p] = { tx, ty, w: spec.w, h: spec.h, t: 0.8 };
    return;
  }
  assignBuilders(sim2, p, found(sim2, p, kind, tx, ty));
  if (kind !== "gate") sim2.place[p] = null;
}
function sendToRally(sim2, u, r) {
  const n = r.node !== void 0 ? nodeById(sim2, r.node) : void 0;
  if (n && (u.kind === "villager" || u.kind === "fisher") && n.sea === naval(u.kind)) {
    u.order = { t: "gather", node: n.id };
    u.path = [];
    u.goalKey = "";
    return;
  }
  const a = u.id * 2.399963;
  const spread = Math.min(0.9, 0.25 + u.id % 5 * 0.15);
  const x = r.x + Math.cos(a) * spread;
  const y = r.y + Math.sin(a) * spread;
  const at = naval(u.kind) ? seaSpot(sim2, u, x, y) : { x, y };
  if (!at) return;
  u.order = { t: "move", x: at.x, y: at.y, hunt: !unarmed(u.kind) && u.kind !== "villager" };
  u.path = [];
  u.goalKey = "";
}
function setRally(sim2, p, b, wx, wy, n) {
  if (n) b.rally = { x: n.x + (n.farm ? 1 : 0.5), y: n.y + (n.farm ? 1 : 0.5), node: n.id };
  else b.rally = { x: wx, y: wy };
  setNote(sim2, p, n && b.kind !== "barracks" && b.kind !== "range" && b.kind !== "stable" && b.kind !== "workshop" ? "New Folk will work there" : "New units will go there");
  sim2.uiDirty = true;
}
function goingRate(sim2, good, stock) {
  const scarce = (MARKET_HOLD / Math.max(50, stock)) ** MARKET_BITE;
  const season = good === "food" ? (1 / cropYield(sim2.clock)) ** 0.6 : 1;
  return Math.max(4, Math.min(900, BASE_PRICE * scarce * season));
}
function quote(sim2, p, good) {
  const stock = sim2.market?.[p]?.[good] ?? MARKET_HOLD;
  const now = goingRate(sim2, good, stock);
  return {
    buy: stock - 100 < 100 ? Infinity : Math.round((now + goingRate(sim2, good, stock - 100)) / 2 * MARKET_CUT.buy),
    sell: Math.max(1, Math.round((now + goingRate(sim2, good, stock + 100)) / 2 * MARKET_CUT.sell))
  };
}
function trade(sim2, p, good, buy) {
  if (!GOODS.includes(good)) return;
  if (!sim2.buildings.some((b) => b.owner === sim2.lead[p] && b.kind === "market" && b.progress >= 1 && b.hp > 0)) return setNote(sim2, p, "Build a market first");
  const q = quote(sim2, p, good);
  const res = sim2.res[p];
  const held = sim2.market[p];
  if (buy) {
    if (!Number.isFinite(q.buy)) return setNote(sim2, p, `The market has no ${good} to spare: wait for it to come in`);
    if (res.gold < q.buy) return setNote(sim2, p, `Need ${q.buy} gold`);
    if (roomFor(sim2, p, good) < 100) return setNote(sim2, p, `No room for 100 more ${good}: build a Storehouse`);
    res.gold -= q.buy;
    res[good] += 100;
    held[good] -= 100;
  } else {
    if (res[good] < 100) return setNote(sim2, p, `Need 100 ${good} to sell`);
    if (roomFor(sim2, p, "gold") < q.sell) return setNote(sim2, p, "No room for more gold: build a Storehouse");
    res[good] -= 100;
    res.gold += q.sell;
    held[good] += 100;
    if (held[good] > MARKET_HOLD * 2.5) setNote(sim2, p, `The market is full of ${good}: it fetches little until it is sold on`);
  }
  priceUp(sim2);
  ping(sim2, "click");
  sim2.uiDirty = true;
}
function priceUp(sim2) {
  for (const p of IDS) for (const g of GOODS) sim2.prices[p][g] = Math.round(goingRate(sim2, g, sim2.market[p][g]));
}
function settlePrices(sim2, dt) {
  for (const held of new Set(sim2.market)) for (const g of GOODS) held[g] += (MARKET_HOLD - held[g]) * Math.min(1, dt / DAY);
  priceUp(sim2);
}
function payUpkeep(sim2) {
  for (const p of IDS.slice(0, sim2.count)) {
    if (sim2.out[p]) continue;
    const res = sim2.res[p];
    const people = [
      ...sim2.units.filter((u) => u.owner === p && u.hp > 0).flatMap((u) => [u, ...u.cargo ?? [], ...u.crew ?? []]),
      ...sim2.buildings.filter((b) => b.owner === p).flatMap((b) => b.inside ?? [])
    ];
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
        const loss = unitStats(sim2, u.owner, u.kind).hp * 0.25;
        if (sim2.units.includes(u)) hurtUnit(sim2, u, loss);
        else u.hp = Math.max(1, u.hp - loss);
      }
    }
    if (!food && !gold && !unpaid) continue;
    const paid = [food && `${food} food`, gold && `${gold} gold`].filter(Boolean).join(" and ");
    setNote(sim2, p, unpaid ? `Upkeep: not enough to keep everyone. ${unpaid} went hungry${paid ? ` (paid ${paid})` : ""}` : `Upkeep for the day: ${paid}`);
    sim2.uiDirty = true;
  }
}
function enlarge(sim2, p) {
  const b = sim2.sel[p].building !== null ? buildingById(sim2, sim2.sel[p].building) : void 0;
  if (b && b.owner === sim2.lead[p] && b.kind === "store" && b.progress >= 1 && !b.upgrade) {
    const next = STORE_STEPS[b.level ?? 0];
    if (!next) return setNote(sim2, p, "This storehouse is as big as it gets");
    if (ageOf(sim2, p) < next.age) return setNote(sim2, p, `${AGES[next.age]} age is needed first`);
    if (!canAfford(sim2.res[p], next.cost)) return setNote(sim2, p, `Not enough to make a ${next.name.toLowerCase()}`);
    pay(sim2.res[p], next.cost);
    b.upgrade = { left: next.time };
    setNote(sim2, p, "The storehouse is being enlarged");
    ping(sim2, "click");
    sim2.uiDirty = true;
    return;
  }
  if (!b || b.owner !== sim2.lead[p] || b.kind !== "house" || b.progress < 1 || b.upgrade) return;
  const spec = BUILDINGS.manor;
  if (ageOf(sim2, p) < spec.age) return setNote(sim2, p, `${AGES[spec.age]} age is needed first`);
  if (!canAfford(sim2.res[p], spec.cost)) return setNote(sim2, p, "Not enough to build a manor");
  pay(sim2.res[p], spec.cost);
  b.upgrade = { left: spec.build };
  setNote(sim2, p, "The cottage is being enlarged");
  ping(sim2, "click");
  sim2.uiDirty = true;
}
function demolish(sim2, p) {
  const id = sim2.sel[p].building;
  const b = id ? buildingById(sim2, id) : void 0;
  if (!b || b.owner !== sim2.lead[p] || b.kind === "town") return;
  if (b.progress < 1) giveBack(sim2, p, BUILDINGS[b.kind].cost);
  for (const q of b.queue) giveBack(sim2, p, unitCost(sim2, p, q.kind));
  b.queue = [];
  if (b.research) giveBack(sim2, p, TECHS[b.research.tech].cost);
  if (b.upgrade) giveBack(sim2, p, b.kind === "store" ? STORE_STEPS[b.level ?? 0]?.cost ?? {} : BUILDINGS.manor.cost);
  destroyBuilding(sim2, b);
  sim2.buildings = sim2.buildings.filter((o) => o !== b);
  sim2.sel[p] = { units: [], building: null };
  sim2.uiDirty = true;
}
function techBlock(sim2, p, tech) {
  const t = TECHS[tech];
  if (has(sim2, p, tech)) return "Done";
  if (sim2.buildings.some((o) => o.owner === sim2.lead[p] && o.research?.tech === tech)) return "Under way";
  if (t.after && !has(sim2, p, t.after)) return `Research ${TECHS[t.after].name} first`;
  if (t.age > ageOf(sim2, p)) return `Needs the ${AGES[t.age]} age`;
  if (t.needs && !t.needs.some((k) => hasComplete(sim2, p, k))) return `Build a ${t.needs.map((k) => BUILDINGS[k].name.toLowerCase()).join(" or ")} first`;
  return null;
}
function research(sim2, p, tech) {
  const id = sim2.sel[p].building;
  const b = id ? buildingById(sim2, id) : void 0;
  if (!b || b.owner !== sim2.lead[p] || b.kind !== TECHS[tech].at || b.progress < 1 || b.research) return;
  const no = techBlock(sim2, p, tech);
  if (no) {
    setNote(sim2, p, no);
    return;
  }
  if (!canAfford(sim2.res[p], TECHS[tech].cost)) {
    setNote(sim2, p, "Need resources");
    return;
  }
  pay(sim2.res[p], TECHS[tech].cost);
  b.research = { tech, left: TECHS[tech].time };
  sim2.uiDirty = true;
}
function trainUnit(sim2, p, kind) {
  const id = sim2.sel[p].building;
  const b = id ? buildingById(sim2, id) : void 0;
  if (!b || b.owner !== sim2.lead[p] || b.progress < 1) return;
  const trains = BUILDINGS[b.kind].trains ?? [];
  if (!trains.includes(kind)) return;
  if (UNITS[kind].age > ageOf(sim2, p)) {
    setNote(sim2, p, `Needs the ${AGES[UNITS[kind].age]} age`);
    return;
  }
  if (b.queue.length >= 6) {
    setNote(sim2, p, "Queue is full");
    return;
  }
  if (soldier(kind) ? armyUsed(sim2, p) + 1 > armyCap(sim2, p) : popUsed(sim2, p) + 1 > popCap(sim2, p)) {
    setNote(sim2, p, soldier(kind) ? "Need room in a barracks" : "Need a cottage");
    return;
  }
  const cost = unitCost(sim2, p, kind);
  if (!canAfford(sim2.res[p], cost)) {
    setNote(sim2, p, "Need resources");
    return;
  }
  pay(sim2.res[p], cost);
  b.queue.push({ kind, left: UNITS[kind].train });
  sim2.uiDirty = true;
}
function orderGather(sim2, units, nodeId) {
  const sea2 = !!anyNode(sim2, nodeId)?.sea;
  for (const u of units) {
    if (u.kind !== (sea2 ? "fisher" : "villager")) continue;
    u.order = { t: "gather", node: nodeId };
    u.path = [];
    u.goalKey = "";
  }
}
function aiTryBuild(sim2, p, kind, near) {
  const spec = BUILDINGS[kind];
  const hall = hallOf(sim2, p);
  if (!hall) return false;
  const at = near ?? { x: hall.tx, y: hall.ty };
  const spots = kind === "mine" ? [[-1, -1], [0, -1], [-1, 0], [0, 0]].map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy })) : [];
  for (const q of spots) {
    if (placeReason(sim2, p, kind, q.x, q.y)) continue;
    const b = found(sim2, p, kind, q.x, q.y);
    const folks = sim2.units.filter((u) => u.owner === sim2.lead[p] && u.kind === "villager" && u.hp > 0 && (u.order.t === "idle" || u.order.t === "gather")).sort((a, c) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(c.x - q.x, c.y - q.y)).slice(0, 2);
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
          for (let xx = x - 1; xx <= x + spec.w; xx++) if (blockedCell(sim2, xx, yy)) roomy = false;
        }
        if (!roomy || placeReason(sim2, p, kind, x, y)) continue;
        const b = found(sim2, p, kind, x, y);
        const folks = sim2.units.filter((u) => u.owner === sim2.lead[p] && u.kind === "villager" && u.hp > 0 && (u.order.t === "idle" || u.order.t === "gather")).sort((a, c) => Math.hypot(a.x - x, a.y - y) - Math.hypot(c.x - x, c.y - y)).slice(0, 2);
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
function hasComplete(sim2, p, kind) {
  return sim2.buildings.some((b) => b.owner === sim2.lead[p] && b.kind === kind && b.hp > 0 && b.progress >= 1);
}

// ../siege-party-3d/src/game/commands.ts
var GROUPS = ["folk", "host", "idle", "fleet"];
function act(sim2, p, c) {
  if (sim2.phase !== "play" || sim2.out[p] || p >= sim2.count + sim2.partners || !c) return;
  const isBuilding = (k) => BUILD_KINDS.includes(k) && !!BUILDINGS[k].place;
  switch (c.t) {
    case "tap":
      if (Number.isFinite(c.x) && Number.isFinite(c.y)) {
        const aim = c.aim && typeof c.aim === "object" && ["unit", "building", "node", "animal", "ground"].includes(c.aim.kind) ? { kind: c.aim.kind, id: Number.isFinite(c.aim.id) ? c.aim.id : void 0 } : void 0;
        commandTap(sim2, p, c.x, c.y, "tap", false, Number.isFinite(c.reach) ? Number(c.reach) : 0, aim);
      }
      break;
    case "pick":
      if (Number.isFinite(c.x) && Number.isFinite(c.y)) commandTap(sim2, p, c.x, c.y, "pick", !!c.add);
      break;
    case "order":
      if (Number.isFinite(c.x) && Number.isFinite(c.y)) commandTap(sim2, p, c.x, c.y, "order");
      break;
    case "select": {
      if (!Array.isArray(c.ids) || sim2.place[p]) break;
      const mine = new Set(sim2.units.filter((u) => u.owner === sim2.lead[p] && u.hp > 0 && !u.aboard).map((u) => u.id));
      const ids = c.ids.filter((id) => mine.has(id)).slice(0, 500);
      sim2.sel[p] = { units: c.add ? [.../* @__PURE__ */ new Set([...sim2.sel[p].units, ...ids])] : ids, building: null };
      break;
    }
    case "build":
      if (c.kind === null || isBuilding(c.kind)) setPlace(sim2, p, c.kind);
      break;
    case "locked": {
      if (!isBuilding(c.kind)) break;
      const spec = BUILDINGS[c.kind];
      const text = spec.age > ageOf(sim2, p) ? `Reach the ${AGES[spec.age]} age at your Hall first` : spec.need ? `Build a ${BUILDINGS[spec.need].name} first` : "";
      sim2.note[p] = { text, t: 2.4 };
      break;
    }
    case "newline":
      sim2.anchor[p] = null;
      break;
    case "group":
      if (!GROUPS.includes(c.which)) break;
      setPlace(sim2, p, null);
      selectGroup(sim2, p, c.which);
      break;
    case "hunt":
      toggleHunt(sim2, p);
      break;
    case "sentry":
      toggleSentry(sim2, p);
      break;
    case "route":
      finishRoute(sim2, p, !!c.keep);
      break;
    case "shelter":
      takeShelter(sim2, p);
      break;
    case "bell":
      ringBell(sim2, p);
      break;
    case "letout":
      letOutAll(sim2, p);
      break;
    case "findcrew":
      findCrew(sim2, p);
      break;
    case "ashore":
      crewAshore(sim2, p);
      break;
    case "enlarge":
      enlarge(sim2, p);
      break;
    case "trade":
      if (GOODS.includes(c.good)) trade(sim2, p, c.good, !!c.buy);
      break;
    case "demolish":
      demolish(sim2, p);
      break;
    case "research":
      if (Object.hasOwn(TECHS, c.tech)) research(sim2, p, c.tech);
      break;
    case "train":
      if (UNIT_KINDS.includes(c.kind)) trainUnit(sim2, p, c.kind);
      break;
    case "hall": {
      const halls = hallsOf(sim2, p);
      if (!halls.length || sim2.place[p]) break;
      const now = halls.findIndex((b) => b.id === sim2.sel[p].building);
      sim2.sel[p] = { units: [], building: halls[(now + 1) % halls.length].id };
      break;
    }
    case "clear":
      setPlace(sim2, p, null);
      sim2.sel[p] = { units: [], building: null };
      break;
    case "unload":
      unloadSelected(sim2, p);
      break;
    case "ally":
      if (IDS.includes(c.who) && SEATS[c.who]) diplomacy(sim2, sim2.lead[p], c.who);
      break;
  }
  sim2.uiDirty = true;
}

// ../siege-party-3d/src/ui/pack.ts
var PACKED = "LZ1:";
var LIT8 = 0;
var LIT16 = 1;
var END = 2;
var MAX = 1 << 20;
var bitsFor = (n) => 32 - Math.clz32(n);
function pack(text) {
  const out = [];
  let acc = 0;
  let have = 0;
  const put = (value, width) => {
    for (let i = 0; i < width; i++) {
      acc = acc << 1 | value >> i & 1;
      if (++have === 15) {
        out.push(acc + 32);
        acc = 0;
        have = 0;
      }
    }
  };
  const first = /* @__PURE__ */ new Map();
  const longer = [];
  let next = 3;
  let pending = false;
  const emit = (code) => {
    put(code, bitsFor(next - (pending ? 1 : 0) + 1));
    pending = false;
  };
  let w = -1;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    const one = first.get(k);
    if (one === void 0) {
      if (w >= 0) emit(w);
      w = -1;
      emit(k < 256 ? LIT8 : LIT16);
      put(k, k < 256 ? 8 : 16);
      if (next < MAX) first.set(k, next++);
      continue;
    }
    if (w < 0) {
      w = one;
      continue;
    }
    const on = longer[w]?.get(k);
    if (on !== void 0) {
      w = on;
      continue;
    }
    emit(w);
    if (next < MAX) {
      (longer[w] ??= /* @__PURE__ */ new Map()).set(k, next++);
      pending = true;
    }
    w = one;
  }
  if (w >= 0) emit(w);
  emit(END);
  if (have) out.push((acc << 15 - have) + 32);
  let s = PACKED;
  for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.slice(i, i + 4096));
  return s;
}
function unpack(text) {
  if (!text.startsWith(PACKED)) return text;
  let pos = PACKED.length;
  let acc = 0;
  let have = 0;
  const get = (width) => {
    let value = 0;
    for (let i = 0; i < width; i++) {
      if (!have) {
        if (pos >= text.length) throw new Error("packed text cut short");
        acc = text.charCodeAt(pos++) - 32;
        have = 15;
      }
      have--;
      value |= (acc >> have & 1) << i;
    }
    return value;
  };
  const book = ["", "", ""];
  const parts = [];
  let prev2 = null;
  for (; ; ) {
    const code = get(bitsFor(book.length + 1));
    if (code === END) break;
    if (code === LIT8 || code === LIT16) {
      const c = String.fromCharCode(get(code === LIT8 ? 8 : 16));
      if (book.length < MAX) book.push(c);
      parts.push(c);
      prev2 = null;
      continue;
    }
    let entry;
    if (code < book.length) entry = book[code];
    else if (code === book.length && prev2 !== null) entry = prev2 + prev2[0];
    else throw new Error("packed text damaged");
    parts.push(entry);
    if (prev2 !== null && book.length < MAX) book.push(prev2 + entry[0]);
    prev2 = entry;
  }
  return parts.join("");
}

// ../siege-party-3d/src/ui/save.ts
var FORMAT = 1;
var SKIP = /* @__PURE__ */ new Set(["particles", "floaters", "fxQueue", "visible", "explored", "nodes", "uiDirty", "needFocus", "sound", "hover"]);
function runs(a) {
  const out = [];
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(a[i], j - i);
    i = j;
  }
  return out;
}
function unruns(r, n) {
  const a = new Uint8Array(n);
  let at = 0;
  for (let i = 0; i + 1 < r.length && at < n; i += 2) {
    a.fill(r[i], at, Math.min(n, at + r[i + 1]));
    at += r[i + 1];
  }
  return a;
}
var KINDS = ["food", "wood", "gold", "stone"];
var packNode = (n) => [n.id, KINDS.indexOf(n.kind), n.x, n.y, Math.round(n.amount * 10) / 10, +n.farm, +n.sea, n.meat ?? 0, n.grew ?? -1, (n.seam ? 1 : 0) | (n.mine ? 2 : 0)];
var unpackNode = (a) => {
  const n = { id: a[0], kind: KINDS[a[1]], x: a[2], y: a[3], amount: a[4], farm: !!a[5], sea: !!a[6] };
  if (a[7]) n.meat = a[7];
  if (a[8] >= 0) n.grew = a[8];
  if (a[9] & 1) n.seam = true;
  if (a[9] & 2) n.mine = true;
  return n;
};
var replacer = (_, v) => typeof v === "number" && !Number.isFinite(v) ? Number.isNaN(v) ? "NaN" : v > 0 ? "Inf" : "-Inf" : v;
var reviver = (_, v) => v === "Inf" ? Infinity : v === "-Inf" ? -Infinity : v === "NaN" ? NaN : v;
var WHO = { solo: "vs computer", duel: "shared screen", online: "online" };
function describe(sim2) {
  const people = sim2.mode === "solo" ? `vs ${sim2.count - 1} computer${sim2.count > 2 ? "s" : ""}` : `${WHO[sim2.mode ?? "duel"]}, ${sim2.count + sim2.partners} seats`;
  return `${people} \xB7 ${SEASONS[seasonOf(sim2.clock)]} day ${dayNumber(sim2.clock)} \xB7 ${Math.floor(sim2.clock / 60)} min`;
}
function packGame(sim2, game) {
  const data = {};
  for (const [k, v] of Object.entries(sim2)) if (!SKIP.has(k)) data[k] = v;
  data.explored = sim2.explored.map(runs);
  data.nodes = sim2.nodes.map(packNode);
  return pack(JSON.stringify({ v: FORMAT, w: COLS, h: ROWS, grid: GRID, bases: BASES, game, sim: data }, replacer));
}
function unpackGame(text, sim2) {
  return loadFrom(text, sim2);
}
function loadFrom(text, sim2) {
  let file = null;
  try {
    file = JSON.parse(unpack(text ?? "null"), reviver);
  } catch {
    return null;
  }
  if (!file || !(file.v <= FORMAT) || !Array.isArray(file.grid) || !file.sim || !file.game) return null;
  try {
    return apply(file, sim2);
  } catch {
    sim2.phase = "menu";
    sim2.mode = null;
    return null;
  }
}
function apply(file, sim2) {
  setSize(file.w, file.h);
  setMap({ grid: file.grid, bases: file.bases });
  begin(sim2, file.game.mode, file.game.count, file.game.setup);
  const { explored, nodes, ...rest } = file.sim;
  Object.assign(sim2, rest);
  sim2.nodes = nodes.map(unpackNode);
  sim2.explored = IDS.map((p) => unruns(explored[p] ?? [], COLS * ROWS));
  sim2.visible = IDS.map(() => new Uint8Array(COLS * ROWS));
  sim2.particles = [];
  sim2.floaters = [];
  sim2.fxQueue = [];
  linkPartners(sim2);
  sim2.mapVer++;
  sim2.visionAcc = 0;
  updateVision(sim2);
  sim2.phase = "pause";
  sim2.uiDirty = true;
  return file.game;
}

// ../siege-party-3d/src/ui/sync.ts
var VERSION = 13;
var NODE_KINDS = ["wood", "food", "gold", "stone"];
var ORDERS = ["idle", "move", "gather", "drop", "build", "attack", "board", "unload", "shelter", "wall", "crew"];
var CARRY = [null, "food", "wood", "gold", "stone"];
var round = (v) => Math.round(v * 100) / 100;
var MODES = ["rest", "walk", "flee", "chase", "home", "alert", "eat"];
var packNode2 = (n) => [n.id, NODE_KINDS.indexOf(n.kind), n.x, n.y, Math.ceil(n.amount), +n.farm, +n.sea, n.meat ? ANIMAL_KINDS.indexOf(n.meat) + 1 : 0, (n.seam ? 1 : 0) | (n.mine ? 2 : 0)];
function startMessage(sim2, you, withMap = false) {
  return {
    t: "start",
    v: VERSION,
    you,
    count: sim2.count,
    w: COLS,
    h: ROWS,
    grid: GRID,
    bases: BASES,
    ai: sim2.ai,
    styles: sim2.style,
    level: sim2.level,
    nodes: sim2.nodes.map(packNode2),
    partners: IDS.slice(sim2.count, sim2.count + sim2.partners).map((q) => sim2.lead[q]),
    reveal: sim2.reveal,
    // (someone coming back to a game under way: what they had explored, and the time)
    ...withMap ? { explored: runs(sim2.explored[you]), clock: sim2.clock } : {}
  };
}
function memory(sim2) {
  return { buildings: /* @__PURE__ */ new Map(), nodes: new Map(sim2.nodes.map((n) => [n.id, Math.ceil(n.amount)])) };
}
var shown = (sim2, you, owner, x, y) => owner === you || allied(sim2, you, owner) || !!sim2.visible[you][Math.floor(y) * COLS + Math.floor(x)];
function snapshot(sim2, you, seen, sounds) {
  const units = sim2.units.filter((u) => shown(sim2, you, u.owner, u.x, u.y)).map((u) => [
    u.id,
    u.owner,
    UNIT_KINDS.indexOf(u.kind),
    round(u.x),
    round(u.y),
    Math.ceil(u.hp),
    ORDERS.indexOf(u.order.t),
    u.fx < 0 ? -1 : 1,
    Math.floor(u.carry),
    CARRY.indexOf(u.carryType),
    +(u.path.length > 0),
    +(u.flash > 0),
    u.cargo?.length ? u.cargo.map((c) => UNIT_KINDS.indexOf(c.kind)) : 0,
    +!!u.sentry,
    +!!u.onWall,
    // a sentry's route, for the player who has it picked (to draw it)
    u.route && sim2.sel[you].units.includes(u.id) ? u.route.map((q) => [round(q.x), round(q.y)]) : 0,
    u.crew?.length ? u.crew.map((c) => UNIT_KINDS.indexOf(c.kind)) : 0
  ]);
  const changed = [];
  const here = /* @__PURE__ */ new Set();
  for (const b of sim2.buildings) {
    here.add(b.id);
    const row = [
      b.id,
      b.owner,
      BUILD_KINDS.indexOf(b.kind),
      b.tx,
      b.ty,
      Math.ceil(b.hp),
      Math.floor(b.progress * 100) / 100,
      b.seen,
      b.queue.map((q) => [UNIT_KINDS.indexOf(q.kind), Math.ceil(q.left)]),
      b.research ? [b.research.tech, Math.ceil(b.research.left)] : 0,
      b.rally ? [round(b.rally.x), round(b.rally.y)] : 0,
      b.upgrade ? Math.ceil(b.upgrade.left) : 0,
      b.level ?? 0,
      b.inside?.length ? b.inside.map((c) => UNIT_KINDS.indexOf(c.kind)) : 0,
      b.ore === "gold" ? 1 : b.ore === "stone" ? 2 : 0
    ];
    const text = JSON.stringify(row);
    if (seen.buildings.get(b.id) !== text) {
      seen.buildings.set(b.id, text);
      changed.push(row);
    }
  }
  const razed = [];
  for (const id of seen.buildings.keys()) if (!here.has(id)) razed.push(id);
  for (const id of razed) seen.buildings.delete(id);
  const nodes = [];
  const fields = [];
  const present = /* @__PURE__ */ new Set();
  for (const n of sim2.nodes) {
    present.add(n.id);
    const amount = Math.ceil(n.amount);
    const old = seen.nodes.get(n.id);
    if (old === void 0) fields.push(packNode2(n));
    else if (old !== amount) nodes.push([n.id, amount]);
    else continue;
    seen.nodes.set(n.id, amount);
  }
  const gone = [];
  for (const id of seen.nodes.keys()) if (!present.has(id)) gone.push(id);
  for (const id of gone) seen.nodes.delete(id);
  const animals = sim2.animals.filter((a) => sim2.visible[you][Math.floor(a.y) * COLS + Math.floor(a.x)]).map((a) => [
    a.id,
    ANIMAL_KINDS.indexOf(a.kind),
    round(a.x),
    round(a.y),
    Math.ceil(a.hp),
    MODES.indexOf(a.mode),
    a.fx < 0 ? -1 : 1,
    +(a.flash > 0)
  ]);
  const sky = [WEATHERS.indexOf(sim2.sky.kind), round(sim2.sky.k), round(sim2.sky.snow), round(sim2.sky.flash)];
  return {
    t: "s",
    clock: round(sim2.clock),
    phase: sim2.phase,
    winner: sim2.winner,
    winners: sim2.winners,
    out: sim2.out,
    ai: sim2.ai,
    allies: sim2.allies,
    offers: sim2.offers,
    breaks: sim2.breaks,
    tech: sim2.tech,
    res: sim2.res[you],
    units,
    changed,
    razed,
    nodes,
    fields,
    gone,
    animals,
    sky,
    // the match record, for the table at the end
    stats: sim2.phase === "end" ? sim2.stats : void 0,
    arrows: sim2.arrows.filter((a) => shown(sim2, you, a.owner, a.x, a.y)).map((a) => [round(a.x), round(a.y), round(a.tx), round(a.ty), a.owner, +!!a.ball]),
    me: {
      sel: sim2.sel[you],
      place: sim2.place[you],
      hunt: sim2.hunt[you],
      anchor: sim2.anchor[you],
      bad: sim2.bad[you],
      note: sim2.note[you],
      shake: sim2.shake[you],
      prices: sim2.prices[you],
      market: sim2.market[you],
      route: sim2.route?.[you] ?? null
    },
    sounds
  };
}

// src/ws.ts
import { createHash } from "node:crypto";
var MAX2 = 24 * 1024 * 1024;
var GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
function accept(req, sock) {
  const key = req.headers["sec-websocket-key"];
  if (typeof key !== "string" || (req.headers.upgrade ?? "").toLowerCase() !== "websocket") {
    sock.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    return null;
  }
  const answer = createHash("sha1").update(key + GUID).digest("base64");
  sock.write(`HTTP/1.1 101 Switching Protocols\r
Upgrade: websocket\r
Connection: Upgrade\r
Sec-WebSocket-Accept: ${answer}\r
\r
`);
  sock.setNoDelay?.(true);
  let open3 = true;
  let buf = Buffer.alloc(0);
  let parts = [];
  let partSize = 0;
  const frame = (op, data) => {
    const n = data.length;
    const head = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10);
    if (n >= 65536) {
      head[0] = 128 | op;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(n), 2);
    }
    sock.write(Buffer.concat([head, data]));
  };
  const ws = {
    send(text) {
      if (open3) frame(1, Buffer.from(text, "utf8"));
    },
    backlog: () => sock.writableLength ?? 0,
    close() {
      if (!open3) return;
      open3 = false;
      try {
        frame(8, Buffer.from([3, 232]));
      } catch {
      }
      sock.end();
    },
    onMessage: () => {
    },
    onClose: () => {
    }
  };
  const gone = () => {
    if (!open3) return ws.onClose();
    open3 = false;
    ws.onClose();
  };
  let told2 = false;
  const done = () => {
    if (told2) return;
    told2 = true;
    gone();
    sock.destroy();
  };
  sock.on("data", (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (; ; ) {
      if (buf.length < 2) return;
      const fin = (buf[0] & 128) !== 0;
      const op = buf[0] & 15;
      const masked = (buf[1] & 128) !== 0;
      let len = buf[1] & 127;
      let at = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        at = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        const big = buf.readBigUInt64BE(2);
        if (big > BigInt(MAX2)) return done();
        len = Number(big);
        at = 10;
      }
      if (!masked || len > MAX2) return done();
      if (buf.length < at + 4 + len) return;
      const mask = buf.subarray(at, at + 4);
      const data = Buffer.from(buf.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(at + 4 + len);
      if (op === 8) return done();
      if (op === 9) {
        if (open3) frame(10, data);
        continue;
      }
      if (op === 10) continue;
      if (op === 1 || op === 2 || op === 0) {
        parts.push(data);
        partSize += data.length;
        if (partSize > MAX2) return done();
        if (!fin) continue;
        const text = Buffer.concat(parts).toString("utf8");
        parts = [];
        partSize = 0;
        try {
          ws.onMessage(text);
        } catch (e) {
          console.error("message failed:", e);
        }
      }
    }
  });
  sock.on("close", done);
  sock.on("error", done);
  return ws;
}

// src/server.ts
var PORT = Number(process.env.PORT) || 8787;
var DATA = process.env.DATA || "./data";
var PAGES = (process.env.PAGES || "https://christianhreed.github.io/Wildgames/").replace(/\/?$/, "/");
var WORLD = join(DATA, "world.json");
mkdirSync(join(DATA, "pages"), { recursive: true });
var log = (...a) => console.log((/* @__PURE__ */ new Date()).toISOString().slice(0, 19), ...a);
var PAGE_FILES = ["index.html", "manifest.webmanifest", "icon-180.png", "icon.png"];
var SITES = { "": "siege-party-3d/", "2d/": "siege-party/" };
var pages = /* @__PURE__ */ new Map();
async function fetchPages() {
  for (const [at, site] of Object.entries(SITES)) {
    for (const f of PAGE_FILES) {
      const keep = join(DATA, "pages", `${site.replace("/", "")}-${f}`);
      try {
        const r = await fetch(PAGES + site + f, { signal: AbortSignal.timeout(2e4) });
        if (!r.ok) throw new Error(`${r.status}`);
        const body = Buffer.from(await r.arrayBuffer());
        writeFileSync(keep, body);
        pages.set(at + f, body);
      } catch (e) {
        if (existsSync(keep)) pages.set(at + f, readFileSync(keep));
        log(`could not fetch ${site}${f} (${e.message})${pages.has(at + f) ? ", using the copy kept" : ""}`);
      }
    }
  }
  for (const at of Object.keys(SITES)) {
    const page = pages.get(at + "index.html");
    if (page) pages.set(at + "index.html", Buffer.from(page.toString("utf8").replace("<head>", "<head><script>window.SIEGE_WORLD=1</script>")));
  }
}
var TYPES = { html: "text/html; charset=utf-8", webmanifest: "application/manifest+json", png: "image/png" };
function serve(req, res) {
  const path = (req.url ?? "/").split("?")[0].replace(/^\//, "");
  if (path === "2d") {
    res.writeHead(301, { Location: "/2d/" });
    return res.end();
  }
  const name2 = path === "" || path === "2d/" ? path + "index.html" : path;
  const body = pages.get(name2);
  if (!body) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end(path === "" || path === "2d/" ? "The game page could not be fetched yet: check the server can reach the internet, then restart it." : "Not here");
  }
  res.writeHead(200, { "Content-Type": TYPES[name2.split(".").pop()] ?? "application/octet-stream", "Cache-Control": "no-cache" });
  res.end(body);
}
var sim = createSim();
var meta = null;
var emptyPause = false;
function save() {
  if (!meta) return;
  try {
    const text = JSON.stringify({ meta, save: packGame(sim, meta.game) });
    writeFileSync(WORLD + ".new", text);
    renameSync(WORLD + ".new", WORLD);
  } catch (e) {
    log("could not save the world:", e);
  }
}
function load() {
  if (!existsSync(WORLD)) return;
  try {
    const file = JSON.parse(readFileSync(WORLD, "utf8"));
    const game = unpackGame(file.save, sim);
    if (!game) throw new Error("the save could not be read");
    meta = { ...file.meta, game };
    sim.phase = sim.phase === "end" ? "end" : "pause";
    emptyPause = true;
    log(`world loaded: ${describe(sim)}`);
  } catch (e) {
    log("could not load the world, starting without one:", e);
    meta = null;
  }
}
var conns = /* @__PURE__ */ new Set();
var send = (c, m) => c.ws.send(JSON.stringify(m));
var playing = () => [...conns].filter((c) => c.seat !== null);
var name = (seat) => SEATS[seat]?.name ?? `Seat ${seat + 1}`;
function info() {
  if (!meta) return { state: "none" };
  const online = new Set(playing().map((c) => c.seat));
  const taken = new Set(Object.values(meta.seats));
  return {
    state: "world",
    line: describe(sim),
    over: sim.phase === "end",
    people: meta.people.map((p) => ({ seat: p, name: name(p), taken: taken.has(p), online: online.has(p) }))
  };
}
var tellAll = () => {
  for (const c of conns) send(c, { t: "world", ...info(), you: c.seat });
};
function chat(from, text, to) {
  const line2 = { from, text, to };
  for (const c of playing()) if (from < 0 || to === "all" || c.seat === from || allied(sim, from, c.seat)) send(c, { t: "chat", ...line2 });
}
var clean = (text) => String(text ?? "").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
function enter2(c) {
  if (!meta) return send(c, { t: "world", ...info() });
  let seat = meta.seats[c.token];
  if (seat === void 0) {
    const taken = new Set(Object.values(meta.seats));
    seat = meta.people.find((p) => !taken.has(p));
    if (seat === void 0) return send(c, { t: "world", ...info(), full: true });
    meta.seats[c.token] = seat;
    save();
  }
  for (const o of conns) if (o !== c && o.seat === seat) {
    send(o, { t: "world", ...info(), elsewhere: true });
    o.seat = null;
  }
  c.seat = seat;
  c.memory = memory(sim);
  log(`${name(seat)} came in`);
  send(c, startMessage(sim, c.seat, true));
  chat(-1, `${name(seat)} is here.`, "all");
  tellAll();
}
function create(c, text) {
  if (meta) return send(c, { t: "world", ...info() });
  if (typeof text !== "string") return;
  const game = unpackGame(text, sim);
  if (!game || game.mode !== "online") return send(c, { t: "world", ...info(), problem: "That world could not be read." });
  const people = IDS.slice(0, sim.count + sim.partners).filter((p) => !sim.ai[p]);
  meta = { seats: {}, people, game, made: Date.now() };
  sim.phase = "pause";
  emptyPause = true;
  log(`a new world: ${people.length} people, ${sim.count} kingdoms`);
  save();
  enter2(c);
}
function end(c) {
  if (!meta || c.seat === null) return;
  save();
  try {
    renameSync(WORLD, join(DATA, `world-ended-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`));
  } catch {
  }
  log(`${name(c.seat)} ended the world`);
  const who = name(c.seat);
  meta = null;
  sim.phase = "menu";
  for (const o of conns) {
    o.seat = null;
    send(o, { t: "world", ...info(), ended: who });
  }
}
function onMessage(c, text) {
  let m;
  try {
    m = JSON.parse(text);
  } catch {
    return;
  }
  if (!m || typeof m !== "object") return;
  if (m.t === "hello") {
    if (m.v !== VERSION) return send(c, { t: "world", state: "old", v: VERSION });
    if (typeof m.token === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(m.token)) c.token = m.token;
    if (m.enter) enter2(c);
    else send(c, { t: "world", ...info(), you: meta?.seats[c.token] ?? null });
    return;
  }
  if (m.t === "create") return create(c, m.save);
  if (c.seat === null) return;
  if (m.t === "end") return end(c);
  if (m.t === "chat") {
    const now = Date.now();
    c.said = c.said.filter((t) => now - t < 4e3);
    if (c.said.length >= 3) return;
    c.said.push(now);
    const said = clean(m.text);
    if (said) chat(c.seat, said, m.to === "allies" ? "allies" : "all");
    return;
  }
  if (m.t === "cmd" && m.c && typeof m.c === "object") {
    try {
      if (m.c.t === "pause") {
        togglePause(sim);
        emptyPause = false;
        flush();
      } else act(sim, c.seat, m.c);
    } catch (e) {
      log("a command failed:", e);
    }
  }
}
var heard = [];
function flush() {
  for (const c of playing()) if (c.ws.backlog() < 25e4) send(c, snapshot(sim, c.seat, c.memory, heard));
  heard = [];
}
var last = performance.now();
var savedAt = 0;
var sentAt = 0;
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1e3);
  last = now;
  if (!meta) return;
  const here = playing().length;
  if (!here && sim.phase === "pause") emptyPause = true;
  if (!here && sim.phase === "play") {
    sim.phase = "pause";
    emptyPause = true;
    save();
    log("everyone has gone: the world waits");
  } else if (here && sim.phase === "pause" && emptyPause) {
    sim.phase = "play";
    emptyPause = false;
  }
  for (let left = dt; left > 0; left -= 1 / 30) step(sim, Math.min(left, 1 / 30));
  for (const s of sim.fxQueue.splice(0)) if (heard.length < 6) heard.push(s);
  sim.particles.length = 0;
  sim.floaters.length = 0;
  if (here && now - sentAt > 100) {
    sentAt = now;
    flush();
  }
  if (sim.phase === "play" && sim.clock - savedAt > 60) {
    savedAt = sim.clock;
    save();
  }
}, 1e3 / 30);
var server = createServer(serve);
server.on("upgrade", (req, sock) => {
  if ((req.url ?? "").split("?")[0] !== "/ws") return sock.destroy();
  const ws = accept(req, sock);
  if (!ws) return;
  const c = { ws, token: "", seat: null, memory: memory(sim), said: [] };
  conns.add(c);
  ws.onMessage = (text) => onMessage(c, text);
  ws.onClose = () => {
    conns.delete(c);
    if (c.seat !== null) {
      log(`${name(c.seat)} went`);
      chat(-1, `${name(c.seat)} has gone.`, "all");
      c.seat = null;
      tellAll();
    }
  };
});
var stop = () => {
  save();
  log("saved; stopping");
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
load();
await fetchPages();
server.listen(PORT, () => log(`Siege Party world server on port ${PORT} (game version ${VERSION}), data in ${DATA}`));
