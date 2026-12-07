/**
 * Farm scene: a small farmhouse next to a forest, a pickup truck, a wheat field and a watermelon field.
 *
 * Built the way the README recommends: every distinct thing is described as a plain triangle list
 * (6 floats/vertex), voxelized ONCE per variant, meshed ONCE with `faces`, and then drawn as shared
 * geometry through instances (x, y, z, yaw, scale). Trees, crop patches and fence segments reuse a few
 * variants many times, so the scene stays cheap.
 *
 * Units are metres, y is up. The house stands at the origin with its porch facing +z.
 */
import { voxelize, faces, Out, type Model, type Placement } from "../voxelcore";

/** colour steps per channel for every model (more than the default 7 so greens and golds stay distinct) */
export const STEPS = 15;

type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** small deterministic RNG so the scene is identical every run */
function rng(seed: number) {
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
 * Collects triangles for `voxelize`. Quads are cut into pieces no longer than `maxEdge`, because
 * voxelize caps its samples per triangle edge at 160 (edges longer than 64 cubes would leave holes).
 * Boxes are pulled in by EPS on every side so a box from 0 to 0.3 fills exactly 0.3/u cubes.
 */
const EPS = 0.001;
class Tris {
  a: number[] = [];
  constructor(public maxEdge = 0.8) {}
  tri(p: V3, q: V3, r: V3, c: RGB) {
    this.a.push(p[0], p[1], p[2], c[0], c[1], c[2], q[0], q[1], q[2], c[0], c[1], c[2], r[0], r[1], r[2], c[0], c[1], c[2]);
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
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2, a1 = ((j + 1) / seg) * Math.PI * 2;
      this.quad(pt(-h, a0, r), pt(-h, a1, r), pt(h, a1, r), pt(h, a0, r), side);
      this.tri(pt(-h, 0, 0), pt(-h, a0, r), pt(-h, a1, r), cap);
      this.tri(pt(h, 0, 0), pt(h, a0, r), pt(h, a1, r), cap);
    }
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

/** voxelize with a grid snapped to multiples of u, so models built on a u-grid line up exactly */
function vox(t: Tris, u: number, solid = false): Model {
  const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.a.length; i += 6) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k]!, t.a[i + k]!); b[k] = Math.max(b[k]!, t.a[i + k]!); }
  const o = a.map((v) => Math.floor(v / u + 1e-6) * u) as [number, number, number];
  const dims = [0, 1, 2].map((k) => Math.floor((b[k]! - o[k]!) / u) + 1) as [number, number, number];
  return voxelize(t.a, u, { origin: o, dims, solid, steps: STEPS });
}

// ───────────────────────── palette ─────────────────────────

const C = {
  grassA: hex("#6aa84f"), grassB: hex("#5b9a43"), grassC: hex("#7bb85a"),
  soil: hex("#6b4a2f"), furrow: hex("#553a24"), path: hex("#a4895f"), gravel: hex("#9a9384"),
  water: hex("#3d7cc4"), sand: hex("#cdb57d"),
  siding: hex("#efe4c4"), sidingB: hex("#e2d4ad"), trim: hex("#fbfaf4"), stone: hex("#8a8680"),
  roofA: hex("#8e2f25"), roofB: hex("#7a271f"), brick: hex("#a0442e"), brickDark: hex("#5c2a1e"),
  glass: hex("#2c4a6b"), shutter: hex("#2f5e3a"), door: hex("#6e4428"), wood: hex("#9c7046"), woodDark: hex("#6d4c30"),
  trunk: hex("#6b4a2e"), pineA: hex("#2e5e34"), pineB: hex("#24502c"), oakA: hex("#4f8f3a"), oakB: hex("#3f7a30"), oakC: hex("#6aa646"),
  birch: hex("#ece8dc"), birchMark: hex("#2b2b2b"), birchLeaf: hex("#8dbb4a"),
  truck: hex("#c0392b"), truckDark: hex("#8f2a20"), chrome: hex("#c9cdd1"), tire: hex("#1d1d1f"), hub: hex("#8c9196"),
  cabGlass: hex("#9cc3d9"), lightW: hex("#fff3c4"), lightR: hex("#e8221a"), chassis: hex("#2b2b2e"),
  stalk: hex("#b9a04a"), stalkLow: hex("#8e8a3e"), headA: hex("#e3bb4f"), headB: hex("#d3a53a"),
  vine: hex("#3f7d2b"), leafA: hex("#4e9a34"), leafB: hex("#3b7f28"), melonDark: hex("#285a1c"), melonLight: hex("#77a84d"), flower: hex("#f2d43a"),
  hay: hex("#d9b54c"), hayEnd: hex("#c49a35"),
};

