/**
 * Building pieces put up in play: where they snap to each other, where they may go, and what holds them up.
 * The pieces themselves (their shapes, prices and snap points) come from the game's layout (medieval/pieces.ts).
 *
 *  - Snapping: every piece has snap points. When you point near one that is already up, the new piece is moved so
 *    that one of its points lies on one of theirs, turned to suit (a wall on a floor's edge faces out, a roof on a
 *    wall's head slopes in). Pointed at nothing, it is set on the ground, on the game's voxel grid.
 *  - Support: a piece must reach the ground through pieces that touch. Each step up from the ground adds a little
 *    strain and each step sideways a lot, so a floor can reach only so far out before it has nothing under it.
 *    What is no longer held falls.
 *
 * No DOM here, so `npm run pieces` can check it in Node.
 */
import type { Part } from "../farm/farm-scene";
import type { DoorSpec } from "../farm/fittings";
import type { Hanging, Thing, World } from "../farm/world";
import { boxOf, insideBox, touch, type Box, type V } from "./obb";

export type Tag = "edge" | "corner" | "middle" | "rim" | "lip" | "seat" | "foot" | "head" | "end" | "capital" | "eave" | "ridge" | "post" | "beamend" | "stairfoot" | "stairhead";
/** a snap point in the piece's own space; `out`: which way is away from it (an edge's outward side, a flight's way up) */
export type Snap = { tag: Tag; p: V; out?: V };
export type PieceDef = {
  id: string; name: string; icon: string; cost: Record<string, number>;
  /** its parts (one built part, made once) */
  make(): Part[];
  snaps: Snap[];
  /** it joins like this other piece (every sort of wall) */
  like?: string;
  /** put on the ground, how high above the highest ground under it it stands (less than 0: sunk a little) */
  rest: number;
  /** how much further it may be buried than most (a footing) */
  deep?: number;
  door?: DoorSpec;
  /** turned so that its +x end is toward the rest of the building */
  turns?: "toward";
};
/** a piece where it stands: its kind, its origin, and how many quarter turns */
export type Placed = { k: string; x: number; y: number; z: number; r: number };

export type Inst = Placed & { def: PieceDef; boxes: Box[]; lo: V; hi: V;
  /** how far its hold on the ground is stretched (0 on the ground) */
  strain: number };

/** what the pieces need of the land */
export type Land = {
  ground(x: number, z: number): number;
  /** the voxel grid: a cell's edge, and where one cell starts */
  grid: { u: number; x: number; z: number };
  /** the water line: nothing is stood on the ground where it is this far under water */
  water?: number;
  /** why nothing may be built at a place (null: it may) */
  no?(x: number, z: number): string | null;
  /** is something that isn't ground there: a tree, a rock, a town's wall (pieces put up here are asked about apart) */
  taken?(x: number, y: number, z: number): boolean;
  /** whoever is building, by their feet: a wall is not put up through them */
  body?: { x: number; y: number; z: number };
};

/** how a piece is turned to join: as you have it, as theirs is, its outside the way theirs points, the other way about,
 * or so that the two points' outward ways meet */
type Way = "free" | "same" | "face" | "opposite" | "meet";
const JOINS: Partial<Record<Tag, Partial<Record<Tag, Way>>>> = {
  foot: { edge: "face", head: "same" },
  end: { end: "free" },
  post: { corner: "free", capital: "free", middle: "free" },
  seat: { head: "free", capital: "free" },
  rim: { rim: "free" },
  lip: { stairhead: "meet" },
  eave: { head: "same", eave: "same", ridge: "same" },
  ridge: { ridge: "opposite" },
  beamend: { capital: "free", beamend: "free", head: "free" },
  stairfoot: { middle: "free", edge: "free", stairhead: "same" },
  stairhead: { lip: "meet" },
};

export const quarter = (r: number) => ((r % 4) + 4) % 4;
/** turned by r quarter turns about y (the way the world places a thing turned r × 90°) */
export const turn = (p: readonly number[], r: number): V => {
  switch (quarter(r)) {
    case 0: return [p[0]!, p[1]!, p[2]!];
    case 1: return [p[2]!, p[1]!, -p[0]!];
    case 2: return [-p[0]!, p[1]!, -p[2]!];
    default: return [-p[2]!, p[1]!, p[0]!];
  }
};
const add = (a: readonly number[], b: readonly number[]): V => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const mm = (v: number) => Math.round(v * 1000) / 1000;

