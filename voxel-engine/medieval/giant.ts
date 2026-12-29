/**
 * What the giants built (or so they say at Aldermere): a wall of stones too big for people, with a walk along the top and a
 * gate under one stone, and the face of the hill where it was cut away behind the jarl's hall (castle.ts is the plan).
 *
 * A run of wall lies along x with its outside to +z; the gate faces +z; a length of cliff faces +z with the hill
 * behind it (-z). Each stands on y = 0.
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { M, built, pick, type RGB } from "./kit";
import { CARVE, beam, carving, crossedBoards, turf } from "./longhouse";
import { GATE } from "./masonry";

type V3 = [number, number, number];
/** how high the wall's walk is, and half as thick as this */
export const RAMPART = { walk: 6, half: 1.3 };
/** the gate: half the way through, how high that is, half the width of the whole of it */
export const GATEWAY = { ...GATE, hx: 5.6 };
const STONE: readonly RGB[] = [M.stone, M.stoneB, M.stoneD, M.stone, M.stoneA];
export const CRAG: readonly RGB[] = [hex("#6e6456"), hex("#5d5448"), hex("#7a6f5e"), hex("#656055"), hex("#544f47")];
const MOSS: readonly RGB[] = [hex("#5f7a38"), hex("#6f8a40"), hex("#4f6a32")], SOIL: readonly RGB[] = [hex("#6a4a2e"), hex("#5b4028"), hex("#765536")];

/** a great stone, not quite square to anything */
export function boulder(t: Tris, c: V3, hx: number, hy: number, hz: number, r: () => number, col: RGB, lean = 0.05) {
  const ay = (r() - 0.5) * lean * 2, ax = (r() - 0.5) * lean, az = (r() - 0.5) * lean;
  const turn = (v: V3): V3 => {
    let [x, y, z] = v;
    [x, y] = [x * Math.cos(az) - y * Math.sin(az), x * Math.sin(az) + y * Math.cos(az)];
    [y, z] = [y * Math.cos(ax) - z * Math.sin(ax), y * Math.sin(ax) + z * Math.cos(ax)];
    return [x * Math.cos(ay) + z * Math.sin(ay), y, -x * Math.sin(ay) + z * Math.cos(ay)];
  };
  t.obox(c, turn([1, 0, 0]), turn([0, 1, 0]), turn([0, 0, 1]), [hx, hy, hz], col);
}
/** courses of great stones along x from a0 to a1, z0..z1 thick, up to `top` */
function courses(t: Tris, r: () => number, a0: number, a1: number, z0: number, z1: number, y0: number, top: number) {
  for (let y = y0, k = 0; y < top - 0.05; k++) {
    let h = (k === 0 ? 2.2 - y0 : 1.15) + r() * 0.5; if (top - y - h < 0.7) h = top - y;
    for (let a = a0; a < a1 - 0.05;) {
      let b = a + (k === 0 ? 1.9 : 1.3) + r() * (k === 0 ? 1.8 : 1.4); if (a1 - b < 0.8) b = a1;
      boulder(t, [(a + b) / 2, y + h / 2, (z0 + z1) / 2], (b - a) / 2 - 0.015, h / 2 - 0.01, (z1 - z0) / 2 - 0.08 + r() * 0.1, r, pick(r, STONE), 0.03);
      a = b;
    }
    y += h;
  }
}
/** the flags of the walk, and the breast-high stones along its outer edge */
function walkTop(t: Tris, r: () => number, a0: number, a1: number, lift: number) {
  const W = RAMPART.walk + lift, h = RAMPART.half;
  for (let a = a0; a < a1 - 0.05; a += 1.1) t.box(a, W - 0.3, -h, Math.min(a1, a + 1.1), W, h, pick(r, [M.stoneA, M.stoneB, M.stoneC, M.stone]));
  t.box(a0, W, h - 0.42, a1, W + 0.55, h + 0.02, M.stone);
  for (let a = a0 + 0.3; a < a1 - 0.8; a += 1.9) boulder(t, [a + 0.5, W + 1.0, h - 0.22], 0.52, 0.48, 0.3, r, pick(r, STONE), 0.08);
}
/** a straight run of the wall, `len` long; `lift` a few millimetres, so two runs meeting at a corner don't share a plane */
export function rampart(len: number, seed: number, lift = 0): Part[] {
  const r = rng(seed), t = new Tris(2, true), L = len / 2, h = RAMPART.half;
  courses(t, r, -L, L, -h, h, -1.6, RAMPART.walk - 0.3 + lift);
  walkTop(t, r, -L, L, lift);
  return built(t);
}

