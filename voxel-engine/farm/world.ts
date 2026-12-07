/**
 * One voxel world. Everything (the ground, the house, the trees, the truck, the crops and every piece the
 * player places) is the same thing: an engine `Box` of whole cells on ONE world grid whose cell size `u` is
 * the minimum piece size (the "floor"). The world is cut into 4 m chunks; each chunk is an engine `Model`
 * (made with `fromCells`), meshed with `faces`. Breaking and placing are the same operation on that grid:
 * `carve` the region out of the chunk's boxes, then (for placing) push one new box.
 */
import { voxelize, fromCells, carve, faces, encode, Out, Debris, type Model, type Placement } from "../voxelcore";
import { STEPS, HALF, WATER_Y, SWAY, heightAt, groundColor, inPond, farmKinds, type Kind, type Part } from "./farm-scene";
import { shellOf, prepare, Breakable, Chunks, place, toLocal, type Shell } from "../shellcore";

export const FLOORS = [0.1, 0.2, 0.4];
export const CHUNK = 4;
const YMIN = -0.8, YMAX = 10.4, HEAD = 3; // empty cells kept above the tallest thing in a chunk
const HERE: Placement = { x: 0, y: 0, z: 0, yaw: 0 };
export const W0 = [-HALF, YMIN, -HALF] as const;

export const PALETTE: { name: string; rgb: [number, number, number] }[] = [
  { name: "Wood", rgb: [0.61, 0.44, 0.27] },
  { name: "Brick", rgb: [0.63, 0.27, 0.18] },
  { name: "Stone", rgb: [0.55, 0.53, 0.5] },
  { name: "Hay", rgb: [0.85, 0.71, 0.3] },
  { name: "Leaves", rgb: [0.31, 0.56, 0.23] },
  { name: "White", rgb: [0.95, 0.93, 0.88] },
  { name: "Glass", rgb: [0.55, 0.75, 0.88] },
];

export type Chunk = { ci: number; ck: number; m: Model; occ: Uint8Array; mesh: Float32Array };
/**
 * A smooth thing (truck, hay bales): drawn from its own triangles, broken like voxels. Its cells are in the
 * world grid as occupancy 3 (solid to walk into and aim at, but not meshed); a break that reaches it cuts its
 * shell with the same region, and the cells whose middle is cut become empty.
 */
export type Thing = { brk: Breakable; at: Placement; cells: number[]; lo: number[]; hi: number[]; mesh: number[] };
/** world cells, end-exclusive: [I0, J0, K0, I1, J1, K1] */
export type Region = [number, number, number, number, number, number];
/** the cell a ray hit, the empty cell in front of it, and which face (axis, outward sign) */
export type Hit = { cell: [number, number, number]; prev: [number, number, number]; axis: number; sign: number };
type Edit = { op: "place" | "break"; box: number[]; rgb?: [number, number, number] };

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

function transform(tris: number[], at: Placement) {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw), sc = at.scale ?? 1, o = tris.slice();
  for (let i = 0; i < o.length; i += 6) {
    const lx = tris[i]! * sc, ly = tris[i + 1]! * sc, lz = tris[i + 2]! * sc;
    o[i] = at.x + lx * c + lz * s; o[i + 1] = at.y + ly; o[i + 2] = at.z - lx * s + lz * c;
  }
  return o;
}

export class World {
  readonly CN: number; readonly NY: number; readonly nc: number;
  chunks: Chunk[] = [];
  debris = new Debris((x, z) => heightAt(x, z));
  /** smooth things, and the chunks of them in flight */
  things: Thing[] = [];
  flying = new Chunks((x, z) => heightAt(x, z), WATER_Y);
  /** the smooth things' surface changed since the renderer last looked */
  smoothDirty = true;
  /** chunks whose mesh changed since the renderer last looked */
  dirty = new Set<Chunk>();
  edits: Edit[] = [];
  buildMs = 0;
  /**
   * Coarse occupancy for ambient light (a 3D texture in the renderer): 255 where any world cell inside is
   * solid. At least 20 cm a cell, laid out x fastest, then z, then y (texture width, height, depth).
   */
  readonly aoU: number; readonly aoF: number; readonly aoDims: [number, number, number]; ao: Uint8Array;
  /** AO cells changed by edits since the renderer last looked: [x0, y0, z0, x1, y1, z1] in AO cells */
  aoDirty: number[][] = [];

