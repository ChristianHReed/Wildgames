/**
 * First-person walker: a 0.3 m-radius, 1.7 m-tall body that collides with the voxel world, swims in deep sea water,
 * falls, jumps and steps up small ledges (porch, ground terraces, a placed half-block is too tall).
 */
import { W0, type World } from "./world";

export type Input = { fwd: number; right: number; jump: boolean; run: boolean };

const R = 0.3, H = 1.7, EYE = 1.6, STEP = 0.36, GRAV = 22, JUMP = 7.2, WALK = 4.2, RUN = 7.5;
/** swimming: the body floats this far under the water line (the eye just above it), slower than walking */
const FLOAT = 1.32, SWIM = 2.2, SWIM_FAST = 3.4;
/** how far past the edge of the world you may swim (the sea runs on to the horizon) */
const SWIM_OUT = 80;
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);

/**
 * Solid things that are not in the world's grid and may move (a boat's deck and sides): solid at a point, and the
 * top of what is solid there (to stand on it exactly). The game sets it (game/deck.ts).
 */
export type Extra = { solid(x: number, y: number, z: number): boolean; top(x: number, y: number, z: number): number | null };

export class Player {
  /** solid things outside the grid (boat decks), or null */
  extra: Extra | null = null;
  /** standing on something of `extra`'s (a deck), so past the edge of the world is fine */
  onExtra = false;
  x: number; y: number; z: number; vy = 0; yaw: number; pitch = 0; grounded = false;
  /** afloat in water too deep to stand in */
  swimming = false;
  private swimT = 0;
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
  get eye() { return [this.x, this.y + EYE - this.lag - this.sink + this.heave, this.z]; }
  get dir() { const cp = Math.cos(this.pitch); return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp]; }
  /** inside something solid (after the world changed under the player)? */
  stuck() { return this.hits(this.x, this.y, this.z) || this.feet(this.x, this.y + 0.05, this.z); }
  get body() { return { x: this.x, y: this.y, z: this.z, r: R, h: H }; }

  /** body (above step height) touching anything solid? */
  private solid(x: number, y: number, z: number) { return this.w.solid(x, y, z) || (!!this.extra && this.extra.solid(x, y, z)); }
  private hits(x: number, y: number, z: number) {
    for (const h of [this.step + 0.04, 0.9, 1.4, H - 0.02]) {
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

  /** `vel` (m/s, level) moves the body instead of the input: riding a bike */
  update(dt: number, inp: Input, vel?: readonly [number, number]) {
    dt = Math.min(dt, 1 / 20);
    this.onExtra = !!this.extra && (this.grounded ? this.extra.solid(this.x, this.y - 0.05, this.z) : this.onExtra); // (still so in a jump off the deck)
    // in water too deep to stand in, you float with your head out and swim (no gravity, no jumping)
    const sea = this.w.scene.sea, float = this.w.scene.waterY - FLOAT;
    this.swimming = !vel && !!sea && this.w.scene.heightAt(this.x, this.z) < float - 0.02 && this.y <= float + 0.08 && !this.feet(this.x, this.y - 0.02, this.z);
    const len = Math.hypot(inp.fwd, inp.right), sp = (this.swimming ? (inp.run ? SWIM_FAST : SWIM) : inp.run ? RUN : WALK) / Math.max(1, len);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const vx = vel ? vel[0] : (fx * inp.fwd + rx * inp.right) * sp, vz = vel ? vel[1] : (fz * inp.fwd + rz * inp.right) * sp;
    if (inp.jump && this.grounded) { this.vy = JUMP; this.grounded = false; }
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
      } else if (this.vy > 0 && this.solid(this.x, ny + H, this.z)) { this.vy = 0; }
      else { this.y = ny; if (this.vy < -0.5) this.grounded = false; }
    }
    this.lag = Math.min(this.step, this.lag) * Math.exp(-dt * 14);
    const want = this.grounded && !vel && !this.onExtra ? Math.max(-this.w.u, this.y - this.w.surfaceY(this.x, this.y, this.z)) : 0; // (below 0: a filled-in step lifts the feet; a deck or a floor of the game's is flat, and not the grid's)
    this.sink += (want - this.sink) * Math.min(1, dt * 12);
    if (this.y < -10) { this.x = this.spawn.x; this.y = this.spawn.y; this.z = this.spawn.z; this.vy = 0; }
  }
}
