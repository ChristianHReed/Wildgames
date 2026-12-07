/**
 * The hand tools seen in first person: an axe and a scythe, held low on the right, with their swing.
 * Each is a handful of boxes built in the tool's own space (y along the handle, z forward), posed by the swing,
 * then put in front of the eye. The mesh is rebuilt every frame (a few hundred vertices) and drawn last,
 * over the world, as a smooth thing (alpha 41).
 */
import { Out } from "../voxelcore";

export type ToolKind = "axe" | "scythe";
type V = [number, number, number];
type RGB = [number, number, number];

const WOOD: RGB = [0.55, 0.38, 0.22], WOOD_D: RGB = [0.42, 0.28, 0.16], GRIP: RGB = [0.3, 0.2, 0.13];
const STEEL: RGB = [0.5, 0.52, 0.55], EDGE: RGB = [0.82, 0.84, 0.86];

/** how long one swing takes (s), and when in it the blow lands (0..1) */
export const SWING = { axe: 0.42, scythe: 0.5 } as const;
export const IMPACT = 0.45;

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** a 3-key pose curve: rest → wound up → follow-through → rest */
function curve(t: number, rest: number, wind: number, through: number) {
  if (t <= 0 || t >= 1) return rest;
  if (t < 0.3) return lerp(rest, wind, ease(t / 0.3));
  if (t < IMPACT) return lerp(wind, through, ease((t - 0.3) / (IMPACT - 0.3)));
  if (t < IMPACT + 0.1) return through;
  return lerp(through, rest, ease((t - IMPACT - 0.1) / (1 - IMPACT - 0.1)));
}

/**
 * The tool's mesh in the world. `eye` and `dir` are the camera; `t` is how far into a swing (0 or 1 = at rest);
 * `bob` a little sway from walking.
 */
export function toolMesh(kind: ToolKind, eye: number[], dir: number[], t: number, bob = 0) {
  // camera basis: right, up, forward
  const f = dir, rl = Math.hypot(f[2]!, f[0]!) || 1, r = [-f[2]! / rl, 0, f[0]! / rl];
  const up = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!];
  // pose: tilt about the tool's x (top toward forward), then turn about the view's up, then place at the grip
  let tilt: number, turn: number, grip: V;
  if (kind === "axe") {
    tilt = curve(t, 0.55, -0.6, 1.25); turn = curve(t, -0.1, -0.05, 0.3);
    grip = [0.3, -0.27 + bob, 0.42];
  } else {
    tilt = curve(t, -1.3, -1.2, -1.35); turn = curve(t, 0.2, -0.75, 0.95);
    grip = [0.22, -0.16 + bob, 0.3];
  }
  const ct = Math.cos(tilt), st = Math.sin(tilt), cu = Math.cos(turn), su = Math.sin(turn);
  /** `flat`: the point hangs off the tool's foot (0, -1.06, 0) without the tilt (the scythe blade stays level) */
  let flat = false;
  const T = (p: V): V => {
    // tilt about x
    let y1 = p[1] * ct - p[2] * st, z1 = p[1] * st + p[2] * ct;
    const x1 = p[0];
    if (flat) { const fy = -1.06; y1 = fy * ct + (p[1] - fy); z1 = fy * st + p[2]; }
    // turn about up (positive swings the tool to the left)
    const x2 = x1 * cu - z1 * su, z2 = x1 * su + z1 * cu;
    const x = grip[0] + x2, y = grip[1] + y1, z = grip[2] + z2;
    return [eye[0]! + r[0]! * x + up[0]! * y + f[0]! * z, eye[1]! + r[1]! * x + up[1]! * y + f[1]! * z, eye[2]! + r[2]! * x + up[2]! * y + f[2]! * z];
  };
  const out = new Out();
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB) => {
    const P = (i: number) => T([i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0]);
    const q = (a: number, b: number, cc: number, d: number) => { const A = P(a), B = P(b), C = P(cc), D = P(d); out.quad([...A, ...B, ...C, ...D], c[0], c[1], c[2], 41); };
    q(0, 2, 3, 1); q(4, 5, 7, 6); q(0, 1, 5, 4); q(2, 6, 7, 3); q(0, 4, 6, 2); q(1, 3, 7, 5);
  };
  if (kind === "axe") {
    const w = 0.017;
    box(-w, -0.2, -w, w, 0.5, w, WOOD);
    box(-w * 1.25, -0.2, -w * 1.25, w * 1.25, -0.05, w * 1.25, GRIP);
    // head: eye around the handle, a poll behind, the cheek widening to the bit in front
    box(-0.022, 0.38, -0.05, 0.022, 0.5, 0.03, STEEL);
    box(-0.014, 0.365, 0.03, 0.014, 0.515, 0.12, STEEL);
    box(-0.007, 0.345, 0.12, 0.007, 0.535, 0.17, EDGE);
  } else {
    const w = 0.018;
    // the snath, long and leaning forward, with its two hand grips
    box(-w, -1.05, -w, w, 0.06, w, WOOD);
    box(-0.012, -0.42, 0, 0.012, -0.39, 0.1, WOOD_D); box(-0.014, -0.42, 0.08, 0.014, -0.33, 0.11, GRIP);
    // the blade off the foot of the snath, sweeping out to the left and curving forward to its tip
    const n = 8, len = 0.72;
    flat = true;
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, xa = -0.02 - a * len, xb = -0.02 - b * len;
      const za = 0.03 + a * a * 0.16, zb = 0.03 + b * b * 0.16, wd = 0.1 * (1 - a * 0.7);
      box(Math.min(xa, xb), -1.07, Math.min(za, zb) - 0.004, Math.max(xa, xb), -1.06, Math.max(za, zb) + wd, STEEL);
      box(Math.min(xa, xb), -1.072, Math.max(za, zb) + wd, Math.max(xa, xb), -1.058, Math.max(za, zb) + wd + 0.012, EDGE);
    }
  }
  return out.floats.slice();
}
