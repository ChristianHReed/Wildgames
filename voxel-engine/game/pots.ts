/**
 * Crab pots: the fisher's other tool. With the pots in hand, tap the water (from a quay, a beach, the shallows or a
 * boat, within 9 m) and a pot goes over on its line, marked by a cork float with a little flag. Leave it to soak:
 * after a few minutes the flag stands up (something is in it). Come back and haul it up (Haul pot, or tap the float)
 * for crabs, and in deeper water now and then a lobster or an octopus. You have three pots; each island keeps its own
 * where you set them (localStorage "cozy-island-pots-1:<isle>").
 */
import { setting } from "./setting";
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { put } from "./models";
import { seaDepth, type Water } from "./catches";

const SAVE = `${setting.save}island-pots-1`;
/** how long a pot soaks before there is anything in it (game seconds) */
export const SOAK = 150;
export type Pot = { x: number; z: number; set: number; deep: number };
const C = { cork: hex("#c9a46a"), red: hex("#d63a26"), white: hex("#f3efe6"), rope: hex("#d8c79a"), stick: hex("#6b4a30") };

export class Pots {
  list: Pot[] = [];
  mesh = new Float32Array(0); v = 0;
  private key = SAVE;
  private shown = "";
  constructor(private scene: Scene, private water?: (x: number, z: number) => Water) {}
  ready(p: Pot, now: number) { return now - p.set >= SOAK; }
  /** a pot can go here: water deep enough to sink it */
  canSet(x: number, z: number) {
    const d = seaDepth(this.scene, x, z);
    return d >= 0.6 ? d : null;
  }
  set(x: number, z: number, now: number) {
    const deep = this.canSet(x, z); if (deep === null) return false;
    this.list.push({ x, z, set: now, deep }); this.shown = ""; this.save();
    return true;
  }
  /** the float within reach of (x, z) */
  near(x: number, z: number, reach = 3) {
    let best: Pot | null = null, bd = reach;
    for (const p of this.list) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  /** the float a tap points at, within 12 m */
  under(eye: number[], d: number[]) {
    const wy = this.scene.waterY ?? 0;
    if (d[1]! >= -1e-3) return null;
    const t = (wy + 0.1 - eye[1]!) / d[1]!; if (t < 0 || t > 12) return null;
    return this.near(eye[0]! + d[0]! * t, eye[2]! + d[2]! * t, 0.9);
  }
  /** haul it up: what was in it (empty if it was hauled too soon) */
  haul(p: Pot, now: number, r = Math.random): Record<string, number> {
    this.list = this.list.filter((o) => o !== p); this.shown = ""; this.save();
    if (!this.ready(p, now)) return {};
    const got: Record<string, number> = { Crab: 1 + Math.floor(r() * (p.deep > 2 ? 3 : 2)) };
    if (this.water?.(p.x, p.z) === "fresh") { if (p.deep > 1.5 && r() < 0.3) got.Fish = p.deep > 2.5 ? 3 : 2; } // (an eel got in after them)
    else if (p.deep > 2.5 && r() < 0.3) got.Lobster = 1;
    else if (p.deep > 1.5 && r() < 0.2) got.Octopus = 1;
    return got;
  }
  /** the floats bob on the swell; the flag stands up when a pot is ready */
  update(now: number) {
    const key = this.list.map((p) => (this.ready(p, now) ? 1 : 0)).join("") + Math.floor(now * 3);
    if (key === this.shown) return;
    this.shown = key;
    const out: number[] = [], wy = this.scene.waterY ?? 0;
    for (const p of this.list) {
      const t = new Tris(), up = this.ready(p, now), bob = Math.sin(now * 1.7 + p.x) * 0.03;
      t.cylinder("y", 0, 0.03, 0, 0.11, 0.12, 8, C.cork, C.red);
      t.box(-0.008, 0.09, -0.008, 0.008, up ? 0.52 : 0.2, 0.008, C.stick);
      if (up) { t.box(0.008, 0.38, -0.004, 0.17, 0.5, 0.004, C.red); t.box(0.008, 0.42, -0.005, 0.17, 0.46, 0.005, C.white); }
      else t.box(0.008, 0.12, -0.004, 0.09, 0.19, 0.004, C.white); // the flag lies furled
      t.box(-0.006, -0.6, -0.006, 0.006, -0.03, 0.006, C.rope);
      put(t.a, p.x, wy + bob, p.z, p.x * 1.3, out);
    }
    this.mesh = new Float32Array(out); this.v++;
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.list)); } catch { /* private mode */ } }
  load(isle: string) {
    this.key = `${SAVE}:${isle}`;
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (Array.isArray(s)) this.list = s.filter((p) => typeof p.x === "number"); } catch { /* none set */ }
  }
}
