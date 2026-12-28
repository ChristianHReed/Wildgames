/**
 * The islanders and their animals, busy about their day (an Extra of the cozy game, drawn as one moving mesh).
 *
 * An islander is a voxel-carved figure (2 cm body cells, 1 cm head cells: a torso, a head with a straw hat, a cap
 * or a headscarf, arms and legs in two pieces) posed every frame on a little skeleton, like the player character.
 * The parts are built once per look and shared by every islander with that look. Each one works through a job: a
 * loop of steps, each a walk along a path (on the ground, up a
 * stair, along a pier) and/or a while spent doing something: hoeing a row, scything wheat, picking grapes into a
 * basket, weeding on their knees, fishing off a jetty, mending a net, treading grapes in the vat, drawing water,
 * herding with a crook, or carrying a crate, a sack, a basket or a barrel from one place to another.
 *
 * Animals (sheep, goats, hens) wander inside their pen, graze their way along with their heads down, look up at you
 * when you come near, lie down for a rest (most of them at night), and start aside if you run at them; lambs keep by
 * their mothers and race about. How they look and move their feet is in beasts.ts.
 *
 * Only who is in view (farm/sight.ts) and within 110 m of the eye is posed and drawn, and in fewer triangles the further
 * off they are.
 */
import type { AnimalTarget, Extra, ExtraCtx } from "../../game/layout";
import { Carver } from "../../farm/tools";
import { buildParts, bodyOf, DEFAULT_LOOK, SKINS, EYES, FACES, type Look as CharLook } from "../../farm/looks";
import { NECK, SHOULDER, TOON } from "../../farm/style";
import { normalsOf, setNormals, softNormals, writeSoft } from "../../farm/soft";
import { BEAST_ROOM, coatOf, drawBeast, moveBeast, standing, type BeastPose, type Kind } from "./beasts";
import { sky } from "../../farm/sky";
import { Sight } from "../../farm/sight";
import { islanderTalk, nameFor, rayPerson, type Busy, type Talk, type TalkCtx, type TalkInteraction, type Talker, HOST_NEARER } from "../../game/talk";

export type { BeastPose, Kind } from "./beasts";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];
type M3 = number[];
export type P = [number, number] | [number, number, number];

// ───────────────────────── maths ─────────────────────────
const I3 = (): M3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mm = (a: M3, b: M3): M3 => {
  const o = new Array(9) as M3;
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r]! * b[c * 3]! + a[3 + r]! * b[c * 3 + 1]! + a[6 + r]! * b[c * 3 + 2]!;
  return o;
};
const mv = (m: M3, v: readonly number[]): V3 => [m[0]! * v[0]! + m[3]! * v[1]! + m[6]! * v[2]!, m[1]! * v[0]! + m[4]! * v[1]! + m[7]! * v[2]!, m[2]! * v[0]! + m[5]! * v[1]! + m[8]! * v[2]!];
const rx = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
const ry = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
const rz = (a: number): M3 => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };
/** a frame: rotation and origin */
type F = { m: M3; t: V3 };
const child = (p: F, at: readonly number[], r: M3): F => { const o = mv(p.m, at); return { m: mm(p.m, r), t: [p.t[0] + o[0], p.t[1] + o[1], p.t[2] + o[2]] }; };

// ───────────────────────── models ─────────────────────────
/** a box's 12 triangles (x y z r g b each vertex), x0..x1 etc. in the part's own space */
function box(o: number[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: RGB, top: RGB = c) {
  const q = (a: V3, b: V3, cc: V3, d: V3, k: RGB) => { for (const p of [a, b, cc, a, cc, d]) o.push(p[0], p[1], p[2], k[0], k[1], k[2]); };
  const dk: RGB = [c[0] * 0.86, c[1] * 0.86, c[2] * 0.86];
  q([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], top); q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], dk);
  q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c); q([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], dk);
  q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], dk); q([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], c);
}
const hx = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

export type Look = CharLook;
/** an islander's look: the character creator's options (looks.ts), filled in from a few */
export const islander = (l: Partial<Look> & Pick<Look, "sex" | "age" | "outfit">): Look => ({ ...DEFAULT_LOOK, beard: 0, brows: 1, nose: 1, hat: true, ...l });
export const LOOKS = {
  farmer: islander({ sex: "m", age: "old", outfit: 1, hatKind: "straw", top: hx("#e9e2cf"), legs: hx("#6b5a44"), beard: 5, hair: 1, hairColour: 6 }),
  farmerB: islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hx("#8aa0b8"), legs: hx("#5a4a3a"), hair: 1, hairColour: 1, skin: 3 }),
  wife: islander({ sex: "f", age: "old", outfit: 2, hatKind: "scarf", top: hx("#b5533c"), legs: hx("#3b3a4a"), hair: 6, hairColour: 2, blush: true }),
  girl: islander({ sex: "f", age: "young", outfit: 1, top: hx("#e0b43c"), skin: 3, hair: 7, hairColour: 0, lips: 1, blush: true, brows: 0, nose: 0 }),
  fisher: islander({ sex: "m", age: "old", outfit: 0, hatKind: "cap", top: hx("#2f4f78"), legs: hx("#3a3633"), beard: 6, hairColour: 7, skin: 1 }),
  fisherB: islander({ sex: "m", age: "young", outfit: 0, hat: false, top: hx("#2f4f78"), legs: hx("#2f4f78"), hair: 3, hairColour: 0, beard: 2, skin: 4 }),
  old: islander({ sex: "f", age: "old", outfit: 2, hatKind: "scarf", top: hx("#2b2a29"), legs: hx("#2b2a29"), hair: 6, hairColour: 7, skin: 1, nose: 2 }),
  vintner: islander({ sex: "m", age: "young", outfit: 1, hatKind: "straw", top: hx("#7a3b5c"), legs: hx("#4a3f35"), hair: 2, hairColour: 3, beard: 1 }),
  shepherd: islander({ sex: "m", age: "old", outfit: 1, hatKind: "straw", top: hx("#8d7a5a"), legs: hx("#5a4a3a"), beard: 6, hairColour: 6, skin: 3 }),
  porter: islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hx("#c9b48a"), legs: hx("#4a5a6a"), hair: 1, hairColour: 1, beard: 4, skin: 2 }),
};
/** islanders who share a look still differ a little: skin, hair colour and style, facial hair (from their number) */
function vary(L: Look, id: number): Look {
  const h = (k: number) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const v = { ...L };
  v.skin = Math.max(0, Math.min(SKINS.length - 1, L.skin + Math.floor(h(1) * 3) - 1));
  if (L.hairColour < 6) v.hairColour = Math.floor(h(2) * 6);
  else if (L.hairColour < 8 && h(2) < 0.5) v.hairColour = L.hairColour === 6 ? 7 : 6;
  if (L.sex === "m" && L.beard && h(3) < 0.6) v.beard = L.age === "old" ? [3, 5, 6][Math.floor(h(4) * 3)]! : [1, 2, 4, 5][Math.floor(h(4) * 4)]!;
  v.eyes = Math.floor(h(5) * EYES.length);
  v.face ??= Math.floor(h(6) * FACES.length);
  return v;
}
/** how near (m) people are lit softly: further off nobody could tell, and it is work for every corner */
const SOFT = 40;
/** an islander's parts, from the player character's (looks.ts), turned to face +z and moved onto this skeleton:
 * the pelvis at 0.92, the torso from it, the head 0.55 up, shoulders at `sh` and `shY`, knees 0.44 below the hips */
