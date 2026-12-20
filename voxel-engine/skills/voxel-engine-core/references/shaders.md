# Voxel engine shaders (GLSL ES 3.0, WebGL2)

Extracted from `voxel-engine/farm/viewer.ts`. `${LIB}` in a shader means the shared LIB block below is pasted there. Vertex format: 7 floats (x, y, z, r, g, b, a); attributes 2 and 3 are an instance placement (x, y, z, yaw) and scale.

## LIB

Shared: sun, sky radiance, noise, haze, filmic curve.

```glsl
uniform vec3 uSun; uniform vec3 uEye; uniform float uTime;
const vec3 SUN = vec3(1.0, 0.86, 0.68) * 2.7;
float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p), w = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), w.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), w.x), w.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
vec3 sky(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0);
  vec3 c = mix(vec3(0.70, 0.80, 0.94) * 1.25, vec3(0.16, 0.36, 0.86) * 1.0, pow(h, 0.45));
  c += vec3(1.0, 0.82, 0.6) * (pow(s, 6.0) * 0.45 + pow(s, 48.0) * 0.8);
  if (d.y < 0.0) c = mix(c, vec3(0.55, 0.6, 0.55) * 0.9, min(-d.y * 4.0, 1.0));
  return c;
}
/** aerial perspective: distant things fade into the sky colour of their direction, warmer toward the sun */
vec3 haze(vec3 col, vec3 p) {
  vec3 v = p - uEye; float d = length(v); vec3 dir = v / d;
  float f = 1.0 - exp(-d * 0.0035 - d * d * 0.000035);
  f *= mix(1.0, 0.6, clamp(p.y / 30.0, 0.0, 1.0));
  vec3 hc = sky(vec3(dir.x, max(dir.y, 0.02) * 0.3, dir.z)) * 0.95;
  return mix(col, hc, clamp(f, 0.0, 0.9));
}
vec3 filmic(vec3 x) { float l = dot(x, vec3(0.2126, 0.7152, 0.0722)); x = max(mix(vec3(l), x, 0.96), 0.0) * 0.56; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toScreen(vec3 c) { return pow(filmic(c), vec3(1.0 / 2.2)); }
```

## VS

Vertex: placement, alpha flags (ring, smooth, wind sway).

```glsl
#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol;
layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uVP; uniform float uTime; uniform float uCell;
out vec3 vW; out vec4 vCol; out float vSmooth; out float vCell;
void main(){
  float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
  vec3 w = iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c), g = w;
  // smooth things carry 40 extra on alpha: they skip the per-cell shading (the rest of alpha means the same)
  // wind: alpha above 1 marks a swaying vertex (2+h stalks, 20+h leaves; h = metres above the ground).
  // Gusts roll across the land as a travelling wave; stalks bend more the higher they reach.
  float a = aCol.a;
  // a chunk drawn coarser (lod.ts) carries 100 x its ring on alpha: its cells are 1.25^ring times the grid's
  float ring = floor(a / 100.0); a -= ring * 100.0; vCell = uCell * pow(1.25, ring);
  vSmooth = a > 39.5 ? 1.0 : 0.0;
  if (a > 39.5) a -= 40.0;
  if (a > 1.5) {
    bool stalk = a < 19.5; float h = stalk ? a - 2.0 : a - 20.0;
    float wave = sin(dot(w.xz, vec2(0.42, 0.27)) - uTime * 1.7), gust = 0.55 + 0.45 * wave + 0.25 * sin(dot(w.xz, vec2(-0.9, 1.3)) - uTime * 2.9);
    float flutter = sin(uTime * 4.3 + w.x * 3.1 + w.z * 2.3);
    float amp = stalk ? 0.11 * h * h * gust + 0.012 * h * flutter : clamp((h - 1.0) * 0.5, 0.0, 1.0) * (0.035 * gust + 0.012 * flutter);
    g.xz += vec2(0.84, 0.54) * amp;
    if (stalk) g.y -= 0.03 * h * h * gust * gust;
  }
  vW = w; vCol = vec4(aCol.rgb, min(a, 1.0)); gl_Position = uVP * vec4(g, 1.0);
}
```

## FS

Voxel fragment: per-cell shade, AO from the 3D occupancy texture, soft shadows, sky + bounce light, haze.

