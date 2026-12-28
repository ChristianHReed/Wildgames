/**
 * Smooth look, voxel logic: the second way this engine breaks things (ported from the Siege Party reference, v1.60).
 *
 * A whole thing draws as its own smooth triangles. Underneath, it is also a set of pieces: the surface cut by a
 * grid of big cubes, each cube keeping the real (clipped) surface inside it, so a slope stays one clean slope.
 * A blow splits the big pieces near it into halves (eight cubes), again and again down to the smallest size,
 * and knocks off the smallest pieces inside it. Pieces near a blow end up medium, far ones stay big. The cut is
 * closed with flat coloured caps where the thing's stuff meets a knocked-off cube, and whatever is no longer
 * joined to the ground falls. Knocked-off pieces fly as rigid triangle chunks, and a chunk that lands hard
 * splits in two along its long side.
 *
 * `voxelcore.ts` is the cube look (everything is boxes). This file is for things that should keep their smooth
 * shape until they are hurt. Both use the same vertex format: 7 floats (x, y, z, r, g, b, a), triangle lists.
 * Standalone, zero dependencies.
 */

/** floats per vertex, here and in voxelcore's output */
export const V = 7;

/** where a thing stands: yaw about y, then scale */
export type Place = { x: number; y: number; z: number; yaw: number; scale?: number };

// ── cutting surfaces ──

/** keep the part of a polygon on one side of a plane (axis, value); keepLow keeps what is at or below it */
export function clipPoly(poly: number[][], axis: number, at: number, keepLow: boolean): number[][] {
  const out: number[][] = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!, b = poly[(i + 1) % n]!;
    const da = keepLow ? at - a[axis]! : a[axis]! - at, db = keepLow ? at - b[axis]! : b[axis]! - at;
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db), m = new Array<number>(V);
      for (let k = 0; k < V; k++) m[k] = a[k]! + (b[k]! - a[k]!) * t;
      m[axis] = at;
      out.push(m);
    }
  }
  return out;
}

/** add a polygon to a triangle list as a fan (dropping slivers) */
function fan(poly: number[][], into: number[]) {
  for (let i = 1; i + 1 < poly.length; i++) {
    const a = poly[0]!, b = poly[i]!, c = poly[i + 1]!;
    const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * cx + cy * cy + cz * cz < 1e-12) continue;
    for (const p of [a, b, c]) for (let k = 0; k < V; k++) into.push(p[k]!);
  }
}

/** the part of every triangle inside a box */
export function clipToBox(tris: ArrayLike<number>, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number[] {
  const out: number[] = [], lim = [[x0, x1], [y0, y1], [z0, z1]];
  for (let t = 0; t + V * 3 <= tris.length; t += V * 3) {
    let ok = true, within = true;
    for (let ax = 0; ax < 3 && ok; ax++) {
      const lo = Math.min(tris[t + ax]!, tris[t + V + ax]!, tris[t + V * 2 + ax]!), hi = Math.max(tris[t + ax]!, tris[t + V + ax]!, tris[t + V * 2 + ax]!);
      if (hi < lim[ax]![0]! || lo > lim[ax]![1]!) ok = false;
      else if (lo < lim[ax]![0]! || hi > lim[ax]![1]!) within = false;
    }
    if (!ok) continue;
    if (within) { for (let i = 0; i < V * 3; i++) out.push(tris[t + i]!); continue; } // wholly inside: nothing to clip
    let poly: number[][] = [vtx(tris, t), vtx(tris, t + V), vtx(tris, t + V * 2)];
    for (let ax = 0; ax < 3 && poly.length >= 3; ax++) {
      poly = clipPoly(poly, ax, lim[ax]![0]!, false);
      if (poly.length >= 3) poly = clipPoly(poly, ax, lim[ax]![1]!, true);
    }
    if (poly.length >= 3) fan(poly, out);
  }
  return out;
}

/** one vertex of a triangle list, as its own array */
function vtx(tris: ArrayLike<number>, o: number) { const a = new Array<number>(V); for (let i = 0; i < V; i++) a[i] = tris[o + i]!; return a; }

/** the part of every triangle on one side of a plane */
function clipToHalf(tris: ArrayLike<number>, axis: number, at: number, keepLow: boolean): number[] {
  const out: number[] = [];
  for (let t = 0; t + V * 3 <= tris.length; t += V * 3) {
    const poly = clipPoly([vtx(tris, t), vtx(tris, t + V), vtx(tris, t + V * 2)], axis, at, keepLow);
    if (poly.length >= 3) fan(poly, out);
  }
  return out;
}

// ── pieces ──

/** a piece of a thing: the surface inside one cube of the grid (corner x, y, z and size s) */
export type Piece = { x: number; y: number; z: number; s: number; t: number[]; f?: Float32Array; fl?: Float32Array };

/** the eight half-size cubes of a piece (only the ones with surface in them) */
export function split(p: Piece): Piece[] {
  const h = p.s / 2, out: Piece[] = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
    const x = p.x + i * h, y = p.y + j * h, z = p.z + k * h, t = clipToBox(p.t, x, y, z, x + h, y + h, z + h);
    if (t.length) out.push({ x, y, z, s: h, t });
  }
  return out;
}

const SIDES = [[0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0]] as const;

/** a smallest-cube cell as one number (cells -512..511 each way) */
export const cellKey = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
const unKey = (key: number) => [Math.floor(key / 1048576) - 512, (Math.floor(key / 1024) % 1024) - 512, (key % 1024) - 512];

/** which tiny cubes (a third of the smallest piece, or all of it for big things) are inside the thing, and what colour its stuff is there */
type Sol = {
  /** tiny cubes across one smallest piece (3, or 1 for big things, to keep the grid small) */
  sub: number;
  g: number; ox: number; oy: number; oz: number; nx: number; ny: number; nz: number; solid: Uint8Array;
  /** each tiny cube's colour, as an index into `pal` (r, g, b 0..255 a colour), so the grid is 2 bytes a cube */
  col: Uint8Array; pal: number[];
  /** the same at the size of the smallest pieces, and the lowest layer (the ground) */
  cs: Uint8Array; cnx: number; cny: number; cnz: number; cx0: number; cy0: number; cz0: number; minj: number;
  /** the stuff in tiny cube (i, j, k): 0 none, else 0x1000000 + its colour as 0xRRGGBB */
  at: (i: number, j: number, k: number) => number;
};

/**
 * One solid piece of a built thing (a stud, a sheet of drywall, an axle, a tyre), in the thing's own space: a
 * middle `c`, three unit axes, half sizes `h` along them, and a shape: 0 box, 1 cylinder (round across a and b,
 * long along n), 2 ellipsoid. `rgb` is its colour (0..1). Pieces later in a list win where they overlap.
 */
export type Stuff = { c: number[]; a: number[]; b: number[]; n: number[]; h: number[]; k: 0 | 1 | 2; rgb: number[] };

/**
 * Everything a kind of thing needs: its surface, the big pieces it starts as, and the smallest piece it breaks to.
 * `look` is what is drawn while it is whole: the surface without the parts nobody can see, like the
 * studs inside a wall (those triangles carry alpha 0 in `base`; once it breaks they are drawn only near a hole). `vol`, when given, is what the thing is made of: then hollows (rooms, wall cavities, a cab)
 * stay empty, instead of every closed space counting as solid. `pieces` are cut when something first asks for them:
 * most things are only ever looked at, and a house's pieces are 30 MB of numbers.
 */
export type Shell = { base: Float32Array; look: Float32Array;
  /** cut from the surface when first asked for (the first hit): most things are never hurt, and theirs would take many
   * times the memory of the surface itself */
  readonly pieces: Piece[]; smin: number; lo: number[]; hi: number[]; vol?: Stuff[];
  /** the same surface in far fewer triangles, for a renderer to draw it from a distance */
  coarse?: Float32Array; hidden?: boolean; sol?: Sol };

/**
 * A shell from a triangle list in voxelize's format (6 floats a vertex: x, y, z, r, g, b, in the thing's own
 * space). `smin` is the smallest piece; the first cut is a grid of cubes 8x that (three halvings above it).
 */
