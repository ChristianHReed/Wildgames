/**
 * One player's 3D view: a tilted camera over the board, sunlight with shadows, the ground, water,
 * everything standing on it, and marks on the ground. Each panel has its own canvas and GL context.
 */
import { BUILDINGS, COLS, CREW, MAX_SEATS, ROWS, SEATS, UNITS, type BuildingKind } from "../../game/content";
import { GRID, terrainAt, topHalf } from "../../game/map";
import { ageOf, allied, bridgeAt, canSee, maxHp as fullHp, takenCell, wallTop, type Building, type PlayerId, type Sim, type Unit } from "../../game/sim";
import { BEASTS, dayTime, daylight, seasonMix, sunHeight } from "../../game/wild";
import { blend, dayLook } from "../daylook";
import { airLife, drawAir, fireflies, fireflyK, fireflySprite, ghostOf, type LeafyTree } from "../weather";
import { invert, lookAt, mul, norm, ortho, perspective, program, project, type GL, type M4, type Prog, type Vec } from "./gl";
import { Mesh, STRIDE, hash } from "./mesh";
import {
  BRIDGE_DECK,
  BEAST_PIVOT, BEAST_PIVOTS, HERON_PIVOT, HORSE_PIVOT, splashModel, crabModel, dolphinModel, duckModel, frogModel, gullModel, heronModel, leapFishModel, spoutModel, whaleModel, PERSON_PIVOT, arrowModel, beastModel, buildingModel, decorModel, fishModel, nodeModel, personModel, rallyModel, ramModel, riderModel,
  scaffold, shipModel, siteModel, stumpModel, treeModel, bigFlagModel,
} from "./models";
import * as S from "./shaders";
import { Voxels } from "./voxel";
import { BOARD_Y, WATER_Y, buildDecor, buildGround, fieldOf, heightAt, lifeOf, reliefAt, useCoast, type Chunk, type Decor, type Field, type Life } from "./terrain";

const FOV = (30 * Math.PI) / 180;
const PITCH = (47 * Math.PI) / 180;
const SUN = norm([-0.5, 0.82, 0.42]);
// a warm, honeyed sun; a clear blue sky filling the shade; a little warm green thrown up from the meadows
const SUN_COL: Vec = [0.74, 0.64, 0.5];
const SKY: Vec = [0.43, 0.5, 0.62];
const BOUNCE: Vec = [0.37, 0.36, 0.26];
const BG: Vec = [0.55, 0.72, 0.8];

const lerp3 = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const times = (a: Vec, k: number | Vec): Vec => (typeof k === "number" ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]]);
/** how much each weather hides the sun */
const OVERCAST: Record<string, number> = { clear: 0, cloudy: 0.45, rain: 0.68, storm: 0.85, snow: 0.55, fog: 0.4 };

/**
 * The light of this moment: the sun crossing from east to west through the day, warm at dawn
 * and dusk, a cool moon at night, dimmed by cloud and rain, tinted by the season.
 */
export function lightOf(sim: Sim) {
  const L = dayLook(sim.clock);
  const { t, day, h } = L;
  // the sun's way across the sky: high and clear at midday, low with long shadows late in the day
  const swing = (t - 0.5) * 2.2;
  const [spring, summer, autumn, winter] = seasonMix(sim.clock);
  const up = Math.max(0.3, 0.32 + Math.max(0, h) * 0.55) - autumn * 0.04 - winter * 0.08;
  const sunDir = norm([-0.5 - Math.sin(swing) * 0.55, up, 0.42 - Math.cos(swing) * 0.05]);
  const moonDir = norm([0.45, 0.85, 0.3]);
  const sun = norm(lerp3(moonDir, sunDir, Math.min(1, day * 1.4)));
  // each moment of the day has its own light; between them the light blends
  const noon = Math.max(0.02, 1 - (L.dawn + L.golden + L.sunset + L.blue + L.night));
  const of = (n: Vec, dawn: Vec, golden: Vec, sunset: Vec, blue: Vec, night: Vec) =>
    blend([[n, noon], [dawn, L.dawn], [golden, L.golden], [sunset, L.sunset], [blue, L.blue], [night, L.night]]) as Vec;
  let sunCol = of(SUN_COL, [0.88, 0.67, 0.6], [0.97, 0.75, 0.47], [0.95, 0.56, 0.38], [0.3, 0.27, 0.46], [0.22, 0.28, 0.44]);
  let sky = of(SKY, [0.44, 0.46, 0.6], [0.38, 0.45, 0.63], [0.37, 0.37, 0.58], [0.3, 0.3, 0.56], [0.15, 0.19, 0.32]);
  let bounce = of(BOUNCE, [0.33, 0.3, 0.27], [0.36, 0.33, 0.22], [0.29, 0.25, 0.22], [0.15, 0.13, 0.2], [0.08, 0.09, 0.13]);
  let bg = of(BG, [0.72, 0.64, 0.72], [0.8, 0.7, 0.56], [0.68, 0.48, 0.52], [0.25, 0.24, 0.42], [0.1, 0.13, 0.22]);
  let hazeCol = of([0.8, 0.86, 0.9], [0.92, 0.82, 0.86], [0.96, 0.86, 0.68], [0.94, 0.7, 0.64], [0.42, 0.37, 0.6], [0.14, 0.18, 0.3]);
  let reflect = of([0.72, 0.86, 0.95], [0.95, 0.8, 0.84], [1.0, 0.84, 0.58], [1.0, 0.62, 0.52], [0.52, 0.44, 0.72], [0.3, 0.38, 0.56]);
  // cloud and rain hide the sun and grey the sky
  const over = (OVERCAST[sim.sky.kind] ?? 0) * sim.sky.k;
  sunCol = times(sunCol, 1 - over * 0.7);
  const grey: Vec = times([0.52, 0.54, 0.58], 0.35 + 0.65 * day);
  sky = lerp3(sky, grey, over * 0.55);
  bounce = times(bounce, 1 + over * 0.15);
  bg = lerp3(bg, times(grey, 1.1), over * 0.6);
  reflect = lerp3(reflect, times(grey, 1.2), over * 0.6);
  // each season's light: fresh and clear in spring, warm and golden in summer, amber in autumn, pale and cool in winter
  const mixS = (sp: Vec, su: Vec, au: Vec, wi: Vec): Vec => [0, 1, 2].map((i) => sp[i]! * spring + su[i]! * summer + au[i]! * autumn + wi[i]! * winter) as unknown as Vec;
  sunCol = times(sunCol, mixS([0.99, 1.01, 1.0], [1.06, 1.0, 0.87], [1.07, 0.93, 0.76], [0.9, 0.95, 1.05]));
  sky = times(sky, mixS([0.98, 1.01, 1.05], [1.0, 1.0, 0.95], [1.03, 0.97, 0.9], [0.97, 1.01, 1.1]));
  bounce = times(bounce, mixS([0.98, 1.03, 0.98], [1.04, 1.02, 0.92], [1.08, 0.97, 0.86], [0.95, 0.98, 1.04]));
  // snow on the ground throws light back up into the shade
  bounce = lerp3(bounce, times([0.6, 0.64, 0.7], 0.3 + 0.7 * day), sim.sky.snow * 0.55);
  const haze = sim.sky.kind === "fog" ? 0.38 * sim.sky.k : sim.sky.kind === "rain" || sim.sky.kind === "storm" ? 0.1 * sim.sky.k : sim.sky.kind === "snow" ? 0.12 * sim.sky.k : 0;
  // what far things soften toward, touched by the season
  hazeCol = lerp3(hazeCol, times(mixS([0.86, 0.93, 0.96], [0.96, 0.92, 0.8], [0.96, 0.8, 0.62], [0.88, 0.92, 0.98]), 0.35 + 0.65 * day), 0.25 * noon);
  // the air is softest at the ends of the day
  const hazeK = 0.26 * spring + 0.2 * summer + 0.36 * autumn + 0.32 * winter + 0.06 * L.dawn + 0.1 * (L.golden + L.sunset) + 0.08 * L.blue;
  // the morning's mist thins as the day warms, and lies less on a windy, wet day
  const mist = L.mist * (1 - over * 0.6) * (0.75 + 0.25 * (autumn + spring));
  return { sun, sunCol, sky, bounce, bg, haze, hazeCol, hazeK, reflect, mist, dayK: [L.golden, L.sunset, L.blue, L.night] as [number, number, number, number], lamps: Math.max(0, Math.min(1, (0.78 - day) / 0.6), L.blue * 0.85, L.sunset * 0.3), flash: sim.sky.flash * 0.6, season: seasonMix(sim.clock), snow: sim.sky.snow };
}
const INST = 12;
/** the team colour slot of things nobody owns: trees, rocks, fish */
const NOBODY = MAX_SEATS;

// ── what is shared by every view: models built once, and the ground of the current map ──
type Model = { v: Float32Array; pivot: readonly number[]; height: number };
const models = new Map<string, Model>();
function model(key: string, make: () => Mesh, pivot: readonly number[] = [0, 0, 0, 0]): Model {
  let m = models.get(key);
  if (!m) {
    const mesh = make();
    const b = mesh.bounds();
    const v = new Float32Array(mesh.v);
    // buildings reach a little way down into the ground, so where the land dips to a beach no gap shows under them
    if (/^b(?!east|igflag|dock)/.test(key)) for (let i = 1; i < v.length; i += STRIDE) if (Math.abs(v[i]!) < 0.003) v[i] = -0.14;
    m = { v, pivot, height: Number.isFinite(b.y1) ? b.y1 : 1 };
    models.set(key, m);
  }
  return m;
}

type World = { grid: unknown; cols: number; rows: number; field: Field; ground: Chunk[]; decor: Decor[]; life: Life };
let world: World | null = null;
function worldNow(): World {
  if (!world || world.grid !== GRID || world.cols !== COLS || world.rows !== ROWS) {
    const field = fieldOf();
    world = { grid: GRID, cols: COLS, rows: ROWS, field, ground: buildGround(field), decor: buildDecor(field), life: lifeOf(field) };
  }
  // the heights of the ground follow the coast of the map being drawn
  useCoast(world.field.coast);
  return world;
}

/** does this browser give us what the 3D view needs? */
export function canRun3d() {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    return !!gl && !!gl.getExtension && true;
  } catch {
    return false;
  }
}

type Batch = { m: Model; key: string; data: number[] };

