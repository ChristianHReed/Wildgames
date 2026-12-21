/**
 * Models made in Blender (tools/blender/voxel_export.py writes them as JSON): a flat-coloured triangle list in the
 * engine's own format (x y z r g b a vertex, metres, y up, front +z, standing on y = 0), ready to be a Part.
 *
 *   import well from "./well.json";                    // (esbuild bundles JSON)
 *   add("well", [blenderPart(well)], [at(12, -4)]);    // a smooth thing, like any other kind
 *
 * Check a model first with `npm run asset -- file model.json --budget N`.
 */
import type { Part } from "./farm-scene";

export type BlenderModel = { name: string; tris: number[]; size?: number[]; palette?: Record<string, number> };

/** the model's triangles, checked: whole triangles, finite numbers, colours 0..1 */
export function blenderTris(m: BlenderModel): number[] {
  const t = m.tris;
  if (!Array.isArray(t) || t.length % 18) throw new Error(`${m.name}: not a whole number of triangles`);
  for (let i = 0; i < t.length; i++) {
    const v = t[i]!;
    if (!Number.isFinite(v) || (i % 6 >= 3 && (v < 0 || v > 1))) throw new Error(`${m.name}: bad value at ${i}`);
  }
  return t;
}

/** the model as a smooth, solid part (drawn as its own triangles, broken like voxels where it is hit) */
export function blenderPart(m: BlenderModel): Part { return { tris: blenderTris(m), solid: true, smooth: true }; }
