/**
 * What grows wild under and between the realm's trees: ferns, berries, garlic, foxgloves and mushrooms in the woods, heather on the
 * heights, rushes and cotton grass in the bogs, reeds, irises and water lilies in the lakes and rivers, marram and sea holly behind
 * the beaches. Which grows in which kind of country is `UNDER`, at the end; land.ts sets them out.
 *
 * Their shapes are ProcThreeTree's (plant-shapes.ts, made by tools/plants/bake.mjs), built of single stalks like the wheat (farm/stalks.ts):
 * the sickle, the scythe and a low sword cut take each stalk off where they cross it, and the stubble grows back in a day. The
 * names start with "meadow" so that those tools know them; what each gives for the bag, season by season, is forage.ts.
 * A plant is 60 to 330 triangles close to, and one a stalk from some 27 m on.
 *
 * Every colour has its look through the year (looks.ts, farm/year.ts): shoots come up in spring, flowers open and go in their own
 * season, berries ripen, bracken rusts and goes down, mushrooms and fallen leaves are there in autumn only.
 */
import { Tris, hex, part, rng, type Part, type Stalk } from "../farm/farm-scene";
import type { Biome } from "./biomes";
import { SNOWY, h, palette } from "./looks";
import type { Look, Turn } from "../farm/year";
import { PLANT_SHAPES, type PlantShape } from "./plant-shapes";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const { pal, list } = palette();
const one = (look: Look, c: string) => pal(look, c)[0]!;
const GONE: Turn = { keep: 0 };
/** green that dies back: low and bright in spring, `autumn` colour, and in winter straw, lying at `down` of its height, some of it under snow */
const dies = (spring: string, autumn: string, winter: string, down = 0.4, up = 0.6, keep = 0.75): Look => ({ spring: { to: h(spring), tall: up }, autumn: { to: h(autumn) }, winter: { to: h(winter), alt: SNOWY, share: 0.3, tall: down, keep } });
/** what of a plant is only there for part of the year: gone in the seasons not named */
const only = (o: Look, tall = 0.6): Look => ({ spring: { keep: 0, tall }, summer: GONE, autumn: GONE, winter: { keep: 0, tall: 0.4 }, ...o });
/** a low evergreen */
const green = (spring: string, winter: string, snow = 0.3, autumn?: string): Look => ({ spring: { to: h(spring) }, ...(autumn ? { autumn: { to: h(autumn) } } : {}), winter: { to: h(winter), alt: SNOWY, share: snow } });

