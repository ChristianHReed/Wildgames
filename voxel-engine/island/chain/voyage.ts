/**
 * Sailing between the islands of the chain (chart.ts), as a part of the cozy game (game.ts `Extra`):
 *
 *  - The other islands on the horizon: each is drawn as a coarse block model of its ground (2-3 m columns, made
 *    once from its own height and colour functions), with cliffs. Anything further than ~340 m is drawn smaller
 *    and nearer along the same line of sight, so it looks exactly as far as it is but stays inside the view's far
 *    plane and costs nothing; it is faded toward the haze by its real distance.
 *  - The swell: out of the home waters the sea gets rough. A boat that is not seaworthy enough is turned back
 *    (the rowboat only goes round the home waters; a trader or merchant vessel crosses to the far islands).
 *  - Landfall: sail into another island's waters and the world is built afresh for that island with you and your
 *    boat in it; the island you left lets its things go. Only one island is in memory at a time.
 *  - A small chart while you are in a boat: each island's bearing, distance, and whether your boat can make it.
 */
import type { GameHost } from "../../farm/scene";
import type { Boat, BoatSpec } from "../../game/boat";
import type { Extra, ExtraCtx } from "../../game/game";
import { ISLES, swellAt, roughAt, SWELL_NAME, seaworthyOf, setArrival, setCarried, rememberIsle, wholeOf, sectionIsle, landingAt, type Isle } from "./chart";
import { sectionPast, coastEdge, type SectionScene } from "../island-scene";
import { stormBump } from "./seas";
import { setSeaChart } from "../../game/helm";
import { storminess } from "../../farm/sky";
import { visit } from "../../game/saves";

type RGB = readonly [number, number, number];
const LIM = 340, HAZE: RGB = [0.74, 0.82, 0.88];
/** the open sea a boat may roam past the edge of the world it is in (game/boat.ts OPEN_SEA) */
export const CHAIN_SEA = 900;

/** an island as a coarse block model in sea coordinates (x y z r g b per vertex) */
const shapes = new Map<string, Float32Array>();
function shapeOf(i: Isle): Float32Array {
  const got = shapes.get(i.id);
  if (got) return got;
  const S = i.scene, H = S.half, st = H > 100 ? 3 : 2, n = Math.floor((2 * H) / st), v: number[] = [];
  const hs = new Float32Array(n * n), cs: RGB[] = [];
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
    const x = -H + (j + 0.5) * st, z = -H + (k + 0.5) * st;
    hs[k * n + j] = S.heightAt(x, z); cs[k * n + j] = S.groundColor(x, z);
  }
  const X = (j: number) => i.at[0] - H + j * st, Z = (k: number) => i.at[1] - H + k * st;
  const quad = (a: number[], b: number[], c: number[], d: number[], col: RGB) => { for (const p of [a, b, c, a, c, d]) v.push(p[0]!, p[1]!, p[2]!, col[0], col[1], col[2]); };
  const land = (k: number, j: number) => (k < 0 || j < 0 || k >= n || j >= n ? -1 : hs[k * n + j]!);
  for (let k = 0; k < n; k++) for (let j = 0; j < n; ) {
    const h = hs[k * n + j]!;
    if (h <= 0.05) { j++; continue; }
    const c = cs[k * n + j]!;
    let e = j + 1; // (a run of columns of the same height and colour is one quad)
    while (e < n && hs[k * n + e] === h && cs[k * n + e]![0] === c[0] && cs[k * n + e]![1] === c[1]) e++;
    quad([X(j), h, Z(k)], [X(e), h, Z(k)], [X(e), h, Z(k + 1)], [X(j), h, Z(k + 1)], c);
    for (let m = j; m < e; m++) {
      const hm = hs[k * n + m]!, cm = cs[k * n + m]!, dk: RGB = [cm[0] * 0.8, cm[1] * 0.78, cm[2] * 0.75];
      for (const [dk2, dj, ax, az, bx, bz] of [[-1, 0, m, k, m + 1, k], [1, 0, m, k + 1, m + 1, k + 1], [0, -1, m, k, m, k + 1], [0, 1, m + 1, k, m + 1, k + 1]] as const) {
        const nb = Math.max(0, land(k + dk2, m + dj));
        if (nb < hm - 0.05) quad([X(ax), nb - (nb === 0 ? 0.6 : 0), Z(az)], [X(bx), nb - (nb === 0 ? 0.6 : 0), Z(bz)], [X(bx), hm, Z(bz)], [X(ax), hm, Z(az)], dk);
      }
    }
    j = e;
  }
  const f = new Float32Array(v); shapes.set(i.id, f);
  return f;
}

