/**
 * The painted ground, in soft washes of colour: light yellow-green meadows, sandy paths and
 * shores, and clear water that deepens from turquoise to blue, with white foam along the
 * shore and curving edges instead of square tiles. It is painted once per patch of 8×8
 * tiles at the size it is shown, and kept. Nothing painted here has a top or bottom,
 * because north's view is turned round.
 */
import { COLS, ROWS } from "../game/content";
import { GRID, nodeSpawns, terrainAt } from "../game/map";

type G = CanvasRenderingContext2D;
/** `margin`: pixels painted beyond the patch on each side */
type Patch = { canvas: HTMLCanvasElement; res: number; used: number; margin: number; look: string };

/** the season the ground is painted for (0 spring to 3 winter), and how much snow lies, in steps */
const look = { season: 0, snow: 0, key: "0,0" };
export function setGroundLook(season: number, snow: number) {
  const steps = Math.round(Math.max(0, Math.min(1, snow)) * 6);
  const key = `${season},${steps}`;
  if (key === look.key) return;
  look.season = season;
  look.snow = steps / 6;
  look.key = key;
}

const CHUNK = 8;
/** extra pixels painted round each patch so neighbours join without seams */
const M = 2;
/** a soft, tileable brush texture (128×128, values 0..1), fixed to the world */
const BRUSH = (() => {
  const n = 128;
  let a = new Float32Array(n * n);
  let seed = 9;
  for (let i = 0; i < a.length; i++) a[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
  // blur along one diagonal more than the other, for a brushed look
  for (const [dx, dy, r] of [[1, 1, 5], [1, -1, 2], [1, 0, 1]] as const) {
    const b = new Float32Array(n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += a[(((y + k * dy) % n) + n) % n * n + ((((x + k * dx) % n) + n) % n)]!;
        b[y * n + x] = s / (2 * r + 1);
      }
    a = b;
  }
  let lo = 1;
  let hi = 0;
  for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return a.map((v) => (v - lo) / (hi - lo));
})();

/** sunlight caught in rippling nets over the shallows: a tileable pattern (128×128, 0..1), two tiles across */
const CAUSTIC = (() => {
  const n = 128;
  const a = new Float32Array(n * n);
  const T = Math.PI * 2;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const v = y / n;
      const n1 = Math.sin(T * u * 2 + Math.sin(T * v * 2) * 1.5);
      const n2 = Math.sin(T * v * 2 + Math.sin(T * u) * 1.7 + T * u);
      const net = Math.max(0, 1 - Math.abs(n1 + n2) * 1.6);
      a[y * n + x] = net * net;
    }
  return a;
})();

let fieldsFor: unknown = null;
let water = new Float32Array(0);
let dirt = new Float32Array(0);
let depth = new Float32Array(0);
let tone = new Float32Array(0);
let patchTone = new Float32Array(0);
let wobble = new Float32Array(0);
/** where the woods stand at the start: the ground there is a deeper green */
let forest = new Float32Array(0);
/** broad drifts of warmer and cooler grass, and a second set for the season's own drifts (0..1) */
let drift = new Float32Array(0);
let drift2 = new Float32Array(0);
/** how many tiles each water tile is from land, and each land tile from water (padded like the rest) */
let seaFar = new Int16Array(0);
let landFar = new Int16Array(0);
let FW = 0;
let FH = 0;
const patches = new Map<string, Patch>();
let pixelsKept = 0;
/** about 48 MB of patches at most */
const MAX_PIXELS = 12_000_000;
let frameNo = 0;
let version = 0;
/** how many patches were painted and how long it took (for testing) */
export const paintStats = { n: 0, ms: 0 };
/** changes whenever the map (and so every painted patch) changes */
export const groundVersion = () => (prepare(), version);

