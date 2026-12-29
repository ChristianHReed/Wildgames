/**
 * Mouse and keyboard, for a game that asks for it (`setting.keyMap`): what each key and mouse button does, changed in
 * ☰ ▸ ⌨️ Keys and mouse, and the screen while they are in use. Elsewhere the page's own few keys hold.
 *
 *  - Looking: a click on the world catches the pointer (pointer lock), and the mouse looks round. Whatever needs a
 *    pointer (a menu, the map, build mode) lets it go and the world takes it back after; Esc lets go and opens the menu.
 *    Where a browser can't catch it, or you turn that off, you drag to look, as before.
 *  - Keys: one listener on the way down (capture), so no other handler on the page answers the same key. A key does one
 *    thing on foot and may do another at a boat's helm, where the helm's comes first. `ALSO` are second keys that hold
 *    as long as nothing of yours is on them. Build mode keeps keys of its own (game/build.ts).
 *  - Screen: `body.kb-on`, and the buttons that stay carry their keys (CSS variables, like a controller's: padmap.ts).
 *    On a touch screen it comes with the first key or mouse and goes with the first touch.
 *
 * Kept on the device, outside the games' own keys, like the controller's buttons.
 */
import { setting } from "../game/setting";
import { menuBack, menuMove, menuOpen, menuPress } from "./pads";
import { panelCss, padUi, padUiOn } from "./padmap";
import type { PadAct } from "./scene";

type Move = "fwd" | "back" | "left" | "right" | "jump" | "run";
type Once = "use" | "act" | "act2" | "way" | "guard" | "crouch" | "whistle" | "toolPrev" | "toolNext" | "tools" | "off" | "seed"
  | "bag" | "map" | "quests" | "ranks" | "build" | "emotes" | "chat" | "cam" | "sailUp" | "sailDown" | "anchor";
export type KeyDo = Move | Once;
/** what the game is asked for (a controller's words for it where there are any) */
export type KeyAsk = PadAct | "use" | "way" | "cam" | "menu" | "emotes" | "chat";
type Row = { id: KeyDo; name: string; sub?: string };
const FOOT: readonly Row[] = [
  { id: "fwd", name: "Walk forward", sub: "Climb up, row, haul in the sheet" }, { id: "back", name: "Walk back" }, { id: "left", name: "Walk left" }, { id: "right", name: "Walk right" },
  { id: "run", name: "Run", sub: "Hold" }, { id: "jump", name: "Jump", sub: "Dodge in a fight, gallop on a horse" }, { id: "crouch", name: "Crouch" },
];
const HANDS: readonly Row[] = [
  { id: "use", name: "Use what's in your hand", sub: "Strike, or hold for a heavy blow. Hold to draw the bow or aim a throw" },
  { id: "guard", name: "Guard", sub: "Hold" },
  { id: "act", name: "Main action", sub: "The big button: talk, pick up, open, get in" }, { id: "act2", name: "Second action" }, { id: "way", name: "Doors and ladders" },
  { id: "toolPrev", name: "Previous tool" }, { id: "toolNext", name: "Next tool" }, { id: "tools", name: "Choose what to hold" }, { id: "off", name: "Your other hand" }, { id: "seed", name: "Next kind of seed" },
  { id: "whistle", name: "Whistle for your horse" },
];
const SCREEN: readonly Row[] = [
  { id: "bag", name: "Backpack" }, { id: "map", name: "Map" }, { id: "quests", name: "Quests" }, { id: "ranks", name: "Ranks and road maps" }, { id: "build", name: "Build mode" },
  { id: "cam", name: "Change the view" }, { id: "emotes", name: "Emotes" }, { id: "chat", name: "Chat with friends online" },
];
const HELM: readonly Row[] = [{ id: "sailUp", name: "More sail" }, { id: "sailDown", name: "Less sail" }, { id: "anchor", name: "Anchor" }];
const ALL = [...FOOT, ...HANDS, ...SCREEN, ...HELM], isHelm = (a: KeyDo) => HELM.some((r) => r.id === a), nameOf = (a: KeyDo) => ALL.find((r) => r.id === a)!.name;

