/**
 * Fishing: cast a line, wait for the tug, answer it on the response circle, and reel the fish in.
 *
 *  idle → cast (the rod whips forward, the bobber flies out in an arc and lands with a splash)
 *       → wait (it bobs; small nibbles make it dip; then the BITE: it plunges, the rod bends, the phone buzzes,
 *               and a response circle comes up: tap as the shrinking ring meets it)
 *       → reel (the fish fights: a response circle for each pull, more for a bigger fish; each one you hit draws
 *               it closer, a miss lets it run; three misses and it is gone)
 *       → land (it comes up out of the water on the line, flapping, and into the bag)
 *
 * The rod is a smooth model (catches.ts `RODS`: one per tier, the 10 cm plan's smooth look), drawn in segments so
 * it can bend under the pull. The water's depth under the bobber and the rod in hand pick what bites (catches.ts
 * `bite`): a better rod casts farther, reaches deeper water and its creatures, and gives a little more time.
 */
import { Tris } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { bite, catchModel, landed, seaDepth, RODS, type Rod, type Species, type Water } from "./catches";
import { mood, wait, type Sea } from "./running";
import { bobber, ring, K } from "./models";
import { buzz } from "./haptics";
import { sfx } from "./audio";
import { OPEN_SEA } from "./boat";

type V3 = [number, number, number];
type RGB = [number, number, number];
export type Grade = "perfect" | "good" | "miss";
/** what fishing needs from the page: the response circle, and words on screen */
export type FishingUI = {
  circle(o: { where: "hook" | "reel"; secs: number; done: (g: Grade) => void }): void;
  cancelCircle(): void;
  say(text: string, secs?: number): void;
  caught(s: Species, cm: number, n: number): void;
  tug(on: boolean): void;
  /** how close a spot is to a school of fish (1 in it .. 0 none near): fish bite much sooner where they are */
  fishNear?(x: number, z: number): number;
  /** the season, the hour and the weather: what bites and how soon (running.ts) */
  sea?(): Sea;
};

const SEG = 9;
const FIST: RGB = [0.87, 0.67, 0.52], KNOB: RGB = [0.2, 0.2, 0.2];

const MODELS = new Map<string, Float32Array>();
const model = (name: string, make: (t: Tris) => void) => {
  let m = MODELS.get(name);
  if (!m) {
    const t = new Tris(); make(t);
    const a = t.a, o = new Float32Array((a.length / 6) * 7);
    for (let i = 0, j = 0; i < a.length; i += 6, j += 7) { o[j] = a[i]!; o[j + 1] = a[i + 1]!; o[j + 2] = a[i + 2]!; o[j + 3] = a[i + 3]!; o[j + 4] = a[i + 4]!; o[j + 5] = a[i + 5]!; o[j + 6] = 41; }
    m = o; MODELS.set(name, m);
  }
  return m;
};
/** the butt: a grip with the fist round it, the reel under it (along +y, 0..0.3); the deep-sea rod's ends in a gimbal */
const butt = (rod: Rod) => model("rod-butt-" + rod.id, (t) => {
  const L = rod.look, R = L.reelR;
  t.tube([0, 0, 0], [0, 0.3, 0], L.r * 1.6, L.r * 1.35, 8, L.grip);
  t.ellipsoid(0.002, 0.135, 0.002, 0.034, 0.045, 0.03, 0, 8, () => FIST); // the fist
  t.tube([0, 0.2, 0.012], [0, 0.215, 0.012 + R * 0.6], 0.008, 0.008, 5, L.reel); // the reel's foot, the drum, its handle
  t.cylinder("x", 0, 0.215, 0.016 + R, R, 0.03 + R * 0.4, 12, L.reel, KNOB);
  t.tube([0.02 + R * 0.2, 0.215, 0.016 + R], [0.03 + R * 0.2, 0.215 - R * 0.9, 0.016 + R * 1.3], 0.004, 0.004, 4, L.reel);
  t.ellipsoid(0.03 + R * 0.2, 0.215 - R * 0.9, 0.016 + R * 1.3, 0.008, 0.012, 0.008, 0, 6, () => KNOB);
  t.tube([0, 0.285, 0], [0, 0.31, 0], L.r * 1.25, L.r * 1.1, 8, L.wrap);
  if (L.gimbal) t.cylinder("y", 0, -0.01, 0, L.r * 1.9, 0.03, 8, L.reel, L.reel);
});
/** one length of the blank (thinner to the tip), with a wrap and a line guide on every other; the last is the tip */
const seg = (rod: Rod, k: number) => model(`rod-${rod.id}-${k}`, (t) => {
  const L = rod.look, r0 = L.r * (1 - (k / SEG) * 0.6), r1 = L.r * (1 - ((k + 1) / SEG) * 0.6);
  t.tube([0, 0, 0], [0, L.segL, 0], r0, r1, 6, k === SEG - 1 ? L.tip : L.blank);
  if (k % 2 === 1) {
    t.tube([0, L.segL - 0.025, 0], [0, L.segL - 0.012, 0], r1 * 1.3, r1 * 1.3, 6, L.wrap);
    t.tube([0, L.segL - 0.02, r1], [0, L.segL - 0.016, r1 + 0.014], 0.0025, 0.0025, 4, L.reel);
  }
});


