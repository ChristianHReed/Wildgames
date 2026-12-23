/**
 * Beachcombing: every morning the tide leaves a few things along the shore of each island — shells, sea glass, now
 * and then a starfish, an old coin or a message in a bottle (game/decor.ts DECOR, `collect: "beach"`). Each lies on
 * the sand with a glint over it; walk up and pick it up. What turns up depends on the island (the rare ones only on
 * some), so the 🐚 collection fills as you sail about. Picked ones are gone until the next day's tide.
 *
 * A land without such a shore says where things lie itself (layout.ts `finds`: the realm's woods, `collect: "wood"`).
 *
 * Where the shore is: found once per island from the scene's height (ground a little above the water with the sea
 * close by, flat enough to stand on), with anything built over it left out (the world is asked).
 */
import type { Scene } from "../farm/scene";
import { DECOR, decorModel, type DecorItem } from "./decor";
import { put } from "./models";
import { hex } from "../farm/farm-scene";

type Find = { i: number; x: number; y: number; z: number; id: string; yaw: number };
const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const strHash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100003; return h; };

export class Beachcomb {
  /** shore spots (x, y, z), found once */
  private spots: [number, number, number][] = [];
  finds: Find[] = [];
  /** which day the finds are for, and which of that day's were picked */
  day = -1; taken: number[] = [];
  mesh = new Float32Array(0); v = 0;
  constructor(private scene: Scene, private isle: string, solidAbove: (x: number, y: number, z: number) => boolean, /** finds a day */ private perDay = 3, /** not along the shore: these places, and that kind of thing */ private o: { kind: "beach" | "wood"; spots?: [number, number, number][] } = { kind: "beach" }) {
    if (o.spots) { this.spots = o.spots; return; }
    const S = scene, wy = S.waterY ?? 0, H = S.half - 3;
    for (let x = -H; x <= H; x += 1.5) for (let z = -H; z <= H; z += 1.5) {
      const h = S.heightAt(x, z);
      if (h < wy + 0.08 || h > wy + 0.55) continue;
      let sea = false, steep = false;
      for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) { const g = S.heightAt(x + dx, z + dz); if (g < wy - 0.05) sea = true; if (Math.abs(g - h) > 0.7) steep = true; }
      if (!sea || steep || solidAbove(x, h, z)) continue;
      this.spots.push([x, h, z]);
    }
  }
  /** the finds for a day (the same for everyone on that day; those taken stay gone) */
  setDay(day: number, taken: number[] = []) {
    if (day === this.day) return;
    this.day = day; this.taken = taken.slice(); this.finds = [];
    if (!this.spots.length) { this.build(); return; }
    const pool = DECOR.filter((d) => d.collect === this.o.kind && (!d.isles || d.isles.includes(this.isle.split("-")[0]!))), tot = pool.reduce((a, d) => a + (d.w ?? 1), 0);
    const seed = day * 977 + strHash(this.isle), used = new Set<number>();
    for (let k = 0; k < this.perDay; k++) {
      let i = Math.floor(hash(seed + k * 13) * this.spots.length);
      for (let n = 0; n < 8 && [...used].some((u) => Math.hypot(this.spots[u]![0] - this.spots[i]![0], this.spots[u]![2] - this.spots[i]![2]) < 8); n++) i = Math.floor(hash(seed + k * 13 + n * 7 + 1) * this.spots.length);
      used.add(i);
      let r = hash(seed + k * 29 + 5) * tot, item: DecorItem = pool[0]!;
      for (const d of pool) if ((r -= d.w ?? 1) <= 0) { item = d; break; }
      if (this.taken.includes(k)) continue;
      const [x, y, z] = this.spots[i]!;
      this.finds.push({ i: k, x, y, z, id: item.id, yaw: hash(seed + k) * 6.28 });
    }
    this.build();
  }
  /** the shore was reshaped: the finds lie on the ground as it is now */
  settle() {
    let moved = false;
    for (const f of this.finds) { const y = this.scene.heightAt(f.x, f.z); if (y !== f.y) { f.y = y; moved = true; } }
    if (moved) this.build();
  }
  /** the find within reach (m) */
  near(x: number, z: number, reach = 1.6) {
    let best: Find | null = null, bd = reach;
    for (const f of this.finds) { const d = Math.hypot(f.x - x, f.z - z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  /** the find a tap's ray passes near */
  under(eye: readonly number[], dir: readonly number[]) {
    for (const f of this.finds) {
      const ox = f.x - eye[0]!, oy = f.y + 0.05 - eye[1]!, oz = f.z - eye[2]!, t = ox * dir[0]! + oy * dir[1]! + oz * dir[2]!;
      if (t > 0 && t < 8 && Math.hypot(ox - dir[0]! * t, oy - dir[1]! * t, oz - dir[2]! * t) < 0.35) return f;
    }
    return null;
  }
  take(f: Find) { this.finds = this.finds.filter((o) => o !== f); this.taken.push(f.i); this.build(); }
  private build() {
    const out: number[] = [];
    for (const f of this.finds) put(decorModel(f.id), f.x, f.y + 0.005, f.z, f.yaw, out);
    this.mesh = new Float32Array(out); this.v++;
  }
  /** the glints over what is lying there (moving: drawn every frame) */
  glints(out: number[], t: number, eye: readonly number[]) {
    const c = hex("#fffbe8").map((v) => v * 2.2);
    for (const f of this.finds) {
      if (Math.hypot(f.x - eye[0]!, f.z - eye[2]!) > 60) continue;
      const k = Math.max(0, Math.sin(t * 2.6 + f.i * 2.1)), s = 0.03 + 0.09 * k * k, y = f.y + 0.16 + 0.03 * Math.sin(t * 1.3 + f.i);
      if (s < 0.035) continue;
      for (const [ax, az] of [[1, 0], [0, 1]] as const) { // a four-pointed star, two crossed thin diamonds
        const P = (u: number, v: number) => [f.x + ax * u, y + v, f.z + az * u];
        const q = [P(-s, 0), P(0, s * 0.18), P(s, 0), P(0, -s * 0.18), P(0, s), P(s * 0.18, 0), P(0, -s), P(-s * 0.18, 0)];
        for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]] as const) for (const p of [q[a]!, q[b]!, q[d]!]) out.push(p[0]!, p[1]!, p[2]!, c[0]!, c[1]!, c[2]!, 41);
      }
    }
  }
}
