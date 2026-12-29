/**
 * The land past the loaded tiles of a streamed world (Scene.stream): a coarse mesh of the scene's own heights, so a
 * mountain range is there on the horizon long before its voxels are.
 *
 * Square patches in three sizes, each four times finer than the one above: 512 m patches of 32 m squares, 128 m of 8 m,
 * 32 m of 4 m with a low-poly tree for every real one. A patch is swapped for its sixteen smaller ones when you come
 * near and all of them are made, and a 32 m patch (as wide as a tile) goes when the tile's voxels are drawn. Patches
 * carry a skirt round the edge that hides the cracks between sizes, and lie a little low so the voxels win where both
 * are drawn. Made a few at a time, kept while near.
 *
 * It makes plain meshes (7 floats a vertex, as chunks have) and says which to draw; the viewer owns the GPU's side.
 */
import type { Scene } from "./scene";
import { YEAR } from "./world";

export type FarPatch = { mesh: Float32Array; box: number[] };
type Node = FarPatch & { lv: number; x: number; z: number; used: number };
/** patch size, its squares, and how near (m) it is split */
const LV = [{ size: 512, step: 32, split: 520 }, { size: 128, step: 8, split: 150 }, { size: 32, step: 4, split: 0 }] as const;
/** smooth and opaque (the viewer's vertex marks) */
const MARK = 41, SINK = 0.18;

export class Far {
  private nodes = new Map<string, Node>();
  private frame = 0;
  /** made or dropped since the last call to `pick`, for the renderer to free */
  gone: FarPatch[] = [];
  constructor(private S: Scene) {}

  /**
   * The patches to draw from (x, z) out to `view` metres, making what is missing for up to about `ms` (what is not
   * ready is stood in for by the coarser patch over it). `covered` tells whether a tile's voxels are all on screen.
   */
  pick(x: number, z: number, view: number, ms: number, covered: (x0: number, z0: number) => boolean): FarPatch[] {
    const t0 = performance.now(), out: FarPatch[] = [], H = this.S.half, S0 = LV[0].size, f = ++this.frame;
    let late = false;
    const get = (lv: number, x0: number, z0: number): Node | null => {
      const key = `${lv}:${x0}:${z0}`;
      let n = this.nodes.get(key);
      if (!n) {
        if (late) return null;
        n = { ...this.make(lv, x0, z0), lv, x: x0, z: z0, used: f };
        this.nodes.set(key, n);
        if (performance.now() - t0 > ms) late = true;
      }
      n.used = f;
      return n;
    };
    const dist = (x0: number, z0: number, s: number) => Math.hypot(Math.max(x0 - x, 0, x - x0 - s), Math.max(z0 - z, 0, z - z0 - s));
    /** draw this patch's ground, finer where it is near: false if something of it is missing (nothing was added) */
    const walk = (lv: number, x0: number, z0: number): boolean => {
      const { size, split } = LV[lv]!, at = out.length;
      if (lv < 2 && dist(x0, z0, size) < split) {
        const s = LV[lv + 1]!.size;
        let all = true;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (!walk(lv + 1, x0 + i * s, z0 + j * s)) all = false;
        if (all) return true;
        out.length = at;
      }
      if (lv === 2 && covered(x0, z0)) return true;
      const n = get(lv, x0, z0);
      if (n && n.mesh.length) out.push(n);
      return !!n;
    };
    const list: [number, number, number][] = [];
    for (let z0 = Math.max(-H, -H + Math.floor((z - view + H) / S0) * S0); z0 < Math.min(H, z + view); z0 += S0) for (let x0 = Math.max(-H, -H + Math.floor((x - view + H) / S0) * S0); x0 < Math.min(H, x + view); x0 += S0) {
      const d = dist(x0, z0, S0); if (d < view) list.push([d, x0, z0]);
    }
    // (the coarse land everywhere first, so there is never a hole on the horizon; then the near ground, finer)
    list.sort((a, b) => a[0] - b[0]);
    for (const [, x0, z0] of list) get(0, x0, z0);
    for (const [, x0, z0] of list) walk(0, x0, z0);
    if (f % 120 === 0) for (const [k, n] of this.nodes) if (f - n.used > 600) { this.nodes.delete(k); this.gone.push(n); }
    return out;
  }
  /** is anything still to be made for this view? */
  get count() { return this.nodes.size; }

