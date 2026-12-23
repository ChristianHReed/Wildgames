/**
 * Light after dark: what glows on the islands once the sun is down, and the sea's rare glowing nights.
 *
 *  - Firelight: the stew pot's fire and the bread oven's mouth light the kitchen round them, flickering (a light the
 *    viewer adds to its lamps, fittings.ts Light), with a warm halo and sparks rising from the pot's fire.
 *  - Lanterns: every boat's running lights (boat.ts `nav`) get a soft halo at night, and the white ones light the
 *    boat a little; the garden lamps you set out in the yard light the ground round them.
 *  - Fireflies: on warm nights (spring to early autumn, not in rain) they drift low over the land round you,
 *    each blinking in its own slow rhythm.
 *  - Glowing seas: some warm nights the island's waters fill with bioluminescent shrimp and a bloom of moon jellies
 *    drifts in. Then wherever the water is stirred (a boat's bow and wake, an oar's stroke, a swimmer, wading) it
 *    flashes blue (the viewer's water pass draws it: Game.seaGlow), and the jellies pulse with their own light below
 *    the surface. Which nights is fixed by the day and the island, so everyone on one save sees the same sea.
 */
import { Tris, hex, noise } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { openLight, type Light } from "../farm/fittings";
import { sky, lightAt } from "../farm/sky";
import type { Boat } from "./boat";
import type { Kitchen } from "./kitchen";
import type { Yard } from "./yard";
import { glow } from "../farm/fittings";

type RGB = readonly [number, number, number];
const TAU = Math.PI * 2;
const FIRE: RGB = [1.45, 0.62, 0.22], LANTERN: RGB = [1.15, 0.95, 0.7], JELLY_LIGHT: RGB = [0.25, 0.75, 1.1];
/** the screen colours of the halos */
const HALO = { red: [1.0, 0.25, 0.18], green: [0.25, 1.0, 0.5], white: [1.0, 0.86, 0.6] } as const;
const SHRIMP: RGB = [0.12, 0.62, 1.05];
const FIREFLY = [0.85, 1.0, 0.22];

/** how far into the night it is: 0 by day .. 1 dark (from the game's clock, or the viewer's switch if it runs none) */
export const darkness = () => {
  const d = sky.cycle ? lightAt(sky.hour).day : night ? 0 : 1;
  return Math.min(1, Math.max(0, (0.8 - d) / 0.55));
};
let night = false;
/** (the viewer's day/night switch, for a scene without the game's clock) */
export const setNight = (n: boolean) => { night = n; };

/** a small seeded hash, 0..1 */
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// ───────────────────────── jellies ─────────────────────────

/** a moon jelly in its own frame (y up, the bell's top at 0): a domed bell, a frilled rim, four oral arms, thin
 * tentacles, all in its own light (glowing colours) */
function jellyModel(col: RGB, rim: RGB, k: number) {
  const t = new Tris();
  t.ellipsoid(0, -0.06 * k, 0, 0.2 * k, 0.11 * k, 0.2 * k, 0, 8, (lat) => (lat < 0.52 ? col : rim));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; t.tube([Math.cos(a) * 0.03 * k, -0.1 * k, Math.sin(a) * 0.03 * k], [Math.cos(a) * 0.07 * k, -0.42 * k, Math.sin(a) * 0.07 * k], 0.025 * k, 0.008 * k, 4, rim); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; t.tube([Math.cos(a) * 0.18 * k, -0.08 * k, Math.sin(a) * 0.18 * k], [Math.cos(a) * 0.2 * k, -0.6 * k, Math.sin(a) * 0.2 * k], 0.006 * k, 0.003 * k, 3, col); }
  return new Float32Array(t.a);
}
const JELLIES = [
  jellyModel(glow(hex("#7fe6ff")), glow(hex("#c9f6ff")), 1),
  jellyModel(glow(hex("#9a8cff")), glow(hex("#e2c8ff")), 0.85),
  jellyModel(glow(hex("#ff8fd8")), glow(hex("#ffd3f0")), 0.75),
];
const JELLY_HALO = [[0.3, 0.85, 1.0], [0.55, 0.45, 1.0], [1.0, 0.45, 0.85]] as const;

