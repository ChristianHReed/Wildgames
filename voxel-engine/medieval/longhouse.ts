/**
 * The Norse way of building, as far as the realm has it: turf roofs, plank walls on a low stone foot, carved boards that
 * cross over the gable and end in a beast's head. `longhouse` is a house of the realm (kit.ts's rooms, stairs, doors and
 * lamps) dressed this way; the jarl's hall (jarlhall.ts) is built of the same pieces.
 *
 * Every thing is centred on its origin, stands on y = 0 and faces +z (the long side, with the door).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { cullCovered } from "../farm/structures";
import { PI, medHouse, slope, type HouseStyle, type Mason, type Roof, type Side } from "../island/med-kit";
import { LAMP_NIGHT } from "../farm/fittings";
import { M, pick, rafters, townHouse, type RGB, type TownHouse } from "./kit";

type V3 = [number, number, number];
export const TURF = [hex("#6f8f3e"), hex("#628236"), hex("#7d9a47"), hex("#8a9c4c")] as const;
const SOD = hex("#5b4128"), RIDGE = hex("#6b5232"), EARTH = [hex("#86643f"), hex("#7d5d3a")] as const;
export const CARVE = { pale: hex("#b08a5e"), gold: M.gold, red: M.red, teal: hex("#2f7266") };

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** a timber from a to b, `w` wide (level) and `h` deep */
export function beam(t: Tris, a: V3, b: V3, w: number, h: number, c: RGB) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), u = norm(d), up: V3 = Math.abs(u[1]) < 0.96 ? [0, 1, 0] : [1, 0, 0];
  const side = norm(cross(u, up));
  t.obox(mul(add(a, b), 0.5), u, cross(side, u), side, [len / 2, h / 2, w / 2], c);
}

/** a band of interlace from a to b on a face that looks `out`: crossing strokes and knots */
export function carving(t: Tris, a: V3, b: V3, wide: number, out: V3, c1: RGB = CARVE.pale, c2: RGB = CARVE.gold) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), u = norm(d), o = norm(out), side = norm(cross(u, o)), n = Math.max(1, Math.round(len / (wide * 1.25)));
  const at = (s: number, v: number, lift: number): V3 => add(add(add(a, mul(u, s)), mul(side, v * wide)), mul(o, lift));
  for (let k = 0; k < n; k++) {
    const s0 = (k / n) * len, s1 = ((k + 1) / n) * len;
    beam(t, at(s0, -0.4, 0.012), at(s1, 0.4, 0.012), wide * 0.14, 0.03, c1);
    beam(t, at(s0, 0.4, 0.02), at(s1, -0.4, 0.02), wide * 0.14, 0.03, c1);
    t.obox(at((s0 + s1) / 2, 0, 0.035), u, side, o, [wide * 0.11, wide * 0.11, 0.02], c2);
  }
}

/** a carved beast's head on a curving neck, looking along (dx, dz); `s` its size (1: about 1.3 m) */
export function beastHead(t: Tris, base: V3, dx: number, dz: number, s: number, wood: RGB, eye: RGB = CARVE.gold) {
  const d = norm([dx, 0, dz]), at = (fwd: number, y: number): V3 => [base[0] + d[0] * fwd * s, base[1] + y * s, base[2] + d[2] * fwd * s];
  const neck = [[0, 0, 0.17], [-0.08, 0.45, 0.15], [0.02, 0.85, 0.13], [0.26, 1.12, 0.12], [0.5, 1.18, 0.11]] as const;
  for (let i = 0; i + 1 < neck.length; i++) t.tube(at(neck[i]![0], neck[i]![1]), at(neck[i + 1]![0], neck[i + 1]![1]), neck[i]![2] * s, neck[i + 1]![2] * s, 6, wood);
  beam(t, at(0.34, 1.2), at(0.98, 1.16), 0.24 * s, 0.17 * s, wood);
  beam(t, at(0.9, 1.19), at(1.06, 1.3), 0.16 * s, 0.11 * s, wood); // the curled snout
  beam(t, at(0.4, 1.02), at(0.9, 0.88), 0.19 * s, 0.09 * s, M.oak);
  beam(t, at(0.45, 1.08), at(1.0, 0.99), 0.08 * s, 0.03 * s, CARVE.red);
  const e = at(0.55, 1.25); t.ellipsoid(e[0], e[1], e[2], 0.14 * s, 0.05 * s, 0.14 * s, 0, 8, () => eye);
  for (const [f, y] of [[0.3, 1.24], [0.08, 1.02], [-0.06, 0.7]] as const) beam(t, at(f, y), at(f - 0.3, y + 0.2), 0.07 * s, 0.05 * s, CARVE.red);
}

