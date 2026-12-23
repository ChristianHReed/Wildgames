/**
 * The bodies of the larger sea animals (game/sealife.ts swims them): dolphin, orca, humpback and turtle, low-poly and
 * softly lit like the people and the farm animals (farm/lowmesh.ts, farm/soft.ts).
 *
 * Each is modelled along +z with half its length as 1, then turned to the frame sealife.ts uses (+x the head, y up)
 * and brought to size. A whale is one loft from the flukes' stock to the lips, thick fins sunk into it, and its
 * markings (an orca's eye patch and saddle) laid on the surface. Nothing is painted finer than a facet.
 */
import { Low, ball, hx, loft, mix, round, type RGB, type V3 } from "../farm/lowmesh";
import { softNormals } from "../farm/soft";

/** a triangle list (6 floats a corner), its length, and a normal for each corner if it is lit softly */
export type Body = { a: Float32Array; L: number; n?: Float32Array };
/** modelled this much smaller than life size 1, so that markings (which lie 2 mm proud) stand clear on a big animal */
const M = 0.25;

/** to the sea's frame, at a half length of `h` metres */
function finish(m: Low, h: number, fat = 1.18): Body {
  const k = h / M; m.move((p) => [p[2] * k * 0.94, p[1] * k * fat, -p[0] * k * fat]); // (short and stout: stylized, like the farm animals)
  const mesh = m.mesh(), n = softNormals(mesh), V = mesh.length / 7, a = new Float32Array(V * 6);
  for (let i = 0; i < V; i++) for (let q = 0; q < 6; q++) a[i * 6 + q] = mesh[i * 7 + q]!;
  return { a, L: h * 2, n };
}
type Row = [z: number, y: number, w: number, up: number, down: number];
/** the body from hoops, tail to lips; `paint` by how far along (row) and how far round (0 the back .. 1 the belly) */
function trunk(n: number, rows: Row[], paint: (row: number, round: number, side: number) => RGB): Low {
  return loft(rows.map(([z, y, w, u, d]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a); return [w * Math.sin(a) * M, (y + (c > 0 ? u : d) * c) * M, z * M] as V3; })),
    (j, i) => paint(j, Math.min(i + 0.5, n - i - 0.5) / (n / 2), i));
}
/** a fin: stations from root to tip [how far out, its fore edge, its hind edge, how thick], set in place by `at(out, z, thick)` */
function blade(rows: [number, number, number, number][], at: (out: number, z: number, t: number) => V3, k: RGB, under: RGB = k): Low {
  const m = loft(rows.map(([o, f, b, t]) => [[o, f, 0], [o, f + (b - f) * 0.35, t], [o, b, 0], [o, f + (b - f) * 0.35, -t]].map(([q, z, s]) => { const p = at(q!, z!, s!); return [p[0] * M, p[1] * M, p[2] * M] as V3; })), (_j, i) => (i < 2 ? k : under));
  return m;
}
const both = (m: Low) => new Low().add(m, m.mirrored());
const INK = hx("#17181b");
const eye = (x: number, y: number, z: number, r: number) => both(new Low().add(ball([x * M, y * M, z * M], r * 0.6 * M, r * M, r * M, INK, 6, 4), ball([(x + r * 0.45) * M, (y + r * 0.4) * M, (z + r * 0.35) * M], r * 0.28 * M, r * 0.32 * M, r * 0.32 * M, [1, 1, 1], 4, 2)));
/** a marking on the side of the body: an oval at (z, y) */
const patch = (m: Low, z: number, y: number, rz: number, ry: number, k: RGB, tilt = 0) => {
  const c = Math.cos(tilt), s = Math.sin(tilt), o = round(0, 0, rz * M, ry * M, 10).map(([a, b]) => [z * M + a * c - b * s, y * M + a * s + b * c] as [number, number]);
  for (const sd of [-1, 1]) m.stamp(o, k, (p) => [p[2], p[1]], (n) => n[0] * sd > 0.15);
};

