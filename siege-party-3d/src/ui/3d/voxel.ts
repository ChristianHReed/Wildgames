/**
 * Breaking things into pieces, for the test build.
 *
 * Whole things look exactly as they do in the game: the smooth models. Underneath, each thing is also a set of
 * pieces: the model cut by a grid of big cubes, each cube keeping the real (clipped) surface inside it. So a
 * sloping roof is still one clean slope, only cut along the cube edges.
 *
 * Big pieces break into smaller ones where it hurts. A blow splits the big pieces it touches into halves, and
 * halves again, down to small pieces; the small pieces right at the blow are knocked off and fly, bounce and
 * fade. Everything near it ends up in medium pieces, everything far away stays in big ones. And a piece that
 * lands hard breaks in two. Only things that are hurt are drawn from pieces; whole things are shared instances.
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

void stumpModel;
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

// ── cutting surfaces ──
// A surface is a flat list of triangles, 8 numbers a corner (x, y, z, r, g, b, a, 0): the models' own format.

const V = STRIDE;

/** keep the part of a polygon on one side of a plane (axis, value); keepLow keeps what is at or below it */
function clipPoly(poly: number[][], axis: number, at: number, keepLow: boolean): number[][] {
  const out: number[][] = [];
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i]!, b = poly[(i + 1) % n]!;
    const da = keepLow ? at - a[axis]! : a[axis]! - at;
    const db = keepLow ? at - b[axis]! : b[axis]! - at;
    if (da >= 0) out.push(a);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      const m = new Array<number>(V);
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
function clipToBox(tris: number[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number[] {
  const out: number[] = [];
  for (let t = 0; t + V * 3 <= tris.length; t += V * 3) {
    // (quick no: its bounds miss the box)
    let ok = true;
    for (let ax = 0; ax < 3 && ok; ax++) {
      const lo = Math.min(tris[t + ax]!, tris[t + V + ax]!, tris[t + V * 2 + ax]!), hi = Math.max(tris[t + ax]!, tris[t + V + ax]!, tris[t + V * 2 + ax]!);
      if (hi < [x0, y0, z0][ax]! || lo > [x1, y1, z1][ax]!) ok = false;
    }
    if (!ok) continue;
    let poly: number[][] = [0, 1, 2].map((k) => Array.from(tris.slice(t + V * k, t + V * k + V)));
    const lim = [[x0, x1], [y0, y1], [z0, z1]];
    for (let ax = 0; ax < 3 && poly.length >= 3; ax++) {
      poly = clipPoly(poly, ax, lim[ax]![0]!, false);
      if (poly.length >= 3) poly = clipPoly(poly, ax, lim[ax]![1]!, true);
    }
    if (poly.length >= 3) fan(poly, out);
  }
  return out;
}

/** a piece of a thing: the surface inside one cube of the grid */
type Piece = { x: number; y: number; z: number; s: number; t: number[] };

/** the two halves of the pieces along each axis: eight cubes */
function split(p: Piece): Piece[] {
  const h = p.s / 2, out: Piece[] = [];
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 2; k++) {
        const x = p.x + i * h, y = p.y + j * h, z = p.z + k * h;
        const t = clipToBox(p.t, x, y, z, x + h, y + h, z + h);
        if (t.length) out.push({ x, y, z, s: h, t });
      }
  return out;
}

/** everything a kind of thing needs: its surface, the big pieces it starts as, and the smallest piece it breaks to */
export type Shell = { base: number[]; centres: number[]; pieces: Piece[]; smin: number; top: number; bottom: number; sol?: Sol };

/** which tiny cubes (a third of the smallest piece) are inside the thing, and what colour the stuff there is (made when it is first hurt) */
type Sol = {
  g: number; ox: number; oy: number; oz: number; nx: number; ny: number; nz: number; solid: Uint8Array; rgb: Uint8Array;
  /** the same at the size of the smallest pieces: which of those cubes hold any of the thing, where the lowest layer is (the ground) */
  cs: Uint8Array; cnx: number; cny: number; cnz: number; cx0: number; cy0: number; cz0: number; minj: number;
};

function solidOf(shell: Shell): Sol {
  if (shell.sol) return shell.sol;
  const b = shell.base, g = shell.smin / 3;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < b.length; i += V) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, b[i + a]!); hi[a] = Math.max(hi[a]!, b[i + a]!); }
  if (!Number.isFinite(lo[0]!)) { lo.fill(0); hi.fill(g); }
  // (the grid lines up with the pieces: whole smallest pieces, three tiny cubes across each)
  const ox = Math.floor(lo[0]! / shell.smin) * shell.smin - shell.smin, oy = Math.floor(lo[1]! / shell.smin) * shell.smin - shell.smin, oz = Math.floor(lo[2]! / shell.smin) * shell.smin - shell.smin;
  const nx = Math.ceil((hi[0]! - ox) / g) + 3, ny = Math.ceil((hi[1]! - oy) / g) + 3, nz = Math.ceil((hi[2]! - oz) / g) + 3;
  const total = nx * ny * nz;
  const shellCells = new Uint8Array(total), rgb = new Uint8Array(total * 3);
  const mark = (x: number, y: number, z: number, t: number) => {
    const i = Math.floor((x - ox) / g), j = Math.floor((y - oy) / g), k = Math.floor((z - oz) / g);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const q = (j * nz + k) * nx + i;
    if (shellCells[q]) return;
    shellCells[q] = 1;
    rgb[q * 3] = Math.round(b[t + 3]! * 255); rgb[q * 3 + 1] = Math.round(b[t + 4]! * 255); rgb[q * 3 + 2] = Math.round(b[t + 5]! * 255);
  };
  for (let t = 0; t + V * 3 <= b.length; t += V * 3) {
    const e = Math.max(Math.hypot(b[t + V]! - b[t]!, b[t + V + 1]! - b[t + 1]!, b[t + V + 2]! - b[t + 2]!), Math.hypot(b[t + V * 2]! - b[t + V]!, b[t + V * 2 + 1]! - b[t + V + 1]!, b[t + V * 2 + 2]! - b[t + V + 2]!), Math.hypot(b[t]! - b[t + V * 2]!, b[t + 1]! - b[t + V * 2 + 1]!, b[t + 2]! - b[t + V * 2 + 2]!));
    const n = Math.max(1, Math.min(120, Math.ceil(e / (g * 0.4))));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const p = i / n, q = j / n;
        mark(b[t]! + (b[t + V]! - b[t]!) * p + (b[t + V * 2]! - b[t]!) * q, b[t + 1]! + (b[t + V + 1]! - b[t + 1]!) * p + (b[t + V * 2 + 1]! - b[t + 1]!) * q, b[t + 2]! + (b[t + V + 2]! - b[t + 2]!) * p + (b[t + V * 2 + 2]! - b[t + 2]!) * q, t);
      }
  }
  // what the open air reaches is outside; the rest, shell and hollow it closes in, is the stuff of the thing
  const air = new Uint8Array(total), st: number[] = [];
  const push = (x: number, y: number, z: number) => { const q = (y * nz + z) * nx + x; if (!shellCells[q] && !air[q]) { air[q] = 1; st.push(q); } };
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) { push(0, y, z); push(nx - 1, y, z); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { push(x, y, 0); push(x, y, nz - 1); }
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { push(x, 0, z); push(x, ny - 1, z); }
  while (st.length) {
    const q = st.pop()!, x = q % nx, z = ((q / nx) | 0) % nz, y = (q / (nx * nz)) | 0;
    if (x > 0) push(x - 1, y, z);
    if (x < nx - 1) push(x + 1, y, z);
    if (z > 0) push(x, y, z - 1);
    if (z < nz - 1) push(x, y, z + 1);
    if (y > 0) push(x, y - 1, z);
    if (y < ny - 1) push(x, y + 1, z);
  }
  const solid = new Uint8Array(total);
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const q = (j * nz + k) * nx + i;
        if (air[q]) continue;
        solid[q] = 1;
        if (shellCells[q]) continue;
        // inside: the colour of the nearest skin above it (else below), a little darker
        let src = -1;
        for (let y = j + 1; y < ny && src < 0; y++) if (shellCells[(y * nz + k) * nx + i]) src = (y * nz + k) * nx + i;
        for (let y = j - 1; y >= 0 && src < 0; y--) if (shellCells[(y * nz + k) * nx + i]) src = (y * nz + k) * nx + i;
        if (src >= 0) for (let c = 0; c < 3; c++) rgb[q * 3 + c] = Math.round(rgb[src * 3 + c]! * 0.78);
      }
  // and at the size of the smallest pieces, for finding what is held up by what
  const cnx = Math.ceil(nx / 3), cny = Math.ceil(ny / 3), cnz = Math.ceil(nz / 3);
  const cs = new Uint8Array(cnx * cny * cnz);
  let minj = cny;
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        if (solid[(j * nz + k) * nx + i]) {
          const cj = Math.floor(j / 3);
          cs[(cj * cnz + Math.floor(k / 3)) * cnx + Math.floor(i / 3)] = 1;
          if (cj < minj) minj = cj;
        }
  shell.sol = { g, ox, oy, oz, nx, ny, nz, solid, rgb, cs, cnx, cny, cnz, cx0: Math.round(ox / shell.smin), cy0: Math.round(oy / shell.smin), cz0: Math.round(oz / shell.smin), minj };
  return shell.sol;
}

