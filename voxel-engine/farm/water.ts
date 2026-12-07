/**
 * Water as a cellular fluid on the world grid. Each open world cell holds an amount of water from 0 to 1 (a
 * full cell). Only cells that may still move are looked at (the `active` set): water at rest costs nothing,
 * and an edit wakes the water next to it. A step moves water down into an open cell below, then spreads what
 * cannot fall to the open side cells that hold less, so a dug hole next to the pond fills and the pond levels
 * out. Water never flows up, which is enough for holes dug below the water line. Total water is kept.
 */
import { Out } from "../voxelcore";

/** how much of the world the water sees: is a cell open (empty, or something you can walk through)? */
export type Grid = { N: number; NY: number; u: number; y0: number; x0: number; z0: number; occAt(I: number, J: number, K: number): number };

const SPREAD = 0.005; // side flow needs at least this difference (of a cell); smaller ones settle
const LEVEL_EVERY = 4; // steps between levelling the pools that are moving
const FILM = 0.04; // less than this does not spread over a floor (no endless thin film)
const MAX_CELLS = 6000; // per step, so a big flood spreads its cost over frames

export class Water {
  /** water per cell, by cell index (J * N + K) * N + I */
  lvl = new Map<number, number>();
  active = new Set<number>();
  /** cells that fell this step or last: their faces are drawn as falling water */
  falling = new Set<number>();
  /** the mesh needs remaking */
  changed = true;
  private acc = 0;
  private steps = 0;
  readonly NN: number;

  constructor(readonly g: Grid) { this.NN = g.N * g.N; }

  idx(I: number, J: number, K: number) { return (J * this.g.N + K) * this.g.N + I; }
  open(I: number, J: number, K: number) {
    const { N, NY } = this.g;
    if (I < 0 || K < 0 || I >= N || K >= N || J < 0 || J >= NY) return false; // the world's edge holds water in
    const o = this.g.occAt(I, J, K);
    return o === 0 || o === 2 || o === 4;
  }
  at(I: number, J: number, K: number) { return this.lvl.get(this.idx(I, J, K)) ?? 0; }

  /** fill the open cells of a column from `J0` up to the height `y` (metres) */
  fillColumn(I: number, K: number, J0: number, y: number) {
    const { u, y0 } = this.g, top = (y - y0) / u;
    for (let J = J0; J < top; J++) if (this.open(I, J, K)) this.lvl.set(this.idx(I, J, K), Math.min(1, top - J));
    this.changed = true;
  }

  /** wake the water in and around a region of cells (end-exclusive) after an edit */
  wake(r: number[]) {
    const { N, NY } = this.g;
    for (let J = Math.max(0, r[1]! - 1); J <= Math.min(NY - 1, r[4]!); J++)
      for (let K = Math.max(0, r[2]! - 1); K <= Math.min(N - 1, r[5]!); K++)
        for (let I = Math.max(0, r[0]! - 1); I <= Math.min(N - 1, r[3]!); I++) {
          const i = this.idx(I, J, K);
          if (this.lvl.has(i)) this.active.add(i);
        }
  }
  /**
   * Something solid now fills a region: the water in it is pushed out, up onto the cells above (so a block
   * dropped into the pond raises it a little rather than deleting water).
   */
  displace(r: number[]) {
    for (let J = r[1]!; J < r[4]!; J++) for (let K = r[2]!; K < r[5]!; K++) for (let I = r[0]!; I < r[3]!; I++) {
      const i = this.idx(I, J, K), w = this.lvl.get(i);
      if (!w || this.open(I, J, K)) continue;
      this.lvl.delete(i);
      let JJ = r[4]!; // the first open cell above the region, filled up as far as it takes
      let left = w;
      while (left > 1e-4 && JJ < this.g.NY && this.open(I, JJ, K)) {
        const j = this.idx(I, JJ, K), h = this.lvl.get(j) ?? 0, m = Math.min(left, 1 - h);
        if (m > 0) { this.lvl.set(j, h + m); this.active.add(j); left -= m; }
        JJ++;
      }
    }
    this.wake(r); this.changed = true;
  }

  /** advance by `dt` seconds; water falls about 3 m/s whatever the cell size. Returns true when anything moved */
  update(dt: number) {
    if (!this.active.size) { if (this.falling.size) { this.falling.clear(); this.changed = true; } return false; }
    const rate = 3 / this.g.u; // steps per second
    this.acc = Math.min(this.acc + dt * rate, 4);
    let moved = false;
    while (this.acc >= 1) { this.acc -= 1; if (this.step()) moved = true; }
    return moved;
  }

