/**
 * What every island of the chain is built from: small helpers for describing a scene (farm/scene.ts) as a height
 * and colour function plus kinds of things, so that each island file only says what is different about it.
 *
 *  - Flats: places kept level (building pads, a quay, a threshing floor), with the ground round them climbing or
 *    falling at most 0.36 m a metre (one 20 cm step a cell) so you can walk up to them.
 *  - Paths: dirt roads and tracks as polylines with a half width.
 *  - Stairs: a flight of steps along a polyline, 20 cm risers on 40 cm treads with landings, that overrides the
 *    ground in its corridor (a long stair up a cliff is just the ground stepped).
 *  - Placer: scatters things on free land, keeping them apart.
 *  - isleScene: the Scene, its kinds made only when the world is built and dropped again when you sail away.
 */
import { hex, rng, noise, SWAY, smoothKinds, laterKind, type Kind, type Part } from "../../farm/farm-scene";
import type { Placement } from "../../voxelcore";
import type { Scene } from "../../farm/scene";
import { LEAVES } from "../plants";
import { lampPost } from "../../farm/fittings";

export type RGB = readonly [number, number, number];
export type Rect = { x0: number; z0: number; x1: number; z1: number };
export type P2 = [number, number];

export const GU = 0.2, WATER_Y = -0.06;
export const q = (h: number) => Math.round(h / GU) * GU;
/** a natural ground height to the nearest `u` (the island's own grid): on a 10 cm grid the ground steps 10 cm at a time, which the smoothed slopes even out (farm/world.ts smooth) */
export const qu = (h: number, u: number) => Math.round(h / u) * u;
export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const hash = (i: number, j: number, s: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
export const r10 = (v: number) => Math.round(v * 10) / 10;
export const inR = (x: number, z: number, r: Rect, m = 0) => x >= r.x0 - m && x < r.x1 + m && z >= r.z0 - m && z < r.z1 + m;
/** how far outside a rectangle (0 inside) */
export const out = (x: number, z: number, r: Rect) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
export const rect = (cx: number, cz: number, hx: number, hz: number): Rect => ({ x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz });
export const mid = (r: Rect): P2 => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
/** distance from a point to a segment, and how far along it (0..1) */
export function seg(px: number, pz: number, a: P2, b: P2): [number, number] {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  return [Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t), t];
}
export { hex, rng, noise };

/** things looked up by where they are: a list per 16 m tile */
export class Tiles<T> {
  private m = new Map<number, T[]>();
  add(x0: number, z0: number, x1: number, z1: number, v: T) {
    for (let j = Math.floor(z0 / 16); j <= Math.floor(z1 / 16); j++) for (let i = Math.floor(x0 / 16); i <= Math.floor(x1 / 16); i++) {
      const k = (i + 64) * 256 + j + 64; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(v);
    }
  }
  at(x: number, z: number): T[] { return this.m.get((Math.floor(x / 16) + 64) * 256 + Math.floor(z / 16) + 64) ?? []; }
}