/** (a key by its place on the board, `KeyboardEvent.code`, so W A S D stay together on every layout; the mouse has codes of its own) */
const USUAL: Record<KeyDo, string> = {
  fwd: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", jump: "Space", run: "ShiftLeft", crouch: "KeyC",
  use: "Mouse0", guard: "Mouse2", act: "KeyE", act2: "KeyF", way: "KeyR", whistle: "KeyG", toolPrev: "WheelUp", toolNext: "WheelDown", tools: "KeyQ", off: "KeyX", seed: "KeyZ",
  bag: "KeyI", map: "KeyM", quests: "KeyL", ranks: "KeyK", build: "KeyB", cam: "KeyV", emotes: "KeyH", chat: "KeyY",
  sailUp: "KeyZ", sailDown: "KeyC", anchor: "KeyX",
};
const ALSO: Readonly<Record<string, KeyDo>> = { ArrowUp: "fwd", ArrowDown: "back", ArrowLeft: "left", ArrowRight: "right", ShiftRight: "run", Enter: "act", KeyO: "way", KeyJ: "guard", KeyT: "cam", Tab: "bag", Mouse1: "cam" };
/** build mode's own keys (game/build.ts), and the camera's and the walk's go on */
const BUILDS = new Set(["KeyR", "Escape", "Delete", "Backspace", "KeyL", "KeyK", "BracketLeft", "BracketRight", "Enter", "NumpadEnter"]);

// ── kept ──
const KEY = "voxel-keymap-1";
type Kept = { keys: Partial<Record<KeyDo, string | null>>; sens: number; flip: boolean; drag: boolean };
const kept: Kept = (() => {
  const k: Kept = { keys: {}, sens: 1, flip: false, drag: false };
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (!o || typeof o !== "object") return k;
    for (const { id } of ALL) { const c = o.keys?.[id]; if (c === null || (typeof c === "string" && /^\w{1,20}$/.test(c))) k.keys[id] = c; }
    if (Number.isFinite(o.sens)) k.sens = Math.max(0.25, Math.min(3, o.sens));
    k.flip = !!o.flip; k.drag = !!o.drag;
  } catch { /* private mode, or not ours */ }
  return k;
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode */ } };
export const keyOf = (a: KeyDo): string | null => (kept.keys[a] === undefined ? USUAL[a] : kept.keys[a]!);
/** what this key does here: at the helm hers come first */
function doOf(code: string, helm: boolean): KeyDo | null {
  if (helm) for (const r of HELM) if (keyOf(r.id) === code) return r.id;
  for (const r of ALL) if (!isHelm(r.id) && keyOf(r.id) === code) return r.id;
  return ALSO[code] ?? null;
}
const FIXED = (c: string) => c === "Escape" || /^(Digit|Numpad)\d$/.test(c) || /^(F\d+|Meta\w*|OS\w*|Control\w*|Alt\w*|ContextMenu|CapsLock)$/.test(c);
/** give a key to a; what had it takes a's old one. Returns what to say about it */
export function assignKey(a: KeyDo, code: string): string {
  if (FIXED(code)) return `${keyName(code)} can't be changed. Pick another`;
  const old = keyOf(a); if (old === code) return `${nameOf(a)} is already on ${keyName(code)}`;
  const holds = (x: KeyDo) => ["fwd", "back", "left", "right", "run", "jump", "guard", "use"].includes(x);
  if (code.startsWith("Wheel") && holds(a)) return `${nameOf(a)} needs a key you can hold down`;
  const rivals = ALL.map((r) => r.id).filter((x) => x !== a && keyOf(x) === code && isHelm(x) === isHelm(a));
  if (old?.startsWith("Wheel") && rivals.some(holds)) return `${keyName(code)} is ${nameOf(rivals.find(holds)!).toLowerCase()}, which can't go on the wheel. Move that first`;
  const set = (x: KeyDo, c: string | null) => { if (c === USUAL[x]) delete kept.keys[x]; else kept.keys[x] = c; };
  set(a, code); for (const x of rivals) set(x, old);
  save(); names();
  return `${nameOf(a)} is on ${keyName(code)}${rivals.length ? `, and ${rivals.map(nameOf).join(" and ")} ${old === null ? "has no key now" : `is on ${keyName(old)}`}` : ""}`;
}

