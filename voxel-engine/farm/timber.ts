/**
 * Felled trees that fall whole (Scene.topples). The part of a tree above the axe's cut leans, goes over on its stump like
 * a falling rod, comes down along the lie of the ground and stays there: a trunk you walk into and can chop up. What the crown
 * lands on is crushed, and small branches snap off and scatter.
 *
 * It is drawn from the tree's own smooth triangles, so a falling tree costs no more than a standing one, and once it lies
 * still its mesh is only made again when it is cut. A blow of the axe on the trunk takes the length it hits off as split
 * logs. The trunk's cells are in the world grid (occupancy 3) while it lies there.
 *
 * A model needs nothing special: triangles that share corners are one piece (a clump of leaves, a bough, a limb), and the
 * wind's leaf colours tell foliage from wood.
 */
import { clipPoly, place, V, type Chunks, type Place, type Shell } from "../shellcore";

/** what a tree is made of, worked out once a model: which piece each triangle is of, and which of them are leaves */
type Make = { of: Int32Array; leaf: boolean[]; mid: number[][] };
/** a clump of leaves or a bough, in the fallen tree's own space: u along the fall, v up the trunk, w across */
type Tuft = { t: number[]; c: number[]; r: number };
/** a length of the trunk with what grows on it */
type Length = { wood: number[]; tufts: Tuft[]; cells: Filled[] };
type Cells = { occ: Uint8Array };
/** a cell made solid, and what was there before (grass, leaves or nothing) */
type Filled = { ch: Cells; i: number; was: number };
type Down = {
  /** where the middle of the cut was, which way it falls, how it leans (0 upright) and how fast */
  x: number; y: number; z: number; dx: number; dz: number; a: number; w: number;
  /** how it ends up: its lean, and its butt's place along the fall and height; how long the trunk is, its radius */
  end: number; bu: number; by: number; L: number; R: number;
  lengths: (Length | null)[]; seg: number; landed: boolean; still: boolean; bark: number[]; yields: number;
  /** the ground under it, sampled once a metre: along and across */
  g: Float32Array; gu: number; gw: number;
  /** is the tile it fell in still loaded? */
  here: () => boolean };

/** what the fallen trees need of the world they lie in */
export type Woods = {
  ground(x: number, z: number): number; flying: Chunks; leaf(r: number, g: number, b: number): boolean;
  /** make the cell at a point solid if it is empty and nobody stands there: where it is, to clear it again */
  fill(x: number, y: number, z: number): Filled | null;
  /** cells near here have changed */
  changed(lo: number[], hi: number[]): void;
  /** how much stands in the way of a trunk falling from (x, z) to (x1, z1) */
  inWay(x: number, z: number, x1: number, z1: number): number;
};

/** smooth and still, and the same for a leaf (which the seasons colour): the viewer's vertex marks */
const STILL = 41, LEAF = 61;
const HEART = [0.8, 0.62, 0.4], RING = [0.69, 0.5, 0.3];
/** fallen trees kept at once: past this the oldest one goes */
const MOST = 8, GRAV = 11;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a), ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

export class Timber {
  list: Down[] = [];
  /** the last one to go over (to tell whether a blow felled one) */
  last: object | null = null;
  /** the mesh is not what was drawn last */
  changed = false;
  /** a game that wants to hear it: a trunk giving way, a tree hitting the ground, a length cut off a fallen one */
  heard: ((what: "creak" | "crash" | "cut", x: number, z: number, tall: number) => void) | null = null;
  private makes = new WeakMap<Shell, Make>();
  constructor(private w: Woods) {}

