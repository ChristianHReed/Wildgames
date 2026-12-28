/**
 * The trolls of the crags (trolls.ts), as models: three of them, none like another and none like a person. Mossback, as broad as
 * a cart with a wood growing on her back; Longshanks, all arms and nose, with hair like roots; and Cragjaw, who is half
 * rock already. Crisp flat facets, each a little different in colour, as all the new people and creatures are.
 *
 * Own frame: +z ahead, y up, metres, standing on y = 0. Each is made once, in parts on joints (`Parts`), and `drawTroll`
 * sets the parts by a `Pose`. `stone` (0..1) turns one to rock, from its feet up, as the sun does.
 */
import { Low, ball, clamp, hx, loft, mix, shade, tube, type RGB, type V3 } from "../farm/lowmesh";
import { child, mm, rx, ry, rz, type Frame } from "../island/chain/beasts";

export type TrollId = "mossback" | "longshanks" | "cragjaw";
export const TROLL_IDS: readonly TrollId[] = ["mossback", "longshanks", "cragjaw"];

/** a number from 0 to 1 for a place: which shade a facet has, how far a corner is pushed */
const chance = (x: number, y: number, z: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return v - Math.floor(v); };
/** each facet a little lighter or darker than the next, and its corners a little off the true: hewn, not turned */
const hewn = (m: Low, rough = 0, tones = 0.13) => {
  if (rough) m.move((p) => { const q = p.map((v) => Math.round(v * 500) / 500) as V3; return [p[0] + (chance(q[0], q[1], q[2]) - 0.5) * rough, p[1] + (chance(q[1], q[2], q[0]) - 0.5) * rough, p[2] + (chance(q[2], q[0], q[1]) - 0.5) * rough]; });
  const was = new Map<string, RGB>(); let i = 0;
  m.colour((c) => { const t = m.t, k: RGB = [t[i * 12 + 9]!, t[i * 12 + 10]!, t[i * 12 + 11]!]; i++; const key = c.map((v) => v.toFixed(3)).join(); let s = was.get(key); if (!s) was.set(key, (s = shade(k, 1 - tones / 2 + tones * chance(c[0] * 3, c[1] * 3, c[2] * 3)))); return s; });
  return m;
};

/** a ring of a body: how high, half its width, how far to the front and to the back of x = 0, how square (2: an oval) */
type Ring = readonly [y: number, w: number, front: number, back: number, square?: number, x?: number];
const body = (n: number, rows: readonly Ring[], k: RGB | ((row: number, side: number) => RGB)) => loft(rows.map(([y, w, f, b, sq = 2.4, x0 = 0]) => Array.from({ length: n }, (_, i): V3 => {
  // (side 0 is the front; it goes round by +x)
  const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), r = (Math.abs(s) ** sq + Math.abs(c) ** sq) ** (-1 / sq), mid = (f - b) / 2, deep = (f + b) / 2;
  return [x0 + w * s * r, y, mid + deep * c * r];
})), k);
/** a pointed thing from a to b */
const spike = (a: V3, b: V3, r: number, k: RGB, n = 4, bend: V3 = [0, 0, 0]) => tube([a, [(a[0] + b[0]) / 2 + bend[0], (a[1] + b[1]) / 2 + bend[1], (a[2] + b[2]) / 2 + bend[2]], b], [r, r * 0.72, 0.004], k, n);
/** a rock, hewn */
/** hide that is not all one colour: darker blotches, and lichen in a few places */
const blotched = (m: Low, dark: RGB, lichen: RGB) => m.colour((c) => { const a = chance(Math.round(c[0] * 3.2), Math.round(c[1] * 3.2), Math.round(c[2] * 3.2)); return a < 0.16 ? dark : a > 0.95 ? lichen : null; });
const rock = (c: V3, r: number, k: RGB, up = 0.8, n = 6) => hewn(ball(c, r, r * up, r * 0.9, k, n, 4), r * 0.32);
const both = (m: Low) => new Low().add(m, m.mirrored());

const MOSS = hx("#5f7a3a"), MOSSD = hx("#42592c"), MOSSL = hx("#86a04c"), BARK = hx("#5a4632"), IVORY = hx("#e4d6b2"), IVORYD = hx("#bfa878"), INK = hx("#17130f");
const LEATHER = hx("#6e4327"), LEATHERD = hx("#4a2d1c"), FUR = hx("#7d6a4c"), FURD = hx("#5b4a34"), IRON = hx("#5d6266"), GOLD = hx("#d6a23a"), ROCKS = [hx("#7f8078"), hx("#6a6c68"), hx("#95958a")] as const;
/** eyes that give off their own light (farm/viewer.ts: a colour past white) */
const lit = (c: RGB): RGB => [c[0] + 2, c[1] + 2, c[2] + 2];

type Skin = { base: RGB; dark: RGB; light: RGB; nose: RGB; eye: RGB };
type Shape = {
  skin: Skin;
  /** how high the hip joint is, how far apart; the torso from the hip to the shoulders, and how far it leans; the neck's root on it */
  hip: number; legX: number; thigh: number; shin: number; lean: number; neck: V3;
  shoulder: V3; upper: number; fore: number; tail: V3;
  /** how it stands: arms out from the side */
  out: number;
};
export type Parts = { torso: Float32Array; head: Float32Array; jaw: Float32Array; armL: Float32Array; armR: Float32Array; foreL: Float32Array; foreR: Float32Array; thighL: Float32Array; thighR: Float32Array; shinL: Float32Array; shinR: Float32Array; tail: Float32Array; club: Float32Array; purse: Float32Array };
export const SHAPES: Record<TrollId, Shape> = {
  mossback: { skin: { base: hx("#8a8464"), dark: hx("#68644c"), light: hx("#a89f7a"), nose: hx("#a9745a"), eye: hx("#ffc94a") }, hip: 1.12, legX: 0.4, thigh: 0.52, shin: 0.6, lean: 0.3, neck: [0, 1.38, 0.62], shoulder: [0.94, 1.42, 0.12], upper: 0.98, fore: 0.98, tail: [0, 0.12, -0.5], out: 0.16 },
  longshanks: { skin: { base: hx("#6d8088"), dark: hx("#4f6069"), light: hx("#8fa1a2"), nose: hx("#a87b7e"), eye: hx("#d8f06a") }, hip: 1.72, legX: 0.27, thigh: 0.84, shin: 0.88, lean: 0.36, neck: [0, 1.52, 0.44], shoulder: [0.6, 1.36, 0.02], upper: 1.16, fore: 1.22, tail: [0, 0.08, -0.26], out: 0.1 },
  cragjaw: { skin: { base: hx("#a07a5c"), dark: hx("#7a5a44"), light: hx("#bd9572"), nose: hx("#8d4f3e"), eye: hx("#ff8a3a") }, hip: 1.02, legX: 0.44, thigh: 0.48, shin: 0.54, lean: 0.2, neck: [0, 1.3, 0.5], shoulder: [1.02, 1.28, 0.06], upper: 0.86, fore: 0.94, tail: [0, 0.1, -0.5], out: 0.24 },
};