/** the flat faces that close the cut: wherever the thing's stuff meets a smallest piece that has been knocked off */
function capsOf(shell: Shell, cut: Set<number>, out: number[]) {
  const sol = solidOf(shell), sm = shell.smin, g = sol.g;
  const dims = [sol.nx, sol.ny, sol.nz];
  const origin = [sol.ox, sol.oy, sol.oz];
  const at = (i: number, j: number, k: number) => (j * sol.nz + k) * sol.nx + i;
  for (const key of cut) {
    const ci = [Math.floor(key / 1048576) - 512, (Math.floor(key / 1024) % 1024) - 512, (key % 1024) - 512];
    for (let axis = 0; axis < 3; axis++)
      for (const dir of [-1, 1]) {
        const nc = ci.slice();
        nc[axis]! += dir;
        if (cut.has(((nc[0]! + 512) * 1024 + (nc[1]! + 512)) * 1024 + (nc[2]! + 512))) continue;
        // the neighbour's layer of tiny cubes next to the cut, and where the shared plane is
        const layer = dir > 0 ? (ci[axis]! + 1) * 3 - Math.round(origin[axis]! / g) : ci[axis]! * 3 - 1 - Math.round(origin[axis]! / g);
        const plane = (dir > 0 ? ci[axis]! + 1 : ci[axis]!) * sm;
        const ta = (axis + 1) % 3, tb = (axis + 2) % 3;
        const base = [0, 0, 0];
        base[ta] = ci[ta]! * 3 - Math.round(origin[ta]! / g);
        base[tb] = ci[tb]! * 3 - Math.round(origin[tb]! / g);
        for (let b = 0; b < 3; b++) {
          let a = 0;
          while (a < 3) {
            const idx = [0, 0, 0];
            idx[axis] = layer; idx[ta] = base[ta]! + a; idx[tb] = base[tb]! + b;
            if (idx[0]! < 0 || idx[1]! < 0 || idx[2]! < 0 || idx[0]! >= dims[0]! || idx[1]! >= dims[1]! || idx[2]! >= dims[2]!) { a++; continue; }
            const q = at(idx[0]!, idx[1]!, idx[2]!);
            if (!sol.solid[q]) { a++; continue; }
            const r = sol.rgb[q * 3]!, gg = sol.rgb[q * 3 + 1]!, bb = sol.rgb[q * 3 + 2]!;
            // along a run of the same stuff
            let a1 = a + 1;
            while (a1 < 3) {
              idx[ta] = base[ta]! + a1;
              if (idx[ta]! >= dims[ta]!) break;
              const q2 = at(idx[0]!, idx[1]!, idx[2]!);
              if (!sol.solid[q2] || sol.rgb[q2 * 3] !== r || sol.rgb[q2 * 3 + 1] !== gg || sol.rgb[q2 * 3 + 2] !== bb) break;
              a1++;
            }
            const p0 = [0, 0, 0], p1 = [0, 0, 0];
            p0[axis] = plane; p1[axis] = plane;
            p0[ta] = ci[ta]! * sm + (a * sm) / 3; p1[ta] = ci[ta]! * sm + (a1 * sm) / 3;
            p0[tb] = ci[tb]! * sm + (b * sm) / 3; p1[tb] = p0[tb]! + sm / 3;
            const corner = (u: number, w: number) => { const c = [0, 0, 0]; c[axis] = plane; c[ta] = u; c[tb] = w; return c; };
            const A = corner(p0[ta]!, p0[tb]!), B = corner(p1[ta]!, p0[tb]!), C = corner(p1[ta]!, p1[tb]!), D = corner(p0[ta]!, p1[tb]!);
            const col = [r / 255, gg / 255, bb / 255, 1];
            for (const tri of [A, B, C, A, C, D]) out.push(tri[0]!, tri[1]!, tri[2]!, col[0]!, col[1]!, col[2]!, col[3]!, 0);
            a = a1;
          }
        }
      }
  }
}


