/**
 * Fittings: the moving and glowing bits of a building. A part can carry them (Part.fit) in its own space; the
 * World turns them into the world where each copy of the part stands.
 *  - Doors: a leaf on hinges that opens and closes with a tap. It is not baked into the building's mesh: the
 *    viewer draws all doors as one small mesh that is made again only while one swings. While a door is shut
 *    its cells on the world grid are solid (occupancy 3, like any smooth thing), so you can't walk through it;
 *    while it is open they are empty again.
 *  - Seats: the top of a bench, stool, pew or table, where the player can sit down (game/seats.ts).
 *  - Lights: a lamp's position and the box it lights (a room, or the street in front of a door). The viewer
 *    lights every fragment inside the box from that point (no light leaks through walls: outside the box it
 *    adds nothing), using the few lights nearest the eye.
 * Lamps and lanterns themselves are ordinary triangles in the part, painted with LAMP, which the shader draws
 * glowing. Glass painted GLASS (or any colour in GLASSES) is drawn clear in its own blended pass.
 */
import { Tris, hex } from "./farm-scene";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

/** the glowing colour of lamp glass and candle flames (the shader draws it as a light) */
export const LAMP: RGB = hex("#ffd58a");
/**
 * Any colour can glow: `glow(rgb)` marks it as giving off its own light (a flame, an ember), `glow(rgb, true)` as a
 * lamp that is lit only at night (by day it shows as plain coloured glass). The mark is carried in the colour
 * itself (2 or 4 is added to every channel, which no painted colour reaches), so it works in chunk meshes and
 * game layers alike; the shader takes it off again.
 */
export const glow = (rgb: readonly number[], night = false): RGB => rgb.map((v) => Math.min(1, v) + (night ? 4 : 2)) as unknown as RGB;
/** street lamp and lantern glass that is lit at night only */
export const LAMP_NIGHT: RGB = glow(LAMP, true);
/** a ship's running lights (lit at night only): port red, starboard green, the white stern and anchor lights */
export const NAV_RED: RGB = glow(hex("#ff3b2c"), true), NAV_GREEN: RGB = glow(hex("#2bff86"), true), NAV_WHITE: RGB = glow(hex("#fff1c8"), true);
/** clear window glass (drawn see-through, with sky reflections) */
export const GLASS: RGB = hex("#a9cbd6");
/** every colour drawn as clear glass (the farm house's panes too) */
export const GLASSES: RGB[] = [GLASS, hex("#2c4a6b")];

/**
 * A door in its part's space: the hinge at the foot of the leaf, on its inside face `p`, `a` the way the leaf runs
 * from the hinge when shut (level), `n` the way it swings open (level, into the room), its width, height, colour.
 */
export type DoorSpec = { p: V3; a: V3; n: V3; w: number; h: number; rgb: RGB };
/** a lamp in its part's space: where the light comes from, the box it lights [x0,y0,z0,x1,y1,z1], how bright */
export type LightSpec = { p: V3; box: number[]; k: number;
  /** lit only at night (a street lamp: off by day); its colour (linear, the lamps' honey if not given) */
  night?: boolean; rgb?: readonly number[] };
/**
 * Somewhere to sit in its part's space: the middle of the seat's top `p`, its half size along x and z (level, square to
 * the part), how high the top is above the floor in front of it, and `face` when it is sat on one way only (the
 * heading of someone sitting on it, the walker's yaw convention: forward is (-sin, -cos)). Without `face` a long seat
 * (a stone bench) is sat on from either long side, a table from any side, a stool facing wherever you came from.
 */
export type SeatKind = "bench" | "stool" | "table" | "pew";
export type SeatSpec = { p: V3; hx: number; hz: number; h: number; kind: SeatKind; face?: number };
/** a seat in the world: as SeatSpec, turned by the copy's yaw (its sides run along (c, -s) and (s, c)) */
export type Seat = { p: number[]; hx: number; hz: number; h: number; kind: SeatKind; yaw: number; face?: number };
export type Fit = { doors?: DoorSpec[]; lights?: LightSpec[]; seats?: SeatSpec[] };

/** a door in the world: hinge, shut direction, open direction (unit, level), size, how open it is now (0..1) */
export type Door = { p: number[]; a: number[]; n: number[]; w: number; h: number; tris: number[]; t: number; open: boolean;
  /** world cells made solid while it is shut (indices into its chunk's occupancy), to clear when it opens */
  cells: { ch: { occ: Uint8Array }; i: number }[] };
export type Light = { p: number[]; box: number[]; k: number; night?: boolean; rgb?: readonly number[];
  /** a soft halo is drawn round the lamp at night (the default for lamps; a fire's flames make their own) */
  halo?: number };
