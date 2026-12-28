/**
 * Grass and wild flowers as a living carpet (a scene asks for it with `Scene.grass`; The Realm does).
 *
 * The land is not sent to the graphics chip blade by blade. One small clump of blades and one flower are kept there, and
 * drawn many times over: every 4 m patch near you (a chunk's ground) is only a list of where its clumps stand, 20 bytes
 * each. The shader bends each blade, so wind, footsteps and thinning out with distance cost the processor nothing, and all
 * the light is worked out at the corners, not for every pixel.
 *
 *  - A patch's clumps are in shuffled order. Further off fewer of them are drawn, a little broader, and each one sinks into
 *    the ground before it is left out, so nothing pops. At the edge of the ring the last ones are the colour of the ground.
 *  - Where a clump stands, how tall and which flower come from the place alone: the same each time you come by.
 *  - Mown (`cut`), a clump becomes stubble and what was on it falls over (shellcore.ts `topple`); a day later it has
 *    grown again (`regrow`). Dug up (`clear`), it is gone for good.
 */
import type { World } from "./world";
import type { Scene } from "./scene";

type RGB = readonly [number, number, number];
/** ground heights, colours and what grows are asked for on a grid this many wide over a patch (every 0.8 m) */
const G = 6;

/** clumps along a patch's side, and in a patch; metres of a patch */
const N = 16, ALL = N * N, SIDE = 4;
/** the most flowers in a patch */
const BLOOMS = 96;
/** bytes an instance takes: x y z (floats); turn, height, chance, rank (bytes); r g b, kind (bytes) */
const BYTES = 20;
/** a clump's full height byte is this many metres */
const TALLEST = 1.0;
/** how far the grass reaches (m) and how thick it is, for each graphics tier (quality.ts) */
const REACH: readonly [number, number][] = [[48, 1], [40, 1], [32, 0.75], [24, 0.55]];
/** how high the stubble stands (m) */
const STUB = 0.07;

/** the flowers: petal colour, how tall against the grass, and a share of the drifts. The shader has their shapes (`KIND`).
 * These are the summer's; the same plants flower as others in spring and autumn (`SPRING`, `AUTUMN`), and a few snowdrops in winter */
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as RGB;
const FLOWERS: { rgb: RGB; tall: number }[] = [
  { rgb: hex("#fbf8ee"), tall: 0.36 }, // ox-eye daisy
  { rgb: hex("#e0301e"), tall: 0.42 }, // poppy
  { rgb: hex("#f7cf1e"), tall: 0.32 }, // buttercup
  { rgb: hex("#4d6fe0"), tall: 0.42 }, // cornflower
  { rgb: hex("#9a63d6"), tall: 0.5 }, //  meadow sage, a spike
  { rgb: hex("#ee8fbd"), tall: 0.34 }, // pink campion
];

const h2 = (x: number, z: number, s: number) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const soft = (x: number, z: number, s: number) => {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return (h2(i, j, s) * (1 - u) + h2(i + 1, j, s) * u) * (1 - v) + (h2(i, j + 1, s) * (1 - u) + h2(i + 1, j + 1, s) * u) * v;
};
/** the slots of a patch in shuffled orders, so that the first so many of them are always spread over all of it */
const ORDERS = [0, 1, 2, 3, 4, 5, 6, 7].map((s) => {
  // (by quarters of quarters: every run of slots is spread evenly, not only on the whole)
  const out: { i: number; k: number }[] = [];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    let k = 0;
    for (let b = 0, w = 0.25; 1 << b < N; b++, w /= 4) { const q = ((x >> b) & 1) | (((z >> b) & 1) << 1), turn = Math.floor(h2(x >> (b + 1), z >> (b + 1), 70 + s * 9 + b) * 4); k += [0, 2, 3, 1][(q + turn) & 3]! * w; }
    out.push({ i: z * N + x, k: k + h2(x, z, s) * 1e-3 });
  }
  return Uint8Array.from(out.sort((a, b) => a.k - b.k).map((o) => o.i));
});

// ── the models: one clump of blades in three grades, one flower in two ──
const BLADES = 11;
/** a clump's blades: 8 numbers a corner: root x z, how far along (0..1), side (-1..1); turn, lean, height, chance */
function clump(blades: number, steps: number) {
  const v: number[] = [], ix: number[] = [];
  for (let b = 0; b < blades; b++) {
    const a = b * 2.39996, r = 0.03 + 0.15 * Math.sqrt(h2(b, 1, 5)), turn = a + (h2(b, 2, 5) - 0.5) * 1.6, lean = 0.25 + 0.6 * h2(b, 3, 5), tall = b ? 0.55 + 0.45 * h2(b, 4, 5) : 1, luck = h2(b, 5, 5);
    const at = v.length / 8, corner = (t: number, s: number) => v.push(Math.cos(a) * r, Math.sin(a) * r, t, s, turn, lean, tall, luck);
    for (let k = 0; k < steps; k++) { corner(k / steps, -1); corner(k / steps, 1); }
    corner(1, 0);
    for (let k = 0; k + 1 < steps; k++) { const o = at + k * 2; ix.push(o, o + 1, o + 3, o, o + 3, o + 2); }
    const o = at + (steps - 1) * 2; ix.push(o, o + 1, o + 2);
  }
  return { v, ix };
}
/** a flower plant: three stems, each with leaves, petals and an eye. 8 numbers a corner: root x z, along the stem, side;
 * then part (0 stem, 1 petal, 2 eye, 3 leaf), its angle, how far out (0..1), and which stem (0..1) */
