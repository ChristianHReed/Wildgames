/**
 * The kitchen garden, and every patch you dig: plant, water, wait, harvest.
 *
 * Planting spots are the rows of the raised beds (three beds a plot: scene kinds; a bought second plot is drawn by
 * the game) and the patches you turn over with the hoe anywhere on open ground. A spot is empty soil, or it has a
 * plant in it, from a seed you plant with the trowel: tomatoes, onions, wheat and the rest of crops.ts.
 *
 *  - A plant grows only while it lives (game time: `now` is the game's clock, kept in the save, so growth goes on
 *    across reloads and while you are on another island). Watered soil (dark, for a few minutes after the can) grows
 *    it 3× as fast as dry soil; a plant with compost (sown with it, or fed later) grows twice as fast again.
 *  - Ripe: tomatoes go green → orange → red, basil fills out, onions swell, wheat turns gold. Pick by hand (one
 *    plant) or reap with the sickle or the scythe (everything ripe in reach).
 *  - Every crop has its seasons: it grows well in them and slowly outside them. Picked in season, a plant kept watered may
 *    come up fine and sell for twice as much (crops.ts `fineChance`).
 *  - Tomatoes, basil and strawberries keep cropping: picked, they grow back from half way. The rest are pulled up: the
 *    spot is empty again. A harvest now and then gives a seed back, so a garden can keep itself going.
 *
 * Each island keeps its own garden (localStorage "cozy-island-garden-1:<isle>").
 */
import { BLESS, blest } from "./blessing";
import { cropOf, fineChance, fineOf, paceOf } from "./crops";
import { carrot, strawberries, watermelon, pumpkin, cabbage } from "./crop-models";
import { sky } from "../farm/sky";
import { setting } from "./setting";
import { Tris, hex } from "../farm/farm-scene";
import type { Kind } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { tomatoPlant, tomatoes, onion, basil, gardenBed, put, K } from "./models";
import type { Rect } from "./layout";
import { seedFor, type Crop } from "./kit";

const SAVE = `${setting.save}island-garden-1`;
export type { Crop };
export type Plant = {
  crop: Crop | null; x: number; y: number; z: number; seed: number;
  /** 0..1 grown (1: ripe) */
  g: number;
  /** watered until this time (game clock) */
  wet: number;
  /** how much of its growing since it was sown (or last picked) was in wet soil, 0..1 grown: a well-kept plant comes up fine (crops.ts) */
  care?: number;
  /** has been picked before, and grew back */
  regrown?: boolean;
  /** has had compost (sown with it, or fed): grows twice as fast */
  fed: boolean;
  /** a patch dug with the hoe (not a bed's row) */
  dug?: boolean;
  /** which plot's bed it is in (0 the first; game/garden.ts addPlot) */
  plot?: number;
  /** where it is in its plot (from the plot's middle) */
  l?: readonly [number, number];
  shown: string;
};
/** how each crop is drawn (tomatoes keep their own staked plants) */
const MODEL: Partial<Record<Crop, (seed: number, g: number, t: Tris) => void>> = { Onion: onion, Basil: basil, Wheat: wheat, Carrot: carrot, Strawberries: strawberries, Watermelon: watermelon, Pumpkin: pumpkin, Cabbage: cabbage };
/** dry soil grows plants at this share of the watered speed */
const DRY = 1 / 3;
/** a watering lasts this long (s) */
export const WET_SECS = 240;
/** the chance a harvest also gives a seed back */
const SEED_BACK = 0.35;
const BED = { w: 1.3, d: 4.6, soil: 0.25 };
/** a dug patch: its size and how close two may be */
export const PATCH = 0.6;
const MAX_DUG = 48;
const C = { wet: hex("#33241a"), dry: hex("#6b4c30"), dryB: hex("#5b4029"), stalk: hex("#7aa04a"), ear: hex("#d9b54a"), earG: hex("#9dbb5a"), sprout: hex("#6fae44"), water: hex("#4a7f93") };