export function shellOf(tris6: ArrayLike<number>, smin: number, vol?: Stuff[], hid?: ArrayLike<number>): Shell {
  const nv = Math.floor(tris6.length / 6), base = new Float32Array(nv * V), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0, o = 0; i + 6 <= tris6.length; i += 6, o += V) {
    for (let a = 0; a < 6; a++) base[o + a] = tris6[i + a]!;
    base[o + 6] = hid?.[(i / 18) | 0] ? 0 : 1;
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, tris6[i + a]!); hi[a] = Math.max(hi[a]!, tris6[i + a]!); }
  }
  let look = base;
  if (hid) {
    let n = 0;
    for (let t = 0; t + V * 3 <= base.length; t += V * 3) if (base[t + 6]) n += V * 3;
    look = new Float32Array(n); n = 0;
    for (let t = 0; t + V * 3 <= base.length; t += V * 3) if (base[t + 6]) { look.set(base.subarray(t, t + V * 3), n); n += V * 3; }
  }
  let pieces: Piece[] | null = null;
  return { base, look, get pieces() { return (pieces ??= piecesOf(base, smin)); }, smin, lo, hi, vol, hidden: !!hid };
}

/** a surface cut by the grid of big cubes */
function piecesOf(base: Float32Array, smin: number): Piece[] {
  const s0 = smin * 8, part = new Map<number, number[]>();
  for (let t = 0; t + V * 3 <= base.length; t += V * 3) {
    const l = [Infinity, Infinity, Infinity], h = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { l[a] = Math.min(l[a]!, base[t + V * k + a]!); h[a] = Math.max(h[a]!, base[t + V * k + a]!); }
    const i0 = l.map((q) => Math.floor(q / s0)), i1 = h.map((q) => Math.floor(q / s0)), tri = Array.from(base.subarray(t, t + V * 3));
    const one = i0[0] === i1[0] && i0[1] === i1[1] && i0[2] === i1[2];
    for (let i = i0[0]!; i <= i1[0]!; i++) for (let j = i0[1]!; j <= i1[1]!; j++) for (let k = i0[2]!; k <= i1[2]!; k++) {
      const key = cellKey(i, j, k);
      let into = part.get(key);
      if (!into) { into = []; part.set(key, into); }
      if (one) into.push(...tri); // (a triangle wholly in one cube goes in as it is)
      else into.push(...clipToBox(tri, i * s0, j * s0, k * s0, (i + 1) * s0, (j + 1) * s0, (k + 1) * s0));
    }
  }
  const pieces: Piece[] = [];
  for (const [key, t] of part) if (t.length) { const [i, j, k] = unKey(key); pieces.push({ x: i! * s0, y: j! * s0, z: k! * s0, s: s0, t }); }
  return pieces;
}

/** work out a shell's inside now (else it is done on its first hit, which then takes a while) */
export function prepare(shell: Shell) { solidOf(shell); }

/** the inside of a shell, found by flooding the open air around its skin (made once, when it is first hurt) */
function solidOf(shell: Shell): Sol {
  if (shell.sol) return shell.sol;
  if (shell.vol) return (shell.sol = builtOf(shell, shell.vol));
  const b = shell.base, sm = shell.smin, { lo, hi } = shell;
  // up to three tiny cubes across a smallest piece, so cut faces follow thin trunks and stalks closely; bigger
  // things use two or one, to keep the grid under 2.5M cubes (5 MB), or half that for a tree, met in passing by the dozen
  const vol = ((hi[0]! - lo[0]! + 2 * sm) * (hi[1]! - lo[1]! + 2 * sm) * (hi[2]! - lo[2]! + 2 * sm)) / sm ** 3;
  const most = shell.coarse ? 1.2e6 : 2.5e6, sub = vol * 27 <= most ? 3 : vol * 8 <= most ? 2 : 1, g = sm / sub;
  const ox = Math.floor(lo[0]! / sm) * sm - sm, oy = Math.floor(lo[1]! / sm) * sm - sm, oz = Math.floor(lo[2]! / sm) * sm - sm;
  const nx = Math.ceil((hi[0]! - ox) / g) + 3, ny = Math.ceil((hi[1]! - oy) / g) + 3, nz = Math.ceil((hi[2]! - oz) / g) + 3, total = nx * ny * nz;
  const skin = new Uint8Array(total), col = new Uint8Array(total), pal: number[] = [0, 0, 0], ix = new Map<number, number>();
  const colour = (r: number, gg: number, bb: number) => {
    const key = (r << 16) | (gg << 8) | bb;
    let n = ix.get(key);
    if (n === undefined) { n = pal.length / 3 < 256 ? pal.length / 3 : 0; if (n) { pal.push(r, gg, bb); ix.set(key, n); } }
    return n;
  };
  const mark = (x: number, y: number, z: number, t: number) => {
    const i = Math.floor((x - ox) / g), j = Math.floor((y - oy) / g), k = Math.floor((z - oz) / g);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const q = (j * nz + k) * nx + i;
    if (skin[q]) return;
    skin[q] = 1; col[q] = colour(Math.round(b[t + 3]! * 255), Math.round(b[t + 4]! * 255), Math.round(b[t + 5]! * 255));
  };
  for (let t = 0; t + V * 3 <= b.length; t += V * 3) {
    const d = (p: number, q: number) => Math.hypot(b[t + p]! - b[t + q]!, b[t + p + 1]! - b[t + q + 1]!, b[t + p + 2]! - b[t + q + 2]!);
    const n = Math.max(1, Math.min(120, Math.ceil(Math.max(d(V, 0), d(V * 2, V), d(0, V * 2)) / (g * 0.4))));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const p = i / n, q = j / n, at = (a: number) => b[t + a]! + (b[t + V + a]! - b[t + a]!) * p + (b[t + V * 2 + a]! - b[t + a]!) * q;
      mark(at(0), at(1), at(2), t);
    }
  }
  // what the open air reaches is outside; the skin and the hollow it closes in are the stuff of the thing
  // (the grid's outermost layer is always open, so it is marked first and the flood never has to look for the edge)
  const air = new Uint8Array(total), row = nx * nz;
  air.fill(1, 0, row); air.fill(1, total - row);
  for (let y = 1; y < ny - 1; y++) {
    const o = y * row;
    air.fill(1, o, o + nx); air.fill(1, o + row - nx, o + row);
    for (let z = 1; z < nz - 1; z++) air[o + z * nx] = air[o + z * nx + nx - 1] = 1;
  }
  let st = new Int32Array(1 << 16), sp = 0;
  const push = (q: number) => {
    if (skin[q] || air[q]) return;
    air[q] = 1;
    if (sp === st.length) { const bigger = new Int32Array(st.length * 2); bigger.set(st); st = bigger; }
    st[sp++] = q;
  };
  for (let y = 1; y < ny - 1; y++) for (let z = 1; z < nz - 1; z++) { const o = y * row + z * nx; push(o + 1); push(o + nx - 2); }
  for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const o = y * row + x; push(o + nx); push(o + row - 2 * nx); }
  for (let z = 1; z < nz - 1; z++) for (let x = 1; x < nx - 1; x++) { const o = z * nx + x; push(o + row); push(o + total - 2 * row); }
  while (sp) {
    // a whole row at a time: along x both ways, then the four rows beside it
    const q = st[--sp]!;
    let l = q, r = q;
    while (!skin[l - 1] && !air[l - 1]) air[--l] = 1;
    while (!skin[r + 1] && !air[r + 1]) air[++r] = 1;
    for (const d of [-nx, nx, -row, row]) for (let i = l + d, e = r + d, open = false; i <= e; i++) {
      if (skin[i] || air[i]) { open = false; continue; }
      if (!open) { push(i); open = true; }
    }
  }
  const solid = new Uint8Array(total), darker = new Map<number, number>();
  const dim = (c: number) => {
    let d = darker.get(c);
    if (d === undefined) { d = colour(Math.round(pal[c * 3]! * 0.78), Math.round(pal[c * 3 + 1]! * 0.78), Math.round(pal[c * 3 + 2]! * 0.78)); darker.set(c, d); }
    return d;
  };
  // inside: the colour of the nearest skin above it (else below), a little darker. Layer by layer from the top down,
  // each column remembering the last skin it passed; then up again for what has none above
  const last = new Int16Array(row).fill(-1); let bare = false;
  for (let j = ny - 1; j >= 0; j--) for (let c = 0, q = j * row; c < row; c++, q++) {
    if (air[q]) continue;
    solid[q] = 1;
    if (skin[q]) last[c] = col[q]!; else if (last[c]! >= 0) col[q] = dim(last[c]!); else bare = true;
  }
  if (bare) {
    const over = new Uint8Array(row); last.fill(-1);
    for (let j = ny - 1; j >= 0; j--) for (let c = 0, q = j * row; c < row; c++, q++) if (skin[q]) over[c] = 1; else if (solid[q] && !over[c]) solid[q] = 2;
    for (let q = 0, c = 0; q < total; q++, c = c + 1 === row ? 0 : c + 1) if (skin[q]) last[c] = col[q]!; else if (solid[q] === 2) { solid[q] = 1; if (last[c]! >= 0) col[q] = dim(last[c]!); }
  }
  const cnx = Math.ceil(nx / sub), cny = Math.ceil(ny / sub), cnz = Math.ceil(nz / sub), cs = new Uint8Array(cnx * cny * cnz);
  let minj = cny;
  for (let j = 0, q = 0; j < ny; j++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++, q++) if (solid[q]) {
    const cj = (j / sub) | 0;
    cs[(cj * cnz + ((k / sub) | 0)) * cnx + ((i / sub) | 0)] = 1;
    if (cj < minj) minj = cj;
  }
  const at = (i: number, j: number, k: number) => {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 0;
    const q = (j * nz + k) * nx + i, c = col[q]!;
    return solid[q] ? 0x1000000 | (pal[c * 3]! << 16) | (pal[c * 3 + 1]! << 8) | pal[c * 3 + 2]! : 0;
  };
  shell.sol = { sub, g, ox, oy, oz, nx, ny, nz, solid, col, pal, cs, cnx, cny, cnz, cx0: Math.round(ox / sm), cy0: Math.round(oy / sm), cz0: Math.round(oz / sm), minj, at };
  return shell.sol;
}

