/**
 * What lives on the uninhabited islets: seals hauled out on the rocks and turtles on the sand (an `Extra`, game/game.ts).
 *
 * A seal lies about, lifts its head to look at you, and when you come close humps off down to the sea, dives, and
 * is back a while later. A turtle plods from place to place and pulls its head in when you stand over it. Low-poly
 * parts made once (farm/lowmesh.ts) and softly lit; one small mesh a frame.
 */
import { ball, hx, loft, mix, tube, type RGB, type V3 } from "../../farm/lowmesh";
import type { Extra, ExtraCtx } from "../../game/layout";
import { chance, child, done, eyes, hull, mm, put, rx, ry, rz, standing, toward, type Frame } from "./beasts";

export type Beast = "seal" | "turtle";
/** a few animals round a spot */
export type Herd = { kind: Beast; n: number; x: number; z: number; r: number };
/** `left`/`right`: a fore flipper; `back`: the hind ones; `eye`: how high and how far along the head the eyes are */
type Parts = { body: Float32Array; head: Float32Array; eyes: Float32Array; eye: [number, number]; neck: V3; left: Float32Array; right: Float32Array; fore: V3; backL: Float32Array | null; backR: Float32Array | null; back: V3 };

const INK = hx("#211d1c"), SEALS: { coat: RGB; belly: RGB }[] = [{ coat: hx("#8b8f94"), belly: hx("#cfcdc4") }, { coat: hx("#7a6a5c"), belly: hx("#bfae99") }, { coat: hx("#5f646b"), belly: hx("#aeb0ae") }, { coat: hx("#d9cdb8"), belly: hx("#efe7d8") }];
/** facing +z, belly on y = 0; a flipper reaches out along +x from its joint */
function sealParts(coat: number): Parts {
  const C = SEALS[coat]!, n = 12, dark = mix(C.coat, INK, 0.45), hem = (j: number, i: number) => { const a = Math.min(i + 0.5, n - i - 0.5) / (n / 2); return a > 0.62 && j > 1 ? C.belly : C.coat; };
  const body = hull(n, [[-0.98, 0.075, 0.03, 0.025], [-0.9, 0.085, 0.075, 0.055], [-0.7, 0.125, 0.135, 0.11, 0.115], [-0.42, 0.185, 0.215, 0.18, 0.18], [-0.1, 0.23, 0.285, 0.23, 0.225], [0.18, 0.25, 0.29, 0.24, 0.24], [0.4, 0.27, 0.235, 0.215, 0.23], [0.56, 0.3, 0.165, 0.165, 0.18], [0.66, 0.32, 0.09, 0.09, 0.1], [0.69, 0.325, 0.02, 0.02]], hem);
  // darker dapples on the back
  for (const [z, x, r] of [[0.28, 0.1, 0.05], [0.08, -0.11, 0.06], [-0.12, 0.12, 0.055], [-0.3, -0.07, 0.05], [-0.48, 0.05, 0.04], [0.32, -0.12, 0.035]] as const) body.dot([x, 0.42, z], [x * 2, 1, 0], r, mix(C.coat, dark, 0.45));
  // the head: a round dome, full cheeks, a dark nose
  const head = hull(10, [[-0.14, -0.05, 0.12, 0.12], [-0.06, 0.0, 0.142, 0.135], [0.03, 0.022, 0.138, 0.13], [0.11, 0.018, 0.115, 0.105], [0.17, 0.0, 0.085, 0.07], [0.215, -0.01, 0.05, 0.045], [0.23, -0.01, 0.015, 0.015]], (j, i) => (j > 2 && Math.min(i + 0.5, 9.5 - i) > 3 ? C.belly : C.coat));
  const cheek = ball([0.036, -0.022, 0.2], 0.043, 0.036, 0.04, C.belly, 7, 4); head.add(cheek, cheek.mirrored(), ball([0, 0.018, 0.232], 0.021, 0.015, 0.014, INK, 6, 3));
  for (const [y, l] of [[-0.012, 0.13], [-0.03, 0.12]] as const) { const w = tube([[0.06, y, 0.215], [l, y - 0.012, 0.2], [l + 0.03, y - 0.035, 0.18]], [0.0028, 0.0022, 0.0005], C.belly, 3); head.add(w, w.mirrored()); }
  head.move((p) => [p[0] * 1.25, p[1] * 1.25, p[2] * 1.2]); body.move((p) => [p[0] * 1.08, p[1] * 1.06, p[2] * 0.94]);
  const flip = tube([[-0.03, 0.02, 0], [0.09, 0.0, -0.01], [0.2, -0.025, -0.04], [0.27, -0.035, -0.09]], [0.055, 0.075, 0.062, 0.01], dark, 6, 0.3);
  const hind = loft([[0.03, 0.03, 0.03], [-0.08, 0.05, 0.022], [-0.2, 0.085, 0.014], [-0.25, 0.06, 0.004]].map(([z, w, h]) => [[-w! * 0.6, 0, z!], [0, h!, z!], [w!, 0, z! + (z! < -0.1 ? 0.03 : 0)], [0, -h!, z!]] as V3[]), dark);
  return { body: done(body), head: done(head), eyes: done(eyes(0.13, 0.05, 0.145, 0.037, false)), eye: [0.05, 0.145], neck: [0, 0.37, 0.55], right: done(flip), left: done(flip.mirrored()), fore: [0.2, 0.1, 0.3], backR: done(hind), backL: done(hind.mirrored()), back: [0.05, 0.08, -0.88] };
}
function turtleParts(coat: number): Parts {
  const n = 14, shell = [hx("#66793f"), hx("#7d6a3a"), hx("#54704e"), hx("#6f6240")][coat]!, scute = mix(shell, hx("#d8c077"), 0.35), skin = hx("#98a873"), under = hx("#e4d8a8");
  const body = hull(n, [[-0.43, 0.09, 0.03, 0.015], [-0.38, 0.095, 0.155, 0.06, 0.05], [-0.24, 0.1, 0.28, 0.145, 0.075], [-0.03, 0.1, 0.335, 0.19, 0.08], [0.17, 0.1, 0.3, 0.17, 0.08], [0.31, 0.1, 0.19, 0.105, 0.06], [0.365, 0.1, 0.08, 0.04, 0.03]], (j, i) => { const a = Math.min(i + 0.5, n - i - 0.5) / (n / 2); return a > 0.62 ? under : a > 0.45 ? mix(shell, INK, 0.25) : (Math.floor(i / 2) + j) % 2 ? shell : scute; });
  body.add(tube([[0, 0.075, -0.38], [0, 0.05, -0.47], [0, 0.04, -0.5]], [0.025, 0.014, 0.001], skin, 5));
  const head = hull(8, [[-0.12, -0.02, 0.045, 0.045], [0.02, 0.0, 0.05, 0.048], [0.08, 0.012, 0.068, 0.06, 0.054], [0.15, 0.008, 0.058, 0.052, 0.046], [0.2, -0.004, 0.03, 0.028], [0.215, -0.008, 0.008, 0.008]], skin);
  head.move((p) => [p[0] * 1.35, p[1] * 1.35, p[2] * 1.2]); body.move((p) => [p[0], 0.1 + (p[1] - 0.1) * 1.18, p[2] * 0.95]);
  const flip = tube([[-0.03, 0.01, 0], [0.09, 0, 0.01], [0.2, -0.02, -0.02], [0.29, -0.035, -0.08]], [0.045, 0.065, 0.05, 0.008], skin, 6, 0.32), hind = tube([[-0.03, 0.01, 0], [0.07, 0, -0.02], [0.14, -0.025, -0.06]], [0.045, 0.055, 0.012], skin, 6, 0.35);
  return { body: done(body), head: done(head), eyes: done(eyes(0.077, 0.036, 0.132, 0.026, false)), eye: [0.036, 0.132], neck: [0, 0.12, 0.35], right: done(flip), left: done(flip.mirrored()), fore: [0.21, 0.08, 0.2], backR: done(hind), backL: done(hind.mirrored()), back: [0.2, 0.07, -0.25] };
}
const PARTS = new Map<string, Parts>();
const parts = (k: Beast, coat: number) => { const key = k + coat; let p = PARTS.get(key); if (!p) PARTS.set(key, (p = k === "seal" ? sealParts(coat) : turtleParts(coat))); return p; };

