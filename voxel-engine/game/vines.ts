/**
 * The grape harvest: every length of vine on a trellis (the scene kinds `vines-N`, island/chain/props.ts `vineRow`)
 * gives a few bunches to whoever walks along it, and has ripe ones again after a few minutes. The treading vat turns
 * them into wine.
 */
export type VineRow = { x: number; y: number; z: number; yaw: number; picked: number };
/** half the length of a row (m), how close you must stand to it, how far above or below you its foot may be */
const HALF = 2.2, REACH = 1.5, STEP = 1.1;
/** seconds until a picked row is ripe again; grapes a picking gives */
const RIPEN = 600, YIELD = 4;

export class Vines {
  rows: VineRow[];
  constructor(list: { x: number; y: number; z: number; yaw: number }[]) { this.rows = list.map((r) => ({ x: r.x, y: r.y, z: r.z, yaw: r.yaw, picked: -1e9 })); }
  /** the nearest ripe row beside (x, z), on the terrace whose floor is at y */
  ripeNear(x: number, y: number, z: number, now: number) {
    let best: VineRow | null = null, bd = REACH;
    for (const r of this.rows) {
      const dx = x - r.x, dz = z - r.z;
      if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(y - r.y) > STEP || now - r.picked < RIPEN) continue;
      const c = Math.cos(r.yaw), s = Math.sin(r.yaw), along = Math.max(0, Math.abs(dx * c - dz * s) - HALF), d = Math.hypot(along, dx * s + dz * c);
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  pick(r: VineRow, now: number) { r.picked = now; return YIELD; }
}
