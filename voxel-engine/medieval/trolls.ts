/**
 * The trolls of the crags (crags.ts is the place, troll-model.ts what they look like): Mossback, who wants a toll; Longshanks,
 * who is all arms and nose; and Cragjaw, who is half rock already. They are out from dusk to sunrise and never leave the crags.
 *
 * There are four ways past them, and none is the only one:
 *  - Pay: coins or food in the hollow of the toll stone, by day even, or into a troll's hand. Then they let everyone be till sunrise.
 *  - Trick: a riddle keeps a troll thinking for the best part of an hour, and three right in a row win a thing from the hoard. A cheese
 *    wrung out like a stone shames one into wringing a real one, which hurts. Food thrown to one keeps it busy as long as it lasts.
 *  - Fight: a troll says what it will do long before it does it (`BLOWS`), and it hurts: roll or walk clear, a shield only takes half.
 *  - Hold out: whoever is still away from the den when the sun comes up turns to stone, from the feet up, and stays there for good.
 *    One that is quarrelling, eating or thinking forgets the time.
 *
 * A stone troll has a heartstone in it, for whoever has a pick; one beaten in a fight leaves its hide. Its place in the den is
 * taken after `BACK` days. Beside their fire are the hoard, the bones and a cauldron, all of use to anybody who gets that far.
 *
 * Playing together, whoever of those near the crags has the lowest seat keeps the trolls (`keeper`) and tells the others where they are;
 * what somebody else does to one goes to the keeper. What is owed, who is stone and what has been taken is everyone's (`tell`).
 */
import { setting } from "../game/setting";
import { nums } from "../game/nums";
import { put } from "../game/models";
import { sfx } from "../game/audio";
import { buzz } from "../game/haptics";
import { FOOD } from "../game/items";
import { label } from "../game/cook";
import { priceOf } from "../game/economy";
import { SUNRISE, SUNSET, sky } from "../farm/sky";
import { Sight } from "../farm/sight";
import type { NetPart } from "../farm/scene";
import type { Extra, ExtraCtx, Quarry } from "../game/layout";
import type { Foe } from "../game/fight";
import type { Hit } from "../game/arms";
import type { Marks, Place, PlaceAct, PlaceCtx, Row } from "../game/places";
import { Tris, rng } from "../farm/farm-scene";
import { mm, rx, ry, standing, type Frame } from "../island/chain/beasts";
import { CRAG, boulder } from "./giant";
import { BONES_AT, DEN, DOOR, FLOOR, HOARD_AT, HOME, TOLL, TROLL_LAND, WARNING, WAY, doorStone } from "./crags";
import { inOwn, within } from "./plan";
import type { Fallen } from "./dead";
import { TALL, TROLL_IDS, blend, drawTroll, stand, trollRoom, type Pose, type TrollId } from "./troll-model";

export const HIDE = "Troll hide", HEART = "Heartstone", CHEESE = "Goat's cheese";
/** what the toll is; how long a place in the den stands empty (days); how many stone trolls the crags remember */
export const OWED = 20, BACK = 4, REMEMBERED = 12;
/** they are off home this long before sunrise (h), at a brisk walk */
const EARLY = 1.4;
type Spec = { name: string; icon: string; walk: number; run: number; /** how much it takes (a bear: 4) */ tough: number; /** the share of an arrow's harm in its body */ skin: number;
  /** a blow: the hearts it takes, how far it reaches (m), how long it is drawn back (s) */ harm: number; reach: number; wind: number; /** where it stands about at night (points of WAY, from, to) */ beat: readonly [number, number]; growl: number };
export const TROLLS: Record<TrollId, Spec> = {
  mossback: { name: "Mossback", icon: "🧌", walk: 1.25, run: 3.3, tough: 14, skin: 0.55, harm: 1.15, reach: 3.1, wind: 1.05, beat: [8, 8], growl: 0.55 },
  longshanks: { name: "Longshanks", icon: "🧌", walk: 1.6, run: 4.7, tough: 10, skin: 0.8, harm: 0.8, reach: 3.7, wind: 0.8, beat: [9, 11], growl: 0.8 },
  cragjaw: { name: "Cragjaw", icon: "🧌", walk: 1.1, run: 3.5, tough: 18, skin: 0.3, harm: 1.35, reach: 2.9, wind: 1.15, beat: [1, 6], growl: 0.45 },
};
type BlowKind = "slam" | "sweep" | "throw";
/** what each of its blows is: how much longer it is drawn back than its own `wind`, and how long it takes to be ready again (s) */
const BLOWS: Record<BlowKind, { more: number; after: number }> = { slam: { more: 1, after: 1.5 }, sweep: { more: 0.8, after: 1.1 }, throw: { more: 1.1, after: 1.6 } };
/** how near it notices somebody (m): on their feet, crouched, crouched behind it; how near it stops to talk, and hears an answer; how long it waits for one (s); how far it follows (m) */
const SEES = { up: 30, low: 9, behind: 4 }, TALKS = 4.6, HEARS = 7.5, WAITS = 24, FOLLOWS = 70;
/** how much nearer a quiet cloak lets you come (as with the beasts, wildlife.ts) */
const faint = (p: { hush: number }) => (1 + p.hush) / 2;
/** how long a right answer, a wrung stone, a meal keep it (s); an hour is 75 s */
const PONDERS = 62, SORE = 40, EATS = (food: string) => Math.min(60, 16 + (FOOD[food] ?? 10) * 0.55);
const SEEN = 230, ROOM = 0.8, STONING = 3.2, GONE_BY = 700;

type Mood = "in" | "roam" | "come" | "wait" | "angry" | "busy" | "sore" | "dead" | "stoning";
const MOODS: readonly Mood[] = ["in", "roam", "come", "wait", "angry", "busy", "sore", "dead", "stoning"], KINDS: readonly BlowKind[] = ["slam", "sweep", "throw"];
type Person = { seat: number; x: number; y: number; z: number; v: number; safe: boolean; low: boolean; /** the share of their steps' sound that gets out (a quiet cloak) */ hush: number };
export type Troll = { i: number; id: TrollId; x: number; y: number; z: number; yaw: number; v: number; mood: Mood; /** in this mood so long, and for so long yet (s) */ t: number; left: number; ph: number; hurt: number;
  /** harm taken since it last staggered; reeling so long yet; whom it is after; its blow and how far on; ready for another in; not got nearer for so long */
  sway: number; stun: number; at: number; blow: BlowKind | null; bt: number; rest: number; stuck: number; near: number; goal: readonly [number, number]; pose: Pose; /** its hide has been taken */ bare: boolean;
  /** (kept elsewhere) where it was last heard to be */ heard?: readonly [number, number, number] };
/** one turned to stone: which, where, how it stood, what has been knocked out of it */
export type Stone = { i: number; x: number; z: number; yaw: number; s: number; got: number };
/** two who stayed out too long before your time */
const OLD: readonly Stone[] = [{ i: 1, x: -1288, z: 984, yaw: 1.2, s: 1, got: 0 }, { i: 2, x: -1353.5, z: 952, yaw: 0.3, s: 0, got: 0 }];
const keyOf = (o: Stone) => `${Math.round(o.x)},${Math.round(o.z)}`;

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), turnTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), rnd = Math.random;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), cm = (v: number) => Math.round(v * 100) / 100;
/** is it their time? and which night it is, or the one coming (its first evening's day) */
export const dark = (hour: number) => hour >= SUNSET || hour < SUNRISE;
export const nightOf = (c: { day: number; hour: number }) => Math.floor(c.day) - (c.hour < SUNRISE ? 1 : 0);

/** what a troll asks and is asked: three answers, the first of them right (they are shuffled) */
const RIDDLES: readonly (readonly [string, string, string, string])[] = [
  ["What gets bigger the more you take out of it?", "A hole", "A purse", "A pot of stew"], ["What has a bed and never sleeps in it?", "A river", "A troll", "A widower"], ["What runs all day round the field and never moves?", "A fence", "A dog", "The farmer's wife"],
  ["What has teeth and cannot bite?", "A comb", "An old troll", "A goose"], ["What goes up the hill and down the hill and stands still?", "The road", "A goat", "The wind"], ["Feed it and it lives, give it a drink and it dies. What is it?", "Fire", "A fish", "Your horse"],
  ["What comes down and never goes up?", "Rain", "Smoke", "A ladder"], ["The one who makes it sells it, the one who buys it never uses it. What is it?", "A coffin", "A cheese", "A bell"], ["What do you break by saying its name?", "Silence", "A plate", "A promise"],
  ["What has a neck and no head?", "A bottle", "A swan", "A fool"], ["What follows you all day and leaves you at dusk?", "Your shadow", "Your hunger", "A tax man"], ["What gets wet the more it dries?", "A towel", "A herring", "Hay"],
];
/** what lies on top of the hoard: one thing of three to take, by the night */
const HOARD: readonly (readonly [string, number])[] = [["coins", 60], ["Iron", 4], ["Spices", 2], ["Cloth", 2], ["Leather", 3], ["Wine", 3], ["Candles", 5], ["coins", 75], ["Rope", 4]];

