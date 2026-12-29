/**
 * The building pieces you can put up yourself (🔨 Build, then 🧱): stone footings and walls, timber floors, walls,
 * posts, beams, stairs and a thatched roof. Each is made of real parts like the town's houses (`Part.vol`), so it can
 * be cut open, and falls when what holds it goes. They join at their snap points (game/pieces.ts).
 *
 * Sizes: the grid is 2 m. A wall is 2 m long and 2.4 m tall and stands on the edge of a floor. A roof piece covers 2 m
 * of wall and climbs 1.9 m in toward the ridge, so two of them roof a house 4 m deep. Every piece stands on y = 0
 * (a footing reaches 1 m down into the ground), runs along x and, where it has an outside, shows it to +z.
 */
import { Tris, hex, rng } from "../farm/farm-scene";
import { built, M, type RGB } from "./kit";
import type { PieceDef, Snap } from "../game/pieces";

type V = [number, number, number];
const tris = () => new Tris(2, true);
const snap = (tag: Snap["tag"], x: number, y: number, z: number, out?: V): Snap => ({ tag, p: [x, y, z], ...(out ? { out } : {}) });
const EDGES: V[] = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]];
/** the snap points of something flat you stand on, 2 × 2 m, its top at `top`, its under side at `under` */
const deck = (top: number, under: number): Snap[] => [
  ...EDGES.map((o) => snap("edge", o[0] * 0.9, top, o[2] * 0.9, o)),
  ...[-0.9, 0.9].flatMap((x) => [-0.9, 0.9].map((z) => snap("corner", x, top, z))),
  snap("middle", 0, top, 0),
  ...[-1, 0, 1].flatMap((x) => [-1, 0, 1].filter((z) => x || z).map((z) => snap("rim", x, under, z))),
  ...EDGES.map((o) => snap("lip", o[0], top, o[2], o)),
];
const stoneCols = [M.stone, M.stoneA, M.stoneB, M.stoneC, M.stoneD];

// ───────────────────────── stone ─────────────────────────
function footing() {
  const t = tris(), r = rng(31);
  t.box(-0.93, -1, -0.93, 0.93, 0.22, 0.93, M.stoneD); // (the rubble it is filled with)
  for (let k = 0; k < 4; k++) {
    const y0 = -1 + k * 0.31, y1 = y0 + 0.3;
    for (const side of [0, 1, 2, 3]) {
      let a = -1 + (k % 2) * 0.14;
      if (k % 2) stone(side, -1, a, y0, y1);
      while (a < 0.99) { const a1 = Math.min(1, a + 0.34 + r() * 0.26); stone(side, a, a1, y0, y1); a = a1 + 0.012; }
    }
    function stone(side: number, a0: number, a1: number, y0: number, y1: number) {
      const c = stoneCols[(r() * stoneCols.length) | 0]!, d = 1 - r() * 0.02;
      if (side === 0) t.box(a0, y0, 0.86, a1, y1, d, c); else if (side === 1) t.box(a0, y0, -d, a1, y1, -0.86, c);
      else if (side === 2) t.box(0.86, y0, a0 * 0.86, d, y1, a1 * 0.86, c); else t.box(-d, y0, a0 * 0.86, -0.86, y1, a1 * 0.86, c);
    }
  }
  for (const [x, z, c] of [[-1, -1, M.stoneA], [0, -1, M.stone], [-1, 0, M.stoneC], [0, 0, M.stoneB]] as const) t.box(x + 0.006, 0.22, z + 0.006, x + 0.994, 0.3, z + 0.994, c);
  return built(t);
}
function stoneWall() {
  const t = tris(), r = rng(47);
  t.box(-0.99, 0, -0.13, 0.99, 2.38, 0.13, M.stoneD);
  for (let k = 0; k < 10; k++) {
    const y0 = k * 0.24, y1 = y0 + 0.228;
    let a = -1;
    while (a < 0.99) {
      let a1 = a + (a === -1 && k % 2 ? 0.2 : 0.3 + r() * 0.3);
      if (a1 > 0.82) a1 = 1;
      const c = stoneCols[(r() * stoneCols.length) | 0]!;
      t.box(a, y0, -0.2 + r() * 0.025, a1 - 0.012, y1, 0.2 - r() * 0.025, c);
      a = a1;
    }
  }
  t.box(-1, 2.34, -0.2, 1, 2.4, 0.2, M.stoneC); // a coping course to build on
  return built(t);
}