// ── what the keys are called ──
const CALLED: Record<string, string> = { Mouse0: "Left click", Mouse1: "Middle click", Mouse2: "Right click", Mouse3: "Mouse back", Mouse4: "Mouse forward", WheelUp: "Wheel up", WheelDown: "Wheel down", Space: "Space", ShiftLeft: "Shift", ShiftRight: "Right Shift", Escape: "Esc",
  ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\" };
let layout: Map<string, string> | null = null;
/** (Chrome and Edge know what is printed on the key; elsewhere the name is the American one) */
export const keyName = (c: string | null): string => (c === null ? "Not set" : CALLED[c] && c.length > 9 ? CALLED[c]! : layout?.get(c)?.trim().toUpperCase() || CALLED[c] || c.replace(/^(Key|Digit)/, "").replace(/([a-z])([A-Z\d])/g, "$1 $2"));
const SHORT: Record<string, string> = { Mouse0: "L-click", Mouse1: "Mid", Mouse2: "R-click", WheelUp: "Wheel", WheelDown: "Wheel" };
const short = (c: string) => SHORT[c] ?? keyName(c);
/** `{act}` in a text: the key it is on */
export const withKeys = (s: string) => s.replace(/\{(\w+)\}/g, (m, a: string) => (ALL.some((r) => r.id === a) ? keyName(keyOf(a as KeyDo)) : m));

/** what is said for a thumb and a stick, said for keys and a mouse */
const SAID: readonly [RegExp, string][] = [
  [/Stick up to ride, all the way for a canter; Gallop to go flat out/, "{fwd} rides, with {run} for a canter, and {jump} goes flat out"],
  [/Stick up to walk on, all the way up to canter · Gallop to go flat out · down to stop and back up/, "{fwd} walks on, with {run} for a canter · {jump} goes flat out · {back} stops and backs up"],
  [/pull the stick down to back up/, "hold {back} to back up"],
  [/stick ↑ hauls in, ↓ eases/g, "{fwd} hauls in, {back} eases"], [/stick ↑/g, "{fwd}"], [/stick ↓/g, "{back}"], [/left\/right steers/g, "{left} and {right} steer"],
  [/(Row|Swim) with the move stick/, "$1 with {fwd} {left} {back} {right}"], [/[Mm]ove the stick/g, "walk"],
  [/Tap the ground, then again \(or ✓\) · tap a thing to move it/, "Point at the ground and click · R turns it · click a thing to move it"],
  [/Tap a ring, then again \(or ✓\) · tap/, "Point at a ring and click · click"],
  [/Tap a piece of yours, then again \(or ✓\) to take it down/, "Point at a piece of yours and click to take it down"],
  [/Tap, then again \(or ✓\) · pieces snap/, "Point and click · R turns it · pieces snap"],
  [/Tap (the ground|a ring) to set the ghost · tap again or ✓ to put it (up|down)/, "Point at $1 and click to put it $2"],
  [/Tap the ground or a piece to set the next one · tap again or ✓ to put it up · ↻ turns it/, "Point at the ground or a piece and click to put the next one up · R turns it"],
];
export const forKeys = (s: string) => (!on ? s : withKeys(SAID.reduce((t, [re, to]) => t.replace(re, to), s)).replace(/\b([Tt])ap(?:(s)|p(ed|ing))?\b/g, (_, T: string, s = "", e = "") => `${T === "T" ? "C" : "c"}lick${s}${e}`));

// ── the screen while they are in use ──
const SHOWN: readonly KeyDo[] = ["act", "act2", "way", "guard", "crouch", "jump", "bag", "map", "build", "ranks", "quests", "sailUp", "sailDown", "anchor"];
let on = false, host: KeyHost | null = null;
export const keysOn = () => on;
function names() {
  const s = document.body.style, put = (k: string, c: string | null) => { if (c === null) s.removeProperty(`--key-${k}`); else s.setProperty(`--key-${k}`, JSON.stringify(short(c))); };
  for (const a of SHOWN) put(a, keyOf(a)); put("menu", "Escape");
  s.setProperty("--key-tools", JSON.stringify(keyOf("toolNext")?.startsWith("Wheel") ? "Wheel, 1 to 9" : "1 to 9"));
}
function setOn(v: boolean) { if (v === on || !host) return; on = v; if (!v) { letGo(); free(); } document.body.classList.toggle("kb-on", v); host.changed(); }
/** the hints line: null while no key or mouse is in use */
export const keysSay = () => (!on || padUiOn() ? null : `${withKeys("{fwd} {left} {back} {right}: walk")} · ${looks() ? "mouse" : "drag"}: look · ${withKeys("{use}: use what you hold · {act}: action")} · Esc: menu`);

// ── playing ──
export type KeyHost = {
  canvas: HTMLElement; touch: boolean;
  /** on foot or aboard (not the overview) */
  walking(): boolean;
  ask(a: KeyAsk, down: boolean): void;
  /** the nth thing to hold (0: bare hands) */
  pick(n: number): void;
  /** the screen has come or gone, or a setting changed */
  changed(): void;
};
const held = new Map<string, KeyDo>();
let yaw = 0, pitch = 0, tapped = false, wheel = 0, wheelT = 0;
const has = (c: string) => document.body.classList.contains(c), helm = () => has("h-helm"), building = () => has("g-building");
/** somebody else has the keys: the builder tools, the touch controls being laid out, the character maker */
const away = () => has("g-dev") || has("tl-on") || !!document.getElementById("cc");
const typing = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.("input,textarea,select,[contenteditable]");
function letGo() { for (const [, a] of held) end(a); held.clear(); }
function end(a: KeyDo) { if (a === "use" || a === "act" || a === "act2" || a === "guard") host!.ask(a, false); }
function begin(a: KeyDo) {
  if (a === "jump") tapped = true;
  else if (a !== "fwd" && a !== "back" && a !== "left" && a !== "right" && a !== "run") host!.ask(a, true);
}
/** a menu's own button closes it too */
const CLOSES: Partial<Record<KeyDo, string>> = { bag: "#g-panel", quests: "#g-panel", ranks: "#g-panel", tools: "#g-tray", off: "#g-tray", map: "#h-map", emotes: "#s-tray" };
function press(code: string, e: Event): boolean {
  const a = doOf(code, helm());
  if (!a || held.has(code)) return !!a;
  const menu = menuOpen();
  if (menu && !["fwd", "back", "left", "right", "run"].includes(a)) { const c = CLOSES[a]; if (c && menu.matches(c)) { if (a === "map") host!.ask("map", true); else menuBack(menu); } return true; }
  if (building() && !["fwd", "back", "left", "right", "run", "jump", "cam", "toolPrev", "toolNext", "build"].includes(a)) return false;
  if (e.type !== "wheel") held.set(code, a);
  begin(a); if (e.type === "wheel") end(a);
  return true;
}
const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
function keydown(e: KeyboardEvent) {
  if (!host || away() || (e.isTrusted && typing(e) && !asking)) return;
  if (asking) { stop(e); if (e.repeat) return; if (e.code === "Escape") ask(null); else ask(null, assignKey(asking, e.code)); return; }
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; // (Ctrl+S saves: game/game.ts)
  setOn(true);
  const menu = menuOpen(), c = e.code === "NumpadEnter" ? "Enter" : e.code;
  if (c === "Escape") {
    if (building() && !menu) return;
    stop(e); if (e.repeat || performance.now() - freedAt < 250) return; // (some browsers send the key that let the pointer go)
    if (menu?.id === "h-map") host.ask("map", true); else if (menu) menuBack(menu); else host.ask("menu", true);
    return;
  }
  if (menu) {
    if (c === "Tab") return; // (from button to button, as anywhere)
    const dir = c === "ArrowUp" ? "u" : c === "ArrowDown" ? "d" : c === "ArrowLeft" ? "l" : c === "ArrowRight" ? "r" : null;
    if (dir) { stop(e); has("padmode") || document.body.classList.add("padmode"); menuMove(menu, dir); return; }
    if (c === "Enter" || c === "Space") { stop(e); if (!e.repeat && menu.contains(document.activeElement)) menuPress(menu); return; }
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(c), say = n && menu.querySelectorAll<HTMLElement>(".t-ans button")[+n[1]! - 1]; // (an answer, by its place)
    if (say) { stop(e); if (!e.repeat) say.click(); return; }
  } else {
    const n = /^(?:Digit|Numpad)(\d)$/.exec(c); if (n && !building()) { stop(e); if (!e.repeat) host.pick(+n[1]!); return; }
  }
  if (building() && BUILDS.has(c)) { if (e.code === "Enter" || !doOf(c, false) || BUILDS.has(c)) return; }
  if (press(c, e)) stop(e); else e.stopPropagation(); // (the page's old keys stay quiet: a Q changed the builder's brush)
}
function keyup(e: KeyboardEvent) {
  const c = e.code === "NumpadEnter" ? "Enter" : e.code, a = held.get(c);
  if (a) { held.delete(c); end(a); if (!typing(e)) e.preventDefault(); }
}

// ── the mouse ──
let refused = 0, freedAt = -1e9, byUs = false, want = false, asked = false;
const locked = () => !!host && document.pointerLockElement === host.canvas;
const canLock = () => !kept.drag && refused < 2 && "requestPointerLock" in HTMLElement.prototype;
/** does the mouse look by itself (or by dragging)? */
const looks = () => canLock();
/** may the pointer be caught now */
const mayLock = () => on && !!host && canLock() && host.walking() && !building() && !away() && !menuOpen() && !document.getElementById("t-ask");
function catchIt(sure: boolean) {
  if (asked || locked()) return; asked = true;
  const no = () => { asked = false; if (sure && !want) refused++; if (sure && refused === 2) host!.changed(); }; // (never once let: this page can't, so dragging looks)
  try { const p = host!.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.then?.(() => { asked = false; }, no); if (!p?.then) setTimeout(() => { if (asked) no(); }, 400); } catch { no(); }
}
function free() { if (locked()) { byUs = true; document.exitPointerLock(); } }
function lockChanged() {
  asked = false; const l = locked(); document.body.classList.toggle("km-look", l);
  if (l) { want = true; byUs = false; return; }
  freedAt = performance.now(); held.forEach((a, c) => { if (/^Mouse/.test(c)) { held.delete(c); end(a); } });
  // (Esc let it go, not this page and not another window: the menu)
  if (!byUs && document.hasFocus() && host && !menuOpen() && !away()) host.ask("menu", true);
  byUs = false;
}
function mousedown(e: PointerEvent | MouseEvent) {
  const stop = (e: Event) => { if (e.type === "mousedown") e.preventDefault(); e.stopPropagation(); }; // (a pointerdown put a stop to sends no mousedown after it)
  if (asking && e.type === "mousedown") { // (the left button works the panel as ever: a click on the row itself gives it that button)
    if (e.button || (e.target as HTMLElement).dataset?.a === asking) { stop(e); ask(null, assignKey(asking, `Mouse${e.button}`)); swallow = true; } return;
  }
  if (!host || e.target !== host.canvas || !on || away()) return;
  if (locked()) { stop(e); if (e.type === "mousedown") press(`Mouse${e.button}`, e); return; }
  if (mayLock()) { stop(e); if (e.type === "mousedown") catchIt(true); }
}
let swallow = false;
/** each frame, before the player moves: what the keys and the mouse ask for (added to a stick's and a controller's) */
export function keyFrame() {
  const is = (a: Move) => { for (const v of held.values()) if (v === a) return 1; return 0; };
  const o = { fwd: is("fwd") - is("back"), right: is("right") - is("left"), jump: tapped || !!is("jump"), run: !!is("run"), yaw, pitch };
  yaw = pitch = 0; tapped = false;
  if (!host) return o;
  if (locked()) { if (!mayLock()) { letGo(); free(); } }
  else if (want && !asked && mayLock() && document.hasFocus() && !tried) { tried = true; catchIt(false); } // (the menu is shut again; a browser may want a click first)
  if (menuOpen() || building() || locked()) tried = false;
  document.body.classList.toggle("km-free", on && !locked() && mayLock() && !padUiOn());
  return o;
}
let tried = false;
export function startKeys(h: KeyHost) {
  if (!setting.keyMap || host) return;
  host = h;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  for (const [id, text] of [["km-dot", ""], ["km-hint", "🖱️ Click to look around"]] as const) { const e = document.createElement("div"); e.id = id; e.textContent = text; document.body.appendChild(e); }
  names(); (navigator as unknown as { keyboard?: { getLayoutMap?(): Promise<Map<string, string>> } }).keyboard?.getLayoutMap?.().then((m) => { layout = m; names(); host?.changed(); }, () => {});
  addEventListener("keydown", keydown, true); addEventListener("keyup", keyup, true);
  addEventListener("blur", () => letGo());
  addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") { setOn(true); mousedown(e); } else if (h.touch) setOn(false); }, true);
  addEventListener("mousedown", (e) => { if (on) mousedown(e); }, true);
  addEventListener("click", (e) => { if (swallow) { swallow = false; stop(e); } }, true);
  addEventListener("contextmenu", (e) => { if (asking || swallow || locked()) { e.preventDefault(); swallow = false; } }, true);
  addEventListener("mouseup", (e) => { const c = `Mouse${e.button}`, a = held.get(c); if (a) { held.delete(c); end(a); } if (swallow) setTimeout(() => { swallow = false; }, 50); }, true);
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !on && Math.abs(e.movementX) + Math.abs(e.movementY) > 0) setOn(true); }, true);
  addEventListener("mousemove", (e) => {
    if (!locked()) return;
    if (padUiOn() && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) padUi(null);
    const cap = (v: number) => Math.max(-200, Math.min(200, v)), k = 0.0024 * kept.sens; // (a browser now and then sends one great leap)
    yaw -= cap(e.movementX) * k; pitch -= cap(e.movementY) * k * (kept.flip ? -1 : 1);
  });
  addEventListener("wheel", (e) => {
    const dir = e.deltaY > 0 ? "WheelDown" : "WheelUp";
    if (asking && e.deltaY) { stop(e); ask(null, assignKey(asking, dir)); return; }
    if (!on || e.target !== h.canvas || !h.walking() || away() || menuOpen()) return;
    stop(e);
    const t = performance.now(); if (t - wheelT > 250) wheel = 0; wheelT = t; // (a trackpad sends many small steps: one tool for each notch's worth)
    wheel += e.deltaMode ? Math.sign(e.deltaY) * 60 : Math.max(-60, Math.min(60, e.deltaY)); if (Math.abs(wheel) < 50) return; wheel = 0;
    press(dir, e);
  }, { capture: true, passive: false });
  document.addEventListener("pointerlockchange", lockChanged);
  if (!h.touch) setOn(true);
}