type Jelly = { x: number; y: number; z: number; ph: number; kind: number; hx: number; hz: number };
type Fly = { x: number; y: number; z: number; ph: number; w: number; seed: number };
type Stir = { x: number; z: number; s: number; r: number; age: number; life: number };

export class NightLife {
  /** the jellies (rebuilt every frame while they are near) */
  mesh = new Float32Array(0); v = 0;
  private flies: Fly[] = [];
  private jellies: Jelly[] = [];
  private stirs: Stir[] = [];
  private glowList: number[] = [];
  private lightList: Light[] = [];
  /** tonight's glowing sea: its middle and reach, or null (worked out once a night) */
  private bloom: { x: number; z: number; r: number } | null = null;
  private bloomKey = "";
  private emitT = 0; private toldKey = "";
  private seaPts = new Float32Array(24 * 4);
  constructor(private scene: Scene, private isle: string, private force: boolean, private lake = false) {}

  /**
   * Tonight, on this island: does the sea glow? Warm nights only (none in winter), about half of summer's and
   * autumn's, a third of spring's; `?glow=1` always.
   */
  private tonight(day: number) {
    const key = `${this.isle}:${day}`;
    if (this.lake) return null;
    if (key === this.bloomKey) return this.bloom;
    this.bloomKey = key; this.bloom = null; this.jellies = [];
    const s = sky.season, winter = Math.max(0, 1 - Math.abs(s - 3)), spring = Math.max(0, 1 - s) + Math.max(0, s - 3);
    const chance = this.force ? 1 : winter > 0.5 ? 0 : spring > 0.5 ? 0.33 : 0.5;
    const isleN = [...this.isle].reduce((a, c) => a + c.charCodeAt(0), 0);
    if (hash(day * 1.37, isleN) >= chance) return null;
    // somewhere off the shore where the water is deep enough, round the island from a seeded start
    const H = this.scene.half, wy = this.scene.waterY, a0 = hash(day, isleN + 7) * TAU;
    for (let i = 0; i < 24 && !this.bloom; i++) for (const R of [H * 0.75, H * 0.95, H * 0.55, H * 1.15]) {
      const a = a0 + i * 0.7, x = Math.cos(a) * R, z = Math.sin(a) * R;
      if (this.scene.heightAt(x, z) < wy - 1.4) { this.bloom = { x, z, r: Math.max(40, H * 0.7) }; break; }
    }
    if (!this.bloom) return null;
    const b = this.bloom;
    for (let i = 0; i < 36; i++) {
      for (let k = 0; k < 8; k++) {
        const a = hash(i, day + k) * TAU, d = Math.sqrt(hash(i + 50, day + k)) * b.r * 0.8, x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d;
        if (this.scene.heightAt(x, z) > wy - 1.1) continue;
        const h = hash(i, 3 + k) * TAU;
        this.jellies.push({ x, z, y: wy - 0.45 - hash(i, 9) * 1.4, ph: hash(i, 11) * TAU, kind: i % 3, hx: Math.cos(h), hz: Math.sin(h) });
        break;
      }
    }
    return this.bloom;
  }

  /** where the plankton glows in the water (strength there, 0..1): strong in tonight's bloom, fainter elsewhere */
  private plankton(x: number, z: number) {
    const b = this.bloom;
    if (!b) return 0;
    return 0.45 + 0.55 * Math.max(0, 1 - Math.hypot(x - b.x, z - b.z) / b.r);
  }
  /** the water was stirred here */
  private stir(x: number, z: number, s: number, r: number, life = 1.8) {
    const k = this.plankton(x, z) * s;
    if (k < 0.02 || this.scene.heightAt(x, z) > this.scene.waterY - 0.15) return;
    if (this.stirs.length >= 24) this.stirs.shift();
    this.stirs.push({ x, z, s: k, r, age: 0, life });
  }

