/**
 * Box-voxel engine (standalone, no dependencies).
 *
 * A voxel here is a BOX of whole cubes, not a fixed cube. Mesh -> small cubes -> runs of one colour merged
 * into long boxes (poles, planks, roof courses). Only faces open to the air are meshed (greedy rects).
 * Damage carves a block out: boxes split at its edges, the cut-out part is returned to throw as debris.
 *
 * Input mesh: triangle list, 6 floats per vertex: x,y,z,r,g,b (colours 0..1).
 * Output mesh: triangle list, 7 floats per vertex: x,y,z,r,g,b,a.
 */

export type Box = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; c: number };
export type Model = {
  u: number; // cube size
  ox: number; oy: number; oz: number; // where cube (0,0,0) starts
  nx: number; ny: number; nz: number; // grid size in cubes
  boxes: Box[];
  surface: Int32Array; // cube cell numbers facing open air (where a blow can land)
  cubes: number;
};
export type VoxelOpts = {
  origin?: [number, number, number]; dims?: [number, number, number]; // fixed grid (else fits the mesh)
  solid?: boolean; // fill each column between lowest and highest cube (walls, rocks)
  steps?: number; // colour steps per channel; fewer = longer boxes (default 7)
};
export type Placement = { x: number; y: number; z: number; yaw: number; scale?: number };

const q = (v: number, steps: number) => Math.round(Math.max(0, Math.min(1, v)) * steps);
/** colour packed in one int (0 = empty). 6 bits per channel max */
export const encode = (r: number, g: number, b: number, steps = 7) => 1 + ((q(r, steps) << 12) | (q(g, steps) << 6) | q(b, steps));
export const decode = (k: number, steps = 7): [number, number, number] => {
  const v = k - 1;
  return [((v >> 12) & 63) / steps, ((v >> 6) & 63) / steps, (v & 63) / steps];
};

export function voxelize(tris: ArrayLike<number>, u: number, o: VoxelOpts = {}): Model {
  const S = 6, steps = o.steps ?? 7;
  let ox: number, oy: number, oz: number, nx: number, ny: number, nz: number;
  if (o.origin && o.dims) { [ox, oy, oz] = o.origin; [nx, ny, nz] = o.dims; }
  else {
    let a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + S <= tris.length; i += S) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k]!, tris[i + k]!); b[k] = Math.max(b[k]!, tris[i + k]!); }
    if (!Number.isFinite(a[0]!)) { a = [0, 0, 0]; b = [u, u, u]; }
    [ox, oy, oz] = a as [number, number, number];
    nx = Math.floor((b[0]! - a[0]!) / u) + 1; ny = Math.floor((b[1]! - a[1]!) / u) + 1; nz = Math.floor((b[2]! - a[2]!) / u) + 1;
  }
  const total = nx * ny * nz, col = new Int32Array(total), votes = new Uint8Array(total);
  const mark = (x: number, y: number, z: number, key: number) => {
    const i = Math.floor((x - ox) / u), j = Math.floor((y - oy) / u), k = Math.floor((z - oz) / u);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const c = (j * nz + k) * nx + i;
    if (votes[c] === 0) { col[c] = key; votes[c] = 1; } // majority vote keeps edges crisp
    else if (col[c] === key) { if (votes[c]! < 255) votes[c]!++; }
    else votes[c]!--;
  };
  for (let t = 0; t + S * 3 <= tris.length; t += S * 3) {
    const P = (n: number) => [tris[t + n * S]!, tris[t + n * S + 1]!, tris[t + n * S + 2]!] as const;
    const A = P(0), B = P(1), C = P(2);
    const key = encode(tris[t + 3]!, tris[t + 4]!, tris[t + 5]!, steps);
    const e = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), Math.hypot(C[0] - B[0], C[1] - B[1], C[2] - B[2]), Math.hypot(A[0] - C[0], A[1] - C[1], A[2] - C[2]));
    const n = Math.max(1, Math.ceil(e / (u * 0.4))); // (no cap: a long triangle gets as many samples as it needs)
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const p = i / n, r = j / n;
      mark(A[0] + (B[0] - A[0]) * p + (C[0] - A[0]) * r, A[1] + (B[1] - A[1]) * p + (C[1] - A[1]) * r, A[2] + (B[2] - A[2]) * p + (C[2] - A[2]) * r, key);
    }
  }
  if (o.solid) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    let lo = -1, hi = -1;
    for (let j = 0; j < ny; j++) if (col[(j * nz + k) * nx + i]) { if (lo < 0) lo = j; hi = j; }
    if (lo < 0) continue;
    const d = decode(col[(hi * nz + k) * nx + i]!, steps), inner = encode(d[0] * 0.82, d[1] * 0.82, d[2] * 0.82, steps);
    for (let j = lo; j < hi; j++) { const c = (j * nz + k) * nx + i; if (!col[c]) col[c] = inner; }
  }
  return fromCells(col, u, [ox, oy, oz], [nx, ny, nz]);
}

