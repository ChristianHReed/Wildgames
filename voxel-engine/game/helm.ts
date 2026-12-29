/**
 * Navigating and handling a boat, on screen:
 *
 *  - The compass (top left while you are afloat): a card that turns with your heading, the wind's arrow, the course
 *    you set on the chart as a gold pointer, your speed in knots; under it what the sails are doing ("drawing well",
 *    "luffing: haul in", "stalled: ease out", "overpressed: reef!").
 *  - The rigging buttons (left side): set more sail or reef, let go or weigh the anchor, and on the small boats the
 *    map in your hand. (On the cog and the merchant ship the chart lies on the chart table: walk to it.)
 *  - The chart: the islands drawn from their own ground (their real coastlines), the rough water shaded, your boat,
 *    the wind, a scale and a compass rose. Drag to scroll, pinch or wheel to zoom, tap to set a course. In a small
 *    boat it is a map held in your hands (it tilts up into view as the character takes it out); at a chart table it
 *    lies flat on the table's wood.
 *    In The Realm it zooms in until you see the houses and trees from above, under a grid whose squares go from 500 m
 *    down to 1 m as you zoom (`gridStep`), numbered in metres east or west and north or south of Lakeby's square.
 *  - In The Realm the helm has a screen of its own instead (game/bridge.ts): this file feeds it.
 *
 * Sea coordinates: metres, north is −z, east +x (island/chain/chart.ts). Bearings: 0 north, 90 east.
 */
import { setting } from "./setting";
import { forKeys } from "../farm/keymap";
import { Bridge, type Mark } from "./bridge";

export type ChartIsle = {
  id: string; name: string; at: [number, number]; r: number; half: number; near: boolean;
  /** uninhabited: drawn small, named only up close */
  wild?: boolean;
  heightAt(x: number, z: number): number; groundColor(x: number, z: number): readonly [number, number, number];
};
export type SeaChart = { isles: ChartIsle[]; /** towns and castles in one land, and the roads between them: drawn over its ground */ places?: { name: string; at: readonly [number, number]; castle?: boolean; /** a forest */ wood?: boolean; /** crags */ crag?: boolean; /** a stretch of sea: its name alone, written on the water */ sea?: boolean }[]; /** where `rough` is shaded: the middle, and how far each way */ seas?: readonly [number, number, number]; roads?: readonly { pts: readonly (readonly [number, number])[]; w: number }[]; rough(sx: number, sz: number): number; here: string;
  /** what the land looks like close to, for a map that zooms right in (sea coordinates) */
  close?: {
    /** the ground's colour in a patch `step` metres wide, or null on water */
    ground(x: number, z: number, step: number): readonly [number, number, number] | null;
    /** the buildings, as triangles: x y z r g b a corner */
    built(): readonly number[];
    /** the trees in a square of ground */
    trees(x0: number, z0: number, size: number): readonly { x: number; z: number; r: number; dark: boolean }[];
  } };
let chart: SeaChart | null = null;
/** the island chain tells the helm what the sea looks like (island/chain/voyage.ts) */
export const setSeaChart = (c: SeaChart) => { chart = c; };
export const seaChart = () => chart;

const COURSE = `${setting.save}island-course-1`;
let course: [number, number] | null = (() => { try { const c = JSON.parse(localStorage.getItem(COURSE) ?? "null"); return Array.isArray(c) && c.length === 2 ? [+c[0], +c[1]] as [number, number] : null; } catch { return null; } })();
const saveCourse = () => { try { localStorage.setItem(COURSE, JSON.stringify(course)); } catch { /* private mode */ } };
/** where you have been (sea coordinates), for the chart's track */
const track: [number, number][] = [];

/** the mark on the map: where it is, and the town it stands on, if any */
export const mapMark = () => (course ? { x: course[0], z: course[1], place: chart?.places?.find((p) => p.at[0] === course![0] && p.at[1] === course![1])?.name ?? null } : null);
/** put your mark on the map at a place (it guides you there) */
export const setMark = (x: number, z: number) => { course = [x, z]; saveCourse(); };
export const clearMark = () => { course = null; saveCourse(); };

export const bearing = (dx: number, dz: number) => ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
/** the map's grid: the smallest square (m) that is still easy to see and tap at `s` pixels a metre */
export const GRID = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000] as const;
export const gridStep = (s: number) => GRID.find((m) => m * s >= 26) ?? 1000;
/** the heavier, numbered lines: every so many metres */
export const gridMain = (step: number) => step * (String(step)[0] === "5" ? 2 : 5);
/** a place as the grid numbers it: metres east or west, north or south */
const eastOf = (x: number) => !Math.round(x) ? "0" : `${Math.abs(Math.round(x))}${Math.round(x) < 0 ? " W" : " E"}`, northOf = (z: number) => !Math.round(z) ? "0" : `${Math.abs(Math.round(z))}${Math.round(z) > 0 ? " S" : " N"}`;
/** the closest the map zooms (pixels a metre): in a land mapped close to, until a 1 m square is a fingertip wide */
const closest = () => (chart?.close ? 44 : 4);
const POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export const pointOf = (deg: number) => POINTS[Math.round(deg / 45) % 8]!;

