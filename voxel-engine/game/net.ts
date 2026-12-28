/**
 * The fishing net: the fisherman's tool for filling a boat. From a fishing sailboat or a lugger with way on her, shoot the
 * net and sail: it trails astern on two warps under a horseshoe of corks and fills as it is drawn through the water,
 * fastest through a school. Haul it in by answering a few response circles (hud.ts `circle`); each one you miss lets some
 * of the catch slip out.
 *
 *  - What swims in is what is running here now (catches.ts `bite`, running.ts `mood`), as the cane rod would find it, but
 *    only what a net can hold: no shellfish, and nothing that fights hard. Big fish and rare ones stay the rod's
 *  - The boat decides the size (fleet.ts `net`): how many fish it holds, and how fast it fills
 *  - She is slower with it out (`DRAG`), it takes nothing in water shallower than `DEEP`, and you can't use the rod meanwhile
 */
import { Tris, hex } from "../farm/farm-scene";
import { RODS, bite, landed, type Species, type Water } from "./catches";
import { mood, wait, type Sea } from "./running";

export const DRAG = 0.72, DEEP = 1.4;
/** the way she needs on for the net to fish (m/s), and the way past which it takes no more */
const SLOW = 0.35, FAST = 2.4;
/** how far astern the net's mouth trails (m) */
const WARP = 8;
/** a net's share of its rate away from any school */
const THIN = 0.3;
const COD = RODS[1]!;
export type NetSize = { cap: number; rate: number };
const netted = (s: Species) => s.pull <= 3 && s.shape !== "crab" && s.shape !== "lobster" && s.shape !== "ray";

/** one fish in the net (null: nothing here a net would hold) */
export function taken(depth: number, sea: Sea, r = Math.random, water?: Water, ground?: string): { s: Species; cm: number; n: number } | null {
  for (let i = 0; i < 6; i++) { const { s, cm } = bite(depth, COD, r, (x) => mood(x, sea), water, ground); if (netted(s)) return { s, cm, n: landed(s, cm) }; }
  return null;
}
/** how many it takes a second: `way` the boat's speed, `school` how near a school (0..1) */
export const fills = (size: NetSize, way: number, school: number, sea: Sea) => (way < SLOW ? 0 : (size.rate * Math.min(1, way / FAST) * (THIN + (1 - THIN) * school)) / wait(sea));

export class Net {
  out = false;
  size: NetSize = { cap: 0, rate: 0 };
  /** what is in it: how many of each item, and each fish's kind and best length */
  got: Record<string, number> = {}; kinds = new Map<string, number>();
  /** the middle of its mouth, on the water */
  tail: [number, number] = [0, 0];
  private due = 0;
  /** hauling it: the circles still to answer, and the share of the catch kept so far */
  pulls = 0; kept = 1;
  get n() { return Object.values(this.got).reduce((a, b) => a + b, 0); }
  get full() { return this.n >= this.size.cap; }
  shoot(size: NetSize, stern: readonly number[]) { this.clear(); this.out = true; this.size = size; this.tail = [stern[0]!, stern[1]!]; }
  clear() { this.out = false; this.got = {}; this.kinds.clear(); this.due = 0; this.pulls = 0; this.kept = 1; }
  /** drawn along behind her stern; true when a fish swims in */
  tow(dt: number, stern: readonly number[], way: number, depth: number, school: number, sea: Sea, r = Math.random, water?: Water, ground?: string) {
    const dx = this.tail[0] - stern[0]!, dz = this.tail[1] - stern[1]!, l = Math.hypot(dx, dz);
    if (l > WARP) this.tail = [stern[0]! + (dx / l) * WARP, stern[1]! + (dz / l) * WARP];
    if (this.full || this.pulls || depth < DEEP) return false;
    this.due += fills(this.size, way, school, sea) * dt;
    if (this.due < 1) return false;
    this.due -= 1;
    const f = taken(depth, sea, r, water, ground); if (!f) return false;
    const n = Math.min(f.n, this.size.cap - this.n);
    this.got[f.s.item] = (this.got[f.s.item] ?? 0) + n; this.kinds.set(f.s.name, Math.max(f.cm, this.kinds.get(f.s.name) ?? 0));
    return true;
  }
  /** how many circles it takes to haul: more for a heavy net */
  heaves() { return 2 + (this.n > 12 ? 1 : 0) + (this.n > 28 ? 1 : 0); }
  /** in over the side: what is left of the catch */
  land() {
    const out: Record<string, number> = {};
    for (const [k, n] of Object.entries(this.got)) { const m = Math.max(1, Math.round(n * this.kept)); out[k] = m; }
    const kinds = [...this.kinds]; this.clear();
    return { got: out, kinds };
  }
  /** the warps from her quarters, the corks on the water, and the dark of the net under them */
  mesh(out: number[], a: readonly number[], b: readonly number[], wy: number, t: number) {
    if (!this.out) return;
    const m = new Tris(), [tx, tz] = this.tail, sx = (a[0]! + b[0]!) / 2, sz = (a[2]! + b[2]!) / 2, l = Math.hypot(tx - sx, tz - sz) || 1, fx = (tx - sx) / l, fz = (tz - sz) / l;
    const open = Math.min(1, l / WARP), R = 1.7 + (this.n / Math.max(1, this.size.cap)) * 0.7, N = 15;
    // (a horseshoe, open toward the boat: its wings forward, the bag behind)
    const at = (i: number) => { const q = -2.2 + (4.4 * i) / (N - 1), c = Math.cos(q) * R, s = Math.sin(q) * R * open; return [tx + fx * (c - 0.4) - fz * s, wy + 0.02 + Math.sin(t * 2 + i * 0.9) * 0.03, tz + fz * (c - 0.4) + fx * s] as [number, number, number]; };
    const P = Array.from({ length: N }, (_, i) => at(i));
    P.forEach((p, i) => { m.ellipsoid(p[0], p[1], p[2], 0.1, 0.075, 0.1, 0, 7, (lat) => (lat < 0.5 ? CORK : RED)); if (i) line(m, P[i - 1]!, p, 0.014, ROPE); });
    for (let i = 1; i < N; i++) { const p = P[i - 1]!, q = P[i]!; m.quad([p[0], wy - 0.04, p[2]], [q[0], wy - 0.04, q[2]], [q[0] - fx * 0.1, wy - 0.7, q[2] - fz * 0.1], [p[0] - fx * 0.1, wy - 0.7, p[2] - fz * 0.1], MESH); }
    line(m, [a[0]!, a[1]!, a[2]!], side(a, P[0]!, P[N - 1]!), 0.016, ROPE); line(m, [b[0]!, b[1]!, b[2]!], side(b, P[0]!, P[N - 1]!), 0.016, ROPE);
    for (let i = 0; i < m.a.length; i += 6) out.push(m.a[i]!, m.a[i + 1]!, m.a[i + 2]!, m.a[i + 3]!, m.a[i + 4]!, m.a[i + 5]!, 41);
  }
}
const CORK = hex("#d9b277"), RED = hex("#c0452f"), ROPE = hex("#c9b48a"), MESH = hex("#a85a30");
/** the wing's end nearer to a quarter of the boat (so the warps never cross) */
const side = (a: readonly number[], p: [number, number, number], q: [number, number, number]) => (Math.hypot(a[0]! - p[0], a[2]! - p[2]) < Math.hypot(a[0]! - q[0], a[2]! - q[2]) ? p : q);
function line(t: Tris, a: [number, number, number], b: [number, number, number], r: number, col: readonly [number, number, number]) { t.tube(a, b, r, r, 4, col); }
