/**
 * Animals aboard: sheep, lambs, goats and hens carried from one island to another.
 *
 * Pick one up ashore, walk aboard and set it down where you like (or load it from beside the boat): on deck, in the
 * hold, in a pen you make out of crates. It stands and wanders about there, never far from where you put it, round
 * the cargo and never over the side. It eats: after a while aboard it is hungry and wants a handful of wheat (or
 * greens). In a storm the ones on deck take fright and run about, unless you stand by them or take them below. A
 * hungry or frightened animal gives nothing (game/flock.ts), but no harm comes to it. Set down on another island it
 * stays there, and grazes round the place you left it.
 *
 * An animal keeps one number wherever it goes (`beastId`): the island it was born on and its place in the flock there.
 */
import { coatOf, drawBeast, moveBeast, standing, type BeastPose, type Frame, type Kind } from "../island/chain/beasts";
import type { Boat } from "./boat";
import type { At, Size } from "./stowage";

export type Beast = {
  id: number; kind: Kind; at: At; size: Size;
  /** where it was put down (it wanders round there) */
  home: [number, number];
  /** 0 starving .. 1 full; how frightened (0..1); when it last gave something (the game's clock) */
  fed: number; fear: number; last: number;
  pose: BeastPose; to: [number, number] | null; t: number;
  /** its own time, for its breathing, its ears and its glances */
  clock: number;
};
/** what a save and a friend online keep of it */
export type BeastSave = { id: number; kind: Kind; at: At; fed: number; last: number };

export const BEASTS: Record<Kind, { name: string; icon: string; size: Size }> = {
  sheep: { name: "sheep", icon: "🐑", size: { hw: 0.24, hd: 0.46, h: 0.82 } },
  lamb: { name: "lamb", icon: "🐑", size: { hw: 0.17, hd: 0.3, h: 0.52 } },
  goat: { name: "goat", icon: "🐐", size: { hw: 0.2, hd: 0.46, h: 0.95 } },
  hen: { name: "hen", icon: "🐔", size: { hw: 0.12, hd: 0.18, h: 0.48 } },
};
/** what they eat, the first you have */
export const FEED: string[] = ["Wheat", "Basil", "Onion", "Tomato", "Apple", "Blueberries", "Carrot", "Cabbage"];
/** seconds from full to empty (half a day), and when one is hungry */
const FULL = 720, HUNGRY = 0.3;
export const hungry = (b: Beast) => b.fed < HUNGRY;
/** too hungry or too frightened to give anything */
export const upset = (b: Beast) => hungry(b) || b.fear > 0.5;

export const beast = (s: Omit<BeastSave, "at" | "fed"> & { at?: At; fed?: number }): Beast => {
  const at: At = s.at ? [...s.at] : [0, 0, 0, 0];
  return { id: s.id, kind: s.kind, at, size: BEASTS[s.kind].size, home: [at[0], at[2]], fed: s.fed ?? 1, fear: 0, last: s.last, pose: { kind: s.kind, state: "look", ph: s.id % 7, coat: coatOf(s.id) }, to: null, t: 1 + (s.id % 5), clock: 0 };
};
const cm = (v: number) => Math.round(v * 100) / 100;
export const saved = (b: Beast): BeastSave => ({ id: b.id, kind: b.kind, at: [cm(b.home[0]), cm(b.at[1]), cm(b.home[1]), cm(b.at[3])], fed: Math.round(b.fed * 10) / 10, last: Math.round(b.last) });
/** the same animal as a friend or a save tells of it: the one here goes on as it was if it is only a little out */
export function restock(b: Boat, list: readonly BeastSave[] = []) {
  b.stock = list.filter((s) => s && s.kind in BEASTS && Array.isArray(s.at)).map((s) => {
    const o = b.stock.find((e) => e.id === s.id);
    if (!o || Math.hypot(o.home[0] - s.at[0], o.home[1] - s.at[2]) > 0.02 || Math.abs(o.at[1] - s.at[1]) > 0.02) return beast(s);
    if (Math.abs(o.fed - s.fed) > 0.15) o.fed = s.fed;
    o.last = Math.max(o.last, s.last);
    return o;
  });
}

// ── one number for life ──
const mark = (isle: string) => { let h = 7; for (const c of isle) h = (h * 31 + c.charCodeAt(0)) % 9000; return h; };
/** an animal's number anywhere, from its number on the island it is on */
export const beastId = (isle: string, n: number) => (n >= 1000 ? n : 1000 + mark(isle) * 100 + n);
/** and its number on this island: its own again if it was born here */
export const localId = (isle: string, id: number) => (id >= 1000 && Math.floor((id - 1000) / 100) === mark(isle) ? (id - 1000) % 100 : id);