type Parts = { torso: Tri; head: Tri; uarm: Tri; farm: Tri; thigh: Tri; shin: Tri; skirt: Tri; sh: number; shY: number; hx: number };
const PERSON_PARTS = new Map<string, Parts>();
/** further off than `from` metres people are drawn from parts whose corners are drawn together in cells this big (m): about
 * a pixel or two on a phone from there */
const COARSER = [{ from: 13, cell: 0.03 }, { from: 32, cell: 0.06 }] as const;
/** the painted film's people (style.ts TOON) have half as much to them again, so they are drawn simpler sooner */
const COARSER_TOON = [{ from: 9, cell: 0.022 }, { from: 24, cell: 0.05 }] as const;
const coarseness = () => (TOON ? COARSER_TOON : COARSER);
const COARSE = new WeakMap<Tri, Tri[]>();
/** a part's triangles: x y z r g b a corner */
type Tri = Float32Array;
/** a part as it is drawn from further off (`k`: which of COARSER), made the first time */
function coarser(tris: Tri, k: number): Tri {
  let had = COARSE.get(tris); if (!had) COARSE.set(tris, (had = []));
  if (had[k]) return had[k]!;
  const s = coarseness()[k]!.cell, V = tris.length / 6, cell = new Int32Array(V), ids = new Map<string, number>(), sum: number[] = [], N = normalsOf(tris);
  for (let v = 0; v < V; v++) {
    // (corners of one colour only: a sleeve must not sink into the arm in it, nor hair into the head)
    const key = [0, 1, 2].map((a) => Math.round(tris[v * 6 + a]! / s)).join() + [3, 4, 5].map((a) => Math.round(tris[v * 6 + a]! * 6)).join();
    let q = ids.get(key); if (q === undefined) { ids.set(key, (q = ids.size)); sum.push(0, 0, 0, 0); }
    cell[v] = q; for (let a = 0; a < 3; a++) sum[q * 4 + a]! += tris[v * 6 + a]!; sum[q * 4 + 3]!++;
  }
  const o: number[] = [], n: number[] = [], seen = new Set<string>();
  for (let v = 0; v < V; v += 3) {
    const c = [cell[v]!, cell[v + 1]!, cell[v + 2]!];
    if (c[0] === c[1] || c[1] === c[2] || c[0] === c[2]) continue;
    const id = [...c].sort((a, b) => a - b).join(); if (seen.has(id)) continue; seen.add(id); // (two that have come to lie on each other: one is enough)
    c.forEach((q, i) => {
      const w = sum[q * 4 + 3]!, p = (v + i) * 6;
      o.push(sum[q * 4]! / w, sum[q * 4 + 1]! / w, sum[q * 4 + 2]! / w, tris[p + 3]!, tris[p + 4]!, tris[p + 5]!);
      if (N) n.push(N[(v + i) * 3]!, N[(v + i) * 3 + 1]!, N[(v + i) * 3 + 2]!);
    });
  }
  const out = Float32Array.from(o); if (N) setNormals(out, Float32Array.from(n));
  return (had[k] = out);
}
function partOf(m: Float32Array, dx: number, dy: number, dz: number): Tri {
  const o = new Float32Array((m.length / 7) * 6);
  for (let i = 0, j = 0; i < m.length; i += 7) { o[j++] = -(m[i]! + dx); o[j++] = m[i + 1]! + dy; o[j++] = -(m[i + 2]! + dz); o[j++] = m[i + 3]!; o[j++] = m[i + 4]!; o[j++] = m[i + 5]!; }
  // (turning about y keeps the winding; nothing to flip)
  const n = softNormals(m).slice(); for (let i = 0; i < n.length; i += 3) { n[i] = -n[i]!; n[i + 2] = -n[i + 2]!; }
  setNormals(o, n);
  return o;
}
function personParts(L: Look): Parts {
  const key = JSON.stringify(L), cached = PERSON_PARTS.get(key);
  if (cached) return cached;
  const m = buildParts(L), B = bodyOf(L);
  const parts: Parts = {
    skirt: partOf(m[0]!, 0, 0.03, 0), torso: partOf(m[1]!, 0, 0.08, 0), head: partOf(m[2]!, 0, -0.01, -0.035),
    uarm: partOf(m[3]!, 0, 0, 0), farm: partOf(m[4]!, 0, 0, 0), thigh: partOf(m[7]!, 0, 0, 0), shin: partOf(m[8]!, 0, 0.02, 0),
    sh: B.shoulder, shY: SHOULDER + 0.08, hx: B.legX - 0.01,
  };
  PERSON_PARTS.set(key, parts);
  return parts;
}

