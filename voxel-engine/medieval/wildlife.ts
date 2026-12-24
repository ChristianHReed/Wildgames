/**
 * The realm's wild animals, going about their lives: herds of deer, sounders of boar and mountain goats, and now and
 * then something that hunts them. Wolves, bears and mountain lions are the only danger in the land. They are not
 * common, they keep away from town, and what they want is deer: how hungry one is decides whether it hunts, and
 * whether it also looks at you. A fed one leaves you be; a starving one will charge.
 *
 * The land is far too big to fill, so the animals are kept near whoever is there to meet them: herds come and go a few
 * hundred metres off, out of sight. You can frighten a hunter off (shout and wave: the hungrier it is, the less it
 * cares), throw it something to eat, get into deep water, or run for the town. Three bites and you wake up at home.
 *
 * All of them can be hunted with the bow (`quarry`): an arrow in the chest or the head does the most, one that only wounds
 * leaves the animal slower, so you can go after it, and a hunter that is hit runs, or (a bear, mostly) comes for you.
 */
import { BEAST_ROOM, drawBeast, mm, moveBeast, ry, rz, standing, type BeastPose, type Frame } from "../island/chain/beasts";
import { priceOf } from "../game/economy";
import { sfx } from "../game/audio";
import { sky } from "../farm/sky";
import type { Extra, ExtraCtx, Quarry } from "../game/layout";
import type { Hit, Shot } from "../game/arms";
import { ARROW } from "../game/kit";
import { arrowMesh } from "../farm/tools";
import { buzz } from "../game/haptics";
import type { PlaceAct, PlaceCtx } from "../game/places";
import { wildBeasts, type WildKind } from "./beasts";

type Kind = WildKind | "goat";
type Spec = {
  name: string; icon: string;
  /** how fast it walks, and runs (m/s); for how long it can run (s) before it must stop */
  walk: number; run: number; wind: number;
  /** room it keeps from others (m), and how much meat a hunter leaves of it */
  room: number; meat: number;
  /** what you get when you shoot it yourself: meat, hides; how much it takes (1: a fully drawn arrow in the flank; half as much again in the chest, twice in the head) */
  game: readonly [meat: number, hides: number]; tough: number;
  /** its body standing, for arrows: from the tail to the chest (z), half its width, from the belly to the back (y); its neck and head: z, z, y, y */
  hull: readonly [number, number, number, number, number]; head: readonly [number, number, number, number];
  /** a hunter: how bold it is with people when starving (chance a second to charge), how it takes a shout (0..1), how near it lets you come fed */
  bold?: number; nerve?: number; guard?: number; many?: string;
};
const SPECS: Record<Kind, Spec> = {
  stag: { name: "stag", icon: "🦌", walk: 1.1, run: 8.0, wind: 14, room: 2.2, meat: 3, game: [5, 1], tough: 1.5, hull: [-0.6, 0.6, 0.24, 0.6, 1.24], head: [0.4, 1.0, 1.0, 1.75] },
  hind: { name: "hind", icon: "🦌", walk: 1.0, run: 7.5, wind: 14, room: 1.8, meat: 2, game: [4, 1], tough: 1.3, hull: [-0.54, 0.52, 0.21, 0.55, 1.1], head: [0.36, 0.9, 0.9, 1.55] },
  boar: { name: "boar", icon: "🐗", walk: 0.9, run: 6.2, wind: 12, room: 1.4, meat: 2, game: [4, 1], tough: 1.8, hull: [-0.5, 0.44, 0.25, 0.28, 0.86], head: [0.44, 0.88, 0.36, 0.76] },
  goat: { name: "mountain goat", icon: "🐐", walk: 0.7, run: 6.6, wind: 16, room: 1.1, meat: 1, game: [2, 1], tough: 0.9, hull: [-0.35, 0.3, 0.16, 0.32, 0.7], head: [0.22, 0.6, 0.55, 1.0] },
  wolf: { name: "wolf", many: "wolves", icon: "🐺", walk: 1.5, run: 8.6, wind: 22, room: 1.6, meat: 0, bold: 0.4, nerve: 0.3, guard: 4, game: [0, 1], tough: 1.5, hull: [-0.45, 0.4, 0.18, 0.45, 0.84], head: [0.34, 0.85, 0.65, 1.05] },
  bear: { name: "bear", icon: "🐻", walk: 1.2, run: 8.1, wind: 20, room: 3, meat: 0, bold: 0.45, nerve: 0.6, guard: 8, game: [0, 2], tough: 4, hull: [-0.74, 0.62, 0.37, 0.4, 1.2], head: [0.58, 1.12, 0.65, 1.1] },
  lion: { name: "mountain lion", icon: "🐆", walk: 1.3, run: 10.4, wind: 11, room: 2, meat: 0, bold: 0.32, nerve: 0.4, guard: 6, game: [0, 1], tough: 1.7, hull: [-0.54, 0.46, 0.17, 0.38, 0.76], head: [0.4, 0.82, 0.58, 0.98] },
};
/** past this hungry (0..1) it hunts; past this it thinks of you too; and how long from full to starving (s) */
const HUNTS = 0.35, BOLD = 0.6, STARVES = 420;
/** herds live between these far off you (m); past the last they are gone */
const NEAR = 85, FAR = 240, GONE = 330;
/** what you can throw to one, the least dear first */
const BAIT = ["Fish", "Wild meat", "Crab", "Octopus", "Squid", "Dried fish", "Tuna"];

