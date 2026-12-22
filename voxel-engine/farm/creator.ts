/**
 * The character creator: the first thing a new player sees. Name your islander, pick a man or a woman, young or old,
 * one of three outfits, skin, hair, facial hair and face, then save and set sail into the world. It opens again from
 * the ☰ menu (🧑 My character) to change any of it later.
 *
 * The character turns on a little stage of its own (a small WebGL2 canvas with a soft sun), posed by the same
 * Character code as in the world, so what you see is what you get. Drag it to turn it; Face zooms in on the head.
 */
import { Character } from "./character";
import {
  OUTFITS, SKINS, HAIR_COLOURS, HAIRS, BEARDS, EYES, BROWS, NOSES, LIPS, DEFAULT_LOOK,
  baseLook, randomLook, savedLook, saveLook, describe, type Look, type RGB, type Sex, type Age,
} from "./looks";

const CSS = `
#cc{position:fixed;inset:0;z-index:10000;display:flex;font:15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#3b2f25;
  background:linear-gradient(180deg,#bfe3ef 0%,#e7f2df 55%,#f6ead2 100%);touch-action:none;user-select:none;-webkit-user-select:none}
#cc .stage{position:relative;flex:1 1 55%;min-width:0}
#cc canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
#cc .views{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:6px}
#cc .views button,#cc .turn{border:0;border-radius:99px;padding:7px 14px;background:#fffaf0cc;color:#3b2f25;font:inherit;font-weight:600;box-shadow:0 2px 6px #0002}
#cc .views button.on{background:#e8763e;color:#fff}
#cc .badge{position:absolute;left:18px;top:calc(16px + env(safe-area-inset-top,0px));background:#fffaf0d9;border-radius:14px;padding:8px 14px;box-shadow:0 2px 8px #0002}
#cc .badge b{display:block;font-size:20px}
#cc .badge small{opacity:.75}
#cc .panel{flex:0 0 min(430px,45%);overflow-y:auto;background:#fffaf2;box-shadow:-4px 0 18px #0002;padding:18px 18px calc(18px + env(safe-area-inset-bottom,0px));
  touch-action:pan-y;-webkit-overflow-scrolling:touch}
#cc h1{margin:0 0 2px;font-size:22px}
#cc .sub{margin:0 0 14px;opacity:.75}
#cc .sec{margin:12px 0 4px;font-weight:700;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#8a6a4e}
#cc input[type=text]{width:100%;box-sizing:border-box;font:inherit;font-size:17px;padding:10px 12px;border:2px solid #e3d3bd;border-radius:12px;background:#fff;color:#3b2f25;user-select:text;-webkit-user-select:text}
#cc input[type=text]:focus{outline:none;border-color:#e8763e}
#cc .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#cc .seg{display:flex;background:#f0e4d2;border-radius:12px;padding:3px;flex:1}
#cc .seg button{flex:1;border:0;background:none;border-radius:9px;padding:8px 6px;font:inherit;font-weight:600;color:#6b5440}
#cc .seg button.on{background:#fff;color:#3b2f25;box-shadow:0 1px 4px #0002}
#cc .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#cc .cards button{border:2px solid #eadcc8;background:#fff;border-radius:14px;padding:8px 4px;font:inherit;font-weight:600;color:#3b2f25}
#cc .cards button b{display:block;font-size:24px;line-height:1.2}
#cc .cards button.on{border-color:#e8763e;background:#fff3ea}
#cc .sw{display:flex;gap:7px;flex-wrap:wrap}
#cc .sw button{width:32px;height:32px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px #d8c6ae;padding:0}
#cc .sw button.on{box-shadow:0 0 0 3px #e8763e}
#cc .pick{display:flex;align-items:center;gap:6px;flex:1;min-width:0}
#cc .pick span{flex:1;text-align:center;font-weight:600;background:#fff;border:2px solid #eadcc8;border-radius:12px;padding:7px 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#cc .pick button{border:0;background:#f0e4d2;border-radius:10px;width:38px;height:38px;font-size:18px;color:#6b5440;flex:none}
#cc .lbl{width:92px;flex:none;font-weight:600;color:#6b5440}
#cc .line{display:flex;align-items:center;gap:8px;margin:6px 0}
#cc .tog{border:2px solid #eadcc8;background:#fff;border-radius:12px;padding:7px 12px;font:inherit;font-weight:600;color:#6b5440}
#cc .tog.on{border-color:#e8763e;background:#fff3ea;color:#3b2f25}
#cc .foot{position:sticky;bottom:-18px;margin:16px -18px -18px;padding:12px 18px calc(14px + env(safe-area-inset-bottom,0px));background:linear-gradient(#fffaf200,#fffaf2 30%);display:flex;gap:8px}
#cc .dice{border:0;border-radius:14px;padding:12px 14px;background:#f0e4d2;font:inherit;font-weight:700;color:#6b5440}
#cc .go{flex:1;border:0;border-radius:14px;padding:12px;background:#e8763e;color:#fff;font:inherit;font-size:17px;font-weight:700;box-shadow:0 3px 0 #b9572a}
#cc .go:disabled{background:#d9c7b2;box-shadow:none}
#cc .x{position:absolute;right:16px;top:calc(14px + env(safe-area-inset-top,0px));border:0;border-radius:50%;width:38px;height:38px;background:#fffaf0d9;font-size:18px;box-shadow:0 2px 6px #0002}
@media (max-aspect-ratio:1/1){
  #cc{flex-direction:column}
  #cc .stage{flex:0 0 40%}
  #cc .panel{flex:1 1 auto;box-shadow:0 -4px 18px #0002;border-radius:20px 20px 0 0}
  #cc .badge{padding:6px 11px;left:12px}
  #cc .badge b{font-size:16px}
  #cc .badge small{font-size:12px}
}`;

