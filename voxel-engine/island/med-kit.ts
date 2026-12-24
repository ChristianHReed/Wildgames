/**
 * The Mediterranean building kit: stone houses, a church and its bell tower, a fountain and a windmill, each built
 * from real-size real parts the way the farmhouse is (voxel-assets-and-tools skill), never filled in.
 *
 * Walls are rubble stone laid in 25 cm courses of blocks of different lengths and shades, with lime plaster 2 cm
 * thick inside and out (whitewash, ochre, pink, yellow). Here and there the plaster has fallen off and the stones
 * show. Openings have a dressed stone lintel and sill, plastered reveals, a wooden frame with glass, and painted
 * louvred shutters opened flat against the wall; clear glass. Doors hang on hinges and open and close with a tap
 * (fittings.ts): they are not in the building's triangles, the Mason lists them in `fit`, with a lamp in each room
 * and a lantern by each front door. Upper floors are chestnut
 * beams, boards and terracotta floor tiles; a stone stair along the back wall leads up. Roofs are rafters on a ridge
 * beam under boards and rows of barrel tiles (coppi: a channel row, then a cover row of single tiles), or flat
 * terraces behind a parapet with a stone coping.
 *
 * Grid rule: a wall's outer face is at ±(k + 0.255) m (plaster 2 cm, stone 37 cm, plaster 2 cm), so on the 10 cm
 * grid the lines run through the stone and both plaster skins stay more than a third of a cell off them. Place
 * buildings on whole 10 cm and turned by quarter turns so that stays true.
 *
 * Every thing is centred on its origin, stands on y = 0 (the ground), and faces +z (the church faces +x: its
 * facade is a gable end, so turn it).
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { cullCovered } from "../farm/structures";
import { GLASS, lantern, hangingLamp, type Fit } from "../farm/fittings";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

export const MED = {
  white: hex("#f1ede2"), ochre: hex("#dcae6a"), pink: hex("#e3aa95"), yellow: hex("#ecd086"), rose: hex("#d79a72"),
  inner: hex("#ece6d8"), base: hex("#958e81"),
  stoneA: hex("#b8ab94"), stoneB: hex("#a49883"), stoneC: hex("#c7bca6"), stoneD: hex("#968a76"),
  dressed: hex("#d9d0bc"), dressedB: hex("#cbc1ab"),
  tileA: hex("#c4633a"), tileB: hex("#b0522f"), tileC: hex("#d27749"), tileD: hex("#a2492b"), channel: hex("#8d4027"),
  beam: hex("#6a4a30"), plank: hex("#9a7550"), board: hex("#86643f"),
  floorA: hex("#b9623e"), floorB: hex("#aa5838"), screed: hex("#c9c2b3"), slab: hex("#d4ccbb"), slabB: hex("#c6bda9"),
  shBlue: hex("#2f6ea5"), shGreen: hex("#3d7a55"), shTeal: hex("#2a8686"), shBrown: hex("#7a4b2a"),
  door: hex("#5b3b23"), glass: GLASS, amber: hex("#b58a3a"), iron: hex("#2b2a29"), frame: hex("#eee8da"),
  pot: hex("#b5643c"), geranium: hex("#d8333f"), geraniumB: hex("#e8699a"), potLeaf: hex("#44803a"),
  bronze: hex("#8a6a32"), wood: hex("#8b6440"), canvas: hex("#efe6d2"), thatch: hex("#8d7a5a"),
};

/** a building's outside, by the island it stands on: plaster (none given), upright boards, or timbers with plaster between */
export type Skin = "boards" | "frame";
/** what lies on a gable roof's boards */
export type Cover = "tile" | "slate" | "turf" | "thatch" | "lime";
const COVER = {
  slate: [hex("#5d666d"), hex("#6b747a"), hex("#525a62"), hex("#747b7d")], turf: [hex("#6d8f42"), hex("#7c9c4a"), hex("#5f8239"), hex("#8ba552")],
  thatch: [hex("#b99a5e"), hex("#a98a50"), hex("#c4a76c"), hex("#9c7f49")], lime: [hex("#f3efe6"), hex("#ebe6da")], timber: hex("#4a3424"), flower: hex("#f0d24a"),
};

export type Side = "+z" | "-z" | "+x" | "-x";
/** an opening in a wall: along the wall a0..a1, height y0..y1 */
export type Hole = { a0: number; a1: number; y0: number; y1: number };
/** outer plaster, stone, inner plaster: their inner faces, measured in from the outer face */
export const PO = 0.02, ST = 0.39, PI = 0.41;
/** stone course height */
const CH = 0.25;

const darker = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/**
 * Lays walls round a rectangle (outer faces at ±hx, ±hz). `a` runs along a wall (x on the ±z walls, z on the ±x
 * walls); `n` runs in from the outer face.
 */
export class Mason {
  /** the doors and lamps that come with the building (fittings.ts) */
  fit: Required<Fit> = { doors: [], lights: [], seats: [] };
  constructor(readonly t: Tris, readonly hx: number, readonly hz: number, readonly r: () => number) {}
  /** the way along a side (a), and the way in from its outer face (n) */
  dirs(s: Side) {
    const o = this.P(s, 0, 0, 0), a = this.P(s, 1, 0, 0), n = this.P(s, 0, 0, 1);
    return { a: [a[0] - o[0], 0, a[2] - o[2]] as V3, n: [n[0] - o[0], 0, n[2] - o[2]] as V3 };
  }
  /** a lantern on the wall beside an opening, lighting the street in front of it */
  lantern(s: Side, a: number, y: number, k = 3) {
    const p = this.P(s, a, y, 0), { n } = this.dirs(s), out: V3 = [-n[0], 0, -n[2]];
    lantern(this.t, p, out);
    const c = this.P(s, a, y, -0.22), q0 = this.P(s, a - 3, -0.6, -4), q1 = this.P(s, a + 3, y + 1.6, 0.02);
    this.fit.lights.push({ p: c, k, box: [Math.min(q0[0], q1[0]), Math.min(q0[1], q1[1]), Math.min(q0[2], q1[2]), Math.max(q0[0], q1[0]), Math.max(q0[1], q1[1]), Math.max(q0[2], q1[2])] });
  }
  /** a lamp hanging in a room [x0,y0,z0,x1,y1,z1] (inner faces), from a ceiling at `top` */
  lamp(x: number, y: number, z: number, top: number, room: number[], k = 2.8) {
    hangingLamp(this.t, x, y, z, top);
    this.fit.lights.push({ p: [x, y, z], k, box: room });
  }
  /** a point on a side: along a, height y, n in from the outer face */
  P(s: Side, a: number, y: number, n: number): V3 {
    const { hx, hz } = this;
    return s === "+z" ? [a, y, hz - n] : s === "-z" ? [a, y, -hz + n] : s === "+x" ? [hx - n, y, a] : [-hx + n, y, a];
  }
  wb(s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, c: RGB, top?: RGB) {
    if (a1 - a0 < 1e-4 || y1 - y0 < 1e-4 || n1 - n0 < 1e-5) return;
    const { hx, hz, t } = this;
    if (s === "+z") t.box(a0, y0, hz - n1, a1, y1, hz - n0, c, top);
    else if (s === "-z") t.box(a0, y0, -hz + n0, a1, y1, -hz + n1, c, top);
    else if (s === "+x") t.box(hx - n1, y0, a0, hx - n0, y1, a1, c, top);
    else t.box(-hx + n0, y0, a0, -hx + n1, y1, a1, c, top);
  }
  /** one upright strip p..q, built round the openings that cross it */
  private fill(s: Side, p: number, q: number, y0: number, y1: number, n0: number, n1: number, c: RGB, holes: Hole[]) {
    const m = (p + q) / 2, over = holes.filter((h) => h.a0 <= m && h.a1 >= m && h.y1 > y0 && h.y0 < y1).sort((u, v) => u.y0 - v.y0);
    let y = y0;
    for (const h of over) { this.wb(s, p, q, y, Math.max(y, h.y0), n0, n1, c); y = Math.max(y, h.y1); }
    this.wb(s, p, q, y, y1, n0, n1, c);
  }
  /** a flat layer (plaster) with the openings cut out */
  panel(s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, c: RGB, holes: Hole[]) {
    const cuts = [a0, a1, ...holes.flatMap((h) => [h.a0, h.a1])].filter((v) => v >= a0 && v <= a1).sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i + 1]! - cuts[i]! > 1e-4) this.fill(s, cuts[i]!, cuts[i + 1]!, y0, y1, n0, n1, c, holes);
  }
  /** courses of stone blocks of different lengths and shades, staggered, cut round the openings; `lim` narrows a gable */
  courses(s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, holes: Hole[], lim?: (y: number) => number, cols = [MED.stoneA, MED.stoneB, MED.stoneC, MED.stoneD]) {
    const r = this.r;
    for (let y = y0, k = 0; y < y1 - 1e-6; y += CH, k++) {
      const yt = Math.min(y1, y + CH);
      let lo = a0, hi = a1;
      if (lim) { const L = lim(yt); lo = Math.max(lo, -L); hi = Math.min(hi, L); if (hi - lo < 0.05) break; }
      const cuts = [lo, hi];
      for (let a = lo + (k % 2 ? 0.22 : 0.45) + r() * 0.2; a < hi - 0.15; a += 0.35 + r() * 0.4) cuts.push(a);
      for (const h of holes) for (const e of [h.a0, h.a1]) if (e > lo && e < hi) cuts.push(e);
      cuts.sort((p, q) => p - q);
      for (let i = 0; i + 1 < cuts.length; i++) if (cuts[i + 1]! - cuts[i]! > 1e-4) this.fill(s, cuts[i]!, cuts[i + 1]!, y, yt, n0, n1, cols[Math.floor(r() * cols.length)]!, holes);
    }
  }
  /** a side's layers: outer plaster (unless bare stone), stone courses, inner plaster, from y0 to y1 */
  wall(s: Side, y0: number, y1: number, holes: Hole[], plaster: RGB | null, o: { lim?: (y: number) => number; patches?: Hole[]; innerTo?: number } = {}) {
    const z = s[1] === "z", L = z ? this.hx : this.hz;
    const masonry = holes.flatMap((h) => [h, { a0: h.a0 - 0.15, a1: h.a1 + 0.15, y0: h.y1, y1: h.y1 + 0.2 }]); // (the lintel's place)
    this.t.hide = true; // (the stone and the inside of the plaster are seen only once the wall is broken open)
    this.courses(s, z ? -L + PO : -L + ST, z ? L - PO : L - ST, y0, y1, PO, ST, masonry, o.lim);
    this.t.hide = false;
    if (plaster) {
      if (o.lim) this.gablePlaster(s, y0, y1, 0, PO, plaster, masonry, o.lim, -L, L);
      else this.panel(s, -L, L, y0, y1, 0, PO, plaster, [...masonry, ...(o.patches ?? [])]);
    }
    const ia = z ? L - PI : L - PI, iy1 = o.innerTo ?? y1;
    if (o.lim) this.gablePlaster(s, y0, iy1, ST, PI, MED.inner, holes, o.lim, -ia, ia);
    else this.panel(s, -ia, ia, y0, iy1, ST, PI, MED.inner, holes);
  }
  /**
   * A gable's plaster: stepped strips under the slope (the piece list, seen only when broken) and one smooth
   * triangle on top of them, so the face follows the roof.
   */
  private gablePlaster(s: Side, Yw: number, top: number, n0: number, n1: number, c: RGB, holes: Hole[], lim: (y: number) => number, a0: number, a1: number) {
    this.t.hide = true;
    for (let y = Yw; y < top - 1e-6; y += CH) { const L = Math.min(lim(Math.min(top, y + CH)), a1); if (L > 0.02) this.panel(s, Math.max(-L, a0), L, y, Math.min(top, y + CH), n0, n1, c, holes); }
    this.t.hide = false;
    // the face that is seen: the outside of the outer plaster, the inside of the inner plaster
    const n = n0 === 0 ? 0 : n1, L0 = Math.min(lim(Yw), a1);
    this.t.tri(this.P(s, -L0, Yw, n), this.P(s, L0, Yw, n), this.P(s, 0, top, n), c);
  }
}

