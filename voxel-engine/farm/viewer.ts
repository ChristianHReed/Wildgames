/**
 * WebGL2 app for the farm world.
 * - One mesh per 4 m chunk (7 floats/vertex from `faces`), culled against the view; the shader still takes an
 *   instance placement (x, y, z, yaw, scale), here always identity.
 * - Flat normals from screen-space derivatives (the vertex format carries no normals).
 * - Sun shadow map with 3x3 PCF, hemisphere ambient, distance fog.
 * Two views: walking and the orbit overview (?view=orbit, F, or the button). Walking is seen in first person or
 * from behind the player character (farm/character.ts): T or the 👤 button, ?cam=1|3, Scene.thirdPerson.
 * Tools: break, place, axe (chops trees: three blows fell one), scythe (mows wheat and flowers), sword (slashes
 * through anything smooth) and bow (hold to draw, let go to shoot; arrows stick in what they hit). Every tap or
 * click acts where the finger or cursor is, not at the middle of the screen. Pieces you cut off that come to rest
 * near you fly to you and are counted (wood, wheat, flowers...).
 * Walk: WASD/Space/Shift; drag with the mouse to look. Left click uses the tool, right click places; hold still,
 * then drag, to stretch the piece across the face; wheel (while holding) or Q/E sets its depth; [ ] the grid size.
 * B / X / C / V / R pick break / axe / scythe / sword / bow; 1–7 a colour to place.
 * Touch: a joystick that walks (farm/touch.ts: where it and the buttons sit is yours to set), anywhere else looks; tap uses the tool; hold still, then look around, to stretch.
 * Overview: drag to orbit, right-drag / shift-drag to pan, wheel or pinch to zoom. URL: ?yaw=&pitch=&dist=&tx=&tz=
 */
import type { Scene, Game, TravelHow } from "./scene";
import { World, FLOORS, PALETTE, W0, YEAR, ghostMesh, useScene, type Chunk, type Hit, type Region } from "./world";
import { Player } from "./player";
import { Mover, groundAt } from "./mover";
import { swingSecs } from "./clips";
import { toolMesh, IMPACT, GAME_TOOLS, type ToolKind } from "./tools";
import { LAMP, GLASSES, doorsMesh, openLight, type Light } from "./fittings";
import { bikeMesh, rayBike, Bike } from "./bike";
import { Arrows } from "./arrows";
import { Character, placeAt, type AvatarState } from "./character";
import { COZY, TOON } from "./style";
import { SOFT_GLSL } from "./soft";
import { ringFor, cellOf, GROW } from "./lod";
import { sky, lightAt as skyLight, moonDir, sunDir as sunIn } from "./sky";
import { Rain } from "./rain";
import { Coop, type View, type Helper } from "./coop";
import { padUiOn, padSays, startPadUi } from "./padmap";
import { keyFrame, keysOn, keysSay, startKeys } from "./keymap";
import { setting } from "../game/setting";
import { Online, seatedHead, type Remote, type Edit } from "./online";
import { Social } from "./social";
import { emoteOf } from "./emotes";
import { Far, type FarPatch } from "./far";
import { SHORE_GLSL, Shore } from "./shore";
import { SEA_GLSL, seaClock, seaGrid, SEA_STEP, CHOP_H } from "./sea";
import { loading, loaded, rowingTo, walkingTo } from "./loading";
import { Quality, TIERS, tierDefines } from "./quality";
import { touchStick } from "./touch";
import { Grass } from "./grass";
import { YEAR_GLSL } from "./year";

type M4 = Float32Array;
const mul = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!; o[c * 4 + r] = s; }
  return o;
};
const persp = (fovy: number, asp: number, n: number, f: number): M4 => {
  const t = 1 / Math.tan(fovy / 2);
  return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
};
const ortho = (l: number, r: number, b: number, t: number, n: number, f: number): M4 =>
  new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]);
const lookAt = (e: number[], c: number[], up = [0, 1, 0]): M4 => {
  const norm = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!, v[2]!); return v.map((x) => x / l); };
  const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const z = norm([e[0]! - c[0]!, e[1]! - c[1]!, e[2]! - c[2]!]), x = norm(cross(up, z)), y = cross(z, x);
  return new Float32Array([x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
};

const invert = (m: M4): M4 => {
  const a = m, o = new Float32Array(16);
  const b00 = a[0]! * a[5]! - a[1]! * a[4]!, b01 = a[0]! * a[6]! - a[2]! * a[4]!, b02 = a[0]! * a[7]! - a[3]! * a[4]!, b03 = a[1]! * a[6]! - a[2]! * a[5]!;
  const b04 = a[1]! * a[7]! - a[3]! * a[5]!, b05 = a[2]! * a[7]! - a[3]! * a[6]!, b06 = a[8]! * a[13]! - a[9]! * a[12]!, b07 = a[8]! * a[14]! - a[10]! * a[12]!;
  const b08 = a[8]! * a[15]! - a[11]! * a[12]!, b09 = a[9]! * a[14]! - a[10]! * a[13]!, b10 = a[9]! * a[15]! - a[11]! * a[13]!, b11 = a[10]! * a[15]! - a[11]! * a[14]!;
  const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a[5]! * b11 - a[6]! * b10 + a[7]! * b09) * det; o[1] = (a[2]! * b10 - a[1]! * b11 - a[3]! * b09) * det;
  o[2] = (a[13]! * b05 - a[14]! * b04 + a[15]! * b03) * det; o[3] = (a[10]! * b04 - a[9]! * b05 - a[11]! * b03) * det;
  o[4] = (a[6]! * b08 - a[4]! * b11 - a[7]! * b07) * det; o[5] = (a[0]! * b11 - a[2]! * b08 + a[3]! * b07) * det;
  o[6] = (a[14]! * b02 - a[12]! * b05 - a[15]! * b01) * det; o[7] = (a[8]! * b05 - a[10]! * b02 + a[11]! * b01) * det;
  o[8] = (a[4]! * b10 - a[5]! * b08 + a[7]! * b06) * det; o[9] = (a[1]! * b08 - a[0]! * b10 - a[3]! * b06) * det;
  o[10] = (a[12]! * b04 - a[13]! * b02 + a[15]! * b00) * det; o[11] = (a[9]! * b02 - a[8]! * b04 - a[11]! * b00) * det;
  o[12] = (a[5]! * b07 - a[4]! * b09 - a[6]! * b06) * det; o[13] = (a[0]! * b09 - a[1]! * b07 + a[2]! * b06) * det;
  o[14] = (a[13]! * b01 - a[12]! * b03 - a[14]! * b00) * det; o[15] = (a[8]! * b03 - a[9]! * b01 + a[10]! * b00) * det;
  return o;
};

/** shared by every pass: sun, sky radiance, noise, haze and the filmic curve (all lighting in linear light) */
const LIB = `
#ifndef CLOUD_OCT
#define CLOUD_OCT 5
#endif
uniform vec3 uSun; uniform vec3 uEye;
// uSunAt, uMoonAt: where the sun and the moon stand in the sky (uSun is the light, which is one of them, or neither);
// uMoonlit: how strong the moon's light is (0: it is not up)
uniform vec3 uSunAt; uniform vec3 uMoonAt; uniform float uMoonlit;
uniform float uTime; uniform float uHaze;
// uFar: how far the view reaches (the haze is whole there, and nothing past it is drawn). uSeaY, uClear: the sea's
// water line and how far you see through it (0: no sea)
uniform float uFar; uniform float uSeaY; uniform float uClear;
// uDay: 1 by day, 0 at night (the same light from the same side: the moon, dim and blue)
uniform float uDay;
// the weather and the hour (farm/sky.ts): uDusk, the low sun's warm light (0..1); uCloud, overcast (0..1); uWet, rain
uniform float uDusk; uniform float uCloud; uniform float uWet; uniform float uFog;
#ifdef COZY
// the cozy look (?style=real turns it off): a softer, warmer, peachier sun, and a brighter lavender moon
#define SUN (mix(vec3(0.58, 0.64, 1.0) * 0.22 * uMoonlit, vec3(1.0, 0.9, 0.74) * 2.35 * mix(vec3(1.0), vec3(1.0, 0.66, 0.46), uDusk), uDay) * (1.0 - 0.6 * uCloud))
#else
#define SUN (mix(vec3(0.55, 0.68, 1.0) * 0.16 * uMoonlit, vec3(1.0, 0.86, 0.68) * 2.7 * mix(vec3(1.0), vec3(1.0, 0.62, 0.36), uDusk), uDay) * (1.0 - 0.72 * uCloud))
#endif
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p), w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), w.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), w.x), w.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < CLOUD_OCT; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
vec3 sky(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0), m = max(dot(d, uMoonAt), 0.0) * uMoonlit;
#ifdef COZY
  // a clear storybook blue: pale and minty at the horizon, a saturated sky blue overhead
#ifdef TOON
  vec3 c = mix(vec3(0.66, 0.85, 0.88) * 1.12, vec3(0.085, 0.31, 0.72) * 1.2, pow(h, 0.55)); // (a painted cerulean)
#else
  vec3 c = mix(vec3(0.62, 0.86, 0.98) * 1.1, vec3(0.10, 0.40, 1.0) * 1.25, pow(h, 0.5));
#endif
  c += vec3(1.0, 0.86, 0.66) * (pow(s, 6.0) * 0.35 + pow(s, 48.0) * 0.7);
  if (d.y < 0.0) c = mix(c, vec3(0.6, 0.78, 0.78) * 0.95, min(-d.y * 4.0, 1.0));
  // the night: a deep, readable navy rather than black
  vec3 n = mix(vec3(0.09, 0.12, 0.3), vec3(0.03, 0.05, 0.15), pow(h, 0.5)) + vec3(0.6, 0.65, 0.95) * pow(m, 24.0) * 0.15;
  if (d.y < 0.0) n = mix(n, vec3(0.04, 0.06, 0.12), min(-d.y * 4.0, 1.0));
  // dusk: peach low down, pink above it and lavender overhead
  vec3 dk = mix(vec3(1.15, 0.56, 0.38), vec3(0.9, 0.42, 0.56), smoothstep(0.0, 0.25, h)) * (0.5 + 0.55 * pow(s, 3.0));
  dk = mix(dk, vec3(0.45, 0.4, 0.85), smoothstep(0.2, 0.75, h));
  c = mix(c, dk, uDusk * mix(0.9, 0.6, h));
#else
  vec3 c = mix(vec3(0.70, 0.80, 0.94) * 1.25, vec3(0.16, 0.36, 0.86) * 1.0, pow(h, 0.45));
  c += vec3(1.0, 0.82, 0.6) * (pow(s, 6.0) * 0.45 + pow(s, 48.0) * 0.8);
  if (d.y < 0.0) c = mix(c, vec3(0.55, 0.6, 0.55) * 0.9, min(-d.y * 4.0, 1.0));
  vec3 n = mix(vec3(0.05, 0.08, 0.17), vec3(0.012, 0.022, 0.06), pow(h, 0.5)) + vec3(0.5, 0.6, 0.8) * pow(m, 24.0) * 0.12;
  if (d.y < 0.0) n = mix(n, vec3(0.02, 0.03, 0.05), min(-d.y * 4.0, 1.0));
  // dusk and dawn: the sky low down glows orange and pink, most toward the sun
  c = mix(c, vec3(1.25, 0.55, 0.32) * (0.5 + 0.9 * pow(s, 3.0)) + vec3(0.25, 0.1, 0.25) * h, uDusk * pow(1.0 - h, 2.5) * 0.85);
#endif
  vec3 col = mix(n, c, uDay);
#ifdef TOON
  // heaped summer clouds standing along the horizon, as painted skies have them: lumpy bright crowns, lavender feet
  if (d.y > 0.0 && d.y < 0.46) {
    vec2 az = d.xz / max(length(d.xz), 1e-4);
    float big = fbm(az * 2.3 + vec2(uTime * 0.0015, 3.7)), top = 0.02 + 0.36 * smoothstep(0.4, 0.7, big);
    vec2 q = vec2(az.x * 17.0 + d.y * 13.0, az.y * 17.0 - d.y * 11.0);
    float puff = fbm(q), edge = d.y - top - (puff - 0.5) * 0.17;
    float in_ = smoothstep(0.004, -0.004, edge) * smoothstep(0.05, 0.12, top);
    if (in_ > 0.0) {
      float crown = smoothstep(-0.11, -0.015, edge - (fbm(q * 0.6 + 11.0) - 0.5) * 0.16);
      vec3 cl = mix(vec3(0.60, 0.66, 0.90) * 1.45, vec3(1.0, 0.97, 0.90) * 2.5, max(crown, smoothstep(0.54, 0.62, puff) * 0.55));
      cl *= mix(0.04, 1.0, uDay) * mix(vec3(1.0), vec3(1.22, 0.74, 0.6), uDusk * 0.8);
      col = mix(col, cl, in_ * smoothstep(0.0, 0.1, d.y) * (1.0 - 0.8 * uCloud));
    }
  }
#endif
  // overcast: a flat grey, darker in rain
  float g = dot(col, vec3(0.3, 0.5, 0.2));
  return mix(col, vec3(g * 0.95, g, g * 1.06) * (1.0 - 0.25 * uWet), uCloud * 0.85);
}
/** aerial perspective: distant things fade into the sky colour of their direction, warmer toward the sun */
vec3 haze(vec3 col, vec3 p) {
  vec3 v = p - uEye; float d = length(v); vec3 dir = v / d;
#ifdef COZY
  float f = 1.0 - exp(-(d * 0.0016 + d * d * 0.000016) * uHaze); // (clear air: a diorama you can see across)
#else
  float f = 1.0 - exp(-(d * 0.0035 + d * d * 0.000035) * uHaze);
#endif
  f *= mix(1.0, 0.6, clamp(p.y / 30.0, 0.0, 1.0));
  f = max(f, (1.0 - exp(-d * 0.05 * uFog)) * 0.985); // fog: thick within a few tens of metres
  vec3 hc = sky(vec3(dir.x, max(dir.y, 0.02) * 0.3, dir.z)) * 0.95;
  return mix(col, hc, max(clamp(f, 0.0, mix(0.9, 0.985, uCloud)), smoothstep(uFar * 0.7, uFar, d)));
}
/**
 * Seen through the sea: light is lost along the way through the water and with depth (red first), and what lies
 * deeper or further fades into the colour of deep water. Near an island the bed shows clear and turquoise; out in
 * open water it is gone within a few metres.
 */
vec3 underwater(vec3 col, vec3 p) {
  if (uClear <= 0.0 || p.y >= uSeaY) return col;
  vec3 v = p - uEye; float d = length(v), depth = uSeaY - p.y;
  float path = uEye.y > uSeaY ? d * depth / max(uEye.y - p.y, 1e-3) : d; // (the part of the sight line under water)
  float k = (path + depth * 0.7) / uClear;
  col *= exp(-vec3(1.1, 0.32, 0.24) * k);
#ifdef COZY
  return mix(col, vec3(0.006, 0.15, 0.2) * mix(0.12, 1.0, uDay), 1.0 - exp(-k * 1.3));
#else
  return mix(col, vec3(0.004, 0.085, 0.10) * mix(0.06, 1.0, uDay), 1.0 - exp(-k * 1.3));
#endif
}
vec3 filmic(vec3 x) { float l = dot(x, vec3(0.2126, 0.7152, 0.0722)); x = max(mix(vec3(l), x, 0.96), 0.0) * 0.56 * mix(2.2, 1.0, uDay); return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
#ifdef COZY
// the cozy grade: a little more colour, gentle contrast, and the darks lifted toward a soft lavender (nothing goes
// harsh black), a touch of warmth in the lights
vec3 toScreen(vec3 c) {
#ifdef TOON
  // painted: colours a little quieter, the darks lifted toward a blue green, the lights warm as old paper
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, 1.1), 0.0) * mix(vec3(0.42, 0.5, 0.85), vec3(1.0), uDay); // (night: a moonlit blue)
  c = pow(filmic(c / 0.96), vec3(1.0 / 2.2));
  return c * vec3(0.965, 0.955, 0.915) + vec3(0.03, 0.042, 0.066) * (1.0 - c) + vec3(0.024, 0.018, 0.0) * c;
#else
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, 1.25), 0.0) * mix(vec3(0.42, 0.5, 0.85), vec3(1.0), uDay); // (night: a moonlit blue)
  c = pow(filmic(c / 0.96), vec3(1.0 / 2.2));
  return c * vec3(0.96, 0.96, 0.93) + vec3(0.028, 0.022, 0.05) * (1.0 - c) + vec3(0.02, 0.014, 0.0) * c;
#endif
}
#else
vec3 toScreen(vec3 c) { return pow(filmic(c), vec3(1.0 / 2.2)); }
#endif
`;

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol;
layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uVP; uniform float uTime; uniform float uCell; uniform float uWind; uniform vec2 uSeaOff;
#ifdef YEAR
${YEAR_GLSL}
uniform vec4 uPush[8]; uniform int uPushN; // (who walks through the undergrowth: grass.ts)
#endif
#ifdef INK
uniform vec3 uEye; uniform vec3 uInk; // (the view's width and height, and the pixels a metre covers a metre away)
#endif
out vec3 vW; out vec4 vCol; out float vSmooth; out float vCell; out float vPlant;
${SEA_GLSL}
${SOFT_GLSL}
void main(){
  float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
  vec3 w = iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c), g = w;
  // smooth things carry 40 extra on alpha: they skip the per-cell shading (the rest of alpha means the same)
  // wind: alpha above 1 marks a swaying vertex (2+h stalks, 20+h leaves; h = metres above the ground).
  // Gusts roll across the land as a travelling wave; stalks bend more the higher they reach.
  float a = aCol.a; vec3 rgb = aCol.rgb;
#ifdef YEAR
  int look = yearOf(a); // (a plant with a look for each season: year.ts)
  if (look >= 0 && !yearly(look, rgb)) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
#endif
  // a chunk drawn coarser (lod.ts) carries 100 x its ring on alpha: its cells are 1.25^ring times the grid's
  float ring = floor(a / 100.0); a -= ring * 100.0; vCell = uCell * pow(1.25, ring);
  vSmooth = a > 39.5 ? 1.0 : 0.0;
  if (a > 39.5) a -= 40.0;
  vPlant = a > 1.5 && a < 36.5 ? (a < 19.5 ? 1.0 : 2.0) : 0.0; // (stalks and leaves: the seasons colour them)
  if (a > 36.5 && a < 37.5) { // afloat: rides a long slow swell, which rocks a boat as it passes along it (more in a storm)
    g.y += (0.035 * sin(uTime * 1.1 + w.x * 0.16 + w.z * 0.11) + 0.015 * sin(uTime * 1.9 - w.x * 0.07 + w.z * 0.23)) * (1.0 + 2.5 * uChop);
    a -= 36.0; // (what is left over 1 is a soft thing's normal: an animal aboard)
  }
  if (a > 37.5 && a < 38.5) { // the near sea (farm/sea.ts seaGrid): follows the eye, lifted on the waves close by
    w.xz += uSeaOff; w.y += seaH(w.xz) * (1.0 - smoothstep(55.0, 90.0, length(p.xz)));
    g = w; a = 1.0; vSmooth = 2.0;
  }
  if (a > 1.5) {
    bool stalk = a < 19.5; float h = stalk ? a - 2.0 : a - 20.0;
    float wave = sin(dot(w.xz, vec2(0.42, 0.27)) - uTime * 1.7), gust = 0.55 + 0.45 * wave + 0.25 * sin(dot(w.xz, vec2(-0.9, 1.3)) - uTime * 2.9);
    float flutter = sin(uTime * 4.3 + w.x * 3.1 + w.z * 2.3);
    float amp = stalk ? 0.11 * h * h * gust + 0.012 * h * flutter : clamp((h - 1.0) * 0.5, 0.0, 1.0) * (0.035 * gust + 0.012 * flutter);
    amp *= uWind;
    g.xz += vec2(0.84, 0.54) * amp;
    if (stalk) g.y -= 0.03 * h * h * gust * gust;
#ifdef YEAR
    if (stalk && look >= 0) {
      g.y -= h * (1.0 - uYear[look * 3 + 2].y);
      for (int i = 0; i < 8; i++) { // (it gives way to whoever walks through it, and springs back)
        if (i >= uPushN) break;
        vec2 d = w.xz - uPush[i].xz; float l = length(d), k = (1.0 - smoothstep(0.15, uPush[i].w * 1.3, l)) * step(abs(w.y - h - uPush[i].y), 0.9) * min(h, 1.0);
        g.xz += d / max(l, 0.05) * k * 0.42; g.y -= k * 0.22;
      }
    }
#endif
  }
