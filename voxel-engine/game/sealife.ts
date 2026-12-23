/**
 * Life in the sea round the island: a pod of dolphins that leap as they go (and come to ride beside a moving
 * boat), a family of orcas cruising with their tall black fins out, two humpback whales far out that blow, roll,
 * show their flukes as they dive and now and then breach, and schools of small fish near the shore and in the
 * harbours. The schools show where to cast: you see them turning under the surface, the water over them ripples,
 * and every few seconds one jumps. A line cast into a school bites much sooner (`fishNear`). Far out past the edge
 * of the shelf, where only a deep-sea rod reaches, tuna "boil" at the surface with gulls over them; rays glide over
 * the sand in the shallows and sea turtles paddle about and come up to breathe.
 *
 * Each animal is one triangle list in its own frame (+x the head, y up), made once, and bent and placed on the
 * CPU every frame (whales and dolphins beat their flukes up and down, fish their tails side to side). Everything
 * is drawn into one reused buffer; animals far from you are skipped (fish past 70 m, the rest past 330 m), so a
 * frame is a few thousand triangles at most.
 */
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { K } from "./models";
import { OPEN_SEA } from "./boat";
import { SPECIES, catchModel, seaDepth } from "./catches";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];
const TAU = Math.PI * 2;

/** a growing vertex buffer, reused every frame */
class Buf {
  f = new Float32Array(7 * 30000); n = 0;
  room(k: number) { if (this.n + k > this.f.length) { const g = new Float32Array(Math.max(this.f.length * 2, this.n + k)); g.set(this.f.subarray(0, this.n)); this.f = g; } }
  get mesh() { return this.f.subarray(0, this.n); }
}

// ───────────────────────── bodies ─────────────────────────

type Body = { a: Float32Array; L: number };
/** a whale or dolphin: a long body, beak or head, dorsal fin, two flippers and flukes; `paint(lat, lon)` picks the
 * colour along the body (lat 0 head .. 1 tail; lon 0 back .. 0.5 belly) */