export class Fishing {
  state: "idle" | "cast" | "wait" | "bite" | "reel" | "land" = "idle";
  /** seconds in this state */
  private t = 0;
  private target: V3 = [0, 0, 0];
  private from: V3 = [0, 0, 0];
  bob: V3 = [0, 0, 0];
  private biteAt = 0; private nibbles: number[] = [];
  private fishOn: { s: Species; cm: number } | null = null;
  /** the rod in hand (catches.ts RODS): how far it casts, how deep it reaches, how forgiving it is */
  rod: Rod = RODS[0]!;
  private progress = 0; private misses = 0; private need = 2; private nextCircle = 0; private circling = false;
  private rings: { x: number; z: number; t: number; big: boolean }[] = [];
  private tension = 0; private jerk = 0;
  /** the rod tip last frame (world), for the line */
  private tip: V3 = [0, 0, 0];
  private landT = 0;
  /** where a landed fish is shown: in front of the eye */
  private show: V3 = [0, 0, 0];
  /** `water`: which kind of water a place is, in a land with a sea and fresh water both (layout.ts) */
  constructor(private scene: Scene, private ui: FishingUI, private water?: (x: number, z: number) => Water, private ground?: (x: number, z: number) => string | undefined) {}

  get busy() { return this.state !== "idle"; }
  /** seconds in the present state (the player character's casting arm follows it) */
  get stateT() { return this.t; }

  /** somewhere to cast to, along the look, from the eye: open water at least `deep` deep, from 4 m out to the rod's reach */
  aim(eye: number[], dir: number[], deep = 0.35): V3 | null {
    const l = Math.hypot(dir[0]!, dir[2]!) || 1, dx = dir[0]! / l, dz = dir[2]! / l, wy = this.scene.waterY, R = this.rod.reach, edge = (this.scene.reach ?? this.scene.half) + OPEN_SEA;
    for (const d of [0.8 * R, 0.92 * R, 0.68 * R, R, 0.55 * R, 0.45 * R, 4]) {
      const x = eye[0]! + dx * d, z = eye[2]! + dz * d;
      if (seaDepth(this.scene, x, z) > deep && Math.abs(x) < edge && Math.abs(z) < edge) return [x, wy, z];
    }
    return null;
  }