  private make(lv: number, x0: number, z0: number): FarPatch {
    const S = this.S, high = S.stream!.farHeight ?? S.heightAt, { size, step } = LV[lv]!, n = size / step, N = n + 1, st = S.stream!, H = S.half;
    const h = new Float32Array(N * N), v: number[] = []; let mark = MARK; // (a tree's crown: a leaf, with its look for each season)
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const y = high(Math.min(H - 0.01, x0 + i * step), Math.min(H - 0.01, z0 + j * step)) - SINK * (lv === 2 ? 1 : 2 - lv + 1);
      h[j * N + i] = y; lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const put = (x: number, y: number, z: number, c: readonly number[], k = 1) => v.push(x, y, z, c[0]! * k, c[1]! * k, c[2]! * k, mark);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const xa = x0 + i * step, za = z0 + j * step, xb = xa + step, zb = za + step;
      const a = h[j * N + i]!, b = h[j * N + i + 1]!, c = h[(j + 1) * N + i + 1]!, d = h[(j + 1) * N + i]!, m = (a + b + c + d) / 4;
      const col = st.farColor(xa + step / 2, za + step / 2, m + SINK, step);
      // (split along the flatter diagonal, so ridges and valleys run on)
      if (Math.abs(a - c) < Math.abs(b - d)) { put(xa, a, za, col); put(xb, c, zb, col); put(xb, b, za, col); put(xa, a, za, col); put(xa, d, zb, col); put(xb, c, zb, col); }
      else { put(xa, a, za, col); put(xa, d, zb, col); put(xb, b, za, col); put(xb, b, za, col); put(xa, d, zb, col); put(xb, c, zb, col); }
    }
    // the skirt
    const drop = step * 0.5;
    const side = (i0: number, j0: number, di: number, dj: number) => {
      for (let k = 0; k < n; k++) {
        const ia = i0 + di * k, ja = j0 + dj * k, ib = ia + di, jb = ja + dj, ya = h[ja * N + ia]!, yb = h[jb * N + ib]!;
        const xa = x0 + ia * step, za = z0 + ja * step, xb = x0 + ib * step, zb = z0 + jb * step, c = st.farColor((xa + xb) / 2, (za + zb) / 2, (ya + yb) / 2, step);
        put(xa, ya, za, c); put(xb, yb, zb, c); put(xb, yb - drop, zb, c); put(xa, ya, za, c); put(xb, yb - drop, zb, c); put(xa, ya - drop, za, c);
      }
    };
    side(0, 0, 1, 0); side(0, n, 1, 0); side(0, 0, 0, 1); side(n, 0, 0, 1);
    const B = st.farThings?.(x0, z0, size); // (what is built there, in outline)
    if (B) for (let q = 0; q < B.length; q += 6) { if (q % 18 === 0) { const k = YEAR?.look(B[q + 3]!, B[q + 4]!, B[q + 5]!) ?? 0; mark = k ? 61 + 1000 * k : MARK; } /* (leaves turn with the year) */ put(B[q]!, B[q + 1]!, B[q + 2]!, [B[q + 3]!, B[q + 4]!, B[q + 5]!]); hi = Math.max(hi, B[q + 1]!); }
    mark = MARK;
    if (lv) { // the trees: a cone or a round head on nothing much (you see them from 50 m and more)
      const T = st.farTrees(x0, z0, size, lv === 2 ? 1 : 3), fine = lv === 2;
      for (let q = 0; q < T.length; q += 4) {
        const x = T[q]!, y = T[q + 1]!, z = T[q + 2]!, s = Math.abs(T[q + 3]!), pine = T[q + 3]! < 0;
        const sides = fine ? 5 : 4, a0 = x * 1.7 + z, R = s * (pine ? 0.24 : 0.33) * (fine ? 1 : 1.35), top = y + s, col = st.treeColor(x, z, pine, !fine), look = YEAR?.look(col[0], col[1], col[2]) ?? 0; mark = look ? 61 + 1000 * look : MARK;
        const ring = (k: number, r: number, yy: number) => { const a = a0 + (k / sides) * Math.PI * 2; return [x + Math.cos(a) * r, yy, z + Math.sin(a) * r] as const; };
        if (!pine && fine) { // a round head: narrow under, widest at the middle, closing to a dome
          const B = [[0.62, 0.2], [1, 0.48], [0.62, 0.84]] as const;
          for (let k = 0; k < 6; k++) {
            const shade = 0.86 + 0.14 * ((k * 2) % 3) / 2, at = (j: number, q: number) => { const a = a0 + (q / 6) * Math.PI * 2 + j * 0.3; return [x + Math.cos(a) * R * B[j]![0], y + s * B[j]![1], z + Math.sin(a) * R * B[j]![0]] as const; };
            for (let j = 0; j < 2; j++) { const a = at(j, k), b = at(j, k + 1), c = at(j + 1, k), d = at(j + 1, k + 1), l = shade * (0.94 + j * 0.06); put(...a, col, l); put(...c, col, l); put(...b, col, l); put(...b, col, l); put(...c, col, l); put(...d, col, l); }
            put(...at(2, k), col, shade * 1.06); put(x, top, z, col, shade * 1.06); put(...at(2, k + 1), col, shade * 1.06);
          }
        }
        const y1 = y + s * (pine ? 0.14 : 0.24), y2 = y + s * (pine ? 0.45 : 0.66);
        if (pine || !fine) for (let k = 0; k < sides; k++) {
          const shade = 0.86 + 0.14 * ((k * 2) % 3) / 2, p = ring(k, R, y1), p2 = ring(k + 1, R, y1);
          if (pine && !fine) { put(...p, col, shade); put(x, top, z, col, shade); put(...p2, col, shade); continue; }
          const r2 = pine ? R * 0.62 : R * 0.95, a = ring(k, r2, y2), b = ring(k + 1, r2, y2);
          put(...p, col, shade); put(...a, col, shade); put(...p2, col, shade); put(...p2, col, shade); put(...a, col, shade); put(...b, col, shade);
          put(...a, col, shade * 1.05); put(x, top, z, col, shade * 1.05); put(...b, col, shade * 1.05);
        }
        const bare = fine && !pine ? st.twigColor : undefined, bl = bare ? YEAR?.look(bare[0], bare[1], bare[2]) ?? 0 : 0;
        if (bare && bl) { // (its bare branches, for when the leaves are down)
          mark = 61 + 1000 * bl;
          for (let k = 0; k < 9; k++) { const a = a0 + k * 2.4, u = k / 9, r = R * (0.95 - 0.75 * u), yb = y + s * (0.26 + 0.2 * u), yt = y + s * (0.6 + 0.4 * u), w = s * 0.017, ca = Math.cos(a), sa = Math.sin(a); put(x - sa * w, yb, z + ca * w, bare); put(x + ca * r, yt, z + sa * r, bare); put(x + sa * w, yb, z - ca * w, bare); put(x + ca * r * 0.45 - sa * w * 0.6, yb + (yt - yb) * 0.45, z + sa * r * 0.45 + ca * w * 0.6, bare); put(x + Math.cos(a + 0.8) * r * 0.8, yt - s * 0.05, z + Math.sin(a + 0.8) * r * 0.8, bare); put(x + ca * r * 0.45 + sa * w * 0.6, yb + (yt - yb) * 0.45, z + sa * r * 0.45 - ca * w * 0.6, bare); }
        }
        mark = MARK;
        if (fine) for (let k = 0; k < 3; k++) { const a = a0 + k * 2.1, b = a + 2.1, w = s * 0.03; put(x + Math.cos(a) * w, y - 0.3, z + Math.sin(a) * w, [0.3, 0.22, 0.15]); put(x + Math.cos(a) * w, y1 + 0.3, z + Math.sin(a) * w, [0.3, 0.22, 0.15]); put(x + Math.cos(b) * w, y - 0.3, z + Math.sin(b) * w, [0.3, 0.22, 0.15]); }
        hi = Math.max(hi, top);
      }
    }
    return { mesh: new Float32Array(v), box: [x0, lo - drop, z0, x0 + size, hi, z0 + size] };
  }
}