const reedYear = dies("#7f9c46", "#b79a52", "#b5a272", 0.86, 0.6, 0.85), maceYear: Look = { spring: { keep: 0.4, to: h("#a08a68"), tall: 0.6 }, winter: { to: h("#7c6248"), keep: 0.7, tall: 0.86 } };
const bogYear = dies("#7d9a4c", "#b0803a", "#a08a5c", 0.7), thistleYear = dies("#73935f", "#8a8252", "#8b7a56", 0.8, 0.45);
const heathYear: Look = { spring: { to: h("#6c7440") }, autumn: { to: h("#5f5236") }, winter: { to: h("#54432f"), alt: SNOWY, share: 0.3 } }, bellYear: Look = { spring: GONE, autumn: { to: h("#a3617c") }, winter: { to: h("#806048"), keep: 0.7 } };
const fernYear = dies("#86ab47", "#b86f2a", "#8a5a32", 0.3, 0.7), rushYear = dies("#6f9446", "#8a8a48", "#93865a", 0.75, 0.75, 0.9);
const leafy = dies("#8fb950", "#a99a48", "#7d6a45", 0.25, 0.7, 0.3);
const K = {
  reedLow: one(reedYear, "#5b7432"), reed: one(reedYear, "#738c3e"), reedTip: one(reedYear, "#93a552"), mace: one(maceYear, "#6a3a20"), maceB: one(maceYear, "#7a4627"), spike: one(maceYear, "#a48a52"),
  bogLow: one(bogYear, "#55703a"), bog: one(bogYear, "#6d8a45"), cotton: one(only({ spring: { keep: 0.6, tall: 0.6 }, summer: {} }), "#f4f1e6"), cottonB: one(only({ spring: { keep: 0.6, tall: 0.6 }, summer: {} }), "#e2ddcc"),
  thistleLow: one(thistleYear, "#4c6b40"), thistle: one(thistleYear, "#64855a"), bulb: one(thistleYear, "#56744c"),
  purple: one(only({ summer: {}, autumn: { to: h("#d9d0bd"), keep: 0.7 } }, 0.45), "#b0519c"), purpleB: one(only({ summer: {}, autumn: { to: h("#d9d0bd"), keep: 0.7 } }, 0.45), "#c76db2"),
  heathLow: one(heathYear, "#54502f"), heath: one(heathYear, "#6b6a3c"), bell: one(bellYear, "#b8568f"), bellB: one(bellYear, "#cf78a8"), bellC: one(bellYear, "#a04582"),
  fernLow: one(fernYear, "#476b2b"), fern: one(fernYear, "#5d8534"), fernTop: one(fernYear, "#78a043"), fernTip: one(fernYear, "#93b456"),
  // a male fern keeps its green longer than bracken
  maleLow: one(dies("#7ba544", "#8a9040", "#6e6a3c", 0.4, 0.75), "#3a6230"), male: one(dies("#7ba544", "#8a9040", "#6e6a3c", 0.4, 0.75), "#4b7a38"), maleTop: one(dies("#8fbb4e", "#a3a04a", "#7b7444", 0.4, 0.75), "#619143"),
  // berries of the woods and heaths: the leaves of the bilberry fall, the others' stay
  bil: one(dies("#8fae4a", "#b5402a", "#5d6b3a", 0.95, 0.9, 0.35), "#466f35"), bilB: one(dies("#9aba55", "#cb5a30", "#5d6b3a", 0.95, 0.9, 0.35), "#5b8640"), bilWood: one({ winter: { alt: SNOWY, share: 0.25 } }, "#5c5f38"), blue: one(only({ summer: {}, autumn: { keep: 0.4 } }, 0.9), "#33426f"),
  ling: one(green("#4c7e3c", "#35502f"), "#2f5a31"), lingB: one(green("#5e9246", "#47602f"), "#41703a"), red: one(only({ summer: { to: h("#dfe0b8"), keep: 0.5 }, autumn: {}, winter: { keep: 0.5 } }, 1), "#cc2a22"),
  crow: one(green("#58783a", "#4a4a34"), "#3d5a34"), crowB: one(green("#698a42", "#574f38"), "#4c6a3a"), black: one(only({ summer: { keep: 0.6 }, autumn: {}, winter: { keep: 0.3 } }, 1), "#23222c"),
  cloud: one(dies("#83a54a", "#b5652f", "#80613c", 0.4, 0.8, 0.4), "#54803a"), cloudB: one(dies("#93b456", "#c4823a", "#80613c", 0.4, 0.8, 0.4), "#6b9545"), amber: one(only({ summer: {}, autumn: { keep: 0.3 } }, 0.8), "#f0952c"),
  // wild garlic and wood anemones: the white of the spring woods
  garlic: one({ spring: { to: h("#5f9a3e") }, summer: { keep: 0.6, tall: 0.7 }, autumn: { to: h("#b3a653"), keep: 0.3, tall: 0.4 }, winter: GONE }, "#4c8238"), garlicB: one({ spring: { to: h("#74ad48") }, summer: { keep: 0.6, tall: 0.7 }, autumn: { to: h("#b3a653"), keep: 0.3, tall: 0.4 }, winter: GONE }, "#609645"), white: one(only({ spring: {}, summer: { keep: 0.12 } }, 1), "#fbfaf2"),
  bluebell: one(only({ spring: {} }, 1), "#5a62cf"), bluebellB: one(only({ spring: {} }, 1), "#7480e0"),
  moss: one(green("#86a63c", "#5e7336", 0.25), "#5c7d33"), mossB: one(green("#98b848", "#6d8240", 0.25), "#73943d"),
  cap: one(only({ autumn: {} }, 1), "#b4532a"), capRed: one(only({ autumn: {} }, 1), "#cf2f22"), capGold: one(only({ autumn: {}, summer: { keep: 0.5 } }, 1), "#eaa432"), stem: one(only({ autumn: {} }, 1), "#efe6d2"), gill: one(only({ autumn: {} }, 1), "#d9c7a4"),
  litterA: one(only({ autumn: {}, winter: { to: h("#6b4e33"), keep: 0.4, alt: SNOWY, share: 0.4 }, spring: { to: h("#7a5f42"), keep: 0.15 } }, 1), "#c9772c"), litterB: one(only({ autumn: {}, winter: { to: h("#6b4e33"), keep: 0.4, alt: SNOWY, share: 0.4 }, spring: { to: h("#7a5f42"), keep: 0.15 } }, 1), "#dfac3a"), litterC: one(only({ autumn: {}, winter: { to: h("#6b4e33"), keep: 0.4, alt: SNOWY, share: 0.4 } }, 1), "#a9472a"),
  glove: one(leafy, "#5c8442"), gloveB: one(leafy, "#759c50"), bellPink: one(only({ summer: {}, spring: { keep: 0.1, tall: 0.6 } }), "#c45a9e"), bellPinkB: one(only({ summer: {} }), "#dc86bc"), seed: one(only({ autumn: {}, winter: { keep: 0.7, tall: 0.85, alt: SNOWY, share: 0.3 } }), "#8a6f45"),
  /** the dry stems of tall flowers, that stand through the winter */ stalk: one({ spring: { to: h("#8fb950"), tall: 0.7 }, autumn: { to: h("#a48e5c") }, winter: { to: h("#8a7448"), tall: 0.85 } }, "#6d944b"),
  parsley: one(leafy, "#5f8c42"), parsleyB: one(leafy, "#79a650"), umbel: one(only({ spring: { keep: 0.6, tall: 0.75 }, summer: {} }), "#f3f1e2"), dead: one(only({ autumn: { to: h("#a48e5c") }, winter: { tall: 0.85, alt: SNOWY, share: 0.4 } }), "#9c8a60"),
  nettle: one(leafy, "#3f6e34"), nettleB: one(leafy, "#54853d"),
  rush: one(rushYear, "#466d38"), rushB: one(rushYear, "#5c8443"), rushHead: one(only({ summer: {}, autumn: { to: h("#6d4f30") }, winter: { keep: 0.6, tall: 0.75 } }, 0.75), "#8a6a3a"),
  tail: one(dies("#8fb950", "#b0a050", "#8d7d52", 0.3, 0.5, 0.5), "#58863f"), tailB: one(dies("#a2c85c", "#c0ad58", "#8d7d52", 0.3, 0.5, 0.5), "#75a24d"),
  flag: one(dies("#7fae4c", "#b5a04a", "#9b8656", 0.25, 0.75, 0.6), "#4b7c3e"), flagB: one(dies("#8fbb55", "#c4ad55", "#a08b5a", 0.25, 0.75, 0.6), "#66984a"), yellow: one(only({ spring: { keep: 0.35, tall: 0.75 }, summer: {} }), "#f4cf2c"),
  king: one(dies("#5fa03e", "#93914a", "#6f6240", 0.3, 0.9, 0.3), "#43793a"), kingB: one(dies("#74b148", "#a59e50", "#6f6240", 0.3, 0.9, 0.3), "#5a9043"), gold: one(only({ spring: {}, summer: { keep: 0.15 } }, 0.95), "#fbd21d"),
  pad: one({ spring: { to: h("#7d9a4e"), keep: 0.6 }, autumn: { to: h("#a08b45"), keep: 0.7 }, winter: GONE }, "#4d8248"), padB: one({ spring: { to: h("#93a455"), keep: 0.6 }, autumn: { to: h("#a5633a"), keep: 0.7 }, winter: GONE }, "#64975a"), lily: one(only({ summer: {} }, 1), "#fdfaf3"), lilyB: one(only({ summer: {} }, 1), "#f6dfe4"), lilyEye: one(only({ summer: {} }, 1), "#f0c02e"),
  marram: one(green("#8aa25a", "#b0a274", 0.12, "#a99d62"), "#7f9660"), marramB: one(green("#a3b56c", "#c2b384", 0.12, "#bcae72"), "#9bab74"), straw: one(only({ summer: {}, autumn: {}, winter: { keep: 0.6, tall: 0.9 } }, 0.7), "#d2c08a"),
  holly: one(dies("#8fb0a0", "#a39c78", "#9c8c6a", 0.7, 0.6, 0.6), "#7fa39c"), hollyB: one(dies("#a5c2b2", "#b3aa86", "#9c8c6a", 0.7, 0.6, 0.6), "#9dbdb6"), steel: one(only({ summer: {}, autumn: { to: h("#a5977a") }, winter: { to: h("#8f8064"), keep: 0.6, tall: 0.7 } }), "#6f86c4"),
  thrift: one(green("#6a9048", "#6e7448", 0.25), "#5b8044"), thriftB: one(green("#7ba554", "#7d8150", 0.25), "#719650"), pink: one(only({ spring: {}, summer: {}, autumn: { to: h("#cdb79a"), keep: 0.5 } }, 1), "#ea86ae"), pinkB: one(only({ spring: {}, summer: {}, autumn: { to: h("#cdb79a"), keep: 0.5 } }, 1), "#f4a9c6"),
  fell: one(green("#6a8a44", "#6b5f42", 0.45, "#a2522e"), "#5a7a42"), fellB: one(green("#7d9e50", "#7a6b48", 0.45, "#b8692f"), "#70904c"), avens: one(only({ spring: { keep: 0.5 }, summer: {}, autumn: { to: h("#d8cdbd"), keep: 0.4 } }, 1), "#fdfbf0"), saxifrage: one(only({ spring: {}, summer: { keep: 0.6 } }, 1), "#b05ac0"),
};
/** the colours that bend in the wind from the ground up */
export const STALKS: RGB[] = Object.values(K);
/** and what the seasons make of each */
export const UNDER_YEAR: readonly (readonly [RGB, Look])[] = list;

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

