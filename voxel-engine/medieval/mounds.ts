/**
 * The grave mounds, built as such mounds were: great stones stood on end for the walls, slabs laid across them, a roof of
 * stones each reaching a little further in than the one under it till a single capstone closes it, then earth over all of it
 * and turf over the earth. One of them has a ship for its roof instead, keel up on a stone wall. (barrows.ts is the plan.)
 *
 * A mound is centred on its origin, stands on y = 0, and is entered from +z, down a cutting between two rows of kerb
 * stones and along a passage. Inside, the floor is level with the ground.
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { M, built, pick, type RGB } from "./kit";
import { CRAG, boulder } from "./giant";
import { CARVE, TURF, beam, beastHead, carving } from "./longhouse";
import { glow } from "../farm/fittings";

type V3 = [number, number, number];
export type Mound = {
  /** how wide (half) and how high over the ground */
  R: number; H: number;
  /** the chamber: half its size, its middle, how high its walls are before the roof begins */
  hx: number; hz: number; cz: number; up: number;
  /** the passage: half its width, its height; and how far out its mouth is */
  pw: number; ph: number; mouth: number;
  roof: "corbel" | "ship"; seed: number };
export const KING: Mound = { R: 14, H: 7.4, hx: 3.4, hz: 3, cz: -1.6, up: 2.4, pw: 1.05, ph: 3.2, mouth: 9.4, roof: "corbel", seed: 901 };
export const SHIP: Mound = { R: 12, H: 6.2, hx: 2.5, hz: 4.4, cz: -1.2, up: 2.1, pw: 0.95, ph: 2.3, mouth: 8.6, roof: "ship", seed: 911 };
export const WEAVER: Mound = { R: 11.5, H: 5.4, hx: 2.7, hz: 2.4, cz: -1.2, up: 1.9, pw: 0.9, ph: 2.3, mouth: 8.4, roof: "corbel", seed: 921 };
/** how high the turf is, `r` out from the middle */
export const turfAt = (o: Mound, r: number) => (r >= o.R ? 0 : 0.5 + (o.H - 0.5) * (1 - (r / o.R) ** 2));
/** where the passage starts, at the chamber's front wall */
export const sill = (o: Mound) => o.cz + o.hz;
/** half the angle the cutting before the mouth takes out of the mound */
const cutting = (o: Mound) => Math.atan2(o.pw + 0.62, o.mouth);
/** how wide the ship's chamber is (half) at z from its own middle: a boat's shape, narrow at both ends */
const girth = (o: Mound, z: number) => o.hx * (1 - Math.min(1, Math.abs(z) / (o.hz * 1.1)) ** 3) ** 0.6;

const STONE: readonly RGB[] = [M.stone, M.stoneB, M.stoneD, M.stoneA, CRAG[2]!], EARTH = [hex("#6a4a2e"), hex("#5b4028"), hex("#765536")] as const, LICHEN = hex("#a8a05a");
/** the pale light that burns in a barrow and warms nobody */
export const CORPSE_LIGHT: RGB = glow(hex("#8fffd0"));
/** (closer in colour than a roof's sods: it is one hill) */
const SWARD = TURF.map((c) => c.map((v, k) => TURF[0][k]! + (v - TURF[0][k]!) * 0.45) as unknown as RGB);
const OAKS = [M.oak, M.oakB, M.oakC] as const;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: V3) => Math.hypot(a[0], a[1], a[2]), unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mid = (...l: V3[]): V3 => [0, 1, 2].map((k) => l.reduce((n, p) => n + p[k]!, 0) / l.length) as V3;
/** a slab over four corners (in order round it), `th` thick below them, lapping its neighbours by `lap` */
function slab(t: Tris, p: readonly [V3, V3, V3, V3], th: number, c: RGB, lap = 0.04) {
  const a = unit(sub(mid(p[1], p[2]), mid(p[0], p[3]))), b0 = sub(mid(p[2], p[3]), mid(p[0], p[1]));
  let n = unit(cross(b0, a)); if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  const b = unit(cross(n, a)), ha = Math.max(len(sub(p[1], p[0])), len(sub(p[2], p[3]))) / 2 + lap, hb = len(b0) / 2 + lap, m = mid(...p);
  t.obox([m[0] - n[0] * th / 2, m[1] - n[1] * th / 2, m[2] - n[2] * th / 2], a, b, n, [ha, hb, th / 2], c);
}

