/**
 * What the castle and the church are built of: curtain walls with a walk along the top, round towers, a gatehouse with a
 * room for the winch, a stone keep, and a long stone hall that is a great hall or a church by what stands in it. Same
 * look as the rest of the realm (kit.ts): rough grey stone, oak, slate and shingle.
 *
 * Every thing is centred on its origin, stands on y = 0 and faces +z (a wall's outside, a building's front door).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { Mason, PI, medHouse, opening, type Hole, type Side } from "../island/med-kit";
import { LAMP, glow, type SeatSpec } from "../farm/fittings";
import { M, built, pick, rubble, shingle, slate, type RGB } from "./kit";

type V3 = readonly [number, number, number];
const STONES = [M.stoneA, M.stoneB, M.stoneC, M.stoneD], SIDES = ["+z", "-z", "+x", "-x"] as const;
const FIRE = glow(hex("#ff9a3c")), FIREB = glow(hex("#ffcf6a"));

/** the curtain wall: how high its walk is, half as thick as this, and a length of it */
export const WALL = { walk: 6, half: 0.9, run: 8 };
/** a round tower: how wide (to its outer face), how high its top floor is */
export const DRUM = { r: 3.6, top: 10.4 };
/** the gatehouse: half its width and its depth, half the way through, how high that is, its room's floor and its roof */
export const GATE = { hx: 7.4, hz: 3.4, way: 2.3, arch: 4.4, room: 6, roof: 9.6 };

/** merlons along x at the outer edge `z` (they stand z0..z1), from a0 to a1, on a parapet from `y` */
function battlement(t: Tris, a0: number, a1: number, z0: number, z1: number, y: number, r: () => number) {
  t.box(a0, y, z0, a1, y + 0.95, z1, M.stone);
  const n = Math.max(1, Math.round((a1 - a0) / 1.6)), w = (a1 - a0) / n;
  for (let k = 0; k < n; k++) { const x = a0 + (k + 0.22) * w; t.box(x, y + 0.95, z0, x + w * 0.56, y + 1.65, z1, pick(r, [M.stone, M.stoneA])); t.box(x - 0.04, y + 1.65, z0 - 0.04, x + w * 0.56 + 0.04, y + 1.74, z1 + 0.04, M.stoneC); }
}
/** stones standing out of a face across z (`out`: which way it looks), x a0..a1, y y0..y1 */
function stones(t: Tris, a0: number, a1: number, y0: number, y1: number, z: number, out: number, r: () => number, dense = 0.42) {
  for (let y = y0, k = 0; y < y1 - 0.25; y += 0.42, k++) for (let a = a0 + (k % 2) * 0.35; a < a1 - 0.35; a += 0.75) if (r() < dense) {
    const w = 0.4 + r() * 0.3, d = 0.02 + r() * 0.02; t.box(a, y, Math.min(z, z + out * d), Math.min(a1, a + w), y + 0.3 + r() * 0.08, Math.max(z, z + out * d), pick(r, STONES));
  }
}

/** a length of curtain wall along x, its outside to +z */
export function curtain(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), L = WALL.run / 2, h = WALL.half, W = WALL.walk;
  t.box(-L, -1.6, -h, L, W - 0.12, h, M.stone); t.box(-L, -1.6, h, L, 0.7, h + 0.22, M.stoneB); // the wall, and its battered foot
  for (let x = -L, k = 0; x < L - 0.01; x += 0.8, k++) t.box(x, W - 0.12, -h - 0.08, x + 0.8, W, h, k % 2 ? M.stoneA : M.stoneB);
  stones(t, -L + 0.05, L - 0.05, 0.8, W - 0.5, h, 1, r); stones(t, -L + 0.05, L - 0.05, 0.2, W - 0.4, -h, -1, r, 0.3);
  for (let a = -L + 0.2; a < L - 0.2; a += 0.8) t.box(a, W - 0.5, h, a + 0.3, W - 0.12, h + 0.24, M.stoneB); // corbels
  battlement(t, -L, L, h - 0.18, h + 0.24, W, r);
  return built(t);
}
/** steps up the inside of a wall to its walk: they climb toward +x, against the wall's inner face at z = 0, standing out to -z */
export const STEPS = { n: 32, run: 0.3, wide: 1.3 };
export function wallSteps(): Part[] {
  const t = new Tris(2, true), { n, run, wide } = STEPS, up = WALL.walk / n;
  for (let i = 0; i < n; i++) t.box((i - n / 2) * run, -0.4, -wide, (i + 1 - n / 2) * run, (i + 1) * up - (i === n - 1 ? 0.004 : 0), 0, i % 2 ? M.stoneA : M.stoneB);
  return built(t);
}