const hash = (x: number, y: number, k: number) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** One value per tile corner, padded by 2 tiles all round. */
function prepare() {
  if (fieldsFor === GRID && FW === COLS + 4 && FH === ROWS + 4) return;
  fieldsFor = GRID;
  version++;
  for (const p of patches.values()) p.canvas.width = p.canvas.height = 0;
  patches.clear();
  anySize.clear();
  pixelsKept = 0;
  FW = COLS + 4;
  FH = ROWS + 4;
  const n = FW * FH;
  water = new Float32Array(n);
  dirt = new Float32Array(n);
  depth = new Float32Array(n);
  tone = new Float32Array(n);
  patchTone = new Float32Array(n);
  wobble = new Float32Array(n);
  forest = new Float32Array(n);
  drift = new Float32Array(n);
  drift2 = new Float32Array(n);
  const trees = new Uint8Array(n);
  for (const s of nodeSpawns()) if (s.kind === "wood") trees[(s.y + 2) * FW + s.x + 2] = 1;
  for (let y = 1; y < FH - 1; y++)
    for (let x = 1; x < FW - 1; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) k += trees[(y + dy) * FW + x + dx]!;
      forest[y * FW + x] = Math.min(1, k / 5);
    }
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      const t = terrainAt(x - 2, y - 2);
      const i = y * FW + x;
      water[i] = t === "water" ? 1 : 0;
      dirt[i] = t === "dirt" ? 1 : 0;
      tone[i] = hash(x, y, 1);
      wobble[i] = hash(x, y, 2) - 0.5;
    }
  // large soft patches of lighter and darker grass, and broader drifts of warm and cool
  const smooth = (x: number, y: number, size: number, k: number) => {
    const gx = x / size;
    const gy = y / size;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, k);
    const b = hash(ix + 1, iy, k);
    const c = hash(ix, iy + 1, k);
    const d = hash(ix + 1, iy + 1, k);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++) {
      patchTone[y * FW + x] = smooth(x, y, 5, 3);
      drift[y * FW + x] = smooth(x, y, 9, 4) * 0.7 + smooth(x, y, 4, 5) * 0.3;
      drift2[y * FW + x] = smooth(x + 31, y + 17, 6, 6);
    }
  // how far each water tile is from land, for deeper colour out at sea
  const far = new Int16Array(n).fill(99);
  const queue: number[] = [];
  for (let i = 0; i < n; i++) if (!water[i]) { far[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const x = i % FW;
    const y = (i - x) / FW;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
      const j = ny * FW + nx;
      if (far[j]! > far[i]! + 1) { far[j] = far[i]! + 1; queue.push(j); }
    }
  }
  // tiles out from the shore, measured from the shoreline itself
  for (let i = 0; i < n; i++) depth[i] = water[i] ? Math.min(far[i]!, 6) - 0.5 : 0;
  seaFar = far;
  // and how far each land tile is from the water
  landFar = new Int16Array(n).fill(99);
  queue.length = 0;
  for (let i = 0; i < n; i++) if (water[i]) { landFar[i] = 0; queue.push(i); }
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q]!;
    const x = i % FW;
    const y = (i - x) / FW;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= FW || ny >= FH) continue;
      const j = ny * FW + nx;
      if (landFar[j]! > landFar[i]! + 1) { landFar[j] = landFar[i]! + 1; queue.push(j); }
    }
  }
}

/** How far tile (x, y) is from land (water tiles) or from water (land tiles), in tiles; 0 off the map. */
export function shoreDistance(x: number, y: number) {
  prepare();
  const i = (y + 2) * FW + x + 2;
  if (x < -2 || y < -2 || x >= FW - 2 || y >= FH - 2) return 0;
  return water[i] ? seaFar[i]! : landFar[i]!;
}
/** how thick the ice is grown from the shores, in tiles (0 when nothing is frozen) */
export const iceReach = () => (look.season === 3 && look.snow > 0.3 ? 0.4 + look.snow * 1.1 : 0);
/** the season and snow the ground is painted for */
export const groundLook = () => look;

/**
 * Paints the patch whose top-left tile is (tx, ty) at `res` pixels per tile, the size it
 * will be shown at.
 */
