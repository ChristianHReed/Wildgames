/**
 * The medieval building kit: timber-framed houses with a stone ground floor, a jettied upper storey and a steep
 * roof of thatch or shingles, a stone watchtower, a market hall on posts, stalls, wagons and a jetty. The look comes
 * from World Shard's towns (src/models/build.rs: stone under plaster and oak, thatch, shingle and slate roofs);
 * the rooms, stairs, doors and lamps are Fair Shores' houses (island/med-kit.ts), so every house can be walked into.
 *
 * Every thing is centred on its origin, stands on y = 0 and faces +z.
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { cullCovered } from "../farm/structures";
import { GLASS, LAMP_NIGHT } from "../farm/fittings";
import { inHall, inTower, looseParts, onJetty, onStall, type Goods } from "./loose";
import { medHouse, Mason, opening, slope, MED, PI, PO, ST, type Hole, type HouseStyle, type Roof, type Side } from "../island/med-kit";

export type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];
export const M = {
  oak: hex("#5a4030"), oakB: hex("#4b3427"), oakC: hex("#6b4d38"),
  daub: hex("#ece0c4"), daubB: hex("#e3d1a8"), daubC: hex("#dcc6b0"), daubD: hex("#d5d0bd"),
  stone: hex("#99958c"), stoneA: hex("#aaa59a"), stoneB: hex("#868278"), stoneC: hex("#b7b1a3"), stoneD: hex("#77736b"),
  thatchA: hex("#c2a262"), thatchB: hex("#b39355"), thatchC: hex("#a58649"), thatchD: hex("#8e7340"),
  shingleA: hex("#7c5f48"), shingleB: hex("#6d523e"), shingleC: hex("#8a6c52"), shingleD: hex("#5f4736"),
  slateA: hex("#5e6874"), slateB: hex("#525b67"), slateC: hex("#6b7580"), slateD: hex("#48515c"),
  floorA: hex("#8c6a48"), floorB: hex("#7f5f40"), plank: hex("#9a7550"), plankB: hex("#8a6745"), dark: hex("#3b2a20"), iron: hex("#2b2a29"),
  red: hex("#a93a2e"), blue: hex("#3a5f8a"), green: hex("#4e7a45"), gold: hex("#d9a83f"), cream: hex("#efe5cc"), rope: hex("#c9b07a"),
  hay: hex("#d8b85c"), apple: hex("#c23b2c"), cabbage: hex("#7fae52"), bread: hex("#c98f4c"), sack: hex("#c8b48a"), cloth: hex("#e7dcc0"),
};
export const built = (t: Tris, fit?: Part["fit"]): Part[] => { cullCovered(t); return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit }]; };
export const pick = <T>(r: () => number, l: readonly T[]) => l[Math.floor(r() * l.length)]!;

// ───────────────────────── roofs ─────────────────────────

/** a beam along the ridge, whichever way that runs */
const along = (R: Roof, e: number, y0: number, y1: number, w: number, c: RGB) => (R.ridge === "x" ? R.t.box(-e, y0, -w, e, y1, w, c) : R.t.box(-w, y0, -e, w, y1, e, c));
/** how far past the ridge a thin layer `d` off the roof line starts, so both slopes' pieces meet under the ridge roll */
const lap = (R: Roof, d: number) => -d * (R.p / Math.hypot(1, R.p));
/** rafters under a skin of boards, for the roofs below */
export function rafters(R: Roof, ov: number, ovg: number) {
  const top = R.Yw + R.hs * R.p;
  along(R, R.ha - 0.2, top - 0.24, top, 0.09, M.oak);
  for (const sg of [-1, 1]) {
    for (let a = -R.ha + 0.6; a < R.ha - 0.3; a += 0.9) slope(R, sg, a - 0.05, a + 0.05, 0, R.hs + ov - 0.08, 0, 0.12, M.oak);
    slope(R, sg, -R.ha - ovg + 0.03, R.ha + ovg - 0.03, 0, R.hs + ov - 0.03, 0.12, 0.15, M.plankB);
    for (const e of [-1, 1]) slope(R, sg, e * (R.ha + ovg) - 0.045, e * (R.ha + ovg) + 0.045, 0.02, R.hs + ov + 0.03, -0.1, 0.2, M.oakB); // barge boards
  }
}
/** thick straw in courses, each lapping the one below, under a pegged ridge */
export function thatch(R: Roof, r: () => number, ov = 0.5, ovg = 0.32) {
  rafters(R, ov, ovg);
  const cols = [M.thatchA, M.thatchB, M.thatchC], end = R.hs + ov, n = Math.ceil(end / 0.62), w = end / n;
  for (const sg of [-1, 1]) for (let k = 0; k < n; k++) {
    let a = -R.ha - ovg + 0.02;
    const s0 = k * w, th = 0.4 + (k % 2) * 0.012;
    while (a < R.ha + ovg - 0.03) {
      const a1 = Math.min(R.ha + ovg - 0.02, a + 0.7 + r() * 0.9), j = r() * 0.03;
      slope(R, sg, a, a1, s0 + 0.01, s0 + w + 0.07 + j, 0.15, th + 0.05 - j, pick(r, cols)); // (its foot laps over the course below)
      a = a1;
    }
    slope(R, sg, -R.ha - ovg + 0.03, R.ha + ovg - 0.03, s0 + w - 0.02, s0 + w + 0.05, 0.16, th - 0.02, M.thatchD); // the shadow under each course's foot
  }
  // the ridge: a roll of straw with a scalloped skirt, held down by pegged spars
  for (const sg of [-1, 1]) for (let a = -R.ha - ovg, k = 0; a < R.ha + ovg - 0.05; a += 0.4, k++) slope(R, sg, a, Math.min(R.ha + ovg, a + 0.4), lap(R, 0.42), 0.42 + (k % 2) * 0.14, 0.42, 0.52 + (k % 2) * 0.01, k % 2 ? M.thatchC : M.thatchB);
  const y = R.Yw + R.hs * R.p + 0.5 * Math.hypot(1, R.p);
  R.t.cylinder("x", 0, y, 0, 0.15, 2 * (R.ha + ovg) - 0.02, 7, M.thatchD, M.thatchC);
}
/** rows of split shingles (or slates), each row lapping the one below */
const shingles = (cols: RGB[]) => (R: Roof, r: () => number) => {
  const ov = 0.38, ovg = 0.28, end = R.hs + ov;
  rafters(R, ov, ovg);
  for (const sg of [-1, 1]) for (let s = 0.02, k = 0; s < end - 0.04; s += 0.27, k++) {
    let a = -R.ha - ovg + 0.05;
    while (a < R.ha + ovg - 0.06) {
      const a1 = Math.min(R.ha + ovg - 0.05, a + 0.35 + r() * 0.6), up = (k % 2) * 0.012 + r() * 0.014;
      slope(R, sg, a, a1 - 0.012, s, Math.min(end + 0.04, s + 0.3), 0.15, 0.185 + up, pick(r, cols));
      a = a1;
    }
  }
  const y = R.Yw + R.hs * R.p + 0.19 * Math.hypot(1, R.p);
  along(R, R.ha + ovg, y - 0.2, y + 0.05, 0.15, M.oakB); // (deep and wide enough to sit on both slopes' boards)
};
export const shingle = shingles([M.shingleA, M.shingleB, M.shingleC, M.shingleD]);
export const slate = shingles([M.slateA, M.slateB, M.slateC, M.slateD]);

