/**
 * Storage you can pick up: wooden crates for produce, barrels for fish, terracotta jars for olive oil.
 *
 * Each container is a thing in the world (drawn by the game, since it moves) with what is inside it. Walk up to
 * one to Open it (move things between it and your bag) or Pick it up; carry it in both arms (no running, no tools)
 * and Put it down in front of you: on the ground, on a quay, or stacked on another container. A container with
 * another one on top has to wait until the top one is lifted off.
 *
 * Boats take carried containers as cargo: the game offers a carried box to a boat (`boat.stow`, the trade
 * thread's hold) before it is set down, and a box the boat takes leaves the world (`remove`); `add` puts one back.
 * Everything is kept in localStorage between visits.
 */
import { CROP_THINGS } from "./crops";
import { setting } from "./setting";
import type { World } from "../farm/world";
import { crate, barrel, jar, chest, shelves, SHELF_CRATES, crateFill, BOX_SIZE, type BoxKind } from "./props";
import { put } from "./models";
import { dishOf } from "./cook";
import { isParcel } from "./parcels";

const SAVE = `${setting.save}island-stores-1`;

export type Box = { id: number; kind: BoxKind; x: number; y: number; z: number; yaw: number; items: Record<string, number>;
  /** how old each kind of fresh food in it is (game/pantry.ts) */
  ages?: Record<string, number>;
  /** the town work it belongs to (game/errands.ts) */
  tag?: string };
/**
 * Where a container stands when an island is first visited. Every crate and barrel on an island's quays, by its
 * doors and in its kitchens is one of these (a scene never draws a still one of its own), so all of them can be
 * opened and carried. `legacy`: one of the first few (the kitchen's and the press's), which older saves already have.
 */
export type BoxSpot = Omit<Box, "id" | "items" | "ages"> & { items?: Record<string, number>; legacy?: boolean };
const spotKey = (s: BoxSpot) => `${s.kind}@${s.x.toFixed(1)},${s.z.toFixed(1)},${s.y.toFixed(1)}`;

type At = { x: number; y: number; z: number; yaw: number };
/** containers of one kind standing at scene placements (feet at the placement's height) */
export const spotsAt = (kind: BoxKind, at: readonly At[]): BoxSpot[] => at.map((p) => ({ kind, x: p.x, y: p.y, z: p.z, yaw: p.yaw }));
/**
 * Containers set out round a placement: each at (x, z) in the placement's own space, `up` boxes high on a stack
 * (stacked ones sit on the top of the one below), turned by `a` more (the scene kinds' rotation: models.ts `put`).
 */
export function spotsAround(at: At, list: readonly { kind: BoxKind; x: number; z: number; up?: number; a?: number }[]): BoxSpot[] {
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  return list.map((l) => ({ kind: l.kind, x: at.x + l.x * c + l.z * s, y: at.y + (l.up ?? 0) * BOX_SIZE[l.kind].h, z: at.z - l.x * s + l.z * c, yaw: at.yaw + (l.a ?? 0) }));
}

