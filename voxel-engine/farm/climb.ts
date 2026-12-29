/**
 * Climbing by hand: any wall, building, tree trunk or cliff too steep to walk up. Push on into one and you take hold; the
 * stick then goes up, down and sideways over it, round corners, trunks and the eaves of a roof, and over the top.
 *
 * It knows nothing of what it climbs: it feels for solid cells round the body (World.solid) and holds the body off them,
 * so whatever is built or grows can be climbed without being told. What must not be (`Player.climbs`) is up to the game.
 *
 * Climbing costs breath, holding on does not, and standing gives it back. Run right out of it you lose your grip, and
 * can't take hold again till you have `READY` of it back. The ring by the character shows it (game/hud.ts `grip`).
 */
import type { Input, Player } from "./player";

type Solid = (x: number, y: number, z: number) => boolean;
/** how fast up and down, and sideways (m/s) */
const UP = 1.5, DOWN = 2.2, SIDE = 1.35;
/** a leap: how fast (m/s), for how long (s), and what share of your breath it takes */
const LEAP = 4.6, LEAP_T = 0.34, LEAP_COST = 0.14;
/** the seconds of climbing in a full breath; to get it all back, standing; the share needed to take hold again; how long after climbing it starts to come back (s) */
export const LASTS = 22, REST = 4.5, READY = 0.3; const WAIT = 0.4;
/** how far the body's middle is held off the surface, and how far off it still has hold (m) */
const OFF = 0.36, REACH = 0.95;
/** a thing must rise at least this far over your feet, within this far of you, to be climbed (less is jumped on, less steep is walked) */
const TALL = 1.3, NEAR = 1.0;
/** how long you push into it before you take hold (s) */
const PUSH = 0.28;
const RAYS = Array.from({ length: 12 }, (_, i) => [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)] as const);

export class Climb {
  /** the way out from the surface (level, length 1) */
  nx = 0; nz = 1;
  /** on the surface now */
  on = false;
  /** breath left (0..1); run out, and not yet back to `READY` */
  left = 1; blown = false;
  /** how far hands and feet have gone, for the pose (a whole number: a hand on each side has moved) */
  ph = 0;
  /** pulling up over an edge: from where, by way of what, how far through (0..1) */
  private over: { p: [number, number, number][]; t: number; secs: number; grab: boolean } | null = null;
  private push = 0; private leap = 0; private lx = 0; private ly = 0; private rest = 0; private held = true; private round = 0;
  constructor(private p: Player, private solid: Solid) {}
  /** pulling up over an edge */
  get mantling() { return this.over !== null; }
  /** which way the body faces: into the surface */
  get yaw() { return Math.atan2(this.nx, this.nz); }

  /** let go (put down elsewhere, or the game has other things for you to do) */
  drop() { this.on = false; this.over = null; this.leap = 0; this.push = 0; this.round = 0; }
  private spend(k: number) { this.left = Math.max(0, this.left - k); this.rest = WAIT; if (this.left <= 0) this.blown = true; }

