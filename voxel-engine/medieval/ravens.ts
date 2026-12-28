/**
 * Two ravens, older than anyone's grandmother: they had a master once, and outlived him. By day they circle over something
 * worth finding, another thing in another place each day, always within a walk of a town or the Ash. Go where they circle
 * and dig it up; then they are off till tomorrow. From the Ash you see where they are (land-spirits.ts).
 *
 * What they find is a day's small wages, in goods the realm has uses for. It is the same for everyone online, and goes to
 * whoever digs first.
 */
import { put } from "../game/models";
import { setting } from "../game/setting";
import type { Extra, ExtraCtx } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { sfx } from "../game/audio";
import { hx, loft, tube, type Low, type RGB, type V3 } from "../farm/lowmesh";
import { hex, rng, Tris } from "../farm/farm-scene";
import { ARROW } from "../game/kit";
import type { Sight } from "./land-spirits";

export type Ground = { heightAt(x: number, z: number): number; steep(x: number, z: number): number; wood(x: number, z: number): number; trunk(x: number, z: number, r?: number): unknown; town(x: number, z: number): boolean; /** on a road, or kept clear for something */ kept(x: number, z: number): boolean };
/** what lies there: its name, the goods, and the coins */
export const FINDS: readonly { name: string; items: Record<string, number>; coins: number }[] = [
  { name: "a trader's lost chest", items: { Cloth: 1, Spices: 1 }, coins: 0 },
  { name: "a smith's hoard", items: { Iron: 3 }, coins: 15 },
  { name: "an archer's cache", items: { [ARROW]: 12, Antler: 2 }, coins: 20 },
  { name: "old silver", items: {}, coins: 55 },
  { name: "a traveller's pack", items: { Leather: 2, Rope: 1 }, coins: 5 },
  { name: "a fisher's cache", items: { "Salt fish": 3, Rope: 1 }, coins: 0 },
];
/** they are about between these hours */
export const FLY = [6.5, 20] as const;

const BLACK = hx("#1c1d26"), SHEEN = hx("#2e3450"), GREY = hx("#5f6470"), BILL = hx("#33343a");
/** a raven, flying toward +z, without its wings (about 1 m long) */
const BODY = (() => {
  const ring = (z: number, w: number, h: number, y = 0): V3[] => Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + 0.52; return [Math.sin(a) * w, y + Math.cos(a) * h, z]; });
  const m = loft([ring(-0.34, 0.02, 0.02), ring(-0.2, 0.09, 0.08), ring(0.06, 0.13, 0.13), ring(0.24, 0.1, 0.1, 0.02), ring(0.34, 0.085, 0.085, 0.045), ring(0.43, 0.05, 0.05, 0.04), ring(0.46, 0.01, 0.01, 0.03)], (j, i) => (j > 3 && (i === 0 || i === 5) ? GREY : i % 2 ? BLACK : SHEEN)); // (grey about the head: they are old)
  m.add(tube([[0, 0.035, 0.42], [0, 0.025, 0.54], [0, -0.005, 0.6]], [0.032, 0.024, 0.003], BILL, 5));
  return m;
})();
function tail(m: Low) { for (const x of [-0.12, -0.04, 0.04, 0.12]) { const a: V3 = [x * 0.3, 0, -0.28], b: V3 = [x * 1.3 - 0.045, 0, -0.62 + Math.abs(x)], c: V3 = [x * 1.3 + 0.045, 0, -0.62 + Math.abs(x)]; m.tri(a, b, c, BLACK); m.tri(a, c, b, BLACK); } return m; }
tail(BODY);
const solid = Array.from(BODY.mesh());

