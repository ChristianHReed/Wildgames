/**
 * Minimal WebGL2 viewer for the farm scene.
 * - One VBO per model (7 floats/vertex from `faces`), drawn instanced with (x, y, z, yaw, scale) per instance,
 *   using the same placement maths as voxelcore's `faces`.
 * - Flat normals from screen-space derivatives (the vertex format carries no normals).
 * - Sun shadow map with 3x3 PCF, hemisphere ambient, distance fog.
 * Two views: first-person walking (default) and the orbit overview (?view=orbit, F, or the button).
 * Walk: WASD/Space/Shift + mouse look (pointer lock), left click breaks, right click places a block.
 * Touch: left thumb joystick, right thumb looks, tap acts at the cross; buttons for jump, tool and view.
 * Overview: drag to orbit, right-drag / shift-drag to pan, wheel or pinch to zoom. URL: ?yaw=&pitch=&dist=&tx=&tz=
 */
import { buildFarm, stats } from "./farm-scene";
import { World, PALETTE, cubeMesh, type Inst } from "./world";
import { Player } from "./player";
import type { Placement } from "../voxelcore";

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

type Draw = { vao: WebGLVertexArrayObject; vb: WebGLBuffer; ib: WebGLBuffer; count: number; n: number };

function main() {
  const canvas = document.querySelector("canvas")!, hud = document.getElementById("hud")!;
  const gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true })!;
  if (!gl) { hud.textContent = "WebGL2 not available"; return; }
  const scene = buildFarm(), st = stats(scene), world = new World(scene);

  // ── GPU buffers: one VAO per mesh, each drawn instanced with (x, y, z, yaw, scale) ──
  const makeDraw = (mesh: Float32Array, inst: Float32Array, dynamic = false): Draw => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const vb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    const ib = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 20, 0); gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 20, 16); gl.vertexAttribDivisor(3, 1);
    gl.bindVertexArray(null);
    return { vao, vb, ib, count: mesh.length / 7, n: inst.length / 5 };
  };
  const setInst = (d: Draw, inst: Float32Array) => { gl.bindBuffer(gl.ARRAY_BUFFER, d.ib); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.DYNAMIC_DRAW); d.n = inst.length / 5; };
  const setMesh = (d: Draw, mesh: Float32Array) => { gl.bindBuffer(gl.ARRAY_BUFFER, d.vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW); d.count = mesh.length / 7; };
  const instData = (ps: Placement[]) => { const a = new Float32Array(ps.length * 5); ps.forEach((p, i) => a.set([p.x, p.y, p.z, p.yaw, p.scale ?? 1], i * 5)); return a; };

  const shared = new Map(scene.models.filter((m) => m.mesh.length).map((m) => [m, makeDraw(m.mesh, instData(m.instances))]));
  const own = new Map<Inst, Draw>();
  const blockDraws = PALETTE.map((p) => makeDraw(cubeMesh(p.rgb), new Float32Array(0)));
  const debrisDraw = makeDraw(new Float32Array(0), new Float32Array([0, 0, 0, 0, 1]), true);
  const allDraws = () => [...shared.values(), ...own.values(), ...blockDraws];
  let shadowDirty = true;
  const sync = () => {
    for (const sm of world.dirtyModels) setInst(shared.get(sm)!, instData(sm.instances));
    for (const inst of world.dirtyInsts) {
      const d = own.get(inst);
      if (d) setMesh(d, inst.mesh!); else own.set(inst, makeDraw(inst.mesh!, instData([inst.at])));
    }
    if (world.blocksDirty) world.blockInstances().forEach((a, i) => setInst(blockDraws[i]!, a));
    if (world.dirtyModels.size || world.dirtyInsts.size || world.blocksDirty) shadowDirty = true;
    world.dirtyModels.clear(); world.dirtyInsts.clear(); world.blocksDirty = false;
  };
  sync();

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

  // ── camera modes ──
  const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
  const cam = { yaw: num("yaw", 0.72), pitch: num("pitch", 0.42), dist: num("dist", 30), tx: num("tx", 6), tz: num("tz", 1) };
  const player = new Player(world, { x: 0, y: 0.2, z: 9, yaw: 0 });
  let mode: "walk" | "orbit" = q.get("view") === "orbit" ? "orbit" : "walk";
  let color = 0, tool: "break" | "place" = "break";
  const inp = { fwd: 0, right: 0, jump: false, run: false };

  const render = () => {
    const w = Math.round(canvas.clientWidth * devicePixelRatio), h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.enable(gl.DEPTH_TEST);
    if (shadowDirty) { // the world only changes when something is broken or placed, so the shadow map is kept until then
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.useProgram(shadow); gl.uniformMatrix4fv(gl.getUniformLocation(shadow, "uLight"), false, lightM);
      for (const d of allDraws()) if (d.n && d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, d.n); }
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true);
      shadowDirty = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    gl.clearColor(sky[0]!, sky[1]!, sky[2]!, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let eye: number[], vp: M4;
    if (mode === "walk") {
      eye = player.eye; const d = player.dir;
      vp = mul(persp(1.15, w / h, 0.05, 400), lookAt(eye, [eye[0]! + d[0]!, eye[1]! + d[1]!, eye[2]! + d[2]!]));
    } else {
      eye = [cam.tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist, Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist];
      vp = mul(persp(0.9, w / h, 0.2, 400), lookAt(eye, [cam.tx, 1, cam.tz]));
    }
    gl.useProgram(main);
    const U = (n: string) => gl.getUniformLocation(main, n);
    gl.uniformMatrix4fv(U("uVP"), false, vp); gl.uniformMatrix4fv(U("uLight"), false, lightM);
    gl.uniform3fv(U("uSun"), sunDir); gl.uniform3fv(U("uEye"), eye); gl.uniform3fv(U("uSky"), sky); gl.uniform1f(U("uTexel"), 1 / SM);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(U("uShadow"), 0);
    for (const d of allDraws()) if (d.n && d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, d.n); }
    if (debrisDraw.count) { gl.bindVertexArray(debrisDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, debrisDraw.count, 1); }
    gl.bindVertexArray(null);
  };

  // ── interaction ──
  const act = (which: "break" | "place") => {
    if (mode !== "walk") return;
    const hit = world.raycast(player.eye, player.dir);
    if (!hit) return;
    if (which === "break") world.break(hit); else world.place(hit, color, player.body);
    sync();
  };

  // ── UI ──
  const $ = (id: string) => document.getElementById(id)!;
  const bar = $("bar"), help = $("help"), touchUI = $("touch"), viewBtn = $("view"), toolBtn = $("tool");
  const touchy = matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
  PALETTE.forEach((p, i) => {
    const b = document.createElement("button"); b.title = p.name; b.textContent = String(i + 1);
    b.style.background = `rgb(${p.rgb.map((v) => Math.round(v * 255)).join(",")})`;
    b.addEventListener("click", (e) => { e.stopPropagation(); color = i; if (touchy) setTool("place"); refresh(); });
    bar.appendChild(b);
  });
  const setTool = (t: "break" | "place") => { tool = t; toolBtn.textContent = t === "break" ? "⛏ Break" : "🧱 Place"; };
  const refresh = () => {
    [...bar.children].forEach((b, i) => b.classList.toggle("on", i === color));
    document.body.classList.toggle("walk", mode === "walk"); document.body.classList.toggle("touchy", touchy);
    viewBtn.textContent = mode === "walk" ? "Overview" : "Walk";
    help.innerHTML = mode !== "walk" ? "Drag to orbit · right-drag to pan · scroll or pinch to zoom"
      : touchy ? "Left thumb: move · right thumb: look · tap: " + (tool === "break" ? "break" : "place") + " at the cross"
      : document.pointerLockElement ? "WASD move · Space jump · Shift run · left click break · right click place · 1–7 or wheel: block · F overview · Esc: mouse"
      : "Click to play";
  };
  setTool("break");
  viewBtn.addEventListener("click", (e) => { e.stopPropagation(); mode = mode === "walk" ? "orbit" : "walk"; if (mode === "orbit") document.exitPointerLock?.(); refresh(); });
  toolBtn.addEventListener("click", (e) => { e.stopPropagation(); setTool(tool === "break" ? "place" : "break"); refresh(); });
  document.addEventListener("pointerlockchange", refresh);

  // keyboard
  const keys = new Set<string>();
  addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyF") { mode = mode === "walk" ? "orbit" : "walk"; if (mode === "orbit") document.exitPointerLock?.(); refresh(); }
    const n = Number(e.key); if (n >= 1 && n <= PALETTE.length) { color = n - 1; refresh(); }
    if (e.code === "Space") e.preventDefault();
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  // mouse: walk mode uses pointer lock; orbit mode drags
  let drag: { x: number; y: number; pan: boolean } | null = null;
  const touches = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  const spread = () => { const [a, b] = [...touches.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  // touch walk: left half is a joystick, right half looks; a short tap on the right acts
  const stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }, look = { id: -1, x: 0, y: 0, moved: 0, t: 0 };
  const knob = $("knob"), base = $("base");
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    if (mode === "walk") {
      if (e.pointerType === "mouse") {
        if (!document.pointerLockElement) { canvas.requestPointerLock?.(); return; }
        act(e.button === 2 ? "place" : "break"); return;
      }
      canvas.setPointerCapture(e.pointerId);
      if (e.clientX < innerWidth / 2 && stick.id < 0) {
        Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
        base.style.display = "block"; base.style.left = e.clientX + "px"; base.style.top = e.clientY + "px"; knob.style.transform = "";
      } else if (look.id < 0) Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: e.timeStamp });
      return;
    }
    canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { drag = null; pinch = spread(); } else drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
  });
  const lift = (e: PointerEvent) => {
    if (e.pointerId === stick.id) { stick.id = -1; stick.dx = stick.dy = 0; base.style.display = "none"; }
    if (e.pointerId === look.id) { if (look.moved < 12 && e.timeStamp - look.t < 400) act(tool); look.id = -1; } // a short, still touch is a tap
    touches.delete(e.pointerId); drag = null; pinch = 0;
  };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("pointermove", (e) => {
    if (mode === "walk") {
      if (e.pointerType === "mouse") {
        if (document.pointerLockElement) { player.yaw -= e.movementX * 0.0025; player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - e.movementY * 0.0025)); }
        return;
      }
      if (e.pointerId === stick.id) {
        let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy), m = 50;
        if (l > m) { dx *= m / l; dy *= m / l; }
        stick.dx = dx / m; stick.dy = dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`;
      } else if (e.pointerId === look.id) {
        const dx = e.clientX - look.x, dy = e.clientY - look.y; look.x = e.clientX; look.y = e.clientY; look.moved += Math.abs(dx) + Math.abs(dy);
        player.yaw -= dx * 0.006; player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - dy * 0.006));
      }
      return;
    }
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2 && pinch) { const d = spread(); cam.dist = Math.max(4, Math.min(120, cam.dist * (pinch / d))); pinch = d; dirty = true; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { const k = cam.dist * 0.0015, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); cam.tx -= (dx * c - dy * s) * k; cam.tz -= (-dx * s - dy * c) * k; }
    else { cam.yaw -= dx * 0.005; cam.pitch = Math.max(0.05, Math.min(1.5, cam.pitch + dy * 0.005)); }
    dirty = true;
  });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (mode === "walk") { color = (color + (e.deltaY > 0 ? 1 : PALETTE.length - 1)) % PALETTE.length; refresh(); return; }
    cam.dist = Math.max(4, Math.min(120, cam.dist * Math.exp(e.deltaY * 0.001))); dirty = true;
  }, { passive: false });
  let jumpHeld = false;
  $("jump").addEventListener("pointerdown", (e) => { e.stopPropagation(); jumpHeld = true; });
  $("jump").addEventListener("pointerup", () => (jumpHeld = false));
  $("jump").addEventListener("pointerleave", () => (jumpHeld = false));
  addEventListener("resize", () => (dirty = true));

  // ── loop ──
  let dirty = true, frames = 0, last = performance.now(), fps = 0, prev = performance.now();
  const loop = () => {
    const t = performance.now(), dt = Math.min(0.05, (t - prev) / 1000); prev = t;
    if (mode === "walk") {
      inp.fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - stick.dy;
      inp.right = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + stick.dx;
      inp.jump = keys.has("Space") || jumpHeld; inp.run = keys.has("ShiftLeft") || keys.has("ShiftRight") || Math.hypot(stick.dx, stick.dy) > 0.95;
      player.update(dt, inp);
      dirty = true;
    }
    if (world.debris.bits.length) {
      world.debris.step(dt); const m = world.debris.mesh(); setMesh(debrisDraw, m.floats); dirty = true;
    } else if (debrisDraw.count) { setMesh(debrisDraw, new Float32Array(0)); dirty = true; }
    if (dirty) { render(); dirty = false; frames++; }
    if (t - last > 500) { fps = (frames * 1000) / (t - last); frames = 0; last = t; }
    hud.textContent = `${draws()} meshes · ${st.uniqueTris.toLocaleString()} unique tris · ${st.drawnTris.toLocaleString()} drawn · built in ${st.buildMs} ms${fps ? ` · ${fps.toFixed(0)} fps` : ""}`;
    requestAnimationFrame(loop);
  };
  const draws = () => shared.size + own.size;

  refresh();
  render(); dirty = false;
  const api = { world, player, act, setMode: (m: "walk" | "orbit") => { mode = m; refresh(); }, step: (s: number, i: Partial<typeof inp>) => { for (let k = 0; k < s * 60; k++) player.update(1 / 60, { ...inp, fwd: 0, right: 0, jump: false, run: false, ...i }); render(); } };
  Object.assign(window, { __stats: st, __farm: api, __ready: true });
  requestAnimationFrame(loop);
}

main();
