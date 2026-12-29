/**
 * The bones of the world serpent, which died at Ragnarok: in the gulf off Saltwick, seen from the quay. Its skull lies on
 * a bar of shingle, jaws open toward the land; behind it the ribs stand out of the sea in a long curve, wide enough apart
 * to sail between, and the last of the spine breaks the water beyond.
 *
 * Fish shelter among them (app.ts `schools`), and the sea is always working pieces loose: "Serpent bone" lies about the
 * skull to be picked up, for arrows, a spear, or a gift at the Ash's well.
 */
import { Tris, hex, rng, type Kind, type Part } from "../farm/farm-scene";
import { put } from "../game/models";
import { nums } from "../game/nums";
import { setting } from "../game/setting";
import type { Extra, ExtraCtx } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { Flats, KindList, rect, type RGB } from "../island/chain/kit";
import type { Site } from "./towns";

type V3 = [number, number, number];
export const BONE = "Serpent bone";
/** the middle of the shingle bar the skull lies on */
export const SKULL = { x: -1120, z: 2150 };
/** how much larger the skull and the rest are than the models below */
const HEAD = 1.75, BODY = 2.1;
/** how many pieces lie about it, and the days till the sea has brought another in place of one */
const PIECES = 6, REST = 3;

const PALE = [hex("#e6dfc9"), hex("#d9d0b5"), hex("#cbc09f")] as const, WET = [hex("#a7a382"), hex("#8b8d6c"), hex("#75795c")] as const, DARK = hex("#3a3529") as RGB, TOOTH = hex("#f3eedd") as RGB, GAP = hex("#8d8468") as RGB;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
type Tint = (y: number, i: number) => RGB;
/** a bone from point to point, `r` thick at each: closed at both ends, `flat` across its own way */
function bone(t: Tris, pts: V3[], r: number[], col: Tint, sides = 6, flat = 1, up: V3 = [0, 0, 1]) {
  const rings = pts.map((p, i) => { const d = unit(sub(pts[Math.min(pts.length - 1, i + 1)]!, pts[Math.max(0, i - 1)]!)), a = unit(cross(up, d)), b = cross(d, a); return Array.from({ length: sides }, (_, k): V3 => { const q = (k / sides) * Math.PI * 2, u = Math.cos(q) * r[i]!, v = Math.sin(q) * r[i]! * flat; return [p[0] + a[0] * u + b[0] * v, p[1] + a[1] * u + b[1] * v, p[2] + a[2] * u + b[2] * v]; }); });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) { const A = rings[i]![k]!, B = rings[i]![(k + 1) % sides]!, C = rings[i + 1]![(k + 1) % sides]!, D = rings[i + 1]![k]!; t.quad(A, B, C, D, col((A[1] + C[1]) / 2, i * 7 + k)); }
  for (let k = 1; k + 1 < sides; k++) { const a = rings[0]!, z = rings[rings.length - 1]!; t.tri(a[0]!, a[k + 1]!, a[k]!, col(a[0]![1], k)); t.tri(z[0]!, z[k]!, z[k + 1]!, col(z[0]![1], k)); }
}
/** pale above, green and brown where the sea reaches (`sea`: its height in the model's own space) */
const tint = (sea: number): Tint => (y, i) => (y < sea + 0.7 ? WET[(i * 5) % 3]! : y < sea + 1.5 && i % 2 ? WET[0]! : PALE[(i * 5) % 7 < 4 ? 0 : i % 3 ? 1 : 2]!);
/** (walked into as the same shape, drawn as one) */
const whole = (t: Tris): Part[] => [{ tris: t.a, solid: true, cellsOnly: true }, { tris: t.a, solid: true, shellOnly: true }];

