/**
 * More of the realm's wild animals, as models, so that every kind of country has its own: elk in the bogs, reindeer on the fells, foxes
 * (white ones in the snow), otters and beavers on the rivers, seals on the beaches, wood grouse and ptarmigan, and grey geese. Made like
 * the others (beasts.ts): low-poly parts on the farm animals' skeleton. Own frame: +z ahead, y up, metres, standing on y = 0.
 *
 * The birds fly up when they are frightened: `wingOf` is a wing held out, for the air.
 */
import { addBeast, done, eyes, hull, post, type Build, type Parts, type Row } from "../island/chain/beasts";
import { Low, ball, hx, mix, tube, type RGB, type V3 } from "../farm/lowmesh";
import { build, type Look } from "./beasts";

type Coat = Look["coats"][number];
const coat = (back: string, side: string, belly: string, leg: string, face: string, muzzle: string, ear: string): Coat => ({ back: hx(back), side: hx(side), belly: hx(belly), leg: hx(leg), face: hx(face), muzzle: hx(muzzle), ear: hx(ear) });
const times = (k: number, r: Row[]): Row[] => r.map((q) => q.map((v) => v! * k) as unknown as Row);
const HORN = hx("#cdb48a"), PALE = hx("#efe6d3");

// ── elk ── (tall on long pale legs, a hump at the shoulder, a heavy nose, a beard under the chin; the bull's antlers are shovels)
const elk = (bull: boolean): Look => {
  const s = bull ? 1.06 : 0.96;
  return {
    build: { legX: 0.17 * s, foreZ: 0.46 * s, hindZ: -0.5 * s, hip: 1.12 * s, upper: 0.52 * s, lower: 0.63 * s, neck: [0, 1.5 * s, 0.52 * s], neckL: 0.44 * s, neckUp: 0.5, headL: 0.62 * s, ear: [0.09 * s, 0.12 * s, -0.04 * s], tail: [0, 1.42 * s, -0.72 * s], drop: 0.78 * s, stride: 0.7, reach: 0.26, lift: 0.2 },
    coats: [bull ? coat("#33261f", "#54402f", "#6b5644", "#b3a591", "#4d3a2c", "#7d6856", "#4a382b") : coat("#46342a", "#6b523e", "#83705c", "#b8aa95", "#634a38", "#8d7763", "#5b4535")],
    body: times(s, [[-0.76, 1.32, 0.05, 0.06], [-0.72, 1.31, 0.17, 0.17, 0.19], [-0.56, 1.29, 0.25, 0.22, 0.3], [-0.32, 1.28, 0.27, 0.23, 0.33], [-0.04, 1.29, 0.28, 0.25, 0.33], [0.22, 1.33, 0.29, 0.34, 0.36], [0.42, 1.36, 0.26, 0.36, 0.36], [0.56, 1.36, 0.19, 0.27, 0.28], [0.65, 1.37, 0.07, 0.1]]),
    neck: times(s, [[-0.16, 0, 0.12, 0.14], [-0.05, 0, 0.18, 0.24], [0.16, 0, 0.15, 0.2], [0.34, 0, 0.115, 0.14], [0.46, 0, 0.06, 0.07]]),
    head: times(s, [[-0.13, 0, 0.04, 0.05], [-0.09, 0.006, 0.1, 0.1], [0, 0.012, 0.125, 0.12], [0.12, -0.002, 0.108, 0.105], [0.26, -0.03, 0.084, 0.088], [0.39, -0.05, 0.09, 0.1], [0.48, -0.075, 0.088, 0.1], [0.53, -0.1, 0.045, 0.055]]),
    eye: [0.112 * s, 0.03 * s, 0.05 * s, 0.024 * s], rim: hx("#8a705a"), ear: [0.24 * s, 0.06 * s, 0.16 * s, false],
    tail: { at: [[0, 0.02, 0.02], [0, -0.02, -0.05], [0, -0.1, -0.06]], r: [0.04, 0.045, 0.006], tip: hx("#54402f") }, leg: [0.1 * s, 0.14 * s, 0.045 * s, 0.048 * s],
    more(head, _body, c, lo) {
      head.add(tube([[0, -0.1 * s, 0.1 * s], [0, -0.2 * s, 0.1 * s], [0, -0.31 * s, 0.07 * s]], [0.045 * s, 0.05 * s, 0.006], c.back, lo ? 4 : 6)); // (the beard)
      if (!bull) return;
      const beam: V3[] = [[0.06, 0.1, -0.02], [0.2, 0.17, -0.04], [0.36, 0.24, -0.06]], a = tube(beam, [0.036, 0.032, 0.034], HORN, lo ? 4 : 6);
      // the shovel: a broad blade up and out, fingers along its edge
      a.add(hull(lo ? 5 : 6, [[-0.02, 0, 0.05, 0.03], [0.1, 0.01, 0.14, 0.03], [0.26, 0.03, 0.18, 0.026], [0.38, 0.06, 0.12, 0.016]], HORN).move(([x, y, z]) => [0.34 + z * 0.8, 0.24 + z * 0.62 - y * 0.6, -0.07 - x]).solid());
      for (const [z, x, y, l] of [[0.1, 0.46, 0.33, 0.13], [0.02, 0.62, 0.45, 0.16], [-0.09, 0.67, 0.49, 0.17], [-0.2, 0.6, 0.45, 0.13]] as const) a.add(tube([[x - 0.03, y - 0.02, z], [x + l * 0.45, y + l * 0.7, z * 1.15 + 0.02]], [0.024, 0.003], HORN, 4));
      head.add(a, a.mirrored());
    },
  };
};