// ───────────────────────── the frame ─────────────────────────

/** a timber in a wall's face from (a0, y0) to (a1, y1), `w` wide, standing out n0..n1 from it */
function brace(m: Mason, s: Side, a0: number, y0: number, a1: number, y1: number, w: number, out: number, c: RGB) {
  const p = m.P(s, a0, y0, 0), q = m.P(s, a1, y1, 0), L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const u: V3 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L, (q[2] - p[2]) / L], { n } = m.dirs(s), o: V3 = [-n[0], 0, -n[2]];
  const v: V3 = [u[1] * o[2] - u[2] * o[1], u[2] * o[0] - u[0] * o[2], u[0] * o[1] - u[1] * o[0]];
  m.t.obox([(p[0] + q[0]) / 2 + o[0] * out / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + o[2] * out / 2], u, v, o, [L / 2, w / 2, Math.abs(out) / 2], c);
}
const JET = 0.24;
/** stones standing out of a rough wall */
export function rubble(m: Mason, s: Side, y0: number, y1: number, holes: Hole[], every = 1) {
  const L = (s[1] === "z" ? m.hx : m.hz) - 0.1, r = m.r;
  for (let y = y0 + 0.02, k = 0; y < y1 - 0.2; y += 0.24, k++) for (let a = -L + (k % 2) * 0.2; a < L - 0.3; a += 0.42 + r() * 0.12) {
    if (r() > 0.5 * every) continue;
    const w = 0.22 + r() * 0.2, a1 = Math.min(L, a + w);
    if (holes.some((h) => a1 > h.a0 - 0.17 && a < h.a1 + 0.17 && y + 0.2 > h.y0 - 0.1 && y < h.y1 + 0.22)) continue;
    m.wb(s, a, a1, y, y + 0.17 + r() * 0.04, -0.022 - r() * 0.012, 0, pick(r, [M.stoneA, M.stoneB, M.stoneC, M.stoneD]));
  }
}
function frame(m: Mason, holes: Record<Side, Hole[]>, y: { floors: number; from: number; Yw: number; FH: number; Y0: number }, daub: RGB, pitch: number) {
  const { from, Yw, floors } = y, B = 0.16, D = 0.045, r = m.r;
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const L = s[1] === "z" ? m.hx : m.hz, jet = floors > 1 && s[1] === "z" ? JET : 0, top = jet ? Yw - 0.16 : Yw, hs = holes[s];
    rubble(m, s, 0.45, from - 0.05, hs);
    // corner stones
    for (let q = 0.45, k = 0; q < from - 0.2; q += 0.3, k++) for (const e of [-1, 1]) m.wb(s, e > 0 ? L - (k % 2 ? 0.45 : 0.28) : -L - 0.03, e > 0 ? L + 0.03 : -L + (k % 2 ? 0.45 : 0.28), q, q + 0.27, -0.03, 0, k % 2 ? M.stoneC : M.stoneA);
    if (jet) { // the upper storey stands out over the street on the ends of its joists
      m.panel(s, -L, L, from + 0.02, top, -jet, 0, daub, hs);
      for (let a = -L + 0.12; a < L; a += 0.62) m.wb(s, a - 0.07, a + 0.07, from - 0.2, from - 0.02, -jet - 0.06, 0, M.oakC);
    }
    const face = (a0: number, a1: number, y0: number, y1: number, c: RGB, more = 0) => { if (a1 - a0 > 0.03 && y1 - y0 > 0.03) m.wb(s, a0, a1, y0, y1, -jet - D - more, -jet, c); };
    /** a rail along the wall, broken at the openings */
    const rail = (y0: number, y1: number, c: RGB, more = 0) => {
      let a = -L - 0.02;
      for (const h of hs.filter((h) => h.y0 < y1 - 0.01 && h.y1 > y0 + 0.01).sort((p, q) => p.a0 - q.a0)) { face(a, h.a0, y0, y1, c, more); a = h.a1; }
      face(a, L + 0.02, y0, y1, c, more);
    };
    rail(from - 0.04, from + B, M.oak, 0.012); rail(top - B, top, M.oak, 0.012);
    // storey by storey: posts at the corners and beside the openings, a rail at the sills, braces in the open bays
    for (let f = floors > 1 ? 1 : 0; f < floors; f++) {
      const lo = f === 0 ? from : y.Y0 + f * y.FH - 0.2 + (f > 1 ? 0.1 : 0), hi = f === floors - 1 ? top - B : y.Y0 + (f + 1) * y.FH - 0.2;
      if (f > 1) rail(lo - 0.1, lo + 0.1, M.oak, 0.008);
      const mine = hs.filter((h) => h.y1 > lo + 0.1 && h.y0 < hi).sort((p, q) => p.a0 - q.a0), posts = [-L + 0.06, L - 0.06];
      for (const h of mine) posts.push(h.a0 - 0.08, h.a1 + 0.08);
      posts.sort((p, q) => p - q);
      const y0 = lo + B;
      for (const p of posts) face(p - 0.08, p + 0.08, y0, hi, M.oakB);
      for (const h of mine) { if (h.y0 > y0 + 0.1) face(h.a0, h.a1, h.y0 - 0.13, h.y0, M.oak); if (h.y1 < hi - 0.05) face(h.a0, h.a1, h.y1, h.y1 + 0.13, M.oak); if (h.y0 > y0 + 0.4) face((h.a0 + h.a1) / 2 - 0.05, (h.a0 + h.a1) / 2 + 0.05, y0, h.y0 - 0.13, M.oakB); }
      for (let i = 0; i + 1 < posts.length; i++) {
        const a = posts[i]! + 0.08, b = posts[i + 1]! - 0.08, ym = y0 + (hi - y0) * 0.45;
        if (b - a < 0.35 || mine.some((h) => (h.a0 + h.a1) / 2 > a && (h.a0 + h.a1) / 2 < b)) continue;
        face(a, b, ym - 0.06, ym + 0.06, M.oakC);
        const up = i % 2 === 0, w = Math.min(b - a, 1.1);
        const n0 = jet + D * 0.8, P = (a0: number, q0: number, a1: number, q1: number) => brace2(m, s, a0, q0, a1, q1, jet, n0, M.oakC);
        if (w > 0.8 && r() < 0.5) { P(a + 0.05, y0, b - 0.05, ym - 0.06); P(b - 0.05, y0, a + 0.05, ym - 0.06); }
        else if (up) P(a + 0.05, y0, a + w - 0.05, ym - 0.06); else P(b - 0.05, y0, b - w + 0.05, ym - 0.06);
      }
    }
    if (s[1] === "x") { // the gable: a king post, a collar and two struts up to the slopes
      const h = m.hz * pitch;
      m.wb(s, -0.08, 0.08, Yw, Yw + h - 0.12, -D, 0, M.oakB); const c = h * 0.45, w = m.hz * 0.55 - 0.1;
      m.wb(s, -w, w, Yw + c, Yw + c + 0.14, -D - 0.008, 0, M.oak);
      for (const e of [-1, 1]) { brace(m, s, e * 0.1, Yw + 0.02, e * (m.hz * 0.6), Yw + h * 0.36, 0.13, D * 0.85, M.oakC); brace(m, s, e * m.hz, Yw + 0.02, 0, Yw + h - 0.02, 0.2, D * 0.95, M.oakB); }
    }
  }
  // tie beams under the open roof, and two along it for the lamp
  const ix = m.hx - PI, iz = m.hz - PI;
  for (let x = -ix + 0.9; x < ix - 0.4; x += 1.8) m.t.box(x - 0.08, Yw - 0.02, -iz, x + 0.08, Yw + 0.16, iz, M.oak);
  for (const z of [0.2, 0.4]) m.t.box(-ix, Yw + 0.28, z - 0.05, ix, Yw + 0.38, z + 0.05, M.oakC);
}
/** a brace on a jettied face: from n = `at` out to `to` */
function brace2(m: Mason, s: Side, a0: number, y0: number, a1: number, y1: number, at: number, to: number, c: RGB) {
  const p = m.P(s, a0, y0, -(at + to) / 2), q = m.P(s, a1, y1, -(at + to) / 2), L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  const u: V3 = [(q[0] - p[0]) / L, (q[1] - p[1]) / L, (q[2] - p[2]) / L], { n } = m.dirs(s), v: V3 = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
  m.t.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], u, v, n, [L / 2, 0.065, (to - at) / 2], c);
}

