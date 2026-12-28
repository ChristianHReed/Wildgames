/**
 * The valkyrie who carries you to the inn when you fall (game/game.ts `passOut`, through `Extra.bearer`). She is one of
 * the old beings, and does not look human: tall and swan-like, feathered all over, a swan's bill, great pale eyes, a
 * mane of sharp feathers, gold at her shoulders and wide white wings darkening to blue at the tips. When you come round
 * she is standing before you; she says it is not your time yet, and flies away.
 *
 * Drawn as people are (farm/style.ts `TOON`: soft normals, so she is cel shaded). Her body is one mesh and her wings
 * another, made once; each frame she is there they are set in place, and her two long ribbons are made afresh.
 */
import { ball, cross, hx, loft, Low, norm, shade, tube, type RGB, type V2, type V3 } from "../farm/lowmesh";
import { softNormals, writeSoft } from "../farm/soft";
import { chunk } from "../farm/toon";
import type { Extra, ExtraCtx } from "../game/layout";
import { sfx } from "../game/audio";

const WHITE = hx("#f6f3ec"), SHADE = hx("#dddbd8"), ICE = hx("#b6d3ee"), DEEP = hx("#5573b4"), NAVY = hx("#2b3a68");
const GOLD = hx("#e3b23e"), GOLDD = hx("#b4842a"), BILL = hx("#e08130"), BLACK = hx("#1b1a22"), ASH = hx("#8d6c42"), LEG = hx("#3f3c44");
/** colours that give off their own light (farm/viewer.ts) */
const lit = (c: RGB): RGB => [c[0] + 2, c[1] + 2, c[2] + 2];
const GEM = lit(hx("#59c8f0"));

const along = (a: V3, d: V3, k: number): V3 => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
/** a long pointed feather from `a` toward `d`, its flat side toward `n`: the root, the middle and the point each a colour */
function feather(m: Low, a: V3, d: V3, len: number, w: number, k: RGB, mid: RGB = k, tip: RGB = mid, n: V3 = [0, 0, 1]) {
  const u = norm(d), side = norm(cross(n, u)), p = along(a, u, len * 0.5), q = along(a, u, len * 0.76), end = along(a, u, len);
  for (const o of [0.003, -0.003]) { // (two faces, each wound to face its own way)
    const at = (c: V3, s: number) => along(along(c, side, s), n, o), l = [at(a, w * 0.24), at(p, w * 0.5), at(q, w * 0.36)], r = [at(a, -w * 0.24), at(p, -w * 0.5), at(q, -w * 0.36)];
    const face = (x: V3, y: V3, z: V3, c: RGB) => (o > 0 ? m.tri(x, y, z, c) : m.tri(x, z, y, c));
    face(l[0]!, r[0]!, r[1]!, k); face(l[0]!, r[1]!, l[1]!, k); face(l[1]!, r[1]!, r[2]!, mid); face(l[1]!, r[2]!, l[2]!, mid); face(l[2]!, r[2]!, at(end, 0), tip);
  }
}
/** a big almond eye laid on her head at `c`, facing `N`; `q`: which side (+1 toward +x) */
function eye(m: Low, c: V3, N: V3, q: number) {
  const n = norm(N), U = norm(cross([0, 1, 0], n)), V = cross(n, U);
  const proj = (p: V3): V2 => { const d: V3 = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]; return [q * (d[0] * U[0] + d[1] * U[1] + d[2] * U[2]), d[0] * V[0] + d[1] * V[1] + d[2] * V[2]]; };
  const ok = (f: V3, mid: V3) => f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0.45 && Math.hypot(mid[0] - c[0], mid[1] - c[1], mid[2] - c[2]) < 0.075;
  const rx = 0.031, ry = 0.023, at = (list: [number, number][]) => list.map(([u, v]): V2 => [u * rx, v * ry]);
  const oval = (u: number, v: number, a: number, b: number, k = 12) => Array.from({ length: k }, (_, i): V2 => { const t = (i / k) * Math.PI * 2; return [(u + a * Math.cos(t)) * rx, (v + b * Math.sin(t)) * ry]; });
  m.stamp(at([[-1.18, -0.3], [-0.6, 0.85], [0.3, 1.25], [1.1, 0.95], [1.62, 0.55], [1.02, -0.45], [0.3, -1.02], [-0.55, -0.92]]), BLACK, proj, ok); // lids and flick
  m.stamp(at([[-0.9, -0.3], [-0.45, 0.6], [0.3, 0.9], [0.95, 0.55], [0.85, -0.35], [0.25, -0.85], [-0.45, -0.75]]), WHITE, proj, ok);
  m.stamp(oval(0.08, -0.05, 0.6, 0.86), DEEP, proj, ok);
  m.stamp(oval(0.08, -0.34, 0.46, 0.48), lit(hx("#3fb6ea")), proj, ok);
  m.stamp(oval(0.08, 0.06, 0.2, 0.34, 8), BLACK, proj, ok);
  m.stamp(oval(-0.18, 0.38, 0.18, 0.22, 8), WHITE, proj, ok);
}

