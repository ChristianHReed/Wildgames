/**
 * Voxel breaking, for the test build. Everything that breaks here turns into cubes:
 *
 *  - Stone walls and palisades that are hurt are drawn as real voxels (a grid of small cubes cut from
 *    the wall's own model). The more damage they have taken, the more cubes are gone, in chunks, from
 *    the top first, so you can see holes through them. The cubes that go fly off, bounce and fade.
 *  - Other buildings throw cubes off when they are hit and fall apart into cubes when they are razed.
 *  - Trees, stone, gold and berry bushes chip into cubes as Folk work them and burst when used up.
 *  - Units that die burst into a little crowd of cubes.
 *
 * It never changes the game itself: it only watches what the game does (hit points going down, things
 * vanishing) and draws. So saved games, other devices and the computer players are not touched.
 */
import { BUILDINGS, COLS, ROWS, SEATS, UNITS, type BuildingKind } from "../../game/content";
import { topHalf } from "../../game/map";
import { ageOf, canSee, maxHp, type PlayerId, type Sim } from "../../game/sim";
import { Mesh, STRIDE, hash } from "./mesh";
import { buildingModel, nodeModel, stumpModel, treeModel } from "./models";
import { WATER_Y, heightAt, reliefAt } from "./terrain";

type Reach = { x0: number; x1: number; z0: number; z1: number };

// ── turning a model into cubes ──

/** A model cut into cubes: a list of filled cells with their colours. */
export type Shape = {
  /** the size of one cube */
  s: number;
  /** where cell (0,0,0) starts, in the model's own space */
  ox: number;
  oy: number;
  oz: number;
  nx: number;
  ny: number;
  nz: number;
  /** the number of the cube in each cell, or -1 */
  cell: Int32Array;
  n: number;
  ix: Int16Array;
  iy: Int16Array;
  iz: Int16Array;
  /** red, green, blue, alpha of each cube (alpha as the models use it: 1 lit, 0.85 glowing, 0.75 keeps its colour in all seasons) */
  col: Float32Array;
};

const rgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const TEAMS = SEATS.map((s) => [rgb(s.main), rgb(s.light)] as const);
const NOBODY_TEAM = [[0.91, 0.89, 0.86], [1, 1, 1]] as const;

/** a model colour as it is lit in the game, with the owner's colour worked in, as plain colour */
function resolve(r: number, g: number, b: number, a: number, owner: number): [number, number, number, number] {
  const t = TEAMS[owner] ?? NOBODY_TEAM;
  if (a < 0.2) {
    const l = r * 0.3 + g * 0.59 + b * 0.11;
    const k = a < 0.03 ? 0.12 : a < 0.09 ? 0.24 : 0.66;
    const m = t[0];
    return [r + (m[0]! * (0.45 + l * 1.05) - r) * k, g + (m[1]! * (0.45 + l * 1.05) - g) * k, b + (m[2]! * (0.45 + l * 1.05) - b) * k, 1];
  }
  if (a < 0.4) return [r * t[0][0]!, g * t[0][1]!, b * t[0][2]!, 1];
  if (a < 0.7) return [r * t[1][0]!, g * t[1][1]!, b * t[1][2]!, 1];
  if (a < 0.8) return [r, g, b, 0.75];
  if (a < 0.9) return [r, g, b, 0.85];
  return [r, g, b, 1];
}

type Opts = {
  /** where the grid starts and how many cubes it has each way (else it fits the model) */
  origin?: [number, number, number];
  dims?: [number, number, number];
  /** fill each column from its lowest cube to its highest, so a wall is solid */
  solid?: boolean;
  /** the bottoms of buildings reach down into the ground, as the game draws them */
  sink?: boolean;
};

