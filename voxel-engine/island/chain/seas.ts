/**
 * The sea between the islands of the chain, as a part of the cozy game (game.ts `Extra`):
 *
 *  - The swell grows with distance from the home waters (chart.ts `roughAt`): a few centimetres round the home isle
 *    and its near neighbours, where a rowboat goes, ~40 cm at the edge of the home waters, ~80 cm across the open
 *    water to the far islands and a metre and a half out on the open ocean. Close round any island the sea is calm
 *    again in its lee. It sets `sky.swell` for the viewer and the boats (farm/sea.ts), where you are.
 *  - A storm (or a stiff wind) whips up a short breaking chop on top, and the swell runs higher (`sky.chop`).
 *  - A boat that cannot take the sea it is in struggles: it slows and is pushed back toward calmer water, harder the
 *    worse it gets; far past what it can take it is turned back (voyage.ts). A storm makes every sea rougher.
 *  - Winter (game/seasons.ts `sky.ice`): ice floes drift in the rough water past the home waters and bergs stand in
 *    the open sea. A berg stops any boat; floes stop the small boats, while a decked ship pushes slowly through
 *    them. The calm shallows round the island's shore freeze over (only where too shallow for a keel).
 */
import { sky, storminess } from "../../farm/sky";
import type { Boat } from "../../game/boat";
import type { Extra, ExtraCtx } from "../../game/game";
import { roughAt, seaworthyOf, type Isle } from "./chart";

/** a crest's height (m) by how rough the sea is: 0 calm, 1 moderate, 2 rough open water, 3 the open ocean */
const SWELL_M = [0.07, 0.38, 0.8, 1.45];
export const swellOf = (rough: number) => {
  const r = Math.max(0, Math.min(3, rough)), i = Math.min(2, Math.floor(r));
  return SWELL_M[i]! + (SWELL_M[i + 1]! - SWELL_M[i]!) * (r - i);
};
/** how much rougher a storm makes the sea (in the same steps as `seaworthy`), out of an island's lee */
export const stormBump = (rough: number, storm: number) => Math.min(1, rough * 2) * storm * 0.9;

type Berg = { x: number; z: number; r: number; h: number; seed: number; floe: boolean };
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** every berg and floe of the chain (sea coordinates), the same each winter */
let ICE: Berg[] | null = null;
function iceField(): Berg[] {
  if (ICE) return ICE;
  const out: Berg[] = [];
  for (let i = 0; out.length < 60 && i < 4000; i++) { // bergs, out in the open water
    const x = (rnd(i) - 0.5) * 2200, z = (rnd(i + 0.5) - 0.5) * 2000;
    if (roughAt(x, z) < 1.6) continue;
    out.push({ x, z, r: 4 + rnd(i + 0.3) * 5, h: 7 + rnd(i + 0.7) * 11, seed: i, floe: false });
  }
  for (let p = 0; p < 70; p++) { // floes, in drifts of a few dozen past the edge of the home waters
    const cx = (rnd(p + 900) - 0.5) * 1800, cz = (rnd(p + 901.5) - 0.5) * 1600, rr = roughAt(cx, cz);
    if (rr < 0.7 || rr > 2.6) continue;
    for (let j = 0; j < 14; j++) {
      const a = rnd(p * 31 + j) * Math.PI * 2, d = Math.sqrt(rnd(p * 31 + j + 0.4)) * 34;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (roughAt(x, z) < 0.6) continue;
      out.push({ x, z, r: 1.4 + rnd(p * 31 + j + 0.8) * 2.8, h: 0, seed: p * 31 + j, floe: true });
    }
  }
  return (ICE = out);
}

type RGB = readonly [number, number, number];
const SNOW: RGB = [0.93, 0.96, 1.0], BLUE: RGB = [0.66, 0.82, 0.92], DEEP: RGB = [0.42, 0.66, 0.8];
/** a box (x0..x1, y0..y1, z0..z1) as 12 triangles, top lighter than its sides; alpha 77: afloat, smooth (bobs on the GPU) */
function box(v: number[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, top: RGB, side: RGB, a = 77) {
  const q = (p: number[][], c: RGB) => { for (const i of [0, 1, 2, 0, 2, 3]) v.push(p[i]![0]!, p[i]![1]!, p[i]![2]!, c[0], c[1], c[2], a); };
  q([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], top);
  q([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], side);
  q([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]], side);
  q([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], side);
  q([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], side);
  q([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], side);
}