/** the skull, 14 m long before it is scaled, its nose toward -z, standing on y = 0: the sea is not far below */
function skull(): Part[] {
  const t = new Tris(), draw = new Tris(), c = tint(-1.2), r = rng(4211);
  // from the back of the head to the nose: where, how wide, how high it stands over its lower edge, that edge's height; and how far in the brow and the roof are
  const S = [[6.2, 1.5, 1.3, 3.7], [4.6, 2.7, 1.9, 3.5], [2.2, 3.1, 2.2, 3.35], [0, 2.9, 2.3, 3.3], [-2, 2.2, 1.7, 3.25], [-4.6, 1.75, 1.2, 3.05], [-6.6, 1.15, 0.85, 2.85], [-7.6, 0.45, 0.4, 2.75]] as const;
  const ring = ([z, w, h, y]: (typeof S)[number]): V3[] => [[-w * 0.7, y - 0.25, z], [-w, y + h * 0.25, z], [-w * 0.78, y + h * 0.8, z], [-w * 0.25, y + h, z], [w * 0.25, y + h, z], [w * 0.78, y + h * 0.8, z], [w, y + h * 0.25, z], [w * 0.7, y - 0.25, z]];
  const R = S.map(ring);
  for (let i = 0; i + 1 < R.length; i++) for (let k = 0; k < 8; k++) { const a = R[i]![k]!, b = R[i]![(k + 1) % 8]!, d = R[i + 1]![(k + 1) % 8]!, e = R[i + 1]![k]!; t.quad(a, e, d, b, k === 7 ? GAP : c((a[1] + d[1]) / 2, i * 5 + k)); }
  for (const [q, s] of [[R[0]!, 1], [R[R.length - 1]!, -1]] as const) for (let k = 1; k < 7; k++) { if (s > 0) t.tri(q[0]!, q[k]!, q[k + 1]!, PALE[2]); else t.tri(q[0]!, q[k + 1]!, q[k]!, PALE[1]); }
  for (const s of [-1, 1]) {
    // the eye's hollow under a heavy brow, and the nostril: dark, laid a little proud of the bone
    const hollow = (z: number, y: number, x: number, w: number, h: number, lean: number) => { const n = 7, P = (k: number): V3 => { const a = (k / n) * Math.PI * 2; return [s * (x + lean * Math.sin(a) * h), y + Math.sin(a) * h, z + Math.cos(a) * w]; }; for (let k = 0; k < n; k++) { const a = P(k), b = P(k + 1), m: V3 = [s * (x - 0.12), y, z]; if (s > 0) draw.tri(m, b, a, DARK); else draw.tri(m, a, b, DARK); } };
    hollow(-0.7, 4.42, 2.72, 0.95, 0.6, -0.34); hollow(-5.9, 3.42, 1.33, 0.32, 0.2, -0.3);
    bone(t, [[s * 2.75, 4.75, 1.1], [s * 2.78, 5.2, 0], [s * 2.45, 5.2, -1.2], [s * 1.95, 4.75, -2.3]], [0.2, 0.36, 0.34, 0.12], c, 5);
    // the cheek, down to the jaw's hinge; the lower jaw, half sunk in the shingle, open so you can walk in between
    bone(t, [[s * 2.2, 4, 4.4], [s * 2.9, 2.4, 5.4], [s * 3, 0.9, 5.2]], [0.5, 0.38, 0.45], c, 6);
    bone(t, [[s * 3, 0.9, 5.6], [s * 3.1, 0.55, 2.6], [s * 2.7, 0.35, -1], [s * 1.9, 0.32, -4.6], [s * 0.7, 0.4, -7]], [0.5, 0.62, 0.5, 0.42, 0.34], c, 6, 0.8, [0, 1, 0]);
    // teeth: two great fangs above, curving back, and a row of lesser ones above and below
    bone(t, [[s * 1.2, 3.2, -5.4], [s * 1.24, 2.1, -5.7], [s * 1.16, 1.2, -5.35], [s * 1.08, 0.75, -4.9]], [0.36, 0.26, 0.14, 0.02], () => TOOTH, 6);
    for (let i = 0; i < 6; i++) { const z = -4 + i * 1.15, w = 1.45 + i * 0.16, h = 0.55 + r() * 0.35; bone(t, [[s * w, 3.2, z], [s * w, 3.2 - h, z + 0.12], [s * w * 0.97, 3 - h * 1.35, z + 0.34]], [0.15, 0.1, 0.01], () => TOOTH, 4); }
    for (let i = 0; i < 6; i++) { const z = -5.6 + i * 1.2, x = 1.45 + Math.min(1.25, i * 0.3), h = 0.5 + r() * 0.3; bone(t, [[s * x, 0.5, z], [s * x, 0.7 + h, z + 0.05], [s * x * 0.98, 0.9 + h * 1.5, z + 0.28]], [0.16, 0.1, 0.01], () => TOOTH, 4); }
  }
  bone(t, [[-0.8, 0.4, -6.9], [0, 0.42, -7.3], [0.8, 0.4, -6.9]], [0.32, 0.36, 0.32], c, 6);
  return [{ tris: t.a, solid: true, cellsOnly: true }, { tris: [...t.a, ...draw.a], solid: true, shellOnly: true }];
}
/** a joint of the spine and its two ribs, open to the sky like a ship's frames; y = 0 is the sea */
function ribs(): Part[] {
  const t = new Tris(), c = tint(0);
  bone(t, [[0, -4.4, -2], [0, -4.1, 0], [0, -4.4, 2]], [0.9, 1.25, 0.9], c, 7, 1, [0, 1, 0]);
  for (const s of [-1, 1]) bone(t, [[s * 0.6, -4.2, 0], [s * 3.2, -3.4, 0.1], [s * 5.1, -0.6, 0.25], [s * 5.7, 2.6, 0.45], [s * 5.1, 5.7, 0.7], [s * 3.7, 8, 0.95], [s * 2.1, 9, 1.15]], [0.62, 0.6, 0.56, 0.5, 0.4, 0.27, 0.08], c, 6, 0.62);
  return whole(t);
}
/** a joint of the neck or the tail: a spool of bone with a spine on its back and a spur each side; y = 0 is the middle of it */
function joint(): Part[] {
  const t = new Tris(), c: Tint = (y, i) => (y < 0.35 ? WET[(i * 5) % 3]! : PALE[(i * 3) % 3]!);
  bone(t, [[0, 0, -1.5], [0, 0.05, -0.7], [0, 0.05, 0.7], [0, 0, 1.5]], [1.15, 0.85, 0.85, 1.15], c, 8);
  bone(t, [[0, 0.7, -0.3], [0, 1.7, 0.2], [0, 2.3, 0.75]], [0.42, 0.26, 0.06], c, 5);
  for (const s of [-1, 1]) bone(t, [[s * 0.7, 0.15, 0], [s * 1.6, 0.3, 0.25], [s * 2.1, 0.15, 0.6]], [0.4, 0.28, 0.08], c, 5);
  return whole(t);
}