function cetacean(o: { L: number; ry: number; rz: number; paint: (lat: number, lon: number) => RGB; fin: number; finX: number; fluke: number; flukeC: RGB; flukeUnder?: RGB; pect: number; pectC: RGB; beak?: number; seg?: number; knobs?: RGB }): Body {
  const t = new Tris(), h = o.L / 2, top = o.paint(0.5, 0), seg = o.seg ?? 10;
  t.ellipsoid(0, 0, 0, h, o.ry, o.rz, 0, seg, o.paint, true);
  if (o.beak) t.ellipsoid(h * 0.98, -o.ry * 0.25, 0, o.beak, o.ry * 0.24, o.rz * 0.24, 0, 6, () => o.paint(0.02, 0.3), true);
  if (o.knobs) for (let k = 0; k < 7; k++) t.ellipsoid(h * (0.55 + 0.06 * (k % 3)), o.ry * 0.82, (k - 3) * o.rz * 0.13, o.ry * 0.09, o.ry * 0.06, o.ry * 0.09, 0, 4, () => o.knobs!);
  // dorsal fin: a swept triangle, both sides
  const fx = o.finX * h, fb = o.fin * 0.9, ft: V3 = [fx - fb * 0.75, o.ry * 0.75 + o.fin, 0];
  const f0: V3 = [fx + fb * 0.35, o.ry * 0.86, 0], f1: V3 = [fx - fb * 0.65, o.ry * 0.8, 0];
  for (const w of [-1, 1]) { const p: V3 = [f0[0], f0[1], w * 0.02], q: V3 = [f1[0], f1[1], w * 0.02]; t.tri(p, ft, q, top); t.tri(p, q, ft, top); }
  // flukes: two swept blades out to the sides at the tail
  const tx = -h * 0.98, s = o.fluke;
  for (const w of [-1, 1]) {
    const a: V3 = [tx + 0.1 * s, 0, 0], b: V3 = [tx - 0.45 * s, 0.02, w * s], c: V3 = [tx - 0.2 * s, 0, 0], u = o.flukeUnder ?? o.flukeC;
    t.tri([a[0], 0.01, a[2]], b, [c[0], 0.01, c[2]], o.flukeC); t.tri(a, c, b, u); t.tri([a[0], 0.01, a[2]], [c[0], 0.01, c[2]], b, o.flukeC); t.tri(a, b, c, u);
  }
  // flippers: long blades down and out from behind the head
  const px = h * 0.5, pl = o.pect;
  for (const w of [-1, 1]) {
    const a: V3 = [px, -o.ry * 0.45, w * o.rz * 0.7], b: V3 = [px - pl * 0.35, -o.ry * 0.95, w * (o.rz * 0.7 + pl)], c: V3 = [px - pl * 0.22, -o.ry * 0.55, w * o.rz * 0.6];
    t.tri(a, b, c, o.pectC); t.tri(a, c, b, o.pectC);
  }
  return { a: new Float32Array(t.a), L: o.L };
}
const lerp = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const DOLPHIN = cetacean({
  L: 2.3, ry: 0.27, rz: 0.25, fin: 0.32, finX: -0.05, fluke: 0.36, flukeC: hex("#69767f"), pect: 0.3, pectC: hex("#6d7984"), beak: 0.22,
  paint: (lat, lon) => { const b = Math.abs(lon - 0.5); return b < 0.17 ? hex("#e4e6e6") : b < 0.27 ? lerp(hex("#9aa6ae"), hex("#d0d4d6"), 0.4 + 0.3 * Math.sin(lat * 9)) : hex("#6b7882"); },
});
const ORCA = cetacean({
  L: 6.4, ry: 0.78, rz: 0.72, fin: 1.5, finX: 0.02, fluke: 1.0, flukeC: hex("#141618"), flukeUnder: hex("#ecebe6"), pect: 1.0, pectC: hex("#141618"), beak: 0,
  paint: (lat, lon) => {
    const b = Math.abs(lon - 0.5), side = Math.min(lon, 1 - lon);
    if (b < 0.2 && lat < 0.62) return hex("#f2f0ea"); // the white chin and belly
    if (lat > 0.12 && lat < 0.24 && side > 0.13 && side < 0.24) return hex("#f2f0ea"); // the eye patch
    if (lat > 0.42 && lat < 0.6 && side < 0.08) return hex("#7c8186"); // the grey saddle
    if (b < 0.1 && lat > 0.62 && lat < 0.78) return hex("#f2f0ea"); // the flank flash
    return hex("#16181b");
  },
});
const HUMPBACK = cetacean({
  L: 13, ry: 1.35, rz: 1.55, fin: 0.45, finX: -0.38, fluke: 2.2, flukeC: hex("#2a2f35"), flukeUnder: hex("#e3e1da"), pect: 4.2, pectC: hex("#dcdbd4"), knobs: hex("#3a4047"), seg: 12,
  paint: (lat, lon) => { const b = Math.abs(lon - 0.5); return b < 0.14 && lat < 0.55 ? (Math.floor(lon * 60) % 2 ? hex("#d8d6cf") : hex("#b9b8b2")) : b < 0.22 ? hex("#4b525a") : hex("#2c3238"); },
});
/** a small fish: a slim body seen from above and from the side, a tail (bright, so it shows through the water) */
function smallFish(L: number, back: RGB, side: RGB): Body {
  const t = new Tris(), h = L / 2, w = L * 0.11, d = L * 0.15;
  const n: V3 = [h, 0, 0], tl: V3 = [-h * 0.7, 0, 0];
  // the back (seen from above) and the flanks (seen from the side), each both ways round
  for (const s of [-1, 1]) {
    t.tri(n, [0, d * 0.4, s * w], tl, back); t.tri(n, tl, [0, d * 0.4, s * w], back);
    t.tri(n, [0, -d, s * w * 0.5], tl, side); t.tri(n, tl, [0, -d, s * w * 0.5], side);
  }
  t.tri(tl, [-h, d * 0.9, 0], [-h, -d * 0.9, 0], back); t.tri(tl, [-h, -d * 0.9, 0], [-h, d * 0.9, 0], back);
  return { a: new Float32Array(t.a), L };
}
/** (their silver flanks are pushed past white, like a flash of scales in the sun, so they show through the water) */
const bright = (h: string, k = 2.0): RGB => hex(h).map((v) => v * k) as unknown as RGB;
const FISH = [smallFish(0.5, bright("#5f9fc2", 1.2), bright("#e2f2f8")), smallFish(0.44, bright("#8fb7c9", 1.2), bright("#f0f6f8")), smallFish(0.56, bright("#d9b15a", 1.2), bright("#f7ecd0")),
  { a: catchModel(SPECIES.find((s) => s.shape === "tuna")!, 170), L: 1.7 }]; // (the last: tuna, out in the deep: the catch model)
