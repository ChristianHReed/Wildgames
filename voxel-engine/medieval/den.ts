/**
 * The great wolves' den, in the middle of Ironwood (ironwood.ts): great slabs of stone leaning on each other in a clearing, to walk into.
 * Round it lie the bones of what the pack brought home. `Den` lets you search them: antlers, arrows, a lost purse or a bar of
 * iron. There is more after `REST` days, and what one player has searched is searched for all who play together.
 */
import { Tris, hex, part, rng, type Kind } from "../farm/farm-scene";
import { put } from "../game/models";
import { ARROW } from "../game/kit";
import { nums } from "../game/nums";
import { setting } from "../game/setting";
import { sfx } from "../game/audio";
import type { Extra, ExtraCtx } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { DEN, ironAt } from "./ironwood";

const STONE = ["#54575e", "#62656c", "#70737b", "#5d5755"].map(hex), RUST = ["#54382e", "#5f4034"].map(hex), MOSS = hex("#4c5a34");
type V3 = readonly [number, number, number];
/** a rough slab between eight corners (the lower four, then the upper four above them), each face in two facets of its own shade */
function slab(t: Tris, r: () => number, c: readonly V3[], top = STONE) {
  const k = () => (r() < 0.08 ? RUST[Math.floor(r() * 2)]! : STONE[Math.floor(r() * 4)]!);
  const quad = (a: number, b: number, d: number, e: number, col = k) => { t.tri(c[a]!, c[b]!, c[d]!, col()); t.tri(c[a]!, c[d]!, c[e]!, col()); };
  quad(0, 1, 5, 4); quad(1, 2, 6, 5); quad(2, 3, 7, 6); quad(3, 0, 4, 7); quad(4, 5, 6, 7, () => (r() < 0.45 ? MOSS : top[Math.floor(r() * top.length)]!)); quad(3, 2, 1, 0);
}
/** a block standing on the ground: its middle, half sizes, turn, and how far its top leans */
function block(t: Tris, r: () => number, x: number, z: number, hx: number, hz: number, tall: number, yaw: number, lx = 0, lz = 0, foot = -1) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (a: number, y: number, b: number, k: number): V3 => { const u = a * hx * k + (r() - 0.5) * hx * 0.25, v = b * hz * k + (r() - 0.5) * hz * 0.25; return [x + u * c + v * s + (y > foot ? lx : 0), y > foot ? y + (r() - 0.5) * 0.2 : y, z - u * s + v * c + (y > foot ? lz : 0)]; };
  slab(t, r, [P(-1, foot, 1, 1), P(1, foot, 1, 1), P(1, foot, -1, 1), P(-1, foot, -1, 1), P(-1, tall, 1, 0.78), P(1, tall, 1, 0.78), P(1, tall, -1, 0.78), P(-1, tall, -1, 0.78)]);
}
/** the hollow under the stones opens to the south (+z): two walls and a back that carry the roof slab, and boulders against them */
function denParts() {
  const t = new Tris(), r = rng(96);
  block(t, r, -2.7, -0.4, 0.85, 3.1, 2.7, 0.06); block(t, r, 2.7, -0.4, 0.85, 3.1, 2.6, -0.06); block(t, r, 0, -3.3, 2.9, 0.8, 2.8, 0);
  slab(t, r, [[-4.1, 2.35, 3.0], [4.0, 2.3, 3.2], [3.7, 2.3, -4.6], [-3.9, 2.35, -4.4], [-3.3, 3.5, 2.3], [3.2, 3.3, 2.4], [2.9, 4.1, -3.7], [-3.0, 4.2, -3.5]]);
  block(t, r, -4.6, 0.8, 1.3, 1.7, 1.5, 0.5, 0.35); block(t, r, 4.7, -1.4, 1.4, 2.0, 1.9, -0.4, -0.4); block(t, r, 0.6, -5.3, 2.2, 1.3, 2.2, 0.2, 0, 0.4); block(t, r, 4.5, 2.4, 0.9, 0.8, 0.8, 0.9);
  // (a standing stone over it, seen above the brush)
  block(t, r, -3.9, -3.9, 0.95, 0.8, 5.6, 0.4, 0.5, 0.3);
  return [part(t, true)];
}
export const denKinds = (h: (x: number, z: number) => number): Kind[] => [{ name: "den-stones", parts: denParts(), at: [{ x: DEN.x, y: Math.min(...[[-5, -5], [5, -5], [-5, 4], [5, 4], [0, 0]].map(([a, b]) => h(DEN.x + a!, DEN.z + b!))), z: DEN.z, yaw: 0 }] }];