/** a slope of a gable roof, in roof coordinates: a along the ridge, s across it (0 at the ridge) */
export type Roof = { t: Tris; ridge: "x" | "z"; ha: number; hs: number; Yw: number; p: number };
const roofPt = (R: Roof, a: number, y: number, s: number): V3 => (R.ridge === "x" ? [a, y, s] : [s, y, a]);
/** a board of a slope: side sg (±1), a0..a1 along the ridge, s0..s1 across (from the ridge), d0..d1 up from the rafters' feet */
export function slope(R: Roof, sg: number, a0: number, a1: number, s0: number, s1: number, d0: number, d1: number, c: RGB) {
  const cs = 1 / Math.hypot(1, R.p), sn = R.p * cs, S: V3 = R.ridge === "x" ? [0, 0, sg] : [sg, 0, 0], A: V3 = R.ridge === "x" ? [1, 0, 0] : [0, 0, 1];
  const L: V3 = [S[0] * cs, -sn, S[2] * cs], N: V3 = [S[0] * sn, cs, S[2] * sn];
  const sm = (s0 + s1) / 2, yu = R.Yw + (R.hs - sm) * R.p, dm = (d0 + d1) / 2, am = (a0 + a1) / 2;
  const base = roofPt(R, am, yu, sg * sm);
  R.t.obox([base[0] + N[0] * dm, base[1] + N[1] * dm, base[2] + N[2] * dm], L, N, A, [(s1 - s0) / cs / 2, (d1 - d0) / 2, (a1 - a0) / 2], c);
}

/**
 * A gable roof on walls whose outer faces are ±hs across the ridge and ±ha along it, wall top Yw, pitch p: rafters
 * on a ridge beam and wall plates, boards, then barrel tiles (a channel row, a row of single cover tiles, ...) and a
 * ridge of cover tiles. ov / ovg: overhang at the eaves and the gables.
 */
function gableRoof(R: Roof, r: () => number, ov = 0.35, ovg = 0.25, cover: Cover = "tile") {
  const { t, ha, hs, Yw, p } = R, RD = 0.14, BD = 0.025, cs = 1 / Math.hypot(1, p);
  const top = Yw + hs * p, tiles = [MED.tileA, MED.tileB, MED.tileC, MED.tileD];
  t.hide = true;
  // ridge beam, wall plates
  const rb = roofPt(R, 0, 0, 0); void rb;
  if (R.ridge === "x") t.box(-ha + 0.2, top - 0.26, -0.1, ha - 0.2, top, 0.1, MED.beam); else t.box(-0.1, top - 0.26, -ha + 0.2, 0.1, top, ha - 0.2, MED.beam);
  for (const sg of [-1, 1]) slope(R, sg, -ha + PO, ha - PO, hs - PI, hs, -0.16, 0, MED.beam);
  t.hide = false;
  // rafters (seen from inside and under the eaves)
  const as: number[] = [];
  for (let a = -ha + 0.5; a < ha - 0.3; a += 0.6) as.push(a);
  as.push(-ha - ovg + 0.05, ha + ovg - 0.05);
  for (const sg of [-1, 1]) for (const a of as) slope(R, sg, a - 0.04, a + 0.04, 0, hs + ov, 0, RD, MED.beam);
  // boards
  for (const sg of [-1, 1]) for (let s = 0; s < hs + ov - 1e-6; s += 0.2) slope(R, sg, -ha - ovg, ha + ovg, s, Math.min(hs + ov, s + 0.2), RD, RD + BD, MED.board);
  if (cover !== "tile") { covering(R, r, ov, ovg, cover, RD + BD, top + (RD + BD) / cs); return; }
  // barrel tiles: channels, then cover tiles one by one (each a little thicker or thinner, so every tile's foot shows)
  for (const sg of [-1, 1]) for (let a = -ha - ovg + 0.1, k = 0; a < ha + ovg - 0.09; a += 0.3, k++) {
    slope(R, sg, a - 0.095, a + 0.095, 0.02, hs + ov, RD + BD, RD + BD + 0.03, MED.channel);
    const ac = a + 0.15;
    if (ac > ha + ovg - 0.08) continue;
    // (each tile overlaps the one below it by 1 cm: every other one is 3 mm narrower so their sides never lie in one
    // plane or sit on one bed, and the cover rows stop short of the channels' ends: coplanar faces of two colours flicker)
    for (let s = 0.04, j = 0; s < hs + ov - 0.05; s += 0.42, j++) {
      const w = 0.075 - ((j + k) % 2) * 0.003;
      slope(R, sg, ac - w, ac + w, s, Math.min(hs + ov - 0.015, s + 0.43), RD + BD + 0.01 + ((j + k) % 2) * 0.003, RD + BD + 0.075 + ((j + k) % 2) * 0.012, tiles[Math.floor(r() * 4)]!);
    }
  }
  // ridge tiles
  const yr = top + (RD + BD) / cs + 0.02;
  for (let a = -ha - ovg, j = 0; a < ha + ovg - 1e-6; a += 0.42, j++) {
    const a1 = Math.min(ha + ovg, a + 0.43), c = tiles[Math.floor(r() * 4)]!, e = (j % 2) * 0.004; // (every other one a little smaller: no shared planes)
    if (R.ridge === "x") t.box(a, yr - 0.06 + e, -0.13 + e, a1, yr + 0.08 - e, 0.13 - e, c); else t.box(-0.13 + e, yr - 0.06 + e, a, 0.13 - e, yr + 0.08 - e, a1, c);
  }
}

/**
 * The other islands' roofs, on the same boards from `d` up: slates in staggered courses, living turf held by edge
 * boards, thick thatch in stepped courses under a cut ridge, or whitewashed lime slabs. `yr`: the boards' top at the ridge.
 */