function shellOf(mesh: Mesh, owner: number, smin: number, o: { sink?: boolean; all?: boolean } = {}): Shell {
  const v = mesh.v;
  const base: number[] = [];
  for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) {
    // (the moving bits, flags and sails, stay smooth and are not cut, unless the thing only ever breaks)
    if (v[t + 7] !== 0 && !o.all) continue;
    const c = resolve(v[t + 3]!, v[t + 4]!, v[t + 5]!, v[t + 6]!, owner);
    for (let k = 0; k < 3; k++) {
      const i = t + STRIDE * k;
      const y = o.sink && Math.abs(v[i + 1]!) < 0.003 ? -0.14 : v[i + 1]!;
      base.push(v[i]!, y, v[i + 2]!, c[0], c[1], c[2], c[3], 0);
    }
  }
  const centres: number[] = [];
  let top = -Infinity, bottom = Infinity;
  for (let t = 0; t + V * 3 <= base.length; t += V * 3) {
    const cy = (base[t + 1]! + base[t + V + 1]! + base[t + V * 2 + 1]!) / 3;
    centres.push((base[t]! + base[t + V]! + base[t + V * 2]!) / 3, cy, (base[t + 2]! + base[t + V + 2]! + base[t + V * 2 + 2]!) / 3);
    top = Math.max(top, cy);
    bottom = Math.min(bottom, cy);
  }
  // the first cut: a grid of big cubes (three halvings above the smallest)
  const s0 = smin * 8;
  const cells = new Map<number, Piece>();
  const part = new Map<number, number[]>();
  for (let t = 0; t + V * 3 <= base.length; t += V * 3) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, base[t + V * k + a]!); hi[a] = Math.max(hi[a]!, base[t + V * k + a]!); }
    const i0 = lo.map((q) => Math.floor(q / s0)), i1 = hi.map((q) => Math.floor(q / s0));
    const tri = base.slice(t, t + V * 3);
    for (let i = i0[0]!; i <= i1[0]!; i++)
      for (let j = i0[1]!; j <= i1[1]!; j++)
        for (let k = i0[2]!; k <= i1[2]!; k++) {
          const key = ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
          let l = part.get(key);
          if (!l) { l = []; part.set(key, l); }
          // (a triangle wholly in one cube goes in as it is)
          if (i0[0] === i1[0] && i0[1] === i1[1] && i0[2] === i1[2]) l.push(...tri);
          else l.push(...clipToBox(tri, i * s0, j * s0, k * s0, (i + 1) * s0, (j + 1) * s0, (k + 1) * s0));
        }
  }
  for (const [key, t] of part) {
    if (!t.length) continue;
    const k = (key % 1024) - 512, j = (Math.floor(key / 1024) % 1024) - 512, i = Math.floor(key / 1048576) - 512;
    cells.set(key, { x: i * s0, y: j * s0, z: k * s0, s: s0, t });
  }
  return { base, centres, pieces: [...cells.values()], smin, top, bottom };
}

// ── pieces in flight ──

type Bit = {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  ay: number; ax: number; az: number;
  wy: number; wx: number; wz: number;
  /** the surface, around its own middle, and how far it reaches from there */
  t: Float32Array;
  r: number;
  age: number; life: number;
  still: boolean;
  /** how many times it has split */
  gen: number;
};

const MAX_BITS = 1500;
/** the most triangles of flying pieces kept at once */
const MAX_TRIS = 30000;
const GRAVITY = 11;
/** how long the rubble of a building lies there (seconds) before it fades */
const RUBBLE = 12;
/** the most triangles of hurt things drawn from pieces at once (the rest are drawn whole) */
const HURT_TRIS = 90000;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

/** where a thing stands in the world */
type Place = { x: number; y: number; z: number; yaw: number; scale: number };

/**
 * What every breakable thing shares. `step` is how much of its life one blow is, `reach` how big a blow is
 * (in smallest pieces), `max` the most blows tracked, `low` whether blows land low (where someone works).
 */
const KINDS = {
  building: { step: 0.03, reach: 1.7, max: 32, low: false },
  tree: { step: 0.05, reach: 1.0, max: 14, low: true },
  rock: { step: 0.12, reach: 1.5, max: 7, low: true },
  boat: { step: 0.06, reach: 1.7, max: 16, low: false },
  person: { step: 0.12, reach: 1.6, max: 8, low: false },
} as const;
type Kind = keyof typeof KINDS;

/** a hurt thing: the pieces it has left, and (if it is drawn from its pieces) their surface */
type Thing = {
  look: string;
  shell: Shell;
  pieces: Piece[];
  blows: number;
  /** drawn from its pieces (buildings, trees, rocks, boats), else it only gives chunks (people, whose arms and legs swing) */
  show: boolean;
  /** moves about (boats), so its surface is placed again every frame */
  moving: boolean;
  /** its surface where it was made (at the origin) */
  local: Out;
  /** its surface in the world (for the ones that stand still) */
  world: Out;
  place: Place;
  seen: number;
  /** the smallest pieces' places that have been knocked off (the cut), as cell numbers, so the cut can be closed */
  cut: Set<number>;
};
type BSnap = { id: number; kind: BuildingKind; owner: PlayerId; tx: number; ty: number; hp: number; max: number; progress: number; links: number; style: number; age: number; hitAt: number; by: number | undefined };
type USnap = { id: number; kind: keyof typeof UNITS; owner: PlayerId; x: number; y: number; hp: number; hitAt: number; done: boolean; style: number; age: number; skin: number; yaw: number; onWall: boolean };

/** a growing list of vertices in the models' format */
class Out {
  data = new Float32Array(STRIDE * 3 * 512);
  n = 0;
  ensure(floats: number) {
    if (this.n + floats <= this.data.length) return;
    const bigger = new Float32Array(Math.max(this.data.length * 2, this.n + floats));
    bigger.set(this.data.subarray(0, this.n));
    this.data = bigger;
  }
  get verts() {
    return this.n / STRIDE;
  }
}

/** write a flat triangle list into an Out, placed in the world */
function emitPlaced(src: ArrayLike<number>, len: number, at: Place, dst: Out) {
  const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale;
  dst.ensure(len);
  const d = dst.data;
  let o = dst.n;
  for (let i = 0; i < len; i += V) {
    const lx = src[i]! * s, lz = src[i + 2]! * s;
    d[o] = at.x + lx * c + lz * sn;
    d[o + 1] = at.y + src[i + 1]! * s;
    d[o + 2] = at.z - lx * sn + lz * c;
    d[o + 3] = src[i + 3]!; d[o + 4] = src[i + 4]!; d[o + 5] = src[i + 5]!; d[o + 6] = src[i + 6]!; d[o + 7] = 0;
    o += V;
  }
  dst.n = o;
}

/** turn a vector by a flying piece's turn (roll, pitch, then yaw) */
function turn(b: { ay: number; ax: number; az: number }, x: number, y: number, z: number, out: number[]) {
  const cy = Math.cos(b.ay), sy = Math.sin(b.ay), cx = Math.cos(b.ax), sx = Math.sin(b.ax), cz = Math.cos(b.az), sz = Math.sin(b.az);
  let t = x * cz - y * sz; y = x * sz + y * cz; x = t;
  t = y * cx - z * sx; z = y * sx + z * cx; y = t;
  t = x * cy + z * sy; z = -x * sy + z * cy; x = t;
  out[0] = x; out[1] = y; out[2] = z;
}

/** turn a point about the foot of a thing, tipping it over towards (dx, dz) by an angle */
function tipOver(x: number, y: number, z: number, dx: number, dz: number, a: number): [number, number, number] {
  const co = Math.cos(a), si = Math.sin(a);
  const cx = dx * y, cy = -dx * x - dz * z, cz = dz * y;
  const dot = (dz * x - dx * z) * (1 - co);
  return [x * co + cx * si + dz * dot, y * co + cy * si, z * co + cz * si - dx * dot];
}

/** a tree going over: its whole surface tips about its foot, then lies there and fades */
type Fall = { t: Float32Array; x: number; y: number; z: number; dx: number; dz: number; ang: number; age: number; landed: boolean; pieces: Piece[]; at: Place; life: number;
  /** the tree it was (a felled tree lies there to be harvested until the wood is gone), and how much of it is left to see */
  node?: number; size: number };

