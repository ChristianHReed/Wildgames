/**
 * The live world on top of the built scene: "is this point solid?", ray picking, breaking and placing.
 *
 * - Every instance keeps a cube occupancy grid (shared with its model until it is first hurt).
 * - Breaking carves a small block out of the instance with the engine's `carve`. That instance then gets
 *   its own box list, occupancy and mesh (`faces`), as the README recommends for hurt things. The cut
 *   boxes fly off as engine `Debris`.
 * - Placed blocks live on a world-aligned 0.5 m grid and are drawn as instances of one cube per colour.
 */
import { carve, faces, Out, Debris, type Box, type Model, type Placement } from "../voxelcore";
import { STEPS, heightAt, type Scene, type SceneModel } from "./farm-scene";

export const BLOCK = 0.5;
export const PALETTE: { name: string; rgb: [number, number, number] }[] = [
  { name: "Wood", rgb: [0.61, 0.44, 0.27] },
  { name: "Brick", rgb: [0.63, 0.27, 0.18] },
  { name: "Stone", rgb: [0.55, 0.53, 0.5] },
  { name: "Hay", rgb: [0.85, 0.71, 0.3] },
  { name: "Leaves", rgb: [0.31, 0.56, 0.23] },
  { name: "White", rgb: [0.95, 0.93, 0.88] },
  { name: "Glass", rgb: [0.55, 0.75, 0.88] },
];

export type Inst = {
  sm: SceneModel; at: Placement; solid: boolean;
  /** own boxes once hurt (null = still the shared model) */
  own: Box[] | null; occ: Uint8Array; mesh: Float32Array | null;
  c: number; s: number; sc: number; minY: number; maxY: number;
};
export type Hit =
  | { kind: "inst"; inst: Inst; i: number; j: number; k: number; prev: [number, number, number] }
  | { kind: "block"; key: string; prev: [number, number, number] };

export function occupancy(m: Model, boxes: Box[]) {
  const o = new Uint8Array(m.nx * m.ny * m.nz);
  for (const b of boxes) for (let y = b.y0; y < b.y1; y++) for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) o[(y * m.nz + z) * m.nx + x] = 1;
  return o;
}

const HERE: Placement = { x: 0, y: 0, z: 0, yaw: 0 };
const CELL = 4; // spatial hash cell (m)
const hkey = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096);
const bkey = (i: number, j: number, k: number) => `${i},${j},${k}`;

export class World {
  insts: Inst[] = [];
  private grid = new Map<number, Inst[]>();
  /** placed blocks: "i,j,k" -> palette index */
  blocks = new Map<string, number>();
  debris = new Debris((x, z) => heightAt(x, z));
  /** what the renderer must re-upload */
  dirtyModels = new Set<SceneModel>(); dirtyInsts = new Set<Inst>(); blocksDirty = true;

  constructor(scene: Scene) {
    for (const sm of scene.models) {
      const occ = occupancy(sm.model, sm.model.boxes), solid = !/^(wheat|melon)/.test(sm.name); // walk through crops
      for (const at of sm.instances) this.add(sm, at, occ, solid);
    }
  }

  private add(sm: SceneModel, at: Placement, occ: Uint8Array, solid: boolean) {
    const m = sm.model, sc = at.scale ?? 1, c = Math.cos(at.yaw), s = Math.sin(at.yaw);
    const inst: Inst = { sm, at, solid, own: null, occ, mesh: null, c, s, sc, minY: at.y + m.oy * sc, maxY: at.y + (m.oy + m.ny * m.u) * sc };
    this.insts.push(inst);
    // register in every hash cell the instance's footprint touches
    let r = 0;
    for (const lx of [m.ox, m.ox + m.nx * m.u]) for (const lz of [m.oz, m.oz + m.nz * m.u]) r = Math.max(r, Math.hypot(lx, lz) * sc);
    for (let i = Math.floor((at.x - r) / CELL); i <= Math.floor((at.x + r) / CELL); i++)
      for (let j = Math.floor((at.z - r) / CELL); j <= Math.floor((at.z + r) / CELL); j++) {
        const k = hkey(i, j); let list = this.grid.get(k); if (!list) this.grid.set(k, (list = [])); list.push(inst);
      }
  }

