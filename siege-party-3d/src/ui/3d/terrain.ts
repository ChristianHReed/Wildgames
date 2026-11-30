/**
 * The ground in 3D: land as a raised plate with cut, low-poly coastlines (marching squares over the
 * tile centres), cliff walls down to the water, the sides of the board, and little things growing.
 */
import { inRange, ridgeAt } from "../ridges";
import { COLS, ROWS } from "../../game/content";
import { GRID, terrainAt, nodeSpawns } from "../../game/map";
import { hash } from "./mesh";

/** the water sits close under the land, so beaches slope gently into it */
export const WATER_Y = -0.2;
export const CLIFF_Y = -0.85;
export const BOARD_Y = -2.1;
/** cells per side of a chunk of ground */
export const CHUNK = 32;

export type Chunk = { x0: number; z0: number; x1: number; z1: number; v: Float32Array; i: Uint32Array };
export type Decor = { kind: number; x0: number; z0: number; data: Float32Array };

/** gentle unevenness of the land, the same wherever it is asked for */
const rolling = (x: number, z: number) => {
  const a = Math.sin(x * 0.83 + z * 0.41) * Math.cos(z * 0.67 - x * 0.29);
  const b = Math.sin(x * 2.3 + 1.7) * Math.sin(z * 2.1 + 0.4);
  return 0.012 + a * 0.022 + b * 0.012;
};
/**
 * The lie of the land, one height per tile middle: hills as soft mounds; mountains as peaks rising
 * from them; gorges cut deep; fords down nearly to the water; marsh, swamp and lava a little low.
 */
let reliefFor: unknown = null;
let relief = new Float32Array(0);
function reliefNow() {
  if (reliefFor === GRID && relief.length === COLS * ROWS) return relief;
  reliefFor = GRID;
  const n = COLS * ROWS;
  const mound = new Float32Array(n);
  const raw = new Float32Array(n);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const t = terrainAt(x, y);
      const i = y * COLS + x;
      // (a hill on a mountain's flank is its lower slope, shaped with the range)
      if (t === "hill") mound[i] = inRange(x, y) ? 0 : 3.2;
      else if (t === "mountain") {
        mound[i] = 1.2;
      } else if (t === "gorge") raw[i] = -1.3 - hash(x, y, 72) * 0.25;
      else if (t === "ford") raw[i] = -0.15;
      else if (t === "marsh" || t === "lava") raw[i] = -0.03;
      else if (t === "swamp") raw[i] = -0.05;
    }
  // a soft, rounded swell: the mounds are blurred twice so hills rise in a smooth dome
  const blur = (src: Float32Array) => {
    const out = new Float32Array(n);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        let k = 0;
        let w = 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
            const c = 3 - Math.max(Math.abs(dx), Math.abs(dy));
            k += src[ny * COLS + nx]! * c;
            w += c;
          }
        out[y * COLS + x] = k / w;
      }
    return out;
  };
  const soft = blur(blur(mound));
  relief = new Float32Array(n);
  for (let i = 0; i < n; i++) relief[i] = soft[i]! * 0.75 + raw[i]!;
  return relief;
}
/** the lie of the land at any point, blended between tile middles */
export function reliefAt(x: number, z: number) {
  const r = reliefNow();
  const fx = Math.max(0, Math.min(COLS - 1.001, x - 0.5));
  const fz = Math.max(0, Math.min(ROWS - 1.001, z - 0.5));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const ax = fx - ix;
  const az = fz - iz;
  const i = iz * COLS + ix;
  const x1 = Math.min(COLS - 1, ix + 1) - ix;
  const z1 = (Math.min(ROWS - 1, iz + 1) - iz) * COLS;
  const base = (r[i]! * (1 - ax) + r[i + x1]! * ax) * (1 - az) + (r[i + z1]! * (1 - ax) + r[i + z1 + x1]! * ax) * az;
  // mountains: ridges and spurs rising out of the swell of the land
  return base + RIDGE_H * ridgeAt(x, z);
}
/** how many strips each cell over the mountains is built in, each way */
const FINE = 4;
/** how high a mountain crest rises above its foot */
const RIDGE_H = 3.2;
/** how far the land dips where it meets the water, so the shore is a soft beach rather than a step */
const BEVEL = 0.06;
/** the height of the ground: the gentle unevenness and the lie of the land, dipping down to the beach at the water's edge */
export const heightAt = (x: number, z: number) => {
  const h = rolling(x, z) + reliefAt(x, z);
  if (!coastNow) return h;
  const t = Math.min(1, Math.max(0, (landDist(x, z) - 0.04) / 0.4));
  return h - BEVEL * (1 - t * t * (3 - 2 * t));
};

/**
 * The coast, finely: for spots RES to a tile, how far each is from the shoreline, measured from the
 * same cut coastline the ground is built with. land: distance into the land (0 on water);
 * water: distance out to sea (0 on land); both in tiles. tex: the two as bytes, for the shaders.
 */