function flower(near: boolean) {
  const v: number[] = [], ix: number[] = [], P = near ? 8 : 4;
  for (let n = 0; n < 3; n++) {
    const a = n * 2.1 + 0.4, r = 0.045 + 0.05 * n, x = Math.cos(a) * r, z = Math.sin(a) * r, luck = [0.05, 0.45, 0.85][n]!;
    const c = (t: number, s: number, part: number, ang: number, out: number) => v.push(x, z, t, s, part, ang, out, luck) / 8 - 1;
    if (near) { const p = [c(0, -1, 0, 0, 0), c(0, 1, 0, 0, 0), c(1, 1, 0, 0, 0), c(1, -1, 0, 0, 0)]; ix.push(p[0]!, p[1]!, p[2]!, p[0]!, p[2]!, p[3]!); }
    else ix.push(c(0, -1, 0, 0, 0), c(0, 1, 0, 0, 0), c(1, 0, 0, 0, 0));
    if (near) for (let k = 0; k < 2; k++) { const g = a + k * 2.6 + 0.8, t = 0.1 + 0.22 * k; ix.push(c(t, -1, 3, g, 0), c(t, 1, 3, g, 0), c(t, 0, 3, g, 1)); }
    for (let k = 0; k < P; k++) { // a petal: from the middle out, broad at its shoulders
      const g = (k / P) * Math.PI * 2, m = c(1, 0, 1, g, 0), l = c(1, -1, 1, g, 0.62), q = c(1, 1, 1, g, 0.62), e = c(1, 0, 1, g, 1);
      ix.push(m, l, q, l, e, q);
    }
    if (near) { const top = c(1, 0, 2, 0, 0), ring = [0, 1, 2, 3, 4].map((k) => c(1, 0, 2, (k / 5) * Math.PI * 2, 1)); for (let k = 0; k < 5; k++) ix.push(top, ring[k]!, ring[(k + 1) % 5]!); }
  }
  return { v, ix };
}