/** what a hand can hold or a figure carry (own space: in front of the chest, y up) */
export type Item = "can" | "crate" | "basket" | "grapes" | "veg" | "sack" | "barrel" | "sheaf" | "fish" | "jar" | "hoe" | "scythe" | "rod" | "crook" | "net" | "fiddle" | "none";
const ITEMS = new Map<Item, Tri>();
function itemTris(k: Item): Tri {
  const got = ITEMS.get(k); if (got) return got;
  const o: number[] = [], wood = hx("#8a6a48"), iron = hx("#5a5856"), wick = hx("#a8844e");
  if (k === "crate") { box(o, -0.25, -0.2, -0.2, 0.25, 0.2, 0.2, hx("#b08a5c")); box(o, -0.26, 0.1, -0.21, 0.26, 0.14, 0.21, hx("#9a7448")); }
  else if (k === "basket" || k === "grapes" || k === "veg" || k === "fish") {
    box(o, -0.2, -0.16, -0.15, 0.2, 0.1, 0.15, wick);
    const top = k === "grapes" ? hx("#4b2a4f") : k === "veg" ? hx("#6f9a5a") : k === "fish" ? hx("#b8c2c4") : wick;
    box(o, -0.18, 0.1, -0.13, 0.18, 0.15, 0.13, top);
  } else if (k === "sack") box(o, -0.18, -0.26, -0.14, 0.18, 0.26, 0.14, hx("#d8c8a0"));
  else if (k === "barrel") { box(o, -0.22, -0.3, -0.22, 0.22, 0.3, 0.22, hx("#8a6240")); for (const y of [-0.2, 0.2]) box(o, -0.23, y - 0.03, -0.23, 0.23, y + 0.03, 0.23, hx("#3a3633")); }
  else if (k === "sheaf") { box(o, -0.12, -0.4, -0.12, 0.12, 0.3, 0.12, hx("#d4b45c")); box(o, -0.13, -0.05, -0.13, 0.13, 0.0, 0.13, hx("#8a6a48")); }
  else if (k === "jar") { box(o, -0.13, -0.2, -0.13, 0.13, 0.15, 0.13, hx("#c9875a")); box(o, -0.07, 0.15, -0.07, 0.07, 0.25, 0.07, hx("#b97a50")); }
  else if (k === "hoe") { box(o, -0.02, -0.02, -0.7, 0.02, 0.02, 0.6, wood); box(o, -0.08, -0.15, 0.55, 0.08, 0.0, 0.6, iron); }
  else if (k === "scythe") { box(o, -0.02, -0.02, -0.6, 0.02, 0.02, 0.8, wood); box(o, -0.6, -0.01, 0.74, 0.0, 0.01, 0.82, iron); }
  else if (k === "rod") { box(o, -0.015, -0.015, -0.3, 0.015, 0.015, 2.6, wood); }
  else if (k === "crook") { box(o, -0.02, -0.02, -0.4, 0.02, 0.02, 1.3, wood); box(o, -0.02, -0.15, 1.25, 0.02, 0.02, 1.32, wood); }
  else if (k === "can") { const c = hx("#8a9a9c"); box(o, -0.09, -0.32, -0.02, 0.09, -0.1, 0.2, c); box(o, -0.02, -0.16, 0.2, 0.02, -0.12, 0.42, c); box(o, -0.05, -0.2, 0.42, 0.05, -0.08, 0.45, c); box(o, -0.012, -0.1, 0.0, 0.012, 0.0, 0.02, c); box(o, -0.012, -0.02, 0.0, 0.012, 0.0, 0.18, c); }
  else if (k === "net") box(o, -0.3, -0.02, -0.25, 0.3, 0.02, 0.25, hx("#b85f36"));
  else if (k === "fiddle") { box(o, -0.09, -0.03, -0.17, 0.09, 0.03, 0.12, hx("#9a5a2a")); box(o, -0.02, -0.02, 0.12, 0.02, 0.02, 0.34, hx("#2a2018")); box(o, -0.06, 0.03, -0.1, 0.06, 0.035, 0.05, hx("#c9a070")); }
  const f = Float32Array.from(o); ITEMS.set(k, f);
  return f;
}

/** what an islander is doing during a step */
export type Act = "stand" | "hoe" | "scythe" | "pick" | "weed" | "fish" | "mend" | "tread" | "draw" | "lean" | "talk" | "dance" | "play" | "clap" | "water";
export type Step = {
  /** walk this way first (x z, or x y z where the ground is not the floor: a pier's deck) */
  go?: P[];
  /** then do this for `secs` seconds, facing `face` (a point, or a heading) */
  act?: Act; secs?: number; face?: [number, number] | number;
  /** what is carried on the walk (in the arms, or a sack on the shoulder), and what is in hand while working */
  carry?: Item; hold?: Item;
  /** walking pace (m/s) */
  pace?: number;
  /** the walk is a ring dance: a skipping step, arms out to the neighbours' hands */
  dance?: boolean;
};
export type Job = {
  look: Look; steps: Step[]; start?: number;
  /** who they are, and what they say when you talk to them (else a name and talk made from their work: talk.ts) */
  name?: string; talk?: (c: TalkCtx) => Talk;
};

type Person = { /** a task's end (`task`) */ done?: () => void; id: number; name: string; listen: { x: number; z: number } | null; look: Look; parts: Parts | null; job: Job; i: number; t: number; seg: number; x: number; y: number; z: number; yaw: number; ph: number; segT: number; pts: V3[]; walking: boolean; tw: number; post: { x: number; y: number; z: number; yaw: number } | null };

// ───────────────────────── animals ─────────────────────────
export type Pen = { kind: Kind; n: number; x0: number; z0: number; x1: number; z1: number; seed?: number };
/** `id`: its place in the island's own flock, or its lifelong number (game/livestock.ts) if it was brought here; `kept`: you set
 * it down here (its ground may be a quay or a pier); `v`: how fast it goes now, `pace`: how fast it means to; `creep`: a step
 * or two on to fresh grass, head down; `mother`: a lamb's; `shy`: seconds till it can be startled again */
type Animal = BeastPose & { id: number; pen: Pen; x: number; z: number; y: number; yaw: number; tx: number; tz: number; t: number; kept: boolean; v: number; pace: number; creep: number; mother: Animal | null; shy: number };
const animal = (a: Pick<Animal, "id" | "kind" | "pen" | "x" | "y" | "z" | "yaw" | "state" | "t" | "ph" | "kept">): Animal => ({ ...a, coat: coatOf(a.id), tx: a.x, tz: a.z, v: 0, pace: 0, creep: 0, mother: null, shy: 0 });
/** how fast each kind walks (m/s), and how much room it likes (m) */
const PACE: Record<Kind, number> = { sheep: 0.55, goat: 0.65, hen: 0.45, lamb: 0.6 }, ROOM: Record<Kind, number> = { sheep: 0.85, goat: 0.8, hen: 0.38, lamb: 0.6 };
/** nearer than this (m) an animal is drawn in full; and it knows you are there */
const FULL = 15, WARY = 4.5;

