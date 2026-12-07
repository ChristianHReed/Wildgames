import { COLS, ROWS, SIZE, isNorth } from "./content";
import { finishMap, layoutFor, resample, startSpots, type Bases, type Tile } from "./mapgen";

export type Terrain = "grass" | "dirt" | "water" | "hill" | "mountain" | "gorge" | "marsh" | "swamp" | "ford" | "rock" | "lava" | "ice";

/**
 * What each kind of ground is like to cross. speed: how fast people go over it (1 on grass); walk:
 * whether people can cross it at all; build: whether anything can be built on it; bridge: whether a
 * bridge can be thrown across it; high: high ground (people there see and shoot farther); tall:
 * rock that blocks the sight of whoever is behind it.
 */
export type Ground = { name: string; speed: number; walk: boolean; build: boolean; bridge: boolean; high?: boolean; tall?: boolean };
export const GROUND: Record<Terrain, Ground> = {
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
  ice: { name: "ice", speed: 1.2, walk: true, build: true, bridge: false },
};
/** the map letter for each kind of ground beyond grass, road and water */
export const GROUND_TILE = { hill: "h", mountain: "M", gorge: "g", marsh: "m", swamp: "w", ford: "f", rock: "r", lava: "L", ice: "i" } as const;
const BY_TILE: Record<string, Terrain> = { "~": "water", F: "water", D: "dirt", h: "hill", M: "mountain", g: "gorge", m: "marsh", w: "swamp", f: "ford", r: "rock", L: "lava", i: "ice" };
export type NodeKind = "wood" | "food" | "gold" | "stone";

/**
 * The map is generated once from a fixed seed: one quarter is drawn, then mirrored
 * left-right and north-south so both players get exactly the same ground.
 */
function makeGrid(): string[] {
  const hw = SIZE.w / 2;
  const hh = SIZE.h / 2;
  const q: string[][] = Array.from({ length: hh }, () => Array<string>(hw).fill("."));
  let seed = 20261127;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const blob = (cx: number, cy: number, r: number, c: string, density = 1) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) {
      for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
        if (x < 0 || y < 0 || x >= hw || y >= hh) continue;
        if (Math.hypot(x - cx, y - cy) <= r + rand() * 0.7 - 0.35 && rand() < density) q[y]![x] = c;
      }
    }
  };
  // A sea down each side, joined to the river, with an inlet reaching toward each hall.
  for (let y = 0; y < hh; y++) {
    const shore = 5 + Math.round(Math.sin(y / 5) * 1.2);
    for (let x = 0; x < shore; x++) q[y]![x] = "~";
  }
  for (let x = 3; x <= 19; x++) {
    const mid = 12 + Math.round(Math.sin(x / 4));
    for (let y = mid - 2; y <= mid + 1; y++) q[y]![x] = "~";
  }
  // The lie of the land: a hill between the roads and one over the western ford, a gorge the
  // western road crosses by a narrow pass, a knot of mountains before the river, marsh along the
  // banks and round the pond, a swamp by the inlet, and rocky ground by the gold and stone.
  blob(25, 30, 2.4, "h");
  blob(23, 28, 1.6, "h");
  blob(14, 42, 1.8, "h");
  for (let y = 25; y <= 37; y++) {
    const x = 16 + Math.round(Math.sin(y / 2.3) * 0.8);
    q[y]![x] = "g";
    q[y]![x + 1] = "g";
  }
  blob(22, 41, 1.6, "M");
  blob(24.5, 43, 1.2, "M");
  blob(16, 44, 2.2, "m");
  blob(4.5, 41, 1.5, "m");
  blob(9, 28, 3.8, "m");
  blob(7, 20.5, 1.6, "w");
  blob(27, 35.5, 1.4, "r");
  blob(10.5, 10.5, 1.1, "r");
  // Starting resources beside the hall (the hall sits against the centre line).
  blob(23, 14, 1.3, "B");
  blob(19, 6, 3, "T", 0.85);
  blob(23, 21, 2.2, "T", 0.85);
  blob(24, 5, 1.1, "G");
  blob(18, 13, 1.1, "S");
  // Farther out: forests, ponds and richer deposits worth a storehouse.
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
  // Roads from the hall to the two crossings on each side.
  const road = (x0: number, y0: number, x1: number, y1: number) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (const dx of [0, 1]) if (x + dx < hw) q[y]![x + dx] = "D";
    }
  };
  road(30, 17, 30, hh - 1);
  road(30, 22, 9, hh - 8);
  road(9, hh - 8, 9, hh - 1);
  // River across the middle, with shallow fords where the roads cross.
  for (let y = hh - 2; y < hh; y++) {
    for (let x = 0; x < hw; x++) q[y]![x] = (x >= 8 && x <= 11) || x >= hw - 2 ? "f" : "~";
  }
  const north = q.map((r) => r.join("") + [...r].reverse().join(""));
  return [...north, ...[...north].reverse()];
}