#ifdef YEAR
  if (look >= 0) vPlant = -1.0; // (its season is in its colour already)
#endif
  vW = w; vCol = vec4(rgb, min(a, 1.0)); gl_Position = uVP * vec4(g, 1.0);
  // people are lit softly (soft.ts): their normals ride in the three numbers they have no other use for, marked by an alpha of 2
  vec3 sn; if (vSmooth > 0.5 && vSmooth < 1.5 && softNormal(a, sn)) { vCol.a = 2.0; vSmooth = sn.x * c + sn.z * s; vCell = sn.y; vPlant = -sn.x * s + sn.z * c; }
#ifdef INK
  // the drawn line round people (style.ts TOON): each corner pushed out along its normal by about a pixel on screen,
  // and back from the eye, so only what sticks out round the edges (and past what lies well behind it) shows
  if (vCol.a < 1.5) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  vec3 back = g + normalize(g - uEye) * 0.025, nw = vec3(vSmooth, vCell, vPlant);
  vec4 at = uVP * vec4(back, 1.0), to = uVP * vec4(back + nw * 0.02, 1.0);
  vec2 d = (to.xy / to.w - at.xy / at.w) * uInk.xy;
  d = length(d) > 1e-4 ? normalize(d) : vec2(0.0);
  at.xy += d * clamp(0.0062 * uInk.z / at.w, 0.55, 2.6) * 2.0 / uInk.xy * at.w;
  gl_Position = at;
#endif
}`;
/** the line's colour: the thing's own, deepened to a warm ink */
const INK_FS = `#version 300 es
precision highp float;
in vec3 vW; in vec4 vCol;
out vec4 o;
${LIB}
void main(){
  vec3 vc = vCol.rgb; float m = min(min(vc.r, vc.g), vc.b); if (m > 1.5) vc = clamp(vc - (m > 3.5 ? 4.0 : 2.0), 0.0, 1.0);
  vec3 c = (pow(vc, vec3(2.2)) * vec3(0.3, 0.23, 0.22) + vec3(0.012, 0.007, 0.006)) * mix(0.3, 1.0, uDay);
  o = vec4(toScreen(haze(underwater(c, vW), vW)), 1.0);
}`;
/** voxels: per-cell colour variation, soft sun shadows, ambient light occluded by the coarse voxel grid, haze */
const NL = 16;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow; precision mediump sampler3D;
#define NL ${NL}
in vec3 vW; in vec4 vCol; in float vSmooth; in float vCell; in float vPlant;
uniform sampler2DShadow uShadow; uniform mat4 uLight; uniform float uTexel;
// the year (game/seasons.ts): 0 spring, 1 summer, 2 autumn, 3 winter (in between while one turns into the next); snow lying
uniform float uSeason; uniform float uSnow;
// where snow can lie: the top-down depth of what is overhead (a roof, a deck above): nothing settles under it. Not on
// people either; on the game's buildings it lies evenly (uSnowKind: 0 as on the land, 1 none (people), 2 even (roofs))
uniform sampler2DShadow uCover; uniform mat4 uCoverM; uniform float uSnowKind;
uniform sampler3D uAO; uniform vec3 uW0; uniform vec3 uWS; uniform float uAOU;
// lamps (fittings.ts): position and brightness, and the box each one lights (nothing outside it: no light through walls)
uniform vec4 uLP[NL]; uniform vec3 uLB0[NL]; uniform vec3 uLB1[NL]; uniform vec3 uLC[NL]; uniform int uNL;
out vec4 o;
${LIB}
const vec3 LAMP = vec3(${LAMP.map((v) => v.toFixed(5)).join(", ")});
vec3 lamps(vec3 p, vec3 n) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < NL; i++) {
    if (i >= uNL) break;
    if (any(lessThan(p, uLB0[i] - 0.03)) || any(greaterThan(p, uLB1[i] + 0.03))) continue;
    vec3 L = uLP[i].xyz - p; float d2 = dot(L, L);
    s += uLC[i] * uLP[i].w * (0.2 + 0.8 * max(dot(n, L * inversesqrt(d2)), 0.0)) / (1.0 + d2 * 0.45);
  }
  return s; // (each light's own colour: the lamps' honey glow, a fire's orange, a lantern's white)
}
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
#ifdef STREAM
// (only the loaded land, uAOR: x0 z0 x1 z1, is in the grid, which wraps round)
uniform vec4 uAOR;
float occ(vec3 p) { if (any(lessThan(p.xz, uAOR.xy)) || any(greaterThan(p.xz, uAOR.zw))) return 0.0; vec3 t = (p - uW0) / uWS; return texture(uAO, vec3(t.x, t.z, t.y)).r; }
#else
float occ(vec3 p) { vec3 t = (p - uW0) / uWS; return texture(uAO, vec3(t.x, t.z, t.y)).r; }
#endif
const vec2 PD[12] = vec2[12](vec2(-0.326,-0.406), vec2(-0.840,-0.074), vec2(-0.696,0.457), vec2(-0.203,0.621), vec2(0.962,-0.195), vec2(0.473,-0.480),
  vec2(0.519,0.767), vec2(0.185,-0.893), vec2(0.507,0.064), vec2(0.896,0.412), vec2(-0.322,-0.933), vec2(-0.792,-0.598));
// fewer taps: an inner ring of four, then an outer ring of four turned 45 degrees
const vec2 PR[8] = vec2[8](vec2(-0.42,-0.17), vec2(0.17,-0.42), vec2(0.42,0.17), vec2(-0.17,0.42), vec2(-0.6,0.6), vec2(0.6,0.6), vec2(0.6,-0.6), vec2(-0.6,-0.6));
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  bool soft = vCol.a > 1.5; // (a person: see the vertex shader)
  float smoothed = soft ? 1.0 : vSmooth, plant = soft ? 0.0 : vPlant;
  if (soft) n = normalize(vec3(vSmooth, vCell, vPlant));
  // each cell gets its own shade, like a texture made of the voxels themselves
  vec3 cell = floor((vW - vec3(uW0.x, 0.0, uW0.z)) / (soft ? 1.0 : vCell) - n * 0.5); // (every grid is aligned to y = 0)
  float h1 = hash3(cell), h2 = hash3(cell + 41.7);
  float gmin = min(min(vCol.r, vCol.g), vCol.b); // (a glowing colour: see below)
  vec3 vc = gmin > 1.5 ? clamp(vCol.rgb - (gmin > 3.5 ? 4.0 : 2.0), 0.0, 1.0) : vCol.rgb;
  vec3 base = pow(vc, vec3(2.2));
#ifdef COZY
  // (only a whisper of per-cell grain: clean, painted-looking surfaces)
  base *= mix(0.95 + 0.09 * h1, 1.0, smoothed);
  base *= mix(mix(vec3(1.0), vec3(1.03, 1.01, 0.96), h2 - 0.35), vec3(1.0), smoothed);
  // the storybook palette: yellowed greens turn a fresh, juicy green; greys warm toward cream
  float gr = smoothstep(0.0, 0.08, base.g - max(base.r, base.b) * 0.9);
#ifdef STREAM
  gr *= smoothstep(0.02, 0.1, max(max(base.r, base.g), base.b) - min(min(base.r, base.g), base.b)); // (rock and white sand are no greens: they stay clear of the mint)
#endif
#ifdef TOON
  base = mix(base, base * vec3(0.66, 0.91, 0.92), gr * 0.8);
  // a painter's washes: broad soft patches, warmer and cooler, over land and walls (never over people)
  if (!soft) base *= mix(vec3(0.89, 0.95, 0.94), vec3(1.11, 1.05, 0.92), smoothstep(0.3, 0.68, vnoise(vW.xz * 0.21 + vW.y * 0.13) * 0.7 + vnoise(vW.xz * 0.83 + vW.y * 0.4) * 0.3));
#else
  base = mix(base, base * vec3(0.5, 0.9, 1.1), gr * 0.8);
#endif
  float grey = 1.0 - smoothstep(0.02, 0.1, max(max(base.r, base.g), base.b) - min(min(base.r, base.g), base.b));
  base *= mix(vec3(1.0), vec3(1.06, 1.02, 0.92), grey * 0.7);
#else
  base *= mix(0.84 + 0.28 * h1, 1.0, smoothed);
  base *= mix(mix(vec3(1.0), vec3(1.07, 1.03, 0.9), h2 - 0.35), vec3(1.0), smoothed);
#endif
  // ambient occlusion and sky visibility from the coarse occupancy grid
  float a = uAOU;
  vec3 t1 = abs(n.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), t2 = cross(n, t1), p = vW + n * a * 0.6;
  // (quality.ts AO_Q: 2 = eight taps; 1 = four, two diagonal round the point and one up for the sky; 0 = two)
#if AO_Q >= 2
  float near = occ(p + t1 * a) + occ(p - t1 * a) + occ(p + t2 * a) + occ(p - t2 * a);
  float far = occ(p + n * a * 2.0 + vec3(0.0, a * 2.0, 0.0)) + occ(vW + vec3(0.0, 1.2, 0.0) + n * a) + occ(vW + vec3(0.0, 2.6, 0.0) + n * a * 2.0);
#elif AO_Q == 1
  vec3 dg = (t1 + t2) * a * 0.75;
  float near = 2.0 * (occ(p + dg) + occ(p - dg));
  float far = 3.0 * occ(vW + vec3(0.0, 1.6, 0.0) + n * a * 1.5);
#else
  float near = 0.0;
  float far = 3.0 * occ(vW + vec3(0.0, 1.6, 0.0) + n * a * 1.5);
#endif
#ifdef COZY
  float ao = clamp(1.0 - near * 0.13 - occ(p) * 0.25, 0.45, 1.0);
  float skyVis = clamp(1.0 - far * 0.2, 0.45, 1.0);
#else
  float ao = clamp(1.0 - near * 0.16 - occ(p) * 0.3, 0.25, 1.0);
  float skyVis = clamp(1.0 - far * 0.26, 0.2, 1.0);
#endif
  // the seasons: what is green (leaves, grass, young crops) turns with the year. Spring a fresh bright green with
  // blossom on the broad-leaved trees, summer as painted, autumn gold and rust, winter brown with snow on
  // whatever faces the open sky (crowns are hollow shells: cutting holes in them for bare branches shows right through). Dark or blue-green needles stay green.
  vec3 sc = vc; float lum = dot(sc, vec3(0.3, 0.55, 0.15)), green = smoothstep(0.02, 0.12, sc.g - max(sc.r, sc.b));
  float spW = max(0.0, 1.0 - uSeason) + max(0.0, uSeason - 3.0), auW = max(0.0, 1.0 - abs(uSeason - 2.0)), wiW = max(0.0, 1.0 - abs(uSeason - 3.0));
  if (plant > -0.5 && spW + auW + wiW > 0.01) {
    float leafy = plant > 1.5 ? smoothstep(0.3, 0.42, lum) * smoothstep(0.0, 0.05, sc.g - sc.b * 1.25) : 0.0; // (broad leaves, not needles)
    float straw = plant > 0.5 && plant < 1.5 ? smoothstep(0.0, 0.06, sc.r - sc.g * 0.92) : 0.0; // ripe stalks: wheat, straw
    float bl = dot(base, vec3(0.3, 0.55, 0.15));
    vec3 autumn = mix(vec3(0.62, 0.2, 0.03), vec3(0.75, 0.48, 0.06), h1) * (0.6 + bl * 2.2);
    vec3 grassAut = mix(base, vec3(0.5, 0.36, 0.09) * (0.5 + bl * 2.0), 0.62);
    vec3 wint = vec3(0.3, 0.24, 0.15) * (0.5 + bl * 2.0);
    vec3 spring = base * vec3(0.72, 1.22, 0.55);
    spring = mix(spring, vec3(0.95, 0.55, 0.68), step(0.8, h2) * leafy); // blossom
    vec3 sprStalk = vec3(0.16, 0.38, 0.06) * (0.6 + bl * 1.5);
    vec3 g2 = base;
    g2 = mix(g2, spring, spW * max(green, leafy));
    g2 = mix(g2, sprStalk, spW * straw * 0.85);
    g2 = mix(g2, mix(grassAut, autumn, leafy), auW * max(green * 0.8, leafy));
    g2 = mix(g2, wint, wiW * max(max(green, leafy) * 0.7, straw * 0.5));
    base = g2;
  }
  if (uSnow > 0.01 && (uSnowKind < 0.5 || uSnowKind > 1.5)) {
    // (lying thickest up high: down by the shore only in drifts)
    float snow = smoothstep(0.55, 0.85, n.y) * smoothstep(0.5, 0.85, skyVis) * step(uSeaY + 0.12, vW.y);
    vec4 C = uCoverM * vec4(vW, 1.0); vec3 cc = C.xyz * 0.5 + 0.5;
    if (all(greaterThan(cc.xy, vec2(0.0))) && all(lessThan(cc.xy, vec2(1.0)))) snow *= texture(uCover, vec3(cc.xy, cc.z - 0.0006)); // (open to the sky: nothing above it)
    float deep = uSnow * (0.35 + 0.5 * smoothstep(uSeaY + 2.0, uSeaY + 14.0, vW.y));
    snow *= uSnowKind > 1.5 ? smoothstep(0.3, 0.42, vnoise(vW.xz * 2.7) * 0.4 + uSnow * 0.3) // (a roof under an even coat, ragged only at its edges)
      : smoothstep(0.45, 0.6, vnoise(vW.xz * 0.45) * 0.55 + vnoise(vW.xz * 2.1) * 0.3 + deep * 0.75 - 0.25);
    base = mix(base, vec3(0.86, 0.9, 0.96), snow);
  }
  // soft sun shadow (normal offset; quality.ts SH_TAPS: 12 Poisson taps, or 8 or 4 on two rings, or 1). uTexel is
  // the blur's radius on the map, the same width in metres whatever the map's size
  vec4 L = uLight * vec4(vW + n * 0.04, 1.0); vec3 lc = L.xyz / L.w * 0.5 + 0.5;
  float sh = 0.0;
#if SH_TAPS >= 12
  for (int i = 0; i < 12; i++) sh += texture(uShadow, vec3(lc.xy + PD[i] * uTexel, lc.z - 0.0006));
  sh /= 12.0;
#elif SH_TAPS >= 4
  for (int i = 0; i < SH_TAPS; i++) sh += texture(uShadow, vec3(lc.xy + PR[i] * uTexel, lc.z - 0.0006));
  sh /= float(SH_TAPS);
#else
  sh = texture(uShadow, vec3(lc.xy, lc.z - 0.0006));
#endif
  if (any(lessThan(lc.xy, vec2(0.0))) || any(greaterThan(lc, vec3(1.0)))) sh = 1.0; // (beyond the shadow map: lit)
#ifdef COZY
  // soft toon light: the sun wraps a little round each form and settles into two broad tones (lit, shade) with a
  // gentle step between them; shadows keep soft edges but are lavender-blue and see-through, never grey-black.
  // A pale rim on the sides away from you rounds off chunky shapes.
  float wrapL = clamp((dot(n, uSun) + 0.2) / 1.2, 0.0, 1.0);
  float ndl = mix(wrapL, smoothstep(0.08, 0.42, wrapL), 0.6);
  sh = smoothstep(0.1, 0.9, sh);
  vec3 skyL = mix(vec3(0.46, 0.5, 0.78), vec3(0.6, 0.74, 1.0), 0.5 + 0.5 * n.y);
  skyL = mix(skyL, vec3(0.82, 0.56, 0.66), uDusk * 0.55); // (the evening's shade glows rosy, not blue)
  vec3 bounce = vec3(0.42, 0.36, 0.26) * (0.5 - 0.5 * n.y);
  base *= 1.0 - 0.22 * uWet * clamp(n.y + 0.3, 0.0, 1.0); // rain darkens what it wets
  vec3 vv = normalize(uEye - vW);
  float rim = pow(1.0 - max(dot(n, vv), 0.0), 3.0) * (1.0 - abs(n.y)) * 0.35;
  vec3 lit = base * (SUN * ndl * sh * 0.86 + (skyL * skyVis + bounce) * ao * 0.92 * mix(0.1, 1.0, uDay) * (1.0 - 0.25 * uCloud) + lamps(vW + n * 0.02, n) * mix(0.7, 0.7 + 0.3 * ao, 0.5));
  lit += base * skyL * rim * mix(0.4, 1.0, uDay);
#ifdef TOON
  // people, painted as in a drawn film and coloured as Breath of the Wild is: a soft-edged step from shade to light
  // and a gentle rounding toward the sun, shade cooled by the sky, a warm seam between the two, a bright edge
  if (soft) {
    float nd = dot(n, uSun), cel = smoothstep(-0.04, 0.13, nd) * sh, round_ = smoothstep(0.2, 0.95, nd) * sh;
    float seam = smoothstep(-0.14, 0.03, nd) * (1.0 - smoothstep(0.03, 0.3, nd)) * sh;
    vec3 dim = (skyL * skyVis + bounce) * vec3(1.0, 0.95, 1.06) * mix(0.8, 1.0, ao) * mix(0.1, 1.0, uDay) * (1.0 - 0.25 * uCloud);
    lit = base * (SUN * (cel * 0.56 + round_ * 0.16) + dim + lamps(vW + n * 0.02, n) * mix(0.7, 0.7 + 0.3 * ao, 0.5));
    lit += base * SUN * vec3(0.3, 0.06, 0.0) * seam * 0.5;
    float edge = smoothstep(0.5, 0.82, 1.0 - max(dot(n, vv), 0.0)) * (1.0 - 0.6 * abs(n.y));
    lit += (base * 0.7 + 0.06) * SUN * edge * smoothstep(-0.35, 0.35, nd) * mix(0.4, 1.0, sh) * 0.3;
    lit += base * skyL * edge * 0.22 * mix(0.3, 1.0, uDay); // (the sky's light round the shaded side)
  }
#endif
#else
  float ndl = max(dot(n, uSun), 0.0);
  vec3 skyL = mix(vec3(0.30, 0.40, 0.55), vec3(0.45, 0.62, 0.95), 0.5 + 0.5 * n.y);
  vec3 bounce = vec3(0.32, 0.27, 0.18) * (0.5 - 0.5 * n.y);
  base *= 1.0 - 0.28 * uWet * clamp(n.y + 0.3, 0.0, 1.0); // rain darkens what it wets
  vec3 lit = base * (SUN * ndl * sh + (skyL * skyVis + bounce) * ao * 0.78 * mix(0.06, 1.0, uDay) * (1.0 - 0.3 * uCloud) + lamps(vW + n * 0.02, n) * mix(0.7, 0.7 + 0.3 * ao, 0.5));
#endif
  if (all(lessThan(abs(vCol.rgb - LAMP), vec3(0.003)))) lit = vec3(1.0, 0.78, 0.45) * mix(1.4, 2.0, uDay); // lamp glass glows
  // glowing colours (fittings.ts glow): 2 added to each channel gives off light always (flames), 4 only at night (a
  // lantern: by day it is plain coloured glass). Bright enough to stay their own colour under the night's blue grade
  if (gmin > 1.5) {
    vec3 e = pow(vc, vec3(2.2)) * mix(2.6, 2.2, uDay);
#ifdef COZY
    e /= mix(vec3(0.42, 0.5, 0.85), vec3(1.0), uDay);
#endif
    lit = gmin > 3.5 ? mix(lit, e, smoothstep(0.75, 0.25, uDay)) : e;
  }
  o = vec4(toScreen(haze(underwater(lit, vW), vW)), min(vCol.a, 1.0));
}`;
const SVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uLight;
#ifdef YEAR
${YEAR_GLSL}
#endif
void main(){ float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
#ifdef YEAR
  float a = aCol.a; vec3 rgb = aCol.rgb; int look = yearOf(a);
  if (look >= 0 && !yearly(look, rgb)) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
#endif
  gl_Position = uLight * vec4(iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c), 1.0); }`;
/** the snow cover map (seen from straight above): what stands over the ground keeps snow off what is under it.
 * Stalks and leaves are left out (they sway, and snow lies under a tree too), and so is the sea */
const COVER_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol; layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uLight;
void main(){ float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
  float a = mod(aCol.a, 1000.0); a -= floor(a / 100.0) * 100.0; if (a > 39.5) a -= 40.0;
  gl_Position = a > 1.5 && a < 36.5 || a > 37.5 && a < 38.5 ? vec4(0.0, 0.0, -2.0, 1.0)
    : uLight * vec4(iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c), 1.0); }`;
