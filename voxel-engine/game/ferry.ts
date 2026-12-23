/**
 * The ferry: a boat with a striped awning moored at every island's main dock, and her captain, who waits by the
 * ferry stand (island/chain/dockside.ts) and sails you to the island you choose.
 *
 * A ride is sailed, not skipped: the captain takes the tiller, she is poled off the dock, sets her sail and goes out
 * along the island's own way to the sea (`Layout.ferry.out`, known to be clear, so nothing stops her). There the
 * world is built for the island you are going to, where she sails in the same way and lands you on the dock. The
 * game (game.ts) keeps you on her bench meanwhile and takes the fare; the sea passage is the voyage's (voyage.ts).
 *
 * It is the same captain, and the same boat, at every island.
 */
import type { Scene } from "../farm/scene";
import { hex } from "../farm/farm-scene";
import { Folk, islander } from "../island/chain/folk";
import { Boat } from "./boat";
import { FERRY_HELM, FERRY_SEATS } from "./hulls";
import type { Extra, ExtraCtx, Layout } from "./layout";
import { captainTalk, CAPTAIN, type Talker, type TalkInteraction } from "./talk";

type P2 = readonly [number, number];
const LOOK = islander({ sex: "m", age: "old", outfit: 0, kit: 2, beard: 6, hairColour: 7, skin: 2 });
/** her best speed (m/s), how fast she gathers and loses way (m/s²), and how fast she turns (rad/s) */
const SPEED = 5.4, GATHER = 1.5, TURN = 0.7;
/** seconds to be poled off the dock, and to be warped in to it */
const OFF = 3, IN = 3.4;
/** how far out (m, and about as many seconds) she backs before she turns, when she lies with her bow to the land */
const BACK = 9;

const ease = (u: number) => { const k = Math.max(0, Math.min(1, u)); return k * k * (3 - 2 * k); };
const turnTo = (from: number, to: number) => { const d = to - from; return d - Math.round(d / (Math.PI * 2)) * Math.PI * 2; };