/** a fern like a shuttlecock: narrower fronds than bracken's, standing up in a ring */
function fern(): Part[] {
  const b = new Bunch(), r = rng(961), H = PLANT_SHAPES.fern.tall / 1000, R = PLANT_SHAPES.fern.wide / 2000, N = 9;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + r() * 0.35, len = R * (0.8 + r() * 0.3), hi = H * (0.78 + r() * 0.3), c = Math.cos(a), s = Math.sin(a), at = (k: number): V3 => [c * (0.03 + len * k ** 1.4), hi * Math.sin(k * 1.9), s * (0.03 + len * k ** 1.4)];
    b.stalk(at(0), at(0.75), () => {
      for (let k = 0; k < 5; k++) { // (the leaflets run together: a broad pair at each step)
        const u = 0.12 + k * 0.17, p = at(u), q = at(Math.min(1, u + 0.2)), w = len * 0.3 * (0.55 + 0.45 * Math.sin(u * 3.2)), e = at(Math.min(1, u + 0.12));
        for (const d of [-1, 1]) b.t.tri(p, q, [e[0] - s * w * d, e[1] - w * 0.15, e[2] + c * w * d], k > 3 ? K.maleTop : (k + (d > 0 ? 1 : 0)) % 2 ? K.male : K.maleLow);
      }
      b.t.tri(off(at(0), [s, 0, -c], 0.008), off(at(0), [s, 0, -c], -0.008), at(0.3), K.maleLow);
    });
  }
  return b.done({ w: 0.16, up: true, rgb: [K.male, K.maleTop] });
}
/** a low woody cushion: sprigs from the design's outline, each with pairs of small leaves, and berries on some */
function berries(s: PlantShape, seed: number, wood: RGB, leaf: readonly RGB[], berry: RGB, size: number, every: number): Part[] {
  const b = new Bunch(), r = rng(seed);
  s.stems.forEach((l, i) => {
    const p = [m(l, 0), m(l, 3), m(l, 6)] as const, a = r() * 6.28;
    b.stalk(p[0], p[2], () => {
      b.blade(p[0], p[1], p[2], 0.006, wood, wood);
      for (let k = 0; k < 4; k++) { const q = mix(p[1], p[2], 0.1 + k * 0.32), g = a + k * 2.2, c = Math.cos(g) * size, d = Math.sin(g) * size; b.t.tri([q[0] - d * 0.4, q[1], q[2] + c * 0.4], [q[0] + d * 0.4, q[1], q[2] - c * 0.4], [q[0] + c * 1.3, q[1] + size * 0.5, q[2] + d * 1.3], leaf[(i + k) % leaf.length]!); }
      if (i % every === 0) for (let k = 0; k < 2; k++) { const q = mix(p[1], p[2], 0.45 + k * 0.4), g = a + 1 + k * 2.6, x: V3 = [q[0] + Math.cos(g) * size * 0.9, q[1], q[2] + Math.sin(g) * size * 0.9]; petals(b, [x[0], x[1] - 0.018, x[2]], 3, 0.019, [berry], 1.1, g); }
    });
  });
  return b.done({ w: 0.07, up: true, rgb: [leaf[0]!, leaf[1]!, leaf[0]!, berry] });
}
/** a tuft of blades that arch out of one foot (`stiff`: 1 stands straight); `head`: what some of them carry at the tip */
function tuft(seed: number, n: number, tall: number, wide: number, w: number, stiff: number, low: RGB, high: RGB, o: { every?: number; head?: (b: Bunch, p: V3, i: number) => void; far?: RGB[]; clumps?: number } = {}): Part[] {
  const b = new Bunch(), r = rng(seed), feet = o.clumps ?? 1;
  for (let i = 0; i < n; i++) {
    const f = i % feet, fa = f * 2.4 + 0.5, fx = feet > 1 ? Math.cos(fa) * wide * 0.28 : 0, fz = feet > 1 ? Math.sin(fa) * wide * 0.28 : 0;
    const a = i * 2.39996 + r() * 0.5, out = (wide / 2) * (0.35 + r() * 0.65) * (feet > 1 ? 0.75 : 1), hi = tall * (0.65 + r() * 0.35), c = Math.cos(a), s = Math.sin(a), head = !!o.head && i % (o.every ?? 3) === 0, k = head ? 0.35 : 1;
    const p0: V3 = [fx + c * 0.03, 0, fz + s * 0.03], p1: V3 = [fx + c * out * (0.3 + 0.1 * stiff) * k, hi * (0.55 + 0.1 * (1 - stiff)), fz + s * out * (0.3 + 0.1 * stiff) * k], p2: V3 = [fx + c * out * k, hi * (head ? 1 : 0.72 + 0.28 * stiff), fz + s * out * k];
    b.stalk(p0, p2, () => { b.blade(p0, p1, p2, head ? w * 0.6 : w, low, high); if (head) o.head!(b, p2, i); });
  }
  return b.done({ w: Math.max(0.05, w * 3), up: false, rgb: o.far ?? [low, high] });
}
/** broad leaves from the ground, and flowers on stems among them */
function rosette(seed: number, leaves: number, tall: number, wide: number, broad: number, cols: readonly RGB[], stems: number, stemTall: number, stem: RGB, head: (b: Bunch, p: V3, i: number, r: () => number) => void, far: RGB[]): Part[] {
  const b = new Bunch(), r = rng(seed);
  for (let i = 0; i < leaves; i++) {
    const a = i * 2.39996 + r() * 0.4, d = (wide / 2) * Math.sqrt((i + 0.5) / leaves), c = Math.cos(a), s = Math.sin(a), hi = tall * (0.6 + r() * 0.4), len = broad * (1.5 + r()), base: V3 = [c * d * 0.6, 0, s * d * 0.6], neck: V3 = [c * d * 0.85, hi * 0.8, s * d * 0.85], tip: V3 = [neck[0] + c * len, hi * (0.75 + r() * 0.4), neck[2] + s * len], w = broad * 0.5, mid = mix(neck, tip, 0.45), rib: V3 = [mid[0], mid[1] + broad * 0.12, mid[2]];
    b.stalk(base, tip, () => { const A: V3 = [rib[0] - s * w, rib[1] - broad * 0.2, rib[2] + c * w], B: V3 = [rib[0] + s * w, rib[1] - broad * 0.2, rib[2] - c * w], k = cols[i % cols.length]!, q = cols[(i + 1) % cols.length]!; b.t.tri(off(base, [s, 0, -c], 0.006), off(base, [s, 0, -c], -0.006), neck, cols[0]!); b.t.tri(neck, A, tip, k); b.t.tri(neck, tip, B, q); });
  }
  for (let i = 0; i < stems; i++) {
    const a = i * 2.39996 + 1 + r() * 0.5, d = (wide / 2) * (0.15 + 0.65 * Math.sqrt((i + 0.5) / stems)), hi = stemTall * (0.75 + r() * 0.3), p0: V3 = [Math.cos(a) * d * 0.7, 0, Math.sin(a) * d * 0.7], p2: V3 = [Math.cos(a) * d, hi, Math.sin(a) * d];
    b.stalk(p0, p2, () => { b.t.tri([p0[0] - 0.007, 0, p0[2]], [p0[0] + 0.007, 0, p0[2] + 0.004], p2, stem); head(b, p2, i, r); });
  }
  return b.done({ w: Math.max(0.07, broad * 0.8), up: true, rgb: far });
}
/** an open flower, facing up: `n` petals of a triangle each */
const petals = (b: Bunch, p: V3, n: number, R: number, rgb: readonly RGB[], up = 0.35, turn = 0) => { for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + turn, w = (Math.PI / n) * 0.95; b.t.tri([p[0], p[1], p[2]], [p[0] + Math.cos(a - w) * R, p[1] + R * up, p[2] + Math.sin(a - w) * R], [p[0] + Math.cos(a + w) * R, p[1] + R * up, p[2] + Math.sin(a + w) * R], rgb[k % rgb.length]!); } };

