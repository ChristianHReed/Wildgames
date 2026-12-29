/**
 * One voxel world. Everything (the ground, the house, the trees, the truck, the crops and every piece the
 * player places) is the same thing: an engine `Box` of whole cells on ONE world grid whose cell size `u` is
 * the minimum piece size (the "floor"). The world is cut into 4 m chunks; each chunk is an engine `Model`
 * (made with `fromCells`), meshed with `faces`. Breaking and placing are the same operation on that grid:
 * `carve` the region out of the chunk's boxes, then (for placing) push one new box.
 */
import { voxelize, voxelizing, fromCells, carve, faces, encode, decode, Out, Debris, shapeAt, shapeCodes, shapeFaces, smoothGround, smoothWeights, cornerOf, CUBE_CODE, LEVELS, type Model, type Placement, type ShapeRules } from "../voxelcore";
import { STEPS, farmScene, type Kind, type Part } from "./farm-scene";
import type { Scene } from "./scene";
import { Water } from "./water";
import { shellOf, prepare, split, Breakable, Chunks, place, toLocal, type Piece, type Shell, type Faces } from "../shellcore";
import { Field } from "./stalks";
import { Timber } from "./timber";
import { cutting, type Grass } from "./grass";
import { Year } from "./year";
import { coarseMesh, sheet, meanArea, stalkLines, SWAYS } from "./lod";
import { leafTris, SWING_S, type Door, type DoorSpec, type Light, type Seat } from "./fittings";
/** each crop's stalks as lines, for drawing it far away (made once a crop part, when first needed) */
const cropLines = new WeakMap<Part, Float32Array>();

export const FLOORS = [0.1, 0.2, 0.4];
export const CHUNK = 4;
const NEAR = 64; // (a streamed world) loaded chunks are found in a wrapping table this many across
const DIG = 2; // (a streamed world) metres of ground kept under a chunk's lowest top
const HEAD = 3; // empty cells kept above the tallest thing in a chunk
const HERE: Placement = { x: 0, y: 0, z: 0, yaw: 0 };
/** the scene the next World is built from (see scene.ts); the farm unless another is picked */
let SCENE: Scene = farmScene;
export const useScene = (s: Scene) => { SCENE = s; };
export const scene = () => SCENE;
const heightAt = (x: number, z: number) => SCENE.heightAt(x, z);
/** the world's low corner (x and z follow the scene's size, y its bottom; set when a World is built) */
export const W0: [number, number, number] = [-SCENE.half, SCENE.ymin, -SCENE.half];

export const PALETTE: { name: string; rgb: [number, number, number] }[] = [
  { name: "Wood", rgb: [0.61, 0.44, 0.27] },
  { name: "Brick", rgb: [0.63, 0.27, 0.18] },
  { name: "Stone", rgb: [0.55, 0.53, 0.5] },
  { name: "Hay", rgb: [0.85, 0.71, 0.3] },
  { name: "Leaves", rgb: [0.31, 0.56, 0.23] },
  { name: "White", rgb: [0.95, 0.93, 0.88] },
  { name: "Glass", rgb: [0.55, 0.75, 0.88] },
];

/**
 * A 4 m chunk: its grid voxels (ground and placed pieces) meshed into `vox`, plus the smooth things that stand
 * in it; `mesh` is both, drawn and culled together (`box` covers the things that reach out of the chunk).
 */
export type Chunk = { ci: number; ck: number; m: Model; occ: Uint8Array; vox: Float32Array; things: Thing[]; box: number[];
  /** each column's natural ground height in cells (the scene's, before any edit): only cubes below it are shaped
   * into slopes, so placed blocks stay square */
  top0: Uint16Array;
  /** the world cell row its cells start at (0, but in a streamed world (Scene.stream) a little under its own ground:
   * whatever is lower is solid ground that is never looked at, so a mountain costs no more than a meadow) */
  J0: number;
  /** `vox` is behind its cells: meshed when it is next drawn at full detail (a streamed world's far chunks never are) */
  stale?: boolean;
  /** smooth things whose cells are not in `occ` yet (see World.ensure) */
  pending: Obj[] | null };
/**
 * One copy of a part, to be voxelized into the world grid: `m` once made (`make`), dropped again once every
 * chunk it reaches (`left` of them still to go) has its cells.
 */
type Obj = { m: Model | null; /** its cells; with `ms`, working on them for about that long (null: not done yet) */ make: { (): Model; (ms: number): Model | null }; dims: [number, number, number]; left: number; f: number; soft: boolean; leaf?: boolean; smooth: boolean; I0: number; J0: number; K0: number };
/**
 * A smooth thing (the house, trees, crops, fences, truck, bales): drawn from its own triangles, broken like voxels.
 * Its cells are in the world grid as occupancy 3 (solid) or 4 (walk-through), to walk into and aim at, but they
 * are not meshed. A break that reaches it cuts its shell with the same region; the cells it owned whose middle
 * was cut become empty.
 */
export type Thing = { brk: Breakable;
  /** a crop of single stalks (its part), cut stalk by stalk instead of by the shell; `field` holds the stalks once one is cut */
  crop?: Part; field?: Field; at: Placement; lo: number[]; hi: number[];
  /** its triangles in the world, kept only once it has been hit (an untouched thing is placed afresh when drawn) */
  mesh: Float32Array | null; home: Chunk | null; kind: string;
  /** triangles while whole */
  tris: number;
  /** the mean area of its triangles, for drawing it far away (see lod.ts); cleared when it changes */
  area?: number;
  /** a crop that was mown, and when (the clock `regrow` is called with; NaN: since it was last called) */
  mown?: number;
  /** afloat (a boat on the water): it rocks gently on the swell (the vertex shader) while whole */
  bob?: boolean;
  /** not there now: the ground it stood on was reshaped (Scene.standAt) */
  gone?: boolean };
/** a copy of a kind on ground that can be reshaped: where its scene put it, where it stands now (null: gone) */
type Stand = { kind: string; parts: Part[]; from: Placement; at: Placement | null; things: Thing[];
  /** the parts its things are drawn from, and the lamps and seats it brought */
  drawn: Part[]; fits: { lights: Light[]; seats: Seat[] } };
/** made of real pieces, and fixed where it stands (not a tree or a rock, not a crop, not a boat) */
const isBuilt = (t: Thing) => !t.gone && !t.crop && !t.bob && !!t.brk?.shell.vol;
/** do a thing's bounds come within `m` of the box lo..hi? */
const overlaps = (t: Thing, lo: readonly number[], hi: readonly number[], m: number) => t.lo[0]! <= hi[0]! + m && t.hi[0]! >= lo[0]! - m && t.lo[1]! <= hi[1]! + m && t.hi[1]! >= lo[1]! - m && t.lo[2]! <= hi[2]! + m && t.hi[2]! >= lo[2]! - m;
/** what a tool cuts: trees (the axe), crops and flowers (the scythe) */
export type Cuts = "tree" | "crop";
export const cutsOf = (kind: string): Cuts | null =>
  /^(spruce|oak|birch|pine|cypress|olive|tree-)/.test(kind) ? "tree" : /^(wheat|meadow)/.test(kind) ? "crop" : null;
/** world cells, end-exclusive: [I0, J0, K0, I1, J1, K1] */
export type Region = [number, number, number, number, number, number];
/** the cell a ray hit, the empty cell in front of it, and which face (axis, outward sign) */
export type Hit = { cell: [number, number, number]; prev: [number, number, number]; axis: number; sign: number;
  /** how far along the ray it entered the cell (raycast) */
  t?: number };
/** one tile of a streamed world: what stands in it (made ready before any chunk it may reach is built) and how far it is built */
type Tile = { tx: number; tz: number; objs: Obj[]; things: Map<number, Thing[]>; fits: [Part, Placement][]; next: number; done: boolean; chunks: Chunk[]; doors: Door[]; lights: Light[]; seats: Seat[] };
type Edit = { op: "place" | "break" | "cut"; box: number[]; rgb?: [number, number, number]; cuts?: Cuts; arc?: [number, number, number]; reach?: number; slab?: number[] };

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
/** a scene's inner ground colours (Scene.innerOf) as colour keys, worked out once a list */
const bandCache = new WeakMap<readonly (readonly number[])[], number[]>();
const bandKeys = (l: readonly (readonly number[])[]) => { let k = bandCache.get(l); if (!k) bandCache.set(l, (k = l.map((c) => encode(c[0]!, c[1]!, c[2]!, STEPS)))); return k; };

function transform(tris: number[], at: Placement) {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw), sc = at.scale ?? 1, o = tris.slice();
  for (let i = 0; i < o.length; i += 6) {
    const lx = tris[i]! * sc, ly = tris[i + 1]! * sc, lz = tris[i + 2]! * sc;
    o[i] = at.x + lx * c + lz * s; o[i + 1] = at.y + ly; o[i + 2] = at.z - lx * s + lz * c;
  }
  return o;
}