function covering(R: Roof, r: () => number, ov: number, ovg: number, cover: Exclude<Cover, "tile">, d: number, yr: number) {
  const { t, ha, hs } = R, cols = COVER[cover], A = ha + ovg, S = hs + ov, col = () => cols[Math.floor(r() * cols.length)]!;
  const ridge = (a0: number, a1: number, w: number, y0: number, y1: number, c: RGB) => { if (R.ridge === "x") t.box(a0, y0, -w, a1, y1, w, c); else t.box(-w, y0, a0, w, y1, a1, c); };
  const [ds, da, th] = cover === "slate" ? [0.42, 0.55, 0.03] : cover === "turf" ? [0.9, 1.1, 0.17] : cover === "thatch" ? [0.75, 0.9, 0.3] : [1.2, 1.5, 0.05];
  for (const sg of [-1, 1]) for (let s = 0.02, j = 0; s < S - 0.05; s += ds, j++) for (let a = -A - (j % 2 ? da / 2 : 0), k = 0; a < A - 0.02; a += da, k++) {
    const a0 = Math.max(-A, a), a1 = Math.min(A, a + da), s1 = Math.min(S, s + ds + (cover === "slate" ? 0.03 : 0));
    if (a1 - a0 < 0.02) continue;
    // (thatch steps out course by course toward the ridge; every other piece sits a little higher: no shared planes)
    const up = ((j + k) % 2) * 0.006 + (cover === "thatch" ? (r() - 0.5) * 0.03 + Math.max(0, 0.08 - j * 0.03) : cover === "turf" ? (r() - 0.5) * 0.05 : 0);
    slope(R, sg, a0, a1, s, s1, d + (j % 2) * 0.002, d + th + up, col());
    if (cover === "turf" && r() < 0.55) { // a tuft of long grass or a buttercup
      const p = R.Yw + (R.hs - s1 + ds / 2) * R.p + (d + th) * Math.hypot(1, R.p), q = roofPt(R, (a0 + a1) / 2, p, sg * (s1 - ds / 2));
      t.cone(q[0], q[1] - 0.02, q[2], 0.1, 0.24, 5, r() < 0.3 ? COVER.flower : cols[1]!);
    }
  }
  if (cover === "turf") for (const sg of [-1, 1]) slope(R, sg, -A - 0.03, A + 0.03, S - 0.03, S + 0.03, d - 0.05, d + th + 0.05, COVER.timber); // the board that holds the turf
  if (cover === "turf") for (const sg of [-1, 1]) for (const e of [-1, 1]) slope(R, sg, e * A - 0.03, e * A + 0.03, 0, S, d - 0.05, d + th + 0.04, COVER.timber);
  const h = (th + 0.03) * Math.hypot(1, R.p);
  if (cover === "thatch") for (let a = -A, k = 0; a < A - 0.01; a += 0.6, k++) ridge(a, Math.min(A, a + 0.6), 0.34 - (k % 2) * 0.05, yr + h - 0.3, yr + h + 0.05 + (k % 2) * 0.01, cols[3]!);
  else ridge(-A, A, 0.13, yr + h - 0.1, yr + h + 0.03, cover === "slate" ? cols[2]! : cover === "turf" ? cols[0]! : cols[1]!);
}

/** what goes over the plaster on the other islands: upright boards with corner boards, or a timber frame with braces */
function clad(m: Mason, skin: Skin, holes: Record<Side, Hole[]>, o: { Yw: number; floors: number[]; pitch: number | null; col: RGB; trim: RGB }) {
  const { hx, hz, r } = m;
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const L = s[1] === "z" ? hx : hz, H = holes[s], gable = o.pitch !== null && s[1] === "x" ? o.pitch : 0, rise = (a: number) => Math.max(0, (L - Math.abs(a)) * gable);
    if (skin === "boards") {
      for (let a = -L, k = 0; a < L - 0.02; a += 0.24, k++) {
        const a1 = Math.min(L, a + 0.235), c = darker(o.col, 0.92 + r() * 0.12), n = -0.022 - (k % 2) * 0.009;
        m.panel(s, a, a1, 0.45, o.Yw, n, -0.001, c, H);
        const up = Math.min(rise(a), rise(a1)); if (up > 0.05) m.wb(s, a, a1, o.Yw, o.Yw + up, n, -0.001, c);
      }
      for (const a of [-L - 0.04, L - 0.12]) m.wb(s, a, a + 0.16, 0.3, o.Yw, -0.045, -0.002, o.trim);
      continue;
    }
    const D = -0.032, T = COVER.timber;
    const n = Math.max(2, Math.round((2 * L) / 1.5));
    for (let k = 0; k <= n; k++) { const a = Math.max(-L, Math.min(L - 0.16, -L + (k * 2 * L) / n - 0.08)); m.panel(s, a, a + 0.16, 0.45, o.Yw, D, -0.002, T, H); }
    for (const y of [0.45, ...o.floors.map((f) => f - 0.25), o.Yw - 0.16]) m.panel(s, -L, L, y, y + 0.16, D - 0.004, -0.002, T, H);
    if (gable) { m.wb(s, -0.08, 0.08, o.Yw, o.Yw + rise(0.08), D, -0.002, T); for (const a of [-L * 0.5, L * 0.5 - 0.14]) m.wb(s, a, a + 0.14, o.Yw, o.Yw + Math.min(rise(a), rise(a + 0.14)), D, -0.002, T); }
    // a brace across each corner bay that has no opening in it
    const { a: A, n: N } = m.dirs(s), lv = [0.45, ...o.floors, o.Yw];
    for (let f = 0; f + 1 < lv.length; f++) for (const e of [-1, 1]) {
      const a0 = e * (L - 0.16), a1 = e * (L - (2 * L) / n + 0.08), y0 = lv[f]! + 0.1, y1 = lv[f + 1]! - 0.2, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      if (H.some((h) => h.a0 - 0.14 < hi && h.a1 + 0.14 > lo && h.y0 < y1 && h.y1 > y0)) continue;
      const p = m.P(s, (a0 + a1) / 2, (y0 + y1) / 2, -0.014), dx = a1 - a0, dy = y1 - y0, l = Math.hypot(dx, dy), u: V3 = [(A[0] * dx) / l, dy / l, (A[2] * dx) / l], v: V3 = [(-A[0] * dy) / l, dx / l, (-A[2] * dy) / l];
      m.t.obox(p, u, v, N, [l / 2, 0.06, 0.013], T);
    }
  }
}

/** louvred shutters, a frame and glass (a window) or a door standing open, a lintel, a sill and reveals */
export function opening(m: Mason, s: Side, h: Hole, kind: "window" | "door" | "balcony" | "slit" | "belfry", shutter: RGB, r: () => number, o: { pots?: boolean; glass?: RGB; casing?: RGB; door?: RGB; timber?: RGB } = {}) {
  const t = m.t, w = h.a1 - h.a0, stone = o.timber ?? MED.dressed;
  m.wb(s, h.a0 - 0.15, h.a1 + 0.15, h.y1 - 0.003, h.y1 + 0.2, -0.012, ST, stone); // lintel, a little proud of the plaster (and 3 mm below the soffit: no shared plane)
  if (kind === "window" || kind === "slit") m.wb(s, h.a0 - 0.07, h.a1 + 0.07, h.y0 - 0.06, h.y0 + 0.003, -0.05, 0.2, stone); // sill (3 mm over the plaster under it)
  if (kind === "window" || kind === "slit" || kind === "belfry") m.wb(s, h.a0, h.a1, h.y0 - 0.02, h.y0, 0.2, PI, MED.inner);
  // plastered reveals
  m.wb(s, h.a0, h.a0 + 0.02, h.y0, h.y1, PO, ST, MED.inner); m.wb(s, h.a1 - 0.02, h.a1, h.y0, h.y1, PO, ST, MED.inner);
  if (kind === "belfry") return;
  const F = 0.14, G = 0.2, fw = kind === "slit" ? 0.03 : 0.055;
  const frame = o.timber ?? (kind === "slit" ? MED.dressedB : MED.frame);
  m.wb(s, h.a0, h.a0 + fw, h.y0, h.y1, F, G, frame); m.wb(s, h.a1 - fw, h.a1, h.y0, h.y1, F, G, frame);
  m.wb(s, h.a0, h.a1, h.y1 - fw, h.y1, F, G, frame);
  if (kind === "door") {
    // the leaf hangs on hinges at the frame's inner edge and opens into the room (fittings.ts: it opens and shuts)
    const { a, n } = m.dirs(s);
    m.fit.doors.push({ p: m.P(s, h.a0 + fw, h.y0 + 0.01, G + 0.05), a, n, w: w - 2 * fw - 0.01, h: h.y1 - fw - h.y0 - 0.02, rgb: o.door ?? MED.door });
  } else if (kind === "balcony") {
    // the balcony's door, painted like the shutters, on hinges like the front door
    const { a, n } = m.dirs(s);
    m.fit.doors.push({ p: m.P(s, h.a0 + fw, h.y0 + 0.012, G + 0.05), a, n, w: w - 2 * fw - 0.01, h: h.y1 - fw - h.y0 - 0.022, rgb: o.door ?? shutter });
    if (kind === "balcony") {
      const y = h.y0; // a stone slab on two corbels, an iron railing
      m.wb(s, h.a0 - 0.45, h.a1 + 0.45, y - 0.14, y + 0.003, -0.85, 0.02, MED.dressed); // (3 mm over the plaster under the door)
      for (const a of [h.a0 - 0.3, h.a1 + 0.15]) m.wb(s, a, a + 0.15, y - 0.5, y - 0.14, -0.62, -0.01, MED.dressedB);
      const R0 = h.a0 - 0.42, R1 = h.a1 + 0.42;
      m.wb(s, R0, R1, y + 0.92, y + 0.96, -0.83, -0.79, MED.iron); m.wb(s, R0, R1, y + 0.08, y + 0.11, -0.83, -0.79, MED.iron);
      for (const a of [R0, R1 - 0.04]) { m.wb(s, a, a + 0.04, y + 0.92, y + 0.96, -0.83, -0.02, MED.iron); m.wb(s, a, a + 0.04, y + 0.08, y + 0.11, -0.83, -0.02, MED.iron); }
      for (let a = R0; a <= R1 - 0.02; a += 0.12) m.wb(s, a, a + 0.016, y, y + 0.94, -0.82, -0.8, MED.iron);
      for (const a of [R0, R1 - 0.016]) for (let n = -0.7; n < -0.05; n += 0.12) m.wb(s, a, a + 0.016, y, y + 0.94, n, n + 0.016, MED.iron);
      if (o.pots !== false) pot(t, m.P(s, h.a0 - 0.28, y, -0.6), r);
    }
  } else {
    m.wb(s, h.a0 + fw, h.a1 - fw, h.y0, h.y1 - fw, 0.165, 0.175, o.glass ?? MED.glass);
    if (kind === "window") { m.wb(s, (h.a0 + h.a1) / 2 - 0.02, (h.a0 + h.a1) / 2 + 0.02, h.y0, h.y1, F, G, frame); m.wb(s, h.a0, h.a1, h.y0 + (h.y1 - h.y0) * 0.62, h.y0 + (h.y1 - h.y0) * 0.62 + 0.03, F + 0.01, G - 0.01, frame); }
  }
  if (o.casing) { // plain boards round the opening instead of shutters
    const c = o.casing;
    for (const [p, q] of [[h.a0 - 0.13, h.a0 - 0.002], [h.a1 + 0.002, h.a1 + 0.13]] as const) m.wb(s, p, q, h.y0, h.y1, -0.055, -0.002, c);
    m.wb(s, h.a0 - 0.16, h.a1 + 0.16, h.y1 - 0.001, h.y1 + 0.15, -0.062, -0.002, c);
  } else if ((kind === "window" || kind === "balcony") && !o.timber) {
    // shutters opened flat against the wall each side, with louvres
    const lw = w / 2, dk = darker(shutter, 0.78);
    for (const [p, q] of [[h.a0 - lw - 0.02, h.a0 - 0.02], [h.a1 + 0.02, h.a1 + lw + 0.02]] as const) {
      m.wb(s, p, q, h.y0 + 0.02, h.y1 - 0.02, -0.035, -0.005, shutter);
      for (let y = h.y0 + 0.1; y < h.y1 - 0.12; y += 0.13) m.wb(s, p + 0.04, q - 0.04, y, y + 0.035, -0.045, -0.035, dk);
    }
  }
  if (kind === "window" && o.pots) pot(t, m.P(s, (h.a0 + h.a1) / 2 + (r() - 0.5) * 0.2, h.y0, -0.12), r);
}

