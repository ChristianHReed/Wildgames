/**
 * Things on display that can be used: goods on a merchant's table, tools on a wall, spears in a rack, a chest's lid.
 *
 * A `Shown` is one of them: where it is, its model, and either what you get by taking it (free, or for its price) or what
 * using it does. `OnShow` is the game's extra over a list of them: it draws each by itself, so what you take is gone from
 * the table until it is put out again (next morning, unless it says otherwise), says what the one before you is and
 * offers it on the button, and a tap on any within reach does the same. A small gold mark turns over the one meant.
 *
 * It is only lists: another town is another list (medieval/shown.ts makes Lakeby's).
 */
import { Tris, hex } from "../farm/farm-scene";
import { put } from "./models";
import { setting } from "./setting";
import { seasonOf, type SeasonId } from "./seasons";
import { sky } from "../farm/sky";
import { nums } from "./nums";
import { spot, type Marks, type PlaceAct, type PlaceCtx } from "./places";
import type { Extra, ExtraCtx } from "./layout";
import type { NetPart } from "../farm/scene";

export type Shown = {
  id: string; icon: string;
  /** as it is said after a verb: "a loaf of bread" */
  name: string;
  x: number; y: number; z: number; yaw?: number;
  /** its model about its place (6 floats a vertex), `on`: just used, or switched on. Without one it is part of something that stands there already */
  tris?: readonly number[] | ((on: boolean) => readonly number[]);
  /** how big it is to a tap (m), and how high over its place its middle is */
  r?: number; up?: number;
  /** from how far it can be reached (m, level), and seen (m) */
  reach?: number; far?: number;
  /** what you get: things for the bag, or something owned for good (PlaceCtx.gain) */
  item?: string; n?: number; owned?: string;
  /** (something owned for good) there is only the one: it is not here once it is yours, wherever you got it */
  single?: boolean;
  /** (something owned for good) what another of it is worth to one who has it: the item, and how many. Without it there is no taking two */
  spare?: readonly [string, number];
  /** one is all you need: what is said if you have it in the bag already */
  one?: string;
  /** what it costs (nothing: it is free to take), and whether someone is there to sell it, else why not */
  price?: number; shut?(c: PlaceCtx): string | null;
  /** days until there is another (1: tomorrow) */
  back?: number;
  /** said when you have it */
  said?: string;
  /** it is used where it is, not taken: the button's words now (null: nothing to do with it), and what it does */
  use?(c: PlaceCtx, m: Marks): { icon?: string; label: string; go(): void } | null;
  /** how long it shows as used (s); `keeps`: it is a switch, on until it is used again */
  secs?: number; keeps?: boolean;
  /** only a tap finds it: something else there has the button */
  quiet?: boolean;
  /** the seasons it is there in (none told: all year) */
  seasons?: readonly SeasonId[];
  /** the button goes to anything else there is to do here first */
  last?: boolean;
};

const LOOK = 0.4, SEE = 45, REACH = 2;
const today = (c: ExtraCtx) => Math.floor(c.clock().day);
/** is anything solid between the eye and a thing? (what it stands on or hangs from does not count) */
export function hidden(c: ExtraCtx, x: number, y: number, z: number, r = 0) {
  const e = c.host.player.eye, d = [x - e[0]!, y - e[1]!, z - e[2]!], l = Math.hypot(d[0]!, d[1]!, d[2]!);
  const to = l - Math.max(0.55, r + 0.2); return to > 0.15 && !!c.host.world.raycast([...e], d.map((v) => v / l), to);
}
/** how near a ray passes to a point, if it is ahead and within `most` metres: how far along the ray, else null */
export function along(eye: readonly number[], dir: readonly number[], x: number, y: number, z: number, r: number, most = 12): number | null {
  const o = [x - eye[0]!, y - eye[1]!, z - eye[2]!], t = o[0]! * dir[0]! + o[1]! * dir[1]! + o[2]! * dir[2]!;
  return t > 0 && t < most && Math.hypot(o[0]! - dir[0]! * t, o[1]! - dir[1]! * t, o[2]! - dir[2]! * t) < r ? t : null;
}

