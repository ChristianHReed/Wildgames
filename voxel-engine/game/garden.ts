/**
 * The kitchen garden: three raised beds (scene kinds), planted with staked tomatoes, onions and basil (drawn by the
 * game, because they change). Walk up and pick, or tap a plant. What you pick grows back after a while: tomatoes
 * ripen green → orange → red, onions sprout again, basil fills out.
 */
import { Tris } from "../farm/farm-scene";
import type { Kind } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { tomatoPlant, tomatoes, onion, basil, gardenBed, put } from "./models";
import type { Rect } from "./layout";

type Crop = "Tomato" | "Onion" | "Basil";
type Plant = { crop: Crop; x: number; y: number; z: number; seed: number; picked: number; regrow: number; shown: number };
/** what one picking gives */
const YIELD: Record<Crop, number> = { Tomato: 2, Onion: 1, Basil: 1 };
const REGROW: Record<Crop, number> = { Tomato: 70, Onion: 90, Basil: 50 };
const BED = { w: 1.3, d: 4.6, soil: 0.25 };

export class Garden {
  plants: Plant[] = [];
  private tomato = new Map<number, ReturnType<typeof tomatoPlant>>();
  mesh = new Float32Array(0); v = 0;
  private beds: { x: number; z: number; y: number }[] = [];
  /** beds bought later (game/property.ts): drawn by the game with the plants, not scene kinds */
  private drawn: { x: number; z: number; y: number }[] = [];
  constructor(private scene: Scene, r: Rect) { this.plot(r, this.beds); }
  /** three beds side by side across a plot (tomatoes, onions, basil), and their plants */
  private plot(r: Rect, beds: { x: number; z: number; y: number }[]) {
    const cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, base = this.plants.length;
    const crops: Crop[] = ["Tomato", "Onion", "Basil"];
    crops.forEach((crop, b) => {
      const x = r.x0 + (w * (b + 0.5)) / 3, y = this.scene.heightAt(x, cz);
      beds.push({ x, z: cz, y });
      const rows = crop === "Tomato" ? [0] : [-0.3, 0.3], n = crop === "Tomato" ? 5 : crop === "Onion" ? 7 : 5;
      for (const dx of rows) for (let k = 0; k < n; k++) {
        const z = cz - BED.d / 2 + 0.4 + ((BED.d - 0.8) * k) / (n - 1);
        this.plants.push({ crop, x: x + dx, y: y + BED.soil, z, seed: 500 + base + b * 50 + k * 7 + Math.round(dx * 10), picked: -1e9, regrow: REGROW[crop], shown: -1 });
      }
    });
  }
  /** a second plot, bought: its beds appear (drawn) and are ready to pick */
  addPlot(r: Rect) { this.plot(r, this.drawn); this.dirty = true; this.bedMesh = null; }
  private dirty = false;
  private bedMesh: number[] | null = null;
  /** the raised beds, as scene kinds */
  kinds(): Kind[] { return [{ name: "garden-bed", parts: gardenBed(BED.w, BED.d), at: this.beds.map((b) => ({ x: b.x, y: b.y, z: b.z, yaw: 0 })) }]; }

  /** 0..1: how far it has grown back (1: ready to pick) */
  grown(p: Plant, now: number) { return Math.min(1, (now - p.picked) / p.regrow); }

  /** rebuild the plants' mesh when any of them looks different (they grow in quarter steps) */
  update(now: number) {
    let changed = this.v === 0 || this.dirty; this.dirty = false;
    for (const p of this.plants) { const s = Math.floor(this.grown(p, now) * 4); if (s !== p.shown) { p.shown = s; changed = true; } }
    if (!changed) return;
    const out: number[] = [];
    if (this.drawn.length) {
      if (!this.bedMesh) { const m: number[] = []; for (const b of this.drawn) for (const pt of gardenBed(BED.w, BED.d)) put(pt.tris, b.x, b.y, b.z, 0, m); this.bedMesh = m; }
      for (let i = 0; i < this.bedMesh.length; i++) out.push(this.bedMesh[i]!);
    }
    for (const p of this.plants) {
      const t = new Tris(), g = this.grown(p, now);
      if (p.crop === "Tomato") {
        let tp = this.tomato.get(p.seed); if (!tp) { tp = tomatoPlant(p.seed); this.tomato.set(p.seed, tp); }
        for (let i = 0; i < tp.tris.length; i++) t.a.push(tp.tris[i]!);
        if (g > 0.15) for (const f of tp.fruit) tomatoes(f, (g - 0.15) / 0.85, t);
      } else if (p.crop === "Onion") onion(p.seed, g, t);
      else basil(p.seed, g, t);
      put(t.a, p.x, p.y, p.z, p.seed * 0.7, out);
    }
    this.mesh = new Float32Array(out); this.v++;
  }

  /** the nearest plant ready to pick within reach of (x, z) */
  ripeNear(x: number, z: number, now: number, reach = 1.4) {
    let best: Plant | null = null, bd = reach;
    for (const p of this.plants) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd && this.grown(p, now) >= 1) { bd = d; best = p; } }
    return best;
  }
  /** the ripe plant a tap points at (a ray from the eye), within 4 m */
  under(eye: number[], d: number[], now: number) {
    let best: Plant | null = null, bt = 4;
    for (const p of this.plants) {
      if (this.grown(p, now) < 1) continue;
      const cy = p.y + (p.crop === "Tomato" ? 0.55 : 0.12), rad = p.crop === "Tomato" ? 0.35 : 0.22;
      const ox = p.x - eye[0]!, oy = cy - eye[1]!, oz = p.z - eye[2]!, t = ox * d[0]! + oy * d[1]! + oz * d[2]!;
      if (t < 0 || t > bt) continue;
      const miss = Math.hypot(ox - d[0]! * t, oy - d[1]! * t, oz - d[2]! * t);
      if (miss < rad) { bt = t; best = p; }
    }
    return best;
  }
  pick(p: Plant, now: number): [Crop, number] {
    p.picked = now;
    return [p.crop, YIELD[p.crop]];
  }
}
