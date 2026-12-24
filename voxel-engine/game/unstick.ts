/**
 * Getting unstuck close to where you are ("Unstuck me" in the menu, The Realm): the nearest open ground that you can
 * walk away from, so not a gap between two walls, a pen or the inside of a shut house. With no such ground close by
 * (far out on the water) it is the nearest shore.
 */
import { Player, type Extra } from "../farm/player";
import type { World } from "../farm/world";

export type Freed = { x: number; y: number; z: number; shore: boolean };

/** looked over closely this far out; the flood's step, how far it must get, and how many places it may try */
const NEAR = 60, CELL = 0.5, AWAY = 10, MOST = 900;

/** open ground at least `least` metres from (x, z); null if there is no dry land at all */
export function openGround(w: World, extra: Extra | null, x0: number, z0: number, least: number): Freed | null {
  const S = w.scene, probe = new Player(w, { x: x0, y: 0, z: z0, yaw: 0 });
  if (extra) probe.extra = extra;
  const clear = (x: number, y: number, z: number) => { probe.x = x; probe.y = y; probe.z = z; return !probe.stuck(); };
  /** where the feet come to rest at (x, z), stepping there from height y; null for a wall, a drop or deep water */
  const step = (x: number, y: number, z: number) => {
    if (S.heightAt(x, z) < S.waterY - 0.6 || !clear(x, y + 0.4, z)) return null;
    for (let h = y + 0.3; h > y - 0.8; h -= 0.1) if (!clear(x, h, z)) return h + 0.1;
    return null;
  };
  /** places already found to be shut in */
  const shut = new Set<string>(), key = (x: number, z: number) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
  const free = (x: number, y: number, z: number) => {
    if (shut.has(key(x, z))) return false;
    const seen = new Set([key(x, z)]), open = [[x, y, z, 0]];
    while (open.length && seen.size < MOST) {
      let b = 0; for (let i = 1; i < open.length; i++) if (open[i]![3]! > open[b]![3]!) b = i; // (the furthest out first)
      const [px, py, pz] = open.splice(b, 1)[0]!;
      for (const [dx, dz] of [[CELL, 0], [-CELL, 0], [0, CELL], [0, -CELL]] as const) {
        const nx = px! + dx, nz = pz! + dz, k = key(nx, nz); if (seen.has(k)) continue;
        const h = step(nx, py!, nz); if (h === null) continue;
        const d = Math.hypot(nx - x, nz - z); if (d >= AWAY) return true;
        seen.add(k); open.push([nx, h, nz, d]);
      }
    }
    for (const k of seen) shut.add(k);
    return false;
  };
  const near = (cx: number, cz: number, from: number) => {
    for (let r = from; r <= NEAR; r += 1) for (let i = 0, n = Math.max(1, Math.ceil(r * 4)); i < n; i++) {
      const a = (i / n) * Math.PI * 2, x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r, g = S.heightAt(x, z);
      if (g < S.waterY + 0.1) continue;
      const y = step(x, g + 0.4, z); if (y === null || Math.abs(y - g) > 0.6) continue; // (on the ground itself, not on a wall or a roof)
      let sky = true; for (let h = 2; h < 7 && sky; h += 0.3) sky = !w.solid(x, y + h, z) && !extra?.solid(x, y + h, z);
      if (sky && free(x, y, z)) return { x, y, z };
    }
    return null;
  };
  const here = near(x0, z0, least); if (here) return { ...here, shore: false };
  // the nearest shore, by the lie of the land
  const far = S.reach ?? S.half;
  for (let r = Math.max(NEAR, least); r < far * 3; r *= 1.04) for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2, x = x0 + Math.sin(a) * r, z = z0 + Math.cos(a) * r;
    if (Math.max(Math.abs(x), Math.abs(z)) > far - 20 || S.heightAt(x, z) < S.waterY + 0.4) continue;
    const at = near(x, z, 0); if (at) return { ...at, shore: S.heightAt(x0, z0) < S.waterY };
  }
  return null;
}
