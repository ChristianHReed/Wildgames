/**
 * First-person walker: a 0.3 m-radius, 1.7 m-tall body that collides with the voxel world,
 * falls, jumps and steps up small ledges (porch, ground terraces, a placed half-block is too tall).
 */
import type { World } from "./world";

export type Input = { fwd: number; right: number; jump: boolean; run: boolean };

const R = 0.3, H = 1.7, EYE = 1.6, STEP = 0.36, GRAV = 22, JUMP = 7.2, WALK = 4.2, RUN = 7.5;
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);

export class Player {
  x: number; y: number; z: number; vy = 0; yaw: number; pitch = 0; grounded = false;
  constructor(private w: World, private spawn: { x: number; y: number; z: number; yaw: number }) {
    this.x = spawn.x; this.y = spawn.y; this.z = spawn.z; this.yaw = spawn.yaw;
  }
  get eye() { return [this.x, this.y + EYE, this.z]; }
  get dir() { const cp = Math.cos(this.pitch); return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp]; }
  /** inside something solid (after the world changed under the player)? */
  stuck() { return this.hits(this.x, this.y, this.z) || this.feet(this.x, this.y + 0.05, this.z); }
  get body() { return { x: this.x, y: this.y, z: this.z, r: R, h: H }; }

  /** body (above step height) touching anything solid? */
  private hits(x: number, y: number, z: number) {
    for (const h of [STEP + 0.04, 0.9, 1.4, H - 0.02]) {
      if (this.w.solid(x, y + h, z)) return true;
      for (const [dx, dz] of DIRS) if (this.w.solid(x + dx * R, y + h, z + dz * R)) return true;
    }
    return false;
  }
  private feet(x: number, y: number, z: number) {
    if (this.w.solid(x, y, z)) return true;
    for (let i = 0; i < 8; i += 2) if (this.w.solid(x + DIRS[i]![0] * R * 0.7, y, z + DIRS[i]![1] * R * 0.7)) return true;
    return false;
  }
  /** walk one axis; climb a ledge up to STEP high when on the ground */
  private slide(nx: number, nz: number) {
    if (!this.hits(nx, this.y, nz)) { this.x = nx; this.z = nz; return; }
    if (this.grounded && !this.hits(nx, this.y + STEP, nz)) {
      this.x = nx; this.z = nz; this.y += STEP;
      for (let t = 0; t < STEP / 0.02 && !this.feet(this.x, this.y - 0.02, this.z); t++) this.y -= 0.02; // settle onto the ledge
    }
  }

  update(dt: number, inp: Input) {
    dt = Math.min(dt, 1 / 20);
    const len = Math.hypot(inp.fwd, inp.right), sp = (inp.run ? RUN : WALK) / Math.max(1, len);
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const vx = (fx * inp.fwd + rx * inp.right) * sp, vz = (fz * inp.fwd + rz * inp.right) * sp;
    if (inp.jump && this.grounded) { this.vy = JUMP; this.grounded = false; }
    // small sub-steps so a fast fall can't pass through a thin roof or fence rail
    const n = Math.max(1, Math.ceil((Math.max(Math.abs(vx), Math.abs(vz), Math.abs(this.vy)) * dt) / 0.05));
    const h = dt / n;
    for (let s = 0; s < n; s++) {
      this.vy = Math.max(-30, this.vy - GRAV * h);
      this.slide(this.x + vx * h, this.z);
      this.slide(this.x, this.z + vz * h);
      const ny = this.y + this.vy * h;
      if (this.vy <= 0 && this.feet(this.x, ny, this.z)) {
        let y = ny; for (let t = 0; t < 30 && this.feet(this.x, y, this.z); t++) y += 0.02;
        this.y = y; this.vy = 0; this.grounded = true;
      } else if (this.vy > 0 && this.w.solid(this.x, ny + H, this.z)) { this.vy = 0; }
      else { this.y = ny; if (this.vy < -0.5) this.grounded = false; }
    }
    if (this.y < -10) { this.x = this.spawn.x; this.y = this.spawn.y; this.z = this.spawn.z; this.vy = 0; }
  }
}