/**
 * A model straight from a grid of colour keys (0 = empty, index (y*nz + z)*nx + x), greedy-merged into boxes.
 * This is how anything that is already cells (terrain, a world chunk, edited voxels) becomes the same kind of
 * model `voxelize` makes. `surface:false` skips the open-air surface list (only `blow` needs it).
 */
export function fromCells(col: Int32Array, u: number, origin: [number, number, number], dims: [number, number, number], o: { surface?: boolean } = {}): Model {
  const [ox, oy, oz] = origin, [nx, ny, nz] = dims, total = nx * ny * nz;
  const boxes = merge(col, nx, ny, nz);
  let cubes = 0; for (let c = 0; c < total; c++) if (col[c]) cubes++;
  const m: Model = { u, ox, oy, oz, nx, ny, nz, boxes, surface: new Int32Array(0), cubes };
  if (o.surface === false) return m;
  const occ = fillOcc(m, boxes), air = outside(occ, nx, ny, nz), surf: number[] = [];
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = (j * nz + k) * nx + i;
    if (occ[c] && (open(air, nx, ny, nz, i + 1, j, k) || open(air, nx, ny, nz, i - 1, j, k) || open(air, nx, ny, nz, i, j + 1, k) || open(air, nx, ny, nz, i, j - 1, k) || open(air, nx, ny, nz, i, j, k + 1) || open(air, nx, ny, nz, i, j, k - 1))) surf.push(c);
  }
  m.surface = Int32Array.from(surf);
  return m;
}

/** greedy merge: along x, then z, then y */
function merge(col: Int32Array, nx: number, ny: number, nz: number): Box[] {
  const used = new Uint8Array(col.length), boxes: Box[] = [];
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const i = (y * nz + z) * nx + x, c = col[i]!;
    if (!c || used[i]) continue;
    let x1 = x + 1; while (x1 < nx && col[i + (x1 - x)] === c && !used[i + (x1 - x)]) x1++;
    let z1 = z + 1;
    grow: while (z1 < nz) { for (let xx = x; xx < x1; xx++) { const j = (y * nz + z1) * nx + xx; if (col[j] !== c || used[j]) break grow; } z1++; }
    let y1 = y + 1;
    up: while (y1 < ny) { for (let zz = z; zz < z1; zz++) for (let xx = x; xx < x1; xx++) { const j = (y1 * nz + zz) * nx + xx; if (col[j] !== c || used[j]) break up; } y1++; }
    for (let yy = y; yy < y1; yy++) for (let zz = z; zz < z1; zz++) for (let xx = x; xx < x1; xx++) used[(yy * nz + zz) * nx + xx] = 1;
    boxes.push({ x0: x, y0: y, z0: z, x1, y1, z1, c });
  }
  return boxes;
}
function fillOcc(m: Model, boxes: Box[]) {
  const occ = new Uint8Array(m.nx * m.ny * m.nz), { nx, nz } = m;
  for (const b of boxes) for (let y = b.y0; y < b.y1; y++) for (let z = b.z0; z < b.z1; z++) { const r = (y * nz + z) * nx; occ.fill(1, r + b.x0, r + b.x1); }
  return occ;
}
let stack = new Int32Array(1 << 16);
/**
 * Empty cubes the open air reaches (sealed hollows are not "outside"). Everything above a column's highest solid
 * cube is air straight away; the flood then only walks the few empty cubes below that (overhangs, rooms, hollows),
 * so a chunk of plain ground costs one pass instead of a flood through all of its air.
 */
