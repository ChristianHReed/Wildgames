/**
 * Game controllers: every controller the browser reports with the standard layout (Xbox, PlayStation, Switch Pro,
 * Steam Deck, most handhelds), read once a frame. Ported from the engine's controller script (engine/gamepad.js):
 * the same button numbers, dead zone and menu moves. Unlike that script, each controller is read on its own, so
 * that several people can play at one screen (farm/coop.ts), and nothing here pretends to be a keyboard.
 *
 * In menus (any panel, the ☰ list, the character maker, Play together) the d-pad or left stick moves between buttons,
 * A presses, B goes back. The focused button gets a yellow ring while a controller is in use.
 */

/** standard layout: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View/Select, 9 Menu/Start, 10 L3, 11 R3, 12-15 d-pad up, down, left, right */
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 } as const;
const DZ = 0.2;
const ax = (v: number) => (Math.abs(v) < DZ ? 0 : (v - Math.sign(v) * DZ) / (1 - DZ));

/** whose controller: the face buttons are printed differently (and Nintendo's A and B sit the other way round) */
export type Family = "xbox" | "switch" | "playstation" | "other";
export const familyOf = (id: string): Family =>
  /nintendo|joy-?con|pro controller|057e/i.test(id) ? "switch" : /xbox|xinput|045e/i.test(id) ? "xbox" : /playstation|dualsense|dualshock|wireless controller|054c/i.test(id) ? "playstation" : "other";
/** a single Joy-Con held sideways (one small stick, no second one to look with) */
const joyConAlone = (id: string) => /joy-?con/i.test(id) && !/\(l\/r\)|l\+r|pair|charging grip|dual/i.test(id);

// ── A and B the right way round (a device setting, kept outside the game's `cozy-` keys) ──
const SWAP_KEY = "voxel-pads-1";
let swaps: Record<string, boolean> = (() => { try { return JSON.parse(localStorage.getItem(SWAP_KEY) ?? "{}")?.swap ?? {}; } catch { return {}; } })();
/**
 * Whether a controller's buttons go by the letters printed on them rather than where they sit. A Switch controller
 * says A on its right button, where an Xbox one says B: browsers report buttons by place (0 = the bottom one), so a
 * Switch controller is swapped by default, and A jumps and confirms as its letter says. Anyone can flip it per
 * controller in Play together, for a browser that already reports them by letter.
 */
export const swapped = (id: string) => swaps[id] ?? familyOf(id) === "switch";
export function setSwapped(id: string, on: boolean) {
  swaps = { ...swaps, [id]: on };
  try { localStorage.setItem(SWAP_KEY, JSON.stringify({ swap: swaps })); } catch { /* private mode */ }
}

export type Pad = {
  /** the browser's number for it (stable while it stays connected) */
  index: number; name: string; id: string; family: Family;
  /** it has a second stick to look with (a lone Joy-Con, or a small pad, turns with its one stick instead) */
  look: boolean;
  lx: number; ly: number; rx: number; ry: number;
  b: boolean[];
  /** pressed this frame / let go this frame */
  down(k: number): boolean; up(k: number): boolean;
  /** any button or stick in use */
  any: boolean;
};

const prev = new Map<number, boolean[]>();
/** every connected controller, read now (edges are against the last call) */
export function readPads(): Pad[] {
  const out: Pad[] = [];
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const g of list) {
    // (any controller with a stick and four buttons: a full pad, a Switch Pro, a pair of Joy-Cons, or one Joy-Con)
    if (!g || !g.connected || g.buttons.length < 4 || g.axes.length < 2) continue;
    const b = g.buttons.map((x) => x.pressed || x.value > 0.5), was = prev.get(g.index) ?? [];
    if (swapped(g.id)) { [b[0], b[1]] = [b[1]!, b[0]!]; [b[2], b[3]] = [b[3]!, b[2]!]; } // (by the printed letters)
    prev.set(g.index, b);
    const look = g.axes.length >= 4 && !joyConAlone(g.id);
    const lx = ax(g.axes[0] ?? 0), ly = ax(g.axes[1] ?? 0), rx = look ? ax(g.axes[2] ?? 0) : 0, ry = look ? ax(g.axes[3] ?? 0) : 0;
    out.push({
      index: g.index, name: g.id.split("(")[0]!.trim() || "Controller", id: g.id, family: familyOf(g.id), look,
      lx, ly, rx, ry, b,
      down: (k) => !!b[k] && !was[k], up: (k) => !b[k] && !!was[k],
      any: b.some(Boolean) || !!(lx || ly || rx || ry),
    });
  }
  return out;
}

