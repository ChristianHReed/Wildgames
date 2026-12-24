/**
 * The outdoor kitchen: a hand mill (wheat → flour), a wood-fired bread oven (bread, pizza) and a stew pot over an
 * open fire (fish stew, grilled fish). The three are scene kinds (world things); the fire, the food in the oven's
 * mouth, steam and smoke are drawn by the game. Cooking takes a few seconds and carries on while you walk away;
 * the food goes into the bag when it is done.
 */
import { setting } from "./setting";
import { Tris } from "../farm/farm-scene";
import type { Kind } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { breadOven, stewPot, quern, flames, puffs, cooking, onSpit, put, K } from "./models";
import { olivePress, pressWheel } from "./props";
import { RECIPES, has, take, type Recipe, type Station } from "./items";
import { recipeOf } from "./cook";
import type { Rect } from "./layout";

export type Spot = { at: Station; x: number; y: number; z: number; yaw: number; /** a campfire (game/campfire.ts) */ camp?: true };
/** `seat`: started by a friend playing online (farm/online.ts): what it makes goes to their bag, not this device's */
export type Job = { r: Recipe; t: number; spot: Spot; seat?: number };

const WHEEL = pressWheel();
/** where the smokehouse's smoke comes out (property.ts `smokehouse`) */
const SMOKE_TOP = 2.5;