export function voxelize(mesh: Mesh, s: number, owner: number, o: Opts = {}): Shape {
  const v = mesh.v;
  const sink = o.sink ? -0.14 : null;
  const yOf = (i: number) => (sink !== null && Math.abs(v[i + 1]!) < 0.003 ? sink : v[i + 1]!);
  let ox: number, oy: number, oz: number, nx: number, ny: number, nz: number;
  if (o.origin && o.dims) {
    [ox, oy, oz] = o.origin;
    [nx, ny, nz] = o.dims;
  } else {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < v.length; i += STRIDE) {
      const y = yOf(i);
      x0 = Math.min(x0, v[i]!); x1 = Math.max(x1, v[i]!);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      z0 = Math.min(z0, v[i + 2]!); z1 = Math.max(z1, v[i + 2]!);
    }
    if (!Number.isFinite(x0)) { x0 = y0 = z0 = 0; x1 = y1 = z1 = s; }
    ox = x0; oy = y0; oz = z0;
    nx = Math.floor((x1 - x0) / s) + 1;
    ny = Math.floor((y1 - y0) / s) + 1;
    nz = Math.floor((z1 - z0) / s) + 1;
  }
  const total = nx * ny * nz;
  const sum = new Float32Array(total * 4);
  const cnt = new Uint16Array(total);
  const mark = (x: number, y: number, z: number, c: [number, number, number, number]) => {
    const i = Math.floor((x - ox) / s);
    const j = Math.floor((y - oy) / s);
    const k = Math.floor((z - oz) / s);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const q = (j * nz + k) * nx + i;
    sum[q * 4] = sum[q * 4]! + c[0]; sum[q * 4 + 1] = sum[q * 4 + 1]! + c[1]; sum[q * 4 + 2] = sum[q * 4 + 2]! + c[2]; sum[q * 4 + 3] = sum[q * 4 + 3]! + c[3];
    cnt[q] = cnt[q]! + 1;
  };
  for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) {
    // the moving bits (flags, sails, smoke) are not cut into cubes: the game keeps drawing them smooth
    if (v[t + 7] !== 0) continue;
    const ax = v[t]!, ay = yOf(t), az = v[t + 2]!;
    const bx = v[t + STRIDE]!, by = yOf(t + STRIDE), bz = v[t + STRIDE + 2]!;
    const cx = v[t + STRIDE * 2]!, cy = yOf(t + STRIDE * 2), cz = v[t + STRIDE * 2 + 2]!;
    const c = resolve(v[t + 3]!, v[t + 4]!, v[t + 5]!, v[t + 6]!, owner);
    const e = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(ax - cx, ay - cy, az - cz));
    const n = Math.max(1, Math.min(60, Math.ceil(e / (s * 0.5))));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const p = i / n, q = j / n;
        mark(ax + (bx - ax) * p + (cx - ax) * q, ay + (by - ay) * p + (cy - ay) * q, az + (bz - az) * p + (cz - az) * q, c);
      }
  }
  const cell = new Int32Array(total).fill(-1);
  // a solid thing: every column filled between its lowest and highest cube, the inside a little darker
  if (o.solid) {
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        let lo = -1, hi = -1;
        for (let j = 0; j < ny; j++) if (cnt[(j * nz + k) * nx + i]) { if (lo < 0) lo = j; hi = j; }
        if (lo < 0) continue;
        const top = (hi * nz + k) * nx + i;
        for (let j = lo; j < hi; j++) {
          const q = (j * nz + k) * nx + i;
          if (cnt[q]) continue;
          for (let d = 0; d < 4; d++) sum[q * 4 + d] = sum[top * 4 + d]! / cnt[top]! * (d < 3 ? 0.82 : 1);
          cnt[q] = 1;
        }
      }
  }
  let n = 0;
  for (let q = 0; q < total; q++) if (cnt[q]) cell[q] = n++;
  const ix = new Int16Array(n), iy = new Int16Array(n), iz = new Int16Array(n), col = new Float32Array(n * 4);
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const q = (j * nz + k) * nx + i;
        const id = cell[q]!;
        if (id < 0) continue;
        ix[id] = i; iy[id] = j; iz[id] = k;
        const m = cnt[q]!;
        col[id * 4] = sum[q * 4]! / m; col[id * 4 + 1] = sum[q * 4 + 1]! / m; col[id * 4 + 2] = sum[q * 4 + 2]! / m;
        col[id * 4 + 3] = sum[q * 4 + 3]! / m > 0.8 && sum[q * 4 + 3]! / m < 0.9 ? 0.85 : sum[q * 4 + 3]! / m < 0.8 && sum[q * 4 + 3]! / m > 0.7 ? 0.75 : 1;
      }
  return { s, ox, oy, oz, nx, ny, nz, cell, n, ix, iy, iz, col };
}

// ── cubes ──

/** the corners of a cube (bit 0: x, bit 1: y, bit 2: z) and its six faces as quads */
const FACE_Q = [
  [1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1],
] as const;
/** the neighbour each face looks at */
const FACE_D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;

/** a growing list of vertices in the models' format */
class Out {
  data = new Float32Array(STRIDE * 6 * 6 * 256);
  n = 0;
  ensure(floats: number) {
    if (this.n + floats <= this.data.length) return;
    const bigger = new Float32Array(Math.max(this.data.length * 2, this.n + floats));
    bigger.set(this.data.subarray(0, this.n));
    this.data = bigger;
  }
  vert(x: number, y: number, z: number, r: number, g: number, b: number, a: number) {
    const d = this.data;
    let i = this.n;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a; d[i++] = 0;
    this.n = i;
  }
  /** a quad from four corners (flat array of 12) */
  quad(c: number[], r: number, g: number, b: number, a: number) {
    this.vert(c[0]!, c[1]!, c[2]!, r, g, b, a);
    this.vert(c[3]!, c[4]!, c[5]!, r, g, b, a);
    this.vert(c[6]!, c[7]!, c[8]!, r, g, b, a);
    this.vert(c[0]!, c[1]!, c[2]!, r, g, b, a);
    this.vert(c[6]!, c[7]!, c[8]!, r, g, b, a);
    this.vert(c[9]!, c[10]!, c[11]!, r, g, b, a);
  }
  get verts() {
    return this.n / STRIDE;
  }
}