export class View3d {
  readonly gl: GL;
  private prog: Record<"model" | "depth" | "ground" | "decor" | "water" | "sprite" | "decal", Prog>;
  private meshes = new Map<string, { vao: WebGLVertexArrayObject; buf: WebGLBuffer; count: number }>();
  private inst: WebGLBuffer;
  private instCap = 0;
  private instData = new Float32Array(INST * 1024);
  private groundVao: { vao: WebGLVertexArrayObject; n: number; c: Chunk }[] = [];
  private decorVao: { vao: WebGLVertexArrayObject; n: number; count: number; d: Decor }[] = [];
  private worldOf: World | null = null;
  /** cubes: the pieces of walls and buildings, trees and units that break (the voxel test) */
  private vox = new Voxels();
  private voxGl: { vao: WebGLVertexArrayObject; buf: WebGLBuffer; cap: number; verts: number; ver: number }[] = [];
  private voxInst: WebGLBuffer | null = null;
  private voxFailed = false;
  private movingOf = new Map<string, boolean>();
  private waterVao: WebGLVertexArrayObject;
  private waterBuf: WebGLBuffer;
  private quad: WebGLBuffer;
  private spriteVao: WebGLVertexArrayObject;
  private decalVao: WebGLVertexArrayObject;
  private fogTex: WebGLTexture;
  private shoreTex: WebGLTexture;
  private occTex: WebGLTexture;
  /** which special ground lies where (r marsh, g swamp, b ford, a ice), blended softly between tiles */
  private kindTex: WebGLTexture;
  /** reads the building map smoothly, for the soft shade round their feet */
  private smooth: WebGLSampler;
  /** how far the camera is from what it looks at */
  private focus = 10;
  private fogBytes = new Uint8Array(0);
  private occBytes = new Uint8Array(0);
  private occKey = "";
  private shadowTex: WebGLTexture;
  private shadowFbo: WebGLFramebuffer;
  private shadowSize: number;
  private frame = 0;
  /** the camera of the last frame */
  vp: M4 = new Float32Array(16);
  inv: M4 = new Float32Array(16);
  eye: Vec = [0, 0, 0];
  w = 1;
  h = 1;
  /** css pixels per tile at the middle of the view */
  ppt = 32;
  lost = false;
  /** extra marks on the ground and big flags, for the map maker's preview */
  marks: { x: number; z: number; w: number; h: number; c: [number, number, number, number] }[] = [];
  flags: { x: number; z: number; owner: number; scale: number }[] = [];
  /** what the last frame drew: triangles and draw calls */
  stats = { tris: 0, calls: 0 };
  /** Fireflies over the meadows on warm nights, drawn on the overlay (already set to css pixels). */
  nightLights(g: CanvasRenderingContext2D, sim: Sim, p: PlayerId, now: number) {
    this.airLights(g, sim, p);
    const k = fireflyK(sim);
    if (k <= 0.02) return;
    const r = this.reach();
    const img = fireflySprite();
    const size = Math.max(10, this.ppt * 0.4);
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const f of fireflies(r.x0, r.z0, r.x1, r.z1, now, k)) {
      if (!canSee(sim, p, f.x, f.y)) continue;
      const s = this.screen(f.x, heightAt(f.x, f.y) + f.h, f.y);
      if (!s || s[0] < -10 || s[1] < -10 || s[0] > this.w + 10 || s[1] > this.h + 10) continue;
      g.globalAlpha = f.glow * Math.min(1, k * 1.4);
      g.drawImage(img, s[0] - size / 2, s[1] - size / 2, size, size);
    }
    g.restore();
  }
  /** Motes of light, falling petals and leaves, and butterflies, drawn on the overlay. */
  private airLights(g: CanvasRenderingContext2D, sim: Sim, p: PlayerId) {
    const r = this.reach();
    const leafy: LeafyTree[] = [];
    for (const n of sim.nodes) {
      if (n.kind !== "wood" || n.farm || n.sea || n.meat || n.amount <= 0) continue;
      if (n.x < r.x0 - 1 || n.x > r.x1 + 1 || n.y < r.z0 - 1 || n.y > r.z1 + 1) continue;
      // round broadleaves and birches (not pines): the round ones blossom in spring
      const h1 = hash(n.x, n.y, 1);
      if (h1 < 0.42 || h1 >= 0.86 || !canSee(sim, p, n.x + 0.5, n.y + 0.5)) continue;
      leafy.push({ x: n.x + 0.5, y: n.y + 0.5, bloom: h1 < 0.72 && hash(n.x, n.y, 9) < 0.55 });
    }
    const air = airLife(sim, r.x0, r.z0, r.x1, r.z1, leafy).filter((m) => canSee(sim, p, m.x, m.y));
    if (!air.length) return;
    drawAir(g, air, (x, y, h) => {
      const s = this.screen(x, heightAt(x, y) + h * 0.6, y);
      return s && s[0] > -20 && s[1] > -20 && s[0] < this.w + 20 && s[1] < this.h + 20 ? [s[0], s[1]] : null;
    }, Math.max(0.6, this.ppt / 40));
  }
  /** the lamps lighting this view after dark */
  private lampData = new Float32Array(24 * 4);

  /** keep: hold on to the picture between frames (for a still picture drawn only when it changes) */
  constructor(readonly canvas: HTMLCanvasElement, quality: number, keep = false) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, depth: true, powerPreference: "high-performance", preserveDrawingBuffer: keep });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.prog = {
      model: program(gl, S.MODEL_VS, S.MODEL_FS),
      depth: program(gl, S.DEPTH_VS, S.DEPTH_FS),
      ground: program(gl, S.GROUND_VS, S.GROUND_FS),
      decor: program(gl, S.DECOR_VS, S.DECOR_FS),
      water: program(gl, S.WATER_VS, S.WATER_FS),
      sprite: program(gl, S.SPRITE_VS, S.SPRITE_FS),
      decal: program(gl, S.DECAL_VS, S.DECAL_FS),
    };
    this.inst = gl.createBuffer()!;
    // the water: one wide sheet, far past the edges so the board sits in an open sea
    this.waterVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.waterVao);
    this.waterBuf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    // corners for sprites and marks
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    this.spriteVao = this.cornerVao();
    this.decalVao = this.cornerVao();
    gl.bindVertexArray(null);
    const tex = (filter: number) => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.fogTex = tex(gl.LINEAR);
    this.shoreTex = tex(gl.LINEAR);
    this.occTex = tex(gl.NEAREST);
    this.kindTex = tex(gl.LINEAR);
    this.smooth = gl.createSampler()!;
    gl.samplerParameteri(this.smooth, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.samplerParameteri(this.smooth, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.samplerParameteri(this.smooth, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(this.smooth, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // the sun's view, for shadows
    this.shadowSize = quality >= 2 ? 2048 : 1536;
    this.shadowTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadowFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private waterSheet() {
    const out: number[] = [];
    const M = 260;
    const y = WATER_Y;
    // a grid, so the far parts are cut into pieces the camera can clip
    const xs = [-M, -40, 0, COLS / 2, COLS, COLS + 40, COLS + M];
    const zs = [-M, -40, 0, ROWS / 4, ROWS / 2, (ROWS * 3) / 4, ROWS, ROWS + 40, ROWS + M];
    for (let j = 0; j + 1 < zs.length; j++)
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i]!, x1 = xs[i + 1]!, z0 = zs[j]!, z1 = zs[j + 1]!;
        out.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z0, x1, y, z1, x0, y, z1);
      }
    return out;
  }

  private cornerVao() {
    const gl = this.gl;
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    for (const l of [3, 4, 5]) {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribDivisor(l, 1);
    }
    return v;
  }

  resize(w: number, h: number, scale: number) {
    this.w = w;
    this.h = h;
    const W = Math.max(1, Math.round(w * scale));
    const H = Math.max(1, Math.round(h * scale));
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
  }

  // ── the ground, set up again whenever the map changes ──
  private ensureWorld() {
    const wd = worldNow();
    if (this.worldOf === wd) return wd;
    const gl = this.gl;
    for (const g of this.groundVao) gl.deleteVertexArray(g.vao);
    for (const d of this.decorVao) gl.deleteVertexArray(d.vao);
    this.groundVao = wd.ground.map((c) => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, c.v, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
      const ib = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, c.i, gl.STATIC_DRAW);
      return { vao, n: c.i.length, c };
    });
    this.decorVao = wd.decor.map((d) => {
      const m = model(`decor${d.kind}`, () => decorModel(d.kind));
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE * 4, 12);
      const ib = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, ib);
      gl.bufferData(gl.ARRAY_BUFFER, d.data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 0);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 16);
      gl.vertexAttribDivisor(4, 1);
      return { vao, n: m.v.length / STRIDE, count: d.data.length / 8, d };
    });
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.waterBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.waterSheet()), gl.STATIC_DRAW);
    // how far each spot is from the shore, finely: out to sea, and into the land
    const coast = wd.field.coast;
    gl.bindTexture(gl.TEXTURE_2D, this.shoreTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, coast.w, coast.h, 0, gl.RG, gl.UNSIGNED_BYTE, coast.tex);
    const kinds = new Uint8Array(COLS * ROWS * 4);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const t = terrainAt(x, y);
        const ch = t === "marsh" ? 0 : t === "swamp" ? 1 : t === "ford" ? 2 : t === "ice" ? 3 : -1;
        if (ch >= 0) kinds[(y * COLS + x) * 4 + ch] = 255;
      }
    gl.bindTexture(gl.TEXTURE_2D, this.kindTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, COLS, ROWS, 0, gl.RGBA, gl.UNSIGNED_BYTE, kinds);
    this.fogBytes = new Uint8Array(COLS * ROWS);
    this.occBytes = new Uint8Array(COLS * ROWS);
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, COLS, ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, this.fogBytes);
    gl.bindTexture(gl.TEXTURE_2D, this.occTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, COLS, ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, this.occBytes);
    this.occKey = "";
    this.worldOf = wd;
    return wd;
  }

  private meshOf(key: string, m: Model) {
    let r = this.meshes.get(key);
    if (r) return r;
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE * 4, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, STRIDE * 4, 28);
    for (const l of [3, 4, 5]) {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribDivisor(l, 1);
    }
    gl.bindVertexArray(null);
    r = { vao, buf, count: m.v.length / STRIDE };
    this.meshes.set(key, r);
    return r;
  }

  // ── the camera ──
  /** for the map maker: how far in it is zoomed (1 shows the whole board) and where it looks */
  over = { k: 1, x: 0, z: 0 };

  /** A view of the whole board from above its middle, as close as fits, then zoomed in on a spot: for the map maker's preview. */
  private overview() {
    // nearly straight down through a long lens, so the board keeps the shape of the map (and of a
    // picture it was made from) instead of narrowing away into the distance
    const pitch = (80 * Math.PI) / 180;
    const fov = (10 * Math.PI) / 180;
    let cx = COLS / 2;
    let cz = ROWS / 2 + ROWS * 0.02;
    const make = (D: number) => {
      this.focus = D;
      this.eye = [cx, D * Math.sin(pitch), cz + D * Math.cos(pitch)];
      const view = lookAt(this.eye, [cx, 0, cz], [0, 1, 0]);
      this.vp = mul(perspective(fov, this.w / this.h, Math.max(0.5, D * 0.5), D * 1.6 + 60), view);
    };
    const fits = () => {
      for (const x of [0, COLS]) for (const z of [0, ROWS]) for (const y of [0, 1.2]) {
        const c = project(this.vp, x, y, z);
        if (c[3] <= 0 || Math.abs(c[0]) > 0.97 || Math.abs(c[1]) > 0.97) return false;
      }
      return true;
    };
    let lo = 1;
    let hi = 20000;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      make(mid);
      if (fits()) hi = mid;
      else lo = mid;
    }
    // zoomed in: closer, over the spot asked for (the board's middle sits a little below the camera's aim)
    const k = Math.max(1, this.over.k);
    if (k > 1) {
      cx = this.over.x;
      cz = this.over.z + (ROWS * 0.02) / k;
    }
    make(hi / k);
    this.inv = invert(this.vp);
    const a = this.screen(cx, 0, cz);
    const b = this.screen(cx + 1, 0, cz);
    this.ppt = a && b ? Math.abs(b[0] - a[0]) : 4;
  }

  private camera(sim: Sim, p: PlayerId, zoom: number) {
    if (zoom <= 0) return this.overview();
    const north = sim.flip[p];
    this.ppt = zoom * 32;
    const D = this.h / (2 * Math.tan(FOV / 2) * this.ppt);
    const s = sim.shake[p] * 0.08;
    const cx = sim.cam[p].x + (Math.random() - 0.5) * s;
    const cz = sim.cam[p].y + (Math.random() - 0.5) * s;
    const dz = (north ? -1 : 1) * D * Math.cos(PITCH);
    this.focus = D;
    this.eye = [cx, D * Math.sin(PITCH), cz + dz];
    const view = lookAt(this.eye, [cx, 0, cz], [0, 1, 0]);
    const proj = perspective(FOV, this.w / this.h, Math.max(0.5, D * 0.25), D * 3.5 + 60);
    this.vp = mul(proj, view);
    this.inv = invert(this.vp);
  }

  /** where on the ground (y = h) a point of the view lands; x and y from the view's middle, in css pixels */
  ground(x: number, y: number, h = 0): [number, number] | null {
    const nx = (x / this.w) * 2;
    const ny = -(y / this.h) * 2;
    const a = project(this.inv, nx, ny, -1);
    const b = project(this.inv, nx, ny, 1);
    const dy = b[1] - a[1];
    if (Math.abs(dy) < 1e-6) return null;
    const t = (h - a[1]) / dy;
    if (t < 0) return null;
    return [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
  }

  /** a world point to css pixels from the view's top-left, or null behind the camera */
  screen(x: number, y: number, z: number): [number, number] | null {
    const c = project(this.vp, x, y, z);
    if (c[3] <= 0) return null;
    return [((c[0] + 1) / 2) * this.w, ((1 - c[1]) / 2) * this.h];
  }

  /** the ground at the four corners of the view, for the minimap */
  footprint(): [number, number][] {
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => this.ground((sx! * this.w) / 2, (sy! * this.h) / 2) ?? [this.eye[0], this.eye[2]]);
  }

  /** the tiles the view can see, with a margin for tall things */
  private reach() {
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => this.ground((sx! * this.w) / 2, (sy! * this.h) / 2) ?? [this.eye[0], this.eye[2]]);
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) {
      x0 = Math.min(x0, x!); x1 = Math.max(x1, x!);
      z0 = Math.min(z0, z!); z1 = Math.max(z1, z!);
    }
    return { x0: Math.floor(x0 - 4), x1: Math.ceil(x1 + 4), z0: Math.floor(z0 - 4), z1: Math.ceil(z1 + 4), pts };
  }

  // ── a frame ──
  render(sim: Sim, p: PlayerId, zoom: number) {
    if (this.lost) return;
    const gl = this.gl;
    const wd = this.ensureWorld();
    this.frame++;
    this.camera(sim, p, zoom);
    const r = this.reach();
    this.voxUpdate(sim, p, r);
    const batches = this.collect(sim, p, r);
    this.updateFog(sim, p);
    this.updateOcc(sim);

    // fill the instance buffer once for both passes
    let total = 0;
    for (const b of batches.values()) total += b.data.length;
    if (this.instData.length < total) this.instData = new Float32Array(Math.ceil(total * 1.5));
    let off = 0;
    const offsets = new Map<string, number>();
    for (const [k, b] of batches) {
      offsets.set(k, off);
      this.instData.set(b.data, off);
      off += b.data.length;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
    if (total > this.instCap) {
      this.instCap = Math.ceil(total * 1.5);
      gl.bufferData(gl.ARRAY_BUFFER, this.instCap * 4, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData, 0, total);

    // the sun's view: fit round what the camera sees
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    const light = lightOf(sim);
    const SUNV = light.sun;
    // after dark, the nearest lit buildings and ships throw warm light around them
    const lampK = light.lamps;
    let lampN = 0;
    if (lampK > 0) {
      const found: [number, number, number, number, number][] = [];
      const near = (x: number, z: number) => x > r.x0 - 3 && x < r.x1 + 3 && z > r.z0 - 3 && z < r.z1 + 3;
      for (const b of sim.buildings) {
        const s = BUILDINGS[b.kind];
        if (s.wall || s.bridge || b.kind === "farm" || b.progress < 1 || !(b.seen & (1 << sim.lead[p]))) continue;
        const x = b.tx + s.w / 2;
        const z = b.ty + s.h / 2;
        if (!near(x, z)) continue;
        const big = Math.max(s.w, s.h);
        found.push([(x - cx) ** 2 + (z - cz) ** 2, x, heightAt(x, z) + 1 + big * 0.15, z, big * 0.95 + 2.4]);
      }
      for (const u of sim.units) {
        if (!UNITS[u.kind].naval || u.hp <= 0 || !near(u.x, u.y) || !canSee(sim, p, u.x, u.y)) continue;
        found.push([(u.x - cx) ** 2 + (u.y - cz) ** 2, u.x, WATER_Y + 0.75, u.y, 3.2]);
      }
      found.sort((a, b) => a[0] - b[0]);
      for (const [, x, y, z, reach] of found.slice(0, 24)) this.lampData.set([x, y, z, reach], 4 * lampN++);
    }
    const lview = lookAt([cx + SUNV[0] * 40, SUNV[1] * 40, cz + SUNV[2] * 40], [cx, 0, cz], [0, 1, 0]);
    let lx0 = Infinity, lx1 = -Infinity, ly0 = Infinity, ly1 = -Infinity;
    for (const [x, z] of r.pts) for (const y of [0, 3]) {
      const q = project(lview, x!, y, z!);
      lx0 = Math.min(lx0, q[0]); lx1 = Math.max(lx1, q[0]);
      ly0 = Math.min(ly0, q[1]); ly1 = Math.max(ly1, q[1]);
    }
    const pad = 2.5;
    const span = Math.max(lx1 - lx0, ly1 - ly0) + pad * 2;
    const texel = span / this.shadowSize;
    const mx = Math.round((lx0 + lx1) / 2 / texel) * texel;
    const my = Math.round((ly0 + ly1) / 2 / texel) * texel;
    const lvp = mul(ortho(mx - span / 2, mx + span / 2, my - span / 2, my + span / 2, 5, 90), lview);

    const team = new Float32Array((MAX_SEATS + 1) * 6);
    for (let i = 0; i <= MAX_SEATS; i++) {
      const s = SEATS[i];
      const c = s ? [s.main, s.light] : ["#e8e4dc", "#ffffff"];
      for (let k = 0; k < 2; k++) {
        const n = parseInt(c[k]!.slice(1), 16);
        team[(i * 2 + k) * 3] = ((n >> 16) & 255) / 255;
        team[(i * 2 + k) * 3 + 1] = ((n >> 8) & 255) / 255;
        team[(i * 2 + k) * 3 + 2] = (n & 255) / 255;
      }
    }

    const drawBatches = (pr: Prog, vp: M4) => {
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u("uVP"), false, vp);
      gl.uniform3fv(pr.u("uTeam"), team);
      for (const [k, b] of batches) {
        const mesh = this.meshOf(b.key, b.m);
        gl.bindVertexArray(mesh.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.inst);
        const o = offsets.get(k)! * 4;
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INST * 4, o);
        gl.vertexAttribPointer(4, 4, gl.FLOAT, false, INST * 4, o + 16);
        gl.vertexAttribPointer(5, 4, gl.FLOAT, false, INST * 4, o + 32);
        gl.uniform4fv(pr.u("uPivot"), b.m.pivot as number[]);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, mesh.count, b.data.length / INST);
        this.stats.tris += (mesh.count / 3) * (b.data.length / INST);
        this.stats.calls++;
      }
      this.drawVoxels(pr);
    };

    this.stats = { tris: 0, calls: 0 };
    // shadows
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.5, 4);
    drawBatches(this.prog.depth, lvp);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // the view
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(light.bg[0], light.bg[1], light.bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const common = (pr: Prog) => {
      gl.useProgram(pr.p);
      gl.uniformMatrix4fv(pr.u("uVP"), false, this.vp);
      gl.uniformMatrix4fv(pr.u("uLVP"), false, lvp);
      gl.uniform3fv(pr.u("uSun"), SUNV);
      gl.uniform3fv(pr.u("uSunCol"), light.sunCol);
      gl.uniform3fv(pr.u("uSky"), light.sky);
      gl.uniform3fv(pr.u("uBounce"), light.bounce);
      gl.uniform4fv(pr.u("uSeason"), light.season);
      gl.uniform1f(pr.u("uSnow"), light.snow);
      gl.uniform1f(pr.u("uHaze"), light.haze);
      gl.uniform1f(pr.u("uFlash"), light.flash);
      gl.uniform4fv(pr.u("uLamp"), this.lampData);
      gl.uniform1f(pr.u("uLampN"), lampN);
      gl.uniform1f(pr.u("uLampK"), lampK * 1.8);
      gl.uniform3fv(pr.u("uEye"), this.eye);
      gl.uniform2f(pr.u("uMap"), COLS, ROWS);
      gl.uniform1f(pr.u("uTime"), sim.clock);
      gl.uniform1f(pr.u("uShadowOn"), 1);
      gl.uniform3fv(pr.u("uHazeCol"), light.hazeCol);
      gl.uniform3fv(pr.u("uReflect"), light.reflect);
      gl.uniform4fv(pr.u("uDayK"), light.dayK);
      gl.uniform1f(pr.u("uMist"), light.mist);
      gl.uniform1f(pr.u("uHazeK"), light.hazeK);
      gl.uniform1f(pr.u("uFocus"), this.focus);
      gl.uniform2f(pr.u("uView"), this.canvas.width, this.canvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.uniform1i(pr.u("uShadow"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
      gl.uniform1i(pr.u("uFog"), 1);
    };
    // the land
    common(this.prog.ground);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.shoreTex);
    gl.uniform1i(this.prog.ground.u("uCoast"), 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.occTex);
    gl.bindSampler(3, this.smooth);
    gl.uniform1i(this.prog.ground.u("uOccG"), 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.kindTex);
    gl.uniform1i(this.prog.ground.u("uKind"), 4);
    for (const g of this.groundVao) {
      if (g.c.x1 < r.x0 || g.c.x0 > r.x1 || g.c.z1 < r.z0 || g.c.z0 > r.z1) continue;
      gl.bindVertexArray(g.vao);
      gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
      this.stats.tris += g.n / 3;
      this.stats.calls++;
    }
    gl.bindSampler(3, null);
    // things standing on it
    common(this.prog.model);
    drawBatches(this.prog.model, this.vp);
    (window as unknown as { __voxStats: unknown }).__voxStats = { tris: this.stats.tris, calls: this.stats.calls, bits: this.vox.flying };
    // grass, flowers, reeds
    common(this.prog.decor);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.occTex);
    gl.uniform1i(this.prog.decor.u("uOcc"), 2);
    gl.uniform2f(this.prog.decor.u("uMapD"), COLS, ROWS);
    gl.uniform1f(this.prog.decor.u("uTimeD"), sim.clock);
    gl.uniform1f(this.prog.decor.u("uSnowD"), light.snow);
    gl.uniform4fv(this.prog.decor.u("uSeasonD"), light.season);
    const near = this.ppt > 18;
    for (const d of this.decorVao) {
      if (!near && d.d.kind !== 4 && d.d.kind !== 3) continue;
      if (d.d.x0 + 32 < r.x0 || d.d.x0 > r.x1 || d.d.z0 + 32 < r.z0 || d.d.z0 > r.z1) continue;
      gl.uniform1f(this.prog.decor.u("uKindD"), d.d.kind);
      gl.uniform1f(this.prog.decor.u("uKindF"), d.d.kind);
      gl.bindVertexArray(d.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, d.n, d.count);
      this.stats.tris += (d.n / 3) * d.count;
      this.stats.calls++;
    }
    // the water, last of the solid things so the land hides most of it first
    common(this.prog.water);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.shoreTex);
    gl.uniform1i(this.prog.water.u("uCoast"), 2);
    gl.bindVertexArray(this.waterVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6 * 6 * 8);

    // marks on the ground, then soft sprites, blended
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.drawDecals(sim, p);
    this.drawSprites(sim, p, r);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    void wd;
    void BOARD_Y;
  }

  // ── the cubes ──
  private voxUpdate(sim: Sim, p: PlayerId, r: { x0: number; x1: number; z0: number; z1: number }) {
    if (this.voxFailed) return;
    try {
      this.vox.update(sim, p, performance.now() / 1000, r);
      const gl = this.gl;
      if (!this.voxInst) {
        // one instance that changes nothing: the cubes are already placed in the world
        this.voxInst = gl.createBuffer()!;
        gl.bindBuffer(gl.ARRAY_BUFFER, this.voxInst);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 0, 1, NOBODY, 0, 99, 0, 0, 0, 0]), gl.STATIC_DRAW);
        for (let i = 0; i < 2; i++) {
          const vao = gl.createVertexArray()!;
          gl.bindVertexArray(vao);
          const buf = gl.createBuffer()!;
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE * 4, 0);
          gl.enableVertexAttribArray(1);
          gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE * 4, 12);
          gl.enableVertexAttribArray(2);
          gl.vertexAttribPointer(2, 1, gl.FLOAT, false, STRIDE * 4, 28);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.voxInst);
          for (const l of [3, 4, 5]) {
            gl.enableVertexAttribArray(l);
            gl.vertexAttribDivisor(l, 1);
            gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 48, (l - 3) * 16);
          }
          gl.bindVertexArray(null);
          this.voxGl.push({ vao, buf, cap: 0, verts: 0, ver: -1 });
        }
      }
      const send = (k: number, g: { data: Float32Array; floats: number; verts: number }) => {
        const t = this.voxGl[k]!;
        gl.bindBuffer(gl.ARRAY_BUFFER, t.buf);
        if (g.floats > t.cap) {
          t.cap = Math.ceil(g.floats * 1.5);
          gl.bufferData(gl.ARRAY_BUFFER, t.cap * 4, gl.DYNAMIC_DRAW);
        }
        if (g.floats) gl.bufferSubData(gl.ARRAY_BUFFER, 0, g.data, 0, g.floats);
        t.verts = g.verts;
      };
      // the hurt walls only when they change; the flying cubes every frame
      if (this.voxGl[0]!.ver !== this.vox.wallVersion) {
        send(0, this.vox.wallGeometry());
        this.voxGl[0]!.ver = this.vox.wallVersion;
      }
      send(1, this.vox.flyingGeometry());
    } catch (e) {
      // the test effects must never stop the game being drawn
      this.voxFailed = true;
      console.warn("voxels off:", e);
    }
  }
  private drawVoxels(pr: Prog) {
    const gl = this.gl;
    if (this.voxFailed) return;
    gl.uniform4fv(pr.u("uPivot"), [0, 0, 0, 0]);
    for (const t of this.voxGl) {
      if (!t.verts) continue;
      gl.bindVertexArray(t.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, t.verts, 1);
      this.stats.tris += t.verts / 3;
      this.stats.calls++;
    }
  }

  private updateFog(sim: Sim, p: PlayerId) {
    if (this.frame % 2 && this.frame > 2) return;
    const seen = sim.visible[p];
    const known = sim.explored[p];
    const f = this.fogBytes;
    for (let i = 0; i < f.length; i++) f[i] = seen[i] ? 255 : known[i] ? 128 : 0;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RED, gl.UNSIGNED_BYTE, f);
  }

  /** where buildings stand, so grass does not grow through their floors */
  private updateOcc(sim: Sim) {
    let key = `${sim.buildings.length}`;
    for (const b of sim.buildings) key += `,${b.tx * 1000 + b.ty}`;
    if (key === this.occKey) return;
    this.occKey = key;
    const o = this.occBytes;
    o.fill(0);
    for (const b of sim.buildings) {
      const s = BUILDINGS[b.kind];
      for (let y = b.ty; y < b.ty + s.h; y++) for (let x = b.tx; x < b.tx + s.w; x++) if (x >= 0 && y >= 0 && x < COLS && y < ROWS) o[y * COLS + x] = 255;
    }
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.occTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, COLS, ROWS, gl.RED, gl.UNSIGNED_BYTE, o);
  }

  /** the sea life: each creature moves on its own clock about its spot, seen only where the player can see */
  private life(sim: Sim, p: PlayerId, put: (key: string, make: () => Mesh, x: number, y: number, z: number, yaw: number, scale: number, team: number, flash?: number, clip?: number, a0?: number, a1?: number, a2?: number, a3?: number, pivot?: readonly number[]) => unknown, inView: (x: number, z: number, m?: number) => boolean) {
    const L = worldNow().life;
    const t = sim.clock;
    const [, , , winter] = seasonMix(sim.clock);
    const day = daylight(sim.clock);
    // in the depths of winter the shallows freeze and the ducks, frogs and crabs keep out of sight
    const cold = winter > 0.6;
    const seen = (x: number, z: number) => inView(x, z, 2) && canSee(sim, p, x, z);
    /** along a circle about a spot: where, and which way it faces */
    const round = (sp: { x: number; z: number; r: number }, a: number): [number, number, number] => [sp.x + Math.cos(a) * sp.r, sp.z + Math.sin(a) * sp.r, Math.atan2(-Math.sin(a), Math.cos(a))];
    if (!cold) {
      for (const d of L.ducks) {
        if (!seen(d.x, d.z)) continue;
        // a mother and her ducklings in a line, paddling slowly round
        const a = d.s * 6.3 + (t * 0.1) / Math.max(0.4, d.r);
        for (let k = 0; k < 4; k++) {
          const [x, z, yaw] = round(d, a - (k * 0.2) / Math.max(0.4, d.r));
          const bob = Math.sin(t * 2 + k) * 0.004;
          put(k === 0 ? "duck" : "duckling", () => duckModel(k > 0), x, WATER_Y + bob, z, yaw, k === 0 ? 1.3 : 1.2, NOBODY);
        }
      }
      for (const f of L.frogs) if (seen(f.x, f.z)) put("frog", frogModel, f.x, WATER_Y + 0.004, f.z, f.s * 6.3, 1.4, NOBODY);
      for (const c of L.crabs) {
        if (!seen(c.x, c.z)) continue;
        // scuttling to and fro along the sand, sideways
        const k = Math.sin(t * 0.6 + c.s * 20);
        const x = c.x + Math.sign(k) * Math.min(1, Math.abs(k) * 1.4) * c.r;
        put("crab", crabModel, x, heightAt(x, c.z), c.z, 0, 1.3, NOBODY);
      }
    }
    if (winter < 0.85)
      for (const h of L.herons) if (seen(h.x, h.z)) put("heron", heronModel, h.x, WATER_Y, h.z, h.s * 6.3, 1.4, NOBODY, 0, 99, 0, 0, t * 0.7 + h.s * 9, 0.9, HERON_PIVOT);
    if (day > 0.25)
      for (const g of L.gulls) {
        if (!inView(g.x, g.z, 4)) continue;
        // a few gulls wheeling over the coast, mostly gliding, now and then flapping
        for (let k = 0; k < 3; k++) {
          const a = g.s * 6.3 + t * 0.35 + k * 2.1;
          const r = g.r * (0.8 + k * 0.15);
          const x = g.x + Math.cos(a) * r;
          const z = g.z + Math.sin(a) * r;
          if (!canSee(sim, p, x, z)) continue;
          const flap = Math.sin(t * 9 + k * 3) > 0.2 && Math.sin(t * 0.8 + k + g.s * 5) > 0.3;
          put(flap ? "gullUp" : "gull", () => gullModel(flap), x, 1.4 + k * 0.18 + Math.sin(t * 0.5 + k) * 0.08, z, Math.atan2(-Math.sin(a), Math.cos(a)), 1.5, NOBODY);
        }
      }
    for (const d of L.dolphins) {
      if (!seen(d.x, d.z)) continue;
      // a pod of two swimming round, each leaping every few seconds
      for (let k = 0; k < 2; k++) {
        const a = d.s * 6.3 + t * 0.12 - k * 0.25;
        const [x0, z0, yaw] = round(d, a);
        const x = x0 + Math.sin(yaw + Math.PI / 2) * k * 0.25;
        const z = z0 + Math.cos(yaw + Math.PI / 2) * k * 0.25;
        const ph = (t / 6 + d.s + k * 0.37) % 1;
        if (ph < 0.22) {
          const u = ph / 0.22;
          const frame = u < 0.36 ? 0 : u < 0.64 ? 1 : 2;
          put(`dolphin${frame}`, () => dolphinModel(frame), x, WATER_Y + Math.sin(u * Math.PI) * 0.42 - 0.04, z, yaw, 2, NOBODY);
          // white water where it leaves the sea and where it comes back down
          if (u < 0.35) put("splash", splashModel, x - Math.sin(yaw) * 0.25, WATER_Y, z - Math.cos(yaw) * 0.25, 0, 1.6 * (1 - u * 2), NOBODY);
          if (u > 0.7) put("splash", splashModel, x + Math.sin(yaw) * 0.25, WATER_Y, z + Math.cos(yaw) * 0.25, 0, 1.6 * (u - 0.6) * 2.5, NOBODY);
        } else if (ph < 0.7) put("dolphinFin", () => dolphinModel(-1), x, WATER_Y, z, yaw, 2, NOBODY);
      }
    }
    for (const w of L.whales) {
      if (!seen(w.x, w.z)) continue;
      // every so often a whale surfaces, blows, and dives with its tail in the air
      const ph = (t / 26 + w.s) % 1;
      const [x, z, yaw] = round(w, w.s * 6.3 + t * 0.03);
      if (ph < 0.3) {
        const u = ph / 0.3;
        put("whale", () => whaleModel(false), x, WATER_Y + Math.sin(u * Math.PI) * 0.12 - 0.06, z, yaw, 1.5, NOBODY);
        // foam breaking round its back
        put("splash", splashModel, x, WATER_Y, z, t * 0.2, 2.4 * Math.sin(u * Math.PI) + 0.01, NOBODY);
        if (u > 0.2 && u < 0.5) {
          const v = (u - 0.2) / 0.3;
          put("spout", spoutModel, x + Math.sin(yaw) * 0.55, WATER_Y + 0.08, z + Math.cos(yaw) * 0.55, 0, 1.2 * Math.sin(v * Math.PI) + 0.01, NOBODY);
        }
      } else if (ph < 0.38) {
        const u = (ph - 0.3) / 0.08;
        put("whaleTail", () => whaleModel(true), x - Math.sin(yaw) * 0.4, WATER_Y - 0.25 + Math.sin(u * Math.PI) * 0.35, z - Math.cos(yaw) * 0.4, yaw, 1.5, NOBODY);
        put("splash", splashModel, x - Math.sin(yaw) * 0.4, WATER_Y, z - Math.cos(yaw) * 0.4, 0, 3 * Math.sin(u * Math.PI) + 0.01, NOBODY);
      }
    }
  }

  // ── gathering what to draw ──
  private collect(sim: Sim, p: PlayerId, r: { x0: number; x1: number; z0: number; z1: number }) {
    const batches = new Map<string, Batch>();
    const put = (key: string, make: () => Mesh, x: number, y: number, z: number, yaw: number, scale: number, team: number, flash = 0, clip = 99, a0 = 0, a1 = 0, a2 = 0, a3 = 0, pivot?: readonly number[]) => {
      let b = batches.get(key);
      if (!b) {
        b = { m: model(key, make, pivot), key, data: [] };
        batches.set(key, b);
      }
      b.data.push(x, y, z, yaw, scale, team, flash, clip, a0, a1, a2, a3);
      return b.m;
    };
    const inView = (x: number, z: number, m = 0) => x >= r.x0 - m && x <= r.x1 + m && z >= r.z0 - m && z <= r.z1 + m;
    const explored = sim.explored[p];
    // (the test panel can switch every model back to the smooth look, to compare the speed)
    const smooth = (window as unknown as { __voxSmooth?: boolean }).__voxSmooth === true;
    // trees and other things to gather
    for (const n of sim.nodes) {
      if (n.farm || !inView(n.x + 0.5, n.y + 0.5)) continue;
      if (!explored[n.y * COLS + n.x]) continue;
      const h1 = hash(n.x, n.y, 1);
      const h2 = hash(n.x, n.y, 2);
      const x = n.x + 0.5 + (hash(n.x, n.y, 3) - 0.5) * 0.3;
      const z = n.y + 0.5 + (hash(n.x, n.y, 4) - 0.5) * 0.3;
      const y = heightAt(x, z);
      if (n.sea) {
        if (n.amount <= 0) continue;
        for (let k = 0; k < 3; k++) {
          const a = sim.clock * (0.8 + k * 0.15) + k * 2.1 + h1 * 6;
          const rr = 0.18 + k * 0.07;
          put("fish", fishModel, n.x + 0.5 + Math.cos(a) * rr, WATER_Y + 0.012, n.y + 0.5 + Math.sin(a) * rr, -a, 1, NOBODY);
        }
        // now and then one leaps clear of the water
        const ph = (sim.clock / 7 + h1) % 1;
        if (ph < 0.1 && canSee(sim, p, n.x + 0.5, n.y + 0.5)) {
          const u = ph / 0.1;
          const dir = h2 * 6.3;
          const fx = n.x + 0.5 + Math.sin(dir) * (u - 0.5) * 0.45;
          const fz = n.y + 0.5 + Math.cos(dir) * (u - 0.5) * 0.45;
          const frame = u < 0.36 ? 0 : u < 0.64 ? 1 : 2;
          put(`leap${frame}`, () => leapFishModel(frame), fx, WATER_Y + Math.sin(u * Math.PI) * 0.26, fz, dir, 1.2, NOBODY);
        }
        continue;
      }
      if (n.meat) {
        // a carcass, shrinking as it is cut up
        if (n.amount <= 0) continue;
        const kind = n.meat;
        const left = Math.min(1, n.amount / BEASTS[kind].food);
        const sz = kind === "rabbit" ? 1.2 : kind === "deer" ? 1.45 : 1.35;
        put(`carcass${kind}`, () => beastModel(kind, true), n.x + 0.5, y, n.y + 0.5, h2 * 6.3, sz * (0.6 + 0.4 * left), NOBODY);
        continue;
      }
      // something grown back starts small
      const grow = n.grew !== undefined && n.amount > 0 ? Math.min(1, 0.2 + (sim.clock - n.grew) / 5) : 1;
      if (n.kind === "wood") {
        if (n.amount <= 0) {
          // no stump poking through whatever was built where the tree stood
          if (!takenCell(sim, n.x, n.y)) put(smooth ? "stump" : "vstump", smooth ? stumpModel : () => this.vox.stumpMesh(), x, y, z, h2 * 6.3, 1, NOBODY);
          continue;
        }
        const t = h1 < 0.42 ? 0 : h1 < 0.72 ? 1 : h1 < 0.86 ? 2 : 3;
        // (a tree that has been chopped at is drawn from its own boxes, with the cuts in it)
        if (!smooth && this.vox.hiddenNode(n.id)) continue;
        put(smooth ? `tree${t}` : `vtree${t}`, smooth ? () => treeModel(t) : () => this.vox.treeMesh(t), x, y, z, h2 * 6.3, (0.85 + hash(n.x, n.y, 5) * 0.35) * grow, NOBODY);
        continue;
      }
      if (n.amount <= 0) continue;
      const full = n.kind === "food" ? 220 : n.kind === "gold" ? 400 : 340;
      const v = (h1 * 3) | 0;
      if (!smooth && this.vox.hiddenNode(n.id)) continue;
      put(smooth ? `node${n.kind}${v}` : `vnode${n.kind}${v}`, smooth ? () => nodeModel(n.kind as "food", v) : () => this.vox.nodeMesh(n.kind as "food", v), n.x + 0.5, y, n.y + 0.5, h2 * 6.3, (0.75 + 0.45 * Math.min(1, n.amount / full)) * grow, NOBODY);
    }
    // buildings
    const walls = new Set<number>();
    const plain = new Set<number>();
    for (const b of sim.buildings) {
      if (!(b.seen & (1 << sim.lead[p]))) continue;
      if (BUILDINGS[b.kind].wall) {
        walls.add((b.ty * COLS + b.tx) * 16 + b.owner);
        plain.add((b.ty * COLS + b.tx) * 16 + b.owner);
      }
      // walls run on into a Tower built along them
      else if (b.kind === "tower") for (let y = b.ty; y < b.ty + BUILDINGS.tower.h; y++) for (let x = b.tx; x < b.tx + BUILDINGS.tower.w; x++) walls.add((y * COLS + x) * 16 + b.owner);
    }
    /** a Tower that is part of a wall: the wall runs on through it, in each line it joins (up 1, right 2, down 4, left 8) */
    const through = (b: Building) => {
      const key = (x: number, y: number) => (y * COLS + x) * 16 + b.owner;
      const { w, h } = BUILDINGS.tower;
      const out: { x: number; y: number; m: number }[] = [];
      if (!wallTop(sim, b.owner, b.tx, b.ty)) return out;
      for (let y = b.ty; y < b.ty + h; y++)
        for (let x = b.tx; x < b.tx + w; x++) {
          const across = plain.has(key(b.tx - 1, y)) || plain.has(key(b.tx + w, y));
          const along = plain.has(key(x, b.ty - 1)) || plain.has(key(x, b.ty + h));
          if (across || along) out.push({ x, y, m: (along ? 5 : 0) | (across ? 10 : 0) });
        }
      return out;
    };
    const linked = (b: Building) => {
      let m = 0;
      const at = (dx: number, dy: number) => walls.has(((b.ty + dy) * COLS + b.tx + dx) * 16 + b.owner);
      if (at(0, -1)) m |= 1;
      if (at(1, 0)) m |= 2;
      if (at(0, 1)) m |= 4;
      if (at(-1, 0)) m |= 8;
      return m;
    };
    // a bridge joins the shore and more bridge on either side
    const spans = new Set<number>();
    for (const b of sim.buildings) if (BUILDINGS[b.kind].bridge && b.hp > 0) spans.add(b.ty * COLS + b.tx);
    const bridged = (b: Building) => {
      let m = 0;
      const at = (dx: number, dy: number) => {
        const x = b.tx + dx;
        const y = b.ty + dy;
        return x >= 0 && y >= 0 && x < COLS && y < ROWS && (spans.has(y * COLS + x) || terrainAt(x, y) !== "water");
      };
      if (at(0, -1)) m |= 1;
      if (at(1, 0)) m |= 2;
      if (at(0, 1)) m |= 4;
      if (at(-1, 0)) m |= 8;
      // and which of those sides are the shore itself, where it gets a landing
      const shore = (dx: number, dy: number) => {
        const x = b.tx + dx;
        const y = b.ty + dy;
        return x >= 0 && y >= 0 && x < COLS && y < ROWS && !spans.has(y * COLS + x) && terrainAt(x, y) !== "water";
      };
      if (shore(0, -1)) m |= 16;
      if (shore(1, 0)) m |= 32;
      if (shore(0, 1)) m |= 64;
      if (shore(-1, 0)) m |= 128;
      return m;
    };
    const rallyB = sim.sel[p].building;
    for (const b of sim.buildings) {
      if (!(b.seen & (1 << sim.lead[p]))) continue;
      const s = BUILDINGS[b.kind];
      const cx = b.tx + s.w / 2;
      const cz = b.ty + s.h / 2;
      // a building stands on the lie of the land under it (never sunk into a gorge: it spans it)
      let by = 0;
      if (!s.bridge && !s.wall) {
        let sum = 0;
        for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) sum += reliefAt(b.tx + x + 0.5, b.ty + y + 0.5);
        by = Math.max(0, sum / (s.w * s.h));
      }
      if (!inView(cx, cz, 3)) continue;
      const style = sim.style[b.owner];
      const age = ageOf(sim, b.owner);
      // (a Storehouse's look also shows how often it was enlarged)
      const links = s.wall ? linked(b) : s.bridge ? bridged(b) : b.kind === "store" ? (b.level ?? 0) : 0;
      const yaw = s.wall || s.bridge ? 0 : topHalf(b.owner) ? Math.PI : 0;
      const kind = b.kind as BuildingKind;
      const key = smooth ? `b${b.kind}${style}${age}${links}` : this.vox.key(kind, style, age, links, b.owner);
      const built = b.progress >= 1;
      // everything is built of cubes: whole until it is hurt, then the cubes that are left (drawn by the voxel pass)
      const solid = smooth ? () => buildingModel(kind, style, age, links) : () => this.vox.buildingMesh(kind, style, age, links, b.owner);
      const m = model(key, solid);
      const clip = built ? 99 : Math.max(0.02, b.progress) * m.height;
      if (!this.vox.hidden(b.id)) put(key, solid, cx, by, cz, yaw, 1, b.owner, 0, clip);
      else {
        // (its moving bits, such as flags, stay as they are)
        const mk = `${key}m`;
        const moving = this.movingOf.get(mk);
        if (moving === undefined) this.movingOf.set(mk, this.vox.buildingMoving(kind, style, age, links, b.owner) ? true : false);
        if (moving) put(mk, () => this.vox.buildingMoving(kind, style, age, links, b.owner)!, cx, by, cz, yaw, 1, b.owner, 0, clip);
      }
      // the wall it is part of runs on through a Tower
      if (b.kind === "tower" && built) {
        for (const c of through(b)) put(smooth ? `bwall${style}${age}${c.m}` : this.vox.key("wall", style, age, c.m, b.owner), smooth ? () => buildingModel("wall", style, age, c.m) : () => this.vox.buildingMesh("wall", style, age, c.m, b.owner), c.x + 0.5, 0, c.y + 0.5, 0, 1, b.owner, 0, 99);
      }
      if ((!built || b.upgrade) && !s.bridge) {
        const sh = Math.min(2.4, m.height * 0.9);
        put(`sc${s.w}${s.h}${Math.round(sh * 10)}`, () => scaffold(s.w, s.h, sh), cx, by, cz, yaw, 1, b.owner);
        if (!built) put(`site${s.w}${s.h}`, () => siteModel(s.w, s.h), cx, by, cz, yaw, 1, b.owner);
      }
      // a gathering flag for the picked building
      if (b.id === rallyB && b.owner === sim.lead[p] && b.rally) put("rally", rallyModel, b.rally.x, heightAt(b.rally.x, b.rally.y), b.rally.y, 0, 1, b.owner);
    }
    // units
    const nodeById = new Map<number, (typeof sim.nodes)[number]>();
    for (const n of sim.nodes) nodeById.set(n.id, n);
    for (const u of sim.units) {
      if (!inView(u.x, u.y, 1)) continue;
      if (u.owner !== sim.lead[p] && !canSee(sim, p, u.x, u.y)) continue;
      this.unit(sim, u, put, nodeById);
    }
    // wild animals
    for (const a of sim.animals) {
      if (a.hp <= 0 || !inView(a.x, a.y, 1) || !canSee(sim, p, a.x, a.y)) continue;
      const moving = a.mode === "walk" || a.mode === "flee" || a.mode === "chase" || a.mode === "home";
      const fast = a.mode === "flee" || a.mode === "chase";
      const yaw = Math.atan2(a.fx, a.fy || 0.0001);
      // rabbits hop; the others trot, and deer and boar graze when still
      const hop = a.kind === "rabbit" && moving ? Math.abs(Math.sin(a.anim * 1.6)) * 0.08 : 0;
      // heads down to graze (or, for wolves, to eat at a kill); up when watching someone
      const graze = !moving && a.mode !== "alert" && (a.kind !== "wolf" || a.mode === "eat") ? -0.45 : 0;
      const scale = a.kind === "rabbit" ? 1.2 : a.kind === "deer" ? 1.45 : 1.35;
      // about half the deer are stags with antlers
      const stag = a.kind !== "deer" || a.id % 2 === 0;
      put(`beast${a.kind}${stag ? "" : "doe"}`, () => beastModel(a.kind, false, stag), a.x, heightAt(a.x, a.y) + hop, a.y, yaw, scale, NOBODY, a.flash > 0 ? 0.6 : 0, 99,
        a.anim * 1.4, moving && a.kind !== "rabbit" ? (fast ? 0.75 : 0.45) : 0, sim.clock * 0.9 + a.id, graze, BEAST_PIVOTS[a.kind] ?? BEAST_PIVOT);
    }
    this.life(sim, p, put, inView);
    for (const f of this.flags) put("bigflag", bigFlagModel, f.x, heightAt(f.x, f.z), f.z, topHalf(f.owner) ? Math.PI : 0, f.scale, f.owner);
    // arrows and cannonballs
    for (const a of sim.arrows) {
      if (!inView(a.x, a.y) || !canSee(sim, p, a.x, a.y)) continue;
      const yaw = Math.atan2(a.tx - a.x, a.ty - a.y);
      const left = Math.hypot(a.tx - a.x, a.ty - a.y);
      const y = 0.3 + Math.min(0.6, left * 0.12);
      put(a.ball ? "ball" : "arrow", () => arrowModel(!!a.ball), a.x, y, a.y, yaw, 1, a.owner);
    }
    return batches;
  }

  private unit(sim: Sim, u: Unit, put: (key: string, make: () => Mesh, x: number, y: number, z: number, yaw: number, scale: number, team: number, flash?: number, clip?: number, a0?: number, a1?: number, a2?: number, a3?: number, pivot?: readonly number[]) => Model, nodes: Map<number, Sim["nodes"][number]>) {
    const style = sim.style[u.owner];
    const yaw = Math.atan2(u.fx, u.fy);
    const flash = u.flash > 0 ? 0.65 : 0;
    const walking = u.order.t === "move" || u.path.length > 0;
    // on a bridge, people walk on its deck
    // (an archer up on a stone wall walks along its top)
    const y = bridgeAt(sim, u.x, u.y) ? BRIDGE_DECK : heightAt(u.x, u.y) + (u.onWall ? 1 : 0);
    const smoothAll = (window as unknown as { __voxSmooth?: boolean }).__voxSmooth === true;
    if (UNITS[u.kind].naval) {
      const bob = Math.sin(sim.clock * 2.1 + u.id) * 0.018;
      const age = ageOf(sim, u.owner);
      // a hurt boat is drawn from its own boxes (the voxel pass); only its sails stay smooth
      if (!smoothAll && this.vox.hiddenUnit(u.id)) {
        const sails = this.vox.partsOf(`ship${u.kind}${age}`, () => shipModel(u.kind, age));
        if (sails) put(`ship${u.kind}${age}m`, () => sails, u.x, WATER_Y + 0.02 + bob, u.y, yaw, 1.45, u.owner, flash);
        return;
      }
      put(`ship${u.kind}${age}`, () => shipModel(u.kind, age), u.x, WATER_Y + 0.02 + bob, u.y, yaw, 1.45, u.owner, flash);
      return;
    }
    const skin = u.id % 3;
    if (u.kind === "rider") {
      const age = ageOf(sim, u.owner);
      put(`rider${style}${skin}${age}`, () => riderModel(style, skin, age), u.x, y, u.y, yaw, 1.25, u.owner, flash, 99, u.anim * 2.4, walking ? 0.55 : 0, 0, 0, HORSE_PIVOT);
      return;
    }
    if (u.kind === "ram") {
      if (!smoothAll && this.vox.hiddenUnit(u.id)) {
        const wheels = this.vox.partsOf("ram", ramModel);
        if (wheels) put("ramm", () => wheels, u.x, y, u.y, yaw, 1.2, u.owner, flash);
        return;
      }
      put("ram", ramModel, u.x, y, u.y, yaw, 1.2, u.owner, flash);
      return;
    }
    const working = (u.order.t === "gather" || u.order.t === "build" || u.order.t === "attack") && !u.path.length;
    let tool: "none" | "axe" | "pick" | "hoe" | "hammer" | "basket" = "none";
    if (u.kind === "villager") {
      if (u.order.t === "build") tool = "hammer";
      else if (u.order.t === "gather") {
        const n = nodes.get(u.order.node);
        tool = !n ? "none" : n.kind === "wood" ? "axe" : n.kind === "food" ? (n.farm ? "hoe" : "basket") : "pick";
      }
    }
    const carry = u.kind === "villager" && u.carry >= 1 ? (u.carryType ?? "") : "";
    const age = ageOf(sim, u.owner);
    const key = `p${u.kind}${style}${skin}${tool}${carry}${age}`;
    put(key, () => personModel(u.kind, style, skin, tool, carry, age), u.x, y, u.y, yaw, 1.3, u.owner, flash, 99,
      u.anim * 1.6, walking ? 0.6 : 0, sim.clock * 9 + u.id, working ? 1.2 : 0, PERSON_PIVOT);
  }

  private drawDecals(sim: Sim, p: PlayerId) {
    const gl = this.gl;
    const d: number[] = [];
    const add = (cx: number, cz: number, hw: number, hh: number, c: [number, number, number, number], shape: number, width = 0.25, y = 0.04) => d.push(cx, cz, hw, hh, c[0], c[1], c[2], c[3], shape, width, 0, y);
    const pick: [number, number, number, number] = [1, 0.96, 0.62, 0.95];
    const chosen = new Set(sim.sel[p].units);
    for (const u of sim.units) {
      if (!chosen.has(u.id)) continue;
      const naval = !!UNITS[u.kind].naval;
      const r = naval ? 0.62 : u.kind === "rider" || u.kind === "ram" ? 0.4 : 0.3;
      add(u.x, u.y, r, r, pick, 0, 0.32, naval ? WATER_Y + 0.02 : heightAt(u.x, u.y) + 0.03 + (u.onWall ? 1 : 0));
    }
    const bsel = sim.sel[p].building;
    for (const b of sim.buildings) {
      const s = BUILDINGS[b.kind];
      // a soft dark patch under each building, so it sits on the ground
      if (b.seen & (1 << sim.lead[p]) && b.kind !== "farm" && !s.wall && !s.bridge) add(b.tx + s.w / 2, b.ty + s.h / 2, s.w * 0.58, s.h * 0.58, [0.05, 0.08, 0.02, 0.22], 2, 0, 0.035);
      if (b.id !== bsel) continue;
      add(b.tx + s.w / 2, b.ty + s.h / 2, s.w / 2 + 0.06, s.h / 2 + 0.06, [1, 0.96, 0.62, 0.55], 1, 0, 0.05);
      if (b.owner === sim.lead[p] && b.rally) {
        // a dotted line to the gathering flag
        const x0 = b.tx + s.w / 2, z0 = b.ty + s.h / 2, x1 = b.rally.x, z1 = b.rally.y;
        const l = Math.hypot(x1 - x0, z1 - z0);
        for (let t = 0.35; t < l; t += 0.35) add(x0 + ((x1 - x0) * t) / l, z0 + ((z1 - z0) * t) / l, 0.06, 0.06, [1, 0.97, 0.82, 0.8], 2, 0, 0.06);
      }
    }
    // sentry routes: the chosen sentries' routes, and one being marked out
    const dots = (pts: { x: number; y: number }[], c: [number, number, number, number], top: PlayerId | -1 = -1) => {
      // just above the ground or the water, or on a wall's top for those who walk along walls
      const at = (x: number, y: number) => Math.max(heightAt(x, y), WATER_Y) + 0.06 + (top >= 0 && wallTop(sim, top as PlayerId, Math.floor(x), Math.floor(y)) ? 1 : 0);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!;
        // each point a ring round a dot
        add(a.x, a.y, 0.26, 0.26, c, 0, 0.5, at(a.x, a.y));
        add(a.x, a.y, 0.13, 0.13, c, 2, 0, at(a.x, a.y));
        const b2 = pts[i + 1];
        if (!b2) continue;
        const l = Math.hypot(b2.x - a.x, b2.y - a.y);
        for (let t = 0.4; t < l; t += 0.4) {
          const x = a.x + ((b2.x - a.x) * t) / l, y = a.y + ((b2.y - a.y) * t) / l;
          add(x, y, 0.1, 0.1, c, 2, 0, at(x, y));
        }
      }
    };
    const routes = new Set<string>();
    for (const id of sim.sel[p].units) {
      const u = sim.units.find((v) => v.id === id);
      if (!u?.route || u.owner !== sim.lead[p]) continue;
      const key = u.route.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(";");
      if (routes.has(key)) continue;
      routes.add(key);
      dots(u.route, [0.62, 0.95, 1, 0.75], u.onWall ? u.owner : -1);
    }
    const marking = sim.route?.[p];
    if (marking) {
      const first = sim.sel[p].units.map((id) => sim.units.find((v) => v.id === id)).find((v) => v);
      dots(first ? [{ x: first.x, y: first.y }, ...marking] : marking, [1, 0.93, 0.45, 0.9], first?.onWall ? first.owner : -1);
    }
    for (const m of this.marks) add(m.x + m.w / 2, m.z + m.h / 2, m.w / 2, m.h / 2, m.c, 3, 0, 0.06);
    const anchor = sim.place[p] && sim.anchor[p];
    if (anchor) add(anchor.x + 0.5, anchor.y + 0.5, 0.5, 0.5, [1, 0.94, 0.5, 0.55], 1, 0, 0.06);
    const bad = sim.bad[p];
    if (bad) add(bad.tx + bad.w / 2, bad.ty + bad.h / 2, bad.w / 2, bad.h / 2, [0.95, 0.25, 0.18, 0.6], 1, 0, 0.07);
    // the building about to be placed, where the mouse points
    for (const gh of ghostOf(sim, p)) add(gh.tx + gh.w / 2, gh.ty + gh.h / 2, gh.w / 2, gh.h / 2, gh.ok ? [0.55, 0.95, 0.45, 0.5] : [0.95, 0.25, 0.18, 0.55], 3, 0, 0.07);
    // ripples over fish
    for (const n of sim.nodes) if (n.sea && n.amount > 0 && sim.explored[p][n.y * COLS + n.x]) {
      const t = (sim.clock * 0.6 + hash(n.x, n.y, 1)) % 1;
      add(n.x + 0.5, n.y + 0.5, 0.2 + t * 0.35, 0.2 + t * 0.35, [1, 1, 1, 0.35 * (1 - t)], 0, 0.12, WATER_Y + 0.015);
    }
    if (!d.length) return;
    const pr = this.prog.decal;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u("uVP"), false, this.vp);
    gl.uniform1f(pr.u("uTime"), sim.clock);
    gl.bindVertexArray(this.decalVao);
    const buf = this.scratch(new Float32Array(d));
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 48, 0);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 48, 16);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 48, 32);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -4);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, d.length / 12);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  private scratchBufs: WebGLBuffer[] = [];
  private scratchAt = 0;
  private scratch(data: Float32Array) {
    const gl = this.gl;
    if (this.scratchAt >= this.scratchBufs.length) this.scratchBufs.push(gl.createBuffer()!);
    const b = this.scratchBufs[this.scratchAt++ % 4]!;
    if (this.scratchAt >= 4) this.scratchAt = 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    return b;
  }

  private drawSprites(sim: Sim, p: PlayerId, r: { x0: number; x1: number; z0: number; z1: number }) {
    const gl = this.gl;
    const d: number[] = [];
    const add = (x: number, y: number, z: number, size: number, c: [number, number, number, number]) => d.push(x, y, z, size, c[0], c[1], c[2], c[3]);
    const t = sim.clock;
    for (const b of sim.buildings) {
      if (!(b.seen & (1 << sim.lead[p])) || b.progress < 1) continue;
      const s = BUILDINGS[b.kind];
      const cx = b.tx + s.w / 2;
      const cz = b.ty + s.h / 2;
      if (cx < r.x0 - 2 || cx > r.x1 + 2 || cz < r.z0 - 2 || cz > r.z1 + 2) continue;
      if (!canSee(sim, p, cx, cz)) continue;
      const m = models.get(`b${b.kind}${sim.style[b.owner]}${ageOf(sim, b.owner)}0`);
      const top = m ? m.height : 1;
      const f = b.hp / fullHp(sim, b.owner, b.kind);
      // smoke from a damaged building, and flames when it is badly hurt
      if (f < 0.66 && !s.wall) {
        for (let k = 0; k < 5; k++) {
          const ph = (t * 0.35 + k / 5 + hash(b.id, k, 1)) % 1;
          add(cx + (hash(b.id, k, 2) - 0.5) * s.w * 0.6 + ph * 0.3, top * 0.7 + ph * 1.6, cz + (hash(b.id, k, 3) - 0.5) * s.h * 0.5, 0.18 + ph * 0.32, [0.26, 0.24, 0.22, 0.55 * (1 - ph)]);
        }
        if (f < 0.36)
          for (let k = 0; k < 4; k++) {
            const ph = (t * 1.3 + k / 4 + hash(b.id, k, 4)) % 1;
            add(cx + (hash(b.id, k, 5) - 0.5) * s.w * 0.6, top * 0.55 + ph * 0.4, cz + (hash(b.id, k, 6) - 0.5) * s.h * 0.4, 0.16 * (1 - ph * 0.6), [1, 0.55 + ph * 0.3, 0.15, 0.9 * (1 - ph)]);
          }
      }
      // a curl of smoke from home chimneys
      const style = sim.style[b.owner];
      if ((b.kind === "house" || b.kind === "manor" || b.kind === "smithy" || b.kind === "town") && style !== 3 && (style !== 2 || b.kind !== "smithy")) {
        const flip = topHalf(b.owner) ? -1 : 1;
        const [ox, oz, oy] = b.kind === "town" ? (style === 2 ? [0, 0.1, 2.1] : style === 1 ? [0, -0.3, 2.5] : [0.7, -0.6, 2.2]) : b.kind === "smithy" ? [0.7, 0.05, 1.4] : style === 2 ? [0, 0, b.kind === "manor" ? 1.9 : 1.4] : [-(b.kind === "manor" ? 1.9 : 1.75) * 0.28, -(b.kind === "manor" ? 1.8 : 1.6) * 0.12, b.kind === "manor" ? 1.9 : 1.45];
        for (let k = 0; k < 4; k++) {
          const ph = (t * 0.22 + k / 4 + hash(b.id, k, 7)) % 1;
          add(cx + flip * ox + ph * 0.35 + Math.sin(t + k) * 0.05, oy + ph * 1.1, cz + flip * oz - ph * 0.1, 0.07 + ph * 0.2, [0.92, 0.92, 0.9, 0.42 * (1 - ph) * Math.min(1, ph * 6)]);
        }
      }
    }
    for (const q of sim.particles) {
      if (!canSee(sim, p, q.x, q.y)) continue;
      const k = q.life / q.max;
      const n = parseInt(q.color.slice(1, 7), 16);
      const c: [number, number, number, number] = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
      add(q.x, 0.15 + Math.sin(k * Math.PI) * 0.25, q.y, (q.size / 32) * 0.9, c);
    }
    if (!d.length) return;
    const pr = this.prog.sprite;
    gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u("uVP"), false, this.vp);
    // the camera's right and up, for sprites that face it
    const v = this.vp;
    const right = norm([v[0]!, v[4]!, v[8]!]);
    const up = norm([v[1]!, v[5]!, v[9]!]);
    gl.uniform3fv(pr.u("uRight"), right);
    gl.uniform3fv(pr.u("uUp"), up);
    gl.uniform2f(pr.u("uMap"), COLS, ROWS);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fogTex);
    gl.uniform1i(pr.u("uFog"), 1);
    gl.bindVertexArray(this.spriteVao);
    const buf = this.scratch(new Float32Array(d));
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 0);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, d.length / 8);
  }

  /** Health bars and floating numbers, sharp on the canvas above. */
  overlay(g: CanvasRenderingContext2D, sim: Sim, p: PlayerId, unitHp: (u: Unit) => number) {
    const c = g.canvas;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.setTransform(c.width / this.w, 0, 0, c.height / this.h, 0, 0);
    const bar = (x: number, y: number, w: number, f: number) => {
      g.fillStyle = "rgba(20,16,10,.75)";
      g.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
      g.fillStyle = f > 0.6 ? "#7ed957" : f > 0.3 ? "#f2c94c" : "#eb5a46";
      g.fillRect(x - w / 2, y, w * Math.max(0, f), 3);
    };
    const chosen = new Set(sim.sel[p].units);
    const k = this.ppt / 32;
    for (const u of sim.units) {
      const full = unitHp(u);
      if (!chosen.has(u.id) && u.hp >= full - 0.5) continue;
      if (u.owner !== sim.lead[p] && !canSee(sim, p, u.x, u.y)) continue;
      const naval = !!UNITS[u.kind].naval;
      const s = this.screen(u.x, naval ? 0.75 : 0.95, u.y);
      if (!s || s[0] < -20 || s[1] < -20 || s[0] > this.w + 20 || s[1] > this.h + 20) continue;
      bar(s[0], s[1], Math.max(12, 18 * k), u.hp / full);
    }
    for (const b of sim.buildings) {
      if (!(b.seen & (1 << sim.lead[p]))) continue;
      const full = fullHp(sim, b.owner, b.kind);
      if (sim.sel[p].building !== b.id && b.hp >= full - 0.5) continue;
      const s0 = BUILDINGS[b.kind];
      const m = models.get(`b${b.kind}${sim.style[b.owner]}${ageOf(sim, b.owner)}0`);
      const s = this.screen(b.tx + s0.w / 2, (m?.height ?? 1) + 0.25, b.ty + s0.h / 2);
      if (!s || s[0] < -60 || s[1] < -20 || s[0] > this.w + 60 || s[1] > this.h + 20) continue;
      bar(s[0], s[1], Math.max(20, s0.w * 22 * k), b.hp / full);
    }
    for (const a of sim.animals) {
      const full = BEASTS[a.kind].hp;
      if (a.hp >= full - 0.5 || !canSee(sim, p, a.x, a.y)) continue;
      const s = this.screen(a.x, 0.7, a.y);
      if (!s || s[0] < -20 || s[1] < -20 || s[0] > this.w + 20 || s[1] > this.h + 20) continue;
      bar(s[0], s[1], Math.max(12, 16 * k), a.hp / full);
    }
    // a small mark: how many shelter inside a building, or a ship's crew when short
    const badge = (x: number, y: number, text: string, warn: boolean) => {
      g.font = "bold 12px system-ui,sans-serif";
      const half = Math.max(0, g.measureText(text).width / 2 - 5);
      g.fillStyle = warn ? "rgba(70,18,12,.9)" : "rgba(28,22,14,.88)";
      g.strokeStyle = warn ? "#ff8a6a" : "#ffd98a";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x - half, y, 10.5, Math.PI / 2, Math.PI * 1.5);
      g.arc(x + half, y, 10.5, -Math.PI / 2, Math.PI / 2);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = "#ffe9b0";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, x, y + 0.5);
      g.textBaseline = "alphabetic";
    };
    const onView = (s: number[] | null): s is number[] => !!s && s[0]! > -20 && s[1]! > -20 && s[0]! < this.w + 20 && s[1]! < this.h + 20;
    for (const b of sim.buildings) {
      const n = b.inside?.length ?? 0;
      // (an empty tower of yours does not shoot: it says so)
      const empty = !n && b.kind === "tower" && b.owner === sim.lead[p] && b.progress >= 1;
      if (!(n && allied(sim, p, b.owner)) && !empty) continue;
      const s0 = BUILDINGS[b.kind];
      const m = models.get(`b${b.kind}${sim.style[b.owner]}${ageOf(sim, b.owner)}0`);
      const s = this.screen(b.tx + s0.w - 0.2, (m?.height ?? 1) * 0.8, b.ty + 0.2);
      if (onView(s)) badge(s[0]!, s[1]!, String(n), empty);
    }
    for (const u of sim.units) {
      const want = CREW[u.kind];
      if (!want || u.owner !== sim.lead[p] || (u.crew?.length ?? 0) >= want.need) continue;
      const s = this.screen(u.x + 0.35, 1.25, u.y);
      if (onView(s)) badge(s[0]!, s[1]!, `${u.crew?.length ?? 0}/${want.need}`, true);
    }
    g.font = "bold 12px system-ui,sans-serif";
    g.textAlign = "center";
    g.lineJoin = "round";
    for (const fl of sim.floaters) {
      if (!canSee(sim, p, fl.x, fl.y)) continue;
      const s = this.screen(fl.x, 0.9 + (0.9 - fl.life) * 0.6, fl.y);
      if (!s) continue;
      g.strokeStyle = "rgba(20,16,10,.85)";
      g.lineWidth = 3;
      g.strokeText(fl.text, s[0], s[1]);
      g.fillStyle = fl.color;
      g.fillText(fl.text, s[0], s[1]);
    }
  }

  /** What a tap at (x, y) from the view's middle touches: a unit, a building or a resource, else the ground. */
  tapAt(sim: Sim, p: PlayerId, x: number, y: number): { x: number; y: number } | null {
    const g = this.ground(x, y);
    if (!g) return null;
    if (sim.place[p]) return { x: g[0], y: g[1] };
    const sx = x + this.w / 2;
    const sy = y + this.h / 2;
    let best: { x: number; y: number; d: number } | null = null;
    const near = (wx: number, wy: number, h: number, r: number, gx: number, gy: number, prio = 0) => {
      const a = this.screen(wx, 0, wy);
      const b = this.screen(wx, h, wy);
      if (!a || !b) return;
      // inside a capsule from the foot to the top
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const l2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((sx - a[0]) * vx + (sy - a[1]) * vy) / l2));
      const dx = sx - (a[0] + vx * t), dy = sy - (a[1] + vy * t);
      const dist = Math.hypot(dx, dy);
      const rad = r * this.ppt;
      if (dist > rad) return;
      const score = dist / rad + prio - a[1] * 0.0001;
      if (!best || score < best.d) best = { x: gx, y: gy, d: score };
    };
    const vx0 = g[0] - 6, vx1 = g[0] + 6, vz0 = g[1] - 6, vz1 = g[1] + 8;
    for (const u of sim.units) {
      if (u.x < vx0 || u.x > vx1 || u.y < vz0 || u.y > vz1) continue;
      if (u.owner !== sim.lead[p] && !canSee(sim, p, u.x, u.y)) continue;
      const naval = !!UNITS[u.kind].naval;
      near(u.x, u.y, naval ? 0.6 : 0.7, naval ? 0.55 : 0.36, u.x, u.y, -0.3);
    }
    for (const a of sim.animals) {
      if (a.x < vx0 || a.x > vx1 || a.y < vz0 || a.y > vz1 || !canSee(sim, p, a.x, a.y)) continue;
      near(a.x, a.y, 0.45, a.kind === "rabbit" ? 0.3 : 0.4, a.x, a.y, -0.2);
    }
    for (const b of sim.buildings) {
      if (!(b.seen & (1 << sim.lead[p]))) continue;
      const s = BUILDINGS[b.kind];
      const cx = b.tx + s.w / 2, cz = b.ty + s.h / 2;
      if (cx < vx0 - 2 || cx > vx1 + 2 || cz < vz0 - 2 || cz > vz1 + 2) continue;
      if (b.kind === "farm") continue;
      const m = models.get(`b${b.kind}${sim.style[b.owner]}${ageOf(sim, b.owner)}0`);
      near(cx, cz, (m?.height ?? 1.2) * 0.8, Math.min(s.w, s.h) * 0.5, cx, cz, 0.2);
    }
    for (const n of sim.nodes) {
      if (n.farm || n.sea || n.amount <= 0) continue;
      if (n.x < vx0 || n.x > vx1 || n.y < vz0 || n.y > vz1) continue;
      if (!sim.explored[p][n.y * COLS + n.x]) continue;
      near(n.x + 0.5, n.y + 0.5, n.kind === "wood" ? 1.3 : 0.3, 0.42, n.x + 0.5, n.y + 0.5, 0.4);
    }
    const hit = best as { x: number; y: number } | null;
    return hit ? { x: hit.x, y: hit.y } : { x: g[0], y: g[1] };
  }
}