/** a painted round shield hung flat on a face that looks +z */
export function hungShield(t: Tris, x: number, y: number, z: number, rad: number, a: RGB, b: RGB) {
  for (let k = 0; k < 8; k++) { const q = (k / 8) * Math.PI * 2, q1 = ((k + 1) / 8) * Math.PI * 2; t.tri([x, y, z + 0.06], [x + Math.cos(q) * rad, y + Math.sin(q) * rad, z + 0.04], [x + Math.cos(q1) * rad, y + Math.sin(q1) * rad, z + 0.04], k % 2 ? a : b); }
  t.cylinder("z", x, y, z + 0.02, rad * 0.99, 0.03, 8, M.oakB);
  t.ellipsoid(x, y, z + 0.06, rad * 0.22, rad * 0.22, 0.07, 0, 8, () => M.iron);
}

/**
 * Turf on the two slopes of a roof from a0 to a1 along its ridge, `ov` out past the walls: sods in patches over the
 * boards, a dark edge of earth at the eaves, tufts standing up, and a roll of turf along the ridge.
 */
export function turfCover(R: Roof, r: () => number, a0: number, a1: number, ov = 0.45, tufts = 1.1) {
  const { t, hs, p, Yw } = R, end = hs + ov, rows = Math.max(3, Math.round(end / 0.75)), w = end / rows, cs = 1 / Math.hypot(1, p);
  /** a point on the turf: s out from the ridge, a along it */
  const on = (sg: number, a: number, s: number, d: number): V3 => { const y = Yw + (hs - s) * p + d * cs, q = sg * (s + d * p * cs); return R.ridge === "x" ? [a, y, q] : [q, y, a]; };
  for (const sg of [-1, 1]) {
    for (let k = 0; k < rows; k++) {
      for (let a = a0; a < a1 - 0.05;) {
        const b = Math.min(a1, a + 0.8 + r() * 0.9), lift = r() * 0.05;
        slope(R, sg, a, b > a1 - 0.35 ? a1 : b, k * w, (k + 1) * w + 0.03, 0.14, 0.36 + lift + (k % 2) * 0.008, pick(r, TURF));
        a = b > a1 - 0.35 ? a1 : b;
      }
    }
    slope(R, sg, a0 + 0.01, a1 - 0.01, end - 0.02, end + 0.09, 0.1, 0.34, SOD); // the earth showing at the eave
    for (const [x0, x1] of [[a0 - 0.05, a0 + 0.06], [a1 - 0.06, a1 + 0.05]] as const) slope(R, sg, x0, x1, 0.02, end + 0.06, 0.13, 0.44, SOD);
    const n = Math.round((a1 - a0) * end * tufts);
    for (let k = 0; k < n; k++) { const q = on(sg, a0 + 0.15 + r() * (a1 - a0 - 0.3), 0.2 + r() * (end - 0.25), 0.36); t.cone(q[0], q[1] - 0.03, q[2], 0.05 + r() * 0.04, 0.1 + r() * 0.14, 3, pick(r, TURF)); }
  }
  const top = Yw + hs * p + 0.4 * Math.hypot(1, p);
  if (R.ridge === "x") t.box(a0, top - 0.14, -0.2, a1, top + 0.08, 0.2, RIDGE); else t.box(-0.2, top - 0.14, a0, 0.2, top + 0.08, a1, RIDGE);
}
/** a whole turf roof: rafters, boards and turf */
export function turf(R: Roof, r: () => number, ov = 0.45, ovg = 0.3) {
  rafters(R, ov, ovg);
  turfCover(R, r, -R.ha - ovg, R.ha + ovg, ov);
}