// ── menus ──
/** the open menus, the one on top last */
const MENUS = ["#g-sheet.on", "#g-tray.on", "#g-panel.on", "#coop.on", "#pm.on", "#km.on", "#s-tray.on", "#s-chat.on", "#h-map.show", "#cc"];
export function menuOpen(): HTMLElement | null {
  let top: HTMLElement | null = null;
  for (const s of MENUS) { const e = document.querySelector<HTMLElement>(s); if (e && e.getBoundingClientRect().width > 0) top = e; }
  return top;
}
const vis = (e: HTMLElement) => {
  if ((e as HTMLButtonElement).disabled) return false;
  const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
  const s = getComputedStyle(e); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity !== 0;
};
const focusables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("button, input, select, a[href], [tabindex]:not([tabindex='-1'])")].filter(vis);
const centre = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; };
function move(root: HTMLElement, dir: "u" | "d" | "l" | "r") {
  const L = focusables(root); if (!L.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !L.includes(cur)) { L[0]!.focus(); L[0]!.scrollIntoView({ block: "nearest" }); return; }
  const c = centre(cur), dx = dir === "l" ? -1 : dir === "r" ? 1 : 0, dy = dir === "u" ? -1 : dir === "d" ? 1 : 0;
  let best: HTMLElement | null = null, bs = 1e9;
  for (const e of L) {
    if (e === cur) continue;
    const p = centre(e), vx = p[0] - c[0], vy = p[1] - c[1], along = vx * dx + vy * dy;
    if (along <= 4) continue;
    const sc = along + Math.abs(vx * dy - vy * dx) * 2.2;
    if (sc < bs) { bs = sc; best = e; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: "nearest" }); }
}
function press(root: HTMLElement) {
  const e = document.activeElement as HTMLElement | null;
  if (!e || !root.contains(e)) { move(root, "d"); return; }
  if (e instanceof HTMLSelectElement) { e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event("change", { bubbles: true })); return; }
  if (e instanceof HTMLInputElement && e.type !== "checkbox" && e.type !== "radio") { e.focus(); return; }
  e.click();
}
function back(root: HTMLElement) {
  if (root.id === "g-sheet") { document.getElementById("g-menu")?.click(); return; }
  if (root.id === "g-tray") { (document.querySelector("#g-tool .slot") as HTMLElement | null)?.click(); return; }
  if (root.id === "s-tray") { (document.querySelector("#s-btns button") as HTMLElement | null)?.click(); return; }
  const b = [...root.querySelectorAll<HTMLElement>("button")].find((x) => vis(x) && /^(✕|×|close|done|back|cancel)$/i.test((x.getAttribute("aria-label") ?? x.textContent ?? "").trim()));
  b?.click();
}

export { move as menuMove, press as menuPress, back as menuBack };
const nav = { t: 0, dir: null as null | "u" | "d" | "l" | "r", rep: false };
let css = false;
/** a controller in a menu: move, press, go back (`menuBtn`: the button that opens the ☰ list also shuts it). Returns true when a menu is open (the game then ignores the controller) */
export function menuPad(p: Pad, root: HTMLElement | null = menuOpen(), menuBtn: number = BTN.MENU): boolean {
  if (!root) return false;
  if (!css) { css = true; const st = document.createElement("style"); st.textContent = "body.padmode :focus{outline:3px solid #f2c94c !important;outline-offset:2px}"; document.head.appendChild(st); }
  if (p.any) document.body.classList.add("padmode");
  const now = performance.now(), b = p.b;
  const dir = b[BTN.UP] || p.ly < -0.5 ? "u" : b[BTN.DOWN] || p.ly > 0.5 ? "d" : b[BTN.LEFT] || p.lx < -0.5 ? "l" : b[BTN.RIGHT] || p.lx > 0.5 ? "r" : null;
  if (dir && (dir !== nav.dir || now - nav.t > (nav.rep ? 120 : 380))) { nav.rep = dir === nav.dir; nav.dir = dir; nav.t = now; move(root, dir); }
  else if (!dir) { nav.dir = null; nav.rep = false; }
  if (root.id === "h-map" && (p.rx || p.ry)) root.dispatchEvent(new CustomEvent("pad-pan", { detail: [p.rx, p.ry] }));
  if (p.ry && root.scrollHeight > root.clientHeight) root.scrollTop += p.ry * 14;
  if (p.down(BTN.A)) press(root);
  if (root.id === "g-sheet" && (p.down(BTN.LB) || p.down(BTN.RB))) { // (the menu's tabs)
    const t = [...root.querySelectorAll<HTMLElement>(".tabs button")], i = t.findIndex((e) => e.classList.contains("on")); if (t.length) { const e = t[(i + (p.b[BTN.LB] ? -1 : 1) + t.length) % t.length]!; e.click(); e.focus(); }
  }
  if (p.down(BTN.B) || menuBtn !== BTN.A && p.down(menuBtn) && root.id === "g-sheet") back(root);
  return true;
}
addEventListener("mousemove", () => document.body.classList.remove("padmode"));
