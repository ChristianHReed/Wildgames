/**
 * Detail by distance. Every RING metres (25 ft) out from the player, a chunk is drawn with voxels GROW times
 * (25%) bigger than the ring inside it, compounding: ring 0 is the world itself at full detail (the grid voxels
 * and the smooth things, which break where you hit them), ring 1 is cubes of 1.25 u, ring 2 of 1.56 u, ring 4 of
 * 2.44 u, and so on. Only the drawing changes: walking, aiming, breaking and water all keep using the fine grid,
 * so a chunk that is hit far away is cut at full detail and then drawn coarse again.
 *
 * A coarse chunk is the chunk turned back into voxels at the coarser size. Its grid voxels (ground, placed and
 * broken blocks) are sampled from the fine cells. Its smooth things are sampled from the triangles they show now,
 * two ways: fine stuff made of many small triangles (wheat, grass, flowers, vines, straw) becomes voxels of the
 * coarse grid, merged with `faces` like any other model; bigger shapes (trunks, crowns, the house, the truck)
 * keep their triangles, with every corner snapped into the coarse cell it is in and the triangles that shrink to
 * nothing dropped (vertex clustering on the same grid). Voxelizing a spruce would cost 30 times its triangles;
 * snapping it never adds any. Every coarse grid is aligned to the same world origin, so neighbouring chunks of
 * one ring line up cell for cell.
 */
import { fromCells, faces, encode, Out, shapeAt, shapeCodes, shapeFaces, CUBE_CODE, type Box, type Placement, type ShapeRules } from "../voxelcore";
import { place } from "../shellcore";

/** 25 ft in metres: the width of one detail ring */
export const RING = 7.62;
/** how much bigger the voxels get with each ring out */
export const GROW = 1.25;
/** voxel size of ring L on a world grid of u */
/**
 * Things whose triangles are bigger than this on average (m², a quarter of a ring-1 cell's face) keep their
 * triangles, snapped; finer stuff becomes voxels. Fixed, so a spruce stays a spruce shape however far it is.
 */
const SNAP_AREA = 0.004;
/** things of this many triangles or fewer (a fence segment) are drawn as they are at every ring */
const KEEP = 400;
/** how much of a coarse cell's face the fine stuff in it must cover (as a fraction of one face) for it to stay */
/** the sheet's mark: smooth, still (world.ts) */
const SHEET = 41;
const THIN = Number((globalThis as { __THIN?: number }).__THIN ?? 0.15);
export const cellOf = (u: number, L: number) => u * GROW ** L;

/**
 * The ring for a distance, held where it was while the distance stays within `slack` metres of the edge, so
 * standing on a ring's edge doesn't flip a chunk back and forth.
 */
export function ringFor(d: number, was: number, slack = 1) {
  const lo = Math.max(0, Math.floor((d - slack) / RING)), hi = Math.max(0, Math.floor((d + slack) / RING));
  return was >= lo && was <= hi ? was : Math.max(0, Math.floor(d / RING));
}

export type CoarseIn = {
  /** fine grid: cell size, chunk cells across, the chunk's boxes, its height in cells and its corner in metres */
  u: number; CN: number; boxes: Box[]; ny: number; x0: number; y0: number; z0: number;
  /** what the chunk draws reaches out to here (smooth things stand over its edges) */
  box: number[];
  /** the chunk's smooth things as they are now: world-space triangle lists, 7 floats a vertex, and the mean
   * area of their triangles (what decides voxels or snapped triangles) */
  things: { f: ArrayLike<number>; at?: Placement; area: number; lines?: Float32Array; giant?: boolean }[];
  /** the world x/z origin every coarse grid is aligned to (y is aligned to 0, the yard's level) */
  gx: number; gz: number;
  /** ground height, to hide the coarse chunk's sides where they are under a neighbour's ground */
  heightAt: (x: number, z: number) => number;
  steps: number;
  /** draw the ground with slopes (voxelcore shapeAt) */
  slopes?: boolean;
  /** the near ground is smoothed (voxelcore smoothGround): corners near the ground go onto the scene's ground itself, not its cell tops */
  smooth?: boolean;
  /** colour keys that sway in the wind: a plant's cells of these colours carry SWAYS until `mark` reads it */
  sways: Map<number, number>;
  /** whether a smooth thing's colour sways (by its exact colour) */
  swaysExact: (r: number, g: number, b: number) => boolean;
  /** marks the swaying vertices of a coarse voxel mesh, those whose colour carries SWAYS (see world.ts markSway) */
  mark: (f: Float32Array) => void;
  /** marks a smooth thing's triangles placed in the world here the way the world marks its own (wind, smooth) */
  markSmooth: (f: Float32Array) => void;
  /** the chunk's ground is as the scene made it: draw it as one sheet of triangles in this colour, not as cells */
  sheet?: (x: number, z: number) => readonly number[];
};