function paint(tx: number, ty: number, res: number): HTMLCanvasElement {
  const size = CHUNK * res + 2 * M;
  const out = document.createElement("canvas");
  out.width = out.height = size;
  const g = out.getContext("2d")!;
  const img = g.createImageData(size, size);
  const px = new Uint32Array(img.data.buffer);
  const W = water;
  const D = dirt;
  const DE = depth;
  const TO = tone;
  const PT = patchTone;
  const WO = wobble;
  const FO = forest;
  const DR = drift;
  const DR2 = drift2;
  const ss = (a: number, b: number, x: number) => {
    const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a);
    return t * t * (3 - 2 * t);
  };
  // the brush texture is sized to the tile, so it looks the same at every zoom
  const bs = 64 / res;
  for (let py = 0; py < size; py++) {
    const fy = ty + (py - M + 0.5) / res + 1.5;
    let iy = Math.floor(fy);
    let vy = fy - iy;
    if (iy < 0) { iy = 0; vy = 0; }
    if (iy > FH - 2) { iy = FH - 2; vy = 1; }
    const row = py * size;
    const brow = ((Math.floor((py - M + ty * res) * bs) % 128) + 128) % 128 * 128;
    for (let qx = 0; qx < size; qx++) {
      const fx = tx + (qx - M + 0.5) / res + 1.5;
      let ix = Math.floor(fx);
      let vx = fx - ix;
      if (ix < 0) { ix = 0; vx = 0; }
      if (ix > FW - 2) { ix = FW - 2; vx = 1; }
      const i = iy * FW + ix;
      const j = i + FW;
      const a = (1 - vx) * (1 - vy);
      const b = vx * (1 - vy);
      const c = (1 - vx) * vy;
      const d = vx * vy;
      const brush = BRUSH[brow + ((Math.floor((qx - M + tx * res) * bs) % 128) + 128) % 128]!;
      const wob = WO[i]! * a + WO[i + 1]! * b + WO[j]! * c + WO[j + 1]! * d;
      const wet = W[i]! * a + W[i + 1]! * b + W[j]! * c + W[j + 1]! * d + wob * 0.2 + (brush - 0.5) * 0.05;
      const road = D[i]! * a + D[i + 1]! * b + D[j]! * c + D[j + 1]! * d - wob * 0.3 + (brush - 0.5) * 0.12;
      const pt = PT[i]! * a + PT[i + 1]! * b + PT[j]! * c + PT[j + 1]! * d;
      const tt = TO[i]! * a + TO[i + 1]! * b + TO[j]! * c + TO[j + 1]! * d;
      // meadow: washes of yellow-green, lighter where it is worn by paths and shores, deeper in the woods
      const wood = FO[i]! * a + FO[i + 1]! * b + FO[j]! * c + FO[j + 1]! * d;
      const v = pt * 0.9 + tt * 0.1 + brush * 0.55 - 0.3 + ss(0.28, 0.42, wet) * 0.25 + ss(0.3, 0.46, road) * 0.2 - wood * 0.5;
      let r: number, gr: number, bl: number;
      if (v < 0) {
        const k = ss(-0.6, 0, v);
        r = 84 + 44 * k; gr = 140 + 38 * k; bl = 58 + 6 * k;
      } else if (v < 0.5) {
        const k = ss(0, 0.5, v);
        r = 128 + 36 * k; gr = 178 + 28 * k; bl = 64 + 20 * k;
      } else {
        const k = ss(0.5, 1, v);
        r = 164 + 38 * k; gr = 206 + 22 * k; bl = 84 + 34 * k;
      }
      // broad drifts: sunny warm meadow in some places, cool deep grass in others
      const dr = (DR[i]! * a + DR[i + 1]! * b + DR[j]! * c + DR[j + 1]! * d - 0.5) * 2.2;
      if (dr > 0) {
        const k = Math.min(1, dr) * 0.42;
        r += (212 - r) * k; gr += (214 - gr) * k; bl += (108 - bl) * k;
      } else {
        const k = Math.min(1, -dr) * 0.38;
        r += (104 - r) * k; gr += (160 - gr) * k; bl += (86 - bl) * k;
      }
      // the woods' floor lies in cool, lavender-green shade
      if (wood > 0) {
        const k = Math.min(1, wood) * 0.3;
        r += (72 - r) * k; gr += (104 - gr) * k; bl += (96 - bl) * k;
      }
      // the meadow's colour in each season: warmer in summer, olive gold in autumn, faded in winter
      const d2 = DR2[i]! * a + DR2[i + 1]! * b + DR2[j]! * c + DR2[j + 1]! * d;
      if (look.season) {
        const l = r * 0.3 + gr * 0.59 + bl * 0.11;
        if (look.season === 1) {
          r += (gr - r) * 0.07;
          bl *= 0.93;
          // golden sunny drifts of high summer
          const k = ss(0.52, 0.8, d2) * 0.45;
          r += (232 - r) * k; gr += (212 - gr) * k; bl += (112 - bl) * k;
        } else if (look.season === 2) {
          r += (l * 1.25 - r) * 0.5;
          gr += (l * 1.04 - gr) * 0.5;
          bl += (l * 0.6 - bl) * 0.5;
          // russet drifts, and the floor under the woods thick with fallen leaves
          const k = Math.min(0.6, ss(0.55, 0.85, d2) * 0.32 + wood * 0.5);
          r += (200 - r) * k; gr += (134 - gr) * k; bl += (64 - bl) * k;
        } else {
          r += (l * 0.96 - r) * 0.45;
          gr += (l - gr) * 0.45;
          bl += (l * 1.08 - bl) * 0.45;
        }
      }
      // paths of packed sandy earth
      const on = ss(0.44, 0.56, road);
      if (on > 0) {
        const edge = 1 - ss(0.56, 0.75, road);
        r += (226 - edge * 18 + brush * 12 - r) * on;
        gr += (204 - edge * 20 + brush * 10 - gr) * on;
        bl += (152 - edge * 18 + brush * 8 - bl) * on;
      }
      // pale sandy beaches, dark and wet where the waves reach
      const sand = ss(0.33, 0.43, wet);
      if (sand > 0) {
        const damp = ss(0.45, 0.5, wet);
        r += (242 - damp * 46 + brush * 8 - r) * sand;
        gr += (226 - damp * 44 + brush * 8 - gr) * sand;
        bl += (178 - damp * 30 + brush * 6 - bl) * sand;
      }
      // clear water in bands: turquoise over the sand, then blue, then deep blue far out, with foam
      const sea = ss(0.49, 0.512, wet);
      let frozen = 0;
      if (sea > 0) {
        const far = DE[i]! * a + DE[i + 1]! * b + DE[j]! * c + DE[j + 1]! * d;
        const dist = Math.max(far, (wet - 0.5) * 1.2) + wob * 0.4;
        const k1 = ss(0, 1.3, dist);
        const k2 = ss(1.1, 2.9, dist);
        const k3 = ss(2.8, 5.2, dist);
        let wr = 146 - 74 * k1 - 26 * k2 - 10 * k3 + (brush - 0.5) * 12;
        let wg = 238 - 36 * k1 - 48 * k2 - 25 * k3 + (brush - 0.5) * 12;
        let wb = 222 - 8 * k1 - 15 * k2 - 13 * k3 + (brush - 0.5) * 8;
        // sunlight caught in rippling nets over the shallows
        const lap = 1 - ss(0.4, 2.2, dist);
        if (lap > 0) {
          const cx = ((Math.floor(fx * 64) % 128) + 128) % 128;
          const cy = ((Math.floor(fy * 64) % 128) + 128) % 128;
          const k = CAUSTIC[cy * 128 + cx]! * lap * 0.3;
          wr += (250 - wr) * k; wg += (255 - wg) * k; wb += (246 - wb) * k;
        }
        // winter: cold steel water, and ice creeping out from the shores
        if (look.season === 3) {
          const k = 0.35 + 0.3 * k1;
          wr += (97 - wr) * k; wg += (153 - wg) * k; wb += (173 - wb) * k;
          const reach = iceReach();
          if (reach > 0) {
            const edge = dist + wob * 0.5 + (brush - 0.5) * 0.35 - reach;
            frozen = 1 - ss(-0.06, 0.02, edge);
            if (frozen > 0) {
              const crack = Math.abs(Math.sin(fx * 3.1 + Math.sin(fy * 2.3) * 2) + Math.sin(fy * 2.7 - fx * 0.7)) < 0.06 ? 1 : 0;
              const ir = 212 + brush * 16 - crack * 34 + Math.min(0, edge) * 6;
              const ig = 232 + brush * 12 - crack * 26;
              const ib = 242 + brush * 8 - crack * 14;
              const rim = 1 - ss(0, 0.1, -edge);
              wr += (ir + (250 - ir) * rim - wr) * frozen;
              wg += (ig + (252 - ig) * rim - wg) * frozen;
              wb += (ib + (255 - ib) * rim - wb) * frozen;
            }
          }
        }
        // a crisp line of foam on the sand, and a softer ring a little way out
        const shore = ss(0.497, 0.507, wet) * (1 - ss(0.522, 0.56, wet));
        const wave = Math.max(0, 1 - Math.abs(dist - 0.72 - wob * 0.6) / 0.08) * ss(0.3, 0.62, brush);
        const foam = Math.min(1, shore * 0.95 + wave * 0.5) * (1 - frozen);
        wr += (248 - wr) * foam;
        wg += (252 - wg) * foam;
        wb += (248 - wb) * foam;
        r += (wr - r) * sea;
        gr += (wg - gr) * sea;
        bl += (wb - bl) * sea;
      }
      // snow lying on the land in drifts, blue in the hollows
      if (look.snow > 0) {
        const lie = Math.min(1, look.snow * (0.75 + brush * 0.35 + pt * 0.2 + (d2 - 0.5) * 0.3)) * (1 - sea);
        const hollow = ss(0.25, 0.75, 1 - brush) * 0.6 + wood * 0.4;
        r += (240 - hollow * 22 - r) * lie;
        gr += (245 - hollow * 16 - gr) * lie;
        bl += (251 - hollow * 4 - bl) * lie;
      }
      const R = r < 0 ? 0 : r > 255 ? 255 : r | 0;
      const Gc = gr < 0 ? 0 : gr > 255 ? 255 : gr | 0;
      const B = bl < 0 ? 0 : bl > 255 ? 255 : bl | 0;
      px[row + qx] = 0xff000000 | (B << 16) | (Gc << 8) | R;
    }
  }
  g.putImageData(img, 0, 0);
  g.translate(M, M);
  for (let y = ty - 1; y < ty + CHUNK + 1; y++)
    for (let x = tx - 1; x < tx + CHUNK + 1; x++) details(g, x, y, (x - tx) * res, (y - ty) * res, res);
  return out;
}

