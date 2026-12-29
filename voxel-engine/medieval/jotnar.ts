/**
 * The giants of the pass (giants-pass.ts), moving: the three who will talk, and try you at lifting, riding and eating;
 * and the two frost giants, who come for whoever walks on their ground. A frost giant is slow, and shows what it means
 * to do: the club goes up, a shadow lies where it will land, and you have a second to be elsewhere (or a shield up).
 * It never leaves its ground. Walk softly round it, pay the toll, blow the horn to draw it off, or beat it: beaten, it
 * goes down on one knee and gives you iron, and keeps the peace till tomorrow.
 *
 * Every giant is posed out of its twelve pieces each frame (jotun.ts), with fewer triangles the farther off it is.
 * Online, one player's device (the lowest seat near) moves the frost giants and tells the others; whether a club lands
 * on you is worked out on your own.
 */
import { sfx } from "../game/audio";
import { buzz } from "../game/haptics";
import type { Blow, Hit, Shot } from "../game/arms";
import type { Foe } from "../game/fight";
import type { Extra, ExtraCtx, Guide, Noticed, Quarry } from "../game/layout";
import { put } from "../game/models";
import type { PlaceAct, PlaceCtx } from "../game/places";
import { WIND } from "../game/breath";
import { setting } from "../game/setting";
import type { Talk, Talker, TalkInteraction } from "../game/talk";
import { Tris, hex, rng } from "../farm/farm-scene";
import type { Low } from "../farm/lowmesh";
import type { NetPart } from "../farm/scene";
import { Sight } from "../farm/sight";
import { inR } from "../island/chain/kit";
import { CRAG, boulder } from "./giant";
import { BONFIRE_AT, HOARD, HOARD_AT, LEVER, LEVERS, MOOT_Y, RACE, RIME, RIME_Y, START_AT, SHELTER_AT, THEIRS, TOLL_AT, TROUGH, TROUGH_AT, TURN_AT, by } from "./giants-pass";
import { M } from "./kit";
import { PIECES, TALL, giant, posed, type GiantKind, type GiantRole, type Piece, type Pose } from "./jotun";

type V3 = readonly [number, number, number];
import type { Fallen } from "./dead";
type Mood = "watch" | "roam" | "chase" | "wind" | "rest" | "kneel" | "lured" | "peace";
const MOODS: readonly Mood[] = ["watch", "roam", "chase", "wind", "rest", "kneel", "lured", "peace"];
/** who lives at the pass. Which look each has is only the second word here: "rime" (ice and white hair), "stone" (rock and moss) or "elk" (antlers and hooves) */
export const GIANTS = [
  { name: "Hrimnir", kind: "rime", role: "guard", x: 1362, z: -17, yaw: 2.6 }, { name: "Hrimgerd", kind: "rime", role: "guard", x: 1370, z: -4, yaw: -2.2 },
  { name: "Bergel", kind: "stone", role: "trader", x: SHELTER_AT.x, z: SHELTER_AT.z + 0.9, yaw: 0 }, { name: "Aurnir", kind: "elk", role: "wrestler", x: LEVERS[1]!.x - LEVER.arm * LEVERS[1]!.big - 1.5, z: LEVERS[1]!.z, yaw: Math.PI / 2 },
  { name: "Ofoti", kind: "elk", role: "eater", x: TROUGH_AT.x + TROUGH.half + 1.7, z: TROUGH_AT.z, yaw: -Math.PI / 2 }, { name: "Hrossthjof", kind: "elk", role: "rider", x: 1294.4, z: -103.4, yaw: -2.0 },
] as const satisfies readonly { name: string; kind: GiantKind; role: GiantRole; x: number; z: number; yaw: number }[];

/** the frost giants: how fast one walks, how much harm fells it, how far off it notices you (walking, creeping), how long the club is up, how far ahead it lands and how wide; how long it leans on it after */
const RUN = 3.6, STROLL = 1.3, TOUGH = 12, SEES = 14, CREEPS = 5, WINDUP = 1.15, LOCK = 0.45, REACH = 3.3, WIDE = 1.7, LEANS = 1.5, HARM = 1.25;
/** the horn holds them this long, and may be blown again after so long (s) */
const LURED = 45, HORN_AGAIN = 150;
/** what each contest needs, and what a win is worth after the first */
const LIFT_SECS = 13, HEAVE = 0.044, SINK = 0.07, BITES = 9, HIS_BITE = 2.3, HIS_PACE = 8.9, AGAIN_PAYS = 40;
export const SPOILS = { iron: 3, coins: 40 }, HOARDED = 90;
export const TOLL = [["Ale", 1], ["Ham", 1], ["Roast meat", 2], ["Wine", 1]] as const;
export type Contest = "lift" | "race" | "eat";
type Bout = { k: Contest; t: number; mine: number; his: number; leg: number; chew: number; ready: number; choke: number; off: number; from: number };

type G = { i: number; name: string; kind: GiantKind; role: GiantRole; home: { x: number; z: number; yaw: number }; x: number; y: number; z: number; yaw: number; v: number; ph: number; mood: Mood; t: number; hurt: number; heed: number; aim: { x: number; z: number }; to: { x: number; z: number } | null; at: number; sore: number; struck: boolean; goal: readonly number[] | null; face: { x: number; z: number } | null; pose: Record<Piece, [number, number, number]> & { shift: [number, number, number] } };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), turnTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const zero = () => Object.fromEntries([...PIECES, "shift"].map((k) => [k, [0, 0, 0]])) as unknown as G["pose"];