type Mood = "calm" | "flee" | "stalk" | "chase" | "charge" | "eat" | "dead";
type Beast = BeastPose<Kind> & {
  id: number; x: number; y: number; z: number; yaw: number; v: number; tx: number; tz: number;
  herd: Herd; mood: Mood; t: number; think: number; breath: number;
  /** a hunter's: how hungry (0 full .. 1 starving), what it is after or eating, how long till it may bite again; and a carcass's meat */
  hunger: number; prey: Beast | null; bite: number; meat: number;
  /** hurt by arrows so far (dead at its `tough`), the arrows in it (tip and direction, in its own frame), the hides on it; and since when and to which side it lies */
  hurt: number; darts: { p: V3; d: V3 }[]; hides: number; mine: boolean; down: number; side: 1 | -1;
  /** reeling from a blow for so long yet (s) */
  stun: number;
};
type Herd = { x: number; z: number; hunter: boolean; list: Beast[]; told: boolean; seenT: number };
export type Land = {
  heightAt(x: number, z: number): number;
  /** how steep it is, how wooded */
  steep(x: number, z: number): number; wood(x: number, z: number): number;
  /** the town and its fields: no wild thing comes in */
  town(x: number, z: number): boolean;
  /** a tree standing at a place (its trunk's middle) */
  trunk(x: number, z: number): { x: number; z: number } | null;
};
type V3 = [number, number, number];
/** the speed of an arrow from a full draw (m/s: farm/viewer.ts); how much bigger a mark an animal is than its body, for thumbs (m) */
const FULL = 60, KIND = 0.12;
const TAU = Math.PI * 2, rnd = Math.random, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), turnTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Wildlife implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private buf = new Float32Array(BEAST_ROOM); private n = 0;
  private herds: Herd[] = []; private ids = 1; private t = 0; private lookT = 0; private rareT = 70; private shoutT = 0;
  private you = { x: 0, z: 0, v: 0, safe: true };
  constructor(private land: Land) { wildBeasts(); }

  /** every animal about (for the tests) */
  get all() { return this.herds.flatMap((h) => h.list); }
  /** ground an animal can stand on */
  private ok(x: number, z: number) { return this.land.heightAt(x, z) > 0.15 && !this.land.town(x, z) && this.land.steep(x, z) < 1.05; }

  // ── who is about ──
  /** a new herd, somewhere at (x, z) */
  add(kind: "deer" | "boar" | "goat" | "wolf" | "bear" | "lion", x: number, z: number, hunger = 0.15 + rnd() * 0.75): Herd {
    const kinds: Kind[] = kind === "deer" ? ["stag", ...Array<Kind>(2 + Math.floor(rnd() * 4)).fill("hind")] : kind === "boar" ? Array<Kind>(2 + Math.floor(rnd() * 3)).fill("boar") : kind === "goat" ? Array<Kind>(3 + Math.floor(rnd() * 3)).fill("goat")
      : kind === "wolf" ? Array<Kind>(2 + Math.floor(rnd() * 2)).fill("wolf") : [kind];
    const herd: Herd = { x, z, hunter: !!SPECS[kinds[0]!].bold, list: [], told: false, seenT: 0 };
    kinds.forEach((k, i) => {
      let X = x, Z = z; for (let q = 0; q < 8; q++) { const a = rnd() * TAU, r = i ? 2 + rnd() * 9 : 0; X = x + Math.cos(a) * r; Z = z + Math.sin(a) * r; if (this.ok(X, Z)) break; }
      const id = this.ids++;
      herd.list.push({ id, kind: k, state: "graze", ph: rnd() * 6, coat: id, x: X, y: this.land.heightAt(X, Z), z: Z, yaw: rnd() * TAU, v: 0, tx: X, tz: Z, herd, mood: "calm", t: rnd() * 8, think: rnd(), breath: SPECS[k].wind, hunger, prey: null, bite: 0, meat: 0, hurt: 0, stun: 0, darts: [], hides: 0, mine: false, down: 0, side: 1 });
    });
    this.herds.push(herd);
    return herd;
  }
  private stock(ex: number, ez: number) {
    const e = { x: ex, z: ez };
    this.herds = this.herds.filter((h) => { h.list = h.list.filter((a) => apart(a, e) < GONE && !(a.mood === "dead" && a.t <= 0 && apart(a, e) > 40)); return h.list.length > 0; });
    const place = (): [number, number] | null => {
      for (let k = 0; k < 6; k++) { const a = rnd() * TAU, r = NEAR + rnd() * (FAR - NEAR), x = ex + Math.cos(a) * r, z = ez + Math.sin(a) * r; if (this.ok(x, z) && this.ok(x + 6, z) && this.ok(x - 6, z) && this.herds.every((h) => Math.hypot(h.x - x, h.z - z) > 60)) return [x, z]; }
      return null;
    };
    if (this.herds.filter((h) => !h.hunter && h.list.some((a) => a.mood !== "dead")).length < 3) {
      const p = place(); if (p) { const h = this.land.heightAt(p[0], p[1]); this.add(h > 34 ? "goat" : this.land.wood(p[0], p[1]) > 0.45 && rnd() < 0.45 ? "boar" : "deer", p[0], p[1]); }
    }
    // a hunter only now and then, only one lot at a time, and never at the town's edge
    const night = sky.hour < 5.5 || sky.hour > 20.5;
    if ((this.rareT -= 1.5) <= 0) {
      this.rareT = 40;
      if (!this.herds.some((h) => h.hunter) && rnd() < (night ? 0.26 : 0.15)) {
        const p = place(); if (p && ![0, 1, 2, 3].some((k) => this.land.town(p[0] + [90, -90, 0, 0][k]!, p[1] + [0, 0, 90, -90][k]!))) {
          const h = this.land.heightAt(p[0], p[1]), r = rnd(); this.add(h > 26 ? (r < 0.6 ? "lion" : r < 0.8 ? "bear" : "wolf") : r < 0.6 ? "wolf" : r < 0.9 ? "bear" : "lion", p[0], p[1]);
        }
      }
    }
  }

  // ── what one does ──
  private go(a: Beast, x: number, z: number) { a.tx = x; a.tz = z; }
  private calm(a: Beast, secs = 3 + rnd() * 6) { a.mood = "calm"; a.state = "look"; a.t = secs; a.prey = null; a.tx = a.x; a.tz = a.z; }
  private flee(a: Beast, from: { x: number; z: number }) {
    const d = apart(a, from) || 1, w = (rnd() - 0.5) * 0.7, dx = (a.x - from.x) / d, dz = (a.z - from.z) / d;
        a.mood = "flee"; a.t = 3 + rnd() * 2; a.prey = null;
    for (const s of [w, w + 0.8, w - 0.8, w + 1.6, w - 1.6]) { const X = a.x + (dx * Math.cos(s) - dz * Math.sin(s)) * 34, Z = a.z + (dx * Math.sin(s) + dz * Math.cos(s)) * 34; if (this.ok(X, Z) || s === w - 1.6) { this.go(a, X, Z); if (this.ok(X, Z)) break; } }
  }
  /** once in a while (4 times a second): what now? */
  private mind(a: Beast, c: ExtraCtx) {
    const S = SPECS[a.kind], Y = this.you, off = apart(a, Y), night = sky.hour < 5.5 || sky.hour > 20.5;
    if (!S.bold) {
      let threat: { x: number; z: number } | null = off < (Y.v > 5 ? 26 : Y.v > 0.6 ? 13 : 6) ? Y : null;
      for (const h of this.herds) if (h.hunter) for (const p of h.list) if (apart(a, p) < (p.mood === "chase" ? 38 : p.mood === "eat" || p.hunger < HUNTS ? 10 : p.mood === "stalk" ? 12 : 17)) threat = p;
      // (one starts, and the rest go with it)
      if (threat) { if (a.mood !== "flee" || a.t < 1) this.flee(a, threat); for (const o of a.herd.list) if (o.mood === "calm" && apart(o, a) < 24) this.flee(o, threat); return; }
      if (a.mood === "flee" && (a.t <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 3)) this.calm(a);
      return;
    }
    // a hunter. Charging at you:
    if (a.mood === "charge") {
      if (Y.safe || this.land.town(Y.x, Y.z) || a.breath <= 0 || off > 75) { this.calm(a, 5); a.hunger = Math.min(a.hunger, a.breath <= 0 ? BOLD - 0.02 : 1); return; }
      this.go(a, Y.x, Y.z); return;
    }
    if (a.mood === "flee") { if (a.t <= 0) this.calm(a, 8); return; }
    if (a.mood === "eat") return;
    if (!Y.safe && !this.land.town(Y.x, Y.z)) {
      // hungry, it dares more the nearer you are and the hungrier it is; by night more again. Fed, it only guards its ground
      const want = a.hunger > BOLD ? S.bold * ((a.hunger - BOLD) / (1 - BOLD) + 0.35) * clamp(1.5 - off / (night ? 44 : 34), 0, 1) * (night ? 1.5 : 1) : 0;
      if (rnd() < want * 0.25 || (off < S.guard! && rnd() < (a.kind === "bear" ? 0.1 : 0.03) + a.hunger * 0.1)) {
        for (const o of a.herd.list) if (o === a || (o.hunger > BOLD && apart(o, a) < 30 && o.mood !== "eat")) { o.mood = "charge"; o.breath = SPECS[o.kind].wind * 0.5; o.bite = 0; }
        sfx("growl"); c.say(`${S.icon} The ${S.name} is coming for you! Shout at it, throw it food, or get to water`, 3.4); return;
      }
      if (a.hunger < BOLD && off < 9 && Y.v > 3) { this.flee(a, Y); return; } // (fed and startled)
    }
    if (a.mood === "chase" || a.mood === "stalk") {
      const p = a.prey; if (!p || p.mood === "dead" || apart(a, p) > 130 || a.breath <= 0) { this.calm(a, 7); if (a.breath <= 0) a.breath = 0; return; }
      if (a.mood === "stalk" && (apart(a, p) < 13 || p.mood === "flee")) { a.mood = "chase"; a.breath = S.wind; }
      const lead = a.mood === "chase" ? clamp(apart(a, p) / 14, 0, 1) : 0; this.go(a, p.x + Math.sin(p.yaw) * p.v * lead, p.z + Math.cos(p.yaw) * p.v * lead); return;
    }
    if (a.hunger > HUNTS && a.breath > S.wind * 0.8 && rnd() < 0.12) {
      // the one that is easiest to catch: near, and slow
      let best: Beast | null = null, d = 150;
      for (const h of this.herds) if (!h.hunter) for (const p of h.list) if (p.mood !== "dead") { const e = apart(a, p) + SPECS[p.kind].run * 4 + (p.id % 5) * 5; if (e < d) { d = e; best = p; } }
      if (best) for (const o of a.herd.list) if (o.mood === "calm") { o.prey = best; o.mood = "stalk"; }
    }
  }
  private step(a: Beast, dt: number, c: ExtraCtx) {
    const S = SPECS[a.kind]; a.t -= dt; a.bite -= dt; a.stun -= dt;
    if (S.bold && a.mood !== "eat") a.hunger = Math.min(1, a.hunger + dt / STARVES);
    if (a.mood === "dead") { a.v = 0; a.down += dt; return; }
    if ((a.think -= dt) <= 0) { a.think = 0.25; this.mind(a, c); }
    const quick = a.mood === "chase" || a.mood === "charge" || a.mood === "flee";
    a.breath = quick ? a.breath - dt : Math.min(S.wind, a.breath + dt * 0.7);
    if (a.mood === "eat") {
      a.state = "graze"; a.v *= 1 - Math.min(1, dt * 6); a.hunger = Math.max(0, a.hunger - dt / 24);
      if (a.t <= 0) { a.hunger = 0; this.calm(a); }
      return;
    }
    if (a.mood === "calm" && a.t <= 0) {
      // graze here a while, lie down, look up, or move on, keeping with the herd
      const H = a.herd, r = rnd(), lead = a === H.list.find((o) => o.mood !== "dead"), night = sky.hour < 5 || sky.hour > 21.5;
      if (lead && rnd() < 0.5) for (let k = 0; k < 4; k++) { const q = rnd() * TAU, X = H.x + Math.cos(q) * 24, Z = H.z + Math.sin(q) * 24; if (this.ok(X, Z)) { H.x = X; H.z = Z; break; } }
      if (!S.bold && r < (night ? 0.5 : 0.1)) { a.state = "lie"; a.t = 14 + rnd() * 24; }
      else if (r < 0.3) { a.state = "look"; a.t = 2 + rnd() * 3; }
      else if (r < 0.6 && !S.bold) { a.state = "graze"; a.t = 5 + rnd() * 9; }
      else { a.state = "walk"; a.t = 14; const q = rnd() * TAU, R = rnd() * (S.bold ? 14 : 8); this.go(a, H.x + Math.cos(q) * R, H.z + Math.sin(q) * R); }
    }
    const moving = quick || a.mood === "stalk" || a.state === "walk";
    let want = 0;
    if (moving) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      let to = Math.atan2(dx, dz);
      // round trees, and along the edge of what it cannot cross
      const look = 1.2 + a.v * 0.35, ahead = (y: number, r: number): [number, number] => [a.x + Math.sin(y) * r, a.z + Math.cos(y) * r];
      const trunk = this.land.trunk(...ahead(a.yaw, look)); if (trunk) { const s = Math.sin(a.yaw) * (trunk.z - a.z) - Math.cos(a.yaw) * (trunk.x - a.x); to = a.yaw + (s > 0 ? 0.9 : -0.9); }
      if (!this.ok(...ahead(to, look + 1))) { const o = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9].find((q) => this.ok(...ahead(to + q, look + 1))); if (o !== undefined) to += o; else if (a.mood !== "charge") { this.calm(a, 2); return; } }
      const turn = turnTo(to, a.yaw), rate = quick ? 5 : 2;
      a.yaw += clamp(turn * 4, -rate, rate) * dt;
      const pace = quick ? S.run * (a.id % 5 === 0 ? 0.88 : 1) * (a.breath > 0 ? 1 : 0.55) * (1 - 0.45 * Math.min(1, a.hurt / S.tough)) : a.mood === "stalk" ? S.walk * 1.25 : S.walk;
      want = Math.min(pace, 0.2 + d * 1.6) * clamp(1.3 - Math.abs(turn) * 0.7, 0.1, 1);
      if (d < 0.6 && !quick) { if (a.mood === "calm") { a.state = "graze"; a.t = 3 + rnd() * 8; } }
    }
    if (a.state === "lie" && !moving) want = 0;
    if (quick) a.state = "walk";
    if (a.stun > 0) want *= 0.12;
    a.v += (want - a.v) * Math.min(1, dt * (quick ? 3.2 : 4)); if (a.v < 0.01) a.v = 0;
    if (a.v) {
      let x = a.x + Math.sin(a.yaw) * a.v * dt, z = a.z + Math.cos(a.yaw) * a.v * dt;
      for (const o of a.herd.list) if (o !== a && o.mood !== "dead") { const e = apart(o, { x, z }), room = (S.room + SPECS[o.kind].room) / 2; if (e < room && e > 0.01) { x += ((x - o.x) / e) * 0.9 * dt; z += ((z - o.z) / e) * 0.9 * dt; } }
      if (this.ok(x, z)) { a.x = x; a.z = z; } else a.v *= 0.5;
    }
    a.y += (this.land.heightAt(a.x, a.z) - a.y) * Math.min(1, dt * 12);
    // caught it
    const p = a.prey;
    if (a.mood === "chase" && p && p.mood !== "dead" && apart(a, p) < 3) {
      p.mood = "dead"; p.t = 240; p.meat = SPECS[p.kind].meat; p.down = 0; a.v = 0;
      for (const o of a.herd.list) if (o.prey === p) { o.mood = "eat"; o.t = 22 + rnd() * 8; o.yaw = Math.atan2(p.x - o.x, p.z - o.z); }
      for (const o of a.herd.list) if (o.mood === "eat" && apart(o, p) > 3) { o.mood = "calm"; o.state = "walk"; o.t = 12; this.go(o, p.x + rnd() * 2 - 1, p.z + rnd() * 2 - 1); o.hunger = 0.1; }
      if (apart(a, this.you) < 70) sfx("growl", { vol: 0.5 });
    }
    // caught you
    if (a.mood === "charge" && a.bite <= 0 && !this.you.safe && apart(a, this.you) < (c.riding?.() == null ? 1.5 : 2.1) && Math.abs(a.y - c.host.player.footY) < 1.6) {
      a.bite = 2.2; a.v = 0; sfx("growl");
      const down = c.hurt?.(`the ${S.name}`, a.x, a.z);
      if (down) { for (const o of a.herd.list) { this.calm(o, 20); o.hunger = 0.3; } }
    }
  }

  update(dt: number, t: number, c: ExtraCtx) {
    dt = Math.min(dt, 0.1); this.t = t; this.shoutT -= dt; this.say = c.say;
    const P = c.host.player, eye = P.eye, Y = this.you, v = dt > 0 ? Math.hypot(P.x - Y.x, P.z - Y.z) / dt : 0;
    Y.v += ((v < 14 ? v : 0) - Y.v) * Math.min(1, dt * 6); Y.x = P.x; Y.z = P.z; Y.safe = c.seated || P.swimming || !!c.away?.();
    if ((this.lookT -= dt) <= 0) { this.lookT = 1.5; this.stock(P.x, P.z); }
    this.n = 0;
    for (const h of this.herds) {
      for (const a of h.list) {
        this.step(a, dt, c);
        const d = Math.hypot(a.x - eye[0]!, a.z - eye[2]!); if (d > 190) continue;
        if (this.n + BEAST_ROOM + 9000 > this.buf.length) { const b = new Float32Array(this.n + BEAST_ROOM * 3); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
        if (a.mood === "dead") { // (on its side, still: the pose has no feet of its own, and its clock stands)
          const at = this.fallen(a);
          this.n = drawBeast(this.buf, this.n, { kind: a.kind, state: "look", ph: 0, coat: a.coat }, at, 0, { lo: d > 26, flat: d > 60 });
          if (d < 45) this.darts(a, at);
          continue;
        }
        const wary = SPECS[a.kind].bold ? a.mood === "calm" && d < 30 && a.hunger > 0.4 : d < 24;
        moveBeast(a, a.x, a.y, a.z, a.yaw, t, dt, { ground: d < 60 ? this.land.heightAt : undefined, watch: wary ? Y : null, scared: a.mood === "flee" });
        const at = standing(a.x, a.y, a.z, a.yaw);
        this.n = drawBeast(this.buf, this.n, a, at, t, { lo: d > 26, flat: d > 60 });
        if (d < 45) this.darts(a, at);
      }
      // a word of warning, the first time a hunter shows itself
      if (h.hunter && !h.told) { const a = h.list[0]!, S = SPECS[a.kind]; if (apart(a, Y) < 62 && !this.land.town(Y.x, Y.z)) { h.told = true; sfx(a.kind === "wolf" ? "howl" : "growl", { vol: 0.8 }); c.say(`${S.icon} ${h.list.length > 1 ? `${S.many![0]!.toUpperCase()}${S.many!.slice(1)}` : `A ${S.name}`} nearby. ${a.hunger > BOLD ? "Thin and hungry: keep your distance!" : a.hunger > HUNTS ? "On the hunt for deer" : "Well fed, and in no hurry"}`, 4); } }
    }
    this.mesh = this.buf.subarray(0, this.n); this.v++;
  }

  // ── the bow ──
  /** how it lies when it is dead: toppled over onto its side, where it fell */
  private fallen(a: Beast): Frame {
    const S = SPECS[a.kind], k = Math.min(1, a.down / 0.7), e = k * k * (3 - 2 * k), mid = (S.hull[3] + S.hull[4]) / 2, m = mm(ry(a.yaw), rz(a.side * e * 1.5));
    const g = this.land.heightAt(a.x, a.z), y = g + mid + (S.hull[2] * 0.9 - mid) * e;
    return { m, t: [a.x - m[3] * mid, y - m[4] * mid, a.z - m[5] * mid] };
  }
  /** the arrows in it */
  private darts(a: Beast, at: Frame) {
    const m = at.m, turn = (v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
    const out: number[] = []; for (const s of a.darts) { const p = turn(s.p); arrowMesh(out, [p[0] + at.t[0], p[1] + at.t[1], p[2] + at.t[2]], turn(s.d)); }
    if (this.n + out.length > this.buf.length) return;
    this.buf.set(out, this.n); this.n += out.length;
  }
  /** where the way from `o` along `d` (any length: 1 is the whole of it) first meets an animal's body or head, in its own frame */
  private meets(a: Beast, o: readonly number[], d: readonly number[]): { t: number; head: boolean; p: V3; d: V3 } | null {
    const S = SPECS[a.kind], c = Math.cos(a.yaw), s = Math.sin(a.yaw), dx = o[0]! - a.x, dz = o[2]! - a.z;
    const p: V3 = [dx * c - dz * s, o[1]! - a.y, dx * s + dz * c], v: V3 = [d[0]! * c - d[2]! * s, d[1]!, d[0]! * s + d[2]! * c];
    const lie = a.state === "lie" ? S.hull[3] * 0.8 : 0, [hz0, hz1, hy0, hy1] = S.head, low = a.state === "graze" ? hy0 : 0; // (grazing, its head is at the grass)
    const box = (z0: number, z1: number, w: number, y0: number, y1: number) => {
      let t0 = 0, t1 = 1; const lo = [-w - KIND, y0 - KIND, z0 - KIND], hi = [w + KIND, y1 + KIND, z1 + KIND];
      for (let k = 0; k < 3; k++) {
        if (Math.abs(v[k]!) < 1e-9) { if (p[k]! < lo[k]! || p[k]! > hi[k]!) return null; continue; }
        const q = (lo[k]! - p[k]!) / v[k]!, r = (hi[k]! - p[k]!) / v[k]!; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r));
        if (t0 > t1) return null;
      }
      return t0;
    };
    const [z0, z1, w, y0, y1] = S.hull, body = box(z0, z1, w, y0 - lie, y1 - lie), head = box(hz0, hz1, w * 0.5, Math.max(0.05, hy0 - lie - low), hy1 - lie - low);
    if (body === null && head === null) return null;
    const first = head !== null && (body === null || head < body), t = first ? head! : body!, l = Math.hypot(...v) || 1;
    return { t, head: first, p: [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t], d: [v[0] / l, v[1] / l, v[2] / l] };
  }
  readonly quarry: Quarry = {
    mark: (o, d, len) => {
      let best: number | null = null; const way = d.map((x) => x * len);
      for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead" && Math.hypot(a.x - o[0]!, a.z - o[2]!) < len + 2) { const m = this.meets(a, o, way); if (m && (best === null || m.t * len < best)) best = m.t * len; }
      return best;
    },
    struck: (a, b, speed, shot) => {
      const way = b.map((x, k) => x - a[k]!), len2 = way.reduce((n, x) => n + x * x, 0) || 1;
      const passes = (o: Beast) => { const c = [o.x - a[0]!, o.y + 1 - a[1]!, o.z - a[2]!], k = clamp(way.reduce((n, x, i) => n + x * c[i]!, 0) / len2, 0, 1); return Math.hypot(...way.map((x, i) => c[i]! - x * k)); };
      let who: Beast | null = null, at: ReturnType<Wildlife["meets"]> = null;
      for (const h of this.herds) for (const o of h.list) if (o.mood !== "dead") {
        const m = this.meets(o, a, way); if (m && (!at || m.t < at.t)) { who = o; at = m; }
        // (one that goes past close by is heard)
        if (!m && !h.hunter && o.mood === "calm" && passes(o) < 3) for (const q of h.list) if (q.mood === "calm") this.flee(q, this.you);
      }
      return who && at ? this.hit(who, at, speed, shot) : null;
    },
    cut: (x, z, yaw, blow) => {
      // the nearest one in front, as far from its side as the weapon reaches; or, with a sweep, every one there
      let who: Beast | null = null, near = blow.reach; const all: Beast[] = [];
      for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead") {
        const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), S = SPECS[a.kind], gap = d - (S.hull[1] - S.hull[0]) / 2;
        if (gap < blow.reach && Math.abs(this.land.heightAt(x, z) - a.y) < 1.8 && (d < 0.9 || blow.sweep === "round" || Math.abs(turnTo(Math.atan2(-dx, -dz), yaw)) < 1.25)) { all.push(a); if (gap < near) { near = gap; who = a; } }
      }
      if (!who) return null;
      const done: Hit = { harm: 0, down: false };
      for (const o of blow.sweep ? all : [who]) {
        const S = SPECS[o.kind]; o.v = 0; o.bite = Math.max(o.bite, blow.stun); o.stun = blow.stun; // (the blow stops it for a moment)
        let much = blow.harm * (o.mood === "charge" ? blow.set ?? 1 : 1); if (blow.finish && o.hurt + much > S.tough * 0.5) much = Math.max(much, S.tough);
        const left = S.tough - o.hurt, h = this.wound(o, much, false, true); done.harm += Math.min(left, much); done.down ||= h;
      }
      return done;
    },
  };
  private hit(a: Beast, at: { head: boolean; p: V3; d: V3 }, speed: number, shot: Shot): Hit {
    const S = SPECS[a.kind], chest = !at.head && at.p[2] > (S.hull[0] + S.hull[1]) / 2;
    const deep = Math.min(0.22, S.hull[2]); a.darts.push({ p: [at.p[0] + at.d[0] * deep, at.p[1] + at.d[1] * deep, at.p[2] + at.d[2] * deep], d: at.d });
    const left = SPECS[a.kind].tough - a.hurt, much = Math.min(1.1, speed / FULL) * (at.head ? 2 : chest ? 1.5 : 1) * shot.harm * (at.head || chest ? shot.vital : 1);
    return { down: this.wound(a, much, at.head || chest, false), harm: Math.min(left, much) };
  }
  /** hurt by an arrow or a blade: it falls (true), runs, or turns on you */
  private wound(a: Beast, much: number, clean: boolean, blade: boolean): boolean {
    const S = SPECS[a.kind], Y = this.you, say = this.say;
    a.hurt += much; sfx("struck");
    if (a.hurt >= S.tough) {
      a.mood = "dead"; a.t = 900; a.down = 0; a.v = 0; a.prey = null; [a.meat, a.hides] = S.game; a.mine = true;
      a.side = Math.sin(a.yaw) * (Y.z - a.z) - Math.cos(a.yaw) * (Y.x - a.x) > 0 ? 1 : -1;
      buzz([20, 40, 40]); say(`${S.icon} ${clean ? "A clean shot" : "Down it goes"}! Walk up to the ${S.name}`, 2.4);
    } else buzz(25);
    for (const o of a.herd.list) if (o.mood !== "dead" && o.mood !== "eat" && (o === a || apart(o, a) < 45)) {
      if (o.state === "lie") o.state = "look";
      const angry = S.bold && apart(o, Y) < 45 && !Y.safe && !this.land.town(Y.x, Y.z) && rnd() < (a.kind === "bear" ? 0.65 : o.hunger > BOLD ? 0.35 : 0.1) + (blade ? 0.3 : 0); // (face to face it fights back more often than it runs)
      if (angry) { o.mood = "charge"; o.breath = S.wind * 0.6; o.bite = 0; o.prey = null; if (o === a) sfx("growl"); }
      else { this.flee(o, Y); o.t = S.bold ? 14 : 6; if (S.bold) o.hunger = Math.min(o.hunger, BOLD - 0.05); }
    }
    if (a.mood === "eat") { this.flee(a, Y); a.t = 14; }
    if (a.mood === "charge") say(`${S.icon} You've made the ${S.name} angry! ${blade ? "Strike" : "Shoot"} again, or get to water`, 2.8);
    else if (a.mood !== "dead") say(`${S.icon} Hit! ${S.bold ? "It runs from you" : "It's hurt and slower now: go after it"}`, 2.2);
    return a.mood === "dead";
  }
  private say: (text: string, secs: number) => void = () => {};

  // ── what you can do ──
  acts(c: PlaceCtx): PlaceAct[] {
    const out: PlaceAct[] = [], Y = { x: c.me.x, z: c.me.z }, any = ["free", "carry", "cart"] as const;
    let near: Beast | null = null, d = 22, dead: Beast | null = null;
    for (const h of this.herds) for (const a of h.list) {
      const e = apart(a, Y);
      if (a.mood === "dead" && (a.meat > 0 || a.hides > 0) && e < 2.6 && !this.herds.some((o) => o.hunter && o.list.some((p) => p.mood === "eat" && apart(p, a) < 5))) dead = a;
      if (h.hunter && a.mood !== "dead" && a.mood !== "eat" && a.mood !== "flee" && e < (a.mood === "charge" ? 40 : d)) { if (!near || a.mood === "charge") near = a; if (a.mood !== "charge") d = e; }
    }
    if (near) {
      const a = near, S = SPECS[a.kind];
      out.push({ id: "wild:shout", icon: "📣", label: "Shout", when: any, go: () => {
        if (this.shoutT > 0) return; this.shoutT = 1.6; sfx("shout"); let went = 0;
        for (const o of a.herd.list) if (apart(o, Y) < 26 && o.mood !== "eat" && rnd() < clamp(1 - S.nerve! * 0.55 - Math.max(0, o.hunger - 0.4) * 0.75, 0.15, 0.95)) { this.flee(o, Y); o.t = 9; went++; }
        c.say(went ? `${S.icon} That did it: ${went < a.herd.list.length ? "one has had enough" : "off it goes"}!` : `${S.icon} It only stops for a moment. Again!`, 1.8);
        if (!went) for (const o of a.herd.list) o.v = 0;
      } });
      const food = BAIT.find((k) => (c.bag[k] ?? 0) >= 1);
      if (food) out.push({ id: "wild:feed", icon: c.icon(food), label: "Throw food", when: any, go: () => {
        if (!c.take(food, 1)) return; c.sound("cast");
        const o = [...a.herd.list].filter((q) => q.mood !== "eat").sort((p, q) => (q.mood === "charge" ? 1 : 0) - (p.mood === "charge" ? 1 : 0) || apart(p, Y) - apart(q, Y))[0]; if (!o) return;
        o.mood = "eat"; o.t = 14; o.prey = null; c.say(`${S.icon} It stops for the ${food === "Wild meat" ? "meat" : "fish"}. Now's your chance`, 2.4);
      } });
    }
    if (dead?.mine) {
      const a = dead, S = SPECS[a.kind];
      out.unshift({ id: "wild:dress", icon: S.icon, label: `Dress the ${S.name}`, go: () => {
        const got: string[] = [], n = a.darts.length; let worth = 0;
        for (const [k, m] of [["Wild meat", a.meat], ["Hide", a.hides]] as const) if (m) { c.give(k, m); got.push(`+${m} ${c.icon(k)} ${k.toLowerCase()}`); worth += m * priceOf(k); }
        if (n) { c.give(ARROW, n); got.push(`+${n} ${c.icon(ARROW)}`); }
        a.herd.list = a.herd.list.filter((o) => o !== a); buzz([15, 30, 15]); c.sound("rustle"); c.say(`${got.join(" · ")} (worth ${worth} 🪙${a.meat ? ", more cooked" : ""})`, 3);
      } });
    } else if (dead) { const a = dead; out.push({ id: "wild:meat", icon: "🥩", label: "Take the meat", go: () => { const n = a.meat; a.meat = 0; a.t = Math.min(a.t, 20); c.give("Wild meat", n); c.sound("rustle"); c.say(`🥩 ${n} wild meat, worth ${n * priceOf("Wild meat")} 🪙. The hunters won't miss it`, 2.6); } }); }
    return out;
  }
}