/** along the spine from the back of the skull: where it is `s` metres on, and which way it runs */
const LINE = (() => { const out: { x: number; z: number; yaw: number }[] = []; let x = SKULL.x, z = SKULL.z + 6 * HEAD; for (let s = 0; s <= 270; s++) { const a = -0.006 * s; out.push({ x, z, yaw: a }); x += Math.sin(a); z += Math.cos(a); } return out; })();
type Set = { x: number; y: number; z: number; yaw: number; scale: number };
const on = (s: number, y: number, scale: number): Set => ({ ...LINE[s]!, y, scale });
const NECK = [0, 1, 2, 3, 4].map((i) => on(6 + i * 8, [2.2, 1.2, 0.2, -0.9, -1.9][i]!, BODY));
const RIBS = [0.74, 0.88, 1, 1.05, 1.02, 0.94, 0.82, 0.68].map((k, i) => on(54 + i * 16, 0, k * BODY));
const TAIL = Array.from({ length: 10 }, (_, i) => on(184 + i * 7, 0.2 - 1.9 * Math.cos(i * 0.95), (0.95 - i * 0.055) * BODY));
/** where fish shelter: among the ribs, and by the tail */
export const SHELTER: readonly (readonly [number, number])[] = [[78, 0], [142, 0], [214, 20]].map(([s, aside]) => [LINE[s!]!.x - aside!, LINE[s!]!.z] as const);

