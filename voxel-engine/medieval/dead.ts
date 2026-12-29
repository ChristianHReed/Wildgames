/**
 * The barrow-dead at large: they lie on their slabs by day and walk round their mounds by night (`dead-figures.ts` draws them,
 * barrows.ts is their ground).
 *
 *  - By day they sleep. In a tomb you are heard bit by bit: creep, and they lie still; walk, run, or lift what was buried
 *    with them, and they get up. Awake by day they will not follow you out into the light.
 *  - After dark they come out and go about near the mounds, never past `GROUND`. Winter nights they are at their worst: they
 *    walk faster, and the king himself leaves his seat. Slower than anyone who runs, they are never outrun by standing still.
 *  - None comes near a burning fire (a need-fire: barrow-life.ts, or one you lay yourself).
 *  - Iron does little to them, and what falls gets up again, unless it is burnt where it lies: a piece of wood will do, or a fire
 *    near by. The barrow blade, made of iron out of their own tombs, puts them down for good. Then they are ashes, for some days.
 *  - Ketil and Asa have kept their wits (`TALKERS`): they walk nowhere, and talk.
 *
 * Online one player's device keeps them all: the one with the lowest seat of those who are near. The others are told of them,
 * and tell it what they do to them.
 */
import { sky } from "../farm/sky";
import { Sight } from "../farm/sight";
import { sfx } from "../game/audio";
import { buzz } from "../game/haptics";
import { nums } from "../game/nums";
import { flames, puffs, put } from "../game/models";
import { setting } from "../game/setting";
import { seasonOf } from "../game/seasons";
import { rayPerson, type Talk, type Talker, type TalkInteraction } from "../game/talk";
import { Tris, hex } from "../farm/farm-scene";
import type { Blow, Hit, Shot } from "../game/arms";
import type { Foe } from "../game/fight";
import type { Extra, ExtraCtx, Quarry } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import type { NetPart } from "../farm/scene";
import { B, BARROWS, GROUND, LEVEL, STONES, barrow, insideOf, topAt, type Barrow } from "./barrows";
import { CARRIES, SIZE, drawDead, roomOf, type DeadKind, type Stance } from "./dead-figures";
import { BIER, KINGS, SHIPS, WEAVERS, sill } from "./mounds";
import { inOwn, within } from "./plan";

type XZ = { x: number; z: number };
/** one that carries a weapon: is it down, up and about, or back where it belongs; `level`: on a floor */
export type Fallen = { key: string; weapon: string; down: boolean; up: boolean; home: boolean; x: number; y: number; z: number; yaw: number; level?: boolean };
export type Walker = Exclude<DeadKind, "steersman" | "weaver">;
type Spec = { name: string; /** what brings it down, in blows of a hunting bow's arrow */ tough: number; pace: number; reach: number; /** how long it draws back before it strikes, and rests after (s) */ wind: number; rest: number; /** how many times a wolf's bite it does */ harm: number };
export const DEAD: Record<Walker, Spec> = {
  axe: { name: "barrow-dead", tough: 2.6, pace: 3.0, reach: 1.7, wind: 0.8, rest: 1.7, harm: 1 },
  sword: { name: "barrow-dead", tough: 3.4, pace: 2.8, reach: 1.9, wind: 0.65, rest: 1.5, harm: 1 },
  shroud: { name: "barrow-dead", tough: 1.9, pace: 3.9, reach: 1.4, wind: 0.55, rest: 1.3, harm: 0.8 },
  king: { name: "barrow king", tough: 8, pace: 2.7, reach: 2.7, wind: 1.0, rest: 2.0, harm: 1.6 },
};
/** how much of a blow iron does to them, an arrow, and the barrow blade; how long one lies before it gets up (s), and how whole it is then */
export const IRON = 0.6, ARROW = 0.3, LAID = 1.5, RISES = 14, WHOLE = 0.5;
/** the days before one that was burnt is back on its slab, and the king; what is found in the ashes */
export const BACK = 3, KING_BACK = 8, ASH = "Bone ash";
/** how near a fire they come (m), and how near one that falls takes light; what burns one where it lies, best first */
export const FEARS = 5.5, CATCH = 4;
const KINDLING = ["Wood", "Candles"];
/** heard in a tomb: standing up, so much a second at a metre a second; creeping, so little; and at a full run at once. At 1 they wake */
const EAR = { walk: 0.22, creep: 0.035, forget: 0.06 };
/** and woken, they are up for as long as it takes to forget this much more than 1 */
const AWAKE = 2;
/** how near one must be at night to see you (m), and crouched */
const SEES = 17, LOW = 6.5;
const HIT = 0.22, THINK = 0.2, SEEN = 120, TELL = 0.2, NEAR = 190;
type Mood = "rest" | "walk" | "after" | "home" | "down" | "burn" | "ash";
const MOODS: Mood[] = ["rest", "walk", "after", "home", "down", "burn", "ash"];

type One = { id: number; kind: Walker; home: Barrow; bed: { x: number; y: number; z: number; yaw: number };
  x: number; y: number; z: number; yaw: number; v: number; ph: number; mood: Mood; /** in which mound (null: out of doors) */ in: Barrow | null;
  /** how far it is up off its slab, or down on the ground (0..1) */ up: number; fell: number;
  t: number; think: number; tx: number; tz: number; hurt: number; at: Person | null;
  /** drawing back (s so far; none: not), and since it struck (s; none: not), and until it may again */ draw?: number; hit?: number; bite: number; stun: number; back?: [number, number]; sore: number;
  /** what I did to it stands until then, whatever is heard; where it was last heard to be */ held: number; goal?: number[];
  /** where it was a while ago, to see whether it gets on (else it squeezes past the stones, and tries the other way round) */
  mark?: [number, number, number]; squeeze?: number; other?: boolean };
type Person = { seat: number; x: number; y: number; z: number; v: number; safe: boolean; low: boolean; /** the share of their steps' sound that gets out (a quiet cloak) */ hush: number; in: Barrow | null };