/** a face looking along +z: brow, sunk eyes, cheeks, a great nose, tusks */
function heads(id: TrollId): { head: Low; jaw: Low } {
  const { skin: s } = SHAPES[id], head = new Low(), jaw = new Low();
  const N = 10, tone = (_r: number, i: number) => (i === 0 || i === 1 || i === N - 1 ? s.light : i > 3 && i < 7 ? s.dark : s.base);
  if (id === "mossback") {
    head.add(hewn(body(N, [[-0.24, 0.26, 0.36, 0.2], [-0.12, 0.37, 0.5, 0.3], [0.04, 0.42, 0.52, 0.36], [0.2, 0.4, 0.42, 0.38], [0.36, 0.32, 0.34, 0.32], [0.48, 0.15, 0.16, 0.18]], tone), 0.03));
    head.add(hewn(tube([[-0.43, 0.2, 0.3], [-0.2, 0.25, 0.53], [0, 0.18, 0.58], [0.2, 0.25, 0.53], [0.43, 0.2, 0.3]], [0.06, 0.12, 0.1, 0.12, 0.06], s.dark, 6), 0.02)); // the brow
    head.add(hewn(tube([[0, 0.16, 0.5], [0, 0.05, 0.72], [0, -0.13, 0.86], [0, -0.26, 0.8]], [0.1, 0.16, 0.19, 0.07], s.nose, 7), 0.03)); // the nose
    head.add(both(new Low().add(ball([0.11, -0.12, 0.72], 0.1, 0.09, 0.11, s.nose, 6, 4), ball([0.31, -0.06, 0.4], 0.13, 0.12, 0.14, s.light, 6, 4))));
    head.add(both(eyeOf(0.185, 0.1, 0.5, 0.062, s.eye)));
    head.add(both(earOf(0.38, 0.1, 0.0, 0.44, 0.17, 0.14, s)));
    jaw.add(hewn(body(8, [[-0.24, 0.2, 0.4, 0.06], [-0.14, 0.33, 0.56, 0.16], [0, 0.34, 0.55, 0.2]], (_r, i) => (i < 2 || i > 6 ? s.light : s.base)), 0.02));
    jaw.add(both(spike([0.2, -0.04, 0.5], [0.27, 0.28, 0.56], 0.065, IVORY, 5, [0.05, 0, 0.05])), both(spike([0.08, -0.02, 0.55], [0.08, 0.1, 0.57], 0.035, IVORYD, 4)));
    // moss for hair, hanging over the ears, and a toadstool or two
    for (const [x, y, z, l, k] of [[0.1, 0.5, 0.12, 0.3, MOSS], [-0.12, 0.5, 0.08, 0.34, MOSSL], [0.28, 0.4, -0.02, 0.5, MOSSD], [-0.28, 0.4, -0.02, 0.46, MOSS], [0.02, 0.5, -0.12, 0.5, MOSSD], [0.2, 0.42, -0.2, 0.5, MOSS], [-0.2, 0.42, -0.2, 0.52, MOSSL]] as const) head.add(hewn(tube([[x * 0.6, y - 0.02, z], [x * 1.25, y - l * 0.25, z * 1.2], [x * 1.55, y - l, z * 1.3 - 0.04]], [0.11, 0.1, 0.01], k, 5, 0.6), 0.02));
    for (const [x, y, z, r] of [[-0.2, 0.5, 0.14, 0.07], [-0.09, 0.55, 0.06, 0.05]] as const) head.add(tube([[x, y - 0.06, z], [x, y + 0.05, z]], [0.02, 0.018], IVORY, 5), hewn(ball([x, y + 0.06, z], r, r * 0.6, r, hx("#b2442f"), 7, 3)));
  } else if (id === "longshanks") {
    head.add(hewn(body(N, [[-0.2, 0.15, 0.3, 0.1], [-0.08, 0.23, 0.38, 0.2], [0.08, 0.26, 0.36, 0.28], [0.24, 0.27, 0.3, 0.32], [0.4, 0.23, 0.22, 0.3], [0.52, 0.12, 0.1, 0.18]], tone), 0.025));
    head.add(hewn(tube([[-0.28, 0.22, 0.2], [-0.13, 0.27, 0.35], [0, 0.19, 0.4], [0.13, 0.27, 0.35], [0.28, 0.22, 0.2]], [0.035, 0.075, 0.07, 0.075, 0.035], s.dark, 6), 0.015));
    head.add(hewn(tube([[0, 0.18, 0.34], [0, 0.13, 0.58], [0, -0.02, 0.84], [0, -0.22, 0.98], [0, -0.32, 0.94]], [0.07, 0.1, 0.095, 0.1, 0.03], s.nose, 7), 0.02));
    head.add(rock([0.05, 0.13, 0.72], 0.045, s.nose), both(ball([0.19, 0.0, 0.26], 0.085, 0.1, 0.1, s.light, 6, 4)));
    head.add(both(eyeOf(0.12, 0.13, 0.35, 0.052, s.eye)));
    head.add(both(earOf(0.24, 0.12, -0.02, 0.6, 0.12, 0.3, s)));
    jaw.add(hewn(body(8, [[-0.3, 0.07, 0.36, 0.0], [-0.17, 0.16, 0.42, 0.06], [0, 0.2, 0.37, 0.12]], (_r, i) => (i < 2 || i > 6 ? s.light : s.base)), 0.015));
    jaw.add(spike([0.11, -0.03, 0.34], [0.13, 0.15, 0.38], 0.03, IVORY, 4), spike([-0.1, -0.03, 0.34], [-0.13, 0.2, 0.39], 0.034, IVORY, 4), spike([0.02, -0.02, 0.38], [0.02, 0.06, 0.39], 0.022, IVORYD, 4));
    // hair like roots, and a beard of the same
    const R = [hx("#3d3a30"), hx("#565039"), hx("#6b6a45")] as const;
    for (let i = 0; i < 15; i++) { const a = -2.2 + (i / 14) * 4.4, x = Math.sin(a), z = -Math.cos(a), l = 0.6 + chance(i, 1, 2) * 0.5; head.add(hewn(tube([[x * 0.08, 0.5, z * 0.08 - 0.03], [x * 0.3, 0.36, z * 0.32 - 0.04], [x * 0.36, 0.36 - l * 0.55, z * 0.42 - 0.06], [x * (0.3 + chance(i, 5, 1) * 0.14), 0.36 - l, z * 0.44 - 0.05]], [0.07, 0.068, 0.045, 0.004], R[i % 3]!, 4), 0.02)); }
    for (let i = 0; i < 5; i++) jaw.add(hewn(tube([[(i - 2) * 0.05, -0.2, 0.3], [(i - 2) * 0.065, -0.4, 0.34], [(i - 2) * 0.05, -0.52 - (i % 2) * 0.12, 0.28]], [0.045, 0.034, 0.003], R[(i + 1) % 3]!, 4), 0.01));
  } else {
    head.add(hewn(body(N, [[-0.2, 0.28, 0.3, 0.16, 3], [-0.06, 0.38, 0.42, 0.28, 3], [0.1, 0.39, 0.42, 0.32, 3], [0.24, 0.36, 0.34, 0.32, 3], [0.36, 0.22, 0.2, 0.24, 3]], tone), 0.03));
    head.add(hewn(tube([[-0.42, 0.22, 0.24], [-0.2, 0.2, 0.46], [0, 0.13, 0.5], [0.2, 0.2, 0.46], [0.42, 0.22, 0.24]], [0.08, 0.13, 0.11, 0.13, 0.08], ROCKS[1], 5), 0.04)); // a brow of stone
    head.add(hewn(tube([[0, 0.1, 0.4], [0, 0.0, 0.6], [0, -0.1, 0.62]], [0.09, 0.17, 0.1], s.nose, 6), 0.03), both(ball([0.12, -0.07, 0.53], 0.09, 0.08, 0.1, s.nose, 5, 4)));
    head.add(both(eyeOf(0.18, 0.05, 0.42, 0.055, s.eye)));
    head.add(both(earOf(0.36, 0.06, -0.04, 0.26, 0.13, 0.02, s)));
    // slabs of rock up over the skull
    for (const [x, y, z, r] of [[0, 0.4, 0.02, 0.24], [0.22, 0.36, -0.08, 0.17], [-0.23, 0.35, -0.06, 0.18], [0.08, 0.5, -0.12, 0.15], [-0.1, 0.36, -0.26, 0.18]] as const) head.add(rock([x, y, z], r, ROCKS[Math.floor(chance(x, y, z) * 3)]!, 0.9, 5));
    jaw.add(hewn(body(8, [[-0.36, 0.26, 0.42, 0.04, 3.4], [-0.22, 0.42, 0.6, 0.14, 3.4], [0, 0.42, 0.56, 0.2, 3.4]], (r, i) => (r === 0 ? ROCKS[i % 3]! : i < 2 || i > 6 ? s.light : s.base)), 0.03));
    jaw.add(both(spike([0.3, -0.05, 0.42], [0.42, 0.36, 0.5], 0.085, IVORY, 5, [0.06, 0, 0.04])), both(spike([0.14, -0.02, 0.52], [0.15, 0.13, 0.55], 0.045, IVORYD, 4)), spike([0, -0.02, 0.56], [0.01, 0.09, 0.57], 0.036, IVORY, 4));
  }
  return { head, jaw };
}
/** a small burning eye in a dark socket */
function eyeOf(x: number, y: number, z: number, r: number, k: RGB) {
  return new Low().add(ball([x, y, z - r * 0.5], r * 1.5, r * 1.2, r, INK, 7, 4), ball([x, y, z + r * 0.25], r, r * 0.8, r * 0.62, lit(k), 6, 4), ball([x - r * 0.1, y, z + r * 0.8], r * 0.3, r * 0.55, r * 0.22, INK, 5, 3));
}
/** a long ear out to the side: `len` long, `h` half its height, `up` how far its tip stands over its root */
function earOf(x: number, y: number, z: number, len: number, h: number, up: number, s: Skin) {
  const m = tube([[x - 0.06, y, z], [x + len * 0.3, y + up * 0.3 + 0.02, z - 0.04], [x + len * 0.7, y + up * 0.7, z - 0.12], [x + len, y + up, z - 0.2]], [h * 0.6, h, h * 0.6, 0.006], s.base, 6, 0.35);
  m.colour((_c, n) => (n[2] > 0.5 ? mix(s.nose, s.base, 0.35) : null));
  return hewn(m, 0.012);
}
/** a hand at the end of an arm (y = -len): a palm and four blunt fingers, half closed, with nails */
function hand(m: Low, len: number, r: number, s: Skin, q: number) {
  m.add(hewn(body(7, [[-len - r * 1.5, r * 0.8, r * 0.8, r * 0.5], [-len - r * 0.7, r * 1.1, r * 0.95, r * 0.7], [-len + r * 0.3, r * 0.75, r * 0.7, r * 0.7]], s.base), r * 0.12));
  for (let i = 0; i < 3; i++) { const z = (i - 1) * r * 0.72, y = -len - r * 1.35; m.add(hewn(tube([[q * r * 0.3, y, z], [q * r * 0.42, y - r * 0.85, z * 1.12], [q * -r * 0.25, y - r * 1.45, z * 1.05]], [r * 0.34, r * 0.36, r * 0.2], i & 1 ? s.light : s.base, 5), r * 0.06), spike([q * -r * 0.18, y - r * 1.36, z * 1.05], [q * -r * 0.66, y - r * 1.62, z * 1.05], r * 0.16, IVORYD, 4)); }
  m.add(hewn(tube([[q * -r * 0.3, -len - r * 0.4, r * 0.7], [q * -r * 0.75, -len - r * 1.1, r * 1.05], [q * -r * 0.7, -len - r * 1.75, r * 0.75]], [r * 0.34, r * 0.34, r * 0.16], s.light, 5), r * 0.06));
}

