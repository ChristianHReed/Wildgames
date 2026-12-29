/**
 * Which controller button does what for player 1, changed in ☰ ▸ 🎮 Controller buttons, and the screen while a
 * controller is in use. Only games whose setting asks for it (`setting.padMap`); elsewhere the usual buttons hold.
 *
 *  - Buttons: each kind of controller keeps its own (by the name the browser gives it), as changes from `usual()`.
 *    A button does one thing on foot and may do another at a boat's helm, where the helm's comes first. Giving a
 *    button to something swaps it with whatever had it, so nothing is lost without a word; Menu always keeps one.
 *    In menus the d-pad, Ⓐ and Ⓑ stay as they are (farm/pads.ts).
 *  - Screen (`padUi`): once a controller is connected or used, the thumb stick goes and the buttons that stay carry the
 *    controller's own button names (`body.pad-on`; the names are CSS variables, so the HUD can redraw its buttons as
 *    it likes). A touch, a click or a key brings the usual screen back.
 *
 * Kept on the device, outside the games' own keys, so save slots and "Start a new game" leave it alone.
 */
import { setting } from "../game/setting";
import { BTN, familyOf, swapped, setSwapped, type Pad, type Family } from "./pads";

export type PadDo = "jump" | "act" | "act2" | "use" | "way" | "guard" | "crouch" | "run" | "runHold" | "toolPrev" | "toolNext" | "bag" | "map" | "menu" | "cam" | "save"
  | "wave" | "cheer" | "laugh" | "dance" | "sailUp" | "sailDown" | "anchor" | "chart";
type Row = { id: PadDo; name: string; sub?: string };
const FOOT: readonly Row[] = [
  { id: "act", name: "Main action", sub: "The big button: talk, pick up, swing, draw the bow" },
  { id: "act2", name: "Second action" },
  { id: "use", name: "Use what's in your hand" },
  { id: "way", name: "Doors and ladders", sub: "Uses what's in your hand where there is none" },
  { id: "jump", name: "Jump", sub: "Dodge in a fight, gallop on a horse" },
  { id: "guard", name: "Guard", sub: "Hold" },
  { id: "crouch", name: "Crouch" },
  { id: "run", name: "Run on or off" },
  { id: "runHold", name: "Run while held" },
  { id: "toolPrev", name: "Previous tool" }, { id: "toolNext", name: "Next tool" },
  { id: "bag", name: "Backpack" }, { id: "map", name: "Map" }, { id: "menu", name: "Menu" },
  { id: "cam", name: "Change the view" }, { id: "save", name: "Quick save" },
];
const EMOTE: readonly Row[] = [{ id: "wave", name: "Wave" }, { id: "cheer", name: "Cheer" }, { id: "laugh", name: "Laugh" }, { id: "dance", name: "Dance" }];
const HELM: readonly Row[] = [{ id: "sailUp", name: "More sail" }, { id: "sailDown", name: "Less sail" }, { id: "anchor", name: "Anchor" }, { id: "chart", name: "Map at the helm" }];
const ALL = [...FOOT, ...EMOTE, ...HELM], isHelm = (a: PadDo) => HELM.some((r) => r.id === a);

type Map1 = Record<PadDo, number | null>;
/** the buttons as they come */
function usual(): Map1 {
  const own = setting.padMap; // (where you can fight, creep and sail by controller, those take the doubled-up run and some of the d-pad)
  return {
    act: BTN.X, act2: BTN.B, use: BTN.RT, way: BTN.Y, jump: BTN.A, guard: own ? BTN.LT : null, crouch: own ? BTN.DOWN : null, run: BTN.L3, runHold: own ? null : BTN.LT,
    toolPrev: BTN.LB, toolNext: BTN.RB, bag: BTN.VIEW, map: own ? BTN.RIGHT : null, menu: BTN.MENU, cam: BTN.R3, save: null,
    wave: BTN.UP, cheer: own ? null : BTN.RIGHT, laugh: BTN.LEFT, dance: own ? null : BTN.DOWN,
    sailUp: own ? BTN.UP : null, sailDown: own ? BTN.DOWN : null, anchor: own ? BTN.LEFT : null, chart: own ? BTN.RIGHT : null,
  };
}

