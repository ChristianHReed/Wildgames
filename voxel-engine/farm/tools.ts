/**
 * The hand tools, seen in first person, and the arrows: every one of them is a voxel-engine model. Each is painted
 * into 1 cm cells (`Carver`), merged into boxes by `fromCells` and meshed by `faces`, the same path the world takes.
 * The mesh is built once per tool; each frame its vertices are posed by the swing and put in front of the eye.
 *
 * Poses: a tool turns about its grip. `tilt` tips its top toward the front, `turn` swings it to the left, `roll`
 * turns it about its own handle. The forearm is a voxel rod stretched from a fixed elbow to the grip, so the arm
 * follows the tool. The bow also bends its string to the nock and carries the nocked arrow back as it draws.
 */
import { fromCells, faces, encode, Out, smoothCells, type SmoothOpts } from "../voxelcore";
import { STEPS } from "./farm-scene";

export type ToolKind = "break" | "place" | "axe" | "scythe" | "sword" | "bow"
  /** the other weapons (game/arms.ts) */
  | "spear" | "waraxe"
  /** the game's tools (game/kit.ts): empty hands, the gardener's and the fisher's; the viewer leaves their taps to the game */
  | "hands" | "hoe" | "can" | "trowel" | "sickle" | "rod" | "pots" | "spade" | "pick";
/** tools whose taps only the game acts on (the sickle mows like the scythe when the game leaves a tap alone) */
export const GAME_TOOLS: ReadonlySet<ToolKind> = new Set<ToolKind>(["hands", "hoe", "can", "trowel", "rod", "pots", "spade", "pick"]);
type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

const WOOD: RGB = [0.55, 0.38, 0.22], WOOD_D: RGB = [0.4, 0.27, 0.15], GRIP: RGB = [0.3, 0.2, 0.13], LEATHER: RGB = [0.36, 0.22, 0.13];
const STEEL: RGB = [0.5, 0.52, 0.55], EDGE: RGB = [0.84, 0.86, 0.88], BRASS: RGB = [0.72, 0.56, 0.24], IRON: RGB = [0.33, 0.34, 0.36];
const SKIN: RGB = [0.87, 0.67, 0.52], SLEEVE: RGB = [0.32, 0.38, 0.52], FEATHER: RGB = [0.92, 0.9, 0.84], FEATHER_R: RGB = [0.72, 0.18, 0.14];
const STRING: RGB = [0.9, 0.87, 0.78];

/** tool cells are 1 cm */
const U = 0.01;

/** paints a model cell by cell (in metres, tool space), then hands it to the engine. Cells are 1 cm unless told
 * otherwise (the player character's body uses 2 cm) */
export class Carver {
  private cells = new Map<number, number>();
  /** how many cells are filled (0: nothing to mesh) */
  get size() { return this.cells.size; }
  constructor(readonly u = U) {}
  private key = (i: number, j: number, k: number) => ((i + 512) * 1024 + (j + 512)) * 1024 + (k + 512);
  cell(i: number, j: number, k: number, c: RGB) { this.cells.set(this.key(i, j, k), encode(c[0], c[1], c[2], STEPS)); }
  /** clear a cell (carve a notch, an eye socket) */
  clear(i: number, j: number, k: number) { this.cells.delete(this.key(i, j, k)); }
  /** every cell whose middle is inside the box */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB) {
    const u = this.u;
    for (let i = Math.round(x0 / u); i < Math.max(Math.round(x0 / u) + 1, Math.round(x1 / u)); i++)
      for (let j = Math.round(y0 / u); j < Math.max(Math.round(y0 / u) + 1, Math.round(y1 / u)); j++)
        for (let k = Math.round(z0 / u); k < Math.max(Math.round(z0 / u) + 1, Math.round(z1 / u)); k++) this.cell(i, j, k, c);
  }
  /** every cell in the box [lo, hi] whose middle `paint` gives a colour (null: leave it as it is) */
  fill(lo: V3, hi: V3, paint: (x: number, y: number, z: number) => RGB | null) {
    const u = this.u;
    for (let i = Math.floor(lo[0] / u); i < Math.ceil(hi[0] / u); i++) for (let j = Math.floor(lo[1] / u); j < Math.ceil(hi[1] / u); j++)
      for (let k = Math.floor(lo[2] / u); k < Math.ceil(hi[2] / u); k++) {
        const c = paint((i + 0.5) * u, (j + 0.5) * u, (k + 0.5) * u);
        if (c) this.cell(i, j, k, c);
      }
  }
  /** a round rod from a to b, `r` thick (at least one cell) */
  rod(a: V3, b: V3, r: number, c: RGB) {
    const u = this.u, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / (u * 0.5)));
    const R = Math.max(0, Math.round(r / u - 0.5));
    for (let s = 0; s <= n; s++) {
      const t = s / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t;
      const i0 = Math.floor(x / u), j0 = Math.floor(y / u), k0 = Math.floor(z / u);
      for (let di = -R; di <= R; di++) for (let dj = -R; dj <= R; dj++) for (let dk = -R; dk <= R; dk++)
        if (di * di + dj * dj + dk * dk <= R * R + 0.5) this.cell(i0 + di, j0 + dj, k0 + dk, c);
    }
  }
  /** the cells packed into a colour grid (with a cell of air all round), for the engine's meshers */
  private grid() {
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const at = (key: number) => [Math.floor(key / (1024 * 1024)) - 512, (Math.floor(key / 1024) % 1024) - 512, (key % 1024) - 512];
    for (const k of this.cells.keys()) { const p = at(k); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, p[a]!); hi[a] = Math.max(hi[a]!, p[a]!); } }
    lo = lo.map((v) => v - 1); hi = hi.map((v) => v + 1); // a cell of air all round (the engine never meshes the bottom layer's underside)
    const nx = hi[0]! - lo[0]! + 1, ny = hi[1]! - lo[1]! + 1, nz = hi[2]! - lo[2]! + 1, col = new Int32Array(nx * ny * nz);
    for (const [k, c] of this.cells) { const p = at(k); col[((p[1]! - lo[1]!) * nz + (p[2]! - lo[2]!)) * nx + (p[0]! - lo[0]!)] = c; }
    const u = this.u;
    return { col, origin: [lo[0]! * u, lo[1]! * u, lo[2]! * u] as [number, number, number], dims: [nx, ny, nz] as [number, number, number] };
  }
  /** the engine's model of it, meshed as boxes: 7 floats a vertex, in tool space */
  mesh() {
    if (!this.cells.size) return new Float32Array(0); // nothing carved: nothing to mesh (its bounds would be infinite)
    const g = this.grid(), m = fromCells(g.col, this.u, g.origin, g.dims, { surface: false });
    const out = new Out();
    faces(m, m.boxes, out, undefined, 1, STEPS);
    return out.floats.slice();
  }
  /** the same cells meshed as one smooth surface (voxelcore `smoothCells`: relaxed, then greedily simplified) */
  smooth(o: SmoothOpts = {}) {
    if (!this.cells.size) return new Float32Array(0);
    const g = this.grid();
    return smoothCells(g.col, this.u, g.origin, g.dims, { steps: STEPS, ...o });
  }
}