// ── reindeer ── (stocky and grey-brown, a white mane, wide feet; both wear antlers, his far bigger)
const reindeer = (bull: boolean): Look => {
  const s = bull ? 1 : 0.88;
  return {
    build: { legX: 0.13 * s, foreZ: 0.31 * s, hindZ: -0.35 * s, hip: 0.62 * s, upper: 0.29 * s, lower: 0.36 * s, neck: [0, 0.88 * s, 0.37 * s], neckL: 0.4 * s, neckUp: 0.52, headL: 0.4 * s, ear: [0.07 * s, 0.075 * s, -0.03 * s], tail: [0, 0.94 * s, -0.52 * s], drop: 0.42 * s, stride: 0.46, reach: 0.24, lift: 0.12 },
    coats: [bull ? coat("#5b4c40", "#83715f", "#cfc3ae", "#4d4037", "#5d4d41", "#c9bfae", "#6a594b") : coat("#6b5d50", "#94836f", "#d9cfbc", "#5b4d42", "#6d5c4e", "#cfc6b6", "#78685a")],
    body: times(s, [[-0.56, 0.86, 0.04, 0.05], [-0.53, 0.85, 0.14, 0.13, 0.15], [-0.42, 0.83, 0.2, 0.17, 0.23], [-0.24, 0.81, 0.215, 0.17, 0.25], [-0.04, 0.8, 0.22, 0.17, 0.24], [0.16, 0.81, 0.215, 0.18, 0.26], [0.32, 0.83, 0.19, 0.18, 0.25], [0.43, 0.85, 0.13, 0.14, 0.18], [0.49, 0.86, 0.05, 0.07]]),
    neck: times(s, [[-0.12, 0, 0.09, 0.1], [-0.04, 0, 0.14, 0.18], [0.14, 0, 0.125, 0.17], [0.3, 0, 0.09, 0.11], [0.42, 0, 0.045, 0.05]]),
    head: times(s, [[-0.09, 0, 0.03, 0.035], [-0.065, 0.006, 0.078, 0.076], [0, 0.012, 0.1, 0.094], [0.08, 0, 0.09, 0.085], [0.16, -0.02, 0.07, 0.068], [0.23, -0.034, 0.063, 0.06], [0.28, -0.042, 0.056, 0.052], [0.302, -0.044, 0.026, 0.024]]),
    eye: [0.09 * s, 0.022 * s, 0.045 * s, 0.024 * s], rim: hx("#b9a890"), ear: [0.14 * s, 0.045 * s, 0.09 * s, false],
    tail: { at: [[0, 0.02, 0.02], [0, 0, -0.05], [0, -0.07, -0.08]], r: [0.03, 0.04, 0.005], tip: PALE }, leg: [0.075 * s, 0.105 * s, 0.038 * s, 0.05 * s],
    more(head, body, _c, lo) {
      if (!lo) body.add(ball([0, 0.85 * s, -0.51 * s], 0.12 * s, 0.12 * s, 0.055 * s, PALE, 8, 4));
      body.add(tube([[0, 0.74 * s, 0.38 * s], [0, 0.68 * s, 0.47 * s], [0, 0.56 * s, 0.47 * s]], [0.11 * s, 0.085 * s, 0.01], PALE, lo ? 5 : 7)); // (the mane at its throat)
      const k = bull ? 1 : 0.55, B = (v: V3): V3 => [v[0] * k + 0.04 * (1 - k), 0.08 + (v[1] - 0.08) * k, v[2] * k], beam = ([[0.04, 0.08, -0.01], [0.13, 0.22, -0.13], [0.24, 0.42, -0.24], [0.3, 0.64, -0.22], [0.26, 0.82, -0.06]] as V3[]).map(B);
      const a = tube(beam, [0.022, 0.02, 0.017, 0.014, 0.004].map((v) => v * (0.6 + 0.4 * k)), HORN, lo ? 4 : 6);
      for (const [p, q] of [[[0.05, 0.1, 0], [0.08, 0.17, 0.2]], [[0.12, 0.2, -0.11], [0.2, 0.36, 0.06]], [[0.29, 0.6, -0.23], [0.33, 0.7, -0.36]], [[0.3, 0.7, -0.17], [0.4, 0.88, -0.12]]] as [V3, V3][]) a.add(tube([B(p), B(q)], [0.014, 0.003], HORN, 4));
      head.add(a, a.mirrored());
    },
  };
};

