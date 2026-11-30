// Mountains as ridges: each range rises to a crest that runs along its middle, and spurs (sub-ridges)
// run down its sides from the crest, with gullies between them, the way real ranges are folded.
// The same shape is used by the painted map (for its light and shade) and the 3D one (for its heights).
import { COLS, ROWS } from "../game/content";
import { GRID, terrainAt } from "../game/map";

/** spots to a tile */
const RES = 4;

const h2 = (x: number, y: number) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** smooth value noise, 0 to 1 */
function vnoise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy);
  const b = h2(ix + 1, iy);
  const c = h2(ix, iy + 1);
  const d = h2(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

let field = new Float32Array(0);
/** tiles the ranges cover: the mountains, and the hills and scree on their flanks (their lower slopes) */
let range = new Uint8Array(0);
function markRange() {
  range = new Uint8Array(COLS * ROWS);
  let any = false;
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      if (terrainAt(x, y) !== "mountain") continue;
      any = true;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
          const t = terrainAt(nx, ny);
          if (t === "mountain" || ((t === "hill" || t === "rock") && Math.abs(dx) + Math.abs(dy) <= 3)) range[ny * COLS + nx] = 1;
        }
    }
  return any;
}
/** whether a tile is part of a mountain range: a mountain, or a hill on its flank */
export function inRange(x: number, y: number) {
  if (fieldFor !== GRID || field.length !== COLS * ROWS * RES * RES) build();
  return x >= 0 && y >= 0 && x < COLS && y < ROWS && range[y * COLS + x] === 1;
}
let fieldFor: unknown = null;
let fw = 0;
let fh = 0;

/**
 * The height of the mountains, 0 at the foot of a range to about 1 on its crest, a few spots to a
 * tile. How far each spot is from the foot of its range (and which point of the foot is nearest)
 * gives the shape: the crest is where the two sides meet, and the spurs follow the lines running
 * straight down from it, varied by where along the foot they come down.
 */