/** what both shaders share, after the viewer's own light and haze (viewer.ts LIB) */
const HEAD = `
precision highp float; precision highp sampler2DShadow; precision highp sampler3D;
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB;
layout(location=2) in vec3 iAt; layout(location=3) in vec4 iHow; layout(location=4) in vec4 iCol;
uniform mat4 uVP; uniform mat4 uLight; uniform float uWind; uniform float uSeason; uniform float uSnow;
uniform sampler2DShadow uShadow; uniform sampler3D uAO; uniform vec3 uW0; uniform vec3 uWS; uniform vec4 uAOR;
// uRing: how far the grass reaches, and how thick it is; uPush: who walks through it (x y z, how wide they are)
uniform vec2 uRing; uniform vec4 uPush[8]; uniform int uPushN;
uniform vec4 uLP[16]; uniform vec3 uLB0[16]; uniform vec3 uLB1[16]; uniform vec3 uLC[16]; uniform int uNL;
out vec3 vC;
`;
const BODY = `
float occ(vec3 p) { if (any(lessThan(p.xz, uAOR.xy)) || any(greaterThan(p.xz, uAOR.zw))) return 0.0; vec3 t = (p - uW0) / uWS; return textureLod(uAO, vec3(t.x, t.z, t.y), 0.0).r; }
/** how thick the grass is drawn d metres off (Grass.share) */
float share(float d) { return uRing.y * mix(1.1, 0.24, smoothstep(9.0, uRing.x * 0.85, d)); }
/** how the wind leans a thing h m tall here: the same gusts as the crops' (viewer.ts VS) */
vec2 blow(vec2 p, float h, out float gust) {
  float wave = sin(dot(p, vec2(0.42, 0.27)) - uTime * 1.7);
  gust = 0.55 + 0.45 * wave + 0.25 * sin(dot(p, vec2(-0.9, 1.3)) - uTime * 2.9);
  float flutter = sin(uTime * 4.3 + p.x * 3.1 + p.y * 2.3);
  return (vec2(0.84, 0.54) * (0.05 + 0.24 * gust) + vec2(-0.54, 0.84) * 0.05 * flutter) * h * uWind;
}
/** feet part the grass: which way it is pushed, and how hard (0..1) */
vec3 parted(vec3 p) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uPushN) break;
    vec2 d = p.xz - uPush[i].xz; float l = length(d), k = (1.0 - smoothstep(uPush[i].w * 0.35, uPush[i].w, l)) * step(abs(p.y - uPush[i].y), 0.9);
    if (k > o.z) o = vec3(d / max(l, 0.02), k);
  }
  return o;
}
/** the ground's own paint, as the viewer's main shader mixes it (its cozy palette and the seasons) */
vec3 paint(vec3 c, float straw, bool blade) {
  vec3 base = pow(c, vec3(2.2));
#ifdef COZY
  float gr = smoothstep(0.0, 0.08, base.g - max(base.r, base.b) * 0.9);
  base = mix(base, base * vec3(0.5, 0.9, 1.1), gr * 0.8);
#endif
  float green = max(smoothstep(0.02, 0.12, c.g - max(c.r, c.b)), straw);
  float sp = max(0.0, 1.0 - uSeason) + max(0.0, uSeason - 3.0), au = max(0.0, 1.0 - abs(uSeason - 2.0)), wi = max(0.0, 1.0 - abs(uSeason - 3.0));
  float bl = dot(base, vec3(0.3, 0.55, 0.15));
  base = mix(base, base * vec3(0.72, 1.22, 0.55), sp * green);
  if (blade) green = max(green, 0.75); // (the pale meadows' grass turns too)
  base = mix(base, mix(base, vec3(0.5, 0.36, 0.09) * (0.5 + bl * 2.0), 0.62), au * green * 0.8);
  return mix(base, vec3(0.3, 0.24, 0.15) * (0.5 + bl * 2.0), wi * green * 0.7);
}
/** the light at a place on something soft and upright: sun with the tree and house shadows, sky, lamps */
vec3 lightOn(vec3 root, vec3 n, float glow, out float sh) {
  vec4 L = uLight * vec4(root + vec3(0.0, 0.12, 0.0), 1.0); vec3 lc = L.xyz / L.w * 0.5 + 0.5;
  sh = any(lessThan(lc.xy, vec2(0.0))) || any(greaterThan(lc, vec3(1.0))) ? 1.0 : textureLod(uShadow, vec3(lc.xy, lc.z - 0.0008), 0.0);
  float sky3 = clamp(1.0 - 3.0 * 0.2 * occ(root + vec3(0.0, 1.9, 0.0)), 0.45, 1.0), ao = clamp(1.0 - 0.7 * occ(root + vec3(0.0, 0.35, 0.0)), 0.5, 1.0);
#ifdef COZY
  float w = clamp((dot(n, uSun) + 0.2) / 1.2, 0.0, 1.0), ndl = mix(w, smoothstep(0.08, 0.42, w), 0.6);
  vec3 skyL = mix(mix(vec3(0.46, 0.5, 0.78), vec3(0.6, 0.74, 1.0), 0.5 + 0.5 * n.y), vec3(0.82, 0.56, 0.66), uDusk * 0.55);
  vec3 l = SUN * (ndl * 0.86 + glow) * sh + skyL * sky3 * ao * 0.92 * mix(0.1, 1.0, uDay) * (1.0 - 0.25 * uCloud);
#else
  vec3 l = SUN * (max(dot(n, uSun), 0.0) + glow) * sh + mix(vec3(0.30, 0.40, 0.55), vec3(0.45, 0.62, 0.95), 0.5 + 0.5 * n.y) * sky3 * ao * 0.78 * mix(0.06, 1.0, uDay) * (1.0 - 0.3 * uCloud);
#endif
  l *= 1.0 - 0.22 * uWet;
  for (int i = 0; i < 5; i++) { // (the nearest lamps are first)
    if (i >= uNL) break;
    if (any(lessThan(root, uLB0[i] - 0.03)) || any(greaterThan(root, uLB1[i] + 0.03))) continue;
    vec3 d = uLP[i].xyz - root; float d2 = dot(d, d); l += uLC[i] * uLP[i].w * (0.2 + 0.8 * max(d.y, 0.0) * inversesqrt(d2)) / (1.0 + d2 * 0.45);
  }
  return l;
}
/** toward the sun, blades and petals let its light through */
float through(vec3 p) { return pow(max(dot(normalize(p - uEye), uSun), 0.0), 3.0); }
void hide() { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); vC = vec3(0.0); }
`;
const BLADE_VS = (lib: string) => `#version 300 es
${HEAD}${lib}${BODY}
void main(){
  float d = distance(iAt, uEye), have = share(d), rank = iHow.w, up = smoothstep(0.0, 0.1, have - rank) * (1.0 - smoothstep(uRing.x * 0.7, uRing.x, d));
  if (up <= 0.0) { hide(); return; }
  float t = aA.z, turn = iHow.x * 6.28318, c = cos(turn), s = sin(turn), h = iHow.y * ${TALLEST.toFixed(2)} * aB.z * up;
  bool stub = iCol.a > 0.5;
  float away = smoothstep(6.0, uRing.x * 0.7, d);
  h *= 1.0 - 0.35 * uSnow; // (snow weighs it down)
  vec2 r0 = vec2(aA.x * c + aA.y * s, -aA.x * s + aA.y * c) * (1.0 + 0.5 * away);
  float a = aB.x + turn; vec2 dir = vec2(cos(a), sin(a));
  vec3 root = vec3(iAt.x + r0.x, iAt.y - 0.02, iAt.z + r0.y);
  float gust; vec2 w = blow(iAt.xz, h, gust); vec3 push = parted(iAt);
  float lean = aB.y * (stub ? 0.15 : 1.0), t2 = t * t;
  vec2 off = dir * lean * h * t2 + w * t2 + push.xy * push.z * t * min(h, 0.5) * 0.9;
  float y = h * t * (1.0 - 0.28 * lean * t) * (1.0 - 0.55 * push.z * t) - dot(w, w) * t2 * 0.6;
  // broader further off, where there are fewer; turned halfway to the eye, so none is seen as a line
  vec2 e = normalize(root.xz - uEye.xz), side = normalize(mix(vec2(-dir.y, dir.x), vec2(-e.y, e.x) * sign(dot(vec2(-dir.y, dir.x), vec2(-e.y, e.x)) + 1e-4), 0.55));
  float wide = (0.0105 + 0.006 * aB.w) * (1.0 + 0.13 * d) * (stub ? 0.8 : 1.0) / sqrt(max(have, 0.2)) * uRing.y;
  vec3 p = root + vec3(off.x, y, off.y) + vec3(side.x, 0.0, side.y) * aA.w * wide * (1.0 - 0.45 * t);
  // colour: dark and close at the root, the ground's own green, bright and a little yellow at the tip
  float luck = fract(aB.w * 7.0 + iHow.z * 13.0), dry = smoothstep(0.42, 0.62, iHow.y * ${TALLEST.toFixed(2)}) * step(0.55, luck) * t;
  vec3 g = paint(mix(iCol.rgb, vec3(0.78, 0.7, 0.42), dry * 0.75), dry, true);
  g *= mix(vec3(0.86, 0.95, 0.9), vec3(1.16, 1.08, 0.86), luck);
  float tip = stub ? 0.75 : t;
  vec3 col = g * mix(mix(0.34, 0.74, away), mix(1.42, 1.12, away), tip);
  col *= 1.0 + 0.16 * (gust - 0.55) * t * min(uWind, 1.5); // (a gust shows as a pale wave)
  col = mix(col, vec3(0.86, 0.9, 0.96), smoothstep(0.35, 0.9, uSnow) * smoothstep(0.35, 1.0, t) * 0.75);
  float sh; vec3 n = normalize(vec3(dir.x * 0.28 * t, 1.0, dir.y * 0.28 * t));
  vec3 lit = col * lightOn(iAt, n, 0.5 * through(p) * t, sh);
  vC = toScreen(haze(lit, p)); gl_Position = uVP * vec4(p, 1.0);
}`;
const FLOWER_VS = (lib: string) => `#version 300 es
${HEAD}${lib}${BODY}
// each kind's shape: petal length, breadth, how far they stand up (0 flat, 1 upright), how far down the stem they go
const vec4 KIND[6] = vec4[6](vec4(0.042, 0.42, 0.12, 0.0), vec4(0.046, 1.05, 0.5, 0.0), vec4(0.024, 1.0, 0.55, 0.0), vec4(0.034, 0.6, 0.4, 0.0), vec4(0.026, 0.9, 0.35, 0.42), vec4(0.034, 0.85, 0.15, 0.0));
const vec3 EYE[6] = vec3[6](vec3(0.96, 0.7, 0.1), vec3(0.13, 0.1, 0.12), vec3(0.93, 0.66, 0.08), vec3(0.28, 0.2, 0.6), vec3(0.5, 0.3, 0.75), vec3(0.98, 0.9, 0.8));
// the other seasons' flowers: what each kind is then
const vec3 SPRING[6] = vec3[6](vec3(0.99, 0.98, 0.96), vec3(0.98, 0.93, 0.55), vec3(0.97, 0.8, 0.12), vec3(0.45, 0.6, 0.94), vec3(0.55, 0.36, 0.78), vec3(0.93, 0.77, 0.9)); // anemone, primrose, cowslip, forget-me-not, violet, lady's smock
const vec3 AUTUMN[6] = vec3[6](vec3(0.94, 0.91, 0.84), vec3(0.72, 0.3, 0.24), vec3(0.93, 0.68, 0.14), vec3(0.5, 0.44, 0.78), vec3(0.66, 0.3, 0.56), vec3(0.84, 0.6, 0.82)); // yarrow, sorrel, hawkbit, scabious, knapweed, meadow saffron
void main(){
  float d = distance(iAt, uEye), up = smoothstep(0.0, 0.1, mix(1.0, 0.45, smoothstep(10.0, uRing.x * 0.8, d)) - iHow.w) * (1.0 - smoothstep(uRing.x * 0.72, uRing.x * 0.97, d));
  // spring and summer are full, autumn thin; in winter there are only a few snowdrops
  float sp = max(0.0, 1.0 - uSeason) + max(0.0, uSeason - 3.0), au = max(0.0, 1.0 - abs(uSeason - 2.0)), wi = max(0.0, 1.0 - abs(uSeason - 3.0));
  int k = int(iCol.a * 255.0 + 0.5);
  up *= step(iHow.z * 0.98, 1.0 - 0.6 * au - (k == 0 ? 0.65 : 1.0) * wi) * (1.0 - 0.3 * sp - 0.55 * wi);
  if (up <= 0.0 || iHow.y <= 0.0) { hide(); return; }
  float turn = iHow.x * 6.28318, c = cos(turn), s = sin(turn), luck = fract(aB.w + iHow.z), h = iHow.y * ${TALLEST.toFixed(2)} * (0.72 + 0.28 * luck) * up * (1.0 - 0.5 * uSnow);
  vec2 r0 = vec2(aA.x * c + aA.y * s, -aA.x * s + aA.y * c);
  vec3 root = vec3(iAt.x + r0.x, iAt.y - 0.02, iAt.z + r0.y);
  float gust; vec2 w = blow(iAt.xz, h, gust) * 0.8; vec3 push = parted(iAt);
  vec2 lean = r0 * 1.1 * h / 0.4;
  float part = aB.x, t = aA.z; vec4 K = KIND[k];
  float big = 1.0 + 0.075 * d; // (a flower far off is still a dot of colour)
  vec3 col; float open = 1.0, y = 0.0; vec3 o = vec3(0.0);
  vec2 e = normalize(root.xz - uEye.xz); vec3 side = vec3(-e.y, 0.0, e.x);
  if (part > 0.5 && part < 1.5) t -= K.w * floor(aB.y / 6.28318 * 7.99) / 8.0; // (a spike's petals go up it in a turn)
  float t2 = t * t; vec3 at = vec3((lean + w) * t2 + push.xy * push.z * t * h * 0.8, 0.0).xzy;
  at.y = h * t * (1.0 - 0.5 * push.z * t) - dot(w, w) * t2 * 0.6;
  if (part < 0.5) { o = side * aA.w * 0.0045 * (1.0 + 0.12 * d); col = paint(vec3(0.33, 0.52, 0.2), 0.0, true) * mix(0.55, 1.1, t); }
  else if (part > 2.5) { // a leaf
    vec3 l = vec3(cos(aB.y + turn), 0.55, sin(aB.y + turn)); o = l * aB.z * 0.11 + vec3(-l.z, 0.0, l.x) * aA.w * 0.013; col = paint(vec3(0.36, 0.56, 0.22), 0.0, true) * mix(0.6, 1.2, aB.z);
  } else {
    float a = aB.y * (K.w > 0.0 ? 2.6 : 1.0) + turn + luck * 3.0, R = K.x * big * (0.85 + 0.3 * luck);
    vec3 l = vec3(cos(a), 0.0, sin(a)), f = normalize(vec3(w.x * 2.0 - e.x * 0.35, 1.0, w.y * 2.0 - e.y * 0.35)); // (it looks up, and a little your way)
    l = normalize(l - f * dot(l, f)); vec3 b = cross(f, l);
    if (part < 1.5) {
      o = l * aB.z * R * (1.0 - 0.45 * K.z) + f * R * K.z * aB.z * aB.z * 1.1 + b * aA.w * R * 0.5 * K.y;
      col = paint(mix(mix(iCol.rgb, SPRING[k], sp), AUTUMN[k], au), 0.0, false) * mix(0.72, 1.1, aB.z) * (0.92 + 0.16 * luck);
    } else { o = l * aB.z * R * (k == 1 ? 0.3 : 0.27) + f * R * (0.22 - 0.16 * aB.z); if (K.w > 0.0) o *= 0.6; col = pow(EYE[k], vec3(2.2)) * mix(1.1, 0.75, aB.z); }
  }
  vec3 p = root + at + o; float sh;
  vec3 lit = col * lightOn(iAt, vec3(0.0, 1.0, 0.0), 0.45 * through(p) * t, sh) * (part > 0.5 && part < 2.5 ? 1.12 : 1.0);
  vC = toScreen(haze(lit, p)); gl_Position = uVP * vec4(p, 1.0);
}`;
const FS = `#version 300 es
precision mediump float; in vec3 vC; out vec4 o; void main(){ o = vec4(vC, 1.0); }`;