// ── fox ── (small and slim, big ears, a brush as long as its body)
const fox = (c: Coat, tip: RGB, rim: string): Look => ({
  build: { legX: 0.062, foreZ: 0.16, hindZ: -0.17, hip: 0.3, upper: 0.14, lower: 0.17, neck: [0, 0.39, 0.18], neckL: 0.13, neckUp: 0.62, headL: 0.22, ear: [0.044, 0.058, -0.016], tail: [0, 0.39, -0.25], drop: 0.2, stride: 0.26, reach: 0.26, lift: 0.07 },
  coats: [c],
  body: [[-0.27, 0.37, 0.025, 0.025], [-0.25, 0.37, 0.062, 0.062, 0.066], [-0.17, 0.365, 0.084, 0.076, 0.09], [-0.05, 0.36, 0.084, 0.072, 0.082], [0.08, 0.36, 0.09, 0.08, 0.1], [0.17, 0.37, 0.085, 0.082, 0.1], [0.225, 0.38, 0.035, 0.045]],
  neck: [[-0.06, 0, 0.05, 0.055], [-0.02, 0, 0.082, 0.088], [0.06, 0, 0.076, 0.08], [0.12, 0, 0.055, 0.056], [0.145, 0, 0.03, 0.03]],
  head: [[-0.055, 0, 0.025, 0.025], [-0.038, 0.003, 0.062, 0.054], [0, 0.007, 0.076, 0.063], [0.04, 0, 0.06, 0.05], [0.075, -0.014, 0.036, 0.031], [0.12, -0.021, 0.026, 0.022], [0.15, -0.024, 0.02, 0.017], [0.158, -0.024, 0.009, 0.008]],
  eye: [0.057, 0.013, 0.04, 0.0135], rim: hx(rim), ear: [0.1, 0.04, 0.02, false],
  brush: [[-0.45, -0.17, 0.006, 0.006], [-0.39, -0.165, 0.036, 0.036], [-0.29, -0.14, 0.064, 0.064], [-0.18, -0.08, 0.066, 0.068], [-0.07, -0.02, 0.042, 0.044], [0.02, 0.01, 0.022, 0.022]],
  tail: { at: [], r: [], tip }, leg: [0.042, 0.055, 0.02, 0.023],
});

