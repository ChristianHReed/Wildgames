/**
 * What the dwarves' hall is made of, in the hall's own measures (dwarfhall.ts turns them into the world): x runs in from
 * the great door, y is over the hall's floor, z goes across it from −8 to 0.
 *
 * Built as it would be: living rock under and over every room, walls of dressed stone in courses, roofs on arches of
 * wedge stones, the sleeping gallery on joists that lie from the back wall to a beam on stone piers, and a mine held up
 * by timber sets. Nothing hangs in the air (`npm run structure dwarves`).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { M, built, pick, type RGB } from "./kit";
import { cullCovered } from "../farm/structures";
import type { Fit } from "../farm/fittings";
import { glow, lantern, type DoorSpec, type LightSpec, type SeatSpec } from "../farm/fittings";
import { beam, carving } from "./longhouse";

type V3 = [number, number, number];
/** how high the land lies over the hall's floor, at x along the hall and z across it */
export type Ground = (x: number, z: number) => number;

export const ASH = [hex("#a39a8a"), hex("#938a7b"), hex("#aea595"), hex("#877f72")] as const, DRESS = [hex("#c2b8a2"), hex("#b3a993")] as const;
const FLAG = [hex("#837a6d"), hex("#756d62"), hex("#8f8677")] as const, ROCK = [hex("#77736d"), hex("#6a665f"), hex("#85807a"), hex("#5f5b55")] as const;
const DARKROCK = [hex("#5a544d"), hex("#4f4a43"), hex("#655e55"), hex("#474139")] as const, TOPS = [hex("#807c74"), hex("#72706a"), hex("#8b877d"), hex("#6f7466")] as const;
const IRON = M.iron, OAK = M.oak, OAKC = M.oakC, GOLD = hex("#d9a83f"), TEAL = hex("#3f8a80"), COAL = hex("#26231f"), WATER = hex("#5c93b8");
const HOT = glow(hex("#ff8c24")), WHITEHOT = glow(hex("#ffe09a")), RUNELIGHT = glow(hex("#ffd45c"));

/** the lowest of it, and the rooms (x0..x1 along, y0 to where the roof springs, and how much higher the arch goes) */
export const BOTTOM = -11.8;
type Room = { x0: number; x1: number; y0: number; y1: number; rise?: number; z0?: number; z1?: number };
export const ROOMS = {
  entry: { x0: -23.4, x1: -18, y0: 0, y1: 4.8, rise: 1 }, hall: { x0: -18, x1: -3, y0: 0, y1: 5.8 }, gallery: { x0: -16, x1: -3, y0: 5.8, y1: 9, rise: 1.6 },
  wellhall: { x0: -3, x1: 4.4, y0: 0, y1: 8, rise: 1.7 }, doorway: { x0: 4.4, x1: 5.6, y0: 0, y1: 2.6, z0: -5, z1: -3 }, forge: { x0: 5.6, x1: 18, y0: 0, y1: 4.4, rise: 3.3 },
  runes: { x0: -0.4, x1: 9.4, y0: 10.2, y1: 12, rise: 2.2 }, store: { x0: 0.5, x1: 14.5, y0: -5, y1: -1 }, mine: { x0: -20, x1: 17, y0: -11.4, y1: -7.2 },
} satisfies Record<string, Room>;
/** the width of the hall: its two long walls, and the faces of them */
export const Z0 = -8, Z1 = 0, IN0 = -7.55, IN1 = -0.45;
/** the gallery: its floor, and how far out from the back wall it comes */
export const GALLERY = { y: 5.8, front: -4.4 };
/** the stair up to it */
export const STAIR = { x0: 3.8, x1: -3, z: -5.2, w: 1.5 };

/** how high a room's roof is at x (−∞ outside it) */
function roofAt(r: Room, x: number): number {
  if (x <= r.x0 || x >= r.x1) return -Infinity;
  if (!r.rise) return r.y1;
  const u = (x - (r.x0 + r.x1) / 2) / ((r.x1 - r.x0) / 2);
  return r.y1 + r.rise * Math.sqrt(Math.max(0, 1 - u * u));
}
/** how wide a room is at height y: narrowing where the arch comes in */
function spanAt(r: Room, y: number): [number, number] {
  if (!r.rise || y <= r.y1) return [r.x0, r.x1];
  const c = (r.x0 + r.x1) / 2, h = ((r.x1 - r.x0) / 2) * Math.sqrt(Math.max(0, 1 - ((y - r.y1) / r.rise) ** 2));
  return [c - h, c + h];
}

// ───────────────────────── the living rock ─────────────────────────

/** the top of the mountain over the slice of the hall at x */
export function capAt(x: number, ground: Ground): number {
  let roof = 0;
  for (const r of Object.values(ROOMS) as Room[]) for (const q of [x - 1.4, x - 0.7, x, x + 0.7, x + 1.4]) roof = Math.max(roof, roofAt(r, q));
  // (and a crag rising behind the door, so the door is in the side of a mountain)
  return Math.max(Math.max(ground(x, 1), ground(x, -9)) + 0.3, roof + 1.3, Math.min(15, 8.6 + (x + 24) * 0.75));
}
export function hallRock(ground: Ground): Part[] {
  const t = new Tris(2, true), r = rng(4101);
  const holes = (Object.values(ROOMS) as Room[]).filter((o) => o.z0 === undefined);
  // every slice of the hall: rock from the bottom up, wherever no room is
  for (let xa = -24; xa < 18.6 - 1e-6;) {
    // (narrow slices where an arch is curving fastest, so the rock follows it closely under its stones)
    const near = holes.some((o) => o.rise && (Math.abs(xa - o.x0) < 1.1 || Math.abs(xa + 0.4 - o.x1) < 1.1));
    let xb = Math.min(18.6, xa + (near ? 0.4 : 0.8));
    for (const o of Object.values(ROOMS) as Room[]) for (const e of [o.x0, o.x1]) if (e > xa + 0.05 && e < xb - 0.02) xb = e;
    const xm = (xa + xb) / 2, cap = capAt(xm, ground);
    const voids = holes.filter((o) => xm > o.x0 && xm < o.x1).map((o) => [o.y0 - 0.12, Math.max(roofAt(o, xa + 1e-4), roofAt(o, xm), roofAt(o, xb - 1e-4))] as [number, number]).sort((a, b) => a[0] - b[0]);
    // (the front of it is the great door's own wall, facade(): rock only under that and over it)
    const front = xm < ROOMS.entry.x0;
    if (front) voids.push([-0.12, 7.45]);
    const merged: [number, number][] = [];
    for (const v of voids) { const last = merged[merged.length - 1]; if (last && v[0] <= last[1] + 0.3) last[1] = Math.max(last[1], v[1]); else merged.push([v[0], v[1]]); }
    const door = xm > ROOMS.doorway.x0 && xm < ROOMS.doorway.x1;
    let y = BOTTOM;
    const fill = (y0: number, y1: number) => {
      if (y1 - y0 < 0.02) return;
      // (in beds, so the rock shows its layers where it is broken into)
      for (let a = y0, k = 0; a < y1 - 0.01; k++) {
        const b = y1 - a < 3.4 ? y1 : a + 2 + r() * 1.2;
        if (door && a < 2.9 && b > -0.1) { // (the doorway through the wall between the two halls)
          if (a < -0.12) t.box(xa, a, Z0, xb, -0.12, Z1, pick(r, DARKROCK));
          t.box(xa, Math.max(a, -0.12), Z0, xb, Math.max(b, 2.9), ROOMS.doorway.z0, pick(r, ROCK)); t.box(xa, Math.max(a, -0.12), ROOMS.doorway.z1, xb, Math.max(b, 2.9), Z1, pick(r, ROCK));
          if (b > 2.9) t.box(xa, 2.9, ROOMS.doorway.z0, xb, b, ROOMS.doorway.z1, pick(r, ROCK));
          a = Math.max(b, 2.9);
          continue;
        }
        t.box(xa, a, Z0, xb, b, Z1, pick(r, y1 > 6 ? ROCK : DARKROCK));
        a = b;
      }
    };
    for (const [v0, v1] of merged) { fill(y, Math.min(v0, cap)); y = Math.max(y, v1); }
    fill(y, cap);
    // behind the long walls: the sides of the mountain, rough where they stand out of the slope
    const skin: [number, number][] = front ? [[BOTTOM, -0.12], [7.45, cap]] : [[BOTTOM, cap]];
    for (const [za, zb] of [[Z1, 0.6], [-8.6, Z0]] as const) for (const [s0, s1] of skin) for (let a = s0; a < s1 - 0.01;) {
      const b = s1 - a < 2.6 ? s1 : a + 1.4 + r() * 1.1;
      t.box(xa, a, za, xb, b, zb, pick(r, b > ground(xm, (za + zb) / 2) - 1 ? ROCK : DARKROCK));
      a = b;
    }
    // the top: broken stone, and crags standing on it
    t.box(xa - 0.04, cap - 0.3, -8.7, xb + 0.04, cap + 0.04 + r() * 0.12, 0.7, pick(r, TOPS));
    for (let z = -8.1; z < 0.4; z += 1.7) if (r() < 0.55) crag(t, r, [xm, cap + 0.05, z + r() * 0.6], 0.45 + r() * 0.5, 0.25 + r() * (xm > -16 ? 0.9 : 0.45), 0.5 + r() * 0.5);
    // and down its outer faces, where they show over the ground
    for (const z of [0.62, -8.62]) for (let a = Math.max(0.2, ground(xm, z) - 0.8); a < cap - 0.5; a += 0.9 + r() * 0.7) if (r() < 0.6) crag(t, r, [xm, a, z], 0.3 + r() * 0.5, 0.35 + r() * 0.5, 0.14 + r() * 0.14);
    xa = xb;
  }
  // shoulders either side of the door: fallen rock leaning on the walls, from the ground up
  for (let x = -23.2; x < -13; x += 1.3) for (const [side, z] of [[1, 0.6], [-1, -8.6]] as const) {
    const foot = Math.max(0, ground(x, z + side * 1.2)), top = Math.min(capAt(x, ground) - 1, foot + 2.2 + (x + 23.2) * 0.35 + r() * 1.6);
    for (let a = foot - 0.4, k = 0; a < top; k++) {
      const h = 0.55 + r() * 0.4, out = Math.max(0.35, 1.5 - k * 0.3 + r() * 0.3);
      crag(t, r, [x + r() * 0.5, a + h * 0.8, z + side * out * 0.55], 0.7 + r() * 0.4, h, out * 0.75);
      a += h * 1.25;
    }
  }
  return built(t);
}
/** a broken stone set into the mountain's skin: its middle, half its size, turned a little */
function crag(t: Tris, r: () => number, c: V3, hx: number, hy: number, hz: number) {
  const a = r() * 0.7 - 0.35, b = r() * 0.6 - 0.3, ux: V3 = [Math.cos(a), Math.sin(a), 0], uy: V3 = [-Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)];
  const uz: V3 = [ux[1] * uy[2] - ux[2] * uy[1], ux[2] * uy[0] - ux[0] * uy[2], ux[0] * uy[1] - ux[1] * uy[0]];
  t.obox(c, ux, uy, uz, [hx, hy, hz], pick(r, TOPS));
}

