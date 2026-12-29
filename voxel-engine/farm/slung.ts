/**
 * What you carry and do not hold: a sword in its scabbard at the left hip, an axe or a mace through a ring at the right, a
 * spear, a bow, a longsword and a shield on the back, a quiver at the belt; and the gardener's tools the same way.
 *
 * Each thing has one place on the body (`placeOf`), given in the space of the part it hangs from (character.ts: the hips or
 * the chest, facing -z) and fitted to the wearer's girth (`Body`). The character draws what `AvatarState.kit` lists, and moves the
 * hand to `reach` to take a thing or put it back. The idea of a held place and a stowed place for each thing, swapped in
 * the middle of the move, is from Cat Prisbrey's Souls-like template for Godot (public domain).
 */
import { looseTool, type ToolKind } from "./tools";
import { gripOf as heldAt, hasModel, isGreat, isPole, SHEATHED, weaponMesh } from "./weapons";
import { hx, Low, loft, ring, tube, type RGB } from "./lowmesh";
import type { Body } from "./looks";

type V3 = [number, number, number];
export type Slung = { part: "hips" | "chest"; /** where its grip is, which way its top (its +y) and its edge (its +z) point */ at: V3; up: V3; edge: V3 };
type Spot = "belt" | "hipL" | "hipR" | "backL" | "backR" | "bow";

/** the tools of game/kit.ts that hang somewhere; what is not here stays in the hand (a watering can) */
const TOOLS: Partial<Record<string, Spot>> = { axe: "hipR", sickle: "hipR", trowel: "hipR", spade: "backL", hoe: "backL", rod: "backL", scythe: "backL", pick: "backL", break: "backL", can: "hipR", lantern: "hipR" };
/** where a thing of game/arms.ts or a tool hangs, by its id (null: nowhere, it is held) */
export function spotOf(id: string): Spot | null {
  if (id === "longsword") return "backR";
  if (isGreat(id) || isPole(id)) return "backL";
  if (/(seax|knife)$/.test(id)) return "belt";
  if (/sword$/.test(id)) return "hipL";
  if (/spear$/.test(id)) return "backL";
  if (/bow$/.test(id)) return "bow";
  if (/maul$/.test(id)) return "backL";
  if (/(-axe|mace|club|hammer)$/.test(id)) return "hipR";
  return TOOLS[id] ?? null;
}
/** where the grip is on a model whose fist is not at its origin (m along the handle) */
export const gripOf = (id: string) => (id === "axe" || id === "break" ? -0.1 : hasModel(id) ? heldAt(id) : 0);

const n3 = (v: V3): V3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
/** the same place on the other side of the body */
export const across = (a: Slung): Slung => ({ part: a.part, at: [-a.at[0], a.at[1], a.at[2]], up: [-a.up[0], a.up[1], a.up[2]], edge: [-a.edge[0], a.edge[1], a.edge[2]] });
const hip = (id: string) => { const s = spotOf(id); return s === "hipL" ? "L" : s === "hipR" ? "R" : null; };
/** a left-hand thing (`left`) hangs on the other side from where the right hand would have it, unless the right hand's (`right`) hangs there */
export const crossed = (left: string, right: string | undefined) => { const h = hip(left), r = right ? hip(right) : null; return !h || !r || h === r; };
/** its place on this body, for the right hand; `layer`: how many things are under it on the back already, `thick`: what armor adds (m) */
export function placeOf(id: string, B: Body, layer: number, thick: number): Slung | null {
  const s = spotOf(id); if (!s) return null;
  const back = B.depth + B.bulge + B.back + 0.035 + thick + layer * 0.034, side = B.hipW + 0.035 + thick;
  if (s === "belt") return { part: "hips", at: [0.115, 0.045, -(B.hipD + 0.045 + thick)], up: n3([-0.93, -0.3, 0]), edge: [0, 0, -1] }; // (across the front of the belt, its grip to the right hand)
  if (s === "hipL") return { part: "hips", at: [-side - 0.01, 0.07, -0.1], up: n3([-0.1, -0.74, 0.62]), edge: [-1, 0, 0] };
  if (id === "can") return { part: "hips", at: [side + 0.1, -0.04, 0.03], up: [0, 1, 0], edge: [0, 0, -1] };
  if (id === "lantern") return { part: "hips", at: [side + 0.07, 0.03, -0.02], up: [0, 1, 0], edge: [0, 0, 1] };
  if (s === "hipR") return id === "sickle" || id === "trowel" ? { part: "hips", at: [side, 0.06, 0.05], up: n3([0.08, -0.98, 0.1]), edge: [0, 0, 1] }
    : { part: "hips", at: [side + 0.025, -0.33, 0.02], up: n3([-0.03, 0.98, -0.14]), edge: [0, 0, 1] };
  if (s === "backR") return { part: "chest", at: [0.2, 0.46, back], up: n3([-0.42, -0.9, 0]), edge: [0, 0, 1] };
  if (s === "bow") return { part: "chest", at: [-0.01, 0.2, back], up: n3([-0.5, 0.86, 0]), edge: n3([-0.86, -0.5, 0]) };
  return { part: "chest", at: [0.02, id === "scythe" ? 0.62 : 0.12, back], up: n3([0.3, 0.95, 0]), edge: [0, 0, 1] };
}
/** where the hand goes for it: the character's own space, standing (m); and whether it is the left hand's */
export const reachOf = (id: string): { at: V3; left: boolean } | null => {
  const s = spotOf(id); if (!s) return null;
  return s === "belt" ? { at: [0.14, 1.02, -0.26], left: false } : s === "hipL" ? { at: [-0.12, 1.04, -0.2], left: false } : s === "hipR" ? { at: [0.27, 0.95, 0.02], left: false } : s === "bow" ? { at: [-0.24, 1.5, 0.12], left: true } : { at: [0.22, 1.56, 0.1], left: false };
};