function torsoOf(id: TrollId): Low {
  const { skin: s, shoulder } = SHAPES[id], t = new Low(), N = 12, tone = (_r: number, i: number) => (i <= 1 || i === N - 1 ? s.light : i >= 5 && i <= 7 ? s.dark : s.base);
  // (it is drawn leaning: here the spine runs up y, and drawTroll tilts it)
  if (id === "mossback") {
    t.add(hewn(body(N, [[-0.3, 0.4, 0.36, 0.4], [-0.08, 0.68, 0.62, 0.56], [0.22, 0.82, 0.8, 0.62], [0.55, 0.84, 0.8, 0.68], [0.9, 0.9, 0.66, 0.76], [1.22, 0.98, 0.56, 0.8], [1.5, 0.86, 0.44, 0.7], [1.7, 0.48, 0.26, 0.46]], tone).slice((p) => p[1] - 0.38, (p) => p[1] - 1.05), 0.07, 0.2));
    blotched(t, s.dark, mix(s.base, MOSS, 0.55)); t.add(hewn(ball([0, 0.2, 0.8], 0.09, 0.07, 0.03, s.dark, 6, 3), 0.01), hewn(tube([[-0.56, 0.72, 0.6], [0, 0.62, 0.8], [0.56, 0.72, 0.6]], [0.03, 0.055, 0.03], s.dark, 4), 0.02)); // (the fold over its belly)
    t.add(both(hewn(ball([0.4, 1.12, 0.44], 0.4, 0.27, 0.22, s.light, 8, 4), 0.03)));
    t.add(both(rock([shoulder[0] - 0.08, shoulder[1] + 0.08, 0.02], 0.42, s.base, 0.92, 8)));
    // the wood on her back: hummocks of moss, stones, ferns, toadstools, and a young spruce
    for (let row = 0; row < 4; row++) for (let i = 0; i < 11; i++) { // (a mantle of it, one ragged row over the next, from low on the back up over the shoulders)
      const a = ((i + (row & 1) * 0.5) / 10.5 - 0.5) * (3.1 + row * 0.42), y = 0.82 + row * 0.3, w = [0.86, 0.94, 1.06, 0.92][row]!, d = [0.74, 0.84, 0.86, 0.66][row]!, l = 0.42 + chance(i, row, 9) * 0.28, x = Math.sin(a), z = -Math.cos(a);
      t.add(hewn(tube([[x * w * 0.82, y + 0.12, z * d * 0.82], [x * w * 1.04, y - 0.06, z * d * 1.06], [x * w * 1.03, y - l, z * d * 1.1]], [0.15, 0.2, 0.015], [MOSS, MOSSD, MOSSL, MOSS, mix(MOSSD, BARK, 0.4)][(i * 2 + row) % 5]!, 5, 0.45), 0.05));
    }
    for (const [x, y, z, r] of [[0.5, 1.5, -0.5, 0.24], [-0.72, 1.1, -0.6, 0.22], [0.2, 0.75, -0.8, 0.26], [-0.6, 1.72, -0.1, 0.2]] as const) t.add(rock([x, y, z], r, ROCKS[Math.floor(r * 100) % 3]!, 0.8, 6));
    for (const [x, y, z] of [[0.5, 1.72, -0.3], [-0.55, 1.62, -0.36], [-0.1, 1.45, -0.85], [0.62, 1.2, -0.72]] as const) for (let k = 0; k < 6; k++) { const a = k * 1.05 + x * 9; t.add(tube([[x, y, z], [x + Math.sin(a) * 0.14, y + 0.24, z + Math.cos(a) * 0.14], [x + Math.sin(a) * 0.33, y + 0.2, z + Math.cos(a) * 0.33]], [0.02, 0.05, 0.004], k & 1 ? MOSSL : MOSS, 4, 0.3)); }
    const bx = -0.28, bz = -0.56, by = 1.55; t.add(tube([[bx, by, bz], [bx - 0.03, by + 0.6, bz - 0.12], [bx - 0.02, by + 1.2, bz - 0.2]], [0.055, 0.04, 0.01], BARK, 5));
    for (let k = 0; k < 4; k++) t.add(hewn(body(7, [[by + 0.22 + k * 0.25, 0.36 - k * 0.075, 0.36 - k * 0.075, 0.36 - k * 0.075, 2], [by + 0.56 + k * 0.25, 0.03, 0.03, 0.03, 2]], k & 1 ? hx("#2f5535") : hx("#3b6640")).shift(bx - 0.02, 0, bz - 0.06 - k * 0.04), 0.05));
  } else if (id === "longshanks") {
    t.add(hewn(body(N, [[-0.24, 0.22, 0.2, 0.22], [-0.05, 0.38, 0.32, 0.3], [0.2, 0.44, 0.46, 0.3], [0.42, 0.42, 0.42, 0.3], [0.72, 0.42, 0.28, 0.36], [1.05, 0.55, 0.3, 0.42], [1.32, 0.56, 0.26, 0.42], [1.5, 0.3, 0.18, 0.28]], tone).slice((p) => p[1] - 0.3, (p) => p[1] - 0.88), 0.045, 0.2)); blotched(t, s.dark, s.light);
    for (let k = 0; k < 3; k++) t.add(both(hewn(tube([[0.06, 0.7 + k * 0.17, 0.3 - k * 0.0], [0.28, 0.74 + k * 0.17, 0.27], [0.45, 0.82 + k * 0.17, 0.08]], [0.028, 0.04, 0.02], s.light, 4), 0.01))); // ribs
    for (let k = 0; k < 7; k++) t.add(hewn(ball([0, 0.2 + k * 0.2, -0.31 - (k > 2 ? 0.1 : 0)], 0.075, 0.075, 0.09, s.dark, 5, 4), 0.02)); // the knobs of its spine
    t.add(both(rock([shoulder[0] - 0.03, shoulder[1] + 0.02, 0], 0.2, s.base, 1, 7)), hewn(tube([[0, 1.3, -0.02], [0, 1.44, 0.2], [0, 1.52, 0.4]], [0.24, 0.17, 0.15], s.base, 8), 0.02));
    // a cloak of stolen sheepskins over one shoulder
    for (let i = 0; i < 13; i++) { const a = -2.6 + i * 0.44, x = Math.sin(a) * 0.52, z = -Math.cos(a) * 0.36 - 0.02, l = 0.42 + chance(i, 2, 9) * 0.3; t.add(hewn(tube([[x * 0.75, 1.46, z * 0.75], [x * 1.18, 1.36, z * 1.2], [x * 1.2, 1.36 - l, z * 1.28]], [0.1, 0.13, 0.012], i % 3 ? FUR : FURD, 4, 0.55), 0.03)); }
  } else {
    t.add(hewn(body(N, [[-0.3, 0.42, 0.36, 0.4, 3], [-0.06, 0.72, 0.56, 0.56, 3], [0.25, 0.84, 0.7, 0.62, 3], [0.6, 0.9, 0.66, 0.66, 3], [0.95, 1.02, 0.6, 0.7, 3], [1.28, 1.02, 0.5, 0.66, 3], [1.5, 0.66, 0.34, 0.48, 3]], tone).slice((p) => p[1] - 0.42, (p) => p[1] - 0.78), 0.07, 0.2)); blotched(t, s.dark, ROCKS[2]);
    t.add(hewn(tube([[-0.6, 0.66, 0.56], [0, 0.56, 0.7], [0.6, 0.66, 0.56]], [0.03, 0.055, 0.03], s.dark, 4), 0.02));
    t.add(both(hewn(ball([0.42, 1.0, 0.42], 0.42, 0.28, 0.2, s.light, 7, 4), 0.04)));
    // plates of rock: over the shoulders and all down the back, the biggest standing up like tors
    for (const q of [-1, 1]) for (const [x, y, z, r] of [[1.02, 1.36, 0.02, 0.46], [0.74, 1.56, -0.1, 0.36], [1.22, 1.12, 0.0, 0.3]] as const) t.add(rock([q * x, y + (q > 0 ? 0.03 : 0), z], r, ROCKS[Math.floor(chance(x * q, y, r) * 3)]!, 0.85, 6));
    for (let i = 0; i < 14; i++) { const v = i / 13, a = (chance(i, 4, 8) - 0.5) * 2.1, y = 0.3 + v * 1.2; t.add(rock([Math.sin(a) * 0.8, y, -Math.cos(a) * 0.62], 0.26 + chance(i, 9, 5) * 0.15, ROCKS[i % 3]!, 0.9, 5)); }
    for (const [x, y, z, h, r] of [[0.3, 1.45, -0.42, 0.6, 0.18], [-0.26, 1.45, -0.46, 0.74, 0.2], [0.02, 1.2, -0.72, 0.5, 0.16], [0.62, 1.4, -0.34, 0.4, 0.14], [-0.66, 1.38, -0.32, 0.46, 0.15]] as const) t.add(hewn(tube([[x, y - 0.2, z], [x * 1.05, y + h * 0.5, z - 0.12], [x * 1.12, y + h, z - 0.26]], [r, r * 0.8, r * 0.22], ROCKS[Math.floor(chance(x, h, 1) * 3)]!, 5), 0.05));
    for (const [x, y, z] of [[0.9, 1.78, 0.02], [-0.72, 1.86, -0.08], [0.1, 1.5, -0.7]] as const) t.add(rock([x, y - 0.06, z], 0.17, MOSS, 0.5, 6));
  }
  // a hide round its middle on a rope belt; what hangs from it is its own
  const wide = id === "longshanks" ? 0.42 : id === "mossback" ? 0.76 : 0.78, deep = id === "longshanks" ? 0.36 : 0.66, len = id === "longshanks" ? 0.62 : 0.5;
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), l = len * (0.8 + chance(i, 6, 3) * 0.5), w = wide * 0.27; t.add(hewn(tube([[x * wide * 0.96, 0.06, z * deep], [x * wide * 1.06, -l * 0.5, z * deep * 1.05], [x * wide * 0.98, -l, z * deep * 0.98]], [w, w * 1.05, w * 0.12], i % 4 === 1 ? FURD : i % 2 ? LEATHER : FUR, 5, 0.42), 0.02)); }
  t.add(hewn(tube(Array.from({ length: 13 }, (_, i): V3 => { const a = (i / 12) * Math.PI * 2; return [Math.sin(a) * wide * 1.07, 0.06, Math.cos(a) * deep * 1.1]; }), Array(13).fill(id === "longshanks" ? 0.045 : 0.065), LEATHERD, 5), 0.01));
  if (id === "cragjaw") for (const [x, y] of [[-0.3, 0.02], [0.02, -0.02], [0.32, 0.03]] as const) t.add(hewn(ball([x, y - 0.1, 0.76], 0.1, 0.12, 0.08, IVORY, 7, 5), 0.02), both(ball([0.04, 0, 0], 0.026, 0.03, 0.02, INK, 5, 3)).shift(x, y - 0.08, 0.83)); // (three sheep's skulls)
  if (id === "longshanks") t.add(tube([[-0.36, 0.02, 0.16], [-0.42, -0.3, 0.2]], [0.012, 0.012], LEATHERD, 4), hewn(body(7, [[-0.52, 0.12, 0.12, 0.12, 2], [-0.36, 0.1, 0.1, 0.1, 2], [-0.29, 0.03, 0.03, 0.03, 2]], IRON).shift(-0.42, 0, 0.2), 0.004)); // (a stolen cowbell)
  return t;
}

