/**
 * What stands at every island's main dock: the boathouse, where you call your boats to the dock to load them, and the
 * ferry stand, where the captain waits (game/ferry.ts). Each island says where they go (`Layout.boathouse`,
 * `Layout.ferry`), and `dockside` adds them to its kinds.
 *
 *  - Boathouse (3.6 x 4 m): blue boards on a frame, white trim, a terracotta roof. The front (+z) has an open doorway,
 *    a counter under a propped shutter with the bell you ring, and its name over them; the back is open to the water, with a
 *    slip running down. Beside a jetty it stands on piles over the water.
 *  - Ferry stand (2.4 x 1.3 m): a striped awning on four posts over a counter, a painted chart of the islands on
 *    the back wall, its name on a board, a bell and a lantern.
 *
 * Both stand on y = 0 with their front to +z. Touching parts of different colours are set 3 mm or more apart in depth.
 */
import { Tris, hex, type Part } from "../../farm/farm-scene";
import { LAMP_NIGHT, type Fit } from "../../farm/fittings";
import { cullCovered } from "../../farm/structures";
import type { Layout } from "../../game/layout";
import type { KindList } from "./kit";

type RGB = readonly [number, number, number];
const C = {
  board: hex("#4d8292"), boardB: hex("#437483"), trim: hex("#efe8d6"), frame: hex("#7a5a3e"), floor: hex("#a68660"), floorB: hex("#94744f"),
  tile: [hex("#c4633a"), hex("#b0522f"), hex("#d27749")] as RGB[], ridge: hex("#a2492b"), pile: hex("#5e4a36"), iron: hex("#2b2a29"), brass: hex("#d2a546"),
  red: hex("#b8432f"), rope: hex("#c9b48a"), sea: hex("#6fb0bd"), land: hex("#d9c98a"), ink: hex("#26384a"), oar: hex("#c69a62"),
};

/** 3 x 5 letters, a row a number (its bits from left to right) */
const FONT: Record<string, number[]> = { F: [7, 4, 6, 4, 4], E: [7, 4, 6, 4, 7], R: [6, 5, 6, 5, 5], Y: [5, 5, 2, 2, 2], B: [6, 5, 6, 5, 6], O: [7, 5, 5, 5, 7], A: [2, 5, 7, 5, 5], T: [7, 2, 2, 2, 2], S: [7, 4, 7, 1, 7], G: [7, 4, 5, 5, 7], D: [6, 5, 5, 5, 6] };
/** a word on a board facing +z, centred on x, each pixel `s` metres, standing 12 mm off the board */
function word(t: Tris, text: string, x: number, y: number, z: number, s: number, c: RGB) {
  const w = (text.length * 4 - 1) * s;
  [...text].forEach((ch, n) => FONT[ch]!.forEach((bits, r) => {
    for (let k = 0; k < 3; ) {
      if (!(bits & (4 >> k))) { k++; continue; }
      let e = k; while (e < 3 && bits & (4 >> e)) e++;
      const x0 = x - w / 2 + (n * 4 + k) * s, y1 = y + (2.5 - r) * s;
      t.box(x0, y1 - s, z, x0 + (e - k) * s, y1, z + 0.012, c); k = e;
    }
  }));
}
/** a brass bell on an iron bracket reaching out to +z from (x, y, z) */
function bell(t: Tris, x: number, y: number, z: number) {
  t.box(x - 0.015, y, z, x + 0.015, y + 0.03, z + 0.24, C.iron); t.box(x - 0.012, y - 0.07, z + 0.17, x + 0.012, y, z + 0.194, C.iron);
  t.tube([x, y - 0.07, z + 0.182], [x, y - 0.24, z + 0.182], 0.05, 0.1, 8, C.brass); t.box(x - 0.012, y - 0.4, z + 0.17, x + 0.012, y - 0.24, z + 0.194, C.rope);
}
/** a lantern hung at (x, y, z), lit at night, and its light */
function lantern(t: Tris, x: number, y: number, z: number): Fit {
  t.box(x - 0.1, y + 0.13, z - 0.1, x + 0.1, y + 0.17, z + 0.1, C.iron); t.box(x - 0.075, y - 0.13, z - 0.075, x + 0.075, y + 0.13, z + 0.075, LAMP_NIGHT);
  t.box(x - 0.09, y - 0.17, z - 0.09, x + 0.09, y - 0.13, z + 0.09, C.iron); t.box(x - 0.01, y + 0.17, z - 0.01, x + 0.01, y + 0.3, z + 0.01, C.iron);
  return { lights: [{ p: [x, y, z], box: [x - 7, y - 4, z - 7, x + 7, y + 2, z + 7], k: 3.6, night: true }] };
}
const done = (t: Tris, fit?: Fit): Part[] => { cullCovered(t); return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, ...(fit ? { fit } : {}) }]; };