const HEAD: V3 = [0, 2.19, 0.065];
/** her body, standing on y = 0, her front toward +z */
function body(): Low {
  const m = new Low(), N = 18;
  // the gown: tiers of long pointed feathers, one over the next, blue at the hem
  for (const [y0, r0, y1, r1, hem] of [[0.16, 0.37, 0.64, 0.23, ICE], [0.5, 0.3, 0.96, 0.17, SHADE], [0.82, 0.235, 1.22, 0.115, SHADE], [1.13, 0.17, 1.46, 0.1, SHADE]] as const) {
    const low = Array.from({ length: N }, (_, i): V3 => { const a = (i / N) * Math.PI * 2, r = i & 1 ? r0 * 0.86 : r0 * 1.04; return [r * Math.sin(a), y0 + (i & 1 ? 0.19 : 0), r * 0.8 * Math.cos(a)]; });
    const mid = low.map((p, i): V3 => { const a = (i / N) * Math.PI * 2, r = (i & 1 ? r0 * 0.86 : r0) * 0.45 + r1 * 0.55; return [r * Math.sin(a), y0 + (y1 - y0) * 0.45, r * 0.8 * Math.cos(a)]; });
    const top = Array.from({ length: N }, (_, i): V3 => { const a = (i / N) * Math.PI * 2; return [r1 * Math.sin(a), y1, r1 * 0.8 * Math.cos(a)]; });
    m.add(loft([low, mid, top], (j, i) => (j === 0 ? (i & 1 ? SHADE : hem) : (i >> 1) & 1 ? WHITE : SHADE)));
  }
  // a deep blue tabard down her front, edged in gold, ending in a point
  const panel = (rows: [y: number, z: number, w: number][], k: RGB, out = 0) => m.add(loft(rows.map(([y, z, w]): V3[] => [[-w, y, z + out - 0.008], [-w * 0.5, y, z + out + 0.004], [w * 0.5, y, z + out + 0.004], [w, y, z + out - 0.008]]), k));
  const T: [number, number, number][] = [[1.4, 0.118, 0.068], [1.18, 0.178, 0.062], [0.92, 0.232, 0.082], [0.64, 0.27, 0.105], [0.42, 0.31, 0.092], [0.22, 0.325, 0.004]];
  panel(T.map(([y, z, w]) => [y - 0.022, z, w + 0.02]), GOLD, -0.006); panel(T, NAVY, 0.003);
  panel([[1.02, 0.222, 0.012], [0.9, 0.242, 0.038], [0.78, 0.258, 0.012]], GOLD, 0.012); panel([[0.96, 0.232, 0.006], [0.9, 0.244, 0.018], [0.84, 0.25, 0.006]], GEM, 0.022);
  const hoop = (y: number, w: number, d: number, z = 0): V3[] => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [w * Math.sin(a), y, z + d * Math.cos(a)]; });
  m.add(loft([hoop(1.37, 0.118, 0.103), hoop(1.39, 0.13, 0.114), hoop(1.44, 0.128, 0.112), hoop(1.46, 0.11, 0.096)], GOLD));
  m.add(loft([hoop(1.42, 0.108, 0.09), hoop(1.55, 0.15, 0.116, 0.012), hoop(1.68, 0.185, 0.108), hoop(1.76, 0.12, 0.08), hoop(1.8, 0.062, 0.055)], WHITE));
  // a gold breast piece, a blue stone at its heart
  m.add(loft([[[-0.015, 1.5, 0.138], [0.015, 1.5, 0.138], [0.015, 1.5, 0.11], [-0.015, 1.5, 0.11]], [[-0.13, 1.66, 0.128], [0.13, 1.66, 0.128], [0.1, 1.66, 0.09], [-0.1, 1.66, 0.09]], [[-0.17, 1.735, 0.092], [0.17, 1.735, 0.092], [0.14, 1.735, 0.05], [-0.14, 1.735, 0.05]]], GOLD));
  m.add(ball([0, 1.645, 0.145], 0.03, 0.045, 0.016, GEM, 6, 4));
  // pauldrons: two gold blades over each shoulder
  for (const q of [-1, 1]) {
    m.add(ball([q * 0.19, 1.715, 0], 0.075, 0.05, 0.085, GOLD, 9, 5));
    for (const [dy, len, k] of [[0.02, 0.2, GOLD], [-0.03, 0.14, GOLDD]] as const) m.add(tube([[q * 0.19, 1.72 + dy, 0], [q * (0.19 + len * 0.7), 1.74 + dy * 2, -0.015], [q * (0.19 + len), 1.81 + dy * 2.5, -0.03]], [0.044, 0.028, 0.002], k, 4, 0.45));
  }
  // a swan's neck with a gold ring, and a small head
  m.add(tube([[0, 1.77, 0], [0, 1.9, -0.035], [0, 2.04, -0.02], [0, 2.15, 0.045]], [0.062, 0.044, 0.041, 0.054], WHITE, 9));
  m.add(tube([[0, 1.81, -0.008], [0, 1.845, -0.016]], [0.066, 0.06], GOLD, 9));
  const head = ball(HEAD, 0.096, 0.1, 0.116, WHITE, 14, 10);
  for (const q of [-1, 1]) eye(head, [q * 0.064, 2.205, 0.15], [q * 0.66, 0.08, 0.74], q);
  m.add(head);
  m.add(tube([[0, 2.17, 0.158], [0, 2.148, 0.232], [0, 2.11, 0.298]], [0.034, 0.022, 0.004], BILL, 6, 0.62), ball([0, 2.188, 0.172], 0.012, 0.011, 0.018, BLACK, 6, 4));
  // a mane of sharp feathers swept back from the crown, and a lock by each cheek
  const lock = (pts: V3[], w: number, k: RGB) => m.add(chunk(pts, w, 0.02, k, pts.map((_, i) => (i === pts.length - 1 ? 0.05 : i ? 1 - (0.3 * i) / pts.length : 0.65)), HEAD).wash((p) => { const t = Math.max(0, Math.min(1, (Math.hypot(p[0], p[1] - 2.24, p[2] - 0.05) - 0.14) / 0.3)); return [1 - 0.27 * t, 1 - 0.13 * t, 1 + 0.02 * t]; }));
  for (const q of [-1, 1]) {
    lock([[q * 0.02, 2.29, 0.08], [q * 0.085, 2.3, -0.04], [q * 0.13, 2.2, -0.2], [q * 0.16, 2.02, -0.3], [q * 0.13, 1.82, -0.34]], 0.05, WHITE);
    lock([[q * 0.04, 2.27, 0.05], [q * 0.11, 2.2, -0.04], [q * 0.17, 2.04, -0.13], [q * 0.24, 1.88, -0.15]], 0.04, SHADE);
    lock([[q * 0.05, 2.28, 0.1], [q * 0.108, 2.21, 0.075], [q * 0.122, 2.08, 0.055], [q * 0.105, 1.94, 0.09]], 0.026, WHITE);
  }
  lock([[0, 2.29, 0.1], [0, 2.345, -0.02], [0, 2.32, -0.19], [0, 2.18, -0.34], [0, 1.98, -0.39]], 0.052, WHITE);
  lock([[0, 2.28, 0.14], [0.02, 2.34, 0.13], [0.05, 2.36, 0.06], [0.07, 2.33, -0.01]], 0.014, WHITE); // one stray curl
  // a gold circlet with little wings at the temples
  m.add(tube(Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [0.096 * Math.sin(a), 2.262 + 0.016 * Math.cos(a), 0.065 + 0.114 * Math.cos(a)]; }), Array(17).fill(0.008), GOLD, 5), ball([0, 2.286, 0.18], 0.016, 0.026, 0.01, GEM, 6, 4));
  for (const q of [-1, 1]) for (const [up, len] of [[0.075, 0.2], [0.03, 0.15], [-0.005, 0.1]] as const) m.add(tube([[q * 0.098, 2.262, 0.075], [q * 0.135, 2.262 + up * 0.55, 0.075 - len * 0.5], [q * 0.15, 2.262 + up * 1.5, 0.075 - len]], [0.018, 0.013, 0.001], GOLD, 4, 0.4));
  // a short cape of feathers on the shoulders
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), from: V3 = [0.11 * x, 1.772 - (i & 1 ? 0.012 : 0), 0.078 * z];
    if (z > 0.6) continue; // (the breast piece shows)
    feather(m, from, [x * 0.75, -1, z * 0.6], i & 1 ? 0.28 : 0.36, 0.1, i & 1 ? SHADE : WHITE, i & 1 ? SHADE : WHITE, ICE, norm([x, 0.6, z]));
  }
  // arms feathered to the wrist, gold bracers, dark claws for hands
  for (const q of [-1, 1]) {
    const elbow: V3 = [q * 0.285, 1.41, 0.015], wrist: V3 = [q * 0.33, 1.16, 0.13], at = (t: number): V3 => [elbow[0] + (wrist[0] - elbow[0]) * t, elbow[1] + (wrist[1] - elbow[1]) * t, elbow[2] + (wrist[2] - elbow[2]) * t];
    m.add(tube([[q * 0.17, 1.69, 0], elbow, wrist], [0.052, 0.038, 0.024], WHITE, 7));
    m.add(tube([at(0.35), at(0.45), at(0.9), at(1)], [0.036, 0.043, 0.032, 0.026], GOLD, 7));
    for (let i = 0; i < 5; i++) { const p = at((i / 4) * 0.9); feather(m, [p[0], p[1], p[2] - 0.045], [q * 0.35, -1, -0.35], 0.3 - i * 0.02, 0.07, WHITE, i & 1 ? SHADE : WHITE, ICE); }
    for (const dx of [-0.022, 0, 0.022]) m.add(tube([wrist, [wrist[0] + dx, wrist[1] - 0.06, wrist[2] + 0.04], [wrist[0] + dx * 1.3, wrist[1] - 0.115, wrist[2] + 0.028]], [0.013, 0.01, 0.001], BLACK, 4));
  }
  // the spear, in her right hand: gold wings about a blade of blue light
  const S = -0.355, Z = 0.17;
  m.add(tube([[S, 0.02, Z], [S, 2.5, Z]], [0.017, 0.017], ASH, 6));
  for (const y of [0.05, 1.0, 1.32, 2.46]) m.add(tube([[S, y, Z], [S, y + 0.05, Z]], [0.027, 0.027], GOLD, 6));
  m.add(tube([[S, 2.52, Z], [S, 2.68, Z], [S, 2.98, Z]], [0.02, 0.05, 0.001], GEM, 4, 0.35));
  for (const q of [-1, 1]) for (const [dx, top] of [[0.15, 2.86], [0.1, 2.72]] as const) m.add(tube([[S, 2.49, Z], [S + q * dx * 0.75, 2.56, Z], [S + q * dx, top, Z]], [0.028, 0.022, 0.001], GOLD, 4, 0.35));
  // a swan's legs and feet, greaved in gold
  for (const q of [-1, 1]) {
    m.add(tube([[q * 0.1, 0.44, 0], [q * 0.105, 0.21, -0.045], [q * 0.105, 0.025, 0.02]], [0.028, 0.02, 0.019], LEG, 6));
    m.add(tube([[q * 0.105, 0.19, -0.037], [q * 0.105, 0.05, 0.008]], [0.028, 0.027], GOLDD, 6));
    for (const dx of [-0.07, 0, 0.07]) m.add(tube([[q * 0.105, 0.025, 0.02], [q * 0.105 + dx, 0.012, 0.15 - Math.abs(dx) * 0.5]], [0.018, 0.002], LEG, 4));
  }
  return m;
}

