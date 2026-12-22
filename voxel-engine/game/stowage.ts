/**
 * Where a crate, a barrel or an animal can stand aboard a boat, in the boat's own frame (game/boat.ts: +x the bow,
 * y = 0 the waterline, +z starboard).
 *
 * Anything goes anywhere it fits: on the hold's floor, the deck, a raised deck, or on top of other cargo. It must lie
 * inside her sides, have headroom, rest on something level under its middle and most of its foot, be within reach of
 * someone standing there, and leave the ladder, the helm and the gangway clear. `fit` says whether a spot will do and
 * how high the thing then stands; `near` finds the closest spot that will.
 */
export type Size = { hw: number; hd: number; h: number };
/** x, y (the foot), z and yaw in her frame */
export type At = [number, number, number, number];
/** (`live`: an animal, which nothing is set down on) */
export type Load = { size: Size; at: At; live?: boolean };
type Slab = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
/** ground kept clear: its middle, what it is told as */
export type Clear = { x: number; y: number; z: number; r: number; why: string };
export type Hull = {
  /** decks, stairs, masts, furniture */
  slabs: readonly Slab[];
  /** the floor everything stands on when nothing else is under it, and the walls' inside half width at (x, y) */
  floor: number; wall(x: number, y: number): number;
  clear: readonly Clear[];
};
export type Fit = { ok: boolean; at: At; why: string };

/** how high a foot can be set from where you stand, and how close two heights are to be one level */
const REACH = 1.3, LEVEL = 0.04;

/** the corners of a footprint, a hair smaller (so things set side by side don't touch) */
function corners(s: Size, x: number, z: number, yaw: number, inset = 0.012): [number, number][] {
  const c = Math.cos(yaw), n = Math.sin(yaw), a = s.hw - inset, b = s.hd - inset;
  return ([[-a, -b], [a, -b], [a, b], [-a, b]] as const).map(([lx, lz]) => [x + lx * c + lz * n, z - lx * n + lz * c]);
}
/** do two convex footprints overlap (separating axes: each side's normal) */
function overlap(p: [number, number][], q: [number, number][]) {
  for (const s of [p, q]) for (let i = 0; i < 2; i++) {
    const ax = -(s[i + 1]![1] - s[i]![1]), az = s[i + 1]![0] - s[i]![0];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of p) { const d = x * ax + z * az; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const [x, z] of q) { const d = x * ax + z * az; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 <= b0 || b1 <= a0) return false;
  }
  return true;
}
/** is (x, z) over a load's top */
export function over(l: Load, x: number, z: number, m = 0) {
  const c = Math.cos(l.at[3]), n = Math.sin(l.at[3]), dx = x - l.at[0], dz = z - l.at[2];
  return Math.abs(dx * c - dz * n) < l.size.hw + m && Math.abs(dx * n + dz * c) < l.size.hd + m;
}
export const topOf = (l: Load) => l.at[1] + l.size.h;
/** the loads standing on l */
export const onTop = <T extends Load>(l: Load, all: readonly T[]) => {
  const p = corners(l.size, l.at[0], l.at[2], l.at[3]);
  return all.filter((o) => (o as Load) !== l && Math.abs(o.at[1] - topOf(l)) < LEVEL && overlap(p, corners(o.size, o.at[0], o.at[2], o.at[3])));
};

/** can a thing of size s stand at (x, z), set there by someone whose feet are at `feet`; `extra`: more to keep clear of */
export function fit(h: Hull, loads: readonly Load[], s: Size, x: number, z: number, yaw: number, feet: number, extra: readonly Clear[] = []): Fit {
  const p = corners(s, x, z, yaw), under: { y1: number; at(x: number, z: number): boolean }[] = [];
  let base = h.floor;
  const reach = feet + REACH, no = (why: string): Fit => ({ ok: false, at: [x, base, z, yaw], why });
  const slabs: Slab[] = [], cargo: Load[] = [], herd: Load[] = [];
  for (const q of h.slabs) {
    if (Math.abs(x - (q.x0 + q.x1) / 2) > (q.x1 - q.x0) / 2 + 0.5 || Math.abs(z - (q.z0 + q.z1) / 2) > (q.z1 - q.z0) / 2 + 0.5) continue;
    if (!overlap(p, [[q.x0, q.z0], [q.x1, q.z0], [q.x1, q.z1], [q.x0, q.z1]])) continue;
    slabs.push(q);
    if (q.y1 <= reach) { base = Math.max(base, q.y1); under.push({ y1: q.y1, at: (a, b) => a >= q.x0 && a <= q.x1 && b >= q.z0 && b <= q.z1 }); }
  }
  for (const l of loads) {
    if (Math.hypot(l.at[0] - x, l.at[2] - z) > 1 || !overlap(p, corners(l.size, l.at[0], l.at[2], l.at[3]))) continue;
    if (l.live) { herd.push(l); continue; }
    cargo.push(l);
    if (topOf(l) <= reach) { base = Math.max(base, topOf(l)); under.push({ y1: topOf(l), at: (a, b) => over(l, a, b) }); }
  }
  for (const [cx, cz] of p) if (Math.abs(cz) > h.wall(cx, base + 0.06)) return no("Too close to her side");
  for (const l of cargo) if (topOf(l) > reach && l.at[1] < base + s.h) return no("Too high to reach");
  for (const l of herd) if (l.at[1] < base + s.h && topOf(l) > base) return no("An animal is standing there");
  for (const q of slabs) if (q.y1 > base + LEVEL && q.y0 < base + s.h - 0.01) return no("Something is in the way there");
  // rested on: the middle and most of the foot, on one level
  if (base > h.floor + LEVEL) {
    const c = Math.cos(yaw), n = Math.sin(yaw), held = (a: number, b: number) => under.some((u) => Math.abs(u.y1 - base) < LEVEL && u.at(a, b));
    let k = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = (i / 2) * (s.hw - 0.03), b = (j / 2) * (s.hd - 0.03); if (held(x + a * c + b * n, z - a * n + b * c)) k++; }
    if (!held(x, z) || k < 15) return no("It would tip over there");
  }
  for (const z0 of [...h.clear, ...extra]) {
    if (Math.abs(z0.y - base) > 1.5) continue;
    const c = Math.cos(yaw), n = Math.sin(yaw), dx = z0.x - x, dz = z0.z - z, a = dx * c - dz * n, b = dx * n + dz * c;
    if (Math.hypot(Math.max(0, Math.abs(a) - s.hw), Math.max(0, Math.abs(b) - s.hd)) < z0.r) return no(z0.why);
  }
  return { ok: true, at: [x, base, z, yaw], why: "" };
}
/** the spot nearest (x, z) that will do, within `far` m; else what is wrong with (x, z) itself */
export function near(h: Hull, loads: readonly Load[], s: Size, x: number, z: number, yaw: number, feet: number, far: number, extra: readonly Clear[] = []): Fit {
  const first = fit(h, loads, s, x, z, yaw, feet, extra);
  if (first.ok) return first;
  for (let r = 0.06; r <= far; r += 0.06) {
    const n = Math.max(8, Math.round(r * 40));
    let best: Fit | null = null;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, f = fit(h, loads, s, x + Math.cos(a) * r, z + Math.sin(a) * r, yaw, feet, extra);
      if (f.ok && (!best || f.at[1] < best.at[1] - 0.01)) best = f; // (beside it, sooner than up on top of something)
    }
    if (best) return best;
  }
  return first;
}
