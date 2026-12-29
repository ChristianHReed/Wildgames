/**
 * Placing cargo and animals aboard by hand. With a crate, a barrel, a jar or an animal in your arms on one of your
 * boats, a see-through one shows where it would go: in front of you as you walk, or wherever you tapped. It moves
 * over by itself to the nearest spot with room, and goes up on top of what is already there. ✓ (or a second tap on
 * the spot) sets it down; ↻ turns it. It stands in the ship's own frame from then on, so it goes with her in any sea.
 */
import type { Boat, Cargo } from "./boat";
import type { Beast } from "./livestock";
import { over, topOf, type At, type Fit, type Size } from "./stowage";
import { put } from "./models";

type V3 = readonly number[];
type Body = { x: number; y: number; z: number; footY: number; yaw: number };
/** the preview starts ahead and this far to your right: straight ahead, the camera behind you couldn't see it past you */
const SIDE = 0.8;
/** how far off you can set something down (m) */
const ARM = 2.6;
const OK = [0.2, 0.9, 0.35], NO = [1, 0.3, 0.22];

/** what a ray from the eye meets aboard: a piece of cargo, an animal, or somewhere to stand things (her frame, as drawn) */
export function aimAboard(b: Boat, eye: V3, dir: V3, me: Body): { c: Cargo | null; s: Beast | null; p: [number, number, number] } | null {
  const o = b.toDrawn(eye[0]!, eye[1]!, eye[2]!), q = b.toDrawn(eye[0]! + dir[0]!, eye[1]! + dir[1]!, eye[2]! + dir[2]!), d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
  const [mx, , mz] = b.toLocal(me.x, me.y, me.z), feet = me.footY - b.y;
  let was = true; // (starting inside something, or behind the rail from the camera: that isn't what was meant)
  for (let t = 0; t < 12; t += 0.04) {
    const x = o[0] + d[0]! * t, y = o[1] + d[1]! * t, z = o[2] + d[2]! * t;
    if (y < feet - 1.2) return null;
    if (Math.hypot(x - mx, z - mz) > ARM + 0.4 || y > feet + 2.2) { was = true; continue; }
    for (const s of b.stock) if (Math.abs(x - s.at[0]) < 0.32 && Math.abs(z - s.at[2]) < 0.32 && y > s.at[1] && y < s.at[1] + s.size.h) return { c: null, s, p: [x, y, z] };
    for (const l of b.loads) if (y > l.at[1] && y < topOf(l) && over(l, x, z)) return { c: l.c, s: null, p: [x, y, z] };
    const w = b.fromLocal(x, y, z), top = b.topAt(w[0], w[1], w[2]), inIt = top !== null;
    if (inIt && !was && top - b.y < feet + 1.35) return { c: null, s: null, p: [x, y, z] };
    was = inIt;
  }
  return null;
}

export class Loader {
  /** quarter and half-quarter turns: how the next thing faces, against her length */
  private turn = 0;
  private pin: [number, number] | null = null;
  private at: Fit | null = null;
  /** the nearest place that would do, when it can't go where you point: kept till you point elsewhere */
  private found: { key: string; load: unknown; at: Fit | null } | null = null;
  /** the preview for the viewer */
  ghost = { mesh: new Float32Array(0), v: 0 };
  /** placing something aboard now */
  get on() { return this.at !== null; }

