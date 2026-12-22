/**
 * What lives on the uninhabited islets: seals hauled out on the rocks and turtles on the sand (an `Extra`, game/game.ts).
 *
 * A seal lies about, lifts its head to look at you, and when you come close humps off down to the sea, dives, and
 * is back a while later. A turtle plods from place to place and pulls its head in when you stand over it. Low-poly
 * parts made once; one small mesh a frame.
 */
import { Tris, hex } from "../../farm/farm-scene";
import type { Extra, ExtraCtx } from "../../game/layout";

type RGB = readonly [number, number, number];
export type Beast = "seal" | "turtle";
/** a few animals round a spot */
export type Herd = { kind: Beast; n: number; x: number; z: number; r: number };
type Parts = { body: number[]; head: number[]; limb: number[]; neck: readonly [number, number, number]; limbs: readonly (readonly [number, number, number])[] };

const shade = (a: RGB, b: RGB) => (lat: number) => (lat < 0.55 ? a : b);
/** facing +z, feet (or belly) on y = 0; the limb is a flipper reaching out along +x */
function partsOf(k: Beast): Parts {
  const body = new Tris(), head = new Tris(), limb = new Tris();
  if (k === "seal") {
    const back = hex("#6d6a66"), belly = hex("#a39c90"), dark = hex("#2a2725");
    body.ellipsoid(0, 0.24, 0.1, 0.27, 0.25, 0.5, 0, 9, shade(back, belly)); body.ellipsoid(0, 0.16, -0.5, 0.17, 0.14, 0.42, 0, 8, shade(back, belly));
    for (const s of [-1, 1]) body.ellipsoid(s * 0.1, 0.08, -0.95, 0.07, 0.03, 0.18, s * 0.4, 6, () => dark);
    head.ellipsoid(0, 0.1, 0.06, 0.15, 0.2, 0.17, 0, 8, shade(back, belly)); head.ellipsoid(0, 0.19, 0.17, 0.12, 0.11, 0.14, 0, 8, shade(back, belly)); head.ellipsoid(0, 0.16, 0.29, 0.065, 0.05, 0.06, 0, 6, () => belly);
    head.box(-0.02, 0.17, 0.335, 0.02, 0.195, 0.355, dark); for (const s of [-1, 1]) head.box(s * 0.075 - 0.015, 0.21, 0.27, s * 0.075 + 0.015, 0.245, 0.295, dark);
    limb.ellipsoid(0.14, 0, 0, 0.17, 0.025, 0.08, 0, 6, () => dark);
    return { body: body.a, head: head.a, limb: limb.a, neck: [0, 0.27, 0.5], limbs: [[0.2, 0.08, 0.28], [-0.2, 0.08, 0.28]] };
  }
  const shell = hex("#5f7a3f"), shellB: RGB = hex("#7a6a3a"), skin = hex("#8ca06a"), under = hex("#d8cc9a");
  body.ellipsoid(0, 0.13, 0, 0.32, 0.17, 0.4, 0, 9, (lat, lon) => (lat > 0.58 ? under : (Math.floor(lon * 9) + Math.floor(lat * 6)) % 2 ? shell : shellB));
  head.ellipsoid(0, 0, 0.1, 0.075, 0.065, 0.12, 0, 7, () => skin); for (const s of [-1, 1]) head.box(s * 0.06 - 0.01, 0.015, 0.14, s * 0.06 + 0.01, 0.035, 0.16, hex("#23251f"));
  limb.ellipsoid(0.15, 0, 0.02, 0.17, 0.025, 0.075, 0.3, 6, () => skin);
  return { body: body.a, head: head.a, limb: limb.a, neck: [0, 0.12, 0.36], limbs: [[0.2, 0.07, 0.22], [-0.2, 0.07, 0.22], [0.18, 0.06, -0.24], [-0.18, 0.06, -0.24]] };
}
const PARTS = new Map<Beast, Parts>();
const parts = (k: Beast) => { let p = PARTS.get(k); if (!p) PARTS.set(k, (p = partsOf(k))); return p; };

