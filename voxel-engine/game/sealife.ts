/**
 * Life in the sea round the island: a pod of dolphins that leap as they go (and come to ride beside a moving
 * boat), a family of orcas cruising with their tall black fins out, two humpback whales far out that blow, roll,
 * show their flukes as they dive and now and then breach, and schools of small fish near the shore and in the
 * harbours. The schools show where to cast: you see them turning under the surface, the water over them ripples,
 * and every few seconds one jumps. A line cast into a school bites much sooner (`fishNear`). Far out past the edge
 * of the shelf, where only a deep-sea rod reaches, tuna "boil" at the surface with gulls over them; rays glide over
 * the sand in the shallows and sea turtles paddle about and come up to breathe.
 *
 * In a land with a food web of its own (`wild`: layout.ts `fishery`, medieval/ecology.ts) they live off one another (`hunts`): where there are
 * few fish there are few schools, and few that follow them. Dolphins round up a school and whales come up through one, tuna
 * chase the small ones, and orcas go for the tuna and for any seal in the water. A school that is hunted has gulls over it, moves
 * off, and is gone when it is eaten up.
 *
 * Each animal is one triangle list in its own frame (+x the head, y up), made once (the big ones in sea-bodies.ts), and bent and placed on the
 * CPU every frame (whales and dolphins beat their flukes up and down, fish their tails side to side). Everything
 * is drawn into one reused buffer; animals far from you are skipped (fish past 70 m, the rest past 330 m), so a
 * frame is a few thousand triangles at most.
 */
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { K } from "./models";
import { OPEN_SEA } from "./boat";
import { writeSoft } from "../farm/soft";
import { TURTLE_SKIN, dolphinBody, humpbackBody, orcaBody, turtleBody, type Body } from "./sea-bodies";
import type { Fishery } from "./layout";
import { SPECIES, catchModel, seaDepth, type Water } from "./catches";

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

const DOLPHIN = dolphinBody(), ORCA = orcaBody(), HUMPBACK = humpbackBody();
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
/** a sea turtle (its front flippers are added by `turtleFlap`) */
const TURTLE = turtleBody();
/** the turtle's front flippers, rowing (`ph`: the stroke; `pull`: how hard), placed where the turtle was just placed:
 * raised with the tip trailing, then swept down and back */
function turtleFlap(out: Buf, ph: number, pull: number) {
  const t = new Tris(), up = Math.sin(ph) * 0.6 * pull + 0.05, sweep = Math.cos(ph) * 0.3 * pull - 0.3, lag = Math.sin(ph - 0.9) * 0.45 * pull;
  for (const sd of [-1, 1]) {
    const rows: [number, number, number, number][] = [[0, 0.09, -0.08, 0.018], [0.22, 0.09, -0.07, 0.014], [0.42, 0.01, -0.07, 0.008], [0.52, -0.07, -0.08, 0.001]];
    const at = (r: number, x: number, y: number): V3 => { const a = Math.min(r, 0.22), b = r - a, h = up + lag; return [0.2 + r * sweep + x, a * Math.sin(up) + b * Math.sin(h) + y, sd * (0.24 + (a * Math.cos(up) + b * Math.cos(h)) * Math.cos(sweep))]; };
    for (let i = 0; i + 1 < rows.length; i++) {
      const [r0, f0, b0, h0] = rows[i]!, [r1, f1, b1, h1] = rows[i + 1]!, f = at(r0, f0, 0), F = at(r1, f1, 0), b = at(r0, b0, 0), B = at(r1, b1, 0), u = at(r0, f0 * 0.6 + b0 * 0.4, h0), U = at(r1, f1 * 0.6 + b1 * 0.4, h1), l = at(r0, f0 * 0.6 + b0 * 0.4, -h0), L = at(r1, f1 * 0.6 + b1 * 0.4, -h1);
      for (const q of [[f, u, U, F], [u, b, B, U], [F, L, l, f], [L, B, b, l]] as [V3, V3, V3, V3][]) { if (sd > 0) t.quad(q[0], q[1], q[2], q[3], TURTLE_SKIN); else t.quad(q[3], q[2], q[1], q[0], TURTLE_SKIN); }
    }
  }
  FLIPS.a = new Float32Array(t.a);
  const p = LAST; place(FLIPS, out, p.x, p.y, p.z, p.yaw, p.pitch, p.roll, 0, 0);
}
const FLIPS: Body = { a: new Float32Array(0), L: 1 };