  /** each frame: where it would go. `model`: the thing itself, feet on y = 0 */
  update(b: Boat | null, size: Size | null, me: Body, model: () => number[]) {
    if (!b || !size) { if (this.at) { this.at = null; this.pin = null; this.turn = 0; this.ghost = { mesh: new Float32Array(0), v: this.ghost.v + 1 }; } return; }
    const [mx, , mz] = b.toLocal(me.x, me.y, me.z), feet = me.footY - b.y;
    if (this.pin && Math.hypot(this.pin[0] - mx, this.pin[1] - mz) > ARM) this.pin = null; // (walked off from it: in front of you again)
    const [fx, , fz] = b.toLocal(b.x - Math.sin(me.yaw), b.y, b.z - Math.cos(me.yaw)), d = 0.75 + Math.max(size.hw, size.hd);
    const t = this.pin ?? [mx + fx * d - fz * SIDE, mz + fz * d + fx * SIDE];
    const body = [{ x: mx, y: feet, z: mz, r: 0.3, why: "Step back a little" }];
    this.at = b.spot(size, t[0], t[1], this.turn, feet, this.pin ? 0.3 : 0.6, body);
    if (!this.at.ok) { // (no room there: the nearest place aboard that has some)
      const key = [t[0], t[1], mx, mz, feet].map((v) => Math.round(v * 5)).join() + this.turn, f = this.found;
      const good = f && f.key === key && f.load === b.loads && (!f.at || b.spot(size, f.at.at[0], f.at.at[2], f.at.at[3], feet).ok);
      if (!good) this.found = { key, load: b.loads, at: b.berth(size, t[0], t[1], this.turn, feet, body) };
      this.at = this.found!.at ?? this.at;
    }
    const out: number[] = [], [x, y, z, yaw] = this.at.at, c = this.at.ok ? OK : NO, local: number[] = [];
    put(model(), x, y, z, yaw, local, 40.55);
    // its foot marked out under it: green where it can go, red where it can't
    const cs = Math.cos(yaw), sn = Math.sin(yaw), w = size.hw + 0.01, e = size.hd + 0.01, m = 0.06, P = (a: number, k: number) => [x + a * cs + k * sn, y + 0.025, z - a * sn + k * cs];
    for (const [a0, k0, a1, k1] of [[-w - m, -e - m, w + m, -e], [-w - m, e, w + m, e + m], [-w - m, -e, -w, e], [w, -e, w + m, e]] as const) {
      const q = [P(a0, k0), P(a1, k0), P(a1, k1), P(a0, k1)];
      for (const i of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) local.push(...q[i]!, ...c, 40.9);
    }
    for (let i = 0; i < local.length; i += 7) { const p = b.world(local[i]!, local[i + 1]!, local[i + 2]!), k = this.at.ok ? 0.35 : 0.6; out.push(p[0]!, p[1]!, p[2]!, local[i + 3]! * (1 - k) + c[0]! * k, local[i + 4]! * (1 - k) + c[1]! * k, local[i + 5]! * (1 - k) + c[2]! * k, local[i + 6]!); }
    this.ghost = { mesh: new Float32Array(out), v: this.ghost.v + 1 };
  }
  rotate() { this.turn = (this.turn + Math.PI / 4) % (Math.PI * 2); }
  /** a tap aboard: the preview goes there; true: tapped again where it is, so set it down */
  tap(b: Boat, size: Size, eye: V3, dir: V3, me: Body): boolean {
    const h = aimAboard(b, eye, dir, me); if (!h) return false;
    // (on cargo: squarely on top of it, turned as it is; elsewhere just there)
    const l = h.c ? b.loads.find((o) => o.c === h.c)! : null, to: [number, number] = l ? [l.at[0], l.at[2]] : [h.p[0], h.p[2]];
    const now = this.at?.at, again = !!this.pin && !!now && (Math.hypot(this.pin[0] - to[0], this.pin[1] - to[1]) < 0.3 || (l ? Math.hypot(now[0] - to[0], now[2] - to[1]) < 0.12 : Math.hypot(now[0] - to[0], now[2] - to[1]) < Math.max(size.hw, size.hd)));
    if (again) return true;
    // (a tap on the side of the preview itself, its line running on to the floor behind it)
    if (this.pin && now && this.hits(b, now, size, eye, dir)) return true;
    this.pin = to; if (l) this.turn = l.at[3];
    return false;
  }
  private hits(b: Boat, at: At, size: Size, eye: V3, dir: V3) {
    const o = b.toDrawn(eye[0]!, eye[1]!, eye[2]!), q = b.toDrawn(eye[0]! + dir[0]!, eye[1]! + dir[1]!, eye[2]! + dir[2]!), l = { size, at };
    for (let t = 0; t < 12; t += 0.05) { const y = o[1] + (q[1] - o[1]) * t; if (y > at[1] && y < topOf(l) && over(l, o[0] + (q[0] - o[0]) * t, o[2] + (q[2] - o[2]) * t)) return true; }
    return false;
  }
  /** where to set it down (null: it can't go there, and why) */
  spot(): Fit | null { const f = this.at; this.pin = null; return f; }
}