// ───────────────────────── how they stand and move ─────────────────────────
const STAND: Record<GiantRole, Pose> = {
  guard: { hips: [0.02, 0, 0], chest: [0.16, -0.12, 0], head: [-0.12, 0.12, 0], armR: [-0.35, 0, -0.28], foreR: [-0.75, 0, 0.1], armL: [0.1, 0, 0.3], foreL: [-0.5, 0, -0.15], legL: [-0.12, 0.15, 0.13], shinL: [0.12, 0, -0.08], legR: [0.05, -0.2, -0.13], shinR: [0.1, 0, 0.08] },
  trader: { chest: [0.12, 0.05, 0], head: [-0.02, -0.1, 0.04], armR: [-0.7, 0, -0.35], foreR: [-0.95, 0, 0.1], armL: [-0.15, 0, 0.2], foreL: [-1.1, 0, -0.5], legL: [-0.05, 0.15, 0.1], shinL: [0.06, 0, -0.05], legR: [0.04, -0.15, -0.1], shinR: [0.04, 0, 0.05] },
  wrestler: { chest: [0.06, 0, 0], head: [-0.02, 0, 0], armR: [0.05, 0, -0.4], foreR: [-1.0, 0, 0.8], armL: [0.05, 0, 0.4], foreL: [-1.0, 0, -0.8], legL: [-0.03, 0.2, 0.16], shinL: [0.05, 0, -0.08], legR: [-0.03, -0.2, -0.16], shinR: [0.05, 0, 0.08] },
  rider: { chest: [0.02, 0, 0], head: [-0.06, 0, 0], armR: [0.1, 0, -0.3], foreR: [-0.35, 0, 0.1], armL: [0.1, 0, 0.3], foreL: [-0.35, 0, -0.1], legL: [-0.1, 0.12, 0.1], shinL: [0.12, 0, -0.05], legR: [0.06, -0.15, -0.1], shinR: [0.08, 0, 0.05] },
  // (he sits at the end of the trough, his legs either side of it)
  eater: { shift: [0, -2.45, 0], hips: [-0.06, 0, 0], chest: [0.2, 0, 0], head: [-0.05, 0, 0], jaw: [0.05, 0, 0], armR: [-0.45, 0, -0.3], foreR: [-0.9, 0, 0.35], armL: [-0.55, 0, 0.35], foreL: [-0.85, 0, -0.4], legL: [-1.42, 0.62, 0], shinL: [0.12, 0, 0], legR: [-1.42, -0.62, 0], shinR: [0.12, 0, 0] },
};
const KNEEL: Pose = { shift: [0, -1.42, 0], chest: [0.34, 0, 0], head: [0.3, 0, 0], armR: [-0.55, 0, -0.25], foreR: [-0.9, 0, 0.1], armL: [-0.75, 0, 0.2], foreL: [-0.6, 0, -0.35], legL: [-1.42, 0.2, 0.05], shinL: [1.42, 0, 0], legR: [0.05, -0.12, -0.05], shinR: [1.5, 0, 0] };
/** the club back over the shoulder; and down */
const RAISED: Pose = { hips: [-0.05, -0.25, 0], chest: [-0.28, -0.2, 0], head: [0.2, 0.2, 0], armR: [-2.75, 0, -0.25], foreR: [-0.95, 0, 0], armL: [-0.9, 0, 0.5], foreL: [-0.7, 0, -0.3], legL: [-0.45, 0.1, 0.1], shinL: [0.3, 0, 0], legR: [0.3, -0.15, -0.1], shinR: [0.2, 0, 0] };
const STRUCK: Pose = { shift: [0, -0.35, 0.2], hips: [0.12, 0.15, 0], chest: [0.72, 0.15, 0], head: [-0.4, -0.1, 0], armR: [-0.85, 0, 0.12], foreR: [0.35, 0, 0], armL: [0.35, 0, 0.45], foreL: [-0.7, 0, 0], legL: [-0.65, 0.1, 0.1], shinL: [0.55, 0, 0], legR: [0.35, -0.15, -0.1], shinR: [0.35, 0, 0] };
const plus = (a: Pose, b: Pose): Pose => { const o: Record<string, readonly [number, number, number]> = { ...a } as never; for (const [k, v] of Object.entries(b)) { const p = o[k] ?? [0, 0, 0]; o[k] = [p[0] + v[0], p[1] + v[1], p[2] + v[2]]; } return o as Pose; };
const stride = (ph: number, k: number): Pose => { const s = Math.sin(ph), c = Math.cos(ph); return { shift: [0, -0.1 * k + Math.abs(c) * 0.12 * k, 0], hips: [0.05 * k, 0.1 * s * k, 0.03 * c * k], chest: [0.1 * k, -0.2 * s * k, 0], legL: [-0.55 * s * k, 0, 0], shinL: [Math.max(0, c) * 0.9 * k, 0, 0], legR: [0.55 * s * k, 0, 0], shinR: [Math.max(0, -c) * 0.9 * k, 0, 0], armL: [0.4 * s * k, 0, 0], armR: [-0.35 * s * k, 0, 0] }; };

// ───────────────────────── fewer triangles, farther off ─────────────────────────
type Lod = Record<Piece | "held", Float32Array>;
/** corners nearer than `cell` drawn together, and what is flat after that left out */
function coarse(t: ArrayLike<number>, cell: number): Float32Array {
  const at = new Map<string, number[]>(), key = (i: number) => `${Math.round(t[i]! / cell)},${Math.round(t[i + 1]! / cell)},${Math.round(t[i + 2]! / cell)}`, out: number[] = [];
  if (cell) for (let i = 0; i < t.length; i += 12) for (let q = 0; q < 9; q += 3) { const k = key(i + q), a = at.get(k); if (a) { a[0]! += t[i + q]!; a[1]! += t[i + q + 1]!; a[2]! += t[i + q + 2]!; a[3]!++; } else at.set(k, [t[i + q]!, t[i + q + 1]!, t[i + q + 2]!, 1]); }
  for (let i = 0; i < t.length; i += 12) {
    const k = cell ? [key(i), key(i + 3), key(i + 6)] : []; if (cell && (k[0] === k[1] || k[1] === k[2] || k[0] === k[2])) continue;
    for (let q = 0; q < 3; q++) { const a = cell ? at.get(k[q]!)! : null; out.push(a ? a[0]! / a[3]! : t[i + q * 3]!, a ? a[1]! / a[3]! : t[i + q * 3 + 1]!, a ? a[2]! / a[3]! : t[i + q * 3 + 2]!, t[i + 9]!, t[i + 10]!, t[i + 11]!, 1); }
  }
  return new Float32Array(out);
}
const CELLS = [0, 0.13, 0.3], NEAR = 16, MID = 48, SHOWS = 420;
const made = new Map<string, { of: Record<string, Low | null>; lods: (Lod | null)[] }>();
/** one giant's pieces at a level: made the first time they are asked for */
function lodOf(kind: GiantKind, role: GiantRole, l: number): Lod {
  const id = `${kind}/${role}`; let m = made.get(id); if (!m) made.set(id, (m = { of: giant(kind, role), lods: [null, null, null] }));
  return (m.lods[l] ??= Object.fromEntries(Object.entries(m.of).map(([k, v]) => [k, v ? coarse(v.t, CELLS[l]!) : new Float32Array(0)])) as Lod);
}