/** the ground colours every island shares (a Greek island's: pale sand, ochre rock, dry grass, terracotta soil) */
export const G = {
  grassA: hex("#8aa94f"), grassB: hex("#7a9a45"), grassC: hex("#9fb65e"), dry: hex("#b4b06d"), lush: hex("#6f9c44"),
  sand: hex("#ece2c0"), sandWet: hex("#d8c99c"), shelf: hex("#e2d6aa"), shelfB: hex("#cfc398"), mid: hex("#b4b08a"), deep: hex("#5f8a88"), deepest: hex("#3f6a74"),
  weed: hex("#56704a"), weedB: hex("#4a6442"),
  rockA: hex("#9b958b"), rockB: hex("#878178"), rockC: hex("#aba497"), cliffA: hex("#b08a63"), cliffB: hex("#9d7a57"), cliffC: hex("#c29c72"),
  quayA: hex("#bcb19b"), quayB: hex("#ada28d"), quayC: hex("#c8bea9"), kerb: hex("#d9d0bc"), paveA: hex("#d5ccb8"), paveB: hex("#c9bfaa"),
  stepA: hex("#d8cfbb"), stepB: hex("#c4b9a2"), stepEdge: hex("#e6dfcf"),
  dirt: hex("#cdb58a"), dirtB: hex("#bea57a"), soil: hex("#7a5a3a"), furrow: hex("#654a30"),
  wheat: hex("#d4b45c"), wheatB: hex("#c7a64f"), stubble: hex("#c9b47a"), stubbleB: hex("#b9a46c"), pasture: hex("#7fae4c"), pastureB: hex("#74a345"),
  plough: hex("#8d6a47"), ploughB: hex("#7b5b3c"), vineSoil: hex("#a68a62"), vineSoilB: hex("#987c55"), cabbage: hex("#6f9a5a"),
};
/** what lies under the top cell, in 0.6 m bands from y = 0 (Scene.innerOf): few lists, so hills merge into big boxes */
export const INNER = {
  soil: [hex("#6e5238"), hex("#644a33")] as RGB[], sand: [hex("#c9b98c")] as RGB[], stone: [hex("#9a907e")] as RGB[],
  cliff: [G.cliffB, G.cliffA, G.cliffC, G.cliffA] as RGB[], rock: [G.rockB] as RGB[],
  /** dry-stone terrace walls (vineyards): courses of grey and ochre */
  terrace: [hex("#a39a88"), hex("#958b78"), hex("#ab9f86")] as RGB[],
};

/** the sea bed off a coast `e` metres out to sea: a shelf of sand that falls to `floor` within `w` metres */
export const seabed = (e: number, floor = -2.2, w = 16) => -0.2 - (-floor - 0.2) * smooth(0, w, -e);
/** the sea bed's colour by depth */
export function seaColor(x: number, h: number): RGB {
  const dep = -h;
  if (dep < 0.45) return noise(x * 0.4, h * 3, 11) < 0.5 ? G.shelf : G.sand;
  if (dep < 1.2) return noise(x * 0.3, dep * 5, 13) > 0.62 ? G.weed : G.shelfB;
  return dep < 1.8 ? G.deep : G.deepest;
}

/** places kept level, the ground round them sloping at most 0.36 m a metre */
export class Flats {
  readonly list: { r: Rect; y: number; m: number; pave?: RGB[] }[] = [];
  private near = new Tiles<Flats["list"][number]>(); private inn = new Tiles<Flats["list"][number]>();
  constructor(private reach = 40) {}
  add(r: Rect, y: number, m = 0.4, pave?: RGB[]) {
    const f = { r, y: q(y), m, pave }; this.list.push(f);
    this.near.add(r.x0 - this.reach, r.z0 - this.reach, r.x1 + this.reach, r.z1 + this.reach, f); this.inn.add(r.x0 - m, r.z0 - m, r.x1 + m, r.z1 + m, f);
    return f;
  }
  /** the flat a point is on (with its margin), if any */
  on(x: number, z: number) { for (const f of this.inn.at(x, z)) if (inR(x, z, f.r, f.m)) return f; return null; }
  /** the height `h` clamped to the slopes round every flat near (the nearer one wins where two disagree) */
  clamp(x: number, z: number, h: number) {
    const f = this.on(x, z);
    if (f) return f.y;
    let lo = -Infinity, hi = Infinity, nk = Infinity, ny = 0;
    for (const g of this.near.at(x, z)) {
      const k = 0.36 * (out(x, z, g.r) - g.m) + 0.08;
      lo = Math.max(lo, g.y - k); hi = Math.min(hi, g.y + k);
      if (k < nk) { nk = k; ny = g.y; }
    }
    if (lo > hi) { lo = ny - nk; hi = ny + nk; }
    return Math.max(lo, Math.min(hi, h));
  }
}