/** (while a weapon is made to be hung up or laid out: no hand on it) */
let bare = false;
/** the fist that holds a tool, closed round the handle at the grip (tool space) */
function fist(v: Carver, y = 0) {
  if (bare) return;
  v.box(-0.03, y - 0.035, -0.025, 0.035, y + 0.035, 0.03, SKIN);
}

const MODELS = new Map<string, Float32Array>();
function model(name: string, make: (v: Carver) => void) {
  if (bare) name = `bare-${name}`;
  let m = MODELS.get(name);
  if (!m) { const v = new Carver(); make(v); m = v.mesh(); MODELS.set(name, m); }
  return m;
}

const pick = () => model("pick", (v) => {
  v.box(-0.015, -0.2, -0.015, 0.015, 0.48, 0.015, WOOD); fist(v, -0.12);
  v.box(-0.02, 0.43, -0.03, 0.02, 0.5, 0.03, IRON);
  for (let i = 0; i < 10; i++) { // the head curves down to a point at each end
    const z = 0.03 + i * 0.016, dy = -0.0011 * i * i, w = 0.017 - i * 0.0012;
    v.box(-w, 0.44 + dy, z, w, 0.49 + dy - i * 0.002, z + 0.016, i > 7 ? EDGE : STEEL);
    v.box(-w, 0.44 + dy, -z - 0.016, w, 0.49 + dy - i * 0.002, -z, i > 7 ? EDGE : STEEL);
  }
});
const axe = () => model("axe", (v) => {
  v.box(-0.017, -0.2, -0.017, 0.017, 0.5, 0.017, WOOD); fist(v, -0.12);
  v.box(-0.022, 0.38, -0.05, 0.022, 0.5, 0.03, STEEL);
  v.box(-0.014, 0.365, 0.03, 0.014, 0.515, 0.12, STEEL);
  v.box(-0.008, 0.345, 0.12, 0.008, 0.535, 0.17, EDGE);
});
const scythe = () => model("scythe", (v) => {
  v.box(-0.018, -1.05, -0.018, 0.018, 0.06, 0.018, WOOD);
  v.box(-0.012, -0.42, 0, 0.012, -0.39, 0.1, WOOD_D); v.box(-0.014, -0.42, 0.08, 0.014, -0.33, 0.11, GRIP);
  fist(v, 0);
});
/** the scythe's blade hangs level off the foot of the snath, so it is a model of its own */
const scytheBlade = () => model("scythe-blade", (v) => {
  const n = 18, len = 0.72;
  for (let i = 0; i < n; i++) {
    const a = i / n, x = -0.02 - a * len, z = 0.03 + a * a * 0.16, wd = 0.1 * (1 - a * 0.7);
    v.box(x - len / n, -0.006, z, x, 0.006, z + wd, STEEL);
    v.box(x - len / n, -0.006, z + wd, x, 0.006, z + wd + 0.012, EDGE);
  }
});
const swordInto = (v: Carver) => {
  v.box(-0.016, -0.13, -0.016, 0.016, 0.06, 0.016, LEATHER); fist(v, -0.03);
  v.box(-0.025, -0.16, -0.025, 0.025, -0.12, 0.025, BRASS); // pommel
  v.box(-0.11, 0.06, -0.02, 0.11, 0.085, 0.02, BRASS); // cross guard
  for (let i = 0; i < 70; i++) { // blade: steel with bright edges, tapering to the point
    const y = 0.085 + i * 0.01, w = i < 58 ? 0.026 : (0.026 * (70 - i)) / 12;
    v.box(-w, y, -0.005, w, y + 0.01, 0.005, STEEL);
    if (w > 0.012) { v.box(-w, y, -0.005, -w + 0.008, y + 0.01, 0.005, EDGE); v.box(w - 0.008, y, -0.005, w, y + 0.01, 0.005, EDGE); }
  }
};
const sword = () => model("sword", swordInto);
/** the bows (game/arms.ts): how long a limb is, how far it bends away from the archer (+z is forward) and how far its tip
 * flicks back again, how thick it is, and the colours of its limbs and tips */