function limbs(id: TrollId) {
  const S = SHAPES[id], s = S.skin, big = id === "longshanks" ? 0.62 : id === "mossback" ? 1 : 1.12;
  const arm = (q: number) => { const m = hewn(body(8, [[-S.upper - 0.06, 0.15 * big, 0.16 * big, 0.16 * big], [-S.upper * 0.72, 0.18 * big, 0.2 * big, 0.18 * big], [-S.upper * 0.38, 0.25 * big, 0.27 * big, 0.22 * big], [-0.04, 0.27 * big, 0.28 * big, 0.26 * big], [0.14, 0.14 * big, 0.14 * big, 0.14 * big]], (_r, i) => (i === (q > 0 ? 2 : 6) ? s.light : i > 2 && i < 6 ? s.dark : s.base)), 0.05, 0.2); if (id === "cragjaw") m.add(rock([q * 0.2, -0.3, 0], 0.24, ROCKS[1], 1, 5), rock([q * 0.17, -0.62, -0.02], 0.18, ROCKS[2], 1, 5)); return m; };
  const fore = (q: number) => {
    const r = 0.2 * big, m = hewn(body(8, [[-S.fore - 0.02, 0.15 * big, 0.15 * big, 0.15 * big], [-S.fore * 0.7, 0.2 * big, 0.21 * big, 0.2 * big], [-S.fore * 0.3, 0.26 * big, 0.26 * big, 0.25 * big], [0.02, 0.18 * big, 0.17 * big, 0.2 * big], [0.12, 0.1 * big, 0.1 * big, 0.1 * big]], (_r, i) => (i < 2 || i === 7 ? s.light : i > 2 && i < 6 ? s.dark : s.base)), 0.05, 0.2);
    m.add(hewn(ball([0, 0.03, -0.12 * big], 0.12 * big, 0.12 * big, 0.12 * big, s.dark, 6, 4), 0.02)); hand(m, S.fore, r * (id === "longshanks" ? 1.15 : 1), s, q);
    if (id === "mossback") for (let k = 0; k < 6; k++) { const a = k * 1.05; m.add(hewn(tube([[Math.sin(a) * 0.22, -0.36, Math.cos(a) * 0.22], [Math.sin(a) * 0.28, -0.52, Math.cos(a) * 0.28 - 0.02], [Math.sin(a) * 0.24, -0.72, Math.cos(a) * 0.24 - 0.05]], [0.1, 0.09, 0.008], k & 1 ? MOSS : MOSSD, 4, 0.5), 0.02)); }
    if (id === "cragjaw") m.add(rock([q * 0.2, -0.44, -0.04], 0.24, ROCKS[0], 1.2, 5)); else if (id === "longshanks") for (const y of [-0.5, -0.62, -0.74]) m.add(tube(Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * Math.PI * 2; return [Math.sin(a) * 0.15, y, Math.cos(a) * 0.15]; }), Array(9).fill(0.026), LEATHER, 4));
    return m;
  };
  const w = id === "longshanks" ? 0.72 : 1.08;
  const thigh = () => hewn(body(8, [[-S.thigh - 0.05, 0.18 * w, 0.2 * w, 0.18 * w], [-S.thigh * 0.5, 0.27 * w, 0.29 * w, 0.25 * w], [0, 0.32 * w, 0.32 * w, 0.32 * w], [0.18, 0.18 * w, 0.18 * w, 0.18 * w]], (_r, i) => (i < 2 || i === 7 ? s.base : s.dark)), 0.03);
  const shin = (q: number) => {
    const L = S.shin, m = hewn(body(8, [[-L + 0.1, 0.18 * w, 0.19 * w, 0.2 * w], [-L * 0.55, 0.2 * w, 0.2 * w, 0.24 * w], [-L * 0.2, 0.22 * w, 0.22 * w, 0.24 * w], [0.05, 0.16 * w, 0.2 * w, 0.14 * w]], (_r, i) => (i < 2 || i === 7 ? s.light : s.base)), 0.025);
    // a broad flat foot, four toes and nails
    m.add(hewn(body(8, [[-L, 0.27 * w, 0.46 * w, 0.28 * w, 2.8], [-L + 0.1, 0.25 * w, 0.42 * w, 0.26 * w, 2.8], [-L + 0.24, 0.15 * w, 0.18 * w, 0.18 * w, 2.4]], s.base), 0.015));
    for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 0.13 * w, r = (k === (q > 0 ? 0 : 3) ? 0.095 : 0.075) * w, z = (0.47 - Math.abs(k - 1.5) * 0.03) * w; m.add(hewn(ball([x, -L + r * 0.85, z], r, r * 0.85, r * 1.35, s.light, 6, 4), 0.01), spike([x, -L + r * 1.1, z + r * 0.9], [x, -L + r * 0.35, z + r * 2.1], r * 0.5, IVORYD, 4)); }
    if (id === "cragjaw") m.add(rock([0, -L * 0.3, 0.19], 0.17, ROCKS[2], 1.2, 5)); else for (let k = 0; k < 7; k++) { const a = k * 0.9; m.add(hewn(tube([[Math.sin(a) * 0.18 * w, -L * 0.3, Math.cos(a) * 0.18 * w], [Math.sin(a) * 0.27 * w, -L * 0.55, Math.cos(a) * 0.27 * w], [Math.sin(a) * 0.25 * w, -L * 0.85, Math.cos(a) * 0.25 * w]], [0.08 * w, 0.09 * w, 0.008], k & 1 ? FUR : FURD, 4, 0.5), 0.015)); }
    return m;
  };
  return { arm, fore, thigh, shin };
}
/** what it hits with, held in the right hand: it lies along +z from the fist */
function clubOf(id: TrollId): Low {
  const m = new Low();
  if (id === "mossback") { // a young tree, roots and all
    m.add(hewn(tube([[0, 0, -0.55], [0.02, 0.02, 0.3], [-0.02, 0, 1.1], [0, 0.03, 1.7]], [0.085, 0.1, 0.14, 0.2], BARK, 7), 0.03));
    for (let k = 0; k < 7; k++) { const a = k * 0.9; m.add(hewn(tube([[Math.sin(a) * 0.1, Math.cos(a) * 0.1, 1.6], [Math.sin(a) * 0.3, Math.cos(a) * 0.3, 1.8], [Math.sin(a + 0.4) * 0.42, Math.cos(a + 0.4) * 0.42, 1.92 + (k % 3) * 0.08]], [0.1, 0.07, 0.008], k & 1 ? BARK : shade(BARK, 0.8), 5), 0.02)); }
    m.add(rock([0.05, 0.05, 1.74], 0.2, ROCKS[0]), rock([0, 0.16, 1.2], 0.1, MOSS, 0.5));
  } else if (id === "longshanks") { // a ship's oar, or it was once, with a stolen scythe's blade lashed on
    m.add(hewn(tube([[0, 0, -0.9], [0.01, 0, 0.4], [0, 0, 1.6]], [0.04, 0.045, 0.05], hx("#7a5a3a"), 6), 0.01));
    m.add(hewn(tube([[0, 0.02, 1.5], [0, -0.22, 1.72], [0, -0.6, 1.74], [0, -0.92, 1.52]], [0.07, 0.085, 0.07, 0.004], hx("#a9b0b2"), 4, 0.22), 0.004));
    for (const z of [1.36, 1.44, 1.52]) m.add(tube(Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6) * Math.PI * 2; return [Math.sin(a) * 0.058, Math.cos(a) * 0.058, z]; }), Array(7).fill(0.018), LEATHERD, 4));
  } else { // a boulder on a trunk
    m.add(hewn(tube([[0, 0, -0.5], [0, 0, 0.5], [0, 0, 1.25]], [0.09, 0.1, 0.12], BARK, 6), 0.02), rock([0, 0, 1.4], 0.42, ROCKS[1], 0.95, 7), rock([0.16, 0.14, 1.62], 0.24, ROCKS[2], 0.9, 6));
    for (const a of [0.4, 2.0, 3.6, 5.2]) m.add(tube([[Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.9], [Math.sin(a) * 0.4, Math.cos(a) * 0.4, 1.35], [Math.sin(a) * 0.22, Math.cos(a) * 0.22, 1.78]], [0.03, 0.035, 0.02], LEATHERD, 4));
  }
  return m;
}
/** the purse the toll goes in, hanging from its belt on the left */
function purseOf(id: TrollId): Low {
  const x = id === "longshanks" ? 0.4 : 0.66, z = id === "longshanks" ? 0.22 : 0.5;
  return new Low().add(hewn(body(7, [[-0.42, 0.1, 0.1, 0.1, 2], [-0.3, 0.17, 0.15, 0.15, 2], [-0.12, 0.12, 0.11, 0.11, 2], [-0.04, 0.05, 0.05, 0.05, 2], [0.02, 0.09, 0.08, 0.08, 2]], LEATHER).shift(x, 0, z), 0.015), tube(Array.from({ length: 7 }, (_, i): V3 => { const a = (i / 6) * Math.PI * 2; return [x + Math.sin(a) * 0.065, -0.05, z + Math.cos(a) * 0.065]; }), Array(7).fill(0.018), GOLD, 4));
}