/** a smooth curve through the points, a point about every half metre */
export function course(pts: readonly P2[]): P2[] {
  const at = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))]!, out: P2[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.5));
    for (let k = 0; k < n; k++) {
      const u = k / n, q = (m: 0 | 1) => 0.5 * (2 * b[m] + (c[m] - a[m]) * u + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * u * u + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * u * u * u);
      out.push([q(0), q(1)]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

export class Ferry implements Extra, TalkInteraction {
  readonly boat: Boat;
  private folk!: Folk;
  private way!: P2[];
  private ride: { dir: 1 | -1; phase: "off" | "sail" | "in"; t: number; s: number; v: number; from: { x: number; z: number; yaw: number }; done: () => void } | null = null;
  constructor(private scene: Scene, private at: NonNullable<Layout["ferry"]>) {
    this.boat = new Boat(scene, { ...at.boat, id: "ferry", rig: "sail", paint: hex("#2f7f86"), owned: false });
    this.settle();
  }
  /** her way out, and the captain's post, where the dock is */
  private settle() {
    const at = this.at;
    this.way = course(at.out);
    const s = at.stand, c = Math.cos(s.yaw), n = Math.sin(s.yaw), post = (lx: number, lz: number): [number, number, number] => [s.x + lx * c + lz * n, s.y + 0.02, s.z - lx * n + lz * c];
    this.folk = new Folk(this.scene.heightAt, [{ look: LOOK, name: CAPTAIN, talk: captainTalk, steps: [
      { go: [post(0.45, 1.05)], act: "stand", secs: 12, face: s.yaw }, { go: [post(0.45, 1.05)], act: "talk", secs: 3, face: s.yaw + 0.5 }, { go: [post(-0.5, 1.05)], act: "stand", secs: 10, face: s.yaw - 0.3 },
    ] }]);
  }
  /** the dock has been moved, and all that is told of it in the layout: she lies there now, and he waits there */
  moved() { this.settle(); if (!this.ride) this.boat.recall(this.at.boat); }
  get mesh() { return this.folk.mesh; }
  get v() { return this.folk.v; }
  readonly snowless = true;
  get sailing() { return !!this.ride; }

  /** off to sea (`done`: out on the open water) */
  depart(done: () => void) { const b = this.boat; this.ride = { dir: 1, phase: "off", t: 0, s: 0, v: 0, from: { x: b.x, z: b.z, yaw: b.yaw }, done }; }
  /** in from the sea to her mooring (`done`: alongside) */
  arrive(done: () => void) {
    const n = this.way.length - 1, e = this.way[n]!;
    this.ride = { dir: -1, phase: "sail", t: 0, s: 0, v: SPEED, from: { x: e[0], z: e[1], yaw: this.heading(n, -1) }, done };
    this.boat.recall(this.ride.from);
  }
  /** straight to the end of the ride */
  skip() {
    const r = this.ride; if (!r) return;
    if (r.dir < 0) { this.boat.recall(this.at.boat); this.boat.set = this.boat.setGoal = 0; }
    this.finish();
  }
  private finish() { const r = this.ride; this.ride = null; this.folk.post(0, null); r?.done(); }
  /** the way she points at a point of her course (engine yaw), going out (1) or coming in (−1) */
  private heading(i: number, dir: 1 | -1) {
    const w = this.way, a = w[Math.max(0, i - 2)]!, b = w[Math.min(w.length - 1, i + 2)]!;
    return Math.atan2(-(b[1] - a[1]) * dir, (b[0] - a[0]) * dir);
  }

  update(dt: number, t: number, c: ExtraCtx) {
    const r = this.ride, b = this.boat, w = this.way;
    if (r && dt > 0) {
      r.t += dt;
      if (r.phase === "off") { // poled off abeam, then round to her course; lying the other way, she backs out to where there is room to turn
        const back = Math.abs(turnTo(r.from.yaw, this.heading(0, 1))) > Math.PI / 2 ? Math.min(Math.round((this.at.turn ?? BACK) * 2), w.length - 2) : 0, T = back ? OFF + Math.max(6, back / 2) : OFF, a = OFF / T;
        const q = Math.min(1, r.t / T), m = back ? Math.max(0, (q - a * 0.7) / (1 - a * 0.7)) : 0, u = ease(q / (back ? a : 1)), f = ease(m) * back, i = Math.min(w.length - 2, Math.floor(f)), k = f - i;
        const x = w[i]![0] + (w[i + 1]![0] - w[i]![0]) * k, z = w[i]![1] + (w[i + 1]![1] - w[i]![1]) * k;
        const yaw = r.from.yaw + turnTo(r.from.yaw, this.heading(back, 1)) * (back ? ease((m - 0.45) / 0.55) : ease((q - 0.3) / 0.7));
        b.glide(dt, t, r.from.x + (x - r.from.x) * u, r.from.z + (z - r.from.z) * u, yaw, 0.6, 0);
        if (r.t >= T) { r.phase = "sail"; r.v = 0.4; r.s = back / 2; }
      } else if (r.phase === "sail") {
        const len = (w.length - 1) * 0.5, left = len - r.s;
        const want = r.dir < 0 ? Math.min(SPEED, Math.sqrt(2 * GATHER * 0.5 * Math.max(0, left)) + 0.6) : SPEED; // (coming in, she loses way in time)
        r.v += Math.max(-GATHER * dt * 2, Math.min(GATHER * dt, want - r.v));
        r.s = Math.min(len, r.s + r.v * dt);
        const f = (r.dir > 0 ? r.s : len - r.s) * 2, i = Math.min(w.length - 2, Math.floor(f)), k = f - i, p = w[i]!, q = w[i + 1]!;
        const d = turnTo(b.yaw, this.heading(Math.round(f), r.dir));
        const set = b.set + ((r.dir > 0 || left > 14 ? 1 : 0) - b.set) * Math.min(1, dt * 1.2);
        b.glide(dt, t, p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, b.yaw + Math.max(-TURN * dt, Math.min(TURN * dt, d)), r.v, set);
        if (r.s >= len) {
          if (r.dir > 0) { this.finish(); return this.folk.update(dt, t, c); }
          r.phase = "in"; r.t = 0; r.from = { x: b.x, z: b.z, yaw: b.yaw };
        }
      } else { // warped in to the dock, whichever way round is nearer
        const m = this.at.boat, u = ease(r.t / IN), d0 = turnTo(r.from.yaw, m.yaw), d = Math.abs(d0) > Math.PI / 2 ? turnTo(r.from.yaw, m.yaw + Math.PI) : d0;
        b.glide(dt, t, r.from.x + (m.x - r.from.x) * u, r.from.z + (m.z - r.from.z) * u, r.from.yaw + d * u, 0.4 * (1 - u), Math.max(0, b.set - dt));
        if (r.t >= IN) { b.recall({ x: m.x, z: m.z, yaw: b.yaw }); b.set = b.setGoal = 0; this.finish(); }
      }
      if (this.ride) { const [x, y, z] = b.world(...FERRY_HELM); this.folk.post(0, { x: x!, y: y!, z: z!, yaw: Math.atan2(Math.cos(b.yaw), -Math.sin(b.yaw)) }); }
    }
    this.folk.update(dt, t, c);
  }

  /** your place on her bench: the frame you sit in (facing the bow, the origin on the floor under the seat), and the seat's height over it */
  seat() {
    const b = this.boat, [sx, sy, sz] = FERRY_SEATS[0]!, oy = -0.16, o = b.world(sx, oy, sz);
    const ax = (x: number, y: number, z: number) => { const p = b.world(sx + x, oy + y, sz + z); return [p[0]! - o[0]!, p[1]! - o[1]!, p[2]! - o[2]!]; };
    return { frame: { m: [...ax(0, 0, 1), ...ax(0, 1, 0), ...ax(-1, 0, 0)], t: o as [number, number, number] }, seatY: sy - oy };
  }
  /** near enough to the captain, the stand or the boat's side (or aboard her) to take the ferry */
  near(x: number, z: number) {
    const s = this.at.stand, l = this.at.land;
    const [lx, , lz] = this.boat.toLocal(x, this.boat.y, z);
    return !this.ride && ((Math.abs(lx!) < 3.8 && Math.abs(lz!) < 1.4) || Math.hypot(s.x - x, s.z - z) < 2.8 || Math.hypot(l[0] - x, l[2] - z) < 1.6);
  }

  talkerNear(x: number, z: number, reach?: number): Talker | null { return this.ride ? null : this.folk.talkerNear(x, z, reach); }
  talkerUnder(eye: readonly number[], dir: readonly number[], reach?: number): Talker | null { return this.ride ? null : this.folk.talkerUnder(eye, dir, reach); }
  listen(id: number, at: { x: number; z: number } | null) { this.folk.listen(id, at); }
}