/** dirt roads and tracks: polylines with a half width */
export class Paths {
  readonly lines: { pts: P2[]; w: number }[] = [];
  private tiles = new Tiles<{ a: P2; b: P2; w: number }>();
  add(pts: P2[], w = 1.1) {
    this.lines.push({ pts, w });
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!;
      this.tiles.add(Math.min(a[0], b[0]) - 3, Math.min(a[1], b[1]) - 3, Math.max(a[0], b[0]) + 3, Math.max(a[1], b[1]) + 3, { a, b, w });
    }
  }
  /** how far from the nearest path, less its half width (negative: on it) */
  dist(x: number, z: number) { let d = 9; for (const s of this.tiles.at(x, z)) d = Math.min(d, seg(x, z, s.a, s.b)[0] - s.w); return d; }
}

/**
 * A stair: flights of steps along a polyline from `pts[0]` (at y0) upward. The steps rise 0.2 m every 0.4 m along
 * the line; each corner of the line is a landing (flat for `land` metres either side of it). Inside its corridor
 * (half width `w`) the stair is the ground; the edge of the corridor is a stone kerb.
 */
export class Stair {
  /** the line's length to each point */
  private cum: number[] = [0];
  private tiles = new Tiles<number>();
  constructor(readonly pts: P2[], readonly y0: number, readonly w = 1.0, readonly land = 1.2) {
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!;
      this.tiles.add(Math.min(a[0], b[0]) - w - 2, Math.min(a[1], b[1]) - w - 2, Math.max(a[0], b[0]) + w + 2, Math.max(a[1], b[1]) + w + 2, i);
    }
  }
  /** the stair's height a distance s along its line: flat at each landing, steps in between */
  yAt(s: number) {
    const n = this.cum.length - 1;
    let y = this.y0;
    for (let i = 1; i <= n; i++) {
      const start = i === 1 ? 0 : this.cum[i - 1]! + this.land, end = i === n ? this.cum[i]! : this.cum[i]! - this.land;
      const steps = (v: number) => Math.floor(Math.max(0, Math.min(v, end) - start) / 0.4 + 1e-6) * GU;
      if (s <= this.cum[i]! || i === n) return y + steps(s);
      y += steps(end);
    }
    return y;
  }
  get top() { return this.yAt(this.length); }
  get length() { return this.cum[this.cum.length - 1]!; }
  /** inside the corridor: [distance from the middle line, the stair's height there], else null */
  at(x: number, z: number): [number, number] | null {
    let best: [number, number] | null = null;
    for (const i of this.tiles.at(x, z)) {
      const a = this.pts[i - 1]!, b = this.pts[i]!, [d, t] = seg(x, z, a, b);
      const ext = d <= this.w || (Math.hypot(x - b[0], z - b[1]) <= this.w * 1.25 && i < this.pts.length - 1); // (round the landings' corners)
      if (!ext) continue;
      const s = this.cum[i - 1]! + t * (this.cum[i]! - this.cum[i - 1]!), y = this.yAt(s);
      if (!best || d < best[0]) best = [d, y];
    }
    return best;
  }
  /** points every `step` metres along the line, with the height there: for walls beside it and walkers on it */
  walk(step = 1, side = 0): { x: number; y: number; z: number; dir: number }[] {
    const outp: { x: number; y: number; z: number; dir: number }[] = [];
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1]!, b = this.pts[i]!, L = this.cum[i]! - this.cum[i - 1]!, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      for (let s = 0; s < L; s += step) outp.push({ x: a[0] + dx * s - dz * side, z: a[1] + dz * s + dx * side, y: this.yAt(this.cum[i - 1]! + s), dir: Math.atan2(-dz, dx) });
    }
    return outp;
  }
}