export type Coast = { res: number; w: number; h: number; land: Float32Array; water: Float32Array; tex: Uint8Array };
/** spots to a tile: four, or three on the biggest maps to keep the work down */
const coastRes = () => (COLS * ROWS > 160 * 240 ? 3 : 4);
/** how far out to sea and into the land the bytes reach, in tiles */
export const COAST_SEA = 8;
export const COAST_LAND = 2;
let coastNow: Coast | null = null;
/** the coast the ground of the map in play was built with (set by whoever builds the ground) */
export const useCoast = (c: Coast | null) => {
  coastNow = c;
};
const sample = (a: Float32Array, x: number, z: number) => {
  const c = coastNow!;
  const u = Math.max(0, Math.min(c.w - 1.001, x * c.res - 0.5));
  const v = Math.max(0, Math.min(c.h - 1.001, z * c.res - 0.5));
  const i = Math.floor(u);
  const j = Math.floor(v);
  const fu = u - i;
  const fv = v - j;
  const k = j * c.w + i;
  const a0 = a[k]! + (a[k + 1]! - a[k]!) * fu;
  const a1 = a[k + c.w]! + (a[k + c.w + 1]! - a[k + c.w]!) * fu;
  return a0 + (a1 - a0) * fv;
};
const landDist = (x: number, z: number) => sample(coastNow!.land, x, z);
/** which way is out to sea from a spot on the shore (a unit vector), the same from either side */
const seaward = (x: number, z: number): [number, number] => {
  const s = (px: number, pz: number) => sample(coastNow!.water, px, pz) - sample(coastNow!.land, px, pz);
  const e = 0.3;
  const gx = s(x + e, z) - s(x - e, z);
  const gz = s(x, z + e) - s(x, z - e);
  const l = Math.hypot(gx, gz);
  return l > 1e-5 ? [gx / l, gz / l] : [0, 0];
};

const rgb = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const lerp3 = (a: number[], b: number[], t: number): [number, number, number] => [a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t];
// a meadow palette: warm yellow-greens with a few cooler, deeper patches, kept a little soft
const GRASS = [rgb("#8fb552"), rgb("#a0bd5a"), rgb("#7aa64e"), rgb("#b4c063")];
/** sunny golden patches and cool clover-dark ones, laid over the grass in wide drifts */
const MEADOW_WARM = rgb("#bcc266");
const MEADOW_COOL = rgb("#6c9a4c");
const FOREST = rgb("#5f8a42");
const DIRT = rgb("#d6bb84");
const ROCK = rgb("#9a8e7e");
const ROCK_D = rgb("#6c6157");
const SNOWCAP = rgb("#f4f6fa");
const GORGE = rgb("#6a523e");
const GORGE_D = rgb("#3a2e26");
const GRAVEL = rgb("#b4a892");
const MARSH = rgb("#7f9a58");
const MARSH_POOL = rgb("#5f8f88");
const SWAMP = rgb("#5f7c52");
const SWAMP_SCUM = rgb("#6f8f44");
const FORD = rgb("#8fd0c8");
const ICE = rgb("#a9cfe6");
const SAND = rgb("#efdcaa");
const WET_SAND = rgb("#cdb582");
const LIP = rgb("#7f9c4a");
const SHELF_DEEP = rgb("#4f8a86");

/** large soft patches of lighter and darker grass */
const patch = (x: number, z: number) => {
  const a = Math.sin(x * 0.13 + Math.sin(z * 0.09) * 2) * Math.cos(z * 0.11 - x * 0.05);
  const b = Math.sin(x * 0.37 - z * 0.29 + 3) * 0.5;
  return a * 0.7 + b * 0.3;
};

/** very wide, slow drifts across the meadows: above 0 sunny and golden, below 0 cool and deep */
const meadow = (x: number, z: number) => {
  const a = Math.sin(x * 0.045 + Math.sin(z * 0.06) * 1.6) * Math.cos(z * 0.052 - x * 0.021 + 1.3);
  const b = Math.sin(x * 0.11 + z * 0.083 + 2.1) * Math.sin(z * 0.097 - x * 0.04);
  return Math.max(-1, Math.min(1, (a * 0.7 + b * 0.35) * 1.25));
};

/** how wooded the tiles round each tile are (0 to 1): for the shade the trees throw, and where their leaves fall */
function woodsNear(f: { woods: Uint8Array }) {
  const shade = new Float32Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      let n = 0;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const a = x + dx;
          const b = y + dy;
          if (a >= 0 && b >= 0 && a < COLS && b < ROWS && f.woods[b * COLS + a]) n += dx * dx + dy * dy <= 2 ? 1 : 0.5;
        }
      shade[y * COLS + x] = Math.min(1, n / 7);
    }
  return shade;
}

export type Field = { land: Uint8Array; shore: Uint8Array; woods: Uint8Array; coast: Coast };