const TUNA = 3;
/** a ray gliding over the sand: the catch model of the thornback (catches.ts), 70 cm */
const RAY: Body = { a: catchModel(SPECIES.find((s) => s.shape === "ray")!, 70), L: 0.7 };
/** a sea turtle: a domed shell over a pale plastron, a head and hind flippers; `turtleFlap` adds the front ones */
const TURTLE: Body = (() => {
  const t = new Tris(), shell = hex("#6b5a32"), scute = hex("#8a7442"), skin = hex("#8d8a6a"), eye = hex("#151515");
  t.ellipsoid(0, 0, 0, 0.45, 0.16, 0.36, 0, 12, (lat, lon) => (lat > 0.5 ? hex("#d9cfa4") : Math.floor(lat * 6 + lon * 10) % 2 ? shell : scute));
  t.ellipsoid(0.52, 0.02, 0, 0.13, 0.09, 0.09, 0, 8, () => skin, true);
  t.ellipsoid(0.6, 0.06, 0.06, 0.018, 0.018, 0.018, 0, 4, () => eye); t.ellipsoid(0.6, 0.06, -0.06, 0.018, 0.018, 0.018, 0, 4, () => eye);
  for (const w of [-1, 1]) { t.tri([-0.38, 0, w * 0.15], [-0.6, -0.02, w * 0.32], [-0.45, 0, w * 0.05], skin); t.tri([-0.38, 0, w * 0.15], [-0.45, 0, w * 0.05], [-0.6, -0.02, w * 0.32], skin); }
  return { a: new Float32Array(t.a), L: 1.0 };
})();
/** the turtle's front flippers, beating (`up` −0.6..0.6), placed where the turtle was just placed */
function turtleFlap(out: Buf, up: number) {
  const t = new Tris(), skin = hex("#8d8a6a"), c = Math.cos(up), s = Math.sin(up);
  for (const sd of [-1, 1]) {
    const root: V3 = [0.25, 0, sd * 0.3], tip: V3 = [-0.05, 0.5 * s, sd * (0.3 + 0.5 * c)], back: V3 = [0.05, 0, sd * 0.3];
    t.tri(root, tip, back, skin); t.tri(root, back, tip, skin);
  }
  FLIPS.a = new Float32Array(t.a);
  const p = LAST; place(FLIPS, out, p.x, p.y, p.z, p.yaw, 0, p.roll, 0, 0);
}
const FLIPS: Body = { a: new Float32Array(0), L: 1 };

/** a gull: a white body; its wings are added by `flap` */
const GULL: Body = (() => {
  const t = new Tris(), w = hex("#f4f3ef");
  t.ellipsoid(0, 0, 0, 0.2, 0.06, 0.06, 0, 6, (lat) => (lat < 0.12 ? hex("#e9b23a") : w), true);
  t.tri([-0.18, 0, 0], [-0.3, 0, 0.07], [-0.3, 0, -0.07], w);
  return { a: new Float32Array(t.a), L: 0.4 };
})();
/** the last gull's two wings, beating (`up` −0.5..0.5 radians): grey on top, black tips */
function flap(out: Buf, up: number) {
  // (placed where the gull's body was just placed: `place` keeps that in LAST)
  const t = new Tris(), g = hex("#b9bec4"), k = hex("#2a2a2a"), c = Math.cos(up), s = Math.sin(up);
  for (const sd of [-1, 1]) {
    const e: V3 = [0.02, 0.55 * s, sd * 0.55 * c], tip: V3 = [-0.12, 0.95 * s, sd * 0.95 * c];
    t.tri([0.08, 0, sd * 0.04], e, [-0.1, 0, sd * 0.04], g); t.tri([0.08, 0, sd * 0.04], [-0.1, 0, sd * 0.04], e, g);
    t.tri([0.02, e[1], e[2]], tip, [-0.08, e[1], e[2]], k); t.tri([0.02, e[1], e[2]], [-0.08, e[1], e[2]], tip, k);
  }
  WING.a = new Float32Array(t.a);
  const p = LAST; place(WING, out, p.x, p.y, p.z, p.yaw, 0, p.roll, 0, 0);
}
const WING: Body = { a: new Float32Array(0), L: 0.4 };
const LAST = { x: 0, y: 0, z: 0, yaw: 0, roll: 0 };