/** scatters things on free ground, keeping them apart */
export class Placer {
  private near = new Tiles<[number, number, number]>();
  constructor(private heightAt: (x: number, z: number) => number) {}
  free(x: number, z: number, r: number) { return this.near.at(x, z).every(([px, pz, pr]) => Math.hypot(px - x, pz - z) > Math.max(r, pr)); }
  hold(x: number, z: number, r: number) { const p: [number, number, number] = [x, z, r]; this.near.add(x - 8, z - 8, x + 8, z + 8, p); }
  at(x: number, z: number, yaw = 0, scale = 1, dy = 0): Placement { return { x, y: this.heightAt(x, z) + dy, z, yaw, scale }; }
  /** up to n things in the lists (picked at random), tried `tries` times at points from `pick`, where `ok` */
  scatter(lists: Placement[][], n: number, tries: number, pick: (r: () => number) => P2, r: number, sc: [number, number], seed: number, ok: (x: number, z: number) => boolean, dy = -0.05) {
    const rr = rng(seed); let got = 0;
    for (let k = 0; k < tries && got < n; k++) {
      const [x, z] = pick(rr);
      if (!ok(x, z) || !this.free(x, z, r)) continue;
      this.hold(x, z, r); got++;
      lists[Math.floor(rr() * lists.length)]!.push(this.at(x, z, rr() * 6, sc[0] + rr() * (sc[1] - sc[0]), dy));
    }
  }
}
export const disc = (cx: number, cz: number, R: number) => (r: () => number): P2 => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R; return [cx + Math.cos(a) * d, cz + Math.sin(a) * d]; };
export const inRect = (R: Rect) => (r: () => number): P2 => [R.x0 + r() * (R.x1 - R.x0), R.z0 + r() * (R.z1 - R.z0)];

/**
 * Street lamps along paths: one every `every` metres, on alternating sides, standing just off the path's edge with
 * their arm out over it, where `ok` and the placer has room (they are held in it, so trees keep clear). `skip`: how
 * far along each line the first stands.
 */
export function lampsAlong(lines: { pts: P2[]; w: number }[], P: Placer, every: number, ok: (x: number, z: number) => boolean, skip = every / 2): Placement[] {
  const out: Placement[] = [];
  let side = 1;
  for (const { pts, w } of lines) {
    let next = skip, run = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
      for (; next <= run + L; next += every) {
        const s = next - run;
        if (s < 1.2 && i > 1) continue; // (not on a bend)
        for (const sg of [side, -side]) {
          const nx = -dz * sg, nz = dx * sg, x = a[0] + dx * s + nx * (w + 0.55), z = a[1] + dz * s + nz * (w + 0.55);
          if (!ok(x, z) || !P.free(x, z, 1.0)) continue;
          P.hold(x, z, 1.0); out.push(P.at(x, z, Math.atan2(nz, -nx), 1, -0.02)); side = -sg; break;
        }
      }
      run += L;
    }
  }
  return out;
}
/** the street lamp's kind (farm/fittings.ts lampPost: lit at dusk) */
export function streetLamp(): Part[] { const { t, fit } = lampPost(); return [{ tris: t.a, solid: true, fit }]; }

/** a list of kinds being made: add a kind only if it has placements */
export class KindList {
  readonly list: Kind[] = [];
  /** (`parts` as a function: made when they are first needed) */
  add(name: string, parts: Part[] | (() => Part[]), at: Placement[]) { if (at.length) this.list.push(typeof parts === "function" ? laterKind(name, parts, at) : { name, parts, at }); }
}

/**
 * An island of the chain as a scene. Its kinds (the triangle lists of every house, tree and boat) are made when
 * the world is first built from it and let go by `release` when you sail away, so only the island you are on
 * holds them.
 */
export type IsleDef = Omit<Scene, "kinds" | "sway" | "name" | "label"> & { name: string; label: string; kinds: () => Kind[]; leaves?: RGB[] };
export function isleScene(d: IsleDef): Scene & { release(): void } {
  let K: Kind[] | null = null;
  const { kinds: make, leaves, ...rest } = d;
  return {
    haze: 0.35, aoCell: 0.4, floor: 0.2, thirdPerson: true,
    ...rest,
    kinds: () => (K ??= smoothKinds(make())),
    sway: { stalk: SWAY.stalk, leaf: () => [...SWAY.leaf(), ...LEAVES, ...(leaves ?? [])] },
    release: () => { K = null; },
  };
}