// ───────────────────────── what a timber house carries: porch, brackets, gables, dormers ─────────────────────────

/** a square timber from (y0, z0) to (y1, z1), standing in the plane across x */
function strut(t: Tris, x: number, y0: number, z0: number, y1: number, z1: number, w: number, c: RGB) {
  const L = Math.hypot(y1 - y0, z1 - z0), u: V3 = [0, (y1 - y0) / L, (z1 - z0) / L], v: V3 = [0, u[2], -u[1]];
  t.obox([x, (y0 + y1) / 2, (z0 + z1) / 2], u, v, [1, 0, 0], [L / 2, w / 2, w / 2], c);
}
/** a little roof over the front door, on two arms braced off posts in the wall */
function porch(m: Mason, holes: Record<Side, Hole[]>, cover: readonly RGB[]) {
  const d = holes["+z"].find((h) => h.y0 < 0.3);
  if (!d) return;
  const { t, hz } = m, a0 = d.a0 - 0.17, a1 = d.a1 + 0.17;
  for (const a of [a0, a1]) {
    m.wb("+z", a - 0.06, a + 0.06, 1.72, 2.7, -0.06, 0.01, M.oakB); // the post
    m.wb("+z", a - 0.05, a + 0.05, 2.36, 2.452, -0.82, 0, M.oak); // the arm
    strut(t, a, 1.82, hz + 0.04, 2.38, hz + 0.6, 0.085, M.oakC); // its brace
    strut(t, a, 2.71, hz + 0.02, 2.485, hz + 0.84, 0.07, M.oakC); // the rafter, from the wall down to the arm's end
  }
  m.wb("+z", a0 - 0.14, a1 + 0.14, 2.64, 2.74, -0.07, 0.01, M.oak); // the board the little roof hangs on
  // three rows of the house's own covering, each lapping the one below
  const L = Math.hypot(0.23, 0.82), u: V3 = [0, -0.23 / L, 0.82 / L], v: V3 = [0, 0.82 / L, 0.23 / L];
  for (let k = 0; k < 3; k++) {
    const q = 0.14 + k * 0.29, lift = 0.062 + k * 0.006;
    t.obox([(a0 + a1) / 2, 2.71 + u[1] * q + v[1] * lift, hz + 0.02 + u[2] * q + v[2] * lift], u, v, [1, 0, 0], [0.165, 0.03, (a1 - a0) / 2 + 0.14 - k * 0.004], cover[k % cover.length]!);
  }
}
/** curved braces holding up the ends of the joists the upper storey stands out on, where no door or window is */
function brackets(m: Mason, holes: Record<Side, Hole[]>, from: number) {
  const L = m.hx;
  for (const s of ["+z", "-z"] as const) {
    const sg = s === "+z" ? 1 : -1, low = holes[s].filter((h) => h.y0 < from);
    let last = -99;
    for (let a = -L + 0.12; a < L; a += 0.62) { // (the joists' own places: frame())
      if (a - last < 1.1 && a + 0.62 < L) continue;
      if (low.some((h) => a > h.a0 - 0.26 && a < h.a1 + 0.26)) continue;
      last = a;
      m.wb(s, a - 0.055, a + 0.055, from - 0.9, from - 0.16, -0.05, 0.01, M.oakB);
      strut(m.t, a, from - 0.8, sg * (m.hz + 0.03), from - 0.46, sg * (m.hz + 0.1), 0.09, M.oakC);
      strut(m.t, a, from - 0.49, sg * (m.hz + 0.09), from - 0.19, sg * (m.hz + JET + 0.02), 0.09, M.oakC);
    }
  }
}
/** the gables' barge boards run on past the ridge and cross, as on a Norse hall */
function horns(R: Roof, ovg: number) {
  for (const sg of [-1, 1]) for (const e of [-1, 1]) {
    const a = e * (R.ha + ovg) + sg * 0.024;
    slope(R, sg, a - 0.03, a + 0.03, -0.4, 0.04, 0.04, 0.15, M.oakB);
    slope(R, sg, a - 0.04, a + 0.04, -0.46, -0.36, 0.02, 0.17, M.oak); // its carved end
  }
}
/** a window standing out of the front of the roof, under its own small gable */
function dormer(R: Roof, x: number, daub: RGB, cover: readonly RGB[]) {
  const { t, hs, Yw, p } = R, lift = 0.2 * Math.hypot(1, p), W = 0.54, rise = 0.44;
  const on = (z: number) => Yw + (hs - z) * p + lift; // the roof's face, on the front slope
  const zf = hs * 0.66, yb = on(zf), ye = yb + 0.82, yr = ye + rise;
  t.box(x - W, yb - 0.18, zf - 0.08, x + W, ye, zf, daub);
  for (const e of [-1, 1]) t.box(x + e * W - 0.05, yb - 0.18, zf - 0.06, x + e * W + 0.05, ye, zf + 0.025, M.oakB);
  t.box(x - 0.33, yb + 0.14, zf - 0.01, x + 0.33, ye - 0.1, zf + 0.012, GLASS);
  t.box(x - 0.39, yb + 0.07, zf - 0.02, x + 0.39, yb + 0.14, zf + 0.08, M.oak); // sill
  t.box(x - 0.39, ye - 0.1, zf - 0.02, x + 0.39, ye - 0.03, zf + 0.045, M.oak);
  t.box(x - 0.018, yb + 0.14, zf - 0.005, x + 0.018, ye - 0.1, zf + 0.022, M.oak);
  for (let y = ye; y < yr - 0.02; y += 0.08) { const w = W * (1 - (y + 0.04 - ye) / rise); if (w > 0.03) t.box(x - w, y, zf - 0.07, x + w, Math.min(yr, y + 0.081), zf - 0.004, daub); }
  // cheeks: upright boards, back to where the roof comes up to the eaves
  for (let z = zf - 0.08; on(z) < ye - 0.02; z -= 0.1) for (const e of [-1, 1]) t.box(x + e * W - 0.035, on(z) - 0.16, z - 0.1, x + e * W + 0.035, ye, z, daub);
  // its roof: strips from the ridge to each eave, every one run back until it meets the big roof
  const k = rise / W, n = Math.hypot(1, k), S = (W + 0.15) * n, N = 5;
  for (const e of [-1, 1]) {
    const u: V3 = [e / n, -k / n, 0], v: V3 = [(e * k) / n, 1 / n, 0];
    for (let i = 0; i < N; i++) {
      const q = ((i + 0.5) * S) / N, y = yr + u[1] * q, back = hs - (y - lift - Yw) / p - 0.08, front = zf + 0.14 - (i % 2) * 0.012;
      t.obox([x + u[0] * q + v[0] * 0.035, y + v[1] * 0.035, (back + front) / 2], u, v, [0, 0, 1], [S / N / 2 + 0.006, 0.035 + (i % 2) * 0.004, (front - back) / 2], cover[i % cover.length]!);
    }
  }
  const back = hs - (yr - lift - Yw) / p - 0.1;
  t.box(x - 0.055, yr + 0.02, back, x + 0.055, yr + 0.11, zf + 0.16, M.oakB); // ridge
}