const KEY = "voxel-padmap-1";
let kept: Record<string, Partial<Map1>> = (() => { try { const o = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; } })();
const made = new Map<string, Map1>();
/** this controller's buttons now */
export function padMap(id: string): Map1 {
  let m = made.get(id);
  if (!m) {
    m = usual();
    const own = setting.padMap ? kept[id] : null;
    if (own) for (const { id: a } of ALL) { const k = own[a]; if (k === null || (typeof k === "number" && Number.isInteger(k) && k >= 0 && k < 32)) m[a] = k; }
    // (something of yours is already on the button the map comes on: that stays)
    if (own && own.map === undefined && m.map !== null && ALL.some((r) => r.id !== "map" && !isHelm(r.id) && own[r.id] === m!.map)) m.map = null;
    if (m.menu === null) m.menu = BTN.MENU; // (never without a way into the menu)
    made.set(id, m);
  }
  return m;
}
function keep(id: string, m: Map1 | null) {
  const u = usual(), diff: Partial<Map1> = {};
  if (m) for (const { id: a } of ALL) if (m[a] !== u[a]) diff[a] = m[a];
  kept = { ...kept }; if (Object.keys(diff).length) kept[id] = diff; else delete kept[id];
  made.delete(id);
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private mode */ }
}
/** give button k to a; what had it takes a's old one. Returns what to say about it */
export function assign(id: string, a: PadDo, k: number): string {
  const m = { ...padMap(id) }, old = m[a], fam = familyOf(id), nm = (x: PadDo) => ALL.find((r) => r.id === x)!.name;
  if (old === k) return `${nm(a)} is already on ${label(fam, k)}`;
  // (the menu opens at the helm too, so its button is never the helm's)
  const rivals = ALL.map((r) => r.id).filter((x) => x !== a && m[x] === k && (isHelm(x) === isHelm(a) || x === "menu" || a === "menu"));
  if (rivals.includes("menu") && (old === null || isHelm(a))) return `${label(fam, k)} opens the menu. Give Menu another button first`;
  m[a] = k; for (const x of rivals) m[x] = old;
  keep(id, m);
  return `${nm(a)} is on ${label(fam, k)}` + (rivals.length ? `, and ${rivals.map(nm).join(" and ")} ${old === null ? `${rivals.length > 1 ? "have" : "has"} no button now` : `${rivals.length > 1 ? "are" : "is"} on ${label(fam, old)}`}` : "");
}

