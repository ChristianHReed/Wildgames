/**
 * A crop of single stalks (wheat, grass blades, flowers on stems), as a smooth thing that is cut stalk by stalk.
 * A cut leaves the stub standing, and the rest of each stalk it went through comes off whole, to topple over
 * (`Chunks.topple`). Positions are in the thing's own space, like a Breakable.
 */
import type { Stalk } from "./farm-scene";

type P3 = [number, number, number];
const V = 7;

/** the part of a triangle list (7 floats a vertex) on one side of the level y = c: below when `below` */
function clipY(t: Float32Array, c: number, below: boolean): Float32Array {
  const out: number[] = [];
  const keep = (i: number) => (below ? t[i + 1]! <= c : t[i + 1]! >= c);
  const cross = (i: number, j: number) => {
    const s = (c - t[i + 1]!) / (t[j + 1]! - t[i + 1]!), v: number[] = [];
    for (let k = 0; k < V; k++) v.push(k === 1 ? c : t[i + k]! + (t[j + k]! - t[i + k]!) * s);
    return v;
  };
  for (let n = 0; n + V * 3 <= t.length; n += V * 3) {
    const ids = [n, n + V, n + V * 2], poly: number[][] = [];
    for (let a = 0; a < 3; a++) {
      const i = ids[a]!, j = ids[(a + 1) % 3]!;
      if (keep(i)) poly.push(Array.from(t.subarray(i, i + V)));
      if (keep(i) !== keep(j)) poly.push(cross(i, j));
    }
    for (let k = 1; k + 1 < poly.length; k++) out.push(...poly[0]!, ...poly[k]!, ...poly[k + 1]!);
  }
  return new Float32Array(out);
}

/** what comes off a stalk: its triangles and the line it lies along, in own space */
export type Fallen = { t: Float32Array; bottom: P3; top: P3 };

export class Field {
  private t: Float32Array[] = [];
  private base: P3[] = [];
  /** where each stalk ends now (its top, or the cut), and where it ended when whole */
  private end: P3[] = [];
  private top0: P3[] = [];
  cuts = 0;

  constructor(tris: number[], stalks: Stalk[]) {
    for (const s of stalks) {
      const n = (s.to - s.from) / 6, f = new Float32Array(n * V);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 6; k++) f[i * V + k] = tris[s.from + i * 6 + k]!;
        f[i * V + 6] = 1;
      }
      this.t.push(f); this.base.push([...s.base]); this.end.push([...s.top]); this.top0.push([...s.top]);
    }
  }

  /** the stalks standing, as one surface (own space) */
  surface(): Float32Array {
    let n = 0;
    for (const f of this.t) n += f.length;
    const out = new Float32Array(n);
    let o = 0;
    for (const f of this.t) { out.set(f, o); o += f.length; }
    return out;
  }

  /**
   * Cut where `inside` (own space, bounded by lo..hi) meets a stalk: the stub below stays and the rest of the
   * stalk comes off whole, returned to topple. The lowest point of the stalk inside the shape is the cut.
   */
  cut(lo: number[], hi: number[], inside: (x: number, y: number, z: number) => boolean): Fallen[] {
    const out: Fallen[] = [], S = 24;
    for (let n = 0; n < this.t.length; n++) {
      const a = this.base[n]!, b = this.end[n]!;
      if (!this.t[n]!.length || Math.max(a[0], b[0]) + 0.05 < lo[0]! || Math.min(a[0], b[0]) - 0.05 > hi[0]! || Math.max(a[2], b[2]) + 0.05 < lo[2]! || Math.min(a[2], b[2]) - 0.05 > hi[2]! || b[1] < lo[1]! || a[1] > hi[1]!) continue;
      let s0 = -1;
      for (let i = 0; i <= S && s0 < 0; i++) {
        const s = i / S;
        if (inside(a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s)) s0 = Math.max(0, s - 0.5 / S);
      }
      if (s0 < 0) continue;
      const c = a[1] + (b[1] - a[1]) * s0, at: P3 = [a[0] + (b[0] - a[0]) * s0, c, a[2] + (b[2] - a[2]) * s0];
      const off = s0 <= 0.02 ? this.t[n]! : clipY(this.t[n]!, c, false);
      this.t[n] = s0 <= 0.02 ? new Float32Array(0) : clipY(this.t[n]!, c, true);
      if (off.length) out.push({ t: off, bottom: s0 <= 0.02 ? [...a] : at, top: [...b] });
      this.end[n] = s0 <= 0.02 ? [...a] : at;
    }
    if (out.length) this.cuts++;
    return out;
  }

  /**
   * What is in the box of half-size r around a point (own space), like Breakable.stuffNear: 0 no stalk ever
   * reached it, 1 a stalk still does, 2 only stalks that have been cut away.
   */
  stuffNear(x: number, y: number, z: number, r: number): 0 | 1 | 2 {
    let any: 0 | 2 = 0;
    const near = (a: P3, b: P3) => {
      if (Math.max(a[0], b[0]) < x - r - 0.03 || Math.min(a[0], b[0]) > x + r + 0.03 || Math.max(a[2], b[2]) < z - r - 0.03 || Math.min(a[2], b[2]) > z + r + 0.03 || b[1] < y - r || a[1] > y + r) return false;
      for (let i = 0; i <= 8; i++) {
        const s = i / 8, px = a[0] + (b[0] - a[0]) * s, py = a[1] + (b[1] - a[1]) * s, pz = a[2] + (b[2] - a[2]) * s;
        if (Math.abs(px - x) <= r + 0.02 && Math.abs(py - y) <= r && Math.abs(pz - z) <= r + 0.02) return true;
      }
      return false;
    };
    for (let n = 0; n < this.t.length; n++) {
      if (this.t[n]!.length && near(this.base[n]!, this.end[n]!)) return 1;
      if (!any && near(this.base[n]!, this.top0[n]!)) any = 2;
    }
    return any;
  }
}