/** a round tower on a corner: walls meet it from +x and +z at the height of their walk, and its foot has a door between them */
export function drumTower(): Part[] {
  const r = rng(631), t = new Tris(2, true), n = 16, R = DRUM.r, T = 0.7, top = DRUM.top, mid = R - T / 2, half = (R * Math.tan(Math.PI / n)) + 0.02, W = WALL.walk;
  /** (`side`: moved along the ring) */
  const seg = (k: number, y0: number, y1: number, r0: number, r1: number, c: RGB, w = half, side = 0) => {
    if (y1 - y0 < 0.01) return; const a = (k / n) * Math.PI * 2, C = Math.cos(a), S = Math.sin(a), m = (r0 + r1) / 2;
    t.obox([C * m - S * side, (y0 + y1) / 2, S * m + C * side], [-S, 0, C], [0, 1, 0], [C, 0, S], [(w * m) / mid, (y1 - y0) / 2, (r1 - r0) / 2], c);
  };
  for (let k = 0; k < n; k++) {
    const shade = k % 2 ? M.stone : [M.stone[0] * 0.97, M.stone[1] * 0.97, M.stone[2] * 0.97] as RGB;
    /** what is left open in this side: the doors to the wall walks, the foot's door, arrow slits */
    const gaps: [number, number][] = k === 0 || k === 4 ? [[W, W + 2.2]] : k === 2 ? [[0.2, 2.4]] : [];
    let y = -1.6; for (const [a, b] of gaps) { seg(k, y, a, R - T, R, shade); y = b; }
    // (beside a door the ring stands back, or the way through is no wider than you are)
    for (const [q, a, b] of [[2, 0.2, 2.4], [0, W, W + 2.2], [4, W, W + 2.2]] as const) {
      const e = ((k - q + 24) % 16) - 8; if (Math.abs(e) !== 1) continue;
      if (a > y) seg(k, y, a, R - T, R, shade);
      seg(k, a, b, R - T, R, shade, half - 0.16, e * 0.16); y = b;
    }
    seg(k, y, top, R - T, R, shade);
    seg(k, -1.6, 0.2, R - 0.05, R + 0.2, M.stoneB);
    for (let q = 0; q < 9; q++) { const yy = 0.4 + q * 1.05 + r() * 0.5; if (gaps.some(([a, b]) => yy + 0.4 > a - 0.1 && yy < b + 0.1) || yy > top - 0.9) continue; seg(k, yy, yy + 0.3 + r() * 0.1, R, R + 0.03 + r() * 0.02, pick(r, STONES), half * (0.35 + r() * 0.5)); }
    if (k % 4 === 2 && k !== 2) for (const yy of [1.5, 7]) seg(k, yy, yy + 1.2, R - 0.02, R + 0.045, M.dark, 0.07); // arrow slits
    seg(k, top - 0.45, top, R, R + 0.32, M.stoneB, half * 0.6);
    seg(k, top, top + 0.95, R - 0.1, R + 0.34, M.stone); if (k % 2) { seg(k, top + 0.95, top + 1.7, R - 0.1, R + 0.34, M.stoneA); seg(k, top + 1.7, top + 1.78, R - 0.14, R + 0.38, M.stoneC, half * 1.04); }
  }
  const ri = R - T + 0.12;
  t.cylinder("y", 0, -0.2, 0, ri, 0.8, n, M.stoneB); t.cylinder("y", 0, W - 0.1, 0, ri, 0.2, n, M.floorA); t.cylinder("y", 0, top - 0.1, 0, ri, 0.2, n, M.stoneB);
  for (const z of [-1.5, 0, 1.5]) for (const y of [W - 0.42, top - 0.42]) t.box(-Math.sqrt(ri * ri - z * z), y, z - 0.1, Math.sqrt(ri * ri - z * z), y + 0.22, z + 0.1, M.oak);
  // the ladder, up through both floors (climbed with a button: castle-life.ts)
  for (const x of [-0.28, 0.28]) t.box(x - 0.04, 0.2, -2.5, x + 0.04, top - 0.5, -2.42, M.oak); for (let y = 0.5; y < top - 0.6; y += 0.35) t.box(-0.26, y, -2.49, 0.26, y + 0.05, -2.43, M.oakC);
  t.cylinder("y", 0, top + 1.9, 0, 0.05, 3.8, 6, M.oak); for (let k = 0; k < 4; k++) t.box(0.05 + k * 0.4, top + 2.55 + k * 0.06, -0.012 + Math.sin(k * 1.6) * 0.05, 0.05 + (k + 1) * 0.4, top + 3.7 - k * 0.06, 0.012 + Math.sin(k * 1.6) * 0.05, k % 2 ? M.gold : M.blue);
  const m = new Mason(t, R, R, r); m.lamp(0, 2.5, 0, W - 0.4, [-ri, 0, -ri, ri, W - 0.4, ri], 2.2); m.lamp(0, W + 2.3, 0, top - 0.4, [-ri, W, -ri, ri, top - 0.3, ri], 2.2);
  return built(t, m.fit);
}

