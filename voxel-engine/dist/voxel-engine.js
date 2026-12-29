/* voxel-engine 0.1.0 | MIT License | https://github.com/ChristianHReed/Wildgames/tree/main/voxel-engine */
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// voxelcore.ts
var q = (v, steps) => Math.round(Math.max(0, Math.min(1, v)) * steps);
var encode = (r, g, b, steps = 7) => 1 + (q(r, steps) << 12 | q(g, steps) << 6 | q(b, steps));
var decode = (k, steps = 7) => {
  const v = k - 1;
  return [(v >> 12 & 63) / steps, (v >> 6 & 63) / steps, (v & 63) / steps];
};
function voxelize(tris, u, o = {}) {
  return voxelizing(tris, u, o)();
}
function voxelizing(tris, u, o = {}) {
  const S = 6, steps = o.steps ?? 7;
  let ox, oy, oz, nx, ny, nz;
  if (o.origin && o.dims) {
    [ox, oy, oz] = o.origin;
    [nx, ny, nz] = o.dims;
  } else {
    let a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + S <= tris.length; i += S) for (let k = 0; k < 3; k++) {
      a[k] = Math.min(a[k], tris[i + k]);
      b[k] = Math.max(b[k], tris[i + k]);
    }
    if (!Number.isFinite(a[0])) {
      a = [0, 0, 0];
      b = [u, u, u];
    }
    [ox, oy, oz] = a;
    nx = Math.floor((b[0] - a[0]) / u) + 1;
    ny = Math.floor((b[1] - a[1]) / u) + 1;
    nz = Math.floor((b[2] - a[2]) / u) + 1;
  }
  const total = nx * ny * nz, col = new Int32Array(total), votes = new Uint8Array(total);
  let t = 0;
  return (ms = Infinity) => {
    const until = ms === Infinity ? 0 : performance.now() + ms;
    for (let c = 0; t + S * 3 <= tris.length; t += S * 3) {
      if (until && (++c & 63) === 0 && performance.now() > until) return null;
      const ax = tris[t], ay = tris[t + 1], az = tris[t + 2], bx = tris[t + S] - ax, by = tris[t + S + 1] - ay, bz = tris[t + S + 2] - az, cx = tris[t + S * 2] - ax, cy = tris[t + S * 2 + 1] - ay, cz = tris[t + S * 2 + 2] - az;
      const key = encode(tris[t + 3], tris[t + 4], tris[t + 5], steps);
      const e = Math.max(Math.hypot(bx, by, bz), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(cx, cy, cz));
      const n = Math.max(1, Math.ceil(e / (u * 0.4)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const p = i / n, r = j / n;
        const x = Math.floor((ax + bx * p + cx * r - ox) / u), y = Math.floor((ay + by * p + cy * r - oy) / u), z = Math.floor((az + bz * p + cz * r - oz) / u);
        if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
        const q2 = (y * nz + z) * nx + x, v = votes[q2];
        if (v === 0) {
          col[q2] = key;
          votes[q2] = 1;
        } else if (col[q2] === key) {
          if (v < 255) votes[q2] = v + 1;
        } else votes[q2] = v - 1;
      }
    }
    if (o.solid) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      let lo = -1, hi = -1;
      for (let j = 0; j < ny; j++) if (col[(j * nz + k) * nx + i]) {
        if (lo < 0) lo = j;
        hi = j;
      }
      if (lo < 0) continue;
      const d = decode(col[(hi * nz + k) * nx + i], steps), inner = encode(d[0] * 0.82, d[1] * 0.82, d[2] * 0.82, steps);
      for (let j = lo; j < hi; j++) {
        const c = (j * nz + k) * nx + i;
        if (!col[c]) col[c] = inner;
      }
    }
    return fromCells(col, u, [ox, oy, oz], [nx, ny, nz], { surface: o.surface });
  };
}
function fromCells(col, u, origin, dims, o = {}) {
  const [ox, oy, oz] = origin, [nx, ny, nz] = dims, total = nx * ny * nz;
  const boxes = merge(col, nx, ny, nz);
  let cubes = 0;
  for (let c = 0; c < total; c++) if (col[c]) cubes++;
  const m = { u, ox, oy, oz, nx, ny, nz, boxes, surface: new Int32Array(0), cubes };
  if (o.surface === false) return m;
  const occ = fillOcc(m, boxes), air = outside(occ, nx, ny, nz), surf = [];
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const c = (j * nz + k) * nx + i;
    if (occ[c] && (open(air, nx, ny, nz, i + 1, j, k) || open(air, nx, ny, nz, i - 1, j, k) || open(air, nx, ny, nz, i, j + 1, k) || open(air, nx, ny, nz, i, j - 1, k) || open(air, nx, ny, nz, i, j, k + 1) || open(air, nx, ny, nz, i, j, k - 1))) surf.push(c);
  }
  m.surface = Int32Array.from(surf);
  return m;
}
function merge(col, nx, ny, nz) {
  const used = new Uint8Array(col.length), boxes = [];
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const i = (y * nz + z) * nx + x, c = col[i];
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
      for (let zz = z; zz < z1; zz++) for (let xx = x; xx < x1; xx++) {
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
function fillOcc(m, boxes) {
  const occ = new Uint8Array(m.nx * m.ny * m.nz), { nx, nz } = m;
  for (const b of boxes) for (let y = b.y0; y < b.y1; y++) for (let z = b.z0; z < b.z1; z++) {
    const r = (y * nz + z) * nx;
    occ.fill(1, r + b.x0, r + b.x1);
  }
  return occ;
}
var stack = new Int32Array(1 << 16);
function outside(occ, nx, ny, nz) {
  const air = new Uint8Array(occ.length), L = nx * nz, top = new Int32Array(L);
  for (let c = 0; c < L; c++) {
    let t = -1;
    for (let y = ny - 1; y >= 0; y--) if (occ[y * L + c]) {
      t = y;
      break;
    }
    top[c] = t;
    for (let y = t + 1; y < ny; y++) air[y * L + c] = 1;
  }
  let n = 0;
  const push = (c) => {
    if (!occ[c] && !air[c]) {
      air[c] = 1;
      if (n === stack.length) {
        const s = new Int32Array(n * 2);
        s.set(stack);
        stack = s;
      }
      stack[n++] = c;
    }
  };
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const c = z * nx + x, t = top[c];
    if (x === 0 || z === 0 || x === nx - 1 || z === nz - 1) for (let y = 0; y <= t; y++) push(y * L + c);
    let hi = t;
    if (x > 0) hi = Math.max(hi, top[c - 1]);
    if (x < nx - 1) hi = Math.max(hi, top[c + 1]);
    if (z > 0) hi = Math.max(hi, top[c - nx]);
    if (z < nz - 1) hi = Math.max(hi, top[c + nx]);
    for (let y = t + 1; y <= hi; y++) {
      const i = y * L + c;
      if (x > 0) push(i - 1);
      if (x < nx - 1) push(i + 1);
      if (z > 0) push(i - nx);
      if (z < nz - 1) push(i + nx);
    }
  }
  for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) push(z * nx + x);
  while (n) {
    const c = stack[--n], x = c % nx, z = (c / nx | 0) % nz, y = c / L | 0;
    if (x > 0) push(c - 1);
    if (x < nx - 1) push(c + 1);
    if (z > 0) push(c - nx);
    if (z < nz - 1) push(c + nx);
    if (y > 0) push(c - L);
    if (y < ny - 1) push(c + L);
  }
  return air;
}
var open = (air, nx, ny, nz, x, y, z) => x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz || air[(y * nz + z) * nx + x] === 1;
function carve(boxes, x0, y0, z0, x1, y1, z1) {
  const keep = [], gone = [];
  for (const b of boxes) {
    const ix0 = Math.max(b.x0, x0), ix1 = Math.min(b.x1, x1), iy0 = Math.max(b.y0, y0), iy1 = Math.min(b.y1, y1), iz0 = Math.max(b.z0, z0), iz1 = Math.min(b.z1, z1);
    if (ix0 >= ix1 || iy0 >= iy1 || iz0 >= iz1) {
      keep.push(b);
      continue;
    }
    const c = b.c;
    gone.push({ x0: ix0, y0: iy0, z0: iz0, x1: ix1, y1: iy1, z1: iz1, c });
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
function blow(m, boxes, seed, k, hash, size = 0.15) {
  if (!m.surface.length) return [];
  const h = (a) => hash(seed * 131 + k, a, 77);
  let best = -1, by = -1;
  for (let t = 0; t < 3; t++) {
    const c = m.surface[Math.floor(h(t) * m.surface.length)];
    const y = c / (m.nx * m.nz) | 0;
    if (y > by) {
      by = y;
      best = c;
    }
  }
  const cx = best % m.nx, cz = (best / m.nx | 0) % m.nz;
  const base = Math.max(2, Math.round(Math.max(m.nx, m.ny, m.nz) * size * (0.7 + 0.6 * h(5))));
  const s = (a) => Math.max(1, Math.round(base * (0.7 + 0.6 * h(6 + a))));
  const sx = s(0), sy = s(1), sz = s(2), x0 = cx - (sx >> 1), y0 = by - (sy >> 1), z0 = cz - (sz >> 1);
  return carve(boxes, x0, y0, z0, x0 + sx, y0 + sy, z0 + sz);
}
var Out = class {
  constructor() {
    __publicField(this, "data", new Float32Array(7 * 6 * 256));
    __publicField(this, "n", 0);
  }
  ensure(f) {
    if (this.n + f <= this.data.length) return;
    const b = new Float32Array(Math.max(this.data.length * 2, this.n + f));
    b.set(this.data.subarray(0, this.n));
    this.data = b;
  }
  vert(x, y, z, r, g, b, a) {
    const d = this.data;
    let i = this.n;
    d[i++] = x;
    d[i++] = y;
    d[i++] = z;
    d[i++] = r;
    d[i++] = g;
    d[i++] = b;
    d[i++] = a;
    this.n = i;
  }
  quad(c, r, g, b, a) {
    this.ensure(42);
    this.vert(c[0], c[1], c[2], r, g, b, a);
    this.vert(c[3], c[4], c[5], r, g, b, a);
    this.vert(c[6], c[7], c[8], r, g, b, a);
    this.vert(c[0], c[1], c[2], r, g, b, a);
    this.vert(c[6], c[7], c[8], r, g, b, a);
    this.vert(c[9], c[10], c[11], r, g, b, a);
  }
  get verts() {
    return this.n / 7;
  }
  get floats() {
    return this.data.subarray(0, this.n);
  }
};
var quadBuf = new Array(12).fill(0);
var scratch = { buf: new Int32Array(1 << 14) };
var HERE = { x: 0, y: 0, z: 0, yaw: 0 };
function faces(m, boxes, out, at = HERE, alpha = 1, steps = 7, beyond, shape) {
  const { nx, ny, nz, u } = m, sc = at.scale ?? 1;
  const air = outside(fillOcc(m, boxes), nx, ny, nz), c = Math.cos(at.yaw), sn = Math.sin(at.yaw);
  const place2 = (k, X, Y, Z) => {
    const lx = (m.ox + X * u) * sc, lz = (m.oz + Z * u) * sc;
    quadBuf[k * 3] = at.x + lx * c + lz * sn;
    quadBuf[k * 3 + 1] = at.y + (m.oy + Y * u) * sc;
    quadBuf[k * 3 + 2] = at.z - lx * sn + lz * c;
  };
  const dims = [nx, ny, nz], planes = /* @__PURE__ */ new Map(), lo = [0, 0, 0], hi = [0, 0, 0], probe = [0, 0, 0], P = [0, 0, 0];
  for (const bx of boxes) {
    lo[0] = bx.x0;
    lo[1] = bx.y0;
    lo[2] = bx.z0;
    hi[0] = bx.x1;
    hi[1] = bx.y1;
    hi[2] = bx.z1;
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, plus = (f & 1) === 0;
      if (ax === 1 && !plus && bx.y0 === 0) continue;
      const pa = (ax + 1) % 3, pb = (ax + 2) % 3, na = dims[pa];
      const layer = plus ? hi[ax] : lo[ax], key = f * 4096 + layer;
      probe[ax] = plus ? hi[ax] : lo[ax] - 1;
      let list;
      const own = plus ? -1 : 1, side = ax === 1 ? -1 : SIDE_OF[ax * 2 + (plus ? 1 : 0)];
      for (let b = lo[pb]; b < hi[pb]; b++) for (let a = lo[pa]; a < hi[pa]; a++) {
        probe[pa] = a;
        probe[pb] = b;
        const px = probe[0], py = probe[1], pz = probe[2];
        const inside = !(px < 0 || py < 0 || pz < 0 || px >= nx || py >= ny || pz >= nz);
        let ex = inside ? air[(py * nz + pz) * nx + px] === 1 : !beyond || !beyond(px, py, pz);
        if (shape) {
          if (!(ax === 1 && !plus)) {
            probe[ax] += own;
            const oc = shape.code[(probe[1] * nz + probe[2]) * nx + probe[0]];
            probe[ax] -= own;
            if (oc) continue;
          }
          if (!ex && side >= 0) {
            const k = inside ? shape.code[(py * nz + pz) * nx + px] : shape.beyond ? shape.beyond(px, py, pz) : 0;
            if (k && sideLow(k - 1, side)) ex = true;
          } else if (ex && side >= 0 && py > 0) {
            const k = inside ? shape.code[((py - 1) * nz + pz) * nx + px] : shape.beyond ? shape.beyond(px, py - 1, pz) : 0;
            if (k && cornerOf(k - 1, SIDE_CORNERS[side][0]) >= 2 * LEVELS && cornerOf(k - 1, SIDE_CORNERS[side][1]) >= 2 * LEVELS) ex = false;
          }
        }
        if (!ex) continue;
        if (!list) {
          list = planes.get(key);
          if (!list) planes.set(key, list = []);
        }
        list.push(b * na + a, bx.c);
      }
    }
  }
  for (const [key, list] of planes) {
    const f = Math.floor(key / 4096), layer = key % 4096, ax = f >> 1, plus = (f & 1) === 0, pa = (ax + 1) % 3, pb = (ax + 2) % 3, na = dims[pa], nb = dims[pb];
    if (na * nb > scratch.buf.length) scratch.buf = new Int32Array(na * nb * 2);
    const mk = scratch.buf;
    let a0 = na, a9 = 0, b0 = nb, b9 = 0;
    for (let n = 0; n < list.length; n += 2) {
      const i = list[n], a = i % na, b = i / na | 0;
      mk[i] = list[n + 1];
      if (a < a0) a0 = a;
      if (a > a9) a9 = a;
      if (b < b0) b0 = b;
      if (b > b9) b9 = b;
    }
    for (let b = b0; b <= b9; b++) for (let a = a0; a <= a9; a++) {
      const k = mk[b * na + a];
      if (!k) continue;
      let a1 = a + 1;
      while (a1 <= a9 && mk[b * na + a1] === k) a1++;
      let b1 = b + 1;
      row: while (b1 <= b9) {
        for (let aa = a; aa < a1; aa++) if (mk[b1 * na + aa] !== k) break row;
        b1++;
      }
      for (let bb = b; bb < b1; bb++) mk.fill(0, bb * na + a, bb * na + a1);
      for (let q2 = 0; q2 < 4; q2++) {
        const j = plus ? q2 : 4 - q2 & 3;
        P[ax] = layer;
        P[pa] = j === 1 || j === 2 ? a1 : a;
        P[pb] = j >= 2 ? b1 : b;
        place2(q2, P[0], P[1], P[2]);
      }
      const [cr, cg, cb] = decode(k, steps);
      out.quad(quadBuf, cr, cg, cb, alpha);
    }
  }
}
var LEVELS = 16;
var FULL_CODE = (h0, h1, h2, h3) => h0 | h1 << 6 | h2 << 12 | h3 << 18;
var CUBE_CODE = FULL_CODE(16, 16, 16, 16);
var cornerOf = (code, k) => code >> k * 6 & 63;
var smoothKey = (X, Z) => (X + 32768) * 65536 + (Z + 32768);
var SIDE_OF = [1, 0, -1, -1, 3, 2];
var SIDE_CORNERS = [[0, 3], [1, 2], [0, 1], [3, 2]];
var ACROSS = [[1, 2], [0, 3], [3, 2], [0, 1]];
var sideLow = (code, side) => cornerOf(code, SIDE_CORNERS[side][0]) < LEVELS || cornerOf(code, SIDE_CORNERS[side][1]) < LEVELS;
var CORNER_XZ = [[0, 0], [1, 0], [1, 1], [0, 1]];
var binomial = (n) => {
  const w = [1];
  for (let i = 0; i < n; i++) {
    w.push(1);
    for (let j = w.length - 2; j > 0; j--) w[j] += w[j - 1];
  }
  return w;
};
var weightsOf = /* @__PURE__ */ new Map();
function smoothWeights(reach = 3) {
  let w = weightsOf.get(reach);
  if (!w) {
    w = binomial(2 * reach - 1);
    weightsOf.set(reach, w);
  }
  return w;
}
function cornerLevel(r, X, y, Z) {
  let lvl = LEVELS;
  for (let n = 0; n < 4; n++) {
    const x = X - 1 + (n & 1), z = Z - 1 + (n >> 1);
    if (r.solid(x, y + 1, z)) return LEVELS;
    if (!r.solid(x, y, z)) lvl = Math.min(lvl, r.solid(x, y - 1, z) ? 0 : r.bevel === false ? LEVELS : LEVELS / 2);
  }
  return lvl;
}
function smoothGround(r, X, Z) {
  const key = r.memo ? smoothKey(X, Z) : 0, hit = r.memo?.get(key);
  if (hit !== void 0) return hit;
  const R = r.reach ?? 3, w = smoothWeights(R);
  let sum = 0, wt = 0;
  for (let j = 0; j < 2 * R; j++) for (let i = 0; i < 2 * R; i++) {
    const t = r.ground(X - R + i, Z - R + j);
    if (t !== t) continue;
    const k = w[i] * w[j];
    sum += t * k;
    wt += k;
  }
  const S = wt ? sum / wt : NaN;
  r.memo?.set(key, S);
  return S;
}
function smoothLevel(r, X, y, Z, fill) {
  const S = r.average ? r.average(X, Z) : smoothGround(r, X, Z);
  if (S !== S) return LEVELS;
  let A = -Infinity, B = Infinity, lo = y;
  for (let n = 0; n < 4; n++) {
    const cx = X - 1 + (n & 1), cz = Z - 1 + (n >> 1);
    if (r.solid(cx, y + 1, cz)) lo = y + 1;
    const t = r.ground(cx, cz);
    if (t !== t || t < 1 || r.solid(cx, t, cz) || !r.can(cx, t - 1, cz)) continue;
    A = Math.max(A, t - 1);
    B = Math.min(B, r.fill && r.fill(cx, t - 1, cz) ? t + 1 : t);
  }
  const V2 = A <= B ? Math.min(B, Math.max(A, S)) : S;
  return Math.max(Math.round((lo - y) * LEVELS), Math.min(fill ? 2 * LEVELS : LEVELS, Math.round((V2 - y) * LEVELS)));
}
function shapeAt(r, x, y, z) {
  if (!r.solid(x, y, z) || r.solid(x, y + 1, z) || !r.can(x, y, z)) return CUBE_CODE;
  let code = 0;
  if (r.ground) {
    const fill = !!r.fill && r.fill(x, y, z);
    for (let k = 0; k < 4; k++) code |= smoothLevel(r, x + CORNER_XZ[k][0], y, z + CORNER_XZ[k][1], fill) << k * 6;
  } else for (let k = 0; k < 4; k++) code |= cornerLevel(r, x + CORNER_XZ[k][0], y, z + CORNER_XZ[k][1]) << k * 6;
  return code;
}
function shapeCodes(m, boxes, r) {
  const { nx, ny, nz } = m, code = new Uint32Array(nx * ny * nz);
  let n = 0, col;
  for (const b of boxes) {
    const y = b.y1 - 1;
    for (let z = b.z0; z < b.z1; z++) for (let x = b.x0; x < b.x1; x++) {
      const k = shapeAt(r, x, y, z);
      if (k === CUBE_CODE) continue;
      const i = (y * nz + z) * nx + x;
      code[i] = k + 1;
      n++;
      (col ?? (col = new Int32Array(code.length)))[i] = b.c;
    }
  }
  return { code, n, col };
}
function shapeFaces(m, sh, solid, out, at = HERE, alpha = 1, steps = 7) {
  const { nx, ny, nz, u } = m, sc = at.scale ?? 1, c = Math.cos(at.yaw), sn = Math.sin(at.yaw), code = sh.code, L = LEVELS;
  const P = new Float32Array(15), topDone = new Uint8Array(code.length);
  const put = (i, X, Y, Z) => {
    const lx = (m.ox + X * u) * sc, lz = (m.oz + Z * u) * sc;
    P[i * 3] = at.x + lx * c + lz * sn;
    P[i * 3 + 1] = at.y + (m.oy + Y * u) * sc;
    P[i * 3 + 2] = at.z - lx * sn + lz * c;
  };
  const tri = (a, b, d, fx, fy, fz, r, g, bl) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[d * 3] - P[a * 3], vy = P[d * 3 + 1] - P[a * 3 + 1], vz = P[d * 3 + 2] - P[a * 3 + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-14) return;
    const wx = fx * c + fz * sn, wz = -fx * sn + fz * c;
    if (cx * wx + cy * fy + cz * wz < 0) {
      const t = b;
      b = d;
      d = t;
    }
    out.ensure(21);
    for (const v of [a, b, d]) out.vert(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], r, g, bl, alpha);
  };
  const codeAt = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < nx && z < nz && y < ny ? code[(y * nz + z) * nx + x] : sh.beyond ? sh.beyond(x, y, z) : 0;
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
    const k0 = code[(y * nz + z) * nx + x];
    if (!k0) continue;
    const k = k0 - 1, h = [cornerOf(k, 0), cornerOf(k, 1), cornerOf(k, 2), cornerOf(k, 3)];
    const [r, g, bl] = decode(sh.col[(y * nz + z) * nx + x], steps);
    const i0 = (y * nz + z) * nx + x;
    if (!topDone[i0]) {
      let x1 = x + 1, z1 = z + 1;
      const gx = h[1] - h[0], gz = h[3] - h[0];
      const plane = (j, n, ax) => {
        const kj = code[j];
        if (!kj || topDone[j] || sh.col[j] !== sh.col[i0]) return false;
        const a = cornerOf(kj - 1, 0), b = cornerOf(kj - 1, 1), d = cornerOf(kj - 1, 2), e = cornerOf(kj - 1, 3);
        return b - a === gx && e - a === gz && a + d === b + e && a === h[0] + (ax ? gx : gz) * n;
      };
      if (h[0] + h[2] === h[1] + h[3]) {
        while (x1 < nx && plane(i0 + x1 - x, x1 - x, true)) topDone[i0 + x1 - x] = 1, x1++;
        if (x1 === x + 1) while (z1 < nz && plane(i0 + (z1 - z) * nx, z1 - z, false)) topDone[i0 + (z1 - z) * nx] = 1, z1++;
      }
      const xs = [x, x1, x1, x], zs = [z, z, z1, z1], nX = x1 - x, nZ = z1 - z;
      const hs = [h[0], h[0] + gx * nX, h[0] + gx * nX + gz * nZ, h[0] + gz * nZ];
      if (nX === 1 && nZ === 1) hs[2] = h[2];
      for (let i = 0; i < 4; i++) put(i, xs[i], y + hs[i] / L, zs[i]);
      const d02 = hs[0] === hs[2], d13 = hs[1] === hs[3];
      const use13 = d13 || d02 ? d13 && (!d02 || hs[1] >= hs[0]) : Math.abs(hs[1] - hs[3]) < Math.abs(hs[0] - hs[2]);
      if (use13) {
        tri(0, 1, 3, 0, 1, 0, r, g, bl);
        tri(1, 2, 3, 0, 1, 0, r, g, bl);
      } else {
        tri(0, 1, 2, 0, 1, 0, r, g, bl);
        tri(0, 2, 3, 0, 1, 0, r, g, bl);
      }
    }
    for (let s = 0; s < 4; s++) {
      const [ca, cb] = SIDE_CORNERS[s], ha = h[ca], hb = h[cb];
      if (!ha && !hb) continue;
      const dx = s === 0 ? -1 : s === 1 ? 1 : 0, dz = s === 2 ? -1 : s === 3 ? 1 : 0;
      let ba = 0, bb = 0;
      if (solid(x + dx, y, z + dz)) {
        if (solid(x + dx, y + 1, z + dz)) continue;
        const kn = codeAt(x + dx, y, z + dz);
        if (kn) {
          ba = cornerOf(kn - 1, ACROSS[s][0]);
          bb = cornerOf(kn - 1, ACROSS[s][1]);
        } else ba = bb = L;
      } else {
        const kn = codeAt(x + dx, y - 1, z + dz);
        if (kn) {
          ba = Math.max(0, cornerOf(kn - 1, ACROSS[s][0]) - L);
          bb = Math.max(0, cornerOf(kn - 1, ACROSS[s][1]) - L);
        }
      }
      if (ha <= ba && hb <= bb) continue;
      const ax = x + CORNER_XZ[ca][0], az = z + CORNER_XZ[ca][1], bx = x + CORNER_XZ[cb][0], bz = z + CORNER_XZ[cb][1];
      if (ha >= ba && hb >= bb) {
        put(0, ax, y + ba / L, az);
        put(1, bx, y + bb / L, bz);
        put(2, bx, y + hb / L, bz);
        put(3, ax, y + ha / L, az);
        tri(0, 1, 2, dx, 0, dz, r, g, bl);
        tri(0, 2, 3, dx, 0, dz, r, g, bl);
      } else {
        const t = (ha - ba) / (ha - ba - (hb - bb)), my = (ba + (bb - ba) * t) / L, mx = ax + (bx - ax) * t, mz = az + (bz - az) * t;
        put(0, mx, y + my, mz);
        if (ha > ba) {
          put(1, ax, y + ba / L, az);
          put(2, ax, y + ha / L, az);
        } else {
          put(1, bx, y + bb / L, bz);
          put(2, bx, y + hb / L, bz);
        }
        tri(0, 1, 2, dx, 0, dz, r, g, bl);
      }
    }
  }
}
var rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
var FACE_Q = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
var Debris = class {
  constructor(ground = () => 0, max = 2200, gravity = 11) {
    __publicField(this, "ground", ground);
    __publicField(this, "max", max);
    __publicField(this, "gravity", gravity);
    __publicField(this, "bits", []);
    __publicField(this, "out", new Out());
  }
  throwBox(x, y, z, fromX, fromZ, hx, hy, hz, rgb, speed = 1, life = rnd(3.2, 5.2)) {
    if (this.bits.length >= this.max) this.bits.splice(0, 40);
    let dx = x - fromX, dz = z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    const out = rnd(0.6, 2.4) * speed, long = Math.max(1, Math.max(hx, hy, hz) / Math.max(1e-4, Math.min(hx, hy, hz)) / 2);
    this.bits.push({
      x,
      y,
      z,
      hx,
      hy,
      hz,
      r: rgb[0],
      g: rgb[1],
      b: rgb[2],
      a: rgb[3] ?? 1,
      vx: dx * out + rnd(-0.8, 0.8) * speed,
      vz: dz * out + rnd(-0.8, 0.8) * speed,
      vy: rnd(1.4, 4.2) * speed,
      ay: rnd(0, 6.3),
      ax: rnd(0, 6.3),
      az: rnd(0, 6.3),
      wy: rnd(-9, 9) / long,
      wx: rnd(-9, 9) / long,
      wz: rnd(-9, 9),
      age: 0,
      life,
      still: false
    });
  }
  /** throw removed boxes (from carve/blow) as debris; big boxes become a few chunks; `want` caps the piece count */
  throwBoxes(m, removed, at, want = 20, speed = 1, steps = 7) {
    const sc = at.scale ?? 1, pieces = [];
    for (const b of removed) {
      const dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0, cl = (n) => Math.min(3, Math.max(1, Math.round(n / 5)));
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
  step(dt, waterY = -Infinity) {
    if (dt <= 0) return;
    const bits = this.bits;
    let w = 0;
    for (const b of bits) {
      b.age += dt;
      if (b.age >= b.life) continue;
      if (!b.still) {
        b.vy -= this.gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.ay += b.wy * dt;
        b.ax += b.wx * dt;
        b.az += b.wz * dt;
        let g = this.ground(b.x, b.z);
        const wet = g < waterY;
        if (wet) g = waterY - 0.04;
        const low = g + Math.max(b.hx, b.hy, b.hz) * 0.8;
        if (b.y < low) {
          b.y = low;
          if (wet) {
            b.vx *= 0.2;
            b.vz *= 0.2;
            b.vy = -0.4;
            b.life = Math.min(b.life, b.age + 0.5);
          } else if (Math.abs(b.vy) < 1.2) {
            b.still = true;
            b.vx = b.vy = b.vz = b.wy = b.wx = b.wz = 0;
          } else {
            b.vy = -b.vy * 0.4;
            b.vx *= 0.65;
            b.vz *= 0.65;
            b.wy *= 0.6;
            b.wx *= 0.6;
            b.wz *= 0.6;
          }
        }
      }
      bits[w++] = b;
    }
    bits.length = w;
  }
  /** all pieces as one triangle list (7 floats/vertex), shrinking away over their last 0.8 s */
  mesh() {
    const out = this.out;
    out.n = 0;
    const q2 = new Array(12).fill(0), cr = new Float32Array(24);
    for (const b of this.bits) {
      const left = b.life - b.age, k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      if (k <= 0.02) continue;
      const cy = Math.cos(b.ay), sy = Math.sin(b.ay), cx = Math.cos(b.ax), sx = Math.sin(b.ax), cz = Math.cos(b.az), sz = Math.sin(b.az);
      for (let i = 0; i < 8; i++) {
        let px = (i & 1 ? 1 : -1) * b.hx * k, py = (i & 2 ? 1 : -1) * b.hy * k, pz = (i & 4 ? 1 : -1) * b.hz * k, t = px * cz - py * sz;
        py = px * sz + py * cz;
        px = t;
        t = py * cx - pz * sx;
        pz = py * sx + pz * cx;
        py = t;
        t = px * cy + pz * sy;
        pz = -px * sy + pz * cy;
        px = t;
        cr[i * 3] = b.x + px;
        cr[i * 3 + 1] = b.y + py;
        cr[i * 3 + 2] = b.z + pz;
      }
      for (const f of FACE_Q) {
        for (let j = 0; j < 4; j++) {
          q2[j * 3] = cr[f[j] * 3];
          q2[j * 3 + 1] = cr[f[j] * 3 + 1];
          q2[j * 3 + 2] = cr[f[j] * 3 + 2];
        }
        out.quad(q2, b.r, b.g, b.b, b.a);
      }
    }
    return out;
  }
};
var EDGE0 = [];
var EDGE1 = [];
for (let e = 0; e < 12; e++) {
  const a = e >> 2, p = e & 1, q2 = e >> 1 & 1, c0 = [0, 0, 0];
  c0[(a + 1) % 3] = p;
  c0[(a + 2) % 3] = q2;
  EDGE0.push(...c0);
  c0[a] = 1;
  EDGE1.push(...c0);
}
function smoothCells(col, u, origin, dims, o = {}) {
  const [nx, ny, nz] = dims, [ox, oy, oz] = origin, steps = o.steps ?? 7, alpha = o.alpha ?? 1;
  const at = (x, y, z) => x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz ? 0 : col[(y * nz + z) * nx + x];
  const bx = nx + 1, by = ny + 1, bz = nz + 1, vid = new Int32Array(bx * by * bz).fill(-1);
  const bkey = (x, y, z) => ((y + 1) * bz + (z + 1)) * bx + (x + 1);
  const pos = [], home = [];
  const vert = (x, y, z) => {
    const k = bkey(x, y, z);
    let v = vid[k];
    if (v >= 0) return v;
    v = vid[k] = pos.length / 3;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 36; e += 3) {
      const ax = EDGE0[e], ay = EDGE0[e + 1], az = EDGE0[e + 2], cx = EDGE1[e], cy = EDGE1[e + 1], cz = EDGE1[e + 2];
      if (!at(x + ax, y + ay, z + az) !== !at(x + cx, y + cy, z + cz)) {
        sx += (ax + cx) / 2;
        sy += (ay + cy) / 2;
        sz += (az + cz) / 2;
        n++;
      }
    }
    if (!n) {
      sx = sy = sz = 0.5;
      n = 1;
    }
    pos.push(x + 0.5 + sx / n, y + 0.5 + sy / n, z + 0.5 + sz / n);
    home.push(x, y, z);
    return v;
  };
  const quads = [], qcol = [], g = [0, 0, 0], ids = [0, 0, 0, 0];
  for (let y = -1; y < ny; y++) for (let z = -1; z < nz; z++) for (let x = -1; x < nx; x++) {
    const c = at(x, y, z);
    for (let a = 0; a < 3; a++) {
      const n = a === 0 ? at(x + 1, y, z) : a === 1 ? at(x, y + 1, z) : at(x, y, z + 1);
      if (!c === !n) continue;
      const b = (a + 1) % 3, cc = (a + 2) % 3;
      for (let k = 0; k < 4; k++) {
        g[0] = x;
        g[1] = y;
        g[2] = z;
        g[b] = g[b] - (k === 0 || k === 3 ? 1 : 0);
        g[cc] = g[cc] - (k < 2 ? 1 : 0);
        ids[k] = vert(g[0], g[1], g[2]);
      }
      if (c) quads.push(ids[0], ids[1], ids[2], ids[3]);
      else quads.push(ids[3], ids[2], ids[1], ids[0]);
      qcol.push(c || n);
    }
  }
  const nv = pos.length / 3;
  const nb = Array.from({ length: nv }, () => []);
  for (let i = 0; i < quads.length; i += 4) for (let k = 0; k < 4; k++) {
    const a = quads[i + k], b = quads[i + (k + 1 & 3)];
    if (!nb[a].includes(b)) nb[a].push(b);
    if (!nb[b].includes(a)) nb[b].push(a);
  }
  let chain = null, nrm = null;
  const curves = o.curves === true ? 4 : o.curves || 0;
  if (curves) {
    const sides = /* @__PURE__ */ new Map();
    for (let i = 0, f = 0; i < quads.length; i += 4, f++) for (let k = 0; k < 4; k++) {
      const a = quads[i + k], b = quads[i + (k + 1 & 3)], key = a < b ? a * nv + b : b * nv + a;
      const l = sides.get(key);
      if (l) l.push(qcol[f]);
      else sides.set(key, [qcol[f]]);
    }
    chain = Array.from({ length: nv }, () => []);
    for (const [key, c] of sides) if (c.length === 2 && c[0] !== c[1]) {
      const a = Math.floor(key / nv), b = key % nv;
      chain[a].push(b);
      chain[b].push(a);
    }
    nrm = new Float64Array(nv * 3);
    for (let i = 0; i < quads.length; i += 4) {
      const [a, b, c, d] = [quads[i], quads[i + 1], quads[i + 2], quads[i + 3]];
      const ux = pos[c * 3] - pos[a * 3], uy = pos[c * 3 + 1] - pos[a * 3 + 1], uz = pos[c * 3 + 2] - pos[a * 3 + 2];
      const wx = pos[d * 3] - pos[b * 3], wy = pos[d * 3 + 1] - pos[b * 3 + 1], wz = pos[d * 3 + 2] - pos[b * 3 + 2];
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (const v of [a, b, c, d]) for (let k = 0; k < 3; k++) nrm[v * 3 + k] = nrm[v * 3 + k] + n[k];
    }
    for (let v = 0; v < nv; v++) {
      const l = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]) || 1;
      for (let k = 0; k < 3; k++) nrm[v * 3 + k] = nrm[v * 3 + k] / l;
    }
  }
  const tmp = new Float64Array(nv * 3), want = [0, 0, 0];
  for (let it = 0; it < (o.relax ?? 6); it++) {
    for (let v = 0; v < nv; v++) {
      const l = nb[v];
      for (let a = 0; a < 3; a++) {
        let s = 0;
        for (const w2 of l) s += pos[w2 * 3 + a];
        want[a] = l.length ? s / l.length : pos[v * 3 + a];
      }
      const c = chain?.[v];
      if (c && c.length >= 2) {
        const n = [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]], m = [0, 0, 0];
        if (c.length === 2 && it < curves) for (let a = 0; a < 3; a++) m[a] = (pos[c[0] * 3 + a] + pos[c[1] * 3 + a]) / 2 - pos[v * 3 + a];
        const dn = m[0] * n[0] + m[1] * n[1] + m[2] * n[2];
        const sn = (want[0] - pos[v * 3]) * n[0] + (want[1] - pos[v * 3 + 1]) * n[1] + (want[2] - pos[v * 3 + 2]) * n[2];
        for (let a = 0; a < 3; a++) want[a] = pos[v * 3 + a] + m[a] - dn * n[a] + sn * n[a];
      }
      for (let a = 0; a < 3; a++) {
        const lo = home[v * 3 + a] + 0.5 + 0.02, hi = lo + 1 - 0.04;
        tmp[v * 3 + a] = Math.max(lo, Math.min(hi, 0.5 * pos[v * 3 + a] + 0.5 * want[a]));
      }
    }
    for (let i = 0; i < nv * 3; i++) pos[i] = tmp[i];
  }
  const tri = [], tcol = [];
  const d2 = (a, b) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  for (let i = 0, f = 0; i < quads.length; i += 4, f++) {
    const [a, b, c, d] = [quads[i], quads[i + 1], quads[i + 2], quads[i + 3]];
    if (d2(a, c) <= d2(b, d)) tri.push(a, b, c, a, c, d);
    else tri.push(a, b, d, b, c, d);
    tcol.push(qcol[f], qcol[f]);
  }
  const err = o.err ?? 0.3;
  const keep = err > 0 ? simplify(pos, tri, tcol, err * err, o.border ?? 4) : null;
  const out = new Float32Array((keep ? keep.length : tcol.length) * 21);
  let w = 0;
  const list = keep ?? tcol.map((_, i) => i);
  for (const t of list) {
    const [r, g2, b] = decode(tcol[t], steps);
    for (let k = 0; k < 3; k++) {
      const v = tri[t * 3 + k];
      out[w++] = ox + pos[v * 3] * u;
      out[w++] = oy + pos[v * 3 + 1] * u;
      out[w++] = oz + pos[v * 3 + 2] * u;
      out[w++] = r;
      out[w++] = g2;
      out[w++] = b;
      out[w++] = alpha;
    }
  }
  return out;
}
function simplify(pos, tri, tcol, maxErr, border) {
  const nv = pos.length / 3, nt = tcol.length;
  const Q = new Float64Array(nv * 10), W = new Float64Array(nv), alive = new Uint8Array(nt).fill(1), gone = new Uint8Array(nv), ver = new Uint32Array(nv);
  const vt = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) vt[tri[t * 3 + k]].push(t);
  const P = (v, a) => pos[v * 3 + a];
  const normal = (a, b, c, pa) => {
    const A = pa ?? [P(a, 0), P(a, 1), P(a, 2)];
    const ux = P(b, 0) - A[0], uy = P(b, 1) - A[1], uz = P(b, 2) - A[2], wx = P(c, 0) - A[0], wy = P(c, 1) - A[1], wz = P(c, 2) - A[2];
    return [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
  };
  const addPlane = (v, n, d, w) => {
    const [a, b, c] = n, q2 = v * 10;
    const add = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (let i = 0; i < 10; i++) Q[q2 + i] = Q[q2 + i] + w * add[i];
    W[v] = W[v] + w;
  };
  const unit = (n) => {
    const l = Math.hypot(n[0], n[1], n[2]);
    return l > 1e-12 ? [n[0] / l, n[1] / l, n[2] / l] : null;
  };
  for (let t = 0; t < nt; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2], n = unit(normal(a, b, c));
    if (!n) continue;
    const d = -(n[0] * P(a, 0) + n[1] * P(a, 1) + n[2] * P(a, 2));
    for (const v of [a, b, c]) addPlane(v, n, d, 1);
  }
  const edgeTris = /* @__PURE__ */ new Map();
  const ek = (a, b) => a < b ? a * nv + b : b * nv + a;
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) {
    const key = ek(tri[t * 3 + k], tri[t * 3 + (k + 1) % 3]);
    const l = edgeTris.get(key);
    if (l) l.push(t);
    else edgeTris.set(key, [t]);
  }
  for (const [key, ts] of edgeTris) {
    if (ts.length === 2 && tcol[ts[0]] === tcol[ts[1]]) continue;
    const a = Math.floor(key / nv), b = key % nv, e = [P(b, 0) - P(a, 0), P(b, 1) - P(a, 1), P(b, 2) - P(a, 2)];
    for (const t of ts) {
      const fn = unit(normal(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]));
      if (!fn) continue;
      const n = unit([e[1] * fn[2] - e[2] * fn[1], e[2] * fn[0] - e[0] * fn[2], e[0] * fn[1] - e[1] * fn[0]]);
      if (!n) continue;
      const d = -(n[0] * P(a, 0) + n[1] * P(a, 1) + n[2] * P(a, 2));
      addPlane(a, n, d, border);
      addPlane(b, n, d, border);
    }
  }
  const cost = (q2, x, y, z) => q2[0] * x * x + 2 * q2[1] * x * y + 2 * q2[2] * x * z + 2 * q2[3] * x + q2[4] * y * y + 2 * q2[5] * y * z + 2 * q2[6] * y + q2[7] * z * z + 2 * q2[8] * z + q2[9];
  const qs = new Float64Array(10);
  let cap = 1024, hn = 0, hc = new Float64Array(cap), hd = new Float64Array(cap * 3), hi = new Int32Array(cap * 4);
  const swap = (i, j) => {
    let t = hc[i];
    hc[i] = hc[j];
    hc[j] = t;
    for (let k = 0; k < 3; k++) {
      t = hd[i * 3 + k];
      hd[i * 3 + k] = hd[j * 3 + k];
      hd[j * 3 + k] = t;
    }
    for (let k = 0; k < 4; k++) {
      t = hi[i * 4 + k];
      hi[i * 4 + k] = hi[j * 4 + k];
      hi[j * 4 + k] = t;
    }
  };
  const push = (c, a, b, x, y, z) => {
    if (hn === cap) {
      cap *= 2;
      const c2 = new Float64Array(cap);
      c2.set(hc);
      hc = c2;
      const d2 = new Float64Array(cap * 3);
      d2.set(hd);
      hd = d2;
      const i2 = new Int32Array(cap * 4);
      i2.set(hi);
      hi = i2;
    }
    let i = hn++;
    hc[i] = c;
    hd[i * 3] = x;
    hd[i * 3 + 1] = y;
    hd[i * 3 + 2] = z;
    hi[i * 4] = a;
    hi[i * 4 + 1] = b;
    hi[i * 4 + 2] = ver[a];
    hi[i * 4 + 3] = ver[b];
    while (i > 0) {
      const p = i - 1 >> 1;
      if (hc[p] <= hc[i]) break;
      swap(i, p);
      i = p;
    }
  };
  const popTop = () => {
    hn--;
    swap(0, hn);
    let i = 0;
    for (; ; ) {
      const l = 2 * i + 1, r = l + 1;
      let m = i;
      if (l < hn && hc[l] < hc[m]) m = l;
      if (r < hn && hc[r] < hc[m]) m = r;
      if (m === i) break;
      swap(i, m);
      i = m;
    }
    return hn;
  };
  const consider = (a, b) => {
    for (let i = 0; i < 10; i++) qs[i] = Q[a * 10 + i] + Q[b * 10 + i];
    const wt = W[a] + W[b] || 1;
    let best = Infinity, bx = 0, by = 0, bz = 0;
    for (const [x, y, z] of [[P(a, 0), P(a, 1), P(a, 2)], [P(b, 0), P(b, 1), P(b, 2)], [(P(a, 0) + P(b, 0)) / 2, (P(a, 1) + P(b, 1)) / 2, (P(a, 2) + P(b, 2)) / 2]]) {
      const c = cost(qs, x, y, z) / wt;
      if (c < best) {
        best = c;
        bx = x;
        by = y;
        bz = z;
      }
    }
    if (best <= maxErr) push(best, a, b, bx, by, bz);
  };
  const ring = (v) => {
    const s = /* @__PURE__ */ new Set();
    for (const t of vt[v]) if (alive[t]) for (let k = 0; k < 3; k++) s.add(tri[t * 3 + k]);
    s.delete(v);
    return s;
  };
  for (const key of edgeTris.keys()) consider(Math.floor(key / nv), key % nv);
  while (hn) {
    const e = popTop(), a = hi[e * 4], b = hi[e * 4 + 1];
    if (gone[a] || gone[b] || ver[a] !== hi[e * 4 + 2] || ver[b] !== hi[e * 4 + 3]) continue;
    const ra = ring(a), rb = ring(b);
    let shared = 0;
    for (const v of ra) if (rb.has(v)) shared++;
    if (shared !== 2) continue;
    const np = [hd[e * 3], hd[e * 3 + 1], hd[e * 3 + 2]];
    let ok = true;
    for (const v of [a, b]) {
      for (const t of vt[v]) {
        if (!alive[t]) continue;
        const c = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]];
        if (c.includes(a) && c.includes(b)) continue;
        const before = unit(normal(c[0], c[1], c[2]));
        const save = [P(v, 0), P(v, 1), P(v, 2)];
        pos[v * 3] = np[0];
        pos[v * 3 + 1] = np[1];
        pos[v * 3 + 2] = np[2];
        const after = unit(normal(c[0], c[1], c[2]));
        pos[v * 3] = save[0];
        pos[v * 3 + 1] = save[1];
        pos[v * 3 + 2] = save[2];
        if (!before || !after || before[0] * after[0] + before[1] * after[1] + before[2] * after[2] < 0.3) {
          ok = false;
          break;
        }
      }
      if (!ok) break;
    }
    if (!ok) continue;
    pos[a * 3] = np[0];
    pos[a * 3 + 1] = np[1];
    pos[a * 3 + 2] = np[2];
    for (let i = 0; i < 10; i++) Q[a * 10 + i] = Q[a * 10 + i] + Q[b * 10 + i];
    W[a] = W[a] + W[b];
    for (const t of vt[b]) {
      if (!alive[t]) continue;
      let hasA = false;
      for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === a) hasA = true;
      if (hasA) {
        alive[t] = 0;
        continue;
      }
      for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === b) tri[t * 3 + k] = a;
      vt[a].push(t);
    }
    gone[b] = 1;
    ver[a] = ver[a] + 1;
    vt[a] = vt[a].filter((t) => alive[t]);
    for (const w of ring(a)) consider(a, w);
  }
  const left = [];
  for (let t = 0; t < nt; t++) if (alive[t]) left.push(t);
  return left;
}

