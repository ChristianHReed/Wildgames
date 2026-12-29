/**
 * Moves made by an animator, for the player (character.ts): walking, jogging and running, sword cuts, felling, digging,
 * reaping, planting, watering, taking a blow and falling. They are clips of Quaternius' Universal Animation Library 1 and
 * 2 (CC0), fitted to our skeleton by tools/bake-clips.py (clips.bin, clip-list.ts). A page that wants them hands over the
 * file (`useMoves`, medieval/app.ts); without it the player moves by character.ts' own poses, as in Fair Shores.
 *
 * Legs are not clip-driven on the move: feet.ts plants them on the ground, and the clip moves the body over them.
 */
import { CLIP_LIST } from "./clip-list";
import { isPole, LEFT_AT } from "./weapons";
import { IMPACT, SWING, type ToolKind } from "./tools";

export type MoveId = keyof typeof CLIP_LIST;
export type Quat = [number, number, number, number];
/** a moment of a move: the turns (hips, chest, head, arm and forearm R, L, the tool in the hand; feet R, L), the places (the hips' joint, ankles R, L) and the toes' bend */
export type Moment = { q: Quat[]; at: [number, number, number][]; toe: [number, number] };
const QS = 10, SIZE = QS * 4 + 9 + 2;
let DATA: Int16Array | null = null;
export const useMoves = (bytes: Uint8Array) => { DATA = new Int16Array(bytes.slice().buffer); };
export const hasMoves = () => DATA !== null;

/** a over to b by k, the short way */
export function mix(a: Quat, b: Quat, k: number): Quat {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -k : k, j = 1 - k;
  const x = a[0] * j + b[0] * s, y = a[1] * j + b[1] * s, z = a[2] * j + b[2] * s, w = a[3] * j + b[3] * s, l = Math.hypot(x, y, z, w) || 1;
  return [x / l, y / l, z / l, w / l];
}
/** a move at `t` (0..1) */
export function moment(id: MoveId, t: number): Moment {
  const c = CLIP_LIST[id], f = Math.max(0, Math.min(1, t)) * (c.n - 1), i = Math.min(c.n - 2, Math.floor(f)), k = f - i, D = DATA!, a = (c.at + i) * SIZE, b = a + SIZE;
  const v = (o: number, unit: number) => (D[a + o]! + (D[b + o]! - D[a + o]!) * k) / unit;
  const q: Quat[] = [];
  for (let j = 0; j < QS; j++) { const o = j * 4, x = v(o, 1), y = v(o + 1, 1), z = v(o + 2, 1), w = v(o + 3, 1), l = Math.hypot(x, y, z, w) || 1; q.push([x / l, y / l, z / l, w / l]); }
  const p = (o: number): [number, number, number] => [v(o, 1000), v(o + 1, 1000), v(o + 2, 1000)];
  return { q, at: [p(40), p(43), p(46)], toe: [v(49, 1000), v(50, 1000)] };
}

/** which moves a tool is used with (one after another when used again at once), and how long one takes (s); `left`: where on the handle the left hand holds on (m from the right, toward its top); `legs`: how much the legs do of it; `tip`: how much further forward the tool points than the clip has it (rad) */
const USES: Partial<Record<ToolKind, { moves: readonly MoveId[]; secs: number; left?: number; legs?: number; tip?: number }>> = {
  sword: { moves: ["slashA", "slashB", "slashC"], secs: 0.7 },
  waraxe: { moves: ["slashC", "slashA"], secs: 1.0 }, seax: { moves: ["slashA", "slashB"], secs: 0.5 }, throw: { moves: ["slashC"], secs: 0.8 },
  great: { moves: ["slashC", "slashA"], secs: 1.35, left: LEFT_AT },
  axe: { moves: ["chop"], secs: 0.85, tip: 0.8 }, break: { moves: ["chop"], secs: 0.7, tip: 0.8 }, pick: { moves: ["chop"], secs: 0.85, tip: 0.8 },
  hoe: { moves: ["dig"], secs: 0.9, left: -0.32, legs: 0.35, tip: 0.5 },
  sickle: { moves: ["reap"], secs: 1.0 }, trowel: { moves: ["plant"], secs: 1.35 }, can: { moves: ["water"], secs: 1.5 },
};
/** (a longsword is held in both hands; a javelin is thrust like a spear) */
const BOTH: Record<string, number> = { longsword: -0.13 };
export const useOf = (kind: ToolKind, model?: string) => { const u = DATA && !(model && isPole(model)) ? USES[kind] : undefined; return u && model && BOTH[model] ? { ...u, left: BOTH[model] } : u; };
/** how long a swing takes: as the move does, where it is seen */
export const swingSecs = (kind: ToolKind, seen: boolean) => (seen && useOf(kind)?.secs) || SWING[kind];
/** a swing's clock (0..1, the blow at IMPACT) to the move's */
export function moveClock(id: MoveId, t: number) { const h = CLIP_LIST[id].hit; return t < IMPACT ? (t / IMPACT) * h : h + ((t - IMPACT) / (1 - IMPACT)) * (1 - h); }
export const secsOf = (id: MoveId) => CLIP_LIST[id].secs;