/** how stretched a hold may be before nothing holds: 12 pieces up, or 3 out to the side */
export const MOST_STRAIN = 3;
/** how near the ground counts as on it (m) */
const FOOT = 0.04;

/** the pieces' shapes, made once each */
export class PieceKit {
  private parts = new Map<string, Part[]>();
  private frames = new Map<string, { boxes: Box[]; mid: V; lo: V; hi: V }>();
  constructor(readonly defs: readonly PieceDef[]) {}
  get(k: string) { return this.defs.find((d) => d.id === k); }
  part(k: string): Part {
    let p = this.parts.get(k);
    if (!p) { this.parts.set(k, (p = this.get(k)!.make())); p[0]!.smooth = true; } // (a thing of its own, that breaks like voxels)
    return p[0]!;
  }
  snaps(d: PieceDef) { return d.like ? this.get(d.like)!.snaps : d.snaps; }
  /** its boxes in its own space, and their bounds */
  frame(k: string) {
    let f = this.frames.get(k);
    if (!f) {
      const boxes = this.part(k).vol!.map((s) => boxOf([...s.c] as V, [[...s.a] as V, [...s.b] as V, [...s.n] as V], [...s.h] as V));
      const lo = [0, 1, 2].map((a) => Math.min(...boxes.map((b) => b.lo[a]!))) as V, hi = [0, 1, 2].map((a) => Math.max(...boxes.map((b) => b.hi[a]!))) as V;
      this.frames.set(k, (f = { boxes, lo, hi, mid: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2] }));
    }
    return f;
  }
  /** a piece stood where it goes */
  inst(p: Placed): Inst {
    const f = this.frame(p.k), o: V = [p.x, p.y, p.z];
    const boxes = f.boxes.map((b) => boxOf(add(o, turn(b.c, p.r)), [turn(b.u[0], p.r), turn(b.u[1], p.r), turn(b.u[2], p.r)], b.h));
    const lo = [0, 1, 2].map((a) => Math.min(...boxes.map((b) => b.lo[a]!))) as V, hi = [0, 1, 2].map((a) => Math.max(...boxes.map((b) => b.hi[a]!))) as V;
    return { k: p.k, x: p.x, y: p.y, z: p.z, r: quarter(p.r), def: this.get(p.k)!, boxes, lo, hi, strain: Infinity };
  }
}

const near = (a: Inst, b: { lo: V; hi: V }, m: number) => a.lo[0] <= b.hi[0] + m && a.hi[0] >= b.lo[0] - m && a.lo[1] <= b.hi[1] + m && a.hi[1] >= b.lo[1] - m && a.lo[2] <= b.hi[2] + m && a.hi[2] >= b.lo[2] - m;
/** do any of their pieces meet? */
export const joined = (a: Inst, b: Inst) => near(a, b, 0.02) && a.boxes.some((p) => b.boxes.some((q) => touch(p, q, 0.02)));

/** does any of it reach the ground */
export function onGround(i: Inst, ground: Land["ground"]) {
  return i.boxes.some((b) => {
    if (b.lo[1] > i.lo[1] + 0.3) return false;
    for (let n = 0; n < 9; n++) {
      const s = n === 8 ? [0, 0, 0] : [n & 1 ? 1 : -1, n & 2 ? 1 : -1, n & 4 ? 1 : -1];
      const p = [0, 1, 2].map((k) => b.c[k]! + b.u[0][k]! * b.h[0] * s[0]! + b.u[1][k]! * b.h[1] * s[1]! + b.u[2][k]! * b.h[2] * s[2]!);
      if ((n === 8 ? b.lo[1] : p[1]!) <= ground(p[0]!, p[2]!) + FOOT) return true;
    }
    return false;
  });
}