/** time goes by aboard; tells who has just become hungry */
export function tendStock(b: Boat, dt: number, storm: boolean, by: { x: number; z: number }): Beast[] {
  const out: Beast[] = [];
  for (const s of b.stock) {
    const was = hungry(s), onDeck = b.decked ? !b.below(s.at[1]) : true, [wx, , wz] = b.fromLocal(s.at[0], 0, s.at[2]), near = Math.hypot(wx - by.x, wz - by.z) < 1.8;
    s.fed = Math.max(0, s.fed - (dt / FULL) * (1 + s.fear));
    s.fear = Math.max(0, Math.min(1, s.fear + dt * (storm && onDeck && !near ? 0.12 : near ? -0.25 : -0.06)));
    if (!was && hungry(s)) out.push(s);
    wander(b, s, dt);
    moveBeast(s.pose, s.at[0], s.at[1], s.at[2], s.at[3], (s.clock += Math.min(dt, 0.1)), Math.min(dt, 0.1), { scared: s.fear > 0.5 });
  }
  return out;
}
function wander(b: Boat, s: Beast, dt: number) {
  const P = s.pose, scared = s.fear > 0.5;
  if (s.to) {
    const dx = s.to[0] - s.at[0], dz = s.to[1] - s.at[2], d = Math.hypot(dx, dz), v = (s.kind === "hen" ? 0.6 : 0.45) * (scared ? 3 : 1), k = Math.min(1, (v * dt) / Math.max(d, 1e-3));
    const x = s.at[0] + dx * k, z = s.at[2] + dz * k;
    if (d < 0.06 || !b.roams(s, x, z)) { s.to = null; P.state = scared ? "look" : "graze"; s.t = scared ? 0.3 : 4 + Math.random() * 9; return; }
    s.at[0] = x; s.at[2] = z;
    s.at[3] += Math.atan2(Math.sin(Math.atan2(dx, dz) - s.at[3]), Math.cos(Math.atan2(dx, dz) - s.at[3])) * Math.min(1, dt * 6);
    return;
  }
  if ((s.t -= dt) > 0) return;
  if (P.state === "graze" && !scared) { const r = Math.random(); if (r < 0.4) { P.state = "look"; s.t = 2 + Math.random() * 3; return; } if (r < 0.6) { P.state = "lie"; s.t = 12 + Math.random() * 20; return; } }
  if (P.state === "lie") { P.state = "look"; s.t = 2; return; } // (up on its feet before it goes anywhere)
  s.t = 1.5;
  const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 1.1, x = s.home[0] + Math.cos(a) * r, z = s.home[1] + Math.sin(a) * r;
  for (let i = 1; i <= 6; i++) if (!b.roams(s, s.at[0] + ((x - s.at[0]) * i) / 6, s.at[2] + ((z - s.at[2]) * i) / 6)) return; // (something in the way: another way in a moment)
  s.to = [x, z]; P.state = "walk";
}

/** a place in the boat's own frame, as a frame in the world */
function aboard(b: Boat, at: At): Frame {
  const O = b.world(at[0], at[1], at[2]), s = Math.sin(at[3]), c = Math.cos(at[3]);
  const X = b.world(at[0] + c, at[1], at[2] - s), Y = b.world(at[0], at[1] + 1, at[2]), Z = b.world(at[0] + s, at[1], at[2] + c), d = (p: number[]) => [p[0]! - O[0]!, p[1]! - O[1]!, p[2]! - O[2]!];
  return { m: [...d(X), ...d(Y), ...d(Z)], t: [O[0]!, O[1]!, O[2]!] };
}
/** the animals aboard, as she pitches and rolls (`moored`: rocked with her by the shader); not those her deck hides */
export function stockMesh(out: number[], b: Boat, now: number, moored: boolean) {
  for (const s of b.stock) {
    const below = b.below(s.at[1]);
    if (b.decked && below !== b.cut) continue;
    drawBeast(out, out.length, s.pose, aboard(b, s.at), s.clock, { shorn: shornAt(s, now), alpha: moored ? 77 : 41 });
  }
}
/** a sheep whose fleece has yet to grow back (game/flock.ts keeps the same time ashore) */
export const shornAt = (b: { kind: Kind; last: number }, now: number) => b.kind === "sheep" && now - b.last < 1008;
/** one in your arms */
export function heldBeast(out: number[], b: Beast, p: { x: number; y: number; z: number; yaw: number }, t: number, now: number) {
  drawBeast(out, out.length, { ...b.pose, state: "look" }, standing(p.x - Math.sin(p.yaw) * 0.28, p.y + 0.38, p.z - Math.cos(p.yaw) * 0.28, p.yaw + Math.PI), t, { k: b.kind === "hen" ? 0.8 : 0.62, shorn: shornAt(b, now), held: true });
}
