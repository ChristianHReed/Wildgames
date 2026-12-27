/**
 * The valkyrie who carries you to the inn when you fall (game/game.ts `passOut`, through `Extra.bearer`). She is one of
 * the old beings, and does not look human: tall and swan-like, feathered all over, a swan's bill and black eyes, wide
 * white wings. When you come round she is standing before you; she says it is not your time yet, and flies away.
 *
 * Her body is one mesh and her two wings another, made once; each frame she is there they are set in place.
 */
import { ball, cross, hx, loft, Low, norm, tube, type RGB, type V3 } from "../farm/lowmesh";
import type { Extra, ExtraCtx } from "../game/layout";
import { sfx } from "../game/audio";

const WHITE = hx("#f4f1e8"), SHADE = hx("#d9d6ca"), GREY = hx("#c2c9d1"), BILL = hx("#d9772c"), BLACK = hx("#1d1b1a"), GOLD = hx("#d9a93a"), SILVER = hx("#b9c2c9"), ASH = hx("#9a7a4c"), LEG = hx("#4a4644");

const along = (a: V3, d: V3, k: number): V3 => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k];
/** a long flat feather from `a` toward `d`, its flat side toward `n` */
function feather(m: Low, a: V3, d: V3, len: number, w: number, k: RGB, tip: RGB = k, n: V3 = [0, 0, 1]) {
  const u = norm(d), side = norm(cross(n, u)), mid = along(a, u, len * 0.6), end = along(a, u, len);
  const l = along(a, side, w * 0.25), r = along(a, side, -w * 0.25), L = along(mid, side, w * 0.5), R = along(mid, side, -w * 0.5);
  for (const o of [0.003, -0.003]) { const at = (p: V3) => along(p, n, o); m.quad(at(l), at(r), at(R), at(L), k); m.tri(at(L), at(R), at(end), tip); }
}