/**
 * Added to the colour key of a coarse cell that belongs to a swaying plant: the top bit of its blue, which no colour
 * uses. The ground is often the very green of some leaf, so the colour alone cannot say what a cell is.
 */
export const SWAYS = 32;

/** floats a stalk takes in `stalkLines` */
export const LINE = 14;
/**
 * A crop's stalks as lines, for sampling a whole field quickly: per stalk its base and top (own space), the colour
 * of its stem and of its head, its triangles' area, and how far down from the top the head reaches (0..1).
 * `tris` is the part's triangle list (6 floats a vertex), `stalks` its stalks' ranges in it.
 */
export function stalkLines(tris: ArrayLike<number>, stalks: { from: number; to: number; base: readonly number[]; top: readonly number[] }[]) {
  const out = new Float32Array(stalks.length * LINE);
  stalks.forEach((st, n) => {
    const o = n * LINE, last = st.to - 18;
    let area = 0, headLow = st.top[1]!;
    for (let v = st.from; v + 18 <= st.to; v += 18) {
      const ux = tris[v + 6]! - tris[v]!, uy = tris[v + 7]! - tris[v + 1]!, uz = tris[v + 8]! - tris[v + 2]!, wx = tris[v + 12]! - tris[v]!, wy = tris[v + 13]! - tris[v + 1]!, wz = tris[v + 14]! - tris[v + 2]!;
      area += 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
      if (tris[v + 3] === tris[last + 3] && tris[v + 4] === tris[last + 4] && tris[v + 5] === tris[last + 5]) headLow = Math.min(headLow, tris[v + 1]!, tris[v + 7]!, tris[v + 13]!);
    }
    out.set([st.base[0]!, st.base[1]!, st.base[2]!, st.top[0]!, st.top[1]!, st.top[2]!, tris[st.from + 3]!, tris[st.from + 4]!, tris[st.from + 5]!, tris[last + 3]!, tris[last + 4]!, tris[last + 5]!, area,
      Math.min(1, Math.max(0, (st.top[1]! - headLow) / Math.max(1e-6, st.top[1]! - st.base[1]!)))], o);
  });
  return out;
}

/** the mean area of a triangle list's triangles (7 floats a vertex) */
export function meanArea(f: Float32Array) {
  let a = 0, n = 0;
  for (let v = 0; v + 21 <= f.length; v += 21, n++) {
    const ux = f[v + 7]! - f[v]!, uy = f[v + 8]! - f[v + 1]!, uz = f[v + 9]! - f[v + 2]!, wx = f[v + 14]! - f[v]!, wy = f[v + 15]! - f[v + 1]!, wz = f[v + 16]! - f[v + 2]!;
    a += 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx);
  }
  return n ? a / n : 0;
}

/**
 * The chunk drawn at ring L, voxels of cellOf(u, L): a mesh ready to draw (7 floats a vertex). The first `vox`
 * vertices are voxels, wound outward so back faces can be culled; the rest are snapped smooth triangles, drawn
 * two-sided. Alpha carries 100·L on top of its usual meaning, so the shader shades each coarse cell as one.
 */