/**
 * The boards that lie on a gable's two slopes and cross above the ridge, at `at` along the ridge, looking `out` (±1):
 * each ends in a beast's head. `hs` half the walls' span, `Yw` their top.
 */
export function crossedBoards(t: Tris, ridge: "x" | "z", at: number, out: number, hs: number, Yw: number, p: number, ov: number, wide: number, c: RGB, head: number, carved: boolean) {
  const rise = 0.5 * Math.hypot(1, p) - 0.17, pt = (a: number, y: number, s: number): V3 => (ridge === "x" ? [a, y, s] : [s, y, a]);
  const over = wide * 2.2 + head * 0.35;
  for (const sg of [-1, 1]) {
    const a = at + sg * 0.02, foot = pt(a, Yw - (ov + 0.1) * p + rise, sg * (hs + ov + 0.1)), top = pt(a, Yw + hs * p + rise + over * p * 0.7, -sg * over * 0.7);
    beam(t, foot, top, 0.14, wide, c);
    const o: V3 = ridge === "x" ? [out, 0, 0] : [0, 0, out];
    if (carved) carving(t, add(pt(a, Yw - ov * p * 0.6 + rise, sg * (hs + ov * 0.6)), mul(o, 0.075)), add(pt(a, Yw + hs * p + rise - 0.1, sg * 0.05), mul(o, 0.075)), wide * 0.6, o);
    const d = ridge === "x" ? [0, -sg] : [-sg, 0];
    beastHead(t, [top[0], top[1] - 0.15, top[2]], d[0]!, d[1]!, head, c);
  }
}

/** planks standing on a wall's face from `from` up to `to` (or to the slope above, `top`), round its openings */
export function planked(m: Mason, s: Side, holes: Parameters<Mason["panel"]>[8], from: number, to: number, a: RGB, b: RGB, top?: (q: number) => number) {
  const L = s[1] === "z" ? m.hx : m.hz;
  for (let q = -L, k = 0; q < L - 0.01; q += 0.3, k++) {
    const q1 = Math.min(L, q + 0.275);
    if (top) { const y = Math.min(top(q), top(q1)); if (y > to + 0.05) m.wb(s, q, q1, to, y, -0.04 - (k % 2) * 0.008, 0, k % 2 ? a : b); }
    else m.panel(s, q, q1, from, to, -0.04 - (k % 2) * 0.008, 0, k % 2 ? a : b, holes);
  }
}

/** how far the long walls belly out in the middle, and how much higher the roof rises there */
const BOW = 0.8, KEEL = 0.75, OVER = 0.45, PITCH = 0.95;
const belly = (x: number, hx: number) => Math.max(0, 1 - (x / (hx + 0.3)) ** 2);

/**
 * The front of a longhouse between its openings, with the windows where island/med-kit.ts lays them: where the posts
 * lean on the wall and where the shields hang (each shield also a thing to knock on: castle-life.ts). A tall house
 * carries a row of shields between its floors, like a ship's along the gunwale; a low one hangs them on its piers.
 */
export function front(hx: number, hz: number, floors: number, door?: number) {
  const n = Math.max(2, Math.floor((2 * hx - 0.8) / 1.6)), at = (i: number) => -hx + ((i + 0.5) * 2 * hx) / n, xd = at(door ?? Math.floor((n - 1) / 2));
  const clear = (x: number, half: number) => Math.abs(x - xd) > 0.75 + half;
  const paint = [[M.red, M.cream], [M.blue, M.gold], [CARVE.teal, M.cream], [M.red, M.gold]] as const;
  const posts = [-hx + 0.28, hx - 0.28], shields: { x: number; y: number; z: number; r: number; a: RGB; b: RGB }[] = [];
  const hang = (x: number, y: number, r: number) => { const [a, b] = paint[shields.length % paint.length]!; shields.push({ x, y, z: hz + BOW * belly(x, hx) + 0.09, r, a, b }); };
  const piers = Array.from({ length: n - 1 }, (_, i) => (at(i) + at(i + 1)) / 2).filter((x) => clear(x, 0.3));
  if (floors > 1) { posts.push(...piers); for (let i = 0; i < n; i++) if (clear(at(i), 0.45)) hang(at(i), 3.05, 0.4); }
  else for (const x of piers) hang(x, 1.6, 0.38);
  return { posts, shields };
}

