/** The shaders: lit, shadowed low-poly surfaces, water, little sprites, marks on the ground, and the final soft-focus pass. */

const COMMON = `
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSky;
uniform vec3 uBounce;
uniform highp sampler2DShadow uShadow;
uniform mat4 uLVP;
uniform sampler2D uFog;
uniform vec2 uMap;
uniform vec3 uEye;
uniform float uTime;
uniform float uShadowOn;
/** how much each season shows (spring, summer, autumn, winter), snow on the ground, haze, lightning */
uniform vec4 uSeason;
uniform float uSnow;
uniform float uHaze;
uniform float uFlash;
/** lamplight after dark: where each lamp is (xyz) and how far it reaches (w), how many, how bright */
uniform vec4 uLamp[24];
uniform float uLampN;
uniform float uLampK;

float cellHash(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }

/**
 * The season's colours: greens freshen in spring, warm in summer, turn gold and rust in autumn
 * (leafy: 1 for leaves, 0 for grass, below 0 for colours that keep, like a team's) and fade in
 * winter; snow settles on what faces up.
 */
vec3 seasonal(vec3 c, vec3 n, vec3 w, float leafy) {
  float green = leafy < 0.0 ? 0.0 : smoothstep(0.015, 0.1, c.g - max(c.r, c.b));
  if (green > 0.0) {
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    vec3 spring = c * vec3(0.93, 1.05, 0.92);
    vec3 summer = c * vec3(1.03, 1.0, 0.9);
    // each tree its own autumn colour, from gold to rust; the grass a soft olive gold
    float v = cellHash(w.xz * 0.8 + vec2(0.37, 0.71));
    vec3 leaves = mix(vec3(1.6, 1.12, 0.3), vec3(1.75, 0.62, 0.26), v) * l;
    // dark evergreens (pines, cypresses) keep their needles
    float ever = 1.0 - smoothstep(0.43, 0.5, l);
    vec3 fall = leafy > 0.5 ? mix(leaves, c * vec3(0.97, 0.95, 0.86), ever) : mix(c, vec3(l) * vec3(1.3, 1.08, 0.62), 0.55);
    vec3 winter = mix(vec3(l), c, 0.4) * vec3(0.88, 0.94, 1.0);
    vec3 s = spring * uSeason.x + summer * uSeason.y + fall * uSeason.z + winter * uSeason.w;
    c = mix(c, s, green);
  }
  float up = smoothstep(0.5, 0.88, n.y);
  float patchy = clamp(uSnow * 1.6 - cellHash(w.xz * 2.3) * 0.6, 0.0, 1.0);
  return mix(c, vec3(0.93, 0.96, 1.0), up * patchy * 0.92);
}

float shadowAt(vec3 w) {
  if (uShadowOn < 0.5) return 1.0;
  vec4 l = uLVP * vec4(w, 1.0);
  vec3 c = l.xyz / l.w * 0.5 + 0.5;
  if (c.x <= 0.001 || c.x >= 0.999 || c.y <= 0.001 || c.y >= 0.999 || c.z >= 1.0) return 1.0;
  vec2 t = 1.0 / vec2(textureSize(uShadow, 0));
  float s = 0.0;
  s += texture(uShadow, vec3(c.xy + vec2(-0.7, -0.7) * t, c.z));
  s += texture(uShadow, vec3(c.xy + vec2(0.7, -0.7) * t, c.z));
  s += texture(uShadow, vec3(c.xy + vec2(-0.7, 0.7) * t, c.z));
  s += texture(uShadow, vec3(c.xy + vec2(0.7, 0.7) * t, c.z));
  return s * 0.25;
}

vec3 faceNormal(vec3 w) {
  vec3 n = normalize(cross(dFdx(w), dFdy(w)));
  if (dot(n, uEye - w) < 0.0) n = -n;
  return n;
}

/** warm light thrown by windows, doorways and ships' lanterns */
vec3 lamps(vec3 n, vec3 w) {
  if (uLampK <= 0.0) return vec3(0.0);
  float sum = 0.0;
  for (int i = 0; i < 24; i++) {
    if (float(i) >= uLampN) break;
    vec3 d = uLamp[i].xyz - w;
    float dist = length(d);
    float f = max(0.0, 1.0 - dist / uLamp[i].w);
    sum += f * f * (0.4 + 0.6 * max(0.0, dot(n, d / max(dist, 0.001))));
  }
  return min(sum, 1.6) * vec3(1.0, 0.64, 0.3) * uLampK;
}

vec3 lit(vec3 base, vec3 n, vec3 w) {
  float d = dot(n, uSun);
  float sh = d > 0.0 ? shadowAt(w + n * 0.04) : 0.0;
  vec3 amb = mix(uBounce, uSky, n.y * 0.5 + 0.5);
  // a little light wrapping round the shaded side keeps it soft
  float wrap = max(d, 0.0) * sh + max(-d, 0.0) * 0.06;
  return base * (amb + uSunCol * wrap + lamps(n, w));
}

/** a warm, gently rich finish */
vec3 grade(vec3 c) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.04);
  c *= vec3(1.02, 1.0, 0.97);
  // mist, and the flash of lightning
  c = mix(c, vec3(0.72, 0.76, 0.8), uHaze);
  return c + uFlash * vec3(0.55, 0.58, 0.68);
}

float fogAt(vec2 xz) {
  // several soft looks at the map of what is seen, so its edges are round, not tiled
  vec2 t = 1.0 / uMap;
  vec2 uv = xz * t;
  float v = texture(uFog, uv).r * 0.28;
  v += texture(uFog, uv + vec2(0.75, 0.3) * t).r * 0.18;
  v += texture(uFog, uv + vec2(-0.3, 0.75) * t).r * 0.18;
  v += texture(uFog, uv + vec2(-0.75, -0.3) * t).r * 0.18;
  v += texture(uFog, uv + vec2(0.3, -0.75) * t).r * 0.18;
  return v;
}

vec3 fogOfWar(vec3 c, vec3 w) {
  float v = fogAt(w.xz);
  v = v > 0.5 ? 0.5 + smoothstep(0.55, 0.95, v) * 0.5 : smoothstep(0.08, 0.5, v) * 0.5;
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  vec3 seen = mix(vec3(g), c, 0.45) * vec3(0.52, 0.56, 0.66);
  float cloud = sin(w.x * 0.37 + sin(w.z * 0.29) * 2.0) * sin(w.z * 0.31 - uTime * 0.05) * 0.5 + 0.5;
  vec3 dark = mix(vec3(0.2, 0.24, 0.3), vec3(0.27, 0.31, 0.37), cloud);
  return v > 0.5 ? mix(seen, c, (v - 0.5) * 2.0) : mix(dark, seen, v * 2.0);
}
`;

