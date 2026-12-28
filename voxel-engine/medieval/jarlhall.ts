/**
 * The jarl's hall at Aldermere, built into the cut face of the hill, and the mead cellar beside it, cut into the rock.
 *
 * The hall is laid out as rooms, not one box: a lobby inside the door (boots, cloaks, spears), the long hall with its
 * fire, its tables and the sleeping benches down the sides, the high seat on a dais; behind a timber screen the
 * steward's counting room and the weaving room; and over those a gallery with the guests' chamber and the jarl's own.
 *
 * Each thing is centred on its origin, stands on y = 0 and faces +z (its door).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { Mason, PI, opening, slope, type Hole, type Side } from "../island/med-kit";
import { glow } from "../farm/fittings";
import { M, built, pick } from "./kit";
import { CARVE, beam, carving, crossedBoards, hungShield, planked, turf, turfCover } from "./longhouse";
import { longTable } from "./masonry";
import { bed } from "./rooms";
import { boulder, CRAG } from "./giant";

const FIRE = glow(hex("#ff9a3c")), FIREB = glow(hex("#ffcf6a"));
const F = 0.2, P = 0.95, PORCH = 2.2;

export const HALL = { hx: 6.5, hz: 11, wall: 5 };
const IX = HALL.hx - PI, IZ = HALL.hz - PI;
/** the gallery over the back rooms: its floor's height and its front edge; the screen under it */
export const LOFT = { y: 3.2, z: -5.8 };
/** the stair up to it, against the +x wall */
const STAIR = { x: IX - 1.15, n: 16, run: 0.32 };
/** the front screens that make the lobby inside the door */
const LOBBY = 8.35;
/** where the jarl sits, and the fire (the hall's own space) */
export const THRONE = { x: 0, z: -5, y: 0.56 }, LADY_SEAT = { x: 1.6, z: -5 };
export const HEARTH = { x: 0, z: 2 };
export const TABLES = 2.9;
/** the steward's desk, the loom, the beds and chests of the gallery, the chess table */
export const DESK = { x: -3.3, z: -8.5 }, LOOM = { x: 3.1, z: -IZ + 0.3 };
export const GUEST_BED = { x: -IX + 0.65, z: -IZ + 1.15, y: LOFT.y }, JARL_BED = { x: IX - 0.7, z: -IZ + 1.15, y: LOFT.y };
export const GUEST_CHEST = { x: -IX + 0.65, z: -IZ + 2.6 }, JARL_CHEST = { x: IX - 0.7, z: -IZ + 2.6 };
export const CHESS_AT = { x: 1.6, z: -IZ + 1.1 };
/** the banner poles before the door: x, which side, and its cloth; and how far out from the hall's middle they stand */
export const POLES = [[-3.9, -1, M.blue], [3.9, 1, M.red]] as const;
export const POLE_Z = HALL.hz + 3.2;
/** where the banners hang: side (±1) and z */
export const BANNERS: readonly (readonly [number, number])[] = [[-1, -2.2], [-1, 1.8], [-1, 5.8], [1, 0.8], [1, 3.8], [1, 6.8]];

const SIDES = ["+z", "-z", "+x", "-x"] as const;

/** a chest's body, `y` its floor (its lid is a thing you open: castle-life.ts) */
function chestBody(t: Tris, x: number, y: number, z: number) {
  t.box(x - 0.45, y, z - 0.275, x + 0.45, y + 0.42, z + 0.275, M.oakC);
  for (const e of [-1, 1]) t.box(x + e * 0.3 - 0.03, y, z - 0.285, x + e * 0.3 + 0.03, y + 0.425, z + 0.285, M.iron);
}