const corner = new Float32Array(24);
const quadBuf = new Array<number>(12).fill(0);

/** a cube of half-size h at (x,y,z), turned by the three angles */
function cube(out: Out, x: number, y: number, z: number, h: number, ay: number, ax: number, az: number, r: number, g: number, b: number, a: number) {
  out.ensure(STRIDE * 36);
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az);
  for (let i = 0; i < 8; i++) {
    let px = (i & 1 ? 1 : -1) * h, py = (i & 2 ? 1 : -1) * h, pz = (i & 4 ? 1 : -1) * h;
    // roll (z), pitch (x), then yaw (y)
    let t = px * cz - py * sz; py = px * sz + py * cz; px = t;
    t = py * cx - pz * sx; pz = py * sx + pz * cx; py = t;
    t = px * cy + pz * sy; pz = -px * sy + pz * cy; px = t;
    corner[i * 3] = x + px; corner[i * 3 + 1] = y + py; corner[i * 3 + 2] = z + pz;
  }
  for (const f of FACE_Q) {
    for (let k = 0; k < 4; k++) {
      quadBuf[k * 3] = corner[f[k]! * 3]!;
      quadBuf[k * 3 + 1] = corner[f[k]! * 3 + 1]!;
      quadBuf[k * 3 + 2] = corner[f[k]! * 3 + 2]!;
    }
    out.quad(quadBuf, r, g, b, a);
  }
}

// ── pieces in flight ──

type Bit = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  ay: number; ax: number; az: number;
  wy: number; wx: number; wz: number;
  size: number;
  r: number; g: number; b: number; a: number;
  age: number; life: number;
  still: boolean;
};

const MAX_BITS = 2200;
const GRAVITY = 11;

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const SKIN = ["#e6c39c", "#d9a97c", "#b98258"].map(rgb);
const PALETTES: Record<string, [number, number, number][]> = {
  wood: ["#7b5532", "#8e6a3f", "#6a4528", "#5d9a3a", "#4a8230", "#6aa646"].map(rgb),
  trunk: ["#7b5532", "#8e6a3f", "#6a4528", "#9a7448"].map(rgb),
  stone: ["#a8a49c", "#bab6ae", "#94908a", "#cfcbc2"].map(rgb),
  gold: ["#e0b53a", "#f2cf5c", "#b88a1e", "#a8a49c", "#8a7a64"].map(rgb),
  food: ["#4e8c3a", "#5fa046", "#e0304e", "#ff6a8a", "#3f7430"].map(rgb),
  boat: ["#8a6038", "#6e4a2a", "#a47848", "#e6dfcc"].map(rgb),
};

/** a cube's own random brightness, so a heap of them looks like chunks and not a flat colour */
const jitter = (x: number, y: number, z: number) => 0.9 + hash(x, y, z) * 0.2;

type WallCache = { key: string; frac: number; out: Out; shape: Shape; links: number };
type BSnap = { id: number; kind: BuildingKind; owner: PlayerId; tx: number; ty: number; hp: number; max: number; progress: number; links: number; style: number; age: number; hitAt: number; by: number | undefined };
type USnap = { id: number; kind: keyof typeof UNITS; owner: PlayerId; x: number; y: number; hp: number; hitAt: number; done: boolean };

export class Voxels {
  private bits: Bit[] = [];
  private last = 0;
  private sim: Sim | null = null;
  private clock = 0;
  private tick = 0;
  private bs = new Map<number, BSnap>();
  private us = new Map<number, USnap>();
  private nodeAmt = new Float32Array(0);
  private nodeSeen = new Int32Array(0);
  private shapes = new Map<string, Shape>();
  private walls = new Map<number, WallCache>();
  private wallIds = new Set<number>();
  private wallHidden = new Set<number>();
  private wallOut = new Out();
  /** counts up whenever the cubes of the walls change, so the view knows to send them again */
  wallVersion = 0;
  private dust = new Out();
  /** how many cubes are flying */
  get flying() {
    return this.bits.length;
  }

  // ── the walls, as voxels ──

  /** is this building drawn as going-cubes (it is hurt) in place of its whole look? */
  hidden(id: number) {
    return this.wallHidden.has(id);
  }

  private wallShape(kind: BuildingKind, style: number, age: number, links: number): Shape {
    const key = `w${kind}${style}${age}${links}`;
    let sh = this.shapes.get(key);
    if (!sh) {
      const s = kind === "wall" ? 1 / 12 : 1 / 16;
      const nx = Math.round(1 / s) + 1;
      sh = voxelize(buildingModel(kind, style, age, links), s, 99, { origin: [-0.5, -0.14, -0.5], dims: [nx, Math.ceil(1.3 / s) + 1, nx], solid: true, sink: true });
      this.shapes.set(key, sh);
    }
    return sh;
  }

