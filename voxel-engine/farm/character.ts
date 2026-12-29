/**
 * The player character (and the crews): whoever the player made in the character creator (looks.ts: a body, and
 * any hair, facial hair, face, hat and clothes on it). Every body part is a low-poly mesh made once from the look
 * (looks.ts `buildParts`, head.ts, clothes.ts). Each frame the parts are posed on a small skeleton and placed.
 *
 * Skeleton (metres, the character's own space: y up, facing −z, right hand +x, feet on y = 0, the origin between
 * the feet, where the walker stands): hips at 0.95 → chest (waist 1.0) → head (neck 1.47); shoulders ±0.19 at 1.40,
 * upper arm 0.29, forearm to the grip 0.285; hips ±0.09 at 0.90, thigh 0.42, shin to the sole 0.48. Every part
 * hangs from its joint; a joint turns by (x, y, z) = pitch (+ swings a hanging limb forward), yaw (+ turns left),
 * roll (+ swings a hanging limb toward +x). Arms and legs can also reach for a point instead (two-bone IK): oar
 * handles, a tiller, handlebars, pedals, a fishing rod's grip.
 *
 * Moving: feet.ts says where each foot is (down on the ground where it was put, or stepping to the next place), and
 * the legs reach for them. The foot turns at the ankle and bends at the toes (`bendFoot`: the shin's mesh is bent, not
 * cut). The body leans into speeding up, slowing down and turning, and sinks at the knees when it lands (`spring`).
 *
 * Actions (`AvatarState.act`): stand, walk/run, air (jumping, falling), swim (breaststroke; treading water when
 * still), row (sitting, pushing the oars facing the bow, the Mediterranean way), helm (sitting, a hand on the
 * tiller and one on the sheet), fish (rod in hand, standing or sitting), cook (stir the pot, turn the hand mill,
 * tend the oven), push (leaning on the boat's stern), ride (bike). A tool swing (axe, pick, scythe, sword, place,
 * bow) plays on the arms over whatever the legs do, and so do the emotes (emotes.ts: wave, clap, bow, sit down...). The
 * pose eases toward each frame's target, so actions blend.
 *
 * Moves (clips.ts, on a page that has them): made by an animator, laid over the pose. Walking, they move the body and arms
 * over the planted feet (`strides`); using a tool, taking a blow and falling, they take the whole body, legs too where
 * it stands still (`playMove`).
 *
 * Height: everybody is posed at the usual height, then drawn bigger or smaller about the feet (`tall`). What they
 * reach for in the world (seats, oars, a tiller, a pot) is measured in their own size first, so hands still land on it.
 */
import { Carver, heldModel, bowTips, arrowModel, IMPACT, LANTERN_LIGHT, type ToolKind } from "./tools";
import { Tris } from "./farm-scene";
import { chunky, COZY, NECK, SHOULDER } from "./style";
import { seated } from "./clothes";
import { armorParts, shieldMesh } from "./armory";
import { softAlpha, softNormals, writeSoft } from "./soft";
import { ANKLE, BALL, Feet, HEEL, type Foot } from "./feet";
import { packDepth, packMesh } from "./backpack";
import { across, crossed, gripOf, placeOf, quiver, quiverAt, reachOf, scabbard, slungMesh, spotOf, type Slung } from "./slung";
import { shownEmote, type Emote, type EmoteId } from "./emotes";
import { isFlat, isPole, LEFT_AT } from "./weapons";
import { hasMoves, mix, moment, moveClock, secsOf, useOf, type Moment, type MoveId, type Quat } from "./clips";
import { buildParts, bodyOf, heightOf, playerLook, onLook, type Look, type PartName, type Weather, type Body } from "./looks";

type V3 = [number, number, number];
type RGB = readonly [number, number, number];
/** a 3x3 rotation, column-major: [X axis, Y axis, Z axis] */
type M3 = number[];
/** where the character's own space goes in the world: rotation (column-major 3x3) and origin */
export type Affine = { m: M3; t: V3 };

export type AvatarAct = "stand" | "walk" | "air" | "swim" | "climb" | "row" | "helm" | "fish" | "cook" | "push" | "ride" | "saddle" | "sit" | "sleep" | "dance" | "map";
export type AvatarState = {
  act: AvatarAct;
  /** placement: the walker's feet and heading (yaw, the walker's convention), or a whole frame (in a boat) */
  x: number; y: number; z: number; yaw: number;
  frame?: Affine;
  /** the third-person camera's pull back and lift (m), where the default would sit in a wall: a big ship's helm */
  cam?: { far: number; up: number; /** past the right shoulder (m), and how much closer the lens brings things (0: not) */ side?: number; zoom?: number };
  /** where the arrow will fly (a way in the world, length 1), while a bow is drawn or has just been loosed: bow, arrow and arms point along it */
  aim?: V3;
  /** ground (or swimming) speed in m/s, running, vertical speed, the camera's pitch (the head follows it) */
  speed?: number; run?: boolean; vy?: number; look?: number;
  /** climbing: how far hands and feet have gone (a whole number: each has moved once) */
  climb?: number;
  /** crouched, on foot */
  low?: boolean;
  /** how far to the side the camera looks from the way the body faces (+ left): the head turns that way */
  lookYaw?: number;
  /** how far a moving deck carried the character this frame (world x and z, and a turn): not steps of its own */
  drift?: [number, number, number];
  /** sitting: the seat's height in the character's space (rowing, sailing, fishing from a boat, on a bench) */
  seatY?: number;
  /** rowing: the oarlocks (character space, the right one; the left is its mirror), the stroke (0..1 a cycle) and
   * whether the blades bite (pulling) */
  oars?: { lock: V3; phase: number; pull: number };
  /** on horseback: the seat's height is `seatY`, `gait` how fast it goes (0 standing .. 1 a walk .. 2 a trot .. 3 a gallop) and
   * `beat` the horse's stride (0..1 a cycle): you rise and fall with it, and turn in the saddle to where you look when you aim or strike */
  saddle?: { gait: number; beat: number };
  /** sitting: driving horses, the reins in both hands */
  reins?: boolean;
  /** sailing: the tiller's end (character space) */
  tiller?: V3;
  /** fishing: the line's state (fishing.ts) and seconds in it */
  fish?: { state: string; t: number };
  /** cooking: what at, and how far in front the station is (m) */
  cook?: { at: "pot" | "oven" | "quern" | "press"; d: number };
  /** carrying something in both arms (a crate, a barrel, a jar): where the hands hold it (character space, the
   * right hand; the left is its mirror). Walking and standing only */
  carry?: { x: number; y: number; z: number };
  /** riding the bike: crank angle and steering (bike.ts) */
  bike?: { crank: number; steer: number };
  /** the tool in hand: its kind, how far into a swing (0 = at rest), the bow's draw, the block's colour, and
   * whether it is shown at rest (axe, scythe, sword and bow are carried; the pick and a block only while used) */
  tool?: { kind: ToolKind; t: number; draw: number; nocked: boolean; rgb: RGB; carry: boolean; /** which weapon of its kind (game/arms.ts) */ model?: string; /** the long, hard blow */ heavy?: boolean };
  /** what is carried out of the pack (slung.ts) by its id, hung on the belt and the back but for what is in the hand; which of it is the left hand's; the backpack's size (backpack.ts); whether the tool is
   * out or hangs there too; ready for a fight (the stance); held up against a blow; how many arrows are in the quiver */
  kit?: { worn: readonly string[]; left?: string; pack?: number; out: boolean; ready?: boolean; guard?: boolean; arrows?: number };
  /** what the weather has them wearing over the striped shirt (game/weather.ts) */
  outfit?: Outfit;
  /** reading a chart: held up in both hands (sitting or standing), or leaning on a chart table with both hands on it;
   * `t` is how long it has been out (it is taken out and lifted over the first half second) */
  map?: { lean: boolean; t: number };
  /** something that happens to the body (clips.ts), and how many seconds in it is: a blow taken, a fall, a roll out of the way, a bite met with the shield */
  move?: { id: "hurt" | "fall" | "roll" | "bash"; t: number };
  /** a gesture the player chose (emotes.ts) and how many seconds in it is, played over the act where it can be */
  emote?: { id: EmoteId; t: number };
};
/** a navy knitted fisherman's jumper (cold), or yellow oilskins and a sou'wester (rain: worn over the jumper) */
export type Outfit = Weather;

// ───────────────────────── props ─────────────────────────
const C = {
  wood: [0.55, 0.38, 0.22] as RGB, woodD: [0.40, 0.27, 0.15] as RGB, oar: [0.70, 0.55, 0.36] as RGB, blade: [0.75, 0.30, 0.20] as RGB, string: [0.90, 0.87, 0.78] as RGB,
};
const FINE = 0.01;
/** how much lower the hips are in a crouch (m) */
const DUCK = 0.31;
const sq = (v: number) => v * v;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** props: an oar (along +x from its handle, the blade's flat across y), a wooden spoon (along −y) */
function oarModel() {
  const t = new Tris();
  t.box(0, -0.018, -0.018, 0.14, 0.018, 0.018, C.woodD);
  t.box(0.14, -0.024, -0.024, 1.75, 0.024, 0.024, C.oar);
  t.box(1.75, -0.07, -0.009, 2.45, 0.07, 0.009, C.oar);
  t.box(2.2, -0.072, -0.011, 2.45, 0.072, 0.011, C.blade);
  return t.a;
}
function spoonModel() {
  const v = new Carver(FINE);
  v.rod([0, 0.02, 0], [0, -0.42, 0], 0.01, C.wood);
  v.fill([-0.03, -0.5, -0.02], [0.03, -0.41, 0.02], (x, y, z) => (sq(x / 0.028) + sq((y + 0.455) / 0.045) + sq(z / 0.016) < 1 ? C.woodD : null));
  return v.mesh();
}

type Part = PartName;
const PARTS: { n: Part; p: number; at: V3 }[] = [
  { n: "hips", p: -1, at: [0, 0, 0] },
  { n: "chest", p: 0, at: [0, 0.05, 0] },
  { n: "head", p: 1, at: [0, NECK, -0.035] },
  { n: "armR", p: 1, at: [0.225, SHOULDER, 0.01] },
  { n: "foreR", p: 3, at: [0, -0.29, 0] },
  { n: "armL", p: 1, at: [-0.225, SHOULDER, 0.01] },
  { n: "foreL", p: 5, at: [0, -0.29, 0] },
  { n: "thighR", p: 0, at: [0.1, -0.05, 0] },
  { n: "shinR", p: 7, at: [0, -0.42, 0] },
  { n: "thighL", p: 0, at: [-0.1, -0.05, 0] },
  { n: "shinL", p: 9, at: [0, -0.42, 0] },
];
/** the weapons' kinds (game/arms.ts) */
const ARMED = new Set<ToolKind>(["sword", "seax", "spear", "waraxe", "great", "throw", "bow"]);
/** thrust with its point, as a spear is */
const speared = (t: { kind: ToolKind; model?: string }) => t.kind === "spear" || (t.kind === "throw" && isPole(t.model ?? ""));
/** how far up its handle a model goes (m) */
const TOPS = new WeakMap<Float32Array, number>();
function topOf(m: Float32Array) { let y = TOPS.get(m); if (y === undefined) { y = 0; for (let i = 1; i < m.length; i += 7) y = Math.max(y, m[i]!); TOPS.set(m, y); } return y; }
/** acts done sitting down: a skirt lies over the lap */
const SEATED = new Set<AvatarAct>(["row", "helm", "fish", "ride", "saddle", "sit"]);
/** actions that keep the hands busy (no tool shown) */
const BUSY = new Set<AvatarAct>(["row", "helm", "fish", "cook", "push", "swim", "climb", "ride", "sit", "sleep", "dance", "map"]);
const IX = Object.fromEntries(PARTS.map((p, i) => [p.n, i])) as Record<Part, number>;
/** where a part's turn is in a move's (clips.ts); the legs reach for their feet instead */
const MOVED: Record<number, number | undefined> = Object.fromEntries((["hips", "chest", "head", "armR", "foreR", "armL", "foreL"] as const).map((n, i) => [IX[n], i]));
const ARM = 0.29, FORE = 0.285, THIGH = 0.42, SHIN = 0.445; // (the shin to the ball of the foot, for pedals)
/** how high that point of the shin sits when standing straight (hips 0.95, hip joints 0.90) */
const FOOT_Y = 0.95 - 0.05 - THIGH - SHIN;
/** the knee to the ankle; the toes' joint in the shin's space */
const TO_ANKLE = 0.41, TOE: V3 = [0, -0.47, -0.105];
/** a leg reaching with its foot: the ankle's place, the way the foot is turned, how far the toes bend up */
type Step = { at: V3; m: M3; toe: number };
/** the grip in a forearm's space, and the tool frame there (tool x, y, z as forearm-space axes; the tool models
 * are mirrored in x first, see `held`) */
const GRIP: V3 = [0, -0.285, 0], TX: V3 = [-1, 0, 0], TY: V3 = [0, 0, -1], TZ: V3 = [0, -1, 0];

/** how long the moves that happen to the body take here (s), where not as long as the clip */
const MOVE_SECS: Partial<Record<MoveId, number>> = { roll: 0.62, bash: 0.5 };
/** taking a thing off the belt or the back, or putting it back (s) */
const SWAP = 0.46;
/** acts that leave no room for a spear or a spade down the back */
const LOW = new Set<AvatarAct>(["row", "helm", "sit", "ride"]);

let COUNT = 0;
let PROPS: { oar: number[]; spoon: Float32Array } | null = null;

// ───────────────────────── maths ─────────────────────────
const I3 = (): M3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mv = (m: M3, v: readonly number[]): V3 => [m[0]! * v[0]! + m[3]! * v[1]! + m[6]! * v[2]!, m[1]! * v[0]! + m[4]! * v[1]! + m[7]! * v[2]!, m[2]! * v[0]! + m[5]! * v[1]! + m[8]! * v[2]!];
const mm = (a: M3, b: M3): M3 => [...mv(a, [b[0]!, b[1]!, b[2]!]), ...mv(a, [b[3]!, b[4]!, b[5]!]), ...mv(a, [b[6]!, b[7]!, b[8]!])];
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const scl = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const norm = (a: readonly number[]): V3 => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return [a[0]! / l, a[1]! / l, a[2]! / l]; };
/** pitch x, yaw y, roll z: R = Ry · Rx · Rz */
function rot(x: number, y: number, z: number): M3 {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const Ry: M3 = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], Rx: M3 = [1, 0, 0, 0, cx, sx, 0, -sx, cx], Rz: M3 = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
  return mm(Ry, mm(Rx, Rz));
}
const basis = (X: V3, Y: V3): M3 => { const Z = cross(X, Y); return [...X, ...Y, ...Z]; };
/** the world frame of a walker at (x, y, z) turned by yaw */
export function placeAt(x: number, y: number, z: number, yaw: number): Affine { return { m: rot(0, yaw, 0), t: [x, y, z] }; }
const mq = ([x, y, z, w]: Quat): M3 => [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y), 2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x), 2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)];
function qm(m: M3): Quat {
  const [a, b, c, d, e, f, g, h, i] = m as [number, number, number, number, number, number, number, number, number], t = a + e + i;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(f - h) / s, (g - c) / s, (b - d) / s, s / 4]; }
  if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; return [s / 4, (d + b) / s, (g + c) / s, (f - h) / s]; }
  if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; return [(d + b) / s, s / 4, (h + f) / s, (g - c) / s]; }
  const s = Math.sqrt(1 + i - a - e) * 2; return [(g + c) / s, (h + f) / s, s / 4, (b - d) / s];
}
const flip = (m: M3): M3 => [m[0]!, m[3]!, m[6]!, m[1]!, m[4]!, m[7]!, m[2]!, m[5]!, m[8]!];
const NOTURN: Quat = [0, 0, 0, 1];
const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** the tools' 3-key swing: rest → wound up (30%) → the blow (held a moment) → rest */
function curve(t: number, rest: number, wind: number, through: number) {
  if (t <= 0 || t >= 1) return rest;
  if (t < 0.3) return lerp(rest, wind, ease(t / 0.3));
  if (t < IMPACT) return lerp(wind, through, ease((t - 0.3) / (IMPACT - 0.3)));
  if (t < IMPACT + 0.1) return through;
  return lerp(through, rest, ease((t - IMPACT - 0.1) / (1 - IMPACT - 0.1)));
}