export function coarseMesh(c: CoarseIn, L: number): { f: Float32Array; vox: number } {
  const s = cellOf(c.u, L), { u, CN, ny } = c;
  // the coarse cells: the chunk's footprint, and wherever its things reach
  const I0 = Math.floor((Math.min(c.x0, c.box[0]!) - c.gx) / s), I1 = Math.floor((Math.max(c.x0 + CN * u, c.box[3]!) - c.gx) / s) + 1;
  const K0 = Math.floor((Math.min(c.z0, c.box[2]!) - c.gz) / s), K1 = Math.floor((Math.max(c.z0 + CN * u, c.box[5]!) - c.gz) / s) + 1;
  const J0 = Math.floor(Math.min(c.y0, c.box[1]!) / s), J1 = Math.floor(Math.max(c.y0 + ny * u, c.box[4]!) / s) + 1;
  const nx = I1 - I0, nyc = J1 - J0, nz = K1 - K0, ox = c.gx + I0 * s, oy = J0 * s, oz = c.gz + K0 * s;
  const col = new Int32Array(nx * nyc * nz);
  const swaying = (key: number) => (c.sways.has(key) ? key + SWAYS : key);
  const at = (x: number, y: number, z: number) => {
    const i = Math.floor((x - ox) / s), j = Math.floor((y - oy) / s), k = Math.floor((z - oz) / s);
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= nyc || k >= nz ? -1 : (j * nz + k) * nx + i;
  };

  // 1. grid voxels: a coarse cell is solid when the middle of any fine solid cell is in it, coloured by the
  //    highest of those (so the ground's top keeps its colour). Boxes are walked cell by cell, low to high.
  // (coarse cells are bigger than fine ones, so every coarse cell between the first and the last fine middle of
  // a box holds one of them: a box fills a whole range of coarse cells at once)
  const sorted = c.boxes.slice().sort((a, b) => a.y0 - b.y0);
  const span = (o: number, c0: number, v0: number, v1: number) => [Math.floor((c0 + (v0 + 0.5) * u - o) / s), Math.floor((c0 + (v1 - 0.5) * u - o) / s)];
  for (const b of sorted) {
    const [i0, i1] = span(ox, c.x0, b.x0, b.x1), [j0, j1] = span(oy, c.y0, b.y0, b.y1), [k0, k1] = span(oz, c.z0, b.z0, b.z1);
    for (let j = Math.max(0, j0!); j <= Math.min(nyc - 1, j1!); j++) for (let k = Math.max(0, k0!); k <= Math.min(nz - 1, k1!); k++) {
      const row = (j * nz + k) * nx;
      col.fill(b.c, row + Math.max(0, i0!), row + Math.min(nx - 1, i1!) + 1);
    }
  }

  // 2. smooth things: every coarse cell their surface passes through, by majority colour; the ground keeps its own
  const votes = new Uint8Array(col.length), mine = new Uint8Array(col.length), cover = new Float32Array(col.length), snapped: Float32Array[] = [];
  for (const th of c.things) {
    const placed = () => { const f = place(th.f, th.at!); c.markSmooth(f); return f; };
    if (th.giant || th.f.length <= KEEP * 21) { snapped.push(th.at ? placed() : Float32Array.from(th.f)); continue; } // (a fence: kept as it is; and a giant, for which there is no grid)
    if (th.area > SNAP_AREA) { snapped.push(snap(th.at ? placed() : (th.f as Float32Array), s, c.gx, c.gz)); continue; }
    const big: number[] = []; // the big triangles of a fine thing (a melon among its leaves) are snapped, not voxelized
    if (th.lines && th.at) { // an untouched crop: each stalk sampled along its line, stem colour below, head on top
      const L2 = th.lines, pl = th.at, ca = Math.cos(pl.yaw), sa = Math.sin(pl.yaw), sc = pl.scale ?? 1;
      for (let o = 0; o + LINE <= L2.length; o += LINE) {
        const bx = pl.x + (L2[o]! * ca + L2[o + 2]! * sa) * sc, by = pl.y + L2[o + 1]! * sc, bz = pl.z + (-L2[o]! * sa + L2[o + 2]! * ca) * sc;
        const tx = pl.x + (L2[o + 3]! * ca + L2[o + 5]! * sa) * sc, ty = pl.y + L2[o + 4]! * sc, tz = pl.z + (-L2[o + 3]! * sa + L2[o + 5]! * ca) * sc;
        const n = Math.max(1, Math.ceil(Math.hypot(tx - bx, ty - by, tz - bz) / (s * 0.5))), da = (L2[o + 12]! * sc * sc) / (n + 1), head = 1 - L2[o + 13]!;
        const k0 = swaying(encode(L2[o + 6]!, L2[o + 7]!, L2[o + 8]!, c.steps)), k1 = swaying(encode(L2[o + 9]!, L2[o + 10]!, L2[o + 11]!, c.steps));
        for (let i = 0; i <= n; i++) {
          const p = i / n, q = at(bx + (tx - bx) * p, by + (ty - by) * p, bz + (tz - bz) * p);
          if (q < 0 || (col[q] && !mine[q])) continue;
          const key = p >= head ? k1 : k0;
          cover[q]! += da;
          if (!votes[q]) { col[q] = key; votes[q] = 1; mine[q] = 1; }
          else if (col[q] === key) { if (votes[q]! < 255) votes[q]!++; }
          else votes[q]!--;
        }
      }
      continue;
    }
    // (an untouched thing comes as its own triangles and where it stands: turned into the world here, as sampled)
    const pl = th.at, ca = pl ? Math.cos(pl.yaw) : 1, sa = pl ? Math.sin(pl.yaw) : 0, sc = pl?.scale ?? 1, src = th.f;
    const t = pl ? new Float32Array(21) : null;
    for (let v0 = 0; v0 + 21 <= src.length; v0 += 21) {
      let v = v0, T = src;
      if (t && pl) {
        for (let k = 0; k < 3; k++) {
          const p = v0 + k * 7, lx = src[p]! * sc, lz = src[p + 2]! * sc;
          t[k * 7] = pl.x + lx * ca + lz * sa; t[k * 7 + 1] = pl.y + src[p + 1]! * sc; t[k * 7 + 2] = pl.z - lx * sa + lz * ca;
          t[k * 7 + 3] = src[p + 3]!; t[k * 7 + 4] = src[p + 4]!; t[k * 7 + 5] = src[p + 5]!; t[k * 7 + 6] = src[p + 6]!;
        }
        v = 0; T = t;
      }
      const ax = T[v]!, ay = T[v + 1]!, az = T[v + 2]!, bx = T[v + 7]!, by = T[v + 8]!, bz = T[v + 9]!, cx = T[v + 14]!, cy = T[v + 15]!, cz = T[v + 16]!;
      let key = encode(T[v + 3]!, T[v + 4]!, T[v + 5]!, c.steps);
      if (c.swaysExact(T[v + 3]!, T[v + 4]!, T[v + 5]!)) key = swaying(key); // (not a still thing of nearly the same colour)
      const eab = Math.hypot(bx - ax, by - ay, bz - az), ebc = Math.hypot(cx - bx, cy - by, cz - bz), eca = Math.hypot(ax - cx, ay - cy, az - cz), e = Math.max(eab, ebc, eca);
      const ux = bx - ax, uy = by - ay, uz = bz - az, wx = cx - ax, wy = cy - ay, wz = cz - az;
      const area = 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx), n = Math.max(1, Math.ceil(e / (s * 0.5)));
      if (area > SNAP_AREA * 0.6) { for (let k = 0; k < 21; k++) big.push(T[v + k]!); continue; }
      const put = (x: number, y: number, z: number, da: number) => {
        const q = at(x, y, z);
        if (q < 0 || (col[q] && !mine[q])) return;
        cover[q]! += da;
        if (!votes[q]) { col[q] = key; votes[q] = 1; mine[q] = 1; }
        else if (col[q] === key) { if (votes[q]! < 255) votes[q]!++; }
        else votes[q]!--;
      };
      if ((2 * area) / e < s * 0.25) {
        // a sliver (a stalk's side, a blade, a straw): it is all within a quarter cell of its long edge, so
        // samples along that edge (and its far corner) are enough
        const [px, py, pz, qx, qy, qz, ox2, oy2, oz2] = e === eab ? [ax, ay, az, bx, by, bz, cx, cy, cz] : e === ebc ? [bx, by, bz, cx, cy, cz, ax, ay, az] : [cx, cy, cz, ax, ay, az, bx, by, bz];
        const da = area / (n + 2);
        for (let i = 0; i <= n; i++) { const p = i / n; put(px + (qx - px) * p, py + (qy - py) * p, pz + (qz - pz) * p, da); }
        put(ox2, oy2, oz2, da);
        continue;
      }
      const da = area / (((n + 1) * (n + 2)) / 2); // area a sample stands for
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const p = i / n, r = j / n;
        put(ax + (bx - ax) * p + (cx - ax) * r, ay + (by - ay) * p + (cy - ay) * r, az + (bz - az) * p + (cz - az) * r, da);
      }
    }
    if (big.length) { const f = new Float32Array(big); if (pl) c.markSmooth(f); snapped.push(snap(f, s, c.gx, c.gz)); }
  }

  // a cell that only a stem or a blade or two cross is dropped: thin stuff thins out with distance instead of
  // swelling into whole cubes. Dense wheat gets more solid the bigger the cells, a lone flower fades by ~20 m.
  const thin = THIN * s * s;
  for (let q = 0; q < col.length; q++) if (mine[q] && cover[q]! < thin) col[q] = 0;

  // (the ground of a streamed world, where nobody dug, is a sheet: the cells above only kept the plants out of it.
  // Hills are long slopes there, and a slope in coarse cells tears where one step's corners miss the next one's)
  if (c.sheet) { for (let q = 0; q < col.length; q++) if (!mine[q]) col[q] = 0; snapped.push(sheet(c, s)); }

  // 3. merge and mesh. Outside the coarse grid: below it is solid, and to the sides whatever is a cell or more
  //    under the ground (so the neighbouring chunks' ground hides those faces, whatever their own size)
  const m = fromCells(col, s, [ox, oy, oz], [nx, nyc, nz], { surface: false });
  const out = new Out(), HERE = { x: 0, y: 0, z: 0, yaw: 0 };
  const beyond = (x: number, y: number, z: number) => {
    if (y < 0) return true;
    const wx = ox + (x + 0.5) * s, wz = oz + (z + 0.5) * s;
    return oy + (y + 1) * s <= c.heightAt(wx, wz) - 1.3 * s;
  };
  if (!c.slopes || c.sheet) faces(m, m.boxes, out, HERE, 1, c.steps, beyond);
  else {
    // the ground in slopes, as near (voxelcore shapeAt): a coarse cell is ground when its middle is under the
    // scene's ground; past the coarse grid the scene's ground stands in for the neighbouring chunk's cells
    const ground = (x: number, y: number, z: number) => oy + (y + 0.5) * s < c.heightAt(ox + (x + 0.5) * s, oz + (z + 0.5) * s);
    const inGrid = (x: number, y: number, z: number) => x >= 0 && z >= 0 && x < nx && z < nz && y >= 0 && y < nyc;
    const solid = (x: number, y: number, z: number) => y < 0 || (inGrid(x, y, z) ? col[(y * nz + z) * nx + x] !== 0 : ground(x, y, z));
    const rules: ShapeRules = { solid, can: (x, y, z) => ground(x, y, z) && (!inGrid(x, y, z) || !mine[(y * nz + z) * nx + x]) };
    const sh = shapeCodes(m, m.boxes, rules);
    sh.beyond = (x, y, z) => { const k = shapeAt(rules, x, y, z); return k === CUBE_CODE ? 0 : k + 1; };
    faces(m, m.boxes, out, HERE, 1, c.steps, beyond, sh);
    if (sh.n) shapeFaces(m, sh, solid, out, HERE, 1, c.steps);
  }
  // the ground's top drawn at the fine grid's height: a coarse cell rounds the ground up or down by up to a cell,
  // differently each ring, which shows as steps where rings meet (most of all on a flat sea bed seen through clear
  // water). Every corner within 3/4 of a cell of the ground's fine height is moved onto it. A corner's new height
  // depends only on where it is, so corners that meet still meet; heights keep their order, so nothing turns over.
  const fv = out.floats, win = 0.75 * s;
  for (let i = 0; i < fv.length; i += 7) {
    const x = fv[i]!, y = fv[i + 1]!, z = fv[i + 2]!, h = c.heightAt(x, z), g = c.smooth ? h : c.y0 + Math.round((h - c.y0) / u) * u;
    if (Math.abs(y - g) <= win) fv[i + 1] = g;
  }
  let n = out.floats.length;
  c.mark(out.floats);
  for (const t of snapped) n += t.length;
  const f = new Float32Array(n);
  f.set(out.floats); let o = out.floats.length;
  for (const t of snapped) { f.set(t, o); o += t.length; }
  for (let i = 6; i < f.length; i += 7) f[i]! += 100 * L;
  return { f, vox: out.floats.length / 7 };
}