export class Voxels {
  private falls: Fall[] = [];
  private felled = new Map<number, Fall>();
  /** what the player is looking at (tiles); only things in it are made or drawn */
  private view: Reach = { x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 };
  private seenView: Reach = { x0: 0, x1: 0, z0: 0, z1: 0 };
  /** how many pieces may still be thrown this frame (a whole town going at once must not stall it) */
  private budget = 0;
  private bits: Bit[] = [];
  private bitTris = 0;
  private last = 0;
  private sim: Sim | null = null;
  private clock = 0;
  private tick = 0;
  private bs = new Map<number, BSnap>();
  private us = new Map<number, USnap>();
  private nodeAmt = new Float32Array(0);
  private nodeSeen = new Int32Array(0);
  private nodeMax = new Map<number, number>();
  private shells = new Map<string, Shell>();
  private parts = new Map<string, Mesh | null>();
  private things = new Map<string, Thing>();
  private hiddenKeys = new Set<string>();
  private work = 0;
  private hurtOut = new Out();
  /** counts up whenever the surface of the hurt things that stand still changes, so the view knows to send it again */
  wallVersion = 0;
  private dust = new Out();
  private dirty = false;
  /** how many pieces are flying */
  get flying() {
    return this.bits.length + this.falls.length;
  }

  /** is this thing drawn from its own pieces (it is hurt) in place of the shared whole look? */
  hidden(id: number) {
    return this.hiddenKeys.has(`b${id}`);
  }
  hiddenNode(id: number) {
    return this.hiddenKeys.has(`n${id}`) || this.felled.has(id);
  }
  hiddenUnit(id: number) {
    return this.hiddenKeys.has(`u${id}`);
  }

  /** just the moving bits of any model (flags, sails), kept smooth while the rest is drawn from pieces; null if it has none */
  partsOf(key: string, make: () => Mesh): Mesh | null {
    if (this.parts.has(key)) return this.parts.get(key)!;
    const v = make().v;
    const mesh = new Mesh();
    for (let t = 0; t + STRIDE * 3 <= v.length; t += STRIDE * 3) if (v[t + 7] !== 0) for (let k = 0; k < STRIDE * 3; k++) mesh.v.push(v[t + k]!);
    const r = mesh.v.length ? mesh : null;
    this.parts.set(key, r);
    return r;
  }

  // ── the pieces of things ──

  private shellFor(key: string, make: () => Mesh, smin: number, owner: number, o: { sink?: boolean; all?: boolean } = {}): Shell {
    const k = `${key}|${owner}`;
    let s = this.shells.get(k);
    if (!s) {
      s = shellOf(make(), owner, smin, o);
      this.shells.set(k, s);
    }
    return s;
  }

  private buildingShell(kind: BuildingKind, style: number, age: number, links: number, owner: number): Shell {
    const spec = BUILDINGS[kind];
    const make = () => buildingModel(kind, style, age, links);
    if (kind === "wall" || kind === "palisade") return this.shellFor(`w${kind}${style}${age}${links}`, make, 0.09, 99, { sink: true });
    return this.shellFor(`b${kind}${style}${age}${links}`, make, spec.w * spec.h <= 1 ? 0.09 : 0.12, owner, { sink: true });
  }
  private treeShell(t: number) {
    return this.shellFor(`tree${t}`, () => treeModel(t), 0.12, 99);
  }
  private nodeShell(kind: "food" | "gold" | "stone", v: number) {
    return this.shellFor(`node${kind}${v}`, () => nodeModel(kind, v), 0.07, 99);
  }
  /** boats, rams, people and riders (a person's arms and legs are cut too, since they break up, they do not move as pieces) */
  private unitShell(u: { kind: keyof typeof UNITS; owner: number; style: number; age: number; skin: number }): { shell: Shell; scale: number; kind: Kind; show: boolean; lift: number } {
    const spec = UNITS[u.kind];
    if (spec.naval) return { shell: this.shellFor(`ship${u.kind}${u.age}`, () => shipModel(u.kind, u.age), 0.1, 99), scale: 1.45, kind: "boat", show: true, lift: WATER_Y + 0.02 };
    if (u.kind === "ram") return { shell: this.shellFor("ram", ramModel, 0.08, u.owner), scale: 1.2, kind: "boat", show: true, lift: 0 };
    if (u.kind === "rider") return { shell: this.shellFor(`rider${u.style}${u.skin}${u.age}`, () => riderModel(u.style as never, u.skin, u.age), 0.07, u.owner, { all: true }), scale: 1.25, kind: "person", show: false, lift: 0 };
    return { shell: this.shellFor(`p${u.kind}${u.style}${u.skin}${u.age}`, () => personModel(u.kind, u.style as never, u.skin, "none", "", u.age), 0.05, u.owner, { all: true }), scale: 1.3, kind: "person", show: false, lift: 0 };
  }

  // ── blows ──