const rgbCss = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;

/** open the creator; resolves with the saved look (first: there is no way out but saving) */
export function openCreator(o: { first: boolean } = { first: false }): Promise<Look> {
  document.getElementById("cc")?.remove();
  if (!document.getElementById("cc-css")) { const st = document.createElement("style"); st.id = "cc-css"; st.textContent = CSS; document.head.appendChild(st); }
  let L: Look = { ...(savedLook() ?? DEFAULT_LOOK) };
  const root = document.createElement("div"); root.id = "cc";
  root.innerHTML = `<div class="stage"><canvas></canvas><div class="badge"><b></b><small></small></div>
    <div class="views"><button data-v="body" class="on">Body</button><button data-v="face">Face</button></div>${o.first ? "" : `<button class="x" aria-label="Close">✕</button>`}</div>
    <div class="panel"></div>`;
  // keep the world (when it runs behind) from seeing these keys, taps and drags
  for (const e of ["keydown", "keyup", "pointerdown", "pointermove", "pointerup", "wheel", "touchstart", "contextmenu"]) root.addEventListener(e, (ev) => ev.stopPropagation());
  document.body.appendChild(root);
  const panel = root.querySelector(".panel") as HTMLElement, canvas = root.querySelector("canvas") as HTMLCanvasElement;
  const stage = makeStage(canvas);
  Object.assign(window, { __creator: { stage, set: (l: Partial<Look>) => { L = { ...L, ...l }; stage.wear(L); badge(); }, view: (v: "body" | "face") => { view = v; } } });
  let view: "body" | "face" = "body";
  root.querySelectorAll<HTMLButtonElement>(".views button").forEach((b) => b.addEventListener("click", () => {
    view = b.dataset.v as "body" | "face"; root.querySelectorAll(".views button").forEach((x) => x.classList.toggle("on", x === b));
  }));
  const badge = () => {
    (root.querySelector(".badge b") as HTMLElement).textContent = L.name.trim() || "Your islander";
    (root.querySelector(".badge small") as HTMLElement).textContent = describe(L);
  };

  return new Promise<Look>((done) => {
    const finish = (save: boolean) => {
      if (save) saveLook({ ...L, name: L.name.trim() });
      stage.stop(); root.remove();
      done(save ? { ...L } : savedLook() ?? DEFAULT_LOOK);
    };
    root.querySelector(".x")?.addEventListener("click", () => finish(false));

    const render = () => {
      const outfits = OUTFITS[L.sex];
      panel.innerHTML = `<h1>${o.first ? "Make your islander" : "Your islander"}</h1>
        <p class="sub">${o.first ? "Who's moving to Fair Shores? You can change this later from the ☰ menu." : "Change anything, then save."}</p>
        <div class="sec">Name</div><input type="text" maxlength="18" placeholder="Your name" autocomplete="off" enterkeyhint="done">
        <div class="sec">Body</div>
        <div class="row"><div class="seg" data-k="sex"><button data-v="m">Man</button><button data-v="f">Woman</button></div>
          <div class="seg" data-k="age"><button data-v="young">Young</button><button data-v="old">Old</button></div></div>
        <div class="sec">Outfit</div>
        <div class="cards">${outfits.map((f, i) => `<button data-o="${i}"><b>${f.icon}</b>${f.name}</button>`).join("")}</div>
        <div class="line"><button class="tog" data-t="hat">👒 Hat</button></div>
        <div class="sec">Skin</div><div class="sw" data-s="skin">${SKINS.map((s, i) => `<button data-i="${i}" title="${s.name}" style="background:${rgbCss(s.rgb)}"></button>`).join("")}</div>
        <div class="sec">Hair</div>
        <div class="line"><span class="lbl">Style</span>${picker("hair", HAIRS)}</div>
        <div class="sw" data-s="hairColour">${HAIR_COLOURS.map((s, i) => `<button data-i="${i}" title="${s.name}" style="background:${rgbCss(s.rgb)}"></button>`).join("")}</div>
        <div class="line"><span class="lbl">Facial hair</span>${picker("beard", BEARDS)}</div>
        <div class="sec">Face</div>
        <div class="line"><span class="lbl">Eyes</span><div class="sw" data-s="eyes">${EYES.map((s, i) => `<button data-i="${i}" title="${s.name}" style="background:${rgbCss(s.rgb)}"></button>`).join("")}</div></div>
        <div class="line"><span class="lbl">Brows</span>${picker("brows", BROWS)}</div>
        <div class="line"><span class="lbl">Nose</span>${picker("nose", NOSES)}</div>
        <div class="line"><span class="lbl">Lips</span>${picker("lips", LIPS.map((l) => l.name))}</div>
        <div class="line"><span class="lbl">Cheeks</span><button class="tog" data-t="blush">🌸 Rosy</button></div>
        <div class="foot"><button class="dice" title="Surprise me">🎲</button><button class="go"></button></div>`;
      const name = panel.querySelector("input") as HTMLInputElement, go = panel.querySelector(".go") as HTMLButtonElement;
      name.value = L.name;
      const goState = () => { go.disabled = !L.name.trim(); go.textContent = o.first ? (L.name.trim() ? `Save & set sail ⛵` : "Name your islander") : "Save"; };
      name.addEventListener("input", () => { L.name = name.value; goState(); badge(); });
      name.addEventListener("keydown", (e) => { if (e.key === "Enter") name.blur(); });
      goState();
      const sync = () => {
        panel.querySelectorAll<HTMLElement>(".seg").forEach((s) => s.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("on", String(L[s.dataset.k as "sex" | "age"]) === b.dataset.v)));
        panel.querySelectorAll<HTMLButtonElement>(".cards button").forEach((b) => b.classList.toggle("on", Number(b.dataset.o) === L.outfit));
        panel.querySelectorAll<HTMLElement>(".sw").forEach((s) => s.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.classList.toggle("on", Number(b.dataset.i) === L[s.dataset.s as "skin"])));
        panel.querySelectorAll<HTMLElement>(".pick").forEach((p) => { const k = p.dataset.k as "hair", list = JSON.parse(p.dataset.l!) as string[]; (p.querySelector("span") as HTMLElement).textContent = list[L[k]]!; });
        panel.querySelectorAll<HTMLButtonElement>(".tog").forEach((b) => b.classList.toggle("on", !!L[b.dataset.t as "hat"]));
        stage.wear(L); badge();
      };
      panel.querySelectorAll<HTMLElement>(".seg").forEach((s) => s.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.addEventListener("click", () => {
        const k = s.dataset.k!;
        L = baseLook(k === "sex" ? (b.dataset.v as Sex) : L.sex, k === "age" ? (b.dataset.v as Age) : L.age, L);
        if (k === "sex") render(); else sync();
      })));
      panel.querySelectorAll<HTMLButtonElement>(".cards button").forEach((b) => b.addEventListener("click", () => { L.outfit = Number(b.dataset.o); sync(); }));
      panel.querySelectorAll<HTMLElement>(".sw").forEach((s) => s.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.addEventListener("click", () => {
        (L as unknown as Record<string, number>)[s.dataset.s!] = Number(b.dataset.i); if (s.dataset.s === "eyes") faceView(); sync();
      })));
      panel.querySelectorAll<HTMLElement>(".pick").forEach((p) => p.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.addEventListener("click", () => {
        const k = p.dataset.k!, n = (JSON.parse(p.dataset.l!) as string[]).length, rec = L as unknown as Record<string, number>;
        rec[k] = (rec[k]! + Number(b.dataset.d) + n) % n;
        if (k !== "hair") faceView();
        sync();
      })));
      panel.querySelectorAll<HTMLButtonElement>(".tog").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.t as "hat" | "blush"; L[k] = !L[k]; sync(); }));
      (panel.querySelector(".dice") as HTMLButtonElement).addEventListener("click", () => { L = { ...randomLook(Math.random), name: L.name }; render(); });
      go.addEventListener("click", () => { if (L.name.trim()) finish(true); else name.focus(); });
      sync();
    };
    const faceView = () => { view = "face"; root.querySelectorAll<HTMLButtonElement>(".views button").forEach((x) => x.classList.toggle("on", x.dataset.v === "face")); };
    stage.view = () => view;
    render();
    badge();
  });
}

