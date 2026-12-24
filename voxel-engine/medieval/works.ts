/** Millford's and the castle's moving parts: the mill's wheel in the river, and the portcullis in the gate. */
import { Tris, type Part } from "../farm/farm-scene";
import { put } from "../game/models";
import type { Extra, ExtraCtx } from "../game/layout";
import type { PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { M, built } from "./kit";
import { GATE, portcullis } from "./masonry";

/** the level of the ground the watermill stands on: a stone footing holds it up over the bank */
export const MILL_FOOT = 1.6;
/** the stone footing under the mill's river side, and the shaft's hole (the house's own space: +z is its front, -z the river) */
export function millFooting(): Part[] {
  const t = new Tris(2, true), hx = 3.4, hz = 2.9; t.box(-hx, -4.2, -hz, hx, 0.05, hz, M.stoneB);
  for (let y = -3.6, k = 0; y < 0; y += 0.45, k++) for (let x = -hx + (k % 2) * 0.4; x < hx - 0.3; x += 0.85) t.box(x, y, -hz - 0.04, Math.min(hx, x + 0.8), y + 0.4, -hz, (k + Math.round(x)) % 3 ? M.stoneA : M.stone);
  for (const x of [-1.6, 1.6]) t.box(x - 0.25, -4.2, -hz - 1.75, x + 0.25, 1.0, -hz - 1.35, M.stoneC); // the pier that takes the axle's far end
  return built(t);
}

const FARSEE = 150;
/** the mill's wheel, turning in the river (`at`: the middle of its axle; the axle runs along `yaw`), and the sluice that stops it */
export class MillWheel implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  running = true;
  readonly net: NetPart = { id: "mill", tell: () => ({ running: this.running }), hear: (m) => { this.running = !!m.running; } };
  private a = 0; private speed = 0.7; private late = 0; private wheel: number[];
  constructor(private at: { x: number; y: number; z: number; yaw: number }) {
    const t = new Tris(2, true), R = 2.3, n = 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, b = ((k + 1) / n) * Math.PI * 2, m = (a + b) / 2, C = Math.cos(a), S = Math.sin(a);
      for (const z of [-0.46, 0.46]) { t.obox([Math.cos(m) * (R - 0.12), Math.sin(m) * (R - 0.12), z], [-Math.sin(m), Math.cos(m), 0], [Math.cos(m), Math.sin(m), 0], [0, 0, 1], [R * Math.sin(Math.PI / n) + 0.03, 0.11, 0.05], k % 2 ? M.oakB : M.oakC); if (k % 2 === 0) t.obox([C * R * 0.47, S * R * 0.47, z], [C, S, 0], [-S, C, 0], [0, 0, 1], [R * 0.45, 0.06, 0.05], M.oak); }
      t.obox([C * (R - 0.02), S * (R - 0.02), 0], [C, S, 0], [-S, C, 0], [0, 0, 1], [0.3, 0.025, 0.44], M.plank);
    }
    t.cylinder("z", 0, 0, 0.1, 0.13, 2.7, 9, M.oak); t.cylinder("z", 0, 0, 0, 0.3, 1.1, 10, M.oakC);
    this.wheel = t.a;
  }
  update(dt: number, t: number, c: ExtraCtx) {
    this.speed += ((this.running ? 0.7 : 0) - this.speed) * Math.min(1, dt * 0.8); this.a = (this.a + this.speed * dt) % (Math.PI * 2);
    const p = c.host.player, o = this.at, far = Math.hypot(p.x - o.x, p.z - o.z);
    if (far > FARSEE) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    if (this.mesh.length && (this.speed < 0.01 || Math.abs(t - this.late) < (far > 60 ? 0.1 : 0.03))) return;
    this.late = t;
    const w = this.wheel, out = new Float32Array((w.length / 6) * 7), C = Math.cos(this.a), S = Math.sin(this.a), yc = Math.cos(o.yaw), ys = Math.sin(o.yaw);
    for (let i = 0, j = 0; i < w.length; i += 6, j += 7) { const x = w[i]! * C - w[i + 1]! * S, y = w[i]! * S + w[i + 1]! * C, z = w[i + 2]!; out[j] = o.x + x * yc + z * ys; out[j + 1] = o.y + y; out[j + 2] = o.z - x * ys + z * yc; out[j + 3] = w[i + 3]!; out[j + 4] = w[i + 4]!; out[j + 5] = w[i + 5]!; out[j + 6] = 41; }
    this.mesh = out; this.v++;
  }
}

/** the castle's portcullis (`at`: the middle of the way, on the ground, facing out): up unless somebody lets it down */
export class Portcullis implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  down = false;
  readonly net: NetPart = { id: "portcullis", tell: () => ({ down: this.down }), hear: (m) => { this.down = !!m.down; } };
  private y = GATE.arch - 0.7; private drawn = NaN; private near = false; private grid = portcullis();
  constructor(private at: { x: number; y: number; z: number; yaw: number }) {}
  /** let it down, or wind it up; it stays up while anybody is under it */
  toggle(c: PlaceCtx) {
    if (!this.down && this.under(c.me.x, c.me.z, 1.1) && c.me.footY < this.at.y + 4) { c.say("Not while you're standing under it!", 2); return; }
    this.down = !this.down; c.sound("creak"); c.say(this.down ? "⛓️ Down it rattles. Nobody's getting in now" : "⛓️ Up it goes, a hand's breadth at a time", 2.2);
  }
  private under(x: number, z: number, m: number) { const o = this.at, C = Math.cos(o.yaw), S = Math.sin(o.yaw), dx = x - o.x, dz = z - o.z; return Math.abs(dx * C - dz * S) < GATE.way && Math.abs(dx * S + dz * C) < m; }
  topAt(x: number, y: number, z: number) { const lo = this.at.y + this.y, hi = lo + GATE.arch; return this.y < 1.9 && y > lo - 0.05 && y < hi && this.under(x, z, 0.12) ? hi : null; }
  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player, to = this.down ? 0.02 : GATE.arch - 0.7, near = Math.hypot(p.x - this.at.x, p.z - this.at.z) < FARSEE;
    this.y += Math.max(-dt * 2.4, Math.min(dt * 1.1, to - this.y));
    if (near === this.near && (!near || Math.abs(this.y - this.drawn) < 0.004)) return;
    this.near = near; this.drawn = this.y;
    const out: number[] = []; if (near) put(this.grid, this.at.x, this.at.y + this.y, this.at.z, this.at.yaw, out);
    this.mesh = new Float32Array(out); this.v++;
  }
}