// ───────────────────────── layout ─────────────────────────

/** fence encloses both fields; wheat to the north of the farm track, watermelons to the south */
const WHEAT = { x0: 9, x1: 23, z0: -9, z1: 1 };
const MELON = { x0: 9, x1: 23, z0: 5, z1: 15 };
const FENCE = { x0: 8, x1: 24, z0: -10, z1: 16 };
const POND = { x: -5.5, z: 8, r: 2.8 };
const TRACK: [number, number][] = [[0, 4.6], [0, 6.2], [4.5, 6.2], [7, 3], [24, 3]];
const PAD = { x0: 3.8, x1: 7.4, z0: -2.2, z1: 3.2 }; // gravel where the truck parks
const HALF = 36; // ground runs -HALF..HALF

function segDist(px: number, pz: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
const onTrack = (x: number, z: number) => TRACK.some((p, i) => i > 0 && segDist(x, z, TRACK[i - 1]!, p) < 0.95);
const inRect = (x: number, z: number, r: { x0: number; x1: number; z0: number; z1: number }, m = 0) => x >= r.x0 - m && x < r.x1 + m && z >= r.z0 - m && z < r.z1 + m;

/** value noise 0..1 */
function noise(x: number, z: number, seed: number) {
  const h = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return (h(i, j) * (1 - sx) + h(i + 1, j) * sx) * (1 - sz) + (h(i, j + 1) * (1 - sx) + h(i + 1, j + 1) * sx) * sz;
}

/** forest: behind (north of) and west of the house */
const inForest = (x: number, z: number) => (z < -7 && x < 6.5) || x < -9 || (z < -11.5 && x < HALF);

const GU = 0.25; // ground cube size
/** ground height in ground cubes (0 = y 0) */
function groundLevel(x: number, z: number) {
  if (Math.hypot(x - POND.x, z - POND.z) < POND.r) return -1;
  if (!inForest(x, z)) return 0;
  const edge = Math.min(1, Math.max(0, Math.max(-7 - z, -9 - x) / 4)); // ramp up away from the yard
  return Math.round(noise(x * 0.18, z * 0.18, 3) * 2.4 * edge);
}
export const heightAt = (x: number, z: number) => groundLevel(x, z) * GU;

function groundColor(x: number, z: number): RGB {
  const dp = Math.hypot(x - POND.x, z - POND.z);
  if (dp < POND.r) return C.water;
  if (dp < POND.r + 0.6) return C.sand;
  if (inRect(x, z, WHEAT) || inRect(x, z, MELON)) return Math.floor(z / 0.3) % 2 ? C.soil : C.furrow;
  if (onTrack(x, z)) return C.path;
  if (inRect(x, z, PAD)) return C.gravel;
  const n = noise(x * 0.25, z * 0.25, 9);
  return n < 0.38 ? C.grassB : n > 0.68 ? C.grassC : C.grassA;
}

// ───────────────────────── models ─────────────────────────

function ground(): Model {
  // one top quad per ground column; solid:true fills each column down to the base quad.
  const t = new Tris(2), n = Math.round((HALF * 2) / GU), base = -0.75;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) {
    const x = -HALF + i * GU, z = -HALF + k * GU, cx = x + GU / 2, cz = z + GU / 2;
    const y = groundLevel(cx, cz) * GU - GU / 2; // middle of the top cube
    t.quad([x + EPS, y, z + EPS], [x + GU - EPS, y, z + EPS], [x + GU - EPS, y, z + GU - EPS], [x + EPS, y, z + GU - EPS], groundColor(cx, cz));
  }
  for (let i = 0; i < n; i += 8) for (let k = 0; k < n; k += 8) {
    const x = -HALF + i * GU, z = -HALF + k * GU, y = base + GU / 2;
    t.quad([x, y, z], [x + 8 * GU - EPS, y, z], [x + 8 * GU - EPS, y, z + 8 * GU - EPS], [x, y, z + 8 * GU - EPS], C.soil);
  }
  return voxelize(t.a, GU, { origin: [-HALF, base, -HALF], dims: [n, 4, n], solid: true, steps: STEPS });
}

