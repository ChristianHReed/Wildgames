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
import { buildingModel, nodeModel, personModel, ramModel, riderModel, shipModel, stumpModel, treeModel } from "./models";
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
  /** also cut the animated parts (arms, legs, sails) into cubes: for things that only ever break, never move as voxels */
  all?: boolean;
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
      if (v[i + 7] !== 0 && !o.all) continue;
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
    if (v[t + 7] !== 0 && !o.all) continue;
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
  // solid all the way through: whatever the open air cannot reach is filled (a little darker), so a cut shows
  // the stuff it is made of and not an empty shell. Rooms with a way in from outside stay open.
  {
    const occ0 = new Int32Array(total);
    for (let q = 0; q < total; q++) occ0[q] = col[q]!;
    const air0 = outside(occ0, nx, ny, nz);
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
          const q = (j * nz + k) * nx + i;
          if (col[q] || air0[q]) continue;
          // the nearest cube of the shell above it (else below), for what it is made of
          let src = 0;
          for (let y = j + 1; y < ny && !src; y++) src = col[(y * nz + k) * nx + i]!;
          for (let y = j - 1; y >= 0 && !src; y--) src = col[(y * nz + k) * nx + i]!;
          if (!src) continue;
          const d = decode(src);
          col[q] = encode(d[0] * 0.8, d[1] * 0.8, d[2] * 0.8, d[3]);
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
  /** how many times it has split (a big piece that hits the ground hard breaks into two smaller ones) */
  gen: number;
};

const MAX_BITS = 3500;
/** how long the rubble of a building lies there (seconds) before it fades */
const RUBBLE = 12;
const GRAVITY = 11;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

/** where a thing stands in the world */
type Place = At & { scale: number };

/**
 * What every breakable thing in the game shares. A thing is cut into stretched boxes once (per look).
 * Each blow it takes cuts a block out of it, at a place every screen agrees on, and the box pieces that
 * come off fly. `step` is how much of its life one blow is, `size` how big a cut (of the thing), `max` the most blows.
 */
const KINDS = {
  building: { step: 0.03, size: 0.15, max: 32 },
  tree: { step: 0.1, size: 0.05, max: 8 },
  rock: { step: 0.12, size: 0.14, max: 7 },
  boat: { step: 0.06, size: 0.12, max: 16 },
  person: { step: 0.12, size: 0.16, max: 8 },
} as const;
type Kind = keyof typeof KINDS;

/** a hurt thing: the boxes it has left, and (if it is drawn from its boxes) the faces of them */
type Thing = {
  look: string;
  model: Model;
  boxes: Box[];
  blows: number;
  /** drawn from its boxes (buildings, trees, rocks, boats), else it only gives chunks (people, whose arms and legs swing) */
  show: boolean;
  /** moves about (boats), so its faces are placed again every frame */
  moving: boolean;
  /** its faces where it was made (at the origin) */
  local: Out;
  /** its faces in the world (for the ones that stand still) */
  world: Out;
  place: Place;
  seen: number;
};
type BSnap = { id: number; kind: BuildingKind; owner: PlayerId; tx: number; ty: number; hp: number; max: number; progress: number; links: number; style: number; age: number; hitAt: number; by: number | undefined };
type USnap = { id: number; kind: keyof typeof UNITS; owner: PlayerId; x: number; y: number; hp: number; hitAt: number; done: boolean; style: number; age: number; skin: number; yaw: number; onWall: boolean };

const NO_PLACE: Place = { x: 0, y: 0, z: 0, yaw: 0, scale: 1 };

