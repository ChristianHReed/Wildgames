/**
 * What grows wild under and between the realm's trees: bracken in the woods, heather on the heights, cotton grass on the damp
 * low ground, thistles in the meadows, cattails in the shallows of lakes and rivers. Where each grows is `plantAt` in land.ts.
 *
 * Their shapes are ProcThreeTree's (plant-shapes.ts, made by tools/plants/bake.mjs), built of single stalks like the wheat (farm/stalks.ts):
 * the sickle, the scythe and a low sword cut take each stalk off where they cross it, and the stubble grows back in a day. The
 * names start with "meadow" so that those tools know them; "meadow-green" ones hold no flowers for the bag.
 * A plant is 170 to 330 triangles close to, and one a stalk from some 27 m on.
 */
import { Tris, hex, part, rng, type Part, type Stalk } from "../farm/farm-scene";
import { PLANT_SHAPES, type PlantShape } from "./plant-shapes";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const K = {
  reedLow: hex("#5b7432"), reed: hex("#738c3e"), reedTip: hex("#93a552"), mace: hex("#6a3a20"), maceB: hex("#7a4627"), spike: hex("#a48a52"),
  bogLow: hex("#55703a"), bog: hex("#6d8a45"), cotton: hex("#f4f1e6"), cottonB: hex("#e2ddcc"),
  thistleLow: hex("#4c6b40"), thistle: hex("#64855a"), bulb: hex("#56744c"), purple: hex("#b0519c"), purpleB: hex("#c76db2"),
  heathLow: hex("#54502f"), heath: hex("#6b6a3c"), bell: hex("#b8568f"), bellB: hex("#cf78a8"), bellC: hex("#a04582"),
  fernLow: hex("#476b2b"), fern: hex("#5d8534"), fernTop: hex("#78a043"), fernTip: hex("#93b456"),
};
/** the colours that bend in the wind from the ground up */
export const STALKS: RGB[] = Object.values(K);

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const m = (l: readonly number[], i: number): V3 => [l[i]! / 1000, l[i + 1]! / 1000, l[i + 2]! / 1000];
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** level, and across the way a stalk leans */
const across = (a: V3, b: V3, w: number): V3 => { const [x, , z] = sub(b, a), l = Math.hypot(x, z); return l < 1e-4 ? [w, 0, 0] : [(-z / l) * w, 0, (x / l) * w]; };
const off = (p: V3, s: V3, k: number): V3 => [p[0] + s[0] * k, p[1] + s[1] * k, p[2] + s[2] * k];

/** a plant being built: every stalk is cut on its own */
class Bunch {
  t = new Tris(); stalks: Stalk[] = [];
  /** one stalk from `base` to `top`, and all that is drawn in `f` comes away with it */
  stalk(base: V3, top: V3, f: () => void) { const from = this.t.a.length; f(); this.stalks.push({ from, to: this.t.a.length, base: [...base] as [number, number, number], top: [...top] as [number, number, number] }); }
  /** a blade through three points: 3 triangles */
  blade(a: V3, b: V3, c: V3, w: number, low: RGB, high: RGB) { const s = across(a, c, w); this.t.quad(off(a, s, -0.7), off(a, s, 0.7), off(b, s, 1), off(b, s, -1), low); this.t.tri(off(b, s, -1), off(b, s, 1), c, high); }
  /** a round stem through three points, three-sided */
  stem(a: V3, b: V3, c: V3, w: number, low: RGB, high: RGB) { this.t.prism(a, b, w, w * 0.8, 0, low, false); this.t.prism(b, c, w * 0.8, w * 0.6, 0, high, false); }
  /** a spindle from y0 to y1 round p, widest a share `belly` of the way up */
  spindle(p: V3, y0: number, y1: number, w: number, belly: number, sides: number, low: RGB, high: RGB) {
    const y = y0 + (y1 - y0) * belly, q = (k: number): V3 => { const a = (k / sides) * Math.PI * 2; return [p[0] + Math.cos(a) * w, y, p[2] + Math.sin(a) * w]; };
    for (let k = 0; k < sides; k++) { this.t.tri([p[0], y0, p[2]], q(k), q(k + 1), low); this.t.tri([p[0], y1, p[2]], q(k + 1), q(k), high); }
  }
  /** `far`: from some 27 m on each stalk is one triangle, this wide and in these colours, broad end up when it has a head or a frond */
  done(far: { w: number; up: boolean; rgb: readonly RGB[]; stalks?: number }): Part[] {
    const c = new Tris();
    this.stalks.slice(0, far.stalks).forEach((s, i) => { const d = across(s.base, s.top, far.w), rgb = far.rgb[i % far.rgb.length]!; if (far.up) c.tri(s.base, off(s.top, d, 1), off(s.top, d, -1), rgb); else c.tri(off(s.base, d, 1), off(s.base, d, -1), s.top, rgb); });
    return [{ ...part(this.t, false, true), stalks: this.stalks, coarse: c.a }];
  }
}

