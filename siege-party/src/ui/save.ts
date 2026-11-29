/**
 * Saving a game and picking it up again: the whole game (map, people, buildings, stock, the
 * season and the animals) kept in this browser. One save you make yourself, and one kept
 * automatically while you play, so a closed tab can carry on where it left off. Both versions
 * of the game share them, so a game saved in one can be carried on in the other.
 */
import { COLS, ROWS, setSize } from "../game/content";
import { BASES, GRID, setMap } from "../game/map";
import type { Bases } from "../game/mapgen";
import { IDS, begin, linkPartners, updateVision, type Mode, type Node, type Setup, type Sim } from "../game/sim";
import { SEASONS, dayNumber, seasonOf } from "../game/wild";

export type Slot = "save" | "auto";
export type Game = { mode: Mode; count: number; setup: Setup };
type Info = { at: number; line: string; v: number };

const KEY: Record<Slot, string> = { save: "siege-save", auto: "siege-autosave" };
const INFO: Record<Slot, string> = { save: "siege-save-info", auto: "siege-autosave-info" };
/** saves made by an older, different version of the game can't be read */
const FORMAT = 1;

/** what is not worth keeping: sparks, floating numbers, sounds waiting, and what can be worked out again */
const SKIP = new Set(["particles", "floaters", "fxQueue", "visible", "explored", "nodes", "uiDirty", "needFocus", "sound", "hover"]);

/** runs of the same value: the explored map is long stretches of seen and unseen */
function runs(a: Uint8Array) {
  const out: number[] = [];
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(a[i]!, j - i);
    i = j;
  }
  return out;
}
function unruns(r: number[], n: number) {
  const a = new Uint8Array(n);
  let at = 0;
  for (let i = 0; i + 1 < r.length && at < n; i += 2) {
    a.fill(r[i]!, at, Math.min(n, at + r[i + 1]!));
    at += r[i + 1]!;
  }
  return a;
}

const KINDS = ["food", "wood", "gold", "stone"] as const;
const packNode = (n: Node) => [n.id, KINDS.indexOf(n.kind), n.x, n.y, Math.round(n.amount * 10) / 10, +n.farm, +n.sea, n.meat ?? 0, n.grew ?? -1];
const unpackNode = (a: (number | string)[]): Node => {
  const n: Node = { id: a[0] as number, kind: KINDS[a[1] as number]!, x: a[2] as number, y: a[3] as number, amount: a[4] as number, farm: !!a[5], sea: !!a[6] };
  if (a[7]) n.meat = a[7] as Node["meat"];
  if ((a[8] as number) >= 0) n.grew = a[8] as number;
  return n;
};

/** numbers JSON can't hold (endless waits, say) kept as words */
const replacer = (_: string, v: unknown) => (typeof v === "number" && !Number.isFinite(v) ? (Number.isNaN(v) ? "NaN" : v > 0 ? "Inf" : "-Inf") : v);
const reviver = (_: string, v: unknown) => (v === "Inf" ? Infinity : v === "-Inf" ? -Infinity : v === "NaN" ? NaN : v);

const WHO: Record<Mode, string> = { solo: "vs computer", duel: "shared screen", online: "online" };

/** a short description of a game: who is in it, the season and the day */
export function describe(sim: Sim) {
  const people = sim.mode === "solo" ? `vs ${sim.count - 1} computer${sim.count > 2 ? "s" : ""}` : `${WHO[sim.mode ?? "duel"]}, ${sim.count + sim.partners} seats`;
  return `${people} · ${SEASONS[seasonOf(sim.clock)]} day ${dayNumber(sim.clock)} · ${Math.floor(sim.clock / 60)} min`;
}

/** Saves the game in play. Returns false if the browser had no room for it. */
export function saveGame(slot: Slot, sim: Sim, game: Game) {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sim)) if (!SKIP.has(k)) data[k] = v;
  data.explored = sim.explored.map(runs);
  data.nodes = sim.nodes.map(packNode);
  const file = { v: FORMAT, w: COLS, h: ROWS, grid: GRID, bases: BASES, game, sim: data };
  try {
    localStorage.setItem(KEY[slot], JSON.stringify(file, replacer));
    localStorage.setItem(INFO[slot], JSON.stringify({ at: Date.now(), line: describe(sim), v: FORMAT } satisfies Info));
    return true;
  } catch {
    // too big for what this browser keeps: leave the last good save as it was
    try {
      localStorage.removeItem(KEY.auto);
      localStorage.removeItem(INFO.auto);
      if (slot === "save") {
        localStorage.setItem(KEY[slot], JSON.stringify(file, replacer));
        localStorage.setItem(INFO[slot], JSON.stringify({ at: Date.now(), line: describe(sim), v: FORMAT } satisfies Info));
        return true;
      }
    } catch {
      /* still no room */
    }
    return false;
  }
}

/** what a save holds, for the menu: when it was made and what game it is */
export function savedInfo(slot: Slot): { at: number; line: string } | null {
  try {
    const info = JSON.parse(localStorage.getItem(INFO[slot]) ?? "null") as Info | null;
    if (!info || info.v !== FORMAT || !localStorage.getItem(KEY[slot])) return null;
    return info;
  } catch {
    return null;
  }
}

export function forget(slot: Slot) {
  try {
    localStorage.removeItem(KEY[slot]);
    localStorage.removeItem(INFO[slot]);
  } catch {
    /* nothing to do */
  }
}

/** when a save was made, as people say it: "today 4:20 PM", "Sat 4:20 PM" */
export function when(at: number) {
  const d = new Date(at);
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `today ${time}`;
  return `${d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} ${time}`;
}

/**
 * Loads a save into the game, map and all, paused and ready to carry on. Returns the setup
 * the game was started with (so New game can start another like it), or null if it can't be read.
 */
export function loadGame(slot: Slot, sim: Sim): Game | null {
  let file: { v: number; w: number; h: number; grid: string[]; bases: Bases; game: Game; sim: Record<string, unknown> } | null = null;
  try {
    file = JSON.parse(localStorage.getItem(KEY[slot]) ?? "null", reviver);
  } catch {
    return null;
  }
  if (!file || file.v !== FORMAT || !Array.isArray(file.grid) || !file.sim) return null;
  setSize(file.w, file.h);
  setMap({ grid: file.grid, bases: file.bases });
  // a fresh game of the same kind first, so anything a save doesn't hold starts as new
  begin(sim, file.game.mode, file.game.count, file.game.setup);
  const { explored, nodes, ...rest } = file.sim as { explored: number[][]; nodes: (number | string)[][] } & Record<string, unknown>;
  Object.assign(sim, rest);
  sim.nodes = nodes.map(unpackNode);
  sim.explored = IDS.map((p) => unruns(explored[p] ?? [], COLS * ROWS)) as Sim["explored"];
  sim.visible = IDS.map(() => new Uint8Array(COLS * ROWS)) as Sim["visible"];
  sim.particles = [];
  sim.floaters = [];
  sim.fxQueue = [];
  // co-op partners share their kingdom's stock again
  linkPartners(sim);
  sim.mapVer++;
  sim.visionAcc = 0;
  updateVision(sim);
  sim.phase = "pause";
  sim.uiDirty = true;
  return file.game;
}