const CSS = `
#ch-chart{position:fixed;left:10px;top:calc(176px + env(safe-area-inset-top,0px));background:#0008;color:#fff;border-radius:12px;padding:6px 9px;font:600 12.5px system-ui,sans-serif;display:none;pointer-events:none;min-width:170px}
#ch-chart.on{display:block}#ch-chart div{display:flex;align-items:center;gap:6px;padding:2px 0;white-space:nowrap}
#ch-chart i{display:inline-block;width:16px;text-align:center;font-style:normal;color:#9fe0ff}#ch-chart small{opacity:.75;font-weight:500}
#ch-chart .no{color:#ffb08a}#ch-chart h4{margin:0 0 3px;font-size:12px;opacity:.85}
#ch-station{position:fixed;left:50%;bottom:calc(82px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:none;gap:8px;z-index:18;max-width:calc(100vw - 24px)}
#ch-station.on{display:flex;flex-wrap:wrap;justify-content:center;width:max-content}#ch-station button{border:1px solid rgba(255,255,255,.25);background:rgba(14,28,37,.82);color:#f8f6ed;border-radius:999px;padding:10px 15px;font:700 13px system-ui,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.24);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);white-space:nowrap;touch-action:manipulation}
#ch-station button:active{transform:scale(.97)}#ch-station button:disabled{opacity:.55}
@media(max-width:520px){#ch-station{gap:6px}#ch-station button{padding:9px 11px;font-size:12px}}
`;

/** a ferry passage: 5 🪙 and 1 more for every 25 m of sea */
export const fare = (d: number) => 5 + Math.round(d / 25);

/** the rest of the island you are on, past the edge of the section that is built (made once: it never moves) */
export class Beyond implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  constructor(private scene: SectionScene) {}
  update() { if (!this.v) { this.mesh = this.scene.far(); this.v = 1; } }
}