// ───────────────────────── stonework ─────────────────────────

/** a long wall of dressed blocks in courses, along x: its face at z = `face`, its back in the rock at z = `back`; under an arch each course narrows */
function ashlar(t: Tris, r: () => number, room: Room, face: number, back: number) {
  const z0 = Math.min(face, back), z1 = Math.max(face, back), top = room.y1 + (room.rise ?? 0);
  for (let y = room.y0, c = 0; y < top - 0.06; y += 0.5, c++) {
    const b = Math.min(top, y + 0.5), [x0, x1] = spanAt(room, y);
    if (x1 - x0 < 0.3) continue;
    for (let x = x0 - (c % 2) * 0.55; x < x1 - 0.01;) {
      let e = x + 0.85 + r() * 0.6; if (x1 - e < 0.3) e = x1;
      const a = Math.max(x0, x);
      if (e - a > 0.06) t.box(a + 0.008, y + 0.006, z0, e - 0.008, b - 0.006, z1, pick(r, ASH));
      x = e;
    }
  }
}
/** an end wall, along z: from x0 to x1 thick, with a gap `hole` [z0, z1, how high] left for a doorway */
function endWall(t: Tris, r: () => number, x0: number, x1: number, y0: number, y1: number, hole?: [number, number, number]) {
  for (let y = y0, c = 0; y < y1 - 0.06; y += 0.5, c++) {
    const top = Math.min(y1, y + 0.5);
    for (let z = IN0 - (c % 2) * 0.55; z < IN1 - 0.01;) {
      let e = z + 0.85 + r() * 0.6; if (IN1 - e < 0.3) e = IN1;
      const a = Math.max(IN0, z), b = Math.min(IN1, e), col = pick(r, ASH);
      const part = (p: number, q: number) => { if (q - p > 0.05) t.box(x0, y + 0.006, p + 0.006, x1, top - 0.006, q - 0.006, col); };
      if (hole && y < hole[2] - 0.05) { part(a, Math.min(b, hole[0])); part(Math.max(a, hole[1]), b); } else part(a, b);
      z = e;
    }
  }
}
/** the floor of a room: flagstones on their bed */
function flags(t: Tris, r: () => number, x0: number, x1: number, y: number) {
  t.box(x0, y - 0.3, Z0, x1, y - 0.08, Z1, M.stoneD);
  for (let z = Z0 + 0.4, row = 0; z < -0.45; z += 1.2, row++) for (let x = x0 - (row % 2) * 0.6; x < x1 - 0.01;) {
    let e = x + 0.9 + r() * 0.7; if (x1 - e < 0.35) e = x1;
    const a = Math.max(x0, x);
    t.box(a + 0.012, y - 0.1, z + 0.012, e - 0.012, y, Math.min(-0.4, z + 1.188), pick(r, FLAG));
    x = e;
  }
}
/** a point on an arch across the hall: u from 0 (its foot at x0) to π (its foot at x1), `more` out from its face */
const onArch = (cx: number, cy: number, rx: number, ry: number, u: number, more: number, z: number): V3 => [cx - Math.cos(u) * (rx + more), cy + Math.sin(u) * (ry + more), z];
/** one ring of wedge stones along an arch in x and y, from z0 to z1, `th` thick outward; a keystone at the crown */
function ring(t: Tris, r: () => number, cx: number, cy: number, rx: number, ry: number, th: number, z0: number, z1: number, cols: readonly RGB[], key = true) {
  let n = Math.max(7, Math.round((Math.PI * (rx + ry) / 2) / 0.55)); if (n % 2 === 0) n++;
  for (let i = 0; i < n; i++) {
    const k = key && i === (n - 1) / 2, a = onArch(cx, cy, rx, ry, (i / n) * Math.PI, 0, 0), b = onArch(cx, cy, rx, ry, ((i + 1) / n) * Math.PI, 0, 0);
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), o = k ? th * 1.3 : th;
    const u: V3 = [dx / L, dy / L, 0], out: V3 = [-dy / L, dx / L, 0];
    t.obox([(a[0] + b[0]) / 2 + out[0] * o / 2, (a[1] + b[1]) / 2 + out[1] * o / 2, (z0 + z1) / 2], u, out, [0, 0, 1], [L / 2 + 0.012, o / 2, (z1 - z0) / 2 + (k ? 0.03 : 0)], k ? DRESS[0] : i % 2 ? pick(r, cols) : cols[0]!);
  }
}
/** the stone roof of a room: a barrel vault across the hall, with a rib every few steps */
function vault(t: Tris, r: () => number, room: Room, skin = 0.4) {
  const cx = (room.x0 + room.x1) / 2, rx = (room.x1 - room.x0) / 2, ry = room.rise!;
  for (let z = Z0; z < Z1 - 0.01; z += 1.6) ring(t, r, cx, room.y1, rx, ry, skin, z, Math.min(Z1, z + 1.6), ASH, false);
  for (const z of [IN0, -5.4, -2.9, IN1 - 0.3]) ring(t, r, cx, room.y1, rx - 0.2, ry - 0.2, 0.24, z, z + 0.3, [DRESS[1], ASH[0]]);
}
/** a pier: plinth, drums one on another, a moulded head for arches to spring from */
function pier(t: Tris, x: number, y: number, z: number, high: number, w = 0.3) {
  t.box(x - w - 0.14, y, z - w - 0.14, x + w + 0.14, y + 0.24, z + w + 0.14, ASH[3]); t.box(x - w - 0.06, y + 0.24, z - w - 0.06, x + w + 0.06, y + 0.42, z + w + 0.06, DRESS[1]);
  for (let a = y + 0.42, k = 0; a < y + high - 0.36 - 0.01; a += 0.55, k++) t.box(x - w, a, z - w, x + w, Math.min(y + high - 0.36, a + 0.55) - 0.008, z + w, ASH[k % 3]!);
  t.box(x - w - 0.06, y + high - 0.368, z - w - 0.06, x + w + 0.06, y + high - 0.18, z + w + 0.06, DRESS[1]); t.box(x - w - 0.16, y + high - 0.18, z - w - 0.16, x + w + 0.16, y + high, z + w + 0.16, DRESS[0]);
  carving(t, [x, y + 0.65, z + w + 0.012], [x, y + high - 0.55, z + w + 0.012], w * 1.2, [0, 0, 1], GOLD, TEAL);
}
/** an oak rail: posts, a handrail, thin bars between */
function rail(t: Tris, a: V3, b: V3) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.4));
  const at = (u: number, h: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + h + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  for (let i = 0; i <= n; i++) beam(t, at(i / n, -0.06), at(i / n, 1.06), 0.12, 0.12, OAK);
  beam(t, at(0, 1.02), at(1, 1.02), 0.12, 0.09, OAKC);
  for (let i = 1; i < L / 0.28; i++) beam(t, at(i * 0.28 / L, -0.04), at(i * 0.28 / L, 1.02), 0.045, 0.045, OAKC);
}