function outside(occ: Uint8Array, nx: number, ny: number, nz: number) {
  const air = new Uint8Array(occ.length), L = nx * nz, top = new Int32Array(L);
  for (let c = 0; c < L; c++) {
    let t = -1; for (let y = ny - 1; y >= 0; y--) if (occ[y * L + c]) { t = y; break; }
    top[c] = t; for (let y = t + 1; y < ny; y++) air[y * L + c] = 1;
  }
  let n = 0;
  const push = (c: number) => { if (!occ[c] && !air[c]) { air[c] = 1; if (n === stack.length) { const s = new Int32Array(n * 2); s.set(stack); stack = s; } stack[n++] = c; } };
  // seeds: the grid's open sides, and the empty cubes beside a column's air (below the neighbour column's top)
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const c = z * nx + x, t = top[c]!;
    if (x === 0 || z === 0 || x === nx - 1 || z === nz - 1) for (let y = 0; y <= t; y++) push(y * L + c);
    let hi = t;
    if (x > 0) hi = Math.max(hi, top[c - 1]!); if (x < nx - 1) hi = Math.max(hi, top[c + 1]!);
    if (z > 0) hi = Math.max(hi, top[c - nx]!); if (z < nz - 1) hi = Math.max(hi, top[c + nx]!);
    for (let y = t + 1; y <= hi; y++) {
      const i = y * L + c;
      if (x > 0) push(i - 1); if (x < nx - 1) push(i + 1); if (z > 0) push(i - nx); if (z < nz - 1) push(i + nx);
    }
  }
  for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) push(z * nx + x); // the bottom layer is open too
  while (n) {
    const c = stack[--n]!, x = c % nx, z = ((c / nx) | 0) % nz, y = (c / L) | 0;
    if (x > 0) push(c - 1); if (x < nx - 1) push(c + 1);
    if (z > 0) push(c - nx); if (z < nz - 1) push(c + nx);
    if (y > 0) push(c - L); if (y < ny - 1) push(c + L);
  }
  return air;
}
const open = (air: Uint8Array, nx: number, ny: number, nz: number, x: number, y: number, z: number) => x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || air[(y * nz + z) * nx + x] === 1;

/**
 * Cut a block (in cube coords, end-exclusive) out of `boxes` IN PLACE. Boxes it touches split at its edges
 * (a long plank becomes two planks). Returns the removed boxes to throw as debris.
 */