/**
 * The inside of a built thing, from the solid pieces it is made of (no flood, so a room or a wall cavity stays
 * hollow). Tiny cubes are a third of the smallest piece, and are looked up on demand, so a whole house costs
 * only its list of pieces sorted into smallest-cube buckets. A piece thinner than a tiny cube (drywall, sheet
 * metal) still fills one layer of them.
 */
function builtOf(shell: Shell, vol: Stuff[]): Sol {
  const sm = shell.smin, { lo, hi } = shell, sub = 3, g = sm / sub, e = g * 0.51;
  const ox = Math.floor(lo[0]! / sm) * sm - sm, oy = Math.floor(lo[1]! / sm) * sm - sm, oz = Math.floor(lo[2]! / sm) * sm - sm;
  const cnx = Math.ceil((hi[0]! - ox) / sm) + 2, cny = Math.ceil((hi[1]! - oy) / sm) + 2, cnz = Math.ceil((hi[2]! - oz) / sm) + 2;
  const nx = cnx * sub, ny = cny * sub, nz = cnz * sub, cx0 = Math.round(ox / sm), cy0 = Math.round(oy / sm), cz0 = Math.round(oz / sm);
  // each piece, padded to at least a tiny cube thick, into the buckets its bounds reach
  const pad = vol.map((p) => p.h.map((v) => Math.max(v, e)));
  const bucket = new Map<number, number[]>();
  vol.forEach((p, n) => {
    const h = pad[n]!, l = [0, 0, 0], u = [0, 0, 0];
    for (let ax = 0; ax < 3; ax++) {
      const r = Math.abs(p.a[ax]!) * h[0]! + Math.abs(p.b[ax]!) * h[1]! + Math.abs(p.n[ax]!) * h[2]!;
      l[ax] = Math.floor((p.c[ax]! - r) / sm); u[ax] = Math.floor((p.c[ax]! + r) / sm);
    }
    for (let i = l[0]!; i <= u[0]!; i++) for (let j = l[1]!; j <= u[1]!; j++) for (let k = l[2]!; k <= u[2]!; k++) {
      const key = cellKey(i, j, k);
      let b = bucket.get(key);
      if (!b) bucket.set(key, (b = []));
      b.push(n);
    }
  });
  const pack = (c: number[]) => 0x1000000 | (Math.round(c[0]! * 255) << 16) | (Math.round(c[1]! * 255) << 8) | Math.round(c[2]! * 255);
  const cols = vol.map((p) => pack(p.rgb));
  /** the colour of the stuff at a point, from the pieces of its bucket (0: none) */
  const inB = (b: number[], x: number, y: number, z: number) => {
    for (let m = b.length - 1; m >= 0; m--) {
      const n = b[m]!, p = vol[n]!, h = pad[n]!, dx = x - p.c[0]!, dy = y - p.c[1]!, dz = z - p.c[2]!;
      const s = (dx * p.a[0]! + dy * p.a[1]! + dz * p.a[2]!) / h[0]!, t = (dx * p.b[0]! + dy * p.b[1]! + dz * p.b[2]!) / h[1]!, w = (dx * p.n[0]! + dy * p.n[1]! + dz * p.n[2]!) / h[2]!;
      const inside = p.k === 0 ? Math.abs(s) <= 1 && Math.abs(t) <= 1 && Math.abs(w) <= 1 : p.k === 1 ? s * s + t * t <= 1 && Math.abs(w) <= 1 : s * s + t * t + w * w <= 1;
      if (inside) return cols[n]!;
    }
    return 0;
  };
  const at = (i: number, j: number, k: number) => {
    const x = ox + (i + 0.5) * g, y = oy + (j + 0.5) * g, z = oz + (k + 0.5) * g;
    const b = bucket.get(cellKey(Math.floor(x / sm), Math.floor(y / sm), Math.floor(z / sm)));
    return b ? inB(b, x, y, z) : 0;
  };
  const cs = new Uint8Array(cnx * cny * cnz);
  let minj = cny;
  for (const [key, bk] of bucket) {
    const ci = unKey(key), i = ci[0]! - cx0, j = ci[1]! - cy0, k = ci[2]! - cz0;
    if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) continue;
    // (every tiny cube of a smallest cube is in that cube's bucket: look it up once, test the middle first)
    let any = !!inB(bk, ox + (i * sub + 1.5) * g, oy + (j * sub + 1.5) * g, oz + (k * sub + 1.5) * g);
    for (let a = 0; a < sub && !any; a++) for (let b = 0; b < sub && !any; b++) for (let c = 0; c < sub && !any; c++)
      if (inB(bk, ox + (i * sub + a + 0.5) * g, oy + (j * sub + b + 0.5) * g, oz + (k * sub + c + 0.5) * g)) any = true;
    if (any) { cs[(j * cnz + k) * cnx + i] = 1; minj = Math.min(minj, j); }
  }
  return { sub, g, ox, oy, oz, nx, ny, nz, solid: new Uint8Array(0), col: new Uint8Array(0), pal: [], cs, cnx, cny, cnz, cx0, cy0, cz0, minj, at };
}