export const HOUSE = { hx: 1.8, hz: 2.0 };
export function boathouse(): Part[] {
  const t = new Tris(2, true), { hx, hz } = HOUSE, h = 2.35, rise = 0.95, th = 0.07, F = 0.06;
  const top = (x: number) => h + rise * (1 - Math.abs(x) / hx); // (the underside of the roof: the ridge runs along z)
  for (let i = 0; i < 9; i++) { const a = -hx + (i * 2 * hx) / 9; t.box(a + 0.004, 0, -hz, a + (2 * hx) / 9 - 0.004, F, hz, i % 3 ? C.floor : C.floorB); }
  // the side walls, board by board, and the gables over the front and the open back
  for (const sg of [-1, 1]) for (let i = 0; i < 12; i++) { const a = -hz + 0.05 + (i * (2 * hz - 0.1)) / 12, x = sg * (hx - th / 2); t.box(x - th / 2, F, a, x + th / 2, h, a + (2 * hz - 0.1) / 12, i % 2 ? C.board : C.boardB); }
  const door: [number, number] = [-1.45, -0.15], win: [number, number] = [0.3, 1.5], n = 12, bw = (2 * hx - 2 * th) / n;
  for (let i = 0; i < n; i++) {
    const a = -hx + th + i * bw, b = a + bw, m = (a + b) / 2, y1 = Math.min(top(a), top(b)) - 0.02, c = i % 2 ? C.board : C.boardB;
    const cut = (z0: number, z1: number, y0: number) => { if (y1 > y0) t.box(a, y0, z0, b, y1, z1, c); };
    const inDoor = m > door[0] && m < door[1], inWin = m > win[0] && m < win[1];
    cut(hz - th, hz, inDoor ? 2.13 : inWin ? 1.93 : F);
    if (inWin) t.box(a, F, hz - th, b, 0.97, hz, c);
    cut(-hz, -hz + th, 2.24);
  }
  // corner posts, the door's and the counter's frames, the beam over the back
  for (const x of [-1, 1]) for (const z of [-1, 1]) t.box(x * hx - 0.06, 0, z * hz - 0.06, x * hx + 0.06, h - 0.02, z * hz + 0.06, C.trim);
  for (const x of door) t.box(x - 0.05, F, hz - th - 0.02, x + 0.05, 2.1, hz + 0.02, C.trim);
  t.box(door[0] - 0.1, 2.1, hz - th - 0.025, door[1] + 0.1, 2.2, hz + 0.025, C.trim);
  for (const x of win) t.box(x - 0.04, 1.0, hz - th - 0.02, x + 0.04, 1.95, hz + 0.02, C.trim);
  t.box(win[0] - 0.1, 0.94, hz - 0.28, win[1] + 0.1, 1.0, hz + 0.26, C.floor); // the counter
  t.obox([(win[0] + win[1]) / 2, 2.0, hz + 0.3], [1, 0, 0], [0, 0.94, -0.34], [0, 0.34, 0.94], [0.62, 0.02, 0.32], C.trim); // the shutter, propped up
  for (const x of win) t.obox([x, 1.72, hz + 0.27], [0, 0.72, 0.69], [1, 0, 0], [0, -0.69, 0.72], [0.36, 0.012, 0.012], C.iron);
  t.box(-hx + 0.06, 2.2, -hz - 0.01, hx - 0.06, 2.32, -hz + th + 0.01, C.trim);
  // the roof: laths of tiles from the eaves to the ridge
  const L = Math.hypot(hx, rise), ux = hx / L, uy = rise / L, rows = 6, len = L + 0.32;
  for (const sg of [-1, 1]) for (let i = 0; i < rows; i++) for (let k = 0; k < 5; k++) {
    const s = ((i + 0.5) * len) / rows, z = -hz - 0.3 + ((k + 0.5) * (2 * hz + 0.6)) / 5, lift = 0.07 + (rows - 1 - i) * 0.003 + (k % 2) * 0.006;
    t.obox([sg * (s * ux + uy * lift), h + rise - s * uy + ux * lift, z], [sg * ux, -uy, 0], [sg * uy, ux, 0], [0, 0, 1], [len / rows / 2 + 0.02, 0.045, (2 * hz + 0.6) / 10 - 0.004 - (i % 2) * 0.005], C.tile[(i * 2 + k + (sg > 0 ? 1 : 0)) % 3]!);
  }
  t.cylinder("z", 0, h + rise + 0.12, 0, 0.09, 2 * hz + 0.64, 6, C.ridge);
  for (const z of [-hz - 0.27, hz + 0.27]) for (const sg of [-1, 1]) t.obox([sg * (len / 2) * ux, h + rise - (len / 2) * uy - 0.02, z], [sg * ux, -uy, 0], [sg * uy, ux, 0], [0, 0, 1], [len / 2, 0.05, 0.02], C.trim); // the barge boards
  // its name, the bell, a lantern
  t.box(-0.95, 2.36, hz + 0.004, 0.95, 2.8, hz + 0.04, C.trim); word(t, "BOATS", 0, 2.58, hz + 0.04, 0.066, C.ink);
  bell(t, 0.08, 1.85, hz + 0.004);
  t.box(1.63, 2.1, hz + 0.062, 1.67, 2.13, hz + 0.3, C.iron);
  const fit = lantern(t, 1.65, 1.8, hz + 0.26);
  // oars on one side, a life ring on the other, floats and a coil of rope inside
  for (const [k, y] of [[0, 1.3], [1, 1.6]] as const) { t.box(hx + 0.03, y, -1.5, hx + 0.07, y + 0.04, 1.1, C.oar); t.box(hx + 0.035, y - 0.05, 1.1, hx + 0.065, y + 0.09, 1.55, k ? C.red : C.trim); }
  for (const z of [-0.9, 0.6]) t.box(hx, 1.22, z - 0.03, hx + 0.09, 1.72, z + 0.03, C.frame);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, b = ((i + 1) * Math.PI) / 4; t.tube([-hx - 0.06, 1.45 + 0.27 * Math.sin(a), 0.27 * Math.cos(a)], [-hx - 0.06, 1.45 + 0.27 * Math.sin(b), 0.27 * Math.cos(b)], i % 2 ? 0.06 : 0.054, i % 2 ? 0.06 : 0.054, 5, i % 2 ? C.red : C.trim); }
  t.box(0.5, F, 0.6, 1.66, 0.5, 1.4, C.frame); t.box(0.46, 0.5, 0.56, 1.68, 0.55, 1.44, C.floor);
  t.cylinder("y", 1.3, 0.65, 1.0, 0.2, 0.2, 8, C.rope); t.ellipsoid(0.8, 0.68, 1.0, 0.13, 0.13, 0.13, 0, 6, () => C.red);
  return done(t, fit);
}
/** what holds a boathouse up over the water: piles, a platform's edge, and the slip down from its open back */
export function boathousePiles(): Part[] {
  const t = new Tris(2, true), { hx, hz } = HOUSE;
  for (const x of [-hx + 0.2, hx - 0.2]) for (const z of [-hz + 0.15, 0, hz - 0.15]) t.cylinder("y", x, -1.55, z, 0.12, 2.7, 7, C.pile);
  for (const z of [-hz + 0.15, 0, hz - 0.15]) t.box(-hx - 0.05, -0.2, z - 0.07, hx + 0.05, -0.004, z + 0.07, C.pile);
  for (let i = 0; i < 6; i++) t.obox([-0.9 + i * 0.36, -0.42, -hz - 0.75], [1, 0, 0], [0, 0.88, -0.48], [0, 0.48, 0.88], [0.17, 0.03, 0.88], i % 2 ? C.floor : C.floorB);
  return done(t);
}