// ───────────────────────── timber ─────────────────────────
function floor() {
  const t = tris();
  for (const z of [-0.95, -0.32, 0.32, 0.95]) t.box(-0.9, 0, z - 0.05, 0.9, 0.12, z + 0.05, M.oak); // joists
  for (const x of [-1, 0.9]) t.box(x, 0, -1, x + 0.1, 0.12, 1, M.oakB); // the headers that carry them
  for (let i = 0; i < 10; i++) t.box(-1 + i * 0.2 + 0.004, 0.12, -1, -0.8 + i * 0.2 - 0.004, 0.2, 1, i % 3 === 0 ? M.plankB : i % 3 === 1 ? M.plank : M.floorA);
  return built(t);
}
/** a leaning timber in a wall's face, from (x0, y0) to (x1, y1) */
function lean(t: Tris, x0: number, y0: number, x1: number, y1: number, w: number, d: number, c: RGB) {
  const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L;
  t.obox([(x0 + x1) / 2, (y0 + y1) / 2, 0], [ux, uy, 0], [-uy, ux, 0], [0, 0, 1], [L / 2, w / 2, d / 2], c);
}
/** the frame of a 2 m wall: posts at both ends and a plate to build on (the sill: `plain` walls'; a doorway splits it) */
function frame(t: Tris, door = false) {
  if (door) { t.box(-1, 0, -0.1, -0.5, 0.14, 0.1, M.oakB); t.box(0.5, 0, -0.1, 1, 0.14, 0.1, M.oakB); } else t.box(-1, 0, -0.1, 1, 0.14, 0.1, M.oakB);
  for (const x of [-1, 0.86]) t.box(x, 0.14, -0.1, x + 0.14, 2.26, 0.1, M.oak);
  t.box(-1, 2.26, -0.1, 1, 2.4, 0.1, M.oakB);
}
function wall() {
  const t = tris();
  frame(t);
  t.box(-0.06, 0.14, -0.09, 0.06, 2.26, 0.09, M.oak);
  t.box(-0.86, 0.14, -0.06, -0.06, 2.26, 0.06, M.daub); t.box(0.06, 0.14, -0.06, 0.86, 2.26, 0.06, M.daubB);
  lean(t, -0.83, 0.17, -0.09, 1.3, 0.1, 0.16, M.oakC); lean(t, 0.83, 0.17, 0.09, 1.3, 0.1, 0.16, M.oakC); // braces
  t.box(-0.86, 1.3, -0.08, -0.06, 1.4, 0.08, M.oakC); t.box(0.06, 1.3, -0.08, 0.86, 1.4, 0.08, M.oakC); // rails
  return built(t);
}
function windowWall() {
  const t = tris(), green = hex("#47663f"), ledge = hex("#3a5434");
  frame(t);
  for (const x of [-0.55, 0.45]) t.box(x, 0.14, -0.1, x + 0.1, 2.26, 0.1, M.oak); // the window's own studs
  t.box(-0.45, 0.92, -0.1, 0.45, 1.0, 0.14, M.oakB); t.box(-0.45, 1.8, -0.1, 0.45, 1.9, 0.1, M.oakB); // sill and lintel
  t.box(-0.025, 1.0, -0.03, 0.025, 1.8, 0.03, M.oakC); t.box(-0.45, 1.38, -0.025, 0.45, 1.42, 0.025, M.oakC); // mullion and transom
  for (const [x0, x1] of [[-0.86, -0.55], [0.55, 0.86]] as const) t.box(x0, 0.14, -0.06, x1, 2.26, 0.06, M.daub);
  t.box(-0.45, 0.14, -0.06, 0.45, 0.92, 0.06, M.daubB); t.box(-0.45, 1.9, -0.06, 0.45, 2.26, 0.06, M.daubB);
  for (const s of [-1, 1]) { // shutters, folded back against the outside
    const x0 = s < 0 ? -0.99 : 0.55, x1 = s < 0 ? -0.55 : 0.99;
    t.box(x0, 1.0, 0.1, x1, 1.8, 0.13, green);
    for (const y of [1.1, 1.64]) t.box(x0 + 0.03, y, 0.13, x1 - 0.03, y + 0.07, 0.15, ledge);
    t.box(s < 0 ? -0.6 : 0.5, 1.16, 0.09, s < 0 ? -0.5 : 0.6, 1.2, 0.11, M.iron); t.box(s < 0 ? -0.6 : 0.5, 1.6, 0.09, s < 0 ? -0.5 : 0.6, 1.64, 0.11, M.iron); // hinges
  }
  return built(t);
}
/** where the door hangs in a door wall (its leaf is the world's, so it opens) */
export const DOORWAY = { p: [-0.5, 0, 0.04] as V, a: [1, 0, 0] as V, n: [0, 0, -1] as V, w: 1, h: 2.1, rgb: hex("#6e4a2e") };
function doorWall() {
  const t = tris();
  frame(t, true);
  for (const x of [-0.62, 0.5]) t.box(x, 0.14, -0.1, x + 0.12, 2.26, 0.1, M.oak); // door posts
  t.box(-0.5, 2.1, -0.1, 0.5, 2.22, 0.1, M.oakB); // lintel
  t.box(-0.86, 0.14, -0.06, -0.62, 2.26, 0.06, M.daub); t.box(0.62, 0.14, -0.06, 0.86, 2.26, 0.06, M.daub);
  t.box(-0.5, 2.22, -0.06, 0.5, 2.26, 0.06, M.daubB);
  return built(t, { doors: [DOORWAY] });
}
/**
 * Half a gable: the triangle under one slope of the roof, on top of a side wall. It rises toward +x, where the ridge
 * is; turned about, it is the other half.
 */