/** her body, standing on y = 0, her front toward +z */
function body(): Low {
  const m = new Low(), N = 16;
  // the gown: tiers of pointed feathers, one over the next
  for (const [y0, r0, y1, r1] of [[0.2, 0.34, 0.66, 0.24], [0.52, 0.29, 0.96, 0.19], [0.82, 0.235, 1.24, 0.13], [1.14, 0.175, 1.48, 0.12]] as const) {
    const hem = Array.from({ length: N }, (_, i): V3 => { const a = (i / N) * Math.PI * 2, r = i & 1 ? r0 * 0.93 : r0; return [r * Math.sin(a), y0 + (i & 1 ? 0.12 : 0), r * 0.8 * Math.cos(a)]; });
    const top = Array.from({ length: N }, (_, i): V3 => { const a = (i / N) * Math.PI * 2; return [r1 * Math.sin(a), y1, r1 * 0.8 * Math.cos(a)]; });
    m.add(loft([hem, top], (_j, i) => ((i >> 1) & 1 ? WHITE : SHADE)));
  }
  const hoop = (y: number, w: number, d: number, z = 0): V3[] => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [w * Math.sin(a), y, z + d * Math.cos(a)]; });
  m.add(loft([hoop(1.4, 0.115, 0.092), hoop(1.55, 0.155, 0.12, 0.012), hoop(1.68, 0.19, 0.11), hoop(1.76, 0.12, 0.08), hoop(1.8, 0.065, 0.058)], WHITE));
  // a swan's neck, and a small head
  m.add(tube([[0, 1.77, 0], [0, 1.9, -0.035], [0, 2.04, -0.02], [0, 2.15, 0.045]], [0.066, 0.047, 0.043, 0.056], WHITE, 8));
  m.add(ball([0, 2.19, 0.065], 0.092, 0.098, 0.118, WHITE, 10, 7));
  // the bill, orange with a black knob and the black skin back to the eyes
  m.add(tube([[0, 2.182, 0.155], [0, 2.162, 0.245], [0, 2.128, 0.322]], [0.044, 0.03, 0.006], BILL, 6, 0.62), ball([0, 2.21, 0.172], 0.022, 0.022, 0.028, BLACK, 6, 4));
  for (const q of [-1, 1]) {
    m.add(tube([[q * 0.062, 2.21, 0.148], [q * 0.026, 2.19, 0.19]], [0.012, 0.014], BLACK, 4));
    m.add(ball([q * 0.068, 2.214, 0.135], 0.028, 0.03, 0.026, GOLD, 8, 5), ball([q * 0.08, 2.214, 0.145], 0.022, 0.024, 0.021, BLACK, 8, 5), ball([q * 0.095, 2.224, 0.157], 0.006, 0.006, 0.006, WHITE, 4, 2));
  }
  // a silver band round the head, and three long plumes swept back
  m.add(tube(Array.from({ length: 17 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [0.089 * Math.sin(a), 2.257 + 0.018 * Math.cos(a), 0.065 + 0.11 * Math.cos(a)]; }), Array(17).fill(0.01), SILVER, 5), ball([0, 2.28, 0.176], 0.016, 0.022, 0.012, GOLD, 6, 4));
  for (const [x, up, len] of [[0, 0.09, 0.24], [-0.04, 0.04, 0.18], [0.04, 0.04, 0.18]] as const) m.add(tube([[x, 2.265, 0], [x * 1.6, 2.265 + up * 0.8, -len * 0.55], [x * 2, 2.265 + up, -len]], [0.022, 0.015, 0.002], x ? SHADE : WHITE, 5, 0.6));
  // a short cape of feathers on the shoulders
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), from: V3 = [0.11 * x, 1.775 - (i & 1 ? 0.012 : 0), 0.082 * z];
    feather(m, from, [x * 0.75, -1, z * 0.6], i & 1 ? 0.27 : 0.33, 0.1, i & 1 ? SHADE : WHITE, GREY, norm([x, 0.6, z]));
  }
  // arms feathered to the wrist, dark claws for hands
  for (const q of [-1, 1]) {
    const elbow: V3 = [q * 0.285, 1.41, 0.015], wrist: V3 = [q * 0.33, 1.16, 0.13];
    m.add(tube([[q * 0.17, 1.69, 0], elbow, wrist], [0.056, 0.042, 0.026], WHITE, 7));
    for (let i = 0; i < 5; i++) { const t = i / 4; feather(m, [elbow[0] + (wrist[0] - elbow[0]) * t * 0.9, elbow[1] + (wrist[1] - elbow[1]) * t * 0.9, elbow[2] - 0.03], [q * 0.35, -1, -0.35], 0.24 - i * 0.02, 0.065, i & 1 ? SHADE : WHITE, GREY); }
    for (const dx of [-0.022, 0, 0.022]) m.add(tube([wrist, [wrist[0] + dx, wrist[1] - 0.06, wrist[2] + 0.04], [wrist[0] + dx * 1.3, wrist[1] - 0.11, wrist[2] + 0.028]], [0.014, 0.011, 0.002], BLACK, 4));
  }
  // the spear, in her right hand
  m.add(tube([[-0.355, 0.02, 0.17], [-0.355, 2.52, 0.17]], [0.019, 0.019], ASH, 6), tube([[-0.355, 2.5, 0.17], [-0.355, 2.6, 0.17], [-0.355, 2.86, 0.17]], [0.026, 0.055, 0.002], SILVER, 4, 0.35));
  // a swan's legs and feet
  for (const q of [-1, 1]) {
    m.add(tube([[q * 0.1, 0.42, 0], [q * 0.105, 0.2, -0.04], [q * 0.105, 0.025, 0.02]], [0.03, 0.022, 0.02], LEG, 6));
    for (const dx of [-0.07, 0, 0.07]) m.add(tube([[q * 0.105, 0.025, 0.02], [q * 0.105 + dx, 0.012, 0.15 - Math.abs(dx) * 0.5]], [0.018, 0.006], LEG, 4));
  }
  return m;
}