/** the flat faces that close the cut: wherever the thing's stuff meets a smallest cube that has been knocked off */
function capsOf(shell: Shell, cut: Set<number>, out: number[], keys: Iterable<number> = cut, only?: (i: number, j: number, k: number) => boolean) {
  const sol = solidOf(shell), sm = shell.smin, g = sol.g, S = sol.sub, dims = [sol.nx, sol.ny, sol.nz], origin = [sol.ox, sol.oy, sol.oz];
  for (const key of keys) {
    const ci = unKey(key);
    for (let axis = 0; axis < 3; axis++) for (const dir of [-1, 1]) {
      const nc = ci.slice(); nc[axis]! += dir;
      if (cut.has(cellKey(nc[0]!, nc[1]!, nc[2]!)) || (only && !only(nc[0]!, nc[1]!, nc[2]!))) continue;
      // the neighbour's layer of tiny cubes next to the cut, and the shared plane
      const layer = dir > 0 ? (ci[axis]! + 1) * S - Math.round(origin[axis]! / g) : ci[axis]! * S - 1 - Math.round(origin[axis]! / g);
      const plane = (dir > 0 ? ci[axis]! + 1 : ci[axis]!) * sm, ta = (axis + 1) % 3, tb = (axis + 2) % 3;
      const base = [0, 0, 0];
      base[ta] = ci[ta]! * S - Math.round(origin[ta]! / g); base[tb] = ci[tb]! * S - Math.round(origin[tb]! / g);
      for (let b = 0; b < S; b++) {
        let a = 0;
        while (a < S) {
          const idx = [0, 0, 0]; idx[axis] = layer; idx[ta] = base[ta]! + a; idx[tb] = base[tb]! + b;
          if (idx.some((v, n) => v < 0 || v >= dims[n]!)) { a++; continue; }
          const m = sol.at(idx[0]!, idx[1]!, idx[2]!);
          if (!m) { a++; continue; }
          const r = (m >> 16) & 255, gg = (m >> 8) & 255, bb = m & 255;
          let a1 = a + 1; // along a run of the same stuff
          while (a1 < S) {
            idx[ta] = base[ta]! + a1;
            if (idx[ta]! >= dims[ta]!) break;
            if (sol.at(idx[0]!, idx[1]!, idx[2]!) !== m) break;
            a1++;
          }
          const u0 = ci[ta]! * sm + (a * sm) / S, u1 = ci[ta]! * sm + (a1 * sm) / S, w0 = ci[tb]! * sm + (b * sm) / S, w1 = w0 + sm / S;
          const corner = (u: number, w: number) => { const c = [0, 0, 0]; c[axis] = plane; c[ta] = u; c[tb] = w; return c; };
          const A = corner(u0, w0), B = corner(u1, w0), C = corner(u1, w1), D = corner(u0, w1);
          for (const p of [A, B, C, A, C, D]) out.push(p[0]!, p[1]!, p[2]!, r / 255, gg / 255, bb / 255, 1);
          a = a1;
        }
      }
    }
  }
}

/**
 * A piece as a solid chunk of the thing: its own bit of the real surface (curves and slants stay as they are),
 * closed by flat sides where it was cut out of the thing's stuff. So a broken-off piece of a round bale is a
 * wedge with a curved back, not a cube.
 */
export function chunkOf(shell: Shell, p: Piece): number[] {
  const sol = solidOf(shell), g = sol.g, dims = [sol.nx, sol.ny, sol.nz], origin = [sol.ox, sol.oy, sol.oz], corner0 = [p.x, p.y, p.z];
  const N = Math.max(1, Math.round(p.s / g)), out = Array.from(p.t);
  for (let i = 6; i < out.length; i += V) out[i] = 1; // (hidden parts of a built thing are part of the chunk too)
  for (let axis = 0; axis < 3; axis++) for (const dir of [-1, 1]) {
    const ta = (axis + 1) % 3, tb = (axis + 2) % 3, plane = corner0[axis]! + (dir > 0 ? p.s : 0);
    const idx = [0, 0, 0], start = corner0.map((v, n) => Math.round((v - origin[n]!) / g));
    idx[axis] = start[axis]! + (dir > 0 ? N - 1 : 0); // the piece's own layer of tiny cubes along this side
    for (let b = 0; b < N; b++) {
      let a = 0;
      while (a < N) {
        idx[ta] = start[ta]! + a; idx[tb] = start[tb]! + b;
        const m = idx.every((v, n) => v >= 0 && v < dims[n]!) ? sol.at(idx[0]!, idx[1]!, idx[2]!) : 0;
        if (!m) { a++; continue; }
        const r = (m >> 16) & 255, gg = (m >> 8) & 255, bb = m & 255;
        let a1 = a + 1;
        while (a1 < N) {
          idx[ta] = start[ta]! + a1;
          if (idx[ta]! >= dims[ta]!) break;
          if (sol.at(idx[0]!, idx[1]!, idx[2]!) !== m) break;
          a1++;
        }
        const u0 = corner0[ta]! + a * g, u1 = corner0[ta]! + a1 * g, w0 = corner0[tb]! + b * g, w1 = w0 + g;
        const c = (u: number, w: number) => { const v = [0, 0, 0]; v[axis] = plane; v[ta] = u; v[tb] = w; return v; };
        const A = c(u0, w0), B = c(u1, w0), C = c(u1, w1), D = c(u0, w1);
        for (const v of [A, B, C, A, C, D]) out.push(v[0]!, v[1]!, v[2]!, r / 255, gg / 255, bb / 255, 1);
        a = a1;
      }
    }
  }
  return out;
}

// ── a breakable thing ──

/**
 * One thing that can be hurt: the pieces it has left and the cut so far. Positions are in its own space;
 * place it with `Place` when drawing.
 */
/**
 * A walk over the smallest cubes just outside one connected part of a thing: `see` gets each one's middle (own
 * space), whether it is under the part, and whether the thing's own stuff was cut out of it. true stops the walk.
 */
export type Faces = (see: (x: number, y: number, z: number, under: boolean, gone: boolean) => boolean) => void;

