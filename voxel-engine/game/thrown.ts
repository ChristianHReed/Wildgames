/**
 * Axes, javelins and harpoons in the air, and where they came down (game/arms.ts, the class "throw").
 *
 * You carry a few of the kind you have (`Arms.many`). One you throw flies where the ring points, turns over as it goes (a pole
 * flies point first), stays in whatever is solid, or drops by what it struck. You walk up to it to have it back; one that
 * can't be got at, or was left far behind, is made good out of your pack after a while, so none is ever lost.
 *
 * Friends online see yours fly (`net`); what it does to an animal, your own device says.
 */
import { isPole, weaponMesh } from "../farm/weapons";
import { occHard } from "../farm/arrows";
import { sfx } from "./audio";
import type { Extra, ExtraCtx } from "./layout";
import type { NetPart } from "../farm/scene";

type V3 = [number, number, number];
type One = { id: string; p: V3; v: V3; d: V3; spin: number; age: number; /** still, in something or on the ground */ still: boolean; /** it has struck: it only falls */ spent: boolean; ghost: boolean };
const SEEN = 90, NEAR = 1.7, HIGH = 2.4, SLOW = 25, LOST = 120, FAR = 70, G = 9.8;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** which way to throw from `a` to come down on `b` at `speed`: a little over it, for the fall on the way */
export function lob(a: readonly number[], b: readonly number[], speed: number): V3 {
  const w: V3 = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], t = Math.min(2, Math.hypot(...w) / speed); return unit([w[0], w[1] + (G * t * t) / 2, w[2]]);
}

export class Thrown implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private list: One[] = []; private stale = false;
  /** `many`: how many you carry; `strikes`: does what flies from a to b strike something */
  constructor(private many: () => number, private strikes: (a: V3, b: V3) => boolean, private back: (n: number, id: string, found: boolean) => void) {}
  /** how many you still have by you */
  get left() { return Math.max(0, this.many() - this.list.filter((o) => !o.ghost).length); }
  fire(id: string, from: readonly number[], d: V3, speed: number, ghost = false) {
    this.list.push({ id, p: [from[0]!, from[1]!, from[2]!], v: [d[0] * speed, d[1] * speed, d[2] * speed], d, spin: 0, age: 0, still: false, spent: false, ghost }); this.stale = true;
    if (!ghost) this.net.post?.({ k: "fly", w: id, e: from.map((x) => Math.round(x * 100) / 100), d: d.map((x) => Math.round(x * 1000) / 1000), v: speed });
  }
  /** you carry another kind now: those lying about come back */
  gather() { this.list = this.list.filter((o) => o.ghost); this.stale = true; }
  readonly net: NetPart = { id: "thrown", told: (m) => { if (m.k === "fly" && typeof m.w === "string" && weaponMesh(m.w) && Array.isArray(m.e) && Array.isArray(m.d) && m.e.length === 3 && m.d.length === 3 && [...m.e, ...m.d, m.v].every(Number.isFinite)) this.fire(m.w, m.e, unit(m.d as V3), Math.min(40, m.v), true); } };

  update(dt: number, _t: number, c: ExtraCtx) {
    if (!this.list.length && !this.stale) return;
    const w = c.host.world, p = c.host.player, hard = (x: number, y: number, z: number) => { const q = w.cell(x, y, z); return occHard(w.occAt(q[0], q[1], q[2])); }; let got = 0, id = "", found = false; dt = Math.min(dt, 0.05);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i]!; o.age += dt;
      if (o.ghost && o.age > 8) { this.list.splice(i, 1); this.stale = true; continue; }
      if (!o.still) {
        this.stale = true; o.v[1] -= G * dt; const was = o.p, sp = Math.hypot(...o.v), L = sp * dt, d = unit(o.v), n = Math.max(1, Math.ceil(L / 0.1)); o.spin += dt * (o.spent ? 0 : 15); if (!o.spent) o.d = d;
        let at: V3 = [was[0] + o.v[0] * dt, was[1] + o.v[1] * dt, was[2] + o.v[2] * dt];
        for (let s = 1; s <= n; s++) { const k = (L * s) / n, q: V3 = [was[0] + d[0] * k, was[1] + d[1] * k, was[2] + d[2] * k]; if (hard(...q)) { at = o.spent ? [q[0], q[1] + 0.05, q[2]] : [q[0] + d[0] * 0.04, q[1] + d[1] * 0.04, q[2] + d[2] * 0.04]; o.still = true; break; } }
        o.p = at;
        if (!o.spent && !o.ghost && this.strikes(was, at)) { o.spent = true; o.still = false; o.v = [-d[0] * 1.2, 1.4, -d[2] * 1.2]; o.p = was; }
        else if (o.still && !o.ghost && Math.hypot(at[0] - p.x, at[2] - p.z) < 40) sfx("knock", { rate: 1.25, vol: 0.6 });
        if (at[1] < -30) { o.still = true; o.age = LOST; }
      }
      if (o.ghost) continue;
      const off = Math.hypot(o.p[0] - p.x, o.p[2] - p.z), by = o.still && off < NEAR && Math.abs(o.p[1] - p.footY - 0.8) < HIGH;
      if (by || off > FAR || o.age > LOST || (o.still && o.age > SLOW && Math.abs(o.p[1] - p.footY - 0.8) >= HIGH && off < 6)) { this.list.splice(i, 1); this.stale = true; got++; id = o.id; found ||= by; }
    }
    if (got) this.back(got, id, found);
    if (this.stale) { this.stale = false; this.draw(p.x, p.z); }
  }
  private draw(x: number, z: number) {
    const l = this.list.filter((o) => Math.hypot(o.p[0] - x, o.p[2] - z) < SEEN), all = new Float32Array(l.reduce((n, o) => n + weaponMesh(o.id)!.length, 0)); let n = 0;
    for (const o of l) {
      const m = weaponMesh(o.id)!, pole = isPole(o.id), side = unit(cross([0, 1, 0], Math.abs(o.d[1]) > 0.98 ? [1, 0, 0] : o.d)), up = cross(o.d, side);
      let Y: V3, Z: V3, X = side, mid = pole ? 0.75 : 0.22; // (the point of a pole, the head of an axe, is where it is)
      if (o.spent) { Y = unit([o.d[0], 0, o.d[2]]); X = [0, 1, 0]; Z = cross(X, Y); mid = 0.1; }
      else if (pole) { Y = o.d; Z = cross(X, Y); }
      else { const a = o.still ? 0.35 : -o.spin, ca = Math.cos(a), sa = Math.sin(a); Y = [up[0] * ca + o.d[0] * sa, up[1] * ca + o.d[1] * sa, up[2] * ca + o.d[2] * sa]; Z = cross(X, Y); }
      const fwd = !pole && o.still && !o.spent ? 0.07 : 0;
      for (let i = 0; i < m.length; i += 7) { const a = m[i]!, b = m[i + 1]! - mid, e = m[i + 2]! - fwd; for (let k = 0; k < 3; k++) all[n++] = o.p[k]! + X[k]! * a + Y[k]! * b + Z[k]! * e; for (let k = 3; k < 7; k++) all[n++] = m[i + k]!; }
    }
    this.mesh = all; this.v++;
  }
}