/** a pose: where the hips are and how they turn, each joint's (pitch, yaw, roll), and points the hands and feet reach for */
type Pose = { root: V3; rootR: V3; r: V3[]; ik: { armR?: V3; armL?: V3; legR?: V3; legL?: V3 }; ride?: number;
  /** right and left foot, where the feet are placed (instead of `ik.legR`, `ik.legL`) */
  feet?: [Step, Step] };
type Limb = "armR" | "armL" | "legR" | "legL";
const restPose = (): Pose => ({ root: [0, 0.95, 0], rootR: [0, 0, 0], r: PARTS.map(() => [0, 0, 0] as V3), ik: {} });

export class Character {
  /** the posed character as world vertices (7 floats each), remade by `update` */
  mesh = new Float32Array(0);
  /** where to hold the fishing rod from: a stand-in eye and look so the rod's own grip lands in the right hand */
  rodEye: V3 = [0, 0, 0]; rodDir: V3 = [0, 0, -1];
  private pose = restPose();
  private R: M3[] = PARTS.map(() => I3());
  private P: V3[] = PARTS.map(() => [0, 0, 0] as V3);
  private swimPh = 0; private time = 0;
  /**
   * The height, as drawn, of what a foot would stand on at a point of the world, near the height y (mover.ts
   * `groundAt`); null: nothing there. With none set the ground is flat.
   */
  ground: ((x: number, y: number, z: number) => number | null) | null = null;
  private feet = new Feet();
  /** how many times a foot has been set down on the move (the footsteps' sound) */
  get falls() { return this.feet.falls; }
  /** where the body was last frame; how high it is drawn over where the walker stands (on uneven ground: between the feet) */
  private was: { x: number; y: number; z: number; yaw: number; act: AvatarAct; vy: number } | null = null; private base = 0; private hipY = 0.94;
  /** eased: how it moves over the ground (its own space, m/s), speeding up, turning; how far the knees give (and how fast) */
  private vx = 0; private vz = 0; private ax = 0; private az = 0; private spin = 0; private give = 0; private giveV = 0;
  private headYaw = 0;
  /** how far down in a crouch it is (0..1, eased) */
  private lowK = 0;
  /** how much each limb reaches for its point, rather than hanging from its joints (eased), and that point */
  private hold: Record<Limb, number> = { armR: 0, armL: 0, legR: 0, legL: 0 }; private last: Partial<Record<Limb, V3>> = {};
  private buf = new Float32Array(0);
  /** the stride's moves: each part's turn, and how much of it (0: its own pose) */
  private walkQ: { q: Quat[]; w: number } | null = null; private armed = false; private armSway = 0;
  /** the move being made: which, its moment, how much it has of the body and of the legs; the tool's turn in the hand */
  private act: { id: MoveId; key: string; m: Moment; w: number; legs: number; tip: number; /** how much it has of the arms (1 unless told) */ arms?: number } | null = null; private legW = 0; private grip: Quat = NOTURN;
  /** where on the handle the left hand holds a tool used with both (m from the right, toward its top), or null; how far a spade is turned to stand upright */
  private left: number | null = null; private spadeTilt = 0;
  /** used again at once, a tool goes on to its next move */
  private chain = 0; private swungT = 0; private swungAt = -9;
  /** as it was when the last move began, to go on from there (0..1 of the way over) */
  private now: { q: Quat[]; root: V3; feet?: [Step, Step] } | null = null; private from: { q: Quat[]; root: V3; feet?: [Step, Step] } | null = null; private over = 1;

  /** how this character looks, its body's measurements, and where its joints sit (the shoulders follow the body) */
  look: Look; body: Body;
  /** how tall, as a share of the usual height */
  tall = 1;
  /** how much further out the front is than the burly old fisherman's (m): hands held at the belly go round it */
  private girth = 0;
  private ats: V3[] = PARTS.map((p) => [...p.at] as V3);
  private models: Float32Array[] = [];
  private wkey = "-";
  /** the armor over each part (null: none there) */
  private plates: (Float32Array | null)[] = [];
  /** (a number of its own, so a crew does not breathe and sway as one) */
  private seed = (COUNT++ * 2.4) % 6.28;
  private follow: (() => void) | null = null;

  /** with no look, the character wears the player's look and changes when the player saves a new one */
  constructor(look?: Look) {
    PROPS ??= { oar: oarModel(), spoon: spoonModel() };
    this.look = look ?? playerLook(); this.body = bodyOf(this.look);
    if (!look) this.follow = onLook((l) => this.setLook(l));
    this.setLook(this.look);
  }
  /** wear another look (the parts are built, or taken from the cache, the next frame) */
  setLook(l: Look) {
    this.look = { ...l }; this.body = bodyOf(this.look); this.wkey = "-";
    const B = this.body, sx = B.shoulder, hx = B.legX;
    this.tall = heightOf(this.look); this.girth = Math.max(0, B.depth + B.bulge + B.belly[0] - 0.205);
    this.ats[IX.thighR] = [hx, -0.05, 0]; this.ats[IX.thighL] = [-hx, -0.05, 0];
    this.ats[IX.head] = [0, B.headY, B.headZ];
    this.ats[IX.armR] = [sx, SHOULDER, 0.01]; this.ats[IX.armL] = [-sx, SHOULDER, 0.01];
  }
  /** stop following the player's look */
  dispose() { this.follow?.(); this.follow = null; }
  private dressFor(w: Weather | undefined) {
    const k = `${w?.oilskin ? "o" : w?.jumper ? "j" : ""}|${w?.helm ?? ""}|${w?.body ?? ""}|${w?.legs ?? ""}|${w?.cloak ?? ""}`;
    if (k !== this.wkey) {
      // (armor goes over the clothes themselves: an oilskin or a thick jumper would not fit under it)
      this.models = buildParts(this.look, w?.body ? { helm: w.helm } : w ?? {}); this.wkey = k;
      const a = armorParts(this.look, w?.body, w?.legs, w?.helm === "mail-coif", w?.cloak); this.plates = PARTS.map((p) => (a[p.n] ? chunky(a[p.n]!.slice(), 1, p.n === "chest" ? 1.02 : 1) : null));
    }
    return this.models;
  }

  /** the shot's way turned into the character's own space */
  private aimBow(s: AvatarState, dt: number) {
    if (!s.aim || s.tool?.kind !== "bow") { this.bowWay = null; return; }
    const m = (s.frame ?? placeAt(s.x, s.y, s.z, s.yaw)).m, a = s.aim, to = norm([m[0]! * a[0] + m[1]! * a[1] + m[2]! * a[2], m[3]! * a[0] + m[4]! * a[1] + m[5]! * a[2], m[6]! * a[0] + m[7]! * a[1] + m[8]! * a[2]]);
    const k = 1 - Math.exp(-dt * 26), q = this.bowWay ? add(scl(this.bowWay, 1 - k), scl(to, k)) : to; this.bowWay = Math.hypot(...q) < 0.05 ? to : norm(q);
  }
  /** pose the character for this frame and remake its mesh */
  update(st: AvatarState, dt: number) {
    const s = this.hands(this.sized(st), dt);
    this.time += dt;
    this.motion(s, dt);
    this.aimBow(s, dt);
    const want = this.target(s, dt);
    // ease toward the target (fast enough to keep up with a swing, slow enough to blend one action into the next)
    const k = 1 - Math.exp(-dt * (s.tool && s.tool.t > 0 ? 40 : 14)), p = this.pose;
    for (let a = 0; a < 3; a++) { p.root[a] = lerp(p.root[a]!, want.root[a]!, k); p.rootR[a] = lerp(p.rootR[a]!, want.rootR[a]!, k); }
    if (want.ride) p.root[1] = lerp(p.root[1], want.root[1], Math.max(k, want.ride)); // the hips ride the planted legs, unlagged
    this.base = want.feet ? this.base : this.base * Math.exp(-dt * 14);
    for (let i = 0; i < PARTS.length; i++) for (let a = 0; a < 3; a++) p.r[i]![a] = lerp(p.r[i]![a]!, want.r[i]![a]!, k);
    p.ik = want.ik; p.feet = want.feet;
    this.playMove(s, p, dt); this.reachFor(p, dt);
    const hk = 1 - Math.exp(-dt * 20);
    for (const l of ["armR", "armL", "legR", "legL"] as const) {
      const on = l[0] === "l" && p.feet ? p.feet[l === "legR" ? 0 : 1].at : l === "armR" && this.bowOn ? p.ik.armR ?? this.last.armR ?? [0.1, 1.3, -0.3] : l === "armL" && this.left !== null ? this.last.armL ?? [0, 1, -0.4] : p.ik[l];
      if (on) this.last[l] = on; this.hold[l] += ((on ? 1 : 0) - this.hold[l]) * hk; if (!on && this.hold[l] < 0.01) this.hold[l] = 0;
    }
    this.solve();
    if (this.bowOn) { // the right hand draws the string back to the nock (which sits on the bow in the left hand)
      p.ik.armR = add(this.bowFrame().W([0, 0, -0.03 - this.bowDraw * 0.42]), [0.02, -0.01, 0]);
      this.solve();
    }
    if (this.left !== null) { // the left hand goes to the handle too
      const F = this.toolFrame(this.spadeTilt); this.last.armL = add(F[1], scl(F[0].slice(3, 6), this.left)); this.solve();
    }
    this.changeHands();
    const place = s.frame ?? placeAt(s.x, s.y, s.z, s.yaw);
    this.build(s, place);
  }
  /** the stride's body and arms, by its clock (0: the right foot lands) and how fast it goes; `m`: how much on the move */
  private strides(m: number, jog: number, run: number, u: number) {
    if (!hasMoves() || m < 0.01) return null;
    const a = moment("walk", u), b = jog > 0.01 ? moment("jog", u) : a, c = run > 0.01 ? moment("run", u) : b;
    if (this.lefty) { // (the body above the waist will be turned round: half a stride on, so that each arm still goes with the other side's leg)
      const v = (u + 0.5) % 1, a2 = moment("walk", v), b2 = jog > 0.01 ? moment("jog", v) : a2, c2 = run > 0.01 ? moment("run", v) : b2;
      for (const [m0, m1] of [[a, a2], [b, b2], [c, c2]] as const) for (let i = 1; i < m0.q.length; i++) m0.q[i] = m1.q[i]!;
    }
    return { q: a.q.map((q, i) => { const j = jog > 0.01 ? mix(q, b.q[i]!, jog) : q; return run > 0.01 ? mix(j, c.q[i]!, run) : j; }), w: m };
  }
  /** a tool's use, a blow taken or a fall over the pose: its moment, and the hips and feet where it has the legs */
  private playMove(s: AvatarState, p: Pose, dt: number) {
    const was = this.act, tl = s.tool, afoot = s.act === "stand" || s.act === "walk", use = tl && tl.t > 0 && !shownEmote(s) && !s.carry && afoot ? useOf(tl.kind, tl.model) : undefined;
    this.act = null;
    if (hasMoves() && s.move && afoot) {
      const { id, t } = s.move, q = t / (MOVE_SECS[id] ?? secsOf(id));
      if (q < 1 || id === "fall") this.act = { id, key: id, m: moment(id, q), w: id === "fall" ? 1 : ease(clamp((1 - q) / (id === "hurt" ? 0.6 : 0.25), 0, 1)), legs: 1, tip: 0 };
    } else if (use) {
      if (tl!.t < this.swungT || !was) this.chain = this.time - this.swungAt < 0.45 ? this.chain + 1 : 0;
      const id = tl!.heavy ? "slashC" : use.moves[this.chain % use.moves.length]!;
      this.act = { id, key: id + this.chain, m: moment(id, moveClock(id, tl!.t)), w: s.kit?.ready ? 1 : ease(clamp((1 - tl!.t) / 0.32, 0, 1)), legs: use.legs ?? 1, tip: use.tip ?? 0 }; this.left = use.left ?? null;
      this.swungAt = this.time;
    } else if (hasMoves() && afoot && s.kit && (s.kit.ready || s.kit.guard) && tl && (tl.t <= 0 || speared(tl)) && ARMED.has(tl.kind) && tl.kind !== "bow" && !s.carry && !shownEmote(s)) {
      // squared up: the stance has the legs and the back; with a blade alone held up against a blow, the arms as well
      const sh = this.shieldOn(s), up = !!s.kit.guard && tl.kind === "sword" && !sh, id = up ? "parry" : sh ? "readyS" : "ready";
      this.guardT = s.kit.guard ? this.guardT + dt : 0;
      this.act = { id, key: id, m: moment(id, up ? Math.min(0.6, this.guardT / 0.3) : (this.time / secsOf(id)) % 1), w: 1, legs: 1, tip: 0, arms: up ? 1 : 0 };
    }
    this.swungT = tl?.t ?? 0;
    const A = this.act;
    if (A ? A.key !== was?.key : was && s.kit) { this.from = this.now; this.over = 0; }
    this.over = Math.min(1, this.over + dt / 0.13);
    const legs = A && p.feet && (A.id === "fall" || A.id === "roll" || (s.speed ?? 0) < 0.5) ? A.legs : 0;
    this.legW += (legs - this.legW) * (1 - Math.exp(-dt * (A?.id === "fall" || A?.id === "roll" ? 30 : 11)));
    if (A && p.feet) {
      const k = this.legW * A.w, M = A.m, [hip, ...ank] = M.at as [V3, V3, V3], H = mq(M.q[0]!);
      p.feet = p.feet.map((f, i): Step => {
        const y = this.feet.f[i]!.y - this.base, at = add(ank[i]!, [0, y, 0]);
        return { at: add(scl(f.at, 1 - k), scl(at, k)), m: mq(mix(qm(f.m), M.q[8 + i]!, k)), toe: lerp(f.toe, clamp(M.toe[i]!, -0.2, 0.9), k) };
      }) as [Step, Step];
      p.root = add(scl(p.root, 1 - k), scl(add(hip, mv(H, [0, 0.05, 0])), k)); // (the hips' joints are 5 cm under the root)
    }
    const F = this.from, o = ease(this.over);
    if (F && o < 1 && p.feet) {
      p.root = add(scl(F.root, 1 - o), scl(p.root, o));
      if (F.feet) p.feet = p.feet.map((f, i): Step => { const g = F.feet![i]!; return { at: add(scl(g.at, 1 - o), scl(f.at, o)), m: mq(mix(qm(g.m), qm(f.m), o)), toe: lerp(g.toe, f.toe, o) }; }) as [Step, Step];
    }
  }
  /** a part's own turn, with the stride's and the move's over it (`own`: from its joints) */
  private turned(i: number, own: M3, hips: M3): M3 {
    const W = this.walkQ, A = this.act, F = this.from, o = ease(this.over), j = MOVED[i]!;
    const mine = this.bowRest ? i === IX.armL || i === IX.foreL : i === IX.armR || i === IX.foreR, sway = this.armed && mine ? this.armSway : 1;
    if (W && sway > 0) own = mm(mq(mix(NOTURN, W.q[j]!, W.w * sway)), own);
    if (A || (F && o < 1)) {
      let q = qm(own);
      if (A) {
        // (the chest faces as the move has it, whatever the hips do under it)
        const Q = A.m.q, C = i === IX.chest ? mm(flip(hips), mm(mq(Q[0]!), mq(Q[1]!))) : null, want = C ? qm(A.arms === 0 ? mm(C, own) : C) : Q[j]!;
        q = mix(q, want, i === IX.hips ? A.w * this.legW : A.arms !== undefined && i !== IX.chest && i !== IX.head ? A.w * A.arms : A.w);
      }
      if (F && o < 1) q = mix(F.q[j]!, q, o);
      own = mq(q); if (A?.arms !== undefined && i === IX.head) own = mm(own, rot(0.24 * A.w * o, 0, 0)); // (eyes on them, not on the ground)
    }
    return own;
  }
  /** the tool's frame in the right hand, turned as the move turns the wrist */
  private toolFrame(tilt = 0): [M3, V3] {
    const W = this.foreWas; // (null while the pose is worked out)
    if (this.act) tilt += this.act.tip * this.act.w * ease(this.over);
    const R = mm(W ? W.R : this.R[IX.foreR]!, mq(this.grip)), F = basis(mv(R, TX), mv(R, TY)), c = Math.cos(tilt), sn = Math.sin(tilt);
    return [this.pointed(mm(F, [1, 0, 0, 0, c, sn, 0, -sn, c])), W ? add(W.P, mv(W.R, GRIP)) : this.at("foreR", GRIP)];
  }
  /** the way the thing in hand points (the character's own space), where the pose says so: eased, and how much of it is so */
  private point: V3 | null = null; private pointAt: V3 = [0, 0, -1]; private pointW = 0; private quick = 13;
  private bowRest = false; private guardT = 0;
  /** a hand's frame turned so that what it holds points that way; a move that has the arms has the wrist as well */
  private pointed(F: M3): M3 {
    const A = this.act, k = this.pointW * (A && A.arms !== 0 ? 1 - A.w * ease(this.over) : 1); if (k < 0.01) return F;
    const Y = norm(this.pointAt), X0 = F.slice(0, 3), X = sub(X0, scl(Y, dot(X0, Y)));
    return mq(mix(qm(F), qm(basis(Math.hypot(...X) < 1e-3 ? [1, 0, 0] : norm(X), Y)), k));
  }