/** put a thing's faces (made at the origin) where it stands */
function emitPlaced(src: Out, at: Place, dst: Out) {
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale;
  dst.ensure(src.n);
  const a = src.data, d = dst.data;
  let o = dst.n;
  for (let i = 0; i < src.n; i += STRIDE) {
    const lx = a[i]! * s, lz = a[i + 2]! * s;
    d[o] = at.x + lx * c + lz * sn;
    d[o + 1] = at.y + a[i + 1]! * s;
    d[o + 2] = at.z - lx * sn + lz * c;
    d[o + 3] = a[i + 3]!; d[o + 4] = a[i + 4]!; d[o + 5] = a[i + 5]!; d[o + 6] = a[i + 6]!; d[o + 7] = 0;
    o += STRIDE;
  }
  dst.n = o;
}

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
  private nodeMax = new Map<number, number>();
  private nodeWas = new Map<number, number>();
  private models = new Map<string, Model>();
  private parts = new Map<string, Mesh | null>();
  private things = new Map<string, Thing>();
  private hiddenKeys = new Set<string>();
  private work = 0;
  private hurtOut = new Out();
  /** counts up whenever the faces of the hurt things that stand still change, so the view knows to send them again */
  wallVersion = 0;
  private dust = new Out();
  /** how many pieces are flying */
  get flying() {
    return this.bits.length;
  }

  /** is this thing drawn from its own boxes (it is hurt) in place of the shared whole look? */
  hidden(id: number) {
    return this.hiddenKeys.has(`b${id}`);
  }
  hiddenNode(id: number) {
    return this.hiddenKeys.has(`n${id}`);
  }
  hiddenUnit(id: number) {
    return this.hiddenKeys.has(`u${id}`);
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
    return this.modelOf(`b${kind}${style}${age}${links}`, make, spec.w * spec.h <= 1 ? 0.04 : spec.w * spec.h > 12 ? 0.065 : 0.05, owner, true);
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
  /** just the moving bits of any model (a ship's sails), kept smooth while the rest is drawn from boxes; null if it has none */
  partsOf(key: string, make: () => Mesh): Mesh | null {
    if (this.parts.has(key)) return this.parts.get(key)!;
    const v = make().v;
    const mesh = new Mesh();
    for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) if (v[t + 7] !== 0) for (let k = 0; k < STRIDE * 3; k++) mesh.v.push(v[t + k]!);
    const r = mesh.v.length ? mesh : null;
    this.parts.set(key, r);
    return r;
  }
  private treeModel(t: number) {
    return this.modelOf(`tree${t}`, () => treeModel(t), 0.1, 99);
  }
  treeMesh(t: number): Mesh {
    return this.meshOf(this.treeModel(t), treeModel(t), false)!;
  }
  stumpMesh(): Mesh {
    return this.meshOf(this.modelOf("stump", stumpModel, 0.05, 99), stumpModel(), false)!;
  }
  private nodeModel(kind: "food" | "gold" | "stone", v: number) {
    return this.modelOf(`node${kind}${v}`, () => nodeModel(kind, v), 0.05, 99);
  }
  nodeMesh(kind: "food" | "gold" | "stone", v: number): Mesh {
    return this.meshOf(this.nodeModel(kind, v), nodeModel(kind, v), false)!;
  }
  /** boats, rams, people and riders: their boxes (arms and legs and sails cut too, since they break up, they do not move as boxes) */
  private unitModel(u: { kind: keyof typeof UNITS; owner: number; style: number; age: number; skin: number }): { model: Model; scale: number; kind: Kind; show: boolean; lift: number } {
    const spec = UNITS[u.kind];
    if (spec.naval) return { model: this.modelOf(`ship${u.kind}${u.age}`, () => shipModel(u.kind, u.age), 0.04, 99, false, false, { all: true }), scale: 1.45, kind: "boat", show: true, lift: WATER_Y + 0.02 };
    if (u.kind === "ram") return { model: this.modelOf("ram", ramModel, 0.035, u.owner, false, false, { all: true }), scale: 1.2, kind: "boat", show: true, lift: 0 };
    if (u.kind === "rider") return { model: this.modelOf(`rider${u.style}${u.skin}${u.age}`, () => riderModel(u.style as never, u.skin, u.age), 0.04, u.owner, false, false, { all: true }), scale: 1.25, kind: "person", show: false, lift: 0 };
    return { model: this.modelOf(`p${u.kind}${u.style}${u.skin}${u.age}`, () => personModel(u.kind, u.style as never, u.skin, "none", "", u.age), 0.025, u.owner, false, false, { all: true }), scale: 1.3, kind: "person", show: false, lift: 0 };
  }

  /** how many boxes and cubes a model is (for measuring) */
  static count(m: Model) {
    return { boxes: m.boxes.length, cubes: m.cubes };
  }

  // ── blows ──

  /**
   * blow number k on a thing: a block cut out of it where the blow lands (the same place every time for the
   * same thing and blow, so every screen sees the same damage). Returns what was knocked off.
   * Trees and rocks are hit low, where someone is working; the rest high, where it shows.
   */
  private blow(m: Model, boxes: Box[], id: number, k: number, kind: Kind): Box[] {
    if (!m.surface.length) return [];
    const h = (a: number) => hash(id * 131 + k, a, 77);
    const low = kind === "tree" || kind === "rock";
    let best = -1, by = low ? 1e9 : -1;
    // (a tree is chopped at the trunk: a few more tries, and the first low enough wins)
    for (let t = 0; t < (low ? 10 : 3); t++) {
      const q = m.surface[Math.floor(h(t) * m.surface.length)]!;
      const y = (q / (m.nx * m.nz)) | 0;
      if (low ? y < by : y > by) { by = y; best = q; }
      if (low && y <= m.ny * 0.3) break;
    }
    const cx = best % m.nx, cz = ((best / m.nx) | 0) % m.nz, cy = by;
    const base = Math.max(2, Math.round(Math.max(m.nx, m.ny, m.nz) * KINDS[kind].size * (0.7 + 0.6 * h(5))));
    const s = (a: number) => Math.max(1, Math.round(base * (0.7 + 0.6 * h(6 + a))));
    const sx = s(0), sy = s(1), sz = s(2);
    const x0 = cx - (sx >> 1), y0 = cy - (sy >> 1), z0 = cz - (sz >> 1);
    return carve(boxes, x0, y0, z0, x0 + sx, y0 + sy, z0 + sz);
  }

  /**
   * a thing has taken `n` blows in all: cut the ones it has not had yet, throw what comes off, and make its faces again.
   * `fly` is how many pieces to throw (0: none, when nobody can see it).
   */
  private hurtTo(tkey: string, kind: Kind, look: string, model: Model, at: Place, n: number, show: boolean, moving: boolean, fly: number, seed: number) {
    let t = this.things.get(tkey);
    if (t && t.look !== look) t = undefined;
    const fresh = !t;
    // (a few at a time, so a whole town under fire does not stall a frame)
    if (t && t.blows !== n && this.work >= 4) { t.seen = this.tick; return; }
    if (!t) {
      t = { look, model, boxes: model.boxes.slice(), blows: 0, show, moving, local: new Out(), world: new Out(), place: at, seen: this.tick };
      this.things.set(tkey, t);
    }
    t.seen = this.tick;
    const moved = t.place.x !== at.x || t.place.y !== at.y || t.place.z !== at.z || t.place.yaw !== at.yaw || t.place.scale !== at.scale;
    t.place = at;
    if (t.blows === n && !fresh) {
      // (still: only its place may have changed)
      if (moved && show && !moving) this.replace(t);
      return;
    }
    this.work++;
    for (let k = t.blows; k < n; k++) {
      const gone = this.blow(model, t.boxes, seed, k, kind);
      // (a thing met already hurt does not throw all its old blows again; only a first blow does)
      if ((!fresh || n === 1) && fly > 0) this.throwBoxes(model, gone, at, fly, 1, kind === "building" ? RUBBLE : undefined);
    }
    t.blows = n;
    if (show) {
      t.local.n = 0;
      faces(model, t.boxes, t.local);
      if (!moving) this.replace(t);
    }
    this.sync();
  }

  /** a still thing's faces, in the world again */
  private replace(t: Thing) {
    t.world.n = 0;
    emitPlaced(t.local, t.place, t.world);
    this.sync();
  }
  private sync() {
    this.dirty = true;
  }
  private dirty = false;

  /** what is left of a thing falls apart: its boxes thrown from where it stood */
  private breakUp(tkey: string, model: Model, at: Place, want: number, power: number, fly: boolean, life?: number) {
    const t = this.things.get(tkey);
    if (fly) this.throwBoxes(model, t?.boxes ?? model.boxes, at, want, power, life);
    if (t) {
      this.things.delete(tkey);
      this.sync();
    }
  }

  /** knock pieces off: split a box into a few chunks, whole cubes each, and throw them away from where it stood */
  private throwBoxes(m: Model, removed: Box[], at: Place, want: number, speed: number, life?: number) {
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
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), scale = at.scale;
    const { u } = m;
    for (const p of pieces) {
      if (Math.random() > keep) continue;
      const lx = m.ox + p.x * u, lz = m.oz + p.z * u;
      const col = decode(p.c);
      const j = rnd(0.94, 1.06);
      const wx = at.x + (lx * c + lz * sn) * scale, wz = at.z + (-lx * sn + lz * c) * scale;
      this.throwBox(wx, at.y + (m.oy + p.y * u) * scale, wz, at.x, at.z, p.hx * u * scale * grow, p.hy * u * scale * grow, p.hz * u * scale * grow, [col[0] * j, col[1] * j, col[2] * j, col[3]], speed * rnd(0.7, 1.3), life === undefined ? undefined : life * rnd(0.92, 1.05));
    }
  }

  // ── making pieces ──

  private add(b: Partial<Bit> & { x: number; y: number; z: number; hx: number; hy: number; hz: number; r: number; g: number; b: number }) {
    if (this.bits.length >= MAX_BITS) this.bits.splice(0, 40);
    this.bits.push({
      vx: 0, vy: 0, vz: 0, ay: rnd(0, 6.3), ax: rnd(0, 6.3), az: rnd(0, 6.3), wy: rnd(-9, 9), wx: rnd(-9, 9), wz: rnd(-9, 9),
      a: 1, age: 0, life: rnd(3.2, 5.2), still: false, gen: 0, ...b,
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

  // ── watching the game ──

  private reset(sim: Sim) {
    this.sim = sim;
    this.bits.length = 0;
    this.bs.clear();
    this.us.clear();
    this.things.clear();
    this.hiddenKeys.clear();
    this.nodeMax.clear();
    this.nodeWas.clear();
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
    this.work = 0;
    const lead = sim.lead[p];
    const near = (x: number, z: number) => x > r.x0 - 4 && x < r.x1 + 4 && z > r.z0 - 4 && z < r.z1 + 4;
    this.watchBuildings(sim, p, lead, near);
    this.watchNodes(sim, p, near);
    this.watchUnits(sim, p, lead, near);
    // things nobody asked about this frame (out of sight, gone) are forgotten; they come back the same from their hit points
    for (const [k, t] of this.things) if (t.seen !== this.tick) { this.things.delete(k); this.dirty = true; }
    if (this.dirty) this.rebuildHurt();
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
      const n = Math.min(KINDS.building.max, Math.floor((1 - b.hp / max) / KINDS.building.step));
      const tkey = `b${b.id}`;
      if (b.progress >= 1 && b.kind !== "bridge" && b.kind !== "farm" && b.hp > 0 && n >= 1) {
        const at = this.placeOf(snap);
        const seen = near(at.x, at.z) && canSee(sim, p, at.x, at.z);
        const look = this.key(snap.kind, snap.style, snap.age, snap.links, snap.owner);
        this.hurtTo(tkey, "building", look, this.modelFor(snap.kind, snap.style, snap.age, snap.links, snap.owner), at, n, true, false, seen ? (spec.wall ? 14 : 22) : 0, b.id);
        if (this.things.has(tkey)) this.hiddenKeys.add(tkey);
      } else this.hiddenKeys.delete(tkey);
    }
    // things that are gone: a wall or building razed
    for (const [id, old] of this.bs) {
      if (now.has(id)) continue;
      const spec = BUILDINGS[old.kind];
      const at = this.placeOf(old);
      this.hiddenKeys.delete(`b${id}`);
      const razed = old.progress >= 1 && near(at.x, at.z) && canSee(sim, p, at.x, at.z) && old.kind !== "bridge" && old.kind !== "farm";
      this.breakUp(`b${id}`, this.modelFor(old.kind, old.style, old.age, old.links, old.owner), at, spec.wall ? 120 : Math.min(420, 120 + spec.w * spec.h * 28), spec.wall ? 1.1 : 1.25, razed, RUBBLE);
    }
    this.bs = now;
  }

  /** where a building stands: the middle of its tiles, on the lie of the land (walls on the flat), and which way it faces */
  private placeOf(b: BSnap): Place {
    const spec = BUILDINGS[b.kind];
    if (b.by === undefined) b.by = spec.wall || spec.bridge ? 0 : this.groundOf(b.tx, b.ty, spec.w, spec.h);
    return { x: b.tx + spec.w / 2, y: b.by, z: b.ty + spec.h / 2, yaw: spec.wall || spec.bridge ? 0 : topHalf(b.owner) ? Math.PI : 0, scale: 1 };
  }

  private rebuildHurt() {
    this.dirty = false;
    const out = this.hurtOut;
    out.n = 0;
    this.hiddenKeys.forEach((k) => { if (!this.things.has(k)) this.hiddenKeys.delete(k); });
    for (const [, t] of this.things) {
      if (!t.show || t.moving || !t.blows) continue;
      out.ensure(t.world.n);
      out.data.set(t.world.data.subarray(0, t.world.n), out.n);
      out.n += t.world.n;
    }
    this.wallVersion++;
  }

  private groundOf(tx: number, ty: number, w: number, h: number) {
    let sum = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sum += reliefAt(tx + x + 0.5, ty + y + 0.5);
    return Math.max(0, sum / (w * h));
  }

  /** trees, bushes, gold and stone: each load someone takes cuts a few boxes off, and what is left falls when it is used up */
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
      const tkey = `n${n.id}`;
      const see = canSee(sim, p, n.x + 0.5, n.y + 0.5);
      const max = Math.max(this.nodeMax.get(n.id) ?? 0, n.amount);
      this.nodeMax.set(n.id, max);
      const h1 = hash(n.x, n.y, 1);
      const yaw = hash(n.x, n.y, 2) * 6.3;
      const x = n.x + 0.5 + (hash(n.x, n.y, 3) - 0.5) * 0.3;
      const z = n.y + 0.5 + (hash(n.x, n.y, 4) - 0.5) * 0.3;
      const y = heightAt(x, z);
      const grow = n.grew !== undefined && n.amount > 0 ? Math.min(1, 0.2 + (sim.clock - n.grew) / 5) : 1;
      const wood = n.kind === "wood";
      const t = h1 < 0.42 ? 0 : h1 < 0.72 ? 1 : h1 < 0.86 ? 2 : 3;
      const v = (h1 * 3) | 0;
      const kind = n.kind as "food" | "gold" | "stone";
      const full = kind === "food" ? 220 : kind === "gold" ? 400 : 340;
      const model = wood ? this.treeModel(t) : this.nodeModel(kind, v);
      const at: Place = wood ? { x, y, z, yaw, scale: (0.85 + hash(n.x, n.y, 5) * 0.35) * grow } : { x, y, z, yaw, scale: (0.75 + 0.45 * Math.min(1, n.amount / full)) * grow };
      if (n.amount <= 0) {
        this.hiddenKeys.delete(tkey);
        this.nodeMax.delete(n.id);
        // used up: what was left of it falls (only when it was just seen going)
        this.breakUp(tkey, model, at, wood ? 150 : 70, wood ? 1.1 : 1, was && prev > 0 && see);
        continue;
      }
      const k = wood ? "tree" : "rock";
      const nb = Math.min(KINDS[k].max, Math.floor((1 - n.amount / max) / KINDS[k].step));
      if (nb >= 1 && was) {
        this.hurtTo(tkey, k, wood ? `t${t}` : `${kind}${v}`, model, at, nb, true, false, see ? (wood ? 6 : 8) : 0, n.id);
        if (this.things.has(tkey)) this.hiddenKeys.add(tkey);
      } else if (nb < 1) {
        this.hiddenKeys.delete(tkey);
        if (this.things.delete(tkey)) this.dirty = true;
      } else if (this.things.has(tkey)) this.things.get(tkey)!.seen = this.tick;
    }
  }

  /** boats and rams are cut like buildings; people shed chunks (their arms and legs swing, so they stay smooth until they fall) */
  private watchUnits(sim: Sim, p: PlayerId, lead: PlayerId, near: (x: number, z: number) => boolean) {
    const now = new Map<number, USnap>();
    for (const u of sim.units) {
      const old = this.us.get(u.id);
      const age = ageOf(sim, u.owner);
      const yaw = Math.atan2(u.fx, u.fy);
      const snap: USnap = { id: u.id, kind: u.kind, owner: u.owner, x: u.x, y: u.y, hp: u.hp, hitAt: u.hitBy?.at ?? -99, done: old?.done ?? false, style: sim.style[u.owner]!, age, skin: u.id % 3, yaw, onWall: !!u.onWall };
      now.set(u.id, snap);
      if (u.hp <= 0) {
        if (!snap.done) {
          snap.done = true;
          this.unitBurst(sim, p, snap, near);
        }
        continue;
      }
      const tkey = `u${u.id}`;
      const kind: Kind = UNITS[u.kind].naval || u.kind === "ram" ? "boat" : "person";
      const max = UNITS[u.kind].hp;
      const n = Math.min(KINDS[kind].max, Math.floor((1 - u.hp / max) / KINDS[kind].step));
      const shown = near(u.x, u.y) && (u.owner === lead || canSee(sim, p, u.x, u.y));
      if (n < 1 || !shown) {
        this.hiddenKeys.delete(tkey);
        if (this.things.delete(tkey)) this.dirty = true;
        continue;
      }
      const info = this.unitModel(snap);
      const at = this.unitPlace(snap, info);
      const look = `${u.kind}${snap.style}${snap.skin}${age}`;
      this.hurtTo(tkey, info.kind, look, info.model, at, n, info.show, info.show, info.show ? 14 : 5, u.id);
      if (info.show && this.things.has(tkey)) this.hiddenKeys.add(tkey);
      else this.hiddenKeys.delete(tkey);
    }
    for (const [id, old] of this.us) {
      if (now.has(id) || old.done) continue;
      // gone from the list: fallen, if it was badly hurt and recently (not just gone into a boat or a building)
      const max = UNITS[old.kind].hp;
      this.hiddenKeys.delete(`u${id}`);
      if (old.hp <= max * 0.7 && this.clock - old.hitAt < 3) this.unitBurst(sim, p, old, near);
      else if (this.things.delete(`u${id}`)) this.dirty = true;
    }
    this.us = now;
  }

  private unitPlace(u: USnap, info: { scale: number; lift: number }): Place {
    const y = info.lift || heightAt(u.x, u.y) + (u.onWall ? 1 : 0);
    return { x: u.x, y, z: u.y, yaw: u.yaw, scale: info.scale };
  }

  /** a unit falls: what it still has of its boxes flies, big chunks first */
  private unitBurst(sim: Sim, p: PlayerId, u: USnap, near: (x: number, z: number) => boolean) {
    const seen = near(u.x, u.y) && canSee(sim, p, u.x, u.y);
    const info = this.unitModel(u);
    const naval = !!UNITS[u.kind].naval;
    this.hiddenKeys.delete(`u${u.id}`);
    this.breakUp(`u${u.id}`, info.model, this.unitPlace(u, info), naval ? 130 : u.kind === "rider" ? 70 : u.kind === "ram" ? 90 : 45, naval ? 0.9 : 0.8, seen);
  }

  // ── flying about ──

  private step(dt: number) {
    if (dt <= 0) return;
    const bits = this.bits;
    let w = 0;
    const n0 = bits.length;
    for (let i = 0; i < n0; i++) {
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
            // a big piece that lands hard breaks in two across its long way, and the halves fly on
            const big = Math.max(b.hx, b.hy, b.hz);
            if (Math.abs(b.vy) > 2.2 && big > 0.03 && b.gen < 3 && bits.length + n0 < MAX_BITS - 200) {
              const axis = b.hx >= b.hy && b.hx >= b.hz ? "hx" : b.hz >= b.hy ? "hz" : "hy";
              const half = b[axis] / 2;
              b[axis] = half;
              b.gen++;
              const twin: Bit = { ...b, vx: b.vx + rnd(-1, 1), vz: b.vz + rnd(-1, 1), vy: Math.abs(b.vy) * 0.5, wy: rnd(-8, 8), wx: rnd(-8, 8), age: b.age };
              if (axis === "hx") { b.x += Math.cos(b.ay) * half; b.z -= Math.sin(b.ay) * half; twin.x -= Math.cos(b.ay) * half; twin.z += Math.sin(b.ay) * half; }
              else if (axis === "hz") { b.x += Math.sin(b.ay) * half; b.z += Math.cos(b.ay) * half; twin.x -= Math.sin(b.ay) * half; twin.z -= Math.cos(b.ay) * half; }
              bits.push(twin);
            }
            b.vy = -b.vy * 0.4; b.vx *= 0.65; b.vz *= 0.65;
            b.wy *= 0.6; b.wx *= 0.6; b.wz *= 0.6;
          }
        }
      }
      bits[w++] = b;
    }
    // the new halves pushed on the end after the loop's range are kept too
    for (let i = n0; i < bits.length; i++) bits[w++] = bits[i]!;
    bits.length = w;
  }

  /** the pieces in flight, and the boats' boxes (which move), ready to draw (call after update) */
  flyingGeometry() {
    const out = this.dust;
    out.n = 0;
    for (const [, t] of this.things) if (t.show && t.moving && t.blows) emitPlaced(t.local, t.place, out);
    for (const b of this.bits) {
      const left = b.life - b.age;
      const k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      if (k <= 0.02) continue;
      boxMesh(out, b.x, b.y, b.z, b.hx * k, b.hy * k, b.hz * k, b.ay, b.ax, b.az, b.r, b.g, b.b, b.a);
    }
    return { data: out.data, floats: out.n, verts: out.verts };
  }

  /** the boxes of the hurt things that stand still (buildings, trees, rocks) */
  wallGeometry() {
    return { data: this.hurtOut.data, floats: this.hurtOut.n, verts: this.hurtOut.verts };
  }
}
void NO_PLACE;
