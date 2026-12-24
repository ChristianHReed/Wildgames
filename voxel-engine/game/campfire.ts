/**
 * A campfire: three pieces of wood, laid wherever there is flat open ground, to cook over.
 *
 *  - Every fire is a cooking spot like the stew pots in the towns (`hearths`, game/kitchen.ts), so it cooks all they do:
 *    the recipes, or any mix of your own. Meat and fish turn on the spit; for the rest a pot hangs over the flames.
 *  - It burns for `BURNS` hours, and a piece of wood adds `LOG` more. Burnt down, its ashes lie for `ASHES` hours and
 *    another piece of wood lights them again. A fire never goes out under something that is cooking.
 *  - Beside one you are not cold at night, jumper or none (`Game` asks the same spots).
 *  - The flames, the food and the light are the kitchen's and the night's (kitchen.ts, nightlife.ts).
 *
 * The fires are kept ("island-campfires-1") and shared online.
 */
import { put, campfire, coldCampfire } from "./models";
import { along } from "./shown";
import { setting } from "./setting";
import type { Spot } from "./kitchen";
import type { Extra, ExtraCtx } from "./layout";
import type { PlaceAct, PlaceCtx, Row } from "./places";
import type { NetPart } from "../farm/scene";

/** wood to lay one, the hours it burns, what a piece of wood adds and the most there can be on it, and how long its ashes lie */
export const WOOD = 3, BURNS = 4, LOG = 2, MOST = 12, ASHES = 12;
/** how many can be about at once, how near you tend one (m), how far off you lay one and how far to your left (so you see it past yourself), how far they are drawn */
const FIRES = 4, REACH = 2.2, AHEAD = 1.7, ASIDE = 0.55, SEEN = 90;
type Fire = { x: number; z: number; yaw: number; /** the hour it burns down (the day times 24, and the hour) */ until: number };