/** what each kind is called and holds, and how much */
export const HOLDS: Record<BoxKind, { name: string; icon: string; cap: number; takes: string[] }> = {
  crate: { name: "Crate", icon: "📦", cap: 24, takes: [...CROP_THINGS, "Vegetable stew", "Pumpkin soup", "Strawberry jam", "Sauerkraut", "Olives", "Flour", "Bread", "Pizza", "Dried fish", "Smoked fish", "Smoked tuna", "Smoked cheese", "Honey", "Honey cake", "Sun-dried tomatoes", "Dried herbs",
    "Salt", "Compost", "Jar of sardines", "Jar of tuna", "Passata", "Pickled onions",
    "Apple", "Cherries", "Peach", "Orange", "Lemon", "Coconut", "Blueberries",
    "Fish stew", "Grilled fish", "Fried fish", "Seafood stew", "Grilled octopus", "Fried squid", "Boiled crab", "Spoiled food", "Flowers", "Egg", "Milk", "Wool", "Goat's cheese", "Omelette", "Grapes", "Wine"] },
  barrel: { name: "Barrel", icon: "🛢️", cap: 12, takes: ["Fish", "Crab", "Squid", "Octopus", "Lobster", "Tuna", "Swordfish", "Salt"] },
  jar: { name: "Oil jar", icon: "🏺", cap: 6, takes: ["Olive oil"] },
  chest: { name: "Chest", icon: "🧰", cap: 60, takes: [] }, // (anything too: a home for what the backpack has no room for)
  store: { name: "Store", icon: "🧺", cap: 120, takes: [] }, // (anything: see `takes`; it grows with your home: Stores.storeCap)
};
/** the home store's id (there is one, the same for everyone in the household) */
export const STORE_ID = 0;
/** does a kind of box take a thing: what it lists, and in a crate any dish of your own (game/cook.ts) and what a delivery job sends (game/parcels.ts); the store and a chest take anything */
export const takes = (kind: BoxKind, k: string) => kind === "store" || kind === "chest" || HOLDS[kind].takes.includes(k) || (kind === "crate" && (!!dishOf(k) || isParcel(k)));
/** a barrel filled with drinking water (The Realm: game/survival.ts) holds nothing else, and the water never goes in the bag */
export const WATER = "Water";
export const accepts = (b: Pick<Box, "kind" | "items">, k: string) => takes(b.kind, k) && !b.items[WATER];
export const count = (b: Box) => Object.values(b.items).reduce((a, n) => a + n, 0);

const MODEL: Record<BoxKind, number[]> = { crate: crate(), barrel: barrel(), jar: jar(), store: shelves(), chest: chest() };

/** where the character's arms hold each kind (character space: hands at ±x, height y, forward z), and the box's foot */
export function carryPose(kind: BoxKind) {
  const s = BOX_SIZE[kind], foot = kind === "barrel" ? 0.62 : kind === "jar" ? 0.7 : 0.82, fwd = 0.2 + s.hd;
  return { foot, fwd, hands: { x: s.hw + 0.01, y: foot + Math.min(0.3, s.h * 0.5), z: -fwd } };
}

/** a store box this far down has no shelves to draw */
const UNSEEN = -100;
/** what the crates on the store's shelves show: the stock poured into them one after another */
function shelfFill(items: Record<string, number>, cap: number) {
  const each = cap / SHELF_CRATES.length, out: number[] = [], left = Object.entries(items).map(([k, n]) => [k, n] as [string, number]);
  for (const [x, y, z] of SHELF_CRATES) {
    const here: Record<string, number> = {}; let room = each;
    while (room > 0 && left.length) { const l = left[0]!, n = Math.min(room, l[1]); here[l[0]] = n; room -= n; if ((l[1] -= n) <= 0) left.shift(); }
    const t = crateFill(here, each); for (let i = 0; i < t.length; i += 6) out.push(t[i]! + x, t[i + 1]! + y, t[i + 2]! + z, t[i + 3]!, t[i + 4]!, t[i + 5]!);
  }
  return out;
}

export class Stores {
  boxes: Box[] = [];
  carried: Box | null = null;
  /** the still boxes' mesh, rebuilt when one moves or its contents change */
  mesh = new Float32Array(0); v = 0;
  private dirty = true;
  private fills = new Map<number, { key: string; tris: number[] }>();
  private nextId = 1;
  /** this device's seat online: each numbers its own new boxes, so no two are the same */
  seat = 0;
  private key: string;
  /** the spots whose box has been put in the world already (a box moved or shipped away isn't put back) */
  private placed = new Set<string>();

  constructor(start: BoxSpot[], isle = "home") {
    this.key = `${SAVE}:${isle}`;
    const old = this.load();
    // a save from before every crate and barrel could be carried has only the first few: add the rest once
    if (old === "legacy") for (const s of start) if (s.legacy) this.placed.add(spotKey(s));
    for (const s of start) {
      const k = spotKey(s);
      if (this.placed.has(k)) continue;
      this.placed.add(k);
      const { legacy: _l, items, ...at } = s;
      this.boxes.push({ ...at, id: this.nextId++, items: { ...(items ?? {}) } });
    }
  }

