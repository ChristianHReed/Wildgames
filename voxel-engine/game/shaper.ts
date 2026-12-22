/**
 * The land tools of build mode (game/build.ts, ⛰️ Land): what each does is worked out by game/land.ts; here are their
 * names, the brush, and the preview. The preview is the ground as it would be, laid see-through over the ground as it
 * is: green walls and tops where land rises, blue where water goes, the paint's own colour, red where it can't be done.
 */
import { SEA, PAINTS, type Land, type Patch, type ToolId } from "./land";

export type LandTool = { id: ToolId; icon: string; name: string; kind: string; act: string; did: string; tip: string; rgb: readonly [number, number, number] };
const GREEN = [0.3, 0.9, 0.4] as const, AMBER = [1, 0.66, 0.25] as const, BLUE = [0.2, 0.6, 1] as const, NO = [1, 0.3, 0.22] as const;
const paint = (n: (typeof PAINTS)[number], icon: string, name: string, rgb: readonly [number, number, number]): LandTool =>
  ({ id: `paint-${PAINTS.indexOf(n)}`, icon, name, kind: "paint", act: "Paint", did: "Painted", tip: "Tap the ground, then again (or ✓) to paint it", rgb });
export const LAND_TOOLS: LandTool[] = [
  { id: "raise", icon: "⬆️", name: "Raise", kind: "land", act: "Raise", did: "Raised", tip: "Half a metre up at a time, into a flat terrace; fills in water", rgb: GREEN },
  { id: "lower", icon: "⬇️", name: "Lower", kind: "land", act: "Lower", did: "Lowered", tip: "Half a metre down at a time", rgb: AMBER },
  { id: "slope", icon: "📐", name: "Ramp", kind: "land", act: "Cut ramp", did: "A ramp to walk up", tip: "At the foot of a step: ↻ turns the arrow uphill", rgb: GREEN },
  { id: "smooth", icon: "〰️", name: "Smooth", kind: "land", act: "Smooth", did: "Smoothed", tip: "Softens steps into a slope; again for softer still", rgb: GREEN },
  { id: "water", icon: "💧", name: "Water", kind: "water", act: "Dig water", did: "Water runs in", tip: "Ponds, or dig cell by cell for a stream; at a terrace's edge it falls", rgb: BLUE },
  { id: "restore", icon: "♻️", name: "As found", kind: "land", act: "Put back", did: "As you found it", tip: "Puts the ground back as it was at the start", rgb: AMBER },
  { id: "shore", icon: "🏖️", name: "Add beach", kind: "shore", act: "Add land", did: "New land", tip: "Tap the water by the shore to build the beach out", rgb: GREEN },
  { id: "sea", icon: "🌊", name: "Cut to sea", kind: "shore", act: "Cut back", did: "The sea comes in", tip: "Tap the shore to let the sea in: bays and channels", rgb: BLUE },
  paint("grass", "🟩", "Grass", [0.55, 0.75, 0.35]), paint("sand", "🟨", "Sand", [0.95, 0.88, 0.7]), paint("dirt", "🟫", "Dirt path", [0.78, 0.66, 0.46]),
  paint("paving", "⬜", "Paving", [0.88, 0.85, 0.78]), paint("meadow", "🌼", "Meadow", [0.9, 0.55, 0.7]),
];
export const landTool = (id: string) => LAND_TOOLS.find((t) => t.id === id);

export class Shaper {
  /** the brush's width in cells: 1, 3 or 5 */
  size = 1;
  constructor(private land: Land, private busy: (x: number, z: number, how: "move" | "wet" | "paint") => string | null) {}
  grow() { this.size = this.size >= 5 ? 1 : this.size + 2; }
  /** the brush's cells, the middle one first (a wide brush has its corners off) */
  private brush(x: number, z: number) {
    const c = this.land.at(x, z), out = [c], r = (this.size - 1) / 2;
    for (let k = -r; k <= r; k++) for (let i = -r; i <= r; i++) if ((i || k) && !(r === 2 && Math.abs(i) === 2 && Math.abs(k) === 2)) { const n = this.land.step(c, i, k); if (n >= 0) out.push(n); }
    return out;
  }
  private blocked = (c: number, how: "move" | "wet" | "paint") => { const [x, z] = this.land.corner(c); return this.busy(x + 0.5, z + 0.5, how); };
  /** the change the tool would make at (x, z), or why it can't */
  plan(tool: string, x: number, z: number, yaw: number): Patch | string {
    if (this.land.at(x, z) < 0) return "That's too far out to sea";
    return this.land.plans(tool as ToolId, this.brush(x, z), [Math.round(Math.sin(yaw)), Math.round(Math.cos(yaw))], this.blocked);
  }
  /** something stands where a change would be taken back */
  held(p: Patch) {
    const now = this.land.now(p);
    for (const [i, e] of p.entries()) { // (only where the ground itself would move)
      if (e.slice(2).join() === now[i]!.slice(2).join()) continue;
      const why = this.blocked(e[0]!, (e[2] ?? -99) >= SEA ? "wet" : "move"); if (why) return why;
    }
    return null;
  }