export class Kitchen {
  spots: Spot[];
  jobs: Job[] = [];
  /** `press`: the olive press's plot, if there is one */
  constructor(scene: Scene, r: Rect, press?: Rect, wild = false) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    const at = (s: Station, x: number, z: number, yaw = 0): Spot => ({ at: s, x, y: scene.heightAt(x, z), z, yaw });
    if (wild) { this.spots = [at("pot", cx, cz)]; return; } // (a campfire with a pot over it)
    this.spots = [at("oven", cx - 0.9, cz - 0.8), at("pot", cx + 1.0, cz - 0.5), at("quern", cx + 0.9, cz + 1.5)];
    if (press) this.spots.push(at("press", (press.x0 + press.x1) / 2, (press.z0 + press.z1) / 2));
  }
  kinds(): Kind[] {
    const make: Partial<Record<Station, () => ReturnType<typeof breadOven>>> = { oven: breadOven, pot: stewPot, quern, press: olivePress };
    return this.spots.filter((s) => make[s.at]).map((s) => ({ name: s.at === "pot" ? "stew-pot" : s.at, parts: make[s.at]!(), at: [{ x: s.x, y: s.y, z: s.z, yaw: s.yaw }] }));
  }
  /** the station within reach of (x, z) */
  near(x: number, z: number, reach = 2.0) {
    let best: Spot | null = null, bd = reach;
    for (const s of this.spots) { const d = Math.hypot(s.x - x, s.z - z) - (s.at === "oven" ? 0.6 : s.at === "press" ? 1.2 : s.at === "rack" ? 0.9 : s.at === "smoke" ? 1.0 : s.at === "compost" ? 0.6 : s.at === "vat" ? 1.1 : 0.3); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  /** more of them, about a town (their models stand with the rest: call it before `kinds`) */
  add(list: readonly Spot[]) { this.spots.push(...list); return this; }
  /** the fires that burn now (`Extra.hearths`), in place of those that did: what was on one that is gone is lost */
  private lit: readonly Spot[] = [];
  hearths(now: readonly Spot[]) {
    if (now.length === this.lit.length && now.every((s, i) => s === this.lit[i])) return;
    const gone = new Set(this.lit.filter((s) => !now.includes(s)));
    this.spots = [...this.spots.filter((s) => !this.lit.includes(s)), ...now]; this.jobs = this.jobs.filter((j) => !gone.has(j.spot)); this.lit = now;
  }
  recipes(s: Station) { return RECIPES.filter((r) => r.at === s); }
  busy(s: Spot) { return this.jobs.some((j) => j.spot === s); }
  /** start a recipe if the bag holds what it needs and the station is free */
  start(r: Recipe, s: Spot, bag: Record<string, number>) {
    if (!has(bag, r.needs) || this.busy(s)) return false;
    take(bag, r.needs); this.jobs.push({ r, t: 0, spot: s });
    return true;
  }
  /** cook; returns what finished */
  /** a friend online started cooking `out` at the station of kind `at` nearest (x, z): it cooks here too, for them */
  mirror(out: string, at: string, x: number, z: number, seat: number) {
    const r = recipeOf(out, at);
    let s: Spot | null = null, d = 3;
    for (const o of this.spots) if (o.at === at && !this.busy(o)) { const e = Math.hypot(o.x - x, o.z - z); if (e < d) { d = e; s = o; } }
    if (r && s) this.jobs.push({ r, t: 0, spot: s, seat });
  }
  update(dt: number, mine: (j: Job) => boolean = () => true) {
    const done: Recipe[] = [];
    for (const j of this.jobs) j.t += dt;
    this.jobs = this.jobs.filter((j) => (j.t >= j.r.secs ? (mine(j) && done.push(j.r), false) : true));
    return done;
  }
  /** what is cooking, by island (localStorage "cozy-island-kitchen-1:<isle>"): it carries on after a reload */
  save(isle: string) {
    try { localStorage.setItem(`${setting.save}island-kitchen-1:${isle}`, JSON.stringify(this.jobs.map((j) => ({ out: j.r.out, at: j.spot.at, t: j.t, x: j.spot.x, z: j.spot.z, seat: j.seat, n: j.r.n, secs: j.r.secs })))); } catch { /* private mode */ }
  }
  /** (call once the bought stations are in `spots`) */
  load(isle: string) {
    try {
      const s = JSON.parse(localStorage.getItem(`${setting.save}island-kitchen-1:${isle}`) ?? "null");
      if (!Array.isArray(s)) return;
      for (const e of s) {
        const r0 = recipeOf(String(e.out), String(e.at)), far = (s: Spot) => (typeof e.x === "number" && typeof e.z === "number" ? Math.hypot(s.x - e.x, s.z - e.z) : 0);
        const spot = this.spots.filter((x) => x.at === e.at && !this.busy(x)).sort((a, b) => far(a) - far(b))[0]; // (where it was put on)
        const r = r0 && { ...r0, n: +e.n > 0 ? +e.n : r0.n, secs: +e.secs > 0 ? +e.secs : r0.secs }; // (a batch in the compost heap: as many as went in)
        if (r && spot) this.jobs.push({ r, t: Math.min(r.secs, Math.max(0, +e.t || 0)), spot, ...(typeof e.seat === "number" ? { seat: e.seat } : {}) });
      }
    } catch { /* nothing cooking */ }
  }
  /** fire, food in the oven, steam and smoke */
  mesh(out: number[], time: number) {
    for (const s of this.spots) {
      const t = new Tris(), c = Math.cos(s.yaw), sn = Math.sin(s.yaw), j = this.jobs.find((o) => o.spot === s);
      const add = (ox: number, oy: number, oz: number) => {
        for (let i = 0; i < t.a.length; i += 6) {
          const lx = t.a[i]! + ox, lz = t.a[i + 2]! + oz;
          out.push(s.x + lx * c + lz * sn, s.y + t.a[i + 1]! + oy, s.z - lx * sn + lz * c, t.a[i + 3]!, t.a[i + 4]!, t.a[i + 5]!, 41);
        }
        t.a = [];
      };
      if (s.camp) {
        flames(t, time, j ? 1.15 : 0.9, 0.34); add(0, 0.1, 0);
        const pot = j ? onSpit(t, j.r.out, j.t / j.r.secs, time) : false; add(0, 0, 0);
        puffs(t, time * 0.6, j ? 4 : 3, j ? K.steam : [0.66, 0.65, 0.63]); add(0, pot ? 0.74 : 0.98, 0);
      } else if (s.at === "pot") {
        flames(t, time, j ? 1 : 0.55, 0.28); add(0, 0.05, 0);
        if (j) { puffs(t, time, 5, K.steam); add(0, 0.86, 0); }
      } else if (s.at === "oven") {
        flames(t, time + 3, j ? 0.75 : 0.4, 0.14); add(0, 0.86, 0.82); // the fire in the mouth
        if (j) { cooking(t, j.r.out, j.t / j.r.secs); add(0.62, 0.845, 0.6); puffs(t, time * 0.6, 4, [0.62, 0.6, 0.58]); add(0, 1.8, 0.43); }
      } else if (s.at === "smoke") { // (a wisp from the vent while it stands idle, a good smoke while something hangs in it)
        puffs(t, time * (j ? 0.6 : 0.35), j ? 7 : 2, [0.74, 0.73, 0.71]); add(0, SMOKE_TOP, 0);
      } else if (s.at === "press") { // the millstone rolls round the basin while olives are pressed
        put(WHEEL, s.x, s.y, s.z, s.yaw + (j ? j.t * 0.9 : 0.6), out);
      } else if (s.at === "quern") { // the mill's handle: it goes round while grinding
        const a = j ? j.t * 4 : 0;
        t.cylinder("y", Math.cos(a) * 0.2, 0.92, Math.sin(a) * 0.2, 0.026, 0.19, 6, K.wood); add(0, 0, 0);
      }
    }
  }
}
export { has };
