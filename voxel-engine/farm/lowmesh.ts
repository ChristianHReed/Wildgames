/**
 * A small low-poly modelling kit for people (looks.ts): lofts, sheets and a knife.
 *
 * Everything is a closed, flat-coloured triangle mesh built from rings, the way the low-poly character tutorials do it:
 * a limb is a loft of 8 to 10 sides, a hat is a turned profile, hair and beards are sheets grown from the head's own
 * surface. Patterns (an eye, a bib, a pocket) are laid on with `stamp`: the outline is cut to the surface's own facets and
 * stands 2 mm proud, so it costs only its own few triangles and never flickers. `slice` cuts the surface itself where a
 * colour changes all the way round (a hem).
 */
import { setLaid, type Laid } from "./soft";

export type RGB = readonly [number, number, number];
export type V3 = [number, number, number];
export type V2 = [number, number];

export const hx = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const shade = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const sq = (v: number) => v * v;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const rad = (d: number) => (d * Math.PI) / 180;
/** a value read off a table of [x, value] points (straight lines between them) */
export function along(pts: readonly (readonly [number, number])[], x: number) {
  if (x <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i]![0]) { const [x0, a] = pts[i - 1]!, [x1, b] = pts[i]!; return a + ((b - a) * (x - x0)) / (x1 - x0); }
  return pts[pts.length - 1]![1];
}
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mid = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** a point at angle `a` (0 = the front, −z; + turns to +x) of a rounded box or oval: half width, front and back depth,
 * and how square it is (2 = an oval, 3+ = a rounded box) */
export function oval(a: number, w: number, front: number, back = front, n = 2): V2 {
  const s = Math.sin(a), c = Math.cos(a), r = Math.pow(Math.abs(s) ** n + Math.abs(c) ** n, -1 / n);
  return [w * s * r, -(c > 0 ? front : back) * c * r];
}

export class Low {
  /** 12 numbers a triangle: three corners, one colour */
  t: number[] = [];
  get count() { return this.t.length / 12; }