/** one 4 m patch: its clumps and its flowers, as the graphics chip has them */
type Patch = { key: number; x0: number; z0: number; box: number[]; n: number; f: number; buf: ArrayBuffer; vb: WebGLBuffer; dirty: boolean;
  /** made with the cells of what stands there known (a house's walls, a trunk); if not, it is made again once they are */
  sure: boolean; stale: boolean };
/** what has been done to a patch: which slots are cut, which boxes are dug up, and when it was mown */
type Mark = { cut: Uint8Array; dug: number[][]; at?: number };
type Model = { vb: WebGLBuffer; ib: WebGLBuffer; count: number };

export class Grass {
  private patches = new Map<number, Patch>();
  private marks = new Map<number, Mark>();
  private spare: WebGLBuffer[] = [];
  private vao: WebGLVertexArrayObject;
  private blades: Model[]; private blooms: Model[];
  /** triangles drawn in the last view, for the stats */
  tris = 0; ms = 0;
  private todo: { i: number; j: number; k: number }[] = []; private todoAt = [NaN, NaN, NaN]; private rest = 0;

  constructor(private gl: WebGL2RenderingContext, private scene: Scene) {
    this.vao = gl.createVertexArray()!;
    const model = ({ v, ix }: { v: number[]; ix: number[] }): Model => {
      gl.bindVertexArray(null);
      const vb = gl.createBuffer()!, ib = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      return { vb, ib, count: ix.length };
    };
    this.blades = [clump(BLADES, 2), clump(8, 1), clump(4, 1)].map(model);
    this.blooms = [flower(true), flower(false)].map(model);
  }
  static programs = (lib: string) => ({ blade: [BLADE_VS(lib), FS] as const, bloom: [FLOWER_VS(lib), FS] as const });