// ── otter ── (long and low, a flat broad head, a thick tail)
const OTTER: Look = {
  build: { legX: 0.062, foreZ: 0.17, hindZ: -0.19, hip: 0.13, upper: 0.055, lower: 0.085, neck: [0, 0.21, 0.23], neckL: 0.1, neckUp: 0.35, headL: 0.15, ear: [0.052, 0.034, -0.02], tail: [0, 0.18, -0.29], drop: 0.05, stride: 0.2, reach: 0.26, lift: 0.045, gallop: [1.3, 3] },
  coats: [coat("#3d2c20", "#5a4230", "#a48b6e", "#40301f", "#573f2e", "#b59c7f", "#46321f")],
  body: [[-0.31, 0.175, 0.03, 0.03], [-0.28, 0.175, 0.066, 0.062], [-0.18, 0.185, 0.088, 0.08, 0.084], [-0.04, 0.185, 0.086, 0.076, 0.08], [0.1, 0.185, 0.083, 0.074, 0.08], [0.21, 0.195, 0.075, 0.07, 0.076], [0.27, 0.2, 0.035, 0.035]],
  neck: [[-0.05, 0, 0.05, 0.05], [-0.01, 0, 0.074, 0.072], [0.06, 0, 0.066, 0.063], [0.105, 0, 0.036, 0.036]],
  head: [[-0.05, 0, 0.022, 0.02], [-0.032, 0.003, 0.058, 0.044], [0.008, 0.005, 0.07, 0.049], [0.05, -0.004, 0.06, 0.042], [0.085, -0.012, 0.046, 0.033], [0.104, -0.014, 0.022, 0.018]],
  eye: [0.054, 0.018, 0.045, 0.011], rim: hx("#8a7058"), ear: [0.03, 0.02, 0.012, true],
  tail: { at: [[0, 0, 0.03], [0, -0.01, -0.08], [0, -0.05, -0.2], [0, -0.09, -0.33]], r: [0.055, 0.05, 0.032, 0.004], tip: hx("#3d2c20") }, leg: [0.04, 0.052, 0.024, 0.032],
  more(head, _b, _c, lo) { if (lo) return; for (const y of [-0.012, -0.022]) { const w = tube([[0.036, y, 0.088], [0.1, y - 0.012, 0.075]], [0.0022, 0.0008], PALE, 3); head.add(w, w.mirrored()); } },
};

// ── beaver ── (a round heap of fur, orange teeth, a flat scaly tail)
const BEAVER: Look = {
  build: { legX: 0.085, foreZ: 0.14, hindZ: -0.17, hip: 0.13, upper: 0.055, lower: 0.085, neck: [0, 0.255, 0.2], neckL: 0.07, neckUp: 0.3, headL: 0.17, ear: [0.062, 0.052, -0.025], tail: [0, 0.13, -0.29], drop: 0.05, stride: 0.16, reach: 0.24, lift: 0.04 },
  coats: [coat("#4a3223", "#6d4a32", "#8a6a4c", "#33261d", "#6b4a33", "#94765a", "#3d2a1e"), coat("#3c2a20", "#5b402e", "#7a5d45", "#2c211a", "#5a3f2d", "#836750", "#33241b")],
  body: [[-0.3, 0.2, 0.05, 0.05], [-0.27, 0.205, 0.13, 0.12, 0.13], [-0.17, 0.22, 0.17, 0.165, 0.165], [-0.04, 0.225, 0.168, 0.158, 0.17], [0.09, 0.23, 0.145, 0.135, 0.155], [0.18, 0.235, 0.115, 0.105, 0.115], [0.23, 0.24, 0.045, 0.045]],
  neck: [[-0.06, 0, 0.07, 0.07], [-0.01, 0, 0.105, 0.1], [0.05, 0, 0.09, 0.086], [0.08, 0, 0.045, 0.045]],
  head: [[-0.06, 0, 0.03, 0.03], [-0.04, 0.004, 0.077, 0.068], [0.005, 0.008, 0.09, 0.08], [0.055, -0.002, 0.077, 0.07], [0.095, -0.014, 0.056, 0.053], [0.118, -0.018, 0.027, 0.027]],
  eye: [0.072, 0.024, 0.042, 0.012], rim: hx("#a08262"), ear: [0.036, 0.024, 0.014, true],
  tail: { at: [[0, 0, 0.03], [0, -0.03, -0.05], [0, -0.075, -0.12]], r: [0.055, 0.045, 0.03], tip: hx("#3a332e") }, leg: [0.05, 0.07, 0.027, 0.036],
  more(head, body, _c, lo) {
    body.add(hull(lo ? 6 : 8, [[-0.62, 0.022, 0.03, 0.008], [-0.57, 0.024, 0.085, 0.014], [-0.47, 0.03, 0.1, 0.018], [-0.37, 0.045, 0.07, 0.024], [-0.31, 0.07, 0.035, 0.03]], hx("#3a332e")));
    const t = tube([[0.011, -0.05, 0.102], [0.011, -0.084, 0.106]], [0.0095, 0.007], hx("#e08a34"), 4); head.add(t, t.mirrored());
  },
};

