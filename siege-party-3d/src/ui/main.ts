import { playSfx, resumeAudio, setMuted, unlockAudio } from "../game/audio";
import { AGES, BUILDINGS, BUILD_MENU, COLS, GOODS, SHELTER, STORE_STEPS, keeps, storeKeeps, storeName, LEVELS, MAX_SEATS, ROWS, SEATS, SIZE, TECHS, isNorth, UNITS, canAfford, type Cost, type TechKind, type UnitKind, type BuildingKind, MINE_TECHS } from "../game/content";
import { bigMin } from "../game/mapgen";
import { act, type Cmd, type Group } from "../game/commands";
import {
  IDS, allied, begin, canSee, pick, techBlock, unitCost, unitStats, createSim, focusHall, hasComplete, panCam, clampCam, quote,
  step, takeSnap, togglePause,
  type Mode, type PlayerId, type Setup, type SideSnap, ROUTE_POINTS, wallTop, mineRate, upkeepOf,
} from "../game/sim";
import { PIXEL, markOverlay, render, renderMini, snapZoom } from "./draw";
import { groundFrame } from "./ground";
import { View3d } from "./3d/view";
import { soundscape } from "./sound";
import { compactSaves, forget, keptSize, loadGame, packGame, retire, saveGame, savedInfo, setMade, when, type Slot } from "./save";
import { endWorld, inWorld, worldConnect, worldHere, worldSection } from "./world";
import { roadmap } from "./roadmap";
import { chatHeard, chatShown, clean, initChat, type Line } from "./chat";
import { fitUi } from "./fit";
import { VERSION, newsList, updated, versionLine } from "./version";
import { drawWeather, worldLine } from "./weather";
import { SEASONS, cropYield, seasonOf } from "../game/wild";
import { MapPreview } from "./3d/preview";
import { howToPlay, installPage, standalone } from "./guide";
import { chooseSize, chooseWater, loadPlayers, makeMapIn, mapEditor, mapName, mapPicker, mapSize, newGame } from "./editor";
import { sizePicker } from "./sizes";
import { hostLobby, joinLobby, type HostPlan } from "./lobby";
import type { Link } from "./net";
import { applySnapshot, applyStart, guestTick, memory, snapshot, startMessage, type Memory } from "./sync";
import { chips, stylePicker } from "./widgets";

const sim = createSim();
(window as unknown as { __game: unknown }).__game = sim;
const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T;
const stage = $("#stage");
const overlay = $("#overlay");

/**
 * Three and four players need room for four sets of controls. Every iPad counts, the mini
 * included, even when the browser's bars take a slice of the screen.
 */
const bigScreen = () => {
  const room = (a: number, b: number, short: number, long: number) => Math.min(a, b) >= short && Math.max(a, b) >= long;
  return room(window.innerWidth, window.innerHeight, 600, 740) || (room(screen.width, screen.height, 740, 1000) && room(window.innerWidth, window.innerHeight, 540, 700));
};

/** the seat played on this device, when only one person is using it */
let me: PlayerId = 0;
/** the other devices in an online game: the host keeps a list, a guest has one link */
type Remote = { link: Link; seat: PlayerId; memory: Memory };
let remotes: Remote[] = [];
let hostLink: Link | null = null;

/** several people around one screen */
const shared = () => sim.mode === "duel";
/** whether this seat's panel is turned to face the far side of a shared screen */
/** seats at the far edge of a shared screen, whose panels are turned to face them */
const farSeat: boolean[] = IDS.map((p) => isNorth(p));
const turnedSeat = (p: PlayerId) => shared() && farSeat[p]!;

/** Do something as player p: here, or by asking the host to. */
function send(p: PlayerId, c: Cmd) {
  if (hostLink) hostLink.send({ t: "cmd", c });
  else act(sim, p, c);
  sim.uiDirty = true;
}

// every seat gets a copy of the same panel
const template = $<HTMLTemplateElement>("#seat");
for (const p of IDS) {
  const panel = (template.content.cloneNode(true) as DocumentFragment).firstElementChild as HTMLElement;
  panel.id = `p${p}`;
  panel.setAttribute("aria-label", `${SEATS[p].name} player`);
  panel.style.setProperty("--team", SEATS[p].main);
  stage.insertBefore(panel, overlay);
}

const panels = IDS.map((p) => {
  const root = $(`#p${p}`);
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const canvas = q<HTMLCanvasElement>("canvas");
  /** a sharp, see-through layer over the painting, for health bars and numbers */
  const fx = q<HTMLCanvasElement>("canvas.fx");
  return {
    p, root, canvas, g: canvas.getContext("2d")!, fx, fg: fx.getContext("2d")!,
    /** choosing allies */
    diplo: false,
    mini: q<HTMLCanvasElement>(".mini"), zoomBtn: q<HTMLButtonElement>(".zoom"), zoomIn: q<HTMLButtonElement>(".zoomin"), cat: -1,
    /** how far in (over 1) or out (under 1) the view is zoomed */
    zk: 1,
    /** showing the upgrades of a building that also trains */
    ups: 0,
    /** the market's page: 0 its front, 1 selling, 2 buying (with the market's id) */
    mkt: 0, mktOf: 0,
    gone: q(".gone"),
    res: q(".res"), info: q(".info"), actions: q(".actions"), groups: q(".groups"), toast: q(".toast"),
    w: 0, h: 0, zoom: 1, actionKey: "", resKey: "", groupKey: "",
    /** where the mouse is over the map (from the canvas centre), if it is */
    point: null as { x: number; y: number } | null,
    /** a building whose Demolish button was pressed once, and when (it must be pressed again to tear it down) */
    sure: 0, sureAt: 0,
    /** the 3D view, when the browser can draw one */
    v3: null as View3d | null,
  };
});

/** the flat painted look is kept for browsers without 3D, or on asking with ?flat */
let use3d = !/[?&]flat\b/.test(location.search);
function view3d(q: (typeof panels)[number]) {
  if (q.v3 || !use3d) return q.v3;
  const c = document.createElement("canvas");
  c.className = "gl";
  c.setAttribute("aria-hidden", "true");
  q.canvas.before(c);
  try {
    q.v3 = new View3d(c, shared() && localSeats().length > 2 ? 1 : 2);
  } catch (e) {
    console.warn("3D view unavailable", e);
    c.remove();
    use3d = false;
  }
  document.body.classList.toggle("gl3d", use3d);
  return q.v3;
}

(window as unknown as { __panels: unknown }).__panels = panels;

const handlers = new WeakMap<Element, () => void>();
let turned = false; // whole stage rotated 90° so the players sit at the left and right ends

/** seats with a person at this device: on a shared screen everyone not a computer (co-op partners too) */
const seated = (p: PlayerId) => (shared() ? p < sim.count + sim.partners && !sim.ai[p] : p === me);
const localSeats = () => IDS.filter(seated);