/** how tall (m) a thing is that is never drawn as coarse voxels */
const GIANT = 45;
export class World {
  readonly CN: number; readonly NY: number;
  /** chunks along x and along z (the same unless the scene has a `window`) */
  readonly nc: number; readonly ncz: number;
  chunks: Chunk[] = [];
  debris = new Debris((x, z) => heightAt(x, z));
  /** smooth things, and the chunks of them in flight */
  things: Thing[] = [];
  flying = new Chunks((x, z) => heightAt(x, z), SCENE.waterY);
  /** trees that fell whole, falling or lying (Scene.topples) */
  timber = new Timber({
    ground: (x, z) => Math.max(heightAt(x, z), SCENE.waterY - 0.1), flying: this.flying, leaf: (r, g, b) => swayExact.has(exact(r, g, b)),
    fill: (x, y, z) => {
      if (this.bodies().some((b) => Math.hypot(b.x - x, b.z - z) < 0.6 && Math.abs(b.y + 0.9 - y) < 1.4)) return null;
      const [I, J, K] = this.cell(x, y, z), ch = this.chunkAt(I, K); if (!ch || J < ch.J0) return null;
      if (ch.pending) this.ensure(ch); this.grow(ch, J - ch.J0 + 1);
      const i = ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN); const was = ch.occ[i]!; if (was && was < 4) return null;
      ch.occ[i] = 3; return { ch, i, was };
    },
    changed: (lo, hi) => { const a = this.cell(lo[0]!, lo[1]!, lo[2]!), b = this.cell(hi[0]!, hi[1]!, hi[2]!); this.refreshAO([a[0], Math.max(0, a[1]), a[2], b[0] + 1, b[1] + 1, b[2] + 1]); },
    inWay: (x, z, x1, z1) => {
      let n = 0; const dx = x1 - x, dz = z1 - z, l2 = dx * dx + dz * dz;
      for (const t of this.things) {
        if (t.gone || t.crop || t.lo[0]! > Math.max(x, x1) + 1 || t.hi[0]! < Math.min(x, x1) - 1 || t.lo[2]! > Math.max(z, z1) + 1 || t.hi[2]! < Math.min(z, z1) - 1 || this.stumps.has(t)) continue;
        const near = (px: number, pz: number) => { const k = Math.max(0, Math.min(1, ((px - x) * dx + (pz - z) * dz) / l2)); return Math.hypot(px - x - dx * k, pz - z - dz * k); };
        if (cutsOf(t.kind) === "tree") { if (near(t.at.x, t.at.z) < 0.9) n++; }
        else if (near((t.lo[0]! + t.hi[0]!) / 2, (t.lo[2]! + t.hi[2]!) / 2) < 0.8 + Math.max(t.hi[0]! - t.lo[0]!, t.hi[2]! - t.lo[2]!) / 2) n += 3; // (a house, a fence)
      }
      return n;
    },
  });
  /** who is about, so that nobody is shut inside a trunk that comes to lie on them (the viewer sets it) */
  bodies: () => readonly { x: number; y: number; z: number }[] = () => [];
  /** which way a tree cut through goes over */
  private fallWay: [number, number] | null = null;
  /** the scene it was built from */
  readonly scene = SCENE;
  /** chunks whose mesh changed since the renderer last looked */
  dirty = new Set<Chunk>();
  edits: Edit[] = [];
  /** the pond and any water that flows out of it, as a cellular fluid on the world grid */
  water: Water;
  buildMs = 0;
  /**
   * Coarse occupancy for ambient light (a 3D texture in the renderer): 255 where any world cell inside is
   * solid. At least 20 cm a cell, laid out x fastest, then z, then y (texture width, height, depth).
   */
  readonly aoU: number; readonly aoF: number; readonly aoDims: [number, number, number]; ao: Uint8Array;
  /** AO cells changed by edits since the renderer last looked: [x0, y0, z0, x1, y1, z1] in AO cells */
  aoDirty: number[][] = [];
  /** doors that open and close, and lamps (see fittings.ts), where every copy of a part that has them stands */
  doors: Door[] = [];
  lights: Light[] = [];
  /** benches, stools, pews and tables to sit on (game/seats.ts), where every copy of a part that has them stands */
  seats: Seat[] = [];

  /** natural ground drawn with slopes, corners and bevels (Scene.slopes; ?slopes=0 turns them off) */
  readonly slopes: boolean = SCENE.slopes !== false && !(typeof location !== "undefined" && new URLSearchParams(location.search).get("slopes") === "0");
  /**
   * The slopes follow a soft average of the ground's height (voxelcore smoothGround) instead of turning each
   * step into a 45° ramp: terraces of one-cell steps become one even hillside (Scene.smooth; ?smooth=0 for steps)
   */
  readonly smooth: boolean = this.slopes && SCENE.smooth !== false && !(typeof location !== "undefined" && new URLSearchParams(location.search).get("smooth") === "0");
  /**
   * The natural ground's top in world column (I, K), in cells: the highest ground cell at or under its first top
   * (dug holes count, placed blocks and things standing on it don't), NaN off the world
   */
  /** how many columns each way the smoothing averages: about 60 cm, so 20 cm terraces even out on a 10 cm grid too */
  get reach() { return Math.max(3, Math.round(0.6 / this.u)); }
  /** column tops looked up across chunk edges while a chunk is meshed (cleared for each mesh, so edits show) */
  private tops = new Map<number, number>();
  groundTop(I: number, K: number) {
    const key = I * 65536 + K, hit = this.tops.get(key);
    if (hit !== undefined) return hit;
    const ch = this.chunkAt(I, K);
    const t = ch ? this.topOf(ch, I - ch.ci * this.CN, K - ch.ck * this.CN) : this.scene.stream ? this.bareTop(I, K) : NaN;
    this.tops.set(key, t);
    return t;
  }
  private topOf(ch: Chunk, x: number, z: number) {
    const CN = this.CN, t0 = ch.top0[z * CN + x]! - ch.J0;
    for (let J = Math.min(t0, ch.m.ny) - 1; J >= t0 - 12 && J >= 0; J--) if (ch.occ[(J * CN + z) * CN + x] === 1) return J + 1 + ch.J0;
    return Math.max(0, t0 - 12) + ch.J0;
  }
  /** the ground's top in a column that no chunk is loaded for: the scene's own height, which is what its chunk will have */
  private bareTop(I: number, K: number) { return Math.max(1, Math.round((heightAt(W0[0] + (I + 0.5) * this.u, W0[2] + (K + 0.5) * this.u) - W0[1]) / this.u)); }
  /** is (I, J, K) the top of its column's first ground (not dug down), so its top may be smoothed up into a step? */
  private atFirstTop(I: number, J: number, K: number) {
    const ch = this.chunkAt(I, K);
    if (!ch) return !!this.scene.stream && this.bareTop(I, K) === J + 1;
    return ch.top0[(K - ch.ck * this.CN) * this.CN + (I - ch.ci * this.CN)] === J + 1;
  }
  /** which cubes of the world grid are shaped (voxelcore shapeAt), in world cells */
  readonly shapeRules: ShapeRules = {
    solid: (I, J, K) => { if (J < 0) return true; const o = this.groundAt(I, J, K); return o === 1 || o === 2; },
    can: (I, J, K) => {
      const ch = this.chunkAt(I, K);
      if (!ch) return !!this.scene.stream && J < this.bareTop(I, K);
      const j = J - ch.J0;
      if (j >= ch.m.ny) return false;
      const x = I - ch.ci * this.CN, z = K - ch.ck * this.CN;
      return J < ch.top0[z * this.CN + x]! && (j < 0 || ch.occ[(j * this.CN + z) * this.CN + x] === 1);
    },
    ...(this.smooth ? { reach: this.reach, ground: (I: number, K: number) => this.groundTop(I, K), fill: (I: number, J: number, K: number) => this.atFirstTop(I, J, K) } : {}),
  };
  /**
   * The height the ground is drawn at under (x, z), for feet resting on the top of cell row J - 1 (y the top of
   * that cell): lower than y where that cube is drawn as a slope, higher (by up to a cell) where a smoothed step
   * is filled in. The walker stands on whole cubes and its feet and eye are moved to this, so they follow the slope.
   */
  surfaceY(x: number, y: number, z: number) {
    if (!this.slopes) return y;
    const [I, J, K] = this.cell(x, y - this.u * 0.5, z), code = shapeAt(this.shapeRules, I, J, K);
    if (code === CUBE_CODE) return y;
    const fx = (x - W0[0]) / this.u - I, fz = (z - W0[2]) / this.u - K, h = (k: number) => cornerOf(code, k) / LEVELS;
    const top = h(0) * (1 - fx) * (1 - fz) + h(1) * fx * (1 - fz) + h(2) * fx * fz + h(3) * (1 - fx) * fz;
    return W0[1] + (J + top) * this.u;
  }

  /** what stands on ground that can be reshaped, and moves with it */
  private stands: Stand[] = [];

  constructor(readonly u = 0.1, kinds: Kind[] = SCENE.stream ? [] : SCENE.kinds(), edits: Edit[] = []) {
    SCENE.begin?.();
    const t0 = now(), S = SCENE, HALF = S.half, YMIN = S.ymin, YMAX = S.ymax, WATER_Y = S.waterY, groundColor = S.groundColor;
    const V = S.window ?? { x0: -HALF, z0: -HALF, x1: HALF, z1: HALF }; // (a section of a big island builds only its own part of it)
    W0[0] = V.x0; W0[1] = YMIN; W0[2] = V.z0;
    setSway(S);
    this.CN = Math.round(CHUNK / u); this.NY = Math.round((YMAX - YMIN) / u); this.nc = Math.round((V.x1 - V.x0) / CHUNK); this.ncz = Math.round((V.z1 - V.z0) / CHUNK);
    const { CN, NY, nc, ncz } = this;

    // 1. every copy of every kind, to be voxelized straight into world-aligned cells. A smooth thing's cells (to
    //    walk into and aim at) are only made when something first needs that chunk's cells (see `ensure`), so a
    //    big farm doesn't voxelize every far tree before it starts
    const objs: Obj[] = [];
    if (S.stream) this.at0 = Math.round(S.stream.tile / CHUNK);
    else {
      const stood = new Map<Placement, Stand>();
      if (S.standAt) for (const kind of kinds) for (const from of kind.at) {
        const s: Stand = { kind: kind.name, parts: kind.parts, from, at: S.standAt(kind.name, from), things: [], drawn: [], fits: { lights: [], seats: [] } };
        stood.set(from, s); this.stands.push(s);
      }
      for (const kind of kinds) for (const part of kind.parts) for (const from of kind.at) {
        const stand = stood.get(from);
        this.put(kind.name, part, stand?.at ?? from, objs, this.things, (p, a) => this.fit(p, a, stand?.fits), stand);
      }
    }

    // (a shell works out its inside on its first hit, not here: most things are never hit)

    // 2. each chunk: ground columns, then every object that reaches into it, merged into boxes
    if (S.stream) this.stream(S.spawn.x, S.spawn.z, Infinity, 1); // (the tiles round the start; the rest come in as you play)
    else {
      const inChunk: Obj[][] = Array.from({ length: nc * ncz }, () => []);
      for (const o of objs) {
        const a0 = Math.max(0, Math.floor(o.I0 / CN)), a1 = Math.min(nc - 1, Math.floor((o.I0 + o.dims[0] * o.f - 1) / CN));
        const b0 = Math.max(0, Math.floor(o.K0 / CN)), b1 = Math.min(ncz - 1, Math.floor((o.K0 + o.dims[2] * o.f - 1) / CN));
        for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { inChunk[b * nc + a]!.push(o); o.left++; }
      }
      for (let ck = 0; ck < ncz; ck++) for (let ci = 0; ci < nc; ci++) this.chunks.push(this.makeChunk(ci, ck, inChunk[ck * nc + ci]!));
      for (const ch of this.chunks) this.voxMesh(ch); // once every chunk exists, so seams can look at their neighbours

      // each smooth thing lives in the chunk under its origin and is drawn with it
      for (const t of this.things) {
        const [I, , K] = this.cell(t.at.x, 0, t.at.z), ch = this.chunkAt(Math.max(0, Math.min(nc * CN - 1, I)), Math.max(0, Math.min(ncz * CN - 1, K)))!;
        this.settle(ch, t);
      }
      for (const ch of this.chunks) this.compose(ch);

      for (const d of this.doors) this.shut(d);
    }

    // 3. water: every column whose ground is below the water line is filled up to it (the pond)
    this.water = new Water({ N: Math.max(nc, ncz) * CN, NY, u, x0: W0[0], y0: YMIN, z0: W0[2], occAt: (I, J, K) => (I >= nc * CN || K >= ncz * CN ? 1 : this.occAt(I, J, K)) });
    // (only the scene's pond area is looked at: the farm's pond. An island's sea is not cellular water: the viewer
    // draws it as one surface, and whatever lies below the water line is under it)
    const pa = S.pondArea;
    if (pa) {
      const I0 = Math.max(0, Math.floor((pa[0]! - W0[0]) / u)), I1 = Math.min(nc * CN, Math.ceil((pa[2]! - W0[0]) / u));
      const K0 = Math.max(0, Math.floor((pa[1]! - W0[2]) / u)), K1 = Math.min(ncz * CN, Math.ceil((pa[3]! - W0[2]) / u));
      for (let K = K0; K < K1; K++) for (let I = I0; I < I1; I++) {
        const x = W0[0] + (I + 0.5) * u, z = W0[2] + (K + 0.5) * u, h = heightAt(x, z);
        if (h < WATER_Y) this.water.fillColumn(I, K, Math.max(1, Math.round((h - YMIN) / u)), WATER_Y);
      }
    }
    // basins (a town fountain): every open cell inside is filled up to the basin's water line
    for (const b of S.pools ?? []) {
      const [I0, J0, K0] = this.cell(b[0]!, b[1]!, b[2]!), [I1, , K1] = this.cell(b[3]!, b[4]!, b[5]!);
      const cx = (b[0]! + b[3]!) / 2, cz = (b[2]! + b[5]!) / 2, rx = (b[3]! - b[0]!) / 2, rz = (b[5]! - b[2]!) / 2;
      for (let K = K0; K <= K1; K++) for (let I = I0; I <= I1; I++) {
        const x = W0[0] + (I + 0.5) * u, z = W0[2] + (K + 0.5) * u;
        if (b[6] && ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 > 1) continue; // a round basin (7th number 1)
        this.water.fillColumn(I, K, J0, b[4]!);
      }
    }

    // 4. edits made at another floor size, replayed on this grid, and the water let settle after them
    for (const e of edits) {
      const r = this.toCells(e.box);
      if (e.op === "cut" && e.arc) this.mowArc(e.arc, false, e.reach);
      else if (e.op === "cut" && e.slab) this.slashSlab(e.slab, false);
      else if (e.op === "cut") this.breakThings(e.box, false, e.cuts);
      else if (e.op === "break") { this.apply(r, 0); this.breakThings(e.box, false); this.water.wake(r); }
      else { this.apply(r, encode(e.rgb![0], e.rgb![1], e.rgb![2], STEPS)); this.water.displace(r); }
    }
    for (let s = 0; s < 3000 && this.water.active.size; s++) this.water.step();
    this.water.falling.clear();
    this.debris.bits.length = 0;

    // 5. coarse occupancy for ambient occlusion
    this.aoF = Math.max(1, Math.round((S.aoCell ?? 0.2) / u)); this.aoU = this.aoF * u;
    // (a streamed world's covers the loaded tiles only, and wraps: cell (x, y, z) is at x mod ax, y mod ay, z mod az)
    const wide = S.stream ? (2 * S.stream.ring + 2) * this.at0 : nc, deep = S.stream ? wide : ncz;
    this.aoDims = [Math.ceil((wide * CN) / this.aoF), S.stream ? 96 : Math.ceil(NY / this.aoF), Math.ceil((deep * CN) / this.aoF)];
    const [ax, , az] = this.aoDims, f = this.aoF;
    this.ao = new Uint8Array(ax * this.aoDims[1] * az);
    if (S.stream) for (const ch of this.chunks) this.aoChunk(ch);
    else for (const ch of this.chunks) for (let y = 0; y < ch.m.ny; y++) for (let z = 0; z < CN; z++) {
      const row = (y * CN + z) * CN, ay = (y / f) | 0, azi = ((ch.ck * CN + z) / f) | 0;
      for (let x = 0; x < CN; x++) if (ch.occ[row + x]) this.ao[(ay * az + azi) * ax + (((ch.ci * CN + x) / f) | 0)] = 255;
    }
    this.buildMs = now() - t0;
  }

  private shells = new Map<Part, Shell>();
  /** copies that land the same way on the grid (same turn and scale, same offset within a cell) voxelize the same:
   * a field of reused crop patches is voxelized once a patch, not once a copy */
  private same = new Map<Part, Map<string, Model>>();
  /** one copy of a part: its cells to be (into `objs`), and if it is smooth the thing that is drawn (into `things`) */
  private put(name: string, part: Part, at: Placement, objs: Obj[], things: Thing[], fit: (part: Part, at: Placement) => void, stand?: Stand) {
    const u = this.u, S = this.scene;
    if ((part.maxFloor ?? Infinity) < u - 1e-9) return;
    const gone = !!stand && !stand.at; // (reshaped away, or put in the bag: listed, not there)
    const tris = transform(part.tris, at), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < tris.length; i += 6) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, tris[i + k]!); hi[k] = Math.max(hi[k]!, tris[i + k]!); }
    const f = Math.max(1, Math.round((part.detail ?? 0) / u)), du = f * u; // coarser parts use whole blocks of world cells
    const cell = lo.map((v, k) => Math.floor((v - W0[k]!) / u + 1e-6));
    const origin = cell.map((c, k) => W0[k]! + c * u) as [number, number, number];
    const dims = [0, 1, 2].map((k) => Math.floor((hi[k]! - origin[k]!) / du) + 1) as [number, number, number];
    if (part.smooth && !part.cellsOnly) {
      let sh = this.shells.get(part);
      if (!sh) { sh = shellOf(part.tris, u, part.vol, part.hid); if (part.coarse) sh.coarse = shellOf(part.coarse, u).look; this.shells.set(part, sh); }
      const brk = new Breakable(sh);
      things.push({ brk, at, lo, hi, mesh: null, home: null, kind: name, crop: part.stalks ? part : undefined, tris: sh.look.length / 21,
        bob: /^boat/.test(name) && Math.abs(at.y - S.waterY) < 0.05, ...(gone ? { gone } : {}) });
      stand?.things.push(things[things.length - 1]!); stand?.drawn.push(part);
    }
    if (gone) return;
    if (part.fit) fit(part, at);
    if (part.shellOnly) return;
    const key = `${at.yaw.toFixed(5)}|${(at.scale ?? 1).toFixed(5)}|${lo.map((v, k) => (v - origin[k]!).toFixed(4)).join("|")}|${dims.join(",")}`;
    let byPart = this.same.get(part);
    if (!byPart) { byPart = new Map(); this.same.set(part, byPart); }
    let work: ReturnType<typeof voxelizing> | null = null;
    const make = ((ms?: number) => {
      const had = byPart!.get(key); if (had) { work = null; return had; }
      const m = (work ??= voxelizing(transform(part.tris, at), du, { origin, dims, solid: part.solid, steps: STEPS, surface: false }))(ms);
      if (m) { byPart!.set(key, m); work = null; }
      return m;
    }) as Obj["make"];
    objs.push({ m: part.smooth || S.stream ? null : make(), make, dims, left: 0, f, soft: !!part.soft, leaf: !!part.foliage, smooth: !!part.smooth, I0: cell[0]!, J0: cell[1]!, K0: cell[2]! });
  }

  /** chunk (ci, ck): its ground columns and the objects that reach into it, merged into boxes (not meshed yet) */
  private makeChunk(ci: number, ck: number, mine: Obj[]): Chunk {
    const { CN, NY, u } = this, S = this.scene, YMIN = W0[1];
    const cI = ci * CN, cK = ck * CN;
    const tops = new Int32Array(CN * CN), topKey = new Int32Array(CN * CN), innerKey = new Int32Array(CN * CN);
    const bands: (number[] | null)[] = new Array(CN * CN).fill(null);
    let top = 0, low = Infinity;
    for (let k = 0; k < CN; k++) for (let i = 0; i < CN; i++) {
      const x = W0[0] + (cI + i + 0.5) * u, z = W0[2] + (cK + k + 0.5) * u, t = Math.max(1, Math.round((heightAt(x, z) - YMIN) / u));
      const c = S.groundColor(x, z);
      tops[k * CN + i] = t; topKey[k * CN + i] = encode(c[0], c[1], c[2], STEPS);
      if (S.innerOf) bands[k * CN + i] = bandKeys(S.innerOf(x, z));
      else innerKey[k * CN + i] = encode(c[0] * 0.82, c[1] * 0.82, c[2] * 0.82, STEPS);
      top = Math.max(top, t); low = Math.min(low, t);
    }
    let J0 = 0;
    if (S.stream) {
      // (the columns just outside count too: this chunk draws its sides down to them)
      for (let k = 0; k < CN; k += 2) for (const [I, K] of [[cI - 1, cK + k], [cI + CN, cK + k], [cI + k, cK - 1], [cI + k, cK + CN]] as const) low = Math.min(low, this.bareTop(I, K));
      J0 = Math.max(0, low - Math.round(DIG / u));
    }
    const now = mine.filter((o) => !o.smooth), later = mine.filter((o) => o.smooth);
    for (const o of now) top = Math.max(top, o.J0 + o.dims[1] * o.f);
    const ny = Math.min(NY, top + HEAD) - J0, col = new Int32Array(CN * ny * CN), occ = new Uint8Array(CN * ny * CN);
    for (let k = 0; k < CN; k++) for (let i = 0; i < CN; i++) {
      const t = tops[k * CN + i]! - J0;
      const bk = bands[k * CN + i];
      for (let j = 0; j < t; j++) {
        const c = (j * CN + k) * CN + i;
        col[c] = j === t - 1 ? topKey[k * CN + i]! : bk ? bk[((Math.floor((YMIN + (j + J0 + 0.5) * u) / 0.6) % bk.length) + bk.length) % bk.length]! : innerKey[k * CN + i]!;
        occ[c] = 1;
      }
    }
    for (const o of now) for (const b of (o.m ??= o.make()).boxes) {
      const f = o.f, x0 = Math.max(b.x0 * f + o.I0 - cI, 0), x1 = Math.min(b.x1 * f + o.I0 - cI, CN), z0 = Math.max(b.z0 * f + o.K0 - cK, 0), z1 = Math.min(b.z1 * f + o.K0 - cK, CN);
      const y0 = Math.max(b.y0 * f + o.J0 - J0, 0), y1 = Math.min(b.y1 * f + o.J0 - J0, ny);
      for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const c = (y * CN + z) * CN + x; col[c] = b.c; occ[c] = o.soft ? 2 : 1; }
    }
    const m = fromCells(col, u, [W0[0] + ci * CHUNK, YMIN + J0 * u, W0[2] + ck * CHUNK], [CN, ny, CN], { surface: false });
    return { ci, ck, m, occ, top0: Uint16Array.from(tops), J0, vox: new Float32Array(0), things: [], box: [m.ox, m.oy, m.oz, m.ox + m.nx * u, m.oy + m.ny * u, m.oz + m.nz * u], pending: later.length ? later : null };
  }
  /** a smooth thing lives in the chunk under its origin and is drawn with it */
  private settle(ch: Chunk, t: Thing) {
    t.home = ch; ch.things.push(t);
    for (let k = 0; k < 3; k++) { ch.box[k] = Math.min(ch.box[k]!, t.lo[k]!); ch.box[k + 3] = Math.max(ch.box[k + 3]!, t.hi[k]!); }
  }

  // ── a streamed world (Scene.stream): only the tiles round the player are there ──
  /** chunks across a tile */
  private at0 = 0;
  private tiles = new Map<number, Tile>();
  /** loaded chunks by place, wrapping (never two loaded ones in one spot: the loaded window is narrower than this) */
  private near: (Chunk | null)[] = [];
  /** chunks let go since the renderer last looked */
  gone = new Set<Chunk>();
  /** the tile the loaded window is centred on (it moves once the player is a few metres past its edge) */
  mid: [number, number] | null = null;
  /** tiles just left behind, to be let go one a frame */
  private behind: Tile[] = [];
  private tileKey(tx: number, tz: number) { return tz * 65536 + tx; }
  /** is this tile wholly loaded? */
  tileLoaded(tx: number, tz: number) { return this.tiles.get(this.tileKey(tx, tz))?.done ?? false; }
  tileChunks(tx: number, tz: number): readonly Chunk[] { return this.tiles.get(this.tileKey(tx, tz))?.chunks ?? []; }
  // ── things put up in play (building pieces: game/pieces.ts) ──
  /** each with its part, and the objects made of it for its cells */
  private added = new Map<Thing, { part: Part; objs: Obj[] }>();
  /** stand a new thing where it goes: it blocks the way, breaks and falls like anything built. `part` must be smooth */
  add(kind: string, part: Part, at: Placement): Thing {
    const things: Thing[] = [], a = { part, objs: [] as Obj[] };
    this.put(kind, part, at, [], things, () => {}); // (its own cells are made by objOf, which follows what is broken off it)
    const t = things[0]!, { CN } = this;
    this.added.set(t, a);
    const [I, , K] = this.cell(t.at.x, 0, t.at.z), home = this.chunkAt(I, K);
    let obj: Obj | null = null;
    if (this.scene.stream) {
      const size = this.at0 * CHUNK, tile = this.tiles.get(this.tileKey(Math.floor((t.at.x - W0[0]) / size), Math.floor((t.at.z - W0[2]) / size)));
      if (tile) {
        tile.objs.push((obj = this.objOf(t, part)));
        const k = Math.floor(K / CN) * this.nc + Math.floor(I / CN), l = tile.things.get(k);
        if (l) l.push(t); else tile.things.set(k, [t]);
      }
    } else obj = this.objOf(t, part);
    if (obj) {
      a.objs.push(obj);
      const reach = this.chunks.filter((c) => obj.I0 < (c.ci + 1) * CN && obj.I0 + obj.dims[0] > c.ci * CN && obj.K0 < (c.ck + 1) * CN && obj.K0 + obj.dims[2] > c.ck * CN);
      for (const c of reach) { (c.pending ??= []).push(obj); obj.left++; }
      for (const c of reach) this.ensure(c);
    }
    if (home) { this.things.push(t); this.settle(home, t); this.compose(home); }
    return t;
  }
  /** the cells of an added thing, as it is now */
  private objOf(t: Thing, part: Part): Obj {
    const u = this.u, c0 = t.lo.map((v, k) => Math.floor((v - W0[k]!) / u + 1e-6)), origin = c0.map((c, k) => W0[k]! + c * u) as [number, number, number];
    const dims = [0, 1, 2].map((k) => Math.floor((t.hi[k]! - origin[k]!) / u) + 1) as [number, number, number];
    let work: ReturnType<typeof voxelizing> | null = null;
    const make = ((ms?: number) => {
      if (!work) {
        let tris: ArrayLike<number> = part.tris;
        if (!t.brk.whole) { const f = t.brk.surface(), l: number[] = []; for (let i = 0; i < f.length; i += 7) l.push(f[i]!, f[i + 1]!, f[i + 2]!, f[i + 3]!, f[i + 4]!, f[i + 5]!); tris = l; }
        work = voxelizing(transform(tris as number[], t.at), u, { origin, dims, solid: false, steps: STEPS, surface: false });
      }
      const m = work(ms);
      if (m) work = null;
      return m;
    }) as Obj["make"];
    return { m: null, make, dims, left: 0, f: 1, soft: false, leaf: false, smooth: true, I0: c0[0]!, J0: c0[1]!, K0: c0[2]! };
  }
  /** take an added thing away again: it is not there any more, and nothing of it is left in the grid */
  remove(t: Thing) {
    const a = this.added.get(t); if (!a) return;
    this.added.delete(t);
    for (const tile of this.tiles.values()) {
      tile.objs = tile.objs.filter((o) => !a.objs.includes(o));
      for (const [k, l] of tile.things) if (l.includes(t)) tile.things.set(k, l.filter((x) => x !== t));
    }
    for (const c of this.chunks) if (c.pending) { c.pending = c.pending.filter((o) => !a.objs.includes(o)); if (!c.pending.length) c.pending = null; }
    const others = [...this.added.keys()].filter((o) => !o.gone && overlaps(o, t.lo, t.hi, 0.1)).concat(this.things.filter((o) => o !== t && !this.added.has(o) && isBuilt(o) && overlaps(o, t.lo, t.hi, 0.1)));
    const A = this.cell(t.lo[0]!, t.lo[1]!, t.lo[2]!), B = this.cell(t.hi[0]!, t.hi[1]!, t.hi[2]!), r: Region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const has = (o: Thing, p: readonly number[]) => { const l = toLocal(o.at, p[0]!, p[1]!, p[2]!); return o.brk.nearBy(l[0], l[1], l[2]) && o.brk.stuffNear(l[0], l[1], l[2], this.u / 2) === 1; };
    for (let K = A[2]; K <= B[2]; K++) for (let I = A[0]; I <= B[0]; I++) {
      const ch = this.chunkAt(I, K);
      if (!ch) continue;
      for (let J = Math.max(ch.J0, A[1]); J <= Math.min(B[1], ch.J0 + ch.m.ny - 1); J++) {
        const i = ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN);
        if (ch.occ[i] !== 3) continue;
        const p = [W0[0] + (I + 0.5) * this.u, W0[1] + (J + 0.5) * this.u, W0[2] + (K + 0.5) * this.u], l = toLocal(t.at, p[0]!, p[1]!, p[2]!);
        if (!t.brk.stuffNear(l[0], l[1], l[2], this.u) || others.some((o) => has(o, p))) continue;
        ch.occ[i] = 0;
        r[0] = Math.min(r[0], I); r[1] = Math.min(r[1], J); r[2] = Math.min(r[2], K); r[3] = Math.max(r[3], I + 1); r[4] = Math.max(r[4], J + 1); r[5] = Math.max(r[5], K + 1);
      }
    }
    if (r[3] > r[0]) this.refreshAO(r);
    const home = t.home;
    if (home) { home.things = home.things.filter((x) => x !== t); this.compose(home); }
    this.things = this.things.filter((x) => x !== t);
    t.home = null; t.mesh = null; t.gone = true;
  }

  /** what stands in a tile, made ready: listed, its cells not made yet */
  private ready(tx: number, tz: number) {
    const key = this.tileKey(tx, tz);
    let t = this.tiles.get(key);
    if (t) return t;
    t = { tx, tz, objs: [], things: new Map(), fits: [], next: 0, done: false, chunks: [], doors: [], lights: [], seats: [] };
    this.tiles.set(key, t);
    const things: Thing[] = [];
    for (const kind of this.scene.stream!.kindsAt(tx, tz)) for (const part of kind.parts) for (const at of kind.at) this.put(kind.name, part, at, t.objs, things, (p, a) => t!.fits.push([p, a]));
    const size = this.at0 * CHUNK;
    for (const [th, a] of this.added) if (Math.floor((th.at.x - W0[0]) / size) === tx && Math.floor((th.at.z - W0[2]) / size) === tz) {
      const o = this.objOf(th, a.part); a.objs = [o]; t.objs.push(o); things.push(th);
    }
    for (const th of things) {
      const [I, , K] = this.cell(th.at.x, 0, th.at.z), k = Math.floor(K / this.CN) * this.nc + Math.floor(I / this.CN), l = t.things.get(k);
      if (l) l.push(th); else t.things.set(k, [th]);
    }
    return t;
  }
  /**
   * Load what is missing round (x, z) for about `ms`, the nearest tile first, and let go of what is far. Call every
   * frame; true once everything within `ring` tiles is there. The ground of a chunk that is not loaded is the
   * scene's own height, so nobody falls through the edge and chunks that come in later fit without a seam.
   */
  stream(x: number, z: number, ms: number, ring = this.scene.stream!.ring): boolean {
    const t0 = now(), A = this.at0, size = A * CHUNK, nt = Math.floor(this.nc / A), ahead = 8;
    const px = x - W0[0], pz = z - W0[2];
    let m = this.mid;
    if (!m || px < m[0] * size - ahead || px > (m[0] + 1) * size + ahead || pz < m[1] * size - ahead || pz > (m[1] + 1) * size + ahead) {
      m = this.mid = [Math.max(0, Math.min(nt - 1, Math.floor(px / size))), Math.max(0, Math.min(nt - 1, Math.floor(pz / size)))];
      const R = this.scene.stream!.ring;
      for (const t of this.behind) this.drop(t); // (any still left from the last time)
      this.behind.length = 0;
      for (const [k, t] of this.tiles) {
        const d = Math.max(Math.abs(t.tx - m[0]), Math.abs(t.tz - m[1]));
        // (one row further back takes nobody's place in the wrapping tables yet: those go one a frame)
        if (d > R && t.chunks.length) { if (d === R + 1) this.behind.push(t); else this.drop(t); }
        if (d > R + 1) this.tiles.delete(k);
      }
    }
    if (this.behind.length) this.drop(this.behind.pop()!);
    const want: { tx: number; tz: number; d: number }[] = [];
    for (let tz = Math.max(0, m[1] - ring); tz <= Math.min(nt - 1, m[1] + ring); tz++) for (let tx = Math.max(0, m[0] - ring); tx <= Math.min(nt - 1, m[0] + ring); tx++) {
      if (this.tiles.get(this.tileKey(tx, tz))?.done) continue;
      want.push({ tx, tz, d: Math.hypot((tx + 0.5) * size - px, (tz + 0.5) * size - pz) });
    }
    if (!want.length) return true;
    want.sort((a, b) => a.d - b.d);
    if (!this.near.length) this.near = new Array(NEAR * NEAR).fill(null);
    for (const w of want) {
      // whatever stands in the tiles round it may reach into it
      const by: Tile[] = [];
      for (let b = Math.max(0, w.tz - 1); b <= Math.min(nt - 1, w.tz + 1); b++) for (let a = Math.max(0, w.tx - 1); a <= Math.min(nt - 1, w.tx + 1); a++) { by.push(this.ready(a, b)); if (now() - t0 > ms) return false; }
      const t = this.ready(w.tx, w.tz);
      while (t.next < A * A) {
        const ci = w.tx * A + (t.next % A), ck = w.tz * A + Math.floor(t.next / A);
        t.next++;
        this.load(t, ci, ck, by);
        if (now() - t0 > ms) { if (t.next >= A * A) this.finish(t); return false; }
      }
      this.finish(t);
    }
    return true;
  }
  private load(t: Tile, ci: number, ck: number, by: Tile[]) {
    const { CN } = this, I0 = ci * CN, K0 = ck * CN, mine: Obj[] = [];
    for (const b of by) for (const o of b.objs) if (o.I0 < I0 + CN && o.I0 + o.dims[0] * o.f > I0 && o.K0 < K0 + CN && o.K0 + o.dims[2] * o.f > K0) { mine.push(o); o.left++; }
    const ch = this.makeChunk(ci, ck, mine);
    ch.stale = true;
    this.near[(ck % NEAR) * NEAR + (ci % NEAR)] = ch;
    this.chunks.push(ch); t.chunks.push(ch);
    for (const th of t.things.get(ck * this.nc + ci) ?? []) { this.things.push(th); this.settle(ch, th); }
    this.compose(ch);
    if (this.ao) this.aoChunk(ch);
  }
  /** every chunk of a tile is there: hang its doors and lamps, and shut the doors near it again (a leaf may reach into its cells) */
  private finish(t: Tile) {
    t.done = true;
    const at = [this.doors.length, this.lights.length, this.seats.length];
    for (const [p, a] of t.fits) this.fit(p, a);
    t.doors = this.doors.slice(at[0]); t.lights = this.lights.slice(at[1]); t.seats = this.seats.slice(at[2]);
    if (t.doors.length) this.doorsNew = true;
    const s = this.at0 * CHUNK, x0 = W0[0] + t.tx * s - 2, z0 = W0[2] + t.tz * s - 2;
    for (const d of this.doors) {
      if (d.p[0]! < x0 || d.p[2]! < z0 || d.p[0]! > x0 + s + 4 || d.p[2]! > z0 + s + 4) continue;
      for (const c of d.cells) if (c.ch.occ[c.i] === 3) c.ch.occ[c.i] = 0;
      if (d.open) { d.cells = []; this.passage(d); } else this.shut(d);
    }
  }
  private drop(t: Tile) {
    const out = new Set(t.chunks), S = <T>(all: T[], own: T[]) => (own.length ? all.filter((d) => !own.includes(d)) : all);
    this.chunks = this.chunks.filter((c) => !out.has(c));
    this.things = this.things.filter((th) => !out.has(th.home!));
    if (t.doors.length) this.doorsNew = true;
    this.doors = S(this.doors, t.doors); this.lights = S(this.lights, t.lights); this.seats = S(this.seats, t.seats);
    for (const c of t.chunks) {
      const i = (c.ck % NEAR) * NEAR + (c.ci % NEAR);
      if (this.near[i] === c) this.near[i] = null;
      this.dirty.delete(c); this.gone.add(c);
      this.aoChunk(c, true);
      for (const th of c.things) { th.home = null; th.mesh = null; }
      c.things = [];
    }
    t.chunks = []; t.next = 0; t.done = false; t.doors = []; t.lights = []; t.seats = [];
  }
  /** a streamed chunk's column of the AO grid, written afresh (or cleared, when it goes) */
  private aoChunk(ch: Chunk, clear = false) {
    if (!this.ao) return;
    const { CN } = this, f = this.aoF, [ax, ay, az] = this.aoDims, n = CN / f, X = (ch.ci * n) % ax, Z = (ch.ck * n) % az, J0 = ch.J0;
    for (let y = 0; y < ay; y++) for (let z = 0; z < n; z++) this.ao.fill(0, (y * az + Z + z) * ax + X, (y * az + Z + z) * ax + X + n);
    if (!clear) for (let y = 0; y < ch.m.ny; y++) {
      const row = (Math.floor((y + J0) / f) % ay) * az;
      for (let z = 0; z < CN; z++) { const c = (y * CN + z) * CN, r = (row + Z + ((z / f) | 0)) * ax + X; for (let x = 0; x < CN; x++) if (ch.occ[c + x]) this.ao[r + ((x / f) | 0)] = 255; }
    }
    this.aoDirty.push([X, 0, Z, X + n, ay, Z + n]);
  }

  /** recompute the AO cells over a region of world cells (after an edit) */
  private refreshAO(r: Region) {
    if (!this.ao) return; // (edits replayed while building come before the AO grid, which then sees them)
    if (this.scene.stream) {
      const { CN } = this;
      for (let ck = Math.floor(r[2] / CN); ck <= Math.floor((r[5] - 1) / CN); ck++) for (let ci = Math.floor(r[0] / CN); ci <= Math.floor((r[3] - 1) / CN); ci++) { const ch = this.chunk(ci, ck); if (ch) this.aoChunk(ch); }
      return;
    }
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

  /** the water's surface, for the water shader (see Water.mesh) */
  waterMesh() {
    const a = this.water.mesh(), b = this.scene.still?.();
    if (!b?.length) return a;
    const f = new Float32Array(a.length + b.length); f.set(a); f.set(b, a.length); return f;
  }

  /**
   * Work out the inside of the biggest smooth things ahead of time (the house takes ~0.2 s), so their first hit
   * doesn't stall. Call when idle; it does one shell a call and returns false when there is nothing left.
   */
  warm() {
    const seen = new Set<Shell>();
    for (const t of this.things) {
      const sh = t.brk.shell;
      if (seen.has(sh) || sh.sol) continue;
      seen.add(sh);
      if ((sh.hi[0]! - sh.lo[0]!) * (sh.hi[1]! - sh.lo[1]!) * (sh.hi[2]! - sh.lo[2]!) < 200) continue; // (the house; the rest are quick)
      prepare(sh); return true;
    }
    return false;
  }

  /**
   * With a tool in hand: work out the inside of the nearest tree (axe) or crop patch (scythe) within `r` metres that
   * is not ready yet (a wheat patch takes ~0.1 s), so the first blow on it doesn't stall. One a call; false when
   * every one in reach is ready.
   */
  warmNear(x: number, z: number, which: Cuts, r = 5) {
    let best: Shell | null = null, bd = r;
    for (const t of this.things) {
      if (t.gone || t.crop || t.brk.shell.sol || cutsOf(t.kind) !== which) continue; // (a field of stalks needs nothing worked out)
      const dx = Math.max(t.lo[0]! - x, 0, x - t.hi[0]!), dz = Math.max(t.lo[2]! - z, 0, z - t.hi[2]!), d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = t.brk.shell; }
    }
    if (!best) return false;
    prepare(best); return true;
  }

  /** the chunk's grid voxels, meshed again. Faces against a neighbouring chunk's voxels are hidden, so they are left out */
  private voxMesh(ch: Chunk) {
    ch.stale = false;
    // (rows here are the chunk's own, from its J0 up)
    const out = new Out(), { CN } = this, I0 = ch.ci * CN, K0 = ch.ck * CN, ny = ch.m.ny, occ = ch.occ, top0 = ch.top0, B = ch.J0;
    const beyond = (x: number, y: number, z: number) => {
      if (y < 0) return true;
      const o = this.groundAt(I0 + x, y + B, K0 + z);
      return o === 1 || o === 2;
    };
    if (!this.slopes) { faces(ch.m, ch.m.boxes, out, HERE, 1, STEPS, beyond); ch.vox = out.floats.slice(); return; }
    // natural ground is drawn with slopes and bevels where it steps (voxelcore shapeAt): the same cubes, shaped
    const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < CN && z < CN;
    const solid = (x: number, y: number, z: number) => {
      if (!inside(x, z)) return beyond(x, y, z);
      if (y < 0) return true;
      if (y >= ny) return false;
      const o = occ[(y * CN + z) * CN + x]!;
      return o === 1 || o === 2;
    };
    // the ground's tops round the chunk, looked up once each (a smoothed corner averages 36 of them)
    const M = this.reach + 2, W = CN + 2 * M, topAt = new Float32Array(W * W).fill(-1);
    const tops = (x: number, z: number) => {
      if (x < -M || z < -M || x >= CN + M || z >= CN + M) return this.groundTop(I0 + x, K0 + z) - B;
      const i = (z + M) * W + x + M;
      let t = topAt[i]!;
      if (t < 0) t = topAt[i] = (inside(x, z) ? this.topOf(ch, x, z) : this.groundTop(I0 + x, K0 + z)) - B;
      return t;
    };
    // and every corner's average over them (voxelcore smoothGround), worked out for the whole chunk at once: a
    // weighted sum along x, then along z
    let avg: Float64Array | null = null;
    const R = this.reach, wts = smoothWeights(R), N = CN + 1;
    const average = (X: number, Z: number) => {
      if (X < 0 || Z < 0 || X > CN || Z > CN) return smoothGround({ ...rules, average: undefined }, X, Z);
      if (!avg) {
        const rows = 2 * R + CN, sx = new Float64Array(rows * N), wx = new Float64Array(rows * N);
        for (let j = 0; j < rows; j++) for (let X0 = 0; X0 < N; X0++) {
          let a = 0, b = 0;
          for (let i = 0; i < 2 * R; i++) { const t = tops(X0 - R + i, j - R); if (t === t) { a += t * wts[i]!; b += wts[i]!; } }
          sx[j * N + X0] = a; wx[j * N + X0] = b;
        }
        avg = new Float64Array(N * N);
        for (let Z0 = 0; Z0 < N; Z0++) for (let X0 = 0; X0 < N; X0++) {
          let a = 0, b = 0;
          for (let i = 0; i < 2 * R; i++) { const q = (Z0 + i) * N + X0; a += sx[q]! * wts[i]!; b += wx[q]! * wts[i]!; }
          avg[Z0 * N + X0] = b ? a / b : NaN;
        }
      }
      return avg[Z * N + X]!;
    };
    const sr = this.shapeRules;
    if (sr.ground) { sr.memo = new Map(); this.tops.clear(); } // (the world's own rules look past the chunk's edge: remembered for this mesh only)
    const rules: ShapeRules = { solid, can: (x, y, z) => inside(x, z) ? y + B < top0[z * CN + x]! && occ[(y * CN + z) * CN + x] === 1 : sr.can(I0 + x, y + B, K0 + z),
      ...(sr.ground ? { reach: R, ground: tops, fill: (x: number, y: number, z: number) => inside(x, z) ? top0[z * CN + x] === y + B + 1 : sr.fill!(I0 + x, y + B, K0 + z), average } : {}) };
    const sh = shapeCodes(ch.m, ch.m.boxes, rules);
    sh.beyond = (x, y, z) => { const k = shapeAt(sr, I0 + x, y + B, K0 + z); return k === CUBE_CODE ? 0 : k + 1; };
    faces(ch.m, ch.m.boxes, out, HERE, 1, STEPS, beyond, sh);
    if (sh.n) shapeFaces(ch.m, sh, solid, out, HERE, 1, STEPS);
    if (sr.ground) { sr.memo = undefined; this.tops.clear(); }
    ch.vox = out.floats.slice(); // (ground and placed blocks: never marked as plants, whatever their colour)
  }
  /** the chunk's drawn mesh changed (its voxels or a smooth thing in it): the renderer asks for it again */
  private compose(ch: Chunk) {
    ch.box[4] = Math.max(ch.box[4]!, ch.m.oy + ch.m.ny * ch.m.u);
    this.dirty.add(ch);
  }
  /** a thing's triangles in the world: kept once it has been hit, otherwise placed afresh (and not kept) */
  meshOf(t: Thing) { return t.gone ? NOTHING : t.mesh ?? thingMesh(t); }
  /**
   * The chunk's full-detail mesh: its voxels, then its smooth things. Made when asked for and not kept (the
   * renderer holds it on the GPU), so far chunks drawn coarser cost no memory for their detail.
   */
  fineMesh(ch: Chunk) {
    const parts = ch.things.map((t) => this.meshOf(t));
    let n = ch.vox.length;
    for (const f of parts) n += f.length;
    const f = new Float32Array(n);
    f.set(ch.vox); let o = ch.vox.length;
    for (const p of parts) { f.set(p, o); o += p.length; }
    return f;
  }
  /**
   * The chunk drawn with the voxels of detail ring L (see lod.ts): ring 0 is its own mesh, full detail; further
   * rings are the same chunk as coarser voxels, sampled from its fine cells and from its things as they are now.
   */
  lodMesh(ch: Chunk, L: number) {
    if (L <= 0 && ch.stale) this.voxMesh(ch);
    const paint = this.scene.stream && this.untouched(ch) ? (x: number, z: number) => decode(encode(...this.scene.groundColor(x, z), STEPS), STEPS) : undefined;
    if (L <= 0) {
      const f = this.fineMesh(ch), vox = ch.vox.length / 7;
      if (!paint) return { f, vox };
      const e = sheet({ u: this.u, CN: this.CN, x0: ch.m.ox, z0: ch.m.oz, heightAt, sheet: paint }, this.u * 2, true), g = new Float32Array(f.length + e.length);
      g.set(f); g.set(e, f.length);
      return { f: g, vox };
    }
    // (a thing taller than a house on a hill, the Ash: the coarse grid is not stretched over it, which took seconds; it keeps its own shape)
    const giant = (t: Thing) => t.hi[1]! - t.lo[1]! > GIANT, m = ch.m;
    const box = !ch.things.some(giant) ? ch.box : ch.things.filter((t) => !giant(t)).reduce((b, t) => b.map((v, k) => (k < 3 ? Math.min(v, t.lo[k]!) : Math.max(v, t.hi[k - 3]!))), [m.ox, m.oy, m.oz, m.ox + m.nx * m.u, m.oy + m.ny * m.u, m.oz + m.nz * m.u]);
    return coarseMesh({ u: this.u, CN: this.CN, boxes: ch.m.boxes, ny: ch.m.ny, x0: ch.m.ox, y0: ch.m.oy, z0: ch.m.oz, box,
      // (an untouched thing is passed as its shape and where it stands, so nothing is copied for it)
      things: ch.things.filter((t) => !t.gone).map((t) => {
        if (t.mesh || t.field) { const f = this.meshOf(t); return { f, area: (t.area ??= meanArea(f)) }; }
        let lines = t.crop ? cropLines.get(t.crop) : undefined;
        if (t.crop && !lines) { lines = stalkLines(t.crop.tris, t.crop.stalks!); cropLines.set(t.crop, lines); }
        // (a tree from ring 2, some 27 m, on)
        const sh = t.brk.shell; if (giant(t)) return { f: sh.look, at: t.at, area: 1, giant: true }; if (L > 1 && sh.coarse) return { f: sh.coarse, at: t.at, area: 1 };
        return { f: sh.look, at: t.at, lines, area: (t.area ??= meanArea(Float32Array.from(t.brk.shell.look)) * (t.at.scale ?? 1) ** 2) };
      }), gx: W0[0], gz: W0[2], heightAt, steps: STEPS, slopes: this.slopes, smooth: this.smooth, sways: swayKind, swaysExact: (r, g, b) => swayExact.has(exact(r, g, b)), mark: (f) => markSway(f), markSmooth: smoothMarks,
      sheet: paint }, L);
  }
  /** is a chunk's ground, and nothing else in its cells, as the scene made it? (nobody dug or built there) */
  private untouched(ch: Chunk) {
    let want = 0, have = 0;
    for (const t of ch.top0) want += Math.max(0, t - ch.J0);
    for (const b of ch.m.boxes) {
      have += (b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0);
      for (const [x, z] of [[b.x0, b.z0], [b.x1 - 1, b.z1 - 1]] as const) if (b.y1 > ch.top0[z * this.CN + x]! - ch.J0) return false;
    }
    return have === want;
  }
  private remesh(ch: Chunk) { if (this.scene.stream) ch.stale = true; else this.voxMesh(ch); this.compose(ch); }
  /** the chunk at (ci, ck), if it is there */
  private chunk(ci: number, ck: number): Chunk | null {
    if (ci < 0 || ck < 0 || ci >= this.nc || ck >= this.ncz) return null;
    if (!this.scene.stream) return this.chunks[ck * this.nc + ci] ?? null;
    const ch = this.near[(ck % NEAR) * NEAR + (ci % NEAR)];
    return ch && ch.ci === ci && ch.ck === ck ? ch : null;
  }
  /**
   * The ground in a box (metres: x0, z0, x1, z1) has new heights and colours (Scene.heightAt, groundColor): only its
   * columns are made again, and only the chunks it reaches are meshed. Blocks the player placed stay where they are,
   * and what stands on the ground (trees, bushes) goes up or down with it, or to wherever it has been moved (Scene.standAt).
   */
  reshape([x0, z0, x1, z1]: readonly [number, number, number, number]) {
    const { CN, u, NY } = this, S = this.scene, endI = this.nc * CN, endK = this.ncz * CN;
    const a = this.cell(x0 + u / 2, 0, z0 + u / 2), b = this.cell(x1 - u / 2, 0, z1 - u / 2);
    const I0 = Math.max(0, a[0]), K0 = Math.max(0, a[2]), I1 = Math.min(endI, b[0] + 1), K1 = Math.min(endK, b[2] + 1);
    if (I0 >= I1 || K0 >= K1) return;
    // what stands there first: its cells are taken out while the ground is still as it was, and put back after
    const moved: { s: Stand; to: Placement | null }[] = [];
    for (const s of this.stands) {
      const to = S.standAt!(s.kind, s.from), at = s.at;
      if (to === at || (to && at && to.x === at.x && to.y === at.y && to.z === at.z && to.yaw === at.yaw)) continue;
      if (at) this.standCells(s, false);
      moved.push({ s, to });
    }
    let J0 = NY, J1 = 0;
    // (the box is generous: note which columns really changed height, and mesh no more than that needs)
    let i0m = endI, i1m = 0, k0m = endK, k1m = 0;
    const redo = new Set<Chunk>();
    for (let ck = Math.floor(K0 / CN); ck * CN < K1; ck++) for (let ci = Math.floor(I0 / CN); ci * CN < I1; ci++) {
      const ch = this.chunks[ck * this.nc + ci]!, i0 = Math.max(0, I0 - ci * CN), i1 = Math.min(CN, I1 - ci * CN), k0 = Math.max(0, K0 - ck * CN), k1 = Math.min(CN, K1 - ck * CN);
      this.ensure(ch);
      const at = (i: number, k: number) => [W0[0] + (ci * CN + i + 0.5) * u, W0[2] + (ck * CN + k + 0.5) * u] as const;
      const tops = new Int32Array(CN * CN);
      let top = 0;
      for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) { const t = (tops[k * CN + i] = Math.max(1, Math.min(NY - HEAD, Math.round((S.heightAt(...at(i, k)) - S.ymin) / u)))); top = Math.max(top, t); }
      this.grow(ch, top);
      const ny = ch.m.ny, occ = ch.occ, col = new Int32Array(CN * ny * CN);
      for (const q of ch.m.boxes) for (let y = q.y0; y < q.y1; y++) for (let z = q.z0; z < q.z1; z++) col.fill(q.c, (y * CN + z) * CN + q.x0, (y * CN + z) * CN + q.x1);
      let changed = false;
      for (let k = k0; k < k1; k++) for (let i = i0; i < i1; i++) {
        const n = k * CN + i, t = tops[n]!, was = ch.top0[n]!, [x, z] = at(i, k), c = S.groundColor(x, z), key = encode(c[0], c[1], c[2], STEPS);
        const bk = S.innerOf ? bandKeys(S.innerOf(x, z)) : [encode(c[0] * 0.82, c[1] * 0.82, c[2] * 0.82, STEPS)];
        for (let j = 0; j < Math.max(t, was); j++) {
          const q = (j * CN + k) * CN + i;
          const c0 = col[q];
          if (j < t) { occ[q] = 1; col[q] = j === t - 1 ? key : bk[((Math.floor((S.ymin + (j + 0.5) * u) / 0.6) % bk.length) + bk.length) % bk.length]!; }
          else { if (occ[q]! < 3) occ[q] = 0; col[q] = 0; }
          if (col[q] !== c0) changed = true;
        }
        if (t === was) continue;
        ch.top0[n] = t; J0 = Math.min(J0, t, was); J1 = Math.max(J1, t, was);
        i0m = Math.min(i0m, ci * CN + i); i1m = Math.max(i1m, ci * CN + i + 1); k0m = Math.min(k0m, ck * CN + k); k1m = Math.max(k1m, ck * CN + k + 1);
      }
      if (!changed) continue;
      redo.add(ch);
      ch.m = fromCells(col, u, [ch.m.ox, ch.m.oy, ch.m.oz], [CN, ny, CN], { surface: false });
    }
    if (i1m > i0m) this.refreshAO([i0m, Math.max(0, J0 - 1), k0m, i1m, J1, k1m]);
    for (const { s, to } of moved) {
      const from = s.at;
      s.at = to;
      s.things.forEach((t, i) => {
        t.gone = !to; t.mesh = null;
        if (to) {
          t.at = to;
          if (from && from.x === to.x && from.z === to.z && from.yaw === to.yaw) { t.lo[1]! += to.y - from.y; t.hi[1]! += to.y - from.y; }
          else {
            const q = transform(s.drawn[i]!.tris, to); t.lo = [Infinity, Infinity, Infinity]; t.hi = [-Infinity, -Infinity, -Infinity];
            for (let j = 0; j < q.length; j += 6) for (let k = 0; k < 3; k++) { t.lo[k] = Math.min(t.lo[k]!, q[j + k]!); t.hi[k] = Math.max(t.hi[k]!, q[j + k]!); }
          }
          if (t.field || t.brk.cut.size) t.mesh = thingMesh(t);
          const [I, , K] = this.cell(to.x, 0, to.z), home = this.chunkAt(Math.max(0, Math.min(endI - 1, I)), Math.max(0, Math.min(endK - 1, K)))!;
          if (t.home && t.home !== home) { t.home.things = t.home.things.filter((o) => o !== t); this.compose(t.home); home.things.push(t); t.home = home; }
        }
        if (t.home) { for (let k = 0; k < 3; k++) { t.home.box[k] = Math.min(t.home.box[k]!, t.lo[k]!); t.home.box[k + 3] = Math.max(t.home.box[k + 3]!, t.hi[k]!); } this.compose(t.home); }
      });
      if (s.parts.some((p) => p.fit)) { // (its lamp and its seat go with it)
        const f = s.fits;
        this.lights = this.lights.filter((l) => !f.lights.includes(l)); this.seats = this.seats.filter((e) => !f.seats.includes(e));
        s.fits = { lights: [], seats: [] };
        if (to) for (const p of s.parts) if (p.fit) this.fit(p, to, s.fits);
      }
      if (to) this.standCells(s, true);
    }
    // the smoothed slopes look a little past a column's own edge, so the chunks round about may change too
    const m = this.reach + 2;
    if (i1m > i0m) for (let ck = Math.max(0, Math.floor((k0m - m) / CN)); ck < this.ncz && ck * CN < k1m + m; ck++) for (let ci = Math.max(0, Math.floor((i0m - m) / CN)); ci < this.nc && ci * CN < i1m + m; ci++) redo.add(this.chunks[ck * this.nc + ci]!);
    for (const ch of redo) this.remesh(ch);
    this.water.changed = true;
  }
  /** put a smooth stand's cells into the grid, or take them out */
  private standCells(s: Stand, on: boolean) {
    const { CN, u } = this;
    for (const part of s.parts) {
      if (part.shellOnly || (part.maxFloor ?? Infinity) < u - 1e-9) continue;
      const tris = transform(part.tris, s.at!), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < tris.length; i += 6) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, tris[i + k]!); hi[k] = Math.max(hi[k]!, tris[i + k]!); }
      const f = Math.max(1, Math.round((part.detail ?? 0) / u)), c0 = lo.map((v, k) => Math.floor((v - W0[k]!) / u + 1e-6));
      const origin = c0.map((c, k) => W0[k]! + c * u) as [number, number, number], dims = [0, 1, 2].map((k) => Math.floor((hi[k]! - origin[k]!) / (f * u)) + 1) as [number, number, number];
      const r: Region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], fill = part.foliage ? 5 : part.soft ? 4 : 3;
      for (const b of voxelize(tris, f * u, { origin, dims, solid: part.solid, steps: STEPS }).boxes) for (let K = b.z0 * f + c0[2]!; K < b.z1 * f + c0[2]!; K++) for (let I = b.x0 * f + c0[0]!; I < b.x1 * f + c0[0]!; I++) {
        const ch = this.chunkAt(I, K); if (!ch) continue;
        this.ensure(ch); if (on) this.grow(ch, b.y1 * f + c0[1]!);
        for (let J = Math.max(0, b.y0 * f + c0[1]!); J < Math.min(ch.m.ny, b.y1 * f + c0[1]!); J++) {
          const q = (J * CN + (K - ch.ck * CN)) * CN + (I - ch.ci * CN), o = ch.occ[q]!;
          if (on ? !o || (o! > 3 && fill === 3) : o === fill) ch.occ[q] = on ? fill : 0;
        }
        r[0] = Math.min(r[0], I); r[1] = Math.min(r[1], b.y0 * f + c0[1]!); r[2] = Math.min(r[2], K); r[3] = Math.max(r[3], I + 1); r[4] = Math.max(r[4], b.y1 * f + c0[1]!); r[5] = Math.max(r[5], K + 1);
      }
      if (r[3] > r[0]) this.refreshAO(r);
    }
  }
  chunkAt(I: number, K: number) {
    const ci = Math.floor(I / this.CN), ck = Math.floor(K / this.CN);
    return this.chunk(ci, ck);
  }
  /**
   * Make sure a chunk's cells include its smooth things (trees, crops, the house...): they are voxelized when a
   * chunk's cells are first needed (walking, aiming, an arrow, a break) or when warmed ahead (`warmCells`).
   * `ms` stops after that long, leaving the rest for later (then false).
   */
  ensure(ch: Chunk, ms = Infinity) {
    if (!ch.pending) return true;
    const t0 = now(), { CN } = this, cI = ch.ci * CN, cK = ch.ck * CN;
    let top = 0;
    for (const o of ch.pending) top = Math.max(top, o.J0 + o.dims[1] * o.f);
    this.grow(ch, top - ch.J0);
    const occ = ch.occ, ny = ch.m.ny;
    while (ch.pending.length) {
      const o = ch.pending[ch.pending.length - 1]!, m = (o.m ??= ms === Infinity ? o.make() : o.make(Math.max(0.5, ms - (now() - t0))));
      if (!m) return false; // (a house is a few frames' work)
      ch.pending.pop();
      for (const b of m.boxes) {
        const f = o.f, x0 = Math.max(b.x0 * f + o.I0 - cI, 0), x1 = Math.min(b.x1 * f + o.I0 - cI, CN), z0 = Math.max(b.z0 * f + o.K0 - cK, 0), z1 = Math.min(b.z1 * f + o.K0 - cK, CN);
        const y0 = Math.max(b.y0 * f + o.J0 - ch.J0, 0), y1 = Math.min(b.y1 * f + o.J0 - ch.J0, ny);
        for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
          const c = (y * CN + z) * CN + x;
          if (!occ[c] || occ[c] === 2 || (occ[c]! > 3 && !o.soft)) occ[c] = o.leaf ? 5 : o.soft ? 4 : 3;
        }
      }
      if (--o.left <= 0) o.m = null; // every chunk it reaches has it now
      if (now() - t0 > ms) break;
    }
    if (ch.pending.length) return false;
    ch.pending = null;
    this.refreshAO([cI, 0, cK, cI + CN, ch.J0 + ny, cK + CN]);
    return true;
  }
  /** voxelize the smooth things of the chunks within r metres of a point ahead of need, for about `ms` */
  warmCells(x: number, z: number, r: number, ms: number) {
    const t0 = now(), { CN, u } = this, c = this.cell(x, 0, z), R = Math.ceil(r / CHUNK);
    const ci = Math.floor(c[0] / CN), ck = Math.floor(c[2] / CN), todo: [number, Chunk][] = [];
    for (let b = ck - R; b <= ck + R; b++) for (let a = ci - R; a <= ci + R; a++) {
      const ch = this.chunk(a, b);
      if (!ch?.pending) continue;
      const dx = Math.max(ch.m.ox - x, 0, x - ch.m.ox - CN * u), dz = Math.max(ch.m.oz - z, 0, z - ch.m.oz - CN * u), d = Math.hypot(dx, dz);
      if (d <= r) todo.push([d, ch]);
    }
    todo.sort((p, q) => p[0] - q[0]);
    for (const [, ch] of todo) { if (!this.ensure(ch, Math.max(0, ms - (now() - t0)))) return false; if (now() - t0 > ms) return false; }
    return true;
  }
  /** 0 empty, 1 solid, 2 soft (crops: you walk through them but can still cut them) */
  occAt(I: number, J: number, K: number) {
    if (J < 0) return 1;
    const ch = this.chunkAt(I, K);
    if (!ch) return this.scene.stream && J < this.bareTop(I, K) ? 1 : 0;
    if (ch.pending) this.ensure(ch);
    if ((J -= ch.J0) < 0) return 1;
    if (J >= ch.m.ny) return 0;
    return ch.occ[(J * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN)]!;
  }
  /** what is in a cell as far as grid voxels go (1 solid, 2 soft), without making the chunk's smooth cells */
  private groundAt(I: number, J: number, K: number) {
    const ch = this.chunkAt(I, K);
    if (!ch) return this.scene.stream && J < this.bareTop(I, K) ? 1 : 0;
    if ((J -= ch.J0) < 0) return 1;
    if (J >= ch.m.ny) return 0;
    return ch.occ[(J * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN)]!;
  }
  cell(x: number, y: number, z: number): [number, number, number] {
    return [Math.floor((x - W0[0]) / this.u), Math.floor((y - W0[1]) / this.u), Math.floor((z - W0[2]) / this.u)];
  }
  /** 0 empty, 1 solid voxel, 2 soft voxel (crops), 3 solid smooth thing, 4 soft smooth thing, 5 a tree's leaves (Part.foliage) */
  solid(x: number, y: number, z: number) { const [I, J, K] = this.cell(x, y, z), o = this.occAt(I, J, K); return o === 1 || o === 3; }
  /** are there leaves to push through here: a tree's or a bush's, or the crown of one that lies felled? */
  leafy(x: number, y: number, z: number) { const [I, J, K] = this.cell(x, y, z); return this.occAt(I, J, K) === 5 || this.timber.leafy(x, y, z); }
  /** is the ground at a place loaded, and are the cells of what stands there made (so that `solid` costs nothing)? */
  chunkThere(x: number, z: number) { const [I, , K] = this.cell(x, 0, z); return !!this.chunkAt(I, K); }
  cellsKnown(x: number, z: number) { const [I, , K] = this.cell(x, 0, z), ch = this.chunkAt(I, K); return !!ch && !ch.pending; }
  /** the wild grass (farm/grass.ts), when the scene has it: cut and dug along with the crops */
  grass: Grass | null = null;
  private flowersCut = 0;
  /** what a kind of wild thing gives now (Scene.gives, asked with the season: game/game.ts); not set: flowers, wood and nothing else */
  gives: ((kind: string) => { item: string; n: number } | null | undefined) | null = null;
  /** parts of a thing cut so far, until they make a whole one; and what fell out of a felled tree, picked up with the next bits */
  private parts: Record<string, number> = {}; private windfall: Record<string, number> = {};
  private share(item: string, n: number) { const v = (this.parts[item] ?? 0) + n, whole = Math.floor(v + 1e-6); this.parts[item] = v - whole; return whole; }
  /** cut the grass where `inside`; what comes off topples over, and is gathered: three plants make one bunch of flowers in the bag */
  private cutGrass(b: number[], inside: (x: number, y: number, z: number) => boolean) {
    const off = this.grass?.cut(b, inside) ?? [], grass = off.length ? this.gives?.("grass") : null, bloom = off.length ? this.gives?.("flower") : null;
    for (const c of off) {
      const f = cutting(c);
      this.flying.topple(f.t, f.bottom, f.top);
      const o = this.flying.bits[this.flying.bits.length - 1]; const y = c.flower < 0 ? grass : bloom; if (o && y) { o.src = y.item; o.amt = this.share(y.item, y.n); } else if (o) { o.src = "Flowers"; o.amt = c.flower >= 0 && this.flowersCut++ % 3 === 0 ? 1 : 0; }
    }
    return off.length > 0;
  }
  /** a region in metres [x0,y0,z0,x1,y1,z1] */
  toMetres(r: Region) { return r.map((v, i) => W0[i % 3]! + v * this.u); }
  private toCells(b: number[]): Region {
    const lo = [0, 1, 2].map((k) => Math.round((b[k]! - W0[k]!) / this.u));
    const hi = [0, 1, 2].map((k) => Math.max(lo[k]! + 1, Math.round((b[k + 3]! - W0[k]!) / this.u)));
    return [lo[0]!, lo[1]!, lo[2]!, hi[0]!, hi[1]!, hi[2]!];
  }

  /** exact grid walk (Amanatides–Woo) from the eye; crops count as hits so they can be cut; `through`: a tree's leaves don't */
  raycast(o: number[], d: number[], max = 7, through = false): Hit | null {
    const c = this.cell(o[0]!, o[1]!, o[2]!), step = d.map((v) => (v > 0 ? 1 : -1));
    const tMax = [0, 1, 2].map((k) => (d[k] === 0 ? Infinity : (W0[k]! + (c[k]! + (d[k]! > 0 ? 1 : 0)) * this.u - o[k]!) / d[k]!));
    const tDelta = d.map((v) => (v === 0 ? Infinity : this.u / Math.abs(v)));
    for (let n = 0; n < 4000; n++) {
      const a = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
      if (tMax[a]! > max) return null;
      const t = tMax[a]!;
      c[a]! += step[a]!; tMax[a]! += tDelta[a]!;
      const at = this.occAt(c[0]!, c[1]!, c[2]!); if (at && !(through && at === 5)) {
        const prev = c.slice() as [number, number, number]; prev[a]! -= step[a]!;
        return { cell: c, prev, axis: a, sign: -step[a]!, t };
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
    this.grass?.clear(this.toMetres(r));
    this.edits.push({ op: "break", box: this.toMetres(r) });
    this.apply(r, 0); this.refreshAO(r);
    this.breakThings(this.toMetres(r), true);
    this.water.wake(r); // water next to the hole runs in
  }

  /**
   * Cut through smooth things only, inside a box in metres [x0, y0, z0, x1, y1, z1], leaving the ground and
   * placed blocks alone: for tools such as an axe or a scythe. `only` limits it to trees or to crops and flowers. Crops lose the stalks it crosses above the cut
   * (they topple over), trees and the rest lose what is inside (and whatever that held up falls).
   */
  cut(box: number[], only?: Cuts) {
    if (only !== "tree") this.grass?.clear(box);
    if (!this.breakThings(box, true, only)) return false;
    this.edits.push({ op: "cut", box: box.slice(), cuts: only });
    return true;
  }

  /**
   * Cut a box (metres) out of every smooth thing it reaches: the shell loses the grid-sized pieces whose middle
   * is inside (they fly when `fly`), anything left hanging falls, and the cells whose middle is cut empty.
   */
  private breakThings(b: number[], fly: boolean, only?: Cuts | Thing, test?: (x: number, y: number, z: number) => boolean) {
    const u = this.u;
    let hit = false;
    const redo = new Set<Chunk>(); // chunks to compose again, once each, after every thing is cut
    const built = this.things.filter(isBuilt), struck: Thing[] = [];
    for (const t of this.things) {
      if (t.gone) continue;
      if (only && (typeof only === "string" ? cutsOf(t.kind) !== only : t !== only)) continue;
      if (b[0]! > t.hi[0]! || b[3]! < t.lo[0]! || b[1]! > t.hi[1]! || b[4]! < t.lo[1]! || b[2]! > t.hi[2]! || b[5]! < t.lo[2]!) continue;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let n = 0; n < 8; n++) {
        const p = toLocal(t.at, n & 1 ? b[3]! : b[0]!, n & 2 ? b[4]! : b[1]!, n & 4 ? b[5]! : b[2]!);
        for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[k]!); hi[k] = Math.max(hi[k]!, p[k]!); }
      }
      const c = Math.cos(t.at.yaw), sn = Math.sin(t.at.yaw), sc = t.at.scale ?? 1;
      const inside = (x: number, y: number, z: number) => {
        const wx = t.at.x + (x * c + z * sn) * sc, wy = t.at.y + y * sc, wz = t.at.z + (-x * sn + z * c) * sc;
        return wx >= b[0]! && wx < b[3]! && wy >= b[1]! && wy < b[4]! && wz >= b[2]! && wz < b[5]! && (!test || test(wx, wy, wz));
      };
      if (t.crop) { t.field ??= new Field(t.crop.tris, t.crop.stalks!); if (this.cutField(t, b, lo, hi, inside, fly)) { hit = true; this.tagBits(t); if (fly && test) t.mown = NaN; } continue; }
      const blows = t.brk.blows, gone = t.brk.blowIn(lo, hi, inside);
      if (t.brk.blows === blows) continue;
      hit = true;
      const whole = fly && SCENE.topples && cutsOf(t.kind) === "tree" ? cutTop(t.brk) : null, falling = t.brk.collapse(isBuilt(t) ? this.holds(t, built) : undefined); let went = false;
      if (fly) {
        // what is knocked out drops as a lump, and what lost its hold falls whole, tipping over; each breaks up
        // where it hits the ground
        const sm = t.brk.shell.smin;
        this.flying.drop(gone, t.at, 2 * sm, 0.4, [], t.brk.shell);
        if (falling.length) went = whole !== null && this.topple(t, falling, whole);
        if (falling.length && !went) this.flying.drop(falling, t.at, Math.max(0.3, 4 * sm), 1.1, t.brk.fallCaps);
      }
      if (isBuilt(t)) struck.push(t);
      this.afterLoss(t, b, falling.length > 0, went ? whole! : null, redo);
    }
    // (a tool for plants takes no support away from anything built)
    if ((hit || only === undefined) && typeof only !== "object" && this.unhold(b, fly, built, struck, redo)) hit = true;
    for (const ch of redo) this.compose(ch);
    return hit;
  }

  /** a thing has lost stuff: draw it again, and empty the cells it left (`fell`: a part fell; `toppled`: it went over at this height) */
  private afterLoss(t: Thing, b: number[], fell: boolean, toppled: number | null, redo: Set<Chunk>) {
    const u = this.u;
    t.mesh = thingMesh(t); t.area = undefined; redo.add(t.home!); this.tagBits(t);
    // its cells with nothing of it left nearby are empty now (all of its cells, once nothing is left). Only the
    // break box is looked at, unless something fell
    const empty = !t.brk.pieces.length, all = empty || fell, rr = u / (t.at.scale ?? 1);
    const A = this.cell(Math.max(t.lo[0]!, all ? -Infinity : b[0]!), Math.max(t.lo[1]!, all ? -Infinity : b[1]!), Math.max(t.lo[2]!, all ? -Infinity : b[2]!));
    const B = this.cell(Math.min(t.hi[0]!, all ? Infinity : b[3]!), Math.min(t.hi[1]!, all ? Infinity : b[4]!), Math.min(t.hi[2]!, all ? Infinity : b[5]!));
    const r: Region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let K = A[2]; K <= B[2]; K++) for (let I = A[0]; I <= B[0]; I++) {
      const ch = this.chunkAt(I, K);
      if (!ch) continue;
      if (ch.pending) this.ensure(ch);
      for (let J = Math.max(ch.J0, A[1]); J <= Math.min(B[1], ch.J0 + ch.m.ny - 1); J++) {
        const ci = ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN), o = ch.occ[ci];
        if (o !== 3 && o !== 4 && o !== 5) continue;
        const l = toLocal(t.at, W0[0] + (I + 0.5) * u, W0[1] + (J + 0.5) * u, W0[2] + (K + 0.5) * u);
        // (a tree that went over left nothing above the cut: only which cells were its own is asked)
        const near = toppled !== null && l[1] > toppled + 0.4 ? (t.brk.nearBy(l[0], l[1], l[2]) ? 2 : 0) : t.brk.stuffNear(l[0], l[1], l[2], rr);
        if (!near || (!empty && near === 1)) continue; // not its cell, or some of it is still there
        ch.occ[ci] = 0;
        r[0] = Math.min(r[0], I); r[1] = Math.min(r[1], J); r[2] = Math.min(r[2], K); r[3] = Math.max(r[3], I + 1); r[4] = Math.max(r[4], J + 1); r[5] = Math.max(r[5], K + 1);
      }
    }
    if (r[3] > r[0]) this.refreshAO(r);
  }

  /** was (I, J, K) ground when the world was made, dug out since or not? */
  private madeGround(I: number, J: number, K: number) {
    const ch = this.chunkAt(I, K);
    return ch ? J < ch.top0[(K - ch.ck * this.CN) * this.CN + (I - ch.ci * this.CN)]! : !!this.scene.stream && J < this.bareTop(I, K);
  }

  /**
   * Whether one connected part of a built thing is still held. A part with something under it (ground, or another
   * built thing) needs something under it still; one that only ever hung or leaned needs to touch something still.
   * One that never touched anything (a float's deck) had nothing to lose, and stays. (A part cut off always has the
   * cut beside it, so it counts as having touched.)
   */
  private holds(t: Thing, built: readonly Thing[]) {
    const m = 0.2, others = built.filter((o) => o !== t && !o.gone && overlaps(o, t.lo, t.hi, m));
    return (faces: Faces) => {
      const c = Math.cos(t.at.yaw), sn = Math.sin(t.at.yaw), k = t.at.scale ?? 1, sm = t.brk.shell.smin * k;
      let under = false, underNow = false, any = false, anyNow = false;
      faces((x, y, z, below, gone) => {
        const wx = t.at.x + (x * c + z * sn) * k, wy = t.at.y + y * k, wz = t.at.z + (-x * sn + z * c) * k;
        const [I, J, K] = this.cell(wx, wy, wz);
        let now = this.occAt(I, J, K) === 1, ever = now || gone || (below && this.madeGround(I, J, K));
        if (!now) for (const o of others) {
          if (wx < o.lo[0]! - sm || wx > o.hi[0]! + sm || wy < o.lo[1]! - sm || wy > o.hi[1]! + sm || wz < o.lo[2]! - sm || wz > o.hi[2]! + sm) continue;
          const l = toLocal(o.at, wx, wy, wz);
          if (!o.brk.nearBy(l[0], l[1], l[2])) continue;
          const v = o.brk.stuffNear(l[0], l[1], l[2], sm / 2 / (o.at.scale ?? 1));
          if (v) ever = true;
          if (v === 1) { now = true; break; }
        }
        if (below) { under ||= ever; underNow ||= now; }
        any ||= ever; anyNow ||= now;
        return underNow;
      });
      return under ? underNow : !any || anyNow;
    };
  }

  /** after a break in box `b`: built things that stood on or hung from what is gone fall, and then what was on them */
  private unhold(b: number[], fly: boolean, built: readonly Thing[], struck: readonly Thing[], redo: Set<Chunk>) {
    const mid = [(b[0]! + b[3]!) / 2, (b[1]! + b[4]!) / 2, (b[2]! + b[5]!) / 2], reach = Math.max(b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!) / 2 + 0.15;
    // (the one thing struck has just been asked; with more than one, each may have been holding another)
    const queue = built.filter((t) => {
      if (t.gone || (struck.length === 1 && struck[0] === t) || !overlaps(t, b, b.slice(3), 0.15)) return false;
      const l = toLocal(t.at, mid[0]!, mid[1]!, mid[2]!);
      return t.brk.stuffNear(l[0], l[1], l[2], reach / (t.at.scale ?? 1)) !== 0;
    });
    // (what stands on a thing that was struck and lost a part may be far from the blow)
    for (const s of struck) for (const t of built) if (t !== s && !t.gone && !queue.includes(t) && overlaps(t, s.lo, s.hi, 0.05) && s.brk.fallCaps.length) queue.push(t);
    let any = false;
    for (let n = 0; n < queue.length && n < 80; n++) {
      const t = queue[n]!, falling = t.brk.collapse(this.holds(t, built));
      if (!falling.length) continue;
      any = true;
      if (fly) this.flying.drop(falling, t.at, Math.max(0.3, 4 * t.brk.shell.smin), 1.1, t.brk.fallCaps);
      this.afterLoss(t, b, true, null, redo);
      for (const o of built) if (o !== t && !o.gone && !queue.includes(o, n + 1) && overlaps(o, t.lo, t.hi, 0.05)) queue.push(o);
    }
    return any;
  }

  /** a tree's trunk is cut through, nothing having been cut out of it higher up than `top` (its own space): it goes over whole */
  private topple(t: Thing, falling: readonly Piece[], top: number) {
    let low = Infinity, high = -Infinity;
    for (const p of falling) for (let i = 0; i < p.t.length; i += 7) { high = Math.max(high, p.t[i + 1]!); if (this.timber.isWood(p.t[i + 3]!, p.t[i + 4]!, p.t[i + 5]!)) low = Math.min(low, p.t[i + 1]!); }
    if (low === Infinity && falling.length) { this.timber.scatter(t.brk.shell, t.at, top); return true; } // (brush: only leaves and twigs)
    if (low > top + 0.3 || high < t.brk.shell.hi[1]! - 0.5) return false; // (a bough, not the trunk)
    const a = Math.random() * 6.28;
    const fell = this.timber.fell(t.brk.shell, t.at, low + 0.01, this.fallWay ?? [Math.cos(a), Math.sin(a)], () => t.home !== null); if (fell) this.toppled.add(t);
    return fell;
  }

  /** what stands on ground that can be reshaped, by its kind: where its scene put it, where it is now, its parts */
  get standing(): readonly { kind: string; from: Placement; at: Placement | null; parts: readonly Part[]; things: readonly Thing[] }[] { return this.stands; }
  /** trees the axe has just felled (a game takes them from here) */
  felled: Thing[] = [];
  /** what is left standing of those */
  stumps = new WeakSet<Thing>();
  /** the ones that went over whole (Scene.topples), and lie there to be chopped up */
  toppled = new WeakSet<Thing>();
  /** axe blows each tree has taken */
  private chops = new Map<Thing, number>();
  /** a cell's place in its chunk's lists */
  private cellIn(ch: Chunk, [I, J, K]: readonly [number, number, number]) { return ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN); }
  /** is this cell part of a fallen trunk? */
  isLog(cell: readonly [number, number, number]) { const ch = this.chunkAt(cell[0], cell[2]); return !!ch && this.timber.holds(ch, this.cellIn(ch, cell)); }
  /**
   * One swing of the axe at a hit cell, `d` being the look direction. A tree takes a notch that deepens with each
   * blow (12 cm a blow, from the side you face); the third blow cuts clean through at that height and what is
   * above falls over. On a trunk that lies felled (timber.ts) each blow cuts a length off. Anything that is not a tree only takes a thunk: null.
   */
  chop(hit: Hit, d: number[]): "notch" | "felled" | "log" | null {
    const log = this.chunkAt(hit.cell[0], hit.cell[2]);
    if (log && this.timber.chop(log, this.cellIn(log, hit.cell))) return "log";
    const t = this.thingAt(hit.cell);
    if (!t || cutsOf(t.kind) !== "tree") return null;
    const n = (this.chops.get(t) ?? 0) + 1, u = this.u, whole = !!this.scene.topples, old = /^tree-old/.test(t.kind); let felled = n >= (old ? 8 : 3); // (an old giant is a job of work)
    this.chops.set(t, felled ? 0 : n);
    const c = [0, 1, 2].map((k) => W0[k]! + (hit.cell[k]! + 0.5) * u);
    const a = Math.abs(d[0]!) > Math.abs(d[2]!) ? 0 : 2, o = 2 - a, s = Math.sign(d[a]!) || 1;
    const h = Math.max(0.1, u / 2 + 0.01), depth = felled ? 1.2 : Math.max(0.12 * n, u), half = felled ? (old ? 4 : whole ? 2 : 0.6) : Math.max(old ? 0.55 : 0.3, u);
    const b = [0, 0, 0, 0, 0, 0], p = c[a]! - s * Math.max(0.06, u / 2), q = c[a]! + s * depth;
    b[a] = Math.min(p, q); b[a + 3] = Math.max(p, q); b[o] = c[o]! - half; b[o + 3] = c[o]! + half; b[1] = c[1]! - h; b[4] = c[1]! + h;
    if (felled && whole) b[a] = c[a]! - half, b[a + 3] = c[a]! + half; // (right through, wherever the blow landed: a stout trunk is not left standing on a sliver)
    const before = this.flying.bits.length, stood = this.timber.last;
    const l = Math.hypot(d[0]!, d[2]!) || 1, dx = d[0]! / l, dz = d[2]! / l;
    this.fallWay = [dx, dz]; const bit = this.breakThings(b, true, t); this.fallWay = null;
    if (!bit) return null;
    if (this.timber.last !== stood) felled = true; // (a thin stem goes at the first blow or two)
    this.edits.push({ op: "cut", box: b, cuts: "tree" });
    // a felled tree topples away from the axe: the biggest lump that just started falling tips that way
    let top: (typeof this.flying.bits)[number] | null = null;
    for (let i = before; i < this.flying.bits.length; i++) { const f = this.flying.bits[i]!; if (!top || f.t.length > top.t.length) top = f; }
    if (felled && top && !this.scene.topples) {
      top.wx = dz * 1.1; top.wz = -dx * 1.1; top.wy *= 0.3; top.vx = dx * 0.4; top.vz = dz * 0.4;
    }
    if (felled) { const f = this.stumps.has(t) ? null : this.gives?.(t.kind); if (f) this.windfall[f.item] = (this.windfall[f.item] ?? 0) + f.n; this.felled.push(t); this.stumps.add(t); }
    return felled ? "felled" : "notch";
  }
  /**
   * One sweep of the scythe from where the player stands, facing `yaw`: in an arc about 1.6 m out and 110° wide,
   * crops and flowers are cut through in a thin band a hand above the soil; each stalk cut topples over (a field of
   * single stalks, see stalks.ts) and the stubble stays. True when it reached anything.
   */
  /**
   * A sword's slash from the eye along `d` (unit): a blade-thin sheet out to 1.8 m, 140° wide, across the swing
   * (its normal `n` is the camera's up as you swing). Everything smooth that it crosses is cut through: crops lose
   * their stalks, trees, fences, the house and the truck are cut and whatever is cut off falls. The ground and
   * placed blocks are left alone. True when it reached anything.
   */
  slash(eye: number[], d: number[], n: number[]) { return this.slashSlab([...eye, ...d, ...n], true); }
  private slashSlab(sl: number[], fly: boolean) {
    const [ex, ey, ez, dx, dy, dz, nx, ny, nz] = sl as [number, number, number, number, number, number, number, number, number];
    const R1 = 1.8, half = Math.max(0.05, this.u * 0.55), cosA = Math.cos(1.22);
    const b = [ex - R1, ey - R1, ez - R1, ex + R1, ey + R1, ez + R1];
    const inSheet = (x: number, y: number, z: number) => {
      const px = x - ex, py = y - ey, pz = z - ez, h = px * nx + py * ny + pz * nz;
      if (h > half || h < -half) return false;
      const r = Math.hypot(px, py, pz);
      return r >= 0.3 && r <= R1 && px * dx + py * dy + pz * dz >= r * cosA && y > heightAt(x, z) + 0.05;
    };
    const mown = fly && this.cutGrass(b, inSheet);
    if (!this.breakThings(b, fly, undefined, inSheet)) return mown;
    if (fly) this.edits.push({ op: "cut", box: b, slab: sl.slice() });
    return true;
  }

  /** what a thing gives when its cut pieces are gathered */
  /** how many cut stalks count as one in the bag (a game with prices sets a handful: a swing cuts dozens) */
  sheaf = 1; private stalksCut = 0;
  private tagBits(t: Thing) {
    const name = gatherName(t.kind), wild = t.crop ? this.gives?.(t.kind) : undefined;
    if (wild !== undefined) { // (a plant of the wild: its worth is spread over its stalks)
      const each = wild ? wild.n / t.crop!.stalks!.length : 0;
      for (const b of this.flying.bits) if (!b.src) { b.src = wild?.item ?? name; b.amt = wild ? this.share(wild.item, each) : 0; }
      return;
    }
    // a stalk is one; a lump is worth more the bigger it is (a felled tree's top is a dozen wood, a chip is one)
    const nothing = /^meadow-green/.test(t.kind); // (ferns and reeds: cut like flowers, but none are among them)
    for (const b of this.flying.bits) if (!b.src) { b.src = name; b.amt = nothing ? 0 : b.stick ? (++this.stalksCut % this.sheaf ? 0 : 1) : Math.max(1, Math.round(b.r * 4)); }
  }
  /**
   * Pieces that were cut off and have come to rest within reach of the player fly to them and are counted: wood
   * from trees, wheat, flowers, straw, planks, scrap. Call every frame with the player's feet; returns what
   * arrived this frame (name → how many).
   */
  gather(px: number, py: number, pz: number, dt: number, reach = 3) {
    const got = this.windfall, keep: typeof this.flying.bits = []; this.windfall = {};
    for (const b of this.flying.bits) {
      const g = b as Gatherable;
      if (b.src && b.still && !g.lie) { g.lie = 1; b.life = Math.max(b.life, b.age + 15); } // cut things lie a while, to be picked up
      if (b.src && !g.pull && b.still && b.age > 0.6 && Math.hypot(b.x - px, b.z - pz) < reach && Math.abs(b.y - py) < 2.5) {
        g.pull = 1; b.life = Math.max(b.life, b.age + 3); // it no longer fades where it lies
      }
      if (g.pull) {
        // up in a little arc and in to the chest, faster as it comes, turning
        g.pull += dt;
        const tx = px, ty = py + 1.05, tz = pz, dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, d = Math.hypot(dx, dy, dz);
        const sp = Math.min(d, (2 + g.pull * 9) * dt);
        b.x += (dx / d) * sp; b.z += (dz / d) * sp; b.y += (dy / d) * sp + Math.max(0, 0.5 - g.pull) * 3 * dt;
        b.ay += 7 * dt; b.ax += 3 * dt;
        if (d < 0.35 || g.pull > 2.5) { if (b.amt !== 0) got[b.src!] = (got[b.src!] ?? 0) + (b.amt ?? 1); this.flying.tris -= b.t.length / 7 / 3; continue; }
      }
      keep.push(b);
    }
    this.flying.bits = keep;
    return got;
  }

  /** an animal eats the low plant that grows at (x, z), down to the stubble: nothing falls, and it grows back like what is mown. True when there was one */
  nibble(x: number, z: number): boolean {
    const t = this.things.find((o) => o.crop && !o.gone && o.mown === undefined && cutsOf(o.kind) === "crop" && Math.abs(o.at.x - x) < 0.15 && Math.abs(o.at.z - z) < 0.15); if (!t) return false;
    if (!this.breakThings([t.lo[0]!, t.at.y + 0.08, t.lo[2]!, t.hi[0]!, t.hi[1]! + 0.1, t.hi[2]!], false, t)) return false;
    t.mown = NaN; return true;
  }
  /** does a field of `kind` ("wheat") stand within r of (x, z)? `begun`: one that has been cut into counts too */
  fieldNear(kind: string, x: number, z: number, r: number, begun = false) {
    return this.things.some((t) => t.crop && !t.gone && (begun || t.mown === undefined) && t.kind.startsWith(kind) && Math.hypot(Math.max(t.lo[0]! - x, 0, x - t.hi[0]!), Math.max(t.lo[2]! - z, 0, z - t.hi[2]!)) < r);
  }
  /** mow an arc in front of (x, z) facing yaw, out to `reach` m (the scythe 1.6, the sickle about 1) */
  mow(x: number, z: number, yaw: number, reach = 1.6) { return this.mowArc([x, z, yaw], true, reach); }
  private mowArc([x, z, yaw]: [number, number, number], fly: boolean, R1 = 1.6) {
    const R0 = 0.35, HALF_ARC = 0.95, TALL = Math.max(0.12, this.u * 1.2), fx = -Math.sin(yaw), fz = -Math.cos(yaw), cosA = Math.cos(HALF_ARC);
    const low = (x: number, z: number) => Math.max(heightAt(x, z), SCENE.waterY - 0.08); // (over water, what stands out of it or lies on it)
    let g0 = Infinity, g1 = -Infinity;
    for (let a = -HALF_ARC; a <= HALF_ARC + 1e-6; a += HALF_ARC / 3) for (const r of [R0, R1]) {
      const g = low(x - Math.sin(yaw + a) * r, z - Math.cos(yaw + a) * r); g0 = Math.min(g0, g); g1 = Math.max(g1, g);
    }
    const b = [x - R1, g0 + 0.07, z - R1, x + R1, g1 + 0.07 + TALL, z + R1];
    // the arc: between R0 and R1 out, within the swing's angle, and above a hand's height over the ground there
    const inArc = (wx: number, wy: number, wz: number) => {
      const dx = wx - x, dz = wz - z, r = Math.hypot(dx, dz);
      if (r < R0 || r > R1 || dx * fx + dz * fz < r * cosA) return false;
      const g = low(wx, wz) + 0.07;
      return wy >= g && wy < g + TALL;
    };
    const mown = fly && this.cutGrass(b, inArc);
    if (!this.breakThings(b, fly, "crop", inArc)) return mown;
    if (fly) this.edits.push({ op: "cut", box: b, cuts: "crop", arc: [x, z, yaw], reach: R1 });
    return true;
  }
  /**
   * Mown wheat, grass and flowers stand again `after` seconds of the caller's clock, once nobody is within `away` m to
   * see it: one thing a call (call it now and then). What was cleared for good (`cut`: a patch dug in it) stays clear.
   */
  regrow(now: number, after: number, away: number, people: readonly { x: number; z: number }[]) {
    this.grass?.regrow(now, after, away, people);
    for (const t of this.things) {
      if (t.mown === undefined || t.gone) continue;
      if (Number.isNaN(t.mown)) t.mown = now; // (the clock is the caller's: mown since it last asked)
      if (now - t.mown < after || people.some((p) => p.x > t.lo[0]! - away && p.x < t.hi[0]! + away && p.z > t.lo[2]! - away && p.z < t.hi[2]! + away)) continue;
      const over = (b: number[]) => b[0]! < t.hi[0]! && b[3]! > t.lo[0]! && b[2]! < t.hi[2]! && b[5]! > t.lo[2]!;
      this.edits = this.edits.filter((e) => !(e.op === "cut" && e.arc && over(e.box)));
      t.mown = undefined; t.field = new Field(t.crop!.tris, t.crop!.stalks!); t.mesh = null; t.area = undefined;
      // its stalks fill their cells again
      const u = this.u, rr = u / (t.at.scale ?? 1), A = this.cell(t.lo[0]!, t.lo[1]!, t.lo[2]!), B = this.cell(t.hi[0]!, t.hi[1]!, t.hi[2]!);
      for (let K = A[2]; K <= B[2]; K++) for (let I = A[0]; I <= B[0]; I++) {
        const ch = this.chunkAt(I, K); if (!ch) continue;
        if (ch.pending) this.ensure(ch);
        for (let J = Math.max(0, A[1]); J <= Math.min(B[1], ch.m.ny - 1); J++) {
          const ci = (J * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN);
          if (ch.occ[ci]) continue;
          const l = toLocal(t.at, W0[0] + (I + 0.5) * u, W0[1] + (J + 0.5) * u, W0[2] + (K + 0.5) * u);
          if (t.field.stuffNear(l[0], l[1], l[2], rr / 2) === 1) ch.occ[ci] = 4;
        }
      }
      t.field = undefined; this.compose(t.home!); this.refreshAO([A[0], A[1], A[2], B[0] + 1, B[1] + 1, B[2] + 1]);
      for (const e of this.edits) if (e.op === "cut" && !e.arc && e.cuts !== "tree" && over(e.box)) { if (e.slab) this.slashSlab(e.slab, false); else this.breakThings(e.box, false, e.cuts ?? t); }
      return true;
    }
    return false;
  }
  /** the smooth thing a hit cell belongs to (nearest by its stuff), if any */
  thingAt(cell: [number, number, number]) {
    for (const t of this.things) if (this.isAt(t, cell)) return t;
    for (const t of this.things) if (this.isAt(t, cell, 1.75)) return t; // (a cell that a round trunk only just touches)
    return null;
  }

  /** is this thing the one (or one of those) in a cell? `near`: how far from the cell's middle to look, in cells */
  isAt(t: Thing, cell: [number, number, number], near = 1) {
    const u = this.u, x = W0[0] + (cell[0] + 0.5) * u, y = W0[1] + (cell[1] + 0.5) * u, z = W0[2] + (cell[2] + 0.5) * u;
    if (t.gone || x < t.lo[0]! - u || x > t.hi[0]! + u || y < t.lo[1]! - u || y > t.hi[1]! + u || z < t.lo[2]! - u || z > t.hi[2]! + u) return false;
    const l = toLocal(t.at, x, y, z);
    return t.brk.stuffNear(l[0], l[1], l[2], (u * near) / (t.at.scale ?? 1)) === 1;
  }

  /** a crop: the stalks the box crosses are cut there, and what is above each cut topples over on its own */
  private cutField(t: Thing, b: number[], lo: number[], hi: number[], inside: (x: number, y: number, z: number) => boolean, fly: boolean) {
    const fallen = t.field!.cut(lo, hi, inside);
    if (!fallen.length) return false;
    if (fly) for (const f of fallen) {
      const ends = place([...f.bottom, 0, 0, 0, 1, ...f.top, 0, 0, 0, 1], t.at);
      this.flying.topple(place(f.t, t.at), [ends[0]!, ends[1]!, ends[2]!], [ends[7]!, ends[8]!, ends[9]!]);
    }
    t.mesh = thingMesh(t); t.area = undefined; this.compose(t.home!);
    // the cells around the cut stalks that no stalk reaches any more are empty now: stalks lean a little, so
    // look a little past the box sideways, and all the way up
    const u = this.u, rr = u / (t.at.scale ?? 1);
    const A = this.cell(Math.max(t.lo[0]!, b[0]! - 0.3), t.lo[1]!, Math.max(t.lo[2]!, b[2]! - 0.3));
    const B = this.cell(Math.min(t.hi[0]!, b[3]! + 0.3), t.hi[1]!, Math.min(t.hi[2]!, b[5]! + 0.3));
    const r: Region = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let K = A[2]; K <= B[2]; K++) for (let I = A[0]; I <= B[0]; I++) {
      const ch = this.chunkAt(I, K);
      if (!ch) continue;
      if (ch.pending) this.ensure(ch);
      for (let J = Math.max(ch.J0, A[1]); J <= Math.min(B[1], ch.J0 + ch.m.ny - 1); J++) {
        const ci = ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN), o = ch.occ[ci];
        if (o !== 3 && o !== 4 && o !== 5) continue;
        const l = toLocal(t.at, W0[0] + (I + 0.5) * u, W0[1] + (J + 0.5) * u, W0[2] + (K + 0.5) * u);
        if (t.field!.stuffNear(l[0], l[1], l[2], rr / 2) !== 2) continue;
        ch.occ[ci] = 0;
        r[0] = Math.min(r[0], I); r[1] = Math.min(r[1], J); r[2] = Math.min(r[2], K); r[3] = Math.max(r[3], I + 1); r[4] = Math.max(r[4], J + 1); r[5] = Math.max(r[5], K + 1);
      }
    }
    if (r[3] > r[0]) this.refreshAO(r);
    return true;
  }

  /** false when the region would trap the player */
  placeRegion(r: Region, rgb: [number, number, number], body?: { x: number; y: number; z: number; r: number; h: number }) {
    const b = this.toMetres(r);
    if (body && body.x + body.r > b[0]! && body.x - body.r < b[3]! && body.z + body.r > b[2]! && body.z - body.r < b[5]! && body.y + body.h > b[1]! && body.y < b[4]!) return false;
    this.edits.push({ op: "place", box: b, rgb });
    this.apply(r, encode(rgb[0], rgb[1], rgb[2], STEPS)); this.refreshAO(r);
    this.water.displace(r); // a block set in water pushes it up
    return true;
  }

  /** the one edit: carve the region out of every chunk it touches, then (key > 0) fill it with one box */
  private apply(r: Region, key: number) {
    const { CN } = this, redo = new Set<Chunk>();
    for (let ck = Math.max(0, Math.floor(r[2] / CN)); ck <= Math.min(this.ncz - 1, Math.floor((r[5] - 1) / CN)); ck++)
      for (let ci = Math.max(0, Math.floor(r[0] / CN)); ci <= Math.min(this.nc - 1, Math.floor((r[3] - 1) / CN)); ci++) {
        const ch = this.chunk(ci, ck), b = ch?.J0 ?? 0;
        if (!ch) continue;
        this.ensure(ch);
        const x0 = Math.max(0, r[0] - ci * CN), x1 = Math.min(CN, r[3] - ci * CN), z0 = Math.max(0, r[2] - ck * CN), z1 = Math.min(CN, r[5] - ck * CN);
        const y0 = Math.max(key ? 0 : 1, r[1] - b); // never dig out the bottom layer of the world
        let y1 = Math.min(this.NY, r[4]) - b;
        if (key) this.grow(ch, y1); else y1 = Math.min(y1, ch.m.ny);
        if (x0 >= x1 || y0 >= y1 || z0 >= z1) continue;
        const gone = carve(ch.m.boxes, x0, y0, z0, x1, y1, z1);
        if (key) ch.m.boxes.push({ x0, y0, z0, x1, y1, z1, c: key });
        for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) {
          const row = (y * CN + z) * CN;
          if (key) ch.occ.fill(1, row + x0, row + x1);
          else for (let x = x0; x < x1; x++) if (ch.occ[row + x] < 3) ch.occ[row + x] = 0; // smooth things clear their own cells
        }
        if (!key && gone.length) this.debris.throwBoxes(ch.m, gone, HERE, 12, 0.8, STEPS);
        if (key || gone.length) {
          redo.add(ch);
          // a seam face of the next chunk shows (or hides) when the edit reaches this chunk's edge
          for (const [on, a, b] of [[x0 === 0, ci - 1, ck], [x1 === CN, ci + 1, ck], [z0 === 0, ci, ck - 1], [z1 === CN, ci, ck + 1]] as const) { const n = on ? this.chunk(a, b) : null; if (n) redo.add(n); }
        }
      }
    for (const ch of redo) this.remesh(ch);
  }
  /** make room above a chunk's current top, `y1` in its own rows (cells are stored y-major, so the old layers copy straight over) */
  private grow(ch: Chunk, y1: number) {
    const need = Math.min(this.NY - ch.J0, y1 + HEAD);
    if (need <= ch.m.ny) return;
    const occ = new Uint8Array(this.CN * need * this.CN); occ.set(ch.occ); ch.occ = occ; ch.m.ny = need;
  }

  /** a part's doors and lamps, where one copy of it stands */
  private fit(part: Part, at: Placement, to?: Stand["fits"]) {
    const l0 = this.lights.length, s0 = this.seats.length;
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), sc = at.scale ?? 1;
    const P = (p: readonly number[]) => [at.x + (p[0]! * c + p[2]! * sn) * sc, at.y + p[1]! * sc, at.z + (-p[0]! * sn + p[2]! * c) * sc];
    this.doors.push(...this.doorsAt(part.fit!.doors ?? [], at));
    for (const l of part.fit!.lights ?? []) {
      const b = l.box, xs: number[] = [], zs: number[] = [];
      for (const x of [b[0]!, b[3]!]) for (const z of [b[2]!, b[5]!]) { const q = P([x, 0, z]); xs.push(q[0]!); zs.push(q[2]!); }
      this.lights.push({ p: P(l.p), k: l.k, night: l.night, rgb: l.rgb, glass: l.glass, ...(l.fixed ? { fixed: true } : {}), yaw: at.yaw, box: [Math.min(...xs), at.y + b[1]! * sc, Math.min(...zs), Math.max(...xs), at.y + b[4]! * sc, Math.max(...zs)] });
    }
    for (const s of part.fit!.seats ?? [])
      this.seats.push({ p: P(s.p), hx: s.hx * sc, hz: s.hz * sc, h: s.h * sc, kind: s.kind, yaw: at.yaw, face: s.face === undefined ? undefined : s.face + at.yaw });
    to?.lights.push(...this.lights.slice(l0)); to?.seats.push(...this.seats.slice(s0));
  }
  /** the doors of one building, the leaves of its double doors tied together */
  private doorsAt(specs: readonly DoorSpec[], at: Placement) {
    const l = specs.map((s) => this.doorAt(s, at));
    specs.forEach((s, i) => { const a = l[i]!, b = l[i + 1]; if (s.pair && b) { a.mate = b; b.mate = a; } });
    return l;
  }
  private doorAt(d: DoorSpec, at: Placement): Door {
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), sc = at.scale ?? 1;
    const V = (v: readonly number[]) => [v[0]! * c + v[2]! * sn, 0, -v[0]! * sn + v[2]! * c], q = V(d.p);
    return { p: [at.x + q[0]! * sc, at.y + d.p[1]! * sc, at.z + q[2]! * sc], a: V(d.a), n: V(d.n), w: d.w * sc, h: d.h * sc, tris: leafTris(d.w * sc, d.h * sc, d.rgb), t: 0, open: false, cells: [] };
  }
  /** doors of the buildings the game draws itself (your house, its sheds), hung in the world's list after its own */
  private hung: Door[] = [];
  /** which building's which door each of them is */
  private hungAs: string[] = [];
  private doorsNew = false;
  /**
   * Hang the game's doors in place of the ones it hung before. A building's doors (its `key`) stand as they stood; new
   * ones stand `open` or shut, and a door with someone in its way (`inWay`: put back there by a save) stands open.
   */
  hang(sets: readonly Hanging[], inWay?: (d: Door) => boolean) {
    const was = new Map(this.hung.map((d, i) => [this.hungAs[i]!, d.open]));
    for (const d of this.hung) if (d.cells.length) this.unshut(d);
    this.doors = this.doors.filter((d) => !this.hung.includes(d));
    this.hung = []; this.hungAs = [];
    for (const s of sets) this.doorsAt(s.doors, s.at).forEach((d, i) => {
      const as = `${s.key}:${i}`;
      d.open = was.get(as) ?? s.open ?? false; this.hung.push(d); this.hungAs.push(as);
    });
    if (inWay) for (const d of this.hung) if (!d.open && inWay(d)) { d.open = true; if (d.mate) d.mate.open = true; }
    for (const d of this.hung) { this.doors.push(d); d.t = d.open ? 1 : 0; if (d.open) this.passage(d); else this.shut(d); }
    this.doorsNew = true;
  }
  /** a shut door's leaf fills its cells (solid smooth, 3), so it can't be walked through */
  private shut(d: Door) {
    const x = [d.p[0]!, d.p[0]! + d.a[0]! * d.w, d.p[0]! - d.n[0]! * 0.05], z = [d.p[2]!, d.p[2]! + d.a[2]! * d.w, d.p[2]! - d.n[2]! * 0.05];
    const lo = this.cell(Math.min(...x) + 1e-4, d.p[1]! + 0.05, Math.min(...z) + 1e-4), hi = this.cell(Math.max(...x) - 1e-4, d.p[1]! + d.h - 0.05, Math.max(...z) - 1e-4);
    d.cells = [];
    for (let K = lo[2]; K <= hi[2]; K++) for (let I = lo[0]; I <= hi[0]; I++) {
      const ch = this.chunkAt(I, K);
      if (!ch) continue;
      this.grow(ch, hi[1] + 1 - ch.J0); // (not ensure: a smooth thing's cells made later leave the door's alone)
      for (let J = Math.max(lo[1], ch.J0); J <= hi[1]; J++) {
        const i = ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN);
        if (!ch.occ[i]) { ch.occ[i] = 3; d.cells.push({ ch, i }); }
      }
    }
  }
  private unshut(d: Door) { for (const c of d.cells) if (c.ch.occ[c.i] === 3) c.ch.occ[c.i] = 0; d.cells = []; this.passage(d); }
  /**
   * An open doorway is clear to walk through: every cell whose middle lies in the opening (across the leaf's width,
   * from a little outside the wall to a little inside the room, above the threshold) is emptied. On a coarse grid
   * the frame, the reveals and the hinge side of the leaf are only a few centimetres into the opening, but each
   * fills a whole cell, and a 1 m door left a gap no wider than the body. (Their faces are still drawn: only
   * walking and aiming go through those slivers.)
   */
  private passage(d: Door) {
    const { u } = this, A0 = -0.04, A1 = d.w + 0.04, N0 = -0.45, N1 = 0.25, Y0 = d.p[1]! + 0.04, Y1 = d.p[1]! + d.h;
    const xs: number[] = [], zs: number[] = [];
    for (const a of [A0, A1]) for (const n of [N0, N1]) { xs.push(d.p[0]! + d.a[0]! * a + d.n[0]! * n); zs.push(d.p[2]! + d.a[2]! * a + d.n[2]! * n); }
    const lo = this.cell(Math.min(...xs), Y0, Math.min(...zs)), hi = this.cell(Math.max(...xs), Y1, Math.max(...zs));
    for (let K = lo[2]; K <= hi[2]; K++) for (let I = lo[0]; I <= hi[0]; I++) {
      const ch = this.chunkAt(I, K);
      if (!ch) continue;
      this.ensure(ch); // (its things' cells first, or they would fill the doorway again later)
      const x = W0[0] + (I + 0.5) * u - d.p[0]!, z = W0[2] + (K + 0.5) * u - d.p[2]!;
      const a = x * d.a[0]! + z * d.a[2]!, n = x * d.n[0]! + z * d.n[2]!;
      if (a < A0 || a > A1 || n < N0 || n > N1) continue;
      for (let J = lo[1]; J <= hi[1]; J++) {
        const y = W0[1] + (J + 0.5) * u;
        if (y < Y0 || y > Y1 || J < ch.J0 || J - ch.J0 >= ch.m.ny) continue;
        const i = ((J - ch.J0) * this.CN + (K - ch.ck * this.CN)) * this.CN + (I - ch.ci * this.CN);
        if (ch.occ[i] === 3) ch.occ[i] = 0;
      }
    }
  }
  /** open a shut door, shut an open one, both leaves of a double one (it swings over SWING_S seconds: see stepDoors) */
  toggleDoor(d: Door) { const open = !d.open; for (const l of d.mate ? [d, d.mate] : [d]) { l.open = open; if (open) this.unshut(l); } }
  /** is a body with its feet at (x, y, z) in a door's opening, where the shut leaf would be? */
  inDoorway(d: Door, x: number, y: number, z: number) {
    const dx = x - d.p[0]!, dz = z - d.p[2]!, a = dx * d.a[0]! + dz * d.a[2]!, n = dx * d.n[0]! + dz * d.n[2]!, R = 0.3 + this.u;
    return a > -0.27 && a < d.w + 0.27 && Math.abs(n) < R && y > d.p[1]! - 1.6 && y < d.p[1]! + d.h;
  }
  /** the door to open or shut from (x, y, z) (the feet), facing `yaw`: the nearest within reach, the one ahead first */
  doorNear(x: number, y: number, z: number, yaw: number, reach = 2) {
    let best: Door | null = null, bs = Infinity;
    for (const d of this.doors) {
      const dx = d.p[0]! + d.a[0]! * d.w / 2 - x, dz = d.p[2]! + d.a[2]! * d.w / 2 - z, r = Math.hypot(dx, dz);
      if (r > reach || Math.abs(d.p[1]! - y) > 1) continue;
      const s = r - 0.6 * (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / Math.max(r, 0.01);
      if (s < bs) { bs = s; best = d; }
    }
    return best;
  }
  /**
   * Swing the doors that are moving; true while any moved (their mesh needs making again). A door about to shut on
   * someone (`inWay`) swings open again.
   */
  stepDoors(dt: number, inWay?: (d: Door) => boolean) {
    let moved = this.doorsNew;
    this.doorsNew = false;
    for (const d of this.doors) {
      const goal = d.open ? 1 : 0;
      if (d.t === goal) continue;
      d.t = goal > d.t ? Math.min(1, d.t + dt / SWING_S) : Math.max(0, d.t - dt / SWING_S);
      if (d.t === 0) { if (inWay?.(d)) { d.t = 0.01; for (const l of d.mate ? [d, d.mate] : [d]) { l.open = true; this.unshut(l); } } else this.shut(d); }
      moved = true;
    }
    return moved;
  }
  stats() {
    let boxes = 0, tris = 0, cells = 0;
    for (const ch of this.chunks) { boxes += ch.m.boxes.length; tris += ch.vox.length / 21; cells += ch.occ.length; for (const t of ch.things) tris += t.mesh ? t.mesh.length / 21 : t.tris; }
    return { chunks: this.chunks.length, boxes, tris, cellsMB: cells / 1e6, floorCm: Math.round(this.u * 100), buildMs: Math.round(this.buildMs) };
  }
}

