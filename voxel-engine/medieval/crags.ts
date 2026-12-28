/**
 * The trolls' crags, west of the river: a gorge in the hills past the Saltwick road, and at the back of it their den, built the
 * way a giant's child would build one: great stones set on end, and greater ones laid across them. Every stone rests on another.
 *
 * The way in leaves the Saltwick road by a warning board, and turns from a road into a trodden track where carters stop going.
 * At the gorge's mouth lies the toll stone. What goes on here after dark is trolls.ts.
 *
 * The country round it is wild: unlike a town (towns.ts `Site.wild`), beasts come here, fires may be laid, and the cliffs stay as they lie.
 */
import type { Placement } from "../voxelcore";
import { Tris, hex, noise, rng, type Part } from "../farm/farm-scene";
import { Flats, KindList, Paths, inR, rect, type P2, type Rect, type RGB } from "../island/chain/kit";
import { M, built, pick } from "./kit";
import { CRAG, boulder } from "./giant";
import { E, within, type Post } from "./plan";
import { PATHS } from "./town";
import type { Site } from "./towns";

type V3 = [number, number, number];
/** the floor of the gorge before the den, and the den: its door faces the gorge (+x), 14 m wide and 16 deep */
export const FLOOR = 17.4;
export const YARD: Rect = { x0: -1367, z0: 912, x1: -1349, z1: 960 };
export const DEN: Post & { hx: number; hz: number } = { x: -1375, z: 934, yaw: E, hx: 7, hz: 8 };
/** the doorway: half as wide as this, and this high; the stone that shuts it, and where it rolls to (in the den's own x) */
export const DOOR = { half: 2.7, high: 4.7, r: 3.0, thick: 0.7, z: 8.55, open: 5.9 };
/** in the den's own space: the fire and its cauldron, the hoard, the bones */
export const FIRE: P2 = [0, 0], HOARD: P2 = [3.9, -5.6], BONES: P2 = [-4.2, -5.4];
const at = (l: P2) => within(DEN, l[0], l[1]);
export const FIRE_AT = at([0, 1.15]), POT_AT = at(FIRE), HOARD_AT = at(HOARD), BONES_AT = at(BONES), KETTLE_AT = at([-4.3, 0.6]);
/** the toll stone at the gorge's mouth, and the warning board where the track leaves the Saltwick road */
export const TOLL: Post = { x: -1321, z: 978.5, yaw: 0.5 }, WARNING: Post = { x: -1024, z: 959.5, yaw: E };
/** the ground the trolls keep to: nothing of them is ever outside it */
export const TROLL_LAND = { x: -1325, z: 940, r: 165 };
/** the way through the gorge, from its north end to the open ground before its mouth; the den opens off the point `HOME` */
export const WAY: readonly P2[] = [[-1355, 812], [-1351, 832], [-1351, 856], [-1351, 880], [-1356, 904], [-1358, 934], [-1357, 957], [-1347, 976], [-1325, 982.5], [-1308, 983], [-1292, 990], [-1264, 1001]];
export const HOME = 5;

