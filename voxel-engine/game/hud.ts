/**
 * The cozy loop's screen, made for thumbs: one big action button by the right thumb that always says what you can
 * do here (Push the boat, Get in, Cast, Pick, Cook...), a second one under it when there are two things, the
 * response circle for fishing, a hunger bar, a bag with Eat buttons, the cooking panel, and short messages.
 * Everything is plain DOM over the canvas; nothing here knows about the world.
 */
import type { Grade } from "./fishing";

const CSS = `
#g-hunger{position:fixed;left:50%;top:calc(10px + env(safe-area-inset-top,0px));transform:translateX(-50%);display:flex;align-items:center;gap:6px;font:600 13px system-ui,sans-serif;color:#fff;background:#0008;padding:5px 10px;border-radius:14px;pointer-events:none}
#g-hunger i{display:block;width:110px;height:9px;border-radius:5px;background:#fff3;overflow:hidden}
#g-hunger b{display:block;height:100%;background:linear-gradient(90deg,#f0a04a,#f5d16a);border-radius:5px;transition:width .4s}
#g-hunger.low b{background:#e5533b}#g-hunger.low{animation:gpulse 1.2s infinite}
#help{top:calc(76px + env(safe-area-inset-top,0px))!important}
#g-jobs{position:fixed;left:50%;top:calc(110px + env(safe-area-inset-top,0px));transform:translateX(-50%);display:flex;gap:6px;pointer-events:none}
#g-jobs span{font:600 13px system-ui,sans-serif;color:#fff;background:#0009;padding:4px 9px;border-radius:12px}
.g-btn{position:fixed;right:14px;width:86px;height:86px;border-radius:50%;border:3px solid #fff;background:#1d4f5ccc;color:#fff;font:700 12px system-ui,sans-serif;display:none;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;padding:4px;box-shadow:0 3px 10px #0005;touch-action:none;-webkit-tap-highlight-color:transparent}
.g-btn b{font-size:30px;line-height:1.05}
.g-btn.on{display:flex}.g-btn:active,.g-btn.held{transform:scale(.94);background:#2b7186}
#g-act{bottom:calc(176px + env(safe-area-inset-bottom,0px))}
#g-act2{bottom:calc(184px + env(safe-area-inset-bottom,0px));width:70px;height:70px;right:112px;font-size:11px}#g-act2 b{font-size:24px}
body:not(.touchy) #g-act{bottom:calc(30px + env(safe-area-inset-bottom,0px))}
body:not(.touchy) #g-act2{bottom:calc(38px + env(safe-area-inset-bottom,0px))}
#g-bag{position:fixed;right:10px;top:calc(98px + env(safe-area-inset-top,0px))}
#g-coins{position:fixed;left:50%;top:calc(44px + env(safe-area-inset-top,0px));transform:translateX(-50%);font:700 14px system-ui,sans-serif;color:#ffe9a8;background:#0008;padding:4px 11px;border-radius:12px;pointer-events:none}
#g-coins.pop{animation:gcoin .5s}@keyframes gcoin{40%{transform:translateX(-50%) scale(1.25)}}
#cam{top:calc(186px + env(safe-area-inset-top,0px))}
body.g-rod #help,body.g-rod #bar,body.g-boat #jump,body.g-rod #toolbar,body.g-rod #tools{display:none!important}
#g-say{position:fixed;left:50%;top:32%;transform:translate(-50%,-50%);font:700 20px system-ui,sans-serif;color:#fff;text-shadow:0 2px 6px #000a;pointer-events:none;opacity:0;transition:opacity .3s;text-align:center;white-space:nowrap}
#g-say.on{opacity:1}
#g-tug{position:fixed;inset:0;pointer-events:none;box-shadow:inset 0 0 0 0 #ffd24a00;transition:box-shadow .15s}
#g-tug.on{animation:gtug .35s infinite}
@keyframes gtug{0%,100%{box-shadow:inset 0 0 40px 12px #ffcf4a99}50%{box-shadow:inset 0 0 80px 26px #ff8a3acc}}
@keyframes gpulse{50%{transform:translateX(-50%) scale(1.06)}}
#g-circle{position:fixed;width:210px;height:210px;margin:-105px 0 0 -105px;display:none;touch-action:none;-webkit-tap-highlight-color:transparent}
#g-circle.on{display:block}
#g-circle .t{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;background:#ffffff38;border:5px solid #fff;box-shadow:0 0 12px #0006}
#g-circle .r{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px 0 0 -48px;border-radius:50%;border:4px solid #ffd24a;box-shadow:0 0 8px #000a}
#g-circle .w{position:absolute;left:0;right:0;top:50%;margin-top:-12px;text-align:center;font:800 18px system-ui,sans-serif;color:#fff;text-shadow:0 1px 4px #000}
#g-circle.perfect .t{background:#7be07b99;border-color:#c8ffc8}#g-circle.good .t{background:#ffe07a88}#g-circle.miss .t{background:#ff6a5a88}
#g-panel{position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(560px,calc(100vw - 20px));max-height:62vh;overflow:auto;background:#fbf6ea;color:#2a2018;border-radius:16px;box-shadow:0 8px 30px #0007;display:none;font:15px system-ui,sans-serif;padding:12px 14px 14px}
#g-panel.on{display:block}
#g-panel h3{margin:2px 0 10px;font-size:18px;display:flex;justify-content:space-between;align-items:center}
#g-panel h3 button{font-size:18px;padding:4px 12px;background:#e9dfc8}
.g-row{display:flex;align-items:center;gap:10px;padding:8px 6px;border-top:1px solid #0001}
.g-row .ic{font-size:30px;width:40px;text-align:center}
.g-row .nm{flex:1}.g-row .nm small{display:block;color:#7a6a58;font-size:12.5px;margin-top:2px}
.g-row .nm small span{display:inline-block;margin-right:6px}.g-row .nm small .no{color:#c0392b;font-weight:700}
.g-row button{min-width:84px;padding:11px 12px;background:#2f6f4f;color:#fff;font-size:15px}
.g-row button:disabled{background:#cfc5b2;color:#fff}
#g-wind{position:fixed;left:14px;top:calc(98px + env(safe-area-inset-top,0px));width:66px;height:66px;border-radius:50%;background:#0007;border:2px solid #fff8;display:none;color:#fff;font:700 10px system-ui,sans-serif;text-align:center;pointer-events:none}
#g-wind.on{display:block}#g-wind i{position:absolute;left:50%;top:7px;width:0;height:0;margin-left:-9px;border:9px solid transparent;border-bottom:26px solid #9fe0ff;transform-origin:50% 26px;border-top:0}
#g-wind span{position:absolute;left:0;right:0;bottom:4px}#g-wind.irons i{border-bottom-color:#ff8a6a}
#g-wind b{position:absolute;left:8px;right:8px;bottom:17px;height:4px;border-radius:2px;background:#fff3;overflow:hidden}#g-wind b u{display:block;height:100%;background:#ffd24a}
#g-catch{position:fixed;left:50%;top:45%;transform:translate(-50%,-50%) scale(.8);background:#fbf6ea;color:#2a2018;border-radius:18px;padding:14px 22px;text-align:center;font:700 18px system-ui,sans-serif;box-shadow:0 10px 30px #0008;opacity:0;pointer-events:none;transition:all .25s}
#g-catch.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
#g-catch b{display:block;font-size:46px}#g-catch small{display:block;font-weight:500;color:#7a6a58;font-size:14px}
:root{--g-glass:rgba(14,28,37,.76);--g-edge:rgba(255,255,255,.2);--g-shadow:0 8px 26px rgba(0,0,0,.24);--g-text:#f8f6ed}
#g-hunger,#g-coins,#g-jobs span,#g-wind{backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:1px solid var(--g-edge);box-shadow:var(--g-shadow)}
#g-hunger{gap:9px;padding:8px 12px;border-radius:999px;background:var(--g-glass);font-size:12px;letter-spacing:.02em}
#g-hunger i{width:clamp(72px,18vw,112px);height:7px;background:rgba(255,255,255,.2)}
#g-hunger b{background:linear-gradient(90deg,#f3a64a,#f7d782)}
#g-jobs{top:calc(112px + env(safe-area-inset-top,0px));max-width:calc(100vw - 24px);flex-wrap:wrap;justify-content:center}
#g-jobs span{background:var(--g-glass);border-radius:999px;padding:6px 10px;font-size:12px}
.g-btn{border:1px solid rgba(255,255,255,.72);background:rgba(20,66,79,.82);box-shadow:0 6px 20px rgba(0,0,0,.32);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);transition:transform .14s ease,background .14s ease,box-shadow .14s ease}
.g-btn b{filter:drop-shadow(0 1px 2px rgba(0,0,0,.3))}
.g-btn:active,.g-btn.held{background:rgba(41,111,126,.95);box-shadow:0 3px 12px rgba(0,0,0,.28)}
#g-bag{border:1px solid var(--g-edge);border-radius:999px;background:var(--g-glass);color:var(--g-text);box-shadow:var(--g-shadow);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);padding:9px 14px}
#g-coins{background:var(--g-glass);border-radius:999px;padding:7px 12px;font-size:13px}
#g-say{top:35%;max-width:calc(100vw - 32px);white-space:normal;padding:11px 16px;border:1px solid var(--g-edge);border-radius:16px;background:var(--g-glass);box-shadow:var(--g-shadow);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:16px;text-shadow:0 1px 3px #0008}
#g-wind{background:var(--g-glass);border-color:var(--g-edge)}
#g-panel{border:1px solid rgba(255,255,255,.72);border-radius:22px;background:rgba(250,247,239,.96);box-shadow:0 16px 48px rgba(0,0,0,.32);padding:15px 16px max(16px,env(safe-area-inset-bottom,0px));overscroll-behavior:contain}
#g-panel h3{position:sticky;top:-15px;margin:-15px -16px 8px;padding:14px 16px 11px;background:rgba(250,247,239,.97);border-bottom:1px solid rgba(42,32,24,.08);z-index:1}
#g-panel h3 button{width:34px;height:34px;padding:0;border-radius:50%;background:#e9e3d8;color:#4a4238}
.g-row{gap:12px;padding:10px 4px;border-color:rgba(42,32,24,.09)}
.g-row .ic{width:36px;font-size:27px}
.g-row .nm{font-weight:650}
.g-row .nm small{line-height:1.35}
.g-row button{min-width:76px;border-radius:12px;background:#28624d;font-weight:700;transition:filter .12s ease,transform .12s ease}
.g-row button:not(:disabled):active{transform:scale(.97);filter:brightness(.92)}
#g-catch{border:1px solid rgba(255,255,255,.68);box-shadow:0 14px 40px rgba(0,0,0,.28);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
@media(max-width:520px){#g-jobs{top:calc(114px + env(safe-area-inset-top,0px));gap:4px}#g-jobs span{font-size:11px;padding:5px 8px}.g-row{gap:8px}.g-row .ic{width:30px}}
@media(prefers-reduced-motion:reduce){#g-hunger.low,#g-coins.pop,#g-tug.on{animation:none}.g-btn,#g-say,#g-catch{transition:none}}
`;