export const isNight = (hour = sky.hour) => hour < 5.5 || hour > 20.5;
/** winter nights, when the lights are in the sky, they are at their most restless */
export const restless = () => isNight() && seasonOf(sky.season).id === "winter";
const turn = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), apart = (a: XZ, b: XZ) => Math.hypot(a.x - b.x, a.z - b.z), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), cm = (v: number) => Math.round(v * 100) / 100, rnd = Math.random;

/** who lies where */
const BEDS: readonly (readonly [Walker, Barrow["id"], number, number, number, number])[] = [
  ["king", "king", KINGS.seat.x, 0.22, KINGS.seat.z + 0.75, 0],
  ...KINGS.biers.map((b) => ["sword", "king", b.x, BIER.y, b.z, 0] as const), ...SHIPS.biers.map((b) => ["axe", "ship", b.x, BIER.y, b.z, 0] as const), ...WEAVERS.biers.map((b) => ["shroud", "weaver", b.x, BIER.y, b.z, 0] as const),
];
export const TALKERS = [{ kind: "steersman" as const, name: "Ketil", home: "ship" as const, at: SHIPS.ketil }, { kind: "weaver" as const, name: "Asa", home: "weaver" as const, at: WEAVERS.asa }];

export class Dead implements Extra, TalkInteraction {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private buf = new Float32Array(200000); private readonly sight = new Sight();
  readonly all: One[]; private t = 0; private heed: Record<string, number> = {}; private warned = false; private ctx: ExtraCtx | null = null;
  private you: Person = { seat: 0, x: 0, y: 0, z: 0, v: 0, safe: true, low: false, hush: 1, in: null }; private folk: Person[] = [this.you];
  private fires: readonly XZ[] = []; private day = 0; private tellT = 0; private listens: (XZ | null)[] = [null, null]; private saved = "";
  private readonly key = `${setting.save}island-dead-1`;
  /** `lit`: the fires that burn now; `laid`: one of them was put to rest by you; `words`: what Ketil and Asa say */
  constructor(private heightAt: (x: number, z: number) => number, private lit: () => readonly XZ[], private laid: (kind: Walker, c: ExtraCtx) => void, private words: (who: string) => Talk) {
    this.all = BEDS.map(([kind, id, x, y, z, yaw], i) => {
      const home = barrow(id), [X, Z] = within(home, x, z), bed = { x: X, y: LEVEL + y, z: Z, yaw: home.yaw + yaw };
      return { id: i, kind, home, bed, x: X, y: bed.y, z: Z, yaw: bed.yaw, v: 0, ph: i * 1.7, mood: "rest", in: home, up: 0, fell: 0, t: 0, think: rnd(), tx: X, tz: Z, hurt: 0, at: null, bite: 0, stun: 0, sore: 0, held: 0 };
    });
    try { this.lay(JSON.parse(localStorage.getItem(this.key) ?? "{}")); } catch { /* all of them are there */ }
  }
  /** has somebody made off with its weapon (spoils.ts)? Then it comes at you with its bare hands */
  robbed: (key: string) => boolean = () => false;
  private bare(a: One) { return a.kind in CARRIES && this.robbed(`dead-${a.id}`); }
  /** the armed ones, and whether they lie where they fell */
  get fallen(): Fallen[] { return this.all.filter((a) => a.kind in CARRIES).map((a) => ({ key: `dead-${a.id}`, weapon: CARRIES[a.kind]!, down: a.mood === "down" || a.mood === "burn", up: a.mood === "walk" || a.mood === "after" || a.mood === "home", home: a.mood === "rest" || a.mood === "ash", x: a.x, y: a.in ? LEVEL : a.y, z: a.z, yaw: a.yaw, level: !!a.in })); }
  /** until which day each is ashes */
  private until: Record<string, number> = {};
  private lay(o: unknown) {
    this.until = nums(o as Record<string, number>);
    for (const a of this.all) if (this.until[a.id] !== undefined) { if (a.mood !== "burn") a.mood = "ash"; } else if (a.mood === "ash") this.bed(a);
  }
  save() { const s = JSON.stringify(this.until); if (s === this.saved) return; this.saved = s; try { localStorage.setItem(this.key, s); } catch { /* private mode */ } }
  private bed(a: One) { Object.assign(a, { ...a.bed, mood: "rest", in: a.home, up: 0, fell: 0, hurt: 0, v: 0, at: null, draw: undefined, hit: undefined }); }

  // ── what they know ──
  private get night() { return isNight(); }
  private burning(x: number, z: number, r: number) { return this.fires.find((f) => Math.hypot(f.x - x, f.z - z) < r) ?? null; }
  /** how many lie in a tomb and how many are up, in words (for the lights in it); and is one of a kind about */
  told(o: Barrow) { const l = this.all.filter((a) => a.home === o), n = l.filter((a) => a.mood === "rest").length, ash = l.filter((a) => a.mood === "ash" || a.mood === "burn").length, up = l.length - n - ash; return [n && `${n} asleep here`, up && `${up} up and walking`, ash && `${ash} at rest, for now`].filter(Boolean).join(" · "); }
  about(kind: Walker) { return this.all.some((a) => a.kind === kind && a.mood !== "ash" && a.mood !== "burn"); }
  /** something was lifted in a tomb, or a stone struck: whoever lies there hears it (creeping, only half) */
  stir(home: Barrow["id"], low: boolean) { if ((this.heed[home] = (this.heed[home] ?? 0) + (low ? 0.45 : 1)) >= 1) this.wake(barrow(home)); if (!this.mine()) this.net.post?.({ k: "stir", to: this.keeper(), home, low: low ? 1 : 0 }); }
  /** may it be after this person: near enough its ground, where it goes at this hour, and not by a fire */
  private may(a: One, p: Person) { return !p.safe && Math.hypot(p.x - B.x, p.z - B.z) < GROUND + 4 && (this.night ? true : p.in === a.home) && !this.burning(p.x, p.z, a.kind === "king" ? 2.6 : 3.4) && Math.abs(p.y - (p.in ? LEVEL : topAt(p.x, p.z, this.heightAt(p.x, p.z)))) < 2.2; }
  private wake(home: Barrow) { this.heed[home.id] = AWAKE; for (const a of this.all) if (a.home === home && a.mood === "rest") { a.mood = "walk"; a.t = 0; } if (apart(this.you, home) < 40) sfx("growl", { rate: 0.6, vol: 0.8 }); }