type BowShape = { limb: number; bend: number; flick: number; r: number; k: RGB; tip: RGB };
const HORN: RGB = [0.2, 0.15, 0.12], BONE: RGB = [0.88, 0.82, 0.68], YEW: RGB = [0.62, 0.4, 0.2];
const ASHEN: RGB = [0.8, 0.74, 0.58], SILVER_T: RGB = [0.78, 0.86, 0.86];
const BOWS: Record<string, BowShape> = {
  "hunting-bow": { limb: 0.5, bend: 0.1, flick: 0.3, r: 0.014, k: WOOD_D, tip: WOOD_D },
  longbow: { limb: 0.74, bend: 0.16, flick: 0, r: 0.017, k: YEW, tip: HORN },
  "horn-bow": { limb: 0.4, bend: 0.17, flick: 1.1, r: 0.017, k: HORN, tip: BONE },
  "elf-bow": { limb: 0.56, bend: 0.2, flick: 0.8, r: 0.0125, k: ASHEN, tip: SILVER_T },
};
const bowOf = (id?: string) => BOWS[id ?? ""] ?? BOWS["hunting-bow"]!, limbZ = (b: BowShape, q: number) => 0.02 + b.bend * q * q - b.flick * Math.max(0, q - 0.85);
const bowInto = (v: Carver, b: BowShape) => {
  v.box(-0.018, -0.06, -0.02, 0.018, 0.06, 0.02, LEATHER); fist(v, 0);
  const n = Math.round(b.limb * 48);
  for (const s of [1, -1]) for (let i = 0; i < n; i++) {
    const p = i / n, q = (i + 1) / n;
    v.rod([0, s * (0.06 + p * b.limb), limbZ(b, p)], [0, s * (0.06 + q * b.limb), limbZ(b, q)], b.r * (1 - p * 0.4), p > 0.88 ? b.tip : b.k);
  }
};
const bow = (id?: string) => model(`bow-${id && BOWS[id] ? id : "hunting-bow"}`, (v) => bowInto(v, bowOf(id)));
/** a blade up from `y0`, `len` long: steel with bright edges, tapering to the point over its last `tip` */
const blade = (v: Carver, y0: number, len: number, wide: (y: number) => number) => {
  for (let i = 0; i < Math.round(len * 100); i++) {
    const y = y0 + i * 0.01, w = wide(i * 0.01); if (w < 0.004) continue;
    v.box(-w, y, -0.005, w, y + 0.01, 0.005, STEEL);
    if (w > 0.012) { v.box(-w, y, -0.005, -w + 0.008, y + 0.01, 0.005, EDGE); v.box(w - 0.008, y, -0.005, w, y + 0.01, 0.005, EDGE); }
  }
};
const RED: RGB = [0.62, 0.14, 0.12], ASH: RGB = [0.66, 0.5, 0.32];
const FLINT: RGB = [0.27, 0.28, 0.31], FLINT_B: RGB = [0.42, 0.43, 0.46], HIDE_T: RGB = [0.6, 0.45, 0.28];
const BRONZE: RGB = [0.68, 0.47, 0.22], OLD: RGB = [0.24, 0.25, 0.27];
/** the weapons that are not bows, by their ids in game/arms.ts */
const WEAPONS: Record<string, (v: Carver) => void> = {
  longsword: (v) => {
    v.box(-0.016, -0.22, -0.016, 0.016, 0.06, 0.016, LEATHER); fist(v, -0.01);
    v.box(-0.03, -0.265, -0.02, 0.03, -0.215, 0.02, STEEL);
    v.box(-0.14, 0.06, -0.016, 0.14, 0.085, 0.016, STEEL);
    blade(v, 0.085, 0.95, (y) => 0.03 * Math.min(1, (0.95 - y) / 0.2));
  },
  "barrow-sword": (v) => { // old iron forged again: broad, dark, with a line of bronze up the middle and a three-lobed end to its grip
    v.box(-0.015, -0.1, -0.015, 0.015, 0.05, 0.015, LEATHER); fist(v, -0.03);
    v.box(-0.045, -0.12, -0.016, 0.045, -0.1, 0.016, BRONZE); for (const x of [-0.03, 0, 0.03]) v.box(x - 0.014, x ? -0.137 : -0.147, -0.013, x + 0.014, -0.12, 0.013, BRONZE);
    v.box(-0.075, 0.05, -0.018, 0.075, 0.072, 0.018, BRONZE);
    blade(v, 0.072, 0.76, (y) => 0.034 * Math.min(1, (0.78 - y) / 0.16));
    v.box(-0.007, 0.085, -0.006, 0.007, 0.6, 0.006, OLD); for (let i = 0; i < 6; i++) v.box(-0.007, 0.12 + i * 0.08, -0.007, 0.007, 0.135 + i * 0.08, 0.007, BRONZE);
  },
  "boar-spear": (v) => {
    v.box(-0.015, -0.75, -0.015, 0.015, 0.95, 0.015, WOOD); fist(v, 0);
    v.box(-0.02, 0.9, -0.02, 0.02, 1.0, 0.02, IRON); v.box(-0.075, 0.93, -0.01, 0.075, 0.95, 0.01, IRON); // the bar that stops a boar
    blade(v, 1.0, 0.24, (y) => (y < 0.07 ? 0.012 + y * 0.35 : 0.0365 * Math.min(1, (0.24 - y) / 0.17)));
  },
  "winged-spear": (v) => {
    v.box(-0.015, -0.85, -0.015, 0.015, 1.05, 0.015, ASH); fist(v, 0);
    v.box(-0.02, 0.98, -0.02, 0.02, 1.13, 0.02, STEEL); v.box(-0.026, 0.93, -0.026, 0.026, 0.98, 0.026, RED);
    for (const s of [1, -1]) for (let i = 0; i < 8; i++) v.box(s > 0 ? 0.015 + i * 0.01 : -0.025 - i * 0.01, 1.05 + i * 0.006, -0.008, s > 0 ? 0.025 + i * 0.01 : -0.015 - i * 0.01, 1.095 + i * 0.002, 0.008, EDGE); // the wings
    blade(v, 1.13, 0.36, (y) => (y < 0.06 ? 0.014 + y * 0.45 : 0.041 * Math.min(1, (0.36 - y) / 0.28)));
  },
  "war-axe": (v) => {
    v.box(-0.016, -0.24, -0.016, 0.016, 0.52, 0.016, WOOD_D); fist(v, -0.1); v.box(-0.018, -0.2, -0.018, 0.018, -0.02, 0.018, LEATHER);
    v.box(-0.022, 0.38, -0.045, 0.022, 0.5, 0.03, STEEL);
    for (let i = 0; i < 12; i++) v.box(-0.012, 0.41 - i * 0.012, 0.03 + i * 0.01, 0.012, 0.49 + i * 0.006, 0.04 + i * 0.01, STEEL); // the beard
    for (let i = 0; i < 28; i++) { const y = 0.27 + i * 0.01, z = 0.15 + 0.03 * Math.sin((Math.PI * (i + 0.5)) / 28); v.box(-0.007, y, 0.14, 0.007, y + 0.01, z, EDGE); }
    v.box(-0.01, 0.52, -0.01, 0.01, 0.57, 0.01, IRON);
  },
  "jotun-axe": (v) => { // a giant child's hatchet: a haft like a fence post, a blade as wide as a shield
    v.box(-0.021, -0.3, -0.021, 0.021, 0.72, 0.021, WOOD_D); fist(v, -0.1); v.box(-0.024, -0.26, -0.024, 0.024, 0.02, 0.024, LEATHER); v.box(-0.028, -0.34, -0.028, 0.028, -0.3, 0.028, BRASS);
    v.box(-0.034, 0.5, -0.07, 0.034, 0.68, 0.045, STEEL); v.box(-0.026, 0.52, -0.13, 0.026, 0.66, -0.07, IRON);
    for (let i = 0; i < 17; i++) v.box(-0.018, 0.53 - i * 0.012, 0.045 + i * 0.01, 0.018, 0.65 + i * 0.009, 0.055 + i * 0.01, STEEL);
    for (let i = 0; i < 48; i++) { const y = 0.335 + i * 0.01, z = 0.225 + 0.045 * Math.sin((Math.PI * (i + 0.5)) / 48); v.box(-0.009, y, 0.205, 0.009, y + 0.01, z, EDGE); }
    for (const s of [-1, 1]) for (const [y, z] of [[0.59, 0.0], [0.55, 0.1], [0.63, 0.1], [0.59, 0.15]] as const) v.box(s > 0 ? 0.018 : -0.037, y - 0.012, z - 0.012, s > 0 ? 0.037 : -0.018, y + 0.012, z + 0.012, BRASS); // studs, set in a rune
    v.box(-0.012, 0.72, -0.012, 0.012, 0.76, 0.012, IRON);
  },
  "oak-club": (v) => { // a root end, left thick
    v.box(-0.017, -0.2, -0.017, 0.017, 0.2, 0.017, WOOD_D); fist(v, -0.1);
    for (let i = 0; i < 18; i++) { const w = 0.018 + 0.032 * Math.sin((Math.PI * Math.min(1, i / 13)) / 2) * (i > 15 ? 0.75 : 1); v.box(-w, 0.2 + i * 0.02, -w, w, 0.22 + i * 0.02, w, i % 5 === 3 ? WOOD : WOOD_D); }
    for (const [x, y, z] of [[0.05, 0.42, 0.01], [-0.05, 0.48, -0.01], [0.01, 0.38, 0.05], [-0.01, 0.5, -0.05]] as const) v.box(x - 0.016, y - 0.018, z - 0.016, x + 0.016, y + 0.018, z + 0.016, WOOD); // knots
  },
  "flint-spear": (v) => {
    v.box(-0.014, -0.75, -0.014, 0.014, 0.95, 0.014, WOOD); fist(v, 0);
    for (let i = 0; i < 5; i++) v.box(-0.021, 0.85 + i * 0.022, -0.021, 0.021, 0.865 + i * 0.022, 0.021, i % 2 ? HIDE_T : LEATHER); // bound on with rawhide
    for (let i = 0; i < 17; i++) { const q = i / 17, w = (q < 0.3 ? 0.018 + q * 0.07 : 0.039 * (1 - (q - 0.3) / 0.72)) + (i % 3 === 1 ? 0.003 : 0), t = 0.011 * (1 - q * 0.6); v.box(-w, 0.95 + i * 0.01, -t, w, 0.96 + i * 0.01, t, i % 4 === 2 ? FLINT_B : FLINT); }
  },
  "serpent-spear": (v) => { // a long curved splinter of bone, notched along one edge, bound in blue-green cord
    v.box(-0.015, -0.85, -0.015, 0.015, 1.05, 0.015, ASH); fist(v, 0);
    for (let i = 0; i < 6; i++) v.box(-0.023, 0.92 + i * 0.024, -0.023, 0.023, 0.938 + i * 0.024, 0.023, i % 2 ? [0.2, 0.42, 0.42] : LEATHER);
    for (let i = 0; i < 42; i++) { const q = i / 42, w = 0.034 * (1 - q) ** 0.7 + 0.004, x = 0.05 * Math.sin(q * 2.6) * q, n = i % 7 === 3 && q < 0.75 ? 0.012 : 0, t = 0.012 * (1 - q * 0.7); v.box(x - w - n, 1.05 + i * 0.01, -t, x + w, 1.06 + i * 0.01, t, i % 7 > 4 ? [0.94, 0.91, 0.82] : BONE); }
  },
  "troll-maul": (v) => { // two heartstones, bound back to back in iron
    const ROCK: RGB = [0.36, 0.34, 0.31], ROCK_B: RGB = [0.45, 0.42, 0.38], GLOW: RGB = [0.78, 0.2, 0.12];
    v.box(-0.019, -0.42, -0.019, 0.019, 0.72, 0.019, ASH); fist(v, -0.1); v.box(-0.023, -0.24, -0.023, 0.023, 0.02, 0.023, LEATHER); v.box(-0.026, -0.45, -0.026, 0.026, -0.41, 0.026, IRON);
    for (let i = 0; i < 14; i++) { const z = -0.17 + i * 0.0243, q = Math.sin((Math.PI * (i + 0.5)) / 14), w = 0.05 + 0.035 * q + (i % 3 === 1 ? 0.006 : 0), h = 0.055 + 0.04 * q - (i % 4 === 2 ? 0.006 : 0); v.box(-w, 0.6 - h, z, w, 0.6 + h, z + 0.0243, i % 3 ? ROCK : ROCK_B); }
    for (const z of [-0.075, 0.055]) v.box(-0.09, 0.5, z, 0.09, 0.7, z + 0.022, IRON); v.box(-0.03, 0.7, -0.03, 0.03, 0.73, 0.03, IRON);
    for (const [x, y, z] of [[0.082, 0.6, -0.12], [-0.082, 0.62, 0.11], [0.05, 0.665, 0.1], [-0.05, 0.66, -0.12]] as const) v.box(x - 0.014, y - 0.018, z - 0.02, x + 0.014, y + 0.018, z + 0.02, GLOW); // where the heart shows
  },
  mace: (v) => {
    v.box(-0.014, -0.22, -0.014, 0.014, 0.4, 0.014, IRON); fist(v, -0.1); v.box(-0.018, -0.2, -0.018, 0.018, 0.0, 0.018, LEATHER); v.box(-0.022, -0.24, -0.022, 0.022, -0.21, 0.022, BRASS);
    v.box(-0.026, 0.38, -0.026, 0.026, 0.56, 0.026, STEEL);
    for (let i = 0; i < 16; i++) { const y = 0.39 + i * 0.01, w = 0.045 + 0.035 * Math.sin((Math.PI * (i + 0.5)) / 16); // six flanges, seen as three crossed plates
      v.box(-w, y, -0.006, w, y + 0.01, 0.006, STEEL); v.box(-0.006, y, -w, 0.006, y + 0.01, w, STEEL); for (const s of [-1, 1]) { v.box(s > 0 ? w - 0.01 : -w, y, -0.006, s > 0 ? w : -w + 0.01, y + 0.01, 0.006, EDGE); v.box(-0.006, y, s > 0 ? w - 0.01 : -w, 0.006, y + 0.01, s > 0 ? w : -w + 0.01, EDGE); } }
    v.box(-0.014, 0.56, -0.014, 0.014, 0.59, 0.014, BRASS);
  },
};
const weapon = (kind: ToolKind, id?: string) => { const make = WEAPONS[id ?? ""]; return make ? model(id!, make) : kind === "spear" ? model("boar-spear", WEAPONS["boar-spear"]!) : kind === "waraxe" ? model("war-axe", WEAPONS["war-axe"]!) : sword(); };
/** a weapon by itself, to lie on a table or hang on a wall: the same model with no hand on it (metres, the grip at the origin, handle along +y) */
export function looseWeapon(id: string): Float32Array {
  bare = true;
  try {
    return model(`loose-${id}`, (v) => {
      const b = BOWS[id]; if (!b) { (WEAPONS[id] ?? swordInto)(v); return; }
      bowInto(v, b); const y = 0.06 + b.limb, z = limbZ(b, 1); v.rod([0, -y, z], [0, y, z], 0.002, STRING);
    });
  } finally { bare = false; }
}
/** a tool of the gardener's or the fisher's by itself, with no hand on it */
export function looseTool(kind: ToolKind): Float32Array { bare = true; try { return heldModel(kind, WOOD); } finally { bare = false; } }
/** tips of a bow's limbs (tool space), where the string is tied */
const tipsOf = (id?: string): [V3, V3] => { const b = bowOf(id); return [[0, 0.06 + b.limb, limbZ(b, 1)], [0, -0.06 - b.limb, limbZ(b, 1)]]; };
/** an arrow: tip at the origin, shaft along −z, 72 cm */
const arrow = () => model("arrow", (v) => {
  v.box(-0.004, -0.004, -0.68, 0.006, 0.006, -0.05, WOOD);
  for (let i = 0; i < 5; i++) { const w = 0.004 + (5 - i) * 0.003; v.box(-w, -w * 0.4, -0.06 + i * 0.012, w + 0.002, w * 0.4 + 0.002, -0.048 + i * 0.012, IRON); }
  for (let i = 0; i < 12; i++) { // two fins crossed, the cock feather red
    const z = -0.7 + i * 0.01, h = 0.006 + Math.min(i, 8) * 0.002;
    v.box(-0.002, -h, z, 0.004, h + 0.002, z + 0.01, FEATHER);
    v.box(-h, -0.002, z, h + 0.002, 0.004, z + 0.01, i % 4 < 2 ? FEATHER_R : FEATHER);
  }
});
/** a rod one metre long along +y, stretched to fit (the forearm, the bow string) */
const rod = (name: string, c: RGB, r: number) => model(name, (v) => v.box(-r, 0, -r, r, 1, r, c));
/** a block of the colour to place, held in the hand */
const block = (c: RGB) => model("block-" + c.join(","), (v) => { v.box(-0.05, -0.02, -0.05, 0.05, 0.08, 0.05, c); fist(v, -0.04); });
const bareFist = () => model("fist", (v) => fist(v, 0));

