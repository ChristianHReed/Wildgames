/**
 * The Norse boats, built beside the ones the harbours always sold (game/hulls.ts), after the finds in the museums:
 *
 *  - Færing: the four-oared boat of the fjords (the small boats from Gokstad): sharp at both ends, three wide strakes a
 *    side, high curved stems, and here a mast and a little square sail with it.
 *  - Knarr: the ocean trader (Skuldelev 1): deep and broad, an open hold amidships, a half deck at each end, a curl on
 *    each stem.
 *  - Longship: long, low and quick (Gokstad and Oseberg): shields along the rail, sea chests to row from, a striped sail,
 *    a steering oar on the starboard quarter, a dragon's head at the bow and its tail at the stern. Fitted out here
 *    for the sea fishing: a great net and tubs that keep the catch alive.
 *
 * Fair Shores knows nothing of them: `norseBoats` puts their plans and their classes in (medieval/terms.ts calls it).
 */
import { hex, type Tris } from "../farm/farm-scene";
import { FLEET, type BoatClass } from "../game/fleet";
import { FORMS, HULL as C, halfAt, hullPt, innerAt, planks, ribs, rod, sheerAt, type Built, type HullForm, type Solid } from "../game/hulls";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];

const GILT = hex("#d2a546"), GILT_D = hex("#a67c32"), PINE = hex("#9a7048"), PINE_D = hex("#7a5636"), TAR = hex("#332720"), TARRED = hex("#5a4030"), BLOOD = hex("#a83426"), BONE = hex("#ece2c8"), WATER = hex("#3f7c86"), FISH = hex("#c3cfd4"), HIDE = hex("#8c7355");
const SHIELDS: readonly (readonly [RGB, RGB])[] = [[hex("#b23a2a"), hex("#e6d3a4")], [hex("#d9a838"), hex("#33383c")], [hex("#2f6d72"), hex("#e6d3a4")], [hex("#4c6b3c"), hex("#d9a838")]];

// ── carving ──

/** a board on edge that follows a line up over the bow or the stern: at each point its depth (across the line) and its thickness */
type Carved = readonly [x: number, y: number, deep: number, thick: number];
function board(t: Tris, pts: readonly Carved[], c: RGB, edge: RGB = c) {
  const ring = pts.map(([x, y, deep, thick], i): V3[] => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, d = deep / 2, h = thick / 2;
    return [[x + nx * d, y + ny * d, -h], [x + nx * d, y + ny * d, h], [x - nx * d, y - ny * d, h], [x - nx * d, y - ny * d, -h]];
  });
  for (let i = 0; i + 1 < ring.length; i++) for (let k = 0; k < 4; k++) t.quad(ring[i]![k]!, ring[i]![(k + 1) % 4]!, ring[i + 1]![(k + 1) % 4]!, ring[i + 1]![k]!, k % 2 ? c : edge);
  for (const r of [ring[0]!, ring[ring.length - 1]!]) t.quad(r[0]!, r[1]!, r[2]!, r[3]!, edge);
}
/** a spike standing on such a board: from the root (its two ends) to the tip */
function spike(t: Tris, a: readonly [number, number], b: readonly [number, number], tip: readonly [number, number], thick: number, c: RGB) {
  const h = thick / 2, A: V3 = [a[0], a[1], -h], B: V3 = [b[0], b[1], -h], A2: V3 = [a[0], a[1], h], B2: V3 = [b[0], b[1], h], T: V3 = [tip[0], tip[1], 0];
  t.tri(A, B, T, c); t.tri(A2, T, B2, c); t.tri(A, T, A2, c); t.tri(B, B2, T, c);
}
/** a stem that runs up past the gunwale and rolls over in a curl (`end` 1 the bow, -1 the stern) */
function curl(t: Tris, f: HullForm, end: 1 | -1, k: number, c: RGB, edge: RGB) {
  const p = hullPt(f, end, 1, 0), at = (x: number, y: number, d: number, w: number): Carved => [p[0] + end * x * k, p[1] + y * k, d * k, w * k];
  board(t, [at(-0.02, -0.25, 0.26, 0.16), at(0.12, 0.2, 0.25, 0.16), at(0.18, 0.62, 0.22, 0.15), at(0.1, 0.98, 0.19, 0.14), at(-0.12, 1.2, 0.17, 0.13), at(-0.36, 1.16, 0.15, 0.12), at(-0.46, 0.96, 0.13, 0.11), at(-0.36, 0.8, 0.11, 0.1), at(-0.22, 0.86, 0.09, 0.09)], c, edge);
}