// ───────────────────────── the crowd ─────────────────────────
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
let seedN = 1;
const rnd = () => { const v = Math.sin(seedN++ * 91.7) * 43758.5453; return v - Math.floor(v); };

export class Folk implements Extra, TalkInteraction {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private buf = new Float32Array(60000); private n = 0;
  private people: Person[]; private animals: Animal[] = [];
  private t = 0;
  constructor(private heightAt: (x: number, z: number) => number, jobs: Job[], pens: Pen[] = []) {
    this.people = jobs.map((job, id) => {
      const i = job.start ?? 0, s = job.steps[i]!, p0 = (s.go?.[0] ?? job.steps.find((x) => x.go)?.go?.[0] ?? [0, 0]) as P;
      const L = vary(job.look, id), name = job.name ?? nameFor(id, L.sex === "f", L.age === "old");
      const per: Person = { id, name, listen: null, look: L, parts: null, job, i, t: 0, seg: 0, x: p0[0], y: 0, z: p0[p0.length - 1]!, yaw: 0, ph: rnd() * 6, segT: 0, pts: [], walking: false, tw: 0, post: null };
      per.y = this.yAt(per.x, per.z, p0.length === 3 ? p0[1] : undefined);
      this.begin(per, true);
      return per;
    });
    for (const pen of pens) for (let k = 0, last: Animal | null = null; k < pen.n; k++) {
      const x = pen.x0 + rnd() * (pen.x1 - pen.x0), z = pen.z0 + rnd() * (pen.z1 - pen.z0);
      const kind: Kind = pen.kind === "sheep" && k % 4 === 3 ? "lamb" : pen.kind;
const a = animal({ id: this.animals.length, kind, pen, x, z, y: heightAt(x, z), yaw: rnd() * 6, state: rnd() < 0.2 && kind !== "hen" ? "lie" : "graze", t: rnd() * 8, ph: rnd() * 6, kept: false });
      if (kind === "lamb") a.mother = last; else last = a;
      this.animals.push(a);
    }
  }
  private yAt(x: number, z: number, y?: number) { return y ?? this.heightAt(x, z); }
  /** start the person's current step: the path to walk (from where they stand) */
  private begin(p: Person, first = false) {
    const s = p.job.steps[p.i]!;
    p.pts = (s.go ?? []).map((q) => [q[0], q.length === 3 ? q[1]! : NaN, q[q.length - 1]!] as V3);
    if (first && p.pts.length) p.pts.shift();
    p.seg = 0; p.segT = 0; p.t = 0; p.walking = p.pts.length > 0;
    if (p.walking) p.pts.unshift([p.x, p.y, p.z]);
  }

  update(dt: number, _t: number, c: ExtraCtx) {
    this.t += dt;
    const eye = c.host.player.eye;
    const near = (x: number, z: number) => Math.hypot(x - eye[0]!, z - eye[2]!) < 110;
    this.sight.look(c.host);
    for (const p of this.people) this.step(p, Math.min(dt, 0.1));
    this.wary(c.host.player, dt);
    for (const a of this.animals) { this.graze(a, Math.min(dt, 0.1)); if (near(a.x, a.z)) this.stir(a, dt); }
    // the mesh: only who is within 110 m, and in view
    this.n = 0;
    // (an islander's parts are built the first time they come near, one islander a frame, so arriving stays smooth)
    let built = false;
    for (const p of this.people) if (near(p.x, p.z)) {
      if (!p.parts) { if (built) continue; p.parts = personParts(p.look); built = true; }
      if (!this.sight.sees(p.x, p.y + 1, p.z, 3.5)) continue; // (a rod reaches out that far)
      const d = Math.hypot(p.x - eye[0]!, p.z - eye[2]!);
      this.soft = d < SOFT; const far = coarseness(); this.far = d < far[0].from ? -1 : d < far[1].from ? 0 : 1;
      this.drawPerson(p);
    }
    for (const a of this.animals) if (near(a.x, a.z) && this.sight.sees(a.x, a.y + 0.5, a.z, 1.4)) this.drawAnimal(a, Math.hypot(a.x - eye[0]!, a.z - eye[2]!));
    if (this.n || this.mesh.length) { this.mesh = this.buf.subarray(0, this.n); this.v++; }
  }
  private readonly sight = new Sight();

  shorn?: (id: number) => boolean;
  animalNear(x: number, z: number, reach = 1.8, ok?: (a: AnimalTarget) => boolean): AnimalTarget | null {
    let best: AnimalTarget | null = null, bd = reach;
    for (const a of this.animals) {
      const radius = a.kind === "hen" ? 0.18 : a.kind === "lamb" ? 0.34 : 0.46;
      const d = Math.hypot(a.x - x, a.z - z) - radius;
      if (d >= bd) continue;
      const at = { id: a.id, kind: a.kind, x: a.x, z: a.z };
      if (!ok || ok(at)) { best = at; bd = d; }
    }
    return best;
  }
  herd(): AnimalTarget[] { return this.animals.map((a) => ({ id: a.id, kind: a.kind, x: a.x, z: a.z })); }
  /** what an animal you set down can walk on at (x, z): set by the game (a quay, a pier, the ground; null: water, a wall, a drop) */
  ground?: (x: number, y: number, z: number) => number | null;
  private floor(a: Animal, x: number, z: number) { return this.ground ? this.ground(x, a.y, z) : this.heightAt(x, z); }
  /** one leaves the island's flock: into your arms, or away on a boat */
  takeAnimal(id: number): AnimalTarget | null {
    const a = this.animals.find((o) => o.id === id); if (!a) return null;
    this.animals.splice(this.animals.indexOf(a), 1);
    return { id: a.id, kind: a.kind, x: a.x, z: a.z };
  }
  /** one is set down here (it is moved if it was here already), and grazes round that place from then on */
  putAnimal(id: number, kind: Kind, x: number, y: number, z: number, yaw: number) {
    this.takeAnimal(id);
    this.animals.push(animal({ id, kind, pen: { kind, n: 1, x0: x - 3.6, z0: z - 3.6, x1: x + 3.6, z1: z + 3.6 }, x, y, z, yaw, state: "look", t: 2, ph: rnd() * 6, kept: true }));
  }

