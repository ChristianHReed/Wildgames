/**
 * A bicycle you can ride: an upright town bike with a wicker basket, made like every other thing of real parts
 * (tubes, a fork, spoked wheels, cranks and pedals, a saddle, a bar with grips) in its own space: forward is -z,
 * up is y, the origin on the ground halfway between the axles.
 *
 * It is drawn as its own small mesh (like the doors), made again each frame it moves: the wheels turn with the
 * distance ridden, the cranks with the pedalling, the fork, front wheel, bar and basket with the steering.
 * Riding is the walker's own physics (player.ts) pushed along the bike's heading, so it climbs what you can step up
 * (kerbs, the town's 20 cm steps) and stops at walls and deep water.
 */
import { Tris, hex } from "./farm-scene";

type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

/** wheel radius, axles (z), the steering pivot (z), where the saddle is (z, behind the origin) */
export const R = 0.34, FRONT = -0.53, REAR = 0.52, PIVOT = -0.45, SADDLE = 0.26;
/** wheelbase (m), top speed (m/s), pedalling and braking (m/s²), how far the bar turns (rad) */
const WB = FRONT - REAR, TOP = 9, PUSH = 3.2, BRAKE = 7, STEER = 0.45;

const C = { paint: hex("#58b09c"), paintB: hex("#479784"), tyre: hex("#232323"), rim: hex("#c9cbcc"), spoke: hex("#a9abad"),
  saddle: hex("#5a3a22"), grip: hex("#3a2a1e"), basket: hex("#b98a4e"), basketB: hex("#a0753e"), chrome: hex("#d8dadb"), pedal: hex("#2e2e2e") };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a round-ish tube from p to q (a box turned along it), r its half thickness */
function tube(t: Tris, p: V3, q: V3, r: number, c: RGB) {
  const a = norm(sub(q, p)), L = Math.hypot(...sub(q, p)), up: V3 = Math.abs(a[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const b = norm(cross(up, a)), n = cross(a, b);
  t.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], a, b, n, [L / 2 + r * 0.5, r, r], c);
}