export type Action = { id: string; icon: string; label: string; hold?: boolean };

export class Hud {
  private el: Record<string, HTMLElement> = {};
  private acts: (Action | null)[] = [null, null];
  /** what the player pressed: the action's id, and whether it is still held */
  pressed: string | null = null; holding: string | null = null;
  private circleDone: ((g: Grade) => void) | null = null;
  private circleT0 = 0; private circleSecs = 1; private circleRaf = 0;
  private sayT = 0;
  onBag: () => void = () => {};
  constructor() {
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const mk = (id: string, tag = "div", html = "") => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; document.body.appendChild(e); this.el[id] = e; return e; };
    mk("g-tug");
    mk("g-hunger", "div", "🍽 <i><b style='width:100%'></b></i>");
    mk("g-jobs");
    mk("g-coins", "div", "🪙 0");
    mk("g-say");
    mk("g-catch");
    mk("g-wind", "div", "<i></i><b><u></u></b><span>WIND</span>");
    const bag = mk("g-bag", "button", "🎒 Bag");
    bag.addEventListener("pointerdown", (e) => e.stopPropagation());
    bag.addEventListener("click", (e) => { e.stopPropagation(); this.onBag(); });
    for (const [k, id] of [[0, "g-act"], [1, "g-act2"]] as const) {
      const b = mk(id, "button"); b.className = "g-btn";
      const up = () => { b.classList.remove("held"); if (this.holding === this.acts[k]?.id) this.holding = null; };
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        const a = this.acts[k]; if (!a) return;
        b.setPointerCapture(e.pointerId);
        this.pressed = a.id; if (a.hold) { this.holding = a.id; b.classList.add("held"); }
      });
      b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
    }
    const c = mk("g-circle", "div", "<div class='t'></div><div class='r'></div><div class='w'></div>");
    c.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.answer(); });
    const p = mk("g-panel");
    p.addEventListener("pointerdown", (e) => e.stopPropagation());
    addEventListener("keydown", (e) => {
      if (e.code !== "Enter" && e.code !== "KeyG" && e.code !== "KeyE") return;
      if (this.circleDone) { this.answer(); return; }
      if (this.acts[0]) { this.pressed = this.acts[0].id; if (this.acts[0].hold) this.holding = this.acts[0].id; }
    });
    addEventListener("keyup", (e) => { if (e.code === "Enter" || e.code === "KeyG") this.holding = null; });
  }
  /** the action buttons: the first is the big one */
  actions(list: Action[]) {
    // the viewer's own Ride button (bikes) takes the big button's place: ours move over beside it
    const ride = document.getElementById("ride");
    if (ride && ride.offsetParent !== null) list = [null as unknown as Action, ...list].slice(0, 2);
    for (const k of [0, 1] as const) {
      const a = list[k] ?? null, b = this.el[k ? "g-act2" : "g-act"]!, was = this.acts[k];
      if (a?.id === was?.id && a?.label === was?.label) continue;
      this.acts[k] = a;
      b.classList.toggle("on", !!a);
      if (a) b.innerHTML = `<b>${a.icon}</b>${a.label}`;
      else if (this.holding === was?.id) this.holding = null;
    }
  }
  take() { const p = this.pressed; this.pressed = null; return p; }

  hunger(v: number) {
    const h = this.el["g-hunger"]!; (h.querySelector("b") as HTMLElement).style.width = `${Math.max(0, Math.min(100, v))}%`;
    h.classList.toggle("low", v < 25);
  }
  /** the purse */
  coins(n: number) {
    const c = this.el["g-coins"]!, t = `🪙 ${Math.floor(n)}`;
    if (c.textContent === t) return;
    c.textContent = t; c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop");
  }
  jobs(list: { icon: string; name: string; left: number }[]) {
    const html = list.map((j) => `<span>${j.icon} ${j.name} ${Math.ceil(j.left)}s</span>`).join("");
    if (this.el["g-jobs"]!.innerHTML !== html) this.el["g-jobs"]!.innerHTML = html;
  }
  say(text: string, secs = 1.6) {
    const s = this.el["g-say"]!; s.textContent = text; s.classList.add("on");
    clearTimeout(this.sayT); this.sayT = window.setTimeout(() => s.classList.remove("on"), secs * 1000);
  }
  /** the wind dial while sailing: the arrow shows where the wind blows (up = the way you look), the bar how far the sail is hauled in */
  wind(rel: number | null, irons = false, sheet = 0) {
    const w = this.el["g-wind"]!;
    if (rel === null) { if (w.classList.contains("on")) w.classList.remove("on"); return; }
    w.classList.add("on"); w.classList.toggle("irons", irons);
    (w.querySelector("i") as HTMLElement).style.transform = `rotate(${rel.toFixed(3)}rad)`;
    (w.querySelector("u") as HTMLElement).style.width = `${Math.round(sheet * 100)}%`;
    (w.querySelector("span") as HTMLElement).textContent = irons ? "IN IRONS" : "WIND";
  }
  tug(on: boolean) { this.el["g-tug"]!.classList.toggle("on", on); }
  caught(icon: string, name: string, sub: string) {
    const c = this.el["g-catch"]!; c.innerHTML = `<b>${icon}</b>${name}<small>${sub}</small>`; c.classList.add("on");
    setTimeout(() => c.classList.remove("on"), 2200);
  }

  /**
   * The response circle: a ring closes in on the circle; tap (anywhere on it) as they meet. It sits where the right
   * thumb is for the hook, and moves about for each pull while reeling.
   */
  circle(o: { where: "hook" | "reel"; secs: number; done: (g: Grade) => void }) {
    const c = this.el["g-circle"]!;
    const x = o.where === "hook" ? 0.66 : 0.42 + Math.random() * 0.34, y = o.where === "hook" ? 0.5 : 0.36 + Math.random() * 0.3;
    c.style.left = `${x * innerWidth}px`; c.style.top = `${y * innerHeight}px`;
    c.className = "on"; (c.querySelector(".w") as HTMLElement).textContent = o.where === "hook" ? "TAP!" : "";
    this.circleDone = o.done; this.circleT0 = performance.now(); this.circleSecs = o.secs;
    const r = c.querySelector(".r") as HTMLElement;
    cancelAnimationFrame(this.circleRaf);
    const tick = () => {
      if (!this.circleDone) return;
      const s = this.ringScale();
      r.style.transform = `scale(${s})`;
      if (s <= 0.55) { this.finish("miss"); return; }
      this.circleRaf = requestAnimationFrame(tick);
    };
    tick();
  }
  /** the closing ring: 2.6 times the circle at the start, the circle's size at 80% of the time */
  private ringScale() { const k = (performance.now() - this.circleT0) / 1000 / this.circleSecs; return 2.6 - k * 2.0; }
  private answer() {
    if (!this.circleDone) return;
    const off = Math.abs(this.ringScale() - 1);
    this.finish(off < 0.14 ? "perfect" : off < 0.36 ? "good" : "miss");
  }
  private finish(g: Grade) {
    const c = this.el["g-circle"]!, done = this.circleDone;
    this.circleDone = null; cancelAnimationFrame(this.circleRaf);
    c.classList.add(g); (c.querySelector(".w") as HTMLElement).textContent = g === "perfect" ? "Perfect!" : g === "good" ? "Good" : "Miss";
    setTimeout(() => { if (!this.circleDone) c.className = ""; }, 380);
    done?.(g);
  }
  cancelCircle() { this.circleDone = null; cancelAnimationFrame(this.circleRaf); this.el["g-circle"]!.className = ""; }
  get circling() { return !!this.circleDone; }

  /** a panel from the bottom: a title and rows (icon, name, a line under it, one button) */
  panel(title: string, rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] | null) {
    const p = this.el["g-panel"]!;
    if (!rows) { p.classList.remove("on"); return; }
    p.innerHTML = `<h3>${title}<button>✕</button></h3>` + (rows.length ? "" : "<div class='g-row'>Nothing here yet. Fish, pick and harvest to fill your bag.</div>");
    (p.querySelector("h3 button") as HTMLElement).addEventListener("click", () => p.classList.remove("on"));
    for (const r of rows) {
      const d = document.createElement("div"); d.className = "g-row";
      d.innerHTML = `<div class="ic">${r.icon}</div><div class="nm">${r.name}<small>${r.sub}</small></div>`;
      if (r.btn) {
        const b = document.createElement("button"); b.textContent = r.btn; b.disabled = !r.ok;
        b.addEventListener("click", (e) => { e.stopPropagation(); r.go(); });
        d.appendChild(b);
      }
      p.appendChild(d);
    }
    p.classList.add("on");
  }
  get panelOpen() { return this.el["g-panel"]!.classList.contains("on"); }
}