// shellcore.ts
var V = 7;
function clipPoly(poly, axis, at, keepLow) {
  const out = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const da = keepLow ? at - a[axis] : a[axis] - at, db = keepLow ? at - b[axis] : b[axis] - at;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db), m = new Array(V);
      for (let k = 0; k < V; k++) m[k] = a[k] + (b[k] - a[k]) * t;
      m[axis] = at;
      out.push(m);
    }
  }
  return out;
}
function fan(poly, into) {
  for (let i = 1; i + 1 < poly.length; i++) {
    const a = poly[0], b = poly[i], c = poly[i + 1];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-12) continue;
    for (const p of [a, b, c]) for (let k = 0; k < V; k++) into.push(p[k]);
  }
}
function clipToBox(tris, x0, y0, z0, x1, y1, z1) {
  const out = [], lim = [[x0, x1], [y0, y1], [z0, z1]];
  for (let t = 0; t + V * 3 <= tris.length; t += V * 3) {
    let ok = true, within = true;
    for (let ax = 0; ax < 3 && ok; ax++) {
      const lo = Math.min(tris[t + ax], tris[t + V + ax], tris[t + V * 2 + ax]), hi = Math.max(tris[t + ax], tris[t + V + ax], tris[t + V * 2 + ax]);
      if (hi < lim[ax][0] || lo > lim[ax][1]) ok = false;
      else if (lo < lim[ax][0] || hi > lim[ax][1]) within = false;
    }
    if (!ok) continue;
    if (within) {
      for (let i = 0; i < V * 3; i++) out.push(tris[t + i]);
      continue;
    }
    let poly = [vtx(tris, t), vtx(tris, t + V), vtx(tris, t + V * 2)];
    for (let ax = 0; ax < 3 && poly.length >= 3; ax++) {
      poly = clipPoly(poly, ax, lim[ax][0], false);
      if (poly.length >= 3) poly = clipPoly(poly, ax, lim[ax][1], true);
    }
    if (poly.length >= 3) fan(poly, out);
  }
  return out;
}
function vtx(tris, o) {
  const a = new Array(V);
  for (let i = 0; i < V; i++) a[i] = tris[o + i];
  return a;
}
function clipToHalf(tris, axis, at, keepLow) {
  const out = [];
  for (let t = 0; t + V * 3 <= tris.length; t += V * 3) {
    const poly = clipPoly([vtx(tris, t), vtx(tris, t + V), vtx(tris, t + V * 2)], axis, at, keepLow);
    if (poly.length >= 3) fan(poly, out);
  }
  return out;
}
function split(p) {
  const h = p.s / 2, out = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    const x = p.x + i * h, y = p.y + j * h, z = p.z + k * h, t = clipToBox(p.t, x, y, z, x + h, y + h, z + h);
    if (t.length) out.push({ x, y, z, s: h, t });
  }
  return out;
}
var SIDES = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]];
var cellKey = (i, j, k) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
var unKey = (key) => [Math.floor(key / 1048576) - 512, Math.floor(key / 1024) % 1024 - 512, key % 1024 - 512];
function shellOf(tris6, smin, vol, hid) {
  const nv = Math.floor(tris6.length / 6), base = new Float32Array(nv * V), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0, o = 0; i + 6 <= tris6.length; i += 6, o += V) {
    for (let a = 0; a < 6; a++) base[o + a] = tris6[i + a];
    base[o + 6] = hid?.[i / 18 | 0] ? 0 : 1;
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], tris6[i + a]);
      hi[a] = Math.max(hi[a], tris6[i + a]);
    }
  }
  let look = base;
  if (hid) {
    let n = 0;
    for (let t = 0; t + V * 3 <= base.length; t += V * 3) if (base[t + 6]) n += V * 3;
    look = new Float32Array(n);
    n = 0;
    for (let t = 0; t + V * 3 <= base.length; t += V * 3) if (base[t + 6]) {
      look.set(base.subarray(t, t + V * 3), n);
      n += V * 3;
    }
  }
  let pieces = null;
  return { base, look, get pieces() {
    return pieces ?? (pieces = piecesOf(base, smin));
  }, smin, lo, hi, vol, hidden: !!hid };
}
function piecesOf(base, smin) {
  const s0 = smin * 8, part = /* @__PURE__ */ new Map();
  for (let t = 0; t + V * 3 <= base.length; t += V * 3) {
    const l = [Infinity, Infinity, Infinity], h = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) {
      l[a] = Math.min(l[a], base[t + V * k + a]);
      h[a] = Math.max(h[a], base[t + V * k + a]);
    }
    const i0 = l.map((q2) => Math.floor(q2 / s0)), i1 = h.map((q2) => Math.floor(q2 / s0)), tri = Array.from(base.subarray(t, t + V * 3));
    const one = i0[0] === i1[0] && i0[1] === i1[1] && i0[2] === i1[2];
    for (let i = i0[0]; i <= i1[0]; i++) for (let j = i0[1]; j <= i1[1]; j++) for (let k = i0[2]; k <= i1[2]; k++) {
      const key = cellKey(i, j, k);
      let into = part.get(key);
      if (!into) {
        into = [];
        part.set(key, into);
      }
      if (one) into.push(...tri);
      else into.push(...clipToBox(tri, i * s0, j * s0, k * s0, (i + 1) * s0, (j + 1) * s0, (k + 1) * s0));
    }
  }
  const pieces = [];
  for (const [key, t] of part) if (t.length) {
    const [i, j, k] = unKey(key);
    pieces.push({ x: i * s0, y: j * s0, z: k * s0, s: s0, t });
  }
  return pieces;
}
function prepare(shell) {
  solidOf(shell);
}
function solidOf(shell) {
  if (shell.sol) return shell.sol;
  if (shell.vol) return shell.sol = builtOf(shell, shell.vol);
  const b = shell.base, sm = shell.smin, { lo, hi } = shell;
  const vol = (hi[0] - lo[0] + 2 * sm) * (hi[1] - lo[1] + 2 * sm) * (hi[2] - lo[2] + 2 * sm) / sm ** 3;
  const most = shell.coarse ? 12e5 : 25e5, sub = vol * 27 <= most ? 3 : vol * 8 <= most ? 2 : 1, g = sm / sub;
  const ox = Math.floor(lo[0] / sm) * sm - sm, oy = Math.floor(lo[1] / sm) * sm - sm, oz = Math.floor(lo[2] / sm) * sm - sm;
  const nx = Math.ceil((hi[0] - ox) / g) + 3, ny = Math.ceil((hi[1] - oy) / g) + 3, nz = Math.ceil((hi[2] - oz) / g) + 3, total = nx * ny * nz;
  const skin = new Uint8Array(total), col = new Uint8Array(total), pal = [0, 0, 0], ix = /* @__PURE__ */ new Map();
  const colour = (r, gg, bb) => {
    const key = r << 16 | gg << 8 | bb;
    let n = ix.get(key);
    if (n === void 0) {
      n = pal.length / 3 < 256 ? pal.length / 3 : 0;
      if (n) {
        pal.push(r, gg, bb);
        ix.set(key, n);
      }
    }
    return n;
  };
  const mark = (x, y, z, t) => {
    const i = Math.floor((x - ox) / g), j = Math.floor((y - oy) / g), k = Math.floor((z - oz) / g);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const q2 = (j * nz + k) * nx + i;
    if (skin[q2]) return;
    skin[q2] = 1;
    col[q2] = colour(Math.round(b[t + 3] * 255), Math.round(b[t + 4] * 255), Math.round(b[t + 5] * 255));
  };
  for (let t = 0; t + V * 3 <= b.length; t += V * 3) {
    const d = (p, q2) => Math.hypot(b[t + p] - b[t + q2], b[t + p + 1] - b[t + q2 + 1], b[t + p + 2] - b[t + q2 + 2]);
    const n = Math.max(1, Math.min(120, Math.ceil(Math.max(d(V, 0), d(V * 2, V), d(0, V * 2)) / (g * 0.4))));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const p = i / n, q2 = j / n, at2 = (a) => b[t + a] + (b[t + V + a] - b[t + a]) * p + (b[t + V * 2 + a] - b[t + a]) * q2;
      mark(at2(0), at2(1), at2(2), t);
    }
  }
  const air = new Uint8Array(total), row = nx * nz;
  air.fill(1, 0, row);
  air.fill(1, total - row);
  for (let y = 1; y < ny - 1; y++) {
    const o = y * row;
    air.fill(1, o, o + nx);
    air.fill(1, o + row - nx, o + row);
    for (let z = 1; z < nz - 1; z++) air[o + z * nx] = air[o + z * nx + nx - 1] = 1;
  }
  let st = new Int32Array(1 << 16), sp = 0;
  const push = (q2) => {
    if (skin[q2] || air[q2]) return;
    air[q2] = 1;
    if (sp === st.length) {
      const bigger = new Int32Array(st.length * 2);
      bigger.set(st);
      st = bigger;
    }
    st[sp++] = q2;
  };
  for (let y = 1; y < ny - 1; y++) for (let z = 1; z < nz - 1; z++) {
    const o = y * row + z * nx;
    push(o + 1);
    push(o + nx - 2);
  }
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = y * row + x;
    push(o + nx);
    push(o + row - 2 * nx);
  }
  for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) {
    const o = z * nx + x;
    push(o + row);
    push(o + total - 2 * row);
  }
  while (sp) {
    const q2 = st[--sp];
    let l = q2, r = q2;
    while (!skin[l - 1] && !air[l - 1]) air[--l] = 1;
    while (!skin[r + 1] && !air[r + 1]) air[++r] = 1;
    for (const d of [-nx, nx, -row, row]) for (let i = l + d, e = r + d, open2 = false; i <= e; i++) {
      if (skin[i] || air[i]) {
        open2 = false;
        continue;
      }
      if (!open2) {
        push(i);
        open2 = true;
      }
    }
  }
  const solid = new Uint8Array(total), darker = /* @__PURE__ */ new Map();
  const dim = (c) => {
    let d = darker.get(c);
    if (d === void 0) {
      d = colour(Math.round(pal[c * 3] * 0.78), Math.round(pal[c * 3 + 1] * 0.78), Math.round(pal[c * 3 + 2] * 0.78));
      darker.set(c, d);
    }
    return d;
  };
  const last = new Int16Array(row).fill(-1);
  let bare = false;
  for (let j = ny - 1; j >= 0; j--) for (let c = 0, q2 = j * row; c < row; c++, q2++) {
    if (air[q2]) continue;
    solid[q2] = 1;
    if (skin[q2]) last[c] = col[q2];
    else if (last[c] >= 0) col[q2] = dim(last[c]);
    else bare = true;
  }
  if (bare) {
    const over = new Uint8Array(row);
    last.fill(-1);
    for (let j = ny - 1; j >= 0; j--) for (let c = 0, q2 = j * row; c < row; c++, q2++) if (skin[q2]) over[c] = 1;
    else if (solid[q2] && !over[c]) solid[q2] = 2;
    for (let q2 = 0, c = 0; q2 < total; q2++, c = c + 1 === row ? 0 : c + 1) if (skin[q2]) last[c] = col[q2];
    else if (solid[q2] === 2) {
      solid[q2] = 1;
      if (last[c] >= 0) col[q2] = dim(last[c]);
    }
  }
  const cnx = Math.ceil(nx / sub), cny = Math.ceil(ny / sub), cnz = Math.ceil(nz / sub), cs = new Uint8Array(cnx * cny * cnz);
  let minj = cny;
  for (let j = 0, q2 = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++, q2++) if (solid[q2]) {
    const cj = j / sub | 0;
    cs[(cj * cnz + (k / sub | 0)) * cnx + (i / sub | 0)] = 1;
    if (cj < minj) minj = cj;
  }
  const at = (i, j, k) => {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 0;
    const q2 = (j * nz + k) * nx + i, c = col[q2];
    return solid[q2] ? 16777216 | pal[c * 3] << 16 | pal[c * 3 + 1] << 8 | pal[c * 3 + 2] : 0;
  };
  shell.sol = { sub, g, ox, oy, oz, nx, ny, nz, solid, col, pal, cs, cnx, cny, cnz, cx0: Math.round(ox / sm), cy0: Math.round(oy / sm), cz0: Math.round(oz / sm), minj, at };
  return shell.sol;
}
function builtOf(shell, vol) {
  const sm = shell.smin, { lo, hi } = shell, sub = 3, g = sm / sub, e = g * 0.51;
  const ox = Math.floor(lo[0] / sm) * sm - sm, oy = Math.floor(lo[1] / sm) * sm - sm, oz = Math.floor(lo[2] / sm) * sm - sm;
  const cnx = Math.ceil((hi[0] - ox) / sm) + 2, cny = Math.ceil((hi[1] - oy) / sm) + 2, cnz = Math.ceil((hi[2] - oz) / sm) + 2;
  const nx = cnx * sub, ny = cny * sub, nz = cnz * sub, cx0 = Math.round(ox / sm), cy0 = Math.round(oy / sm), cz0 = Math.round(oz / sm);
  const pad = vol.map((p) => p.h.map((v) => Math.max(v, e)));
  const bucket = /* @__PURE__ */ new Map();
  vol.forEach((p, n) => {
    const h = pad[n], l = [0, 0, 0], u = [0, 0, 0];
    for (let ax = 0; ax < 3; ax++) {
      const r = Math.abs(p.a[ax]) * h[0] + Math.abs(p.b[ax]) * h[1] + Math.abs(p.n[ax]) * h[2];
      l[ax] = Math.floor((p.c[ax] - r) / sm);
      u[ax] = Math.floor((p.c[ax] + r) / sm);
    }
    for (let i = l[0]; i <= u[0]; i++) for (let j = l[1]; j <= u[1]; j++) for (let k = l[2]; k <= u[2]; k++) {
      const key = cellKey(i, j, k);
      let b = bucket.get(key);
      if (!b) bucket.set(key, b = []);
      b.push(n);
    }
  });
  const pack = (c) => 16777216 | Math.round(c[0] * 255) << 16 | Math.round(c[1] * 255) << 8 | Math.round(c[2] * 255);
  const cols = vol.map((p) => pack(p.rgb));
  const inB = (b, x, y, z) => {
    for (let m = b.length - 1; m >= 0; m--) {
      const n = b[m], p = vol[n], h = pad[n], dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2];
      const s = (dx * p.a[0] + dy * p.a[1] + dz * p.a[2]) / h[0], t = (dx * p.b[0] + dy * p.b[1] + dz * p.b[2]) / h[1], w = (dx * p.n[0] + dy * p.n[1] + dz * p.n[2]) / h[2];
      const inside = p.k === 0 ? Math.abs(s) <= 1 && Math.abs(t) <= 1 && Math.abs(w) <= 1 : p.k === 1 ? s * s + t * t <= 1 && Math.abs(w) <= 1 : s * s + t * t + w * w <= 1;
      if (inside) return cols[n];
    }
    return 0;
  };
  const at = (i, j, k) => {
    const x = ox + (i + 0.5) * g, y = oy + (j + 0.5) * g, z = oz + (k + 0.5) * g;
    const b = bucket.get(cellKey(Math.floor(x / sm), Math.floor(y / sm), Math.floor(z / sm)));
    return b ? inB(b, x, y, z) : 0;
  };
  const cs = new Uint8Array(cnx * cny * cnz);
  let minj = cny;
  for (const [key, bk] of bucket) {
    const ci = unKey(key), i = ci[0] - cx0, j = ci[1] - cy0, k = ci[2] - cz0;
    if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) continue;
    let any = !!inB(bk, ox + (i * sub + 1.5) * g, oy + (j * sub + 1.5) * g, oz + (k * sub + 1.5) * g);
    for (let a = 0; a < sub && !any; a++) for (let b = 0; b < sub && !any; b++) for (let c = 0; c < sub && !any; c++)
      if (inB(bk, ox + (i * sub + a + 0.5) * g, oy + (j * sub + b + 0.5) * g, oz + (k * sub + c + 0.5) * g)) any = true;
    if (any) {
      cs[(j * cnz + k) * cnx + i] = 1;
      minj = Math.min(minj, j);
    }
  }
  return { sub, g, ox, oy, oz, nx, ny, nz, solid: new Uint8Array(0), col: new Uint8Array(0), pal: [], cs, cnx, cny, cnz, cx0, cy0, cz0, minj, at };
}
function capsOf(shell, cut, out, keys = cut, only) {
  const sol = solidOf(shell), sm = shell.smin, g = sol.g, S = sol.sub, dims = [sol.nx, sol.ny, sol.nz], origin = [sol.ox, sol.oy, sol.oz];
  for (const key of keys) {
    const ci = unKey(key);
    for (let axis = 0; axis < 3; axis++) for (const dir of [-1, 1]) {
      const nc = ci.slice();
      nc[axis] += dir;
      if (cut.has(cellKey(nc[0], nc[1], nc[2])) || only && !only(nc[0], nc[1], nc[2])) continue;
      const layer = dir > 0 ? (ci[axis] + 1) * S - Math.round(origin[axis] / g) : ci[axis] * S - 1 - Math.round(origin[axis] / g);
      const plane = (dir > 0 ? ci[axis] + 1 : ci[axis]) * sm, ta = (axis + 1) % 3, tb = (axis + 2) % 3;
      const base = [0, 0, 0];
      base[ta] = ci[ta] * S - Math.round(origin[ta] / g);
      base[tb] = ci[tb] * S - Math.round(origin[tb] / g);
      for (let b = 0; b < S; b++) {
        let a = 0;
        while (a < S) {
          const idx = [0, 0, 0];
          idx[axis] = layer;
          idx[ta] = base[ta] + a;
          idx[tb] = base[tb] + b;
          if (idx.some((v, n) => v < 0 || v >= dims[n])) {
            a++;
            continue;
          }
          const m = sol.at(idx[0], idx[1], idx[2]);
          if (!m) {
            a++;
            continue;
          }
          const r = m >> 16 & 255, gg = m >> 8 & 255, bb = m & 255;
          let a1 = a + 1;
          while (a1 < S) {
            idx[ta] = base[ta] + a1;
            if (idx[ta] >= dims[ta]) break;
            if (sol.at(idx[0], idx[1], idx[2]) !== m) break;
            a1++;
          }
          const u0 = ci[ta] * sm + a * sm / S, u1 = ci[ta] * sm + a1 * sm / S, w0 = ci[tb] * sm + b * sm / S, w1 = w0 + sm / S;
          const corner = (u, w) => {
            const c = [0, 0, 0];
            c[axis] = plane;
            c[ta] = u;
            c[tb] = w;
            return c;
          };
          const A = corner(u0, w0), B = corner(u1, w0), C = corner(u1, w1), D = corner(u0, w1);
          for (const p of [A, B, C, A, C, D]) out.push(p[0], p[1], p[2], r / 255, gg / 255, bb / 255, 1);
          a = a1;
        }
      }
    }
  }
}
function chunkOf(shell, p) {
  const sol = solidOf(shell), g = sol.g, dims = [sol.nx, sol.ny, sol.nz], origin = [sol.ox, sol.oy, sol.oz], corner0 = [p.x, p.y, p.z];
  const N = Math.max(1, Math.round(p.s / g)), out = Array.from(p.t);
  for (let i = 6; i < out.length; i += V) out[i] = 1;
  for (let axis = 0; axis < 3; axis++) for (const dir of [-1, 1]) {
    const ta = (axis + 1) % 3, tb = (axis + 2) % 3, plane = corner0[axis] + (dir > 0 ? p.s : 0);
    const idx = [0, 0, 0], start = corner0.map((v, n) => Math.round((v - origin[n]) / g));
    idx[axis] = start[axis] + (dir > 0 ? N - 1 : 0);
    for (let b = 0; b < N; b++) {
      let a = 0;
      while (a < N) {
        idx[ta] = start[ta] + a;
        idx[tb] = start[tb] + b;
        const m = idx.every((v, n) => v >= 0 && v < dims[n]) ? sol.at(idx[0], idx[1], idx[2]) : 0;
        if (!m) {
          a++;
          continue;
        }
        const r = m >> 16 & 255, gg = m >> 8 & 255, bb = m & 255;
        let a1 = a + 1;
        while (a1 < N) {
          idx[ta] = start[ta] + a1;
          if (idx[ta] >= dims[ta]) break;
          if (sol.at(idx[0], idx[1], idx[2]) !== m) break;
          a1++;
        }
        const u0 = corner0[ta] + a * g, u1 = corner0[ta] + a1 * g, w0 = corner0[tb] + b * g, w1 = w0 + g;
        const c = (u, w) => {
          const v = [0, 0, 0];
          v[axis] = plane;
          v[ta] = u;
          v[tb] = w;
          return v;
        };
        const A = c(u0, w0), B = c(u1, w0), C = c(u1, w1), D = c(u0, w1);
        for (const v of [A, B, C, A, C, D]) out.push(v[0], v[1], v[2], r / 255, gg / 255, bb / 255, 1);
        a = a1;
      }
    }
  }
  return out;
}
var Breakable = class {
  constructor(shell) {
    __publicField(this, "shell", shell);
    __publicField(this, "left", null);
    __publicField(this, "cut", /* @__PURE__ */ new Set());
    /** the caps of each cut cube, kept between surfaces; cubes whose caps may have changed */
    __publicField(this, "caps", /* @__PURE__ */ new Map());
    __publicField(this, "stale", /* @__PURE__ */ new Set());
    /** big cubes (8x the smallest) at or next to a hole: hidden parts are drawn there */
    __publicField(this, "open", /* @__PURE__ */ new Set());
    __publicField(this, "blows", 0);
    /** after collapse(): the faces (own space) that close the falling part where it was cut off, to fall with it */
    __publicField(this, "fallCaps", []);
  }
  /** the pieces still there (all of the shell's until it is first cut) */
  get pieces() {
    return this.left ?? this.shell.pieces;
  }
  addCut(key) {
    if (this.cut.has(key)) return false;
    this.cut.add(key);
    this.stale.add(key);
    const [i, j, k] = unKey(key);
    if (this.shell.hidden) {
      const I = Math.floor(i / 8), J = Math.floor(j / 8), K = Math.floor(k / 8);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) this.open.add(cellKey(I + a, J + b, K + c));
    }
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) this.stale.add(cellKey(i + a, j + b, k + c));
    return true;
  }
  get whole() {
    return this.blows === 0;
  }
  /** knock out a ball of radius R around (cx, cy, cz) (see blowIn) */
  blow(cx, cy, cz, R) {
    return this.blowIn([cx - R, cy - R, cz - R], [cx + R, cy + R, cz + R], (x, y, z) => (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= R * R);
  }
  /**
   * Knock out any shape: `inside` says whether a point (own space) is in it, and lo..hi bound it. Big pieces
   * that reach into the bounds are halved down to the smallest size; the smallest ones whose middle is inside
   * are returned (to throw). Every smallest cube with its middle inside joins the cut, whether it had surface
   * or not, so the hole is closed with caps.
   */
  blowIn(lo, hi, inside) {
    const sm = this.shell.smin, keep = [], gone = [], todo = this.pieces.slice();
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i];
      if (p.x > hi[0] || p.x + p.s < lo[0] || p.y > hi[1] || p.y + p.s < lo[1] || p.z > hi[2] || p.z + p.s < lo[2]) {
        keep.push(p);
        continue;
      }
      if (p.s > sm * 1.01) {
        for (const c of split(p)) todo.push(c);
        continue;
      }
      (inside(p.x + p.s / 2, p.y + p.s / 2, p.z + p.s / 2) ? gone : keep).push(p);
    }
    this.left = keep;
    let any = gone.length > 0;
    for (let i = Math.floor(lo[0] / sm); i <= Math.floor(hi[0] / sm); i++)
      for (let j = Math.floor(lo[1] / sm); j <= Math.floor(hi[1] / sm); j++)
        for (let k = Math.floor(lo[2] / sm); k <= Math.floor(hi[2] / sm); k++)
          if (inside((i + 0.5) * sm, (j + 0.5) * sm, (k + 0.5) * sm) && this.addCut(cellKey(i, j, k))) any = true;
    if (any) this.blows++;
    return gone;
  }
  /**
   * Whatever is no longer joined to the ground (the lowest layer of the thing) through uncut stuff falls: those
   * pieces are taken off and returned, and their cubes join the cut. With `holds`, each connected part is asked
   * about instead, so a part can stand on, or hang from, something else.
   */
  collapse(holds) {
    const sol = solidOf(this.shell), sm = this.shell.smin, { cs, cnx, cny, cnz, cx0, cy0, cz0 } = sol;
    const cutAt = (i, j, k) => this.cut.has(cellKey(i + cx0, j + cy0, k + cz0));
    const reached = new Uint8Array(cs.length), seen = holds ? new Uint8Array(cs.length) : reached, stack2 = new Int32Array(cs.length), at3 = (i, j, k) => (j * cnz + k) * cnx + i;
    const part = [];
    const push = (i, j, k) => {
      if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) return;
      const q2 = at3(i, j, k);
      if (cs[q2] && !seen[q2] && !cutAt(i, j, k)) {
        seen[q2] = 1;
        stack2[sp++] = q2;
        if (holds) part.push(q2);
      }
    };
    let sp = 0;
    const spread = () => {
      while (sp) {
        const q2 = stack2[--sp], i = q2 % cnx, k = (q2 / cnx | 0) % cnz, j = q2 / (cnx * cnz) | 0;
        push(i + 1, j, k);
        push(i - 1, j, k);
        push(i, j + 1, k);
        push(i, j - 1, k);
        push(i, j, k + 1);
        push(i, j, k - 1);
      }
    };
    if (!holds) {
      for (let k = 0; k < cnz; k++) for (let i = 0; i < cnx; i++) push(i, sol.minj, k);
      spread();
    } else {
      const faces2 = (see) => {
        for (const q2 of part) {
          const i = q2 % cnx, k = (q2 / cnx | 0) % cnz, j = q2 / (cnx * cnz) | 0;
          for (const [di, dj, dk] of SIDES) {
            const a = i + di, b = j + dj, c = k + dk, there = a >= 0 && b >= 0 && c >= 0 && a < cnx && b < cny && c < cnz && !!cs[at3(a, b, c)], gone = there && cutAt(a, b, c);
            if (there && !gone) continue;
            if (see((a + cx0 + 0.5) * sm, (b + cy0 + 0.5) * sm, (c + cz0 + 0.5) * sm, dj < 0, gone)) return;
          }
        }
      };
      for (let q2 = 0; q2 < cs.length; q2++) {
        if (!cs[q2] || seen[q2]) continue;
        const i = q2 % cnx, k = (q2 / cnx | 0) % cnz, j = q2 / (cnx * cnz) | 0;
        part.length = 0;
        push(i, j, k);
        if (!part.length) continue;
        spread();
        if (holds(faces2)) for (const c of part) reached[c] = 1;
      }
    }
    const falling = [], keep = [], todo = this.pieces.slice();
    for (let n0 = 0; n0 < todo.length; n0++) {
      const p = todo[n0];
      const i0 = Math.round(p.x / sm) - cx0, j0 = Math.round(p.y / sm) - cy0, k0 = Math.round(p.z / sm) - cz0, n = Math.max(1, Math.round(p.s / sm));
      let held = false, any = false;
      for (let j = j0; j < j0 + n; j++) for (let k = k0; k < k0 + n; k++) for (let i = i0; i < i0 + n; i++) {
        if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) continue;
        const q2 = at3(i, j, k);
        if (reached[q2]) held = true;
        else if (cs[q2] && !cutAt(i, j, k)) any = true;
      }
      if (holds && held && any && n > 1) {
        for (const c of split(p)) todo.push(c);
        continue;
      }
      (!held && any ? falling : keep).push(p);
    }
    this.fallCaps = [];
    if (!falling.length) return falling;
    this.blows++;
    const falls = (i, j, k) => {
      i -= cx0;
      j -= cy0;
      k -= cz0;
      if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) return false;
      const q2 = at3(i, j, k);
      return !!cs[q2] && !reached[q2];
    };
    capsOf(this.shell, this.cut, this.fallCaps, this.cut, falls);
    for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
      const q2 = at3(i, j, k);
      if (cs[q2] && !reached[q2]) this.addCut(cellKey(i + cx0, j + cy0, k + cz0));
    }
    this.left = keep;
    return falling;
  }
  /**
   * What is in the box of half-size r around a point (own space): 0 none of the thing's stuff (as first built),
   * 1 some that is still there, 2 only stuff that has been cut away.
   */
  stuffNear(x, y, z, r) {
    const sol = solidOf(this.shell), g = sol.g, sm = this.shell.smin;
    const i0 = Math.max(0, Math.floor((x - r - sol.ox) / g)), i1 = Math.min(sol.nx - 1, Math.floor((x + r - sol.ox) / g));
    const j0 = Math.max(0, Math.floor((y - r - sol.oy) / g)), j1 = Math.min(sol.ny - 1, Math.floor((y + r - sol.oy) / g));
    const k0 = Math.max(0, Math.floor((z - r - sol.oz) / g)), k1 = Math.min(sol.nz - 1, Math.floor((z + r - sol.oz) / g));
    let any = 0;
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (!sol.at(i, j, k)) continue;
      const key = cellKey(Math.floor((sol.ox + (i + 0.5) * g) / sm), Math.floor((sol.oy + (j + 0.5) * g) / sm), Math.floor((sol.oz + (k + 0.5) * g) / sm));
      if (!this.cut.has(key)) return 1;
      any = 2;
    }
    return any;
  }
  /** was there ever any of the thing in the smallest cube around a point (own space), or in one beside it? Much quicker than `stuffNear` */
  nearBy(x, y, z) {
    const { cs, cnx, cny, cnz, cx0, cy0, cz0 } = solidOf(this.shell), sm = this.shell.smin, i = Math.floor(x / sm) - cx0, j = Math.floor(y / sm) - cy0, k = Math.floor(z / sm) - cz0;
    for (let b = Math.max(0, j - 1); b <= Math.min(cny - 1, j + 1); b++) for (let c = Math.max(0, k - 1); c <= Math.min(cnz - 1, k + 1); c++) for (let a = Math.max(0, i - 1); a <= Math.min(cnx - 1, i + 1); a++) if (cs[(b * cnz + c) * cnx + a]) return true;
    return false;
  }
  /** is the smallest cube around a point (own space) still there? */
  holds(x, y, z) {
    const sm = this.shell.smin;
    return !this.cut.has(cellKey(Math.floor(x / sm), Math.floor(y / sm), Math.floor(z / sm)));
  }
  /** the surface to draw, in its own space: the smooth triangles while whole, else the pieces plus the caps */
  surface() {
    if (this.whole) return new Float32Array(this.shell.look);
    for (const key of this.stale) {
      if (!this.cut.has(key)) {
        this.caps.delete(key);
        continue;
      }
      const c = [];
      capsOf(this.shell, this.cut, c, [key]);
      this.caps.set(key, new Float32Array(c));
    }
    this.stale.clear();
    const s0 = this.shell.smin * 8, hidden = this.shell.hidden;
    const draw = this.pieces.map((p) => {
      if (!p.f) {
        p.f = new Float32Array(p.t);
        if (hidden) for (let i = 6; i < p.f.length; i += V) p.f[i] = 1;
      }
      if (!hidden || this.open.has(cellKey(Math.floor(p.x / s0 + 1e-6), Math.floor(p.y / s0 + 1e-6), Math.floor(p.z / s0 + 1e-6)))) return p.f;
      if (!p.fl) {
        const l = [];
        for (let t = 0; t + V * 3 <= p.t.length; t += V * 3) if (p.t[t + 6]) for (let k = t; k < t + V * 3; k++) l.push(p.t[k]);
        p.fl = new Float32Array(l);
      }
      return p.fl;
    });
    let n = 0;
    for (const f of draw) n += f.length;
    for (const c of this.caps.values()) n += c.length;
    const out = new Float32Array(n);
    let o = 0;
    for (const f of draw) {
      out.set(f, o);
      o += f.length;
    }
    for (const c of this.caps.values()) {
      out.set(c, o);
      o += c.length;
    }
    return out;
  }
};
function place(src, at) {
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1, out = new Float32Array(src.length - src.length % V);
  for (let i = 0; i + V <= src.length; i += V) {
    const lx = src[i] * s, lz = src[i + 2] * s;
    out[i] = at.x + lx * c + lz * sn;
    out[i + 1] = at.y + src[i + 1] * s;
    out[i + 2] = at.z - lx * sn + lz * c;
    out[i + 3] = src[i + 3];
    out[i + 4] = src[i + 4];
    out[i + 5] = src[i + 5];
    out[i + 6] = src[i + 6];
  }
  return out;
}
function toLocal(at, x, y, z) {
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1, dx = x - at.x, dz = z - at.z;
  return [(dx * c - dz * sn) / s, (y - at.y) / s, (dx * sn + dz * c) / s];
}
function cubeOf(p) {
  const area = /* @__PURE__ */ new Map(), t = p.t;
  for (let i = 0; i + V * 3 <= t.length; i += V * 3) {
    const ux = t[i + V] - t[i], uy = t[i + V + 1] - t[i + 1], uz = t[i + V + 2] - t[i + 2], vx = t[i + V * 2] - t[i], vy = t[i + V * 2 + 1] - t[i + 1], vz = t[i + V * 2 + 2] - t[i + 2];
    const a = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), k = `${t[i + 3]},${t[i + 4]},${t[i + 5]}`;
    area.set(k, (area.get(k) ?? 0) + a);
  }
  let best = "1,1,1", most = -1;
  for (const [k, a] of area) if (a > most) {
    most = a;
    best = k;
  }
  const [r, g, b] = best.split(",").map(Number);
  const e = p.s * 0.02, x0 = p.x + e, y0 = p.y + e, z0 = p.z + e, x1 = p.x + p.s - e, y1 = p.y + p.s - e, z1 = p.z + p.s - e, out = [];
  const q2 = (a, b2, c, d) => {
    for (const v of [a, b2, c, a, c, d]) out.push(v[0], v[1], v[2], r, g, b, 1);
  };
  q2([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  q2([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  q2([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]);
  q2([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  q2([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  q2([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
  return out;
}
var rnd2 = (a = 0, b = 1) => a + Math.random() * (b - a);
function turn(b, x, y, z, out) {
  const cy = Math.cos(b.ay), sy = Math.sin(b.ay), cx = Math.cos(b.ax), sx = Math.sin(b.ax), cz = Math.cos(b.az), sz = Math.sin(b.az);
  let t = x * cz - y * sz;
  y = x * sz + y * cz;
  x = t;
  t = y * cx - z * sx;
  z = y * sx + z * cx;
  y = t;
  t = x * cy + z * sy;
  z = -x * sy + z * cy;
  x = t;
  out[0] = x;
  out[1] = y;
  out[2] = z;
}
function thin(groups, most) {
  let tris = 0;
  for (const g of groups.values()) tris += g.length / V / 3;
  if (tris <= most) return;
  const size = (g, t) => {
    if (!g[t + 6]) return 0;
    const ux = g[t + V] - g[t], uy = g[t + V + 1] - g[t + 1], uz = g[t + V + 2] - g[t + 2], vx = g[t + V * 2] - g[t], vy = g[t + V * 2 + 1] - g[t + 1], vz = g[t + V * 2 + 2] - g[t + 2];
    return (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2;
  };
  const all = new Float64Array(tris);
  let n = 0;
  for (const g of groups.values()) for (let t = 0; t + V * 3 <= g.length; t += V * 3) all[n++] = size(g, t);
  all.sort();
  const least = all[n - most];
  let room = most;
  for (const [key, g] of groups) {
    const keep = [];
    for (let t = 0; t + V * 3 <= g.length && room > 0; t += V * 3) {
      const a = size(g, t);
      if (a > 0 && a >= least) {
        for (let k = t; k < t + V * 3; k++) keep.push(g[k]);
        room--;
      }
    }
    if (keep.length) groups.set(key, keep);
    else groups.delete(key);
  }
}
var Chunks = class {
  constructor(ground = () => 0, waterY = -Infinity, maxBits = 1500, maxTris = 6e4, gravity = 11) {
    __publicField(this, "ground", ground);
    __publicField(this, "waterY", waterY);
    __publicField(this, "maxBits", maxBits);
    __publicField(this, "maxTris", maxTris);
    __publicField(this, "gravity", gravity);
    __publicField(this, "bits", []);
    __publicField(this, "tris", 0);
  }
  /**
   * Throw pieces (own space) from where a thing stands; `want` caps how many go (the ones that do grow to match).
   * `cubes` throws each as a solid cube of its own size in its main colour (it breaks like voxels). A shell
   * there throws each as a solid chunk shaped like the thing (its real surface, closed by flat cut sides; see
   * `chunkOf`). Otherwise each goes as just the bit of smooth surface it holds.
   */
  throwPieces(pieces, at, want = 40, speed = 1, life, cubes = false) {
    if (!pieces.length) return;
    const keep = Math.min(1, want / pieces.length), grow = Math.min(1.7, Math.cbrt(1 / keep));
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1;
    for (const p0 of pieces) {
      if (Math.random() > keep || !p0.t.length) continue;
      const p = cubes === true ? { ...p0, t: cubeOf(p0) } : cubes ? { ...p0, t: chunkOf(cubes, p0) } : p0;
      const w = new Float32Array(p.t.length), n = p.t.length / V;
      let mx = 0, my = 0, mz = 0;
      for (let i = 0; i < p.t.length; i += V) {
        const lx = p.t[i] * s, lz = p.t[i + 2] * s;
        w[i] = at.x + lx * c + lz * sn;
        w[i + 1] = at.y + p.t[i + 1] * s;
        w[i + 2] = at.z - lx * sn + lz * c;
        w[i + 3] = p.t[i + 3];
        w[i + 4] = p.t[i + 4];
        w[i + 5] = p.t[i + 5];
        w[i + 6] = p.t[i + 6];
        mx += w[i];
        my += w[i + 1];
        mz += w[i + 2];
      }
      mx /= n;
      my /= n;
      mz /= n;
      let r = 0;
      for (let i = 0; i < w.length; i += V) {
        w[i] = (w[i] - mx) * grow;
        w[i + 1] = (w[i + 1] - my) * grow;
        w[i + 2] = (w[i + 2] - mz) * grow;
        r = Math.max(r, Math.abs(w[i]), Math.abs(w[i + 1]), Math.abs(w[i + 2]));
      }
      this.fling(w, mx, my, mz, at.x, at.z, r, speed * rnd2(0.7, 1.3), life);
    }
  }
  /**
   * Let pieces (own space) fall as ONE lump that breaks apart where it hits the ground: into clusters about
   * `cluster` across, which can split again if they land hard. `extra` is more surface (own space) to carry, and `solidOf` makes each piece a solid chunk of that shell (`chunkOf`),
   * such as the faces that close the cut. `spin` tips it as it falls.
   */
  drop(pieces, at, cluster, spin = 0.8, extra = [], solidOf2, life = rnd2(4, 5.5)) {
    if (!pieces.length && !extra.length) return;
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1, groups = /* @__PURE__ */ new Map();
    const add = (src, from, to, key) => {
      let g = groups.get(key);
      if (!g) {
        g = [];
        groups.set(key, g);
      }
      for (let i = from; i < to; i += V) {
        const lx = src[i] * s, lz = src[i + 2] * s;
        g.push(at.x + lx * c + lz * sn, at.y + src[i + 1] * s, at.z - lx * sn + lz * c, src[i + 3], src[i + 4], src[i + 5], src[i + 6]);
      }
    };
    const keyAt = (x, y, z) => cellKey(Math.floor(x / cluster), Math.floor(y / cluster), Math.floor(z / cluster));
    for (const p of pieces) {
      const t2 = solidOf2 ? chunkOf(solidOf2, p) : p.t;
      add(t2, 0, t2.length, keyAt(p.x + p.s / 2, p.y + p.s / 2, p.z + p.s / 2));
    }
    for (let i = 0; i + V * 3 <= extra.length; i += V * 3)
      add(extra, i, i + V * 3, keyAt((extra[i] + extra[i + V] + extra[i + V * 2]) / 3, (extra[i + 1] + extra[i + V + 1] + extra[i + V * 2 + 1]) / 3, (extra[i + 2] + extra[i + V + 2] + extra[i + V * 2 + 2]) / 3));
    thin(groups, Math.floor(this.maxTris * 0.3));
    let n = 0, mx = 0, my = 0, mz = 0;
    for (const g of groups.values()) for (let i = 0; i < g.length; i += V) {
      mx += g[i];
      my += g[i + 1];
      mz += g[i + 2];
      n++;
    }
    if (!n) return;
    mx /= n;
    my /= n;
    mz /= n;
    const parts = [], t = new Float32Array(n * V);
    let o = 0, r = 0;
    for (const g of groups.values()) {
      const f = new Float32Array(g);
      for (let i = 0; i < f.length; i += V) {
        f[i] = f[i] - mx;
        f[i + 1] = f[i + 1] - my;
        f[i + 2] = f[i + 2] - mz;
        r = Math.max(r, Math.abs(f[i]), Math.abs(f[i + 1]), Math.abs(f[i + 2]));
      }
      parts.push(f);
      t.set(f, o);
      o += f.length;
    }
    this.makeRoom(n / 3);
    this.tris += n / 3;
    this.bits.push({
      x: mx,
      y: my,
      z: mz,
      t,
      r,
      vx: rnd2(-0.2, 0.2),
      vz: rnd2(-0.2, 0.2),
      vy: 0,
      ay: 0,
      ax: 0,
      az: 0,
      wy: rnd2(-0.3, 0.3) * spin,
      wx: rnd2(-1, 1) * spin,
      wz: rnd2(-1, 1) * spin,
      age: 0,
      life,
      still: false,
      gen: 0,
      parts: parts.length > 1 ? parts : void 0
    });
  }
  /**
   * A cut stalk (triangles in world space, 7 floats a vertex, standing from `bottom` to `top`) topples: it drops
   * until its foot meets the ground, then turns over on its foot, faster as it goes, and lies down.
   * It stays lying for `life` seconds.
   */
  topple(t, bottom, top, life = rnd2(14, 20), push = 1) {
    const dx = top[0] - bottom[0], dy = top[1] - bottom[1], dz = top[2] - bottom[2], L = Math.hypot(dx, dy, dz);
    if (L < 1e-4 || !t.length) return;
    const mx = (top[0] + bottom[0]) / 2, my = (top[1] + bottom[1]) / 2, mz = (top[2] + bottom[2]) / 2;
    const yaw = Math.atan2(dx, dz), lean = Math.acos(Math.max(-1, Math.min(1, dy / L)));
    const cy = Math.cos(-yaw), sy = Math.sin(-yaw), cx = Math.cos(-lean), sx = Math.sin(-lean), f = new Float32Array(t.length);
    for (let i = 0; i < t.length; i += V) {
      let x = t[i] - mx, y = t[i + 1] - my, z = t[i + 2] - mz, q2 = x * cy + z * sy;
      z = -x * sy + z * cy;
      x = q2;
      q2 = y * cx - z * sx;
      z = y * sx + z * cx;
      y = q2;
      f[i] = x;
      f[i + 1] = y;
      f[i + 2] = z;
      f[i + 3] = t[i + 3];
      f[i + 4] = t[i + 4];
      f[i + 5] = t[i + 5];
      f[i + 6] = t[i + 6];
    }
    const way = lean > 0.03 ? yaw : rnd2(0, Math.PI * 2);
    this.makeRoom(t.length / V / 3);
    this.tris += t.length / V / 3;
    this.bits.push({
      x: mx,
      y: my,
      z: mz,
      t: f,
      r: L / 2,
      vx: 0,
      vy: 0,
      vz: 0,
      ay: way,
      ax: Math.max(lean, 0.04),
      az: 0,
      wy: 0,
      wx: rnd2(0.4, 1.2) * push,
      wz: 0,
      age: 0,
      life,
      still: false,
      gen: 3,
      stick: L / 2
    });
  }
  /** toss a ready-made piece (triangles round its own middle) from `p` at speed `v`, turning at up to `spin`: it bounces and lies, and never splits */
  toss(t, p, v, spin, life, src, amt) {
    let r = 0;
    for (let i = 0; i < t.length; i += V) r = Math.max(r, Math.abs(t[i + 1]), Math.min(0.3, Math.abs(t[i])));
    this.makeRoom(t.length / V / 3);
    this.tris += t.length / V / 3;
    this.bits.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], t, r, ay: rnd2(0, 6.3), ax: 0, az: 0, wy: rnd2(-spin, spin), wx: rnd2(-spin, spin) * 0.3, wz: rnd2(-spin, spin) * 0.3, age: 0, life, still: false, gen: 3, src, amt });
  }
  /** a toppling stalk, one step: see topple */
  stepStick(b, dt, ground) {
    const h = b.stick, sa = Math.sin(b.ay), ca = Math.cos(b.ay);
    if (b.px === void 0) {
      b.vy -= this.gravity * dt;
      b.y += b.vy * dt;
      b.ax += b.wx * dt;
      const foot = b.y - h * Math.cos(b.ax);
      if (foot > ground) return;
      b.px = b.x - h * Math.sin(b.ax) * sa;
      b.pz = b.z - h * Math.sin(b.ax) * ca;
      b.vy = 0;
    }
    b.wx += 3 * this.gravity / (4 * h) * Math.sin(b.ax) * dt;
    b.ax += b.wx * dt;
    const flat = Math.PI / 2 - Math.min(0.2, 0.02 / h);
    if (b.ax >= flat) {
      b.ax = flat;
      b.still = true;
      b.wx = 0;
    }
    b.x = b.px + h * Math.sin(b.ax) * sa;
    b.z = b.pz + h * Math.sin(b.ax) * ca;
    b.y = ground + h * Math.cos(b.ax) + 0.01;
  }
  /** the lowest point of a bit as it is turned now (sampled, for big lumps) */
  lowest(b) {
    const t = b.t, n = t.length / V, step = Math.max(1, Math.floor(n / 400)) * V, o = [0, 0, 0];
    let lo = Infinity;
    for (let i = 0; i < t.length; i += step) {
      turn(b, t[i], t[i + 1], t[i + 2], o);
      lo = Math.min(lo, o[1]);
    }
    return lo;
  }
  /** a lump hits the ground: it becomes its parts, each going on from where it is, a little apart */
  shatter(b, out) {
    const o = [0, 0, 0], q2 = [0, 0, 0];
    for (const p of b.parts) {
      let cx = 0, cy = 0, cz = 0, r = 0;
      const n = p.length / V, w = new Float32Array(p.length);
      for (let i = 0; i < p.length; i += V) {
        turn(b, p[i], p[i + 1], p[i + 2], o);
        w[i] = o[0];
        w[i + 1] = o[1];
        w[i + 2] = o[2];
        w[i + 3] = p[i + 3];
        w[i + 4] = p[i + 4];
        w[i + 5] = p[i + 5];
        w[i + 6] = p[i + 6];
        cx += o[0];
        cy += o[1];
        cz += o[2];
      }
      cx /= n;
      cy /= n;
      cz /= n;
      for (let i = 0; i < w.length; i += V) {
        w[i] = w[i] - cx;
        w[i + 1] = w[i + 1] - cy;
        w[i + 2] = w[i + 2] - cz;
        r = Math.max(r, Math.abs(w[i]), Math.abs(w[i + 1]), Math.abs(w[i + 2]));
      }
      q2[0] = cx;
      q2[1] = cy;
      q2[2] = cz;
      const out2 = Math.hypot(cx, cz) || 1, push = rnd2(0.4, 1.4);
      out.push({
        x: b.x + cx,
        y: b.y + cy,
        z: b.z + cz,
        t: w,
        r,
        vx: b.vx * 0.3 + cx / out2 * push,
        vz: b.vz * 0.3 + cz / out2 * push,
        vy: rnd2(0.8, 2.2),
        ay: 0,
        ax: 0,
        az: 0,
        wy: rnd2(-4, 4),
        wx: rnd2(-4, 4),
        wz: rnd2(-4, 4),
        age: 0,
        life: rnd2(3, 4.5),
        still: false,
        gen: 1,
        src: b.src,
        amt: b.amt === void 0 ? void 0 : b.amt / b.parts.length
      });
    }
  }
  makeRoom(tris) {
    if (this.tris + tris > this.maxTris || this.bits.length >= this.maxBits) {
      this.bits.sort((a, b) => a.life - a.age - (b.life - b.age));
      while (this.bits.length && (this.tris + tris > this.maxTris || this.bits.length >= this.maxBits)) this.tris -= this.bits.shift().t.length / V / 3;
    }
  }
  fling(t, x, y, z, fromX, fromZ, r, speed, life) {
    const tris = t.length / V / 3;
    if (this.tris + tris > this.maxTris || this.bits.length >= this.maxBits) {
      this.bits.sort((a, b) => a.life - a.age - (b.life - b.age));
      for (let i = 0; i < 120 && this.bits.length; i++) this.tris -= this.bits.shift().t.length / V / 3;
    }
    let dx = x - fromX, dz = z - fromZ;
    const d = Math.hypot(dx, dz) || 1, out = rnd2(0.6, 2.4) * speed;
    dx /= d;
    dz /= d;
    this.tris += tris;
    this.bits.push({
      x,
      y,
      z,
      t,
      r,
      vx: dx * out + rnd2(-0.8, 0.8) * speed,
      vz: dz * out + rnd2(-0.8, 0.8) * speed,
      vy: rnd2(1.4, 4.2) * speed,
      ay: rnd2(0, 6.3),
      ax: rnd2(0, 6.3),
      az: rnd2(0, 6.3),
      wy: rnd2(-7, 7),
      wx: rnd2(-7, 7),
      wz: rnd2(-7, 7),
      age: 0,
      life: life ?? rnd2(3.2, 5.2),
      still: false,
      gen: 0
    });
  }
  /** split a chunk in two across its long side */
  breakBit(b, out) {
    const t = b.t, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i += V) for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], t[i + a]);
      hi[a] = Math.max(hi[a], t[i + a]);
    }
    let axis = 0;
    for (let a = 1; a < 3; a++) if (hi[a] - lo[a] > hi[axis] - lo[axis]) axis = a;
    const mid = (lo[axis] + hi[axis]) / 2, halves = [clipToHalf(t, axis, mid, true), clipToHalf(t, axis, mid, false)];
    if (halves[0].length < V * 3 || halves[1].length < V * 3) return false;
    const off = [0, 0, 0];
    halves.forEach((h, i) => {
      let mx = 0, my = 0, mz = 0, r = 0;
      const n = h.length / V, w = new Float32Array(h.length);
      for (let k = 0; k < h.length; k += V) {
        mx += h[k];
        my += h[k + 1];
        mz += h[k + 2];
      }
      mx /= n;
      my /= n;
      mz /= n;
      for (let k = 0; k < h.length; k += V) {
        w[k] = h[k] - mx;
        w[k + 1] = h[k + 1] - my;
        w[k + 2] = h[k + 2] - mz;
        w[k + 3] = h[k + 3];
        w[k + 4] = h[k + 4];
        w[k + 5] = h[k + 5];
        w[k + 6] = h[k + 6];
        r = Math.max(r, Math.abs(w[k]), Math.abs(w[k + 1]), Math.abs(w[k + 2]));
      }
      turn(b, mx, my, mz, off);
      this.tris += h.length / V / 3;
      out.push({
        ...b,
        t: w,
        r,
        x: b.x + off[0],
        y: b.y + off[1],
        z: b.z + off[2],
        vx: b.vx + (i ? 1 : -1) * rnd2(0.3, 1.2),
        vz: b.vz + (i ? -1 : 1) * rnd2(0.3, 1.2),
        vy: Math.abs(b.vy) * 0.5,
        wy: rnd2(-8, 8),
        wx: rnd2(-8, 8),
        gen: b.gen + 1,
        amt: b.amt === void 0 ? void 0 : b.amt / 2
      });
    });
    return true;
  }
  step(dt) {
    if (dt <= 0) return;
    const next = [];
    for (const b of this.bits) {
      b.age += dt;
      if (b.age >= b.life) {
        this.tris -= b.t.length / V / 3;
        continue;
      }
      if (b.stick && !b.still) {
        this.stepStick(b, dt, this.ground(b.x, b.z));
        next.push(b);
        continue;
      }
      if (!b.still) {
        b.vy -= this.gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.ay += b.wy * dt;
        b.ax += b.wx * dt;
        b.az += b.wz * dt;
        let ground = this.ground(b.x, b.z);
        const wet = ground < this.waterY;
        if (wet) ground = this.waterY - 0.04;
        if (b.parts) {
          if (b.y + this.lowest(b) <= ground) {
            this.shatter(b, next);
            continue;
          }
          next.push(b);
          continue;
        }
        const low = ground + b.r * 0.6;
        if (b.y < low) {
          b.y = low;
          if (wet) {
            b.vx *= 0.2;
            b.vz *= 0.2;
            b.vy = -0.4;
            b.life = Math.min(b.life, b.age + 0.5);
          } else if (Math.abs(b.vy) < 1.2) {
            b.still = true;
            b.vx = b.vy = b.vz = 0;
            b.wy = b.wx = b.wz = 0;
          } else {
            if (Math.abs(b.vy) > 2.2 && b.r > 0.05 && b.gen < 3 && b.t.length / V >= 6 && this.tris < this.maxTris - 600) {
              const halves = [];
              if (this.breakBit(b, halves)) {
                this.tris -= b.t.length / V / 3;
                for (const h of halves) {
                  h.vy = -h.vy;
                  next.push(h);
                }
                continue;
              }
            }
            b.vy = -b.vy * 0.4;
            b.vx *= 0.65;
            b.vz *= 0.65;
            b.wy *= 0.6;
            b.wx *= 0.6;
            b.wz *= 0.6;
          }
        }
      }
      next.push(b);
    }
    this.bits = next;
  }
  /** every chunk in flight, placed and turned, shrinking as it fades (7 floats a vertex) */
  mesh() {
    let n = 0;
    for (const b of this.bits) n += b.t.length;
    const d = new Float32Array(n), o = [0, 0, 0];
    let j = 0;
    for (const b of this.bits) {
      const left = b.life - b.age, k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      for (let i = 0; i < b.t.length; i += V) {
        turn(b, b.t[i] * k, b.t[i + 1] * k, b.t[i + 2] * k, o);
        d[j] = b.x + o[0];
        d[j + 1] = b.y + o[1];
        d[j + 2] = b.z + o[2];
        d[j + 3] = b.t[i + 3];
        d[j + 4] = b.t[i + 4];
        d[j + 5] = b.t[i + 5];
        d[j + 6] = b.t[i + 6];
        j += V;
      }
    }
    return d;
  }
};
export {
  Breakable,
  CUBE_CODE,
  Chunks,
  Debris,
  LEVELS,
  Out,
  V,
  blow,
  carve,
  cellKey,
  chunkOf,
  clipPoly,
  clipToBox,
  cornerOf,
  decode,
  encode,
  faces,
  fromCells,
  place,
  prepare,
  shapeAt,
  shapeCodes,
  shapeFaces,
  shellOf,
  smoothCells,
  smoothGround,
  smoothKey,
  smoothWeights,
  split,
  toLocal,
  voxelize,
  voxelizing
};