/** bend a body (flukes up and down, or a fish's tail side to side), turn it and put it in the world */
function place(b: Body, out: Buf, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, amp: number, ph: number, sideways = false) {
  LAST.x = x; LAST.y = y; LAST.z = z; LAST.yaw = yaw; LAST.roll = roll;
  const a = b.a, n = a.length / 6, h = b.L / 2, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  out.room(n * 7);
  const f = out.f; let o = out.n;
  for (let i = 0; i < a.length; i += 6) {
    let lx = a[i]!, ly = a[i + 1]!, lz = a[i + 2]!;
    if (lx < 0.1 * h) { const k = (0.1 * h - lx) / (1.1 * h), d = amp * k * k * Math.sin(ph - k * 2.2); if (sideways) lz += d; else ly += d; }
    const y1 = ly * cr - lz * sr, z1 = ly * sr + lz * cr; // roll about the body
    const x2 = lx * cp - y1 * sp, y2 = lx * sp + y1 * cp; // pitch: nose up
    f[o++] = x + x2 * cy + z1 * sy; f[o++] = y + y2; f[o++] = z - x2 * sy + z1 * cy;
    f[o++] = a[i + 3]!; f[o++] = a[i + 4]!; f[o++] = a[i + 5]!; f[o++] = 41;
  }
  out.n = o;
}
const fx = new Tris();
/** a ring of foam on the water (a splash, a fish's ripple) */
function foamRing(x: number, y: number, z: number, r: number, w: number, n = 14) {
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU, a1 = ((k + 1) / n) * TAU;
    fx.quad([x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], [x + Math.cos(a0) * (r + w), y, z + Math.sin(a0) * (r + w)], [x + Math.cos(a1) * (r + w), y, z + Math.sin(a1) * (r + w)], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], K.foam);
  }
}

// ───────────────────────── who swims where ─────────────────────────

/** a heading (unit, level) as the engine's yaw */
const yawOf = (hx: number, hz: number) => Math.atan2(-hz, hx);
type Splash = { x: number; z: number; t: number; big: number };
type School = { hx: number; hz: number; x: number; z: number; n: number; kind: number; ph: number; jumpAt: number; jump: { t: number; a: number; r: number } | null; ripples: { a: number; r: number; t: number }[] };
type Loop = { x: number; z: number; r: number; ph: number; sp: number };
type Pod = { x: number; z: number; hx: number; hz: number; speed: number; turn: number; wander: number };

export class SeaLife {
  private out = new Buf();
  private splashes: Splash[] = [];
  private schools: School[] = [];
  private dolphins: Pod = { x: 0, z: 0, hx: 1, hz: 0, speed: 3.6, turn: 0, wander: 0 };
  private orcas: Pod = { x: 0, z: 0, hx: 0, hz: 1, speed: 2.6, turn: 0, wander: 3 };
  private whales: (Pod & { ph: number; breachAt: number })[] = [];
  /** rays over the sand and turtles: each goes round its own loop */
  private rays: Loop[] = [];
  private turtles: Loop[] = [];
  private wy: number; private lim: number;
  /** `lake`: only the schools at `extra`, nothing that lives in the sea */
  constructor(private scene: Scene, extra: { x: number; z: number }[] = [], private lake = false) {
    this.wy = scene.waterY; this.lim = scene.half + OPEN_SEA * 0.7;
    const deep = (x: number, z: number, d: number) => scene.heightAt(x, z) < this.wy - d;
    // fish schools: just off the shore all round (where the shelf has dropped to 1–2 m), and in the harbours
    const homes: [number, number][] = extra.map((e) => [e.x, e.z]);
    for (let k = 0; !lake && k < 28 && homes.length < 14; k++) {
      const a = (k / 28) * TAU + 0.11, c = Math.cos(a), s = Math.sin(a);
      let r = 40;
      while (r < scene.half + 40 && !deep(c * r, s * r, 0.9)) r += 1; // out from the middle to where it is deep enough
      r += 5 + (k % 3) * 3;
      const x = c * r, z = s * r;
      if (!deep(x, z, 1.0) || homes.some(([hx, hz]) => Math.hypot(hx - x, hz - z) < 30)) continue;
      homes.push([x, z]);
    }
    homes.forEach(([x, z], i) => this.schools.push({ hx: x, hz: z, x, z, n: 18 + (i % 3) * 3, kind: i % 3, ph: i * 1.7, jumpAt: 1 + (i % 4), jump: null, ripples: [] }));
    // tuna boils: out in the deep (over 14 m of water, past the edge of the shelf), one to each side
    for (let k = 0; !lake && k < 4; k++) {
      const a = (k / 4) * TAU + 0.6, c = Math.cos(a), s = Math.sin(a);
      let r = scene.half;
      while (r < scene.half + 140 && seaDepth(scene, c * r, s * r) < 14) r += 2;
      const x = c * (r + 6), z = s * (r + 6);
      this.schools.push({ hx: x, hz: z, x, z, n: 9, kind: TUNA, ph: k * 2.3, jumpAt: 2 + k, jump: null, ripples: [] });
    }
    // rays and turtles in the shallows off the shore (1.3–3 m of water)
    for (let k = 0; !lake && k < 10 && this.rays.length + this.turtles.length < 6; k++) {
      const a = (k / 10) * TAU + 0.37, c = Math.cos(a), s = Math.sin(a);
      let r = 20;
      while (r < scene.half + 20 && !deep(c * r, s * r, 1.3)) r += 1;
      if (!deep(c * r, s * r, 1.3) || deep(c * r, s * r, 3.2)) continue;
      (k % 2 ? this.turtles : this.rays).push({ x: c * r, z: s * r, r: 3 + (k % 3) * 1.5, ph: k * 1.9, sp: 0.12 + (k % 3) * 0.03 });
    }
    if (lake) return;
    // the pods start out at sea, south of the island where the boats go
    const R = scene.half + 12;
    Object.assign(this.dolphins, { x: -30, z: R });
    Object.assign(this.orcas, { x: R, z: R * 0.4, hx: -0.4, hz: 0.9 });
    this.whales.push({ x: -R - 50, z: R * 0.6 + 40, hx: 0.6, hz: 0.8, speed: 1.4, turn: 0, wander: 7, ph: 0, breachAt: 40 });
    this.whales.push({ x: R + 60, z: -R * 0.3, hx: -0.2, hz: 1, speed: 1.2, turn: 0, wander: 11, ph: 9, breachAt: 95 });
  }