/** a terracotta pot of geraniums */
function pot(t: Tris, p: V3, r: () => number) {
  t.cylinder("y", p[0], p[1] + 0.09, p[2], 0.09, 0.18, 8, MED.pot);
  const c = r() < 0.6 ? MED.geranium : MED.geraniumB;
  t.ellipsoid(p[0], p[1] + 0.26, p[2], 0.15, 0.1, 0.15, 0, 6, (lat, lon) => (lat < 0.62 && (lon * 7) % 1 < 0.75 ? c : MED.potLeaf));
}

/** terracotta or stone tiles over a rectangle, size `sz`, two shades in a checker */
function tiles(t: Tris, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, sz: number, A: RGB, B: RGB, skip?: (x: number, z: number) => boolean) {
  for (let x = x0, i = 0; x < x1 - 1e-6; x += sz, i++) for (let z = z0, j = 0; z < z1 - 1e-6; z += sz, j++) {
    const xa = Math.min(x1, x + sz), za = Math.min(z1, z + sz);
    if (skip?.((x + xa) / 2, (z + za) / 2)) continue;
    t.box(x, y0, z, xa, y1, za, (i + j) % 2 ? A : B);
  }
}

export type HouseOpt = { seed: number; hx: number; hz: number; floors: number; roof: "gable" | "flat"; plaster: RGB; shutter: RGB;
  balcony?: boolean; chimney?: boolean; door?: number; pots?: boolean; style?: HouseStyle } & Outside;
/**
 * The same house in another country's dress (medieval/kit.ts: timber-framed over a stone ground floor, under a steep
 * thatched or shingled roof): its rooms, stairs, doors and lamps are these, only what covers them changes.
 */
export type HouseStyle = {
  /** the roof's rise over its run, and who lays it */
  pitch: number; roof(R: Roof, r: () => number): void;
  /** bare stone up to here (from the first floor's level: `at`), plaster above */
  stone: RGB; stoneTo(floors: number, at: number): number;
  timber: RGB; floorA: RGB; floorB: RGB; chimney: RGB; tank?: RGB;
  /** what goes on over the walls: the frame, stones that stand out */
  /** the floor left clear at the foot of a stair, from the wall (0.6 m if not told); told, the hole in the floor above starts over the first step, too */
  landing?: number;
  skin(m: Mason, holes: Record<Side, Hole[]>, y: { floors: number; from: number; Yw: number; FH: number; Y0: number }): void;
};
/** how a building looks outside on another island than Carthage; its rooms, stairs and doors stay as they are.
 * `pitch`: how steep the roof is; `casing`: boards round the openings (and at the corners) instead of shutters */
export type Outside = { skin?: Skin; cover?: Cover; pitch?: number; casing?: RGB; doorRgb?: RGB };

/**
 * A town house of one to three storeys: stone walls, plastered, a floor of tiles on each storey, a stone stair up
 * the back wall, a gable roof of barrel tiles or a flat terrace roof behind a parapet.
 */
/** a three-legged wooden stool standing at (x, y, z): a round seat 46 cm up */
export function stool(t: Tris, x: number, y: number, z: number) {
  t.cylinder("y", x, y + 0.43, z, 0.16, 0.05, 10, MED.wood);
  for (let k = 0; k < 3; k++) { const a = (k * 2 * Math.PI) / 3 + 0.3, lx = x + Math.cos(a) * 0.1, lz = z + Math.sin(a) * 0.1; t.box(lx - 0.022, y, lz - 0.022, lx + 0.022, y + 0.41, lz + 0.022, MED.beam); }
}

