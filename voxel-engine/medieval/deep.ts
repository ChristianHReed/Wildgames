/**
 * Rán's deep: the rough water in the western sea, a long sail from Saltwick, where a fleet went down.
 *
 *  - The swell runs high there (game/swell.ts), and a boat that isn't built for the open sea is pushed back out of it.
 *    A knarr, a merchant vessel or a longship holds her own; in a storm even they are leaned on.
 *  - It is a fishing ground of its own (`groundAt`, layout.ts `ground`): cod, ling and halibut live nowhere else, the
 *    schools are always near and the bites come sooner.
 *  - The masts of nine drowned ships stand out of the water. Four of them, other ones each day (`gleamsOn`), have gold
 *    glinting round them: let a grapnel down beside one, haul it up on the circles, and there may be sunken gold on it,
 *    or something a museum would want. The other wrecks give rope, planks and iron, once a day each.
 *
 * What the gold is for: medieval/terms.ts (a shield, the jarl's steward, Gunnora's stone). What has been hauled up
 * today is kept ("island-deep-1") and shared online.
 */
import { sky, storminess } from "../farm/sky";
import { Tris, hex, rng } from "../farm/farm-scene";
import { glow } from "../farm/fittings";
import type { NetPart } from "../farm/scene";
import type { Boat } from "../game/boat";
import type { Extra, ExtraCtx } from "../game/layout";
import { put } from "../game/models";
import { nums } from "../game/nums";
import type { PlaceAct, PlaceCtx } from "../game/places";
import { setting } from "../game/setting";
import { pushBack, stormBump, swellOf } from "../game/swell";
import { heightAt } from "./land";
import { GOLD, GROUND } from "./terms";

/** its middle, how far out it is at its worst, and where it has died down */
export const DEEP = { x: -4450, z: 160, all: 360, none: 980, name: "Rán's deep" } as const;
/** what else comes up, once each (game/decor.ts) */
export const RELICS = ["deep-ring", "deep-cup", "deep-comb"] as const;
/** how many wrecks have gold round them on any day, how near a boat must lie (m), and how slow (m/s) */
const GLEAMS = 4, REACH = 15, SLOW = 1.6, SEEN = 420, HAULS = 4;

/** how rough the sea is here (0..3, as a boat's `seaworthy`) */
export function roughOf(x: number, z: number) {
  const d = Math.hypot(x - DEEP.x, z - DEEP.z); if (d >= DEEP.none) return 0;
  const k = Math.max(0, Math.min(1, (d - DEEP.all) / (DEEP.none - DEEP.all))), shoal = Math.max(0, Math.min(1, (-heightAt(x, z) - 1.5) / 5));
  return 3 * (1 - k * k * (3 - 2 * k)) * shoal;
}
export const groundAt = (x: number, z: number) => (roughOf(x, z) > 1 ? GROUND : undefined);

export type Wreck = { id: number; x: number; z: number; yaw: number };
export const WRECKS: readonly Wreck[] = Array.from({ length: 9 }, (_, i) => { const a = i * 2.39996 + 0.7, r = 70 + 270 * Math.sqrt(i / 8); return { id: i, x: Math.round(DEEP.x + Math.cos(a) * r), z: Math.round(DEEP.z + Math.sin(a) * r), yaw: i * 1.9 }; });
/** the wrecks with gold round them on a day (for anybody who circles over something worth finding) */
export function gleamsOn(day: number): readonly Wreck[] { const r = rng(Math.floor(day) * 131 + 17), l = [...WRECKS]; while (l.length > GLEAMS) l.splice(Math.floor(r() * l.length), 1); return l; }

