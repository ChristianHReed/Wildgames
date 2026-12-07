/**
 * WebGL2 app for the farm world.
 * - One mesh per 4 m chunk (7 floats/vertex from `faces`), culled against the view; the shader still takes an
 *   instance placement (x, y, z, yaw, scale), here always identity.
 * - Flat normals from screen-space derivatives (the vertex format carries no normals).
 * - Sun shadow map with 3x3 PCF, hemisphere ambient, distance fog.
 * Two views: first-person walking (default) and the orbit overview (?view=orbit, F, or the button).
 * Walk: WASD/Space/Shift + mouse look (pointer lock). Left button breaks, right button places; hold it and look
 * around to stretch the piece across the face; wheel (while holding) or Q/E sets its depth; [ ] the grid size.
 * Touch: left thumb joystick, right thumb looks; tap breaks or places; hold still, then look around, to stretch.
 * Overview: drag to orbit, right-drag / shift-drag to pan, wheel or pinch to zoom. URL: ?yaw=&pitch=&dist=&tx=&tz=
 */
import { World, FLOORS, PALETTE, ghostMesh, type Chunk, type Hit, type Region } from "./world";
import { Player } from "./player";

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
  o = vec4(mix(col, uSky, f * 0.85), vCol.a);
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

type Draw = { vao: WebGLVertexArrayObject; vb: WebGLBuffer; count: number; box: number[] };
const ID = new Float32Array([0, 0, 0, 0, 1]);

