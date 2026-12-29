/**
 * Turned boxes, and whether two of them meet. The pieces a built thing is made of (`Part.vol`) are boxes, rounds and
 * balls; for "does this touch that" they are all taken as their boxes. Used by the structure check
 * (medieval/structure-check.ts) and by the building pieces put up in play (game/pieces.ts).
 */
export type V = [number, number, number];
/** a box in the world: middle, three unit axes, half sizes, and its bounds along x, y, z */
export type Box = { c: V; u: [V, V, V]; h: V; lo: V; hi: V };

/** how near two boxes must come to count as joined (m) */
export const TOUCH = 0.015;

export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function boxOf(c: V, u: [V, V, V], h: V): Box {
  const e: V = [0, 0, 0];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) e[k] += Math.abs(u[i]![k]!) * h[i]!;
  return { c, u, h, lo: sub(c, e), hi: [c[0] + e[0], c[1] + e[1], c[2] + e[2]] };
}

/** do two boxes come within `m` of each other (separating axes) */
export function touch(a: Box, b: Box, m = TOUCH) {
  for (let k = 0; k < 3; k++) if (a.lo[k]! > b.hi[k]! + m || b.lo[k]! > a.hi[k]! + m) return false;
  const d = sub(b.c, a.c);
  const apart = (l: V) => {
    const n = Math.hypot(...l); if (n < 1e-6) return false;
    let r = 0; for (let i = 0; i < 3; i++) r += Math.abs(dot(a.u[i]!, l)) * a.h[i]! + Math.abs(dot(b.u[i]!, l)) * b.h[i]!;
    return Math.abs(dot(d, l)) > r + m * n;
  };
  for (let i = 0; i < 3; i++) if (apart(a.u[i]!) || apart(b.u[i]!)) return false;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (apart(cross(a.u[i]!, b.u[j]!))) return false;
  return true;
}
/** how far apart two boxes are (the widest gap along any axis: never more than the true distance) */
export function gap(a: Box, b: Box) {
  const d = sub(b.c, a.c);
  let most = -Infinity;
  for (const l of [...a.u, ...b.u, ...a.u.flatMap((p) => b.u.map((q) => cross(p, q)))]) {
    const n = Math.hypot(...l); if (n < 1e-6) continue;
    let r = 0; for (let i = 0; i < 3; i++) r += Math.abs(dot(a.u[i]!, l)) * a.h[i]! + Math.abs(dot(b.u[i]!, l)) * b.h[i]!;
    most = Math.max(most, (Math.abs(dot(d, l)) - r) / n);
  }
  return most;
}
export const insideBox = (p: V, b: Box, m = 0) => { const d = sub(p, b.c); return Math.abs(dot(d, b.u[0])) <= b.h[0] + m && Math.abs(dot(d, b.u[1])) <= b.h[1] + m && Math.abs(dot(d, b.u[2])) <= b.h[2] + m; };