/** where the land is, how far each water tile is from it, and where the woods are */
export function fieldOf(): Field {
  const land = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) land[y * COLS + x] = terrainAt(x, y) === "water" ? 0 : 1;
  // distance from land, in tiles (two passes of a chamfer distance)
  const d = new Float32Array(COLS * ROWS).fill(99);
  for (let i = 0; i < d.length; i++) if (land[i]) d[i] = 0;
  const pass = (fw: boolean) => {
    for (let k = 0; k < COLS * ROWS; k++) {
      const i = fw ? k : COLS * ROWS - 1 - k;
      const x = i % COLS;
      const y = (i / COLS) | 0;
      const s = fw ? -1 : 1;
      let v = d[i]!;
      const look = (dx: number, dy: number, c: number) => {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return;
        v = Math.min(v, d[ny * COLS + nx]! + c);
      };
      look(s, 0, 1);
      look(0, s, 1);
      look(s, s, 1.414);
      look(-s, s, 1.414);
      d[i] = v;
    }
  };
  pass(true);
  pass(false);
  const shore = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < d.length; i++) shore[i] = Math.min(255, Math.round((Math.min(d[i]!, 8) / 8) * 255));
  const woods = new Uint8Array(COLS * ROWS);
  for (const n of nodeSpawns()) if (n.kind === "wood") woods[n.y * COLS + n.x] = 1;
  return { land, shore, woods, coast: coastOf(land) };
}

// ── the lattice the ground is built on: through the tile centres, plus the map's edges ──
const latX = () => COLS + 2;
const latZ = () => ROWS + 2;
const px = (i: number) => (i === 0 ? 0 : i === latX() - 1 ? COLS : i - 0.5);
const pz = (j: number) => (j === 0 ? 0 : j === latZ() - 1 ? ROWS : j - 0.5);
const tileOf = (i: number, n: number) => Math.max(0, Math.min(n - 1, i - 1));
const landAt = (land: Uint8Array, i: number, j: number) => land[tileOf(j, ROWS) * COLS + tileOf(i, COLS)]! === 1;
/** where the coast crosses the edge between two lattice points: a little off the middle, the same from both sides */
const crossing = (i0: number, j0: number, i1: number, j1: number) => {
  const LX = latX();
  const horiz = j0 === j1;
  const id = horiz ? Math.min(i0, i1) + j0 * LX : i0 + Math.min(j0, j1) * LX;
  const t0 = 0.32 + hash(id, horiz ? 1 : 2, 11) * 0.36;
  // t measured from the lower-numbered end
  const lo = horiz ? Math.min(i0, i1) : Math.min(j0, j1);
  const t = (horiz ? i0 : j0) === lo ? t0 : 1 - t0;
  const x = px(i0) + (px(i1) - px(i0)) * t;
  const z = pz(j0) + (pz(j1) - pz(j0)) * t;
  return { key: LX * latZ() + id * 2 + (horiz ? 0 : 1), x, z };
};
/** i, j: the lattice point of a land corner, or of the land end of the edge a coast crossing is on */
type CellPoint = { x: number; z: number; coast: boolean; i: number; j: number; e?: ReturnType<typeof crossing> };
/** the outline of the land in one lattice cell: its land corners and where the coast crosses, in order */
const cellRing = (land: Uint8Array, i: number, j: number): CellPoint[] => {
  const cs = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
  const ls = cs.map(([a, b]) => landAt(land, a, b));
  const ring: CellPoint[] = [];
  for (let s = 0; s < 4; s++) {
    const [a0, b0] = cs[s]!;
    const [a1, b1] = cs[(s + 1) % 4]!;
    if (ls[s]) ring.push({ x: px(a0), z: pz(b0), coast: false, i: a0, j: b0 });
    if (ls[s] !== ls[(s + 1) % 4]) {
      const e = crossing(a0, b0, a1, b1);
      const [li, lj] = ls[s] ? [a0, b0] : [a1, b1];
      ring.push({ x: e.x, z: e.z, coast: true, i: li, j: lj, e });
    }
  }
  return ring;
};
const inside = (ring: CellPoint[], x: number, z: number) => {
  let r = false;
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const p = ring[a]!;
    const q = ring[b]!;
    if (p.z > z !== q.z > z && x < ((q.x - p.x) * (z - p.z)) / (q.z - p.z) + p.x) r = !r;
  }
  return r;
};