/** a slab of a curved surface: the four corners in order round it, lifted `up` off them, `thick` */
function patch(t: Tris, a: V3, b: V3, c: V3, d: V3, up: number, thick: number, col: RGB, out: V3) {
  const u = norm(add(add(b, mul(a, -1)), add(c, mul(d, -1)))), v0 = add(add(d, mul(a, -1)), add(c, mul(b, -1)));
  let n = norm(cross(u, norm(v0))); if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) n = mul(n, -1);
  const v = norm(cross(n, u)), m = add(mul(add(add(a, b), add(c, d)), 0.25), mul(n, up));
  const du = (Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) + Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])) / 4, dv = Math.hypot(...v0) / 4;
  t.obox(m, u, v, n, [du + 0.02, dv + 0.02, thick / 2], col);
}

/** a turf roof like a boat turned over: its eaves follow the bellied walls and its ridge rises to the middle like a keel */
function boatRoof(R: Roof, r: () => number) {
  const { t, ha: hx, hs: hz, Yw, p } = R, x0 = -hx - OVER, x1 = hx + OVER, nx = Math.ceil((x1 - x0) / 0.62), ny = 6;
  const eave = Yw - OVER * p, ridge = (x: number) => Yw + hz * p + KEEL * belly(x, hx);
  /** a point of a slope: x along, u from the eave (0) to the ridge (1) */
  const P = (sg: number, x: number, u: number): V3 => [x, eave + u * (ridge(x) - eave) + Math.sin(Math.PI * u) * 0.14, sg * (1 - u) * (hz + BOW * belly(x, hx) + OVER)];
  for (const sg of [-1, 1]) {
    const out: V3 = [0, 1, sg];
    for (let i = 0; i < nx; i++) {
      const a = x0 + (i / nx) * (x1 - x0), b = x0 + ((i + 1) / nx) * (x1 - x0);
      for (let j = 0; j < ny; j++) {
        const u = j / ny, w = (j + 1) / ny, q = [P(sg, a, u), P(sg, b, u), P(sg, b, w), P(sg, a, w)] as const;
        patch(t, ...q, 0.05, 0.05, M.plankB, out);
        patch(t, ...q, 0.16 + (j % 2) * 0.012 + r() * 0.04, 0.17, pick(r, TURF), out);
        for (let k = 0; k < 2; k++) if (r() < 0.7) { const c = P(sg, a + r() * (b - a), u + r() * (w - u)); t.cone(c[0], c[1] + 0.24, c[2], 0.05 + r() * 0.04, 0.1 + r() * 0.13, 3, pick(r, TURF)); }
      }
      // the earth showing at the eave, the rafters seen from inside
      beam(t, add(P(sg, a, 0), [0, 0.06, sg * 0.03]), add(P(sg, b + 0.02, 0), [0, 0.06, sg * 0.03]), 0.12, 0.2, SOD);
      if (i % 2 === 1) beam(t, P(sg, a, 0.04), P(sg, a, 0.98), 0.09, 0.12, M.oak);
    }
    for (const x of [x0 - 0.02, x1 + 0.02]) for (let j = 0; j < ny; j++) beam(t, add(P(sg, x, j / ny), [0, 0.12, 0]), add(P(sg, x, (j + 1) / ny), [0, 0.12, 0]), 0.1, 0.24, SOD);
  }
  for (let i = 0; i < nx; i++) { const a = x0 + (i / nx) * (x1 - x0), b = x0 + ((i + 1) / nx) * (x1 - x0); beam(t, [a, ridge(a) + 0.28, 0], [b + 0.02, ridge(b) + 0.28, 0], 0.34, 0.18, RIDGE); }
}