/** the gatehouse: a way through along z wide enough for a wagon, solid flanks, the winch's room over it, a roof to look out from */
export function gatehouse(): Part[] {
  const r = rng(641), t = new Tris(2, true), { hx, hz, way, arch, room, roof } = GATE, T = 0.7;
  for (const e of [-1, 1]) {
    const a = e < 0 ? -hx : way, b = e < 0 ? -way : hx;
    t.box(a, -1.6, -hz, b, room - 0.2, hz, M.stone); t.box(a, -1.6, hz, b, 0.8, hz + 0.22, M.stoneB);
    stones(t, a + 0.05, b - 0.05, 0.9, roof - 0.7, hz, 1, r); stones(t, a + 0.05, b - 0.05, 0.3, roof - 0.7, -hz, -1, r, 0.3);
    const px = e * (hx - 2); for (const [w, d] of [[1.5, 0.55], [1.0, 0.9]] as const) { t.box(px - w, -1.6, hz, px + w, roof, hz + d, M.stone); } stones(t, px - 0.95, px + 0.95, 0.9, roof - 0.6, hz + 0.9, 1, r); // a turret on the front
    t.box(px - 0.06, 3.2, hz + 0.9, px + 0.06, 4.5, hz + 0.93, M.dark); t.box(px - 0.06, 7, hz + 0.9, px + 0.06, 8.3, hz + 0.93, M.dark);
    // the arch: cut stones stepping in
    for (let k = 0; k < 4; k++) t.box(e < 0 ? -way : way - 0.28 * (4 - k) * 0.45, arch - 0.9 + (3 - k) * -0.0 + k * 0.24, -hz + 0.01, e < 0 ? -way + 0.28 * (k + 1) * 0.45 : way, arch - 0.62 + k * 0.24, hz + 0.02, M.stoneC);
    t.box(e * way - 0.1, 0, -hz + 0.9, e * way + 0.1, 0.4, hz - 0.9, M.stoneC); // guard stones
  }
  t.box(-way, arch, -hz, way, room - 0.2, hz, M.stone); t.box(-hx, room - 0.2, -hz, hx, room - 0.004, hz, M.stone); t.box(-hx + 0.5, room - 0.1, -hz + 0.5, hx - 0.5, room, hz - 0.5, M.floorB); // (stone to its faces, boards inside)
  for (let k = 0; k < 9; k++) t.box(-way + k * 0.52, arch, hz, -way + k * 0.52 + 0.46, arch + 0.5, hz + 0.08, pick(r, STONES));
  // the room: doors to both wall walks
  t.box(-hx, room, hz - T, hx, roof - 0.2, hz, M.stone); t.box(-hx, room, -hz, hx, roof - 0.2, -hz + T, M.stone);
  for (const e of [-1, 1]) { const x0 = e < 0 ? -hx : hx - T, x1 = x0 + T; t.box(x0, room, -hz, x1, roof - 0.2, -0.65, M.stone); t.box(x0, room, 0.65, x1, roof - 0.2, hz, M.stone); t.box(x0, room + 2.2, -0.65, x1, roof - 0.2, 0.65, M.stone); }
  for (let x = -hx + 0.8; x < hx; x += 1.4) t.box(x, roof - 0.42, -hz + 0.2, x + 0.16, roof - 0.2, hz - 0.2, M.oak);
  t.box(-hx, roof - 0.2, -hz, hx, roof, hz, M.stoneB); battlement(t, -hx, hx, hz - 0.1, hz + 0.3, roof, r); battlement(t, -hx, hx, -hz - 0.3, -hz + 0.1, roof, r);
  for (const e of [-1, 1]) { const x0 = e < 0 ? -hx - 0.3 : hx - 0.1; t.box(x0, roof, -hz, x0 + 0.4, roof + 0.95, hz, M.stone); for (let z = -hz + 0.6; z < hz - 0.6; z += 1.6) t.box(x0, roof + 0.95, z, x0 + 0.4, roof + 1.65, z + 0.9, M.stoneA); }
  // the winch: a drum on two posts with bars through it, and the ladder to the roof
  for (const x of [-1.1, 1.0]) t.box(x, room, 1.3, x + 0.12, room + 1.05, 1.7, M.oak);
  t.cylinder("x", 0, room + 0.9, 1.5, 0.2, 2.1, 10, M.oakC, M.oakB); for (const x of [-0.35, 0, 0.35]) t.cylinder("x", x, room + 0.9, 1.5, 0.23, 0.1, 10, M.rope);
  for (const [dy, dz] of [[0.55, 0], [0, 0.55]] as const) t.obox([0.75, room + 0.9, 1.5], [0, dy ? 1 : 0, dz ? 1 : 0], [1, 0, 0], [0, dy ? 0 : 1, dz ? 0 : 1], [0.55, 0.03, 0.03], M.plank);
  for (const x of [4.4, 4.96]) t.box(x, room, -2.4, x + 0.08, roof - 0.2, -2.32, M.oak); for (let y = room + 0.3; y < roof - 0.3; y += 0.35) t.box(4.44, y, -2.39, 5.0, y + 0.05, -2.33, M.oakC);
  // two long banners beside the arch
  for (const e of [-1, 1]) { const x = e * 3.0; t.box(x - 0.42, 4.6, hz + 0.03, x + 0.42, 8.2, hz + 0.06, M.blue); t.box(x - 0.5, 8.2, hz + 0.02, x + 0.5, 8.28, hz + 0.1, M.oak); t.cylinder("z", x, 6.9, hz + 0.07, 0.24, 0.03, 8, M.gold); t.box(x - 0.42, 4.9, hz + 0.062, x + 0.42, 5.05, hz + 0.068, M.gold); }
  const m = new Mason(t, hx, hz, r); m.lamp(0, room + 2.3, 0, roof - 0.42, [-hx, room, -hz, hx, roof, hz], 2.6);
  for (const e of [-1, 1]) m.lantern("-z", e * 2.9, 2.6); for (const e of [-1, 1]) m.lantern("+z", e * 2.75, 2.7);
  return built(t, m.fit);
}
/** the portcullis: an oak grid shod with iron, its foot at y = 0 (the gate moves it: works.ts) */
export function portcullis(): number[] {
  const t = new Tris(2, true), w = GATE.way - 0.06, h = GATE.arch - 0.1;
  for (let x = -w; x < w + 0.01; x += (2 * w - 0.14) / 8) { t.box(x, 0.18, -0.07, x + 0.14, h, 0.07, M.oakB); t.cone(x + 0.07, 0, 0, 0.07, 0.2, 4, M.iron); }
  for (let y = 0.45; y < h; y += 0.55) t.box(-w, y, -0.09, w, y + 0.12, 0.09, M.oak);
  return t.a;
}

