/**
 * Lamps you can put out and light again: every lamp and lantern the scene has (farm/fittings.ts LightSpec), in the
 * streets and the houses. One that is out gives no light and its glass is dark. The watchman goes round at dusk, so all
 * of them burn again each evening.
 */
import { Tris, hex } from "../farm/farm-scene";
import { put } from "./models";
import { setting } from "./setting";
import { along, hidden } from "./shown";
import type { Light } from "../farm/fittings";
import type { PlaceAct, PlaceCtx } from "./places";
import type { Extra, ExtraCtx } from "./layout";
import type { NetPart } from "../farm/scene";

const KEY = "island-lamps-1", DUSK = 17, DAWN = 7, REACH = 1.7;
const nameOf = (l: Light) => l.p.map((v) => v.toFixed(1)).join();
export class Lamps implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private out = new Set<string>(); private round = 0; private wait = 0; private drawn = "";
  /** how bright each burns when it is lit */
  private full = new WeakMap<Light, number>();
  constructor() { try { const s = JSON.parse(localStorage.getItem(setting.save + KEY) ?? "null"); if (s) { this.out = new Set(s.out); this.round = s.round; } } catch { /* all lit */ } }
  readonly net: NetPart = { id: "lamps", tell: () => ({ out: [...this.out].sort() }), hear: (m) => { this.out = new Set((Array.isArray(m.out) ? m.out : []).map(String)); this.wait = 0; this.save(); } };
  save() { try { localStorage.setItem(setting.save + KEY, JSON.stringify({ out: [...this.out], round: this.round })); } catch { /* private mode */ } }
  update(dt: number, _t: number, c: ExtraCtx) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.3;
    const { day, hour } = c.clock(), round = Math.floor((Math.floor(day) * 24 + hour - DUSK) / 24);
    if (round !== this.round) { this.round = round; if (this.out.size) this.out.clear(); this.save(); }
    if (!this.out.size && !this.drawn) return;
    // (the world lets lamps go and brings them back as you travel: each is set afresh)
    const dark = c.host.world.lights.filter((l) => { const o = this.out.has(nameOf(l)); if (!this.full.has(l)) this.full.set(l, l.k); l.k = o ? 0 : this.full.get(l)!; return o; }), key = dark.map(nameOf).join(";");
    if (key === this.drawn) return;
    this.drawn = key;
    const a: number[] = [], glass = hex("#3a3c40");
    for (const l of dark) { const t = new Tris(), g = (l.glass ?? 0.1) + 0.004; t.box(-g, -0.15 - g * 0.1, -g, g, 0.168, g, glass); put(t.a, l.p[0]!, l.p[1]!, l.p[2]!, l.yaw ?? 0, a); }
    this.mesh = new Float32Array(a); this.v++;
  }
  private act(c: PlaceCtx, l: Light): PlaceAct {
    const id = nameOf(l), out = this.out.has(id), h = c.clock().hour, day = l.night && h >= DAWN && h < DUSK;
    return { id: `lamp:${id}`, icon: "🏮", label: out ? "Light the lamp" : "Put out the lamp", last: true, go: () => {
      if (day) { c.say("🏮 The watchman lights it at dusk", 1.6); return; }
      if (out) this.out.delete(id); else this.out.add(id);
      this.wait = 0; this.save(); c.sound(out ? "click" : "rustle");
    } };
  }
  private near(c: PlaceCtx, reach: number) { const p = c.me; return c.host.world.lights.filter((l) => { if (l.fixed) return false; const up = l.p[1]! - p.footY; return up > 0.8 && up < 3.2 && Math.hypot(l.p[0]! - p.x, l.p[2]! - p.z) < reach; }); }
  acts(c: PlaceCtx) {
    const p = c.me, h = c.clock().hour, l = this.near(c, REACH).filter((o) => !(o.night && h >= DAWN && h < DUSK)).sort((a, b) => Math.hypot(a.p[0]! - p.x, a.p[2]! - p.z) - Math.hypot(b.p[0]! - p.x, b.p[2]! - p.z)).find((o) => !hidden(c, o.p[0]!, o.p[1]!, o.p[2]!));
    return l ? [this.act(c, l)] : [];
  }
  tapAt(c: PlaceCtx, eye: readonly number[], dir: readonly number[]) {
    const l = this.near(c, 3.4).find((o) => along(eye, dir, o.p[0]!, o.p[1]!, o.p[2]!, 0.24) !== null && !hidden(c, o.p[0]!, o.p[1]!, o.p[2]!));
    return l ? this.act(c, l) : null;
  }
}