type One = { kind: Beast; herd: Herd; x: number; z: number; y: number; yaw: number; ph: number; state: "rest" | "walk" | "flee" | "away"; t: number; tx: number; tz: number; look: number };
const turn = (from: number, to: number) => { let d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Wildlife implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private all: One[] = [];
  private buf = new Float32Array(60000); private n = 0;
  constructor(private heightAt: (x: number, z: number) => number, private waterY: number, herds: Herd[]) {
    for (const h of herds) for (let i = 0; i < h.n; i++) {
      const o: One = { kind: h.kind, herd: h, x: h.x, z: h.z, y: 0, yaw: Math.random() * 6.28, ph: Math.random() * 6, state: "rest", t: Math.random() * 8, tx: 0, tz: 0, look: 0 };
      this.spot(o); o.x = o.tx; o.z = o.tz; o.y = heightAt(o.x, o.z); this.all.push(o);
    }
  }
  /** somewhere dry near its herd */
  private spot(o: One) {
    o.tx = o.herd.x; o.tz = o.herd.z;
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * o.herd.r, x = o.herd.x + Math.cos(a) * d, z = o.herd.z + Math.sin(a) * d, h = this.heightAt(x, z);
      if (h > this.waterY + 0.05 && h < 2.6 && !this.all.some((p) => p !== o && Math.hypot(p.x - x, p.z - z) < 1.4)) { o.tx = x; o.tz = z; return; }
    }
  }
  /** the way down to the sea from a point */
  private seaward(o: One) {
    let best = o.yaw, low = Infinity;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283; let s = 0; for (const d of [2, 5, 9]) s += this.heightAt(o.x + Math.sin(a) * d, o.z + Math.cos(a) * d); if (s < low) { low = s; best = a; } }
    return best;
  }
  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player; dt = Math.min(dt, 0.1); this.n = 0;
    for (const o of this.all) {
      const near = Math.hypot(p.x - o.x, p.z - o.z), seal = o.kind === "seal"; o.t -= dt; o.ph += dt;
      if (seal && near < 3.6 && o.state !== "flee" && o.state !== "away") { o.state = "flee"; const a = this.seaward(o); o.tx = o.x + Math.sin(a) * 30; o.tz = o.z + Math.cos(a) * 30; o.t = 25; }
      if (o.state === "away") { if (o.t <= 0 && near > 9) { o.state = "walk"; this.spot(o); o.t = 40; } else if (o.t <= 0) o.t = 5; continue; }
      if (o.state === "rest" && o.t <= 0) { if (seal && Math.random() < 0.75) o.t = 5 + Math.random() * 10; else { o.state = "walk"; this.spot(o); o.t = 30; } }
      if (o.state === "walk" || o.state === "flee") {
        const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz), hide = !seal && near < 1.6;
        if (d < 0.3 || o.t <= 0) { o.state = "rest"; o.t = 6 + Math.random() * 12; }
        else if (!hide) {
          o.yaw += turn(o.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 3);
          const v = o.state === "flee" ? 1.7 : seal ? 0.5 : 0.22, wet = this.heightAt(o.x, o.z) < this.waterY - 0.3 ? 1.6 : 1;
          o.x += Math.sin(o.yaw) * v * wet * dt; o.z += Math.cos(o.yaw) * v * wet * dt;
          if (o.state === "flee" && this.heightAt(o.x, o.z) < this.waterY - 1.2) { o.state = "away"; o.t = 20 + Math.random() * 20; continue; }
        }
      }
      const g = Math.max(this.heightAt(o.x, o.z), this.waterY - 0.28); o.y += (g - o.y) * Math.min(1, dt * 8);
      const want = near < 9 ? Math.max(-0.9, Math.min(0.9, turn(o.yaw, Math.atan2(p.x - o.x, p.z - o.z)))) : 0; o.look += (want - o.look) * Math.min(1, dt * 3);
      this.draw(o, near);
    }
    this.mesh = this.buf.subarray(0, this.n); this.v++;
  }
  private draw(o: One, near: number) {
    const P = parts(o.kind), moving = o.state === "walk" || o.state === "flee", seal = o.kind === "seal";
    const hump = seal && moving ? Math.abs(Math.sin(o.ph * 7)) * 0.07 : 0, tuck = !seal && near < 1.6 ? -0.13 : 0;
    const up = seal ? (near < 9 || moving ? -0.35 : 0.25 + 0.12 * Math.sin(o.ph * 0.5)) : 0.1 * Math.sin(o.ph);
    this.put(P.body, o, [0, hump, 0], 0, 0, 1); this.put(P.head, o, [0, P.neck[1] + hump, P.neck[2] + tuck], o.look, up, 1);
    P.limbs.forEach((l, i) => this.put(P.limb, o, [l[0], l[1] + hump * 0.5, l[2]], (moving ? Math.sin(o.ph * (seal ? 7 : 4) + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.5 : 0.15) * (l[0] > 0 ? 1 : -1) + (seal ? 0.5 * Math.sign(l[0]) : 0), 0, l[0] > 0 ? 1 : -1));
  }
  /** a part at `at` in the animal's own space, turned by yaw then pitch about its joint (mirrored: the other side's limb) */
  private put(t: number[], o: One, at: readonly number[], yaw: number, pitch: number, side: number) {
    const need = this.n + (t.length / 6) * 7;
    if (need > this.buf.length) { const b = new Float32Array(need * 1.5); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), C = Math.cos(o.yaw), S = Math.sin(o.yaw), b = this.buf;
    for (let q = 0; q < t.length; q += 18) for (const k of side > 0 ? [0, 6, 12] : [0, 12, 6]) {
      const i = q + k, x0 = t[i]! * side, y0 = t[i + 1]!, z0 = t[i + 2]!, y1 = y0 * cp - z0 * sp, z1 = y0 * sp + z0 * cp, x = x0 * cy + z1 * sy + at[0]!, z = -x0 * sy + z1 * cy + at[2]!;
      b[this.n++] = o.x + x * C + z * S; b[this.n++] = o.y + y1 + at[1]!; b[this.n++] = o.z - x * S + z * C;
      b[this.n++] = t[i + 3]!; b[this.n++] = t[i + 4]!; b[this.n++] = t[i + 5]!; b[this.n++] = 41;
    }
  }
}