function gable() {
  const t = tris(), P = 0.75, at = (x: number) => Math.max(0, (x + 0.9) * P);
  t.box(-1, 0, -0.09, 1, 0.09, 0.09, M.oakB); // its sill on the wall
  for (let x = -0.76, i = 0; x < 0.86; x += 0.19, i++) t.box(x, 0.09, -0.05, Math.min(0.86, x + 0.184), at(x + 0.095) - 0.02, 0.05, i % 2 ? M.plank : M.plankB); // weatherboards, stood upright
  t.box(0.86, 0.09, -0.08, 1, at(0.93), 0.08, M.oak); // the post under the ridge
  lean(t, -0.92, 0.03, 0.97, at(0.97) - 0.04, 0.09, 0.18, M.oakB); // the rafter along its top
  return built(t);
}
/**
 * One slope of a thatched roof, 2 m along the wall: rafters from the wall's head up to the ridge (and down past the
 * wall as an eave), battens across them and straw in courses. Its eave rests on a wall at z = 0.95, y = 0; the ridge
 * is at z = -0.95.
 */
function roof() {
  const t = tris(), P = 0.75, c = 1 / Math.hypot(1, P);
  const s: V = [0, -P * c, c], n: V = [0, c, P * c]; // down the slope, and out of it
  /** a slab lying on the slope: along x from x0 to x1, from z0 to z1 on the level, its under side `up` off the rafters' */
  const slab = (x0: number, x1: number, z0: number, z1: number, up: number, th: number, col: RGB) => {
    const z = (z0 + z1) / 2, y = (0.95 - z) * P, off = up + th / 2;
    t.obox([(x0 + x1) / 2, y + n[1] * off, z + n[2] * off], [1, 0, 0], s, n, [(x1 - x0) / 2, (z1 - z0) / 2 / c, th / 2], col);
  };
  for (const x of [-0.99, -0.05, 0.89]) slab(x, x + 0.1, -0.95, 1.27, 0, 0.12, M.oak); // rafters
  for (const z of [-0.82, -0.3, 0.22, 0.74, 1.18]) slab(-1, 1, z - 0.03, z + 0.03, 0.12, 0.045, M.oakC); // battens
  const straw = [M.thatchA, M.thatchB, M.thatchC], r = rng(59);
  for (let k = 0; k < 4; k++) {
    const z1 = 1.34 - k * 0.55, z0 = Math.max(-0.95, z1 - 0.66);
    for (let x = -1, i = 0; x < 0.99; i++) { const x1 = i === 2 ? 1 : x + 0.56 + r() * 0.2; slab(x, x1, z0, z1, 0.16 + (k % 2) * 0.012, 0.13 - r() * 0.012, straw[(r() * 3) | 0]!); x = x1; }
    slab(-1, 1, z1 - 0.07, z1 - 0.01, 0.155, 0.11, M.thatchD); // the shadow under each course's foot
  }
  t.cylinder("x", 0, 1.425 + 0.2 * Math.hypot(1, P), -0.93, 0.12, 2, 8, M.thatchD, M.thatchC); // half the ridge's roll
  return built(t);
}
function post() {
  const t = tris();
  t.box(-0.13, 0, -0.13, 0.13, 0.1, 0.13, M.stoneA); // a stone to keep its foot dry
  t.box(-0.09, 0.1, -0.09, 0.09, 2.28, 0.09, M.oak);
  t.box(-0.15, 2.28, -0.15, 0.15, 2.4, 0.15, M.oakB); // its head, to carry what is laid on it
  return built(t);
}
function beam() {
  const t = tris();
  t.box(-1, 0, -0.1, 1, 0.2, 0.1, M.oakB);
  for (const x of [-0.9, 0.86]) t.box(x, 0.03, -0.115, x + 0.04, 0.17, 0.115, M.iron); // straps
  return built(t);
}
/** half a storey of stairs: 2 m along, 1.3 m up toward -z */
function stairs() {
  const t = tris(), rise = 1.3, n = 6;
  const L = Math.hypot(2, rise), dir: V = [0, rise / L, -2 / L], up: V = [0, 2 / L, rise / L];
  // strings, from just clear of the floor to the head of the flight
  for (const x of [-0.56, 0.56]) t.obox([x, (rise * 0.8675) / 2 - 0.08 + rise * 0.1325, -0.1325], [1, 0, 0], dir, up, [0.04, (L * 0.8675) / 2, 0.11], M.oakB);
  t.box(-0.6, 0, 0.92, 0.6, 0.15, 1, M.oakB); // the riser it starts on
  for (let k = 0; k < n; k++) {
    const y = ((k + 1) * rise) / n, z1 = 1 - (k * 2) / n;
    t.box(-0.6, y - 0.07, z1 - 2 / n - 0.03, 0.6, y, z1, k % 2 ? M.plank : M.floorA);
  }
  return built(t);
}