// a road as far as carters dare, then only what feet have trodden
PATHS.add([[-1012, 956], [-1030, 964], [-1048, 975], [-1080, 985], [-1112, 985], [-1148, 990], [-1175, 995], [-1200, 999]], 1.3);
const TRACK = new Paths();
TRACK.add([[-1200, 999], [-1235, 1006], [-1260, 1004], [-1292, 990], [-1308, 983.5], [-1322, 982.5], [-1346, 976], [-1357, 958], [-1358, 940]], 1.5); TRACK.add([[-1358, 934], [-1367, 934]], 1.8); TRACK.add([[-1358, 940], [-1356, 904], [-1351, 880], [-1351, 850], [-1355, 812]], 0.9);
const TROD: readonly RGB[] = [hex("#7a6a50"), hex("#8a7a5c"), hex("#6c5e48")], DIRT: readonly RGB[] = [hex("#6e665a"), hex("#7d7466"), hex("#5f584e"), hex("#746a58")];
const INNER = rect(DEN.x, DEN.z, DEN.hz, DEN.hx), PAD = rect(TOLL.x, TOLL.z, 2.2, 2.2);
const FLATS = new Flats(2);
export const CRAGS: Site = {
  id: "crags", wild: true, craggy: true, bounds: { x0: -1400, z0: 800, x1: -1196, z1: 1030 }, streets: rect(DEN.x, DEN.z, 0, 0), flats: FLATS,
  level(h) { FLATS.add(INNER, FLOOR, 0.3); FLATS.add(YARD, FLOOR, 0.6); FLATS.add(PAD, h(TOLL.x, TOLL.z), 0.2); },
  color(x, z, wide) {
    if (inR(x, z, INNER, 0.3)) return DIRT[Math.floor(noise(x * 0.7, z * 0.7, 91) * 3.99)]!;
    const d = TRACK.dist(x, z) - wide; if (d < (noise(x * 0.5, z * 0.5, 92) - 0.3) * 0.9) return TROD[Math.floor(noise(x * 0.9, z * 0.9, 93) * 2.99)]!;
    return inR(x, z, YARD, -0.5) && noise(x * 0.22, z * 0.22, 94) > 0.42 ? DIRT[Math.floor(noise(x * 0.6, z * 0.6, 95) * 3.99)]! : null;
  },
  keeps: (x, z, m) => inR(x, z, YARD, m) || inR(x, z, INNER, m + 1) || inR(x, z, PAD, m) || TRACK.dist(x, z) < m + 0.6,
  kinds(h) {
    const K = new KindList(), on = (o: Post, y: number): Placement => ({ x: o.x, y, z: o.z, yaw: o.yaw, scale: 1 }), put = (l: P2): Placement => { const [x, z] = at(l); return on({ x, z, yaw: DEN.yaw }, FLOOR); };
    K.add("troll-den", () => den(), [on(DEN, FLOOR)]);
    K.add("troll-cauldron", () => cauldron(), [put(FIRE)]); K.add("troll-hoard", () => hoard(), [put(HOARD)]); K.add("troll-bones", () => bones(), [put(BONES)]);
    K.add("toll-stone", () => tollStone(), [on(TOLL, h(TOLL.x, TOLL.z))]); K.add("troll-warning", () => warning(), [on(WARNING, h(WARNING.x, WARNING.z))]);
    return K.list;
  },
};

/** a great stone as it came out of the hill: eight-sided, broken at its edges, no two faces quite the same grey */
function rough(t: Tris, c: V3, h: V3, r: () => number, col: RGB, up: "y" | "flat" = "y") {
  const n = 8, rows = up === "y" ? [[-1, 0.96], [-0.3, 1], [0.45, 0.95], [0.86, 0.82], [1, 0.52]] : [[-1, 0.9], [-0.45, 1], [0.35, 1], [1, 0.88]], tint = (): RGB => { const k = 0.86 + r() * 0.26; return [col[0] * k, col[1] * k, col[2] * k]; };
  const lean = (r() - 0.5) * 0.08, ring = rows.map(([y, q], j) => Array.from({ length: n }, (_, i): V3 => {
    const a = ((i + 0.5) / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), e = up === "y" ? 0.72 : 0.5, b = 1 - r() * (j ? 0.1 : 0.04), w = q! * b; // (nearer a box than an egg, and chipped)
    return [c[0] + Math.sign(ca) * Math.abs(ca) ** e * h[0] * w * 1.03 + lean * h[1] * y!, c[1] + (y! + (j > 1 && j < rows.length - (up === "y" ? 0 : 1) ? (r() - 0.5) * 0.12 : 0)) * h[1], c[2] + Math.sign(sa) * Math.abs(sa) ** e * h[2] * w * 1.03];
  }));
  for (let j = 1; j < ring.length; j++) for (let i = 0; i < n; i++) { const a = ring[j - 1]![i]!, b = ring[j - 1]![(i + 1) % n]!, d = ring[j]![i]!, e = ring[j]![(i + 1) % n]!; if (r() < 0.5) { t.tri(a, d, b, tint()); t.tri(b, d, e, tint()); } else { t.tri(a, e, b, tint()); t.tri(a, d, e, tint()); } }
  for (const [q, out] of [[ring[0]!, false], [ring[ring.length - 1]!, true]] as const) { const m: V3 = [0, 0, 0]; for (const v of q) for (let k = 0; k < 3; k++) m[k]! += v[k]! / n; for (let i = 0; i < n; i++) { const a = q[i]!, b = q[(i + 1) % n]!; if (out) t.tri(m, b, a, tint()); else t.tri(m, a, b, tint()); } }
}