  /**
   * A frame. `boats` the boats with whether each is drawn at its mooring; `me` the boat you are in (rowing: how
   * hard and where in the stroke) and whether you are in the water (swimming, wading). `say` tells you of a
   * glowing sea the first time you are out in it tonight.
   */
  update(dt: number, t: number, o: {
    eye: number[]; day: number; boats: { b: Boat; moored: boolean }[];
    me: { boat: Boat | null; rowing: number; rowPh: number; inWater: boolean; moving: boolean; x: number; z: number };
    kitchen: Kitchen; yard?: Yard | null; say(text: string): void;
  }) {
    const dark = darkness(), eye = o.eye, wy = this.scene.waterY;
    const G = this.glowList, L = this.lightList; G.length = 0; L.length = 0;

    // firelight: the pot's fire and the oven's mouth
    for (const s of o.kitchen.spots) {
      if (s.at !== "pot" && s.at !== "oven") continue;
      const busy = o.kitchen.busy(s), pot = s.at === "pot", c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      const lx = 0, lz = pot ? 0 : 0.82, ly = pot ? 0.32 : 0.98;
      const x = s.x + lx * c + lz * sn, z = s.z - lx * sn + lz * c, y = s.y + ly;
      if (Math.hypot(x - eye[0]!, z - eye[2]!) > 70) continue;
      const fl = 0.78 + 0.13 * Math.sin(t * 13.1 + s.x) + 0.09 * Math.sin(t * 7.3 + s.z * 2) * Math.sin(t * 3.1);
      const k = (pot ? 4.2 : 2.4) * (busy ? 1.2 : 0.8) * fl;
      L.push(openLight([x, y + 0.25, z], k, pot ? 8 : 5, FIRE));
      G.push(x, y + 0.1, z, pot ? 2.2 : 1.5, 1.0, 0.5, 0.18, (0.25 + 0.5 * dark) * fl);
      if (pot) for (let i = 0; i < 7; i++) { // sparks: up from the fire, drifting, fading
        const P = 1.6 + hash(i, 1) * 1.2, f = ((t + hash(i, 2) * P) % P) / P, a = hash(i, 3) * TAU + t * 0.3;
        G.push(x + Math.cos(a) * 0.12 * (1 + f * 2) + Math.sin(t * 2 + i) * 0.05 * f, y + f * 1.9, z + Math.sin(a) * 0.12 * (1 + f * 2), 0.07, 1.0, 0.55, 0.15, (1 - f) * (0.5 + 0.5 * dark));
      }
    }
    if (dark > 0) {
      // the boats' running lights: halos, and the white lanterns light the boat a little
      for (const { b, moored } of o.boats) {
        if (Math.abs(b.x - eye[0]!) > 160 || Math.abs(b.z - eye[2]!) > 160) continue;
        for (const l of b.lampsAt(moored)) {
          G.push(l.p[0]!, l.p[1]!, l.p[2]!, l.c === "white" ? 0.9 : 0.7, ...HALO[l.c], 0.75 * dark);
          if (l.c === "white" && !moored && Math.hypot(b.x - eye[0]!, b.z - eye[2]!) < 40) L.push({ ...openLight(l.p, 0.9, 3.5, LANTERN), night: true });
        }
      }
      // the garden lamps in the yard
      for (const th of o.yard?.things ?? []) {
        if (th.id !== "lamp" || Math.hypot(th.x - eye[0]!, th.z - eye[2]!) > 60) continue;
        L.push({ ...openLight([th.x, th.y + 2.28, th.z], 1.8, 6), night: true });
        G.push(th.x, th.y + 2.28, th.z, 1.3, 1.0, 0.72, 0.38, 0.5 * dark);
      }
    }
    this.fireflies(dt, t, eye, dark);

    // a glowing sea tonight?
    const bloom = dark > 0.3 ? this.tonight(o.day) : null;
    if (!bloom) { this.stirs.length = 0; if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    const dB = Math.hypot(o.me.x - bloom.x, o.me.z - bloom.z);
    const key = `${this.isle}:${o.day}`;
    if (dB < bloom.r && o.me.boat && this.toldKey !== key) { this.toldKey = key; o.say("The sea is glowing tonight! Moon jellies drift below, and tiny shrimp flash blue wherever the water is stirred"); }
    // the water stirred: boats under way (bow wave, wake), your oars, you in the water
    this.emitT -= dt;
    for (const s of this.stirs) s.age += dt;
    this.stirs = this.stirs.filter((s) => s.age < s.life);
    if (this.emitT <= 0) {
      this.emitT = 0.13;
      for (const { b, moored } of o.boats) {
        if (moored || !b.afloat || Math.abs(b.speed) < 0.3 || Math.hypot(b.x - eye[0]!, b.z - eye[2]!) > 70) continue;
        const [fx, fz] = b.fwd, k = Math.min(1, Math.abs(b.speed) / 2.5), w = b.LH * 0.4;
        this.stir(b.x - fx * b.LH * 1.05, b.z - fz * b.LH * 1.05, 0.7 + 0.5 * k, 0.7 + 0.5 * k * b.k, 2.2); // the wake
        const sg = hash(t, 1) < 0.5 ? -1 : 1;
        this.stir(b.x + fx * b.LH * 0.75 - fz * w * sg, b.z + fz * b.LH * 0.75 + fx * w * sg, 0.5 + 0.6 * k, 0.45 * b.k + 0.2, 1.3); // the bow wave
      }
      const me = o.me;
      if (me.boat && me.rowing > 0.15 && Math.sin(me.rowPh * TAU) > 0) { // the oars' blades in the water
        const b = me.boat, [fx, fz] = b.fwd, w = 0.8 * b.k + 0.9;
        for (const sg of [-1, 1]) this.stir(b.x - fx * 0.6 * b.k - fz * w * sg, b.z - fz * 0.6 * b.k + fx * w * sg, 0.9 * me.rowing + 0.3, 0.45, 1.6);
      }
      if (me.inWater && me.moving) this.stir(me.x, me.z, 0.9, 0.6, 1.7);
    }
    const P = this.seaPts;
    this.stirs.forEach((s, i) => {
      const f = s.age / s.life;
      P.set([s.x, s.z, s.s * (1 - f) * (1 - f) * Math.min(1, s.age * 8) * dark, s.r * (1 + f * 1.4)], i * 4);
    });
    // the jellies: drifting, pulsing, their glow seen through the water
    const out: number[] = [];
    let lit = 0;
    for (const j of this.jellies) {
      j.ph += dt * 0.9;
      const pulse = Math.max(0, Math.sin(j.ph * 1.6)), sp = 0.05 + 0.18 * pulse;
      j.x += j.hx * sp * dt; j.z += j.hz * sp * dt; j.y += (pulse - 0.35) * 0.04 * dt;
      j.y = Math.min(wy - 0.35, Math.max(wy - 2.2, j.y));
      if (Math.hypot(j.x - bloom.x, j.z - bloom.z) > bloom.r || this.scene.heightAt(j.x, j.z) > wy - 1.0) { j.hx = -j.hx; j.hz = -j.hz; } // (turns back at the bloom's edge and off the shallows)
      const d = Math.hypot(j.x - eye[0]!, j.z - eye[2]!);
      if (d > 90) continue;
      const m = JELLIES[j.kind]!, sxz = 1 + 0.18 * pulse, sy = 1 - 0.22 * pulse, c = Math.cos(j.ph * 0.2), s = Math.sin(j.ph * 0.2);
      for (let i = 0; i < m.length; i += 6) {
        const x = m[i]! * sxz, y = m[i + 1]! * (m[i + 1]! < -0.12 ? 1 + 0.1 * Math.sin(j.ph * 2 + m[i]! * 9) : sy), z = m[i + 2]! * sxz;
        out.push(j.x + x * c + z * s, j.y + y, j.z - x * s + z * c, m[i + 3]!, m[i + 4]!, m[i + 5]!, 41);
      }
      const hc = JELLY_HALO[j.kind]!;
      G.push(j.x, j.y - 0.1, j.z, 1.5 + 0.4 * pulse, hc[0], hc[1], hc[2], (0.35 + 0.35 * pulse) * dark);
      if (d < 14 && lit < 2) { lit++; L.push(openLight([j.x, j.y + 0.3, j.z], 0.7 + 0.5 * pulse, 4, JELLY_LIGHT)); }
    }
    this.mesh = new Float32Array(out); this.v++;
  }

  /** fireflies: warm nights over the land round you, blinking */
  private fireflies(dt: number, t: number, eye: number[], dark: number) {
    const s = sky.season, warm = s < 1 ? 0.5 + 0.5 * s : s < 2 ? 1 : s < 2.6 ? 1 - (s - 2) / 0.6 * 0.7 : s < 3.6 ? 0 : 0.5 * (s - 3.6) / 0.4;
    const want = Math.round(70 * Math.min(1, dark * 1.3) * warm * (1 - sky.rain) * (1 - 0.6 * Math.min(1, Math.max(0, sky.wind - 1))));
    const wy = this.scene.waterY, R = 24;
    while (this.flies.length > want) this.flies.pop();
    for (let tries = 0; this.flies.length < want && tries < 12; tries++) {
      const a = Math.random() * TAU, d = 3 + Math.sqrt(Math.random()) * (R - 3), x = eye[0]! + Math.cos(a) * d, z = eye[2]! + Math.sin(a) * d;
      const g = this.scene.heightAt(x, z);
      if (g < wy + 0.4 || noise(x * 0.09, z * 0.09, 977) < 0.38) continue; // (over land, in drifts: meadows, not everywhere)
      this.flies.push({ x, z, y: g + 0.35 + Math.random() * 1.4, ph: Math.random() * 10, w: 0.4 + Math.random() * 0.5, seed: Math.random() * 100 });
    }
    for (let i = this.flies.length - 1; i >= 0; i--) {
      const f = this.flies[i]!;
      f.x += Math.sin(t * 0.37 + f.seed) * 0.35 * dt; f.z += Math.cos(t * 0.29 + f.seed * 1.3) * 0.35 * dt;
      const g = this.scene.heightAt(f.x, f.z);
      f.y += (g + 0.5 + 0.7 * (0.5 + 0.5 * Math.sin(t * 0.21 + f.seed)) - f.y) * Math.min(1, dt * 0.6);
      if (Math.hypot(f.x - eye[0]!, f.z - eye[2]!) > R + 4 || g < wy + 0.2) { this.flies.splice(i, 1); continue; }
      // a slow pulse every couple of seconds, each its own rhythm, with a faint glow between
      const p = ((t * f.w + f.ph) % 2.6) / 2.6, flash = p < 0.28 ? Math.sin((p / 0.28) * Math.PI) : 0;
      this.glowList.push(f.x, f.y, f.z, 0.3 + 0.25 * flash, FIREFLY[0]!, FIREFLY[1]!, FIREFLY[2]!, (0.3 + 2.4 * flash) * dark);
    }
  }

  lights() { return this.lightList; }
  glows() { return new Float32Array(this.glowList); }
  seaGlow() { return this.stirs.length ? { pts: this.seaPts, n: this.stirs.length, rgb: SHRIMP } : null; }
}