export type TownHouse = { seed: number; hx: number; hz: number; floors: 1 | 2 | 3; roof: "thatch" | "shingle" | "slate" | "turf"; daub: RGB; chimney?: boolean; door?: number; sign?: RGB };
/** how a house is dressed: oak frame and daub over a stone foot, under a steep roof (`sign`: a painted board over the door) */
export function timbered(roof: TownHouse["roof"], daub: RGB, sign?: RGB): HouseStyle {
  const pitch = roof === "thatch" ? 1.0 : 1.12;
  const lay = roof === "thatch" ? (R: Roof, r: () => number) => thatch(R, r) : roof === "shingle" ? shingle : slate;
  const cover = roof === "thatch" ? [M.thatchB, M.thatchA, M.thatchC] : roof === "slate" ? [M.slateA, M.slateB, M.slateC] : [M.shingleA, M.shingleB, M.shingleC];
  return {
    landing: 0.8, pitch,
    roof: (R, r) => {
      lay(R, r);
      horns(R, roof === "thatch" ? 0.32 : 0.28);
      // the taller, wider houses light their lofts
      if (R.Yw > 4 && R.ha >= 3.2) for (const x of R.ha >= 3.7 ? [-1.6, 1.3] : [-0.2]) dormer(R, x, daub, cover);
    },
    stone: M.stone, stoneTo: (floors, at) => (floors > 1 ? at : 1.0), timber: M.oakB, floorA: M.floorA, floorB: M.floorB, chimney: M.stone,
    skin: (m, holes, y) => {
      frame(m, holes, y, daub, pitch);
      porch(m, holes, cover);
      if (y.floors > 1) brackets(m, holes, y.from);
      if (sign) { // a painted board on an iron arm over the street
        const x = -m.hx + 0.35, z = m.hz + 0.02, t = m.t;
        t.box(x - 0.02, 2.62, z, x + 0.02, 2.66, z + 1.05, M.iron); for (const q of [0.35, 0.85]) t.box(x - 0.008, 2.5, z + q, x + 0.008, 2.62, z + q + 0.016, M.iron);
        t.box(x - 0.03, 1.95, z + 0.25, x + 0.03, 2.5, z + 0.97, M.oak); t.box(x - 0.038, 2.0, z + 0.3, x + 0.038, 2.45, z + 0.92, sign);
        t.cylinder("x", x, 2.23, z + 0.61, 0.13, 0.09, 8, M.gold);
      }
    },
  };
}
/** a timber-framed house: rooms, stairs, doors and lamps inside */
export function townHouse(o: TownHouse): Part[] {
  return medHouse({ seed: o.seed, hx: o.hx, hz: o.hz, floors: o.floors, roof: "gable", plaster: o.daub, shutter: M.oak, chimney: o.chimney, door: o.door, style: timbered(o.roof, o.daub, o.sign) });
}

/** the watchtower: 11 m of rough stone with a room at its foot, arrow slits, battlements and a banner (`bare`, here and
 * below: without its loose things, which lie there to be used instead: shown.ts) */
