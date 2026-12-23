/**
 * The shape of an island you can make your own: what the land tools of build mode (game/shaper.ts) change.
 *
 * The island is still the scene's height and colour function (island/chain/home.ts); `Land` lies over it as a sparse
 * map of 1 m cells (the yard's grid), so only what you changed is kept and saved. A cell can hold
 *
 *  - its ground: flat at a height (terraces, added land), or its four corners' heights (a ramp, a smoothed slope),
 *  - water, by the height of its surface: ponds and streams stand at the height of the land they are dug in, and
 *    fall where the next cell's water is lower; `SEA` is a cell cut down to the sea,
 *  - a paint: grass, sand, dirt, paving, a flower meadow.
 *
 * Heights are whole decimetres (the home isle's 10 cm grid). Between the cells the ground is finished here, not
 * stored: outer corners of terraces, ponds and paint are rounded, banks slope into water so you can wade in and out,
 * and low land you add runs down into the sea as a beach.
 *
 * Some ground never changes (`Plan.locked`: the house's foundation); what stands on the rest is moved first (game/grounds.ts). A change is a list of whole cells as they are afterwards (`Patch`), so taking it back, saving it and
 * telling friends online are all the same thing, and doing one twice does no harm.
 */
type RGB = readonly [number, number, number];
import { setting } from "./setting";
export type Cell = { h?: number[]; w?: number; g?: number };
/** cells as they are after a change: [cell, paint, water (NO: none), ...heights], or [cell] for untouched ground */
export type Patch = number[][];
/** the water of a cell that is open to the sea */
export const SEA = -1;
const NO = -99;
/** how far a terrace tool steps (dm), and the lowest and highest land it makes */
export const STEP = 5, TOP = 80;
/** a pond's depth (m), how steeply its banks go down, and how steeply a beach does */
const DEEP = 0.6, BANK = 1.1, BEACH = 0.8;
export const PAINTS = ["", "grass", "sand", "dirt", "paving", "meadow"] as const;
export const MEADOW = 5;

export type Plan = {
  /** the island's id (the save's key) and half its world's width (m) */
  isle: string; half: number;
  /** the line the sea stands at */
  waterY: number;
  /** the island as the scene made it */
  height(x: number, z: number): number;
  /** its colours, for ground at height h */
  color(x: number, z: number, h: number): RGB;
  inner(x: number, z: number): readonly RGB[];
  /** colours of changed ground */
  paint(g: number, x: number, z: number): RGB; sand: RGB; wet: RGB; bed: RGB; 
  /** what shows in the sides of changed ground (in bands, like `inner`) */
  cliff(x: number, z: number): readonly RGB[];
  /** why the ground here can't be shaped (null: it can); `paint`: or painted */
  locked(x: number, z: number, paint: boolean): string | null;
};

const EDGES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dm = (v: number) => Math.round(v * 10) / 10;

export class Land {
  cells = new Map<number, Cell>();
  /** goes up with every change */
  v = 0;
  readonly N: number;
  /** cells whose ground is shaped, or next to one that is (all others are the scene's own ground) */
  private near: Uint8Array;
  private any = false;
  /** cells that never change (Plan.locked), asked once: 1 free, 2 locked */
  private kept: Uint8Array;
  /** each cell's height in the middle, worked out when first asked for */
  private mids: Float32Array;
  constructor(readonly plan: Plan) {
    this.N = 2 * plan.half; this.near = new Uint8Array(this.N * this.N); this.kept = new Uint8Array(this.N * this.N); this.mids = new Float32Array(this.N * this.N).fill(NaN);
  }

