/**
 * Waves on the open sea, one formula for the GPU (the sea surface and its shading, farm/viewer.ts) and the CPU (a
 * boat riding them, game/boat.ts), so a hull rises and pitches with the very crest you see under it.
 *
 *  - The swell: three long waves from the open sea, summed. `swell` (sky.ts) is how high a crest stands above the
 *    still water line: ~7 cm in the calm home waters, a metre and more out on the open ocean.
 *  - A storm's chop: three short steep waves on top (`chop` 0..1), with white caps on their crests.
 *
 * Both run on one clock (`seaClock`), the page's own seconds, which the viewer hands the shaders as uSeaT.
 */

/** dir x, dir z, wavelength (m), share of the swell's height */
const SWELL: readonly (readonly [number, number, number, number])[] = [
  [0.8, 0.6, 24, 0.55], [0.34, 0.94, 14.5, 0.3], [0.96, -0.28, 8.6, 0.15],
];
/** dir x, dir z, wavelength (m): each a third of the chop's height (CHOP_H at chop 1) */
const CHOP: readonly (readonly [number, number, number])[] = [[0.62, 0.78, 3.7], [-0.5, 0.87, 2.6], [0.92, 0.38, 4.5]];
export const CHOP_H = 0.32;
const G = 9.8;
const k = (l: number) => (2 * Math.PI) / l, w = (l: number) => Math.sqrt(G * k(l));

const T0 = typeof performance !== "undefined" ? performance.now() : 0;
/** the waves' clock (s) */
export const seaClock = () => ((typeof performance !== "undefined" ? performance.now() : 0) - T0) / 1000;

/** the sea's height over the still water line at a point (m) */
export function waveHeight(x: number, z: number, t: number, swell: number, chop: number) {
  let h = 0;
  for (const [dx, dz, l, a] of SWELL) h += a * Math.sin(k(l) * (dx * x + dz * z) - w(l) * t);
  h *= swell;
  if (chop > 0) { let c = 0; for (const [dx, dz, l] of CHOP) c += Math.sin(k(l) * (dx * x + dz * z) - w(l) * t + 1.3); h += (c / 3) * CHOP_H * chop; }
  return h;
}

const f = (n: number) => n.toFixed(5);
/**
 * GLSL: `float seaH(vec2 p)` the height and `vec2 seaG(vec2 p, float fade)` its slope (d/dx, d/dz), the short
 * waves' share scaled by `fade` (1 near, 0 far: they shimmer when smaller than a pixel). Needs uniforms uSeaT,
 * uSwell, uChop.
 */
export const SEA_GLSL = `
uniform float uSeaT; uniform float uSwell; uniform float uChop;
float seaH(vec2 p) {
  float h = 0.0, c = 0.0;
${SWELL.map(([dx, dz, l, a]) => `  h += ${f(a)} * sin(${f(k(l))} * dot(vec2(${f(dx)}, ${f(dz)}), p) - ${f(w(l))} * uSeaT);`).join("\n")}
${CHOP.map(([dx, dz, l]) => `  c += sin(${f(k(l))} * dot(vec2(${f(dx)}, ${f(dz)}), p) - ${f(w(l))} * uSeaT + 1.3);`).join("\n")}
  return h * uSwell + c * ${f(CHOP_H / 3)} * uChop;
}
vec2 seaG(vec2 p, float fade) {
  vec2 g = vec2(0.0), c = vec2(0.0);
${SWELL.map(([dx, dz, l, a], i) => `  g += vec2(${f(dx)}, ${f(dz)}) * ${f(a * k(l))} * cos(${f(k(l))} * dot(vec2(${f(dx)}, ${f(dz)}), p) - ${f(w(l))} * uSeaT)${i === 2 ? " * fade" : ""};`).join("\n")}
${CHOP.map(([dx, dz, l]) => `  c += vec2(${f(dx)}, ${f(dz)}) * ${f(k(l))} * cos(${f(k(l))} * dot(vec2(${f(dx)}, ${f(dz)}), p) - ${f(w(l))} * uSeaT + 1.3);`).join("\n")}
  return g * uSwell + c * ${f(CHOP_H / 3)} * uChop * fade;
}
`;

/**
 * The near sea surface: a grid that follows the eye (the shader moves it by uSeaOff, in whole cells so the
 * vertices never swim), fine close by and coarser further out, with no cracks (one set of x lines and one of z
 * lines for the whole grid). Vertices carry alpha 38: the vertex shader lifts them on the waves (fading to flat
 * by ~90 m, where the cells grow too big to show a wave) and moves them with the eye. Colour = the face normal
 * (straight up) for the water shader.
 */
export const SEA_STEP = 1.5;
export function seaGrid(y: number, R: number): Float32Array {
  const xs: number[] = [];
  for (let x = 0; x <= 42; x += SEA_STEP) xs.push(x);
  let x = xs[xs.length - 1]!, st = SEA_STEP;
  while (x < R) { st *= 1.22; x = Math.min(R, x + st); xs.push(x); }
  const L = [...xs.slice(1).reverse().map((v) => -v), ...xs], n = L.length, v = new Float32Array((n - 1) * (n - 1) * 6 * 7);
  let o = 0;
  const put = (px: number, pz: number) => { v[o++] = px; v[o++] = y; v[o++] = pz; v[o++] = 0.5; v[o++] = 1; v[o++] = 0.5; v[o++] = 38; };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
    const x0 = L[i]!, x1 = L[i + 1]!, z0 = L[j]!, z1 = L[j + 1]!;
    put(x0, z0); put(x1, z0); put(x1, z1); put(x0, z0); put(x1, z1); put(x0, z1); // (the same turn as every quad of the old sea)
  }
  return v;
}