// ───────────────────────── put up in lengths ─────────────────────────

/** a part of the hall as it was built, before it is put up: its pieces, and its doors, lamps and seats */
export type Raw = { t: Tris; fit: Fit };
const raw = (t: Tris, fit: Fit = {}): Raw => (cullCovered(t), { t, fit });
/**
 * A thing is drawn only as finely as the place it stands at is near (lod.ts), and the hall is 40 m long: with it all
 * standing at one spot, the great door was drawn roughly with you right at it. So it goes up in lengths, each
 * standing in its own middle: the pieces whose middles are from `from` to `to` along the hall, moved so that
 * (ox, oz) is nought.
 */
export function lengthOf({ t, fit }: Raw, ox: number, oz: number, from = -Infinity, to = Infinity): Part[] {
  const mine = (x: number) => x >= from && x < to, keep = t.vol.map((p) => mine(p.c[0]!));
  const tris: number[] = [], hid: number[] = [];
  for (let i = 0, f = 0; i < t.a.length; i += 18, f++) if (keep[t.own[f]!]) {
    hid.push(t.hid[f]!);
    for (let k = i; k < i + 18; k += 6) tris.push(t.a[k]! - ox, t.a[k + 1]!, t.a[k + 2]! - oz, t.a[k + 3]!, t.a[k + 4]!, t.a[k + 5]!);
  }
  const at = (p: Readonly<V3>): V3 => [p[0] - ox, p[1], p[2] - oz];
  return [{ tris, solid: false, hid, vol: t.vol.filter((_, n) => keep[n]).map((p) => ({ ...p, c: at(p.c as V3) })), fit: {
    doors: fit.doors?.filter((d) => mine(d.p[0])).map((d) => ({ ...d, p: at(d.p) })),
    lights: fit.lights?.filter((l) => mine(l.p[0])).map((l) => ({ ...l, p: at(l.p), box: l.box.map((v, k) => (k % 3 === 0 ? v - ox : k % 3 === 2 ? v - oz : v)) })),
    seats: fit.seats?.filter((q) => mine(q.p[0])).map((q) => ({ ...q, p: at(q.p) })),
  } }];
}

// ───────────────────────── the rooms ─────────────────────────

export function rooms(): Raw {
  const t = new Tris(2, true), r = rng(4203), lights: LightSpec[] = [];
  const { entry, hall, gallery, wellhall, forge, runes, store, mine, doorway } = ROOMS;
  /** a wall lantern, and what it lights */
  const lamp = (x: number, y: number, z: number, out: V3, box: number[], k = 1) => { lantern(t, [x, y, z], out); lights.push({ p: [x + out[0] * 0.3, y, z + out[2] * 0.3], box, k }); };
  const boxOf = (o: Room): number[] => [o.x0 - 0.4, o.y0 - 0.2, Z0, o.x1 + 0.4, o.y1 + (o.rise ?? 0) + 0.3, Z1];
  // floors: the hall's runs from the door to the forge's end
  flags(t, r, -23.4, 4.4, 0); flags(t, r, 4.4, 5.6, 0); flags(t, r, 5.6, 18, 0); flags(t, r, runes.x0, runes.x1, runes.y0); flags(t, r, store.x0, store.x1, store.y0);
  // long walls
  for (const o of [entry, gallery, wellhall, forge, runes, store] as Room[]) { ashlar(t, r, o, IN0, Z0); ashlar(t, r, o, IN1, Z1); }
  ashlar(t, r, { x0: hall.x0, x1: hall.x1, y0: 0, y1: 5.8 }, IN0, Z0); ashlar(t, r, { x0: hall.x0, x1: hall.x1, y0: 0, y1: 5.8 }, IN1, Z1);
  // end walls; the way in from the porch is under a beam on two piers
  endWall(t, r, hall.x0, hall.x0 + 0.35, entry.y1 + 0.1, hall.y1);
  t.box(hall.x0 - 0.2, entry.y1 - 0.22, Z0, hall.x0 + 0.42, entry.y1 + 0.12, Z1, M.oakB);
  for (const z of [-5.9, -2.1]) pier(t, hall.x0 + 0.1, 0, z, entry.y1 - 0.22, 0.22);
  endWall(t, r, gallery.x0, gallery.x0 + 0.35, 5.8, gallery.y1);
  const way: [number, number, number] = [doorway.z0, doorway.z1, 2.6];
  endWall(t, r, wellhall.x1 - 0.35, wellhall.x1, 0, wellhall.y1, way);
  endWall(t, r, forge.x0, forge.x0 + 0.35, 0, forge.y1, way);
  endWall(t, r, forge.x1 - 0.35, forge.x1, 0, forge.y1);
  endWall(t, r, runes.x0, runes.x0 + 0.35, runes.y0, runes.y1); endWall(t, r, runes.x1 - 0.35, runes.x1, runes.y0, runes.y1);
  endWall(t, r, store.x0, store.x0 + 0.35, store.y0, store.y1); endWall(t, r, store.x1 - 0.35, store.x1, store.y0, store.y1);
  // the doorway between the halls: jambs, and a lintel over it
  for (const [za, zb] of [[doorway.z0 - 0.22, doorway.z0], [doorway.z1, doorway.z1 + 0.22]] as const) for (let y = 0, k = 0; y < 2.6 - 0.01; y += 0.52, k++) t.box(wellhall.x1 - 0.4, y, za, forge.x0 + 0.4, Math.min(2.6, y + 0.51), zb, DRESS[k % 2]!);
  t.box(wellhall.x1 - 0.45, 2.6, doorway.z0 - 0.35, forge.x0 + 0.45, 2.96, doorway.z1 + 0.35, DRESS[1]);
  // roofs
  vault(t, r, entry); vault(t, r, gallery); vault(t, r, wellhall); vault(t, r, forge); vault(t, r, runes);
  // (the flat roof over the hall's door end)
  for (let x = -17.6; x < -16; x += 0.6) t.box(x - 0.09, 5.56, Z0, x + 0.09, 5.82, Z1, M.oakB);
  // the store's: joists on a long beam on three piers
  for (let x = store.x0 + 0.5; x < store.x1 - 0.2; x += 0.85) t.box(x - 0.09, -1.28, Z0, x + 0.09, -0.98, Z1, M.oakB);
  t.box(store.x0, -1.6, -4.6, store.x1, -1.27, -4.1, OAK);
  for (const x of [1.1, 7.4, 13.9]) pier(t, x, store.y0, -4.35, -1.6 - store.y0, 0.24);
  mineWorks(t, r, mine);
  // light
  lamp(-23.4, 3, -6.5, [1, 0, 0], boxOf(entry)); lamp(-20.6, 2.5, IN1, [0, 0, -1], boxOf(entry));
  for (const x of [-13.4, -8.2]) lamp(x, 3.4, IN1, [0, 0, -1], [-18.4, -0.2, Z0, -2.6, 10.8, Z1], 1.3);
  for (const x of [-13.6, -5.4]) lamp(x, 3.6, IN0, [0, 0, 1], [-18.4, -0.2, Z0, -2.6, 5.5, -4], 0.8);
  for (const x of [-12.5, -6]) lamp(x, 7.9, IN0, [0, 0, 1], boxOf(gallery), 0.9);
  lamp(0.7, 3.2, IN1, [0, 0, -1], boxOf(wellhall), 1.2); lamp(-1.6, 7.2, IN0, [0, 0, 1], boxOf(wellhall), 0.9);
  lamp(8, 3.3, IN1, [0, 0, -1], boxOf(forge), 1); lamp(17, 3.2, IN1, [0, 0, -1], boxOf(forge), 0.8);
  lamp(1.6, 12.4, IN1, [0, 0, -1], boxOf(runes), 0.8); lamp(7.4, 12.4, IN1, [0, 0, -1], boxOf(runes), 0.8);
  for (const x of [3.2, 11]) lamp(x, -2.4, IN1, [0, 0, -1], boxOf(store), 0.9);
  for (const x of [-16.4, -8.3, -0.2, 7.9]) lamp(x, -8.6, -1.04, [0, 0, -1], [x - 4.4, -11.6, Z0, x + 4.4, -7.1, Z1], 1);
  return raw(t, { lights });
}