function farmhouse(): Model {
  const t = new Tris(0.6), W = 3.5, D = 2.5, Y0 = 0.3, H = 3.3, RIDGE = 5.3;
  t.box(-W - 0.1, -0.2, -D - 0.1, W + 0.1, Y0, D + 0.1, C.stone);
  // clapboard siding: alternating bands
  for (let y = Y0, i = 0; y < H - 1e-6; y += 0.3, i++) t.box(-W, y, -D, W, y + 0.3, D, i % 2 ? C.sidingB : C.siding);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.box(sx * W - 0.1, Y0, sz * D - 0.1, sx * W + 0.1, H - 0.2, sz * D + 0.1, C.trim);

  // anything stuck onto a wall: a = along the wall, n = out from the wall face
  type Side = "+z" | "-z" | "+x" | "-x";
  const onWall = (s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, c: RGB) => {
    if (s === "+z") t.box(a0, y0, D + n0, a1, y1, D + n1, c);
    else if (s === "-z") t.box(a0, y0, -D - n1, a1, y1, -D - n0, c);
    else if (s === "+x") t.box(W + n0, y0, a0, W + n1, y1, a1, c);
    else t.box(-W - n1, y0, a0, -W - n0, y1, a1, c);
  };
  const windowAt = (s: Side, a: number, y0 = 1.3, y1 = 2.5, w = 1.0, shutters = true) => {
    const h = w / 2;
    onWall(s, a - h, a + h, y0, y1, 0, 0.1, C.glass);
    onWall(s, a - h - 0.1, a + h + 0.1, y1, y1 + 0.1, 0, 0.2, C.trim);
    onWall(s, a - h - 0.2, a + h + 0.2, y0 - 0.1, y0, 0, 0.3, C.trim); // sill
    onWall(s, a - h - 0.1, a - h, y0, y1, 0, 0.2, C.trim);
    onWall(s, a + h, a + h + 0.1, y0, y1, 0, 0.2, C.trim);
    onWall(s, a - 0.05, a + 0.05, y0, y1, 0, 0.15, C.trim); // mullion
    if (shutters) { onWall(s, a - h - 0.5, a - h - 0.1, y0, y1, 0, 0.1, C.shutter); onWall(s, a + h + 0.1, a + h + 0.5, y0, y1, 0, 0.1, C.shutter); }
  };
  windowAt("+z", -2.2); windowAt("+z", 2.2); windowAt("-z", -1.8); windowAt("-z", 1.8); windowAt("-z", 0, 1.6, 2.4, 0.6, false);
  windowAt("+x", -0.9); windowAt("+x", 0.9); windowAt("-x", 0);
  // front door
  onWall("+z", -0.5, 0.5, Y0, 2.5, 0, 0.1, C.door);
  onWall("+z", -0.6, 0.6, 2.5, 2.6, 0, 0.2, C.trim);
  onWall("+z", -0.6, -0.5, Y0, 2.5, 0, 0.2, C.trim);
  onWall("+z", 0.5, 0.6, Y0, 2.5, 0, 0.2, C.trim);
  onWall("+z", 0.3, 0.4, 1.3, 1.4, 0.1, 0.2, C.chrome);

  // porch: deck, step, posts, railing, shed roof
  t.box(-2.1, 0, D, 2.1, Y0, D + 1.8, C.wood);
  t.box(-0.7, 0, D + 1.8, 0.7, 0.15, D + 2.2, C.woodDark);
  for (const x of [-2.0, -0.8, 0.8, 2.0]) t.box(x - 0.08, Y0, D + 1.6, x + 0.08, 2.5, D + 1.76, C.trim);
  for (const [a0, a1] of [[-2.0, -0.8], [0.8, 2.0]] as const) { t.box(a0, 1.1, D + 1.64, a1, 1.2, D + 1.72, C.trim); t.box(a0, 0.4, D + 1.64, a1, 0.5, D + 1.72, C.trim); }
  const pr = (zz: number) => 2.95 - (zz - D) * 0.18;
  for (let i = 0; i < 8; i++) {
    const za = D + (i * 2.2) / 8, zb = D + ((i + 1) * 2.2) / 8, c = i % 2 ? C.roofB : C.roofA;
    for (const dy of [0, -0.12]) t.quad([-2.3, pr(za) + dy, za], [2.3, pr(za) + dy, za], [2.3, pr(zb) + dy, zb], [-2.3, pr(zb) + dy, zb], c);
  }

  // gable roof (ridge along x) as shingle strips, with the gable ends filled in
  const slope = (RIDGE - H) / D, OV = 0.45;
  const roofY = (zz: number) => RIDGE - Math.abs(zz) * slope;
  const N = 12;
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const za = (s * (i * (D + OV))) / N, zb = (s * ((i + 1) * (D + OV))) / N, c = i % 2 ? C.roofB : C.roofA;
    for (const dy of [0.02, -0.14]) t.quad([-W - OV, roofY(za) + dy, za], [W + OV, roofY(za) + dy, za], [W + OV, roofY(zb) + dy, zb], [-W - OV, roofY(zb) + dy, zb], c);
    for (const x of [-W - OV, W + OV]) t.quad([x, roofY(za) + 0.02, za], [x, roofY(zb) + 0.02, zb], [x, roofY(zb) - 0.14, zb], [x, roofY(za) - 0.14, za], C.roofB);
  }
  t.box(-W - OV, RIDGE - 0.05, -0.15, W + OV, RIDGE + 0.15, 0.15, C.roofB); // ridge cap
  for (const x of [-W + 0.05, W - 0.05]) {
    for (let k = 0; k < 6; k++) { // filled gable triangle, sampled as a stack of thin quads so it stays solid
      const R = RIDGE - 0.2, y0 = H + ((R - H) * k) / 6, y1 = H + ((R - H) * (k + 1)) / 6, z0 = (R - y0) / slope, z1 = (R - y1) / slope; // kept under the roof slab
      t.quad([x, y0, -z0], [x, y0, z0], [x, y1, z1], [x, y1, -z1], k % 2 ? C.sidingB : C.siding);
    }
  }
  for (const s of [1, -1]) t.box(s * W - (s > 0 ? -0.0 : 0.1), 3.75, -0.3, s * W + (s > 0 ? 0.1 : 0), 4.35, 0.3, C.glass); // attic windows
  // chimney
  t.box(1.7, 3.6, -1.5, 2.3, 6.0, -0.9, C.brick);
  t.box(1.6, 6.0, -1.6, 2.4, 6.2, -0.8, C.brickDark);
  return vox(t, 0.1);
}