export class Breakable {
  private left: Piece[] | null = null;
  /** the pieces still there (all of the shell's until it is first cut) */
  get pieces(): Piece[] { return this.left ?? this.shell.pieces; }
  cut = new Set<number>();
  /** the caps of each cut cube, kept between surfaces; cubes whose caps may have changed */
  private caps = new Map<number, Float32Array>();
  private stale = new Set<number>();
  /** big cubes (8x the smallest) at or next to a hole: hidden parts are drawn there */
  private open = new Set<number>();
  private addCut(key: number) {
    if (this.cut.has(key)) return false;
    this.cut.add(key); this.stale.add(key);
    const [i, j, k] = unKey(key);
    if (this.shell.hidden) {
      const I = Math.floor(i! / 8), J = Math.floor(j! / 8), K = Math.floor(k! / 8);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) this.open.add(cellKey(I + a, J + b, K + c));
    }
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) this.stale.add(cellKey(i! + a!, j! + b!, k! + c!));
    return true;
  }
  blows = 0;
  /** after collapse(): the faces (own space) that close the falling part where it was cut off, to fall with it */
  fallCaps: number[] = [];
  constructor(readonly shell: Shell) {}
  get whole() { return this.blows === 0; }

  /** knock out a ball of radius R around (cx, cy, cz) (see blowIn) */
  blow(cx: number, cy: number, cz: number, R: number): Piece[] {
    return this.blowIn([cx - R, cy - R, cz - R], [cx + R, cy + R, cz + R], (x, y, z) => (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= R * R);
  }

  /**
   * Knock out any shape: `inside` says whether a point (own space) is in it, and lo..hi bound it. Big pieces
   * that reach into the bounds are halved down to the smallest size; the smallest ones whose middle is inside
   * are returned (to throw). Every smallest cube with its middle inside joins the cut, whether it had surface
   * or not, so the hole is closed with caps.
   */
  blowIn(lo: number[], hi: number[], inside: (x: number, y: number, z: number) => boolean): Piece[] {
    const sm = this.shell.smin, keep: Piece[] = [], gone: Piece[] = [], todo = this.pieces.slice();
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i]!;
      if (p.x > hi[0]! || p.x + p.s < lo[0]! || p.y > hi[1]! || p.y + p.s < lo[1]! || p.z > hi[2]! || p.z + p.s < lo[2]!) { keep.push(p); continue; }
      if (p.s > sm * 1.01) { for (const c of split(p)) todo.push(c); continue; }
      (inside(p.x + p.s / 2, p.y + p.s / 2, p.z + p.s / 2) ? gone : keep).push(p);
    }
    this.left = keep;
    let any = gone.length > 0;
    for (let i = Math.floor(lo[0]! / sm); i <= Math.floor(hi[0]! / sm); i++)
      for (let j = Math.floor(lo[1]! / sm); j <= Math.floor(hi[1]! / sm); j++)
        for (let k = Math.floor(lo[2]! / sm); k <= Math.floor(hi[2]! / sm); k++)
          if (inside((i + 0.5) * sm, (j + 0.5) * sm, (k + 0.5) * sm) && this.addCut(cellKey(i, j, k))) any = true;
    if (any) this.blows++;
    return gone;
  }

  /**
   * Whatever is no longer joined to the ground (the lowest layer of the thing) through uncut stuff falls: those
   * pieces are taken off and returned, and their cubes join the cut. With `holds`, each connected part is asked
   * about instead, so a part can stand on, or hang from, something else.
   */
  collapse(holds?: (faces: Faces) => boolean): Piece[] {
    const sol = solidOf(this.shell), sm = this.shell.smin, { cs, cnx, cny, cnz, cx0, cy0, cz0 } = sol;
    const cutAt = (i: number, j: number, k: number) => this.cut.has(cellKey(i + cx0, j + cy0, k + cz0));
    const reached = new Uint8Array(cs.length), seen = holds ? new Uint8Array(cs.length) : reached, stack = new Int32Array(cs.length), at3 = (i: number, j: number, k: number) => (j * cnz + k) * cnx + i;
    const part: number[] = [];
    const push = (i: number, j: number, k: number) => {
      if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) return;
      const q = at3(i, j, k);
      if (cs[q] && !seen[q] && !cutAt(i, j, k)) { seen[q] = 1; stack[sp++] = q; if (holds) part.push(q); }
    };
    let sp = 0;
    const spread = () => {
      while (sp) {
        const q = stack[--sp]!, i = q % cnx, k = ((q / cnx) | 0) % cnz, j = (q / (cnx * cnz)) | 0;
        push(i + 1, j, k); push(i - 1, j, k); push(i, j + 1, k); push(i, j - 1, k); push(i, j, k + 1); push(i, j, k - 1);
      }
    };
    if (!holds) {
      for (let k = 0; k < cnz; k++) for (let i = 0; i < cnx; i++) push(i, sol.minj, k);
      spread();
    } else {
      const faces: Faces = (see) => {
        for (const q of part) {
          const i = q % cnx, k = ((q / cnx) | 0) % cnz, j = (q / (cnx * cnz)) | 0;
          for (const [di, dj, dk] of SIDES) {
            const a = i + di, b = j + dj, c = k + dk, there = a >= 0 && b >= 0 && c >= 0 && a < cnx && b < cny && c < cnz && !!cs[at3(a, b, c)], gone = there && cutAt(a, b, c);
            if (there && !gone) continue; // (the part itself)
            if (see((a + cx0 + 0.5) * sm, (b + cy0 + 0.5) * sm, (c + cz0 + 0.5) * sm, dj < 0, gone)) return;
          }
        }
      };
      // (cubes are numbered from the bottom layer up, so each part is met at its foot and its walk starts there)
      for (let q = 0; q < cs.length; q++) {
        if (!cs[q] || seen[q]) continue;
        const i = q % cnx, k = ((q / cnx) | 0) % cnz, j = (q / (cnx * cnz)) | 0;
        part.length = 0; push(i, j, k);
        if (!part.length) continue;
        spread();
        if (holds(faces)) for (const c of part) reached[c] = 1;
      }
    }
    const falling: Piece[] = [], keep: Piece[] = [], todo = this.pieces.slice();
    for (let n0 = 0; n0 < todo.length; n0++) {
      const p = todo[n0]!;
      const i0 = Math.round(p.x / sm) - cx0, j0 = Math.round(p.y / sm) - cy0, k0 = Math.round(p.z / sm) - cz0, n = Math.max(1, Math.round(p.s / sm));
      let held = false, any = false;
      for (let j = j0; j < j0 + n; j++) for (let k = k0; k < k0 + n; k++) for (let i = i0; i < i0 + n; i++) {
        if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) continue;
        const q = at3(i, j, k);
        if (reached[q]) held = true;
        else if (cs[q] && !cutAt(i, j, k)) any = true;
      }
      // (a big piece part held and part not is halved until each half is one or the other)
      if (holds && held && any && n > 1) { for (const c of split(p)) todo.push(c); continue; }
      // (a piece with none of the thing in it, only skin on its edge, goes with what it touches: it stays)
      (!held && any ? falling : keep).push(p);
    }
    this.fallCaps = [];
    if (!falling.length) return falling;
    this.blows++; // (a part of an unhurt thing can fall: it is not whole any more)
    const falls = (i: number, j: number, k: number) => {
      i -= cx0; j -= cy0; k -= cz0;
      if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) return false;
      const q = at3(i, j, k);
      return !!cs[q] && !reached[q];
    };
    capsOf(this.shell, this.cut, this.fallCaps, this.cut, falls);
    for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++) {
      const q = at3(i, j, k);
      if (cs[q] && !reached[q]) this.addCut(cellKey(i + cx0, j + cy0, k + cz0));
    }
    this.left = keep;
    return falling;
  }

  /**
   * What is in the box of half-size r around a point (own space): 0 none of the thing's stuff (as first built),
   * 1 some that is still there, 2 only stuff that has been cut away.
   */
  stuffNear(x: number, y: number, z: number, r: number): 0 | 1 | 2 {
    const sol = solidOf(this.shell), g = sol.g, sm = this.shell.smin;
    const i0 = Math.max(0, Math.floor((x - r - sol.ox) / g)), i1 = Math.min(sol.nx - 1, Math.floor((x + r - sol.ox) / g));
    const j0 = Math.max(0, Math.floor((y - r - sol.oy) / g)), j1 = Math.min(sol.ny - 1, Math.floor((y + r - sol.oy) / g));
    const k0 = Math.max(0, Math.floor((z - r - sol.oz) / g)), k1 = Math.min(sol.nz - 1, Math.floor((z + r - sol.oz) / g));
    let any: 0 | 2 = 0;
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      if (!sol.at(i, j, k)) continue;
      const key = cellKey(Math.floor((sol.ox + (i + 0.5) * g) / sm), Math.floor((sol.oy + (j + 0.5) * g) / sm), Math.floor((sol.oz + (k + 0.5) * g) / sm));
      if (!this.cut.has(key)) return 1;
      any = 2;
    }
    return any;
  }

  /** was there ever any of the thing in the smallest cube around a point (own space), or in one beside it? Much quicker than `stuffNear` */
  nearBy(x: number, y: number, z: number) {
    const { cs, cnx, cny, cnz, cx0, cy0, cz0 } = solidOf(this.shell), sm = this.shell.smin, i = Math.floor(x / sm) - cx0, j = Math.floor(y / sm) - cy0, k = Math.floor(z / sm) - cz0;
    for (let b = Math.max(0, j - 1); b <= Math.min(cny - 1, j + 1); b++) for (let c = Math.max(0, k - 1); c <= Math.min(cnz - 1, k + 1); c++) for (let a = Math.max(0, i - 1); a <= Math.min(cnx - 1, i + 1); a++) if (cs[(b * cnz + c) * cnx + a]) return true;
    return false;
  }

  /** is the smallest cube around a point (own space) still there? */
  holds(x: number, y: number, z: number) {
    const sm = this.shell.smin;
    return !this.cut.has(cellKey(Math.floor(x / sm), Math.floor(y / sm), Math.floor(z / sm)));
  }

  /** the surface to draw, in its own space: the smooth triangles while whole, else the pieces plus the caps */
  surface(): Float32Array {
    if (this.whole) return new Float32Array(this.shell.look);
    // caps: only the cut cubes whose neighbourhood changed are worked out again
    for (const key of this.stale) {
      if (!this.cut.has(key)) { this.caps.delete(key); continue; }
      const c: number[] = [];
      capsOf(this.shell, this.cut, c, [key]);
      this.caps.set(key, new Float32Array(c));
    }
    this.stale.clear();
    const s0 = this.shell.smin * 8, hidden = this.shell.hidden;
    const draw = this.pieces.map((p) => {
      if (!p.f) { p.f = new Float32Array(p.t); if (hidden) for (let i = 6; i < p.f.length; i += V) p.f[i] = 1; }
      if (!hidden || this.open.has(cellKey(Math.floor(p.x / s0 + 1e-6), Math.floor(p.y / s0 + 1e-6), Math.floor(p.z / s0 + 1e-6)))) return p.f;
      if (!p.fl) { const l: number[] = []; for (let t = 0; t + V * 3 <= p.t.length; t += V * 3) if (p.t[t + 6]) for (let k = t; k < t + V * 3; k++) l.push(p.t[k]!); p.fl = new Float32Array(l); }
      return p.fl;
    });
    let n = 0;
    for (const f of draw) n += f.length;
    for (const c of this.caps.values()) n += c.length;
    const out = new Float32Array(n);
    let o = 0;
    for (const f of draw) { out.set(f, o); o += f.length; }
    for (const c of this.caps.values()) { out.set(c, o); o += c.length; }
    return out;
  }

}