/** the mine: rough walls, a timber set every few steps with boards over them, rails on sleepers */
function mineWorks(t: Tris, r: () => number, m: Room) {
  t.box(m.x0, BOTTOM, Z0, m.x1, m.y0 - 0.1, Z1, DARKROCK[1]);
  for (let x = m.x0; x < m.x1 - 0.01; x += 1.3) for (let z = Z0 + 0.3; z < -0.35; z += 1.25) t.box(x, m.y0 - 0.12, z, Math.min(m.x1, x + 1.3), m.y0 - r() * 0.03, Math.min(-0.3, z + 1.25), pick(r, DARKROCK));
  // the walls, left as they were cut
  for (const [za, look] of [[Z0, 1], [Z1, -1]] as const) for (let x = m.x0; x < m.x1 - 0.01; x += 0.9) for (let y = m.y0; y < m.y1 - 0.01; y += 1.05) t.box(x, y, Math.min(za, za + look * (0.22 + r() * 0.2)), Math.min(m.x1, x + 0.9), Math.min(m.y1, y + 1.05), Math.max(za, za + look * 0.2), pick(r, DARKROCK));
  for (const x of [m.x0, m.x1 - 0.35]) for (let z = Z0 + 0.3; z < -0.35; z += 1.2) for (let y = m.y0; y < m.y1 - 0.01; y += 1.05) t.box(x, y, z, x + 0.35, Math.min(m.y1, y + 1.05), Math.min(-0.3, z + 1.2), pick(r, DARKROCK));
  for (let x = -19.2; x < 16.6; x += 2.7) {
    for (const z of [-6.5, -1.2]) { t.box(x - 0.15, m.y0, z - 0.15, x + 0.15, -7.62, z + 0.15, OAK); t.box(x - 0.28, m.y0 - 0.02, z - 0.24, x + 0.28, m.y0 + 0.1, z + 0.24, M.oakB); t.box(x - 0.2, -7.72, z - 0.2, x + 0.2, -7.6, z + 0.2, M.plank); }
    t.box(x - 0.17, -7.62, -6.9, x + 0.17, -7.34, -0.8, OAKC);
    for (const [z, s] of [[-6.5, 1], [-1.2, -1]] as const) beam(t, [x, -8.5, z], [x, -7.56, z + s * 0.8], 0.14, 0.14, OAKC);
  }
  // boards over the sets, hard against the rock
  for (let z = -6.9; z < -0.9; z += 0.5) t.box(m.x0, -7.35, z, m.x1, -7.18, z + 0.44, M.oakB);
  for (let x = -19.6; x < 16.4; x += 0.7) t.box(x, m.y0 - 0.03, -4.7, x + 0.22, m.y0 + 0.09, -2.5, OAK);
  for (const z of [-4.2, -3]) t.box(-19.8, m.y0 + 0.08, z - 0.04, 16.8, m.y0 + 0.17, z + 0.04, IRON);
}

// ───────────────────────── the things in the rooms ─────────────────────────

/** where things stand, for what can be done with them (dwarfhall-life.ts) */
export const TABLES = [{ x: -13.4, len: 4.2 }, { x: -8.2, len: 3.4 }], TABLE_Z = -3;
export const BARRELS = [-16.4, -15.6, -10.8, -10], BARREL_Z = -6.95;
export const SHELVES = { x: -6.6, w: 2.4, z: -7.2 };
export const SCALE = { x: -16.6, z: -1.5 };
export const BEDS = [-14.2, -10.6, -7], BED_Z = -6.6;
export const HATCH_MINE = { x: -4.6, z: -2 }, HATCH_STORE = { x: 1.8, z: -2 };
export const RUNE_STAIR = { x: -4.6, z: IN0 }, RUNE_STAIR_UP = { x: 0.9, z: IN0 };
export const HEARTH = { x0: 12.8, x1: 16.6, z0: IN0, z1: -5.3, y: 1.3 };
export const BELLOWS = { x: 11.2, z: -6.2 }, ANVILS = [{ x: 9.6, z: -3 }, { x: 16.2, z: -2.6 }], TROUGH = { x: 7.4, z: -3.8 }, RACK = { x: 8.2, z: IN0 }, COAL_AT = { x: 17, z: -6.2 };
export const STONES = [0, 1, 2, 3].map((k) => ({ x: 1.2 + k * 2.3, z: k % 2 ? -4.9 : -5.6, h: k % 2 ? 2.3 : 2 }));
export const GOLD_BOXES = [9.2, 10.8], GOLD_Z = -2.4;
export const CARTS = [-13, -11.4, 8], CART_Z = -3.6;
/** ore in the back wall of the mine: where, how many lumps, and whether it is gold */
export const SEAMS = [{ x: -18, n: 30, gold: false }, { x: -10.6, n: 24, gold: false }, { x: 1.2, n: 18, gold: true }, { x: 14.4, n: 34, gold: true }];
export const LADDER_UP = { x: -5.4, z: -0.9 };