const CSS = `
#h-compass{position:fixed;right:calc(10px + var(--sr,0px));top:calc(104px + var(--st,0px));z-index:4;display:none;flex-direction:column;align-items:flex-end;gap:5px;pointer-events:none}
#h-compass.on{display:flex}
#h-compass .dial{position:relative;width:96px;height:96px;border-radius:50%;background:radial-gradient(circle at 50% 45%,#2a4652 0,#14262f 70%);border:2px solid #c9a04a;box-shadow:0 6px 20px rgba(0,0,0,.3),inset 0 0 0 3px rgba(0,0,0,.25)}
#h-compass .card{position:absolute;inset:6px;border-radius:50%;transition:transform .12s linear}
#h-compass .card b{position:absolute;left:50%;top:50%;width:20px;margin:-8px 0 0 -10px;text-align:center;font:800 12px Georgia,serif;color:#f3e7c6}
#h-compass .card b.n{color:#ff8a6a}
#h-compass .card i{position:absolute;left:50%;top:0;width:2px;height:7px;margin-left:-1px;background:#f3e7c680;transform-origin:1px 42px}
#h-compass .lub{position:absolute;left:50%;top:-3px;margin-left:-6px;border:6px solid transparent;border-top:10px solid #ffd24a;filter:drop-shadow(0 1px 1px #000)}
#h-compass .wind{position:absolute;left:50%;top:50%;width:0;height:0;transform-origin:0 0}
#h-compass .wind u{position:absolute;left:-4px;top:-30px;width:8px;height:44px;background:linear-gradient(#9fe0ff,#9fe0ff00);clip-path:polygon(50% 100%,100% 22%,64% 22%,64% 0,36% 0,36% 22%,0 22%)}
#h-compass .crs{position:absolute;left:50%;top:50%;width:0;height:0;display:none}
#h-compass .crs.on{display:block}#h-compass .crs u{position:absolute;left:-6px;top:-47px;border:6px solid transparent;border-bottom:11px solid #ffd24a;filter:drop-shadow(0 0 2px #000)}
#h-compass .mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font:800 13px system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000;line-height:1.05}
#h-compass .mid small{font-size:9.5px;font-weight:700;opacity:.85}
#h-compass .st{font:700 12px system-ui,sans-serif;color:#fff;background:rgba(14,28,37,.78);border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:5px 10px;white-space:nowrap;max-width:calc(100vw - 30px);overflow:hidden;text-overflow:ellipsis}
#h-compass .st:empty{display:none}
#h-compass .st.warn{background:rgba(160,52,30,.9)}#h-compass .st.ok{background:rgba(36,104,72,.88)}
#h-compass .trim{width:96px;height:8px;border-radius:4px;background:linear-gradient(90deg,#e07a5a 0,#e07a5a 30%,#7be07b 38%,#7be07b 62%,#e0b45a 70%,#e0b45a);position:relative;box-shadow:0 1px 3px #0008;display:none}
#h-compass .trim.on{display:block}#h-compass .trim u{position:absolute;top:-3px;width:4px;height:14px;margin-left:-2px;background:#fff;border-radius:2px;box-shadow:0 0 3px #000}
#h-rig{position:fixed;left:calc(10px + var(--sl,0px));top:50%;transform:translateY(-38%);z-index:6;display:none;flex-direction:column;gap:8px}
#h-rig.on{display:flex}
#h-rig button{width:58px;height:58px;border-radius:50%;border:2px solid rgba(255,255,255,.8);background:rgba(20,66,79,.86);color:#fff;font:700 10px/1.05 system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2px;box-shadow:0 5px 16px rgba(0,0,0,.3);touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#h-rig button b{font-size:21px;line-height:1.1}
#h-rig button:active{transform:scale(.93)}#h-rig button.on{background:#a8642a}#h-rig button[hidden]{display:none}
@media (max-height:500px){#h-rig{top:auto;bottom:calc(150px + var(--sb,0px));transform:none;flex-direction:row}#h-rig button{width:50px;height:50px}#h-compass{top:calc(8px + var(--st,0px));right:calc(112px + var(--sr,0px))}#h-compass .dial{width:80px;height:80px}#h-compass .card i{transform-origin:1px 34px}#h-compass .crs u{top:-39px}}
body:has(#g-panel.on) #h-rig{display:none!important} /* (a panel covers the rigging's buttons) */
@media (max-height:500px){body.h-sea #ch-chart{display:none!important}} /* (a phone held sideways: the chart's list makes room for the rigging; the map has it all) */
body:not(.touchy) #h-rig{top:auto;bottom:calc(24px + var(--sb,0px));transform:none}

#h-map{position:fixed;inset:0;z-index:30;display:none;background:rgba(10,20,26,0);transition:background .45s}
#h-map.on{display:block}#h-map.show{background:rgba(10,20,26,.38)}
#h-map .sheet{position:absolute;left:50%;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;touch-action:none}
#h-map .sheet.hand{bottom:calc(-3vh + var(--sb,0px));width:min(94vw,760px);height:min(78vh,560px);margin-left:calc(min(94vw,760px) / -2);border-radius:10px 12px 8px 14px;
  background:radial-gradient(ellipse at 30% 20%,#f3e8c8 0,#e6d4a6 60%,#d2b98a 100%);box-shadow:0 30px 60px rgba(0,0,0,.45),inset 0 0 40px rgba(120,80,30,.35);
  transform-origin:50% 100%;transform:perspective(1000px) translateY(105%) rotateX(55deg);transition:transform .6s cubic-bezier(.2,.8,.25,1)}
#h-map.show .sheet.hand{transform:perspective(1000px) translateY(0) rotateX(14deg)}
#h-map .sheet.hand .thumb{position:absolute;bottom:6%;width:54px;height:84px;border-radius:26px 26px 22px 22px;background:linear-gradient(#e7b48c,#c98d66);box-shadow:0 4px 10px rgba(0,0,0,.35);z-index:3;pointer-events:none}
#h-map .sheet.hand .thumb.l{left:-14px;transform:rotate(18deg)}#h-map .sheet.hand .thumb.r{right:-14px;transform:rotate(-18deg)}
#h-map .sheet.table{top:50%;width:min(96vw,980px);height:min(88vh,700px);margin-left:calc(min(96vw,980px) / -2);transform:translateY(-50%) scale(.86);opacity:0;transition:transform .5s ease,opacity .4s;
  border:18px solid #6b4a2b;border-image:none;border-radius:6px;background:#e6d4a6;box-shadow:0 0 0 4px #4a321d,0 30px 70px rgba(0,0,0,.55),inset 0 0 50px rgba(120,80,30,.35)}
#h-map.show .sheet.table{transform:translateY(-50%) scale(1);opacity:1}
#h-map .sheet.table::before{content:"";position:absolute;inset:-18px;border:18px solid transparent;background:repeating-linear-gradient(90deg,#7a5532 0 7px,#6b4a2b 7px 15px,#5e4026 15px 19px) border-box;-webkit-mask:linear-gradient(#000 0 0) padding-box exclude,linear-gradient(#000 0 0);mask:linear-gradient(#000 0 0) padding-box exclude,linear-gradient(#000 0 0);pointer-events:none;z-index:2}
#h-map canvas{flex:1;width:100%;min-height:0;display:block;cursor:grab}
#h-map .top,#h-map .bot{display:flex;align-items:center;gap:8px;padding:8px 12px;font:700 14px Georgia,serif;color:#4a321d;z-index:4}
#h-map .top{justify-content:space-between}#h-map .top span{font-style:italic;font-size:17px}
#h-map .bot{justify-content:space-between;flex-wrap:wrap;font:600 12.5px system-ui,sans-serif}
#h-map button{border:1px solid #8a6a40;background:#f3e7c6;color:#4a321d;border-radius:999px;padding:7px 12px;font:700 13px system-ui,sans-serif;touch-action:manipulation}
#h-map .go{display:flex;align-items:center;gap:6px;padding:0 12px 8px;overflow-x:auto;z-index:4;font:600 12.5px system-ui,sans-serif;color:#4a321d;touch-action:pan-x;scrollbar-width:none}
#h-map:has(.go button) .sheet.hand{bottom:calc(10px + var(--sb,0px))} /* (all of its buttons on the screen) */
#h-map .go:empty{display:none}#h-map .go>*{flex:none}#h-map .go button{min-height:36px}#h-map .go button.on{background:#7a2f22;border-color:#7a2f22;color:#f8f0d8}#h-map .go button.on::before{content:"📍 "}
@media (max-height:500px){#h-map .go{position:absolute;left:190px;right:56px;top:9px;padding:0}#h-map .go span{display:none}}
#h-map button:active{transform:scale(.95)}
#h-map .x{width:38px;height:38px;padding:0;border-radius:50%;font-size:16px}
`;