/** each stem of a design with its head, then its leaves */
function stemmed(s: PlantShape, wide: number, stemRgb: [RGB, RGB], leafRgb: [RGB, RGB], leafWide: number, head: (b: Bunch, top: V3, tall: number, w: number, i: number) => V3, far: Parameters<Bunch["done"]>[0]): Part[] {
  const b = new Bunch();
  s.stems.forEach((l, i) => {
    const p = [m(l, 0), m(l, 3), m(l, 6)] as const, from = b.t.a.length; let top = p[2];
    b.stem(p[0], p[1], p[2], Math.min(wide, Math.max(wide * 0.6, l[9]! / 1000)), ...stemRgb); top = head(b, p[2], l[10]! / 1000, l[11]! / 1000, i);
    b.stalks.push({ from, to: b.t.a.length, base: [...p[0]], top: [...top] });
  });
  for (const l of s.leaves) { const p = [m(l, 0), m(l, 3), m(l, 6)] as const; b.stalk(p[0], p[2], () => b.blade(p[0], p[1], p[2], Math.min(leafWide, Math.max(leafWide * 0.5, l[9]! / 1000)), ...leafRgb)); }
  return b.done(far);
}

const cattail = () => stemmed(PLANT_SHAPES.cattail, 0.012, [K.reedLow, K.reed], [K.reed, K.reedTip], 0.026, (b, p) => {
  b.spindle(p, p[1] - 0.24, p[1] - 0.03, 0.028, 0.5, 5, K.mace, K.maceB); b.t.prism([p[0], p[1] - 0.05, p[2]], [p[0], p[1] + 0.12, p[2]], 0.009, 0.004, 0, K.spike, false); return [p[0], p[1] + 0.12, p[2]];
}, { w: 0.045, up: false, rgb: [K.mace, K.reed, K.reedTip] });
const cottongrass = () => stemmed(PLANT_SHAPES.cottongrass, 0.006, [K.bogLow, K.bog], [K.bogLow, K.bog], 0.009, (b, p, _t, _w, i) => {
  // (two or three tufts nod from the tip)
  for (let k = 0; k < 2 + (i % 2); k++) { const a = i * 1.7 + k * 2.3, q: V3 = [p[0] + Math.cos(a) * 0.024, p[1], p[2] + Math.sin(a) * 0.024]; b.spindle(q, p[1] - 0.042, p[1] + 0.012, 0.018, 0.45, 4, K.cotton, k ? K.cotton : K.cottonB); }
  return [p[0], p[1] + 0.012, p[2]];
}, { w: 0.05, up: true, rgb: [K.cotton, K.cottonB], stalks: 9 });
const thistle = () => stemmed(PLANT_SHAPES.thistle, 0.011, [K.thistleLow, K.thistle], [K.thistleLow, K.thistle], 0.042, (b, p) => {
  b.spindle(p, p[1] - 0.06, p[1] + 0.05, 0.04, 0.5, 5, K.bulb, K.thistle);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); b.t.tri([p[0], p[1] + 0.02, p[2]], [p[0] + c * 0.055 - s * 0.022, p[1] + 0.1, p[2] + s * 0.055 + c * 0.022], [p[0] + c * 0.055 + s * 0.022, p[1] + 0.1, p[2] + s * 0.055 - c * 0.022], k % 2 ? K.purple : K.purpleB); }
  return [p[0], p[1] + 0.1, p[2]];
}, { w: 0.06, up: true, rgb: [K.purple, K.thistle] });
/** heather: a low cushion of woody sprigs, each a tuft of green that ends in a spike of bells */
function heather(): Part[] {
  const b = new Bunch(), r = rng(941), bells = [K.bell, K.bellB, K.bellC];
  for (const l of PLANT_SHAPES.heather.stems) {
    const p = [m(l, 0), m(l, 3), m(l, 6)] as const, w = 0.028 + r() * 0.014, c = bells[Math.floor(r() * 3)]!, foot = mix(p[1], p[2], 0.35), top: V3 = [p[2][0], p[2][1] + 0.05, p[2][2]];
    b.stalk(p[0], top, () => { b.blade(p[0], p[1], p[2], w, K.heathLow, K.heath); b.t.prism(foot, top, 0.019, 0.006, r() * 6, c, false); });
  }
  return b.done({ w: 0.08, up: true, rgb: [K.heath, K.bell, K.bellC] });
}
/** bracken: fronds that rise and arch over, each a row of paired leaflets that shorten to the tip. (The tool draws its ferns as
 * flat pictures, so only the height and the spread are the design's) */