/** a light in the open: it lights a cube of half size `r` round itself */
export const openLight = (p: number[], k: number, r: number, rgb?: readonly number[], night?: boolean): Light =>
  ({ p, k, box: [p[0]! - r, p[1]! - r, p[2]! - r, p[0]! + r, p[1]! + r, p[2]! + r], rgb, night });

/** how far a door swings open (radians) and how long it takes (s) */
export const OPEN = 1.5, SWING_S = 0.45;
/** leaf thickness: toward the outside of the wall when shut */
const TH = 0.05;

/**
 * A plank door leaf in its own space: x across the leaf from the hinge (0..w), y up (0..h), z through it
 * (0 the inside face, TH the outside). Four boards with dark joints, ledges and a brace inside, two strap
 * hinges and a ring pull outside, a ring pull inside.
 */
export function leafTris(w: number, h: number, rgb: RGB) {
  const t = new Tris(), dk: RGB = [rgb[0] * 0.8, rgb[1] * 0.8, rgb[2] * 0.8], iron: RGB = hex("#2b2a29"), n = Math.max(3, Math.round(w / 0.22));
  t.box(0.004, 0.004, 0.012, w - 0.004, h - 0.004, TH - 0.012, dk); // (seen only through the joints)
  for (let i = 0; i < n; i++) t.box((i * w) / n + 0.004, 0, 0, ((i + 1) * w) / n - 0.004, h, TH, i % 2 ? rgb : [rgb[0] * 0.93, rgb[1] * 0.93, rgb[2] * 0.93]);
  for (const y of [0.32, h - 0.38]) t.box(0.06, y, -0.025, w - 0.06, y + 0.13, 0, dk); // ledges
  const bx = w - 0.12, by0 = 0.45, by1 = h - 0.45, L = Math.hypot(bx - 0.12, by1 - by0); // a brace between them
  t.obox([(0.12 + bx) / 2, (by0 + by1) / 2, -0.0125], [(bx - 0.12) / L, (by1 - by0) / L, 0], [-(by1 - by0) / L, (bx - 0.12) / L, 0], [0, 0, 1], [L / 2, 0.055, 0.0125], dk);
  for (const y of [0.36, h - 0.34]) { t.box(0, y, TH, w * 0.62, y + 0.05, TH + 0.008, iron); t.box(w * 0.62 - 0.03, y - 0.015, TH, w * 0.62 + 0.02, y + 0.065, TH + 0.01, iron); }
  for (const z of [TH + 0.012, -0.012]) { t.box(w - 0.15, 0.98, Math.min(z, z + 0.01) - 0.006, w - 0.13, 1.08, Math.max(z, z + 0.01) + 0.006, iron); }
  return t.a;
}

/** a wall lantern: an iron bracket out from the wall and a glass box with a flame; `p` on the wall, `out` away from it */
export function lantern(t: Tris, p: V3, out: V3) {
  const iron = hex("#2b2a29"), c: V3 = [p[0] + out[0] * 0.22, p[1], p[2] + out[2] * 0.22];
  const side: V3 = [-out[2], 0, out[0]];
  t.obox([p[0] + out[0] * 0.11, p[1] + 0.2, p[2] + out[2] * 0.11], out, [0, 1, 0], side, [0.11, 0.015, 0.015], iron);
  t.box(c[0] - 0.09, p[1] + 0.13, c[2] - 0.09, c[0] + 0.09, p[1] + 0.17, c[2] + 0.09, iron); // cap
  t.box(c[0] - 0.07, p[1] - 0.12, c[2] - 0.07, c[0] + 0.07, p[1] + 0.13, c[2] + 0.07, LAMP);
  t.box(c[0] - 0.08, p[1] - 0.16, c[2] - 0.08, c[0] + 0.08, p[1] - 0.12, c[2] + 0.08, iron);
}

/**
 * A street lamp: a stone foot, an iron post with a bracket arm and a four-sided lantern hanging from it, lit at
 * dusk (the glass is LAMP_NIGHT). In its own space: the post at the origin, the arm reaching out along +x.
 * `h` the height of the lantern's middle. The light is in its `fit` (night only, lighting the street round it).
 */