export function watchtower(bare = false): Part[] {
  const r = rng(811), t = new Tris(2, true), h = 2.755, m = new Mason(t, h, h, r), Yw = 10, ii = h - PI, sides = ["+z", "-z", "+x", "-x"] as const;
  const holes: Record<Side, Hole[]> = { "+z": [{ a0: -0.55, a1: 0.55, y0: 0.2, y1: 2.4 }], "-z": [], "+x": [], "-x": [] };
  for (const s of sides) { for (const y of s === "+z" ? [4.2, 7] : [1.6, 4.6, 7.2]) holes[s].push({ a0: -0.13, a1: 0.13, y0: y, y1: y + 1.1 }); }
  for (const s of sides) {
    m.wall(s, -0.8, Yw, holes[s], M.stone);
    rubble(m, s, 0.1, Yw - 0.4, holes[s], 0.9);
    for (const q of holes[s]) opening(m, s, q, q.a1 > 0.5 ? "door" : "slit", M.oak, r, { timber: q.a1 > 0.5 ? M.oakB : undefined });
    m.panel(s, -h - 0.12, h + 0.12, -0.8, 0.5, -0.12, 0, M.stoneB, holes[s].filter((q) => q.y0 < 0.6)); // the battered foot
    for (let q = 0.5, k = 0; q < Yw - 0.6; q += 0.42, k++) for (const e of [-1, 1]) { const w = k % 2 ? 0.62 : 0.38; m.wb(s, e > 0 ? h - w : -h - 0.045, e > 0 ? h + 0.045 : -h + w, q, q + 0.38, -0.045, 0, k % 2 ? M.stoneC : M.stoneA); }
    // the wall walk stands out on corbels, with merlons round it
    for (let a = -h - 0.1; a < h + 0.05; a += 0.55) m.wb(s, a, a + 0.24, Yw - 0.45, Yw, -0.34, 0, M.stoneB);
    m.wb(s, -h - 0.36, h + 0.36, Yw, Yw + 0.95, -0.36, 0.02, M.stone);
    for (let a = -h - 0.36, k = 0; a < h + 0.3; a += 0.78, k++) if (k % 2 === 0) { m.wb(s, a, Math.min(h + 0.36, a + 0.8), Yw + 0.95, Yw + 1.7, -0.36, 0.02, k % 4 ? M.stoneA : M.stone); m.wb(s, a - 0.03, Math.min(h + 0.39, a + 0.83), Yw + 1.7, Yw + 1.78, -0.39, 0.05, M.stoneC); }
  }
  t.box(-ii, -0.3, -ii, ii, 0.2, ii, M.stoneB);
  for (const y of [3.4]) { for (let x = -ii + 0.3; x < ii; x += 0.7) t.box(x - 0.08, y, -h + 0.2, x + 0.08, y + 0.18, h - 0.2, M.oak); t.box(-ii, y + 0.18, -ii, ii, y + 0.24, ii, M.plank); }
  t.box(-h + 0.02, Yw - 0.2, -h + 0.02, h - 0.02, Yw + 0.02, h - 0.02, M.stoneB);
  // a weapon rack and a chest in the guard's room
  t.box(-ii - 0.01, 0.9, -1.4, -ii + 0.13, 1.0, 0.2, M.oak);
  t.box(1.0, 0.2, -ii + 0.05, 1.9, 0.68, -ii + 0.6, M.oakC);
  // the banner
  t.cylinder("y", 0, Yw + 2.6, 0, 0.05, 5.2, 6, M.oak); t.ellipsoid(0, Yw + 5.25, 0, 0.09, 0.09, 0.09, 0, 6, () => M.gold);
  m.lamp(0, 2.4, 0, 3.4, [-ii, 0, -ii, ii, 3.4, ii], 2.6);
  m.lantern("+z", 0.98, 2.2);
  return [...built(t, m.fit), ...(bare ? [] : looseParts(inTower(ii, Yw)))];
}