function pine(seed: number, tall: number): Model {
  const r = rng(seed), t = new Tris(0.6);
  t.cylinder("y", 0, 0.5 * tall, 0, 0.2, 1.4 * tall, 8, C.trunk);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const y = (0.9 + i * 1.05) * tall, rad = 1.7 - i * 0.34 + r() * 0.15;
    t.cone(0, y, 0, rad, 1.9 * tall, 8, i % 2 ? C.pineB : C.pineA);
  }
  return vox(t, 0.15, true);
}

function oak(seed: number): Model {
  const r = rng(seed), t = new Tris(0.6);
  t.cylinder("y", 0, 0.9, 0, 0.26, 2.4, 8, C.trunk);
  t.box(-0.12, 1.6, -0.12, 0.9, 1.8, 0.12, C.trunk); // a branch
  const leaf = (lat: number) => (lat < 0.35 ? C.oakC : lat < 0.7 ? C.oakA : C.oakB);
  t.ellipsoid(0, 3.2, 0, 1.7, 1.35, 1.6, 0, 14, leaf);
  for (let i = 0; i < 4; i++) {
    const a = r() * Math.PI * 2, d = 0.9 + r() * 0.4;
    t.ellipsoid(Math.cos(a) * d, 2.8 + r() * 0.9, Math.sin(a) * d, 0.9 + r() * 0.3, 0.8, 0.9 + r() * 0.3, 0, 10, leaf);
  }
  return vox(t, 0.12);
}