/** her right wing (toward +x), from its root at the origin, spread flat: coverts over the long feathers */
function wing(): Low {
  const m = new Low(), bone: V3[] = [[0, 0, 0], [0.55, 0.36, 0], [1.12, 0.46, 0], [1.68, 0.36, 0]];
  const on = (t: number): V3 => { const s = Math.min(2.999, t * 3), i = Math.floor(s), f = s - i, a = bone[i]!, b = bone[i + 1]!; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  m.add(tube(bone, [0.07, 0.055, 0.038, 0.01], WHITE, 7));
  m.add(tube([[0.05, 0.05, 0.015], [0.55, 0.4, 0.02], [1.1, 0.49, 0.015]], [0.014, 0.018, 0.002], GOLD, 5));
  // the long feathers: short of the wrist hanging down, past it fanned out to the tip, ice to deep blue
  for (let i = 0; i < 9; i++) { const t = (i / 9) * 0.66, p = on(t); feather(m, [p[0], p[1], -0.008 - i * 0.0075], [0.12 + t * 0.35, -1, 0], 0.66 + t * 0.55, 0.165, i & 1 ? SHADE : WHITE, ICE, DEEP); }
  for (let i = 0; i < 9; i++) { const k = i / 8, p = on(0.66 + k * 0.34), a = k * 1.4; feather(m, [p[0], p[1], -0.079 + i * 0.0075], [0.3 + Math.sin(a), -Math.cos(a) * 0.9, 0], 1.12 - k * 0.24, 0.135, i & 1 ? SHADE : WHITE, i > 4 ? DEEP : ICE, i > 4 ? GEM : DEEP); }
  // two rows of coverts over their roots
  for (let i = 0; i < 14; i++) { const p = on(i / 14); feather(m, [p[0], p[1], 0.022 + (i & 1) * 0.007], [0.25, -1, 0], 0.38, 0.125, i & 1 ? WHITE : SHADE, i & 1 ? WHITE : SHADE, ICE); }
  for (let i = 0; i < 12; i++) { const p = on(i / 12 + 0.02); feather(m, [p[0], p[1] + 0.02, 0.055 + (i & 1) * 0.007], [0.4, -1, 0], 0.2, 0.105, WHITE); }
  return m;
}

/** her two long ribbons at time `t`: from the small of her back, streaming and curling out behind her */
function ribbons(t: number): Low {
  const m = new Low(), n = 10;
  for (const q of [-1, 1]) {
    const row = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n, wave = Math.sin(u * 7 - t * 3.2 + q) * 0.07 * u;
      const c: V3 = [q * (0.09 + 0.66 * u + wave * 0.5), 1.4 - 0.72 * u + 0.34 * u * u + wave, -0.12 - 0.5 * u + Math.sin(u * 5 - t * 2.4) * 0.09 * u];
      const w = 0.032 * (1 - 0.35 * u) * (i === n ? 0.05 : 1);
      return [[c[0] - q * w * 0.4, c[1] + w, c[2]], [c[0] + q * w * 0.4, c[1] - w, c[2]]] as [V3, V3];
    });
    for (let i = 0; i < n; i++) {
      const [a, b] = row[i]!, [c, d] = row[i + 1]!, k = i >= n - 2 ? GOLD : i & 1 ? NAVY : shade(NAVY, 1.18);
      m.quad(a, b, d, c, k); m.quad(a, c, d, b, k);
    }
  }
  return m;
}