  /** a chunk's ground or what stands on it changed: its patch is made again */
  stale(x: number, z: number) { const p = this.patches.get(this.key(Math.floor(x / SIDE + 0.01), Math.floor(z / SIDE + 0.01))); if (p) { p.stale = true; this.rest = 0; } }
  private key = (i: number, j: number) => (j + 32768) * 65536 + i + 32768;

  /** the patches round (x, z) made, nearest first, for about `ms`; those left behind let go */
  update(w: World, x: number, z: number, tier: number, ms: number, bare?: (x: number, z: number) => boolean) {
    const R = REACH[tier]![0], t0 = performance.now(), pi = Math.floor(x / SIDE), pj = Math.floor(z / SIDE);
    const off = (i: number, j: number) => Math.hypot(Math.max(i * SIDE - x, 0, x - (i + 1) * SIDE), Math.max(j * SIDE - z, 0, z - (j + 1) * SIDE));
    if (pi !== this.todoAt[0] || pj !== this.todoAt[1] || R !== this.todoAt[2]) {
      this.todoAt = [pi, pj, R]; this.todo.length = 0; this.rest = 0;
      const n = Math.ceil(R / SIDE);
      for (let j = pj - n; j <= pj + n; j++) for (let i = pi - n; i <= pi + n; i++) { const k = off(i, j); if (k < R) this.todo.push({ i, j, k }); }
      this.todo.sort((a, b) => a.k - b.k);
      for (const [k, p] of this.patches) if (off(p.x0 / SIDE, p.z0 / SIDE) > R + 8) { this.spare.push(p.vb); this.patches.delete(k); }
    }
    if (this.rest > 0) { this.rest--; return; } // (all is made: looked over again a few times a second)
    let made = false;
    for (const { i, j, k } of this.todo) {
      const key = this.key(i, j), p = this.patches.get(key);
      if (p && !p.stale && (p.sure || k > 14 || !w.cellsKnown(i * SIDE + 2, j * SIDE + 2))) continue;
      if (!w.chunkThere(i * SIDE + 2, j * SIDE + 2)) continue;
      this.make(w, i, j, key, p, bare); made = true;
      if (performance.now() - t0 > ms) break;
    }
    if (!made) this.rest = 8;
    this.ms = performance.now() - t0;
  }