/** what it adds to the strain to be held by `by` */
const cost = (by: Inst, i: Inst) => {
  const slack = Math.min(0.45, (by.hi[1] - by.lo[1]) / 2); // (a floor beside a floor is not on top of it)
  return i.lo[1] >= by.hi[1] - slack ? 0.25 : i.hi[1] <= by.lo[1] + slack ? 1.5 : 1;
};
/** the strain a new piece would be under among these */
export function strainAmong(i: Inst, others: readonly Inst[], ground: Land["ground"]) {
  if (onGround(i, ground)) return 0;
  let best = Infinity;
  for (const o of others) { const s = o.strain + cost(o, i); if (s < best && joined(o, i)) best = s; }
  return best;
}
/** work every piece's strain out afresh, from the ground up; what is left over MOST_STRAIN is returned: it falls */
export function settle(all: Inst[], ground: Land["ground"]): Inst[] {
  const todo = new Set(all);
  for (const i of all) i.strain = onGround(i, ground) ? 0 : Infinity;
  while (todo.size) {
    let low: Inst | null = null;
    for (const i of todo) if (!low || i.strain < low.strain) low = i;
    todo.delete(low!);
    if (low!.strain > MOST_STRAIN) break;
    for (const o of todo) { const s = low!.strain + cost(low!, o); if (s < o.strain && joined(low!, o)) o.strain = s; }
  }
  return all.filter((i) => i.strain > MOST_STRAIN);
}

/** how much of `i` is inside something already there (0..1), by volume, sampled */
export function overlap(i: Inst, others: readonly Inst[]) {
  const close = others.filter((o) => near(o, i, 0));
  if (!close.length) return 0;
  let all = 0, in_ = 0;
  for (const b of i.boxes) {
    const v = Math.max(1e-4, b.h[0] * b.h[1] * b.h[2]);
    for (let n = 0; n < 8; n++) {
      const p = [0, 1, 2].map((k) => b.c[k]! + b.u[0][k]! * b.h[0] * (n & 1 ? 0.5 : -0.5) + b.u[1][k]! * b.h[1] * (n & 2 ? 0.5 : -0.5) + b.u[2][k]! * b.h[2] * (n & 4 ? 0.5 : -0.5)) as V;
      all += v;
      if (close.some((o) => o.boxes.some((q) => insideBox(p, q, -0.005)))) in_ += v;
    }
  }
  return in_ / all;
}

/** the most one may share with what is there (corners cross, roofs meet at the ridge) */
const MOST_SHARED = 0.3;
/** the same kind of thing in the same place (any wall counts as a wall) */
const same = (a: Placed & { def: PieceDef }, b: Placed & { def: PieceDef }) =>
  (a.def.like ?? a.def.id) === (b.def.like ?? b.def.id) && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.15 && ((a.r - b.r) % 2 === 0);

/** why a piece can't go there (null: it can), and the strain it would be under */
export function check(i: Inst, all: readonly Inst[], land: Land): { why: string | null; strain: number } {
  const no = (why: string) => ({ why, strain: Infinity });
  if (all.some((o) => same(o, i)) || overlap(i, all) > MOST_SHARED) return no("Something is there already");
  const where = land.no?.(i.x, i.z); if (where) return no(where);
  if (land.taken) {
    let n = 0, hit = 0;
    for (const b of i.boxes) {
      const p = b.c, g = land.ground(p[0], p[2]);
      if (p[1] < g + 0.25) continue; // (what is in the ground is in nothing's way)
      n++;
      if (land.taken(p[0], p[1], p[2]) && !all.some((o) => o.boxes.some((q) => insideBox(p, q, 0.25)))) hit++;
    }
    if (hit > n * 0.12) return no("Something is in the way");
  }
  const f = land.body;
  if (f && [0.5, 1, 1.5].some((h) => i.boxes.some((b) => insideBox([f.x, f.y + h, f.z], b, 0.2)))) return no("You're standing there");
  const deep = (i.def.deep ?? 0) + 0.6;
  for (const b of i.boxes) {
    if (b.lo[1] > i.lo[1] + 0.3) continue;
    for (let n = 0; n < 4; n++) {
      const x = b.c[0] + (b.u[0][0] * b.h[0] * (n & 1 ? 1 : -1)) + (b.u[2][0] * b.h[2] * (n & 2 ? 1 : -1)), z = b.c[2] + (b.u[0][2] * b.h[0] * (n & 1 ? 1 : -1)) + (b.u[2][2] * b.h[2] * (n & 2 ? 1 : -1));
      if (land.ground(x, z) - b.lo[1] > deep) return no("The ground is higher there");
    }
  }
  const strain = strainAmong(i, all, land.ground);
  if (strain === 0 && land.water !== undefined && land.ground(i.x, i.z) < land.water - (i.def.deep ? 0.9 : 0.25)) return no("It is too deep in the water here");
  if (strain > MOST_STRAIN) return no(strain === Infinity ? "Nothing would hold it up there" : "Too far from anything that holds it: put a post or a wall under it");
  return { why: null, strain };
}

