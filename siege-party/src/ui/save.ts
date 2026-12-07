/**
 * Saving a game and picking it up again: the whole game (map, people, buildings, stock, the
 * season and the animals) kept in this browser. One save you make yourself, and one kept
 * automatically while you play, so a closed tab can carry on where it left off. Both versions
 * of the game share them, so a game saved in one can be carried on in the other.
 */
import { PACKED, pack, unpack } from "./pack";
import { COLS, ROWS, setSize } from "../game/content";
import { BASES, GRID, setMap } from "../game/map";
import type { Bases } from "../game/mapgen";
import { IDS, begin, linkPartners, updateVision, type Mode, type Node, type Setup, type Sim } from "../game/sim";
import { SEASONS, dayNumber, seasonOf } from "../game/wild";

/**
 * save: the one you make yourself; auto: the game in play, kept as you go; prev: the game before
 * that, kept when a new game starts so pressing Start game by mistake loses nothing.
 */
export type Slot = "save" | "auto" | "prev";
export type Game = { mode: Mode; count: number; setup: Setup };
type Info = { at: number; line: string; v: number; made?: string };

const KEY: Record<Slot, string> = { save: "siege-save", auto: "siege-autosave", prev: "siege-autosave-prev" };
const INFO: Record<Slot, string> = { save: "siege-save-info", auto: "siege-autosave-info", prev: "siege-autosave-prev-info" };
/** the save you made before the last one, in case the newest can't be read */
const SPARE = { key: "siege-save-spare", info: "siege-save-spare-info" };
/**
 * The shape of a save. Every version of the game reads every save made so far: when the shape has to
 * change, this goes up and loadGame learns to read the older shapes too. Saves are never thrown away
 * for being old.
 */
const FORMAT = 1;
/** the version of the game doing the saving, kept with each save */
let made = "";
export function setMade(version: string) {
  made = version;
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * Writes one save and its line. If the browser is out of room, the spare copies go first (the
 * save before your last, then the game before the one in play) and it tries again; your own
 * save and the game in play are never removed to make room. A write that fails changes nothing.
 */
function put(key: string, info: string, data: string, line: string) {
  // (a spare is only kept if there is room for it: nothing is removed to make room for one)
  const extras = key === SPARE.key ? [] : [SPARE.key, SPARE.info, KEY.prev, INFO.prev].filter((k) => k !== key && k !== info);
  const moved: [string, string][] = [];
  for (let tries = 0; tries <= extras.length; tries += 2) {
    try {
      localStorage.setItem(key, data);
      localStorage.setItem(info, line);
      return true;
    } catch {
      if (tries >= extras.length) break;
      for (const k of [extras[tries]!, extras[tries + 1]!]) {
        const v = read(k);
        if (v === null) continue;
        moved.push([k, v]);
        try {
          localStorage.removeItem(k);
        } catch {
          /* nothing more to do */
        }
      }
    }
  }
  // still no room: what was moved out of the way goes back, so nothing is lost
  for (const [k, v] of moved) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* it was there a moment ago */
    }
  }
  return false;
}

/**
 * Saves kept from before packing are packed where they lie, to free room; each is checked to
 * come back exactly before it is written, and left as it was if anything is off.
 */
export function compactSaves() {
  for (const key of [KEY.save, KEY.auto, KEY.prev, SPARE.key]) {
    const text = read(key);
    if (!text || text.startsWith(PACKED) || text.length < 2000) continue;
    try {
      JSON.parse(text);
      const packed = pack(text);
      if (unpack(packed) !== text) continue;
      localStorage.setItem(key, packed);
    } catch {
      /* left as it was */
    }
  }
}

/** How much this game keeps in the browser (saved games, maps, settings), in characters. */
export function keptSize() {
  let n = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("siege-") || k.startsWith("two-halls-"))) n += k.length + (localStorage.getItem(k)?.length ?? 0);
    }
  } catch {
    /* nothing to count */
  }
  return n;
}

/** Copies one stored save to another place, line and all. */
function copy(from: { key: string; info: string }, to: { key: string; info: string }) {
  const data = read(from.key);
  const info = read(from.info);
  if (!data || !info) return false;
  return put(to.key, to.info, data, info);
}

/** what is not worth keeping: sparks, floating numbers, sounds waiting, and what can be worked out again */
const SKIP = new Set(["particles", "floaters", "fxQueue", "visible", "explored", "nodes", "uiDirty", "needFocus", "sound", "hover"]);

/** runs of the same value: the explored map is long stretches of seen and unseen */
export function runs(a: Uint8Array) {
  const out: number[] = [];
  for (let i = 0; i < a.length; ) {
    let j = i;
    while (j < a.length && a[j] === a[i]) j++;
    out.push(a[i]!, j - i);
    i = j;
  }
  return out;
}
export function unruns(r: number[], n: number) {
  const a = new Uint8Array(n);
  let at = 0;
  for (let i = 0; i + 1 < r.length && at < n; i += 2) {
    a.fill(r[i]!, at, Math.min(n, at + r[i + 1]!));
    at += r[i + 1]!;
  }
  return a;
}