/** the keep: four storeys of bare stone with stairs all the way up, and a walk round the top (the house is the same as any other: medHouse) */
export const KEEP = { hx: 5.755, hz: 5.255, floors: 4 };
export function keep(): Part[] {
  const { hx, hz, floors } = KEEP;
  return medHouse({ seed: 651, hx, hz, floors, roof: "flat", plaster: M.stone, shutter: M.oak, door: 1, style: {
    pitch: 1, roof: () => {}, stone: M.stone, stoneTo: () => 0.2 + floors * 2.9 + 0.55, timber: M.stoneC, floorA: M.floorA, floorB: M.floorB, chimney: M.stone, tank: M.stoneB,
    skin: (m, holes, y) => {
      const t = m.t, r = m.r, top = y.Yw + 0.75;
      for (const s of SIDES) {
        const L = s[1] === "z" ? hx : hz; rubble(m, s, 0.45, top - 0.7, holes[s], 0.55);
        for (const e of [-1, 1]) m.wb(s, e > 0 ? L - 0.9 : -L - 0.22, e > 0 ? L + 0.22 : -L + 0.9, -1.4, top + 0.3, -0.22, 0, M.stoneA); // corner buttresses
        for (let a = -L; a < L; a += 0.7) m.wb(s, a, a + 0.3, top - 0.5, top - 0.1, -0.3, 0, M.stoneB);
        m.wb(s, -L - 0.3, L + 0.3, top - 0.1, top + 0.25, -0.3, 0.05, M.stone);
        for (let a = -L - 0.3, k = 0; a < L + 0.2; a += 0.85, k++) if (k % 2 === 0) { m.wb(s, a, Math.min(L + 0.3, a + 0.85), top + 0.25, top + 0.95, -0.3, 0.05, M.stoneA); m.wb(s, a - 0.03, Math.min(L + 0.33, a + 0.88), top + 0.95, top + 1.03, -0.33, 0.08, M.stoneC); }
      }
      // turrets on the front corners, and the lord's banner
      for (const e of [-1, 1]) { const x = e * (hx - 0.35), z = hz - 0.35; t.cylinder("y", x, top + 1.1, z, 0.95, 3.2, 10, M.stone); t.cone(x, top + 2.7, z, 1.2, 2.0, 10, M.slateB); }
      t.cylinder("y", 0, top + 2.4, -hz + 0.8, 0.06, 5, 6, M.oak); for (let k = 0; k < 5; k++) t.box(0.06 + k * 0.45, top + 3.3 + k * 0.06, -hz + 0.79 + Math.sin(k * 1.6) * 0.06, 0.06 + (k + 1) * 0.45, top + 4.8 - k * 0.06, -hz + 0.815 + Math.sin(k * 1.6) * 0.06, k % 2 ? M.gold : M.blue);
    },
  } });
}

