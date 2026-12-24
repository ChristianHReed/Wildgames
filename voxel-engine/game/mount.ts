/**
 * The saddle horse: one you ride, where a wagon (wagon.ts) is one you drive. The move stick is the reins: a little up
 * for a walk, more for a trot, all the way for a canter; the Gallop button spurs it on flat out for as long as its wind
 * lasts (breath.ts); down to pull up and step back; to the sides to turn, wider the
 * faster you go. It goes round what is in its way, fords what is not too deep, and will not climb a cliff.
 *
 * Your other hand is free, so you can shoot, strike and thrust from the saddle (game.ts, arms.ts): the stick rides, the
 * other thumb aims, and you turn in the saddle to wherever you look, right round behind you. It stays where you leave
 * it, grazing; a whistle fetches it.
 *
 * Playing together (farm/online.ts), everyone has a horse of their own: the others' are drawn where their riders have
 * them, each with another coat, and yours comes with you when you join a friend.
 *
 * Its own frame is the beasts': the origin on the ground under it, +z ahead.
 */
import { setting } from "./setting";
import { sfx } from "./audio";
import { TROT } from "./arms";
import { Breath } from "./breath";
import type { Driver, Extra, ExtraCtx } from "./layout";
import type { PlaceAct, PlaceCtx } from "./places";
import type { Berth, Ground } from "./wagon";
import type { Input } from "../farm/player";
import type { NetPart, NetSeat } from "../farm/scene";
import { visit } from "./saves";
import { drawBeast, moveBeast, standing, type BeastPose } from "../island/chain/beasts";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** walking, trotting, cantering and galloping (m/s); gathering speed and pulling up (m/s²); how deep it fords (m); how hard it corners (m/s²) */
const PACE = [1.9, 5, 8, 12.8] as const, GATHER = 4.2, BRAKE = 8, FORD = 0.95, CORNER = 8.5, BACKING = 1.2;
/** the saddle's height, and how far ahead of the horse's middle it is (m); half its width, and how far it reaches behind and ahead */
const SEAT = 1.36, SEAT_Z = -0.02, HALF = 0.3, BACK = 0.8, FRONT = 1.15;
/** a whistle is heard this far off (m); from further, it turns up at about that distance */
const HEARD = 45;
const ROOM = 7 * 9600;
type Horse = { x: number; y: number; z: number; yaw: number; speed: number; beast: BeastPose<string>; down: boolean[] };
/** another player's horse: where they have it (x, z, yaw, speed, ridden), and that place run on till the next word of it */
type Theirs = Horse & { goal: number[]; run: number[]; idle: number };
/** the saddle's place on a horse (the rider faces −z, the horse +z) */
function saddleOn(h: Horse): NetSeat & { saddle: { gait: number; beat: number; yaw: number } } {
  const s = Math.sin(h.yaw), c = Math.cos(h.yaw), r = h.beast.rig, v = Math.abs(h.speed);
  const gait = v < TROT ? v / TROT : v < PACE[1] ? 1 + (v - TROT) / (PACE[1] - TROT) : v < PACE[2] ? 2 + (v - PACE[1]) / (PACE[2] - PACE[1]) : 3 + clamp((v - PACE[2]) / (PACE[3] - PACE[2]), 0, 1);
  return { frame: { m: [-c, 0, s, 0, 1, 0, -s, 0, -c], t: [h.x + SEAT_Z * s, h.y + (r?.lift ?? 0), h.z + SEAT_Z * c] }, seatY: SEAT, saddle: { gait, beat: r?.cycle ?? 0, yaw: h.yaw + Math.PI } };
}