export class OnShow implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  /** the mark over the thing before you: drawn by itself, as it turns */
  readonly mark: Extra = { mesh: new Float32Array(0), v: 0, update: (_dt, t) => this.turn(t) };
  /** the day a thing was taken (it is there again `back` days later), and which switches are on */
  private gone: Record<string, number> = {}; private on: Record<string, number> = {}; private notes: Record<string, number> = {};
  private until = new Map<string, number>(); private t = 0; private look = 0; private drawn = ""; private day = 0;
  private aim: Shown | null = null; private key: string;
  constructor(town: string, private list: readonly Shown[]) {
    this.key = `${setting.save}island-shown-1:${town}`; this.net.id = `shown:${town}`;
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (s) { Object.assign(this.gone, s.gone); Object.assign(this.on, s.on); Object.assign(this.notes, s.notes); } } catch { /* everything in its place */ }
  }
  /** (online: what is taken is gone for everyone, and a switch is on for everyone) */
  readonly net: NetPart = {
    id: "",
    tell: () => ({ gone: this.gone, on: this.on, notes: this.notes }),
    hear: (m) => { if (m.gone) this.gone = nums(m.gone); if (m.on) this.on = nums(m.on); if (m.notes) this.notes = nums(m.notes); this.look = 0; this.save(); },
  };
  save() { try { localStorage.setItem(this.key, JSON.stringify({ gone: this.gone, on: this.on, notes: this.notes })); } catch { /* private mode */ } }
  private marks(id: string): Marks { return { get: (k) => this.notes[`${id}/${k}`] ?? 0, set: (k, v) => { this.notes[`${id}/${k}`] = v; this.save(); } }; }
  /** which of the single things are yours already */
  private had = new Set<string>();
  private there(s: Shown) { if (s.seasons && !s.seasons.includes(seasonOf(sky.season).id)) return false; if (s.single && this.had.has(s.id)) return false; const g = this.gone[s.id]; return g === undefined || this.day >= g + (s.back ?? 1) || this.day < g; }
  private isOn(s: Shown) { return s.keeps ? !!this.on[s.id] : (this.until.get(s.id) ?? 0) > this.t; }

  update(dt: number, _t: number, c: ExtraCtx) {
    this.t += dt; this.day = today(c);
    if ((this.look -= dt) > 0) return;
    this.look = LOOK;
    const p = c.host.player, l = this.list.filter((s) => s.tris && Math.hypot(s.x - p.x, s.z - p.z) < (s.far ?? SEE) && this.there(s)), key = l.map((s) => s.id + (this.isOn(s) ? "+" : "")).join();
    if (key === this.drawn) return;
    this.drawn = key;
    const out: number[] = [];
    for (const s of l) put((typeof s.tris === "function" ? s.tris(this.isOn(s)) : s.tris) as number[], s.x, s.y, s.z, s.yaw ?? 0, out);
    this.mesh = new Float32Array(out); this.v++;
  }
  private inReach(s: Shown, c: PlaceCtx) { const p = c.me, up = s.y + (s.up ?? 0) - p.footY; return up > -0.6 && up < 3.2 && Math.hypot(s.x - p.x, s.z - p.z) < (s.reach ?? REACH) && this.there(s); }

  /** what can be done with a thing now */
  private act(s: Shown, c: PlaceCtx): PlaceAct | null {
    const id = `shown:${s.id}`;
    if (s.use) {
      const u = s.use(c, this.marks(s.id));
      return u && { id, icon: u.icon ?? s.icon, label: u.label, last: s.last, go: () => { u.go(); if (s.keeps) { if (this.on[s.id]) delete this.on[s.id]; else this.on[s.id] = 1; this.save(); } else this.until.set(s.id, this.t + (s.secs ?? 0)); this.look = 0; } };
    }
    const cost = s.price ?? 0;
    return { id, icon: s.icon, last: s.last, label: s.spare && s.owned && c.renews?.(s.owned) ? `Change your worn one for ${s.name}` : s.spare && s.owned && c.has?.(s.owned) ? `Take ${s.name} for its ${s.spare[0].toLowerCase()}` : cost ? `Buy ${s.name} · ${cost} 🪙` : `Take ${s.name}`, go: () => {
      const no = s.shut?.(c); if (no) { c.say(no, 2); return; }
      if (s.one && s.item && (c.bag[s.item] ?? 0) >= 1) { c.say(s.one, 2.4); return; }
      if (s.spare && s.owned && c.has?.(s.owned)) { // (they have one: this is only what it is made of)
        this.gone[s.id] = this.day; this.save(); this.look = 0; this.aim = null; if (c.renews?.(s.owned)) { c.sound("lift"); c.renew!(s.owned); c.save(); return; } c.give(...s.spare); c.sound("knock"); c.say(`${s.icon} You have one already. +${s.spare[1]} ${s.spare[0].toLowerCase()} out of it`, 2.2); c.save(); return;
      }
      if (s.owned && c.has?.(s.owned)) { c.say(`You have ${s.name} already`, 1.8); return; }
      if (cost && !c.pay(cost)) { c.say(`${s.name[0]!.toUpperCase()}${s.name.slice(1)} costs ${cost} 🪙`, 1.8); return; }
      this.gone[s.id] = this.day; this.save(); this.look = 0; this.aim = null;
      if (s.item) c.give(s.item, s.n ?? 1);
      if (s.owned) c.gain?.(s.owned);
      c.sound("lift"); if (s.said || !s.single) c.say(s.said ?? `${s.icon} ${cost ? "Bought" : "Took"} ${s.name}`, 1.6); // (what a single thing is good for, the game says itself: gotGear)
      c.save();
    } };
  }
  /** the thing you are facing, nearest the way you look */
  acts(c: PlaceCtx): PlaceAct[] {
    for (const s of this.list) if (s.single && s.owned) { if (c.has?.(s.owned)) this.had.add(s.id); else this.had.delete(s.id); }
    const p = c.me, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), near: { s: Shown; k: number }[] = [];
    for (const s of this.list) {
      if (s.quiet || !this.inReach(s, c)) continue;
      const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), ahead = d < 0.35 ? 1 : (dx * fx + dz * fz) / d;
      if (ahead < 0.72) continue;
      near.push({ s, k: Math.acos(Math.min(1, ahead)) + d * 0.35 + Math.abs(s.y + (s.up ?? 0) - p.footY - 1.1) * 0.2 + (s.last ? 1 : 0) });
    }
    near.sort((a, b) => a.k - b.k);
    this.aim = null;
    for (const { s } of near.slice(0, 5)) {
      if (hidden(c, s.x, s.y + (s.up ?? 0), s.z, s.r)) continue;
      const a = this.act(s, c); if (!a) continue;
      this.aim = s; return [a];
    }
    return [];
  }
  /** the thing a tap's ray meets, if you can reach it */
  tapAt(c: PlaceCtx, eye: readonly number[], dir: readonly number[]): PlaceAct | null {
    let best: Shown | null = null, bt = Infinity;
    for (const s of this.list) {
      const t = along(eye, dir, s.x, s.y + (s.up ?? 0), s.z, s.r ?? 0.16);
      if (t !== null && t < bt && spot(s.x, c.me.footY, s.z, (s.reach ?? REACH) + 1.2)(c.me.x, c.me.footY, c.me.z) && this.inReach({ ...s, reach: 99 }, c)) { bt = t; best = s; }
    }
    return best && !hidden(c, best.x, best.y + (best.up ?? 0), best.z, best.r) ? this.act(best, c) : null;
  }
  private turn(t: number) {
    const m = this.mark, s = this.aim;
    if (!s || !this.there(s)) { if (m.mesh.length) { m.mesh = new Float32Array(0); m.v++; } return; }
    const T = new Tris(), g = hex("#ffd873"), d = hex("#d9a23a"), q = 0.045, n = [0, 1, 2, 3].map((k): [number, number, number] => [Math.cos(t * 2 + k * Math.PI / 2) * q, 0, Math.sin(t * 2 + k * Math.PI / 2) * q]), out: number[] = [];
    for (let k = 0; k < 4; k++) { T.tri(n[(k + 1) % 4]!, n[k]!, [0, -0.08, 0], k % 2 ? g : d); T.tri(n[k]!, n[(k + 1) % 4]!, [0, 0.05, 0], k % 2 ? d : g); }
    put(T.a, s.x, s.y + (s.up ?? 0) + Math.max(0.24, (s.r ?? 0.16) + 0.06) + Math.sin(t * 3) * 0.015, s.z, 0, out);
    m.mesh = new Float32Array(out); m.v++;
  }
}
