/**
 * Soft shading for people: rounded forms are lit as if they were round, so cheeks, sleeves and curls read as smooth
 * shapes instead of patchworks of flat facets, with no more triangles than before. Real edges (a hat's brim, a cuff,
 * a sole) stay crisp.
 *
 * `softNormals(mesh)` gives each corner of a mesh (7 floats a corner) the mean of the facets that meet there within 75°
 * of its own. The normal travels in the mesh's alpha, so the format does not change: a smooth thing's alpha is 41 (see
 * the viewer's vertex shader); a soft one's is 41 plus a fraction under a half, the normal folded onto a square
 * (octahedral, 8 bits a side). Whatever does not know about it still sees 41. The shaders unfold it with SOFT_GLSL.
 */
const CREASE = 0.26; // cos 75°: facets that turn more than this from each other meet in an edge
/** 2^-17: the smallest step the fraction is counted in (a float near 41 holds it exactly) */
const STEP = 1 / 131072;

/** where a pattern laid on a surface sits (lowmesh.ts `stamp`): the triangle under each of its triangles, and each
 * corner's share of that triangle's corners, so the pattern is lit exactly as what it lies on */
export type Laid = Map<number, { tri: number; w: number[] }>;
const LAID = new WeakMap<object, Laid>(), NORMALS = new WeakMap<object, Float32Array>();
export const setLaid = (mesh: Float32Array, l: Laid | undefined) => { if (l?.size) LAID.set(mesh, l); };
export const laidOf = (mesh: Float32Array) => LAID.get(mesh);
/** another copy of a mesh (turned, or in another format) brings its own normals */
export const setNormals = (mesh: object, n: Float32Array) => { NORMALS.set(mesh, n); };
/** the normals already worked out for a mesh, if any */
export const normalsOf = (mesh: object) => NORMALS.get(mesh);

/** a mesh's corner normals (3 numbers each), worked out once */
export function softNormals(m: Float32Array): Float32Array {
  const had = NORMALS.get(m); if (had) return had;
  const V = m.length / 7, T = V / 3, out = new Float32Array(V * 3), face = new Float32Array(T * 3), ang = new Float32Array(V), laid = LAID.get(m);
  const next = new Int32Array(V).fill(-1), first = new Map<number, number>(), key = new Float64Array(V);
  for (let t = 0; t < T; t++) {
    const a = t * 21, b = a + 7, c = a + 14;
    const ux = m[b]! - m[a]!, uy = m[b + 1]! - m[a + 1]!, uz = m[b + 2]! - m[a + 2]!, vx = m[c]! - m[a]!, vy = m[c + 1]! - m[a + 1]!, vz = m[c + 2]! - m[a + 2]!;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    face[t * 3] = nx / l; face[t * 3 + 1] = ny / l; face[t * 3 + 2] = nz / l;
    if (laid?.has(t)) continue; // (a pattern does not bend the surface under it)
    const wx = vx - ux, wy = vy - uy, wz = vz - uz, U = Math.hypot(ux, uy, uz) || 1, W = Math.hypot(vx, vy, vz) || 1, X = Math.hypot(wx, wy, wz) || 1;
    const A = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy + uz * vz) / (U * W)))), B = Math.acos(Math.max(-1, Math.min(1, -(ux * wx + uy * wy + uz * wz) / (U * X))));
    ang[t * 3] = A; ang[t * 3 + 1] = B; ang[t * 3 + 2] = Math.max(0, Math.PI - A - B);
    for (let k = 0; k < 3; k++) { // the corners that meet at one point, chained (to a tenth of a millimetre)
      const v = t * 3 + k, p = v * 7, id = (Math.round(m[p]! * 1e4) + 40000) * 6.4e9 + (Math.round(m[p + 1]! * 1e4) + 40000) * 8e4 + Math.round(m[p + 2]! * 1e4) + 40000;
      key[v] = id; next[v] = first.get(id) ?? -1; first.set(id, v);
    }
  }
  for (let v = 0; v < V; v++) {
    const t = (v / 3) | 0; if (laid?.has(t)) continue;
    const fx = face[t * 3]!, fy = face[t * 3 + 1]!, fz = face[t * 3 + 2]!; let x = 0, y = 0, z = 0;
    for (let o = first.get(key[v]!) ?? -1; o >= 0; o = next[o]!) {
      const s = ((o / 3) | 0) * 3, gx = face[s]!, gy = face[s + 1]!, gz = face[s + 2]!;
      if (gx * fx + gy * fy + gz * fz > CREASE) { const w = ang[o]!; x += gx * w; y += gy * w; z += gz * w; }
    }
    const l = Math.hypot(x, y, z);
    if (l > 1e-6) { out[v * 3] = x / l; out[v * 3 + 1] = y / l; out[v * 3 + 2] = z / l; } else { out[v * 3] = fx; out[v * 3 + 1] = fy; out[v * 3 + 2] = fz; }
  }
  if (laid) for (const [t, q] of laid) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) out[(t * 3 + k) * 3 + a] = out[q.tri * 9 + a]! * q.w[k * 3]! + out[q.tri * 9 + 3 + a]! * q.w[k * 3 + 1]! + out[q.tri * 9 + 6 + a]! * q.w[k * 3 + 2]!;
  NORMALS.set(m, out);
  return out;
}