/**
 * A chunk's ground as a sheet: squares of about `s`, a whole number of them across the chunk, each corner at the mean
 * of the ground round it (which only depends on where it is, so the sheets of a ring meet), and an edge hanging out
 * and down all round for where the next ring's corners lie otherwise. `edge`: only that edge (for a chunk drawn in
 * full detail).
 */
export function sheet(c: Pick<CoarseIn, "CN" | "u" | "x0" | "z0" | "heightAt" | "sheet">, s: number, edge = false): Float32Array {
  const W = c.CN * c.u, n = Math.max(2, Math.round(W / s)), d = W / n, hs = new Float32Array((n + 1) * (n + 1)), a = 0.3, sink = edge ? 0.03 : 0, down = 0.12 + s * 0.4, wide = 0.15 + s * 0.6;
  for (let k = 0; k <= n; k++) for (let i = 0; i <= n; i += edge && k && k < n ? n : 1) {
    const x = c.x0 + i * d, z = c.z0 + k * d;
    hs[k * (n + 1) + i] = (c.heightAt(x - a, z - a) + c.heightAt(x + a, z - a) + c.heightAt(x + a, z + a) + c.heightAt(x - a, z + a)) / 4 - sink;
  }
  const out = new Out(), h = (i: number, k: number) => hs[k * (n + 1) + i]!, q = new Array<number>(12);
  /** the side from corner (i, k) along (dk, di), hanging out toward (ex, ez) */
  const side = (i: number, k: number, ex: number, ez: number) => {
    const i1 = i + (ez ? 1 : 0), k1 = k + (ex ? 1 : 0), x0 = c.x0 + i * d, z0 = c.z0 + k * d, x1 = c.x0 + i1 * d, z1 = c.z0 + k1 * d, y0 = h(i, k), y1 = h(i1, k1);
    const C = c.sheet!((x0 + x1) / 2 - ex * 0.1, (z0 + z1) / 2 - ez * 0.1);
    // (the steeper the ground, the further the next ring's corners may lie from these)
    const dy = Math.abs(y1 - y0), deep = down + Math.min(5, dy * 0.9), out1 = wide + Math.min(0.5, Math.max(0, dy - d) * 0.15);
    q[0] = x0; q[1] = y0; q[2] = z0; q[3] = x1; q[4] = y1; q[5] = z1; q[6] = x1 + ex * out1; q[7] = y1 - deep; q[8] = z1 + ez * out1; q[9] = x0 + ex * out1; q[10] = y0 - deep; q[11] = z0 + ez * out1;
    out.quad(q, C[0]!, C[1]!, C[2]!, SHEET);
  };
  if (!edge) for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const C = c.sheet!(c.x0 + (i + 0.5) * d, c.z0 + (k + 0.5) * d), x0 = c.x0 + i * d, z0 = c.z0 + k * d, x1 = x0 + d, z1 = z0 + d;
    q[0] = x0; q[1] = h(i, k); q[2] = z0; q[3] = x0; q[4] = h(i, k + 1); q[5] = z1; q[6] = x1; q[7] = h(i + 1, k + 1); q[8] = z1; q[9] = x1; q[10] = h(i + 1, k); q[11] = z0;
    out.quad(q, C[0]!, C[1]!, C[2]!, SHEET);
  }
  for (let e = 0; e < n; e++) { side(e, 0, 0, -1); side(e, n, 0, 1); side(0, e, -1, 0); side(n, e, 1, 0); }
  return out.floats.slice();
}