  /** how close to a school of fish (1 in it, 0 none within 14 m), for what bites */
  fishNear(x: number, z: number) {
    let best = 0;
    for (const s of this.schools) best = Math.max(best, 1 - Math.max(0, Math.hypot(s.x - x, s.z - z) - 3) / 11);
    return best;
  }
  /** the nearest school's middle (for hints; not the tuna out in the deep) */
  nearestSchool(x: number, z: number) {
    let b: School | null = null, d = Infinity;
    for (const s of this.schools) { const e = Math.hypot(s.x - x, s.z - z); if (s.kind !== TUNA && e < d) { d = e; b = s; } }
    return b ? { x: b.x, z: b.z, d } : null;
  }

  /** steer a pod over open water: wander, keep off the shallows and inside the sea, go toward `to` if given */
  private steer(p: Pod, dt: number, t: number, minDepth: number, ring: [number, number], to?: [number, number] | null) {
    let want = Math.sin(t * 0.05 + p.wander) * 0.18;
    const ax = p.x + p.hx * 14, az = p.z + p.hz * 14, R = Math.hypot(p.x, p.z);
    const shallow = this.scene.heightAt(ax, az) > this.wy - minDepth;
    const side = (tx: number, tz: number) => { const c = p.hx * tz - p.hz * tx; return c > 0 ? 1 : -1; }; // which way to turn toward (tx, tz)
    if (to) { const dx = to[0] - p.x, dz = to[1] - p.z, l = Math.hypot(dx, dz) || 1, dot = (p.hx * dx + p.hz * dz) / l; want = side(dx, dz) * Math.min(0.6, (1 - dot) * 0.9); }
    else if (R > ring[1]) want = side(-p.x, -p.z) * 0.25; // back in toward the island
    else if (R < ring[0]) want = side(p.x, p.z) * 0.25; // out away from it
    if (shallow) want = side(p.x, p.z) * 0.6; // too shallow ahead: turn out to sea
    p.turn += (want - p.turn) * Math.min(1, dt * 1.5);
    const a = p.turn * dt, c = Math.cos(a), s = Math.sin(a), hx = p.hx * c - p.hz * s, hz = p.hx * s + p.hz * c;
    p.hx = hx; p.hz = hz;
    p.x += p.hx * p.speed * dt; p.z += p.hz * p.speed * dt;
    p.x = Math.max(-this.lim, Math.min(this.lim, p.x)); p.z = Math.max(-this.lim, Math.min(this.lim, p.z));
  }