/** a part with its corners drawn together to a grid of `cell` m, and what that flattens left out: for further off */
function thin(a: Float32Array, cell: number): Float32Array {
  const near = new Map<string, number[]>(), key = (i: number) => `${Math.round(a[i]! / cell)},${Math.round(a[i + 1]! / cell)},${Math.round(a[i + 2]! / cell)}`, out: number[] = [];
  for (let i = 0; i < a.length; i += 7) { const k = key(i), q = near.get(k); if (q) { q[0]! += a[i]!; q[1]! += a[i + 1]!; q[2]! += a[i + 2]!; q[3]!++; } else near.set(k, [a[i]!, a[i + 1]!, a[i + 2]!, 1]); }
  const seen = new Set<string>();
  for (let i = 0; i < a.length; i += 21) {
    const k = [key(i), key(i + 7), key(i + 14)]; if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue;
    const same = [...k].sort().join("|"), lit = a[i + 3]! >= 2; if (seen.has(same) && !lit) continue; seen.add(same);
    k.forEach((q, c) => { const m = near.get(q)!; out.push(m[0]! / m[3]!, m[1]! / m[3]!, m[2]! / m[3]!, a[i + c * 7 + 3]!, a[i + c * 7 + 4]!, a[i + c * 7 + 5]!, a[i + c * 7 + 6]!); });
  }
  return new Float32Array(out);
}
/** the grids of the plainer ones: whole, from some way off, and from far off */
const CELLS = [0, 0.13, 0.26] as const;
const made = new Map<string, Parts>();
export function trollParts(id: TrollId, plain: 0 | 1 | 2 = 0): Parts {
  let p = made.get(`${id}${plain}`); if (p) return p;
  if (plain) { p = Object.fromEntries(Object.entries(trollParts(id)).map(([k, v]) => [k, thin(v, id === "longshanks" ? CELLS[plain] * 0.75 : CELLS[plain])])) as Parts; made.set(`${id}${plain}`, p); return p; }
  const { head, jaw } = heads(id), L = limbs(id), S = SHAPES[id], tail = new Low();
  const long = id === "longshanks" ? 1.3 : 0.9; tail.add(hewn(tube([[0, 0, 0.05], [0, -0.22, -0.24], [0, -long * 0.62, -0.34], [0.06, -long * 0.86, -0.56]], [0.11, 0.085, 0.055, 0.04], S.skin.dark, 6), 0.02));
  for (let k = 0; k < 5; k++) { const a = k * 1.26; tail.add(hewn(tube([[0.06, -long * 0.84, -0.54], [0.06 + Math.sin(a) * 0.1, -long * 0.94 + Math.cos(a) * 0.08, -0.7], [0.08 + Math.sin(a) * 0.04, -long * 0.98, -0.92]], [0.045, 0.055, 0.004], k & 1 ? FURD : BARK, 4), 0.01)); }
  p = { torso: torsoOf(id).mesh(), head: head.mesh(), jaw: jaw.mesh(), armL: L.arm(1).mesh(), armR: L.arm(-1).mesh(), foreL: L.fore(1).mesh(), foreR: L.fore(-1).mesh(), thighL: L.thigh().mesh(), thighR: L.thigh().mesh(), shinL: L.shin(1).mesh(), shinR: L.shin(-1).mesh(), tail: tail.mesh(), club: clubOf(id).mesh(), purse: purseOf(id).mesh() };
  made.set(`${id}0`, p); return p;
}

