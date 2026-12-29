/**
 * First-person walker: a 0.3 m-radius, 1.7 m-tall body that collides with the voxel world, swims in deep sea water,
 * falls, jumps and steps up small ledges (porch, ground terraces, a placed half-block is too tall).
 */
import { Climb } from "./climb";
import { W0, type World } from "./world";

export type Input = { fwd: number; right: number; jump: boolean; run: boolean };

/** crouched: how tall the body is, and how much lower the eye */
const LOW = 1.25, DUCK = 0.48;
const R = 0.3, H = 1.7, EYE = 1.6, STEP = 0.36, GRAV = 22, JUMP = 7.2, WALK = 4.2, RUN = 7.5;
/** how much of your speed is left pushing through a tree's leaves */
const BRUSH = 0.5;
/** swimming: the body floats this far under the water line (the eye just above it), slower than walking */
const FLOAT = 1.32, SWIM = 2.2, SWIM_FAST = 3.4;
/** how fast the body gathers and loses speed (m/s²): on the ground, in the air (less say in where you go), swimming */
const GAIN = 26, LOSE = 34, AIR = 13, WATER = 7;
/** a jump still counts this long after walking off an edge, and when pressed this long before landing (s) */
const COYOTE = 0.1, EARLY = 0.13;
/** how far past the edge of the world you may swim (the sea runs on to the horizon) */
const SWIM_OUT = 80;
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);

/**
 * Solid things that are not in the world's grid and may move (a boat's deck and sides): solid at a point, and the
 * top of what is solid there (to stand on it exactly). The game sets it (game/deck.ts).
 */
export type Extra = { solid(x: number, y: number, z: number): boolean; top(x: number, y: number, z: number): number | null;
  /** the top as it is drawn there (a deck pitches and rolls, but is stood on as if level): where a foot goes */
  floor?(x: number, y: number, z: number): number | null };

