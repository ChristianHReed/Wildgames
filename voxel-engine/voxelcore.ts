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
  surface?: boolean; // false: skip the open-air surface list (only `blow` needs it)
};
export type Placement = { x: number; y: number; z: number; yaw: number; scale?: number };

const q = (v: number, steps: number) => Math.round(Math.max(0, Math.min(1, v)) * steps);
/** colour packed in one int (0 = empty). 6 bits per channel max */
export const encode = (r: number, g: number, b: number, steps = 7) => 1 + ((q(r, steps) << 12) | (q(g, steps) << 6) | q(b, steps));
export const decode = (k: number, steps = 7): [number, number, number] => {
  const v = k - 1;
  return [((v >> 12) & 63) / steps, ((v >> 6) & 63) / steps, (v & 63) / steps];
};

export function voxelize(tris: ArrayLike<number>, u: number, o: VoxelOpts = {}): Model { return voxelizing(tris, u, o)()!; }
/** `voxelize` in slices: each call of what it returns goes on for about `ms` and gives the model once it is done (null: call again) */
export function voxelizing(tris: ArrayLike<number>, u: number, o: VoxelOpts = {}): (ms?: number) => Model | null {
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
  let t = 0;
  return (ms = Infinity) => {
    const until = ms === Infinity ? 0 : performance.now() + ms;
    for (let c = 0; t + S * 3 <= tris.length; t += S * 3) {
      if (until && (++c & 63) === 0 && performance.now() > until) return null;
      const ax = tris[t]!, ay = tris[t + 1]!, az = tris[t + 2]!, bx = tris[t + S]! - ax, by = tris[t + S + 1]! - ay, bz = tris[t + S + 2]! - az, cx = tris[t + S * 2]! - ax, cy = tris[t + S * 2 + 1]! - ay, cz = tris[t + S * 2 + 2]! - az;
      const key = encode(tris[t + 3]!, tris[t + 4]!, tris[t + 5]!, steps);
      const e = Math.max(Math.hypot(bx, by, bz), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(cx, cy, cz));
      const n = Math.max(1, Math.ceil(e / (u * 0.4))); // (no cap: a long triangle gets as many samples as it needs)
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const p = i / n, r = j / n;
        const x = Math.floor((ax + bx * p + cx * r - ox) / u), y = Math.floor((ay + by * p + cy * r - oy) / u), z = Math.floor((az + bz * p + cz * r - oz) / u);
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const q = (y * nz + z) * nx + x, v = votes[q]!;
        if (v === 0) { col[q] = key; votes[q] = 1; } // majority vote keeps edges crisp
        else if (col[q] === key) { if (v < 255) votes[q] = v + 1; }
        else votes[q] = v - 1;
      }
    }
    if (o.solid) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      let lo = -1, hi = -1;
      for (let j = 0; j < ny; j++) if (col[(j * nz + k) * nx + i]) { if (lo < 0) lo = j; hi = j; }
      if (lo < 0) continue;
      const d = decode(col[(hi * nz + k) * nx + i]!, steps), inner = encode(d[0] * 0.82, d[1] * 0.82, d[2] * 0.82, steps);
      for (let j = lo; j < hi; j++) { const c = (j * nz + k) * nx + i; if (!col[c]) col[c] = inner; }
    }
    return fromCells(col, u, [ox, oy, oz], [nx, ny, nz], { surface: o.surface });
  };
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
export function faces(m: Model, boxes: Box[], out: Out, at: Placement = HERE, alpha = 1, steps = 7, beyond?: (x: number, y: number, z: number) => boolean, shape?: Shapes) {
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
      // (with shapes: a shaped cube draws its own top and sides, and a face looking into a shaped cube shows where
      // that cube's side is lowered; the face under a shaped cube stays hidden, as its bottom is whole)
      const own = plus ? -1 : 1, side = ax === 1 ? -1 : SIDE_OF[ax * 2 + (plus ? 1 : 0)]!;
      for (let b = lo[pb]!; b < hi[pb]!; b++) for (let a = lo[pa]!; a < hi[pa]!; a++) {
        probe[pa] = a; probe[pb] = b;
        const px = probe[0]!, py = probe[1]!, pz = probe[2]!;
        const inside = !(px < 0 || py < 0 || pz < 0 || px >= nx || py >= ny || pz >= nz);
        let ex = inside ? air[(py * nz + pz) * nx + px] === 1 : !beyond || !beyond(px, py, pz);
        if (shape) {
          if (!(ax === 1 && !plus)) { // its own cube shaped: drawn by shapeFaces (all but its bottom)
            probe[ax] += own;
            const oc = shape.code[(probe[1]! * nz + probe[2]!) * nx + probe[0]!]!;
            probe[ax] -= own;
            if (oc) continue;
          }
          if (!ex && side >= 0) {
            const k = inside ? shape.code[(py * nz + pz) * nx + px]! : shape.beyond ? shape.beyond(px, py, pz) : 0;
            if (k && sideLow(k - 1, side)) ex = true;
          } else if (ex && side >= 0 && py > 0) {
            // open, but the shaped cube under that cell fills it up to the top along this face (smoothed ground):
            // hidden
            const k = inside ? shape.code[((py - 1) * nz + pz) * nx + px]! : shape.beyond ? shape.beyond(px, py - 1, pz) : 0;
            if (k && cornerOf(k - 1, SIDE_CORNERS[side]![0]) >= 2 * LEVELS && cornerOf(k - 1, SIDE_CORNERS[side]![1]) >= 2 * LEVELS) ex = false;
          }
        }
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

// ── shapes: slopes, corners and bevels ──
/**
 * A cube can be drawn as a SHAPE instead: each of its four top corners stands at its own height, in sixteenths
 * of a cube from its bottom (0) to its top (16), or up to a cube above its top (32) where the ground is smoothed.
 *
 * Two rules decide the heights, both from the neighbours alone, so a shape costs no memory per cube, changes by
 * itself when a neighbour is broken or placed, and every cube meeting at a corner agrees on its height (no cracks).
 * Collision, picking and breaking still use the whole cube.
 *
 * Stepped (no `ground` in the rules): looking at the four columns around a corner of the top of cube (x, y, z):
 *  - something solid one layer up in any of them: full height (a slope never digs under a higher neighbour);
 *  - else one of them is open at y but solid at y - 1 (a step of one cube): down on the bottom, a slope;
 *  - else one of them is open at y and y - 1 (a drop of two or more, a cliff) and `bevel`: half height;
 *  - else full height.
 * That gives wedges, corners, ridges, saddles and bevels: one cube steps turned into 45° ramps.
 *
 * Smooth (`ground` given): a corner stands at a soft average (binomial weights) of the ground's height in the
 * columns round it, `reach` columns each way, rounded to sixteenths. A ramp of one-cube terraces becomes one even
 * slope, and a staircase outline seen from above becomes a curve. It is still held to the cube: never under a
 * higher neighbour, never below the cube's bottom, and above its top only where `fill` allows (up to one cube),
 * so a dug hole stays a hole.
 *
 * A code packs the four corners (6 bits each) in the order (x0,z0) (x1,z0) (x1,z1) (x0,z1); all four at 16
 * (CUBE_CODE) is a plain cube.
 */
export const LEVELS = 16;
const FULL_CODE = (h0: number, h1: number, h2: number, h3: number) => h0 | (h1 << 6) | (h2 << 12) | (h3 << 18);
export const CUBE_CODE = FULL_CODE(16, 16, 16, 16);
/** corner k's height (0..32, sixteenths of a cube above its bottom) in a shape code */
export const cornerOf = (code: number, k: number) => (code >> (k * 6)) & 63;
/** what a shape sampler needs: solid(x, y, z) for any cube (outside a model too), and which solid cubes may be shaped */
export type ShapeRules = {
  solid: (x: number, y: number, z: number) => boolean;
  can: (x: number, y: number, z: number) => boolean;
  /** cliff tops get a half-height bevel (default true; stepped rule only) */
  bevel?: boolean;
  /**
   * Smooth ground: the height of the ground's top in column (x, z), in cubes (a column solid in layers 0..t-1 is
   * t), or NaN where there is no ground. Given, corners follow a soft average of it instead of the stepped rule.
   */
  ground?: (x: number, z: number) => number;
  /** how many columns each way the average reaches (default 3: six columns across, binomial weights) */
  reach?: number;
  /** may the top of cube (x, y, z) be drawn above the cube, up to a whole cube higher (filling a step in)? */
  fill?: (x: number, y: number, z: number) => boolean;
  /** the average at grid point (X, Z) worked out ahead (as smoothGround would), for speed */
  average?: (X: number, Z: number) => number;
  /** remembers each grid point's average while one model is shaped (a corner is shared by four cubes); keyed by smoothKey */
  memo?: Map<number, number>;
};
/** the key of grid point (X, Z) in ShapeRules.memo */
export const smoothKey = (X: number, Z: number) => (X + 32768) * 65536 + (Z + 32768);
/** a model's shaped cubes: code + 1 per cube (0: a plain cube), and the code of a cube just outside it */
export type Shapes = { code: Uint32Array; beyond?: (x: number, y: number, z: number) => number;
  /** the colour of each shaped cube (set by shapeCodes) */
  col?: Int32Array };
/** the side of a shaped cube a face looks into, by the face's axis and side: -x side 0, +x 1, -z 2, +z 3 */
const SIDE_OF = [1, 0, -1, -1, 3, 2]; // (a face on a cube's + side looks into the - side of the next cube)
/** a side's two corners (indices into the code) */
const SIDE_CORNERS = [[0, 3], [1, 2], [0, 1], [3, 2]] as const;
/** the same two corners seen from the cube across that side */
const ACROSS = [[1, 2], [0, 3], [3, 2], [0, 1]] as const;
/** is any corner on that side below full height? */
const sideLow = (code: number, side: number) => cornerOf(code, SIDE_CORNERS[side]![0]) < LEVELS || cornerOf(code, SIDE_CORNERS[side]![1]) < LEVELS;
const CORNER_XZ = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
const binomial = (n: number) => { const w = [1]; for (let i = 0; i < n; i++) { w.push(1); for (let j = w.length - 2; j > 0; j--) w[j]! += w[j - 1]!; } return w; };
const weightsOf = new Map<number, number[]>();
/** the weights smoothGround averages `reach` columns each way with (2·reach of them, binomial) */
export function smoothWeights(reach = 3) {
  let w = weightsOf.get(reach);
  if (!w) { w = binomial(2 * reach - 1); weightsOf.set(reach, w); }
  return w;
}

/** the stepped height (0, 8 or 16) of the top corner at grid point (X, Z) of a cube in layer y */
function cornerLevel(r: ShapeRules, X: number, y: number, Z: number) {
  let lvl = LEVELS;
  for (let n = 0; n < 4; n++) {
    const x = X - 1 + (n & 1), z = Z - 1 + (n >> 1);
    if (r.solid(x, y + 1, z)) return LEVELS;
    if (!r.solid(x, y, z)) lvl = Math.min(lvl, r.solid(x, y - 1, z) ? 0 : r.bevel === false ? LEVELS : LEVELS / 2);
  }
  return lvl;
}
/** the soft average of the ground's height round grid point (X, Z), in cubes (NaN with no ground near) */
export function smoothGround(r: ShapeRules, X: number, Z: number) {
  const key = r.memo ? smoothKey(X, Z) : 0, hit = r.memo?.get(key);
  if (hit !== undefined) return hit;
  const R = r.reach ?? 3, w = smoothWeights(R);
  let sum = 0, wt = 0;
  for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) {
    const t = r.ground!(X - R + i, Z - R + j);
    if (t !== t) continue;
    const k = w[i]! * w[j]!;
    sum += t * k; wt += k;
  }
  const S = wt ? sum / wt : NaN;
  r.memo?.set(key, S);
  return S;
}
/**
 * The smooth height (0..32) of the top corner at grid point (X, Z) of cube (x, y, z). Every smoothed column at
 * the corner gets the same height where it can: not below any of their tops less one cube (or a plain cube
 * under a top would stick out of the slope next door), not above any of their tops (plus a cube where it may
 * fill). Where no height fits them all (a cliff), each keeps to its own cube and the sides show.
 */
function smoothLevel(r: ShapeRules, X: number, y: number, Z: number, fill: boolean) {
  const S = r.average ? r.average(X, Z) : smoothGround(r, X, Z);
  if (S !== S) return LEVELS;
  let A = -Infinity, B = Infinity, lo = y;
  for (let n = 0; n < 4; n++) {
    const cx = X - 1 + (n & 1), cz = Z - 1 + (n >> 1);
    if (r.solid(cx, y + 1, cz)) lo = y + 1; // (never dig under something higher)
    const t = r.ground!(cx, cz);
    if (t !== t || t < 1 || r.solid(cx, t, cz) || !r.can(cx, t - 1, cz)) continue; // (its top is not smoothed)
    A = Math.max(A, t - 1); B = Math.min(B, r.fill && r.fill(cx, t - 1, cz) ? t + 1 : t);
  }
  const V = A <= B ? Math.min(B, Math.max(A, S)) : S;
  return Math.max(Math.round((lo - y) * LEVELS), Math.min(fill ? 2 * LEVELS : LEVELS, Math.round((V - y) * LEVELS)));
}
/** the shape code of cube (x, y, z), or CUBE_CODE when it is drawn as a plain cube (or is not one that may be shaped) */
export function shapeAt(r: ShapeRules, x: number, y: number, z: number) {
  if (!r.solid(x, y, z) || r.solid(x, y + 1, z) || !r.can(x, y, z)) return CUBE_CODE;
  let code = 0;
  if (r.ground) {
    const fill = !!r.fill && r.fill(x, y, z);
    for (let k = 0; k < 4; k++) code |= smoothLevel(r, x + CORNER_XZ[k]![0], y, z + CORNER_XZ[k]![1], fill) << (k * 6);
  } else for (let k = 0; k < 4; k++) code |= cornerLevel(r, x + CORNER_XZ[k]![0], y, z + CORNER_XZ[k]![1]) << (k * 6);
  return code;
}
/** the shapes of a model's cubes: only the tops of its boxes are looked at (a shaped cube always has air above) */
export function shapeCodes(m: Model, boxes: Box[], r: ShapeRules): Shapes & { n: number } {
  const { nx, ny, nz } = m, code = new Uint32Array(nx * ny * nz);
  let n = 0, col: Int32Array | undefined;
  for (const b of boxes) {
    const y = b.y1 - 1;
    for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) {
      const k = shapeAt(r, x, y, z);
      if (k === CUBE_CODE) continue;
      const i = (y * nz + z) * nx + x;
      code[i] = k + 1; n++;
      (col ??= new Int32Array(code.length))[i] = b.c;
    }
  }
  return { code, n, col };
}
/**
 * Mesh the shaped cubes (their top, and their sides where they stand above what is next to them), counter-
 * clockwise from outside, in the cube's colour. Faces of plain cubes come from `faces` given the same shapes;
 * together they close up.
 */