  private ys = new Float32Array(G * G); private cs = new Float32Array(G * G * 3); private how = new Float32Array(G * G * 3);
  private make(w: World, i: number, j: number, key: number, old: Patch | undefined, bare?: (x: number, z: number) => boolean) {
    const S = this.scene, x0 = i * SIDE, z0 = j * SIDE, st = SIDE / (G - 1), { ys, cs, how } = this, sure = w.cellsKnown(x0 + 2, z0 + 2);
    // the ground: its height, its colour, what grows there
    let any = false, lo = Infinity, hi = -Infinity;
    for (let b = 0; b < G; b++) for (let a = 0; a < G; a++) {
      const n = b * G + a, x = Math.min(x0 + SIDE - 0.01, x0 + a * st + 0.01), z = Math.min(z0 + SIDE - 0.01, z0 + b * st + 0.01), g = S.grass!(x, z), y = g ? g.y : S.heightAt(x, z);
      how[n * 3] = g ? g.thick : 0; how[n * 3 + 1] = g ? g.tall : 0; how[n * 3 + 2] = g ? g.bloom : 0;
      ys[n] = y; lo = Math.min(lo, y); hi = Math.max(hi, y);
      if (g) { any = true; const c = S.groundColor(x, z); cs[n * 3] = c[0]; cs[n * 3 + 1] = c[1]; cs[n * 3 + 2] = c[2]; }
    }
    const p: Patch = old ?? { key, x0, z0, box: [], n: 0, f: 0, buf: new ArrayBuffer(0), vb: null as unknown as WebGLBuffer, dirty: false, sure, stale: false };
    p.sure = sure; p.stale = false; p.n = 0; p.f = 0; p.box = [x0 - 0.4, lo - 0.1, z0 - 0.4, x0 + SIDE + 0.4, hi + 1.1, z0 + SIDE + 0.4];
    if (!old) { p.vb = this.spare.pop() ?? this.gl.createBuffer()!; this.patches.set(key, p); }
    if (!any) return;
    if (!p.buf.byteLength) p.buf = new ArrayBuffer((ALL + BLOOMS) * BYTES);
    const F = new Float32Array(p.buf), B = new Uint8Array(p.buf), mark = this.marks.get(key), order = ORDERS[Math.floor(h2(i, j, 61) * 8)]!;
    const put = (n: number, x: number, y: number, z: number, turn: number, tall: number, luck: number, rank: number, r: number, g: number, b: number, kind: number) => {
      const f = n * 5, o = n * BYTES + 12;
      F[f] = x; F[f + 1] = y; F[f + 2] = z; B[o] = turn * 255; B[o + 1] = Math.min(255, (tall / TALLEST) * 255); B[o + 2] = luck * 255; B[o + 3] = rank * 255;
      B[o + 4] = r * 255; B[o + 5] = g * 255; B[o + 6] = b * 255; B[o + 7] = kind;
    };
    for (let q = 0; q < ALL; q++) {
      const slot = order[q]!, a = slot % N, b = slot >> 4, sx = i * N + a, sz = j * N + b, luck = h2(sx, sz, 11);
      const x = x0 + ((a + 0.05 + 0.9 * h2(sx, sz, 12)) / N) * SIDE, z = z0 + ((b + 0.05 + 0.9 * h2(sx, sz, 13)) / N) * SIDE;
      const u = (x - x0) / st, v = (z - z0) / st, ui = Math.min(G - 2, Math.floor(u)), vi = Math.min(G - 2, Math.floor(v)), fu = u - ui, fv = v - vi, c0 = vi * G + ui;
      const t00 = how[c0 * 3]!, t10 = how[c0 * 3 + 3]!, t01 = how[(c0 + G) * 3]!, t11 = how[(c0 + G) * 3 + 3]!;
      if (t00 + t10 + t01 + t11 === 0) continue;
      let thick = 0, tall = 0, bloom = 0, r = 0, g = 0, bl = 0, wt = 0;
      for (let k = 0; k < 4; k++) {
        const n = c0 + (k & 1) + (k >> 1) * G, wk = (k & 1 ? fu : 1 - fu) * (k >> 1 ? fv : 1 - fv), th = how[n * 3]!;
        if (!th) continue;
        wt += wk; thick += wk * th; tall += wk * how[n * 3 + 1]!; bloom += wk * how[n * 3 + 2]!; r += wk * cs[n * 3]!; g += wk * cs[n * 3 + 1]!; bl += wk * cs[n * 3 + 2]!;
      }
      if (wt < 0.02) continue;
      if (wt < 0.98 && !S.grass!(x, z)) continue; // (the edge of a road: asked for exactly here)
      if (luck > thick / wt) continue;
      const y = (ys[c0]! * (1 - fu) + ys[c0 + 1]! * fu) * (1 - fv) + (ys[c0 + G]! * (1 - fu) + ys[c0 + G + 1]! * fu) * fv;
      if (sure && (w.solid(x, y + 0.3, z) || !w.solid(x, y - 0.25, z))) continue; // (a wall, a floor, a trunk; or a hole dug in the ground)
      if (bare?.(x, z) || mark?.dug.some((d) => x > d[0]! && x < d[2]! && z > d[1]! && z < d[3]!)) continue;
      const cut = mark?.cut[slot], rank = q / ALL;
      const h = (tall / wt) * (0.7 + 0.6 * h2(sx, sz, 14)) * (0.75 + 0.25 * Math.min(1, wt));
      put(p.n++, x, y, z, h2(sx, sz, 15), cut ? STUB : h, luck, rank, r / wt, g / wt, bl / wt, cut ? 255 : 0);
      // a flower beside it: drifts of one or two kinds
      const d = h2(sx, sz, 16); if (cut || p.f >= BLOOMS || d > bloom / wt) continue;
      const hue = soft(x * 0.11, z * 0.11, 21) * 1.5 - 0.25 + (h2(sx, sz, 17) - 0.5) * 0.4, k = Math.floor(Math.min(0.999, Math.max(0, hue)) * FLOWERS.length), fl = FLOWERS[k]!, c = fl.rgb;
      const tl = Math.max(fl.tall * (0.75 + 0.5 * h2(sx, sz, 18)) * Math.min(1, 0.45 + tall / wt), h * 1.02);
      put(ALL + BLOOMS - 1 - p.f++, x + 0.05, y, z + 0.05, h2(sx, sz, 19), tl, h2(sx, sz, 20), h2(sx, sz, 22), c[0], c[1], c[2], k);
    }
    p.dirty = true;
  }