/** earth and turf over it all, with the cutting left open before the mouth, and kerb stones round the foot */
function cover(t: Tris, r: () => number, o: Mound) {
  const g = cutting(o), rings: number[] = [o.R, (o.R + o.mouth) / 2, o.mouth]; for (let q = o.mouth - 1.9; q > 1.2; q -= 1.9) rings.push(q); rings.push(0);
  /** a point on the turf: `a` round from the way out */
  const on = (q: number, a: number): V3 => [Math.sin(a) * q, turfAt(o, Math.min(q, o.R - 0.001)), Math.cos(a) * q];
  for (let k = 0; k + 1 < rings.length; k++) {
    const q0 = rings[k]!, q1 = rings[k + 1]!, open = q1 >= o.mouth - 0.01, a0 = open ? g + 0.025 : 0, a1 = Math.PI * 2 - a0, n = q1 === 0 ? 7 : Math.max(9, Math.round(((a1 - a0) * (q0 + q1)) / 2 / 2.3)), turn = open ? 0 : r();
    for (let i = 0; i < n; i++) {
      const u = a0 + ((i + turn) / n) * (a1 - a0), v = a0 + ((i + 1 + turn) / n) * (a1 - a0), c = pick(r, SWARD);
      const p: [V3, V3, V3, V3] = [on(q0, u), on(q0, v), on(q1, v), on(q1, u)];
      slab(t, p, 0.34, c, open && (i === 0 || i === n - 1) ? 0 : 0.05);
      if (k > 0) slab(t, p.map((s) => [s[0], s[1] - 0.32, s[2]] as V3) as [V3, V3, V3, V3], 0.6, pick(r, EARTH), open ? 0 : 0.04);
      for (let j = 0; j < 3; j++) { const e = r(), f = r(), s = [0, 1, 2].map((d) => (p[0][d]! * (1 - f) + p[1][d]! * f) * e + (p[3][d]! * (1 - f) + p[2][d]! * f) * (1 - e)) as V3; t.cone(s[0], s[1] - 0.07, s[2], 0.08, 0.16 + r() * 0.22, 3, pick(r, TURF)); }
    }
  }
  // the kerb: stones on edge round the foot, holding the earth in
  for (let a = g + 0.04; a < Math.PI * 2 - g - 0.04;) {
    const w = 0.09 + r() * 0.05, m = a + w / 2, h = 0.34 + r() * 0.22, d = o.R + 0.08; stone(t, [Math.sin(m) * d, h - 0.18, Math.cos(m) * d], m, w * o.R * 0.48, h, 0.2 + r() * 0.08, r); a += w + 0.012;
  }
  // the cutting: its two sides walled with stones on end, higher toward the mouth
  for (const e of [-1, 1]) for (let q = o.mouth + 0.45; q < o.R; q += 0.86) {
    const h = turfAt(o, q - 0.4) + 0.22, x = Math.sin(e * g) * q - e * 0.05, z = Math.cos(g) * q;
    stone(t, [x, h / 2 - 0.2, z], e * g + Math.PI / 2, 0.45, h / 2 + 0.2, 0.32, r);
  }
}
/** a stone set by hand, its face turned to `yaw` */
function stone(t: Tris, c: V3, yaw: number, hx: number, hy: number, hz: number, r: () => number, col = pick(r, STONE)) {
  const y = yaw + (r() - 0.5) * 0.06, s = Math.sin(y), k = Math.cos(y), l = (r() - 0.5) * 0.05;
  t.obox(c, [k, l, -s], unit([-l * k, 1, l * s]), [s, 0, k], [hx, hy, hz], col);
}
/** a length of wall along x or z (`face`: where its inner face is, and which way that looks), of courses of flat stones */
function courses(t: Tris, r: () => number, along: "x" | "z", a0: number, a1: number, face: number, look: 1 | -1, y0: number, y1: number, deep: number) {
  for (let y = y0, k = 0; y < y1 - 0.02; k++) {
    let h = 0.26 + r() * 0.14; if (y1 - y - h < 0.16) h = y1 - y;
    for (let a = a0; a < a1 - 0.02;) {
      let b = a + 0.5 + r() * 0.7; if (a1 - b < 0.35) b = a1;
      const f = face + look * r() * 0.05, g = face - look * deep, c = pick(r, STONE);
      if (along === "x") t.box(a + 0.006, y + 0.005, Math.min(f, g), b - 0.006, y + h - 0.005, Math.max(f, g), c); else t.box(Math.min(f, g), y + 0.005, a + 0.006, Math.max(f, g), y + h - 0.005, b - 0.006, c);
      a = b;
    }
    y += h;
  }
}

