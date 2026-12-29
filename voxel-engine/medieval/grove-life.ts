/**
 * What goes on in the elves' grove (grove.ts is its plan).
 *
 * `Hush` is what the grove hears of you. It listens from `EAR` metres out: a step taken upright, a run, a horse, an arrow,
 * a blow or an axe all add to its unease; creeping hardly does, standing still lets it forget, and a quiet cloak halves it
 * (game/arms.ts `hush`). At the brim the elves are gone: their lights go out, nobody trades, and the thorns shut the way in
 * till it has been quiet again for a while. The way out is never shut. The crouch card says how it stands (`Quarry.noticed`).
 *
 * The elves know you by what you bring (`GIFTS`: one gift a day on the stone outside): with `BOW_AT` gifts the bow maker lets you
 * to his bench, with `CLOAK_AT` the weaver to her loom. Fell a tree within `WOOD` metres and the thorns stay shut till gifts
 * have made it good; a second the same day, and they shoot. All this is kept for each player alone, online too.
 *
 * The elves themselves are lights and voices here until their figures are made; `lights` below is where bodies go.
 */
import { stopsOf, type Road } from "../game/roads";
import { Tris, hex } from "../farm/farm-scene";
import { glow, type Light } from "../farm/fittings";
import { darkness } from "../game/nightlife";
import { sfx } from "../game/audio";
import type { Extra, ExtraCtx, Noticed, Quarry } from "../game/layout";
import { makeRows, type Bench } from "../game/making";
import { put } from "../game/models";
import { Places, onceADay, type Place, type PlaceCtx, type Row } from "../game/places";
import { setting } from "../game/setting";
import { OnShow, type Shown } from "../game/shown";
import { label } from "../game/cook";
import { BEDS, BOWYER, G, GAP, GIFTS as STONE, HARP, LEVEL, MOUTH, SLEEPER, SPRING, WEAVER, inGlade } from "./grove";
import { CLOAK_PEG, HOLLOW, LOOM, MOSS_BEDS, RACK, ROWS, SHAVE, STRINGS, angelica, brow, thorns } from "./grove-shapes";
import { within, type Post } from "./plan";
import { tapFor } from "./shown";
import { bedPlace, daily, wellPlace } from "./town-life";
import { armed, put as stood } from "./wares";

/** how far off the grove hears, and how much each thing adds (its unease runs from 0 to 1): a metre walked, run, ridden or crept; a jump, an arrow, a blow; a bite of the axe */
export const EAR = 36, NOISE = { walk: 0.085, run: 0.12, creep: 0.014, jump: 0.2, arrow: 0.35, blow: 0.5, axe: 0.4 };
/** what it forgets in a second: when you stand still, and when you creep; and how long it stays shut once it has had enough (s) */
const FORGET = { still: 0.07, creep: 0.03 }, SHUT = 18;
/** a tree nearer the middle than this is the elves' own (m) */
export const WOOD = 60;
/** what they like to find on the stone, and how much each counts */
export const GIFTS: Readonly<Record<string, number>> = { Honey: 1, Milk: 1, Bread: 1, Apple: 1, "Honey cake": 2, Wine: 2 };
export const BOW_AT = 2, CLOAK_AT = 4;
/** gifts to make good a felled tree */
const AMENDS = 2;

/** what the grove hears, by itself: no world and no screen (medieval/check.ts tries it) */
export class Hush {
  n = 0; shut = 0;
  /** `v`: how fast you go (m/s); `off`: how far from the middle; `hush`: the share of your steps that gets out. True: they have just gone */
  step(dt: number, o: { v: number; off: number; low: boolean; riding: boolean; inside: boolean; hush: number }) {
    if (this.shut > 0 && this.n < 0.5) this.shut = Math.max(0, this.shut - dt);
    if (o.off > EAR) { this.n = Math.max(0, this.n - 0.1 * dt); return false; }
    const near = 1.25 - (o.off / EAR) * 0.75, run = o.v > 5, still = o.v < 0.35;
    // (indoors, as it were, they don't mind you walking: only running)
    const each = o.riding ? NOISE.run : o.low ? NOISE.creep : run ? NOISE.run : o.inside ? 0 : NOISE.walk;
    this.n = Math.max(0, this.n - (still ? FORGET.still : o.low || (o.inside && !run) ? FORGET.creep : 0) * dt);
    return still ? false : this.add(each * o.v * dt * near * (o.riding ? 1 : o.hush));
  }
  add(k: number) {
    this.n = Math.min(1, this.n + k); if (this.n < 1) return false;
    const was = this.shut > 0; this.shut = SHUT; return !was;
  }
  get here() { return this.shut <= 0; }
}