/** how high the walls and pillars stand, and the pillars' places: each under the joint between two roof stones */
const TOP = 5.7, PILLARS: readonly P2[] = [[-2.7, -2.67], [2.7, -2.67], [-2.7, 2.67], [2.7, 2.67]];
/** the den: walls of standing stones on three sides, a doorway of three great ones, four pillars, and a roof of slabs across them all */
function den(): Part[] {
  const r = rng(917), t = new Tris(2, true), { hx, hz } = DEN;
  /** stones on end along a wall, from a to b, their inner face about `n`: each comes up to the roof, or a little into it */
  const row = (a: number, b: number, n: number, side: "x" | "z", out: number) => {
    for (let p = a; p < b - 0.1;) {
      let w = 1.7 + r() * 1.2; if (b - p - w < 1.2) w = b - p; const th = 0.5 + r() * 0.2, mid = p + w / 2, y = TOP / 2 - 0.35 + r() * 0.1, c: V3 = side === "x" ? [n + out * th, y, mid] : [mid, y, n + out * th];
      rough(t, c, side === "x" ? [th, TOP / 2 + 0.6, w / 2 + 0.16] : [w / 2 + 0.16, TOP / 2 + 0.6, th], r, pick(r, CRAG)); p += w;
    }
  };
  row(-hz, hz - 0.4, -hx + 1.0, "x", -1); row(-hz, hz - 0.4, hx - 1.0, "x", 1); row(-hx + 0.9, hx - 0.9, -hz + 1.0, "z", -1);
  // the doorway: two jambs, a stone across them, and what stops the draught on either side
  for (const e of [-1, 1]) { rough(t, [e * (DOOR.half + 0.8), DOOR.high / 2 - 0.3, hz - 0.7], [0.85, DOOR.high / 2 + 0.5, 0.7], r, CRAG[0]!); rough(t, [e * 5.5, TOP / 2 - 0.3, hz - 0.75], [1.35, TOP / 2 + 0.6, 0.55], r, pick(r, CRAG)); }
  rough(t, [0, (DOOR.high + TOP) / 2 + 0.05, hz - 0.65], [DOOR.half + 2.2, (TOP - DOOR.high) / 2 + 0.25, 0.85], r, CRAG[2]!, "flat");
  for (const [x, z] of PILLARS) { rough(t, [x, 0.2, z], [1.0, 0.6, 1.0], r, CRAG[1]!, "flat"); rough(t, [x, TOP / 2 + 0.2, z], [0.72, TOP / 2 + 0.3, 0.72], r, pick(r, CRAG)); }
  // the roof: three rows of slabs, meeting over the pillars; the middle row stands apart, to let the smoke out
  for (const z of [-5.4, 0, 5.4]) for (const e of [-1, 1]) {
    const x0 = z ? -0.15 : 1.05, w = (hx + 0.7 - x0) / 2, h = 0.6 + r() * 0.22;
    rough(t, [e * (x0 + w), TOP + h - 0.04, z], [w + 0.12, h, 2.85], r, pick(r, CRAG), "flat");
    // what fell on it and stayed, and moss where the rain lies
    for (let k = 0; k < 3; k++) { const s = 0.5 + r() * 0.9; rough(t, [e * (x0 + 1 + r() * (2 * w - 2)), TOP + 2 * h + s * 0.28, z + (r() - 0.5) * 3.4], [s, s * 0.6, s * 0.85], r, pick(r, CRAG)); }
    for (let k = 0; k < 2; k++) { const m = 0.8 + r() * 0.9; rough(t, [e * (x0 + w + (r() - 0.5) * 3), TOP + 2 * h, z + (r() - 0.5) * 3], [m, 0.14, m * 0.8], r, r() < 0.5 ? hex("#5f7a38") : hex("#4f6a32"), "flat"); }
  }
  // rubble banked up against it outside, so it looks grown there
  for (let k = 0; k < 12; k++) { const e = k % 2 ? 1 : -1, s = 0.6 + r() * 0.8; rough(t, [e * (hx + 0.6 + r() * 0.6), s * 0.3, -hz + 1 + (k / 12) * (2 * hz - 1)], [s, s * 0.8, s], r, pick(r, CRAG)); }
  // the groove the door stone rolls in
  t.box(-DOOR.half - 0.6, -0.5, DOOR.z - 0.45, DOOR.open + DOOR.r, 0.04, DOOR.z + 0.45, CRAG[4]!);
  return built(t);
}
/** the stone that shuts the den, its middle at the origin: it rolls along x */
export function doorStone(): number[] {
  const t = new Tris(2, true), n = 11, d = DOOR.thick / 2, r = rng(921), ring = Array.from({ length: n }, (_, i): [number, number] => { const a = (i / n) * Math.PI * 2, R = DOOR.r * (0.95 + r() * 0.05); return [Math.cos(a) * R, Math.sin(a) * R]; });
  for (let i = 0; i < n; i++) {
    const a = ring[i]!, b = ring[(i + 1) % n]!, q = 0.92 + ((i * 7) % 5) * 0.035, c: RGB = [CRAG[0]![0] * q, CRAG[0]![1] * q, CRAG[0]![2] * q];
    t.tri([0, 0, d + 0.1], [a[0], a[1], d], [b[0], b[1], d], c); t.tri([0, 0, -d - 0.1], [b[0], b[1], -d], [a[0], a[1], -d], c); t.quad([a[0], a[1], -d], [b[0], b[1], -d], [b[0], b[1], d], [a[0], a[1], d], CRAG[(i + 2) % CRAG.length]!);
  }
  // a hand worn into it, bigger than yours
  for (let k = 0; k < 4; k++) t.box(-0.62 + k * 0.33, 0.35, d + 0.02, -0.42 + k * 0.33, 1.05 + (k % 3 ? 0.16 : 0), d + 0.13, CRAG[4]!); t.box(-0.62, -0.35, d + 0.02, 0.57, 0.35, d + 0.13, CRAG[4]!);
  return t.a;
}
/** the fire in the middle of the den, and the iron cauldron over it on three stones (anyone may cook in it) */
function cauldron(): Part[] {
  const r = rng(923), t = new Tris(1, true);
  for (let k = 0; k < 9; k++) { const a = (k / 9) * Math.PI * 2; boulder(t, [Math.cos(a) * 1.25, 0.12, Math.sin(a) * 1.25], 0.3, 0.24, 0.24, r, pick(r, CRAG), 0.6); }
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.4; boulder(t, [Math.cos(a) * 0.62, 0.28, Math.sin(a) * 0.62], 0.2, 0.36, 0.2, r, CRAG[4]!, 0.2); }
  for (let k = 0; k < 5; k++) { const a = k * 1.3; t.obox([Math.cos(a) * 0.35, 0.1, Math.sin(a) * 0.35], [Math.cos(a), 0.12, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)], [0.5, 0.075, 0.075], M.dark); }
  t.cylinder("y", 0, 1.0, 0, 0.68, 0.72, 12, M.iron, hex("#6a4a2a")); t.cylinder("y", 0, 1.39, 0, 0.76, 0.09, 12, M.iron, hex("#6a4a2a")); t.cylinder("y", 0, 0.62, 0, 0.5, 0.1, 12, M.iron);
  t.cylinder("y", 0, 1.41, 0, 0.62, 0.07, 12, hex("#7a5a34"), hex("#8a6a3c"));
  for (const e of [-1, 1]) t.box(e * 0.72 - 0.05, 1.1, -0.12, e * 0.72 + 0.05, 1.3, 0.12, M.iron);
  // a ladle made from a whole pan on a pole
  t.obox([0.42, 1.75, 0.2], [0.35, 0.93, 0.1], [0.93, -0.35, 0], [0, 0, 1], [0.6, 0.035, 0.035], M.oak);
  return built(t, { lights: [{ p: [0, 1.7, 0], box: [-7, -0.2, -8, 7, 5.7, 12], k: 4.6, night: true, glass: 0 }] });
}
/** what they have taken off travellers in a hundred years, in a heap */
function hoard(): Part[] {
  const r = rng(925), t = new Tris(1, true), gold = [M.gold, hex("#e8bd55"), hex("#b8862c")];
  t.cone(0, 0, 0, 1.7, 0.62, 11, gold[0]!, r); t.cone(0.7, 0, 0.7, 1.0, 0.4, 9, gold[1]!, r); t.cone(-0.9, 0, 0.4, 0.8, 0.34, 9, gold[2]!, r);
  for (let k = 0; k < 40; k++) { const a = r() * 6.3, q = 0.3 + r() * 1.5; t.cylinder("y", Math.cos(a) * q, Math.max(0.012, 0.6 * (1 - q / 1.7)), Math.sin(a) * q, 0.06, 0.025, 6, gold[k % 3]!); }
  // a chest, a cart wheel, a church candlestick, an iron-bound cask and somebody's helmet
  t.box(-1.5, 0, -1.2, -0.6, 0.5, -0.65, M.oak); t.box(-1.53, 0.5, -1.23, -0.57, 0.66, -0.62, M.oakC); for (const x of [-1.35, -0.8]) t.box(x, 0, -0.64, x + 0.07, 0.67, -0.6, M.iron);
  t.cylinder("y", 1.15, 0.42, -0.9, 0.34, 0.84, 10, M.oakC, M.plankB); for (const y of [0.18, 0.66]) t.cylinder("y", 1.15, y, -0.9, 0.36, 0.07, 10, M.iron);
  t.cylinder("y", 0.15, 0.95, -0.35, 0.05, 0.8, 7, gold[1]!); t.cylinder("y", 0.15, 1.36, -0.35, 0.15, 0.05, 8, gold[0]!); t.cylinder("y", 0.15, 0.62, -0.35, 0.17, 0.08, 8, gold[0]!);
  t.ellipsoid(-0.25, 0.62, 0.45, 0.17, 0.16, 0.19, 0.4, 8, () => M.slateC);
  t.cylinder("x", 0.95, 0.4, 0.35, 0.3, 0.08, 10, M.red, M.gold); t.ellipsoid(1.0, 0.4, 0.35, 0.06, 0.09, 0.09, 0, 7, () => M.iron);
  return built(t);
}
/** last year's suppers: horns, hides and what would not go down */
function bones(): Part[] {
  const r = rng(927), t = new Tris(1, true), bone = [hex("#e6dcc4"), hex("#d4c8ac"), hex("#c2b594")];
  t.cone(0, 0, 0, 1.4, 0.4, 9, bone[2]!, r);
  for (let k = 0; k < 26; k++) {
    const a = r() * 6.3, q = r() * 1.3, y = 0.42 * (1 - q / 1.5) + 0.06, w = r() * 6.3, tilt = (r() - 0.5) * 0.8, u: V3 = [Math.cos(w) * Math.cos(tilt), Math.sin(tilt), Math.sin(w) * Math.cos(tilt)], v: V3 = [-Math.sin(w), 0, Math.cos(w)], l = 0.16 + r() * 0.24, c = bone[k % 3]!;
    t.obox([Math.cos(a) * q, y, Math.sin(a) * q], u, v, [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], [l, 0.04, 0.04], c);
  }
  for (const [x, z, w] of [[0.3, 0.5, 0.4], [-0.6, 0.2, 2.2], [0.1, -0.6, 4]] as const) { // skulls, with their antlers on
    const c = Math.cos(w), s = Math.sin(w); t.ellipsoid(x, 0.45, z, 0.13, 0.14, 0.22, w, 7, () => bone[0]!);
    for (const e of [-1, 1]) { t.obox([x + c * e * 0.2, 0.72, z - s * e * 0.2], [c * e * 0.5, 0.86, -s * e * 0.5], [s, 0, c], [c * e * 0.86, -0.5, -s * e * 0.86], [0.26, 0.022, 0.022], M.oakC); t.obox([x + c * e * 0.36, 0.86, z - s * e * 0.36], [c * e * 0.95, 0.3, -s * e * 0.95], [s, 0, c], [c * e * 0.3, -0.95, -s * e * 0.3], [0.13, 0.018, 0.018], M.oakC); }
  }
  t.box(-1.3, 0.02, -1.0, -0.3, 0.14, -0.2, M.shingleB); t.box(-1.2, 0.14, -0.95, -0.35, 0.22, -0.25, M.shingleC);
  return built(t);
}
/** a slab across two stones with a hollow worn in it: what is owed goes in the hollow */
function tollStone(): Part[] {
  const r = rng(929), t = new Tris(2, true);
  for (const e of [-1, 1]) rough(t, [e * 0.85, 0.35, 0], [0.42, 0.7, 0.6], r, CRAG[1]!, "flat");
  rough(t, [0, 1.08, 0], [1.6, 0.2, 0.95], r, CRAG[2]!, "flat"); t.cylinder("y", 0, 1.27, 0.1, 0.44, 0.06, 9, CRAG[4]!, hex("#3f3b35"));
  for (const [x, z] of [[-0.12, 0.1], [0.1, 0.22], [0.02, -0.08]] as const) t.cylinder("y", x, 1.32, z, 0.07, 0.03, 7, M.gold);
  return built(t);
}
/** the board by the Saltwick road, put up by Serjeant Oda's people */
function warning(): Part[] {
  const t = new Tris(1, true);
  for (const x of [-0.62, 0.62]) t.box(x - 0.07, -0.4, -0.07, x + 0.07, 2.1, 0.07, M.oak);
  for (let k = 0; k < 3; k++) t.box(-0.85, 1.05 + k * 0.29, 0.07, 0.85, 1.32 + k * 0.29, 0.12, k % 2 ? M.plankB : M.plank);
  // painted on it: a big one with a club, a small one running
  const ink = hex("#2b1d15"), red = hex("#a93a2e"); t.box(-0.6, 1.2, 0.12, -0.2, 1.68, 0.135, ink); t.box(-0.5, 1.68, 0.12, -0.3, 1.82, 0.135, ink); t.box(-0.17, 1.4, 0.12, -0.11, 1.86, 0.135, red); t.box(-0.2, 1.42, 0.12, -0.05, 1.48, 0.135, ink);
  t.box(0.3, 1.22, 0.12, 0.38, 1.45, 0.135, ink); t.box(0.3, 1.47, 0.12, 0.39, 1.55, 0.135, ink); t.box(0.38, 1.36, 0.12, 0.5, 1.4, 0.135, ink);
  t.box(-0.95, 1.94, -0.12, 0.95, 2.0, 0.2, M.shingleB);
  return built(t);
}