const LEATHER: RGB = hx("#5b3a24"), DARK: RGB = hx("#3d2718"), BRASS: RGB = hx("#b58b3c"), ASH: RGB = hx("#c9a877"), WHITE: RGB = hx("#e9e3d2"), RED: RGB = hx("#a8322a");
const made = new Map<string, Float32Array>(), once = (k: string, make: () => Float32Array) => { let m = made.get(k); if (!m) made.set(k, (m = make())); return m; };
/** the thing by itself, with no hand on it: as it hangs, and as our own hand holds it */
export const slungMesh = (id: string): Float32Array => once(id, () => weaponMesh(id) ?? looseTool(id as ToolKind));
/** a sword's scabbard, in the sword's own space: it stays on the body when the sword is drawn */
export const scabbard = (id: string): Float32Array | null => (!SHEATHED[id] ? null : once(`scabbard-${id}`, () => {
  const long = id === "longsword", S = SHEATHED[id]!, short = S.len < 0.6, y0 = S.y0 + 0.012, L = S.len + 0.012, w = S.w + 0.006, r = (y: number, a: number, b: number) => ring(8, y, a, b, b, 2.6);
  const m = loft([r(y0 - 0.002, w - 0.012, 0.004), r(y0, w + 0.004, 0.017), r(y0 + 0.05, w + 0.004, 0.017), r(y0 + 0.052, w, 0.013), r(y0 + L * 0.86, w - 0.004, 0.012), r(y0 + L * 0.862, w, 0.015), r(y0 + L, 0.012, 0.009), r(y0 + L + 0.012, 0.004, 0.004)], (row) => (row <= 2 || row >= 5 ? BRASS : LEATHER));
  if (long) m.add(tube([[-w - 0.006, y0 + 0.1, 0], [w + 0.006, y0 + 0.1, 0]], [0.02, 0.02], DARK, 6)); else for (const y of short ? [0.05, L * 0.6] : [0.13, 0.3]) m.add(tube([[-w - 0.004, y0 + y, 0], [w + 0.004, y0 + y, 0]], [0.018, 0.018], DARK, 6));
  return m.mesh();
}));
/** the quiver, its mouth up +y, with the ends of `n` arrows showing (at most six) */
export const quiver = (n: number): Float32Array => { const k = Math.max(0, Math.min(6, Math.ceil(n / 2))); return once(`quiver-${k}`, () => {
  const r = (y: number, a: number) => ring(9, y, a, a * 0.72, a * 0.72), m = new Low();
  m.add(loft([r(-0.34, 0.03), r(-0.335, 0.045), r(-0.1, 0.052), r(0.14, 0.06), r(0.142, 0.066), r(0.18, 0.067), r(0.181, 0.052), r(0.1, 0.03)], (row) => (row >= 4 ? DARK : row === 0 ? DARK : LEATHER)));
  for (let i = 0; i < k; i++) { const a = i * 2.4, q = 0.012 + 0.009 * i ** 0.7, x = Math.cos(a) * q, z = Math.sin(a) * q * 0.7, y = 0.27 + (i % 3) * 0.018, c = i % 3 ? WHITE : RED; m.add(tube([[x, 0.1, z], [x * 1.25, y + 0.05, z * 1.25]], [0.004, 0.004], ASH, 4), tube([[x * 1.1, y - 0.06, z * 1.1], [x * 1.25, y + 0.035, z * 1.25]], [0.013, 0.01], c, 4)); }
  return m.mesh();
}); };
/** where the quiver hangs */
export const quiverAt = (B: Body, thick: number): Slung => ({ part: "hips", at: [B.hipW * 0.86 + 0.03 + thick, -0.06, B.hipD * 0.62 + 0.03 + thick], up: n3([0.2, 0.96, 0.2]), edge: [0, 0, 1] });
