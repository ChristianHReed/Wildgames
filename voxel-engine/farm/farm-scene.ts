/**
 * Farm scene: a small farmhouse next to a forest, a pickup truck, a wheat field and a watermelon field.
 *
 * This file only DESCRIBES the farm: each kind of thing is a plain triangle list (6 floats/vertex) plus the
 * places its copies stand. `world.ts` voxelizes every copy into the one world grid, so the farm and the
 * pieces the player places are the same kind of voxel. The ground is a height and colour function that is
 * written straight into the grid.
 *
 * Units are metres, y is up. The house stands at the origin with its porch facing +z.
 */
import type { Placement } from "../voxelcore";
import type { Stuff } from "../shellcore";
import { builtHouse, builtTruck } from "./structures";
import type { Scene } from "./scene";
import type { Fit } from "./fittings";

/** colour steps per channel for every model (more than the default 7 so greens and golds stay distinct) */
export const STEPS = 15;

type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** small deterministic RNG so the scene is identical every run */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────── triangle-list builder ─────────────────────────

/**
 * Collects triangles for `voxelize` and for drawing. A quad stays one quad however big it is (a wall is two
 * triangles, not a grid of tiles): `voxelize` samples long triangles as finely as they need, and a thing only
 * turns into small pieces where it is broken. (The number passed in used to cut quads into tiles; it is unused.)
 * Boxes are pulled in by EPS on every side so a box from 0 to 0.3 fills exactly 0.3/u cubes.
 */
const EPS = 0.001;
export class Tris {
  a: number[] = [];
  readonly maxEdge = Infinity;
  /**
   * A built thing (`built`) also keeps what it is made of, piece by piece (`vol`, so its rooms and cavities stay
   * hollow when it breaks), and which triangles nobody sees while it is whole (`hid`: those drawn while `hide`
   * is on, so the studs inside a wall are not drawn until the wall is opened).
   */
  vol: Stuff[] = []; hid: number[] = []; own: number[] = []; hide = false;
  constructor(_tile?: number, public built = false) {}
  tri(p: V3, q: V3, r: V3, c: RGB) {
    this.a.push(p[0], p[1], p[2], c[0], c[1], c[2], q[0], q[1], q[2], c[0], c[1], c[2], r[0], r[1], r[2], c[0], c[1], c[2]);
    if (this.built) { this.hid.push(this.hide ? 1 : 0); this.own.push(this.vol.length - 1); } // (the piece it is a face of)
  }
  private stuff(c: V3, a: V3, b: V3, n: V3, h: V3, k: 0 | 1 | 2, rgb: RGB) {
    if (this.built) this.vol.push({ c: [...c], a: [...a], b: [...b], n: [...n], h: [...h], k, rgb: [...rgb] });
  }
  /** a box turned any way: middle c, unit axes a, b, n and half sizes h along them */
  obox(c: V3, a: V3, b: V3, n: V3, h: V3, col: RGB) {
    const P = (i: number, j: number, k: number): V3 => [0, 1, 2].map((x) => c[x]! + a[x]! * h[0] * i + b[x]! * h[1] * j + n[x]! * h[2] * k) as unknown as V3;
    this.stuff(c, a, b, n, h, 0, col);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), col); this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), col);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), col); this.quad(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), col);
    this.quad(P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1), col); this.quad(P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), col);
  }
  /** p0..p3 in order around the quad */
  quad(p0: V3, p1: V3, p2: V3, p3: V3, c: RGB) {
    const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const nu = Math.max(1, Math.ceil(Math.max(d(p0, p1), d(p3, p2)) / this.maxEdge));
    const nv = Math.max(1, Math.ceil(Math.max(d(p0, p3), d(p1, p2)) / this.maxEdge));
    const at = (u: number, v: number): V3 => {
      const l = (a: V3, b: V3, t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as const;
      return l(l(p0, p1, u), l(p3, p2, u), v);
    };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const A = at(i / nu, j / nv), B = at((i + 1) / nu, j / nv), C = at((i + 1) / nu, (j + 1) / nv), D = at(i / nu, (j + 1) / nv);
      this.tri(A, B, C, c); this.tri(A, C, D, c);
    }
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB, top: RGB = c) {
    this.stuff([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [1, 0, 0], [0, 1, 0], [0, 0, 1], [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2], 0, c);
    x0 += EPS; y0 += EPS; z0 += EPS; x1 -= EPS; y1 -= EPS; z1 -= EPS;
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], top);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], c);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c);
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], c);
  }
  /** ellipsoid turned by `yaw` about y; colour picked per facet from (latitude 0..1, longitude 0..1). poleX puts the poles on the x axis */
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, yaw: number, seg: number, col: (lat: number, lon: number) => RGB, poleX = false) {
    const nl = Math.max(4, seg >> 1), c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (i: number, j: number): V3 => {
      const th = (i / nl) * Math.PI, ph = (j / seg) * Math.PI * 2;
      const lx = poleX ? rx * Math.cos(th) : rx * Math.sin(th) * Math.cos(ph), ly = poleX ? ry * Math.sin(th) * Math.cos(ph) : ry * Math.cos(th), lz = rz * Math.sin(th) * Math.sin(ph);
      return [cx + lx * c + lz * s, cy + ly, cz - lx * s + lz * c];
    };
    this.stuff([cx, cy, cz], [c, 0, -s], [0, 1, 0], [s, 0, c], [rx, ry, rz], 2, col(0.5, 0.5));
    for (let i = 0; i < nl; i++) for (let j = 0; j < seg; j++) {
      const k = col((i + 0.5) / nl, (j + 0.5) / seg);
      this.tri(P(i, j), P(i + 1, j), P(i + 1, j + 1), k);
      this.tri(P(i, j), P(i + 1, j + 1), P(i, j + 1), k);
    }
  }
  /** cylinder along an axis, centred on (cx,cy,cz) */
  cylinder(axis: "x" | "y" | "z", cx: number, cy: number, cz: number, r: number, len: number, seg: number, side: RGB, cap: RGB = side) {
    const pt = (t: number, a: number, rr: number): V3 => {
      const u = Math.cos(a) * rr, v = Math.sin(a) * rr;
      return axis === "x" ? [cx + t, cy + u, cz + v] : axis === "y" ? [cx + u, cy + t, cz + v] : [cx + u, cy + v, cz + t];
    };
    const h = len / 2;
    const ax: V3 = axis === "x" ? [1, 0, 0] : axis === "y" ? [0, 1, 0] : [0, 0, 1], au: V3 = axis === "x" ? [0, 1, 0] : [1, 0, 0], av: V3 = axis === "z" ? [0, 1, 0] : [0, 0, 1];
    this.stuff([cx, cy, cz], au, av, ax, [r, r, h], 1, side);
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      this.quad(pt(-h, a0, r), pt(-h, a1, r), pt(h, a1, r), pt(h, a0, r), side);
      this.tri(pt(-h, 0, 0), pt(-h, a0, r), pt(-h, a1, r), cap);
      this.tri(pt(h, 0, 0), pt(h, a0, r), pt(h, a1, r), cap);
    }
  }
  /** a tapered tube from a to b (radius ra at a, rb at b), any direction; colour per tube */
  tube(a: V3, b: V3, ra: number, rb: number, seg: number, c: RGB) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0]!, d[1]!, d[2]!) || 1, w = d.map((v) => v / L);
    const h = Math.abs(w[1]!) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let e1 = [w[1]! * h[2]! - w[2]! * h[1]!, w[2]! * h[0]! - w[0]! * h[2]!, w[0]! * h[1]! - w[1]! * h[0]!];
    const n1 = Math.hypot(e1[0]!, e1[1]!, e1[2]!); e1 = e1.map((v) => v / n1);
    const e2 = [w[1]! * e1[2]! - w[2]! * e1[1]!, w[2]! * e1[0]! - w[0]! * e1[2]!, w[0]! * e1[1]! - w[1]! * e1[0]!];
    const rm = (ra + rb) / 2;
    this.stuff([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], e1 as unknown as V3, e2 as unknown as V3, w as unknown as V3, [rm, rm, L / 2], 1, c);
    const ring = (o: V3, r: number, t: number): V3 => [o[0] + (Math.cos(t) * e1[0]! + Math.sin(t) * e2[0]!) * r, o[1] + (Math.cos(t) * e1[1]! + Math.sin(t) * e2[1]!) * r, o[2] + (Math.cos(t) * e1[2]! + Math.sin(t) * e2[2]!) * r];
    for (let j = 0; j < seg; j++) {
      const t0 = (j / seg) * Math.PI * 2, t1 = ((j + 1) / seg) * Math.PI * 2;
      this.quad(ring(a, ra, t0), ring(a, ra, t1), ring(b, rb, t1), ring(b, rb, t0), c);
      this.tri(a, ring(a, ra, t0), ring(a, ra, t1), c);
      this.tri(b, ring(b, rb, t0), ring(b, rb, t1), c);
    }
  }
  /** a thin prism of 3 sides from a to b (radius ra at a, rb at b), turned by `spin`; a cap at b if asked */
  prism(a: V3, b: V3, ra: number, rb: number, spin: number, c: RGB, cap: boolean) {
    const P = (o: V3, rr: number, k: number): V3 => { const q = spin + (k * Math.PI * 2) / 3; return [o[0] + Math.cos(q) * rr, o[1], o[2] + Math.sin(q) * rr]; };
    for (let k = 0; k < 3; k++) {
      const A = P(a, ra, k), B = P(a, ra, k + 1), Cc = P(b, rb, k + 1), D = P(b, rb, k);
      this.tri(A, B, Cc, c); this.tri(A, Cc, D, c);
    }
    if (cap) this.tri(P(b, rb, 0), P(b, rb, 1), P(b, rb, 2), c);
  }
  /** upright cone (base at y0) */
  cone(cx: number, y0: number, cz: number, r: number, h: number, seg: number, c: RGB, rnd?: () => number) {
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      const j0 = rnd ? 0.85 + rnd() * 0.3 : 1, j1 = j0;
      const A: V3 = [cx + Math.cos(a0) * r * j0, y0, cz + Math.sin(a0) * r * j0], B: V3 = [cx + Math.cos(a1) * r * j1, y0, cz + Math.sin(a1) * r * j1];
      this.tri(A, B, [cx, y0 + h, cz], c);
      this.tri(A, B, [cx, y0, cz], c);
    }
  }
}

