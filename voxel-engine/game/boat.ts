/**
 * The rowboat you launch from the beach: the harbour's fishing boat (island/harbour.ts `boat`, real strakes, ribs,
 * thwarts and oars) drawn as a moving mesh. It starts hauled up on the sand on three roller logs, bow to the sea.
 * Pushing it from behind rolls it down the beach (the logs turn under it) until it floats; then you climb in and
 * row with the move stick. It bobs and leans on the water, stops at the shore and the pier, and you climb out
 * onto whatever land or deck is next to it.
 *
 * Frames: the boat's own +x is its bow, y = 0 its waterline (as harbour.ts builds it). `yaw` turns it the engine's
 * way: own +x lies along (cos yaw, 0, −sin yaw) in the world.
 */
import { Tris } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import type { World } from "../farm/world";
import { boat } from "../island/harbour";
import { roller } from "./models";

type RGB = readonly [number, number, number];
const LH = 2.3, KEEL = 0.4, ROLL_R = 0.12;
/** the hull's half beam at x (harbour.ts `beam`, kept in step with it) */
const beam = (x: number) => 0.8 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / LH, 2.2)), 0.55);
/** the seat: the stern thwart, facing the bow; the eye above it */
const SEAT = { x: -1.1, eye: 1.02 };

export class Rowboat {
  x: number; z: number; y: number; yaw: number; pitch = 0; roll = 0;
  /** along the launch line while on the rollers (metres pushed) */
  pushed = 0;
  afloat = false;
  speed = 0; turn = 0;
  private start: { x: number; z: number };
  private hull: number[];
  private rollers = [-1.3, 0.1, 1.5];
  private bump = 0;
  constructor(private scene: Scene, at: { x: number; z: number; yaw: number }, colour: RGB) {
    this.x = at.x; this.z = at.z; this.yaw = at.yaw; this.start = { x: at.x, z: at.z };
    const p = boat(64, colour)[0]!, keep: number[] = [];
    for (let i = 0, k = 0; i < p.tris.length; i += 18, k++) if (!p.hid?.[k]) keep.push(...p.tris.slice(i, i + 18));
    this.hull = keep;
    this.y = 0; this.settle();
  }
  /** the bow's direction on the ground */
  get fwd() { return [Math.cos(this.yaw), -Math.sin(this.yaw)] as const; }
  private at(lx: number, lz = 0) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.z - lx * s + lz * c] as const; }
  private ground(lx: number, lz = 0) { const [x, z] = this.at(lx, lz); return this.scene.heightAt(x, z); }

  /** on the beach: sit on the rollers, nose following the ground; it floats once the water carries it */
  private settle() {
    if (this.afloat) return;
    const hb = this.ground(LH - 0.4), hs = this.ground(-LH + 0.4), hm = this.ground(0);
    const yg = Math.max((hb + hs) / 2, hm - 0.1) + KEEL + ROLL_R * 2;
    const wy = this.scene.waterY;
    if (yg <= wy) { this.afloat = true; this.y = wy; this.pitch = 0; return; }
    this.y = yg; this.pitch = Math.atan2(hb - hs, 2 * (LH - 0.4));
  }

  /** where you stand to push it: behind the stern */
  get stern() { return this.at(-LH - 0.5); }
  /** push it this far toward the sea (on the rollers); returns how far it really went */
  push(d: number) {
    if (this.afloat) return 0;
    const [fx, fz] = this.fwd;
    this.pushed += d; this.x += fx * d; this.z += fz * d;
    this.settle();
    if (this.afloat) this.speed = 0.6; // it slides off the last roller and glides out a little
    return d;
  }

  /** the boat's grip on the shore: the highest ground under its keel and sides */
  private shoal() {
    let h = -Infinity;
    for (const [lx, lz] of [[LH - 0.15, 0], [-LH + 0.15, 0], [0, 0.72], [0, -0.72], [1.2, 0.5], [1.2, -0.5], [-1.2, 0.5], [-1.2, -0.5]] as const) h = Math.max(h, this.ground(lx, lz));
    return h;
  }
  /** is anything solid (the pier's piles, the quay) in the hull's way at its waterline? */
  private blocked(w: World) {
    for (const [lx, lz] of [[LH, 0], [-LH, 0], [0, 0.8], [0, -0.8], [1.4, 0.6], [1.4, -0.6], [-1.4, 0.6], [-1.4, -0.6]] as const) {
      const [x, z] = this.at(lx, lz);
      if (w.solid(x, this.scene.waterY + 0.15, z)) return true;
    }
    return false;
  }

  /** row: `fwd` and `right` from the move stick (−1..1). Returns how much it turned (to turn the rower's view with it) */
  row(dt: number, fwd: number, right: number, w: World, t: number) {
    if (!this.afloat) return 0;
    this.speed += fwd * 1.8 * dt; this.speed *= Math.exp(-dt * 0.7); this.speed = Math.max(-1.2, Math.min(2.8, this.speed));
    const want = -right * (0.5 + 0.25 * Math.min(1, Math.abs(this.speed))); // it turns standing still too (one oar back)
    this.turn += (want - this.turn) * Math.min(1, dt * 3);
    const was = { x: this.x, z: this.z, yaw: this.yaw }, h0 = this.shoal(), lim = this.scene.waterY - KEEL + 0.02;
    this.yaw += this.turn * dt;
    const [fx, fz] = this.fwd;
    this.x += fx * this.speed * dt; this.z += fz * this.speed * dt;
    const h1 = this.shoal();
    // it may always move off a shoal, never further onto one; the pier and the quay stop it
    if ((h1 > lim && h1 > h0 - 1e-4) || this.blocked(w)) {
      Object.assign(this, was);
      if (Math.abs(this.speed) > 0.4) this.bump = 1;
      this.speed *= -0.25; this.turn *= 0.3;
    }
    const half = this.scene.half - 3; // the edge of the world
    this.x = Math.max(-half, Math.min(half, this.x)); this.z = Math.max(-half, Math.min(half, this.z));
    this.y = this.scene.waterY + 0.025 * Math.sin(t * 1.3) - 0.03;
    this.roll = 0.035 * Math.sin(t * 0.9) + this.turn * this.speed * 0.04;
    this.pitch = 0.018 * Math.sin(t * 1.1 + 1) - this.speed * 0.008;
    return this.yaw - was.yaw;
  }
  /** did it just knock into the shore (read once) */
  knocked() { const b = this.bump; this.bump = 0; return b > 0; }

  /** a point of the boat's own frame in the world (pitch and roll included) */
  world(lx: number, ly: number, lz: number) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    const x1 = lx * cp - ly * sp, y1 = lx * sp + ly * cp;
    const y2 = y1 * cr - lz * sr, z2 = y1 * sr + lz * cr;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.x + x1 * c + z2 * s, this.y + y2, this.z - x1 * s + z2 * c];
  }
  /** the rower's eye, and the yaw that looks at the bow */
  get eye() { return this.world(SEAT.x, SEAT.eye, 0); }
  get faceBow() { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return Math.atan2(-c, s); }
  /** the deepest water round it (for what bites) */
  depth() { return this.scene.waterY - this.ground(0); }

  /** the hull and (on the beach) its rollers, as 7-float vertices */
  mesh(out: number[]) {
    const h = this.hull;
    for (let i = 0; i < h.length; i += 6) { const p = this.world(h[i]!, h[i + 1]!, h[i + 2]!); out.push(p[0]!, p[1]!, p[2]!, h[i + 3]!, h[i + 4]!, h[i + 5]!, 41); }
    if (this.pushed < 9) { // the rollers: they roll at half the boat's speed and stay where the water takes the boat
      const t = new Tris(), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      for (const r0 of this.rollers) {
        const along = Math.min(r0 + this.pushed / 2, r0 + 3.5), wx = this.start.x + Math.cos(this.yaw) * along, wz = this.start.z - Math.sin(this.yaw) * along;
        const g = this.scene.heightAt(wx, wz);
        roller(t, 0, 0, 0, -(along - r0) / ROLL_R);
        const a = t.a; t.a = [];
        for (let i = 0; i < a.length; i += 6) out.push(wx + a[i]! * c + a[i + 2]! * s, g + ROLL_R + a[i + 1]!, wz - a[i]! * s + a[i + 2]! * c, a[i + 3]!, a[i + 4]!, a[i + 5]!, 41);
      }
    }
  }
  /** the water inside the hull, as a depth-only lid just over the waterline (so the sea is not drawn in the boat) */
  dry(out: number[]) {
    if (!this.afloat) return;
    const N = 14, y = 0.1, at = (k: number) => -LH + 0.1 + ((2 * LH - 0.2) * k) / N;
    for (let k = 0; k < N; k++) {
      const x0 = at(k), x1 = at(k + 1), w0 = beam(x0) * 0.86 - 0.02, w1 = beam(x1) * 0.86 - 0.02;
      const P = [this.world(x0, y, -w0), this.world(x1, y, -w1), this.world(x1, y, w1), this.world(x0, y, w0)];
      for (const q of [P[0], P[1], P[2], P[0], P[2], P[3]]) out.push(q![0]!, q![1]!, q![2]!, 0, 0, 0, 1);
    }
  }
  /** somewhere to step out: land, a pier deck or water shallow enough to wade, within reach of the side */
  landing(w: World): number[] | null {
    let best: number[] | null = null, bestY = -Infinity;
    const wy = this.scene.waterY, sea = this.scene.sea;
    for (let r = 1.3; r <= 3.4; r += 0.35) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = this.x + Math.cos(a) * r, z = this.z + Math.sin(a) * r;
      let top = this.scene.heightAt(x, z);
      for (let y = wy + 1.5; y > top; y -= 0.05) if (w.solid(x, y, z)) { top = y + 0.05; break; } // a deck over the ground
      if (top < wy - (sea ? sea.wade - 0.25 : 0.5) || top > wy + 1.6) continue;
      const score = top - r * 0.15;
      if (score > bestY) { bestY = score; best = [x, top, z]; }
    }
    return best;
  }
}