// ── what is drawn ──
const OAK = [hex("#5a4634"), hex("#6b553f"), hex("#4a3a2c")] as const, WEED = hex("#4f6b3a"), CLOTH = [hex("#8f3b30"), hex("#c9bb99")] as const, IRON = hex("#4b4f55"), GILT = glow(hex("#ffcf4a"));
/** a mast on the lean, broken off, its yard hanging and a rag of sail on it, stepped in what is left of the hull on the sea floor */
const wreck = (seed: number, floor: number) => {
  const t = new Tris(), r = rng(seed), lean = 1.6 + r() * 1.8, top = 3.6 + r() * 2.2, X = (y: number) => ((y - floor) / (top - floor)) * lean;
  t.tube([0, floor, 0], [X(top), top, 0], 0.3, 0.19, 8, OAK[0]);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); t.tube([X(top) + Math.cos(a) * 0.09, top - 0.1, Math.sin(a) * 0.09], [X(top) + Math.cos(a) * 0.12, top + 0.3 + r() * 0.45, Math.sin(a) * 0.12], 0.07, 0.01, 4, OAK[1]); }
  t.cylinder("y", X(0.25), 0.25, 0, 0.27, 0.6, 8, WEED);
  // the yard, slung across the mast by its lashing, one end nearly in the sea
  const y0 = top * 0.62, a: readonly [number, number, number] = [X(y0) - 0.28, y0 + 1.1, -2.1], b: readonly [number, number, number] = [X(y0) - 0.28, y0 - 1.25, 2.5], at = (s: number) => a.map((v, i) => v + (b[i]! - v) * s) as [number, number, number];
  t.tube([...a], [...b], 0.09, 0.09, 6, OAK[1]); t.cylinder("y", X(y0), y0 + 0.02, 0, 0.3, 0.26, 8, hex("#b09a6c"));
  for (let i = 0; i < 5; i++) { const p = at(0.12 + i * 0.15), q = at(0.12 + (i + 1) * 0.15), d1 = 0.7 + r() * 0.8, d2 = 0.7 + r() * 0.8, c = CLOTH[i % 2]!, p2: [number, number, number] = [p[0] - 0.12, Math.max(0.1, p[1] - d1), p[2]], q2: [number, number, number] = [q[0] - 0.12, Math.max(0.1, q[1] - d2), q[2]]; t.quad(p, q, q2, p2, c); t.quad(p2, q2, q, p, c); }
  // a stay still fast to the stem
  t.tube([X(top - 0.4), top - 0.4, 0], [4.6, floor + 1.6, 0], 0.025, 0.025, 4, hex("#8d7a55"));
  // the hull below: her keel and what ribs still stand
  t.box(-5, floor - 0.1, -0.16, 5, floor + 0.25, 0.16, OAK[2]);
  for (let k = -4; k <= 4; k++) for (const s of [-1, 1]) { const w = 1.7 * (1 - (k / 5.6) ** 2), h = 1.5 + r() * 0.8; t.tube([k * 1.1, floor + 0.1, 0], [k * 1.1, floor + 0.5, s * w * 0.8], 0.09, 0.08, 4, OAK[2]); t.tube([k * 1.1, floor + 0.5, s * w * 0.8], [k * 1.1, floor + h, s * w], 0.08, 0.05, 4, OAK[2]); }
  return t.a;
};
/** planks, a cask and an oar still afloat round her */
const flotsam = (seed: number) => {
  const t = new Tris(), r = rng(seed);
  for (let k = 0; k < 4; k++) { const a = r() * 6.3, d = 2.4 + r() * 3.4, x = Math.cos(a) * d, z = Math.sin(a) * d, u = r() * 3.1, l = 0.6 + r() * 0.8; t.obox([x, 0.02, z], [Math.cos(u), 0, Math.sin(u)], [0, 1, 0], [-Math.sin(u), 0, Math.cos(u)], [l, 0.045, 0.13], OAK[k % 3]!); }
  t.cylinder("x", -3.1, 0.06, 1.6, 0.27, 0.72, 10, hex("#7a5a3c"), hex("#96734e")); for (const x of [-0.24, 0.24]) t.cylinder("x", -3.1 + x, 0.06, 1.6, 0.282, 0.05, 10, IRON);
  return t.a;
};
/** gold in the water: glints that come and go, on the swell */
const glints = (seed: number) => {
  const t = new Tris(), r = rng(seed);
  for (let k = 0; k < 9; k++) { const a = r() * 6.3, d = 1.2 + r() * 2.6, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.1 + r() * 0.13; for (const [dx, dz] of [[s, 0], [0, s]] as const) t.quad([x - dx - dz * 0.22, 0.07, z - dz - dx * 0.22], [x + dx - dz * 0.22, 0.07, z + dz - dx * 0.22], [x + dx + dz * 0.22, 0.07, z + dz + dx * 0.22], [x - dx + dz * 0.22, 0.07, z - dz + dx * 0.22], GILT); }
  return t.a;
};