/** one raven at `at`, its nose `yaw`, leaning into the turn; `beat`: where its wings are (radians up at the arm, and the hand after it) */
function raven(out: number[], at: V3, yaw: number, roll: number, arm: number, hand: number, k: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
  const set = (x: number, y: number, z: number, col: RGB) => { const X = (x * cr - y * sr) * k, Y = (x * sr + y * cr) * k, Z = z * k; out.push(at[0] + X * c + Z * s, at[1] + Y, at[2] - X * s + Z * c, col[0], col[1], col[2], 41); };
  for (let i = 0; i < solid.length; i += 7) set(solid[i]!, solid[i + 1]!, solid[i + 2]!, [solid[i + 3]!, solid[i + 4]!, solid[i + 5]!]);
  for (const q of [-1, 1]) {
    const on = (r: number, z: number): V3 => { const a = Math.min(r, 0.55), b = Math.max(0, r - 0.55), h = arm + hand; return [q * (0.07 + a * Math.cos(arm) + b * Math.cos(h)), 0.05 + a * Math.sin(arm) + b * Math.sin(h), z]; };
    const face = (a: V3, b: V3, d: V3, col: RGB) => { for (const p of [a, b, d, a, d, b]) set(p[0], p[1], p[2], col); };
    const rows = [[0, 0.17, -0.16], [0.3, 0.23, -0.2], [0.55, 0.24, -0.17], [0.85, 0.12, -0.16]] as const;
    for (let i = 0; i < 3; i++) { const [r0, f0, b0] = rows[i]!, [r1, f1, b1] = rows[i + 1]!, a = on(r0, f0), b = on(r1, f1), d = on(r1, b1), e = on(r0, b0); face(a, b, d, i ? SHEEN : BLACK); face(a, d, e, BLACK); }
    for (let i = 0; i < 5; i++) { const z = 0.12 - i * 0.07, u = i / 4; face(on(0.84, z), on(1.28 - u * u * 0.22, z - 0.1 - u * 0.1), on(0.84, z - 0.075), i % 2 ? SHEEN : BLACK); } // (fingers at the tip)
  }
}
const MOUND = (() => { // a low heap of turned earth, and the corner of a chest standing out of it
  const t = new Tris(), e = [hex("#6b5238"), hex("#7c6143"), hex("#5a4530")] as const, w = hex("#7d5a38"), iron = hex("#4c5058"), r = rng(77);
  t.ellipsoid(0, -0.06, 0, 0.95, 0.3, 0.8, 0.4, 9, () => e[Math.floor(r() * 3)]!);
  t.obox([0.1, 0.24, 0.02], [0.94, 0.2, 0.28], [-0.24, 0.97, 0.05], [-0.26, -0.11, 0.96], [0.42, 0.24, 0.28], w);
  for (const x of [-0.26, 0.26]) t.obox([0.1 + 0.94 * x, 0.24 + 0.2 * x, 0.02 + 0.28 * x], [0.94, 0.2, 0.28], [-0.24, 0.97, 0.05], [-0.26, -0.11, 0.96], [0.045, 0.255, 0.295], iron);
  return t.a;
})();

