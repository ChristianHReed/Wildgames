/**
 * Save slots for the island game, laid out the way Siege Party keeps its saves (siege-party/src/ui/save.ts): the
 * game in play is kept by itself as you go, and besides it there are saves you make yourself, a copy of the game
 * before the last "Start a new game", and a file you can carry to another device.
 *
 * The game in play is every `cozy-…` key in localStorage: the main save (bag, coins, boats, deeds, where you stand,
 * the clock and the weather), each island's garden, cooking, crab pots and boxes, the catch book, your look, the
 * tour and which island you are on. It is written every few seconds and whenever something important happens
 * (game.ts `save`). A slot is a copy of all of those keys at one moment; loading a slot puts them back and starts
 * the page afresh. The sound settings are the device's, not the game's: they are never saved into a slot or
 * overwritten by one.
 */
import { setting } from "./setting";
import { seasonOf, seasonAt, dayOfSeason } from "./seasons";
import { ISLE_NAME } from "./kit";

/** how many slots of your own */
export const SLOTS = 3;
/** the keys of the game in play */
const LIVE = setting.save;
/** kept for the device, not the game (sound settings) */
const DEVICE_KEYS = new Set(["cozy-island-audio-1"]);
/** where slots are kept: outside the `cozy-` keys, so starting a new game never wipes them */
const SHELF = setting.save === "cozy-" ? "wild-island" : `wild-${setting.save.slice(0, -1)}`; // (each game its own shelf)
const slotKey = (i: number) => `${SHELF}-slot-${i}`;
const PREV = `${SHELF}-slot-prev`;
/**
 * The shape of a slot. Every version of the game reads every slot made so far: when the shape has to change, this
 * goes up and `read` learns the older shapes too. A slot is never thrown away for being old.
 */
const FORMAT = 1;

export type SlotId = number | "prev";
export type SlotData = { v: number; at: number; line: string; keys: Record<string, string> };
export type SlotInfo = { id: SlotId; at: number; line: string } | null;

/** set once the game in play has been replaced (a load, a new game): nothing more may be written on the way out */
export const saveState = { frozen: false };
const keyOf = (id: SlotId) => (id === "prev" ? PREV : slotKey(id));
const store = () => { try { return localStorage; } catch { return null; } };

/** every key of the game in play, with its text */
export function snapshot(): Record<string, string> {
  const ls = store(), out: Record<string, string> = {};
  if (!ls) return out;
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (k && k.startsWith(LIVE) && !DEVICE_KEYS.has(k)) out[k] = ls.getItem(k) ?? "";
  }
  return out;
}

/** a line about a game: where you are, the purse, the season, your home */
export function describe(keys: Record<string, string>): string {
  try {
    const s = JSON.parse(keys[`${setting.save}island-1`] ?? "null") ?? {}, chain = JSON.parse(keys[`${setting.save}chain-1`] ?? "null") ?? {};
    const name = ISLE_NAME[chain.isle ?? "home"] ?? "your home isle", isle = name[0]!.toUpperCase() + name.slice(1);
    const day = typeof s.weather?.day === "number" ? s.weather.day : 0;
    const se = seasonOf(seasonAt(day, s.weather?.hour ?? 9));
    const deeds: string[] = s.deeds ?? [];
    const home = deeds.includes("estate") ? "Island estate" : deeds.includes("farmhouse") ? "Farmhouse" : deeds.includes("cottage") ? "Cottage" : "Hut";
    const look = JSON.parse(keys["cozy-island-look-1"] ?? "null");
    const who = look?.name ? `${String(look.name).slice(0, 24)} · ` : "";
    return `${who}${isle} · ${Math.floor(s.coins ?? 0)} coins · ${se.icon} ${se.name} day ${dayOfSeason(day)} · ${home}`;
  } catch { return "A saved game"; }
}

function read(id: SlotId): SlotData | null {
  try {
    const d = JSON.parse(store()?.getItem(keyOf(id)) ?? "null");
    if (!d || typeof d !== "object" || !d.keys || typeof d.keys !== "object") return null;
    return { v: d.v ?? 1, at: d.at ?? 0, line: d.line ?? describe(d.keys), keys: clean(d.keys) };
  } catch { return null; }
}
/** only game keys with text values (a file from somewhere else can't write anything else) */
function clean(keys: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(keys)) if (k.startsWith(LIVE) && !DEVICE_KEYS.has(k) && typeof v === "string") out[k] = v;
  return out;
}

/** what is in each slot (null: empty), yours first and then the game before the last new start */
export function slots(): { id: SlotId; info: SlotInfo }[] {
  const ids: SlotId[] = [...Array.from({ length: SLOTS }, (_, i) => i + 1), "prev"];
  return ids.map((id) => { const d = read(id); return { id, info: d ? { id, at: d.at, line: d.line } : null }; });
}

/** copy the game in play into a slot. False if the browser has no room (nothing is changed then) */
export function saveTo(id: SlotId): boolean {
  const keys = snapshot();
  const data: SlotData = { v: FORMAT, at: Date.now(), line: describe(keys), keys };
  try { store()!.setItem(keyOf(id), JSON.stringify(data)); return true; } catch { return false; }
}

/** wipe the game in play (not the device's sound settings) */
export function clearLive() {
  saveState.frozen = true;
  const ls = store(); if (!ls) return;
  const gone: string[] = [];
  for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(LIVE) && !DEVICE_KEYS.has(k)) gone.push(k); }
  for (const k of gone) ls.removeItem(k);
}

/**
 * Put a game back as the game in play: the one in play now is kept as "the game before" first, so loading by
 * mistake loses nothing. The page must then be loaded afresh (and must not save on its way out).
 */