/** the dragon at the longship's bow: a long arched neck, ears laid back, jaws open; and its tail, rolled up over the stern */
function dragon(t: Tris, f: HullForm) {
  const p = hullPt(f, 1, 1, 0), X = p[0], Y = p[1], q = (x: number, y: number): readonly [number, number] => [X + x, Y + y];
  const neck: Carved[] = [[X - 0.1, Y - 0.45, 0.42, 0.24], [X + 0.16, Y + 0.05, 0.42, 0.24], [X + 0.32, Y + 0.55, 0.39, 0.24], [X + 0.34, Y + 1.05, 0.36, 0.23], [X + 0.26, Y + 1.5, 0.34, 0.22], [X + 0.3, Y + 1.9, 0.38, 0.26]];
  board(t, neck, TARRED, TAR);
  // a gilt band down each side of the neck, and rings round it
  for (const z of [-0.125, 0.125]) for (let i = 1; i + 2 < neck.length; i++) rod(t, [neck[i]![0], neck[i]![1], z], [neck[i + 1]![0], neck[i + 1]![1], z], 0.022, GILT);
  // the crest: spikes down the back of the neck
  for (const [x, y, s] of [[0.16, 1.72, 1], [0.09, 1.42, 1.1], [0.11, 1.12, 1.1], [0.14, 0.82, 1], [0.12, 0.52, 0.9], [0.05, 0.24, 0.75]] as const) spike(t, q(x, y + 0.13), q(x, y - 0.13), q(x - 0.26 * s, y + 0.12 * s), 0.09, GILT);
  const K = 1.35, HX = (x: number) => X + 0.24 + (x - 0.24) * K, HY = (y: number) => Y + 1.86 + (y - 1.86) * K;
  // the head: skull and brow, the long upper jaw turned up at the nose, the lower jaw dropped open
  const head = (pts: readonly (readonly [number, number, number, number])[], c: RGB, e: RGB) => board(t, pts.map(([x, y, d, w]): Carved => [HX(x), HY(y), d * K, w * K]), c, e);
  head([[0.06, 1.94, 0.2, 0.16], [0.24, 1.98, 0.42, 0.3], [0.48, 2.0, 0.4, 0.32], [0.68, 1.99, 0.26, 0.25], [0.98, 1.97, 0.2, 0.2], [1.2, 2.02, 0.2, 0.19], [1.32, 2.1, 0.1, 0.12]], TARRED, GILT);
  head([[0.36, 1.8, 0.16, 0.2], [0.62, 1.68, 0.14, 0.18], [0.9, 1.6, 0.11, 0.15], [1.08, 1.61, 0.07, 0.1]], TARRED, GILT);
  head([[0.5, 1.8, 0.05, 0.1], [0.8, 1.76, 0.045, 0.09], [1.02, 1.8, 0.03, 0.05]], BLOOD, BLOOD); // the tongue
  for (const z of [-0.075, 0.075]) for (const x of [0.76, 0.92, 1.08]) { const up = 1.89 + (x > 1 ? 0.02 : 0); t.tri([HX(x - 0.04), HY(up), z * K], [HX(x + 0.04), HY(up), z * K], [HX(x), HY(up - 0.12), z * K], BONE); }
  for (const z of [-0.065, 0.065]) for (const x of [0.7, 0.86, 1.0]) t.tri([HX(x - 0.035), HY(1.68), z * K], [HX(x + 0.035), HY(1.66), z * K], [HX(x), HY(1.77), z * K], BONE);
  for (const sg of [-1, 1]) {
    t.ellipsoid(HX(0.56), HY(2.06), sg * 0.145 * K, 0.065 * K, 0.055 * K, 0.04 * K, 0, 6, () => BONE); t.ellipsoid(HX(0.575), HY(2.06), sg * 0.17 * K, 0.03 * K, 0.035 * K, 0.025 * K, 0, 6, () => C.black);
    rod(t, [HX(0.42), HY(2.17), sg * 0.13 * K], [HX(0.72), HY(2.1), sg * 0.14 * K], 0.035 * K, GILT); // the brow
    t.ellipsoid(HX(1.22), HY(2.08), sg * 0.09 * K, 0.04 * K, 0.03 * K, 0.025 * K, 0, 6, () => C.black); // the nostril
    // the ears, swept back
    t.tube([HX(0.3), HY(2.1), sg * 0.12 * K], [HX(0.02), HY(2.3), sg * 0.2 * K], 0.07 * K, 0.045 * K, 5, GILT_D); t.tube([HX(0.02), HY(2.3), sg * 0.2 * K], [HX(-0.24), HY(2.36), sg * 0.21 * K], 0.045 * K, 0.01, 5, GILT);
  }
  // the tail
  const s = hullPt(f, -1, 1, 0), at = (x: number, y: number, d: number, w: number): Carved => [s[0] - x, s[1] + y, d, w];
  board(t, [at(-0.1, -0.4, 0.36, 0.24), at(0.2, 0.2, 0.34, 0.24), at(0.36, 0.75, 0.3, 0.21), at(0.34, 1.3, 0.26, 0.16), at(0.12, 1.72, 0.23, 0.15), at(-0.22, 1.88, 0.2, 0.14), at(-0.5, 1.7, 0.18, 0.13), at(-0.52, 1.4, 0.15, 0.12), at(-0.3, 1.26, 0.12, 0.11), at(-0.14, 1.4, 0.09, 0.1)], TARRED, GILT);
  for (const [x, y, r] of [[0.52, 0.8, 1], [0.48, 1.3, 1], [0.3, 1.78, 0.9]] as const) spike(t, [s[0] - x, s[1] + y - 0.13], [s[0] - x + 0.03, s[1] + y + 0.13], [s[0] - x - 0.24 * r, s[1] + y + 0.12], 0.08, GILT);
}