export const MODEL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
layout(location=2) in float aPart;
layout(location=3) in vec4 iPos;
layout(location=4) in vec4 iMisc;
layout(location=5) in vec4 iAnim;
uniform mat4 uVP;
uniform vec4 uPivot;
uniform vec3 uTeam[22];
uniform float uTime;
out vec3 vW;
out vec4 vCol;
out float vLocalY;
out float vClip;
out float vFlash;
out float vKeep;
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
void main() {
  vec3 p = aPos;
  if (aPart > 0.5 && aPart < 2.5) {
    float a = (aPart < 1.5 ? 1.0 : -1.0) * sin(iAnim.x) * iAnim.y;
    vec3 pv = vec3(0.0, uPivot.x, uPivot.z);
    p = rotX(p - pv, a) + pv;
  } else if (aPart > 2.5 && aPart < 3.5) {
    float a = -abs(sin(iAnim.z)) * iAnim.w;
    vec3 pv = vec3(0.0, uPivot.y, 0.0);
    p = rotX(p - pv, a) + pv;
  } else if (aPart > 3.5) {
    // cloth that sways: sails and banners
    p.x += sin(uTime * 2.6 + iPos.x * 3.0 + p.y * 4.0) * 0.025 * (aPart - 3.5) * 2.0;
  }
  vLocalY = p.y;
  p *= iMisc.x;
  float c = cos(iPos.w), s = sin(iPos.w);
  vec3 w = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPos.xyz;
  vW = w;
  int t = int(iMisc.y + 0.5);
  vec3 col = aCol.rgb;
  if (aCol.a < 0.4) col *= uTeam[t * 2];
  else if (aCol.a < 0.7) col *= uTeam[t * 2 + 1];
  vCol = vec4(col, aCol.a > 0.8 && aCol.a < 0.9 ? 1.0 : 0.0);
  vKeep = aCol.a < 0.7 ? 1.0 : 0.0;
  vClip = iMisc.w;
  vFlash = iMisc.z;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const MODEL_FS = `#version 300 es
precision highp float;
${COMMON}
in vec3 vW;
in vec4 vCol;
in float vLocalY;
in float vClip;
in float vFlash;
in float vKeep;
out vec4 o;
void main() {
  if (vLocalY > vClip) discard;
  vec3 n = faceNormal(vW);
  vec3 c = vCol.a > 0.5 ? vCol.rgb * 1.25 : lit(seasonal(vCol.rgb, n, vW, vKeep > 0.5 ? -1.0 : 1.0), n, vW);
  c = mix(c, vec3(1.0, 0.96, 0.9), vFlash);
  o = vec4(grade(fogOfWar(c, vW)), 1.0);
}`;

export const DEPTH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=2) in float aPart;
layout(location=3) in vec4 iPos;
layout(location=4) in vec4 iMisc;
layout(location=5) in vec4 iAnim;
uniform mat4 uVP;
uniform vec4 uPivot;
out float vLocalY;
out float vClip;
vec3 rotX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
void main() {
  vec3 p = aPos;
  if (aPart > 0.5 && aPart < 2.5) {
    float a = (aPart < 1.5 ? 1.0 : -1.0) * sin(iAnim.x) * iAnim.y;
    vec3 pv = vec3(0.0, uPivot.x, uPivot.z);
    p = rotX(p - pv, a) + pv;
  }
  vLocalY = p.y;
  vClip = iMisc.w;
  p *= iMisc.x;
  float c = cos(iPos.w), s = sin(iPos.w);
  vec3 w = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPos.xyz;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const DEPTH_FS = `#version 300 es
precision highp float;
in float vLocalY;
in float vClip;
out vec4 o;
void main() {
  if (vLocalY > vClip) discard;
  o = vec4(1.0);
}`;

export const GROUND_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aCol;
uniform mat4 uVP;
out vec3 vW;
out vec3 vCol;
void main() {
  vW = aPos;
  vCol = aCol;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

export const GROUND_FS = `#version 300 es
precision highp float;
${COMMON}
in vec3 vW;
in vec3 vCol;
out vec4 o;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = faceNormal(vW);
  // soft mottling, so the flat colours read as painted grass and earth
  vec2 q = vW.xz * 2.2;
  vec2 i = floor(q);
  vec2 f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  float nz = mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
  float s = nz * 0.07 - 0.035;
  vec3 c = seasonal(vCol * (1.0 + s), n, vW, 0.0);
  o = vec4(grade(fogOfWar(lit(c, n, vW), vW)), 1.0);
}`;

export const DECOR_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
layout(location=3) in vec4 iPos;
layout(location=4) in vec4 iCol;
uniform mat4 uVP;
uniform sampler2D uOcc;
uniform vec2 uMapD;
uniform float uTimeD;
uniform float uSnowD;
out vec3 vW;
out vec3 vCol;
void main() {
  float taken = texture(uOcc, iPos.xz / uMapD).r;
  vec3 p = aPos * iCol.x * (taken > 0.5 ? 0.0 : 1.0);
  // deep snow covers the grass and flowers
  p.y *= 1.0 - uSnowD * 0.75;
  // grass and reeds lean in the wind, more at the top
  p.x += sin(uTimeD * 1.7 + iPos.x * 1.3 + iPos.z) * 0.03 * p.y * 3.0;
  float c = cos(iPos.w), s = sin(iPos.w);
  vec3 w = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z) + iPos.xyz;
  vW = w;
  vCol = aCol.a < 0.4 ? aCol.rgb * iCol.yzw : aCol.rgb;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const DECOR_FS = `#version 300 es
precision highp float;
${COMMON}
in vec3 vW;
in vec3 vCol;
out vec4 o;
void main() {
  vec3 n = faceNormal(vW);
  o = vec4(grade(fogOfWar(lit(seasonal(vCol, n, vW, 0.8), n, vW), vW)), 1.0);
}`;

export const WATER_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP;
out vec3 vW;
void main() {
  vW = aPos;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

export const WATER_FS = `#version 300 es
precision highp float;
${COMMON}
uniform sampler2D uShore;
in vec3 vW;
out vec4 o;
void main() {
  vec2 uv = vW.xz / uMap;
  vec2 out2 = max(vec2(0.0), max(-uv, uv - 1.0)) * uMap;
  float d = texture(uShore, clamp(uv, 0.0, 1.0)).r * 8.0 + length(out2);
  vec3 shallow = vec3(0.42, 0.83, 0.82);
  vec3 mid = vec3(0.16, 0.62, 0.74);
  vec3 deep = vec3(0.09, 0.38, 0.6);
  vec3 c = mix(shallow, mid, smoothstep(0.5, 1.8, d));
  c = mix(c, deep, smoothstep(1.8, 6.0, d));
  // a cold, pale sheen in winter
  c = mix(c, vec3(0.62, 0.78, 0.86), uSeason.w * 0.3);
  // little waves: a normal from a few moving ripples
  vec2 p = vW.xz;
  float t = uTime;
  vec2 g = vec2(
    cos(p.x * 2.1 + t * 1.3) * 0.5 + cos(p.x * 3.7 - p.y * 1.9 + t * 1.9) * 0.35 + cos((p.x + p.y) * 5.3 + t * 2.7) * 0.2,
    cos(p.y * 2.3 - t * 1.1) * 0.5 + cos(p.y * 3.3 + p.x * 1.7 + t * 1.6) * 0.35 + cos((p.y - p.x) * 5.9 - t * 2.4) * 0.2);
  vec3 n = normalize(vec3(-g.x * 0.08, 1.0, -g.y * 0.08));
  vec3 v = normalize(uEye - vW);
  vec3 h = normalize(uSun + v);
  float spec = pow(max(dot(n, h), 0.0), 120.0) * 1.4;
  float sh = shadowAt(vW);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c = c * (uSky * 0.55 + uSunCol * 0.6 * (0.55 + 0.45 * sh)) + vec3(0.72, 0.86, 0.95) * fres * 0.35;
  c += uSunCol * spec * sh;
  // foam along the shore, breathing in and out
  float wave = sin(d * 9.0 - t * 2.2 + sin(p.x * 0.7 + p.y * 0.5) * 2.0) * 0.5 + 0.5;
  float foam = smoothstep(1.0, 0.55, d) * (0.55 + 0.45 * wave);
  foam = max(foam, smoothstep(0.62, 0.5, d));
  c = mix(c, vec3(0.97, 0.99, 0.97), foam * 0.85);
  o = vec4(grade(fogOfWar(c, vW)), 1.0);
}`;

/** soft round sprites that face the camera: smoke, sparks, dust */
export const SPRITE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=3) in vec4 iPos;
layout(location=4) in vec4 iCol;
uniform mat4 uVP;
uniform vec3 uRight;
uniform vec3 uUp;
out vec2 vUv;
out vec4 vCol;
out vec3 vW;
void main() {
  vec3 w = iPos.xyz + (uRight * aCorner.x + uUp * aCorner.y) * iPos.w;
  vUv = aCorner;
  vCol = iCol;
  vW = iPos.xyz;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const SPRITE_FS = `#version 300 es
precision highp float;
uniform sampler2D uFog;
uniform vec2 uMap;
in vec2 vUv;
in vec4 vCol;
in vec3 vW;
out vec4 o;
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float a = vCol.a * smoothstep(1.0, 0.55, r);
  float v = texture(uFog, vW.xz / uMap).r;
  o = vec4(vCol.rgb * a, a * smoothstep(0.55, 0.9, v));
}`;

/** flat marks on the ground: rings round what is picked, squares where things will go */
export const DECAL_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aCorner;
layout(location=3) in vec4 iBox;
layout(location=4) in vec4 iCol;
layout(location=5) in vec4 iShape;
uniform mat4 uVP;
out vec2 vUv;
out vec4 vCol;
out vec4 vShape;
out vec2 vSize;
void main() {
  vec3 w = vec3(iBox.x + aCorner.x * iBox.z, iShape.w, iBox.y + aCorner.y * iBox.w);
  vUv = aCorner;
  vCol = iCol;
  vShape = iShape;
  vSize = iBox.zw;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const DECAL_FS = `#version 300 es
precision highp float;
uniform float uTime;
in vec2 vUv;
in vec4 vCol;
in vec4 vShape;
in vec2 vSize;
out vec4 o;
void main() {
  float a;
  if (vShape.x < 0.5) {
    // a ring
    float r = length(vUv);
    float w = vShape.y;
    a = smoothstep(1.0, 1.0 - w * 0.35, r) * smoothstep(1.0 - w * 1.4, 1.0 - w, r);
  } else if (vShape.x < 1.5) {
    // a filled box with a bright edge
    vec2 e = (1.0 - abs(vUv)) * vSize;
    float edge = 1.0 - smoothstep(0.0, 0.07, min(e.x, e.y));
    a = 0.35 + 0.65 * edge;
  } else if (vShape.x < 2.5) {
    // a soft round shadow or glow
    float r = length(vUv);
    a = smoothstep(1.0, 0.2, r);
  } else {
    // a solid patch with a bright edge
    vec2 e = (1.0 - abs(vUv)) * vSize;
    float edge = 1.0 - smoothstep(0.0, 0.18, min(e.x, e.y));
    a = 0.62 + 0.38 * edge;
  }
  a *= vCol.a;
  o = vec4(vCol.rgb * a, a);
}`;