/** the way in: stones on end down both sides, a slab over each pair, and the mouth with its carved lintel */
function passage(t: Tris, r: () => number, o: Mound) {
  const z0 = sill(o), z1 = o.mouth, n = Math.round((z1 - z0) / 1.15), w = (z1 - z0) / n;
  for (let k = 0; k < n; k++) {
    const z = z0 + (k + 0.5) * w;
    for (const e of [-1, 1]) boulder(t, [e * (o.pw + 0.24), o.ph / 2 - 0.25, z], 0.24, o.ph / 2 + 0.25, w / 2 - 0.02, r, pick(r, STONE), 0.03);
    t.box(-o.pw - 0.62, o.ph, z - w / 2 + 0.012, o.pw + 0.62, o.ph + 0.38 + r() * 0.06, z + w / 2 - 0.012, pick(r, STONE));
  }
  // the mouth: two tall jambs, a great lintel over them, and stones laid above it up to the turf
  const top = turfAt(o, z1);
  for (const e of [-1, 1]) { boulder(t, [e * (o.pw + 0.3), o.ph / 2 - 0.25, z1 + 0.12], 0.3, o.ph / 2 + 0.25, 0.34, r, M.stoneB, 0.012); carving(t, [e * (o.pw + 0.3), 0.5, z1 + 0.47], [e * (o.pw + 0.3), o.ph - 0.25, z1 + 0.47], 0.3, [0, 0, 1], M.stoneC, LICHEN); }
  t.box(-o.pw - 0.85, o.ph, z1 - 0.3, o.pw + 0.85, o.ph + 0.55, z1 + 0.52, M.stoneD); carving(t, [-o.pw - 0.4, o.ph + 0.28, z1 + 0.53], [o.pw + 0.4, o.ph + 0.28, z1 + 0.53], 0.32, [0, 0, 1], M.stoneC, LICHEN);
  if (top > o.ph + 0.6) courses(t, r, "x", -o.pw - 0.8, o.pw + 0.8, z1 + 0.36, 1, o.ph + 0.55, top + 0.12, 0.6);
}
/** flags underfoot, in the chamber and down the passage */
function flags(t: Tris, r: () => number, o: Mound) {
  const lay = (x0: number, z0: number, x1: number, z1: number) => { for (let x = x0; x < x1 - 0.02;) { const X = x1 - x < 1.3 ? x1 : x + 0.75 + r() * 0.4; for (let z = z0; z < z1 - 0.02;) { const Z = z1 - z < 1.4 ? z1 : z + 0.8 + r() * 0.5; t.box(x + 0.012, -0.25, z + 0.012, X - 0.012, 0.02 + r() * 0.02, Z - 0.012, pick(r, CRAG)); z = Z; } x = X; } };
  lay(-o.hx, o.cz - o.hz, o.hx, sill(o)); lay(-o.pw, sill(o), o.pw, o.mouth + 0.4);
}
/** four walls of the chamber: uprights at the corners and between, courses of flat stones filling the bays */
function walls(t: Tris, r: () => number, o: Mound) {
  const { hx, hz, cz, up, pw } = o, z0 = cz - hz, z1 = cz + hz, deep = 0.75;
  const run = (along: "x" | "z", a0: number, a1: number, face: number, look: 1 | -1, to: number) => {
    const n = Math.max(1, Math.round((a1 - a0) / 1.7)), w = (a1 - a0) / n;
    for (let k = 0; k < n; k++) { const a = a0 + k * w; courses(t, r, along, a + 0.24, a + w - 0.24, face, look, -0.25, to, deep);
      for (const p of [a + 0.12, a + w - 0.12]) { const at: V3 = along === "x" ? [p, to / 2 - 0.12, face - look * 0.28] : [face - look * 0.28, to / 2 - 0.12, p]; boulder(t, at, along === "x" ? 0.13 : 0.38, to / 2 + 0.12, along === "x" ? 0.38 : 0.13, r, pick(r, STONE), 0.012); } }
  };
  run("x", -hx, hx, z0, 1, up); run("z", z0 - 0.7, z1 + 0.7, -hx, 1, up); run("z", z0 - 0.7, z1 + 0.7, hx, -1, up);
  for (const e of [-1, 1]) run("x", e < 0 ? -hx : pw + 0.04, e < 0 ? -pw - 0.04 : hx, z1, -1, up);
}
/** the roof of stones: each course reaches further in than the last and is held down by the earth behind; one stone closes it */
function corbels(t: Tris, r: () => number, o: Mound) {
  const { hx, hz, cz, up, pw, ph } = o; let ex = hx, ez = hz, y = up; const step = 0.31, tall = 0.34;
  while (Math.min(ex, ez) > 0.75) {
    ex -= step; ez -= step; const back = 1.15;
    for (const s of [-1, 1]) for (const side of ["x", "z"] as const) {
      const half = side === "x" ? ex + back : ez, face = side === "x" ? ez : ex;
      for (let a = -half; a < half - 0.02;) {
        let b = a + 0.8 + r() * 0.7; if (half - b < 0.45) b = half;
        const c = pick(r, STONE), f = face - r() * 0.05, q0 = s < 0 ? -f - back : f, q1 = s < 0 ? -f : f + back;
        // (over the passage the course gives way to its lintels, till it is above them)
        const door = side === "x" && s > 0 && y < ph + 0.36 && b > -pw - 0.05 && a < pw + 0.05;
        if (!door) { if (side === "x") t.box(a + 0.008, y, cz + q0, b - 0.008, y + tall - 0.01, cz + q1, c); else t.box(q0, y, cz + a + 0.008, q1, y + tall - 0.01, cz + b - 0.008, c); }
        else for (const [m, k] of [[a, Math.min(b, -pw - 0.05)], [Math.max(a, pw + 0.05), b]] as const) if (k - m > 0.12) t.box(m + 0.008, y, cz + q0, k - 0.008, y + tall - 0.01, cz + q1, c);
        a = b;
      }
    }
    y += tall;
  }
  boulder(t, [0, y + 0.24, cz], ex + 0.7, 0.24, ez + 0.7, r, M.stoneD, 0.02);
  return y;
}
/** the ship: walls of flat stones in the shape of her, and the hull set keel up on them for a roof, ribs, strakes and all */
function hull(t: Tris, r: () => number, o: Mound) {
  const { hz, cz, up, pw } = o, n = 9, at = (k: number) => -hz + (k / n) * hz * 2, high = 2.0, S = 7;
  for (let k = 0; k < n; k++) {
    const z0 = at(k), z1 = at(k + 1);
    for (const e of [-1, 1]) for (let y = -0.25, j = 0; y < up - 0.02; j++) {
      let h = 0.3 + r() * 0.12; if (up - y - h < 0.16) h = up - y; const x0 = girth(o, z0) + r() * 0.05, x1 = girth(o, z1) + r() * 0.05;
      slab(t, [[e * x0, y + h, cz + z0], [e * x1, y + h, cz + z1], [e * (x1 + 0.7), y + h, cz + z1], [e * (x0 + 0.7), y + h, cz + z0]], h - 0.01, pick(r, STONE), j % 2 ? 0.03 : 0); y += h;
    }
  }
  const w = girth(o, hz); courses(t, r, "x", -w - 0.6, w + 0.6, cz - hz, 1, -0.25, up + 0.02, 0.7);
  for (const e of [-1, 1]) if (w > pw + 0.1) courses(t, r, "x", e < 0 ? -w - 0.6 : pw + 0.04, e < 0 ? -pw - 0.04 : w + 0.6, cz + hz, -1, -0.25, up + 0.02, 0.7);
  /** a point of her side: `s` 0 at the gunwale .. 1 at the keel */
  const pt = (z: number, s: number, e: number): V3 => { const a = (s * Math.PI) / 2, u = z / hz; return [e * (girth(o, z) + 0.16) * Math.cos(a) ** 0.8, up + 0.06 + (high - 0.35 * u * u) * Math.sin(a), cz + z * (1 + 0.04 * Math.sin(a))]; };
  for (const e of [-1, 1]) for (let k = 0; k < n; k++) for (let j = 0; j < S; j++) slab(t, [pt(at(k), j / S, e), pt(at(k + 1), j / S, e), pt(at(k + 1), (j + 1) / S, e), pt(at(k), (j + 1) / S, e)], 0.07 + (j % 2) * 0.012, OAKS[(j + (k >> 1)) % 3]!, 0.035);
  for (let k = 1; k < n; k += 1) for (const e of [-1, 1]) for (let j = 0; j < 5; j++) { const a = pt(at(k), j / 5, e), b = pt(at(k), (j + 1) / 5, e), i = (p: V3): V3 => [p[0] * 0.955, p[1] - 0.1, p[2]]; beam(t, i(a), i(b), 0.13, 0.12, M.oakC); }
  for (let k = 0; k < n; k++) { const a = pt(at(k), 1, 1), b = pt(at(k + 1), 1, 1); beam(t, [0, a[1] + 0.05, a[2]], [0, b[1] + 0.05, b[2]], 0.2, 0.26, M.oakB); } // her keel
  for (const z of [-hz + 0.9, 0, hz - 0.9]) beam(t, [-girth(o, z) - 0.3, up + 0.02, cz + z], [girth(o, z) + 0.3, up + 0.02, cz + z], 0.2, 0.16, M.oak); // the thwarts, across her from wall to wall
  // her two ends boarded up, between the wall and the keel
  for (const e of [-1, 1]) for (let x = -w - 0.1; x < w + 0.05; x += 0.25) { const m = Math.min(1, Math.abs(x + 0.125) / (w + 0.16)), y = up + 0.06 + (high - 0.35) * Math.sqrt(1 - m ** 2.5), from = e > 0 && Math.abs(x + 0.125) < pw + 0.7 ? Math.max(up, o.ph + 0.3) : up; if (y > from + 0.06) t.box(x + 0.005, from, cz + e * hz - 0.05, x + 0.245, y, cz + e * hz + 0.05, OAKS[Math.round((x + 9) * 4) % 3]!); }
  return up + high + 0.2;
}
/** packed earth round the chamber, from its walls out to under the turf */
function fill(t: Tris, r: () => number, o: Mound, top: number) {
  const inner = Math.max(o.hx, 0) + 0.8, back = o.cz - o.hz - 0.8, front = sill(o) + 0.8;
  for (let y = -0.1; y < top; y += 1.1) {
    const out = o.R * Math.sqrt(Math.max(0, 1 - (y + 1.1 - 0.5 + 0.9) / (o.H - 0.5))); if (out < inner + 0.5) break;
    const c = pick(r, EARTH), e = out * 0.78, h = y + 1.09;
    for (const s of [-1, 1]) { t.box(s * inner, y, back, s * Math.max(inner + 0.3, e), h, front, c); if (e > front + 0.3) t.box(s * (o.pw + 0.66), y, front, s * Math.max(o.pw + 1, e * 0.72), h, Math.min(o.mouth - 0.4, e), c); }
    if (-e < back - 0.3) t.box(-e * 0.72, y, -e, e * 0.72, h, back, c);
  }
}