/** the gate: two piers of great stones, one stone laid across them that the walk goes over, two standing stones before it */
export function giantGate(): Part[] {
  const r = rng(733), t = new Tris(2, true), h = RAMPART.half, { way, arch, hx } = GATEWAY, W = RAMPART.walk;
  for (const e of [-1, 1]) {
    courses(t, r, e < 0 ? -hx : way, e < 0 ? -way : hx, -h, h, -1.6, arch);
    // the standing stone, taller than the wall, carved on its face
    boulder(t, [e * 3.7, 3.7, h + 0.55], 0.95, 4.5, 0.55, r, M.stoneB, 0.025);
    carving(t, [e * 3.7, 0.7, h + 1.12], [e * 3.7, 7.6, h + 1.12], 0.75, [0, 0, 1], M.stoneC, CARVE.gold);
    // the oak leaves, standing open against the piers inside
    for (let k = 0; k < 6; k++) t.box(e * (way + 0.03 + k * 0.38), 0, -h - 0.22, e * (way + 0.39 + k * 0.38), arch - 0.12 - k * 0.04, -h - 0.1, k % 2 ? M.oak : M.oakC);
    for (const y of [0.8, 3.3]) t.box(e * (way + 0.05), y, -h - 0.26, e * (way + 2.2), y + 0.14, -h - 0.22, M.iron);
  }
  // the lintel
  boulder(t, [0, arch + 0.66, 0], hx - 0.02, 0.66, h + 0.14, r, M.stone, 0.004);
  for (let a = -way - 0.2; a < way + 0.2; a += 0.6) t.box(a, arch - 0.06, h - 0.1, a + 0.42, arch + 0.02, h + 0.1, M.stoneD);
  carving(t, [-2.6, arch + 0.66, h + 0.18], [2.6, arch + 0.66, h + 0.18], 0.62, [0, 0, 1], M.stoneC, CARVE.gold);
  walkTop(t, r, -hx, hx, 0.006);
  // the guard room over the gate: posts, a low plank front with slits to see out of, a turf roof you walk under
  const R = { t, ridge: "x" as const, ha: 2.7, hs: 1.3, Yw: W + 2.55, p: 0.8 };
  for (const x of [-2.6, 2.6]) for (const z of [-1.12, 0.74]) t.box(x - 0.11, W, z - 0.11, x + 0.11, R.Yw, z + 0.11, M.oak);
  for (const z of [-1.12, 0.74]) t.box(-2.75, R.Yw - 0.2, z - 0.1, 2.75, R.Yw, z + 0.1, CARVE.red);
  for (let x = -2.5, k = 0; x < 2.49; x += 0.31, k++) if (k % 5 !== 2) t.box(x, W + 0.5, 0.79, Math.min(2.5, x + 0.29), W + 1.75, 0.87, k % 2 ? M.oakC : M.plankB);
  t.box(-2.5, W + 1.75, 0.76, 2.5, W + 1.87, 0.9, M.oakB);
  for (const z of [-1.12, 0.74]) t.box(-2.75, R.Yw - 0.02, z - 0.07, 2.75, R.Yw + (R.hs - Math.abs(z)) * R.p + 0.06, z + 0.07, M.oakB); // the plates the rafters rest on
  turf(R, r, 0.28, 0.25);
  for (const e of [-1, 1]) crossedBoards(t, "x", e * 3.0, e, R.hs, R.Yw, R.p, 0.28, 0.16, M.oakC, 0.36, false);
  // a watch horn hung on a post
  t.cone(2.45, W + 1.5, 0.76, 0.08, 0.4, 8, M.cream); t.box(2.43, W + 1.88, 0.74, 2.51, W + 1.96, 0.78, M.iron);
  // the winch for the portcullis
  for (const e of [-1, 1]) t.box(e * 1.25 - 0.1, W, -0.72, e * 1.25 + 0.1, W + 1.0, -0.5, M.oak);
  t.cylinder("x", 0, W + 0.78, -0.61, 0.2, 2.4, 10, M.oakC, M.iron); t.cylinder("x", 0, W + 0.78, -0.61, 0.24, 1.0, 10, M.iron);
  t.box(1.15, W + 0.75, -0.64, 1.48, W + 0.81, -0.58, M.iron);
  beam(t, [1.45, W + 0.78, -0.61], [1.45, W + 1.2, -0.61], 0.07, 0.07, M.iron);
  return built(t, { lights: [{ p: [0, W + 2.2, -0.2], box: [-3, W, -1.5, 3, W + 4, 1.5], k: 2.2, night: true, glass: 0.1 }] });
}

