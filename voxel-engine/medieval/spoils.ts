/**
 * Weapons you find: what a monster was carrying lies where it fell, and in towers, on the castle's walls, on quays and in
 * out-of-the-way places stand racks and crates that nobody is watching.
 *
 *  - `Drops`: each of the barrow-dead with an axe or a sword, the king under the hill, the three trolls and the frost giants lets go of
 *    its weapon when it goes down. It is the same one it hit you with. Take it from one of the dead before it gets up again, and it
 *    gets up with bare hands (dead.ts, `robbed`).
 *  - `FOUND`: the racks and crates (game/shown.ts draws them and offers them). Free to take; there is something in them again after
 *    some days. A weapon you have already gives you its iron instead.
 *
 * What a thing is and does: game/arms.ts. Where each weapon that no shop sells comes from: `SOURCES`, which check.ts goes through.
 */
import { Tris } from "../farm/farm-scene";
import { weaponMesh } from "../farm/weapons";
import { occHard } from "../farm/arrows";
import { sfx } from "../game/audio";
import { gearOf, scrapOf } from "../game/arms";
import { setting } from "../game/setting";
import { along, type Shown } from "../game/shown";
import type { Extra, ExtraCtx } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { D as inCastle, LEVEL, CLIFF, SIDE } from "./castle";
import type { Fallen } from "./dead";
import { RAMPART } from "./giant";
import { FLOOR as HALL_FLOOR, YAW as HALL_YAW, hallAt } from "./dwarfhall";
import { ANVILS } from "./dwarfhall-shapes";
import { M } from "./kit";
import { DEPOT as MILL_DEPOT } from "./millford";
import { BEACON } from "./saltmouth";
import { TOLL } from "./crags";
import { TOWER } from "./town";
import { armed, type At } from "./wares";
import { within } from "./plan";

type V3 = [number, number, number];
// ───────────────────────── what a monster let go of ─────────────────────────
type Drop = { w: string; x: number; y: number; z: number; yaw: number; day: number; level: boolean };
/** the days one lies there; how near you must be to take it (m), and to see it */
const LIES = 3, REACH = 2.4, SEEN = 70, LOOK = 0.2;
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v), cm = (v: number) => Math.round(v * 100) / 100;
const good = (d: unknown): d is Drop => { const o = d as Drop; return !!o && typeof o === "object" && typeof o.w === "string" && !!gearOf(o.w) && !!weaponMesh(o.w) && [o.x, o.y, o.z, o.yaw, o.day].every(num); };