  /**
   * Boxes lying outside a section of an island (a save from when the largest island was one place): the full ones
   * are stood by the spawn, where you can reach them, the empty ones let go.
   */
  gather(w: { x0: number; z0: number; x1: number; z1: number }, to: { x: number; z: number }, ground: (x: number, z: number) => number) {
    const out = this.boxes.filter((b) => b.x < w.x0 - 1 || b.x > w.x1 + 1 || b.z < w.z0 - 1 || b.z > w.z1 + 1);
    if (!out.length) return;
    this.boxes = this.boxes.filter((b) => !out.includes(b));
    out.filter((b) => count(b) > 0).forEach((b, i) => { b.x = to.x + 1.6 + Math.floor(i / 6) * 1.1; b.z = to.z - 2.5 + (i % 6) * 1.0; b.y = ground(b.x, b.z); b.yaw = 0; this.boxes.push(b); });
    this.dirty = true;
  }

  // ── the home store: the shelves in the shed (game/estate.ts), a box that stays put ──
  storeCap = HOLDS.store.cap;
  get home() { return this.boxes.find((b) => b.id === STORE_ID) ?? null; }
  /** there is a store holding `cap`: its shelves at `at`, or none to be seen (a cellar without a shed: null) */
  keepHome(cap: number, at: At | null) {
    this.storeCap = cap;
    const to = at ?? { x: -1000, y: UNSEEN, z: 0, yaw: 0 }, b = this.home;
    if (!b) { this.boxes.push({ id: STORE_ID, kind: "store", items: {}, ...to }); this.dirty = true; return; }
    if (b.x !== to.x || b.y !== to.y || b.z !== to.z || b.yaw !== to.yaw) { Object.assign(b, to); this.dirty = true; }
  }

  // ── where things are ──
  private top(b: Box) { return b.y + BOX_SIZE[b.kind].h; }
  /** does (x, z) stand on box b's top */
  private over(b: Box, x: number, z: number, m = 0) {
    const s = BOX_SIZE[b.kind], c = Math.cos(b.yaw), sn = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z;
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    return Math.abs(lx) < s.hw + m && Math.abs(lz) < s.hd + m;
  }
  /**
   * The top of a still box at (x, z) when height y is inside it, else null: boxes are solid to the walker (you
   * walk round a barrel, step up onto a crate; game/deck.ts).
   */
  topAt(x: number, y: number, z: number) {
    for (const b of this.boxes) {
      if (b === this.carried || y < b.y || y >= this.top(b) || Math.abs(b.x - x) > 0.8 || Math.abs(b.z - z) > 0.8) continue;
      if (this.over(b, x, z)) return this.top(b);
    }
    return null;
  }
  /** the boxes sitting on b */
  onTop(b: Box) { return this.boxes.filter((o) => o !== b && o !== this.carried && Math.abs(o.y - this.top(b)) < 0.03 && this.over(b, o.x, o.z)); }

  /** the box within reach of a player at (x, y, z), nearest first; the top of a stack wins */
  near(x: number, y: number, z: number, reach = 1.4) {
    let best: Box | null = null, bd = reach;
    for (const b of this.boxes) {
      if (b === this.carried || b.kind === "store" || b.y > y + 1.8 || this.top(b) < y - 0.6) continue;
      const d = Math.hypot(b.x - x, b.z - z) - BOX_SIZE[b.kind].hw - (b.y - y) * 0.05;
      if (d < bd) { bd = d; best = b; }
    }
    while (best && this.onTop(best).length) best = this.onTop(best)[0]!;
    return best;
  }
  /** the box a tap points at (a ray from the eye), within 5 m */
  under(eye: number[], d: number[]) {
    let best: Box | null = null, bt = 5;
    for (const b of this.boxes) {
      if (b === this.carried || b.kind === "store") continue;
      const s = BOX_SIZE[b.kind], c = Math.cos(b.yaw), sn = Math.sin(b.yaw);
      // the ray in the box's own space, against its bounding box
      const ox = eye[0]! - b.x, oz = eye[2]! - b.z, o = [ox * c - oz * sn, eye[1]! - b.y, ox * sn + oz * c], v = [d[0]! * c - d[2]! * sn, d[1]!, d[0]! * sn + d[2]! * c];
      const lo = [-s.hw, 0, -s.hd], hi = [s.hw, s.h, s.hd];
      let t0 = 0, t1 = bt;
      for (let k = 0; k < 3; k++) {
        if (Math.abs(v[k]!) < 1e-9) { if (o[k]! < lo[k]! || o[k]! > hi[k]!) { t0 = Infinity; break; } continue; }
        let a = (lo[k]! - o[k]!) / v[k]!, e = (hi[k]! - o[k]!) / v[k]!; if (a > e) [a, e] = [e, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, e);
      }
      if (t0 <= t1 && t0 < bt) { bt = t0; best = b; }
    }
    return best;
  }