function barrel(t: Tris, x: number, y: number, z: number) { t.cylinder("y", x, y + 0.43, z, 0.34, 0.86, 10, OAKC, M.plank); for (const k of [0.14, 0.34, 0.66, 0.78]) t.cylinder("y", x, y + k, z, 0.36, 0.05, 10, IRON); }
function table(t: Tris, r: () => number, x: number, y: number, z: number, len: number, seats: SeatSpec[]) {
  for (let k = 0; k < 3; k++) t.box(x - len / 2, y + 0.74, z - 0.46 + k * 0.31, x + len / 2, y + 0.82, z - 0.155 + k * 0.31, M.plank);
  for (const s of [-1, 1]) {
    const a = x + s * (len / 2 - 0.35);
    beam(t, [a, y - 0.01, z - 0.4], [a, y + 0.76, z + 0.4], 0.1, 0.09, M.oakB); beam(t, [a, y - 0.01, z + 0.4], [a, y + 0.76, z - 0.4], 0.1, 0.09, M.oakB);
    t.box(x - len / 2 + 0.1, y + 0.4, z + s * 0.82 - 0.17, x + len / 2 - 0.1, y + 0.47, z + s * 0.82 + 0.17, OAKC);
    for (const b of [-1, 1]) t.box(x + b * (len / 2 - 0.4) - 0.06, y, z + s * 0.82 - 0.1, x + b * (len / 2 - 0.4) + 0.06, y + 0.41, z + s * 0.82 + 0.1, OAK);
    seats.push({ p: [x, y + 0.47, z + s * 0.82], hx: len / 2 - 0.1, hz: 0.17, h: 0.47, kind: "bench", face: s > 0 ? 0 : Math.PI });
  }
  beam(t, [x - len / 2 + 0.3, y + 0.42, z], [x + len / 2 - 0.3, y + 0.42, z], 0.09, 0.1, OAK);
  for (let k = -len / 2 + 0.45; k < len / 2 - 0.2; k += 0.8) t.cylinder("y", x + k, y + 0.9, z + (r() - 0.5) * 0.4, 0.075, 0.17, 8, GOLD, M.cream);
}
/** a box bed against the back wall: posts, a board roof, bedding, a curtain drawn back */
function boxBed(t: Tris, x: number, y: number, z: number, c: RGB) {
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) t.box(x + a * 0.95 - 0.07, y, z + b * 0.72 - 0.07, x + a * 0.95 + 0.07, y + 1.9, z + b * 0.72 + 0.07, OAK);
  t.box(x - 1.05, y + 1.9, z - 0.82, x + 1.05, y + 2.02, z + 0.82, M.oakB);
  for (let a = -0.9, k = 0; a < 1; a += 0.3, k++) t.box(x + a - 0.155, y + 0.3, z - 0.79, x + a + 0.155, y + 1.91, z - 0.7, k % 2 ? OAKC : M.plank);
  t.box(x - 0.96, y + 0.24, z - 0.72, x + 0.96, y + 0.44, z + 0.72, OAKC); t.box(x - 0.89, y + 0.43, z - 0.66, x + 0.89, y + 0.6, z + 0.66, M.cream);
  t.box(x - 0.3, y + 0.59, z - 0.68, x + 0.9, y + 0.68, z + 0.69, c); t.box(x - 0.84, y + 0.59, z - 0.42, x - 0.45, y + 0.72, z + 0.42, M.cream);
  t.box(x - 0.95, y + 1.82, z + 0.77, x + 0.95, y + 1.91, z + 0.82, IRON); t.box(x + 0.6, y + 0.6, z + 0.74, x + 0.92, y + 1.84, z + 0.8, c);
}
function shelves(t: Tris, r: () => number, x: number, y: number, z: number, w: number) {
  for (const a of [0, w / 2, w]) t.box(x + a - 0.07, y, z - 0.35, x + a + 0.07, y + 2.4, z + 0.22, OAK);
  for (const h of [0.5, 1.25, 2.0]) {
    t.box(x - 0.1, y + h, z - 0.35, x + w + 0.1, y + h + 0.07, z + 0.27, M.plank);
    for (let a = 0.35; a < w - 0.2; a += 0.55) if (r() < 0.85) {
      if (r() < 0.5) t.box(x + a - 0.18, y + h + 0.06, z - 0.2, x + a + 0.18, y + h + 0.38, z + 0.14, pick(r, [OAKC, M.sack, M.red, TEAL]));
      else t.cylinder("y", x + a, y + h + 0.25, z, 0.15, 0.37, 8, pick(r, [GOLD, M.cream]), M.oakB);
    }
  }
}
/** ore heaped in a cart of boards with iron straps, four wheels on two axles */
function cart(t: Tris, r: () => number, x: number, y: number, z: number) {
  for (const s of [-0.6, 0.6]) { t.box(x - 0.65, y + 0.34, z + s - 0.035, x + 0.65, y + 0.88, z + s + 0.035, OAKC); for (const a of [-0.55, 0, 0.55]) t.box(x + a - 0.03, y + 0.32, z + s - 0.05, x + a + 0.03, y + 0.9, z + s + 0.05, IRON); }
  for (const a of [-0.65, 0.65]) t.box(x + a - 0.035, y + 0.34, z - 0.6, x + a + 0.035, y + 0.88, z + 0.6, M.plank);
  t.box(x - 0.66, y + 0.3, z - 0.62, x + 0.66, y + 0.4, z + 0.62, M.oakB);
  for (const a of [-0.42, 0.42]) { t.cylinder("z", x + a, y + 0.2, z, 0.045, 1.3, 6, IRON); t.box(x + a - 0.05, y + 0.2, z - 0.1, x + a + 0.05, y + 0.31, z + 0.1, IRON); for (const s of [-0.6, 0.6]) t.cylinder("z", x + a, y + 0.2, z + s, 0.2, 0.07, 10, IRON); }
  t.box(x - 0.62, y + 0.39, z - 0.57, x + 0.62, y + 0.74, z + 0.57, DARKROCK[0]);
  for (let i = 0; i < 16; i++) lump(t, r, [x - 0.45 + r() * 0.9, y + 0.74 + r() * 0.08, z - 0.4 + r() * 0.8], 0.11, r() < 0.35 ? GOLD : ROCK[1]);
}
/** a lump of stone or ore, turned any way */
function lump(t: Tris, r: () => number, c: V3, s: number, col: RGB) {
  const a = r() * 3, k = Math.cos(a), q = Math.sin(a);
  t.obox(c, [k, 0, -q], [0, 1, 0], [q, 0, k], [s * (0.7 + r() * 0.6), s * (0.6 + r() * 0.5), s * (0.7 + r() * 0.5)], col);
}
function anvil(t: Tris, x: number, y: number, z: number) {
  t.cylinder("y", x, y + 0.27, z, 0.34, 0.54, 10, OAKC, M.plank); for (const k of [0.12, 0.44]) t.cylinder("y", x, y + k, z, 0.36, 0.05, 10, IRON);
  t.box(x - 0.26, y + 0.53, z - 0.18, x + 0.26, y + 0.63, z + 0.18, IRON); t.box(x - 0.13, y + 0.62, z - 0.11, x + 0.13, y + 0.77, z + 0.11, IRON); t.box(x - 0.42, y + 0.76, z - 0.15, x + 0.36, y + 0.95, z + 0.15, IRON);
  beam(t, [x + 0.34, y + 0.87, z], [x + 0.72, y + 0.89, z], 0.12, 0.1, IRON);
}
/** two boards with a leather bag between them on a trestle, the nozzle into the fire */
function bellows(t: Tris, x: number, y: number, z: number) {
  for (const a of [-0.9, 0.3]) for (const s of [-0.4, 0.4]) t.box(x + a - 0.05, y, z + s - 0.05, x + a + 0.05, y + 0.76, z + s + 0.05, OAK);
  t.box(x - 1.1, y + 0.74, z - 0.45, x + 0.7, y + 0.83, z + 0.45, M.plank);
  for (let k = 0; k < 5; k++) { const a = x - 1.05 + k * 0.33; t.box(a, y + 0.82, z - 0.37 + k * 0.02, a + 0.34, y + 1.32 - k * 0.07, z + 0.37 - k * 0.02, k % 2 ? hex("#4f2c1c") : hex("#6e3f24")); }
  beam(t, [x - 1.1, y + 1.34, z], [x + 0.7, y + 1.0, z], 0.9, 0.09, OAKC);
  t.box(x + 0.6, y + 0.82, z - 0.07, x + 1.7, y + 0.96, z + 0.07, IRON); beam(t, [x - 1.05, y + 1.34, z], [x - 1.7, y + 1.66, z], 0.09, 0.09, OAK);
}
/**
 * The four runes the smiths teach, as strokes [from across, up, to across, up] of a letter one unit tall, in the
 * order of game/runes.ts: Uruz (Winning), Nauthiz (Ale, which the old poem names with it), Ansuz (Speech) and
 * Mannaz (Thought). None of them is a letter that hate groups have taken for their own.
 */