/**
 * Vertex clustering: every corner moves to the middle of the corners that share its cell of size s, and the
 * triangles left with two corners in one cell (nothing to see at this size) are dropped, as are repeats.
 * Colours and wind marks stay per corner.
 */
export function snap(t: Float32Array, s: number, gx: number, gz: number): Float32Array {
  const ids = new Map<number, number>(), sum: number[] = [], cellOf = new Int32Array(t.length / 7);
  for (let v = 0, i = 0; v < t.length; v += 7, i++) {
    const key = (Math.floor((t[v]! - gx) / s) * 4096 + Math.floor((t[v + 2]! - gz) / s)) * 2048 + Math.floor(t[v + 1]! / s) + 1024;
    let id = ids.get(key);
    if (id === undefined) { id = sum.length / 4; ids.set(key, id); sum.push(0, 0, 0, 0); }
    sum[id * 4]! += t[v]!; sum[id * 4 + 1]! += t[v + 1]!; sum[id * 4 + 2]! += t[v + 2]!; sum[id * 4 + 3]!++;
    cellOf[i] = id;
  }
  const out: number[] = [], seen = new Set<string>();
  for (let i = 0; i + 3 <= cellOf.length; i += 3) {
    const a = cellOf[i]!, b = cellOf[i + 1]!, d = cellOf[i + 2]!;
    if (a === b || b === d || a === d) continue;
    const k = [a, b, d].sort((p, q) => p - q).join(",");
    if (seen.has(k)) continue;
    seen.add(k);
    for (let j = 0; j < 3; j++) {
      const id = cellOf[i + j]!, n = sum[id * 4 + 3]!, v = (i + j) * 7;
      out.push(sum[id * 4]! / n, sum[id * 4 + 1]! / n, sum[id * 4 + 2]! / n, t[v + 3]!, t[v + 4]!, t[v + 5]!, t[v + 6]!);
    }
  }
  return new Float32Array(out);
}