export class Ravens implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  /** the last day (from 1) what they had found was dug up */
  private dug = 0; private day = 0; private at: { x: number; y: number; z: number } | null = null;
  /** how far off they have flown (0: circling), and whether they are to be seen */
  private away = 1; private croakT = 4; private told = 0; private t = 0;
  private key = `${setting.save}island-ravens-1`;
  constructor(private land: Ground, private hubs: readonly (readonly [number, number])[]) { try { this.dug = Number(localStorage.getItem(this.key)) || 0; } catch { /* none yet */ } }
  readonly net: NetPart = { id: "ravens", tell: () => ({ dug: this.dug }), hear: (m) => { if (Number.isFinite(m.dug)) { this.dug = m.dug as number; this.save(); } } };
  save() { try { localStorage.setItem(this.key, String(this.dug)); } catch { /* private mode */ } }

  /** where it is on a day (from 1): open, dry ground that is easy to walk to; and what it is */
  spot(day: number) {
    const r = rng(day * 7919 + 13), L = this.land;
    for (let k = 0; k < 400; k++) {
      const [hx0, hz0] = this.hubs[Math.floor(r() * this.hubs.length)]!, a = r() * Math.PI * 2, d = 240 + r() * 520, x = Math.round(hx0 + Math.cos(a) * d) + 0.5, z = Math.round(hz0 + Math.sin(a) * d) + 0.5, y = L.heightAt(x, z);
      if (y < 1.5 || y > 60 || L.steep(x, z) > 0.32 || L.wood(x, z) > 0.45 || L.town(x, z) || L.kept(x, z)) continue;
      let ok = true; for (let i = 0; i < 6 && ok; i++) { const q = (i / 6) * Math.PI * 2, X = x + Math.cos(q) * 2.4, Z = z + Math.sin(q) * 2.4; ok = Math.abs(L.heightAt(X, Z) - y) < 1 && !L.trunk(X, Z, 1); }
      if (ok) return { x, y, z };
    }
    return null;
  }
  what(day: number) { return FINDS[Math.floor(rng(day * 104729 + 5)() * FINDS.length)]!; }
  private get left() { return !!this.at && this.dug !== this.day; }
  /** where they circle now, to anyone who looks out for them */
  sight(c: ExtraCtx): Sight | null { const h = c.clock().hour; return this.left && h > FLY[0] && h < FLY[1] ? { icon: "⟦raven⟧", name: "Two ravens, circling", sub: "over something worth finding", x: this.at!.x, z: this.at!.z } : null; }

  update(dt: number, t: number, c: ExtraCtx) {
    const k = c.clock(), day = Math.floor(k.day) + 1; this.t = t;
    if (day !== this.day) { this.day = day; this.at = this.spot(day); this.away = 1; }
    const a = this.at, p = c.host.player; if (!a) { this.none(); return; }
    const d = Math.hypot(p.x - a.x, p.z - a.z), about = this.left && k.hour > FLY[0] && k.hour < FLY[1];
    this.away = Math.max(0, Math.min(1, this.away + (about ? -dt : dt) / 9));
    if (d > 950) { this.none(); return; }
    if (d < 170 && this.away < 0.2 && (this.croakT -= dt) < 0) { this.croakT = 7 + Math.random() * 9; sfx("croak", { vol: Math.max(0.12, 0.7 - d / 260) }); }
    if (d < 260 && about && this.told !== day && !c.away?.()) { this.told = day; c.say("⟦raven⟧ Two ravens circle over there. They have found something", 3); }
    const out: number[] = [];
    if (this.left && d < 140) put(MOUND, a.x, a.y, a.z, this.day * 1.7, out);
    // (a little larger the farther you are, so two specks can still be made out)
    const size = 1.15 * (1 + Math.min(1.6, d / 330)), e = this.away * this.away;
    if (this.away < 1) for (const q of [0, 1]) {
      const R = 11 + q * 4 + e * 160, w = t * (0.42 - q * 0.05) + q * 3.3, y = a.y + 23 + q * 5 + 2 * Math.sin(t * 0.3 + q * 2) + e * 90;
      const beat = Math.sin(t * 0.55 + q * 2.1) > 0.35 || e > 0.02 ? 1 : 0, f = t * 7 + q; // (a few beats, then a long glide)
      raven(out, [a.x + Math.cos(w) * R, y, a.z + Math.sin(w) * R], -w, 0.32, 0.12 + beat * 0.5 * Math.sin(f), -0.1 + beat * 0.42 * Math.sin(f - 1), size);
    }
    this.mesh = new Float32Array(out); this.v++;
  }
  private none() { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } }
  acts(c: PlaceCtx): PlaceAct[] {
    const a = this.at, p = c.me; if (!a || !this.left || Math.hypot(p.x - a.x, p.z - a.z) > 2.4 || Math.abs(p.footY - a.y) > 2) return [];
    return [{ id: "raven-dig", icon: "⟦raven⟧", label: "Dig it up", go: () => {
      if (!this.left) return;
      const f = this.what(this.day); this.dug = this.day; this.save(); c.sound("dig"); c.buzz?.(40); c.feed(-3); this.croakT = 0.4;
      for (const [k, n] of Object.entries(f.items)) c.give(k, n);
      if (f.coins) c.paid(f.coins);
      c.say(`${f.name[0]!.toUpperCase()}${f.name.slice(1)}! ${[...Object.entries(f.items).map(([k, n]) => `+${n} ${c.icon(k)} ${k.toLowerCase()}`), ...(f.coins ? [`+${f.coins} 🪙`] : [])].join("  ")}. The ravens are off: look for them again tomorrow`, 4); c.save();
    } }];
  }
  chart(c: ExtraCtx) { const s = this.told === this.day || this.marked === this.day ? this.sight(c) : null; return s ? [{ x: s.x, z: s.z, name: "The ravens", color: "#2e3450" }] : []; }
  /** seen from the Ash: on the map from now on */
  marked = 0;
  seen() { this.marked = this.day; }
}