/** she is there this long (s): standing, then away into the sky */
const STANDS = 6.5, FLIES = 5, SPEAKS = 3.8, AHEAD = 2.5, ASIDE = 1.6;
let parts: { body: Float32Array; wing: Float32Array } | null = null;
const made = () => (parts ??= { body: body().mesh(), wing: wing().mesh() });

/**
 * Her shape `t` seconds after she set you down, standing at the origin and turned `yaw` from facing +z (empty once she
 * has gone): her wings half open and breathing while she stands, then beating as she rises and draws back.
 */
export function valkyrieMesh(t: number, yaw = 0): Float32Array {
  if (t < 0 || t >= STANDS + FLIES) return new Float32Array(0);
  const P = made(), R = ribbons(t).mesh(), k = Math.max(0, (t - STANDS) / FLIES), up = k * k * 16, back = k * k * 7;
  // the wings: how high they are raised, and how far swept back
  const fly = Math.min(1, k * 6), lift = (1 - fly) * (-0.14 + 0.045 * Math.sin(t * 1.8)) + fly * (0.12 + 0.62 * Math.sin((t - STANDS) * 7)), sweep = (1 - fly) * 0.66 + fly * 0.12;
  const out = new Float32Array(P.body.length + P.wing.length * 2 + R.length), cos = Math.cos(yaw), sin = Math.sin(yaw); let w = 0;
  /** a part set in place: `M` turns it (column-major, a mirror for the left wing), then it is moved by `o` */
  const put = (m: Float32Array, M: number[], o: V3) => {
    const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = M as [number, number, number, number, number, number, number, number, number];
    // (and all of it turned by her own yaw, about where she stands)
    const Y = [a0 * cos + a2 * sin, a1, a2 * cos - a0 * sin, b0 * cos + b2 * sin, b1, b2 * cos - b0 * sin, c0 * cos + c2 * sin, c1, c2 * cos - c0 * sin];
    const ox = o[0] * cos + (o[2] - back) * sin, oz = (o[2] - back) * cos - o[0] * sin, mirrored = a0 * b1 - a1 * b0 < 0, from = w;
    for (let i = 0; i < m.length; i += 7) {
      const x = m[i]!, y = m[i + 1]!, z = m[i + 2]!;
      out[w++] = ox + Y[0]! * x + Y[3]! * y + Y[6]! * z; out[w++] = o[1] + up + Y[1]! * x + Y[4]! * y + Y[7]! * z; out[w++] = oz + Y[2]! * x + Y[5]! * y + Y[8]! * z;
      for (let a = 3; a < 7; a++) out[w++] = m[i + a]!;
    }
    // (a mirrored part is wound the other way round: its corners' normals are still its own, mirrored)
    writeSoft(softNormals(m), Y, out, from);
    if (mirrored) for (let i = from; i < w; i += 21) for (let a = 0; a < 7; a++) { const s = out[i + 7 + a]!; out[i + 7 + a] = out[i + 14 + a]!; out[i + 14 + a] = s; }
  };
  put(P.body, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]);
  const ca = Math.cos(lift), sa = Math.sin(lift), cs = Math.cos(sweep), ss = Math.sin(sweep);
  for (const q of [1, -1]) put(P.wing, [q * ca * cs, sa, -ca * ss, -q * sa * cs, ca, sa * ss, q * ss, 0, cs], [q * 0.11, 1.63, -0.13]);
  put(R, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]);
  return out;
}