  // ── what is in the hand, and what hangs on belt and back (slung.ts) ──
  /** the id of what is in the hand; what is being changed for what (0..1 of the way; the thing itself changes places halfway) */
  private inHand: string | null = null; private holding: AvatarState["tool"]; private swap: { t: number; from: string | null; to: string | null } | null = null; private armedYet = false;
  /** the state with the tool that is really in the hand now */
  private hands(s: AvatarState, dt: number): AvatarState {
    const K = s.kit, tl = s.tool; if (!K || !hasMoves()) { this.point = null; this.lefty = this.leftW = 0; return s; }
    this.rightOne = K.worn.find((w) => w !== K.left);
    const id = tl && tl.kind !== "hands" && (tl.carry || tl.t > 0) ? tl.model ?? tl.kind : null, now = !!tl && (tl.t > 0 || tl.draw > 0);
    const busy = BUSY.has(s.act) || !!s.carry || !!shownEmote(s), want = id && !busy && (K.out || now || !spotOf(id)) ? id : null;
    this.chosen = id && spotOf(id) ? id : null;
    if (busy || !this.armedYet) { this.inHand = want; this.swap = null; this.armedYet = true; }
    if (want !== this.inHand && !this.swap) this.swap = { t: 0, from: this.inHand, to: want };
    const W = this.swap;
    if (W) {
      if (W.t < 0.5) W.to = want;
      const was = W.t; W.t += dt / SWAP; if (now && want === W.to) W.t = Math.max(W.t, 0.5); // (struck with at once: it is in the hand)
      if (was < 0.5 && W.t >= 0.5) { this.inHand = W.to; const at = W.to && placeOf(W.to, this.body, 0, 0); if (at && !now) { this.pointAt = [...at.up]; this.pointW = 1; } }
      if (W.t >= 1) this.swap = null;
    }
    // which hand it is: the thing in it, or the one it reaches for
    const mine = this.swap ? (this.swap.t < 0.5 ? this.swap.from ?? this.swap.to : this.swap.to ?? this.swap.from) : this.inHand;
    this.lefty = !busy && mine && mine === K.left ? 1 : 0; this.leftW = busy ? 0 : clamp(this.leftW + (this.lefty ? dt : -dt) / 0.16, 0, 1);
    if (this.inHand && this.inHand === id) this.holding = tl;
    return { ...s, tool: this.inHand && this.holding ? (this.inHand === id ? tl : { ...this.holding, t: 0, draw: 0, nocked: false }) : undefined };
  }
  /** the hand goes to where a thing hangs, to take it or put it back */
  private reachFor(p: Pose, dt: number) {
    const W = this.swap, id = W && (W.t < 0.5 ? W.from ?? W.to : W.to ?? W.from);
    if (W && id && W.t > 0.05 && W.t < 0.62 && !p.ik.armR && !this.bowOn) {
      const R = reachOf(id), at = placeOf(id, this.body, 0, 0), over = this.lefty && !crossed(id, this.rightOne); // (a left-hand thing at the hip a right hand would find it at: the left hand goes across)
      if (R && at) { p.ik[R.left ? "armL" : "armR"] = add(over ? [-R.at[0], R.at[1], R.at[2]] : R.at, [p.root[0], p.root[1] - 0.95, p.root[2]]); if (W.from && W.t < 0.5) this.point = at.up; }
    }
    const to = this.point; this.pointW += ((to ? 1 : 0) - this.pointW) * (1 - Math.exp(-dt * 14));
    if (to) { const k = 1 - Math.exp(-dt * this.quick), q = this.pointW < 0.05 ? to : add(scl(this.pointAt, 1 - k), scl(norm(to), k)); this.pointAt = Math.hypot(...q) < 0.05 ? [0.3, 0.3, -1] : norm(q); }
  }
  // ── the left hand: everything above is worked out for the right one, and the body from the waist up is then turned round, left for right ──
  /** is it the left hand's, and how far the body has changed over; the right-hand thing on you */
  private lefty: 0 | 1 = 0; private leftW = 0; private rightOne: string | undefined;
  /** the right forearm as it was before the change */
  private foreWas: { R: M3; P: V3 } | null = null;
  private changeHands() {
    this.foreWas = null; const w = ease(this.leftW); if (w < 0.001) return;
    const R = this.R, P = this.P, hp = R[IX.hips]!, ch = R[IX.chest]!, own = (i: number, up: M3) => qm(mm(flip(up), R[i]!));
    this.foreWas = { R: [...R[IX.foreR]!], P: [...P[IX.foreR]!] };
    const was = { chest: own(IX.chest, hp), armR: own(IX.armR, ch), armL: own(IX.armL, ch), foreR: own(IX.foreR, R[IX.armR]!), foreL: own(IX.foreL, R[IX.armL]!) };
    const turn = (up: M3, a: Quat, b: Quat) => mm(up, mq(mix(a, [b[0], -b[1], -b[2], b[3]], w))); // (b, seen in a mirror)
    const put = (n: Part, up: Part, a: Quat, b: Quat) => { const i = IX[n], u = IX[up]; R[i] = turn(R[u]!, a, b); P[i] = add(P[u]!, mv(R[u]!, this.ats[i]!)); };
    R[IX.chest] = turn(hp, was.chest, was.chest);
    put("armR", "chest", was.armR, was.armL); put("armL", "chest", was.armL, was.armR); put("foreR", "armR", was.foreR, was.foreL); put("foreL", "armL", was.foreL, was.foreR);
    P[IX.head] = add(P[IX.chest]!, mv(R[IX.chest]!, this.ats[IX.head]!)); // (the head looks where it looked)
  }
  /** a frame of something in the right hand, as the left one has it (what is drawn in it is mirrored as well) */
  private inLeft(F: M3, G: readonly number[]): [M3, V3] {
    const f = this.foreWas!, L = mm(flip(f.R), F), g = mv(flip(f.R), sub([...G] as V3, f.P)), R = this.R[IX.foreL]!;
    return [mm(R, [L[0]!, -L[1]!, -L[2]!, -L[3]!, L[4]!, L[5]!, -L[6]!, L[7]!, L[8]!]), add(this.P[IX.foreL]!, mv(R, [-g[0], g[1], g[2]]))];
  }
  /** the light a blade leaves behind it on a swing: triangles in the world (7 floats a corner, alpha 40 + how solid), for the viewer to blend */
  trail = new Float32Array(0); private arc: { a: V3; b: V3; t: number }[] = [];
  private streak(tl: AvatarState["tool"], F: M3 | null, G: V3, mesh: Float32Array | null, W: (p: V3) => V3) {
    if (tl && F && mesh && tl.t > 0.2 && tl.t < IMPACT + 0.14 && tl.kind !== "bow") {
      const top = topOf(mesh); this.arc.push({ a: W(add(G, scl(F.slice(3, 6), top * 0.5))), b: W(add(G, scl(F.slice(3, 6), top))), t: this.time });
    }
    this.arc = this.arc.filter((q) => this.time - q.t < 0.13);
    const n = this.arc.length; if (n < 2) { if (this.trail.length) this.trail = new Float32Array(0); return; }
    const o: number[] = [], put = (p: V3, k: number) => o.push(p[0], p[1], p[2], 0.95, 0.97, 1, 40 + k);
    for (let i = 1; i < n; i++) {
      const p = this.arc[i - 1]!, q = this.arc[i]!, kp = Math.max(0, 1 - (this.time - p.t) / 0.13) * 0.38, kq = Math.max(0, 1 - (this.time - q.t) / 0.13) * 0.38;
      put(p.a, 0); put(p.b, kp); put(q.b, kq); put(p.a, 0); put(q.b, kq); put(q.a, 0);
    }
    this.trail = new Float32Array(o);
  }
  /** the state as someone this tall measures it: everything given in metres of the world, in their own size */
  private sized(s: AvatarState): AvatarState {
    const k = 1 / this.tall; if (k === 1) return s;
    return {
      ...s, speed: s.speed === undefined ? undefined : s.speed * k, seatY: s.seatY === undefined ? undefined : s.seatY * k,
      oars: s.oars && { ...s.oars, lock: scl(s.oars.lock, k) }, tiller: s.tiller && scl(s.tiller, k),
      cook: s.cook && { ...s.cook, d: s.cook.d * k }, carry: s.carry && { x: s.carry.x * k, y: s.carry.y * k, z: s.carry.z * k },
    };
  }