const DESIGN = {
  grid: makeGrid(),
  // blue at the bottom, red at the top
  bases: [{ x: 31, y: SIZE.h - 12 }, { x: 31, y: 9 }] as Bases,
};

/** The built-in map at the current size. Other sizes and player counts reshape the design, then make sure it plays. */
function builtIn(players: number) {
  if (players === 2 && COLS === SIZE.w && ROWS === SIZE.h) return DESIGN;
  const raw = resample([...DESIGN.grid.join("")] as Tile[], SIZE.w, SIZE.h, COLS, ROWS);
  const layout = layoutFor(players);
  // five or more cannot be mirrored, so each of their areas is stocked on its own
  return finishMap(raw, startSpots(layout), layout <= 4);
}

/** The map in play: the built-in one, or one made from a picture. */
export let GRID: string[] = DESIGN.grid;
export let BASES: Bases = DESIGN.bases;

/** the built-in map for this many players, at the current size */
export const builtInMap = (players = 2) => builtIn(players);

/**
 * Whether a kingdom's Hall stands in the top half of the map, so that it faces down the map: its
 * folk come out of the Hall's lower side. Usually that is the seat's own side, but where Halls may
 * stand anywhere (a map without fair sides) it follows the Hall.
 */
export function topHalf(seat: number) {
  const b = BASES[seat];
  return b ? b.y + 1.5 < ROWS / 2 : isNorth(seat);
}

export function setMap(custom: { grid: string[]; bases: Bases } | null, players = 2) {
  const next = custom ?? builtIn(players);
  GRID = next.grid;
  BASES = next.bases;
}

export type NodeSpawn = { kind: NodeKind; x: number; y: number; amount: number; sea?: boolean; seam?: boolean };

const FISH = 420;

/**
 * Shoals of fish on any water. The choice depends on the distance from the map's edges,
 * so mirrored maps get mirrored fish. Every pool of six tiles or more has at least one.
 */
function fishSpawns(): NodeSpawn[] {
  const wet = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS && (GRID[y]![x] === "~" || GRID[y]![x] === "F");
  const roll = (x: number, y: number) => {
    const a = Math.min(x, COLS - 1 - x);
    const b = Math.min(y, ROWS - 1 - y);
    const v = Math.sin(a * 91.7 + b * 47.3 + 11.1) * 43758.5453;
    return v - Math.floor(v);
  };
  const out: NodeSpawn[] = [];
  const taken = new Set<number>();
  const add = (x: number, y: number) => {
    out.push({ kind: "food", x, y, amount: FISH, sea: true });
    taken.add(y * COLS + x);
  };
  const crowded = (x: number, y: number) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < COLS && taken.has((y + dy) * COLS + x + dx)) return true;
    return false;
  };
  // fish placed by hand in the map maker are always there
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (GRID[y]![x] === "F") add(x, y);
  const spots: { x: number; y: number; r: number }[] = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (wet(x, y) && !taken.has(y * COLS + x)) spots.push({ x, y, r: roll(x, y) });
  for (const s of spots) if (s.r < 0.16 && !crowded(s.x, s.y)) add(s.x, s.y);
  const seen = new Set<number>();
  for (const s of spots) {
    const start = s.y * COLS + s.x;
    if (seen.has(start)) continue;
    seen.add(start);
    const pool = [start];
    for (let i = 0; i < pool.length; i++) {
      const x = pool[i]! % COLS;
      const y = (pool[i]! / COLS) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        const n = ny * COLS + nx;
        if (wet(nx, ny) && !seen.has(n)) {
          seen.add(n);
          pool.push(n);
        }
      }
    }
    if (pool.length >= 6 && !pool.some((i) => taken.has(i))) {
      const i = pool[pool.length >> 1]!;
      add(i % COLS, (i / COLS) | 0);
    }
  }
  return out;
}