export function carve(boxes: Box[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box[] {
  const keep: Box[] = [], gone: Box[] = [];
  for (const b of boxes) {
    const ix0 = Math.max(b.x0, x0), ix1 = Math.min(b.x1, x1), iy0 = Math.max(b.y0, y0), iy1 = Math.min(b.y1, y1), iz0 = Math.max(b.z0, z0), iz1 = Math.min(b.z1, z1);
    if (ix0 >= ix1 || iy0 >= iy1 || iz0 >= iz1) { keep.push(b); continue; }
    const c = b.c;
    gone.push({ x0: ix0, y0: iy0, z0: iz0, x1: ix1, y1: iy1, z1: iz1, c });
    if (b.x0 < ix0) keep.push({ x0: b.x0, x1: ix0, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, c });
    if (ix1 < b.x1) keep.push({ x0: ix1, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, c });
    if (b.z0 < iz0) keep.push({ x0: ix0, x1: ix1, y0: b.y0, y1: b.y1, z0: b.z0, z1: iz0, c });
    if (iz1 < b.z1) keep.push({ x0: ix0, x1: ix1, y0: b.y0, y1: b.y1, z0: iz1, z1: b.z1, c });
    if (b.y0 < iy0) keep.push({ x0: ix0, x1: ix1, y0: b.y0, y1: iy0, z0: iz0, z1: iz1, c });
    if (iy1 < b.y1) keep.push({ x0: ix0, x1: ix1, y0: iy1, y1: b.y1, z0: iz0, z1: iz1, c });
  }
  boxes.length = 0; for (const b of keep) boxes.push(b);
  return gone;
}

/**
 * Deterministic blow: same (seed, k) always cuts the same place, so every client agrees on the damage.
 * `hash(a,b,c)` must return 0..1. Lands high on the outside. Returns the removed boxes.
 */
export function blow(m: Model, boxes: Box[], seed: number, k: number, hash: (a: number, b: number, c: number) => number, size = 0.15): Box[] {
  if (!m.surface.length) return [];
  const h = (a: number) => hash(seed * 131 + k, a, 77);
  let best = -1, by = -1;
  for (let t = 0; t < 3; t++) { const c = m.surface[Math.floor(h(t) * m.surface.length)]!; const y = (c / (m.nx * m.nz)) | 0; if (y > by) { by = y; best = c; } }
  const cx = best % m.nx, cz = ((best / m.nx) | 0) % m.nz;
  const base = Math.max(2, Math.round(Math.max(m.nx, m.ny, m.nz) * size * (0.7 + 0.6 * h(5))));
  const s = (a: number) => Math.max(1, Math.round(base * (0.7 + 0.6 * h(6 + a))));
  const sx = s(0), sy = s(1), sz = s(2), x0 = cx - (sx >> 1), y0 = by - (sy >> 1), z0 = cz - (sz >> 1);
  return carve(boxes, x0, y0, z0, x0 + sx, y0 + sy, z0 + sz);
}

/** growing vertex list: 7 floats per vertex (x,y,z,r,g,b,a) */
export class Out {
  data = new Float32Array(7 * 6 * 256); n = 0;
  ensure(f: number) { if (this.n + f <= this.data.length) return; const b = new Float32Array(Math.max(this.data.length * 2, this.n + f)); b.set(this.data.subarray(0, this.n)); this.data = b; }
  vert(x: number, y: number, z: number, r: number, g: number, b: number, a: number) { const d = this.data; let i = this.n; d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a; this.n = i; }
  quad(c: number[], r: number, g: number, b: number, a: number) {
    this.ensure(42);
    this.vert(c[0]!, c[1]!, c[2]!, r, g, b, a); this.vert(c[3]!, c[4]!, c[5]!, r, g, b, a); this.vert(c[6]!, c[7]!, c[8]!, r, g, b, a);
    this.vert(c[0]!, c[1]!, c[2]!, r, g, b, a); this.vert(c[6]!, c[7]!, c[8]!, r, g, b, a); this.vert(c[9]!, c[10]!, c[11]!, r, g, b, a);
  }
  get verts() { return this.n / 7; }
  get floats() { return this.data.subarray(0, this.n); }
}

const quadBuf = new Array<number>(12).fill(0), scratch = { buf: new Int32Array(1 << 14) };
const HERE: Placement = { x: 0, y: 0, z: 0, yaw: 0 };

/**
 * Mesh only the faces open to the air, merged into the fewest rectangles, placed in the world (yaw about Y).
 * Every quad is wound counter-clockwise seen from outside, so back faces can be culled.
 * `beyond(x, y, z)` says whether a cube just outside the grid (in this model's cube coordinates) is solid. A world
 * cut into chunks passes the neighbouring chunks here, so faces pressed against a neighbour's solid cubes (the
 * chunk seams) are not meshed. Without it, everything outside the grid is open air.
 */
export function faces(m: Model, boxes: Box[], out: Out, at: Placement = HERE, alpha = 1, steps = 7, beyond?: (x: number, y: number, z: number) => boolean) {
  const { nx, ny, nz, u } = m, sc = at.scale ?? 1;
  const air = outside(fillOcc(m, boxes), nx, ny, nz), c = Math.cos(at.yaw), sn = Math.sin(at.yaw);
  const place = (k: number, X: number, Y: number, Z: number) => {
    const lx = (m.ox + X * u) * sc, lz = (m.oz + Z * u) * sc;
    quadBuf[k * 3] = at.x + lx * c + lz * sn; quadBuf[k * 3 + 1] = at.y + (m.oy + Y * u) * sc; quadBuf[k * 3 + 2] = at.z - lx * sn + lz * c;
  };
  // 1. every open cube face, grouped by the plane it lies in (axis, side, layer), with its colour
  const dims = [nx, ny, nz], planes = new Map<number, number[]>(), lo = [0, 0, 0], hi = [0, 0, 0], probe = [0, 0, 0], P = [0, 0, 0];
  for (const bx of boxes) {
    lo[0] = bx.x0; lo[1] = bx.y0; lo[2] = bx.z0; hi[0] = bx.x1; hi[1] = bx.y1; hi[2] = bx.z1;
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, plus = (f & 1) === 0;
      if (ax === 1 && !plus && bx.y0 === 0) continue; // underneath is never seen
      const pa = (ax + 1) % 3, pb = (ax + 2) % 3, na = dims[pa]!;
      const layer = plus ? hi[ax]! : lo[ax]!, key = f * 4096 + layer;
      probe[ax] = plus ? hi[ax]! : lo[ax]! - 1;
      let list: number[] | undefined;
      for (let b = lo[pb]!; b < hi[pb]!; b++) for (let a = lo[pa]!; a < hi[pa]!; a++) {
        probe[pa] = a; probe[pb] = b;
        const px = probe[0]!, py = probe[1]!, pz = probe[2]!;
        const ex = px < 0 || py < 0 || pz < 0 || px >= nx || py >= ny || pz >= nz ? !beyond || !beyond(px, py, pz) : air[(py * nz + pz) * nx + px] === 1;
        if (!ex) continue;
        if (!list) { list = planes.get(key); if (!list) planes.set(key, (list = [])); }
        list.push(b * na + a, bx.c);
      }
    }
  }
  // 2. each plane merged into the fewest rectangles of one colour, across box edges: a flat field of one colour is
  // one quad however many boxes it is made of
  for (const [key, list] of planes) {
    const f = Math.floor(key / 4096), layer = key % 4096, ax = f >> 1, plus = (f & 1) === 0, pa = (ax + 1) % 3, pb = (ax + 2) % 3, na = dims[pa]!, nb = dims[pb]!;
    if (na * nb > scratch.buf.length) scratch.buf = new Int32Array(na * nb * 2);
    const mk = scratch.buf;
    let a0 = na, a9 = 0, b0 = nb, b9 = 0;
    for (let n = 0; n < list.length; n += 2) {
      const i = list[n]!, a = i % na, b = (i / na) | 0; mk[i] = list[n + 1]!;
      if (a < a0) a0 = a; if (a > a9) a9 = a; if (b < b0) b0 = b; if (b > b9) b9 = b;
    }
    for (let b = b0; b <= b9; b++) for (let a = a0; a <= a9; a++) {
      const k = mk[b * na + a]!;
      if (!k) continue;
      let a1 = a + 1; while (a1 <= a9 && mk[b * na + a1] === k) a1++;
      let b1 = b + 1; row: while (b1 <= b9) { for (let aa = a; aa < a1; aa++) if (mk[b1 * na + aa] !== k) break row; b1++; }
      for (let bb = b; bb < b1; bb++) mk.fill(0, bb * na + a, bb * na + a1);
      // corners go +a then +b: counter-clockwise from the + side, so a − face takes them the other way round
      for (let q = 0; q < 4; q++) { const j = plus ? q : (4 - q) & 3; P[ax] = layer; P[pa] = j === 1 || j === 2 ? a1 : a; P[pb] = j >= 2 ? b1 : b; place(q, P[0]!, P[1]!, P[2]!); }
      const [cr, cg, cb] = decode(k, steps);
      out.quad(quadBuf, cr, cg, cb, alpha);
    }
  }
}

// ── debris ──
export type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; ay: number; ax: number; az: number; wy: number; wx: number; wz: number; hx: number; hy: number; hz: number; r: number; g: number; b: number; a: number; age: number; life: number; still: boolean };
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const FACE_Q = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]] as const;