  tri(a: V3, b: V3, c: V3, k: RGB) {
    const n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(n[0], n[1], n[2]) < 1e-7) return; // (a sliver: nothing to see)
    this.t.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], k[0], k[1], k[2]);
  }
  /** four corners in order, split along the shorter diagonal (a bent quad then folds the way it looks best) */
  quad(a: V3, b: V3, c: V3, d: V3, k: RGB) {
    const ac = Math.hypot(...sub(a, c)), bd = Math.hypot(...sub(b, d));
    if (ac < bd - 1e-6 || (Math.abs(ac - bd) <= 1e-6 && a[0] + c[0] >= b[0] + d[0])) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
    else { this.tri(a, b, d, k); this.tri(b, c, d, k); }
  }
  add(...o: (Low | null | undefined)[]) {
    for (const m of o) if (m) { const n = this.count; for (const [t, q] of m.on) this.on.set(t + n, { tri: q.tri + n, w: q.w }); for (const [t, g] of m.tones) this.tones.set(t + n, g); for (let i = 0; i < m.t.length; i++) this.t.push(m.t[i]!); }
    return this;
  }
  /** a shade over the finished mesh that changes smoothly from corner to corner (roots darker than tips, warm cheeks):
   * `f` gives what to multiply the colour by at a point. The last thing done to a piece: move it afterwards if need be, but
   * do not slice, recolour or stamp it */
  wash(f: (p: V3) => number | RGB) {
    const t = this.t;
    for (let i = 0; i < t.length; i += 12) {
      const tri = i / 12, g = this.tones.get(tri) ?? [1, 1, 1, 1, 1, 1, 1, 1, 1];
      for (let k = 0; k < 9; k += 3) { const v = f([t[i + k]!, t[i + k + 1]!, t[i + k + 2]!]); for (let a = 0; a < 3; a++) g[k + a] = g[k + a]! * (typeof v === "number" ? v : v[a]!); }
      this.tones.set(tri, g);
    }
    return this;
  }
  private tones = new Map<number, number[]>();
  /** what each triangle of a pattern lies on (soft.ts: it is lit as the surface under it) */
  private on: Laid = new Map();

  /** face outward: a closed mesh wound inside out has a negative volume, so turn it round */
  solid() {
    const t = this.t; let v = 0;
    const o = [t[0] ?? 0, t[1] ?? 0, t[2] ?? 0];
    for (let i = 0; i < t.length; i += 12) {
      const a: V3 = [t[i]! - o[0]!, t[i + 1]! - o[1]!, t[i + 2]! - o[2]!], b: V3 = [t[i + 3]! - o[0]!, t[i + 4]! - o[1]!, t[i + 5]! - o[2]!], c: V3 = [t[i + 6]! - o[0]!, t[i + 7]! - o[1]!, t[i + 8]! - o[2]!];
      const n = cross(b, c); v += a[0] * n[0] + a[1] * n[1] + a[2] * n[2];
    }
    if (v < 0) this.flip();
    return this;
  }
  private flip() { const t = this.t; for (let i = 0; i < t.length; i += 12) for (let k = 0; k < 3; k++) { const s = t[i + 3 + k]!; t[i + 3 + k] = t[i + 6 + k]!; t[i + 6 + k] = s; } }

  /** move every corner */
  move(f: (p: V3) => V3) {
    const t = this.t;
    for (let i = 0; i < t.length; i += 12) for (let k = 0; k < 9; k += 3) { const p = f([t[i + k]!, t[i + k + 1]!, t[i + k + 2]!]); t[i + k] = p[0]; t[i + k + 1] = p[1]; t[i + k + 2] = p[2]; }
    return this;
  }
  shift(x: number, y: number, z: number) { return this.move((p) => [p[0] + x, p[1] + y, p[2] + z]); }
  /** tilt about the x axis through (y, z): + leans the front (−z) up */
  tilt(a: number, y: number, z: number) { const c = Math.cos(a), s = Math.sin(a); return this.move((p) => [p[0], y + (p[1] - y) * c - (p[2] - z) * s, z + (p[1] - y) * s + (p[2] - z) * c]); }
  /** lean sideways about the z axis through (x, y): + leans the +x side up */
  lean(a: number, x: number, y: number) { const c = Math.cos(a), s = Math.sin(a); return this.move((p) => [x + (p[0] - x) * c - (p[1] - y) * s, y + (p[0] - x) * s + (p[1] - y) * c, p[2]]); }
  /** the mirror image across x = 0 */
  mirrored() {
    const m = new Low(); m.t = this.t.slice(); m.move((p) => [-p[0], p[1], p[2]]); m.flip();
    for (const [t, g] of this.tones) m.tones.set(t, [g[0]!, g[1]!, g[2]!, g[6]!, g[7]!, g[8]!, g[3]!, g[4]!, g[5]!]);
    const turn = (w: number[]) => [0, 2, 1].flatMap((k) => [w[k * 3]!, w[k * 3 + 2]!, w[k * 3 + 1]!]); // (each triangle's last two corners changed places)
    for (const [t, q] of this.on) m.on.set(t, { tri: q.tri, w: turn(q.w) });
    return m;
  }

  /** recolour triangles by their middle and facing (null: leave it) */
  colour(f: (c: V3, n: V3) => RGB | null) {
    const t = this.t;
    for (let i = 0; i < t.length; i += 12) {
      const [a, b, c] = this.corners(i), k = f([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], norm(cross(sub(b, a), sub(c, a))));
      if (k) { t[i + 9] = k[0]; t[i + 10] = k[1]; t[i + 11] = k[2]; }
    }
    return this;
  }
  private corners(i: number): [V3, V3, V3] { const t = this.t; return [[t[i]!, t[i + 1]!, t[i + 2]!], [t[i + 3]!, t[i + 4]!, t[i + 5]!], [t[i + 6]!, t[i + 7]!, t[i + 8]!]]; }

  /** cut every triangle along planes (d(p) = 0; d must be straight-line), so a colour can change there */
  slice(...planes: ((p: V3) => number)[]) {
    for (const d of planes) {
      const old = this.t, out = new Low();
      for (let i = 0; i < old.length; i += 12) {
        const P = this.corners(i), D = P.map(d), k: RGB = [old[i + 9]!, old[i + 10]!, old[i + 11]!];
        if (D.every((v) => v >= -1e-6) || D.every((v) => v <= 1e-6)) { for (let q = 0; q < 12; q++) out.t.push(old[i + q]!); continue; }
        const [a, b] = split(P, D); fan(out, a, k); fan(out, b, k);
      }
      this.t = out.t;
    }
    return this;
  }
  /** how many numbers of `t` are the surface itself (what comes after are the patterns laid on it) */
  private base = -1;
  private laid: { lo: V3; hi: V3; n: V3; at: number }[] = [];
  /** lay a convex outline onto the surface, 2 mm proud of it, following its facets: `proj` flattens a point to the
   * outline's plane, `ok` picks the faces it may land on (by their facing and middle). One laid over another stands a
   * little prouder still, so no two ever share a plane (that would flicker). Slice and colour before stamping */
  stamp(poly: V2[], k: RGB, proj: (p: V3) => V2, ok: (n: V3, c: V3) => boolean) { return this.stampAll([poly], k, proj, ok); }
  /** several outlines side by side as one pattern, all at one height (the strips of a line) */
  private stampAll(polys: V2[][], k: RGB, proj: (p: V3) => V2, ok: (n: V3, c: V3) => boolean) {
    if (this.base < 0) this.base = this.t.length;
    const turned = polys.map((poly) => { let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i]!, b = poly[(i + 1) % poly.length]!; area += a[0] * b[1] - a[1] * b[0]; } return area < 0 ? [...poly].reverse() : poly; });
    const got: { p: V3[]; n: V3; c: [V3, V3, V3]; tri: number }[] = [], N = this.smooth(), box = (q: V2[]) => [Math.min(...q.map((v) => v[0])), Math.max(...q.map((v) => v[0])), Math.min(...q.map((v) => v[1])), Math.max(...q.map((v) => v[1]))] as const, edges = turned.map(box);
    this.facets.forEach(({ P, n, c }, tri) => {
      if (!ok(n, c)) return;
      const p0 = proj(P[0]), p1 = proj(P[1]), p2 = proj(P[2]), x0 = Math.min(p0[0], p1[0], p2[0]), x1 = Math.max(p0[0], p1[0], p2[0]), y0 = Math.min(p0[1], p1[1], p2[1]), y1 = Math.max(p0[1], p1[1], p2[1]);
      turned.forEach((pl, at) => {
        const e0 = edges[at]!; if (x1 < e0[0] || x0 > e0[1] || y1 < e0[2] || y0 > e0[3]) return; // (nowhere near this facet)
        let inside: V3[] = P;
        for (let e = 0; e < pl.length && inside.length > 2; e++) {
          const a = pl[e]!, b = pl[(e + 1) % pl.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          const D = inside.map((p) => { const q = proj(p); return ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l; });
          if (D.every((v) => v >= -1e-6)) continue;
          inside = D.every((v) => v <= 1e-6) ? [] : split(inside, D)[0];
        }
        if (inside.length > 2) got.push({ p: inside, n, c: P, tri });
      });
    });
    const boxes = got.map((g) => ({ lo: [0, 1, 2].map((a) => Math.min(...g.p.map((p) => p[a]!))) as V3, hi: [0, 1, 2].map((a) => Math.max(...g.p.map((p) => p[a]!))) as V3, n: g.n }));
    let at = 0;
    for (const b of boxes) for (const o of this.laid) if (o.at >= at && b.n[0] * o.n[0] + b.n[1] * o.n[1] + b.n[2] * o.n[2] > 0.9 && [0, 1, 2].every((a) => b.lo[a]! < o.hi[a]! - 1e-6 + 1e-4 && b.hi[a]! > o.lo[a]! + 1e-6 - 1e-4)) at = o.at + 1;
    const up = 0.002 + at * 0.0015;
    got.forEach((g, i) => {
      // lifted along the smooth normal, so the pieces on two neighbouring facets still meet at the edge between them
      const [A, B, C] = g.c, na = N.get(at3(A))!, nb = N.get(at3(B))!, nc = N.get(at3(C))!, u = sub(B, A), v = sub(C, A), uu = u[0] * u[0] + u[1] * u[1] + u[2] * u[2], uv = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], vv = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], det = uu * vv - uv * uv || 1;
      const share: number[][] = [], lift = (p: V3): V3 => { const w = sub(p, A), wu = w[0] * u[0] + w[1] * u[1] + w[2] * u[2], wv = w[0] * v[0] + w[1] * v[1] + w[2] * v[2], b = (vv * wu - uv * wv) / det, c = (uu * wv - uv * wu) / det, a = 1 - b - c; share.push([a, b, c]); return [0, 1, 2].map((q) => p[q]! + (na[q]! * a + nb[q]! * b + nc[q]! * c) * up) as V3; };
      const L = g.p.map(lift);
      for (let j = 1; j + 1 < L.length; j++) { const n0 = this.count; this.tri(L[0]!, L[j]!, L[j + 1]!, k); if (this.count > n0) this.on.set(n0, { tri: g.tri, w: [...share[0]!, ...share[j]!, ...share[j + 1]!] }); }
      this.laid.push({ ...boxes[i]!, at });
    });
    return this;
  }
  /** the surface's normal at each corner: the mean of the facets round it, long enough to clear each of them */
  private smooth() {
    if (this.normals) return this.normals;
    const m = new Map<number, V3[]>();
    for (let i = 0; i < this.base; i += 12) { const P = this.corners(i), n = norm(cross(sub(P[1], P[0]), sub(P[2], P[0]))); this.facets.push({ P, n, c: [0, 1, 2].map((a) => (P[0][a]! + P[1][a]! + P[2][a]!) / 3) as V3 }); for (const p of P) { const k = at3(p), l = m.get(k); if (l) l.push(n); else m.set(k, [n]); } }
    this.normals = new Map([...m].map(([k, l]) => { const s = norm(l.reduce((a, n) => [a[0] + n[0], a[1] + n[1], a[2] + n[2]] as V3, [0, 0, 0] as V3)), least = Math.min(...l.map((n) => n[0] * s[0] + n[1] * s[1] + n[2] * s[2])), q = 1 / Math.max(0.5, least); return [k, [s[0] * q, s[1] * q, s[2] * q] as V3]; }));
    return this.normals;
  }
  private normals: Map<number, V3> | null = null;
  /** the surface itself, facet by facet: corners, facing and middle */
  private facets: { P: [V3, V3, V3]; n: V3; c: V3 }[] = [];
  /** `stamp` from the front (or the back), in x and y */
  front(poly: V2[], k: RGB, back = false) { return this.stamp(poly, k, (p) => [p[0], p[1]], (n) => (back ? n[2] > 0.02 : n[2] < -0.02)); }
  /** a line of short strips from the front, `w` wide */
  line(pts: V2[], w: number | ((t: number) => number), k: RGB, back = false) {
    const strips: V2[][] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i]!, pts[i + 1]!], W = (q: number) => (typeof w === "number" ? w : w(q / (pts.length - 1))) / 2;
      const nrm = (j: number): V2 => { const p = pts[Math.max(0, j - 1)]!, q = pts[Math.min(pts.length - 1, j + 1)]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; };
      const u = nrm(i), v = nrm(i + 1), wa = W(i), wb = W(i + 1);
      strips.push([[a[0] - u[0] * wa, a[1] - u[1] * wa], [b[0] - v[0] * wb, b[1] - v[1] * wb], [b[0] + v[0] * wb, b[1] + v[1] * wb], [a[0] + u[0] * wa, a[1] + u[1] * wa]]);
    }
    return this.stampAll(strips, k, (p) => [p[0], p[1]], (n) => (back ? n[2] > 0.02 : n[2] < -0.02));
  }
  /** a small shape laid where a surface point `c` faces `n` (a dot on a skirt) */
  dot(c: V3, n: V3, r: number, k: RGB, sides = 6) {
    const N = norm(n), U = norm(cross([0, 1, 0], N)), V = cross(N, U);
    const pr = (p: V3): V2 => { const d = sub(p, c); return [d[0] * U[0] + d[1] * U[1] + d[2] * U[2], d[0] * V[0] + d[1] * V[1] + d[2] * V[2]]; };
    return this.stamp(round(0, 0, r, r, sides), k, pr, (m) => m[0] * N[0] + m[1] * N[1] + m[2] * N[2] > 0.75);
  }

  /** the mesh as the engine draws it: 7 floats a corner */
  mesh(): Float32Array {
    const t = this.t, out = new Float32Array((t.length / 12) * 21); let w = 0;
    for (let i = 0; i < t.length; i += 12) {
      const g = this.tones.get(i / 12);
      for (let k = 0; k < 9; k += 3) { out[w++] = t[i + k]!; out[w++] = t[i + k + 1]!; out[w++] = t[i + k + 2]!; for (let a = 0; a < 3; a++) out[w++] = g ? Math.min(1, t[i + 9 + a]! * g[k + a]!) : t[i + 9 + a]!; out[w++] = 1; }
    }
    setLaid(out, this.on);
    return out;
  }
}
/** a convex outline cut by a line: the side where d ≥ 0, and the other */
function split(P: V3[], D: number[]): [V3[], V3[]] {
  const a: V3[] = [], b: V3[] = [];
  for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length, p = P[i]!, q = P[j]!, d = D[i]!, e = D[j]!;
    if (d >= 0) a.push(p); if (d <= 0) b.push(p);
    if ((d > 0 && e < 0) || (d < 0 && e > 0)) { const m = d < e ? mid(p, q, d / (d - e)) : mid(q, p, e / (e - d)); a.push(m); b.push(m); }
  }
  return [a, b];
}
/** one number for a point, to a hundredth of a millimetre (within a metre or so of the origin) */
const at3 = (p: V3) => ((Math.round(p[0] * 1e5) + 1e5) * 2e5 + Math.round(p[1] * 1e5) + 1e5) * 2e5 + Math.round(p[2] * 1e5) + 1e5;
function fan(o: Low, P: V3[], k: RGB) { for (let i = 1; i + 1 < P.length; i++) o.tri(P[0]!, P[i]!, P[i + 1]!, k); }
/** an oval outline for `stamp` */
export const round = (x: number, y: number, rx: number, ry: number, n = 10): V2[] => Array.from({ length: n }, (_, i) => { const a = ((i + 0.5) / n) * Math.PI * 2; return [x + rx * Math.sin(a), y + ry * Math.cos(a)]; });

