/**
 * The screen at the helm (The Realm): while you steer a boat of yours, what a town needs is put away and this takes
 * its place.
 *
 *  - The ship's card (top left): her name, how full her hold is, the hands aboard, and how hungry you are.
 *  - The strip (top): your speed, a compass that slides past as you turn, and how far the mark on your chart is.
 *    Under it, what the sails are doing in words.
 *  - The wind dial: your boat from above, bow up, with her sail where it is set and a green ghost where it would draw
 *    best; the blue arrow is the wind, the red wedge is where she can only crawl.
 *  - The sail lever (right thumb): more sail, less sail, and how much is up. The anchor and the map beside it.
 *  - The stick is the ship's wheel: sideways steers, up hauls the sheets in, down eases them.
 *
 * game/helm.ts owns it and hands it the same view it gives the plain compass; styles hang on `body.h-helm`.
 */
import type { HelmAct, HelmView } from "./helm";

/** the mark on the chart: its bearing, and how far (m) */
export type Mark = { to: number; d: number };

const PX = 1.7; // (of the strip, to a degree)
const WHEEL = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -60 120 120"><g stroke="#d9b36a" stroke-opacity=".75" fill="none"><circle r="43" stroke-width="7"/>${[0, 45, 90, 135].map((a) => `<path d="M0-58V58" stroke-width="4" transform="rotate(${a})"/>`).join("")}</g></svg>`)}")`;