  // ── talking ──
  private talker(p: Person): Talker {
    const busy = this.busy(p);
    const L = p.look, icon = L.sex === "f" ? (L.age === "old" ? "👵" : "👩") : L.beard >= 5 ? "🧔" : L.age === "old" ? "👴" : "👨";
    return { id: p.id, name: p.name, x: p.x, y: p.y, z: p.z, host: !!p.job.talk, talk: (c) => ({ ...(p.job.talk?.(c) ?? islanderTalk(p.name, busy, p.id, c)), icon }) };
  }
  /** what they are busy with, for what they say */
  private busy(p: Person): Busy {
    const s = p.job.steps[p.i]!;
    if (p.walking) return s.carry && s.carry !== "none" ? "carry" : s.hold === "crook" ? "lean" : "stand";
    return s.act === "water" ? "weed" : s.act ?? "stand";
  }
  talkerNear(x: number, z: number, reach = 2.2): Talker | null {
    let best: Person | null = null, bd = reach;
    for (const p of this.people) { const d = Math.hypot(p.x - x, p.z - z), k = p.job.talk ? d - HOST_NEARER : d; if (d < reach && k < bd) { bd = k; best = p; } }
    return best ? this.talker(best) : null;
  }
  named(name: string): Talker | null { const p = this.people.find((o) => o.name === name); return p ? this.talker(p) : null; }
  talkerUnder(eye: readonly number[], dir: readonly number[], reach = 6): Talker | null {
    let best: Person | null = null, bt = reach;
    for (const p of this.people) { const t = rayPerson(eye, dir, p.x, p.y, p.z, bt); if (t !== null && t < bt) { bt = t; best = p; } }
    return best ? this.talker(best) : null;
  }
  /** put someone somewhere, a hand on the tiller (a captain aboard), or (null) back to where their work starts */
  post(id: number, at: { x: number; y: number; z: number; yaw: number } | null) {
    const p = this.people[id]; if (!p) return;
    if (at) { Object.assign(p, at); p.listen = null; }
    else if (p.post && p.job.steps[0]!.go) { const g = p.job.steps[0]!.go[0]!; p.i = 0; p.x = g[0]; p.z = g[g.length - 1]!; p.y = this.yAt(p.x, p.z, g.length === 3 ? g[1] : undefined); this.begin(p, true); }
    p.post = at;
  }
  /** something else to do from now on (a helper: game/helper-folk.ts), starting from `at` or where they are; `done` when the first step is */
  protected task(id: number, steps: Step[], at?: P, done?: () => void) {
    const p = this.people[id]!;
    if (at) { p.x = at[0]; p.z = at[at.length - 1]!; p.y = this.yAt(p.x, p.z, at.length === 3 ? at[1] : undefined); }
    p.job = { ...p.job, steps }; p.i = 0; p.done = done; this.begin(p);
  }
  protected placeOf(id: number) { const { x, y, z } = this.people[id]!; return { x, y, z }; }
  listen(id: number, at: { x: number; z: number } | null) { const p = this.people[id]; if (p) p.listen = at; }

  // ── people ──
  private step(p: Person, dt: number) {
    const s = p.job.steps[p.i]!;
    if (p.post) { p.ph += dt * 3; return; }
    if (p.listen) { // talking with you: stop where they are and turn to you
      p.yaw += angDiff(Math.atan2(p.listen.x - p.x, p.listen.z - p.z), p.yaw) * Math.min(1, dt * 6);
      p.tw += dt; return;
    }
    if (p.walking) {
      const a = p.pts[p.seg]!, b = p.pts[p.seg + 1]!, L = Math.max(0.01, Math.hypot(b[0] - a[0], b[2] - a[2])), pace = s.pace ?? (s.carry && s.carry !== "none" ? 0.95 : 1.15);
      p.segT += (dt * pace) / L;
      const u = Math.min(1, p.segT);
      p.x = a[0] + (b[0] - a[0]) * u; p.z = a[2] + (b[2] - a[2]) * u;
      const ya = isNaN(a[1]) ? this.heightAt(a[0], a[2]) : a[1], yb = isNaN(b[1]) ? this.heightAt(b[0], b[2]) : b[1];
      const want = isNaN(a[1]) && isNaN(b[1]) ? this.heightAt(p.x, p.z) : ya + (yb - ya) * u;
      p.y += (want - p.y) * Math.min(1, dt * 12);
      const yw = Math.atan2(b[0] - a[0], b[2] - a[2]);
      p.yaw += angDiff(yw, p.yaw) * Math.min(1, dt * 8);
      p.ph += dt * pace * 5.2;
      if (p.segT >= 1) { p.seg++; p.segT = 0; if (p.seg >= p.pts.length - 1) p.walking = false; }
      return;
    }
    p.t += dt;
    if (s.face !== undefined) { const yw = typeof s.face === "number" ? s.face : Math.atan2(s.face[0] - p.x, s.face[1] - p.z); p.yaw += angDiff(yw, p.yaw) * Math.min(1, dt * 4); }
    p.ph += dt * 3;
    if (p.t >= (s.secs ?? 0)) { const done = p.done; p.done = undefined; p.i = (p.i + 1) % p.job.steps.length; this.begin(p); done?.(); }
  }