export class Drops implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  /** what lies about, and on which day each was robbed of its weapon, by who had it */
  private lie: Record<string, Drop> = {}; private took: Record<string, number> = {}; private was: Record<string, boolean> = {};
  private look = 0; private drawn = ""; private readonly key = `${setting.save}island-drops-1`; private aim: string | null = null;
  constructor(private of: () => readonly Fallen[], private heightAt: (x: number, z: number) => number) {
    try { this.read(JSON.parse(localStorage.getItem(this.key) ?? "null")); } catch { /* nothing lies about */ }
  }
  /** has its weapon been taken, and it not been home since */
  robbed(key: string) { return this.took[key] !== undefined; }
  private read(m: any) {
    if (!m || typeof m !== "object") return;
    if (m.lie && typeof m.lie === "object") { this.lie = {}; for (const [k, d] of Object.entries(m.lie).slice(0, 40)) if (good(d)) this.lie[k] = { w: d.w, x: d.x, y: d.y, z: d.z, yaw: d.yaw, day: d.day, level: !!d.level }; }
    if (m.took && typeof m.took === "object") { this.took = {}; for (const [k, d] of Object.entries(m.took).slice(0, 40)) if (num(d)) this.took[k] = d as number; }
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ lie: this.lie, took: this.took })); } catch { /* private mode */ } }
  /** (online: every device sees the same ones fall; only the taking has to be told) */
  readonly net: NetPart = { id: "drops", tell: () => ({ lie: this.lie, took: this.took }), hear: (m) => { this.read(m); this.look = 0; this.save(); }, told: (m) => { if (m.k === "took" && typeof m.key === "string" && this.lie[m.key]) { this.took[m.key] = this.lie[m.key]!.day; delete this.lie[m.key]; this.look = 0; this.save(); } } };

  update(dt: number, _t: number, c: ExtraCtx) {
    if ((this.look -= dt) > 0) return; this.look = LOOK;
    const day = Math.floor(c.clock().day), p = c.host.player; let changed = false;
    for (const f of this.of()) {
      const was = this.was[f.key]; this.was[f.key] = f.down;
      if (f.down && was === false && (!this.robbed(f.key) || !f.key.startsWith("dead"))) {
        // (beside it, by its right hand)
        const s = Math.sin(f.yaw), k = Math.cos(f.yaw), off = f.key.startsWith("dead") ? 0.75 : f.key.startsWith("giant") ? 2.4 : 1.9, side = [1, -1, 0].find((q) => { const w = c.host.world, [i, j, l] = w.cell(f.x - k * off * q + s * 0.2, f.y + 0.3, f.z + s * off * q + k * 0.2); return !occHard(w.occAt(i, j, l)); }) ?? 0, x = f.x - k * off * side + s * 0.2, z = f.z + s * off * side + k * 0.2; // (not in a wall)
        delete this.took[f.key]; this.lie[f.key] = { w: f.weapon, x: cm(x), y: cm(f.level ? f.y : this.heightAt(x, z)), z: cm(z), yaw: cm(f.yaw + 0.5), day, level: !!f.level }; changed = true;
      } else if (f.up && this.lie[f.key]) { delete this.lie[f.key]; changed = true; } // (it gets up, and picks it up)
      else if (f.home && this.took[f.key] !== undefined && this.took[f.key] !== day) { delete this.took[f.key]; changed = true; }
    }
    for (const k in this.lie) if (day - this.lie[k]!.day >= LIES || day < this.lie[k]!.day) { delete this.lie[k]; changed = true; }
    if (changed) this.save();
    const l = Object.entries(this.lie).filter(([, d]) => Math.hypot(d.x - p.x, d.z - p.z) < SEEN), key = l.map(([k, d]) => `${k}:${d.x}:${d.z}`).join();
    if (key === this.drawn) return; this.drawn = key;
    const all = new Float32Array(l.reduce((n, [, d]) => n + weaponMesh(d.w)!.length, 0)); let n = 0;
    for (const [, d] of l) { // (flat on its side, along the ground as it slopes)
      const m = weaponMesh(d.w)!, s = Math.sin(d.yaw), k = Math.cos(d.yaw); let low = 0, a = 0, b = 0; for (let i = 0; i < m.length; i += 7) { low = Math.min(low, m[i]!); a = Math.min(a, m[i + 1]!); b = Math.max(b, m[i + 1]!); }
      const at = (q: number) => (d.level ? d.y : this.heightAt(d.x + s * q, d.z + k * q)), ya = at(a), yb = at(b), rise = (yb - ya) / (b - a);
      for (let i = 0; i < m.length; i += 7) { const x = m[i]!, y = m[i + 1]!, z = m[i + 2]!; all[n++] = d.x + s * y + k * z; all[n++] = Math.max(ya + (y - a) * rise, at(0) - 0.02) + x - low + 0.015; all[n++] = d.z + k * y - s * z; for (let q = 3; q < 7; q++) all[n++] = m[i + q]!; }
    }
    this.mesh = all; this.v++;
  }
  private act(key: string, c: PlaceCtx): PlaceAct {
    const d = this.lie[key]!, g = gearOf(d.w)!, name = g.name.toLowerCase(), mine = !!c.has?.(d.w), [item, n] = scrapOf(g);
    return { id: `drop:${key}`, icon: g.icon, label: mine && c.renews?.(d.w) ? `Change your worn ${name}` : mine ? `Take the ${name} for its ${item.toLowerCase()}` : `Take the ${name}`, go: () => {
      if (this.lie[key] !== d) return;
      this.took[key] = d.day; delete this.lie[key]; this.look = 0; this.save(); this.net.post?.({ k: "took", key });
      sfx("lift"); if (mine && c.renews?.(d.w)) c.renew!(d.w); else if (mine) { c.give(item, n); c.say(`${g.icon} You have one already. +${n} ${item.toLowerCase()} out of it`, 2.2); } else c.gain?.(d.w); c.save();
    } };
  }
  acts(c: PlaceCtx): PlaceAct[] {
    let best: string | null = null, far = REACH; for (const [k, d] of Object.entries(this.lie)) { const e = Math.hypot(d.x - c.me.x, d.z - c.me.z); if (e < far && Math.abs(d.y - c.me.footY) < 1.6) { far = e; best = k; } }
    this.aim = best; return best ? [this.act(best, c)] : [];
  }
  tapAt(c: PlaceCtx, eye: readonly number[], dir: readonly number[]): PlaceAct | null {
    for (const [k, d] of Object.entries(this.lie)) if (Math.hypot(d.x - c.me.x, d.z - c.me.z) < REACH + 1 && along(eye, dir, d.x, d.y + 0.1, d.z, 0.5) !== null) return this.act(k, c);
    return null;
  }
}