/**
 * The face of the cut hill: crags `len` along x and `high`, and a row of stones along the top so you don't walk off it.
 * `flat`: stretches (in its own x) where the crags lie flat to the face, for a ladder. `open`: stretches where they
 * only start higher up (x0, x1, from how high), over a door cut into the rock. `gap`: stretches with no stones at the top.
 */
export function crag(len: number, high: number, seed: number, o: { flat?: readonly (readonly [number, number])[]; open?: readonly (readonly [number, number, number])[]; gap?: readonly (readonly [number, number])[]; brink?: boolean } = {}): Part[] {
  const r = rng(seed), t = new Tris(2, true), L = len / 2, open = o.open ?? [];
  const edges = [...open.flatMap(([x0, x1]) => [x0, x1]), L].sort((a, b) => a - b);
  for (let a = -L; a < L - 0.1;) {
    const next = edges.find((e) => e > a + 0.01) ?? L;
    let w = 1.8 + r() * 1.8; if (next - a - w < 1.2) w = next - a;
    const flat = (o.flat ?? []).some(([x0, x1]) => a + w > x0 && a < x1), over = open.find(([x0, x1]) => a + w / 2 > x0 && a + w / 2 < x1);
    for (let y = over ? over[2] : -0.8; y < high - 0.05;) {
      let q = 1.7 + r() * 2.6; if (high - y - q < 1.2) q = high - y;
      const deep = flat ? 0.55 : 0.8 + r() * 0.55, out = flat ? -0.12 : r() * 0.45 - (y / high) * 0.45;
      const still = flat || (over && y === over[2]);
      boulder(t, [a + w / 2, y + q / 2, out - 0.1], w / 2 + (over ? 0 : 0.06), q / 2 + 0.04, deep, r, pick(r, CRAG), still ? 0.02 : 0.3);
      // ledges: moss where the rain sits, a split in the rock
      if (!flat && y + q < high - 1.4 && r() < 0.3) { const m = 0.3 + r() * 0.5; boulder(t, [a + w / 2 + (r() - 0.5) * (w - m), y + q - 0.02, out - 0.1 + deep * 0.8], m / 2, 0.09 + r() * 0.08, 0.3, r, pick(r, MOSS), 0.15); }
      if (!flat && !over && r() < 0.35) boulder(t, [a + w * r(), y + q * 0.5, out - 0.1 + deep], 0.08 + r() * 0.08, q * (0.25 + r() * 0.2), 0.07, r, CRAG[4]!, 0.25);
      y += q;
    }
    a += w;
  }
  // the cut through the hill's skin: a band of earth under the grass, and the turf hanging over the edge
  const notch = (x0: number, x1: number) => open.some(([p, q, from]) => from >= high && x1 > p && x0 < q);
  for (let a = -L; a < L - 0.05;) {
    let b = Math.min(L, a + 0.7 + r() * 0.8); for (const e of edges) if (a < e - 0.01 && b > e) b = e;
    if (!notch(a + 0.02, b - 0.02)) {
      const flat = (o.flat ?? []).some(([x0, x1]) => b > x0 && a < x1), z = flat ? 0.34 : 0.55 + r() * 0.3;
      t.box(a, high - 0.75 - r() * 0.35, -0.9, b, high - 0.16, z, pick(r, SOIL));
      t.box(a, high - 0.18, -1.0, b, high + 0.03 + r() * 0.05, z + 0.12, pick(r, MOSS));
      if (!flat && r() < 0.5) t.box(a + 0.1, high - 0.7 - r() * 0.5, z, a + 0.1 + 0.2 + r() * 0.3, high - 0.1, z + 0.1, pick(r, MOSS));
      for (let k = 0; k < 3; k++) t.cone(a + r() * (b - a), high, z - r() * 0.8, 0.07, 0.14 + r() * 0.18, 3, pick(r, MOSS));
    }
    a = b;
  }
  const clear = [...(o.flat ?? []), ...(o.gap ?? [])];
  if (o.brink !== false) for (let a = -L + 0.4; a < L - 0.3;) { const w = 0.9 + r() * 0.8; if (!clear.some(([x0, x1]) => a + w > x0 && a < x1)) boulder(t, [a + w / 2, high + 0.42, -0.9], w / 2, 0.45 + r() * 0.15, 0.35, r, pick(r, CRAG), 0.12); a += w + 0.02; }
  return built(t);
}