export type HelmView = {
  /** in a boat or on a deck (the compass shows) */
  afloat: boolean;
  /** the rigging buttons show (at the helm) */
  helm: boolean;
  heading: number; speed: number;
  /** where the wind blows toward, as a bearing; how strong (0..1.5) */
  windTo: number; windK: number;
  sea: [number, number];
  sails: boolean; setStep: number; setName: string; anchored: boolean; weighing: boolean;
  /** the hand map is in this boat (not a chart table) */
  handMap: boolean;
  trim: number; ideal: number; trimRange: [number, number]; hint: string; over: number; upwind: boolean; handsTrim: boolean;
  /** which side the sails lie on (+1 starboard, −1 port) */
  tack: number;
  /** she is yours and you have her helm, or fish from her seat (null: you only stand aboard): what her card says. `point`:
   *  how near the wind she lies (radians); `square`: her sail hangs from a yard; `fed`: how full you are (0..1) */
  ship: { name: string; icon: string; load: number; holds: number; crew: number; point: number; square: boolean; fed: number; /** ... and how much water you have in you */ wet: number } | null;
};

export type HelmAct = "sail-up" | "sail-down" | "anchor" | "map" | "map-closed";
let one: Helm | null = null;
/** the one helm on the page (every island's game uses it in turn) */
export const sharedHelm = () => (one ??= new Helm());