export const dolphinBody = () => {
  const back = hx("#6d8294"), flank = hx("#a5b5c0"), belly = hx("#eef0ec");
  const m = trunk(12, [[-0.98, 0.02, 0.016, 0.03, 0.03], [-0.82, 0.012, 0.03, 0.055, 0.05], [-0.6, 0.0, 0.065, 0.1, 0.095], [-0.33, -0.01, 0.13, 0.165, 0.16], [-0.02, -0.01, 0.185, 0.215, 0.205], [0.28, -0.012, 0.2, 0.22, 0.205], [0.54, -0.018, 0.178, 0.2, 0.175], [0.72, -0.03, 0.135, 0.155, 0.125], [0.82, -0.045, 0.088, 0.105, 0.075], [0.86, -0.078, 0.052, 0.045, 0.036], [0.95, -0.086, 0.04, 0.03, 0.027], [1.02, -0.09, 0.014, 0.012, 0.012]],
    (j, a) => (j >= 8 ? (a < 0.5 ? back : belly) : a < 0.42 ? back : a < 0.7 ? flank : belly));
  m.add(eye(0.13, -0.045, 0.68, 0.036));
  m.add(blade([[0.16, 0.14, -0.17, 0.022], [0.3, 0.01, -0.17, 0.015], [0.41, -0.12, -0.2, 0.007], [0.44, -0.19, -0.22, 0.001]], (o, z, t) => [t, o, z], back));
  m.add(both(blade([[0.12, 0.44, 0.28, 0.02], [0.24, 0.34, 0.2, 0.014], [0.36, 0.2, 0.12, 0.007], [0.4, 0.12, 0.1, 0.001]], (o, z, t) => [o, -0.1 - o * 0.35 + t, z], back)));
  m.add(both(blade([[0, -0.86, -1.0, 0.018], [0.13, -0.93, -1.05, 0.012], [0.26, -1.05, -1.12, 0.006], [0.3, -1.12, -1.14, 0.001]], (o, z, t) => [o, 0.02 + t, z], back)));
  return finish(m, 1.15);
};
export const orcaBody = () => {
  const K = hx("#23262c"), W = hx("#f6f3ea");
  const m = trunk(14, [[-0.95, 0.01, 0.02, 0.035, 0.035], [-0.78, 0.006, 0.045, 0.075, 0.07], [-0.55, 0.0, 0.1, 0.14, 0.135], [-0.28, -0.004, 0.18, 0.205, 0.205], [0.02, -0.005, 0.232, 0.245, 0.24], [0.3, -0.006, 0.24, 0.245, 0.235], [0.55, -0.012, 0.215, 0.215, 0.2], [0.76, -0.025, 0.165, 0.16, 0.15], [0.9, -0.04, 0.105, 0.1, 0.095], [0.98, -0.052, 0.045, 0.045, 0.042], [1.0, -0.055, 0.012, 0.012, 0.012]],
    (j, a) => (a > (j >= 7 ? 0.62 : j >= 3 ? 0.76 : 0.86) ? W : K));
  patch(m, 0.62, 0.07, 0.115, 0.05, W, 0.12); patch(m, -0.36, -0.075, 0.17, 0.055, W, 0.5);
  m.stamp(round(0, -0.13 * M, 0.13 * M, 0.12 * M, 10), hx("#8d949b"), (p) => [p[0], p[2]], (n) => n[1] > 0.3);
  m.add(eye(0.166, 0.008, 0.76, 0.027));
  m.add(blade([[0.18, 0.2, -0.12, 0.026], [0.36, 0.1, -0.11, 0.019], [0.55, -0.01, -0.12, 0.01], [0.64, -0.1, -0.14, 0.001]], (o, z, t) => [t, o, z], K));
  m.add(both(blade([[0.15, 0.56, 0.32, 0.026], [0.28, 0.5, 0.2, 0.022], [0.42, 0.38, 0.14, 0.014], [0.49, 0.26, 0.17, 0.002]], (o, z, t) => [o, -0.1 - o * 0.38 + t, z], K)));
  m.add(both(blade([[0, -0.82, -0.98, 0.022], [0.15, -0.89, -1.03, 0.015], [0.28, -1.0, -1.09, 0.008], [0.33, -1.08, -1.11, 0.001]], (o, z, t) => [o, 0.01 + t, z], K, W)));
  return finish(m, 3.2);
};
export const humpbackBody = () => {
  const B = hx("#46525e"), side = hx("#5b6873"), W = hx("#e9e6dc"), G = hx("#b9bdbd");
  const m = trunk(16, [[-0.96, 0.03, 0.018, 0.03, 0.03], [-0.8, 0.024, 0.04, 0.06, 0.055], [-0.55, 0.012, 0.09, 0.115, 0.11], [-0.25, 0.0, 0.165, 0.175, 0.18], [0.05, -0.008, 0.222, 0.205, 0.225], [0.33, -0.012, 0.24, 0.2, 0.24], [0.58, -0.012, 0.215, 0.165, 0.215], [0.78, -0.02, 0.165, 0.115, 0.165], [0.92, -0.035, 0.1, 0.062, 0.095], [1.0, -0.045, 0.03, 0.02, 0.028]],
    (j, a, i) => (a > 0.62 && j >= 3 ? (i % 2 ? W : G) : a > 0.5 ? side : B)); // (the pleats of its throat)
  m.add(eye(0.197, -0.04, 0.68, 0.019));
  // the knobs on its long flat head, each with a hair in it in life
  for (const [x, z] of [[0, 0.9], [0, 0.78], [0, 0.66], [0.06, 0.84], [0.08, 0.72], [-0.06, 0.84], [-0.08, 0.72]] as const) m.add(ball([x * M, ((z > 0.85 ? 0.035 : z > 0.75 ? 0.075 : z > 0.7 ? 0.105 : 0.135) - Math.abs(x) * 0.25) * M, z * M], 0.013 * M, 0.011 * M, 0.015 * M, side, 5, 3));
  m.add(blade([[0.13, -0.24, -0.48, 0.024], [0.2, -0.34, -0.49, 0.014], [0.235, -0.44, -0.5, 0.002]], (o, z, t) => [t, o, z], B));
  m.add(both(blade([[0.16, 0.52, 0.36, 0.022], [0.34, 0.47, 0.29, 0.018], [0.52, 0.36, 0.2, 0.013], [0.7, 0.22, 0.1, 0.007], [0.78, 0.1, 0.06, 0.001]], (o, z, t) => [o, -0.06 - o * 0.28 + t, z], mix(W, side, 0.25), W)));
  m.add(both(blade([[0, -0.83, -0.97, 0.018], [0.15, -0.87, -1.02, 0.013], [0.3, -0.97, -1.08, 0.008], [0.38, -1.09, -1.12, 0.001]], (o, z, t) => [o, 0.03 + t, z], B, W)));
  return finish(m, 6.5);
};
const SHELL = hx("#7a6238"), SCUTE = hx("#9a7f4a");
export const TURTLE_SKIN = hx("#93a274");
/** the turtle without its front flippers (they beat: sealife.ts) */
export const turtleBody = () => {
  const m = trunk(14, [[-0.98, 0, 0.06, 0.03, 0.03], [-0.86, 0.01, 0.34, 0.13, 0.07], [-0.55, 0.01, 0.62, 0.25, 0.11], [-0.12, 0.01, 0.76, 0.33, 0.13], [0.32, 0.01, 0.7, 0.3, 0.125], [0.65, 0.01, 0.44, 0.19, 0.09], [0.78, 0.01, 0.2, 0.08, 0.05]],
    (j, a, i) => (a > 0.62 ? hx("#e4d8a8") : a > 0.42 ? mix(SHELL, INK, 0.2) : (Math.floor(i / 2) + j) % 2 ? SHELL : SCUTE));
  const h = trunk(10, [[0.62, 0.03, 0.11, 0.11, 0.1], [0.84, 0.06, 0.13, 0.13, 0.11], [1.0, 0.085, 0.2, 0.185, 0.155], [1.16, 0.075, 0.175, 0.16, 0.14], [1.29, 0.035, 0.09, 0.08, 0.08], [1.33, 0.025, 0.02, 0.02, 0.02]], () => TURTLE_SKIN);
  m.add(h, eye(0.18, 0.11, 1.09, 0.055));
  m.add(both(blade([[0.3, -0.55, -0.85, 0.03], [0.5, -0.75, -1.0, 0.022], [0.62, -0.95, -1.08, 0.002]], (o, z, t) => [o, -0.03 + t, z], TURTLE_SKIN)));
  m.add(blade([[0, 0.06, -0.06, 0.03], [0.2, 0.01, -0.01, 0.002]], (o, z, t) => [z, t, -0.95 - o], TURTLE_SKIN));
  return finish(m, 0.47, 1.06);
};