const KINDS = ["food", "wood", "gold", "stone"] as const;
const packNode = (n: Node) => [n.id, KINDS.indexOf(n.kind), n.x, n.y, Math.round(n.amount * 10) / 10, +n.farm, +n.sea, n.meat ?? 0, n.grew ?? -1, (n.seam ? 1 : 0) | (n.mine ? 2 : 0)];
const unpackNode = (a: (number | string)[]): Node => {
  const n: Node = { id: a[0] as number, kind: KINDS[a[1] as number]!, x: a[2] as number, y: a[3] as number, amount: a[4] as number, farm: !!a[5], sea: !!a[6] };
  if (a[7]) n.meat = a[7] as Node["meat"];
  if ((a[8] as number) >= 0) n.grew = a[8] as number;
  if ((a[9] as number) & 1) n.seam = true;
  if ((a[9] as number) & 2) n.mine = true;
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

/** The whole game as one packed text: what a save holds (and what a world server is sent to start from). */
export function packGame(sim: Sim, game: Game) {
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sim)) if (!SKIP.has(k)) data[k] = v;
  data.explored = sim.explored.map(runs);
  data.nodes = sim.nodes.map(packNode);
  // packed small (a game is about a tenth of the size), so there is room to keep several
  return pack(JSON.stringify({ v: FORMAT, w: COLS, h: ROWS, grid: GRID, bases: BASES, game, sim: data }, replacer));
}

/** Loads a packed game (from packGame) into the game, paused. Returns its setup, or null if it can't be read. */
export function unpackGame(text: string, sim: Sim): Game | null {
  return loadFrom(text, sim);
}

/** Saves the game in play. Returns false if the browser had no room for it (and then the last good save is as it was). */
export function saveGame(slot: Slot, sim: Sim, game: Game) {
  let text: string;
  try {
    text = packGame(sim, game);
  } catch {
    return false;
  }
  // your own save: once the new one is safely in, the one before is kept as a spare, in case the new one can't be read
  const old = slot === "save" ? [read(KEY.save), read(INFO.save)] : [null, null];
  const ok = put(KEY[slot], INFO[slot], text, JSON.stringify({ at: Date.now(), line: describe(sim), v: FORMAT, made } satisfies Info));
  if (ok && old[0] && old[1]) put(SPARE.key, SPARE.info, old[0], old[1]);
  // ask the browser to keep what it stores even when space runs short (it may not say yes)
  if (ok && slot === "save") void navigator.storage?.persist?.().catch(() => false);
  return ok;
}

/**
 * A new game is starting: the game in play becomes the game before, rather than being lost.
 * Only if there is no room for that is the older game before dropped.
 */
export function retire() {
  if (!read(KEY.auto)) return;
  if (copy({ key: KEY.auto, info: INFO.auto }, { key: KEY.prev, info: INFO.prev })) {
    try {
      localStorage.removeItem(KEY.auto);
      localStorage.removeItem(INFO.auto);
    } catch {
      /* stays where it is */
    }
  }
}

/** what a save holds, for the menu: when it was made and what game it is */
export function savedInfo(slot: Slot): { at: number; line: string } | null {
  try {
    const info = JSON.parse(read(INFO[slot]) ?? "null") as Info | null;
    // a save this game can't make sense of yet (from a newer version) is left alone, not shown
    if (!info || typeof info.at !== "number" || !(info.v <= FORMAT) || !read(KEY[slot])) return null;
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
  const game = loadFrom(read(KEY[slot]), sim);
  // your own save can't be read: the one before it, if there is one
  if (!game && slot === "save") return loadFrom(read(SPARE.key), sim);
  return game;
}

type File = { v: number; w: number; h: number; grid: string[]; bases: Bases; game: Game; sim: Record<string, unknown> };

/** Reads one stored save into the game. Nothing stored is changed, whether it works or not. */
function loadFrom(text: string | null, sim: Sim): Game | null {
  let file: File | null = null;
  try {
    // (saves from before packing are plain, and read as they are)
    file = JSON.parse(unpack(text ?? "null"), reviver);
  } catch {
    return null;
  }
  if (!file || !(file.v <= FORMAT) || !Array.isArray(file.grid) || !file.sim || !file.game) return null;
  try {
    return apply(file, sim);
  } catch {
    // something in it this version can't take: back to the menu, the save still kept
    sim.phase = "menu";
    sim.mode = null;
    return null;
  }
}

function apply(file: File, sim: Sim): Game {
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