/** a raised bed: where it stands, its plot and where it is in it */
type Bed = { x: number; z: number; y: number; yaw: number; order: number; l: readonly [number, number] };
/** put away: out of everyone's sight and reach */
const AWAY = 1e6;

export class Garden {
  plants: Plant[] = [];
  private tomato = new Map<number, ReturnType<typeof tomatoPlant>>();
  mesh = new Float32Array(0); v = 0;
  private beds: Bed[] = [];
  /** beds bought later (game/property.ts): drawn by the game with the plants, not scene kinds */
  private drawn: Bed[] = [];
  /** the rain butt by the garden: where the watering can is filled */
  readonly butt: { x: number; y: number; z: number };
  /** the first plot's middle, where the island has it (its beds are scene kinds: the scene says where they are now) */
  private home: readonly [number, number] = [0, 0];
  private buttL: readonly [number, number] = [0, 0];
  private key = SAVE;
  private savedAt = 0;
  constructor(private scene: Scene, r: Rect, private readonly wild = false) {
    if (wild) { this.butt = { x: 1e6, y: 0, z: 1e6 }; return; } // (nobody farms here: only what you dig yourself)
    this.home = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
    this.plot(r, this.beds, true);
    const bx = r.x0 + 0.32, bz = r.z0 + 0.32; // (in the corner, clear of the beds)
    this.buttL = [bx - (r.x0 + r.x1) / 2, bz - (r.z0 + r.z1) / 2];
    this.butt = { x: bx, y: scene.heightAt(bx, bz), z: bz };
  }
  /** three beds side by side across a plot (tomatoes, onions, basil, or the crops given), and their rows of planting spots */
  private plot(r: Rect, beds: Bed[], ripe: boolean, crops: Crop[] = ["Tomato", "Onion", "Basil"], order = 0) {
    const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, base = this.plants.length, add: Plant[] = [];
    crops.forEach((crop, b) => {
      const x = r.x0 + (w * (b + 0.5)) / 3, y = this.scene.heightAt(x, cz);
      beds.push({ x, z: cz, y, yaw: 0, order, l: [x - cx, 0] });
      const rows = crop === "Tomato" ? [0] : [-0.3, 0.3], n = crop === "Tomato" ? 5 : crop === "Onion" || crop === "Wheat" ? 7 : 5;
      for (const dx of rows) for (let k = 0; k < n; k++) {
        const z = cz - BED.d / 2 + 0.4 + ((BED.d - 0.8) * k) / (n - 1);
        add.push({ crop, x: x + dx, y: y + BED.soil, z, seed: 500 + base + b * 50 + k * 7 + Math.round(dx * 10), g: ripe ? 1 : 0.6, wet: 0, fed: false, shown: "", plot: order, l: [x + dx - cx, z - cz] });
      }
    });
    // (a plot's spots go before the dug patches and after the plots that come before it, so the save lines up however
    // late a plot is bought)
    let at = this.plants.findIndex((p) => p.dug || (p.plot ?? 0) > order);
    if (at < 0) at = this.plants.length;
    this.plants.splice(at, 0, ...add);
  }
  /** a plot bought later (the second plot, the plots the estate adds as your home grows: game/estate.ts): its beds
   * appear (drawn), planted and nearly ready. `order` is its place in the island's list of plots (1 the second plot) */
  addPlot(r: Rect, order = 1, crops?: Crop[]) {
    if (this.added.has(order)) return;
    this.added.add(order); this.plot(r, this.drawn, false, crops, order); this.dirty = true; this.bedMesh = null;
  }
  /** a plot stands here now ([x, z, yaw] of its middle), or it is put away (null): its plants go with it, and grow on meanwhile */
  move(order: number, at: readonly [number, number, number] | null) {
    const c = at ? Math.cos(at[2]) : 1, s = at ? Math.sin(at[2]) : 0, y = at ? this.scene.heightAt(at[0], at[1]) : 0;
    const to = (o: { x: number; z: number }, l: readonly [number, number]) => { o.x = at ? at[0] + l[0] * c + l[1] * s : AWAY; o.z = at ? at[1] - l[0] * s + l[1] * c : AWAY; };
    for (const p of this.plants) if (p.plot === order && !p.dug && p.l) { to(p, p.l); p.y = y + BED.soil; }
    for (const b of [...this.beds, ...this.drawn]) if (b.order === order) { to(b, b.l); b.y = y; b.yaw = at?.[2] ?? 0; }
    if (order === 0) { to(this.butt, this.buttL); this.butt.y = y; }
    this.dirty = true; this.bedMesh = null;
  }
  /** where a plot's beds are in it (for build mode's ghost) */
  bedsOf(order: number) { return [...this.beds, ...this.drawn].filter((b) => b.order === order).map((b) => b.l); }
  private added = new Set<number>();
  private dirty = false;
  private bedMesh: number[] | null = null;
  /** the raised beds and the rain butt, as scene kinds */
  kinds(): Kind[] {
    if (this.wild) return [];
    const t = new Tris(2, true); // a tall oak butt with iron hoops, full to the brim
    for (let k = 0; k < 6; k++) t.cylinder("y", 0, 0.07 + k * 0.14, 0, 0.27 + 0.03 * Math.sin((Math.PI * (k + 0.5)) / 6), 0.14, 12, k % 2 ? K.plank : K.plankB, C.water);
    for (const y of [0.12, 0.72]) t.cylinder("y", 0, y, 0, 0.305, 0.035, 12, K.iron);
    return [
      { name: "garden-bed", parts: gardenBed(BED.w, BED.d), at: this.beds.map((b) => ({ x: this.home[0] + b.l[0], y: this.scene.heightAt(this.home[0] + b.l[0], this.home[1]), z: this.home[1] + b.l[1], yaw: 0 })) },
      { name: "rain-butt", parts: [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }], at: [{ x: this.home[0] + this.buttL[0], y: this.scene.heightAt(this.home[0] + this.buttL[0], this.home[1] + this.buttL[1]), z: this.home[1] + this.buttL[1], yaw: 0 }] },
    ];
  }

  // ── growing ──
  /** grow everything by dt seconds of game time, `now` being the clock at the end of it */
  private grow(dt: number, now: number) {
    for (const p of this.plants) {
      if (!p.crop || p.g >= 1 || dt <= 0) continue;
      const wetFor = Math.max(0, Math.min(dt, p.wet - (now - dt)));
      const k = ((p.fed ? 2 : 1) * (blest("growth") ? BLESS.growth.k : 1) * paceOf(p.crop, sky.season)) / cropOf(p.crop).secs; // (quick in its season, slow out of it: crops.ts)
      const wet = Math.min(1 - p.g, k * wetFor);
      p.g = Math.min(1, p.g + k * (wetFor + (dt - wetFor) * DRY)); p.care = (p.care ?? 0) + wet;
    }
  }
  private last = -1;
  /** grow, and rebuild the mesh when any plant looks different (they show in eighth steps) */
  update(now: number) {
    if (this.last < 0) this.last = now;
    if (now - this.last >= 0.5) { this.grow(now - this.last, now); this.last = now; }
    let changed = this.v === 0 || this.dirty; this.dirty = false;
    for (const p of this.plants) {
      const s = `${p.crop ?? "-"}${Math.floor(p.g * 8)}${p.wet > now ? "w" : ""}`;
      if (s !== p.shown) { p.shown = s; changed = true; }
    }
    if (changed) this.build(now);
  }
  private build(now: number) {
    const out: number[] = [];
    if (this.drawn.length) {
      if (!this.bedMesh) { const m: number[] = []; for (const b of this.drawn) if (b.x < AWAY) for (const pt of gardenBed(BED.w, BED.d)) put(pt.tris, b.x, b.y, b.z, b.yaw, m); this.bedMesh = m; }
      for (let i = 0; i < this.bedMesh.length; i++) out.push(this.bedMesh[i]!);
    }
    for (const p of this.plants) {
      if (p.x >= AWAY) continue;
      const t = new Tris(), g = p.g, wet = p.wet > now;
      if (p.dug) { // the turned soil: a low mound, dark when watered, with furrows
        const h = PATCH / 2;
        t.box(-h, -0.05, -h, h, 0.02, h, wet ? C.wet : C.dryB, wet ? C.wet : C.dry);
        for (const dz of [-0.15, 0.05]) t.box(-h + 0.04, 0.02, dz, h - 0.04, 0.035, dz + 0.1, wet ? C.wet : C.dryB);
      } else if (wet) t.box(-0.22, -0.005, -0.22, 0.22, 0.008, 0.22, C.wet); // a dark wet patch in the bed's soil
      if (p.crop === "Tomato") {
        let tp = this.tomato.get(p.seed); if (!tp) { tp = tomatoPlant(p.seed); this.tomato.set(p.seed, tp); }
        const s = Math.min(1, 0.25 + g * 1.1); // a seedling grows up into the staked plant
        for (let i = 0; i < tp.tris.length; i += 6) t.a.push(tp.tris[i]! * s, tp.tris[i + 1]! * s, tp.tris[i + 2]! * s, tp.tris[i + 3]!, tp.tris[i + 4]!, tp.tris[i + 5]!);
        const ripe = (g - 0.55) / 0.45;
        if (ripe > 0) for (const f of tp.fruit) tomatoes(f, Math.min(1, ripe), t);
      } else if (p.crop) MODEL[p.crop]?.(p.seed, g, t);
      put(t.a, p.x, p.y, p.z, p.dug ? 0 : p.seed * 0.7, out);
    }
    this.mesh = new Float32Array(out); this.v++;
  }

  // ── finding spots ──
  /** the nearest plant ready to pick within reach of (x, z) */
  ripeNear(x: number, z: number, _now?: number, reach = 1.4) {
    let best: Plant | null = null, bd = reach;
    for (const p of this.plants) { const d = Math.hypot(p.x - x, p.z - z); if (p.crop && p.g >= 1 && d < bd) { bd = d; best = p; } }
    return best;
  }
  /** every ripe plant within r of (x, z) */
  ripeAround(x: number, z: number, r: number) { return this.plants.filter((p) => p.crop && p.g >= 1 && Math.hypot(p.x - x, p.z - z) < r); }
  /** the nearest empty spot within reach of (x, z) */
  emptyNear(x: number, z: number, reach = 1.3) {
    let best: Plant | null = null, bd = reach;
    for (const p of this.plants) { const d = Math.hypot(p.x - x, p.z - z); if (!p.crop && d < bd) { bd = d; best = p; } }
    return best;
  }
  /** the nearest growing (not ripe) plant within reach whose soil is dry */
  dryNear(x: number, z: number, now: number, reach = 1.6) {
    let best: Plant | null = null, bd = reach;
    for (const p of this.plants) { const d = Math.hypot(p.x - x, p.z - z); if (p.crop && p.g < 1 && p.wet <= now && d < bd) { bd = d; best = p; } }
    return best;
  }
  /** the spot a tap points at (where the ray comes down to its soil), within 5 m; `want` filters */
  spotUnder(eye: number[], d: number[], want: (p: Plant) => boolean = () => true) {
    let best: Plant | null = null, bt = 5;
    for (const p of this.plants) {
      if (!want(p)) continue;
      const tall = p.crop === "Tomato" && p.g > 0.3 ? 0.55 : p.crop ? 0.15 : 0;
      for (const y of tall ? [p.y + tall, p.y + 0.05] : [p.y + 0.02]) {
        if (Math.abs(d[1]!) < 1e-4) continue;
        const t = (y - eye[1]!) / d[1]!; if (t < 0 || t > bt) continue;
        const hx = eye[0]! + d[0]! * t - p.x, hz = eye[2]! + d[2]! * t - p.z;
        if (Math.hypot(hx, hz) < (tall > 0.3 ? 0.38 : 0.3)) { bt = t; best = p; break; }
      }
    }
    return best;
  }
  /** the ripe plant a tap points at */
  under(eye: number[], d: number[], _now?: number) { return this.spotUnder(eye, d, (p) => !!p.crop && p.g >= 1); }

  // ── what you do ──
  /** harvest a ripe plant: what it gives (`item`: the crop, or a fine one), and a seed now and then; `seeds` and `fine` are what your rank adds */
  pick(p: Plant, _now?: number, r = Math.random, seeds = 1, fine = 0): { crop: Crop; item: string; n: number; seed: string | null } {
    const crop = p.crop!, c = cropOf(crop), again = c.again;
    const item = r() < fineChance(crop, sky.season, this.kept(p), p.fed, fine) ? fineOf(crop) : crop;
    p.care = 0;
    p.regrown = again !== undefined;
    if (again !== undefined) p.g = again; else { p.crop = null; p.g = 0; p.fed = false; }
    this.dirty = true;
    return { crop, item, n: c.gives, seed: r() < SEED_BACK * seeds || again === undefined && r() < 0.6 ? seedFor(crop) : null };
  }
  /** the share of its growing done in wet soil (from the sowing, or from where the last picking left it) */
  kept(p: Plant) { const from = p.regrown ? cropOf(p.crop!).again ?? 0 : 0.02; return Math.min(1, (p.care ?? 0) / Math.max(0.05, p.g - from)); }
  plant(p: Plant, crop: Crop, fed: boolean) {
    if (p.crop) return false;
    p.crop = crop; p.g = 0.02; p.fed = fed; p.care = 0; p.regrown = false; this.dirty = true;
    return true;
  }
  /** compost for a plant that is still growing and has had none */
  feed(p: Plant) {
    if (!this.hungry(p)) return false;
    p.fed = true; this.dirty = true;
    return true;
  }
  private hungry(p: Plant) { return !!p.crop && p.g < 1 && !p.fed; }
  /** the nearest plant that compost would help, within reach of (x, z) */
  hungryNear(x: number, z: number, reach = 1.3) {
    let best: Plant | null = null, bd = reach;
    for (const p of this.plants) { const d = Math.hypot(p.x - x, p.z - z); if (this.hungry(p) && d < bd) { bd = d; best = p; } }
    return best;
  }
  /** the spot at (x, z) */
  spotAt(x: number, z: number) { return this.plants.find((p) => Math.hypot(p.x - x, p.z - z) < 0.12) ?? null; }
  /** water every spot within r of (x, z); how many took it */
  water(x: number, z: number, now: number, r = 0.95) {
    let n = 0;
    for (const p of this.plants) if (Math.hypot(p.x - x, p.z - z) < r) { p.wet = now + WET_SECS; n++; }
    if (n) this.dirty = true;
    return n;
  }
  /** rain waters everything (the weather, when it rains) */
  rain(now: number) { for (const p of this.plants) p.wet = Math.max(p.wet, now + 30); }
  /**
   * Can a patch be dug at (x, z)? Open natural ground: not in the sea or on the shore, not steep, not on a quay or
   * a floor (the ground there is the scene's own height), not on top of another spot. Returns the patch's middle
   * (snapped to a 60 cm grid, so patches line up in rows) or why not.
   */
  canDig(x: number, z: number, hitY: number, solidAt: (x: number, y: number, z: number) => boolean): { x: number; z: number; y: number } | string {
    if (this.plants.filter((p) => p.dug).length >= MAX_DUG) return "That's as many patches as you can keep up with";
    const sx = Math.round(x / PATCH) * PATCH, sz = Math.round(z / PATCH) * PATCH, h = this.scene.heightAt(sx, sz);
    if (Math.abs(hitY - h) > 0.3) return "Dig in open ground, not on stone or boards";
    if (h < (this.scene.waterY ?? -1e9) + 0.25) return "Too wet here: dig further up from the water";
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(this.scene.heightAt(sx + dx! * 0.3, sz + dz! * 0.3) - h) > 0.22) return "Too steep to dig here";
    if (this.plants.some((p) => Math.abs(p.x - sx) < PATCH * 0.9 && Math.abs(p.z - sz) < PATCH * 0.9)) return "Something is growing there already";
    if (solidAt(sx, h + 0.35, sz)) return "Something is in the way";
    return { x: sx, z: sz, y: h };
  }
  dig(at: { x: number; z: number; y: number }) {
    this.plants.push({ crop: null, x: at.x, y: at.y + 0.02, z: at.z, seed: 900 + this.plants.length, g: 0, wet: 0, fed: false, dug: true, shown: "" });
    this.dirty = true;
  }

  // ── saving: every spot's state, by island ──
  save(now: number) {
    try { localStorage.setItem(this.key, JSON.stringify({ at: now, spots: this.plants.map((p) => [p.crop, +p.g.toFixed(3), Math.round(p.wet), p.fed ? 1 : 0, p.dug ? [+p.x.toFixed(2), +p.z.toFixed(2)] : 0, +(p.care ?? 0).toFixed(3), p.regrown ? 1 : 0]) })); } catch { /* private mode */ }
  }
  /** load this island's garden and grow it on to `now` (the time since it was saved: you were away, or elsewhere);
   * `tend`: someone sees to it meanwhile (helpers.ts), half a minute at a time */
  load(isle: string, now: number, tend?: (now: number, secs: number) => void) {
    this.key = `${SAVE}:${isle}`;
    try {
      const s = JSON.parse(localStorage.getItem(this.key) ?? "null");
      if (!s?.spots) { this.last = now; return; }
      const fixed = this.plants.filter((p) => !p.dug).length;
      s.spots.forEach((e: [Crop | null, number, number, number, 0 | [number, number], number?, number?], i: number) => {
        let p = this.plants[i];
        if (e[4]) { const [x, z] = e[4]; if (i < fixed) return; p = { crop: null, x, y: this.scene.heightAt(x, z) + 0.02, z, seed: 900 + i, g: 0, wet: 0, fed: false, dug: true, shown: "" }; this.plants.push(p); }
        if (!p || (p.dug && !e[4])) return;
        p.crop = e[0]; p.g = e[1]; p.wet = e[2]; p.fed = !!e[3]; p.care = e[5] ?? 0; p.regrown = !!e[6];
      });
      this.savedAt = typeof s.at === "number" ? s.at : now;
      if (tend) for (let t = Math.max(this.savedAt, now - 40000); t < now;) { const dt = Math.min(30, now - t); t += dt; this.grow(dt, t); tend(t, dt); }
      else this.grow(Math.max(0, now - this.savedAt), now);
    } catch { /* a fresh garden */ }
    this.last = now; this.dirty = true;
  }
}

/** a raised bed's model */
export const gardenBedTris = () => gardenBed(BED.w, BED.d).flatMap((p) => [...p.tris]);
/** a tuft of wheat: green stalks shooting up, ears that fill and turn gold when ripe */
function wheat(seed: number, g: number, t: Tris) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const n = 16, h = 0.12 + g * 0.72, ripe = g >= 1;
  for (let i = 0; i < n; i++) {
    const x = (rnd() - 0.5) * 0.42, z = (rnd() - 0.5) * 0.42, hh = h * (0.85 + rnd() * 0.25), lean = (rnd() - 0.5) * 0.06;
    t.box(x - 0.006, 0, z - 0.006, x + 0.006, hh, z + 0.006, g > 0.85 && ripe ? C.ear : C.stalk);
    if (g > 0.45) t.box(x + lean - 0.014, hh, z - 0.014, x + lean + 0.014, hh + 0.04 + g * 0.05, z + 0.014, ripe ? C.ear : g > 0.8 ? K.unripe : C.earG);
  }
  if (g < 0.2) for (let i = 0; i < 6; i++) t.box(-0.15 + i * 0.06, 0, -0.01, -0.14 + i * 0.06, 0.05 + g * 0.3, 0.01, C.sprout);
}