/**
 * One authored part: its triangles; whether voxelize fills each column solid (walls, trunks, melons); whether
 * you walk through it (crops); and its detail: the cell size it is voxelized at, rounded to a whole number of
 * world cells, so it still lands on the one world grid (a tree at 20 cm is 2x2x2 blocks of 10 cm cells). maxFloor leaves
 * out a part on coarser grids, where it would only be noise (grass tufts and flowers are one cell each). A smooth
 * part keeps its triangles for drawing and only its cells for walking into and aiming at, until it is hit.
 */
export type Part = { tris: number[]; solid: boolean;
  /** a built thing: what it is made of, piece by piece, and what is drawn while it is whole (see Tris) */
  vol?: Stuff[]; hid?: number[]; soft?: boolean; detail?: number; maxFloor?: number; smooth?: boolean;
  /** only cells (to walk into and aim at), drawn and broken by another part of the kind */
  cellsOnly?: boolean;
  /** only drawn and broken (one shell for a kind made of several parts, so they hold each other up), no cells */
  shellOnly?: boolean;
  /** leaves you push through, slower than over open ground (World.leafy); `soft` as well */
  foliage?: boolean;
  /** the same in far fewer triangles, drawn from a few detail rings out while it is whole (lod.ts) */
  coarse?: number[];
  /** a crop of single stalks: each is cut on its own and what is above the cut topples over (see farm/stalks.ts) */
  stalks?: Stalk[];
  /** doors and lamps that come with it (see fittings.ts), in its own space */
  fit?: Fit };
/** one stalk of a crop: its triangles in the part (floats from..to of `tris`), and the line it stands along */
export type Stalk = { from: number; to: number; base: V3; top: V3 };
export const part = (t: Tris, solid: boolean, soft = false, detail = 0, maxFloor = Infinity): Part => ({ tris: t.a, solid, soft, detail, maxFloor });
/** a smooth part: drawn as its own triangles while whole, broken into grid-sized pieces where it is hit (shellcore) */
export const smooth = (t: Tris): Part => ({ tris: t.a, solid: true, smooth: true });

// ───────────────────────── palette ─────────────────────────