function birch(seed: number): Model {
  const r = rng(seed), t = new Tris(0.5);
  t.box(-0.12, -0.2, -0.12, 0.12, 3.6, 0.12, C.birch);
  for (let y = 0.3; y < 3.2; y += 0.45 + r() * 0.3) t.box(-0.13, y, -0.13, 0.13 * (r() < 0.5 ? 1 : 0.2), y + 0.1, 0.13, C.birchMark);
  t.ellipsoid(0, 3.6, 0, 1.0, 1.4, 1.0, 0, 12, (lat) => (lat < 0.5 ? C.birchLeaf : C.oakA));
  t.ellipsoid(0.4, 2.9, 0.2, 0.7, 0.7, 0.7, 0, 10, () => C.oakA);
  return vox(t, 0.12);
}

function truck(): Model {
  // pickup, nose toward +x, centred on the origin, wheels on y=0
  const t = new Tris(0.4), Z = 0.95;
  t.box(-2.4, 0.38, -0.7, 2.3, 0.62, 0.7, C.chassis);
  // hood + front
  t.box(1.25, 0.62, -Z, 2.45, 1.2, Z, C.truck);
  t.box(2.45, 0.62, -0.75, 2.55, 1.08, 0.75, C.chassis); // grille
  for (const s of [-1, 1]) t.box(2.4, 0.9, s * 0.8 - 0.14, 2.58, 1.08, s * 0.8 + 0.14, C.lightW);
  t.box(2.45, 0.42, -Z, 2.7, 0.62, Z, C.chrome); // bumper
  // cab
  t.box(-0.25, 0.62, -Z, 1.25, 1.3, Z, C.truck);
  t.box(-0.15, 1.3, -Z + 0.07, 1.15, 1.9, Z - 0.07, C.cabGlass);
  for (const s of [-1, 1]) t.box(1.1, 1.3, s > 0 ? Z - 0.14 : -Z, 1.28, 1.9, s > 0 ? Z : -Z + 0.14, C.truck); // A pillars (windshield between)
  t.box(-0.25, 1.3, -Z, -0.1, 1.9, Z, C.truck); // back of cab
  t.box(0.45, 1.3, -Z, 0.55, 1.9, Z, C.truck); // B pillar
  t.box(-0.25, 1.9, -Z, 1.28, 2.0, Z, C.truck); // roof
  t.box(0.0, 1.0, Z, 0.2, 1.05, Z + 0.06, C.chrome); // door handles
  t.box(0.0, 1.0, -Z - 0.06, 0.2, 1.05, -Z, C.chrome);
  // bed
  t.box(-2.45, 0.62, -Z, -0.3, 0.75, Z, C.truckDark);
  for (const s of [-1, 1]) t.box(-2.45, 0.75, s > 0 ? Z - 0.1 : -Z, -0.3, 1.25, s > 0 ? Z : -Z + 0.1, C.truck);
  t.box(-2.45, 0.75, -Z, -2.35, 1.25, Z, C.truck); // tailgate
  t.box(-0.4, 0.75, -Z, -0.3, 1.25, Z, C.truck);
  for (const s of [-1, 1]) t.box(-2.5, 1.0, s * 0.8 - 0.12, -2.44, 1.2, s * 0.8 + 0.12, C.lightR);
  t.box(-2.65, 0.42, -Z, -2.45, 0.6, Z, C.chrome);
  // a square hay bale and a crate of melons in the bed
  t.box(-2.25, 0.75, -0.8, -1.25, 1.35, 0.1, C.hay, C.hayEnd);
  t.box(-1.15, 0.75, -0.2, -0.5, 1.05, 0.8, C.wood);
  for (const [x, z] of [[-0.98, 0.1], [-0.66, 0.1], [-0.82, 0.45]] as const)
    t.ellipsoid(x, 1.12, z, 0.17, 0.12, 0.13, 0, 12, (_l, lon) => (Math.floor(lon * 8) % 2 ? C.melonDark : C.melonLight), true);
  // wheel arches + wheels
  for (const x of [-1.55, 1.75]) for (const s of [-1, 1]) {
    t.cylinder("z", x, 0.42, s * 0.8, 0.42, 0.32, 16, C.tire);
    t.cylinder("z", x, 0.42, s * 0.97, 0.2, 0.04, 12, C.hub);
  }
  return vox(t, 0.06);
}