  constructor(readonly u = 0.1, kinds: Kind[] = farmKinds(), edits: Edit[] = []) {
    const t0 = now();
    this.CN = Math.round(CHUNK / u); this.NY = Math.round((YMAX - YMIN) / u); this.nc = Math.round((2 * HALF) / CHUNK);
    const { CN, NY, nc } = this;

    // 1. voxelize every copy of every kind straight into world-aligned cells
    type Obj = { m: Model; f: number; soft: boolean; I0: number; J0: number; K0: number; thing?: Thing };
    const objs: Obj[] = [], shells = new Map<Part, Shell>(), NX = nc * CN;
    for (const kind of kinds) for (const part of kind.parts) for (const at of kind.at) {
      if ((part.maxFloor ?? Infinity) < u - 1e-9) continue;
      const tris = transform(part.tris, at), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < tris.length; i += 6) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, tris[i + k]!); hi[k] = Math.max(hi[k]!, tris[i + k]!); }
      const f = Math.max(1, Math.round((part.detail ?? 0) / u)), du = f * u; // coarser parts use whole blocks of world cells
      const cell = lo.map((v, k) => Math.floor((v - W0[k]!) / u + 1e-6));
      const origin = cell.map((c, k) => W0[k]! + c * u) as [number, number, number];
      const dims = [0, 1, 2].map((k) => Math.floor((hi[k]! - origin[k]!) / du) + 1) as [number, number, number];
      const m = voxelize(tris, du, { origin, dims, solid: part.solid, steps: STEPS });
      let thing: Thing | undefined;
      if (part.smooth) {
        let sh = shells.get(part);
        if (!sh) { sh = shellOf(part.tris, u); shells.set(part, sh); }
        const brk = new Breakable(sh);
        thing = { brk, at, cells: [], lo, hi, mesh: place(brk.surface(), at) };
        this.things.push(thing);
      }
      objs.push({ m, f, soft: !!part.soft, I0: cell[0]!, J0: cell[1]!, K0: cell[2]!, thing });
    }

    for (const sh of shells.values()) prepare(sh); // so the first hit on a smooth thing doesn't stall

    // 2. each chunk: ground columns, then every object that reaches into it, merged into boxes
    for (let ck = 0; ck < nc; ck++) for (let ci = 0; ci < nc; ci++) {
      const cI = ci * CN, cK = ck * CN, mine = objs.filter((o) => o.I0 < cI + CN && o.I0 + o.m.nx * o.f > cI && o.K0 < cK + CN && o.K0 + o.m.nz * o.f > cK);
      const tops = new Int32Array(CN * CN), topKey = new Int32Array(CN * CN), innerKey = new Int32Array(CN * CN);
      let top = 0;
      for (let k = 0; k < CN; k++) for (let i = 0; i < CN; i++) {
        const x = W0[0] + (cI + i + 0.5) * u, z = W0[2] + (cK + k + 0.5) * u, t = Math.max(1, Math.round((heightAt(x, z) - YMIN) / u));
        const c = groundColor(x, z);
        tops[k * CN + i] = t; topKey[k * CN + i] = encode(c[0], c[1], c[2], STEPS); innerKey[k * CN + i] = encode(c[0] * 0.82, c[1] * 0.82, c[2] * 0.82, STEPS);
        top = Math.max(top, t);
      }
      for (const o of mine) top = Math.max(top, o.J0 + o.m.ny * o.f);
      const ny = Math.min(NY, top + HEAD), col = new Int32Array(CN * ny * CN), occ = new Uint8Array(CN * ny * CN);
      for (let k = 0; k < CN; k++) for (let i = 0; i < CN; i++) {
        const t = tops[k * CN + i]!;
        for (let j = 0; j < t; j++) { const c = (j * CN + k) * CN + i; col[c] = j === t - 1 ? topKey[k * CN + i]! : innerKey[k * CN + i]!; occ[c] = 1; }
      }
      for (const o of mine) for (const b of o.m.boxes) {
        const f = o.f, x0 = Math.max(b.x0 * f + o.I0 - cI, 0), x1 = Math.min(b.x1 * f + o.I0 - cI, CN), z0 = Math.max(b.z0 * f + o.K0 - cK, 0), z1 = Math.min(b.z1 * f + o.K0 - cK, CN);
        const y0 = Math.max(b.y0 * f + o.J0, 0), y1 = Math.min(b.y1 * f + o.J0, ny);
        if (o.thing) { // smooth: cells to walk into and aim at, but nothing to mesh
          for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
            const c = (y * CN + z) * CN + x;
            if (!occ[c] || occ[c] === 2) { occ[c] = 3; o.thing.cells.push((y * NX + cK + z) * NX + cI + x); }
          }
          continue;
        }
        for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const c = (y * CN + z) * CN + x; col[c] = b.c; occ[c] = o.soft ? 2 : 1; }
      }
      const m = fromCells(col, u, [W0[0] + ci * CHUNK, YMIN, W0[2] + ck * CHUNK], [CN, ny, CN], { surface: false });
      const ch: Chunk = { ci, ck, m, occ, mesh: new Float32Array(0) };
      this.chunks.push(ch); this.remesh(ch);
    }

    // 3. edits made at another floor size, replayed on this grid
    for (const e of edits) {
      const r = this.toCells(e.box);
      if (e.op === "break") { this.apply(r, 0); this.breakThings(e.box, false); } else this.apply(r, encode(e.rgb![0], e.rgb![1], e.rgb![2], STEPS));
    }
    this.debris.bits.length = 0;

    // 4. coarse occupancy for ambient occlusion
    this.aoF = Math.max(1, Math.round(0.2 / u)); this.aoU = this.aoF * u;
    this.aoDims = [Math.ceil((nc * CN) / this.aoF), Math.ceil(NY / this.aoF), Math.ceil((nc * CN) / this.aoF)];
    const [ax, , az] = this.aoDims, f = this.aoF;
    this.ao = new Uint8Array(ax * this.aoDims[1] * az);
    for (const ch of this.chunks) for (let y = 0; y < ch.m.ny; y++) for (let z = 0; z < CN; z++) {
      const row = (y * CN + z) * CN, ay = (y / f) | 0, azi = ((ch.ck * CN + z) / f) | 0;
      for (let x = 0; x < CN; x++) if (ch.occ[row + x]) this.ao[(ay * az + azi) * ax + (((ch.ci * CN + x) / f) | 0)] = 255;
    }
    this.buildMs = now() - t0;
  }

  /** recompute the AO cells over a region of world cells (after an edit) */
  private refreshAO(r: Region) {
    if (!this.ao) return; // (edits replayed while building come before the AO grid, which then sees them)
    const f = this.aoF, [ax, ay, az] = this.aoDims;
    const lo = [Math.max(0, Math.floor(r[0] / f)), Math.max(0, Math.floor(r[1] / f)), Math.max(0, Math.floor(r[2] / f))];
    const hi = [Math.min(ax, Math.ceil(r[3] / f)), Math.min(ay, Math.ceil(r[4] / f)), Math.min(az, Math.ceil(r[5] / f))];
    for (let y = lo[1]!; y < hi[1]!; y++) for (let z = lo[2]!; z < hi[2]!; z++) for (let x = lo[0]!; x < hi[0]!; x++) {
      let any = 0;
      for (let j = 0; j < f && !any; j++) for (let k = 0; k < f && !any; k++) for (let i = 0; i < f && !any; i++) any = this.occAt(x * f + i, y * f + j, z * f + k);
      this.ao[(y * az + z) * ax + x] = any ? 255 : 0;
    }
    if (hi[0]! > lo[0]! && hi[1]! > lo[1]! && hi[2]! > lo[2]!) this.aoDirty.push([lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!]);
  }

  /** the pond's water surface: one quad per run of pond columns (7 floats/vertex, facing up) */
  waterMesh() {
    const out = new Out(), u = Math.max(this.u, 0.2), n = Math.round((2 * HALF) / u);
    for (let k = 0; k < n; k++) {
      const z0 = -HALF + k * u, z1 = z0 + u;
      for (let i = 0; i < n; i++) {
        if (!inPond(-HALF + (i + 0.5) * u, z0 + u / 2)) continue;
        let j = i; while (j < n && inPond(-HALF + (j + 0.5) * u, z0 + u / 2)) j++;
        const x0 = -HALF + i * u, x1 = -HALF + j * u;
        out.quad([x0, WATER_Y, z0, x0, WATER_Y, z1, x1, WATER_Y, z1, x1, WATER_Y, z0], 0.2, 0.6, 0.6, 1);
        i = j;
      }
    }
    return out.floats.slice();
  }

  private remesh(ch: Chunk) {
    const out = new Out(); faces(ch.m, ch.m.boxes, out, HERE, 1, STEPS); ch.mesh = out.floats.slice();
    markSway(ch.mesh);
    this.dirty.add(ch);
  }
  chunkAt(I: number, K: number) {
    const ci = Math.floor(I / this.CN), ck = Math.floor(K / this.CN);
    return ci < 0 || ck < 0 || ci >= this.nc || ck >= this.nc ? null : this.chunks[ck * this.nc + ci]!;
  }
  /** 0 empty, 1 solid, 2 soft (crops: you walk through them but can still cut them) */
  occAt(I: number, J: number, K: number) {
    if (J < 0) return 1;
    const ch = this.chunkAt(I, K);
    if (!ch || J >= ch.m.ny) return 0;
    return ch.occ[(J * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN)]!;
  }
  cell(x: number, y: number, z: number): [number, number, number] {
    return [Math.floor((x - W0[0]) / this.u), Math.floor((y - W0[1]) / this.u), Math.floor((z - W0[2]) / this.u)];
  }
  solid(x: number, y: number, z: number) { const [I, J, K] = this.cell(x, y, z), o = this.occAt(I, J, K); return o === 1 || o === 3; }
  /** a region in metres [x0,y0,z0,x1,y1,z1] */
  toMetres(r: Region) { return r.map((v, i) => W0[i % 3]! + v * this.u); }
  private toCells(b: number[]): Region {
    const lo = [0, 1, 2].map((k) => Math.round((b[k]! - W0[k]!) / this.u));
    const hi = [0, 1, 2].map((k) => Math.max(lo[k]! + 1, Math.round((b[k + 3]! - W0[k]!) / this.u)));
    return [lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!];
  }

  /** exact grid walk (Amanatides–Woo) from the eye; crops count as hits so they can be cut */
  raycast(o: number[], d: number[], max = 7): Hit | null {
    const c = this.cell(o[0]!, o[1]!, o[2]!), step = d.map((v) => (v > 0 ? 1 : -1));
    const tMax = [0, 1, 2].map((k) => (d[k] === 0 ? Infinity : (W0[k]! + (c[k]! + (d[k]! > 0 ? 1 : 0)) * this.u - o[k]!) / d[k]!));
    const tDelta = d.map((v) => (v === 0 ? Infinity : this.u / Math.abs(v)));
    for (let n = 0; n < 4000; n++) {
      const a = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
      if (tMax[a]! > max) return null;
      c[a]! += step[a]!; tMax[a]! += tDelta[a]!;
      if (this.occAt(c[0]!, c[1]!, c[2]!)) {
        const prev = c.slice() as [number, number, number]; prev[a]! -= step[a]!;
        return { cell: c, prev, axis: a, sign: -step[a]! };
      }
    }
    return null;
  }

  /**
   * The region a place or break covers. `base` is the empty cell in front of the face (place) or the hit cell
   * (break). Across the face it spans from base to `aim` (snapped cells); along the face normal it is `depth`
   * cells deep, outward for place, inward for break. With no aim, place is one cell and break is a small cube.
   */
  region(kind: "place" | "break", hit: Hit, depth: number, aim: [number, number, number] | null): Region {
    const a = hit.axis, base = kind === "place" ? hit.prev : hit.cell, dir = kind === "place" ? hit.sign : -hit.sign;
    const lo = [0, 0, 0], hi = [0, 0, 0];
    if (!aim && kind === "break") { // tap: a cube about 30 cm across (at least one cell)
      const n = Math.max(1, Math.round(0.3 / this.u)), h = n >> 1;
      for (let k = 0; k < 3; k++) { lo[k] = base[k]! - h; hi[k] = lo[k]! + n; }
      return [lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!];
    }
    const other = aim ?? base;
    for (let k = 0; k < 3; k++) {
      if (k === a) { lo[k] = dir > 0 ? base[k]! : base[k]! - depth + 1; hi[k] = lo[k]! + depth; }
      else { lo[k] = Math.min(base[k]!, other[k]!); hi[k] = Math.max(base[k]!, other[k]!) + 1; }
    }
    return [lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!];
  }
  /** where the look ray crosses the layer of `base`, as a snapped cell (null when looking away from it) */
  aim(kind: "place" | "break", hit: Hit, o: number[], d: number[]): [number, number, number] | null {
    const a = hit.axis, base = kind === "place" ? hit.prev : hit.cell;
    if (Math.abs(d[a]!) < 1e-4) return null;
    const t = (W0[a]! + (base[a]! + 0.5) * this.u - o[a]!) / d[a]!;
    if (!(t > 0) || t > 40) return null;
    const c = this.cell(o[0]! + d[0]! * t, o[1]! + d[1]! * t, o[2]! + d[2]! * t), lim = Math.round(8 / this.u);
    for (let k = 0; k < 3; k++) c[k] = k === a ? base[k]! : Math.max(base[k]! - lim, Math.min(base[k]! + lim, c[k]!));
    return c;
  }

  breakRegion(r: Region) {
    this.edits.push({ op: "break", box: this.toMetres(r) });
    this.apply(r, 0); this.refreshAO(r);
    this.breakThings(this.toMetres(r), true);
  }

  /**
   * Cut a box (metres) out of every smooth thing it reaches: the shell loses the grid-sized pieces whose middle
   * is inside (they fly when `fly`), anything left hanging falls, and the cells whose middle is cut empty.
   */
  private breakThings(b: number[], fly: boolean) {
    const NX = this.nc * this.CN, u = this.u;
    for (const t of this.things) {
      if (b[0]! > t.hi[0]! || b[3]! < t.lo[0]! || b[1]! > t.hi[1]! || b[4]! < t.lo[1]! || b[2]! > t.hi[2]! || b[5]! < t.lo[2]!) continue;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let n = 0; n < 8; n++) {
        const p = toLocal(t.at, n & 1 ? b[3]! : b[0]!, n & 2 ? b[4]! : b[1]!, n & 4 ? b[5]! : b[2]!);
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[k]!); hi[k] = Math.max(hi[k]!, p[k]!); }
      }
      const c = Math.cos(t.at.yaw), sn = Math.sin(t.at.yaw), sc = t.at.scale ?? 1;
      const inside = (x: number, y: number, z: number) => {
        const wx = t.at.x + (x * c + z * sn) * sc, wy = t.at.y + y * sc, wz = t.at.z + (-x * sn + z * c) * sc;
        return wx >= b[0]! && wx < b[3]! && wy >= b[1]! && wy < b[4]! && wz >= b[2]! && wz < b[5]!;
      };
      const blows = t.brk.blows, gone = t.brk.blowIn(lo, hi, inside);
      if (t.brk.blows === blows) continue;
      const falling = t.brk.collapse();
      if (fly) { this.flying.throwPieces(gone, t.at, 30, 0.8, undefined, true); this.flying.throwPieces(falling, t.at, 40, 0.25); }
      t.mesh = place(t.brk.surface(), t.at); this.smoothDirty = true;
      // the cells whose middle is cut are empty now
      const r: Region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let n = 0; n < t.cells.length; n++) {
        const q = t.cells[n]!;
        if (q < 0) continue;
        const I = q % NX, K = Math.floor(q / NX) % NX, J = Math.floor(q / (NX * NX));
        const l = toLocal(t.at, W0[0] + (I + 0.5) * u, W0[1] + (J + 0.5) * u, W0[2] + (K + 0.5) * u);
        if (t.brk.pieces.length && t.brk.holds(l[0], l[1], l[2])) continue; // (nothing left: every cell goes)
        const ch = this.chunkAt(I, K)!, ci = (J * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN);
        if (ch.occ[ci] === 3) ch.occ[ci] = 0;
        t.cells[n] = -1;
        r[0] = Math.min(r[0], I); r[1] = Math.min(r[1], J); r[2] = Math.min(r[2], K); r[3] = Math.max(r[3], I + 1); r[4] = Math.max(r[4], J + 1); r[5] = Math.max(r[5], K + 1);
      }
      if (r[3] > r[0]) this.refreshAO(r);
    }
  }

  /** every smooth thing's surface in the world (alpha 1.25 marks it smooth for the shader) */
  smoothMesh() {
    let n = 0;
    for (const t of this.things) n += t.mesh.length;
    const f = new Float32Array(n);
    let o = 0;
    for (const t of this.things) { f.set(t.mesh, o); o += t.mesh.length; }
    for (let i = 6; i < f.length; i += 7) f[i] = 1.25;
    return f;
  }
  /** false when the region would trap the player */
  placeRegion(r: Region, rgb: [number, number, number], body?: { x: number; y: number; z: number; r: number; h: number }) {
    const b = this.toMetres(r);
    if (body && body.x + body.r > b[0]! && body.x - body.r < b[3]! && body.z + body.r > b[2]! && body.z - body.r < b[5]! && body.y + body.h > b[1]! && body.y < b[4]!) return false;
    this.edits.push({ op: "place", box: b, rgb });
    this.apply(r, encode(rgb[0], rgb[1], rgb[2], STEPS)); this.refreshAO(r);
    return true;
  }

  /** the one edit: carve the region out of every chunk it touches, then (key > 0) fill it with one box */
  private apply(r: Region, key: number) {
    const { CN } = this;
    for (let ck = Math.max(0, Math.floor(r[2] / CN)); ck <= Math.min(this.nc - 1, Math.floor((r[5] - 1) / CN)); ck++)
      for (let ci = Math.max(0, Math.floor(r[0] / CN)); ci <= Math.min(this.nc - 1, Math.floor((r[3] - 1) / CN)); ci++) {
        const ch = this.chunks[ck * this.nc + ci]!;
        const x0 = Math.max(0, r[0] - ci * CN), x1 = Math.min(CN, r[3] - ci * CN), z0 = Math.max(0, r[2] - ck * CN), z1 = Math.min(CN, r[5] - ck * CN);
        const y0 = Math.max(key ? 0 : 1, r[1]); // never dig out the bottom layer of the world
        let y1 = Math.min(this.NY, r[4]);
        if (key) this.grow(ch, y1); else y1 = Math.min(y1, ch.m.ny);
        if (x0 >= x1 || y0 >= y1 || z0 >= z1) continue;
        const gone = carve(ch.m.boxes, x0, y0, z0, x1, y1, z1);
        if (key) ch.m.boxes.push({ x0, y0, z0, x1, y1, z1, c: key });
        for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
          const row = (y * CN + z) * CN;
          if (key) ch.occ.fill(1, row + x0, row + x1);
          else for (let x = x0; x < x1; x++) if (ch.occ[row + x] !== 3) ch.occ[row + x] = 0; // smooth things clear their own cells
        }
        if (!key && gone.length) this.debris.throwBoxes(ch.m, gone, HERE, 12, 0.8, STEPS);
        if (key || gone.length) this.remesh(ch);
      }
  }
  /** make room above a chunk's current top (cells are stored y-major, so the old layers copy straight over) */
  private grow(ch: Chunk, y1: number) {
    const need = Math.min(this.NY, y1 + HEAD);
    if (need <= ch.m.ny) return;
    const occ = new Uint8Array(this.CN * need * this.CN); occ.set(ch.occ); ch.occ = occ; ch.m.ny = need;
  }

  stats() {
    let boxes = 0, tris = 0, cells = 0;
    for (const ch of this.chunks) { boxes += ch.m.boxes.length; tris += ch.mesh.length / 21; cells += ch.occ.length; }
    for (const t of this.things) tris += t.mesh.length / 21;
    return { chunks: this.chunks.length, boxes, tris, cellsMB: cells / 1e6, floorCm: Math.round(this.u * 100), buildMs: Math.round(this.buildMs) };
  }
}