  private drawPerson(p: Person) {
    const s = p.job.steps[p.i]!, act: Act | "walk" | "steer" = p.post ? "steer" : p.listen ? "talk" : p.walking ? "walk" : s.act ?? "stand", t = p.listen ? p.tw : p.t, ph = p.ph;
    const carry = p.walking ? s.carry ?? "none" : "none", hold = p.listen ? "none" : !p.walking ? s.hold ?? "none" : s.hold === "crook" ? "crook" : "none";
    // the pose: [shoulder pitch, shoulder roll, elbow] each arm, [hip, knee] each leg, the body's bend, twist and drop
    let aL = [0.1, 0.08, -0.15], aR = [0.1, -0.08, -0.15], lL = [0, 0], lR = [0, 0], bend = 0, twist = 0, drop = 0, headP = 0.05;
    const sw = Math.sin(ph);
    if (act === "walk" && s.dance) { // the ring dance: a skip on every step, arms out sideways holding hands, a sway
      lL = [sw * 0.4 + Math.max(0, -sw) * 0.5, Math.max(0, -sw) * 1.1 + 0.1]; lR = [-sw * 0.4 + Math.max(0, sw) * 0.5, Math.max(0, sw) * 1.1 + 0.1];
      aL = [-0.25, -1.15 + 0.1 * sw, -0.15]; aR = [-0.25, 1.15 + 0.1 * sw, -0.15];
      drop = Math.abs(Math.sin(ph)) * 0.07; twist = 0.15 * sw; headP = 0.15;
    } else if (act === "walk") {
      // each leg swings as far as the ground goes by under it, its knee bent while it comes forward and nearly straight
      // while it carries; the hips are as high as the leg that reaches down furthest lets them be
      const co = Math.cos(ph), leg = (s: number, c: number) => [s * 0.36 + 0.07, Math.pow(Math.max(0, c), 1.3) * 0.85 + 0.1];
      lL = leg(sw, co); lR = leg(-sw, -co);
      const down = (l: number[]) => 0.44 * Math.cos(l[0]!) + 0.46 * Math.cos(l[0]! - l[1]!);
      drop = Math.max(down(lL), down(lR)) - 0.9; twist = 0.07 * sw;
      aL = [sw * 0.36, 0.08, -0.22 - 0.12 * Math.max(0, -sw)]; aR = [-sw * 0.36, -0.08, -0.22 - 0.12 * Math.max(0, sw)];
      if (hold === "crook") aR = [-0.5, -0.1, -0.6];
    } else if (act === "dance") { // dancing on the spot: a hop from foot to foot, arms up, a turn now and then
      const k = Math.sin(t * 5);
      lL = [Math.max(0, k) * 0.8, Math.max(0, k) * 1.2]; lR = [Math.max(0, -k) * 0.8, Math.max(0, -k) * 1.2];
      aL = [-2.6 + 0.3 * k, 0.4, -0.3]; aR = [-2.6 - 0.3 * k, -0.4, -0.3]; drop = Math.abs(k) * 0.05; twist = 0.3 * k; headP = 0.2;
    } else if (act === "play") { // a fiddle under the chin, the bow arm sawing
      const k = Math.sin(t * 6);
      aL = [-1.3, 0.55, -1.4]; aR = [-1.1, -0.2 + 0.35 * k, -1.2 + 0.25 * k]; headP = -0.15; twist = 0.08 * k;
      lL = [0.05, 0.05 + Math.max(0, Math.sin(t * 3)) * 0.2];
    } else if (act === "clap") { // clapping along to the music, bobbing at the knees
      const k = Math.sin(t * 10);
      aL = [-1.2, 0.35 - 0.25 * k, -1.1]; aR = [-1.2, -0.35 + 0.25 * k, -1.1]; drop = -Math.abs(Math.sin(t * 5)) * 0.03; headP = 0.1;
    } else if (act === "hoe") {
      const k = (t * 0.9) % 1, up = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
      bend = 0.25 + 0.15 * (1 - up); aL = [-0.6 - 1.6 * up, 0.2, -0.4]; aR = [-0.5 - 1.6 * up, -0.2, -0.3]; lL = [0.3, 0.3]; lR = [-0.2, 0.15];
    } else if (act === "scythe") {
      const k = Math.sin(t * 2.2); twist = k * 0.6; bend = 0.25; aL = [-1.0, 0.3, -0.6]; aR = [-0.9, -0.4, -0.5]; lL = [0.35, 0.35]; lR = [-0.25, 0.2];
    } else if (act === "pick") {
      const k = Math.sin(t * 2.5); aR = [-1.5 + k * 0.3, -0.3, -0.5 + k * 0.3]; aL = [-0.5, 0.35, -1.2]; bend = 0.15; lL = [0.15, 0.25]; lR = [-0.1, 0.1];
    } else if (act === "weed") {
      const k = Math.sin(t * 3); drop = -0.42; bend = 0.95; lL = [-1.3, 2.2]; lR = [-1.1, 2.0]; aL = [-1.2 + k * 0.3, 0.15, -0.3]; aR = [-1.2 - k * 0.3, -0.15, -0.3]; headP = -0.2;
    } else if (act === "fish") {
      const jerk = (t % 9) < 0.5 ? Math.sin(((t % 9) / 0.5) * Math.PI) * 0.5 : 0;
      aL = [-0.9 - jerk, 0.1, -0.6]; aR = [-0.8 - jerk, -0.1, -0.7]; lL = [0.1, 0.05]; lR = [-0.1, 0.05];
    } else if (act === "mend") {
      const k = Math.sin(t * 4); drop = -0.47; lL = [-1.5, 1.5]; lR = [-1.5, 1.5]; aL = [-1.1, 0.25, -1.0 + k * 0.2]; aR = [-1.1, -0.25, -1.0 - k * 0.2]; headP = -0.35; bend = 0.15;
    } else if (act === "tread") {
      const k = Math.sin(t * 5); lL = [Math.max(0, k) * -0.9, Math.max(0, k) * 1.5]; lR = [Math.max(0, -k) * -0.9, Math.max(0, -k) * 1.5]; aL = [-0.3, 0.9, -0.4]; aR = [-0.3, -0.9, -0.4];
      drop = -Math.abs(k) * 0.04;
    } else if (act === "draw") {
      const k = Math.sin(t * 2.4); aL = [-1.4 - k * 0.6, 0.15, -0.5]; aR = [-1.4 + k * 0.6, -0.15, -0.5]; bend = 0.1;
    } else if (act === "water") { // the can held out over the row, swept from side to side
      aR = [-0.95, -0.1 + 0.25 * Math.sin(t * 2), -0.25]; bend = 0.2; twist = 0.15 * Math.sin(t * 2); lL = [0.15, 0.15]; lR = [-0.12, 0.1]; headP = -0.2;
    } else if (act === "steer") { // a hand back on the tiller, feet apart, looking out ahead
      aR = [0.55, -0.25, -0.35 + 0.08 * Math.sin(ph * 0.3)]; lL = [0.12, 0.06]; lR = [-0.12, 0.06]; headP = 0.06 * Math.sin(ph * 0.2);
    } else if (act === "lean") {
      aR = [-0.7, -0.15, -0.6]; aL = [0.05, 0.1, -0.1]; lL = [0.1, 0.05]; headP = 0.1 * Math.sin(t * 0.3);
    } else if (act === "talk") {
      aR = [-0.4 + 0.3 * Math.sin(t * 3), -0.2, -1.2]; headP = 0.1 * Math.sin(t * 1.7);
    } else { headP = 0.05 * Math.sin(t * 0.5); }
    // a load in the arms (walking, or stopped to talk with it)
    if (carry === "crate" || carry === "basket" || carry === "grapes" || carry === "veg" || carry === "fish" || carry === "barrel") { aL = [-1.0, 0.25, -0.9]; aR = [-1.0, -0.25, -0.9]; }
    if (carry === "sack" || carry === "sheaf") { aR = [-2.7, -0.2, -1.6]; if (act === "talk") aL = [-0.4 + 0.3 * Math.sin(t * 3), 0.2, -1.2]; }
    if (carry === "jar") { aR = [-2.9, -0.3, -1.2]; if (act === "talk") aL = [-0.4 + 0.3 * Math.sin(t * 3), 0.2, -1.2]; }
    const pr = p.parts!, root: F = { m: ry(p.yaw), t: [p.x, p.y + drop, p.z] };
    const pelvis = child(root, [0, 0.92, 0], I3()), torso = child(pelvis, [0, 0, 0], mm(ry(twist), rx(bend)));
    this.emit(pr.torso, torso); this.emit(pr.skirt, pelvis);
    this.emit(pr.head, child(torso, [0, NECK + 0.09, 0], rx(headP)));
    const arm = (side: number, a: number[]) => {
      const sh = child(torso, [side * pr.sh, pr.shY, 0], mm(rx(a[0]!), rz(a[1]!))), el = child(sh, [0, -0.29, 0], rx(a[2]!));
      this.emit(pr.uarm, sh); this.emit(pr.farm, el);
      return el;
    };
    const eL = arm(-1, aL), eR = arm(1, aR);
    const leg = (side: number, l: number[]) => { const hp = child(pelvis, [side * pr.hx, -0.02, 0], rx(-l[0]!)), kn = child(hp, [0, -0.44, 0], rx(l[1]!)); this.emit(pr.thigh, hp); this.emit(pr.shin, kn); };
    leg(-1, lL); leg(1, lR);
    // what is in the hands or arms
    if (carry !== "none") {
      if (carry === "sack" || carry === "sheaf") this.emit(itemTris(carry), child(torso, [0.16, 0.62, -0.02], rz(-0.3)));
      else if (carry === "jar") this.emit(itemTris(carry), child(torso, [0, 0.98, 0], I3()));
      else this.emit(itemTris(carry), child(torso, [0, carry === "barrel" ? 0.25 : 0.2, 0.36], I3()));
    }
    const tool = act === "walk" ? hold : hold !== "none" ? hold : act === "hoe" ? "hoe" : act === "scythe" ? "scythe" : act === "fish" ? "rod" : act === "pick" ? "none" : act === "mend" ? "net" : act === "lean" ? "crook" : "none";
    if (tool !== "none") {
      const hand = child(eR, [0, -0.3, 0.02], I3());
      if (tool === "rod") this.emit(itemTris("rod"), { m: mm(root.m, rx(-0.5)), t: hand.t });
      else if (tool === "net") this.emit(itemTris("net"), child(torso, [0, -0.38, 0.42], I3()));
      else if (tool === "crook") this.emit(itemTris("crook"), { m: mm(root.m, rx(-1.45)), t: hand.t });
      else this.emit(itemTris(tool), { m: hand.m, t: hand.t });
    }
    if (act === "play") this.emit(itemTris("fiddle"), child(torso, [-0.12, 0.45, 0.2], mm(ry(0.5), rx(-0.2))));
    if (act === "pick" && !p.walking) this.emit(itemTris(s.carry === "veg" ? "veg" : "grapes"), child(eL, [0, -0.3, 0.12], I3()));
    if (act === "fish") { // the line, from the rod's tip down to the water
      const tip = [hand0(eR)[0] + Math.sin(p.yaw) * 2.3, eR.t[1] + 1.2, hand0(eR)[2] + Math.cos(p.yaw) * 2.3], end = [tip[0]! + Math.sin(p.yaw) * 1.5, -0.05, tip[2]! + Math.cos(p.yaw) * 1.5];
      this.line(tip, end, [0.92, 0.9, 0.84]);
    }
  }

