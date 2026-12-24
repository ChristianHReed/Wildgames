/**
 * Carts and wagons you drive: what the boats are to the islands, these are to the roads. You climb up, take the reins and
 * steer with the move stick: up walks the horses on, all the way up lets them run, down pulls them in and then backs
 * them, left and right turn. They go fastest on a road, slower over grass and uphill, and not at all into deep water,
 * up a cliff or through a wall. A horse has sense: it goes round a tree by itself. Let them "trot on" and they keep
 * their pace, along the road if they are on one, till you pull them in.
 *
 * A wagon carries crates and barrels, loaded by hand as onto the handcart (cart.ts `loadActs`). It stays where you leave
 * it, load and all, and a stable (medieval/lakeside.ts) sends for one left behind.
 *
 * Playing together (farm/online.ts), the carts and wagons are everyone's. Whoever has the reins says where it goes, and
 * it goes there on the others' devices (`follow`); up to two more ride along on the seat beside them.
 *
 * Own frame: the origin on the ground under the back axle, +z ahead, +x the left side. A cart has one axle and its horse
 * stands between fixed shafts; a wagon's front axle and pole turn under the bed (`steer`), the horses with them. Both
 * steer as a bicycle does: the back axle follows where the front points.
 */
import { setting } from "./setting";
import { Breath } from "./breath";
import { sfx } from "./audio";
import { BOX_SIZE } from "./props";
import { loadActs, waresOf, type Loaded } from "./cart";
import type { Driver, Extra, ExtraCtx, Wares } from "./layout";
import type { Box } from "./storage";
import type { PlaceAct, PlaceCtx } from "./places";
import type { Input } from "../farm/player";
import type { NetPart, NetSeat } from "../farm/scene";
import { Tris, hex } from "../farm/farm-scene";
import { Sight } from "../farm/sight";
import { BEAST_ROOM, child, drawBeast, mm, moveBeast, put, rx, ry, rz, standing, type BeastPose, type Frame } from "../island/chain/beasts";

