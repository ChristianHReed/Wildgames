/**
 * Boats you can take out: the rowboat you launch from the beach, every boat moored in the harbours, and the sailing
 * ones (a one-sail dinghy by the west quay, the two big merchantmen). They all use the harbour's hull
 * (island/harbour.ts `boat`: real strakes, ribs and thwarts), scaled, and are drawn by the game as moving meshes.
 *
 * - Rowing (`rig` "oars"): the move stick pulls on the oars (up: forward, down: back water) and turns the boat.
 * - Sailing ("dinghy", "sail"): the stick's up/down hauls the sail in or lets it fly, left/right is the tiller.
 *   The wind (game.ts `Wind`) drives the boat by how far off the wind it points: nothing head to wind ("in irons":
 *   the sail flaps), fastest across it (a beam reach), a little slower running before it. The boom swings out
 *   to leeward on its own and the boat heels with the pressure.
 *
 * The beach rowboat starts hauled up on three roller logs, bow to the sea: push it from behind and it rolls down
 * the beach until it floats. Afloat, a boat stops on shoals and against quays and piers (never further onto a
 * shoal, always off one), and may go far past the edge of the world: the sea runs on to the horizon.
 *
 * Frames: the boat's own +x is its bow, y = 0 its waterline (as harbour.ts builds it). `yaw` turns it the engine's
 * way: own +x lies along (cos yaw, 0, −sin yaw) in the world.
 */
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import type { World } from "../farm/world";
import { boat } from "../island/harbour";
import { roller, put } from "./models";
import { sky } from "../farm/sky";
import { seaClock, waveHeight, CHOP_H } from "../farm/sea";
import { NAV_RED, NAV_GREEN, NAV_WHITE } from "../farm/fittings";

/** a lit lamp on a boat (the boat's frame): where, and which colour it shows */
export type NavLamp = { p: readonly [number, number, number]; c: "red" | "green" | "white" };
const IRON: RGB = hex("#2b2a29"), SCREEN: RGB = hex("#1d1b1a");

type RGB = readonly [number, number, number];
export type Rig = "oars" | "sail" | "dinghy";
const LH0 = 2.3, KEEL0 = 0.4, ROLL_R = 0.12;
/** how far past the edge of the world a boat may go (the sea is drawn out to the horizon) */
export let OPEN_SEA = 260;
/** a chain of islands lets boats go much further, to the next island's waters (island/chain/voyage.ts) */
export const setOpenSea = (m: number) => { OPEN_SEA = m; };
/** the hull's half beam at x (harbour.ts `beam`, kept in step with it), for a hull of half length LH0 */
const beam0 = (x: number) => 0.8 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / LH0, 2.2)), 0.55);
const SAIL: Record<Exclude<Rig, "oars">, RGB[]> = { dinghy: [hex("#f3eee2"), hex("#e8e1d0")], sail: [hex("#efe2c4"), hex("#b8432f")] };
const SPAR = hex("#8a6440"), SPAR_B = hex("#6e4f33");
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** the wind over the sea: the way it blows toward (unit, level) and how strong (0..1) */
export type Wind = { x: number; z: number; k: number };

export type BoatSpec = {
  x: number; z: number; yaw: number; scale?: number; seed?: number; paint: RGB; rig: Rig; beached?: boolean;
  /** the class it was bought as (game/fleet.ts), so it is known again after a save or a trip to another island */
  id?: string;
  /** the roughest water it takes (0 calm .. 3 the far islands' swell: game/fleet.ts) */
  seaworthy?: number;
  /** how many crates its hold takes, and whether it has a deck over the hull */
  crates?: number; decked?: boolean;
  /** yours: you may take the helm (the others belong to the islanders) */
  owned?: boolean;
};
/** a crate (or barrel, or case of jars) in a hold: what it is and what is in it (game/storage.ts `Box` fits) */
export type Cargo = { kind: string; items: Record<string, number> };