/** write a triangle list (own space) into `out`, placed in the world */
export function place(src: ArrayLike<number>, at: Place) {
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1, out = new Float32Array(src.length - (src.length % V));
  for (let i = 0; i + V <= src.length; i += V) {
    const lx = src[i]! * s, lz = src[i + 2]! * s;
    out[i] = at.x + lx * c + lz * sn; out[i + 1] = at.y + src[i + 1]! * s; out[i + 2] = at.z - lx * sn + lz * c;
    out[i + 3] = src[i + 3]!; out[i + 4] = src[i + 4]!; out[i + 5] = src[i + 5]!; out[i + 6] = src[i + 6]!;
  }
  return out;
}
/** a world point into a thing's own space */
export function toLocal(at: Place, x: number, y: number, z: number): [number, number, number] {
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1, dx = x - at.x, dz = z - at.z;
  return [(dx * c - dz * sn) / s, (y - at.y) / s, (dx * sn + dz * c) / s];
}

// ── pieces in flight ──

/** a piece as a solid cube of its size, in the colour that covers most of its surface */
function cubeOf(p: Piece): number[] {
  const area = new Map<string, number>(), t = p.t;
  for (let i = 0; i + V * 3 <= t.length; i += V * 3) {
    const ux = t[i + V]! - t[i]!, uy = t[i + V + 1]! - t[i + 1]!, uz = t[i + V + 2]! - t[i + 2]!, vx = t[i + V * 2]! - t[i]!, vy = t[i + V * 2 + 1]! - t[i + 1]!, vz = t[i + V * 2 + 2]! - t[i + 2]!;
    const a = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), k = `${t[i + 3]},${t[i + 4]},${t[i + 5]}`;
    area.set(k, (area.get(k) ?? 0) + a);
  }
  let best = "1,1,1", most = -1;
  for (const [k, a] of area) if (a > most) { most = a; best = k; }
  const [r, g, b] = best.split(",").map(Number) as [number, number, number];
  const e = p.s * 0.02, x0 = p.x + e, y0 = p.y + e, z0 = p.z + e, x1 = p.x + p.s - e, y1 = p.y + p.s - e, z1 = p.z + p.s - e, out: number[] = [];
  const q = (a: number[], b2: number[], c: number[], d: number[]) => { for (const v of [a, b2, c, a, c, d]) out.push(v[0]!, v[1]!, v[2]!, r, g, b, 1); };
  q([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  q([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
  q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); q([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]);
  return out;
}

type Bit = {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  ay: number; ax: number; az: number; wy: number; wx: number; wz: number;
  /** the surface, around its own middle, and how far it reaches from there */
  t: Float32Array; r: number; age: number; life: number; still: boolean;
  /** how many times it has split */
  gen: number;
  /** a lump that falls whole: the parts (in its own frame, like t) it breaks into when it hits the ground */
  parts?: Float32Array[];
  /** a stalk that topples: half its length (it lies along its own y), and the foot it turns on once down */
  stick?: number; px?: number; pz?: number;
  /** what it is and how much of it, for a game to read (pieces it splits into keep the name and share the amount) */
  src?: string; amt?: number;
};
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

/** turn a vector by a flying piece's turn (roll, pitch, then yaw) */
function turn(b: { ay: number; ax: number; az: number }, x: number, y: number, z: number, out: number[]) {
  const cy = Math.cos(b.ay), sy = Math.sin(b.ay), cx = Math.cos(b.ax), sx = Math.sin(b.ax), cz = Math.cos(b.az), sz = Math.sin(b.az);
  let t = x * cz - y * sz; y = x * sz + y * cz; x = t;
  t = y * cx - z * sx; z = y * sx + z * cx; y = t;
  t = x * cy + z * sy; z = -x * sy + z * cy; x = t;
  out[0] = x; out[1] = y; out[2] = z;
}

/**
 * A lump too big to fly (a storey of a house) keeps its largest triangles, up to `most`: first without the faces
 * nobody saw while it was whole, then without the small ones. Else the next thing to drop would push all of it out.
 */
function thin(groups: Map<number, number[]>, most: number) {
  let tris = 0;
  for (const g of groups.values()) tris += g.length / V / 3;
  if (tris <= most) return;
  const size = (g: number[], t: number) => {
    if (!g[t + 6]) return 0;
    const ux = g[t + V]! - g[t]!, uy = g[t + V + 1]! - g[t + 1]!, uz = g[t + V + 2]! - g[t + 2]!, vx = g[t + V * 2]! - g[t]!, vy = g[t + V * 2 + 1]! - g[t + 1]!, vz = g[t + V * 2 + 2]! - g[t + 2]!;
    return (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2;
  };
  const all = new Float64Array(tris);
  let n = 0;
  for (const g of groups.values()) for (let t = 0; t + V * 3 <= g.length; t += V * 3) all[n++] = size(g, t);
  all.sort();
  const least = all[n - most]!;
  let room = most;
  for (const [key, g] of groups) {
    const keep: number[] = [];
    for (let t = 0; t + V * 3 <= g.length && room > 0; t += V * 3) { const a = size(g, t); if (a > 0 && a >= least) { for (let k = t; k < t + V * 3; k++) keep.push(g[k]!); room--; } }
    if (keep.length) groups.set(key, keep); else groups.delete(key);
  }
}

/**
 * Flying chunks of smooth surface. They bounce, settle and fade; one that lands hard splits in two across
 * its long side (up to three times). `ground(x, z)` is the floor; below `waterY` they sink and go.
 */
export class Chunks {
  bits: Bit[] = [];
  tris = 0;
  constructor(public ground: (x: number, z: number) => number = () => 0, public waterY = -Infinity, public maxBits = 1500, public maxTris = 60000, public gravity = 11) {}

  /**
   * Throw pieces (own space) from where a thing stands; `want` caps how many go (the ones that do grow to match).
   * `cubes` throws each as a solid cube of its own size in its main colour (it breaks like voxels). A shell
   * there throws each as a solid chunk shaped like the thing (its real surface, closed by flat cut sides; see
   * `chunkOf`). Otherwise each goes as just the bit of smooth surface it holds.
   */
  throwPieces(pieces: Piece[], at: Place, want = 40, speed = 1, life?: number, cubes: boolean | Shell = false) {
    if (!pieces.length) return;
    const keep = Math.min(1, want / pieces.length), grow = Math.min(1.7, Math.cbrt(1 / keep));
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1;
    for (const p0 of pieces) {
      if (Math.random() > keep || !p0.t.length) continue;
      const p = cubes === true ? { ...p0, t: cubeOf(p0) } : cubes ? { ...p0, t: chunkOf(cubes, p0) } : p0;
      const w = new Float32Array(p.t.length), n = p.t.length / V;
      let mx = 0, my = 0, mz = 0;
      for (let i = 0; i < p.t.length; i += V) {
        const lx = p.t[i]! * s, lz = p.t[i + 2]! * s;
        w[i] = at.x + lx * c + lz * sn; w[i + 1] = at.y + p.t[i + 1]! * s; w[i + 2] = at.z - lx * sn + lz * c;
        w[i + 3] = p.t[i + 3]!; w[i + 4] = p.t[i + 4]!; w[i + 5] = p.t[i + 5]!; w[i + 6] = p.t[i + 6]!;
        mx += w[i]!; my += w[i + 1]!; mz += w[i + 2]!;
      }
      mx /= n; my /= n; mz /= n;
      let r = 0;
      for (let i = 0; i < w.length; i += V) {
        w[i] = (w[i]! - mx) * grow; w[i + 1] = (w[i + 1]! - my) * grow; w[i + 2] = (w[i + 2]! - mz) * grow;
        r = Math.max(r, Math.abs(w[i]!), Math.abs(w[i + 1]!), Math.abs(w[i + 2]!));
      }
      this.fling(w, mx, my, mz, at.x, at.z, r, speed * rnd(0.7, 1.3), life);
    }
  }

  /**
   * Let pieces (own space) fall as ONE lump that breaks apart where it hits the ground: into clusters about
   * `cluster` across, which can split again if they land hard. `extra` is more surface (own space) to carry, and `solidOf` makes each piece a solid chunk of that shell (`chunkOf`),
   * such as the faces that close the cut. `spin` tips it as it falls.
   */
  drop(pieces: Piece[], at: Place, cluster: number, spin = 0.8, extra: ArrayLike<number> = [], solidOf?: Shell, life = rnd(4, 5.5)) {
    if (!pieces.length && !extra.length) return;
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale ?? 1, groups = new Map<number, number[]>();
    const add = (src: ArrayLike<number>, from: number, to: number, key: number) => {
      let g = groups.get(key);
      if (!g) { g = []; groups.set(key, g); }
      for (let i = from; i < to; i += V) {
        const lx = src[i]! * s, lz = src[i + 2]! * s;
        g.push(at.x + lx * c + lz * sn, at.y + src[i + 1]! * s, at.z - lx * sn + lz * c, src[i + 3]!, src[i + 4]!, src[i + 5]!, src[i + 6]!);
      }
    };
    const keyAt = (x: number, y: number, z: number) => cellKey(Math.floor(x / cluster), Math.floor(y / cluster), Math.floor(z / cluster));
    // with `solidOf`, each piece goes as a solid chunk of the thing (its surface plus flat sides where it was cut)
    for (const p of pieces) { const t = solidOf ? chunkOf(solidOf, p) : p.t; add(t, 0, t.length, keyAt(p.x + p.s / 2, p.y + p.s / 2, p.z + p.s / 2)); }
    for (let i = 0; i + V * 3 <= extra.length; i += V * 3)
      add(extra, i, i + V * 3, keyAt((extra[i]! + extra[i + V]! + extra[i + V * 2]!) / 3, (extra[i + 1]! + extra[i + V + 1]! + extra[i + V * 2 + 1]!) / 3, (extra[i + 2]! + extra[i + V + 2]! + extra[i + V * 2 + 2]!) / 3));
    thin(groups, Math.floor(this.maxTris * 0.3));
    let n = 0, mx = 0, my = 0, mz = 0;
    for (const g of groups.values()) for (let i = 0; i < g.length; i += V) { mx += g[i]!; my += g[i + 1]!; mz += g[i + 2]!; n++; }
    if (!n) return;
    mx /= n; my /= n; mz /= n;
    const parts: Float32Array[] = [], t = new Float32Array(n * V);
    let o = 0, r = 0;
    for (const g of groups.values()) {
      const f = new Float32Array(g);
      for (let i = 0; i < f.length; i += V) {
        f[i] = f[i]! - mx; f[i + 1] = f[i + 1]! - my; f[i + 2] = f[i + 2]! - mz;
        r = Math.max(r, Math.abs(f[i]!), Math.abs(f[i + 1]!), Math.abs(f[i + 2]!));
      }
      parts.push(f); t.set(f, o); o += f.length;
    }
    this.makeRoom(n / 3);
    this.tris += n / 3;
    this.bits.push({ x: mx, y: my, z: mz, t, r, vx: rnd(-0.2, 0.2), vz: rnd(-0.2, 0.2), vy: 0, ay: 0, ax: 0, az: 0,
      wy: rnd(-0.3, 0.3) * spin, wx: rnd(-1, 1) * spin, wz: rnd(-1, 1) * spin, age: 0, life, still: false, gen: 0, parts: parts.length > 1 ? parts : undefined });
  }

  /**
   * A cut stalk (triangles in world space, 7 floats a vertex, standing from `bottom` to `top`) topples: it drops
   * until its foot meets the ground, then turns over on its foot, faster as it goes, and lies down.
   * It stays lying for `life` seconds.
   */
  topple(t: Float32Array, bottom: number[], top: number[], life = rnd(14, 20), push = 1) {
    const dx = top[0]! - bottom[0]!, dy = top[1]! - bottom[1]!, dz = top[2]! - bottom[2]!, L = Math.hypot(dx, dy, dz);
    if (L < 1e-4 || !t.length) return;
    const mx = (top[0]! + bottom[0]!) / 2, my = (top[1]! + bottom[1]!) / 2, mz = (top[2]! + bottom[2]!) / 2;
    // its own frame: the stalk's line becomes +y (turn = roll az about z, then pitch ax about x, then yaw ay)
    const yaw = Math.atan2(dx, dz), lean = Math.acos(Math.max(-1, Math.min(1, dy / L)));
    const cy = Math.cos(-yaw), sy = Math.sin(-yaw), cx = Math.cos(-lean), sx = Math.sin(-lean), f = new Float32Array(t.length);
    for (let i = 0; i < t.length; i += V) {
      let x = t[i]! - mx, y = t[i + 1]! - my, z = t[i + 2]! - mz, q = x * cy + z * sy; // undo the yaw
      z = -x * sy + z * cy; x = q;
      q = y * cx - z * sx; z = y * sx + z * cx; y = q; // undo the lean
      f[i] = x; f[i + 1] = y; f[i + 2] = z; f[i + 3] = t[i + 3]!; f[i + 4] = t[i + 4]!; f[i + 5] = t[i + 5]!; f[i + 6] = t[i + 6]!;
    }
    // it goes over the way it leans, or a random way if it stands straight
    const way = lean > 0.03 ? yaw : rnd(0, Math.PI * 2);
    this.makeRoom(t.length / V / 3);
    this.tris += t.length / V / 3;
    this.bits.push({ x: mx, y: my, z: mz, t: f, r: L / 2, vx: 0, vy: 0, vz: 0, ay: way, ax: Math.max(lean, 0.04), az: 0, wy: 0, wx: rnd(0.4, 1.2) * push, wz: 0,
      age: 0, life, still: false, gen: 3, stick: L / 2 });
  }

  /** toss a ready-made piece (triangles round its own middle) from `p` at speed `v`, turning at up to `spin`: it bounces and lies, and never splits */
  toss(t: Float32Array, p: readonly number[], v: readonly number[], spin: number, life: number, src?: string, amt?: number) {
    let r = 0; for (let i = 0; i < t.length; i += V) r = Math.max(r, Math.abs(t[i + 1]!), Math.min(0.3, Math.abs(t[i]!)));
    this.makeRoom(t.length / V / 3); this.tris += t.length / V / 3;
    this.bits.push({ x: p[0]!, y: p[1]!, z: p[2]!, vx: v[0]!, vy: v[1]!, vz: v[2]!, t, r, ay: rnd(0, 6.3), ax: 0, az: 0, wy: rnd(-spin, spin), wx: rnd(-spin, spin) * 0.3, wz: rnd(-spin, spin) * 0.3, age: 0, life, still: false, gen: 3, src, amt });
  }

  /** a toppling stalk, one step: see topple */
  private stepStick(b: Bit, dt: number, ground: number) {
    const h = b.stick!, sa = Math.sin(b.ay), ca = Math.cos(b.ay);
    if (b.px === undefined) { // falling until the foot is down
      b.vy -= this.gravity * dt; b.y += b.vy * dt; b.ax += b.wx * dt;
      const foot = b.y - h * Math.cos(b.ax);
      if (foot > ground) return;
      b.px = b.x - h * Math.sin(b.ax) * sa; b.pz = b.z - h * Math.sin(b.ax) * ca; b.vy = 0;
    }
    // turning over on the foot like a falling rod: angular speed grows with sin of the angle
    b.wx += ((3 * this.gravity) / (4 * h)) * Math.sin(b.ax) * dt;
    b.ax += b.wx * dt;
    const flat = Math.PI / 2 - Math.min(0.2, 0.02 / h); // a little short of flat: its thickness
    if (b.ax >= flat) { b.ax = flat; b.still = true; b.wx = 0; }
    b.x = b.px + h * Math.sin(b.ax) * sa; b.z = b.pz! + h * Math.sin(b.ax) * ca;
    b.y = ground + h * Math.cos(b.ax) + 0.01;
  }

  /** the lowest point of a bit as it is turned now (sampled, for big lumps) */
  private lowest(b: Bit) {
    const t = b.t, n = t.length / V, step = Math.max(1, Math.floor(n / 400)) * V, o = [0, 0, 0];
    let lo = Infinity;
    for (let i = 0; i < t.length; i += step) { turn(b, t[i]!, t[i + 1]!, t[i + 2]!, o); lo = Math.min(lo, o[1]!); }
    return lo;
  }

  /** a lump hits the ground: it becomes its parts, each going on from where it is, a little apart */
  private shatter(b: Bit, out: Bit[]) {
    const o = [0, 0, 0], q = [0, 0, 0];
    for (const p of b.parts!) {
      let cx = 0, cy = 0, cz = 0, r = 0;
      const n = p.length / V, w = new Float32Array(p.length);
      for (let i = 0; i < p.length; i += V) {
        turn(b, p[i]!, p[i + 1]!, p[i + 2]!, o);
        w[i] = o[0]!; w[i + 1] = o[1]!; w[i + 2] = o[2]!; w[i + 3] = p[i + 3]!; w[i + 4] = p[i + 4]!; w[i + 5] = p[i + 5]!; w[i + 6] = p[i + 6]!;
        cx += o[0]!; cy += o[1]!; cz += o[2]!;
      }
      cx /= n; cy /= n; cz /= n;
      for (let i = 0; i < w.length; i += V) { w[i] = w[i]! - cx; w[i + 1] = w[i + 1]! - cy; w[i + 2] = w[i + 2]! - cz; r = Math.max(r, Math.abs(w[i]!), Math.abs(w[i + 1]!), Math.abs(w[i + 2]!)); }
      // (already turned, so it starts unturned)
      q[0] = cx; q[1] = cy; q[2] = cz;
      const out2 = Math.hypot(cx, cz) || 1, push = rnd(0.4, 1.4);
      out.push({ x: b.x + cx, y: b.y + cy, z: b.z + cz, t: w, r, vx: b.vx * 0.3 + (cx / out2) * push, vz: b.vz * 0.3 + (cz / out2) * push, vy: rnd(0.8, 2.2),
        ay: 0, ax: 0, az: 0, wy: rnd(-4, 4), wx: rnd(-4, 4), wz: rnd(-4, 4), age: 0, life: rnd(3, 4.5), still: false, gen: 1, src: b.src, amt: b.amt === undefined ? undefined : b.amt / b.parts!.length });
    }
  }

  private makeRoom(tris: number) {
    if (this.tris + tris > this.maxTris || this.bits.length >= this.maxBits) {
      // the ones with the least time left give way
      this.bits.sort((a, b) => a.life - a.age - (b.life - b.age));
      while (this.bits.length && (this.tris + tris > this.maxTris || this.bits.length >= this.maxBits)) this.tris -= this.bits.shift()!.t.length / V / 3;
    }
  }

  private fling(t: Float32Array, x: number, y: number, z: number, fromX: number, fromZ: number, r: number, speed: number, life?: number) {
    const tris = t.length / V / 3;
    if (this.tris + tris > this.maxTris || this.bits.length >= this.maxBits) {
      // the ones with the least time left give way
      this.bits.sort((a, b) => a.life - a.age - (b.life - b.age));
      for (let i = 0; i < 120 && this.bits.length; i++) this.tris -= this.bits.shift()!.t.length / V / 3;
    }
    let dx = x - fromX, dz = z - fromZ;
    const d = Math.hypot(dx, dz) || 1, out = rnd(0.6, 2.4) * speed;
    dx /= d; dz /= d;
    this.tris += tris;
    this.bits.push({ x, y, z, t, r, vx: dx * out + rnd(-0.8, 0.8) * speed, vz: dz * out + rnd(-0.8, 0.8) * speed, vy: rnd(1.4, 4.2) * speed,
      ay: rnd(0, 6.3), ax: rnd(0, 6.3), az: rnd(0, 6.3), wy: rnd(-7, 7), wx: rnd(-7, 7), wz: rnd(-7, 7), age: 0, life: life ?? rnd(3.2, 5.2), still: false, gen: 0 });
  }

  /** split a chunk in two across its long side */
  private breakBit(b: Bit, out: Bit[]) {
    const t = b.t, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i += V) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, t[i + a]!); hi[a] = Math.max(hi[a]!, t[i + a]!); }
    let axis = 0;
    for (let a = 1; a < 3; a++) if (hi[a]! - lo[a]! > hi[axis]! - lo[axis]!) axis = a;
    const mid = (lo[axis]! + hi[axis]!) / 2, halves = [clipToHalf(t, axis, mid, true), clipToHalf(t, axis, mid, false)];
    if (halves[0]!.length < V * 3 || halves[1]!.length < V * 3) return false;
    const off = [0, 0, 0];
    halves.forEach((h, i) => {
      let mx = 0, my = 0, mz = 0, r = 0;
      const n = h.length / V, w = new Float32Array(h.length);
      for (let k = 0; k < h.length; k += V) { mx += h[k]!; my += h[k + 1]!; mz += h[k + 2]!; }
      mx /= n; my /= n; mz /= n;
      for (let k = 0; k < h.length; k += V) {
        w[k] = h[k]! - mx; w[k + 1] = h[k + 1]! - my; w[k + 2] = h[k + 2]! - mz; w[k + 3] = h[k + 3]!; w[k + 4] = h[k + 4]!; w[k + 5] = h[k + 5]!; w[k + 6] = h[k + 6]!;
        r = Math.max(r, Math.abs(w[k]!), Math.abs(w[k + 1]!), Math.abs(w[k + 2]!));
      }
      turn(b, mx, my, mz, off);
      this.tris += h.length / V / 3;
      out.push({ ...b, t: w, r, x: b.x + off[0]!, y: b.y + off[1]!, z: b.z + off[2]!, vx: b.vx + (i ? 1 : -1) * rnd(0.3, 1.2), vz: b.vz + (i ? -1 : 1) * rnd(0.3, 1.2),
        vy: Math.abs(b.vy) * 0.5, wy: rnd(-8, 8), wx: rnd(-8, 8), gen: b.gen + 1, amt: b.amt === undefined ? undefined : b.amt / 2 });
    });
    return true;
  }

  step(dt: number) {
    if (dt <= 0) return;
    const next: Bit[] = [];
    for (const b of this.bits) {
      b.age += dt;
      if (b.age >= b.life) { this.tris -= b.t.length / V / 3; continue; }
      if (b.stick && !b.still) { this.stepStick(b, dt, this.ground(b.x, b.z)); next.push(b); continue; }
      if (!b.still) {
        b.vy -= this.gravity * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.ay += b.wy * dt; b.ax += b.wx * dt; b.az += b.wz * dt;
        let ground = this.ground(b.x, b.z);
        const wet = ground < this.waterY;
        if (wet) ground = this.waterY - 0.04;
        if (b.parts) { // a lump: it breaks up where its lowest point meets the ground
          if (b.y + this.lowest(b) <= ground) { this.shatter(b, next); continue; }
          next.push(b); continue;
        }
        const low = ground + b.r * 0.6;
        if (b.y < low) {
          b.y = low;
          if (wet) { b.vx *= 0.2; b.vz *= 0.2; b.vy = -0.4; b.life = Math.min(b.life, b.age + 0.5); }
          else if (Math.abs(b.vy) < 1.2) { b.still = true; b.vx = b.vy = b.vz = 0; b.wy = b.wx = b.wz = 0; }
          else {
            if (Math.abs(b.vy) > 2.2 && b.r > 0.05 && b.gen < 3 && b.t.length / V >= 6 && this.tris < this.maxTris - 600) {
              const halves: Bit[] = [];
              if (this.breakBit(b, halves)) {
                this.tris -= b.t.length / V / 3;
                for (const h of halves) { h.vy = -h.vy; next.push(h); }
                continue;
              }
            }
            b.vy = -b.vy * 0.4; b.vx *= 0.65; b.vz *= 0.65; b.wy *= 0.6; b.wx *= 0.6; b.wz *= 0.6;
          }
        }
      }
      next.push(b);
    }
    this.bits = next;
  }

  /** every chunk in flight, placed and turned, shrinking as it fades (7 floats a vertex) */
  mesh(): Float32Array {
    let n = 0;
    for (const b of this.bits) n += b.t.length;
    const d = new Float32Array(n), o = [0, 0, 0];
    let j = 0;
    for (const b of this.bits) {
      const left = b.life - b.age, k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      for (let i = 0; i < b.t.length; i += V) {
        turn(b, b.t[i]! * k, b.t[i + 1]! * k, b.t[i + 2]! * k, o);
        d[j] = b.x + o[0]!; d[j + 1] = b.y + o[1]!; d[j + 2] = b.z + o[2]!; d[j + 3] = b.t[i + 3]!; d[j + 4] = b.t[i + 4]!; d[j + 5] = b.t[i + 5]!; d[j + 6] = b.t[i + 6]!;
        j += V;
      }
    }
    return d;
  }
}