// ── the gardener's and the fisher's tools (game/kit.ts) ──
const ZINC: RGB = [0.5, 0.6, 0.56], ZINC_D: RGB = [0.36, 0.45, 0.42], CORK: RGB = [0.72, 0.56, 0.38], BLANK: RGB = [0.18, 0.2, 0.24], TWINE: RGB = [0.78, 0.68, 0.48];
/** a draw hoe: held mid-handle, the blade hanging off the top toward the front, its edge down */
const hoe = () => model("hoe", (v) => {
  v.box(-0.016, -0.55, -0.016, 0.016, 0.62, 0.016, WOOD); fist(v, 0);
  v.rod([0, 0.6, 0], [0, 0.63, 0.07], 0.012, IRON);
  v.box(-0.08, 0.5, 0.07, 0.08, 0.64, 0.085, STEEL);
  v.box(-0.08, 0.49, 0.07, 0.08, 0.505, 0.085, EDGE);
});
/** a garden spade (game/yard.ts): an ash shaft with a D-grip at the top, held low, the flat blade down in front */
const spade = () => model("spade", (v) => {
  v.box(-0.016, -0.62, -0.016, 0.016, 0.5, 0.016, WOOD); fist(v, 0);
  v.box(-0.05, 0.5, -0.012, 0.05, 0.52, 0.012, WOOD_D); for (const x of [-0.05, 0.04]) v.box(x, 0.5, -0.012, x + 0.012, 0.6, 0.012, WOOD_D); v.box(-0.05, 0.59, -0.012, 0.05, 0.61, 0.012, WOOD_D);
  v.box(-0.02, -0.7, -0.02, 0.02, -0.62, 0.02, IRON);
  for (let i = 0; i < 20; i++) { const y = -0.7 - i * 0.01, w = 0.085 - Math.max(0, i - 15) * 0.006; v.box(-w, y - 0.01, -0.006, w, y, 0.006, i > 17 ? EDGE : STEEL); }
});
/** a watering can carried by its top handle: a round-shouldered body below the fist, the spout and rose out front */
const can = () => model("can", (v) => {
  v.fill([-0.09, -0.3, -0.12], [0.09, -0.05, 0.12], (x, y, z) => {
    const r = Math.hypot(x, z * 0.85), top = -0.05 - Math.max(0, r - 0.06) * 0.6;
    return r < 0.095 && y < top ? (y < -0.285 || r > 0.085 ? ZINC_D : ZINC) : null;
  });
  v.rod([0, -0.02, -0.09], [0, 0, 0], 0.01, ZINC_D); v.rod([0, 0, 0], [0, -0.03, 0.08], 0.01, ZINC_D); fist(v, 0);
  v.rod([0, -0.25, 0.08], [0, -0.07, 0.3], 0.013, ZINC);
  v.box(-0.035, -0.09, 0.29, 0.035, -0.04, 0.33, ZINC_D); // the rose
});
/** a hand trowel: a short handle and a pointed scoop */
const trowel = () => model("trowel", (v) => {
  v.box(-0.018, -0.07, -0.018, 0.018, 0.06, 0.018, WOOD); fist(v, -0.005);
  v.box(-0.01, 0.06, -0.01, 0.01, 0.09, 0.01, IRON);
  for (let i = 0; i < 16; i++) { const y = 0.09 + i * 0.01, w = 0.045 * Math.min(1, (16 - i) / 9); v.box(-w, y, 0.004, w, y + 0.01, 0.014, i > 12 ? EDGE : STEEL); v.box(-w, y, 0.0, -w + 0.008, y + 0.01, 0.02, STEEL); v.box(w - 0.008, y, 0.0, w, y + 0.01, 0.02, STEEL); }
});
/** a sickle: a short handle and a crescent blade hooking forward, its edge on the inside */
const sickle = () => model("sickle", (v) => {
  v.box(-0.017, -0.08, -0.017, 0.017, 0.07, 0.017, WOOD); fist(v, -0.01);
  const n = 40;
  for (let i = 0; i < n; i++) { // round from the handle's top, over the front and back down: the inner side is the edge
    const a = 0.15 + (i / n) * 3.3, r = 0.13, w = 0.022 * (1 - (i / n) * 0.7);
    const y = 0.2 - Math.cos(a) * r, z = Math.sin(a) * r * 1.15;
    v.rod([0, y, z], [0, y, z], 0.006, STEEL);
    v.rod([0, y + Math.cos(a) * w, z - Math.sin(a) * w], [0, y + Math.cos(a) * w, z - Math.sin(a) * w], 0.005, EDGE);
  }
});
/** a fishing rod at rest: the cork butt in the fist, a thin blank up and ahead */
const fishingRod = () => model("rod-rest", (v) => {
  v.box(-0.016, -0.12, -0.016, 0.016, 0.18, 0.016, CORK); fist(v, 0);
  v.box(-0.012, 0.06, 0.016, 0.012, 0.09, 0.04, STEEL); v.box(-0.03, 0.04, 0.04, 0.03, 0.11, 0.07, STEEL);
  v.rod([0, 0.18, 0], [0, 1.45, 0], 0.007, BLANK);
  v.box(-0.006, 1.42, -0.006, 0.006, 1.47, 0.006, FEATHER_R);
});
/** a crab pot carried by its rope: a wooden frame with twine mesh, hanging below the fist */
const crabPot = () => model("crab-pot", (v) => {
  fist(v, 0);
  v.rod([0, 0, 0], [0, -0.12, 0], 0.005, TWINE);
  v.fill([-0.17, -0.36, -0.12], [0.17, -0.12, 0.12], (x, y, z) => {
    const yy = y + 0.36, r = Math.hypot(x * 0.7, yy - 0.0), dome = r < 0.24 && yy < 0.24;
    if (!dome) return null;
    const shell = r > 0.215 || Math.abs(z) > 0.11 || yy < 0.015;
    if (!shell) return null;
    if (yy < 0.015) return WOOD_D;
    return (Math.abs(x) < 0.012 || Math.abs(z) > 0.11 || Math.round(x * 50) % 3 === 0) ? WOOD : (Math.round((x + z + y) * 60) % 2 ? TWINE : null);
  });
});