const SFS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;

/** sky: one full-screen triangle; gradient, sun, and drifting fbm clouds lit from the sun's side */
const SKY_VS = `#version 300 es
out vec2 vN; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; vN = p; gl_Position = vec4(p, 1.0, 1.0); }`;
const SKY_FS = `#version 300 es
precision highp float;
in vec2 vN; uniform mat4 uInvVP; uniform float uAurora; out vec4 o;
${LIB}
void main(){
  vec4 a = uInvVP * vec4(vN, -1.0, 1.0), b = uInvVP * vec4(vN, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  vec3 c = sky(d);
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.08) * 0.55 + uTime * vec2(0.006, 0.002);
    vec2 warp = vec2(fbm(uv * 1.3 + 3.1), fbm(uv * 1.3 + 7.7)) - 0.5;
#ifdef COZY
    // puffy cartoon clouds: big rounded heaps with clean edges, bright white tops and lavender bellies
    float dens = smoothstep(0.56 - 0.4 * uCloud, 0.6 - 0.34 * uCloud, fbm(uv * 1.0 + warp * 0.45));
    float lightSide = fbm(uv * 1.0 + warp * 0.45 + uSun.xz * 0.05);
    vec3 cloud = mix(vec3(0.72, 0.74, 0.98) * 1.7, vec3(1.0, 0.99, 0.96) * 3.0, smoothstep(0.35, 0.75, 1.15 - (lightSide - 0.4) * 2.2));
#else
    float dens = smoothstep(0.44 - 0.34 * uCloud, 0.64 - 0.3 * uCloud, fbm(uv * 1.6 + warp * 0.8));
    float lightSide = fbm(uv * 1.6 + warp * 0.8 + uSun.xz * 0.06);
    vec3 cloud = mix(vec3(0.58, 0.64, 0.76) * 1.5, vec3(1.0, 0.97, 0.92) * 3.2, clamp(1.15 - (lightSide - 0.4) * 2.2, 0.0, 1.0));
#endif
    cloud *= mix(0.035, 1.0, uDay) * mix(1.0, 0.42 - 0.12 * uWet, uCloud) * mix(vec3(1.0), vec3(1.25, 0.72, 0.55), uDusk * 0.8);
    // stars; the sun and the moon where they stand, sinking behind the horizon (the clouds drift over them)
    vec2 sp = d.xz / (d.y + 0.3) * 160.0; float st = hash2(floor(sp));
    c += (1.0 - uDay) * vec3(0.9, 0.95, 1.0) * step(0.995, st) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5)) * 1.2 * smoothstep(0.0, 0.25, d.y);
    c += (1.0 - uDay) * vec3(0.9, 0.95, 1.0) * smoothstep(0.9993, 0.9996, dot(d, uMoonAt)) * 2.5;
    // northern lights: curtains hung round the north, folded and drifting, green below and violet above
    if (uAurora > 0.01) {
      float north = 1.0 - smoothstep(-0.5, 0.35, normalize(d.xz + 1e-4).y);
      vec2 q = d.xz / (d.y + 0.22); vec3 al = vec3(0.0);
      for (int i = 0; i < 3; i++) {
        float n = float(i), a = q.x * (0.9 + 0.25 * n) + n * 2.3, fold = fbm(vec2(a * 0.8 + uTime * 0.02, n * 5.0 + uTime * 0.012)) * 1.5 + 0.18 * sin(a * 2.6 + uTime * 0.11);
        float up = d.y - (0.13 + 0.1 * n + 0.16 * fold); // (over the curtain's hem)
        float rays = 0.55 + 0.45 * fbm(vec2(a * 9.0 + fold * 4.0, uTime * 0.05 + n));
        float k = smoothstep(-0.012, 0.012, up) * exp(-max(up, 0.0) * (7.0 - n)) * rays;
        al += k * mix(vec3(0.1, 1.0, 0.3), vec3(0.75, 0.18, 0.7), smoothstep(0.05, 0.34, up)) * (0.85 - 0.15 * n);
      }
      al *= north * uAurora * smoothstep(0.02, 0.1, d.y);
      c = c * (1.0 - 0.75 * min(1.0, max(al.g, al.r))) + al; // (it drowns the blue of the night behind it)
    }
    float su = dot(d, uSunAt), veil = 1.0 - 0.9 * uCloud;
    vec3 face = mix(vec3(1.0, 0.86, 0.42), vec3(1.0, 0.56, 0.24), uDusk) * 3.4;
    c = mix(c, face, smoothstep(0.9983, 0.9987, su) * veil);
    c += face * 0.3 * pow(max(su, 0.0), 260.0) * veil;
    c = mix(c, cloud, dens * smoothstep(0.0, 0.18, d.y) * 0.95);
  }
  o = vec4(toScreen(c), 1.0);
}`;

/** glows: a round soft point (a firefly, a lantern's halo), its size in metres, added to what is on screen */
const GLOW_VS = `#version 300 es
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC;
uniform mat4 uVP; uniform float uPx; uniform vec3 uEye; uniform float uHaze;
out vec4 vC;
void main(){
  gl_Position = uVP * vec4(aP.xyz, 1.0);
  float px = aP.w * uPx / max(gl_Position.w, 0.05);
  gl_PointSize = clamp(px, 2.0, 160.0);
  // (a point smaller than its least size is dimmed instead; far ones fade into the haze)
  float d = length(aP.xyz - uEye);
  vC = vec4(aC.rgb, aC.a * min(1.0, px * px / 4.0) * exp(-d * 0.012 * uHaze));
}`;
const GLOW_FS = `#version 300 es
precision mediump float;
in vec4 vC; out vec4 o;
void main(){
  vec2 c = gl_PointCoord * 2.0 - 1.0; float r2 = dot(c, c);
  if (r2 > 1.0) discard;
  float f = (exp(-r2 * 5.0) - 0.0067) * 0.5 + exp(-r2 * 45.0) * 1.3;
  o = vec4(vC.rgb * f * vC.a, 0.0); // (alpha 0: added light leaves the canvas's alpha as it was)
}`;

/** water: ripples, sky reflection by Fresnel, turquoise body you can see the bed through, sun glints */
const WATER_FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec4 vCol; in float vSmooth;
uniform sampler2DShadow uShadow; uniform mat4 uLight; uniform float uIce;
// glowing plankton stirred up (game.seaGlow): x z, strength, radius of each place; their colour
uniform vec4 uGl[24]; uniform int uGlN; uniform vec3 uGlC;
out vec4 o;
${LIB}
${SEA_GLSL}
#ifdef SHORE
${SHORE_GLSL}
#endif
void main(){
  vec2 q = vW.xz; float t = uTime;
  bool sea = vSmooth > 1.5;
  // the open sea's waves (farm/sea.ts): their slope tilts the surface; the short ones fade out with distance
  float dist = length(vW.xz - uEye.xz), nearW = 1.0 - smoothstep(50.0, 240.0, dist);
  vec2 sg = sea ? seaG(vW.xz, nearW) * (1.0 - 0.8 * smoothstep(120.0, 450.0, dist)) : vec2(0.0); // (far off, the long waves blur into one sheen)
  float rip = sea ? 1.0 + 1.6 * uChop : 1.0;
  float e = 0.05;
#if WATER_Q >= 1
  float h0 = vnoise(q * 2.2 + t * vec2(0.5, 0.3)) + 0.5 * vnoise(q * 5.1 - t * vec2(0.4, 0.7));
  float hx = vnoise((q + vec2(e, 0.0)) * 2.2 + t * vec2(0.5, 0.3)) + 0.5 * vnoise((q + vec2(e, 0.0)) * 5.1 - t * vec2(0.4, 0.7));
  float hz = vnoise((q + vec2(0.0, e)) * 2.2 + t * vec2(0.5, 0.3)) + 0.5 * vnoise((q + vec2(0.0, e)) * 5.1 - t * vec2(0.4, 0.7));
#else
  // (one octave, a little stronger)
  float h0 = 1.3 * vnoise(q * 2.2 + t * vec2(0.5, 0.3)), hx = 1.3 * vnoise((q + vec2(e, 0.0)) * 2.2 + t * vec2(0.5, 0.3)), hz = 1.3 * vnoise((q + vec2(0.0, e)) * 2.2 + t * vec2(0.5, 0.3));
#endif
  // colour carries the face normal; alpha is 1 - how fast it runs (1 still, 0.1 falling)
  vec3 fn = normalize(vCol.rgb * 2.0 - 1.0); float flow = 1.0 - vCol.a;
  vec3 n = normalize(vec3((h0 - hx) * 0.9 * rip - sg.x, 1.0, (h0 - hz) * 0.9 * rip - sg.y));
  if (fn.y < 0.5) n = normalize(fn + vec3(h0 - hx, 0.0, h0 - hz) * 0.6); // a side: a curtain of falling water
  vec3 v = normalize(vW - uEye), r = reflect(v, n);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  vec4 L = uLight * vec4(vW, 1.0); vec3 lc = L.xyz / L.w * 0.5 + 0.5;
  float sh = texture(uShadow, vec3(lc.xy, lc.z - 0.001));
  if (any(lessThan(lc.xy, vec2(0.0))) || any(greaterThan(lc, vec3(1.0)))) sh = 1.0;
#ifdef COZY
  vec3 body = vec3(0.01, 0.30, 0.32) * (0.6 + 0.4 * sh) * mix(0.12, 1.0, uDay); // (a bright cartoon teal)
  fres *= 0.6;
#else
  vec3 body = vec3(0.004, 0.19, 0.17) * (0.45 + 0.55 * sh) * mix(0.06, 1.0, uDay);
#endif
  // rough water is darker and greyer (a storm's churned sea), a winter sea colder
  body = mix(body, vec3(0.02, 0.07, 0.09) * mix(0.06, 1.0, uDay), clamp(uChop * 0.7 + max(uSwell - 0.3, 0.0) * 0.25, 0.0, 0.8));
  body = mix(body, vec3(0.05, 0.11, 0.14) * mix(0.06, 1.0, uDay), uIce * 0.45);
  if (sea) r.y = max(r.y, 0.03); // (a steep wave's reflection can't dip under the horizon)
  float refl = sea ? 0.9 * (1.0 - 0.5 * uChop) : 0.9; // (a storm's sea is dark under its dark sky)
  vec3 col = mix(body, sky(r) * refl, fres) + SUN * pow(max(dot(r, uSun), 0.0), 400.0) * 6.0 * sh;
#if defined(COZY) && WATER_Q >= 1
  // little white sparkles that come and go on the ripples, more toward the sun
  float spk = step(0.82, vnoise(q * 3.3 + t * vec2(0.7, -0.4)) * vnoise(q * 1.7 - t * vec2(0.3, 0.5)) * 1.6);
  col += vec3(0.9, 0.95, 1.0) * spk * (0.25 + 0.75 * pow(max(dot(r, uSun), 0.0), 6.0)) * sh * uDay * (1.0 - smoothstep(30.0, 120.0, dist)) * (1.0 - uChop);
#endif
  if (sea && (uChop > 0.02 || uSwell > 0.45)) { // white caps on the crests: a storm's chop, and the big ocean swell
    float top = seaH(vW.xz) / (uSwell + ${CHOP_H.toFixed(3)} * uChop + 0.01);
    float cap = smoothstep(0.45, 0.95, top) * smoothstep(0.35, 0.75, vnoise(q * 1.7 + t * vec2(0.3, 0.2)) * 0.6 + vnoise(q * 4.3) * 0.5);
    cap *= clamp(uChop * 1.1 + smoothstep(0.6, 1.4, uSwell) * 0.45, 0.0, 1.0) * nearW * nearW * nearW;
    col = mix(col, vec3(0.82, 0.88, 0.9) * (0.55 + 0.45 * sh) * mix(0.08, 1.0, uDay), cap);
  }
  float alpha = mix(uClear > 0.0 ? 0.4 : 0.7, 0.96, fres); // (over a sea the bed beneath carries the depth: see underwater())
#ifdef SHORE
  if (sea) shoreline(col, alpha, q, t, dist, sh, vW.y); // (foam at the water's edge, rivers that run: farm/shore.ts)
#endif
  if (sea && uGlN > 0) { // bioluminescence: where the water is stirred, tiny shrimp flash blue, in sparks that come and go
    float g = 0.0;
    for (int i = 0; i < 24; i++) { if (i >= uGlN) break; vec2 d = vW.xz - uGl[i].xy; g += uGl[i].z * exp(-dot(d, d) / (uGl[i].w * uGl[i].w)); }
    if (g > 0.002) {
      float sp = vnoise(q * 7.0 + t * vec2(1.7, -1.1)) * vnoise(q * 3.1 - t * vec2(0.8, 0.5));
      float glowA = min(g, 2.0) * (0.12 + 2.0 * smoothstep(0.25, 0.55, sp));
      col += uGlC * glowA; alpha = min(1.0, alpha + glowA * 0.25);
    }
  }
  if (flow > 0.05) { // running water: white streaks that slide down (sides) or along (tops)
    vec2 sq = fn.y < 0.5 ? vec2(dot(vW.xz, fn.zx * vec2(1.0, -1.0)) * 9.0, vW.y * 2.5 + t * 3.5) : q * 6.0 + t * vec2(0.9, 0.6);
    float foam = smoothstep(0.55, 0.9, vnoise(sq) * 0.7 + vnoise(sq * 2.3) * 0.5);
    col = mix(col, vec3(0.85, 0.92, 0.95) * (0.6 + 0.4 * sh), foam * flow);
    alpha = max(alpha, mix(alpha, 0.95, foam * flow));
  }
  o = vec4(toScreen(haze(col, vW)), alpha);
}`;

/**
 * Clear glass (fittings.ts GLASS): drawn after everything solid, blended. Mostly see-through head on, more of the
 * sky reflected at a glancing angle (Fresnel), a sun glint; at night a lit room's window glows warm.
 */
const GLASS_FS = `#version 300 es
precision highp float;
in vec3 vW; in vec4 vCol;
out vec4 o;
${LIB}
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(vW - uEye);
  if (dot(n, v) > 0.0) n = -n;
  vec3 r = reflect(v, n);
  float fres = 0.05 + 0.95 * pow(1.0 - abs(dot(v, n)), 4.0);
  vec3 col = sky(r) * 0.85 + SUN * pow(max(dot(r, uSun), 0.0), 300.0) * 4.0;
  float alpha = mix(0.12, 0.75, fres);
  // night: most windows glow (rooms with their lamps on), picked per 2 m patch of wall
  float lit = step(0.3, h21(floor(vW.xz / 2.0) + floor(vW.y / 2.9) * 17.0)) * (1.0 - uDay);
  col = mix(col, vec3(1.0, 0.62, 0.3) * 1.6, lit * 0.8); alpha = mix(alpha, 0.85, lit);
  o = vec4(toScreen(haze(col, vW)), alpha);
}`;

/** a shader program; `defs` are #define lines (quality.ts tierDefines: every program gets a tier's, High's by default) */
function program(gl: WebGL2RenderingContext, vs: string, fs: string, defs = tierDefines(TIERS[0]!)) {
  const sh = (type: number, src: string) => {
    src = src.replace("#version 300 es\n", "#version 300 es\n" + (COZY ? "#define COZY 1\n" : "") + (TOON ? "#define TOON 1\n" : "") + defs);
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  return p;
}

/**
 * One GPU mesh. For a chunk: `vox` vertices of grid voxels come first (wound outward, drawn with back faces
 * culled), then its smooth things. `hidden` is what the last occlusion query said (nothing of it reached the
 * screen); `q` is that query while its answer is not back yet.
 */
type Draw = { vao: WebGLVertexArrayObject; vb: WebGLBuffer; count: number; box: number[]; vox: number; hidden: boolean; q: WebGLQuery | null; qq: WebGLQuery | null;
  /** the detail ring it is drawn at (0 = full detail; see lod.ts) */
  lv: number;
  /** its clear glass, taken out of the mesh and drawn blended after everything solid */
  g?: Draw };
/** glass colours as the GPU meshes hold them (float32), to find glass triangles by */
const GLASS_KEYS = GLASSES.map((c) => c.map((v) => Math.fround(v)));
const isGlass = (f: Float32Array, i: number) => GLASS_KEYS.some((g) => f[i + 3] === g[0] && f[i + 4] === g[1] && f[i + 5] === g[2]);
/** a chunk mesh's glass triangles (after its `vox` voxel vertices: glass is only ever on smooth things), split off */
function splitGlass(f: Float32Array, vox: number) {
  let n = 0;
  for (let i = vox * 7; i < f.length; i += 21) if (isGlass(f, i)) n++;
  if (!n) return { f, g: null };
  const a = new Float32Array(f.length - n * 21), g = new Float32Array(n * 21);
  a.set(f.subarray(0, vox * 7));
  let o = vox * 7, q = 0;
  for (let i = vox * 7; i < f.length; i += 21) {
    if (isGlass(f, i)) { g.set(f.subarray(i, i + 21), q); q += 21; } else { a.set(f.subarray(i, i + 21), o); o += 21; }
  }
  return { f: a, g };
}
/** a hidden chunk's test box, as 36 corners of the unit cube */
const CUBE = new Float32Array([0,0,0, 1,1,0, 1,0,0, 0,0,0, 0,1,0, 1,1,0, 0,0,1, 1,0,1, 1,1,1, 0,0,1, 1,1,1, 0,1,1, 0,0,0, 0,0,1, 0,1,1, 0,0,0, 0,1,1, 0,1,0,
  1,0,0, 1,1,1, 1,0,1, 1,0,0, 1,1,0, 1,1,1, 0,0,0, 1,0,0, 1,0,1, 0,0,0, 1,0,1, 0,0,1, 0,1,0, 0,1,1, 1,1,1, 0,1,0, 1,1,1, 1,1,0]);
const BOX_VS = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; uniform vec3 uLo; uniform vec3 uHi;
void main(){ gl_Position = uVP * vec4(mix(uLo, uHi, aPos), 1.0); }`;
const BOX_FS = `#version 300 es
precision lowp float; out vec4 o; void main(){ o = vec4(0.0); }`;
const ID = new Float32Array([0, 0, 0, 0, 1]);