  /** how the body moved since last frame (own space and size), eased; and landing from a jump or a fall */
  private motion(s: AvatarState, dt: number) {
    const w = this.was, k = 1 / this.tall, V = this.moved; this.was = { x: s.x, y: s.y, z: s.z, yaw: s.yaw, act: s.act, vy: s.vy ?? 0 };
    V.dx = V.dy = V.dz = V.turn = 0;
    if (w && !s.frame && dt > 1e-4) {
      const [ex, ez, et] = s.drift ?? [0, 0, 0]; let gx = (s.x - w.x - ex) * k, gz = (s.z - w.z - ez) * k;
      const d = Math.hypot(gx, gz), most = ((s.speed ?? 0) * 1.6 + 0.4) * dt; // (carried or put somewhere: not walked)
      if (d > 1.2 || Math.abs(s.y - w.y) > 0.7) { this.standing = false; this.base = 0; return; } // (put down somewhere else: the feet start afresh)
      if (d > most) { gx *= most / d; gz *= most / d; }
      const c = Math.cos(w.yaw), sn = Math.sin(w.yaw); let turn = s.yaw - w.yaw - et; turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
      V.dx = gx * c - gz * sn; V.dz = gx * sn + gz * c; V.dy = (s.y - w.y) * k; V.turn = turn;
      const vx = V.dx / dt, vz = V.dz / dt, e = 1 - Math.exp(-dt * 14), slow = 1 - Math.exp(-dt * 9), c2 = Math.cos(turn), s2 = Math.sin(turn);
      [this.vx, this.vz] = [this.vx * c2 - this.vz * s2, this.vx * s2 + this.vz * c2]; // (the old speed, in the space as it is turned now)
      const ox = this.vx, oz = this.vz; this.vx += (vx - ox) * e; this.vz += (vz - oz) * e;
      this.ax += (clamp((this.vx - ox) / dt, -20, 20) - this.ax) * slow; this.az += (clamp((this.vz - oz) / dt, -20, 20) - this.az) * slow;
      this.spin += (clamp(turn / dt, -6, 6) - this.spin) * slow;
    } else { const e = Math.exp(-dt * 10); this.vx *= e; this.vz *= e; this.ax *= e; this.az *= e; this.spin *= e; }
    if (w?.act === "air" && (s.act === "stand" || s.act === "walk")) this.giveV -= clamp(-w.vy, 0, 14) * 0.27; // landed: the knees take it
    if (w && w.act !== "air" && s.act === "air" && (s.vy ?? 0) > 2) this.giveV += 0.9; // pushed off
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.giveV += (-190 * this.give - 19 * this.giveV) * h; this.give = clamp(this.give + this.giveV * h, -0.3, 0.06); }
  }
  private moved = { dx: 0, dy: 0, dz: 0, turn: 0 };

  /** the feet for this frame, and the hips over them */
  private legs(s: AvatarState, p: Pose, dt: number, speed: number, run: number) {
    const F = this.feet, B = this.body, k = this.tall, v = Math.hypot(this.vx, this.vz), g = this.ground;
    if (!this.standing) F.reset(B.stance);
    this.standing = true;
    const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
    F.step(dt, {
      ...this.moved, speed, run, stance: B.stance, dirX: v > 0.2 ? this.vx / v : 0, dirZ: v > 0.2 ? this.vz / v : -1,
      ground: g && !s.frame ? (x, z, y) => { const h = g(s.x + (x * c + z * sn) * k, s.y + y * k, s.z + (-x * sn + z * c) * k); return h === null ? null : (h - s.y) / k; } : null,
    });
    const [R, L] = F.f, m = F.going, jog = clamp((speed - 1.8) / 1.6, 0, 1), over = (R.y + L.y) / 2;
    // on uneven ground the body is between its feet (on stairs it glides up, though the walker goes up a step at a time)
    this.base -= this.moved.dy; this.base += (clamp(over, -0.5, 0.35) - this.base) * (1 - Math.exp(-dt * 22));
    const base = this.base;
    let low = Infinity;
    const LEG = (THIGH + TO_ANKLE) * 0.992, step = (f: Foot): Step => {
      const a = f.pitch, tilt = f.slope, m3 = rot(a + tilt, f.yaw, 0), piv: V3 = a > 0 ? [0, 0, HEEL] : [0, 0, -BALL];
      // about the heel while the toes are up, about the ball of the foot while the heel is
      const at = add([f.x, f.y + f.lift - base, f.z], add(mv(rot(tilt, f.yaw, 0), piv), mv(m3, [0, ANKLE, -piv[2]])));
      low = Math.min(low, at[1] + 0.05 + Math.sqrt(Math.max(0.05, LEG * LEG - sq(at[2]) - sq(Math.abs(at[0]) - B.legX))) + (f.sw >= 0 && f.sw < 0.8 ? (0.8 - f.sw) * 0.6 : 0));
      return { at, m: m3, toe: a < 0 ? -a * (f.sw < 0 ? 0.85 : 0.85 * Math.max(0, 1 - f.sw * 3)) : 0 };
    };
    p.feet = [step(R), step(L)];
    // walking, the hips are high over the straight leg and low when the feet are apart; running, low mid-step and up in the flight
    const u = F.ph, mid = F.duty / 2, bob = lerp(0.012, 0.042, jog) * (1 + 0.3 * run) * Math.cos(4 * Math.PI * (u - mid)) * (jog > 0.5 ? -1 : 1) * Math.abs(2 * jog - 1);
    const want = Math.min(low, lerp(0.95, lerp(0.94, 0.905, jog) + bob, m) - 0.006 * B.stoop) - DUCK * this.lowK;
    this.hipY += (want - this.hipY) * (1 - Math.exp(-dt * lerp(want < this.hipY ? 40 : 22, 15, jog * m)));
    p.root = [0, this.hipY + this.give, 0]; p.ride = 1;
    return { m, jog, u, mid };
  }
  /** the feet are being placed (last frame too) */
  private standing = false;
  /** on a horse: the knees go out round it */
  private astride = false;

  // ── the target pose for an action ──
  private target(s: AvatarState, dt: number): Pose {
    const p = restPose(), r = p.r, t = this.time, look = clamp(s.look ?? 0, -0.8, 0.8);
    /** a height or a point fixed in the world, in this person's own size */
    const k = 1 / this.tall, fix = (x: number, y: number, z: number): V3 => [x * k, y * k, z * k], g = this.girth;
    const set = (n: Part, x: number, y = 0, z = 0) => { r[IX[n]] = [x, y, z]; };
    const arms = (x: number, z: number, fore: number) => { set("armR", x, 0, z); set("armL", x, 0, -z); set("foreR", fore); set("foreL", fore); };
    const sit = (seat: number) => {
      p.root = [0, seat + 0.1, 0.06];
      const knee = -1.45 + Math.max(0.1, Math.acos(Math.min(1, 0.995 * k))); // (long legs stretch forward, so the feet stay on the floor)
      set("thighR", 1.45, 0, 0.1); set("thighL", 1.45, 0, -0.1); set("shinR", knee); set("shinL", knee);
    };
    this.astride = s.act === "saddle"; this.walkQ = null; this.armed = false; this.left = null; this.spadeTilt = 0; this.point = null; this.quick = 13; this.armSway = 0; this.bowRest = false;
    this.lowK += ((s.low && (s.act === "stand" || s.act === "walk") ? 1 : 0) - this.lowK) * (1 - Math.exp(-dt * 11)); if (this.lowK < 0.002) this.lowK = 0;
    const speed = s.speed ?? 0, afoot = this.standing; this.standing = false; // (`legs` says so again)
    set("head", look * 0.6);
    switch (s.act) {
      case "stand": case "walk": case "push": {
        // An old man's gait: short steps, a wide stance, a rolling sway from foot to foot, arms out round the belly, and
        // a lumbering trot rather than a sprint. A young one's is the same with less of the roll.
        this.standing = afoot;
        const run = s.act === "walk" && s.run ? clamp((speed - 4.4) / 1.8, 0, 1) : 0;
        const { m, jog, u, mid } = this.legs(s, p, dt, s.act === "stand" ? Math.min(speed, 0.2) : speed, run), brisk = clamp(speed / 1.4, 0, 1);
        const roll = 0.6 + 0.4 * this.body.stoop, sn = Math.cos(2 * Math.PI * u), side = Math.cos(2 * Math.PI * (u - mid)); // sn 1: the right foot lands; side 1: it carries the weight
        // standing: breathing, and the weight going slowly from one leg to the other
        const still = 1 - m, shift = still * Math.tanh(2.2 * Math.sin(t * 0.37 + this.seed)) * 0.028, breath = still * Math.sin(t * 1.5 + this.seed);
        p.root[0] = side * lerp(0.035, 0.018, jog) * roll * m * brisk + shift; p.root[1] -= Math.abs(shift) * 0.25;
        // leaning into it: forward speeding up, back pulling up, inward on a turn
        const lean = clamp(this.az * 0.011, -0.13, 0.15) - 0.035 * jog * m - 0.05 * run, bank = clamp(this.spin * Math.min(speed, 6) * 0.011 - this.ax * 0.006, -0.2, 0.2);
        p.rootR = [lean, 0, bank];
        // the arms swing against the legs, a little behind them, the elbow closing as the hand comes forward
        const back = Math.cos(2 * Math.PI * (u - 0.045)), amp = lerp(0.3 * brisk, lerp(0.5, 0.75, run), jog) * m, el = lerp(0.24, lerp(0.95, 1.35, run), jog * m);
        const arm = (n: "R" | "L", f: number, o: number) => {
          set(`arm${n}`, f * amp - 0.12 * jog * m, 0, o * (this.body.armOut + 0.04 * jog * m + 0.012 * breath)); set(`fore${n}`, el + 0.35 * f * amp + 0.02 * breath, -o * 0.25 * jog * m);
        };
        arm("R", -back, 1); arm("L", back, -1);
        set("chest", -(0.02 + 0.02 * jog) * m + 0.016 * breath + this.give * 1.1, sn * lerp(0.09, 0.16, jog) * m * brisk, side * 0.035 * roll * m * brisk + shift * 1.1);
        set("hips", 0, -sn * lerp(0.07, 0.12, jog) * m * brisk, -side * lerp(0.05, 0.03, jog) * roll * m * brisk - shift * 1.6); // the pelvis turns with the stride and drops over the swinging leg
        r[IX.head] = [look * 0.6 - lean * 0.7 - this.give * 0.8, -sn * 0.03 * m, -bank * 0.6 - shift * 0.4]; // (the eyes stay level)
        // the head turns to where you look, the shoulders a little after it
        const side2 = s.lookYaw ?? 0, turnTo = s.act === "push" || s.carry ? 0 : clamp(side2, -1.15, 1.15) * clamp((2.6 - Math.abs(side2)) / 0.7, 0, 1);
        this.headYaw += (turnTo - this.headYaw) * (1 - Math.exp(-dt * 7));
        r[IX.head]![1] += this.headYaw * 0.72 + still * 0.1 * Math.sin(t * 0.23 + this.seed * 2) * Math.sin(t * 0.61); r[IX.chest]![1] += this.headYaw * 0.2;
        if (s.act !== "push" && !s.carry && (this.walkQ = this.strides(m, jog, run, u))) {
          // the stride's own move has the body and arms: what is left here is the leaning, the looking and the build
          const c = r[IX.chest]!, w = 1 - m, out = this.body.armOut * 0.5, so = this.body.stoop, up = (0.05 + 0.1 * jog + 0.08 * run) * m; // (`up`: it leans further than suits us; and an old back does not stoop on top of that)
          r[IX.hips] = scl(r[IX.hips]!, w); r[IX.chest] = [c[0] * w + this.give * 1.1 * m + up + (0.16 * so + 0.02) * m, c[1] * w + this.headYaw * 0.2 * m, c[2] * w]; r[IX.head] = [look * 0.6 - lean * 0.7 - this.give * 0.8 - up - 0.14 * so * m, this.headYaw * 0.72, -bank * 0.6];
          set("armR", 0, 0, lerp(this.body.armOut, out, m)); set("armL", 0, 0, -lerp(this.body.armOut, out, m)); set("foreR", 0.24 * w); set("foreL", 0.24 * w);
        }
        if (this.lowK) { // crouched: bent forward over the knees, the seat out behind, the eyes still ahead
          const q = this.lowK; p.root[2] += 0.13 * q; p.rootR[0] -= 0.22 * q; r[IX.chest]![0] -= 0.4 * q; r[IX.head]![0] += 0.52 * q;
          for (const n of ["R", "L"] as const) { r[IX[`arm${n}`]]![0] += 0.42 * q; r[IX[`fore${n}`]]![0] += 0.5 * q; }
        }
        set("thighR", 0.15); set("thighL", 0.15); set("shinR", -0.3); set("shinL", -0.3); // (about where the legs are, for when they stop reaching)
        if (s.act === "push") { // leaning into the boat's stern, arms out to it, short steps
          p.rootR = [-0.42, 0, 0]; p.root[1] -= 0.04; p.root[2] = 0.12; r[IX.head] = [0.25, 0, 0];
          set("chest", -0.15); p.ik.armR = fix(0.2, 1.08, -0.62); p.ik.armL = fix(-0.2, 1.08, -0.62);
        }
        if (s.carry && s.act !== "push") { // the load held against the chest, leaning back a little under it
          const c = s.carry;
          set("chest", 0.07 + 0.015 * Math.sin(t * 1.7) * (1 - m), sn * 0.05 * m); p.rootR = [lean * 0.4, 0, bank * 0.4];
          p.ik.armR = [c.x, c.y - this.base, c.z]; p.ik.armL = [-c.x, c.y - this.base, c.z]; // (the load goes up a stair with the walker)
        }
        break;
      }
      case "air": {
        // going up: one knee driven high, the other leg trailing from the push; coming down: both reach for the ground, arms out
        const v = s.vy ?? 0, up = clamp(v / 6, -1, 1), rise = ease(clamp((up + 0.35) / 1.1, 0, 1)), lead = this.feet.ph < 0.5 ? "L" : "R", rear = lead === "L" ? "R" : "L", pace = clamp(speed / 5, 0, 1);
        set(`thigh${lead}`, lerp(0.5, 1.0 + 0.2 * pace, rise)); set(`shin${lead}`, lerp(-0.55, -1.45, rise));
        set(`thigh${rear}`, lerp(0.2, -0.25 - 0.25 * pace, rise)); set(`shin${rear}`, lerp(-0.4, -0.55 - 0.3 * pace, rise));
        const flap = v < -7 ? 0.18 * Math.sin(t * 17) : 0; // (a long fall)
        set("armR", lerp(0.45, 0.7, rise), 0, lerp(1.15, 0.45, rise) + flap); set("armL", lerp(0.45, 0.7, rise), 0, -lerp(1.15, 0.45, rise) - flap);
        set("foreR", lerp(0.45, 0.95, rise)); set("foreL", lerp(0.45, 0.95, rise));
        set("chest", lerp(-0.12, 0.02, rise) - 0.06 * pace); r[IX.head]![0] += lerp(-0.12, 0.06, rise);
        p.root[1] = 0.95 + this.give;
        break;
      }
      case "climb": { // flat against it: a hand goes up as the other pulls, the foot under it pushes, knees out
        const c = (s.climb ?? 0) * Math.PI * 2, a = Math.sin(c), b = Math.cos(c) * 0.5 + 0.5;
        p.root = [0.035 * a, (0.93 + 0.02 * Math.cos(c * 2)) * 1, -0.02]; p.rootR = [-0.06, 0, -0.05 * a];
        set("armR", 2.45 + 0.42 * a, 0, 0.3); set("armL", 2.45 - 0.42 * a, 0, -0.3); set("foreR", 0.55 - 0.45 * a); set("foreL", 0.55 + 0.45 * a);
        set("thighR", 0.82 - 0.5 * a, 0, 0.42); set("thighL", 0.82 + 0.5 * a, 0, -0.42); set("shinR", -1.05 + 0.55 * a); set("shinL", -1.05 - 0.55 * a);
        set("chest", -0.04, 0.07 * a, 0); set("head", 0.3 + look * 0.3 + 0.05 * b, 0.12 * a);
        break;
      }
      case "swim": {
        if (speed > 0.3) { // breaststroke: pull out and round, hands together under the chin, shoot forward; frog kick
          this.swimPh += dt * (0.55 + speed * 0.18);
          const c = this.swimPh % 1;
          p.root = [0, 1.06 * k, 0.5]; p.rootR = [-1.2, 0, 0]; set("head", 1.0);
          let ax: number, az: number, fore: number;
          if (c < 0.4) { const q = ease(c / 0.4); ax = lerp(2.85, 1.35, q); az = lerp(0.15, 1.25, q); fore = lerp(0.1, 0.6, q); }
          else if (c < 0.6) { const q = ease((c - 0.4) / 0.2); ax = lerp(1.35, 1.9, q); az = lerp(1.25, 0.2, q); fore = lerp(0.6, 1.9, q); }
          else { const q = ease((c - 0.6) / 0.4); ax = lerp(1.9, 2.85, q); az = 0.15; fore = lerp(1.9, 0.1, q); }
          arms(ax, az, fore);
          const kick = c < 0.45 ? ease(c / 0.45) : 1 - ease(Math.min(1, (c - 0.45) / 0.2));
          set("thighR", -0.05 + 0.85 * kick, 0, 0.12 + 0.35 * kick); set("thighL", -0.05 + 0.85 * kick, 0, -0.12 - 0.35 * kick);
          set("shinR", -0.1 - 1.7 * kick); set("shinL", -0.1 - 1.7 * kick);
        } else { // treading water: upright, legs cycling, hands sculling
          const w = t * 2.2;
          p.root = [0, 1.47 * k - 0.54 + 0.02 * Math.sin(w * 2), 0]; set("chest", -0.08); // (the chin just clear of the water, however tall)
          set("thighR", 0.45 + 0.35 * Math.sin(w), 0, 0.1); set("thighL", 0.45 - 0.35 * Math.sin(w), 0, -0.1);
          set("shinR", -0.8 - 0.4 * Math.cos(w)); set("shinL", -0.8 + 0.4 * Math.cos(w));
          set("armR", 0.55, 0.3 * Math.sin(w * 1.3), 0.75); set("armL", 0.55, -0.3 * Math.sin(w * 1.3), -0.75);
          set("foreR", 0.6); set("foreL", 0.6);
        }
        break;
      }
      case "row": {
        sit(s.seatY ?? 0.8);
        const o = s.oars;
        if (o) {
          // pushing the oars facing the bow: handles forward through the water (blades bite), lifted back
          const c = o.phase % 1, drive = c < 0.55, q = drive ? ease(c / 0.55) : ease((c - 0.55) / 0.45);
          const sweep = drive ? lerp(-0.55, 0.5, q) : lerp(0.5, -0.55, q);
          const dip = drive ? lerp(0.22, 0.32, Math.sin(Math.PI * q)) * (0.4 + 0.6 * o.pull) + 0.05 : 0.12 - 0.05 * Math.sin(Math.PI * q);
          set("chest", drive ? lerp(0.05, -0.28, q) : lerp(-0.28, 0.05, q));
          for (const sd of [1, -1]) {
            const lock: V3 = [o.lock[0] * sd, o.lock[1], o.lock[2]];
            const dir: V3 = [sd * Math.cos(sweep) * Math.cos(dip), -Math.sin(dip), Math.sin(sweep) * Math.cos(dip)];
            const handle = sub(lock, scl(dir, 0.62));
            this.oarAt[sd > 0 ? 0 : 1] = { from: sub(handle, scl(dir, 0.05)), dir };
            p.ik[sd > 0 ? "armR" : "armL"] = handle;
          }
        }
        break;
      }
      case "sit": { // at rest on a bench, a stool or a table's edge: hands on the knees, breathing slowly
        const h = s.seatY ?? 0.45, br = Math.sin(t * 1.4);
        sit(h);
        if (s.reins) { set("chest", -0.1 + 0.01 * br); p.ik.armR = [0.1, h + 0.36 + 0.006 * br, -0.34]; p.ik.armL = [-0.1, h + 0.36 - 0.006 * br, -0.34]; break; }
        if (h > 0.6) { set("shinR", -1.2 + 0.08 * Math.sin(t * 1.1)); set("shinL", -1.3 - 0.08 * Math.sin(t * 1.1 + 1)); } // up high: the legs swing a little
        set("chest", 0.02 + 0.015 * br);
        p.ik.armR = [0.17, h + 0.14 + 0.005 * br, -0.3]; p.ik.armL = [-0.17, h + 0.14 + 0.005 * br, -0.3];
        break;
      }
      case "sleep": { // lying on the back in bed (the frame lays the body down): legs out straight, hands folded on the belly, breathing slowly
        const br = Math.sin(t * 0.9);
        set("thighR", -0.06, 0, 0.05); set("thighL", -0.06, 0, -0.05); set("shinR", 0); set("shinL", 0);
        set("chest", 0.04 + 0.02 * br); set("head", 0.25);
        p.ik.armR = [0.06, 1.12 + 0.01 * br, -0.24 - g]; p.ik.armL = [-0.08, 1.08 + 0.01 * br, -0.24 - g];
        break;
      }
      case "dance": { // a jolly old man's jig: a hop from foot to foot, arms up and swinging, the body swaying with the tune
        const w = t * 5.2, k = Math.sin(w), up = Math.abs(Math.sin(w));
        p.root = [k * 0.05, 0.93 + up * 0.06, 0];
        set("thighR", 0.15 + Math.max(0, k) * 0.7, 0, 0.1); set("shinR", -Math.max(0, k) * 1.1 - 0.05);
        set("thighL", 0.15 + Math.max(0, -k) * 0.7, 0, -0.1); set("shinL", -Math.max(0, -k) * 1.1 - 0.05);
        set("chest", -0.04, k * 0.25, k * 0.08); set("hips", 0, -k * 0.2, 0);
        set("armR", 2.3 + 0.4 * Math.sin(w * 0.5), 0, 0.5 + 0.2 * k); set("foreR", 0.9);
        set("armL", 2.3 - 0.4 * Math.sin(w * 0.5), 0, -0.5 + 0.2 * k); set("foreL", 0.9);
        break;
      }
      case "helm": {
        sit(s.seatY ?? 0.8);
        set("chest", -0.06, 0.25 * Math.sin(t * 0.3) * 0.2);
        if (s.tiller) p.ik.armR = s.tiller;
        p.ik.armL = [-0.12, (s.seatY ?? 0.8) + 0.55, -0.32]; // the sheet in hand
        break;
      }
      case "map": { // a chart in both hands, the head bent over it; or both hands flat on a chart table, leaning in
        const m = s.map ?? { lean: false, t: 1 }, up = clamp(m.t / 0.5, 0, 1), eyeY = s.seatY !== undefined ? s.seatY + 0.76 : 1.6;
        if (s.seatY !== undefined) sit(s.seatY);
        if (m.lean) {
          set("chest", -0.42 * up); set("head", -0.35 * up); p.root[1] -= 0.03 * up;
          p.ik.armR = fix(0.24, 0.95 - 0.04 * Math.sin(t * 0.7), -0.45); p.ik.armL = fix(-0.24, 0.95, -0.5);
        } else {
          set("chest", -0.1 * up); set("head", -0.55 * up + 0.03 * Math.sin(t * 0.6));
          const y = eyeY - 0.75 + 0.2 * up, z = -0.18 - 0.16 * up;
          p.ik.armR = [0.21, y + 0.01 * Math.sin(t * 1.1), z]; p.ik.armL = [-0.21, y, z];
          this.mapUp = up;
        }
        break;
      }
      case "fish": {
        if (s.seatY !== undefined) sit(s.seatY); else { this.standing = afoot; this.legs(s, p, dt, 0, 0); set("thighR", 0.1); set("thighL", 0.1); set("shinR", -0.2); set("shinL", -0.2); }
        const f = s.fish ?? { state: "idle", t: 0 }, eyeY = s.seatY !== undefined ? s.seatY + 0.76 : 1.6;
        let raise = 0, push = 0;
        if (f.state === "cast") raise = f.t < 0.18 ? (f.t / 0.18) * 0.16 : f.t < 0.36 ? 0.16 - ((f.t - 0.18) / 0.18) * 0.24 : -0.08 + Math.min(1, (f.t - 0.36) / 0.6) * 0.08;
        if (f.state === "cast") push = f.t < 0.18 ? (f.t / 0.18) * 0.12 : f.t < 0.36 ? 0.12 - ((f.t - 0.18) / 0.18) * 0.2 : -0.08 * (1 - Math.min(1, (f.t - 0.36) / 0.6));
        if (f.state === "reel" || f.state === "bite") { raise = 0.06 + 0.02 * Math.sin(t * 7); set("chest", 0.12); }
        p.ik.armR = [0.25, eyeY - 0.36 + raise, -0.42 + push];
        p.ik.armL = f.state === "reel" ? [0.13 + 0.04 * Math.cos(t * 9), eyeY - 0.5 + 0.04 * Math.sin(t * 9), -0.3] : [0.12, eyeY - 0.52 + raise * 0.5, -0.3 + push];
        this.rodLocal = [0, eyeY + raise, push];
        break;
      }
      case "cook": {
        const c = s.cook ?? { at: "pot", d: 0.8 }, d = clamp(c.d * this.tall - 0.25, 0.25, 0.7) * k;
        if (c.at === "pot") { // stirring with a long spoon
          const w = t * 3.2;
          set("chest", -0.22); p.root[1] = 0.93; set("thighR", 0.15); set("thighL", 0.05); set("shinR", -0.25); set("shinL", -0.12);
          p.ik.armR = [0.06 + 0.07 * Math.cos(w), 1.02 * k, -d + 0.07 * Math.sin(w)];
          set("armL", 0.1, 0, -0.45); set("foreL", 1.9); // hand on the hip
        } else if (c.at === "quern") { // turning the hand mill's peg, the other hand on the top stone
          const w = t * 2.6;
          p.root[1] = 0.86; set("chest", -0.45); set("thighR", 0.55, 0, 0.12); set("thighL", 0.55, 0, -0.12); set("shinR", -0.95); set("shinL", -0.95);
          p.ik.armR = [(0.05 + 0.13 * Math.cos(w)) * k, 0.72 * k, -d + 0.13 * k * Math.sin(w)];
          p.ik.armL = fix(-0.14, 0.7, -d * this.tall + 0.05);
        } else { // tending the oven: sliding the loaves in with both hands
          const w = Math.sin(t * 1.8);
          set("chest", -0.18); p.ik.armR = [0.14, 1.05 * k, -d - 0.08 * w]; p.ik.armL = [-0.14, 1.05 * k, -d - 0.08 * w];
        }
        break;
      }
      case "saddle": { // astride: the legs round the horse, the feet in the stirrups; up and down with its stride
        const h = s.seatY ?? 1.36, { gait, beat } = s.saddle ?? { gait: 0, beat: 0 }, go = clamp(gait, 0, 1), trot = clamp(gait - 1, 0, 1), fast = clamp(gait - 2, 0, 1), flat = clamp(gait - 3, 0, 1), rise = fast * 0.05 * Math.cos((beat - 0.66) * Math.PI * 2), w = beat * Math.PI * 2, br = Math.sin(t * 1.4) * (1 - go);
        p.root = [0, h + 0.09 + 0.008 * go * Math.sin(w * 2) + 0.035 * trot * (1 - fast) * Math.abs(Math.sin(w)) + rise + fast * 0.015 + flat * 0.05, 0.02 - 0.02 * fast - 0.03 * flat]; // (deep in the saddle at a canter, up out of it and forward at a gallop)
        p.rootR = [0.02 * go * Math.sin(w * 2 + 0.6) * (1 - fast) - 0.05 * trot - 0.06 * fast - 0.2 * flat + 0.05 * fast * Math.cos((beat - 0.86) * Math.PI * 2), 0, 0];
        set("chest", -0.04 - 0.1 * trot - 0.02 * fast - 0.14 * flat + 0.012 * br + 0.03 * trot * Math.sin(w * 2 + 1.5));
        r[IX.head] = [look * 0.6 + 0.12 * trot + 0.06 * fast + 0.26 * flat, clamp(s.lookYaw ?? 0, -1.2, 1.2) * 0.7, 0];
        p.ik.legR = [0.4, h - 0.67, -0.06]; p.ik.legL = [-0.4, h - 0.67, -0.06];
        set("thighR", 1.1, 0, 0.5); set("thighL", 1.1, 0, -0.5); set("shinR", -1); set("shinL", -1);
        p.ik.armL = [-0.07, h + 0.3 + 0.01 * br, -0.4 - g]; if (!s.tool || !s.tool.carry) p.ik.armR = [0.07, h + 0.3 - 0.01 * br, -0.38 - g];
        break;
      }
      case "ride": {
        p.root = [0, 0.92 * k + 0.1, 0.03]; set("chest", -0.38); set("head", 0.25 + look * 0.4);
        const b = s.bike ?? { crank: 0, steer: 0 }, sc = Math.cos(-b.steer), ss = Math.sin(-b.steer);
        // (the bike's own space is ours moved 0.26 m forward: we sit over its saddle)
        const grip = (x: number): V3 => { const dz = 0.15; return fix(x * sc + dz * ss, 1.03, -0.45 - x * ss + dz * sc - 0.26); }; // (about the steering pivot)
        p.ik.armR = grip(0.29); p.ik.armL = grip(-0.29);
        const a = -b.crank, ca = Math.cos(a), sa = Math.sin(a);
        const pedal = (sd: number): V3 => { const y = -sd * 0.17; return fix(sd * 0.11, y * ca + 0.3 + 0.03, y * sa + 0.08 - 0.26); };
        p.ik.legR = pedal(1); p.ik.legL = pedal(-1);
        break;
      }
    }
    // an old body's stoop: the back rounded forward, the head lifted to look ahead, knees never quite straight (a
    // young one stands tall)
    const so = this.body.stoop;
    if (s.act === "stand" || s.act === "walk" || s.act === "fish" || s.act === "cook" || s.act === "air") {
      r[IX.chest]![0] -= 0.16 * so + 0.02; r[IX.head]![0] += 0.14 * so;
    } else if (s.act === "row" || s.act === "helm" || s.act === "sit") { r[IX.chest]![0] -= 0.08 * so; r[IX.head]![0] += 0.08 * so; }
    this.bowOn = false;
    const em = shownEmote(s);
    if (em) this.emotePose(p, em, s.emote!.t, look, s.act !== "walk" && s.act !== "air");
    else if (s.tool && !BUSY.has(s.act)) this.toolArms(p, s.tool, s);
    return p;
  }

  /** a chosen gesture over the pose so far: `t` seconds in; `still`: not walking, so the hips may move too */
  private emotePose(p: Pose, e: Emote, t: number, look: number, still: boolean) {
    const r = p.r, w = this.time, set = (n: Part, x: number, y = 0, z = 0) => { r[IX[n]] = [x, y, z]; };
    const free = (...a: ("armR" | "armL")[]) => { for (const k of a) delete p.ik[k]; };
    const ch = r[IX.chest]!, hd = r[IX.head]!, hips = p.root[1];
    /** a point in front of the body: `x` to the right, `y` above the hips, `z` ahead (kept clear of a round belly) */
    const at = (x: number, y: number, z: number): V3 => [x, hips + y, p.root[2] - z - this.girth * (y < 0.45 ? 1 : 0.4)];
    /** up at the start, down at the end */
    const swell = Math.sin(Math.PI * clamp(t / e.secs, 0, 1));
    switch (e.id) {
      case "wave":
        free("armR"); set("armR", 0.25, 0, 2.25); set("foreR", 0.1, 0, 0.35 + 0.5 * Math.sin(t * 10)); hd[2] -= 0.12; break;
      case "cheer": { // both fists up, hopping
        const hop = Math.abs(Math.sin(t * 6.5));
        free("armR", "armL"); set("armR", 2.75 + 0.2 * hop, 0, 0.35); set("armL", 2.75 + 0.2 * hop, 0, -0.35); set("foreR", 0.5 - 0.4 * hop); set("foreL", 0.5 - 0.4 * hop);
        hd[0] += 0.2;
        if (still && p.feet) { p.root[1] += 0.12 * hop - 0.03; for (const f of p.feet) f.at[1] += 0.11 * hop; }
        break;
      }
      case "clap": { const g = 0.015 + 0.13 * Math.abs(Math.sin(t * 9)); p.ik.armR = at(g, 0.36, 0.42); p.ik.armL = at(-g, 0.36, 0.42); hd[0] += 0.05; break; }
      case "laugh": // hands on a shaking belly, the head thrown back
        p.ik.armR = at(0.12, 0.14, 0.3); p.ik.armL = at(-0.12, 0.14, 0.3);
        ch[0] += 0.12 + 0.05 * Math.sin(t * 19); hd[0] += 0.28 + 0.06 * Math.sin(t * 19 + 1); break;
      case "point": free("armR"); set("armR", 1.5 + look, 0, -0.05); set("foreR", 0.05); ch[1] += 0.18; hd[1] -= 0.18; break;
      case "love": // a kiss from the lips, thrown forward with an open arm
        if (t < 0.9) { p.ik.armR = at(0.03, 0.6, 0.38); hd[0] -= 0.05; } else { free("armR"); set("armR", 1.35, 0, 0.35); set("foreR", 0.3); hd[0] += 0.08; }
        p.ik.armL = at(-0.05, 0.3, 0.28); break;
      case "yes": p.ik.armR = at(0.2, 0.42, 0.42); hd[0] += 0.22 * Math.sin(t * 9); break;
      case "no": p.ik.armR = at(0.22 + 0.07 * Math.sin(t * 9), 0.34, 0.4); hd[1] += 0.45 * Math.sin(t * 8); break;
      case "shrug": p.ik.armR = at(0.44, 0.2 + 0.1 * swell, 0.24); p.ik.armL = at(-0.44, 0.2 + 0.1 * swell, 0.24); hd[2] += 0.22 * swell; ch[0] += 0.05; break;
      case "think": // chin in hand, the other arm across under the elbow
        p.ik.armR = at(0.05, 0.5, 0.36); p.ik.armL = at(0.08, 0.24, 0.33); hd[1] += 0.2; hd[2] += 0.1 + 0.05 * Math.sin(t * 2); break;
      case "bow": // from the waist, a hand on the belly and one swept out behind
        ch[0] -= 0.85 * swell; hd[0] -= 0.2 * swell; p.root[2] += 0.1 * swell;
        set("armL", -0.7 * swell, 0, -0.5 * swell - 0.12); p.ik.armR = undefined; set("armR", 0.6 * swell, 0, 0.12 - 0.3 * swell); set("foreR", 1.6 * swell); break;
      case "salute": p.ik.armR = at(0.17, 0.7, 0.3); hd[0] += 0.05; ch[0] += 0.06; break;
      case "sad": // the face in both hands
        p.ik.armR = at(0.07, 0.5, 0.52); p.ik.armL = at(-0.07, 0.5, 0.52); ch[0] -= 0.22 + 0.03 * Math.sin(t * 12); hd[0] -= 0.3; break;
      case "sleepy": { // a stretch, and a hand over the yawn
        free("armL"); set("armL", 2.7 * swell, 0, -0.55 * swell - 0.1); set("foreL", 0.9 - 0.5 * swell);
        p.ik.armR = at(0.04, 0.62, 0.35); hd[0] += 0.25 * swell; ch[0] += 0.1 * swell; break;
      }
      case "dance": { // side to side, arms swinging overhead, a twist in the hips
        const b = w * 5.6, k = Math.sin(b), up = Math.abs(Math.cos(b));
        p.ik = {}; p.feet = undefined; p.ride = 0; p.root = [k * 0.07, 0.91 + up * 0.05, 0];
        set("thighR", 0.2 + Math.max(0, k) * 0.65, 0, 0.12); set("shinR", -0.2 - Math.max(0, k) * 1.0);
        set("thighL", 0.2 + Math.max(0, -k) * 0.65, 0, -0.12); set("shinL", -0.2 - Math.max(0, -k) * 1.0);
        set("chest", -0.03, k * 0.3, -k * 0.1); set("hips", 0, -k * 0.3, k * 0.06); hd[2] = k * 0.12;
        set("armR", 2.0 + 0.6 * k, 0, 0.55); set("foreR", 0.8); set("armL", 2.0 - 0.6 * k, 0, -0.55); set("foreL", 0.8);
        break;
      }
      case "sit": { // down on the ground, knees up, hands on them
        const br = Math.sin(w * 1.3);
        p.ik = {}; p.feet = undefined; p.ride = 0; p.root = [0, 0.13, 0.12];
        set("hips", 0); set("chest", -0.12 + 0.015 * br); hd[0] = look * 0.6 + 0.1;
        set("thighR", 2.05, 0, 0.16); set("thighL", 2.05, 0, -0.16); set("shinR", -1.75); set("shinL", -1.75);
        p.ik.legR = [0.15, FOOT_Y, -0.5]; p.ik.legL = [-0.15, FOOT_Y, -0.5];
        p.ik.armR = [0.17, 0.52, -0.36]; p.ik.armL = [-0.17, 0.52, -0.36];
        break;
      }
    }
  }

  /** the arms (and a twist of the body) for the tool in hand, over whatever the legs do */
  private toolArms(p: Pose, tl: NonNullable<AvatarState["tool"]>, s: AvatarState) {
    const r = p.r, t = tl.t, set = (n: Part, x: number, y = 0, z = 0) => { r[IX[n]] = [x, y, z]; };
    const shown = tl.carry || t > 0;
    if (!shown) return;
    this.armed = tl.kind !== "can"; // (the tool is held still while the other arm swings; a can hangs)
    if (s.kit && this.carryArms(p, tl, s)) return;
    const ch = r[IX.chest]!, up = s.act === "saddle", at = tl.kind === "bow" && (tl.draw > 0 || t > 0);
    // in the saddle you turn from the hips to where you aim or strike, right round behind you if need be
    if (up && (at || (t > 0 && tl.kind !== "bow"))) { const to = clamp(s.lookYaw ?? 0, -2.4, 2.4); r[IX.hips]![1] += to * 0.22; ch[1] += to * 0.78; r[IX.head]![1] = 0; }
    // a shield is held up in front of you
    if (this.shieldOn(s) && !up) { set("armL", curve(t, 0.55, 0.8, 0.5), -0.75, -0.2); set("foreL", 1.25); }
    switch (tl.kind) {
      case "waraxe": case "throw": case "great":
        set("armR", curve(t, 0.45, 2.7, 0.8), 0, curve(t, 0.15, 0.45, -0.15)); set("foreR", curve(t, 1.05, 1.4, 0.3));
        ch[1] += curve(t, 0, 0.35, -0.4); ch[0] += curve(t, 0, 0.12, up ? -0.15 : -0.3); break;
      case "spear": { // carried upright; drawn back to the hip and driven straight ahead with a step's lean
        const arm = curve(t, 0.2, -0.75, 1.0), fore = curve(t, 1.15, 1.75, 0.25), lean = curve(t, 0, 0.06, up ? -0.12 : -0.25);
        set("armR", arm, 0, curve(t, 0.2, 0.25, 0.02)); set("foreR", fore); ch[0] += lean; ch[1] += curve(t, 0, -0.35, 0.45);
        this.spadeTilt = arm + fore + ch[0] + (up ? p.rootR[0] : 0) - curve(t, 1.42, 0.04, 0.0);
        if (t > 0 && !up && !this.shieldOn(s)) this.left = 0.5;
        break;
      }
      case "axe": case "break": case "pick": case "hoe":
        set("armR", curve(t, 0.35, 2.75, 0.75), 0, curve(t, 0.12, 0.3, 0.05)); set("foreR", curve(t, 1.15, 1.3, 0.35));
        set("armL", curve(t, 0.2, 2.4, 0.7), 0, -0.25); set("foreL", curve(t, 0.4, 1.4, 0.5));
        ch[0] += curve(t, 0, 0.18, -0.35); break;
      case "spade": if (hasMoves()) { // upright at the side; driven down into the ground ahead with both hands, and a lift
        const arm = curve(t, 0.15, 0.75, 0.55), fore = curve(t, 0.75, 1.15, 0.25), bend = curve(t, 0, 0.02, -0.5);
        set("armR", arm, 0, 0.12); set("foreR", fore); ch[0] += bend; p.root[1] -= curve(t, 0, 0, 0.1);
        this.spadeTilt = arm + fore + bend - Math.PI / 2 - curve(t, 0.05, 0.4, 0.25); if (t > 0) this.left = 0.52;
        break;
      } else break;
      case "sword": case "seax": case "sickle":
        set("armR", curve(t, 0.75, 1.45, 1.35), 0, curve(t, 0.15, 1.1, -0.45)); set("foreR", curve(t, 1.0, 1.35, 0.15));
        ch[1] += curve(t, 0, 0.6, -0.75); break;
      case "scythe":
        set("armR", 1.0, 0, 0.18); set("foreR", 0.45); set("armL", 0.85, 0, -0.05); set("foreL", 0.9);
        ch[0] -= 0.25; ch[1] += curve(t, 0.35, 0.9, -0.85); break;
      case "can": // carried at the side, raised and tipped forward to pour
        set("armR", curve(t, 0.25, 0.5, 1.05), 0, 0.14); set("foreR", curve(t, 0.35, 0.5, 0.25)); break;
      case "rod": // held up ahead; back over the shoulder and a flick forward
        set("armR", curve(t, 0.75, 2.3, 0.95), 0, 0.1); set("foreR", curve(t, 1.0, 1.4, 0.4)); break;
      case "place": case "trowel": case "pots":
        set("armR", curve(t, 0.4, 0.3, 1.15), 0, 0.12); set("foreR", curve(t, 1.0, 1.2, 0.35)); break;
      case "bow": {
        this.bowDraw = tl.draw;
        if (this.bowWay && at) { // an archer's stand: side on, the left arm out along the shot, the string to the cheek
          const a = this.bowWay, yaw = Math.atan2(-a[0], -a[2]), rise = Math.asin(clamp(a[1], -1, 1)), side = clamp(yaw - 1.0, -2.3, 2.3), turn = up ? side * 0.22 : -0.35, hd = r[IX.head]!;
          r[IX.hips]![1] += turn; ch[1] = side - turn; ch[0] = rise * 0.25; ch[2] = 0;
          hd[0] = rise * 0.6; hd[1] = clamp(yaw - side, -1.25, 1.25) * 0.92; hd[2] = 0.1;
          const c = Math.cos(side), sn = Math.sin(side), S = this.P[IX.armR]!, L = this.P[IX.armL]!, mid: V3 = [(S[0] + L[0]) / 2, (S[1] + L[1]) / 2, (S[2] + L[2]) / 2];
          p.ik.armL = add(add(mid, [0.05 * c, 0.15, -0.05 * sn]), scl(a, 0.67));
          this.bowOn = true; break;
        }
        if (up && !at) { p.ik.armR = [0.05, (s.seatY ?? 1.36) + 0.3, -0.36 - this.girth]; delete p.ik.armL; set("armL", 0.45, 0, -0.35); set("foreL", 0.7); break; } // (riding along: low at your side, the reins in the other hand)
        delete p.ik.armL; set("armL", 1.5 + (up ? clamp(s.look ?? 0, -0.6, 0.6) - (ch[0] + p.rootR[0]) : 0), 0, -0.08); set("foreL", 0.0); ch[1] += 0.25;
        this.bowOn = true;
        break;
      }
    }
  }
  /**
   * How a weapon is held between blows (with `AvatarState.kit`): at ease it is carried low, or over the shoulder; ready, it is up between you
   * and them; on guard it is in the way of what comes. False: the tool's own pose has it (a bow being drawn, a spade).
   */
  private carryArms(p: Pose, tl: NonNullable<AvatarState["tool"]>, s: AvatarState): boolean {
    if (!hasMoves()) return false;
    const r = p.r, set = (n: Part, x: number, y = 0, z = 0) => { r[IX[n]] = [x, y, z]; }, up = s.act === "saddle", t = tl.t, K = s.kit!, sh = this.shieldOn(s);
    const go = clamp((s.speed ?? 0) / 1.4, 0, 1) * (up ? 0 : 1), fast = clamp(((s.speed ?? 0) - 2) / 3, 0, 1), way = (a: V3, b: V3, k: number): V3 => norm(add(scl(a, 1 - k), scl(b, k)));
    if (tl.kind === "bow") {
      if (tl.draw > 0 || t > 0 || up) return false;
      this.bowDraw = 0; this.bowRest = true; this.armSway = 0.45; // low at the left side, the string up
      set("armL", 0.12 + 0.2 * fast, 0, -0.17); set("foreL", 0.3 + 0.35 * fast); this.point = way([-0.06, 0.62, -0.78], [-0.08, 0.35, -0.94], fast);
      return true;
    }
    if (tl.kind === "lantern") { // held out before you at the height of the chest, hanging straight down
      this.armSway = 0.12; set("armR", 0.62, 0, 0.3); set("foreR", 1.0); this.point = [0, 1, 0]; return true;
    }
    if (!ARMED.has(tl.kind)) { // a tool at rest: down at the side, its head forward
      if (t > 0 || !spotOf(tl.kind) || tl.kind === "rod" || tl.kind === "scythe" || up) return false;
      const long = spotOf(tl.kind) === "backL"; this.armSway = 0.35;
      set("armR", 0.1, 0, 0.14); set("foreR", long ? 0.75 : 0.4); this.point = long ? way([0.02, 0.98, -0.2], [0.04, 0.35, -0.93], go) : [0.06, -0.3, -0.95];
      return true;
    }
    const spear = speared(tl), great = tl.kind === "great", two = great || tl.model === "longsword", chops = tl.kind === "waraxe" || tl.kind === "throw", grab = great ? LEFT_AT : -0.13, swing = t > 0 && !spear;
    if (swing && up) return false; // (from the saddle: struck as before)
    if (sh && !up) { // the shield on the arm: hanging at the side, before you, or right up
      if (K.guard) { set("armL", 1.35, -0.95, -0.1); set("foreL", 1.15); } else if (K.ready || t > 0) { set("armL", 0.85, -0.7, -0.15); set("foreL", 1.25); } else { set("armL", 0.25, -0.35, -0.28); set("foreL", 0.75); }
    } else if ((K.ready || K.guard) && !up) { set("armL", 0.4, 0, -0.4); set("foreL", 1.15); }
    if (spear) {
      if (t > 0 && tl.kind === "throw" && tl.heavy && !up) { // a javelin: held up over the shoulder, drawn back and let fly, the other arm pointing the way
        set("armR", curve(t, 1.5, 0.9, 2.1), 0, 0.25); set("foreR", curve(t, 1.6, 2.0, 0.3)); if (!sh) { set("armL", curve(t, 0.6, 1.45, 0.1), 0, -0.2); set("foreL", 0.25); }
        r[IX.chest]![0] += curve(t, 0, 0.1, -0.25); r[IX.chest]![1] += curve(t, 0, -0.55, 0.45); p.root[2] -= curve(t, 0, -0.08, 0.2);
        p.ik.armR = [curve(t, 0.28, 0.34, 0.12), curve(t, 1.5, 1.62, 1.5), curve(t, 0.05, 0.3, -0.55)]; this.point = [-0.04, curve(t, 0.1, 0.14, -0.12), -1]; this.quick = 34;
      } else if (t > 0) { // drawn back to the hip and driven straight ahead with the weight behind it
        const lean = curve(t, 0, 0.08, up ? -0.12 : -0.22);
        set("armR", curve(t, -0.3, -0.95, 1.2), 0, curve(t, 0.2, 0.28, 0.02)); set("foreR", curve(t, 1.35, 1.95, 0.2)); r[IX.chest]![0] += lean; r[IX.chest]![1] += curve(t, 0, -0.4, 0.5);
        if (!up) { p.root[2] -= curve(t, 0, -0.07, 0.2); p.root[1] -= curve(t, 0, 0.03, 0.08); }
        if (!up) p.ik.armR = [curve(t, 0.24, 0.27, 0.06), curve(t, 1.0, 1.04, 1.18), curve(t, 0.02, 0.24, -0.66)]; // (the hand goes straight at them, however the shoulders are turned)
        this.point = [-0.05, up ? -0.18 : 0.03, -1]; this.quick = 34; if (!up && !sh) this.left = curve(t, 0.55, 0.62, 0.42);
        if (up) { const to = clamp(s.lookYaw ?? 0, -2.4, 2.4); this.point = [-Math.sin(to), -0.2, -Math.cos(to)]; r[IX.hips]![1] += to * 0.22; r[IX.chest]![1] += to * 0.78; r[IX.head]![1] = 0; }
      } else if (K.guard && !sh && !up) { p.ik.armR = [0.3, 1.2, -0.42 - this.girth]; this.point = [-0.94, 0.33, -0.08]; this.left = 0.52; }
      else if ((K.ready || K.guard) && !up) { p.ik.armR = [0.24, 1.0, 0.02]; this.point = [-0.1, 0.1, -1]; if (!sh) this.left = 0.55; }
      else { // upright at the side; on the run level, at the trail
        this.armSway = 0.25 * go; set("armR", lerp(0.25, 0.0, fast), 0, 0.16); set("foreR", lerp(1.15, 0.45, fast)); this.point = way([0.0, 1, -0.06], [0.05, 0.16, -0.98], fast);
      }
      return true;
    }
    if (K.guard && !sh && !up && !swing) { // a blade is held up by its move (`playMove`); an axe's haft is put across, in both hands
      if (chops || great) { p.ik.armR = [0.24, 1.26, -0.42 - this.girth]; this.point = [-0.9, 0.42, -0.1]; this.left = great ? 0.46 : 0.36; }
      else { set("armR", 0.7, 0, 0.1); set("foreR", 1.2); this.point = [-0.3, 0.75, -0.6]; if (two) this.left = -0.13; }
    } else if ((K.ready || K.guard || swing) && !up) {
      set("armR", 0.42, 0, two ? 0.02 : 0.16); set("foreR", two ? 1.05 : 1.2); this.point = chops ? [-0.12, 0.8, -0.58] : great ? [-0.42, 0.72, -0.55] : [-0.14, 0.62, -0.77]; if (two) this.left = grab;
    } else if (two) { // over the shoulder
      this.armSway = 0.12 * go; set("armR", 0.5, 0, 0.12); set("foreR", 2.0); this.point = [0.14, 0.6, 0.79];
    } else { // low at the side, the point ahead
      this.armSway = 0.4 * go; set("armR", 0.02, 0, 0.17); set("foreR", 0.36 + 0.3 * fast); this.point = way([0.08, -0.42, -0.9], [0.14, -0.2, -0.97], fast); if (up) { set("armR", 0.25, 0, 0.3); set("foreR", 1.0); this.point = [0.2, 0.75, -0.63]; }
    }
    return true;
  }
  /** the shield is on the arm: with a sword, a spear, an axe or a mace in the other hand (and slung on the back otherwise) */
  private shieldOn(s: AvatarState) { const k = s.tool?.kind; return !!s.outfit?.shield && !!k && k !== "bow" && k !== "great" && ARMED.has(k) && s.tool!.model !== "longsword" && !BUSY.has(s.act); }
  /** how the feet were last turned (they ease back to straight when they leave the ground) */
  private lastFeet: [Step, Step] | undefined;
  private bowDraw = 0; private bowOn = false;
  /** the way a drawn bow is aimed, in the character's own space, eased; and where the arrow lies on it, in the world (null: no bow is drawn) */
  /** where the flame of the lantern on you is, in the world (null: you have none out) */
  lampAt: V3 | null = null; private flame: V3 | null = null;
  private bowWay: V3 | null = null; bowAt: V3 | null = null;
  /** the bow's frame in the left hand: tool space (mirrored, like the model) to character space */
  private bowFrame() {
    if (this.bowWay && this.bowOn) { // (aimed: along the shot, whatever the forearm does)
      const Z = this.bowWay, side = cross(Z, [0, 1, 0]), l = Math.hypot(...side), X = norm(cross(l < 0.05 ? [0, 0, 1] : add([0, 1, 0], scl(side, 0.42 / l)), Z)) /* (canted a little to the right: out from behind the head) */, Y = cross(Z, X), F = basis(X, Y), G = this.at("foreL", GRIP);
      return { F, G, W: (q: readonly number[]) => add(G, mv(F, [-q[0]!, q[1]!, q[2]!])) };
    }
    const R = this.R[IX.foreL]!, c = Math.cos(0.05), sn = Math.sin(0.05);
    let F = mm(basis(mv(R, TX), mv(R, TY)), [1, 0, 0, 0, c, sn, 0, -sn, c]); const G = this.at("foreL", GRIP);
    if (this.bowRest) F = this.pointed(F);
    return { F, G, W: (q: readonly number[]) => add(G, mv(F, [-q[0]!, q[1]!, q[2]!])) };
  }
  private rodLocal: V3 | null = null;
  private mapUp = 0;
  private oarAt: ({ from: V3; dir: V3 } | null)[] = [null, null];

  // ── forward kinematics, then the reaching limbs ──
  private solve() {
    const p = this.pose, R = this.R, P = this.P, busy = hasMoves(), turns: M3[] = [];
    for (let i = 0; i < PARTS.length; i++) {
      const b = PARTS[i]!, a = p.r[i]!;
      let own = rot(a[0], a[1], a[2]); if (busy && MOVED[i] !== undefined) { own = this.turned(i, own, turns[0]!); turns.push(own); }
      if (b.p < 0) { R[i] = mm(rot(p.rootR[0], p.rootR[1], p.rootR[2]), own); P[i] = [...p.root]; continue; }
      R[i] = mm(R[b.p]!, own); P[i] = add(P[b.p]!, mv(R[b.p]!, this.ats[i]!));
    }
    if (busy) {
      const A = this.act, F = this.from; this.grip = A ? mix(NOTURN, A.m.q[7]!, A.w) : NOTURN; if (F && this.over < 1) this.grip = mix(F.q[7]!, this.grip, ease(this.over));
      this.now = { q: [...turns.map(qm), this.grip], root: [...p.root], feet: p.feet };
    } else this.grip = NOTURN;
    const limb = (l: Limb, up: Part, low: Part, a: number, b: number, pole: V3, sign: number) => {
      let T = l === "armR" && this.bowOn && p.ik.armR ? p.ik.armR : this.last[l]; const w = this.hold[l]; if (!T || w <= 0) return;
      const iu = IX[up], il = IX[low], S = P[iu]!;
      if (w < 0.995) T = add(scl(add(P[il]!, mv(R[il]!, [0, -b, 0])), 1 - w), scl(T, w)); // (starting or ceasing to reach: on the way there)
      const d = sub(T, S);
      const L = clamp(Math.hypot(...d), Math.abs(a - b) + 1e-3, a + b - 1e-4), u = norm(d);
      const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      let v = sub(pole, scl(u, dot(pole, u)));
      if (Math.hypot(...v) < 1e-4) v = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
      v = norm(v);
      const E = add(S, add(scl(u, a * cosA), scl(v, a * sinA))), Tt = add(S, scl(u, L));
      const X = scl(norm(cross(v, u)), sign);
      const d1 = norm(sub(E, S)), d2 = norm(sub(Tt, E));
      const ortho = (X: V3, Y: V3) => norm(sub(X, scl(Y, dot(X, Y))));
      R[iu] = basis(ortho(X, scl(d1, -1)), scl(d1, -1)); R[il] = basis(ortho(X, scl(d2, -1)), scl(d2, -1));
      P[il] = E;
    };
    const ch = R[IX.chest]!, hp = R[IX.hips]!;
    // elbows out behind and below; knees forward, over the toes
    const shot = this.bowOn ? this.bowWay : null; // (drawing a bow: the elbow behind the arrow)
    limb("armR", "armR", "foreR", ARM, FORE, shot ? add(scl(shot, -1), add([0, -0.42, 0], mv(ch, [0.8, 0, 0.45]))) : mv(ch, [0.5, -0.4, 1]), 1);
    limb("armL", "armL", "foreL", ARM, FORE, mv(ch, [-0.5, -0.4, 1]), 1);
    const f = p.feet, down = f ? TO_ANKLE : SHIN, knee = (i: 0 | 1, x: number): V3 => { const h = mv(hp, this.astride ? [x * 5, 0.25, -1] : [x, 0.2, -1]); return f ? add(h, scl(f[i].m.slice(6), -0.6)) : h; };
    limb("legR", "thighR", "shinR", THIGH, down, knee(0, 0.15), -1);
    limb("legL", "thighL", "shinL", THIGH, down, knee(1, -0.15), -1);
  }

  /** a point of a part's own space in the character's space */
  private at(part: Part, local: readonly number[]) { const i = IX[part]; return add(this.P[i]!, mv(this.R[i]!, local)); }

  // ── the mesh: every part posed, then whatever is in the hands, placed in the world ──
  private build(s: AvatarState, place: Affine) {
    // written straight into one typed buffer (grown when needed), so a frame makes no garbage
    let buf = this.buf, n = 0;
    // (a sleeper's head stays on the pillow: the difference in height goes to the feet)
    const h = this.tall, M = h === 1 ? place.m : place.m.map((v) => v * h), T0 = add(place.t, mv(place.m, [0, s.act === "sleep" ? (1 - h) * 1.5 : this.base * h, 0]));
    const emit = (m: Float32Array | number[], R: M3, P: readonly number[], stride: number, mirror = false, N: Float32Array | null = null) => {
      const need = n + (m.length / stride) * 7;
      if (need > buf.length) { const b = new Float32Array(Math.ceil(need * 1.25)); b.set(buf.subarray(0, n)); buf = this.buf = b; }
      // character space → world in one matrix: W = M · R, origin T0 + M · P
      const a0 = M[0]! * R[0]! + M[3]! * R[1]! + M[6]! * R[2]!, a1 = M[1]! * R[0]! + M[4]! * R[1]! + M[7]! * R[2]!, a2 = M[2]! * R[0]! + M[5]! * R[1]! + M[8]! * R[2]!;
      const b0 = M[0]! * R[3]! + M[3]! * R[4]! + M[6]! * R[5]!, b1 = M[1]! * R[3]! + M[4]! * R[4]! + M[7]! * R[5]!, b2 = M[2]! * R[3]! + M[5]! * R[4]! + M[8]! * R[5]!;
      const c0 = M[0]! * R[6]! + M[3]! * R[7]! + M[6]! * R[8]!, c1 = M[1]! * R[6]! + M[4]! * R[7]! + M[7]! * R[8]!, c2 = M[2]! * R[6]! + M[5]! * R[7]! + M[8]! * R[8]!;
      const o0 = T0[0] + M[0]! * P[0]! + M[3]! * P[1]! + M[6]! * P[2]!, o1 = T0[1] + M[1]! * P[0]! + M[4]! * P[1]! + M[7]! * P[2]!, o2 = T0[2] + M[2]! * P[0]! + M[5]! * P[1]! + M[8]! * P[2]!;
      const sx = mirror ? -1 : 1;
      for (let i = 0; i < m.length; i += stride, n += 7) {
        const x = m[i]! * sx, y = m[i + 1]!, z = m[i + 2]!;
        buf[n] = o0 + a0 * x + b0 * y + c0 * z; buf[n + 1] = o1 + a1 * x + b1 * y + c1 * z; buf[n + 2] = o2 + a2 * x + b2 * y + c2 * z;
        buf[n + 3] = m[i + 3]!; buf[n + 4] = m[i + 4]!; buf[n + 5] = m[i + 5]!; buf[n + 6] = 41;
      }
      if (N) writeSoft(N, [a0, a1, a2, b0, b1, b2, c0, c1, c2], buf, n - (m.length / stride) * 7);
    };
    const models = this.dressFor(s.outfit), hp = this.R[IX.hips]!;
    /** how far a thigh is raised in front of the hips */
    const raised = (part: Part) => { const R = this.R[IX[part]]!, d: V3 = [-R[3]!, -R[4]!, -R[5]!]; return Math.atan2(-dot(d, [hp[6]!, hp[7]!, hp[8]!]), -dot(d, [hp[3]!, hp[4]!, hp[5]!])); };
    const em = shownEmote(s), lap = SEATED.has(s.act) || em?.id === "sit" ? (raised("thighR") + raised("thighL")) / 2 : 0;
    for (let i = 0; i < PARTS.length; i++) {
      const m = i === IX.hips ? seated(models[i]!, lap) : models[i]!, foot = i === IX.shinR ? 0 : i === IX.shinL ? 1 : -1, w = foot < 0 ? 0 : this.hold[foot ? "legL" : "legR"];
      const st = foot < 0 ? undefined : (this.pose.feet ?? this.lastFeet)?.[foot as 0 | 1], from = n;
      emit(m, this.R[i]!, this.P[i]!, 7, false, softNormals(m));
      if (this.plates[i]) emit(this.plates[i]!, this.R[i]!, this.P[i]!, 7, false, softNormals(this.plates[i]!));
      if (st && w > 0.02) bendFoot(m, softNormals(m), this.R[i]!, st, w, buf, from, M, add(T0, mv(M, this.P[i]!)));
    }
    if (this.pose.feet) this.lastFeet = this.pose.feet;
    /** the tool frame in a hand (character space), turned by a tilt about the tool's own x */
    const handFrame = (fore: Part, tilt = 0): [M3, V3] => {
      const R = this.R[IX[fore]]!, F = basis(mv(R, TX), mv(R, TY)), c = Math.cos(tilt), sn = Math.sin(tilt);
      return [mm(F, [1, 0, 0, 0, c, sn, 0, -sn, c]), this.at(fore, GRIP)];
    };
    this.flame = null;
    const tl = s.tool, sh = s.outfit?.shield, layers = s.kit && s.act !== "sleep" ? this.hang(s, emit) : 0;
    if (sh && s.act !== "sleep") {
      const m = shieldMesh(sh);
      if (this.shieldOn(s) && !em) { const R = this.R[IX.foreL]!; emit(m, basis(scl(mv(R, [0, 1, 0]), -1), scl(mv(R, [0, 0, 1]), -1)), this.at("foreL", [-0.085, -0.17, 0]), 7); }
      else { const R = this.R[IX.chest]!, B = this.body; emit(m, basis(scl(mv(R, [1, 0, 0]), -1), mv(R, [0, 1, 0])), this.at("chest", [0, 0.2, B.depth + B.bulge + B.back + 0.09 + layers * 0.034 + (s.kit?.pack === undefined ? 0 : packDepth(s.kit.pack))]), 7); }
    }
    let drawn: [M3, V3, Float32Array] | null = null; const mine = s.kit && hasMoves() && tl ? tl.model ?? tl.kind : null; // (held by our own hand: the model without one)
    this.bowAt = null;
    if (tl && !em && !BUSY.has(s.act) && (tl.carry || tl.t > 0)) {
      if (tl.kind === "bow") {
        const { F, G, W } = this.bowFrame(), tips = bowTips(tl.model); if (this.bowWay && this.bowOn) this.bowAt = add(T0, mv(M, G));
        emit(heldModel("bow", tl.rgb, tl.model), F, G, 7, true);
        const nock = W([0, 0, -0.03 - this.bowDraw * 0.42]), str = new Tris();
        for (const e of [W(tips[0]), W(tips[1])]) seg(str, e, nock, 0.004, C.string);
        emit(str.a, I3(), [0, 0, 0], 6);
        if (tl.nocked && !this.bowRest) { // the arrow on the string, its tip forward past the bow
          const f = norm(sub(W([0, 0, 0.7]), nock)), X = norm(cross([0, 1, 0], f));
          emit(arrowModel(), basis(X, cross(f, X)), add(nock, scl(f, 0.72)), 7);
        }
      } else {
        const [F, G] = this.toolFrame(tl.kind === "scythe" ? -1.3 : this.spadeTilt), left = !!this.foreWas && this.leftW >= 0.5;
        if (mine && (ARMED.has(tl.kind) || spotOf(tl.kind))) { const m = slungMesh(mine); let D: [M3, V3] = [isFlat(mine) ? [...F.slice(6, 9), ...F.slice(3, 6), ...scl(F.slice(0, 3), -1)] : F, add(G, /* (a sword's edges are at its sides, an axe's ahead: the edge leads the cut) */ scl(F.slice(3, 6), -gripOf(mine)))]; if (left) D = this.inLeft(...D); if (mine === "lantern") this.flame = add(D[1], mv(D[0], [0, LANTERN_LIGHT, 0])); drawn = [...D, m]; emit(m, D[0], D[1], 7, !left); }
        else { const [f, g] = left ? this.inLeft(F, G) : [F, G]; emit(heldModel(tl.kind, tl.rgb, tl.model), f, g, 7, !left); }
      }
    }
    this.lampAt = this.flame && add(T0, mv(M, this.flame));
    if (s.kit) this.streak(ARMED.has(tl?.kind ?? "hands") ? tl : undefined, drawn?.[0] ?? null, drawn?.[1] ?? [0, 0, 0], drawn?.[2] ?? null, (q) => add(T0, mv(M, q)));
    if (s.act === "row") for (const o of this.oarAt) if (o) {
      const X = o.dir, Y = norm(cross([0, 0, 1], X)); emit(PROPS!.oar, basis(X, Y), o.from, 6);
    }
    if (s.act === "cook" && s.cook?.at === "pot") { const [F, G] = handFrame("foreR", -1.5); emit(PROPS!.spoon, F, G, 7); }
    if (s.act === "map" && !s.map?.lean) { // the chart between the hands: a sheet of paper, tipped up toward the face
      const L = this.at("foreL", GRIP), Rr = this.at("foreR", GRIP), mid = scl(add(L, Rr), 0.5), x = sub(Rr, L), w = Math.hypot(...x) / 2 + 0.06;
      const ax = norm(x), fw = norm(cross([0, 1, 0], ax)), up = norm(add(scl(fw, 0.75), [0, 0.65, 0])); // (away from the chest and tipped up)
      const fold = 0.42 * this.mapUp, P = (u: number, v: number): V3 => add(add(mid, scl(ax, u * w)), add(scl(up, v * 0.36 * (0.3 + 0.7 * this.mapUp)), [0, -0.02, 0]));
      const t = new Tris(), paper: RGB = [0.92, 0.86, 0.7], ink: RGB = [0.45, 0.33, 0.2], sea: RGB = [0.62, 0.74, 0.76];
      t.quad(P(-1, -0.15), P(1, -0.15), P(1, 0.85), P(-1, 0.85), paper);
      void fold;
      // a coast or two in ink, and a wash of sea
      t.quad(P(-0.8, 0.05), P(0.8, 0.05), P(0.8, 0.7), P(-0.8, 0.7), sea);
      t.quad(P(-0.5, 0.2), P(-0.1, 0.25), P(-0.15, 0.5), P(-0.55, 0.45), ink);
      t.quad(P(0.25, 0.35), P(0.6, 0.3), P(0.55, 0.6), P(0.3, 0.55), ink);
      // lift the drawn faces a hair off the paper toward the eye so they don't fight it
      const n = norm(cross(ax, up)), out = t.a;
      for (let i = 36; i < out.length; i += 6) { out[i] = out[i]! + n[0] * 0.004; out[i + 1] = out[i + 1]! + n[1] * 0.004; out[i + 2] = out[i + 2]! + n[2] * 0.004; }
      emit(out, I3(), [0, 0, 0], 6);
    }
    // the fishing rod's stand-in eye: the rod's grip (0.25 right, 0.36 down, 0.42 ahead of it) lands in the right hand
    if (s.act === "fish" && this.rodLocal) {
      const e = this.rodLocal;
      // (the rod is drawn at its own size from that eye: moved so its grip is still in a bigger or smaller person's hand)
      this.rodEye = add(add(T0, mv(M, e)), mv(place.m, scl([0.25, -0.36, -0.42], h - 1)));
      this.rodDir = norm(mv(M, [0, 0, -1]));
    }
    this.mesh = buf.subarray(0, n);
  }

  /** what hangs on the belt and the back; returns how many things lie on the back (a shield goes over them) */
  private hang(s: AvatarState, emit: (m: Float32Array, R: M3, P: readonly number[], stride: number) => void) {
    const K = s.kit!, B = this.body, body = s.outfit?.body, thick = (body ? 0.028 : 0) + (s.outfit?.cloak ? 0.022 : 0), deep = K.pack === undefined ? 0 : packDepth(K.pack); let layer = 0;
    const put = (m: Float32Array, a: Slung) => { const R = this.R[IX[a.part]]!, Z = norm(sub(a.edge, scl(a.up, dot(a.edge, a.up)))); emit(m, mm(R, [...cross(a.up, Z), ...a.up, ...Z]), this.at(a.part, a.at), 7); };
    if (K.pack !== undefined) emit(packMesh(K.pack, B, thick), this.R[IX.chest]!, this.P[IX.chest]!, 7);
    const id = this.inHand, own = this.held(s), list = own && !K.worn.includes(own) ? [...K.worn, own] : K.worn;
    for (const w of list) {
      const spot = spotOf(w); if (!spot || (LOW.has(s.act) && spot === "backL")) continue;
      const out = w === id, right = placeOf(w, B, layer, thick)!, at = w === K.left && crossed(w, this.rightOne) ? across(right) : right, sheath = scabbard(w); if (at.part === "chest") { at.at = [at.at[0], at.at[1], at.at[2] + deep]; if (!out) layer++; }
      if (sheath) put(sheath, at);
      if (!out) put(slungMesh(w), at);
      if (!out && w === "lantern") this.flame = this.at(at.part, [at.at[0], at.at[1] + LANTERN_LIGHT, at.at[2]]);
    }
    if (K.worn.some((w) => spotOf(w) === "bow")) put(quiver(K.arrows ?? 6), quiverAt(B, thick));
    return layer;
  }
  /** the tool chosen, in the hand or not, by its id */
  private held(s: AvatarState) { return this.chosen && s.act !== "sleep" ? this.chosen : null; }
  private chosen: string | null = null;

  /** the head's top in the world (for a camera to look over) */
  headTop(place: Affine) { return add(place.t, mv(place.m, scl(add(this.at("head", [0, COZY ? 0.24 : 0.2, 0]), [0, this.base, 0]), this.tall))); }
  /** how many triangles the character is (without what is in its hands) */
  static triangles(look?: Look) { return buildParts(look ?? playerLook()).reduce((n, m) => n + m.length / 21, 0); }
}