const GLYPHS: readonly (readonly [number, number, number, number])[][] = [
  [[-0.18, -0.5, -0.18, 0.5], [-0.18, 0.5, 0.2, 0.2], [0.2, 0.2, 0.2, -0.5]],
  [[0, -0.5, 0, 0.5], [-0.25, 0.18, 0.25, -0.14]],
  [[-0.14, -0.5, -0.14, 0.5], [-0.14, 0.5, 0.2, 0.22], [-0.14, 0.16, 0.2, -0.12]],
  [[-0.26, -0.5, -0.26, 0.5], [0.26, -0.5, 0.26, 0.5], [-0.26, 0.5, 0.26, 0.05], [0.26, 0.5, -0.26, 0.05]],
];
/** a rune stone on its two steps, the rune cut in its face and lit */
function runeStone(t: Tris, x: number, y: number, z: number, h: number, kind: number) {
  t.box(x - 0.7, y, z - 0.48, x + 0.7, y + 0.2, z + 0.48, ASH[3]); t.box(x - 0.55, y + 0.19, z - 0.38, x + 0.55, y + 0.36, z + 0.38, DRESS[1]);
  t.box(x - 0.42, y + 0.35, z - 0.2, x + 0.42, y + 0.36 + h - 0.22, z + 0.2, ASH[1]); t.box(x - 0.32, y + 0.34 + h - 0.22, z - 0.18, x + 0.32, y + 0.36 + h, z + 0.18, ASH[0]);
  const f = z + 0.215, m = y + 0.36 + h * 0.52;
  const line = (ax: number, ay: number, bx: number, by: number) => beam(t, [x + ax, m + ay, f], [x + bx, m + by, f], 0.075, 0.045, RUNELIGHT);
  for (const [ax, ay, bx, by] of GLYPHS[kind]!) line(ax, ay, bx, by);
}
/** an opening in the back wall with the first steps of a stair going up into the rock */
function stairMouth(t: Tris, x: number, y: number, z: number) {
  t.box(x - 0.62, y, z - 0.02, x + 0.62, y + 2.2, z + 0.02, hex("#1c1a18"));
  for (let k = 0; k < 4; k++) t.box(x - 0.55, y + k * 0.17, z, x + 0.55, y + (k + 1) * 0.17, z + 0.52 - k * 0.12, ASH[k % 2 ? 0 : 2]!);
  for (const s of [-1, 1]) t.box(x + s * 0.62 - 0.11, y, z - 0.02, x + s * 0.62 + 0.11, y + 2.3, z + 0.14, DRESS[1]);
  t.box(x - 0.85, y + 2.2, z - 0.02, x + 0.85, y + 2.5, z + 0.16, DRESS[0]);
}
/** a trap door in the floor, standing a hand proud, with the head of its ladder */
function hatch(t: Tris, x: number, y: number, z: number) {
  t.box(x - 0.7, y - 0.02, z - 0.7, x + 0.7, y + 0.06, z + 0.7, M.oakB);
  for (let k = 0; k < 4; k++) t.box(x - 0.62 + k * 0.32, y + 0.05, z - 0.62, x - 0.33 + k * 0.32, y + 0.1, z + 0.62, k % 2 ? OAKC : M.plank);
  for (const s of [-0.45, 0.45]) t.box(x - 0.66, y + 0.09, z + s - 0.04, x + 0.3, y + 0.12, z + s + 0.04, IRON);
  t.cylinder("y", x + 0.45, y + 0.13, z, 0.09, 0.06, 8, IRON);
  for (const s of [-0.24, 0.24]) t.box(x + s - 0.035, y, z - 0.86, x + s + 0.035, y + 0.95, z - 0.78, OAKC);
  for (const h of [0.35, 0.65, 0.9]) t.box(x - 0.24, y + h, z - 0.85, x + 0.24, y + h + 0.05, z - 0.79, M.plank);
}
function ladder(t: Tris, x: number, z: number, y0: number, y1: number) {
  for (const s of [-0.28, 0.28]) t.box(x + s - 0.04, y0, z - 0.05, x + s + 0.04, y1, z + 0.05, OAKC);
  for (let y = y0 + 0.28; y < y1 - 0.1; y += 0.3) t.box(x - 0.3, y, z - 0.03, x + 0.3, y + 0.05, z + 0.03, M.plank);
}