  /**
   * blow number k on a thing: where it lands is the same every time for the same thing and blow, so every screen
   * sees the same damage. The big pieces it touches split down towards the smallest size; the smallest ones at
   * the blow itself come off. Returns the pieces knocked off.
   */
  private blow(shell: Shell, pieces: Piece[], id: number, k: number, kind: Kind, cut?: Set<number>): Piece[] {
    const n = shell.centres.length / 3;
    if (!n) return [];
    const h = (a: number) => hash(id * 131 + k, a, 77);
    const low = KINDS[kind].low;
    let best = 0, by = low ? Infinity : -Infinity;
    const span = Math.max(0.01, shell.top - shell.bottom);
    for (let t = 0; t < (low ? 10 : 3); t++) {
      const q = Math.floor(h(t) * n);
      const y = shell.centres[q * 3 + 1]!;
      if (low ? y < by : y > by) { by = y; best = q; }
      // (a tree is chopped at the trunk: the first try low enough wins)
      if (low && y <= shell.bottom + span * 0.3) break;
    }
    const cx = shell.centres[best * 3]!, cy = shell.centres[best * 3 + 1]!, cz = shell.centres[best * 3 + 2]!;
    const R = shell.smin * KINDS[kind].reach * (0.8 + 0.5 * h(5));
    const keep: Piece[] = [];
    const gone: Piece[] = [];
    const todo = pieces.slice();
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i]!;
      // how far the blow's middle is from the cube
      const dx = Math.max(p.x - cx, 0, cx - (p.x + p.s)), dy = Math.max(p.y - cy, 0, cy - (p.y + p.s)), dz = Math.max(p.z - cz, 0, cz - (p.z + p.s));
      if (dx * dx + dy * dy + dz * dz > R * R) { keep.push(p); continue; }
      if (p.s > shell.smin * 1.01) { for (const c of split(p)) todo.push(c); continue; }
      const mx = p.x + p.s / 2 - cx, my = p.y + p.s / 2 - cy, mz = p.z + p.s / 2 - cz;
      if (mx * mx + my * my + mz * mz <= R * R) gone.push(p);
      else keep.push(p);
    }
    pieces.length = 0;
    for (const p of keep) pieces.push(p);
    if (cut) {
      // every smallest cube whose middle is in the blow is gone, whether it had surface in it or not
      const sm = shell.smin;
      for (let i = Math.floor((cx - R) / sm); i <= Math.floor((cx + R) / sm); i++)
        for (let j = Math.floor((cy - R) / sm); j <= Math.floor((cy + R) / sm); j++)
          for (let k2 = Math.floor((cz - R) / sm); k2 <= Math.floor((cz + R) / sm); k2++) {
            const mx = (i + 0.5) * sm - cx, my = (j + 0.5) * sm - cy, mz = (k2 + 0.5) * sm - cz;
            if (mx * mx + my * my + mz * mz <= R * R) cut.add(((i + 512) * 1024 + (j + 512)) * 1024 + (k2 + 512));
          }
    }
    return gone;
  }

  /**
   * a thing has taken `n` blows in all: make the ones it has not had yet, throw what comes off, and make its surface again.
   * `fly` is how many pieces to throw (0: none, when nobody can see it).
   */
  private hurtTo(tkey: string, kind: Kind, look: string, shell: Shell, at: Place, n: number, show: boolean, moving: boolean, fly: number, seed: number) {
    let t = this.things.get(tkey);
    if (t && t.look !== look) t = undefined;
    const fresh = !t;
    // (a few at a time, so a whole town under fire does not stall a frame)
    if (t && t.blows !== n && this.work >= 4) { t.seen = this.tick; return; }
    if (!t) {
      t = { look, shell, pieces: shell.pieces.slice(), blows: 0, show, moving, local: new Out(), world: new Out(), place: at, seen: this.tick, cut: new Set() };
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
    // (each thing gets a fair share of this frame's throws, spread over its blows, so the first one met cannot use them all)
    const left = Math.max(1, 4 - this.work + 1);
    const perBlow = Math.max(2, Math.min(fly, Math.floor(Math.min(this.budget, 360 / left) / Math.max(1, n - t.blows))));
    for (let k = t.blows; k < n; k++) {
      const gone = this.blow(shell, t.pieces, seed, k, kind, show ? t.cut : undefined);
      // (a thing met already hurt does not throw all its old blows again; only a first blow does)
      if ((!fresh || n === 1) && fly > 0) this.throwPieces(gone, at, perBlow, 1, kind === "building" ? RUBBLE : undefined);
    }
    t.blows = n;
    // (and whatever is left hanging in the air falls)
    if (show) this.collapse(t, at, (!fresh || n === 1) && fly > 0, kind === "building" ? RUBBLE : undefined);
    if (show) {
      this.surface(t);
      if (!moving) this.replace(t);
    }
    this.dirty = true;
  }

  /**
   * whatever is no longer held up by anything down to the ground falls: after a cut, find which of the thing is still
   * joined to the ground, and drop the rest (a canopy over a chopped trunk, a roof whose walls are gone).
   */
  private collapse(t: Thing, at: Place, fly: boolean, life?: number) {
    const sol = solidOf(t.shell), sm = t.shell.smin;
    const { cs, cnx, cny, cnz, cx0, cy0, cz0 } = sol;
    const cutAt = (i: number, j: number, k: number) => t.cut.has(((i + cx0 + 512) * 1024 + (j + cy0 + 512)) * 1024 + (k + cz0 + 512));
    const reached = new Uint8Array(cs.length);
    const stack: number[] = [];
    const at3 = (i: number, j: number, k: number) => (j * cnz + k) * cnx + i;
    const push = (i: number, j: number, k: number) => {
      if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) return;
      const q = at3(i, j, k);
      if (cs[q] && !reached[q] && !cutAt(i, j, k)) { reached[q] = 1; stack.push(q); }
    };
    for (let k = 0; k < cnz; k++) for (let i = 0; i < cnx; i++) push(i, sol.minj, k);
    while (stack.length) {
      const q = stack.pop()!, i = q % cnx, k = ((q / cnx) | 0) % cnz, j = (q / (cnx * cnz)) | 0;
      push(i + 1, j, k); push(i - 1, j, k); push(i, j + 1, k); push(i, j - 1, k); push(i, j, k + 1); push(i, j, k - 1);
    }
    const falling: Piece[] = [], keep: Piece[] = [];
    for (const p of t.pieces) {
      const i0 = Math.round(p.x / sm) - cx0, j0 = Math.round(p.y / sm) - cy0, k0 = Math.round(p.z / sm) - cz0, n = Math.max(1, Math.round(p.s / sm));
      let held = false, any = false;
      for (let j = j0; j < j0 + n && !held; j++)
        for (let k = k0; k < k0 + n && !held; k++)
          for (let i = i0; i < i0 + n; i++) {
            if (i < 0 || j < 0 || k < 0 || i >= cnx || j >= cny || k >= cnz) continue;
            const q = at3(i, j, k);
            if (reached[q]) { held = true; break; }
            if (cs[q] && !cutAt(i, j, k)) any = true;
          }
      // (a piece with none of the thing in it, only skin on its edge, goes with what it touches: it stays)
      if (!held && any) falling.push(p);
      else keep.push(p);
    }
    if (!falling.length) return;
    // what fell is cut away, so the cut is closed round it
    for (let k = 0; k < cnz; k++)
      for (let j = 0; j < cny; j++)
        for (let i = 0; i < cnx; i++) {
          const q = at3(i, j, k);
          if (cs[q] && !reached[q]) t.cut.add(((i + cx0 + 512) * 1024 + (j + cy0 + 512)) * 1024 + (k + cz0 + 512));
        }
    t.pieces = keep;
    if (fly) this.throwPieces(falling, at, 40, 0.25, life);
  }

  private surface(t: Thing) {
    t.local.n = 0;
    for (const p of t.pieces) {
      t.local.ensure(p.t.length);
      for (let i = 0; i < p.t.length; i++) t.local.data[t.local.n + i] = p.t[i]!;
      t.local.n += p.t.length;
    }
    // and the flat faces that close the cut, so what is cut shows solid
    if (t.cut.size) {
      const caps: number[] = [];
      capsOf(t.shell, t.cut, caps);
      t.local.ensure(caps.length);
      for (let i = 0; i < caps.length; i++) t.local.data[t.local.n + i] = caps[i]!;
      t.local.n += caps.length;
    }
  }

  /** a still thing's surface, in the world again */
  private replace(t: Thing) {
    t.world.n = 0;
    emitPlaced(t.local.data, t.local.n, t.place, t.world);
    this.dirty = true;
  }

  /** what is left of a thing falls apart: its pieces thrown from where it stood */
  private breakUp(tkey: string, shell: Shell, at: Place, want: number, power: number, fly: boolean, life?: number) {
    const t = this.things.get(tkey);
    if (fly) this.throwPieces(t?.pieces ?? shell.pieces, at, want, power, life);
    if (t) {
      this.things.delete(tkey);
      this.dirty = true;
    }
  }

  // ── making pieces fly ──

  /** throw pieces (made in the thing's own space) away from where it stands; `want` is the most that are thrown */
  private throwPieces(pieces: Piece[], at: Place, want: number, speed: number, life?: number, tilt?: { dx: number; dz: number; a: number }) {
    if (!pieces.length) return;
    const keep = Math.min(1, want / pieces.length);
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale;
    for (const p of pieces) {
      if (Math.random() > keep || !p.t.length || this.budget <= 0) continue;
      this.budget--;
      // into the world, around the piece's own middle
      const n = p.t.length / V;
      const w = new Float32Array(p.t.length);
      let mx = 0, my = 0, mz = 0;
      for (let i = 0; i < p.t.length; i += V) {
        const lx = p.t[i]! * s, lz = p.t[i + 2]! * s;
        let wx = lx * c + lz * sn, wy = p.t[i + 1]! * s, wz = -lx * sn + lz * c;
        if (tilt) [wx, wy, wz] = tipOver(wx, wy, wz, tilt.dx, tilt.dz, tilt.a);
        w[i] = at.x + wx; w[i + 1] = at.y + wy; w[i + 2] = at.z + wz;
        w[i + 3] = p.t[i + 3]!; w[i + 4] = p.t[i + 4]!; w[i + 5] = p.t[i + 5]!; w[i + 6] = p.t[i + 6]!;
        mx += w[i]!; my += w[i + 1]!; mz += w[i + 2]!;
      }
      mx /= n; my /= n; mz /= n;
      // (a piece thrown in place of several grows to match)
      const grow = Math.min(1.7, Math.cbrt(1 / keep));
      let r = 0;
      for (let i = 0; i < p.t.length; i += V) {
        w[i] = (w[i]! - mx) * grow; w[i + 1] = (w[i + 1]! - my) * grow; w[i + 2] = (w[i + 2]! - mz) * grow;
        r = Math.max(r, Math.abs(w[i]!), Math.abs(w[i + 1]!), Math.abs(w[i + 2]!));
      }
      this.fling(w, mx, my, mz, at.x, at.z, r, speed * rnd(0.7, 1.3), life === undefined ? undefined : life * rnd(0.92, 1.05));
    }
  }

  /** a piece thrown from a point: away from (fromX, fromZ) and up */
  private fling(t: Float32Array, x: number, y: number, z: number, fromX: number, fromZ: number, r: number, speed: number, life?: number) {
    if (this.bitTris + t.length / V / 3 > MAX_TRIS || this.bits.length >= MAX_BITS) {
      // the ones with the least time left give way (so a forest falling does not clear away a building's rubble)
      this.bits.sort((a, b) => a.life - a.age - (b.life - b.age));
      for (let i = 0; i < 120 && this.bits.length; i++) this.bitTris -= this.bits.shift()!.t.length / V / 3;
    }
    let dx = x - fromX, dz = z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d; dz /= d;
    const out = rnd(0.6, 2.4) * speed;
    this.bitTris += t.length / V / 3;
    this.bits.push({
      x, y, z, t, r, vx: dx * out + rnd(-0.8, 0.8) * speed, vz: dz * out + rnd(-0.8, 0.8) * speed, vy: rnd(1.4, 4.2) * speed,
      ay: rnd(0, 6.3), ax: rnd(0, 6.3), az: rnd(0, 6.3), wy: rnd(-7, 7), wx: rnd(-7, 7), wz: rnd(-7, 7),
      age: 0, life: life ?? rnd(3.2, 5.2), still: false, gen: 0,
    });
  }

  // ── watching the game ──

  private reset(sim: Sim) {
    this.sim = sim;
    this.bits.length = 0;
    this.falls.length = 0;
    this.felled.clear();
    this.bitTris = 0;
    this.bs.clear();
    this.us.clear();
    this.things.clear();
    this.hiddenKeys.clear();
    this.nodeMax.clear();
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
    this.budget = 360;
    this.view = r;
    // (the view moved: which hurt things are in it, and so drawn, changes)
    const o = this.seenView;
    if (Math.abs(r.x0 - o.x0) + Math.abs(r.x1 - o.x1) + Math.abs(r.z0 - o.z0) + Math.abs(r.z1 - o.z1) > 1.5) {
      this.seenView = { ...r };
      this.dirty = true;
    }
    // (the test panel can turn breaking off, to compare the speed)
    if ((window as unknown as { __voxSmooth?: boolean }).__voxSmooth === true) {
      if (this.things.size) { this.things.clear(); this.hiddenKeys.clear(); this.dirty = true; }
      if (this.dirty) this.rebuildHurt();
      this.step(dt);
      return;
    }
    const lead = sim.lead[p];
    const near = (x: number, z: number) => x > r.x0 - 1.5 && x < r.x1 + 1.5 && z > r.z0 - 1.5 && z < r.z1 + 1.5;
    this.watchBuildings(sim, p, lead, near);
    this.watchNodes(sim, p, near);
    if (this.felled.size) {
      // (a felled tree whose wood is gone, or that is not there any more, goes)
      const alive = new Set<number>();
      for (const n of sim.nodes) if (n.amount > 0) alive.add(n.id);
      for (const [id, f] of this.felled) if (!alive.has(id)) { this.nodeMax.delete(id); this.endFall(f, true); }
    }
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
      // a building that is built and has taken its first blow is drawn from its own pieces, with the blows taken out of it
      const n = Math.min(KINDS.building.max, Math.floor((1 - b.hp / max) / KINDS.building.step));
      const tkey = `b${b.id}`;
      if (b.progress >= 1 && b.kind !== "bridge" && b.kind !== "farm" && b.hp > 0 && n >= 1) {
        const at = this.placeOf(snap);
        const seen = near(at.x, at.z) && canSee(sim, p, at.x, at.z);
        const look = `${snap.kind}${snap.style}${snap.age}${snap.links}${snap.owner}`;
        this.hurtTo(tkey, "building", look, this.buildingShell(snap.kind, snap.style, snap.age, snap.links, snap.owner), at, n, true, false, seen ? (spec.wall ? 10 : 16) : 0, b.id);
      }
    }
    // things that are gone: a wall or building razed
    for (const [id, old] of this.bs) {
      if (now.has(id)) continue;
      const spec = BUILDINGS[old.kind];
      const at = this.placeOf(old);
      this.hiddenKeys.delete(`b${id}`);
      const razed = old.progress >= 1 && near(at.x, at.z) && canSee(sim, p, at.x, at.z) && old.kind !== "bridge" && old.kind !== "farm";
      this.breakUp(`b${id}`, this.buildingShell(old.kind, old.style, old.age, old.links, old.owner), at, spec.wall ? 60 : Math.min(200, 60 + spec.w * spec.h * 12), spec.wall ? 1.1 : 1.25, razed, RUBBLE);
    }
    this.bs = now;
  }

  /** where a building stands: the middle of its tiles, on the lie of the land (walls on the flat), and which way it faces */
  private placeOf(b: BSnap): Place {
    const spec = BUILDINGS[b.kind];
    if (b.by === undefined) b.by = spec.wall || spec.bridge ? 0 : this.groundOf(b.tx, b.ty, spec.w, spec.h);
    return { x: b.tx + spec.w / 2, y: b.by, z: b.ty + spec.h / 2, yaw: spec.wall || spec.bridge ? 0 : topHalf(b.owner) ? Math.PI : 0, scale: 1 };
  }

  /**
   * which hurt things are drawn from pieces: only those in view, nearest the middle of the screen first, up to a budget
   * of triangles; the rest (out of view, or too many at once) are drawn whole, as the shared models.
   */
  private rebuildHurt() {
    this.dirty = false;
    const out = this.hurtOut;
    out.n = 0;
    this.hiddenKeys.clear();
    const v = this.view;
    const cx = (v.x0 + v.x1) / 2, cz = (v.z0 + v.z1) / 2;
    const list: [number, string, Thing][] = [];
    for (const [k, t] of this.things) {
      if (!t.show || !t.blows) continue;
      const m = 3;
      const x = t.place.x, z = t.place.z;
      if (x < v.x0 - m || x > v.x1 + m || z < v.z0 - m || z > v.z1 + m) continue;
      list.push([Math.hypot(x - cx, z - cz), k, t]);
    }
    list.sort((a, b) => a[0] - b[0]);
    let tris = 0;
    for (const [, k, t] of list) {
      const n = t.moving ? t.local.n : t.world.n;
      if (tris + n / V / 3 > HURT_TRIS) continue;
      tris += n / V / 3;
      this.hiddenKeys.add(k);
      if (t.moving) continue;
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

  /** trees, bushes, gold and stone: each load someone takes knocks a few pieces off, and what is left falls when it is used up */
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
      const shell = wood ? this.treeShell(t) : this.nodeShell(kind, v);
      const at: Place = wood ? { x, y, z, yaw, scale: (0.85 + hash(n.x, n.y, 5) * 0.35) * grow } : { x, y, z, yaw, scale: (0.75 + 0.45 * Math.min(1, n.amount / full)) * grow };
      // a felled tree lies there while it is cut up for wood, getting smaller as the wood goes
      const fl = this.felled.get(n.id);
      if (fl) {
        fl.size = 0.4 + 0.6 * Math.min(1, n.amount / (max * 0.5));
        if (was && see && n.amount < prev - 0.01) this.chipFall(fl);
        continue;
      }
      if (n.amount <= 0) {
        this.hiddenKeys.delete(tkey);
        this.nodeMax.delete(n.id);
        // used up: a tree goes over, away from whoever was at it; anything else falls apart (only when it was just seen going)
        if (wood && was && prev > 0 && see && this.falls.length < 10) this.topple(tkey, shell, at, this.awayFrom(sim, n.x + 0.5, n.y + 0.5, hash(n.x, n.y, 6) * 6.3));
        else this.breakUp(tkey, shell, at, wood ? 70 : 40, wood ? 1.1 : 1, was && prev > 0 && see);
        continue;
      }
      // every bite someone takes knocks a chip off
      if (was && see && n.amount < prev - 0.01) this.chip(this.things.get(tkey)?.pieces ?? shell.pieces, shell, at, wood);
      // half the wood gone: it is cut down, and goes over, away from whoever was at it
      if (wood && was && see && n.amount <= max * 0.5 && this.falls.length < 10) {
        this.topple(tkey, shell, at, this.awayFrom(sim, n.x + 0.5, n.y + 0.5, hash(n.x, n.y, 6) * 6.3), n.id);
        continue;
      }
      const k = wood ? "tree" : "rock";
      const nb = Math.min(KINDS[k].max, Math.floor((1 - n.amount / max) / KINDS[k].step));
      if (nb >= 1 && was) {
        this.hurtTo(tkey, k, wood ? `t${t}` : `${kind}${v}`, shell, at, nb, true, false, see ? 3 : 0, n.id);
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
      const info = this.unitShell(snap);
      const at = this.unitPlace(snap, info);
      const look = `${u.kind}${snap.style}${snap.skin}${age}`;
      this.hurtTo(tkey, info.kind, look, info.shell, at, n, info.show, info.show, info.show ? 10 : 3, u.id);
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

  /** a unit falls: what it still has of its pieces flies, big chunks first */
  private unitBurst(sim: Sim, p: PlayerId, u: USnap, near: (x: number, z: number) => boolean) {
    const seen = near(u.x, u.y) && canSee(sim, p, u.x, u.y);
    const info = this.unitShell(u);
    const naval = !!UNITS[u.kind].naval;
    this.hiddenKeys.delete(`u${u.id}`);
    this.breakUp(`u${u.id}`, info.shell, this.unitPlace(u, info), naval ? 70 : u.kind === "rider" ? 40 : u.kind === "ram" ? 50 : 26, naval ? 0.9 : 0.8, seen);
  }

  /** a chip off a tree's trunk (or a rock): one small cube of its surface, thrown */
  private chip(pieces: Piece[], shell: Shell, at: Place, low: boolean) {
    const span = Math.max(0.01, shell.top - shell.bottom);
    const cand = low ? pieces.filter((p) => p.y < shell.bottom + span * 0.4) : pieces;
    const list = cand.length ? cand : pieces;
    if (!list.length) return;
    const kids = split(list[Math.floor(Math.random() * list.length)]!);
    if (!kids.length) return;
    this.throwPieces([kids[Math.floor(Math.random() * kids.length)]!], at, 1, 0.7, rnd(1.6, 2.6));
  }

  /** which way a tree goes over: away from the nearest person at it, else any way */
  private awayFrom(sim: Sim, x: number, z: number, fallback: number) {
    let best = 2.5, ang = fallback;
    for (const u of sim.units) {
      const d = Math.hypot(u.x - x, u.y - z);
      if (d < best) { best = d; ang = Math.atan2(x - u.x, z - u.y); }
    }
    return ang;
  }

  /** a tree is cut down: the whole of what is left tips over about its foot */
  private topple(tkey: string, shell: Shell, at: Place, dir: number, node?: number) {
    const t = this.things.get(tkey);
    const pieces = t?.pieces ?? shell.pieces;
    let len = 0;
    for (const p of pieces) len += p.t.length;
    const w = new Float32Array(len);
    const c = Math.cos(at.yaw), sn = Math.sin(at.yaw), s = at.scale;
    let o = 0;
    for (const p of pieces)
      for (let i = 0; i < p.t.length; i += V) {
        const lx = p.t[i]! * s, lz = p.t[i + 2]! * s;
        w[o] = lx * c + lz * sn; w[o + 1] = p.t[i + 1]! * s; w[o + 2] = -lx * sn + lz * c;
        w[o + 3] = p.t[i + 3]!; w[o + 4] = p.t[i + 4]!; w[o + 5] = p.t[i + 5]!; w[o + 6] = p.t[i + 6]!;
        o += V;
      }
    const f: Fall = { t: w, x: at.x, y: at.y, z: at.z, dx: Math.sin(dir), dz: Math.cos(dir), ang: 0, age: 0, landed: false, pieces, at, life: node === undefined ? 9 : Infinity, node, size: 1 };
    this.falls.push(f);
    if (node !== undefined) this.felled.set(node, f);
    if (t) {
      this.things.delete(tkey);
      this.dirty = true;
    }
  }

  /** the wood of a fallen tree is all taken: what is left of it breaks up and goes */
  private endFall(f: Fall, seen: boolean) {
    if (f.node !== undefined) this.felled.delete(f.node);
    if (seen && f.landed) this.throwPieces(f.pieces.filter((p) => p.y > 0.2), f.at, 14, 0.5, 3, { dx: f.dx, dz: f.dz, a: 1.5 });
    f.life = f.age + 0.8;
  }

  /** a chip off a fallen tree as it is cut up */
  private chipFall(f: Fall) {
    const p = f.pieces[Math.floor(Math.random() * f.pieces.length)];
    if (!p) return;
    const kids = split(p);
    if (!kids.length) return;
    this.throwPieces([kids[Math.floor(Math.random() * kids.length)]!], f.at, 1, 0.6, rnd(1.6, 2.6), { dx: f.dx, dz: f.dz, a: f.ang });
  }

  private stepFalls(dt: number) {
    for (const f of this.falls) {
      f.age += dt;
      // slow to start, then it goes
      if (!f.landed) {
        f.ang = Math.min(1.5, 0.5 * 2.4 * f.age * f.age);
        if (f.ang >= 1.5) {
          f.landed = true;
          // it hits the ground: the top of it bursts into pieces
          const top = f.pieces.filter((p) => p.y > 0.3);
          this.throwPieces(top, f.at, 16, 0.55, 3.5, { dx: f.dx, dz: f.dz, a: 1.5 });
        }
      }
    }
    this.falls = this.falls.filter((f) => f.age < f.life);
  }

  // ── flying about ──

  /** a piece that lands hard breaks in two across its long way, and the halves fly on */
  private breakBit(b: Bit, out: Bit[]) {
    const t = b.t;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < t.length; i += V) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, t[i + a]!); hi[a] = Math.max(hi[a]!, t[i + a]!); }
    let axis = 0;
    for (let a = 1; a < 3; a++) if (hi[a]! - lo[a]! > hi[axis]! - lo[axis]!) axis = a;
    const mid = (lo[axis]! + hi[axis]!) / 2;
    const flat = Array.from(t);
    const halves = [clipToHalf(flat, axis, mid, true), clipToHalf(flat, axis, mid, false)];
    if (halves[0]!.length < V * 3 || halves[1]!.length < V * 3) return false;
    const off = [0, 0, 0];
    halves.forEach((h, i) => {
      // each half around its own middle
      let mx = 0, my = 0, mz = 0;
      const n = h.length / V;
      for (let k = 0; k < h.length; k += V) { mx += h[k]!; my += h[k + 1]!; mz += h[k + 2]!; }
      mx /= n; my /= n; mz /= n;
      let r = 0;
      const w = new Float32Array(h.length);
      for (let k = 0; k < h.length; k += V) {
        w[k] = h[k]! - mx; w[k + 1] = h[k + 1]! - my; w[k + 2] = h[k + 2]! - mz;
        w[k + 3] = h[k + 3]!; w[k + 4] = h[k + 4]!; w[k + 5] = h[k + 5]!; w[k + 6] = h[k + 6]!;
        r = Math.max(r, Math.abs(w[k]!), Math.abs(w[k + 1]!), Math.abs(w[k + 2]!));
      }
      turn(b, mx, my, mz, off);
      out.push({ ...b, t: w, r, x: b.x + off[0]!, y: b.y + off[1]!, z: b.z + off[2]!, vx: b.vx + (i ? 1 : -1) * rnd(0.3, 1.2), vz: b.vz + (i ? -1 : 1) * rnd(0.3, 1.2), vy: Math.abs(b.vy) * 0.5, wy: rnd(-8, 8), wx: rnd(-8, 8), gen: b.gen + 1 });
    });
    this.bitTris += b.t.length / V / 3;
    return true;
  }

  private step(dt: number) {
    if (dt <= 0) return;
    this.stepFalls(dt);
    const bits = this.bits;
    const n0 = bits.length;
    const next: Bit[] = [];
    for (let i = 0; i < n0; i++) {
      const b = bits[i]!;
      b.age += dt;
      if (b.age >= b.life) { this.bitTris -= b.t.length / V / 3; continue; }
      if (!b.still) {
        b.vy -= GRAVITY * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        b.ay += b.wy * dt; b.ax += b.wx * dt; b.az += b.wz * dt;
        let ground = heightAt(b.x, b.z);
        const wet = ground < WATER_Y;
        if (wet) ground = WATER_Y - 0.04;
        const low = ground + b.r * 0.6;
        if (b.y < low) {
          b.y = low;
          if (wet) {
            // into the water: it sinks and is gone
            b.vx *= 0.2; b.vz *= 0.2; b.vy = -0.4; b.life = Math.min(b.life, b.age + 0.5);
          } else if (Math.abs(b.vy) < 1.2) {
            b.still = true; b.vx = b.vy = b.vz = 0;
            b.wy = b.wx = b.wz = 0;
          } else {
            if (Math.abs(b.vy) > 2.2 && b.r > 0.05 && b.gen < 3 && b.t.length / V >= 6 && this.bitTris < MAX_TRIS - 600) {
              const halves: Bit[] = [];
              if (this.breakBit(b, halves)) {
                this.bitTris -= b.t.length / V / 3;
                for (const h of halves) { h.vy = -h.vy; next.push(h); }
                continue;
              }
            }
            b.vy = -b.vy * 0.4; b.vx *= 0.65; b.vz *= 0.65;
            b.wy *= 0.6; b.wx *= 0.6; b.wz *= 0.6;
          }
        }
      }
      next.push(b);
    }
    this.bits = next;
  }

  /** the pieces in flight, and the boats' surface (which moves), ready to draw (call after update) */
  flyingGeometry() {
    const out = this.dust;
    out.n = 0;
    for (const [k, t] of this.things) if (t.show && t.moving && t.blows && this.hiddenKeys.has(k)) emitPlaced(t.local.data, t.local.n, t.place, out);
    const vw = this.view, vm = 2;
    const inside = (x: number, z: number) => x > vw.x0 - vm && x < vw.x1 + vm && z > vw.z0 - vm && z < vw.z1 + vm;
    for (const f of this.falls) {
      if (!inside(f.x, f.z)) continue;
      const left = f.life - f.age;
      const k = (left < 0.8 ? Math.max(0, left / 0.8) : 1) * f.size;
      if (k <= 0.02) continue;
      out.ensure(f.t.length);
      const d = out.data;
      let j = out.n;
      const lift = 0.2 * Math.sin(f.ang);
      for (let i = 0; i < f.t.length; i += V) {
        const [x, y, z] = tipOver(f.t[i]! * k, f.t[i + 1]! * k, f.t[i + 2]! * k, f.dx, f.dz, f.ang);
        d[j] = f.x + x; d[j + 1] = f.y + y + lift * k; d[j + 2] = f.z + z;
        d[j + 3] = f.t[i + 3]!; d[j + 4] = f.t[i + 4]!; d[j + 5] = f.t[i + 5]!; d[j + 6] = f.t[i + 6]!; d[j + 7] = 0;
        j += V;
      }
      out.n = j;
    }
    const o = [0, 0, 0];
    for (const b of this.bits) {
      if (!inside(b.x, b.z)) continue;
      const left = b.life - b.age;
      const k = left < 0.8 ? Math.max(0, left / 0.8) : 1;
      if (k <= 0.02) continue;
      out.ensure(b.t.length);
      const d = out.data;
      let j = out.n;
      for (let i = 0; i < b.t.length; i += V) {
        turn(b, b.t[i]! * k, b.t[i + 1]! * k, b.t[i + 2]! * k, o);
        d[j] = b.x + o[0]!; d[j + 1] = b.y + o[1]!; d[j + 2] = b.z + o[2]!;
        d[j + 3] = b.t[i + 3]!; d[j + 4] = b.t[i + 4]!; d[j + 5] = b.t[i + 5]!; d[j + 6] = b.t[i + 6]!; d[j + 7] = 0;
        j += V;
      }
      out.n = j;
    }
    return { data: out.data, floats: out.n, verts: out.verts };
  }

  /** the surface of the hurt things that stand still (buildings, trees, rocks) */
  wallGeometry() {
    return { data: this.hurtOut.data, floats: this.hurtOut.n, verts: this.hurtOut.verts };
  }
}

/** the part of a flat triangle list on one side of a plane */
function clipToHalf(tris: number[], axis: number, at: number, keepLow: boolean): number[] {
  const out: number[] = [];
  for (let t = 0; t + V * 3 <= tris.length; t += V * 3) {
    let poly: number[][] = [0, 1, 2].map((k) => tris.slice(t + V * k, t + V * k + V));
    poly = clipPoly(poly, axis, at, keepLow);
    if (poly.length >= 3) fan(poly, out);
  }
  return out;
}