// ── what the buttons are called ──
const NAMES: Record<Family, readonly string[]> = {
  xbox: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Menu", "L3", "R3", "D-pad ▲", "D-pad ▼", "D-pad ◀", "D-pad ▶", "Xbox", "Share"],
  playstation: ["✕", "○", "□", "△", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3", "D-pad ▲", "D-pad ▼", "D-pad ◀", "D-pad ▶", "PS", "Touchpad"],
  switch: ["A", "B", "X", "Y", "L", "R", "ZL", "ZR", "−", "+", "L3", "R3", "D-pad ▲", "D-pad ▼", "D-pad ◀", "D-pad ▶", "Home", "Capture"],
  other: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Select", "Start", "L3", "R3", "D-pad ▲", "D-pad ▼", "D-pad ◀", "D-pad ▶"],
};
export const label = (f: Family, k: number | null) => (k === null ? "Not set" : NAMES[f][k] ?? `Button ${k + 1}`);

// ── the screen while a controller is in use ──
/** which of the screen's buttons shows which button's name (a CSS variable each) */
const SHOWN: readonly PadDo[] = ["act", "act2", "way", "guard", "crouch", "jump", "bag", "menu", "map", "sailUp", "sailDown", "anchor", "chart"];
let on: string | null = null, tell: (on: boolean) => void = () => {};
function names() {
  const s = document.body.style, m = on === null ? null : padMap(on), q = (k: number | null) => (k === null ? null : JSON.stringify(label(familyOf(on!), k).replace("D-pad ", "")));
  for (const a of SHOWN) { const t = m && q(m[a]); if (t) s.setProperty(`--pad-${a}`, t); else s.removeProperty(`--pad-${a}`); }
  const p = m && q(m.toolPrev), n = m && q(m.toolNext);
  if (p && n) s.setProperty("--pad-tools", `${p} " ‹ › " ${n}`); else s.removeProperty("--pad-tools");
}
/** turn the controller's screen on (its id) or off */
export function padUi(id: string | null) {
  if (!setting.padMap || id === on || (id !== null && document.body.classList.contains("tl-on"))) return; // (not while the touch controls are being laid out)
  const was = on !== null; on = id;
  names();
  if (was !== (on !== null)) { document.body.classList.toggle("pad-on", on !== null); tell(on !== null); }
}
export const padUiOn = () => on !== null;
/** what the player should press, for the hints line: null when no controller is in use */
export const padSays = () => { if (on === null) return null; const m = padMap(on), f = familyOf(on); return `Left stick: walk · right stick: look · ${label(f, m.act)}: action · ${label(f, m.menu)}: menu`; };
/** `changed`: the controller's screen has come or gone */
export function startPadUi(changed: (on: boolean) => void) {
  if (!setting.padMap) return;
  tell = changed;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const off = (e: Event) => { if (e.isTrusted) padUi(null); };
  addEventListener("pointerdown", off, true); addEventListener("keydown", off, true);
}

// ── the panel ──
let panel: HTMLElement | null = null, pad: { id: string; name: string } | null = null, asking: PadDo | null = null, left = 0, said = "";
const isOpen = () => !!panel?.classList.contains("on");
export function openPadPanel(show = true) {
  if (!panel) {
    panel = document.createElement("div"); panel.id = "pm"; panel.className = "g-glass"; document.body.appendChild(panel);
    panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    panel.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { if (asking) ask(null); else openPadPanel(false); } });
  }
  asking = null; said = ""; panel.classList.toggle("on", show);
  if (show) { find(); draw(); }
}
/** a controller the browser already knows of, to start with */
function find() {
  const g = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter((x): x is Gamepad => !!x && x.connected && x.buttons.length >= 4 && x.axes.length >= 2);
  const mine = g.find((x) => x.id === (on ?? pad?.id)) ?? g[0];
  pad = mine ? { id: mine.id, name: mine.id.split("(")[0]!.trim() || "Controller" } : null;
}
function ask(a: PadDo | null, say = "") { asking = a; left = 6; said = say; fill(); }
/** draw the whole panel */
function draw() {
  const P = panel!; P.replaceChildren();
  const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, text = "", cls = "") => { const e = document.createElement(tag); e.textContent = text; e.className = cls; to.appendChild(e); return e; };
  const h = add(P, "h3"); add(h, "span", "🎮 Controller buttons");
  const x = add(h, "button", "✕"); x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => openPadPanel(false));
  if (!pad) { add(P, "p", "Connect a controller by Bluetooth or cable (Xbox, PlayStation or Switch), then press any button on it."); return; }
  add(P, "p", "", "say").setAttribute("aria-live", "polite");
  for (const [title, rows] of [["On foot", FOOT], ["At a boat's helm", HELM], ["Emotes", EMOTE]] as const) {
    add(P, "h4", title);
    for (const r of rows) {
      const d = add(P, "div", "", "row"), t = add(d, "div", r.name); if (r.sub) add(t, "small", r.sub);
      const b = add(d, "button"); b.dataset.a = r.id; b.setAttribute("aria-label", `${r.name}: change the button`);
      b.addEventListener("click", () => ask(asking === r.id ? null : r.id));
    }
  }
  const foot = add(P, "div", "", "foot"), fam = familyOf(pad.id);
  if (fam === "switch" || fam === "other") add(foot, "button", "", "ab").addEventListener("click", () => { setSwapped(pad!.id, !swapped(pad!.id)); fill(); });
  add(foot, "button", "Reset to the usual buttons").addEventListener("click", () => { keep(pad!.id, null); names(); ask(null, "Every button is back to usual"); });
  fill();
}
/** the words that change, written into the panel as it stands (so a controller keeps its place in it) */
function fill() {
  if (!panel || !pad) return;
  const m = padMap(pad.id), f = familyOf(pad.id);
  panel.querySelector(".say")!.textContent = asking ? `Press a button for ${ALL.find((r) => r.id === asking)!.name} (${Math.ceil(left)})` : said || `${pad.name}. Pick one, then press the button you want for it.`;
  for (const b of panel.querySelectorAll<HTMLElement>("[data-a]")) {
    const a = b.dataset.a as PadDo, t = a === asking ? "Press…" : label(f, m[a]);
    if (b.textContent !== t) b.textContent = t;
    b.classList.toggle("ask", a === asking); b.classList.toggle("none", m[a] === null && a !== asking);
  }
  const ab = panel.querySelector(".ab"); if (ab) ab.textContent = swapped(pad.id) ? "A and B: as printed" : "A and B: by place";
}
/** each frame, before the controllers do anything else: true while the panel waits for a button (which then does nothing more) */
export function padPanelFrame(pads: Pad[], dt: number): boolean {
  if (!isOpen()) return false;
  const p = pads.find((x) => x.b.some((v, k) => v && x.down(k)));
  if (p && p.id !== pad?.id && !asking) { pad = { id: p.id, name: p.name }; draw(); }
  else if (pad && !pads.some((x) => x.id === pad!.id)) { asking = null; find(); draw(); }
  if (!asking) return false;
  if (p && p.id === pad?.id) { const text = assign(p.id, asking, p.b.findIndex((v, k) => v && p.down(k))); names(); ask(null, text); return true; }
  const was = Math.ceil(left); left -= dt;
  if (left <= 0) ask(null); else if (Math.ceil(left) !== was) fill();
  return true;
}