function build() {
  fieldFor = GRID;
  fw = COLS * RES;
  fh = ROWS * RES;
  const n = fw * fh;
  field = new Float32Array(n);
  const inMt = new Uint8Array(n);
  const mt = new Float32Array(COLS * ROWS);
  const any = markRange();
  for (let i = 0; i < COLS * ROWS; i++) mt[i] = range[i]!;
  if (!any) return;
  // the foot of a range follows a natural, wandering line rather than the edges of its tiles
  // (it never strays more than about a third of a tile from them)
  const tileMt = (x: number, y: number) => mt[Math.max(0, Math.min(ROWS - 1, y)) * COLS + Math.max(0, Math.min(COLS - 1, x))]!;
  for (let v = 0; v < fh; v++)
    for (let u = 0; u < fw; u++) {
      const x = (u + 0.5) / RES - 0.5;
      const y = (v + 0.5) / RES - 0.5;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const a = x - ix;
      const b = y - iy;
      const soft = (tileMt(ix, iy) * (1 - a) + tileMt(ix + 1, iy) * a) * (1 - b) + (tileMt(ix, iy + 1) * (1 - a) + tileMt(ix + 1, iy + 1) * a) * b;
      const wob = (vnoise(x * 1.7 + 4.2, y * 1.7 + 1.3) - 0.5) * 0.35 + (vnoise(x * 4.1, y * 4.1 + 9) - 0.5) * 0.15;
      if (soft + wob > 0.5) inMt[v * fw + u] = 1;
    }
  // the nearest point of the foot of the range, for each spot (two sweeps, near enough to exact)
  const ox = new Float32Array(n).fill(-1e6);
  const oy = new Float32Array(n).fill(-1e6);
  const dd = new Float32Array(n).fill(1e12);
  for (let i = 0; i < n; i++)
    if (!inMt[i]) {
      ox[i] = (i % fw) + 0.5;
      oy[i] = Math.floor(i / fw) + 0.5;
      dd[i] = 0;
    }
  const sweep = (u: number, v: number, near: readonly (readonly [number, number])[]) => {
    const i = v * fw + u;
    if (!inMt[i]) return;
    for (const [du, dv] of near) {
      const nu = u + du;
      const nv = v + dv;
      if (nu < 0 || nv < 0 || nu >= fw || nv >= fh) continue;
      const j = nv * fw + nu;
      if (ox[j]! < -1e5) continue;
      const d = (u + 0.5 - ox[j]!) ** 2 + (v + 0.5 - oy[j]!) ** 2;
      if (d < dd[i]!) {
        dd[i] = d;
        ox[i] = ox[j]!;
        oy[i] = oy[j]!;
      }
    }
  };
  const ahead = [[-1, -1], [0, -1], [1, -1], [-1, 0]] as const;
  const behind = [[1, 0], [-1, 1], [0, 1], [1, 1]] as const;
  for (let pass = 0; pass < 2; pass++) {
    for (let v = 0; v < fh; v++) for (let u = 0; u < fw; u++) sweep(u, v, ahead);
    for (let v = fh - 1; v >= 0; v--) for (let u = fw - 1; u >= 0; u--) sweep(u, v, behind);
  }
  for (let i = 0; i < n; i++) {
    if (!inMt[i]) continue;
    // distance from the foot, in tiles (a range with no foot on the map is all high)
    const d = ox[i]! < -1e5 ? 5 : Math.sqrt(dd[i]!) / RES;
    const x = ((i % fw) + 0.5) / RES;
    const y = (Math.floor(i / fw) + 0.5) / RES;
    // the massif: rising from its foot all the way to a sharp crest down the middle of the range
    // (easing in at the foot, so the range swells out of the land without a hard edge)
    const base = (1 - Math.exp(-d / 1.4)) * smooth(0, 0.9, d);
    // spurs and gullies: stripes running straight down the slope, set by where they meet the foot
    const fx = ox[i]! / RES;
    const fy = oy[i]! / RES;
    const along = vnoise(fx * 0.8 + 3.1, fy * 0.8 + 7.7);
    const spur = 0.5 + 0.5 * Math.cos(along * Math.PI * 2 * 2.6);
    const slope = smooth(0.1, 0.5, d) * (1 - smooth(1.6, 3.2, d));
    // peaks and saddles along the crest
    const crest = smooth(0.5, 1.5, d) * (vnoise(x * 0.6 + 11, y * 0.6 + 5) - 0.5) * 0.45;
    field[i] = Math.max(0, base * (1 - 0.5 * (1 - spur) * slope) * (1 + crest));
  }
  // softened a little, so no trace of the tiles' edges is left in it
  const soft = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (let v = 0; v < fh; v++)
      for (let u = 0; u < fw; u++) {
        let sum = 0;
        let k = 0;
        for (let d = -1; d <= 1; d++) {
          const uu = pass ? u : u + d;
          const vv = pass ? v + d : v;
          if (uu < 0 || vv < 0 || uu >= fw || vv >= fh) continue;
          sum += field[vv * fw + uu]! * (d ? 1 : 2);
          k += d ? 1 : 2;
        }
        soft[v * fw + u] = sum / k;
      }
    field.set(soft);
  }
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The mountains' height at a point of the map (in tiles), 0 off the mountains and about 1 on a crest. */
export function ridgeAt(x: number, y: number) {
  if (fieldFor !== GRID || field.length !== COLS * ROWS * RES * RES) build();
  const fx = x * RES - 0.5;
  const fy = y * RES - 0.5;
  let u = Math.floor(fx);
  let v = Math.floor(fy);
  let a = fx - u;
  let b = fy - v;
  if (u < 0) { u = 0; a = 0; }
  if (v < 0) { v = 0; b = 0; }
  if (u > fw - 2) { u = fw - 2; a = 1; }
  if (v > fh - 2) { v = fh - 2; b = 1; }
  const i = v * fw + u;
  const F = field;
  return (F[i]! * (1 - a) + F[i + 1]! * a) * (1 - b) + (F[i + fw]! * (1 - a) + F[i + fw + 1]! * a) * b;
}
