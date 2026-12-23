/**
 * The olive harvest: every olive tree on the island (a scene kind, island-scene.ts) bears olives, drawn by the game
 * in its leaf clumps. Walk under a tree with ripe (dark) olives and Pick, or tap the tree: a handful goes into the
 * bag, and the tree ripens a new crop (green first) after a few minutes. The olive press turns 8 olives into a jar's
 * worth of oil.
 *
 * Only the trees near the player carry drawn olives (the mesh is rebuilt when you have walked a few metres, or a
 * tree changes), so a grove of a hundred trees costs a few thousand triangles.
 */
import { oliveCanopy } from "../island/plants";
import { oliveFruit } from "./props";

type Tree = { x: number; y: number; z: number; yaw: number; scale: number; seed: number; picked: number; shown: number; root: { x: number; z: number } };
/** seconds for a picked tree's new crop to ripen; olives a picking gives */
const RIPEN = 180, YIELD = 6;
/** how far from the player the olives are drawn */
const SHOW = 32;

export class OliveGrove {
  trees: Tree[];
  mesh = new Float32Array(0); v = 0;
  private fruit = new Map<string, number[]>();
  private at = [Infinity, Infinity];
  private checkT = 0;
  constructor(list: { x: number; y: number; z: number; yaw: number; scale: number; seed: number }[]) {
    this.trees = list.map((t) => ({ ...t, root: { x: t.x, z: t.z }, picked: -1e9, shown: -1 }));
  }
  /** the ground was reshaped, or trees were moved, dug up or felled: they stand where the world's trees do now (`from`: where the island grew each) */
  settle(list: readonly { from: { x: number; z: number }; at: { x: number; y: number; z: number; yaw: number } | null }[]) {
    const olives = this.trees.map((t) => ({ t, o: list.find((e) => e.from.x === t.root.x && e.from.z === t.root.z) }));
    for (const { t, o } of olives) if (o) { const at = o.at ?? { x: 1e6, y: 0, z: 1e6, yaw: 0 }; if (at.x !== t.x || at.y !== t.y || at.z !== t.z || at.yaw !== t.yaw) { t.x = at.x; t.y = at.y; t.z = at.z; t.yaw = at.yaw; this.at = [Infinity, Infinity]; } }
  }
  /** 0..1: how ripe its crop is (1: ready to pick) */
  ripe(t: Tree, now: number) { return Math.min(1, (now - t.picked) / RIPEN); }
  private look(t: Tree, now: number) { const r = this.ripe(t, now); return r >= 1 ? 2 : r >= 0.45 ? 1 : 0; }

  update(dt: number, now: number, px: number, pz: number) {
    if ((this.checkT -= dt) > 0) return;
    this.checkT = 0.5;
    let changed = Math.hypot(px - this.at[0]!, pz - this.at[1]!) > 6;
    const near = this.trees.filter((t) => Math.hypot(t.x - px, t.z - pz) < SHOW);
    for (const t of near) { const l = this.look(t, now); if (l !== t.shown) { t.shown = l; changed = true; } }
    if (!changed) return;
    this.at = [px, pz];
    const out: number[] = [];
    for (const t of near) {
      const l = this.look(t, now); if (!l) continue;
      const key = `${t.seed}:${l}`;
      let f = this.fruit.get(key);
      if (!f) { f = oliveFruit(oliveCanopy(t.seed), t.seed, l === 2); this.fruit.set(key, f); }
      const c = Math.cos(t.yaw), s = Math.sin(t.yaw), k = t.scale;
      for (let i = 0; i < f.length; i += 6) {
        const lx = f[i]! * k, lz = f[i + 2]! * k;
        out.push(t.x + lx * c + lz * s, t.y + f[i + 1]! * k, t.z - lx * s + lz * c, f[i + 3]!, f[i + 4]!, f[i + 5]!, 41);
      }
    }
    this.mesh = new Float32Array(out); this.v++;
  }

  /** a tree with ripe olives within reach of (x, z): under its crown */
  ripeNear(x: number, z: number, now: number) {
    let best: Tree | null = null, bd = Infinity;
    for (const t of this.trees) {
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < 2.4 * t.scale && d < bd && this.ripe(t, now) >= 1) { bd = d; best = t; }
    }
    return best;
  }
  /** the ripe tree a tap points at: its crown (a ball round the leaf clumps), within 7 m */
  under(eye: number[], d: number[], now: number) {
    let best: Tree | null = null, bt = 7;
    for (const t of this.trees) {
      if (Math.abs(t.x - eye[0]!) > 9 || Math.abs(t.z - eye[2]!) > 9 || this.ripe(t, now) < 1) continue;
      const cy = t.y + 2.4 * t.scale, rad = 1.5 * t.scale;
      const ox = t.x - eye[0]!, oy = cy - eye[1]!, oz = t.z - eye[2]!, s = ox * d[0]! + oy * d[1]! + oz * d[2]!;
      if (s < 0 || s > bt + rad) continue;
      if (Math.hypot(ox - d[0]! * s, oy - d[1]! * s, oz - d[2]! * s) < rad && s < bt + rad) { bt = s; best = t; }
    }
    return best;
  }
  pick(t: Tree, now: number) { t.picked = now; this.checkT = 0; return YIELD; }
}