export function lampPost(h = 2.7): { t: Tris; fit: Fit } {
  const t = new Tris(), iron = hex("#2b2a29"), ironB = hex("#3a3836"), stone = hex("#b9ae99"), ax = 0.42;
  t.box(-0.17, -0.3, -0.17, 0.17, 0.22, 0.17, stone); t.box(-0.13, 0.22, -0.13, 0.13, 0.3, 0.13, stone);
  t.cylinder("y", 0, (0.3 + h + 0.45) / 2, 0, 0.045, h + 0.15, 6, iron, ironB);
  t.box(-0.07, h + 0.5, -0.07, 0.07, h + 0.6, 0.07, iron); // the finial
  t.box(0, h + 0.36, -0.025, ax + 0.06, h + 0.41, 0.025, iron); // the arm, and a brace under it
  t.obox([ax * 0.42, h + 0.2, 0], [0.83, 0.55, 0], [-0.55, 0.83, 0], [0, 0, 1], [0.2, 0.012, 0.012], iron);
  t.box(ax - 0.012, h + 0.24, -0.012, ax + 0.012, h + 0.38, 0.012, iron); // the hook
  t.box(ax - 0.13, h + 0.17, -0.13, ax + 0.13, h + 0.24, 0.13, iron); // the lantern's cap
  t.box(ax - 0.1, h - 0.16, -0.1, ax + 0.1, h + 0.17, 0.1, LAMP_NIGHT);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) t.box(ax + dx * 0.1 - 0.012, h - 0.18, dz * 0.1 - 0.012, ax + dx * 0.1 + 0.012, h + 0.18, dz * 0.1 + 0.012, iron);
  t.box(ax - 0.11, h - 0.21, -0.11, ax + 0.11, h - 0.16, 0.11, iron);
  return { t, fit: { lights: [{ p: [ax, h, 0], box: [ax - 8, -1.5, -8, ax + 8, h + 3, 8], k: 4.2, night: true }] } };
}

/** a lamp hanging from a ceiling at height `top`: a chain, an iron frame and glowing glass, the light at its middle */
export function hangingLamp(t: Tris, x: number, y: number, z: number, top: number) {
  const iron = hex("#2b2a29");
  t.box(x - 0.012, y + 0.2, z - 0.012, x + 0.012, top, z + 0.012, iron);
  t.box(x - 0.13, y + 0.16, z - 0.13, x + 0.13, y + 0.2, z + 0.13, iron);
  t.box(x - 0.1, y - 0.14, z - 0.1, x + 0.1, y + 0.16, z + 0.1, LAMP);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) t.box(x + dx * 0.105 - 0.01, y - 0.16, z + dz * 0.105 - 0.01, x + dx * 0.105 + 0.01, y + 0.18, z + dz * 0.105 + 0.01, iron);
  t.box(x - 0.12, y - 0.18, z - 0.12, x + 0.12, y - 0.14, z + 0.12, iron);
}

/** the leaf's corner points now (for picking): hinge + x·along + y·up + z·through */
export function leafAxes(d: Door) {
  const q = d.t * d.t * (3 - 2 * d.t) * OPEN, c = Math.cos(q), s = Math.sin(q);
  const along = [c * d.a[0]! + s * d.n[0]!, 0, c * d.a[2]! + s * d.n[2]!];
  const thru = [s * d.a[0]! - c * d.n[0]!, 0, s * d.a[2]! - c * d.n[2]!]; // inside face → outside face
  return { along, thru };
}

/** every door's leaf in the world as it stands now (7 floats a vertex, drawn smooth) */
export function doorsMesh(doors: Door[]) {
  let n = 0;
  for (const d of doors) n += d.tris.length / 6;
  const f = new Float32Array(n * 7);
  let o = 0;
  for (const d of doors) {
    const { along, thru } = leafAxes(d), p = d.p;
    for (let i = 0; i < d.tris.length; i += 6, o += 7) {
      const x = d.tris[i]!, y = d.tris[i + 1]!, z = d.tris[i + 2]!;
      f[o] = p[0]! + along[0]! * x + thru[0]! * z; f[o + 1] = p[1]! + y; f[o + 2] = p[2]! + along[2]! * x + thru[2]! * z;
      f[o + 3] = d.tris[i + 3]!; f[o + 4] = d.tris[i + 4]!; f[o + 5] = d.tris[i + 5]!; f[o + 6] = 41;
    }
  }
  return f;
}

/** where a ray first meets a door's leaf (as a box), or Infinity */
export function rayDoor(d: Door, o: number[], dir: number[]) {
  const { along, thru } = leafAxes(d), up = [0, 1, 0];
  // the leaf's box: centre and half sizes along its three axes
  const c = [0, 1, 2].map((k) => d.p[k]! + along[k]! * d.w / 2 + up[k]! * d.h / 2 + thru[k]! * TH / 2);
  const ax = [along, up, thru], hs = [d.w / 2, d.h / 2, TH / 2 + 0.05];
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    const a = ax[k]!, e = a[0]! * (c[0]! - o[0]!) + a[1]! * (c[1]! - o[1]!) + a[2]! * (c[2]! - o[2]!), f = a[0]! * dir[0]! + a[1]! * dir[1]! + a[2]! * dir[2]!;
    if (Math.abs(f) < 1e-9) { if (Math.abs(e) > hs[k]!) return Infinity; continue; }
    let ta = (e + hs[k]!) / f, tb = (e - hs[k]!) / f;
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