/** how long one swing takes (s), and when in it the blow lands (0..1) */
export const SWING: Record<ToolKind, number> = { break: 0.32, place: 0.26, axe: 0.42, scythe: 0.5, sword: 0.36, bow: 0.3, spear: 0.5, waraxe: 0.6,
  hands: 0.25, hoe: 0.46, spade: 0.5, pick: 0.42, can: 0.8, trowel: 0.36, sickle: 0.4, rod: 0.55, pots: 0.6 };
export const IMPACT = 0.45;

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** a 3-key pose curve: rest → wound up → the blow (held a moment) → rest */
function curve(t: number, rest: number, wind: number, through: number) {
  if (t <= 0 || t >= 1) return rest;
  if (t < 0.3) return lerp(rest, wind, ease(t / 0.3));
  if (t < IMPACT) return lerp(wind, through, ease((t - 0.3) / (IMPACT - 0.3)));
  if (t < IMPACT + 0.1) return through;
  return lerp(through, rest, ease((t - IMPACT - 0.1) / (1 - IMPACT - 0.1)));
}

export type ToolState = {
  /** how far into a swing (0 = at rest) */
  t: number;
  /** walking sway */
  bob: number;
  /** the bow: how far it is drawn (0..1), and whether an arrow is on the string */
  draw: number; nocked: boolean;
  /** it is in the left hand */
  left?: boolean;
  /** which weapon of its kind it is (game/arms.ts) */
  model?: string;
  /** the colour of the block in hand, for place */
  rgb: RGB;
  /** a gathering reach (0..1): the free hand comes in to catch what flies to you */
  reach: number;
};