export function jarlHall(): Part[] {
  const { hx, hz, wall: Yw } = HALL, r = rng(761), t = new Tris(2, true), m = new Mason(t, hx, hz, r);
  const holes: Record<Side, Hole[]> = {
    "+z": [{ a0: -0.9, a1: 0.9, y0: F, y1: F + 2.8 }, { a0: -4.0, a1: -3.4, y0: 1.6, y1: 2.5 }, { a0: 3.4, a1: 4.0, y0: 1.6, y1: 2.5 }],
    "-z": [{ a0: -3.4, a1: -2.7, y0: 4.0, y1: 4.7 }, { a0: 2.7, a1: 3.4, y0: 4.0, y1: 4.7 }],
    "+x": [], "-x": [],
  };
  for (const s of ["+x", "-x"] as const) {
    for (const a of [-7.9, -2.6, 1.4, 5.4]) holes[s].push({ a0: a - 0.26, a1: a + 0.26, y0: 1.8, y1: 2.7 });
    holes[s].push({ a0: -8.4, a1: -7.8, y0: 3.9, y1: 4.5 });
  }
  // the walls: timber through, planked outside and in, on a foot of great stones
  for (const s of SIDES) {
    const L = s[1] === "z" ? hx : hz, o = holes[s];
    m.panel(s, -L, L, -0.8, Yw, 0, 0.08, M.oak, o);
    t.hide = true; m.panel(s, -L + 0.08, L - 0.08, -0.8, Yw, 0.08, PI - 0.08, M.oakB, o); t.hide = false;
    m.panel(s, -L + 0.33, L - 0.33, -0.3, Yw, PI - 0.08, PI, M.plankB, o);
    m.panel(s, -L + 0.4, L - 0.4, 1.02, 1.14, PI, PI + 0.025, M.oakB, o);
    planked(m, s, o, 0.85, Yw, M.oak, M.oakC);
    for (let q = -L; q < L - 0.1;) { const q1 = Math.min(L, q + 0.55 + r() * 0.55), h = o.find((h) => h.y0 < 0.5 && q1 > h.a0 - 0.1 && q < h.a1 + 0.1); if (!h) m.wb(s, q, q1 - 0.02, -0.5, 0.55 + r() * 0.3, -0.12 - r() * 0.07, 0, pick(r, [M.stoneA, M.stoneB, M.stoneD])); else if (q < h.a0 - 0.1) m.wb(s, q, h.a0 - 0.32, -0.5, 0.7, -0.14, 0, M.stoneB); else if (q1 > h.a1 + 0.1) m.wb(s, h.a1 + 0.32, q1, -0.5, 0.7, -0.14, 0, M.stoneB); q = q1; }
    for (const e of [-1, 1]) m.wb(s, e > 0 ? L - 0.2 : -L - 0.08, e > 0 ? L + 0.08 : -L + 0.2, 0.5, Yw, -0.09, 0, M.oakB);
    m.panel(s, -L, L, Yw - 0.2, Yw, -0.085, 0, M.oakB, o);
    for (const q of o) opening(m, s, q, q.y0 < 0.3 ? "door" : "slit", M.oak, r, { timber: M.oakB, glass: hex("#c9b27a"), door: M.oakC });
  }
  // the gables
  for (const s of ["+z", "-z"] as const) for (let q = -hx, k = 0; q < hx - 0.01; q += 0.3, k++) {
    const q1 = Math.min(hx, q + 0.3), y = Yw + (hx - Math.max(Math.abs(q), Math.abs(q1))) * P;
    if (y > Yw + 0.05) m.wb(s, q, q1, Yw, y, -0.04 - (k % 2) * 0.008, PI, k % 2 ? M.oakC : M.plankB);
  }
  // the floor: long boards
  for (let x = -IX, k = 0; x < IX - 0.01; x += 0.45, k++) t.box(x, -0.3, -IZ, Math.min(IX, x + 0.44), F - r() * 0.005, IZ, k % 2 ? M.floorA : M.floorB);

  // the roof, and the porch that carries it on over the door
  const R = { t, ridge: "z" as const, ha: hz, hs: hx, Yw, p: P };
  turf(R, r, 0.45, 0.3);
  for (const sg of [-1, 1]) slope(R, sg, hz + 0.3, hz + PORCH, 0, hx + 0.42, 0.12, 0.15, M.plankB);
  turfCover(R, r, hz + 0.3, hz + PORCH);
  const pz = hz + PORCH - 0.3;
  for (const x of [-hx + 0.2, -2.1, 2.1, hx - 0.2]) {
    const top = Math.abs(x) > 3 ? Yw - 0.15 : Yw - 0.1;
    t.box(x - 0.24, -0.4, pz - 0.24, x + 0.24, 0.32, pz + 0.24, M.stoneC); t.box(x - 0.14, 0.32, pz - 0.14, x + 0.14, top, pz + 0.14, CARVE.red);
    if (Math.abs(x) < 3) carving(t, [x, 0.6, pz + 0.14], [x, top - 0.3, pz + 0.14], 0.22, [0, 0, 1]);
  }
  t.box(-hx, Yw - 0.14, pz - 0.14, hx, Yw + 0.14, pz + 0.14, M.oakB);
  carving(t, [-hx + 0.4, Yw, pz + 0.14], [hx - 0.4, Yw, pz + 0.14], 0.22, [0, 0, 1], CARVE.gold, CARVE.red);
  // a brace in each corner of the porch's bays
  for (const x of [-hx + 0.2, -2.1, 2.1, hx - 0.2]) for (const e of [-1, 1]) if (Math.abs(x + e * 0.9) < hx) beam(t, [x + e * 0.12, Yw - 1.0, pz], [x + e * 0.9, Yw - 0.1, pz], 0.14, 0.14, M.oakB);
  crossedBoards(t, "z", hz + PORCH + 0.05, 1, hx, Yw, P, 0.45, 0.42, CARVE.red, 1.0, true);
  // the great shield in the gable, rimmed in gold
  t.cylinder("z", 0, Yw + 2.1, hz + 0.06, 1.2, 0.05, 16, CARVE.gold);
  hungShield(t, 0, Yw + 2.1, hz + 0.1, 1.05, M.red, M.cream);
  // two banners on poles before the door (each a thing to touch: castle-life.ts)
  for (const [x, , c] of POLES) {
    t.box(x - 0.06, -0.3, POLE_Z - 0.06, x + 0.06, 4.7, POLE_Z + 0.06, M.oak); t.box(x - 0.45, 4.46, POLE_Z + 0.02, x + 0.45, 4.54, POLE_Z + 0.1, M.oak);
    t.box(x - 0.36, 2.5, POLE_Z + 0.07, x + 0.36, 4.46, POLE_Z + 0.09, c); t.box(x - 0.15, 3.5, POLE_Z + 0.09, x + 0.15, 3.82, POLE_Z + 0.1, CARVE.gold); t.box(x - 0.36, 2.62, POLE_Z + 0.09, x + 0.36, 2.72, POLE_Z + 0.1, CARVE.gold);
    t.ellipsoid(x, 4.8, POLE_Z, 0.1, 0.12, 0.1, 0, 8, () => CARVE.gold);
  }
  // the door's posts and lintel, painted and carved; shields beside it
  for (const e of [-1.08, 1.08]) { t.box(e - 0.13, 0, hz - 0.02, e + 0.13, F + 3.0, hz + 0.16, CARVE.red); carving(t, [e, 0.4, hz + 0.165], [e, F + 2.8, hz + 0.165], 0.19, [0, 0, 1]); }
  t.box(-1.45, F + 3.0, hz - 0.02, 1.45, F + 3.34, hz + 0.19, CARVE.red); carving(t, [-1.3, F + 3.17, hz + 0.195], [1.3, F + 3.17, hz + 0.195], 0.2, [0, 0, 1]);
  hungShield(t, -2.55, 2.7, hz + 0.05, 0.55, M.blue, M.gold); hungShield(t, 2.55, 2.7, hz + 0.05, 0.55, M.red, M.cream);
  for (const e of [-1, 1]) m.lantern("+z", e * 1.75, 2.3, 2);

  // the trusses over the long hall, the collar beams over the gallery
  for (const z of [-1.4, 2.8, 7.0]) {
    t.box(-IX, Yw - 0.12, z - 0.11, IX, Yw + 0.12, z + 0.11, M.oak); t.box(-0.1, Yw + 0.12, z - 0.1, 0.1, Yw + hx * P - 0.2, z + 0.1, M.oakB);
    for (const e of [-1, 1]) beam(t, [e * 3.4, Yw + 0.1, z], [e * 0.1, Yw + hx * P * 0.62, z], 0.14, 0.14, M.oakC);
  }
  const cw = hx - (6.45 - Yw) / P;
  t.box(-cw - 0.1, 6.4, -8.45, cw + 0.1, 6.56, -8.25, M.oak);

  // ── the lobby: two screens, a boot bench, pegs with cloaks, a rack of spears ──
  for (const e of [-1, 1]) {
    for (let x = 1.82, k = 0; x < IX - 0.02; x += 0.3, k++) t.box(e * x, F, LOBBY - 0.05, e * Math.min(IX, x + 0.29), F + 2.3 + (k % 2) * 0.012, LOBBY + 0.05, k % 2 ? M.oakC : M.plankB);
    t.box(e * 1.66, F, LOBBY - 0.09, e * 1.84, F + 2.75, LOBBY + 0.09, M.oakB); t.ellipsoid(e * 1.75, F + 2.85, LOBBY, 0.13, 0.13, 0.13, 0, 8, () => M.gold);
    t.box(e * 1.84, F + 2.3, LOBBY - 0.07, e * IX, F + 2.44, LOBBY + 0.07, M.oakB);
    carving(t, [e * 2.0, F + 1.9, LOBBY - 0.05], [e * (IX - 0.3), F + 1.9, LOBBY - 0.05], 0.24, [0, 0, -1]);
  }
  // left of the door: the boot bench and the cloaks
  t.box(-IX + 0.3, F + 0.4, IZ - 0.55, -2.0, F + 0.46, IZ - 0.1, M.plank); for (const x of [-IX + 0.4, -3.9, -2.2]) t.box(x, F, IZ - 0.5, x + 0.08, F + 0.4, IZ - 0.15, M.oak);
  m.fit.seats.push({ p: [-4.0, F + 0.46, IZ - 0.32], hx: 1.9, hz: 0.2, h: 0.46, kind: "bench", face: 0 });
  for (const [k, c] of [M.blue, M.red, CARVE.teal, M.dark].entries()) { const z = LOBBY + 0.45 + k * 0.45; if (z > IZ - 0.75) break; t.box(-IX, F + 1.85, z - 0.03, -IX + 0.1, F + 1.91, z + 0.03, M.oak); t.box(-IX + 0.03, F + 0.95, z - 0.17, -IX + 0.12, F + 1.87, z + 0.17, c); }
  // right of the door: the spear rack and two shields on the wall
  t.box(IX - 0.4, F, LOBBY + 0.3, IX - 0.05, F + 0.14, IZ - 0.3, M.oak); t.box(IX - 0.25, F + 1.35, LOBBY + 0.3, IX + 0.01, F + 1.45, IZ - 0.3, M.oak);
  for (let k = 0; k < 4; k++) { const z = LOBBY + 0.55 + k * 0.38; t.cylinder("y", IX - 0.24, F + 1.25, z, 0.022, 2.2, 6, M.oakC); t.cone(IX - 0.24, F + 2.35, z, 0.05, 0.3, 5, M.iron); }

  // ── the long hall: the fire down the middle, two tables, the sleeping benches along the walls ──
  t.box(-0.62, F - 0.02, -0.4, 0.62, F + 0.1, 4.4, M.stoneD);
  for (let z = -0.4; z < 4.4; z += 0.4) for (const e of [-1, 1]) t.box(e * 0.5 - 0.13, F + 0.1, z + 0.01, e * 0.5 + 0.13, F + 0.27 + r() * 0.05, z + 0.39, pick(r, [M.stoneA, M.stoneB, M.stoneC]));
  for (const z of [-0.45, 4.45]) t.box(-0.62, F, z - 0.13, 0.62, F + 0.3, z + 0.13, M.stoneB);
  for (let z = 0.1; z < 4.1; z += 0.62) { beam(t, [-0.3, F + 0.16, z], [0.26, F + 0.24, z + 0.5], 0.13, 0.13, M.oakB); beam(t, [0.28, F + 0.17, z], [-0.24, F + 0.3, z + 0.48], 0.11, 0.11, M.dark); }
  for (let k = 0; k < 22; k++) t.cone((r() - 0.5) * 0.5, F + 0.09, 0.2 + k * 0.185, 0.08 + r() * 0.04, 0.22 + r() * 0.34, 5, k % 2 ? FIRE : FIREB);
  m.fit.lights.push({ p: [0, 1.3, HEARTH.z], box: [-IX, 0, LOFT.z, IX, Yw + hx * P, LOBBY], k: 3.4, rgb: [1, 0.55, 0.22] });
  for (const e of [-1, 1]) {
    longTable(t, m, e * TABLES, -0.4, 6.2);
    for (let z = 0.4; z < 5.8; z += 1.1) { t.cylinder("y", e * TABLES + (r() - 0.5) * 0.3, F + 0.775, z, 0.13, 0.03, 10, M.oakC); if (r() < 0.6) t.ellipsoid(e * TABLES + (r() - 0.5) * 0.4, F + 0.83, z + 0.3, 0.12, 0.07, 0.09, r() * 3, 7, () => M.bread); }
    const z0 = e > 0 ? 0.6 : -5.5, z1 = LOBBY - 0.25;
    t.box(e * (IX - 0.85), F, z0, e * IX, F + 0.45, z1, M.plankB, M.plank);
    t.box(e * (IX - 0.93), F + 0.34, z0, e * (IX - 0.85), F + 0.49, z1, M.oakB);
    for (let z = z0 + 0.3; z < z1 - 0.9; z += 1.55) { t.box(e * (IX - 0.78), F + 0.45, z, e * (IX - 0.06), F + 0.49 + r() * 0.02, z + 0.95 + r() * 0.3, pick(r, [hex("#8a7560"), hex("#5d4a3a"), hex("#b9a58a"), M.red, M.blue])); }
    m.fit.seats.push({ p: [e * (IX - 0.55), F + 0.45, (z0 + z1) / 2], hx: 0.3, hz: (z1 - z0) / 2, h: 0.45, kind: "bench", face: e > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  for (const [e, z] of BANNERS) { const red = z > 1 && z < 4, x = e * IX; t.box(e * (IX - 0.03), 2.2, z - 0.34, x, 4.4, z + 0.34, red ? M.red : M.blue); t.box(e * (IX - 0.045), 3.35, z - 0.13, e * (IX - 0.03), 3.65, z + 0.13, M.gold); t.box(e * (IX - 0.1), 4.4, z - 0.42, x, 4.48, z + 0.42, M.oak); }
  t.box(-0.65, F + 0.003, 4.7, 0.65, F + 0.012, LOBBY - 0.3, M.red);
  for (const z of [2.8, 7.0]) m.lamp(0, Yw - 1.0, z, Yw - 0.1, [-IX, 0, LOFT.z, IX, Yw + hx * P, IZ], 2.6);

  // ── the high seat ──
  t.box(-2.3, F, LOFT.z + 0.06, 2.3, F + 0.18, -3.6, M.floorB, M.floorA); t.box(-2.3, F + 0.18, LOFT.z + 0.06, 2.3, F + 0.36, -3.9, M.oakC, M.floorA);
  for (const [seat, s] of [[THRONE, 1], [LADY_SEAT, 0.84]] as const) {
    const y = F + 0.36, x = seat.x, z = seat.z;
    t.box(x - 0.38 * s, y, z - 0.3, x + 0.38 * s, y + 0.46, z + 0.3, M.oakC); t.box(x - 0.32 * s, y + 0.46, z - 0.26, x + 0.32 * s, y + 0.52, z + 0.28, M.blue);
    t.box(x - 0.42 * s, y, z - 0.42, x + 0.42 * s, y + 1.8 * s, z - 0.3, M.oak); carving(t, [x, y + 0.75, z - 0.3], [x, y + 1.7 * s, z - 0.3], 0.34 * s, [0, 0, 1]);
    for (const e of [-1, 1]) { t.box(x + e * 0.38 * s - 0.06, y + 0.46, z - 0.3, x + e * 0.38 * s + 0.06, y + 0.74, z + 0.3, M.oak); t.ellipsoid(x + e * 0.38 * s, y + 0.8, z + 0.26, 0.08, 0.08, 0.08, 0, 6, () => M.gold); }
  }
  m.fit.seats.push({ p: [LADY_SEAT.x, F + 0.88, LADY_SEAT.z], hx: 0.24, hz: 0.26, h: 0.52, kind: "stool", face: Math.PI });
  // the high-seat pillars, which hold up the gallery
  for (const x of [-0.85, 0.82]) { t.box(x - 0.11, F, -5.5, x + 0.11, 2.8, -5.28, CARVE.red); carving(t, [x, F + 0.6, -5.28], [x, 2.7, -5.28], 0.17, [0, 0, 1]); }

  // ── the screen under the gallery, with a way through on either side, and the hanging behind the high seat ──
  for (const [x0, x1] of [[-IX, -4.1], [-2.8, 2.8], [4.1, IX]] as const) for (let x = x0, k = 0; x < x1 - 0.01; x += 0.3, k++) t.box(x, F, LOFT.z - 0.06, Math.min(x1, x + 0.29), 2.92, LOFT.z + 0.06, k % 2 ? M.oakC : M.plankB);
  for (const x of [-4.1, -2.8, 2.8, 4.1]) t.box(x - 0.08, F, LOFT.z - 0.09, x + 0.08, 2.92, LOFT.z + 0.09, M.oakB);
  for (const [x0, x1] of [[-4.1, -2.8], [2.8, 4.1]] as const) t.box(x0, 2.55, LOFT.z - 0.08, x1, 2.92, LOFT.z + 0.08, M.oakB);
  { const z = LOFT.z + 0.065;
    t.box(-2.2, 1.35, z, 2.2, 2.75, z + 0.015, hex("#2f4a6a")); for (const y of [1.35, 2.68]) t.box(-2.2, y, z + 0.015, 2.2, y + 0.07, z + 0.022, M.gold);
    for (let k = 0; k < 26; k++) { const x = -1.95 + k * 0.15, y = 1.75 + Math.sin(k * 0.55) * 0.18; beam(t, [x, y, z + 0.028], [x + 0.16, 1.75 + Math.sin((k + 1) * 0.55) * 0.18, z + 0.028], 0.02, 0.11, CARVE.teal); }
    t.box(1.9, 1.62, z + 0.015, 2.12, 1.86, z + 0.045, CARVE.teal); // the serpent's head
    for (const x of [-1.4, 0.2, 1.3]) { t.box(x - 0.09, 2.05, z + 0.015, x + 0.09, 2.4, z + 0.025, M.red); t.box(x - 0.06, 2.4, z + 0.015, x + 0.06, 2.53, z + 0.025, M.cream); beam(t, [x + 0.1, 2.0, z + 0.03], [x + 0.36, 2.55, z + 0.03], 0.012, 0.04, M.cream); }
  }

  // ── the steward's counting room (left, under the gallery) ──
  t.box(DESK.x - 0.8, F + 0.7, DESK.z - 0.38, DESK.x + 0.8, F + 0.77, DESK.z + 0.38, M.plank); for (const x of [DESK.x - 0.74, DESK.x + 0.66]) t.box(x, F, DESK.z - 0.32, x + 0.08, F + 0.7, DESK.z + 0.32, M.oak);
  t.box(-IX + 0.1, F, -IZ + 0.45, -IX + 0.65, F + 0.5, -IZ + 1.35, M.oakC); for (const z of [-IZ + 0.55, -IZ + 1.15]) t.box(-IX + 0.08, F, z, -IX + 0.67, F + 0.52, z + 0.06, M.iron); // the strongbox
  for (const y of [1.25, 1.95]) { t.box(-4.9, F + y, -IZ, -1.0, F + y + 0.05, -IZ + 0.3, M.oak); for (let x = -4.75; x < -1.15; x += 0.34) if (r() < 0.75) { if (r() < 0.5) t.cylinder("z", x, F + y + 0.11, -IZ + 0.15, 0.06, 0.24, 7, pick(r, [M.cream, M.rope])); else t.box(x - 0.11, F + y + 0.05, -IZ + 0.04, x + 0.11, F + y + 0.11 + r() * 0.24, -IZ + 0.24, pick(r, [M.red, M.blue, M.oakC, CARVE.teal])); } }
  // ── the weaving room (right): a standing loom with its weights, baskets of wool ──
  for (const e of [-1, 1]) beam(t, [LOOM.x + e * 0.8, F, LOOM.z + 0.25], [LOOM.x + e * 0.8, F + 2.3, -IZ + 0.06], 0.1, 0.1, M.oak);
  t.box(LOOM.x - 0.98, F + 2.08, -IZ + 0.02, LOOM.x + 0.98, F + 2.2, -IZ + 0.18, M.oakC);
  for (let k = 0; k < 22; k++) { const x = LOOM.x - 0.66 + k * 0.063; beam(t, [x, F + 2.1, -IZ + 0.16], [x, F + 0.42, LOOM.z + 0.25], 0.012, 0.012, M.cream); t.ellipsoid(x, F + 0.38, LOOM.z + 0.26, 0.026, 0.05, 0.026, 0, 6, () => M.stoneB); }
  for (const [k, c] of [M.red, M.red, M.gold, M.blue, M.blue, M.red].entries()) { const f = k * 0.11; beam(t, [LOOM.x - 0.67, F + 2.02 - f, -IZ + 0.19 + f * 0.19], [LOOM.x + 0.69, F + 2.02 - f, -IZ + 0.19 + f * 0.19], 0.03, 0.105, c); }
  for (const [x, z] of [[0.75, -IZ + 0.5], [5.1, -IZ + 0.55], [5.45, -IZ + 1.2]] as const) { t.cylinder("y", x, F + 0.16, z, 0.26, 0.32, 10, M.rope, M.oakB); for (let k = 0; k < 7; k++) t.ellipsoid(x + (r() - 0.5) * 0.26, F + 0.34, z + (r() - 0.5) * 0.26, 0.09, 0.09, 0.09, 0, 7, () => pick(r, [M.cream, M.red, M.blue, M.gold])); }
  t.box(LOOM.x - 0.22, F + 0.4, LOOM.z + 0.75, LOOM.x + 0.22, F + 0.46, LOOM.z + 1.1, M.plank); for (const e of [-1, 1]) t.box(LOOM.x + e * 0.15 - 0.04, F, LOOM.z + 0.8, LOOM.x + e * 0.15 + 0.04, F + 0.4, LOOM.z + 1.05, M.oak);
  m.fit.seats.push({ p: [LOOM.x, F + 0.46, LOOM.z + 0.92], hx: 0.22, hz: 0.17, h: 0.46, kind: "stool" });
  t.box(-0.06, F, -IZ, 0.06, 3.0, LOFT.z - 0.06, M.plankB); // the wall between the two
  for (const e of [-1, 1]) m.lamp(e * 3.1, 2.45, -7.1, 2.9, [e < 0 ? -IX : 0, 0, -IZ, e < 0 ? 0 : IX, 3.05, LOFT.z], 2.4);

  // ── the gallery: the guests' chamber and the jarl's ──
  for (let x = -IX, k = 0; x < IX - 0.01; x += 0.45, k++) t.box(x, LOFT.y - 0.12, -IZ, Math.min(IX, x + 0.44), LOFT.y - r() * 0.004, LOFT.z, k % 2 ? M.floorA : M.floorB);
  for (const z of [-9.5, -8.3, -7.1]) t.box(-IX, 2.9, z - 0.08, IX, LOFT.y - 0.12, z + 0.08, M.oak);
  t.box(-IX, 2.8, LOFT.z - 0.22, IX, LOFT.y - 0.12, LOFT.z + 0.02, CARVE.red); carving(t, [-IX + 0.3, 2.94, LOFT.z + 0.02], [IX - 0.3, 2.94, LOFT.z + 0.02], 0.15, [0, 0, 1]);
  // the gallery's rail, open where the stair comes up
  for (let x = -IX + 0.1; x < STAIR.x - 0.1; x += 0.5) t.box(x - 0.035, LOFT.y, LOFT.z - 0.1, x + 0.035, LOFT.y + 0.9, LOFT.z - 0.03, M.oakC);
  t.box(-IX, LOFT.y + 0.9, LOFT.z - 0.13, STAIR.x, LOFT.y + 1.0, LOFT.z, M.oakB);
  // the stair, its boards solid under, and its rail
  const rise = (LOFT.y - F) / STAIR.n, foot = LOFT.z + STAIR.n * STAIR.run;
  for (let i = 0; i < STAIR.n; i++) t.box(STAIR.x, F, foot - (i + 1) * STAIR.run, IX, F + (i + 1) * rise - 0.002, foot - i * STAIR.run, i % 2 ? M.plankB : M.oakC, M.plank);
  for (let i = 1; i < STAIR.n; i += 3) { const y = F + (i + 1) * rise, z = foot - (i + 0.5) * STAIR.run; t.box(STAIR.x - 0.02, y - 0.1, z - 0.035, STAIR.x + 0.05, y + 0.9, z + 0.035, M.oakC); }
  beam(t, [STAIR.x + 0.015, F + rise + 0.95, foot - 0.16], [STAIR.x + 0.015, LOFT.y + 0.95, LOFT.z + 0.05], 0.08, 0.08, M.oakB);
  // the partition between the chambers, with its doorway
  t.box(-0.06, LOFT.y, -IZ, 0.06, 6.2, -7.4, M.plankB); t.box(-0.06, LOFT.y, -6.1, 0.06, LOFT.y + 1.0, LOFT.z - 0.1, M.plankB); t.box(-0.06, 5.3, -7.4, 0.06, 6.2, -6.1, M.oakC);
  for (const z of [-7.4, -6.1]) t.box(-0.09, LOFT.y, z - 0.07, 0.09, 5.45, z + 0.07, M.oakB);
  // the guests
  bed(t, GUEST_BED.x, GUEST_BED.z, LOFT.y, CARVE.teal); chestBody(t, GUEST_CHEST.x, LOFT.y, GUEST_CHEST.z);
  t.box(-1.6, LOFT.y + 0.6, -IZ + 0.05, -0.6, LOFT.y + 0.66, -IZ + 0.65, M.plank); for (const x of [-1.55, -0.73]) t.box(x, LOFT.y, -IZ + 0.1, x + 0.08, LOFT.y + 0.6, -IZ + 0.6, M.oak);
  t.cylinder("y", -0.9, LOFT.y + 0.76, -IZ + 0.3, 0.03, 0.2, 6, M.cream); t.cone(-0.9, LOFT.y + 0.86, -IZ + 0.3, 0.022, 0.08, 5, FIREB);
  t.box(-4.2, LOFT.y + 0.004, -8.9, -2.0, LOFT.y + 0.012, -7.0, CARVE.teal);
  // the jarl
  bed(t, JARL_BED.x, JARL_BED.z, LOFT.y, M.red); chestBody(t, JARL_CHEST.x, LOFT.y, JARL_CHEST.z);
  t.box(JARL_BED.x - 0.5, LOFT.y + 0.49, JARL_BED.z + 0.1, JARL_BED.x + 0.5, LOFT.y + 0.53, JARL_BED.z + 0.96, hex("#8a7560")); // a bearskin
  { const q = CHESS_AT, y = LOFT.y; t.box(q.x - 0.4, y + 0.66, q.z - 0.4, q.x + 0.4, y + 0.72, q.z + 0.4, M.oak); t.box(q.x - 0.06, y, q.z - 0.06, q.x + 0.06, y + 0.66, q.z + 0.06, M.oakB); t.box(q.x - 0.25, y, q.z - 0.25, q.x + 0.25, y + 0.05, q.z + 0.25, M.oakB);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) t.box(q.x - 0.28 + i * 0.07, y + 0.72, q.z - 0.28 + j * 0.07, q.x - 0.21 + i * 0.07, y + 0.73, q.z - 0.21 + j * 0.07, (i + j) % 2 ? M.cream : M.dark);
    for (const e of [-1, 1]) { t.cylinder("y", q.x + e * 0.72, y + 0.22, q.z, 0.18, 0.44, 9, M.oakC, M.blue); m.fit.seats.push({ p: [q.x + e * 0.72, y + 0.44, q.z], hx: 0.17, hz: 0.17, h: 0.44, kind: "stool" }); } }
  t.box(2.0, LOFT.y + 0.004, -8.4, 4.2, LOFT.y + 0.012, -6.6, M.red);
  for (const e of [-1, 1]) m.lamp(e * 3.0, 5.4, -8.35, 6.4, [e < 0 ? -IX : 0, LOFT.y - 0.1, -IZ, e < 0 ? 0 : IX, Yw + hx * P, LOFT.z], 2.4);
  return built(t, m.fit);
}

/** the mead cellar: a room cut into the rock behind a stone front; `W` half its width, `D` half its depth */
export const CELLAR = { W: 2.5, D: 2.75, up: 3.4 };
export const CASKS: readonly (readonly [number, number])[] = [[-1.55, -2.15], [0, -2.15], [1.55, -2.15]], HAM = { x: 0.9, z: 0.2 }, SACKS = { x: 1.95, z: 0.9 };
/** `high`: how far up the hill's top is, over the cellar's floor */
export function meadCellar(high: number): Part[] {
  const { W, D, up } = CELLAR, r = rng(771), t = new Tris(2, true), seatLess = new Mason(t, W, D, r);
  // flags, and the rough rock all round
  for (let x = -W; x < W - 0.01; x += 0.62) for (let z = -D; z < D - 0.01; z += 0.62) t.box(x + 0.01, -0.3, z + 0.01, Math.min(W, x + 0.6), 0.04 + r() * 0.015, Math.min(D, z + 0.6), pick(r, CRAG));
  const wall = (cx: number, cz: number, hx: number, hz: number) => { for (let y = -0.4; y < up + 0.3;) { const h = 0.75 + r() * 0.6; boulder(t, [cx, y + h / 2, cz], hx, h / 2 + 0.04, hz, r, pick(r, CRAG), 0.05); y += h; } };
  for (let z = -D; z < D - 0.4; z += 1.0) for (const e of [-1, 1]) wall(e * (W + 0.38), z + 0.52, 0.42, 0.56);
  for (let x = -W; x < W - 0.4; x += 1.0) wall(x + 0.5, -D - 0.36, 0.56, 0.4);
  // the roof of rock, and the cap the hill's top is walked on
  t.box(-W - 0.5, up, -D - 0.5, W + 0.5, up + 0.7, D - 0.1, CRAG[1]!);
  t.box(-W - 0.55, high - 0.6, -D - 0.55, W + 0.55, high, D - 0.55, CRAG[2]!);
  for (const x of [-1.4, 0.3, 1.8]) t.box(x - 0.1, up - 0.2, -D, x + 0.1, up, D - 0.4, M.oak);
  // the front: stone round a doorway, a timber lintel, carved posts
  for (let y = -0.4, k = 0; y < up; y += 0.45, k++) for (const e of [-1, 1]) for (let a = 0.82; a < W + 0.2;) { const b = Math.min(W + 0.35, a + 0.5 + r() * 0.45 + (k % 2) * 0.1); t.box(e * a, y, D - 0.45, e * b - e * 0.015, Math.min(up, y + 0.44), D + r() * 0.04, pick(r, [M.stoneA, M.stoneB, M.stoneD, M.stone])); a = b; }
  t.box(-0.82, 2.6, D - 0.45, 0.82, up, D - 0.02, M.stone);
  for (const e of [-1, 1]) { t.box(e * 0.72, -0.1, D - 0.2, e * 0.92, 2.6, D + 0.14, M.oakB); carving(t, [e * 0.82, 0.3, D + 0.14], [e * 0.82, 2.4, D + 0.14], 0.14, [0, 0, 1]); }
  t.box(-1.15, 2.6, D - 0.25, 1.15, 2.88, D + 0.18, M.oakB); carving(t, [-1.0, 2.74, D + 0.18], [1.0, 2.74, D + 0.18], 0.17, [0, 0, 1]);
  seatLess.fit.doors.push({ p: [-0.69, 0.05, D - 0.14], a: [1, 0, 0], n: [0, 0, -1], w: 1.37, h: 2.5, rgb: M.oakC });
  // casks on their stillage along the back
  for (const [x, z] of CASKS) {
    for (const e of [-0.42, 0.42]) t.box(x + e - 0.07, 0, z - 0.45, x + e + 0.07, 0.34, z + 0.45, M.oak);
    t.cylinder("z", x, 0.82, z, 0.5, 1.05, 14, M.oakC, M.plank); t.cylinder("z", x, 0.82, z, 0.535, 0.4, 14, M.plankB); for (const q of [-0.42, 0.42]) t.cylinder("z", x, 0.82, z + q, 0.53, 0.06, 14, M.iron);
    t.cylinder("z", x, 0.56, z + 0.58, 0.04, 0.14, 6, M.gold); t.box(x - 0.09, 0.56, z + 0.62, x + 0.09, 0.59, z + 0.65, M.oakB);
  }
  // hams and sausages from a beam, cheeses on shelves, sacks of barley
  t.box(-W, 2.62, HAM.z - 0.06, W, 2.74, HAM.z + 0.06, M.oakB);
  for (const x of [-1.2, -0.5, HAM.x, 1.6]) { t.box(x - 0.008, 2.2, HAM.z - 0.008, x + 0.008, 2.62, HAM.z + 0.008, M.rope); t.ellipsoid(x, 2.04, HAM.z, 0.13, 0.22, 0.13, 0, 9, () => hex("#9a4e3a")); t.cylinder("y", x, 2.27, HAM.z, 0.028, 0.1, 6, M.cream); }
  for (const y of [0.55, 1.15, 1.75]) { t.box(-W, y, -0.9, -W + 0.45, y + 0.05, 1.5, M.oak); for (let z = -0.6; z < 1.4; z += 0.45) if (r() < 0.8) t.cylinder("y", -W + 0.22, y + 0.12, z, 0.15, 0.13, 10, pick(r, [hex("#e0bc5e"), hex("#d6a94a"), M.cream])); }
  for (const [x, y, z] of [[0, 0, 0], [0.05, 0, 0.55], [-0.02, 0.4, 0.26], [-0.5, 0, 0.3]] as const) { t.ellipsoid(SACKS.x + x, y + 0.22, SACKS.z + z, 0.27, 0.24, 0.27, x * 5, 9, () => M.sack); t.cylinder("y", SACKS.x + x, y + 0.45, SACKS.z + z, 0.07, 0.08, 7, M.rope); }
  seatLess.lamp(0.3, 2.5, -0.6, up - 0.15, [-W, 0, -D, W, up, D], 2.4);
  seatLess.lantern("+z", 1.45, 2.1, 1.8);
  return built(t, seatLess.fit);
}