/** The coast at a few spots to a tile: which spots are land (by the same cut outline as the ground), then how far each is from the shore. */
export function coastOf(land: Uint8Array): Coast {
  const R = coastRes();
  const W = COLS * R;
  const H = ROWS * R;
  const dry = new Uint8Array(W * H);
  const LX = latX();
  const LZ = latZ();
  for (let j = 0; j < LZ - 1; j++)
    for (let i = 0; i < LX - 1; i++) {
      // the spots whose middles fall in this cell
      const u0 = Math.max(0, Math.ceil(px(i) * R - 0.5));
      const u1 = Math.min(W - 1, Math.ceil(px(i + 1) * R - 0.5) - 1);
      const v0 = Math.max(0, Math.ceil(pz(j) * R - 0.5));
      const v1 = Math.min(H - 1, Math.ceil(pz(j + 1) * R - 0.5) - 1);
      if (u1 < u0 || v1 < v0) continue;
      const n = +landAt(land, i, j) + +landAt(land, i + 1, j) + +landAt(land, i + 1, j + 1) + +landAt(land, i, j + 1);
      if (n === 0) continue;
      const ring = n === 4 ? null : cellRing(land, i, j);
      for (let v = v0; v <= v1; v++)
        for (let u = u0; u <= u1; u++) if (!ring || inside(ring, (u + 0.5) / R, (v + 0.5) / R)) dry[v * W + u] = 1;
    }
  // distance to the nearest spot of the other kind (two passes of a chamfer distance), less half a spot for the edge between them
  const far = (want: number) => {
    const d = new Float32Array(W * H);
    for (let k = 0; k < d.length; k++) d[k] = dry[k] === want ? 0 : 1e6;
    for (const fw of [true, false]) {
      const s = fw ? -1 : 1;
      for (let k = 0; k < W * H; k++) {
        const i = fw ? k : W * H - 1 - k;
        let best = d[i]!;
        if (best === 0) continue;
        const x = i % W;
        const y = (i / W) | 0;
        const nx = x + s;
        const ny = y + s;
        if (nx >= 0 && nx < W) best = Math.min(best, d[i + s]! + 1);
        if (ny >= 0 && ny < H) {
          best = Math.min(best, d[i + s * W]! + 1);
          if (nx >= 0 && nx < W) best = Math.min(best, d[i + s * W + s]! + 1.414);
          const mx = x - s;
          if (mx >= 0 && mx < W) best = Math.min(best, d[i + s * W - s]! + 1.414);
        }
        d[i] = best;
      }
    }
    for (let k = 0; k < d.length; k++) d[k] = d[k]! > 0 ? Math.max(0, d[k]! - 0.5) / R : 0;
    return d;
  };
  // land far from any water (an all-land map) reads as far inland; the open sea as far out
  const landD = far(0);
  const waterD = far(1);
  const tex = new Uint8Array(W * H * 2);
  for (let k = 0; k < W * H; k++) {
    tex[k * 2] = Math.round(Math.min(1, waterD[k]! / COAST_SEA) * 255);
    tex[k * 2 + 1] = Math.round(Math.min(1, landD[k]! / COAST_LAND) * 255);
  }
  return { res: R, w: W, h: H, land: landD, water: waterD, tex };
}