export function shapeFaces(m: Model, sh: Shapes, solid: (x: number, y: number, z: number) => boolean, out: Out, at: Placement = HERE, alpha = 1, steps = 7) {
  const { nx, ny, nz, u } = m, sc = at.scale ?? 1, c = Math.cos(at.yaw), sn = Math.sin(at.yaw), code = sh.code, L = LEVELS;
  const P = new Float32Array(15), topDone = new Uint8Array(code.length); // (P: a polygon's corners, placed in the world)
  const put = (i: number, X: number, Y: number, Z: number) => {
    const lx = (m.ox + X * u) * sc, lz = (m.oz + Z * u) * sc;
    P[i * 3] = at.x + lx * c + lz * sn; P[i * 3 + 1] = at.y + (m.oy + Y * u) * sc; P[i * 3 + 2] = at.z - lx * sn + lz * c;
  };
  // a triangle of P's corners, turned to face along (nx, ny, nz) in the model's own frame
  const tri = (a: number, b: number, d: number, fx: number, fy: number, fz: number, r: number, g: number, bl: number) => {
    const ux = P[b * 3]! - P[a * 3]!, uy = P[b * 3 + 1]! - P[a * 3 + 1]!, uz = P[b * 3 + 2]! - P[a * 3 + 2]!;
    const vx = P[d * 3]! - P[a * 3]!, vy = P[d * 3 + 1]! - P[a * 3 + 1]!, vz = P[d * 3 + 2]! - P[a * 3 + 2]!;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-14) return;
    const wx = fx * c + fz * sn, wz = -fx * sn + fz * c; // (the wanted facing, turned with the model)
    if (cx * wx + cy * fy + cz * wz < 0) { const t = b; b = d; d = t; }
    out.ensure(21);
    for (const v of [a, b, d]) out.vert(P[v * 3]!, P[v * 3 + 1]!, P[v * 3 + 2]!, r, g, bl, alpha);
  };
  // the code (+ 1, 0 for none) of the cube next door, inside the model or past its edge
  const codeAt = (x: number, y: number, z: number) => x >= 0 && z >= 0 && y >= 0 && x < nx && z < nz && y < ny ? code[(y * nz + z) * nx + x]! : sh.beyond ? sh.beyond(x, y, z) : 0;
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const k0 = code[(y * nz + z) * nx + x]!;
    if (!k0) continue;
    const k = k0 - 1, h = [cornerOf(k, 0), cornerOf(k, 1), cornerOf(k, 2), cornerOf(k, 3)];
    const [r, g, bl] = decode(sh.col![(y * nz + z) * nx + x]!, steps);
    // top: two triangles. Split along the diagonal whose ends are level (the higher such one), so a stepped slope
    // is one plane and a corner a flat part and a sloped part; else along the diagonal that bends the least. A
    // shape that is the same all along x (or z) is merged with the same shapes of the same colour next to it in
    // that row: a long even slope is two triangles
    const i0 = (y * nz + z) * nx + x;
    if (!topDone[i0]) {
      // (a flat cell, or one sloped evenly, carries on in a cell next to it whose top lies in the same plane: an
      // even slope or flat is one quad however many cells long, along x, or else along z)
      let x1 = x + 1, z1 = z + 1;
      const gx = h[1]! - h[0]!, gz = h[3]! - h[0]!;
      const plane = (j: number, n: number, ax: boolean) => {
        const kj = code[j]!;
        if (!kj || topDone[j] || sh.col![j] !== sh.col![i0]) return false;
        const a = cornerOf(kj - 1, 0), b = cornerOf(kj - 1, 1), d = cornerOf(kj - 1, 2), e = cornerOf(kj - 1, 3);
        return b - a === gx && e - a === gz && a + d === b + e && a === h[0]! + (ax ? gx : gz) * n;
      };
      if (h[0]! + h[2]! === h[1]! + h[3]!) {
        while (x1 < nx && plane(i0 + x1 - x, x1 - x, true)) topDone[i0 + x1 - x] = 1, x1++;
        if (x1 === x + 1) while (z1 < nz && plane(i0 + (z1 - z) * nx, z1 - z, false)) topDone[i0 + (z1 - z) * nx] = 1, z1++;
      }
      const xs = [x, x1, x1, x], zs = [z, z, z1, z1], nX = x1 - x, nZ = z1 - z;
      const hs = [h[0]!, h[0]! + gx * nX, h[0]! + gx * nX + gz * nZ, h[0]! + gz * nZ];
      if (nX === 1 && nZ === 1) hs[2] = h[2]!;
      for (let i = 0; i < 4; i++) put(i, xs[i]!, y + hs[i]! / L, zs[i]!);
      const d02 = hs[0] === hs[2], d13 = hs[1] === hs[3];
      const use13 = d13 || d02 ? d13 && (!d02 || hs[1]! >= hs[0]!) : Math.abs(hs[1]! - hs[3]!) < Math.abs(hs[0]! - hs[2]!);
      if (use13) { tri(0, 1, 3, 0, 1, 0, r, g, bl); tri(1, 2, 3, 0, 1, 0, r, g, bl); }
      else { tri(0, 1, 2, 0, 1, 0, r, g, bl); tri(0, 2, 3, 0, 1, 0, r, g, bl); }
    }
    // sides: the part that stands above what is next door. Next door open: from this cube's bottom up. Next door a
    // cube with air over it: from its top (or its shaped top) up, so only a filled-in top shows a side there
    for (let s = 0; s < 4; s++) {
      const [ca, cb] = SIDE_CORNERS[s]!, ha = h[ca]!, hb = h[cb]!;
      if (!ha && !hb) continue;
      const dx = s === 0 ? -1 : s === 1 ? 1 : 0, dz = s === 2 ? -1 : s === 3 ? 1 : 0;
      let ba = 0, bb = 0;
      if (solid(x + dx, y, z + dz)) {
        if (solid(x + dx, y + 1, z + dz)) continue;
        const kn = codeAt(x + dx, y, z + dz);
        if (kn) { ba = cornerOf(kn - 1, ACROSS[s]![0]); bb = cornerOf(kn - 1, ACROSS[s]![1]); } else ba = bb = L;
      } else {
        // next door a layer lower: its top may be filled up into this layer (smoothed ground), hiding this side's foot
        const kn = codeAt(x + dx, y - 1, z + dz);
        if (kn) { ba = Math.max(0, cornerOf(kn - 1, ACROSS[s]![0]) - L); bb = Math.max(0, cornerOf(kn - 1, ACROSS[s]![1]) - L); }
      }
      if (ha <= ba && hb <= bb) continue;
      const ax = x + CORNER_XZ[ca]![0], az = z + CORNER_XZ[ca]![1], bx = x + CORNER_XZ[cb]![0], bz = z + CORNER_XZ[cb]![1];
      if (ha >= ba && hb >= bb) {
        put(0, ax, y + ba / L, az); put(1, bx, y + bb / L, bz); put(2, bx, y + hb / L, bz); put(3, ax, y + ha / L, az);
        tri(0, 1, 2, dx, 0, dz, r, g, bl); tri(0, 2, 3, dx, 0, dz, r, g, bl);
      } else {
        // crossing: only the end where this cube is higher shows, a triangle up to where the two edges meet
        const t = (ha - ba) / ((ha - ba) - (hb - bb)), my = (ba + (bb - ba) * t) / L, mx = ax + (bx - ax) * t, mz = az + (bz - az) * t;
        put(0, mx, y + my, mz);
        if (ha > ba) { put(1, ax, y + ba / L, az); put(2, ax, y + ha / L, az); }
        else { put(1, bx, y + bb / L, bz); put(2, bx, y + hb / L, bz); }
        tri(0, 1, 2, dx, 0, dz, r, g, bl);
      }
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

// ───────────────────────── smooth cells ─────────────────────────

export type SmoothOpts = {
  /** smoothing passes (each vertex moves halfway to its neighbours' middle, kept inside its own cell). Default 6 */
  relax?: number;
  /** how far (in cubes) the simplified surface may stray from the smoothed one. 0 = no simplifying. Default 0.3 */
  err?: number;
  /** colour steps (as in `encode`). Default 7 */
  steps?: number;
  /** output alpha. Default 1 */
  alpha?: number;
  /** how firmly colour borders hold their place while simplifying. Default 4 */
  border?: number;
  /** smooth the colour borders too: while relaxing, a vertex on a border between two colours slides along the
   * surface toward the middle of its two border neighbours, so a border that steps from cube to cube becomes a clean
   * line or curve (a stripe, a neckline, an eye). The number is how many of the relax passes do it (more = rounder;
   * a few cut the corners of the steps but keep small spots of colour from shrinking away), true = 4. After them a
   * border vertex only moves across the surface. Default 0 (borders keep their steps) */
  curves?: boolean | number;
};

/**
 * Smooth voxels: the same colour grid `fromCells` takes, meshed as one smooth closed surface instead of boxes.
 *
 * 1. Surface nets: one vertex inside every 2x2x2 block of cubes that is part solid, part air, and one quad for every
 *    solid face, wound counter-clockwise seen from outside and coloured by its solid cube (so colour edges stay crisp).
 * 2. Relax: each vertex moves toward its neighbours' middle but never leaves its own block, so stair steps become
 *    slopes and curves while thin parts (a hat brim, a moustache) keep their thickness.
 * 3. Greedy simplify: like greedy box merging, flat runs of one colour are merged into big triangles. Edges are
 *    collapsed cheapest first (quadric error) until the next one would move the surface more than `err` cubes;
 *    colour borders are held in place, triangles never flip and the surface stays closed.
 *
 * Returns a triangle list, 7 floats per vertex (x, y, z, r, g, b, a), in the grid's own space (origin + cube · u).
 */
// the 12 edges of a 2x2x2 block of cubes: their two corner cubes
const EDGE0: number[] = [], EDGE1: number[] = [];
for (let e = 0; e < 12; e++) {
  const a = e >> 2, p = e & 1, q = (e >> 1) & 1, c0 = [0, 0, 0];
  c0[(a + 1) % 3] = p; c0[(a + 2) % 3] = q;
  EDGE0.push(...c0); c0[a] = 1; EDGE1.push(...c0);
}
export function smoothCells(col: Int32Array, u: number, origin: [number, number, number], dims: [number, number, number], o: SmoothOpts = {}): Float32Array {
  const [nx, ny, nz] = dims, [ox, oy, oz] = origin, steps = o.steps ?? 7, alpha = o.alpha ?? 1;
  const at = (x: number, y: number, z: number) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? 0 : col[(y * nz + z) * nx + x]!);
  // 1. a vertex per mixed 2x2x2 block (block (x, y, z) spans cube centres x..x+1 etc.)
  const bx = nx + 1, by = ny + 1, bz = nz + 1, vid = new Int32Array(bx * by * bz).fill(-1);
  const bkey = (x: number, y: number, z: number) => ((y + 1) * bz + (z + 1)) * bx + (x + 1);
  const pos: number[] = [], home: number[] = [];
  const vert = (x: number, y: number, z: number) => {
    const k = bkey(x, y, z);
    let v = vid[k]!;
    if (v >= 0) return v;
    v = vid[k] = pos.length / 3;
    // start at the middle of the block's crossing edges
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 36; e += 3) {
      const ax = EDGE0[e]!, ay = EDGE0[e + 1]!, az = EDGE0[e + 2]!, cx = EDGE1[e]!, cy = EDGE1[e + 1]!, cz = EDGE1[e + 2]!;
      if (!at(x + ax, y + ay, z + az) !== !at(x + cx, y + cy, z + cz)) { sx += (ax + cx) / 2; sy += (ay + cy) / 2; sz += (az + cz) / 2; n++; }
    }
    if (!n) { sx = sy = sz = 0.5; n = 1; }
    pos.push(x + 0.5 + sx / n, y + 0.5 + sy / n, z + 0.5 + sz / n);
    home.push(x, y, z);
    return v;
  };
  const quads: number[] = [], qcol: number[] = [], g = [0, 0, 0], ids = [0, 0, 0, 0];
  for (let y = -1; y < ny; y++) for (let z = -1; z < nz; z++) for (let x = -1; x < nx; x++) {
    const c = at(x, y, z);
    for (let a = 0; a < 3; a++) {
      const n = a === 0 ? at(x + 1, y, z) : a === 1 ? at(x, y + 1, z) : at(x, y, z + 1);
      if (!c === !n) continue;
      const b = (a + 1) % 3, cc = (a + 2) % 3;
      for (let k = 0; k < 4; k++) {
        g[0] = x; g[1] = y; g[2] = z; g[b] = g[b]! - (k === 0 || k === 3 ? 1 : 0); g[cc] = g[cc]! - (k < 2 ? 1 : 0);
        ids[k] = vert(g[0], g[1], g[2]);
      }
      if (c) quads.push(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
      else quads.push(ids[3]!, ids[2]!, ids[1]!, ids[0]!); // the solid side is beyond: face the other way
      qcol.push(c || n);
    }
  }
  const nv = pos.length / 3;
  // 2. relax, each vertex kept inside its block
  const nb: number[][] = Array.from({ length: nv }, () => []);
  for (let i = 0; i < quads.length; i += 4) for (let k = 0; k < 4; k++) {
    const a = quads[i + k]!, b = quads[i + ((k + 1) & 3)]!;
    if (!nb[a]!.includes(b)) nb[a]!.push(b);
    if (!nb[b]!.includes(a)) nb[b]!.push(a);
  }
  // colour borders as chains: each border vertex's neighbours along the border, and the surface's normal there
  let chain: number[][] | null = null, nrm: Float64Array | null = null;
  const curves = o.curves === true ? 4 : o.curves || 0;
  if (curves) {
    const sides = new Map<number, number[]>();
    for (let i = 0, f = 0; i < quads.length; i += 4, f++) for (let k = 0; k < 4; k++) {
      const a = quads[i + k]!, b = quads[i + ((k + 1) & 3)]!, key = a < b ? a * nv + b : b * nv + a;
      const l = sides.get(key); if (l) l.push(qcol[f]!); else sides.set(key, [qcol[f]!]);
    }
    chain = Array.from({ length: nv }, () => []);
    for (const [key, c] of sides) if (c.length === 2 && c[0] !== c[1]) { const a = Math.floor(key / nv), b = key % nv; chain[a]!.push(b); chain[b]!.push(a); }
    nrm = new Float64Array(nv * 3);
    for (let i = 0; i < quads.length; i += 4) {
      const [a, b, c, d] = [quads[i]!, quads[i + 1]!, quads[i + 2]!, quads[i + 3]!];
      const ux = pos[c * 3]! - pos[a * 3]!, uy = pos[c * 3 + 1]! - pos[a * 3 + 1]!, uz = pos[c * 3 + 2]! - pos[a * 3 + 2]!;
      const wx = pos[d * 3]! - pos[b * 3]!, wy = pos[d * 3 + 1]! - pos[b * 3 + 1]!, wz = pos[d * 3 + 2]! - pos[b * 3 + 2]!;
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (const v of [a, b, c, d]) for (let k = 0; k < 3; k++) nrm[v * 3 + k] = nrm[v * 3 + k]! + n[k]!;
    }
    for (let v = 0; v < nv; v++) { const l = Math.hypot(nrm[v * 3]!, nrm[v * 3 + 1]!, nrm[v * 3 + 2]!) || 1; for (let k = 0; k < 3; k++) nrm[v * 3 + k] = nrm[v * 3 + k]! / l; }
  }
  const tmp = new Float64Array(nv * 3), want = [0, 0, 0];
  for (let it = 0; it < (o.relax ?? 6); it++) {
    for (let v = 0; v < nv; v++) {
      const l = nb[v]!;
      for (let a = 0; a < 3; a++) { let s = 0; for (const w of l) s += pos[w * 3 + a]!; want[a] = l.length ? s / l.length : pos[v * 3 + a]!; }
      const c = chain?.[v];
      if (c && c.length >= 2) {
        // on a border: slide along the surface toward the border neighbours' middle (where three colours meet, stay);
        // across the surface, follow the plain relax, so the border neither sinks nor rises
        const n = [nrm![v * 3]!, nrm![v * 3 + 1]!, nrm![v * 3 + 2]!], m = [0, 0, 0];
        if (c.length === 2 && it < curves) for (let a = 0; a < 3; a++) m[a] = (pos[c[0]! * 3 + a]! + pos[c[1]! * 3 + a]!) / 2 - pos[v * 3 + a]!;
        const dn = m[0]! * n[0]! + m[1]! * n[1]! + m[2]! * n[2]!;
        const sn = (want[0]! - pos[v * 3]!) * n[0]! + (want[1]! - pos[v * 3 + 1]!) * n[1]! + (want[2]! - pos[v * 3 + 2]!) * n[2]!;
        for (let a = 0; a < 3; a++) want[a] = pos[v * 3 + a]! + m[a]! - dn * n[a]! + sn * n[a]!;
      }
      for (let a = 0; a < 3; a++) {
        const lo = home[v * 3 + a]! + 0.5 + 0.02, hi = lo + 1 - 0.04;
        tmp[v * 3 + a] = Math.max(lo, Math.min(hi, 0.5 * pos[v * 3 + a]! + 0.5 * want[a]!));
      }
    }
    for (let i = 0; i < nv * 3; i++) pos[i] = tmp[i]!;
  }
  // triangles: each quad split along its shorter diagonal
  const tri: number[] = [], tcol: number[] = [];
  const d2 = (a: number, b: number) => (pos[a * 3]! - pos[b * 3]!) ** 2 + (pos[a * 3 + 1]! - pos[b * 3 + 1]!) ** 2 + (pos[a * 3 + 2]! - pos[b * 3 + 2]!) ** 2;
  for (let i = 0, f = 0; i < quads.length; i += 4, f++) {
    const [a, b, c, d] = [quads[i]!, quads[i + 1]!, quads[i + 2]!, quads[i + 3]!];
    if (d2(a, c) <= d2(b, d)) tri.push(a, b, c, a, c, d); else tri.push(a, b, d, b, c, d);
    tcol.push(qcol[f]!, qcol[f]!);
  }
  const err = o.err ?? 0.3;
  const keep = err > 0 ? simplify(pos, tri, tcol, err * err, o.border ?? 4) : null;
  // out, in metres
  const out = new Float32Array((keep ? keep.length : tcol.length) * 21);
  let w = 0;
  const list = keep ?? tcol.map((_, i) => i);
  for (const t of list) {
    const [r, g, b] = decode(tcol[t]!, steps);
    for (let k = 0; k < 3; k++) {
      const v = tri[t * 3 + k]!;
      out[w++] = ox + pos[v * 3]! * u; out[w++] = oy + pos[v * 3 + 1]! * u; out[w++] = oz + pos[v * 3 + 2]! * u;
      out[w++] = r; out[w++] = g; out[w++] = b; out[w++] = alpha;
    }
  }
  return out;
}