```glsl
#version 300 es
precision highp float; precision highp sampler2DShadow; precision mediump sampler3D;
in vec3 vW; in vec4 vCol; in float vSmooth; in float vCell;
uniform sampler2DShadow uShadow; uniform mat4 uLight; uniform float uTexel;
uniform sampler3D uAO; uniform vec3 uW0; uniform vec3 uWS; uniform float uAOU;
out vec4 o;
${LIB}
float hash3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float occ(vec3 p) { vec3 t = (p - uW0) / uWS; return texture(uAO, vec3(t.x, t.z, t.y)).r; }
const vec2 PD[12] = vec2[12](vec2(-0.326,-0.406), vec2(-0.840,-0.074), vec2(-0.696,0.457), vec2(-0.203,0.621), vec2(0.962,-0.195), vec2(0.473,-0.480),
  vec2(0.519,0.767), vec2(0.185,-0.893), vec2(0.507,0.064), vec2(0.896,0.412), vec2(-0.322,-0.933), vec2(-0.792,-0.598));
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  // each cell gets its own shade, like a texture made of the voxels themselves
  vec3 cell = floor((vW - vec3(uW0.x, 0.0, uW0.z)) / vCell - n * 0.5); // (every grid is aligned to y = 0)
  float h1 = hash3(cell), h2 = hash3(cell + 41.7);
  vec3 base = pow(vCol.rgb, vec3(2.2));
  base *= mix(0.84 + 0.28 * h1, 1.0, vSmooth);
  base *= mix(mix(vec3(1.0), vec3(1.07, 1.03, 0.9), h2 - 0.35), vec3(1.0), vSmooth);
  // ambient occlusion and sky visibility from the coarse occupancy grid
  float a = uAOU;
  vec3 t1 = abs(n.y) > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0), t2 = cross(n, t1), p = vW + n * a * 0.6;
  float near = occ(p + t1 * a) + occ(p - t1 * a) + occ(p + t2 * a) + occ(p - t2 * a);
  float far = occ(p + n * a * 2.0 + vec3(0.0, a * 2.0, 0.0)) + occ(vW + vec3(0.0, 1.2, 0.0) + n * a) + occ(vW + vec3(0.0, 2.6, 0.0) + n * a * 2.0);
  float ao = clamp(1.0 - near * 0.16 - occ(p) * 0.3, 0.25, 1.0);
  float skyVis = clamp(1.0 - far * 0.26, 0.2, 1.0);
  // soft sun shadow (normal offset, 12 Poisson taps)
  vec4 L = uLight * vec4(vW + n * 0.04, 1.0); vec3 lc = L.xyz / L.w * 0.5 + 0.5;
  float sh = 0.0;
  for (int i = 0; i < 12; i++) sh += texture(uShadow, vec3(lc.xy + PD[i] * uTexel * 2.2, lc.z - 0.0006));
  sh /= 12.0;
  float ndl = max(dot(n, uSun), 0.0);
  vec3 skyL = mix(vec3(0.30, 0.40, 0.55), vec3(0.45, 0.62, 0.95), 0.5 + 0.5 * n.y);
  vec3 bounce = vec3(0.32, 0.27, 0.18) * (0.5 - 0.5 * n.y);
  vec3 lit = base * (SUN * ndl * sh + (skyL * skyVis + bounce) * ao * 0.78);
  o = vec4(toScreen(haze(lit, vW)), vCol.a);
}
```

## SVS

Shadow-map vertex.

```glsl
#version 300 es
layout(location=0) in vec3 aPos; layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uLight;
void main(){ float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
  gl_Position = uLight * vec4(iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c), 1.0); }
```

## SFS

Shadow-map fragment.

```glsl
#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }
```

## SKY_VS

Sky: one full-screen triangle.

```glsl
#version 300 es
out vec2 vN; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; vN = p; gl_Position = vec4(p, 0.9999, 1.0); }
```

## SKY_FS

Sky fragment: gradient, sun glow, drifting fbm clouds.

```glsl
#version 300 es
precision highp float;
in vec2 vN; uniform mat4 uInvVP; out vec4 o;
${LIB}
void main(){
  vec4 a = uInvVP * vec4(vN, -1.0, 1.0), b = uInvVP * vec4(vN, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  vec3 c = sky(d);
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.08) * 0.55 + uTime * vec2(0.006, 0.002);
    vec2 warp = vec2(fbm(uv * 1.3 + 3.1), fbm(uv * 1.3 + 7.7)) - 0.5;
    float dens = smoothstep(0.44, 0.64, fbm(uv * 1.6 + warp * 0.8));
    float lightSide = fbm(uv * 1.6 + warp * 0.8 + uSun.xz * 0.06);
    vec3 cloud = mix(vec3(0.58, 0.64, 0.76) * 1.5, vec3(1.0, 0.97, 0.92) * 3.2, clamp(1.15 - (lightSide - 0.4) * 2.2, 0.0, 1.0));
    c = mix(c, cloud, dens * smoothstep(0.0, 0.18, d.y) * 0.95);
  }
  o = vec4(toScreen(c), 1.0);
}
```