export const C = {
  grassA: hex("#6aa84f"), grassB: hex("#5b9a43"), grassC: hex("#7bb85a"),
  soil: hex("#6b4a2f"), furrow: hex("#553a24"), path: hex("#a4895f"), gravel: hex("#9a9384"),
  water: hex("#3d7cc4"), sand: hex("#cdb57d"), sandDark: hex("#b39a63"), pebble: hex("#8f8a7c"),
  siding: hex("#efe4c4"), sidingB: hex("#e2d4ad"), trim: hex("#fbfaf4"), stone: hex("#8a8680"),
  roofA: hex("#8e2f25"), roofB: hex("#7a271f"), brick: hex("#a0442e"), brickDark: hex("#5c2a1e"),
  glass: hex("#2c4a6b"), shutter: hex("#2f5e3a"), door: hex("#6e4428"), wood: hex("#9c7046"), woodDark: hex("#6d4c30"),
  trunk: hex("#6b4a2e"), pineA: hex("#2e5e34"), pineB: hex("#24502c"), oakA: hex("#4f8f3a"), oakB: hex("#3f7a30"), oakC: hex("#6aa646"),
  birch: hex("#ece8dc"), birchMark: hex("#2b2b2b"), birchLeaf: hex("#8dbb4a"),
  truck: hex("#c0392b"), truckDark: hex("#8f2a20"), chrome: hex("#c9cdd1"), tire: hex("#1d1d1f"), hub: hex("#8c9196"),
  cabGlass: hex("#9cc3d9"), lightW: hex("#fff3c4"), lightR: hex("#e8221a"), chassis: hex("#2b2b2e"),
  stalk: hex("#b9a04a"), stalkLow: hex("#8e8a3e"), headA: hex("#e3bb4f"), headB: hex("#d3a53a"),
  vine: hex("#3f7d2b"), leafA: hex("#4e9a34"), leafB: hex("#3b7f28"), melonDark: hex("#285a1c"), melonLight: hex("#77a84d"), flower: hex("#f2d43a"),
  hay: hex("#d9b54c"), hayEnd: hex("#c49a35"), strawA: hex("#e6c766"), strawB: hex("#b88f37"),
  // nature, step 2 of the look
  spruceA: hex("#22472c"), spruceB: hex("#2b5634"), spruceC: hex("#1b3a25"), spruceTip: hex("#3b6a3a"),
  birchGrey: hex("#bdb9ad"), birchLeafA: hex("#97bf4e"), birchLeafB: hex("#b4c85a"), birchLeafC: hex("#78a944"), birchGold: hex("#d6b847"),
  oakD: hex("#5c9c3c"),
  headC: hex("#efd27c"), headD: hex("#c99a36"), headGreen: hex("#b8b35a"),
  tuftA: hex("#5fa03c"), tuftB: hex("#4c8c33"), tuftC: hex("#7ab44d"), tuftD: hex("#93c25c"),
  daisy: hex("#f5f2e6"), buttercup: hex("#f3cd30"), clover: hex("#a46fd2"), poppy: hex("#d9412c"), cornflower: hex("#5b7ddb"), pink: hex("#e98bb6"), eye: hex("#f0b51e"), eyeDark: hex("#3d2c1c"),
};

/** what moves in the wind: stalks bend from the ground up, leaves drift a little (the renderer reads these by colour) */
export const SWAY = {
  stalk: () => [C.stalk, C.stalkLow, C.headA, C.headB, C.headC, C.headD, C.headGreen, C.tuftA, C.tuftB, C.tuftC, C.tuftD,
    C.daisy, C.buttercup, C.clover, C.poppy, C.cornflower, C.pink, C.eye, C.eyeDark],
  leaf: () => [C.oakA, C.oakB, C.oakC, C.oakD, C.birchLeaf, C.birchLeafA, C.birchLeafB, C.birchLeafC, C.birchGold],
};

// ───────────────────────── layout ─────────────────────────

/** fence encloses both fields; wheat to the north of the farm track, watermelons to the south */
const WHEAT = { x0: 9, x1: 23, z0: -9, z1: 1 };
const MELON = { x0: 9, x1: 23, z0: 5, z1: 15 };
const FENCE = { x0: 8, x1: 24, z0: -10, z1: 16 };
const POND = { x: -5.5, z: 8, r: 2.8 };
const TRACK: [number, number][] = [[0, 4.6], [0, 6.2], [4.5, 6.2], [7, 3], [24, 3]];
const PAD = { x0: 3.8, x1: 7.4, z0: -2.2, z1: 3.2 }; // gravel where the truck parks
const HOUSE = { x0: -4.6, x1: 4.6, z0: -3.6, z1: 5.2 }; // the house and its porch, kept clear of meadow
/** the original farm: a 72 m square round the house (kept the same whatever the farm's size) */
const CORE = 36;
/** ground runs -HALF..HALF; setFarmSize makes it bigger */
export let HALF = CORE;
/**
 * The farm's size: 1 is the original 72 m square; above that, land is added all round it, in 24 m plots that
 * are each a fenced wheat or watermelon field, meadow or forest, chosen by a hash (the same every time). The
 * ground is HALF·2 = 72·n metres across, rounded to 4 m chunks. Call before building a World.
 */
export function setFarmSize(n: number) { HALF = Math.max(CORE, Math.round((CORE * n) / 4) * 4); }

/** the plots round the original farm: 24 m squares, plot (0, 0) at the house; the farm itself is plots -1..1 */
const PLOT = 24;
type PlotKind = "core" | "wheat" | "melon" | "meadow" | "forest";
const plotIx = (v: number) => Math.floor((v + PLOT / 2) / PLOT);
function plotKind(A: number, B: number): PlotKind {
  if (Math.abs(A) <= 1 && Math.abs(B) <= 1) return "core";
  const h = Math.sin(A * 91.7 + B * 47.3 + 13.1) * 43758.5453, v = h - Math.floor(h);
  return v < 0.3 ? "wheat" : v < 0.4 ? "melon" : v < 0.6 ? "meadow" : "forest";
}
const plotAt = (x: number, z: number) => plotKind(plotIx(x), plotIx(z));
/** a field plot's crop: an 18 m square in the middle of the plot (fenced 1 m outside it), or null */
function plotField(x: number, z: number) {
  const A = plotIx(x), B = plotIx(z), k = plotKind(A, B);
  if (k !== "wheat" && k !== "melon") return null;
  const r = { x0: A * PLOT - 9, x1: A * PLOT + 9, z0: B * PLOT - 9, z1: B * PLOT + 9 };
  return Math.max(-r.x0, r.x1, -r.z0, r.z1) > HALF - 1.5 ? null : { k, r }; // (cut off by the edge of the world: none)
}

function segDist(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
const onTrack = (x: number, z: number) => TRACK.some((p, i) => i > 0 && segDist(x, z, TRACK[i - 1]!, p) < 0.95);
const inRect = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }, m = 0) => x >= r.x0 - m && x < r.x1 + m && z >= r.z0 - m && z < r.z1 + m;

/** value noise 0..1 */
export function noise(x: number, z: number, seed: number) {
  const h = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return (h(i, j) * (1 - sx) + h(i + 1, j) * sx) * (1 - sz) + (h(i, j + 1) * (1 - sx) + h(i + 1, j + 1) * sx) * sz;
}

/** forest: behind (north of) and west of the house */
const inCore = (x: number, z: number) => Math.abs(x) < CORE && Math.abs(z) < CORE;
const inForest = (x: number, z: number) => inCore(x, z) ? (z < -7 && x < 6.5) || x < -9 || (z < -11.5 && x < CORE)
  : plotAt(x, z) === "forest" && noise(x * 0.09, z * 0.09, 71) > 0.22; // (with a glade here and there)