/** the market hall: a shingled roof on eight oak posts, open all round, with a stone floor one step up */
export function marketHall(bare = false): Part[] {
  const r = rng(77), t = new Tris(2, true), hx = 4.2, hz = 2.7, Yw = 2.9;
  t.box(-hx - 0.4, -0.5, -hz - 0.4, hx + 0.4, 0.16, hz + 0.4, M.stone);
  for (let x = -hx - 0.4; x < hx + 0.3; x += 0.6) for (let z = -hz - 0.4; z < hz + 0.3; z += 0.6) t.box(x + 0.01, 0.16, z + 0.01, Math.min(hx + 0.4, x + 0.59), 0.19 + r() * 0.012, Math.min(hz + 0.4, z + 0.59), pick(r, [M.stoneA, M.stoneB, M.stoneC, M.stone]));
  for (const z of [-hz, hz]) for (let k = 0; k < 4; k++) {
    const x = -hx + (k * 2 * hx) / 3;
    t.box(x - 0.2, 0.16, z - 0.2, x + 0.2, 0.5, z + 0.2, M.stoneC); t.box(x - 0.12, 0.5, z - 0.12, x + 0.12, Yw, z + 0.12, M.oak);
    for (const e of [-1, 1]) if (Math.abs(x + e * 0.6) < hx) t.obox([x + e * 0.36, Yw - 0.38, z], [e * Math.SQRT1_2, Math.SQRT1_2, 0], [-e * Math.SQRT1_2, Math.SQRT1_2, 0], [0, 0, 1], [0.46, 0.06, 0.06], M.oakC);
    t.obox([x, Yw - 0.38, z - Math.sign(z) * 0.36], [0, Math.SQRT1_2, -Math.sign(z) * Math.SQRT1_2], [0, Math.SQRT1_2, Math.sign(z) * Math.SQRT1_2], [1, 0, 0], [0.46, 0.06, 0.06], M.oakC);
  }
  for (const z of [-hz, hz]) t.box(-hx - 0.3, Yw, z - 0.13, hx + 0.3, Yw + 0.24, z + 0.13, M.oakB);
  for (let k = 0; k < 4; k++) { const x = -hx + (k * 2 * hx) / 3; t.box(x - 0.1, Yw + 0.24, -hz - 0.2, x + 0.1, Yw + 0.42, hz + 0.2, M.oak); t.box(x - 0.08, Yw + 0.42, -0.08, x + 0.08, Yw + 0.3 + hz * 0.95, 0.08, M.oak); }
  shingle({ t, ridge: "x", ha: hx, hs: hz + 0.1, Yw: Yw + 0.3, p: 0.95 }, r);
  // tables of goods
  for (const x of [-2.6, 0.2]) goods(t, x, 0.19, -1.2, x < 0 ? "bread" : "apple");
  t.box(-hx / 3 - 0.05, Yw + 0.24, -0.08, hx / 3 + 0.05, Yw + 0.38, 0.08, M.oakB); // the lamp's beam, between the two middle ties
  t.box(-0.06, Yw - 0.42, -0.06, 0.06, Yw + 0.3, 0.06, M.iron); t.box(-0.13, Yw - 0.75, -0.13, 0.13, Yw - 0.42, 0.13, LAMP_NIGHT);
  return [...built(t, { lights: [{ p: [0, Yw - 0.6, 0], box: [-hx - 4, -1.5, -hz - 4, hx + 4, Yw + 0.3, hz + 4], k: 3.4, night: true, glass: 0.14 }] }), ...(bare ? [] : looseParts(inHall()))];
}
/** a table for goods, with two shallow boxes on it (what lies there: loose.ts `goodsOn`) */
function goods(t: Tris, x: number, y: number, z: number, what: Goods, w = 1.9) {
  t.box(x, y + 0.78, z - 0.42, x + w, y + 0.84, z + 0.42, M.plank);
  for (const [a, b] of [[0.08, -0.34], [w - 0.16, -0.34], [0.08, 0.26], [w - 0.16, 0.26]] as const) t.box(x + a, y, z + b, x + a + 0.08, y + 0.78, z + b + 0.08, M.oak);
  if (what === "cloth") return;
  for (let i = 0; i < 2; i++) {
    const x0 = x + 0.08 + i * (w / 2), x1 = x0 + w / 2 - 0.16;
    t.box(x0, y + 0.84, z - 0.34, x1, y + 0.88, z + 0.34, M.plankB); for (const q of [-0.36, 0.33]) t.box(x0, y + 0.84, z + q, x1, y + 1.0, z + q + 0.03, M.plankB); for (const q of [x0 - 0.01, x1 - 0.02]) t.box(q, y + 0.84, z - 0.36, q + 0.03, y + 1.0, z + 0.36, M.plankB);
  }
}
/** a market stall under a striped awning */
export function stall(_seed: number, what: Goods, stripe: RGB, bare = false): Part[] {
  const t = new Tris(2, true);
  goods(t, -1, 0, 0.2, what, 2);
  for (const x of [-1.12, 1.04]) { t.box(x, 0, 0.62, x + 0.08, 2.05, 0.7, M.oak); t.box(x, 0, -0.8, x + 0.08, 2.5, -0.72, M.oak); }
  for (let k = 0; k < 8; k++) { // the awning, sloping to the front, with a valance
    const x = -1.2 + k * 0.3, c = k % 2 ? M.cloth : stripe;
    t.quad([x, 2.52, -0.85], [x + 0.3, 2.52, -0.85], [x + 0.3, 2.0, 0.85], [x, 2.0, 0.85], c); t.quad([x, 2.0, 0.85], [x + 0.3, 2.0, 0.85], [x + 0.3, 1.82 + (k % 2) * 0.03, 0.87], [x, 1.82 + (k % 2) * 0.03, 0.87], c);
  }
  return [{ tris: t.a, solid: false }, ...(bare ? [] : looseParts(onStall(what)))];
}
/** a wagon wheel in the plane across `x` */
function wheel(t: Tris, x: number, y: number, z: number, R: number) {
  const n = 12;
  for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); t.obox([x, y + s * R * 0.94, z + c * R * 0.94], [0, c, -s], [0, s, c], [1, 0, 0], [(Math.PI * R) / n + 0.006, R * 0.07, 0.045], k % 2 ? M.oak : M.oakC); }
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); t.obox([x, y + s * R * 0.5, z + c * R * 0.5], [0, s, c], [0, c, -s], [1, 0, 0], [R * 0.42, 0.025, 0.022], M.plankB); }
  t.cylinder("x", x, y, z, R * 0.17, 0.2, 8, M.oakB, M.iron);
}
/** a four-wheeled farm wagon with raked sides (heading +z); `load`: hay heaped on it, else a canvas tilt over hoops */
export function wagon(load: "hay" | "tilt"): Part[] {
  const r = rng(91), t = new Tris(2, true);
  for (const z of [-1.15, 1.15]) { const R = z < 0 ? 0.56 : 0.48; t.cylinder("x", 0, R, z, 0.05, 1.7, 6, M.oakB); for (const x of [-0.86, 0.86]) wheel(t, x, R, z, R); }
  t.box(-0.06, 0.55, -1.5, 0.06, 0.68, 1.5, M.oakB);
  for (let x = -0.68, k = 0; x < 0.65; x += 0.17, k++) t.box(x, 0.72, -1.75, x + 0.16, 0.77, 1.75, k % 2 ? M.plank : M.plankB);
  for (const e of [-1, 1]) { for (const q of [0, 0.27]) t.obox([e * (0.76 + q * 0.3), 0.92 + q, 0], [0, 0, 1], [e * 0.29, 0.957, 0], [0.957, -e * 0.29, 0], [1.76, 0.1, 0.02], q ? M.plank : M.plankB); for (const z of [-1.5, -0.5, 0.5, 1.5]) t.obox([e * 0.82, 1.0, z], [0, 0, 1], [e * 0.29, 0.957, 0], [0.957, -e * 0.29, 0], [0.04, 0.36, 0.035], M.oak); }
  for (const z of [-1.75, 1.73]) t.box(-0.72, 0.77, z, 0.72, 1.2, z + 0.03, M.plankB);
  t.obox([0, 0.5, 2.6], [0, -0.1, 0.995], [0, 0.995, 0.1], [1, 0, 0], [1.0, 0.04, 0.05], M.oakC); t.box(-0.5, 0.36, 3.4, 0.5, 0.44, 3.48, M.oakC); // the pole and its yoke
  if (load === "hay") for (let k = 0; k < 12; k++) t.ellipsoid((r() - 0.5) * 0.9, 1.15 + r() * 0.45, -1.4 + (k / 11) * 2.8, 0.5 + r() * 0.15, 0.32, 0.45, r() * 3, 8, () => pick(r, [M.hay, M.thatchA, M.hay]));
  else {
    const n = 8, P = (k: number, z: number): V3 => { const a = Math.PI * (k / n); return [Math.cos(a) * 0.92, 1.35 + Math.sin(a) * 0.95, z]; };
    for (let j = 0; j < 6; j++) for (let k = 0; k < n; k++) { const z0 = -1.7 + j * 0.567, z1 = z0 + 0.567; t.quad(P(k, z0), P(k + 1, z0), P(k + 1, z1), P(k, z1), (j + k) % 5 ? M.cloth : M.cream); }
    for (let j = 0; j < 4; j++) t.box(-0.5 + (j % 2) * 0.55, 0.78, -1.3 + j * 0.6, -0.05 + (j % 2) * 0.55, 1.2, -0.8 + j * 0.6, M.sack);
  }
  return [{ tris: t.a, solid: false }];
}
// ── the ones you drive (game/wagon.ts): bodies without their wheels, which are drawn turning ──
/** a wheel by itself, turning about x */
export function loneWheel(R: number): number[] { const t = new Tris(2, true); wheel(t, 0, 0, 0, R); return t.a; }
/** the seat board on its two irons, with a footboard ahead of it: the board's top at `y`, its middle at `z` */
function driversSeat(t: Tris, y: number, z: number, w: number, floor: number) {
  t.box(-w, y - 0.06, z - 0.2, w, y, z + 0.2, M.plank); t.box(-w, y, z - 0.23, w, y + 0.26, z - 0.18, M.plankB);
  for (const x of [-w + 0.08, w - 0.12]) t.box(x, floor, z - 0.12, x + 0.04, y - 0.06, z + 0.12, M.iron);
}
/** a farm cart on one axle (the origin, on the ground under it), its shafts running forward either side of the horse */
export function farmCart(): number[] {
  const t = new Tris(2, true);
  t.cylinder("x", 0, 0.6, 0, 0.05, 1.62, 6, M.oakB); t.box(-0.5, 0.64, -0.9, -0.42, 0.74, 0.95, M.oakB); t.box(0.42, 0.64, -0.9, 0.5, 0.74, 0.95, M.oakB);
  for (let x = -0.64, k = 0; x < 0.6; x += 0.16, k++) t.box(x, 0.74, -1.0, x + 0.155, 0.79, 1.0, k % 2 ? M.plank : M.plankB);
  for (const e of [-1, 1]) {
    for (const q of [0, 0.22]) t.box(e * 0.66 - 0.02, 0.8 + q, -1.0, e * 0.66 + 0.02, 1.0 + q, 1.0, q ? M.green : M.plankB);
    for (const z of [-0.94, -0.3, 0.34, 0.94]) t.box(e * 0.7 - 0.03, 0.72, z - 0.03, e * 0.7 + 0.03, 1.26, z + 0.03, M.oak);
    // the shaft: up from under the bed to the horse's shoulder
    t.obox([e * 0.46, 0.83, 1.55], [0, 0.17, 0.985], [e, 0, 0], [0, 0.985, -0.17], [0.72, 0.035, 0.035], M.oakC);
    t.obox([e * 0.45, 0.965, 2.75], [0, 0.015, 1], [e, 0, 0], [0, 1, -0.015], [0.55, 0.033, 0.033], M.oakC);
    t.box(e * 0.45 - 0.045, 0.93, 3.24, e * 0.45 + 0.045, 1.01, 3.32, M.iron);
  }
  t.box(-0.64, 0.8, -1.02, 0.64, 1.2, -0.98, M.green); t.box(-0.64, 0.8, 0.98, 0.64, 1.02, 1.02, M.plankB);
  driversSeat(t, 1.24, 0.72, 0.62, 0.79);
  t.obox([0, 0.86, 1.16], [1, 0, 0], [0, 0.45, 0.893], [0, 0.893, -0.45], [0.5, 0.17, 0.02], M.plank);
  return t.a;
}
/** a four-wheeled wagon's bed and raked sides (the origin on the ground under the back axle, the front one 2.3 m ahead) */
export function farmWagon(): number[] {
  const t = new Tris(2, true), z0 = -0.75, z1 = 3.0;
  t.cylinder("x", 0, 0.58, 0, 0.055, 1.7, 6, M.oakB); t.box(-0.07, 0.6, -0.5, 0.07, 0.74, 2.5, M.oakB); for (const z of [0, 2.3]) t.box(-0.6, 0.7, z - 0.07, 0.6, 0.84, z + 0.07, M.oak);
  for (let x = -0.7, k = 0; x < 0.66; x += 0.175, k++) t.box(x, 0.84, z0, x + 0.17, 0.89, z1, k % 2 ? M.plank : M.plankB);
  const L = (z1 - z0) / 2, m = (z0 + z1) / 2;
  for (const e of [-1, 1]) {
    for (const q of [0, 0.26]) t.obox([e * (0.77 + q * 0.3), 1.03 + q, m], [0, 0, 1], [e * 0.29, 0.957, 0], [0.957, -e * 0.29, 0], [L, 0.115, 0.02], q ? M.red : M.plankB);
    for (let k = 0; k < 5; k++) t.obox([e * 0.86, 1.13, z0 + 0.1 + k * 0.885], [0, 0, 1], [e * 0.29, 0.957, 0], [0.957, -e * 0.29, 0], [0.04, 0.34, 0.03], M.oak);
  }
  t.box(-0.72, 0.89, z0 - 0.02, 0.72, 1.38, z0 + 0.02, M.red); t.box(-0.72, 0.89, z1 - 0.02, 0.72, 1.2, z1 + 0.02, M.plankB);
  driversSeat(t, 1.52, 2.6, 0.72, 0.89);
  t.obox([0, 0.98, 3.2], [1, 0, 0], [0, 0.45, 0.893], [0, 0.893, -0.45], [0.55, 0.2, 0.02], M.plank);
  return t.a;
}
/** the front axle, its turning plate and the pole between a pair of horses: it turns about the origin (the king pin) */
export function wagonPole(): number[] {
  const t = new Tris(2, true);
  t.cylinder("x", 0, 0.5, 0, 0.05, 1.66, 6, M.oakB); t.cylinder("y", 0, 0.62, 0, 0.32, 0.08, 10, M.iron); t.box(-0.09, 0.5, -0.09, 0.09, 0.6, 0.3, M.oak);
  t.obox([0, 0.68, 1.75], [0, 0.11, 0.994], [1, 0, 0], [0, 0.994, -0.11], [1.6, 0.045, 0.045], M.oakC);
  t.box(-0.62, 0.55, 0.78, 0.62, 0.63, 0.86, M.oakC); t.box(-0.5, 0.86, 3.22, 0.5, 0.94, 3.3, M.oakC); // the bar the traces hook to, and the yoke
  return t.a;
}
/** a hitching rail with a water trough beside it: where horses and carts stand */
export function hitchingRail(): Part[] {
  const t = new Tris(2, true);
  for (const x of [-1.5, 0, 1.5]) t.box(x - 0.07, -0.3, -0.07, x + 0.07, 1.05, 0.07, M.oak);
  t.box(-1.7, 0.86, -0.05, 1.7, 0.96, 0.05, M.oakC); for (const x of [-1.0, 0.8]) t.cylinder("x", x, 0.91, 0, 0.085, 0.09, 8, M.rope);
  for (const z of [0.42, 0.88]) t.box(-0.8, 0, z, 0.8, 0.5, z + 0.06, M.plankB); for (const x of [-0.86, 0.8]) t.box(x, 0, 0.4, x + 0.06, 0.54, 0.96, M.plank);
  t.box(-0.8, 0.02, 0.48, 0.8, 0.4, 0.88, M.slateC);
  return [{ tris: t.a, solid: true }];
}
/** a two-wheeled handcart resting on its handles, with sacks in it */
export function handcart(sacks = true): Part[] {
  const t = new Tris(2, true);
  t.cylinder("x", 0, 0.5, 0, 0.04, 1.3, 6, M.oakB); for (const x of [-0.62, 0.62]) wheel(t, x, 0.5, 0, 0.5);
  t.box(-0.5, 0.58, -0.85, 0.5, 0.64, 0.75, M.plank); for (const x of [-0.5, 0.46]) t.box(x, 0.64, -0.85, x + 0.04, 0.95, 0.75, M.plankB); t.box(-0.5, 0.64, -0.85, 0.5, 0.95, -0.81, M.plankB);
  for (const x of [-0.42, 0.42]) t.obox([x, 0.48, 1.2], [0, -0.28, 0.96], [0, 0.96, 0.28], [1, 0, 0], [0.62, 0.03, 0.03], M.oakC);
  if (sacks) for (const [x, z] of [[-0.2, -0.5], [0.2, -0.1], [-0.15, 0.3]] as const) t.ellipsoid(x, 0.8, z, 0.26, 0.2, 0.3, x * 4, 8, () => M.sack);
  return [{ tris: t.a, solid: false }];
}
/** a lantern on an oak post with an arm (lit at dusk): the street lamps */
export function lampPole(): Part[] {
  const t = new Tris(2, true), a = 0.5, h = 2.45;
  t.box(-0.08, -0.4, -0.08, 0.08, 2.9, 0.08, M.oak); t.box(-0.13, -0.3, -0.13, 0.13, 0.25, 0.13, M.stone); t.box(-0.1, 2.72, -0.05, a + 0.12, 2.82, 0.05, M.oakB);
  t.obox([0.24, 2.5, 0], [0.7, 0.714, 0], [-0.714, 0.7, 0], [0, 0, 1], [0.3, 0.035, 0.035], M.oakC);
  t.box(a - 0.01, h + 0.2, -0.01, a + 0.01, 2.72, 0.01, M.iron); t.box(a - 0.13, h + 0.14, -0.13, a + 0.13, h + 0.2, 0.13, M.iron); t.box(a - 0.1, h - 0.14, -0.1, a + 0.1, h + 0.14, 0.1, LAMP_NIGHT); t.box(a - 0.12, h - 0.18, -0.12, a + 0.12, h - 0.14, 0.12, M.iron);
  return [{ tris: t.a, solid: true, fit: { lights: [{ p: [a, h, 0], box: [a - 8, -2, -8, a + 8, h + 3, 8], k: 4.2, night: true }] } }];
}
/** a jetty out over the lake along +z, 2.2 m wide, its deck at y = 0, on piles that reach down to a deep bed */
export function jetty(len: number, deep: number, bare = false): Part[] {
  const t = new Tris(2, true);
  for (let z = 0.4; z < len; z += 2.2) for (const x of [-1.0, 1.0]) t.cylinder("y", x, (0.5 - deep) / 2, z, 0.12, deep + 0.5, 7, M.oakB, M.oakC);
  for (let z = 0.4; z < len; z += 2.2) t.box(-1.15, -0.34, z - 0.09, 1.15, -0.18, z + 0.09, M.oak);
  for (const x of [-0.95, 0, 0.95]) t.box(x - 0.06, -0.18, 0, x + 0.06, -0.05, len, M.oak);
  for (let z = 0, k = 0; z < len - 1e-6; z += 0.24, k++) t.box(-1.1, -0.05, z + 0.01, 1.1, 0, Math.min(len, z + 0.23), k % 3 ? M.plank : M.plankB);
  t.box(0.5, 0, len - 1.4, 0.95, 0.34, len - 0.95, M.plankB); // a box of fish
  return [...built(t), ...(bare ? [] : looseParts(onJetty(len)))];
}
void PO; void ST; void MED;