/** The land, the cliffs and the sides of the board, in chunks. */
export function buildGround(f: Field): Chunk[] {
  useCoast(f.coast);
  const LX = latX();
  const LZ = latZ();
  const isLand = (i: number, j: number) => landAt(f.land, i, j);
  const shade = woodsNear(f);
  /** cells built finer: all land, touching a mountain */
  const fine = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= LX - 1 || j >= LZ - 1) return false;
    let mt = false;
    for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const) {
      if (!isLand(a, b)) return false;
      if (inRange(tileOf(a, COLS), tileOf(b, ROWS))) mt = true;
    }
    return mt;
  };
  const colourAt = (tx: number, ty: number, x: number, z: number): [number, number, number] => {
    const t = terrainAt(tx, ty);
    const n = hash(tx, ty, 7);
    let c: [number, number, number];
    const lift = reliefAt(tx + 0.5, ty + 0.5);
    if (t === "dirt") c = lerp3(DIRT, SAND, n * 0.4);
    else if (t === "mountain" && !inRange(tx, ty)) c = lerp3(ROCK_D, ROCK, n);
    else if (t === "gorge") c = lerp3(GORGE, GORGE_D, n * 0.5);
    else if (t === "rock") c = lerp3(GRAVEL, ROCK, n * 0.5);
    else if (t === "marsh") c = lerp3(MARSH, MARSH_POOL, hash(tx, ty, 77) < 0.3 ? 0.8 : n * 0.25);
    else if (t === "swamp") c = lerp3(SWAMP, SWAMP_SCUM, n * 0.6);
    else if (t === "ford") c = lerp3(FORD, SAND, n * 0.25);
    else if (t === "ice") c = lerp3(ICE, [1, 1, 1], n * 0.3);
    else if (t === "lava") c = [1.6, 0.3 + n * 0.1, 0.12];
    else {
      const p = patch(x, z);
      const g = p < -0.35 ? GRASS[2]! : p > 0.45 ? GRASS[3]! : p > 0.1 ? GRASS[1]! : GRASS[0]!;
      c = lerp3(g, GRASS[(n * 4) | 0]!, 0.25);
      // wide drifts of sunny gold and cool clover across the meadows
      const m = meadow(x, z);
      c = m > 0 ? lerp3(c, MEADOW_WARM, Math.min(1, m * 1.3) * 0.55) : lerp3(c, MEADOW_COOL, Math.min(1, -m * 1.3) * 0.5);
      if (f.woods[ty * COLS + tx]) c = lerp3(c, FOREST, 0.7);
      // hilltops sunnier
      if (lift > 0.05) c = lerp3(c, MEADOW_WARM, Math.min(0.5, lift * 0.45));
      // under and beside the trees the grass is a cooler, darker green
      const sh = shade[ty * COLS + tx]!;
      c = lerp3(c, [c[0] * 0.78, c[1] * 0.86, c[2] * 0.9], sh);
      // a mountain range: grassy lower slopes giving way to grey-brown rock up high, snow on the crests
      if (inRange(tx, ty)) {
        const rg = ridgeAt(x, z);
        const rocky = (t === "mountain" ? 1 : 0.55) * Math.min(1, Math.max(0, (rg - 0.2 + (n - 0.5) * 0.12) / 0.22));
        c = lerp3(c, lerp3(ROCK_D, ROCK, n), rocky);
        if (rg > 0.7) c = lerp3(c, SNOWCAP, Math.min(1, (rg - 0.7) * 8));
      }
    }
    const k = 0.97 + n * 0.06;
    return [c[0] * k, c[1] * k, c[2] * k];
  };

  const chunks: Chunk[] = [];
  for (let cz = 0; cz < LZ - 1; cz += CHUNK)
    for (let cx = 0; cx < LX - 1; cx += CHUNK) {
      const v: number[] = [];
      const idx: number[] = [];
      const keyed = new Map<number, number>();
      const vert = (key: number, x: number, y: number, z: number, c: [number, number, number]) => {
        let k = keyed.get(key);
        if (k === undefined) {
          k = v.length / 6;
          v.push(x, y, z, c[0], c[1], c[2]);
          keyed.set(key, k);
        }
        return k;
      };
      const raw = (x: number, y: number, z: number, c: [number, number, number]) => {
        v.push(x, y, z, c[0], c[1], c[2]);
        return v.length / 6 - 1;
      };
      const corner = (i: number, j: number) => {
        const x = px(i);
        const z = pz(j);
        return vert(j * LX + i, x, heightAt(x, z), z, colourAt(tileOf(i, COLS), tileOf(j, ROWS), x, z));
      };
      // the coast takes the colour of the land it ends; the shaders lay the sand along it
      const coastVert = (e: { key: number; x: number; z: number }, i: number, j: number) =>
        vert(e.key, e.x, heightAt(e.x, e.z), e.z, colourAt(tileOf(i, COLS), tileOf(j, ROWS), e.x, e.z));
      /**
       * The beach between two points where the coast crosses: a shelf of sand sloping out under the
       * water, wet near the waterline and fading to sea-green below it. The way out to sea is worked
       * out from the spot alone, so the shelves of neighbouring cells meet without gaps.
       */
      const wall = (a: { x: number; z: number }, b: { x: number; z: number }) => {
        const [ax, az] = seaward(a.x, a.z);
        const [bx, bz] = seaward(b.x, b.z);
        const ya = heightAt(a.x, a.z);
        const yb = heightAt(b.x, b.z);
        const t0 = raw(a.x, ya, a.z, SAND);
        const t1 = raw(b.x, yb, b.z, SAND);
        // the sand reaches the waterline about a quarter of a tile out, then falls away under the water
        const W1 = 0.3;
        const W2 = 0.75;
        const m0 = raw(a.x + ax * W1, WATER_Y - 0.02, a.z + az * W1, WET_SAND);
        const m1 = raw(b.x + bx * W1, WATER_Y - 0.02, b.z + bz * W1, WET_SAND);
        const b0 = raw(a.x + ax * W2, CLIFF_Y, a.z + az * W2, SHELF_DEEP);
        const b1 = raw(b.x + bx * W2, CLIFF_Y, b.z + bz * W2, SHELF_DEEP);
        idx.push(t0, t1, m1, t0, m1, m0, m0, m1, b1, m0, b1, b0);
      };
      for (let j = cz; j < Math.min(cz + CHUNK, LZ - 1); j++)
        for (let i = cx; i < Math.min(cx + CHUNK, LX - 1); i++) {
          const cs = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
          const ls = cs.map(([a, b]) => isLand(a, b));
          const n = ls.filter(Boolean).length;
          if (n === 0) continue;
          if (n === 4 && fine(i, j)) {
            // over the mountains the ground is built finer, so their ridges and spurs show
            const S = FINE;
            const LXS = (LX - 1) * S + 1;
            const h00 = heightAt(px(i), pz(j));
            const h10 = heightAt(px(i + 1), pz(j));
            const h01 = heightAt(px(i), pz(j + 1));
            const h11 = heightAt(px(i + 1), pz(j + 1));
            const ks: number[] = [];
            for (let b = 0; b <= S; b++)
              for (let a = 0; a <= S; a++) {
                if ((a === 0 || a === S) && (b === 0 || b === S)) {
                  ks.push(corner(i + a / S, j + b / S));
                  continue;
                }
                const ta = a / S;
                const tb = b / S;
                const x = px(i) + (px(i + 1) - px(i)) * ta;
                const z = pz(j) + (pz(j + 1) - pz(j)) * tb;
                // along an edge shared with a cell that is not built finer, keep to its straight edge
                let y: number;
                if (b === 0 && !fine(i, j - 1)) y = h00 + (h10 - h00) * ta;
                else if (b === S && !fine(i, j + 1)) y = h01 + (h11 - h01) * ta;
                else if (a === 0 && !fine(i - 1, j)) y = h00 + (h01 - h00) * tb;
                else if (a === S && !fine(i + 1, j)) y = h10 + (h11 - h10) * tb;
                else y = heightAt(x, z);
                const tx = Math.max(0, Math.min(COLS - 1, Math.floor(x)));
                const tz = Math.max(0, Math.min(ROWS - 1, Math.floor(z)));
                ks.push(vert(LX * LZ * 3 + (j * S + b) * LXS + i * S + a, x, y, z, colourAt(tx, tz, x, z)));
              }
            for (let b = 0; b < S; b++)
              for (let a = 0; a < S; a++) {
                const k0 = ks[b * (S + 1) + a]!;
                const k1 = ks[b * (S + 1) + a + 1]!;
                const k2 = ks[(b + 1) * (S + 1) + a + 1]!;
                const k3 = ks[(b + 1) * (S + 1) + a]!;
                if ((a + b) % 2) idx.push(k0, k1, k2, k0, k2, k3);
                else idx.push(k0, k1, k3, k1, k2, k3);
              }
            continue;
          }
          if (n === 4) {
            const k = cs.map(([a, b]) => corner(a, b));
            // split along the diagonal that keeps the facets pleasant
            if (hash(i, j, 5) < 0.5) idx.push(k[0]!, k[1]!, k[2]!, k[0]!, k[2]!, k[3]!);
            else idx.push(k[0]!, k[1]!, k[3]!, k[1]!, k[2]!, k[3]!);
            continue;
          }
          // the cell's outline: its land corners and the coast crossings
          const ring = cellRing(f.land, i, j).map((q) => (q.coast ? { k: coastVert(q.e!, q.i, q.j), coast: true, e: q.e } : { k: corner(q.i, q.j), coast: false, e: undefined }));
          for (let s = 1; s + 1 < ring.length; s++) idx.push(ring[0]!.k, ring[s]!.k, ring[s + 1]!.k);
          for (let s = 0; s < ring.length; s++) {
            const a = ring[s]!;
            const b = ring[(s + 1) % ring.length]!;
            if (a.coast && b.coast) wall(a.e!, b.e!);
          }
        }
      // the sides of the board, under the map's edge
      const side = (x0: number, z0: number, x1: number, z1: number, land0: boolean, land1: boolean) => {
        const y0 = land0 ? heightAt(x0, z0) : WATER_Y;
        const y1 = land1 ? heightAt(x1, z1) : WATER_Y;
        const top0 = land0 ? LIP : rgb("#3f8fb0");
        const top1 = land1 ? LIP : rgb("#3f8fb0");
        const a = raw(x0, y0, z0, top0);
        const b = raw(x1, y1, z1, top1);
        const m0 = raw(x0, y0 - 0.16, z0, land0 ? rgb("#8a6a44") : rgb("#2f6f96"));
        const m1 = raw(x1, y1 - 0.16, z1, land1 ? rgb("#8a6a44") : rgb("#2f6f96"));
        const c = raw(x0, BOARD_Y + 0.25, z0, land0 ? rgb("#6a4e34") : rgb("#1f4a6e"));
        const d = raw(x1, BOARD_Y + 0.25, z1, land1 ? rgb("#6a4e34") : rgb("#1f4a6e"));
        const e = raw(x0, BOARD_Y + 0.25, z0, rgb("#8a6440"));
        const g = raw(x1, BOARD_Y + 0.25, z1, rgb("#8a6440"));
        const h = raw(x0, BOARD_Y, z0, rgb("#6e4c30"));
        const k = raw(x1, BOARD_Y, z1, rgb("#6e4c30"));
        idx.push(a, b, m1, a, m1, m0, m0, m1, d, m0, d, c, e, g, k, e, k, h);
      };
      for (let i = cx; i < Math.min(cx + CHUNK, LX - 1); i++) {
        if (cz === 0) side(px(i), 0, px(i + 1), 0, isLand(i, 0), isLand(i + 1, 0));
        if (cz + CHUNK >= LZ - 1) side(px(i), ROWS, px(i + 1), ROWS, isLand(i, LZ - 1), isLand(i + 1, LZ - 1));
      }
      for (let j = cz; j < Math.min(cz + CHUNK, LZ - 1); j++) {
        if (cx === 0) side(0, pz(j), 0, pz(j + 1), isLand(0, j), isLand(0, j + 1));
        if (cx + CHUNK >= LX - 1) side(COLS, pz(j), COLS, pz(j + 1), isLand(LX - 1, j), isLand(LX - 1, j + 1));
      }
      if (!idx.length) continue;
      chunks.push({ x0: px(cx), z0: pz(cz), x1: px(Math.min(cx + CHUNK, LX - 1)), z1: pz(Math.min(cz + CHUNK, LZ - 1)), v: new Float32Array(v), i: new Uint32Array(idx) });
    }
  return chunks;
}