// ── what they have in common ──

/** the steering oar on the starboard quarter: its blade in the water, its stock up past the rail, and the tiller in from it */
function steeringOar(t: Tris, f: HullForm, x: number, k: number, hand: V3) {
  const y = sheerAt(f, x / f.L), z = halfAt(f, x, y) + 0.09 * k, head: V3 = [x + 0.06 * k, y + 0.42 * k, z], low: V3 = [x - 0.2 * k, -0.15, z + 0.03];
  t.tube(low, head, 0.055 * k, 0.05 * k, 6, PINE_D);
  const b0 = low, b1: V3 = [x - 0.42 * k, -f.keel - 0.25 * k, z + 0.04], d = 0.2 * k;
  t.quad([b0[0] + d * 0.4, b0[1] + 0.2, b0[2] - 0.02], [b0[0] - d, b0[1], b0[2] - 0.02], [b1[0] - d, b1[1], b1[2] - 0.02], [b1[0] + d, b1[1] + 0.05, b1[2] - 0.02], PINE_D);
  t.quad([b0[0] + d * 0.4, b0[1] + 0.2, b0[2] + 0.02], [b0[0] - d, b0[1], b0[2] + 0.02], [b1[0] - d, b1[1], b1[2] + 0.02], [b1[0] + d, b1[1] + 0.05, b1[2] + 0.02], PINE);
  t.box(x - 0.1 * k, y - 0.2 * k, z - 0.12 * k, x + 0.12 * k, y - 0.06 * k, z + 0.07 * k, HIDE); // the withy that holds it to the side
  rod(t, [head[0], hand[1], head[2]], hand, 0.026 * k, PINE);
}
/** boards under the floor out to the planking, so no bare bottom shows past the floor's ends */
function ceiling(t: Tris, f: HullForm, x0: number, x1: number, y: number) {
  const n = Math.ceil((x1 - x0) / 0.45);
  for (let i = 0; i < n; i++) { const a = x0 + ((x1 - x0) * i) / n, c = x0 + ((x1 - x0) * (i + 1)) / n, p = innerAt(f, a, y) + 0.05, q = innerAt(f, c, y) + 0.05; if (Math.min(p, q) > 0.12) t.quad([a, y - 0.012, -p], [c, y - 0.012, -q], [c, y - 0.012, q], [a, y - 0.012, p], C.insideD); }
}
const mastStep = (t: Tris, f: HullForm, solids: Solid[], r: number) => { for (const m of f.masts) { t.box(m.x - 0.45 - r, f.floor, -0.16 - r, m.x + 0.45 + r, f.floor + 0.12, 0.16 + r, C.oakD); solids.push({ x0: m.x - r - 0.02, y0: f.floor - 0.1, z0: -r - 0.02, x1: m.x + r + 0.02, y1: f.floor + 3, z1: r + 0.02 }); } };
/** oars laid along both sides, in crutches under the rail */
function oars(t: Tris, f: HullForm, x0: number, x1: number, y: number, n: number) {
  for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
    const h = y + i * 0.075, z = (x: number) => sg * (innerAt(f, x, h) - 0.06), lap = i * 0.12;
    rod(t, [x0 + lap, h, z(x0)], [x1 - 0.7 + lap, h, z(x1 - 0.7)], 0.024, i % 2 ? PINE : C.oakL);
    rod(t, [x1 - 0.7 + lap, h, z(x1 - 0.7)], [x1 + lap, h, z(x1)], 0.042, i % 2 ? PINE_D : PINE);
  }
}