const GU = 0.2; // ground height step (m)
/** ground height in ground cubes (0 = y 0) */
/** the pond: its bed is dug below the water line; the water itself is a surface drawn by the renderer, not voxels */
export const WATER_Y = -0.06;
export const inPond = (x: number, z: number) => Math.hypot(x - POND.x, z - POND.z) < POND.r;
function groundLevel(x: number, z: number) {
  const dp = Math.hypot(x - POND.x, z - POND.z);
  if (dp < POND.r) return dp < POND.r - 1.2 ? -3 : dp < POND.r - 0.5 ? -2 : -1; // shelving bed
  if (!inForest(x, z)) return 0;
  // ramp up away from the yard, or from the edge of a forest plot
  const edge = inCore(x, z) ? Math.min(1, Math.max(0, Math.max(-7 - z, -9 - x) / 4))
    : Math.min(1, (PLOT / 2 - Math.max(Math.abs(x - plotIx(x) * PLOT), Math.abs(z - plotIx(z) * PLOT))) / 4);
  return Math.round(noise(x * 0.18, z * 0.18, 3) * 2.4 * edge);
}
export const heightAt = (x: number, z: number) => groundLevel(x, z) * GU;

export function groundColor(x: number, z: number): RGB {
  const dp = Math.hypot(x - POND.x, z - POND.z);
  if (dp < POND.r) { const n = noise(x * 2.2, z * 2.2, 5); return n < 0.3 ? C.pebble : n > 0.7 ? C.sandDark : C.sand; }
  if (dp < POND.r + 0.6) return C.sand;
  if (inRect(x, z, WHEAT) || inRect(x, z, MELON)) return Math.floor(z / 0.3) % 2 ? C.soil : C.furrow;
  if (!inCore(x, z)) { const f = plotField(x, z); if (f && inRect(x, z, f.r)) return Math.floor(z / 0.3) % 2 ? C.soil : C.furrow; }
  if (onTrack(x, z)) return C.path;
  if (inRect(x, z, PAD)) return C.gravel;
  const n = noise(x * 0.25, z * 0.25, 9);
  return n < 0.38 ? C.grassB : n > 0.68 ? C.grassC : C.grassA;
}

// ───────────────────────── models ─────────────────────────

/** a tall spruce: a bare lower trunk, then many ragged tiers that shrink to a spike */
export function spruce(seed: number, tall: number): Part[] {
  const r = rng(seed), t = new Tris(0.6), H = 7.4 * tall, tiers = 8;
  t.cylinder("y", 0, 0.7 * tall, 0, 0.17, 1.6 * tall, 8, C.trunk);
  const cols = [C.spruceA, C.spruceB, C.spruceC];
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, y = 1.1 * tall + f * (H - 2.3 * tall), rad = (1.6 * (1 - f) + 0.28) * (0.88 + r() * 0.24) * tall;
    const ragged = () => r() * 1.7 - 0.35; // cone() turns this into 0.75..1.25 of the radius per branch
    t.cone(0, y, 0, rad, (1.5 - f * 0.45) * tall, 8, cols[Math.floor(r() * 3)]!, ragged);
  }
  t.cone(0, H - 1.3 * tall, 0, 0.3, 1.4 * tall, 6, C.spruceTip);
  return [part(t, true, false, 0.2)];
}

export function oak(seed: number): Part[] {
  const r = rng(seed), t = new Tris(0.6);
  t.cylinder("y", 0, 0.9, 0, 0.26, 2.4, 8, C.trunk);
  t.box(-0.12, 1.6, -0.12, 0.9, 1.8, 0.12, C.trunk); // a branch
  const leaf = (lat: number, lon: number) => (lat < 0.3 ? (lon < 0.5 ? C.oakC : C.oakD) : lat < 0.65 ? C.oakA : C.oakB);
  t.ellipsoid(0, 3.2, 0, 1.7, 1.35, 1.6, 0, 14, leaf);
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, d = 0.9 + r() * 0.4;
    t.ellipsoid(Math.cos(a) * d, 2.8 + r() * 0.9, Math.sin(a) * d, 0.9 + r() * 0.3, 0.8, 0.9 + r() * 0.3, 0, 10, leaf);
  }
  return [part(t, true, false, 0.2)];
}

/**
 * A white birch: one to three thin stems that lean apart and wander as they grow, black bark marks, side
 * branches, and leaves in small clusters at the branch ends. Bark is cut at the world floor (thin), leaves at 20 cm.
 */
export function birch(seed: number, stems: number): Part[] {
  const r = rng(seed), bark = new Tris(0.6), leaf = new Tris(0.6);
  const lc = () => { const v = r(); return v < 0.35 ? C.birchLeafA : v < 0.62 ? C.birchLeafB : v < 0.9 ? C.birchLeafC : C.birchGold; };
  const cluster = (p: V3, s: number) => {
    const main = lc(), top = lc();
    leaf.ellipsoid(p[0], p[1], p[2], s, s * 0.75, s, r() * 3, 8, (lat) => (lat < 0.4 ? top : main));
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2, c = lc();
      leaf.ellipsoid(p[0] + Math.cos(a) * s * 0.7, p[1] - s * (0.2 + r() * 0.4), p[2] + Math.sin(a) * s * 0.7, s * 0.6, s * 0.5, s * 0.6, 0, 6, () => c);
    }
  };
  const norm = (v: number[]): V3 => { const l = Math.hypot(v[0]!, v[1]!, v[2]!); return [v[0]! / l, v[1]! / l, v[2]! / l]; };
  for (let k = 0; k < stems; k++) {
    const a0 = (k / stems) * Math.PI * 2 + r() * 0.8, lean = stems > 1 ? 0.22 + r() * 0.15 : 0.06 + r() * 0.12, off = stems > 1 ? 0.1 : 0;
    let p: V3 = [Math.cos(a0) * off, -0.2, Math.sin(a0) * off], dir = norm([Math.cos(a0) * lean, 1, Math.sin(a0) * lean]);
    const n = 13 + Math.floor(r() * 4), len = 0.42 * (0.9 + r() * 0.2) * (stems > 1 ? 0.92 : 1);
    for (let i = 0; i < n; i++) {
      dir = norm([dir[0] + (r() - 0.5) * 0.3, dir[1], dir[2] + (r() - 0.5) * 0.3]);
      if (dir[1] < 0.65) dir = norm([dir[0] * 0.7, 0.8, dir[2] * 0.7]);
      const q: V3 = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
      const ra = 0.1 - (0.06 * i) / n, rb = 0.1 - (0.06 * (i + 1)) / n;
      bark.tube(p, q, ra, rb, 6, r() < 0.25 ? C.birchGrey : C.birch);
      if (i > 0 && r() < 0.45) { // a thin dark mark around the stem
        const t0 = 0.2 + r() * 0.5, m0: V3 = [p[0] + dir[0] * len * t0, p[1] + dir[1] * len * t0, p[2] + dir[2] * len * t0];
        const m1: V3 = [m0[0] + dir[0] * 0.09, m0[1] + dir[1] * 0.09, m0[2] + dir[2] * 0.09];
        bark.tube(m0, m1, ra + 0.012, ra + 0.012, 6, C.birchMark);
      }
      if (i >= n * 0.45 && r() < 0.55) {
        const b = r() * Math.PI * 2, bd = norm([dir[0] * 0.4 + Math.cos(b), 0.45 + r() * 0.4, dir[2] * 0.4 + Math.sin(b)]), bl = 0.4 + r() * 0.5;
        const e: V3 = [q[0] + bd[0] * bl, q[1] + bd[1] * bl, q[2] + bd[2] * bl];
        bark.tube(q, e, 0.04, 0.03, 5, C.birchGrey);
        cluster(e, 0.3 + r() * 0.18);
      }
      p = q;
    }
    cluster(p, 0.45 + r() * 0.15);
  }
  return [part(bark, false), part(leaf, true, false, 0.2)];
}