// ── seal ── (a fat spindle on its belly, flippers for legs, big wet eyes)
const seal = (c: Coat, spots: RGB): Look => ({
  build: { legX: 0.2, foreZ: 0.3, hindZ: -0.62, hip: 0.13, upper: 0.055, lower: 0.085, neck: [0, 0.3, 0.52], neckL: 0.16, neckUp: 0.5, headL: 0.25, ear: [0.1, 0.02, -0.03], tail: [0, 0.14, -0.78], drop: 0.02, stride: 0.2, reach: 0.4, lift: 0.03 },
  coats: [c],
  body: [[-0.82, 0.13, 0.04, 0.035], [-0.72, 0.14, 0.11, 0.085, 0.09], [-0.5, 0.19, 0.2, 0.16, 0.17], [-0.2, 0.245, 0.275, 0.225, 0.225], [0.1, 0.27, 0.285, 0.235, 0.25], [0.34, 0.285, 0.235, 0.2, 0.24], [0.5, 0.295, 0.16, 0.15, 0.18], [0.57, 0.3, 0.06, 0.06]],
  neck: [[-0.1, 0, 0.1, 0.1], [-0.03, 0, 0.158, 0.155], [0.08, 0, 0.135, 0.13], [0.16, 0, 0.06, 0.06]],
  head: [[-0.09, 0, 0.04, 0.04], [-0.06, 0.004, 0.108, 0.098], [0, 0.01, 0.128, 0.115], [0.065, -0.002, 0.108, 0.094], [0.115, -0.024, 0.078, 0.064], [0.155, -0.032, 0.06, 0.048], [0.172, -0.034, 0.026, 0.022]],
  eye: [0.088, 0.03, 0.072, 0.024], rim: mix(c.face, hx("#1d1816"), 0.35), ear: [0.004, 0.003, 0, true],
  tail: { at: [[0, 0, 0.04], [0, -0.03, -0.06], [0, -0.045, -0.12]], r: [0.05, 0.035, 0.006], tip: c.leg }, leg: [0.05, 0.05, 0.02, 0.02],
  more(head, body, _c, lo) {
    body.colour((p) => { const r = Math.sin(p[0] * 91.7 + p[1] * 211.3 + p[2] * 57.1) * 43758.5453; return p[1] > 0.24 && r - Math.floor(r) < 0.16 ? spots : null; });
    const f = hull(lo ? 4 : 6, [[0, 0, 0.07, 0.03], [0.12, -0.03, 0.085, 0.022], [0.25, -0.07, 0.06, 0.012], [0.3, -0.08, 0.02, 0.005]], c.leg).move(([x, y, z]) => [0.21 + z * 0.86, 0.13 + y, 0.28 - x - z * 0.42]).solid();
    const h = hull(lo ? 4 : 6, [[0, 0, 0.04, 0.03], [0.12, -0.01, 0.07, 0.018], [0.24, -0.015, 0.1, 0.01], [0.27, -0.015, 0.05, 0.005]], c.leg).move(([x, y, z]) => [0.05 + z * 0.35 + x * 0.8, 0.1 + y - z * 0.18, -0.76 - z]).solid();
    body.add(f, f.mirrored(), h, h.mirrored());
    if (!lo) for (const y of [-0.03, -0.044]) { const w = tube([[0.05, y, 0.14], [0.12, y - 0.016, 0.125]], [0.0028, 0.001], PALE, 3); head.add(w, w.mirrored()); }
  },
});