// ── the færing ──

const FAERING: HullForm = {
  id: "faering", L: 3.25, B: 0.92, keel: 0.4, sheer: 0.5, rise: 0.42, riseAft: 0.95, rakeF: 0.2, rakeA: 0.18, transom: 0,
  pf: 2.1, pa: 2.1, flat: 0.3, tumble: 0, strakes: 6, clinker: true, stations: 22, floor: -0.2, deck: null, rail: 0, th: 0.03,
  rig: "square", masts: [{ x: 0.35, top: 4.3 }], sails: [{ kind: "square", x: 0.35, yard: 3.95, foot: 1.25, w: 1.35, emblem: true }],
  helm: { eye: [-1.75, 1.14, 0], bench: 0.4, hand: [-2.0, 0.55, 0.05] }, top: 4.2, point: 0.85, stiff: 0.9, rode: 16,
  own: { trim: "#7a5636", bottom: "#4f3a2b", sail: "tan", mast: 0.055, carve: 0.5, size: 0.7, heel: 1.1,
    fit(t, f, _solids, b) {
      const F = f.floor;
      ribs(t, f, -2.3, 2.4, 0.55, F, f.sheer - 0.04); planks(t, f, F, -2.35, 2.35, [], [C.inside, C.insideD], 0.03); ceiling(t, f, -2.5, 2.5, F);
      for (const x of [-1.75, -0.6, 0.35, 1.55]) { const w = innerAt(f, x, 0.13); t.box(x - 0.14, 0.12, -w, x + 0.14, 0.16, w, PINE); b.fittings.push({ x0: x - 0.14, y0: 0.12, z0: -w, x1: x + 0.14, y1: 0.16, z1: w }); }
      // the oar crooks on each gunwale (keiper), and the oars lying in her
      for (const sg of [-1, 1]) for (const x of [-0.95, 1.1]) { const w = halfAt(f, x, f.sheer); rod(t, [x - 0.18, f.sheer + 0.02, sg * (w - 0.01)], [x + 0.12, f.sheer + 0.03, sg * (w - 0.01)], 0.028, PINE_D); rod(t, [x + 0.1, f.sheer + 0.02, sg * (w - 0.01)], [x - 0.02, f.sheer + 0.17, sg * (w - 0.01)], 0.024, PINE_D); }
      oars(t, f, -1.4, 1.5, 0.2, 2);
      for (const e of [1, -1] as const) curl(t, f, e, 0.55, PINE_D, PINE);
      steeringOar(t, f, -2.35, 0.7, f.helm.hand);
      // a bailer and a line on its frame
      t.box(-1.2, F, 0.12, -0.95, F + 0.1, 0.32, C.oakL); t.cylinder("y", 2.0, F + 0.05, 0, 0.17, 0.1, 8, C.rope, C.ropeD);
      b.holdSlots = [[0.95, F, 0]]; b.cathead = [f.L * 0.9, sheerAt(f, 0.9) + 0.02, 0.14]; b.stand = () => F;
    } },
};