/** a thin square rod from a to b (the bow string) */
function seg(t: Tris, a: V3, b: V3, r: number, c: RGB) {
  const d = sub(b, a), L = Math.hypot(...d), x = norm(d), up: V3 = Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y = norm(cross(up, x)), z = cross(x, y);
  t.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], x, y, z, [L / 2, r, r], c);
}

/** how much each corner of a shin's mesh goes with the foot (0 above the ankle .. 1), and how much of that with the toes */
const FOOTED = new WeakMap<Float32Array, { at: Uint16Array; foot: Float32Array; toe: Float32Array }>();
function footed(m: Float32Array) {
  const had = FOOTED.get(m); if (had) return had;
  const at: number[] = [], foot: number[] = [], toe: number[] = [];
  for (let i = 0; i < m.length; i += 7) {
    const w = clamp((-0.355 - m[i + 1]!) / 0.075, 0, 1); if (w <= 0) continue;
    at.push(i / 7); foot.push(ease(w)); toe.push(ease(clamp((-0.085 - m[i + 2]!) / 0.045, 0, 1)) * w);
  }
  const f = { at: Uint16Array.from(at), foot: Float32Array.from(foot), toe: Float32Array.from(toe) }; FOOTED.set(m, f);
  return f;
}
/**
 * Turn the foot of a shin already written to `out` (from the float `from` on): its corners below the ankle go with the
 * foot as `st` has it (`share` of the way), those past the ball of the foot bend up with the toes. `R` is the shin's
 * turn, `W` and `O` the character's space in the world.
 */
