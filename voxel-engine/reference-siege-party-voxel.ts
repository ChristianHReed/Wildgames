/**
 * Voxel breaking and the box-voxel engine, for the test build.
 *
 * Everything is built of voxels, but a voxel here is a BOX, not a fixed cube. A thing is cut into small
 * cubes ("units", about 5 cm of a tile); runs of cubes of the same colour are merged into one long box,
 * so a plank, a pole, a roof course or a wall face is one voxel instead of hundreds. Every box edge sits on
 * a whole cube boundary, so any box can still be cut into cubes.
 *
 * When something is hurt, each blow is cut out of it: the boxes the blow touches are split at its edges,
 * the part inside is knocked off (it flies, bounces and fades), and the rest of each box stays as it was.
 * So big pieces break down into small ones only around the hit, and a long plank breaks in two at the hole.
 *
 * Only faces that look out at the open air are ever made, so closed-in insides and joins between boxes cost
 * nothing. Whole things share one mesh (instanced); only hurt ones get a mesh of their own.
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

// ── colours ──

const rgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const TEAMS = SEATS.map((s) => [rgb(s.main), rgb(s.light)] as const);
const NOBODY_TEAM = [[0.91, 0.89, 0.86], [1, 1, 1]] as const;

/** a model colour as it is lit in the game, with the owner's colour worked in, as plain colour (alpha 1, 0.85 glowing, 0.75 always its own colour) */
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

/** a colour as one whole number (5 bits a channel and which alpha), so boxes can be told apart and merged; 0 is "nothing here" */
const ALPHAS = [1, 0.85, 0.75];
/** colours snap to a few steps a channel, so near shades merge into one long box */
const STEPS = 7;
const q5 = (v: number) => Math.max(0, Math.min(31, Math.round((Math.round(Math.max(0, Math.min(1, v)) * STEPS) / STEPS) * 31)));
const encode = (r: number, g: number, b: number, a: number) => 1 + (((a < 0.8 ? 2 : a < 0.9 ? 1 : 0) << 15) | (q5(r) << 10) | (q5(g) << 5) | q5(b));
const decode = (k: number): [number, number, number, number] => {
  const v = k - 1;
  return [((v >> 10) & 31) / 31, ((v >> 5) & 31) / 31, (v & 31) / 31, ALPHAS[v >> 15]!];
};

// ── the box voxel model ──

/** one voxel: a box of whole cubes, from (x0,y0,z0) up to but not including (x1,y1,z1), in cube steps, with its colour */
export type Box = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; c: number };

/** a thing cut into stretched boxes */
export type Model = {
  /** the size of one cube */
  u: number;
  /** where cube (0,0,0) starts, in the model's own space */
  ox: number;
  oy: number;
  oz: number;
  nx: number;
  ny: number;
  nz: number;
  boxes: Box[];
  /** the cubes that face the open air (where a blow can land), as cell numbers */
  surface: Int32Array;
  /** how many cubes it would be if every box were cut up */
  cubes: number;
};

type Opts = {
  /** where the grid starts and how many cubes it has each way (else it fits the model) */
  origin?: [number, number, number];
  dims?: [number, number, number];
  /** fill each column from its lowest cube to its highest, so a wall is solid */
  solid?: boolean;
  /** the bottoms of buildings reach down into the ground, as the game draws them */
  sink?: boolean;
};