/** decoration kinds */
export const DECOR = { tuft: 0, flower: 1, pebble: 2, reed: 3, bush: 4, lily: 5, leaf: 6 } as const;
/** fallen leaves: gold, amber, rust and brown */
const LEAVES = [rgb("#e8b040"), rgb("#e08a30"), rgb("#c8522c"), rgb("#a8683a"), rgb("#d8a030")];
const FLOWERS = [rgb("#fff6e0"), rgb("#ffd84a"), rgb("#ff9ab0"), rgb("#c8a0ff"), rgb("#ff7a5a")];

/** Little things on the ground: tufts, flowers, pebbles, reeds by the water, lily pads. Instances of x, y, z, turn, size, r, g, b. */
export function buildDecor(f: Field): Decor[] {
  const out: Decor[] = [];
  const S = CHUNK;
  const wooded = woodsNear(f);
  for (let z0 = 0; z0 < ROWS; z0 += S)
    for (let x0 = 0; x0 < COLS; x0 += S) {
      const lists: number[][] = [[], [], [], [], [], [], []];
      const add = (k: number, x: number, z: number, y: number, r: number, s: number, c: [number, number, number]) => lists[k]!.push(x, y, z, r, s, c[0], c[1], c[2]);
      for (let ty = z0; ty < Math.min(ROWS, z0 + S); ty++)
        for (let tx = x0; tx < Math.min(COLS, x0 + S); tx++) {
          const i = ty * COLS + tx;
          const h = (k: number) => hash(tx, ty, 100 + k);
          if (!f.land[i]) {
            const d = f.shore[i]! / 255 * 8;
            if (d < 2.2 && h(1) < 0.18) add(DECOR.lily, tx + h(2), ty + h(3), WATER_Y + 0.005, h(4) * 6.3, 0.7 + h(5) * 0.6, [0.36, 0.62, 0.3]);
            if (d < 1.2 && h(6) < 0.35) add(DECOR.reed, tx + 0.2 + h(7) * 0.6, ty + 0.2 + h(8) * 0.6, WATER_Y - 0.05, h(9) * 6.3, 0.8 + h(10) * 0.5, [0.48, 0.62, 0.32]);
            continue;
          }
          const ground = terrainAt(tx, ty);
          if (ground !== "grass" && ground !== "dirt" && ground !== "hill") {
            const x = tx + 0.1 + h(11) * 0.8;
            const z = ty + 0.1 + h(12) * 0.8;
            if (ground === "rock") for (let k = 0; k < 3; k++) if (h(60 + k) < 0.6) add(DECOR.pebble, tx + 0.1 + h(63 + k) * 0.8, ty + 0.1 + h(66 + k) * 0.8, heightAt(tx + 0.5, ty + 0.5), h(69 + k) * 6.3, 0.9 + h(72 + k) * 0.9, [0.62, 0.58, 0.52]);
            if (ground === "mountain" && h(60) < 0.5) add(DECOR.pebble, x, z, heightAt(x, z), h(61) * 6.3, 1 + h(62), [0.56, 0.52, 0.48]);
            if ((ground === "marsh" || ground === "swamp") && h(64) < 0.55) add(DECOR.reed, x, z, heightAt(x, z) - 0.02, h(65) * 6.3, 0.8 + h(66) * 0.5, ground === "swamp" ? [0.36, 0.44, 0.28] : [0.48, 0.62, 0.32]);
            if (ground === "marsh" && h(67) < 0.3) add(DECOR.tuft, x, z, heightAt(x, z), h(68) * 6.3, 0.8, [0.5, 0.62, 0.32]);
            continue;
          }
          const dirt = ground === "dirt";
          const wood = f.woods[i] === 1;
          const x = tx + 0.1 + h(11) * 0.8;
          const z = ty + 0.1 + h(12) * 0.8;
          const y = heightAt(x, z);
          if (dirt) {
            if (h(13) < 0.22) add(DECOR.pebble, x, z, y, h(14) * 6.3, 0.6 + h(15) * 0.6, [0.72, 0.68, 0.6]);
            continue;
          }
          // the sunny drifts of the meadows are where the flowers gather, each patch mostly one kind
          const m = meadow(tx + 0.5, ty + 0.5);
          if (h(16) < (wood ? 0.3 : 0.42)) add(DECOR.tuft, x, z, y, h(17) * 6.3, 0.75 + h(18) * 0.6, [0.44 + h(19) * 0.12 + Math.max(0, m) * 0.06, 0.66 + h(20) * 0.1, 0.28]);
          // (more than show at once: spring shows them all, later seasons fewer)
          const bloom = 0.09 + Math.max(0, m - 0.15) * 0.45;
          if (!wood && h(21) < bloom) {
            const kind = h(47) < 0.7 ? (((patch(tx * 0.4, ty * 0.4) + 1) * 2.5) | 0) % FLOWERS.length : (h(22) * FLOWERS.length) | 0;
            const c = FLOWERS[kind]!;
            for (let k = 0; k < 3; k++) {
              const fx = tx + 0.15 + h(23 + k) * 0.7;
              const fz = ty + 0.15 + h(26 + k) * 0.7;
              add(DECOR.flower, fx, fz, heightAt(fx, fz), h(29 + k) * 6.3, 0.8 + h(32 + k) * 0.4, c);
            }
          }
          // leaves that fall in autumn, thickest under and beside the woods
          const fall = wooded[i]!;
          for (let k = 0; k < 4; k++)
            if (hash(tx, ty, 200 + k) < fall * 0.85) {
              const lx = tx + 0.08 + hash(tx, ty, 210 + k) * 0.84;
              const lz = ty + 0.08 + hash(tx, ty, 220 + k) * 0.84;
              add(DECOR.leaf, lx, lz, heightAt(lx, lz) + 0.004, hash(tx, ty, 230 + k) * 6.3, 0.7 + hash(tx, ty, 240 + k) * 0.6, LEAVES[(hash(tx, ty, 250 + k) * LEAVES.length) | 0]!);
            }
          if (h(35) < (wood ? 0.06 : 0.025)) add(DECOR.pebble, tx + h(36), ty + h(37), y, h(38) * 6.3, 0.8 + h(39), [0.66, 0.64, 0.6]);
          if (h(40) < (wood ? 0.1 : 0.025)) add(DECOR.bush, tx + 0.2 + h(41) * 0.6, ty + 0.2 + h(42) * 0.6, y, h(43) * 6.3, 0.7 + h(44) * 0.5, [0.36 + h(45) * 0.1, 0.56 + h(46) * 0.1, 0.26]);
        }
      lists.forEach((l, kind) => {
        if (l.length) out.push({ kind, x0, z0, data: new Float32Array(l) });
      });
    }
  return out;
}