const LEFT = `left:calc(10px + var(--sl,0px));right:auto`;
const CSS = `
#b-card,#b-strip,#b-dial{display:none}
@media (max-height:500px){body.h-deck #g-say{top:47%}} /* (standing aboard under sail: under the sail's own line) */
body.h-helm #b-card,body.h-helm #b-strip{display:flex}body.h-helm.h-canvas #b-dial{display:block}
/* what a town needs, put away */
body.h-helm #g-top,body.h-helm #g-jobs,body.h-helm #ch-chart,body.h-helm:not(.s-visit) #s-btns{display:none!important}

#b-card,#b-strip,#b-dial{position:fixed;z-index:4;pointer-events:none;color:#f8f6ed;box-sizing:border-box}
.b-wood{background:linear-gradient(rgba(58,38,22,.9),rgba(38,25,15,.9));border:1.5px solid #c9a04a;box-shadow:0 6px 20px rgba(0,0,0,.3)}
#b-card{left:calc(8px + var(--sl,0px));top:calc(8px + var(--st,0px));height:44px;border-radius:12px;align-items:center;gap:9px;padding:0 12px 0 10px;font:700 13.5px/1.2 system-ui,sans-serif;white-space:nowrap}
#b-card>b{font-size:22px;line-height:1}
#b-card small{display:flex;gap:9px;align-items:center;font-size:11.5px;font-weight:600;opacity:.92}
#b-card i{display:inline-block;width:34px;height:6px;margin-left:4px;border-radius:3px;background:rgba(255,255,255,.22);overflow:hidden;vertical-align:1px}#b-card u{display:block;height:100%;background:#f3b45a}
#b-card{pointer-events:auto;cursor:pointer;touch-action:manipulation}#b-card i{width:24px}#b-card u.wet{background:#58b4ea}
#b-card.low u:not(.wet),#b-card.dry u.wet{background:#e5533b}#b-card.low i:not(:has(.wet)),#b-card.dry i:has(.wet){outline:1.5px solid #ff8a6a}

#b-strip{left:calc(8px + var(--sl,0px));right:calc(96px + var(--sr,0px));top:calc(60px + var(--st,0px) + var(--tut,0px));height:44px;border-radius:12px;overflow:hidden}
#b-strip>div{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:54px;padding:0 6px;box-sizing:border-box;font:800 17px/1 system-ui,sans-serif}
#b-strip>div small{margin-top:3px;font-size:9.5px;font-weight:700;opacity:.8}
#b-strip .far{color:#ffd24a}#b-strip .far:empty{display:none}
#b-strip .tape{flex:1;position:relative;min-width:0;padding:0;overflow:hidden;background:rgba(243,231,198,.95);box-shadow:inset 0 0 14px rgba(90,55,20,.55)}
#b-strip .run{position:absolute;left:50%;top:0;height:100%;width:0;will-change:transform}
#b-strip .run i{position:absolute;bottom:0;width:1.5px;height:8px;background:#6b4a2b}
#b-strip .run b{position:absolute;bottom:10px;width:40px;margin-left:-20px;text-align:center;font:800 14px/1 Georgia,serif;color:#4a321d}
#b-strip .run b.n{color:#b8321a}#b-strip .run b.s{font-size:11px;opacity:.75}
#b-strip .now{position:absolute;left:50%;top:0;margin-left:-6px;border:6px solid transparent;border-top:8px solid #b8321a}
#b-strip .mark{position:absolute;left:50%;bottom:1px;margin-left:-8px;font-size:14px;line-height:1;filter:drop-shadow(0 1px 1px #0006)}
#b-strip .mark[hidden]{display:none}

#b-say{position:absolute;pointer-events:none}
body.h-helm #b-say{display:block}#b-say{display:none;position:fixed;z-index:4;left:calc(118px + var(--sl,0px));top:calc(112px + var(--st,0px) + var(--tut,0px));max-width:calc(100vw - 128px);box-sizing:border-box;padding:6px 11px;border-radius:14px;font:700 12.5px/1.25 system-ui,sans-serif;color:#fff;background:rgba(14,28,37,.78);border:1px solid rgba(255,255,255,.22)}
body #b-say:empty{display:none}#b-say.warn{background:rgba(160,52,30,.92)}#b-say.ok{background:rgba(36,104,72,.9)}

#b-dial{left:calc(8px + var(--sl,0px));top:calc(112px + var(--st,0px) + var(--tut,0px));width:104px;height:104px}
#b-dial svg{display:block;width:100%;height:100%;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))}
#b-dial span{position:absolute;left:0;right:0;bottom:-15px;text-align:center;font:700 11px/1 system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 2px #000}

/* the lever, the anchor and the map: under the action button, by the right thumb */
body.b-on #h-rig{left:auto;top:auto;right:calc(14px + var(--sr,0px));bottom:calc(16px + var(--sb,0px));transform:none;flex-direction:row-reverse;align-items:flex-end;gap:10px}
body.b-on #h-rig .lever{display:flex;flex-direction:column;width:72px;height:150px;border-radius:20px;overflow:hidden}
body.b-on #h-rig .lever[hidden]{display:none}
body.b-on #h-rig .lever button{width:100%;height:48px;flex:none;border:0;border-radius:0;background:none;box-shadow:none;font-size:11.5px;color:#f8f6ed}
body.b-on #h-rig .lever button b{font-size:15px}
body.b-on #h-rig .lever button:active{background:rgba(255,255,255,.18);transform:none}body.b-on #h-rig .lever button:disabled{opacity:.35}
body.b-on #h-rig .lever .is{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:rgba(0,0,0,.28);font:750 11px/1 system-ui,sans-serif;color:#f8f6ed;pointer-events:none}
body.b-on #h-rig .lever .is u{display:block;width:40px;height:9px;border-radius:3px;background:rgba(255,255,255,.18)}body.b-on #h-rig .lever .is u.up{background:#f3e7c6}
body.b-on #h-rig .side{display:flex;flex-direction:column;gap:10px}
body.b-on #h-rig .side button{width:62px;height:62px}
body.h-helm.touchy #base{background:${WHEEL} center/100% 100% no-repeat,rgba(38,25,15,.35);border-color:transparent}
body.h-helm.h-canvas.touchy #base::before,body.h-helm.h-canvas.touchy #base::after{position:absolute;left:0;right:0;text-align:center;font:750 11px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000,0 0 2px #000}
body.h-helm.h-canvas.touchy #base::before{content:"▲ Haul in";top:-15px}body.h-helm.h-canvas.touchy #base::after{content:"▼ Ease out";bottom:-15px}
/* the quest you follow: under the words, clear of the dial */
html body.g-on.h-helm #g-guide{left:calc(118px + var(--sl,0px));transform:none;top:calc(150px + var(--st,0px) + var(--tut,0px));max-width:calc(100vw - 130px)}
body.h-helm #s-btns{flex-direction:column;right:calc(8px + var(--sr,0px));top:calc(106px + var(--st,0px) + var(--tut,0px))}

/* held sideways (and on a computer): the strip in the middle, the dial by the wheel, the actions left of the lever */
@media (min-aspect-ratio:1/1){
  #b-strip{left:50%;right:auto;transform:translateX(-50%);top:calc(8px + var(--st,0px));width:min(400px,calc(100vw - 430px - var(--sl,0px) - var(--sr,0px)))}
  #b-say{left:50%;transform:translateX(-50%);top:calc(60px + var(--st,0px) + var(--tut,0px));max-width:min(400px,46vw);text-align:center}
  html body.g-on.h-helm #g-guide{left:50%;transform:translateX(-50%);top:calc(94px + var(--st,0px) + var(--tut,0px));max-width:min(400px,46vw)}
  #b-dial{top:auto;bottom:calc(34px + var(--sb,0px));left:calc(164px + var(--sl,0px))}
  body:not(.touchy) #b-dial{left:calc(16px + var(--sl,0px))}
}
@media (max-height:500px){
  body.b-on #h-compass{right:calc(162px + var(--sr,0px))} /* (standing on deck: clear of the build button) */
  body.h-helm.touchy #base{bottom:calc(30px + var(--sb,0px))}
  body.b-on #h-rig{flex-direction:row-reverse}body.b-on #h-rig .side button{width:62px;height:62px}
  body.h-helm.touchy #g-act{right:calc(178px + var(--sr,0px));bottom:calc(16px + var(--sb,0px))}
  body.h-helm.touchy #g-act2{right:calc(181px + var(--sr,0px));bottom:calc(102px + var(--sb,0px))}
  body.h-helm.s-visit #s-btns{flex-direction:row;top:calc(100px + var(--st,0px))}
}
body.h-helm:not(.touchy) #g-act{right:calc(184px + var(--sr,0px))}body.h-helm:not(.touchy) #g-act2{right:calc(282px + var(--sr,0px))}
/* (thumb buttons you moved yourself, ☰ ▸ Touch controls, may lie where the lever goes: then it stands over on the left, as it used to) */
@media (orientation:portrait){body.b-on.tl-own-portrait #h-rig{${LEFT};bottom:auto;top:calc(236px + var(--st,0px) + var(--tut,0px))}}
@media (orientation:landscape){body.b-on.tl-own-landscape #h-rig{${LEFT};bottom:calc(178px + var(--sb,0px));flex-direction:row}body.b-on.tl-own-landscape #h-rig .lever{height:132px}body.b-on.tl-own-landscape #h-rig .lever button{height:42px}}
@media (orientation:landscape) and (max-height:500px){body.b-on.tl-own-landscape #h-rig .side button{width:56px;height:56px}}
body.g-building #b-card,body.g-building #b-strip,body.g-building #b-say,body.g-building #b-dial,body:has(#g-panel.on) #b-dial,body:has(#g-panel.on) #b-say{display:none!important}
`;