/** the long walls, bellied out round the house's own straight ones, with a porch over the door, and the two gable ends */
function boatSkin(m: Mason, holes: Record<Side, { a0: number; a1: number; y0: number; y1: number }[]>, y: { Yw: number; from: number; floors: number }, door?: number) {
  const t = m.t, { hx, hz, r } = m, Yw = y.Yw, wide = (x: number) => hz + BOW * belly(x, hx) + 0.02;
  const rocks = [M.stoneA, M.stoneB, M.stoneD, M.stone] as const;
  for (const s of ["+z", "-z"] as const) {
    const sg = s === "+z" ? 1 : -1, open = holes[s], at = (x: number, y: number, o = 0): V3 => [x, y, sg * (wide(x) + o)];
    /** an upright piece of the bellied wall from a to b, y0..y1, `o` further out */
    const piece = (a: number, b: number, y0: number, y1: number, o: number, thick: number, col: RGB) => {
      if (y1 - y0 < 0.01 || b - a < 0.01) return;
      const A = at(a, 0, o), B = at(b, 0, o), u = norm([B[0] - A[0], 0, B[2] - A[2]]), n = norm(cross(u, [0, 1, 0])), len = Math.hypot(B[0] - A[0], B[2] - A[2]);
      t.obox([(A[0] + B[0]) / 2, (y0 + y1) / 2, (A[2] + B[2]) / 2], u, [0, 1, 0], n, [len / 2 + 0.006, (y1 - y0) / 2, thick / 2], col);
    };
    const cuts = [-hx, hx, ...open.flatMap((h) => [h.a0, h.a1])];
    for (let x = -hx + 0.3; x < hx - 0.05; x += 0.3) cuts.push(x);
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i]!, b = cuts[i + 1]!, mid = (a + b) / 2; if (b - a < 0.02) continue;
      let lo = -0.3;
      for (const h of open.filter((h) => h.a0 < mid && h.a1 > mid).sort((p, q) => p.y0 - q.y0)) { piece(a, b, lo, h.y0 < 0.3 ? lo : h.y0, i % 2 * 0.008, 0.09, i % 2 ? M.oak : M.oakC); lo = h.y1; }
      piece(a, b, lo, Yw + 0.02, (i % 2) * 0.008, 0.09, i % 2 ? M.oak : M.oakC);
    }
    // the stones along its foot, the wall plate under the eave
    for (let x = -hx; x < hx - 0.1;) { const x2 = Math.min(hx, x + 0.45 + r() * 0.35), h = open.find((o) => o.y0 < 0.3 && x2 > o.a0 - 0.05 && x < o.a1 + 0.05); const a = h && x >= h.a0 - 0.05 ? h.a1 + 0.05 : x, b = h && x < h.a0 ? Math.min(x2, h.a0 - 0.05) : x2; if (b - a > 0.15) piece(a, b - 0.02, -0.4, 0.34 + r() * 0.24, 0.07, 0.2, pick(r, rocks)); x = x2; }
    for (let x = -hx; x < hx - 0.05; x += 0.6) piece(x, Math.min(hx, x + 0.6), Yw - 0.2, Yw, 0.075, 0.1, M.oakB);
    // the ways through to each window and door: jambs, a lintel, a sill
    for (const h of open) {
      const z0 = sg * (hz - 0.02), deep = (x: number) => sg * (wide(x) + 0.06), door = h.y0 < 0.3;
      const slab = (x0: number, x1: number, y0: number, y1: number, col: RGB, z: number) => t.box(x0, y0, Math.min(z0, z), x1, y1, Math.max(z0, z), col);
      slab(h.a0 - 0.09, h.a0, door ? 0 : h.y0 - 0.08, h.y1 + 0.1, door ? CARVE.red : M.oakB, deep(h.a0));
      slab(h.a1, h.a1 + 0.09, door ? 0 : h.y0 - 0.08, h.y1 + 0.1, door ? CARVE.red : M.oakB, deep(h.a1));
      slab(h.a0, h.a1, h.y1, h.y1 + 0.1, door ? CARVE.red : M.oakB, deep((h.a0 + h.a1) / 2));
      if (door) slab(h.a0, h.a1, -0.3, h.y0, M.stoneB, deep((h.a0 + h.a1) / 2));
      else slab(h.a0, h.a1, h.y0 - 0.08, h.y0, M.oakC, deep((h.a0 + h.a1) / 2));
    }
    // leaning posts that shore up the walls, between the windows (the back wall has none low down, so it takes four)
    for (const x of s === "+z" ? front(hx, hz, y.floors, door).posts : [-0.9, -0.34, 0.34, 0.9].map((f) => f * hx)) {
      if (open.some((h) => h.y0 < 2.6 && x > h.a0 - (h.y0 < 0.3 ? 0.6 : 0.1) && x < h.a1 + (h.y0 < 0.3 ? 0.6 : 0.1))) continue;
      beam(t, at(x, -0.2, 0.85), at(x, Math.min(Yw, 3.0) - 0.4, 0.1), 0.22, 0.22, M.oakB);
      const q = at(x, 0, 0.85); t.box(q[0] - 0.19, -0.3, q[2] - 0.19, q[0] + 0.19, 0.16, q[2] + 0.19, M.stoneB);
    }
    for (const e of [-1, 1]) t.box(e * hx - 0.13, -0.3, Math.min(sg * hz, sg * (wide(hx) + 0.07)), e * hx + 0.1, Yw, Math.max(sg * hz, sg * (wide(hx) + 0.07)), M.oakB);
  }
  // the porch over the door: two red posts, a little turf roof of its own, crossed boards that end in beasts
  for (const h of holes["+z"].filter((q) => q.y0 < 0.3)) {
    const xd = (h.a0 + h.a1) / 2, z0 = wide(xd) + 0.05, z1 = z0 + 1.05, half = 0.98, low = 2.8, high = 3.62;
    for (const e of [-1, 1]) {
      const x = xd + e * 0.82;
      t.box(x - 0.11, -0.2, z1 - 0.11, x + 0.11, low + 0.06, z1 + 0.11, CARVE.red); carving(t, [x, 0.3, z1 + 0.112], [x, low - 0.2, z1 + 0.112], 0.16, [0, 0, 1]);
      beam(t, [x, low, z0 - 0.1], [x, low, z1], 0.16, 0.16, M.oakB);
      const A: V3 = [xd + e * (half + 0.12), low, z0 - 0.3], B: V3 = [xd + e * (half + 0.12), low, z1 + 0.28], C: V3 = [xd, high, z1 + 0.28], D: V3 = [xd, high, z0 - 0.3];
      patch(t, A, B, C, D, 0.04, 0.05, M.plankB, [e, 1, 0]); patch(t, A, B, C, D, 0.13, 0.13, TURF[e > 0 ? 0 : 2], [e, 1, 0]);
      beam(t, [xd + e * (half + 0.2), low + 0.02, z1 + 0.34 + e * 0.012], [xd - e * 0.22, high + 0.4, z1 + 0.34 + e * 0.012], 0.09, 0.19, CARVE.red);
      beastHead(t, [xd - e * 0.2, high + 0.28, z1 + 0.34 + e * 0.012], -e, 0, 0.34, CARVE.red);
    }
    t.box(xd - 0.95, low - 0.08, z1 - 0.1, xd + 0.95, low + 0.12, z1 + 0.14, CARVE.red); carving(t, [xd - 0.85, low + 0.02, z1 + 0.142], [xd + 0.85, low + 0.02, z1 + 0.142], 0.14, [0, 0, 1]);
    t.box(xd - 0.85, -0.3, z0 - 0.05, xd + 0.85, 0.12, z1 + 0.2, M.stoneA);
    t.box(xd - 0.07, low - 0.52, z1 - 0.07, xd + 0.07, low - 0.3, z1 + 0.07, M.dark); t.box(xd - 0.008, low - 0.3, z1 - 0.008, xd + 0.008, low - 0.08, z1 + 0.008, M.iron);
    t.box(xd - 0.045, low - 0.48, z1 - 0.045, xd + 0.045, low - 0.34, z1 + 0.045, LAMP_NIGHT);
    m.fit.lights.push({ p: [xd, low - 0.42, z1], box: [xd - 3, 0, z0 - 0.3, xd + 3, 4, z1 + 3], k: 2.6, night: true });
  }
  // inside, boards on the walls in place of the whitewash (and up the gables to the roof)
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const L = (s[1] === "z" ? hx : hz) - PI;
    for (let q = -L, k = 0; q < L - 0.01; q += 0.3, k++) {
      const q1 = Math.min(L, q + 0.3), col = k % 2 ? M.oakC : M.plankB, d = PI + 0.014 + (k % 2) * 0.008;
      m.panel(s, q, q1, 0.2, Yw, PI, d, col, holes[s]);
    }
  }
  for (const e of [-1, 1]) {
    const x = e * (hx - PI - 0.016), up = (z: number) => Yw + Math.max(0, hz - Math.abs(z)) * PITCH;
    for (let a = -hz + PI, k = 0; a < hz - PI - 0.01; a += 0.3, k++) {
      const b = Math.min(hz - PI, a + 0.3), col = k % 2 ? M.oakC : M.plankB;
      for (const [z0, z1] of a < 0 && b > 0 ? [[a, 0], [0, b]] : [[a, b]]) {
        const lo = e > 0 ? z0! : z1!, hi = e > 0 ? z1! : z0!;
        t.quad([x, Yw, lo], [x, Yw, hi], [x, up(hi), hi], [x, up(lo), lo], col);
      }
    }
  }
  // painted shields along the front
  for (const q of front(hx, hz, y.floors, door).shields) hungShield(t, q.x, q.y, q.z - 0.02, q.r, q.a, q.b);
  // the gable ends
  for (const s of ["+x", "-x"] as const) {
    planked(m, s, holes[s], y.from, Yw, M.oak, M.oakC);
    planked(m, s, holes[s], Yw, Yw, M.oakC, M.plankB, (q) => Yw + (hz - Math.abs(q)) * PITCH);
    for (let q = -hz; q < hz - 0.1;) { const q1 = Math.min(hz, q + 0.45 + r() * 0.4); m.wb(s, q, q1 - 0.02, -0.3, 0.45 + r() * 0.3, -0.09 - r() * 0.05, 0, pick(r, rocks)); q = q1; }
    for (const h of holes[s]) m.panel(s, -hz, hz, h.y1 + 0.2, h.y1 + 0.38, -0.07, 0, M.oakB, holes[s]);
  }
  for (const e of [-1, 1]) crossedBoards(t, "x", e * (hx + OVER + 0.05), e, hz + 0.06, Yw, PITCH, OVER, 0.24, M.oakC, 0.55, true);
}