const S = PLANT_SHAPES, size = (s: PlantShape): [number, number] => [s.tall / 1000, s.wide / 1000];
const garlic = () => rosette(971, 18, 0.24, 1, 0.115, [K.garlic, K.garlicB], 8, 0.32, K.garlicB, (b, p) => { petals(b, p, 6, 0.045, [K.white], 0.2); petals(b, [p[0], p[1] + 0.02, p[2]], 5, 0.03, [K.white], 0.9, 0.5); }, [K.garlic, K.garlicB, K.white]);
const bluebells = () => rosette(972, 12, 0.2, 0.9, 0.045, [K.garlicB, K.garlic], 11, 0.34, K.garlicB, (b, p, i) => { // (a nodding stem, the bells down one side)
  const a = i * 1.3, c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 4; k++) { const q: V3 = [p[0] + c * (0.015 + k * 0.012), p[1] - 0.01 - k * 0.035, p[2] + s * (0.015 + k * 0.012)]; b.t.tri(q, [q[0] + c * 0.03 - s * 0.018, q[1] - 0.034, q[2] + s * 0.03 + c * 0.018], [q[0] + c * 0.03 + s * 0.018, q[1] - 0.034, q[2] + s * 0.03 - c * 0.018], k % 2 ? K.bluebell : K.bluebellB); b.t.tri(q, [q[0] - s * 0.018, q[1] - 0.036, q[2] + c * 0.018], [q[0] + c * 0.034, q[1] - 0.03, q[2] + s * 0.034], K.bluebell); }
}, [K.bluebell, K.bluebellB, K.garlic]);
const foxglove = () => { const [H] = size(S.foxglove); return rosette(973, 11, H * 0.24, 0.55, 0.1, [K.glove, K.gloveB], 5, H, K.stalk, (b, p, i) => {
  for (let k = 0; k < 13; k++) { const u = k / 12, a = i + k * 2.1, y = p[1] * (0.42 + 0.56 * u), z = 0.1 * (1 - 0.62 * u), x = p[0] * (0.7 + 0.3 * u), w = p[2] * (0.7 + 0.3 * u), c = Math.cos(a), s = Math.sin(a), f = z * 0.42; b.t.tri([x, y + z * 0.4, w], [x + c * z - s * f, y - z * 0.45, w + s * z + c * f], [x + c * z + s * f, y - z * 0.45, w + s * z - c * f], k % 2 ? K.bellPink : K.bellPinkB); if (k % 3 === 0) b.t.tri([x, y + 0.02, w], [x + c * 0.022, y - 0.01, w + s * 0.022], [x - s * 0.02, y - 0.02, w + c * 0.02], K.seed); }
}, [K.gloveB, K.bellPink, K.bellPinkB, K.seed]); };
const cowparsley = () => { const [H] = size(S.cowparsley); return rosette(974, 12, H * 0.55, 0.8, 0.09, [K.parsley, K.parsleyB], 6, H, K.stalk, (b, p, i) => {
  for (let k = 0; k < 6; k++) { const a = i + (k / 6) * Math.PI * 2, d = k ? 0.085 : 0, q: V3 = [p[0] + Math.cos(a) * d, p[1] - (k ? 0.015 : 0), p[2] + Math.sin(a) * d]; b.t.tri([p[0], p[1] - 0.09, p[2]], [q[0] - 0.004, q[1], q[2]], [q[0] + 0.004, q[1], q[2] + 0.004], K.dead); petals(b, q, 4, 0.05, [K.umbel], 0.12, a); }
}, [K.parsley, K.umbel, K.umbel, K.dead]); };
const nettle = () => { const b = new Bunch(), r = rng(975), [H, W] = size(S.nettle); for (let i = 0; i < 10; i++) { const a = i * 2.4, d = (W / 2) * Math.sqrt((i + 0.3) / 10) * 0.75, hi = H * (0.65 + r() * 0.35), p0: V3 = [Math.cos(a) * d, 0, Math.sin(a) * d], p2: V3 = [p0[0] * 1.15, hi, p0[2] * 1.15];
  b.stalk(p0, p2, () => { b.t.tri([p0[0] - 0.008, 0, p0[2]], [p0[0] + 0.008, 0, p0[2] + 0.005], p2, K.nettle); for (let k = 0; k < 5; k++) { const q = mix(p0, p2, 0.32 + k * 0.17), g = a + k * 1.5708, l = 0.13 * (1 - k * 0.13); for (const e of [0, Math.PI]) { const c = Math.cos(g + e), s = Math.sin(g + e); b.t.tri(q, [q[0] + c * l * 0.5 - s * l * 0.35, q[1] + 0.012, q[2] + s * l * 0.5 + c * l * 0.35], [q[0] + c * l, q[1] - l * 0.4, q[2] + s * l], k % 2 ? K.nettle : K.nettleB); b.t.tri(q, [q[0] + c * l, q[1] - l * 0.4, q[2] + s * l], [q[0] + c * l * 0.5 + s * l * 0.35, q[1] + 0.012, q[2] + s * l * 0.5 - c * l * 0.35], K.nettleB); } } }); } return b.done({ w: 0.12, up: true, rgb: [K.nettle, K.nettleB] }); };