/**
 * Greedy quadric-error simplification of a closed triangle mesh in place (positions and triangle corners change);
 * returns the triangles that are left. Triangles keep their colour; where two colours meet, the border is held by
 * extra planes standing on it, so it can slide along itself but not across.
 */
function simplify(pos: number[], tri: number[], tcol: number[], maxErr: number, border: number): number[] {
  const nv = pos.length / 3, nt = tcol.length;
  const Q = new Float64Array(nv * 10), W = new Float64Array(nv), alive = new Uint8Array(nt).fill(1), gone = new Uint8Array(nv), ver = new Uint32Array(nv);
  const vt: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) vt[tri[t * 3 + k]!]!.push(t);
  const P = (v: number, a: number) => pos[v * 3 + a]!;
  const normal = (a: number, b: number, c: number, pa?: number[]) => {
    const A = pa ?? [P(a, 0), P(a, 1), P(a, 2)];
    const ux = P(b, 0) - A[0]!, uy = P(b, 1) - A[1]!, uz = P(b, 2) - A[2]!, wx = P(c, 0) - A[0]!, wy = P(c, 1) - A[1]!, wz = P(c, 2) - A[2]!;
    return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
  };
  const addPlane = (v: number, n: number[], d: number, w: number) => {
    const [a, b, c] = n as [number, number, number], q = v * 10;
    const add = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let i = 0; i < 10; i++) Q[q + i] = Q[q + i]! + w * add[i]!;
    W[v] = W[v]! + w;
  };
  const unit = (n: number[]) => { const l = Math.hypot(n[0]!, n[1]!, n[2]!); return l > 1e-12 ? [n[0]! / l, n[1]! / l, n[2]! / l] : null; };
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3]!, b = tri[t * 3 + 1]!, c = tri[t * 3 + 2]!, n = unit(normal(a, b, c));
    if (!n) continue;
    const d = -(n[0]! * P(a, 0) + n[1]! * P(a, 1) + n[2]! * P(a, 2));
    for (const v of [a, b, c]) addPlane(v, n, d, 1);
  }
  // colour borders: for each edge between two colours, a plane through the edge, upright on each side's triangle
  const edgeTris = new Map<number, number[]>();
  const ek = (a: number, b: number) => (a < b ? a * nv + b : b * nv + a);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const key = ek(tri[t * 3 + k]!, tri[t * 3 + ((k + 1) % 3)]!);
    const l = edgeTris.get(key); if (l) l.push(t); else edgeTris.set(key, [t]);
  }
  for (const [key, ts] of edgeTris) {
    if (ts.length === 2 && tcol[ts[0]!] === tcol[ts[1]!]) continue;
    const a = Math.floor(key / nv), b = key % nv, e = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)];
    for (const t of ts) {
      const fn = unit(normal(tri[t * 3]!, tri[t * 3 + 1]!, tri[t * 3 + 2]!)); if (!fn) continue;
      const n = unit([e[1]! * fn[2]! - e[2]! * fn[1]!, e[2]! * fn[0]! - e[0]! * fn[2]!, e[0]! * fn[1]! - e[1]! * fn[0]!]); if (!n) continue;
      const d = -(n[0]! * P(a, 0) + n[1]! * P(a, 1) + n[2]! * P(a, 2));
      addPlane(a, n, d, border); addPlane(b, n, d, border);
    }
  }
  const cost = (q: Float64Array, x: number, y: number, z: number) =>
    q[0]! * x * x + 2 * q[1]! * x * y + 2 * q[2]! * x * z + 2 * q[3]! * x + q[4]! * y * y + 2 * q[5]! * y * z + 2 * q[6]! * y + q[7]! * z * z + 2 * q[8]! * z + q[9]!;
  const qs = new Float64Array(10);
  // a binary heap of candidate collapses (cost, the edge, where it would go, and both ends' versions then)
  let cap = 1024, hn = 0, hc = new Float64Array(cap), hd = new Float64Array(cap * 3), hi = new Int32Array(cap * 4);
  const swap = (i: number, j: number) => {
    let t = hc[i]!; hc[i] = hc[j]!; hc[j] = t;
    for (let k = 0; k < 3; k++) { t = hd[i * 3 + k]!; hd[i * 3 + k] = hd[j * 3 + k]!; hd[j * 3 + k] = t; }
    for (let k = 0; k < 4; k++) { t = hi[i * 4 + k]!; hi[i * 4 + k] = hi[j * 4 + k]!; hi[j * 4 + k] = t; }
  };
  const push = (c: number, a: number, b: number, x: number, y: number, z: number) => {
    if (hn === cap) {
      cap *= 2;
      const c2 = new Float64Array(cap); c2.set(hc); hc = c2;
      const d2 = new Float64Array(cap * 3); d2.set(hd); hd = d2;
      const i2 = new Int32Array(cap * 4); i2.set(hi); hi = i2;
    }
    let i = hn++;
    hc[i] = c; hd[i * 3] = x; hd[i * 3 + 1] = y; hd[i * 3 + 2] = z; hi[i * 4] = a; hi[i * 4 + 1] = b; hi[i * 4 + 2] = ver[a]!; hi[i * 4 + 3] = ver[b]!;
    while (i > 0) { const p = (i - 1) >> 1; if (hc[p]! <= hc[i]!) break; swap(i, p); i = p; }
  };
  const popTop = () => { // moves the cheapest to slot hn (past the end)
    hn--; swap(0, hn);
    let i = 0;
    for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < hn && hc[l]! < hc[m]!) m = l; if (r < hn && hc[r]! < hc[m]!) m = r; if (m === i) break; swap(i, m); i = m; }
    return hn;
  };
  const consider = (a: number, b: number) => {
    for (let i = 0; i < 10; i++) qs[i] = Q[a * 10 + i]! + Q[b * 10 + i]!;
    const wt = W[a]! + W[b]! || 1;
    let best = Infinity, bx = 0, by = 0, bz = 0;
    for (const [x, y, z] of [[P(a, 0), P(a, 1), P(a, 2)], [P(b, 0), P(b, 1), P(b, 2)], [(P(a, 0) + P(b, 0)) / 2, (P(a, 1) + P(b, 1)) / 2, (P(a, 2) + P(b, 2)) / 2]] as const) {
      const c = cost(qs, x, y, z) / wt; if (c < best) { best = c; bx = x; by = y; bz = z; }
    }
    if (best <= maxErr) push(best, a, b, bx, by, bz);
  };
  const ring = (v: number) => { const s = new Set<number>(); for (const t of vt[v]!) if (alive[t]) for (let k = 0; k < 3; k++) s.add(tri[t * 3 + k]!); s.delete(v); return s; };
  for (const key of edgeTris.keys()) consider(Math.floor(key / nv), key % nv);
  while (hn) {
    const e = popTop(), a = hi[e * 4]!, b = hi[e * 4 + 1]!;
    if (gone[a] || gone[b] || ver[a] !== hi[e * 4 + 2] || ver[b] !== hi[e * 4 + 3]) continue;
    // keep it a closed, two-sided surface: the two rings may share only the two corners opposite the edge
    const ra = ring(a), rb = ring(b);
    let shared = 0; for (const v of ra) if (rb.has(v)) shared++;
    if (shared !== 2) continue;
    // no triangle may flip (or fold sharply) where a and b move to the new point
    const np = [hd[e * 3]!, hd[e * 3 + 1]!, hd[e * 3 + 2]!];
    let ok = true;
    for (const v of [a, b]) {
      for (const t of vt[v]!) {
        if (!alive[t]) continue;
        const c = [tri[t * 3]!, tri[t * 3 + 1]!, tri[t * 3 + 2]!];
        if (c.includes(a) && c.includes(b)) continue;
        const before = unit(normal(c[0]!, c[1]!, c[2]!));
        const save = [P(v, 0), P(v, 1), P(v, 2)];
        pos[v * 3] = np[0]!; pos[v * 3 + 1] = np[1]!; pos[v * 3 + 2] = np[2]!;
        const after = unit(normal(c[0]!, c[1]!, c[2]!));
        pos[v * 3] = save[0]!; pos[v * 3 + 1] = save[1]!; pos[v * 3 + 2] = save[2]!;
        if (!before || !after || before[0]! * after[0]! + before[1]! * after[1]! + before[2]! * after[2]! < 0.3) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (!ok) continue;
    // collapse b into a
    pos[a * 3] = np[0]!; pos[a * 3 + 1] = np[1]!; pos[a * 3 + 2] = np[2]!;
    for (let i = 0; i < 10; i++) Q[a * 10 + i] = Q[a * 10 + i]! + Q[b * 10 + i]!;
    W[a] = W[a]! + W[b]!;
    for (const t of vt[b]!) {
      if (!alive[t]) continue;
      let hasA = false; for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === a) hasA = true;
      if (hasA) { alive[t] = 0; continue; }
      for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === b) tri[t * 3 + k] = a;
      vt[a]!.push(t);
    }
    gone[b] = 1; ver[a] = ver[a]! + 1;
    vt[a] = vt[a]!.filter((t) => alive[t]);
    for (const w of ring(a)) consider(a, w);
  }
  const left: number[] = [];
  for (let t = 0; t < nt; t++) if (alive[t]) left.push(t);
  return left;
}