/** the shingle bar: a low hump out of the deep */
const bar = (x: number, z: number) => { const dx = (x - SKULL.x) / 1.0, dz = (z - SKULL.z - 1) / 1.45, d = Math.hypot(dx, dz), wob = Math.sin(x * 0.7) * Math.cos(z * 0.55) * 0.5; return d < 10 ? 1.15 : 1.15 - (d - 10 + wob * Math.min(1, (d - 10) / 3)) * 0.3; };
/** what each joint and pair of ribs rests on: silt heaped up under it, just over its lowest edge */
const HEAPS = [...RIBS.map((o) => ({ ...o, top: o.y - 5 * o.scale, r: 1.4 * o.scale })), ...[...NECK, ...TAIL].map((o) => ({ ...o, top: o.y - 0.8 * o.scale, r: 1.2 * o.scale }))];
const silt = (x: number, z: number) => { let y = -99; for (const o of HEAPS) { const d = Math.hypot(x - o.x, z - o.z); if (d < 40) y = Math.max(y, o.top - Math.max(0, d - o.r) * 0.55); } return y; };
const SHINGLE = [hex("#8f8b80"), hex("#a19c8e"), hex("#7d7a70"), hex("#b3ac99")] as const, NONE = new Flats(1);
export const SERPENT_SITE: Site = {
  id: "serpent", bounds: rect(-1195, 2230, 115, 125), streets: { x0: 1, z0: 1, x1: 0, z1: 0 }, flats: NONE, wild: true, noFire: "Nothing here will burn: it's all salt and wet stone",
  level() { /* (its ground is its own: `ground`) */ },
  ground: (x, z, h) => Math.max(h, bar(x, z), silt(x, z)),
  color(x, z) { const h = Math.max(bar(x, z), silt(x, z)); return h > -3 ? SHINGLE[Math.floor((Math.sin(x * 3.1 + z * 1.7) * 43.7 - Math.floor(Math.sin(x * 3.1 + z * 1.7) * 43.7)) * 4)]! : null; },
  keeps: (x, z, m) => bar(x, z) > -6 - m,
  kinds() {
    const K = new KindList();
    K.add("serpent-skull", skull, [{ x: SKULL.x, y: 0.9, z: SKULL.z, yaw: 0, scale: HEAD }]);
    K.add("serpent-ribs", ribs, RIBS); K.add("serpent-joint", joint, [...NECK, ...TAIL]);
    return K.list as Kind[];
  },
};
/** the bones from afar (afar.ts): the skull on its bar, and the ribs, `tri` in the world's own places round the skull */
export function serpentFar(tri: (a: V3, b: V3, c: V3, col: RGB) => void) {
  const X = SKULL.x, Z = SKULL.z, P = (x: number, y: number, z: number): V3 => [x - X, y, z - Z];
  const strip = (a: V3, b: V3, w: number, col: RGB) => { for (const d of [[w, 0, 0], [0, 0, w]] as const) { const q: V3[] = [[a[0] - d[0], a[1], a[2] - d[2]], [a[0] + d[0], a[1], a[2] + d[2]], [b[0] + d[0], b[1], b[2] + d[2]], [b[0] - d[0], b[1], b[2] - d[2]]]; tri(q[0]!, q[1]!, q[2]!, col); tri(q[0]!, q[2]!, q[3]!, col); tri(q[0]!, q[2]!, q[1]!, col); tri(q[0]!, q[3]!, q[2]!, col); } };
  for (const o of RIBS) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), at = (x: number, y: number, z: number) => P(o.x + (x * c + z * s) * o.scale, y * o.scale, o.z + (-x * s + z * c) * o.scale); for (const q of [-1, 1]) { const l = [at(q * 5.2, -1, 0.25), at(q * 5.7, 2.6, 0.45), at(q * 5.1, 5.7, 0.7), at(q * 2.1, 9, 1.15)]; for (let i = 0; i < 3; i++) strip(l[i]!, l[i + 1]!, (0.45 - i * 0.12) * o.scale, PALE[i % 2]!); } }
  for (const o of [...NECK, ...TAIL]) strip(P(o.x, -2, o.z), P(o.x, o.y + 1.4 * o.scale, o.z), 0.8 * o.scale, PALE[1]);
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: RGB) => { const v = (i: number): V3 => [(i & 1 ? x1 : x0) * HEAD, (i & 2 ? y1 : y0) * HEAD, (i & 4 ? z1 : z0) * HEAD]; for (const [a, b, c, d] of [[0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5], [2, 6, 7, 3]] as const) { tri(v(a), v(b), v(c), col); tri(v(a), v(c), v(d), col); } };
  box(-6.5, -1.5, -9, 6.5, 0.6, 9.5, SHINGLE[0]); box(-2.8, 4.2, -2, 2.8, 6.4, 6, PALE[0]); box(-1.4, 3.9, -7.6, 1.4, 5.2, -2, PALE[1]); for (const s of [-1, 1]) box(s * 2.6 - 0.5, 0.9, -5, s * 2.6 + 0.5, 1.8, 6, PALE[2]);
}