  /** the way out from whatever is solid round the body at this place: away from its cells, the nearer the stronger */
  private feel(x: number, y: number, z: number): [number, number] | null {
    let ax = 0, az = 0, n = 0;
    for (const h of [0.35, 0.85, 1.35]) for (const [c, s] of RAYS) for (const d of [0.28, 0.46, 0.64, 0.82]) if (this.solid(x + c * d, y + h, z + s * d)) { const w = (1.05 - d) ** 2; ax -= c * w; az -= s * w; n++; }
    const l = Math.hypot(ax, az); return n && l > 0.05 ? [ax / l, az / l] : null;
  }
  /** how far the surface is from the body's middle, straight in: the nearest of a few heights and three lines side by side (Infinity: out of reach) */
  private gap(x: number, y: number, z: number, nx: number, nz: number, hs: readonly number[] = [0.3, 0.6, 0.95, 1.3]) {
    let best = Infinity;
    for (const h of hs) for (const s of [0, -0.13, 0.13]) for (let d = 0; d <= REACH && d < best; d += 0.05) if (this.solid(x - nx * d - nz * s, y + h, z - nz * d + nx * s)) { best = d; break; }
    return best;
  }
  /** no room for the body here? (slighter than a walker's: it is flat against the surface) */
  private inside(x: number, y: number, z: number) {
    for (const h of [0.15, 0.6, 1.1, 1.62]) { if (this.solid(x, y + h, z)) return true; for (let i = 0; i < 12; i += 3) if (this.solid(x + RAYS[i]![0] * 0.17, y + h, z + RAYS[i]![1] * 0.17)) return true; }
    return false;
  }
  /** somewhere to stand on, in over the edge: the nearest, from `lo` to `hi` over the feet */
  private ledge(x: number, y: number, z: number, lo: number, hi: number, deep = 1.05): [number, number, number] | null {
    for (let d = 0.25; d <= deep; d += 0.1) {
      const X = x - this.nx * d, Z = z - this.nz * d;
      for (let h = lo; h <= hi; h += 0.1) if (!this.p.hitsAt(X, y + h, Z) && !this.p.feetAt(X, y + h, Z)) { if (this.p.feetAt(X, y + h - 0.1, Z)) return [X, y + h, Z]; break; }
    }
    return null;
  }
  /** is what is in front too steep to walk up: does it rise to `TALL` within reach? */
  private steep(x: number, y: number, z: number, nx: number, nz: number) {
    for (let d = 0.3; d <= NEAR; d += 0.1) if (this.solid(x - nx * d, y + TALL, z - nz * d) && this.solid(x - nx * d, y + TALL - 0.35, z - nz * d)) return true;
    return false;
  }
  /** under a roof (or a deck, or in a cave): a wall inside a house is not climbed for leaning on it */
  private roofed(x: number, y: number, z: number, nx: number, nz: number) {
    for (let h = 1.9; h < 4.2; h += 0.3) if (this.solid(x + nx * 0.75, y + h, z + nz * 0.75) || this.solid(x + nx * 1.1, y + h, z + nz * 1.1)) return true;
    return false;
  }

  /**
   * Time goes by, before the walker moves. True: it is climbing, and has moved the body itself.
   * `ok`: hands and feet are free to climb.
   */
  step(dt: number, inp: Input, ok: boolean): boolean {
    const p = this.p, press = inp.jump && !this.held; this.held = inp.jump;
    if (!ok) { this.drop(); this.breathe(dt); return false; }
    if (this.over) return this.haul(dt);
    if (!this.on) { this.breathe(dt); return this.take(dt, inp); }

    // which way the stick means: up and down it; sideways as you see it (looking back over your shoulder turns it round)
    const tx = this.nz, tz = -this.nx, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), facing = tx * rx + tz * rz;
    let sx = Math.abs(inp.right) > 0.15 ? inp.right * (facing < -0.2 ? -1 : 1) : 0, sy = Math.abs(inp.fwd) > 0.15 ? inp.fwd : 0;
    const l = Math.hypot(sx, sy); if (l > 1) { sx /= l; sy /= l; }
    if (press) { // a leap the way you push; or, with no push (or down), you let go
      if (l < 0.2 || (sy < -0.4 && Math.abs(sx) < 0.4)) return this.off(1.6);
      this.leap = LEAP_T; this.lx = sx / l; this.ly = sy / l; this.spend(LEAP_COST); p.climbed?.("leap");
    }
    let vx = sx * SIDE, vy = sy > 0 ? sy * UP : sy * DOWN;
    if (this.leap > 0) { const k = this.leap / LEAP_T; this.leap -= dt; vx = this.lx * LEAP * (0.35 + 0.65 * k); vy = this.ly * LEAP * (0.35 + 0.65 * k); }
    else if (l > 0.05) this.spend((dt / LASTS) * (sy < -0.3 ? 0.5 : 1) * Math.min(1, l + 0.2));
    if (this.blown) { p.climbed?.("slip"); return this.off(0.8); }

