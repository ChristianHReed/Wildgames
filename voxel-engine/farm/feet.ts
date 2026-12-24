/**
 * Where the feet go. A foot that is down stays where it was put, on the ground, whatever the body does above it; then it
 * lifts and swings to where the next step should land. Walking and running, the two take turns by the stride's clock;
 * standing still (after a stop, or turned on the spot) a foot left behind takes a small step back under the body.
 *
 * Turning about fast: a foot in the air heads for where it should land now, from wherever it is (`toward`), so it never
 * jumps when that changes; one that is down turns on its ball no further than an ankle goes (`TWIST`); and one that is
 * left where the new stride has no use for it, or on the other leg's side, is picked up at once and put right (`hurry`).
 *
 * Everything here is in the character's own space and size (character.ts: x right, −z ahead, y up from where the walker
 * stands). Each frame that space is moved along with the body, so a planted foot is moved back by as much.
 */
/** the ground's height at (x, z), looked for near the height `y`; null: none within a step of it */
export type Ground = (x: number, z: number, y: number) => number | null;
export type Foot = {
  /** on the ground under the ankle; the sole's height there, and how far it is lifted above it */
  x: number; y: number; z: number; lift: number;
  /** which way the toes point (+ left), how far they tip up (+) or the heel lifts (−), and how the ground slopes ahead */
  yaw: number; pitch: number; slope: number;
  /** how far into a step it is (0..1), or −1 while it is down */
  sw: number;
  /** how far into the swing's time it left the ground; how far it had to go when it did (m, and turned) */
  q0: number; way: number;
  /** a quick step out of turn, to where the stride needs it */
  hurry: boolean;
};
export type Going = {
  /** how the body moved over the ground since last frame, in the space it was in then, and how far it turned */
  dx: number; dy: number; dz: number; turn: number;
  /** its speed over the ground (m/s) and direction (a unit vector); how much of a run it is (0..1) */
  speed: number; dirX: number; dirZ: number; run: number;
  /** half the width between the feet, standing */
  stance: number;
  ground: Ground | null;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
/** an angle, the short way round */
const turned = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
/** a landing place kept on the foot's own side (`s`: 1 right, −1 left) */
const side = (x: number, s: number) => s * Math.max(0.03, s * x);
/** the ankle's height over the sole, and from under it to the heel and to the ball of the foot */
export const ANKLE = 0.075, HEEL = 0.055, BALL = 0.105;
const TOE_OUT = 0.09;
/** the most a foot is turned from straight ahead of the hips (rad); how far one that is down may be from where the stride
 * would have it (m) and how far over on the other leg's side; how long a quick step takes (s) */
const TWIST = 0.55, ASTRAY = 0.2, OVER = 0.05, QUICK = 0.14;

export class Feet {
  /** right, left */
  readonly f: [Foot, Foot];
  /** the stride's clock (0..1; the right foot lands at 0) and length (m, both steps) */
  ph = 0; stride = 1.4;
  /** the share of a stride each foot is down, and how far it travels under the body in that time, halved */
  duty = 0.62; half = 0.3;
  /** 0 standing .. 1 on the move, eased */
  going = 0;
  /** how many times a foot has been set down on the move */
  falls = 0;
  constructor() {
    const foot = (s: number): Foot => ({ x: 0.12 * s, y: 0, z: 0, lift: 0, yaw: -TOE_OUT * s, pitch: 0, slope: 0, sw: -1, q0: 0, way: 0, hurry: false });
    this.f = [foot(1), foot(-1)];
  }
  /** both feet put under the body (it was in the air, in a seat, somewhere else) */
  reset(stance: number) {
    this.going = 0;
    this.f.forEach((f, i) => { const s = i ? -1 : 1; f.x = stance * s; f.z = i ? -0.05 : 0.05; f.y = 0; f.lift = 0; f.yaw = -TOE_OUT * s; f.pitch = 0; f.sw = -1; f.hurry = false; });
  }

  step(dt: number, g: Going) {
    const c = Math.cos(g.turn), sn = Math.sin(g.turn);
    /** a point that stays put on the ground, in the body's space after it moved */
    const back = (x: number, z: number): [number, number] => { x -= g.dx; z -= g.dz; return [x * c - z * sn, x * sn + z * c]; };
    for (const f of this.f) { [f.x, f.z] = back(f.x, f.z); f.y -= g.dy; f.yaw -= g.turn; }

    const moving = g.speed > 0.3, rested = this.going < 0.2;
    this.going = lerp(this.going, moving ? clamp(g.speed / 0.7, 0.3, 1) : 0, 1 - Math.exp(-dt * 12));
    const m = this.going, jog = clamp((g.speed - 1.8) / 1.6, 0, 1);
    // the stride grows with speed and the share of it a foot is down shrinks: a walk becomes a jog (for a moment both
    // feet are off the ground), and a run
    const want = clamp(0.45 + 0.52 * g.speed, 0.8, lerp(2.4, 3.5, g.run));
    if (moving) this.stride = lerp(this.stride, want, 1 - Math.exp(-dt * (rested ? 60 : 7)));
    const D = this.stride, duty = this.duty = Math.min(lerp(0.62, 0.38, jog), lerp(0.78, 0.88, g.run) / D);
    this.half = (duty * D) / 2;
    if (moving && rested) { // set off with the foot that is further behind
      const behind = (f: Foot) => -(f.x * g.dirX + f.z * g.dirZ);
      this.ph = behind(this.f[0]) >= behind(this.f[1]) ? duty : (duty + 0.5) % 1;
    } else if (moving) this.ph = (this.ph + (dt * g.speed) / D) % 1;

    for (let i = 0; i < 2; i++) {
      const f = this.f[i]!, o = this.f[1 - i]!, s = i ? -1 : 1, u = (this.ph + i * 0.5) % 1, homeX = s * g.stance * (1 - 0.35 * jog * m), homeYaw = -TOE_OUT * s;
      f.yaw = homeYaw + clamp(turned(f.yaw - homeYaw), -TWIST, TWIST);
      const far = Math.hypot(f.x - homeX, f.z), most = this.half + 0.3;
      if (moving && u >= duty) this.swing(f, (u - duty) / (1 - duty), g, D, homeX, homeYaw, s, dt);
      else if (moving) {
        const p = u / duty;
        /** where a foot that is down should be at `q` of its time on the ground */
        const due = (q: number): [number, number] => [side(homeX + g.dirX * this.half * (1 - 2 * q), s), g.dirZ * this.half * (1 - 2 * q)];
        if (f.sw >= 0 && !f.hurry) { // coming down: where it should be, or else there with a quick step
          const [x, z] = due(0);
          if (f.sw > 0.6 && Math.hypot(f.x - x, f.z - z) < 0.16) { this.falls++; f.sw = -1; f.lift = 0; }
          else { f.hurry = true; f.sw = 0; }
        }
        if (f.sw < 0) {
          const [x, z] = due(p);
          if (p < 0.85 && (Math.hypot(f.x - x, f.z - z) > ASTRAY + 0.12 * jog || -s * f.x > OVER) && (!o.hurry || jog > 0.5 || far > most)) { this.lift(f, 0); f.hurry = true; }
        }
        if (f.hurry) {
          const k = Math.min(1, f.sw + dt / QUICK), [x, z] = due(Math.min(1, p + ((1 - k) * QUICK * g.speed) / D / duty));
          this.toward(f, k, x, z, homeYaw, g.speed, dt); this.raise(f, (0.04 + 0.05 * jog) * Math.sin(Math.PI * k), dt);
          if (k >= 1) { this.falls++; f.sw = -1; f.lift = 0; f.hurry = false; }
        }
        // the heel comes down first, the foot goes flat, then the heel lifts off a bent toe
        this.tip(f, f.sw < 0 ? this.strike(g.speed, jog) * Math.max(0, 1 - p / 0.2) - this.off(g.speed, jog) * ease(clamp((p - 0.5) / 0.5, 0, 1)) : 0, dt);
      } else {
        this.tip(f, 0, dt); f.hurry = false;
        if (f.sw >= 0) this.settle(f, dt, 4.2, homeX, homeYaw, g.speed);
      }
      // never dragged along out of the leg's reach
      const off = Math.hypot(f.x - homeX, f.z); if (off > most) { f.x = homeX + ((f.x - homeX) * most) / off; f.z *= most / off; }
    }
    // stopped or turned on the spot: the foot furthest out of place steps back under the body, one at a time
    if (!moving && this.f[0].sw < 0 && this.f[1].sw < 0) {
      const off = this.f.map((f, i) => { const s = i ? -1 : 1; return Math.hypot(f.x - s * g.stance, f.z) / 0.1 + Math.abs(f.yaw + TOE_OUT * s) / 0.45; }), i = off[0]! >= off[1]! ? 0 : 1;
      if (off[i]! > 1) this.lift(this.f[i]!, 0);
    }
    for (const f of this.f) this.onGround(f, g.ground, dt);
  }
  /** the toes' tip as the heel lands, and the heel's lift as the foot leaves (radians) */
  private strike(v: number, jog: number) { return lerp(0.34, 0.1, jog) * clamp(v / 1.2, 0, 1); }
  private off(v: number, jog: number) { return lerp(0.7, 0.95, jog) * clamp(v / 1.4, 0, 1); }
  private lift(f: Foot, q: number) { f.q0 = Math.min(q, 0.7); f.sw = 0; f.way = 0; f.hurry = false; }
  /** on to `k` (0..1) of a step that ends at (x, z), from wherever it is now: the share of the way that is left */
  private toward(f: Foot, k: number, x: number, z: number, yaw: number, speed: number, dt: number) {
    const e = ease(clamp(f.sw, 0, 1)), share = e >= 1 ? 1 : clamp((ease(k) - e) / (1 - e), 0, 1), dx = (x - f.x) * share, dz = (z - f.z) * share, d = Math.hypot(dx, dz), most = (4 + 2.6 * speed) * dt, c = d > most ? most / d : 1;
    f.x += dx * c; f.z += dz * c; f.yaw += turned(yaw - f.yaw) * share; f.sw = k;
  }
  /** the foot's height and its tip change no faster than a foot can */
  private raise(f: Foot, h: number, dt: number) { f.lift += clamp(h - f.lift, -dt * 6, dt * 6); }
  private tip(f: Foot, a: number, dt: number) { f.pitch += clamp(a - f.pitch, -dt * 22, dt * 22); }

  /** in the air at `q` (0..1) of the swing: from where it is to where it will land, fixed on the ground */
  private swing(f: Foot, q: number, g: Going, D: number, homeX: number, homeYaw: number, s: number, dt: number) {
    if (f.sw < 0 || f.hurry) { const up = f.lift; this.lift(f, q); f.lift = up; }
    const jog = clamp((g.speed - 1.8) / 1.6, 0, 1), k = clamp((q - f.q0) / (1 - f.q0), f.sw, 1), left = (1 - q) * (1 - this.duty) * D + this.half;
    this.toward(f, k, side(homeX + g.dirX * this.half, s) + g.dirX * (left - this.half), g.dirZ * left, homeYaw, g.speed, dt);
    // up early (the toe leaves last), forward, and gently down
    this.raise(f, (0.05 + 0.05 * clamp(g.speed / 4, 0, 1) + 0.14 * jog * (0.5 + g.run * 0.5)) * Math.sin(Math.PI * Math.pow(k, 0.7)) * this.going, dt);
    const off = this.off(g.speed, jog), up = this.strike(g.speed, jog);
    this.tip(f, k < 0.55 ? lerp(-off, 0, ease(k / 0.55)) : up * ease((k - 0.55) / 0.45), dt);
  }
  /** a small step back to its place, `rate` a second */
  private settle(f: Foot, dt: number, rate: number, homeX: number, homeYaw: number, speed: number) {
    if (!f.way) f.way = Math.hypot(f.x - homeX, f.z) / 0.3 + Math.abs(f.yaw - homeYaw) + 0.01;
    const k = Math.min(1, f.sw + dt * rate);
    this.toward(f, k, homeX, 0, homeYaw, speed, dt);
    this.raise(f, (0.03 + 0.05 * clamp(f.way, 0, 1)) * Math.sin(Math.PI * k), dt);
    if (f.sw >= 1) { f.sw = -1; f.lift = 0; f.way = 0; }
  }
  /** the sole's height and tilt from the ground under it; in a step, over from one tread to the next */
  private onGround(f: Foot, ground: Ground | null, dt: number) {
    if (!ground) { f.y = 0; f.slope = 0; return; }
    const near = f.sw < 0 ? f.y : 0, at = (x: number, z: number) => ground(x, z, near), h = at(f.x, f.z); // (a foot that is down looks where it is)
    const c = Math.cos(f.yaw), sn = Math.sin(f.yaw), toe = at(f.x - sn * 0.13, f.z - c * 0.13), heel = at(f.x + sn * HEEL, f.z + c * HEEL);
    let y = h ?? toe ?? heel ?? near;
    if (f.sw >= 0 && toe !== null) y = Math.max(y, toe); // (swinging: clear of a riser before it gets there)
    const flat = toe === null || heel === null || h === null || Math.abs(toe - heel) > 0.16 || Math.abs((toe + heel) / 2 - h) > 0.05;
    const slope = flat ? 0 : Math.atan2(toe - heel, 0.13 + HEEL);
    f.slope = lerp(f.slope, slope, 1 - Math.exp(-dt * 18));
    if (f.sw >= 0) { // over a riser: up quickly, down late
      const up = y - f.y; f.y += up * (1 - Math.exp(-dt * (up > 0 ? 30 : 12)));
    } else f.y = Math.abs(y - f.y) > 0.4 ? y : f.y + clamp(y - f.y, -dt * 3, dt * 3); // (set down on the way: the last of it at once, but not in a jump)
  }
}