/** a frame (x, y, z unit axes) whose z runs along `d` */
function frame(d: number[]) {
  const z = d;
  let x = [z[2]!, 0, -z[0]!]; const xl = Math.hypot(x[0]!, x[2]!);
  x = xl < 1e-4 ? [1, 0, 0] : x.map((v) => v / xl);
  const y = [z[1]! * x[2]! - z[2]! * x[1]!, z[2]! * x[0]! - z[0]! * x[2]!, z[0]! * x[1]! - z[1]! * x[0]!];
  return { x, y, z };
}

/** the tool in hand (and the arms) as a world mesh, for this camera and state */
export function toolMesh(kind: ToolKind, eye: number[], dir: number[], s: ToolState) {
  const f = dir, rl = Math.hypot(f[2]!, f[0]!) || 1, r = [-f[2]! / rl, 0, f[0]! / rl];
  const up = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!], t = s.t;
  const out: number[] = [];
  const emit = (p: V3, m: Float32Array, i: number) =>
    out.push(eye[0]! + r[0]! * p[0] + up[0]! * p[1] + f[0]! * p[2], eye[1]! + r[1]! * p[0] + up[1]! * p[1] + f[1]! * p[2], eye[2]! + r[2]! * p[0] + up[2]! * p[1] + f[2]! * p[2], m[i + 3]!, m[i + 4]!, m[i + 5]!, 41);
  /** put a tool-space mesh in view space by a pose (roll about the tool's y, tilt about x, then turn about up) */
  const pose = (m: Float32Array, grip: V3, tilt: number, turn: number, roll = 0, offset: V3 = [0, 0, 0], cant = 0) => {
    const ct = Math.cos(tilt), st = Math.sin(tilt), cu = Math.cos(turn), su = Math.sin(turn), cr = Math.cos(roll), sr = Math.sin(roll), cc = Math.cos(cant), sc = Math.sin(cant);
    const P = (x: number, y: number, z: number): V3 => {
      const x0 = x * cr + z * sr, z0 = -x * sr + z * cr;
      const y1 = y * ct - z0 * st + offset[1], z1 = y * st + z0 * ct + offset[2], x1 = x0 + offset[0];
      const x2 = x1 * cu - z1 * su, z2 = x1 * su + z1 * cu; // then lean it over (about the view's forward)
      return [grip[0] + x2 * cc - y1 * sc, grip[1] + x2 * sc + y1 * cc, grip[2] + z2];
    };
    for (let i = 0; i < m.length; i += 7) emit(P(m[i]!, m[i + 1]!, m[i + 2]!), m, i);
    return P;
  };
  /** a model laid along a view-space line: its +y (rods, stretched to fit) or its −z (an arrow, tip at `a`) */
  const along = (m: Float32Array, a: V3, b: V3, stretch: boolean) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0]!, d[1]!, d[2]!) || 1e-6;
    const { x, y, z } = frame(d.map((v) => v / L));
    for (let i = 0; i < m.length; i += 7) {
      // rods: model y runs along the line (frame z); arrows: model −z runs back along it
      const px = m[i]!, py = stretch ? m[i + 2]! : m[i + 1]!, pz = stretch ? m[i + 1]! * L : -m[i + 2]!;
      emit([a[0] + x[0]! * px + y[0]! * py + z[0]! * pz, a[1] + x[1]! * px + y[1]! * py + z[1]! * pz, a[2] + x[2]! * px + y[2]! * py + z[2]! * pz], m, i);
    }
  };
  const arm = rod("arm", SLEEVE, 0.03), wrist = rod("wrist", SKIN, 0.022);
  const forearm = (elbow: V3, hand: V3) => {
    const k = 0.8, w: V3 = [elbow[0] + (hand[0] - elbow[0]) * k, elbow[1] + (hand[1] - elbow[1]) * k, elbow[2] + (hand[2] - elbow[2]) * k];
    along(arm, elbow, w, true); along(wrist, w, hand, true);
  };
  const RIGHT_ELBOW: V3 = [0.34, -0.56, 0.22], LEFT_ELBOW: V3 = [-0.34, -0.56, 0.22], bob = s.bob;
  if (kind === "bow") {
    // held out left of centre, upright; the right hand draws the string back toward the cheek
    const d = s.draw, grip: V3 = [-0.08 + d * 0.05, -0.16 + bob, 0.62], tips = tipsOf(s.model), P = pose(bow(s.model), grip, 0.05, -0.1, 0, [0, 0, 0], 0.45);
    forearm(LEFT_ELBOW, grip);
    const nock = P(0, 0, -0.03 - d * 0.42), top = P(...tips[0]), bot = P(...tips[1]), str = rod("string", STRING, 0.002);
    along(str, top, nock, true); along(str, nock, bot, true);
    if (s.nocked) along(arrow(), P(0.02, 0.015, 0.7 - 0.03 - d * 0.42), nock, false);
    const hand: V3 = [nock[0] + 0.03, nock[1] - 0.02, nock[2] - 0.02];
    pose(bareFist(), hand, 0, 0);
    forearm(RIGHT_ELBOW, hand);
    return new Float32Array(out);
  }
  if (kind === "hands") return new Float32Array(0); // (nothing in hand: the view is clear)
  let grip: V3, tilt: number, turn: number, roll = 0, m: Float32Array;
  if (kind === "hoe") { // a chop down into the soil
    tilt = curve(t, 0.35, -0.45, 1.2); turn = curve(t, -0.12, -0.08, 0.05);
    grip = [0.26, -0.36 + bob, 0.46]; m = hoe();
  } else if (kind === "spade") { // pushed down into the ground, and a lift
    tilt = curve(t, 0.15, -0.1, 0.55); turn = -0.1;
    grip = [0.27, 0.12 + bob - Math.sin(Math.PI * t) * 0.18, 0.5]; m = spade();
  } else if (kind === "can") { // tipped forward to pour, and back
    tilt = curve(t, -0.05, -0.1, 0.85); turn = -0.12;
    grip = [0.28, -0.1 + bob, 0.48 + Math.sin(Math.PI * t) * 0.08]; m = can();
  } else if (kind === "trowel") { // pushed down and forward into the soil
    tilt = curve(t, 0.35, 0.1, 1.35); turn = -0.15;
    grip = [0.26, -0.27 + bob - Math.sin(Math.PI * t) * 0.08, 0.42 + Math.sin(Math.PI * t) * 0.14]; m = trowel();
  } else if (kind === "sickle") { // a low sweep from right to left
    tilt = curve(t, 0.45, 0.9, 1.35); turn = curve(t, -0.12, -0.95, 0.9); roll = curve(t, 0, -0.6, -0.8);
    grip = [0.28, -0.3 + bob, 0.44]; m = sickle();
  } else if (kind === "rod") { // back over the shoulder and a flick forward
    tilt = curve(t, 0.55, -0.35, 1.05); turn = -0.18;
    grip = [0.25, -0.3 + bob, 0.38]; m = fishingRod();
  } else if (kind === "pots") { // swung out and let go
    tilt = curve(t, 0, -0.35, 0.9); turn = -0.1;
    grip = [0.24, -0.12 + bob, 0.46 + Math.sin(Math.PI * t) * 0.12]; m = crabPot();
  } else if (kind === "axe" || kind === "break" || kind === "pick") {
    tilt = curve(t, 0.55, -0.6, 1.25); turn = curve(t, -0.1, -0.05, 0.3);
    grip = [0.3, -0.27 + bob, 0.42]; m = kind === "axe" ? axe() : pick();
  } else if (kind === "sword") {
    // a level slash from right to left, the blade turned flat to cut
    tilt = curve(t, 0.6, 1.1, 1.45); turn = curve(t, -0.12, -1.1, 1.1); roll = curve(t, 0, -1.3, -1.5);
    grip = [0.3, -0.33 + bob, 0.44]; m = weapon(kind, s.model);
  } else if (kind === "spear") { // drawn back and driven straight forward
    tilt = curve(t, 0.95, 1.4, 1.5); turn = curve(t, -0.12, -0.1, -0.06);
    grip = [0.28, -0.3 + bob + curve(t, 0, 0.06, 0.1), 0.42 + curve(t, 0, -0.2, 0.42)]; m = weapon(kind, s.model);
  } else if (kind === "waraxe") { // up over the shoulder and down across
    tilt = curve(t, 0.5, -0.7, 1.45); turn = curve(t, -0.1, -0.35, 0.55); roll = curve(t, 0, -0.3, -0.5);
    grip = [0.3, -0.28 + bob, 0.42]; m = weapon(kind, s.model);
  } else if (kind === "scythe") {
    tilt = curve(t, -1.3, -1.2, -1.35); turn = curve(t, 0.2, -0.75, 0.95);
    grip = [0.22, -0.16 + bob, 0.3]; m = scythe();
  } else { // place: the block is pushed out and back
    tilt = curve(t, -0.1, -0.2, 0.35); turn = -0.15;
    grip = [0.26, -0.27 + bob, 0.4 + Math.sin(Math.PI * t) * 0.18]; m = block(s.rgb);
  }
  pose(m, grip, tilt, turn, roll);
  if (kind === "scythe") { // the blade stays level off the foot of the snath (it only turns)
    const foot = -1.06;
    pose(scytheBlade(), grip, 0, turn, 0, [0, foot * Math.cos(tilt), foot * Math.sin(tilt)]);
  }
  forearm(RIGHT_ELBOW, grip);
  if (s.left) for (let i = 0; i < out.length; i += 7) { // (the same, seen in a mirror)
    const d = 2 * ((out[i]! - eye[0]!) * r[0]! + (out[i + 1]! - eye[1]!) * r[1]! + (out[i + 2]! - eye[2]!) * r[2]!); out[i] = out[i]! - d * r[0]!; out[i + 1] = out[i + 1]! - d * r[1]!; out[i + 2] = out[i + 2]! - d * r[2]!;
  }
  if (s.reach > 0) { // the free hand comes up to catch what you gather
    const k = Math.sin(Math.PI * Math.min(1, s.reach)), hand: V3 = [-0.14 - (1 - k) * 0.22, -0.52 + k * 0.24, 0.4];
    pose(bareFist(), hand, 0.3, 0);
    forearm(LEFT_ELBOW, hand);
  }
  return new Float32Array(out);
}

