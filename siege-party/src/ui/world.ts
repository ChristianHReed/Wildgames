/**
 * Playing in a world kept on a home server (see siege-world): a game that you and your friends
 * come back to. The page knows it was served by a world server (it says so in SIEGE_WORLD), talks
 * to it over a WebSocket on the same address, and gets this device's own kingdom back each time.
 * The server runs the game; this device draws it, the same as joining a friend's game.
 */
import { LEVELS, MAX_SEATS } from "../game/content";
import type { Link } from "./net";
import { VERSION } from "./sync";
import { chips, stylePicker, type Button } from "./widgets";

/** whether this page came from a world server */
export const worldHere = () => !!(globalThis as { SIEGE_WORLD?: unknown }).SIEGE_WORLD;

type Person = { seat: number; name: string; taken: boolean; online: boolean };
/** what the server says about the world */
type Info = {
  state: "connecting" | "lost" | "old" | "none" | "world";
  line?: string;
  over?: boolean;
  people?: Person[];
  /** this device's seat in it, if it has one */
  you?: number | null;
  full?: boolean;
  ended?: string;
  elsewhere?: boolean;
  problem?: string;
};
export type WorldHooks = {
  /** the menu should be drawn again */
  changed: () => void;
  /** in: play the game the server sends */
  start: (link: Link, first: any) => void;
  /** out of the game, with why */
  ended: (why: string) => void;
  /** the connection dropped during the game (true) or is back (false) */
  lost: (on: boolean) => void;
};

let info: Info = { state: "connecting" };
let ws: WebSocket | null = null;
let hooks: WorldHooks | null = null;
/** playing now, or on the way in */
let inGame = false;
let entering = false;
let wait = 1000;
let starting = false;

/** this device's own key to its kingdom, kept in the browser */
function token() {
  const KEY = "siege-world-token";
  try {
    const old = localStorage.getItem(KEY);
    if (old && /^[A-Za-z0-9_-]{8,64}$/.test(old)) return old;
    const fresh = Array.from(crypto.getRandomValues(new Uint8Array(15)), (b) => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"[b & 63]).join("");
    localStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    return "nostore" + Math.random().toString(36).slice(2, 14);
  }
}

const say = (m: unknown) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
};

/** the link the game uses while playing in the world: it rides on whichever connection is open */
export const worldLink: Link = {
  send: say,
  backlog: () => ws?.bufferedAmount ?? 0,
  onMessage: () => {},
  onClose: () => {},
  /** leaving the game: the seat is let go (the server sees the connection close), and the menu reconnects to look */
  close() {
    inGame = false;
    entering = false;
    ws?.close();
  },
};