// ── the knarr ──

const END = 0.98, FORE = 3.55, AFT = -3.3;
const KNARR: HullForm = {
  id: "knarr", L: 7.1, B: 2.2, keel: 0.9, sheer: 1.55, rise: 1.15, riseAft: 0.95, rakeF: 0.24, rakeA: 0.2, transom: 0,
  pf: 2.5, pa: 2.5, flat: 0.65, tumble: 0, strakes: 9, clinker: true, stations: 32, floor: 0.32, deck: null, rail: 0, th: 0.06,
  rig: "square", masts: [{ x: 0.25, top: 10.2 }], sails: [{ kind: "square", x: 0.25, yard: 9.4, foot: 3.3, w: 3.7, emblem: true }],
  helm: { eye: [-4.7, END + 1.42, 0], bench: END - 0.32 + 0.4, hand: [-5.1, END + 0.85, 0.06] }, top: 5, point: 0.95, stiff: 1.15, rode: 45,
  own: { trim: "#6b4a2f", bottom: "#33271f", sail: "ochre", mast: 0.15, carve: 1.1, size: 1.9, heel: 0.75,
    fit(t, f, solids, b) {
      const F = f.floor, rim = (x: number) => sheerAt(f, x / f.L);
      ribs(t, f, AFT + 0.2, FORE - 0.2, 0.6, F, f.sheer - 0.06); planks(t, f, F, AFT, FORE, [], [C.deck, C.deckB], 0.04); ceiling(t, f, AFT - 0.1, FORE + 0.1, F);
      // the half decks, a bulkhead of boards under each, and a step up to it
      for (const [x, end, out] of [[FORE, f.L * 0.92, 1], [AFT, -f.L * 0.92, -1]] as const) {
        planks(t, f, END, Math.min(x, end), Math.max(x, end), [], [C.deck, C.deckB], 0.05);
        const w = innerAt(f, x, END), n = 10, wide = Math.max(innerAt(f, x, END), innerAt(f, x, F)) + 0.1;
        for (let i = 0; i < n; i++) { const p = -w + (2 * w * i) / n, r = -w + (2 * w * (i + 1)) / n; t.box(Math.min(x + out * 0.01, x + out * 0.05), F, p + 0.005, Math.max(x + out * 0.01, x + out * 0.05), END - 0.055, r - 0.005, i % 2 ? PINE : PINE_D); }
        solids.push({ x0: Math.min(x, out * (f.L + 0.3)), y0: F - 0.1, z0: -wide, x1: Math.max(x, out * (f.L + 0.3)), y1: END, z1: wide });
        const a = x - out * 0.42; t.box(Math.min(x, a), F, -0.42, Math.max(x, a), F + 0.33, 0.42, PINE_D, PINE); solids.push({ x0: Math.min(x, a), y0: F - 0.1, z0: -0.42, x1: Math.max(x, a), y1: F + 0.33, z1: 0.42 });
      }
      mastStep(t, f, solids, 0.15);
      // the great cross beam by the mast, its ends out through the planking
      { const x = -0.45, y = rim(x) - 0.16, w = halfAt(f, x, y) + 0.12; void y; for (const sg of [-1, 1]) t.box(x - 0.11, y - 0.1, sg > 0 ? w - 0.3 : -w, x + 0.11, y + 0.1, sg > 0 ? w : -w + 0.3, C.oakD); }
      oars(t, f, -2.6, 2.2, F + 0.92, 2);
      // aft: the helmsman's bench; forward: a coil and the water cask
      t.box(-5.0, END, -0.7, -4.45, END + 0.4, 0.7, PINE_D, PINE); solids.push({ x0: -5.0, y0: END - 0.1, z0: -0.7, x1: -4.45, y1: END + 0.4, z1: 0.7 });
      t.cylinder("y", 5.2, END + 0.07, 0, 0.27, 0.14, 10, C.rope, C.ropeD); t.cylinder("y", 4.05, END + 0.3, -0.85, 0.24, 0.6, 9, C.oakL, C.oakD); for (const y of [0.12, 0.48]) t.cylinder("y", 4.05, END + y, -0.85, 0.25, 0.05, 9, C.iron);
      solids.push({ x0: 3.8, y0: END - 0.1, z0: -1.1, x1: 4.3, y1: END + 0.6, z1: -0.6 });
      for (const e of [1, -1] as const) curl(t, f, e, 1.05, PINE_D, GILT_D);
      steeringOar(t, f, -5.35, 1.15, f.helm.hand);
      b.holdSlots = [[-2.3, F, 0.95], [-2.3, F, -0.95], [-1.3, F, 0.95], [-1.3, F, -0.95], [1.3, F, 0.95], [1.3, F, -0.95], [2.3, F, 0.85], [2.3, F, -0.85], [1.8, F, 0], [-1.8, F, 0]];
      b.crew = [{ x: 4.6, y: END, z: 0.45, yaw: 0.5 }, { x: -3.8, y: END, z: -0.7, yaw: -0.6 }];
      b.cathead = [f.L * 0.86, rim(f.L * 0.86) + 0.05, 0.72];
      b.stand = (x) => (x > FORE - 0.05 || x < AFT + 0.05 ? END + (x > -5.1 && x < -4.35 ? 0.4 : 0) : F);
    } },
};