  /** the model's pieces: triangles joined by shared corners; a lone leaf goes with the clump nearest it */
  private makeOf(s: Shell): Make {
    const had = this.makes.get(s); if (had) return had;
    const f = s.look, n = Math.floor(f.length / (V * 3)), up = Int32Array.from({ length: n }, (_, i) => i), seen = new Map<string, number>();
    const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const o = (i * 3 + k) * V, key = `${Math.round(f[o]! * 500)},${Math.round(f[o + 1]! * 500)},${Math.round(f[o + 2]! * 500)}`, j = seen.get(key);
      if (j === undefined) seen.set(key, i); else up[root(i)] = root(j);
    }
    const ix = new Map<number, number>(), of = new Int32Array(n), leaf: boolean[] = [], mid: number[][] = [], many: number[] = [];
    for (let i = 0; i < n; i++) {
      const r = root(i); let p = ix.get(r);
      if (p === undefined) { ix.set(r, (p = leaf.length)); const o = r * 3 * V; leaf.push(this.w.leaf(f[o + 3]!, f[o + 4]!, f[o + 5]!)); mid.push([0, 0, 0]); many.push(0); }
      of[i] = p; many[p]!++;
      for (let k = 0; k < 9; k++) mid[p]![k % 3]! += f[(i * 3 + ((k / 3) | 0)) * V + (k % 3)]!;
    }
    mid.forEach((m, p) => { for (let k = 0; k < 3; k++) m[k]! /= many[p]! * 3; });
    const to = leaf.map((l, p) => {
      if (!l || many[p]! > 1) return p;
      let best = p, bd = Infinity;
      for (let q = 0; q < leaf.length; q++) if (leaf[q] && many[q]! > 1) { const d = Math.hypot(mid[q]![0]! - mid[p]![0]!, mid[q]![1]! - mid[p]![1]!, mid[q]![2]! - mid[p]![2]!); if (d < bd) { bd = d; best = q; } }
      return best;
    });
    for (let i = 0; i < n; i++) of[i] = to[of[i]!]!;
    const m = { of, leaf, mid }; this.makes.set(s, m); return m;
  }
  /** is this corner of the model wood? (the trunk's lowest falling corner is where it was cut) */
  isWood(r: number, g: number, b: number) { return !this.w.leaf(r, g, b); }

  /** a tree cut through at height `cut` (its own space) starts to go over toward (dx, dz), or a little to one side if that way is clearer */
  fell(shell: Shell, at: Place, cut: number, [dx, dz]: readonly [number, number], here: () => boolean) {
    const m = this.makeOf(shell), s = at.scale ?? 1, f = place(shell.look, at), y0 = at.y + cut * s;
    // the cut across the trunk: its middle and its radius; and the top
    let cx = 0, cz = 0, n = 0, top = y0; const ring: number[][] = [];
    for (let t = 0; t < m.of.length; t++) for (let k = 0; k < 3; k++) {
      const a = (t * 3 + k) * V, b = (t * 3 + ((k + 1) % 3)) * V; top = Math.max(top, f[a + 1]!);
      if (m.leaf[m.of[t]!] || (f[a + 1]! < y0) === (f[b + 1]! < y0)) continue;
      const q = (y0 - f[a + 1]!) / (f[b + 1]! - f[a + 1]!), p = [f[a]! + (f[b]! - f[a]!) * q, f[a + 2]! + (f[b + 2]! - f[a + 2]!) * q]; ring.push(p); cx += p[0]!; cz += p[1]!; n++;
    }
    if (!n) return false;
    cx /= n; cz /= n;
    const R = ring.reduce((r, p) => r + Math.hypot(p[0]! - cx, p[1]! - cz), 0) / n, L = top - y0;
    // the clearest way down, no more than 45° off the axe's
    const a0 = Math.atan2(dz, dx); let best = Infinity;
    for (const o of [0, 0.26, -0.26, 0.52, -0.52, 0.78, -0.78]) { const c = Math.cos(a0 + o), q = Math.sin(a0 + o), k = this.w.inWay(cx + c * 0.9, cz + q * 0.9, cx + c * L * 0.85, cz + q * L * 0.85) + Math.abs(o) * 0.6; if (k < best) { best = k; dx = c; dz = q; } }
    // the ground it will lie on
    const gw = 9, gu = Math.ceil(L) + 5, g = new Float32Array(gu * gw);
    for (let i = 0; i < gu; i++) for (let j = 0; j < gw; j++) { const u = i - 2, w = j - 4; g[i * gw + j] = this.w.ground(cx + dx * u - dz * w, cz + dz * u + dx * w); }
    const seg = Math.max(2, Math.min(L > 19 ? 9 : 6, Math.round(L / 2.3))), lengths: Length[] = Array.from({ length: seg }, () => ({ wood: [], tufts: [], cells: [] })), which = (v: number) => Math.max(0, Math.min(seg - 1, Math.floor((v / (L * 0.86)) * seg)));
    const d: Down = { x: cx, y: y0, z: cz, dx, dz, a: 0.03, w: 0.1, end: 0, bu: 0, by: 0, L, R, lengths, seg, landed: false, still: false, bark: [0.35, 0.27, 0.19], yields: L > 19 ? 6 : L > 7.5 ? 3 : L > 5 ? 2 : 1, g, gu, gw, here };
    // its triangles, leaves by the clump and wood by the length (cut across, with the wood's rings on the ends)
    const by = new Map<number, Tuft>(), wood: number[][][] = [];
    for (let t = 0; t < m.of.length; t++) {
      const p = m.of[t]!, tri = [0, 1, 2].map((k) => { const o = (t * 3 + k) * V, x = f[o]! - cx, z = f[o + 2]! - cz; return [x * dx + z * dz, f[o + 1]! - y0, z * dx - x * dz, f[o + 3]!, f[o + 4]!, f[o + 5]!, 1]; });
      if (!m.leaf[p]) { wood.push(tri); continue; }
      let c = by.get(p); if (!c) by.set(p, (c = { t: [], c: [0, 0, 0], r: 0 }));
      for (const q of tri) c.t.push(q[0]!, q[1]!, q[2]!, q[3]!, q[4]!, q[5]!, LEAF);
    }
    for (const c of by.values()) {
      const k = c.t.length / V; for (let i = 0; i < c.t.length; i += V) for (let a = 0; a < 3; a++) c.c[a]! += c.t[i + a]! / k;
      if (c.c[1]! < 0) continue; // (below the cut: it stays on the stump)
      for (let i = 0; i < c.t.length; i += V) c.r = Math.max(c.r, Math.hypot(c.t[i]! - c.c[0]!, c.t[i + 1]! - c.c[1]!, c.t[i + 2]! - c.c[2]!));
      lengths[which(c.c[1]!)]!.tufts.push(c);
    }
    const edge = (i: number) => (i <= 0 ? 0 : i >= seg ? Infinity : (i / seg) * L * 0.86);
    for (let i = 0; i < seg; i++) {
      const out = lengths[i]!.wood, ends: [number, number[][][]][] = [[edge(i), []], [edge(i + 1), []]];
      for (const tri of wood) {
        let poly = tri; if (Math.min(tri[0]![1]!, tri[1]![1]!, tri[2]![1]!) > ends[1]![0] || Math.max(tri[0]![1]!, tri[1]![1]!, tri[2]![1]!) < ends[0]![0]) continue;
        for (const [k, [at1, cuts]] of ends.entries()) if (at1 < Infinity && poly.length > 2) { poly = clipPoly(poly, 1, at1, k === 1); const on = poly.filter((q) => Math.abs(q[1]! - at1) < 1e-4); if (on.length === 2) cuts.push(on); }
        for (let k = 1; k + 1 < poly.length; k++) for (const q of [poly[0]!, poly[k]!, poly[k + 1]!]) out.push(q[0]!, q[1]!, q[2]!, q[3]!, q[4]!, q[5]!, STILL);
      }
      for (const [v, cuts] of ends) this.cap(cuts, v, out);
    }
    if (wood[0]) d.bark = wood[0][0]!.slice(3, 6);
    this.lie(d);
    if (this.list.length >= MOST) { const old = this.list.findIndex((o) => o.still); if (old >= 0) this.clear(this.list.splice(old, 1)[0]!); }
    this.list.push(d); this.last = d; this.changed = true; this.heard?.("creak", cx, cz, L);
    return true;
  }
  /** a bush cut through at height `cut` (its own space): what is above comes away as small branches */
  scatter(shell: Shell, at: Place, cut: number) {
    const m = this.makeOf(shell), f = place(shell.look, at), by = new Map<number, Tuft>();
    for (let t = 0; t < m.of.length; t++) {
      const p = m.of[t]!; if (!m.leaf[p] || m.mid[p]![1]! < cut - 0.2) continue;
      let c = by.get(p); if (!c) by.set(p, (c = { t: [], c: [0, 0, 0], r: 0 }));
      for (let i = t * 3 * V; i < (t + 1) * 3 * V; i += V) c.t.push(f[i]!, f[i + 1]!, f[i + 2]!, f[i + 3]!, f[i + 4]!, f[i + 5]!, LEAF);
    }
    let n = 0;
    for (const c of by.values()) {
      const k = c.t.length / V; for (let i = 0; i < c.t.length; i += V) for (let a = 0; a < 3; a++) c.c[a]! += c.t[i + a]! / k;
      for (let i = 0; i < c.t.length; i += V) c.r = Math.max(c.r, Math.hypot(c.t[i]! - c.c[0]!, c.t[i + 1]! - c.c[1]!, c.t[i + 2]! - c.c[2]!));
      this.branches(c, c.c, 3, n++ < 2 ? 1 : 0, [1, 0], Math.random() < 0.5 ? 1 : -1, [0.35, 0.27, 0.19]);
    }
  }
  /** the end grain where stems were cut across at `v`: a pale disc a stem (the cuts are its rim, edge by edge) */
  private cap(cuts: number[][][], v: number, out: number[]) {
    const near = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!) < 2e-3, left = cuts.slice();
    while (left.length) {
      const loop = [left.pop()!]; for (let more = true; more;) { more = false; for (let i = left.length - 1; i >= 0; i--) if (loop.some((e) => e.some((p) => left[i]!.some((q) => near(p, q))))) { loop.push(left.splice(i, 1)[0]!); more = true; } }
      let u = 0, w = 0; for (const e of loop) for (const p of e) { u += p[0]! / (loop.length * 2); w += p[2]! / (loop.length * 2); }
      loop.forEach(([a, b], i) => { const c = i % 2 ? HEART : RING; for (const p of [a!, b!, [u, v, w]]) out.push(p[0]!, v, p[2]!, c[0]!, c[1]!, c[2]!, STILL); });
    }
  }

  /** the ground at u along the fall and w across it (from what was sampled) */
  private under(d: Down, u: number, w: number) {
    const a = Math.max(0, Math.min(d.gu - 1.001, u + 2)), b = Math.max(0, Math.min(d.gw - 1.001, w + 4)), i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j, g = (x: number, y: number) => d.g[x * d.gw + y]!;
    return (g(i, j) * (1 - q) + g(i, j + 1) * q) * (1 - p) + (g(i + 1, j) * (1 - q) + g(i + 1, j + 1) * q) * p;
  }
  /** how it will lie: along the slope from its butt to its crown, the crown holding the top a little off the ground */
  private lie(d: Down) {
    const bu = d.R + 0.35, prop = (k: number) => d.R * (1 - k) + d.L * 0.075 * k, n = 12, far = d.L * 0.8;
    const h = (i: number) => this.under(d, bu + (far * i) / n, 0) + prop(i / n);
    let tilt = Math.max(-0.7, Math.min(0.8, (h(n) - h(0)) / far)), up = -Infinity;
    // (a hump in between lifts it, a hollow is bridged)
    for (let i = 0; i <= n; i++) up = Math.max(up, h(i) - (tilt * far * i) / n - (i && i < n ? 0.12 : 0));
    d.bu = bu; d.by = up; d.end = Math.PI / 2 - Math.atan(tilt);
  }
  /** where the middle of the butt is now: on its hinge at the stump's edge, then slipping off it as the tree comes down */
  private butt(d: Down): [number, number] {
    const k = d.landed ? 1 : ease((d.a / d.end - 0.5) / 0.5), u = d.R - d.R * Math.cos(d.a), y = d.y + d.R * Math.sin(d.a);
    return [u + (d.bu - u) * k, y + (d.by - y) * k];
  }
  /** a list of corners (own space) as they lie in the world now; leaves are pressed flat on the ground */
  private put(d: Down, src: readonly number[], out: Float32Array | number[], o: number) {
    const [bu, by] = this.butt(d), c = Math.cos(d.a), s = Math.sin(d.a), low = d.a > 0.9;
    for (let i = 0; i < src.length; i += V, o += V) {
      const u = bu + src[i]! * c + src[i + 1]! * s, w = src[i + 2]!; let y = by + src[i + 1]! * c - src[i]! * s;
      if (low && src[i + 6] === LEAF) { const g = this.under(d, u, w) + 0.03; if (y < g) y = g + Math.min(0.14, (g - y) * 0.06); }
      out[o] = d.x + d.dx * u - d.dz * w; out[o + 1] = y; out[o + 2] = d.z + d.dz * u + d.dx * w; out[o + 3] = src[i + 3]!; out[o + 4] = src[i + 4]!; out[o + 5] = src[i + 5]!; out[o + 6] = src[i + 6]!;
    }
    return o;
  }
  private at(d: Down, p: readonly number[]) { const o = this.scratch; this.put(d, [p[0]!, p[1]!, p[2]!, 0, 0, 0, STILL], o, 0); return [o[0]!, o[1]!, o[2]!]; }
  private scratch = new Array<number>(V);

  step(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i]!;
      if (!d.here()) { this.list.splice(i, 1); this.changed = true; continue; } // (left behind: its ground is gone, and grows its wood again)
      if (d.still) continue;
      this.changed = true;
      // (a rod on its foot; the air in the crown holds it back a little)
      for (let left = Math.min(dt, 0.1); left > 0 && !d.still; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        d.w += (((1.5 * GRAV) / d.L) * Math.sin(Math.min(d.a, 1.5)) - d.w * 0.25) * h; d.a += d.w * h;
        if (d.a < d.end) continue;
        d.a = d.end;
        if (!d.landed) { d.landed = true; this.crash(d); }
        if (d.w < 0.28) { d.w = 0; d.still = true; this.settle(d); } else d.w *= -0.16; // (it springs up on its boughs once or twice)
      }
    }
  }
  /** it hits the ground: the boughs under it, and a few others, break into small branches */
  private crash(d: Down) {
    const all = d.lengths.flatMap((l) => l!.tufts), big = all.reduce((r, t) => r + t.r, 0) / Math.max(1, all.length) > 0.8; let most = big ? 9 : 16;
    const under = (t: Tuft) => { const [x, y, z] = this.at(d, t.c); return y! - this.w.ground(x!, z!); };
    const order = all.map((t) => [under(t) + rnd(0, 1.2), t] as const).sort((a, b) => a[0] - b[0]);
    for (const [k, t] of order) { if (!most || k > d.L * 0.16) break; if (Math.random() < 0.25) continue; most--; this.snap(d, t, big ? 3 : 1, most < 3 ? 1 : 0); for (const l of d.lengths) { const i = l!.tufts.indexOf(t); if (i >= 0) l!.tufts.splice(i, 1); } }
    for (let i = 0; i < 26 && all.length; i++) this.flutter(d, all[Math.floor(Math.random() * all.length)]!);
    this.heard?.("crash", d.x + d.dx * d.L * 0.5, d.z + d.dz * d.L * 0.5, d.L);
  }
  /** a clump comes off as `n` small branches: a twig with a tuft of its leaves, tossed aside. `wood`: what the first is worth */
  private snap(d: Down, t: Tuft, n: number, wood: number) {
    this.branches(t, this.at(d, t.c), n, wood, [d.dx, d.dz], Math.sign(t.c[2]!) || 1, d.bark);
  }
  private branches(t: Tuft, at: readonly number[], n: number, wood: number, [dx, dz]: readonly [number, number], side: number, bark: readonly number[]) {
    const [x, y, z] = at as [number, number, number];
    for (let k = 0; k < n; k++) {
      const s = n > 1 ? [0.42, 0.32, 0.25][k]! : t.r > 0.8 && t.t.length > 9 * V * 3 ? 0.42 : 0.8, m: number[] = [], a = rnd(0, 6.28), ca = Math.cos(a), sa = Math.sin(a), twig = t.r * s * 1.3 + 0.25, c = bark;
      for (let i = 0; i < t.t.length; i += V) { const u = (t.t[i]! - t.c[0]!) * s, v = (t.t[i + 1]! - t.c[1]!) * s * 0.6, w = (t.t[i + 2]! - t.c[2]!) * s; m.push(u * ca - w * sa + twig * 0.45, v, u * sa + w * ca, t.t[i + 3]!, t.t[i + 4]!, t.t[i + 5]!, LEAF); }
      stick(m, -twig * 0.75, twig * 0.6, 0.035, 0.015, c, c);
      const out = side * rnd(0.6, 2.4), on = rnd(-0.6, 1.8);
      this.w.flying.toss(new Float32Array(m), [x, Math.max(y, this.w.ground(x, z) + 0.3) + 0.1, z], [dx * on - dz * out, rnd(1.2, 3.4), dz * on + dx * out], 4, rnd(200, 260), "Wood", k ? 0 : wood);
    }
  }
  /** a leaf comes loose and drifts down */
  private flutter(d: Down, t: Tuft) {
    const [x, y, z] = this.at(d, t.c), i = Math.floor(rnd(0, t.t.length / V / 3)) * V * 3, s = rnd(0.05, 0.1), m: number[] = [];
    for (const [a, b] of [[-s, 0], [s, 0], [0, s * 2]] as const) m.push(a, 0, b, t.t[i + 3]!, t.t[i + 4]!, t.t[i + 5]!, LEAF);
    this.w.flying.toss(new Float32Array(m), [x! + rnd(-1, 1) * t.r, y! + rnd(0, 1) * t.r, z! + rnd(-1, 1) * t.r], [rnd(-2, 2), rnd(1, 4), rnd(-2, 2)], 7, rnd(1.6, 4));
  }

  /** it lies still: the trunk's cells become solid */
  private settle(d: Down) {
    const r0 = Math.max(0.12, d.R), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], reach = d.L * 0.86;
    for (let v = 0.1; v < reach; v += 0.12) {
      const r = r0 * (1 - (v / d.L) * 0.75), l = d.lengths[Math.min(d.seg - 1, Math.floor((v / reach) * d.seg))]!, k = Math.max(1, Math.ceil(r / 0.15));
      for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
        if (a * a + b * b > k * k) continue;
        const p = this.at(d, [(a / k) * r * 0.85, v, (b / k) * r * 0.85]), c = this.w.fill(p[0]!, p[1]!, p[2]!);
        if (c) { l.cells.push(c); for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q]!, p[q]!); hi[q] = Math.max(hi[q]!, p[q]!); } }
      }
    }
    if (hi[0]! > lo[0]!) this.w.changed(lo, hi);
  }
  private empty(d: Down, l: Length) {
    for (const c of l.cells) if (c.ch.occ[c.i] === 3) c.ch.occ[c.i] = c.was;
    if (l.cells.length) this.w.changed([d.x - d.L, d.y - 3, d.z - d.L], [d.x + d.L, d.y + 3, d.z + d.L]);
    l.cells = [];
  }
  private clear(d: Down) { for (const l of d.lengths) if (l) this.empty(d, l); this.changed = true; }

  /** the axe on a fallen trunk, at a cell: the length it hits comes off as split logs. False if that is no fallen tree */
  chop(ch: Cells, i: number) {
    for (const d of this.list) for (let k = 0; k < d.seg; k++) {
      const l = d.lengths[k]; if (!l || !l.cells.some((c) => c.ch === ch && c.i === i)) continue;
      this.empty(d, l); d.lengths[k] = null; this.changed = true;
      const v = ((k + 0.5) / d.seg) * d.L * 0.86, r = Math.max(0.07, d.R * (1 - (v / d.L) * 0.75) * 0.6);
      for (let n = 0; n < d.yields; n++) {
        const m: number[] = [], [x, y, z] = this.at(d, [0, v + (n - 1) * 0.45, 0]) as [number, number, number]; stick(m, -0.27, 0.27, r, r, d.bark, HEART);
        this.w.flying.toss(new Float32Array(m), [x, y + 0.15, z], [rnd(-1.1, 1.1), rnd(1.6, 2.8), rnd(-1.1, 1.1)], 3, rnd(200, 260), "Wood", 1);
      }
      l.tufts.sort(() => Math.random() - 0.5).slice(0, 10).forEach((t) => this.snap(d, t, 1, 0));
      const [x, , z] = this.at(d, [0, v, 0]); this.heard?.("cut", x!, z!, d.L);
      if (d.lengths.every((q) => !q)) this.list.splice(this.list.indexOf(d), 1);
      return true;
    }
    return false;
  }
  /** the middles of the lengths still lying on the ground, for a game that wants to point the axe at one */
  *logs() {
    for (const d of this.list) if (d.still) for (let k = 0; k < d.seg; k++) if (d.lengths[k]?.cells.length) for (const q of [0.5, 0.2, 0.8]) { const [x, y, z] = this.at(d, [0, ((k + q) / d.seg) * d.L * 0.86, 0]); yield { x: x!, y: y!, z: z! }; }
  }
  /** is this point among the leaves of a tree that lies on the ground? */
  leafy(x: number, y: number, z: number) {
    for (const d of this.list) {
      if (!d.still || Math.hypot(x - d.x, z - d.z) > d.L + 4) continue;
      const [bu, by] = this.butt(d), c = Math.cos(d.a), s = Math.sin(d.a), u = (x - d.x) * d.dx + (z - d.z) * d.dz - bu, w = (z - d.z) * d.dx - (x - d.x) * d.dz, h = y - by, a = u * c - h * s, b = u * s + h * c;
      for (const l of d.lengths) if (l) for (const t of l.tufts) if (Math.hypot(a - t.c[0]!, b - t.c[1]!, w - t.c[2]!) < t.r * 0.8) return true;
    }
    return false;
  }
  /** is this cell a fallen trunk's? */
  holds(ch: Cells, i: number) { return this.list.some((d) => d.lengths.some((l) => l?.cells.some((c) => c.ch === ch && c.i === i))); }

  /** every fallen and falling tree as one mesh (7 floats a corner) */
  mesh() {
    this.changed = false; let n = 0;
    for (const d of this.list) for (const l of d.lengths) if (l) { n += l.wood.length; for (const t of l.tufts) n += t.t.length; }
    const out = new Float32Array(n); let o = 0;
    for (const d of this.list) for (const l of d.lengths) if (l) { o = this.put(d, l.wood, out, o); for (const t of l.tufts) o = this.put(d, t.t, out, o); }
    return out;
  }
}

/** a stick along x from x0 to x1, five-sided, with its ends closed */
function stick(m: number[], x0: number, x1: number, r0: number, r1: number, c: readonly number[], end: readonly number[]) {
  const p = (x: number, r: number, k: number) => [x, Math.cos(k * 1.2566) * r, Math.sin(k * 1.2566) * r], put = (q: number[], col: readonly number[]) => m.push(q[0]!, q[1]!, q[2]!, col[0]!, col[1]!, col[2]!, STILL);
  for (let k = 0; k < 5; k++) {
    const a = p(x0, r0, k), b = p(x0, r0, k + 1), d = p(x1, r1, k), e = p(x1, r1, k + 1);
    for (const q of [a, b, e, a, e, d]) put(q, c);
    for (const q of [[x0, 0, 0], b, a, [x1, 0, 0], d, e]) put(q, end);
  }
}