export class Deep implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  /** the day each wreck was last hauled at (by its id) */
  private had: Record<string, number> = {};
  private key = `${setting.save}island-deep-1`; private drawn = ""; private swell = -1; private chop = 0; private warnT = 0; private inside = false; private hauling = false; private day = 0;
  private hulls: number[][] | null = null; private bits: number[][] = []; private gold: number[][] = [];
  constructor(private waterY: number) { try { this.had = nums(JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* untouched */ } }
  readonly net: NetPart = { id: "deep", tell: () => ({ had: this.had }), hear: (m) => { this.had = nums(m.had); this.save(); } };
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.had)); } catch { /* private mode */ } }
  private left(w: Wreck) { return this.had[w.id] !== this.day; }
  private gleams(w: Wreck) { return this.left(w) && gleamsOn(this.day).includes(w); }

  update(dt: number, t: number, c: ExtraCtx) {
    const p = c.host.player, b = c.seated ? c.boat : null, x = b ? b.x : p.x, z = b ? b.z : p.z, far = Math.hypot(x - DEEP.x, z - DEEP.z);
    this.day = Math.floor(c.clock().day);
    if (far > DEEP.none + SEEN) { this.swell = -1; this.inside = false; if (this.drawn) { this.drawn = ""; this.mesh = new Float32Array(0); this.v++; } return; }
    const rough = roughOf(x, z), storm = storminess();
    // the swell builds as you sail in (the game sets a calm sea each frame first; this is written over it)
    const swell = Math.max(sky.swell, swellOf(rough) * (1 + 0.4 * storm)), chop = Math.max(sky.chop, 0.22 * rough / 3 + storm * 0.55), k = this.swell < 0 ? 1 : Math.min(1, dt * 0.5);
    if (this.swell < 0) this.swell = sky.swell;
    this.swell += (swell - this.swell) * k; this.chop += (chop - this.chop) * k; sky.swell = this.swell; sky.chop = this.chop;
    this.warnT -= dt;
    if (rough > 1.6 && !this.inside) { this.inside = true; if (b) c.say("🌊 Rán's deep. The masts of drowned ships, and here and there, gold", 3.6); }
    else if (rough < 0.4) this.inside = false;
    if (b) { this.lean(dt, b, rough, storm, c); this.fend(b); }
    this.draw(x, z, t);
  }
  /** too rough for her: back toward calmer water (a storm out here leans on the best of them) */
  private lean(dt: number, b: Boat, rough: number, storm: number, c: ExtraCtx) {
    const can = c.specOf(b).seaworthy ?? 0, over = rough + stormBump(rough, storm) * 0.5 - can - 0.25;
    if (!pushBack(dt, b, over, b.x, b.z, roughOf) || this.warnT > 0) return;
    this.warnT = 6; c.say(can < 3 ? "🌊 Too rough for this boat: the sea pushes her back. A knarr, a merchant vessel or a longship would take it" : "⛈️ The storm leans on her. Hold on, or run for calmer water", 3);
  }
  /** a boat goes round a mast, not through it */
  private fend(b: Boat) {
    const [fx, fz] = b.fwd, L = b.LH * 0.85, B = b.form.B * b.g + 0.35;
    for (const w of WRECKS) {
      const dx = b.x - w.x, dz = b.z - w.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const s = Math.max(-L, Math.min(L, -(dx * fx + dz * fz))), nx = dx + fx * s, nz = dz + fz * s, d = Math.hypot(nx, nz) || 0.01; if (d >= B) continue;
      b.x += (nx / d) * (B - d); b.z += (nz / d) * (B - d); b.speed *= 0.9;
    }
  }
  private draw(x: number, z: number, t: number) {
    const near = WRECKS.filter((w) => Math.hypot(w.x - x, w.z - z) < SEEN), beat = Math.floor(t * 1.6) % 2;
    const key = near.map((w) => `${w.id}${this.gleams(w) ? (Math.hypot(w.x - x, w.z - z) < 150 ? beat : "g") : ""}`).join(" ");
    if (key === this.drawn) return;
    this.drawn = key; const out: number[] = [], y = this.waterY;
    this.hulls ??= WRECKS.map((w) => wreck(900 + w.id, heightAt(w.x, w.z) - y));
    if (!this.bits.length) { this.bits = WRECKS.map((w) => flotsam(930 + w.id)); this.gold = [0, 1].map((s) => glints(960 + s)); }
    for (const w of near) { put(this.hulls[w.id]!, w.x, y, w.z, w.yaw, out); put(this.bits[w.id]!, w.x, y, w.z, w.yaw, out, 77); if (this.gleams(w)) put(this.gold[(beat + w.id) % 2]!, w.x, y, w.z, w.yaw, out, 77); }
    this.mesh = new Float32Array(out); this.v++;
  }

  /** from the boat: let the grapnel down by a wreck */
  afloat(c: PlaceCtx): PlaceAct[] {
    if (this.hauling) return [];
    const p = c.me; let w: Wreck | null = null, d = REACH;
    for (const o of WRECKS) { const e = Math.hypot(o.x - p.x, o.z - p.z); if (e < d) { d = e; w = o; } }
    if (!w) return [];
    const at = w, id = "grapnel", icon = "🪝";
    if (!this.left(at)) return [{ id, icon, label: "Nothing more today", last: true, go: () => c.say("🪝 You've had what there is to have here. The sea turns it over by tomorrow", 2.6) }];
    return [{ id, icon, label: "Let down the grapnel", go: () => {
      if (Math.abs(c.boat.speed) > SLOW) { c.say("🪝 You're going too fast to hold a line on her: slack the sail, or drop the anchor", 2.6); return; }
      if (c.hunger < 8) { c.say("Too hungry to haul up a wreck", 1.8); return; }
      this.hauling = true; c.sound("splash"); c.say("🪝 It bites on something. Haul when the ring closes!", 1.8);
      c.heave!(HAULS, (share) => { this.hauling = false; this.up(c, at, share); });
    } }];
  }
  private up(c: PlaceCtx, w: Wreck, share: number) {
    c.feed(-3);
    if (share < 0.5) { c.say("🪝 The line went slack: it fell back. Let the grapnel down again", 2.6); return; }
    if (!this.left(w)) return; // (somebody aboard with you had it first)
    const gold = this.gleams(w); this.had[w.id] = this.day; for (const [k, v] of Object.entries(this.had)) if (v !== this.day) delete this.had[k]; this.save(); this.drawn = "-";
    if (gold) {
      const n = share === 1 ? 2 : 1; c.give(GOLD, n); c.done?.("gold");
      const relic = Math.random() < 0.3 ? RELICS[Math.floor(Math.random() * RELICS.length)]! : null;
      if (relic && c.keep?.(relic)) c.caught?.("🌊", FOUND[relic]!, `Out of a drowned ship's hold, with ${n} sunken gold round it. Put it up in your house`);
      else c.caught?.("👑", `${n} sunken gold`, "Arm rings, buckles and cut coin, still bright. Sell it, or have it worked into a shield");
      return;
    }
    const [k, n] = ([["Rope", 1], ["Planks", 4], ["Iron", 1]] as const)[(w.id + this.day) % 3]!; c.give(k, n);
    c.say(`🪝 +${n} ${c.icon(k)} ${k.toLowerCase()} off the wreck. Gold gleams in the water where there is any`, 2.8);
  }
  /** on the map, once you are out there: where gold is glinting today */
  chart(c: ExtraCtx) { const p = c.host.player; return this.inside || Math.hypot(p.x - DEEP.x, p.z - DEEP.z) < DEEP.none ? WRECKS.filter((w) => this.gleams(w)).map((w) => ({ x: w.x, z: w.z, name: "Gold in the water", color: "#e0a92c" })) : []; }
}
const FOUND: Record<string, string> = { "deep-ring": "A twisted silver arm ring", "deep-cup": "A drowned king's cup", "deep-comb": "A whalebone comb" };