function layout() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const here = localSeats();
  const quad = shared() && here.length > 2;
  turned = shared() && !quad && vw > vh && matchMedia("(pointer: coarse)").matches;
  document.body.classList.toggle("solo", !!sim.mode && !shared());
  document.body.classList.toggle("quad", quad);
  document.body.classList.toggle("three", quad && here.length === 3);
  for (const p of IDS) {
    const el = $(`#p${p}`);
    el.hidden = !seated(p);
    // on a shared screen each person takes the next place round it; the two at the far edge face the other way
    const slot = here.indexOf(p);
    // (each still sees its own kingdom's side nearest it)
    el.style.gridArea = shared() && slot >= 0 ? `p${slot}` : "";
    farSeat[p] = slot === 1 || slot === 2;
    el.classList.toggle("north", turnedSeat(p));
    // a co-op partner wears its kingdom's colour
    const k = sim.lead[p];
    el.style.setProperty("--team", SEATS[k].main);
    el.setAttribute("aria-label", k === p ? `${SEATS[p].name} player` : `${SEATS[k].name} player (co-op)`);
  }
  document.body.classList.toggle("turned", turned);
  stage.style.width = `${turned ? vh : vw}px`;
  stage.style.height = `${turned ? vw : vh}px`;
  // bigger controls on a big screen (before the maps are measured: the controls take their share)
  fitUi(stage, IDS.map((p) => $(`#p${p}`)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  for (const q of panels) {
    const box = q.canvas.parentElement!;
    q.w = box.clientWidth;
    q.h = box.clientHeight;
    if (!q.w || !q.h) continue;
    q.fx.width = Math.round(q.w * dpr);
    q.fx.height = Math.round(q.h * dpr);
    const v3 = seated(q.p) ? view3d(q) : q.v3;
    if (v3) {
      // the 3D view draws on its own canvas; the flat one stays on top, empty, to catch touches
      q.canvas.width = 1;
      q.canvas.height = 1;
      v3.resize(q.w, q.h, Math.min(window.devicePixelRatio || 1, shared() && localSeats().length > 2 ? 1.5 : 2));
      q.zoom = Math.max(0.7, Math.min(2.2, q.w / (11 * 32), q.h / (7.5 * 32))) * q.zk;
    } else {
      // the painting is made at its own size and the browser enlarges it softly to the screen
      q.canvas.width = Math.max(1, Math.round(q.w / PIXEL));
      q.canvas.height = Math.max(1, Math.round(q.h / PIXEL));
      q.zoom = snapZoom(Math.max(0.6, Math.min(2, q.w / (12 * 32), q.h / (8 * 32))) * q.zk);
    }
    // the 3D board sits in an open sea, so the camera may look a little past its edges
    const loose = v3 ? 0.55 : 1;
    sim.view[q.p] = { w: (q.w / q.zoom) * loose, h: (q.h / q.zoom) * loose };
    clampCam(sim, q.p);
    // the minimap takes the shape of the map
    if (q.mini.width !== COLS || q.mini.height !== ROWS) {
      q.mini.width = COLS;
      q.mini.height = ROWS;
    }
    // (larger on a big screen, with the rest of the controls)
    const fit = Math.min(68 / COLS, 84 / ROWS) * (Number(q.mini.closest<HTMLElement>(".panel")?.style.getPropertyValue("--hud")) || 1);
    q.mini.style.width = `${Math.round(COLS * fit) + 4}px`;
    q.mini.style.height = `${Math.round(ROWS * fit) + 4}px`;
  }
}

/** Screen point -> the canvas's own coordinates (from its centre), undoing our rotations. */
function local(q: (typeof panels)[number], e: PointerEvent) {
  const r = q.canvas.getBoundingClientRect();
  const dx = e.clientX - (r.left + r.width / 2);
  const dy = e.clientY - (r.top + r.height / 2);
  const a = ((turned ? 90 : 0) + (turnedSeat(q.p) ? 180 : 0)) * (Math.PI / 180);
  return { x: dx * Math.cos(a) + dy * Math.sin(a), y: -dx * Math.sin(a) + dy * Math.cos(a) };
}

/** zoom levels the − and + buttons step through; a pinch can stop anywhere between the ends */
const ZOOMS = [0.4, 0.5, 0.62, 0.78, 1, 1.25, 1.55, 1.9];
function zoomTo(q: (typeof panels)[number], k: number) {
  const z = Math.max(ZOOMS[0]!, Math.min(ZOOMS[ZOOMS.length - 1]!, k));
  if (Math.abs(z - q.zk) < 1e-4) return;
  q.zk = z;
  zoomMarks(q);
  layout();
}
function zoomStep(q: (typeof panels)[number], dir: number) {
  const next = dir > 0 ? ZOOMS.find((z) => z > q.zk + 0.01) : [...ZOOMS].reverse().find((z) => z < q.zk - 0.01);
  if (next !== undefined) zoomTo(q, next);
}
/** dim a button that cannot go further */
function zoomMarks(q: (typeof panels)[number]) {
  q.zoomBtn.classList.toggle("end", q.zk <= ZOOMS[0]! + 0.01);
  q.zoomIn.classList.toggle("end", q.zk >= ZOOMS[ZOOMS.length - 1]! - 0.01);
}

/** a mouse button held on a panel's map: which, where it went down and is now, and whether it moved */
type Press = { button: number; sx: number; sy: number; x: number; y: number; moved: boolean };
const mouse = new Map<(typeof panels)[number], Press>();
/** the panel the mouse was last over: the keyboard works there */
let aimed: (typeof panels)[number] | null = null;

/** A box dragged with the left button picks your people inside it (Shift adds them). */
function boxPick(q: (typeof panels)[number], m: Press, add: boolean) {
  const x0 = Math.min(m.sx, m.x), x1 = Math.max(m.sx, m.x), y0 = Math.min(m.sy, m.y), y1 = Math.max(m.sy, m.y);
  const ids: number[] = [];
  for (const u of sim.units) {
    if (u.owner !== sim.lead[q.p] || u.hp <= 0 || u.aboard) continue;
    // (in 3D, where each is drawn: on a hill, a deck or a wall's top)
    const v = q.v3 ? q.v3.screen(u.x, q.v3.standY(sim, u) + 0.4, u.y) : null;
    const s: [number, number] | null = q.v3 ? (v ? [v[0] - q.w / 2, v[1] - q.h / 2] : null) : screenOf(q, u.x, u.y);
    if (s && s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1) ids.push(u.id);
  }
  send(q.p, { t: "select", ids, add });
}

/** The map point under a spot on the canvas (from its centre). snap: to the thing nearest it, as a tap does. */
function worldAt(q: (typeof panels)[number], x: number, y: number, snap = true) {
  if (q.v3) {
    if (snap) return q.v3.tapAt(sim, q.p, x, y);
    const g = q.v3.pointAt(x, y);
    return g ? { x: g[0], y: g[1] } : null;
  }
  const dir = sim.flip[q.p] ? -1 : 1;
  return { x: sim.cam[q.p].x + (dir * x) / (q.zoom * 32), y: sim.cam[q.p].y + (dir * y) / (q.zoom * 32) };
}
/** where a map point shows on the canvas, from its centre */
function screenOf(q: (typeof panels)[number], x: number, y: number, h = 0.4): [number, number] | null {
  if (q.v3) {
    // (on the land as it lies)
    const s = q.v3.screenOn(x, h, y);
    return s ? [s[0] - q.w / 2, s[1] - q.h / 2] : null;
  }
  const dir = sim.flip[q.p] ? -1 : 1;
  return [(x - sim.cam[q.p].x) * dir * q.zoom * 32, (y - sim.cam[q.p].y) * dir * q.zoom * 32];
}

for (const q of panels) {
  const touches = new Map<number, { sx: number; sy: number; x: number; y: number; moved: boolean }>();
  /** two fingers apart: how far apart they began, and the zoom then */
  let pinch: { d: number; zk: number } | null = null;
  const spread = () => {
    const [a, b] = [...touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  q.canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    try { q.canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const at = local(q, e);
    if (e.pointerType === "mouse") {
      aimed = q;
      mouse.set(q, { button: e.button, sx: at.x, sy: at.y, x: at.x, y: at.y, moved: false });
      return;
    }
    touches.set(e.pointerId, { sx: at.x, sy: at.y, x: at.x, y: at.y, moved: false });
    if (touches.size === 2) {
      // a pinch: neither finger taps or drags
      for (const t of touches.values()) t.moved = true;
      pinch = { d: Math.max(20, spread()), zk: q.zk };
    }
  });
  q.canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (sim.phase === "play") zoomTo(q, q.zk * Math.exp(-e.deltaY * 0.0015));
  }, { passive: false });
  q.canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      const at = local(q, e);
      aimed = q;
      q.point = at;
      const m = mouse.get(q);
      if (!m || sim.phase !== "play") return;
      if (!m.moved && Math.hypot(at.x - m.sx, at.y - m.sy) > 6) m.moved = true;
      // the middle or right button drags the view; the left draws a box
      if (m.moved && m.button !== 0) {
        const a = worldAt(q, m.x, m.y, false);
        const b = worldAt(q, at.x, at.y, false);
        if (a && b) panCam(sim, q.p, a.x - b.x, a.y - b.y);
        sim.uiDirty = true;
      }
      m.x = at.x;
      m.y = at.y;
      return;
    }
    const t = touches.get(e.pointerId);
    if (!t || sim.phase !== "play") return;
    const at = local(q, e);
    if (pinch && touches.size >= 2) {
      t.x = at.x;
      t.y = at.y;
      zoomTo(q, pinch.zk * (spread() / pinch.d));
      return;
    }
    if (!t.moved && Math.hypot(at.x - t.sx, at.y - t.sy) > 10) t.moved = true;
    if (t.moved && q.v3) {
      // the ground follows the finger
      const a = q.v3.ground(t.x, t.y);
      const b = q.v3.ground(at.x, at.y);
      if (a && b) panCam(sim, q.p, a[0] - b[0], a[1] - b[1]);
      sim.uiDirty = true;
    } else if (t.moved) {
      // a northern player sees the map turned around, with their own base nearest
      const k = (sim.flip[q.p] ? -1 : 1) / (q.zoom * 32);
      panCam(sim, q.p, -(at.x - t.x) * k, -(at.y - t.y) * k);
      sim.uiDirty = true;
    }
    t.x = at.x;
    t.y = at.y;
  });
  q.canvas.addEventListener("pointerup", (e) => {
    if (e.pointerType === "mouse") {
      const m = mouse.get(q);
      mouse.delete(q);
      if (!m || sim.phase !== "play") return;
      if (m.button === 0 && m.moved) boxPick(q, m, e.shiftKey);
      else if (m.button === 0) {
        const hit = worldAt(q, m.x, m.y);
        if (hit) send(q.p, { t: "pick", x: hit.x, y: hit.y, add: e.shiftKey });
      } else if (m.button === 2 && !m.moved) {
        const hit = worldAt(q, m.x, m.y);
        if (hit) send(q.p, { t: "order", x: hit.x, y: hit.y });
      }
      return;
    }
    const t = touches.get(e.pointerId);
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
    if (!t || t.moved) return;
    if (q.v3) {
      const hit = q.v3.tapAt(sim, q.p, t.x, t.y);
      if (hit) send(q.p, { t: "tap", x: hit.x, y: hit.y, reach: hit.reach, aim: hit.aim });
      return;
    }
    const dir = sim.flip[q.p] ? -1 : 1;
    const wx = sim.cam[q.p].x + (dir * t.x) / (q.zoom * 32);
    const wy = sim.cam[q.p].y + (dir * t.y) / (q.zoom * 32);
    // a fingertip spans more of the map when it is zoomed out
    send(q.p, { t: "tap", x: wx, y: wy, reach: 22 / (q.zoom * 32) });
  });
  q.canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse" || mouse.has(q)) return;
    q.point = null;
    sim.hover[q.p] = null;
  });
  q.canvas.addEventListener("pointercancel", (e) => {
    mouse.delete(q);
    touches.delete(e.pointerId);
    if (touches.size < 2) pinch = null;
  });
}

// Minimap: touch or drag it to jump around. Zoom button: near / far.
for (const q of panels) {
  const jump = (e: PointerEvent) => {
    const r = q.mini.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const a = ((turned ? 90 : 0) + (turnedSeat(q.p) ? 180 : 0)) * (Math.PI / 180);
    const lx = (dx * Math.cos(a) + dy * Math.sin(a)) / q.mini.offsetWidth;
    const ly = (-dx * Math.sin(a) + dy * Math.cos(a)) / q.mini.offsetHeight;
    const dir = sim.flip[q.p] ? -1 : 1;
    sim.cam[q.p] = { x: (0.5 + dir * lx) * COLS, y: (0.5 + dir * ly) * ROWS };
    clampCam(sim, q.p);
    sim.uiDirty = true;
  };
  let finger: number | null = null;
  q.mini.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    finger = e.pointerId;
    try { q.mini.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (sim.phase === "play") jump(e);
  });
  q.mini.addEventListener("pointermove", (e) => { if (e.pointerId === finger && sim.phase === "play") jump(e); });
  for (const end of ["pointerup", "pointercancel"] as const) q.mini.addEventListener(end, () => (finger = null));
  handlers.set(q.zoomBtn, () => zoomStep(q, -1));
  handlers.set(q.zoomIn, () => zoomStep(q, 1));
}

/** where the last press began: a menu that opens under a finger must not take that press's tap */
let pressedOn: EventTarget | null = null;
document.addEventListener("pointerdown", (e) => { pressedOn = e.target; }, true);
// Buttons fire on pointerdown so both players can press at the same moment.
document.addEventListener("pointerdown", (e) => {
  unlockAudio();
  setMuted(!sim.sound);
  const b = (e.target as Element).closest("#stage button");
  if (b?.closest("#overlay")) return;
  const fn = b && handlers.get(b);
  if (!fn) return;
  e.preventDefault();
  fn();
  sim.uiDirty = true;
});
document.addEventListener("pointerup", () => resumeAudio());
// no long-press menus, except where codes are pasted
document.addEventListener("contextmenu", (e) => { if (!(e.target as Element).closest("input,textarea")) e.preventDefault(); });

/** for ships that need a crew: call one, or set it ashore */
function crewButtons(list: HTMLElement[], s: SideSnap, p: PlayerId) {
  if (!s.crewNeed) return;
  if (s.crew < s.crewNeed) list.push(button("Find crew", () => send(p, { t: "findcrew" }), s.sel === "boats" ? "the nearest villager" : "free soldiers near", "go"));
  if (s.crew) list.push(button("Crew ashore", () => send(p, { t: "ashore" }), "at the nearest shore"));
}

