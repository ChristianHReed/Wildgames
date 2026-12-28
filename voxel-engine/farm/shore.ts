/**
 * The water's edge: a small map of the ground round you (`Scene.shore`), one texel a metre, for the water shader. With it the
 * water knows how deep it is anywhere, so waves break white along the beaches, lakes lap at their banks and rivers run.
 *
 * Red: the ground's height from 4 m under to 1.1 m over y = 0. Green: 1 where the water is the sea's. Blue, alpha: which way a
 * river runs (0.5: it does not). The map wraps round, as the ambient light's grid does: walking on only fills in the
 * squares that come into reach, a few a frame, the nearest first. Ones not filled yet are far off, where the shader has let
 * go of the edge already; they read as deep water.
 */
import type { Scene } from "./scene";

/** texels a side (a power of two), and the squares it is filled in by */
const N = 256, SQ = 16, M = N / SQ;
/** how far off the shader draws the edge (m): inside this the map is always right */
export const SHORE_FAR = 104;

export class Shore {
  readonly tex: WebGLTexture;
  /** which square of the land each square of the map holds */
  private has = new Int32Array(M * M * 2).fill(1 << 30);
  private px = new Uint8Array(SQ * SQ * 4);
  constructor(private gl: WebGL2RenderingContext, private S: Scene) {
    this.tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(N * N * 4));
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.REPEAT);
  }
  /** fill in what is missing round (x, z), for up to about `ms` */
  update(x: number, z: number, ms: number) {
    const t0 = performance.now(), ci = Math.floor(x / SQ), cj = Math.floor(z / SQ), R = M / 2 - 1, todo: [number, number, number][] = [];
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const o = ((j & (M - 1)) * M + (i & (M - 1))) * 2; if (this.has[o] !== i || this.has[o + 1] !== j) todo.push([i, j, Math.max(Math.abs(i - ci), Math.abs(j - cj))]);
    }
    if (!todo.length) return;
    todo.sort((a, b) => a[2] - b[2]);
    const { gl, px } = this; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (const [i, j] of todo) {
      for (let b = 0, o = 0; b < SQ; b++) for (let a = 0; a < SQ; a++, o += 4) {
        const s = this.S.shore!(i * SQ + a + 0.5, j * SQ + b + 0.5);
        px[o] = Math.max(0, Math.min(255, Math.round((s.h + 4) * 50))); px[o + 1] = s.sea ? 255 : 0; px[o + 2] = Math.round(127.5 + 127 * s.fx); px[o + 3] = Math.round(127.5 + 127 * s.fz);
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (i & (M - 1)) * SQ, (j & (M - 1)) * SQ, SQ, SQ, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const o = ((j & (M - 1)) * M + (i & (M - 1))) * 2; this.has[o] = i; this.has[o + 1] = j;
      if (performance.now() - t0 > ms) break;
    }
  }
}

/** GLSL for the water shader (with SHORE defined): the foam of the edge and the running of a river, laid over `col` */
export const SHORE_GLSL = `
uniform sampler2D uShore;
void shoreline(inout vec3 col, inout float alpha, vec2 q, float t, float dist, float sh, float up) {
  float seen = 1.0 - smoothstep(${(SHORE_FAR * 0.6).toFixed(1)}, ${SHORE_FAR.toFixed(1)}, dist);
  if (seen <= 0.0) return;
  vec4 s = texture(uShore, q / ${N.toFixed(1)});
  float deep = 4.0 + up - s.r * 5.1; // (how much water stands here)
  float white = 0.0; vec2 run = (s.ba * 255.0 - 127.5) / 127.0; float fast = length(run);
  float bits = vnoise(q * 2.6 + t * vec2(0.12, -0.08)) * 0.62 + vnoise(q * 6.3 - t * vec2(0.1, 0.15)) * 0.38;
  if (s.g > 0.02) { // the sea: lines of foam that come in one after another, thin out and die on the sand
    float wob = vnoise(q * 0.11) * 5.0 + vnoise(q * 0.37) * 1.4, ph = deep * 4.4 + t * 0.62 + wob, line = fract(ph / 6.2832);
    float crest = smoothstep(0.62, 0.97, line) * (1.0 - smoothstep(0.97, 1.0, line));
    float near = 1.0 - smoothstep(0.35, 1.7, deep);
    white += crest * near * smoothstep(0.3, 0.62, bits + near * 0.22) * s.g;
    white += (1.0 - smoothstep(0.02, 0.17 + 0.07 * sin(t * 0.62 + wob), deep)) * smoothstep(0.22, 0.5, bits + 0.12) * s.g; // the lace at the very edge
  }
  float fresh = 1.0 - s.g;
  if (fresh > 0.02) {
    white += (1.0 - smoothstep(0.03, 0.12, deep)) * smoothstep(0.42, 0.66, bits) * 0.55 * fresh; // still water: a thin broken line
    if (fast > 0.03) { // a river: long streaks that slide down it, white where it runs shallow
      // (the pattern is carried along the flow for a while, then begun afresh; two of them take turns, so neither is seen to jump)
      float a = fract(t * 0.23), b = fract(t * 0.23 + 0.5); vec2 c = q * vec2(1.35, 1.35);
      float s1 = vnoise(c - run * a * 6.0) * 0.6 + vnoise(c * 2.6 - run * a * 15.6 + 3.0) * 0.4, s2 = vnoise(c + 7.3 - run * b * 6.0) * 0.6 + vnoise(c * 2.6 + 11.0 - run * b * 15.6) * 0.4;
      float streak = mix(s1, s2, abs(a * 2.0 - 1.0));
      col = mix(col, col * 1.32 + vec3(0.02, 0.035, 0.035) * uDay, smoothstep(0.5, 0.72, streak) * min(fast * 1.3, 1.0) * 0.6 * seen);
      white += smoothstep(0.6, 0.78, streak + 0.16 * (1.0 - smoothstep(0.2, 0.9, deep))) * (1.0 - smoothstep(0.25, 1.1, deep)) * min(fast * 5.0, 1.0) * 0.8;
    }
  }
  // clear in the shallows: the bed shows through, and the edge is no hard line
  alpha *= mix(1.0, smoothstep(-0.03, 0.4, deep) * 0.75 + 0.25, seen);
  white = clamp(white, 0.0, 1.0) * seen * (1.0 - uIce * 0.7);
  col = mix(col, vec3(0.92, 0.96, 0.97) * (0.55 + 0.6 * sh) * mix(0.1, 1.0, uDay) * mix(vec3(1.0), vec3(1.1, 0.8, 0.72), uDusk * 0.6), white * 0.92);
  alpha = max(alpha, white * 0.95);
}
`;