// ── birds ──
export type Fowl = "grouse" | "goose";
type Plumage = { back: RGB; breast: RGB; wing: RGB; tip: RGB; head: RGB; bill: RGB; leg: RGB; brow?: RGB };
const plume = (back: string, breast: string, wing: string, tip: string, head: string, bill: string, leg: string, brow?: string): Plumage => ({ back: hx(back), breast: hx(breast), wing: hx(wing), tip: hx(tip), head: hx(head), bill: hx(bill), leg: hx(leg), ...(brow ? { brow: hx(brow) } : {}) });
/** the cock wood grouse (nearly black, his tail a fan), the hen, the ptarmigan in its winter white and its summer grey */
const PLUMES: Record<Fowl, Plumage[]> = {
  grouse: [plume("#25272c", "#2d4a44", "#4b3a2e", "#23211f", "#2a2d33", "#d9ccaa", "#5b5148", "#d23a2c"), plume("#7a5a3c", "#b27a48", "#8a6a48", "#4a382a", "#93704c", "#6b5a48", "#7a6a58", "#c2543c"), plume("#f1f2f2", "#fafafa", "#e9ecee", "#2f3034", "#f3f4f4", "#2c2a2a", "#e6e4de", "#d23a2c"), plume("#8d857a", "#efeee9", "#e4e4e0", "#4a463f", "#97907f", "#2c2a2a", "#e0ddd4", "#d23a2c")],
  goose: [plume("#7d736a", "#b7aea2", "#8a8078", "#4d4742", "#857b70", "#e8893c", "#dd8b6a"), plume("#8a8076", "#c2b9ad", "#968c82", "#544d47", "#90867a", "#e8893c", "#dd8b6a")],
};
const FOWL: Record<Fowl, { build: Build; k: number }> = {
  grouse: { k: 1.25, build: { legX: 0.052, foreZ: 0, hindZ: 0, hip: 0.135, upper: 0.068, lower: 0.08, neck: [0, 0.29, 0.12], neckL: 0.11, neckUp: 1.05, headL: 0.09, ear: [0, 0, 0], tail: [0, 0, 0], drop: 0.09, stride: 0.12, reach: 0.2, lift: 0.04, bird: [0.115, 0.28, 0.02] } },
  goose: { k: 1.6, build: { legX: 0.066, foreZ: 0, hindZ: 0, hip: 0.175, upper: 0.085, lower: 0.103, neck: [0, 0.385, 0.17], neckL: 0.3, neckUp: 1.22, headL: 0.14, ear: [0, 0, 0], tail: [0, 0, 0], drop: 0.13, stride: 0.16, reach: 0.2, lift: 0.05, bird: [0.145, 0.365, 0.02] } },
};
function fowl(kind: Fowl, c: number, lo: boolean): Parts {
  const P = PLUMES[kind][c]!, { build: B, k } = FOWL[kind], goose = kind === "goose", n = lo ? 7 : 11, hub = goose ? 0.34 : 0.255;
  const shade = (_j: number, i: number) => { const a = Math.min(i, n - i) / (n / 2); return a < 0.42 ? P.back : P.breast; };
  const body = hull(n, ([[-0.2, 0.035, 0.012, 0.01], [-0.165, 0.02, 0.045, 0.03, 0.034], [-0.1, 0.004, 0.078, 0.056, 0.066], [-0.03, 0, 0.094, 0.068, 0.086], [0.045, 0.002, 0.092, 0.07, 0.086], [0.1, 0.014, 0.07, 0.058, 0.068], [0.13, 0.024, 0.03, 0.028]] as Row[]).map(([z, y, w, u, d]) => [z * k, hub + y * k, w * k, u * k, (d ?? u) * k] as Row), shade);
  // the tail: a fan, the cock's broad and half raised
  const wide = kind === "grouse" && c === 0 ? 1.5 : goose ? 0.7 : 0.9;
  body.add(hull(lo ? 4 : 6, [[-0.32, 0.075 * (wide > 1 ? 1.5 : 1), 0.06 * wide, 0.006], [-0.26, 0.055 * (wide > 1 ? 1.3 : 1), 0.062 * wide, 0.01], [-0.17, 0.028, 0.034, 0.018]].map(([z, y, w, u]) => [z! * k, hub + y! * k, w! * k, u! * k] as Row), (j) => (j === 0 && goose ? PALE : P.tip)));
  if (goose && !lo) body.add(ball([0, hub - 0.015 * k, -0.17 * k], 0.035 * k, 0.03 * k, 0.045 * k, PALE, 6, 4));
  const L = B.neckL, w = goose ? 0.044 : 0.05, neck = hull(lo ? 6 : 8, goose ? [[-0.07, 0, 0.06, 0.06], [-0.01, 0, 0.078, 0.08], [L * 0.3, 0, w * 1.15, w * 1.2], [L * 0.75, 0, w * 0.86, w * 0.9], [L * 1.03, 0, w * 0.8, w * 0.8]] : [[-0.06, 0, 0.055, 0.055], [-0.015, 0, 0.076, 0.078], [L * 0.5, 0, w * 1.05, w * 1.1], [L * 1.05, 0, w * 0.76, w * 0.8]], P.head);
  const g = goose ? 1.15 : 1, head = hull(lo ? 6 : 8, ([[-0.045, 0, 0.014, 0.014], [-0.028, 0.002, 0.037, 0.036], [0.006, 0.004, 0.045, 0.043], [0.036, 0, 0.034, 0.033], [0.05, -0.003, 0.018, 0.018]] as Row[]).map((r) => r.map((v) => v! * g) as unknown as Row), P.head);
  head.add(goose ? tube([[0, 0.002, 0.045], [0, -0.006, 0.085], [0, -0.014, 0.112]], [0.025, 0.019, 0.008], P.bill, lo ? 4 : 6) : tube([[0, 0, 0.042], [0, -0.004, 0.06], [0, -0.016, 0.074]], [0.017, 0.013, 0.002], P.bill, 4));
  if (P.brow && !lo) { const b = ball([0.034, 0.024, 0.014], 0.009, 0.009, 0.017, P.brow, 5, 3); head.add(b, b.mirrored()); }
  const wing = hull(lo ? 5 : 7, [[0.09, 0.01, 0.014, 0.022], [0.05, 0.004, 0.026, 0.05], [-0.04, -0.004, 0.03, 0.058], [-0.13, 0.002, 0.02, 0.042], [-0.22, 0.018, 0.007, 0.014]].map(([z, y, W, u]) => [z! * k, y! * k, W! * k, u! * k] as Row).reverse(), (j) => (j < 2 ? P.tip : P.wing));
  const up = done(post(lo ? 5 : 7, [[0.03, 0.03, 0.036], [0, 0.036, 0.044], [-B.upper * 0.6, 0.022, 0.026], [-B.upper - 0.004, 0.0105, 0.011]], P.breast)), down = done(post(4, [[0.008, 0.0125, 0.013], [-B.lower + 0.004, 0.0115, 0.012]], P.leg));
  const toe = (a: number, l: number) => tube([[0, 0.006, 0], [Math.sin(a) * l, 0.004, Math.cos(a) * l]], [0.012, 0.004], P.leg, 4), F = goose ? 0.085 : 0.06, foot = new Low().add(toe(0, F), toe(0.62, F * 0.85), toe(-0.62, F * 0.85));
  if (goose && !lo) foot.add(hull(4, [[0.01, 0.005, 0.01, 0.003], [0.068, 0.005, 0.04, 0.003]], P.leg));
  const Y = 0.012 * g, Z = 0.018 * g;
  return { body: done(body), shorn: null, neck: done(neck), neckShorn: null, head: done(head), eyes: done(eyes(0.0385 * g, Y, Z, 0.0105, lo, goose ? hx("#e0a05c") : undefined)), eye: [Y, Z], earL: null, earR: null, tail: null, wingR: done(wing), wingL: done(wing.mirrored()), fore: [up, down], hind: [up, down], foot: done(foot) };
}
const outs = new Map<string, [Float32Array, Float32Array]>();
/** a bird's two wings held out (right, left), from their roots at `FOWL.build.bird` */
export function wingOf(kind: Fowl, coat: number): [Float32Array, Float32Array] {
  const l = PLUMES[kind], c = coat % l.length, key = `${kind}${c}`; let w = outs.get(key);
  if (!w) {
    const P = l[c]!, k = kind === "goose" ? 1.75 : 1.15, slab = (x0: number, x1: number, z0: number, z1: number, z2: number, z3: number, col: RGB) => hull(4, [[0, 0, 0.5, 0.012], [1, 0, 0.5, 0.004]], col).move(([x, y, s]) => { const t = x + 0.5; return [(x0 + (x1 - x0) * s) * k, y * k, ((z0 + (z1 - z0) * t) * (1 - s) + (z2 + (z3 - z2) * t) * s) * k]; });
    const m = new Low().add(slab(-0.03, 0.19, -0.13, 0.08, -0.13, 0.09, P.wing), slab(0.18, 0.4, -0.13, 0.09, -0.12, 0.0, P.tip)).solid();
    outs.set(key, (w = [done(m), done(m.mirrored())]));
  }
  return w;
}
export const rootOf = (kind: Fowl) => FOWL[kind].build.bird!;