function button(label: string, fn: () => void, sub = "", cls = "") {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.innerHTML = `<b>${label}</b>${sub ? `<small>${sub}</small>` : ""}`;
  handlers.set(b, fn);
  // keyboard activation (pointer presses are handled above)
  b.addEventListener("click", (e) => {
    if (b.closest("#overlay")) {
      if (e.detail !== 0 && pressedOn && !b.contains(pressedOn as Node)) return;
      fn();
      sim.uiDirty = true;
    } else if (e.detail === 0) fn();
  });
  return b;
}

const cost = (c: Cost) => Object.entries(c).map(([k, v]) => `<i class="${k}">${v}${k[0]!.toUpperCase()}</i>`).join(" ");

function hud(p: PlayerId, s: SideSnap) {
  const q = panels[p]!;
  const idle = sim.units.filter((u) => u.owner === sim.lead[p] && (u.kind === "villager" || u.kind === "fisher") && u.order.t === "idle").length;
  const resKey = [s.food, s.wood, s.gold, s.stone, s.keep, s.pop, s.cap, s.army, s.armyCap, s.age].join();
  if (resKey !== q.resKey) {
    q.resKey = resKey;
    q.res.innerHTML =
      // each good, with how much the stores keep once it is getting full
      (["food", "wood", "gold", "stone"] as const)
        .map((k) => {
          const full = s[k] >= s.keep;
          const near = s[k] >= s.keep * 0.75;
          return `<span class="${full ? "full" : near ? "near" : ""}" title="${k}: ${s[k]} of ${s.keep} your stores keep${full ? " (full)" : ""}"><i class="${k}">${k}</i> ${s[k]}${near ? `<small>/${s.keep}</small>` : ""}</span>`;
        })
        .join("") +
      `<span title="Folk / room in homes"><i>folk</i> ${s.pop}/${s.cap}</span><span title="soldiers / room in barracks"><i>army</i> ${s.army}/${s.armyCap}</span><span class="age" title="${AGES[s.age]} age">${"I".repeat(s.age)}</span>`;
  }
  const b = sim.buildings.find((o) => o.id === sim.sel[p].building);
  const folkPicked = !s.place && (s.sel === "folk" || s.sel === "mix");
  if (!folkPicked && !s.place) q.cat = -1;
  // picking something on the map closes the list of allies
  if (s.place || s.selCount || b) q.diplo = false;
  if (q.ups !== (b?.id ?? 0)) q.ups = 0;
  if (q.mktOf !== (b?.id ?? 0)) {
    q.mkt = 0;
    q.mktOf = b?.id ?? 0;
  }
  // each building offers the first upgrade of every chain that is not finished yet
  const upgrades = b && b.owner === sim.lead[p]
    ? (Object.keys(TECHS) as TechKind[]).filter((k) => {
        const t = TECHS[k];
        if (t.at !== b.kind) return false;
        if (t.after && !sim.tech[p].includes(t.after)) return false;
        return !(sim.tech[p].includes(k) && (Object.values(TECHS).some((n) => n.after === k) || k === "age3"));
      })
    : [];
  const upsView = !!b && b.progress >= 1 && upgrades.length > 0 && b.kind !== "town" && (!s.train.length || q.ups === b.id);
  let info = "Tap one of your people. Drag the map to look around.";
  if (s.place) info = s.placeReason;
  else if (b) {
    info = `${s.selName} · health ${s.hp}`;
    if (b.progress < 1) info += ` · ${Math.floor(b.progress * 100)}% built`;
    else if (b.research) info += ` · ${TECHS[b.research.tech].name} in ${Math.ceil(b.research.left)}s`;
    else if (b.queue.length) info += ` · training ${b.queue.length}, next ${Math.ceil(b.queue[0]!.left)}s`;
    else if (upsView) {
      info = upgrades.filter((k) => !sim.tech[p].includes(k)).map((k) => `${TECHS[k].name}: ${TECHS[k].effect}`).join(" · ") || `${s.selName}: every upgrade done`;
      // a Storehouse says first what it keeps
      if (b.kind === "store" && !b.upgrade) info = `${s.selName} keeps ${storeKeeps(b.level)} of each (${s.keep} in all). ${info}`;
    }
    else if (b.kind === "town") {
      const next = upgrades.find((k) => !sim.tech[p].includes(k));
      if (next) {
        const missing = TECHS[next].needs && !TECHS[next].needs!.some((k) => hasComplete(sim, p, k));
        info = `${AGES[s.age]} age, keeps ${keeps("town", s.age)} of each good. ${TECHS[next].name} ${missing ? `needs a ${TECHS[next].needs!.map((k) => BUILDINGS[k].name.toLowerCase()).join(" or ")}` : TECHS[next].effect}`;
        info += b.rally ? ". Tap the Hall to clear the flag." : ". Tap the map: new Folk go there.";
      } else info = `Castle age · health ${s.hp}`;
      // what the kingdom's people cost to keep, paid each dawn
      const up = upkeepOf(sim, p);
      if (up.food || up.gold) info += ` · Upkeep a day: ${up.food} food${up.gold ? `, ${up.gold} gold` : ""}`;
    } else if (b.upgrade) info += ` · becoming a ${b.kind === "store" ? storeName((b.level ?? 0) + 1).toLowerCase() : "manor"}, ${Math.ceil(b.upgrade.left)}s`;
    else if (b.kind === "market") {
      const prices = GOODS.map((g) => {
        const each = quote(sim, p, g);
        return `${g} ${Number.isFinite(each.buy) ? each.buy : "–"}/${each.sell}`;
      }).join(" · ");
      info = q.mkt === 1
        ? "Sell 100 at a time for gold. Each sale fills the market and fetches less; it sells on what it holds over about a day."
        : q.mkt === 2
          ? "Buy 100 at a time with gold. Each purchase empties the market and costs more; it brings more in over about a day."
          : `Gold for 100, buy/sell: ${prices} · prices follow what the market holds, and food is dearest in winter`;
    } else if (b.kind === "castle") info += ` · houses ${BUILDINGS.castle.pop} Folk and ${BUILDINGS.castle.room} soldiers, keeps ${keeps("castle", s.age)} of each good`;
    else if (b.kind === "store" && !upsView) info += ` · keeps ${storeKeeps(b.level)} more of each good (${s.keep} in all)`;
    else if (b.kind === "barracks" && !b.queue.length) info += ` · houses ${BUILDINGS.barracks.room} soldiers`;
    else if (b.kind === "house" || b.kind === "manor") info += ` · houses ${BUILDINGS[b.kind].pop}${b.kind === "house" ? ` · a manor houses ${BUILDINGS.manor.pop}` : ""}`;
    else if (b.kind === "gate") info += " · only your people pass";
    // fields yield with the seasons: most in summer, least in winter
    else if (b.kind === "farm") info += ` · ${SEASONS[seasonOf(sim.clock)]}: yielding ${Math.round(cropYield(sim.clock) * 100)}%`;
    // a mine: what it digs and how fast, which its upgrades raise
    else if (b.kind === "mine" && b.ore) {
      const ups = MINE_TECHS.filter((t) => sim.tech[p].includes(t)).length;
      info += ` · ${b.ore}, without end · each miner digs about ${Math.round(mineRate(sim, p, b.ore) * 60)} a minute${ups < MINE_TECHS.length ? ` (upgrades: ${ups} of ${MINE_TECHS.length})` : ""}`;
    }
    else if (BUILDINGS[b.kind].trains?.length) info += b.rally ? " · tap the map to move the flag, or this building to clear it" : " · tap the map to choose where new units go";
  } else if (s.selCount) {
    const todo = {
      folk: "tap a resource, an animal to hunt, a damaged building or the ground", boats: "tap fish or water", host: "tap an enemy or where to go", mix: "tap where to go", none: "", hall: "",
      carrier: s.load ? "tap a shore to land them" : "pick your people, then tap this boat to board",
    };
    info = s.hold ? `${s.selName} · ${s.load}/${s.hold} aboard · ${s.load ? "tap a shore to land them" : todo[s.sel]}` : `${s.selName}${s.selRole ? ` (${s.selRole})` : ""} · ${todo[s.sel]}`;
    // ships that need a crew to sail
    if (s.crewNeed) {
      info = s.crew < s.crewNeed
        ? `${s.selName} · crew ${s.crew} of ${s.crewNeed}: it cannot sail until ${s.sel === "boats" ? "Folk" : "Levies or Archers"} go aboard. Pick them and tap it, or Find crew`
        : `${s.selName} · crewed · ${todo[s.sel]}`;
    }
    // archers can go up into towers and onto stone walls
    if (s.sel === "host" && sim.sel[p].units.some((id) => sim.units.find((u) => u.id === id)?.kind === "archer")) info += " · a tower or stone wall of yours: in or up onto it";
  } else if (q.diplo) info = "Allies don't fight, share what they see and can win together.";
  // a Hall, Castle or Tower: who shelters inside
  if (b && !s.place && b.owner === sim.lead[p] && b.progress >= 1 && SHELTER[b.kind]) {
    const n = b.inside?.length ?? 0;
    const room = SHELTER[b.kind]!.room;
    // (the Hall's line is long already: it only says so when someone is in)
    if (b.kind === "town") info += n ? ` · ${n} of ${room} inside` : "";
    else if (b.kind === "tower") info += (n ? ` · ${n} of ${room} archers inside, each adding an arrow` : " · empty: it shoots only with archers in it") + (wallTop(sim, sim.lead[p], b.tx, b.ty) ? " · part of the wall" : "");
    else if (SHELTER[b.kind]!.last) info += n ? ` · ${n} of ${room} Folk hiding inside` : ` · hides ${room} Folk once the Halls are full`;
    else info += n ? ` · ${n} of ${room} inside, each adding an arrow` : ` · shelters ${room}`;
  }
  const marking = sim.route?.[p];
  if (marking) info = `Tap the map for each point of the route (up to ${ROUTE_POINTS}), then Done. They walk it there and back.`;
  // upgrade effects and age advice may need a second line
  const tall = !!b && !s.place && (upsView || b.kind === "town" || b.kind === "market") && !b.research && !b.queue.length && b.progress >= 1;
  q.info.classList.toggle("tall", tall);
  // with a mouse the hints say click: a left click to pick, a right click to send
  if (finePointer) info = s.place ? info.replace(/\bTap\b/g, "Click").replace(/\btap\b/g, "click") : info.replace(/\bTap\b/g, "Right-click").replace(/\btap\b/g, "right-click");
  if (q.info.textContent !== info) q.info.textContent = info;
  q.toast.textContent = s.note;
  q.toast.hidden = !s.note;

  const can = (c: Cost) => (canAfford(sim.res[p], c) ? "" : "poor");
  const open = (k: BuildingKind) => { const n = BUILDINGS[k].need; return BUILDINGS[k].age <= s.age && (!n || hasComplete(sim, p, n)); };
  const lockedWhy = (k: BuildingKind) => (BUILDINGS[k].age > s.age ? `${AGES[BUILDINGS[k].age]} age` : `needs ${BUILDINGS[BUILDINGS[k].need!].name}`);
  const shown: Cost[] = [
    ...(q.cat >= 0 ? BUILD_MENU[q.cat]!.kinds.map((k) => BUILDINGS[k].cost) : []),
    ...s.train.map((k) => unitCost(sim, p, k)),
    ...upgrades.map((k) => TECHS[k].cost),
    ...(s.place ? [BUILDINGS[s.place].cost] : []),
  ];
  // a co-op partner speaks for its kingdom
  const k = sim.lead[p];
  const others = IDS.slice(0, sim.count).filter((o) => o !== k && !sim.out[o]);
  /** where things stand with another player: the button's second line and its look */
  const relation = (o: PlayerId): [string, string] => {
    const ending = sim.breaks.find((b) => (b.a === k && b.b === o) || (b.a === o && b.b === k));
    if (ending) return [`ends in ${Math.ceil(ending.t)}s`, "danger"];
    if (allied(sim, p, o)) return ["allied · end?", "go"];
    if (sim.offers[o] & (1 << sim.lead[p])) return ["accept?", "alert"];
    if (sim.offers[k] & (1 << o)) return ["asked · undo", ""];
    return ["ask to ally", ""];
  };
  function sentries() {
    const army = sim.sel[p].units.map((id) => sim.units.find((u) => u.id === id)).filter((u) => u && u.kind !== "villager" && u.kind !== "ram" && u.kind !== "fisher" && u.kind !== "transport");
    const on = army.filter((u) => u!.sentry).length;
    return !army.length || !on ? "none" : on === army.length ? "all" : "some";
  }
  const key = [
    q.diplo, q.diplo ? others.map((o) => `${o}${relation(o)[0]}${sim.ai[o]}`).join() : "",
    s.load > 0, s.place, s.anchored, s.sel, s.building, sim.sel[p].building, s.train.join(), s.hunt, q.cat, q.ups, s.age,
    q.mkt, b?.kind === "market" ? GOODS.map((g) => Math.round(sim.prices[p][g])).join() + sim.res[p].gold : "",
    upgrades.map((k) => `${k}${techBlock(sim, p, k)}`).join(), shown.map(can).join(),
    q.cat >= 0 ? BUILD_MENU[q.cat]!.kinds.map(open).join() : "", b && b.progress >= 1, sim.tech[p].join(),
    b?.kind, !!b?.upgrade, sentries(), marking?.length ?? -1, b?.inside?.length ?? 0, s.crew, s.crewNeed,
    q.sure === sim.sel[p].building && performance.now() - q.sureAt < 3000,
  ].join("|");
  if (key !== q.actionKey) {
    q.actionKey = key;
    const list: HTMLElement[] = [];
    const redo = () => (q.actionKey = "");
    if (marking) {
      list.push(button("Sentry route", () => {}, `${marking.length} point${marking.length === 1 ? "" : "s"}`, "label"));
      list.push(button("Cancel", () => send(p, { t: "route", keep: false }), "no route", "x"));
      list.push(button("Done", () => send(p, { t: "route", keep: true }), marking.length ? "walk it" : "guard here", "go"));
    } else if (s.place) {
      const spec = BUILDINGS[s.place];
      list.push(button(`${spec.name}`, () => {}, `${cost(spec.cost)}${(spec.wall && s.place !== "gate") || spec.bridge ? " each" : ""}`, `label ${can(spec.cost)}`));
      if (s.anchored) list.push(button("New line", () => { send(p, { t: "newline" }); redo(); }, "start elsewhere"));
      list.push(button("Done", () => send(p, { t: "build", kind: null }), "", "go"));
    } else if (b && b.owner === sim.lead[p]) {
      const upgradeButton = (k: TechKind) => {
        const t = TECHS[k];
        const no = techBlock(sim, p, k);
        const sub = no === "Done" ? "done ✓" : no === "Under way" ? "working…" : t.age > s.age ? `${AGES[t.age]} age` : cost(t.cost);
        const aging = k === "age2" || k === "age3";
        return button(aging ? `▲ ${t.name}` : t.name, () => send(p, { t: "research", tech: k }), sub, no ? "poor" : can(t.cost) || (aging ? "go" : ""));
      };
      if (b.progress >= 1 && b.kind === "market") {
        // the market: a page to sell, a page to buy
        if (q.mkt === 0) {
          list.push(button("Sell ▸", () => { q.mkt = 1; redo(); }, "goods for gold"));
          list.push(button("Buy ▸", () => { q.mkt = 2; redo(); }, "goods with gold"));
        } else {
          const buy = q.mkt === 2;
          list.push(button("◂", () => { q.mkt = 0; redo(); }, "", "x"));
          for (const g of GOODS) {
            const price = quote(sim, p, g);
            const able = buy ? sim.res[p].gold >= price.buy : sim.res[p][g] >= 100;
            list.push(button(`${buy ? "Buy" : "Sell"} ${g}`, () => send(p, { t: "trade", good: g, buy }), buy ? `100 for ${price.buy} gold` : `100 → ${price.sell} gold`, able ? "" : "poor"));
          }
        }
      } else if (b.progress >= 1) {
        if (upsView) {
          if (s.train.length) list.push(button("◂", () => { q.ups = 0; redo(); }, "", "x"));
          list.push(...upgrades.map(upgradeButton));
        } else {
          for (const k of s.train as UnitKind[]) {
            const spec = UNITS[k];
            const locked = spec.age > s.age;
            const name = b.kind === "dock" ? spec.name.replace(/ (boat|ship)$/i, "") : `Train ${spec.name}`;
            const price = unitCost(sim, p, k);
            list.push(button(name, () => send(p, { t: "train", kind: k }), locked ? `${AGES[spec.age]} age` : cost(price), locked ? "poor" : can(price)));
          }
          if (b.kind === "town") list.push(...upgrades.map(upgradeButton));
          else if (upgrades.length) list.push(button("Upgrades", () => { q.ups = b.id; redo(); }, "▸", upgrades.some((k) => !techBlock(sim, p, k) && canAfford(sim.res[p], TECHS[k].cost)) ? "alert" : ""));
        }
      }
      if (b.kind === "store" && b.progress >= 1 && !(upsView && s.train.length)) {
        // a Storehouse can be enlarged three times, each time keeping more
        const next = STORE_STEPS[b.level ?? 0];
        if (b.upgrade) list.push(button("Being enlarged", () => {}, "under way", "label"));
        else if (next) {
          const locked = next.age > s.age;
          list.push(button(`Enlarge to ${next.name}`, () => send(p, { t: "enlarge" }), locked ? `${AGES[next.age]} age` : `keeps ${next.keeps} · ${cost(next.cost)}`, locked ? "poor" : can(next.cost)));
        }
      }
      if (b.kind === "house" && b.progress >= 1) {
        const spec = BUILDINGS.manor;
        if (b.upgrade) list.push(button("Becoming a manor", () => {}, "under way", "label"));
        else {
          const locked = spec.age > s.age;
          list.push(button("Enlarge to Manor", () => send(p, { t: "enlarge" }), locked ? `${AGES[spec.age]} age` : `houses ${spec.pop} · ${cost(spec.cost)}`, locked ? "poor" : can(spec.cost)));
        }
      }
      if (SHELTER[b.kind] && b.progress >= 1 && !(upsView && s.train.length)) {
        // shelter in a siege: call Folk in, or let everyone out
        const n = b.inside?.length ?? 0;
        if (b.kind === "town" || b.kind === "castle") list.push(button("Ring the bell", () => send(p, { t: "bell" }), "Folk near run in"));
        if (n) list.push(button(`Let out ${n}`, () => send(p, { t: "letout" }), "everyone inside", "go"));
      }
      if (b.kind !== "town" && !(upsView && s.train.length)) {
        // tearing down a finished building takes a second press, so it cannot happen by accident
        const sure = q.sure === b.id && performance.now() - q.sureAt < 3000;
        const id = b.id;
        list.push(button(b.progress < 1 ? "Cancel build" : sure ? "Tap again" : "Demolish", () => {
          if (b.progress < 1 || (q.sure === id && performance.now() - q.sureAt < 3000)) {
            q.sure = 0;
            send(p, { t: "demolish" });
          } else {
            q.sure = id;
            q.sureAt = performance.now();
            redo();
            setTimeout(redo, 3100);
          }
        }, b.progress < 1 ? "refund" : sure ? "to tear it down" : b.kind === "farm" ? "remove field" : "tear down", "danger"));
      }
    } else if (folkPicked) {
      if (q.cat < 0) {
        BUILD_MENU.forEach((m, i) => list.push(button(`${m.name} ▸`, () => { q.cat = i; redo(); }, m.hint)));
      } else {
        list.push(button("◂", () => { q.cat = -1; redo(); }, "", "x"));
        for (const k of BUILD_MENU[q.cat]!.kinds) {
          const spec = BUILDINGS[k];
          const ok = open(k);
          list.push(button(spec.name, () => {
            send(p, ok ? { t: "build", kind: k } : { t: "locked", kind: k });
          }, ok ? cost(spec.cost) : lockedWhy(k), ok ? can(spec.cost) : "poor"));
        }
      }
    } else if (s.sel === "host") {
      list.push(button(`Attack-move: ${s.hunt ? "ON" : "OFF"}`, () => send(p, { t: "hunt" }), "fight enemies met on the way", s.hunt ? "go" : ""));
      const on = sentries() === "all";
      list.push(button(`Sentry: ${on ? "ON" : sentries() === "some" ? "SOME" : "OFF"}`, () => send(p, { t: "sentry" }), on ? "tap to stand down" : "mark a route to guard", on ? "go" : ""));
      crewButtons(list, s, p);
    } else if (s.sel === "boats") {
      crewButtons(list, s, p);
    } else if (s.load) {
      list.push(button("Land everyone", () => send(p, { t: "unload" }), "at the nearest shore", "go"));
    } else if (q.diplo && !s.selCount) {
      list.push(button("◂", () => { q.diplo = false; redo(); }, "", "x"));
      for (const o of others) {
        const [text, cls] = relation(o);
        const them = button(SEATS[o].name, () => { send(p, { t: "ally", who: o }); redo(); }, text, cls);
        them.style.borderBottom = `4px solid ${SEATS[o].main}`;
        list.push(them);
      }
    }
    q.actions.classList.toggle("many", list.length > 4);
    list.filter((b) => !b.classList.contains("x")).slice(0, 9).forEach((b, i) => b.setAttribute("data-key", String(i + 1)));
    q.actions.replaceChildren(...list);
  }
  const asking = others.some((o) => sim.offers[o] & (1 << sim.lead[p]));
  const allying = sim.count > 2 && !sim.out[p];
  const groupKey = `${idle}|${s.ships > 0}|${allying}|${asking}`;
  if (groupKey !== q.groupKey) {
    q.groupKey = groupKey;
    const group = (which: Group) => () => { q.cat = -1; q.diplo = false; q.actionKey = ""; send(p, { t: "group", which }); };
    q.groups.classList.toggle("many", allying && s.ships > 0);
    q.groups.replaceChildren(
      button("All Folk", group("folk")),
      button(`Idle ${idle}`, group("idle"), "", idle ? "alert" : ""),
      button("Army", group("host")),
      ...(s.ships ? [button("Fleet", group("fleet"))] : []),
      button("Hall", () => {
        send(p, { t: "hall" });
        focusHall(sim, p);
      }),
      ...(allying ? [button("Allies", () => { send(p, { t: "clear" }); q.cat = -1; q.diplo = !q.diplo; q.actionKey = ""; }, "", asking ? "alert" : "")] : []),
      button("✕", () => { q.diplo = false; q.actionKey = ""; send(p, { t: "clear" }); }, "", "x"),
    );
    for (const b of q.groups.children) {
      const key = GROUP_KEYS[(b.textContent ?? "").split(" ")[0]!];
      if (key) b.setAttribute("data-key", key);
    }
  }
}