/** a long stone hall: its door in the gable end at +z, tall windows down both sides, oak trusses under a steep roof */
export type Hall = { seed: number; hx: number; hz: number; wall: number; roof: "slate" | "shingle"; glass: RGB };
export function stoneHall(o: Hall, inside: (t: Tris, m: Mason, r: () => number) => void): Part[] {
  const { hx, hz, wall: Yw } = o, r = rng(o.seed), t = new Tris(2, true), m = new Mason(t, hx, hz, r), P = 1.05, ix = hx - PI, iz = hz - PI, F = 0.2;
  const holes: Record<Side, Hole[]> = { "+z": [{ a0: -0.8, a1: 0.8, y0: F, y1: F + 2.7 }], "-z": [{ a0: -0.6, a1: 0.6, y0: Yw - 2.2, y1: Yw + 0.6 }], "+x": [], "-x": [] };
  const n = Math.floor((2 * hz - 2) / 2.7); for (let k = 0; k < n; k++) for (const s of ["+x", "-x"] as const) { const a = (k - (n - 1) / 2) * 2.7; holes[s].push({ a0: a - 0.38, a1: a + 0.38, y0: 1.7, y1: Yw - 0.7 }); }
  for (const s of SIDES) {
    const L = s[1] === "z" ? hx : hz;
    m.wall(s, -0.8, Yw, holes[s], M.stone); rubble(m, s, 0.5, Yw - 0.3, holes[s], 0.6);
    m.panel(s, -L - 0.1, L + 0.1, -0.8, 0.45, -0.1, 0, M.stoneB, holes[s].filter((q) => q.y0 < 0.5));
    if (s[1] === "x") for (let k = 0; k <= n; k++) { const a = (k - n / 2) * 2.7; m.wb(s, a - 0.28, a + 0.28, -0.8, Yw - 1.4, -0.62, 0, M.stone); m.wb(s, a - 0.28, a + 0.28, Yw - 1.4, Yw - 0.7, -0.34, 0, M.stoneA); } // buttresses
    for (const q of holes[s]) opening(m, s, q, q.a1 > 0.7 ? "door" : "slit", M.oak, r, { timber: M.stoneC, glass: o.glass, door: M.oakC });
  }
  for (const s of ["+z", "-z"] as const) m.wall(s, Yw, Yw + hx * P, [], M.stone, { lim: (y) => hx - (y - Yw) / P });
  // over the door: a round window of cut stones
  t.cylinder("z", 0, Yw + 0.2, hz + 0.01, 0.62, 0.05, 14, o.glass); for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2, C = Math.cos(a), S = Math.sin(a); t.obox([C * 0.7, Yw + 0.2 + S * 0.7, hz + 0.05], [-S, C, 0], [C, S, 0], [0, 0, 1], [0.17, 0.09, 0.06], k % 2 ? M.stoneC : M.stoneA); }
  for (let x = -ix; x < ix - 0.01; x += 0.7) for (let z = -iz; z < iz - 0.01; z += 0.7) t.box(x, -0.3, z, Math.min(ix, x + 0.69), F - r() * 0.006, Math.min(iz, z + 0.69), pick(r, [M.stoneA, M.stoneB, M.stoneC, M.stone]));
  const R = { t, ridge: "z" as const, ha: hz, hs: hx, Yw, p: P }; (o.roof === "slate" ? slate : shingle)(R, r);
  for (let k = 0; k <= n; k++) { // a truss at every buttress: tie, king post, struts
    const z = (k - n / 2) * 2.7; t.box(-ix, Yw - 0.12, z - 0.1, ix, Yw + 0.12, z + 0.1, M.oak); t.box(-0.09, Yw + 0.12, z - 0.09, 0.09, Yw + hx * P - 0.25, z + 0.09, M.oakB);
    for (const e of [-1, 1]) t.obox([e * hx * 0.27, Yw + hx * P * 0.32, z], [e * 0.69, 0.724, 0], [-e * 0.724, 0.69, 0], [0, 0, 1], [hx * 0.3, 0.07, 0.07], M.oakC);
  }
  for (const z of [-hz * 0.4, hz * 0.4]) m.lamp(0, Yw - 1.1, z, Yw - 0.12, [-ix, 0, -iz, ix, Yw + hx * P, iz], 3.0);
  for (const e of [-1, 1]) m.lantern("+z", e * 1.25, 2.4, 1.8);
  inside(t, m, r);
  return built(t, m.fit);
}