/** cushions of moss, low and round */
const moss = () => { const b = new Bunch(), r = rng(976); for (let i = 0; i < 6; i++) { const a = i * 2.4, d = 0.42 * Math.sqrt(i / 6), x = Math.cos(a) * d, z = Math.sin(a) * d, R = 0.17 + r() * 0.13, hi = R * (0.5 + r() * 0.3); b.stalk([x, 0, z], [x, hi, z], () => { const ring = (k: number, q: number, y: number): V3 => [x + Math.cos(k * 1.0472 + i) * R * q, y, z + Math.sin(k * 1.0472 + i) * R * q]; for (let k = 0; k < 6; k++) { b.t.tri([x, hi, z], ring(k + 1, 0.68, hi * 0.72), ring(k, 0.68, hi * 0.72), K.mossB); b.t.quad(ring(k, 0.68, hi * 0.72), ring(k + 1, 0.68, hi * 0.72), ring(k + 1, 1, -0.05), ring(k, 1, -0.05), k % 2 ? K.moss : K.mossB); } }); } return b.done({ w: 0.2, up: true, rgb: [K.moss, K.mossB] }); };
/** mushrooms, a ring of them: `cap` colour, some tall, some just up */
const shrooms = (seed: number, caps: readonly RGB[], n: number, flat: number, stem = K.stem, gill = K.gill) => { const b = new Bunch(), r = rng(seed); for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r(), d = 0.16 + r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, hi = 0.07 + r() * 0.12, R = hi * (0.45 + r() * 0.2) + 0.02; b.stalk([x, 0, z], [x, hi + R * 0.6, z], () => { b.t.prism([x, -0.03, z], [x, hi, z], R * 0.32, R * 0.22, r() * 6, stem, false); const ring = (k: number, q: number, y: number): V3 => [x + Math.cos(k * 1.0472) * q, y, z + Math.sin(k * 1.0472) * q], c = caps[i % caps.length]!; for (let k = 0; k < 6; k++) { b.t.tri([x, hi + R * flat, z], ring(k + 1, R, hi), ring(k, R, hi), c); b.t.tri([x, hi + R * 0.1, z], ring(k, R, hi), ring(k + 1, R, hi), gill); if (c === K.capRed && k % 2) petals(b, [ring(k, R * 0.55, 0)[0], hi + R * flat * 0.56, ring(k, R * 0.55, 0)[2]], 1, R * 0.3, [K.stem], 0.3, k); } }); } return b.done({ w: 0.06, up: true, rgb: [...caps, stem] }); };
/** fallen leaves, lying about under the trees */
const litter = () => { const b = new Bunch(), r = rng(977), c = [K.litterA, K.litterB, K.litterC]; for (let i = 0; i < 46; i++) { const a = i * 2.4, d = 1.15 * Math.sqrt((i + 0.5) / 46), x = Math.cos(a) * d, z = Math.sin(a) * d, y = 0.06 + r() * 0.04, g = r() * 6.28, l = 0.075 + r() * 0.05, u = Math.cos(g) * l, v = Math.sin(g) * l; b.stalk([x, 0, z], [x, y + 0.02, z], () => { b.t.tri([x - u, y, z - v], [x - v * 0.6, y + 0.02 + r() * 0.03, z + u * 0.6], [x + u, y + 0.01, z + v], c[i % 3]!); b.t.tri([x - u, y, z - v], [x + u, y + 0.01, z + v], [x + v * 0.6, y + 0.02 + r() * 0.03, z - u * 0.6], c[(i + (i % 2)) % 3]!); }); } return b.done({ w: 0.1, up: true, rgb: c, stalks: 24 }); };
const bulrush = () => stemmed(S.bulrush, 0.011, [K.rush, K.rushB], [K.rush, K.rushB], 0.02, (b, p) => { for (let k = 0; k < 3; k++) { const a = k * 2.1, q: V3 = [p[0] + Math.cos(a) * 0.045, p[1] - 0.01 - k * 0.02, p[2] + Math.sin(a) * 0.045]; petals(b, [q[0], q[1] - 0.04, q[2]], 3, 0.03, [K.rushHead], 1.7, a); } return p; }, { w: 0.05, up: false, rgb: [K.rush, K.rushB] });
const softrush = () => { const [H, W] = size(S.softrush); return tuft(978, 34, H, W, 0.009, 0.95, K.rush, K.rushB, { every: 3, clumps: 3, head: (b, p) => b.spindle([p[0], p[1], p[2]], p[1] * 0.78, p[1] * 0.78 + 0.05, 0.02, 0.5, 3, K.rushHead, K.rushHead) }); };
const horsetail = () => { const b = new Bunch(), r = rng(979), [H] = size(S.horsetail); for (let i = 0; i < 13; i++) { const a = i * 2.4, d = 0.42 * Math.sqrt((i + 0.4) / 13), hi = H * (0.65 + r() * 0.35), x = Math.cos(a) * d, z = Math.sin(a) * d; b.stalk([x, 0, z], [x, hi, z], () => { b.t.tri([x - 0.009, 0, z], [x + 0.009, 0, z + 0.006], [x, hi, z], K.tail); for (let k = 0; k < 4; k++) { const y = hi * (0.3 + k * 0.17), l = 0.13 * (1 - k * 0.2); for (let q = 0; q < 4; q++) { const g = q * 1.57 + k * 0.6, c = Math.cos(g), s = Math.sin(g); b.t.tri([x - s * 0.006, y, z + c * 0.006], [x + s * 0.006, y, z - c * 0.006], [x + c * l, y + l * 0.6, z + s * l], (q + k) % 2 ? K.tail : K.tailB); } } }); } return b.done({ w: 0.1, up: true, rgb: [K.tail, K.tailB] }); };
const iris = () => { const [H] = size(S.iris); return tuft(980, 22, H, 0.7, 0.024, 0.85, K.flag, K.flagB, { every: 4, clumps: 3, head: (b, p, i) => { petals(b, p, 3, 0.085, [K.yellow], -0.35, i); petals(b, [p[0], p[1] + 0.01, p[2]], 3, 0.05, [K.yellow], 1.2, i + 1); }, far: [K.flag, K.flagB, K.yellow] }); };
const marigold = () => { const [H, W] = size(S.marigold); return rosette(981, 13, H * 0.7, Math.min(0.8, W), 0.12, [K.king, K.kingB], 9, H * 1.05, K.kingB, (b, p, i) => petals(b, p, 5, 0.05, [K.gold], 0.4, i), [K.king, K.kingB, K.gold]); };
/** water lilies: pads that lie on the water, a notch in each, and white flowers (their foot is on the water, not on the bed) */
const waterlily = () => { const b = new Bunch(), r = rng(982), W = S.waterlily.wide / 1000; for (let i = 0; i < 11; i++) { const a = i * 2.4, d = (W / 2) * 1.15 * Math.sqrt(i / 11), x = Math.cos(a) * d, z = Math.sin(a) * d, R = 0.15 + r() * 0.09, g = r() * 6.28, y = 0.022 + (i % 3) * 0.006; b.stalk([x, 0, z], [x, 0.1, z], () => { for (let k = 0; k < 7; k++) { const u = g + 0.25 + k * 0.827, v = u + 0.827; b.t.tri([x, y + 0.004, z], [x + Math.cos(v) * R, y + (k % 2) * 0.012, z + Math.sin(v) * R], [x + Math.cos(u) * R, y + ((k + 1) % 2) * 0.012, z + Math.sin(u) * R], (k + i) % 3 ? K.pad : K.padB); } if (i % 3 === 1) { const q: V3 = [x + R * 0.7, y + 0.03, z]; petals(b, q, 7, 0.095, [K.lily, K.lilyB], 0.45, g); petals(b, q, 6, 0.06, [K.lily], 1.1, g + 0.4); petals(b, [q[0], q[1] + 0.02, q[2]], 4, 0.022, [K.lilyEye], 1); } }); } return b.done({ w: 0.2, up: true, rgb: [K.pad, K.padB] }); };
const marram = () => { const [H, W] = size(S.marram); return tuft(983, 34, H, W, 0.011, 0.45, K.marram, K.marramB, { every: 5, clumps: 2, head: (b, p) => b.spindle(p, p[1] - 0.1, p[1] + 0.05, 0.016, 0.5, 3, K.straw, K.straw), far: [K.marram, K.marramB] }); };
const seaholly = () => { const [H, W] = size(S.seaholly); return rosette(984, 14, H * 0.62, W * 0.9, 0.1, [K.holly, K.hollyB], 9, H, K.hollyB, (b, p, i) => { petals(b, p, 5, 0.07, [K.hollyB, K.steel], 0.2, i); b.spindle(p, p[1], p[1] + 0.05, 0.022, 0.4, 4, K.steel, K.steel); }, [K.holly, K.hollyB, K.steel]); };
const thrift = () => rosette(985, 22, 0.1, 0.45, 0.02, [K.thrift, K.thriftB], 11, 0.24, K.thriftB, (b, p, i) => { petals(b, p, 5, 0.032, [K.pink, K.pinkB], 0.5, i); petals(b, [p[0], p[1] + 0.012, p[2]], 4, 0.02, [K.pinkB], 0.9, i); }, [K.pink, K.thrift, K.pinkB]);
const cloudberry = () => rosette(986, 15, S.cloudberry.tall / 1000 * 0.8, 0.85, 0.12, [K.cloud, K.cloudB], 8, S.cloudberry.tall / 1000 * 1.1, K.cloudB, (b, p) => b.spindle(p, p[1] - 0.015, p[1] + 0.025, 0.024, 0.5, 5, K.amber, K.amber), [K.cloud, K.cloudB, K.amber]);
/** the fells' cushions, mountain avens and purple saxifrage */
const avens = () => rosette(987, 24, 0.07, 0.75, 0.06, [K.fell, K.fellB], 11, 0.13, K.fellB, (b, p, i) => petals(b, p, 6, 0.032, [K.avens], 0.35, i), [K.fell, K.avens, K.fellB]);
const saxifrage = () => rosette(988, 24, 0.05, 0.6, 0.052, [K.fell, K.fellB], 16, 0.07, K.fellB, (b, p, i) => petals(b, p, 5, 0.024, [K.saxifrage], 0.4, i), [K.saxifrage, K.fell, K.saxifrage]);