/** cut a model into cubes, take each cube's main colour, and merge them into boxes */
export function voxelize(mesh: Mesh, u: number, owner: number, o: Opts = {}): Model {
  const v = mesh.v;
  const sink = o.sink ? -0.14 : null;
  const yOf = (i: number) => (sink !== null && Math.abs(v[i + 1]!) < 0.003 ? sink : v[i + 1]!);
  let ox: number, oy: number, oz: number, nx: number, ny: number, nz: number;
  if (o.origin && o.dims) {
    [ox, oy, oz] = o.origin;
    [nx, ny, nz] = o.dims;
  } else {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i + 8 <= v.length; i += STRIDE) {
      if (v[i + 7] !== 0) continue;
      const y = yOf(i);
      x0 = Math.min(x0, v[i]!); x1 = Math.max(x1, v[i]!);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      z0 = Math.min(z0, v[i + 2]!); z1 = Math.max(z1, v[i + 2]!);
    }
    if (!Number.isFinite(x0)) { x0 = y0 = z0 = 0; x1 = y1 = z1 = u; }
    ox = x0; oy = y0; oz = z0;
    nx = Math.floor((x1 - x0) / u) + 1;
    ny = Math.floor((y1 - y0) / u) + 1;
    nz = Math.floor((z1 - z0) / u) + 1;
  }
  const total = nx * ny * nz;
  const col = new Int32Array(total);
  const votes = new Uint8Array(total);
  // each cube takes the colour most of its surface has (a running vote, so edges stay crisp, not blended)
  const mark = (x: number, y: number, z: number, key: number) => {
    const i = Math.floor((x - ox) / u);
    const j = Math.floor((y - oy) / u);
    const k = Math.floor((z - oz) / u);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const q = (j * nz + k) * nx + i;
    if (votes[q] === 0) { col[q] = key; votes[q] = 1; }
    else if (col[q] === key) { if (votes[q]! < 255) votes[q]!++; }
    else votes[q]!--;
  };
  for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) {
    // the moving bits (flags, sails, smoke) are not cut into cubes: the game keeps drawing them smooth
    if (v[t + 7] !== 0) continue;
    const ax = v[t]!, ay = yOf(t), az = v[t + 2]!;
    const bx = v[t + STRIDE]!, by = yOf(t + STRIDE), bz = v[t + STRIDE + 2]!;
    const cx = v[t + STRIDE * 2]!, cy = yOf(t + STRIDE * 2), cz = v[t + STRIDE * 2 + 2]!;
    const c = resolve(v[t + 3]!, v[t + 4]!, v[t + 5]!, v[t + 6]!, owner);
    const key = encode(c[0], c[1], c[2], c[3]);
    const e = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(ax - cx, ay - cy, az - cz));
    const n = Math.max(1, Math.min(160, Math.ceil(e / (u * 0.4))));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const p = i / n, q = j / n;
        mark(ax + (bx - ax) * p + (cx - ax) * q, ay + (by - ay) * p + (cy - ay) * q, az + (bz - az) * p + (cz - az) * q, key);
      }
  }
  // a solid thing: every column filled between its lowest and highest cube, the inside a little darker
  if (o.solid) {
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        let lo = -1, hi = -1;
        for (let j = 0; j < ny; j++) if (col[(j * nz + k) * nx + i]) { if (lo < 0) lo = j; hi = j; }
        if (lo < 0) continue;
        const d = decode(col[(hi * nz + k) * nx + i]!);
        const inner = encode(d[0] * 0.82, d[1] * 0.82, d[2] * 0.82, 1);
        for (let j = lo; j < hi; j++) {
          const q = (j * nz + k) * nx + i;
          if (!col[q]) col[q] = inner;
        }
      }
  }
  const boxes = merge(col, nx, ny, nz);
  let cubes = 0;
  for (let q = 0; q < total; q++) if (col[q]) cubes++;
  const model: Model = { u, ox, oy, oz, nx, ny, nz, boxes, surface: new Int32Array(0), cubes };
  // the cubes on the outside
  const occ = fillOcc(model, boxes);
  const air = outside(occ, nx, ny, nz);
  const surf: number[] = [];
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const q = (j * nz + k) * nx + i;
        if (!occ[q]) continue;
        if (open(air, nx, ny, nz, i + 1, j, k) || open(air, nx, ny, nz, i - 1, j, k) || open(air, nx, ny, nz, i, j + 1, k) || open(air, nx, ny, nz, i, j - 1, k) || open(air, nx, ny, nz, i, j, k + 1) || open(air, nx, ny, nz, i, j, k - 1)) surf.push(q);
      }
  model.surface = Int32Array.from(surf);
  return model;
}

/** merge neighbouring cubes of one colour into the fewest long boxes: along x, then z, then y */
function merge(col: Int32Array, nx: number, ny: number, nz: number): Box[] {
  const used = new Uint8Array(col.length);
  const boxes: Box[] = [];
  for (let y = 0; y < ny; y++)
    for (let z = 0; z < nz; z++)
      for (let x = 0; x < nx; x++) {
        const i = (y * nz + z) * nx + x;
        const c = col[i]!;
        if (!c || used[i]) continue;
        let x1 = x + 1;
        while (x1 < nx && col[i + (x1 - x)] === c && !used[i + (x1 - x)]) x1++;
        let z1 = z + 1;
        grow: while (z1 < nz) {
          for (let xx = x; xx < x1; xx++) {
            const j = (y * nz + z1) * nx + xx;
            if (col[j] !== c || used[j]) break grow;
          }
          z1++;
        }
        let y1 = y + 1;
        up: while (y1 < ny) {
          for (let zz = z; zz < z1; zz++)
            for (let xx = x; xx < x1; xx++) {
              const j = (y1 * nz + zz) * nx + xx;
              if (col[j] !== c || used[j]) break up;
            }
          y1++;
        }
        for (let yy = y; yy < y1; yy++) for (let zz = z; zz < z1; zz++) for (let xx = x; xx < x1; xx++) used[(yy * nz + zz) * nx + xx] = 1;
        boxes.push({ x0: x, y0: y, z0: z, x1, y1, z1, c });
      }
  return boxes;
}