// ── the panel ──
let panel: HTMLElement | null = null, asking: KeyDo | null = null, said = "";
function ask(a: KeyDo | null, say = "") { asking = a; said = say; fill(); }
export function openKeyPanel(show = true) {
  if (!panel) { panel = document.createElement("div"); panel.id = "km"; panel.className = "g-glass"; document.body.appendChild(panel); panel.addEventListener("pointerdown", (e) => e.stopPropagation()); }
  asking = null; said = ""; panel.classList.toggle("on", show); if (show) draw();
}
function draw() {
  const P = panel!; P.replaceChildren();
  const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, text = "", cls = "") => { const e = document.createElement(tag); e.textContent = text; e.className = cls; to.appendChild(e); return e; };
  const h = add(P, "h3"); add(h, "span", "⌨️ Keys and mouse");
  const x = add(h, "button", "✕"); x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => openKeyPanel(false));
  add(P, "p", "", "say").setAttribute("aria-live", "polite");
  const set = (name: string, sub: string, text: () => string, go: () => void) => { const d = add(P, "div", "", "row"), t = add(d, "div", name); add(t, "small", sub); const b = add(d, "button", text()); b.addEventListener("click", () => { go(); save(); b.textContent = text(); host?.changed(); }); };
  add(P, "h4", "Looking around");
  const SENS = [0.5, 0.75, 1, 1.35, 1.8, 2.4];
  set("Mouse speed", "How fast you turn", () => `${SENS.reduce((n, s, i) => (Math.abs(s - kept.sens) < Math.abs(SENS[n]! - kept.sens) ? i : n), 0) + 1} of ${SENS.length}`, () => { kept.sens = SENS.find((s) => s > kept.sens + 0.01) ?? SENS[0]!; });
  set("Up and down", "Which way the view tips", () => (kept.flip ? "Flipped" : "Usual"), () => { kept.flip = !kept.flip; });
  set("The mouse looks", "By itself after a click, or only while you drag", () => (kept.drag ? "By dragging" : "By itself"), () => { kept.drag = !kept.drag; refused = 0; want = false; });
  for (const [title, rows] of [["Getting about", FOOT], ["Your hands", HANDS], ["Menus and view", SCREEN], ["At a boat's helm", HELM]] as const) {
    add(P, "h4", title);
    for (const r of rows) {
      const d = add(P, "div", "", "row"), t = add(d, "div", r.name); if (r.sub) add(t, "small", r.sub);
      const b = add(d, "button"); b.dataset.a = r.id; b.setAttribute("aria-label", `${r.name}: change the key`);
      b.addEventListener("click", () => ask(asking === r.id ? null : r.id));
    }
  }
  add(P, "h4", "These stay as they are");
  add(P, "p", "Esc opens the menu and shuts what is open. 1 to 9 take what you carry in hand, 0 empties your hands. The arrows walk too, and move about in menus. Ctrl+S saves. In build mode: R turns, [ and ] choose, Delete puts away, L changes what you build, Ctrl+Z takes back.");
  add(add(P, "div", "", "foot"), "button", "Reset to the usual keys").addEventListener("click", () => { kept.keys = {}; save(); names(); host?.changed(); ask(null, "Every key is back to usual"); });
  fill();
}
function fill() {
  if (!panel) return;
  panel.querySelector(".say")!.textContent = asking ? `Press a key or a mouse button for: ${nameOf(asking)}. Left click: click it again. Esc: leave it` : said || "Pick one, then press the key or mouse button you want for it.";
  for (const b of panel.querySelectorAll<HTMLElement>("[data-a]")) {
    const a = b.dataset.a as KeyDo, t = a === asking ? "Press…" : keyName(keyOf(a)); if (b.textContent !== t) b.textContent = t;
    b.classList.toggle("ask", a === asking); b.classList.toggle("none", keyOf(a) === null && a !== asking);
  }
  host?.changed();
}