const picker = (k: string, list: string[]) => `<div class="pick" data-k="${k}" data-l='${JSON.stringify(list)}'><button data-d="-1" aria-label="Previous">‹</button><span></span><button data-d="1" aria-label="Next">›</button></div>`;

// ───────────────────────── the stage ─────────────────────────
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec4 aC;
uniform mat4 uVP; out vec3 vW; out vec3 vC;
void main(){ vW = aP; vC = aC.rgb; gl_Position = uVP * vec4(aP, 1.0); }`;
const FS = `#version 300 es
precision highp float; in vec3 vW; in vec3 vC; out vec4 o;
uniform vec3 uEye;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 L = normalize(vec3(-0.45, 0.8, -0.6)), V = normalize(uEye - vW);
  if (dot(n, V) < 0.0) n = -n;
  float d = dot(n, L), wrap = clamp((d + 0.35) / 1.35, 0.0, 1.0);
  vec3 shade = mix(vec3(0.62, 0.58, 0.78), vec3(1.07, 1.0, 0.9), wrap);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.25;
  vec3 c = vC * shade + rim * vec3(1.0, 0.93, 0.8);
  o = vec4(pow(c, vec3(0.95)), 1.0);
}`;

function makeStage(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true })!;
  const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  const vao = gl.createVertexArray()!, vb = gl.createBuffer()!;
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  // a round grassy plinth to stand on
  const disc: number[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, b = ((i + 1) / 40) * Math.PI * 2, R = 0.62, g = [0.55, 0.74, 0.42], s = [0.42, 0.58, 0.32];
    disc.push(0, 0, 0, ...g, 1, Math.cos(a) * R, 0, Math.sin(a) * R, ...g, 1, Math.cos(b) * R, 0, Math.sin(b) * R, ...g, 1);
    for (const [p, q] of [[a, b]] as const) {
      const x0 = Math.cos(p) * R, z0 = Math.sin(p) * R, x1 = Math.cos(q) * R, z1 = Math.sin(q) * R;
      disc.push(x0, 0, z0, ...s, 1, x0, -0.08, z0, ...s, 1, x1, -0.08, z1, ...s, 1, x0, 0, z0, ...s, 1, x1, -0.08, z1, ...s, 1, x1, 0, z1, ...s, 1);
    }
  }
  const plinth = new Float32Array(disc);
  const ch = new Character(DEFAULT_LOOK);
  let yaw = 0.35, spin = 0, drag: { x: number; id: number } | null = null, raf = 0, last = performance.now(), camT = 0;
  canvas.addEventListener("pointerdown", (e) => { hold = false; drag = { x: e.clientX, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
  canvas.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.id) { const d = (e.clientX - drag.x) * 0.012; yaw += d; spin = d; drag.x = e.clientX; } });
  const up = () => { drag = null; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  const api = {
    view: (): "body" | "face" => "body",
    wear: (l: Look) => ch.setLook(l),
    stop: () => { cancelAnimationFrame(raf); },
    /** test hook: turn to an angle and hold still */
    turn: (a: number) => { yaw = a; spin = 0; hold = true; },
  };
  let hold = false;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!drag && !hold) { spin *= Math.exp(-dt * 3); yaw += spin + dt * 0.25 * (Math.abs(spin) < 0.002 ? 1 : 0); }
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ch.update({ act: "stand", x: 0, y: 0, z: 0, yaw: yaw + Math.PI, speed: 0 }, dt);
    const m = ch.mesh, all = new Float32Array(plinth.length + m.length); all.set(plinth); all.set(m, plinth.length);
    // the camera eases between the whole body and the face
    camT += ((api.view() === "face" ? 1 : 0) - camT) * Math.min(1, dt * 6);
    const head = ch.headTop({ m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
    const aspect = w / h, fit = aspect < 0.8 ? 0.8 / aspect : 1;
    const tall = aspect < 1.4 ? 0.14 : 0, tgt = [0, 0.95 + tall * (1 - camT) + (head[1] - 0.18 - 0.95) * camT, 0], dist = (3.9 * fit) * (1 - camT) + 1.05 * camT;
    const eye = [0, tgt[1]! + 0.25 - 0.12 * camT, dist];
    const vp = mul(persp(0.62, aspect, 0.05, 30), look(eye, tgt));
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog, "uVP"), false, vp); gl.uniform3fv(gl.getUniformLocation(prog, "uEye"), eye);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, all, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, all.length / 7);
  };
  frame();
  return api;
}

// column-major 4x4 matrices
function persp(fov: number, a: number, n: number, f: number) {
  const t = 1 / Math.tan(fov / 2);
  return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
}
function look(e: number[], c: number[]) {
  const z = norm([e[0]! - c[0]!, e[1]! - c[1]!, e[2]! - c[2]!]), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return new Float32Array([x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
}
function mul(a: Float32Array, b: Float32Array) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!; o[c * 4 + r] = s; }
  return o;
}
const norm = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return [v[0]! / l, v[1]! / l, v[2]! / l]; };
const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