/** a trader's warehouse (3.4 x 2.8 m, front to +z): rubble below and limewash above, a tiled roof, two barred doors on a stone
 * sill, a hoist over them, and a few crates and sacks by the wall */
export const DEPOT = { hx: 1.7, hz: 1.4 };
export function warehouse(): Part[] {
  const t = new Tris(2, true), { hx, hz } = DEPOT, h = 2.45, rise = 1.0, stone = [hex("#b7a88c"), hex("#a5967a"), hex("#c4b69a")], wash = hex("#ece3cf"), oak = [hex("#6f5033"), hex("#7d5b3b")], sack = hex("#d3bd90");
  t.box(-hx, -0.5, -hz, hx, 0.7, hz, stone[1]!);
  // rough stones standing out of the base, a course at a time
  for (let r = 0; r < 3; r++) for (const [n, along] of [[8, true], [6, false]] as const) for (let i = 0; i < n; i++) for (const sg of [-1, 1]) {
    const L = along ? hx : hz, w = (2 * L) / n, a = -L + i * w + 0.03 + (r % 2) * 0.05, b = Math.min(L - 0.01, a + w - 0.08), y0 = 0.03 + r * 0.22, out = 0.012 + ((i * 7 + r * 3) % 4) * 0.006, c = stone[(i * 5 + r * 2 + (sg > 0 ? 1 : 0)) % 3]!;
    if (along) { if (sg > 0 && b > -0.86 && a < 0.86) continue; t.box(a, y0, sg > 0 ? hz : -hz - out, b, y0 + 0.19, sg > 0 ? hz + out : -hz, c); }
    else t.box(sg > 0 ? hx : -hx - out, y0, a, sg > 0 ? hx + out : -hx, y0 + 0.19, b, c);
  }
  t.box(-hx + 0.04, 0.7, -hz + 0.04, hx - 0.04, h, hz - 0.04, wash);
  // the gables, front and back
  const top = (x: number) => h + rise * (1 - Math.abs(x) / hx), n = 22, bw = (2 * hx - 0.08) / n;
  for (let i = 0; i < n; i++) { const a = -hx + 0.04 + i * bw, y1 = Math.min(top(a), top(a + bw)); if (y1 > h + 0.01) for (const z of [-hz + 0.04, hz - 0.34]) t.box(a, h, z, a + bw, y1, z + 0.3, wash); }
  // the doors: boards, two iron straps on each and an oak bar across
  t.box(-0.95, -0.5, hz, 0.95, 0.06, hz + 0.34, stone[2]!);
  for (const x of [-0.86, 0.74]) t.box(x, 0.06, hz - 0.02, x + 0.12, 2.1, hz + 0.07, stone[2]!);
  t.box(-1.0, 2.1, hz - 0.02, 1.0, 2.3, hz + 0.09, C.frame); t.box(-0.74, 0.06, hz - 0.039, 0.74, 2.1, hz - 0.02, C.iron);
  for (let i = 0; i < 8; i++) { const a = -0.74 + i * 0.185; t.box(a + 0.004, 0.07, hz - 0.02, a + 0.181, 2.1, hz + 0.03, oak[i % 2]!); }
  for (const sg of [-1, 1]) for (const y of [0.4, 1.7]) t.box(sg > 0 ? 0.08 : -0.7, y, hz + 0.034, sg > 0 ? 0.7 : -0.08, y + 0.07, hz + 0.046, C.iron);
  t.box(-0.68, 1.05, hz + 0.036, 0.68, 1.17, hz + 0.09, C.floor); for (const x of [-0.45, 0.39]) t.box(x, 1.02, hz + 0.034, x + 0.06, 1.2, hz + 0.105, C.iron);
  // the roof: laths of tiles from the ridge down over the eaves
  const L = Math.hypot(hx, rise), ux = hx / L, uy = rise / L, rows = 6, len = L + 0.3;
  for (const sg of [-1, 1]) for (let i = 0; i < rows; i++) for (let k = 0; k < 4; k++) {
    const s = ((i + 0.5) * len) / rows, z = -hz - 0.2 + ((k + 0.5) * (2 * hz + 0.4)) / 4, lift = 0.08 + (rows - 1 - i) * 0.003 + (k % 2) * 0.006;
    t.obox([sg * (s * ux + uy * lift), h + rise - s * uy + ux * lift, z], [sg * ux, -uy, 0], [sg * uy, ux, 0], [0, 0, 1], [len / rows / 2 + 0.02, 0.045, (2 * hz + 0.4) / 8 - 0.004 - (i % 2) * 0.005], C.tile[(i * 2 + k + (sg > 0 ? 1 : 0)) % 3]!);
  }
  t.cylinder("z", 0, h + rise + 0.13, 0, 0.09, 2 * hz + 0.44, 6, C.ridge);
  for (const z of [-hz - 0.17, hz + 0.17]) for (const sg of [-1, 1]) t.obox([sg * (len / 2) * ux, h + rise - (len / 2) * uy - 0.02, z], [sg * ux, -uy, 0], [sg * uy, ux, 0], [0, 0, 1], [len / 2, 0.05, 0.02], C.frame); // the barge boards
  // its name, the hoist, a lantern
  t.box(-0.84, 2.34, hz + 0.012, 0.84, 2.74, hz + 0.05, C.trim); word(t, "STORE", 0, 2.54, hz + 0.05, 0.06, C.ink);
  t.box(-0.05, 2.98, hz - 0.3, 0.05, 3.08, hz + 0.75, C.frame); t.box(-0.012, 2.72, hz + 0.6, 0.012, 2.98, hz + 0.624, C.rope); t.cylinder("y", 0, 2.95, hz + 0.612, 0.05, 0.07, 6, C.iron);
  t.box(1.28, 2.0, hz - 0.04, 1.32, 2.03, hz + 0.26, C.iron);
  const fit = lantern(t, 1.3, 1.7, hz + 0.22);
  // goods by the wall: a crate, and two sacks of grain
  t.box(-1.62, 0.0, hz + 0.07, -1.1, 0.46, hz + 0.55, C.floorB); for (const y of [0.05, 0.33]) t.box(-1.64, y, hz + 0.06, -1.08, y + 0.08, hz + 0.57, C.floor);
  t.ellipsoid(1.22, 0.2, hz + 0.32, 0.2, 0.22, 0.19, 0, 7, () => sack); t.ellipsoid(1.52, 0.17, hz + 0.27, 0.17, 0.19, 0.17, 0, 7, () => C.rope);
  return done(t, fit);
}