/** where you point: the spot, the way the surface there faces, and whether it is a piece */
export type Aim = { p: V; n: V; onPiece: boolean };

/** where a piece would stand pointed at bare ground or a face, with no snapping: on the voxel grid */
export function freeSpot(kit: PieceKit, k: string, r: number, aim: Aim, land: Land): Placed {
  const f = kit.frame(k), d = kit.get(k)!, mid = turn(f.mid, r), g = land.grid;
  const hx = (f.hi[0] - f.lo[0]) / 2, hz = (f.hi[2] - f.lo[2]) / 2, hw = turn([hx, 0, hz], r);
  // (off a side face, stand beside it; its middle goes to the spot)
  let x = aim.p[0] - mid[0] + aim.n[0] * Math.abs(hw[0]), z = aim.p[2] - mid[2] + aim.n[2] * Math.abs(hw[2]);
  const q = (v: number, o: number) => o + Math.round((v - o) / g.u) * g.u;
  x = q(x, g.x); z = q(z, g.z);
  let y: number;
  if (aim.onPiece) y = aim.n[1] > 0.5 ? aim.p[1] : Math.max(land.ground(x, z) + d.rest, aim.p[1] - (f.hi[1] - f.lo[1]) / 2);
  else {
    let top = -Infinity;
    for (const [a, b] of [[f.lo[0], f.lo[2]], [f.hi[0], f.lo[2]], [f.lo[0], f.hi[2]], [f.hi[0], f.hi[2]], [f.mid[0], f.mid[2]]]) { const c = turn([a!, 0, b!], r); top = Math.max(top, land.ground(x + c[0], z + c[2])); }
    y = top + d.rest;
  }
  return { k, x: mm(x), y: mm(y), z: mm(z), r: quarter(r) };
}

/**
 * Where the piece would go when you point at `aim`, turned `r`: the best snap onto what is near, or the free spot.
 * `why` is why it can't go there.
 */