  /**
   * Cut every clump whose blades `inside` (world metres, bounded by b) meets: it is left as stubble. Returns what came
   * off: where it stood, how tall it was, its colour, and which flower it was (-1: grass).
   */
  cut(b: readonly number[], inside: (x: number, y: number, z: number) => boolean) {
    const out: { x: number; y: number; z: number; h: number; rgb: RGB; flower: number }[] = [];
    this.within(b, (p) => {
      const F = new Float32Array(p.buf), B = new Uint8Array(p.buf);
      const hit = (n: number) => {
        const x = F[n * 5]!, y = F[n * 5 + 1]!, z = F[n * 5 + 2]!, h = (B[n * BYTES + 13]! / 255) * TALLEST;
        if (h <= STUB + 0.01 || x < b[0]! || x > b[3]! || z < b[2]! || z > b[5]!) return false;
        for (let s = 0; s <= 6; s++) if (inside(x, y + (h * s) / 6, z)) { const o = n * BYTES + 16; out.push({ x, y, z, h, rgb: [B[o]! / 255, B[o + 1]! / 255, B[o + 2]! / 255], flower: -1 }); return true; }
        return false;
      };
      let m = this.marks.get(p.key), did = false;
      for (let n = 0; n < p.n; n++) if (hit(n)) {
        if (!m) this.marks.set(p.key, (m = { cut: new Uint8Array(ALL), dug: [] }));
        m.cut[this.slot(p, F[n * 5]!, F[n * 5 + 2]!)] = 1; m.at = NaN; did = true;
        B[n * BYTES + 13] = (STUB / TALLEST) * 255; B[n * BYTES + 19] = 255;
      }
      for (let q = 0; q < p.f; q++) { const n = ALL + BLOOMS - 1 - q; if (hit(n)) { out[out.length - 1]!.flower = B[n * BYTES + 19]!; B[n * BYTES + 13] = 0; did = true; } }
      if (did) p.dirty = true;
    });
    return out;
  }
  private slot(p: Patch, x: number, z: number) { return Math.min(N - 1, Math.floor(((z - p.z0) / SIDE) * N)) * N + Math.min(N - 1, Math.floor(((x - p.x0) / SIDE) * N)); }

  /** what grows in a box (metres, as a World's) is dug up for good */
  clear(b: readonly number[]) {
    for (let j = Math.floor(b[2]! / SIDE); j <= Math.floor(b[5]! / SIDE); j++) for (let i = Math.floor(b[0]! / SIDE); i <= Math.floor(b[3]! / SIDE); i++) {
      const key = this.key(i, j); let m = this.marks.get(key);
      if (!m) this.marks.set(key, (m = { cut: new Uint8Array(ALL), dug: [] }));
      if (m.dug.some((d) => d[0] === b[0] && d[1] === b[2])) continue; // (known already)
      m.dug.push([b[0]!, b[2]!, b[3]!, b[5]!]); const p = this.patches.get(key); if (p) { p.stale = true; this.rest = 0; }
    }
  }
  private within(b: readonly number[], f: (p: Patch) => void) {
    for (let j = Math.floor(b[2]! / SIDE); j <= Math.floor(b[5]! / SIDE); j++) for (let i = Math.floor(b[0]! / SIDE); i <= Math.floor(b[3]! / SIDE); i++) { const p = this.patches.get(this.key(i, j)); if (p?.n && b[1]! < p.box[4]! && b[4]! > p.box[1]!) f(p); }
  }
  /** mown grass stands again `after` seconds of the caller's clock, once nobody is within `away` m to see it */
  regrow(now: number, after: number, away: number, people: readonly { x: number; z: number }[]) {
    for (const [key, m] of this.marks) {
      if (m.at === undefined) continue;
      if (Number.isNaN(m.at)) m.at = now;
      const x = ((key % 65536) - 32768 + 0.5) * SIDE, z = (Math.floor(key / 65536) - 32768 + 0.5) * SIDE;
      if (now - m.at < after || people.some((p) => Math.hypot(p.x - x, p.z - z) < away + 3)) continue;
      m.cut.fill(0); m.at = undefined; if (!m.dug.length) this.marks.delete(key);
      const p = this.patches.get(key); if (p) { p.stale = true; this.rest = 0; }
    }
  }