/** a mouse is the main way to point here */
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;

/** the keys for the buttons along the bottom */
const GROUP_KEYS: Record<string, string> = { All: "F", Idle: "I", Army: "M", Fleet: "B", Hall: "H", Allies: "L", "✕": "Esc" };

/** keys held down to move the view */
const held = new Set<string>();
const PAN_KEYS: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };

/** the panel the keyboard works on: the one the mouse was last over, else the first one in use */
const keyPanel = () => (aimed && seated(aimed.p) ? aimed : panels.find((q) => seated(q.p)));

/** presses a button on the bar (it does what a tap on it does) */
function pressButton(b: Element | undefined | null) {
  const fn = b && handlers.get(b);
  if (!fn) return false;
  fn();
  sim.uiDirty = true;
  return true;
}

addEventListener("keydown", (e) => {
  if ((e.target as Element).closest?.("input,textarea,select") || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === "escape" && editing) return;
  const q = keyPanel();
  if (!q || (sim.phase !== "play" && sim.phase !== "pause")) return;
  if (k === "p" || k === "pause") {
    e.preventDefault();
    if (!hostLink || sim.phase === "play") pause();
    return;
  }
  if (sim.phase !== "play") return;
  if (PAN_KEYS[k]) {
    held.add(k);
    e.preventDefault();
    return;
  }
  const group = (name: string) => pressButton([...q.groups.children].find((b) => (b.textContent ?? "").startsWith(name)));
  let done = true;
  if (k === "escape") group("✕");
  else if (k === "f") group("All Folk");
  else if (k === "i" || k === ".") group("Idle");
  else if (k === "m") group("Army");
  else if (k === "b") group("Fleet");
  else if (k === "h") group("Hall");
  else if (k === "l") group("Allies");
  else if (k === "+" || k === "=") zoomStep(q, 1);
  else if (k === "-" || k === "_") zoomStep(q, -1);
  else if (k === " ") {
    // go to the picked people (or building)
    const sel = sim.units.filter((u) => sim.sel[q.p].units.includes(u.id));
    const b = sim.buildings.find((o) => o.id === sim.sel[q.p].building);
    const at = sel.length ? { x: sel.reduce((n, u) => n + u.x, 0) / sel.length, y: sel.reduce((n, u) => n + u.y, 0) / sel.length } : b ? { x: b.tx + BUILDINGS[b.kind].w / 2, y: b.ty + BUILDINGS[b.kind].h / 2 } : null;
    if (at) {
      sim.cam[q.p] = at;
      clampCam(sim, q.p);
      sim.uiDirty = true;
    }
  } else if (/^[1-9]$/.test(k)) pressButton(q.actions.querySelector(`button[data-key="${k}"]`));
  else done = false;
  if (done) e.preventDefault();
});
addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
addEventListener("blur", () => held.clear());

