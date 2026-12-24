/**
 * Stone, flint and iron ore out of the rocks in the hills (land.ts `rocksBy`): every rock there can be worked.
 *
 *  - What a rock has to give sits on its face: grey flints in any of them, rust-red ore in about one in three.
 *  - With bare hands you can prise out a flint or two. With a miner's pick (game/making.ts) each blow brings a piece of
 *    stone, or of ore where there is iron. A rock that has been worked out has more to give after `REST` days.
 *  - Its pieces are drawn here, near you, over the still rock of the tile; they go as you break them out.
 *
 * What has been taken is kept ("island-diggings-1") and shared online.
 */
import { put } from "../game/models";
import { setting } from "../game/setting";
import { nums } from "../game/nums";
import type { Extra, ExtraCtx } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { Tris, hex, rng } from "../farm/farm-scene";
import { outcrop } from "../island/harbour";
import type { Rock } from "./land";

/** the pieces a rock gives before it is worked out, the flints among them that come by hand, and the days till there is more */
export const PIECES = 4, FLINTS = 2, REST = 2;
export const STONE = "Stone", FLINT = "Flint", ORE = "Iron ore";
/** how near you stand to work one (m, from its middle), how far its pieces are drawn, and how long a blow takes (s) */
const REACH = 3.1, SEEN = 70, BLOW = 0.75;

const rust = [hex("#a4512b"), hex("#c06a34"), hex("#8a3f22")] as const, grey = [hex("#3c3f46"), hex("#565a63"), hex("#e0dccf")] as const;
/** where the pieces sit on the rock's face: points of its own mesh, well out and at hand height, all round it */
const SPOTS = (() => {
  const t = outcrop(97)[0]!.tris, best = new Map<number, [number, number, number, number]>();
  for (let i = 0; i < t.length; i += 18) {
    const x = (t[i]! + t[i + 6]! + t[i + 12]!) / 3, y = (t[i + 1]! + t[i + 7]! + t[i + 13]!) / 3, z = (t[i + 2]! + t[i + 8]! + t[i + 14]!) / 3;
    if (y < 0.75 || y > 1.35) continue;
    const a = Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 8) % 8, d = Math.hypot(x, z), o = best.get(a);
    if (!o || d > o[3]) best.set(a, [x, y, z, d]);
  }
  return [0, 4, 2, 6, 1, 5, 3, 7].flatMap((a) => (best.has(a) ? [best.get(a)!] : []));
})();
/** a knot of ore or a flint, half out of the rock */
const lump = (ore: boolean, seed: number) => {
  const t = new Tris(), r = rng(seed), cs = ore ? rust : grey;
  for (let k = 0; k < (ore ? 4 : 2); k++) t.ellipsoid((r() - 0.5) * 0.2, (r() - 0.5) * 0.18, (r() - 0.5) * 0.2, 0.09 + r() * 0.06, 0.07 + r() * 0.05, 0.09 + r() * 0.05, r() * 3, 6, () => cs[Math.floor(r() * 3)]!);
  return t.a;
};
const LUMPS = { ore: [1, 2, 3, 4].map((s) => lump(true, 700 + s)), flint: [1, 2, 3, 4].map((s) => lump(false, 720 + s)) };