/**
 * 2x2 m of wheat at (cx, cz): single stalks, each a thin three-sided stem with an ear of grain on top, leaning a
 * little. Height, lean and colour come from noise in world space so neighbouring patches join up; a row left
 * empty on one edge makes tramlines every 2 m. Stems and ears are drawn straight, without subdividing, to keep
 * the count down (13 triangles a stalk).
 */
export function wheatPatch(cx: number, cz: number): Part[] {
  const r = rng(Math.floor(cx * 131 + cz * 71 + 9999)), t = new Tris(0.5);
  const heads = [C.headD, C.headB, C.headA, C.headA, C.headC], N = 16, step = 2 / N, stalks: Stalk[] = [];
  for (let gk = 1; gk < N; gk++) for (let gi = 0; gi < N; gi++) { // row 0 is the tramline
    for (let n = 0; n < (r() < 0.55 ? 2 : 1); n++) { // one or two stalks a cell, about 50 a square metre
      const x = -1 + (gi + 0.15 + r() * 0.7) * step, z = -1 + (gk + 0.15 + r() * 0.7) * step, wx = cx + x, wz = cz + z;
      const nh = noise(wx * 0.6, wz * 0.6, 17), n2 = noise(wx * 2.5, wz * 2.5, 23);
      let h = 0.78 + nh * 0.32 + (r() - 0.5) * 0.12;
      if (r() < 0.015) h -= 0.3;
      if (r() < 0.06) h += 0.1; // an ear that stands taller
      const lean = 0.04 + r() * 0.07, dir = noise(wx * 0.3, wz * 0.3, 29) * 2.5 + r() * 1.2, spin = r() * 2;
      const tx = x + Math.cos(dir) * lean, tz = z + Math.sin(dir) * lean, head = nh < 0.3 && r() < 0.5 ? C.headGreen : heads[Math.min(4, Math.floor(n2 * 2.2 + r() * 2.2))]!;
      const ear = 0.13 + r() * 0.06, hx = x + (tx - x) * ((h - ear) / h), hz = z + (tz - z) * ((h - ear) / h);
      const from = t.a.length;
      t.prism([x, 0, z], [hx, h - ear, hz], 0.009, 0.007, spin, r() < 0.3 ? C.stalkLow : C.stalk, false);
      t.prism([hx, h - ear, hz], [tx, h, tz], 0.015, 0.007, spin, head, true);
      stalks.push({ from, to: t.a.length, base: [x, 0, z], top: [tx, h, tz] });
    }
  }
  return [{ ...part(t, true, true), stalks }];
}

/** open ground that is meadow, not yard, track, pond, fields or forest */
function meadowCell(x: number, z: number) {
  return !inForest(x, z) && !inRect(x, z, FENCE, 0.3) && !onTrack(x, z) && !inRect(x, z, PAD, 0.3) && !inRect(x, z, HOUSE, 0) &&
    Math.hypot(x - POND.x, z - POND.z) > POND.r + 0.7 && Math.abs(x) < CORE - 0.5 && Math.abs(z) < CORE - 0.5;
}

/**
 * 2x2 m of meadow at (cx, cz), built like the wheat: grass in tufts of single blades, and flowers on single
 * stems with a flat head of petals round an eye, in drifts of one colour (daisies here, poppies there). Every
 * blade and stem is a stalk of its own, so a cut topples each one. Only on the 10 cm grid.
 */
export function meadowPatch(cx: number, cz: number, open = meadowCell): Part[] {
  const r = rng(Math.floor(cx * 197 + cz * 53 + 4242)), t = new Tris(0.3), stalks: Stalk[] = [];
  const tufts = [C.tuftA, C.tuftB, C.tuftC, C.tuftD], flowers = [C.daisy, C.buttercup, C.poppy, C.clover, C.cornflower, C.pink];
  /** a blade of grass: two crossed tapering strips, 4 triangles */
  const blade = (x: number, z: number, h: number, dx: number, dz: number, w: number, c: RGB) => {
    const from = t.a.length, tx = x + dx, tz = z + dz, mx = x + dx * 0.4, mz = z + dz * 0.4, my = h * 0.55;
    for (const [ax, az] of [[w, 0], [0, w]] as const) {
      t.tri([x - ax, 0, z - az], [x + ax, 0, z + az], [mx + ax * 0.6, my, mz + az * 0.6], c);
      t.tri([x - ax, 0, z - az], [mx + ax * 0.6, my, mz + az * 0.6], [tx, h, tz], c);
    }
    stalks.push({ from, to: t.a.length, base: [x, 0, z], top: [tx, h, tz] });
  };
  for (let gk = 0; gk < 20; gk++) for (let gi = 0; gi < 20; gi++) {
    const x0 = -1 + gi * 0.1, z0 = -1 + gk * 0.1, wx = cx + x0 + 0.05, wz = cz + z0 + 0.05;
    if (!open(wx, wz)) continue;
    const m = noise(wx * 0.35, wz * 0.35, 31), fl = noise(wx * 0.8, wz * 0.8, 37), hue = noise(wx * 0.18, wz * 0.18, 41);
    const v = r(), x = x0 + 0.02 + r() * 0.06, z = z0 + 0.02 + r() * 0.06;
    if (v < 0.06 + 0.22 * m) { // a tuft: 3 to 5 blades leaning out from one spot
      const n = 3 + Math.floor(r() * 3), hh = 0.12 + r() * (0.12 + 0.25 * m), c = tufts[Math.floor(r() * 4)]!;
      for (let b = 0; b < n; b++) {
        const a = (b / n) * Math.PI * 2 + r() * 0.8, h = hh * (0.6 + r() * 0.5), lean = h * (0.15 + r() * 0.35);
        blade(x + Math.cos(a) * 0.01, z + Math.sin(a) * 0.01, h, Math.cos(a) * lean, Math.sin(a) * lean, 0.007 + r() * 0.004, r() < 0.3 ? tufts[Math.floor(r() * 4)]! : c);
      }
    } else if (v < 0.06 + 0.22 * m + 0.24 * fl * fl) { // a flower: a stem, a ring of petals, an eye
      const h = 0.2 + r() * 0.28, f = flowers[Math.min(5, Math.floor(hue * 5.5 + (r() - 0.5) * 1.4 + 0.5) % 6)]!;
      const lean = 0.02 + r() * 0.05, a = r() * Math.PI * 2, tx = x + Math.cos(a) * lean, tz = z + Math.sin(a) * lean;
      const R = f === C.clover ? 0.035 : 0.045 + r() * 0.02, tilt = 0.25, from = t.a.length;
      t.prism([x, 0, z], [tx, h, tz], 0.006, 0.005, r() * 2, C.tuftB, false);
      const ring = (k: number, rr: number): V3 => { const q = (k / 5) * Math.PI * 2 + a; return [tx + Math.cos(q) * rr, h + Math.sin(q) * rr * tilt + 0.004, tz + Math.sin(q) * rr]; };
      const eye: V3 = [tx, h + 0.016, tz];
      for (let k = 0; k < 5; k++) { // five petals, each a point between two notches
        const tip = ring(k + 0.5, R), l = ring(k, R * 0.45), rr = ring(k + 1, R * 0.45);
        t.tri(eye, l, tip, f); t.tri(eye, tip, rr, f);
      }
      t.prism([tx, h + 0.004, tz], eye, 0.013, 0.005, a, f === C.daisy || f === C.cornflower ? C.eye : C.eyeDark, false);
      stalks.push({ from, to: t.a.length, base: [x, 0, z], top: [tx, h + 0.014, tz] });
    }
  }
  return [{ ...part(t, false, true, 0, 0.1), stalks }];
}