/** a gull: a plump white body with a round head, a yellow bill and a fan of a tail; its wings are added by `flap` */
const GULL: Body = (() => {
  const t = new Tris(), w = hex("#f7f5ef"), g = hex("#c3c9d0"), y = hex("#eeb23c"), eye = hex("#1d1b1a");
  t.ellipsoid(-0.02, 0, 0, 0.24, 0.1, 0.1, 0, 8, (_lat, lon) => (lon < 0.16 || lon > 0.84 ? g : w), true);
  t.ellipsoid(0.2, 0.05, 0, 0.09, 0.082, 0.08, 0, 7, () => w, true);
  t.ellipsoid(0.295, 0.036, 0, 0.05, 0.02, 0.019, 0, 5, () => y, true);
  for (const s of [-1, 1]) t.ellipsoid(0.238, 0.066, s * 0.066, 0.017, 0.021, 0.012, 0, 5, () => eye);
  for (const [a, b] of [[-0.085, 0], [0, 0.085]] as const) { const r: V3 = [-0.19, 0.012, 0], p: V3 = [-0.36, 0.01, a], q: V3 = [-0.36, 0.01, b]; t.tri(r, p, q, w); t.tri(r, q, p, w); }
  // its feet, trailing under the tail
  for (const s of [-1, 1]) { const p: V3 = [-0.12, -0.062, s * 0.03], q: V3 = [-0.25, -0.052, s * 0.022], r: V3 = [-0.25, -0.05, s * 0.05]; t.tri(p, q, r, y); t.tri(p, r, q, y); }
  return { a: new Float32Array(t.a), L: 0.4 };
})();
/** the last gull's two wings. Each bends at the wrist: `up` is how high the arm is raised (radians), `hand` how far the
 * outer half bends from it (it lags behind the arm on a beat; held out flat and drooping a little in a glide) */
function flap(out: Buf, up: number, hand: number) {
  // (placed where the gull's body was just placed: `place` keeps that in LAST)
  const t = new Tris(), g = hex("#c3c9d0"), k = hex("#2f3034"), w = hex("#f7f5ef"), TH = 0.012;
  for (const sd of [-1, 1]) {
    // points along the wing: how far out, and where its fore and hind edges lie
    const at = (r: number, x: number, dy = 0): V3 => { const a = Math.min(r, 0.42), b = Math.max(0, r - 0.42), h = up + hand; return [x, 0.045 + a * Math.sin(up) + b * Math.sin(h) + dy, sd * (0.045 + a * Math.cos(up) + b * Math.cos(h))]; };
    const rows: [number, number, number][] = [[0, 0.115, -0.1], [0.22, 0.15, -0.085], [0.42, 0.165, -0.06], [0.68, 0.09, -0.09], [0.86, 0.0, -0.13], [1.0, -0.12, -0.165]];
    for (let i = 0; i + 1 < rows.length; i++) {
      const [r0, f0, b0] = rows[i]!, [r1, f1, b1] = rows[i + 1]!, top = i > 3 ? k : g, under = i > 3 ? k : w;
      const a = at(r0, f0), b = at(r1, f1), c = at(r1, b1), d = at(r0, b0), A = at(r0, f0, -TH), B = at(r1, f1, -TH), C = at(r1, b1, -TH), D = at(r0, b0, -TH);
      if (sd > 0) { t.quad(a, d, c, b, top); t.quad(A, B, C, D, under); } else { t.quad(a, b, c, d, top); t.quad(A, D, C, B, under); }
    }
  }
  WING.a = new Float32Array(t.a);
  const p = LAST; place(WING, out, p.x, p.y, p.z, p.yaw, p.pitch, p.roll, 0, 0);
}
const WING: Body = { a: new Float32Array(0), L: 0.4 };
const LAST = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