const AMOUNT: Record<NodeKind, number> = {
  wood: 120,
  food: 220,
  gold: 400,
  stone: 340,
};

export function tileChar(x: number, y: number): string {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return "~";
  return GRID[y]![x]!;
}

export function terrainAt(x: number, y: number): Terrain {
  return BY_TILE[tileChar(x, y)] ?? "grass";
}
/** what the ground is like at a tile */
export const groundAt = (x: number, y: number): Ground => GROUND[terrainAt(x, y)];

export function nodeSpawns(): NodeSpawn[] {
  const out: NodeSpawn[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const c = GRID[y]![x]!;
      if (c === "T") out.push({ kind: "wood", x, y, amount: AMOUNT.wood });
      else if (c === "B") out.push({ kind: "food", x, y, amount: AMOUNT.food });
      else if (c === "G") out.push({ kind: "gold", x, y, amount: AMOUNT.gold });
      else if (c === "S") out.push({ kind: "stone", x, y, amount: AMOUNT.stone });
    }
  }
  return out.concat(fishSpawns(), seamSpawns());
}

/** ground a mine can stand on */
const MINE_GROUND = new Set([".", "D", "h", "r", "m", "w", "f", "i"]);

/**
 * Gold veins and stone seams at the feet of mountains, for mines: for each starting place, the
 * nearest spot of each where a mine (2 by 2) fits, clear of every Hall, apart from the others.
 * A map without mountains has none.
 */
export function seamSpawns(): NodeSpawn[] {
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < COLS && y < ROWS ? GRID[y]![x]! : "~");
  const fits = (x: number, y: number) => {
    // some 2 by 2 square over it is all open ground
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      let open = true;
      for (let j = 0; j < 2 && open; j++) for (let i = 0; i < 2 && open; i++) if (!MINE_GROUND.has(at(x + dx + i, y + dy + j))) open = false;
      if (open) return true;
    }
    return false;
  };
  const spots: { x: number; y: number }[] = [];
  for (let y = 1; y < ROWS - 1; y++)
    for (let x = 1; x < COLS - 1; x++) {
      if (!MINE_GROUND.has(at(x, y)) || !fits(x, y)) continue;
      let foot = false;
      for (let j = -1; j <= 1 && !foot; j++) for (let i = -1; i <= 1 && !foot; i++) if (at(x + i, y + j) === "M") foot = true;
      if (foot && BASES.every((b) => Math.hypot(b.x + 1.5 - x, b.y + 1.5 - y) > 11)) spots.push({ x, y });
    }
  const out: NodeSpawn[] = [];
  const apart = (q: { x: number; y: number }) => out.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > 5);
  for (const b of BASES) {
    const near = spots.map((q) => ({ ...q, d: Math.hypot(q.x - b.x - 1.5, q.y - b.y - 1.5) })).filter((q) => q.d < 55).sort((m, n) => m.d - n.d || m.y - n.y || m.x - n.x);
    for (const kind of ["gold", "stone"] as const) {
      const q = near.find(apart);
      if (q) out.push({ kind, x: q.x, y: q.y, amount: 0, seam: true });
    }
  }
  return out;
}

export function assertMap() {
  if (GRID.length !== ROWS || GRID.some((r) => r.length !== COLS)) throw new Error("map size");
}
