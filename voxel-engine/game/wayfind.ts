/**
 * The compass on foot, in the saddle and on a wagon (`setting.wayfind`; at a boat's helm the ship's own strip takes
 * over, game/bridge.ts): a strip that slides past as you turn, with what you may want to find on it.
 *
 *  - The quest you follow (gold), your mark on the map (📍) and whatever is after you (red) always show: out of view,
 *    they wait at the end of the strip you should turn toward. Towns and friends show when you look their way.
 *  - Face any of them and its name and distance come up under the strip.
 *  - A tap on it opens the map (M on a keyboard, d-pad right on a controller).
 *
 * What shows when follows the pattern cards of RoyalNoob/game-ui-design-skill (MIT): the player's threats and goals
 * before places, a glance first and the detail on focus, and no element over the middle of the view.
 */
export type WayKind = "quest" | "mark" | "threat" | "friend" | "town" | "castle" | "wood" | "crag";
/** something to find: its bearing (degrees), how far (m) */
export type Way = { kind: WayKind; name: string; to: number; d: number; icon?: string; color?: string; /** the line at the top already names it */ told?: boolean };

const NAMES = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], PX = 1.7; // (of the strip, to a degree)
/** what matters more is drawn over the rest, and is named first */
const RANK: Record<WayKind, number> = { threat: 5, quest: 4, mark: 3, friend: 2, castle: 1, town: 1, wood: 1, crag: 1 };
const KEPT = new Set<WayKind>(["quest", "mark", "threat"]);
const FACING = 7; // (degrees either side that count as facing it)
export const turnTo = (to: number, heading: number) => ((to - heading + 540) % 360 + 360) % 360 - 180;
export const farText = (d: number) => (d < 995 ? `${Math.round(d / (d < 100 ? 1 : 10)) * (d < 100 ? 1 : 10)} m` : `${(d / 1000).toFixed(1)} km`);
/** the one you face: the most important within a few degrees, then the most nearly ahead */
export function facing(ways: readonly Way[], heading: number): Way | null {
  let best: Way | null = null, s = -Infinity;
  for (const w of ways) { const a = Math.abs(turnTo(w.to, heading)); if (a > FACING) continue; const k = RANK[w.kind] * 10 - a; if (k > s) { s = k; best = w; } }
  return best;
}