type Ring = V3[];
type Paint = RGB | ((row: number, side: number) => RGB);
const paintOf = (k: Paint) => (typeof k === "function" ? k : () => k);

/** rings joined into a closed solid, both ends capped */
export function loft(rings: Ring[], k: Paint): Low {
  const m = new Low(), n = rings[0]!.length, c = paintOf(k);
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { const q = (i + 1) % n; m.quad(rings[j]![i]!, rings[j]![q]!, rings[j + 1]![q]!, rings[j + 1]![i]!, c(j, i)); }
  const cap = (r: Ring, col: RGB, rev: boolean) => {
    const o: V3 = [0, 0, 0]; for (const p of r) for (let a = 0; a < 3; a++) o[a] = o[a]! + p[a]! / n;
    for (let i = 0; i < n; i++) { const a = r[i]!, b = r[(i + 1) % n]!; if (rev) m.tri(o, b, a, col); else m.tri(o, a, b, col); }
  };
  cap(rings[0]!, c(0, 0), true); cap(rings[rings.length - 1]!, c(rings.length - 2, 0), false);
  return m.solid();
}
/** a ring lying flat at height y */
export const ring = (n: number, y: number, w: number, front: number, back = front, sq2 = 2, x = 0, z = 0): Ring =>
  Array.from({ length: n }, (_, i) => { const [px, pz] = oval((i / n) * Math.PI * 2, w, front, back, sq2); return [x + px, y, z + pz]; });