/** the top of the highest cut made in a thing so far (its own space) */
function cutTop(b: Breakable) { let j = -Infinity; for (const k of b.cut) j = Math.max(j, (Math.floor(k / 1024) % 1024) - 512); return (j + 1) * b.shell.smin; }

/** the doors of one building the game draws (World.hang): `open`, how they stand at first */
export type Hanging = { key: string; doors: readonly DoorSpec[]; at: Placement; open?: boolean };
const NOTHING = new Float32Array(0);
type Gatherable = { pull?: number; lie?: number };
/** what a kind of thing gives when gathered */
function gatherName(kind: string) {
  if (/^(spruce|oak|birch|pine|cypress|olive|tree-)/.test(kind)) return "Wood";
  if (/^(house|church|fountain|tower|windmill|bench)/.test(kind)) return "Stone";
  if (/^piece-(footing|stonewall)/.test(kind)) return "Stone";
  if (/^wheat/.test(kind)) return "Wheat";
  if (/^meadow/.test(kind)) return "Flowers";
  if (/^melon/.test(kind)) return "Melons";
  if (/^hay/.test(kind)) return "Straw";
  if (/^truck/.test(kind)) return "Scrap";
  return "Planks";
}

/** a region as a ghost: its twelve edges as thin bars (7 floats/vertex), so it marks the spot without hiding it */
export function ghostMesh(b: number[], rgb: [number, number, number], alpha: number) {
  const out = new Out(), size = Math.min(b[3]! - b[0]!, b[4]! - b[1]!, b[5]! - b[2]!), w = Math.max(0.006, Math.min(0.02, size * 0.06)), e = 0.004;
  const x0 = b[0]! - e, y0 = b[1]! - e, z0 = b[2]! - e, x1 = b[3]! + e, y1 = b[4]! + e, z1 = b[5]! + e;
  const bar = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    const X0 = Math.min(ax, bx) - w, X1 = Math.max(ax, bx) + w, Y0 = Math.min(ay, by) - w, Y1 = Math.max(ay, by) + w, Z0 = Math.min(az, bz) - w, Z1 = Math.max(az, bz) + w;
    const q = (...p: number[]) => out.quad(p, rgb[0], rgb[1], rgb[2], alpha);
    q(X1, Y0, Z0, X1, Y1, Z0, X1, Y1, Z1, X1, Y0, Z1); q(X0, Y0, Z0, X0, Y0, Z1, X0, Y1, Z1, X0, Y1, Z0);
    q(X0, Y1, Z0, X0, Y1, Z1, X1, Y1, Z1, X1, Y1, Z0); q(X0, Y0, Z0, X1, Y0, Z0, X1, Y0, Z1, X0, Y0, Z1);
    q(X0, Y0, Z1, X1, Y0, Z1, X1, Y1, Z1, X0, Y1, Z1); q(X0, Y0, Z0, X0, Y1, Z0, X1, Y1, Z0, X1, Y0, Z0);
  };
  for (const y of [y0, y1]) { bar(x0, y, z0, x1, y, z0); bar(x0, y, z1, x1, y, z1); bar(x0, y, z0, x0, y, z1); bar(x1, y, z0, x1, y, z1); }
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const) bar(x, y0, z, x, y1, z);
  return out.floats.slice();
}