const idOf = (r: Rock) => `${r.x},${r.z}`;
export class Diggings implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  /** by rock: the day it was last begun on, times 100, and ten times the pieces taken, and the flints */
  private dug: Record<string, number> = {};
  private near: Rock[] = []; private at = [1e9, 1e9]; private drawn = ""; private blowT = 0; private day = 0;
  private key = `${setting.save}island-diggings-1`;
  constructor(private rocksBy: (x: number, z: number, r: number) => Rock[]) {
    try { this.dug = nums(JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* untouched */ }
  }
  readonly net: NetPart = { id: "diggings", tell: () => ({ dug: this.dug }), hear: (m) => { this.dug = nums(m.dug); this.save(); } };
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.dug)); } catch { /* private mode */ } }

  /** what a rock still has: pieces to break off, and flints to be had by hand */
  left(r: Rock) {
    const v = this.dug[idOf(r)] ?? 0, d = Math.floor(v / 100), old = !v || this.day - d >= REST || this.day < d;
    return old ? { pieces: PIECES, flints: FLINTS } : { pieces: PIECES - Math.floor((v % 100) / 10), flints: FLINTS - (v % 10) };
  }
  private take(r: Rock, what: "pieces" | "flints") {
    const l = this.left(r); l[what]--;
    this.dug[idOf(r)] = this.day * 100 + (PIECES - l.pieces) * 10 + (FLINTS - l.flints);
    for (const [k, v] of Object.entries(this.dug)) if (this.day - Math.floor(v / 100) >= REST) delete this.dug[k]; // (rested: as good as new)
    this.save();
  }
  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player; this.blowT = Math.max(0, this.blowT - dt); this.day = Math.floor(c.clock().day) + 1;
    if (Math.hypot(p.x - this.at[0]!, p.z - this.at[1]!) > 12) { this.at = [p.x, p.z]; this.near = this.rocksBy(p.x, p.z, SEEN); }
    const key = this.near.map((r) => { const l = this.left(r); return `${idOf(r)}:${l.pieces}${l.flints}`; }).join(" ");
    if (key === this.drawn) return;
    this.drawn = key; const out: number[] = [];
    for (const r of this.near) {
      const l = this.left(r), cs = Math.cos(r.yaw), sn = Math.sin(r.yaw), n = r.ore ? l.pieces : Math.min(l.pieces, l.flints);
      SPOTS.slice(0, n * 2).forEach(([x, y, z], i) => put(LUMPS[r.ore ? "ore" : "flint"][i % 4]!, r.x + x * cs + z * sn, r.y + y, r.z - x * sn + z * cs, r.yaw + i, out));
    }
    this.mesh = new Float32Array(out); this.v++;
  }
  /** what can be done to a rock from where you stand */
  private act(c: PlaceCtx, r: Rock): PlaceAct {
    const l = this.left(r), pick = !!c.owns?.("pick"), id = "dig-rock";
    if (l.pieces > 0 && pick) return { id, icon: "⛏️", label: r.ore ? "Mine iron ore" : "Break stone", go: () => {
      if (this.blowT > 0) return;
      if (c.hunger < 6) { c.say("Too hungry to swing a pick", 1.8); return; }
      this.blowT = BLOW; c.me.yaw = Math.atan2(c.me.x - r.x, c.me.z - r.z); c.wield?.("pick"); c.sound("knock"); c.buzz?.(25); c.feed(-0.8); this.take(r, "pieces");
      const got = [r.ore ? ORE : STONE], after = this.left(r); if (!r.ore && after.flints > 0 && after.pieces < after.flints + 1) { this.take(r, "flints"); got.push(FLINT); }
      for (const k of got) c.give(k, 1);
      c.done?.("mine"); c.say(`${got.map((k) => `+1 ${c.icon(k)} ${k.toLowerCase()}`).join("  ")}${after.pieces ? "" : ". That's all it has for now"}`, 1.6);
    } };
    if (!pick && l.pieces > 0 && l.flints > 0) return { id, icon: "🪨", label: "Prise out a flint", go: () => {
      if (this.blowT > 0) return;
      this.blowT = BLOW; this.take(r, "flints"); c.give(FLINT, 1); c.sound("knock"); c.buzz?.(12); c.feed(-0.5);
      c.say(this.left(r).flints ? `+1 ${c.icon(FLINT)} flint` : r.ore ? `+1 ${c.icon(FLINT)} flint. That red is iron: a ⛏️ miner's pick would get it out` : `+1 ${c.icon(FLINT)} flint. With 2 and some wood you can make a ⛏️ miner's pick: 🎒 ▸ Make`, 3);
    } };
    return { id, icon: "🪨", label: l.pieces > 0 ? "Look at the rock" : "Worked out", last: true, go: () => c.say(l.pieces > 0 ? "No more loose flints. A ⛏️ miner's pick breaks the rest: 🎒 ▸ Make" : `Worked out. There will be more in ${REST} days`, 2.4) };
  }
  private by(c: PlaceCtx) {
    const p = c.me; let best: Rock | null = null, bd = REACH;
    for (const r of this.near) { const d = Math.hypot(r.x - p.x, r.z - p.z); if (d < bd && Math.abs(r.y - p.footY) < 2.6) { bd = d; best = r; } }
    return best;
  }
  acts(c: PlaceCtx) { const r = this.by(c); return r ? [this.act(c, r)] : []; }
  tapAt(c: PlaceCtx, eye: readonly number[], dir: readonly number[]) {
    const r = this.by(c); if (!r) return null;
    const ox = r.x - eye[0]!, oy = r.y + 0.9 - eye[1]!, oz = r.z - eye[2]!, t = ox * dir[0]! + oy * dir[1]! + oz * dir[2]!;
    return t > 0 && Math.hypot(ox - dir[0]! * t, oy - dir[1]! * t, oz - dir[2]! * t) < 1.2 ? this.act(c, r) : null;
  }
}