function wheatPatch(seed: number): Model {
  // 2x2 m, rows along x every 0.3 m; each 0.1 m stretch of a row has its own height
  const r = rng(seed), t = new Tris(0.5), u = 0.05;
  for (let k = 0; k < 7; k++) {
    const zc = -0.9 + k * 0.3;
    for (let g = 0; g < 20; g++) {
      const x0 = -1 + g * 0.1, h = Math.round((0.85 + r() * 0.3) / u) * u;
      const head = r() < 0.5 ? C.headA : C.headB;
      t.box(x0, 0, zc - 0.075, x0 + 0.1, 0.35, zc + 0.075, C.stalkLow);
      t.box(x0, 0.35, zc - 0.075, x0 + 0.1, h - 0.2, zc + 0.075, C.stalk);
      t.box(x0, h - 0.2, zc - 0.075, x0 + 0.1, h, zc + 0.075, head);
      if (r() < 0.15) t.box(x0 + 0.05, h, zc - 0.025, x0 + 0.1, h + 0.1, zc + 0.025, head); // stray awn
    }
  }
  return vox(t, u);
}

function melonPatch(seed: number): Model {
  // 2x2 m with two vine rows; each row grows leaves and one or two striped watermelons
  const r = rng(seed), t = new Tris(0.4), u = 0.05;
  t.box(-1, 0, -1, 1, 0.05, 1, C.soil); // pins the grid floor at y=0 (bottom faces at y0=0 are skipped)
  for (const zc of [-0.5, 0.5]) {
    let z = zc;
    for (let x = -1; x < 1 - 1e-6; x += 0.1) {
      z = Math.max(zc - 0.2, Math.min(zc + 0.2, z + (r() - 0.5) * 0.1));
      const zz = Math.round(z / u) * u;
      t.box(x, 0.05, zz - 0.05, x + 0.1, 0.1, zz + 0.05, C.vine);
      if (r() < 0.75) {
        const lx = x + (r() - 0.5) * 0.2, lz = zz + (r() - 0.5) * 0.5, s = 0.1 + r() * 0.08;
        t.box(lx - s, 0.05, lz - s, lx + s, 0.1 + (r() < 0.5 ? 0.05 : 0.1), lz + s, r() < 0.5 ? C.leafA : C.leafB);
      }
      if (r() < 0.06) t.box(x, 0.1, zz, x + 0.05, 0.15, zz + 0.05, C.flower);
    }
    const count = r() < 0.5 ? 1 : 2;
    for (let m = 0; m < count; m++) {
      const mx = -0.6 + (m + r() * 0.6) * (1.2 / count), yaw = (r() - 0.5) * 0.8, big = 0.85 + r() * 0.3;
      t.ellipsoid(mx, 0.05 + 0.2 * big, zc + (r() - 0.5) * 0.2, 0.32 * big, 0.2 * big, 0.21 * big, yaw, 24, (_lat, lon) => (Math.floor(lon * 12) % 2 ? C.melonDark : C.melonLight), true);
    }
  }
  return vox(t, u);
}

function fenceSegment(): Model {
  // 2 m along +x: post at each end, two rails
  const t = new Tris(0.5);
  for (const x of [0, 1.88]) t.box(x, -0.1, -0.06, x + 0.12, 1.1, 0.06, C.wood, C.woodDark);
  for (const y of [0.4, 0.8]) t.box(0, y, -0.03, 2, y + 0.12, 0.05, C.woodDark);
  return vox(t, 0.04);
}

function roundBale(): Model {
  const t = new Tris(0.4);
  t.cylinder("z", 0, 0.6, 0, 0.6, 1.2, 18, C.hay, C.hayEnd);
  return vox(t, 0.05);
}

// ───────────────────────── scene assembly ─────────────────────────

export type SceneModel = { name: string; model: Model; mesh: Float32Array; instances: Placement[]; ms: number };
export type Scene = { models: SceneModel[]; buildMs: number };