  /** cast toward `to`; the bobber leaves from the rod tip (or above the eye, if the rod was not in hand yet) */
  cast(to: V3, eye: number[]) {
    if (this.busy) return;
    const near = Math.hypot(this.tip[0] - eye[0]!, this.tip[1] - eye[1]!, this.tip[2] - eye[2]!) < 3;
    this.state = "cast"; this.t = 0; this.target = to; this.from = near ? [...this.tip] as V3 : [eye[0]!, eye[1]! + 0.6, eye[2]!];
    this.fishOn = null; this.progress = 0; this.misses = 0; this.tension = 0;
    buzz(8); sfx("cast", { delay: 0.15 });
  }
  /** cast from a boat under way: the line drags the bobber along behind her once it is all out (The Realm) */
  trail = false;
  private lineOut = 0;
  private drag() {
    const dx = this.target[0] - this.tip[0], dz = this.target[2] - this.tip[2], l = Math.hypot(dx, dz);
    if (l <= this.lineOut || l > 60) return;
    const x = this.tip[0] + (dx / l) * this.lineOut, z = this.tip[2] + (dz / l) * this.lineOut;
    if (seaDepth(this.scene, x, z) < 0.2) { this.stop(); this.ui.say("The line dragged ashore: cast again", 1.8); return; }
    this.target = [x, this.target[1], z];
  }
  /** bites come this much sooner (fishing from a boat with better gear: game/fleet.ts `bites`) */
  quick = 1;
  /** wind the line back in (or give up on a fish) */
  stop() {
    if (this.state === "idle") return;
    this.ui.cancelCircle(); this.ui.tug(false);
    if (this.state === "reel" || this.state === "bite") this.ui.say("It got away…", 1.6);
    if (this.state !== "cast") sfx("reel", { rate: 1.2 });
    this.state = "idle"; this.circling = false;
  }