// ── the longship ──

const CHESTS = [-3.9, -2.8, -1.7, 1.5, 2.6, 3.7];
const LONGSHIP: HullForm = {
  id: "longship", L: 8.9, B: 1.72, keel: 0.62, sheer: 1.02, rise: 1.2, riseAft: 0.95, rakeF: 0.22, rakeA: 0.2, transom: 0,
  pf: 2.2, pa: 2.2, flat: 0.6, tumble: 0, strakes: 8, clinker: true, stations: 36, floor: 0.14, deck: null, rail: 0, th: 0.05,
  rig: "square", masts: [{ x: 0.1, top: 9.6 }], sails: [{ kind: "square", x: 0.1, yard: 8.8, foot: 2.75, w: 3.9, emblem: false }],
  helm: { eye: [-5.75, 1.56, 0], bench: 0.4, hand: [-6.15, 0.95, 0.05] }, top: 7, point: 0.85, stiff: 1.2, rode: 60,
  own: { trim: "#c89a3c", bottom: "#2b211b", sail: "stripes", striped: true, mast: 0.13, carve: 1.15, size: 2.4, heel: 0.7, head: dragon,
    fit(t, f, solids, b, _main, trim) {
      const F = f.floor, rim = (x: number) => sheerAt(f, x / f.L);
      ribs(t, f, -6.6, 6.6, 0.6, F, f.sheer - 0.05); planks(t, f, F, -7.0, 7.0, [], [C.deck, C.deckB], 0.04); ceiling(t, f, -7.1, 7.1, F);
      mastStep(t, f, solids, 0.13);
      { t.box(-0.95, F, -0.2, 1.1, F + 0.2, 0.2, C.oakD); solids.push({ x0: -0.95, y0: F - 0.1, z0: -0.2, x1: 1.1, y1: F + 0.2, z1: 0.2 }); } // the mast fish: a carved block that holds the mast's foot
      // the shields, overlapping along the rail, a boss on each
      for (const sg of [-1, 1]) for (let i = 0; i < 13; i++) {
        const x = -4.8 + i * 0.8, y = rim(x) - 0.06, at = (d: number) => halfAt(f, x + d, y - 0.12), z = at(0) + 0.075 + (i % 2) * 0.02, sl = (at(0.2) - at(-0.2)) / 0.4, l = Math.hypot(1, sl), R = 0.44, n = 10, [c0, c1] = SHIELDS[(i + (sg > 0 ? 0 : 2)) % 4]!;
        const P = (a: number, r: number, o: number): V3 => [x + (Math.cos(a) * r - sl * o) / l, y + Math.sin(a) * r, sg * (z + (Math.cos(a) * r * sl + o) / l)];
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2, c = ((k + 1) / n) * Math.PI * 2; t.tri(P(0, 0, 0.05), P(a, R, 0.03), P(c, R, 0.03), k % 5 < 2 || (k % 5 === 2 && k < 5) ? c0 : c1); t.quad(P(a, R, 0.03), P(c, R, 0.03), P(c, R, -0.01), P(a, R, -0.01), C.iron); t.tri(P(0, 0, -0.01), P(a, R, -0.01), P(c, R, -0.01), PINE); }
        t.ellipsoid(...P(0, 0, 0.05), 0.1, 0.1, 0.07, 0, 6, () => hex("#8f9494"));
      }
      // a rail the shields hang from
      for (const sg of [-1, 1]) for (let i = 0; i < 13; i++) { const x = -5.2 + i * 0.8, z = (q: number) => sg * (halfAt(f, q, rim(q)) - 0.02); rod(t, [x, rim(x) + 0.05, z(x)], [x + 0.8, rim(x + 0.8) + 0.05, z(x + 0.8)], 0.035, trim); }
      // the sea chests: the crew's own, to keep things in and to row from
      for (const x of CHESTS) for (const sg of [-1, 1]) {
        const w = Math.min(innerAt(f, x - 0.32, F + 0.05), innerAt(f, x + 0.32, F + 0.05)) - 0.02, z0 = sg > 0 ? w - 0.4 : -w, z1 = sg > 0 ? w : -w + 0.4;
        t.box(x - 0.32, F, z0, x + 0.32, F + 0.3, z1, PINE_D); t.box(x - 0.35, F + 0.3, z0 - 0.02, x + 0.35, F + 0.36, z1 + 0.02, PINE); for (const d of [-0.2, 0.2]) t.box(x + d - 0.025, F + 0.02, z0 - 0.012, x + d + 0.025, F + 0.37, z1 + 0.012, C.iron);
        b.fittings.push({ x0: x - 0.35, y0: F, z0, x1: x + 0.35, y1: F + 0.36, z1 }); solids.push({ x0: x - 0.35, y0: F - 0.1, z0: sg > 0 ? z0 : -2, x1: x + 0.35, y1: F + 0.36, z1: sg > 0 ? 2 : z1 });
      }
      oars(t, f, -4.4, 3.4, F + 0.6, 3);
      // the two live tubs forward: hooped staves, sea water, some of the catch in it
      for (const [x, z] of [[4.75, -0.42], [5.25, 0.36]] as const) {
        t.cylinder("y", x, F + 0.26, z, 0.4, 0.52, 12, C.oakL, WATER); for (const y of [0.1, 0.4]) t.cylinder("y", x, F + y, z, 0.415, 0.05, 12, C.iron);
        t.cylinder("y", x, F + 0.525, z, 0.36, 0.012, 12, WATER); t.ellipsoid(x + 0.05, F + 0.535, z - 0.08, 0.17, 0.025, 0.05, 0.5, 6, () => FISH); t.ellipsoid(x - 0.1, F + 0.535, z + 0.12, 0.14, 0.025, 0.045, -0.7, 6, () => FISH);
        const tub = { x0: x - 0.38, y0: F - 0.1, z0: z - 0.38, x1: x + 0.38, y1: F + 0.53, z1: z + 0.38 }; solids.push(tub); b.wells.push(tub);
      }
      // aft: the net in a heap with its floats, and the helmsman's bench
      for (const [x, z, r, h] of [[-4.75, 0.42, 0.36, 0.24], [-4.9, 0.1, 0.3, 0.18]] as const) t.ellipsoid(x, F + h * 0.4, z, r, h, r * 0.85, 0.3, 9, (lat, lon) => ((Math.floor(lat * 9) + Math.floor(lon * 14)) % 2 ? HIDE : hex("#6f5a40")));
      for (let i = 0; i < 6; i++) { const a = i * 1.05; t.ellipsoid(-4.78 + Math.cos(a) * 0.3, F + 0.2 - (i % 3) * 0.03, 0.36 + Math.sin(a) * 0.24, 0.06, 0.045, 0.045, a, 6, () => hex("#d9b277")); }
      solids.push({ x0: -5.2, y0: F - 0.1, z0: -0.15, x1: -4.4, y1: F + 0.24, z1: 0.75 });
      { const w = Math.min(innerAt(f, -6.05, F + 0.2), 0.75); t.box(-6.05, F, -w, -5.5, F + 0.4, w, PINE_D, PINE); solids.push({ x0: -6.05, y0: F - 0.1, z0: -w, x1: -5.5, y1: F + 0.4, z1: w }); }
      steeringOar(t, f, -6.35, 1.15, f.helm.hand);
      b.holdSlots = [[-3.6, F, 0], [-2.7, F, 0], [-1.8, F, 0], [1.8, F, 0], [2.7, F, 0], [3.6, F, 0], [0.55, F, 0.75], [0.55, F, -0.75]];
      b.crew = [{ x: 6.1, y: F, z: 0, yaw: 0.2 }, { x: -0.55, y: F, z: -0.85, yaw: -0.5 }];
      b.cathead = [f.L * 0.84, rim(f.L * 0.84) + 0.05, 0.62];
      b.stand = (x) => F + (Math.abs(x) < 4.3 ? 0.36 : x < -5.4 && x > -6.15 ? 0.4 : 0);
    } },
};