export const PIECES: readonly PieceDef[] = [
  { id: "footing", name: "Stone footing", icon: "🪨", cost: { Stone: 6 }, make: footing, rest: -0.2, deep: 1,
    snaps: [...deck(0.3, 0.1)] },
  { id: "floor", name: "Timber floor", icon: "🟫", cost: { Planks: 4 }, make: floor, rest: -0.05,
    snaps: [...deck(0.2, 0), ...EDGES.map((o) => snap("seat", o[0] * 0.9, 0, o[2] * 0.9)), ...[-0.9, 0.9].flatMap((x) => [-0.9, 0.9].map((z) => snap("seat", x, 0, z)))] },
  { id: "wall", name: "Timber wall", icon: "🧱", cost: { Wood: 4 }, make: wall, rest: -0.05,
    snaps: [snap("foot", 0, 0, 0), snap("head", 0, 2.4, 0, [0, 0, 1]), ...[-1, 1].flatMap((x) => [snap("end", x, 0, 0), snap("end", x, 2.4, 0)]), snap("capital", -0.9, 2.4, 0), snap("capital", 0.9, 2.4, 0)] },
  { id: "window", name: "Window wall", icon: "🖼️", cost: { Wood: 4, Planks: 1 }, make: windowWall, rest: -0.05, like: "wall", snaps: [] },
  { id: "door", name: "Door wall", icon: "🚪", cost: { Wood: 4, Planks: 3 }, make: doorWall, rest: -0.05, like: "wall", door: DOORWAY, snaps: [] },
  { id: "stonewall", name: "Stone wall", icon: "🏰", cost: { Stone: 8 }, make: stoneWall, rest: -0.05, like: "wall", snaps: [] },
  { id: "gable", name: "Half gable", icon: "📐", cost: { Wood: 2 }, make: gable, rest: -0.02,
    snaps: [snap("foot", 0, 0, 0), snap("end", -1, 0, 0), snap("end", 1, 0, 0)], turns: "toward" },
  { id: "roof", name: "Thatched roof", icon: "🛖", cost: { Wood: 2, Hay: 6 }, make: roof, rest: -0.02,
    snaps: [...[-1, 0, 1].map((x) => snap("eave", x, 0, 0.95)), ...[-1, 0, 1].map((x) => snap("ridge", x, 1.425, -0.95))] },
  { id: "post", name: "Post", icon: "🪧", cost: { Wood: 1 }, make: post, rest: -0.05,
    snaps: [snap("post", 0, 0, 0), snap("capital", 0, 2.4, 0)] },
  { id: "beam", name: "Beam", icon: "🪵", cost: { Wood: 1 }, make: beam, rest: -0.02,
    snaps: [snap("beamend", -1, 0, 0), snap("beamend", 1, 0, 0), snap("head", 0, 0.2, 0, [0, 0, 1])] },
  { id: "stairs", name: "Stairs", icon: "🪜", cost: { Planks: 4 }, make: stairs, rest: -0.05,
    snaps: [snap("stairfoot", 0, 0, 1), snap("stairhead", 0, 1.3, -1, [0, 0, -1])] },
];