export class Boat {
  x: number; z: number; y: number; yaw: number; pitch = 0; roll = 0;
  readonly k: number; readonly rig: Rig; readonly LH: number;
  /** along the launch line while on the rollers (metres pushed) */
  pushed = 0;
  afloat: boolean;
  speed = 0; turn = 0;
  /** the boom (or yard) off the centreline (radians, + to port), how full the sail is (0 flapping .. 1), and the
   * sheet (how far the sail is hauled in by the stick, 0..1) */
  boom = 0; full = 0; sheet = 0;
  /** head to wind (read by the game to say "in irons") */
  irons = false;
  /** moved since it was last drawn into the moored boats' mesh */
  stirred = false;
  private start: { x: number; z: number };
  private hull: number[];
  /** the rowboat's hull with its oars out (in the rower's hands: the player character draws them) */
  private bare: number[] | null = null;
  /** someone is rowing it: the oars are not lying on the thwarts */
  rowing = false;
  private rollers: number[] | null;
  private bump = 0;
  /** the crates in the hold (drawn on the deck), and how many fit */
  hold: Cargo[] = [];
  readonly capacity: number;
  /** the hands who sail her (drawn on deck, the first at the helm when you are not) */
  crew = 0;
  /** the floor you stand on, in the boat's own frame (a deck at a quarter depth, or the floorboards) */
  readonly deckY: number;
  readonly decked: boolean;
  private cargoMesh: number[] | null = null;
  constructor(private scene: Scene, readonly spec: BoatSpec) {
    const s = spec;
    this.k = s.scale ?? (s.rig === "dinghy" ? 0.74 : 1); this.rig = s.rig; this.LH = LH0 * this.k;
    this.x = s.x; this.z = s.z; this.yaw = s.yaw; this.start = { x: s.x, z: s.z };
    const p = boat(s.seed ?? 64, s.paint, { oars: s.rig === "oars", net: s.rig !== "dinghy" })[0]!, keep: number[] = [], k = this.k;
    for (let i = 0, f = 0; i < p.tris.length; i += 18, f++) if (!p.hid?.[f]) for (let j = i; j < i + 18; j += 6) keep.push(p.tris[j]! * k, p.tris[j + 1]! * k, p.tris[j + 2]! * k, p.tris[j + 3]!, p.tris[j + 4]!, p.tris[j + 5]!);
    this.decked = !!s.decked; this.capacity = s.crates ?? 0;
    this.deckY = this.decked ? 0.25 * this.k : -0.26 * this.k;
    if (this.decked) this.deck(keep);
    if (s.rig !== "oars") this.fittings(keep);
    this.hull = keep;
    if (s.rig === "oars") {
      const q = boat(s.seed ?? 64, s.paint, { oars: false, net: true })[0]!, bare: number[] = [];
      for (let i = 0, f = 0; i < q.tris.length; i += 18, f++) if (!q.hid?.[f]) for (let j = i; j < i + 18; j += 6) bare.push(q.tris[j]! * k, q.tris[j + 1]! * k, q.tris[j + 2]! * k, q.tris[j + 3]!, q.tris[j + 4]!, q.tris[j + 5]!);
      this.bare = bare;
    }
    this.rollers = s.beached ? [-1.3, 0.1, 1.5] : null;
    this.afloat = !s.beached;
    this.y = scene.waterY;
    if (s.beached) this.settle();
  }
  /** bring an owned boat back to a harbour berth (used by a recall station) */
  recall(at: { x: number; z: number; yaw: number }) {
    this.x = at.x; this.z = at.z; this.yaw = at.yaw;
    this.y = this.scene.waterY;
    this.afloat = true; this.pushed = 0; this.rollers = null;
    this.speed = 0; this.turn = 0; this.pitch = 0; this.roll = 0;
    this.stirred = true;
  }
  /** back where it started: a beached boat (the rowboat) up on its beach again, any other at its first mooring */
  home() {
    const s = this.spec;
    this.recall({ x: s.x, z: s.z, yaw: s.yaw });
    if (s.beached) { this.afloat = false; this.rollers = [-1.3, 0.1, 1.5]; this.settle(); }
  }
  /**
   * where a save left it. The beach rowboat may still be up on its rollers (never launched, or pushed part way):
   * recalling it afloat there would sink it level into the sand, so it goes back on its rollers, pushed as far as it
   * was. (Saves from before `afloat` was kept: a hull with ground above its keel line was not afloat.)
   */
  restore(at: { x: number; z: number; yaw: number; afloat?: boolean; pushed?: number }) {
    this.recall(at);
    if (!this.spec.beached) return;
    const aground = at.afloat === false || (at.afloat === undefined && this.shoal() > this.scene.waterY - KEEL0 * this.k + 0.02);
    if (!aground) return;
    this.home();
    const d = at.pushed ?? 0;
    if (d > 0) this.push(d);
  }
  get sails() { return this.rig !== "oars"; }
  /** the mast: how far forward, its top, the boom's height and length (metres, the boat's frame) */
  private get mast() {
    const g = Math.max(1, this.k / 1.6); // a big ship's mast is taller
    return this.rig === "dinghy" ? { x: 0.55 * this.k, top: 4.6 * Math.max(1, this.k), boomY: 1.45 * Math.max(1, this.k), boom: 2.05 * Math.max(1, this.k) } : { x: 0.45 * this.k, top: 6.6 * g, boomY: 5.6 * g, boom: 1.6 };
  }
  /** the mast (fixed), a tiller and rudder on the dinghy */
  private fittings(out: number[]) {
    const t = new Tris(), m = this.mast;
    t.cylinder("y", m.x, (m.top - 0.25) / 2, 0, this.rig === "dinghy" ? 0.04 : 0.08, m.top + 0.25, 6, SPAR, SPAR_B);
    if (this.rig === "dinghy") {
      t.box(-this.LH - 0.05, -0.45, -0.025, -this.LH + 0.12, 0.35, 0.025, SPAR_B); // rudder
      t.box(-this.LH + 0.05, 0.34, -0.02, -this.LH + 0.9, 0.38, 0.02, SPAR); // tiller
      t.box(m.x - 0.25, -0.55, -0.02, m.x + 0.1, -0.25, 0.02, SPAR_B); // centreboard
    } else for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) { // shrouds: thin lines from the masthead to the gunwale
      rod(t, [m.x, m.top - 0.3, 0], [m.x - 0.4 - i * 0.3, 0.62 * this.k, sg * 0.62 * this.k], 0.008, SPAR_B);
    }
    out.push(...t.a);
  }

  /** the hull's inside half width at height ly (the boat's frame, scaled) */
  inner(lx: number, ly: number) {
    const k = this.k, x = lx / k, y = ly / k;
    return (beam0(x) * (0.55 + 0.45 * Math.min(1, Math.max(0, (y + 0.3) / 0.76))) - 0.035) * k;
  }
  /** a planked deck across the hull at deckY, a hatch, and a raised rail round it (the big ships) */
  private deck(out: number[]) {
    const t = new Tris(), k = this.k, y = this.deckY, N = 18, L = this.LH;
    const P = hex("#b48a5c"), P2 = hex("#a27a4f"), RAIL = hex("#6e4f33");
    for (let i = 0; i < N; i++) {
      const x0 = -L + 0.05 * k + ((2 * L - 0.1 * k) * i) / N, x1 = x0 + (2 * L - 0.1 * k) / N, w = Math.min(this.inner(x0, y), this.inner(x1, y));
      if (w > 0.05) t.box(x0, y - 0.04 * k, -w, x1, y, w, i % 2 ? P : P2);
    }
    t.box(-0.35 * k, y, -0.3 * k, 0.15 * k, y + 0.06 * k, 0.3 * k, RAIL); // the hatch
    for (const sg of [-1, 1]) for (let i = 0; i < N; i++) { // a rail on the gunwale
      const x0 = -L + (2 * L * i) / N, x1 = x0 + (2 * L) / N, z0 = sg * this.inner(x0, 0.46 * k), z1 = sg * this.inner(x1, 0.46 * k);
      if (Math.abs(z0) + Math.abs(z1) < 0.1) continue;
      rod(t, [x0, 0.5 * k + 0.3, z0], [x1, 0.5 * k + 0.3, z1], 0.03, RAIL);
      if (i % 2 === 0) rod(t, [x0, 0.5 * k, z0], [x0, 0.5 * k + 0.3, z0], 0.025, RAIL);
    }
    out.push(...t.a);
  }
  /**
   * Is a world point inside the boat's solid parts: under its deck (or floorboards) and its sides up to the
   * gunwale (and the rail on a decked ship)? The walker stands on these (game/deck.ts). Pitch and roll are left out.
   */
  solidAt(x: number, y: number, z: number) { return this.topAt(x, y, z) !== null; }
  /** the top of the boat's solid part at a world point inside it (world y), or null */
  topAt(x: number, y: number, z: number): number | null {
    if (!this.afloat) return null;
    const dx = x - this.x, dz = z - this.z, k = this.k, L = this.LH;
    if (dx * dx + dz * dz > (L + 0.2) * (L + 0.2)) return null;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c, ly = y - this.y;
    if (ly < -0.42 * k || Math.abs(lx) > L + 0.04) return null;
    const out = beam0(lx / k) * k * (0.55 + 0.45 * Math.min(1, Math.max(0, (ly / k + 0.3) / 0.76))) + 0.03;
    if (Math.abs(lz) > out) return null;
    // (a metre above the floor: the walker steps up to twice the grid size, so a lower side is a step)
    const rim = Math.max(0.5 * k + (this.decked ? 0.45 : 0.14), this.deckY + 1.0), inside = this.inner(lx, this.deckY + 0.15 * k) - 0.05; // (upright sides: the hull flares out above, and a step up must not find room there)
    if (Math.abs(lz) > inside || Math.abs(lx) > L - 0.22 * k) return ly < rim ? this.y + rim : null; // the sides, stem and stern
    return ly < this.deckY ? this.y + this.deckY : null;
  }
  /** a world point → the boat's own frame (level: pitch and roll left out) */
  toLocal(x: number, y: number, z: number) {
    const dx = x - this.x, dz = z - this.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [dx * c - dz * s, y - this.y, dx * s + dz * c] as const;
  }
  /** the boat's own frame → the world (level) */
  fromLocal(lx: number, ly: number, lz: number) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.x + lx * c + lz * s, this.y + ly, this.z - lx * s + lz * c] as const;
  }
  /** load a crate into the hold (false when full) */
  stow(c: Cargo) { if (this.hold.length >= this.capacity) return false; this.hold.push(c); this.cargoMesh = null; this.stirred = true; return true; }
  /** take everything out of the hold */
  unload() { const h = this.hold; this.hold = []; this.cargoMesh = null; this.stirred = true; return h; }
  /** the stowed crates on deck, in rows from the mast aft (the boat's frame) */
  private cargo() {
    if (this.cargoMesh) return this.cargoMesh;
    const t = new Tris(), k = this.k, y = this.deckY;
    const WOOD = hex("#9a6b3f"), WOOD2 = hex("#7f5532"), HOOP = hex("#4a4340");
    this.hold.forEach((c, i) => {
      const col = i % 3, row = Math.floor(i / 3), x = 0.6 * k - row * 0.75 - (this.decked ? 0.9 : 0.3), z = (col - 1) * 0.68;
      if (c.kind === "barrel") {
        t.cylinder("y", x, y + 0.36, z, 0.27, 0.72, 8, WOOD, WOOD2);
        for (const h of [0.12, 0.6]) t.cylinder("y", x, y + h, z, 0.285, 0.04, 8, HOOP);
      } else {
        const hgt = c.kind === "jar" ? 0.45 : 0.55;
        t.box(x - 0.3, y, z - 0.3, x + 0.3, y + hgt, z + 0.3, WOOD);
        for (const e of [-0.3, 0.27]) t.box(x - 0.31, y + 0.04, z + e, x + 0.31, y + 0.1, z + e + 0.03, WOOD2);
      }
    });
    return (this.cargoMesh = t.a);
  }

  /** the bow's direction on the ground */
  get fwd() { return [Math.cos(this.yaw), -Math.sin(this.yaw)] as const; }
  private at(lx: number, lz = 0) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.z - lx * s + lz * c] as const; }
  private ground(lx: number, lz = 0) { const [x, z] = this.at(lx, lz); return this.scene.heightAt(x, z); }

  /** on the beach: sit on the rollers, nose following the ground; it floats once the water carries it */
  private settle() {
    if (this.afloat) return;
    const LH = this.LH, hb = this.ground(LH - 0.4), hs = this.ground(-LH + 0.4), hm = this.ground(0);
    const yg = Math.max((hb + hs) / 2, hm - 0.1) + KEEL0 * this.k + ROLL_R * 2;
    const wy = this.scene.waterY;
    if (yg <= wy) { this.afloat = true; this.y = wy; this.pitch = 0; return; }
    this.y = yg; this.pitch = Math.atan2(hb - hs, 2 * (LH - 0.4));
  }

  /** where you stand to push it: behind the stern */
  get stern() { return this.at(-this.LH - 0.5); }
  /** push it this far toward the sea (on the rollers); returns how far it really went */
  push(d: number) {
    if (this.afloat) return 0;
    const [fx, fz] = this.fwd;
    this.pushed += d; this.x += fx * d; this.z += fz * d;
    this.settle();
    if (this.afloat) this.speed = 0.6; // it slides off the last roller and glides out a little
    return d;
  }

  /** the boat's grip on the shore: the highest ground under its keel and sides */
  private shoal() {
    let h = -Infinity; const L = this.LH, k = this.k;
    for (const [lx, lz] of [[L - 0.15 * k, 0], [-L + 0.15 * k, 0], [0, 0.72 * k], [0, -0.72 * k], [1.2 * k, 0.5 * k], [1.2 * k, -0.5 * k], [-1.2 * k, 0.5 * k], [-1.2 * k, -0.5 * k]] as const) h = Math.max(h, this.ground(lx, lz));
    return h;
  }
  /** is anything solid (the pier's piles, the quay) in the hull's way at its waterline? */
  private blocked(w: World) {
    const L = this.LH, k = this.k;
    for (const [lx, lz] of [[L, 0], [-L, 0], [0, 0.8 * k], [0, -0.8 * k], [1.4 * k, 0.6 * k], [1.4 * k, -0.6 * k], [-1.4 * k, 0.6 * k], [-1.4 * k, -0.6 * k]] as const) {
      const [x, z] = this.at(lx, lz);
      if (w.solid(x, this.scene.waterY + 0.15, z)) return true;
    }
    return false;
  }
  /** has it just moved closer to a boat it is touching? (it may always move away) */
  private touches(others: readonly Boat[], wx: number, wz: number) {
    for (const o of others) {
      if (o === this || !o.afloat) continue;
      const d = Math.hypot(o.x - this.x, o.z - this.z);
      if (d < (o.LH + this.LH) * 0.55 && d < Math.hypot(o.x - wx, o.z - wz)) return o;
    }
    return null;
  }

  /**
   * Steer it for a frame: `fwd` and `right` from the move stick (−1..1). Rowing: pull and turn. Sailing: haul the
   * sheet in (up) or let it fly (down), steer with the tiller. Returns how much it turned (to turn the view with it).
   */
  drive(dt: number, fwd: number, right: number, w: World, t: number, wind: Wind, others: readonly Boat[] = []) {
    if (!this.afloat) return 0;
    const was = { x: this.x, z: this.z, yaw: this.yaw }, h0 = this.shoal(), lim = this.scene.waterY - KEEL0 * this.k + 0.02;
    let heel = 0;
    if (!this.sails) {
      this.speed += fwd * 1.8 * dt; this.speed *= Math.exp(-dt * 0.7); this.speed = Math.max(-1.2, Math.min(2.8, this.speed));
      const want = -right * (0.5 + 0.25 * Math.min(1, Math.abs(this.speed))); // it turns standing still too (one oar back)
      this.turn += (want - this.turn) * Math.min(1, dt * 3);
    } else {
      const [hx, hz] = this.fwd;
      // how far off the wind it points: 0 head to wind, pi running before it; which side the wind comes over
      const off = Math.acos(Math.max(-1, Math.min(1, -(hx * wind.x + hz * wind.z)))), side = Math.sign(hx * wind.z - hz * wind.x) || 1;
      this.sheet += (Math.max(0, fwd) > 0.2 ? 1 : fwd < -0.2 ? -1 : 0) * dt * 1.2; this.sheet = Math.max(0, Math.min(1, this.sheet));
      const drive = sstep(0.62, 1.45, off) * (1 - 0.18 * sstep(2.3, Math.PI, off));
      this.irons = off < 0.7;
      const top = (this.rig === "dinghy" ? 4.4 : 3.4) * (0.55 + 0.45 * wind.k), want = top * drive * this.sheet;
      this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? 0.45 : 0.3));
      if (this.irons) this.speed = Math.max(-0.4, this.speed - dt * 0.25); // pushed back a little, head to wind
      const steer = 0.22 + 0.4 * Math.min(1, Math.abs(this.speed) / 2);
      this.turn += (-right * steer - this.turn) * Math.min(1, dt * 2.5);
      // the boom: let out to leeward by how far off the wind it is (and how far the sheet is eased), flapping when
      // head to wind or let fly
      // (a square sail's yard is braced round less: square across running before the wind, ~45 degrees on a reach)
      const out = this.rig === "dinghy" ? Math.min(1.35, Math.max(0.12, off * 0.55)) * (1.25 - 0.25 * this.sheet) : Math.min(0.95, Math.max(0.05, (Math.PI - off) * 0.5 + 0.05));
      this.full += ((this.irons || this.sheet < 0.08 ? 0 : 1) - this.full) * Math.min(1, dt * 2);
      const flap = (1 - this.full) * 0.12 * Math.sin(t * 9);
      this.boom += (side * out + flap - this.boom) * Math.min(1, dt * 2.5);
      heel = side * this.full * this.sheet * drive * (0.1 + 0.08 * wind.k) * (1 - 0.6 * sstep(2.2, 3, off));
    }
    this.yaw += this.turn * dt;
    const [fx, fz] = this.fwd;
    this.x += fx * this.speed * dt; this.z += fz * this.speed * dt;
    const h1 = this.shoal();
    // it may always move off a shoal, never further onto one; the pier, the quay and other boats stop it
    if ((h1 > lim && h1 > h0 + 1e-4) || this.blocked(w) || this.touches(others, was.x, was.z)) {
      Object.assign(this, was);
      if (Math.abs(this.speed) > 0.4) this.bump = 1;
      this.speed *= -0.25; this.turn *= 0.3;
    }
    const half = this.scene.half + OPEN_SEA; // the open sea runs on past the edge of the world
    this.x = Math.max(-half, Math.min(half, this.x)); this.z = Math.max(-half, Math.min(half, this.z));
    // riding the waves (farm/sea.ts, the very ones drawn): the hull's middle rises and falls with the sea under it,
    // and it pitches and rolls with the slope between bow and stern, and side and side. A bigger hull spans more of a
    // wave, so it rides steadier.
    const st = seaClock(), sw = sky.swell, ch = sky.chop, [fx2, fz2] = this.fwd, L = this.LH * 0.8, B = 0.75 * this.k;
    const H = (dx: number, dz: number) => waveHeight(this.x + dx, this.z + dz, st, sw, ch);
    const bow = H(fx2 * L, fz2 * L), stern = H(-fx2 * L, -fz2 * L), port = H(-fz2 * B, fx2 * B), stbd = H(fz2 * B, -fx2 * B);
    const mid = (bow + stern + port + stbd) / 4, k2 = Math.min(1, dt * 6);
    this.y += (this.scene.waterY + mid - 0.03 - this.y) * k2;
    this.roll += (0.035 * Math.sin(t * 0.9) * (1 - Math.min(1, sw * 3)) + Math.atan2(stbd - port, 2 * B) * 0.8 + this.turn * this.speed * 0.04 + heel - this.roll) * Math.min(1, dt * 3);
    this.pitch += (Math.atan2(bow - stern, 2 * L) * 0.85 + 0.018 * Math.sin(t * 1.1 + 1) * (1 - Math.min(1, sw * 3)) - this.speed * 0.008 - this.pitch) * k2;
    if (Math.abs(this.speed) > 0.02 || this.yaw !== was.yaw) this.stirred = true;
    return this.yaw - was.yaw;
  }
  /** no one aboard: it drifts to a stop and the sail flaps loose */
  drift(dt: number, w: World, t: number, wind: Wind, others: readonly Boat[]) {
    if (!this.afloat || (!this.stirred && this.pushed === 0)) return;
    this.sheet = 0;
    this.drive(dt, 0, 0, w, t, wind, others);
    this.speed *= Math.exp(-dt * 0.8); this.turn *= Math.exp(-dt * 2);
  }
  /** still enough to rest with the moored boats (drawn once, rocked by the swell on the GPU) */
  get resting() { return this.afloat && sky.swell + sky.chop * CHOP_H < 0.12 && Math.abs(this.speed) < 0.03 && Math.abs(this.turn) < 0.01 && Math.abs(this.boom) < 0.2; }
  /** did it just knock into something (read once) */
  knocked() { const b = this.bump; this.bump = 0; return b > 0; }

  /** a point of the boat's own frame in the world (pitch and roll included) */
  world(lx: number, ly: number, lz: number) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    const x1 = lx * cp - ly * sp, y1 = lx * sp + ly * cp;
    const y2 = y1 * cr - lz * sr, z2 = y1 * sr + lz * cr;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.x + x1 * c + z2 * s, this.y + y2, this.z - x1 * s + z2 * c];
  }
  /** where you sit: the stern thwart facing the bow (the helm, on a sailing boat); the eye above it */
  get eye() { const [x, y, z] = this.seat as [number, number, number]; return this.world(x, y, z); }
  /** the seat (the boat's own frame) the eye is over, 1.6 m above the sitter's feet (on a decked ship: the helm's
   * bench aft, feet on the deck) */
  get seat() {
    if (this.decked) return [-this.LH + 1.3, this.deckY + 1.6, 0];
    const f = this.k / 0.74; // the dinghy's seat was set for its own size (0.74)
    return this.rig === "dinghy" ? [-1.0 * f, 1.0 * Math.max(1, f * 0.8), 0.25 * f] : [-1.1 * this.k, 1.02 * Math.max(1, this.k * 0.9), 0];
  }
  /**
   * The sitter's own space (farm/character.ts: y up, facing the bow, feet 1.6 m under the eye) in the world, and in
   * it: the seat's height, the right oarlock (the left is its mirror) and the tiller's end, swung by `tiller` (rad).
   */
  sitter(tiller = 0) {
    const [sx, sy, sz] = this.seat as [number, number, number], oy = sy - 1.6, O = this.world(sx, oy, sz), k = this.k;
    const ax = (lx: number, ly: number, lz: number) => { const p = this.world(sx + lx, oy + ly, sz + lz); return [p[0]! - O[0]!, p[1]! - O[1]!, p[2]! - O[2]!]; };
    // the sitter's x is the boat's +z, their y its y, their z its −x
    const toMe = (bx: number, by: number, bz: number): [number, number, number] => [bz - sz, by - oy, -(bx - sx)];
    const LH = this.LH, tl = 0.9 * k;
    return {
      frame: { m: [...ax(0, 0, 1), ...ax(0, 1, 0), ...ax(-1, 0, 0)], t: O as [number, number, number] },
      seatY: this.decked ? 0.45 : 0.23 * k - oy,
      lock: toMe(sx + 0.38 * k, 0.5 * k, 0.765 * k),
      tiller: this.rig === "dinghy" ? toMe(-LH + tl * Math.cos(tiller), 0.4, tl * Math.sin(tiller)) : toMe(sx + 0.25, this.decked ? this.deckY + 0.9 : 0.23 * k + 0.45, 0.3),
    };
  }
  get faceBow() { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return Math.atan2(-c, s); }
  /** the deepest water round it (for what bites) */
  depth() { return this.scene.waterY - this.ground(0); }

  /** the boat in its own frame: hull, rig and sail (6-float vertices) */
  private local(t: number) {
    const base = this.hold.length ? this.hull.concat(this.cargo()) : this.hull;
    if (!this.sails) return this.rowing && this.bare ? (this.hold.length ? this.bare.concat(this.cargo()) : this.bare) : base;
    const out = base.slice(), tr = new Tris(), m = this.mast, cb = Math.cos(this.boom), sb = Math.sin(this.boom);
    const [c0, c1] = SAIL[this.rig === "dinghy" ? "dinghy" : "sail"];
    const draft = 0.12 + 0.1 * this.full, flap = (1 - this.full) * 0.18, n = this.rig === "dinghy" ? 5 : 4;
    // the sail's surface: u across (luff to leech), v up; it bellies out to leeward and ripples when it flaps
    const bulge = (u: number, v: number) => Math.sin(Math.PI * u) * (draft * (this.boom >= 0 ? 1 : -1) * this.full + flap * Math.sin(t * 11 + u * 7 + v * 3));
    let P: (u: number, v: number) => number[];
    if (this.rig === "dinghy") { // a tall three-cornered mainsail on the mast and boom
      tr.obox([m.x - (m.boom / 2) * cb, m.boomY, (m.boom / 2) * sb], [cb, 0, -sb], [0, 1, 0], [sb, 0, cb], [m.boom / 2, 0.03, 0.03], SPAR);
      P = (u, v) => { const L = m.boom * u * (1 - v), b = bulge(u, v) * (1 - v); return [m.x - L * cb + b * sb, m.boomY + 0.05 + v * (m.top - m.boomY - 0.2), L * sb + b * cb]; };
    } else { // a square sail hung from a yard across the mast
      const W = 2.2 * this.k * 0.8, H = m.boomY - 1.3;
      tr.obox([m.x, m.boomY, 0], [sb, 0, cb], [0, 1, 0], [cb, 0, -sb], [W + 0.15, 0.05, 0.05], SPAR);
      // (it bellies out forward, before the wind)
      const sq = (u: number, v: number) => Math.sin(Math.PI * u) * (draft * this.full + flap * Math.sin(t * 11 + u * 7 + v * 3)) * 2.4 * Math.sin(Math.PI * (0.15 + 0.85 * v));
      P = (u, v) => { const a = (u - 0.5) * 2 * W, b = sq(u, v), y = m.boomY - 0.08 - v * H; return [m.x + a * sb + b * cb, y, a * cb - b * sb]; };
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const q = [P(i / n, j / n), P((i + 1) / n, j / n), P((i + 1) / n, (j + 1) / n), P(i / n, (j + 1) / n)] as [number, number, number][];
      const col = this.rig !== "dinghy" && j % 2 ? c1! : c0!;
      tr.tri(q[0]!, q[1]!, q[2]!, col); tr.tri(q[0]!, q[2]!, q[3]!, col); tr.tri(q[0]!, q[2]!, q[1]!, col); tr.tri(q[0]!, q[3]!, q[2]!, col); // both sides
    }
    for (let i = 0; i < tr.a.length; i++) out.push(tr.a[i]!);
    return out;
  }

  /** the boat as 7-float vertices, as it is now */
  mesh(out: number[], t: number) {
    const h = this.local(t);
    for (let i = 0; i < h.length; i += 6) { const p = this.world(h[i]!, h[i + 1]!, h[i + 2]!); out.push(p[0]!, p[1]!, p[2]!, h[i + 3]!, h[i + 4]!, h[i + 5]!, 41); }
    const n = this.nav(false).tris;
    for (let i = 0; i < n.length; i += 6) { const p = this.world(n[i]!, n[i + 1]!, n[i + 2]!); out.push(p[0]!, p[1]!, p[2]!, n[i + 3]!, n[i + 4]!, n[i + 5]!, 41); }
  }

  private navCache = new Map<string, { tris: number[]; lamps: NavLamp[] }>();
  /**
   * The lights the rules of the road ask of her (COLREGs), lit at night only (fittings NAV_*), in her own frame:
   *  - a rowing boat: a white lantern, hung from a short staff at the stern (rule 25(d): a lighted lantern ready);
   *  - a sailing boat under way: sidelights, red to port and green to starboard, each in a box screened inboard so it
   *    shows only on its own side and ahead (rule 25(a)), a white sternlight on the stern post; a decked ship also
   *    carries the optional red over green all-round lights at the masthead (rule 25(c));
   *  - at her mooring: one white all-round anchor light where it is best seen (rule 30): at the masthead of a sailing
   *    boat, on the rowboat's stern staff.
   * Port is the boat's −z side (own +x is the bow, y up: +z lies to starboard).
   */
  nav(moored: boolean) {
    const key = `${moored}${this.afloat}`;
    let c = this.navCache.get(key);
    if (c) return c;
    const t = new Tris(), lamps: NavLamp[] = [], k = this.k, LH = this.LH;
    const lamp = (x: number, y: number, z: number, col: "red" | "green" | "white", s = 1, screen = 0) => {
      const g = col === "red" ? NAV_RED : col === "green" ? NAV_GREEN : NAV_WHITE, a = 0.05 * s, h = 0.07 * s;
      t.box(x - a - 0.012, y + h, z - a - 0.012, x + a + 0.012, y + h + 0.03, z + a + 0.012, IRON);
      t.box(x - a, y - h, z - a, x + a, y + h, z + a, g);
      t.box(x - a - 0.01, y - h - 0.025, z - a - 0.01, x + a + 0.01, y - h, z + a + 0.01, IRON);
      if (screen) t.box(x - a - 0.05, y - h - 0.03, z - screen * (a + 0.03), x + a + 0.02, y + h + 0.03, z - screen * (a + 0.012), SCREEN); // (the inboard screen)
      lamps.push({ p: [x, y, z], c: col });
    };
    const stern = () => { // a short staff on the stern post with the white light at its top
      const x = -LH + 0.06 * k, y0 = 0.55 * k;
      t.box(x - 0.015, y0 - 0.1, -0.015, x + 0.015, y0 + 0.42, 0.015, IRON);
      t.box(x - 0.015, y0 + 0.4, -0.015, x + 0.1, y0 + 0.43, 0.015, IRON);
      lamp(x + 0.1, y0 + 0.31, 0, "white");
    };
    if (!this.sails) { if (this.afloat || moored) stern(); }
    else if (moored) { const m = this.mast; lamp(m.x, m.top + 0.08, 0, "white"); }
    else {
      const x = LH * 0.42, y = 0.6 * k + (this.decked ? 0.3 : 0.06), w = beam0(x / k) * k + 0.06;
      lamp(x, y, -w, "red", 1, -1); lamp(x, y, w, "green", 1, 1);
      for (const z of [-w, w]) t.box(x - 0.02, 0.46 * k, z - 0.012, x + 0.02, y - 0.08, z + 0.012, IRON); // (their brackets)
      stern();
      if (this.decked) { const m = this.mast; lamp(m.x + 0.14, m.top - 0.35, 0, "red", 1.2); lamp(m.x + 0.14, m.top - 0.75, 0, "green", 1.2); }
    }
    c = { tris: t.a, lamps };
    this.navCache.set(key, c);
    return c;
  }
  /** where her lit lamps are in the world now (moored: level, as restMesh draws her) */
  lampsAt(moored: boolean) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    return this.nav(moored).lamps.map((l) => ({ c: l.c, p: moored
      ? [this.x + l.p[0] * cy + l.p[2] * sy, this.scene.waterY + l.p[1], this.z - l.p[0] * sy + l.p[2] * cy]
      : this.world(l.p[0], l.p[1], l.p[2]) }));
  }
  /** the roller logs on the beach (left where the water took the boat off them) */
  rollerMesh(out: number[]) {
    if (this.rollers && this.pushed < 9) { // the rollers: they roll at half the boat's speed and stay where the water takes the boat
      const t = new Tris(), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      for (const r0 of this.rollers) {
        const along = Math.min(r0 + this.pushed / 2, r0 + 3.5), wx = this.start.x + Math.cos(this.yaw) * along, wz = this.start.z - Math.sin(this.yaw) * along;
        const g = this.scene.heightAt(wx, wz);
        roller(t, 0, 0, 0, -(along - r0) / ROLL_R);
        const a = t.a; t.a = [];
        for (let i = 0; i < a.length; i += 6) out.push(wx + a[i]! * c + a[i + 2]! * s, g + ROLL_R + a[i + 1]!, wz - a[i]! * s + a[i + 2]! * c, a[i + 3]!, a[i + 4]!, a[i + 5]!, 41);
      }
    }
  }
  /** resting on the water: level, at the water line, rocked by the swell on the GPU (alpha 77) */
  restMesh(out: number[]) {
    this.pitch = 0; this.roll = 0; this.y = this.scene.waterY; this.boom = 0; this.full = 0; this.stirred = false;
    put(this.local(0), this.x, this.y, this.z, this.yaw, out, 77);
    put(this.nav(true).tris, this.x, this.y, this.z, this.yaw, out, 77);
  }
  /** the water inside the hull, as a depth-only lid just over the waterline (so the sea is not drawn in the boat) */
  dry(out: number[], level = false) {
    if (!this.afloat) return;
    const N = 14, k = this.k, y = level ? 0.012 : 0.1, LH = this.LH, at = (i: number) => -LH + 0.1 * k + ((2 * LH - 0.2 * k) * i) / N;
    const W = level ? (lx: number, ly: number, lz: number) => { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.scene.waterY + ly, this.z - lx * s + lz * c]; } : this.world.bind(this);
    for (let i = 0; i < N; i++) {
      const x0 = at(i), x1 = at(i + 1), w0 = (beam0(x0 / k) * 0.86 - 0.02) * k, w1 = (beam0(x1 / k) * 0.86 - 0.02) * k;
      if (w0 <= 0 && w1 <= 0) continue;
      const P = [W(x0, y, -w0), W(x1, y, -w1), W(x1, y, w1), W(x0, y, w0)];
      for (const q of [P[0], P[1], P[2], P[0], P[2], P[3]]) out.push(q![0]!, q![1]!, q![2]!, 0, 0, 0, 1);
    }
  }
  /** somewhere to step out: land, a pier deck or water shallow enough to wade, within reach of the side */
  landing(w: World): number[] | null {
    let best: number[] | null = null, bestY = -Infinity;
    const wy = this.scene.waterY, sea = this.scene.sea, r0 = 0.5 + this.LH * 0.35;
    for (let r = r0; r <= r0 + 2.1; r += 0.35) for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, x = this.x + Math.cos(a) * r, z = this.z + Math.sin(a) * r;
      let top = this.scene.heightAt(x, z);
      for (let y = wy + 1.5; y > top; y -= 0.05) if (w.solid(x, y, z)) { top = y + 0.05; break; } // a deck over the ground
      if (top < wy - (sea ? sea.wade - 0.25 : 0.5) || top > wy + 1.6) continue;
      const score = top - r * 0.15;
      if (score > bestY) { bestY = score; best = [x, top, z]; }
    }
    return best;
  }
  /** a spot in the water beside it, to slip over the side and swim */
  overSide(): number[] { const [x, z] = this.at(0, this.LH * 0.45 + 0.9); return [x, this.scene.waterY, z]; }
}
type V3 = [number, number, number];
function norm(v: number[]): V3 { const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return [v[0]! / l, v[1]! / l, v[2]! / l]; }
/** a thin square rod from a to b (a stay, a line) */
function rod(t: Tris, a: V3, b: V3, r: number, col: RGB) {
  const d = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), side = norm(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0]);
  const up = norm([d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]]);
  t.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], d, up, side, [Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2, r, r], col);
}