/** a ladder `high` tall, facing +z */
export function ladder(high: number): Part[] {
  const t = new Tris(2, true);
  for (const e of [-1, 1]) t.box(e * 0.34 - 0.05, -0.1, -0.05, e * 0.34 + 0.05, high + 1.0, 0.05, M.oak);
  for (let y = 0.3; y < high; y += 0.34) t.box(-0.34, y, -0.035, 0.34, y + 0.07, 0.035, M.oakC);
  return built(t);
}

/** the beacon on the cliff top: a cairn with an iron basket of fire, and a flag beside it */
export function beacon(): Part[] {
  const r = rng(739), t = new Tris(2, true);
  for (let k = 0; k < 4; k++) boulder(t, [0, 0.35 + k * 0.62, 0], 1.25 - k * 0.2, 0.34, 1.25 - k * 0.2, r, pick(r, CRAG), 0.1);
  t.cylinder("y", 0, 2.75, 0, 0.1, 0.5, 6, M.iron); t.cylinder("y", 0, 3.1, 0, 0.55, 0.24, 10, M.iron);
  for (let k = 0; k < 8; k++) t.cone((r() - 0.5) * 0.6, 3.16, (r() - 0.5) * 0.6, 0.16, 0.4 + r() * 0.6, 5, k % 2 ? hex("#ff9a3c") : hex("#ffcf6a"));
  t.cylinder("y", 1.9, 2.4, 0, 0.07, 4.8, 6, M.oak);
  for (let k = 0; k < 4; k++) t.box(1.96 + k * 0.4, 3.4 + k * 0.05, -0.02, 1.96 + (k + 1) * 0.4, 4.7 - k * 0.05, 0.02, k % 2 ? M.gold : M.blue);
  return built(t, { lights: [{ p: [0, 3.6, 0], box: [-6, 0, -6, 6, 7, 6], k: 3, night: true, glass: 0.1 }] });
}

/** a pole on the wall with a long pennant flying from it */
export function flagPole(): Part[] {
  const t = new Tris(2, true);
  t.cylinder("y", 0, 1.7, 0, 0.055, 3.4, 6, M.oak); t.ellipsoid(0, 3.45, 0, 0.08, 0.08, 0.08, 0, 6, () => M.gold);
  const wave = (k: number) => Math.sin(k * 1.6) * 0.05;
  for (let k = 0; k < 5; k++) {
    const dz = wave(k + 1) - wave(k), len = Math.hypot(0.34, dz), u = [0.34 / len, 0, dz / len] as const;
    t.obox([0.04 + (k + 0.5) * 0.34, 2.935 + k * 0.01, (wave(k) + wave(k + 1)) / 2], u, [0, 1, 0], [-u[2], 0, u[0]], [len / 2 + 0.006, 0.385 - k * 0.06, 0.012], k % 2 ? M.gold : M.red);
  }
  return built(t);
}