  // ───────────────────────── cells ─────────────────────────
  at(x: number, z: number) {
    const i = Math.floor(x + this.plan.half), k = Math.floor(z + this.plan.half);
    return i < 0 || k < 0 || i >= this.N || k >= this.N ? -1 : k * this.N + i;
  }
  /** a cell's low corner in the world */
  corner(c: number): [number, number] { return [(c % this.N) - this.plan.half, Math.floor(c / this.N) - this.plan.half]; }
  /** the cell (dx, dz) along from c, or -1 */
  step(c: number, dx: number, dz: number) {
    const i = (c % this.N) + dx, k = Math.floor(c / this.N) + dz;
    return i < 0 || k < 0 || i >= this.N || k >= this.N ? -1 : k * this.N + i;
  }
  private fixed(c: number) { const [x, z] = this.corner(c); return (this.kept[c] ||= this.plan.locked(x + 0.5, z + 0.5, false) ? 2 : 1) === 2; }
  private shaped(c: number) { const e = this.cells.get(c); return !!e && (e.h !== undefined || e.w !== undefined); }
  water(c: number) { return this.cells.get(c)?.w; }
  /** the height of a cell's water (m) */
  private surf(w: number) { return w === SEA ? this.plan.waterY : w / 10; }
  /** the height in a cell's middle (its water's surface, if it has water) */
  mid(c: number) {
    const m = this.mids[c]!;
    if (m === m) return m;
    const e = this.cells.get(c), [x, z] = this.corner(c);
    return (this.mids[c] = e?.w !== undefined ? this.surf(e.w) : e?.h ? e.h.reduce((a, b) => a + b, 0) / e.h.length / 10 : this.plan.height(x + 0.5, z + 0.5));
  }
  /** a dry cell's ground at a point (held inside the cell) */
  private ground(c: number, x: number, z: number) {
    const [x0, z0] = this.corner(c), u = clamp(x - x0, 0.02, 0.98), v = clamp(z - z0, 0.02, 0.98), h = this.cells.get(c)?.h;
    if (!h) return this.plan.height(x0 + u, z0 + v);
    if (h.length === 1) return h[0]! / 10;
    return (h[0]! * (1 - u) * (1 - v) + h[1]! * u * (1 - v) + h[2]! * u * v + h[3]! * (1 - u) * v) / 10;
  }