export class Valkyrie implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; snowless = true;
  private t = -1; private x = 0; private y = 0; private z = 0; private yaw = 0; private spoke = false; private rose = false;
  constructor(private heightAt: (x: number, z: number) => number) {}
  /** what the screen says while it is dark, and you come round where she sets you down */
  readonly bearer = {
    told: (town: string) => `A valkyrie carried you to the inn at ${town}, the nearest town. She says it isn't your time yet.`,
    setDown: (x: number, z: number, yaw: number) => {
      // a few paces ahead of you and to the right, so you don't stand in front of her (you face −sin, −cos of your yaw), turned to you
      const s = Math.sin(yaw), k = Math.cos(yaw);
      this.x = x - s * AHEAD + k * ASIDE; this.z = z - k * AHEAD - s * ASIDE; this.y = this.heightAt(this.x, this.z); this.yaw = Math.atan2(x - this.x, z - this.z); this.t = 0; this.spoke = this.rose = false;
    },
  };
  update(dt: number, _t: number, c: ExtraCtx) {
    if (this.t < 0) return;
    this.t += Math.min(dt, 0.25);
    if (!this.spoke && this.t >= SPEAKS) { this.spoke = true; c.say("🪶 “It is not your time yet.”", 3.2); }
    if (!this.rose && this.t >= STANDS) { this.rose = true; sfx("rustle"); }
    const m = valkyrieMesh(this.t, this.yaw);
    for (let i = 0; i < m.length; i += 7) { m[i] = m[i]! + this.x; m[i + 1] = m[i + 1]! + this.y; m[i + 2] = m[i + 2]! + this.z; }
    if (!m.length) this.t = -1;
    this.mesh = m; this.v++;
  }
}
