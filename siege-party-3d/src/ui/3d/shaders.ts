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
/** for depth: the colour far things soften toward, and how far the camera is from what it looks at */
uniform vec3 uHazeCol;
uniform float uFocus;
/** the canvas's size in pixels */
uniform vec2 uView;
/** how strong the distance haze is: a little misty in autumn and winter */
uniform float uHazeK;
/** the sky's colour as the water mirrors it */
uniform vec3 uReflect;
/** how much it is golden hour, sunset, blue hour and night */
uniform vec4 uDayK;
/** the morning's mist on the water and in the hollows */
uniform float uMist;

float cellHash(vec2 p) { return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 q) {
  vec2 i = floor(q);
  vec2 f = fract(q);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** the soft shadows of fair-weather clouds drifting slowly over the land: 1 in the open, a little less beneath one */
float cloudShade(vec3 w) {
  vec2 q = w.xz * 0.055 + vec2(uTime * 0.012, uTime * 0.005);
  float c = vnoise(q) * 0.65 + vnoise(q * 2.3 + 4.0) * 0.35;
  return 1.0 - smoothstep(0.58, 0.74, c) * 0.26;
}

/** a steady random number for each flat face, from the way it faces */
float faceHash(vec3 n) { return fract(sin(dot(n, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

/**
 * The season's colours. leafy: 1 for leaves, 0 for grass, below 0 for colours that keep, like a
 * team's. seed: the same for every part of one tree, so each tree turns as one.
 * Spring: fresh light greens, and some broadleaf trees in pink or white blossom.
 * Summer: deep, lush canopies, and the sunniest meadows going golden.
 * Autumn: each tree gold, amber or rust with a few leaves still green; the grass olive-gold.
 * Winter: the grass faded and frosty, broadleaf trees bare browns, evergreens keeping their needles;
 * snow settles in soft drifts on what faces up.
 */
vec3 seasonal(vec3 c, vec3 n, vec3 w, float leafy, vec2 seed) {
  float green = leafy < 0.0 ? 0.0 : smoothstep(0.015, 0.1, c.g - max(c.r, c.b));
  if (green > 0.0) {
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    float tree = fract(sin(dot(seed, vec2(12.9898, 78.233))) * 43758.5453);
    float face = faceHash(n);
    // dark evergreens (pines, cypresses) keep their needles
    float ever = 1.0 - smoothstep(0.43, 0.5, l);
    bool leaves = leafy > 0.5;
    vec3 spring = c * vec3(0.95, 1.03, 0.9) + vec3(0.0, 0.012, 0.0);
    vec3 summer = c * vec3(0.98, 1.0, 0.88);
    vec3 fall;
    vec3 winter;
    if (leaves) {
      // round broadleaf trees (not birches or evergreens), about half of them, come into blossom
      float bloom = step(0.5, tree) * (1.0 - ever) * (1.0 - smoothstep(0.6, 0.65, l));
      // mostly cherry pink, now and then a creamy white, with a few green leaves showing through
      vec3 petal = mix(vec3(1.0, 0.64, 0.78), vec3(1.0, 0.85, 0.9), step(0.9, tree));
      spring = mix(spring, petal * 0.88, bloom * step(0.18, face));
      summer *= vec3(0.93, 0.97, 0.9);
      vec3 hue = tree < 0.4 ? mix(vec3(1.62, 1.2, 0.3), vec3(1.75, 0.84, 0.26), tree / 0.4) : mix(vec3(1.75, 0.84, 0.26), vec3(1.58, 0.5, 0.3), (tree - 0.4) / 0.6);
      vec3 turned = mix(hue * l, c * vec3(1.05, 0.98, 0.72), step(0.84, face) * 0.8);
      fall = mix(turned, c * vec3(0.95, 0.93, 0.84), ever);
      winter = mix(vec3(l) * vec3(0.98, 0.84, 0.72) * 0.8, c * vec3(0.84, 0.92, 0.96), ever);
    } else {
      // only the sunniest drifts of meadow go golden
      summer = mix(summer, vec3(l) * vec3(1.3, 1.16, 0.64), smoothstep(0.69, 0.76, l) * 0.45);
      fall = mix(c, vec3(l) * vec3(1.14, 1.05, 0.64), 0.32);
      winter = mix(vec3(l), c, 0.4) * vec3(0.88, 0.94, 1.0);
    }
    vec3 s = spring * uSeason.x + summer * uSeason.y + fall * uSeason.z + winter * uSeason.w;
    c = mix(c, s, green);
  }
  // snow, lying in soft drifts
  float up = smoothstep(0.5, 0.88, n.y);
  float drift = vnoise(w.xz * 0.35) * 0.55 + vnoise(w.xz * 1.9 + 3.0) * 0.45;
  float patchy = clamp(uSnow * 1.7 - drift * 0.7, 0.0, 1.0);
  vec3 snow = vec3(0.94, 0.965, 1.0) * (0.95 + 0.07 * drift);
  return mix(c, snow, up * patchy * 0.93);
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
  float sh = d > 0.0 ? shadowAt(w + n * 0.04) * cloudShade(w) : 0.0;
  vec3 amb = mix(uBounce, uSky, n.y * 0.5 + 0.5);
  // a little light wrapping round the shaded side keeps it soft
  float wrap = max(d, 0.0) * sh + max(-d, 0.0) * 0.06;
  // shade is lifted and tinted a cool lavender-blue by the open sky, not greyed
  float shade = 1.0 - clamp(wrap * 1.8, 0.0, 1.0);
  vec3 cool = uSky * vec3(0.07, 0.1, 0.24) * shade;
  return base * (amb + cool + uSunCol * wrap + lamps(n, w));
}

/** a warm, gently rich finish: soft distance haze, warm light and cool shade, and a little darkening toward the corners */
vec3 grade(vec3 c, vec3 w) {
  float far = length(w - uEye) / max(uFocus, 0.001);
  c = mix(c, uHazeCol, smoothstep(1.0, 1.5, far) * uHazeK);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, 1.03);
  c *= mix(vec3(0.95, 0.98, 1.05), vec3(1.035, 1.0, 0.94), smoothstep(0.12, 0.7, l));
  // golden hour and sunset: a warm glow over the lit side, the shade kept cool, a little richer colour
  float glow = uDayK.x + uDayK.y;
  c = mix(c, c * vec3(1.04, 1.0, 0.95) + vec3(0.025, 0.012, 0.0) * smoothstep(0.25, 0.75, l), glow * 0.5);
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.0 + glow * 0.08);
  // the blue hour's violet hush, and silver moonlight: night colour runs to blue and grey
  c = mix(c, c * vec3(0.9, 0.88, 1.08), uDayK.z * 0.5);
  float ln = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, mix(vec3(ln) * vec3(0.82, 0.92, 1.18), c, 0.55), uDayK.w * 0.6);
  // mist, and the flash of lightning
  c = mix(c, vec3(0.72, 0.76, 0.8), uHaze);
  vec2 q = gl_FragCoord.xy / max(uView, vec2(1.0)) - 0.5;
  c *= mix(vec3(1.0), vec3(0.84, 0.8, 0.82), smoothstep(0.12, 0.5, dot(q, q)));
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
  // what was seen once sits under a soft blue dusk; the unknown under drifting lavender cloud
  vec3 seen = mix(vec3(g), c, 0.5) * vec3(0.58, 0.62, 0.74);
  float cloud = sin(w.x * 0.37 + sin(w.z * 0.29) * 2.0) * sin(w.z * 0.31 - uTime * 0.05) * 0.5 + 0.5;
  vec3 dark = mix(vec3(0.25, 0.27, 0.35), vec3(0.34, 0.35, 0.44), cloud);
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
flat out vec2 vSeed;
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
  if (aCol.a < 0.2) {
    // a material washed with the owner's colour: painted shingles, dyed cloth
    float l = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, uTeam[t * 2] * (0.45 + l * 1.05), aCol.a < 0.03 ? 0.12 : aCol.a < 0.09 ? 0.24 : 0.66);
  } else if (aCol.a < 0.4) col *= uTeam[t * 2];
  else if (aCol.a < 0.7) col *= uTeam[t * 2 + 1];
  vCol = vec4(col, aCol.a > 0.8 && aCol.a < 0.9 ? 1.0 : 0.0);
  // (0.7 to 0.8: a plain colour that keeps through the seasons, like a palm's fronds)
  vKeep = aCol.a < 0.8 ? 1.0 : 0.0;
  vClip = iMisc.w;
  vFlash = iMisc.z;
  vSeed = iPos.xz;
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
flat in vec2 vSeed;
out vec4 o;
void main() {
  if (vLocalY > vClip) discard;
  vec3 n = faceNormal(vW);
  vec3 c = vCol.a > 0.5 ? vCol.rgb * 1.25 : lit(seasonal(vCol.rgb, n, vW, vKeep > 0.5 ? -1.0 : 1.0, vSeed), n, vW);
  c = mix(c, vec3(1.0, 0.96, 0.9), vFlash);
  o = vec4(grade(fogOfWar(c, vW), vW), 1.0);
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
/** how far each spot is from the shore (r: out to sea, over 8 tiles; g: into the land, over 2) */
uniform sampler2D uCoast;
/** where buildings stand, softly */
uniform sampler2D uOccG;
/** the wet and frozen grounds: r marsh, g swamp, b ford, a ice */
uniform sampler2D uKind;
in vec3 vW;
in vec3 vCol;
out vec4 o;
void main() {
  vec3 ng = faceNormal(vW);
  // the sandy shelf sloping into the water keeps its own colours, lit as if it faced the sky a little more
  bool shelf = ng.y < 0.95;
  // each low-poly face catches the sun a little differently: the light sees the facets tilted more than they are
  vec2 uv = vW.xz / uMap;
  float inland = texture(uCoast, uv).g * 2.0;
  // (high ground keeps more of its real slope, so the folds of the mountains show)
  vec3 n = normalize(mix(ng, vec3(0.0, 1.0, 0.0), mix(0.55, 0.15, smoothstep(0.5, 1.2, vW.y))));
  if (!shelf) {
    // (less so where the land dips to the beach, which is already a slope)
    vec2 g = ng.xz / ng.y * mix(1.0, 3.5, smoothstep(0.35, 0.7, inland));
    // (hills keep more of their real slope, so they read as hills)
    g /= max(1.0, length(g) / mix(0.22, 0.42, smoothstep(0.08, 0.2, length(ng.xz))));
    n = normalize(vec3(g.x, 1.0, g.y));
  }
  // soft mottling, so the flat colours read as painted grass and earth, and broad swells of light and shade across the land
  float s = vnoise(vW.xz * 2.2) * 0.07 - 0.035;
  float swell = vnoise(vW.xz * 0.05 + 3.0);
  vec3 base = vCol * (1.0 + s) * mix(vec3(0.9, 0.93, 0.98), vec3(1.05, 1.03, 0.97), smoothstep(0.25, 0.75, swell));
  if (shelf) {
    // the sand darkens as it nears the water
    base *= mix(vec3(1.0), vec3(0.83, 0.8, 0.78), smoothstep(-0.11, -0.19, vW.y));
  } else {
    // a crisp, slightly wavy beach along the water, darker and wetter right at its edge
    float wob = (vnoise(vW.xz * 2.7 + 7.0) - 0.5) * 0.14;
    float beach = 1.0 - smoothstep(0.33 + wob, 0.37 + wob, inland);
    vec3 sand = mix(vec3(0.84, 0.75, 0.55), vec3(0.95, 0.87, 0.67), smoothstep(0.0, 0.1, inland));
    sand *= 0.97 + vnoise(vW.xz * 9.0) * 0.06;
    base = mix(base, sand, beach);
  }
  // marsh, swamp, fords and ice, painted fine over the coarse ground colours
  vec4 kind = texture(uKind, uv);
  float wet = 0.0;
  vec3 wetCol = vec3(0.0);
  if (kind.r + kind.g + kind.b + kind.a > 0.01) {
    float mk = smoothstep(0.3, 0.75, kind.r);
    float sk = smoothstep(0.3, 0.75, kind.g);
    float fk = smoothstep(0.25, 0.7, kind.b);
    float ik = smoothstep(0.3, 0.7, kind.a);
    float lump = vnoise(vW.xz * 1.4 + 5.0) * 0.7 + vnoise(vW.xz * 4.3) * 0.3;
    // marsh: olive tussocks broken by little pools of still water with a muddy rim
    base = mix(base, base * vec3(0.95, 1.0, 0.82) * (0.88 + vnoise(vW.xz * 6.0) * 0.22), mk);
    float mpool = smoothstep(0.6, 0.64, lump) * mk;
    base = mix(base, vec3(0.36, 0.33, 0.22), smoothstep(0.55, 0.6, lump) * mk * 0.7);
    // swamp: dark peaty murk and wide pools of brown-green water flecked with bright scum
    base = mix(base, vec3(0.42, 0.5, 0.3) * (0.9 + vnoise(vW.xz * 5.0) * 0.2), sk * 0.6);
    float spool = smoothstep(0.56, 0.6, lump) * sk * 0.8;
    // a ford: clear shallows over pebbles, rippling as the river runs through
    float rip = sin(vW.x * 7.0 + vW.z * 3.0 - uTime * 2.2 + vnoise(vW.xz * 2.0) * 4.0) * 0.5 + 0.5;
    float pebble = step(0.82, h21(floor(vW.xz * 7.0))) * step(length(fract(vW.xz * 7.0) - 0.5), 0.32);
    vec3 shallow = mix(vec3(0.5, 0.74, 0.7), vec3(0.66, 0.84, 0.8), rip * 0.5) * (1.0 - pebble * 0.25);
    base = mix(base, shallow, fk * 0.85);
    // ice: a pale blue sheet, cracked white and deep blue
    vec2 q = vW.xz * 1.1;
    float c1 = abs(sin(q.x * 2.3 + sin(q.y * 1.9) * 1.7) + sin(q.y * 2.1 + sin(q.x * 1.5) * 1.9));
    float crk = 1.0 - smoothstep(0.0, 0.08, c1);
    vec3 icy = mix(vec3(0.68, 0.82, 0.92), vec3(0.84, 0.92, 0.97), vnoise(vW.xz * 0.9)) ;
    icy = mix(icy, vec3(0.46, 0.62, 0.78), crk * 0.6);
    icy = mix(icy, vec3(0.96, 0.98, 1.0), (1.0 - smoothstep(0.0, 0.03, abs(c1 - 0.12))) * 0.5);
    base = mix(base, icy, ik);
    wet = max(mpool, spool);
    wetCol = mix(vec3(0.3, 0.44, 0.44), vec3(0.33, 0.36, 0.22), sk / max(0.001, mk + sk));
    float scum = smoothstep(0.72, 0.78, vnoise(vW.xz * 5.5 + 9.0)) * sk * 0.6;
    wetCol = mix(wetCol, vec3(0.45, 0.55, 0.22), scum);
    base = mix(base, wetCol, wet);
  }
  // a soft contact shade round the foot of buildings
  vec2 t = 0.6 / uMap;
  float near = (texture(uOccG, uv + vec2(t.x, 0.0)).r + texture(uOccG, uv - vec2(t.x, 0.0)).r + texture(uOccG, uv + vec2(0.0, t.y)).r + texture(uOccG, uv - vec2(0.0, t.y)).r) * 0.25;
  base *= 1.0 - near * 0.3;
  // autumn: wide drifts of russet and tawny through the grass
  float rus = smoothstep(0.55, 0.8, vnoise(vW.xz * 0.09 + 11.0)) * uSeason.z * float(!shelf) * smoothstep(0.4, 0.6, inland);
  base = mix(base, base * vec3(1.1, 0.82, 0.58), rus * 0.65);
  vec3 c = seasonal(base, ng, vW, 0.0, vW.xz);
  c = lit(c, n, vW);
  if (wet > 0.0) {
    vec3 vd = normalize(uEye - vW);
    float fres = pow(1.0 - max(vd.y, 0.0), 3.0);
    c = mix(c, uSky * 0.55 + c * 0.6, wet * (0.25 + fres * 0.4));
    vec3 hv = normalize(uSun + vd);
    c += uSunCol * pow(max(hv.y, 0.0), 80.0) * 0.5 * wet;
  }
  // fresh snow glitters here and there as the view moves over it
  vec2 gq = floor(vW.xz * 26.0);
  float glint = step(0.996, h21(gq + floor(uEye.xz * 0.7))) * smoothstep(0.6, 1.0, uSnow) * smoothstep(0.9, 0.97, ng.y);
  c += vec3(0.9, 0.95, 1.0) * glint * 0.7 * dot(uSunCol, vec3(0.33));
  // lava: a black crust split by glowing cracks of molten rock that slowly shift and pulse
  if (vCol.r > 1.2) {
    float k = smoothstep(1.2, 1.45, vCol.r);
    vec2 q = vW.xz * 1.6 + vec2(vnoise(vW.xz * 0.7 + uTime * 0.05), vnoise(vW.zx * 0.7 - uTime * 0.04)) * 1.5;
    float n1 = sin(q.x * 2.1 + sin(q.y * 1.7) * 1.6);
    float n2 = sin(q.y * 2.3 + sin(q.x * 1.3) * 1.8);
    float crack = pow(max(0.0, 1.0 - abs(n1 + n2) * 1.4), 2.0);
    float pulse = 0.8 + 0.2 * sin(uTime * 1.3 + vW.x * 0.7 + vW.z * 0.5);
    vec3 crust = vec3(0.16, 0.11, 0.1) * (0.8 + vnoise(vW.xz * 3.0) * 0.4) * (uSky * 0.6 + uSunCol * 0.5 + 0.2);
    vec3 molten = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.86, 0.36), crack * crack) * pulse * 1.4;
    c = mix(c, mix(crust, molten, crack), k);
  }
  // morning mist creeping in from the water over the low land
  if (uMist > 0.01 && inland < 1.4) {
    float bank = vnoise(vW.xz * 0.22 + vec2(uTime * 0.02, uTime * 0.008)) * 0.6 + vnoise(vW.xz * 0.6 - vec2(uTime * 0.03, 0.0)) * 0.4;
    c = mix(c, uHazeCol * 1.04, uMist * smoothstep(0.3, 0.75, bank) * (1.0 - smoothstep(0.3, 1.4, inland)) * 0.5);
  }
  o = vec4(grade(fogOfWar(c, vW), vW), 1.0);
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
/** the season (spring, summer, autumn, winter) and which kind of little thing this is */
uniform vec4 uSeasonD;
uniform float uKindD;
out vec3 vW;
out vec3 vCol;
flat out vec2 vSeed;
void main() {
  float taken = texture(uOcc, iPos.xz / uMapD).r;
  vec3 p = aPos * iCol.x * (taken > 0.5 ? 0.0 : 1.0);
  // flowers are thickest in spring and thin out after; fallen leaves lie through autumn, until the snow
  float r = fract(sin(dot(iPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
  if (uKindD > 0.5 && uKindD < 1.5) p *= step(r, dot(uSeasonD, vec4(1.0, 0.55, 0.14, 0.0)));
  if (uKindD > 5.5) p *= step(r, uSeasonD.z + uSeasonD.w * 0.35 * (1.0 - uSnowD));
  vSeed = iPos.xz;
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
uniform float uKindF;
in vec3 vW;
in vec3 vCol;
flat in vec2 vSeed;
out vec4 o;
void main() {
  vec3 n = faceNormal(vW);
  // bushes turn like the trees; grass, reeds and stems like the grass; leaves keep their colour
  float leafy = uKindF > 5.5 ? -1.0 : uKindF > 3.5 && uKindF < 4.5 ? 0.8 : 0.3;
  o = vec4(grade(fogOfWar(lit(seasonal(vCol, n, vW, leafy, vSeed), n, vW), vW), vW), 1.0);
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
uniform sampler2D uCoast;
in vec3 vW;
out vec4 o;
void main() {
  vec2 uv = vW.xz / uMap;
  vec2 out2 = max(vec2(0.0), max(-uv, uv - 1.0)) * uMap;
  // (well inland there is no water: a gorge cut below the water's level stays dry)
  if (texture(uCoast, clamp(uv, 0.0, 1.0)).g * 2.0 > 0.6) discard;
  float d = texture(uCoast, clamp(uv, 0.0, 1.0)).r * 8.0 + length(out2);
  vec2 p = vW.xz;
  float t = uTime;
  // seen from far off, a tile is only a few pixels: ripples, glints and caustics finer than that
  // would break up into speckle, so they fade into calm water as the view pulls back
  float fine = 1.0 - smoothstep(0.1, 0.3, length(fwidth(p)));
  // a slow wander in the bands, so they follow the coast loosely, like water does
  float wob = sin(p.x * 0.9 + sin(p.y * 0.7 + t * 0.15) * 1.4) * sin(p.y * 0.8 - p.x * 0.3) * 0.12;
  // clear shallows over the sand, then turquoise, then deep blue, in soft-edged bands
  vec3 shallow = vec3(0.56, 0.95, 0.88);
  vec3 mid = vec3(0.27, 0.79, 0.84);
  vec3 deep = vec3(0.17, 0.6, 0.78);
  vec3 abyss = vec3(0.13, 0.5, 0.73);
  vec3 c = mix(shallow, mid, smoothstep(0.8, 0.92, d + wob));
  c = mix(c, deep, smoothstep(2.0, 2.3, d + wob * 2.0));
  c = mix(c, abyss, smoothstep(4.0, 7.5, d));
  // the seasons in the water: brightest in summer, a greener teal in autumn, a cold steel blue in winter
  c = mix(c, c * vec3(0.9, 1.03, 1.05), uSeason.y);
  c = mix(c, c * vec3(0.86, 0.94, 0.86) + vec3(0.02, 0.03, 0.0), uSeason.z);
  c = mix(c, vec3(0.38, 0.6, 0.68), uSeason.w * 0.45);
  // sunlight dancing on the sandy bottom of the shallows
  vec2 cq = p * 1.7 + vec2(t * 0.11, -t * 0.08);
  float net = abs(sin(cq.x + sin(cq.y * 1.3 + t * 0.4))) * abs(sin(cq.y * 1.1 + sin(cq.x * 0.9 - t * 0.35)));
  float caustic = smoothstep(0.55, 0.85, 1.0 - net) * (1.0 - smoothstep(0.35, 1.0, d));
  c += vec3(0.85, 0.98, 0.9) * caustic * 0.1 * fine;
  // little waves: a normal from a few moving ripples
  vec2 g = vec2(
    cos(p.x * 2.1 + t * 1.3) * 0.5 + cos(p.x * 3.7 - p.y * 1.9 + t * 1.9) * 0.35 + cos((p.x + p.y) * 5.3 + t * 2.7) * 0.2,
    cos(p.y * 2.3 - t * 1.1) * 0.5 + cos(p.y * 3.3 + p.x * 1.7 + t * 1.6) * 0.35 + cos((p.y - p.x) * 5.9 - t * 2.4) * 0.2);
  g *= fine;
  vec3 n = normalize(vec3(-g.x * 0.07, 1.0, -g.y * 0.07));
  vec3 v = normalize(uEye - vW);
  vec3 h = normalize(uSun + v);
  float sh = shadowAt(vW) * cloudShade(vW);
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  c = c * (uSky * 0.68 + uSunCol * 0.72 * (0.55 + 0.45 * sh)) + uReflect * fres * 0.34;
  // at the ends of the day the water mirrors the warm sky
  float lowSun = uDayK.x * 0.5 + uDayK.y;
  c = mix(c, c * 0.55 + uReflect * 0.42 * (0.6 + 0.4 * sh), lowSun * 0.3 + uDayK.z * 0.2);
  // the sun's glints, as small crisp sparkles rather than a smear; a long glittering path when the sun is low
  float spec = pow(max(dot(n, h), 0.0), 140.0);
  c += uSunCol * smoothstep(0.42, 0.5, spec) * sh * 0.9 * fine;
  if (lowSun > 0.01) {
    float path = pow(max(dot(n, h), 0.0), 30.0);
    c += uSunCol * smoothstep(0.55, 0.8, path) * sh * lowSun * 0.7;
  }
  // foam: a crisp line where the water meets the beach, and a thinner one breathing out from it in pieces
  float edge = 0.24;
  float fw = sin(p.x * 3.1 + sin(p.y * 2.3)) * 0.025 + sin(p.y * 2.7 - t * 0.6) * 0.02;
  float line = 1.0 - smoothstep(edge + 0.08, edge + 0.11, d + fw);
  float br = fract(t * 0.16 + sin(p.x * 0.21 + p.y * 0.17) * 0.25);
  float at = edge + 0.15 + br * 0.42;
  float bits = smoothstep(-0.2, 0.3, sin(p.x * 2.2 + p.y * 1.7 + sin(p.y * 0.9) * 2.0));
  float ring = (1.0 - smoothstep(0.018, 0.04, abs(d + fw - at))) * (1.0 - br) * bits;
  float foam = max(line, ring * 0.75);
  // in winter, ice creeps out from the shore: wider as the snow lies deeper, with fine cracks in it
  float reach = 0.3 + vnoise(p * 0.55) * 0.45 + uSnow * 0.4;
  float ice = uSeason.w * (1.0 - smoothstep(reach - 0.04, reach, d));
  float crack = 1.0 - smoothstep(0.0, 0.05, abs(sin(p.x * 2.6 + sin(p.y * 1.9) * 2.2) * sin(p.y * 2.2 - p.x * 0.7)));
  vec3 iceCol = mix(vec3(0.7, 0.86, 0.93), vec3(0.83, 0.93, 0.97), vnoise(p * 4.0)) * (uSky * 0.75 + uSunCol * 0.9 * (0.6 + 0.4 * sh));
  iceCol = mix(iceCol, iceCol * vec3(0.78, 0.86, 0.92), crack * 0.6);
  // a pale rim where the ice ends
  iceCol = mix(iceCol, vec3(1.0) * (0.7 + 0.3 * sh), 1.0 - smoothstep(0.0, 0.06, reach - d));
  // foam takes the light of the hour: white by day, silver-blue by moonlight
  vec3 light = uSky * 0.68 + uSunCol * 0.72;
  float bright = clamp(dot(light, vec3(0.33)) / 0.62, 0.32, 1.0);
  vec3 foamCol = mix(vec3(0.98, 0.99, 0.96), light / max(max(light.r, max(light.g, light.b)), 0.01), 0.25) * bright;
  c = mix(c, foamCol * (0.75 + 0.25 * sh), foam * 0.92 * (1.0 - ice));
  c = mix(c, iceCol, ice);
  // moonlit water is calmer: less blue, more silver
  float lw = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, mix(vec3(lw) * vec3(0.8, 0.95, 1.2), c, 0.45), uDayK.w * 0.55 + uDayK.z * 0.6);
  // morning mist lying on the water, in soft drifting banks
  if (uMist > 0.01) {
    float bank = vnoise(p * 0.22 + vec2(t * 0.02, t * 0.008)) * 0.6 + vnoise(p * 0.6 - vec2(t * 0.03, 0.0)) * 0.4;
    c = mix(c, uHazeCol * 1.04, uMist * smoothstep(0.3, 0.75, bank) * 0.55);
  }
  o = vec4(grade(fogOfWar(c, vW), vW), 1.0);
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