  /** how thick the grass is drawn d metres off (the same as the shader's `share`) */
  private share(d: number, R: number, thick: number) { const t = Math.min(1, Math.max(0, (d - 9) / (R * 0.85 - 9))); return thick * (1.1 - 0.86 * t * t * (3 - 2 * t)); }

  /**
   * Draw it into one view. `use` makes a program current with the viewer's light set (and gives its uniforms);
   * `push`: 4 numbers for each one who walks in it.
   */
  draw(use: (which: "blade" | "bloom") => (n: string) => WebGLUniformLocation | null, seen: (box: number[]) => boolean, eye: readonly number[], tier: number, push: Float32Array, pushN: number) {
    const gl = this.gl, [R, thick] = REACH[tier]!;
    this.tris = 0;
    const list: { p: Patch; d: number }[] = [];
    for (const p of this.patches.values()) {
      if (!p.n) continue;
      const b = p.box, d = Math.hypot(Math.max(b[0]! - eye[0]!, 0, eye[0]! - b[3]!), Math.max(b[1]! - eye[1]!, 0, eye[1]! - b[4]!), Math.max(b[2]! - eye[2]!, 0, eye[2]! - b[5]!));
      if (d < R && seen(b)) list.push({ p, d });
    }
    if (!list.length) return;
    list.sort((a, b) => a.d - b.d);
    gl.bindVertexArray(this.vao);
    for (const { p } of list) if (p.dirty) { p.dirty = false; gl.bindBuffer(gl.ARRAY_BUFFER, p.vb); gl.bufferData(gl.ARRAY_BUFFER, p.buf, gl.DYNAMIC_DRAW); }
    for (const which of ["blade", "bloom"] as const) {
      const U = use(which), models = which === "blade" ? this.blades : this.blooms;
      gl.uniform2f(U("uRing"), R, thick); gl.uniform4fv(U("uPush"), push); gl.uniform1i(U("uPushN"), pushN);
      let now: Model | null = null;
      for (const { p, d } of list) {
        const m = which === "blade" ? models[d < 6 ? 0 : d < 15 ? 1 : 2]! : models[d < 7 ? 0 : 1]!;
        // (ranks run evenly through a full patch; a thin one has fewer of each)
        const n = which === "blade" ? Math.min(p.n, Math.ceil(p.n * this.share(d, R, thick) + 8)) : p.f;
        if (!n) continue;
        if (m !== now) {
          now = m; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
          gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
          gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
        }
        const o = which === "blade" ? 0 : (ALL + BLOOMS - p.f) * BYTES;
        gl.bindBuffer(gl.ARRAY_BUFFER, p.vb);
        gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, BYTES, o); gl.vertexAttribDivisor(2, 1);
        gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, BYTES, o + 12); gl.vertexAttribDivisor(3, 1);
        gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, BYTES, o + 16); gl.vertexAttribDivisor(4, 1);
        gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, n);
        this.tris += (m.count / 3) * n;
      }
    }
    gl.bindVertexArray(null);
  }
  dispose() { const gl = this.gl; for (const p of this.patches.values()) gl.deleteBuffer(p.vb); for (const b of this.spare) gl.deleteBuffer(b); for (const m of [...this.blades, ...this.blooms]) { gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); } gl.deleteVertexArray(this.vao); this.patches.clear(); }
}

/**
 * What the blade takes off, as triangles to topple (7 floats a vertex, world space): a small bunch of blades, or a flower
 * with its head on.
 */
export function cutting(c: { x: number; y: number; z: number; h: number; rgb: RGB; flower: number }): { t: Float32Array; bottom: number[]; top: number[] } {
  const v: number[] = [], y0 = c.y + STUB, h = c.h - STUB, a0 = h2(Math.floor(c.x * 50), Math.floor(c.z * 50), 3) * 6.28, green: RGB = [0.36, 0.56, 0.22];
  const at = (x: number, y: number, z: number, k: RGB, b = 1) => v.push(x, y, z, k[0] * b, k[1] * b, k[2] * b, 1);
  const lean = 0.12 * h, tx = c.x + Math.cos(a0) * lean, tz = c.z + Math.sin(a0) * lean;
  if (c.flower < 0) for (let k = 0; k < 4; k++) {
    const a = a0 + k * 1.7, r = 0.05, w = 0.011, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, l = h * (0.7 + 0.1 * k), s = Math.sin(a) * w, q = Math.cos(a) * w;
    at(x - s, y0, z + q, c.rgb, 0.8); at(x + s, y0, z - q, c.rgb, 0.8); at(x + Math.cos(a) * l * 0.3, y0 + l, z + Math.sin(a) * l * 0.3, c.rgb, 1.15);
  } else {
    for (const [s, q] of [[0.005, 0], [0, 0.005]] as const) { at(c.x - s, y0, c.z - q, green); at(c.x + s, y0, c.z + q, green); at(tx, y0 + h, tz, green); }
    const R = c.flower === 2 ? 0.03 : 0.05;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283, b = a + 0.8; at(tx, y0 + h, tz, c.rgb, 0.85); at(tx + Math.cos(a) * R, y0 + h + 0.015, tz + Math.sin(a) * R, c.rgb); at(tx + Math.cos(b) * R, y0 + h + 0.015, tz + Math.sin(b) * R, c.rgb); }
  }
  return { t: new Float32Array(v), bottom: [c.x, y0, c.z], top: [tx, y0 + h, tz] };
}