/** a limb or a post: [y, radius, z offset] from one end to the other */
export const limb = (rows: [number, number, number?][], k: Paint, n = 8, flat = 1) => loft(rows.map(([y, r, z]) => ring(n, y, r, r * flat, r * flat, 2, 0, z ?? 0)), k);
/** a tube along a path, its radius at each point (0 = a tip); `flat` squashes it along the path's side */
export function tube(path: V3[], r: number[], k: Paint, n = 6, flat = 1): Low {
  const rings: Ring[] = path.map((p, i) => {
    const d = norm(sub(path[Math.min(path.length - 1, i + 1)]!, path[Math.max(0, i - 1)]!));
    const up: V3 = Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], u = norm(cross(up, d)), v = cross(d, u);
    return Array.from({ length: n }, (_, q) => { const a = (q / n) * Math.PI * 2, x = Math.cos(a) * r[i]!, y = Math.sin(a) * r[i]! * flat; return [p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y, p[2] + u[2] * x + v[2] * y]; });
  });
  return loft(rings, k);
}
/** a low-poly ball or egg */
export function ball(c: V3, rx: number, ry: number, rz: number, k: Paint, n = 8, m = 5): Low {
  return loft(Array.from({ length: m + 1 }, (_, j) => { const a = (j / m) * Math.PI, s = Math.sin(a); return ring(n, c[1] - Math.cos(a) * ry, rx * s, rz * s, rz * s, 2, c[0], c[2]); }), k);
}
export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, k: RGB): Low {
  return loft([y0, y1].map((y) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]] as Ring), k);
}
/** a sheet with thickness: outer and inner points as [column][row]; `wrap` joins the last column to the first. `buried`:
 * the rows (from the top) whose inside is sunk in the head and never seen, so it is left out */
