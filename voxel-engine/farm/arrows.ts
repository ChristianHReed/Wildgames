/**
 * Arrows: shot from the bow, they fly under gravity and stick where they hit. They pass through crops and
 * flowers (soft things), and drive into anything solid (trees, the house, fences, the truck, the ground, placed
 * blocks) by an amount that grows with their speed, then stay there. If what holds one is cut or broken away,
 * the arrow drops, and sticks again where it lands. Each is the voxel arrow model from tools.ts.
 *
 * A friend's arrow, online, is only seen here (`ghost`): what it does to an animal, their own device says.
 */
import type { World } from "./world";
import { arrowMesh } from "./tools";

type Arrow = { p: number[]; v: number[]; d: number[]; stuck: boolean; cell: [number, number, number] | null; age: number; ghost?: boolean };

/** can something stick in what is there (a cell's `World.occAt`): not in crops, flowers and leaves */
export const occHard = (o: number) => o === 1 || o === 3;
export class Arrows {
  list: Arrow[] = [];
  /** true while anything is in flight or changed since the last mesh */
  dirty = false;
  constructor(public max = 80) {}

  /** shoot from `from` along `d` (unit) at `speed` m/s */
  fire(from: number[], d: number[], speed: number, ghost = false) {
    this.list.push({ p: from.slice(), v: d.map((x) => x * speed), d: d.slice(), stuck: false, cell: null, age: 0, ghost });
    while (this.list.length > this.max) { const i = this.list.findIndex((a) => a.stuck); this.list.splice(i < 0 ? 0 : i, 1); }
    this.dirty = true;
  }

  /** `alive`: does what flies from a to b at this speed strike an animal? (the arrow is then the animal's: it leaves the list);
   * `there`: how far along a ray an animal stands (a friend's arrow ends there) */
  step(w: World, dt: number, alive?: (a: readonly number[], b: readonly number[], speed: number) => boolean, there?: (o: readonly number[], d: readonly number[], len: number) => number | null) {
    const hard = occHard;
    for (let n = 0; n < this.list.length; n++) {
      const a = this.list[n]!;
      a.age += dt; if (a.ghost && a.age > 20) { this.list.splice(n--, 1); this.dirty = true; continue; }
      if (a.stuck) {
        // what it is stuck in was cut away: it falls
        if (a.cell && !hard(w.occAt(a.cell[0], a.cell[1], a.cell[2]))) { a.stuck = false; a.cell = null; a.v = [0, -0.5, 0]; this.dirty = true; }
        continue;
      }
      this.dirty = true;
      a.v[1] -= 9.8 * dt;
      const sp = Math.hypot(a.v[0]!, a.v[1]!, a.v[2]!);
      if (sp > 1e-3) a.d = a.v.map((x) => x / sp);
      // march the tip from where it was to where it will be, a third of a cell at a time
      const L = sp * dt, steps = Math.max(1, Math.ceil(L / (w.u / 3))), was = a.p;
      let hit = false;
      for (let s = 1; s <= steps && !hit; s++) {
        const k = (L * s) / steps, x = a.p[0]! + a.d[0]! * k, y = a.p[1]! + a.d[1]! * k, z = a.p[2]! + a.d[2]! * k;
        const c = w.cell(x, y, z);
        if (!hard(w.occAt(c[0], c[1], c[2]))) continue;
        // it drives in: a fast arrow goes deep, one that dropped out of a tree only just sticks
        const pen = Math.max(0.03, Math.min(0.32, sp * 0.008));
        a.p = [x + a.d[0]! * pen, y + a.d[1]! * pen, z + a.d[2]! * pen];
        a.cell = c; a.stuck = true; a.v = [0, 0, 0]; hit = true;
      }
      if (!hit) a.p = a.p.map((x, k) => x + a.v[k]! * dt);
      if (a.ghost ? !!there && there(was, a.d, L) !== null : alive?.(was, a.p, sp)) { this.list.splice(n--, 1); continue; }
      if (a.p[1]! < -20 || a.age > 30) { this.list.splice(n--, 1); }
    }
  }

  /** every arrow, flying or stuck, as one mesh (7 floats a vertex) */
  mesh() {
    const out: number[] = [];
    for (const a of this.list) arrowMesh(out, a.p, a.d);
    this.dirty = false;
    return new Float32Array(out);
  }
}