const HOUSE = `<svg viewBox="-8 -9 16 16" width="15" height="15"><path d="M-6 5V-2L0-8 6-2V5Z" fill="#7a2f22" stroke="#f3e7c6" stroke-width="1.4"/></svg>`;
const FIR = `<svg viewBox="-8 -11 16 18" width="14" height="16"><path d="M-1.5 6V3H-7L-3.5-2H-5.5L0-10 5.5-2H3.5L7 3H1.5V6Z" fill="#2f4a33" stroke="#f3e7c6" stroke-width="1.4"/></svg>`;
const CRAG = `<svg viewBox="-10 -11 20 18" width="17" height="15"><path d="M-9 6L-4-4-2-3 2-10 5-3 6-4 9 6Z" fill="#565049" stroke="#f3e7c6" stroke-width="1.4"/></svg>`;
const KEEP = `<svg viewBox="-9 -9 18 17" width="16" height="15"><path d="M-7 6V-7H-3.5V-3H3.5V-7H7V6Z" fill="#7a2f22" stroke="#f3e7c6" stroke-width="1.4"/></svg>`;
const CSS = `
/* (--cp: how far the lines under it move down; on a wide screen it has room in the top row) */
body{--cp:0px}
#w-way{position:fixed;z-index:4;display:none;box-sizing:border-box;height:46px;padding:0;background:none!important;border:0;border-radius:0;box-shadow:none!important;color:#f8f6ed;touch-action:manipulation;-webkit-tap-highlight-color:transparent;text-align:center;
  top:calc(8px + var(--st,0px));right:calc(166px + var(--sr,0px));width:min(300px,calc(100vw - 500px - var(--sl,0px) - var(--sr,0px)))}
body.w-on.walk:not(.h-helm):not(.h-sea):not(.g-building):not(.g-dev) #w-way{display:block}
@media (min-width:1100px){#w-way{right:auto;left:50%;transform:translateX(-50%);width:340px}}
@media (max-width:760px){
  body.w-on.walk:not(.h-helm):not(.h-sea){--cp:48px}
  #w-way{top:calc(56px + var(--st,0px));left:calc(126px + var(--sl,0px));right:calc(92px + var(--sr,0px));width:auto}
}
#w-way .strip{position:relative;display:flex;height:30px;box-sizing:border-box;border-radius:6px;overflow:hidden}
#w-way .tape{flex:1;position:relative;min-width:0;overflow:hidden;background:rgba(243,231,198,.95);box-shadow:inset 0 0 12px rgba(90,55,20,.5)}
#w-way .run{position:absolute;left:50%;top:0;height:100%;width:0;will-change:transform}
#w-way .run i{position:absolute;bottom:0;width:1.5px;height:6px;background:#6b4a2b}#w-way .run i.l{height:9px}
#w-way .run b{position:absolute;top:3px;width:40px;margin-left:-20px;text-align:center;font:800 14px/1 Georgia,serif;color:#4a321d}
#w-way .run b.n{color:#b8321a}#w-way .run b.s{font-size:11px;top:5px;opacity:.75}
#w-way .now{position:absolute;left:50%;top:0;margin-left:-5px;border:5px solid transparent;border-top:7px solid #b8321a}
#w-way .ways span{position:absolute;left:50%;top:0;width:24px;height:28px;margin-left:-12px;display:flex;align-items:center;justify-content:center;font-size:15px;line-height:1;will-change:transform}
#w-way .ways .quest u{width:13px;height:13px;transform:rotate(45deg);background:#f0b32e;border:2px solid #4a321d;box-sizing:border-box}
#w-way .ways .friend u{width:12px;height:12px;border-radius:50%;border:2px solid #2a1a0c;box-sizing:border-box}
#w-way .ways .threat{background:#b8321a;border-radius:6px;height:24px;top:2px;animation:gpulse .7s infinite}
#w-way .ways .end::after{content:"";position:absolute;top:8px;border:6px solid transparent}
#w-way .ways .end.l::after{right:19px;border-right:7px solid #b8321a}#w-way .ways .end.r::after{left:19px;border-left:7px solid #b8321a}
#w-way .map{flex:none;width:32px;display:flex;flex-direction:column;gap:1px;align-items:center;justify-content:center;font-size:14px;line-height:1}#w-way .map::after{content:"Map";font:700 8.5px/1 system-ui,sans-serif}
#w-way .says{display:block;height:16px;font:750 12px/16px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px #000,0 0 2px #000,0 0 5px #000}
#w-way:active .strip{filter:brightness(.9)}
@media (prefers-reduced-motion:reduce){#w-way .ways .threat{animation:none}}
/* a word under each round button that is only a picture */
:is(#g-right>button,#s-btns button){flex-direction:column;gap:2px;font-size:17px!important}
:is(#g-right>button,#s-btns button)::before{order:2;font:700 9px/1 system-ui,sans-serif;letter-spacing:.01em}
#g-build-btn::before{content:"Build"}#g-bag::before{content:"Pack"}#g-menu::before{content:"Menu"}#s-btns button:nth-child(1)::before{content:"Emote"}#s-btns button:nth-child(2)::before{content:"Chat"}
/* what stood in the middle under the top row makes room */
html body.g-on.w-on #g-guide{top:calc(56px + var(--st) + var(--tut) + var(--cp))}
html body.g-on.w-on #g-jobs{top:calc(56px + var(--st) + var(--tut) + var(--cp))}
html body.g-on.w-on.g-guided #g-jobs{top:calc(106px + var(--st) + var(--tut) + var(--cp))}
body.g-on.w-on #g-foe,body.g-on.w-on #g-noticed{top:calc(104px + var(--st) + var(--tut) + var(--cp))}
body.g-on.w-on.g-guided #g-foe,body.g-on.w-on.g-guided #g-noticed{top:calc(142px + var(--st) + var(--tut) + var(--cp))}
html body.g-on.w-on.g-hint:not(.g-tut) #help{top:calc(56px + var(--st) + var(--cp))}
`;