// ───────────────────────── racks and crates ─────────────────────────
const kept = new Map<string, readonly number[]>(), once = (key: string, make: (t: Tris) => void) => { let a = kept.get(key); if (!a) { const t = new Tris(); make(t); kept.set(key, (a = t.a)); } return a; };
/** a trestle to lean arms on, `n` places wide: two A-shaped ends, a rail with pegs and a board for the butts */
const RACK_H = 0.98, PLACE = 0.46;
const rack = (n: number) => once(`rack${n}`, (t) => {
  const w = (n * PLACE) / 2 + 0.06;
  for (const e of [-1, 1]) { for (const q of [-1, 1]) t.obox([e * w, 0.5, q * 0.14], [0, 0.965, -q * 0.262], [1, 0, 0], [0, q * 0.262, 0.965], [0.52, 0.035, 0.035], M.oakB); t.box(e * w - 0.03, 0.22, -0.24, e * w + 0.03, 0.28, 0.24, M.oak); }
  t.box(-w - 0.06, RACK_H - 0.05, -0.04, w + 0.06, RACK_H + 0.03, 0.04, M.oakC); t.box(-w, 0.05, -0.02, w, 0.11, 0.26, M.oak); t.box(-w, 0.11, 0.22, w, 0.16, 0.26, M.oakB);
  for (let k = 0; k <= n; k++) t.box(-w + 0.06 + k * PLACE - 0.015, RACK_H - 0.03, 0.02, -w + 0.06 + k * PLACE + 0.015, RACK_H + 0.01, 0.17, M.oak);
});
const CH = 0.5, CX = 0.52, CZ = 0.32;
/** a crate of rough boards with rope handles, shut or with its lid thrown back */
const crate = (open: boolean) => once(`crate${open}`, (t) => {
  t.box(-CX, 0, -CZ, CX, 0.04, CZ, M.oak);
  for (const q of [-1, 1]) for (let k = 0; k < 3; k++) { const y = 0.02 + k * 0.157; t.box(-CX, y, q * CZ - 0.02, CX, y + 0.148, q * CZ + 0.02, [M.plank, M.plankB, M.oakC][k]!); t.box(q * CX - 0.02, y, -CZ, q * CX + 0.02, y + 0.148, CZ, [M.plankB, M.plank, M.plankB][k]!); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) { t.box(a * CX - 0.045, 0, b * CZ - 0.045, a * CX + 0.045, CH - 0.01, b * CZ + 0.045, M.oak); t.box(a * CX - 0.05, 0.36, b * CZ - 0.05, a * CX + 0.05, 0.4, b * CZ + 0.05, M.iron); }
  for (const q of [-1, 1]) t.tube([q * (CX + 0.05), 0.3, -0.12], [q * (CX + 0.05), 0.3, 0.12], 0.018, 0.018, 5, M.rope);
  if (open) { t.box(-CX + 0.03, 0.05, -CZ + 0.03, CX - 0.03, 0.3, CZ - 0.03, M.thatchB); for (let k = 0; k < 4; k++) t.box(-CX - 0.04 + k * 0.28, CH - 0.02, -CZ - 0.07, -CX + 0.22 + k * 0.28, CH + 0.62, -CZ - 0.035, k % 2 ? M.plank : M.plankB); t.box(-CX, CH + 0.4, -CZ - 0.04, CX, CH + 0.46, -CZ - 0.015, M.oak); t.box(-CX, CH + 0.1, -CZ - 0.04, CX, CH + 0.16, -CZ - 0.015, M.oak); }
  else { for (let k = 0; k < 4; k++) t.box(-CX - 0.04 + k * 0.28, CH - 0.02, -CZ - 0.05, -CX + 0.22 + k * 0.28, CH + 0.025, CZ + 0.05, k % 2 ? M.plank : M.plankB); for (const x of [-0.32, 0.32]) t.box(x - 0.04, CH + 0.02, -CZ - 0.03, x + 0.04, CH + 0.05, CZ + 0.03, M.oak); }
});
/** where one stands, and what is on it or in it; a rack's weapons are there to see, a crate's when you open it */
export type Cache = { id: string; what: "rack" | "crate"; where: string; at: At; arms: readonly string[]; /** days until it is filled again */ back?: number };
const REFILL = 5;
type Ground = (x: number, z: number) => number;
const near = (o: { x: number; z: number; yaw: number }, x: number, z: number, yaw: number, y: number): At => { const [a, b] = within(o, x, z); return { x: a, y, z: b, yaw: o.yaw + yaw }; };
export function caches(h: Ground): Cache[] {
  const on = (x: number, z: number, yaw: number): At => ({ x, y: h(x, z), z, yaw }), PI2 = Math.PI / 2, ty = h(TOWER.x, TOWER.z), by = h(BEACON.x, BEACON.z), castle = (x: number, z: number, yaw: number, y = LEVEL): At => { const o = inCastle(x, z, yaw); return { x: o.x, y, z: o.z, yaw: o.yaw }; };
  const hall = (x: number, z: number, yaw: number): At => { const p: V3 = hallAt(x, 0, z); return { x: p[0], y: HALL_FLOOR, z: p[2], yaw: HALL_YAW + yaw }; };
  return [
    { id: "lakeby-room", what: "crate", where: "in the watchtower's guard room at Lakeby", at: { x: TOWER.x + 2.1, y: ty + 0.2, z: TOWER.z + 0.5, yaw: -PI2 }, arms: ["hewing-spear", "seax", "throwing-axe"] },
    { id: "lakeby-top", what: "rack", where: "on top of Lakeby's watchtower", at: { x: TOWER.x + 1.2, y: ty + 10.02, z: TOWER.z - 2.35, yaw: 0 }, arms: ["watch-bow", "throwing-axe"] },
    { id: "lakeby-drill", what: "rack", where: "at Lakeby's practice ground", at: on(55.5, -32.4, 0.3), arms: ["javelin", "oak-club", "seax"] },
    { id: "millwath-store", what: "crate", where: "beside the storehouse at Millwath", at: on(...within(MILL_DEPOT, -MILL_DEPOT.hx + 0.7, MILL_DEPOT.hz + 0.75), MILL_DEPOT.yaw), arms: ["bearded-axe", "hewing-sword"] },
    { id: "saltwick-room", what: "crate", where: "in the beacon tower at Saltwick", at: near(BEACON, 2.1, 0.5, -PI2, by + 0.2), arms: ["river-sword", "throwing-axe"] },
    { id: "saltwick-top", what: "rack", where: "on top of Saltwick's beacon tower", at: near(BEACON, 1.2, -2.35, 0, by + 10.02), arms: ["harpoon", "bearded-axe"] },
    { id: "castle-yard", what: "rack", where: "in the castle yard at Aldermere, by the targets", at: castle(-19, 20.5, PI2), arms: ["war-seax", "dane-axe", "javelin"] },
    { id: "castle-wall", what: "crate", where: "on the castle's wall walk", at: castle(SIDE + RAMPART.half - 0.95, 6, -PI2, LEVEL + RAMPART.walk), arms: ["ring-sword", "throwing-axe"] },
    { id: "castle-cliff", what: "rack", where: "by the beacon on the cliff above the castle", at: castle(-20.5, -29.5, 0, LEVEL + CLIFF), arms: ["hewing-spear", "javelin"] },
    { id: "crags", what: "crate", where: "by the trolls' toll stone, where a carter ran for it", at: on(TOLL.x + 3.4, TOLL.z + 3.2, 0.9), arms: ["bearded-axe", "winged-spear", "hewing-sword"] },
    { id: "pass", what: "crate", where: "at the giants' trading place on the pass, against the rocks", at: on(1313, -60.3, 0.15), arms: ["dane-axe", "river-sword"] },
    { id: "dwarves", what: "rack", where: "by the great anvil in the dwarves' hall", at: hall((ANVILS[0]!.x + ANVILS[1]!.x) / 2, -1.1, Math.PI), arms: ["smiths-hammer", "smiths-seax"] },
  ];
}
const free = (id: string) => { const g = gearOf(id)!; return { price: 0, said: `${g.icon} The ${g.name.toLowerCase()} is yours`, spare: scrapOf(g) }; };
/** all of them as things on display */
export function found(h: Ground): Shown[] {
  return caches(h).flatMap((k): Shown[] => {
    if (k.what === "rack") return [
      { id: `${k.id}/rack`, icon: "🪵", name: "the rack", ...k.at, tris: rack(k.arms.length), quiet: true, up: 0.5, r: 0.3, far: 70, use: (c) => ({ label: "Look over the rack", go: () => { c.sound("knock"); c.say("🪵 Pegs for more than hang here. Nobody seems to be counting", 2); } }) },
      ...k.arms.map((id, i) => { const x = (i - (k.arms.length - 1) / 2) * PLACE, m = weaponMesh(id)!; let low = 0; for (let q = 1; q < m.length; q += 7) low = Math.min(low, m[q]!); const p = near(k.at, x, 0.19, 0, k.at.y); return { ...armed(`${k.id}/${id}`, id, p, "lies", undefined, { ...free(id), back: k.back ?? REFILL, far: 60, up: 0.7, r: 0.26 }), tris: leant(id, low) }; }),
    ];
    return [{ id: `${k.id}/crate`, icon: "🧰", name: "a crate", ...k.at, tris: (on: boolean) => crate(on), up: 0.35, r: 0.45, far: 60, secs: 5, use: (c, m) => ({ label: "Open the crate", go: () => {
      const day = Math.floor(c.clock().day) + 1, last = m.get("had"); c.sound("knock");
      if (last && day >= last && day - last < (k.back ?? REFILL)) { c.say("🧰 Only straw. Somebody may leave something here in a few days", 2); return; }
      m.set("had", day); const id = k.arms.find((a) => !c.has?.(a));
      const old = k.arms.find((a) => c.renews?.(a)); if (old) c.renew!(old); else if (id) c.gain?.(id); else { const g = gearOf(k.arms[(day + k.id.length) % k.arms.length]!)!, [item, n] = scrapOf(g); c.give(item, n); c.give("Arrow", 4); c.say(`🧰 Another ${g.name.toLowerCase()}. +${n} ${item.toLowerCase()} out of it, and 4 arrows`, 2.6); }
      c.save();
    } }) }];
  });
}
/** a weapon leant against the rail, its foot on the board */
function leant(id: string, low: number): () => readonly number[] {
  return () => once(`leant-${id}`, (t) => { const m = weaponMesh(id)!, a = 0.16, s = Math.sin(a), c = Math.cos(a); for (let i = 0; i < m.length; i += 7) { const y = m[i + 1]! - low, z = m[i + 2]!; t.a.push(m[i]!, 0.115 + y * c + z * s, z * c - y * s, m[i + 3]!, m[i + 4]!, m[i + 5]!); } });
}
/** you can stand on a crate, and not walk through one, or through a rack */
export class Solid implements Extra {
  mesh = new Float32Array(0); v = 0; private l: Cache[]; constructor(h: Ground) { this.l = caches(h); } update() {}
  topAt(x: number, y: number, z: number): number | null {
    for (const k of this.l) { const dx = x - k.at.x, dz = z - k.at.z; if (Math.abs(dx) > 1.2 || Math.abs(dz) > 1.2) continue; const c = Math.cos(k.at.yaw), s = Math.sin(k.at.yaw), u = Math.abs(dx * c - dz * s), w = Math.abs(dx * s + dz * c), box = k.what === "crate", top = k.at.y + (box ? CH + 0.03 : RACK_H + 0.03); if (u < (box ? CX : (k.arms.length * PLACE) / 2 + 0.1) && w < (box ? CZ : 0.2) && y < top + 0.02 && y > k.at.y - 1.9) return top; }
    return null;
  }
}
/** where each weapon that is won or found comes from, in words */
export function source(id: string): string | null {
  const who: Record<string, string> = { "grave-axe": "carried by the barrow-dead", "grave-sword": "carried by the king's own barrow-dead", "kings-glaive": "carried by the king under the hill", "troll-club": "Mossback's", "oar-scythe": "Longshanks'", "boulder-club": "Cragjaw's", "rime-club": "a frost giant's" };
  return who[id] ?? caches(() => 0).find((k) => k.arms.includes(id))?.where ?? null;
}