  // ───────────────────────── the ground ─────────────────────────
  heightAt = (x: number, z: number): number => {
    if (!this.any) return this.plan.height(x, z);
    const c = this.at(x, z);
    if (c < 0 || !this.near[c]) return this.plan.height(x, z);
    const e = this.cells.get(c);
    if (e?.w !== undefined) return dm(this.bed(c, x, z, this.surf(e.w) - DEEP, this.surf(e.w), false));
    const o = e?.h && e.h.length > 1 ? c : this.round(c, x, z, (n) => this.water(n) === undefined, (a, b) => Math.abs(this.mid(a) - this.mid(b)) < 0.25);
    const h = this.cells.get(o)?.h ? dm(this.ground(o, x, z)) : this.plan.height(x, z);
    // (sea bed beside land you added: the land runs down into it as a beach)
    return h < this.plan.waterY && !this.fixed(c) ? dm(this.bed(o, x, z, h, 0.95, true)) : h;
  };
  /**
   * Whose ground a point is: its cell's, or (in the rounded-off outer corner of a cell) the neighbours', where both
   * neighbours at that corner are alike and the cell isn't
   */
  private round(c: number, x: number, z: number, ok: (n: number) => boolean, same: (a: number, b: number) => boolean) {
    const R = 0.5, [x0, z0] = this.corner(c), u = x - x0 - 0.5, v = z - z0 - 0.5;
    if (Math.hypot(u, v) <= R) return c;
    const sx = u > 0 ? 1 : -1, sz = v > 0 ? 1 : -1, a = this.step(c, sx, 0), b = this.step(c, 0, sz), d = this.step(c, sx, sz);
    if (a < 0 || b < 0 || d < 0 || !ok(a) || !ok(b) || same(c, a) || same(c, b) || same(c, d) || !same(a, b)) return c;
    return this.fixed(c) ? c : a;
  }
  /** the ground in a wet cell: `floor`, or the slope down from the dry land beside it. `beach`: only from low land you added */
  private bed(c: number, x: number, z: number, floor: number, surf: number, beach: boolean) {
    const [x0, z0] = this.corner(c), k = beach ? BEACH : BANK, R = 0.7;
    const dry = (n: number) => n >= 0 && this.water(n) === undefined && (beach ? this.shaped(n) && this.mid(n) <= surf && this.mid(n) > this.plan.waterY : this.mid(n) > surf - 0.05);
    let h = floor;
    const slope = (n: number, d: number) => {
      const g = this.ground(n, x, z), lip = beach ? 0 : Math.max(0, g - surf) / 3; // (steep down to the water, so a stream keeps its width on a hillside)
      h = Math.max(h, d < lip ? g - 3 * d : Math.min(g, beach ? g : surf) - k * (d - lip) - (beach ? 2.5 * Math.max(0, d - 0.65) : 0));
    };
    for (const [dx, dz] of RING) {
      const n = this.step(c, dx, dz);
      if (!dry(n)) continue;
      const u = Math.max(0, dx > 0 ? x0 + 1 - x : dx < 0 ? x - x0 : 0), v = Math.max(0, dz > 0 ? z0 + 1 - z : dz < 0 ? z - z0 : 0);
      if (dx && dz && u < R && v < R && dry(this.step(c, dx, 0)) && dry(this.step(c, 0, dz))) slope(n, Math.max(0, R - Math.hypot(R - u, R - v))); // (a rounded inner corner)
      else slope(n, Math.hypot(u, v));
    }
    return h;
  }
  colorAt = (x: number, z: number): RGB => {
    const P = this.plan, h = this.heightAt(x, z), c = this.any ? this.at(x, z) : -1;
    if (c < 0) return P.color(x, z, h);
    const e = this.cells.get(c), top = e?.w !== undefined ? this.surf(e.w) : P.waterY;
    if (h < top) return e?.w !== undefined || h > P.height(x, z) ? (h < top - 0.35 ? P.bed : P.wet) : P.color(x, z, h);
    if (e?.w !== undefined) { const l = P.cliff(x, z); return l[((Math.floor((h - 0.05) / 0.6) % l.length) + l.length) % l.length]!; } // (a bank is bare earth)
    const g = (n: number) => this.cells.get(n)?.g ?? 0, o = this.round(c, x, z, () => true, (a, b) => g(a) === g(b)), p = g(o);
    if (p) return P.paint(p, x, z);
    if (!this.near[c]) return P.color(x, z, h);
    return P.height(x, z) < P.waterY ? (h <= 0.7 ? P.sand : P.paint(1, x, z)) : P.color(x, z, h); // (land won from the sea)
  };
  innerAt = (x: number, z: number): readonly RGB[] => {
    const c = this.any ? this.at(x, z) : -1;
    return c >= 0 && this.near[c] ? this.plan.cliff(x, z) : this.plan.inner(x, z);
  };
  /** has the ground under a box been changed (`paint`: or painted)? */
  touched(x0: number, z0: number, x1: number, z1: number, paint = false) {
    if (!this.cells.size) return false;
    for (let z = Math.floor(z0); z < z1; z++) for (let x = Math.floor(x0); x < x1; x++) { const c = this.at(x + 0.5, z + 0.5); if (this.shaped(c) || (paint && this.cells.has(c))) return true; }
    return false;
  }