export class Jotnar implements Extra, TalkInteraction {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private buf = new Float32Array(200000); private n = 0; private sight = new Sight(); private t = 0; private still = 0;
  readonly all: G[] = GIANTS.map((g, i) => ({ i, name: g.name, kind: g.kind, role: g.role, home: { x: g.x, z: g.z, yaw: g.yaw }, x: g.x, y: 0, z: g.z, yaw: g.yaw, v: 0, ph: i * 1.3, mood: "watch", t: 4 + i * 3, hurt: 0, heed: 0, aim: { x: g.x, z: g.z }, to: null, at: 0, sore: 0, struck: false, goal: null, face: null, pose: zero() }));
  private guards = this.all.filter((g) => g.role === "guard");
  /** their clubs, and whether they have let go of them (spoils.ts) */
  get fallen(): Fallen[] { return this.guards.map((g, i) => ({ key: `giant-${i}`, weapon: "rime-club", down: g.mood === "kneel", up: false, home: false, x: g.x, y: g.y, z: g.z, yaw: g.yaw })); }
  /** the day (+1) the toll was last paid, each guard was last beaten, and the hoard last robbed */
  private shared = { paid: 0, beat: [0, 0] as number[] };
  /** the day (+1) you last took each thing, and how often you have won each contest */
  private own: Record<string, number> = {};
  private day = 0; private horn = -1e9; private c: PlaceCtx | null = null; private talkAt = false;
  bout: Bout | null = null;
  constructor(private h: (x: number, z: number) => number, private hears: (who: string, g: Jotnar) => Talk) {
    for (const g of this.all) g.y = h(g.x, g.z);
    try { this.hear(JSON.parse(localStorage.getItem(this.key) ?? "{}")); Object.assign(this.own, JSON.parse(localStorage.getItem(this.mineKey) ?? "{}")); } catch { /* nothing remembered */ }
  }
  /** (what you won is your own, and goes with you to a friend's land: game/saves.ts) */
  private readonly key = `${setting.save}island-giants-1`; private readonly mineKey = `${setting.save}island-giant-wins-1`;
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.shared)); localStorage.setItem(this.mineKey, JSON.stringify(this.own)); } catch { /* private mode */ } }
  private hear(m: Record<string, any>) { if (Number.isFinite(m.paid)) this.shared.paid = m.paid; if (Array.isArray(m.beat)) this.shared.beat = [0, 1].map((i) => (Number.isFinite(m.beat[i]) ? m.beat[i] : 0)); }

  // ── what stands between you and them ──
  get today() { return this.day + 1; }
  paid() { return this.shared.paid === this.today; }
  beaten(i: number) { return this.shared.beat[i] === this.today; }
  /** nobody up there will hurt you today */
  calm() { return this.paid() || (this.beaten(0) && this.beaten(1)); }
  pay() { this.shared.paid = this.today; this.save(); for (const g of this.guards) if (g.mood !== "kneel") this.set(g, "peace", 0); }
  /** you took what was theirs, or struck one of them */
  wrong() { if (!this.paid()) return false; this.shared.paid = 0; this.save(); for (const g of this.guards) if (g.mood === "peace") this.set(g, "watch", 0); return true; }
  rouse() { this.net.post?.({ k: "rouse" }); this.roused(); }
  private roused() { for (const g of this.guards) if (g.mood !== "kneel" && this.trouble(this.me)) { g.heed = 1; this.set(g, "chase", 0); g.at = this.me.seat; } }
  /** the horn: a call from the far end of the cliff, that they both go to look into */
  blow(): string {
    if (this.t - this.horn < HORN_AGAIN) return "📣 The echo is still going round. Give it a while";
    this.horn = this.t; this.net.post?.({ k: "horn" }); this.lure();
    return this.calm() ? "📣 It booms off the cliff and comes back twice. Hrimnir waves" : "📣 It booms off the cliff, and seems to come from the far side. Up above, two heavy pairs of feet go to look";
  }
  private lure() { for (const g of this.guards) if (g.mood !== "kneel" && g.mood !== "peace") { this.set(g, "lured", LURED); g.heed = 0; } }
  /** once a day, of each thing */
  took(k: string) { return this.own[k] === this.today; }
  take(k: string) { this.own[k] = this.today; this.save(); }
  /** have you ever? */
  ever(k: string) { return !!this.own[k]; }
  /** something said by the way, not in a talk */
  tells(text: string) { this.c?.say(text, 3); }
  /** a pick on their rock: whichever of them is near turns to look */
  noise(at: { x: number; z: number }) { for (const g of this.guards) if (apart(g, at) < 15) g.heed = Math.min(1, g.heed + 0.45); }
  wins(k: Contest) { return this.own[`won-${k}`] ?? 0; }
  /** (a prize you have already, from a game before this was kept, is not given twice) */
  private won(k: Contest, c: PlaceCtx) {
    const first = !this.wins(k); this.own[`won-${k}`] = this.wins(k) + 1; c.sound("bell"); buzz([30, 40, 30, 40, 80]);
    if (first) { const [deed, said] = PRIZE[k]; if (deed) c.gain?.(deed); c.say(said, 6); }
    else if (!this.took(`pay-${k}`)) { this.take(`pay-${k}`); c.paid(AGAIN_PAYS); c.say(`🥇 You win again! +${AGAIN_PAYS} 🪙`, 3); } else c.say("🥇 You win again! “No more coins today. My purse is only so big”", 3);
    this.save();
  }

  // ── who is about ──
  private me = { seat: 0, x: 0, y: 0, z: 0, v: 0, low: false, safe: true }; private folk = [this.me];
  /** is somebody where the frost giants would mind it? */
  private trouble(p: { x: number; z: number; y: number; safe: boolean }) { return !p.safe && inR(p.x, p.z, THEIRS) && Math.abs(p.y - RIME_Y) < 4; }
  private see(c: ExtraCtx, dt: number) {
    const P = c.host.player, Y = this.me, v = dt > 0 ? Math.hypot(P.x - Y.x, P.z - Y.z) / dt : 0; Y.v += ((v < 16 ? v : 0) - Y.v) * Math.min(1, dt * 6);
    Y.x = P.x; Y.y = P.footY; Y.z = P.z; Y.low = !!P.low; Y.safe = !!c.away?.(); Y.seat = c.seat?.() ?? 0;
    const F = c.friends?.() ?? []; if (!F.length && this.folk.length === 1) return;
    this.folk = [Y, ...F.map((f) => { const o = this.folk.find((q) => q !== Y && q.seat === f.seat) ?? { seat: f.seat, x: f.x, y: f.y, z: f.z, v: 0, low: false, safe: true }, w = dt > 0 ? Math.hypot(f.x - o.x, f.z - o.z) / dt : 0; o.v += ((w < 16 ? w : 0) - o.v) * Math.min(1, dt * 6); o.x = f.x; o.y = f.y; o.z = f.z; o.low = !!f.low; o.safe = f.safe; return o; })];
  }
  /** does this device move the frost giants? (the lowest seat of those near them) */
  private mine() { const R = { x: (RIME.x0 + RIME.x1) / 2, z: (RIME.z0 + RIME.z1) / 2 }; return !this.folk.some((p) => p !== this.me && p.seat < this.me.seat && apart(p, R) < 160); }

  // ── the frost giants ──
  private set(g: G, mood: Mood, t: number) { g.mood = mood; g.t = t; g.struck = false; g.to = null; if (mood === "kneel" || mood === "peace") g.heed = 0; }
  private walk(g: G, to: { x: number; z: number }, pace: number, dt: number, near = 0.4) {
    const d = apart(g, to); if (d <= near) { g.v += (0 - g.v) * Math.min(1, dt * 6); return true; }
    const w = Math.atan2(to.x - g.x, to.z - g.z), off = turnTo(w, g.yaw); g.yaw += clamp(off, -dt * 2.1, dt * 2.1);
    g.v += (pace * Math.max(0, Math.cos(off)) - g.v) * Math.min(1, dt * 3.5);
    const s = Math.min(g.v * dt, d); g.x += Math.sin(g.yaw) * s; g.z += Math.cos(g.yaw) * s;
    if (g.role === "guard") { g.x = clamp(g.x, RIME.x0 + 1, RIME.x1 - 1.6); g.z = clamp(g.z, RIME.z0 + 0.6, RIME.z1 - 1); }
    return false;
  }
  private guard(g: G, dt: number, i: number) {
    g.t -= dt; g.sore = Math.max(0, g.sore - dt);
    if (this.beaten(i)) { if (g.mood !== "kneel") this.set(g, "kneel", 0); g.v = 0; return; }
    if (g.mood === "kneel") { this.set(g, "watch", 3); g.hurt = 0; }
    if (this.paid()) { if (g.mood !== "peace") this.set(g, "peace", 0); g.hurt = Math.max(0, g.hurt - dt); const s = i ? 1 : -1; if (this.walk(g, { x: BONFIRE_AT[0] + s * 3.7, z: BONFIRE_AT[1] + 0.6 }, STROLL * 1.4, dt)) this.turn(g, Math.atan2(-s, -0.16), dt); return; }
    if (g.mood === "peace") this.set(g, "watch", 2);
    // whom it minds: the nearest on its ground
    let Y = this.folk[0]!, off = Infinity; for (const p of this.folk) if (this.trouble(p) && apart(p, g) < off) { Y = p; off = apart(p, g); }
    const about = off < Infinity;
    if (g.mood === "wind") {
      if (g.t > LOCK && about) { this.turn(g, Math.atan2(Y.x - g.x, Y.z - g.z), dt * 1.4); g.aim = { x: g.x + Math.sin(g.yaw) * REACH, z: g.z + Math.cos(g.yaw) * REACH }; }
      g.v = 0; if (g.t <= 0) this.set(g, "rest", LEANS); return;
    }
    if (g.mood === "rest") { g.v = 0; if (g.t <= 0) this.set(g, about ? "chase" : "watch", 2); return; }
    if (g.mood === "chase") {
      if (!about) { this.set(g, "watch", 4); g.heed = 0; if (apart(this.me, g) < 40) { sfx("growl", { rate: 0.55, vol: 1.1 }); this.c?.say(`🗿 ${g.name} stops at the edge of the snow, and goes no further`, 2.6); } return; }
      g.at = Y.seat; const w = Math.atan2(Y.x - g.x, Y.z - g.z);
      if (off < REACH + 0.5) { g.v += (0 - g.v) * Math.min(1, dt * 6); this.turn(g, w, dt); if (Math.abs(turnTo(w, g.yaw)) < 0.5) { this.set(g, "wind", WINDUP); g.aim = { x: g.x + Math.sin(g.yaw) * REACH, z: g.z + Math.cos(g.yaw) * REACH }; } }
      else this.walk(g, Y, RUN, dt, REACH);
      return;
    }
    // it notices whoever walks up to it; creeping, only from close by, and less from behind
    if (about) {
      const behind = Math.abs(turnTo(Math.atan2(Y.x - g.x, Y.z - g.z), g.yaw)) > 1.8 ? 0.55 : 1, far = (Y.low ? CREEPS : Y.v > 5 ? SEES * 1.35 : SEES) * behind * (g.mood === "lured" ? 0.45 : 1);
      if (off < far) g.heed += dt * (Y.low ? 0.45 : 1.1) * (1.3 - off / far); else g.heed -= dt * 0.25;
    } else g.heed -= dt * 0.25;
    g.heed = Math.max(0, g.heed);
    if (g.heed >= 1) { g.heed = 1; this.set(g, "chase", 0); g.at = Y.seat; return; }
    if (g.heed > 0.35 && about) { g.v = 0; this.turn(g, Math.atan2(Y.x - g.x, Y.z - g.z), dt * 0.5); return; }
    if (g.mood === "lured") { const x = 1362.5 + i * 8; if (this.walk(g, { x, z: RIME.z1 - 1.2 }, RUN * 0.8, dt)) this.turn(g, 0.1, dt); if (g.t <= 0) this.set(g, "watch", 2); return; }
    if (g.mood === "roam") { if (!g.to) { const r = Math.random; g.to = { x: i ? 1364 + r() * 11 : 1354 + r() * 12, z: i ? -9 + r() * 10 : -19 + r() * 11 }; if (apart(g.to, { x: BONFIRE_AT[0], z: BONFIRE_AT[1] }) < 4 || apart(g.to, HOARD_AT) < 3) { g.to = null; return; } } if (this.walk(g, g.to, STROLL, dt) || g.t < -14) this.set(g, "watch", 4 + Math.random() * 6); return; }
    g.v += (0 - g.v) * Math.min(1, dt * 4); if (g.t <= 0) this.set(g, "roam", 0); g.hurt = Math.max(0, g.hurt - dt * 0.25);
  }
  private turn(g: G, w: number, dt: number) { g.yaw += clamp(turnTo(w, g.yaw), -dt * 2.1, dt * 2.1); }
  /** where another device says it is: gone to smoothly */
  private trail(g: G, dt: number) {
    g.t -= dt; const o = g.goal; if (!o) return; const k = Math.hypot(o[0]! - g.x, o[1]! - g.z) > 10 ? 1 : Math.min(1, dt * 7);
    g.x += (o[0]! - g.x) * k; g.z += (o[1]! - g.z) * k; g.yaw += turnTo(o[2]!, g.yaw) * k;
  }
  private slam(g: G, c: ExtraCtx) {
    const Y = this.me, d = apart(Y, g.aim), near = apart(Y, g); if (near < 60) { sfx("treefall", { vol: clamp(1.2 - near / 60, 0.1, 1), rate: 0.7 }); if (near < 14) buzz(70); }
    if (this.trouble(Y) && d < WIDE && Math.abs(Y.y - this.h(g.aim.x, g.aim.z)) < 1.6) c.hurt?.(`the frost giant`, g.x, g.z, { harm: HARM, heavy: true, blow: "club", tip: "Move when the club goes up, pay their toll at the flat stone, or blow the horn and creep past" });
  }

  update(dt: number, t: number, c: ExtraCtx) {
    dt = Math.min(dt, 0.1); this.t = t; const { day } = c.clock(), P = c.host.player, d0 = Math.hypot(P.x - 1335, P.z + 40);
    this.day = Math.floor(day); this.see(c, dt); this.play(dt, c);
    const racing = this.bout?.k === "race";
    if (d0 > SHOWS + 60 && !racing) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    const mine = this.mine();
    this.guards.forEach((g, i) => {
      const was = g.mood; if (mine) this.guard(g, dt, i); else this.trail(g, dt);
      if (g.mood === "rest" && !g.struck) { g.struck = true; this.slam(g, c); }
      if (was !== g.mood && g.mood === "chase" && was !== "rest" && apart(g, this.me) < 45) { sfx("growl", { rate: 0.5, vol: 1.2 }); if (g.at === this.me.seat) c.say(`🗿 ${g.name} has seen you! Get off the snow, or watch for the club`, 3); }
      if (was !== g.mood && g.mood === "wind" && apart(g, this.me) < 30) sfx("creak", { rate: 0.6 });
    });
    if (mine) this.tell(dt);
    for (const g of this.all) if (g.role !== "guard" && !(racing && g.role === "rider")) { // (back home, and facing whoever they talk to)
      if (apart(g, g.home) > 0.5) this.walk(g, g.home, 5, dt); else { g.v = 0; if (g.role !== "eater" && g.role !== "wrestler") this.turn(g, g.face ? Math.atan2(g.face.x - g.x, g.face.z - g.z) : g.home.yaw, dt); }
    }
    // (you look up at whom you talk to)
    if (this.talkAt) { this.talkAt = false; P.pitch = 0.55; }
    // (a long way off, they are drawn afresh ten times a second)
    if (d0 > 150 && !racing && (this.still += dt) < 0.1) return; const dd = this.still > 0.1 ? this.still : dt; this.still = 0;
    this.n = 0; this.sight.look(c.host); const eye = c.host.aimFrom?.() ?? P.eye;
    for (const g of this.all) this.draw(g, eye, dd);
    this.props(); if (this.n || this.mesh.length) { this.mesh = this.buf.subarray(0, this.n); this.v++; }
  }

  // ── drawn ──
  private want(g: G): [Pose, number] {
    const t = this.t + g.i * 1.7, br = Math.sin(t * 1.1) * 0.02, breath: Pose = { chest: [br, 0, 0], head: [-br, Math.sin(t * 0.23) * 0.22, 0], armL: [0, 0, br], armR: [0, 0, -br] }, B = this.bout;
    if (g.mood === "kneel") return [plus(KNEEL, { chest: [br, 0, 0] }), 4];
    if (g.mood === "wind") return [RAISED, 7];
    if (g.mood === "rest") return g.t > 0.7 ? [STRUCK, 22] : [STAND.guard, 4];
    const go = g.v > 0.3, k = clamp(g.v / 3.4, 0.35, 1.25); if (go) return [plus(plus(STAND[g.role], stride(g.ph, k)), g.v > 6 ? { chest: [0.2, 0, 0], foreL: [-0.7, 0, 0], foreR: [-0.7, 0, 0] } : {}), 12];
    if (g.role === "eater") {
      const eats = B?.k === "eat" && B.t > 0, w = eats ? (B.t % HIS_BITE) / HIS_BITE : (t * 0.13) % 1, bite = eats ? w < 0.35 : w < 0.05; // (hand to mouth, and chew)
      return [plus(STAND.eater, bite ? { armL: [-0.75, 0, -0.35], foreL: [-1.0, 0, -0.1], head: [0.16, 0, 0], jaw: [0.35, 0, 0] } : { jaw: [eats || w < 0.4 ? 0.1 + Math.sin(t * 9) * 0.09 : 0, 0, 0], chest: [br, 0, 0], head: [0, Math.sin(t * 0.3) * 0.12, 0] }), 9];
    }
    if (g.role === "wrestler" && B?.k === "lift") { const p = clamp(B.his, 0, 1); return [{ shift: [0, -0.2 - p * 1.0, 0], chest: [0.5 + p * 0.45, 0, 0], head: [-0.35, 0, 0], armR: [-1.35 + p * 0.25, 0, 0.18], foreR: [-0.25, 0, 0.1], armL: [-1.35 + p * 0.25, 0, -0.18], foreL: [-0.25, 0, -0.1], legL: [-0.35 - p * 0.55, 0.2, 0.14], shinL: [0.35 + p * 0.95, 0, 0], legR: [-0.3 - p * 0.55, -0.2, -0.14], shinR: [0.35 + p * 0.95, 0, 0] }, 9]; }
    if (g.face) return [plus(plus(STAND[g.role], breath), { chest: [0.16, 0, 0], head: [0.2, -breath.head![1], 0], jaw: [Math.max(0, Math.sin(t * 7) * Math.sin(t * 1.9)) * 0.16, 0, 0], foreL: [Math.sin(t * 1.6) * 0.18, 0, 0] }), 6];
    return [plus(STAND[g.role], breath), 5];
  }
  private draw(g: G, eye: readonly number[], dt: number) {
    const d = Math.hypot(g.x - eye[0]!, g.z - eye[2]!); g.y += (this.h(g.x, g.z) - g.y) * Math.min(1, dt * 9); g.ph += (g.v * dt * 2 * Math.PI) / 4.9;
    if (d > SHOWS) return;
    const [w, fast] = this.want(g), k = 1 - Math.exp(-dt * fast), W = w as Record<string, V3 | undefined>;
    for (const p of [...PIECES, "shift"] as const) { const a = g.pose[p], b = W[p]; for (let q = 0; q < 3; q++) a[q]! += ((b?.[q] ?? 0) - a[q]!) * k; }
    if (!this.sight.sees(g.x, g.y + 3.6, g.z, 5.5)) return;
    const L = lodOf(g.kind, g.role, d < NEAR ? 0 : d < MID ? 1 : 2), S = posed(g.pose, [g.x, g.y, g.z], g.yaw);
    for (const p of PIECES) this.lay(L[p], S[p]); if (g.role !== "guard" || g.mood !== "kneel") this.lay(L.held, S.foreR);
  }
  private lay(m: Float32Array, s: { m: readonly number[]; t: V3 }) {
    if (this.n + m.length > this.buf.length) { const b = new Float32Array((this.n + m.length) * 1.5); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
    const o = this.buf, R = s.m; let n = this.n;
    for (let i = 0; i < m.length; i += 7, n += 7) { const x = m[i]!, y = m[i + 1]!, z = m[i + 2]!; o[n] = R[0]! * x + R[1]! * y + R[2]! * z + s.t[0]; o[n + 1] = R[3]! * x + R[4]! * y + R[5]! * z + s.t[1]; o[n + 2] = R[6]! * x + R[7]! * y + R[8]! * z + s.t[2]; o[n + 3] = m[i + 3]!; o[n + 4] = m[i + 4]!; o[n + 5] = m[i + 5]!; o[n + 6] = m[i + 6]!; }
    this.n = n;
  }
  /** how far each lever is down (0: its stone on the ground) */
  private down = [0, 0]; private setKey = ""; private set_: Float32Array = new Float32Array(0);
  /** the levers with their stones, what is in the trough, what was left on the toll stone, the lid of the hoard, and the shadow of a club */
  private props() {
    const B = this.bout; for (const i of [0, 1]) this.down[i]! += ((B?.k === "lift" ? clamp(i ? B.his : B.mine, 0, 1.05) : 0) - this.down[i]!) * 0.25;
    const left = B?.k === "eat" ? [1 - B.mine / BITES, 1 - B.his / BITES] : [1, 1], key = [...this.down.map((v) => v.toFixed(2)), ...left.map((v) => v.toFixed(2)), this.paid(), this.took("hoard"), this.guards.map((g) => (g.mood === "wind" ? `${g.aim.x.toFixed(1)},${g.aim.z.toFixed(1)}` : "")).join(";")].join("|");
    if (key !== this.setKey) {
      this.setKey = key; const out: number[] = [];
      LEVERS.forEach((o, i) => put(leverTris(o.big, this.down[i]!).a, o.x, MOOT_Y, o.z, o.yaw, out));
      put(foodTris(left[0]!, left[1]!).a, TROUGH_AT.x, MOOT_Y, TROUGH_AT.z, 0, out);
      if (this.paid()) { const t = new Tris(); t.cylinder("y", 0.1, 1.05, 0, 0.17, 0.46, 9, M.oak); for (const y of [0.92, 1.16]) t.cylinder("y", 0.1, y, 0, 0.18, 0.05, 9, M.iron); t.box(-0.5, 0.82, -0.2, -0.16, 1.0, 0.16, hex("#a85a3c")); put(t.a, TOLL_AT.x, this.h(TOLL_AT.x, TOLL_AT.z), TOLL_AT.z, TOLL_AT.yaw, out); }
      put(lidTris(this.took("hoard")).a, HOARD_AT.x, RIME_Y, HOARD_AT.z, HOARD_AT.yaw, out);
      for (const g of this.guards) if (g.mood === "wind") { const t = new Tris(), y = this.h(g.aim.x, g.aim.z), N = 18; for (let k = 0; k < N; k++) { const p = (a: number, r: number): [number, number, number] => { const x = Math.sin((a / N) * 2 * Math.PI) * r, z = Math.cos((a / N) * 2 * Math.PI) * r; return [x, Math.max(0, this.h(g.aim.x + x, g.aim.z + z) - y) + 0.05, z]; }; t.quad(p(k, WIDE), p(k + 1, WIDE), p(k + 1, WIDE * 0.78), p(k, WIDE * 0.78), hex("#b03a2a")); t.tri(p(k, WIDE * 0.7), p(k + 1, WIDE * 0.7), p(0, 0), hex("#8a97a8")); } put(t.a, g.aim.x, y, g.aim.z, 0, out); }
      this.set_ = new Float32Array(out);
    }
    this.lay(this.set_, { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
  }
  /** you walk round them, their levers and their stones */
  topAt(x: number, y: number, z: number): number | null {
    if (x < 1280 || x > 1395 || z < -115 || z > 15) return null;
    for (const g of this.all) { const r = g.role === "eater" ? 1.5 : g.role === "guard" ? (g.mood === "kneel" || g.mood === "peace" ? 1.1 : 0) : 0.95; if (r && g.v < 1 && y < g.y + TALL && Math.hypot(g.x - x, g.z - z) < r) return g.y + (g.role === "eater" ? 4.4 : TALL); }
    for (const [i, o] of LEVERS.entries()) { const b = o.big, u = x - o.x; if (Math.abs(z - o.z) < 0.16 * b && u > -LEVER.arm * b && u < LEVER.far * b) { const top = MOOT_Y + levels(b, this.down[i]!).y(u) + 0.13 * b; if (y < top) return top; } if (Math.hypot(u - LEVER.far * b, z - o.z) < LEVER.stone * b && y < MOOT_Y + 1.4 * b) return MOOT_Y + 1.4 * b; }
    return null;
  }

  // ── talking ──
  private talks(g: G) { return g.role !== "guard" || g.mood === "peace" || g.mood === "kneel"; }
  private body(g: G) { return g.role === "trader" ? 2.3 : g.role === "eater" ? 2.6 : g.role === "wrestler" ? 1.6 : 1.4; }
  private talker(g: G, at?: { x: number; z: number }): Talker {
    // (the nearest of so big a body to where you stand)
    const d = at ? apart(g, at) : 0, k = at && d > 0 ? Math.min(1, this.body(g) / d) : 0;
    return { id: g.i, name: g.name, x: g.x + (at ? (at.x - g.x) * k : 0), y: g.y, z: g.z + (at ? (at.z - g.z) * k : 0), host: true, talk: () => this.hears(g.name, this) };
  }
  talkerNear(x: number, z: number, reach = 2.2): Talker | null {
    if (this.bout) return null; let best: G | null = null, bd = reach; for (const g of this.all) if (this.talks(g) && Math.abs(g.y - this.me.y) < 2.5) { const d = apart(g, { x, z }) - this.body(g); if (d < bd) { bd = d; best = g; } }
    return best && this.talker(best, { x, z });
  }
  named(name: string): Talker | null { const g = this.all.find((o) => o.name === name); return g ? this.talker(g) : null; }
  talkerUnder(eye: readonly number[], dir: readonly number[], reach = 6): Talker | null {
    if (this.bout) return null; let best: G | null = null, bt = reach + 6; for (const g of this.all) if (this.talks(g)) { const h = ray(eye, dir, g, 1.1); if (h && h.t < bt) { bt = h.t; best = g; } }
    return best && this.talker(best, { x: this.me.x, z: this.me.z });
  }
  listen(id: number, at: { x: number; z: number } | null) { const g = this.all[id]; if (!g) return; if (at && !g.face) this.talkAt = true; g.face = at; }

  // ── the contests ──
  /** (null: it has begun; or why not) */
  begin(k: Contest): string | null {
    const c = this.c; if (!c || this.bout) return "Not just now";
    if (k === "race" && c.riding?.() == null) return "🐎 You will want a horse for that. Ride up to the cairn before the gate";
    if (k === "eat" && this.wins("eat") + (this.own.tried ?? 0) > 0) { const food = c.bag["Roast meat"]! >= 1 ? "Roast meat" : c.bag["Wild meat"]! >= 2 ? "Wild meat" : null; if (!food) return "🥩 “Bring something for the trough. A roast, or two pieces of raw meat”"; c.take(food, food === "Roast meat" ? 1 : 2); }
    if (k === "eat") { this.own.tried = 1; this.save(); if (c.hunger > 92) c.say("You are full already. This will not be easy", 2); }
    this.bout = { k, t: -3, mine: 0, his: 0, leg: 0, chew: 0, ready: 0, choke: 0, off: 0, from: Math.random() }; sfx("bell"); return null;
  }
  private end(said: string) { this.bout = null; this.c?.say(said, 3.4); }
  private play(dt: number, c: ExtraCtx) {
    const B = this.bout, x = this.c, Y = this.me; if (!B || !x) return;
    const was = B.t; B.t += dt; if (B.t < 0) return; if (was < 0) { sfx("shout"); }
    if (B.k === "lift") {
      const L = LEVERS[0]!; if (Math.hypot(Y.x - (L.x - LEVER.arm), Y.z - L.z) > 3.4) return this.end("💪 You let go. “Is that all?” says Aurnir");
      B.mine = Math.max(0, B.mine - SINK * dt); B.his += (dt / LIFT_SECS) * (0.8 + 0.4 * Math.sin(B.t * 1.7 + B.from * 6));
      if (B.mine >= 1) { this.bout = null; sfx("timber"); this.won("lift", x); } else if (B.his >= 1) { this.lost("lift"); this.end("🪨 Aurnir's stone goes up first. “Eat more,” he says. “Then come back”"); }
    } else if (B.k === "eat") {
      const [ex, ez] = by(TROUGH_AT, -TROUGH.half, 0); if (Math.hypot(Y.x - ex, Y.z - ez) > 4) return this.end("🍖 You leave the trough. Ofoti does not look up");
      B.choke = Math.max(0, B.choke - dt); if (!B.choke) B.chew += dt; if (B.ready === 0) B.ready = 0.65 + Math.random() * 0.85;
      const n = Math.floor(B.t / HIS_BITE); if (n > B.his) { B.his = n; sfx("plop", { rate: 0.6 }); } if (B.his >= BITES) { this.lost("eat"); this.end("🍖 Ofoti has finished his end, and is looking at yours. You lose"); }
    } else {
      const g = this.all.find((o) => o.role === "rider")!, ride = c.riding?.();
      B.off = ride == null ? B.off + dt : 0; if (B.off > 6) return this.end("🐎 You have lost your horse, and the race. Hrossthjof trots home");
      // he runs the road, out and back again
      const his = Math.floor(B.his), P = his < RACE.length ? RACE : [...RACE].reverse(), to = P[his % RACE.length]!;
      if (this.walk(g, { x: to[0], z: to[1] }, HIS_PACE, dt, 3.2)) { B.his = his + 1; if (B.his >= RACE.length * 2) { this.lost("race"); this.end("🦌 Hrossthjof is home first, and hardly breathing. “Four legs,” he says, “and I beat you on two”"); return; } }
      const goal = B.leg ? START_AT : TURN_AT; if (Math.hypot(Y.x - goal.x, Y.z - goal.z) < (B.leg ? 9 : 13)) { if (B.leg) { this.bout = null; this.won("race", x); } else { B.leg = 1; sfx("bell"); buzz(40); c.say("🚩 Round it, and home!", 1.8); } }
    }
  }
  private lost(k: Contest) { this.own[`lost-${k}`] = (this.own[`lost-${k}`] ?? 0) + 1; this.save(); buzz(120); }
  guide(): Guide | null {
    const B = this.bout; if (!B) return null; const pct = (v: number) => `${Math.round(clamp(v, 0, 1) * 100)}%`, soon = B.t < 0 ? `${Math.ceil(-B.t)}...` : "";
    if (B.k === "lift") return { icon: "💪", text: soon ? `Ready to lift: ${soon}` : `You ${pct(B.mine)} · Aurnir ${pct(B.his)}`, to: null };
    if (B.k === "eat") return { icon: "🍖", text: soon ? `Ready to eat: ${soon}` : `You ${B.mine} of ${BITES} · Ofoti ${B.his}`, to: null };
    return { icon: "🏇", text: soon ? `Ready to ride: ${soon}` : B.leg ? "Home to the cairn at the gate" : "Round the cairn with the flag", to: B.leg ? START_AT : TURN_AT };
  }
  /** what the button says while you are at it, and nothing else then */
  acts(c: PlaceCtx): PlaceAct[] {
    this.c = c; WIND.more = c.has?.(REINS) ? 1.25 : 1; const B = this.bout, me = c.me, out: PlaceAct[] = [], stop: PlaceAct = { id: "bout-stop", icon: "✋", label: "Give up", last: true, when: ["free", "drive"], go: () => this.end("✋ You give up. Nobody minds. They have all year") };
    if (B?.k === "lift") return B.t < 0 ? [stop] : [{ id: "heave", icon: "💪", label: "Heave!", go: () => { B.mine += HEAVE * (c.hunger > 55 ? 1.12 : c.hunger < 25 ? 0.85 : 1); buzz(18); sfx("creak", { rate: 0.8 + B.mine * 0.5, vol: 0.5 }); if (Math.random() < 0.25) c.feed(-0.5); } }, stop];
    if (B?.k === "eat") return B.t < 0 ? [stop] : [{ id: "swallow", icon: B.choke ? "😵" : B.chew >= B.ready ? "🍗" : "🍖", label: B.choke ? "Choking..." : B.chew >= B.ready ? "Swallow!" : "Chewing...", go: () => {
      if (B.choke) return; if (B.chew < B.ready) { B.choke = 1.1; B.chew = 0; sfx("bite", { rate: 0.7 }); c.say("😵 Too soon! It goes down the wrong way", 1.1); return; }
      B.mine++; B.chew = 0; B.ready = 0; sfx("plop"); buzz(15); c.feed(6); if (B.mine >= BITES) { this.bout = null; this.won("eat", c); }
    } }, stop];
    if (B) return [stop];
    const L = LEVERS[0]!, [ex, ez] = by(TROUGH_AT, -TROUGH.half - 0.8, 0), on = (y: number) => Math.abs(me.footY - y) < 2, go = (k: Contest) => () => { const no = this.begin(k); if (no) c.say(no, 3); };
    if (on(MOOT_Y) && Math.hypot(me.x - (L.x - LEVER.arm - 0.5), me.z - L.z) < 1.9) out.push({ id: "lift", icon: "💪", label: "Lift against Aurnir", go: go("lift") });
    if (on(MOOT_Y) && Math.hypot(me.x - ex, me.z - ez) < 1.9) {
      if (this.wins("eat") && !this.took("meal")) out.push({ id: "meal", icon: "🍗", label: "Eat with Ofoti", go: () => { this.take("meal"); c.feed(60); c.drink?.(40); c.say("🍗 He pushes the good half over to your end, and says nothing about it", 3); } });
      out.push({ id: "eat", icon: "🍖", label: "Eat against Ofoti", go: go("eat") });
    }
    if (Math.hypot(me.x - START_AT.x, me.z - START_AT.z) < 9) out.push({ id: "race", icon: "🏇", label: "Race Hrossthjof", when: ["drive"], go: go("race") });
    this.guards.forEach((g, i) => { if (g.mood === "kneel" && !this.took(`spoils-${i}`) && this.own[`beat-${i}`] === this.today && Math.abs(me.footY - g.y) < 2 && apart(me, g) < 4) out.unshift({ id: `spoils-${i}`, icon: "🔩", label: `Take what ${g.name} offers`, go: () => { this.take(`spoils-${i}`); c.give("Iron", SPOILS.iron); c.paid(SPOILS.coins); c.sound("bell"); c.say(`🔩 “Enough! Take it.” +${SPOILS.iron} iron, +${SPOILS.coins} 🪙. ${g.name} will keep the peace till tomorrow`, 4.5); } }); });
    return out;
  }

  // ── fighting one ──
  private open(g: G) { return g.role === "guard" && g.mood !== "kneel"; }
  readonly quarry: Quarry = {
    mark: (o, d, len) => { let best: number | null = null; for (const g of this.guards) if (this.open(g)) { const h = ray(o, d, g, 1.15); if (h && h.t <= len && (best === null || h.t < best)) best = h.t; } return best; },
    struck: (a, b, speed, shot: Shot) => {
      const w = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!], l = Math.hypot(...w) || 1, d = w.map((v) => v / l); let who: G | null = null, at: { t: number; head: boolean } | null = null;
      for (const g of this.guards) if (this.open(g)) { const h = ray(a, d, g, 1.15); if (h && h.t <= l && (!at || h.t < at.t)) { at = h; who = g; } }
      if (!who || !at) return null;
      // (from off its ground, where it can't come to you, they do little more than sting)
      const far = !this.trouble(this.me), much = Math.min(1.1, speed / 34) * (at.head ? 1.8 * shot.vital : 1) * shot.harm * (far ? 0.2 : 1); if (far) this.c?.say("🏹 From out here it only sticks in the ice on it", 2);
      return this.hit(who, much, shot.stun ?? 0);
    },
    cut: (x, z, yaw, blow: Blow) => {
      const near = this.guards.filter((g) => this.open(g) && Math.abs(g.y - this.me.y) < 1.8).map((g) => ({ g, off: Math.hypot(g.x - x, g.z - z) - 1.15 })).filter(({ g, off }) => off < blow.reach && (off < 0.3 || blow.sweep === "round" || Math.abs(turnTo(Math.atan2(x - g.x, z - g.z), yaw)) < 1.25)).sort((p, q) => p.off - q.off);
      if (!near.length) return null; const done: Hit = { harm: 0, down: false };
      for (const { g } of blow.sweep ? near : near.slice(0, 1)) { const h = this.hit(g, blow.harm * (g.mood === "chase" ? blow.set ?? 1 : 1), blow.stun); done.harm += h.harm; done.down ||= h.down; }
      return done;
    },
    noticed: () => { let best: Noticed | null = null, h = 0.05; for (const g of this.guards) if (g.mood !== "chase" && g.mood !== "wind" && g.mood !== "rest" && this.open(g) && g.heed > h) { h = g.heed; best = { icon: "🗿", name: "frost giant", heed: g.heed, gone: false }; } return best; },
    foes: (x, z, far) => this.guards.filter((g) => this.open(g) && g.mood !== "peace").map((g): Foe => ({ x: g.x, z: g.z, off: Math.hypot(g.x - x, g.z - z) - 1.15, name: g.name, icon: "🗿", left: Math.max(0, 1 - g.hurt / TOUGH), threat: (g.mood === "chase" || g.mood === "wind") && g.at === this.me.seat })).filter((f) => f.off < far).sort((a, b) => a.off - b.off),
    reel: (x, z, secs) => { const g = this.guards.filter((o) => o.mood === "rest" || o.mood === "wind").sort((a, b) => apart(a, { x, z }) - apart(b, { x, z }))[0]; if (g && apart(g, { x, z }) < 3) { if (this.mine()) { g.struck = true; g.mood = "rest"; g.t = LEANS + secs; } else this.net.post?.({ k: "reel", i: g.i, s: secs }); } },
  };
  /** what I do to one: at once if this device keeps them, else its keeper is told */
  private hit(g: G, much: number, stun: number): Hit {
    const i = this.guards.indexOf(g), left = TOUGH - g.hurt, broke = this.wrong(); sfx("struck"); buzz(25); g.sore = 0.2; if (broke) this.c?.say("🗿 You struck first. So much for the toll", 2.4);
    if (!this.mine()) this.net.post?.({ k: "hit", i, n: much, s: stun }); g.hurt += much; const down = g.hurt >= TOUGH;
    if (down) { this.own[`beat-${i}`] = this.today; this.shared.beat[i] = this.today; this.save(); this.set(g, "kneel", 0); buzz([20, 40, 60]); this.c?.say(`🗿 ${g.name} goes down on one knee, and lets go of the club. Walk up`, 4); }
    else if (g.mood !== "wind" && g.mood !== "rest") { g.heed = 1; if (this.trouble(this.me)) this.set(g, "chase", 0); g.at = this.me.seat; } else if (stun > 2 && g.mood === "wind" && g.t < WINDUP * 0.9) g.t = Math.min(WINDUP, g.t + 0.25);
    return { harm: Math.min(left, much), down };
  }

  // ── online ──
  private tellT = 0;
  private tell(dt: number) { if (this.folk.length < 2 || (this.tellT -= dt) > 0) return; this.tellT = 0.18; const r = (v: number) => Math.round(v * 100) / 100; this.net.post?.({ k: "at", r: this.guards.map((g) => [r(g.x), r(g.z), r(g.yaw), r(g.v), MOODS.indexOf(g.mood), r(g.t), r(g.hurt), r(g.aim.x), r(g.aim.z), g.at]) }, true); }
  readonly net: NetPart = {
    id: "giants", tell: () => ({ paid: this.shared.paid, beat: this.shared.beat }), hear: (m) => { this.hear(m); this.save(); },
    told: (m) => {
      if (m.k === "at" && Array.isArray(m.r) && !this.mine()) this.guards.forEach((g, i) => { const r = m.r[i] as number[] | undefined; if (!r || r.length !== 10 || !r.every(Number.isFinite) || !MOODS[r[4]!]) return; g.goal = [r[0]!, r[1]!, r[2]!]; g.v = r[3]!; const mood = MOODS[r[4]!]!; if (mood !== g.mood) { g.mood = mood; g.struck = false; } g.t = r[5]!; g.hurt = r[6]!; g.aim = { x: r[7]!, z: r[8]! }; g.at = r[9]!; });
      else if (m.k === "horn") { this.horn = this.t; if (this.mine()) this.lure(); }
      else if (m.k === "rouse" && this.mine()) { for (const g of this.guards) if (g.mood !== "kneel") { g.heed = 1; this.set(g, "chase", 0); } }
      else if (this.mine() && (m.k === "hit" || m.k === "reel")) { const g = this.guards[m.i as number]; if (!g || !Number.isFinite(m.s)) return; if (m.k === "reel") { g.struck = true; g.mood = "rest"; g.t = LEANS + clamp(m.s, 0, 4); return; } if (!Number.isFinite(m.n)) return; g.hurt += clamp(m.n, 0, 12); if (g.hurt >= TOUGH) { this.shared.beat[m.i as number] = this.today; this.save(); this.set(g, "kneel", 0); } else if (g.mood !== "wind" && g.mood !== "rest") { g.heed = 1; this.set(g, "chase", 0); } }
    },
  };
}

export const REINS = "knotted-reins";
/** what a first win brings: something of yours for good, and the words with it */
const PRIZE: Record<Contest, [string | null, string]> = {
  lift: ["jotun-axe", "🪓 Your stone is up first! Aurnir hands you a hatchet his daughter has grown out of"],
  race: [REINS, "🪢 First home! Hrossthjof ties a knot in your reins: your horse gallops a quarter longer from now on"],
  eat: [null, "🍗 Not a crumb left at your end! From today there is a meal for you at the trough, every day"],
};

/** a ray at a giant: its body (an upright cylinder up to the shoulders) or its head (a ball), whichever it meets first */
function ray(o: readonly number[], d: readonly number[], g: G, R: number): { t: number; head: boolean } | null {
  const sits = g.role === "eater" ? 2.45 : g.mood === "kneel" ? 1.42 : 0, ox = o[0]! - g.x, oz = o[2]! - g.z, dx = d[0]!, dz = d[2]!; let best: { t: number; head: boolean } | null = null;
  const a = dx * dx + dz * dz, b = ox * dx + oz * dz, q = b * b - a * (ox * ox + oz * oz - R * R);
  if (a > 1e-6 && q >= 0) { const t = Math.max(0, (-b - Math.sqrt(q)) / a), y = o[1]! + d[1]! * t - g.y; if ((-b + Math.sqrt(q)) / a > 0 && y > -0.2 && y < 5.4 - sits) best = { t, head: false }; }
  const f = 0.5, H = [g.x + Math.sin(g.yaw) * f, g.y + 6 - sits, g.z + Math.cos(g.yaw) * f], hx = o[0]! - H[0]!, hy = o[1]! - H[1]!, hz = o[2]! - H[2]!, hb = hx * d[0]! + hy * d[1]! + hz * d[2]!, hq = hb * hb - (hx * hx + hy * hy + hz * hz - 0.8 * 0.8);
  if (hq >= 0) { const t = -hb - Math.sqrt(hq); if (t >= 0 && (!best || t < best.t)) best = { t, head: true }; }
  return best;
}
/** how a lever lies when it is so far down (0..1): its height at `u` along it from the pivot */
function levels(b: number, k: number) { const P = (LEVER.pivot + 0.13) * b, low = (LEVER.stone * 0.8 + 0.16) * b, a0 = Math.atan2(P - low, LEVER.far * b), a1 = -Math.atan2(P - 0.42 * b, LEVER.arm * b), a = a0 + (a1 - a0) * k; return { a, P, y: (u: number) => P - Math.tan(a) * u }; }
function leverTris(b: number, k: number): Tris {
  const t = new Tris(), { a, P } = levels(b, k), c = Math.cos(a), s = Math.sin(a), ux: V3 = [c, -s, 0], uy: V3 = [s, c, 0], at = (u: number, v = 0): V3 => [ux[0] * u + uy[0] * v, P + ux[1] * u + uy[1] * v, 0], mid = (LEVER.far - LEVER.arm) / 2;
  t.obox(at(mid * b), ux, uy, [0, 0, 1], [((LEVER.far + LEVER.arm) / 2) * b, 0.12 * b, 0.13 * b], M.oak);
  for (const u of [-LEVER.arm + 0.2, -LEVER.arm + 0.75]) t.obox(at(u * b), ux, uy, [0, 0, 1], [0.05 * b, 0.14 * b, 0.15 * b], hex("#7a5434"));
  // the stone, with the log through it, and rope round both
  const r = rng(941), f = at(LEVER.far * b), R = LEVER.stone * b, S = new Tris(); boulder(S, [0, 0, 0], R, R * 0.82, R * 0.95, r, CRAG[1]!, 0.05);
  for (let i = 0; i < S.a.length; i += 6) t.a.push(f[0] + S.a[i]!, f[1] + S.a[i + 1]!, S.a[i + 2]!, S.a[i + 3]!, S.a[i + 4]!, S.a[i + 5]!);
  for (const q of [-0.3, 0.3]) t.box(f[0] + q * R - 0.05 * b, f[1] - R * 0.86, -R * 0.99, f[0] + q * R + 0.05 * b, f[1] + R * 0.86, R * 0.99, hex("#c9b48a"));
  return t;
}
/** meat and bread in the trough, from each end to the middle: how much is left at yours, and at his */
function foodTris(mine: number, his: number): Tris {
  const t = new Tris(), L = TROUGH.half - 0.3, y = 0.62, N = 9;
  for (const [e, left, big] of [[-1, mine, 1], [1, his, 1.35]] as const) for (let i = 0; i < N; i++) { if (i >= Math.ceil(left * N - 1e-6)) continue; const x = e * (0.2 + (i / N) * (L - 0.2)), z = ((i * 7) % 5) * 0.12 - 0.24; // (eaten from the end inward)
    if (i % 3 === 2) t.box(x - 0.17 * big, y, z - 0.13, x + 0.17 * big, y + 0.2 * big, z + 0.13, hex("#c8924c"));
    else { t.ellipsoid(x, y + 0.15 * big, z, 0.2 * big, 0.15 * big, 0.15 * big, 0, 7, () => (i % 2 ? hex("#8a4a2c") : hex("#a05a34"))); t.box(x + 0.16 * big, y + 0.12 * big, z - 0.025, x + 0.36 * big, y + 0.18 * big, z + 0.025, hex("#efe4cc")); } }
  return t;
}
function lidTris(open: boolean): Tris {
  const t = new Tris(), { hx, hz, top } = HOARD, a = open ? 1.25 : 0, c = Math.cos(a), s = Math.sin(a), y: V3 = [0, c, -s], z: V3 = [0, s, c], at = (u: number, v: number): V3 => [0, top + 0.02 + y[1] * v + z[1] * u, -hz - 0.05 + y[2] * v + z[2] * u];
  t.obox(at(hz + 0.05, 0.07), [1, 0, 0], y, z, [hx + 0.08, 0.07, hz + 0.1], M.oak); for (const x of [-0.75, 0.75]) { const p = at(hz + 0.05, 0.09); t.obox([x, p[1], p[2]], [1, 0, 0], y, z, [0.08, 0.09, hz + 0.12], M.iron); }
  return t;
}
