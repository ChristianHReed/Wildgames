/**
 * Touch controls the way you like them: where each thumb button sits, how big and how see-through it is, and how
 * the walking stick behaves. The stick has two ways:
 *
 *  - "fixed" (the default): it stays where you put it, and only a touch on the stick itself walks. Every other
 *    touch looks around or taps, on either side of the screen.
 *  - "float": it comes up under your thumb, wherever that lands in the lower part of its side of the screen. A short
 *    still touch there is a tap, not a step.
 *
 * Upright and sideways each keep their own places. They are the device's, not the game's: kept outside the `cozy-`
 * keys, so save slots and "Start a new game" leave them alone. `editTouch()` opens the editor (☰ ▸ Touch controls).
 *
 * A place is the button's middle as a share of the screen, written as CSS rules over the buttons' own (nothing here
 * runs while you play); a button you never touched keeps the place its own style sheet gives it.
 */
type Spot = { x: number; y: number; w: number; h: number; size: number; see: number; hide?: boolean };
type Way = "portrait" | "landscape";
type Saved = { stick: "fixed" | "float"; portrait: Record<string, Spot>; landscape: Record<string, Spot> };
type Item = {
  id: string; name: string; icon: string;
  /** the elements that take this place */
  sel: string[];
  /** goes over to the other side with "Swap sides" */
  thumb?: boolean; canHide?: boolean;
};

const ITEMS: Item[] = [
  { id: "base", name: "Walk", icon: "🕹", sel: ["#base"], thumb: true },
  { id: "jump", name: "Jump", icon: "⤴️", sel: ["#jump"], thumb: true, canHide: true },
  { id: "g-crouch", name: "Crouch", icon: "🦵", sel: ["#g-crouch"], thumb: true, canHide: true },
  { id: "g-act", name: "Action", icon: "✋", sel: ["#g-act", "#ride"], thumb: true }, // (Get off, on a bike, takes the action's place)
  { id: "g-act2", name: "2nd action", icon: "👆", sel: ["#g-act2"], thumb: true },
  { id: "g-guard", name: "Guard", icon: "🛡️", sel: ["#g-guard"], thumb: true },
  { id: "g-way", name: "Door", icon: "🚪", sel: ["#g-way"], thumb: true },
  { id: "h-rig", name: "Sails", icon: "⛵", sel: ["#h-rig"], thumb: true },
  { id: "g-tool", name: "Tool", icon: "🎣", sel: ["#g-tool"] },
  { id: "s-btns", name: "Emotes, chat", icon: "😊", sel: ["#s-btns"] },
];
/** what stays put: a button over one of these is marked, since one of the two would be hard to press */
const FIXED = ["g-top", "g-right", "g-sky"];
const SIZE = [0.7, 1.8] as const, SEE = [0.25, 1] as const;
/** the stick's rest: a thumb this near the middle (as a share of its full push) isn't walking */
const REST = 0.18;

const KEY = "voxel-touch-1";
const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
const spots = (o: unknown) => {
  const out: Record<string, Spot> = {};
  if (o && typeof o === "object") for (const it of ITEMS) {
    const s = (o as Record<string, Partial<Spot> | undefined>)[it.id];
    if (s && typeof s === "object") out[it.id] = { x: num(s.x, 0, 1, 0.5), y: num(s.y, 0, 1, 0.5), w: num(s.w, 1, 600, 80), h: num(s.h, 1, 600, 80), size: num(s.size, ...SIZE, 1), see: num(s.see, ...SEE, 1), ...(it.canHide && s.hide === true ? { hide: true } : {}) };
  }
  return out;
};
const saved: Saved = (() => {
  let o: Partial<Saved> | null = null;
  try { o = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* private mode, or not ours */ }
  return { stick: o?.stick === "float" ? "float" : "fixed", portrait: spots(o?.portrait), landscape: spots(o?.landscape) };
})();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };
const wayNow = (): Way => (matchMedia("(orientation:portrait)").matches ? "portrait" : "landscape");
const el = (id: string) => document.getElementById(id);