  update(dt: number, time: number, give: (item: string, n: number) => void) {
    this.t += dt;
    const wy = this.scene.waterY;
    if (this.trail && (this.state === "wait" || this.state === "bite" || this.state === "reel")) this.drag();
    this.rings = this.rings.filter((r) => (r.t += dt) < (r.big ? 1.4 : 1.0));
    this.jerk = Math.max(0, this.jerk - dt * 3);
    if (this.state === "cast") {
      const k = Math.min(1, Math.max(0, (this.t - 0.25) / 0.7)); // after the whip, the bobber flies
      const p = this.from, q = this.target, arc = Math.hypot(q[0] - p[0], q[2] - p[2]) * 0.35;
      this.bob = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k + Math.sin(Math.PI * k) * arc, p[2] + (q[2] - p[2]) * k];
      if (k >= 1) {
        this.lineOut = Math.max(4, Math.hypot(q[0] - this.tip[0], q[2] - this.tip[2]));
        this.state = "wait"; this.t = 0; this.rings.push({ x: q[0], z: q[2], t: 0, big: false }); sfx("splash", { vol: 0.7 });
        const deep = seaDepth(this.scene, q[0], q[2]);
        this.biteAt = 2.5 + Math.random() * 4.5 - Math.min(1.5, deep * 0.5);
        const school = this.ui.fishNear?.(q[0], q[2]) ?? 1; // in a school they bite at once; far from one, slowly
        if (school > 0.25) this.biteAt *= 0.75 - 0.35 * school; else this.biteAt = this.biteAt * 2 + 6;
        const sea = this.ui.sea?.(); this.biteAt *= this.quick * (sea ? wait(sea) : 1);
        this.nibbles = [0.3, 0.55, 0.8].map((f) => f * this.biteAt + (Math.random() - 0.5) * 0.4).filter(() => Math.random() < 0.75);
        this.ui.say(school > 0.25 ? "Right in the school! Wait for the tug…" : "Few fish here… (cast where they jump)", 1.8);
      }
    } else if (this.state === "wait") {
      let dip = 0;
      for (const n of this.nibbles) { const d = this.t - n; if (d > 0 && d < 0.35) dip = Math.max(dip, Math.sin((d / 0.35) * Math.PI) * 0.05); }
      if (this.nibbles.length && this.t > this.nibbles[0]!) { this.nibbles.shift(); buzz(10); sfx("plop"); this.rings.push({ x: this.target[0], z: this.target[2], t: 0.5, big: false }); }
      this.bob = [this.target[0], wy + Math.sin(time * 2.2) * 0.012 - dip, this.target[2]];
      if (this.t > this.biteAt) { // the bite
        this.state = "bite"; this.t = 0; this.jerk = 1; this.tension = 1;
        const sea = this.ui.sea?.();
        this.fishOn = bite(seaDepth(this.scene, this.target[0], this.target[2]), this.rod, Math.random, sea && ((s) => mood(s, sea)), this.water?.(this.target[0], this.target[2]), this.ground?.(this.target[0], this.target[2]));
        this.rings.push({ x: this.target[0], z: this.target[2], t: 0, big: true });
        buzz([70, 50, 110]); this.ui.tug(true); sfx("bite");
        this.ui.circle({ where: "hook", secs: 1.25 + this.rod.ease, done: (g) => this.hooked(g) });
      }
    } else if (this.state === "bite") {
      this.bob = [this.target[0] + Math.sin(time * 23) * 0.03, wy - 0.12 - Math.sin(time * 17) * 0.03, this.target[2]];
    } else if (this.state === "reel") {
      // the fish runs back and forth under the bobber as it comes in
      const near = this.near(), p = this.progress, sway = (1 - p) * 0.9;
      const x = this.target[0] + (near[0] - this.target[0]) * p, z = this.target[2] + (near[2] - this.target[2]) * p;
      const side = Math.sin(time * 2.1) * sway, l = Math.hypot(near[0] - this.target[0], near[2] - this.target[2]) || 1;
      this.bob = [x + (-(near[2] - this.target[2]) / l) * side, wy - 0.06 - this.jerk * 0.08 + Math.sin(time * 9) * 0.02, z + ((near[0] - this.target[0]) / l) * side];
      this.tension = 0.5 + 0.35 * Math.sin(time * 5) ** 2 + this.jerk * 0.3;
      if (Math.random() < dt * 1.5) this.rings.push({ x: this.bob[0], z: this.bob[2], t: 0.3, big: false });
      if (!this.circling && this.t > this.nextCircle) {
        this.circling = true;
        const pull = this.fishOn!.s.pull;
        this.ui.circle({ where: "reel", secs: Math.max(0.7, 1.25 - pull * 0.09 + this.rod.ease), done: (g) => this.reeled(g) });
      }
    } else if (this.state === "land") {
      // up out of the water in an arc, to hang on the line in front of you
      const k = Math.min(1, this.t / 0.9), e = Math.sin((Math.PI / 2) * k), near = this.near(), h = this.show;
      this.bob = [near[0] + (h[0] - near[0]) * e, near[1] + (h[1] - near[1]) * e + Math.sin(Math.PI * k) * 0.6, near[2] + (h[2] - near[2]) * e];
      this.tension = 0.4;
      if (this.t > 1.6) {
        const { s, cm } = this.fishOn!, n = landed(s, cm);
        give(s.item, n); this.ui.caught(s, cm, n); buzz([20, 40, 20]);
        this.state = "idle"; this.landT = 0;
      }
    }
  }
  /** where the fish is drawn in to: the water a couple of metres short of the rod */
  private near(): V3 {
    const dx = this.target[0] - this.tip[0], dz = this.target[2] - this.tip[2], l = Math.hypot(dx, dz) || 1;
    return [this.tip[0] + (dx / l) * 1.8, this.scene.waterY, this.tip[2] + (dz / l) * 1.8];
  }
  private hooked(g: Grade) {
    this.ui.tug(false);
    if (this.state !== "bite") return;
    if (g === "miss") { this.ui.say("Too slow, it got away…", 1.8); this.state = "idle"; return; }
    this.ui.say(g === "perfect" ? "Perfect hook! Reel it in" : "Hooked! Reel it in", 1.6);
    buzz(g === "perfect" ? [30, 30, 30] : 25); sfx("reel");
    this.state = "reel"; this.t = 0; this.need = this.fishOn!.s.pull + 1 + (this.fishOn!.cm > 40 ? 1 : 0);
    this.progress = g === "perfect" ? 0.15 : 0; this.circling = false; this.nextCircle = 0.7;
  }
  private reeled(g: Grade) {
    this.circling = false;
    if (this.state !== "reel") return;
    this.nextCircle = this.t + 0.45 + Math.random() * 0.7;
    if (g === "miss") {
      this.misses++; this.progress = Math.max(0, this.progress - 0.18); this.jerk = 1;
      buzz([40, 30, 40]); sfx("snap");
      this.rings.push({ x: this.bob[0], z: this.bob[2], t: 0, big: true });
      const left = this.rod.slips - this.misses;
      if (left <= 0) { this.ui.say("The line went slack. It got away…", 2); this.state = "idle"; return; }
      this.ui.say(`It's pulling! ${left} more slip${left === 1 ? "" : "s"} and it's gone`, 1.4);
      return;
    }
    this.progress += (1 / this.need) * (g === "perfect" ? 1.35 : 1);
    buzz(g === "perfect" ? 30 : 18); this.jerk = 0.6; sfx("reel");
    if (this.progress >= 0.999) { this.state = "land"; this.t = 0; sfx("landed"); this.ui.say("Here it comes!", 1.2); }
  }

  /** the rod in hand (view space → world), bent by the pull; also where its tip is */
  held(eye: number[], dir: number[], bob: number, time: number): Float32Array {
    const f = dir, rl = Math.hypot(f[2]!, f[0]!) || 1, r = [-f[2]! / rl, 0, f[0]! / rl];
    const up = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!];
    const W = (p: number[]): V3 => [eye[0]! + r[0]! * p[0]! + up[0]! * p[1]! + f[0]! * p[2]!, eye[1]! + r[1]! * p[0]! + up[1]! * p[1]! + f[1]! * p[2]!, eye[2]! + r[2]! * p[0]! + up[2]! * p[1]! + f[2]! * p[2]!];
    // how far the rod is raised: back over the shoulder, then whipped forward, when casting; up and bent when a fish pulls
    let elev = 0.72, turn = -0.14;
    if (this.state === "cast") { const t = this.t; elev = t < 0.18 ? 0.72 + (t / 0.18) * 0.75 : t < 0.36 ? 1.47 - ((t - 0.18) / 0.18) * 1.25 : 0.22 + Math.min(1, (t - 0.36) / 0.6) * 0.5; }
    if (this.state === "reel" || this.state === "bite") elev = 0.95 + Math.sin(time * 7) * 0.04 * this.tension;
    if (this.state === "land") elev = 1.15;
    const bend = (this.state === "wait" ? 0.08 : 0.05) + this.tension * 0.55 + this.jerk * 0.25;
    const out: number[] = [];
    const along = (m: Float32Array, a: number[], d: number[]) => {
      // model +y along d, model z toward the view's up-ish (so the reel hangs under)
      const yx = d, zx0 = [0, 1, 0], k = zx0[0]! * yx[0]! + zx0[1]! * yx[1]! + zx0[2]! * yx[2]!;
      let zz = [zx0[0]! - yx[0]! * k, zx0[1]! - yx[1]! * k, zx0[2]! - yx[2]! * k]; const zl = Math.hypot(zz[0]!, zz[1]!, zz[2]!) || 1; zz = zz.map((v) => -v / zl);
      const xx = [yx[1]! * zz[2]! - yx[2]! * zz[1]!, yx[2]! * zz[0]! - yx[0]! * zz[2]!, yx[0]! * zz[1]! - yx[1]! * zz[0]!];
      for (let i = 0; i < m.length; i += 7) {
        const p = [0, 1, 2].map((j) => a[j]! + xx[j]! * m[i]! + yx[j]! * m[i + 1]! + zz[j]! * m[i + 2]!);
        const w = W(p); out.push(w[0], w[1], w[2], m[i + 3]!, m[i + 4]!, m[i + 5]!, 41);
      }
    };
    const dirAt = (e: number) => { const v = [Math.sin(turn) * Math.cos(e), Math.sin(e), Math.cos(turn) * Math.cos(e)]; return v; };
    let p = [0.25, -0.36 + bob, 0.42], e = elev;
    const d0 = dirAt(e);
    const rod = this.rod, SEG_L = rod.look.segL;
    along(butt(rod), [p[0]! - d0[0]! * 0.12, p[1]! - d0[1]! * 0.12, p[2]! - d0[2]! * 0.12], d0);
    p = [p[0]! + d0[0]! * 0.18, p[1]! + d0[1]! * 0.18, p[2]! + d0[2]! * 0.18];
    for (let k = 0; k < SEG; k++) {
      e -= (bend * (k + 1)) / ((SEG * (SEG + 1)) / 2) * 1.0; // the tip bends most
      const d = dirAt(e);
      along(seg(rod, k), p, d);
      p = [p[0]! + d[0]! * SEG_L, p[1]! + d[1]! * SEG_L, p[2]! + d[2]! * SEG_L];
    }
    this.tip = W(p);
    const big = this.fishOn ? Math.max(0, this.fishOn.cm / 100 - 0.4) : 0; // (a big catch hangs farther off, so it fits on screen)
    this.show = W([0.12 + big * 0.15, -0.05 - big * 0.1, 0.95 + big * 1.3]);
    return new Float32Array(out);
  }

  /** the line, the bobber (or the fish on it) and splash rings, as world meshes */
  mesh(out: number[], eye: number[], time: number) {
    if (this.state === "idle") return;
    const t = new Tris();
    const a = this.tip, b = this.bob, n = 14, dist = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const sag = this.state === "cast" ? 0 : dist * 0.06 * (1 - Math.min(1, this.tension));
    const P = (k: number): V3 => { const s = k / n; return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s - Math.sin(Math.PI * s) * sag, a[2] + (b[2] - a[2]) * s]; };
    for (let k = 0; k < n; k++) {
      const p = P(k), q = P(k + 1), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      const w = 0.0015 + 0.0011 * Math.hypot(m[0]! - eye[0]!, m[1]! - eye[1]!, m[2]! - eye[2]!); // never thinner than a pixel or so
      t.quad([p[0], p[1] - w, p[2]], [q[0], q[1] - w, q[2]], [q[0], q[1] + w, q[2]], [p[0], p[1] + w, p[2]], K.line);
      t.quad([p[0] - w, p[1], p[2] - w], [q[0] - w, q[1], q[2] - w], [q[0] + w, q[1], q[2] + w], [p[0] + w, p[1], p[2] + w], K.line);
    }
    const base = t.a.length;
    if (this.state === "land") { const m = catchModel(this.fishOn!.s, this.fishOn!.cm); for (let i = 0; i < m.length; i++) t.a.push(m[i]!); }
    else bobber(t);
    // the bobber or fish sits at the end of the line (a fish hangs head up and flaps)
    const flap = this.state === "land" ? Math.sin(time * 18) * 0.5 : 0;
    const flat = this.fishOn?.s.shape === "ray";
    for (let i = base; i < t.a.length; i += 6) {
      let x = t.a[i]!, y = t.a[i + 1]!, z = t.a[i + 2]!;
      if (this.state === "land") {
        if (flat) { const k = y; y = z; z = -k; } // (a ray hangs with its back to you)
        const L = (this.fishOn!.cm / 100) * 0.5; const ny = x - L, nx = y; x = nx * Math.cos(flap); z = nx * Math.sin(flap) + z; y = ny;
      }
      t.a[i] = x + b[0]; t.a[i + 1] = y + b[1]; t.a[i + 2] = z + b[2];
    }
    for (const r of this.rings) ring(t, r.x, this.scene.waterY + 0.01, r.z, (r.big ? 0.15 : 0.08) + r.t * (r.big ? 0.9 : 0.5), (r.big ? 0.05 : 0.03) * (1 - r.t / (r.big ? 1.4 : 1.0)));
    for (let i = 0; i < t.a.length; i += 6) out.push(t.a[i]!, t.a[i + 1]!, t.a[i + 2]!, t.a[i + 3]!, t.a[i + 4]!, t.a[i + 5]!, 41);
  }
}