/** the parts that don't move: frame, saddle, rear stays, a little rack */
function frame() {
  const t = new Tris(), BB: V3 = [0, 0.3, 0.08], ST: V3 = [0, 0.82, 0.22], HT: V3 = [0, 0.9, -0.4], HB: V3 = [0, 0.7, -0.44];
  tube(t, BB, ST, 0.018, C.paint); tube(t, ST, HT, 0.017, C.paint); tube(t, BB, HB, 0.02, C.paint); tube(t, HB, HT, 0.022, C.paintB);
  for (const x of [-0.06, 0.06]) { tube(t, BB, [x, R, REAR], 0.011, C.paint); tube(t, ST, [x, R, REAR], 0.011, C.paint); }
  tube(t, ST, [0, 0.92, 0.25], 0.012, C.chrome); // seat post
  t.box(-0.075, 0.92, 0.14, 0.075, 0.98, 0.37, C.saddle); t.box(-0.03, 0.93, 0.02, 0.03, 0.97, 0.14, C.saddle);
  t.box(-0.12, 0.78, 0.38, 0.12, 0.8, 0.7, C.chrome); // rack
  for (const x of [-0.11, 0.11]) tube(t, [x, 0.79, 0.62], [x * 0.6, R, REAR], 0.007, C.chrome);
  // mudguard over the back wheel
  for (let k = 0; k < 6; k++) {
    const q0 = -0.2 + k * 0.32, q1 = q0 + 0.32, rr = R + 0.05;
    tube(t, [0, R + Math.cos(q0) * rr, REAR + Math.sin(q0) * rr], [0, R + Math.cos(q1) * rr, REAR + Math.sin(q1) * rr], 0.028, C.paintB);
  }
  return t.a;
}
/** fork, bar, grips, basket: about the steering pivot (x 0, z PIVOT) */
function front() {
  const t = new Tris(), HB: V3 = [0, 0.7, -0.44], HT: V3 = [0, 0.92, -0.4];
  for (const x of [-0.055, 0.055]) tube(t, [x, 0.7, -0.45], [x, R, FRONT], 0.012, C.paint);
  tube(t, HB, [0, 0.7, -0.45], 0.02, C.paint);
  tube(t, HT, [0, 1.02, -0.38], 0.014, C.chrome); // stem
  tube(t, [-0.27, 1.03, -0.3], [-0.12, 1.03, -0.4], 0.012, C.chrome); tube(t, [-0.12, 1.03, -0.4], [0.12, 1.03, -0.4], 0.012, C.chrome); tube(t, [0.12, 1.03, -0.4], [0.27, 1.03, -0.3], 0.012, C.chrome);
  for (const x of [-1, 1]) tube(t, [x * 0.27, 1.03, -0.3], [x * 0.3, 1.03, -0.2], 0.018, C.grip);
  t.box(-0.004, 1.06, -0.42, 0.004, 1.08, -0.38, C.chrome); // a bell's stalk
  t.box(0.12, 1.035, -0.43, 0.17, 1.06, -0.38, C.chrome);
  // the wicker basket on the bar, open at the top
  const x0 = -0.19, x1 = 0.19, y0 = 0.78, y1 = 1.0, z0 = -0.74, z1 = -0.47;
  t.box(x0, y0, z0, x1, y0 + 0.02, z1, C.basketB);
  for (let y = y0 + 0.02, k = 0; y < y1 - 0.01; y += 0.05, k++) {
    const c = k % 2 ? C.basket : C.basketB;
    t.box(x0, y, z0, x1, y + 0.045, z0 + 0.015, c); t.box(x0, y, z1 - 0.015, x1, y + 0.045, z1, c);
    t.box(x0, y, z0, x0 + 0.015, y + 0.045, z1, c); t.box(x1 - 0.015, y, z0, x1, y + 0.045, z1, c);
  }
  tube(t, [0, 0.8, -0.47], [0, 0.72, -0.45], 0.008, C.chrome);
  // mudguard over the front wheel
  for (let k = 0; k < 4; k++) {
    const q0 = -1.0 + k * 0.32, q1 = q0 + 0.32, rr = R + 0.05;
    tube(t, [0, R + Math.cos(q0) * rr, FRONT + Math.sin(q0) * rr], [0, R + Math.cos(q1) * rr, FRONT + Math.sin(q1) * rr], 0.028, C.paintB);
  }
  return t.a;
}
/** a spoked wheel about its axle (the origin), turning about x */
function wheel() {
  const t = new Tris(), N = 22;
  for (let k = 0; k < N; k++) {
    const q0 = (k / N) * Math.PI * 2, q1 = ((k + 1) / N) * Math.PI * 2;
    tube(t, [0, Math.cos(q0) * (R - 0.02), Math.sin(q0) * (R - 0.02)], [0, Math.cos(q1) * (R - 0.02), Math.sin(q1) * (R - 0.02)], 0.022, C.tyre);
    tube(t, [0, Math.cos(q0) * (R - 0.05), Math.sin(q0) * (R - 0.05)], [0, Math.cos(q1) * (R - 0.05), Math.sin(q1) * (R - 0.05)], 0.012, C.rim);
  }
  for (let k = 0; k < 16; k++) {
    const q = (k / 16) * Math.PI * 2, x = k % 2 ? 0.03 : -0.03;
    tube(t, [x, Math.cos(q + 0.3) * 0.03, Math.sin(q + 0.3) * 0.03], [0, Math.cos(q) * (R - 0.06), Math.sin(q) * (R - 0.06)], 0.0035, C.spoke);
  }
  tube(t, [-0.045, 0, 0], [0.045, 0, 0], 0.025, C.chrome);
  return t.a;
}
/** the chainring, cranks and pedals about the bottom bracket */
function cranks() {
  const t = new Tris();
  for (let k = 0; k < 10; k++) { const q0 = (k / 10) * Math.PI * 2, q1 = ((k + 1) / 10) * Math.PI * 2; tube(t, [0.045, Math.cos(q0) * 0.09, Math.sin(q0) * 0.09], [0.045, Math.cos(q1) * 0.09, Math.sin(q1) * 0.09], 0.008, C.chrome); }
  for (const s of [-1, 1]) {
    tube(t, [s * 0.06, 0, 0], [s * 0.07, -s * 0.17, 0], 0.012, C.chrome);
    t.box(s * 0.08 - 0.05, -s * 0.17 - 0.012, -0.045, s * 0.08 + 0.05, -s * 0.17 + 0.012, 0.045, C.pedal);
  }
  tube(t, [-0.07, 0, 0], [0.07, 0, 0], 0.016, C.chrome);
  return t.a;
}
const PARTS = { frame: frame(), front: front(), wheel: wheel(), cranks: cranks() };