function connect() {
  const here = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`);
  ws = here;
  here.onopen = () => {
    wait = 1000;
    say({ t: "hello", v: VERSION, token: token(), enter: inGame || entering });
  };
  here.onmessage = (e) => {
    let m: any;
    try {
      m = JSON.parse(String(e.data));
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (m.t === "world") {
      info = m as Info;
      if (inGame && (m.ended || m.elsewhere || m.state === "none")) {
        inGame = false;
        hooks?.ended(m.ended ? `${m.ended} ended the world.` : m.elsewhere ? "You came into the world on another page, so this one left." : "The world was ended.");
      }
      if (m.full || m.problem || m.state !== "world") entering = false;
      if (m.state === "world") starting = false;
      hooks?.changed();
      return;
    }
    if (m.t === "start" && !inGame) {
      inGame = true;
      entering = false;
      hooks?.start(worldLink, m);
      return;
    }
    if (m.t === "start") hooks?.lost(false);
    worldLink.onMessage(m);
  };
  here.onclose = () => {
    if (ws !== here) return;
    ws = null;
    if (inGame) hooks?.lost(true);
    else {
      info = { state: info.state === "connecting" ? "connecting" : "lost" };
      hooks?.changed();
    }
    setTimeout(connect, wait);
    wait = Math.min(8000, wait * 2);
  };
}

/** Starts talking to the world server, once, when the page came from one. */
export function worldConnect(h: WorldHooks) {
  if (hooks || !worldHere()) return;
  hooks = h;
  connect();
}

const el = (tag: string, text = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};

/** what is picked for a new world */
const plan = { friends: 1, computers: 0, level: 1, style: 0 };

/**
 * The world's part of the home page: what is in it and the way in, or the form to start one.
 * make: sets up a new game here and returns it packed, for the server to start from.
 */
export function worldSection(button: Button, make: (people: number, computers: number, level: number, style: number) => string, redraw: () => void) {
  const box = el("div");
  box.className = "world";
  const para = (text: string) => box.append(el("p", text));
  if (info.state === "connecting" || info.state === "lost") {
    box.append(el("h2", "Your world"));
    para(info.state === "lost" ? "Can't reach the world server. Trying again…" : "Reaching the world server…");
    return box;
  }
  if (info.state === "old") {
    box.append(el("h2", "Your world"));
    para("This page is an older version than the world server. Reload the page to get the new one.");
    box.append(button("Reload", () => location.reload(), "", "go"));
    return box;
  }
  if (info.state === "none") {
    box.append(el("h2", "Start a world"));
    if (info.ended) para(`${info.ended} ended the last world.`);
    para("A battle kept on this server for you and your friends to come back to. It runs while anyone is in it and waits when everyone has gone. Its map is the one in Settings.");
    const room = MAX_SEATS - 1 - plan.friends;
    plan.computers = Math.min(plan.computers, room);
    box.append(
      chips(button, "Friends besides you", Array.from({ length: MAX_SEATS - 1 }, (_, i) => String(i + 1)), plan.friends - 1, (i) => { plan.friends = i + 1; redraw(); }),
      chips(button, "Computers", Array.from({ length: room + 1 }, (_, i) => String(i)), plan.computers, (i) => { plan.computers = i; redraw(); }),
    );
    if (plan.computers) box.append(chips(button, "Computer difficulty", [...LEVELS], plan.level, (i) => { plan.level = i; redraw(); }));
    box.append(stylePicker(button, plan.style, (i) => { plan.style = i; redraw(); }));
    if (info.problem) para(info.problem);
    box.append(button(starting ? "Starting…" : "Start the world", () => {
      if (starting) return;
      starting = true;
      entering = true;
      say({ t: "create", save: make(1 + plan.friends, plan.computers, plan.level, plan.style) });
      redraw();
    }, `${1 + plan.friends} people${plan.computers ? `, ${plan.computers} computer${plan.computers > 1 ? "s" : ""}` : ""}`, "go"));
    return box;
  }
  box.append(el("h2", "Your world"));
  if (info.line) para(info.over ? `${info.line} · the battle is over` : info.line);
  const list = el("ul");
  list.className = "people";
  for (const p of info.people ?? []) {
    const mine = info.you === p.seat;
    list.append(el("li", `${p.name}: ${mine ? "you" : p.taken ? "taken" : "free"}${p.online ? " · in now" : ""}`));
  }
  box.append(list);
  if (info.elsewhere) para("You came into the world on another page.");
  const seat = info.you !== null && info.you !== undefined;
  const free = (info.people ?? []).some((p) => !p.taken);
  if (info.full && !seat) para("Every seat in this world is taken.");
  if (seat || free) {
    box.append(button(entering ? "Going in…" : "Enter the world", () => {
      if (entering) return;
      entering = true;
      say({ t: "hello", v: VERSION, token: token(), enter: true });
      redraw();
    }, seat ? "your own kingdom, where you left it" : "take a free seat", "go"));
  }
  return box;
}

/** in the game: whether it is a world's, for the menus */
export const inWorld = () => inGame;

/** Ends the world for everyone (it is kept on the server, renamed, not deleted). */
export function endWorld() {
  say({ t: "end" });
}