  // ───────────────────────── changes ─────────────────────────
  private pack(c: number): number[] { const e = this.cells.get(c); return e ? [c, e.g ?? 0, e.w ?? NO, ...(e.h ?? [])] : [c]; }
  /** those cells as they are now (what takes a change back) */
  now(p: Patch): Patch { return p.map((e) => this.pack(e[0]!)); }
  /** make a change; the ground it can alter, in metres [x0, z0, x1, z1], or null if there was nothing in it */
  apply(p: Patch): [number, number, number, number] | null {
    const r: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const e of p) {
      const c = e?.[0];
      if (!Array.isArray(e) || !Number.isInteger(c) || c! < 0 || c! >= this.N * this.N || !e.every(Number.isInteger)) continue;
      const [x, z] = this.corner(c!), paintOnly = e.length < 4 && (e[2] ?? NO) === NO;
      if (this.plan.locked(x + 0.5, z + 0.5, paintOnly)) continue; // (a save or a friend's copy from another version)
      const g = clamp(e[1] ?? 0, 0, PAINTS.length - 1), w = e[2] ?? NO, h = e.slice(3).map((v) => clamp(v, -30, TOP));
      if (e.length < 2 || (!g && w === NO && !h.length)) this.cells.delete(c!);
      else this.cells.set(c!, { ...(g ? { g } : {}), ...(w !== NO ? { w: clamp(w, SEA, TOP) } : h.length === 1 || h.length === 4 ? { h } : {}) });
      r[0] = Math.min(r[0], x - 1); r[1] = Math.min(r[1], z - 1); r[2] = Math.max(r[2], x + 2); r[3] = Math.max(r[3], z + 2);
    }
    if (r[0] > r[2]) return null;
    this.v++; this.index(r);
    return r;
  }
  /** note which cells are shaped or beside one, and forget the heights worked out there */
  private index([x0, z0, x1, z1]: readonly number[]) {
    this.any = this.cells.size > 0;
    for (let z = z0!; z < z1!; z++) for (let x = x0!; x < x1!; x++) {
      const c = this.at(x, z); if (c < 0) continue;
      this.mids[c] = NaN;
      this.near[c] = this.shaped(c) || RING.some(([dx, dz]) => this.shaped(this.step(c, dx, dz))) ? 1 : 0;
    }
  }

  /** would any water by these cells run out over land lower than it? */
  private spills(p: Patch) {
    const seen = new Set<number>();
    for (const [c] of p) for (const [dx, dz] of [[0, 0], ...EDGES]) seen.add(this.step(c!, dx!, dz!));
    for (const c of seen) {
      const w = c < 0 ? undefined : this.water(c);
      if (w === undefined || w === SEA) continue;
      for (const [dx, dz] of EDGES) {
        const n = this.step(c, dx, dz);
        if (n < 0 || this.water(n) !== undefined || this.mid(n) < this.plan.waterY) continue; // (it may fall into lower water, and into the sea)
        if (this.lip(c, n, dx, dz) < w / 10 + 0.02) return true;
      }
    }
    return false;
  }
  /** the lowest ground of cell n along its edge with c (n is c's neighbour toward dx, dz) */
  private lip(c: number, n: number, dx: number, dz: number) {
    const [x, z] = this.corner(c);
    let m = Infinity;
    for (const t of [0.05, 0.35, 0.65, 0.95]) m = Math.min(m, this.ground(n, x + (dx ? (dx > 0 ? 1 : 0) : t), z + (dz ? (dz > 0 ? 1 : 0) : t)));
    return m;
  }
  /** do `make`'s changes on trial: `f` looks at the land with them made, then everything is put back */
  private trial<T>(p: Patch, f: () => T): T { const was = this.now(p); this.apply(p); try { return f(); } finally { this.apply(was); this.v -= 2; } }

  /**
   * What a tool does with its brush on these cells (the first is the one pointed at), facing `dir`: the change, or why
   * it can't. Nothing is changed yet. Ground that may not change is left out of the brush.
   */
  plans(tool: ToolId, brush: number[], dir: readonly [number, number], busy: (c: number, how: "move" | "wet" | "paint") => string | null): Patch | string {
    const c0 = brush[0]!, P = this.plan, painting = tool.startsWith("paint"), how = painting ? "paint" : tool === "water" || tool === "sea" ? "wet" : "move";
    const no = (c: number) => { const [x, z] = this.corner(c); return P.locked(x + 0.5, z + 0.5, painting) ?? (tool === "restore" ? null : busy(c, how)); };
    const why = no(c0); if (why) return why;
    const cells = brush.filter((c) => c >= 0 && !no(c)), out: Patch = [];
    const put = (c: number, e: Cell) => out.push([c, e.g ?? 0, e.w ?? NO, ...(e.h ?? [])]), g = (c: number) => this.cells.get(c)?.g;
    if (painting) {
      const k = +tool.slice(6);
      for (const c of cells) if (this.water(c) === undefined && this.mid(c) > P.waterY && (g(c) ?? 0) !== k) put(c, { ...this.cells.get(c), g: k });
      return out.length ? out : this.water(c0) !== undefined || this.mid(c0) <= P.waterY ? "Paint dry ground" : "It's like that already";
    }
    if (tool === "restore") {
      for (const c of brush) if (c >= 0 && this.cells.has(c)) { const w = this.shaped(c) && busy(c, "move"); if (w) return w; out.push([c]); }
      if (!out.length) return "This ground is as you found it";
    } else if (tool === "raise" || tool === "lower") {
      const up = tool === "raise", m = Math.round(this.mid(c0) * 10);
      if (!up && this.water(c0) !== undefined) return "Raise the ground to fill the water in";
      let T = up ? (Math.floor(m / STEP) + 1) * STEP : (Math.ceil(m / STEP) - 1) * STEP;
      if (Math.abs(T - m) < 3 && !(up && this.water(c0) !== undefined)) T += up ? STEP : -STEP;
      if (up) T = Math.max(T, STEP);
      if (T > TOP) return "That's as high as the land goes";
      if (!up && m <= 0) return "That's down at the sea already";
      for (const c of cells) {
        const h = Math.round(this.mid(c) * 10), wet = this.water(c) !== undefined;
        if (up ? h < T || wet : h > T && !wet) put(c, T < 0 ? { w: SEA } : { h: [T], g: g(c) });
      }
    } else if (tool === "slope") {
      for (const [dx, dz] of [dir, [-dir[1], dir[0]], [dir[1], -dir[0]], [-dir[0], -dir[1]]] as [number, number][]) {
        const foot = this.step(c0, -dx, -dz); if (foot < 0) continue;
        const L = Math.round(this.mid(foot) * 10);
        if (L < 0) continue;
        for (let n = 1; n <= 6 && !out.length; n++) {
          const end = this.step(c0, dx * n, dz * n); if (end < 0 || this.water(end) !== undefined) break;
          const T = Math.round(this.mid(end) * 10);
          if (T - L < 3 || T - L > n * 5.5) continue;
          for (const lane of cells) {
            const [a, b] = [(lane % this.N) - (c0 % this.N), Math.floor(lane / this.N) - Math.floor(c0 / this.N)];
            if (a * dx + b * dz !== 0) continue; // (the brush's row across the ramp)
            for (let j = 0; j < n; j++) {
              const c = this.step(lane, dx * j, dz * j); if (c < 0) continue;
              const w = no(c); if (w) { if (lane === c0) return w; continue; }
              const lo = Math.round(L + ((T - L) * j) / n), hi = Math.round(L + ((T - L) * (j + 1)) / n);
              // corners: (x0,z0) (x1,z0) (x1,z1) (x0,z1)
              put(c, { h: dx > 0 ? [lo, hi, hi, lo] : dx < 0 ? [hi, lo, lo, hi] : dz > 0 ? [lo, lo, hi, hi] : [hi, hi, lo, lo], g: g(c) });
            }
          }
        }
        if (out.length) break;
      }
      if (!out.length) return "Put the ramp at the foot of a step, a metre or two from it";
    } else if (tool === "smooth") {
      const W = [1, 3, 3, 1];
      const corner = (c: number, a: number, b: number) => { // (a soft average of the 4 x 4 cells round a corner)
        let s = 0, t = 0;
        for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const n = this.step(c, a + i - 2, b + k - 2); if (n < 0 || this.water(n) !== undefined) continue; const w = W[i]! * W[k]!; s += this.mid(n) * w; t += w; }
        return Math.round((s / t) * 10);
      };
      for (const c of cells) if (this.water(c) === undefined && this.mid(c) > P.waterY) put(c, { h: [corner(c, 0, 0), corner(c, 1, 0), corner(c, 1, 1), corner(c, 0, 1)], g: g(c) });
      if (!out.length) return "Smooth dry land";
    } else if (tool === "shore") {
      for (const c of cells) if (this.water(c) === SEA || (this.water(c) === undefined && this.mid(c) <= P.waterY)) put(c, { h: [STEP], g: g(c) });
      if (!out.length) return "Tap the water by the shore";
    } else if (tool === "sea") {
      for (const c of cells) if (this.water(c) !== SEA && this.mid(c) > P.waterY) put(c, { w: SEA });
      if (!out.length) return "That's sea already";
    } else if (tool === "water") {
      const wet = new Map<number, number>(), w = (n: number) => wet.get(n) ?? this.water(n);
      const dig = (set: number[], deep: number): string | null => {
        let low = Infinity, rim = Infinity;
        const falls: number[] = [];
        for (const c of set) { const [x, z] = this.corner(c); for (const [u, v] of [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]]) low = Math.min(low, this.ground(c, x + u!, z + v!)); }
        const by: number[] = [];
        for (const c of set) for (const [dx, dz] of EDGES) {
          const n = this.step(c, dx, dz); if (n < 0 || set.includes(n)) continue;
          const nw = w(n);
          if (nw !== undefined) { by.push(nw); continue; }
          if (this.mid(n) < P.waterY) { by.push(SEA); continue; }
          const l = this.lip(c, n, dx, dz);
          if (l < low - 0.35) falls.push(n); else rim = Math.min(rim, l);
        }
        // as high as the lowest rim holds it, or level with the water it joins if that is only a little lower
        let W = Math.floor((Math.min(low, rim) - 0.1) * 10 + 1e-6);
        for (const n of by) if (n <= W && W - n <= 3) { W = n; break; }
        for (const c of set) wet.set(c, W <= 0 ? SEA : W);
        for (const n of falls) if (!wet.has(n) && W > 0) { // (over the edge of a cliff: a pool for it to fall into)
          if (deep > 8) return "The water would run away down the hill here";
          const why = no(n); if (why) return `The water would fall here, but: ${why.toLowerCase()}`;
          const r = dig([n], deep + 1); if (r) return r;
        }
        return null;
      };
      const dry = cells.filter((c) => this.water(c) === undefined && this.mid(c) > P.waterY);
      if (!dry.length) return "There's water here already";
      const r = dig(dry, 0); if (r) return r;
      for (const [c, v] of wet) put(c, { w: v });
    }
    if (!out.length) return "It's like that already";
    if (this.trial(out, () => this.spills(out))) return tool === "water" ? "The water would run out here: try a flatter spot" : "The water beside it would run out: dig water here too";
    return out;
  }
  /** would water run out with a change made? */
  leaks(p: Patch) { return p.length > 0 && this.trial(p, () => this.spills(p)); }
  /** the ground as it would be with a change made: `f` reads it, then it is put back */
  preview<T>(p: Patch, f: () => T) { return this.trial(p, f); }

  // ───────────────────────── what is drawn on it ─────────────────────────
  /** ponds, streams and falls for the viewer's water (its format: the colour is the normal, alpha 1 still, 0.1 falling) */
  still = (): Float32Array => {
    const v: number[] = [], quad = (p: number[][], n: number[], a: number) => { for (const i of [0, 1, 2, 0, 2, 3]) v.push(p[i]![0]!, p[i]![1]!, p[i]![2]!, n[0]! * 0.5 + 0.5, n[1]! * 0.5 + 0.5, n[2]! * 0.5 + 0.5, a); };
    for (const [c, e] of this.cells) {
      if (e.w === undefined || e.w === SEA) continue;
      const [x, z] = this.corner(c), y = e.w / 10;
      let runs = false;
      for (const [dx, dz] of EDGES) {
        const n = this.step(c, dx, dz); if (n < 0) continue;
        const w = this.water(n), to = w !== undefined ? this.surf(w) : this.mid(n) < this.plan.waterY ? this.plan.waterY : y;
        if (to > y - 0.05) { if (w !== undefined && w !== e.w) runs = true; continue; }
        runs = true;
        const X = dx ? x + (dx > 0 ? 1.03 : -0.03) : x, Z = dz ? z + (dz > 0 ? 1.03 : -0.03) : z, X1 = dx ? X : x + 1, Z1 = dz ? Z : z + 1;
        const f = [[X, to - 0.05, Z], [X1, to - 0.05, Z1], [X1, y, Z1], [X, y, Z]];
        quad(dx > 0 || dz < 0 ? f.reverse() : f, [dx, 0, dz], 0.1);
      }
      quad([[x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z]], [0, 1, 0], runs ? 0.55 : 1);
    }
    return new Float32Array(v);
  };
  /** the flowers of painted meadows (7 floats a vertex; they sway like the wild ones) */
  flowers(taken: (x: number, z: number) => boolean): Float32Array {
    const v: number[] = [], HEADS: RGB[] = [[0.93, 0.3, 0.27], [0.98, 0.83, 0.3], [0.95, 0.94, 0.9], [0.62, 0.45, 0.85], [0.95, 0.55, 0.7]], GREEN: RGB = [0.36, 0.56, 0.22];
    const tri = (p: number[][], c: RGB, y0: number) => { for (const q of p) v.push(q[0]!, q[1]!, q[2]!, c[0], c[1], c[2], 42 + clamp(q[1]! - y0, 0, 1)); };
    for (const [c, e] of this.cells) {
      if (e.g !== MEADOW || e.w !== undefined) continue;
      const [x0, z0] = this.corner(c);
      if (taken(x0 + 0.5, z0 + 0.5)) continue;
      const r = (k: number) => { const s = Math.sin(c * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
      for (let k = 0; k < 9; k++) {
        const x = x0 + 0.08 + 0.84 * r(k), z = z0 + 0.08 + 0.84 * r(k + 20), y = this.heightAt(x, z), H = 0.2 + 0.24 * r(k + 40), a = r(k + 60) * 6.28, w = 0.03, dx = Math.cos(a), dz = Math.sin(a);
        tri([[x - dx * w, y, z - dz * w], [x + dx * w, y, z + dz * w], [x, y + H, z]], GREEN, y);
        tri([[x - dz * w, y, z + dx * w], [x + dz * w * 3, y + H * 0.6, z - dx * w * 3], [x + dz * w, y, z - dx * w]], GREEN, y);
        const col = HEADS[Math.floor(r(k + 80) * HEADS.length)]!, R = 0.045 + 0.02 * r(k + 90);
        for (let i = 0; i < 4; i++) { const p = a + (i * Math.PI) / 2, q = p + Math.PI / 2; tri([[x, y + H - 0.02, z], [x + Math.cos(q) * R, y + H + 0.025, z + Math.sin(q) * R], [x + Math.cos(p) * R, y + H + 0.025, z + Math.sin(p) * R]], col, y); }
      }
    }
    return new Float32Array(v);
  }

  // ───────────────────────── saving ─────────────────────────
  private get key() { return `${setting.save}island-land-1:${this.plan.isle}`; }
  save() {
    try {
      if (this.cells.size) localStorage.setItem(this.key, JSON.stringify({ v: 1, c: [...this.cells.keys()].map((c) => this.pack(c)) }));
      else localStorage.removeItem(this.key);
    } catch { /* private mode */ }
  }
  /** the land as it was saved (before the island's world is built, and before another island draws it on the horizon) */
  load = () => {
    this.cells.clear(); this.near.fill(0); this.kept.fill(0); this.mids.fill(NaN); this.any = false; this.v++;
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (Array.isArray(s?.c)) this.apply(s.c); } catch { /* as the scene made it */ }
  };
}

export type ToolId = "raise" | "lower" | "slope" | "smooth" | "water" | "shore" | "sea" | "restore" | `paint-${number}`;