// ── the rules ──
let sheet: HTMLStyleElement | null = null;
const inset = (side: string) => `env(safe-area-inset-${side},0px)`;
/** write the places as CSS; the page keeps a button on the screen even when the screen's size changes */
function apply() {
  if (!sheet) { sheet = document.createElement("style"); sheet.id = "tl-rules"; document.head.appendChild(sheet); }
  let css = "";
  for (const way of ["portrait", "landscape"] as const) {
    css += `@media (orientation:${way}){`;
    for (const it of ITEMS) {
      const s = saved[way][it.id]; if (!s) continue;
      const hw = (s.w * s.size) / 2, hh = (s.h * s.size) / 2, look = `scale:${s.size}!important;opacity:${s.see}!important;`;
      const place = `left:clamp(calc(${hw}px + ${inset("left")}),${s.x * 100}%,calc(100% - ${hw}px - ${inset("right")}))!important;top:clamp(calc(${hh}px + ${inset("top")}),${s.y * 100}%,calc(100% - ${hh}px - ${inset("bottom")}))!important;right:auto!important;bottom:auto!important;margin:0!important;translate:-50% -50%!important;`;
      // (a stick that comes up under the thumb is placed by the touch: only its looks are set here)
      const not = it.id === "base" ? ":not(.stick-float)" : "";
      css += `${it.sel.map((q) => `html body.touchy ${q}`).join()}{${look}}${it.sel.map((q) => `html body.touchy${not} ${q}`).join()}{${place}}`;
      if (it.id === "h-rig") css += "html body.touchy #h-rig{transform:none}";
      // the seed chip hangs beside the tool, on the side with room, so the tool itself stays put when it comes up
      if (it.id === "g-tool") css += `html body.touchy #g-tool .seed{position:absolute;top:0;${s.x > 0.5 ? "right" : "left"}:58px}`;
      if (s.hide) css += `html body.touchy ${it.sel[0]}{display:none!important}`;
    }
    css += "}";
  }
  // (a split screen, farm/coop.ts, keeps player 1's buttons in player 1's view: its own places, not these)
  sheet.textContent = split ? "" : css;
  // (you moved a thumb button: the helm's own layout, game/bridge.ts, keeps out of its way)
  for (const way of ["portrait", "landscape"] as const) document.body.classList.toggle(`tl-own-${way}`, !split && ["base", "g-act", "g-act2"].some((id) => !!saved[way][id]));
  document.body.classList.toggle("stick-float", saved.stick === "float" && !editor && !split);
}
/** the screen is shared (split-screen co-op): your own places and the floating stick wait till it isn't */
let split = false;
export function touchSplit(on: boolean) { if (on !== split) { split = on; apply(); } }

// ── the stick ──
export type TouchStick = {
  /** −1..1: right and down */
  dx: number; dy: number;
  /** does this touch take the stick? (false: it looks or taps) */
  down(e: PointerEvent): boolean;
  /** true when the touch was the stick's */
  move(e: PointerEvent): boolean;
  /** null: not the stick's touch; "tap": a short still touch where the stick floats, so a tap on what is there */
  up(e: PointerEvent): "tap" | "done" | null;
};
export function touchStick(): TouchStick {
  const base = el("base")!, knob = el("knob")!;
  let id = -1, cx = 0, cy = 0, reach = 50, scale = 1, far = 0, t0 = 0;
  const put = (e: PointerEvent) => {
    const x = e.clientX - cx, y = e.clientY - cy, l = Math.hypot(x, y), k = Math.min(1, l / reach);
    far = Math.max(far, l);
    const push = k < REST ? 0 : (k - REST) / (1 - REST), n = l || 1;
    st.dx = (x / n) * push; st.dy = (y / n) * push;
    knob.style.transform = `translate(${(((x / n) * k * reach) / scale).toFixed(1)}px,${(((y / n) * k * reach) / scale).toFixed(1)}px)`;
  };
  const st: TouchStick = {
    dx: 0, dy: 0,
    down(e) {
      if (id >= 0 || e.pointerType === "mouse") return false;
      const float = saved.stick === "float" && !split;
      if (float) {
        const right = (saved[wayNow()].base?.x ?? 0) > 0.5;
        if (e.clientX > innerWidth / 2 !== right || e.clientY < innerHeight * FLOAT_TOP) return false;
        cx = e.clientX; cy = e.clientY;
        Object.assign(base.style, { display: "block", left: `${cx}px`, top: `${cy}px` });
      }
      const r = base.getBoundingClientRect();
      if (!float) {
        if (!r.width) return false;
        cx = r.left + r.width / 2; cy = r.top + r.height / 2;
        if (Math.hypot(e.clientX - cx, e.clientY - cy) > r.width * 0.6) return false;
      }
      scale = r.width / base.offsetWidth || 1; reach = r.width * 0.42; id = e.pointerId; far = 0; t0 = e.timeStamp;
      base.classList.add("held"); put(e);
      return true;
    },
    move(e) { if (e.pointerId !== id) return false; put(e); return true; },
    up(e) {
      if (e.pointerId !== id) return null;
      id = -1; st.dx = st.dy = 0; knob.style.transform = ""; base.classList.remove("held");
      const float = saved.stick === "float" && !split;
      if (float) base.style.display = "";
      return float && e.type === "pointerup" && far < 10 && e.timeStamp - t0 < 400 ? "tap" : "done";
    },
  };
  const css = document.createElement("style"); css.textContent = CSS; document.head.appendChild(css);
  apply();
  return st;
}
/** the floating stick leaves the top of the screen to looking and tapping */
const FLOAT_TOP = 0.35;