export function medHouse(o: HouseOpt): Part[] {
  const r = rng(o.seed), t = new Tris(2, true), m = new Mason(t, o.hx, o.hz, r), { hx, hz } = o;
  const Y0 = 0.2, FH = 2.9, Yw = Y0 + o.floors * FH - 0.2, base = -0.3, ix = hx - PI, iz = hz - PI;
  const holes: Record<Side, Hole[]> = { "+z": [], "-z": [], "+x": [], "-x": [] };
  const kinds = new Map<Hole, "window" | "door" | "balcony">();
  const add = (s: Side, h: Hole, k: "window" | "door" | "balcony") => { holes[s].push(h); kinds.set(h, k); };
  // the front: a door and windows below, windows (one a balcony door) above
  const n = Math.max(2, Math.floor((2 * hx - 0.8) / 1.6)), at = (i: number) => -hx + ((i + 0.5) * 2 * hx) / n;
  const door = o.door ?? Math.floor((n - 1) / 2), bal = o.balcony ? (door + 1) % n : -1;
  for (let f = 0; f < o.floors; f++) for (let i = 0; i < n; i++) {
    const F = Y0 + f * FH, a = at(i);
    if (f === 0 && i === door) add("+z", { a0: a - 0.5, a1: a + 0.5, y0: Y0, y1: Y0 + 2.2 }, "door");
    else if (f === 1 && i === bal) add("+z", { a0: a - 0.45, a1: a + 0.45, y0: F, y1: F + 2.15 }, "balcony");
    else add("+z", { a0: a - 0.4, a1: a + 0.4, y0: F + 0.9, y1: F + 2.1 }, "window");
  }
  // the back (upper floors: the stair runs along it below), the sides
  const nb = Math.max(1, n - 1), atb = (i: number) => -hx + ((i + 0.5) * 2 * hx) / nb;
  for (let f = 1; f < o.floors; f++) for (let i = 0; i < nb; i++) { const F = Y0 + f * FH, a = atb(i); add("-z", { a0: a - 0.4, a1: a + 0.4, y0: F + 0.9, y1: F + 2.1 }, "window"); }
  if (hz > 2.6) for (let f = 0; f < o.floors; f++) for (const s of ["+x", "-x"] as const) {
    if (f === 0 && s === "-x") continue;
    if (f % 2 === 1 && f < o.floors - 1 + (o.roof === "flat" ? 1 : 0) && s === "-x") continue; // (a stair runs up that wall)
    const F = Y0 + f * FH; add(s, { a0: -0.4, a1: 0.4, y0: F + 0.9, y1: F + 2.1 }, "window");
  }
  // walls: a parapet above a flat roof; gables above the side walls of a gable roof
  const St = o.style, pitch = St?.pitch ?? o.pitch ?? 0.33, from = St ? St.stoneTo(o.floors, Y0 + FH - 0.2) : 0, top = o.roof === "flat" ? Yw + 0.75 : Yw;
  // patches where the plaster has come off and the stones show
  const patch = (s: Side): Hole[] => {
    const L = s[1] === "z" ? hx : hz, out: Hole[] = [];
    for (let k = 0; k < 2; k++) if (r() < 0.55) {
      const a = (r() * 2 - 1) * (L - 0.8), y = 0.5 + r() * (Yw - 1.4), w = 0.4 + r() * 0.7, h = 0.3 + r() * 0.5;
      if (!holes[s].some((q) => a + w > q.a0 - 0.6 && a - w < q.a1 + 0.6 && y + h > q.y0 - 0.4 && y - h < q.y1 + 0.45)) out.push({ a0: a - w / 2, a1: a + w / 2, y0: y, y1: y + h });
    }
    return out;
  };
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    if (St) { m.wall(s, base, from, holes[s], St.stone); m.wall(s, from, top, holes[s], o.plaster); }
    else m.wall(s, base, top, holes[s], o.plaster, { patches: o.skin ? [] : patch(s) });
  }
  if (o.roof === "gable") for (const s of ["+x", "-x"] as const) m.wall(s, Yw, Yw + hz * pitch, [], o.plaster, { lim: (y) => hz - (y - Yw) / pitch });
  // a stone plinth round the foot of the walls
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const L = s[1] === "z" ? hx + 0.012 : hz;
    m.panel(s, -L, L, base, 0.45, -0.012, 0, MED.base, holes[s].filter((h) => h.y0 < 0.45));
  }
  for (const s of ["+z", "-z", "+x", "-x"] as const) for (const h of holes[s]) opening(m, s, h, kinds.get(h)!, o.shutter, r, { pots: o.pots, casing: o.casing, door: o.doorRgb, timber: St?.timber });
  St?.skin(m, holes, { floors: o.floors, from, Yw, FH, Y0 });
  if (o.skin) clad(m, o.skin, holes, { Yw: top, floors: Array.from({ length: o.floors - 1 }, (_, f) => Y0 + (f + 1) * FH), pitch: o.roof === "gable" ? pitch : null, col: o.plaster, trim: o.casing ?? MED.white });
  // threshold
  for (const h of holes["+z"]) if (kinds.get(h) === "door") { m.wb("+z", h.a0, h.a1, 0, Y0 + 0.004, -0.25, PI, MED.dressed); } // (4 mm proud of the floor and the wall under the door)
  // ground floor: lime screed under terracotta tiles
  t.hide = true; t.box(-ix, base, -iz, ix, Y0 - 0.03, iz, MED.screed); t.hide = false;
  tiles(t, -ix, -iz, ix, iz, Y0 - 0.03, Y0, 0.33, St?.floorA ?? MED.floorA, St?.floorB ?? MED.floorB);
  // stairs: one up from each storey (and onto a terrace roof). The first runs along the back wall (up toward +x),
  // the next along the -x wall from near the front up toward the back, and so on. Each starts 60 cm from the wall
  // at its foot, so you walk onto it head on. Risers are at most 19 cm, so on
  // the 20 cm grid no step reads as more than two cells (see Player.step); each stair is 1 m wide and its hole in
  // the floor above 1.3 m wide and its whole length but the first step, so a body turned off the grid's axes (where
  // the wall and the floor edge read as a ragged line of cells) still fits up it and the head clears the floor.
  const lvl = (f: number) => (f === 0 ? Y0 : f === o.floors ? Yw + 0.11 : Y0 + f * FH - 0.2); // each floor's top
  const nSt = o.floors - 1 + (o.roof === "flat" ? 1 : 0), SW = 1.0, HW = 1.3, LAND = St?.landing ?? 0.6;
  type Rect = [number, number, number, number]; // x0, z0, x1, z1
  const holesAt: Rect[][] = Array.from({ length: o.floors + 1 }, () => []);
  for (let k = 0; k < nSt; k++) {
    const y0 = lvl(k), y1 = lvl(k + 1), N = Math.ceil((y1 - y0) / 0.19), rise = (y1 - y0) / N, c = (i: number) => (i % 2 ? MED.dressed : MED.dressedB);
    // (the top step stops 3 mm under the floor it reaches and the feet go 1.7 cm into the floor under them, so no
    // step face shares a plane with the tiles or boards it meets)
    const top = (i: number) => y0 + (i + 1) * rise - (i === N - 1 ? 0.003 : 0), foot = y0 - 0.017;
    if (k % 2 === 0) { // along the back wall
      const run = Math.min(0.27, (2 * ix - 0.55 - LAND) / N), sx = -ix + LAND;
      for (let i = 0; i < N; i++) t.box(sx + i * run, foot, -iz, sx + (i + 1) * run, top(i), -iz + SW, c(i));
      holesAt[k + 1]!.push([sx + (St?.landing ? 0 : run), -iz, sx + run * N + 0.05, -iz + HW]);
    } else { // along the -x wall, clear of the balcony door and of the hole behind
      const sz = iz - LAND - (bal >= 0 && at(bal) < 0 ? 1.0 : 0), run = Math.min(0.27, (sz + iz - HW - 0.1) / N);
      for (let i = 0; i < N; i++) t.box(-ix, foot, sz - (i + 1) * run, -ix + SW, top(i), sz - i * run, c(i));
      holesAt[k + 1]!.push([-ix, sz - run * N - 0.05, -ix + HW, sz - (St?.landing ? 0 : run)]);
    }
  }
  /** a rectangle less the holes that cross it */
  const minus = (r: Rect, hs: Rect[]): Rect[] => {
    let out = [r];
    for (const h of hs) out = out.flatMap(([x0, z0, x1, z1]): Rect[] => {
      if (h[0] >= x1 || h[2] <= x0 || h[1] >= z1 || h[3] <= z0) return [[x0, z0, x1, z1]];
      const o: Rect[] = [];
      if (h[0] > x0) o.push([x0, z0, h[0], z1]);
      if (h[2] < x1) o.push([h[2], z0, x1, z1]);
      const a = Math.max(x0, h[0]), b = Math.min(x1, h[2]);
      if (h[1] > z0) o.push([a, z0, b, h[1]]);
      if (h[3] < z1) o.push([a, h[3], b, z1]);
      return o;
    });
    return out;
  };
  const inHole = (f: number) => (x: number, z: number) => holesAt[f]!.some((h) => x > h[0] && x < h[2] && z > h[1] && z < h[3]);
  // upper floors: chestnut beams across, boards, tiles (round the stair holes)
  for (let f = 1; f <= o.floors; f++) {
    const F = Y0 + f * FH, flat = f === o.floors;
    if (flat && o.roof === "gable") break;
    const yb = flat ? Yw : F - 0.2, hs = holesAt[f]!, wide = hs.map((h): Rect => [h[0] - 0.1, h[1] - 0.05, h[2] + 0.1, h[3] + 0.05]);
    for (let x = -ix + 0.25; x < ix - 0.1; x += 0.6) for (const [x0, z0, x1, z1] of minus([x - 0.07, -hz + 0.2, x + 0.07, hz - 0.2], wide))
      if (x1 - x0 > 0.13 && z1 - z0 > 0.05) t.box(x0, yb - 0.24, z0, x1, yb - 0.05, z1, MED.beam);
    for (const h of hs) for (const z of [h[1] - 0.14, h[3]]) if (z > -iz && z + 0.14 < iz) t.box(h[0] - 0.1, yb - 0.24, z, h[2] + 0.1, yb - 0.05, z + 0.14, MED.beam); // trimmers
    for (let z = -iz, k = 0; z < iz - 1e-6; z += 0.2, k++) { // boards
      const z1 = Math.min(iz, z + 0.195);
      for (const [x0, , x1] of minus([-ix, z, ix, z1], hs.map((h): Rect => [h[0], -99, h[2], h[3] > z && h[1] < z1 ? 99 : -98])))
        if (x1 - x0 > 1e-3) t.box(x0, yb - 0.05, z, x1, yb - 0.02, z1, k % 3 ? MED.plank : MED.board);
    }
    if (flat) { // the terrace: screed and tiles, a water tank
      for (const [x0, z0, x1, z1] of minus([-ix, -iz, ix, iz], hs)) t.box(x0, yb - 0.02, z0, x1, yb + 0.08, z1, MED.screed);
      tiles(t, -ix, -iz, ix, iz, yb + 0.08, yb + 0.11, 0.4, MED.slab, MED.slabB, inHole(f));
      t.box(ix - 1.3, yb + 0.11, -iz + 0.3, ix - 0.3, yb + 0.9, -iz + 1.0, St?.tank ?? MED.white);
    } else tiles(t, -ix, -iz, ix, iz, yb - 0.02, yb, 0.33, St?.floorA ?? MED.floorA, St?.floorB ?? MED.floorB, inHole(f));
  }
  // coping on a parapet
  if (o.roof === "flat") for (const s of ["+z", "-z", "+x", "-x"] as const) { const L = s[1] === "z" ? hx + 0.03 : hz - 0.1; m.wb(s, -L, L, top, top + 0.07, -0.03, PI + 0.03, MED.dressed); }
  if (o.roof === "gable" && St) St.roof({ t, ridge: "x", ha: hx, hs: hz, Yw, p: pitch }, r);
  else if (o.roof === "gable") gableRoof({ t, ridge: "x", ha: hx, hs: hz, Yw, p: pitch }, r, o.cover === "thatch" ? 0.45 : 0.35, 0.25, o.cover);
  // a chimney through the roof near one gable
  if (o.chimney && o.roof === "gable") {
    const cx = hx - 1.0, y1 = Yw + hz * pitch + 0.75;
    t.hide = true; t.box(cx - 0.12, Yw - 0.2, -0.12, cx + 0.12, y1, 0.12, hex("#2a2422")); t.hide = false; // flue
    for (const [x0, z0, x1, z1] of [[-0.32, -0.27, 0.32, -0.12], [-0.32, 0.12, 0.32, 0.27], [-0.32, -0.12, -0.12, 0.12], [0.12, -0.12, 0.32, 0.12]] as const)
      t.box(cx + x0, Yw - 0.2, z0, cx + x1, y1, z1, St?.chimney ?? o.plaster);
    t.box(cx - 0.38, y1, -0.33, cx + 0.38, y1 + 0.06, 0.33, MED.dressed);
    for (const [x, z] of [[-0.3, -0.25], [0.24, -0.25], [-0.3, 0.19], [0.24, 0.19]] as const) t.box(cx + x, y1 + 0.06, z, cx + x + 0.06, y1 + 0.3, z + 0.06, MED.dressedB);
    t.box(cx - 0.42, y1 + 0.3, -0.37, cx + 0.42, y1 + 0.36, 0.37, o.cover && o.cover !== "tile" ? MED.base : MED.tileB);
  }
  // a lamp in every room, hung over the middle (the table on the ground floor), and a lantern by the front door
  for (let f = 0; f < o.floors; f++) {
    const F = Y0 + f * FH, top = f === o.floors - 1 ? (o.roof === "flat" ? Yw - 0.24 : Yw + 0.3) : F + FH - 0.24;
    const ceil = f === o.floors - 1 ? (o.roof === "flat" ? Yw : Yw + hz * pitch) : F + FH - 0.05;
    m.lamp(f === 0 ? 0.6 : 0, Math.min(top - 0.45, F + 2.2), f === 0 ? 0.4 : 0.2, top, [-ix, F - 0.05, -iz, ix, ceil, iz]);
  }
  for (const h of holes["+z"]) if (kinds.get(h) === "door") m.lantern("+z", h.a1 + 0.38, h.y1 - 0.1);
  // a table and two benches inside
  const tx = 0.6, tz = 0.4;
  t.box(tx - 0.6, Y0 + 0.7, tz - 0.35, tx + 0.6, Y0 + 0.75, tz + 0.35, MED.wood);
  for (const [dx, dz] of [[-0.52, -0.28], [0.47, -0.28], [-0.52, 0.23], [0.47, 0.23]] as const) t.box(tx + dx, Y0, tz + dz, tx + dx + 0.05, Y0 + 0.7, tz + dz + 0.05, MED.beam);
  for (const dz of [-0.62, 0.52]) { t.box(tx - 0.55, Y0 + 0.4, tz + dz, tx + 0.55, Y0 + 0.44, tz + dz + 0.1, MED.wood); for (const dx of [-0.5, 0.45]) t.box(tx + dx, Y0, tz + dz + 0.03, tx + dx + 0.05, Y0 + 0.4, tz + dz + 0.07, MED.beam); }
  // and a stool at the table's far end
  stool(t, tx + 0.95, Y0, tz);
  // all of them to sit on (game/seats.ts): the benches facing the table, the stool any way, the table's edge too
  m.fit.seats.push(
    { p: [tx, Y0 + 0.44, tz - 0.57], hx: 0.55, hz: 0.05, h: 0.44, kind: "bench", face: Math.PI },
    { p: [tx, Y0 + 0.44, tz + 0.57], hx: 0.55, hz: 0.05, h: 0.44, kind: "bench", face: 0 },
    { p: [tx + 0.95, Y0 + 0.46, tz], hx: 0.16, hz: 0.16, h: 0.46, kind: "stool" },
    { p: [tx, Y0 + 0.75, tz], hx: 0.6, hz: 0.35, h: 0.75, kind: "table" },
  );
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit: m.fit }];
}