const K = "body.kb-on:not(.pad-on)", glyph = (sel: string, a: string) => `${K} ${sel}::after{content:var(--key-${a},none)}`;
const CHIP = "box-sizing:border-box;background:#f3e7c6;color:#2a1a08;text-align:center;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.45);pointer-events:none";
const CSS = `${panelCss("#km")}
/* the thumb stick goes, and each button that stays says its key */
html body.walk.kb-on:not(.pad-on) #touch{display:block}html ${K} #base{display:none!important}html body.h-helm.kb-on:not(.pad-on) #touch{display:none}
html body.g-on.walk.kb-on:not(.pad-on) #jump{right:calc(266px + var(--sr))!important;bottom:calc(43px + var(--sb))!important;width:60px;height:60px;padding:0;font-size:12px}
${glyph("#g-act", "act")}${glyph("#g-act2", "act2")}${glyph("#g-way", "way")}${glyph("#g-guard", "guard")}${glyph("#g-crouch", "crouch")}${glyph("#jump", "jump")}${glyph("#g-bag", "bag")}${glyph("#g-menu", "menu")}${glyph("#g-build-btn", "build")}${glyph("#w-way", "map")}${glyph("#g-badge", "ranks")}${glyph("#g-tool", "tools")}
${glyph('#h-rig [data-a="sail-up"]', "sailUp")}${glyph('#h-rig [data-a="sail-down"]', "sailDown")}${glyph('#h-rig [data-a="anchor"]', "anchor")}${glyph('#h-rig [data-a="map"]', "map")}
${K} :is(#g-act,#g-act2,#g-way,#g-guard,#g-crouch,#jump)::after{position:absolute;left:50%;top:-13px;transform:translateX(-50%);min-width:22px;height:22px;padding:0 7px;border-radius:7px;font:800 12px/22px system-ui,sans-serif;${CHIP}}
${K} :is(#g-bag,#g-menu,#g-build-btn,#h-rig .side button)::after{position:absolute;left:-6px;top:-5px;min-width:17px;height:17px;padding:0 4px;border-radius:5px;font:800 10.5px/17px system-ui,sans-serif;${CHIP}}
${K} :is(#g-bag,#g-menu,#g-build-btn,#h-rig .side button){position:relative}
html ${K} #g-menu::after{left:auto!important;right:-5px}
${K} #w-way::after{position:absolute;right:-24px;top:9px;min-width:17px;height:17px;padding:0 4px;border-radius:5px;font:800 10.5px/17px system-ui,sans-serif;${CHIP}}
${K} #g-badge::after{position:absolute;right:-7px;top:-7px;min-width:17px;height:17px;padding:0 4px;border-radius:5px;font:800 10.5px/17px system-ui,sans-serif;${CHIP}}
${K} #h-rig .lever button::after{margin-left:4px;padding:0 5px;border-radius:5px;font:800 11px/16px system-ui,sans-serif;${CHIP}}
${K} #g-tool::after{order:9;align-self:center;padding:0 7px;border-radius:7px;font:800 11px/20px system-ui,sans-serif;${CHIP}}
/* the talk's answers by number */
${K} .t-ans{counter-reset:a}${K} .t-ans button{counter-increment:a}${K} .t-ans button::before{content:counter(a) "  ";opacity:.6;font-weight:800;white-space:pre}
/* where the mouse points, once it looks by itself; before that, how to begin */
#km-dot{display:none;position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.45);opacity:.85;pointer-events:none;z-index:3}
body.km-look.walk #km-dot{display:block}body:has(#g-aim.on) #km-dot{display:none}
#km-hint{display:none;position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);padding:9px 16px;border-radius:14px;background:rgba(14,28,37,.82);color:#f8f6ed;font:700 15px system-ui,sans-serif;pointer-events:none;z-index:4}
body.km-free:not(.g-tut) #km-hint{display:block}
@media(max-width:900px){#km-hint{bottom:auto;top:62%}}
`;