  /**
   * Move everyone on and draw them. `eye`: where you are (far things are skipped); `boat`: a boat moving out at sea
   * (the dolphins come to ride beside it). Returns the frame's mesh (7-float vertices; valid until the next call).
   */
  update(dt: number, t: number, eye: number[], boat: { x: number; z: number; fx: number; fz: number; speed: number } | null) {
    const out = this.out, wy = this.wy; out.n = 0; fx.a = [];
    const near = (x: number, z: number, r: number) => Math.hypot(x - eye[0]!, z - eye[2]!) < r;

    // the dolphins: five abreast, each leaping in turn; they come to a boat that is moving at sea
    const pod = this.dolphins, rideTo = boat && Math.abs(boat.speed) > 1 && Math.hypot(boat.x - pod.x, boat.z - pod.z) < 90 && this.scene.heightAt(boat.x, boat.z) < wy - 1.8
      ? [boat.x + boat.fx * 7, boat.z + boat.fz * 7] as [number, number] : null;
    pod.speed += ((rideTo ? Math.max(3, Math.abs(boat!.speed) + 0.4) : 3.6) - pod.speed) * Math.min(1, dt);
    this.steer(pod, dt, t, 1.8, [this.scene.half - 10, this.scene.half + 80], rideTo);
    if (near(pod.x, pod.z, 330)) for (let i = 0; i < 5; i++) {
      const side = (i - 2) * 2.2, back = Math.abs(i - 2) * 1.6 + Math.sin(t * 0.7 + i) * 0.6;
      const x = pod.x - pod.hz * side - pod.hx * back, z = pod.z + pod.hx * side - pod.hz * back;
      const P = 3.2 + i * 0.37, f = ((t + i * 1.13) % P) / P, LEAP = 0.34;
      let y = wy - 0.75 + 0.12 * Math.sin(t * 2 + i), vy = 0;
      if (f < LEAP) { const k = f / LEAP; y = wy - 0.75 + Math.sin(Math.PI * k) * 2.0; vy = (Math.cos(Math.PI * k) * Math.PI * 2.0) / (LEAP * P); }
      if (f < LEAP && (f + dt / P >= LEAP || f < dt / P)) this.splashes.push({ x, z, t: 0, big: 0.6 });
      place(DOLPHIN, out, x, y, z, yawOf(pod.hx, pod.hz), Math.atan2(vy, pod.speed) * 0.9, Math.sin(t * 0.8 + i) * 0.1, 0.12, t * 7 + i);
    }

    // the orcas: a big bull, a cow and a calf, surfacing together to breathe and slipping under again
    const orc = this.orcas;
    this.steer(orc, dt, t, 2.0, [this.scene.half + 10, this.scene.half + 120]);
    if (near(orc.x, orc.z, 330)) [[0, 0, 1.15], [-3.5, 5, 1], [3, 7, 0.6]].forEach(([side, back, sc], i) => {
      const x = orc.x - orc.hz * side! - orc.hx * back!, z = orc.z + orc.hx * side! - orc.hz * back!;
      const P = 10, f = ((t + i * 0.8) % P) / P, up = f < 0.5 ? Math.sin((Math.PI * f) / 0.5) : 0;
      const y = wy - 1.25 * sc! + up * 0.85 * sc! - (f >= 0.5 ? 0.6 * Math.sin((Math.PI * (f - 0.5)) / 0.5) : 0);
      const pitch = f < 0.5 ? Math.cos((Math.PI * f) / 0.5) * 0.12 : -Math.cos((Math.PI * (f - 0.5)) / 0.5) * 0.05;
      if (f < 0.5 && f > 0.1 && Math.random() < dt * 4) this.splashes.push({ x: x + orc.hx * 2.5 * sc!, z: z + orc.hz * 2.5 * sc!, t: 0.3, big: 0.4 });
      placeScaled(ORCA, out, sc!, x, y, z, yawOf(orc.hx, orc.hz), pitch, 0, 0.25 * sc!, t * 3 + i);
    });

    // the humpbacks: far out; a slow roll at the surface with a blow, then the flukes go up as it dives; now and then a breach
    for (const w of this.whales) {
      this.steer(w, dt, t, 2.0, [this.scene.half + 40, this.scene.half + 200]);
      if (!near(w.x, w.z, 360)) continue;
      w.ph += dt;
      const P = 26, f = (w.ph % P) / P, yaw = yawOf(w.hx, w.hz);
      let y = wy - 1.9, pitch = 0, roll = Math.sin(w.ph * 0.3) * 0.08, amp = 0.5;
      if (w.ph > w.breachAt && w.ph < w.breachAt + 5) { // the breach: up and out on its side, and down with a crash
        const k = (w.ph - w.breachAt) / 5;
        y = wy - 2 + Math.sin(Math.PI * Math.min(1, k * 1.3)) * 7.5; pitch = 1.25 * Math.cos(Math.PI * Math.min(1, k * 1.25)); roll = k * 1.6; amp = 0.2;
        if (k > 0.72 && k - dt / 5 <= 0.72) this.splashes.push({ x: w.x, z: w.z, t: 0, big: 4 });
        if (k < 0.08) this.splashes.push({ x: w.x + w.hx * 5, z: w.z + w.hz * 5, t: 0.4, big: 1.5 });
      } else if (f < 0.45) { // rolling at the surface: the back and the small fin show
        const k = f / 0.45; y = wy - 1.55 + Math.sin(Math.PI * k) * 0.75; pitch = Math.cos(Math.PI * k) * 0.06;
        if (k < 0.12) spout(w.x + w.hx * 3.5, wy + 0.5, w.z + w.hz * 3.5, k / 0.12);
      } else if (f < 0.62) { // the dive: the head goes down and the flukes rise out of the water
        const k = (f - 0.45) / 0.17; pitch = -Math.sin(Math.PI * k * 0.5) * 0.75; y = wy - 1.3 - k * 1.2; amp = 0.9;
      } else y = wy - 5; // deep (out of sight)
      if (w.ph > w.breachAt + 5) w.breachAt = w.ph + 70 + Math.random() * 60;
      place(HUMPBACK, out, w.x, y, w.z, yaw, pitch, roll, amp, w.ph * 1.1);
    }

    // the fish schools: a ball of fish turning just under the surface; the water ripples over them; one jumps
    for (const s of this.schools) {
      s.ph += dt;
      s.x = s.hx + Math.cos(s.ph * 0.09) * 4; s.z = s.hz + Math.sin(s.ph * 0.13) * 3;
      const big = s.kind === TUNA ? 2.6 : 1;
      if (!near(s.x, s.z, 70 * big)) continue;
      const kind = FISH[s.kind]!, dir = s.kind === 1 ? -1 : 1;
      for (let i = 0; i < s.n; i++) {
        const r = (0.7 + ((i * 7) % 5) * 0.3) * big, a = s.ph * (0.55 + (i % 3) * 0.08) * dir + (i / s.n) * TAU, dep = 0.1 + ((i * 5) % 4) * 0.05;
        const x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r * 0.8, tx = -Math.sin(a) * dir, tz = Math.cos(a) * 0.8 * dir;
        place(kind, out, x, wy - dep + 0.05 * Math.sin(s.ph * 2 + i), z, yawOf(tx, tz), 0, 0, 0.05, s.ph * 14 + i, true);
      }
      // nervous water: little rings where they touch the surface
      if (Math.random() < dt * 5) s.ripples.push({ a: Math.random() * TAU, r: Math.random() * 1.8 * big, t: 0 });
      s.ripples = s.ripples.filter((p) => (p.t += dt) < 1.1);
      for (const p of s.ripples) foamRing(s.x + Math.cos(p.a) * p.r, wy + 0.012, s.z + Math.sin(p.a) * p.r, (0.05 + p.t * 0.35) * big, 0.025 * (1.1 - p.t) * big, 10);
      // and one jumps clear every few seconds
      if (!s.jump && s.ph > s.jumpAt) s.jump = { t: 0, a: Math.random() * TAU, r: Math.random() * 1.5 * big };
      if (s.jump) {
        const j = s.jump, k = (j.t += dt) / (0.55 * Math.sqrt(big)), x0 = s.x + Math.cos(j.a) * j.r, z0 = s.z + Math.sin(j.a) * j.r;
        const x = x0 + Math.cos(j.a + 1.2) * k * 0.8 * big, z = z0 + Math.sin(j.a + 1.2) * k * 0.8 * big;
        place(kind, out, x, wy + Math.sin(Math.PI * Math.min(1, k)) * 0.45 * big, z, yawOf(Math.cos(j.a + 1.2), Math.sin(j.a + 1.2)), Math.cos(Math.PI * Math.min(1, k)) * 0.9, 0, 0.08, s.ph * 20, true);
        if (k >= 1) { this.splashes.push({ x, z, t: 0, big: 0.15 * big * big }); s.jump = null; s.jumpAt = s.ph + 1.5 + Math.random() * 2.5; }
      }
    }
    // rays glide in slow loops just over the sand, their wings rippling; turtles paddle under the surface and come up to breathe
    for (const r of this.rays) {
      r.ph += dt * r.sp;
      const a = r.ph, x = r.x + Math.cos(a) * r.r, z = r.z + Math.sin(a) * r.r;
      if (!near(x, z, 45)) continue;
      place(RAY, out, x, this.scene.heightAt(x, z) + 0.09, z, yawOf(-Math.sin(a), Math.cos(a)), 0, Math.sin(t * 1.3 + r.ph * 9) * 0.12, 0.04, t * 4);
    }
    for (const tu of this.turtles) {
      tu.ph += dt * tu.sp;
      const a = tu.ph, x = tu.x + Math.cos(a) * tu.r * 1.6, z = tu.z + Math.sin(a) * tu.r * 1.6;
      if (!near(x, z, 70)) continue;
      const f = (t * 0.05 + tu.ph) % 1, up = f < 0.12 ? Math.sin((f / 0.12) * Math.PI) : 0; // up to breathe now and then
      const floor = this.scene.heightAt(x, z) + 0.35, y = Math.max(floor, wy - 0.7 + up * 0.62);
      place(TURTLE, out, x, y, z, yawOf(-Math.sin(a), Math.cos(a)), up > 0 ? 0.15 : 0, 0, 0, 0);
      turtleFlap(out, Math.sin(t * 2.2 + tu.ph * 5) * 0.55);
      if (up > 0.95 && Math.random() < dt * 3) this.splashes.push({ x: x + Math.cos(a + 1.57) * 0.5, z: z + Math.sin(a + 1.57) * 0.5, t: 0.5, big: 0.3 });
    }
    // gulls wheel over every school: you see them from far off, and they show where the fish are
    for (const s of this.schools) {
      if (!near(s.x, s.z, s.kind === TUNA ? 260 : 160)) continue;
      for (let i = 0; i < 2; i++) {
        const a = s.ph * (0.35 + i * 0.12) + i * 2.6, r = 3.5 + i * 1.5, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        place(GULL, out, x, wy + 5 + i * 1.3 + Math.sin(s.ph * 0.7 + i) * 0.6, z, yawOf(-Math.sin(a), Math.cos(a)), 0, 0.35, 0, 0);
        flap(out, Math.sin(s.ph * (5 + i)) * 0.5);
      }
    }

    // splashes: foam rings spreading on the water
    this.splashes = this.splashes.filter((p) => (p.t += dt) < 1.4);
    for (const p of this.splashes) if (near(p.x, p.z, 330)) { const k = p.t / 1.4; foamRing(p.x, wy + 0.015, p.z, p.big * (0.3 + k * 1.6), p.big * 0.25 * (1 - k) + 0.02); }

    // the foam and spray are ordinary 6-float triangles: put them in as they are
    const a = fx.a; out.room((a.length / 6) * 7);
    for (let i = 0; i < a.length; i += 6) { const f = out.f, o = out.n; f[o] = a[i]!; f[o + 1] = a[i + 1]!; f[o + 2] = a[i + 2]!; f[o + 3] = a[i + 3]!; f[o + 4] = a[i + 4]!; f[o + 5] = a[i + 5]!; f[o + 6] = 41; out.n += 7; }
    return out.mesh;
  }
}