/** a region as a ghost box (7 floats/vertex, outward CCW), slightly inflated so it doesn't z-fight */
export function ghostMesh(b: number[], rgb: [number, number, number], alpha: number) {
  const out = new Out(), e = 0.004, x0 = b[0]! - e, y0 = b[1]! - e, z0 = b[2]! - e, x1 = b[3]! + e, y1 = b[4]! + e, z1 = b[5]! + e;
  const q = (...p: number[]) => out.quad(p, rgb[0], rgb[1], rgb[2], alpha);
  q(x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1); q(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0);
  q(x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0); q(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1);
  q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1); q(x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0);
  return out.floats.slice();
}

/** colour keys of the things that move in the wind: 1 stalks (bend from the ground), 2 leaves (drift) */
const swayKind = new Map<number, number>();
for (const c of SWAY.stalk()) swayKind.set(encode(c[0], c[1], c[2], STEPS), 1);
for (const c of SWAY.leaf()) swayKind.set(encode(c[0], c[1], c[2], STEPS), 2);
/**
 * Marks swaying vertices in a mesh through their alpha, which the opaque pass does not otherwise need:
 * 2 + h for a stalk and 20 + h for a leaf, h being the height above the ground in metres. The vertex
 * shader bends them; collision, picking and shadows keep using the cells where they stand.
 */
function markSway(f: Float32Array) {
  for (let i = 0; i < f.length; i += 7) {
    const k = swayKind.get(encode(f[i + 3]!, f[i + 4]!, f[i + 5]!, STEPS));
    if (!k) continue;
    const h = Math.min(15, Math.max(0, f[i + 1]! - heightAt(f[i]!, f[i + 2]!)));
    f[i + 6] = (k === 1 ? 2 : 20) + h;
  }
}