/** how one that has turned to stone was standing: an arm over its eyes; a fist shaken; bent under the light */
function stony(id: TrollId, s: number): Pose {
  const p = stand(id);
  if (s % 3 === 0) return { ...p, armL: 2.3, elbowL: 1.5, outL: 0.1, nod: 0.25, twist: -0.3, jaw: 0.35, legL: 0.4, kneeL: 0.35, legR: -0.2 };
  if (s % 3 === 1) return { ...p, armR: 2.2, elbowR: 0.9, lean: p.lean - 0.25, nod: -0.3, jaw: 0.5, legL: 0.3, kneeL: 0.3 };
  return { ...p, lean: p.lean + 0.35, drop: 0.12, armL: 0.7, armR: 0.3, look: 0.5, jaw: 0.2, legL: 0.5, kneeL: 0.7, legR: -0.15, kneeR: 0.4 };
}

/** those that are stone, and the door of the den: they only change now and then, so they are a mesh of their own */
export class StoneTrolls implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; private drawn = "";
  constructor(private of: Trolls, private heightAt: (x: number, z: number) => number) {}
  update(_dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player, list = this.of.stones.filter((o) => apart(o, p) < GONE_BY), plain = (o: Stone) => (apart(o, p) < 35 ? 0 : apart(o, p) < 90 ? 1 : 2);
    const roll = Math.round(this.of.door * 60) / 60, by = apart(DEN, p) < 260, key = `${list.map((o) => `${keyOf(o)}:${plain(o)}`).join(" ")}|${by ? roll : ""}`;
    if (key === this.drawn) return;
    this.drawn = key; const out: number[] = [], all = new Float32Array(list.reduce((n, o) => n + trollRoom(TROLL_IDS[o.i]!), 0) + (by ? ((DOOR_STONE ??= doorStone()).length / 6) * 7 : 0)); let n = 0;
    for (const o of list) { const id = TROLL_IDS[o.i]!; n = drawTroll(all, n, id, stony(id, o.s), standing(o.x, this.heightAt(o.x, o.z) - 0.05, o.z, o.yaw), { stone: 1, plain: plain(o) }); }
    if (by) {
      // (rolling, it turns as far as it goes)
      const lx = DOOR.open * roll, [x, z] = within(DEN, lx, DOOR.z), a = -lx / DOOR.r, ca = Math.cos(a), sa = Math.sin(a), cy = Math.cos(DEN.yaw), sy = Math.sin(DEN.yaw), m = (DOOR_STONE ??= doorStone());
      for (let i = 0; i < m.length; i += 6) { const X = m[i]! * ca - m[i + 1]! * sa, Y = m[i]! * sa + m[i + 1]! * ca, Z = m[i + 2]!; out.push(x + X * cy + Z * sy, FLOOR + DOOR.r * 0.97 + Y, z - X * sy + Z * cy, m[i + 3]!, m[i + 4]!, m[i + 5]!, 41); }
    }
    all.set(out, n); this.mesh = all.subarray(0, n + out.length) as Float32Array; this.v++;
  }
  /** you walk round them, and can't walk through the door while it is shut */
  topAt(x: number, y: number, z: number) {
    for (const o of this.of.stones) if (Math.abs(o.x - x) < 1.1 && Math.hypot(o.x - x, o.z - z) < 0.85) { const g = this.heightAt(o.x, o.z), top = g + TALL[TROLL_IDS[o.i]!] - 0.3; if (y < top) return top; }
    const [a, b] = inOwn(DEN, x, z); if (Math.abs(b - DOOR.z) < DOOR.thick / 2 && Math.abs(a - DOOR.open * this.of.door) < DOOR.r - 0.1 && y < FLOOR + 5.6) return FLOOR + 5.8;
    return null;
  }
}
let DOOR_STONE: number[] | null = null;