/** the smoke hood on the ridge over the fire: a box of boards with slots for the smoke and a little turf roof of its own */
function smokeHood(R: Roof) {
  const { t, ha: hx, hs: hz, Yw, p } = R, x = hx * 0.45, y = Yw + hz * p + KEEL * belly(x, hx) + 0.3;
  t.box(x - 0.36, y - 0.3, -0.3, x + 0.36, y + 0.56, 0.3, M.oakB);
  for (const e of [-1, 1]) for (const a of [-0.22, 0.04]) t.box(x + a, y + 0.18, e * 0.305 - 0.01, x + a + 0.18, y + 0.34, e * 0.305 + 0.01, M.dark);
  for (const e of [-1, 1]) {
    const A: V3 = [x - 0.55, y + 0.38, e * 0.52], B: V3 = [x + 0.55, y + 0.38, e * 0.52], C: V3 = [x + 0.55, y + 0.74, 0], D: V3 = [x - 0.55, y + 0.74, 0];
    patch(t, A, B, C, D, 0.04, 0.05, M.plankB, [0, 1, e]); patch(t, A, B, C, D, 0.11, 0.1, TURF[e > 0 ? 1 : 2], [0, 1, e]);
  }
  t.box(x - 0.58, y + 0.82, -0.07, x + 0.58, y + 0.92, 0.07, RIDGE);
}