/** run the app on a scene (the farm, the island) */
export function start(S0: Scene) {
  /** the scene shown now: a chain of islands swaps it when you sail to another (`travel`) */
  let S = S0;
  useScene(S);
  const canvas = document.querySelector("body > canvas") as HTMLCanvasElement, hud = document.getElementById("hud")!;
  // (no preserveDrawingBuffer: keeping the last frame costs phones a copy of the whole screen every frame)
  const gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance" })!;
  if (!gl) { hud.textContent = "WebGL2 not available"; loaded(); return; }
  const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
  let floorIx = Math.max(0, FLOORS.indexOf(num("floor", S.floor ?? FLOORS[0]!)));
  // the farm's size (?farm=1, 1.5, 2 or 3, or the Farm button): 1 is the original 72 m square. Other scenes have one size
  const SIZES = S.sizes?.list ?? [1];
  let sizeIx = Math.max(0, SIZES.indexOf(num("farm", 1)));
  S.sizes?.set(SIZES[sizeIx]!);
  let world = new World(FLOORS[floorIx]);

  // ── GPU buffers: one mesh per chunk, plus debris and the ghost preview ──
  const ib = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, ID, gl.STATIC_DRAW);
  const makeDraw = (mesh: Float32Array, box: number[]): Draw => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const vb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    return { vao, vb, count: mesh.length / 7, box, vox: 0, hidden: false, q: null, qq: null, lv: 0 };
  };
  const setMesh = (d: Draw, mesh: Float32Array) => { gl.bindBuffer(gl.ARRAY_BUFFER, d.vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW); d.count = mesh.length / 7; };
  let draws = new Map<Chunk, Draw>();
  const debrisDraw = makeDraw(new Float32Array(0), []), timberDraw = makeDraw(new Float32Array(0), []), ghostDraw = makeDraw(new Float32Array(0), []), trailDraw = makeDraw(new Float32Array(0), []);
  const gameGhost = makeDraw(new Float32Array(0), []); let gameGhostV = -1;
  const flyDraw = makeDraw(new Float32Array(0), []), toolDraw = makeDraw(new Float32Array(0), []), arrowDraw = makeDraw(new Float32Array(0), []);
  let shadowDirty = true, yearBuf: WebGLBuffer | null = null;
  // ── detail by distance: every 25 ft (7.62 m) from the player the voxels get 25% bigger (lod.ts; ?lod=0 turns it off)
  const lodOn = q.get("lod") !== "0";
  /** chunks this close (m) keep full detail before the first ring (Scene.detail, ?detail=) */
  const detailNear = Number(q.get("detail") ?? S.detail ?? 12);
  /** how far the walking view reaches (Scene.view, ?view=): the haze is whole there and chunks past it are not drawn */
  const viewFar0 = Number(q.get("view") ?? S.view ?? 320);
  let viewFar = viewFar0; // (the quality tier draws in nearer on a slow phone: see quality.ts)
  /** chunks wholly below this are under so much water that nothing of them shows from above it (not drawn) */
  const deepCut = S.sea ? S.waterY - 4 * (S.sea.clear ?? 9) : null;
  let culledFar = 0;
  /** where the rings are measured from: the player (walking) or the eye (overview) */
  let lodAt = [S.spawn.x, S.spawn.z];
  const ringOf = (ch: Chunk, was: number) => {
    if (!lodOn) return 0;
    const x0 = ch.m.ox, z0 = ch.m.oz, s = world.CN * world.u;
    // (no coarser than ~1 m cells: past that a big world's far hills and houses melt into blobs)
    // (full detail out to `detailNear` metres, then a ring every 25 ft)
    return Math.min(Math.floor(Math.log(1.0 / world.u) / Math.log(GROW) + 1e-6), ringFor(Math.max(0, Math.hypot(Math.max(x0 - lodAt[0]!, 0, lodAt[0]! - x0 - s), Math.max(z0 - lodAt[1]!, 0, lodAt[1]! - z0 - s)) - detailNear), was));
  };
  /** draw a chunk at ring L */
  const show = (ch: Chunk, d: Draw, L: number) => {
    const m = world.lodMesh(ch, L), sp = splitGlass(m.f, m.vox);
    setMesh(d, sp.f); d.vox = m.vox; d.lv = L; d.hidden = false;
    if (sp.g) { d.g ??= makeDraw(new Float32Array(0), []); setMesh(d.g, sp.g); } else if (d.g?.count) setMesh(d.g, new Float32Array(0));
  };
  const bodies = () => [player, ...coop.others()];
  let lodMoved = false, lodMs = 0;
  /** let go of a mesh's buffers */
  const free = (d: Draw) => { gl.deleteBuffer(d.vb); gl.deleteVertexArray(d.vao); for (const x of [d.q, d.qq]) if (x) gl.deleteQuery(x); if (d.g) free(d.g); };
  // ── a streamed world (Scene.stream): its tiles come and go as you travel, with coarse land past them (farm/far.ts) ──
  let far = S.stream ? new Far(S) : null, farDraws = new Map<FarPatch, Draw>(), farList: Draw[] = [], tilesNew = true, streamed = false;
  const shown = new Map<string, boolean>();
  /** the wild grass and flowers round you (farm/grass.ts; ?grass=0 leaves them out) */
  const grass = S.grass && q.get("grass") !== "0" ? new Grass(gl, S) : null;
  world.grass = grass;
  /** the ground at the water's edge, for the water shader (farm/shore.ts) */
  const shore = S.shore ? new Shore(gl, S) : null;
  /** are all of a tile's chunks on screen, so the coarse patch there can go? */
  const covered = (x0: number, z0: number) => {
    const T = S.stream!.tile, tx = Math.round((x0 - W0[0]) / T), tz = Math.round((z0 - W0[2]) / T), k = `${tx}:${tz}`;
    let c = shown.get(k);
    if (c === undefined) shown.set(k, (c = world.tileLoaded(tx, tz) && world.tileChunks(tx, tz).every((ch) => draws.has(ch))));
    return c;
  };
  /** `quick`: how long the tiles, their meshes and the far land may each take (ms); less when one before it ran over */
  let aheadAt = 0, aheadLeft = true, wasAt = [0, 0];
  const streamStep = (quick = 4) => {
    if (!S.stream) return;
    const t0 = performance.now(), left = (ms: number) => Math.max(0.3, Math.min(quick, ms - (performance.now() - t0)));
    streamed = world.stream(player.x, player.z, quick);
    // (what comes in is only seen once it is meshed: that has its turn every frame, but not on top of a long load)
    if (performance.now() - t0 < quick * 2.5 || quick > 4) sync(left(quick * 2));
    if (tilesNew) { shown.clear(); tilesNew = false; }
    const list = far!.pick(player.x, player.z, viewFar, Math.min(quick * 0.6, left(quick * 2.5)), covered);
    farList = list.map((p) => { let d = farDraws.get(p); if (!d) { d = makeDraw(p.mesh, p.box); farDraws.set(p, d); } return d; });
    for (const p of far!.gone) { const d = farDraws.get(p); if (d) { free(d); farDraws.delete(p); } }
    far!.gone.length = 0;
    grass?.update(world, player.x, player.z, quality.tierIx, quick > 4 ? 12 : Math.min(1.2, left(quick * 2.5)), game?.bare ? (x, z) => game!.bare!(x, z) : undefined);
    shore?.update(player.x, player.z, quick > 4 ? 12 : 0.6);
    // nothing to load: the models of the places further on are made one by one, quicker while you stand still
    if (aheadLeft && streamed && !world.dirty.size && quick <= 4 && t0 > aheadAt) {
      const still = Math.hypot(player.x - wasAt[0]!, player.z - wasAt[1]!) < 0.05;
      aheadLeft = S.stream.ahead?.(player.x, player.z) ?? false;
      aheadAt = performance.now() + (still ? 250 : 1200); wasAt = [player.x, player.z];
    }
  };
  /** chunks whose ring changed get their new mesh, nearest first, ~4 ms of it a frame */
  const updateLod = () => {
    if (!lodOn) return;
    const todo: { ch: Chunk; d: Draw; L: number; k: number }[] = [];
    for (const [ch, d] of draws) { const L = ringOf(ch, d.lv); if (L !== d.lv) todo.push({ ch, d, L, k: Math.hypot(ch.m.ox + 2 - lodAt[0]!, ch.m.oz + 2 - lodAt[1]!) }); }
    if (!todo.length) return;
    todo.sort((a, b) => a.k - b.k);
    const t0 = performance.now();
    for (const { ch, d, L } of todo) { show(ch, d, L); lodMoved = true; if (performance.now() - t0 > 4) break; }
    lodMs = performance.now() - t0;
  };
  /** new meshes for the chunks that changed; with `ms`, only for about that long (the rest next time) */
  const sync = (ms = Infinity) => {
    const t0 = performance.now(), some = world.dirty.size > 0;
    if (world.gone.size) { for (const ch of world.gone) { const d = draws.get(ch); if (d) { free(d); draws.delete(ch); } } world.gone.clear(); tilesNew = true; }
    for (const ch of world.dirty) {
      if (performance.now() - t0 > ms) break;
      world.dirty.delete(ch); tilesNew = true; grass?.stale(ch.m.ox, ch.m.oz);
      const d = draws.get(ch);
      if (d) { d.box = ch.box; show(ch, d, d.lv); }
      else { const n = makeDraw(new Float32Array(0), ch.box); draws.set(ch, n); show(ch, n, ringOf(ch, -1)); }
    }
    if (some) { if (ms === Infinity) shadowDirty = true; else lodMoved = true; } // (land coming in as you travel casts its shadows a few times a second)
  };

  // graphics quality (farm/quality.ts): Auto steps the resolution and the shaders' tier to keep the frame rate up
  const touchDevice = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window, small = Math.min(screen.width, screen.height);
  const quality = new Quality(q, touchDevice && small < 600, touchDevice && small >= 600);
  /** the programs that draw what you see, one set per shader tier, made
   * the first time they are needed */
  type Progs = { main: WebGLProgram; sky: WebGLProgram; water: WebGLProgram; glass: WebGLProgram; ink: WebGLProgram | null; blade: WebGLProgram | null; bloom: WebGLProgram | null };
  const progCache = new Map<number, Progs>();
  const progsFor = (tier: number) => {
    let p = progCache.get(tier);
    if (!p) {
      const defs = tierDefines(TIERS[tier]!) + (S.stream ? "#define STREAM 1\n" : "") + (S.shore ? "#define SHORE 1\n" : "") + (S.sway.year ? "#define YEAR 1\n" : "");
      p = { main: program(gl, VS, FS, defs), sky: program(gl, SKY_VS, SKY_FS, defs), water: program(gl, VS, WATER_FS, defs), glass: program(gl, VS, GLASS_FS, defs), ink: TOON ? program(gl, VS, INK_FS, defs + "#define INK 1\n") : null, blade: null, bloom: null };
      if (S.grass) { const G = Grass.programs(LIB); p.blade = program(gl, ...G.blade, defs); p.bloom = program(gl, ...G.bloom, defs); }
      progCache.set(tier, p);
    }
    return p;
  };
  let main!: WebGLProgram, skyProg!: WebGLProgram, waterProg!: WebGLProgram, glassProg!: WebGLProgram, inkProg: WebGLProgram | null = null;
  const useProgs = () => { ({ main, sky: skyProg, water: waterProg, glass: glassProg, ink: inkProg } = progsFor(quality.tierIx)); };
  useProgs();
  /** uniform locations, looked up once per program (a lookup by name every frame adds up on a phone) */
  const locs = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  const loc = (prog: WebGLProgram, n: string) => {
    let m = locs.get(prog); if (!m) locs.set(prog, (m = new Map()));
    let l = m.get(n); if (l === undefined) m.set(n, (l = gl.getUniformLocation(prog, n)));
    return l;
  };
  const shadow = program(gl, SVS, SFS, tierDefines(TIERS[0]!) + (S.sway.year ? "#define YEAR 1\n" : ""));
  const skyVao = gl.createVertexArray()!;
  // occlusion: chunks that drew nothing last time are tested with their bounding box (?occl=0 turns it off)
  const occl = q.get("occl") !== "0", boxProg = program(gl, BOX_VS, BOX_FS), boxVao = gl.createVertexArray()!;
  gl.bindVertexArray(boxVao); const cubeVb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, cubeVb); gl.bufferData(gl.ARRAY_BUFFER, CUBE, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindVertexArray(null);
  const ANY = gl.ANY_SAMPLES_PASSED_CONSERVATIVE;
  let hiddenCount = 0;
  // coarse occupancy as a 3D texture, for ambient occlusion and sky visibility
  const aoTex = gl.createTexture()!;
  const uploadAO = () => {
    const [ax, ay, az] = world.aoDims;
    gl.bindTexture(gl.TEXTURE_3D, aoTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, ax, az, ay, 0, gl.RED, gl.UNSIGNED_BYTE, world.ao);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, S.stream ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    world.aoDirty.length = 0;
  };
  const syncAO = () => {
    if (!world.aoDirty.length) return;
    const [ax, , az] = world.aoDims;
    gl.bindTexture(gl.TEXTURE_3D, aoTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    // (a tile that comes or goes is 64 columns: a few of them a frame)
    for (const [x0, y0, z0, x1, y1, z1] of world.aoDirty.splice(0, S.stream ? Math.max(24, world.aoDirty.length >> 4) : Infinity) as number[][]) {
      const w = x1! - x0!, h = z1! - z0!, d = y1! - y0!, sub = new Uint8Array(w * h * d);
      for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) sub.set(world.ao.subarray(((y0! + y) * az + z0! + z) * ax + x0!, ((y0! + y) * az + z0! + z) * ax + x1!), (y * h + z) * w);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, x0!, z0!, y0!, w, h, d, gl.RED, gl.UNSIGNED_BYTE, sub);
    }
  };
  uploadAO();
  let waterDraw = makeDraw(world.waterMesh(), []), waterMeshT = 0;
  // an endless sea (an island): one water surface out to the horizon at the water line, over a sea bed that carries
  // on past the edge of the world, so the haze, not an edge, is what you see far out
  const seaDraw = makeDraw(new Float32Array(0), []), seaFloorDraw = makeDraw(new Float32Array(0), []);
  const seaMeshes = () => {
    if (!S.sea) { setMesh(seaDraw, new Float32Array(0)); setMesh(seaFloorDraw, new Float32Array(0)); return; }
    const R = 1400, y = S.waterY, H = S.half, f = S.sea.floor, fy = S.sea.floorY, g: number[] = [];
    const quad = (o: number[], x0: number, z0: number, x1: number, z1: number, yy: number | ((x: number, z: number) => number), c: readonly number[]) => {
      for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z0], [x1, z1], [x0, z1]] as const) o.push(x, typeof yy === "number" ? yy : yy(x, z), z, c[0]!, c[1]!, c[2]!, 1);
    };
    const surface = seaGrid(y, S.stream ? viewFar0 + 60 : R); // (it follows the eye: farm/sea.ts)
    if (S.stream) { setMesh(seaDraw, surface); return; } // (its bed is the far land)
    // the sea bed past the edge of the world: it carries on from the world's edge and falls away to the deep over a
    // shelf (a grid of ~8 m squares), then lies flat out to the horizon. The water hides it as it gets deeper
    const deep = y - (S.sea.deep ?? 40), shelf = S.sea.shelf ?? 160, n = Math.ceil(H / 8), st = H / n, E = H + Math.ceil(shelf / st) * st;
    const bed = (x: number, z: number) => { const e = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - H) / shelf)); return fy + (deep - fy) * e * e * (3 - 2 * e); };
    for (let x0 = -E; x0 < E - 1e-6; x0 += st) for (let z0 = -E; z0 < E - 1e-6; z0 += st) {
      if (x0 >= -H - 1e-6 && x0 + st <= H + 1e-6 && z0 >= -H - 1e-6 && z0 + st <= H + 1e-6) continue; // (the world's own ground)
      quad(g, x0, z0, x0 + st, z0 + st, bed, f);
    }
    quad(g, -R, -R, R, -E, deep, f); quad(g, -R, E, R, R, deep, f); quad(g, -R, -E, -E, E, deep, f); quad(g, E, -E, R, E, deep, f);
    setMesh(seaDraw, surface); setMesh(seaFloorDraw, new Float32Array(g));
  };
  seaMeshes();
  // things that float: where the sea is kept out of them (depth only, drawn just before the sea)
  const dryDraw = makeDraw(new Float32Array(0), []);
  const dryMesh = () => { const v: number[] = [], D = S.dry ?? []; for (let i = 0; i < D.length; i += 3) v.push(D[i]!, D[i + 1]!, D[i + 2]!, 0, 0, 0, 1); setMesh(dryDraw, new Float32Array(v)); };
  dryMesh();
  // doors (one mesh for all, made again while any swings) and bikes
  let doorDraw = makeDraw(doorsMesh(world.doors), []), doorsMoving = false;
  let bikes = (S.bikes ?? []).map((b) => new Bike(b)), bikeDraws = bikes.map((b) => makeDraw(bikeMesh(b), []));
  /** the bike being ridden; how far the view is turned from its heading */
  let riding: Bike | null = null, lookOff = 0;
  // night and day: uDay eases toward its goal; the lamps nearest the eye
  let day = q.get("night") === "1" ? 0 : 1, dayGoal = day;
  const LP = new Float32Array(NL * 4), LB0 = new Float32Array(NL * 3), LB1 = new Float32Array(NL * 3), LC = new Float32Array(NL * 3);
  /** the lamps' own honey glow (a light that names no colour) */
  const HONEY = COZY ? [1.25, 0.85, 0.45] : [1.0, 0.6, 0.28];
  let nLights = 0;
  /** the lights this frame: the world's lamps and the game's (fires, lanterns); street lamps only once it is dusk */
  let frameLights: Light[] = [];
  const pickLights = (eye: number[]) => {
    const dark = Math.min(1, Math.max(0, (0.8 - day) / 0.55));
    const near = frameLights.filter((l) => l.k > 0 && (!l.night || dark > 0)).map((l) => ({ l, d: Math.hypot(l.p[0]! - eye[0]!, l.p[1]! - eye[1]!, l.p[2]! - eye[2]!) })).filter((x) => x.d < 40).sort((a, b) => a.d - b.d).slice(0, NL);
    nLights = near.length;
    near.forEach(({ l, d }, i) => {
      LP.set([l.p[0]!, l.p[1]!, l.p[2]!, l.k * Math.min(1, (40 - d) / 10) * (l.night ? dark : 0.55 + 0.45 * (1 - day))], i * 4);
      LB0.set(l.box.slice(0, 3), i * 3); LB1.set(l.box.slice(3, 6), i * 3); LC.set(l.rgb ?? HONEY, i * 3);
    });
  };
  /** the lanterns people carry (character.ts `lampAt`): yours and everybody's who plays with you. By day they tell only under a roof or underground */
  let handLamps: Light[] = [], roofT = -1, roofed = false;
  const lanternsLit = () => {
    const at: number[][] = [], now = performance.now(), dark = Math.min(1, Math.max(0, (0.8 - day) / 0.55));
    if (game && mode === "walk") {
      if (third) { if (avatar.lampAt) at.push(avatar.lampAt); }
      else if (game.lantern?.()) { const y = player.yaw, s = game.lefty?.() ? -1 : 1, e = player.eye; at.push([e[0]! - Math.sin(y) * 0.6 + Math.cos(y) * 0.36 * s, e[1]! - 0.35, e[2]! - Math.cos(y) * 0.6 - Math.sin(y) * 0.36 * s]); }
      for (const h of coop.helpers) if (h.avatar.lampAt) at.push(h.avatar.lampAt);
      if (online.active) for (const r of online.here()) if (r.avatar.lampAt) at.push(r.avatar.lampAt);
    }
    if (at.length && dark < 1 && now > roofT) { roofT = now + 500; roofed = !!world.raycast([player.x, player.y + 2, player.z], [0, 1, 0], 14); }
    const k = Math.max(dark, roofed ? 0.8 : 0) * (1 + 0.04 * Math.sin(now * 0.011) * Math.sin(now * 0.0043)); // (the flame moves a little)
    return (handLamps = k > 0.02 ? at.map((p) => ({ ...openLight(p, LANTERN_K * k / (0.55 + 0.45 * (1 - day)), 12, [1.2, 0.86, 0.5]), halo: third || p !== at[0] ? undefined : 0 })) : []);
  };
  const LANTERN_K = 4.2;
  /** soft glowing points (fittings' lamps at night, and the game's: fireflies, lanterns, jellyfish), drawn added over
   * everything, depth tested so a wall hides them */
  const glowProg = program(gl, GLOW_VS, GLOW_FS), glowVao = gl.createVertexArray()!, glowBuf = gl.createBuffer()!;
  gl.bindVertexArray(glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
  gl.bindVertexArray(null);
  let glowN = 0;
  /** gather this frame's glows (once a frame, for every view) */
  const gatherGlows = () => {
    const dark = Math.min(1, Math.max(0, (0.8 - day) / 0.55)), own = game?.glows?.() ?? null, ex = [player.x, player.y + 1.6, player.z];
    const halos: number[] = [];
    if (dark > 0) for (const l of world.lights) {
      if (!l.night || !l.k || Math.abs(l.p[0]! - ex[0]!) > 70 || Math.abs(l.p[2]! - ex[2]!) > 70) continue; // (the street lamps' halos, the near ones)
      halos.push(l.p[0]!, l.p[1]!, l.p[2]!, 2.4, 1.0, 0.72, 0.38, 0.85 * dark);
    }
    for (const l of handLamps) if (l.halo !== 0) halos.push(l.p[0]!, l.p[1]!, l.p[2]!, 1.1, 1.0, 0.72, 0.38, 0.5 * Math.min(1, l.k / LANTERN_K));
    const all = new Float32Array(halos.length + (own?.length ?? 0));
    all.set(halos); if (own) all.set(own, halos.length);
    glowN = all.length / 8;
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf); gl.bufferData(gl.ARRAY_BUFFER, all, gl.DYNAMIC_DRAW);
  };
  /** the plankton stirred up in the sea (game.seaGlow), for the water pass */
  const GL = new Float32Array(24 * 4);
  let glN = 0, glC = [0, 0, 0];
  // the sun's shadow map: its size follows the quality tier (4096 a side on High; a phone's tiers use 2048 or 1024)
  let SM = 0, depth = gl.createTexture()!;
  const fbo = gl.createFramebuffer()!;
  const shadowMap = (size: number) => {
    if (size === SM) return;
    gl.deleteTexture(depth); depth = gl.createTexture()!; SM = size;
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    shadowDirty = true;
  };
  shadowMap(quality.tier.shadowMap);
  // the snow cover map: 96 m round the player from straight above, 512 a side (19 cm), only while snow lies; made
  // again when the world changes, the player walks on, or once a second for what the game moves
  const CM = 512, coverTex = gl.createTexture()!, coverFbo = gl.createFramebuffer()!, coverProg = program(gl, COVER_VS, SFS);
  gl.bindTexture(gl.TEXTURE_2D, coverTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, CM, CM);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, coverFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, coverTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let coverM: M4 = new Float32Array(16), coverT = -1e9, coverAt = [NaN, NaN], coverDirty = true;
  viewFar = viewFar0 * quality.tier.far;
  quality.onChange = () => { useProgs(); shadowMap(quality.tier.shadowMap); viewFar = viewFar0 * quality.tier.far; gfxBtn.textContent = `⚙️ Graphics: ${quality.label()}`; };
  quality.quiet(5000); // (the first seconds build chunks and warm things up: not a fair test)

  let sunDir = (() => { const v = [0.55, 0.75, 0.38], l = Math.hypot(...v); return v.map((x) => x / l); })();
  // a game's clock (farm/sky.ts) moves the sun: the light follows it, and the shadow map is made again each time it
  // has turned ~0.7° (every few seconds), so the shadows creep round with the day
  // (without a clock the sun, or by night the moon, stands where the light is)
  let dusk = 0, sunShadow = sunDir, sunAt = sunDir, moonAt = sunDir, moonlit = 1;
  const skyStep = () => {
    if (!sky.cycle) return;
    const L = skyLight(sky.hour);
    day = dayGoal = L.day; dusk = L.dusk; sunDir = L.light; sunAt = sunIn(sky.hour); moonAt = moonDir(sky.hour); moonlit = L.moonlit;
    if (sunDir[0]! * sunShadow[0]! + sunDir[1]! * sunShadow[1]! + sunDir[2]! * sunShadow[2]! < 0.99992) { sunShadow = sunDir; shadowDirty = true; }
    if ((day > 0.5) !== wasDay) { wasDay = day > 0.5; refresh(); } // (the ☰ menu's skip button says which way it goes)
  };
  let wasDay = day > 0.5;
  const rain = new Rain();
  // the shadow map covers 104 m round the player, and follows when they walk 8 m from its middle
  const center = [0, 0, 0];
  const lightAt = (cx: number, cz: number) => {
    if (S.stream) center[1] = Math.round(S.heightAt(cx, cz) / 4) * 4; // (it may be a mountain)
    center[0] = Math.round(cx / 4) * 4; center[2] = Math.round(cz / 4) * 4;
    return mul(ortho(-52, 52, -52, 52, 1, 160), lookAt(center.map((c, i) => c + sunDir[i]! * 80), center, [0, 1, 0]));
  };
  let lightM = lightAt(0, 0), shadowT = 0;
  const t0 = performance.now(), scale = num("scale", 1);

  // ── state ──
  const O = S.orbit, maxDist = Math.max(120, O.dist * 1.8), cam = { yaw: num("yaw", O.yaw), pitch: num("pitch", O.pitch), dist: num("dist", O.dist), tx: num("tx", O.tx), tz: num("tz", O.tz) };
  let player = new Player(world, S.spawn); player.pitch = S.spawn.pitch ?? 0;
  lodAt = [player.x, player.z]; sync();
  let game: Game | null = null;
  if (S.stream) for (let k = 0; k < 400 && far!.count < 60; k++) streamStep(8); // (the horizon is there from the first frame)
  let mode: "walk" | "orbit" = q.get("view") === "orbit" ? "orbit" : "walk";
  /** walking seen from behind the player character (third person) or through their eyes */
  let third = q.get("cam") ? q.get("cam") === "3" : !!S.thirdPerson;
  /** the player character, its mesh and the soft shadow under it; the third-person camera (eye, how far back) */
  const avatar = new Character(), charDraw = makeDraw(new Float32Array(0), []), blobDraw = makeDraw(new Float32Array(0), []), rodDraw = makeDraw(new Float32Array(0), []);
  let camEye = [0, 0, 0], camD = 3.2, camZoom = 1, mover = new Mover(player);
  type Tool = ToolKind;
  let color = 0, tool: Tool = "break", thick = 1, visible = 0;
  /** a place or break in progress: anchored on a face, stretched by where you look. `ndc` is the screen point it
   * was started from (-1..1); the ray keeps going through that point of the view as you look around */
  let draft: { kind: "place" | "break"; hit: Hit; aim: [number, number, number] | null; stretched: boolean; ndc: [number, number] } | null = null;
  /** a swing stands still for so long yet (s): it has struck something */
  let hitch = 0;
  /** a tool in mid-swing: t runs 0..1; the blow lands at IMPACT, aimed through ndc (break and place only show it) */
  let swing: { kind: ToolKind; t: number; ndc: [number, number]; landed: boolean; held?: boolean; heavy?: boolean; ray?: { e: number[]; d: number[] } } | null = null;
  /** where the mouse is over the canvas (for the hover outline); null on touch screens and off the canvas */
  let hover: [number, number] | null = null;
  let walkBob = 0, warmTick = 0;
  /** arrows in flight and stuck; the bow's draw (when the press began); whether an arrow is on the string */
  const arrows = new Arrows();
  let drawing: { t0: number } | null = null, nocked = true, reloadAt = 0;
  /** what you have gathered, and the free hand's catch (counts down) */
  const inventory: Record<string, number> = {};
  let reach = 0;
  const inp = { fwd: 0, right: 0, jump: false, run: false };
  /** the scene's gameplay (S.game), started once the page is up; its moving things are drawn as extra meshes */
  const gameDraws: Draw[] = [], gameV: number[] = [];
  /** the box round each layer that stays as it is (a town's goods, the garden, your house): worked out once it has been
   * drawn twice the same, so what moves every frame is never measured */
  const gameBox: ({ v: number; box: number[] | null } | undefined)[] = [];
  /** in a streamed land, layers further off than this (m) are not drawn: the houses they stand in are outlines there */
  const LAYER_FAR = 170;
  const layerShows = (i: number, l: { mesh: Float32Array; v: number }, vp: M4, eye: readonly number[]) => {
    const g = gameBox[i];
    if (!g || g.v !== l.v) { gameBox[i] = { v: l.v, box: null }; return true; }
    if (!g.box) {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], m = l.mesh;
      for (let q = 0; q < m.length; q += 7) for (let k = 0; k < 3; k++) { const p = m[q + k]!; if (p < b[k]!) b[k] = p; if (p > b[k + 3]!) b[k + 3] = p; }
      g.box = b.map((p, k) => p + (k < 3 ? -1 : 1)); // (a little bigger: it may sway, or ride the swell)
    }
    const b = g.box;
    if (S.stream && Math.hypot(Math.max(b[0]! - eye[0]!, 0, eye[0]! - b[3]!), Math.max(b[2]! - eye[2]!, 0, eye[2]! - b[5]!)) > LAYER_FAR) return false;
    return inView(vp, b);
  };
  /** the other players' characters (split-screen co-op), each mesh uploaded when it changed */
  const helperDraws = new Map<Helper, { d: Draw; v: number }>();
  const helperDraw = (o: Helper) => {
    let e = helperDraws.get(o);
    if (!e) { e = { d: makeDraw(new Float32Array(0), []), v: -1 }; helperDraws.set(o, e); }
    if (e.v !== o.v) { e.v = o.v; setMesh(e.d, o.avatar.mesh); }
    return e.d;
  };
  /** friends playing online (farm/online.ts), the same way */
  const remoteDraws = new Map<Remote, { d: Draw; v: number }>();
  const remoteDraw = (o: Remote) => {
    let e = remoteDraws.get(o);
    if (!e) { e = { d: makeDraw(new Float32Array(0), []), v: -1 }; remoteDraws.set(o, e); }
    if (e.v !== o.v) { e.v = o.v; setMesh(e.d, o.avatar.mesh); }
    return e.d;
  };
  /** player 1's view matrix last drawn (for the name tags over friends online) */
  let p1VP: M4 | null = null;
  /** the game's layers; `snowKind`: the main program's uniform, set while a layer of people (no snow lies on them) or
   * of buildings (an even coat) is drawn; `cover`: for the snow cover map, which leaves the people out */
  const gameLayers = (dry: boolean, cover = false, snowKind: WebGLUniformLocation | null = null, vp: M4 | null = null, eye: readonly number[] = [], folk = false) => {
    if (!game) return;
    game.layers.forEach((l, i) => {
      if (!!l.dry !== dry || (cover && l.people) || (folk && !l.people)) return;
      const d = gameDraws[i] ?? (gameDraws[i] = makeDraw(new Float32Array(0), []));
      if (gameV[i] !== l.v) { gameV[i] = l.v; setMesh(d, l.mesh); }
      if (!d.count || (vp && !layerShows(i, l, vp, eye))) return;
      const kind = l.people ? 1 : l.built ? 2 : 0;
      if (snowKind && kind) gl.uniform1f(snowKind, kind);
      gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1);
      if (snowKind && kind) gl.uniform1f(snowKind, 0);
    });
  };

  /** the view ray through a screen point (ndc -1..1, y up), matching the walk camera */
  const FOVY = 1.15; let fovy = FOVY; // (narrower while a bow is aimed)
  /** player 1's part of the screen (css px from the canvas's top left): all of it, unless the screen is split (farm/coop.ts) */
  let p1View: View = { seat: 0, helper: null, x: 0, y: 0, w: canvas.clientWidth || innerWidth, h: canvas.clientHeight || innerHeight };
  /** occlusion queries this frame (off while the screen is split: a query remembers one view) */
  let occlNow = true;
  const rayDir = (ndc: [number, number]) => {
    const f = player.dir, rl = Math.hypot(f[0]!, f[2]!) || 1, r = [-f[2]! / rl, 0, f[0]! / rl];
    const up = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!];
    const th = Math.tan(fovy / 2), asp = p1View.w / Math.max(1, p1View.h), x = ndc[0] * th * asp, y = ndc[1] * th;
    const d = [0, 1, 2].map((k) => f[k]! + r[k]! * x + up[k]! * y), l = Math.hypot(d[0]!, d[1]!, d[2]!);
    return d.map((v) => v / l);
  };
  const ndcOf = (e: { clientX: number; clientY: number }): [number, number] => {
    const b = canvas.getBoundingClientRect(), v = p1View;
    return [((e.clientX - b.left - v.x) / v.w) * 2 - 1, 1 - ((e.clientY - b.top - v.y) / v.h) * 2];
  };

  /** where taps are aimed from: the eye, or the third-person camera (the ray then reaches this much further) */
  const aimFrom = () => (mode === "walk" && third ? camEye : player.eye);
  const aimExtra = () => (mode === "walk" && third ? camD : 0);
  /** the face a tap at ndc lands on within `reach` of the player (measured from the eye, whichever view) */
  const aimHit = (ndc: [number, number], reach = 7) => {
    const e = aimFrom(), hit = world.raycast(e, rayDir(ndc), reach + aimExtra());
    if (!hit || !third || mode !== "walk") return hit;
    const pe = player.eye, c = [0, 1, 2].map((k) => W0[k]! + (hit.cell[k]! + 0.5) * world.u - pe[k]!);
    return Math.hypot(c[0]!, c[1]!, c[2]!) <= reach + world.u ? hit : null;
  };
  /** frustum test for a chunk's box (planes from the view-projection rows) */
  const inView = (vp: M4, b: number[]) => {
    for (let p = 0; p < 6; p++) {
      const r = p >> 1, s = p & 1 ? -1 : 1;
      const a = vp[3]! + s * vp[r]!, bb = vp[7]! + s * vp[4 + r]!, c = vp[11]! + s * vp[8 + r]!, d = vp[15]! + s * vp[12 + r]!;
      if (a * (a > 0 ? b[3]! : b[0]!) + bb * (bb > 0 ? b[4]! : b[1]!) + c * (c > 0 ? b[5]! : b[2]!) + d < 0) return false;
    }
    return true;
  };

  /** who walks through the grass now, and parts it: 4 numbers each (x y z, how wide) */
  const PUSH = new Float32Array(32); let pushN = 0;
  const pushers = () => {
    pushN = 0;
    const add = (x: number, y: number, z: number) => {
      if (pushN >= 8) return;
      const g = S.heightAt(x, z), up = y - g; // (in the saddle, it is the horse that does)
      PUSH.set(up > 0.7 && up < 2.2 ? [x, g, z, 1.1] : [x, y, z, 0.62], pushN++ * 4);
    };
    add(player.x, player.footY, player.z);
    for (const p of coop.others()) add(p.x, p.footY, p.z);
    if (online.active) for (const r of online.here()) { const h = online.headOf(r.seat); if (h) add(h[0]!, h[1]! - 1.65, h[2]!); }
  };

  const render = () => {
    // phones run at up to 3x; at most 2x is drawn, and the quality step (quality.ts) may draw fewer pixels still
    const dpr = quality.dpr(devicePixelRatio) * scale;
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    syncAO();
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.enable(gl.DEPTH_TEST);
    // rings are measured from the player when walking, from the middle of the view in the overview
    lodAt = mode === "walk" ? [player.x, player.z] : [cam.tx, cam.tz];
    if (coop.split) { const ps = [player, ...coop.others()]; lodAt = [ps.reduce((a, p) => a + p.x, 0) / ps.length, ps.reduce((a, p) => a + p.z, 0) / ps.length]; } // (between everyone)
    updateLod();
    const now = performance.now();
    skyStep();
    // the lights, glows and stirred-up plankton the game has this frame (the same for every view)
    const gLights = game?.lights?.();
    frameLights = gLights?.length ? world.lights.concat(gLights) : world.lights;
    if (lanternsLit().length) frameLights = frameLights.concat(handLamps);
    gatherGlows(); if (grass) pushers();
    const sg = game?.seaGlow?.() ?? null;
    glN = sg ? Math.min(24, sg.n) : 0;
    if (sg) { GL.set(sg.pts.subarray(0, glN * 4)); glC = [...sg.rgb]; }
    if (Math.hypot(lodAt[0]! - center[0]!, lodAt[1]! - center[2]!) > 8) shadowDirty = true;
    if (lodMoved && now - shadowT > quality.tier.shadowEvery) shadowDirty = true; // new rings cast new shadows, at most a few times a second
    if (YEAR?.turn(sky.season)) { // (leaves come and go)
      yearBuf ??= gl.createBuffer()!; gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, yearBuf); gl.bufferData(gl.UNIFORM_BUFFER, YEAR.rows, gl.DYNAMIC_DRAW); shadowDirty = true;
    }
    if (shadowDirty) {
      lightM = lightAt(lodAt[0]!, lodAt[1]!); shadowT = now; lodMoved = false; // the world only changes on an edit, so the shadow map is kept until then
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.useProgram(shadow); gl.uniformMatrix4fv(loc(shadow, "uLight"), false, lightM);
      // only the chunks inside the map's 104 m box (the rest of the world casts nothing onto it)
      for (const d of draws.values()) if (d.count && inView(lightM, d.box)) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
      for (const d of [doorDraw, timberDraw, ...bikeDraws]) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
      shadowDirty = false; coverDirty = true;
    }
    if (sky.snow > 0.01) { // the snow cover map (see COVER_VS)
      const cx = Math.round(lodAt[0]! / 8) * 8, cz = Math.round(lodAt[1]! / 8) * 8;
      if (cx !== coverAt[0] || cz !== coverAt[1] || now - coverT > 1000) coverDirty = true;
      if (coverDirty) {
        coverAt = [cx, cz]; coverT = now; coverDirty = false;
        coverM = mul(ortho(-48, 48, -48, 48, 1, 401), lookAt([cx, 300, cz], [cx, 0, cz], [0, 0, -1]));
        gl.bindFramebuffer(gl.FRAMEBUFFER, coverFbo); gl.viewport(0, 0, CM, CM); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.colorMask(false, false, false, false);
        gl.useProgram(coverProg); gl.uniformMatrix4fv(loc(coverProg, "uLight"), false, coverM);
        for (const d of draws.values()) if (d.count && inView(coverM, d.box)) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
        for (const d of [doorDraw, timberDraw, ...bikeDraws]) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
        gameLayers(false, true);
        gl.colorMask(true, true, true, true);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // one view, or a view for each player at this screen (farm/coop.ts), all from the same shadow map
    const vs = coop.views(canvas.clientWidth, canvas.clientHeight), k = w / Math.max(1, canvas.clientWidth);
    p1View = vs[0]!; coop.placeTags(vs);
    occlNow = occl && vs.length === 1;
    visible = 0; hiddenCount = 0; culledFar = 0;
    if (vs.length > 1) { gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h); gl.clearColor(0.04, 0.06, 0.07, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); }
    for (const v of vs) {
      const x = Math.round(v.x * k), y = Math.round(h - (v.y + v.h) * k), vw = Math.max(1, Math.round(v.w * k)), vh = Math.max(1, Math.round(v.h * k));
      gl.viewport(x, y, vw, vh); if (vs.length > 1) gl.scissor(x, y, vw, vh);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); // (clearing both lets a phone's GPU start the frame fresh instead of loading the last one)
      drawView(v, vw, vh);
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  };
  /** the world drawn into one view: player 1's (walking or the overview), or another player's camera behind them */
  const NEAR_Z = S.stream ? 0.1 : 0.05; // (a long view needs the depth buffer's precision far out)
  const drawView = (v: View, w: number, h: number) => {
    const isP1 = v.seat === 0, hp = v.helper, walkV = isP1 ? mode === "walk" : true;
    let eye: number[], vp: M4;
    if (hp) {
      eye = hp.camEye; const d = hp.player.dir;
      vp = mul(persp(FOVY, w / h, NEAR_Z, viewFar + 40), lookAt(eye, [eye[0]! + d[0]!, eye[1]! + d[1]!, eye[2]! + d[2]!]));
    } else if (mode === "walk") {
      eye = third ? camEye : player.eye; const d = player.dir;
      vp = mul(persp(fovy, w / h, NEAR_Z, viewFar + 40), lookAt(eye, [eye[0]! + d[0]!, eye[1]! + d[1]!, eye[2]! + d[2]!]));
    } else {
      eye = [cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist];
      vp = mul(persp(0.9, w / h, 0.2, 1600), lookAt(eye, [cam.tx, 1, cam.tz]));
    }
    const time = (performance.now() - t0) / 1000;
    const common = (prog: WebGLProgram) => {
      gl.useProgram(prog);
      const U = (n: string) => loc(prog, n);
      gl.uniform3fv(U("uSun"), sunDir); gl.uniform3fv(U("uEye"), eye); gl.uniform1f(U("uTime"), time); gl.uniform1f(U("uHaze"), (S.haze ?? 1) * (1 + sky.fog * 2 + sky.rain * 1.5) * (!walkV ? Math.min(1, (70 / cam.dist) ** 2) : 1)); // (a far overview sees through less haze)
      gl.uniform1f(U("uDay"), day); gl.uniform1f(U("uDusk"), dusk); gl.uniform3fv(U("uSunAt"), sunAt); gl.uniform3fv(U("uMoonAt"), moonAt); gl.uniform1f(U("uMoonlit"), moonlit);
      gl.uniform2f(U("uSeaOff"), Math.round(eye[0]! / SEA_STEP) * SEA_STEP, Math.round(eye[2]! / SEA_STEP) * SEA_STEP);
      gl.uniform1f(U("uSeaT"), seaClock()); gl.uniform1f(U("uSwell"), S.sea ? sky.swell : 0); gl.uniform1f(U("uChop"), S.sea ? sky.chop : 0);
      gl.uniform1f(U("uIce"), sky.ice); gl.uniform1f(U("uSeason"), sky.season); gl.uniform1f(U("uSnow"), sky.snow); gl.uniform1f(U("uAurora"), sky.aurora);
      if (YEAR) { gl.uniform4fv(U("uPush"), PUSH); gl.uniform1i(U("uPushN"), pushN); }
      gl.uniform1f(U("uCloud"), sky.cloud); gl.uniform1f(U("uWet"), sky.rain); gl.uniform1f(U("uWind"), sky.wind); gl.uniform1f(U("uFog"), sky.fog);
      gl.uniform1f(U("uFar"), walkV ? viewFar : 1e6); gl.uniform1f(U("uSeaY"), S.waterY); gl.uniform1f(U("uClear"), S.sea ? S.sea.clear ?? 9 : 0);
      return U;
    };
    // (the sky is drawn after the solid world, only where nothing hides it: see below)
    const U = common(main);
    gl.uniformMatrix4fv(U("uVP"), false, vp); gl.uniformMatrix4fv(U("uLight"), false, lightM); gl.uniform1f(U("uTexel"), 2.2 / 4096);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(U("uShadow"), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, aoTex); gl.uniform1i(U("uAO"), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, coverTex); gl.uniform1i(U("uCover"), 2);
    gl.uniformMatrix4fv(U("uCoverM"), false, coverM); gl.uniform1f(U("uSnowKind"), 0);
    const [ax, ay, az] = world.aoDims;
    gl.uniform3fv(U("uW0"), W0); gl.uniform3fv(U("uWS"), [ax * world.aoU, ay * world.aoU, az * world.aoU]);
    if (world.mid) { const T = S.stream!.tile, R = S.stream!.ring; gl.uniform4f(U("uAOR"), W0[0] + (world.mid[0] - R) * T, W0[2] + (world.mid[1] - R) * T, W0[0] + (world.mid[0] + R + 1) * T, W0[2] + (world.mid[1] + R + 1) * T); }
    gl.uniform1f(U("uAOU"), world.aoU); gl.uniform1f(U("uCell"), world.u);
    pickLights(eye);
    gl.uniform4fv(U("uLP"), LP); gl.uniform3fv(U("uLB0"), LB0); gl.uniform3fv(U("uLB1"), LB1); gl.uniform3fv(U("uLC"), LC); gl.uniform1i(U("uNL"), nLights);
    // chunks in view, nearest first: what is drawn first hides what is behind it before its (costly) pixels run
    const list: { d: Draw; k: number }[] = [];
    for (const d of draws.values()) {
      if (!d.count) continue;
      if (!inView(vp, d.box)) { d.hidden = false; continue; } // comes back into view drawn, never missing
      const b = d.box, dx = Math.max(b[0]! - eye[0]!, 0, eye[0]! - b[3]!), dy = Math.max(b[1]! - eye[1]!, 0, eye[1]! - b[4]!), dz = Math.max(b[2]! - eye[2]!, 0, eye[2]! - b[5]!);
      const k = dx * dx + dy * dy + dz * dz;
      if (walkV && k > viewFar * viewFar) { d.hidden = false; culledFar++; continue; } // past the view (all haze there)
      if (deepCut !== null && eye[1]! > S.waterY && b[4]! < deepCut) { d.hidden = false; culledFar++; continue; } // under deep water, seen from above it: all deep-water colour
      if (!occlNow) d.hidden = false;
      else if (d.q && gl.getQueryParameter(d.q, gl.QUERY_RESULT_AVAILABLE)) { d.hidden = !gl.getQueryParameter(d.q, gl.QUERY_RESULT); d.qq = d.q; d.q = null; }
      if (k < 1) d.hidden = false; // the eye is in (or right next to) its box
      list.push({ d, k });
    }
    list.sort((a, b) => a.k - b.k);
    for (const { d } of list) {
      if (d.hidden) { hiddenCount++; continue; }
      const ask = occlNow && !d.q;
      if (ask) { d.q = d.qq ?? gl.createQuery()!; d.qq = null; gl.beginQuery(ANY, d.q); }
      gl.bindVertexArray(d.vao);
      if (d.vox) { gl.enable(gl.CULL_FACE); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.vox, 1); gl.disable(gl.CULL_FACE); }
      if (d.count > d.vox) gl.drawArraysInstanced(gl.TRIANGLES, d.vox, d.count - d.vox, 1);
      if (ask) gl.endQuery(ANY);
      visible += d.count / 3;
    }
    for (const d of farList) if (inView(vp, d.box)) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); visible += d.count / 3; }
    const me = (isP1 ? walkV && third && camD > (game?.snug?.() ? 1.4 : 0.55) : mode === "walk" && third) ? [charDraw, rodDraw] : []; // (not with the camera in the head, against a wall)
    // the other players at this screen (not your own character with your camera right up against its head)
    const them = coop.split ? coop.helpers.filter((o) => o !== hp || o.camD > 0.55).map(helperDraw) : [];
    if (online.active) for (const r of online.here()) them.push(remoteDraw(r));
    if (isP1) p1VP = vp;
    for (const d of [seaFloorDraw, debrisDraw, timberDraw, flyDraw, arrowDraw, doorDraw, ...bikeDraws]) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
    gl.uniform1f(U("uSnowKind"), 1); // (people: snow never lies on them)
    for (const d of [...me, ...them]) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
    if (me.length && blobDraw.count) { // the character's soft shadow on the ground (it is not in the sun's shadow map)
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
      gl.bindVertexArray(blobDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, blobDraw.count, 1);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.uniform1f(U("uSnowKind"), 0); // (after the soft shadow too: snow on it made it a white disc)
    gameLayers(false, false, U("uSnowKind"), vp, eye);
    if (inkProg) { // the line round people, drawn after them (only its rim is not hidden by what it rounds)
      const I = common(inkProg); gl.uniformMatrix4fv(I("uVP"), false, vp); gl.uniform3f(I("uInk"), w, h, h / (2 * Math.tan(fovy / 2)));
      for (const d of [...me, ...them]) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
      gameLayers(false, false, null, vp, eye, true);
      gl.useProgram(main);
    }
    if (grass && walkV) {
      grass.draw((which) => {
        const p = progsFor(quality.tierIx)[which]!, W = common(p);
        gl.uniformMatrix4fv(W("uVP"), false, vp); gl.uniformMatrix4fv(W("uLight"), false, lightM); gl.uniform1i(W("uShadow"), 0); gl.uniform1i(W("uAO"), 1);
        gl.uniform3fv(W("uW0"), W0); gl.uniform3fv(W("uWS"), [ax * world.aoU, ay * world.aoU, az * world.aoU]);
        if (world.mid) { const T = S.stream!.tile, R = S.stream!.ring; gl.uniform4f(W("uAOR"), W0[0] + (world.mid[0] - R) * T, W0[2] + (world.mid[1] - R) * T, W0[0] + (world.mid[0] + R + 1) * T, W0[2] + (world.mid[1] + R + 1) * T); }
        gl.uniform4fv(W("uLP"), LP); gl.uniform3fv(W("uLB0"), LB0); gl.uniform3fv(W("uLB1"), LB1); gl.uniform3fv(W("uLC"), LC); gl.uniform1i(W("uNL"), nLights);
        return W;
      }, (b) => inView(vp, b), eye, quality.tierIx, PUSH, pushN);
      visible += grass.tris; gl.useProgram(main);
    }
    // hidden chunks: draw only their box (no colour, no depth) and ask whether any of it would show
    if (occlNow && hiddenCount) {
      gl.useProgram(boxProg); gl.uniformMatrix4fv(loc(boxProg, "uVP"), false, vp);
      const uLo = loc(boxProg, "uLo"), uHi = loc(boxProg, "uHi");
      gl.colorMask(false, false, false, false); gl.depthMask(false); gl.bindVertexArray(boxVao);
      for (const { d } of list) {
        if (!d.hidden || d.q) continue;
        const b = d.box, m = 0.5; // a little bigger, for leaves and stalks swaying out of it
        gl.uniform3f(uLo, b[0]! - m, b[1]! - m, b[2]! - m); gl.uniform3f(uHi, b[3]! + m, b[4]! + m, b[5]! + m);
        d.q = d.qq ?? gl.createQuery()!; d.qq = null;
        gl.beginQuery(ANY, d.q); gl.drawArrays(gl.TRIANGLES, 0, 36); gl.endQuery(ANY);
      }
      gl.colorMask(true, true, true, true); gl.depthMask(true); gl.useProgram(main);
    }
    // the sky, behind everything solid: drawn at the far plane with the depth test on, so its clouds are worked out
    // only for the pixels where sky shows (not again under every wall and hill)
    gl.depthMask(false); gl.depthFunc(gl.LEQUAL);
    gl.uniformMatrix4fv(common(skyProg)("uInvVP"), false, invert(vp));
    gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS); gl.depthMask(true); gl.useProgram(main);
    if (dryDraw.count && seaDraw.count) { // keep the sea out of the boats: their insides at the water line go into the depth buffer first
      gl.useProgram(shadow); gl.uniformMatrix4fv(loc(shadow, "uLight"), false, vp);
      gl.colorMask(false, false, false, false); gl.bindVertexArray(dryDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, dryDraw.count, 1);
      gl.colorMask(true, true, true, true); gl.useProgram(main);
    }
    if (game) { gl.colorMask(false, false, false, false); gameLayers(true); gl.colorMask(true, true, true, true); } // the game's boats too
    if (waterDraw.count || seaDraw.count) {
      const W = common(waterProg);
      gl.uniformMatrix4fv(W("uVP"), false, vp); gl.uniformMatrix4fv(W("uLight"), false, lightM); gl.uniform1i(W("uShadow"), 0);
      if (shore) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, shore.tex); gl.uniform1i(W("uShore"), 3); gl.activeTexture(gl.TEXTURE0); }
      gl.uniform4fv(W("uGl"), GL); gl.uniform1i(W("uGlN"), glN); gl.uniform3fv(W("uGlC"), glC);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      for (const d of [seaDraw, waterDraw]) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(main);
    }
    // clear glass, over everything solid and the water
    if (list.some(({ d }) => d.g?.count && !d.hidden)) {
      const Gl = common(glassProg);
      gl.uniformMatrix4fv(Gl("uVP"), false, vp);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      for (const { d } of list) if (d.g?.count && !d.hidden) { gl.bindVertexArray(d.g.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.g.count, 1); }
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(main);
    }
    if (glowN) { // glows: added light, soft round points, over everything solid and the water and glass
      const Gw = common(glowProg);
      gl.uniformMatrix4fv(Gw("uVP"), false, vp); gl.uniform1f(Gw("uPx"), h / (2 * Math.tan((hp ? FOVY : mode === "walk" ? fovy : 0.9) / 2)));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      gl.bindVertexArray(glowVao); gl.drawArrays(gl.POINTS, 0, glowN);
      gl.depthMask(true); gl.disable(gl.BLEND);
      gl.useProgram(main);
    }
    if (trailDraw.count && isP1 && walkV && third) { // the light behind a blade
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(trailDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, trailDraw.count, 1);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (ghostDraw.count && isP1 && walkV) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindVertexArray(ghostDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, ghostDraw.count, 1);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    const gg = game?.ghost;
    if (gg && isP1 && walkV) { // the game's own preview (build mode): see-through, over what it would stand in
      if (gameGhostV !== gg.v) { gameGhostV = gg.v; setMesh(gameGhost, gg.mesh); }
      if (gameGhost.count) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        gl.bindVertexArray(gameGhost.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, gameGhost.count, 1);
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    }
    // the tool in hand, over everything (its own depth, so it never pokes into a wall in front of you)
    if (isP1 && walkV && third) { // (the game still learns whether a rod is in hand: the stand-in eye puts it in the character's hand)
      setMesh(rodDraw, game?.held(avatar.rodEye, avatar.rodDir, 0) ?? new Float32Array(0));
    } else if (isP1 && walkV && !riding) {
      const held = game?.held(eye, player.dir, walkBob);
      setMesh(toolDraw, held ?? toolMesh(game?.stowed?.() && !swing ? "hands" : tool, eye, player.dir, { t: swing && swing.kind === tool ? swing.t : 0, bob: walkBob, draw: drawAmount(), nocked, left: game?.lefty?.(), model: game?.weapon?.(tool)?.model, rgb: PALETTE[color]!.rgb, reach }));
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.bindVertexArray(toolDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, toolDraw.count, 1);
    }
    gl.bindVertexArray(null);
  };

  // ── editing: a press starts a draft on the face under the cross, looking around stretches it, release commits ──
  const regionOf = (d: NonNullable<typeof draft>) => world.region(d.kind, d.hit, thick, d.stretched ? d.aim : null);
  const begin = (kind: "place" | "break", ndc: [number, number] = [0, 0]) => {
    if (mode !== "walk") return;
    const hit = aimHit(ndc);
    draft = hit ? { kind, hit, aim: null, stretched: false, ndc } : null;
  };
  /** a tap or click: the tool acts once where it landed */
  const act = (ndc: [number, number], kind: Tool = tool) => {
    if (mode === "walk" && useThing(ndc)) return;
    if (riding || player.climbing) return;
    if (game?.tap(ndc)) return;
    if (kind === "bow") { shoot(ndc, 0.35); return; }
    if (GAME_TOOLS.has(kind)) return; // (the game's tools act only through the game)
    if (kind === "axe" || kind === "scythe" || kind === "sickle" || kind === "sword") { if (!swing || swing.t > 0.7) swing = { kind, t: 0, ndc, landed: false }; return; }
    if (kind === "break" || kind === "place") { begin(kind, ndc); commit(); }
  };
  /**
   * A tap on a bike gets on it (or off the one you are on). Only when it is the first thing the ray meets within
   * reach. True when it did something. (Doors have their own action button: game/game.ts wayHere.)
   */
  const useThing = (ndc: [number, number]) => {
    const e = aimFrom(), d = rayDir(ndc), REACH = 3.5 + aimExtra();
    const hit = world.raycast(e, d, REACH);
    const wall = hit ? Math.hypot(...[0, 1, 2].map((k) => W0[k]! + (hit.cell[k]! + 0.5) * world.u - e[k]!)) - world.u * 0.9 : REACH;
    let bk: Bike | null = null, bd = REACH;
    for (const b of bikes) { const t = rayBike(b, e, d); if (t < bd) { bd = t; bk = b; } }
    if (bk && bd <= wall + 0.3) { if (riding === bk) getOff(); else if (!riding) getOn(bk); return true; }
    return false;
  };
  const getOn = (b: Bike) => {
    riding = b; lookOff = 0; draft = null; swing = null; drawing = null;
    const [sx, sz] = b.seat; player.x = sx; player.z = sz; player.y = Math.max(player.y, b.y); player.yaw = b.yaw;
    for (let t = 0; t < 8 && player.stuck(); t++) player.y += world.u;
    refresh();
  };
  const getOff = () => {
    const b = riding; if (!b) return;
    riding = null; b.v = 0; b.steer = 0; setMesh(bikeDraws[bikes.indexOf(b)]!, bikeMesh(b)); shadowDirty = true;
    const was = [player.x, player.z], rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    for (const s of [-0.65, 0.65]) { player.x = was[0]! + rx * s; player.z = was[1]! + rz * s; if (!player.stuck()) break; player.x = was[0]!; player.z = was[1]!; }
    refresh();
  };
  /** the bow: how far it is drawn now (0..1, full in 0.9 s, or as the game says) */
  const drawAmount = () => (drawing && nocked ? Math.min(1, (performance.now() - drawing.t0) / (1000 * (game?.bow?.secs?.() ?? 0.9))) : 0);
  /** let the arrow go through a screen point; a quick tap still shoots, weakly */
  const shoot = (ndc: [number, number], least = 0) => {
    const p = Math.max(least, drawAmount()), hunt = game?.bow;
    drawing = null;
    if (!nocked || p < 0.12 || (hunt && !hunt.ready())) return;
    const off = hunt?.sway?.() ?? [0, 0]; let d = rayDir([ndc[0] + off[0], ndc[1] + off[1]]); const e = hunt ? bowEye() : player.eye;
    if (hunt) { d = trueAim(d, e); lastAim = d as [number, number, number]; }
    else if (third) { const c = aimFrom(), far = [0, 1, 2].map((k) => c[k]! + d[k]! * 40 - e[k]!), l = Math.hypot(far[0]!, far[1]!, far[2]!); d = far.map((v) => v / l); }
    const from = hunt && e !== player.eye && e === avatar.bowAt ? [...e] : [e[0]! + d[0]! * 0.4, e[1]! + d[1]! * 0.4 - 0.05, e[2]! + d[2]! * 0.4], speed = 14 + 46 * p;
    arrows.fire(from, d, speed); online.edited({ k: "shot", e: from, d, v: speed });
    nocked = false; reloadAt = performance.now() + 450;
    swing = { kind: "bow", t: 0, ndc, landed: true };
    if (hunt) hunt.loosed(); else navigator.vibrate?.(12);
  };
  /** where an arrow starts: from the bow you see in the character's hand, unless there is a wall between; else from the eye */
  const bowEye = (): readonly number[] => {
    const b = third ? avatar.bowAt : null, e = player.eye; if (!b) return e;
    const d = b.map((v, k) => v - e[k]!), l = Math.hypot(...d); return l > 2.5 || world.raycast(e, d.map((v) => v / (l || 1)), l + 0.1) ? e : b;
  };
  /** the way the last arrow flew: the bow stays on it for a moment */
  let lastAim: [number, number, number] | null = null;
  /** the way the arrow would fly if let go now (null: the bow is not in use) */
  const aimNow = (): [number, number, number] | undefined => {
    if (!game?.bow || tool !== "bow") return undefined;
    if (drawing) return trueAim(rayDir((game.bow.sway?.() ?? [0, 0]) as [number, number]), bowEye()).map((v) => Math.round(v * 1e4) / 1e4) as [number, number, number];
    return swing?.kind === "bow" && lastAim ? lastAim : undefined;
  };
  /**
   * Hunting, a fully drawn arrow comes down where the middle of the view points: at the animal there, or the first solid
   * thing, up to 70 m off. It leaves the bow (not the camera), raised by what it will drop on the way; one let go early falls short.
   */
  const trueAim = (d: number[], e: readonly number[]) => {
    const c = aimFrom(), from = third ? camD : 0, FAR = 70, o = c.map((v, k) => v + d[k]! * from);
    let far = game?.bow?.mark(o, d, FAR) ?? FAR;
    for (let t = 0.5; t < far; t += 0.25) if (world.solid(o[0]! + d[0]! * t, o[1]! + d[1]! * t, o[2]! + d[2]! * t)) { far = t; break; }
    const to = o.map((v, k) => v + d[k]! * far - e[k]!), secs = Math.hypot(to[0]!, to[1]!, to[2]!) / 60;
    to[1] = to[1]! + 0.05 + 4.9 * secs * secs;
    const l = Math.hypot(to[0]!, to[1]!, to[2]!);
    return to.map((v) => v / l);
  };
  /** what a game may do with the bow (scene.ts GameHost.bow) */
  const hostBow = {
    draw: (on: boolean) => { if (!on) { if (drawing) shoot([0, 0]); } else if (!drawing && mode === "walk" && tool === "bow" && (!game?.bow || game.bow.ready())) drawing = { t0: performance.now() }; },
    get drawn() { return drawAmount(); }, arrows,
  };
  /** the swing's blow: the axe notches (and on the third blow fells) the tree it hits, the scythe mows an arc */
  const land = (s: NonNullable<typeof swing>) => {
    const d = s.ray?.d ?? rayDir(s.ndc);
    if (s.kind === "axe") {
      const hit = s.ray ? world.raycast(s.ray.e, d, 3.2) : aimHit(s.ndc, 3.2);
      const r = hit && world.chop(hit, d);
      if (r) { sync(); navigator.vibrate?.(r === "felled" ? 40 : r === "log" ? 25 : 12); online.edited({ k: "chop", e: [...(s.ray?.e ?? aimFrom())], d, r: s.ray ? 3.2 : 3.2 + aimExtra() }); }
    } else if (s.kind === "sword") {
      // the blade's sheet holds the aim and the camera's right: a level cut toward where you tapped
      const rl = Math.hypot(d[0]!, d[2]!) || 1, rx = -d[2]! / rl, rz = d[0]! / rl;
      const n = [-rz * d[1]!, rz * d[0]! - rx * d[2]!, rx * d[1]!], nl = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
      if (world.slash(player.eye, d, n.map((v) => v / nl))) { sync(); navigator.vibrate?.(15); online.edited({ k: "slash", e: player.eye, d, n: n.map((v) => v / nl) }); }
    } else {
      const yaw = Math.atan2(-d[0]!, -d[2]!), reach = s.kind === "sickle" ? 1.05 : 1.6;
      if (world.mow(player.x, player.z, yaw, reach)) { sync(); navigator.vibrate?.(10); online.edited({ k: "mow", x: player.x, z: player.z, yaw, reach }); }
    }
  };
  /** what a friend online did to the world itself (felled a tree, mowed wheat, built or broke blocks): done here too */
  const applyEdit = (op: Edit) => {
    let ok = false;
    if (op.k === "shot") { if (op.e.length === 3 && op.d.length === 3 && [...op.e, ...op.d, op.v].every(Number.isFinite)) arrows.fire(op.e, op.d, Math.min(70, op.v), true); return; }
    if (op.k === "chop") { const hit = world.raycast(op.e, op.d, op.r); ok = !!(hit && world.chop(hit, op.d)); }
    else if (op.k === "slash") ok = world.slash(op.e, op.d, op.n);
    else if (op.k === "mow") ok = world.mow(op.x, op.z, op.yaw, op.reach);
    else if (op.k === "region") { if (op.kind === "break") world.breakRegion(op.r); else world.placeRegion(op.r, op.rgb); ok = true; }
    if (ok) sync();
  };
  const commit = () => {
    if (!draft) return;
    const r = regionOf(draft);
    if (draft.kind === "break") world.breakRegion(r); else world.placeRegion(r, PALETTE[color]!.rgb, player.body);
    online.edited({ k: "region", kind: draft.kind, r: [...r], rgb: [...PALETTE[color]!.rgb] });
    if (draft.kind === tool) swing = { kind: tool, t: 0, ndc: draft.ndc, landed: true };
    draft = null; sync();
  };
  const updateGhost = () => {
    let r: Region | null = null, kind: "place" | "break" = tool === "place" ? "place" : "break";
    if (draft) {
      const a = world.aim(draft.kind, draft.hit, aimFrom(), rayDir(draft.ndc));
      if (a) { draft.aim = a; const base = draft.kind === "place" ? draft.hit.prev : draft.hit.cell; if (a.some((v, k) => v !== base[k])) draft.stretched = true; }
      r = regionOf(draft); kind = draft.kind;
    } else if (mode === "walk" && hover && (tool === "break" || tool === "place")) { // the mouse shows where a click lands
      const hit = aimHit(hover);
      if (hit) r = world.region(tool, hit, thick, null);
    }
    if (!r) { if (ghostDraw.count) setMesh(ghostDraw, new Float32Array(0)); return; }
    const box = world.toMetres(r);
    setMesh(ghostDraw, kind === "place" ? ghostMesh(box, PALETTE[color]!.rgb, draft ? 0.95 : 0.7) : ghostMesh(box, [1, 1, 1], draft ? 0.9 : 0.55));
  };

  // ── UI ──
  const $ = (id: string) => document.getElementById(id)!;
  const bar = $("bar"), help = $("help"), viewBtn = $("view"), toolbar = $("toolbar"), floorBtn = $("floor"), depthOut = $("depth"), farmBtn = $("farm");
  const nightBtn = $("night"), rideBtn = $("ride"), camBtn = $("cam"), gfxBtn = $("gfx");
  // graphics: Auto → High → Medium → Low → Lowest (the ☰ menu adopts this button)
  gfxBtn.textContent = `⚙️ Graphics: ${quality.label()}`;
  gfxBtn.addEventListener("click", (e) => { e.stopPropagation(); quality.cycle(); quality.onChange(); });
  const touchy = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  PALETTE.forEach((p, i) => {
    const b = document.createElement("button"); b.title = p.name; b.textContent = String(i + 1);
    b.style.background = `rgb(${p.rgb.map((v) => Math.round(v * 255)).join(",")})`;
    b.addEventListener("click", (e) => { e.stopPropagation(); color = i; setTool("place"); refresh(); });
    bar.appendChild(b);
  });
  const TOOLS: [Tool, string, string][] = [["break", "⛏", "Break (B)"], ["place", "🧱", "Place (1–7)"], ["axe", "🪓", "Axe (X)"], ["scythe", "🌾", "Scythe (C)"],
    ["sword", "🗡", "Sword (V)"], ["bow", "🏹", "Bow (R)"]];
  const toolBtns = TOOLS.map(([t, icon, name]) => {
    const b = document.createElement("button"); b.innerHTML = `<b>${icon}</b><small>${name.replace(/ \(.*/, "")}</small>`; b.title = name;
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); setTool(t); refresh(); });
    toolbar.appendChild(b); return b;
  });
  /** the engine's own tool keys are a builder's: with a game on, only once its builder tools are opened */
  const builder = () => !document.body.classList.contains("g-on") || document.body.classList.contains("g-dev");
  const setTool = (t: Tool) => { tool = t; draft = null; swing = null; drawing = null; toolBtns.forEach((b, i) => b.classList.toggle("on", TOOLS[i]![0] === t)); };
  const ICON: Record<string, string> = { Stone: "🪨", Wood: "🪵", Wheat: "🌾", Flowers: "🌼", Melons: "🍉", Straw: "🟨", Planks: "🪚", Scrap: "🔩" };
  const invEl = $("inv"), under = $("under");
  /** the gathered counts, with a little bump when something comes in */
  const showInventory = () => {
    invEl.innerHTML = Object.entries(inventory).map(([k, n]) => `<span title="${k}">${ICON[k] ?? "•"} ${Math.round(n)}</span>`).join("");
    invEl.classList.remove("pop"); void invEl.offsetWidth; invEl.classList.add("pop");
  };
  const refresh = () => {
    [...bar.children].forEach((b, i) => b.classList.toggle("on", i === color));
    document.body.classList.toggle("walk", mode === "walk"); document.body.classList.toggle("touchy", touchy && !padUiOn() && !keysOn());
    viewBtn.textContent = mode === "walk" ? "Overview" : "Walk";
    floorBtn.textContent = `Grid ${Math.round(world.u * 100)} cm`;
    if (S.sizes) farmBtn.textContent = `${S.sizes.label} ${Math.round(world.nc * world.CN * world.u)} m`; else farmBtn.style.display = "none";
    depthOut.textContent = `Depth ${thick} (${(thick * world.u * 100).toFixed(0)} cm)`;
    nightBtn.textContent = sky.cycle ? (day > 0.5 ? "🌙 Skip to evening" : "☀️ Skip to morning") : dayGoal > 0.5 ? "🌙 Night" : "☀️ Day";
    camBtn.textContent = third ? "👁 1st person" : "👤 3rd person"; camBtn.style.display = mode === "walk" ? "block" : "none";
    document.body.classList.toggle("third", third && mode === "walk");
    rideBtn.style.display = riding && mode === "walk" ? "block" : "none";
    document.body.classList.toggle("riding", !!riding);
    help.innerHTML = mode !== "walk" ? "Drag to orbit · right-drag to pan · scroll or pinch to zoom"
      : padSays() ?? keysSay() ?? (riding ? (touchy ? "Stick: up to pedal, down to brake, sideways to steer · drag anywhere else: look · tap the bike or Get off" : "W pedal · S brake · A/D steer · drag to look · G or click the bike: get off")
      : tool === "axe" ? (touchy ? "Tap a tree to swing the axe · three blows fell it" : "Click a tree to swing the axe · three blows fell it · drag to look")
      : tool === "sword" ? (touchy ? "Tap to slash: the sword cuts through whatever it meets" : "Click to slash: the sword cuts through whatever it meets · drag to look")
      : tool === "bow" && game?.bow ? `${touchy ? "Hold" : "Hold the button"} to draw the bow, let go to shoot at the ring in the middle · arrows stick in what they hit`
      : tool === "bow" ? (touchy ? "Hold to draw the bow, let go to shoot where your finger is · arrows stick in what they hit" : "Hold the button to draw, let go to shoot at the cursor · arrows stick in what they hit")
      : GAME_TOOLS.has(tool) || tool === "sickle" ? (touchy ? "Stick: move · drag anywhere else: look · tap: use what is in your hand" : "WASD · Space · Shift run · drag to look · click: use what is in your hand")
      : tool === "scythe" ? (touchy ? "Tap to swing the scythe through wheat and flowers in front of you" : "Click to swing the scythe through wheat and flowers in front of you · drag to look")
      : touchy ? "Stick: move · drag anywhere else: look · tap: " + (tool === "break" ? "break" : "place") + " · hold, then look around: stretch"
      : "WASD · Space · Shift run · drag to look · click: " + tool + ", right click: place (hold still, then drag to stretch) · wheel or Q/E: depth · B/X/C/V/R: break/axe/scythe/sword/bow · F: overview");
  };
  setTool("break");
  const setDepth = (n: number) => { thick = Math.max(1, Math.min(Math.round(4 / world.u), n)); refresh(); };
  const setFloor = (ix: number, size = sizeIx) => {
    if (S.stream) return; // (its things are placed for one grid)
    if ((ix === floorIx && size === sizeIx) || ix < 0 || ix >= FLOORS.length) return;
    const was = FLOORS[floorIx]!;
    floorIx = ix; sizeIx = size; hud.textContent = "Rebuilding the world…"; draft = null;
    setTimeout(() => { // let the message paint first
      const pos = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch }, edits = world.edits;
      for (const d of draws.values()) { gl.deleteBuffer(d.vb); gl.deleteVertexArray(d.vao); for (const x of [d.q, d.qq]) if (x) gl.deleteQuery(x); }
      S.sizes?.set(SIZES[sizeIx]!);
      world = new World(FLOORS[ix], undefined, edits); world.edits = edits; setTimeout(warm, 500);
      for (const d of draws.values()) if (d.g) { gl.deleteBuffer(d.g.vb); gl.deleteVertexArray(d.g.vao); }
      draws = new Map(); lodAt = [player.x, player.z]; sync(); uploadAO(); waterDraw = makeDraw(world.waterMesh(), []);
      setMesh(doorDraw, doorsMesh(world.doors));
      player = new Player(world, S.spawn); Object.assign(player, pos);
      for (let t = 0; t < 60 && player.stuck(); t++) player.y += world.u; // edits can land on the player
      thick = Math.max(1, Math.round((thick * was) / world.u)); setDepth(thick); refresh();
      api.world = world; api.player = player;
      for (const a of arrows.list) if (a.stuck) a.cell = world.cell(a.p[0]!, a.p[1]!, a.p[2]!); // the same spot on the new grid
    }, 30);
  };
  viewBtn.addEventListener("click", (e) => { e.stopPropagation(); mode = mode === "walk" ? "orbit" : "walk"; refresh(); });
  const dayNight = () => { if (sky.cycle) sky.skip?.(); else dayGoal = dayGoal > 0.5 ? 0 : 1; refresh(); };
  nightBtn.addEventListener("click", (e) => { e.stopPropagation(); dayNight(); });
  rideBtn.addEventListener("click", (e) => { e.stopPropagation(); getOff(); });
  camBtn.addEventListener("click", (e) => { e.stopPropagation(); third = !third; refresh(); });
  for (const b of [nightBtn, rideBtn, camBtn]) b.addEventListener("pointerdown", (e) => e.stopPropagation());
  floorBtn.addEventListener("click", (e) => { e.stopPropagation(); setFloor((floorIx + 1) % FLOORS.length); });
  farmBtn.addEventListener("click", (e) => { e.stopPropagation(); setFloor(floorIx, (sizeIx + 1) % SIZES.length); });
  $("thinner").addEventListener("click", (e) => { e.stopPropagation(); setDepth(thick - 1); });
  $("thicker").addEventListener("click", (e) => { e.stopPropagation(); setDepth(thick + 1); });

  // keyboard
  const keys = new Set<string>();
  addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyF") { mode = mode === "walk" ? "orbit" : "walk"; refresh(); }
    if (e.code === "KeyB" && builder()) { setTool("break"); refresh(); }
    if (e.code === "KeyX" && builder()) { setTool("axe"); refresh(); }
    if (e.code === "KeyC" && builder()) { setTool("scythe"); refresh(); }
    if (e.code === "KeyV" && builder()) { setTool("sword"); refresh(); }
    if (e.code === "KeyR" && builder()) { setTool("bow"); refresh(); }
    if (e.code === "KeyT") { third = !third; refresh(); }
    if (e.code === "KeyN") dayNight();
    if (e.code === "KeyG" && mode === "walk") { // get on the nearest bike within 2.5 m, or off the one you ride
      if (riding) getOff();
      else { const b = bikes.find((k) => Math.hypot(k.x - player.x, k.z - player.z) < 2.5); if (b) getOn(b); }
    }
    if (e.code === "KeyQ") setDepth(thick - 1);
    if (e.code === "KeyE") setDepth(thick + 1);
    if (e.code === "BracketLeft") setFloor(floorIx - 1);
    if (e.code === "BracketRight") setFloor(floorIx + 1);
    const n = Number(e.key); if (n >= 1 && n <= PALETTE.length) { color = n - 1; refresh(); }
    if (e.code === "Space") e.preventDefault();
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  // pointer: walk mode (mouse with pointer lock, or thumbs), orbit mode (drag, pinch)
  let drag: { x: number; y: number; pan: boolean } | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0, holdTimer = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const stick = touchStick(), look = { id: -1, x: 0, y: 0, moved: 0, t: 0, ndc: [0, 0] as [number, number], place: false };
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    if (mode === "walk") {
      canvas.setPointerCapture(e.pointerId);
      if (!stick.down(e) && look.id < 0) {
        // the press is aimed where it lands on the screen; a right click always places
        Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: e.timeStamp, ndc: ndcOf(e), place: e.pointerType === "mouse" && e.button === 2 });
        clearTimeout(holdTimer); // holding still starts a stretch (break and place); looking around then drags it
        const k = look.place ? "place" : tool;
        // (hunting, a swipe only looks: the draw begins once the finger has rested a moment, and from then on looking aims)
        if (k === "bow" && game?.bow) holdTimer = window.setTimeout(() => { if (look.id >= 0 && look.moved < 12) hostBow.draw(true); }, 160);
        else if (k === "bow") drawing = { t0: performance.now() };
        if (k === "break" || k === "place") holdTimer = window.setTimeout(() => { if (look.id >= 0 && look.moved < 12) { begin(k, look.ndc); navigator.vibrate?.(15); } }, 280);
      }
      return;
    }
    canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { drag = null; pinch = spread(); } else drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
  });
  const lift = (e: PointerEvent) => {
    if (stick.up(e) === "tap") act(ndcOf(e), tool);
    if (e.pointerId === look.id) {
      clearTimeout(holdTimer);
      if (drawing && game?.bow && drawAmount() < 0.2) drawing = null; // (too short to be a shot: a tap)
      if (draft) { if (e.type === "pointerup") commit(); else draft = null; }
      else if (drawing && !look.place) { if (e.type !== "pointerup") drawing = null; else if (game?.bow) shoot([0, 0]); else shoot(ndcOf(e), 0.35); } // the bow lets go where the finger is
      else if (e.type === "pointerup" && look.moved < 12 && e.timeStamp - look.t < 400) act(look.ndc, look.place ? "place" : tool); // a short, still touch is a tap
      look.id = -1;
    }
    touches.delete(e.pointerId); drag = null; pinch = 0;
  };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hover = null; });
  canvas.addEventListener("pointermove", (e) => {
    if (mode === "walk") {
      if (e.pointerType === "mouse") { hover = ndcOf(e); if (keysOn()) game?.hover?.(hover); }
      if (!stick.move(e) && e.pointerId === look.id) {
        const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; look.moved += Math.abs(dx) + Math.abs(dy);
        const k = e.pointerType === "mouse" ? 0.004 : 0.006;
        if (riding) lookOff -= dx * k; else player.yaw -= dx * k;
        player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - dy * k));
      }
      return;
    }
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && pinch) { const d = spread(); cam.dist = Math.max(4, Math.min(maxDist, cam.dist * (pinch / d))); pinch = d; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { const k = cam.dist * 0.0015, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); cam.tx -= (dx * c - dy * s) * k; cam.tz -= (-dx * s - dy * c) * k; }
    else { cam.yaw -= dx * 0.005; cam.pitch = Math.max(0.05, Math.min(1.5, cam.pitch + dy * 0.005)); }
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (mode === "walk") {
      if (draft || e.shiftKey) setDepth(thick + (e.deltaY > 0 ? -1 : 1));
      else { color = (color + (e.deltaY > 0 ? 1 : PALETTE.length - 1)) % PALETTE.length; refresh(); }
      return;
    }
    cam.dist = Math.max(4, Math.min(maxDist, cam.dist * Math.exp(e.deltaY * 0.001)));
  }, { passive: false });
  let jumpHeld = false, jumpTap = false; // (a tap: held for at least one frame, however short)
  $("jump").addEventListener("pointerdown", (e) => { e.stopPropagation(); jumpHeld = jumpTap = true; });
  $("jump").addEventListener("pointerup", () => (jumpHeld = false));
  $("jump").addEventListener("pointerleave", () => (jumpHeld = false));

  // ── the player character and the camera behind it ──
  /** what the character is doing (the game may say otherwise: in a boat, fishing, cooking), posed and placed */
  avatar.ground = (x, y, z) => groundAt(world, player.extra, x, y, z);
  /** how the character stands now, for the others online (farm/online.ts) */
  let lastSt: AvatarState | null = null;
  const moveAvatar = (dt: number, poseOnly = false) => {
    const facing = game?.facing?.() ?? null, aiming = facing ?? (!!swing || !!drawing || (tool === "bow" && drawAmount() > 0)); // (turned to where you aim while a tool is used)
    let st: AvatarState = {
      ...mover.step(player, dt, inp.run, aiming, riding?.yaw),
      bike: riding ? { crank: riding.crank, steer: riding.steer } : undefined,
      tool: { kind: tool, t: swing && swing.kind === tool ? swing.t : 0, draw: drawAmount(), nocked, rgb: PALETTE[color]!.rgb, carry: tool !== "break" && tool !== "place" && tool !== "hands", model: game?.weapon?.(tool)?.model, heavy: swing?.heavy }, aim: aimNow(),
    };
    if (game?.avatar) st = game.avatar(st);
    st = social.step(dt, st);
    lastSt = st;
    if (poseOnly) { player.footfalls = -1; return; } // (seen through your own eyes: only the others online need the pose)
    avatar.update(st, dt); player.footfalls = avatar.falls;
    setMesh(charDraw, avatar.mesh);
    if (avatar.trail.length || trailDraw.count) setMesh(trailDraw, avatar.trail);
    // a soft round shadow on the ground under the feet (not afloat, not in a boat)
    const g = player.grounded || riding ? player.footY : null;
    if (g !== null && !st.frame && st.act !== "swim") {
      const b: number[] = [], n = 14, cx = player.x, cz = player.z, y = g + 0.012;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        for (const [r0, r1, k0, k1] of [[0, 0.24, 0.42, 0.3], [0.24, 0.42, 0.3, 0]] as const) {
          const P = (r: number, a: number, k: number) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, 0, 0, 0, 40 + k];
          b.push(...P(r0, a0, k0), ...P(r1, a0, k1), ...P(r1, a1, k1), ...P(r0, a0, k0), ...P(r1, a1, k1), ...P(r0, a1, k0));
        }
      }
      setMesh(blobDraw, new Float32Array(b));
    } else if (blobDraw.count) setMesh(blobDraw, new Float32Array(0));
    // the camera: back along the look from over the head, pulled in before a wall, kept out of the ground and the sea.
    // Five rays (the middle one and four round it, 25 cm out at the camera) so that in a room or a stairwell it
    // stops short of the walls beside it and the ceiling above it too, not only the wall behind; it may come right
    // up to the head (the character is then not drawn, see `me`), never into a wall.
    const t = player.eye, d = player.dir, far = camZoom * (st.cam ? st.cam.far : st.act === "row" || st.act === "helm" || (st.act === "fish" && st.frame) ? 4.8 : riding ? 4 : 3.6);
    fovy = FOVY * (1 - (st.cam?.zoom ?? 0));
    // (over the shoulder: no further to the side than leaves the character in a narrow view)
    const up = (st.cam ? st.cam.up : 0.45) * camZoom, side = Math.min(st.cam?.side ?? 0, Math.max(0.3, far * Math.tan(fovy / 2) * (p1View.w / Math.max(1, p1View.h)) * 0.72)) * (st.cam?.side ? 1 : 0);
    const back = [-d[0]! * far + Math.cos(player.yaw) * side, -d[1]! * far + up, -d[2]! * far - Math.sin(player.yaw) * side], bl = Math.hypot(back[0]!, back[1]!, back[2]!), bd = back.map((x) => x / bl);
    const sl = Math.hypot(bd[0]!, bd[2]!) || 1, sx = [-bd[2]! / sl, 0, bd[0]! / sl], sy = [sx[1]! * bd[2]! - sx[2]! * bd[1]!, sx[2]! * bd[0]! - sx[0]! * bd[2]!, sx[0]! * bd[1]! - sx[1]! * bd[0]!];
    let want = bl;
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const e = [0, 1, 2].map((k) => bd[k]! * bl + (sx[k]! * a + sy[k]! * b) * 0.25), el = Math.hypot(e[0]!, e[1]!, e[2]!), ed = e.map((v) => v / el);
      const hit = world.raycast(t, ed, el, player.brush), own = game?.rayHit?.(t, ed, el) ?? null;
      if (hit) want = Math.min(want, (hit.t! / el) * bl - 0.15); // (as far along the middle ray as this one got)
      if (own !== null) want = Math.min(want, (own / el) * bl - 0.15);
    }
    if (player.brush) want = Math.min(want, 2.2); // (among leaves: close behind, or they hide you)
    want = Math.max(0.1, want);
    const cd = Math.hypot(...[0, 1, 2].map((k) => camEye[k]! - t[k]!));
    const dist = want < cd ? want : cd + (want - cd) * Math.min(1, dt * 4); // pull in at once, ease back out
    camEye = [t[0]! + bd[0]! * dist, t[1]! + bd[1]! * dist, t[2]! + bd[2]! * dist];
    camD = dist;
    const floor = S.heightAt ? S.heightAt(camEye[0]!, camEye[2]!) + 0.25 : -Infinity;
    if (camEye[1]! < floor) camEye[1] = floor;
    if (S.sea && t[1]! > S.waterY && camEye[1]! < S.waterY + 0.2) camEye[1] = S.waterY + 0.2;
    const j = game?.jolt?.() ?? 0; if (j > 0) { const q = performance.now() / 1000; camEye[0]! += Math.sin(q * 71) * 0.035 * j; camEye[1]! += Math.sin(q * 93) * 0.045 * j; }
  };

  // ── loop ──
  let frames = 0, last = performance.now(), fps = 0, prev = performance.now();
  /** the loading screen goes once the world's first frame after a build is drawn */
  let building = true;
  const loop = () => {
    if (building) { building = false; loaded(); quality.quiet(4000); }
    const t = performance.now(), dt = Math.min(0.05, (t - prev) / 1000); prev = t;
    // controllers: menus, players joining, player 1's stick and look, everyone else's walk (farm/coop.ts)
    const pad = coop.frame(dt), kb = keyFrame();
    pad.fwd += kb.fwd; pad.right += kb.right; pad.jump ||= kb.jump; pad.run ||= kb.run; pad.yaw += kb.yaw; pad.pitch += kb.pitch;
    online.frame(dt); // (friends on other devices: their characters, the clock, the purse)
    if (coop.split && !third) { third = true; refresh(); } // (split, everyone sees their own character)
    for (const [o, e] of helperDraws) if (!coop.helpers.includes(o)) { gl.deleteBuffer(e.d.vb); gl.deleteVertexArray(e.d.vao); helperDraws.delete(o); }
    for (const [o, e] of remoteDraws) if (online.remotes.get(o.seat) !== o) { gl.deleteBuffer(e.d.vb); gl.deleteVertexArray(e.d.vao); remoteDraws.delete(o); }
    if (mode === "walk") {
      inp.fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - stick.dy;
      inp.right = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + stick.dx;
      inp.jump = keys.has("Space") || jumpHeld || jumpTap; jumpTap = false; inp.run = keys.has("ShiftLeft") || keys.has("ShiftRight") || Math.hypot(stick.dx, stick.dy) > 0.95;
      inp.fwd = Math.max(-1, Math.min(1, inp.fwd + pad.fwd)); inp.right = Math.max(-1, Math.min(1, inp.right + pad.right));
      inp.jump ||= pad.jump; inp.run ||= pad.run;
      if (pad.yaw) { if (riding) lookOff += pad.yaw; else player.yaw += pad.yaw; }
      if (pad.pitch) player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch + pad.pitch));
      if (riding) {
        const b = riding;
        b.control(dt, inp.fwd, inp.right);
        const [fx, fz] = b.fwd;
        player.update(dt, { ...inp, jump: false }, [fx * b.v, fz * b.v]);
        b.follow(player.x, player.y, player.z, dt);
        if (look.id < 0 && Math.abs(b.v) > 1) lookOff *= Math.exp(-dt * 1.5); // the view settles back ahead
        player.yaw = b.yaw + lookOff;
        setMesh(bikeDraws[bikes.indexOf(b)]!, bikeMesh(b));
        game?.update(dt, inp); // (cooking and growing go on while you ride)
      } else if (!game?.update(dt, inp)) player.update(dt, inp);
      const moving = !riding && Math.hypot(inp.fwd, inp.right) > 0.1 && player.grounded;
      walkBob = moving ? Math.sin(t / 1000 * (inp.run ? 13 : 9)) * 0.012 : walkBob * 0.9;
      // the tool's next targets get ready between swings (a frame in ten, nothing while a swing is on)
      if ((tool === "axe" || tool === "scythe" || tool === "sickle") && !swing && ++warmTick % 10 === 0) world.warmNear(player.x, player.z, tool === "axe" ? "tree" : "crop");
      if (!nocked && performance.now() >= reloadAt) { nocked = true; if (drawing) drawing.t0 = performance.now(); }
      if (drawing && game?.bow && !game.bow.ready()) drawing = null;
      if (hitch > 0) hitch -= dt;
      else if (swing && !swing.held) {
        swing.t += dt / (game?.weapon?.(swing.kind)?.secs ?? swingSecs(swing.kind, third));
        if (!swing.landed && swing.t >= IMPACT) { swing.landed = true; land(swing); }
        if (swing.t >= 1) swing = null;
      }
      updateGhost();
      if (third) moveAvatar(dt);
      else if (online.active || social.mine.id) moveAvatar(dt, true);
    }
    else game?.update(dt, inp);
    online.pose(dt); // (where they stand, or sit on what the game has just moved)
    streamStep();
    // the cells of the smooth things round the player (to walk into and aim at) are made ahead, ~3 ms a frame
    if (mode === "walk") world.warmCells(player.x, player.z, S.stream ? 16 : 12, 3);
    // doors that are swinging; night falling or day breaking
    if (world.stepDoors(dt, (d) => [player, ...coop.others()].some((p) => world.inDoorway(d, p.x, p.y, p.z)))) { setMesh(doorDraw, doorsMesh(world.doors)); doorsMoving = true; }
    else if (doorsMoving) { doorsMoving = false; shadowDirty = true; }
    if (day !== dayGoal) day = dayGoal > day ? Math.min(dayGoal, day + dt / 1.5) : Math.max(dayGoal, day - dt / 1.5);
    rain.draw(dt, sky, mode === "walk" ? player.yaw : cam.yaw);
    // water: a few cellular steps a frame while anything runs; its mesh at most ~12 times a second
    world.water.update(dt);
    if (world.water.changed && t - waterMeshT > 80) { waterMeshT = t; setMesh(waterDraw, world.waterMesh()); }
    if (world.debris.bits.length) { world.debris.step(dt); setMesh(debrisDraw, world.debris.mesh().floats); }
    else if (debrisDraw.count) setMesh(debrisDraw, new Float32Array(0));
    if (arrows.list.length) { arrows.step(world, dt, game?.bow?.struck, game?.bow?.mark); if (arrows.dirty) setMesh(arrowDraw, arrows.mesh()); }
    // trees going over, and those that lie felled (timber.ts): their shadow follows a few times a second
    world.bodies = bodies; world.timber.step(dt);
    if (world.timber.changed) { const f = world.timber.mesh(); setMesh(timberDraw, YEAR?.mark(f) ?? f); if (world.timber.list.some((d) => !d.still)) lodMoved = true; else shadowDirty = true; }
    // cut pieces lying near you fly to you and are counted; the free hand reaches to catch them
    const got = world.gather(player.x, player.y, player.z, dt);
    reach = Math.max(0, reach - dt * 2.5);
    if (Object.keys(got).length) { for (const [k, n] of Object.entries(got)) inventory[k] = (inventory[k] ?? 0) + n; reach = Math.max(reach, 0.6); showInventory(); game?.gathered?.(got); }
    if (world.flying.bits.length) {
      world.flying.step(dt);
      const f = world.flying.mesh(); for (let i = 6; i < f.length; i += 7) f[i] = f[i]! % 1000 >= 60 ? 61 : 41; // (a leaf keeps its mark, for the seasons)
      setMesh(flyDraw, YEAR?.mark(f) ?? f);
    } else if (flyDraw.count) setMesh(flyDraw, new Float32Array(0));
    render(); frames++;
    if (p1VP) { // name tags over friends online, and what everyone says and shows, where they are in player 1's view
      const m = p1VP, V = p1View;
      const at = (q: number[]): [number, number] | null => {
        const x = m[0]! * q[0]! + m[4]! * q[1]! + m[8]! * q[2]! + m[12]!, y = m[1]! * q[0]! + m[5]! * q[1]! + m[9]! * q[2]! + m[13]!, w = m[3]! * q[0]! + m[7]! * q[1]! + m[11]! * q[2]! + m[15]!;
        if (w < 0.1) return null;
        return [V.x + (x / w * 0.5 + 0.5) * V.w, V.y + (0.5 - y / w * 0.5) * V.h];
      };
      online.tags(at);
      social.frame(dt, (seat) => {
        if (seat !== online.seat) { const h = online.headOf(seat), p = h && at(h); return p && [p[0], p[1] - 26]; } // (over the name tag)
        if (mode !== "walk") return null;
        if (!third || camD < 0.55) return [V.x + V.w / 2, V.y + V.h * 0.72]; // (through your own eyes: low in the view)
        const f = lastSt?.frame; return at(f ? [f.t[0], f.t[1] + seatedHead(lastSt!), f.t[2]] : [player.x, player.footY + (social.mine.id === "sit" ? 1.35 : 2.05), player.z]);
      });
    }
    const underOn = S.sea && mode === "walk" && (third ? camEye : player.eye)[1]! < S.waterY ? "block" : "none";
    if (under.style.display !== underOn) under.style.display = underOn;
    // Auto quality learns how long this frame's own work took (the rest is the GPU, or the browser)
    quality.frame(t, performance.now() - t);
    requestAnimationFrame(loop);
    if (t - last <= 500) return; // (the stats line twice a second, and only while it shows)
    fps = (frames * 1000) / (t - last); frames = 0; last = t;
    if (!hud.getClientRects().length) return; // (hidden: a game shows it only in builder mode)
    const s = world.stats();
    let coarse = 0, far = 0, drawn = 0;
    for (const d of draws.values()) { drawn += d.count / 3; if (d.lv) { coarse++; far = Math.max(far, d.lv); } }
    hud.textContent = `${s.chunks} chunks · ${Math.round(drawn).toLocaleString()} tris drawn of ${Math.round(s.tris).toLocaleString()} full (${Math.round(visible).toLocaleString()} in view${hiddenCount ? `, ${hiddenCount} chunks hidden` : ""}${culledFar ? `, ${culledFar} past the view` : ""}) · ` +
      (lodOn ? `${coarse} chunks coarser, up to ${(cellOf(world.u, far) * 100).toFixed(0)} cm · ` : "detail rings off · ") + `${S.label} ${(world.CN * world.u * world.nc).toFixed(0)} m · grid ${s.floorCm} cm · built in ${(s.buildMs / 1000).toFixed(1)} s${fps ? ` · ${fps.toFixed(0)} fps` : ""}` +
      ` · ${quality.label()} ${quality.tier.taps} taps ×${quality.dpr(devicePixelRatio).toFixed(2)} px · JS ${quality.busy.toFixed(1)} ms`;
  };

  /** playing together at this screen: split screen and controllers (farm/coop.ts) */
  const coop = new Coop({
    world: () => world, player: () => player, game: () => game, scene: () => S, place: () => S.name,
    p1: (b, down, id) => {
      if (b === "way") { if (down && mode === "walk" && !game?.way?.()) act([0, 0]); return; }
      if (b === "use") { if (down && mode === "walk") act([0, 0]); return; }
      if (b === "menu") { if (down) document.getElementById("g-menu")?.click(); return; }
      if (b === "emote") { if (down && mode === "walk" && id) social.emote(id); return; }
      if (b === "cam") { if (down) { third = !third; refresh(); } return; }
      game?.pad?.(b, down);
    },
  });
  /** friends on other devices and networks (farm/online.ts): one household in the host's world */
  const online = new Online({
    game: () => game, player: () => player, world: () => world, place: () => S.name, state: () => (mode === "walk" ? lastSt : null),
    travel: (next, at) => travel(next, at), edit: (op) => applyEdit(op),
    said: (seat, name, text) => social.said(seat, name, text), emoted: (seat, id) => social.pop(seat, emoteOf(id)!), news: (text) => social.note(text),
  });
  /** the emotes tray, and the chat while friends are visiting (farm/social.ts) */
  const social = new Social({
    friends: () => online.friends, send: (text) => online.tell(text), seat: () => online.seat, touchy,
    far: (seat) => { const h = online.headOf(seat); return h ? Math.hypot(h[0]! - player.x, h[2]! - player.z) : Infinity; },
    face: () => { if (mover.speed < 0.3) mover.face = player.yaw; },
  });
  startPadUi(() => refresh());
  startKeys({
    canvas, touch: touchy, walking: () => mode === "walk", changed: () => refresh(), pick: (n) => game?.pick?.(n),
    ask: (b, down) => {
      if (b === "use") { if (mode === "walk" && !game?.grab?.(down) && down) act([0, 0]); return; } // (a blow, a draw or a throw is held; else it is a tap in the middle)
      if (b === "emotes") { if (down) social.showTray(!social.trayOpen); return; }
      if (b === "chat") { if (down && online.active) social.showChat(true); return; }
      if (b === "way") { if (down && mode === "walk") game?.way?.(); return; }
      if (b === "menu") { if (down) document.getElementById("g-menu")?.click(); return; }
      if (b === "cam") { if (down) { third = !third; refresh(); } return; }
      if (mode === "walk") game?.pad?.(b, down);
    },
  });
  refresh();
  render();
  const api = { world, player, act, coop, online, social, setTool: (t: Tool) => { setTool(t); refresh(); }, get swing() { return swing; },
    /** hold the tool at a point of its swing (for screenshots) */
    pose: (t: number) => { swing = { kind: tool, t, ndc: [0, 0], landed: true, held: true }; render(); },
    arrows, inventory, shoot, draw: (on: boolean) => { drawing = on ? { t0: performance.now() } : null; }, get visible() { return visible; }, get hidden() { return hiddenCount; }, begin, commit, updateGhost, setFloor, setDepth, sync, get draft() { return draft; },
    /** break a region of cells straight away (for tests) */
    breakRegion: (r: Region) => { world.breakRegion(r); sync(); },
    /** cut smooth things in a box in metres, leaving the ground alone (tools such as an axe or a scythe) */
    cut: (box: number[]) => { world.cut(box); sync(); },
    setMode: (m: "walk" | "orbit") => { mode = m; refresh(); },
    /** first (false) or third person (true) */
    setThird: (on: boolean) => { third = on; refresh(); }, zoom: (k: number) => { camZoom = k; }, get third() { return third; }, avatar, moveAvatar,
    /** night (0) or day (1), straight away (for tests and screenshots) */
    setDay: (v: number) => { day = dayGoal = v; refresh(); render(); },
    /** get on bike i, or off */
    ride: (i: number) => { if (i < 0) getOff(); else getOn(bikes[i]!); },
    get bikes() { return bikes; }, useThing, cam, get day() { return day; },
    /** open or shut door i (and let it swing for t seconds) */
    door: (i: number, t = 1) => { world.toggleDoor(world.doors[i]!); for (let k = 0; k < t * 60; k++) world.stepDoors(1 / 60); setMesh(doorDraw, doorsMesh(world.doors)); shadowDirty = true; render(); },
    /** run the water for `n` steps and show it (for tests) */
    water: (n: number) => { for (let k = 0; k < n && world.water.active.size; k++) world.water.step(); setMesh(waterDraw, world.waterMesh()); render(); return world.water.active.size; },
    step: (s: number, i: Partial<typeof inp>) => { for (let k = 0; k < s * 60; k++) player.update(1 / 60, { ...inp, fwd: 0, right: 0, jump: false, run: false, ...i }); updateGhost(); render(); } };
  /**
   * Sail to another scene (an island of a chain): the world, the sea, the bikes and the game are made afresh for
   * it and the player is put at `at` (the next scene's own coordinates). The game saves what must last before.
   */
  const travel = (next: Scene, at: { x: number; y: number; z: number; yaw: number }, how: TravelHow = "sea") => {
    hud.textContent = how === "foot" ? `On to ${next.label}…` : setting.words(`Making landfall at ${next.label}…`); draft = null; swing = null;
    const mount = how === "foot" && riding ? { x: at.x, y: at.y, z: at.z, yaw: at.yaw } : null; // (the bike under you comes along)
    if (riding) getOff();
    aheadLeft = true;
    loading(how === "foot" ? walkingTo(next.label) : setting.words(rowingTo(next.label)), () => { // (the rowing screen paints first: the build holds the page)
      for (const d of draws.values()) free(d);
      game?.dispose?.(); (window as unknown as { __game?: unknown }).__game = null;
      // (let the last island go before the next is built: a phone has no room for two of them at once)
      draws = new Map(); game = null; world = null as unknown as World; player = null as unknown as Player; api.world = world; api.player = player;
      S = next; useScene(S);
      floorIx = Math.max(0, FLOORS.indexOf(S.floor ?? FLOORS[0]!));
      world = new World(FLOORS[floorIx]); setTimeout(warm, 500);
      lodAt = [at.x, at.z]; sync(); uploadAO(); waterDraw = makeDraw(world.waterMesh(), []);
      setMesh(doorDraw, doorsMesh(world.doors)); seaMeshes(); dryMesh();
      for (const d of bikeDraws) { gl.deleteBuffer(d.vb); gl.deleteVertexArray(d.vao); }
      bikes = [...(S.bikes ?? []), ...(mount ? [mount] : [])].map((b) => new Bike(b)); bikeDraws = bikes.map((b) => makeDraw(bikeMesh(b), []));
      player = new Player(world, { ...S.spawn, ...at }); player.yaw = at.yaw; mover.reset(player);
      coop.rebuild(world); // (everyone playing at this screen comes along)
      Object.assign(cam, { tx: S.orbit.tx, tz: S.orbit.tz, dist: S.orbit.dist });
      api.world = world; api.player = player; arrows.list.length = 0; shadowDirty = true;
      gameV.length = 0; gameBox.length = 0; startGame();
      if (mount) getOn(bikes[bikes.length - 1]!);
      refresh();
      building = true; // (the next frame drawn is the new island's: the rowing screen fades then)
      quality.quiet(6000);
    });
  };
  const startGame = () => {
    game = S.game ? S.game({
      get world() { return world; }, get player() { return player; }, get touchy() { return touchy && !keysOn(); }, inventory, icons: ICON, showInventory, rayDir, aimFrom, mode: () => mode, riding: () => !!riding, travel,
      together: coop.allowed ? () => coop.open() : undefined, others: () => coop.others(), online: () => online.show(), emotes: () => social.showTray(),
      setTool: (k: Tool) => { if (k !== tool) { setTool(k); refresh(); } },
      clearPlants: (box: number[]) => { if (world.cut(box, "crop")) sync(); },
      nibble: (x: number, z: number) => { const ate = world.nibble(x, z); if (ate) sync(); return ate; },
      reshape: (box) => {
        world.reshape(box); sync();
        for (const p of [player, ...coop.others()]) for (let t = 0; t < 120 && p.stuck(); t++) p.y += world.u; // (raised ground lifts whoever stands on it)
      },
      regrow: (now: number, after: number, away: number) => { if (world.regrow(now, after, away, [player, ...coop.others()])) sync(); },
      chop: (e, d) => { if (!swing || swing.t > 0.7) swing = { kind: "axe", t: 0, ndc: [0, 0], landed: false, ray: { e, d } }; },
      mow: (kind, d) => { if (!swing || swing.t > 0.7) swing = { kind, t: 0, ndc: [0, 0], landed: false, ray: { e: [...player.eye], d } }; },
      bow: hostBow,
      swing: (heavy) => { if (!swing || swing.t > 0.6 || swing.held) swing = { kind: tool, t: swing?.held ? swing.t : 0, ndc: [0, 0], landed: true, heavy }; },
      drawBack: (k) => { if (k === null) { if (swing?.held) swing = null; } else swing = { kind: tool, t: 0.02 + 0.2 * k, ndc: [0, 0], landed: true, held: true, heavy: true }; },
      hitch: (secs) => { hitch = secs; },
    }) : null;
    Object.assign(window, { __game: game });
    online.gameChanged();
  };
  startGame();
  Object.assign(window, { __farm: api, __sky: sky, __ready: true });
  const warm = () => { if (!S.stream && world.warm()) setTimeout(warm, 50); }; // big smooth things, ready before their first hit
  setTimeout(warm, 500);
  requestAnimationFrame(loop);
}