/**
 * 2x2 m of watermelons: two plants, each from one root, sending out single vines that wander over the soil.
 * Along each vine grow lobed leaves on short stalks and the odd yellow flower; a striped watermelon lies on
 * the ground by some of the vines.
 */
function melonPatch(seed: number): Part[] {
  const r = rng(seed), t = new Tris(0.4);
  /** a lobed leaf lying open over the vine at (x, z), facing `a`, about s across */
  const leaf = (x: number, z: number, a: number, s: number, c: RGB) => {
    const y = 0.05 + r() * 0.05, mid: V3 = [x + Math.cos(a) * s * 0.3, y, z + Math.sin(a) * s * 0.3];
    t.prism([x, 0.015, z], mid, 0.004, 0.003, a, C.vine, false); // its stalk
    for (let k = -2; k <= 2; k++) { // five lobes, the middle one longest, the blade tipped up a little
      const q = a + k * 0.55, len = s * (k === 0 ? 1 : Math.abs(k) === 1 ? 0.85 : 0.6), w = 0.22;
      const tip: V3 = [mid[0] + Math.cos(q) * len, y + len * 0.12, mid[2] + Math.sin(q) * len];
      const l: V3 = [mid[0] + Math.cos(q - w) * len * 0.55, y + len * 0.06, mid[2] + Math.sin(q - w) * len * 0.55];
      const rr: V3 = [mid[0] + Math.cos(q + w) * len * 0.55, y + len * 0.06, mid[2] + Math.sin(q + w) * len * 0.55];
      t.tri(mid, l, tip, c); t.tri(mid, tip, rr, c);
    }
  };
  for (const [rx, rz] of [[-0.45, -0.5], [0.45, 0.5]] as const) {
    const vines = 5 + Math.floor(r() * 3), melonOn = new Set([Math.floor(r() * vines), r() < 0.6 ? Math.floor(r() * vines) : -1]);
    t.cone(rx, 0, rz, 0.035, 0.05, 6, C.vine); // the root crown
    for (let v = 0; v < vines; v++) {
      let a = (v / vines) * Math.PI * 2 + (r() - 0.5) * 0.6, x = rx, z = rz;
      const steps = 6 + Math.floor(r() * 6);
      for (let k = 0; k < steps; k++) {
        a += (r() - 0.5) * 0.7;
        const nx = Math.max(-0.98, Math.min(0.98, x + Math.cos(a) * 0.1)), nz = Math.max(-0.98, Math.min(0.98, z + Math.sin(a) * 0.1));
        t.prism([x, 0.012, z], [nx, 0.012, nz], 0.008 - k * 0.0003, 0.008 - (k + 1) * 0.0003, a, C.vine, false);
        x = nx; z = nz;
        if (k % 2 === 1 || r() < 0.3) leaf(x, z, a + (r() < 0.5 ? 1 : -1) * (0.6 + r() * 0.6), 0.09 + r() * 0.06, r() < 0.5 ? C.leafA : C.leafB);
        if (r() < 0.07) t.prism([x, 0.012, z], [x, 0.07, z], 0.012, 0.022, a, C.flower, true);
      }
      if (melonOn.has(v)) { // the melon lies a little off the vine, along it
        const big = 0.85 + r() * 0.3, side = a + Math.PI / 2;
        t.ellipsoid(x + Math.cos(side) * 0.22 * big, 0.2 * big, z + Math.sin(side) * 0.22 * big, 0.32 * big, 0.2 * big, 0.21 * big, -a, 16, (_lat, lon) => (Math.floor(lon * 8) % 2 ? C.melonDark : C.melonLight), true);
      }
    }
  }
  return [part(t, true, true)];
}

export function fenceSegment(): Part[] {
  // 2 m along +x: post at each end, two rails
  const t = new Tris(0.5);
  for (const x of [0, 1.88]) t.box(x, -0.1, -0.06, x + 0.12, 1.1, 0.06, C.wood, C.woodDark);
  for (const y of [0.4, 0.8]) t.box(0.003, y, -0.03, 1.997, y + 0.12, 0.05, C.woodDark); // (3 mm inside the posts' outer faces: no shared plane)
  return [part(t, false)];
}

/**
 * A round bale rolled from straw: a core, then the stalks themselves, laid round it in bands on the outside and
 * coiled on both ends, each a thin stalk in one of four straw shades.
 */