/** Each frame: keys held move the view, the mouse shows what it can do and where a building would go, and a dragged box is drawn. */
function desk(dt: number) {
  const q = keyPanel();
  if (q && held.size && sim.phase === "play") {
    let dx = 0, dy = 0;
    for (const k of held) {
      const v = PAN_KEYS[k];
      if (v) { dx += v[0]; dy += v[1]; }
    }
    const speed = (16 * dt) / Math.max(0.5, q.zoom);
    const dir = sim.flip[q.p] ? -1 : 1;
    if (dx || dy) {
      panCam(sim, q.p, dx * speed * dir, dy * speed * dir);
      sim.uiDirty = true;
    }
  }
  for (const r of panels) {
    if (!seated(r.p)) continue;
    const at = r.point && sim.phase === "play" ? worldAt(r, r.point.x, r.point.y, false) : null;
    sim.hover[r.p] = at;
    // the pointer says what a click would do
    let cursor = "";
    if (at && sim.place[r.p]) cursor = "crosshair";
    else if (at) {
      const hit = pick(sim, at.x, at.y);
      const mine = (hit.unit && hit.unit.owner === sim.lead[r.p]) || (hit.building && hit.building.owner === sim.lead[r.p]);
      const busy = sim.sel[r.p].units.length > 0;
      if (mine) cursor = "pointer";
      else if (busy && ((hit.unit && canSee(sim, r.p, hit.unit.x, hit.unit.y)) || (hit.building && hit.building.seen & (1 << sim.lead[r.p])) || hit.node || hit.animal)) cursor = "crosshair";
    }
    if (r.canvas.style.cursor !== cursor) r.canvas.style.cursor = cursor;
  }
}

/** the box being dragged with the left button, over everything */
function drawBoxes() {
  for (const r of panels) {
    const m = mouse.get(r);
    if (m && m.button === 0 && m.moved) {
      const dpr = r.fx.width / Math.max(1, r.w);
      r.fg.setTransform(dpr, 0, 0, dpr, 0, 0);
      const x = Math.min(m.sx, m.x) + r.w / 2, y = Math.min(m.sy, m.y) + r.h / 2;
      const w = Math.abs(m.x - m.sx), h = Math.abs(m.y - m.sy);
      r.fg.fillStyle = "rgba(255,240,170,.12)";
      r.fg.fillRect(x, y, w, h);
      r.fg.strokeStyle = "rgba(255,240,170,.9)";
      r.fg.lineWidth = 1.5;
      r.fg.strokeRect(x, y, w, h);
      markOverlay(r.p);
    }
  }
}

/** how the last game was set up, so Rematch can repeat it */
let lastGame: { mode: Mode; count: number; setup: Setup } = { mode: "duel", count: 2, setup: {} };

function resetPanels() {
  for (const q of panels) {
    q.actionKey = q.resKey = q.groupKey = "";
    q.cat = -1;
    q.ups = 0;
    q.diplo = false;
    q.zk = 1;
    zoomMarks(q);
  }
  screenKey = "";
  page = "home";
  lobbyCard = null;
  layout();
  for (const p of IDS) if (seated(p)) focusHall(sim, p);
  sim.needFocus = false;
  sim.uiDirty = true;
}

function start(mode: Mode, count: number, setup: Setup = {}) {
  setup = { ...setup, reveal: setup.reveal ?? choices.reveal };
  lastGame = { mode, count, setup };
  // a new game takes over from the one kept automatically, which is kept as the game before
  retire();
  autoAt = 0;
  if (mode !== "online") me = 0;
  newGame(count);
  begin(sim, mode, count, setup);
  resetPanels();
  for (const r of remotes) {
    r.memory = memory(sim);
    r.link.send(startMessage(sim, r.seat));
  }
}

/** The computers take peoples nobody picked, then repeat. */
function stylesFor(count: number, mine: number[]) {
  const out = mine.slice();
  const spare = [0, 1, 2, 3].filter((s) => !mine.includes(s));
  for (let i = out.length; i < count; i++) out.push(spare[i - mine.length] ?? i % 4);
  return out;
}

function leaveOnline() {
  for (const r of remotes) {
    r.link.send({ t: "bye" });
    r.link.onClose = () => {};
    // give the goodbye a moment to leave
    setTimeout(() => r.link.close(), 300);
  }
  remotes = [];
  if (hostLink) {
    hostLink.onClose = () => {};
    hostLink.close();
    hostLink = null;
  }
}

function toMenu(message = "") {
  // a game left unfinished is kept, to carry on from the menu
  autoSave();
  leaveOnline();
  sim.phase = "menu";
  sim.mode = null;
  me = 0;
  // a joined or five-player game may have changed the map: bring back our own
  loadPlayers(2);
  notice = message;
  page = "home";
  lobbyCard = null;
  screenKey = "";
  layout();
}

function hostStart(plan: HostPlan) {
  const people = 1 + plan.guests.length;
  // in co-op the friends take seats after the kingdoms, helping run the host's
  const coop = plan.coop && plan.computers > 0;
  const count = coop ? 1 + plan.computers : people + plan.computers;
  me = 0;
  remotes = plan.guests.map((g, i) => ({ link: g.link, seat: (coop ? count + i : i + 1) as PlayerId, memory: memory(sim) }));
  for (const r of remotes) {
    r.link.onMessage = (m) => {
      if (m.t === "chat") return relay(r.seat, m.text, m.to === "allies" ? "allies" : "all");
      if (m.t !== "cmd" || !m.c) return;
      if (m.c.t === "pause") { togglePause(sim); flush(); }
      else act(sim, r.seat, m.c);
    };
    r.link.onClose = () => {
      remotes = remotes.filter((o) => o !== r);
      if (sim.phase === "menu" || r.seat >= sim.count) return;
      sim.ai[r.seat] = true;
      lastGame.setup.ai![r.seat] = true;
      for (const p of IDS) sim.note[p] = { text: `${SEATS[r.seat].name} left. The computer takes over.`, t: 5 };
      relay(-1, `${SEATS[r.seat].name} left the game.`, "all");
    };
  }
  const ai = Array.from({ length: count }, (_, p) => (coop ? p > 0 : p >= people));
  const styles = stylesFor(count, coop ? [plan.style] : [plan.style, ...plan.guests.map((g) => g.style)]);
  start("online", count, { ai, styles, level: plan.level, partners: coop ? plan.guests.map(() => 0) : [] });
}