  /** when each cube of a wall goes, from 0 to 1: the top first, and in chunks, not one by one */
  private goes(sh: Shape, i: number) {
    const x = sh.ix[i]!, y = sh.iy[i]!, z = sh.iz[i]!;
    const blob = hash((x / 3) | 0, (z / 3) | 0, ((y / 3) | 0) + 7);
    const fine = hash(x, z, y + 99);
    return 0.5 * blob + 0.3 * fine + 0.2 * (1 - y / sh.ny);
  }

  /** the faces of a shape with some cubes gone, put where the thing stands (turned, then moved) */
  private faces(sh: Shape, frac: number, out: Out, at = { x: 0, y: 0, z: 0, yaw: 0 }) {
    const { s, nx, ny, nz } = sh;
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw);
    const live = (x: number, y: number, z: number) => {
      if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return false;
      const id = sh.cell[(y * nz + z) * nx + x]!;
      return id >= 0 && this.goes(sh, id) >= frac;
    };
    for (let i = 0; i < sh.n; i++) {
      if (frac > 0 && this.goes(sh, i) < frac) continue;
      const x = sh.ix[i]!, y = sh.iy[i]!, z = sh.iz[i]!;
      const j = jitter(x, y, z + 40);
      const r = sh.col[i * 4]! * j, g = sh.col[i * 4 + 1]! * j, b = sh.col[i * 4 + 2]! * j, a = sh.col[i * 4 + 3]!;
      const x0 = sh.ox + x * s, y0 = sh.oy + y * s, z0 = sh.oz + z * s;
      for (let f = 0; f < 6; f++) {
        const d = FACE_D[f]!;
        if (d[1] === -1 && y === 0) continue;
        if (live(x + d[0], y + d[1], z + d[2])) continue;
        out.ensure(STRIDE * 6);
        const q = FACE_Q[f]!;
        for (let k = 0; k < 4; k++) {
          const e = q[k]!;
          const lx = x0 + (e & 1 ? s : 0), lz = z0 + (e & 4 ? s : 0);
          quadBuf[k * 3] = at.x + lx * c + lz * sn;
          quadBuf[k * 3 + 1] = at.y + y0 + (e & 2 ? s : 0);
          quadBuf[k * 3 + 2] = at.z - lx * sn + lz * c;
        }
        out.quad(quadBuf, r, g, b, a);
      }
    }
  }

  /** where cube i of a shape is in the world */
  private spot(sh: Shape, i: number, at: { x: number; y: number; z: number; yaw: number }): [number, number, number] {
    const lx = (sh.ix[i]! + 0.5) * sh.s + sh.ox, lz = (sh.iz[i]! + 0.5) * sh.s + sh.oz;
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw);
    return [at.x + lx * c + lz * sn, at.y + (sh.iy[i]! + 0.5) * sh.s + sh.oy, at.z - lx * sn + lz * c];
  }

  // ── the whole look of things, in cubes ──

  /** the cache key of a building's look: walls and palisades take no one's colour, the rest do */
  key(kind: BuildingKind, style: number, age: number, links: number, owner: number) {
    return `v${kind}${style}${age}${links}${kind === "wall" || kind === "palisade" ? "" : "o" + owner}`;
  }

  /** the cubes a building is made of (intact or hurt, it is cut from this) */
  shapeFor(kind: BuildingKind, style: number, age: number, links: number, owner: number): Shape {
    if (kind === "wall" || kind === "palisade") return this.wallShape(kind, style, age, links);
    const spec = BUILDINGS[kind];
    const s = spec.w * spec.h <= 1 ? 0.08 : 0.1;
    return this.shapeOf(`b${kind}${style}${age}${links}`, () => buildingModel(kind, style, age, links), s, owner, true);
  }

  /** a shape as one mesh to draw many times, with the moving bits of the smooth model kept as they were */
  private meshOf(sh: Shape, source: Mesh, moving: boolean): Mesh | null {
    const out = new Out();
    if (!moving) this.faces(sh, 0, out);
    const m = new Mesh();
    const v = source.v;
    if (moving) {
      for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) if (v[t + 7] !== 0) for (let k = 0; k < STRIDE * 3; k++) m.v.push(v[t + k]!);
      return m.v.length ? m : null;
    }
    m.v = Array.from(out.data.subarray(0, out.n));
    for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) if (v[t + 7] !== 0) for (let k = 0; k < STRIDE * 3; k++) m.v.push(v[t + k]!);
    return m;
  }

  /** a building drawn as cubes, unhurt (looks the same as when it is hurt, so nothing changes at the first blow) */
  buildingMesh(kind: BuildingKind, style: number, age: number, links: number, owner: number): Mesh {
    return this.meshOf(this.shapeFor(kind, style, age, links, owner), buildingModel(kind, style, age, links), false)!;
  }
  /** just the moving bits of a building (flags, sails...), still smooth; null if it has none */
  buildingMoving(kind: BuildingKind, style: number, age: number, links: number, owner: number): Mesh | null {
    return this.meshOf(this.shapeFor(kind, style, age, links, owner), buildingModel(kind, style, age, links), true);
  }
  treeMesh(t: number): Mesh {
    return this.meshOf(this.shapeOf(`tree${t}`, () => treeModel(t), 0.09, 99), treeModel(t), false)!;
  }
  stumpMesh(): Mesh {
    return this.meshOf(this.shapeOf("stump", stumpModel, 0.06, 99), stumpModel(), false)!;
  }
  nodeMesh(kind: "food" | "gold" | "stone", v: number): Mesh {
    return this.meshOf(this.shapeOf(`node${kind}${v}`, () => nodeModel(kind, v), 0.06, 99), nodeModel(kind, v), false)!;
  }

  // ── making pieces ──

  private add(b: Partial<Bit> & { x: number; y: number; z: number; size: number; r: number; g: number; b: number }) {
    if (this.bits.length >= MAX_BITS) this.bits.splice(0, 40);
    this.bits.push({
      vx: 0, vy: 0, vz: 0, ay: rnd(0, 6.3), ax: rnd(0, 6.3), az: rnd(0, 6.3), wy: rnd(-9, 9), wx: rnd(-9, 9), wz: rnd(-9, 9),
      a: 1, age: 0, life: rnd(3.2, 5.2), still: false, ...b,
    });
  }

  /** a piece thrown from a point: away from (fromX, fromZ) and up */
  private throwBit(x: number, y: number, z: number, fromX: number, fromZ: number, size: number, c: ArrayLike<number>, speed = 1, life?: number) {
    let dx = x - fromX, dz = z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    const out = rnd(0.6, 2.4) * speed;
    this.add({
      x, y, z, size, r: c[0]!, g: c[1]!, b: c[2]!, a: c[3] ?? 1,
      vx: dx * out + rnd(-0.8, 0.8) * speed, vz: dz * out + rnd(-0.8, 0.8) * speed, vy: rnd(1.4, 4.2) * speed,
      ...(life ? { life } : {}),
    });
  }

  private shapeOf(key: string, make: () => Mesh, s: number, owner: number, sink = false): Shape {
    const k = `${key}|${owner}|${s}`;
    let sh = this.shapes.get(k);
    if (!sh) {
      sh = voxelize(make(), s, owner, { sink });
      this.shapes.set(k, sh);
    }
    return sh;
  }

  /** a spread of cubes from a shape, placed in the world: about `want` of them, a bit bigger when there are fewer */
  private shatter(sh: Shape, x: number, y: number, z: number, yaw: number, scale: number, want: number, filter?: (i: number) => boolean, power = 1) {
    const list: number[] = [];
    for (let i = 0; i < sh.n; i++) if (!filter || filter(i)) list.push(i);
    if (!list.length) return;
    const keep = Math.min(1, want / list.length);
    const grow = Math.min(2, Math.cbrt(1 / keep));
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    for (const i of list) {
      if (Math.random() > keep) continue;
      const lx = (sh.ix[i]! + 0.5) * sh.s + sh.ox, ly = (sh.iy[i]! + 0.5) * sh.s + sh.oy, lz = (sh.iz[i]! + 0.5) * sh.s + sh.oz;
      // turned the way the game turns the model (about its own middle)
      const rx = (lx * c + lz * sn) * scale, rz = (-lx * sn + lz * c) * scale;
      const j = jitter(sh.ix[i]!, sh.iy[i]!, sh.iz[i]!);
      this.throwBit(x + rx, y + ly * scale, z + rz, x, z, sh.s * scale * grow * 0.5, [sh.col[i * 4]! * j, sh.col[i * 4 + 1]! * j, sh.col[i * 4 + 2]! * j, sh.col[i * 4 + 3]!], power * rnd(0.7, 1.3));
    }
  }

  private chips(x: number, y: number, z: number, count: number, size: number, colors: ArrayLike<number>[], speed = 0.8) {
    for (let k = 0; k < count; k++) this.throwBit(x + rnd(-0.12, 0.12), y, z + rnd(-0.12, 0.12), x, z, size * rnd(0.7, 1.3), colors[(Math.random() * colors.length) | 0]!, speed, rnd(1.8, 3));
  }

  // ── watching the game ──

  private reset(sim: Sim) {
    this.sim = sim;
    this.bits.length = 0;
    this.bs.clear();
    this.us.clear();
    this.walls.clear();
    this.wallHidden.clear();
    this.wallIds.clear();
    this.nodeAmt = new Float32Array(0);
    this.nodeSeen = new Int32Array(0);
    this.wallVersion++;
  }

  update(sim: Sim, p: PlayerId, now: number, r: Reach) {
    const dt = Math.min(0.05, Math.max(0, now - this.last));
    this.last = now;
    if (this.sim !== sim || sim.clock < this.clock - 0.5) this.reset(sim);
    this.clock = sim.clock;
    this.tick++;
    const lead = sim.lead[p];
    const near = (x: number, z: number) => x > r.x0 - 4 && x < r.x1 + 4 && z > r.z0 - 4 && z < r.z1 + 4;
    this.watchBuildings(sim, p, lead, near);
    this.watchNodes(sim, p, near);
    this.watchUnits(sim, p, near);
    this.step(dt);
  }

  private watchBuildings(sim: Sim, p: PlayerId, lead: PlayerId, near: (x: number, z: number) => boolean) {
    // which tiles hold wall (or a tower, which walls run into), to know which way each piece reaches
    const solid = new Set<number>();
    for (const b of sim.buildings) {
      if (BUILDINGS[b.kind].wall) solid.add((b.ty * COLS + b.tx) * 16 + b.owner);
      else if (b.kind === "tower") for (let y = b.ty; y < b.ty + BUILDINGS.tower.h; y++) for (let x = b.tx; x < b.tx + BUILDINGS.tower.w; x++) solid.add((y * COLS + x) * 16 + b.owner);
    }
    const now = new Map<number, BSnap>();
    const hidden = new Set<number>();
    for (const b of sim.buildings) {
      if (!(b.seen & (1 << lead))) continue;
      const spec = BUILDINGS[b.kind];
      let links = 0;
      if (spec.wall) {
        const at = (dx: number, dy: number) => solid.has(((b.ty + dy) * COLS + b.tx + dx) * 16 + b.owner);
        if (at(0, -1)) links |= 1;
        if (at(1, 0)) links |= 2;
        if (at(0, 1)) links |= 4;
        if (at(-1, 0)) links |= 8;
      } else if (b.kind === "store") links = b.level ?? 0;
      const max = maxHp(sim, b.owner, b.kind);
      const old = this.bs.get(b.id);
      const snap: BSnap = { id: b.id, kind: b.kind, owner: b.owner, tx: b.tx, ty: b.ty, hp: b.hp, max, progress: b.progress, links, style: sim.style[b.owner]!, age: ageOf(sim, b.owner), hitAt: b.hitBy?.at ?? -99, by: old?.by };
      now.set(b.id, snap);
      // a building that is built and hurt is drawn as cubes that are going; every other is drawn whole
      if (b.progress >= 1 && b.kind !== "bridge" && b.kind !== "farm" && b.hp < max - 0.5 && b.hp > 0) hidden.add(b.id);
    }
    // the hurt ones: make or refresh their cubes, and let go of those just lost
    let changed = hidden.size !== this.wallHidden.size;
    for (const id of hidden) if (!this.wallHidden.has(id)) changed = true;
    let work = 0;
    for (const id of hidden) {
      const snap = now.get(id)!;
      const spec = BUILDINGS[snap.kind];
      const isWall = !!spec.wall;
      const frac = Math.min(0.995, Math.max(0, 1 - snap.hp / snap.max));
      const key = this.key(snap.kind, snap.style, snap.age, snap.links, snap.owner);
      const c = this.walls.get(id);
      if (c && c.key === key && Math.abs(c.frac - frac) < (isWall ? 0.004 : 0.01)) continue;
      // (a few at a time, so a whole town under fire does not stall a frame)
      if (c && work >= 6) continue;
      work++;
      const at = this.placeOf(snap);
      const sh = this.shapeFor(snap.kind, snap.style, snap.age, snap.links, snap.owner);
      const out = new Out();
      this.faces(sh, frac, out, at);
      // the cubes that went since last time fly off
      if (c && c.key === key && frac > c.frac && near(at.x, at.z) && canSee(sim, p, at.x, at.z)) {
        let spawned = 0;
        const cap = isWall ? 45 : 70;
        for (let i = 0; i < sh.n && spawned < cap; i++) {
          const g = this.goes(sh, i);
          if (g < c.frac || g >= frac) continue;
          spawned++;
          const j = jitter(sh.ix[i]!, sh.iy[i]!, sh.iz[i]!);
          const [x, y, z] = this.spot(sh, i, at);
          this.throwBit(x, y, z, at.x, at.z, sh.s * 0.5, [sh.col[i * 4]! * j, sh.col[i * 4 + 1]! * j, sh.col[i * 4 + 2]! * j, sh.col[i * 4 + 3]!], 1);
        }
      }
      this.walls.set(id, { key, frac, out, shape: sh, links: snap.links });
      changed = true;
    }
    // things that are gone: a wall or building razed
    for (const [id, old] of this.bs) {
      if (now.has(id)) continue;
      const spec = BUILDINGS[old.kind];
      const wc = this.walls.get(id);
      const at = this.placeOf(old);
      if (old.progress >= 1 && near(at.x, at.z) && canSee(sim, p, at.x, at.z) && old.kind !== "bridge" && old.kind !== "farm") {
        // what was left of it
        const sh = wc?.shape ?? this.shapeFor(old.kind, old.style, old.age, old.links, old.owner);
        const left = wc?.frac ?? 0;
        const want = spec.wall ? 120 : Math.min(420, 120 + spec.w * spec.h * 28);
        this.shatter(sh, at.x, at.y, at.z, at.yaw, 1, want, (i) => this.goes(sh, i) >= left, spec.wall ? 1.1 : 1.25);
      }
      if (wc) changed = true;
      this.walls.delete(id);
    }
    for (const id of [...this.walls.keys()]) if (!hidden.has(id) && now.has(id)) { this.walls.delete(id); changed = true; }
    this.bs = now;
    this.wallHidden = hidden;
    if (changed) this.rebuildWalls();
  }

  /** where a building stands: the middle of its tiles, on the lie of the land (walls on the flat), and which way it faces */
  private placeOf(b: BSnap) {
    const spec = BUILDINGS[b.kind];
    if (b.by === undefined) b.by = spec.wall || spec.bridge ? 0 : this.groundOf(b.tx, b.ty, spec.w, spec.h);
    return { x: b.tx + spec.w / 2, y: b.by, z: b.ty + spec.h / 2, yaw: spec.wall || spec.bridge ? 0 : topHalf(b.owner) ? Math.PI : 0 };
  }

  private rebuildWalls() {
    const out = this.wallOut;
    out.n = 0;
    for (const id of this.wallHidden) {
      const c = this.walls.get(id);
      if (c) {
        out.ensure(c.out.n);
        out.data.set(c.out.data.subarray(0, c.out.n), out.n);
        out.n += c.out.n;
      }
    }
    this.wallVersion++;
  }

  private groundOf(tx: number, ty: number, w: number, h: number) {
    let sum = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum += reliefAt(tx + x + 0.5, ty + y + 0.5);
    return Math.max(0, sum / (w * h));
  }

  private watchNodes(sim: Sim, p: PlayerId, near: (x: number, z: number) => boolean) {
    const cells = COLS * ROWS;
    if (this.nodeAmt.length < cells) {
      this.nodeAmt = new Float32Array(cells);
      this.nodeSeen = new Int32Array(cells);
    }
    const explored = sim.explored[p];
    for (const n of sim.nodes) {
      if (n.farm || n.sea || n.meat || !near(n.x + 0.5, n.y + 0.5) || !explored[n.y * COLS + n.x]) continue;
      const c = n.y * COLS + n.x;
      const prev = this.nodeAmt[c]!;
      const was = this.nodeSeen[c] === this.tick - 1;
      this.nodeAmt[c] = n.amount;
      this.nodeSeen[c] = this.tick;
      if (!was || n.amount >= prev - 0.01 || prev <= 0) continue;
      if (!canSee(sim, p, n.x + 0.5, n.y + 0.5)) continue;
      const x = n.x + 0.5 + (hash(n.x, n.y, 3) - 0.5) * 0.3;
      const z = n.y + 0.5 + (hash(n.x, n.y, 4) - 0.5) * 0.3;
      const y = heightAt(x, z);
      const yaw = hash(n.x, n.y, 2) * 6.3;
      const h1 = hash(n.x, n.y, 1);
      if (n.kind === "wood") {
        const t = h1 < 0.42 ? 0 : h1 < 0.72 ? 1 : h1 < 0.86 ? 2 : 3;
        const sh = this.shapeOf(`tree${t}`, () => treeModel(t), 0.09, 99);
        if (n.amount <= 0) this.shatter(sh, x, y, z, yaw, 1, 150, undefined, 1.1);
        else {
          // chips off the trunk, and a leaf or two
          this.chips(x, y + rnd(0.15, 0.4), z, 3, 0.04, PALETTES.trunk!);
          if (Math.random() < 0.6) this.chips(x, y + rnd(0.5, 0.9), z, 2, 0.045, PALETTES.wood!.slice(3));
        }
      } else {
        const kind = n.kind as "food" | "gold" | "stone";
        const v = (h1 * 3) | 0;
        const sh = this.shapeOf(`node${kind}${v}`, () => nodeModel(kind, v), 0.06, 99);
        if (n.amount <= 0) this.shatter(sh, n.x + 0.5, y, n.y + 0.5, yaw, 1, 70, undefined, 1);
        else this.chips(n.x + 0.5, y + 0.15, n.y + 0.5, 3, 0.04, PALETTES[kind === "food" ? "food" : kind]!);
      }
    }
  }

  private watchUnits(sim: Sim, p: PlayerId, near: (x: number, z: number) => boolean) {
    const now = new Map<number, USnap>();
    for (const u of sim.units) {
      const old = this.us.get(u.id);
      const snap: USnap = { id: u.id, kind: u.kind, owner: u.owner, x: u.x, y: u.y, hp: u.hp, hitAt: u.hitBy?.at ?? -99, done: old?.done ?? false };
      if (u.hp <= 0 && !snap.done) {
        snap.done = true;
        this.unitBurst(sim, p, snap, near);
      }
      now.set(u.id, snap);
    }
    for (const [id, old] of this.us) {
      if (now.has(id) || old.done) continue;
      // gone from the list: fallen, if it was badly hurt and recently (not just gone into a boat or a building)
      const max = UNITS[old.kind].hp;
      if (old.hp <= max * 0.7 && this.clock - old.hitAt < 3) this.unitBurst(sim, p, old, near);
    }
    this.us = now;
  }

  private unitBurst(sim: Sim, p: PlayerId, u: USnap, near: (x: number, z: number) => boolean) {
    if (!near(u.x, u.y) || !canSee(sim, p, u.x, u.y)) return;
    const spec = UNITS[u.kind];
    const team = TEAMS[u.owner] ?? NOBODY_TEAM;
    if (spec.naval || u.kind === "ram") {
      const y = spec.naval ? WATER_Y : heightAt(u.x, u.y);
      const pal = PALETTES.boat!;
      const big = spec.naval ? 1.5 : 1.1;
      for (let k = 0; k < 40; k++) {
        const c = k % 7 === 0 ? [...team[0], 1] : pal[(Math.random() * pal.length) | 0]!;
        this.throwBit(u.x + rnd(-0.4, 0.4) * big, y + rnd(0.1, 0.5), u.y + rnd(-0.3, 0.3) * big, u.x, u.y, rnd(0.04, 0.09) * big, c, 0.9);
      }
      return;
    }
    const y = heightAt(u.x, u.y);
    const skin = SKIN[u.id % 3]!;
    const cloth = team[0];
    const dark = rgb("#5a4232");
    const mount = u.kind === "rider" ? 1.25 : 1;
    const parts: [number, number, number, number, readonly number[]][] = [
      [0, 0.58, 0, 0.12, skin],
      [-0.05, 0.43, 0, 0.1, cloth], [0.05, 0.43, 0, 0.1, cloth], [-0.05, 0.33, 0, 0.1, cloth], [0.05, 0.33, 0, 0.1, cloth],
      [-0.14, 0.43, 0, 0.07, skin], [0.14, 0.43, 0, 0.07, skin],
      [-0.045, 0.2, 0, 0.09, dark], [0.045, 0.2, 0, 0.09, dark], [-0.045, 0.1, 0, 0.09, dark], [0.045, 0.1, 0, 0.09, dark],
    ];
    for (const [px, py, pz, size, c] of parts) this.throwBit(u.x + px * 1.3, y + py * 1.3 * mount, u.y + pz, u.x, u.y, size * 0.62 * 1.3, [c[0]! * rnd(0.92, 1.08), c[1]! * rnd(0.92, 1.08), c[2]! * rnd(0.92, 1.08), 1], 0.8);
    // a little steel or wood from what they carried
    if (u.kind !== "villager") for (let k = 0; k < 3; k++) this.throwBit(u.x, y + 0.3, u.y, u.x, u.y, 0.04, [0.7, 0.72, 0.76, 1], 1);
  }

  // ── flying about ──

  private step(dt: number) {
    if (dt <= 0) return;
    const bits = this.bits;
    let w = 0;
    for (let i = 0; i < bits.length; i++) {
      const b = bits[i]!;
      b.age += dt;
      if (b.age >= b.life) continue;
      if (!b.still) {
        b.vy -= GRAVITY * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.ay += b.wy * dt; b.ax += b.wx * dt; b.az += b.wz * dt;
        let ground = heightAt(b.x, b.z);
        const wet = ground < WATER_Y;
        if (wet) ground = WATER_Y - 0.04;
        const low = ground + b.size * 0.7;
        if (b.y < low) {
          b.y = low;
          if (wet) {
            // into the water: it sinks and is gone
            b.vx *= 0.2; b.vz *= 0.2; b.vy = -0.4; b.life = Math.min(b.life, b.age + 0.5);
          } else if (Math.abs(b.vy) < 1.2) {
            b.still = true; b.vx = b.vy = b.vz = 0;
            b.wy = b.wx = b.wz = 0;
          } else {
            b.vy = -b.vy * 0.4; b.vx *= 0.65; b.vz *= 0.65;
            b.wy *= 0.6; b.wx *= 0.6; b.wz *= 0.6;
          }
        }
      }
      bits[w++] = b;
    }
    bits.length = w;
  }

  /** the cubes in flight, ready to draw (call after update) */
  flyingGeometry() {
    const out = this.dust;
    out.n = 0;
    for (const b of this.bits) {
      const left = b.life - b.age;
      const k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      if (k <= 0.02) continue;
      cube(out, b.x, b.y, b.z, b.size * k, b.ay, b.ax, b.az, b.r, b.g, b.b, b.a);
    }
    return { data: out.data, floats: out.n, verts: out.verts };
  }

  /** the cubes of the hurt walls */
  wallGeometry() {
    return { data: this.wallOut.data, floats: this.wallOut.n, verts: this.wallOut.verts };
  }
}
