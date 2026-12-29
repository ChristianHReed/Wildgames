/**
 * A practice ground: straw targets on stands to shoot at, and oak posts to strike. They take arrows and blows as an animal
 * does (layout.ts `Quarry`), but teach only so much (arms.ts `PRACTICE_TO`). Arrows stay in the straw till you walk up.
 * The targets stand in a row beside open ground, so they can be ridden past.
 */
import { sfx } from "./audio";
import { ARROW } from "./kit";
import type { Extra, ExtraCtx, Quarry } from "./layout";
import { arrowMesh } from "../farm/tools";
import { ball, hx, limb, loft, Low, ring, tube, type RGB, type V3 } from "../farm/lowmesh";

export type Butt = { x: number; z: number; yaw: number; kind: "target" | "post" };
const STRAW: RGB = hx("#d9b968"), STRAW_D: RGB = hx("#b9964a"), OAK: RGB = hx("#7a5736"), OAK_D: RGB = hx("#5d4028"), ROPE: RGB = hx("#cdb88a");
/** a target's middle and how big it is (m); how high a post is; how much bigger a mark they are than they look, for thumbs */
const MID = 1.25, R = 0.62, TALL = 1.75, KIND = 0.1;

function target(): Float32Array {
  const m = new Low(), n = 24, disc = (r: number, z: number): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.sin(a) * r, MID + Math.cos(a) * r, z]; });
  for (const s of [-1, 1]) m.add(tube([[s * 0.52, 0, 0.06], [s * 0.3, 1.95, 0.16]], [0.04, 0.034], OAK, 6)); m.add(tube([[0, 0, 0.85], [0, 1.85, 0.18]], [0.036, 0.03], OAK_D, 6), tube([[-0.44, 0.58, 0.08], [0.44, 0.58, 0.08]], [0.035, 0.035], OAK_D, 6));
  // a coil of straw, painted in rings on its face (toward −z)
  const rings: [number, RGB][] = [[0.02, hx("#d9a640")], [0.12, hx("#d9a640")], [0.26, hx("#a8322a")], [0.4, hx("#e8dfc8")], [0.53, hx("#3d6485")], [R, STRAW]];
  m.add(loft([...[...rings].reverse().map(([r], i) => disc(r, i === 0 ? -0.05 : -0.075)), disc(0.004, -0.076)].reverse().concat([disc(R + 0.012, 0), disc(R, 0.09), disc(0.1, 0.11)]), (r) => (r === 0 ? rings[0]![1] : r < rings.length ? rings[r]![1] : r === rings.length ? STRAW_D : STRAW)));
  return m.mesh();
}
function post(): Float32Array {
  const m = new Low(); m.add(limb([[0, 0.12], [0.3, 0.115], [0.95, 0.11], [1.3, 0.112], [TALL - 0.03, 0.105], [TALL, 0.08]], (r, c) => (c & 1 ? OAK : OAK_D), 9));
  m.add(limb([[0.85, 0.12], [0.87, 0.15], [1.33, 0.15], [1.35, 0.12]], (r, c) => ((r + c) & 1 ? ROPE : STRAW), 9), tube([[-0.42, 1.42, -0.02], [0.42, 1.42, -0.02]], [0.045, 0.045], OAK, 6), ball([0, TALL + 0.1, 0], 0.13, 0.15, 0.13, STRAW, 8, 5));
  m.add(loft([ring(8, 0.0, 0.3, 0.3), ring(8, 0.09, 0.26, 0.26)], OAK_D)); return m.mesh();
}
const MODELS = { target, post }, made: Partial<Record<Butt["kind"], Float32Array>> = {};