/** arrows in the world, added to `out`: each tip at `tip`, pointing along `d` (unit) */
export function arrowMesh(out: number[], tip: number[], d: number[]) {
  const a = arrow(), { x, y, z } = frame(d);
  for (let i = 0; i < a.length; i += 7) {
    const px = a[i]!, py = a[i + 1]!, pz = a[i + 2]!;
    out.push(tip[0]! + x[0]! * px + y[0]! * py + z[0]! * pz, tip[1]! + x[1]! * px + y[1]! * py + z[1]! * pz, tip[2]! + x[2]! * px + y[2]! * py + z[2]! * pz, a[i + 3]!, a[i + 4]!, a[i + 5]!, 41);
  }
}

/**
 * A tool as one model in its own space (grip at the origin, handle along +y, the working side toward +z), for a
 * hand that is not the camera's: the player character holds these in third person (farm/character.ts). The
 * scythe's blade is fixed to the foot of the snath where it hangs when the scythe is held low; the bow comes with
 * its string tips and the arrow.
 */
export function heldModel(kind: ToolKind, rgb: RGB, id?: string): Float32Array {
  if (kind === "scythe") {
    const key = bare ? "bare-held-scythe" : "held-scythe", got = MODELS.get(key);
    if (got) return got;
    const a = scythe(), b = scytheBlade(), out = new Float32Array(a.length + b.length), c = Math.cos(1.3), s = Math.sin(1.3);
    out.set(a);
    for (let i = 0; i < b.length; i += 7) { // undo the held tilt (−1.3) so the blade lies level when the snath is held low
      const y = b[i + 1]!, z = b[i + 2]!;
      out[a.length + i] = b[i]!; out[a.length + i + 1] = y * c - z * s - 1.06; out[a.length + i + 2] = y * s + z * c;
      for (let k = 3; k < 7; k++) out[a.length + i + k] = b[i + k]!;
    }
    MODELS.set(key, out); return out;
  }
  if (kind === "hands") return new Float32Array(0);
  if (kind === "hoe") return hoe();
  if (kind === "spade") return spade();
  if (kind === "can") return can();
  if (kind === "trowel") return trowel();
  if (kind === "sickle") return sickle();
  if (kind === "rod") return fishingRod();
  if (kind === "pots") return crabPot();
  return kind === "axe" ? axe() : kind === "break" || kind === "pick" ? pick() : kind === "sword" || kind === "spear" || kind === "waraxe" ? weapon(kind, id) : kind === "bow" ? bow(id) : block(rgb);
}
/** the bow's string tips (tool space) and the arrow model (tip at the origin, shaft along −z) */
export const bowTips = (id?: string) => tipsOf(id);
export const arrowModel = () => arrow();