type Save = { favour: number; owed: number; gave: number; felled: number; found: boolean };
const KEY = "island-grove-1", LIGHTS = [hex("#d9ffd0"), hex("#fff3b8"), hex("#c8f4ff")].map((c) => glow(c));
const HALO = [[0.6, 1, 0.55], [1, 0.85, 0.4], [0.45, 0.85, 1]] as const;
/** where their lights drift: about whom, how many, how high and how wide */
const AT: readonly (readonly [Post, number, number, number])[] = [[BOWYER, 3, 1.5, 0.8], [WEAVER, 3, 1.6, 0.8], [SLEEPER, 2, 1.9, 0.9], [SPRING, 4, 1.4, 2], [HARP, 2, 1.8, 0.6], [STONE, 1, 1.5, 0.5]];

export class Grove implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  readonly hush = new Hush();
  private s: Save = { favour: 0, owed: 0, gave: -1, felled: -1, found: false };
  private last: { x: number; z: number } | null = null; private speed = 0; private up = true; private off = Infinity; private inside = false;
  /** how much of their lights there is, and how far the thorns are drawn across (1: shut) */
  private lit = 1; private thorn = 1; private drawn = 0; private told = 0; private greeted = false; private wait = 0; private lamps: Light[] = [];
  private base = new WeakMap<Light, number>(); private arrow = -9; private c: ExtraCtx | null = null; private spray: number[] = []; private sprayAt = -1;
  constructor() { try { Object.assign(this.s, JSON.parse(localStorage.getItem(setting.save + KEY) ?? "{}")); } catch { /* a stranger */ } }
  save() { try { localStorage.setItem(setting.save + KEY, JSON.stringify(this.s)); } catch { /* private mode */ } }

  get favour() { return this.s.favour; } get owed() { return this.s.owed; } get here() { return this.hush.here && !this.s.owed; }
  private gone(c: ExtraCtx, why: string) { sfx("lightsout"); c.buzz?.(30); c.say(why, 3); this.greeted = false; }
  private noise(k: number, why = "🌿 The lights go out. Somebody heard you") { if (this.c && this.off < EAR && this.hush.add(k * (this.c.hush?.() ?? 1))) this.gone(this.c, why); }

  update(dt: number, t: number, c: ExtraCtx) {
    this.c = c;
    const p = c.host.player, l = this.last, d = l && dt > 0 ? Math.hypot(p.x - l.x, p.z - l.z) / dt : 0; this.last = { x: p.x, z: p.z };
    this.off = Math.hypot(p.x - G.x, p.z - G.z);
    this.speed += ((d < 16 ? d : 0) - this.speed) * Math.min(1, dt * 6);
    const near = this.off < 90, lx = p.x - G.x, lz = p.z - G.z, tunnel = Math.abs(lx) < 1 && lz > 11 && lz < MOUTH.z - G.z - 0.35;
    this.inside = this.off < 20 && Math.abs(p.footY - LEVEL) < 2 && (inGlade(p.x, p.z) || tunnel);
    if (!c.away?.() && this.off < 60) {
      if (this.off < EAR && !p.grounded && this.up && p.vy > 2) this.noise(NOISE.jump); this.up = p.grounded;
      if (this.hush.step(dt, { v: this.speed, off: this.off, low: p.low, riding: c.riding?.() != null, inside: this.inside, hush: c.hush?.() ?? 1 })) this.gone(c, this.inside ? "🌿 The lights go out. Walk softly in here, and they'll come back" : "🌿 Ahead of you the lights go out. Crouch, and keep still a while");
      else if (!p.low && !this.inside && this.hush.here && this.hush.n > 0.45 && t > this.told) { this.told = t + 40; c.say("🌿 The wood has gone quiet. Something is listening: crouch, and go softly", 3); }
      if (this.inside && inGlade(p.x, p.z) && this.here && !this.greeted) {
        this.greeted = true;
        if (!this.s.found) { this.s.found = true; this.save(); sfx("harp"); c.buzz?.(40); c.say("🌿 You've found the elves' grove! Stand up, look round, and go softly", 4); }
        else c.say(this.s.favour >= CLOAK_AT ? "🌿 “You're back,” says somebody close by, and sounds glad" : "🌿 “It's the quiet one,” says somebody you can't see", 2.6);
      }
      if (this.off > 30) this.greeted = false;
    }
    // the thorns: parted for whoever comes quietly, and always from inside
    const mouth = Math.hypot(p.x - MOUTH.x, p.z - MOUTH.z), open = (this.inside && mouth < 8) || (this.here && mouth < 6) || mouth < 0.75, was = this.thorn;
    this.thorn = Math.max(0, Math.min(1, this.thorn + (open ? -dt * 1.4 : dt * 1.4))); if (open && was === 1) sfx("rustle", { vol: 0.8 });
    if (near && this.s.owed && mouth < 4 && !this.inside && t > this.told) { this.told = t + 20; c.say("🌿 The thorns won't part. They remember the tree. Leave something on the stone", 3); }
    this.lit += ((this.here ? 1 : 0) - this.lit) * Math.min(1, dt * (this.here ? 0.8 : 5));
    if (!near || this.lit <= 0.03) this.halos.length = 0;
    if (!near) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    if ((this.wait -= dt) <= 0) { this.wait = 0.5; this.lamps = c.host.world.lights.filter((o) => Math.abs(o.p[0]! - G.x) < 18 && Math.abs(o.p[2]! - G.z) < 18); for (const o of this.lamps) if (!this.base.has(o)) this.base.set(o, 2.6); }
    for (const o of this.lamps) o.k = this.base.get(o)! * this.lit;
    if (t - this.drawn < 0.045 && t >= this.drawn) return; this.drawn = t;
    const out: number[] = []; if (this.sprayAt !== this.thorn) { this.spray = this.thorn > 0.02 ? thorns(this.thorn) : []; this.sprayAt = this.thorn; }
    if (this.spray.length) put(this.spray, MOUTH.x, LEVEL, MOUTH.z, MOUTH.yaw, out);
    if (this.lit > 0.03) this.lights(t, out);
    if (t - this.arrow < 25) { const T = new Tris(), [x, y, z] = this.shaft; T.tube([x, y, z], [x + 0.1, y + 0.42, z + 0.55], 0.007, 0.007, 4, hex("#cdbd94")); for (const k of [-0.03, 0.03]) T.tri([x + 0.08, y + 0.32, z + 0.42], [x + 0.1 + k, y + 0.42 + Math.abs(k), z + 0.54], [x + 0.1, y + 0.42, z + 0.55], hex("#e9f2ee")); put(T.a, 0, 0, 0, 0, out); }
    this.mesh = new Float32Array(out); this.v++;
  }
  private shaft: [number, number, number] = [0, 0, 0];
  /** the shine round each of their lights, once it's dark (8 numbers each: farm/scene.ts `glows`) */
  readonly halos: number[] = [];
  /** the elves, as far as you can see them yet: small lights that drift about whatever they are at */
  private lights(t: number, out: number[]) {
    this.halos.length = 0;
    let k = 0; const T = new Tris();
    for (const [o, n, y, w] of AT) for (let i = 0; i < n; i++, k++) {
      const a = t * (0.22 + (k % 4) * 0.06) + k * 2.4, R = w * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.19 + k))), X = o.x + Math.cos(a) * R, Z = o.z + Math.sin(a) * R, Y = LEVEL + y + Math.sin(t * 0.7 + k * 1.7) * 0.28, r = (0.035 + 0.012 * Math.sin(t * 2.3 + k)) * this.lit, col = LIGHTS[k % 3]!;
      T.ellipsoid(X, Y, Z, r, r * 1.25, r, a, 6, () => col); const h = HALO[k % 3]!; this.halos.push(X, Y, Z, 0.75 + 0.12 * Math.sin(t * 2.3 + k), h[0], h[1], h[2], 1.5 * this.lit * darkness());
      for (let j = 1; j < 4; j++) { const b = a - j * 0.09, e = r * (0.6 - j * 0.14); T.ellipsoid(o.x + Math.cos(b) * R, Y - j * 0.035, o.z + Math.sin(b) * R, e, e, e, 0, 4, () => col); }
    }
    put(T.a, 0, 0, 0, 0, out);
  }
  /** the thorns across the mouth are solid */
  topAt(x: number, y: number, z: number) { return this.thorn > 0.5 && Math.abs(x - MOUTH.x) < GAP.half + 0.15 && Math.abs(z - MOUTH.z) < 0.25 && y > LEVEL - 0.1 && y < LEVEL + 1.6 ? LEVEL + 3 : null; }

  axe() { this.noise(NOISE.axe); }
  timber(trees: readonly { x: number; z: number }[], c: ExtraCtx) {
    const mine = trees.filter((q) => Math.hypot(q.x - G.x, q.z - G.z) < WOOD); if (!mine.length) return;
    const day = Math.floor(c.clock().day), again = this.s.felled === day, p = c.host.player, q = mine[0]!;
    this.s.felled = day; this.s.owed = Math.min(4, this.s.owed + AMENDS); this.s.favour = Math.max(0, this.s.favour - 1); this.save(); this.hush.shut = SHUT; this.hush.n = 1;
    this.arrow = this.drawn; this.shaft = [p.x + (q.x - p.x) * 0.5 + 0.4, c.host.world.surfaceY(p.x + (q.x - p.x) * 0.5 + 0.4, p.footY + 1, p.z + (q.z - p.z) * 0.5) ?? p.footY, p.z + (q.z - p.z) * 0.5]; sfx("loose"); sfx("struck", { delay: 0.12 });
    if (again) c.hurt?.("an elf's arrow", G.x, G.z);
    else c.say("🏹 An arrow stands humming in the ground by your foot. This is the elves' wood: leave their trees alone", 4.5);
  }
  readonly quarry: Quarry = {
    mark: () => null, struck: (a) => { if (Math.hypot(a[0]! - G.x, a[2]! - G.z) < EAR && this.hush.here) this.noise(NOISE.arrow); return null; }, cut: (x, z) => { if (Math.hypot(x - G.x, z - G.z) < EAR) this.noise(NOISE.blow); return null; },
    noticed: (): Noticed | null => {
      if (this.off > EAR || inGlade(this.last?.x ?? 0, this.last?.z ?? 0)) return null;
      const n = this.hush.n, says = this.s.owed ? "The elves are angry about the tree" : !this.hush.here ? "The lights are out: keep still a while" : n > 0.25 ? "Somebody is listening: go softly" : this.s.found ? "The elves haven't heard you" : "Small lights among the trees. Nobody has heard you";
      return { icon: "🌿", name: "elves", heed: n, gone: !this.here, says };
    },
  };
  chart() { return this.s.found ? [{ x: G.x, z: G.z, name: "The elves' grove", color: "#7fd6a0" }] : []; }

  /** a gift on the stone: one a day */
  give(c: PlaceCtx, k: string) {
    const day = Math.floor(c.clock().day); if (this.s.gave === day || !c.take(k, 1)) return;
    const n = GIFTS[k]!, was = this.s.favour, owed = this.s.owed; this.s.gave = day; this.s.owed = Math.max(0, owed - n); this.s.favour = Math.min(9, was + Math.max(0, n - owed)); this.save();
    sfx("harp", { vol: 0.6 });
    if (owed) c.say(this.s.owed ? "🌿 The gift is gone when you look again. The thorns stay shut" : "🌿 The gift is gone when you look again, and the thorns let go. You're forgiven", 3.4);
    else if (was < BOW_AT && this.s.favour >= BOW_AT) c.say("🏹 “Come and see the bow maker,” says a voice, “if you can do it quietly”", 3.6);
    else if (was < CLOAK_AT && this.s.favour >= CLOAK_AT) c.say("⟦cloak⟧ “The weaver has something to show you,” says a voice at your shoulder", 3.6);
    else if (was >= CLOAK_AT) { c.give("Angelica", 1); c.say("🌿 You look away, and there's a stem of angelica where your gift was", 3.4); }
    else c.say("🌿 You look away for a moment, and the gift is gone", 3);
  }
  /** what the elves make of you: known only to somebody who has found them */
  road(): Road | null {
    if (!this.s.found) return null;
    const F = this.s.favour, at = F >= CLOAK_AT ? 2 : F >= BOW_AT ? 1 : 0, next = [BOW_AT, CLOAK_AT][at], from = [0, BOW_AT][at] ?? 0, names = ["A quiet stranger", "Known to the elves", "A friend of the elves"], O = this.s.owed, n = (next ?? 0) - F;
    return { id: "elves", group: "Your name", icon: "🌿", title: "The elves' grove", rank: names[at]!, at, of: 2, share: next ? Math.min(1, (F - from) / (next - from)) : 1, left: O ? `${O} more gift${O > 1 ? "s" : ""} to make good the tree you felled` : next ? `${n} more gift${n > 1 ? "s" : ""} to “${names[at + 1]}”` : "They couldn't be fonder of you",
      how: ["Leave a gift on the stone outside, one a day: honey, milk, bread or an apple. Honey cake and wine count twice", "Never fell a tree near the grove, or the thorns stay shut"],
      stops: stopsOf(at, names.map((name, i) => ({ name, need: i ? `${[0, BOW_AT, CLOAK_AT][i]} gifts` : "Find the grove", gives: [["Pick Baldr's brow and angelica, if you go softly"], ["The bow maker lets you make an elf bow at his bench"], ["The weaver lets you make an elf cloak at her loom", "They leave you angelica for every gift"]][i]! }))) };
  }
  giftRows(c: PlaceCtx): Row[] {
    const done = this.s.gave === Math.floor(c.clock().day), none = { btn: "", ok: false, go: () => {} }, F = this.s.favour;
    const how = this.s.owed ? `You cut down one of their trees. ${this.s.owed} more ${this.s.owed > 1 ? "gifts" : "gift"} to make it good` : F < BOW_AT ? `${BOW_AT - F} more before the bow maker will work with you` : F < CLOAK_AT ? `${CLOAK_AT - F} more before the weaver will` : "They know you well. They always leave something in return";
    return [{ icon: "🌿", name: done ? "Come back tomorrow" : "One gift a day", sub: how, ...none },
      ...Object.entries(GIFTS).map(([k, n]) => { const has = Math.floor(c.bag[k] ?? 0); return { icon: c.icon(k), name: label(k), sub: `${n > 1 ? "Counts as two · " : ""}you have ${has}`, btn: has && !done ? "Leave one" : "", ok: has > 0 && !done, go: () => this.give(c, k) }; }).sort((a, b) => (b.ok ? 1 : 0) - (a.ok ? 1 : 0))];
  }
}