function roundBale(): Part[] {
  const t = new Tris(0.4), r = rng(77), R = 0.6, L = 1.2, straw = [C.hay, C.hayEnd, C.strawA, C.strawB];
  t.cylinder("z", 0, R, 0, R - 0.02, L - 0.02, 18, C.hayEnd, C.hayEnd); // the core under the straw
  const stalk = (a: V3, b: V3, rr: number) => t.tube(a, b, rr, rr * 0.8, 3, straw[Math.floor(r() * 4)]!);
  // round the outside: bands across the length, stalks following the roll with a little wander
  for (let z = -L / 2 + 0.02; z < L / 2 - 0.01; z += 0.035) {
    let a = r() * Math.PI * 2;
    const end = a + Math.PI * 2;
    while (a < end) {
      const len = 0.18 + r() * 0.2, da = len / R, zz = z + (r() - 0.5) * 0.02, rr = R - 0.005 + r() * 0.01;
      stalk([Math.cos(a) * rr, R + Math.sin(a) * rr, zz], [Math.cos(a + da) * rr, R + Math.sin(a + da) * rr, zz + (r() - 0.5) * 0.03], 0.012);
      a += da * (0.85 + r() * 0.2);
    }
  }
  // the ends: the roll seen side on, a coil of stalks from the middle out
  for (const s of [-1, 1]) {
    const zz = s * (L / 2 - 0.003);
    for (let q = 0.03; q < R - 0.01; q += 0.03) {
      let a = r() * Math.PI * 2;
      const end = a + Math.PI * 2;
      while (a < end) {
        const da = Math.min(1.2, (0.14 + r() * 0.1) / q);
        stalk([Math.cos(a) * q, R + Math.sin(a) * q, zz], [Math.cos(a + da) * (q + 0.005), R + Math.sin(a + da) * (q + 0.005), zz], 0.011);
        a += da;
      }
    }
  }
  return [smooth(t)];
}

// ───────────────────────── scene assembly ─────────────────────────

/**
 * The land added round the original farm (setFarmSize): plot by plot, a fenced field of wheat or watermelons,
 * meadow, or forest. Crops reuse a few patches (each turned by 180° at random), so a bigger farm costs places,
 * not new models: a thing's shape is kept once for every copy.
 */
function moreLand(add: (name: string, parts: Part[], at: Placement[]) => void, at: (x: number, z: number, yaw?: number, scale?: number, dy?: number) => Placement,
  melon: Placement[][], fence: Placement[], trees: Placement[][], weights: number[]) {
  const r = rng(99), wheat: Placement[][] = [[], [], [], [], [], []], meadow: Placement[][] = [[], [], [], [], [], []];
  const P = Math.floor((HALF + PLOT / 2) / PLOT);
  for (let A = -P; A <= P; A++) for (let B = -P; B <= P; B++) {
    const kind = plotKind(A, B), cx = A * PLOT, cz = B * PLOT;
    if (kind === "core") continue;
    const f = plotField(cx, cz);
    if (f) {
      for (let x = f.r.x0 + 1; x < f.r.x1; x += 2) for (let z = f.r.z0 + 1; z < f.r.z1; z += 2) {
        const yaw = r() < 0.5 ? 0 : Math.PI;
        (f.k === "wheat" ? wheat : melon)[Math.floor(r() * (f.k === "wheat" ? wheat.length : melon.length))]!.push(at(x, z, yaw));
      }
      // its fence, 1 m out, with a gate gap in the middle of the side facing the farm
      const F = { x0: f.r.x0 - 1, x1: f.r.x1 + 1, z0: f.r.z0 - 1, z1: f.r.z1 + 1 }, gate = Math.abs(A) >= Math.abs(B) ? (A > 0 ? "w" : "e") : B > 0 ? "n" : "s";
      const mid = (a: number, b: number, v: number) => Math.abs(v + 1 - (a + b) / 2) < 1.5;
      for (let x = F.x0; x < F.x1; x += 2) {
        if (!(gate === "n" && mid(F.x0, F.x1, x))) fence.push(at(x, F.z0, 0));
        if (!(gate === "s" && mid(F.x0, F.x1, x))) fence.push(at(x, F.z1, 0));
      }
      for (let z = F.z0; z < F.z1; z += 2) {
        if (!(gate === "e" && mid(F.z0, F.z1, z))) fence.push(at(F.x1, z, -Math.PI / 2));
        if (!(gate === "w" && mid(F.z0, F.z1, z))) fence.push(at(F.x0, z, -Math.PI / 2));
      }
      continue;
    }
    if (kind === "meadow") { // drifts of grass and flowers where the meadow noise is high
      for (let x = cx - 11; x < cx + 12; x += 2) for (let z = cz - 11; z < cz + 12; z += 2)
        if (Math.abs(x) < HALF - 1 && Math.abs(z) < HALF - 1 && noise(x * 0.12, z * 0.12, 51) > 0.5) meadow[Math.floor(r() * meadow.length)]!.push(at(x, z, Math.floor(r() * 4) * (Math.PI / 2)));
      continue;
    }
    // forest: trees on a jittered 3 m grid, about 2.5 to 3.5 m apart
    for (let x = cx - 10.5; x < cx + 12; x += 3) for (let z = cz - 10.5; z < cz + 12; z += 3) {
      const tx = x + (r() - 0.5) * 1.6, tz = z + (r() - 0.5) * 1.6;
      if (r() < 0.15 || Math.abs(tx) > HALF - 1.5 || Math.abs(tz) > HALF - 1.5 || !inForest(tx, tz)) continue;
      let pick = r(), k = 0; while (k < weights.length - 1 && pick > weights[k]!) { pick -= weights[k]!; k++; }
      trees[k]!.push(at(tx, tz, r() * Math.PI * 2, 0.85 + r() * 0.35, -0.05));
    }
  }
  // the reused patches: wheat grown at made-up places (its height and colour come from noise there), meadow
  // patches that are open everywhere
  wheat.forEach((p, i) => { if (p.length) add("wheat", wheatPatch(1000 + i * 17, 1000 - i * 23), p); });
  meadow.forEach((p, i) => { if (p.length) add("meadow", meadowPatch(2000 + i * 13, 2000 + i * 29, () => true), p); });
}

/** one kind of thing, authored once, standing in several places */
export type Kind = { name: string; parts: Part[]; at: Placement[];
  /** a kind made only when it is needed (laterKind): is it still to be made? */
  later?: () => boolean };