/** a trestle table along z with a bench down each side */
export function longTable(t: Tris, m: Mason, x: number, z0: number, z1: number, F = 0.2) {
  t.box(x - 0.42, F + 0.7, z0, x + 0.42, F + 0.76, z1, M.plank); for (const z of [z0 + 0.3, z1 - 0.38]) { t.box(x - 0.34, F, z, x - 0.26, F + 0.7, z + 0.08, M.oak); t.box(x + 0.26, F, z, x + 0.34, F + 0.7, z + 0.08, M.oak); t.box(x - 0.3, F + 0.3, z + 0.01, x + 0.3, F + 0.38, z + 0.07, M.oakC); }
  for (const e of [-1, 1]) {
    const b = x + e * 0.78; t.box(b - 0.15, F + 0.4, z0 + 0.05, b + 0.15, F + 0.45, z1 - 0.05, M.plankB); for (const z of [z0 + 0.3, z1 - 0.38]) t.box(b - 0.1, F, z, b + 0.1, F + 0.4, z + 0.08, M.oak);
    m.fit.seats.push({ p: [b, F + 0.45, (z0 + z1) / 2], hx: 0.15, hz: (z1 - z0) / 2 - 0.05, h: 0.45, kind: "bench", face: e > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
}

/** the great hall: the high seat on a dais at the far end, two long tables, a hearth in the side wall, banners */
export const HALL = { hx: 4.5, hz: 8, wall: 5.2 };
/** where the lord sits, and the hearth (the hall's own space) */
export const THRONE = { x: 0, z: -6.5, y: 0.56 }, HEARTH = { x: HALL.hx - PI - 1.0, z: -2.7 };
export const greatHall = () => stoneHall({ seed: 661, ...HALL, roof: "slate", glass: hex("#c9b27a") }, (t, m) => {
  const ix = HALL.hx - PI, iz = HALL.hz - PI, F = 0.2;
  t.box(-ix, F, -iz, ix, F + 0.18, -4.6, M.stoneA); t.box(-ix, F + 0.18, -iz, ix, F + 0.36, -5.0, M.floorA);
  // two high seats: carved oak, blue cloth
  for (const [x, s] of [[0, 1], [1.5, 0.85]] as const) { const y = F + 0.36, z = THRONE.z; t.box(x - 0.36 * s, y, z - 0.3, x + 0.36 * s, y + 0.46, z + 0.3, M.oakC); t.box(x - 0.3 * s, y + 0.46, z - 0.26, x + 0.3 * s, y + 0.52, z + 0.28, M.blue); t.box(x - 0.4 * s, y, z - 0.42, x + 0.4 * s, y + 1.75 * s, z - 0.3, M.oak); t.box(x - 0.3 * s, y + 0.6, z - 0.3, x + 0.3 * s, y + 1.45 * s, z - 0.27, M.blue); t.ellipsoid(x, y + 1.85 * s, z - 0.36, 0.1, 0.1, 0.1, 0, 6, () => M.gold); for (const e of [-1, 1]) t.box(x + e * 0.36 * s - 0.05, y + 0.46, z - 0.3, x + e * 0.36 * s + 0.05, y + 0.72, z + 0.3, M.oak); }
  m.fit.seats.push({ p: [1.5, F + 0.88, THRONE.z], hx: 0.26, hz: 0.26, h: 0.52, kind: "stool" });
  for (const x of [-1.75, 1.5]) longTable(t, m, x, -3.6, 3.8);
  // the hearth
  const L = ix, z = HEARTH.z; t.box(L - 0.85, F, z - 1.0, L, F + 0.18, z + 1.0, M.stoneB); for (const e of [-1, 1]) t.box(L - 0.6, F, z + e * 0.95 - 0.15, L, F + 1.5, z + e * 0.95 + 0.15, M.stoneC); t.box(L - 0.7, F + 1.5, z - 1.15, L, F + 1.75, z + 1.15, M.stoneC); t.box(L - 0.5, F + 1.75, z - 0.8, L, HALL.wall - 0.2, z + 0.8, M.stone);
  for (let k = 0; k < 4; k++) t.cylinder("z", L - 0.3 - (k % 2) * 0.18, F + 0.25 + (k > 1 ? 0.14 : 0), z, 0.08, 0.9, 6, M.oakB); for (let k = 0; k < 6; k++) t.cone(L - 0.38 + (k % 2) * 0.12, F + 0.32, z - 0.3 + k * 0.12, 0.09, 0.35 + (k % 3) * 0.12, 5, k % 2 ? FIRE : FIREB);
  m.fit.lights.push({ p: [L - 1.0, F + 0.8, z], box: [-ix, 0, -iz, ix, HALL.wall + 4, iz], k: 3, rgb: [1, 0.55, 0.22] });
  for (const s of [-1, 1]) for (const q of [-4.2, 0, 4.2]) { const x = s * (ix - 0.03); t.box(Math.min(x, x + s * 0.02), 2.2, q - 0.32, Math.max(x, x + s * 0.02), 4.6, q + 0.32, q ? M.blue : M.red); t.box(Math.min(x, x - s * 0.01), 3.5, q - 0.12, Math.max(x, x - s * 0.01), 3.8, q + 0.12, M.gold); }
  t.box(-0.6, F + 0.003, -4.6, 0.6, F + 0.012, iz - 0.6, M.red); // the carpet
});

/** the church: pews, an altar with candles, a font by the door */
export const CHURCH = { hx: 4.1, hz: 6.6, wall: 5.4 };
export const ALTAR = { x: 0, z: -5.2 }, FONT = { x: -2.3, z: 4.4 };
export const church = () => stoneHall({ seed: 671, ...CHURCH, roof: "slate", glass: hex("#5f86b8") }, (t, m) => {
  const ix = CHURCH.hx - PI, iz = CHURCH.hz - PI, F = 0.2;
  t.box(-ix, F, -iz, ix, F + 0.18, -3.8, M.stoneC); t.box(-1.0, F + 0.18, -5.55, 1.0, F + 1.1, -4.9, M.stoneA); t.box(-1.1, F + 1.1, -5.62, 1.1, F + 1.18, -4.83, M.cream); t.box(-0.35, F + 0.3, -4.9, 0.35, F + 1.12, -4.86, M.gold);
  t.box(-0.05, F + 1.18, -5.4, 0.05, F + 2.1, -5.32, M.gold); t.box(-0.3, F + 1.7, -5.4, 0.3, F + 1.8, -5.32, M.gold);
  for (const x of [-0.75, 0.75]) { t.cylinder("y", x, F + 1.32, -5.3, 0.045, 0.28, 7, M.cream); t.cone(x, F + 1.46, -5.3, 0.03, 0.1, 5, LAMP); }
  for (let z = -2.6; z < 3.4; z += 1.1) for (const [a, b] of [[-ix + 0.25, -0.7], [0.7, ix - 0.25]] as const) {
    t.box(a, F + 0.42, z, b, F + 0.47, z + 0.4, M.plank); t.box(a, F + 0.47, z + 0.36, b, F + 0.95, z + 0.42, M.oakC); for (const x of [a + 0.05, b - 0.12]) t.box(x, F, z + 0.02, x + 0.07, F + 0.42, z + 0.4, M.oak);
    m.fit.seats.push({ p: [(a + b) / 2, F + 0.47, z + 0.18], hx: (b - a) / 2, hz: 0.18, h: 0.47, kind: "pew", face: 0 });
  }
  t.cylinder("y", FONT.x, F + 0.4, FONT.z, 0.2, 0.8, 8, M.stoneB); t.cylinder("y", FONT.x, F + 0.9, FONT.z, 0.42, 0.25, 8, M.stoneC, M.slateC);
  // a rack of candles by the wall
  t.box(ix - 0.5, F + 0.75, 3.6, ix - 0.1, F + 0.8, 4.8, M.iron); for (const z of [3.65, 4.7]) t.box(ix - 0.33, F, z, ix - 0.27, F + 0.75, z + 0.06, M.iron); for (let k = 0; k < 7; k++) { t.cylinder("y", ix - 0.3 + (k % 2) * 0.14 - 0.07, F + 0.87, 3.72 + k * 0.16, 0.025, 0.14, 6, M.cream); if (k % 3) t.cone(ix - 0.3 + (k % 2) * 0.14 - 0.07, F + 0.94, 3.72 + k * 0.16, 0.02, 0.07, 5, LAMP); }
});
/** where the candles are, in the church's space */
export const CANDLES = { x: CHURCH.hx - PI - 0.9, z: 4.2 };

/** the bell tower beside the church: open arches round the bell, a slate spire */
export function bellTower(): Part[] {
  const r = rng(681), t = new Tris(2, true), h = 1.955, m = new Mason(t, h, h, r), Yw = 11, ii = h - PI, holes: Record<Side, Hole[]> = { "+z": [{ a0: -0.5, a1: 0.5, y0: 0.2, y1: 2.4 }], "-z": [], "+x": [], "-x": [] };
  for (const s of SIDES) { holes[s].push({ a0: -0.12, a1: 0.12, y0: 4.6, y1: 5.7 }, { a0: -0.7, a1: 0.7, y0: 8.4, y1: 10.4 }); }
  for (const s of SIDES) {
    m.wall(s, -0.8, Yw, holes[s], M.stone); rubble(m, s, 0.5, Yw - 0.5, holes[s], 0.8); m.panel(s, -h - 0.1, h + 0.1, -0.8, 0.5, -0.1, 0, M.stoneB, holes[s].filter((q) => q.y0 < 0.6));
    for (const q of holes[s]) opening(m, s, q, q.y0 > 8 ? "belfry" : q.y0 < 1 ? "door" : "slit", M.oak, r, { timber: M.stoneC, door: M.oakC }); m.wb(s, -h - 0.06, h + 0.06, 7.7, 7.95, -0.06, 0, M.stoneC); m.wb(s, -h - 0.12, h + 0.12, Yw - 0.2, Yw, -0.12, 0, M.stoneC);
  }
  t.box(-ii, -0.3, -ii, ii, 0.2, ii, M.stoneB); t.box(-ii, 7.8, -ii, ii, 8.0, ii, M.plank); for (const x of [-1, 0, 1]) t.box(x - 0.08, 7.58, -h + 0.2, x + 0.08, 7.8, h - 0.2, M.oak);
  t.box(-h + 0.2, 10.5, -0.1, h - 0.2, 10.7, 0.1, M.oak); const bz = hex("#9a7434"); t.cylinder("y", 0, 10.2, 0, 0.2, 0.3, 12, bz); t.cylinder("y", 0, 9.92, 0, 0.32, 0.28, 12, bz); t.cylinder("y", 0, 9.7, 0, 0.42, 0.18, 12, bz); t.cylinder("y", 0.1, 5, 0, 0.02, 9.2, 5, M.rope); // the bell, and its rope down to the foot
  // the spire
  const A: V3 = [0, Yw + 4.6, 0], q = h + 0.3, c: V3[] = [[-q, Yw, -q], [q, Yw, -q], [q, Yw, q], [-q, Yw, q]], at = (p: V3, f: number): V3 => [A[0] + (p[0] - A[0]) * f, A[1] + (p[1] - A[1]) * f, A[2] + (p[2] - A[2]) * f];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 11; i++) { const a = c[k]!, b = c[(k + 1) % 4]!, f0 = i / 11, f1 = (i + 1) / 11, col = [M.slateA, M.slateB, M.slateC, M.slateD][(i * 3 + k) % 4]!; if (!i) t.tri(A, at(a, f1), at(b, f1), col); else t.quad(at(a, f0), at(a, f1), at(b, f1), at(b, f0), col); }
  t.box(-0.03, Yw + 4.5, -0.03, 0.03, Yw + 5.5, 0.03, M.iron); t.box(-0.25, Yw + 5.1, -0.025, 0.25, Yw + 5.17, 0.025, M.iron);
  m.lamp(0, 2.4, 0, 4.4, [-ii, 0, -ii, ii, 7.6, ii], 2);
  return built(t, m.fit);
}

/** an iron basket of fire on a post */
export function brazier(): Part[] {
  const t = new Tris(2, true); for (let k = 0; k < 3; k++) { const a = k * 2.094; t.obox([Math.cos(a) * 0.16, 0.42, Math.sin(a) * 0.16], [Math.cos(a) * -0.2, 0.98, Math.sin(a) * -0.2], [Math.cos(a) * 0.98, 0.2, Math.sin(a) * 0.98], [-Math.sin(a), 0, Math.cos(a)], [0.45, 0.02, 0.02], M.iron); }
  t.cylinder("y", 0, 0.92, 0, 0.26, 0.24, 9, M.iron); for (let k = 0; k < 6; k++) t.cone(Math.cos(k) * 0.12, 0.98, Math.sin(k) * 0.12, 0.09, 0.3 + (k % 3) * 0.1, 5, k % 2 ? FIRE : FIREB);
  return [{ tris: t.a, solid: true, fit: { lights: [{ p: [0, 1.4, 0], box: [-7, -2, -7, 7, 5, 7], k: 3.4, night: true, rgb: [1, 0.6, 0.25] }] } }];
}
/** an open lean-to: three bays of posts under a shingled slope, straw on the floor (the castle's stable) */
export function leanTo(): Part[] {
  const r = rng(691), t = new Tris(2, true), hx = 4.5, d = 2.4;
  for (let k = 0; k < 4; k++) { const x = -hx + k * 3; t.box(x - 0.09, -0.3, d - 0.09, x + 0.09, 2.3, d + 0.09, M.oak); t.box(x - 0.09, -0.3, -d - 0.09, x + 0.09, 3.2, -d + 0.09, M.oak); if (k && k < 3) for (const y of [0.5, 1.0]) t.box(x - 0.04, y, -d, x + 0.04, y + 0.2, d - 0.6, M.plankB); }
  t.box(-hx, 0, -d - 0.06, hx, 3.1, -d, M.plankB); for (const [y, z] of [[2.3, d], [3.2, -d]] as const) t.box(-hx - 0.2, y, z - 0.09, hx + 0.2, y + 0.18, z + 0.09, M.oakB);
  const L = Math.hypot(2 * d + 0.7, 0.98), u: V3 = [0, -0.98 / L, (2 * d + 0.7) / L], n: V3 = [0, u[2], -u[1]]; for (let k = 0; k < 12; k++) for (let x = -hx - 0.3; x < hx + 0.2; x += 0.8) { const s = -L / 2 + (k + 0.5) * (L / 12); t.obox([x + 0.4, 2.95 + u[1] * s + n[1] * (0.05 + r() * 0.02), u[2] * s], [1, 0, 0], u, n, [0.395, L / 24 + 0.03, 0.025], pick(r, [M.shingleA, M.shingleB, M.shingleC, M.shingleD])); }
  for (let k = 0; k < 14; k++) t.ellipsoid((r() - 0.5) * 8, 0.03, (r() - 0.6) * 3, 0.5, 0.05, 0.4, r() * 3, 6, () => pick(r, [M.hay, M.thatchA]));
  t.box(-hx + 0.3, 0.6, -d + 0.05, hx - 0.3, 0.66, -d + 0.5, M.plank); t.box(-hx + 0.3, 0.66, -d + 0.46, hx - 0.3, 0.95, -d + 0.5, M.plank); for (let x = -hx + 0.6; x < hx - 0.4; x += 0.7) t.ellipsoid(x, 0.78, -d + 0.27, 0.35, 0.14, 0.18, 0, 7, () => M.hay);
  return built(t);
}

/** the market cross: stone steps to sit on round a tall shaft */
export function marketCross(): Part[] {
  const t = new Tris(2, true), seats: SeatSpec[] = [];
  for (const [w, y] of [[2.1, 0.36], [1.45, 0.72], [0.85, 1.05]] as const) { t.box(-w, y - 0.6, -w, w, y, w, M.stoneB, M.stoneA); }
  for (const [x, z] of [[0, 1.78], [0, -1.78], [1.78, 0], [-1.78, 0]] as const) seats.push({ p: [x, 0.36, z], hx: x ? 0.3 : 1.4, hz: z ? 0.3 : 1.4, h: 0.36, kind: "bench", face: z > 0 ? Math.PI : z < 0 ? 0 : x > 0 ? -Math.PI / 2 : Math.PI / 2 });
  t.box(-0.3, 1.05, -0.3, 0.3, 1.5, 0.3, M.stoneC); t.cylinder("y", 0, 2.9, 0, 0.15, 2.9, 8, M.stoneA); t.box(-0.26, 4.3, -0.26, 0.26, 4.55, 0.26, M.stoneC);
  t.box(-0.09, 4.55, -0.09, 0.09, 5.6, 0.09, M.stoneA); t.box(-0.4, 5.0, -0.09, 0.4, 5.2, 0.09, M.stoneA); t.box(-0.2, 4.75, -0.11, 0.2, 4.95, 0.11, M.gold);
  return built(t, { seats });
}