export function place(kit: PieceKit, k: string, r: number, aim: Aim, all: readonly Inst[], land: Land): { at: Inst; why: string | null; strain: number; snapped: boolean } {
  const d = kit.get(k)!, free = kit.inst(freeSpot(kit, k, r, aim, land));
  const mid = (i: Inst): V => [(i.lo[0] + i.hi[0]) / 2, (i.lo[1] + i.hi[1]) / 2, (i.lo[2] + i.hi[2]) / 2];
  const F = mid(free), P = aim.p;
  const around = all.filter((o) => dist(mid(o), P) < 5);
  const centre: V | null = around.length ? ([0, 1, 2].map((a) => around.reduce((s, o) => s + mid(o)[a]!, 0) / around.length) as V) : null;
  const flip = quarter(r) >= 2 ? 2 : 0;
  const found: { score: number; p: Placed }[] = [];
  for (const o of around) for (const t of kit.snaps(o.def)) {
    const T = add([o.x, o.y, o.z], turn(t.p, o.r));
    const off = dist(T, P);
    if (off > 1.8) continue;
    for (const m of kit.snaps(d)) {
      let way = JOINS[m.tag]?.[t.tag]; if (!way) continue;
      if (d.turns === "toward" && m.tag === "foot") way = "same";
      const out = t.out ? turn(t.out, o.r) : null;
      let rs: number[];
      if (way === "free") rs = [r];
      else if (way === "same") rs = [o.r + flip];
      else if (way === "opposite") rs = [o.r + 2];
      else if (way === "face") rs = [0, 1, 2, 3].filter((q) => { const z = turn([0, 0, 1], q); return z[0] * out![0] + z[2] * out![2] > 0.9; }).map((q) => q + flip);
      else rs = [0, 1, 2, 3].filter((q) => { const w = turn(m.out!, q); return w[0] * out![0] + w[2] * out![2] < -0.9; });
      // (half a gable rises toward the middle of the building; turning flips it)
      if (d.turns === "toward" && centre) { const x = turn([1, 0, 0], o.r), toward = x[0] * (centre[0] - T[0]) + x[2] * (centre[2] - T[2]) >= 0 ? o.r : o.r + 2; rs = [toward + flip]; }
      for (const q of rs) {
        const w = turn(m.p, q), p: Placed = { k, x: mm(T[0] - w[0]), y: mm(T[1] - w[1]), z: mm(T[2] - w[2]), r: quarter(q) };
        const f = kit.frame(k), c = add([p.x, p.y, p.z], turn(f.mid, q));
        let score = off + 0.45 * dist(c, F);
        // (where two sides would do, as over a wall's head, the side the rest of the building is on)
        if (centre && (m.tag === "seat" || m.tag === "eave" || m.tag === "beamend")) score += 0.2 * Math.hypot(c[0] - centre[0], c[2] - centre[2]);
        found.push({ score, p });
      }
    }
  }
  found.sort((a, b) => a.score - b.score);
  let first: { at: Inst; why: string | null; strain: number; snapped: boolean } | null = null;
  const seen = new Set<string>();
  for (const c of found) {
    const key = `${c.p.x},${c.p.y},${c.p.z},${c.p.r}`; if (seen.has(key)) continue; seen.add(key);
    const at = kit.inst(c.p), res = check(at, all, land), got = { at, ...res, snapped: true };
    if (!res.why) return got;
    first ??= got;
    if (seen.size > 24) break;
  }
  const res = check(free, all, land);
  return !res.why || !first ? { at: free, ...res, snapped: false } : first;
}

/** the doors of the pieces that have one, for the world to hang (World.hang) */
export function hangings(all: readonly Inst[]): Hanging[] {
  return all.filter((i) => i.def.door).map((i) => ({ key: `piece:${i.x},${i.y},${i.z},${i.r}`, doors: [i.def.door!], at: { x: i.x, y: i.y, z: i.z, yaw: (i.r * Math.PI) / 2 } }));
}

/** the pieces that are up: kept, stood in the world, and let fall when what holds them goes */
export class Pieces {
  all: Inst[] = [];
  /** turns over when the doors among them change (the game hangs them again) */
  v = 0;
  private world: World | null = null;
  private things = new Map<Inst, Thing>();
  private seen = new Map<Inst, number>();
  private wait = 0;
  constructor(readonly kit: PieceKit, readonly land: () => Land, private key: string | null) { this.load(); }