export class Seas implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private builtAt: [number, number] = [NaN, NaN];
  private builtIce = -1;
  private warnT = 0;
  /** the sea where you are, eased (-1: not yet) */
  private swell = -1; private chop = 0;
  /** the shore ice of this island: flat plates in the shallows (island coordinates x0 z0 x1 z1 per plate) */
  private shore: number[] | null = null;
  constructor(private here: Isle) {}

  sea(x: number, z: number): [number, number] { return [this.here.at[0] + x, this.here.at[1] + z]; }

  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player, b = c.seated ? c.boat : null, wx = b ? b.x : p.x, wz = b ? b.z : p.z;
    const [sx, sz] = this.sea(wx, wz), rough = roughAt(sx, sz), storm = storminess();
    // the sea where you are (eased, so sailing out it builds up rather than steps)
    const swell = swellOf(rough) * (1 + 0.6 * storm), chop = storm * (0.45 + 0.55 * Math.min(1, rough));
    const k = Math.min(1, dt * 0.5);
    // (the game sets a calm sea each frame first: game.ts; this island's sea is kept here and written over it)
    if (this.swell < 0) { this.swell = swell; this.chop = chop; }
    this.swell += (swell - this.swell) * k; this.chop += (chop - this.chop) * k;
    sky.swell = this.swell; sky.chop = this.chop;
    if (b) this.struggle(dt, b, sx, sz, rough + stormBump(rough, storm), c);
    // winter ice: drawn round you, rebuilt when you have moved or the ice has grown or melted
    const ice = Math.round(sky.ice * 20) / 20;
    if (ice !== this.builtIce || Math.hypot(sx - this.builtAt[0], sz - this.builtAt[1]) > 30 || isNaN(this.builtAt[0])) {
      this.builtIce = ice; this.builtAt = [sx, sz];
      this.mesh = this.iceMesh(sx, sz, ice, c); this.v++;
    }
    if (b && ice > 0) this.bump(dt, b, ice, c);
    this.warnT -= dt;
  }

  /** too rough for this boat: it slows and is pushed back toward calmer water */
  private struggle(dt: number, b: Boat, sx: number, sz: number, sea: number, c: ExtraCtx) {
    const can = seaworthyOf(c.specOf(b)), over = sea - can - 0.25;
    if (over <= 0) return;
    // which way the water gets calmer
    const e = 6, gx = roughAt(sx + e, sz) - roughAt(sx - e, sz), gz = roughAt(sx, sz + e) - roughAt(sx, sz - e), gl = Math.hypot(gx, gz) || 1;
    const push = Math.min(2.6, 0.9 + over * 2.2);
    b.x -= (gx / gl) * push * dt; b.z -= (gz / gl) * push * dt;
    b.speed *= Math.exp(-dt * (0.6 + over * 2));
    if (this.warnT <= 0) {
      this.warnT = 5;
      const storm = storminess() > 0.4;
      c.say(storm ? "⛈️ The storm's waves push you back: too rough for this boat" : can === 0 ? "🌊 The waves are too big for a rowboat: they push you back" : "🌊 Heavy swell: this boat struggles. A bigger one would take it", 2.6);
    }
  }

  /** bergs stop any boat; floes stop the small ones and slow a decked ship */
  private bump(dt: number, b: Boat, ice: number, c: ExtraCtx) {
    const [sx, sz] = this.sea(b.x, b.z), big = seaworthyOf(c.specOf(b)) >= 2, hull = b.LH * 0.6;
    for (const g of iceField()) {
      if (rnd(g.seed + 0.25) > ice) continue;
      const dx = sx - g.x, dz = sz - g.z, d = Math.hypot(dx, dz), R = g.r * (g.floe ? 0.85 : 0.75) + hull;
      if (d >= R) continue;
      if (g.floe && big) { b.speed *= Math.exp(-dt * 1.2); continue; } // (a decked ship shoulders the floes aside)
      const n = R - d + 0.02; b.x += (dx / (d || 1)) * n; b.z += (dz / (d || 1)) * n;
      if (Math.abs(b.speed) > 0.3 && this.warnT <= 0) {
        this.warnT = 4;
        c.say(g.floe ? "🧊 Pack ice: too thick for this boat. A decked ship can push through" : "🧊 An iceberg! Steer round it", 2.4);
      }
      b.speed *= -0.25;
    }
  }

  private iceMesh(sx: number, sz: number, ice: number, c: ExtraCtx): Float32Array {
    if (ice <= 0) return new Float32Array(0);
    const v: number[] = [], y = this.here.scene.waterY, ox = this.here.at[0], oz = this.here.at[1];
    for (const g of iceField()) {
      if (rnd(g.seed + 0.25) > ice || Math.hypot(g.x - sx, g.z - sz) > 420) continue;
      const x = g.x - ox, z = g.z - oz, s = g.seed;
      if (g.floe) { // a flat slab or two, just proud of the water
        const r = g.r, a = r * (0.7 + 0.3 * rnd(s + 0.1)), w = r * (0.7 + 0.3 * rnd(s + 0.2));
        box(v, x - a, y - 0.25, z - w, x + a, y + 0.1, z + w, SNOW, BLUE);
        const ex = (rnd(s + 0.3) - 0.5) * r, ez = (rnd(s + 0.4) - 0.5) * r;
        box(v, x + ex - w * 0.6, y - 0.25, z + ez - a * 0.6, x + ex + w * 0.6, y + 0.08, z + ez + a * 0.6, SNOW, BLUE);
        continue;
      }
      // a berg: blocks stacked smaller toward a crooked peak, with its broad foot showing pale under the water
      const r = g.r, h = g.h;
      box(v, x - r * 1.2, y - 3.5, z - r, x + r * 1.1, y + 0.05, z + r * 1.15, BLUE, DEEP);
      let cx = x, cz = z, y0 = y - 0.2, w = r;
      const n = 3 + Math.floor(rnd(s + 0.6) * 2);
      for (let i = 0; i < n; i++) {
        const lh = (h / n) * (1.15 - i * 0.12), ww = w * (0.85 + 0.25 * rnd(s + i + 0.1)), dd = w * (0.75 + 0.3 * rnd(s + i + 0.2));
        box(v, cx - ww, y0, cz - dd, cx + ww, y0 + lh, cz + dd, SNOW, BLUE);
        for (let j = 0; j < 2; j++) { // crags on its flanks
          const a = rnd(s + i * 7 + j) * Math.PI * 2, cw = ww * (0.35 + 0.25 * rnd(s + i * 7 + j + 0.5)), ch = lh * (0.5 + 0.9 * rnd(s + i * 7 + j + 0.9));
          const qx = cx + Math.cos(a) * ww * 0.9, qz = cz + Math.sin(a) * dd * 0.9;
          box(v, qx - cw, y0 - 0.2, qz - cw * 0.8, qx + cw, y0 + ch, qz + cw * 0.8, SNOW, BLUE);
        }
        cx += (rnd(s + i + 0.3) - 0.5) * w * 0.6; cz += (rnd(s + i + 0.4) - 0.5) * w * 0.6;
        y0 += lh; w *= 0.62;
      }
    }
    // the island's frozen shallows: plates of ice where the water is too shallow for a keel
    for (let i = 0; i < (this.shore ??= this.shoreIce(c)).length; i += 4) {
      const [x0, z0, x1, z1] = [this.shore[i]!, this.shore[i + 1]!, this.shore[i + 2]!, this.shore[i + 3]!];
      if (rnd(x0 * 0.37 + z0 * 0.11) > ice * 1.3) continue;
      box(v, x0, y - 0.06, z0, x1, y + 0.04, z1, SNOW, BLUE, 41);
    }
    return new Float32Array(v);
  }

  private shoreIce(c: ExtraCtx) {
    const S = this.here.scene, H = S.half, y = S.waterY, st = 2, out: number[] = [];
    for (let z = -H; z < H; z += st) {
      let run = -1;
      for (let x = -H; x <= H; x += st) {
        const d = x < H ? y - S.heightAt(x + st / 2, z + st / 2) : -1, ok = d > 0.04 && d < 0.32;
        if (ok && run < 0) run = x;
        if (!ok && run >= 0) { out.push(run, z, x, z + st); run = -1; }
      }
    }
    return out;
  }
}