  ghost(id: string, x: number, z: number, yaw: number, out: number[]) {
    const L = this.land, t = landTool(id)!, plan = this.plan(id, x, z, yaw), bad = typeof plan === "string", col = bad ? NO : t.rgb;
    const cells = bad ? this.brush(x, z) : plan.map((e) => e[0]!), N = 4, was = new Map<number, number>();
    const pt = (c: number, i: number, k: number): [number, number] => { const [a, b] = L.corner(c); return [a + Math.min(0.98, Math.max(0.02, i / N)), b + Math.min(0.98, Math.max(0.02, k / N))]; };
    const key = (c: number, i: number, k: number) => c * 64 + k * 8 + i;
    const each = (f: (c: number, i: number, k: number) => void) => { for (const c of cells) for (let k = 0; k <= N; k++) for (let i = 0; i <= N; i++) f(c, i, k); };
    each((c, i, k) => was.set(key(c, i, k), L.heightAt(...pt(c, i, k))));
    const quad = (p: number[][], see: number) => { for (const i of [0, 1, 2, 0, 2, 3]) out.push(p[i]![0]!, p[i]![1]!, p[i]![2]!, col[0], col[1], col[2], 40 + see); };
    const sea = L.plan.waterY;
    const draw = () => {
      const y = (c: number, i: number, k: number) => Math.max(sea, was.get(key(c, i, k))!, bad ? -9 : L.heightAt(...pt(c, i, k))) + 0.09;
      const P = (c: number, i: number, k: number, yy = y(c, i, k)) => { const [a, b] = L.corner(c); return [a + i / N, yy, b + k / N]; };
      for (const c of cells) {
        for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) quad([P(c, i, k), P(c, i, k + 1), P(c, i + 1, k + 1), P(c, i + 1, k)], bad ? 0.3 : 0.38);
        // walls where the land would rise above the ground round it
        for (let j = 0; j < N && !bad; j++) for (const [a, b] of [[[j, 0], [j + 1, 0]], [[j, N], [j + 1, N]], [[0, j], [0, j + 1]], [[N, j], [N, j + 1]]] as const) {
          const lo = (q: readonly [number, number]) => was.get(key(c, q[0], q[1]))!;
          if (y(c, a[0], a[1]) - lo(a) > 0.15) quad([P(c, a[0], a[1], lo(a)), P(c, b[0], b[1], lo(b)), P(c, b[0], b[1]), P(c, a[0], a[1])], 0.6);
        }
      }
      if (id === "slope") { // an arrow uphill
        const e = bad ? undefined : plan.find((o) => o[0] === L.at(x, z)), s = e && e.length > 6 ? [e[4]! - e[3]!, e[6]! - e[3]!] : [Math.sin(yaw), Math.cos(yaw)], l = Math.hypot(s[0]!, s[1]!) || 1; // (as the ramp runs)
        const fx = s[0]! / l, fz = s[1]! / l, h = Math.max(sea, L.heightAt(x, z), was.get(key(cells[0]!, 2, 2)) ?? -9) + 0.25, w = 0.28;
        quad([[x - fz * w - fx * 0.3, h, z + fx * w - fz * 0.3], [x + fx * 0.6, h, z + fz * 0.6], [x + fx * 0.6, h, z + fz * 0.6], [x + fz * w - fx * 0.3, h, z - fx * w - fz * 0.3]], 1);
      }
    };
    if (bad) draw(); else L.preview(plan, draw);
  }
}
