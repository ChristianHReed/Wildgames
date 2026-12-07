/**
 * Minimal WebGL2 viewer for the farm scene.
 * - One VBO per model (7 floats/vertex from `faces`), drawn instanced with (x, y, z, yaw, scale) per instance,
 *   using the same placement maths as voxelcore's `faces`.
 * - Flat normals from screen-space derivatives (the vertex format carries no normals).
 * - Sun shadow map with 3x3 PCF, hemisphere ambient, distance fog.
 * Drag to orbit, right-drag / shift-drag to pan, wheel or pinch to zoom. URL: ?yaw=&pitch=&dist=&tx=&tz=
 */
import { buildFarm, stats } from "./farm-scene";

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

const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aCol;
layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uVP; uniform mat4 uLight;
out vec3 vW; out vec4 vCol; out vec4 vL;
void main(){
  float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
  vec3 w = iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
  vW = w; vCol = aCol; vL = uLight * vec4(w, 1.0); gl_Position = uVP * vec4(w, 1.0);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec4 vCol; in vec4 vL;
uniform vec3 uSun; uniform vec3 uEye; uniform vec3 uSky; uniform sampler2DShadow uShadow; uniform float uTexel;
out vec4 o;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 L = vL.xyz / vL.w * 0.5 + 0.5;
  float ndl = max(dot(n, uSun), 0.0), sh = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) sh += texture(uShadow, vec3(L.xy + vec2(x, y) * uTexel, L.z - 0.0008));
  sh /= 9.0;
  vec3 base = pow(vCol.rgb, vec3(2.2));
  vec3 amb = mix(vec3(0.20, 0.17, 0.13), vec3(0.36, 0.42, 0.52), 0.5 + 0.5 * n.y) * (0.85 + 0.15 * abs(n.x));
  vec3 lit = base * (amb + vec3(1.0, 0.92, 0.78) * 1.75 * ndl * sh);
  vec3 col = pow(lit / (lit + 0.85) * 1.85, vec3(1.0 / 2.2));
  float d = length(vW - uEye), f = 1.0 - exp(-pow(d * 0.011, 2.0));
  o = vec4(mix(col, uSky, f * 0.85), 1.0);
}`;
const SVS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=2) in vec4 iAt; layout(location=3) in float iScale;
uniform mat4 uLight;
void main(){ float c = cos(iAt.w), s = sin(iAt.w); vec3 p = aPos * iScale;
  gl_Position = uLight * vec4(iAt.xyz + vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c), 1.0); }`;
const SFS = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;

function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
  return p;
}

function main() {
  const canvas = document.querySelector("canvas")!, hud = document.getElementById("hud")!;
  const gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true })!;
  if (!gl) { hud.textContent = "WebGL2 not available"; return; }
  const scene = buildFarm(), st = stats(scene);

  const draws = scene.models.filter((m) => m.instances.length && m.mesh.length).map((m) => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const vb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.mesh, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    const inst = new Float32Array(m.instances.length * 5);
    m.instances.forEach((p, i) => inst.set([p.x, p.y, p.z, p.yaw, p.scale ?? 1], i * 5));
    const ib = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(3, 1);
    return { vao, count: m.mesh.length / 7, n: m.instances.length };
  });
  gl.bindVertexArray(null);

  const main = program(gl, VS, FS), shadow = program(gl, SVS, SFS);
  const SM = 4096, depth = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const fbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const sunDir = (() => { const v = [0.55, 0.75, 0.38], l = Math.hypot(...v); return v.map((x) => x / l); })();
  const center = [4, 0, 2];
  const lightM = mul(ortho(-42, 42, -42, 42, 1, 140), lookAt(center.map((c, i) => c + sunDir[i]! * 70), center, [0, 1, 0]));
  const sky = [0.68, 0.82, 0.93];

  const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
  const cam = { yaw: num("yaw", 0.72), pitch: num("pitch", 0.42), dist: num("dist", 30), tx: num("tx", 6), tz: num("tz", 1) };
  let dirty = true, frames = 0, last = performance.now(), fps = 0;

  const render = () => {
    const w = canvas.clientWidth * devicePixelRatio, h = canvas.clientHeight * devicePixelRatio;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.enable(gl.DEPTH_TEST);
    // shadow pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    gl.useProgram(shadow); gl.uniformMatrix4fv(gl.getUniformLocation(shadow, "uLight"), false, lightM);
    for (const d of draws) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, d.n); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
    // main pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    gl.clearColor(sky[0]!, sky[1]!, sky[2]!, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const eye = [cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist];
    const vp = mul(persp(0.9, w / h, 0.2, 400), lookAt(eye, [cam.tx, 1, cam.tz]));
    gl.useProgram(main);
    const U = (n: string) => gl.getUniformLocation(main, n);
    gl.uniformMatrix4fv(U("uVP"), false, vp); gl.uniformMatrix4fv(U("uLight"), false, lightM);
    gl.uniform3fv(U("uSun"), sunDir); gl.uniform3fv(U("uEye"), eye); gl.uniform3fv(U("uSky"), sky); gl.uniform1f(U("uTexel"), 1 / SM);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(U("uShadow"), 0);
    for (const d of draws) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, d.n); }
    gl.bindVertexArray(null);
  };

  const loop = () => {
    if (dirty) { render(); dirty = false; frames++; }
    const t = performance.now();
    if (t - last > 500) { fps = (frames * 1000) / (t - last); frames = 0; last = t; }
    hud.textContent = `farm scene · ${draws.length} meshes · ${st.uniqueTris.toLocaleString()} unique tris · ${st.drawnTris.toLocaleString()} drawn · built in ${st.buildMs} ms${fps ? ` · ${fps.toFixed(0)} fps while moving` : ""}`;
    requestAnimationFrame(loop);
  };

  // one pointer orbits (right button or shift pans); two touches pinch to zoom
  let drag: { x: number; y: number; pan: boolean } | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { drag = null; pinch = spread(); } else drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
  });
  const lift = (e: PointerEvent) => { touches.delete(e.pointerId); drag = null; pinch = 0; };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointermove", (e) => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && pinch) { const d = spread(); cam.dist = Math.max(4, Math.min(120, cam.dist * (pinch / d))); pinch = d; dirty = true; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { const k = cam.dist * 0.0015, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); cam.tx -= (dx * c - dy * s) * k; cam.tz -= (-dx * s - dy * c) * k; }
    else { cam.yaw -= dx * 0.005; cam.pitch = Math.max(0.05, Math.min(1.5, cam.pitch + dy * 0.005)); }
    dirty = true;
  });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.max(4, Math.min(120, cam.dist * Math.exp(e.deltaY * 0.001))); dirty = true; }, { passive: false });
  addEventListener("resize", () => (dirty = true));

  render(); dirty = false;
  (window as unknown as { __ready: boolean; __stats: unknown }).__stats = st;
  (window as unknown as { __ready: boolean }).__ready = true;
  requestAnimationFrame(loop);
}

main();