type V3 = readonly [number, number, number];
export type WagonClass = {
  id: string; name: string; icon: string; blurb: string;
  /** what it costs (0: yours from the start) */
  price: number;
  /** a slot for each box: where it stands on the bed, and for one on top, which slot is under it */
  slots: readonly { at: V3; on?: number }[];
  /** how far the front axle is ahead of the back one (0: a cart, all in one piece), and how far ahead of that the horses stand */
  base: number; ahead: number;
  /** the horses: how far to the side each stands, and its coat */
  team: readonly { x: number; coat: number }[];
  /** half its width, and how far it reaches behind and ahead of the back axle (m) */
  half: number; back: number; front: number;
  /** the driver: the seat's height, the footboard's, and how far ahead they sit */
  seat: { y: number; foot: number; z: number };
  /** the wheels: how far ahead of their axle's place, how big, and whether they turn with the pole */
  wheels: readonly { z: number; r: number; x: number; turns?: boolean }[];
  /** walking, trotting, cantering and galloping on a good road (m/s) */
  pace: readonly [number, number, number, number];
  /** the models (6 floats a vertex): the bed, what turns under it (about the front axle), a wheel of a size */
  body(): number[]; pole?(): number[]; wheel(r: number): number[];
};
export type Roads = {
  /** how far from the nearest road's edge (negative: on it), and the roads themselves */
  dist(x: number, z: number): number; lines: readonly { pts: readonly (readonly [number, number])[]; w: number }[];
};
export type Ground = {
  heightAt(x: number, z: number): number; waterY: number; roads: Roads;
  /** among houses and people: no faster than a trot */
  town(x: number, z: number): boolean;
  /** where the bit is on a horse's head (its own frame) */
  bit: V3;
};
export type Berth = { x: number; z: number; yaw: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** gathering speed, pulling up (m/s²); how deep it fords (m); how far the front turns (rad); how hard it may corner (m/s²) */
const GATHER = 2.4, BRAKE = 5.5, FORD = 0.55, LOCK = 0.72, CORNER = 4.2, BACKING = 1.3;
/** where those who ride along sit: this far to the side of the driver (m) */
const BESIDE = [0.46, -0.46];
const REIN = hex("#4a3022");
/** 6 floats a vertex to the 7 the beasts' `put` places */
const seven = (t: readonly number[]) => { const o = new Float32Array((t.length / 6) * 7); for (let i = 0, j = 0; i < t.length; i += 6) { for (let k = 0; k < 6; k++) o[j++] = t[i + k]!; o[j++] = 41; } return o; };

export class Wagon implements Extra, Loaded {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  x: number; z: number; yaw: number; y = 0;
  load: Box[] = [];
  owned: boolean;
  /** iron tyres on its wheels: a load doesn't slow it, and it goes a little better on a road */
  shod = false;
  readonly holds: number;
  /** m/s ahead (behind: negative), and the front axle's turn (+ left) */
  speed = 0; steer = 0;
  private driven = false; private cruise = 0;
  private pitch = 0; private roll = 0; private spin = 0; private settled = false;
  private horses: (BeastPose<string> & { hx: number; hy: number; hz: number; hyaw: number; down: boolean[] })[];
  private buf = new Float32Array(0); private n = 0; private parts: { body: Float32Array; pole: Float32Array | null; wheels: Float32Array[] } | null = null;
  private boxes = new Map<Box, Float32Array>(); private boxModel: ((b: Box) => number[]) | null = null;
  private key: string; private idle = 0; private lastT = 0; private feel = 0; private clear = 1; private bend = 0; private stuckSaid = 0; private rein = 0; private tries = 0; private went = 0; private creak = 0; private drawnAt = "";
  constructor(town: string, readonly cls: WagonClass, at: Berth, private land: Ground) {
    this.x = at.x; this.z = at.z; this.yaw = at.yaw; this.owned = cls.price === 0; this.holds = cls.slots.length; this.key = `${setting.save}island-wagon-1:${town}-${cls.id}`;
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (s && [s.x, s.z, s.yaw].every(Number.isFinite)) { this.x = s.x; this.z = s.z; this.yaw = s.yaw; this.steer = +s.steer || 0; this.owned ||= !!s.owned; this.load = Array.isArray(s.load) ? s.load.slice(0, this.holds) : []; } } catch { /* where it was built */ }
    this.net.id = `wagon:${town}-${cls.id}`;
    this.horses = cls.team.map((h, i) => ({ kind: "horse", state: "look", ph: 1.3 + i * 2.1, coat: h.coat, hx: 0, hy: 0, hz: 0, hyaw: 0, down: [] }));
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ x: this.x, z: this.z, yaw: this.yaw, steer: this.steer, owned: this.owned, load: this.load })); } catch { /* private mode */ } }

  // ── playing together ──
  /** where another player has it: x, z, yaw, steer, speed, whose hands the reins are in (−1: nobody's); and that place run on till the next word of it */
  private goal: number[] | null = null; private run = [0, 0, 0]; private bumped = false; private turned = 0; private followed = false;
  /** it has stopped where you stand: not solid till you have stepped away */
  private soft = false;
  /** the place beside the driver you sit in (null: none), and the others' */
  private beside: number | null = null; private riders = new Map<number, number>();
  /** another player has the reins */
  private get other() { return !this.driven && !!this.goal && this.goal[5]! >= 0; }
  readonly net: NetPart = {
    id: "",
    tell: (me) => ({ at: this.goal ?? [this.x, this.z, this.yaw, this.steer, this.driven ? this.speed : 0, this.driven ? me : -1], load: this.load, owned: this.owned, [`r${me}`]: this.beside ?? -1 }),
    hear: (m, from, me) => {
      if (Array.isArray(m.at) && m.at.length === 6 && m.at.every(Number.isFinite)) {
        // (both took the reins at once: the lower seat has them)
        if (this.driven && m.at[5] >= 0 && m.at[5] < me) this.bumped = true;
        if (!this.driven || this.bumped) { if (this.other || m.at[5] >= 0) this.soft = true; this.goal = m.at; this.run = m.at.slice(0, 3); }
      }
      if (Array.isArray(m.load)) this.load = m.load.filter((b: Box) => b && b.kind in BOX_SIZE && b.items && typeof b.items === "object").slice(0, this.holds);
      if (m.owned) this.owned = true;
      const r = m[`r${from}`]; if (typeof r === "number") { if (r < 0) this.riders.delete(from); else this.riders.set(from, r); }
      if (m.load || m.owned || (m.at && m.at[5] < 0)) { this.drawnAt = ""; this.save(); }
    },
    left: (seat) => { this.riders.delete(seat); if (this.goal?.[5] === seat) this.goal = [this.x, this.z, this.yaw, this.steer, 0, -1]; },
    seatOf: (n): NetSeat => this.sit(n),
  };
  place() { return this.driven ? -1 : this.beside; }
  /** go where the one who drives it has it (returns how far it turned) */
  private follow(dt: number) {
    const g = this.goal, was = this.yaw; if (!g || this.driven) return 0;
    const r = this.run, k = Math.min(1, dt * 10), v = g[4]!;
    r[2] = r[2]! + (v * Math.sin(g[3]!) * dt) / this.wheelbase; r[0] = r[0]! + Math.sin(r[2]!) * v * Math.cos(g[3]!) * dt; r[1] = r[1]! + Math.cos(r[2]!) * v * Math.cos(g[3]!) * dt;
    if (Math.hypot(r[0]! - this.x, r[1]! - this.z) > 8) { this.x = r[0]!; this.z = r[1]!; this.yaw = r[2]!; this.settled = false; }
    const x = this.x, z = this.z;
    this.x += (r[0]! - x) * k; this.z += (r[1]! - z) * k; this.yaw += wrap(r[2]! - this.yaw) * k; this.steer += (g[3]! - this.steer) * k;
    this.speed = v; this.spin += (this.x - x) * Math.sin(this.yaw) + (this.z - z) * Math.cos(this.yaw);
    return wrap(this.yaw - was);
  }
  /** is somebody standing where it is? */
  private under(p: { x: number; z: number }) {
    const dx = p.x - this.x, dz = p.z - this.z, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = this.cls, lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < k.half + 0.5 && lz > -k.back - 0.5 && lz < k.base + k.ahead + 1.5;
  }
  hand(b: Box) { this.load = this.load.filter((o) => o !== b); this.save(); }

  get wares(): Wares | undefined { return this.owned ? waresOf(this, `Your ${this.cls.name.toLowerCase()}`, this.cls.icon, this.x, this.z) : undefined; }

  // ── where things are ──
  /** a point of its own frame on the map */
  private at(lx: number, lz: number, x = this.x, z = this.z, yaw = this.yaw): [number, number] { const s = Math.sin(yaw), c = Math.cos(yaw); return [x + lx * c + lz * s, z - lx * s + lz * c]; }
  /** a point of the horses' frame (from the front axle, turned with it) */
  private atTeam(lx: number, lz: number, x = this.x, z = this.z, yaw = this.yaw, steer = this.steer): [number, number] {
    const [px, pz] = this.at(0, this.cls.base, x, z, yaw); return this.at(lx, lz, px, pz, yaw + (this.cls.base ? steer : 0));
  }
  /** the ground as it is drawn, sloping between its steps */
  private floorAt(c: ExtraCtx, x: number, z: number) { return c.host.world.surfaceY(x, this.land.heightAt(x, z), z); }
  /** something stands at a point (or it is too deep there) */
  private foul(c: ExtraCtx, x: number, z: number) {
    const g = this.land.heightAt(x, z); if (g < this.land.waterY - FORD) return true;
    const w = c.host.world, e = c.host.player.extra;
    for (const h of [0.5, 1.1]) if (w.solid(x, g + h, z) || e?.solid(x, g + h, z)) return true;
    return false;
  }
  /** would any of it be in something, standing so? */
  private blocked(c: ExtraCtx, x: number, z: number, yaw: number, steer: number) {
    const k = this.cls, was = this.ghost; this.ghost = true;
    // (all round its edge, close enough together that a lamp post can't slip between)
    const edge = (at: (lx: number, lz: number) => [number, number], x0: number, x1: number, z0: number, z1: number) => {
      const foul = (lx: number, lz: number) => { const p = at(lx, lz); return this.foul(c, p[0], p[1]); }, n = Math.ceil((z1 - z0) / 0.2), m = Math.ceil((x1 - x0) / 0.2);
      for (let i = 0; i <= n; i++) { const q = z0 + ((z1 - z0) * i) / n; if (foul(x0, q) || foul(x1, q)) return true; }
      for (let i = 1; i < m; i++) { const q = x0 + ((x1 - x0) * i) / m; if (foul(q, z0) || foul(q, z1)) return true; }
      return false;
    };
    const xs = k.team.map((h) => h.x), hit = edge((a, b) => this.at(a, b, x, z, yaw), -k.half, k.half, -k.back, k.front)
      || edge((a, b) => this.atTeam(a, b, x, z, yaw, steer), Math.min(...xs) - 0.34, Math.max(...xs) + 0.34, k.ahead - 0.8, k.ahead + 1);
    this.ghost = was;
    return hit;
  }
  /** room for it to stand somewhere */
  fits(c: ExtraCtx, b: Berth) { return !this.blocked(c, b.x, b.z, b.yaw, 0); }
  /** brought here by a stable lad, load and all */
  bring(b: Berth) { this.x = b.x; this.z = b.z; this.yaw = b.yaw; this.steer = 0; this.speed = 0; this.cruise = 0; this.settled = false; this.goal = null; this.save(); }
  /** its own checks see through it, and so does its driver */
  private ghost = false;
  /** you walk round it: the bed and the horses are solid */
  topAt(x: number, y: number, z: number): number | null {
    if (!this.owned || this.ghost || this.driven || this.beside !== null || this.soft) return null;
    const dx = x - this.x, dz = z - this.z; if (dx * dx + dz * dz > 64) return null;
    const inn = (lx: number, lz: number, w: number, a: number, b: number) => Math.abs(lx) < w && lz > a && lz < b, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = this.cls;
    const top = this.y + 1.3; if (y > this.y - 0.4 && y < top && inn(dx * c - dz * s, dx * s + dz * c, k.half - 0.05, -k.back, k.front)) return top;
    for (const h of this.horses) { const ex = x - h.hx, ez = z - h.hz, S = Math.sin(h.hyaw), C = Math.cos(h.hyaw), t = h.hy + 1.35; if (y > h.hy - 0.4 && y < t && inn(ex * C - ez * S, ex * S + ez * C, 0.32, -0.8, 1.0)) return t; }
    return null;
  }

  // ── driving ──
  /** the reins are in your hands */
  get reins() { return this.driven || this.beside !== null; }
  /** the way along the road from here: where a road leads `far` metres on, going the way it is headed */
  private along(far: number): [number, number] | null {
    const [px, pz] = this.at(0, this.cls.base), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let best: { l: Roads["lines"][number]; i: number; t: number } | null = null, d = Infinity;
    for (const l of this.land.roads.lines) if (l.w > 0.9) for (let i = 0; i + 1 < l.pts.length; i++) {
      const [ax, az] = l.pts[i]!, [bx, bz] = l.pts[i + 1]!, ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1, t = clamp(((px - ax) * ex + (pz - az) * ez) / L2, 0, 1), e = Math.hypot(px - ax - ex * t, pz - az - ez * t);
      // (of two roads that meet, the one that goes on the way we are going)
      const off = Math.max(0, e - l.w) + (1 - Math.abs(ex * fx + ez * fz) / Math.sqrt(L2)) * 2; if (e < l.w + 2 && off < d) { d = off; best = { l, i, t }; }
    }
    if (!best) return null;
    const { l } = best, dir = (() => { const [ax, az] = l.pts[best.i]!, [bx, bz] = l.pts[best.i + 1]!; return (bx - ax) * fx + (bz - az) * fz >= 0 ? 1 : -1; })();
    let i = best.i, t = best.t, left = far;
    for (;;) {
      const [ax, az] = l.pts[i]!, [bx, bz] = l.pts[i + 1]!, L = Math.hypot(bx - ax, bz - az) || 1, room = (dir > 0 ? 1 - t : t) * L;
      if (left <= room) { const q = t + (dir * left) / L; return [ax + (bx - ax) * q, az + (bz - az) * q]; }
      left -= room; i += dir; t = dir > 0 ? 0 : 1;
      if (i < 0 || i + 1 >= l.pts.length) return null; // (the road's end: straight on)
    }
  }
  /** how far (m, up to `far`) it could go with the front held so */
  private room(c: ExtraCtx, steer: number, far: number) {
    const k = this.cls, L = this.wheelbase; let x = this.x, z = this.z, yaw = this.yaw;
    this.ghost = true;
    let d = 0;
    for (; d < far; d += 0.8) {
      yaw += (0.8 * Math.sin(steer)) / L; x += Math.sin(yaw) * 0.8 * Math.cos(steer); z += Math.cos(yaw) * 0.8 * Math.cos(steer);
      const w = Math.max(k.half, ...k.team.map((h) => Math.abs(h.x) + 0.36)) + 0.12;
      if ([-w, -w * 0.67, -w * 0.33, 0, w * 0.33, w * 0.67, w].some((s) => this.foul(c, ...this.atTeam(s, k.ahead + 1.1, x, z, yaw, steer)))) break;
      // (and its corners after it: they cut inside the turn)
      if ([-k.half, k.half].some((s) => [-k.back, 0, k.front].some((q) => this.foul(c, ...this.at(s, q, x, z, yaw))))) break;
    }
    this.ghost = false;
    return d;
  }
  private get wheelbase() { return this.cls.base || this.cls.ahead; }
  private wind = new Breath();
  get breath() { return this.driven ? this.wind : null; }
  drive(dt: number, inp: Input, c: ExtraCtx): number {
    if (this.beside !== null) { this.followed = true; const turn = this.follow(dt); if (this.other) this.lay(c, dt); return turn; }
    const k = this.cls, L = this.wheelbase, was = this.yaw, r = Math.abs(inp.right) < 0.12 ? 0 : clamp(inp.right, -1, 1);
    let f = Math.abs(inp.fwd) < 0.12 ? 0 : clamp(inp.fwd, -1, 1);
    // (turning needs them to walk: a stick held to the side alone walks them round)
    if (!f && Math.abs(r) > 0.3 && !this.cruise && Math.abs(this.speed) < 1.2) f = 0.12;
    if (f < -0.3) this.cruise = 0;
    // how fast: what you ask, the road, the hill, the load
    const [hx, hz] = this.atTeam(0, k.ahead + 0.5), road = this.land.roads.dist(hx, hz) < 0.4, full = this.load.length / this.holds;
    const grade = (this.floorAt(c, hx, hz) - this.y) / (k.base + k.ahead + 0.5), town = this.land.town(this.x, this.z);
    const spur = this.wind.step(dt, { press: inp.jump, push: f > 0.5 || (this.cruise > 0 && f >= 0), speed: this.speed, canter: k.pace[2] * 0.8, heavy: 1 + 0.5 * full });
    if (spur.did === "off") { if (town) { this.wind.on = false; c.say("Not among the houses: a trot will do here", 1.8); } else { sfx("whinny", { vol: 0.45 }); c.buzz?.(18); } }
    else if (spur.did === "blown") { c.say(k.team.length > 1 ? "🐎 The horses are blown: let them get their breath back" : "🐎 Your horse is blown: let it get its breath back", 2.2); c.buzz?.(40); }
    if (town) this.wind.on = false;
    const keep = this.cruise ? k.pace[this.cruise]! : 0, ask = spur.gallop && !town ? k.pace[3] : f > 0 ? Math.max(keep, inp.run ? k.pace[2] : f < 0.5 ? k.pace[0] : k.pace[0] + (k.pace[1] - k.pace[0]) * ((f - 0.5) / 0.5)) : f < 0 ? (this.speed > 0.3 ? 0 : BACKING * f) : keep;
    let want = ask * (road ? (this.shod ? 1.1 : 1) : 0.76) * (1 - (this.shod ? 0 : 0.15) * full) * clamp(1 - Math.max(0, grade) * 1.7, 0.25, 1);
    if (town) want = Math.min(want, k.pace[1]);
    // which way: what you ask; or, trotting on by themselves, along the road
    const most = (v: number) => Math.min(LOCK, Math.asin(clamp((CORNER * L) / Math.max(0.01, v * v), 0, 1)));
    let to = -r * most(this.speed);
    if (!r && this.cruise) { const p = this.along(4.4 + this.speed * 0.75), [px, pz] = this.at(0, k.base); if (p) to = clamp(wrap(Math.atan2(p[0] - px, p[1] - pz) - this.yaw) * 1.1, -most(this.speed), most(this.speed)); }
    // (trotting on and stopped by something: they step back, turning, and try again)
    if (f || r || !this.cruise) { this.rein = 0; this.tries = 0; } else if (this.rein > 0) { this.rein -= dt; want = -BACKING; to = -to * 1.6; }
    // the horse looks where it is going, eight times a second, and bends round what stands in the way
    if (this.speed > -0.1 && want > 0) {
      if ((this.feel -= dt) <= 0) {
        this.feel = 0.125; const far = clamp(this.speed * 1.7, 3.2, 13), first = this.room(c, to, far); let best = first, bend = 0;
        if (first < far) for (const q of [0.1, -0.1, 0.2, -0.2, 0.34, -0.34, 0.5, -0.5, 0.75, -0.75]) { const s = clamp(to + q, -LOCK, LOCK), d = this.room(c, s, far); if (d > best + (first < 1 ? 0.1 : 0.7)) { best = d; bend = s - to; if (d >= far) break; } }
        this.bend = bend; this.clear = best / far;
      }
      to = clamp(to + this.bend, -LOCK, LOCK);
      if (this.clear < 1) want = Math.min(want, 0.8 + (k.pace[3] - 0.8) * this.clear * 0.6);
    } else { this.bend = 0; this.clear = 1; this.feel = 0; }
    const held = this.steer;
    this.steer += clamp(to - this.steer, -1.6 * dt, 1.6 * dt) + (to - this.steer) * Math.min(1, dt * 2.5) * 0.6;
    const slow = Math.abs(want) < Math.abs(this.speed) || want * this.speed < 0; this.speed += clamp(want - this.speed, -(slow ? BRAKE : GATHER) * dt, (slow ? BRAKE : GATHER) * dt);
    const v = this.speed;
    if (Math.abs(v) > 0.001) {
      const yaw = this.yaw + (v * Math.sin(this.steer) * dt) / L, go = v * Math.cos(this.steer) * dt, x = this.x + Math.sin(yaw) * go, z = this.z + Math.cos(yaw) * go;
      const [ax, az] = this.atTeam(0, k.ahead + (v > 0 ? 0.6 : 0), x, z, yaw), cliff = v > 0 && (this.land.heightAt(ax, az) - this.y) / (k.base + k.ahead + 0.6) > 0.7;
      // (stuck fast already: anything that moves it is allowed, slowly)
      // (a team turned into something by the last bit of steering is not stuck: it keeps the turn it had, or it would work its way through a gate)
      let bad = cliff || this.blocked(c, x, z, yaw, this.steer);
      if (bad && !cliff) { const was = this.blocked(c, this.x, this.z, this.yaw, held); if (was) bad = false; else { this.steer = held; bad = this.blocked(c, x, z, yaw, held); } }
      if (bad) {
        if (Math.abs(v) > 1.5) { sfx("knock"); c.buzz?.(25); }
        this.speed = 0;
        if (this.cruise && v > 0 && !f && this.tries < 4) { this.tries++; this.rein = 0.9 + this.tries * 0.5; this.went = 0; return wrap(this.yaw - was); }
        if (this.cruise && v < 0 && this.rein > 0) { this.rein = 0; return wrap(this.yaw - was); }
        this.cruise = 0;
        if (this.lastT > this.stuckSaid) { this.stuckSaid = this.lastT + 6; c.say(cliff ? "Too steep for the horses" : v > 0 ? "They won't go that way: pull the stick down to back up" : "Something's behind you", 2.2); }
      } else { this.x = x; this.z = z; this.yaw = yaw; this.spin += go; if (go > 0 && (this.went += go) > 8) this.tries = 0; }
    }
    this.lay(c, dt);
    if ((this.creak -= Math.abs(v) * dt) < 0) { this.creak = 9 + Math.random() * 16; sfx("creak", { vol: 0.5 + full * 0.5 }); }
    return wrap(this.yaw - was);
  }
  /** let down onto the ground: its height, and how it tips over the slope */
  private lay(c: ExtraCtx, dt: number) {
    const k = this.cls, g = (p: [number, number]) => this.floorAt(c, p[0], p[1]);
    const mean = (lz: number, l: boolean) => (g(this.at(l ? 0.75 : -0.75, lz - 0.3)) + g(this.at(l ? 0.75 : -0.75, lz + 0.3))) / 2;
    const L = mean(0, true), R = mean(0, false), front = k.base ? (mean(k.base, true) + mean(k.base, false)) / 2 : (g(this.atTeam(0, k.ahead - 0.5)) + g(this.atTeam(0, k.ahead + 0.5))) / 2;
    const y = (L + R) / 2, pitch = clamp(Math.atan2(front - y, this.wheelbase), -0.6, 0.6), roll = clamp(Math.atan2(L - R, 1.5), -0.4, 0.4), q = this.settled ? Math.min(1, dt * 16) : 1;
    this.y += (y - this.y) * Math.min(1, q * 1.8); this.pitch += (pitch - this.pitch) * q; this.roll += (roll - this.roll) * q; this.settled = true;
  }
  private get frame(): Frame { return { m: mm(ry(this.yaw), mm(rx(-this.pitch), rz(this.roll))), t: [this.x, this.y, this.z] }; }
  /** the driver's place (−1), or one beside them */
  private sit(n: number) {
    const s = this.cls.seat, f = child(this.frame, BESIDE[n] ?? 0, s.foot, s.z, I), m = f.m, jog = Math.abs(this.speed) > 0.5 ? Math.sin(this.spin * 2.4) * 0.012 : 0;
    f.t[1] += jog;
    return { frame: { m: [-m[0]!, -m[1]!, -m[2]!, m[3]!, m[4]!, m[5]!, -m[6]!, -m[7]!, -m[8]!], t: f.t as [number, number, number] }, seatY: s.y - s.foot };
  }
  /** where whoever has the reins sits */
  sitting() { return this.sit(-1); }
  driverSeat(): Driver { return { ...this.sit(this.beside ?? -1), cam: { far: 5.6 + this.cls.front, up: 1.7 }, speed: this.speed, passenger: this.beside !== null } as Driver; }
  private mount(c: PlaceCtx) {
    this.driven = true; this.wind.take(); this.goal = null; this.cruise = 0; this.speed = 0; c.me.yaw = this.yaw + Math.PI; c.me.pitch = -0.12; c.sound("lift"); sfx("whinny", { vol: 0.5 });
    c.say("Stick up to walk on, all the way up to canter · Gallop to go flat out · down to stop and back up", 3); c.done?.("drive");
  }
  /** where you would stand, getting down: beside the seat, or wherever there is room round it */
  downAt(c: ExtraCtx) {
    const p = c.host.player, k = this.cls, was = { x: p.x, y: p.y, z: p.z }, up = this.driven, by = this.beside, soft = this.soft; this.driven = false; this.beside = null; this.soft = false;
    let to = was;
    for (const [lx, lz] of [[1, k.seat.z], [-1, k.seat.z], [1, 0], [-1, 0], [0, -1], [1.8, k.seat.z], [-1.8, k.seat.z], [0, -1.8]] as const) {
      const [x, z] = lx ? this.at(lx * (k.half + 0.45), lz) : this.at(0, lz * (k.back + 0.5)); to = { x, y: this.land.heightAt(x, z) + 0.02, z }; Object.assign(p, to);
      if (!p.stuck()) break;
    }
    Object.assign(p, was); this.driven = up; this.beside = by; this.soft = soft;
    return to;
  }
  letGo(c: ExtraCtx) {
    if (this.beside !== null) { Object.assign(c.host.player, this.downAt(c), { vy: 0 }); this.beside = null; this.soft = this.other; return; }
    if (!this.driven) return;
    Object.assign(c.host.player, this.downAt(c), { vy: 0 }); this.driven = false; this.cruise = 0; this.speed = 0; this.save();
  }

  // ── what you can do ──
  acts(c: PlaceCtx): PlaceAct[] {
    // (it is an upgrade too, so it can be bought from the list: deed and wagon go together)
    if (this.cls.price && c.has && this.owned !== c.has(this.cls.id)) { if (this.owned) c.gain?.(this.cls.id); else { this.owned = true; this.save(); } }
    this.shod = !!c.has?.("tyres");
    if (!this.owned) return [];
    if (!this.boxModel) { this.boxModel = (b) => c.stores.model(b); this.drawnAt = ""; }
    if (this.beside !== null) return [{ id: "wagon-down", icon: "🧍", label: "Get down", when: ["drive"], go: () => { if (Math.abs(this.speed) > 3) { c.say("Wait till it goes slower", 1.4); return; } this.letGo(c); c.sound("knock"); } }];
    if (this.driven) return [
      { id: "wagon-down", icon: "🧍", label: "Get down", when: ["drive"], go: () => { if (Math.abs(this.speed) > 2.5) { this.cruise = 0; c.say("Whoa! Pull them in first", 1.4); return; } this.letGo(c); c.sound("knock"); } },
      this.cruise ? { id: "wagon-whoa", icon: "✋", label: "Whoa", when: ["drive"], go: () => { this.cruise = 0; c.say("Whoa there", 1); } }
        : { id: "wagon-on", icon: "🐎", label: this.speed > this.cls.pace[1] + 0.6 ? "Run on" : "Trot on", when: ["drive"], go: () => { this.cruise = this.speed > this.cls.pace[1] + 0.6 ? 2 : 1; c.say(this.along(6) ? "They'll follow the road. Steer when you like" : "They'll keep going. Steer when you like", 2); } },
    ];
    const p = c.me, k = this.cls, s = Math.sin(this.yaw), q = Math.cos(this.yaw), dx = p.x - this.x, dz = p.z - this.z, lx = dx * q - dz * s, lz = dx * s + dz * q;
    const off = Math.hypot(Math.max(0, Math.abs(lx) - k.half), Math.max(0, lz - (k.base + k.ahead + 1), -k.back - lz));
    if (off > 1.3 || Math.abs(p.footY - this.y) > 1.4) return [];
    if (this.other) { // (somebody has the reins: room beside them?)
      const n = BESIDE.findIndex((_, i) => ![...this.riders.values()].includes(i)); if (n < 0 || Math.abs(this.speed) > 3) return [];
      return [{ id: "wagon-along", icon: "🪑", label: "Ride along", go: () => { this.beside = n; c.me.yaw = this.yaw + Math.PI; c.me.pitch = -0.12; c.sound("lift"); c.say("Up you get. Look about as you like", 2); } }];
    }
    const drive: PlaceAct = { id: "wagon-drive", icon: "🐎", label: `Drive the ${k.id}`, go: () => this.mount(c) }, cargo = loadActs(c, this, "wagon", k.name.toLowerCase());
    // (a job's crates lying round it are handed up one after another)
    const lying = c.stores.boxes.filter((b) => b.tag && b !== c.stores.carried && Math.hypot(b.x - this.x, b.z - this.z) < 14 && Math.abs(b.y - this.y) < 2.2);
    if (lying.length > 1 && this.load.length < this.holds && !this.taking) return [{ id: "wagon-all", icon: "📦", label: `Load the ${Math.min(lying.length, this.holds - this.load.length)} crates`, go: () => { this.taking = { from: lying, t: 0, c }; } }, drive];
    return lz < 0.2 && cargo.length ? [...cargo, drive] : [drive, ...cargo]; // (at the tail it is the load you came for)
  }

  // ── every frame ──
  update(dt: number, t: number, c: ExtraCtx) {
    this.lastT = t;
    if (this.bumped) { this.bumped = false; const g = this.goal; this.letGo(c); this.goal = g; }
    if (!this.followed) this.follow(dt);
    this.followed = false; const other = this.other;
    const p = c.host.player, off = Math.hypot(this.x - p.x, this.z - p.z);
    if (this.soft && !other && this.beside === null && !this.under(p)) this.soft = false;
    if (!this.owned || off > 210) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } this.settled = false; return; }
    this.takeOn(dt);
    if (!this.driven) { this.wind.rest(dt, 0); if (!other) this.speed = 0; if (!this.settled || dt === 0 || (this.goal && this.beside === null)) this.lay(c, dt); }
    // the horses: in step with it, or resting (a while of looking about, then heads down to the grass)
    this.idle = (this.driven || other) && Math.abs(this.speed) > 0.05 ? 0 : this.idle + dt;
    const near = off < 60, k = this.cls;
    this.horses.forEach((h, i) => {
      const lx = k.team[i]!.x; [h.hx, h.hz] = this.atTeam(lx, k.ahead); h.hyaw = this.yaw + (k.base ? this.steer : 0);
      const g = this.floorAt(c, h.hx, h.hz); h.hy = !h.rig || Math.abs(g - h.hy) > 1 ? g : h.hy + (g - h.hy) * Math.min(1, dt * 14);
      h.state = this.idle < 0.05 ? "walk" : !this.driven && !other && Math.floor((this.idle + i * 7) / 13) % 3 === 1 ? "graze" : "look";
      if (!near && !this.driven && !other && h.rig) return;
      moveBeast(h, h.hx, h.hy, h.hz, h.hyaw, t, Math.min(dt, 0.1), { ground: near ? (x, z) => this.floorAt(c, x, z) : undefined, watch: !this.driven && !other && off < 6 ? p : null });
      h.rig?.feet.forEach((o, j) => { if (h.down[j] === false && !o.swing && (this.driven || (other && off < 40))) { const wet = o.y + h.hy < this.land.waterY - 0.05; sfx(wet ? "splash" : "hoof", { vol: (wet ? 0.25 : 0.55) / Math.sqrt(this.horses.length) * (this.speed > 5 ? 1.2 : 0.8) }); } h.down[j] = !o.swing; });
    });
    this.sight.look(c.host);
    if (!this.sight.sees(this.x, this.y + 1, this.z, 9)) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } this.drawnAt = ""; return; }
    this.draw(t, off, near);
  }
  private readonly sight = new Sight();
  /** crates being handed up: one every third of a second, as long as you stay by */
  private taking: { from: Box[]; t: number; c: PlaceCtx } | null = null;
  private takeOn(dt: number) {
    const k = this.taking; if (!k) return;
    if (this.driven || Math.hypot(k.c.me.x - this.x, k.c.me.z - this.z) > 12) { this.taking = null; this.save(); return; }
    if ((k.t -= dt) > 0) return;
    const b = k.from.shift(); k.t = 0.32;
    if (b && this.load.length < this.holds) { if (k.c.stores.boxes.includes(b)) { k.c.stores.remove(b); this.load.push(b); k.c.sound("knock"); } return; }
    this.taking = null; this.save(); k.c.say(`On the ${this.cls.name.toLowerCase()}: ${this.load.length} of ${this.holds}`, 1.8);
  }
  private emit(part: Float32Array, f: Frame) { this.need(part.length); this.n = put(this.buf, this.n, part, f, false, 41); }
  private need(n: number) { if (this.n + n > this.buf.length) { const b = new Float32Array((this.n + n) * 1.4 + 9000 | 0); b.set(this.buf.subarray(0, this.n)); this.buf = b; } }
  private draw(t: number, off: number, near: boolean) {
    // (far off and standing still it is not made again)
    const key = near || this.other ? "" : `${this.x.toFixed(2)},${this.z.toFixed(2)},${this.load.length},${off > 110}`; if (key && key === this.drawnAt) return; this.drawnAt = key;
    const k = this.cls, P = (this.parts ??= { body: seven(k.body()), pole: k.pole ? seven(k.pole()) : null, wheels: k.wheels.map((w) => seven(k.wheel(w.r))) }), f = this.frame;
    this.n = 0; this.emit(P.body, f);
    const front = k.base ? child(f, 0, 0, k.base, ry(this.steer)) : f; if (P.pole) this.emit(P.pole, front);
    k.wheels.forEach((w, i) => { for (const s of [-1, 1]) this.emit(P.wheels[i]!, child(w.turns ? front : f, s * w.x, w.r, w.turns ? 0 : w.z, rx(this.spin / w.r))); });
    for (const b of this.boxes.keys()) if (!this.load.includes(b)) this.boxes.delete(b);
    if (this.boxModel) this.load.forEach((b, i) => {
      let m = this.boxes.get(b); if (!m) this.boxes.set(b, (m = seven(this.boxModel!(b))));
      const { at, on } = k.slots[i]!, under = on === undefined ? null : this.load[on]; this.emit(m, child(f, at[0], at[1] + (under ? BOX_SIZE[under.kind].h : 0), at[2], I));
    });
    for (const h of this.horses) { this.need(BEAST_ROOM); this.n = drawBeast(this.buf, this.n, h, standing(h.hx, h.hy, h.hz, h.hyaw), t, { lo: off > 26, flat: !near }); }
    if (this.driven || this.other) this.reinsMesh(f);
    this.mesh = this.buf.subarray(0, this.n); this.v++;
  }
  /** the reins, from your hands over the horses' backs to their bits */
  private reinsMesh(f: Frame) {
    const s = this.cls.seat, T = new Tris(), b = this.land.bit;
    const line = (p: readonly number[], q: readonly number[]) => {
      const d = [q[0]! - p[0]!, q[1]! - p[1]!, q[2]! - p[2]!], L = Math.hypot(...d) || 1, a: [number, number, number] = [d[0]! / L, d[1]! / L, d[2]! / L], h = Math.hypot(a[0], a[2]) || 1, u: [number, number, number] = [a[2] / h, 0, -a[0] / h];
      T.obox([(p[0]! + q[0]!) / 2, (p[1]! + q[1]!) / 2, (p[2]! + q[2]!) / 2], a, u, [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], [L / 2, 0.011, 0.007], REIN);
    };
    for (const e of [-1, 1]) for (const h of this.horses) {
      const hand = child(f, e * 0.1, s.y + 0.36, s.z + 0.34, I).t, o = standing(h.hx, h.hy, h.hz, h.hyaw), pad = child(o, e * 0.16, 1.36, 0.42, I).t, bit = child(o, e * b[0], b[1], b[2], I).t;
      line(hand, pad); line(pad, bit);
    }
    const m = seven(T.a); this.need(m.length); this.buf.set(m, this.n); this.n += m.length;
  }
}
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