  private mind(a: One) {
    if (a.mood === "down" || a.mood === "burn" || a.mood === "ash") return;
    const up = this.night && (a.kind !== "king" || restless()), stirred = (this.heed[a.home.id] ?? 0) >= 1;
    if (a.mood === "rest") { if (stirred || (up && rnd() < 0.04)) { a.mood = "walk"; a.t = 0; a.tx = a.x; a.tz = a.z; } return; }
    if (a.up < 1) return;
    if (a.mood === "after") {
      const p = a.at; if (!p || !this.folk.includes(p) || !this.may(a, p) || apart(a, p) > 34) { a.at = null; a.mood = "walk"; a.t = 1.5; a.tx = a.x; a.tz = a.z; } else { a.tx = p.x; a.tz = p.z; }
      return;
    }
    let who: Person | null = null, d = Infinity;
    for (const p of this.folk) if (this.may(a, p)) {
      const off = apart(a, p), inside = p.in === a.in; // (through the stones they see nothing)
      if (off < d && inside && off < (p.low ? LOW : p.v > 5 ? SEES + 5 : SEES) * (1 + p.hush) / 2 && (!p.in || !p.low || stirred || off < 2.2)) { d = off; who = p; }
    }
    if (who) { a.at = who; a.mood = "after"; if (who === this.you) this.comes(a); else this.net.post?.({ k: "comes", to: who.seat, id: a.id }); return; }
    if (!up && !stirred) { a.mood = "home"; a.tx = a.bed.x; a.tz = a.bed.z; return; }
    if (a.mood === "home") a.mood = "walk";
    if (a.t <= 0 || apart(a, { x: a.tx, z: a.tz }) < 0.8) {
      a.t = 9 + rnd() * 9;
      if (up && a.kind !== "king" ? true : restless()) { // (about its own mound, and now and then to the stones in the middle)
        const q = rnd() * Math.PI * 2, R = a.home.m.R + 2 + rnd() * 12, to = rnd() < 0.25 ? { x: B.x + Math.cos(q) * 12, z: B.z + Math.sin(q) * 12 } : { x: a.home.x + Math.cos(q) * R, z: a.home.z + Math.sin(q) * R };
        if (Math.hypot(to.x - B.x, to.z - B.z) < GROUND && !this.burning(to.x, to.z, FEARS + 1)) { a.tx = to.x; a.tz = to.z; }
      } else { const m = a.home.m; [a.tx, a.tz] = within(a.home, (rnd() - 0.5) * m.hx, m.cz + (rnd() - 0.3) * m.hz); }
    }
  }
  /** the next place to walk to on the way to (x, z): through the passage, if the way leads in or out */
  private way(a: One, x: number, z: number, to: Barrow | null): XZ {
    if (a.in) {
      const o = a.in, m = o.m, [u, w] = inOwn(o, a.x, a.z), s = sill(m), at = (p: number, q: number): XZ => { const [X, Z] = within(o, p, q); return { x: X, z: Z }; };
      if (to !== o) return w < s - 0.3 && Math.abs(u) > m.pw - 0.45 ? at(0, s - 0.35) : at(0, m.R + 1.4);
      const [, tw] = inOwn(o, x, z);
      if (tw > s && w < s - 0.3 && Math.abs(u) > m.pw - 0.45) return at(0, s - 0.35);
      if (tw < s && w > s + 0.05) return at(0, s - 0.4);
      return { x, z };
    }
    if (!to) return { x, z };
    const m = to.m, [u, w] = inOwn(to, a.x, a.z), r = Math.hypot(u, w), q = Math.atan2(u, w), at = (p: number, k: number): XZ => { const [X, Z] = within(to, p, k); return { x: X, z: Z }; };
    if (Math.abs(u) < 0.9 && w > m.mouth) return at(0, m.mouth - 1);
    if (Math.abs(q) > 0.45 && r < m.R + 9) { const n = q - Math.sign(q) * 0.5; return at(Math.sin(n) * (m.R + 2.4), Math.cos(n) * (m.R + 2.4)); } // (round the foot of it)
    return at(0, m.R + 1.2);
  }
  /** that way, but round the outside of a fire that lies on it */
  private round(a: One, to: XZ): XZ {
    const R = (a.kind === "king" ? 4 : FEARS) + 0.5, dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz); if (a.in || d < 0.5) return to;
    for (const f of this.fires) {
      const fx = f.x - a.x, fz = f.z - a.z, e = Math.hypot(fx, fz), on = (fx * dx + fz * dz) / d, off = (fx * dz - fz * dx) / d; if (e < 0.1 || on < 0 || on > d + R || Math.abs(off) > R || Math.hypot(to.x - f.x, to.z - f.z) < R) continue;
      const g = Math.atan2(fx, fz) + (off > 0 !== !!a.other ? 1 : -1) * (e <= R + 0.3 ? 1.7 : Math.asin(R / e) + 0.06); return { x: a.x + Math.sin(g) * 3, z: a.z + Math.cos(g) * 3 };
    }
    return to;
  }
  /** a step to (x, z), kept to where it can stand */
  private put(a: One, x: number, z: number) {
    if (a.in) {
      const o = a.in, m = o.m, s = sill(m); let [u, w] = inOwn(o, x, z);
      if (w > m.mouth + 0.1) { if (!this.night) w = m.mouth; else { a.in = null; } }
      if (a.in) {
        if (w > s - 0.35) { if (inOwn(o, a.x, a.z)[1] <= s - 0.35 && Math.abs(u) > m.pw - 0.3) w = s - 0.36; else u = clamp(u, -m.pw + 0.3, m.pw - 0.3); }
        if (w <= s - 0.35) { const k = o.id === "ship" ? Math.max(0.5, 1 - (Math.abs(w - m.cz) / (m.hz * 1.15)) ** 3) : 1; u = clamp(u, -m.hx * k + 0.35, m.hx * k - 0.35); w = Math.max(w, m.cz - m.hz + 0.35); }
      }
      [a.x, a.z] = within(o, u, w); return;
    }
    // out of doors: over the turf or round it, but in the cutting between its walls, and down that to the door
    for (const o of BARROWS) {
      const m = o.m; let [u, w] = inOwn(o, x, z); const k = (m.pw + 0.62) / m.mouth, was = inOwn(o, a.x, a.z);
      if (Math.hypot(u, w) > m.R + 0.5 || w < m.mouth - 0.6 || Math.abs(was[0]) > Math.max(0, was[1]) * k + 0.1) continue;
      const side = Math.max(0.3, w * k - 0.45); u = clamp(u, -side, side);
      if (w < m.mouth + 0.05) { if (o === a.home) a.in = o; else w = m.mouth + 0.06; }
      [x, z] = within(o, u, w); break;
    }
    if (!((a.squeeze ?? 0) > 0)) for (const s of STONES) { const d = Math.hypot(x - s.x, z - s.z); if (d < 0.6 && d > 0.01) { x = s.x + ((x - s.x) / d) * 0.6; z = s.z + ((z - s.z) / d) * 0.6; } }
    a.x = x; a.z = z;
  }
  private step(a: One, dt: number, c: ExtraCtx) {
    a.t -= dt; a.bite -= dt; a.stun -= dt; a.sore = Math.max(0, a.sore - dt * 3);
    if (a.mood === "ash") { if (this.day >= (this.until[a.id] ?? 0)) { delete this.until[a.id]; this.bed(a); this.save(); } return; }
    if (a.mood === "burn") { if ((a.t <= 0)) a.mood = "ash"; return; }
    if (a.mood === "down") {
      a.fell = Math.min(1, a.fell + dt / 0.5); a.v = 0; a.y = this.floor(a);
      if (this.burning(a.x, a.z, CATCH)) { this.ashes(a); return; }
      if (a.t <= 0) { a.mood = "walk"; a.hurt = DEAD[a.kind].tough * (1 - WHOLE); a.t = 1.4; a.tx = a.x; a.tz = a.z; a.up = 1; if (apart(a, this.you) < 30) { sfx("growl", { rate: 0.55 }); this.ctx?.say("💀 It gets up again. Iron alone won't keep it down: burn it where it lies", 3.2); } }
      return;
    }
    a.fell = Math.max(0, a.fell - dt / 1.1); if (a.fell > 0) return;
    if ((a.think -= dt) <= 0) { a.think = THINK; this.mind(a); }
    if (a.mood === "rest") { a.up = Math.max(0, a.up - dt / 1.2); a.v = 0; const k = Math.min(1, dt * 4); a.x += (a.bed.x - a.x) * k; a.z += (a.bed.z - a.z) * k; a.y += (a.bed.y - a.y) * k; a.yaw += turn(a.bed.yaw, a.yaw) * k; a.hurt = Math.max(0, a.hurt - dt * 0.1); return; }
    if (a.up < 1) { a.up = Math.min(1, a.up + dt / 1.3); return; }
    if (a.mood === "home" && a.in === a.home && apart(a, a.bed) < 1.3) { a.mood = "rest"; return; }
    const S = DEAD[a.kind], p = a.at, chase = a.mood === "after" && !!p, off = p ? apart(a, p) : Infinity, king = a.kind === "king", held = a.draw !== undefined || a.hit !== undefined;
    // walking (and does it get on?)
    if (a.mood === "home" || a.mood === "walk") { a.squeeze = (a.squeeze ?? 0) - dt; a.mark ??= [a.x, a.z, 0]; if ((a.mark[2] += dt) > 3) { if (Math.hypot(a.x - a.mark[0], a.z - a.mark[1]) < 0.8 && a.v > 0.3) { a.squeeze = 4; a.other = !a.other; } a.mark = [a.x, a.z, 0]; } }
    const to = chase ? p.in : a.mood === "home" ? a.home : insideOf(a.tx, LEVEL, a.tz), n = this.round(a, this.way(a, a.tx, a.tz, to)), dx = n.x - a.x, dz = n.z - a.z, d = Math.hypot(dx, dz), face = chase && off < 3 ? Math.atan2(p.x - a.x, p.z - a.z) : Math.atan2(dx, dz);
    if (d > 0.1 && a.hit === undefined) a.yaw += clamp(turn(face, a.yaw) * 5, -3.2, 3.2) * dt;
    let want = chase ? S.pace * (restless() ? 1.2 : 1) : a.mood === "home" ? 1.5 : 0.8;
    if (chase ? off < S.reach * 0.75 : d < 0.4) want = 0; if (held) want *= 0.15; if (a.stun > 0) want = 0;
    want *= clamp(1.3 - Math.abs(turn(face, a.yaw)) * 0.8, 0, 1);
    a.v += (want - a.v) * Math.min(1, dt * 4); a.ph += dt * (2.2 + a.v * 1.7) * (a.v > 0.05 ? 1 : 0);
    let x = a.x + Math.sin(a.yaw) * a.v * dt, z = a.z + Math.cos(a.yaw) * a.v * dt;
    if (a.back) { x += a.back[0] * dt; z += a.back[1] * dt; const k = Math.exp(-dt * 7); a.back = Math.hypot(...a.back) < 0.2 ? undefined : [a.back[0] * k, a.back[1] * k]; }
    for (const o of this.all) if (o !== a && o.mood !== "ash" && o.mood !== "rest" && o.fell < 0.5) { const e = apart(o, { x, z }), room = 1.1; if (e < room && e > 0.01) { x += ((x - o.x) / e) * dt * 1.2; z += ((z - o.z) / e) * dt * 1.2; } }
    const f = this.burning(x, z, king ? 4 : FEARS); if (f) { const e = Math.hypot(a.x - f.x, a.z - f.z) || 1, r = king ? 4 : FEARS; if (e < r) { x = a.x + ((a.x - f.x) / e) * dt * 2.4; z = a.z + ((a.z - f.z) / e) * dt * 2.4; } else { x = a.x; z = a.z; } a.draw = undefined; }
    if (Math.hypot(x - B.x, z - B.z) < GROUND + 1) this.put(a, x, z);
    const fl = this.floor(a); a.y += (fl - a.y) * Math.min(1, dt * 10);
    // striking
    if (a.hit !== undefined) { if ((a.hit += dt) > HIT + 0.25) { a.hit = undefined; a.bite = S.rest; } return; }
    if (!chase || a.stun > 0) { a.draw = undefined; return; }
    const level = Math.abs(p.y - a.y) < 1.7, shown = Math.abs(turn(Math.atan2(p.x - a.x, p.z - a.z), a.yaw)) < 0.8;
    if (a.draw !== undefined) {
      if ((a.draw += dt) < S.wind) return; a.draw = undefined; a.hit = 0;
      if (off < S.reach + 0.35 && level && shown && p.in === a.in) { if (p === this.you) this.strike(a, c); else this.net.post?.({ k: "strike", to: p.seat, id: a.id, x: cm(a.x), z: cm(a.z) }); }
    } else if (a.bite <= 0 && level && shown && off < S.reach && p.in === a.in) { a.draw = 0; if (apart(a, this.you) < 25) sfx("growl", { rate: king ? 0.5 : 0.75, vol: 0.6 }); }
  }
  private strike(a: One, c: ExtraCtx) { if (!this.you.safe) { sfx("cast", { rate: 0.7 }); c.hurt?.(`the ${DEAD[a.kind].name}`, a.x, a.z, { harm: DEAD[a.kind].harm * (this.bare(a) ? 0.55 : 1), heavy: a.kind === "king" && !this.bare(a), blow: "blow", tip: "Run for a fire: the dead won't come near one. By day, creep past them" }); } }
  private floor(a: One) { return a.in ? LEVEL + 0.04 : topAt(a.x, a.z, this.heightAt(a.x, a.z)); }
  private toldAt = -99;
  private comes(a: One) { sfx("growl", { rate: 0.6 }); buzz(30); if (a.kind !== "king" && this.t - this.toldAt < 25) return; this.toldAt = this.t; this.ctx?.say(a.kind === "king" ? "👑 The king under the hill has seen you. Run for a fire, or for the daylight" : this.night ? "💀 One of the barrow-dead has seen you. It won't come near a fire" : "💀 The dead are awake! They won't follow you out into the daylight", 3.4); }

  // ── falling, burning ──
  private wound(a: One, much: number, blow: { stun: number; lays?: boolean; back?: [number, number] }, me: boolean): boolean {
    a.hurt += much; a.sore = 1; if (blow.stun) { a.stun = Math.max(a.stun, a.kind === "king" ? Math.min(0.5, blow.stun * 0.4) : blow.stun * 0.8); if (a.kind !== "king") a.draw = undefined; if (blow.back) a.back = blow.back; }
    if (a.mood === "rest") this.wake(a.home); else if (this.mine()) this.heed[a.home.id] = AWAKE;
    if (me || apart(a, this.you) < 40) sfx("struck", { rate: 0.8 });
    if (a.hurt < DEAD[a.kind].tough) { if (me) buzz(20); return false; }
    a.mood = "down"; a.t = RISES; a.fell = 0; a.up = 1; a.draw = a.hit = undefined; a.at = null; a.v = 0;
    if (blow.lays) { if (this.mine()) this.ashes(a, me ? this.you.seat : undefined); else a.mood = "burn", a.t = 2.4; if (me) this.rested(a); }
    else if (me) { buzz([20, 40, 40]); this.ctx?.say(this.burning(a.x, a.z, CATCH) ? "🔥 It falls by the fire, and takes light" : "💀 Down, but not for long. Burn it before it gets up!", 3); this.lastFell = a.id; }
    return true;
  }
  private lastFell = -1;
  /** it burns: ashes until so many days are past (`by`: the seat of whoever did it, if that is known) */
  private ashes(a: One, by?: number) {
    if (a.mood === "burn" || a.mood === "ash") return;
    a.mood = "burn"; a.t = 2.4; a.fell = 1; this.until[a.id] = this.day + (a.kind === "king" ? KING_BACK : BACK); this.save(); if (apart(a, this.you) < 40) sfx("cast", { rate: 0.5 });
    if (by === undefined && this.lastFell === a.id) { this.lastFell = -1; this.rested(a); }
    this.net.post?.({ k: "ash", l: this.until });
  }
  /** you put one to rest: what is in the ashes, and whoever asked it of you hears of it */
  private rested(a: One) {
    const c = this.ctx as PlaceCtx | null; if (!c?.give) return; const king = a.kind === "king", n = king ? 3 : 1;
    c.give(ASH, n); if (king) c.give("Hacksilver", 6); buzz([15, 30, 15]);
    c.say(king ? `👑 The king under the hill is ashes, for ${KING_BACK} days. +${n} bone ash · +6 hacksilver` : `💀 At rest, for ${BACK} days. +${n} bone ash`, 3.6); this.laid(a.kind, c);
  }

  // ── each frame ──
  update(dt: number, t: number, c: ExtraCtx) {
    dt = Math.min(dt, 0.1); this.t = t; this.ctx = c; const P = c.host.player, Y = this.you, v = dt > 0 ? Math.hypot(P.x - Y.x, P.z - Y.z) / dt : 0;
    Y.v += ((v < 14 ? v : 0) - Y.v) * Math.min(1, dt * 6); Y.x = P.x; Y.z = P.z; Y.y = P.footY; Y.safe = c.seated || P.swimming || !!c.away?.(); Y.low = !!P.low; Y.hush = c.hush?.() ?? 1; Y.seat = c.seat?.() ?? 0; Y.in = insideOf(Y.x, Y.y, Y.z);
    const near = Math.hypot(Y.x - B.x, Y.z - B.z) < NEAR;
    if (!near) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } this.folk = [Y]; if (this.all.some((a) => a.mood !== "rest" && a.mood !== "ash" && a.goal === undefined)) for (const a of this.all) if (a.mood !== "ash") { if (a.mood === "burn") a.mood = "ash"; else this.bed(a); } this.warned = false; this.heed = {}; return; }
    this.day = Math.floor(c.clock().day); this.fires = this.lit(); this.friends(c, dt);
    const mine = this.mine();
    if (mine) {
      for (const o of BARROWS) { // (what is heard in each tomb)
        let h = this.heed[o.id] ?? 0; const quiet = !this.folk.some((p) => p.in === o && !p.safe);
        for (const p of this.folk) if (p.in === o && !p.safe && p.v > 0.3) h += dt * p.v * p.hush * (p.low ? EAR.creep : p.v > 5 ? 1 : EAR.walk);
        const was = this.heed[o.id] ?? 0; h -= dt * (quiet ? 0.12 : EAR.forget); this.heed[o.id] = clamp(h, 0, AWAKE); if (was < 1 && h >= 1 && this.all.some((a) => a.home === o && a.mood === "rest")) this.wake(o);
      }
      for (const a of this.all) { a.goal = undefined; this.step(a, dt, c); }
    } else for (const a of this.all) this.trail(a, dt);
    if (this.night && !this.warned && Math.hypot(Y.x - B.x, Y.z - B.z) < GROUND + 26) { this.warned = true; sfx("howl", { rate: 0.6, vol: 0.6 }); c.say(restless() ? "💀 The barrows, on a winter night. They are all abroad. Stay by a fire" : "💀 Something is walking between the mounds. Keep to the road, or light a fire", 4); }
    this.draw(c, t); this.tell(dt, mine);
  }
  private stance(a: One): Stance {
    const S = DEAD[a.kind];
    if (a.mood === "down" || a.mood === "burn") return { down: a.fell, sway: this.t, bare: true };
    const king = a.kind === "king", hit = a.hit === undefined ? 0 : a.hit < HIT ? a.hit / HIT : 1 - (a.hit - HIT) / 0.25, draw = a.draw !== undefined ? Math.min(1, a.draw / (S.wind * 0.7)) : a.hit !== undefined ? 1 - Math.max(0, a.hit - HIT) / 0.25 : 0;
    return { walk: a.ph, pace: Math.min(1, a.v / 1.6), draw: clamp(draw, 0, 1), hit: clamp(hit, 0, 1), down: a.fell, rest: king ? 0 : 1 - a.up, sway: king && a.mood === "rest" ? 0 : this.t + a.id, hurt: a.sore, bare: this.bare(a) };
  }
  private draw(c: ExtraCtx, t: number) {
    let n = 0; const eye = c.host.aimFrom?.() ?? c.host.player.eye, seer = this.you.in, extra: number[] = []; this.sight.look(c.host);
    /** can what is in this tomb be seen from here: in it, or before its door */
    const open = (o: Barrow | null) => { if (!o || seer === o) return true; if (seer) return false; const [u, w] = inOwn(o, eye[0]!, eye[2]!); return w > o.m.mouth - 0.5 && Math.abs(u) < (w - o.m.cz) * 0.42 + 0.5; };
    const add = (kind: DeadKind, x: number, y: number, z: number, yaw: number, s: Stance) => {
      if (Math.hypot(x - eye[0]!, z - eye[2]!) > SEEN || !this.sight.sees(x, y + 1, z, 2.6)) return;
      const room = roomOf(kind); if (n + room > this.buf.length) { const b = new Float32Array((n + room) * 1.5 + 1000); b.set(this.buf.subarray(0, n)); this.buf = b; }
      n = drawDead(this.buf, n, kind, x, y, z, yaw, s);
    };
    for (const a of this.all) {
      if (a.mood === "ash" || !open(a.in)) continue;
      const lies = a.kind !== "king" && a.up < 1 && a.fell === 0; // (on its slab: the head to the back of the tomb)
      add(a.kind, a.x, a.y - (a.mood === "burn" ? Math.max(0, 2.4 - a.t) * 0.12 : 0) + (lies ? 0.02 * (1 - a.up) : 0), a.z, a.yaw, this.stance(a));
      if (a.mood === "burn") for (const [u, w] of [[0, 0.5], [0.15, -0.1], [-0.1, -0.6]] as const) { const [x, z] = within({ x: a.x, z: a.z, yaw: a.yaw }, u, w), T = new Tris(); flames(T, t + u * 9, 1.6 * Math.min(1, a.t), 0.4); puffs(T, t + w, 2, hex("#8a8a86")); put(T.a, x, a.y, z, 0, extra); }
    }
    TALKERS.forEach((k, i) => { const o = barrow(k.home); if (!open(o)) return; const p = this.talker(i), l = this.listens[i], yaw = l ? Math.atan2(l.x - p.x, l.z - p.z) : o.yaw + (k.kind === "weaver" ? 2.6 + Math.sin(t * 0.2) * 0.25 : Math.sin(t * 0.15) * 0.3); add(k.kind, p.x, p.y, p.z, yaw, { sway: t + i * 3, talk: l ? 1 : 0, look: l ? 0 : Math.sin(t * 0.3 + i) * 0.4 }); });
    if (extra.length) { if (n + extra.length > this.buf.length) { const b = new Float32Array(n + extra.length + 1000); b.set(this.buf.subarray(0, n)); this.buf = b; } this.buf.set(extra, n); n += extra.length; }
    if (n || this.mesh.length) { this.mesh = this.buf.subarray(0, n); this.v++; }
  }

  // ── talking ──
  private talker(i: number): Talker { const k = TALKERS[i]!, o = barrow(k.home), [x, z] = within(o, k.at.x, k.at.z); return { id: i, name: k.name, x, y: LEVEL + 0.04, z, host: true, talk: () => this.words(k.name) }; }
  talkerNear(x: number, z: number, reach = 2.2): Talker | null { let best: Talker | null = null; for (let i = 0; i < TALKERS.length; i++) { const p = this.talker(i), d = Math.hypot(p.x - x, p.z - z); if (d < reach) { reach = d; best = p; } } return best; }
  named(name: string): Talker | null { const i = TALKERS.findIndex((k) => k.name === name); return i < 0 ? null : this.talker(i); }
  talkerUnder(eye: readonly number[], dir: readonly number[], reach = 6): Talker | null { let best: Talker | null = null; for (let i = 0; i < TALKERS.length; i++) { const p = this.talker(i), d = rayPerson(eye, dir, p.x, p.y, p.z, reach); if (d !== null) { reach = d; best = p; } } return best; }
  listen(id: number, at: XZ | null) { this.listens[id] = at; }

  // ── fighting them ──
  private awake(a: One) { return a.mood !== "ash" && a.mood !== "burn" && a.mood !== "down"; }
  private back(a: One, x: number, z: number, blow: Blow): [number, number] { const w = Math.atan2(a.x - x, a.z - z), f = (blow.push ?? 0) * (a.kind === "king" ? 1.2 : 4); return [Math.sin(w) * f, Math.cos(w) * f]; }
  private meets(a: One, o: readonly number[], way: readonly number[]): { t: number; head: boolean } | null {
    // (an upright cylinder; lying on its slab, a low one)
    const g = SIZE(a.kind), R = 0.42 * g, tall = a.up < 0.5 && a.kind !== "king" ? 0.5 : 1.85 * g, ox = o[0]! - a.x, oz = o[2]! - a.z, A = way[0]! ** 2 + way[2]! ** 2, b = ox * way[0]! + oz * way[2]!, q = b * b - A * (ox * ox + oz * oz - R * R); if (A < 1e-9 || q < 0) return null;
    const t = Math.max(0, (-b - Math.sqrt(q)) / A), y = o[1]! + way[1]! * t - a.y; return t > 1 || y < -0.1 || y > tall ? null : { t, head: tall > 1 && y > tall * 0.8 };
  }
  readonly quarry: Quarry = {
    mark: (o, d, len) => { const way = d.map((x) => x * len); let best: number | null = null; for (const a of this.all) if (this.awake(a) && apart(a, { x: o[0]!, z: o[2]! }) < len + 2) { const m = this.meets(a, o, way); if (m && (best === null || m.t * len < best)) best = m.t * len; } return best; },
    struck: (a, b, _speed, shot: Shot) => {
      const way = b.map((x, k) => x - a[k]!); let who: One | null = null, at: { t: number; head: boolean } | null = null;
      for (const o of this.all) if (this.awake(o)) { const m = this.meets(o, a, way); if (m && (!at || m.t < at.t)) { who = o; at = m; } }
      if (!who || !at) return null; const much = (shot.lays ? LAID : shot.iron ? IRON : ARROW) * shot.harm * (at.head ? 1.6 : 1); return this.done(who, much, { stun: shot.stun ?? 0.15, lays: shot.lays });
    },
    cut: (x, z, yaw, blow) => {
      let who: One | null = null, near = blow.reach; const list: One[] = [], Y = insideOf(x, this.you.y, z);
      for (const a of this.all) if (this.awake(a) && a.in === Y) { const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), gap = d - 0.4 * SIZE(a.kind); if (gap < blow.reach && Math.abs(this.you.y - a.y) < 2.2 && (d < 0.9 || blow.sweep === "round" || Math.abs(turn(Math.atan2(-dx, -dz), yaw)) < 1.25)) { list.push(a); if (gap < near) { near = gap; who = a; } } }
      if (!who) return null; const all: Hit = { harm: 0, down: false };
      for (const a of blow.sweep ? list : [who]) { const h = this.done(a, blow.harm * (blow.lays ? LAID : IRON) * (a.mood === "after" ? blow.set ?? 1 : 1), { stun: blow.stun, lays: blow.lays, back: this.back(a, x, z, blow) }); all.harm += h.harm; all.down ||= h.down; }
      return all;
    },
    foes: (x, z, far) => {
      const out: Foe[] = [], Y = this.you.in;
      for (const a of this.all) if (this.awake(a) && a.in === Y && !(a.mood === "rest" && a.up < 0.5 && a.kind !== "king")) { const off = Math.hypot(a.x - x, a.z - z) - 0.4 * SIZE(a.kind); if (off < far && (a.mood !== "rest")) out.push({ x: a.x, z: a.z, off, name: DEAD[a.kind].name, icon: a.kind === "king" ? "👑" : "💀", left: Math.max(0, 1 - a.hurt / DEAD[a.kind].tough), threat: a.mood === "after" && (a.at === this.you || !this.mine()) }); }
      return out;
    },
    noticed: () => {
      const o = this.you.in; if (o && this.all.some((a) => a.home === o && a.mood === "rest")) return { icon: "💀", name: "sleeper", heed: Math.min(1, this.heed[o.id] ?? 0), gone: false };
      return null;
    },
    reel: (x, z, secs) => { let who: One | null = null, d = 3.4; for (const a of this.all) if (a.mood === "after") { const e = apart(a, { x, z }); if (e < d) { d = e; who = a; } } if (!who) return; who.draw = undefined; who.stun = secs; if (!this.mine()) this.ask(who, { k: "reel", s: secs }); },
  };
  private done(a: One, much: number, o: { stun: number; lays?: boolean; back?: [number, number] }): Hit {
    const left = Math.max(0, DEAD[a.kind].tough - a.hurt), down = this.wound(a, much, o, true); if (!this.mine()) { this.ask(a, { k: "hit", n: cm(much), s: o.stun, l: o.lays ? 1 : 0, ...(o.back ? { u: o.back.map(cm) } : {}) }); a.held = this.t + 1.2; }
    return { harm: Math.min(left, much), down };
  }
  /** (quests.ts) the nearest of them still about */
  nearest(king: boolean): XZ | null { let best: One | null = null, d = Infinity; for (const a of this.all) if (a.mood !== "ash" && a.mood !== "burn" && (a.kind === "king") === king) { const e = apart(a, this.you); if (e < d) { d = e; best = a; } } if (!best) return null; if (best.in && this.you.in !== best.in) { const [x, z] = within(best.in, 0, best.in.m.R + 1); return { x, z }; } return { x: best.x, z: best.z }; }

  acts(c: PlaceCtx): PlaceAct[] {
    const p = c.me, a = this.all.find((o) => o.mood === "down" && Math.hypot(o.x - p.x, o.z - p.z) < 2.6 && Math.abs(o.y - p.footY) < 1.8); if (!a) return [];
    const k = KINDLING.find((q) => (c.bag[q] ?? 0) >= 1);
    return [{ id: "dead:burn", icon: "🔥", label: k ? `Burn it · 1 ${k.toLowerCase()}` : "Burn it: you need wood", when: ["free", "carry", "cart"], go: () => {
      if (a.mood !== "down") return; if (!k || !c.take(k, 1)) { c.say("Nothing to burn it with. A piece of wood would do, or candles", 2.4); return; }
      c.sound("knock"); this.lastFell = -1; if (this.mine()) this.ashes(a, this.you.seat); else { a.mood = "burn"; a.t = 2.4; a.held = this.t + 3; this.ask(a, { k: "burn" }); } this.rested(a);
    } }];
  }

  // ── playing together ──
  private keeper() { return Math.min(...this.folk.map((p) => p.seat)); }
  private mine() { return this.keeper() === this.you.seat; }
  private friends(c: ExtraCtx, dt: number) {
    const list = (c.friends?.() ?? []).filter((f) => Math.hypot(f.x - B.x, f.z - B.z) < NEAR); if (!list.length && this.folk.length === 1) return;
    this.folk = [this.you, ...list.map((f) => { const p = this.folk.find((o) => o !== this.you && o.seat === f.seat) ?? { seat: f.seat, x: f.x, y: f.y, z: f.z, v: 0, safe: true, low: false, hush: 1, in: null }, v = dt > 0 ? Math.hypot(f.x - p.x, f.z - p.z) / dt : 0; p.v += ((v < 14 ? v : 0) - p.v) * Math.min(1, dt * 6); p.x = f.x; p.y = f.y; p.z = f.z; p.safe = f.safe; p.low = !!f.low; p.hush = f.hush ?? 1; p.in = insideOf(f.x, f.y, f.z); return p; })];
  }
  private ask(a: One, m: Record<string, unknown>) { this.net.post?.({ ...m, to: this.keeper(), id: a.id }); }
  private tell(dt: number, mine: boolean) {
    if (!mine || this.folk.length < 2 || !this.net.post || (this.tellT -= dt) > 0) return; this.tellT = TELL;
    this.net.post({ k: "are", l: this.all.map((a) => [cm(a.x), cm(a.y), cm(a.z), cm(a.yaw), cm(a.v), MOODS.indexOf(a.mood), a.in ? BARROWS.indexOf(a.in) : -1, cm(a.hurt), cm(a.up), a.draw === undefined ? -1 : cm(a.draw), a.at?.seat ?? -1]) }, true);
  }
  private trail(a: One, dt: number) {
    a.sore = Math.max(0, a.sore - dt * 3); a.t -= dt; if (a.mood === "down" || a.mood === "burn") a.fell = Math.min(1, a.fell + dt * 2); else a.fell = Math.max(0, a.fell - dt); if (a.mood === "burn" && a.t <= 0) a.mood = "ash";
    if (a.draw !== undefined && (a.draw += dt) > DEAD[a.kind].wind) { a.draw = undefined; a.hit = 0; } if (a.hit !== undefined && (a.hit += dt) > HIT + 0.25) a.hit = undefined;
    const g = a.goal; if (!g) return; const k = Math.hypot(g[0]! - a.x, g[2]! - a.z) > 9 ? 1 : Math.min(1, dt * 7); a.x += (g[0]! - a.x) * k; a.y += (g[1]! - a.y) * k; a.z += (g[2]! - a.z) * k; a.yaw += turn(g[3]!, a.yaw) * k; a.ph += dt * (2.2 + a.v * 1.7) * (a.v > 0.05 ? 1 : 0);
  }
  readonly net: NetPart = {
    id: "dead",
    tell: () => ({ laid: this.until }), hear: (m) => { if (m.laid && typeof m.laid === "object") { this.lay(m.laid); this.save(); } },
    told: (m, from, me) => {
      if (m.k === "ash") { if (m.l && typeof m.l === "object") { const l = nums(m.l); for (const a of this.all) if (l[a.id] !== undefined && a.mood !== "ash" && a.mood !== "burn") { a.mood = "burn"; a.t = 2.4; } this.until = l; this.save(); } return; }
      if (m.k === "are") {
        if (this.mine() || !Array.isArray(m.l)) return;
        m.l.forEach((r: unknown, i: number) => { const a = this.all[i]; if (!a || !Array.isArray(r) || r.length !== 11 || !r.every(Number.isFinite)) return; const [x, y, z, yaw, v, mood, inn, hurt, up, draw, at] = r as number[]; a.goal = [x!, y!, z!, yaw!]; a.v = v!; a.in = BARROWS[inn!] ?? null; a.up = up!; a.at = this.folk.find((p) => p.seat === at) ?? null; if (a.held > this.t || !MOODS[mood!]) return; const now = MOODS[mood!]!; if (now === "burn" && a.mood !== "burn" && a.mood !== "ash") a.t = 2.4; if (now !== "burn" || a.mood !== "ash") a.mood = now; a.hurt = hurt!; if (draw! >= 0 && a.draw === undefined && a.hit === undefined) a.draw = draw; });
        return;
      }
      if (m.to !== me) return;
      const a = this.all[m.id as number];
      if (m.k === "comes" && a) this.comes(a);
      else if (m.k === "strike" && a && this.ctx) { this.strike({ ...a, x: +m.x, z: +m.z }, this.ctx); }
      else if (!this.mine()) return;
      else if (m.k === "stir" && BARROWS.some((o) => o.id === m.home)) this.stir(m.home, !!m.low);
      else if (!a) return;
      else if (m.k === "reel" && m.s > 0) { a.draw = undefined; a.stun = Math.min(6, +m.s); }
      else if (m.k === "burn") { if (a.mood === "down") this.ashes(a, from); }
      else if (m.k === "hit" && this.awake(a) && Number.isFinite(m.n) && m.n > 0) { const u = Array.isArray(m.u) && m.u.length === 2 && m.u.every(Number.isFinite) ? [clamp(m.u[0], -9, 9), clamp(m.u[1], -9, 9)] as [number, number] : undefined; this.wound(a, Math.min(9, m.n), { stun: clamp(+m.s || 0, 0, 6), lays: !!m.l, back: u }, false); if (a.mood === "burn") { /* (it was theirs: they have what is in the ashes) */ } }
    },
    left: () => { for (const a of this.all) a.goal = undefined; },
  };
}