/** colour keys of the things that move in the wind: 1 stalks (bend from the ground), 2 leaves (drift) */
const swayKind = new Map<number, number>();
/**
 * Marks swaying vertices in a mesh through their alpha, which the opaque pass does not otherwise need:
 * 2 + h for a stalk and 20 + h for a leaf, h being the height above the ground in metres. The vertex
 * shader bends them; collision, picking and shadows keep using the cells where they stand.
 */
/** the same by exact colour, for smooth things, whose colours are not rounded (so straw that is close to the
 * colour of a wheat ear does not blow about) */
const exact = (r: number, g: number, b: number) => (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
const swayExact = new Map<number, number>();
/** the looks of the scene's plants through the year (year.ts), and by the rounded colours of coarse voxels */
export let YEAR: Year | null = null;
const yearKind = new Map<number, number>();
/** the scene's sway colours (each World sets them from its scene) */
function setSway(S: Scene) {
  swayKind.clear(); swayExact.clear(); yearKind.clear();
  const looks = S.sway.year?.(); YEAR = looks?.length ? new Year(looks) : null;
  for (const [c] of looks ?? []) yearKind.set(encode(c[0], c[1], c[2], STEPS), YEAR!.look(c[0], c[1], c[2]));
  for (const c of S.sway.stalk()) { swayKind.set(encode(c[0], c[1], c[2], STEPS), 1); swayExact.set(exact(c[0], c[1], c[2]), 1); }
  for (const c of S.sway.leaf()) { swayKind.set(encode(c[0], c[1], c[2], STEPS), 2); swayExact.set(exact(c[0], c[1], c[2]), 2); }
}
function markSway(f: Float32Array, smooth = false) {
  const ground = new Map<number, number>(); // (a plant's corners stand close together: the ground under them is looked up once every 10 cm)
  const under = (x: number, z: number) => { const a = Math.round(x * 10), b = Math.round(z * 10), k = a * 1e6 + b; let h = ground.get(k); if (h === undefined) ground.set(k, (h = heightAt(a / 10, b / 10))); return h; };
  for (let i = 0; i < f.length; i += 7) {
    let k: number | undefined, look = 0;
    if (smooth) { k = swayExact.get(exact(f[i + 3]!, f[i + 4]!, f[i + 5]!)); if (YEAR) look = YEAR.look(f[i + 3]!, f[i + 4]!, f[i + 5]!); }
    else { // coarse voxels (lod.ts): only the cells of a plant, never ground that happens to be a leaf's green
      if (f[i + 5]! < SWAYS / STEPS - 0.01) continue;
      f[i + 5]! -= SWAYS / STEPS;
      const c = encode(f[i + 3]!, f[i + 4]!, f[i + 5]!, STEPS); k = swayKind.get(c); look = yearKind.get(c) ?? 0;
    }
    if (!k) continue;
    const h = Math.min(15, Math.max(0, f[i + 1]! - under(f[i]!, f[i + 2]!)));
    f[i + 6] = (k === 1 ? 2 : 20) + h + look * 1000;
  }
}

/** a smooth thing's surface in the world, wind-marked like the voxels, plus 40 on alpha so the shader knows it is smooth */
function thingMesh(t: Thing) {
  const f = smoothMarks(place(t.field ? t.field.surface() : t.brk.surface(), t.at));
  if (t.bob && !t.brk.cut.size) for (let i = 6; i < f.length; i += 7) f[i] = 77; // (40 smooth + 37: rocks on the swell)
  return f;
}
function smoothMarks(f: Float32Array) {
  markSway(f, true);
  for (let i = 6; i < f.length; i += 7) f[i]! += 40;
  return f;
}