export class Helm {
  private root: { compass: HTMLElement; rig: HTMLElement; map: HTMLElement } | null = null;
  private els: Record<string, HTMLElement> = {};
  /** the map is open: in the hands, or on a chart table */
  mapMode: "hand" | "table" | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private view = { cx: 0, cz: 0, s: 0.5 };
  private seaNow: [number, number] = [0, 0]; private headNow = 0; private windNow = 0;
  /** the screen at the helm (The Realm) */
  private bridge: Bridge | null = null;
  /** the ship's card at the top was tapped (bridge.ts) */
  onCard: () => void = () => {};
  private trackT = 0;
  private drawn = false;
  private pend: number | null = null;
  /** what the buttons do (the game on the island you are at sets it) */
  act: (id: HelmAct) => void = () => {};
  constructor() {
    if (typeof document === "undefined") return;
    if (!document.getElementById("h-css")) { const s = document.createElement("style"); s.id = "h-css"; s.textContent = CSS; document.head.appendChild(s); }
    const mk = (id: string, html: string) => { document.getElementById(id)?.remove(); const e = document.createElement("div"); e.id = id; e.innerHTML = html; document.body.appendChild(e); return e; };
    const ticks = Array.from({ length: 24 }, (_, i) => `<i style="transform:rotate(${i * 15}deg)"></i>`).join("");
    const letters = ["N", "E", "S", "W"].map((l, i) => { const a = (i * Math.PI) / 2, r = 30; return `<b class="${l === "N" ? "n" : ""}" style="transform:translate(${Math.sin(a) * r}px,${-Math.cos(a) * r}px) rotate(${i * 90}deg)">${l}</b>`; }).join("");
    const compass = mk("h-compass", `<div class="dial"><div class="card">${ticks}${letters}</div><div class="wind"><u></u></div><div class="crs"><u></u></div><div class="lub"></div><div class="mid"><span class="hd">000°</span><small class="kn"></small></div></div><div class="trim"><u></u></div><div class="st"></div>`);
    const rig = mk("h-rig", `<button data-a="sail-up"><b>⛵</b>Set sail</button><button data-a="sail-down"><b>🪢</b>Reef</button><button data-a="anchor"><b>⚓</b>Anchor</button><button data-a="map"><b>🗺️</b>Map</button>`);
    rig.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest("button"); if (b) { e.stopPropagation(); this.act(b.dataset.a as "map"); } });
    for (const ev of ["pointerdown", "touchstart", "mousedown"]) rig.addEventListener(ev, (e) => e.stopPropagation());
    const map = mk("h-map", `<div class="sheet"><div class="top"><span class="ttl"></span><button class="x" data-m="close">✕</button></div><div class="go"></div><canvas></canvas><div class="bot"><span class="rd"></span><span><button data-m="in">＋</button> <button data-m="out">−</button> <button data-m="me">◎ Me</button> <button data-m="clear">Clear course</button></span></div><div class="thumb l"></div><div class="thumb r"></div></div>`);
    for (const ev of ["pointerdown", "touchstart", "mousedown", "wheel", "click"]) map.addEventListener(ev, (e) => e.stopPropagation(), { passive: ev !== "wheel" && ev !== "touchstart" });
    map.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button"); if (!b) { if (e.target === map) this.close(); return; }
      const m = b.dataset.m;
      if (m === "close") this.close();
      else if (m === "in") this.zoom(chart?.close ? 2 : 1.5);
      else if (m === "out") this.zoom(chart?.close ? 0.5 : 1 / 1.5);
      else if (m === "me") { this.view.cx = this.seaNow[0]; this.view.cz = this.seaNow[1]; this.draw(); }
      else if (m === "clear") { course = null; saveCourse(); this.draw(); }
    });
    this.root = { compass, rig, map };
    // (a controller's right stick pulls the map about: farm/pads.ts)
    map.addEventListener("pad-pan", (e) => { const [x, y] = (e as CustomEvent<[number, number]>).detail; this.view.cx += (x * 9) / this.view.s; this.view.cz += (y * 9) / this.view.s; this.draw(); });
    if (setting.lake) this.bridge = new Bridge(rig, () => this.onCard());
    for (const k of ["card", "wind", "crs", "hd", "kn", "st", "trim"]) this.els[k] = compass.querySelector(`.${k}`) as HTMLElement;
    this.canvas = map.querySelector("canvas");
    this.bindCanvas();
    addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea")) return;
      if (!this.root!.rig.classList.contains("on") && !this.mapMode && !(setting.wayfind && e.code === "KeyM" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)) return;
      if (e.code === "KeyM") this.act("map");
      else if (e.code === "Escape" && this.mapMode) this.close();
      else if (!this.mapMode && e.code === "KeyZ") this.act(e.shiftKey ? "sail-down" : "sail-up");
      else if (!this.mapMode && e.code === "KeyX" && !document.body.classList.contains("g-dev")) this.act("anchor");
      else if (!this.mapMode && e.code === "KeyC" && !document.body.classList.contains("g-dev")) this.act("sail-down");
    });
  }

  // ── the compass and the buttons, each frame ──
  update(dt: number, v: HelmView | null) {
    if (!this.root) return;
    const on = !!v && v.afloat;
    if (!on || !this.bridge) this.root.compass.classList.toggle("on", on); document.body.classList.toggle("h-sea", on);
    this.root.rig.classList.toggle("on", !!v && v.helm && !this.mapMode);
    if (!v || !on) { this.bridge?.update(null, null, { st: "", cls: "" }); return; }
    this.seaNow = v.sea; this.headNow = v.heading; this.windNow = v.windTo;
    if ((this.trackT -= dt) <= 0) { this.trackT = 3; const l = track[track.length - 1]; if (!l || Math.hypot(l[0] - v.sea[0], l[1] - v.sea[1]) > 4) { track.push([...v.sea]); if (track.length > 400) track.shift(); } }
    const e = this.els;
    // what the sails are doing
    let st = "", cls = "";
    if (v.anchored) { st = v.weighing ? "⚓ Weighing anchor…" : "⚓ At anchor"; }
    else if (v.sails) {
      if (v.setStep === 0) st = "⛵ Sails furled · Set sail to get under way";
      else if (v.upwind) st = "🌬️ Into the wind: slow going";
      else if (v.over > 0.25) { st = "⚠️ Overpressed: reef the sails"; cls = "warn"; }
      else if (v.hint === "luff") st = v.handsTrim ? "🧑‍✈️ The hands are trimming…" : "〰️ Luffing: haul in (stick ↑)";
      else if (v.hint === "stall") st = v.handsTrim ? "🧑‍✈️ The hands are trimming…" : "🪢 Stalled: ease out (stick ↓)";
      else if (v.hint === "good") { st = `✓ ${v.setName} · drawing well`; cls = "ok"; }
    }
    st = forKeys(st);
    const mark: Mark | null = course ? { to: bearing(course[0] - v.sea[0], course[1] - v.sea[1]), d: Math.hypot(course[0] - v.sea[0], course[1] - v.sea[1]) } : null;
    if (course && !st) { const d = Math.hypot(course[0] - v.sea[0], course[1] - v.sea[1]); st = d < 40 ? "📍 You're on the mark" : `📍 Course ${Math.round(bearing(course[0] - v.sea[0], course[1] - v.sea[1]))}° · ${Math.round(d / 10) * 10} m`; }
    const bridged = !!this.bridge?.update(v, mark && mark.d > 15 ? mark : null, { st, cls });
    if (this.bridge) this.root.compass.classList.toggle("on", !bridged);
    if (bridged) return;
    e.card!.style.transform = `rotate(${-v.heading}deg)`;
    e.wind!.style.transform = `rotate(${v.windTo - v.heading}deg)`;
    (e.wind!.firstElementChild as HTMLElement).style.opacity = `${0.45 + 0.4 * Math.min(1, v.windK)}`;
    e.hd!.textContent = `${String(Math.round(v.heading) % 360).padStart(3, "0")}° ${pointOf(v.heading)}`;
    e.kn!.textContent = `${(Math.abs(v.speed) * 1.94).toFixed(1)} kn`;
    if (course) {
      const b = bearing(course[0] - v.sea[0], course[1] - v.sea[1]), d = Math.hypot(course[0] - v.sea[0], course[1] - v.sea[1]);
      e.crs!.classList.toggle("on", d > 15); e.crs!.style.transform = `rotate(${b - v.heading}deg)`;
    } else e.crs!.classList.remove("on");
    if (e.st!.textContent !== st) e.st!.textContent = st;
    e.st!.className = `st ${cls}`;
    const tr = e.trim!, showTrim = v.sails && v.setStep > 0 && !v.anchored;
    tr.classList.toggle("on", showTrim);
    if (showTrim) { // the gauge: green where the trim draws; the marker is where the sheets are (left: hauled in .. right: eased)
      const [lo, hi] = v.trimRange, k = Math.max(0, Math.min(1, 0.5 + (v.trim - v.ideal) / (hi - lo) * 1.4));
      (tr.firstElementChild as HTMLElement).style.left = `${k * 100}%`;
    }
    // the buttons
    if (this.bridge) return;
    const r = this.root.rig, q = (a: string) => r.querySelector(`[data-a="${a}"]`) as HTMLButtonElement;
    q("sail-up").hidden = !v.sails; q("sail-down").hidden = !v.sails;
    q("sail-up").disabled = v.setStep >= 2; q("sail-down").disabled = v.setStep <= 0;
    q("sail-up").innerHTML = `<b>⛵</b>${v.setStep === 0 ? "Set sail" : "More sail"}`;
    q("sail-down").innerHTML = `<b>🪢</b>${v.setStep === 1 ? "Furl" : "Reef"}`;
    const an = q("anchor"); an.classList.toggle("on", v.anchored); an.innerHTML = `<b>⚓</b>${v.anchored ? "Weigh" : "Anchor"}`;
    q("map").hidden = !v.handMap;
  }

  // ── the chart ──
  /** schools of fish to mark on it (sea coordinates) */
  fish: { x: number; z: number; tuna: boolean }[] = [];
  /** friends online, wherever they are */
  folk: { x: number; z: number; name: string; color: string }[] = [];
  /** open the chart: "hand" (a map held in the hands) or "table" (on a chart table) */
  open(mode: "hand" | "table", sea: [number, number], heading: number) {
    if (!this.root) return;
    this.mapMode = mode; this.seaNow = sea; this.headNow = heading;
    const m = this.root.map, sheet = m.querySelector(".sheet") as HTMLElement;
    sheet.className = `sheet ${mode}`;
    (m.querySelector(".ttl") as HTMLElement).textContent = mode === "table" ? "🧭 The chart table" : setting.words("🗺️ Chart of the isles");
    for (const t of m.querySelectorAll(".thumb")) (t as HTMLElement).style.display = mode === "hand" ? "" : "none";
    m.classList.add("on"); m.classList.remove("show"); this.goTo();
    if (!this.drawn) { this.view = { cx: sea[0], cz: sea[1], s: 0.42 }; this.drawn = true; } else { this.view.cx = sea[0]; this.view.cz = sea[1]; }
    this.root.rig.classList.remove("on");
    requestAnimationFrame(() => requestAnimationFrame(() => { m.classList.add("show"); this.draw(); }));
    setTimeout(() => this.draw(), 650);
  }
  /** a button for each town, which puts your mark on it (and takes it off again) */
  private goTo() {
    const box = this.root!.map.querySelector(".go") as HTMLElement, l = setting.wayfind ? chart?.places ?? [] : [];
    if (box.children.length !== (l.length ? l.length + 1 : 0)) {
      box.replaceChildren(); if (l.length) box.append(Object.assign(document.createElement("span"), { textContent: "Guide me to" }));
      for (const p of l) {
        const b = document.createElement("button"); b.textContent = p.name;
        b.addEventListener("click", (e) => { e.stopPropagation(); if (mapMark()?.place === p.name) course = null; else { course = [p.at[0], p.at[1]]; this.view.cx = (p.at[0] + this.seaNow[0]) / 2; this.view.cz = (p.at[1] + this.seaNow[1]) / 2; this.fit(p.at); } saveCourse(); this.draw(); });
        box.append(b);
      }
    }
    this.goLit();
  }
  /** zoomed out until you and a place are both on the map */
  private fit(at: readonly [number, number]) {
    const c = this.canvas!, dx = Math.abs(at[0] - this.seaNow[0]) + 1, dz = Math.abs(at[1] - this.seaNow[1]) + 1;
    this.view.s = Math.max(0.08, Math.min(this.view.s, (c.clientWidth * 0.7) / dx, (c.clientHeight * 0.65) / dz));
  }
  private goLit() { const on = mapMark()?.place; for (const b of this.root!.map.querySelectorAll(".go button")) { const o = b.textContent === on; if (b.classList.contains("on") !== o) { b.classList.toggle("on", o); b.setAttribute("aria-pressed", String(o)); } } }
  close() {
    if (!this.root || !this.mapMode) return;
    const m = this.root.map;
    m.classList.remove("show");
    this.mapMode = null;
    setTimeout(() => { if (!this.mapMode) m.classList.remove("on"); }, 480);
    this.act("map-closed");
  }
  /** keep the open chart's boat where it is now (redrawn a few times a second) */
  tick(sea: [number, number], heading: number) {
    if (!this.mapMode) return;
    this.seaNow = sea; this.headNow = heading;
    if (this.pend === null) this.pend = window.setTimeout(() => { this.pend = null; this.draw(); }, 250);
  }
  private zoom(k: number, px?: number, py?: number) {
    const c = this.canvas!, v = this.view, W = c.clientWidth, H = c.clientHeight;
    const ox = px ?? W / 2, oy = py ?? H / 2, wx = v.cx + (ox - W / 2) / v.s, wz = v.cz + (oy - H / 2) / v.s;
    v.s = Math.max(0.08, Math.min(closest(), v.s * k));
    v.cx = wx - (ox - W / 2) / v.s; v.cz = wz - (oy - H / 2) / v.s;
    this.draw();
  }
  private bindCanvas() {
    const c = this.canvas!, pts = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0;
    c.addEventListener("pointerdown", (e) => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.offsetX, y: e.offsetY }); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); } });
    c.addEventListener("pointermove", (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.offsetX - p.x, dy = e.offsetY - p.y;
      if (pts.size === 1) { this.view.cx -= dx / this.view.s; this.view.cz -= dy / this.view.s; moved += Math.abs(dx) + Math.abs(dy); this.draw(); }
      p.x = e.offsetX; p.y = e.offsetY;
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a!.x - b!.x, a!.y - b!.y); if (pinch > 0) this.zoom(d / pinch, (a!.x + b!.x) / 2, (a!.y + b!.y) / 2); pinch = d; moved += 10; }
    });
    const up = (e: PointerEvent) => {
      if (pts.size === 1 && moved < 6 && pts.has(e.pointerId)) { // a tap: set (or clear) the course
        const v = this.view, W = c.clientWidth, H = c.clientHeight, wx = v.cx + (e.offsetX - W / 2) / v.s, wz = v.cz + (e.offsetY - H / 2) / v.s;
        if (course && Math.hypot(course[0] - wx, course[1] - wz) * v.s < 18) course = null; else course = [wx, wz];
        saveCourse(); this.draw();
      }
      pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
    };
    c.addEventListener("pointerup", up); c.addEventListener("pointercancel", (e) => pts.delete(e.pointerId));
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.offsetX, e.offsetY); }, { passive: false });
  }

  /** each island as a small painted picture of its ground, made once */
  private isleArt = new Map<string, HTMLCanvasElement>();
  /** an island's ground was reshaped: paint them again */
  repaint() { this.isleArt.clear(); this.patches.clear(); }
  private art(i: ChartIsle) {
    let cv = this.isleArt.get(i.id);
    if (cv) return cv;
    const st = i.half > 1000 ? i.half / 400 : i.half > 100 ? 3 : 2, n = Math.floor((2 * i.half) / st);
    cv = document.createElement("canvas"); cv.width = n; cv.height = n;
    const g = cv.getContext("2d")!, img = g.createImageData(n, n), land = new Uint8Array(n * n), hs = new Float32Array(n * n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) { const h = i.heightAt(-i.half + (j + 0.5) * st, -i.half + (k + 0.5) * st); hs[k * n + j] = h; land[k * n + j] = h > 0.05 ? 1 : 0; }
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
      const o = (k * n + j) * 4;
      if (!land[k * n + j] && chart?.close) { img.data[o] = 134; img.data[o + 1] = 180; img.data[o + 2] = 190; img.data[o + 3] = 150; continue; } // (as the ground close to is painted)
      if (!land[k * n + j]) { // the shallows round the coast, a pale wash
        let near = false; for (let a = -2; a <= 2 && !near; a++) for (let b = -2; b <= 2; b++) { const kk = k + a, jj = j + b; if (kk >= 0 && jj >= 0 && kk < n && jj < n && land[kk * n + jj]) { near = true; break; } }
        if (near) { img.data[o] = 150; img.data[o + 1] = 190; img.data[o + 2] = 196; img.data[o + 3] = 90; }
        continue;
      }
      const edge = [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([a, b]) => { const kk = k + a!, jj = j + b!; return kk < 0 || jj < 0 || kk >= n || jj >= n || !land[kk * n + jj]; });
      if (edge) { img.data[o] = 74; img.data[o + 1] = 50; img.data[o + 2] = 29; img.data[o + 3] = 255; continue; }
      const c = i.groundColor(-i.half + (j + 0.5) * st, -i.half + (k + 0.5) * st), h = hs[k * n + j]!;
      // painted: the ground's colour washed toward the paper, darker up high (a hint of the hills)
      const wash = 0.45, sh = Math.max(0.72, 1 - h * 0.012);
      img.data[o] = Math.round((c[0] * (1 - wash) + 0.9 * wash) * 255 * sh); img.data[o + 1] = Math.round((c[1] * (1 - wash) + 0.85 * wash) * 255 * sh); img.data[o + 2] = Math.round((c[2] * (1 - wash) + 0.7 * wash) * 255 * sh); img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.isleArt.set(i.id, cv);
    return cv;
  }
  /** the rough water, shaded (made once): calm paper, then darker washes of blue for each step of swell */
  private roughArt: HTMLCanvasElement | null = null;
  private static R = 1300;
  private rough() {
    if (this.roughArt || !chart) return this.roughArt;
    const n = 200, at = chart.seas ?? [0, 0], R = chart.seas?.[2] ?? Helm.R, cv = document.createElement("canvas"); cv.width = n; cv.height = n;
    const g = cv.getContext("2d")!, img = g.createImageData(n, n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
      const r = chart.rough(at[0] - R + ((j + 0.5) * 2 * R) / n, at[1] - R + ((k + 0.5) * 2 * R) / n), o = (k * n + j) * 4, a = Math.min(1, r / 3);
      img.data[o] = 60; img.data[o + 1] = 104; img.data[o + 2] = 128; img.data[o + 3] = Math.round(a * 120 + (r > 0.05 ? 10 : 0));
    }
    g.putImageData(img, 0, 0);
    return (this.roughArt = cv);
  }
  // ── the land close to (`SeaChart.close`): its ground in small squares painted as they come into view, buildings, trees ──
  private patches = new Map<string, HTMLCanvasElement>();
  private painting = 0;
  /** paint the ground in view, a few milliseconds a frame, over the broad picture of it */
  private ground(g: CanvasRenderingContext2D, W: number, H: number) {
    const near = chart?.close, v = this.view; if (!near || v.s < 0.3) return;
    const n = 32, step = Math.max(0.5, 2 ** Math.ceil(Math.log2(1.6 / v.s))), size = n * step, want: [number, number, string][] = [];
    const x0 = Math.floor((v.cx - W / 2 / v.s) / size), x1 = Math.floor((v.cx + W / 2 / v.s) / size), z0 = Math.floor((v.cz - H / 2 / v.s) / size), z1 = Math.floor((v.cz + H / 2 / v.s) / size);
    const X = (x: number) => Math.round(W / 2 + (x - v.cx) * v.s), Y = (z: number) => Math.round(H / 2 + (z - v.cz) * v.s);
    g.imageSmoothingEnabled = false;
    for (let k = z0; k <= z1; k++) for (let j = x0; j <= x1; j++) {
      const id = `${step}:${j}:${k}`, cv = this.patches.get(id);
      if (!cv) { want.push([j, k, id]); continue; }
      const x = X(j * size), y = Y(k * size), w = X((j + 1) * size) - x, h = Y((k + 1) * size) - y;
      g.fillStyle = "#ead9b0"; g.fillRect(x, y, w, h); g.drawImage(cv, x, y, w, h);
    }
    g.imageSmoothingEnabled = true;
    if (!want.length || this.painting) return;
    const mid = (a: [number, number, string]) => Math.hypot((a[0] + 0.5) * size - v.cx, (a[1] + 0.5) * size - v.cz);
    want.sort((a, b) => mid(a) - mid(b));
    this.painting = requestAnimationFrame(() => {
      this.painting = 0; if (!this.mapMode) return;
      if (this.patches.size > 900) this.patches.clear();
      const till = performance.now() + 9;
      for (const [j, k, id] of want) { this.patches.set(id, this.patch(j * size, k * size, n, step)); if (performance.now() > till) break; }
      this.draw();
    });
  }
  private patch(x0: number, z0: number, n: number, step: number) {
    const near = chart!.close!, cv = document.createElement("canvas"); cv.width = cv.height = n;
    const g = cv.getContext("2d")!, img = g.createImageData(n, n), d = img.data;
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
      const o = (k * n + j) * 4, c = near.ground(x0 + (j + 0.5) * step, z0 + (k + 0.5) * step, step);
      if (!c) { d[o] = 134; d[o + 1] = 180; d[o + 2] = 190; d[o + 3] = 150; continue; }
      // (washed toward the paper, as the broad picture is)
      d[o] = (c[0] * 0.6 + 0.36) * 255; d[o + 1] = (c[1] * 0.6 + 0.34) * 255; d[o + 2] = (c[2] * 0.6 + 0.28) * 255; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }
  private roofs: { t: readonly number[]; at: number; y: number }[] | null = null;
  private groves = new Map<string, readonly { x: number; z: number; r: number; dark: boolean }[]>();
  /** the trees and the buildings from above */
  private standing(g: CanvasRenderingContext2D, W: number, H: number) {
    const near = chart?.close, v = this.view; if (!near || v.s < 0.9) return;
    const X = (x: number) => W / 2 + (x - v.cx) * v.s, Y = (z: number) => H / 2 + (z - v.cz) * v.s;
    if (v.s > 2.4) {
      const size = 32, x0 = Math.floor((v.cx - W / 2 / v.s - 3) / size), x1 = Math.floor((v.cx + W / 2 / v.s + 3) / size), z0 = Math.floor((v.cz - H / 2 / v.s - 3) / size), z1 = Math.floor((v.cz + H / 2 / v.s + 3) / size);
      if (this.groves.size > 600) this.groves.clear();
      for (const dark of [false, true]) {
        g.beginPath();
        for (let k = z0; k <= z1; k++) for (let j = x0; j <= x1; j++) {
          const id = `${j}:${k}`; let l = this.groves.get(id); if (!l) this.groves.set(id, l = near.trees(j * size, k * size, size));
          for (const t of l) if (t.dark === dark) { const x = X(t.x), y = Y(t.z), r = t.r * v.s; g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
        }
        g.fillStyle = dark ? "rgba(58,92,66,.6)" : "rgba(92,132,66,.6)"; g.fill();
        g.strokeStyle = "rgba(40,62,36,.55)"; g.lineWidth = 1; g.stroke();
      }
    }
    if (!this.roofs) { // (all that show from above, the lowest first)
      const t = near.built(); this.roofs = [];
      for (let i = 0; i < t.length; i += 18) { const a = Math.abs((t[i + 6]! - t[i]!) * (t[i + 14]! - t[i + 2]!) - (t[i + 12]! - t[i]!) * (t[i + 8]! - t[i + 2]!)); if (a > 0.02) this.roofs.push({ t, at: i, y: t[i + 1]! + t[i + 7]! + t[i + 13]! }); }
      this.roofs.sort((a, b) => a.y - b.y);
    }
    g.lineWidth = 0.7; g.lineJoin = "round";
    for (const { t, at: i } of this.roofs) {
      const xa = X(t[i]!), ya = Y(t[i + 2]!); if (xa < -40 * v.s || ya < -40 * v.s || xa > W + 40 * v.s || ya > H + 40 * v.s) continue;
      const c = (k: number) => Math.round((t[i + 3 + k]! * 0.8 + 0.16) * 255);
      g.fillStyle = g.strokeStyle = `rgb(${c(0)},${c(1)},${c(2)})`; g.beginPath(); g.moveTo(xa, ya); g.lineTo(X(t[i + 6]!), Y(t[i + 8]!)); g.lineTo(X(t[i + 12]!), Y(t[i + 14]!)); g.closePath(); g.fill(); g.stroke();
    }
  }
  /** the grid over the land: thin lines each square, heavier ones with their numbers */
  private grid(g: CanvasRenderingContext2D, W: number, H: number) {
    const v = this.view, step = gridStep(v.s), main = gridMain(step), [px, pz] = this.seaNow;
    const X = (x: number) => W / 2 + (x - v.cx) * v.s, Y = (z: number) => H / 2 + (z - v.cz) * v.s;
    if (step <= 2) { g.fillStyle = "rgba(255,226,120,.55)"; g.fillRect(X(Math.floor(px / step) * step), Y(Math.floor(pz / step) * step), step * v.s, step * v.s); } // (the square you stand in)
    const xs: number[] = [], zs: number[] = [];
    for (let k = Math.ceil((v.cx - W / 2 / v.s) / step); k * step <= v.cx + W / 2 / v.s; k++) xs.push(k * step);
    for (let k = Math.ceil((v.cz - H / 2 / v.s) / step); k * step <= v.cz + H / 2 / v.s; k++) zs.push(k * step);
    for (const heavy of [false, true]) {
      g.beginPath();
      for (const x of xs) if ((x % main === 0) === heavy) { const a = Math.round(X(x)) + 0.5; g.moveTo(a, 0); g.lineTo(a, H); }
      for (const z of zs) if ((z % main === 0) === heavy) { const a = Math.round(Y(z)) + 0.5; g.moveTo(0, a); g.lineTo(W, a); }
      g.strokeStyle = heavy ? "rgba(62,40,20,.62)" : "rgba(62,40,20,.3)"; g.lineWidth = heavy ? 1.4 : 1; g.stroke();
    }
    return () => { // (the numbers go on last, over everything: along the top, clear of the compass rose, and down the left side)
      g.font = "700 11px system-ui,sans-serif"; g.lineWidth = 3.5; g.lineJoin = "round"; g.strokeStyle = "rgba(243,231,198,.92)"; g.fillStyle = "#4a321d";
      const put = (t: string, x: number, y: number) => { g.strokeText(t, x, y); g.fillText(t, x, y); };
      // (every line's number where there is room for it)
      const each = g.measureText(eastOf(Math.max(...xs.map(Math.abs), 0))).width + 12 < step * v.s ? step : main;
      g.textAlign = "center"; for (const x of xs) if (x % each === 0 && X(x) > 20 && X(x) < W - 128) put(eastOf(x), X(x), 13);
      g.textAlign = "left"; for (const z of zs) if (z % each === 0 && Y(z) > 26 && Y(z) < H - 40) put(northOf(z), 4, Y(z) + 4);
    };
  }
  draw() {
    const c = this.canvas; if (!c || !this.mapMode) return;
    this.goLit();
    const W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!W || !H) return;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext("2d")!, v = this.view;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const X = (sx: number) => W / 2 + (sx - v.cx) * v.s, Y = (sz: number) => H / 2 + (sz - v.cz) * v.s;
    // the paper
    g.fillStyle = "#ead9b0"; g.fillRect(0, 0, W, H);
    const rg = this.rough();
    const swells = () => { const [x, z, R] = chart?.seas ?? [0, 0, Helm.R]; if (rg) { g.imageSmoothingEnabled = true; g.drawImage(rg, X(x - R), Y(z - R), 2 * R * v.s, 2 * R * v.s); } };
    if (!chart?.close) swells();
    // a grid every 200 m, and the swell's names along its edges
    const close = !!chart?.close; // (a land mapped close to has its own grid, over the ground)
    g.strokeStyle = "rgba(90,60,30,.18)"; g.lineWidth = 1;
    if (!close) for (let s = Math.floor((v.cx - W / 2 / v.s) / 200) * 200; s < v.cx + W / 2 / v.s; s += 200) { g.beginPath(); g.moveTo(X(s), 0); g.lineTo(X(s), H); g.stroke(); }
    if (!close) for (let s = Math.floor((v.cz - H / 2 / v.s) / 200) * 200; s < v.cz + H / 2 / v.s; s += 200) { g.beginPath(); g.moveTo(0, Y(s)); g.lineTo(W, Y(s)); g.stroke(); }
    // the islands, their names
    const isles = chart?.isles ?? [];
    // the banks they stand on, in steps like a sounding chart: the deep shelf, the middle one, the pale shallows
    for (const [grow, col] of [[70, "rgba(96,150,168,.20)"], [34, "rgba(120,178,188,.30)"], [12, "rgba(168,212,208,.55)"]] as const) {
      g.fillStyle = col; g.beginPath();
      for (const i of isles) { const R = (i.r * 1.02 + grow * (i.wild ? 0.55 : 1)) * v.s, x = X(i.at[0]), y = Y(i.at[1]); g.moveTo(x + R, y); for (let k = 1; k <= 40; k++) { const a = (k / 40) * Math.PI * 2, w = 1 + 0.07 * Math.sin(a * 3 + i.at[0]) + 0.05 * Math.sin(a * 5 + i.at[1]); g.lineTo(x + Math.cos(a) * R * w, y + Math.sin(a) * R * w); } }
      g.fill();
    }
    g.imageSmoothingEnabled = false;
    for (const i of isles) { const a = this.art(i); g.drawImage(a, X(i.at[0] - i.half), Y(i.at[1] - i.half), 2 * i.half * v.s, 2 * i.half * v.s); }
    g.imageSmoothingEnabled = true;
    this.ground(g, W, H); if (chart?.close) swells(); // (over the painted ground, where there is any)
    g.textAlign = "center"; g.fillStyle = "#4a321d";
    for (const i of isles) {
      if (i.wild && v.s < 0.18) continue; // (zoomed right out, only the islands with people are named)
      if (i.wild) { g.font = "italic 600 11px Georgia,serif"; g.fillText(i.name, X(i.at[0]), Y(i.at[1] + i.r) + 13); continue; }
      if (chart?.places) continue; // (a land's towns have their own names, below)
      g.font = `italic 700 ${Math.max(12, Math.min(22, 14 + v.s * 6))}px Georgia,serif`;
      g.fillText(i.name, X(i.at[0]), Y(i.at[1] + i.r) + 18);
      if (!i.near) { g.font = "600 11px system-ui,sans-serif"; g.fillStyle = "#8a4a2a"; g.fillText("open water: a decked ship", X(i.at[0]), Y(i.at[1] + i.r) + 33); g.fillStyle = "#4a321d"; }
    }
    // the roads, and the towns and castles they go to
    if (chart?.roads && !(close && v.s > 2.4)) { g.lineCap = "round"; g.lineJoin = "round"; for (const [grow, col] of [[1.6, "rgba(74,50,29,.75)"], [0, "#e9d7a8"]] as const) { g.strokeStyle = col; for (const l of chart.roads) { if (l.w < 1.3 && v.s < 0.5) continue; g.lineWidth = Math.max(1.6, l.w * 2 * v.s) + grow; g.beginPath(); l.pts.forEach((q, k) => (k ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.stroke(); } } g.lineCap = "butt"; }
    this.standing(g, W, H);
    const numbers = close ? this.grid(g, W, H) : null;
    for (const q of chart?.places ?? []) {
      const x = X(q.at[0]), y = Y(q.at[1]); if (x < -80 || y < -40 || x > W + 80 || y > H + 40) continue;
      if (q.sea) { g.font = "italic 700 15px Georgia,serif"; g.lineWidth = 3; g.strokeStyle = "rgba(243,231,198,.6)"; g.strokeText(q.name, x, y); g.fillStyle = "#234a5c"; g.fillText(q.name, x, y); continue; }
      g.fillStyle = "#7a2f22"; g.strokeStyle = "#f3e7c6"; g.lineWidth = 1.5; g.beginPath();
      if (q.wood) g.fillStyle = "#2f4a33"; if (q.crag) g.fillStyle = "#565049";
      if (q.castle) { g.moveTo(x - 7, y + 6); g.lineTo(x - 7, y - 7); g.lineTo(x - 3.5, y - 7); g.lineTo(x - 3.5, y - 3); g.lineTo(x + 3.5, y - 3); g.lineTo(x + 3.5, y - 7); g.lineTo(x + 7, y - 7); g.lineTo(x + 7, y + 6); } else if (q.wood) { for (const [a, b] of [[-1.5, 6], [-1.5, 3], [-7, 3], [-3.5, -2], [-5.5, -2], [0, -10], [5.5, -2], [3.5, -2], [7, 3], [1.5, 3], [1.5, 6]] as const) g.lineTo(x + a, y + b); } else if (q.crag) { for (const [a, b] of [[-9, 6], [-4, -4], [-2, -3], [2, -10], [5, -3], [6, -4], [9, 6]] as const) g.lineTo(x + a, y + b); } else { g.moveTo(x - 6, y + 5); g.lineTo(x - 6, y - 2); g.lineTo(x, y - 8); g.lineTo(x + 6, y - 2); g.lineTo(x + 6, y + 5); }
      g.closePath(); g.fill(); g.stroke();
      g.font = "italic 700 15px Georgia,serif"; g.lineWidth = 3.5; g.strokeStyle = "rgba(243,231,198,.85)"; g.strokeText(q.name, x, y + 21); g.fillStyle = "#4a321d"; g.fillText(q.name, x, y + 21);
    }
    // where fish are running, once you know the signs (ranks.ts): a ring of ripples and a fish, the tuna's darker
    const marked: [number, number][] = [];
    if (v.s > 0.14) for (const f of this.fish) {
      const x = X(f.x), y = Y(f.z), k = Math.max(4.5, Math.min(11, 5 + v.s * 4)); if (x < -20 || y < -20 || x > W + 20 || y > H + 20 || marked.some(([a, b]) => Math.hypot(a - x, b - y) < k * 3.4)) continue; // (room between them: zoom in for the rest)
      marked.push([x, y]);
      g.strokeStyle = f.tuna ? "rgba(24,52,92,.55)" : "rgba(30,96,110,.5)"; g.lineWidth = 1; g.beginPath(); g.arc(x, y, k * 1.75, 0, Math.PI * 2); g.stroke();
      g.fillStyle = f.tuna ? "#1c3a66" : "#1f6f78"; g.beginPath(); g.ellipse(x - k * 0.15, y, k * 0.85, k * 0.42, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(x + k * 0.5, y); g.lineTo(x + k * 1.15, y - k * 0.45); g.lineTo(x + k * 1.15, y + k * 0.45); g.closePath(); g.fill();
    }
    // where you've sailed: a dotted track
    if (track.length > 1) { g.setLineDash([2, 5]); g.strokeStyle = "rgba(74,50,29,.55)"; g.lineWidth = 1.5; g.beginPath(); track.forEach((p, k) => (k ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.lineTo(X(this.seaNow[0]), Y(this.seaNow[1])); g.stroke(); g.setLineDash([]); }
    // the course: a dashed line to a cross
    const [px, pz] = this.seaNow;
    let read = `You: ${close ? `${eastOf(px)}, ${northOf(pz)}` : `${Math.round(px)} E, ${Math.round(-pz)} N`} · heading ${Math.round(this.headNow)}° ${pointOf(this.headNow)}`;
    if (course) {
      g.setLineDash([8, 6]); g.strokeStyle = "#b8432f"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(X(px), Y(pz)); g.lineTo(X(course[0]), Y(course[1])); g.stroke(); g.setLineDash([]);
      const cx = X(course[0]), cy = Y(course[1]); g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 7, cy - 7); g.lineTo(cx + 7, cy + 7); g.moveTo(cx + 7, cy - 7); g.lineTo(cx - 7, cy + 7); g.stroke();
      const b = bearing(course[0] - px, course[1] - pz), d = Math.hypot(course[0] - px, course[1] - pz);
      read = `${close ? `Mark: ${eastOf(course[0])}, ${northOf(course[1])} · ` : "Course "}${String(Math.round(b)).padStart(3, "0")}° ${pointOf(b)} · ${d >= 1000 ? (d / 1000).toFixed(1) + " km" : close ? Math.round(d) + " m" : Math.round(d / 10) * 10 + " m"} · tap the cross to clear`;
    } else read += setting.words(" · tap the sea to set a course");
    for (const f of this.folk) {
      const x = X(f.x), y = Y(f.z); if (x < -40 || y < -20 || x > W + 40 || y > H + 20) continue;
      g.fillStyle = f.color; g.strokeStyle = "#2a1a0c"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); g.stroke();
      g.textAlign = "center"; g.font = "700 12px system-ui,sans-serif"; g.lineWidth = 3.5; g.strokeStyle = "rgba(243,231,198,.9)"; g.strokeText(f.name, x, y - 11); g.fillStyle = "#2a1a0c"; g.fillText(f.name, x, y - 11);
    }
    // you: a little ship, pointing your heading
    g.save(); g.translate(X(px), Y(pz)); g.rotate((this.headNow * Math.PI) / 180);
    g.fillStyle = "#b8432f"; g.strokeStyle = "#2a1a0c"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -12); g.lineTo(7, 7); g.lineTo(0, 3); g.lineTo(-7, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
    // the compass rose, top right, and the wind under it
    const rx = W - 58, ry = 62, rr = 40;
    g.save(); g.translate(rx, ry);
    g.strokeStyle = "#4a321d"; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, rr, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(0, 0, rr - 6, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4, L = k % 2 ? rr * 0.55 : rr - 2;
      g.fillStyle = k % 2 ? "#8a6a40" : k === 0 ? "#b8432f" : "#4a321d";
      g.beginPath(); g.moveTo(Math.sin(a) * L, -Math.cos(a) * L); g.lineTo(Math.sin(a + 0.25) * 7, -Math.cos(a + 0.25) * 7); g.lineTo(Math.sin(a - 0.25) * 7, -Math.cos(a - 0.25) * 7); g.closePath(); g.fill();
    }
    g.font = "700 12px Georgia,serif"; g.fillStyle = "#4a321d"; g.fillText("N", 0, -rr - 4);
    g.restore();
    g.save(); g.translate(rx, ry + rr + 34); g.rotate((this.windNow * Math.PI) / 180);
    g.strokeStyle = "#3a6a86"; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -12); g.stroke();
    g.fillStyle = "#3a6a86"; g.beginPath(); g.moveTo(0, -16); g.lineTo(5, -8); g.lineTo(-5, -8); g.closePath(); g.fill();
    g.restore(); g.font = "600 11px system-ui,sans-serif"; g.fillStyle = "#3a6a86"; g.fillText("wind", rx, ry + rr + 62);
    numbers?.();
    // a scale: one square of the grid; without one, 100 m (or 500 m zoomed out)
    const sm = close ? gridStep(v.s) : v.s > 0.6 ? 100 : v.s > 0.15 ? 500 : 1000, sw = sm * v.s, sx = close ? 52 : 16; // (clear of the thumb that holds the map)
    g.strokeStyle = "#4a321d"; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, H - 18); g.lineTo(sx + sw, H - 18); g.moveTo(sx, H - 23); g.lineTo(sx, H - 13); g.moveTo(sx + sw, H - 23); g.lineTo(sx + sw, H - 13); g.stroke();
    g.textAlign = "left"; g.font = "600 11px system-ui,sans-serif"; g.fillStyle = "#4a321d";
    const says = `${sm >= 1000 ? `${sm / 1000} km` : `${sm} m`}${close ? " squares" : ""}`; if (close) { g.lineWidth = 3.5; g.strokeStyle = "rgba(243,231,198,.92)"; g.strokeText(says, sx + 6 + sw, H - 14); } g.fillText(says, sx + 4 + sw, H - 14);
    const rd = this.root!.map.querySelector(".rd") as HTMLElement; if (rd.textContent !== read) rd.textContent = read;
  }
}
