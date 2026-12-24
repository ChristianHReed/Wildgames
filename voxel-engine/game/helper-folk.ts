/**
 * Your helpers as you see them at home (game/helpers.ts): the farmhand going from plant to plant, a load of what he picked
 * on his arm, and the deckhand mending nets by the dock; and the captain at the helm of her cog, off a market she trades at.
 * Beside any of them there is a button for how they are getting on. `wayTo` finds the farmhand's way round beds and walls.
 */
import { Folk, islander, type Job, type P, type Step } from "../island/chain/folk";
import { hex } from "../farm/farm-scene";
import { HELPERS, HELPER_IDS, type HelperId } from "./helpers";
import type { PlaceAct, PlaceCtx } from "./places";
import type { Talk } from "./talk";

const LOOK = {
  farmhand: islander({ sex: "m", age: "young", outfit: 1, hatKind: "straw", top: hex("#7c9a5a"), legs: hex("#5a4a3a"), hair: 2, hairColour: 2, beard: 1, skin: 2 }),
  deckhand: islander({ sex: "m", age: "young", outfit: 0, hatKind: "cap", top: hex("#b5533c"), legs: hex("#2f3b4a"), hair: 1, hairColour: 0, beard: 2, skin: 3 }),
  captain: islander({ sex: "f", age: "old", outfit: 1, hatKind: "cap", top: hex("#2b4a6b"), legs: hex("#3a3633"), hair: 7, hairColour: 6, skin: 2 }),
};
export const SAYS: Record<HelperId, string> = {
  farmhand: "I water what's dry, pick what's ripe, and sow again from the seed in your stores. Leave me the seed you want grown, and wheat for the trough.",
  deckhand: "I'm out in the rowboat before the gulls are up, and the catch goes in your stores. When you shoot the net, leave the hauling to me.",
  captain: "Half for me and the crew, half for you, every dawn. Tell me which two markets, and I'll find the cargo.",
};
const AWAY: P = [1e4, -200, 1e4];

export class HelperFolk extends Folk {
  /** which of them is about now */
  private about = new Set<HelperId>();
  constructor(heightAt: (x: number, z: number) => number, private readonly panel: () => void) {
    super(heightAt, HELPER_IDS.map((id): Job => ({
      look: LOOK[id], name: HELPERS[id].name, steps: [{ go: [AWAY], act: "stand", secs: 1e9 }],
      talk: (): Talk => ({ name: HELPERS[id].name, role: HELPERS[id].title, icon: HELPERS[id].icon, start: "hi", nodes: { hi: { text: SAYS[id], choices: [{ label: "👋 Carry on", act: "close" }] } } }),
    })));
  }
  is(id: HelperId) { return this.about.has(id); }
  /** out of sight: at home for the night, sent home, or not hired */
  hide(id: HelperId) { if (!this.about.delete(id)) return; const i = HELPER_IDS.indexOf(id); this.post(i, null); this.task(i, [{ act: "stand", secs: 1e9 }], AWAY); }
  /** to work at a place, for as long as it goes on */
  show(id: HelperId, at: P, steps: Step[]) { this.about.add(id); this.task(HELPER_IDS.indexOf(id), steps, at); }
  /** a thing to do, and then `done` */
  send(id: HelperId, step: Step, done: () => void) { this.task(HELPER_IDS.indexOf(id), [step, { act: "stand", secs: 1e9 }], undefined, done); }
  /** at the helm, wherever the ship is now */
  steer(id: HelperId, at: { x: number; y: number; z: number; yaw: number }) { this.about.add(id); this.post(HELPER_IDS.indexOf(id), at); }
  /** the one with a wagon of her own, wherever she is on the road (null: not about) */
  cart: { x: number; z: number } | null = null;
  where(id: HelperId) { return this.placeOf(HELPER_IDS.indexOf(id)); }
  acts(c: PlaceCtx): PlaceAct[] {
    const near = [...this.about].some((id) => { const p = this.where(id); return Math.hypot(p.x - c.me.x, p.z - c.me.z) < 2.4 && Math.abs(p.y - c.me.footY) < 1.6; });
    const w = this.cart, by = !!w && Math.hypot(w.x - c.me.x, w.z - c.me.z) < 4.2;
    return near || by ? [{ id: "helpers", icon: "🤝", label: "Your helpers", go: this.panel }] : [];
  }
}

/** the corners of a way on foot from a to within `reach` of b, over ground `free` says can be stood on (null: there is none) */
export function wayTo(a: readonly [number, number], b: readonly [number, number], reach: number, free: (x: number, z: number) => boolean): [number, number][] | null {
  const CELL = 0.4, PAD = 8, x0 = Math.min(a[0], b[0]) - PAD, z0 = Math.min(a[1], b[1]) - PAD, w = Math.ceil((Math.abs(a[0] - b[0]) + PAD * 2) / CELL), d = Math.ceil((Math.abs(a[1] - b[1]) + PAD * 2) / CELL);
  if (w * d > 60000) return null;
  const at = (i: number): [number, number] => [x0 + ((i % w) + 0.5) * CELL, z0 + (Math.floor(i / w) + 0.5) * CELL], known = new Int8Array(w * d), ok = (i: number) => (known[i] ||= free(...at(i)) ? 1 : -1) > 0;
  const start = Math.floor((a[1] - z0) / CELL) * w + Math.floor((a[0] - x0) / CELL), far = (i: number) => { const [x, z] = at(i); return Math.hypot(x - b[0], z - b[1]); };
  known[start] = 1;
  // (A*: the open cells in buckets by how long the way through them would be, in eighths of a metre)
  const cost = new Float32Array(w * d).fill(Infinity), from = new Int32Array(w * d).fill(-1), open: number[][] = [], put = (i: number) => { const k = Math.floor((cost[i]! + far(i)) * 8); (open[k] ??= []).push(i); };
  cost[start] = 0; put(start);
  for (let k = 0; k < open.length; k++) for (let i; (i = open[k]?.pop()) !== undefined;) {
    if (far(i) <= reach) {
      const way: number[] = []; for (let j = i; j >= 0; j = from[j]!) way.unshift(j);
      // (only the corners: straight on wherever nothing is in the way)
      const out = [at(way[0]!)], clear = (p: [number, number], q: [number, number]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(l / 0.2); for (let s = 1; s < n; s++) if (!free(p[0] + ((q[0] - p[0]) * s) / n, p[1] + ((q[1] - p[1]) * s) / n)) return false; return true; };
      for (let s = 0; s < way.length - 1;) { let e = way.length - 1; while (e > s + 1 && !clear(at(way[s]!), at(way[e]!))) e--; out.push(at(way[e]!)); s = e; }
      return out;
    }
    const cx = i % w, cz = Math.floor(i / w);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz || cx + dx < 0 || cx + dx >= w || cz + dz < 0 || cz + dz >= d) continue;
      const j = i + dz * w + dx; if (!ok(j) || (dx && dz && (!ok(i + dx) || !ok(i + dz * w)))) continue;
      const c = cost[i]! + CELL * (dx && dz ? Math.SQRT2 : 1); if (c < cost[j]! - 1e-6) { cost[j] = c; from[j] = i; const n = Math.floor((c + far(j)) * 8); if (n < k) (open[k] ??= []).push(j); else put(j); }
    }
  }
  return null;
}