// ── the editor ──
const CSS = `
#base{position:fixed;left:calc(22px + ${inset("left")});bottom:calc(66px + ${inset("bottom")});width:120px;height:120px;box-sizing:border-box;border-radius:50%;background:#fff2;border:2px solid #fff7;pointer-events:none}
#base.held{background:#fff4;border-color:#fffb}
#knob{position:absolute;left:33px;top:33px;width:50px;height:50px;border-radius:50%;background:#fff9}
#base.held #knob{background:#fffd}
@media (max-height:700px){#base{bottom:calc(44px + ${inset("bottom")})}}
@media (max-height:500px){#base{bottom:calc(20px + ${inset("bottom")})}}
body.stick-float #base{display:none;bottom:auto;translate:-50% -50%}
/* while the editor is open every button is laid out (so it can be measured) but only its stand-in is seen */
html body.tl-on.tl-on #touch,html body.tl-on.tl-on #base,html body.tl-on.tl-on #jump{display:block!important}
html body.tl-on.tl-on .g-btn,html body.tl-on.tl-on #g-tool,html body.tl-on.tl-on #h-rig,html body.tl-on.tl-on #h-rig button,html body.tl-on.tl-on #s-btns,html body.tl-on.tl-on #s-btns button{display:flex!important}
html body.tl-on.tl-on :is(#base,#jump,.g-btn,#g-tool,#h-rig,#ride,#s-btns){visibility:hidden!important}
#tl-edit{position:fixed;inset:0;z-index:40;background:rgba(8,18,24,.42);touch-action:none;font:600 14px/1.25 system-ui,sans-serif;color:#f8f6ed}
#tl-edit .it{position:absolute;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:999px;border:2px dashed #fffc;background:rgba(20,66,79,.92);font:700 11px/1.1 system-ui,sans-serif;text-align:center;touch-action:none;cursor:grab;text-shadow:0 1px 2px #000}
#tl-edit .it b{font-size:24px;line-height:1.1}
#tl-edit .it.sel{border:3px solid #ffd24a;box-shadow:0 0 0 4px rgba(255,210,74,.3);z-index:1}
#tl-edit .it.over{background:rgba(158,48,30,.92)}
#tl-edit .it.off{opacity:.45!important}#tl-edit .it.off span{text-decoration:line-through}
#tl-edit .zone{position:absolute;bottom:0;width:50%;box-sizing:border-box;border:2px dashed #fff9;background:rgba(255,255,255,.1);display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;pointer-events:none}
#tl-card{position:absolute;left:50%;top:calc(130px + ${inset("top")});width:min(350px,calc(100% - 16px));margin-left:calc(min(350px,100% - 16px) / -2);box-sizing:border-box;padding:8px 10px 10px;border-radius:16px;background:rgba(14,28,37,.94);border:1px solid rgba(255,255,255,.22);box-shadow:0 10px 30px rgba(0,0,0,.4);z-index:2;transition:opacity .15s}
@media (max-height:500px){#tl-card{top:calc(8px + ${inset("top")})}}
#tl-edit.drag #tl-card{opacity:.2;pointer-events:none}
#tl-card>div{display:flex;gap:6px;align-items:center;margin-top:7px}
#tl-card .top{margin-top:0;touch-action:none;cursor:grab}
#tl-card .top span{flex:1;min-width:0;font-size:15px}#tl-card .top small{display:block;font-weight:500;font-size:11.5px;opacity:.75}
#tl-card button{min-height:40px;padding:0 10px;border-radius:11px;background:rgba(255,255,255,.12);color:#f8f6ed;font:650 13px system-ui,sans-serif;touch-action:manipulation}
#tl-card button.on,#tl-card .done{background:#2b7186}#tl-card button[hidden]{display:none}
#tl-card .grow button{flex:1}
#tl-card label{flex:1;min-width:0;font-size:12px}
#tl-card input{display:block;width:100%;height:30px;margin:0;accent-color:#ffd24a;touch-action:none}
`;

