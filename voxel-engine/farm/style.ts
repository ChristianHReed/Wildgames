/**
 * The look. "Cozy" (the default) is a soft storybook style: warm pastel light, gentle two-tone shading with
 * lavender shadows, clean painted surfaces, puffy clouds, bright teal water, a deep blue night, and friendlier
 * chunky proportions (a bigger head on the characters). ?style=real goes back to the earlier photographic look.
 * The viewer's shaders choose by `#ifdef COZY`.
 */
export const COZY = typeof location === "undefined" || new URLSearchParams(location.search).get("style") !== "real";

/**
 * "Toon" (a land asks for it with `useToon`, before anything is built): drawn like a painted animated film of old
 * Europe: people with natural proportions, soft round faces, plain clear eyes and soft locks of hair, flat two-tone
 * shading with a drawn line round them, and a painted sky. The Realm asks; Fair Shores keeps the chunky look.
 */
export let TOON = false;
/** how much bigger than life a character's head is drawn */
export let HEAD = COZY ? 1.38 : 1;
export function useToon() { if (!COZY) return; TOON = true; HEAD = 1.22; }
/** where the head joins the chest, above the waist (m): the chin is just over it, and the neck shows from the collar up to it */
export const NECK = 0.515;
/** the shoulder joints' height above the waist (m) */
export const SHOULDER = 0.366;

/** cozy proportions: a mesh (7 floats a vertex: position, colour, alpha) grown by k about its own origin, wider by w in x and z */
export function chunky(f: Float32Array, k: number, w = 1) {
  if (!COZY) return f;
  for (let i = 0; i < f.length; i += 7) { f[i] = f[i]! * k * w; f[i + 1] = f[i + 1]! * k; f[i + 2] = f[i + 2]! * k * w; }
  return f;
}