/** turn some of a finished mesh's normals: where two parts of one garment meet (trouser legs and seat) both are lit as
 * one surface, so the join does not show */
export function bendNormals(m: Float32Array, f: (p: [number, number, number], n: [number, number, number], corner: number) => [number, number, number] | null) {
  const n = softNormals(m);
  for (let v = 0; v < n.length / 3; v++) {
    const q = f([m[v * 7]!, m[v * 7 + 1]!, m[v * 7 + 2]!], [n[v * 3]!, n[v * 3 + 1]!, n[v * 3 + 2]!], v); if (!q) continue;
    const l = Math.hypot(q[0], q[1], q[2]) || 1; n[v * 3] = q[0] / l; n[v * 3 + 1] = q[1] / l; n[v * 3 + 2] = q[2] / l;
  }
  return m;
}

/** a mesh's different normals (a round form's corners share them, about five to one) and which one each corner has: what
 * is worked out again every frame is each normal once, not each corner */
export type Facing = { n: Float32Array; at: Uint16Array };
const FACING = new WeakMap<Float32Array, Facing>();
export function facing(normals: Float32Array): Facing {
  const had = FACING.get(normals); if (had) return had;
  const seen = new Map<number, number>(), n: number[] = [], at = new Uint16Array(normals.length / 3);
  for (let i = 0; i < at.length; i++) {
    const x = normals[i * 3]!, y = normals[i * 3 + 1]!, z = normals[i * 3 + 2]!, k = Math.round(x * 400) * 1e6 + Math.round(y * 400) * 1e3 + Math.round(z * 400); let q = seen.get(k);
    if (q === undefined) { q = n.length / 3; seen.set(k, q); n.push(x, y, z); }
    at[i] = q;
  }
  const f = { n: Float32Array.from(n), at }; FACING.set(normals, f);
  return f;
}
let turned = new Float32Array(4096);
/** write the alphas of a mesh's corners, its normals turned by the rotation `m` (column-major, any scale), into `out`
 * (7 floats a corner) from the corner at `from`; `more` is added to each (36 for a thing that rides the swell: alpha 77) */
export function writeSoft(normals: Float32Array, m: readonly number[], out: Float32Array | number[], from: number, more = 0) {
  const { n, at } = facing(normals), c = n.length / 3; if (turned.length < c) turned = new Float32Array(c * 2);
  const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = m as [number, number, number, number, number, number, number, number, number];
  for (let i = 0, k = 0; i < c; i++, k += 3) { const x = n[k]!, y = n[k + 1]!, z = n[k + 2]!; turned[i] = softAlpha(a0 * x + b0 * y + c0 * z, a1 * x + b1 * y + c1 * z, a2 * x + b2 * y + c2 * z); }
  for (let i = 0, q = from + 6; i < at.length; i++, q += 7) out[q] = turned[at[i]!]! + more;
}

/** the alpha of a corner facing (x, y, z), of any length */
export function softAlpha(x: number, y: number, z: number): number {
  const s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) + 1e-9); let u = x * s, v = z * s;
  if (y < 0) { const a = (1 - Math.abs(v)) * (u < 0 ? -1 : 1); v = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); u = a; }
  return 41 + (1 + ((u * 127 + 127.5) | 0) + 256 * ((v * 127 + 127.5) | 0)) * STEP;
}
/** `bool soft(alpha - 40, n)`: whether a corner carries a normal, and the normal */
export const SOFT_GLSL = `
bool softNormal(float a, out vec3 n) {
  n = vec3(0.0); if (a <= 1.0 || a >= 1.5) return false;
  float q = floor((a - 1.0) * 131072.0 + 0.5) - 1.0; vec2 e = (vec2(mod(q, 256.0), floor(q / 256.0)) - 127.0) / 127.0;
  n = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if (n.y < 0.0) n.xz = (1.0 - abs(n.zx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.z < 0.0 ? -1.0 : 1.0);
  n = normalize(n); return true;
}`;