/** how it stands: angles (rad). Arms and legs swing ahead with +; `outL`, `outR` lift an arm from its side; elbows and knees bend with + */
export type Pose = {
  lean: number; twist: number; sway: number; drop: number;
  look: number; nod: number; jaw: number;
  armL: number; outL: number; elbowL: number; armR: number; outR: number; elbowR: number;
  legL: number; kneeL: number; legR: number; kneeR: number; tail: number;
};
export const stand = (id: TrollId): Pose => ({ lean: SHAPES[id].lean, twist: 0, sway: 0, drop: 0, look: 0, nod: 0, jaw: 0.06, armL: -0.05, outL: SHAPES[id].out, elbowL: 0.95, armR: -0.1, outR: SHAPES[id].out + 0.14, elbowR: 1.75, legL: 0.12, kneeL: 0.2, legR: -0.06, kneeR: 0.16, tail: 0 });
export const blend = (a: Pose, b: Pose, k: number): Pose => { const o = { ...a }; for (const q of Object.keys(a) as (keyof Pose)[]) o[q] = a[q] + (b[q] - a[q]) * k; return o; };

/** how high one stands, about, and the most numbers it takes to draw */
export const TALL: Record<TrollId, number> = { mossback: 2.95, longshanks: 3.5, cragjaw: 2.7 };
export const trollRoom = (id: TrollId) => Object.values(trollParts(id)).reduce((n, p) => n + p.length, 0);
const GREY: RGB = [0.5, 0.5, 0.47];