const NAMES = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], STEPS = ["Furled", "Reefed", "Full"];
const wrap = (d: number) => ((d + 540) % 360) - 180;
const blows = (k: number) => (k < 0.35 ? "Light air" : k < 0.7 ? "Breeze" : k < 1.05 ? "Fresh wind" : "Strong wind");

export class Bridge {
  private el: Record<string, HTMLElement | SVGElement> = {};
  private on = false; private canvas = false; private wedge = -1; private square: boolean | null = null;
  constructor(private rig: HTMLElement, onCard: () => void) {
    if (!document.getElementById("b-css")) { const s = document.createElement("style"); s.id = "b-css"; s.textContent = CSS; document.head.appendChild(s); }
    const mk = (id: string, cls: string, html: string) => { document.getElementById(id)?.remove(); const e = document.createElement("div"); e.id = id; e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
    // (three turns of the compass, so the strip never runs out at north)
    const run = Array.from({ length: 73 }, (_, k) => {
      const d = k * 15 - 360, x = d * PX, name = d % 45 === 0 ? NAMES[(((d / 45) % 8) + 8) % 8]! : "";
      return `<i style="left:${x}px${name ? ";height:11px" : ""}"></i>${name ? `<b class="${name === "N" ? "n" : name.length > 1 ? "s" : ""}" style="left:${x}px;bottom:14px">${name}</b>` : ""}`;
    }).join("");
    const card = mk("b-card", "b-wood", `<b></b><span><span class="nm"></span><small><span class="load"></span><span class="crew"></span><span>🍽<i><u></u></i></span><span>💧<i><u class="wet"></u></i></span></small></span>`);
    card.setAttribute("role", "button"); card.setAttribute("aria-label", "How you are");
    card.addEventListener("pointerdown", (e) => e.stopPropagation()); card.addEventListener("click", (e) => { e.stopPropagation(); onCard(); });
    const strip = mk("b-strip", "b-wood", `<div class="kn"><span></span><small>knots</small></div><div class="tape"><div class="run">${run}</div><span class="mark" hidden>📍</span><div class="now"></div></div><div class="far"></div>`);
    const say = mk("b-say", "", "");
    const dial = mk("b-dial", "", `<svg viewBox="-56 -56 112 112"><circle r="50" fill="#14303c" fill-opacity=".88" stroke="#c9a04a" stroke-width="3"/>
      <path class="no" fill="#d8563a" fill-opacity=".5"/>
      <path d="M0-29C10-15 11 3 8 24Q0 28-8 24C-11 3-10-15 0-29Z" fill="#8a5f38" stroke="#f3e7c6" stroke-width="1.6"/>
      <g class="best"><path stroke="#7be07b" stroke-width="6" stroke-opacity=".5" stroke-linecap="round"/></g><g class="boom"><path stroke="#fff8e4" stroke-width="4" stroke-linecap="round"/></g>
      <circle cy="-7" r="3" fill="#4a321d"/>
      <g class="wind"><path d="M0-31L8-46H3V-54H-3V-46H-8Z" fill="#8fdcff" stroke="#0d2530" stroke-width="1.2"/></g></svg><span></span>`);
    rig.innerHTML = `<div class="lever b-wood"><button data-a="sail-up"><b>▲</b>More sail</button><div class="is"><u></u><u></u><span></span></div><button data-a="sail-down"><b>▼</b>Reef</button></div><div class="side"><button data-a="map"><b>🗺️</b>Map</button><button data-a="anchor"><b>⚓</b><span>Anchor</span></button></div>`;
    const q = (r: Element, s: string) => r.querySelector(s) as HTMLElement;
    this.el = { card, icon: q(card, "b"), nm: q(card, ".nm"), load: q(card, ".load"), crew: q(card, ".crew"), fed: q(card, "u"), wet: q(card, ".wet"), kn: q(strip, ".kn span"), run: q(strip, ".run"), mark: q(strip, ".mark"), tape: q(strip, ".tape"), far: q(strip, ".far"), say,
      no: q(dial, ".no"), best: q(dial, ".best"), boom: q(dial, ".boom"), wind: q(dial, ".wind"), blow: q(dial, "span"), lever: q(rig, ".lever"), up: q(rig, '[data-a="sail-up"]'), down: q(rig, '[data-a="sail-down"]'), is: q(rig, ".is"), anchor: q(rig, '[data-a="anchor"]'), map: q(rig, '[data-a="map"]') };
    document.body.classList.add("b-on");
  }
  private text(k: string, t: string) { const e = this.el[k]!; if (e.textContent !== t) e.textContent = t; }

  /** each frame at the helm (null: you are not). True while it has the screen */
  update(v: HelmView | null, mark: Mark | null, said: { st: string; cls: string }) {
    const s = v?.ship, on = !!v && !!s, canvas = on && v!.sails, cl = document.body.classList;
    if (on !== this.on) { this.on = on; cl.toggle("h-helm", on); }
    if (canvas !== this.canvas) { this.canvas = canvas; cl.toggle("h-canvas", canvas); }
    if (!v || !s) return false;
    const E = this.el, turn = (k: string, deg: number) => E[k]!.setAttribute("transform", `rotate(${deg.toFixed(1)})`);
    // her card
    this.text("icon", s.icon); this.text("nm", s.name); this.text("load", s.holds ? `📦 ${s.load}/${s.holds}` : ""); this.text("crew", s.crew ? `🧑‍✈️ ${s.crew}` : "");
    E.load!.style.display = s.holds ? "" : "none"; E.crew!.style.display = s.crew ? "" : "none";
    E.fed!.style.width = `${Math.round(s.fed * 100)}%`; E.wet!.style.width = `${Math.round(s.wet * 100)}%`; E.card!.classList.toggle("low", s.fed < 0.25); E.card!.classList.toggle("dry", s.wet < 0.25);
    // the strip
    this.text("kn", (Math.abs(v.speed) * 1.94).toFixed(1)); E.run!.style.transform = `translateX(${(-v.heading * PX).toFixed(1)}px)`;
    const m = E.mark as HTMLElement; m.hidden = !mark;
    if (mark) {
      const half = (E.tape as HTMLElement).clientWidth / 2 - 9, x = Math.max(-half, Math.min(half, wrap(mark.to - v.heading) * PX)); // (behind you: it waits at the end you should turn to)
      m.style.transform = `translateX(${x.toFixed(1)}px)`;
    }
    const far = mark ? (mark.d < 995 ? `${Math.round(mark.d / 10) * 10}` : (mark.d / 1000).toFixed(1)) : "", unit = mark && mark.d >= 995 ? "km" : "metres";
    if ((E.far as HTMLElement).dataset.t !== far + unit) { (E.far as HTMLElement).dataset.t = far + unit; E.far!.innerHTML = far ? `${far}<small>${unit}</small>` : ""; }
    this.text("say", said.st); if (E.say!.getAttribute("class") !== said.cls) E.say!.setAttribute("class", said.cls);
    // the buttons
    E.lever!.toggleAttribute("hidden", !v.sails);
    (E.up as HTMLButtonElement).disabled = v.setStep >= 2; (E.down as HTMLButtonElement).disabled = v.setStep <= 0;
    const word = (e: Element, t: string) => { const n = e.lastChild!; if (n.textContent !== t) n.textContent = t; };
    word(E.up!, v.setStep === 0 ? "Set sail" : "More sail"); word(E.down!, v.setStep === 1 ? "Furl" : "Reef"); word(E.is!, STEPS[v.setStep] ?? "");
    E.is!.children[0]!.classList.toggle("up", v.setStep >= 2); E.is!.children[1]!.classList.toggle("up", v.setStep >= 1);
    E.anchor!.classList.toggle("on", v.anchored); word(E.anchor!, v.anchored ? "Weigh" : "Anchor");
    (E.map as HTMLElement).hidden = !v.handMap;
    if (!v.sails) return true;
    // the dial: bow up. The wind's arrow stands on the rim it blows in over; the sail lies off to leeward
    const to = wrap(v.windTo - v.heading), side = v.tack;
    turn("wind", to + 180); turn("no", to + 180); this.text("blow", blows(v.windK));
    if (s.point !== this.wedge) { this.wedge = s.point; const a = s.point, x = Math.sin(a) * 48, y = -Math.cos(a) * 48; E.no!.setAttribute("d", `M0 0L${-x} ${y}A48 48 0 0 1 ${x} ${y}Z`); }
    if (s.square !== this.square) { // (a boom swings from the mast; a yard is slung by its middle)
      this.square = s.square; const d = s.square ? "M0-24V24" : "M0 0V36";
      for (const k of ["best", "boom"]) E[k]!.firstElementChild!.setAttribute("d", d);
    }
    const lie = (k: string, a: number) => E[k]!.setAttribute("transform", `translate(0 -7) rotate(${((-side * a * 180) / Math.PI).toFixed(1)})`);
    lie("boom", v.trim); lie("best", v.ideal);
    const set = v.setStep > 0; E.boom!.setAttribute("opacity", set ? "1" : ".35"); E.best!.setAttribute("opacity", set && !v.anchored ? "1" : "0");
    return true;
  }
}