/** bend a body (flukes up and down, or a fish's tail side to side), turn it and put it in the world */
function place(b: Body, out: Buf, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, amp: number, ph: number, sideways = false) {
  LAST.x = x; LAST.y = y; LAST.z = z; LAST.yaw = yaw; LAST.pitch = pitch; LAST.roll = roll;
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
  if (b.n) { // softly lit: its normals, turned the same way
    const X = -cr * sp, Z = sr * sp;
    writeSoft(b.n, [cp * cy, sp, -cp * sy, X * cy + sr * sy, cr * cp, -X * sy + sr * cy, Z * cy + cr * sy, -sr * cp, -Z * sy + cr * cy], f, out.n);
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
type School = { hx: number; hz: number; x: number; z: number; n: number; kind: number; ph: number; jumpAt: number; jump: { t: number; a: number; r: number } | null; ripples: { a: number; r: number; t: number }[]; /** how many it had, how long it has been hunted for yet (s), and (tuna) how long till they are hungry again (s) */ full?: number; busy?: number; rest?: number };
type Loop = { x: number; z: number; r: number; ph: number; sp: number };
type Pod = { x: number; z: number; hx: number; hz: number; speed: number; turn: number; wander: number; /** nowhere near (`follow`) */ gone?: boolean; /** till when it stays, and when it may come again (`now`) */ till?: number; back?: number; /** how long till it is hungry again, how long it has been after what it is after, and till its next mouthful (s) */ rest?: number; after?: number; bite?: number };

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
  /**
   * `water`: set in a land too big to fill (medieval/): which kind of water a place is. The schools at `extra` stay
   * where they are; the rest, and everything that lives in the sea, is kept near whoever is there to see it (`follow`).
   */
  constructor(private scene: Scene, extra: { x: number; z: number }[] = [], private water?: (x: number, z: number) => Water, private wild?: () => Fishery | undefined) {
    const lake = !!water;
    this.wy = scene.waterY; this.lim = (scene.reach ?? scene.half) + OPEN_SEA * 0.7;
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
    if (lake) { this.fixed = homes.length; for (const [x, z, p] of [[0, 0, 3], [0, 0, 40]] as const) this.whales.push({ x, z, hx: 1, hz: 0, speed: 1.3, turn: 0, wander: p, ph: p, breachAt: p + 30, gone: true }); this.dolphins.gone = this.orcas.gone = true; return; }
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
  /** every school, for the chart; the tuna too when asked */
  shoals(tuna: boolean) { return this.schools.filter((s) => tuna || s.kind !== TUNA).map((s) => ({ x: s.x, z: s.z, tuna: s.kind === TUNA })); }
  /** which pods are about just now */
  about() { return { dolphin: !this.dolphins.gone, orca: !this.orcas.gone, whale: this.whales.some((w) => !w.gone) }; }
  /** the nearest school's middle (for hints; not the tuna out in the deep) */
  nearestSchool(x: number, z: number) {
    let b: School | null = null, d = Infinity;
    for (const s of this.schools) { const e = Math.hypot(s.x - x, s.z - z); if (s.kind !== TUNA && e < d) { d = e; b = s; } }
    return b ? { x: b.x, z: b.z, d } : null;
  }

  // ── a big land: life kept near you ──
  private now = 0; private fixed = 0; private followT = 0; private n = 0;
  /** open sea all round, deep enough for the pods (never a lake, a river or a cove) */
  private roomy(x: number, z: number, r = 26) {
    for (let k = 0; k < 7; k++) { const a = (k / 6) * TAU, d = k === 6 ? 0 : r, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (this.scene.heightAt(X, Z) > this.wy - 5 || this.water!(X, Z) !== "sea") return false; }
    return true;
  }
  /** what kind of water is nearest (within some 60 m), if any is */
  waterNear(x: number, z: number): Water | undefined {
    for (let r = 0; r <= 60; r += 10) for (let k = 0; k < (r ? 10 : 1); k++) { const X = x + Math.cos((k / 10) * TAU) * r, Z = z + Math.sin((k / 10) * TAU) * r; if (this.scene.heightAt(X, Z) < this.wy - 0.4) return this.water!(X, Z); }
    return undefined;
  }
  private follow(dt: number, ex: number, ez: number) {
    if ((this.followT -= dt) > 0) return;
    this.followT = 1.2;
    const far = (o: { x: number; z: number }) => Math.hypot(o.x - ex, o.z - ez), deep = (x: number, z: number, d: number) => this.scene.heightAt(x, z) < this.wy - d;
    const some = (near: number, wide: number): [number, number] => { const a = Math.random() * TAU, r = near + Math.random() * wide; return [ex + Math.cos(a) * r, ez + Math.sin(a) * r]; };
    this.schools = this.schools.filter((s, i) => i < this.fixed || far(s) < 260);
    this.rays = this.rays.filter((o) => far(o) < 160); this.turtles = this.turtles.filter((o) => far(o) < 160);
    const web = this.wild?.(), many = web ? Math.round(6 * Math.min(1, web.stock(ex, ez) / 0.6)) : 6;
    for (let k = 0, on = this.schools.filter((s) => far(s) < 170).length; k < 14 && on < many; k++) {
      const [x, z] = some(k < 5 ? 12 : 40, k < 5 ? 40 : 110), tuna = deep(x, z, 8) && this.n % 4 === 3 && this.schools.filter((s) => s.kind === TUNA && far(s) < 200).length < 2 && this.water!(x, z) === "sea" && (!web || Math.random() < web.waters(x, z).big * 1.3);
      if (!deep(x, z, 1) || ![0, 1, 2, 3].every((q) => deep(x + [5, -5, 0, 0][q]!, z + [0, 0, 5, -5][q]!, 0.7)) || this.schools.some((s) => Math.hypot(s.x - x, s.z - z) < (tuna ? 45 : 30))) continue;
      const i = this.n++; on++;
      this.schools.push({ hx: x, hz: z, x, z, n: tuna ? 9 : Math.round((16 + (i % 3) * 3) * (web ? 0.5 + 0.6 * Math.min(1, web.stock(x, z)) : 1)), kind: tuna ? TUNA : i % 3, ph: i * 1.7, jumpAt: i * 1.7 + 1 + (i % 4), jump: null, ripples: [] });
    }
    for (let k = 0; k < 6 && this.rays.length + this.turtles.length < 5; k++) {
      const [x, z] = some(15, 80); if (this.water!(x, z) !== "sea" || !deep(x, z, 1.3) || deep(x, z, 3.2)) continue;
      if (web) { const w = web.waters(x, z); if (Math.random() > (this.n % 2 ? w.green : w.fish) * 1.5) { this.n++; continue; } } // (turtles live on the weed, rays on what is in the sand)
      const i = this.n++; (i % 2 ? this.turtles : this.rays).push({ x, z, r: 3 + (i % 3) * 1.5, ph: i * 1.9, sp: 0.12 + (i % 3) * 0.03 });
    }
    // the pods come up out at sea, some way off; one that is left behind, or has run out of deep water, is gone until then
    const apart = (p: Pod) => ![this.dolphins, this.orcas, ...this.whales].some((o) => o !== p && !o.gone && Math.hypot(o.x - p.x, o.z - p.z) < 45);
    for (const p of [this.dolphins, this.orcas, ...this.whales]) {
      if (!p.gone && (far(p) > 420 || !this.roomy(p.x, p.z, 12))) p.gone = true;
      for (let k = 0; p.gone && k < 6; k++) {
        const [x, z] = some(80, 200); if (!this.roomy(x, z)) continue;
        if (web) { // (where there is little for them they come seldom, and soon leave)
          if (this.now < (p.back ?? 0)) break; const share = web.waters(x, z)[p === this.dolphins ? "dolphin" : p === this.orcas ? "orca" : "whale"];
          if (Math.random() > share * 0.9) { p.back = this.now + 60; break; } p.till = this.now + 50 + 300 * share;
        }
        p.rest = 8 + Math.random() * 25; p.after = 0;
        const a = Math.random() * TAU; Object.assign(p, { x, z, hx: Math.cos(a), hz: Math.sin(a), turn: 0, gone: false });
        if (!apart(p)) p.gone = true;
      }
    }
  }
  /** a mouthful out of a school; what is left of it goes deep when there are only a few */
  private gulp(s: School, n: number, big: number) {
    n = Math.min(n, s.n); s.n -= n; s.busy = 9; this.wild?.()?.took(s.x, s.z, n * (s.kind === TUNA ? 0.3 : 0.06), s.kind === TUNA);
    this.splashes.push({ x: s.x + (Math.random() - 0.5) * 3, z: s.z + (Math.random() - 0.5) * 3, t: 0, big });
    const i = this.schools.indexOf(s); if (s.n < 5 && i >= this.fixed) this.schools.splice(i, 1);
  }
  /** who is after whom: where each pod makes for just now, if anywhere */
  private hunts(dt: number): Map<Pod, [number, number]> {
    const to = new Map<Pod, [number, number]>(), web = this.wild?.(); if (!web) return to;
    const off = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), O = this.orcas, sea = this.schools.filter((s) => this.water!(s.x, s.z) === "sea" && this.scene.heightAt(s.x, s.z) < this.wy - 5);
    const nearest = (p: { x: number; z: number }, tuna: boolean, r: number) => { let b: School | null = null; for (const s of sea) if ((s.kind === TUNA) === tuna && s.n >= 5) { const d = off(s, p); if (d < r) { r = d; b = s; } } return b; };
    if (!O.gone) web.orcas(O.x, O.z);
    for (const p of [this.dolphins, O, ...this.whales]) {
      if (p.gone || (p.rest = (p.rest ?? 0) - dt) > 0) continue;
      const orca = p === O, seal = orca ? web.seals(p.x, p.z, 170).filter((s) => this.scene.heightAt(s.x, s.z) < this.wy - 3.5).sort((a, b) => off(a, p) - off(b, p))[0] : undefined, s = seal ? null : nearest(p, orca, 170), at = seal ?? s;
      p.after = (p.after ?? 0) + dt; if (!at || p.after > 70) { p.rest = 20; p.after = 0; continue; } // (nothing here, or they got away)
      to.set(p, [at.x, at.z]); if (off(at, p) > (orca ? 13 : 8) || (p.bite = (p.bite ?? 0) - dt) > 0) continue;
      const whale = !orca && p !== this.dolphins; p.bite = whale ? 6 : 1.1;
      if (seal) { if (Math.random() < 0.3) { web.seized(seal.id); this.splashes.push({ x: seal.x, z: seal.z, t: 0, big: 2.2 }); p.rest = 90; p.after = 0; } }
      else if (s) { this.gulp(s, whale ? 9 : 2, whale ? 3 : 0.8); if (whale) (p as (typeof this.whales)[number]).breachAt = (p as (typeof this.whales)[number]).ph; if (s.n < 7) { p.rest = 50 + Math.random() * 40; p.after = 0; } }
    }
    // the dolphins keep well away from the orcas
    if (!O.gone && !this.dolphins.gone && off(O, this.dolphins) < 60) to.set(this.dolphins, [this.dolphins.x * 2 - O.x, this.dolphins.z * 2 - O.z]);
    for (const s of [...this.schools]) {
      if (s.busy) s.busy = Math.max(0, s.busy - dt); s.full ??= s.n;
      if (!s.busy && s.n < s.full && Math.random() < dt / 25) s.n++; // (they gather again)
      const flee = (x: number, z: number, v: number) => { const d = Math.hypot(s.hx - x, s.hz - z) || 1, X = s.hx + ((s.hx - x) / d) * v * dt, Z = s.hz + ((s.hz - z) / d) * v * dt; if (this.scene.heightAt(X, Z) < this.wy - 1.2) { s.hx = X; s.hz = Z; } };
      if (s.kind === TUNA) {
        if (!O.gone && off(O, s) < 30) flee(O.x, O.z, 1.6);
        else if ((s.rest = (s.rest ?? 5) - dt) <= 0) { const q = nearest(s, false, 90); if (!q) s.rest = 15; else if (off(q, s) > 4) flee(2 * s.hx - q.x, 2 * s.hz - q.z, 1.5); else { this.gulp(q, 2, 0.5); s.rest = q.n < 8 ? 45 : 1.4; } }
      } else for (const p of [this.dolphins, ...this.whales]) if (!p.gone && off(p, s) < 16) flee(p.x, p.z, 1);
    }
    return to;
  }
  /** steer a pod in a big land's sea: it wanders, turns from the shallows and keeps within sight of whoever is there */
  private cruise(p: Pod, dt: number, t: number, to?: [number, number] | null) {
    const side = (tx: number, tz: number) => (p.hx * tz - p.hz * tx > 0 ? 1 : -1), rot = (a: number): [number, number] => [p.hx * Math.cos(a) - p.hz * Math.sin(a), p.hx * Math.sin(a) + p.hz * Math.cos(a)];
    let want = Math.sin(t * 0.05 + p.wander) * 0.15;
    if (to) want = side(to[0] - p.x, to[1] - p.z) * 0.4;
    else if (Math.hypot(p.x - this.ex, p.z - this.ez) > 220) want = side(this.ex - p.x, this.ez - p.z) * 0.2;
    const bad = (a: number, d: number) => { const [x, z] = rot(a), X = p.x + x * d, Z = p.z + z * d; return this.scene.heightAt(X, Z) > this.wy - 5 || this.water!(X, Z) !== "sea"; };
    if (bad(0, 45) || bad(0, 22) || bad(0.5, 30) || bad(-0.5, 30)) want = (bad(0.9, 40) ? 1 : 0) + (bad(0.5, 30) ? 1 : 0) > (bad(-0.9, 40) ? 1 : 0) + (bad(-0.5, 30) ? 1 : 0) ? -0.55 : 0.55;
    p.turn += (want - p.turn) * Math.min(1, dt * 1.5);
    [p.hx, p.hz] = rot(p.turn * dt);
    p.x += p.hx * p.speed * dt; p.z += p.hz * p.speed * dt;
    if (this.scene.heightAt(p.x + p.hx * 6, p.z + p.hz * 6) > this.wy - 3.5) p.gone = true;
    else if (p.till && this.now > p.till && Math.hypot(p.x - this.ex, p.z - this.ez) > 110) { p.gone = true; p.back = this.now + 30; }
  }
  private ex = 0; private ez = 0;

  /** steer a pod over open water: wander, keep off the shallows and inside the sea, go toward `to` if given */
  private steer(p: Pod, dt: number, t: number, minDepth: number, ring: [number, number], to?: [number, number] | null) {
    if (this.water) { this.cruise(p, dt, t, to); return; }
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

  /** the dolphins, orcas and humpbacks: only where there is a sea (a lake has none) */
  private pods(dt: number, t: number, near: (x: number, z: number, r: number) => boolean, boat: { x: number; z: number; fx: number; fz: number; speed: number } | null) {
    const out = this.out, wy = this.wy, prey = this.water ? this.hunts(dt) : null;
    // the dolphins: five abreast, each leaping in turn; they come to a boat that is moving at sea
    const pod = this.dolphins, rideTo = boat && Math.abs(boat.speed) > 1 && Math.hypot(boat.x - pod.x, boat.z - pod.z) < 90 && this.scene.heightAt(boat.x, boat.z) < wy - 1.8
      ? [boat.x + boat.fx * 7, boat.z + boat.fz * 7] as [number, number] : null;
    pod.speed += ((rideTo ? Math.max(3, Math.abs(boat!.speed) + 0.4) : 3.6) - pod.speed) * Math.min(1, dt);
    if (!pod.gone) this.steer(pod, dt, t, 1.8, [this.scene.half - 10, this.scene.half + 80], rideTo ?? prey?.get(pod));
    if (!pod.gone && near(pod.x, pod.z, 330)) for (let i = 0; i < 5; i++) {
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
    if (!orc.gone) this.steer(orc, dt, t, 2.0, [this.scene.half + 10, this.scene.half + 120], prey?.get(orc));
    if (!orc.gone && near(orc.x, orc.z, 330)) [[0, 0, 1.15], [-3.5, 5, 1], [3, 7, 0.6]].forEach(([side, back, sc], i) => {
      const x = orc.x - orc.hz * side! - orc.hx * back!, z = orc.z + orc.hx * side! - orc.hz * back!;
      const P = 10, f = ((t + i * 0.8) % P) / P, up = f < 0.5 ? Math.sin((Math.PI * f) / 0.5) : 0;
      const y = wy - 1.25 * sc! + up * 0.85 * sc! - (f >= 0.5 ? 0.6 * Math.sin((Math.PI * (f - 0.5)) / 0.5) : 0);
      const pitch = f < 0.5 ? Math.cos((Math.PI * f) / 0.5) * 0.12 : -Math.cos((Math.PI * (f - 0.5)) / 0.5) * 0.05;
      if (f < 0.5 && f > 0.1 && Math.random() < dt * 4) this.splashes.push({ x: x + orc.hx * 2.5 * sc!, z: z + orc.hz * 2.5 * sc!, t: 0.3, big: 0.4 });
      placeScaled(ORCA, out, sc!, x, y, z, yawOf(orc.hx, orc.hz), pitch, 0, 0.25 * sc!, t * 3 + i);
    });

    // the humpbacks: far out; a slow roll at the surface with a blow, then the flukes go up as it dives; now and then a breach
    for (const w of this.whales) {
      if (w.gone) continue;
      this.steer(w, dt, t, 2.0, [this.scene.half + 40, this.scene.half + 200], prey?.get(w));
      if (w.gone || !near(w.x, w.z, 360)) continue;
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
  }

  /**
   * Move everyone on and draw them. `eye`: where you are (far things are skipped); `boat`: a boat moving out at sea
   * (the dolphins come to ride beside it). Returns the frame's mesh (7-float vertices; valid until the next call).
   */
  update(dt: number, t: number, eye: number[], boat: { x: number; z: number; fx: number; fz: number; speed: number } | null) {
    const out = this.out, wy = this.wy; out.n = 0; fx.a = [];
    const near = (x: number, z: number, r: number) => Math.hypot(x - eye[0]!, z - eye[2]!) < r;

    if (this.water) { this.now += dt; this.ex = eye[0]!; this.ez = eye[2]!; this.follow(dt, this.ex, this.ez); }
    this.pods(dt, t, near, boat);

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
      place(TURTLE, out, x, y, z, yawOf(-Math.sin(a), Math.cos(a)), up > 0 ? 0.15 : 0, Math.sin(t * 0.5 + tu.ph) * 0.12, 0, 0);
      turtleFlap(out, t * 2.2 + tu.ph * 5, 0.6 + 0.4 * Math.sin(t * 0.4 + tu.ph)); // (a few strong strokes, then it glides)
      if (up > 0.95 && Math.random() < dt * 3) this.splashes.push({ x: x + Math.cos(a + 1.57) * 0.5, z: z + Math.sin(a + 1.57) * 0.5, t: 0.5, big: 0.3 });
    }
    // gulls wheel over every school: you see them from far off, and they show where the fish are
    for (const s of this.schools) {
      if (!near(s.x, s.z, s.kind === TUNA ? 260 : 160)) continue;
      for (let i = 0; i < (s.busy ? 5 : 2); i++) {
        // round and round over the fish, banked into the turn: a few beats to climb, then a long glide sinking a little
        const w = 0.3 + i * 0.08, a = s.ph * w + i * 2.6, r = 4.5 + i * 1.5 + Math.sin(s.ph * 0.23 + i) * 0.8, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
        const cyc = (s.ph * 0.17 + i * 0.43 + s.hx * 0.1) * TAU, c = Math.sin(cyc), beat = Math.max(0, Math.min(1, c * 2.5 + 0.5)), climb = Math.cos(cyc) , q = s.ph * (11 - i);
        const dive = s.busy ? Math.max(0, Math.sin(s.ph * 0.9 + i * 2.1)) ** 3 * Math.min(1, s.busy / 3) * (4.4 + i * 0.9) : 0; // (over a school that is hunted they come down for the scraps)
        place(GULL, out, x, wy + 5 + (i % 3) * 1.3 - Math.min(4.4 + (i % 3) * 1.3, dive) - climb * 0.55 + beat * 0.035 * Math.cos(q), z, yawOf(-Math.sin(a), Math.cos(a)), c * 0.13, 0.32 + 0.1 * Math.sin(s.ph * 0.9 + i), 0, 0);
        flap(out, 0.14 * (1 - beat) + beat * (0.12 + 0.62 * Math.sin(q)), -0.22 * (1 - beat) + beat * (-0.12 + 0.5 * Math.sin(q - 1.1)));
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
  if (!s) { const a = b.a.slice(); for (let i = 0; i < a.length; i += 6) { a[i] = a[i]! * k; a[i + 1] = a[i + 1]! * k; a[i + 2] = a[i + 2]! * k; } s = { a, L: b.L * k, n: b.n }; if (!SCALED.has(b)) SCALED.set(b, new Map()); SCALED.get(b)!.set(k, s); }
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