/** the look of the panel of buttons, and of keys (keymap.ts) */
export const panelCss = (id: string) => `
${id}{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(480px,94vw);max-height:88vh;max-height:88dvh;overflow:auto;overscroll-behavior:contain;z-index:30;display:none;color:#fff;font:15px/1.35 system-ui,sans-serif;padding:0 14px 14px;border-radius:18px;box-sizing:border-box}
${id}.on{display:block}
${id}.g-glass{background:rgba(18,34,42,.97)}
${id} h3{display:flex;justify-content:space-between;align-items:center;margin:0 -14px;padding:10px 14px;font-size:17px;position:sticky;top:0;height:44px;box-sizing:content-box;background:#12222a;z-index:1}
${id} h3 button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:50%;width:44px;height:44px;font-size:16px;padding:0}
${id} p{margin:6px 0 10px}
${id} .say{position:sticky;top:64px;z-index:1;margin:0 -14px;padding:8px 14px;background:#1d4f5c;font-weight:650}
${id} h4{margin:16px 0 4px;font-size:13px;color:#ffd45a}
${id} .row{display:flex;align-items:center;gap:10px;padding:5px 0;border-top:1px solid rgba(255,255,255,.12)}
${id} .row div{flex:1;min-width:0;font-weight:650}
${id} .row small{display:block;font-weight:500;font-size:12.5px;opacity:.8}
${id} .row button{flex:none;min-width:104px;min-height:44px;border-radius:12px;padding:0 12px;background:#f3e7c6;color:#2a1a08;font:750 14.5px system-ui,sans-serif;scroll-margin:120px 0 20px}
${id} .row button.none{background:rgba(255,255,255,.14);color:#fff;font-weight:600}
${id} .row button.ask{background:#ffd24a;color:#2a1a08}
${id} .foot{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
${id} .foot button{min-height:44px;border-radius:12px;background:rgba(255,255,255,.16);color:#fff;font:650 14px system-ui,sans-serif}
`;
const glyph = (sel: string, a: string, more = "") => `body.pad-on ${sel}::after{content:var(--pad-${a},none);${more}}`;
const CSS = `
${panelCss("#pm")}
/* a controller in use: no thumb stick, the jump button in the row with the others, and each button's name on it */
body.walk.pad-on #touch{display:block}body.pad-on.pad-on #base{display:none!important}
html body.g-on.walk.pad-on #jump{right:calc(266px + var(--sr))!important;bottom:calc(43px + var(--sb))!important;width:60px;height:60px;padding:0;font-size:12px}
html body.h-helm.pad-on #touch{display:none}
${glyph("#g-act", "act")}${glyph("#g-act2", "act2")}${glyph("#g-way", "way")}${glyph("#g-guard", "guard")}${glyph("#g-crouch", "crouch")}${glyph("#jump", "jump")}
${glyph("#g-bag", "bag")}${glyph("#w-way", "map")}${glyph("#g-menu", "menu")}${glyph('#h-rig [data-a="sail-up"]', "sailUp")}${glyph('#h-rig [data-a="sail-down"]', "sailDown")}${glyph('#h-rig [data-a="anchor"]', "anchor")}${glyph('#h-rig [data-a="map"]', "chart")}
body.pad-on :is(#g-act,#g-act2,#g-way,#g-guard,#g-crouch,#jump,#g-bag,#g-menu,#h-rig .side button)::after{position:absolute;left:50%;top:-13px;transform:translateX(-50%);min-width:22px;height:22px;box-sizing:border-box;padding:0 6px;border-radius:11px;background:#f3e7c6;color:#2a1a08;font:800 12px/22px system-ui,sans-serif;text-align:center;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.45);pointer-events:none}
body.pad-on.pad-on :is(#g-bag,#g-menu,#h-rig .side button)::after{top:auto;bottom:-7px;min-width:16px;height:16px;padding:0 4px;font-size:10px;line-height:16px}
body.pad-on :is(#g-bag,#g-menu,#h-rig .side button){position:relative}
body.pad-on #w-way::after{position:absolute;right:3px;top:21px;min-width:16px;height:16px;padding:0 4px;box-sizing:border-box;border-radius:8px;background:#f3e7c6;color:#2a1a08;font:800 10px/16px system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.45)}
body.pad-on #h-rig .lever button::after{margin-left:4px;padding:0 4px;border-radius:6px;background:#f3e7c6;color:#2a1a08;font:800 11px/16px system-ui,sans-serif}
body.pad-on #g-tool::after{content:var(--pad-tools,none);order:9;align-self:center;padding:0 8px;border-radius:11px;background:#f3e7c6;color:#2a1a08;font:800 12px/22px system-ui,sans-serif;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.45)}
@media (orientation:portrait){body.pad-on #g-tool::after{position:absolute;left:0;top:72px}html body.g-on.pad-on.g-hint:not(.g-tut) #help{top:calc(152px + var(--st))}}
body.pad-on #s-btns button:first-child{display:none}
`;