function restore(keys: Record<string, string>): boolean {
  const ls = store(); if (!ls) return false;
  const now = snapshot();
  if (Object.keys(now).length) saveTo("prev");
  clearLive();
  try { for (const [k, v] of Object.entries(keys)) ls.setItem(k, v); return true; }
  catch { // out of room part way: put back what was in play
    clearLive(); for (const [k, v] of Object.entries(now)) try { ls.setItem(k, v); } catch { /* as much as fits */ }
    return false;
  }
}
export function loadFrom(id: SlotId): boolean { const d = read(id); return !!d && restore(d.keys); }
export function remove(id: SlotId) { try { store()?.removeItem(keyOf(id)); } catch { /* private mode */ } }

/** a new game: the one in play is kept as "the game before", then wiped */
export function startOver() { if (Object.keys(snapshot()).length) saveTo("prev"); clearLive(); }

/** the game in play as a file to keep or carry to another device */
export function exportFile() {
  const keys = snapshot(), data: SlotData = { v: FORMAT, at: Date.now(), line: describe(keys), keys };
  const a = document.createElement("a"), d = new Date();
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = `${setting.title.toLowerCase().replace(/ /g, "-")}-save-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** ask for a save file and make it the game in play (resolves false if it isn't one) */
export function importFile(): Promise<boolean> {
  return new Promise((done) => {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json";
    inp.addEventListener("change", async () => {
      const f = inp.files?.[0]; if (!f) { done(false); return; }
      try {
        const d = JSON.parse(await f.text()), keys = clean(d?.keys ?? {});
        done(!!keys[`${setting.save}island-1`] && restore(keys));
      } catch { done(false); }
    });
    inp.click();
  });
}

/** "4 minutes ago", "yesterday 18:20", "12 Dec" */
export function when(at: number) {
  const s = (Date.now() - at) / 1000, d = new Date(at), t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (new Date().toDateString() === d.toDateString()) return `today ${t}`;
  if (s < 86400 * 2) return `yesterday ${t}`;
  return d.toLocaleDateString([], { day: "numeric", month: "short" }) + ` ${t}`;
}

// ── visiting a friend's island online (farm/online.ts) ──
/** your own game, put by while you play in a friend's world; and the mark that you are away */
const OWN = `${SHELF}-own`;
/** kept as yours while visiting: your look, your clothes and your seats at this screen (not the host's) */
const MINE = ["cozy-island-look-1", "cozy-island-wardrobe-1", `${setting.save}coop-1`];
/** ... and, in a land where you ride and fight, your horse's place, and your arms and what you have learned with them: you bring them, and take home what they learn */
const MINE_TOO = [`${setting.save}island-arms-1`, `${setting.save}island-mount-1`, `${setting.save}island-giant-wins-1`];
const isMine = (k: string) => MINE.includes(k) || MINE_TOO.some((m) => k.startsWith(m));
/** what you own at home, while you are away (your own armor and weapons come along) */
export function ownDeeds(): string[] {
  try { const d = JSON.parse(JSON.parse(store()?.getItem(OWN) ?? "null")?.keys?.[`${setting.save}island-1`] ?? "null")?.deeds; return Array.isArray(d) ? d.filter((x) => typeof x === "string") : []; } catch { return []; }
}
/** you are on a friend's island now (this page joined one): guests don't save, buy land or age the household's food */
export const visit = { on: false };

/**
 * Play the host's world: your own game is put by first (once: joining again keeps the one already put by), then the
 * host's keys become the game in play, all but your look. False if the browser has no room.
 */
export function beginVisit(keys: Record<string, string>): boolean {
  const ls = store(); if (!ls) return false;
  try {
    if (!ls.getItem(OWN)) ls.setItem(OWN, JSON.stringify({ v: FORMAT, at: Date.now(), keys: snapshot() }));
    const mine: Record<string, string> = {};
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i)!; if (isMine(k)) mine[k] = ls.getItem(k)!; }
    const gone: string[] = [];
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(LIVE) && !DEVICE_KEYS.has(k)) gone.push(k); }
    for (const k of gone) ls.removeItem(k);
    for (const [k, v] of Object.entries(clean(keys))) if (!isMine(k)) ls.setItem(k, v);
    for (const [k, v] of Object.entries(mine)) ls.setItem(k, v);
    visit.on = true;
    return true;
  } catch { endVisit(); return false; }
}
/** the host's world to send a friend who joins: the game in play, less what is only this device's or yours */
export function visitKeys(): Record<string, string> {
  const keys = snapshot();
  for (const k of Object.keys(keys)) if (isMine(k)) delete keys[k];
  return keys;
}
/**
 * Back to your own game: the host's world is wiped from this device and yours put back. Called when you leave, and
 * when a page opens with a visit still marked (closed or reloaded while away). The page must then start afresh.
 */
export function endVisit(): boolean {
  const ls = store(); if (!ls) return false;
  let own: { keys?: Record<string, string> } | null = null;
  try { own = JSON.parse(ls.getItem(OWN) ?? "null"); } catch { /* unreadable */ }
  visit.on = false;
  if (!own || !own.keys) return false;
  saveState.frozen = true;
  const gone: string[] = [];
  for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(LIVE) && !DEVICE_KEYS.has(k) && !isMine(k)) gone.push(k); }
  for (const k of gone) ls.removeItem(k);
  for (const [k, v] of Object.entries(clean(own.keys))) if (!isMine(k)) try { ls.setItem(k, v); } catch { /* as much as fits */ }
  ls.removeItem(OWN);
  saveState.frozen = false;
  return true;
}