/** the tie beam across from slope to slope that the top room's lamp hangs from (at x, where the house hangs it) */
function tie(R: Roof, x: number) {
  const { t, hs: hz, ha: hx, Yw, p } = R, y = Yw + 0.3, eave = Yw - OVER * p, rise = Yw + hz * p + KEEL * belly(x, hx) - eave;
  const u = (y - 0.08 - eave) / rise, z = (1 - u) * (hz + BOW * belly(x, hx) + OVER);
  t.box(x - 0.08, y - 0.08, -z, x + 0.08, y + 0.08, z, M.oak);
}
const style = (door?: number, hood?: boolean, floors = 1): HouseStyle => ({
  landing: 0.8, pitch: PITCH, roof: (R, r) => { boatRoof(R, r); tie(R, floors > 1 ? 0 : 0.6); if (hood) smokeHood(R); }, stone: M.stone, stoneTo: () => 0.85, timber: M.oakB, floorA: EARTH[0], floorB: EARTH[1], chimney: M.stone,
  skin: (m, holes, y) => boatSkin(m, holes, y, door),
});

/** how far out from its own long walls a longhouse's bellied ones stand */
export const BELLY = BOW;
/** a house of the realm built as a longhouse: rooms, stairs and doors as any house (kit.ts), in a hull like an upturned boat */
export function longhouse(o: TownHouse): Part[] {
  return medHouse({ seed: o.seed, hx: o.hx, hz: o.hz, floors: o.floors, roof: "gable", plaster: M.plank, shutter: CARVE.teal, door: o.door, style: style(o.door, o.chimney, o.floors) });
}
/** a town's house, whichever way it is built: under turf as a longhouse, else timber-framed (kit.ts) */
export const dwelling = (o: TownHouse): Part[] => (o.roof === "turf" ? longhouse(o) : townHouse(o));