export class Player {
  /** solid things outside the grid (boat decks), or null */
  extra: Extra | null = null;
  /** standing on something of `extra`'s (a deck), so past the edge of the world is fine */
  onExtra = false;
  x: number; y: number; z: number; vy = 0; yaw: number; pitch = 0; grounded = false;
  /** afloat in water too deep to stand in */
  swimming = false;
  /** crouched (the game says so, game/game.ts `sneakStep`), and how far down the eye is (0..1, eased) */
  low = false; lowK = 0;
  private swimT = 0;
  /** climbing by hand (farm/climb.ts), where the game has it: whether hands and feet are free for it now, and what may be held on to (false: not this) */
  climb: Climb | null = null; canClimb = false; climbs: ((x: number, y: number, z: number) => boolean) | null = null;
  /** told of a hand moved, a hold taken, a leap, a slip */
  climbed: ((what: "hand" | "hold" | "leap" | "slip") => void) | null = null;
  /** on a wall, a trunk or a cliff now */
  get climbing() { return !!this.climb?.on; }
  /** hands and feet busy keeping you up: swimming, or climbing */
  get held() { return this.swimming || this.climbing; }
  hitsAt(x: number, y: number, z: number) { return this.hits(x, y, z); }
  feetAt(x: number, y: number, z: number) { return this.feet(x, y, z); }
  /** the walking velocity (m/s, level), eased toward what the stick asks for */
  readonly vel: [number, number] = [0, 0];
  private sinceGround = 1; private wantJump = 0; private jumpWas = false;
  /** how far whatever you stand on has carried you since the character was last posed (a boat's deck: x, z, turn);
   * the game adds to it, farm/mover.ts takes it, so being carried does not look like walking */
  readonly carried: [number, number, number] = [0, 0, 0];
  /** how many steps the character has set down, for the footsteps' sound (−1: nobody is counting) */
  footfalls = -1;
  /** how far the eye still trails below the body after a step up (eased out, so ledges don't jolt the view) */
  private lag = 0;
  /**
   * The highest ledge you walk up: 36 cm, or two cells on a coarse grid. A stair of 18 cm risers turned off the
   * grid's axes fills cells that span two steps, so on the 20 cm grid neighbouring cells can differ by 40 cm.
   */
  readonly step: number;
  constructor(private w: World, private spawn: { x: number; y: number; z: number; yaw: number }) {
    this.step = Math.max(STEP, w.u * 2 + 0.02);
    this.x = spawn.x; this.y = spawn.y; this.z = spawn.z; this.yaw = spawn.yaw;
  }
  /**
   * How far below the cube top the feet stand (above it where a smoothed step is filled in): the ground is drawn as a slope where it steps (World.surfaceY),
   * while the body stands on whole cubes, so the feet and the eye are lowered to the slope (eased, so the view
   * glides down a hill instead of stepping).
   */
  sink = 0;
  /**
   * How far the deck under the feet is above (or below) where the body stands on it: a boat's deck is solid as if she
   * lay level, but she is drawn pitching and rolling, so the feet and the eye go up and down with the planks
   * (set by the game each frame, game/deck.ts; 0 on land).
   */
  heave = 0;
  /** where the feet are drawn (the body's y, lowered onto a slope, on a boat moved with her deck) */
  get footY() { return this.y - this.sink + this.heave; }
  get eye() { return [this.x, this.y + EYE - DUCK * this.lowK - this.lag - this.sink + this.heave, this.z]; }
  get dir() { const cp = Math.cos(this.pitch); return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp]; }
  /** inside something solid (after the world changed under the player)? */
  stuck() { return this.hits(this.x, this.y, this.z) || this.feet(this.x, this.y + 0.05, this.z); }
  get body() { return { x: this.x, y: this.y, z: this.z, r: R, h: this.tall }; }
  private get tall() { return this.low ? LOW : H; }
  /** crouched under something: is there room to stand up? (caught inside something either way: yes) */
  canStand() {
    if (!this.low || this.hits(this.x, this.y, this.z)) return true;
    this.low = false; const free = !this.hits(this.x, this.y, this.z); this.low = true; return free;
  }

  /** body (above step height) touching anything solid? */
  private solid(x: number, y: number, z: number) { return this.w.solid(x, y, z) || (!!this.extra && this.extra.solid(x, y, z)); }
  private hits(x: number, y: number, z: number) {
    for (const h of this.low ? [this.step + 0.04, 0.9, LOW - 0.02] : [this.step + 0.04, 0.9, 1.4, H - 0.02]) {
      if (this.solid(x, y + h, z)) return true;
      for (const [dx, dz] of DIRS) if (this.solid(x + dx * R, y + h, z + dz * R)) return true;
    }
    return false;
  }
  private feet(x: number, y: number, z: number) {
    if (this.solid(x, y, z)) return true;
    for (let i = 0; i < 8; i += 2) if (this.solid(x + DIRS[i]![0] * R * 0.7, y, z + DIRS[i]![1] * R * 0.7)) return true;
    return false;
  }
  /**
   * Where the feet rest when they are in something at height y: the top of the cell they are in, or of the
   * one above while that is solid too. Snapping to the exact top keeps the body still on the ground (moving
   * it up in small steps made it bob by up to 2 cm every frame).
   */
  private standOn(y: number): number | null {
    const u = this.w.u;
    for (let t = 0; t < 8; t++) {
      if (!this.feet(this.x, y, this.z)) return y;
      const e = this.extraTop(y);
      if (e !== null && !this.feet(this.x, e, this.z)) return e; // a deck: its exact top, not the grid's
      y = W0[1] + (Math.floor((y - W0[1]) / u + 1e-6) + 1) * u;
    }
    return null;
  }
  /** the highest top of `extra` under the feet at height y (centre and four sides) */
  private extraTop(y: number) {
    if (!this.extra) return null;
    let best: number | null = null;
    const pts = [[0, 0], ...[0, 2, 4, 6].map((i) => [DIRS[i]![0] * R * 0.7, DIRS[i]![1] * R * 0.7])];
    for (const [dx, dz] of pts) { const t = this.extra.top(this.x + dx!, y, this.z + dz!); if (t !== null && (best === null || t > best)) best = t; }
    return best;
  }
  /** walking off something no higher than a step (a stair, a hillside's terraces): down onto the next, not into the air */
  private stepDown() {
    for (let d = 0.02; d <= this.step + 0.02; d += 0.04) if (this.feet(this.x, this.y - d, this.z)) {
      const y = this.standOn(this.y - d); if (y === null || y > this.y) return false;
      this.lag = Math.max(-this.step, this.lag - (this.y - y)); this.y = y; this.vy = 0; // (the eye follows smoothly)
      return true;
    }
    return false;
  }
  /** walk one axis; climb a ledge up to `step` high when on the ground */
  private slide(nx: number, nz: number) {
    // the sea: past the edge of the world only so far
    // (only further out: off a boat's deck far out at sea you can always swim back)
    if (this.w.scene.sea && !this.onExtra) { const lim = this.w.scene.half + SWIM_OUT; if ((Math.abs(nx) > lim && Math.abs(nx) > Math.abs(this.x)) || (Math.abs(nz) > lim && Math.abs(nz) > Math.abs(this.z))) return; }
    // the edge of a section of a bigger island: the land goes on, but it is another world (island/chain/voyage.ts)
    const win = this.w.scene.window;
    if (win && !this.onExtra && !this.swimming && (nx < win.x0 + 0.6 || nx > win.x1 - 0.6 || nz < win.z0 + 0.6 || nz > win.z1 - 0.6) && this.w.scene.heightAt(nx, nz) > this.w.scene.waterY - 1.3) return;
    if (!this.hits(nx, this.y, nz)) { this.x = nx; this.z = nz; return; }
    if (this.swimming) { // swum up to a quay, a slip or a rock: climb out if its top is in reach of the hands
      const top = this.w.scene.waterY + 1.4;
      for (let y = this.y + 0.1; y <= top; y += 0.05) if (!this.hits(nx, y, nz) && !this.feet(nx, y, nz)) {
        this.lag += y - this.y; this.x = nx; this.z = nz; this.y = y; this.swimming = false; this.vy = 0; return;
      }
      return;
    }
    if (this.grounded && !this.hits(nx, this.y + this.step, nz)) {
      const y0 = this.y;
      this.x = nx; this.z = nz;
      this.y = this.standOn(this.y + 0.001) ?? this.y + this.step; // onto the ledge's top
      if (this.y > y0 + this.step) this.y = y0 + this.step;
      this.lag += this.y - y0;
    }
  }

  /** walked into something: no speed is kept up against it (so turning away from a wall is not slowed by it) */
  private blocked(x: number, z: number, dt: number) {
    if (dt < 1e-4) return;
    const gx = (this.x - x) / dt, gz = (this.z - z) / dt, V = this.vel;
    if (Math.abs(gx) < Math.abs(V[0]) * 0.5) V[0] = gx;
    if (Math.abs(gz) < Math.abs(V[1]) * 0.5) V[1] = gz;
  }

  /** in among a tree's leaves: slower going (and the camera looks through them) */
  brush = false;
  /** `vel` (m/s, level) moves the body instead of the input: riding a bike */
  update(dt: number, inp: Input, vel?: readonly [number, number]) {
    dt = Math.min(dt, 1 / 20);
    this.onExtra = !!this.extra && (this.grounded ? this.extra.solid(this.x, this.y - 0.05, this.z) : this.onExtra); // (still so in a jump off the deck)
    // in water too deep to stand in, you float with your head out and swim (no gravity, no jumping)
    if (this.climb && !vel && this.climb.step(dt, inp, this.canClimb)) {
      this.swimming = this.brush = this.onExtra = false; this.jumpWas = inp.jump; this.wantJump = 0; this.sinceGround = 1;
      this.lag *= Math.exp(-dt * 14); this.sink *= Math.exp(-dt * 10); return;
    }
    const sea = this.w.scene.sea, float = this.w.scene.waterY - FLOAT;
    this.swimming = !vel && !!sea && this.w.scene.heightAt(this.x, this.z) < float - 0.02 && this.y <= float + 0.08
      && ((!this.onExtra && this.y < float - 0.04) || !this.feet(this.x, this.y - 0.02, this.z)); // (walked in down a gentle slope: the feet are still on the bed, but the head is going under)
    this.brush = !vel && !this.swimming && [0.5, 1, 1.5].some((h) => this.w.leafy(this.x, this.y + h, this.z));
    const len = Math.hypot(inp.fwd, inp.right), sp = (this.swimming ? (inp.run ? SWIM_FAST : SWIM) : inp.run ? RUN : WALK) * (this.brush ? BRUSH : 1) / Math.max(1, len);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const V = this.vel;
    if (vel) { V[0] = vel[0]; V[1] = vel[1]; }
    else { // gather and lose speed over a few frames rather than in one, so a start, a stop and a turn have some weight
      const ax = (fx * inp.fwd + rx * inp.right) * sp - V[0], az = (fz * inp.fwd + rz * inp.right) * sp - V[1], d = Math.hypot(ax, az);
      const most = (this.swimming ? WATER : !this.grounded && this.sinceGround > COYOTE ? AIR : len > 0.05 ? GAIN : LOSE) * dt, k = d > most ? most / d : 1;
      V[0] += ax * k; V[1] += az * k;
    }
    const vx = V[0], vz = V[1], was0 = this.x, was1 = this.z;
    this.sinceGround = this.grounded ? 0 : this.sinceGround + dt;
    this.wantJump = inp.jump && !this.jumpWas ? EARLY : Math.max(0, this.wantJump - dt); this.jumpWas = inp.jump;
    if ((inp.jump || this.wantJump > 0) && (this.grounded || (this.wantJump > 0 && this.sinceGround < COYOTE && this.vy <= 0)) && !this.swimming) { this.vy = JUMP; this.grounded = false; this.wantJump = 0; this.sinceGround = 1; }
    // small sub-steps so a fast fall can't pass through a thin roof or fence rail
    const n = Math.max(1, Math.ceil((Math.max(Math.abs(vx), Math.abs(vz), Math.abs(this.vy)) * dt) / 0.05));
    const h = dt / n;
    if (this.swimming) {
      this.swimT += dt;
      for (let s = 0; s < n; s++) { this.slide(this.x + vx * h, this.z); this.slide(this.x, this.z + vz * h); }
      if (this.swimming) { // bob at the surface: a fall into the water is slowed, then you rise to float
        const want = float + 0.04 * Math.sin(this.swimT * 2.4) + (len > 0.1 ? 0.03 * Math.sin(this.swimT * 6) : 0);
        this.vy = this.vy < 0 ? this.vy * Math.exp(-dt * 9) : 0;
        this.y += this.vy * dt + (want - this.y) * Math.min(1, dt * 3);
        this.grounded = false;
      }
      this.lag = Math.min(this.step, this.lag) * Math.exp(-dt * 14);
      this.sink *= Math.exp(-dt * 10);
      if (!vel) this.blocked(was0, was1, dt);
      return;
    }
    for (let s = 0; s < n; s++) {
      this.vy = Math.max(-30, this.vy - GRAV * h);
      this.slide(this.x + vx * h, this.z);
      this.slide(this.x, this.z + vz * h);
      const ny = this.y + this.vy * h;
      if (this.vy <= 0 && this.feet(this.x, ny, this.z)) {
        const y = this.standOn(ny) ?? this.y;
        if (y > this.y) this.lag += y - this.y; // walked up onto something low: the eye follows smoothly
        this.y = y; this.vy = 0; this.grounded = true;
      } else if (this.vy > 0 && this.solid(this.x, ny + this.tall, this.z)) { this.vy = 0; }
      else if (!(this.grounded && this.vy <= 0 && this.stepDown())) { this.y = ny; if (this.vy < -0.5) this.grounded = false; }
    }
    if (!vel) this.blocked(was0, was1, dt);
    this.lag = Math.min(this.step, this.lag) * Math.exp(-dt * 14);
    const want = this.grounded && !vel && !this.onExtra ? Math.max(-this.w.u, this.y - this.w.surfaceY(this.x, this.y, this.z)) : 0; // (below 0: a filled-in step lifts the feet; a deck or a floor of the game's is flat, and not the grid's)
    this.sink += (want - this.sink) * Math.min(1, dt * 12);
    if (this.y < -10) { this.x = this.spawn.x; this.y = this.spawn.y; this.z = this.spawn.z; this.vy = 0; }
  }
}