// ── the pieces that come loose ──
const LOOSE: { x: number; z: number; yaw: number }[] = [[-8, -7], [8.4, -2.6], [-9, 4], [1, -4], [8, 11.5], [-6.5, 14]].map(([x, z], i) => ({ x: SKULL.x + x!, z: SKULL.z + z!, yaw: i * 2.1 }));
const PIECE = (() => { const t = new Tris(); bone(t, [[-0.42, 0.1, 0], [-0.3, 0.09, 0.02], [0.1, 0.1, 0.05], [0.42, 0.13, 0]], [0.13, 0.075, 0.07, 0.11], (_y, i) => PALE[i % 3]!, 6, 1, [0, 1, 0]); return t.a; })();
export class SerpentBones implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  /** by piece: the day it was taken, from 1 */
  private took: Record<string, number> = {}; private day = 0; private drawn = ""; private been = false;
  private key = `${setting.save}island-serpent-1`;
  constructor(private h: (x: number, z: number) => number) { try { this.took = nums(JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* none taken */ } }
  readonly net: NetPart = { id: "serpent", tell: () => ({ took: this.took }), hear: (m) => { this.took = nums(m.took); this.save(); } };
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.took)); } catch { /* private mode */ } }
  private there(i: number) { const d = this.took[i]; return i < PIECES && (!d || this.day - d >= REST || this.day < d); }
  update(_dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player, d = Math.hypot(p.x - SKULL.x, p.z - SKULL.z); this.day = Math.floor(c.clock().day) + 1;
    if (d < 75 && !this.been) { this.been = true; if (!this.took.been) { this.took.been = 1; this.save(); c.say("🦴 The world serpent, or what the sea has left of it", 3); } }
    const key = d < 130 ? LOOSE.map((_, i) => (this.there(i) ? 1 : 0)).join("") : ""; if (key === this.drawn) return;
    this.drawn = key; const out: number[] = [];
    LOOSE.forEach((l, i) => { if (key[i] === "1") put(PIECE, l.x, this.h(l.x, l.z), l.z, l.yaw, out); });
    this.mesh = new Float32Array(out); this.v++;
  }
  acts(c: PlaceCtx): PlaceAct[] {
    const p = c.me; let best = -1, bd = 1.7;
    LOOSE.forEach((l, i) => { const d = Math.hypot(p.x - l.x, p.z - l.z); if (this.there(i) && d < bd && Math.abs(p.footY - this.h(l.x, l.z)) < 1.4) { bd = d; best = i; } });
    return best < 0 ? [] : [{ id: "serpent-bone", icon: "🦴", label: "Pick up the bone", go: () => {
      if (!this.there(best)) return; this.took[best] = this.day; this.save(); c.give(BONE, 1); c.sound("knock"); c.buzz?.(15);
      c.say(LOOSE.some((_, i) => this.there(i)) ? `+1 ${c.icon(BONE)} serpent bone` : `+1 ${c.icon(BONE)} serpent bone. That's the last: the sea works more loose in a few days`, 1.8);
    } }];
  }
}