/** where the islands lie on the stand's painted chart (x, y from its middle, how big) */
const CHART: [number, number, number][] = [[-0.08, -0.12, 0.07], [0.22, -0.2, 0.06], [-0.12, 0.13, 0.1], [-0.56, 0.0, 0.09], [0.55, 0.2, 0.08]];
export function ferryStand(): Part[] {
  const t = new Tris(2, true), hx = 1.15, hz = 0.6, h = 2.3;
  t.box(-hx - 0.05, -0.02, -hz - 0.05, hx + 0.05, 0.06, hz + 0.05, C.floorB);
  for (const x of [-1, 1]) for (const z of [-1, 1]) t.box(x * hx - 0.05, 0.06, z * hz - 0.05, x * hx + 0.05, h + (z < 0 ? 0.25 : 0), z * hz + 0.05, C.trim);
  // the back wall with the chart on it
  for (let i = 0; i < 9; i++) { const a = -hx + 0.05 + (i * (2 * hx - 0.1)) / 9; t.box(a, 0.06, -hz - 0.03, a + (2 * hx - 0.1) / 9, h + 0.15, -hz + 0.03, i % 2 ? C.board : C.boardB); }
  t.box(-0.85, 1.15, -hz + 0.03, 0.85, 1.95, -hz + 0.05, C.trim); t.box(-0.8, 1.2, -hz + 0.05, 0.8, 1.9, -hz + 0.06, C.sea);
  for (const [x, y, r] of CHART) t.box(x - r, 1.55 + y - r * 0.7, -hz + 0.06, x + r, 1.55 + y + r * 0.7, -hz + 0.075, C.land);
  for (const [x, y] of CHART.slice(1)) { const [ox, oy] = CHART[0]!; for (let k = 1; k < 5; k++) { const u = k / 5, px = ox + (x - ox) * u, py = 1.55 + oy + (y - oy) * u; t.box(px - 0.014, py - 0.014, -hz + 0.06, px + 0.014, py + 0.014, -hz + 0.068, C.red); } }
  // the counter on the left, a waiting bench on the right
  t.box(-hx + 0.05, 0.06, 0.1, -0.1, 0.94, 0.5, C.board); t.box(-hx - 0.02, 0.94, 0.04, -0.04, 1.0, 0.58, C.floor);
  t.box(0.2, 0.42, -0.5, hx - 0.06, 0.48, -0.1, C.floor); for (const x of [0.26, hx - 0.18]) t.box(x, 0.06, -0.46, x + 0.07, 0.42, -0.14, C.frame);
  // the awning, in red and cream stripes, with a scalloped edge
  const n = 9, w = (2 * hx + 0.4) / n, dy = 0.28, dz = 2 * hz + 0.55, l = Math.hypot(dy, dz);
  for (let i = 0; i < n; i++) {
    const x = -hx - 0.2 + (i + 0.5) * w, c = i % 2 ? C.trim : C.red;
    t.obox([x, h + 0.14, 0.13], [1, 0, 0], [0, dz / l, dy / l], [0, -dy / l, dz / l], [w / 2, 0.02, l / 2], c);
    t.box(x - w / 2 + 0.01, h - 0.2 + (i % 2) * 0.05, hz + 0.375, x + w / 2 - 0.01, h + 0.01, hz + 0.395, c);
  }
  // the name on a board over the front, the bell and the lantern
  t.box(-0.7, h + 0.28, 0.28, 0.7, h + 0.7, 0.33, C.ink); word(t, "FERRY", 0, h + 0.49, 0.33, 0.058, C.trim);
  for (const x of [-0.6, 0.55]) t.box(x, h + 0.02, 0.285, x + 0.05, h + 0.28, 0.325, C.frame);
  bell(t, -hx, 1.75, hz + 0.05);
  t.box(hx - 0.02, 2.0, hz + 0.05, hx + 0.02, 2.03, hz + 0.28, C.iron);
  return done(t, lantern(t, hx, 1.7, hz + 0.24));
}

/** an island's boathouse and ferry stand, where its layout has them (`y`: the dock's deck or the quay) */
export function dockside(K: KindList, l: Pick<Layout, "boathouse" | "ferry" | "depot">) {
  const b = l.boathouse, f = l.ferry?.stand;
  if (b) { K.add("boathouse", boathouse(), [b]); if (b.piles) K.add("boathouse-piles", boathousePiles(), [b]); }
  if (l.depot) K.add("warehouse", warehouse(), [l.depot]);
  if (f) K.add("ferry-stand", ferryStand(), [f]);
}