function main() {
  const canvas = document.querySelector("canvas")!, hud = document.getElementById("hud")!;
  const gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true })!;
  if (!gl) { hud.textContent = "WebGL2 not available"; return; }
  const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
  let floorIx = Math.max(0, FLOORS.indexOf(num("floor", FLOORS[0]!)));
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
    return { vao, vb, count: mesh.length / 7, box };
  };
  const setMesh = (d: Draw, mesh: Float32Array) => { gl.bindBuffer(gl.ARRAY_BUFFER, d.vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW); d.count = mesh.length / 7; };
  let draws = new Map<Chunk, Draw>();
  const debrisDraw = makeDraw(new Float32Array(0), []), ghostDraw = makeDraw(new Float32Array(0), []);
  let shadowDirty = true;
  const sync = () => {
    for (const ch of world.dirty) {
      const d = draws.get(ch), m = ch.m;
      if (d) { setMesh(d, ch.mesh); d.box[4] = m.oy + m.ny * m.u; }
      else draws.set(ch, makeDraw(ch.mesh, [m.ox, m.oy, m.oz, m.ox + m.nx * m.u, m.oy + m.ny * m.u, m.oz + m.nz * m.u]));
    }
    if (world.dirty.size) shadowDirty = true;
    world.dirty.clear();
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
  const center = [0, 0, 0];
  const lightM = mul(ortho(-52, 52, -52, 52, 1, 160), lookAt(center.map((c, i) => c + sunDir[i]! * 80), center, [0, 1, 0]));
  const sky = [0.68, 0.82, 0.93];

  // ── state ──
  const cam = { yaw: num("yaw", 0.72), pitch: num("pitch", 0.42), dist: num("dist", 30), tx: num("tx", 6), tz: num("tz", 1) };
  let player = new Player(world, { x: 0, y: 0.2, z: 9, yaw: 0 });
  let mode: "walk" | "orbit" = q.get("view") === "orbit" ? "orbit" : "walk";
  let color = 0, tool: "break" | "place" = "break", thick = 1, visible = 0;
  /** a place or break in progress: anchored on a face, stretched by where you look */
  let draft: { kind: "place" | "break"; hit: Hit; aim: [number, number, number] | null; stretched: boolean } | null = null;
  const inp = { fwd: 0, right: 0, jump: false, run: false };

  /** frustum test for a chunk's box (planes from the view-projection rows) */
  const inView = (vp: M4, b: number[]) => {
    for (let p = 0; p < 6; p++) {
      const r = p >> 1, s = p & 1 ? -1 : 1;
      const a = vp[3]! + s * vp[r]!, bb = vp[7]! + s * vp[4 + r]!, c = vp[11]! + s * vp[8 + r]!, d = vp[15]! + s * vp[12 + r]!;
      if (a * (a > 0 ? b[3]! : b[0]!) + bb * (bb > 0 ? b[4]! : b[1]!) + c * (c > 0 ? b[5]! : b[2]!) + d < 0) return false;
    }
    return true;
  };

  const render = () => {
    const w = Math.round(canvas.clientWidth * devicePixelRatio), h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.enable(gl.DEPTH_TEST);
    if (shadowDirty) { // the world only changes on an edit, so the shadow map is kept until then
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      gl.useProgram(shadow); gl.uniformMatrix4fv(gl.getUniformLocation(shadow, "uLight"), false, lightM);
      for (const d of draws.values()) if (d.count) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); }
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
    visible = 0;
    for (const d of draws.values()) if (d.count && inView(vp, d.box)) { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, d.count, 1); visible += d.count / 3; }
    if (debrisDraw.count) { gl.bindVertexArray(debrisDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, debrisDraw.count, 1); }
    if (ghostDraw.count && mode === "walk") {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.bindVertexArray(ghostDraw.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, ghostDraw.count, 1);
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  };

  // ── editing: a press starts a draft on the face under the cross, looking around stretches it, release commits ──
  const regionOf = (d: NonNullable<typeof draft>) => world.region(d.kind, d.hit, thick, d.stretched ? d.aim : null);
  const begin = (kind: "place" | "break") => {
    if (mode !== "walk") return;
    const hit = world.raycast(player.eye, player.dir);
    draft = hit ? { kind, hit, aim: null, stretched: false } : null;
  };
  const commit = () => {
    if (!draft) return;
    const r = regionOf(draft);
    if (draft.kind === "break") world.breakRegion(r); else world.placeRegion(r, PALETTE[color]!.rgb, player.body);
    draft = null; sync();
  };
  const updateGhost = () => {
    let r: Region | null = null, kind: "place" | "break" = tool;
    if (draft) {
      const a = world.aim(draft.kind, draft.hit, player.eye, player.dir);
      if (a) { draft.aim = a; const base = draft.kind === "place" ? draft.hit.prev : draft.hit.cell; if (a.some((v, k) => v !== base[k])) draft.stretched = true; }
      r = regionOf(draft); kind = draft.kind;
    } else if (mode === "walk") {
      const hit = world.raycast(player.eye, player.dir);
      if (hit) r = world.region(touchy ? tool : "place", hit, thick, null), kind = touchy ? tool : "place";
    }
    if (!r) { if (ghostDraw.count) setMesh(ghostDraw, new Float32Array(0)); return; }
    const box = world.toMetres(r);
    setMesh(ghostDraw, kind === "place" ? ghostMesh(box, PALETTE[color]!.rgb, draft ? 0.6 : 0.3) : ghostMesh(box, [0.9, 0.2, 0.15], draft ? 0.4 : 0.22));
  };

  // ── UI ──
  const $ = (id: string) => document.getElementById(id)!;
  const bar = $("bar"), help = $("help"), viewBtn = $("view"), toolBtn = $("tool"), floorBtn = $("floor"), depthOut = $("depth");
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
    floorBtn.textContent = `Grid ${Math.round(world.u * 100)} cm`;
    depthOut.textContent = `Depth ${thick} (${(thick * world.u * 100).toFixed(0)} cm)`;
    help.innerHTML = mode !== "walk" ? "Drag to orbit · right-drag to pan · scroll or pinch to zoom"
      : touchy ? "Left thumb: move · right thumb: look · tap: " + (tool === "break" ? "break" : "place") + " · hold, then look around: stretch"
      : document.pointerLockElement ? "WASD · Space · Shift run · left: break, right: place (hold and look to stretch) · wheel or Q/E: depth · 1–7: colour · [ ]: grid · F: overview"
      : "Click to play";
  };
  setTool("break");
  const setDepth = (n: number) => { thick = Math.max(1, Math.min(Math.round(4 / world.u), n)); refresh(); };
  const setFloor = (ix: number) => {
    if (ix === floorIx || ix < 0 || ix >= FLOORS.length) return;
    floorIx = ix; hud.textContent = "Rebuilding the world…"; draft = null;
    setTimeout(() => { // let the message paint first
      const pos = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch }, edits = world.edits;
      for (const d of draws.values()) { gl.deleteBuffer(d.vb); gl.deleteVertexArray(d.vao); }
      world = new World(FLOORS[ix], undefined, edits); world.edits = edits;
      draws = new Map(); sync();
      player = new Player(world, { x: 0, y: 0.2, z: 9, yaw: 0 }); Object.assign(player, pos);
      for (let t = 0; t < 60 && player.stuck(); t++) player.y += world.u; // edits can land on the player
      thick = Math.max(1, Math.round((thick * FLOORS[floorIx === 0 ? 1 : 0]!) / world.u)); setDepth(thick);
      api.world = world; api.player = player;
    }, 30);
  };
  viewBtn.addEventListener("click", (e) => { e.stopPropagation(); mode = mode === "walk" ? "orbit" : "walk"; if (mode === "orbit") document.exitPointerLock?.(); refresh(); });
  toolBtn.addEventListener("click", (e) => { e.stopPropagation(); setTool(tool === "break" ? "place" : "break"); refresh(); });
  floorBtn.addEventListener("click", (e) => { e.stopPropagation(); setFloor((floorIx + 1) % FLOORS.length); });
  $("thinner").addEventListener("click", (e) => { e.stopPropagation(); setDepth(thick - 1); });
  $("thicker").addEventListener("click", (e) => { e.stopPropagation(); setDepth(thick + 1); });
  document.addEventListener("pointerlockchange", () => { if (!document.pointerLockElement) draft = null; refresh(); });

  // keyboard
  const keys = new Set<string>();
  addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyF") { mode = mode === "walk" ? "orbit" : "walk"; if (mode === "orbit") document.exitPointerLock?.(); refresh(); }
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
  const stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }, look = { id: -1, x: 0, y: 0, moved: 0, t: 0 };
  const knob = $("knob"), base = $("base");
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("pointerdown", (e) => {
    if (mode === "walk") {
      if (e.pointerType === "mouse") {
        if (!document.pointerLockElement) { canvas.requestPointerLock?.(); return; }
        begin(e.button === 2 ? "place" : "break"); return;
      }
      canvas.setPointerCapture(e.pointerId);
      if (e.clientX < innerWidth / 2 && stick.id < 0) {
        Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
        base.style.display = "block"; base.style.left = e.clientX + "px"; base.style.top = e.clientY + "px"; knob.style.transform = "";
      } else if (look.id < 0) {
        Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: e.timeStamp });
        clearTimeout(holdTimer); // holding still starts a stretch; looking around then drags it
        holdTimer = window.setTimeout(() => { if (look.id >= 0 && look.moved < 12) { begin(tool); navigator.vibrate?.(15); } }, 280);
      }
      return;
    }
    canvas.setPointerCapture(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { drag = null; pinch = spread(); } else drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey };
  });
  const lift = (e: PointerEvent) => {
    if (mode === "walk" && e.pointerType === "mouse") { if (draft && e.type === "pointerup") commit(); return; }
    if (e.pointerId === stick.id) { stick.id = -1; stick.dx = stick.dy = 0; base.style.display = "none"; }
    if (e.pointerId === look.id) {
      clearTimeout(holdTimer);
      if (draft) commit();
      else if (look.moved < 12 && e.timeStamp - look.t < 400) { begin(tool); commit(); } // a short, still touch is a tap
      look.id = -1;
    }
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
    if (touches.size === 2 && pinch) { const d = spread(); cam.dist = Math.max(4, Math.min(120, cam.dist * (pinch / d))); pinch = d; return; }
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
    cam.dist = Math.max(4, Math.min(120, cam.dist * Math.exp(e.deltaY * 0.001)));
  }, { passive: false });
  let jumpHeld = false;
  $("jump").addEventListener("pointerdown", (e) => { e.stopPropagation(); jumpHeld = true; });
  $("jump").addEventListener("pointerup", () => (jumpHeld = false));
  $("jump").addEventListener("pointerleave", () => (jumpHeld = false));

  // ── loop ──
  let frames = 0, last = performance.now(), fps = 0, prev = performance.now();
  const loop = () => {
    const t = performance.now(), dt = Math.min(0.05, (t - prev) / 1000); prev = t;
    if (mode === "walk") {
      inp.fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - stick.dy;
      inp.right = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0) + stick.dx;
      inp.jump = keys.has("Space") || jumpHeld; inp.run = keys.has("ShiftLeft") || keys.has("ShiftRight") || Math.hypot(stick.dx, stick.dy) > 0.95;
      player.update(dt, inp);
      updateGhost();
    }
    if (world.debris.bits.length) { world.debris.step(dt); setMesh(debrisDraw, world.debris.mesh().floats); }
    else if (debrisDraw.count) setMesh(debrisDraw, new Float32Array(0));
    render(); frames++;
    if (t - last > 500) { fps = (frames * 1000) / (t - last); frames = 0; last = t; }
    const s = world.stats();
    hud.textContent = `${s.chunks} chunks · ${s.boxes.toLocaleString()} boxes · ${Math.round(s.tris).toLocaleString()} tris (${Math.round(visible).toLocaleString()} in view) · grid ${s.floorCm} cm · built in ${s.buildMs} ms${fps ? ` · ${fps.toFixed(0)} fps` : ""}`;
    requestAnimationFrame(loop);
  };

  refresh();
  render();
  const api = { world, player, begin, commit, updateGhost, setFloor, setDepth, get draft() { return draft; },
    setMode: (m: "walk" | "orbit") => { mode = m; refresh(); },
    step: (s: number, i: Partial<typeof inp>) => { for (let k = 0; k < s * 60; k++) player.update(1 / 60, { ...inp, fwd: 0, right: 0, jump: false, run: false, ...i }); updateGhost(); render(); } };
  Object.assign(window, { __farm: api, __ready: true });
  requestAnimationFrame(loop);
}

main();