/** a place some sea life keeps to: a middle, how far it roams, and a seed for its timing */
export type Spot = { x: number; z: number; r: number; s: number };
/** where the sea life of a map lives, worked out once from its coast */
export type Life = { ducks: Spot[]; herons: Spot[]; frogs: Spot[]; crabs: Spot[]; gulls: Spot[]; dolphins: Spot[]; whales: Spot[] };

/**
 * Where the sea life lives: duck families paddling in the shallows, herons standing at the water's edge,
 * frogs on lily pads in the shallows, crabs on the beaches, gulls wheeling over the coast, dolphins
 * in open water, and now and then a whale far out.
 */
export function lifeOf(f: Field): Life {
  useCoast(f.coast);
  const L: Life = { ducks: [], herons: [], frogs: [], crabs: [], gulls: [], dolphins: [], whales: [] };
  for (let ty = 0; ty < ROWS; ty++)
    for (let tx = 0; tx < COLS; tx++) {
      const x = tx + 0.5;
      const z = ty + 0.5;
      // (each kind of creature gets its own well-mixed pick, so the kinds are spread independently)
      const h = (k: number) => hash(tx * 131 + k * 7919, ty * 977 + k * 104729, k);
      const spot = (r: number): Spot => ({ x, z, r, s: h(70) });
      if (!f.land[ty * COLS + tx]) {
        const d = sample(f.coast.water, x, z);
        if (d >= 1.1 && d <= 2.6 && h(60) < 0.025) L.ducks.push(spot(Math.min(0.9, d - 0.6)));
        if (d >= 0.5 && d <= 0.85 && h(61) < 0.02) L.herons.push(spot(0));
        if (d >= 0.55 && d <= 1.4 && h(62) < 0.035) L.frogs.push(spot(0));
        if (d >= 4.5 && h(63) < 0.006) L.dolphins.push(spot(Math.min(3, d - 2.2)));
        if (d >= 7 && h(64) < 0.0015) L.whales.push(spot(Math.min(4, d - 4)));
      } else {
        const dl = sample(f.coast.land, x, z);
        if (dl <= 0.5 && h(65) < 0.08) {
          // on the sand near the waterline
          const [sx, sz] = seaward(x, z);
          L.crabs.push({ x: x + sx * 0.18, z: z + sz * 0.18, r: 0.22, s: h(70) });
        }
        if (dl <= 1.2 && h(66) < 0.012) L.gulls.push(spot(1.4 + h(67) * 1.2));
      }
    }
  return L;
}