/**
 * The church: a stone nave with its facade on a gable end (+x here: turn it to face the square), a portal, a blind
 * rose window, tall windows down both sides, a timber roof of barrel tiles, pews and an altar inside.
 */
export function medChurch(): Part[] {
  const r = rng(501), t = new Tris(2, true), hx = 6.255, hz = 4.255, m = new Mason(t, hx, hz, r);
  const Y0 = 0.2, Yw = 6.6, pitch = 0.4, base = -0.3, ix = hx - PI, iz = hz - PI;
  const holes: Record<Side, Hole[]> = { "+z": [], "-z": [], "+x": [], "-x": [] };
  holes["+x"].push({ a0: -0.85, a1: 0.85, y0: Y0, y1: Y0 + 3.1 });
  for (const a of [-3.6, 0, 3.6]) for (const s of ["+z", "-z"] as const) holes[s].push({ a0: a - 0.35, a1: a + 0.35, y0: 2.7, y1: 5.1 });
  for (const s of ["+z", "-z", "+x", "-x"] as const) m.wall(s, base, Yw, holes[s], MED.white, {});
  for (const s of ["+x", "-x"] as const) m.wall(s, Yw, Yw + hz * pitch, [], MED.white, { lim: (y) => hz - (y - Yw) / pitch });
  for (const s of ["+z", "-z", "+x", "-x"] as const) { const L = s[1] === "z" ? hx + 0.012 : hz; m.panel(s, -L, L, base, 0.55, -0.012, 0, MED.base, holes[s].filter((h) => h.y0 < 0.55)); }
  for (const s of ["+z", "-z"] as const) for (const h of holes[s]) opening(m, s, h, "slit", MED.shBrown, r, { glass: MED.amber });
  // the portal: a door on hinges, dressed stone pilasters and a cornice over it
  const d = holes["+x"][0]!;
  opening(m, "+x", d, "door", MED.door, r);
  for (const a of [d.a0 - 0.45, d.a1 + 0.13]) m.wb("+x", a, a + 0.32, 0, d.y1 + 0.25, -0.1, 0, MED.dressed);
  m.wb("+x", d.a0 - 0.55, d.a1 + 0.55, d.y1 + 0.25, d.y1 + 0.45, -0.16, 0, MED.dressedB);
  // pilasters at the facade's corners, a cornice under the eaves
  for (const a of [-hz - 0.015, hz - 0.5]) m.wb("+x", a, a + 0.515, 0, Yw, -0.06, 0, MED.dressed); // (3 mm past the plinth's ends)
  for (const s of ["+z", "-z"] as const) m.wb(s, -hx - 0.05, hx + 0.05, Yw - 0.22, Yw, -0.08, 0, MED.dressed);
  // the rose window: dark glass ringed by sixteen dressed stones, with a cross of tracery
  const ry = 4.9, rr = 0.72;
  t.cylinder("x", hx + 0.01, ry, 0, rr - 0.05, 0.04, 16, MED.glass);
  for (let k = 0; k < 16; k++) {
    const q = (k / 16) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    t.obox([hx + 0.05, ry + s * rr, c * rr], [0, -s, c], [0, c, s], [1, 0, 0], [0.16, 0.09, 0.06], k % 2 ? MED.dressed : MED.dressedB);
  }
  t.box(hx + 0.02, ry - rr, -0.04, hx + 0.07, ry + rr, 0.04, MED.dressed); t.box(hx + 0.02, ry - 0.04, -rr, hx + 0.07, ry + 0.04, rr, MED.dressed);
  // floor of stone slabs, two steps up to the altar, pews either side of the aisle
  t.hide = true; t.box(-ix, base, -iz, ix, Y0 - 0.04, iz, MED.screed); t.hide = false;
  tiles(t, -ix, -iz, ix, iz, Y0 - 0.04, Y0, 0.6, MED.slab, MED.slabB);
  t.box(-ix, Y0, -2.0, -ix + 1.6, Y0 + 0.18, 2.0, MED.dressedB); t.box(-ix, Y0 + 0.18, -1.4, -ix + 1.0, Y0 + 0.34, 1.4, MED.dressed);
  t.box(-ix + 0.25, Y0 + 0.34, -0.9, -ix + 0.85, Y0 + 1.25, 0.9, MED.white); // altar
  for (let x = -2.6; x < ix - 1.4; x += 1.05) for (const [z0, z1] of [[-iz + 0.3, -0.75], [0.75, iz - 0.3]] as const) {
    t.box(x, Y0 + 0.42, z0, x + 0.4, Y0 + 0.47, z1, MED.wood);
    t.box(x + 0.36, Y0 + 0.47, z0, x + 0.42, Y0 + 0.95, z1, MED.wood);
    for (const z of [z0 + 0.05, z1 - 0.1]) t.box(x + 0.02, Y0, z, x + 0.4, Y0 + 0.42, z + 0.05, MED.beam);
    // sat on facing the altar (-x), the back rest behind
    m.fit.seats.push({ p: [x + 0.18, Y0 + 0.47, (z0 + z1) / 2], hx: 0.18, hz: (z1 - z0) / 2, h: 0.47, kind: "pew", face: Math.PI / 2 });
  }
  gableRoof({ t, ridge: "x", ha: hx, hs: hz, Yw, p: pitch }, r, 0.4, 0.3);
  // two lamps down the nave, lanterns either side of the portal
  for (const x of [-2.4, 2.0]) m.lamp(x, 4.0, 0, Yw + 0.5, [-ix, 0, -iz, ix, Yw + hz * pitch, iz], 3.0);
  for (const a of [d.a0 - 0.75, d.a1 + 0.75]) m.lantern("+x", a, 2.6, 1.4);
  // a stone cross on the facade's peak
  const yp = Yw + hz * pitch + 0.25;
  t.box(hx - 0.06, yp, -0.06, hx + 0.06, yp + 1.0, 0.06, MED.dressed); t.box(hx - 0.06, yp + 0.55, -0.32, hx + 0.06, yp + 0.67, 0.32, MED.dressed);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit: m.fit }];
}