export class Trolls implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private buf = new Float32Array(0); private sight = new Sight();
  readonly all: Troll[] = TROLL_IDS.map((id, i) => ({ i, id, x: DEN.x, y: FLOOR, z: DEN.z, yaw: DEN.yaw, v: 0, mood: "in", t: 0, left: 0, ph: i * 2, hurt: 0, sway: 0, stun: 0, at: -1, blow: null, bt: 0, rest: 0, stuck: 0, near: 99, goal: WAY[HOME]!, pose: stand(id), bare: false }));
  private rocks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; harm: number; from: string; mine: boolean }[] = [];
  private you: Person = { seat: 0, x: 0, y: 0, z: 0, v: 0, safe: true, low: false, hush: 1 }; private folk: Person[] = [this.you];
  /** how far the den's stone is rolled back (0: shut) */
  door = 0;
  private here = false; private was = false; private ctx: ExtraCtx | null = null; private tellT = 0; private warned = -9; private t = 0; private blowT = 0;
  /** everyone's, and kept: the night the toll is paid for, who is away till when, who is stone, what was knocked out of the old two, and by the night (or day) what has been taken */
  private paid = -9; private away: Record<string, number> = {}; private stone: Stone[] = []; private got: Record<string, number> = {}; private took: Record<string, number> = {};
  private asked: { i: number; q: number; won: number; order: number[] } | null = null;
  private readonly key = `${setting.save}island-trolls-1`;
  constructor(private heightAt: (x: number, z: number) => number, /** a troll was got the better of */ private beaten: (c: ExtraCtx) => void = () => {}) {
    try { this.hearAll(JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* the first night */ }
  }
  /** what is drawn and walked round apart from the trolls themselves */
  /** what each hits with, and whether it lies where it fell (spoils.ts) */
  get fallen(): Fallen[] { return this.all.map((a) => ({ key: `troll-${a.id}`, weapon: ({ mossback: "troll-club", longshanks: "oar-scythe", cragjaw: "boulder-club" } as const)[a.id], down: a.mood === "dead", up: false, home: false, x: a.x, y: a.y, z: a.z, yaw: a.yaw })); }
  split(): Extra[] { return [this, new StoneTrolls(this, this.heightAt)]; }
  get stones(): readonly Stone[] { return [...OLD, ...this.stone]; }
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.tellAll())); } catch { /* private mode */ } }
  private tellAll() { return { paid: this.paid, away: this.away, stone: this.stone, got: this.got, took: this.took }; }
  private hearAll(m: Record<string, any>) {
    if (Number.isFinite(m.paid)) this.paid = m.paid;
    for (const k of ["away", "got", "took"] as const) if (m[k] && typeof m[k] === "object") this[k] = nums(m[k]);
    if (Array.isArray(m.stone)) this.stone = m.stone.filter((o: any) => o && [o.i, o.x, o.z, o.yaw, o.s, o.got].every(Number.isFinite) && TROLL_IDS[o.i] && apart(o, TROLL_LAND) < TROLL_LAND.r + 5).slice(-REMEMBERED).map(({ i, x, z, yaw, s, got }: Stone) => ({ i, x, z, yaw, s, got }));
  }

  // ── the ground ──
  /** can one stand here: in the crags, not on a cliff, and in the den clear of its stones and its fire */
  ok(x: number, z: number) {
    if (Math.hypot(x - TROLL_LAND.x, z - TROLL_LAND.z) > TROLL_LAND.r) return false;
    const [a, b] = inOwn(DEN, x, z), A = Math.abs(a);
    if (A < DEN.hx + 1.4 && b > -DEN.hz - 1 && b < DEN.hz + 1.3) return (b > 6 && A < 1.7) || (A < 5 && b > -6.6 && b <= 6 && Math.hypot(a, b) > 1.8 && !(Math.abs(A - 2.7) < 1.3 && Math.abs(Math.abs(b) - 2.67) < 1.3));
    const h = this.heightAt(x, z); if (h < 0.6 || apart({ x, z }, TOLL) < 1.9) return false;
    return Math.hypot(this.heightAt(x + 1.2, z) - this.heightAt(x - 1.2, z), this.heightAt(x, z + 1.2) - this.heightAt(x, z - 1.2)) / 2.4 < 1.15;
  }
  private clear(a: { x: number; z: number }, x: number, z: number) { const d = Math.hypot(x - a.x, z - a.z), n = Math.ceil(d / 1.3); for (let k = 1; k <= n; k++) if (!this.ok(a.x + ((x - a.x) * k) / n, a.z + ((z - a.z) * k) / n)) return false; return true; }
  /** the next point on the way to a place: straight there, or by the track through the gorge (null: there is no way) */
  private way(a: Troll, x: number, z: number): readonly [number, number] | null {
    if (this.clear(a, x, z)) return [x, z];
    const [, b] = inOwn(DEN, a.x, a.z); if (this.inDen(a.x, a.z)) return b > 5.2 ? WAY[HOME]! : within(DEN, Math.sign(inOwn(DEN, a.x, a.z)[0] || 1) * 0.6, 5.8);
    const seen = (o: { x: number; z: number }) => { let best = -1, bd = 60; WAY.forEach((p, i) => { const d = Math.hypot(p[0] - o.x, p[1] - o.z); if (d < bd && this.clear(o, p[0], p[1])) { bd = d; best = i; } }); return best; };
    const home = this.inDen(x, z), i = seen(a), j = home ? HOME : seen({ x, z }); if (i < 0) { let k = 0; WAY.forEach((p, q) => { if (Math.hypot(p[0] - a.x, p[1] - a.z) < Math.hypot(WAY[k]![0] - a.x, WAY[k]![1] - a.z)) k = q; }); return WAY[k]!; }
    if (j < 0) return null;
    if (i === j) return Math.hypot(WAY[i]![0] - a.x, WAY[i]![1] - a.z) < 2 ? (home ? within(DEN, 0, 7.4) : null) : WAY[i]!;
    const k = i + Math.sign(j - i); return this.clear(a, WAY[k]![0], WAY[k]![1]) ? WAY[k]! : WAY[i]!;
  }
  private inDen(x: number, z: number) { const [a, b] = inOwn(DEN, x, z); return Math.abs(a) < DEN.hx && b > -DEN.hz && b < DEN.hz + 0.6; }

  // ── who keeps them ──
  private mindful(p: { x: number; z: number }) { return apart(p, TROLL_LAND) < TROLL_LAND.r + 120; }
  private get keeper() { let s = Infinity; for (const p of this.folk) if (this.mindful(p)) s = Math.min(s, p.seat); return s; }
  private get mine() { return this.keeper === this.you.seat; }
  private person(seat: number) { return this.folk.find((p) => p.seat === seat); }
  private people(c: ExtraCtx, dt: number) {
    const P = c.host.player, Y = this.you, v = dt > 0 ? Math.hypot(P.x - Y.x, P.z - Y.z) / dt : 0;
    Object.assign(Y, { v: Y.v + ((v < 14 ? v : 0) - Y.v) * Math.min(1, dt * 6), x: P.x, y: P.footY, z: P.z, low: P.low, hush: c.hush?.() ?? 1, safe: c.seated || P.swimming || !!c.away?.(), seat: c.seat?.() ?? 0 });
    this.folk = [Y, ...(c.friends?.() ?? []).map((f): Person => { const p = this.folk.find((o) => o !== Y && o.seat === f.seat), w = p && dt > 0 ? Math.hypot(f.x - p.x, f.z - p.z) / dt : 0; return { seat: f.seat, x: f.x, y: f.y, z: f.z, v: p ? p.v + ((w < 14 ? w : 0) - p.v) * Math.min(1, dt * 6) : 0, safe: f.safe, low: !!f.low, hush: f.hush ?? 1 }; })];
  }
  private quiet(c = this.ctx) { return !!c && this.paid === nightOf(c.clock()); }

  // ── one night ──
  update(dt: number, t: number, c: ExtraCtx) {
    dt = Math.min(dt, 0.25); this.t = t; this.ctx = c; this.blowT = Math.max(0, this.blowT - dt); this.people(c, dt);
    const night = dark(sky.hour), near = this.mindful(this.you);
    this.door += clamp((night ? 1 : 0) - this.door, -dt / 3, dt / 3); if (!near) this.door = night ? 1 : 0;
    if (!near) { if (this.here || this.mesh.length) { this.here = false; this.rocks = []; this.mesh = new Float32Array(0); this.v++; for (const a of this.all) this.send(a, "in"); } this.was = night; return; }
    if (!this.here) { this.here = true; this.was = night; if (this.mine) for (const a of this.all) this.start(a, night); }
    const day = Math.floor(c.clock().day);
    if (this.mine) {
      for (const a of this.all) {
        if (night && a.mood === "in" && !(this.away[a.id]! > day) && this.door > 0.95) { a.t += dt; if (a.t > a.i * 7) this.out(a); }
        else if (this.was && !night && a.mood !== "in" && a.mood !== "stoning" && a.mood !== "dead") { if (this.inDen(a.x, a.z)) this.send(a, "in"); else this.sun(a); }
        if (a.mood !== "in") this.live(a, dt, c);
      }
      this.tellFriends(dt);
    } else for (const a of this.all) this.trail(a, dt);
    this.was = night; this.fly(dt, c); this.draw(c);
    if (night && this.warned !== nightOf(c.clock()) && this.all.some((a) => a.mood !== "in" && a.mood !== "dead" && apart(a, this.you) < 60)) { this.warned = nightOf(c.clock()); c.say(this.quiet() ? "🧌 The toll is paid. They let you be tonight" : "🧌 Trolls. Pay them, trick them, fight them, or keep one busy till the sun comes up", 4.2); }
  }
  /** where it is when somebody first comes near: out on its beat by night, or shut in the den */
  private start(a: Troll, night: boolean) {
    const c = this.ctx!; if (!night || this.away[a.id]! > Math.floor(c.clock().day) || (sky.hour < SUNRISE && sky.hour > SUNRISE - EARLY)) { this.send(a, "in"); return; }
    this.out(a); const [p, q] = TROLLS[a.id].beat, w = WAY[p + Math.floor(rnd() * (q - p + 1))]!; a.x = w[0]; a.z = w[1]; if (a.id === "mossback") { a.x = TOLL.x + 1; a.z = TOLL.z + 3.4; } a.y = this.heightAt(a.x, a.z); a.yaw = rnd() * 6.3;
  }
  private out(a: Troll) { const p = within(DEN, [0, -3.6, 3.6][a.i]!, 4.6); Object.assign(a, { x: p[0], y: FLOOR, z: p[1], yaw: DEN.yaw, hurt: 0, sway: 0, stun: 0, blow: null, rest: 1, stuck: 0, bare: false }); this.send(a, "roam"); a.goal = WAY[TROLLS[a.id].beat[0]]!; }
  private send(a: Troll, mood: Mood, left = 0) { a.mood = mood; a.t = 0; a.left = left; if (mood !== "angry") { a.blow = null; a.stuck = 0; } if (mood === "in") { a.v = 0; a.t = 0; } }
  /** the sun is on it */
  private sun(a: Troll) { this.send(a, "stoning"); a.v = 0; this.net.post?.({ k: "sun", i: a.i }); this.lit(a); }
  private lit(a: Troll) { if (apart(a, this.you) > 90) return; sfx("growl", { vol: 0.9, rate: 0.4 }); buzz([40, 60, 40, 60, 90]); this.ctx?.say(`🌅 The sun is up, and ${TROLLS[a.id].name} is turning to stone!`, 4); }

  private live(a: Troll, dt: number, c: ExtraCtx) {
    const S = TROLLS[a.id], hour = sky.hour, late = hour < SUNRISE && hour > SUNRISE - EARLY; a.t += dt; a.rest -= dt; a.stun -= dt; a.sway = Math.max(0, a.sway - dt * 0.35);
    if (a.mood === "dead") { a.v = 0; if (a.t > 600 || !dark(hour)) this.send(a, "in"); return; }
    if (a.mood === "stoning") { a.v = 0; if (a.t >= STONING) this.petrify(a, c); return; }
    let to: readonly [number, number] | null = null, pace = S.walk, face: { x: number; z: number } | null = null;
    // the nearest it could mind
    let who: Person | null = null, off = Infinity; for (const p of this.folk) { const d = apart(p, a); if (!p.safe && d < off && apart(p, TROLL_LAND) < TROLL_LAND.r + 8) { who = p; off = d; } }
    if (a.mood === "busy" || a.mood === "sore") { a.v *= 1 - Math.min(1, dt * 5); if ((a.left -= dt) <= 0) { if (late) this.send(a, "roam"); else this.send(a, this.quiet() || !who || off > HEARS * 2 ? "roam" : "wait", WAITS); } }
    else if (a.mood === "angry") {
      const p = this.person(a.at); if (!p || p.safe || apart(p, a) > FOLLOWS || apart(p, TROLL_LAND) > TROLL_LAND.r + 8) { if ((a.left += dt) > (p?.safe && apart(p, a) < 12 ? 6 : 2)) this.send(a, "roam"); a.v *= 0.9; }
      else { a.left = 0; this.fight(a, p, dt, c); const d = apart(p, a); face = p; if (!a.blow && a.stun <= 0 && d > S.reach * 0.72) { to = this.way(a, p.x, p.z); pace = S.run; if (!to) a.stuck += dt * 2; } if (d < a.near - 0.4) { a.near = d; a.stuck = 0; } else { a.near = Math.max(a.near - dt * 0.1, d < 6 ? 99 : a.near); a.stuck += dt; } }
    } else {
      if (who && !this.quiet() && !late && a.mood === "roam") { const back = Math.abs(turnTo(Math.atan2(who.x - a.x, who.z - a.z), a.yaw)) > 1.8, far = (who.low ? (back ? SEES.behind : SEES.low) : SEES.up) * faint(who); if (off < far && Math.abs(who.y - a.y) < 14 && !this.all.some((o) => o !== a && (o.mood === "come" || o.mood === "wait" || o.mood === "busy") && o.at === who!.seat)) { a.at = who.seat; this.send(a, "come"); this.roar(a, 0.7); } }
      if (a.mood === "come" || a.mood === "wait") {
        const p = this.person(a.at), d = p ? apart(p, a) : 999; face = p ?? null;
        if (!p || this.quiet() || late || d > 48 || (p.safe && d > HEARS)) this.send(a, "roam");
        else if (a.mood === "come") { if (d < TALKS) { this.send(a, "wait", WAITS); if (p === this.you) this.demand(a); else this.net.post?.({ k: "asks", to: p.seat, i: a.i }); } else { to = this.way(a, p.x, p.z); pace = S.walk * 1.7; if (!to && a.t > 6) this.send(a, "roam"); } }
        else { if (!p.safe) a.left -= dt; if (d > TALKS + 1.5) { to = this.way(a, p.x, p.z); pace = S.walk * 1.5; } if (a.left <= 0 || d > 26) this.rage(a, p, a.left <= 0 ? "I have waited long enough" : "It runs! Then I run"); }
      }
      if (a.mood === "roam") {
        if (late) { a.goal = within(DEN, 0, 5.4); pace = 2.3; if (this.inDen(a.x, a.z) && inOwn(DEN, a.x, a.z)[1] < 6.2) { this.send(a, "in"); return; } }
        else if (Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z) < 2.2) { a.left -= dt; if (a.left <= 0) { const [p, q] = S.beat, w = WAY[p + Math.floor(rnd() * (q - p + 1))]!; for (let k = 0; k < 6; k++) { const x = w[0] + (rnd() - 0.5) * 12, z = w[1] + (rnd() - 0.5) * 12; if (this.ok(x, z)) { a.goal = [x, z]; break; } } a.left = 5 + rnd() * 9; } }
        if (Math.hypot(a.goal[0] - a.x, a.goal[1] - a.z) > 1.4) to = this.way(a, a.goal[0], a.goal[1]) ?? null;
      }
    }
    this.walk(a, to, pace, face, dt);
  }
  private walk(a: Troll, to: readonly [number, number] | null, pace: number, face: { x: number; z: number } | null, dt: number) {
    let want = 0;
    if (to && a.stun <= 0 && !a.blow) { const d = Math.hypot(to[0] - a.x, to[1] - a.z), turn = turnTo(Math.atan2(to[0] - a.x, to[1] - a.z), a.yaw); a.yaw += clamp(turn * 3.4, -2.6, 2.6) * dt; want = Math.min(pace, 0.4 + d) * clamp(1.25 - Math.abs(turn) * 0.8, 0.05, 1); }
    else if (face && a.stun <= 0 && (!a.blow || a.bt < 0.45)) a.yaw += clamp(turnTo(Math.atan2(face.x - a.x, face.z - a.z), a.yaw) * 3, -1.7, 1.7) * dt;
    a.v += (want - a.v) * Math.min(1, dt * 3.5); if (a.v < 0.02) a.v = 0;
    if (a.v) {
      let x = a.x + Math.sin(a.yaw) * a.v * dt, z = a.z + Math.cos(a.yaw) * a.v * dt;
      for (const o of this.all) if (o !== a && o.mood !== "in" && o.mood !== "dead") { const e = Math.hypot(x - o.x, z - o.z); if (e < 2.4 && e > 0.01) { x += ((x - o.x) / e) * 1.4 * dt; z += ((z - o.z) / e) * 1.4 * dt; } }
      if (this.ok(x, z)) { a.x = x; a.z = z; } else if (this.ok(x, a.z)) a.x = x; else if (this.ok(a.x, z)) a.z = z; else { a.v *= 0.5; if (!this.ok(a.x, a.z)) { a.x = x; a.z = z; } }
    }
    this.pace(a, dt);
  }
  /** its feet, whoever keeps it: a step shakes the ground */
  private pace(a: Troll, dt: number) {
    const was = Math.floor(a.ph / Math.PI); a.ph += (a.v * dt * 2.1) / (a.id === "longshanks" ? 1.25 : 0.85); a.y += (this.heightAt(a.x, a.z) - a.y) * Math.min(1, dt * 10);
    const d = apart(a, this.you); if (Math.floor(a.ph / Math.PI) !== was && d < 32) { sfx("drop", { vol: 0.45 * (1 - d / 34), rate: 0.45 }); if (d < 8) buzz(10); }
  }
  private roar(a: Troll, vol = 1) { const d = apart(a, this.you); if (d < 90) sfx("growl", { vol: vol * (1 - d / 110), rate: TROLLS[a.id].growl }); }
  private demand(a: Troll) { this.ctx?.say(this.quiet() ? "🧌 “Paid. Go on, then.”" : `🧌 ${TROLLS[a.id].name}: “${["Who walks on my stones? There is a toll.", "Small one. Shiny things or supper. Which?", "Hrm. You smell of coins."][a.i]}”`, 3.4); }
  private rage(a: Troll, p: Person, why = "") {
    if (this.paid > -9 && this.quiet()) { this.paid = -9; this.save(); }
    if (a.mood !== "angry") { this.roar(a); if (p === this.you) this.ctx?.say(`🧌 ${why ? `“${why}!” ` : ""}Watch its arm, and be somewhere else when it comes down`, 3); else if (why) this.net.post?.({ k: "mad", to: p.seat, w: why }); }
    a.at = p.seat; this.send(a, "angry"); a.near = 99; a.rest = Math.max(a.rest, 0.8);
  }

  // ── its blows ──
  private fight(a: Troll, p: Person, dt: number, c: ExtraCtx) {
    const S = TROLLS[a.id], d = apart(p, a);
    if (a.stun > 0) { a.blow = null; return; }
    if (a.blow) {
      const all = S.wind * BLOWS[a.blow].more, was = a.bt; a.bt += dt / all;
      if (was < 1 && a.bt >= 1) this.lands(a, a.blow, p, c);
      if (a.bt >= 1 + 0.45 / all) { a.rest = BLOWS[a.blow].after * (0.8 + rnd() * 0.5) * (a.hurt > S.tough * 0.6 ? 0.75 : 1); a.blow = null; }
      return;
    }
    if (a.rest > 0) return;
    const front = Math.abs(turnTo(Math.atan2(p.x - a.x, p.z - a.z), a.yaw)), kind: BlowKind | null = d < S.reach && Math.abs(p.y - a.y) < 2.2 ? (front > 1 || rnd() < (a.id === "longshanks" ? 0.65 : 0.35) ? "sweep" : "slam") : d > 6 && d < 34 && front < 0.5 && (a.stuck > 4 || (d > 12 && rnd() < dt * 0.12)) ? "throw" : null;
    if (kind) { a.blow = kind; a.bt = 0; this.roar(a, 0.55); this.net.post?.({ k: "wind", i: a.i, b: KINDS.indexOf(kind) }); }
  }
  /** its club comes down, or round, or it lets a rock go */
  private lands(a: Troll, kind: BlowKind, p: Person, c: ExtraCtx) {
    const S = TROLLS[a.id];
    if (kind === "throw") { const d = apart(p, a), T = Math.max(0.7, d / 15), y = a.y + TALL[a.id], r = { x: a.x, y, z: a.z, vx: (p.x + 0 - a.x) / T, vy: (p.y + 0.6 - y) / T + 4.9 * T, vz: (p.z - a.z) / T, harm: S.harm * 0.45, from: S.name }; a.stuck = 0; this.rocks.push({ ...r, mine: true }); this.net.post?.({ k: "rock", r: [r.x, r.y, r.z, r.vx, r.vy, r.vz].map(cm) }); return; }
    const cx = a.x + Math.sin(a.yaw) * S.reach * 0.72, cz = a.z + Math.cos(a.yaw) * S.reach * 0.72; this.thud(cx, cz, kind === "slam");
    this.net.post?.({ k: "thud", x: cm(cx), z: cm(cz), s: kind === "slam" ? 1 : 0 });
    for (const q of this.folk) {
      if (q.safe || Math.abs(q.y - a.y) > 2.4) continue;
      const in_ = kind === "slam" ? Math.hypot(q.x - cx, q.z - cz) < 1.55 : apart(q, a) < S.reach && Math.abs(turnTo(Math.atan2(q.x - a.x, q.z - a.z), a.yaw)) < 1.75;
      if (in_) this.harm(q, S.name, a.x, a.z, S.harm * (kind === "slam" ? 1 : 0.7), kind === "slam", c, a);
    }
  }
  private thud(x: number, z: number, hard: boolean) { const d = apart({ x, z }, this.you); if (d < 60) { sfx("drop", { vol: (hard ? 1 : 0.5) * (1 - d / 62), rate: hard ? 0.35 : 0.6 }); if (d < 14 && hard) buzz([50, 20, 30]); } }
  private harm(q: Person, by: string, x: number, z: number, harm: number, heavy: boolean, c: ExtraCtx, a?: Troll) {
    if (q !== this.you) { this.net.post?.({ k: "blow", to: q.seat, by, x: cm(x), z: cm(z), h: cm(harm), y: heavy ? 1 : 0, i: a?.i ?? -1 }); return; }
    if (this.struck(by, x, z, harm, heavy, c) && a) { this.send(a, "roam"); }
  }
  private struck(by: string, x: number, z: number, harm: number, heavy: boolean, c: ExtraCtx) { return !!c.hurt?.(by, x, z, { harm, heavy, blow: heavy ? "club" : "swing", tip: "Pay a troll's toll, or trick it, or walk clear while its arm is still going up" }); }
  /** the rocks in the air */
  private fly(dt: number, c: ExtraCtx) {
    this.rocks = this.rocks.filter((r) => {
      r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.vy -= 9.8 * dt;
      if (r.mine) for (const q of this.folk) if (!q.safe && Math.hypot(q.x - r.x, q.z - r.z) < 0.95 && r.y > q.y - 0.3 && r.y < q.y + 1.9) { this.harm(q, `${r.from}'s rock`, r.x - r.vx * 0.2, r.z - r.vz * 0.2, r.harm, false, c); this.thud(r.x, r.z, false); return false; }
      if (r.y < this.heightAt(r.x, r.z)) { this.thud(r.x, r.z, true); return false; } return r.y > -5;
    });
  }

  // ── what is done to them ──
  /** by somebody (`seat`), told to whoever keeps them */
  private ask(a: Troll, k: string, more: Record<string, unknown> = {}) { if (this.mine) this.done(a, k, more, this.you); else this.net.post?.({ k: "do", to: this.keeper, i: a.i, w: k, ...more }); }
  private done(a: Troll, k: string, m: Record<string, any>, by: Person) {
    if (a.mood === "dead" || a.mood === "stoning" || a.mood === "in") { if (k === "bare") a.bare = true; return; }
    const S = TROLLS[a.id], n = Number.isFinite(m.n) ? +m.n : 0;
    if (k === "busy") { this.send(a, "busy", clamp(n, 0, 90)); a.at = by.seat; }
    else if (k === "sore") { this.send(a, "sore", clamp(n, 0, 60)); a.at = by.seat; this.roar(a, 0.8); }
    else if (k === "let") { for (const o of this.all) if (o.mood === "wait" || o.mood === "come" || o.mood === "angry") this.send(o, "roam"); }
    else if (k === "mad") this.rage(a, by, typeof m.y === "string" ? m.y.slice(0, 60) : "");
    else if (k === "hit" && n > 0) {
      a.hurt += Math.min(9, n); a.sway += Math.min(9, n); this.roar(a, 0.35);
      if (a.hurt >= S.tough) { this.send(a, "dead"); a.v = 0; a.bare = false; this.away[a.id] = Math.floor(this.ctx!.clock().day) + BACK; this.save(); this.roar(a, 1); return; }
      if (a.sway > S.tough * 0.28 && !(a.blow && a.bt > 0.8)) { a.sway = 0; a.stun = 1.7; a.blow = null; } // (it staggers when it has taken a good deal at once)
      if (a.mood !== "angry") this.rage(a, by); else a.at = by.seat;
    } else if (k === "reel") { a.stun = Math.max(a.stun, clamp(n, 0, 4)); a.blow = null; }
  }
  private petrify(a: Troll, c: ExtraCtx) {
    this.stone = [...this.stone.filter((s) => apart(s, a) > 1.5), { i: a.i, x: cm(a.x), z: cm(a.z), yaw: cm(a.yaw), s: a.i + Math.floor(c.clock().day), got: 0 }].slice(-REMEMBERED);
    this.away[a.id] = Math.floor(c.clock().day) + BACK; this.save(); this.send(a, "in"); if (apart(a, this.you) < 90) { this.beaten(c); c.say(`🗿 ${TROLLS[a.id].name} will stand there for good now. There is a heartstone in it, for a ⛏️ pick`, 5); } this.net.post?.({ k: "stood", i: a.i });
  }

  // ── playing together ──
  readonly net: NetPart = {
    id: "trolls", tell: () => this.tellAll(), hear: (m) => { this.hearAll(m); this.save(); },
    told: (m, from, me) => {
      const a = this.all[m.i as number], c = this.ctx; if (!c) return;
      if (m.k === "are") { if (from === this.keeper && !this.mine && Array.isArray(m.l)) for (const r of m.l) this.hearRow(r); return; }
      if (m.k === "wind") { if (a && !this.mine && KINDS[m.b]) { a.blow = KINDS[m.b]!; a.bt = 0; this.roar(a, 0.55); } return; }
      if (m.k === "thud") { if (Number.isFinite(m.x) && Number.isFinite(m.z)) this.thud(m.x, m.z, !!m.s); return; }
      if (m.k === "rock") { if (Array.isArray(m.r) && m.r.length === 6 && m.r.every(Number.isFinite) && this.rocks.length < 6) { const [x, y, z, vx, vy, vz] = m.r; this.rocks.push({ x, y, z, vx, vy, vz, harm: 0, from: "", mine: false }); } return; }
      if (m.k === "sun") { if (a) { this.send(a, "stoning"); this.lit(a); } return; }
      if (m.k === "stood") { if (a && apart(a, this.you) < 90) this.beaten(c); return; }
      if (m.to !== me) return;
      if (m.k === "asks") { if (a) this.demand(a); }
      else if (m.k === "mad") { if (typeof m.w === "string") c.say(`🧌 “${m.w.slice(0, 60)}!” Watch its arm, and be somewhere else when it comes down`, 3); }
      else if (m.k === "blow") { if (!this.you.safe && [m.x, m.z, m.h].every(Number.isFinite) && typeof m.by === "string" && this.struck(m.by.slice(0, 30), m.x, m.z, clamp(m.h, 0, 2), !!m.y, c) && a) this.ask(a, "let"); }
      else if (m.k === "do" && this.mine && a) { const by = this.person(from); if (by) this.done(a, String(m.w), m, by); }
    },
  };
  private tellFriends(dt: number) {
    if (this.folk.length < 2 || !this.net.post || (this.tellT -= dt) > 0) return; this.tellT = 0.2;
    if (this.folk.some((p) => p !== this.you && this.mindful(p))) this.net.post({ k: "are", l: this.all.map((a) => [a.i, cm(a.x), cm(a.z), cm(a.yaw), cm(a.v), MOODS.indexOf(a.mood), cm(a.left), cm(a.hurt), a.at, cm(Math.max(0, a.stun)), a.bare ? 1 : 0]) }, true);
  }
  private hearRow(r: unknown) {
    if (!Array.isArray(r) || r.length !== 11 || !r.every(Number.isFinite)) return; const [i, x, z, yaw, v, mood, left, hurt, at, stun, bare] = r as number[], a = this.all[i!]; if (!a || !MOODS[mood!]) return;
    if (a.mood === "in" || Math.hypot(a.x - x!, a.z - z!) > 12) { a.x = x!; a.z = z!; a.yaw = yaw!; a.y = this.heightAt(x!, z!); }
    if (a.mood !== MOODS[mood!]) this.send(a, MOODS[mood!]!); a.heard = [x!, z!, yaw!]; a.v = v!; a.left = left!; a.hurt = hurt!; a.at = at!; a.stun = stun!; a.bare = !!bare;
  }
  private trail(a: Troll, dt: number) {
    a.t += dt; const g = a.heard; if (a.mood === "in" || !g) return; const k = Math.min(1, dt * 6);
    a.x += (g[0] - a.x) * k; a.z += (g[1] - a.z) * k; a.yaw += turnTo(g[2], a.yaw) * k; if (a.blow) { a.bt += dt / (TROLLS[a.id].wind * BLOWS[a.blow].more); if (a.bt > 1.5) a.blow = null; } this.pace(a, dt);
  }

  // ── fighting them (game/fight.ts, arms.ts) ──
  private meets(a: Troll, o: readonly number[], d: readonly number[]): { t: number; head: boolean } | null {
    // (a post as wide as it is, as tall as it is: near enough for something this big)
    const x = o[0]! - a.x, z = o[2]! - a.z, A = d[0]! * d[0]! + d[2]! * d[2]!, R = ROOM + 0.12; let t = 0;
    if (Math.hypot(x, z) > R) { if (A < 1e-9) return null; const B = x * d[0]! + z * d[2]!, D = B * B - A * (x * x + z * z - R * R); if (D < 0) return null; t = (-B - Math.sqrt(D)) / A; }
    if (t < 0 || t > 1) return null; const y = o[1]! + d[1]! * t - a.y, tall = TALL[a.id] + 0.15; return y < 0 || y > tall ? null : { t, head: y > tall - 0.95 };
  }
  private get abroad() { return this.all.filter((a) => a.mood !== "in" && a.mood !== "dead" && a.mood !== "stoning"); }
  /** hurt by you: what it did */
  private wound(a: Troll, much: number, stun: number): Hit {
    const S = TROLLS[a.id], left = S.tough - a.hurt, down = much >= left; sfx("struck"); this.ask(a, "hit", { n: much, s: stun }); if (!this.mine) a.hurt += much;
    if (down) { buzz([20, 40, 60]); this.ctx?.say(`🧌 ${S.name} comes down like a wall! Its hide is worth having`, 3.4); } else buzz(20);
    return { harm: Math.min(left, much), down, ...(down ? { fell: ["troll"] } : {}) };
  }
  readonly quarry: Quarry = {
    mark: (o, d, len) => { let best: number | null = null; const w = d.map((v) => v * len); for (const a of this.abroad) { const m = this.meets(a, o, w); if (m && (best === null || m.t * len < best)) best = m.t * len; } return best; },
    struck: (a, b, speed, shot) => {
      const w = b.map((v, k) => v - a[k]!); let who: Troll | null = null, at: { t: number; head: boolean } | null = null; for (const o of this.abroad) { const m = this.meets(o, a, w); if (m && (!at || m.t < at.t)) { who = o; at = m; } }
      return who && at ? this.wound(who, Math.min(1.1, speed / 60) * shot.harm * (at.head ? 1.7 * shot.vital : shot.iron ? 1 : TROLLS[who.id].skin), shot.stun ?? 0) : null;
    },
    cut: (x, z, yaw, blow) => {
      let who: Troll | null = null, near = blow.reach; const all: Troll[] = [];
      for (const a of this.abroad) { const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), gap = d - ROOM; if (gap < blow.reach && Math.abs(this.heightAt(x, z) - a.y) < 2.6 && (d < 1 || blow.sweep === "round" || Math.abs(turnTo(Math.atan2(-dx, -dz), yaw)) < 1.25)) { all.push(a); if (gap < near) { near = gap; who = a; } } }
      if (!who) return null; const done: Hit = { harm: 0, down: false };
      for (const a of blow.sweep ? all : [who]) { const h = this.wound(a, blow.harm * (a.mood === "sore" || a.stun > 0 ? 1.25 : 1), blow.stun); done.harm += h.harm; done.down ||= h.down; if (h.fell) done.fell = [...(done.fell ?? []), ...h.fell]; }
      return done;
    },
    foes: (x, z, far) => this.abroad.flatMap((a): Foe[] => { const off = Math.hypot(a.x - x, a.z - z) - ROOM; return off > far ? [] : [{ x: a.x, z: a.z, off, name: TROLLS[a.id].name, icon: "🧌", left: Math.max(0, 1 - a.hurt / TROLLS[a.id].tough), threat: a.mood === "angry" && a.at === this.you.seat }]; }),
    noticed: () => { let best: Troll | null = null; for (const a of this.abroad) if (a.mood === "roam" && !this.quiet() && apart(a, this.you) < 34 && (!best || apart(a, this.you) < apart(best, this.you))) best = a; return best && { icon: "🧌", name: TROLLS[best.id].name, heed: clamp(1 - (apart(best, this.you) - SEES.low * faint(this.you)) / 24, 0, 1), gone: false }; },
    reel: (x, z, secs) => { const a = this.abroad.filter((o) => o.mood === "angry").sort((p, q) => apart(p, { x, z }) - apart(q, { x, z }))[0]; if (a && apart(a, { x, z }) < 2.5) { a.blow = null; this.ask(a, "reel", { n: secs }); } },
  };
  /** for the quests: the nearest that is about, or where they are to be found */
  nearest(x: number, z: number): { x: number; z: number } { const a = this.abroad.sort((p, q) => apart(p, { x, z }) - apart(q, { x, z }))[0]; return a ? { x: a.x, z: a.z } : { x: TOLL.x, z: TOLL.z }; }

  // ── what you can do ──
  /** the toll is paid: for everyone, till the sun is up */
  private settle(c: PlaceCtx) { this.paid = nightOf(c.clock()); this.save(); this.ask(this.all.find((a) => this.abroad.includes(a)) ?? this.all[0]!, "let"); }
  private foods(c: PlaceCtx) { return Object.keys(c.bag).filter((k) => (c.bag[k] ?? 0) >= 1 && (FOOD[k] ?? 0) >= 8).sort((a, b) => priceOf(a) - priceOf(b)); }
  private feed(c: PlaceCtx, a: Troll, k: string) { if (!c.take(k, 1)) return; const secs = EATS(k); c.sound("cast"); this.ask(a, "busy", { n: secs }); c.say(`${c.icon(k)} ${TROLLS[a.id].name} sits down to the ${label(k).toLowerCase()}. That is good for about ${Math.max(10, Math.round(secs / 5) * 5)} seconds`, 3); }
  private talk(c: PlaceCtx, a: Troll) {
    const S = TROLLS[a.id], title = `🧌 ${S.name}`;
    c.panel(title, () => {
      if (a.mood === "angry" || a.mood === "in" || a.mood === "dead") return [{ icon: "🧌", name: "It has stopped listening", sub: "", btn: "", ok: false, go: () => {} }];
      const owed = !this.quiet(), foods = this.foods(c), dish = foods[foods.length - 1], rows: Row[] = [];
      if (owed) rows.push({ icon: "🪙", name: "Pay the toll", sub: `${OWED} coins, and they let you all be till sunrise`, btn: `Pay ${OWED}`, ok: c.coins() >= OWED, go: () => { if (!c.pay(OWED)) return; this.settle(c); c.sound("bell"); c.close(); c.say("🧌 “Shiny. Good. Walk where you like, small one, till it gets light.”", 3.4); } });
      rows.push({ icon: "🍖", name: dish ? `Give it ${label(dish).toLowerCase()}` : "Give it something to eat", sub: dish ? "It sits down to eat, and forgets you and the hour" : "You have nothing it would call food", btn: dish ? "Give" : "", ok: !!dish, go: () => { this.feed(c, a, dish!); c.close(); } });
      if (a.mood !== "busy") rows.push({ icon: "💬", name: "Ask it a riddle", sub: "It can't leave one alone. Get its own right too: three in a row win you something from the hoard", btn: "Ask", ok: true, go: () => this.riddle(c, a) });
      if (a.mood !== "busy" && !this.took[`wrung:${a.i}:${nightOf(c.clock())}`]) rows.push({ icon: "🧀", name: "Wring water out of a stone", sub: (c.bag[CHEESE] ?? 0) >= 1 ? "A white cheese looks like one in the dark" : "It would have to be something like a stone. A white goat's cheese, say", btn: "Squeeze", ok: (c.bag[CHEESE] ?? 0) >= 1, go: () => {
        if (!c.take(CHEESE, 1)) return; this.took[`wrung:${a.i}:${nightOf(c.clock())}`] = 1; this.save(); c.sound("struck"); this.ask(a, "sore", { n: SORE }); c.close();
        c.say(`🧀 Whey runs down your arm. ${S.name} picks up a real stone, and squeezes, and squeezes. That hand will be no use for a while`, 4.6); } });
      rows.push({ icon: "👋", name: "Say goodnight", sub: owed ? "It will not like that" : "", btn: "Go", ok: true, go: () => c.close() });
      return rows;
    });
  }
  private riddle(c: PlaceCtx, a: Troll, won = 0) {
    const n = RIDDLES.length, q = (Math.floor(rnd() * (n - 1)) + 1 + (this.asked?.q ?? 0)) % n, order = [1, 2, 3].sort(() => rnd() - 0.5); this.asked = { i: a.i, q, won, order };
    this.ask(a, "busy", { n: 45 }); // (it waits for your answer)
    c.panel(`🧌 ${TROLLS[a.id].name} asks`, () => {
      const R = RIDDLES[q]!; return [{ icon: "💬", name: R[0], sub: won ? `${won} right so far` : "“Mine first. Then yours.”", btn: "", ok: false, go: () => {} }, ...order.map((k): Row => ({ icon: "💬", name: R[k as 1]!, sub: "", btn: "Say it", ok: true, go: () => {
        if (this.asked?.q !== q || this.asked.i !== a.i) return; this.asked = { ...this.asked, i: -1 };
        if (k !== 1) { c.close(); this.ask(a, "mad", { y: "Wrong! Ha! Now I am hungry" }); return; }
        if (won + 1 >= 3) { this.settle(c); c.sound("bell"); this.choose(c, `🧌 “Three! Hrm. Take one thing. One!”`); return; }
        this.ask(a, "busy", { n: PONDERS }); c.sound("rustle"); c.panel(`🧌 ${TROLLS[a.id].name}`, () => [{ icon: "💬", name: "“Right. Hrm. Now yours.”", sub: "You ask it what walks on four legs in the morning. It sits down to think: that will take it most of an hour", btn: "", ok: false, go: () => {} },
          { icon: "🧌", name: "Another one", sub: `${won + 1} of 3 for a thing from the hoard`, btn: "Ask", ok: true, go: () => this.riddle(c, a, won + 1) }, { icon: "👋", name: "Leave it thinking", sub: "Quietly", btn: "Go", ok: true, go: () => c.close() }]);
      } }))];
    });
  }
  /** what lies on top of the hoard tonight */
  private heap(c: ExtraCtx) { const n = nightOf(c.clock()); return [0, 1, 2].map((k) => HOARD[(n * 4 + k * 2 + 2000) % HOARD.length]!); }
  private choose(c: PlaceCtx, title: string, thief = false) {
    const key = "hoard", now = nightOf(c.clock()) + 1000;
    c.panel(title, () => (this.took[key] === now ? [{ icon: "🪙", name: "Nothing loose on top", sub: "They heap more on it by tomorrow night", btn: "", ok: false, go: () => {} }] : this.heap(c).map(([k, n]): Row => ({ icon: k === "coins" ? "🪙" : c.icon(k), name: k === "coins" ? `${n} coins` : `${n} ${label(k).toLowerCase()}`, sub: k === "coins" ? "" : `Worth ${n * priceOf(k)} 🪙`, btn: "Take", ok: true, go: () => {
      if (this.took[key] === now) return; this.took[key] = now; this.save(); if (k === "coins") c.paid(n); else c.give(k, n); c.sound("rustle"); c.close(); const by = thief ? this.abroad.filter((a) => a.mood !== "busy" && a.mood !== "sore" && apart(a, c.me) < 45 * faint(this.you)) : []; for (const a of by) this.ask(a, "mad", { y: "My shinies" });
      c.say(`${k === "coins" ? `+${n} 🪙` : `+${n} ${c.icon(k)} ${label(k).toLowerCase()}`}${by.length ? ". Somebody heard that" : thief ? ". Nobody heard" : ""}`, 3); } }))));
  }
  private places: Place[] = [
    { id: "toll", near: (x, y, z) => Math.hypot(x - TOLL.x, z - TOLL.z) < 2.6 && Math.abs(y - this.heightAt(TOLL.x, TOLL.z)) < 2, acts: (c) => {
      if (this.quiet(c)) return [{ id: "troll:toll", icon: "🪙", label: "Paid up", last: true, go: () => c.say("🪙 The toll is paid: they let everyone be till the sun comes up", 2.6) }];
      return [{ id: "troll:toll", icon: "🪙", label: `Leave ${OWED} coins`, go: () => { if (!c.pay(OWED)) { c.say(`The hollow wants ${OWED} 🪙`, 2); return; } this.settle(c); c.sound("bell"); c.say(dark(sky.hour) ? "🪙 A big hand comes out of the dark, and the coins are gone. They let you be till sunrise" : "🪙 The toll lies ready for tonight. They will let everyone be till sunrise", 4); } }];
    } },
    { id: "warning", near: (x, y, z) => Math.hypot(x - WARNING.x, z - WARNING.z) < 2.6 && Math.abs(y - this.heightAt(WARNING.x, WARNING.z)) < 2, acts: (c) => [{ id: "troll:board", icon: "🪧", label: "Read the board", go: () => c.panel("🪧 By order of Serjeant Oda", () => [
      { icon: "🧌", name: "Trolls in the crags", sub: `Out from dusk (${Math.floor(SUNSET)}:30) to sunrise (${SUNRISE}:00). They don't come as far as this road`, btn: "", ok: false, go: () => {} },
      { icon: "🪙", name: `There is a toll: ${OWED} coins`, sub: "Leave it on the flat stone at the mouth of the gorge, before dark if you can", btn: "", ok: false, go: () => {} },
      { icon: "🌅", name: "The sun turns them to stone", sub: "Keep one arguing, eating or thinking till it comes up, and it won't bother anybody again", btn: "", ok: false, go: () => {} },
      { icon: "🛡️", name: "If it comes to blows", sub: "Your shield stops half of it. Watch the arm go up, and don't be there. Arrows do best in the face", btn: "", ok: false, go: () => {} }]) }] },
    { id: "door", near: (x, y, z) => { const [a, b] = inOwn(DEN, x, z); return this.door < 0.5 && Math.abs(a) < 3.4 && b > DOOR.z && b < DOOR.z + 2.4 && Math.abs(y - FLOOR) < 1.6; }, acts: (c) => [{ id: "troll:door", icon: "👂", label: "Listen at the stone", go: () => { c.sound("knock"); this.roar(this.all[1]!, 0.3); const home = this.all.filter((a) => !(this.away[a.id]! > Math.floor(c.clock().day))).length; c.say(home ? `👂 Snoring: ${["", "one of them", "two of them", "three of them"][home]}. The stone won't budge till dusk` : "👂 Not a sound. The stone won't budge till dusk", 3.2); } }] },
    { id: "hoard", near: (x, y, z) => Math.hypot(x - HOARD_AT[0], z - HOARD_AT[1]) < 2.7 && Math.abs(y - FLOOR) < 1.6, acts: (c) => [{ id: "troll:hoard", icon: "🪙", label: "Look over the hoard", go: () => this.choose(c, "🪙 The trolls' hoard: one thing before it all slides", true) }] },
    { id: "bones", near: (x, y, z) => Math.hypot(x - BONES_AT[0], z - BONES_AT[1]) < 2.5 && Math.abs(y - FLOOR) < 1.6, acts: (c) => { const now = nightOf(c.clock()) + 1000; if (this.took.bones === now) return []; return [{ id: "troll:bones", icon: "🦴", label: "Pick over the bones", go: () => { if (this.took.bones === now) return; this.took.bones = now; this.save(); c.give("Antler", 1); c.give("Hide", 2); c.give("Flint", 1); c.sound("rustle"); c.say(`+1 ${c.icon("Antler")} antler  +2 ${c.icon("Hide")} hides  +1 ${c.icon("Flint")} flint`, 2.8); } }]; } },
  ];
  acts(c: PlaceCtx): PlaceAct[] {
    const p = c.me, none: Marks = { get: () => 0, set: () => {} }, out = this.places.flatMap((l) => (l.near(p.x, p.footY, p.z) ? l.acts(c, none) : [])), any = ["free", "carry", "cart"] as const;
    for (const o of this.stones) if (apart(o, p) < 2.4) out.push(this.chip(c, o));
    const a = this.abroad.sort((x, y) => apart(x, p) - apart(y, p))[0], d = a ? apart(a, p) : 99;
    if (a && a.mood === "angry" && d < 26) { const k = this.foods(c)[0]; if (k) out.unshift({ id: "troll:throw", icon: c.icon(k), label: "Throw food", when: any, go: () => this.feed(c, a, k) }); }
    else if (a && d < HEARS && a.mood !== "sore") out.unshift({ id: "troll:talk", icon: "🧌", label: `Talk to ${TROLLS[a.id].name}`, when: any, go: () => this.talk(c, a) });
    const dead = this.all.find((o) => o.mood === "dead" && !o.bare && apart(o, p) < 3.6);
    if (dead) out.unshift({ id: "troll:hide", icon: "🦎", label: "Take its hide", go: () => { if (dead.bare) return; dead.bare = true; if (!this.mine) this.ask(dead, "bare"); c.give(HIDE, 2); c.paid(30); c.sound("rustle"); c.buzz?.(30); c.say(`+2 ${c.icon(HIDE)} troll hide, and 30 🪙 out of its purse`, 3.2); } });
    return out;
  }
  /** a stone troll: a heartstone deep in it, and after that good stone */
  private chip(c: PlaceCtx, o: Stone): PlaceAct {
    const n = this.got[keyOf(o)] ?? 0, id = "troll:chip";
    if (n >= 6) return { id, icon: "🗿", label: TROLLS[TROLL_IDS[o.i]!].name, last: true, go: () => c.say("🗿 Hollow now. It makes a good landmark", 2.2) };
    if (!c.owns?.("pick")) return { id, icon: "🗿", label: "Look at the troll", last: true, go: () => c.say("🗿 Stone right through, and something red glints where its heart was. A ⛏️ miner's pick would get it out: 🎒 ▸ Make", 3.6) };
    return { id, icon: "⛏️", label: n < 3 ? "Chip out its heart" : "Break stone", go: () => {
      if (this.blowT > 0) return; if (c.hunger < 6) { c.say("Too hungry to swing a pick", 1.8); return; }
      this.blowT = 0.75; c.me.yaw = Math.atan2(c.me.x - o.x, c.me.z - o.z); c.wield?.("pick"); c.sound("knock"); c.buzz?.(25); c.feed(-0.8); this.got[keyOf(o)] = n + 1; this.save();
      if (n === 2) { c.give(HEART, 1); c.sound("bell"); c.say(`+1 ${c.icon(HEART)} heartstone! Still warm`, 3); } else { c.give("Stone", 1); c.say(`+1 ${c.icon("Stone")} stone${n < 2 ? `. ${2 - n ? `${2 - n} more and you are through` : ""}` : ""}`, 1.6); }
    } };
  }
  chart() { return this.stone.map((o) => ({ x: o.x, z: o.z, name: "🗿 Stone troll", color: "#a9a9a0" })); }

  // ── how they look ──
  private posed(a: Troll): Pose {
    const S = stand(a.id), t = this.t + a.i * 3.1, br = Math.sin(t * 1.6), run = clamp(a.v / TROLLS[a.id].run, 0, 1), k = clamp(a.v / 0.6, 0, 1), s = Math.sin(a.ph), q = Math.cos(a.ph), big = 0.34 + 0.24 * run;
    let p: Pose = { ...S, lean: S.lean + br * 0.015 + run * 0.12, sway: s * 0.055 * k, twist: s * 0.12 * k, drop: S.drop + Math.abs(q) * 0.05 * k, look: Math.sin(t * 0.43) * 0.35 * (1 - k), nod: br * 0.03, tail: Math.sin(t * 1.1) * 0.3,
      legL: S.legL + (s * big - S.legL) * k, kneeL: S.kneeL + (Math.max(0, q) * 0.8 * (0.6 + run) - S.kneeL) * k, legR: S.legR + (-s * big - S.legR) * k, kneeR: S.kneeR + (Math.max(0, -q) * 0.8 * (0.6 + run) - S.kneeR) * k, armL: S.armL - s * 0.42 * k, armR: S.armR + s * 0.16 * k };
    if (a.mood === "wait") p = { ...p, armL: 0.95 + br * 0.04, outL: 0.12, elbowL: 0.45, lean: S.lean + 0.14, look: 0, nod: 0.12, jaw: 0.08 + 0.12 * Math.max(0, Math.sin(t * 5)) * (a.t < 3 ? 1 : 0) }; // (a hand held out)
    if (a.mood === "busy") { const eat = Math.sin(t * 3.4); p = { ...p, drop: 0.5, legL: 1.25, kneeL: 1.5, legR: 1.15, kneeR: 1.45, lean: S.lean + 0.1, armL: 1.5 + eat * 0.12, elbowL: 1.75 + eat * 0.15, outL: -0.12, nod: 0.18, look: Math.sin(t * 0.6) * 0.2, jaw: 0.14 + eat * 0.1 }; } // (sitting, a hand at its mouth or its chin)
    if (a.mood === "sore") p = { ...p, lean: S.lean + 0.3, armL: 0.9, elbowL: 1.5, outL: -0.1, armR: 0.8, nod: 0.3, look: Math.sin(t * 9) * 0.12, jaw: 0.4 };
    if (a.mood === "angry") p = { ...p, jaw: 0.3, look: 0, nod: -0.05, armR: p.armR + 0.3 };
    if (a.stun > 0) p = { ...p, lean: S.lean - 0.3, look: Math.sin(t * 6) * 0.3, armL: -0.3, outL: 0.7, armR: -0.4, outR: 0.7, jaw: 0.4 };
    if (a.blow) {
      const up = clamp(a.bt / 0.55, 0, 1), e = up * up * (3 - 2 * up), hit = clamp((a.bt - 0.86) / 0.14, 0, 1), h = hit * hit;
      if (a.blow === "sweep") p = { ...p, twist: -1.15 * e + 2.5 * h, outR: S.outR + 1.05 * e, armR: 0.35 * e, elbowR: S.elbowR + (0.35 - S.elbowR) * e, lean: S.lean + 0.18 * h, armL: 0.6 * h, jaw: 0.4 };
      else p = { ...p, armR: 2.75 * e - 2.0 * h, elbowR: S.elbowR + (0.7 - S.elbowR) * e - 0.5 * h, lean: S.lean - 0.32 * e + 0.85 * h, armL: 1.2 * e, outL: S.outL + 0.4 * e, legL: 0.45, kneeL: 0.4 + 0.3 * h, legR: -0.3, drop: 0.16 * h, jaw: 0.5, nod: -0.3 * h };
    }
    if (a.mood === "stoning") p = stony(a.id, a.i + Math.floor(this.ctx?.clock().day ?? 0));
    if (a.mood === "dead") p = { ...S, armL: 0.5, outL: 1.2, elbowL: 0.4, armR: 0.3, outR: 1.3, elbowR: 0.5, legL: 0.2, legR: -0.1, kneeL: 0.2, jaw: 0.5, nod: -0.2 };
    return p;
  }
  private draw(c: ExtraCtx) {
    const eye = c.host.player.eye; this.sight.look(c.host); let n = 0; const list = this.all.filter((a) => a.mood !== "in" && Math.hypot(a.x - eye[0]!, a.z - eye[2]!) < SEEN);
    for (const a of list) {
      a.pose = blend(a.pose, this.posed(a), a.blow && a.bt > 0.8 ? 0.6 : 0.22); if (!this.sight.sees(a.x, a.y + 1.7, a.z, 3.4)) continue;
      const room = trollRoom(a.id) + 6000; if (n + room > this.buf.length) { const b = new Float32Array(n + room + 60000); b.set(this.buf.subarray(0, n)); this.buf = b; }
      const d = Math.hypot(a.x - eye[0]!, a.z - eye[2]!), e = a.mood === "dead" ? Math.min(1, a.t / 0.9) ** 2 : 0, at: Frame = e ? { m: mm(ry(a.yaw), rx(-1.5 * e)), t: [a.x, a.y + 0.55 * e, a.z] } : standing(a.x, a.y, a.z, a.yaw);
      n = drawTroll(this.buf, n, a.id, a.pose, at, { stone: a.mood === "stoning" ? clamp(a.t / STONING, 0, 1) : 0, purse: !a.bare, club: a.mood !== "dead", plain: d < 26 ? 0 : d < 75 ? 1 : 2 });
    }
    if (this.rocks.length) { const out: number[] = []; for (const r of this.rocks) put((ROCK ??= rock()), r.x, r.y, r.z, this.t * 5, out); if (n + out.length > this.buf.length) { const b = new Float32Array(n + out.length + 30000); b.set(this.buf.subarray(0, n)); this.buf = b; } this.buf.set(out, n); n += out.length; }
    if (n || this.mesh.length) { this.mesh = this.buf.subarray(0, n) as Float32Array; this.v++; }
  }
  /** you can't walk through one */
  topAt(x: number, y: number, z: number) { for (const a of this.all) if (a.mood !== "in" && a.mood !== "dead" && Math.abs(a.x - x) < ROOM && Math.hypot(a.x - x, a.z - z) < ROOM * 0.8 && y < a.y + TALL[a.id]) return a.y + TALL[a.id]; return null; }
}
let ROCK: number[] | null = null;
const rock = () => { const t = new Tris(), r = rng(41); boulder(t, [0, 0, 0], 0.34, 0.3, 0.32, r, CRAG[0]!, 1); boulder(t, [0.05, 0.05, 0], 0.28, 0.33, 0.26, r, CRAG[2]!, 1.6); return t.a; };