/** a trader's storehouse: oak boards under thatch, held up off the damp (and the mice) on mushroom-shaped stones, with a pair of barred doors to
 * +z and three stone steps up to them. A merchant's warehouse, in the realm (game/network.ts) */
export const STORE = { hx: 1.75, hz: 1.4 };
export function storehouse(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), { hx, hz } = STORE, F = 0.56, Yw = 2.62, D = 0.72, H = 2.36;
  // the staddle stones, and the frame they carry
  for (const x of [-hx + 0.16, 0, hx - 0.16]) for (const z of [-hz + 0.16, hz - 0.16]) { t.tube([x, -0.4, z], [x, 0.26, z], 0.17, 0.11, 8, M.stoneB); t.tube([x, 0.24, z], [x, 0.36, z], 0.25, 0.15, 10, M.stoneA); }
  for (const z of [-hz + 0.16, hz - 0.16]) t.box(-hx, 0.36, z - 0.09, hx, 0.5, z + 0.09, M.oakB);
  for (const x of [-hx + 0.16, 0, hx - 0.16]) t.box(x - 0.08, 0.38, -hz, x + 0.08, 0.5, hz, M.oak);
  t.box(-hx, 0.5, -hz, hx, F, hz, M.plankB);
  // boards lapping down the walls, between oak posts
  const wall = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number) => { for (let y = y0, k = 0; y < y1 - 0.02; y += 0.2, k++) t.box(x0, y, z0, x1, Math.min(y1, y + 0.215), z1, (k + Math.floor(r() * 2)) % 2 ? M.plank : M.plankB); };
  wall(-hx + 0.05, -hz + 0.05, hx - 0.05, -hz + 0.11, F, Yw); for (const s of [-1, 1]) { wall(s > 0 ? hx - 0.11 : -hx + 0.05, -hz + 0.05, s > 0 ? hx - 0.05 : -hx + 0.11, hz - 0.05, F, Yw); wall(s > 0 ? D : -hx + 0.05, hz - 0.11, s > 0 ? hx - 0.05 : -D, hz - 0.05, F, Yw); }
  wall(-D, hz - 0.11, D, hz - 0.05, H, Yw);
  for (const x of [-hx, hx - 0.14]) for (const z of [-hz, hz - 0.14]) t.box(x, F, z, x + 0.14, Yw, z + 0.14, M.oak);
  for (const x of [-D - 0.12, D]) t.box(x, F, hz - 0.14, x + 0.12, Yw, hz + 0.02, M.oakB); t.box(-D - 0.12, H, hz - 0.14, D + 0.12, H + 0.13, hz + 0.02, M.oakB);
  for (const z of [-hz, hz - 0.16]) t.box(-hx - 0.05, Yw, z, hx + 0.05, Yw + 0.16, z + 0.16, M.oakB);
  // the gables, board by board under the slope
  const n = 11, w = (2 * hz) / n; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = -hz + i * w, top = Yw + 0.1 + (hz - Math.max(Math.abs(a), Math.abs(a + w))) * 1.0; t.box(s > 0 ? hx - 0.1 : -hx + 0.04, Yw, a, s > 0 ? hx - 0.04 : -hx + 0.1, top, a + w - 0.01, i % 2 ? M.plank : M.plankB); }
  thatch({ t, ridge: "x", ha: hx, hs: hz, Yw: Yw + 0.1, p: 1 }, r, 0.42, 0.26);
  // the doors: boards, strap hinges, and a bar across both
  for (let i = 0; i < 8; i++) { const a = -D + (i * 2 * D) / 8; t.box(a + 0.006, F + 0.02, hz - 0.1, a + (2 * D) / 8 - 0.006, H, hz - 0.03, i % 2 ? M.oakC : M.oakB); }
  for (const s of [-1, 1]) for (const y of [F + 0.28, H - 0.34]) t.box(s > 0 ? 0.1 : -D, y, hz - 0.032, s > 0 ? D : -0.1, y + 0.07, hz - 0.012, M.iron);
  t.box(-D + 0.06, 1.36, hz - 0.02, D - 0.06, 1.48, hz + 0.04, M.plank); for (const x of [-0.46, 0.4]) t.box(x, 1.33, hz - 0.03, x + 0.06, 1.51, hz + 0.06, M.iron);
  // the steps, a hand's breadth short of the sill so nothing climbs them
  for (let k = 0; k < 3; k++) t.box(-0.62, -0.3, hz + 0.1 + (2 - k) * 0.27, 0.62, 0.16 * (k + 1), hz + 0.1 + (3 - k) * 0.27, k % 2 ? M.stoneC : M.stoneA);
  // its sign on an iron arm: a corded bale
  t.box(D + 0.42, 2.2, hz - 0.09, D + 0.45, 2.23, hz + 0.62, M.iron); t.box(D + 0.42, 1.72, hz + 0.12, D + 0.45, 2.14, hz + 0.56, M.gold); for (const q of [0.2, 0.46]) t.box(D + 0.428, 2.14, hz + q, D + 0.442, 2.2, hz + q + 0.02, M.iron);
  t.box(D + 0.405, 1.82, hz + 0.21, D + 0.465, 2.04, hz + 0.47, M.oakB); t.box(D + 0.4, 1.82, hz + 0.33, D + 0.47, 2.04, hz + 0.35, M.rope); t.box(D + 0.4, 1.92, hz + 0.21, D + 0.47, 1.94, hz + 0.47, M.rope);
  return built(t);
}