/** the bell tower: bare stone, slit windows, open arches round the bell, a pyramid roof of tiles */
export function medTower(): Part[] {
  const r = rng(502), t = new Tris(2, true), h = 1.755, m = new Mason(t, h, h, r), Yw = 9.0, base = -0.3, ii = h - PI;
  const holes: Record<Side, Hole[]> = { "+z": [{ a0: -0.45, a1: 0.45, y0: 0.2, y1: 2.4 }], "-z": [], "+x": [], "-x": [] };
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    for (const y of [3.4, 5.4]) holes[s].push({ a0: -0.12, a1: 0.12, y0: y, y1: y + 0.9 });
    holes[s].push({ a0: -0.55, a1: 0.55, y0: 7.0, y1: 8.6 });
  }
  for (const s of ["+z", "-z", "+x", "-x"] as const) m.wall(s, base, Yw, holes[s], null, {});
  for (const s of ["+z", "-z", "+x", "-x"] as const) for (const q of holes[s])
    opening(m, s, q, q.y0 > 6.9 ? "belfry" : q.y0 < 1 ? "door" : "slit", MED.door, r, { glass: MED.glass });
  // dressed corners (quoins), bands at the belfry floor and the top
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const L = s[1] === "z" ? h + 0.04 : h;
    m.wb(s, -L, L, 6.75, 6.95, -0.04, 0.02, MED.dressed); m.wb(s, -L, L, Yw - 0.22, Yw, -0.06, 0.02, MED.dressed);
  }
  for (let y = 0, k = 0; y < Yw - 0.3; y += 0.5, k++) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const a = k % 2 ? 0.45 : 0.3;
    t.box(sx > 0 ? h - a : -h - 0.01, y, sz > 0 ? h - 0.3 : -h - 0.01, sx > 0 ? h + 0.01 : -h + a, y + 0.25, sz > 0 ? h + 0.01 : -h + 0.3, MED.dressedB);
  }
  // floors: ground, and the belfry floor of beams and boards
  t.box(-ii, -0.3, -ii, ii, 0.2, ii, MED.slabB);
  for (let x = -ii + 0.3; x < ii; x += 0.6) t.box(x - 0.07, 6.55, -h + 0.2, x + 0.07, 6.75, h - 0.2, MED.beam);
  t.box(-ii, 6.75, -ii, ii, 6.8, ii, MED.plank);
  // the bell hung from a beam
  t.box(-h + 0.2, 8.85, -0.09, h - 0.2, 9.03, 0.09, MED.beam);
  t.box(-0.04, 8.62, -0.04, 0.04, 8.85, 0.04, MED.iron);
  t.cylinder("y", 0, 8.5, 0, 0.2, 0.25, 12, MED.bronze); t.cylinder("y", 0, 8.27, 0, 0.29, 0.22, 12, MED.bronze); t.cylinder("y", 0, 8.08, 0, 0.36, 0.17, 12, MED.bronze);
  t.ellipsoid(0, 7.9, 0, 0.08, 0.08, 0.08, 0, 6, () => MED.iron);
  // the roof: a low pyramid of tiles on a stone cornice, an iron cross on top
  const ov = 0.25, H2 = h + ov, peak = Yw + 1.4;
  t.box(-h - 0.08, Yw, -h - 0.08, h + 0.08, Yw + 0.12, h + 0.08, MED.dressed);
  t.hide = true;
  for (let y = Yw + 0.12, k = 0; y < peak - 0.1; y += 0.2, k++) { const L = H2 * (1 - (y + 0.2 - Yw) / 1.4); if (L > 0.05) t.box(-L, y, -L, L, y + 0.2, L, MED.beam); }
  t.hide = false;
  const Ap: V3 = [0, peak, 0], cs: V3[] = [[-H2, Yw + 0.12, -H2], [H2, Yw + 0.12, -H2], [H2, Yw + 0.12, H2], [-H2, Yw + 0.12, H2]];
  for (let k = 0; k < 4; k++) {
    const a = cs[k]!, b = cs[(k + 1) % 4]!;
    for (let i = 0; i < 6; i++) { // bands of tile shades down each face
      const f0 = i / 6, f1 = (i + 1) / 6, l = (p: V3, q: number): V3 => [Ap[0] + (p[0] - Ap[0]) * q, Ap[1] + (p[1] - Ap[1]) * q, Ap[2] + (p[2] - Ap[2]) * q];
      const c = [MED.tileA, MED.tileB, MED.tileC][(i + k) % 3]!;
      if (i === 0) t.tri(Ap, l(a, f1), l(b, f1), c); else { t.tri(l(a, f0), l(a, f1), l(b, f1), c); t.tri(l(a, f0), l(b, f1), l(b, f0), c); }
    }
  }
  t.box(-0.03, peak, -0.03, 0.03, peak + 0.9, 0.03, MED.iron); t.box(-0.03, peak + 0.55, -0.22, 0.03, peak + 0.61, 0.22, MED.iron);
  m.lamp(0, 2.3, 0, 6.55, [-ii, 0, -ii, ii, 6.55, ii], 1.8);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit: m.fit }];
}