export class Voyage implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private others: Isle[];
  /** the island this place belongs to (itself, unless it is a section of a bigger one) */
  private whole: Isle;
  private lastEye = [NaN, NaN, NaN];
  private safe: [number, number] | null = null;
  private warnT = 0; private chartT = 0; private leaving = false;
  private el: HTMLElement | null = null;
  private station: HTMLElement | null = null;
  private stationT = 0;
  constructor(private here: Isle) {
    this.whole = wholeOf(here);
    this.others = ISLES.filter((i) => i !== this.whole);
    rememberIsle(here.id);
    // (the chart in the game's map view: every island's own ground, the swell between them)
    setSeaChart({ here: this.whole.id, rough: roughAt, isles: ISLES.map((i) => ({ id: i.id, name: i.name, at: i.at, r: i.r, near: i.near, wild: i.wild, half: i.scene.half, heightAt: (x: number, z: number) => i.scene.heightAt(x, z) - i.scene.waterY, groundColor: (x: number, z: number) => i.scene.groundColor(x, z) })) });
    if (typeof document !== "undefined") {
      if (!document.getElementById("ch-css")) { const s = document.createElement("style"); s.id = "ch-css"; s.textContent = CSS; document.head.appendChild(s); }
      this.el = document.getElementById("ch-chart") ?? Object.assign(document.createElement("div"), { id: "ch-chart" });
      document.body.appendChild(this.el);
      this.station = document.getElementById("ch-station") ?? Object.assign(document.createElement("div"), { id: "ch-station" });
      document.body.appendChild(this.station);
    }
  }

  /** sea coordinates of a point on this island */
  sea(x: number, z: number): [number, number] { return [this.here.at[0] + x, this.here.at[1] + z]; }

  update(dt: number, _t: number, c: ExtraCtx) {
    const h = c.host, eye = h.player.eye;
    if (this.leaving) return;
    // the other islands, redrawn when the eye has moved a few metres
    if (Math.hypot(eye[0]! - this.lastEye[0]!, eye[1]! - this.lastEye[1]!, eye[2]! - this.lastEye[2]!) > 3 || isNaN(this.lastEye[0]!)) {
      this.lastEye = [eye[0]!, eye[1]!, eye[2]!];
      this.mesh = this.horizon(eye); this.v++;
    }
    const b = c.seated ? c.boat : null, was = this.safe;
    // the swell turns back a boat that cannot take it
    if (b) {
      // (a sea a little too rough makes the boat struggle and drift back: seas.ts; far too rough turns it back here)
      const [sx, sz] = this.sea(b.x, b.z), sw = swellAt(sx, sz), can = seaworthyOf(c.specOf(b)), r = roughAt(sx, sz);
      if (r + stormBump(r, storminess()) > can + 1 && this.safe) {
        b.x = this.safe[0]; b.z = this.safe[1]; b.speed *= -0.3;
        if ((this.warnT -= dt) <= 0) {
          this.warnT = 4;
          c.say(can === 0 ? "🌊 The swell is too big for this boat: the far islands need a bigger one" : `🌊 ${SWELL_NAME[sw]}: this boat can't take it`, 2.6);
        }
      } else this.safe = [b.x, b.z];
      // round the coast into the next section of this island
      if (this.here.part && coastEdge(b.x, b.z) > -14) {
        const to = sectionPast(this.here.part.id, b.x, b.z);
        if (to && !visit.on) { this.sail(sectionIsle(to), b, b.x, b.z, c); return; }
      }
      // landfall: into another island's waters
      for (const o of this.others) {
        const lx = sx - o.at[0], lz = sz - o.at[1], H = o.scene.half - 4;
        if (Math.abs(lx) < H + 15 && Math.abs(lz) < H + 15 && visit.on) { // (on a friend's island online: the host leads the way, and you come along)
          if (was) { b.x = was[0]; b.z = was[1]; } b.speed *= -0.3; this.safe = was;
          if ((this.warnT -= dt) <= 0) { this.warnT = 4; c.say("🧭 Your host leads the way between islands: when they sail or take the ferry, you come along", 3); }
          break;
        }
        if (Math.abs(lx) < H && Math.abs(lz) < H) { this.sail(landingAt(o, lx, lz), b, lx, lz, c); return; }
      }
    } else {
      this.safe = null;
      if (this.here.part && this.cross(dt, c)) return;
    }
    if ((this.chartT -= dt) <= 0) { this.chartT = 0.5; this.chart(c, b); }
    if ((this.stationT -= dt) <= 0) { this.stationT = 0.5; this.stationUpdate(c); }
  }

  private sail(to: Isle, b: Boat, lx: number, lz: number, c: ExtraCtx) {
    const h: GameHost = c.host;
    if (!h.travel) return;
    this.leaving = true;
    c.save();
    const spec: BoatSpec = { ...c.specOf(b), x: lx, z: lz, yaw: b.yaw, beached: false };
    setArrival({ isle: to.id, spec, speed: b.speed, hold: [...b.hold, ...b.deckLoad], crew: b.crew, ship: b === c.ship() });
    this.here.release();
    this.el?.classList.remove("on");
    this.station?.classList.remove("on");
    h.travel(playable(to), { x: lx, y: 1.5, z: lz, yaw: h.player.yaw });
  }

  /** on foot (or swimming, or on a bike) over the line into the next section of this island: the box in your arms
   * comes along. True when you are on your way */
  private cross(dt: number, c: ExtraCtx) {
    const h: GameHost = c.host, p = h.player, to = sectionPast(this.here.part!.id, p.x, p.z);
    if (!to || !h.travel || h.mode() !== "walk") return false;
    if (visit.on) { if ((this.warnT -= dt) <= 0) { this.warnT = 4; c.say("🧭 Your host leads the way: when they go on, you come along", 3); } return false; }
    const next = sectionIsle(to);
    this.leaving = true;
    setCarried(c.handOver());
    c.save();
    setArrival(null);
    this.here.release();
    this.station?.classList.remove("on");
    h.travel(playable(next), { x: p.x, y: p.y + 0.05, z: p.z, yaw: p.yaw }, "foot");
    return true;
  }

  /** The berth's station: recall your boats here, or take the ferry (a fare by the distance) as a passenger to the
   * nearest island, or home. You go on foot and land at the island's landing; your boats stay where they are. */
  private stationUpdate(c: ExtraCtx) {
    if (!this.station) return;
    if (visit.on) { this.station.classList.remove("on"); return; } // (visiting online: the host takes the ferry for everyone)
    const berth = this.here.layout.berth;
    if (!berth) { this.station.classList.remove("on"); return; }
    const p = c.host.player, near = !c.seated && Math.hypot(p.x - berth.x, p.z - berth.z) < 3.8;
    this.station.classList.toggle("on", near && !this.leaving);
    if (!near) return;
    const trips: { to: Isle; fare: number }[] = [];
    let nearest: Isle | null = null, nearestD = Infinity;
    for (const o of this.others) {
      if (o.wild) continue; // (the ferry goes where people live)
      const d = Math.hypot(o.at[0] - this.here.at[0], o.at[1] - this.here.at[1]);
      if (d < nearestD) { nearestD = d; nearest = o; }
    }
    if (nearest) trips.push({ to: nearest, fare: fare(nearestD) });
    const home = ISLES.find((i) => i.id === "home");
    if (home && home !== this.whole && home !== nearest) trips.push({ to: home, fare: fare(Math.hypot(home.at[0] - this.here.at[0], home.at[1] - this.here.at[1])) });
    // (rebuilt only when what it shows changes: a button swapped under a finger loses the tap)
    const coins = Math.floor(c.coins()), key = `${this.here.id}:${coins}:${trips.map((t) => t.fare <= coins ? 1 : t.to.id === "home" ? 2 : 0).join("")}`;
    if (this.station.dataset.key === key) return;
    this.station.dataset.key = key;
    const recall = document.createElement("button");
    recall.textContent = "⚓ Recall boats";
    recall.onclick = () => {
      c.recall(berth);
      c.say(c.ship() ? "⚓ Your ship is at this berth, the rowboat back on its beach" : "⚓ The rowboat is back on its beach", 2.4);
    };
    const list = document.createElement("button");
    list.textContent = "⛵ Boats";
    list.onclick = () => c.boats();
    const buttons = trips.map(({ to, fare: f }) => {
      const b = document.createElement("button");
      // (short of the fare, the ferry still takes you home for all the coins you have: nobody is stranded on a far
      // island. With an empty purse the ride home is free)
      const short = to.id === "home" && coins < f;
      b.textContent = `⛴ ${to.name} · ${short ? (coins > 0 ? `all your ${coins} 🪙` : "free") : `${f} 🪙`}`;
      b.disabled = !short && coins < f;
      b.onclick = () => {
        if (this.leaving) return;
        const have = Math.floor(c.coins());
        if (to.id === "home" && have < f) { if (have > 0) c.pay(have); }
        else if (!c.pay(f)) { c.say(`The ferry to ${to.name} is ${f} 🪙`, 2); return; }
        this.ferry(to, c);
      };
      return b;
    });
    this.station.replaceChildren(list, recall, ...buttons);
  }

  /** the fare home from here (null: this is home) */
  homeFare() {
    const home = ISLES.find((i) => i.id === "home");
    if (!home || home === this.whole) return null;
    return fare(Math.hypot(home.at[0] - this.here.at[0], home.at[1] - this.here.at[1]));
  }
  /** passed out: the ferryman carries you home (the fare is the game's business) */
  carryHome(c: ExtraCtx) {
    const home = ISLES.find((i) => i.id === "home");
    if (home && home !== this.whole && !this.leaving) this.ferry(home, c, true);
  }

  private ferry(to: Isle, c: ExtraCtx, quiet = false) {
    const h: GameHost = c.host;
    if (!h.travel) return;
    this.leaving = true;
    c.save(); // (your boats stay here, where they are)
    setArrival(null);
    this.here.release();
    this.el?.classList.remove("on");
    this.station?.classList.remove("on");
    const sp = to.scene.spawn;
    if (!quiet) c.say(`⛴ Off to ${to.name}…`, 2);
    h.travel(playable(to), { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw ?? h.player.yaw });
  }

  private horizon(eye: number[]): Float32Array {
    const [ex, ez] = this.sea(eye[0]!, eye[2]!), ey = eye[1]!, parts: Float32Array[] = [];
    let total = 0;
    for (const o of this.others) {
      const D = Math.max(1, Math.hypot(o.at[0] - ex, o.at[1] - ez) - o.r * 0.5);
      if (D > 1500) continue;
      const k = D > LIM ? LIM / D : 1, fog = Math.min(0.8, Math.max(0, (D - 120) / 1300)), src = shapeOf(o), out = new Float32Array((src.length / 6) * 7);
      for (let i = 0, j = 0; i < src.length; i += 6, j += 7) {
        out[j] = ex + (src[i]! - ex) * k - this.here.at[0]; out[j + 1] = ey + (src[i + 1]! - ey) * k; out[j + 2] = ez + (src[i + 2]! - ez) * k - this.here.at[1];
        for (let m = 0; m < 3; m++) out[j + 3 + m] = src[i + 3 + m]! + (HAZE[m]! - src[i + 3 + m]!) * fog;
        out[j + 6] = 41;
      }
      parts.push(out); total += out.length;
    }
    const all = new Float32Array(total); let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    return all;
  }

  /** the chart: each island's bearing (an arrow turned to where you look), distance, and whether your boat can go */
  private chart(c: ExtraCtx, b: Boat | null) {
    if (!this.el) return;
    this.el.classList.toggle("on", !!b);
    if (!b) return;
    const p = c.host.player, [sx, sz] = this.sea(p.x, p.z), can = seaworthyOf(c.specOf(b));
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    // (the islets only when they are close: a short list on a phone)
    const rows = ISLES.filter((i) => !i.wild || i === this.whole || Math.hypot(i.at[0] - sx, i.at[1] - sz) < 260).map((i) => {
      const dx = i.at[0] - sx, dz = i.at[1] - sz, d = Math.max(0, Math.hypot(dx, dz) - i.r), rel = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
      const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"], a = arrows[(Math.round((rel / (Math.PI * 2)) * 8) + 8) % 8]!;
      const ok = i.near || can >= 2;
      return `<div><i>${i === this.whole ? "⚓" : a}</i>${i.name} <small>${i === this.whole ? "here" : `${Math.round(d / 10) * 10} m`}</small>${ok ? "" : ' <small class="no">needs a bigger boat</small>'}</div>`;
    });
    const sw = swellAt(sx, sz);
    this.el.innerHTML = `<h4>🧭 Chart · ${SWELL_NAME[sw]}</h4>${rows.join("")}`;
  }
}

/** an island ready to play: its scene with the cozy game on it (made once, see app.ts) */
let makePlayable: (i: Isle) => import("../../farm/scene").Scene = () => { throw new Error("chain not started"); };
export const playable = (i: Isle) => makePlayable(i);
export const setPlayable = (f: typeof makePlayable) => { makePlayable = f; };