function bendFoot(m: Float32Array, N: Float32Array, R: M3, st: Step, share: number, out: Float32Array, from: number, W: M3, O: V3) {
  const F = st.m, A = mm(W, R), dir = (a: number, b: number) => R[a * 3]! * F[b * 3]! + R[a * 3 + 1]! * F[b * 3 + 1]! + R[a * 3 + 2]! * F[b * 3 + 2]!;
  // the foot's turn against the shin, and the toes' against the foot, as what they add to staying straight
  const Q: M3 = [dir(0, 0) - 1, dir(1, 0), dir(2, 0), dir(0, 1), dir(1, 1) - 1, dir(2, 1), dir(0, 2), dir(1, 2), dir(2, 2) - 1].map((v) => v * share);
  const tc = Math.cos(st.toe * share) - 1, ts = Math.sin(st.toe * share), { at, foot, toe } = footed(m);
  for (let j = 0; j < at.length; j++) {
    const v = at[j]!, i = v * 7, w = foot[j]!, q = toe[j]!, o = from + i;
    let x = m[i]!, y = m[i + 1]!, z = m[i + 2]!, nx = N[v * 3]!, ny = N[v * 3 + 1]!, nz = N[v * 3 + 2]!;
    if (q > 0 && st.toe) {
      const ty = y - TOE[1], tz = z - TOE[2]; y += (ty * tc - tz * ts) * q; z += (ty * ts + tz * tc) * q;
      const my = ny, mz = nz; ny += (my * tc - mz * ts) * q; nz += (my * ts + mz * tc) * q;
    }
    const ay = y + TO_ANKLE, dx = (Q[0]! * x + Q[3]! * ay + Q[6]! * z) * w, dy = (Q[1]! * x + Q[4]! * ay + Q[7]! * z) * w, dz = (Q[2]! * x + Q[5]! * ay + Q[8]! * z) * w;
    const ex = (Q[0]! * nx + Q[3]! * ny + Q[6]! * nz) * w, ey = (Q[1]! * nx + Q[4]! * ny + Q[7]! * nz) * w, ez = (Q[2]! * nx + Q[5]! * ny + Q[8]! * nz) * w;
    x += dx; y += dy; z += dz; nx += ex; ny += ey; nz += ez;
    out[o] = O[0] + A[0]! * x + A[3]! * y + A[6]! * z; out[o + 1] = O[1] + A[1]! * x + A[4]! * y + A[7]! * z; out[o + 2] = O[2] + A[2]! * x + A[5]! * y + A[8]! * z;
    out[o + 6] = softAlpha(A[0]! * nx + A[3]! * ny + A[6]! * nz, A[1]! * nx + A[4]! * ny + A[7]! * nz, A[2]! * nx + A[5]! * ny + A[8]! * nz);
  }
}