export function furnishings(): Raw {
  const t = new Tris(2, true), r = rng(4307), seats: SeatSpec[] = [], lights: LightSpec[] = [];
  // ── the trade hall ──
  for (const q of TABLES) table(t, r, q.x, 0, TABLE_Z, q.len, seats);
  for (const x of BARRELS) barrel(t, x, 0, BARREL_Z);
  shelves(t, r, SHELVES.x, 0, SHELVES.z, SHELVES.w);
  // the scale on its counter
  { const { x, z } = SCALE;
    t.box(x - 0.7, 0, z - 0.4, x + 0.7, 0.86, z + 0.4, OAKC); t.box(x - 0.8, 0.84, z - 0.48, x + 0.8, 0.94, z + 0.48, M.plank);
    t.box(x - 0.04, 0.93, z - 0.04, x + 0.04, 1.6, z + 0.04, IRON); t.box(x - 0.5, 1.55, z - 0.025, x + 0.5, 1.6, z + 0.025, GOLD);
    for (const s of [-0.46, 0.46]) { t.box(x + s - 0.008, 1.2, z - 0.008, x + s + 0.008, 1.56, z + 0.008, IRON); t.cylinder("y", x + s, 1.19, z, 0.18, 0.035, 10, GOLD); }
    for (let i = 0; i < 4; i++) lump(t, r, [x - 0.52 + r() * 0.14, 1.23 + i * 0.012, z - 0.06 + r() * 0.12], 0.045, ROCK[1]);
    for (let i = 0; i < 3; i++) t.cylinder("y", x + 0.46, 1.22 + i * 0.03, z, 0.07, 0.035, 8, GOLD); }
  // banners on the back wall, on their rods
  for (const [x, c] of [[-14.4, TEAL], [-10.2, M.red], [-8.2, TEAL]] as const) {
    t.box(x - 0.7, 2.62, IN0 - 0.02, x + 0.7, 2.7, IN0 + 0.09, OAK);
    t.box(x - 0.55, 1.35, IN0 - 0.01, x + 0.55, 2.66, IN0 + 0.05, c); t.box(x - 0.22, 1.85, IN0 + 0.04, x + 0.22, 2.3, IN0 + 0.07, GOLD);
  }
  // ── the gallery: joists from the back wall to a beam on the arcade, box beds, a rail along the edge ──
  const G = GALLERY.y, PX = [-15.7, -11.5, -7.3, -3.35], Pz = GALLERY.front - 0.35;
  for (let x = -15.85; x < -3.1; x += 0.62) t.box(x - 0.09, G - 0.36, Z0, x + 0.09, G - 0.07, GALLERY.front + 0.08, M.oakB);
  for (let z = IN0, k = 0; z < GALLERY.front - 0.01; z += 0.315, k++) t.box(-16, G - 0.08, z, -3, G, Math.min(GALLERY.front + 0.04, z + 0.3), k % 2 ? M.plank : OAKC);
  t.box(-16, G - 0.66, Pz - 0.22, -3, G - 0.35, Pz + 0.22, OAK);
  for (const x of PX) pier(t, x, 0, Pz, 3.1, 0.26);
  for (let i = 0; i + 1 < PX.length; i++) ring(t, r, (PX[i]! + PX[i + 1]!) / 2, 3.1, (PX[i + 1]! - PX[i]!) / 2 - 0.22, 1.45, 0.36, Pz - 0.25, Pz + 0.25, [ASH[0], DRESS[1], ASH[2]]);
  // (short posts from the pier heads to the beam, braced)
  for (const x of PX) { t.box(x - 0.18, 3.1, Pz - 0.18, x + 0.18, G - 0.62, Pz + 0.18, OAK); for (const s of [-1, 1]) if (x + s * 0.8 > -16 && x + s * 0.8 < -3) beam(t, [x, 4.35, Pz], [x + s * 0.8, G - 0.6, Pz], 0.14, 0.14, OAKC); }
  BEDS.forEach((x, i) => boxBed(t, x, G, BED_Z, i === 1 ? M.blue : M.red));
  rail(t, [-15.95, G, GALLERY.front - 0.06], [-3.06, G, GALLERY.front - 0.06]);
  rail(t, [-15.94, G, IN0 + 0.45], [-15.94, G, GALLERY.front - 0.1]);
  rail(t, [-3.06, G, IN0 + 0.05], [-3.06, G, STAIR.z - STAIR.w / 2 - 0.1]);
  stairMouth(t, RUNE_STAIR.x, G, RUNE_STAIR.z);
  // ── the stair ──
  { const { x0, x1, z, w } = STAIR, n = 30, dx = (x1 - x0) / n, dy = G / n;
    const under = (k: number) => G * Math.max(0, k / n - 0.32 * Math.sin(Math.PI * (k / n)) - 0.08);
    for (let k = 0; k < n; k++) {
      const a = Math.min(x0 + k * dx, x0 + (k + 1) * dx), b = a - dx, top = (k + 1) * dy, low = Math.max(0, Math.max(under(k), under(k + 1)) - 0.02);
      t.box(a, low, z - w / 2, b, top - 0.05, z + w / 2, ASH[0]);
      t.box(a - 0.015, top - 0.07, z - w / 2 - 0.03, b + 0.015, top, z + w / 2 + 0.03, DRESS[0]);
      // (the arch stone under it, one smooth curve from the floor to the gallery)
      if (under(k + 1) > 0.01) beam(t, [x0 + k * dx, Math.max(0, under(k)) + 0.08, z], [x0 + (k + 1) * dx, under(k + 1) + 0.08, z], w - 0.04, 0.24, ASH[k % 2 ? 1 : 2]!);
    }
    for (const s of [-1, 1]) rail(t, [x0 - 0.3, dy * 1.4, z + s * (w / 2 - 0.04)], [x1 + 0.05, G + dy * 0.2, z + s * (w / 2 - 0.04)]); }
  barrel(t, 3.7, 0, BARREL_Z); pier(t, -2.5, 0, -6.7, 7.9, 0.2);
  hatch(t, HATCH_MINE.x, 0, HATCH_MINE.z); hatch(t, HATCH_STORE.x, 0, HATCH_STORE.z);
  // ── the forge: a hearth built in courses, a hood stepping in to the flue, bellows, anvils, the trough ──
  { const { x0, x1, z0, z1 } = HEARTH;
    for (let y = 0, k = 0; y < 1.04; y += 0.35, k++) for (let x = x0 - (k % 2) * 0.3; x < x1 - 0.05; x += 0.8) t.box(Math.max(x0, x) + 0.012, y, z0 - 0.1, Math.min(x1, x + 0.8) - 0.012, y + 0.345, z1, ASH[(k + Math.floor(Math.abs(x))) % 4]!);
    t.box(x0 - 0.2, 1.05, z0 - 0.1, x1 + 0.2, 1.22, z1 + 0.2, DRESS[1]); t.box(x0 + 0.6, 1.21, z0 + 0.35, x1 - 0.6, 1.31, z1 - 0.3, COAL);
    for (let k = 0; k < 20; k++) t.cone(x0 + 0.85 + r() * (x1 - x0 - 1.7), 1.3, z0 + 0.6 + r() * 1.1, 0.1 + r() * 0.14, 0.35 + r() * 0.85, 5, k % 3 === 0 ? WHITEHOT : HOT);
    for (let i = 0; i < 14; i++) lump(t, r, [x0 + 0.8 + r() * (x1 - x0 - 1.6), 1.33, z0 + 0.6 + r() * 1.1], 0.09, k3(r));
    for (const x of [x0 + 0.1, x1 - 0.1]) pier(t, x, 1.21, -7.1, 1.93, 0.14);
    for (let k = 0; k < 7; k++) { const a = x0 - 0.2 + k * 0.25, b = x1 + 0.2 - k * 0.25, y = 3.12 + k * 0.42; if (b - a > 1) t.box(a, y, Z0 + 0.1, b, y + 0.43, -5.2 - k * 0.22, k % 2 ? ASH[0] : ASH[2]); }
    t.box(14.1, 6, Z0 + 0.1, 15.3, 8.2, -6.6, ASH[1]);
    lights.push({ p: [(x0 + x1) / 2, 2, -5.6], box: [ROOMS.forge.x0, -0.2, Z0, ROOMS.forge.x1, 7.8, Z1], k: 1.7, rgb: [1.3, 0.62, 0.25], fixed: true }); }
  bellows(t, BELLOWS.x, 0, BELLOWS.z);
  for (const a of ANVILS) anvil(t, a.x, 0, a.z);
  { const { x, z } = TROUGH;
    t.box(x - 1, 0, z - 0.6, x + 1, 0.16, z + 0.6, ASH[3]);
    t.box(x - 1, 0.15, z - 0.6, x - 0.84, 0.74, z + 0.6, ASH[1]); t.box(x + 0.84, 0.15, z - 0.6, x + 1, 0.74, z + 0.6, ASH[1]);
    t.box(x - 0.86, 0.15, z - 0.6, x + 0.86, 0.74, z - 0.44, ASH[1]); t.box(x - 0.86, 0.15, z + 0.44, x + 0.86, 0.74, z + 0.6, ASH[1]);
    t.box(x - 0.85, 0.15, z - 0.45, x + 0.85, 0.63, z + 0.45, WATER); }
  // the rack of tongs and hammers on the back wall
  t.box(RACK.x - 2, 2.4, IN0 - 0.02, RACK.x + 2, 2.56, IN0 + 0.16, OAK);
  for (let x = RACK.x - 1.7, k = 0; x < RACK.x + 1.8; x += 0.45, k++) { const low = 1.5 + (k % 3) * 0.15; t.box(x, low, IN0 + 0.02, x + 0.07, 2.46, IN0 + 0.09, k % 2 ? OAKC : IRON); t.box(x - 0.11, low - 0.1, IN0 + 0.01, x + 0.18, low + 0.12, IN0 + 0.13, IRON); }
  for (let i = 0; i < 15; i++) lump(t, r, [COAL_AT.x + (r() - 0.5) * 0.9, 0.08, COAL_AT.z + (r() - 0.5) * 1.3], 0.15, COAL);
  t.box(COAL_AT.x - 0.4, 0, COAL_AT.z - 0.55, COAL_AT.x + 0.4, 0.22, COAL_AT.z + 0.55, COAL);
  for (let i = 0; i < 8; i++) lump(t, r, [COAL_AT.x + (r() - 0.5) * 0.6, 0.25, COAL_AT.z + (r() - 0.5) * 0.8], 0.12, COAL);
  barrel(t, 6.5, 0, BARREL_Z);
  // ── the rune room ──
  const RY = ROOMS.runes.y0;
  STONES.forEach((s, k) => runeStone(t, s.x, RY, s.z, s.h, k));
  stairMouth(t, RUNE_STAIR_UP.x, RY, RUNE_STAIR_UP.z);
  // ── the store ──
  const SY = ROOMS.store.y0;
  shelves(t, r, 1.7, SY, -7.2, 2.4); shelves(t, r, 4.5, SY, -7.2, 2.4);
  for (const z of [-6.8, -6]) t.box(8.4, SY, z - 0.09, 13.6, SY + 0.16, z + 0.09, OAK);
  for (let x = 8.9; x < 13.6; x += 0.85) barrel(t, x, SY + 0.15, -6.4);
  for (const x of GOLD_BOXES) { t.box(x - 0.55, SY, GOLD_Z - 0.4, x + 0.55, SY + 0.6, GOLD_Z + 0.4, OAKC); for (const a of [-0.45, 0.45]) t.box(x + a - 0.06, SY, GOLD_Z - 0.43, x + a + 0.06, SY + 0.62, GOLD_Z + 0.43, IRON); for (let i = 0; i < 16; i++) lump(t, r, [x - 0.35 + r() * 0.7, SY + 0.64, GOLD_Z - 0.24 + r() * 0.48], 0.075, GOLD); }
  ladder(t, 2.6, -0.62, SY, -1.2);
  // ── the mine ──
  const MY = ROOMS.mine.y0;
  for (const x of CARTS) cart(t, r, x, MY + 0.16, CART_Z);
  // the seams: a face of bare rock standing out of the wall, the ore bedded in it
  for (const s of SEAMS) {
    t.box(s.x - 1.3, MY + 0.3, Z0 + 0.1, s.x + 1.3, MY + 2.35, IN0, DARKROCK[3]);
    for (let i = 0; i < s.n; i++) lump(t, r, [s.x + (r() - 0.5) * 2.2, MY + 1.3 + (r() - 0.5) * 1.5, IN0 + 0.01], 0.06 + r() * 0.1, r() < 0.75 ? (s.gold ? GOLD : hex("#9a5a3a")) : s.gold ? TEAL : ROCK[2]);
  }
  ladder(t, LADDER_UP.x, LADDER_UP.z + 0.5, MY, ROOMS.mine.y1);
  return raw(t, { seats, lights });
}
const k3 = (r: () => number) => pick(r, [COAL, hex("#c2461a"), hex("#7a2c14")]);

// ───────────────────────── the face of the mountain, and the great door ─────────────────────────

/** the door's opening: from z = `z0` to `z1`, square up to `spring`, an arch over that */
export const DOOR = { x: -23.4, z0: -5.8, z1: -2.2, spring: 3.1, rise: 1.65 };
/** where the two braziers stand before it */
export const BRAZIERS = [{ x: -25.3, z: 0.3 }, { x: -25.3, z: -8.3 }];
/** the slate by the door */
export const SLATE = { z0: -0.8, z1: -0.14, y0: 1.2, y1: 2.05 };