/** which box (number + 1) fills each cube */
function fillOcc(m: Model, boxes: Box[]) {
  const { nx, ny, nz } = m;
  const occ = new Int32Array(nx * ny * nz);
  for (let b = 0; b < boxes.length; b++) {
    const bx = boxes[b]!;
    for (let y = bx.y0; y < bx.y1; y++) for (let z = bx.z0; z < bx.z1; z++) for (let x = bx.x0; x < bx.x1; x++) occ[(y * nz + z) * nx + x] = b + 1;
  }
  return occ;
}

/** the empty cubes the open air reaches (not closed-in hollows inside a building) */
function outside(occ: Int32Array, nx: number, ny: number, nz: number) {
  const air = new Uint8Array(occ.length);
  const stack: number[] = [];
  const push = (x: number, y: number, z: number) => {
    const q = (y * nz + z) * nx + x;
    if (!occ[q] && !air[q]) { air[q] = 1; stack.push(q); }
  };
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) { push(0, y, z); push(nx - 1, y, z); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { push(x, y, 0); push(x, y, nz - 1); }
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { push(x, 0, z); push(x, ny - 1, z); }
  while (stack.length) {
    const q = stack.pop()!;
    const x = q % nx, z = ((q / nx) | 0) % nz, y = (q / (nx * nz)) | 0;
    if (x > 0) push(x - 1, y, z);
    if (x < nx - 1) push(x + 1, y, z);
    if (z > 0) push(x, y, z - 1);
    if (z < nz - 1) push(x, y, z + 1);
    if (y > 0) push(x, y - 1, z);
    if (y < ny - 1) push(x, y + 1, z);
  }
  return air;
}

/** is the cube open to the air? (past the edge of the grid always is) */
const open = (air: Uint8Array, nx: number, ny: number, nz: number, x: number, y: number, z: number) => x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || air[(y * nz + z) * nx + x] === 1;