/** an animal drawn bigger or smaller than its model (the orca calf, the bull) */
function placeScaled(b: Body, out: Buf, k: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, amp: number, ph: number) {
  if (k === 1) { place(b, out, x, y, z, yaw, pitch, roll, amp, ph); return; }
  let s = SCALED.get(b)?.get(k);
  if (!s) { const a = b.a.slice(); for (let i = 0; i < a.length; i += 6) { a[i] = a[i]! * k; a[i + 1] = a[i + 1]! * k; a[i + 2] = a[i + 2]! * k; } s = { a, L: b.L * k }; if (!SCALED.has(b)) SCALED.set(b, new Map()); SCALED.get(b)!.set(k, s); }
  place(s, out, x, y, z, yaw, pitch, roll, amp, ph);
}
const SCALED = new Map<Body, Map<number, Body>>();

/** a whale's blow: a column of spray that rises and spreads, `k` 0..1 through it */
function spout(x: number, y: number, z: number, k: number) {
  const mist: RGB = [1.25, 1.27, 1.3];
  for (let i = 0; i < 6; i++) {
    const h = k * 4.5 * (0.5 + i / 10), r = 0.25 + k * (0.5 + i * 0.12);
    fx.ellipsoid(x + Math.sin(i * 2.1) * 0.25 * k, y + h, z + Math.cos(i * 1.7) * 0.25 * k, r, r * 1.2, r, i, 5, () => mist);
  }
}