  private load() {
    if (!this.key) return;
    try {
      for (const [k, x, y, z, r] of (JSON.parse(localStorage.getItem(this.key) ?? "[]") ?? []) as [string, number, number, number, number][])
        if (this.kit.get(k) && [x, y, z, r].every(isFinite)) this.all.push(this.kit.inst({ k, x, y, z, r }));
    } catch { /* nothing built yet */ }
  }
  save() {
    if (!this.key) return;
    try { localStorage.setItem(this.key, JSON.stringify(this.all.map((i) => [i.k, i.x, i.y, i.z, i.r]))); } catch { /* private mode */ }
  }
  /** stand everything in this world (when the game starts, and if the world is made again) */
  attach(world: World) {
    if (this.world === world) return;
    this.world = world; this.things.clear(); this.seen.clear();
    // (what holds what is worked out afresh: nothing is let fall on loading, the land may not be all there)
    settle(this.all, this.land().ground);
    for (const i of this.all) this.stand(i);
    this.v++;
  }
  private stand(i: Inst) {
    if (!this.world) return;
    const t = this.world.add(`piece-${i.k}`, this.kit.part(i.k), { x: i.x, y: i.y, z: i.z, yaw: (i.r * Math.PI) / 2 });
    this.things.set(i, t); this.seen.set(i, t.brk.blows);
    if (i.def.door) this.v++;
  }
  /** the piece that stands as `p` says */
  find(p: Placed) { return this.all.find((i) => i.k === p.k && Math.abs(i.x - p.x) + Math.abs(i.y - p.y) + Math.abs(i.z - p.z) < 0.02 && i.r === quarter(p.r)) ?? null; }
  /** put one up (null: it can't go there) */
  add(p: Placed): Inst | null {
    if (!this.kit.get(p.k)) return null;
    const i = this.kit.inst(p), res = check(i, this.all, this.land());
    if (res.why) return null;
    i.strain = res.strain; this.all.push(i); this.stand(i);
    // (a new piece may give others a shorter way to the ground)
    settle(this.all, this.land().ground);
    this.save();
    return i;
  }
  /** take one out of the list and the world; `fall`: its stuff drops where it was */
  private drop(i: Inst, fall: boolean) {
    this.all = this.all.filter((o) => o !== i);
    const t = this.things.get(i); this.things.delete(i); this.seen.delete(i);
    if (i.def.door) this.v++;
    if (!t || !this.world) return;
    if (fall && t.home && t.brk.pieces.length) {
      const had = new Set(this.world.flying.bits), sm = t.brk.shell.smin;
      this.world.flying.drop(t.brk.pieces, t.at, Math.max(0.3, 4 * sm), 1.1, [], t.brk.shell);
      // (what falls of your own building is not gathered again: its price comes back to you)
      for (const b of this.world.flying.bits) if (!had.has(b)) { b.src = "Planks"; b.amt = 0; }
    }
    this.world.remove(t);
  }
  /** take one down: it is gone, and what only it was holding falls (returned) */
  take(i: Inst): Inst[] {
    if (!this.all.includes(i)) return [];
    this.drop(i, false);
    const fallen = this.collapse();
    this.save();
    return fallen;
  }
  private collapse() {
    const fallen = settle(this.all, this.land().ground);
    // (from the top down, so each is still there to be seen falling)
    for (const i of fallen.sort((a, b) => b.lo[1] - a.lo[1])) this.drop(i, true);
    return fallen;
  }
  /** where a piece of kind `k` turned `r` would go, pointed at `aim` (see `place`) */
  aim(k: string, r: number, aim: Aim) { return place(this.kit, k, r, aim, this.all, this.land()); }
  /** the piece a point is in (or nearest, within `m`) */
  at(p: readonly number[], m = 0.2): Inst | null {
    let best: Inst | null = null, by = m;
    for (const i of this.all) {
      if (i.lo.some((v, a) => p[a]! < v - m || p[a]! > i.hi[a]! + m)) continue;
      for (const b of i.boxes) {
        const d = [p[0]! - b.c[0], p[1]! - b.c[1], p[2]! - b.c[2]];
        const off = Math.hypot(...b.u.map((u, k) => Math.max(0, Math.abs(d[0]! * u[0] + d[1]! * u[1] + d[2]! * u[2]) - b.h[k]!)));
        if (off < by) { by = off; best = i; }
      }
    }
    return best;
  }
  /**
   * Now and then: pieces that tools have broken to nothing are struck off, and what they alone held falls.
   * Returns what fell with nothing done to it (their price comes back) once something has.
   */
  check(dt: number): Inst[] {
    if ((this.wait -= dt) > 0 || !this.world) return [];
    this.wait = 0.4;
    const broken: Inst[] = [];
    for (const [i, t] of this.things) {
      if (t.brk.blows === this.seen.get(i)) continue;
      this.seen.set(i, t.brk.blows);
      // (less than a fifth of it left: it is rubble, not a wall)
      if (t.brk.pieces.length < Math.max(1, t.brk.shell.pieces.length * 0.2)) broken.push(i);
    }
    if (!broken.length) return [];
    for (const i of broken) this.drop(i, true);
    const fallen = this.collapse();
    this.save();
    return fallen;
  }
}