/** an arch across the door: in y and z */
function doorRing(t: Tris, x0: number, x1: number, more: number, th: number, cols: readonly RGB[]) {
  const c = (DOOR.z0 + DOOR.z1) / 2, rz = (DOOR.z1 - DOOR.z0) / 2 + more, ry = DOOR.rise + more, n = 13;
  const at = (i: number): [number, number] => [DOOR.spring + Math.sin((i / n) * Math.PI) * ry, c - Math.cos((i / n) * Math.PI) * rz];
  for (let i = 0; i < n; i++) {
    const a = at(i), b = at(i + 1), dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz), key = i === 6, o = key ? th * 1.3 : th;
    const u: V3 = [0, dy / L, dz / L], out: V3 = [0, dz / L, -dy / L];
    t.obox([(x0 + x1) / 2 - (key ? 0.06 : 0), (a[0] + b[0]) / 2 + out[1] * o / 2, (a[1] + b[1]) / 2 + out[2] * o / 2], u, out, [1, 0, 0], [L / 2 + 0.012, o / 2, (x1 - x0) / 2], key ? DRESS[0] : cols[i % cols.length]!);
  }
}
export function facade(): Raw {
  const t = new Tris(2, true), r = rng(4409), lights: LightSpec[] = [];
  const { z0, z1, spring, rise } = DOOR, c = (z0 + z1) / 2, hw = (z1 - z0) / 2;
  /** how wide the opening is (half) at height y */
  const open = (y: number) => (y <= spring ? hw : y < spring + rise ? hw * Math.sqrt(1 - ((y - spring) / rise) ** 2) : 0);
  // the wall, in courses, all the way across
  for (let y = 0, k = 0; y < 7.2 - 0.01; y += 0.48, k++) {
    const top = Math.min(7.2, y + 0.48), gap = open((y + top) / 2);
    for (let z = -8.6 - (k % 2) * 0.55; z < 0.6 - 0.01;) {
      let e = z + 0.9 + r() * 0.7; if (0.6 - e < 0.35) e = 0.6;
      const a = Math.max(-8.6, z), col = pick(r, ASH);
      const part = (p: number, q: number) => { if (q - p > 0.05) t.box(-24.25, y + 0.006, p + 0.006, DOOR.x, top - 0.006, q - 0.006, col); };
      if (gap > 0) { part(a, Math.min(e, c - gap - 0.1)); part(Math.max(a, c + gap + 0.1), e); } else part(a, e);
      z = e;
    }
    // jamb stones, long and short, standing proud of the wall
    if (y < spring - 0.05) for (const s of [-1, 1]) { const w = k % 2 ? 0.9 : 1.35, edge = c + s * hw; t.box(-24.5, y, Math.min(edge, edge + s * w), -24.2, Math.min(spring, y + 0.47), Math.max(edge, edge + s * w), DRESS[k % 2]!); }
  }
  doorRing(t, -24.5, -23.4, 0, 0.62, [ASH[0], DRESS[1]]); doorRing(t, -24.34, -24.1, 0.62, 0.3, [ASH[3], ASH[1]]);
  // the cornice, the little blocks under it, the carved band, and an anvil cut in stone over all
  t.box(-24.75, 7.2, -8.8, DOOR.x, 7.5, 0.8, DRESS[1]); for (let z = -8.5; z < 0.3; z += 0.55) t.box(-24.55, 6.96, z, -24.2, 7.22, z + 0.3, ASH[3]);
  carving(t, [-24.27, 6.35, -7.7], [-24.27, 6.35, -0.3], 0.7, [-1, 0, 0], GOLD, M.red);
  t.box(-24.4, 7.49, c - 0.65, -23.9, 7.75, c + 0.55, DRESS[0]); t.box(-24.36, 7.74, c - 0.3, -23.94, 8.16, c + 0.25, GOLD); t.box(-24.42, 8.15, c - 0.75, -23.88, 8.55, c + 0.7, GOLD); beam(t, [-24.15, 8.38, c + 0.68], [-24.15, 8.46, c + 1.25], 0.3, 0.2, GOLD);
  // two pilasters at its ends
  for (const z of [-8.35, 0.35]) { t.box(-24.66, 0, z - 0.45, -24.2, 0.45, z + 0.45, ASH[3]); t.box(-24.55, 0.44, z - 0.34, -24.2, 6.9, z + 0.34, ASH[2]); t.box(-24.64, 6.88, z - 0.42, -24.2, 7.22, z + 0.42, DRESS[0]); carving(t, [-24.565, 1, z], [-24.565, 6.4, z], 0.42, [-1, 0, 0], GOLD, TEAL); }
  // the smiths' slate, hung by the door in its frame: what they want of whoever calls
  { const { z0: a, z1: b, y0, y1 } = SLATE, m = (a + b) / 2;
    t.box(-24.33, y0, a, -24.23, y1, b, OAKC); t.box(-24.41, y0 + 0.07, a + 0.07, -24.31, y1 - 0.07, b - 0.07, COAL);
    // (chalked on it, the four runes the smiths teach: two over two, big enough to read from the step)
    GLYPHS.forEach((strokes, k) => {
      const z = m + (k % 2 ? 0.13 : -0.13), y = (y0 + y1) / 2 + (k < 2 ? 0.18 : -0.18), h = 0.3;
      for (const [ax, ay, bx, by] of strokes) beam(t, [-24.43, y + ay * h, z + ax * h], [-24.43, y + by * h, z + bx * h], 0.04, 0.04, M.cream);
    }); }
  // a step before the door
  t.box(-24.9, -0.3, z0 - 0.4, DOOR.x, 0.04, z1 + 0.4, DRESS[1]);
  // the braziers
  for (const b of BRAZIERS) {
    t.box(b.x - 0.38, -0.3, b.z - 0.38, b.x + 0.38, 0.3, b.z + 0.38, ASH[3]); t.box(b.x - 0.26, 0.29, b.z - 0.26, b.x + 0.26, 1.3, b.z + 0.26, ASH[1]); t.box(b.x - 0.36, 1.29, b.z - 0.36, b.x + 0.36, 1.44, b.z + 0.36, DRESS[0]);
    t.cylinder("y", b.x, 1.55, b.z, 0.42, 0.24, 10, IRON);
    for (let k = 0; k < 9; k++) t.cone(b.x + (r() - 0.5) * 0.45, 1.66, b.z + (r() - 0.5) * 0.45, 0.09 + r() * 0.1, 0.25 + r() * 0.5, 5, k % 3 === 0 ? WHITEHOT : HOT);
    lights.push({ p: [b.x, 2.2, b.z], box: [b.x - 3.5, -0.3, b.z - 3.5, -24.2, 5, b.z + 3.5], k: 0.9, rgb: [1.3, 0.62, 0.25], fixed: true });
  }
  return raw(t, { lights });
}
/** the two leaves of the great door (they open inwards), and the boarded arch over them */
export function door(): Raw {
  const t = new Tris(2, true);
  const { x, z0, z1, spring, rise } = DOOR, c = (z0 + z1) / 2, hw = (z1 - z0) / 2;
  const doors: DoorSpec[] = [
    { p: [x - 0.1, 0.05, z0 + 0.01], a: [0, 0, 1], n: [1, 0, 0], w: hw - 0.015, h: spring - 0.07, rgb: M.oakC, pair: true },
    { p: [x - 0.1, 0.05, z1 - 0.01], a: [0, 0, -1], n: [1, 0, 0], w: hw - 0.015, h: spring - 0.07, rgb: M.oakC },
  ];
  t.box(x - 0.3, spring, z0 - 0.05, x - 0.04, spring + 0.2, z1 + 0.05, M.oakB);
  for (let z = z0, k = 0; z < z1 - 0.01; z += 0.36, k++) {
    const zm = Math.min(z1, z + 0.36), h = rise * Math.sqrt(Math.max(0, 1 - (Math.max(Math.abs(z - c), Math.abs(zm - c)) / hw) ** 2));
    t.box(x - 0.2, spring + 0.18, z + 0.004, x - 0.08, spring + Math.max(0.24, h + 0.12), zm - 0.004, k % 2 ? OAKC : OAK);
  }
  for (const y of [0.5, 0.95]) t.box(x - 0.23, spring + y, c - hw * 0.8, x - 0.19, spring + y + 0.09, c + hw * 0.8, IRON);
  return raw(t, { doors });
}