/** how far a woodshed stands out from a gable end */
export const SHED = 1.45;
/**
 * A lean-to for the winter's wood, against a gable end: its back at x = 0, open to +x, a turf roof falling away from the
 * wall, split logs stacked end on and a block with a few lying by (the pile is a thing to use: shown.ts).
 */
export function woodshed(seed: number): Part[] {
  const t = new Tris(2, true), r = rng(seed * 97), hi = 2.34, lo = 1.86;
  for (const z of [-1.22, 1.22]) { t.box(SHED - 0.14, -0.3, z - 0.07, SHED, lo, z + 0.07, M.oakB); t.box(SHED - 0.2, -0.3, z - 0.13, SHED + 0.06, 0.1, z + 0.13, M.stoneB); beam(t, [0.04, hi, z], [SHED - 0.02, lo, z], 0.1, 0.12, M.oak); beam(t, [SHED - 0.1, lo - 0.45, z], [SHED - 0.55, lo - 0.02, z], 0.08, 0.08, M.oak); }
  t.box(SHED - 0.13, lo - 0.14, -1.36, SHED - 0.01, lo, 1.36, M.oakB);
  for (let z = -1.4; z < 1.35;) {
    const z1 = Math.min(1.4, z + 0.45 + r() * 0.35), A: V3 = [0.02, hi + 0.06, z], B: V3 = [0.02, hi + 0.06, z1], C: V3 = [SHED + 0.18, lo - 0.02, z1], D: V3 = [SHED + 0.18, lo - 0.02, z];
    patch(t, A, B, C, D, 0.03, 0.05, M.plankB, [1, 1, 0]); patch(t, A, B, C, D, 0.1 + r() * 0.03, 0.11, pick(r, TURF), [1, 1, 0]);
    z = z1;
  }
  for (let row = 0; row < 5; row++) for (let z = -1.05 + (row % 2) * 0.11; z < 1.06 - row * 0.05; z += 0.22) {
    const x1 = 0.66 + r() * 0.12, rad = 0.09 + r() * 0.022, y = 0.11 + row * 0.18;
    t.cylinder("x", (0.06 + x1) / 2, y, z, rad, x1 - 0.06, 6, r() < 0.5 ? M.oak : M.oakB, pick(r, [M.plank, M.rope]));
  }
  t.cylinder("y", 1.08, 0.2, -0.55, 0.23, 0.42, 9, M.oakC, M.plank);
  for (const [x, z, a] of [[1.12, 0.3, 0.4], [1.02, 0.68, -0.5]] as const) beam(t, [x - 0.22 * Math.sin(a), 0.08, z - 0.22 * Math.cos(a)], [x + 0.22 * Math.sin(a), 0.08, z + 0.22 * Math.cos(a)], 0.15, 0.14, M.plank);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}