export class Drill implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private list: (Butt & { y: number; shake: number; darts: { p: V3; d: V3 }[] })[]; private stale = true;
  constructor(at: readonly Butt[], h: (x: number, z: number) => number) { this.list = at.map((b) => ({ ...b, y: h(b.x, b.z), shake: 0, darts: [] })); }
  /** in its own frame: a point, or a way */
  private own(b: Butt & { y: number }, p: readonly number[], way = false): V3 { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), x = p[0]! - (way ? 0 : b.x), z = p[2]! - (way ? 0 : b.z); return [x * c - z * s, p[1]! - (way ? 0 : b.y), x * s + z * c]; }
  /** where along the way from `o` by `d` it is met (0..1) */
  private meets(b: Drill["list"][number], o: readonly number[], d: readonly number[]): { t: number; p: V3; d: V3 } | null {
    const p = this.own(b, o), v = this.own(b, d, true), at = (t: number): V3 => [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t];
    if (b.kind === "target") { if (Math.abs(v[2]) < 1e-6) return null; const t = (-0.07 - p[2]) / v[2], q = at(t); return t >= 0 && t <= 1 && Math.hypot(q[0], q[1] - MID) < R + KIND ? { t, p: q, d: v } : null; }
    const a = v[0] * v[0] + v[2] * v[2], h = p[0] * v[0] + p[2] * v[2], k = p[0] * p[0] + p[2] * p[2] - 0.2 * 0.2, q = h * h - a * k; if (a < 1e-9 || q < 0) return null;
    const t = (-h - Math.sqrt(q)) / a, y = p[1] + v[1] * t; return t >= 0 && t <= 1 && y > 0 && y < TALL + 0.2 ? { t, p: at(t), d: v } : null;
  }
  readonly quarry: Quarry = {
    mark: (o, d, len) => { const way = d.map((x) => x * len); let best: number | null = null; for (const b of this.list) if (b.kind === "target") { const m = this.meets(b, o, way); if (m && (best === null || m.t * len < best)) best = m.t * len; } return best; },
    struck: (a, b, _speed, shot) => {
      const way = b.map((x, k) => x - a[k]!); let who: Drill["list"][number] | null = null, at: ReturnType<Drill["meets"]> = null;
      for (const o of this.list) { const m = this.meets(o, a, way); if (m && (!at || m.t < at.t)) { who = o; at = m; } }
      if (!who || !at) return null;
      const l = Math.hypot(...at.d) || 1, d = at.d.map((x) => x / l) as V3; if (!shot?.iron) who.darts.push({ p: at.p.map((x, k) => x + d[k]! * 0.14) as V3, d }); if (who.darts.length > 24) who.darts.shift();
      who.shake = 0.5; this.stale = true; sfx("knock", { vol: 0.8 });
      const off = who.kind === "target" ? Math.hypot(at.p[0], at.p[1] - MID) : 1; if (off < 0.14) this.say("🎯 The gold!", 1.4); else if (off < 0.28) this.say("🎯 In the red", 1.1);
      return { harm: off < 0.14 ? 2 : 1, down: false, practice: true, ...(who.kind === "target" ? { off } : {}) };
    },
    cut: (x, z, yaw, blow) => {
      let who: Drill["list"][number] | null = null, near = blow.reach;
      for (const b of this.list) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz) - 0.2; if (d < near && Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - yaw), Math.cos(Math.atan2(-dx, -dz) - yaw))) < 1) { near = d; who = b; } }
      if (!who) return null;
      who.shake = 0.6 + (blow.push ?? 0) * 0.4; this.stale = true; sfx("knock"); return { harm: blow.harm, down: false, practice: true };
    },
    foes: (x, z, far) => this.list.filter((b) => b.kind === "post").map((b) => ({ x: b.x, z: b.z, off: Math.hypot(b.x - x, b.z - z) - 0.2, name: "post", icon: "🪵", left: 1, threat: false })).filter((f) => f.off < far).sort((a, b) => a.off - b.off),
  };
  private say: (t: string, s: number) => void = () => {};
  topAt(x: number, y: number, z: number) { for (const b of this.list) if (y > b.y - 0.3 && y < b.y + 1.9) { const p = this.own(b, [x, y, z]); if (b.kind === "post" ? Math.hypot(p[0], p[2]) < 0.16 : Math.abs(p[0]) < 0.58 && p[2] > -0.06 && p[2] < 0.14) return b.y + 1.9; } return null; }
  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player; this.say = c.say;
    if (!this.list.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 160)) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; this.stale = true; } return; }
    for (const b of this.list) {
      if (b.shake > 0) { b.shake = Math.max(0, b.shake - dt); this.stale = true; }
      if (b.darts.length && Math.hypot(b.x - p.x, b.z - p.z) < 1.9) { const n = b.darts.length; b.darts = []; this.stale = true; const bag = c.host.inventory; bag[ARROW] = (bag[ARROW] ?? 0) + n; c.host.showInventory(); sfx("rustle"); c.say(`+${n} 🏹 pulled out of the ${b.kind === "post" ? "post" : "straw"}`, 1.4); c.save(); }
    }
    if (this.stale) this.draw();
  }
  private draw() {
    this.stale = false; const out: number[] = [];
    for (const b of this.list) {
      const m = (made[b.kind] ??= MODELS[b.kind]()), c = Math.cos(b.yaw), s = Math.sin(b.yaw), lean = b.shake ? Math.sin(b.shake * 42) * b.shake * 0.09 : 0;
      const put = (x: number, y: number, z: number, way = false): V3 => { const z2 = z + y * lean; return [x * c + z2 * s + (way ? 0 : b.x), y + (way ? 0 : b.y), -x * s + z2 * c + (way ? 0 : b.z)]; };
      for (let i = 0; i < m.length; i += 7) out.push(...put(m[i]!, m[i + 1]!, m[i + 2]!), m[i + 3]!, m[i + 4]!, m[i + 5]!, 41);
      for (const a of b.darts) arrowMesh(out, put(...a.p), put(...a.d, true));
    }
    this.mesh = Float32Array.from(out); this.v++;
  }
}