/** the plants, by what `UNDER` calls them; `name`: the kind they are in the world */
export const PLANTS = {
  bracken: { name: "meadow-green-bracken", parts: bracken }, cattail: { name: "meadow-green-cattail", parts: cattail },
  heather: { name: "meadow-heather", parts: heather }, cottongrass: { name: "meadow-cottongrass", parts: cottongrass }, thistle: { name: "meadow-thistle", parts: thistle },
  fern: { name: "meadow-green-fern", parts: fern },
  bilberry: { name: "meadow-green-bilberry", parts: () => berries(S.bilberry, 991, K.bilWood, [K.bil, K.bilB], K.blue, 0.05, 2) },
  lingonberry: { name: "meadow-green-lingonberry", parts: () => berries(S.lingonberry, 992, K.bilWood, [K.ling, K.lingB], K.red, 0.034, 2) },
  crowberry: { name: "meadow-green-crowberry", parts: () => berries(S.crowberry, 993, K.bilWood, [K.crow, K.crowB], K.black, 0.045, 3) },
  cloudberry: { name: "meadow-green-cloudberry", parts: cloudberry },
  garlic: { name: "meadow-garlic", parts: garlic }, bluebells: { name: "meadow-bluebells", parts: bluebells }, foxglove: { name: "meadow-foxglove", parts: foxglove }, cowparsley: { name: "meadow-cowparsley", parts: cowparsley },
  nettle: { name: "meadow-green-nettle", parts: nettle }, moss: { name: "meadow-green-moss", parts: moss }, litter: { name: "meadow-green-leaves", parts: litter },
  cep: { name: "meadow-green-ceps", parts: () => shrooms(994, [K.cap], 6, 0.75) }, agaric: { name: "meadow-green-agarics", parts: () => shrooms(995, [K.capRed], 6, 0.6) }, chanterelle: { name: "meadow-green-chanterelles", parts: () => shrooms(996, [K.capGold], 11, -0.25, K.capGold, K.capGold) },
  bulrush: { name: "meadow-green-bulrush", parts: bulrush }, softrush: { name: "meadow-green-rush", parts: softrush }, horsetail: { name: "meadow-green-horsetail", parts: horsetail },
  iris: { name: "meadow-iris", parts: iris }, marigold: { name: "meadow-marigold", parts: marigold }, waterlily: { name: "meadow-waterlily", parts: waterlily },
  marram: { name: "meadow-green-marram", parts: marram }, seaholly: { name: "meadow-seaholly", parts: seaholly }, thrift: { name: "meadow-thrift", parts: thrift },
  avens: { name: "meadow-avens", parts: avens }, saxifrage: { name: "meadow-saxifrage", parts: saxifrage },
};
export type PlantName = keyof typeof PLANTS;
/**
 * What grows on the ground in each kind of country: a plant, how much of it (against the others) and how much of the ground it
 * likes there (1: all over, small: only here and there, in patches of its own). `full`: how many of the grid's cells hold one at the most;
 * `also`: small things that come up between the others, and how often.
 */