const RED = coat("#a34a1f", "#cc6a2e", "#f1e8da", "#2e2420", "#c9662c", "#f3ebde", "#2e2420"), DUSK = coat("#8a4526", "#b05f34", "#e6dac8", "#2b221e", "#ad5c32", "#ece1d0", "#2b221e"), WHITE = coat("#e4e8ea", "#f4f6f6", "#ffffff", "#e6e9ea", "#f2f4f4", "#ffffff", "#dfe3e5");
/** the looks of each kind, one for each coat (the coats of grouse and foxes are given out by the country: `coatFor`) */
const KINDS: Record<"elk" | "reindeer" | "fox" | "otter" | "beaver" | "seal", Look[]> = {
  elk: [elk(true), elk(false), elk(false)], reindeer: [reindeer(true), reindeer(false), reindeer(false)],
  fox: [fox(RED, PALE, "#e0a83c"), fox(DUSK, PALE, "#d99a38"), fox(WHITE, hx("#fbfcfc"), "#c9a24a")], otter: [OTTER], beaver: [BEAVER, { ...BEAVER, coats: [BEAVER.coats[1]!] }],
  seal: [seal(coat("#5d666c", "#8a949a", "#cdd1d0", "#5a6268", "#7f898f", "#b9bebe", "#5d666c"), hx("#4d555b")), seal(coat("#7a7265", "#a89f8e", "#ddd6c8", "#6d665a", "#9f9685", "#cbc3b4", "#7a7265"), hx("#6b6357"))],
};
export type Newcomer = keyof typeof KINDS | Fowl;
/** which coat one wears: a number that keeps to it for life. In the snow the foxes are white and the grouse are ptarmigan */
export function coatFor(kind: Newcomer, i: number, cold: boolean, winter: boolean): number {
  if (kind === "fox") return cold ? 2 : i % 2;
  if (kind === "grouse") return cold ? (winter ? 2 : 3) : i % 3 === 0 ? 0 : 1;
  if (kind === "elk" || kind === "reindeer") return i === 0 ? 0 : 1;
  return i % (kind === "goose" ? PLUMES.goose.length : KINDS[kind].length);
}
export function newcomers() {
  for (const [k, l] of Object.entries(KINDS)) addBeast(k, l.map((L) => L.build), l.length, (c, lo) => build(l[c]!, l[c]!.coats[0]!, lo));
  for (const k of ["grouse", "goose"] as const) addBeast(k, FOWL[k].build, PLUMES[k].length, (c, lo) => fowl(k, c, lo));
}