export type TrollLook = { /** turned to stone so far (0..1) */ stone?: number; club?: boolean; purse?: boolean; /** how plain: 0 close to, 1 from some way off, 2 from far off */ plain?: 0 | 1 | 2 };
/** writes a troll into `out` from `n` on, its feet at the frame's origin; the new end. Where its club's head is goes into `tip`.
 *  `out` must have `trollRoom` left at `n`. (Only ever a Float32Array: fed plain lists as well, the browser gives up on making this fast, and three trolls cost 20 ms a frame in place of 2) */
export function drawTroll(out: Float32Array, n: number, id: TrollId, P: Pose, at: Frame, o: TrollLook = {}, tip?: V3): number {
  const S = SHAPES[id], M = trollParts(id, o.plain), stone = o.stone ?? 0, tall = TALL[id] + 0.7, y0 = at.t[1];
  const put = (part: Float32Array, f: Frame) => {
    const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = f.m as unknown as number[], [tx, ty, tz] = f.t;
    for (let i = 0; i < part.length; i += 7) {
      const x = part[i]!, y = part[i + 1]!, z = part[i + 2]!, wy = ty + a1! * x + b1! * y + c1! * z; let r = part[i + 3]!, g = part[i + 4]!, b = part[i + 5]!;
      if (stone > 0) { // (the grey climbs from its feet; the fire in its eyes goes out last)
        const k = clamp(stone * 1.35 - ((wy - y0) / tall) * 0.35, 0, 1); if (k > 0) { const on = r >= 2; if (on && k > 0.95) { r = g = b = 0.2; } else if (!on) { const l = (r * 0.3 + g * 0.59 + b * 0.11) * 0.62 + 0.2; r += (GREY[0] * l * 1.95 - r) * k; g += (GREY[1] * l * 1.95 - g) * k; b += (GREY[2] * l * 1.95 - b) * k; } }
      }
      out[n++] = tx + a0! * x + b0! * y + c0! * z; out[n++] = wy; out[n++] = tz + a2! * x + b2! * y + c2! * z; out[n++] = r; out[n++] = g; out[n++] = b; out[n++] = 41;
    }
  };
  const root = child(at, 0, S.hip - P.drop, 0, mm(ry(P.twist * 0.25), rz(P.sway))), torso = child(root, 0, 0, 0, mm(ry(P.twist * 0.75), rx(P.lean)));
  put(M.torso, torso); if (o.purse !== false) put(M.purse, torso);
  const head = child(torso, S.neck[0], S.neck[1], S.neck[2], mm(ry(P.look), rx(P.nod - P.lean * 0.9))); put(M.head, head); put(M.jaw, child(head, 0, -0.13, 0.04, rx(P.jaw)));
  for (const q of [1, -1]) {
    const L = q > 0, A = child(torso, q * S.shoulder[0], S.shoulder[1], S.shoulder[2], mm(rz(q * (L ? P.outL : P.outR)), rx(-(L ? P.armL : P.armR) - P.lean))), F = child(A, 0, -S.upper, 0, rx(-(L ? P.elbowL : P.elbowR)));
    put(L ? M.armL : M.armR, A); put(L ? M.foreL : M.foreR, F);
    if (!L && o.club !== false) { const C = child(F, 0, -S.fore - 0.24, 0.02, rx(0.2)); put(M.club, C); if (tip) { const m = C.m as unknown as number[]; for (let a = 0; a < 3; a++) tip[a] = C.t[a]! + m[6 + a]! * 1.6; } }
    const T = child(root, q * S.legX, 0, 0, mm(rz(q * 0.06), rx(-(L ? P.legL : P.legR)))); put(L ? M.thighL : M.thighR, T); put(L ? M.shinL : M.shinR, child(T, 0, -S.thigh, 0, rx(L ? P.kneeL : P.kneeR)));
  }
  if (o.plain !== 2) put(M.tail, child(torso, S.tail[0], S.tail[1], S.tail[2], mm(ry(P.tail), rx(-P.lean))));
  return n;
}