/** her right wing (toward +x), from its root at the origin, spread flat: coverts over the long feathers */
function wing(): Low {
  const m = new Low(), bone: V3[] = [[0, 0, 0], [0.55, 0.34, 0], [1.1, 0.42, 0], [1.62, 0.3, 0]];
  const on = (t: number): V3 => { const s = Math.min(2.999, t * 3), i = Math.floor(s), f = s - i, a = bone[i]!, b = bone[i + 1]!; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
  m.add(tube(bone, [0.075, 0.06, 0.042, 0.012], WHITE, 7));
  // the long feathers: short of the wrist hanging down, past it fanned out to the tip
  for (let i = 0; i < 9; i++) { const t = (i / 9) * 0.66, p = on(t); feather(m, [p[0], p[1], -0.008 - i * 0.0075], [0.12 + t * 0.35, -1, 0], 0.62 + t * 0.5, 0.17, i & 1 ? SHADE : WHITE, GREY); }
  for (let i = 0; i < 9; i++) { const k = i / 8, p = on(0.66 + k * 0.34), a = k * 1.4; feather(m, [p[0], p[1], -0.079 + i * 0.0075], [0.3 + Math.sin(a), -Math.cos(a) * 0.9, 0], 0.95 - k * 0.2, 0.14, i & 1 ? SHADE : WHITE, GREY); }
  // two rows of coverts over their roots
  for (let i = 0; i < 14; i++) { const p = on(i / 14); feather(m, [p[0], p[1], 0.022 + (i & 1) * 0.007], [0.25, -1, 0], 0.34, 0.13, i & 1 ? WHITE : SHADE); }
  for (let i = 0; i < 12; i++) { const p = on(i / 12 + 0.02); feather(m, [p[0], p[1] + 0.02, 0.055 + (i & 1) * 0.007], [0.4, -1, 0], 0.18, 0.11, WHITE); }
  return m;
}

/** she is there this long (s): standing, then away into the sky */
const STANDS = 6.5, FLIES = 5, SPEAKS = 3.8, AHEAD = 2.5, ASIDE = 1.6;
let parts: { body: Float32Array; wing: Float32Array } | null = null;
const made = () => (parts ??= { body: body().mesh(), wing: wing().mesh() });

/**
 * Her shape `t` seconds after she set you down, standing at the origin and facing +z (empty once she has gone): her
 * wings half open and breathing while she stands, then beating as she rises and draws back.
 */
export function valkyrieMesh(t: number): Float32Array {
  if (t < 0 || t >= STANDS + FLIES) return new Float32Array(0);
  const P = made(), k = Math.max(0, (t - STANDS) / FLIES), up = k * k * 16, back = k * k * 7;
  // the wings: how high they are raised, and how far swept back
  const fly = Math.min(1, k * 6), lift = (1 - fly) * (-0.16 + 0.04 * Math.sin(t * 1.8)) + fly * (0.12 + 0.62 * Math.sin((t - STANDS) * 7)), sweep = (1 - fly) * 0.72 + fly * 0.12;
  const out = new Float32Array(P.body.length + P.wing.length * 2); let w = 0;
  const put = (m: Float32Array, set: (x: number, y: number, z: number) => V3) => {
    for (let i = 0; i < m.length; i += 7) { const p = set(m[i]!, m[i + 1]!, m[i + 2]!); out[w++] = p[0]; out[w++] = p[1] + up; out[w++] = p[2] - back; for (let a = 3; a < 7; a++) out[w++] = m[i + a]!; }
  };
  put(P.body, (x, y, z) => [x, y, z]);
  const ca = Math.cos(lift), sa = Math.sin(lift), cs = Math.cos(sweep), ss = Math.sin(sweep);
  for (const q of [1, -1]) put(P.wing, (x, y, z) => { const a = x * ca - y * sa, b = x * sa + y * ca; return [q * (0.11 + a * cs + z * ss), 1.63 + b, -0.13 - a * ss + z * cs]; });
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
    const m = valkyrieMesh(this.t), cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    for (let i = 0; i < m.length; i += 7) { const x = m[i]!, z = m[i + 2]!; m[i] = this.x + x * cos + z * sin; m[i + 1] = this.y + m[i + 1]!; m[i + 2] = this.z - x * sin + z * cos; }
    if (!m.length) this.t = -1;
    this.mesh = m; this.v++;
  }
}