// ── the bones ──
/** where they lie, from the den's middle, and the days till there is something in them again */
export const HEAPS: readonly (readonly [number, number])[] = [[0.4, -1.2], [6.4, 6.6], [-6.8, 5.4]];
const REST = 3, SEEN = 80;
const BONE = ["#e6dcc2", "#d2c6a8", "#b9ac8c"].map(hex);
function heap(seed: number): number[] {
  const t = new Tris(), r = rng(seed), k = () => BONE[Math.floor(r() * 3)]!;
  // long bones, criss-cross, a cage of ribs, and a skull with its antlers
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.55, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * 6.28, l = 0.2 + r() * 0.14, y = 0.05 + r() * 0.12, p: V3 = [x - Math.cos(b) * l, y, z - Math.sin(b) * l], q: V3 = [x + Math.cos(b) * l, y + 0.05, z + Math.sin(b) * l]; rod(t, p, q, 0.022, k()); for (const e of [p, q]) t.ellipsoid(e[0], e[1], e[2], 0.04, 0.032, 0.04, b, 5, k); }
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const z = -0.32 + i * 0.12, m: V3 = [0.25 + s * 0.24, 0.26, z], top: V3 = [0.25 + s * 0.05, 0.42 - i * 0.02, z - 0.05]; rod(t, [0.25 + s * 0.17, 0.02, z + 0.03], m, 0.016, k()); rod(t, m, top, 0.016, k()); }
  rod(t, [0.25, 0.42, -0.42], [0.25, 0.33, 0.25], 0.03, BONE[1]!);
  t.ellipsoid(-0.38, 0.12, 0.3, 0.1, 0.09, 0.15, 0.6, 6, k); t.ellipsoid(-0.3, 0.09, 0.42, 0.055, 0.05, 0.12, 0.6, 5, k);
  for (const s of [-1, 1]) { const a: V3 = [-0.42 + s * 0.05, 0.19, 0.22], b: V3 = [-0.45 + s * 0.2, 0.42, 0.1], c: V3 = [-0.42 + s * 0.24, 0.62, 0.2]; rod(t, a, b, 0.018, BONE[2]!); rod(t, b, c, 0.013, BONE[2]!); rod(t, b, [b[0] + s * 0.1, b[1] + 0.1, b[2] + 0.12], 0.011, BONE[2]!); }
  return t.a;
}
/** a straight stick of three sides */
function rod(t: Tris, a: V3, b: V3, w: number, c: readonly [number, number, number]) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, l = Math.hypot(...d) || 1, flat = Math.abs(d[1]) < 0.8 * l, u: V3 = flat ? [-d[2] / l, 0, d[0] / l] : [1, 0, 0], v: V3 = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l];
  const P = (p: V3, k: number): V3 => { const g = k * 2.094, x = Math.cos(g) * w, y = Math.sin(g) * w; return [p[0] + u[0] * x + v[0] * y, p[1] + u[1] * x + v[1] * y, p[2] + u[2] * x + v[2] * y]; };
  for (let k = 0; k < 3; k++) t.quad(P(a, k), P(a, k + 1), P(b, k + 1), P(b, k), c);
}

/** the bones you can search, and a word when you come under the trees */
export class Den implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  /** by heap: the day it was last searched, and one */
  private been: Record<string, number> = {}; private day = 0; private drawn = false; private inside = false; private quiet = 0;
  private readonly key = `${setting.save}island-den-1`; private readonly at: { x: number; y: number; z: number }[];
  constructor(heightAt: (x: number, z: number) => number) {
    this.at = HEAPS.map(([a, b]) => ({ x: DEN.x + a, z: DEN.z + b, y: heightAt(DEN.x + a, DEN.z + b) }));
    try { this.been = nums(JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* not been here */ }
  }
  readonly net: NetPart = { id: "den", tell: () => ({ been: this.been }), hear: (m) => { this.been = nums(m.been); this.save(); } };
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.been)); } catch { /* private mode */ } }
  /** is there something to find in a heap? */
  private full(i: number) { const d = this.been[i]; return !d || this.day - d >= REST || this.day < d; }
  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player; this.day = Math.floor(c.clock().day) + 1; this.quiet -= dt;
    const near = Math.hypot(p.x - DEN.x, p.z - DEN.z) < SEEN;
    if (near !== this.drawn) { this.drawn = near; const out: number[] = []; if (near) this.at.forEach((q, i) => put(heap(970 + i), q.x, q.y, q.z, i * 2.1, out)); this.mesh = new Float32Array(out); this.v++; }
    const k = ironAt(p.x, p.z);
    if (!this.inside && k > 0.35) { this.inside = true; if (this.quiet <= 0) { sfx("howl", { vol: 0.7 }); c.say("🌲 Ironwood. The great wolves hunt here, in packs. Keep a wall or a tree at your back", 4.5); } }
    else if (this.inside && k < 0.08) { this.inside = false; this.quiet = 240; }
  }
  acts(c: PlaceCtx): PlaceAct[] {
    const i = this.at.findIndex((q, k) => this.full(k) && Math.hypot(q.x - c.me.x, q.z - c.me.z) < 1.9); if (i < 0) return [];
    return [{ id: "den:bones", icon: "🦴", label: "Search the bones", go: () => {
      if (!this.full(i)) return;
      const r = rng(this.day * 31 + i * 7), got: [string, number][] = [["Antler", 1 + Math.floor(r() * 2)], [ARROW, 3 + Math.floor(r() * 5)]], purse = r() < 0.4 ? 15 + Math.floor(r() * 26) : 0;
      if (!purse) got.push(["Iron", 1 + Math.floor(r() * 2)]);
      this.been[i] = this.day; this.save(); for (const [k, n] of got) c.give(k, n); if (purse) c.paid(purse);
      c.sound("rustle"); c.buzz?.(20); c.say(`${got.map(([k, n]) => `+${n} ${c.icon(k)}`).join("  ")}${purse ? `  +${purse} 🪙` : ""}. Somebody came here before you, and stayed`, 3);
    } }];
  }
}