  // ── carrying ──
  /** lift a box (not one with another on top) */
  lift(b: Box) {
    if (this.carried || b.kind === "store" || this.onTop(b).length) return false;
    this.carried = b; this.dirty = true;
    return true;
  }
  /**
   * Where a box set down in front of the player would rest: on another box's top, or on whatever is solid below
   * (the ground, a quay, a floor). Null when there is nothing to stand it on (deep water, a cliff's edge).
   */
  restAt(world: World, x: number, z: number, feetY: number, waterY: number): number | null {
    let y: number | null = null;
    for (const o of this.boxes) if (o !== this.carried && this.over(o, x, z, 0.05) && this.top(o) <= feetY + 1.3 && (y === null || this.top(o) > y)) y = this.top(o);
    if (y !== null) return y;
    for (let h = feetY + 0.6; h > feetY - 2.5; h -= 0.05) if (world.solid(x, h, z)) {
      let lo = h, hi = h + 0.05; // the solid cell's top, to a centimetre
      for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (world.solid(x, m, z)) lo = m; else hi = m; }
      return lo < waterY - 0.4 ? null : lo;
    }
    return null;
  }
  /** set the carried box down at (x, y, z) facing yaw */
  drop(x: number, y: number, z: number, yaw: number) {
    const b = this.carried; if (!b) return null;
    Object.assign(b, { x, y, z, yaw }); this.carried = null; this.dirty = true;
    return b;
  }
  /** take a box out of the world (stowed aboard a boat), or put one in */
  remove(b: Box) { this.boxes = this.boxes.filter((o) => o !== b); if (this.carried === b) this.carried = null; this.dirty = true; }
  add(b: Omit<Box, "id"> & { id?: number }) { let id = b.id ?? this.nextId; if (b.id === undefined) while (id % 4 !== this.seat % 4) id++; const n = { ...b, id }; this.nextId = Math.max(this.nextId, n.id + 1); this.boxes.push(n); this.dirty = true; return n; }

  /** something inside changed by itself (food went off): redraw and keep it */
  touch() { this.dirty = true; }
  // ── what is inside ──
  cap(b: Box) { return b.kind === "store" ? this.storeCap : HOLDS[b.kind].cap; }
  room(b: Box) { return this.cap(b) - count(b); }
  /** move up to n of k from the bag into the box; returns how many went in */
  store(b: Box, bag: Record<string, number>, k: string, n = Infinity) {
    if (!accepts(b, k)) return 0;
    const m = Math.min(Math.floor(bag[k] ?? 0), this.room(b), n);
    if (m <= 0) return 0;
    bag[k] = (bag[k] ?? 0) - m; if (bag[k]! < 1e-6) delete bag[k];
    b.items[k] = (b.items[k] ?? 0) + m; this.dirty = true;
    return m;
  }
  /** move up to n of k from the box into the bag */
  take(b: Box, bag: Record<string, number>, k: string, n = Infinity) {
    const m = Math.min(b.items[k] ?? 0, n);
    if (m <= 0) return 0;
    b.items[k]! -= m; if (b.items[k]! <= 0) delete b.items[k];
    bag[k] = (bag[k] ?? 0) + m; this.dirty = true;
    return m;
  }

  // ── drawing ──
  private draw(b: Box, x: number, y: number, z: number, yaw: number, out: number[]) {
    if (y <= UNSEEN) return;
    put(MODEL[b.kind], x, y, z, yaw, out);
    if (b.kind !== "crate" && b.kind !== "store") return;
    const key = JSON.stringify(b.items) + (b.kind === "store" ? this.storeCap : "");
    let f = this.fills.get(b.id);
    if (!f || f.key !== key) { f = { key, tris: b.kind === "store" ? shelfFill(b.items, this.storeCap) : crateFill(b.items, HOLDS.crate.cap) }; this.fills.set(b.id, f); }
    put(f.tris, x, y, z, yaw, out);
  }
  /** rebuild the still boxes' mesh if anything changed */
  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const out: number[] = [];
    for (const b of this.boxes) if (b !== this.carried) this.draw(b, b.x, b.y, b.z, b.yaw, out);
    this.mesh = new Float32Array(out); this.v++;
  }
  /** the carried box, in the arms of a character standing at (x, y, z) facing yaw (the walker's: forward is (−sin, −cos)) */
  carriedMesh(out: number[], x: number, y: number, z: number, yaw: number) {
    const b = this.carried; if (!b) return;
    const p = carryPose(b.kind), s = Math.sin(yaw), c = Math.cos(yaw);
    this.draw(b, x - s * p.fwd, y + p.foot, z - c * p.fwd, yaw, out);
  }

  /** a kind of box with what is in it, feet on y = 0 (the preview of where it would go) */
  model(b: Box) { const out: number[] = []; this.draw(b, 0, 0, 0, 0, out); const t: number[] = []; for (let i = 0; i < out.length; i += 7) t.push(...out.slice(i, i + 6)); return t; }
  /** a box in someone else's arms (a friend online), drawn where their character stands */
  heldMesh(out: number[], b: Box, x: number, y: number, z: number, yaw: number) {
    const p = carryPose(b.kind), s = Math.sin(yaw), c = Math.cos(yaw);
    this.draw(b, x - s * p.fwd, y + p.foot, z - c * p.fwd, yaw, out);
  }
  /** a box as a friend online left it: moved, filled or emptied (added if it is new here) */
  upsert(w: { id: number; kind: Box["kind"]; x: number; y: number; z: number; yaw: number; items: Record<string, number>; tag?: string }) {
    const b = this.boxes.find((o) => o.id === w.id);
    if (b) { Object.assign(b, { x: w.x, y: w.y, z: w.z, yaw: w.yaw, items: { ...w.items }, ...(w.tag ? { tag: w.tag } : {}) }); this.dirty = true; return b; }
    return this.add({ ...w, items: { ...w.items } });
  }
  // ── saving ──
  /** (`aboard`: the one in your arms is on a boat with you, and kept with her cargo) */
  save(aboard = false) { try { localStorage.setItem(this.key, JSON.stringify({ boxes: aboard ? this.boxes.filter((b) => b !== this.carried) : this.boxes, carried: aboard ? null : this.carried?.id ?? null, placed: [...this.placed] })); } catch { /* private mode */ } }
  /** "legacy": a save from before the scenes' crates and barrels were boxes (it has no list of placed spots) */
  private load(): false | true | "legacy" {
    try {
      let raw = localStorage.getItem(this.key);
      // Keep existing home-island saves; migrate them to the island-scoped key.
      if (!raw && this.key === `${SAVE}:home`) raw = localStorage.getItem(SAVE);
      const s = JSON.parse(raw ?? "null");
      if (Array.isArray(s?.placed)) for (const k of s.placed) this.placed.add(k);
      if (!s?.boxes?.length) return s?.placed ? true : false;
      this.boxes = s.boxes; this.nextId = Math.max(...this.boxes.map((b) => b.id)) + 1;
      // a box that was being carried is set down where it was last left standing (its last resting place)
      return s.placed ? true : "legacy";
    } catch { return false; }
  }
}