    const x0 = p.x, y0 = p.y, z0 = p.z, n = Math.max(1, Math.ceil((Math.max(Math.abs(vx), Math.abs(vy)) * dt) / 0.05)), h = dt / n;
    for (let i = 0; i < n; i++) {
      if (vy > 0 && this.up(vy * h, dt)) return true;
      if (vy < 0) {
        if (p.feetAt(p.x, p.y + vy * h - 0.02, p.z)) return this.stand(); // (down to the ground, or onto something)
        if (!this.inside(p.x, p.y + vy * h, p.z)) p.y += vy * h; else return this.off(0.4);
      }
      if (vx || this.round) this.side((this.round || vx) * h);
      this.hug(h);
    }
    // stepped sideways over something to stand on (a bough, a sill, a roof's edge)
    if (Math.abs(vx) > 0.2 && vy <= 0.2 && p.feetAt(p.x, p.y - 0.12, p.z) && !p.hitsAt(p.x, p.y, p.z)) return this.stand();
    // nothing left to hold: over the top, or off
    if (this.gap(p.x, p.y, p.z, this.nx, this.nz) === Infinity) { const at = this.ledge(p.x, p.y, p.z, -0.6, 1.2); return at ? this.pull([at], 0.35) : this.off(0.3); }
    const went = Math.hypot(p.x - x0, p.y - y0, p.z - z0), was = Math.floor(this.ph * 2); this.ph += went * 1.05; if (Math.floor(this.ph * 2) !== was) p.climbed?.("hand");
    if (Math.abs(vx) > 0.1) { const a = this.yaw, d = a - p.yaw, turn = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(turn) < 1.9) p.yaw += turn * Math.min(1, dt * 1.6); } // (the view comes round with you)
    return true;
  }

  /** up by `d`: over the edge if the hands find one, round what is in the way. True: the frame is done */
  private up(d: number, dt: number): boolean {
    const p = this.p, { nx, nz } = this;
    const hands = this.gap(p.x, p.y, p.z, nx, nz, [1.45, 1.7]);
    if (hands === Infinity || hands > 0.72) { const at = this.ledge(p.x, p.y, p.z, 0.15, 2.0); if (at) return this.pull([[p.x, at[1] - 0.25, p.z], at], 0.3 + (at[1] - p.y) * 0.22); }
    if (!this.inside(p.x, p.y + d, p.z)) {
      if (hands !== Infinity || this.gap(p.x, p.y + d, p.z, nx, nz, [0.6, 0.95, 1.3]) !== Infinity) p.y += d; // (the end of it, and nowhere to stand: no further)
      this.round = 0; return false;
    }
    // something overhead: the eaves of a roof, a storey that juts out? Out round it, and up on it or onto its face
    for (let o = 0.15; o <= 1.3; o += 0.1) {
      const X = p.x + nx * o, Z = p.z + nz * o; if (this.inside(X, p.y + 0.3, Z) || this.inside(X, p.y + 1.0, Z)) continue;
      const at = this.ledge(X, p.y, Z, 0.8, 3.0, o + 1.0); if (at && !this.inside(X, at[1] - 0.2, Z)) return this.pull([[X, p.y + 0.5, Z], [X, at[1] - 0.2, Z], at], 0.9);
      const g = this.gap(X, p.y + 0.9, Z, nx, nz); if (g < 0.7) return this.pull([[X, p.y + 0.3, Z], [X, p.y + 0.9, Z]], 0.6, true);
      break;
    }
    // or a bough, a beam: along to the nearer end of it
    if (!this.round) for (let s = 0.25; s <= 2.2 && !this.round; s += 0.15) for (const q of [1, -1]) { // (round a trunk the surface bends away: a little nearer in the further you go)
      const c = Math.cos(s / 3) , k = Math.sin(s / 3) * 3 * q, X = p.x + nz * k - nx * (1 - c) * 3, Z = p.z - nx * k - nz * (1 - c) * 3;
      if (!this.inside(X, p.y + 0.5, Z) && !this.inside(X, p.y + 0.1, Z)) { this.round = q * SIDE; break; }
    }
    if (this.round) this.side(this.round * Math.min(dt, 0.05) * 0.5);
    return false;
  }
  /** along the surface by `d`, turning with it: round a corner (outward: it falls away; inward: another wall in the way) */
  private side(d: number) {
    const p = this.p, X = p.x + this.nz * d, Z = p.z - this.nx * d;
    if (!this.inside(X, p.y, Z)) {
      if (this.gap(X, p.y, Z, this.nx, this.nz) < Infinity) { p.x = X; p.z = Z; return; }
      const f = this.feel(X, p.y, Z); if (f) { p.x = X; p.z = Z; this.nx = f[0]; this.nz = f[1]; }
      return;
    }
    // (into a corner: hold the other wall)
    const f = this.feel(p.x, p.y, p.z); if (f) { this.nx = f[0]; this.nz = f[1]; } this.round = 0;
  }
  /** held off the surface, and turned to it, both eased */
  private hug(dt: number) {
    const p = this.p, f = this.feel(p.x, p.y, p.z);
    if (f) { const k = 1 - Math.exp(-dt * 9), x = this.nx + (f[0] - this.nx) * k, z = this.nz + (f[1] - this.nz) * k, l = Math.hypot(x, z); if (l > 0.1) { this.nx = x / l; this.nz = z / l; } }
    const g = this.gap(p.x, p.y, p.z, this.nx, this.nz); if (g === Infinity) return;
    const d = (OFF - g) * (1 - Math.exp(-dt * 12)), X = p.x + this.nx * d, Z = p.z + this.nz * d;
    if (d > 0 || !this.inside(X, p.y, Z)) { p.x = X; p.z = Z; }
  }

  /** walking (or falling, or swimming) into something too steep: hold it once you have pushed on for a moment */
  private take(dt: number, inp: Input): boolean {
    const p = this.p, l = Math.hypot(inp.fwd, inp.right); if (l < 0.35 || this.blown || p.low) { this.push = 0; return false; }
    const wx = (-Math.sin(p.yaw) * inp.fwd + Math.cos(p.yaw) * inp.right) / l, wz = (-Math.cos(p.yaw) * inp.fwd - Math.sin(p.yaw) * inp.right) / l;
    const y = p.y, ahead = this.gap(p.x, y, p.z, -wx, -wz, [0.5, 0.95, TALL]); if (ahead > 0.72) { this.push = 0; return false; }
    let f = this.feel(p.x, y, p.z);
    if (!f || -(f[0] * wx + f[1] * wz) < 0.72) f = ahead < 0.45 ? [-wx, -wz] : null; // (in among trunks, or in a corner, what is felt all round says little: go by what is right in front)
    if (!f || !this.steep(p.x, y, p.z, f[0], f[1])) { this.push = 0; return false; }
    this.push += dt * (p.grounded ? 1 : 2.5); if (this.push < PUSH) return false;
    if (this.roofed(p.x, y, p.z, f[0], f[1]) || p.climbs?.(p.x - f[0] * 0.6, y, p.z - f[1] * 0.6) === false) { this.push = 0; return false; }
    this.push = 0; [this.nx, this.nz] = f; this.on = true; this.round = 0; this.leap = 0; p.vy = 0; p.grounded = false; p.swimming = false; p.vel[0] = p.vel[1] = 0;
    if (!this.inside(p.x, p.y + 0.12, p.z)) p.y += 0.12;
    p.climbed?.("hold"); return true;
  }
  private pull(p: [number, number, number][], secs: number, grab = false) { this.over = { p: [[this.p.x, this.p.y, this.p.z], ...p], t: 0, secs, grab }; this.spend(0.02); this.blown = false; this.round = 0; this.leap = 0; return true; }
  /** over the edge, along the way found */
  private haul(dt: number): boolean {
    const o = this.over!, p = this.p; o.t = Math.min(1, o.t + dt / o.secs); this.ph += dt * 1.2;
    const u = o.t * (o.p.length - 1), i = Math.min(o.p.length - 2, Math.floor(u)), k = u - i, a = o.p[i]!, b = o.p[i + 1]!;
    p.x = a[0] + (b[0] - a[0]) * k; p.y = a[1] + (b[1] - a[1]) * k; p.z = a[2] + (b[2] - a[2]) * k; p.vy = 0;
    if (o.t >= 1) { this.over = null; if (!o.grab) return this.stand(); }
    return true;
  }
  /** on your feet again */
  private stand(): boolean { this.on = false; this.over = null; this.leap = 0; this.round = 0; this.push = -0.25; this.p.vy = 0; this.p.grounded = true; return true; }
  /** hands off: away from it a little, and down */
  private off(v: number): boolean {
    const p = this.p; for (let d = 0.3; d > 0; d -= 0.05) if (!p.hitsAt(p.x + this.nx * d, p.y, p.z + this.nz * d)) { p.x += this.nx * d; p.z += this.nz * d; break; }
    this.on = false; this.over = null; this.leap = 0; this.round = 0; this.push = -0.5; p.vel[0] = this.nx * v; p.vel[1] = this.nz * v; p.vy = 0; p.grounded = false; return true;
  }
  private breathe(dt: number) {
    if (this.rest > 0) { this.rest -= dt; return; }
    if (this.left < 1 && (this.p.grounded || this.p.swimming)) this.left = Math.min(1, this.left + dt / REST);
    if (this.left >= READY) this.blown = false;
  }
}