const BOWYER_SAYS = ["“Ash for the belly, antler for the tips. Not yew. Yew remembers too much.”", "“You breathe very loudly, all of you. It's all right. You get used to it.”", "“Baldr used to come and sit there. He never bent a bow in his life. He just liked the shavings.”", "“A miss should cost you an arrow, and nothing else. That's the whole of the art.”"];
const WEAVER_SAYS = ["“It isn't magic. It's a very close weave, and no buttons.”", "“The grey is moss, the green is patience.”", "“After the great fight the world grew back greener. Somebody had to match the colour.”", "“Walk on the outside of your foot. The cloak can only do half.”"];
const SLEEPY = ["“Shh. She's only just gone off,” says a voice, about nobody you can see", "“Lie down if you like. Nothing with teeth comes here.”"];

export function elvenGrove() {
  const at = (o: Post) => ({ x: o.x, y: LEVEL, z: o.z, yaw: o.yaw }), grove = new Grove(), nobody = "🌿 Nobody here, and the lamp is out. Keep quiet a while";
  const [bx, bz] = within(HARP, 0, 0.7), say = (l: readonly string[]) => (c: PlaceCtx) => c.say(l[Math.floor(c.clock().day * 24 + c.clock().hour) % l.length]!, 3.4);
  const list: Place[] = [
    wellPlace("spring", SPRING.x, LEVEL, SPRING.z),
    daily("harp-rest", bx, LEVEL, bz, 1.8, "🎵", "Sit and listen", (c) => { sfx("harp"); c.rest(6); c.say(grove.here ? "🎵 Someone plays, and you'd swear it was the leaves. You feel wonderful" : "🎵 The wind finds a few notes in it. You feel better for them", 3); }),
    ...MOSS_BEDS.map((b, i) => bedPlace(`moss-bed-${i}`, b, LEVEL + 0.02, SLEEPER.yaw, (x, z) => within(SLEEPER, x, z), { cost: 0, hungry: "Too hungry to sleep. There must be something in your pack", label: "Sleep on the moss", ok: () => (grove.here ? null : nobody) })),
  ];
  // (the spring is wider than a well)
  list[0] = { ...list[0]!, near: (x, y, z) => Math.hypot(x - SPRING.x, z - SPRING.z) < 3.1 && Math.abs(y - LEVEL) < 1.6 };
  const places = new Places("grove", list), stand = (id: string, c: PlaceCtx) => list.find((l) => l.id === id)?.acts(c, places.of(id)).slice(-1)[0];
  const use = (id: string, icon: string, o: Post & { y: number }, r: number, lab: string, go: (c: PlaceCtx) => void, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, ...o, r, use: (c) => ({ label: lab, go: () => go(c) }), ...more });
  /** a craftsman's bench: his to say who works at it */
  const bench = (b: Bench, title: string, need: number, who: string, talk: readonly string[]) => (c: PlaceCtx) => {
    if (!grove.here) { c.say(nobody, 2.4); return; }
    sfx("harp", { vol: 0.35 });
    c.panel(title, () => { const F = grove.favour, line = talk[Math.floor(c.clock().day) % talk.length]!; return [{ icon: "🌿", name: who, sub: line, btn: "", ok: false, go: () => {} }, ...(F >= need ? makeRows(c, b) : [{ icon: "🎁", name: `“Not yet,” says the ${who.toLowerCase()}`, sub: `Leave ${need - F} more ${need - F > 1 ? "gifts" : "gift"} on the stone outside: honey, milk, bread or apples, one a day`, btn: "", ok: false, go: () => {} }])]; });
  };
  const atBow = bench("bower", "🏹 The bow maker", BOW_AT, "Bow maker", BOWYER_SAYS), atLoom = bench("loom", "🧶 The weaver", CLOAK_AT, "Weaver", WEAVER_SAYS);
  const plants: Shown[] = BEDS.flatMap((o, i) => ROWS.map(([x, kind]): Shown => ({ id: `${kind}-${i}-${x}`, ...stood(at(o), x, 0.13, 0, x + i), ...(kind === "brow" ? { icon: "⟦brow⟧", name: "Baldr's brow", item: "Baldr's brow", tris: brow(), r: 0.3, up: 0.3, said: "🌼 Baldr's brow, whiter than anything. It heals: eat it, or make a salve with honey" } : { icon: "⟦angelica⟧", name: "angelica", item: "Angelica", tris: angelica(), r: 0.3, up: 0.7, said: "🌿 Angelica. Chew it when you're tired: it wakes you up" }), reach: 2.2 })));
  const show = new OnShow("grove", [
    ...plants,
    use("shave", "🏹", stood(at(BOWYER), SHAVE.x, SHAVE.y, SHAVE.z), 0.5, "Bow maker", atBow, { reach: 2.4 }),
    ...([-0.4, 0.4] as const).map((x, i): Shown => ({ ...armed(`rack-${i}`, "elf-bow", stood(at(BOWYER), RACK.x + x, RACK.y, RACK.z + 0.2, i ? 0.05 : -0.05), "lies"), owned: undefined, price: undefined, r: 0.45, use: (c) => ({ label: "Draw one of the bows", go: () => { if (!grove.here) { c.say(nobody, 2.4); return; } sfx("loose", { vol: 0.5 }); c.say(c.has?.("elf-bow") ? "🏹 Sister to yours. She draws a shade left" : "🏹 It draws like breathing. “Make your own,” says a voice", 2.6); } }) })),
    use("loom", "🧶", stood(at(WEAVER), LOOM.x, LOOM.y, LOOM.z), 0.6, "Weaver", atLoom, { reach: 2.4 }),
    { ...armed("peg", "elf-cloak", stood(at(WEAVER), CLOAK_PEG.x, CLOAK_PEG.y - 0.35, CLOAK_PEG.z + 0.02, -0.7), "lies"), owned: undefined, price: undefined, r: 0.45, up: 0.1, use: (c) => ({ label: "Feel the cloak", go: () => { sfx("rustle", { vol: 0.3 }); c.say("🧥 You shake it, and it makes no sound at all", 2.4); } }) },
    use("whisper", "🌙", stood(at(SLEEPER), 0, 1.6, -1.6), 0.5, "Listen", (c) => (grove.here ? say(SLEEPY)(c) : c.say(nobody, 2.4)), { last: true, reach: 2.6 }),
    use("harp", "🎵", stood(at(HARP), 0, STRINGS.y, 0), 0.5, "Touch the strings", (c) => { sfx("harp"); c.say("🎵 It's in tune. It has been in tune for four hundred years", 2.4); }, { last: true }),
    use("gifts", "🎁", stood(at(STONE), 0, HOLLOW.y, 0), 0.5, "Leave a gift", (c) => c.panel("🎁 The stone by the thorns", () => grove.giftRows(c)), { reach: 2.4 }),
    tapFor("tap-spring", SPRING.x, LEVEL + 0.4, SPRING.z, 1.7, (c) => stand("spring", c)),
  ]);
  return { grove, extras: (): Extra[] => [grove, places, show, show.mark] };
}