/** a slab to lie on, on two blocks: its top is `BIER.y` high */
export const BIER = { y: 0.52, hx: 0.5, hz: 1.12 };
function bier(t: Tris, r: () => number, x: number, z: number, yaw = 0, k = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw), at = (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c];
  for (const e of [-0.62, 0.62]) { const [a, b] = at(0, e * k); stone(t, [a, 0.18, b], yaw, 0.4 * k, 0.2, 0.2, r); }
  t.obox([x, BIER.y - 0.08, z], [c, 0, -s], [0, 1, 0], [s, 0, c], [BIER.hx * k, 0.08, BIER.hz * k], M.stoneB);
}
/** a stone lamp on a block, with the pale light in it: its flame is `LAMP_Y` high */
export const LAMP_Y = 1.12;
function lamp(t: Tris, r: () => number, x: number, z: number) {
  boulder(t, [x, 0.42, z], 0.2, 0.45, 0.2, r, pick(r, STONE), 0.05); t.cylinder("y", x, 0.93, z, 0.2, 0.14, 8, M.stoneD, M.dark);
  t.cone(x, 0.98, z, 0.07, 0.3, 6, CORPSE_LIGHT); t.cone(x + 0.06, 0.98, z + 0.03, 0.04, 0.16, 5, CORPSE_LIGHT);
}