export const NORSE: BoatClass[] = [
  { id: "faering", name: "Færing", icon: "🛶", blurb: "A four-oared fjord boat with a little square sail: quick, shallow and yours to sail alone · fish bite a little sooner · room for about 10 crates, 1 animal", price: 80, len: 6.5, dock: 1, rig: "sail", scale: 1.4, seaworthy: 1, crates: 1, deckCrates: 0, beasts: 1, crew: 0, solo: true, decked: false, paint: hex("#a87b50"), bites: 0.8, trade: "fish" },
  { id: "knarr", name: "Knarr", icon: "⛵", blurb: "The Norse ocean trader: broad and deep, an open hold between two half decks: room for about 150 crates, 6 animals · holds her own in Rán's deep · one of you can sail her", price: 1150, len: 14.2, dock: 3, rig: "sail", scale: 3, seaworthy: 3, crates: 10, deckCrates: 0, beasts: 6, crew: 0, decked: false, paint: hex("#8a6443"), bites: 0.75, trade: "cargo" },
  { id: "longship", name: "Longship", icon: "🐉", blurb: "A dragon at the bow and shields along the rail: the fastest thing afloat, a great net for 60 fish, tubs that keep the catch alive · holds her own in Rán's deep · room for about 145 crates, 2 animals · needs 2 hands", price: 2400, len: 17.8, dock: 3, rig: "sail", scale: 3.4, seaworthy: 3, crates: 6, deckCrates: 0, beasts: 2, crew: 2, decked: false, paint: hex("#6d4a31"), bites: 0.5, trade: "fish", net: { cap: 60, rate: 0.55 }, well: 60 },
];
/** put them in with the rest, each before the next dearer one */
export function norseBoats() {
  Object.assign(FORMS, { faering: FAERING, knarr: KNARR, longship: LONGSHIP });
  for (const c of NORSE) if (!FLEET.some((o) => o.id === c.id)) FLEET.push(c);
}