  /** one step over the active cells */
  step() {
    const { N } = this.g, NN = this.NN, lvl = this.lvl;
    const list = Array.from(this.active);
    this.active = new Set();
    // the lowest first, so a column drains from the bottom and does not leave gaps
    list.sort((a, b) => a - b);
    const next = this.active, fell = new Set<number>();
    let moved = false, n = 0;
    const touch = (i: number) => {
      next.add(i);
      // the water around it may move now
      for (const d of [-1, 1, -N, N, -NN, NN]) if (lvl.has(i + d)) next.add(i + d);
    };
    for (const i of list) {
      if (++n > MAX_CELLS) { next.add(i); continue; }
      let w = lvl.get(i);
      if (!w) continue;
      const I = i % N, K = Math.floor(i / N) % N, J = Math.floor(i / NN);
      // 1. down
      const downOpen = this.open(I, J - 1, K);
      if (downOpen) {
        const b = i - NN, h = lvl.get(b) ?? 0;
        if (h < 1) {
          const m = Math.min(w, 1 - h);
          lvl.set(b, h + m); w -= m; fell.add(b); moved = true;
          if (w < 1e-4) { lvl.delete(i); w = 0; } else lvl.set(i, w);
          touch(b); touch(i);
          if (!w) continue;
        }
      }
      // 2. sideways, on a floor (solid or full water below)
      if (downOpen && (lvl.get(i - NN) ?? 0) < 0.999) continue;
      if (w < FILM) { // a film: it only runs off an edge, where it can fall
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const II = I + dx, KK = K + dz, j = this.idx(II, J, KK);
          if (!this.open(II, J, KK) || lvl.has(j) || !this.open(II, J - 1, KK) || (lvl.get(j - NN) ?? 0) >= 0.999) continue;
          lvl.set(j, w); lvl.delete(i); touch(j); touch(i); moved = true; w = 0; break;
        }
        if (!w) continue;
        // otherwise films gather into the neighbouring film that holds most, so a puddle forms instead
        let best = -1, bw = w;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const j = this.idx(I + dx, J, K + dz), h = lvl.get(j) ?? 0;
          if (h > 0 && (h > bw || (h === bw && j > i)) && this.surface(j)) { best = j; bw = h; }
        }
        if (best >= 0) { lvl.set(best, lvl.get(best)! + w); lvl.delete(i); touch(best); touch(i); moved = true; }
        continue;
      }
      let lower = 0;
      const nb = [0, 0, 0, 0], nw = [0, 0, 0, 0];
      const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
      for (let s = 0; s < 4; s++) {
        const II = I + sides[s]![0], KK = K + sides[s]![1];
        if (!this.open(II, J, KK)) continue;
        const j = this.idx(II, J, KK), h = lvl.get(j) ?? 0;
        // (a dry cell over a drop counts as holding a little, so even a film runs over the edge)
        if (w - h > SPREAD) { nb[lower] = j; nw[lower] = h > 0 || !this.open(II, J - 1, KK) || (lvl.get(j - NN) ?? 0) >= 0.999 ? h : 1e-9; lower++; }
      }
      if (!lower) continue;
      // a dry neighbour only gets water if its share is no film (or the water would spread thin, gather, spread...)
      if (w / (lower + 1) < FILM) {
        let k = 0;
        for (let s = 0; s < lower; s++) if (nw[s]! > 0) { nb[k] = nb[s]!; nw[k] = nw[s]!; k++; }
        lower = k;
        if (!lower) continue;
      }
      let given = 0;
      for (let s = 0; s < lower; s++) {
        const m = (w - nw[s]!) / (lower + 1);
        lvl.set(nb[s]!, (nw[s]! > 1e-6 ? nw[s]! : 0) + m); given += m; touch(nb[s]!);
      }
      w -= given; lvl.set(i, w); touch(i); moved = true;
    }
    for (const i of this.falling) if (!fell.has(i)) this.changed = true;
    this.falling = fell;
    if (++this.steps % LEVEL_EVERY === 0 && this.level()) moved = true;
    if (moved) this.changed = true;
    return moved;
  }

  /** a cell on top of a body of water that rests on something (ground, or full water) */
  private surface(i: number) {
    const w = this.lvl.get(i);
    if (!w || this.lvl.has(i + this.NN)) return false;
    const N = this.g.N, I = i % N, K = Math.floor(i / N) % N, J = Math.floor(i / this.NN);
    return !this.open(I, J - 1, K) || (this.lvl.get(i - this.NN) ?? 0) >= 0.999;
  }
  /**
   * Side flow alone evens a pool out only slowly (it spreads like heat). So every few steps each pool surface
   * that is moving (its cells side by side in one layer) is made flat at once, keeping its water. Returns true
   * when anything changed.
   */
  private level() {
    const N = this.g.N, seen = new Set<number>(), lvl = this.lvl;
    let any = false;
    for (const s of this.active) {
      if (seen.has(s) || !this.surface(s)) continue;
      const comp = [s]; seen.add(s);
      let sum = 0, lo = Infinity, hi = -Infinity;
      for (let c = 0; c < comp.length; c++) {
        const i = comp[c]!, w = lvl.get(i)!;
        sum += w; lo = Math.min(lo, w); hi = Math.max(hi, w);
        for (const d of [1, -1, N, -N]) {
          const j = i + d;
          if (seen.has(j) || !lvl.has(j)) continue;
          if (Math.abs((j % N) - (i % N)) > 1) continue; // (wrapped round a row)
          if (!this.surface(j)) continue;
          seen.add(j); comp.push(j);
        }
      }
      if (hi - lo < 1e-4 || comp.length < 2 || sum / comp.length < FILM) continue; // (films gather on their own)
      const avg = sum / comp.length;
      for (const i of comp) { lvl.set(i, avg); this.active.add(i); }
      any = true; this.changed = true;
    }
    return any;
  }

  /**
   * The water's surface (7 floats a vertex): a top where nothing wet is above, sides where it stands higher
   * than an open neighbour, a bottom under falling water. Colour carries the face normal (as n * 0.5 + 0.5)
   * and alpha is 1 - how fast it flows, for the water shader. Tops of the same height merge along x.
   */
  mesh() {
    const { NN } = this, { N, u, x0, y0, z0 } = this.g, out = new Out(), tops: number[] = [];
    const q = (v: number) => Math.round(v * 64) / 64;
    for (const [i, w] of this.lvl) {
      const I = i % N, K = Math.floor(i / N) % N, J = Math.floor(i / NN);
      const fall = this.falling.has(i), flow = fall ? 0.9 : 0;
      const above = this.lvl.get(i + NN) ?? 0, h = above > 0 ? 1 : w;
      const X0 = x0 + I * u, X1 = X0 + u, Y0 = y0 + J * u, Z0 = z0 + K * u, Z1 = Z0 + u, Y1 = Y0 + h * u;
      if (!above && this.open(I, J + 1, K)) tops.push(J, K, q(w), I, fall ? 1 : 0);
      // sides that show: an open neighbour holding less (a waterfall's sides, a pool's edge in the air)
      const side = (II: number, KK: number) => {
        const j = this.idx(II, J, KK), o = this.lvl.get(j) ?? 0;
        if (o >= h - 0.03) return -1; // (looked at first: it is cheaper than asking the world)
        const oh = this.lvl.has(j + NN) ? 1 : o;
        return oh < h - 0.03 && this.open(II, J, KK) ? Y0 + oh * u : -1;
      };
      let b: number;
      if ((b = side(I + 1, K)) >= 0) out.quad([X1, b, Z0, X1, Y1, Z0, X1, Y1, Z1, X1, b, Z1], 1, 0.5, 0.5, 1 - flow);
      if ((b = side(I - 1, K)) >= 0) out.quad([X0, b, Z0, X0, b, Z1, X0, Y1, Z1, X0, Y1, Z0], 0, 0.5, 0.5, 1 - flow);
      if ((b = side(I, K + 1)) >= 0) out.quad([X0, b, Z1, X1, b, Z1, X1, Y1, Z1, X0, Y1, Z1], 0.5, 0.5, 1, 1 - flow);
      if ((b = side(I, K - 1)) >= 0) out.quad([X0, b, Z0, X0, Y1, Z0, X1, Y1, Z0, X1, b, Z0], 0.5, 0.5, 0, 1 - flow);
      if (!this.lvl.has(i - NN) && this.open(I, J - 1, K)) out.quad([X0, Y0, Z0, X1, Y0, Z0, X1, Y0, Z1, X0, Y0, Z1], 0.5, 0, 0.5, 1 - flow);
    }
    // tops: sorted by layer, row, height (in 64ths), falling, then x, and merged into runs along x
    const n = tops.length / 5, keys = new Float64Array(n);
    for (let k = 0; k < n; k++) keys[k] = ((tops[k * 5]! * N + tops[k * 5 + 1]!) * 130 + Math.round(tops[k * 5 + 2]! * 64) * 2 + tops[k * 5 + 4]!) * N + tops[k * 5 + 3]!;
    keys.sort();
    for (let s = 0; s < n; ) {
      const k0 = keys[s]!, I0 = k0 % N, rest = (k0 - I0) / N;
      let I1 = I0 + 1, e = s + 1;
      while (e < n && keys[e] === k0 + (I1 - I0)) { I1++; e++; }
      const wf = rest % 130, JK = (rest - wf) / 130, K = JK % N, J = (JK - K) / N, f = wf % 2, w = (wf - f) / 128;
      const y = y0 + (J + w) * u, X0 = x0 + I0 * u, X1 = x0 + I1 * u, Z0 = z0 + K * u, Z1 = Z0 + u;
      out.quad([X0, y, Z0, X0, y, Z1, X1, y, Z1, X1, y, Z0], 0.5, 1, 0.5, f ? 0.1 : 1);
      s = e;
    }
    this.changed = false;
    return out.floats.slice();
  }

  /** total water, in cells (for tests: it should not change) */
  volume() { let v = 0; for (const w of this.lvl.values()) v += w; return v; }
}