  // ── animals ──
  /** you, as they see you: where, and how fast you come */
  private you = { x: 0, z: 0, v: 0, seen: false };
  private wary(p: { x: number; z: number }, dt: number) {
    const Y = this.you, v = Y.seen && dt > 0 ? Math.hypot(p.x - Y.x, p.z - Y.z) / dt : 0;
    Y.v += ((v < 12 ? v : 0) - Y.v) * Math.min(1, dt * 8); Y.x = p.x; Y.z = p.z; Y.seen = true;
  }
  /** set off for a place, at a pace (kept inside its pen) */
  private head(a: Animal, x: number, z: number, pace: number) {
    const P = a.pen; a.tx = clamp(x, P.x0 + 0.6, P.x1 - 0.6); a.tz = clamp(z, P.z0 + 0.6, P.z1 - 0.6); a.pace = pace; a.state = "walk"; a.t = 12;
  }
  private rest(a: Animal) { a.state = "graze"; a.t = 4 + rnd() * 10; a.creep = 0; }
  private graze(a: Animal, dt: number) {
    a.t -= dt; a.shy -= dt;
    const Y = this.you, dx0 = a.x - Y.x, dz0 = a.z - Y.z, off = Math.hypot(dx0, dz0) || 1;
    // run at one, and it starts aside
    if (a.shy <= 0 && Y.v > 2.2 && off < 1.5) { a.shy = 3; this.head(a, a.x + (dx0 / off) * 2.6 + (rnd() - 0.5) * 1.6, a.z + (dz0 / off) * 2.6 + (rnd() - 0.5) * 1.6, a.kind === "hen" ? 1.5 : 1.7); }
    let want = 0;
    if (a.state === "walk") {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      // it walks where it faces, turning as it goes; on the spot first if that is behind it
      const turn = d > 0.05 ? angDiff(Math.atan2(dx, dz), a.yaw) : 0, quick = a.kind === "hen" ? 4.5 : a.pace > 1 ? 4 : 1.7;
      a.yaw += clamp(turn * 3, -quick, quick) * dt;
      want = Math.min(a.pace, 0.12 + d * 1.4) * clamp(1.25 - Math.abs(turn) * 0.95, 0, 1);
      if (d < 0.22 || a.t <= 0) { if (a.kind === "lamb" && a.pace > 1 && rnd() < 0.6) this.head(a, a.x + (rnd() - 0.5) * 6, a.z + (rnd() - 0.5) * 6, 1.6); else this.rest(a); }
    } else if (a.state === "graze") {
      // cropping its way along: a step or two, then a mouthful more (a hen between two bouts of pecking)
      if (a.creep > 0) { a.creep -= dt; want = a.kind === "hen" ? 0.22 : 0.16; } else if (rnd() < dt * 0.22) a.creep = 0.8 + rnd() * 1.4;
    }
    if (a.rig) want *= 1 - Math.min(1, a.rig.lie * 1.5);
    a.v += (want - a.v) * Math.min(1, dt * (a.kind === "hen" ? 9 : 4)); if (a.v < 0.004) a.v = 0;
    if (a.v) {
      const x = a.x + Math.sin(a.yaw) * a.v * dt, z = a.z + Math.cos(a.yaw) * a.v * dt, P = a.pen;
      if ((a.kept && this.floor(a, x, z) === null) || (a.state !== "walk" && (x < P.x0 + 0.5 || x > P.x1 - 0.5 || z < P.z0 + 0.5 || z > P.z1 - 0.5))) { a.v = 0; a.creep = 0; if (a.state === "walk") { a.state = "look"; a.t = 1 + rnd() * 2; } }
      else { a.x = x; a.z = z; }
      // keep a little apart from the others
      for (const o of this.animals) if (o !== a) {
        const ex = o.x - a.x, ez = o.z - a.z, room = (ROOM[a.kind] + ROOM[o.kind]) / 2; if (Math.abs(ex) > room || Math.abs(ez) > room) continue;
        const e = Math.hypot(ex, ez) || 1; if (e >= room) continue;
        const nx = a.x - (ex / e) * 0.4 * dt, nz = a.z - (ez / e) * 0.4 * dt; if (!a.kept || this.floor(a, nx, nz) !== null) { a.x = nx; a.z = nz; }
      }
      a.y += ((a.kept ? this.floor(a, a.x, a.z) ?? a.y : this.heightAt(a.x, a.z)) - a.y) * Math.min(1, dt * 10);
    }
    if (a.t > 0 || a.state === "walk") return;
    const night = sky.hour < 5.5 || sky.hour > 21, r = rnd();
    if (a.state === "lie" && !(night && rnd() < 0.8)) { a.state = "look"; a.t = 2.2; return; } // (up on its feet before it goes anywhere)
    // what next: lie down (at night nearly all do), look up, or move on
    if (night ? r < 0.8 : r < (a.kind === "hen" ? 0.06 : 0.14)) { a.state = "lie"; a.t = 15 + rnd() * 25; return; }
    if (a.state === "graze" && r < 0.45) { a.state = "look"; a.t = 2 + rnd() * 3; return; }
    const m = a.mother, far = m && this.animals.includes(m) ? Math.hypot(m.x - a.x, m.z - a.z) : 0;
    if (m && far > 2.5) { this.head(a, m.x + (rnd() - 0.5) * 1.8, m.z + (rnd() - 0.5) * 1.8, far > 4 ? 1.5 : PACE.lamb); return; } // (back to its mother)
    const run = a.kind === "lamb" && !night && rnd() < 0.35, w = a.kind === "hen" ? 3 : 7;
    this.head(a, a.x + (rnd() - 0.5) * w, a.z + (rnd() - 0.5) * w, run ? 1.6 : PACE[a.kind] * (0.85 + rnd() * 0.3));
  }
  /** its feet, neck and ears for this frame */
  private stir(a: Animal, dt: number) {
    const Y = this.you, close = Math.hypot(a.x - Y.x, a.z - Y.z) < WARY;
    moveBeast(a, a.x, a.y, a.z, a.yaw, this.t, Math.min(dt, 0.1), { ground: (x, z) => (a.kept ? this.floor(a, x, z) ?? a.y : this.heightAt(x, z)), watch: close ? Y : null, scared: a.shy > 1.8 });
  }
  private drawAnimal(a: Animal, d: number) {
    this.grow(BEAST_ROOM);
    this.n = drawBeast(this.buf, this.n, a, standing(a.x, a.y, a.z, a.yaw), this.t, { lo: d > FULL, flat: d > SOFT, shorn: a.kind === "sheep" && !!this.shorn?.(a.id) });
  }