/** flying, bouncing, fading box pieces. Give it a ground-height function. Call step(dt) then mesh(). */
export class Debris {
  bits: Bit[] = []; out = new Out();
  constructor(public ground: (x: number, z: number) => number = () => 0, public max = 2200, public gravity = 11) {}
  throwBox(x: number, y: number, z: number, fromX: number, fromZ: number, hx: number, hy: number, hz: number, rgb: ArrayLike<number>, speed = 1, life = rnd(3.2, 5.2)) {
    if (this.bits.length >= this.max) this.bits.splice(0, 40);
    let dx = x - fromX, dz = z - fromZ; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const out = rnd(0.6, 2.4) * speed, long = Math.max(1, Math.max(hx, hy, hz) / Math.max(1e-4, Math.min(hx, hy, hz)) / 2);
    this.bits.push({ x, y, z, hx, hy, hz, r: rgb[0]!, g: rgb[1]!, b: rgb[2]!, a: rgb[3] ?? 1, vx: dx * out + rnd(-0.8, 0.8) * speed, vz: dz * out + rnd(-0.8, 0.8) * speed, vy: rnd(1.4, 4.2) * speed,
      ay: rnd(0, 6.3), ax: rnd(0, 6.3), az: rnd(0, 6.3), wy: rnd(-9, 9) / long, wx: rnd(-9, 9) / long, wz: rnd(-9, 9), age: 0, life, still: false });
  }
  /** throw removed boxes (from carve/blow) as debris; big boxes become a few chunks; `want` caps the piece count */
  throwBoxes(m: Model, removed: Box[], at: Placement, want = 20, speed = 1, steps = 7) {
    const sc = at.scale ?? 1, pieces: { x: number; y: number; z: number; hx: number; hy: number; hz: number; c: number }[] = [];
    for (const b of removed) {
      const dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0, cl = (n: number) => Math.min(3, Math.max(1, Math.round(n / 5)));
      const px = cl(dx), py = cl(dy), pz = cl(dz);
      for (let i = 0; i < px; i++) for (let j = 0; j < py; j++) for (let k = 0; k < pz; k++) {
        const x0 = b.x0 + Math.floor(dx * i / px), x1 = b.x0 + Math.floor(dx * (i + 1) / px), y0 = b.y0 + Math.floor(dy * j / py), y1 = b.y0 + Math.floor(dy * (j + 1) / py), z0 = b.z0 + Math.floor(dz * k / pz), z1 = b.z0 + Math.floor(dz * (k + 1) / pz);
        pieces.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, c: b.c });
      }
    }
    if (!pieces.length) return;
    const keep = Math.min(1, want / pieces.length), grow = Math.min(1.8, Math.cbrt(1 / keep)), c = Math.cos(at.yaw), sn = Math.sin(at.yaw), u = m.u;
    for (const p of pieces) {
      if (Math.random() > keep) continue;
      const lx = m.ox + p.x * u, lz = m.oz + p.z * u, col = decode(p.c, steps), j = rnd(0.94, 1.06);
      this.throwBox(at.x + (lx * c + lz * sn) * sc, at.y + (m.oy + p.y * u) * sc, at.z + (-lx * sn + lz * c) * sc, at.x, at.z, p.hx * u * sc * grow, p.hy * u * sc * grow, p.hz * u * sc * grow, [col[0] * j, col[1] * j, col[2] * j, 1], speed * rnd(0.7, 1.3));
    }
  }
  step(dt: number, waterY = -Infinity) {
    if (dt <= 0) return; const bits = this.bits; let w = 0;
    for (const b of bits) {
      b.age += dt; if (b.age >= b.life) continue;
      if (!b.still) {
        b.vy -= this.gravity * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.ay += b.wy * dt; b.ax += b.wx * dt; b.az += b.wz * dt;
        let g = this.ground(b.x, b.z); const wet = g < waterY; if (wet) g = waterY - 0.04;
        const low = g + Math.max(b.hx, b.hy, b.hz) * 0.8;
        if (b.y < low) {
          b.y = low;
          if (wet) { b.vx *= 0.2; b.vz *= 0.2; b.vy = -0.4; b.life = Math.min(b.life, b.age + 0.5); }
          else if (Math.abs(b.vy) < 1.2) { b.still = true; b.vx = b.vy = b.vz = b.wy = b.wx = b.wz = 0; }
          else { b.vy = -b.vy * 0.4; b.vx *= 0.65; b.vz *= 0.65; b.wy *= 0.6; b.wx *= 0.6; b.wz *= 0.6; }
        }
      }
      bits[w++] = b;
    }
    bits.length = w;
  }
  /** all pieces as one triangle list (7 floats/vertex), shrinking away over their last 0.8 s */
  mesh(): Out {
    const out = this.out; out.n = 0; const q = new Array<number>(12).fill(0), cr = new Float32Array(24);
    for (const b of this.bits) {
      const left = b.life - b.age, k = left < 0.8 ? Math.max(0, left / 0.8) : 1; if (k <= 0.02) continue;
      const cy = Math.cos(b.ay), sy = Math.sin(b.ay), cx = Math.cos(b.ax), sx = Math.sin(b.ax), cz = Math.cos(b.az), sz = Math.sin(b.az);
      for (let i = 0; i < 8; i++) {
        let px = (i & 1 ? 1 : -1) * b.hx * k, py = (i & 2 ? 1 : -1) * b.hy * k, pz = (i & 4 ? 1 : -1) * b.hz * k, t = px * cz - py * sz; py = px * sz + py * cz; px = t;
        t = py * cx - pz * sx; pz = py * sx + pz * cx; py = t; t = px * cy + pz * sy; pz = -px * sy + pz * cy; px = t;
        cr[i * 3] = b.x + px; cr[i * 3 + 1] = b.y + py; cr[i * 3 + 2] = b.z + pz;
      }
      for (const f of FACE_Q) { for (let j = 0; j < 4; j++) { q[j * 3] = cr[f[j]! * 3]!; q[j * 3 + 1] = cr[f[j]! * 3 + 1]!; q[j * 3 + 2] = cr[f[j]! * 3 + 2]!; } out.quad(q, b.r, b.g, b.b, b.a); }
    }
    return out;
  }
}