export class Bike {
  /** where it stands (origin on the ground), its heading (the walker's yaw convention: forward is -sin, -cos) */
  x: number; y: number; z: number; yaw: number;
  /** speed (m/s), steering (rad), how far the wheels and the cranks have turned */
  v = 0; steer = 0; wheel = 0; crank = 0;
  constructor(at: { x: number; y: number; z: number; yaw: number }) { this.x = at.x; this.y = at.y; this.z = at.z; this.yaw = at.yaw; }
  get fwd() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)] as const; }
  /** where a rider sits (over the saddle) */
  get seat() { const [fx, fz] = this.fwd; return [this.x - fx * SADDLE, this.z - fz * SADDLE] as const; }
  /** pedal (fwd > 0), brake or back up slowly (fwd < 0), steer (right); then turn the heading by the steering */
  control(dt: number, fwd: number, right: number) {
    const want = fwd > 0.05 ? TOP * Math.min(1, fwd) : fwd < -0.05 ? (this.v > 0.2 ? 0 : -1.5) : 0;
    const acc = fwd > 0.05 ? PUSH : fwd < -0.05 ? BRAKE : 0.8; // (coasting slows it a little)
    this.v += Math.max(-acc * dt, Math.min(acc * dt, want - this.v));
    // the bar turns less the faster you go, so it stays rideable with a thumb
    const lim = STEER / (1 + Math.abs(this.v) * 0.18);
    this.steer += Math.max(-dt * 2.5, Math.min(dt * 2.5, right * lim - this.steer));
    this.yaw += (this.v * Math.tan(this.steer) / WB) * dt; // (WB is negative: steering right turns the heading right)
    if (fwd > 0.05) this.crank += dt * (2 + this.v * 0.9);
  }
  /** after the walker moved the rider: put the bike under them, turn the wheels by how far it went */
  follow(sx: number, sy: number, sz: number, dt: number) {
    const [fx, fz] = this.fwd, nx = sx + fx * SADDLE, nz = sz + fz * SADDLE;
    const moved = (nx - this.x) * fx + (nz - this.z) * fz;
    if (dt > 0 && Math.abs(moved) < Math.abs(this.v * dt) * 0.4) this.v *= 0.5; // ran into something
    this.wheel += moved / R; this.x = nx; this.z = nz; this.y = sy;
  }
}

/** the bike in the world as it stands now (7 floats a vertex, drawn smooth) */
export function bikeMesh(b: Bike) {
  let n = 0;
  for (const p of [PARTS.frame, PARTS.front, PARTS.wheel, PARTS.wheel, PARTS.cranks]) n += p.length / 6;
  const f = new Float32Array(n * 7), c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  let o = 0;
  const put = (src: number[], tf: (x: number, y: number, z: number) => [number, number, number]) => {
    for (let i = 0; i < src.length; i += 6, o += 7) {
      const [x, y, z] = tf(src[i]!, src[i + 1]!, src[i + 2]!);
      f[o] = b.x + x * c + z * s; f[o + 1] = b.y + y; f[o + 2] = b.z - x * s + z * c;
      f[o + 3] = src[i + 3]!; f[o + 4] = src[i + 4]!; f[o + 5] = src[i + 5]!; f[o + 6] = 41;
    }
  };
  const spin = (a: number) => { const ca = Math.cos(a), sa = Math.sin(a); return (x: number, y: number, z: number): [number, number, number] => [x, y * ca - z * sa, y * sa + z * ca]; };
  const sc = Math.cos(-b.steer), ss = Math.sin(-b.steer);
  const steer = (x: number, y: number, z: number): [number, number, number] => { const dz = z - PIVOT; return [x * sc + dz * ss, y, PIVOT - x * ss + dz * sc]; };
  const w = spin(-b.wheel), k = spin(-b.crank);
  put(PARTS.frame, (x, y, z) => [x, y, z]);
  put(PARTS.front, steer);
  put(PARTS.wheel, (x, y, z) => { const p = w(x, y, z); return steer(p[0], p[1] + R, p[2] + FRONT); });
  put(PARTS.wheel, (x, y, z) => { const p = w(x, y, z); return [p[0], p[1] + R, p[2] + REAR]; });
  put(PARTS.cranks, (x, y, z) => { const p = k(x, y, z); return [p[0], p[1] + 0.3, p[2] + 0.08]; });
  return f;
}

/** where a ray first meets the bike (its box), or Infinity */
export function rayBike(b: Bike, o: number[], d: number[]) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  // into the bike's own space
  const lx = (o[0]! - b.x) * c - (o[2]! - b.z) * s, lz = (o[0]! - b.x) * s + (o[2]! - b.z) * c, ly = o[1]! - b.y;
  const dx = d[0]! * c - d[2]! * s, dz = d[0]! * s + d[2]! * c, dy = d[1]!;
  const lo = [-0.35, 0, FRONT - R - 0.25], hi = [0.35, 1.1, REAR + R + 0.05], O = [lx, ly, lz], D = [dx, dy, dz];
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(D[k]!) < 1e-9) { if (O[k]! < lo[k]! || O[k]! > hi[k]!) return Infinity; continue; }
    let ta = (lo[k]! - O[k]!) / D[k]!, tb = (hi[k]! - O[k]!) / D[k]!;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