function guestStart(link: Link, first: any) {
  hostLink = link;
  const open = (m: any) => {
    me = (Number(m.you) | 0) as PlayerId;
    applyStart(sim, m);
    resetPanels();
    needFocus = true;
  };
  link.onMessage = (m) => {
    if (m.t === "s") {
      applySnapshot(sim, m, me);
      // the view can only be centred once our hall has arrived
      if (needFocus && sim.buildings.some((b) => b.owner === sim.lead[me])) {
        needFocus = false;
        focusHall(sim, me);
      }
    } else if (m.t === "start") open(m);
    else if (m.t === "chat") chatHeard({ from: Number(m.from) | 0, text: clean(m.text), to: m.to === "allies" ? "allies" : "all" });
    else if (m.t === "bye") toMenu("The host ended the game.");
  };
  link.onClose = () => toMenu("The connection to the host was lost.");
  open(first);
}
let needFocus = false;

// ── chat, in an online game only: everything goes through the host to the players in this game
/** when each player last said things, so nobody can flood the others: 3 messages in any 4 seconds */
const lastSaid = new Map<number, number[]>();
const SAY_MAX = 3;
const SAY_SPAN = 4000;
/** On the host: passes a message on to whoever it is for (everyone, or the sender's allies), and shows it here if it is for us. */
function relay(from: number, text: unknown, to: "all" | "allies") {
  if (sim.mode !== "online" || sim.phase === "menu") return;
  const said = clean(text);
  if (!said) return;
  if (from >= 0) {
    const now = performance.now();
    const times = (lastSaid.get(from) ?? []).filter((t) => now - t < SAY_SPAN);
    if (times.length >= SAY_MAX) {
      // tell only the one sending, and only once while they are held back
      if (times.length === SAY_MAX) {
        times.push(now);
        const slow: Line = { from: -1, text: "Too fast. Wait a moment before sending more.", to: "all" };
        if (from === me) chatHeard(slow);
        else remotes.find((r) => r.seat === from)?.link.send({ t: "chat", ...slow });
      }
      lastSaid.set(from, times);
      return;
    }
    times.push(now);
    lastSaid.set(from, times);
  }
  const line: Line = { from, text: said, to };
  const reaches = (seat: number) => from < 0 || to === "all" || seat === from || allied(sim, from, seat);
  for (const r of remotes) if (reaches(r.seat)) r.link.send({ t: "chat", ...line });
  if (reaches(me)) chatHeard(line);
}
initChat({
  sim: () => sim,
  me: () => me,
  send: (text, to) => {
    if (hostLink) hostLink.send({ t: "chat", text, to });
    else relay(me, text, to);
  },
});

/** sounds made since the last update to the other devices */
let heard: string[] = [];
function flush() {
  for (const r of remotes) {
    // a slow connection skips an update; the next one carries everything that changed
    if (r.link.backlog() < 250_000) r.link.send(snapshot(sim, r.seat, r.memory, heard));
  }
  heard = [];
}

/** A castle flying every player's banner, for the home page. */
const EMBLEM = (() => {
  const flag = (x: number, y: number, c: string, tall = 16) =>
    `<rect x="${x - 1}" y="${y - tall}" width="2" height="${tall}" fill="#3b2514"/><path d="M${x + 1} ${y - tall}q8 -2 15 1t13 -1v9q-7 3 -13 0t-15 1z" fill="${c}"/>`;
  const teeth = (x0: number, x1: number, y: number) => {
    let out = "";
    for (let x = x0; x < x1 - 4; x += 9) out += `<rect x="${x}" y="${y}" width="6" height="7" fill="#b9bdb3"/>`;
    return out;
  };
  return `<svg class="emblem" viewBox="0 -12 240 140" role="img" aria-label="A castle flying the players' banners">
<ellipse cx="120" cy="118" rx="118" ry="16" fill="#3b6b2a"/><ellipse cx="120" cy="114" rx="96" ry="10" fill="#4f8a36"/>
<rect x="66" y="60" width="108" height="50" fill="#9aa098"/><rect x="140" y="60" width="34" height="50" fill="#7f857e"/>${teeth(66, 176, 53)}
<rect x="50" y="38" width="30" height="72" fill="#a9aea5"/><rect x="70" y="38" width="10" height="72" fill="#868c85"/>${teeth(48, 84, 31)}
<rect x="160" y="38" width="30" height="72" fill="#a9aea5"/><rect x="180" y="38" width="10" height="72" fill="#868c85"/>${teeth(158, 194, 31)}
<rect x="100" y="24" width="40" height="86" fill="#b0b5ab"/><rect x="126" y="24" width="14" height="86" fill="#8d938b"/>${teeth(98, 144, 17)}
<path d="M108 110v-20a12 12 0 0 1 24 0v20z" fill="#2a1d12"/><path d="M111 92h18M111 98h18M111 104h18M115 84v26M120 81v29M125 84v26" stroke="#6b5434" stroke-width="1.6"/>
<rect x="117" y="40" width="6" height="12" rx="3" fill="#2a1d12"/><rect x="62" y="56" width="5" height="10" rx="2.5" fill="#2a1d12"/><rect x="173" y="56" width="5" height="10" rx="2.5" fill="#2a1d12"/>
${flag(65, 31, SEATS[0].main)}${flag(175, 31, SEATS[1].main)}${flag(120, 17, SEATS[3].main, 22)}${flag(86, 53, SEATS[2].main, 13)}${flag(154, 53, SEATS[4].main, 13)}
<path d="M34 112l14 -46M42 114l14 -46M37 101h9M40 90h9M43 79h9" stroke="#8a5a2b" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;
})();

let screenKey = "";
let editing = false;
type Page = "home" | "new" | "settings" | "resume" | "computer" | "shared" | "online" | "host" | "join" | "howto" | "install" | "news";
/** whether this version is new since last played here, for a word on the home page */
const news = updated("3d");
setMade(VERSION);
// saves kept from before they were packed small are packed now, freeing room
compactSaves();
/** this version's own web address, for adding it to a device */
const ADDRESS = "https://christianhreed.github.io/Wildgames/siege-party-3d/";
/** the how-to-play page (or the road map) opened from the pause menu, over the game */
let pauseHelp: false | "help" | "road" = false;
let page: Page = "home";
let notice = "";
/** a lobby keeps its own screen while friends come and go */
let lobbyCard: HTMLElement | null = null;
// (saved settings keep the game's first name, so a rename loses nothing)
const KEEP = "two-halls-choices";
/** kind: the game Start game begins (the last kind set up); reveal: how much of the map is seen (see Setup) */
const choices = { computers: 1, level: 1, style: 0, players: 2, seats: [0, 1, 2, 3], coop: false, foes: 1, kind: "computer" as "computer" | "shared", reveal: 0, islands: false };
try { Object.assign(choices, JSON.parse(localStorage.getItem(KEEP) ?? "{}")); } catch { /* start fresh */ }
chooseWater(!!choices.islands);
const remember = () => { try { localStorage.setItem(KEEP, JSON.stringify(choices)); } catch { /* not saved */ } };

/** when the game was last kept automatically (seconds into it), and what the Save button last said */
let autoAt = 0;
let savedNote = "";

/** Keeps the game in play automatically, so a closed tab can carry on. Not for online games. */
function autoSave() {
  if ((sim.phase !== "play" && sim.phase !== "pause") || !sim.mode || sim.mode === "online") return;
  autoAt = sim.clock;
  saveGame("auto", sim, lastGame);
}

/** Picks a saved game up again, paused, with each view where it was. */
function loadSaved(slot: Slot) {
  leaveOnline();
  const game = loadGame(slot, sim);
  if (!game) {
    notice = "That save couldn't be read.";
    screenKey = "";
    return;
  }
  lastGame = game;
  me = 0;
  editing = false;
  autoAt = sim.clock;
  const cams = sim.cam.map((c) => ({ ...c }));
  resetPanels();
  cams.forEach((c, i) => Object.assign(sim.cam[i]!, c));
  sim.phase = "pause";
  screenKey = "";
}

addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") autoSave();
});
addEventListener("pagehide", autoSave);

function go(to: Page) {
  page = to;
  notice = "";
  lobbyCard = null;
  remember();
  screenKey = "";
  overlay.scrollTop = 0;
}
const redraw = () => { remember(); screenKey = ""; };

function menuCard(): HTMLElement {
  if (page === "host") return (lobbyCard ??= hostLobby(button, hostStart, () => go("online")));
  if (page === "join") return (lobbyCard ??= joinLobby(button, guestStart, () => go("online")));
  const card = document.createElement("div");
  card.className = "card";
  const heading = (text: string) => {
    const h = document.createElement("h2");
    h.textContent = text;
    card.append(h);
  };
  const para = (text: string) => {
    const el = document.createElement("p");
    el.textContent = text;
    card.append(el);
  };
  if (page === "computer") {
    heading("Play the computer");
    card.append(
      chips(button, "Computers", Array.from({ length: MAX_SEATS - 1 }, (_, i) => String(i + 1)), choices.computers - 1, (i) => { choices.computers = i + 1; redraw(); }),
      chips(button, "Difficulty", [...LEVELS], choices.level, (i) => { choices.level = i; redraw(); }),
    );
    para([
      "For learning: slow, a small army, no ships or towers, and about 12 minutes before it first attacks. Says yes to alliances.",
      "A gentle fight: gathers a little slower than you and first attacks after about 9 minutes.",
      "A real challenge: quick, a bigger army, and first attacks after about 6 minutes.",
    ][choices.level]!);
    card.append(stylePicker(button, choices.style, (i) => { choices.style = i; redraw(); }));
    if (choices.computers > 3) {
      const least = bigMin(choices.computers + 1);
      para(`${choices.computers + 1} halls need a map at least ${least.w}×${least.h}. A smaller map is stretched for this game.${choices.computers > 5 ? " Many computers are hard work for a phone; a tablet or computer copes best." : ""}`);
    }
    card.append(button("Start", () => { choices.kind = "computer"; remember(); startComputer(); }, "", "go"), button("Back", () => go("new")));
    return card;
  }
  if (page === "shared") {
    const big = bigScreen();
    if (!big) choices.players = 2;
    heading("Share one screen");
    card.append(chips(button, "Players", ["2", "3", "4"], choices.players - 2, (i) => {
      if (i === 0 || big) { choices.players = i + 2; redraw(); }
    }));
    para(big ? "Two sit at each end of the screen." : "3 and 4 players need an iPad or another screen that size.");
    card.append(chips(button, "Kingdoms", ["Each their own", "One together"], choices.coop ? 1 : 0, (i) => { choices.coop = i === 1; redraw(); }));
    if (choices.coop) {
      // co-op: everyone runs one kingdom, against computers
      para("Co-op: you share one kingdom: the same Folk, army, buildings and stock, each with your own view. The computers are the enemy.");
      card.append(
        chips(button, "Computers", Array.from({ length: MAX_SEATS - choices.players }, (_, i) => String(i + 1)), choices.foes - 1, (i) => { choices.foes = i + 1; redraw(); }),
        chips(button, "Difficulty", [...LEVELS], choices.level, (i) => { choices.level = i; redraw(); }),
      );
      const pickStyle = stylePicker(button, choices.seats[0]!, (i) => { choices.seats[0] = i; redraw(); }, "Your kingdom's people");
      pickStyle.style.borderColor = SEATS[0].main;
      card.append(pickStyle);
      card.append(button("Start", () => { choices.kind = "shared"; remember(); startShared(); }, "", "go"), button("Back", () => go("new")));
      return card;
    }
    for (let seat = 0; seat < choices.players; seat++) {
      const pickStyle = stylePicker(button, choices.seats[seat]!, (i) => { choices.seats[seat] = i; redraw(); }, `${SEATS[seat]!.name}'s people`, seat);
      pickStyle.style.borderColor = SEATS[seat]!.main;
      card.append(pickStyle);
    }
    card.append(button("Start", () => { choices.kind = "shared"; remember(); startShared(); }, "", "go"), button("Back", () => go("new")));
    return card;
  }
  if (page === "online") {
    heading("Play on your own devices");
    para(`One device hosts and runs the game. Everyone else joins from theirs, up to ${MAX_SEATS} players counting computers. Friends can be anywhere: on other Wi-Fi networks or mobile data, with a quick word.`);
    card.append(button("Host a game", () => go("host"), "", "go"), button("Join a game", () => go("join")), button("Back", () => go("new")));
    return card;
  }
  if (page === "new") {
    heading("New game");
    card.append(
      button("Play the computer", () => go("computer"), `against 1 to ${MAX_SEATS - 1}`, "go"),
      button("Share one screen", () => go("shared"), "2 to 4 players · or one kingdom together", "go"),
      button("Play on your own devices", () => go("online"), `online with friends anywhere, up to ${MAX_SEATS}`, "go"),
      button("Back", () => go("home")),
    );
    return card;
  }
  if (page === "resume") {
    // both a game kept automatically and your own save: pick one
    heading("Resume game");
    const auto = savedInfo("auto");
    const mine = savedInfo("save");
    const before = savedInfo("prev");
    if (auto) card.append(button("Last game played", () => loadSaved("auto"), `${auto.line} · ${when(auto.at)}`, "go"));
    if (mine) card.append(button("Your saved game", () => loadSaved("save"), `${mine.line} · saved ${when(mine.at)}`, "go"));
    if (before) card.append(button("The game before", () => loadSaved("prev"), `${before.line} · ${when(before.at)}`));
    card.append(button("Back", () => go("home")));
    return card;
  }
  if (page === "settings") {
    heading("Settings");
    card.append(
      mapPicker(button, () => { screenKey = ""; }, (slot) => { makeMapIn(slot); editing = true; redraw(); }),
      button("Map maker", () => { editing = true; redraw(); }, `make your own · now playing on: ${mapName()}`),
      sizePicker({ button, limits: SIZE, current: mapSize, choose: chooseSize }),
      chips(button, "Start with the map", REVEALS.map((r) => r[0]), choices.reveal, (i) => { choices.reveal = i; redraw(); }),
    );
    para(REVEALS[choices.reveal]![1]);
    card.append(chips(button, "Between kingdoms", ["Land", "Islands"], +choices.islands, (i) => { choices.islands = i === 1; chooseWater(choices.islands); redraw(); }));
    para(choices.islands
      ? "Every kingdom starts on its own island: build a Dock, then carry your army over in Transports or fight at sea."
      : "One mainland, with whatever rivers and lakes the map has. No land bridge is ever added: if water splits the kingdoms, cross by Dock and Transport.");
    card.append(soundButton(), button("How to play", () => go("howto"), "first steps, the road through the ages, every rule"), button("Back", () => go("home")));
    const kept = document.createElement("p");
    kept.className = "version";
    kept.textContent = `Saved games, maps and settings take ${Math.max(1, Math.round(keptSize() / 1024))} KB in this browser (kept packed small).`;
    card.append(kept);
    return card;
  }
  if (page === "howto") {
    card.classList.add("wide");
    heading("How to play");
    const how = document.createElement("div");
    how.innerHTML = howToPlay("zoom");
    const ver = document.createElement("p");
    ver.className = "version";
    ver.textContent = versionLine();
    card.append(how, button("Add to your device", () => go("install"), "play full screen from its own icon"), button("Back", () => go("home")), ver);
    return card;
  }
  if (page === "news") {
    news.seen();
    news.fresh = false;
    card.classList.add("wide");
    heading("What's new");
    const list = document.createElement("div");
    list.className = "guide";
    list.innerHTML = `<p class="lead">${versionLine()}</p>${newsList()}<p class="address">Your saved games carry over from one version to the next.</p>`;
    card.append(list, button("Back", () => go("home")));
    return card;
  }
  if (page === "install") {
    card.classList.add("wide");
    heading("Add to your device");
    installPage(card, button, ADDRESS, "Siege Party 3D", () => { screenKey = ""; });
    card.append(button("Back", () => go("home")));
    return card;
  }
  card.innerHTML = `${EMBLEM}<h1 class="title">Siege Party${use3d ? ` <span class="v3">3D</span>` : ""}</h1><p class="motto">Gather, build and march to war</p>`;
  if (notice) para(notice);
  // a page from a world server: the world first
  if (worldHere()) card.append(worldSection(button, makeWorld, redraw));
  card.append(button("Start game", () => (choices.kind === "shared" ? startShared() : startComputer()), quickLine(), "go"));
  // carry on: the newest of the game kept automatically and your own save, or pick between them
  const kept = (["auto", "save", "prev"] as Slot[]).map((slot) => ({ slot, info: savedInfo(slot) })).filter((k) => k.info);
  const latest = kept.sort((a, b) => b.info!.at - a.info!.at)[0];
  if (latest) {
    card.append(button("Resume game", () => (kept.length > 1 ? go("resume") : loadSaved(latest.slot)), `${latest.info!.line} · ${when(latest.info!.at)}`, "go"));
  }
  card.append(
    button("New game", () => go("new"), "against computers, on one screen, or online", "go"),
    button("Settings", () => go("settings"), `${mapName()}${choices.islands ? " · islands" : ""} · ${REVEALS[choices.reveal]![0].toLowerCase()} map · sound ${sim.sound ? "on" : "off"}`),
  );
  const help = document.createElement("div");
  help.className = "pair";
  help.append(
    button("How to play", () => go("howto"), "first steps and every rule"),
    button("Add to your device", () => go("install"), standalone() ? "added ✓" : "full screen, even offline"),
  );
  card.append(help);
  const ver = document.createElement("p");
  ver.className = "version";
  ver.innerHTML = `${news.fresh ? "<b>Updated</b> · " : ""}${versionLine()} · <a href="#">What's new</a>`;
  ver.querySelector("a")!.addEventListener("click", (e) => { e.preventDefault(); go("news"); });
  card.append(ver);
  return card;
}