  /** the solid cube of an instance at a world point, if any (crops count only when `all`) */
  probe(x: number, y: number, z: number, all = false): { inst: Inst; i: number; j: number; k: number } | null {
    const list = this.grid.get(hkey(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return null;
    for (const inst of list) {
      if ((!all && !inst.solid) || y < inst.minY || y >= inst.maxY) continue;
      const m = inst.sm.model, dx = x - inst.at.x, dz = z - inst.at.z;
      const lx = (dx * inst.c - dz * inst.s) / inst.sc, lz = (dx * inst.s + dz * inst.c) / inst.sc, ly = (y - inst.at.y) / inst.sc;
      const i = Math.floor((lx - m.ox) / m.u), j = Math.floor((ly - m.oy) / m.u), k = Math.floor((lz - m.oz) / m.u);
      if (i < 0 || j < 0 || k < 0 || i >= m.nx || j >= m.ny || k >= m.nz) continue;
      if (inst.occ[(j * m.nz + k) * m.nx + i]) return { inst, i, j, k };
    }
    return null;
  }
  blockAt(x: number, y: number, z: number) {
    const key = bkey(Math.floor(x / BLOCK), Math.floor(y / BLOCK), Math.floor(z / BLOCK));
    return this.blocks.has(key) ? key : null;
  }
  solid(x: number, y: number, z: number) { return this.blockAt(x, y, z) !== null || this.probe(x, y, z) !== null; }

  /** march along the ray in small steps; the first solid thing wins (crops included, so they can be cut) */
  raycast(o: number[], d: number[], max = 6): Hit | null {
    const step = 0.02;
    let px = o[0]!, py = o[1]!, pz = o[2]!;
    for (let t = 0; t <= max; t += step) {
      const x = o[0]! + d[0]! * t, y = o[1]! + d[1]! * t, z = o[2]! + d[2]! * t;
      const key = this.blockAt(x, y, z);
      if (key) return { kind: "block", key, prev: [px, py, pz] };
      const p = this.probe(x, y, z, true);
      if (p) return { kind: "inst", ...p, prev: [px, py, pz] };
      px = x; py = y; pz = z;
    }
    return null;
  }

  /** knock a ~25 cm chunk out of whatever was hit */
  break(hit: Hit) {
    if (hit.kind === "block") {
      const [i, j, k] = hit.key.split(",").map(Number) as [number, number, number], rgb = PALETTE[this.blocks.get(hit.key)!]!.rgb;
      this.blocks.delete(hit.key); this.blocksDirty = true;
      for (let n = 0; n < 6; n++) this.debris.throwBox((i + Math.random()) * BLOCK, (j + Math.random()) * BLOCK, (k + Math.random()) * BLOCK, (i + 0.5) * BLOCK, (k + 0.5) * BLOCK, 0.08, 0.08, 0.08, [...rgb, 1]);
      return;
    }
    const { inst } = hit, m = inst.sm.model;
    if (!inst.own) { // first hurt: take it out of the shared instances and give it its own copy
      inst.own = m.boxes.slice();
      inst.sm.instances.splice(inst.sm.instances.indexOf(inst.at), 1);
      this.dirtyModels.add(inst.sm);
    }
    const n = Math.max(1, Math.round(0.25 / (m.u * inst.sc))), h = n >> 1;
    const j0 = inst.sm.name === "ground" ? Math.max(1, hit.j - h) : hit.j - h; // never dig through the floor of the world
    const gone = carve(inst.own, hit.i - h, j0, hit.k - h, hit.i - h + n, hit.j - h + n, hit.k - h + n);
    if (!gone.length) return;
    inst.occ = occupancy(m, inst.own);
    const out = new Out(); faces(m, inst.own, out, HERE, 1, STEPS); inst.mesh = out.floats.slice();
    this.dirtyInsts.add(inst);
    this.debris.throwBoxes(m, gone, inst.at, 10, 0.8, STEPS);
  }

  /** put a block in the empty cell just in front of the hit surface, unless the player is standing in it */
  place(hit: Hit, color: number, body: { x: number; y: number; z: number; r: number; h: number }) {
    const [x, y, z] = hit.prev, i = Math.floor(x / BLOCK), j = Math.floor(y / BLOCK), k = Math.floor(z / BLOCK), key = bkey(i, j, k);
    if (this.blocks.has(key)) return false;
    const overlaps = body.x + body.r > i * BLOCK && body.x - body.r < (i + 1) * BLOCK && body.z + body.r > k * BLOCK && body.z - body.r < (k + 1) * BLOCK && body.y + body.h > j * BLOCK && body.y < (j + 1) * BLOCK;
    if (overlaps) return false;
    this.blocks.set(key, color); this.blocksDirty = true;
    return true;
  }

  /** placed blocks grouped by colour, as instance data (x, y, z, yaw, scale) */
  blockInstances() {
    const per = PALETTE.map(() => [] as number[]);
    for (const [key, c] of this.blocks) { const [i, j, k] = key.split(",").map(Number) as [number, number, number]; per[c]!.push(i * BLOCK, j * BLOCK, k * BLOCK, 0, 1); }
    return per.map((a) => new Float32Array(a));
  }
}

/** a 0.5 m cube, all six faces, 7 floats/vertex, outward CCW */
export function cubeMesh(rgb: [number, number, number]) {
  const out = new Out(), B = BLOCK, shade = [1, 1, 1];
  const c = (x: number, y: number, z: number) => [x * B, y * B, z * B];
  const q = (a: number[], b: number[], cc: number[], d: number[]) => out.quad([...a, ...b, ...cc, ...d], rgb[0] * shade[0]!, rgb[1], rgb[2], 1);
  q(c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1)); q(c(0, 0, 0), c(0, 0, 1), c(0, 1, 1), c(0, 1, 0));
  q(c(0, 1, 0), c(0, 1, 1), c(1, 1, 1), c(1, 1, 0)); q(c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1));
  q(c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1)); q(c(0, 0, 0), c(0, 1, 0), c(1, 1, 0), c(1, 0, 0));
  return out.floats.slice();
}