/** cut a block out of some boxes: they split at its edges, what is inside is returned, the rest stays (in whole-cube pieces) */
function carve(boxes: Box[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box[] {
  const keep: Box[] = [];
  const gone: Box[] = [];
  for (const b of boxes) {
    const ix0 = Math.max(b.x0, x0), ix1 = Math.min(b.x1, x1);
    const iy0 = Math.max(b.y0, y0), iy1 = Math.min(b.y1, y1);
    const iz0 = Math.max(b.z0, z0), iz1 = Math.min(b.z1, z1);
    if (ix0 >= ix1 || iy0 >= iy1 || iz0 >= iz1) { keep.push(b); continue; }
    gone.push({ x0: ix0, y0: iy0, z0: iz0, x1: ix1, y1: iy1, z1: iz1, c: b.c });
    const c = b.c;
    if (b.x0 < ix0) keep.push({ x0: b.x0, x1: ix0, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, c });
    if (ix1 < b.x1) keep.push({ x0: ix1, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, c });
    if (b.z0 < iz0) keep.push({ x0: ix0, x1: ix1, y0: b.y0, y1: b.y1, z0: b.z0, z1: iz0, c });
    if (iz1 < b.z1) keep.push({ x0: ix0, x1: ix1, y0: b.y0, y1: b.y1, z0: iz1, z1: b.z1, c });
    if (b.y0 < iy0) keep.push({ x0: ix0, x1: ix1, y0: b.y0, y1: iy0, z0: iz0, z1: iz1, c });
    if (iy1 < b.y1) keep.push({ x0: ix0, x1: ix1, y0: iy1, y1: b.y1, z0: iz0, z1: iz1, c });
  }
  boxes.length = 0;
  for (const b of keep) boxes.push(b);
  return gone;
}

// ── vertices ──

/** the corners of a cube (bit 0: x, bit 1: y, bit 2: z) and its six faces as quads */
const FACE_Q = [
  [1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1],
] as const;

/** a growing list of vertices in the models' format */
class Out {
  data = new Float32Array(STRIDE * 6 * 256);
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
    this.ensure(STRIDE * 6);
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

/** a box of half-sizes (hx,hy,hz) at (x,y,z), turned by the three angles */
function boxMesh(out: Out, x: number, y: number, z: number, hx: number, hy: number, hz: number, ay: number, ax: number, az: number, r: number, g: number, b: number, a: number) {
  const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az);
  for (let i = 0; i < 8; i++) {
    let px = (i & 1 ? 1 : -1) * hx, py = (i & 2 ? 1 : -1) * hy, pz = (i & 4 ? 1 : -1) * hz;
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

type At = { x: number; y: number; z: number; yaw: number };
const HERE: At = { x: 0, y: 0, z: 0, yaw: 0 };
const scratch = { buf: new Uint8Array(1 << 14) };

/** make the faces of some boxes that look out at the open air, merged into the fewest flat rectangles, placed in the world */
function faces(m: Model, boxes: Box[], out: Out, at: At = HERE) {
  const { nx, ny, nz, u } = m;
  const occ = fillOcc(m, boxes);
  const air = outside(occ, nx, ny, nz);
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw);
  const place = (k: number, X: number, Y: number, Z: number) => {
    const lx = m.ox + X * u, lz = m.oz + Z * u;
    quadBuf[k * 3] = at.x + lx * c + lz * sn;
    quadBuf[k * 3 + 1] = at.y + m.oy + Y * u;
    quadBuf[k * 3 + 2] = at.z - lx * sn + lz * c;
  };
  const lo = [0, 0, 0], hi = [0, 0, 0], probe = [0, 0, 0], P = [0, 0, 0];
  for (const bx of boxes) {
    const [cr, cg, cb, ca] = decode(bx.c);
    lo[0] = bx.x0; lo[1] = bx.y0; lo[2] = bx.z0;
    hi[0] = bx.x1; hi[1] = bx.y1; hi[2] = bx.z1;
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, plus = (f & 1) === 0;
      // underneath is never seen
      if (ax === 1 && !plus && bx.y0 === 0) continue;
      const pa = (ax + 1) % 3, pb = (ax + 2) % 3;
      const na = hi[pa]! - lo[pa]!, nb = hi[pb]! - lo[pb]!;
      if (na * nb > scratch.buf.length) scratch.buf = new Uint8Array(na * nb * 2);
      const mk = scratch.buf;
      probe[ax] = plus ? hi[ax]! : lo[ax]! - 1;
      let any = false;
      for (let b = 0; b < nb; b++)
        for (let a = 0; a < na; a++) {
          probe[pa] = lo[pa]! + a;
          probe[pb] = lo[pb]! + b;
          const ex = open(air, nx, ny, nz, probe[0]!, probe[1]!, probe[2]!);
          mk[b * na + a] = ex ? 1 : 0;
          if (ex) any = true;
        }
      if (!any) continue;
      // merge the open cubes into rectangles
      const plane = plus ? hi[ax]! : lo[ax]!;
      for (let b = 0; b < nb; b++)
        for (let a = 0; a < na; a++) {
          if (!mk[b * na + a]) continue;
          let a1 = a + 1;
          while (a1 < na && mk[b * na + a1]) a1++;
          let b1 = b + 1;
          row: while (b1 < nb) {
            for (let aa = a; aa < a1; aa++) if (!mk[b1 * na + aa]) break row;
            b1++;
          }
          for (let bb = b; bb < b1; bb++) for (let aa = a; aa < a1; aa++) mk[bb * na + aa] = 0;
          for (let k = 0; k < 4; k++) {
            P[ax] = plane;
            P[pa] = lo[pa]! + (k === 1 || k === 2 ? a1 : a);
            P[pb] = lo[pb]! + (k >= 2 ? b1 : b);
            place(k, P[0]!, P[1]!, P[2]!);
          }
          out.quad(quadBuf, cr, cg, cb, ca);
        }
    }
  }
}

// ── pieces in flight ──

type Bit = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  ay: number; ax: number; az: number;
  wy: number; wx: number; wz: number;
  /** half sizes */
  hx: number; hy: number; hz: number;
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

/** how much of its hit points each blow takes off, and the most blows tracked */
const BLOW = 0.03;
const MAX_BLOWS = 32;

/** a hurt thing: the boxes it has left after the blows so far, and their faces ready to draw */
type Hurt = { key: string; blows: number; boxes: Box[]; out: Out; model: Model };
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
  private models = new Map<string, Model>();
  private hurt = new Map<number, Hurt>();
  private hurtIds = new Set<number>();
  private hurtOut = new Out();
  /** counts up whenever the faces of the hurt things change, so the view knows to send them again */
  wallVersion = 0;
  private dust = new Out();
  /** how many pieces are flying */
  get flying() {
    return this.bits.length;
  }

  /** is this building drawn as its own crumbling boxes (it is hurt) in place of the shared whole look? */
  hidden(id: number) {
    return this.hurtIds.has(id);
  }

  // ── the look of things, in boxes ──

  private modelOf(key: string, make: () => Mesh, u: number, owner: number, sink = false, solid = false, grid?: Opts): Model {
    const k = `${key}|${owner}|${u}`;
    let m = this.models.get(k);
    if (!m) {
      m = voxelize(make(), u, owner, { sink, solid, ...grid });
      this.models.set(k, m);
    }
    return m;
  }

  /** the cache key of a building's look: walls and palisades take no one's colour, the rest do */
  key(kind: BuildingKind, style: number, age: number, links: number, owner: number) {
    return `v${kind}${style}${age}${links}${kind === "wall" || kind === "palisade" ? "" : "o" + owner}`;
  }

  /** the boxes a building is made of (whole or hurt, it is cut from this) */
  modelFor(kind: BuildingKind, style: number, age: number, links: number, owner: number): Model {
    const spec = BUILDINGS[kind];
    const make = () => buildingModel(kind, style, age, links);
    if (kind === "wall" || kind === "palisade") {
      const u = 0.05;
      return this.modelOf(`w${kind}${style}${age}${links}`, make, u, 99, true, true, { origin: [-0.5, -0.14, -0.5], dims: [Math.round(1 / u) + 1, Math.ceil(1.3 / u) + 1, Math.round(1 / u) + 1] });
    }
    return this.modelOf(`b${kind}${style}${age}${links}`, make, spec.w * spec.h <= 1 ? 0.05 : spec.w * spec.h > 12 ? 0.08 : 0.065, owner, true);
  }

  /** a model as one mesh to draw many times, with the moving bits of the smooth model kept as they were */
  private meshOf(m: Model, source: Mesh, moving: boolean): Mesh | null {
    const mesh = new Mesh();
    const v = source.v;
    if (!moving) {
      const out = new Out();
      faces(m, m.boxes, out);
      mesh.v = Array.from(out.data.subarray(0, out.n));
    }
    for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) if (v[t + 7] !== 0) for (let k = 0; k < STRIDE * 3; k++) mesh.v.push(v[t + k]!);
    return moving && !mesh.v.length ? null : mesh;
  }

  /** a building drawn in boxes, unhurt (looks the same as it does hurt, so nothing changes at the first blow) */
  buildingMesh(kind: BuildingKind, style: number, age: number, links: number, owner: number): Mesh {
    return this.meshOf(this.modelFor(kind, style, age, links, owner), buildingModel(kind, style, age, links), false)!;
  }
  /** just the moving bits of a building (flags, sails...), still smooth; null if it has none */
  buildingMoving(kind: BuildingKind, style: number, age: number, links: number, owner: number): Mesh | null {
    return this.meshOf(this.modelFor(kind, style, age, links, owner), buildingModel(kind, style, age, links), true);
  }
  private treeModel(t: number) {
    return this.modelOf(`tree${t}`, () => treeModel(t), 0.12, 99);
  }
  treeMesh(t: number): Mesh {
    return this.meshOf(this.treeModel(t), treeModel(t), false)!;
  }
  stumpMesh(): Mesh {
    return this.meshOf(this.modelOf("stump", stumpModel, 0.06, 99), stumpModel(), false)!;
  }
  private nodeModel(kind: "food" | "gold" | "stone", v: number) {
    return this.modelOf(`node${kind}${v}`, () => nodeModel(kind, v), 0.06, 99);
  }
  nodeMesh(kind: "food" | "gold" | "stone", v: number): Mesh {
    return this.meshOf(this.nodeModel(kind, v), nodeModel(kind, v), false)!;
  }

  /** how many boxes and cubes a model is (for measuring) */
  static count(m: Model) {
    return { boxes: m.boxes.length, cubes: m.cubes };
  }

  // ── blows ──

  /**
   * blow number k on a thing: a block cut out of it where the blow lands (the same place every time for the
   * same thing and blow, so every screen sees the same damage). Returns what was knocked off.
   */
  private blow(m: Model, boxes: Box[], id: number, k: number): Box[] {
    if (!m.surface.length) return [];
    const h = (a: number) => hash(id * 131 + k, a, 77);
    // where it lands: a few tries on the outside, the highest wins (blows land high)
    let best = -1, by = -1;
    for (let t = 0; t < 3; t++) {
      const q = m.surface[Math.floor(h(t) * m.surface.length)]!;
      const y = (q / (m.nx * m.nz)) | 0;
      if (y > by) { by = y; best = q; }
    }
    const cx = best % m.nx, cz = ((best / m.nx) | 0) % m.nz, cy = by;
    const base = Math.max(2, Math.round(Math.max(m.nx, m.ny, m.nz) * (0.1 + 0.1 * h(5))));
    const s = (a: number) => Math.max(1, Math.round(base * (0.7 + 0.6 * h(6 + a))));
    const sx = s(0), sy = s(1), sz = s(2);
    const x0 = cx - (sx >> 1), y0 = cy - (sy >> 1), z0 = cz - (sz >> 1);
    return carve(boxes, x0, y0, z0, x0 + sx, y0 + sy, z0 + sz);
  }

  /** knock pieces off: split a box into a few chunks, whole cubes each, and throw them away from where it stood */
  private throwBoxes(m: Model, removed: Box[], at: At, scale: number, want: number, speed: number) {
    // the pieces: a big box is thrown as a few pieces, not one
    const pieces: { x: number; y: number; z: number; hx: number; hy: number; hz: number; c: number }[] = [];
    for (const b of removed) {
      const dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0;
      const px = Math.min(3, Math.max(1, Math.round(dx / 5))), py = Math.min(3, Math.max(1, Math.round(dy / 5))), pz = Math.min(3, Math.max(1, Math.round(dz / 5)));
      for (let i = 0; i < px; i++)
        for (let j = 0; j < py; j++)
          for (let k = 0; k < pz; k++) {
            const x0 = b.x0 + Math.floor((dx * i) / px), x1 = b.x0 + Math.floor((dx * (i + 1)) / px);
            const y0 = b.y0 + Math.floor((dy * j) / py), y1 = b.y0 + Math.floor((dy * (j + 1)) / py);
            const z0 = b.z0 + Math.floor((dz * k) / pz), z1 = b.z0 + Math.floor((dz * (k + 1)) / pz);
            pieces.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, c: b.c });
          }
    }
    if (!pieces.length) return;
    const keep = Math.min(1, want / pieces.length);
    const grow = Math.min(1.8, Math.cbrt(1 / keep));
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw);
    const { u } = m;
    for (const p of pieces) {
      if (Math.random() > keep) continue;
      const lx = m.ox + p.x * u, lz = m.oz + p.z * u;
      const col = decode(p.c);
      const j = rnd(0.94, 1.06);
      const wx = at.x + (lx * c + lz * sn) * scale, wz = at.z + (-lx * sn + lz * c) * scale;
      this.throwBox(wx, at.y + (m.oy + p.y * u) * scale, wz, at.x, at.z, p.hx * u * scale * grow, p.hy * u * scale * grow, p.hz * u * scale * grow, [col[0] * j, col[1] * j, col[2] * j, col[3]], speed * rnd(0.7, 1.3));
    }
  }

  // ── making pieces ──

  private add(b: Partial<Bit> & { x: number; y: number; z: number; hx: number; hy: number; hz: number; r: number; g: number; b: number }) {
    if (this.bits.length >= MAX_BITS) this.bits.splice(0, 40);
    this.bits.push({
      vx: 0, vy: 0, vz: 0, ay: rnd(0, 6.3), ax: rnd(0, 6.3), az: rnd(0, 6.3), wy: rnd(-9, 9), wx: rnd(-9, 9), wz: rnd(-9, 9),
      a: 1, age: 0, life: rnd(3.2, 5.2), still: false, ...b,
    });
  }

  /** a piece thrown from a point: away from (fromX, fromZ) and up */
  private throwBox(x: number, y: number, z: number, fromX: number, fromZ: number, hx: number, hy: number, hz: number, c: ArrayLike<number>, speed = 1, life?: number) {
    let dx = x - fromX, dz = z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    const out = rnd(0.6, 2.4) * speed;
    // a long piece does not spin as freely as a cube
    const long = Math.max(1, Math.max(hx, hy, hz) / Math.max(1e-4, Math.min(hx, hy, hz)) / 2);
    this.add({
      x, y, z, hx, hy, hz, r: c[0]!, g: c[1]!, b: c[2]!, a: c[3] ?? 1,
      vx: dx * out + rnd(-0.8, 0.8) * speed, vz: dz * out + rnd(-0.8, 0.8) * speed, vy: rnd(1.4, 4.2) * speed,
      wy: rnd(-9, 9) / long, wx: rnd(-9, 9) / long,
      ...(life ? { life } : {}),
    });
  }
  private throwBit(x: number, y: number, z: number, fromX: number, fromZ: number, size: number, c: ArrayLike<number>, speed = 1, life?: number) {
    this.throwBox(x, y, z, fromX, fromZ, size, size, size, c, speed, life);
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
    this.hurt.clear();
    this.hurtIds.clear();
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
    const hurtNow = new Set<number>();
    const blows = new Map<number, number>();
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
      // a building that is built and has taken its first blow is drawn as its own boxes, with the blows cut out of it
      const n = Math.min(MAX_BLOWS, Math.floor((1 - b.hp / max) / BLOW));
      if (b.progress >= 1 && b.kind !== "bridge" && b.kind !== "farm" && b.hp > 0 && n >= 1) {
        hurtNow.add(b.id);
        blows.set(b.id, n);
      }
    }
    let changed = hurtNow.size !== this.hurtIds.size;
    for (const id of hurtNow) if (!this.hurtIds.has(id)) changed = true;
    let work = 0;
    for (const id of hurtNow) {
      const snap = now.get(id)!;
      const n = blows.get(id)!;
      const key = this.key(snap.kind, snap.style, snap.age, snap.links, snap.owner);
      const c = this.hurt.get(id);
      if (c && c.key === key && c.blows === n) continue;
      // (a few at a time, so a whole town under fire does not stall a frame)
      if (c && work >= 4) continue;
      work++;
      const at = this.placeOf(snap);
      const model = this.modelFor(snap.kind, snap.style, snap.age, snap.links, snap.owner);
      const more = !!c && c.key === key && n > c.blows;
      const boxes = more ? c!.boxes : model.boxes.slice();
      const seen = near(at.x, at.z) && canSee(sim, p, at.x, at.z);
      const isWall = !!BUILDINGS[snap.kind].wall;
      for (let k = more ? c!.blows : 0; k < n; k++) {
        const gone = this.blow(model, boxes, id, k);
        // the pieces knocked off fly (only for new blows that can be seen)
        if (more && seen) this.throwBoxes(model, gone, at, 1, isWall ? 14 : 22, 1);
      }
      const out = new Out();
      faces(model, boxes, out, at);
      this.hurt.set(id, { key, blows: n, boxes, out, model });
      changed = true;
    }
    // things that are gone: a wall or building razed
    for (const [id, old] of this.bs) {
      if (now.has(id)) continue;
      const spec = BUILDINGS[old.kind];
      const hurt = this.hurt.get(id);
      const at = this.placeOf(old);
      if (old.progress >= 1 && near(at.x, at.z) && canSee(sim, p, at.x, at.z) && old.kind !== "bridge" && old.kind !== "farm") {
        // what was left of it
        const model = hurt?.model ?? this.modelFor(old.kind, old.style, old.age, old.links, old.owner);
        this.throwBoxes(model, hurt?.boxes ?? model.boxes, at, 1, spec.wall ? 120 : Math.min(420, 120 + spec.w * spec.h * 28), spec.wall ? 1.1 : 1.25);
      }
      if (hurt) changed = true;
      this.hurt.delete(id);
    }
    for (const id of [...this.hurt.keys()]) if (!hurtNow.has(id) && now.has(id)) { this.hurt.delete(id); changed = true; }
    this.bs = now;
    this.hurtIds = hurtNow;
    if (changed) this.rebuildHurt();
  }

  /** where a building stands: the middle of its tiles, on the lie of the land (walls on the flat), and which way it faces */
  private placeOf(b: BSnap): At {
    const spec = BUILDINGS[b.kind];
    if (b.by === undefined) b.by = spec.wall || spec.bridge ? 0 : this.groundOf(b.tx, b.ty, spec.w, spec.h);
    return { x: b.tx + spec.w / 2, y: b.by, z: b.ty + spec.h / 2, yaw: spec.wall || spec.bridge ? 0 : topHalf(b.owner) ? Math.PI : 0 };
  }

  private rebuildHurt() {
    const out = this.hurtOut;
    out.n = 0;
    for (const id of this.hurtIds) {
      const c = this.hurt.get(id);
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
        const m = this.treeModel(t);
        if (n.amount <= 0) this.throwBoxes(m, m.boxes, { x, y, z, yaw }, 1, 150, 1.1);
        else {
          // chips off the trunk, and a leaf or two
          this.chips(x, y + rnd(0.15, 0.4), z, 3, 0.04, PALETTES.trunk!);
          if (Math.random() < 0.6) this.chips(x, y + rnd(0.5, 0.9), z, 2, 0.045, PALETTES.wood!.slice(3));
        }
      } else {
        const kind = n.kind as "food" | "gold" | "stone";
        const v = (h1 * 3) | 0;
        const m = this.nodeModel(kind, v);
        if (n.amount <= 0) this.throwBoxes(m, m.boxes, { x: n.x + 0.5, y, z: n.y + 0.5, yaw }, 1, 70, 1);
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
      // planks and boards: long thin boxes, and a few blocks
      for (let k = 0; k < 40; k++) {
        const c = k % 7 === 0 ? [...team[0], 1] : pal[(Math.random() * pal.length) | 0]!;
        const plank = k % 3 !== 0;
        const L = rnd(0.07, 0.16) * big, w = rnd(0.015, 0.03) * big;
        const blk = rnd(0.03, 0.05) * big;
        this.throwBox(u.x + rnd(-0.4, 0.4) * big, y + rnd(0.1, 0.5), u.y + rnd(-0.3, 0.3) * big, u.x, u.y, plank ? L : blk, plank ? w : blk, plank ? w * 2 : blk, c, 0.9);
      }
      return;
    }
    const y = heightAt(u.x, u.y);
    const skin = SKIN[u.id % 3]!;
    const cloth = team[0];
    const dark = rgb("#5a4232");
    const mount = u.kind === "rider" ? 1.25 : 1;
    // a little figure of boxes: a head, a body, two arms, two legs
    const parts: [number, number, number, number, number, number, readonly number[]][] = [
      [0, 0.58, 0, 0.06, 0.06, 0.06, skin],
      [0, 0.38, 0, 0.09, 0.12, 0.05, cloth],
      [-0.14, 0.4, 0, 0.03, 0.1, 0.03, skin], [0.14, 0.4, 0, 0.03, 0.1, 0.03, skin],
      [-0.045, 0.14, 0, 0.04, 0.14, 0.04, dark], [0.045, 0.14, 0, 0.04, 0.14, 0.04, dark],
    ];
    for (const [px, py, pz, hx, hy, hz, c] of parts) this.throwBox(u.x + px * 1.3, y + py * 1.3 * mount, u.y + pz, u.x, u.y, hx * 1.3, hy * 1.3, hz * 1.3, [c[0]! * rnd(0.92, 1.08), c[1]! * rnd(0.92, 1.08), c[2]! * rnd(0.92, 1.08), 1], 0.8);
    // a little steel or wood from what they carried
    if (u.kind !== "villager") for (let k = 0; k < 3; k++) this.throwBox(u.x, y + 0.3, u.y, u.x, u.y, 0.015, 0.06, 0.015, [0.7, 0.72, 0.76, 1], 1);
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
        const low = ground + Math.max(b.hx, b.hy, b.hz) * 0.8;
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

  /** the pieces in flight, ready to draw (call after update) */
  flyingGeometry() {
    const out = this.dust;
    out.n = 0;
    for (const b of this.bits) {
      const left = b.life - b.age;
      const k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      if (k <= 0.02) continue;
      boxMesh(out, b.x, b.y, b.z, b.hx * k, b.hy * k, b.hz * k, b.ay, b.ax, b.az, b.r, b.g, b.b, b.a);
    }
    return { data: out.data, floats: out.n, verts: out.verts };
  }

  /** the boxes of the hurt buildings */
  wallGeometry() {
    return { data: this.hurtOut.data, floats: this.hurtOut.n, verts: this.hurtOut.verts };
  }
}