export class Campfires implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private fires: Fire[] = []; private spots = new Map<string, Spot>(); private drawn = ""; private lit: Spot[] = [];
  private key = `${setting.save}island-campfires-1`;
  /** `why`: what is wrong with a place for a fire, if anything */
  constructor(private heightAt: (x: number, z: number) => number, private why: (x: number, z: number) => string | null) {
    try { this.fires = this.sound(JSON.parse(localStorage.getItem(this.key) ?? "[]")); } catch { /* none laid */ }
    this.lit = this.fires.map((f) => this.spotOf(f)); // (what was on one goes on cooking: the kitchen is read next)
  }
  readonly net: NetPart = { id: "campfires", tell: () => ({ fires: this.fires.map((f) => [f.x, f.z, f.yaw, f.until]) }), hear: (m) => { if (Array.isArray(m.fires)) { this.fires = this.sound(m.fires); this.save(); } } };
  private sound(l: unknown): Fire[] {
    return (Array.isArray(l) ? l : []).filter((e) => Array.isArray(e) && e.length === 4 && e.every(Number.isFinite)).slice(0, FIRES).map(([x, z, yaw, until]) => ({ x, z, yaw, until }));
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.fires.map((f) => [f.x, f.z, f.yaw, f.until]))); } catch { /* private mode */ } }

  /** the cooking spots of the fires that burn now (the same object for a fire as long as it is there) */
  get hearths(): readonly Spot[] { return this.lit; }
  private spotOf(f: Fire): Spot {
    const id = `${f.x},${f.z}`; let s = this.spots.get(id);
    if (!s) this.spots.set(id, (s = { at: "pot", x: f.x, y: this.heightAt(f.x, f.z), z: f.z, yaw: f.yaw, camp: true }));
    return s;
  }
  private now(c: ExtraCtx) { const { day, hour } = c.clock(); return Math.floor(day) * 24 + hour; }

  update(_dt: number, _t: number, c: ExtraCtx) {
    const now = this.now(c), p = c.host.player, n = this.fires.length;
    for (const f of this.fires) {
      if (f.until - now > MOST + 1) f.until = now + MOST; // (the calendar was set back: another save's day)
      if (f.until <= now && c.cooking?.(this.spotOf(f))) f.until = now + 0.05;
    }
    this.fires = this.fires.filter((f) => now < f.until + ASHES);
    if (this.fires.length !== n) this.save();
    const lit = this.fires.filter((f) => f.until > now).map((f) => this.spotOf(f));
    if (lit.length !== this.lit.length || lit.some((s, i) => s !== this.lit[i])) this.lit = lit;
    const near = this.fires.filter((f) => Math.hypot(f.x - p.x, f.z - p.z) < SEEN), key = near.map((f) => `${f.x},${f.z},${f.until > now}`).join(" ");
    if (key === this.drawn) return;
    this.drawn = key; const out: number[] = [];
    for (const f of near) put(f.until > now ? campfire() : coldCampfire(), f.x, this.spotOf(f).y, f.z, f.yaw, out);
    this.mesh = new Float32Array(out); this.v++;
    for (const f of near) { const y = this.spotOf(f).y; c.host.world.grass?.clear([f.x - 0.55, y, f.z - 0.55, f.x + 0.55, y + 1, f.z + 0.55]); } // (no grass grows through a fire)
  }

  /** lay one in front of you and light it (null: done; or why not) */
  layFire(c: PlaceCtx): string | null {
    const p = c.me, [x, z] = this.before(c), no = this.bad(c, x, z);
    if (no) return no;
    if (!c.take("Wood", WOOD)) return `A fire takes ${WOOD} wood: fell a tree with the 🪓 axe`;
    const now = this.now(c);
    if (this.fires.length >= FIRES) { // (the one nearest burnt down makes room, unless something is on it)
      const old = this.fires.filter((f) => !c.cooking?.(this.spotOf(f))).sort((a, b) => a.until - b.until)[0];
      if (old) this.fires = this.fires.filter((f) => f !== old);
    }
    this.fires.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, yaw: Math.round((p.yaw + Math.PI) * 100) / 100, until: now + BURNS });
    this.fires = this.fires.slice(-FIRES);
    c.sound("knock"); c.buzz?.(25); c.done?.("campfire"); c.say("🔥 A good fire. Cook on it, or add wood to keep it going", 2.6); this.save(); c.save();
    return null;
  }
  private before(c: PlaceCtx): [number, number] { const p = c.me, a = p.yaw + ASIDE; return [p.x - Math.sin(a) * AHEAD, p.z - Math.cos(a) * AHEAD]; }
  private bad(c: PlaceCtx, x: number, z: number): string | null {
    const p = c.me, h = this.heightAt(x, z), round = [0, 1, 2, 3].map((k) => this.heightAt(x + Math.cos(k * 1.57) * 0.7, z + Math.sin(k * 1.57) * 0.7));
    if (p.swimming || !p.grounded || Math.abs(this.heightAt(p.x, p.z) - p.footY) > 0.35 || Math.abs(h - p.footY) > 0.9) return "Stand on open ground to make a fire";
    if (h < 0.35) return "Too wet here for a fire";
    if (Math.max(h, ...round) - Math.min(h, ...round) > 0.5) return "Too steep for a fire: find flatter ground";
    if (this.fires.some((f) => Math.hypot(f.x - x, f.z - z) < 3)) return "There's a fire here already";
    return this.why(x, z);
  }

  private near(c: PlaceCtx, reach = REACH) {
    const p = c.me; let best: Fire | null = null, bd = reach;
    for (const f of this.fires) { const d = Math.hypot(f.x - p.x, f.z - p.z); if (d < bd && Math.abs(this.spotOf(f).y - p.footY) < 1.5) { bd = d; best = f; } }
    return best;
  }
  private left(c: ExtraCtx, f: Fire) { return Math.max(0, f.until - this.now(c)); }
  private feed(c: PlaceCtx, f: Fire) {
    if (!this.fires.includes(f) || this.left(c, f) + LOG > MOST) return;
    if (!c.take("Wood", 1)) { c.say("No wood: fell a tree with the 🪓 axe", 2); return; }
    f.until = this.now(c) + this.left(c, f) + LOG; c.sound("knock"); c.buzz?.(12); this.save();
  }
  private tend(f: Fire): PlaceAct {
    return { id: "campfire", icon: "🪵", label: "Tend the fire", last: true, go: (c) => c.panel("🔥 Campfire", () => {
      if (!this.fires.includes(f)) return [{ icon: "💨", name: "Only ashes now", sub: "", btn: "", ok: false, go: () => {} }];
      const l = this.left(c, f), wood = Math.floor(c.bag.Wood ?? 0), busy = !!c.cooking?.(this.spotOf(f)), rows: Row[] = [];
      rows.push({ icon: "🪵", name: l > 0 ? "Add wood" : "Light it again", sub: `${l > 0 ? `Burns for ${l < 1 ? "less than an hour" : `${Math.round(l)} more hour${Math.round(l) === 1 ? "" : "s"}`}` : "It has burnt down"} · 1 wood adds ${LOG} hours · you have ${wood}`, btn: l + LOG > MOST ? "Full" : l > 0 ? "Add" : "Light", ok: wood >= 1 && l + LOG <= MOST, go: () => this.feed(c, f) });
      if (l > 0) rows.push({ icon: "💨", name: "Put it out", sub: busy ? "Something is still cooking on it" : "The ashes stay for a while: a piece of wood lights them again", btn: "Put out", ok: !busy, go: () => { f.until = this.now(c); this.save(); c.sound("splash"); c.close(); } });
      return rows;
    }) };
  }
  acts(c: PlaceCtx): PlaceAct[] {
    const f = this.near(c);
    if (f) return [this.left(c, f) > 0 ? this.tend(f) : { id: "campfire-light", icon: "🔥", label: "Light the fire", go: (c) => this.feed(c, f) }];
    if ((c.bag.Wood ?? 0) < WOOD) return [];
    if (this.bad(c, ...this.before(c))) return [];
    return [{ id: "campfire-lay", icon: "🔥", label: "Make a fire", spare: true, go: (c) => { const no = this.layFire(c); if (no) c.say(no, 2.2); } }];
  }
  tapAt(c: PlaceCtx, eye: readonly number[], dir: readonly number[]) {
    const f = this.near(c, 3.2); if (!f) return null;
    return along(eye, dir, f.x, this.spotOf(f).y + 0.4, f.z, 0.6) !== null ? this.tend(f) : null;
  }
}