/** where things lie and stand in each, in the mound's own space (x, z, and how they are turned) */
export const KINGS = { seat: { x: 0, z: -3.6 }, biers: [{ x: -2.65, z: -0.6 }, { x: 2.65, z: -0.6 }], lamps: [{ x: -2.2, z: -4.1 }, { x: 2.2, z: -4.1 }], hoard: { x: 2.1, z: -2.9 }, ring: { x: 0.68, z: -3.5 }, ringTop: 1.1, iron: { x: -2.1, z: -2.95 } } as const;
export const SHIPS = { biers: [{ x: -1.55, z: 1.1 }, { x: 1.55, z: 1.1 }], ketil: { x: 0, z: -4.2 }, chest: { x: -0.95, z: -4.45 }, chestTop: 0.5, lamps: [{ x: 1.05, z: -4.5 }, { x: -1.9, z: -1.2 }], casks: [{ x: 1.75, z: -2.2 }, { x: 1.6, z: -3.1 }], iron: { x: -1.85, z: -2.5 } } as const;
export const WEAVERS = { biers: [{ x: -2.05, z: -1.4 }, { x: 2.05, z: -1.4 }], asa: { x: 0.35, z: -2.2 }, loom: { x: -0.35, z: -3.1 }, lamps: [{ x: 1.5, z: -3.2 }, { x: -2.2, z: 0.75 }], basket: { x: 1.85, z: 0.72 } } as const;