let editor: { close(): void } | null = null;
/** open the editor: drag a button to move it, tap it for its size and how see-through it is */
export function editTouch() {
  if (editor) return;
  const root = document.createElement("div"); root.id = "tl-edit";
  root.innerHTML = `<div class="zone" hidden></div><div id="tl-card">
    <div class="top"><span>Touch controls<small></small></span><button class="done">Done</button></div>
    <div class="grow stick"><button data-s="fixed">Stick stays put</button><button data-s="float">Stick under thumb</button></div>
    <div><label><span class="nm"></span><input class="size" type="range" min="${SIZE[0]}" max="${SIZE[1]}" step="0.05" aria-label="Size"></label><label>See-through<input class="see" type="range" min="0" max="${1 - SEE[0]}" step="0.05" aria-label="See-through"></label></div>
    <div class="grow"><button class="hide"></button><button class="swap">Swap sides</button><button class="reset"></button></div></div>`;
  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const card = q("#tl-card"), zone = q(".zone"), size = q<HTMLInputElement>(".size"), see = q<HTMLInputElement>(".see"), hide = q("button.hide"), reset = q("button.reset");
  let sel = "base", before: { way: Way; was: Record<string, Spot> } | null = null;
  const boxes = new Map<string, HTMLElement>();
  const here = () => saved[wayNow()];
  const items = () => ITEMS.filter((i) => el(i.id));
  /** this button's place, made from where it stands now when it had none of its own */
  const spot = (id: string): Spot => {
    const got = here()[id]; if (got) return got;
    const r = el(id)!.getBoundingClientRect(), W = root.clientWidth, H = root.clientHeight;
    return (here()[id] = { x: (r.left + r.width / 2) / W, y: (r.top + r.height / 2) / H, w: Math.round(r.width), h: Math.round(r.height), size: 1, see: 1 });
  };
  /** draw the stand-ins where the real buttons are */
  const sync = () => {
    apply();
    const float = saved.stick === "float", list = items();
    if (float && sel === "base") sel = "jump";
    const rects = new Map(list.map((i) => [i.id, el(i.id)!.getBoundingClientRect()]));
    const cross = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4;
    for (const i of list) {
      const r = rects.get(i.id)!, s = here()[i.id], b = boxes.get(i.id)!;
      Object.assign(b.style, { display: float && i.id === "base" ? "none" : "", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, opacity: String(s?.see ?? 1) });
      b.classList.toggle("sel", i.id === sel); b.classList.toggle("off", !!s?.hide);
      const others = [...list.filter((o) => o !== i && !here()[o.id]?.hide && !(float && o.id === "base")).map((o) => rects.get(o.id)!), ...FIXED.map((f) => el(f)?.getBoundingClientRect()).filter((f): f is DOMRect => !!f?.width)];
      b.classList.toggle("over", !s?.hide && others.some((o) => cross(r, o)));
    }
    const right = (here().base?.x ?? 0) > 0.5;
    zone.hidden = !float; zone.style.display = float ? "" : "none";
    Object.assign(zone.style, { left: right ? "50%" : "0", top: `${FLOAT_TOP * 100}%` });
    zone.textContent = "Drag anywhere here to walk. A quick tap still taps.";
    const it = ITEMS.find((i) => i.id === sel)!, s = here()[sel];
    q(".nm").textContent = `${it.name} size`;
    size.value = String(s?.size ?? 1); see.value = String(1 - (s?.see ?? 1));
    hide.hidden = !it.canHide; hide.textContent = s?.hide ? "Show it" : "Hide it";
    reset.textContent = before?.way === wayNow() ? "Undo reset" : "Reset";
    q(".top small").textContent = `${wayNow() === "portrait" ? "Held upright" : "Held sideways"} · ${root.querySelector(".it.over") ? "red ones overlap" : "drag to move, tap to pick"}`;
    root.querySelectorAll<HTMLElement>("[data-s]").forEach((b) => b.classList.toggle("on", b.dataset.s === saved.stick));
  };
  const changed = () => { before = null; save(); sync(); };
  /** follow a finger that went down on `h` */
  const drag = (h: HTMLElement, start: (e: PointerEvent) => ((dx: number, dy: number) => void) | null, end = () => {}) => h.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const go = start(e); if (!go) return;
    e.preventDefault(); h.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => { if (m.pointerId === e.pointerId) go(m.clientX - e.clientX, m.clientY - e.clientY); };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up);
      end();
    };
    h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
  });
  for (const i of items()) {
    const b = document.createElement("div"); b.className = "it"; b.innerHTML = `<b>${i.icon}</b><span>${i.name}</span>`;
    if (i.id === "h-rig") b.style.borderRadius = "30px";
    boxes.set(i.id, b); root.insertBefore(b, card);
    let moved = false;
    drag(b, () => {
      sel = i.id; moved = false; sync();
      const r = el(i.id)!.getBoundingClientRect(), W = root.clientWidth, H = root.clientHeight, x = r.left + r.width / 2, y = r.top + r.height / 2;
      return (dx, dy) => {
        if (!moved && Math.hypot(dx, dy) < 5) return; // (a tap only picks it)
        moved = true; root.classList.add("drag");
        const s = spot(i.id), hw = r.width / 2, hh = r.height / 2;
        s.x = Math.max(hw, Math.min(W - hw, x + dx)) / W; s.y = Math.max(hh, Math.min(H - hh, y + dy)) / H;
        sync();
      };
    }, () => { root.classList.remove("drag"); if (moved) changed(); });
  }
  drag(q(".top"), () => {
    const r = card.getBoundingClientRect();
    return (dx, dy) => Object.assign(card.style, { margin: "0", left: `${Math.max(0, Math.min(root.clientWidth - r.width, r.left + dx))}px`, top: `${Math.max(0, Math.min(root.clientHeight - r.height, r.top + dy))}px` });
  });
  size.addEventListener("input", () => { spot(sel).size = +size.value; changed(); });
  see.addEventListener("input", () => { spot(sel).see = 1 - +see.value; changed(); });
  hide.addEventListener("click", () => { const s = spot(sel); s.hide = !s.hide; changed(); });
  q(".swap").addEventListener("click", () => {
    const own = items().filter((i) => i.thumb).map((i) => spot(i.id)); // (all measured before any moves)
    for (const s of own) s.x = 1 - s.x;
    changed();
  });
  reset.addEventListener("click", () => {
    const way = wayNow();
    if (before?.way === way) { saved[way] = before.was; before = null; } else { before = { way, was: saved[way] }; saved[way] = {}; }
    save(); sync();
  });
  root.querySelectorAll<HTMLElement>("[data-s]").forEach((b) => b.addEventListener("click", () => {
    saved.stick = b.dataset.s as Saved["stick"]; if (saved.stick === "fixed") sel = "base"; save(); sync();
  }));
  const turned = () => { card.removeAttribute("style"); sync(); };
  addEventListener("resize", turned);
  editor = { close() { removeEventListener("resize", turned); root.remove(); document.body.classList.remove("tl-on"); editor = null; apply(); } };
  q(".done").addEventListener("click", () => editor?.close());
  document.body.classList.add("tl-on"); document.body.appendChild(root);
  el("base")!.removeAttribute("style"); // (where it last came up under a thumb)
  sync();
}