type One = { kind: Beast; herd: Herd; x: number; z: number; y: number; yaw: number; ph: number; state: "rest" | "walk" | "flee" | "away"; t: number; tx: number; tz: number; look: number; /** its colours; how far its chest is up, its head in, and how it leans on the slope */ coat: number; up: number; tuck: number; tilt: number };
const turn = (from: number, to: number) => { let d = to - from; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

export class Wildlife implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private all: One[] = [];
  private buf = new Float32Array(60000); private n = 0;
  constructor(private heightAt: (x: number, z: number) => number, private waterY: number, herds: Herd[]) {
    for (const h of herds) for (let i = 0; i < h.n; i++) {
      const o: One = { kind: h.kind, herd: h, x: h.x, z: h.z, y: 0, yaw: Math.random() * 6.28, ph: Math.random() * 6, state: "rest", t: Math.random() * 8, tx: 0, tz: 0, look: 0, coat: this.all.length % 4, up: 0, tuck: 0, tilt: 0 };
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
    this.all.forEach((o, i) => {
      const near = Math.hypot(p.x - o.x, p.z - o.z), seal = o.kind === "seal"; o.t -= dt; o.ph += dt;
      if (seal && near < 3.6 && o.state !== "flee" && o.state !== "away") { o.state = "flee"; const a = this.seaward(o); o.tx = o.x + Math.sin(a) * 30; o.tz = o.z + Math.cos(a) * 30; o.t = 25; }
      if (o.state === "away") { if (o.t <= 0 && near > 9) { o.state = "walk"; this.spot(o); o.t = 40; } else if (o.t <= 0) o.t = 5; return; }
      if (o.state === "rest" && o.t <= 0) { if (seal && Math.random() < 0.75) o.t = 5 + Math.random() * 10; else { o.state = "walk"; this.spot(o); o.t = 30; } }
      if (o.state === "walk" || o.state === "flee") {
        const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz), hide = !seal && near < 1.6;
        if (d < 0.3 || o.t <= 0) { o.state = "rest"; o.t = 6 + Math.random() * 12; }
        else if (!hide) {
          o.yaw += turn(o.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 3);
          const v = o.state === "flee" ? 1.7 : seal ? 0.5 : 0.22, wet = this.heightAt(o.x, o.z) < this.waterY - 0.3 ? 1.6 : 1;
          o.x += Math.sin(o.yaw) * v * wet * dt; o.z += Math.cos(o.yaw) * v * wet * dt;
          if (o.state === "flee" && this.heightAt(o.x, o.z) < this.waterY - 1.2) { o.state = "away"; o.t = 20 + Math.random() * 20; return; }
        }
      }
      const g = Math.max(this.heightAt(o.x, o.z), this.waterY - 0.28); o.y += (g - o.y) * Math.min(1, dt * 8);
      const seen = near < 9, idle = (chance(Math.floor(o.ph * 0.25) + i) - 0.5) * 1.2;
      const want = seen ? Math.max(-1, Math.min(1, turn(o.yaw, Math.atan2(p.x - o.x, p.z - o.z)))) : o.state === "rest" ? idle : 0; o.look = toward(o.look, want, dt, 3);
      const fore = this.heightAt(o.x + Math.sin(o.yaw) * 0.4, o.z + Math.cos(o.yaw) * 0.4), aft = this.heightAt(o.x - Math.sin(o.yaw) * 0.4, o.z - Math.cos(o.yaw) * 0.4);
      o.tilt = toward(o.tilt, Math.max(aft, fore) < this.waterY ? 0 : Math.max(-0.5, Math.min(0.5, Math.atan2(fore - aft, 0.8))), dt, 6);
      o.up = toward(o.up, o.state === "flee" ? 0.6 : o.state === "walk" ? 0.45 : seen ? 1 : chance(Math.floor(o.ph * 0.11) + i * 3) < 0.35 ? 0.6 : 0, dt, 4); o.tuck = toward(o.tuck, seal || near > 1.6 ? 0 : 1, dt, 5);
      this.draw(o);
    });
    this.mesh = this.buf.subarray(0, this.n); this.v++;
  }
  private draw(o: One) {
    const seal = o.kind === "seal", P = parts(o.kind, o.coat), moving = o.state === "walk" || o.state === "flee", T = o.ph;
    if (this.n + 60000 > this.buf.length) { const b = new Float32Array((this.n + 60000) * 1.5); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
    const emit = (m: Float32Array | null, f: Frame, bend?: (z: number) => number) => { if (m) this.n = put(this.buf, this.n, m, f, true, 41, bend); };
    const w = T * (o.state === "flee" ? 11 : seal ? 6.5 : 3.6), root = standing(o.x, o.y, o.z, o.yaw), at: Frame = { m: mm(root.m, rx(-o.tilt)), t: root.t };
    if (seal) {
      // it goes like a caterpillar: the chest thrown up and forward, and a wave run back down the body to the tail; at
      // rest it lies slack, or curls head and tail up together like a banana
      const go = moving ? (o.state === "flee" ? 1 : 0.6) : 0, chest = o.up * 0.11, curl = !moving && o.up < 0.3 && chance(Math.floor(T * 0.09) + o.coat) < 0.4 ? 0.13 : 0.03;
      const bend = (z: number) => { const f = Math.max(0, z + 0.1), b = Math.max(0, -z - 0.35); return chest * f * f * 2.6 + curl * b * b * 2.5 + go * 0.1 * Math.max(0, Math.sin(w + z * 2.6)) * (0.5 + 0.5 * Math.cos(z * 1.4)) + 0.006 * Math.sin(T * 1.7) * (1 - Math.abs(z)); };
      emit(P.body, at, bend);
      const ny = P.neck[1] + bend(P.neck[2]), head = child(at, 0, ny, P.neck[2], mm(ry(o.look), mm(rx(0.12 - o.up * 0.25 + o.tilt * 0.7 + go * 0.12 * Math.sin(w + 1)), rz(o.look * 0.15))));
      emit(P.head, head);
      const shut = o.up < 0.15 || (T * 0.27) % 1 < 0.03; emit(P.eyes, child(head, 0, P.eye[0], P.eye[1], shut ? [1, 0, 0, 0, 0.14, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1]));
      const row = go * Math.sin(w + 0.8), scratch = !moving && chance(Math.floor(T * 0.2) + o.coat * 5) < 0.15 ? 0.3 * Math.sin(T * 13) : 0; // (both flippers push together; at rest one gives it a scratch)
      emit(P.right, child(at, P.fore[0], P.fore[1] + bend(P.fore[2]) * 0.8, P.fore[2], mm(ry(0.35 + row * 0.6), rz(-0.25 - row * 0.2 + scratch)))); emit(P.left, child(at, -P.fore[0], P.fore[1] + bend(P.fore[2]) * 0.8, P.fore[2], mm(ry(-0.35 - row * 0.6), rz(0.25 + row * 0.2))));
      const fan = 0.16 + 0.12 * Math.sin(T * 0.8), hy = P.back[1] + bend(P.back[2]), lift = curl * 3 + go * 0.25 * Math.sin(w - 2.4);
      emit(P.backR, child(at, P.back[0], hy, P.back[2], mm(ry(-fan), rx(lift)))); emit(P.backL, child(at, -P.back[0], hy, P.back[2], mm(ry(fan), rx(lift))));
      return;
    }
    // a turtle: opposite flippers together, dragging itself on with a heave at each stroke; its head goes in when you stand over it
    const go = moving && o.tuck < 0.5 ? 1 : 0, s1 = Math.sin(w) * go, heave = go * 0.018 * Math.max(0, Math.cos(w * 2)), body = child(at, 0, heave, 0, mm(rx(-heave * 1.5), rz(s1 * 0.05)));
    emit(P.body, body);
    const head = child(body, 0, P.neck[1], P.neck[2] - o.tuck * 0.17, mm(ry(o.look * (1 - o.tuck)), rx(-0.12 - 0.12 * Math.sin(T * 0.9) - o.tilt * 0.5 + o.tuck * 0.2))); emit(P.head, head);
    emit(P.eyes, child(head, 0, P.eye[0], P.eye[1], (T * 0.21) % 1 < 0.04 ? [1, 0, 0, 0, 0.14, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, 1]));
    const limb = (m: Float32Array | null, side: number, a: V3, k: number, far: number) => emit(m, child(body, side * a[0], a[1], a[2], mm(ry(side * (0.15 + k * far)), rz(side * (go * Math.max(0, Math.cos(w) * Math.sign(k || 1)) * 0.28 - 0.08)))));
    limb(P.right, 1, P.fore, s1, 0.55); limb(P.left, -1, P.fore, -s1, 0.55); limb(P.backR, 1, P.back, -s1, 0.4); limb(P.backL, -1, P.back, s1, 0.4);
  }
}