export function kingsMound(): Part[] {
  const o = KING, r = rng(o.seed), t = new Tris(2, true); flags(t, r, o); walls(t, r, o); passage(t, r, o); const top = corbels(t, r, o); fill(t, r, o, top); cover(t, r, o);
  const { seat: s } = KINGS;
  // his high seat: a step, two carved posts, the back and the arms of single stones
  t.box(s.x - 1.35, 0, s.z - 0.85, s.x + 1.35, 0.22, s.z + 1.1, M.stoneD); t.box(s.x - 0.85, 0.22, s.z - 0.75, s.x + 0.85, 0.72, s.z + 0.3, M.stoneB); boulder(t, [s.x, 1.45, s.z - 0.66], 0.85, 1.25, 0.14, r, M.stoneA, 0.02);
  for (const e of [-1, 1]) { t.box(s.x + e * 0.68 - 0.13, 0.72, s.z - 0.6, s.x + e * 0.68 + 0.13, 1.1, s.z + 0.25, M.stoneC); t.box(s.x + e * 1.08 - 0.13, 0.22, s.z - 0.72, s.x + e * 1.08 + 0.13, 2.45, s.z - 0.46, M.oakB); carving(t, [s.x + e * 1.08, 0.4, s.z - 0.45], [s.x + e * 1.08, 2.2, s.z - 0.45], 0.2, [0, 0, 1]); beastHead(t, [s.x + e * 1.08, 2.4, s.z - 0.6], e * 0.4, 1, 0.42, M.oakC); }
  for (const b of KINGS.biers) bier(t, r, b.x, b.z); for (const l of KINGS.lamps) lamp(t, r, l.x, l.z);
  t.box(KINGS.hoard.x - 0.5, 0, KINGS.hoard.z - 0.35, KINGS.hoard.x + 0.5, 0.44, KINGS.hoard.z + 0.35, M.stoneB); t.box(KINGS.iron.x - 0.45, 0, KINGS.iron.z - 0.35, KINGS.iron.x + 0.45, 0.4, KINGS.iron.z + 0.35, M.stoneB);
  return built(t, { lights: [{ p: [0, 1.7, -3.2], box: [-o.hx - 0.4, -0.5, o.cz - o.hz - 0.4, o.hx + 0.4, 5.2, sill(o) + 0.6], k: 1.9, rgb: [0.5, 1, 0.8], fixed: true }, { p: [0, 1.6, o.mouth - 3], box: [-1.4, -0.5, sill(o), 1.4, 3.6, o.mouth + 0.3], k: 0.9, rgb: [0.5, 1, 0.8], fixed: true }] });
}
export function shipMound(): Part[] {
  const o = SHIP, r = rng(o.seed), t = new Tris(2, true); flags(t, r, o); passage(t, r, o); const top = hull(t, r, o); fill(t, r, o, top); cover(t, r, o);
  for (const b of SHIPS.biers) bier(t, r, b.x, b.z); for (const l of SHIPS.lamps) lamp(t, r, l.x, l.z);
  // her steering oar, laid up along the wall under the gunwale, and her two casks
  beam(t, [-2.2, 1.45, -3.0], [-2.32, 1.45, 0.9], 0.09, 0.09, M.oakC); t.obox([-2.12, 1.38, -3.4], [0.1, 0, 1], [0, 1, 0], [1, 0, -0.1], [0.5, 0.17, 0.035], M.oakC); for (const z of [-2.6, 0.4]) t.box(-2.5, 1.3, z - 0.05, -2.1, 1.4, z + 0.05, M.iron);
  for (const c of SHIPS.casks) { t.cylinder("y", c.x, 0.42, c.z, 0.3, 0.8, 10, M.oakC, M.plank); for (const y of [0.16, 0.66]) t.cylinder("y", c.x, y, c.z, 0.32, 0.06, 10, M.iron); }
  { const { x, z } = SHIPS.chest, y = SHIPS.chestTop; t.box(x - 0.42, 0, z - 0.25, x + 0.42, y - 0.05, z + 0.25, M.oakC); t.box(x - 0.45, y - 0.05, z - 0.28, x + 0.45, y, z + 0.28, M.oakB); for (const e of [-0.28, 0.28]) t.box(x + e - 0.03, 0.02, z + 0.25, x + e + 0.03, y - 0.05, z + 0.27, M.iron); } // his sea chest
  t.box(SHIPS.iron.x - 0.35, 0, SHIPS.iron.z - 0.4, SHIPS.iron.x + 0.35, 0.36, SHIPS.iron.z + 0.4, M.stoneB);
  return built(t, { lights: [{ p: [0.4, 1.5, -3.6], box: [-o.hx - 0.3, -0.5, o.cz - o.hz - 0.4, o.hx + 0.3, 4.2, sill(o) + 0.5], k: 2, rgb: [0.62, 1, 0.78], fixed: true }, { p: [0, 1.5, o.mouth - 2.6], box: [-1.3, -0.5, sill(o), 1.3, 2.7, o.mouth + 0.3], k: 0.8, rgb: [0.5, 1, 0.8], fixed: true }] });
}
export function weaversMound(): Part[] {
  const o = WEAVER, r = rng(o.seed), t = new Tris(2, true); flags(t, r, o); walls(t, r, o); passage(t, r, o); const top = corbels(t, r, o); fill(t, r, o, top); cover(t, r, o);
  for (const b of WEAVERS.biers) bier(t, r, b.x, b.z); for (const l of WEAVERS.lamps) lamp(t, r, l.x, l.z);
  // the loom: two uprights leant on the wall, the beam, the warp hanging from it with its stone weights, a hand's breadth woven
  const { x, z } = WEAVERS.loom;
  for (const e of [-1, 1]) beam(t, [x + e * 0.75, 0, z + 0.22], [x + e * 0.75, 1.86, z - 0.3], 0.09, 0.09, M.oak);
  t.cylinder("x", x, 1.76, z - 0.24, 0.06, 1.75, 7, M.oakC); t.box(x - 0.78, 0.86, z - 0.04, x + 0.78, 0.93, z + 0.03, M.oakC);
  const dye = [CARVE.teal, M.red, M.cream, M.gold];
  for (let k = 0; k < 6; k++) t.box(x - 0.58, 1.68 - (k + 1) * 0.1, z - 0.2, x + 0.58, k ? 1.68 - k * 0.1 : 1.74, z - 0.17, dye[k % 4]!);
  for (let k = 0; k < 15; k++) { const q = x - 0.56 + k * 0.08; t.box(q - 0.006, 0.34, z - 0.19, q + 0.006, 1.1, z - 0.178, M.cloth); if (k % 2 === 0) t.cylinder("z", q, 0.28, z - 0.18, 0.055, 0.05, 7, M.stoneD); }
  t.cylinder("y", WEAVERS.basket.x, 0.17, WEAVERS.basket.z, 0.26, 0.34, 9, M.rope, M.dark);
  return built(t, { lights: [{ p: [0.8, 1.6, -2.7], box: [-o.hx - 0.4, -0.5, o.cz - o.hz - 0.4, o.hx + 0.4, 4.2, sill(o) + 0.6], k: 2.1, rgb: [0.66, 1, 0.78], fixed: true }, { p: [0, 1.5, o.mouth - 2.6], box: [-1.3, -0.5, sill(o), 1.3, 2.7, o.mouth + 0.3], k: 0.8, rgb: [0.5, 1, 0.8], fixed: true }] });
}

/** a standing stone of the stone ship, `high` over the ground, its broad side to +z */
export function standingStone(high: number, seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), w = 0.26 + high * 0.07, lx = (r() - 0.5) * 0.16 * high, lz = (r() - 0.5) * 0.08 * high, c = pick(r, STONE);
  // (one stone, five-sided, narrowing to a worn head)
  t.tube([0, -0.5, 0], [lx * 0.6, high * 0.66, lz * 0.6], w * 1.1, w * 0.86, 5, c); t.tube([lx * 0.6, high * 0.64, lz * 0.6], [lx, high, lz], w * 0.88, w * 0.36, 5, c);
  boulder(t, [w * 0.7, 0.02, w * 0.5], 0.16, 0.13, 0.13, r, pick(r, STONE), 0.4);
  if (high > 2) carving(t, [0, 0.45, w * 0.98], [lx * 0.5, high * 0.62, lz * 0.5 + w * 0.82], w * 0.8, [0, 0, 1], M.stoneC, LICHEN);
  return built(t);
}