function bracken(): Part[] {
  const b = new Bunch(), r = rng(951), H = PLANT_SHAPES.bracken.tall / 1000, R = (PLANT_SHAPES.bracken.wide / 2000) * 0.95, N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + r() * 0.4, len = R * (0.75 + r() * 0.3), h = H * (0.75 + r() * 0.25), c = Math.cos(a), s = Math.sin(a), at = (k: number): V3 => [c * (0.04 + len * k), h * Math.sin(Math.min(1, k * 1.25) * 1.75) * (1 - 0.12 * k), s * (0.04 + len * k)];
    b.stalk(at(0), at(0.6), () => {
      b.t.prism(at(0), at(0.3), 0.009, 0.007, 0, K.fernLow, false);
      for (let k = 0; k < 6; k++) { // (a pair of leaflets, swept toward the tip)
        const u = 0.24 + k * 0.125, p = at(u), q = at(u + 0.14), w = len * 0.36 * (1 - k * 0.145), e = at(Math.min(1, u + 0.17));
        for (const d of [-1, 1]) b.t.tri(p, q, [e[0] - s * w * d, e[1] - w * 0.22, e[2] + c * w * d], k > 3 ? K.fernTip : (k + (d > 0 ? 1 : 0)) % 2 ? K.fern : K.fernTop);
      }
      const p = at(0.94), q = at(1.06); b.t.tri([p[0] - s * 0.03, p[1], p[2] + c * 0.03], [p[0] + s * 0.03, p[1], p[2] - c * 0.03], q, K.fernTip);
    });
  }
  return b.done({ w: 0.24, up: true, rgb: [K.fernTop, K.fern] });
}

/** the plants, by what land.ts calls them; `name`: the kind they are in the world */
export const PLANTS = {
  bracken: { name: "meadow-green-bracken", parts: bracken }, cattail: { name: "meadow-green-cattail", parts: cattail },
  heather: { name: "meadow-heather", parts: heather }, cottongrass: { name: "meadow-cottongrass", parts: cottongrass }, thistle: { name: "meadow-thistle", parts: thistle },
};