export function buildFarm(): Scene {
  const t0 = now(), models: SceneModel[] = [];
  const add = (name: string, make: () => Model, instances: Placement[]) => {
    const s = now(), model = make(), out = new Out();
    faces(model, model.boxes, out, undefined, 1, STEPS);
    models.push({ name, model, mesh: out.floats.slice(), instances, ms: now() - s });
  };
  const at = (x: number, z: number, yaw = 0, scale = 1, dy = 0): Placement => ({ x, y: heightAt(x, z) + dy, z, yaw, scale });

  add("ground", ground, [{ x: 0, y: 0, z: 0, yaw: 0 }]);
  add("farmhouse", farmhouse, [at(0, 0)]);
  add("truck", truck, [at(5.6, 0.6, -Math.PI / 2 + 0.18)]);

  // crops: patches tiled on a 2 m grid. Wheat only turns by 180° so rows stay aligned.
  const r = rng(7), wheat: Placement[][] = [[], [], []], melon: Placement[][] = [[], [], []];
  for (let x = WHEAT.x0 + 1; x < WHEAT.x1; x += 2) for (let z = WHEAT.z0 + 1; z < WHEAT.z1; z += 2) wheat[Math.floor(r() * 3)]!.push(at(x, z, r() < 0.5 ? 0 : Math.PI));
  for (let x = MELON.x0 + 1; x < MELON.x1; x += 2) for (let z = MELON.z0 + 1; z < MELON.z1; z += 2) melon[Math.floor(r() * 3)]!.push(at(x, z, r() < 0.5 ? 0 : Math.PI));
  wheat.forEach((p, i) => add(`wheat-${i}`, () => wheatPatch(100 + i), p));
  melon.forEach((p, i) => add(`melon-${i}`, () => melonPatch(200 + i), p));

  // fence around both fields, with a gap where the farm track comes in
  const fence: Placement[] = [];
  for (let x = FENCE.x0; x < FENCE.x1; x += 2) { fence.push(at(x, FENCE.z0, 0)); fence.push(at(x, FENCE.z1, 0)); }
  for (let z = FENCE.z0; z < FENCE.z1; z += 2) {
    fence.push(at(FENCE.x1, z, -Math.PI / 2));
    if (z + 2 <= 1 || z >= 5) fence.push(at(FENCE.x0, z, -Math.PI / 2));
  }
  add("fence", fenceSegment, fence);
  add("hay-bale", roundBale, [at(7.0, -7.5, 0.3), at(6.4, -5.9, 1.4), at(7.4, -4.6, 0.1)]);

  // forest: scatter trees with a minimum spacing, never on the yard, pond, track or fields
  const kinds = [{ name: "pine-a", make: () => pine(11, 1), w: 0.35 }, { name: "pine-b", make: () => pine(12, 1.25), w: 0.25 },
    { name: "oak-a", make: () => oak(21), w: 0.15 }, { name: "oak-b", make: () => oak(22), w: 0.13 }, { name: "birch", make: () => birch(31), w: 0.12 }];
  const trees: Placement[][] = kinds.map(() => []), placed: [number, number][] = [], tr = rng(42);
  for (let tries = 0; tries < 6000 && placed.length < 150; tries++) {
    const x = -HALF + 1.5 + tr() * (HALF * 2 - 3), z = -HALF + 1.5 + tr() * (HALF * 2 - 3);
    if (!inForest(x, z) || inRect(x, z, FENCE, 1) || onTrack(x, z) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 1.5) continue;
    const dense = z < -7 && x < 6.5 ? 2.3 : 2.9; // thicker right behind the house
    if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < dense)) continue;
    placed.push([x, z]);
    let pick = tr(), k = 0; while (k < kinds.length - 1 && pick > kinds[k]!.w) { pick -= kinds[k]!.w; k++; }
    trees[k]!.push(at(x, z, tr() * Math.PI * 2, 0.85 + tr() * 0.35, -0.05));
  }
  // a shade tree in the yard
  trees[2]!.push(at(-4.2, 2.8, 0.6, 1.05));
  kinds.forEach((k, i) => add(k.name, k.make, trees[i]!));

  return { models, buildMs: now() - t0 };
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** per-model and total triangle counts (instanced = drawn) */
export function stats(s: Scene) {
  const rows = s.models.map((m) => ({ name: m.name, boxes: m.model.boxes.length, cubes: m.model.cubes, grid: `${m.model.nx}x${m.model.ny}x${m.model.nz}`, tris: m.mesh.length / 21, instances: m.instances.length, drawnTris: (m.mesh.length / 21) * m.instances.length, ms: Math.round(m.ms) }));
  return { rows, uniqueTris: rows.reduce((a, r) => a + r.tris, 0), drawnTris: rows.reduce((a, r) => a + r.drawnTris, 0), buildMs: Math.round(s.buildMs) };
}