export class Wayfinder {
  private el: HTMLButtonElement; private run: HTMLElement; private box: HTMLElement; private says: HTMLElement; private tape: HTMLElement;
  private pins: { w: Way; e: HTMLElement; was: string }[] = [];
  private on = false; private half = 80; private said = ""; private slid = "";
  private watch: ResizeObserver;
  constructor(open: () => void) {
    if (!document.getElementById("w-css")) { const s = document.createElement("style"); s.id = "w-css"; s.textContent = CSS; document.head.appendChild(s); }
    document.getElementById("w-way")?.remove();
    const e = (this.el = document.createElement("button")); e.id = "w-way"; e.setAttribute("aria-label", "Compass: open the map");
    // (three turns of the compass, so the strip never runs out at north)
    const run = Array.from({ length: 73 }, (_, k) => {
      const d = k * 15 - 360, x = d * PX, name = d % 45 === 0 ? NAMES[((d / 45) % 8 + 8) % 8]! : "";
      return `<i class="${name ? "l" : ""}" style="left:${x}px"></i>${name ? `<b class="${name === "N" ? "n" : name.length > 1 ? "s" : ""}" style="left:${x}px">${name}</b>` : ""}`;
    }).join("");
    e.innerHTML = `<span class="strip b-wood"><span class="tape"><span class="run">${run}</span><span class="now"></span><span class="ways"></span></span><span class="map">🗺️</span></span><span class="says"></span>`;
    e.addEventListener("pointerdown", (v) => v.stopPropagation()); e.addEventListener("click", (v) => { v.stopPropagation(); open(); });
    document.body.appendChild(e);
    const q = (s: string) => e.querySelector(s) as HTMLElement;
    this.run = q(".run"); this.box = q(".ways"); this.says = q(".says"); this.tape = q(".tape");
    this.watch = new ResizeObserver(() => { this.half = this.tape.clientWidth / 2; }); this.watch.observe(this.tape);
  }
  /** what there is to find now (a few times a second) */
  find(ways: readonly Way[]) {
    const l = [...ways].sort((a, b) => RANK[a.kind] - RANK[b.kind]);
    while (this.pins.length > l.length) this.pins.pop()!.e.remove();
    l.forEach((w, i) => {
      const p = (this.pins[i] ??= { w, e: this.box.appendChild(document.createElement("span")), was: "" }), k = `${w.kind}${w.icon}${w.color}`; p.w = w;
      if (p.e.dataset.k === k) return;
      p.e.dataset.k = k; p.was = ""; p.e.innerHTML = w.kind === "town" ? HOUSE : w.kind === "castle" ? KEEP : w.kind === "wood" ? FIR : w.kind === "crag" ? CRAG : w.kind === "quest" || w.kind === "friend" ? "<u></u>" : "";
      if (w.kind === "friend") (p.e.firstElementChild as HTMLElement).style.background = w.color ?? "#4a321d";
      if (w.kind === "mark" || w.kind === "threat") p.e.textContent = w.icon ?? "📍";
    });
  }
  /** each frame: which way you look (degrees; null: put it away) */
  update(heading: number | null) {
    if ((heading !== null) !== this.on) { this.on = heading !== null; document.body.classList.toggle("w-on", this.on); }
    if (heading === null) return;
    const s = `translateX(${(-heading * PX).toFixed(1)}px)`; if (s !== this.slid) { this.slid = s; this.run.style.transform = s; }
    this.place(heading); this.say(heading);
  }
  private place(heading: number) {
    const edge = this.half - 20;
    for (const p of this.pins) {
      const x = turnTo(p.w.to, heading) * PX, out = Math.abs(x) > edge, hide = out && !KEPT.has(p.w.kind);
      const cls = `${p.w.kind}${out ? ` end ${x < 0 ? "l" : "r"}` : ""}`, k = hide ? "-" : `${Math.max(-edge, Math.min(edge, x)).toFixed(1)}${cls}`;
      if (k === p.was) continue; p.was = k;
      p.e.style.display = hide ? "none" : ""; if (hide) continue;
      p.e.className = cls; p.e.style.transform = `translateX(${Math.max(-edge, Math.min(edge, x)).toFixed(1)}px)`;
    }
  }
  private say(heading: number) {
    const f = facing(this.pins.map((p) => p.w), heading), t = f && !f.told ? `${f.name} · ${farText(f.d)}` : "";
    if (t !== this.said) { this.said = t; this.says.textContent = t; }
  }
  dispose() { this.watch.disconnect(); this.el.remove(); document.body.classList.remove("w-on"); }
}
