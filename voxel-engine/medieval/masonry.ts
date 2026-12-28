/**
 * What is built of stone and timber besides houses: the steps up the castle's wall and its portcullis, the church (a long
 * stone hall) and its bell tower, braziers, the stable's lean-to and the market cross. Same look as the rest of the realm
 * (kit.ts): rough grey stone, oak, slate and shingle. (The castle's wall and gate are giant.ts, its hall jarlhall.ts.)
 *
 * Every thing is centred on its origin, stands on y = 0 and faces +z (a wall's outside, a building's front door).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { Mason, PI, opening, slope, type Hole, type Side } from "../island/med-kit";
import { LAMP, glow, type SeatSpec } from "../farm/fittings";
import { M, built, pick, rubble, shingle, slate, type RGB } from "./kit";

type V3 = readonly [number, number, number];
const STONES = [M.stoneA, M.stoneB, M.stoneC, M.stoneD], SIDES = ["+z", "-z", "+x", "-x"] as const;
const FIRE = glow(hex("#ff9a3c")), FIREB = glow(hex("#ffcf6a"));

/** how high the walk on the castle's wall is (the wall itself is giant.ts) */
export const WALL = { walk: 6 };
/** the way through the castle's gate: half its width, and how high it is */
export const GATE = { way: 2.3, arch: 4.4 };

/** steps up the inside of a wall to its walk: they climb toward +x, against the wall's inner face at z = 0, standing out to -z */
export const STEPS = { n: 32, run: 0.3, wide: 1.3 };
export function wallSteps(): Part[] {
  const t = new Tris(2, true), { n, run, wide } = STEPS, up = WALL.walk / n;
  for (let i = 0; i < n; i++) t.box((i - n / 2) * run, -0.4, -wide, (i + 1 - n / 2) * run, (i + 1) * up - (i === n - 1 ? 0.004 : 0), 0, i % 2 ? M.stoneA : M.stoneB);
  return built(t);
}

/** the portcullis: an oak grid shod with iron, its foot at y = 0 (the gate moves it: works.ts) */
export function portcullis(): number[] {
  const t = new Tris(2, true), w = GATE.way - 0.06, h = GATE.arch - 0.1;
  for (let x = -w; x < w + 0.01; x += (2 * w - 0.14) / 8) { t.box(x, 0.18, -0.07, x + 0.14, h, 0.07, M.oakB); t.cone(x + 0.07, 0, 0, 0.07, 0.2, 4, M.iron); }
  for (let y = 0.45; y < h; y += 0.55) t.box(-w, y, -0.09, w, y + 0.12, 0.09, M.oak);
  return t.a;
}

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
  for (let k = 0; k <= n; k++) { // a truss at every buttress: tie, king post, principal rafters, struts
    const z = (k - n / 2) * 2.7; t.box(-ix, Yw - 0.12, z - 0.1, ix, Yw + 0.12, z + 0.1, M.oak); t.box(-0.09, Yw + 0.12, z - 0.09, 0.09, Yw + hx * P - 0.25, z + 0.09, M.oakB);
    for (const e of [-1, 1]) {
      slope(R, e, z - 0.07, z + 0.07, 0, hx - PI, -0.14, 0.02, M.oak);
      t.obox([e * hx * 0.245, Yw + hx * P * 0.27, z], [e * 0.69, 0.724, 0], [-e * 0.724, 0.69, 0], [0, 0, 1], [hx * 0.36, 0.07, 0.07], M.oakC);
    }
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
  t.box(-h + 0.05, 10.5, -0.1, h - 0.05, 10.7, 0.1, M.oak); t.box(-0.06, 10.3, -0.06, 0.06, 10.52, 0.06, M.iron); const bz = hex("#9a7434"); t.cylinder("y", 0, 10.2, 0, 0.2, 0.3, 12, bz); t.cylinder("y", 0, 9.92, 0, 0.32, 0.28, 12, bz); t.cylinder("y", 0, 9.7, 0, 0.42, 0.18, 12, bz); t.cylinder("y", 0.1, 5, 0, 0.02, 9.2, 5, M.rope); // the bell, and its rope down to the foot
  // the spire
  const A: V3 = [0, Yw + 4.6, 0], q = h + 0.3, c: V3[] = [[-q, Yw, -q], [q, Yw, -q], [q, Yw, q], [-q, Yw, q]], at = (p: V3, f: number): V3 => [A[0] + (p[0] - A[0]) * f, A[1] + (p[1] - A[1]) * f, A[2] + (p[2] - A[2]) * f];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 11; i++) { const a = c[k]!, b = c[(k + 1) % 4]!, f0 = i / 11, f1 = (i + 1) / 11, col = [M.slateA, M.slateB, M.slateC, M.slateD][(i * 3 + k) % 4]!; if (!i) t.tri(A, at(a, f1), at(b, f1), col); else t.quad(at(a, f0), at(a, f1), at(b, f1), at(b, f0), col); }
  t.box(-q, Yw - 0.02, -q, q, Yw + 0.1, -h + 0.1, M.oakB); t.box(-q, Yw - 0.02, h - 0.1, q, Yw + 0.1, q, M.oakB); for (const e of [-1, 1]) t.box(e * (h - 0.1), Yw - 0.02, -h + 0.1, e * q, Yw + 0.1, h - 0.1, M.oakB);
  for (const p of c) { const d: V3 = [A[0] - p[0], A[1] - p[1], A[2] - p[2]], len = Math.hypot(...d), u: V3 = [d[0] / len, d[1] / len, d[2] / len], side: V3 = [-u[2] / Math.hypot(u[0], u[2]), 0, u[0] / Math.hypot(u[0], u[2])], up: V3 = [side[1] * u[2] - side[2] * u[1], side[2] * u[0] - side[0] * u[2], side[0] * u[1] - side[1] * u[0]]; t.obox([(p[0] + A[0]) / 2 * 0.99, (p[1] + A[1]) / 2 - 0.08, (p[2] + A[2]) / 2 * 0.99], u, up, side, [len / 2 - 0.1, 0.06, 0.06], M.oak); }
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