/** how much of the map to start with: the chip, and what it means */
const REVEALS: [string, string][] = [
  ["Hidden", "Explore to see the land. Others' towns and armies are seen only near your own people."],
  ["Shown", "The whole map is shown from the start, with every town on it. Armies are still seen only near your own people."],
  ["All visible", "Everything is in sight all game, armies too: no fog."],
];

/** what Start game will begin: the last kind of game set up */
function quickLine() {
  const map = mapName() + (choices.islands ? " · islands" : "");
  if (choices.kind === "shared") return choices.coop ? `${choices.players} on one screen, one kingdom, vs ${choices.foes} computer${choices.foes > 1 ? "s" : ""} · ${map}` : `${choices.players} players on one screen · ${map}`;
  return `vs ${choices.computers} computer${choices.computers > 1 ? "s" : ""} · ${LEVELS[choices.level]} · ${map}`;
}

/** A new world for the world server: set up here (with the map in Settings) and sent to it packed. */
function makeWorld(people: number, computers: number, level: number, style: number) {
  const count = people + computers;
  const setup: Setup = { ai: Array.from({ length: count }, (_, p) => p >= people), styles: stylesFor(count, [style]), level, reveal: choices.reveal };
  newGame(count);
  begin(sim, "online", count, setup);
  const text = packGame(sim, { mode: "online", count, setup });
  // (the server sends it back to play)
  sim.phase = "menu";
  sim.mode = null;
  return text;
}

/** Ends the world for everyone: a second press, to be sure. */
let endSure = 0;
function endWorldButton() {
  const sure = performance.now() - endSure < 4000;
  return button(sure ? "Press again to end it" : "End the world for everyone", () => {
    if (!sure) {
      endSure = performance.now();
      screenKey = "";
      setTimeout(() => { screenKey = ""; }, 4100);
      return;
    }
    endWorld();
  }, sure ? "the battle stops for everyone (it is kept on the server)" : "to start a new one");
}

worldConnect({
  changed: () => { if (sim.phase === "menu") screenKey = ""; },
  start: (link, first) => { notice = ""; guestStart(link, first); },
  ended: (why) => toMenu(why),
  lost: (on) => { sim.note[me] = { text: on ? "Lost the world server: reconnecting…" : "Back in the world", t: on ? 9999 : 3 }; sim.uiDirty = true; },
});

function startComputer() {
  const count = choices.computers + 1;
  start("solo", count, { styles: stylesFor(count, [choices.style]), level: choices.level });
}

function startShared() {
  if (!bigScreen()) choices.players = 2;
  if (!choices.coop) return start("duel", choices.players, { styles: choices.seats.slice(0, choices.players) });
  // co-op: everyone runs one kingdom, against computers
  const foes = Math.max(1, Math.min(MAX_SEATS - choices.players, choices.foes));
  const count = 1 + foes;
  start("duel", count, {
    ai: Array.from({ length: count }, (_, p) => p > 0),
    styles: stylesFor(count, [choices.seats[0]!]),
    level: choices.level,
    partners: Array.from({ length: choices.players - 1 }, () => 0),
  });
}

const soundButton = () => button(`Sound: ${sim.sound ? "on" : "off"}`, () => { sim.sound = !sim.sound; setMuted(!sim.sound); screenKey = ""; });