/** the fountain: a round stone basin (filled with water by the scene), a column, a bowl and a stone pine cone */
export const FOUNTAIN = { r: 1.5, water: 0.5 };
export function medFountain(): Part[] {
  const t = new Tris(2, true), R = 1.72;
  t.cylinder("y", 0, 0.05, 0, 1.58, 0.1, 20, MED.slabB);
  for (let k = 0; k < 18; k++) {
    const q = (k / 18) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    t.obox([c * R, 0.3, s * R], [-s, 0, c], [0, 1, 0], [c, 0, s], [0.34, 0.3, 0.17], k % 2 ? MED.stoneC : MED.stoneA);
    t.obox([c * R, 0.64, s * R], [-s, 0, c], [0, 1, 0], [c, 0, s], [0.36, 0.04, 0.22], MED.dressed);
  }
  t.cylinder("y", 0, 0.7, 0, 0.16, 1.2, 10, MED.dressedB);
  t.cylinder("y", 0, 1.25, 0, 0.55, 0.12, 14, MED.dressed);
  t.cylinder("y", 0, 1.38, 0, 0.12, 0.16, 8, MED.dressedB);
  t.ellipsoid(0, 1.58, 0, 0.13, 0.2, 0.13, 0, 8, () => MED.dressed);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * A whitewashed tower windmill: a round stone tower (courses of blocks round a ring), a door you can go in by, two small
 * windows, the millstones inside, a turning cap of boards, and six sails of canvas on spars facing +z.
 */
export function medWindmill(): Part[] {
  const r = rng(503), t = new Tris(2, true), R = 2.0, TH = 0.45, H = 6.0, seg = 22;
  const gaps = [{ q0: Math.PI / 2 - 0.3, q1: Math.PI / 2 + 0.3, y0: 0.2, y1: 2.4 }, { q0: -0.12, q1: 0.12, y0: 3.4, y1: 4.2 }, { q0: Math.PI - 0.12, q1: Math.PI + 0.12, y0: 3.4, y1: 4.2 }];
  const open = (q: number, y0: number, y1: number) => gaps.some((g) => { const d = Math.atan2(Math.sin(q - (g.q0 + g.q1) / 2), Math.cos(q - (g.q0 + g.q1) / 2)); return Math.abs(d) < (g.q1 - g.q0) / 2 && y1 > g.y0 && y0 < g.y1; });
  const cols = [MED.stoneA, MED.stoneB, MED.stoneC, MED.stoneD];
  t.hide = true;
  for (let y = -0.3, k = 0; y < H - 1e-6; y += CH, k++) for (let i = 0; i < seg; i++) {
    const q = ((i + (k % 2) * 0.5) / seg) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), rm = R - TH / 2;
    if (open(q, y, y + CH)) continue;
    t.obox([c * rm, y + CH / 2, s * rm], [-s, 0, c], [0, 1, 0], [c, 0, s], [(Math.PI * rm) / seg + 0.01, CH / 2, TH / 2 - 0.02], cols[Math.floor(r() * 4)]!);
  }
  t.hide = false;
  // whitewash, inside and out, in panels round the ring
  for (let i = 0; i < seg * 2; i++) {
    const q = ((i + 0.5) / (seg * 2)) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    for (const [rad, col] of [[R - 0.01, MED.white], [R - TH + 0.01, MED.inner]] as const) {
      let y = -0.3;
      for (const g of gaps) if (open(q, g.y0, g.y1)) { if (g.y0 > y) t.obox([c * rad, (y + g.y0) / 2, s * rad], [-s, 0, c], [0, 1, 0], [c, 0, s], [(Math.PI * rad) / (seg * 2) + 0.005, (g.y0 - y) / 2, 0.01], col); y = g.y1; }
      t.obox([c * rad, (y + H) / 2, s * rad], [-s, 0, c], [0, 1, 0], [c, 0, s], [(Math.PI * rad) / (seg * 2) + 0.005, (H - y) / 2, 0.01], col);
    }
  }
  // a floor inside; the doorway: a threshold, dressed jambs and a lintel closing the ring's ragged edge, a door on hinges
  t.cylinder("y", 0, 0.05, 0, R - TH + 0.02, 0.3, 16, MED.slabB);
  t.box(-0.5, -0.3, R - TH - 0.1, 0.5, 0.197, R + 0.06, MED.dressed);
  for (const s of [-1, 1]) t.box(Math.min(s * 0.5, s * 0.86), -0.3, R - TH - 0.06, Math.max(s * 0.5, s * 0.86), 2.33, R + 0.03, MED.dressed);
  t.box(-0.86, 2.33, R - TH - 0.06, 0.86, 2.62, R + 0.05, MED.dressedB);
  const fit: Fit = { doors: [{ p: [-0.495, 0.215, R - TH + 0.1], a: [1, 0, 0], n: [0, 0, -1], w: 0.985, h: 2.1, rgb: MED.shBlue }], lights: [{ p: [0, 3.0, 0], box: [-R, 0, -R, R, H + 1.8, R], k: 2.4 }] };
  // the mill: the bedstone and the runner stone on their timber frame, the shaft down from the cap, sacks of grain
  t.cylinder("y", 0, 0.4, -0.5, 0.62, 0.4, 14, MED.beam); t.cylinder("y", 0, 0.68, -0.5, 0.56, 0.16, 16, MED.stoneC); t.cylinder("y", 0, 0.85, -0.5, 0.54, 0.16, 16, MED.stoneA);
  t.cylinder("y", 0, 3.2, -0.5, 0.07, 4.6, 8, MED.wood);
  for (const [x, z] of [[-1.05, 0.35], [-1.15, -0.15]] as const) t.ellipsoid(x, 0.46, z, 0.22, 0.28, 0.2, x * 3, 8, (lat) => (lat < 0.15 ? hex("#c9b48a") : hex("#e3d6b5")));
  hangingLamp(t, 0.5, 3.0, 0.2, H);
  // the cap: a cone of boards over a timber ring, the windshaft through it toward +z
  t.cylinder("y", 0, H + 0.08, 0, R + 0.08, 0.16, 20, MED.beam);
  t.hide = true; for (let y = H + 0.16, k = 0; k < 7; k++, y += 0.25) t.cylinder("y", 0, y + 0.125, 0, (R + 0.1) * (1 - (k + 1) / 7.5), 0.25, 12, MED.thatch); t.hide = false;
  t.cone(0, H + 0.163, 0, R + 0.15, 1.9, 20, MED.thatch); // (3 mm over the ring: no shared plane)
  t.cylinder("z", 0, H - 0.6, R - 0.2, 0.12, 1.4, 8, MED.beam);
  const hub: V3 = [0, H - 0.6, R + 0.55];
  t.cylinder("z", hub[0], hub[1], hub[2], 0.2, 0.3, 10, MED.beam);
  for (let k = 0; k < 6; k++) { // (none of them hangs down before the door, and their tips clear a head in it)
    const q = (k / 6) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q), L = 3.3;
    t.obox([c * L / 2, hub[1] + s * L / 2, hub[2] + 0.1], [c, s, 0], [-s, c, 0], [0, 0, 1], [L / 2, 0.04, 0.04], MED.wood);
    // the canvas: a long triangle along the spar, the sheet on its trailing side
    t.obox([c * (L * 0.58) - s * 0.36, hub[1] + s * (L * 0.58) + c * 0.36, hub[2] + 0.14], [c, s, 0], [-s, c, 0], [0, 0, 1], [L * 0.38, 0.34, 0.008], MED.canvas);
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit }];
}

/**
 * A harbour warehouse: one tall storey of stone, plastered, under a gable roof of barrel tiles; along the front (+z,
 * the quay) wide loading doors on hinges with a hoist beam over the middle one, small high windows between them, a
 * door in one end; inside a floor of stone slabs and lamps hung from the tie beams. Half sizes hx (along the quay), hz.
 */
export function medWarehouse(o: { seed: number; hx: number; hz: number; plaster: RGB } & Outside): Part[] {
  const r = rng(o.seed), t = new Tris(2, true), { hx, hz } = o, m = new Mason(t, hx, hz, r);
  const Y0 = 0.2, Yw = 4.8, base = -0.3, pitch = o.pitch ?? 0.36, ix = hx - PI, iz = hz - PI;
  const holes: Record<Side, Hole[]> = { "+z": [], "-z": [], "+x": [], "-x": [] };
  const kinds = new Map<Hole, "door" | "slit">();
  const add = (s: Side, h: Hole, k: "door" | "slit") => { holes[s].push(h); kinds.set(h, k); };
  const nd = Math.max(2, Math.round((2 * hx) / 4.6)), at = (i: number) => -hx + ((i + 0.5) * 2 * hx) / nd;
  for (let i = 0; i < nd; i++) {
    add("+z", { a0: at(i) - 1.2, a1: at(i) + 1.2, y0: Y0, y1: Y0 + 3.0 }, "door");
    if (i < nd - 1) add("+z", { a0: (at(i) + at(i + 1)) / 2 - 0.25, a1: (at(i) + at(i + 1)) / 2 + 0.25, y0: 3.3, y1: 4.2 }, "slit");
  }
  for (let i = 0; i < nd + 1; i++) { const a = -hx + ((i + 0.5) * 2 * hx) / (nd + 1); add("-z", { a0: a - 0.25, a1: a + 0.25, y0: 3.3, y1: 4.2 }, "slit"); }
  add("+x", { a0: -0.6, a1: 0.6, y0: Y0, y1: Y0 + 2.4 }, "door");
  add("-x", { a0: -0.25, a1: 0.25, y0: 3.3, y1: 4.2 }, "slit");
  for (const s of ["+z", "-z", "+x", "-x"] as const) m.wall(s, base, Yw, holes[s], o.plaster, {});
  for (const s of ["+x", "-x"] as const) m.wall(s, Yw, Yw + hz * pitch, [], o.plaster, { lim: (y) => hz - (y - Yw) / pitch });
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const L = s[1] === "z" ? hx + 0.012 : hz;
    m.panel(s, -L, L, base, 0.6, -0.012, 0, MED.base, holes[s].filter((h) => h.y0 < 0.6));
  }
  for (const s of ["+z", "-z", "+x", "-x"] as const) for (const h of holes[s]) opening(m, s, h, kinds.get(h)!, MED.shBrown, r, { glass: MED.glass, casing: o.casing, door: o.doorRgb });
  if (o.skin) clad(m, o.skin, holes, { Yw, floors: [], pitch, col: o.plaster, trim: o.casing ?? MED.white });
  for (const h of holes["+z"]) if (kinds.get(h) === "door") m.wb("+z", h.a0, h.a1, 0, Y0 + 0.004, -0.3, PI, MED.dressed); // thresholds (4 mm proud: no shared plane with the wall under them)
  m.wb("+x", -0.6, 0.6, 0, Y0 + 0.004, -0.3, PI, MED.dressed); // (4 mm proud, like the others)
  // floor: screed under big slabs; tie beams across under the roof
  t.hide = true; t.box(-ix, base, -iz, ix, Y0 - 0.03, iz, MED.screed); t.hide = false;
  tiles(t, -ix, -iz, ix, iz, Y0 - 0.03, Y0, 0.6, MED.slab, MED.slabB);
  for (let x = -ix + 1.2; x < ix - 0.6; x += 2.4) t.box(x - 0.1, Yw - 0.3, -hz + 0.2, x + 0.1, Yw - 0.05, hz - 0.2, MED.beam);
  gableRoof({ t, ridge: "x", ha: hx, hs: hz, Yw, p: pitch }, r, o.cover === "thatch" ? 0.45 : 0.35, 0.25, o.cover);
  // the hoist: a beam out over the middle door from the gable wall's top, a pulley, a rope and a hook
  const ha = at(Math.floor((nd - 1) / 2)) + 0;
  t.box(ha - 0.1, Yw - 0.25, hz - 1.0, ha + 0.1, Yw - 0.05, hz + 1.1, MED.beam);
  t.cylinder("x", ha, Yw - 0.4, hz + 0.95, 0.12, 0.08, 10, MED.wood);
  t.box(ha - 0.015, Y0 + 3.4, hz + 1.06, ha + 0.015, Yw - 0.4, hz + 1.09, hex("#c9b48a"));
  t.box(ha - 0.04, Y0 + 3.25, hz + 1.03, ha + 0.04, Y0 + 3.4, hz + 1.12, MED.iron);
  // lamps down the middle, lanterns by the doors
  for (let x = -ix + 2.4; x < ix - 1; x += 4.8) m.lamp(x, Yw - 1.0, 0, Yw - 0.3, [-ix, Y0 - 0.05, -iz, ix, Yw + hz * pitch, iz], 3.2);
  for (const h of holes["+z"]) if (kinds.get(h) === "door") m.lantern("+z", h.a1 + 0.35, 2.9);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit: m.fit }];
}