## WATER_FS

Water fragment (used with VS): ripples, Fresnel sky reflection, turquoise body, sun glint, foam on running water.

```glsl
#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec4 vCol;
uniform sampler2DShadow uShadow; uniform mat4 uLight;
out vec4 o;
${LIB}
void main(){
  vec2 q = vW.xz; float t = uTime;
  float e = 0.05;
  float h0 = vnoise(q * 2.2 + t * vec2(0.5, 0.3)) + 0.5 * vnoise(q * 5.1 - t * vec2(0.4, 0.7));
  float hx = vnoise((q + vec2(e, 0.0)) * 2.2 + t * vec2(0.5, 0.3)) + 0.5 * vnoise((q + vec2(e, 0.0)) * 5.1 - t * vec2(0.4, 0.7));
  float hz = vnoise((q + vec2(0.0, e)) * 2.2 + t * vec2(0.5, 0.3)) + 0.5 * vnoise((q + vec2(0.0, e)) * 5.1 - t * vec2(0.4, 0.7));
  // colour carries the face normal; alpha is 1 - how fast it runs (1 still, 0.1 falling)
  vec3 fn = normalize(vCol.rgb * 2.0 - 1.0); float flow = 1.0 - vCol.a;
  vec3 n = normalize(vec3((h0 - hx) * 0.9, 1.0, (h0 - hz) * 0.9));
  if (fn.y < 0.5) n = normalize(fn + vec3(h0 - hx, 0.0, h0 - hz) * 0.6); // a side: a curtain of falling water
  vec3 v = normalize(vW - uEye), r = reflect(v, n);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  vec4 L = uLight * vec4(vW, 1.0); vec3 lc = L.xyz / L.w * 0.5 + 0.5;
  float sh = texture(uShadow, vec3(lc.xy, lc.z - 0.001));
  vec3 body = vec3(0.004, 0.19, 0.17) * (0.45 + 0.55 * sh);
  vec3 col = mix(body, sky(r) * 0.9, fres) + SUN * pow(max(dot(r, uSun), 0.0), 400.0) * 6.0 * sh;
  float alpha = mix(0.7, 0.96, fres);
  if (flow > 0.05) { // running water: white streaks that slide down (sides) or along (tops)
    vec2 sq = fn.y < 0.5 ? vec2(dot(vW.xz, fn.zx * vec2(1.0, -1.0)) * 9.0, vW.y * 2.5 + t * 3.5) : q * 6.0 + t * vec2(0.9, 0.6);
    float foam = smoothstep(0.55, 0.9, vnoise(sq) * 0.7 + vnoise(sq * 2.3) * 0.5);
    col = mix(col, vec3(0.85, 0.92, 0.95) * (0.6 + 0.4 * sh), foam * flow);
    alpha = max(alpha, mix(alpha, 0.95, foam * flow));
  }
  o = vec4(toScreen(haze(col, vW)), alpha);
}
```

## BOX_VS

Occlusion-query box vertex.

```glsl
#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; uniform vec3 uLo; uniform vec3 uHi;
void main(){ gl_Position = uVP * vec4(mix(uLo, uHi, aPos), 1.0); }
```

## BOX_FS

Occlusion-query box fragment.

```glsl
#version 300 es
precision lowp float; out vec4 o; void main(){ o = vec4(0.0); }
```


## The cozy look (default) and `?style=real`

`farm/style.ts` exports `COZY` (off with `?style=real`). `program()` adds `#define COZY 1` to every shader, and the
look's changes sit in `#ifdef COZY` blocks, so the old photographic look is still there:
- light: a softer peachy sun that wraps round forms (`(n·l + 0.2) / 1.2`) and settles into two broad tones
  (`mix(wrap, smoothstep(0.08, 0.42, wrap), 0.6)`); shadow edges tightened (`smoothstep(0.1, 0.9, sh)`); lavender-blue
  shade light (rosy at dusk); AO and sky visibility floored at 0.45; a pale rim on side faces rounds off chunky shapes.
- colour: per-cell grain cut to a whisper; yellowed greens pushed to a fresh green, greys warmed toward cream; the grade
  adds saturation (×1.25), lifts the darks toward lavender and tints the night a moonlit blue.
- sky: saturated blue over a pale minty horizon, puffy clouds with clean edges, peach/pink/lavender dusk, navy night;
  haze about half as thick.
- water: bright cartoon teal, less Fresnel mirror, small white sparkles near the eye.
- characters: `chunky()` grows the head 1.2× and the chest 6% wider when the meshes are made.
Cost: a few ALU ops per fragment, no new passes or textures.