export class Mount implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true; readonly saddle = true;
  x = 0; z = 0; y = 0; yaw = 0; speed = 0;
  /** the others' horses, by their seats; yours has yet to come with you to a friend's land */
  private theirs = new Map<number, Theirs>(); private coming = visit.on;
  readonly net: NetPart = {
    id: "mount", own: true,
    tell: () => (this.placed && !this.coming ? { at: [this.x, this.z, this.yaw, this.speed, this.ridden ? 1 : 0] } : {}),
    hear: (m, from) => {
      const g = m.at; if (!Array.isArray(g) || g.length !== 5 || !g.every(Number.isFinite)) return;
      const h = this.theirs.get(from); if (h) { h.goal = g; h.run = g.slice(0, 3); return; }
      this.theirs.set(from, { goal: g, run: g.slice(0, 3), idle: 0, x: g[0], y: this.land.heightAt(g[0], g[1]), z: g[1], yaw: g[2], speed: 0, down: [], beast: { kind: "mount", state: "look", ph: from, coat: 1 + from } });
    },
    left: (seat) => { this.theirs.delete(seat); },
    seatOf: (_n, from) => { const h = this.theirs.get(from); return h ? saddleOn(h) : null; },
  };
  place() { return this.ridden ? 0 : null; }
  private ridden = false; private called = 0; private placed = false; private idle = 0; private lastT = 0; private saidT = 0; private stuckT = 0;
  private feel = 0; private bend = 0; private clear = 1;
  readonly beast: BeastPose<string> = { kind: "mount", state: "look", ph: 0.4, coat: 1 }; readonly down: boolean[] = []; private buf = new Float32Array(ROOM);
  private key: string;
  /** `home`: where it may stand to begin with, the first with room */
  constructor(town: string, private home: readonly Berth[], private land: Ground) {
    this.key = `${setting.save}island-mount-1:${town}`; Object.assign(this, home[0]);
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (s && [s.x, s.z, s.yaw].every(Number.isFinite)) { this.x = s.x; this.z = s.z; this.yaw = s.yaw; this.placed = true; } } catch { /* at home */ }
  }
  save() { if (!this.placed) return; try { localStorage.setItem(this.key, JSON.stringify({ x: this.x, z: this.z, yaw: this.yaw })); } catch { /* private mode */ } }

  // ── the ground it goes over ──
  private floorAt(c: ExtraCtx, x: number, z: number) { return c.host.world.surfaceY(x, this.land.heightAt(x, z), z); }
  private at(lx: number, lz: number, x = this.x, z = this.z, yaw = this.yaw): [number, number] { const s = Math.sin(yaw), c = Math.cos(yaw); return [x + lx * c + lz * s, z - lx * s + lz * c]; }
  private ghost = false;
  private foul(c: ExtraCtx, x: number, z: number) {
    const g = this.land.heightAt(x, z); if (g < this.land.waterY - FORD) return true;
    const w = c.host.world, e = c.host.player.extra; for (const h of [0.55, 1.2]) if (w.solid(x, g + h, z) || e?.solid(x, g + h, z)) return true;
    return false;
  }
  private blocked(c: ExtraCtx, x: number, z: number, yaw: number) {
    const was = this.ghost; this.ghost = true; let hit = false;
    for (let lz = -BACK; lz <= FRONT + 0.01 && !hit; lz += (BACK + FRONT) / 8) for (const lx of [-HALF, 0, HALF]) if (this.foul(c, ...this.at(lx, lz, x, z, yaw))) { hit = true; break; }
    this.ghost = was; return hit;
  }
  fits(c: ExtraCtx, b: Berth) { return !this.blocked(c, b.x, b.z, b.yaw); }
  /** how far (m, up to `far`) it could go, setting off `off` to the side */
  private room(c: ExtraCtx, off: number, far: number) {
    const y = this.yaw + off; this.ghost = true; let d = 0;
    for (; d < far; d += 0.5) if ([-HALF - 0.12, 0, HALF + 0.12].some((s) => this.foul(c, ...this.at(s, FRONT + d, this.x, this.z, y)))) break;
    this.ghost = false; return d;
  }
  /** brought to a place */
  bring(b: Berth) { this.x = b.x; this.z = b.z; this.yaw = b.yaw; this.speed = 0; this.called = 0; this.placed = true; this.beast.rig = undefined; this.y = this.land.heightAt(b.x, b.z); this.save(); }
  /** you walk round it */
  topAt(x: number, y: number, z: number): number | null {
    if (this.ghost || this.ridden || !this.placed) return null;
    const dx = x - this.x, dz = z - this.z; if (dx * dx + dz * dz > 4) return null;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), top = this.y + 1.35, lx = dx * c - dz * s, lz = dx * s + dz * c;
    return y > this.y - 0.4 && y < top && Math.abs(lx) < HALF && lz > -BACK && lz < 1 ? top : null;
  }

  // ── riding ──
  private wind = new Breath();
  get reins() { return this.ridden; }
  get breath() { return this.ridden ? this.wind : null; }
  /** one step on: as fast as `want`, turning at `turn` (rad/s) */
  private go(c: ExtraCtx, dt: number, want: number, turn: number) {
    if (want > 0.2) { // it looks ahead, and bends round what stands there
      if ((this.feel -= dt) <= 0) {
        this.feel = 0.1; const far = clamp(this.speed * 0.9, 1.6, 11.5), first = this.room(c, 0, far); let best = first, b = 0;
        if (first < far) for (const q of [0.15, -0.15, 0.3, -0.3, 0.5, -0.5, 0.8, -0.8]) { const d = this.room(c, q, far); if (d > best + 0.4) { best = d; b = q; if (d >= far) break; } }
        this.bend = b; this.clear = best / far;
      }
      turn += clamp(this.bend * 4, -2.4, 2.4); if (this.clear < 1) want = Math.min(want, 1 + (PACE[3] - 1) * this.clear);
    } else { this.bend = 0; this.clear = 1; this.feel = 0; }
    const slow = Math.abs(want) < Math.abs(this.speed) || want * this.speed < 0; this.speed += clamp(want - this.speed, -(slow ? BRAKE : GATHER) * dt, (slow ? BRAKE : GATHER) * dt);
    const v = this.speed, yaw = this.yaw + turn * dt, stuck = this.blocked(c, this.x, this.z, this.yaw);
    if (turn && (stuck || !this.blocked(c, this.x, this.z, yaw))) this.yaw = yaw;
    if (Math.abs(v) < 0.001) return;
    const x = this.x + Math.sin(this.yaw) * v * dt, z = this.z + Math.cos(this.yaw) * v * dt, [ax, az] = this.at(0, v > 0 ? 1 : -1, x, z), cliff = (this.land.heightAt(ax, az) - this.y) / 1 > 0.95;
    if (cliff || (!stuck && this.blocked(c, x, z, this.yaw))) {
      if (Math.abs(v) > 4) { sfx("whinny", { vol: 0.5 }); c.buzz?.(30); }
      this.speed = 0; this.stuckT += dt;
      if (this.ridden && this.lastT > this.saidT) { this.saidT = this.lastT + 5; c.say(cliff ? "Too steep for a horse" : v > 0 ? "No way through there: turn, or back up" : "Something's behind you", 1.8); }
    } else { this.x = x; this.z = z; this.stuckT = 0; }
  }
  drive(dt: number, inp: Input, c: ExtraCtx): number {
    const was = this.yaw, r = Math.abs(inp.right) < 0.12 ? 0 : clamp(inp.right, -1, 1), f = Math.abs(inp.fwd) < 0.12 ? 0 : clamp(inp.fwd, -1, 1), push = Math.hypot(f, f > 0 ? r : 0);
    // (a stick pushed right over to the side and a little up still canters: it is how far it is pushed that counts)
    const town = this.land.town(this.x, this.z), deep = this.land.heightAt(this.x, this.z) < this.land.waterY - 0.3, spur = this.wind.step(dt, { press: inp.jump, push: f > 0 && (inp.run || push >= 0.5), speed: this.speed, canter: PACE[2] });
    if (spur.did === "off") { if (town || deep) { this.wind.on = false; c.say(town ? "Not among the houses: a trot will do here" : "Not through deep water", 1.8); } else { sfx("whinny", { vol: 0.45 }); c.buzz?.(18); } }
    else if (spur.did === "blown") { c.say("🐎 Your horse is blown: let it get its breath back", 2.2); c.buzz?.(40); }
    if (town || deep) this.wind.on = false;
    let want = f > 0 ? (spur.gallop && !town && !deep ? PACE[3] : inp.run ? PACE[2] : push < 0.5 ? PACE[0] : PACE[0] + (PACE[1] - PACE[0]) * clamp((push - 0.5) / 0.4, 0, 1)) : f < -0.3 ? (this.speed > 0.4 ? 0 : -BACKING) : r && Math.abs(this.speed) > 1.5 ? this.speed * 0.8 : 0;
    const [hx, hz] = this.at(0, 1), rise = this.floorAt(c, hx, hz) - this.y; want *= clamp(1 - Math.max(0, rise) * 0.8, 0.35, 1);
    if (deep) want = Math.min(want, 2.6);
    if (town) want = Math.min(want, PACE[1] * 1.15);
    this.go(c, dt, want, -r * Math.min(2.2, CORNER / Math.max(1, Math.abs(this.speed))) * (this.speed < -0.2 ? -1 : 1));
    this.lay(c, dt);
    return wrap(this.yaw - was);
  }
  private lay(c: ExtraCtx, dt: number) { const g = (this.floorAt(c, ...this.at(0, 0.5)) + this.floorAt(c, ...this.at(0, -0.5))) / 2; this.y = !this.beast.rig || Math.abs(g - this.y) > 1.5 ? g : this.y + (g - this.y) * Math.min(1, dt * 14); }
  driverSeat(): Driver {
    const v = Math.abs(this.speed);
    return { ...saddleOn(this), cam: { far: 5 + clamp(v / PACE[2], 0, 1) * 0.8 + clamp((v - PACE[2]) / (PACE[3] - PACE[2]), 0, 1) * 0.9, up: 0.9 }, speed: this.speed } as Driver;
  }
  private mount(c: PlaceCtx) {
    this.ridden = true; this.wind.take(); this.called = 0; this.speed = 0; c.me.yaw = this.yaw + Math.PI; c.me.pitch = -0.08; c.sound("lift"); sfx("whinny", { vol: 0.5 });
    c.say("Stick up to ride, all the way for a canter; Gallop to go flat out. You can shoot and strike from here", 4); c.done?.("ride");
  }
  downAt(c: ExtraCtx) {
    const p = c.host.player, was = { x: p.x, y: p.y, z: p.z }, up = this.ridden; this.ridden = false; let to = was;
    for (const [lx, lz] of [[0.75, 0], [-0.75, 0], [0.9, -0.7], [-0.9, -0.7], [0, -1.3], [0, 1.6]] as const) { const [x, z] = this.at(lx, lz); to = { x, y: this.land.heightAt(x, z) + 0.02, z }; Object.assign(p, to); if (!p.stuck()) break; }
    Object.assign(p, was); this.ridden = up; return to;
  }
  letGo(c: ExtraCtx) { if (!this.ridden) return; Object.assign(c.host.player, this.downAt(c), { vy: 0 }); this.ridden = false; this.speed = 0; this.save(); }

  /** somewhere it could stand, about so far behind you */
  private nearby(c: ExtraCtx, far: number, step: number): Berth | null {
    const p = c.host.player;
    for (let k = 0; k < 24; k++) { const a = p.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, d = far - (k % 5) * step, q = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d, yaw: Math.atan2(-Math.sin(a), -Math.cos(a)) }; if (Math.abs(this.land.heightAt(q.x, q.z) - p.footY) < 7 && this.fits(c, q)) return q; }
    return null;
  }
  /** whistle for it: it comes at a run (null), or why it can't */
  call(c: ExtraCtx): string | null {
    const p = c.host.player; if (this.ridden) return "You're on it";
    if (c.seated || this.land.heightAt(p.x, p.z) < this.land.waterY - 0.5) return "It can't come to you here";
    if (Math.hypot(this.x - p.x, this.z - p.z) > HEARD) { // (from far off: it is suddenly not so far, behind you)
      const b = this.nearby(c, 24, 3);
      if (!b) return "It can't find a way to you here"; this.bring(b);
    }
    this.called = 14; this.stuckT = 0; sfx("whistle"); sfx("whinny", { vol: 0.6, delay: 0.7 }); return null;
  }
  acts(c: PlaceCtx): PlaceAct[] {
    if (this.ridden) return [{ id: "mount-down", icon: "🧍", label: "Get down", when: ["drive"], go: () => { if (Math.abs(this.speed) > 3.2) { c.say("Whoa! Pull up first", 1.4); return; } this.letGo(c); c.sound("knock"); } }];
    const p = c.me, s = Math.sin(this.yaw), q = Math.cos(this.yaw), dx = p.x - this.x, dz = p.z - this.z, lx = dx * q - dz * s, lz = dx * s + dz * q;
    if (Math.hypot(Math.max(0, Math.abs(lx) - HALF), Math.max(0, lz - FRONT, -BACK - lz)) > 1.6 || Math.abs(p.footY - this.y) > 1.4) return [];
    return [{ id: "mount-up", icon: "🏇", label: "Ride", go: () => this.mount(c) }];
  }

  // ── every frame ──
  update(dt: number, t: number, c: ExtraCtx) {
    this.lastT = t; const p = c.host.player;
    if (!this.placed) { const b = this.home.find((o) => this.fits(c, o)) ?? this.home[0]!; this.bring(b); }
    if (this.coming && t > 0 && !p.swimming) { this.coming = false; const b = this.nearby(c, 9, 1) ?? this.nearby(c, 20, 3); if (b) this.bring(b); }
    this.n = 0; this.own(dt, t, c); this.others(dt, t, c);
    if (this.n || this.mesh.length) { this.mesh = this.buf.subarray(0, this.n); this.v++; }
  }
  private n = 0;
  private draw(h: Horse, t: number, off: number) {
    if (this.n + ROOM > this.buf.length) { const b = new Float32Array(this.n + ROOM); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
    this.n = drawBeast(this.buf, this.n, h.beast, standing(h.x, h.y, h.z, h.yaw), t, { lo: off > 26, flat: off > 60 });
  }
  /** its hoofs, as they come down */
  private hoofs(h: Horse, off: number, vol: number) {
    h.beast.rig?.feet.forEach((o, j) => { if (h.down[j] === false && !o.swing && off < 40) { const wet = o.y + h.y < this.land.waterY - 0.05; sfx(wet ? "splash" : "hoof", { vol: (wet ? 0.25 : 0.55) * (Math.abs(h.speed) > 6 ? 1.2 : 0.85) * vol }); } h.down[j] = !o.swing; });
  }
  private others(dt: number, t: number, c: ExtraCtx) {
    const p = c.host.player;
    for (const h of this.theirs.values()) {
      const g = h.goal, r = h.run, v = g[3]!, k = Math.hypot(r[0]! - h.x, r[1]! - h.z) > 8 ? 1 : Math.min(1, dt * 10);
      r[0] = r[0]! + Math.sin(r[2]!) * v * dt; r[1] = r[1]! + Math.cos(r[2]!) * v * dt;
      h.x += (r[0]! - h.x) * k; h.z += (r[1]! - h.z) * k; h.yaw += wrap(r[2]! - h.yaw) * k; h.speed = v;
      const y = this.floorAt(c, h.x, h.z), off = Math.hypot(h.x - p.x, h.z - p.z), s = h.beast; h.y = Math.abs(y - h.y) > 1.5 ? y : h.y + (y - h.y) * Math.min(1, dt * 14);
      if (off > 190) { s.rig = undefined; continue; }
      h.idle = Math.abs(v) > 0.05 ? 0 : h.idle + dt; s.state = h.idle < 0.05 ? "walk" : !g[4] && Math.floor((h.idle + 4) / 12) % 2 ? "graze" : "look";
      moveBeast(s, h.x, h.y, h.z, h.yaw, t, Math.min(dt, 0.1), { ground: off < 60 ? (x, z) => this.floorAt(c, x, z) : undefined, watch: null });
      this.hoofs(h, off, 0.6); this.draw(h, t, off);
    }
  }
  private own(dt: number, t: number, c: ExtraCtx) {
    const p = c.host.player, h = this.beast; h.coat = 1 + (c.seat?.() ?? 0); // (the same coat on everyone's screen)
    const off = Math.hypot(this.x - p.x, this.z - p.z);
    if (off > 190) { h.rig = undefined; return; }
    if (!this.ridden) {
      this.wind.rest(dt, this.speed);
      if (this.called > 0) { // coming to your whistle
        this.called -= dt; const turn = wrap(Math.atan2(p.x - this.x, p.z - this.z) - this.yaw);
        if (off < 2.3 || this.called <= 0 || this.stuckT > 1.5) { this.called = 0; this.save(); } else this.go(c, Math.min(dt, 0.05), clamp((off - 1.6) * 1.1, 1.2, 7.5) * clamp(1.2 - Math.abs(turn) * 0.6, 0.15, 1), clamp(turn * 3, -2.2, 2.2));
      } else if (this.speed) { this.speed = 0; }
      this.lay(c, dt);
    }
    this.idle = Math.abs(this.speed) > 0.05 ? 0 : this.idle + dt;
    h.state = this.idle < 0.05 ? "walk" : !this.ridden && Math.floor((this.idle + 4) / 12) % 2 ? "graze" : "look";
    const near = off < 60; moveBeast(h, this.x, this.y, this.z, this.yaw, t, Math.min(dt, 0.1), { ground: near ? (x, z) => this.floorAt(c, x, z) : undefined, watch: !this.ridden && off < 7 ? p : null });
    this.hoofs(this, off, this.ridden ? 1 : 0.6); this.draw(this, t, off);
  }
}