export function sheet(outer: V3[][], inner: V3[][], k: Paint, wrap = false, buried?: (row: number, side: number) => boolean): Low {
  const m = new Low(), drop: number[] = [], C = outer.length, R = outer[0]!.length, c = paintOf(k), N = wrap ? C : C - 1;
  for (let i = 0; i < N; i++) { const q = (i + 1) % C;
    for (let j = 0; j + 1 < R; j++) {
      m.quad(outer[i]![j]!, outer[q]![j]!, outer[q]![j + 1]!, outer[i]![j + 1]!, c(j, i));
      const n0 = m.count; m.quad(inner[i]![j + 1]!, inner[q]![j + 1]!, inner[q]![j]!, inner[i]![j]!, c(j, i));
      if (buried?.(j, i)) for (let t = n0; t < m.count; t++) drop.push(t);
    }
    m.quad(inner[i]![0]!, inner[q]![0]!, outer[q]![0]!, outer[i]![0]!, c(0, i));
    m.quad(outer[i]![R - 1]!, outer[q]![R - 1]!, inner[q]![R - 1]!, inner[i]![R - 1]!, c(R - 2, i));
  }
  if (!wrap) for (const [i, f] of [[0, false], [C - 1, true]] as const) for (let j = 0; j + 1 < R; j++) {
    const a = outer[i]![j]!, b = outer[i]![j + 1]!, d = inner[i]![j + 1]!, e = inner[i]![j]!, kk = c(j, Math.min(i, C - 2));
    if (f) m.quad(e, d, b, a, kk); else m.quad(a, b, d, e, kk);
  }
  m.solid();
  if (drop.length) { const gone = new Set(drop); m.t = m.t.filter((_, i) => !gone.has(Math.floor(i / 12))); }
  return m;
}
/** a wedge of fur: from its root (as wide as `w`, `h` thick) to a point, dark at the root and lighter on top */
export function wedge(m: Low, at: V3, to: V3, w: number, h: number, root: RGB, tip: RGB) {
  const d = norm(sub(to, at)), side = norm(cross([0, 1, 0], d)), up = cross(d, side), P = (s: number, u: number, k = 0): V3 => [at[0] + side[0] * s + up[0] * u + d[0] * k, at[1] + side[1] * s + up[1] * u + d[1] * k, at[2] + side[2] * s + up[2] * u + d[2] * k];
  const len = Math.hypot(...sub(to, at)), a = P(-w, 0, len * 0.18), b = P(0, h, len * 0.1), c = P(w, 0, len * 0.18), e = P(0, -h, 0);
  m.tri(a, to, b, mix(root, tip, 0.5)); m.tri(b, to, c, mix(root, tip, 0.8)); m.tri(c, to, e, root); m.tri(e, to, a, root);
}