function drawOverlay() {
  const want = sim.phase === "play" ? "" : sim.phase;
  const key = `${want}|${sim.sound}|${sim.winner}|${editing}|${page}`;
  if (key === screenKey) return;
  screenKey = key;
  if (want !== "pause") pauseHelp = false;
  const scroll = overlay.scrollTop;
  overlay.hidden = !want;
  overlay.className = want;
  overlay.replaceChildren();
  if (!want) return;
  if (want === "menu" && editing) {
    const preview3d = use3d ? (c: HTMLCanvasElement) => {
      try {
        return new MapPreview(c);
      } catch {
        return null;
      }
    } : undefined;
    overlay.append(mapEditor({ button, bigScreen: bigScreen(), preview3d, close: () => { editing = false; screenKey = ""; } }));
    return;
  }
  if (want === "menu") {
    overlay.append(menuCard());
    overlay.scrollTop = scroll;
    return;
  }
  const card = document.createElement("div");
  card.className = "card";
  if (want === "pause" && pauseHelp === "road") {
    card.classList.add("wide");
    card.innerHTML = `<h2>Your road ahead</h2><div class="guide">${shared() ? roadmap() : roadmap(sim, me)}</div>`;
    card.append(button("Back to the game", () => { pauseHelp = false; screenKey = ""; overlay.scrollTop = 0; }, "", "go"));
  } else if (want === "pause" && pauseHelp) {
    card.classList.add("wide");
    card.innerHTML = `<h2>How to play</h2>${howToPlay("zoom")}`;
    card.append(button("Back to the game", () => { pauseHelp = false; screenKey = ""; overlay.scrollTop = 0; }, "", "go"));
  } else if (want === "pause") {
    card.innerHTML = `<h2>Paused</h2>`;
    card.append(button("Resume", () => { savedNote = ""; pause(); }, "", "go"));
    if (sim.mode !== "online") {
      const mine = savedInfo("save");
      card.append(button(savedNote || "Save game", () => {
        savedNote = saveGame("save", sim, lastGame) ? "Saved ✓" : "No room to save here";
        screenKey = "";
      }, savedNote ? "" : mine ? `replaces your save from ${when(mine.at)}` : "keep this game to carry on later"));
      if (mine && !savedNote) card.append(button("Load saved game", () => loadSaved("save"), `${mine.line} · saved ${when(mine.at)}`));
    }
    if (!hostLink) card.append(button("New game", () => { savedNote = ""; start(lastGame.mode, lastGame.count, lastGame.setup); }, "a new map, the same players"));
    card.append(button("Your road ahead", () => { pauseHelp = "road"; screenKey = ""; overlay.scrollTop = 0; }, shared() ? "what to do in each age" : "what to do next, and what the next age needs"));
    card.append(button("How to play", () => { pauseHelp = "help"; screenKey = ""; overlay.scrollTop = 0; }, "controls and every rule"));
    card.append(button(sim.mode === "online" ? (inWorld() ? "Leave the world" : hostLink ? "Leave the game" : "End the game for everyone") : "Main menu", () => toMenu(), inWorld() ? "it carries on while anyone is in it, and waits when all have gone" : ""), soundButton());
    if (inWorld()) card.append(endWorldButton());
    const ver = document.createElement("p");
    ver.className = "version";
    ver.textContent = versionLine();
    card.append(ver);
  } else {
    const won = (p: PlayerId) => !!(sim.winners & (1 << sim.lead[p]));
    const verdict = (p: PlayerId) => (won(p) ? "Victory!" : sim.winner === -1 && sim.mode !== "solo" && !sim.ai.some(Boolean) ? "Draw" : "Defeat");
    const names = IDS.slice(0, sim.count).filter(won).map((p) => SEATS[p].name);
    const line = names.length ? `${names.join(" & ")} ${names.length > 1 ? "win" : "wins"}!` : "Nobody wins";
    if (!shared()) card.innerHTML = `<h2>${verdict(me)}</h2>${names.length > 1 || !won(me) ? `<p>${line}</p>` : ""}`;
    else if (sim.partners) card.innerHTML = `<h2 class="flip">${verdict(0)}</h2><h2>${verdict(0)}</h2>`;
    else if (sim.count === 2) card.innerHTML = `<h2 class="flip">${verdict(1)}</h2><h2>${verdict(0)}</h2>`;
    else card.innerHTML = `<h2 class="flip">${line}</h2><h2>${line}</h2>`;
    card.append(statsTable());
    if (inWorld()) card.append(endWorldButton());
    else if (hostLink) {
      const wait = document.createElement("p");
      wait.textContent = "The host can start a rematch.";
      card.append(wait);
    } else card.append(button("Rematch", () => start(lastGame.mode, lastGame.count, lastGame.setup), "", "go"));
    card.append(button("Main menu", () => toMenu()));
  }
  overlay.append(card);
}

/** The end of a match: each kingdom's record side by side, the best in each row picked out. */
function statsTable() {
  const kings = IDS.slice(0, sim.count);
  const clock = (t?: number) => (t === undefined ? "—" : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`);
  type Row = [string, (s: (typeof sim.stats)[number]) => number | undefined, "high" | "low", ((v: number | undefined) => string)?];
  const rows: Row[] = [
    ["Food gathered", (s) => s.gathered.food, "high"],
    ["Wood gathered", (s) => s.gathered.wood, "high"],
    ["Gold gathered", (s) => s.gathered.gold, "high"],
    ["Stone gathered", (s) => s.gathered.stone, "high"],
    ["Folk trained", (s) => s.folk, "high"],
    ["Soldiers trained", (s) => s.soldiers, "high"],
    ["Ships built", (s) => s.ships, "high"],
    ["Biggest army", (s) => s.peak, "high"],
    ["Enemies defeated", (s) => s.killed, "high"],
    ["Units lost", (s) => s.lost, "low"],
    ["Buildings raised", (s) => s.built, "high"],
    ["Wall pieces", (s) => s.walls, "high"],
    ["Buildings destroyed", (s) => s.razed, "high"],
    ["Buildings lost", (s) => s.fallen, "low"],
    ["Upgrades", (s) => s.techs, "high"],
    ["Town age at", (s) => s.ages[0], "low", clock],
    ["Castle age at", (s) => s.ages[1], "low", clock],
  ];
  const wrap = document.createElement("div");
  wrap.className = "stats";
  const table = document.createElement("table");
  const head = document.createElement("tr");
  head.append(document.createElement("th"));
  for (const k of kings) {
    const th = document.createElement("th");
    const mine = !shared() && sim.lead[me] === k;
    th.textContent = `${sim.winners & (1 << k) ? "★ " : ""}${mine ? "You" : SEATS[k].name}`;
    th.style.color = SEATS[k].main;
    head.append(th);
  }
  table.append(head);
  for (const [label, get, better, show] of rows) {
    const vals = kings.map((k) => get(sim.stats[k]!));
    const known = vals.filter((v): v is number => v !== undefined);
    // nothing to compare: nobody did it
    if (!known.length || known.every((v) => v === 0)) continue;
    const best = better === "high" ? Math.max(...known) : Math.min(...known);
    const split = new Set(known).size > 1 || known.length < vals.length;
    const tr = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = label;
    tr.append(name);
    vals.forEach((v) => {
      const td = document.createElement("td");
      td.textContent = show ? show(v) : String(Math.round(v ?? 0));
      if (split && v === best) td.className = "best";
      tr.append(td);
    });
    table.append(tr);
  }
  wrap.append(table);
  return wrap;
}

function pause() {
  if (hostLink) hostLink.send({ t: "cmd", c: { t: "pause" } });
  else {
    togglePause(sim);
    flush();
  }
}

handlers.set($("#pause"), pause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && sim.phase === "play" && !hostLink) pause();
});
let resizeQueued = false;
window.addEventListener("resize", () => {
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => { resizeQueued = false; layout(); });
});

if (typeof ResizeObserver !== "undefined") {
  const watch = new ResizeObserver(() => {
    if (panels.some((q) => seated(q.p) && (q.canvas.parentElement!.clientWidth !== q.w || q.canvas.parentElement!.clientHeight !== q.h))) layout();
  });
  for (const q of panels) watch.observe(q.canvas.parentElement!);
}

let last = performance.now();
let hudAt = 0;
let netAt = 0;
let miniAt = 0;
let was = sim.phase;
let worldShown = "";
function frame(now: number) {
  if (!use3d) groundFrame();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (hostLink) guestTick(sim, dt);
  else for (let left = dt; left > 0; left -= 1 / 30) step(sim, Math.min(left, 1 / 30));
  chatShown(sim.mode === "online" && sim.phase !== "menu");
  // keep the game every two minutes; a finished game isn't kept
  if (sim.phase === "play" && sim.clock - autoAt > 120) autoSave();
  if (sim.phase === "end" && autoAt >= 0) {
    forget("auto");
    autoAt = -1;
  }
  soundscape(sim, localSeats(), dt, sim.sound && sim.phase === "play");
  for (const name of sim.fxQueue.splice(0)) {
    if (remotes.length && heard.length < 6) heard.push(name);
    if (sim.sound) playSfx(name);
  }
  if (remotes.length && sim.phase !== "menu" && now - netAt > 100) {
    netAt = now;
    flush();
  }
  if (sim.phase === "end" && was !== "end" && sim.sound) playSfx(!shared() && !(sim.winners & (1 << sim.lead[me])) ? "lose" : "win");
  was = sim.phase;
  drawOverlay();
  if (sim.phase !== "menu") {
    desk(dt);
    for (const q of panels) {
      if (!seated(q.p)) continue;
      q.gone.hidden = !sim.out[q.p];
      q.root.classList.toggle("out", sim.out[q.p]);
      if (q.v3?.lost) {
        // the graphics were taken away (the tab slept, or the device ran short): start a fresh view
        q.v3.canvas.remove();
        q.v3 = null;
        layout();
      }
      if (q.v3) {
        q.v3.render(sim, q.p, q.zoom);
        q.v3.overlay(q.fg, sim, q.p, (u) => unitStats(sim, u.owner, u.kind).hp);
        q.v3.nightLights(q.fg, sim, q.p, now);
        drawWeather(q.fg, sim, q.w, q.h, now);
      } else render(q.g, q.fg, sim, q.p, q.w, q.h, q.zoom, (u) => unitStats(sim, u.owner, u.kind).hp);
    }
    drawBoxes();
    if (now - miniAt > 250) {
      miniAt = now;
      for (const q of panels) if (seated(q.p)) renderMini(q.mini.getContext("2d")!, sim, q.p, undefined, q.v3?.footprint());
    }
    if (sim.uiDirty || now - hudAt > 150) {
      hudAt = now;
      sim.uiDirty = false;
      const snap = takeSnap(sim);
      for (const p of IDS) if (seated(p)) hud(p, snap.players[p]);
    }
  }
  const mm = Math.floor(sim.clock / 60);
  $("#clock").textContent = `${mm}:${String(Math.floor(sim.clock % 60)).padStart(2, "0")}`;
  const line = sim.phase === "menu" ? "" : worldLine(sim);
  if (line !== worldShown) {
    const el = $("#world");
    el.textContent = worldShown = line;
    // too long for a narrow screen: leave out the day
    if (el.scrollWidth > el.clientWidth + 1) el.textContent = worldLine(sim, true);
  }
  requestAnimationFrame(frame);
}
layout();
requestAnimationFrame(frame);