export function farmKinds(): Kind[] {
  const kinds: Kind[] = [];
  const add = (name: string, parts: Part[], at: Placement[]) => kinds.push({ name, parts, at });
  const at = (x: number, z: number, yaw = 0, scale = 1, dy = 0): Placement => ({ x, y: heightAt(x, z) + dy, z, yaw, scale });

  add("farmhouse", builtHouse(), [at(0, 0)]);
  add("truck", builtTruck(), [at(5.6, 0.6, -Math.PI / 2 + 0.18)]);

  // crops: patches tiled on a 2 m grid. Wheat only turns by 180° so rows stay aligned.
  // wheat: every 2 m patch is its own, so the field's heights and colours flow across it
  const r = rng(7), melon: Placement[][] = [[], [], []];
  for (let x = WHEAT.x0 + 1; x < WHEAT.x1; x += 2) for (let z = WHEAT.z0 + 1; z < WHEAT.z1; z += 2) add(`wheat`, wheatPatch(x, z), [at(x, z)]);
  for (let x = MELON.x0 + 1; x < MELON.x1; x += 2) for (let z = MELON.z0 + 1; z < MELON.z1; z += 2) melon[Math.floor(r() * 3)]!.push(at(x, z, r() < 0.5 ? 0 : Math.PI));
  melon.forEach((p, i) => add(`melon-${i}`, melonPatch(200 + i), p));

  // meadow: open ground where the meadow noise is high gets grass tufts and drifts of flowers
  for (let x = -CORE + 1; x < CORE; x += 2) for (let z = -CORE + 1; z < CORE; z += 2) {
    let open = 0;
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9], [0, 0]] as const) open += meadowCell(x + dx, z + dz) ? 1 : 0;
    if (open >= 2 && noise(x * 0.12, z * 0.12, 51) > 0.45 && Math.hypot(x - 4, z - 3) < 26) add("meadow", meadowPatch(x, z), [at(x, z)]);
  }

  // fence around both fields, with a gap where the farm track comes in
  const fence: Placement[] = [];
  for (let x = FENCE.x0; x < FENCE.x1; x += 2) { fence.push(at(x, FENCE.z0, 0)); fence.push(at(x, FENCE.z1, 0)); }
  for (let z = FENCE.z0; z < FENCE.z1; z += 2) {
    fence.push(at(FENCE.x1, z, -Math.PI / 2));
    if (z + 2 <= 1 || z >= 5) fence.push(at(FENCE.x0, z, -Math.PI / 2));
  }
  add("fence", fenceSegment(), fence);
  add("hay-bale", roundBale(), [at(7.0, -7.5, 0.3), at(6.4, -5.9, 1.4), at(7.4, -4.6, 0.1)]);

  // forest: scatter trees with a minimum spacing, never on the yard, pond, track or fields
  const kindsT = [{ name: "spruce-a", make: () => spruce(11, 1), w: 0.28 }, { name: "spruce-b", make: () => spruce(12, 1.2), w: 0.2 },
    { name: "oak-a", make: () => oak(21), w: 0.12 }, { name: "oak-b", make: () => oak(22), w: 0.1 },
    { name: "birch-a", make: () => birch(31, 1), w: 0.1 }, { name: "birch-b", make: () => birch(32, 2), w: 0.1 }, { name: "birch-c", make: () => birch(33, 3), w: 0.1 }];
  const trees: Placement[][] = kindsT.map(() => []), placed: [number, number][] = [], tr = rng(42);
  for (let tries = 0; tries < 6000 && placed.length < 150; tries++) {
    const x = -CORE + 1.5 + tr() * (CORE * 2 - 3), z = -CORE + 1.5 + tr() * (CORE * 2 - 3);
    if (!inForest(x, z) || inRect(x, z, FENCE, 1) || onTrack(x, z) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.5) continue;
    const dense = z < -7 && x < 6.5 ? 2.3 : 2.9; // thicker right behind the house
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < dense)) continue;
    placed.push([x, z]);
    let pick = tr(), k = 0; while (k < kindsT.length - 1 && pick > kindsT[k]!.w) { pick -= kindsT[k]!.w; k++; }
    trees[k]!.push(at(x, z, tr() * Math.PI * 2, 0.85 + tr() * 0.35, -0.05));
  }
  trees[2]!.push(at(-4.2, 2.8, 0.6, 1.05)); // a shade tree in the yard
  trees[5]!.push(at(-2.2, 10.9, 0.4, 0.95), at(-8.4, 4.4, 2.1, 1.05)); // birches by the pond
  trees[6]!.push(at(-3.4, 12.6, 1.3, 0.9));
  if (HALF > CORE) moreLand(add, at, melon, fence, trees, kindsT.map((k) => k.w));
  kindsT.forEach((k, i) => add(k.name, k.make(), trees[i]!));
  // every thing in the farm is a smooth model that breaks like voxels; only the ground and placed pieces are grid voxels
  // A kind made of several parts (house walls, roof and porch; birch bark and leaves) breaks as ONE shell, so the
  // roof stays held up by the walls; its parts still make their own cells.
  return smoothKinds(kinds);
}

/**
 * Every thing in a scene is a smooth model that breaks like voxels; only the ground and placed pieces are grid voxels.
 * A kind made of several parts (house walls, roof and porch; birch bark and leaves) breaks as ONE shell, so the
 * roof stays held up by the walls; its parts still make their own cells. (One that says itself which of its parts are
 * drawn and which are only cells is left as it is.)
 */
export function smoothKinds(kinds: Kind[]): Kind[] {
  for (const k of kinds) {
    if (k.later) continue; // (it does this to itself when it is made)
    for (const p of k.parts) p.smooth = true;
    if (k.parts.length > 1 && !k.parts.some((p) => p.shellOnly)) {
      for (const p of k.parts) p.cellsOnly = true;
      k.parts.push({ tris: k.parts.flatMap((p) => p.tris), solid: true, smooth: true, shellOnly: true, ...(k.parts.every((p) => p.coarse) ? { coarse: k.parts.flatMap((p) => p.coarse!) } : {}) });
    }
  }
  return kinds;
}

/** the models of a land kept as long as it is, their triangles packed (only ever read by index from here on) */
export const packed = (kinds: Kind[]) => { for (const k of kinds) if (!k.later) for (const p of k.parts) if (Array.isArray(p.tris)) p.tris = Float32Array.from(p.tris) as unknown as number[]; return kinds; };
/** a kind whose model is made only when something first reads its `parts` (a town a kilometre off need not hold up the start).
 * It is a smooth kind (smoothKinds), its triangles packed: they are kept for as long as the land is, and only read by index */
export function laterKind(name: string, make: () => Part[], at: Placement[]): Kind {
  let made: Part[] | null = null;
  return {
    name, at, later: () => made === null,
    get parts() {
      if (!made) made = packed(smoothKinds([{ name, parts: make(), at: [] }]))[0]!.parts;
      return made;
    },
  };
}

/** the farm as a scene (see scene.ts): the World is built from it unless another scene is picked */
export const farmScene: Scene = {
  name: "farm", label: "farm",
  get half() { return HALF; },
  ymin: -0.8, ymax: 10.4, waterY: WATER_Y,
  heightAt, groundColor, kinds: farmKinds, sway: SWAY,
  pondArea: [-CORE, -CORE, CORE, CORE],
  spawn: { x: 0, y: 0.2, z: 9, yaw: 0 },
  orbit: { yaw: 0.72, pitch: 0.42, dist: 30, tx: 6, tz: 1 },
  sizes: { list: [1, 1.5, 2, 3], set: setFarmSize, label: "Farm" },
};