export const UNDER: Partial<Record<Biome, { full: number; grow: readonly [PlantName, number, number][]; also?: readonly [PlantName, number][] }>> = {
  greenwood: { full: 0.85, grow: [["bracken", 1, 0.45], ["fern", 0.9, 0.5], ["garlic", 1, 0.4], ["bluebells", 1, 0.4], ["bilberry", 0.6, 0.3], ["foxglove", 0.5, 0.25], ["nettle", 0.4, 0.2]], also: [["litter", 0.2], ["cep", 0.03], ["agaric", 0.03], ["chanterelle", 0.02], ["moss", 0.05]] },
  pinewood: { full: 0.84, grow: [["bilberry", 1.1, 0.55], ["lingonberry", 1, 0.5], ["fern", 0.8, 0.4], ["bracken", 0.4, 0.25], ["horsetail", 0.5, 0.2]], also: [["moss", 0.12], ["cep", 0.04], ["agaric", 0.05], ["chanterelle", 0.03]] },
  oldwood: { full: 0.92, grow: [["fern", 1.3, 0.65], ["moss", 1, 0.55], ["bilberry", 0.7, 0.4], ["garlic", 0.6, 0.3], ["bracken", 0.6, 0.35], ["horsetail", 0.4, 0.2]], also: [["moss", 0.16], ["litter", 0.12], ["agaric", 0.05], ["chanterelle", 0.05], ["cep", 0.04]] },
  ironwood: { full: 0.6, grow: [["moss", 0.6, 0.35], ["lingonberry", 1, 0.5], ["fern", 0.9, 0.45], ["crowberry", 0.6, 0.35]], also: [["moss", 0.07], ["agaric", 0.08], ["chanterelle", 0.03]] },
  meadow: { full: 0.2, grow: [["thistle", 0.8, 0.3], ["cowparsley", 1, 0.4], ["foxglove", 0.4, 0.15], ["nettle", 0.4, 0.15]] },
  heath: { full: 0.62, grow: [["heather", 1.5, 0.8], ["crowberry", 0.8, 0.4], ["lingonberry", 0.6, 0.3], ["bilberry", 0.4, 0.25]] },
  bog: { full: 0.55, grow: [["cottongrass", 1.2, 0.6], ["softrush", 1, 0.5], ["cloudberry", 0.8, 0.4], ["marigold", 0.6, 0.3], ["horsetail", 0.6, 0.3], ["crowberry", 0.3, 0.2]], also: [["moss", 0.1]] },
  bank: { full: 0.6, grow: [["iris", 1, 0.5], ["softrush", 0.9, 0.5], ["marigold", 0.8, 0.45], ["bulrush", 0.8, 0.4], ["nettle", 0.4, 0.2]] },
  shore: { full: 0.42, grow: [["marram", 1.6, 0.8], ["seaholly", 0.7, 0.35], ["thrift", 0.8, 0.4]] },
  fell: { full: 0.34, grow: [["avens", 1, 0.5], ["saxifrage", 1, 0.5], ["crowberry", 0.8, 0.4], ["heather", 0.5, 0.25]] },
};