  // ── output ──
  private grow(k: number) { if (this.n + k > this.buf.length) { const b = new Float32Array(Math.ceil((this.n + k) * 1.5)); b.set(this.buf.subarray(0, this.n)); this.buf = b; } }
  /** whoever is drawn now is near enough for soft shading (farm/soft.ts) to show */
  private soft = false;
  /** which of COARSER they are drawn from (-1: in full) */
  private far = -1;
  private emit(part: Tri, f: F) {
    const tris = this.far < 0 || part.length < 1800 ? part : coarser(part, this.far), from = this.n;
    this.grow((tris.length / 6) * 7);
    const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = f.m as [number, number, number, number, number, number, number, number, number], [tx, ty, tz] = f.t, b = this.buf;
    let n = from;
    for (let i = 0; i < tris.length; i += 6, n += 7) {
      const x = tris[i]!, y = tris[i + 1]!, z = tris[i + 2]!;
      b[n] = tx + m0 * x + m3 * y + m6 * z; b[n + 1] = ty + m1 * x + m4 * y + m7 * z; b[n + 2] = tz + m2 * x + m5 * y + m8 * z;
      b[n + 3] = tris[i + 3]!; b[n + 4] = tris[i + 4]!; b[n + 5] = tris[i + 5]!; b[n + 6] = 41;
    }
    this.n = n;
    const N = this.soft ? normalsOf(tris) : undefined;
    if (N) writeSoft(N, f.m, b, from);
  }
  /** a thin line as a flat strip (a fishing line) */
  private line(a: number[], b: number[], c: RGB) {
    const o: number[] = [], w = 0.006;
    for (const [dx, dz] of [[w, 0], [0, w]]) for (const p of [[a[0]! - dx, a[1]!, a[2]! - dz], [a[0]! + dx, a[1]!, a[2]! + dz], [b[0]! + dx, b[1]!, b[2]! + dz], [a[0]! - dx, a[1]!, a[2]! - dz], [b[0]! + dx, b[1]!, b[2]! + dz], [b[0]! - dx, b[1]!, b[2]! - dz]]) o.push(p[0]!, p[1]!, p[2]!, c[0], c[1], c[2]);
    this.emit(Float32Array.from(o), { m: I3(), t: [0, 0, 0] });
  }
}
const hand0 = (f: F): V3 => { const o = mv(f.m, [0, -0.3, 0]); return [f.t[0] + o[0], f.t[1] + o[1], f.t[2] + o[2]]; };
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