const FLOWERS = ["#fff6e0", "#ffd84a", "#ff9ab0", "#c8a0ff", "#ff7a5a"];
/** fallen leaves: gold, amber, rust and brown */
const LEAF_FALL = ["#e8b040", "#e08a30", "#c8522c", "#a8683a", "#d8a030"];

/** Tufts, flowers, bushes and warm rocks, scattered by tile and softly painted. */
function details(g: G, x: number, y: number, ox: number, oy: number, res: number) {
  const t = terrainAt(x, y);
  const h = hash(x, y, 11);
  const u = res / 32;
  const P = (fx: number, fy: number) => [ox + fx * res, oy + fy * res] as const;
  const blob = (fx: number, fy: number, r: number, c: string) => {
    const [px, py] = P(fx, fy);
    g.fillStyle = c;
    g.beginPath();
    g.arc(px, py, r * u, 0, Math.PI * 2);
    g.fill();
  };
  const wet = (dx: number, dy: number) => terrainAt(x + dx, y + dy) === "water";
  const coast = wet(1, 0) || wet(-1, 0) || wet(0, 1) || wet(0, -1);
  if (t === "grass") {
    // soft tufts of lighter and darker grass
    g.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      if (hash(x, y, 20 + i) > 0.7) continue;
      const [px, py] = P(0.1 + hash(x, y, 30 + i) * 0.8, 0.1 + hash(x, y, 40 + i) * 0.8);
      const a = hash(x, y, 45 + i) * Math.PI * 2;
      g.strokeStyle = i % 2 ? "rgba(96,150,48,.45)" : "rgba(214,236,140,.55)";
      g.lineWidth = 1.6 * u;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + Math.cos(a) * 3.5 * u, py + Math.sin(a) * 3.5 * u);
      g.stroke();
    }
    if (h > 0.9 && !coast) {
      // a clump of shrubs (no berries: those are food)
      const fx = 0.3 + hash(x, y, 15) * 0.4;
      const fy = 0.3 + hash(x, y, 16) * 0.4;
      const parts = 2 + Math.floor(hash(x, y, 19) * 3);
      const spots: [number, number, number][] = [];
      for (let i = 0; i < parts; i++) spots.push([fx + (hash(x, y, 70 + i) - 0.5) * 0.4, fy + (hash(x, y, 80 + i) - 0.5) * 0.25, 4.5 + hash(x, y, 90 + i) * 3.5]);
      // the shrubs in each season: green, then rust in autumn, bare brown in winter
      const shrub = [["#3f7d2e", "#5a9a3c", "#8cc35a"], ["#4a7a2c", "#669a3a", "#98c256"], ["#8a4a1e", "#b86a2a", "#e0a048"], ["#5e4e3e", "#7a6a56", "#9a8a72"]][look.season]!;
      for (const [sx, sy, r] of spots) blob(sx + 0.07, sy + 0.08, r + 1, "rgba(50,84,26,.22)");
      for (const [sx, sy, r] of spots) blob(sx, sy, r, shrub[0]!);
      for (const [sx, sy, r] of spots) blob(sx - 0.03, sy - 0.04, r * 0.72, shrub[1]!);
      for (const [sx, sy, r] of spots) blob(sx - 0.05, sy - 0.07, r * 0.36, look.snow > 0.3 ? "#f2f6fc" : shrub[2]!);
    } else if (h < 0.24 && look.season !== 3 && !coast) {
      // flowers gather in the sunny drifts of the meadow, each patch mostly one kind; spring shows them all, later seasons fewer
      const i = (y + 2) * FW + x + 2;
      const sunny = Math.max(0, (drift[i] ?? 0.5) - 0.45);
      const bloom = (0.05 + sunny * 0.7) * [1, 0.55, 0.14, 0][look.season]! * (1 - (forest[i] ?? 0));
      if (hash(x, y, 13) < bloom * 4) {
        const kind = hash(x, y, 14) < 0.72 ? Math.floor(hash(Math.floor(x / 4), Math.floor(y / 4), 15) * FLOWERS.length) : Math.floor(hash(x, y, 12) * FLOWERS.length);
        const c = FLOWERS[kind]!;
        const many = 3 + Math.floor(hash(x, y, 16) * 4);
        for (let k = 0; k < many; k++) {
          const fx = 0.12 + hash(x, y, 50 + k) * 0.76;
          const fy = 0.12 + hash(x, y, 60 + k) * 0.76;
          blob(fx + 0.02, fy + 0.03, 1.9, "rgba(40,70,30,.25)");
          blob(fx, fy, 1.7, c);
          blob(fx - 0.012, fy - 0.012, 0.7, kind === 1 ? "#fff6d8" : "#ffe27a");
        }
      }
    } else if (h > 0.8 && coast) {
      // warm sandstone by the water
      const fx = 0.3 + hash(x, y, 17) * 0.4;
      const fy = 0.3 + hash(x, y, 18) * 0.4;
      blob(fx + 0.05, fy + 0.06, 4.6, "rgba(90,60,30,.25)");
      blob(fx, fy, 4.2, "#b9714c");
      blob(fx - 0.03, fy - 0.04, 2.8, "#d88e62");
      blob(fx - 0.05, fy - 0.06, 1.2, "#efb68a");
    }
  }
  if (t === "grass" && look.season === 2) {
    // leaves fallen in autumn, thickest under and beside the woods
    const fall = forest[(y + 2) * FW + x + 2] ?? 0;
    for (let k = 0; k < 5; k++) {
      if (hash(x, y, 200 + k) > fall * 0.9 + 0.04) continue;
      const [px, py] = P(0.08 + hash(x, y, 210 + k) * 0.84, 0.08 + hash(x, y, 220 + k) * 0.84);
      g.fillStyle = LEAF_FALL[Math.floor(hash(x, y, 250 + k) * LEAF_FALL.length)]!;
      g.beginPath();
      g.ellipse(px, py, 2.2 * u, 1.2 * u, hash(x, y, 230 + k) * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (t === "water") {
    const d = shoreDistance(x, y);
    const ice = iceReach();
    // reeds at the water's edge, and lily pads in the shallows
    if (d <= 1 && hash(x, y, 120) < 0.2) {
      // a clump of reeds seen from above, spreading from its root, with brown heads (the view may be turned, so no up or down)
      const dry = look.season >= 2;
      const [cx, cy] = P(0.25 + hash(x, y, 121) * 0.5, 0.25 + hash(x, y, 122) * 0.5);
      g.lineCap = "round";
      for (let k = 0; k < 5; k++) {
        const a = hash(x, y, 125 + k) * Math.PI * 2;
        const len = (3.5 + hash(x, y, 129 + k) * 3.5) * u;
        const ex = cx + Math.cos(a) * len;
        const ey = cy + Math.sin(a) * len;
        g.strokeStyle = dry ? "#a89058" : k % 2 ? "#5f8f3a" : "#79a84a";
        g.lineWidth = 1.2 * u;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(ex, ey);
        g.stroke();
        if (k % 2 === 0) {
          g.fillStyle = "#7a5230";
          g.beginPath();
          g.ellipse(ex, ey, 1.1 * u, 1.1 * u, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    } else if (d <= 2 && d >= 1 && hash(x, y, 140) < 0.2 && d > ice + 0.3) {
      const n = 1 + Math.floor(hash(x, y, 141) * 3);
      for (let k = 0; k < n; k++) {
        const fx = 0.2 + hash(x, y, 142 + k) * 0.6;
        const fy = 0.2 + hash(x, y, 146 + k) * 0.6;
        const r = (3 + hash(x, y, 150 + k) * 2) * u;
        const a0 = hash(x, y, 154 + k) * Math.PI * 2;
        const [px, py] = P(fx, fy);
        g.fillStyle = "rgba(20,70,90,.25)";
        g.beginPath();
        g.ellipse(px + 0.8 * u, py + 0.9 * u, r, r * 0.8, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = look.season === 2 ? "#8a9a3a" : "#4f9a3e";
        g.beginPath();
        g.moveTo(px, py);
        g.ellipse(px, py, r, r * 0.8, 0, a0 + 0.5, a0 + Math.PI * 2);
        g.closePath();
        g.fill();
        g.fillStyle = "rgba(200,240,150,.35)";
        g.beginPath();
        g.ellipse(px - r * 0.3, py - r * 0.25, r * 0.4, r * 0.25, 0, 0, Math.PI * 2);
        g.fill();
        if (look.season < 2 && hash(x, y, 158 + k) < 0.4) blob(fx + 0.02, fy - 0.02, 1.6, k % 2 ? "#ffd2e0" : "#fff6f0");
      }
    }
  } else if (t === "dirt") {
    for (let i = 0; i < 2; i++) if (hash(x, y, 90 + i) < 0.35) blob(0.15 + hash(x, y, 100 + i) * 0.7, 0.15 + hash(x, y, 110 + i) * 0.7, 1.4, "rgba(170,140,96,.6)");
  }
}

function keep(key: string, p: Patch) {
  patches.set(key, p);
  pixelsKept += p.canvas.width * p.canvas.height;
  if (pixelsKept <= MAX_PIXELS) return;
  const old = [...patches.entries()].sort((a, b) => a[1].used - b[1].used);
  for (const [k, q] of old) {
    if (pixelsKept <= MAX_PIXELS * 0.75 || q.used >= frameNo - 1) break;
    pixelsKept -= q.canvas.width * q.canvas.height;
    q.canvas.width = q.canvas.height = 0;
    patches.delete(k);
    const at = k.slice(0, k.lastIndexOf(","));
    if (anySize.get(at) === q) anySize.delete(at);
  }
}

let budgetUntil = 0;
/** called once per frame, before any view is drawn */
export function groundFrame() {
  frameNo++;
  budgetUntil = performance.now() + 7;
}

/** the newest patch painted at each place, at whatever size, to stand in while another is painted */
const anySize = new Map<string, Patch>();

/**
 * Draws the ground for tiles x0..x1, y0..y1, at `res` pixels per tile. `at(wx, wy)` gives a
 * world point's place in the current drawing space; `dir` is -1 for a turned view.
 */
export function drawGround(g: G, x0: number, y0: number, x1: number, y1: number, at: (wx: number, wy: number) => readonly [number, number], dir: number, res: number): boolean {
  prepare();
  let whole = true;
  const cx0 = Math.floor(x0 / CHUNK);
  const cy0 = Math.floor(y0 / CHUNK);
  const cx1 = Math.floor(x1 / CHUNK);
  const cy1 = Math.floor(y1 / CHUNK);
  // a fresh view (a new game, a new zoom, a jump across the map) is painted at once
  let absent = 0;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (!patches.has(`${cx},${cy},${res}`)) absent++;
  const rush = absent * 2 > (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
  const missing: [number, number][] = [];
  g.imageSmoothingEnabled = false;
  for (let cy = cy0; cy <= cy1; cy++)
    for (let cx = cx0; cx <= cx1; cx++) {
      const key = `${cx},${cy},${res}`;
      let p = patches.get(key);
      // painted for another season: painted again when there is time, and shown as it was meanwhile
      if (p && p.look !== look.key) {
        if (performance.now() < budgetUntil) {
          pixelsKept -= p.canvas.width * p.canvas.height;
          p.canvas.width = p.canvas.height = 0;
          patches.delete(key);
          p = undefined;
        } else whole = false;
      }
      if (!p && (rush || performance.now() < budgetUntil)) {
        const t0 = performance.now();
        p = { canvas: paint(cx * CHUNK, cy * CHUNK, res), res, used: frameNo, margin: M, look: look.key };
        paintStats.n++;
        paintStats.ms += performance.now() - t0;
        keep(key, p);
        anySize.set(`${cx},${cy}`, p);
      }
      if (!p) {
        whole = false;
        const q = anySize.get(`${cx},${cy}`);
        if (q && patches.get(`${cx},${cy},${q.res}`) === q) p = q;
      }
      if (!p) { missing.push([cx, cy]); continue; }
      p.used = frameNo;
      const [sx, sy] = at(cx * CHUNK, cy * CHUNK);
      g.save();
      g.translate(sx, sy);
      g.scale((dir * 32) / p.res, (dir * 32) / p.res);
      g.drawImage(p.canvas, p.margin, p.margin, CHUNK * p.res, CHUNK * p.res, 0, 0, CHUNK * p.res, CHUNK * p.res);
      g.restore();
    }
  // plain tiles where nothing is painted yet
  for (const [cx, cy] of missing)
    for (let y = cy * CHUNK; y < cy * CHUNK + CHUNK; y++)
      for (let x = cx * CHUNK; x < cx * CHUNK + CHUNK; x++) {
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const t = terrainAt(x, y);
        g.fillStyle = t === "water" ? "#2c80c8" : t === "dirt" ? "#dcc48a" : "#8ac23e";
        const [a, b] = at(dir > 0 ? x : x + 1, dir > 0 ? y : y + 1);
        g.fillRect(a, b, 32, 32);
      }
  return whole && !missing.length;
}

/**
 * Light glinting on open water: soft flecks that come and go; little waves lapping along the shores;
 * and in winter, sparkles on the snow. `px(wx, wy)` gives a world point's pixel.
 */
export function drawGlints(g: G, x0: number, y0: number, x1: number, y1: number, px: (wx: number, wy: number) => readonly [number, number], tile: number, clock: number) {
  prepare();
  const u = tile / 32;
  const ice = iceReach();
  const sparkle = look.snow > 0.4;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const t = terrainAt(x, y);
      if (t !== "water") {
        if (!sparkle) continue;
        // a twinkle here and there on the snow
        const a = Math.sin(clock * 2.6 + hash(x, y, 170) * 40);
        if (a < 0.86 || hash(x, y, 171) > 0.45) continue;
        const k = (a - 0.86) / 0.14;
        const [lx, ly] = px(x + 0.15 + hash(x, y, 172) * 0.7, y + 0.15 + hash(x, y, 173) * 0.7);
        const r = (1 + k * 2.6) * u;
        g.fillStyle = `rgba(255,255,255,${(0.5 + k * 0.5).toFixed(2)})`;
        g.fillRect(lx - r, ly - 0.5 * u, r * 2, u);
        g.fillRect(lx - 0.5 * u, ly - r, u, r * 2);
        continue;
      }
      const d = seaFar[(y + 2) * FW + x + 2] ?? 9;
      if (d <= ice + 0.5) continue;
      if (d === 1) {
        // a wave lapping in towards the beach, then drawing back
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          if (terrainAt(x + dx, y + dy) === "water") continue;
          const ph = (clock * 0.32 + hash(x, y, 180 + dx * 3 + dy)) % 1;
          const k = Math.sin(ph * Math.PI);
          const out = 0.62 - ph * 0.3;
          const [lx, ly] = px(x + 0.5 + dx * out, y + 0.5 + dy * out);
          g.strokeStyle = `rgba(250,253,250,${(k * 0.55).toFixed(2)})`;
          g.lineWidth = 1.3 * u;
          g.beginPath();
          if (dx) g.ellipse(lx, ly, 1.2 * u, 11 * u, 0, -1.2, 1.2);
          else g.ellipse(lx, ly, 11 * u, 1.2 * u, 0, -1.2 + Math.PI / 2, 1.2 + Math.PI / 2);
          g.stroke();
        }
        continue;
      }
      for (let i = 0; i < 2; i++) {
        const a = Math.sin(clock * 1.2 + hash(x, y, 140 + i) * Math.PI * 2);
        if (a < 0.25) continue;
        const [lx, ly] = px(x + 0.15 + hash(x, y, 150 + i) * 0.7, y + 0.15 + hash(x, y, 160 + i) * 0.7);
        g.fillStyle = `rgba(240,252,255,${((a - 0.25) * 0.5).toFixed(2)})`;
        g.beginPath();
        g.ellipse(lx, ly, (3 + a * 4) * u, 1.1 * u, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
}
