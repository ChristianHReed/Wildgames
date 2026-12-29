/**
 * Boats you can take out: the rowboat you launch from the beach, every boat moored in the harbours, and the ships
 * you buy. Each is built from its own plan (game/hulls.ts: a Norwegian church boat, a Dutch pilot jol, a cog, a
 * three-masted xebec) and drawn by the game as a moving mesh.
 *
 * Handling grows with the boat:
 *  - Rowing (`rig` "oars"): the move stick pulls on the oars (up: forward, down: back water) and turns the boat.
 *  - Sailing ("dinghy": the jol's gaff main and jib; "sail": the cog's square sail and the merchant's three lateens): left/right
 *    is the helm, up/down hauls the sheets in or eases them out (`trim`: the sail's angle off the centreline). The
 *    sails only drive when they are set (`set`: furled, reefed or full) and trimmed to the wind: too far out and they
 *    luff and flap, too far in and they stall. Into the wind (`upwind`) she still makes way, but slowly (BEAT of her
 *    top speed); a square rig can't point as high as a fore-and-aft one before she slows. Too much sail in a strong wind overpresses her: she heels hard and slows (reef!).
 *    With her hands aboard (the merchant's crew) they trim the sheets for you.
 *  - Any boat can anchor: the anchor goes down (if the rode reaches the bottom), she stops and swings head to wind;
 *    weighing it takes a few seconds.
 *
 * The beach rowboat starts hauled up on three roller logs, bow to the sea: push it from behind and it rolls down
 * the beach until it floats. Afloat, a boat stops on shoals and against quays and piers (never further onto a
 * shoal, always off one), and may go far past the edge of the world: the sea runs on to the horizon.
 *
 * Frames: the boat's own +x is its bow, y = 0 its waterline, +z starboard. `yaw` turns it the engine's way: own +x
 * lies along (cos yaw, 0, −sin yaw) in the world.
 */
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { roller, put } from "./models";
import { sky } from "../farm/sky";
import { seaClock, waveHeight, CHOP_H } from "../farm/sea";
import { NAV_RED, NAV_GREEN, NAV_WHITE } from "../farm/fittings";
import { BOX_SIZE, crate, crateTop, type BoxKind } from "./props";
import { fit, near, onTop, over, topOf, type At, type Clear, type Fit, type Hull, type Load, type Size } from "./stowage";
import type { Beast } from "./livestock";
import { FORMS, buildHull, halfAt, innerAt, sheerAt, rod, emblemAt, SAILS, EMBLEM_RGB, EMBLEM_ON_DARK, type HullForm, type HullId, type Built, type Look, type Solid, type SailPlan } from "./hulls";

/** a lit lamp on a boat (the boat's frame): where, and which colour it shows */
export type NavLamp = { p: readonly [number, number, number]; c: "red" | "green" | "white" };
const IRON: RGB = hex("#2b2a29"), SCREEN: RGB = hex("#1d1b1a");

type RGB = readonly [number, number, number];
type V3 = [number, number, number];
export type Rig = "oars" | "sail" | "dinghy";
const ROLL_R = 0.12;
/** how far past the edge of the world a boat may go (the sea is drawn out to the horizon) */
export let OPEN_SEA = 260;
/** a chain of islands lets boats go much further, to the next island's waters (island/chain/voyage.ts) */
export const setOpenSea = (m: number) => { OPEN_SEA = m; };
const PLANK = hex("#a98157");
const SPAR = hex("#8a6440"), SPAR_B = hex("#6e4f33"), ROPE = hex("#8f7c5a"), OAR = hex("#b08c5c"), BLADE = hex("#c0452f");
const OAK = hex("#74502f"), OAK_END = hex("#a77c52"), HOOP = hex("#3a3634"), TERRA = hex("#c4744a"), LASH = hex("#c9b48a");
const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** how much of her top speed a boat makes straight into the wind */
const BEAT = 0.26;
/** how far under a ship's deck its own walls begin (inside the deck's thickness: the hold's narrower ones are below) */
const DECK_LIP = 0.08;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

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
  /** crates lashed on deck besides */
  deckCrates?: number;
  /** how many animals she takes */
  beasts?: number;
  /** how many of the catch her live well holds (game/fleet.ts) */
  well?: number;
  /** yours: you may take the helm (the others belong to the islanders) */
  owned?: boolean;
  /** her paint, sails and fittings (game/shipwright.ts) */
  look?: Look;
};
/**
 * A crate (or barrel, or jar) aboard: what it is, what is in it (game/storage.ts `Box` fits), and where it stands in
 * her frame (x, foot, z, yaw). Without `at` (an older save, goods packed at a market) she finds it a place herself.
 */
/** the live well's catch, among the cargo of a save (`manifest`) */
const WELL = "well";
export type Cargo = { kind: string; items: Record<string, number>; ages?: Record<string, number>; at?: At; /** a job's own crate (game/errands.ts) */ tag?: string };
export const sizeOf = (c: { kind: string }): Size => BOX_SIZE[c.kind as BoxKind] ?? BOX_SIZE.crate;

/** which plan a boat is built to: its class, or (an islander's boat) by its rig and size */
export function formOf(s: Pick<BoatSpec, "id" | "rig" | "scale">): HullForm {
  if (s.id && s.id in FORMS) return FORMS[s.id as HullId];
  if (s.rig === "oars") return FORMS.rowboat;
  if (s.rig === "dinghy") return FORMS.jol;
  return (s.scale ?? 1) > 2.1 ? FORMS.merchant : FORMS.cog;
}
/** the triangles of a 6-float mesh lying wholly below height y */
function below(a: readonly number[], y: number) {
  const out: number[] = [];
  for (let i = 0; i < a.length; i += 18) if (a[i + 1]! <= y && a[i + 7]! <= y && a[i + 13]! <= y) for (let j = i; j < i + 18; j++) out.push(a[j]!);
  return out;
}
/** the sail set's steps for each rig (furled, reefed, full) */
const SET_STEPS = [0, 0.55, 1];
export const SET_NAME = ["Furled", "Reefed", "Full sail"];

/** what stands in the water or by it and stops a hull: the world, and the dock the game builds (game/game.ts `shore`) */
export type Shore = { solid(x: number, y: number, z: number): boolean };
/**
 * A ship's berth. `edge` is the point on the quay's edge where her gangplank comes ashore: with it, any size of ship
 * lies clear of the quay, on the side of it that (x, z) is, with her gangway port at that point (`berthFor`). Without,
 * (x, z) is where her middle goes, whatever her size.
 */
export type Berth = { x: number; z: number; yaw: number; edge?: readonly [number, number] };
/** the gap left between a berthed ship's side and the quay (her fenders) */
const FENDER = 0.35;
/** where a boat of this plan (built at size g) lies at a berth */
export function berthFor(b: Berth, f: HullForm, g = 1) {
  if (!b.edge) return { x: b.x, z: b.z, yaw: b.yaw };
  const fx = Math.cos(b.yaw), fz = -Math.sin(b.yaw), side = Math.sign((b.x - b.edge[0]) * -fz + (b.z - b.edge[1]) * fx) || 1;
  const off = side * (f.B * g + FENDER), along = -((f.port ? (f.port[0] + f.port[1]) / 2 : 0) * g);
  return { x: b.edge[0] - fz * off + fx * along, z: b.edge[1] + fx * off + fz * along, yaw: b.yaw };
}

/** does the line a–b go through the triangle p q r? */
function crosses(a: V3, b: V3, p: V3, q: V3, r: V3) {
  const vol = (o: V3, u: V3, v: V3, w: V3) => {
    const ax = u[0] - o[0], ay = u[1] - o[1], az = u[2] - o[2], bx = v[0] - o[0], by = v[1] - o[1], bz = v[2] - o[2], cx = w[0] - o[0], cy = w[1] - o[1], cz = w[2] - o[2];
    return ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  };
  if (vol(a, p, q, r) > 0 === vol(b, p, q, r) > 0) return false;
  const x = vol(a, b, p, q) > 0, y = vol(a, b, q, r) > 0, z = vol(a, b, r, p) > 0;
  return x === y && y === z;
}

export class Boat {
  x: number; z: number; y: number; yaw: number; pitch = 0; roll = 0;
  /** her size against the old 4.6 m rowboat (wakes, sounds), her rig and her half length (m) */
  readonly k: number; readonly rig: Rig; readonly LH: number;
  /** the plan she is built to, and the size it is built at (an islander's cog may be a small one) */
  readonly form: HullForm; readonly g: number;
  /** along the launch line while on the rollers (metres pushed) */
  pushed = 0;
  afloat: boolean;
  speed = 0; turn = 0;
  /** the sails' angle off the centreline, signed to leeward (+ starboard); how full they draw (0 flapping .. 1) */
  boom = 0; full = 0;
  /** the sheets: how far out the sails are let (rad off the centreline, 0..max); the sail set (0 furled .. 1 full)
   * and where it is going; which way the wind comes over (±1: the side the sails go to) */
  trim = 0.9; set = 0; setGoal = 0; tack = 1;
  /** how well the sails draw for their trim (0..1), and why not: "luff" let out too far, "stall" hauled in too far */
  eff = 0; trimHint: "" | "luff" | "stall" | "good" = "";
  /** the trim the wind wants now (for the gauge) */
  ideal = 0.9;
  /** too much sail for the wind (0 fine .. 1 badly overpressed) */
  over = 0;
  /** the sheet as the HUD's old wind dial showed it (0..1) */
  get sheet() { return this.set; }
  /** pointing too high for the sails to fill: she makes way against the wind, slowly (read by the game to say so) */
  upwind = false;
  /** at anchor: where it holds, and how far the anchor is up (0 down .. 1 stowed) while it comes up or goes down */
  anchored = false; anchorAt: [number, number] | null = null; anchorT = 1; weighing = false;
  /** what she tows slows her to this share of her speed (a net: game/net.ts) */
  drag = 1;
  /** the hands trim the sheets (set by the game while she has her crew) */
  handsTrim = false;
  /** moved since it was last drawn into the moored boats' mesh */
  stirred = false;
  /** drawn cut away: everything above the hold's head height left out, to see in below deck */
  cut = false;
  private start: { x: number; z: number };
  private built: Built;
  private cutTris: number[] | null = null;
  /** someone is rowing it: the oars are not lying on the thwarts */
  rowing = false;
  private rollers: number[] | null;
  private bump = 0;
  /** the cargo below (or anywhere in an open boat) and on deck, and how many she carries in all, wherever they stand */
  hold: Cargo[] = [];
  /** what is alive in her well (null: she has none) */
  well: { items: Record<string, number>; ages: Record<string, number> } | null = null;
  deckLoad: Cargo[] = [];
  /** she carries cargo: as much as there is room to stand it, below and on deck */
  readonly carries: boolean;
  /** the animals aboard (game/livestock.ts), and how many she takes */
  stock: Beast[] = [];
  readonly stockCap: number;
  /** what is aboard changed: the moored boats' mesh is made again */
  reloaded = false;
  /** the hands who sail her (drawn on deck, the first at the helm when you are not) */
  crew = 0;
  /** the floor you stand on, in the boat's own frame (the main deck, or the floorboards) */
  readonly deckY: number;
  readonly decked: boolean;
  private cargoMesh: number[] | null = null;
  /** the wind in her own frame (toward which it blows), for the pennant */
  private windL: [number, number] = [-1, 0];
  /** the walls' inside half width along her (sampled): in the hold (or the whole open boat), and over a ship's deck */
  private walls: Float32Array; private upper: Float32Array;
  /**
   * The gangplank, run out while she lies still beside a quay or a pier (game.ts calls `gangway`): in her own frame,
   * across from the gangway port's sill on side sg (±z) at x, from z0 (her side) at height y0 to z1 on the quay at y1
   */
  plank: { x: number; z0: number; z1: number; y0: number; y1: number } | null = null;
  private plankAt: number[] = [NaN, NaN, NaN];
  constructor(private scene: Scene, readonly spec: BoatSpec) {
    const s = spec, f = formOf(s);
    this.form = f;
    this.g = s.id && s.id in FORMS ? 1 : clamp((2.3 * (s.scale ?? (s.rig === "dinghy" ? 0.74 : 1))) / f.L, 0.5, 1.25);
    this.rig = s.rig; this.LH = f.L * this.g; this.k = this.LH / 2.3;
    this.x = s.x; this.z = s.z; this.yaw = s.yaw; this.start = { x: s.x, z: s.z };
    this.decked = f.deck !== null; this.carries = (s.crates ?? 0) + (s.deckCrates ?? 0) > 0; this.stockCap = s.beasts ?? 0;
    if (s.well) this.well = { items: {}, ages: {} };
    this.deckY = (f.deck ?? f.floor) * this.g;
    this.built = this.build();
    this.walls = this.wallTable(f.floor);
    this.upper = f.deck === null ? this.walls : this.wallTable(f.deck - DECK_LIP);
    this.rollers = s.beached ? [-1.3, 0.1, 1.5] : null;
    this.afloat = !s.beached;
    this.y = scene.waterY;
    if (s.beached) this.settle();
  }
  private build() {
    const b = buildHull(this.form, this.spec.paint, this.spec.look, this.spec.seed ?? 64), g = this.g;
    if (g !== 1) {
      for (let i = 0; i < b.tris.length; i += 6) { b.tris[i] = b.tris[i]! * g; b.tris[i + 1] = b.tris[i + 1]! * g; b.tris[i + 2] = b.tris[i + 2]! * g; }
      const big = (q: Solid) => ({ x0: q.x0 * g, y0: q.y0 * g, z0: q.z0 * g, x1: q.x1 * g, y1: q.y1 * g, z1: q.z1 * g });
      b.solids = b.solids.map(big); b.fittings = b.fittings.map(big); b.wells = b.wells.map(big);
      const sc = (p: { x: number; y: number; z: number }) => { p.x *= g; p.y *= g; p.z *= g; };
      for (const p of [b.galley, b.chart, b.hatch, b.foot, ...b.bunks, ...b.crew]) if (p) sc(p);
      for (const v of [...b.holdSlots, ...b.deckSlots, b.cathead]) { v[0] *= g; v[1] *= g; v[2] *= g; }
      const st = b.stand; b.stand = (x) => st(x / g) * g;
      if (b.port) b.port = { x0: b.port.x0 * g, x1: b.port.x1 * g, sill: b.port.sill * g };
    }
    return b;
  }
  /** a new look (paint, sails, fittings): rebuilt now */
  restyle(look: Look) { this.spec.look = look; this.built = this.build(); this.cutTris = this.airyTris = null; this.navCache.clear(); this.stirred = true; }
  get look(): Look { return this.spec.look ?? {}; }
  /** drawn without her canopy, for the camera behind someone placing cargo under it */
  airy = false;
  /** lines of sight from the camera to whoever stands on her deck (her own frame): a sail across them is left off the
   * picture for as long as it is, its spars stay (null: every sail is drawn) */
  sight: readonly (readonly [V3, V3])[] | null = null;
  /** when each sail was last in the way (a moment's grace, so it doesn't flicker) */
  private inWay = new Map<number, number>();
  get canopied() { return !!this.built.roof; }
  private airyTris: number[] | null = null;
  /** her hull without the canopy: the triangles that lie wholly in it left out */
  private bare() {
    const a = this.built.tris, q = this.built.roof!, g = this.g, out: number[] = [];
    const over = (i: number) => a[i]! > q.x0 * g && a[i]! < q.x1 * g && a[i + 1]! > q.y0 * g && a[i + 1]! < q.y1 * g;
    for (let i = 0; i < a.length; i += 18) if (!(over(i) && over(i + 6) && over(i + 12))) for (let k = i; k < i + 18; k++) out.push(a[k]!);
    return out;
  }
  /** the boat's own places (her frame): the galley stove, the bunks, the chart table, the hatch */
  get places() { const b = this.built; return { galley: b.galley, bunks: b.bunks, chart: b.chart, hatch: b.hatch, foot: b.foot }; }
  /** the benches you step over, in her own frame */
  get benches() { return this.built.fittings; }
  /** the hold's floor (her frame), and the head height below deck (where the cut-away view cuts) */
  get floorY() { return this.form.floor * this.g; }
  get cutY() { return (this.form.floor + 1.55) * this.g; }
  /** is a point of her frame below deck (in the hold)? */
  below(ly: number) { return this.decked && ly < this.deckY - 0.45; }

  /** bring an owned boat back to a harbour berth (used by a recall station) */
  recall(at: { x: number; z: number; yaw: number }) {
    this.x = at.x; this.z = at.z; this.yaw = at.yaw;
    this.y = this.scene.waterY;
    this.afloat = true; this.pushed = 0; this.rollers = null;
    this.speed = 0; this.turn = 0; this.contact = 0; this.fend = [0, 0]; this.pitch = 0; this.roll = 0;
    this.anchored = false; this.anchorAt = null; this.anchorT = 1; this.weighing = false;
    this.stirred = true;
  }
  /** her hull in her own frame, on the ground (6 floats a vertex) */
  model() { const a = this.built.tris.slice(); for (let i = 1; i < a.length; i += 6) a[i]! += this.draught; return a; }
  /** her own place is here now (the landing or the dock she lies at has been moved) */
  settleAt(at: { x: number; z: number; yaw: number }) { const s = this.spec; s.x = at.x; s.z = at.z; s.yaw = at.yaw; this.start = { x: at.x, z: at.z }; }
  /** back where it started: a beached boat (the rowboat) up on its beach again, any other at its first mooring */
  home() {
    const s = this.spec;
    this.recall({ x: s.x, z: s.z, yaw: s.yaw });
    if (s.beached) { this.afloat = false; this.rollers = [-1.3, 0.1, 1.5]; this.settle(); }
  }
  /**
   * where a save left it. The beach rowboat may still be up on its rollers (never launched, or pushed part way):
   * recalling it afloat there would sink it level into the sand, so it goes back on its rollers, pushed as far as it
   * was. (Whatever the save says: some wrote a boat up on the beach down as afloat, and she came back sunk in the sand.)
   */
  restore(at: { x: number; z: number; yaw: number; afloat?: boolean; pushed?: number; anchored?: boolean }) {
    this.recall(at);
    if (at.anchored) { this.anchored = true; this.anchorT = 0; this.anchorAt = [at.x, at.z]; }
    if (!this.spec.beached) return;
    if (at.afloat !== false && !this.aground) return;
    this.home();
    const d = at.pushed ?? 0;
    if (d > 0) this.push(d);
  }
  get sails() { return this.rig !== "oars"; }
  /** the masthead (her frame), for the anchor light */
  private get masthead(): V3 { const m = this.form.masts[this.form.masts.length - 1]; return m ? [(m.x + (m.lean ?? 0)) * this.g, m.top * this.g, 0] : [-this.LH + 0.06, 1, 0]; }

  /** the hull's inside half width at height ly (the boat's frame) */
  inner(lx: number, ly: number) { return innerAt(this.form, lx / this.g, ly / this.g) * this.g; }
  /** the outside half width */
  half(lx: number, ly: number) { return halfAt(this.form, lx / this.g, ly / this.g) * this.g; }
  /** the upright walls' inside half width along her, from a height to a metre over the highest place you stand */
  private wallTable(from: number) {
    const f = this.form, n = 160, t = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = -f.L - 1 + ((2 * f.L + 2) * i) / (n - 1), top = Math.min(this.built.stand(x * this.g) / this.g + 1.2, sheerAt(f, x / f.L) - 0.02);
      let w = Infinity;
      for (let y = from + 0.05; y <= top; y += 0.15) w = Math.min(w, innerAt(f, x, y));
      t[i] = isFinite(w) ? Math.max(0, w - 0.05) : 0;
    }
    return t;
  }
  private wallAt(fx: number, fy: number) {
    const f = this.form, walls = f.deck !== null && fy > f.deck - DECK_LIP ? this.upper : this.walls, n = walls.length, i = ((fx + f.L + 1) / (2 * f.L + 2)) * (n - 1);
    if (i < 0 || i > n - 1) return 0;
    const a = Math.floor(i), b = Math.min(n - 1, a + 1), w = i - a;
    return walls[a]! * (1 - w) + walls[b]! * w;
  }
  /**
   * Is a world point inside the boat's solid parts: the hull below its floor, its sides (up to a rail a metre above
   * wherever you can stand), its decks, stairs, castles and furniture? The walker stands on these (game/deck.ts).
   * Pitch and roll are left out.
   */
  solidAt(x: number, y: number, z: number) { return this.topAt(x, y, z) !== null; }
  /** the top of the boat's solid part at a world point inside it (world y), or null */
  topAt(x: number, y: number, z: number): number | null {
    if (!this.afloat) return null;
    if (this.plank) { const t = this.plankTop(x, y, z); if (t !== null) return t; }
    const dx = x - this.x, dz = z - this.z, L = this.LH;
    if (dx * dx + dz * dz > (L + 1.2) * (L + 1.2)) return null;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c, ly = y - this.y, g = this.g, f = this.form;
    const fx = lx / g, fy = ly / g, fz = lz / g;
    if (fy < -f.keel - 0.08) return null;
    const out = halfAt(f, fx, Math.min(fy, sheerAt(f, clamp(fx / f.L, -1, 1)))) + 0.03;
    if (out <= 0.03 || Math.abs(fz) > out) return null;
    const inside = this.wallAt(fx, fy), u = clamp(fx / f.L, -1, 1);
    if (Math.abs(fz) > inside || inside < 0.22) { // the sides, the stem and stern
      const port = this.built.port;
      // the gangway port: open above its sill on the side the gangplank is out (a gate shuts it otherwise)
      if (port && lx >= port.x0 && lx <= port.x1 && this.plank && this.plank.z1 * fz > 0) return ly < port.sill - 1e-6 ? this.y + port.sill : null;
      const rim = Math.max(sheerAt(f, u) + f.rail, this.decked ? (this.built.stand(lx) + 1.0) / g : this.built.stand(lx) / g + 1.0); // (on a ship, a metre over the deck whatever her size: more than a step)
      return fy < rim - 1e-6 ? this.y + rim * g : null;
    }
    // (a hair under each top is still the top: with the boat's own height added and taken off again, feet standing exactly
    // on a deck came out inside it on some frames, and were thrown up to the next cell of the world's grid)
    for (const q of this.built.solids) if (lx >= q.x0 && lx <= q.x1 && ly >= q.y0 && ly < q.y1 - 1e-6 && lz >= q.z0 && lz <= q.z1) return this.y + q.y1;
    if (fy < f.floor - 1e-6) return this.y + f.floor * g;
    for (const l of this.loads) if (ly >= l.at[1] && ly < topOf(l) - 1e-6 && over(l, lx, lz)) return this.y + topOf(l); // (you walk round the cargo, or climb on it)
    return null;
  }
  /** on the gangplank: its top there (world y), or null */
  private plankTop(x: number, y: number, z: number) {
    const p = this.plank!, [lx, ly, lz] = this.toLocal(x, y, z);
    if (Math.abs(lx - p.x) > 0.38) return null;
    const k = (lz - p.z0) / (p.z1 - p.z0);
    if (k < 0 || k > 1) return null;
    const h = p.y0 + (p.y1 - p.y0) * k;
    return ly >= h - 0.3 && ly < h - 1e-6 ? this.y + h : null;
  }
  /**
   * Run the gangplank out from the gangway port to whatever you can stand on beside her (a quay, a pier), or take it
   * in when she moves. `surf` gives the top of anything walkable at a point under a height (not the boats).
   */
  gangway(surf: (x: number, z: number, under: number) => number | null) {
    const port = this.built.port;
    const set = (p: Boat["plank"]) => { if (JSON.stringify(p) !== JSON.stringify(this.plank)) { this.plank = p; this.stirred = true; } };
    if (!port || !this.afloat || Math.abs(this.speed) > 0.08 || this.set > 0.05) { this.plankAt = [NaN, NaN, NaN]; set(null); return; }
    if (Math.hypot(this.x - this.plankAt[0]!, this.z - this.plankAt[1]!) < 0.15 && Math.abs(this.yaw - this.plankAt[2]!) < 0.02) return;
    this.plankAt = [this.x, this.z, this.yaw];
    const x = (port.x0 + port.x1) / 2, sill = port.sill, side = this.half(x, sill), wy = this.scene.waterY;
    let best: Boat["plank"] = null, bestD = Infinity;
    for (const sg of [-1, 1]) for (let d = 0.3; d <= 3.4 && d < bestD; d += 0.15) {
      const [wx, , wz] = this.fromLocal(x, 0, sg * (side + d)), top = surf(wx, wz, this.y + sill + 0.5);
      if (top === null || top < wy + 0.12 || top - this.y > sill + 0.5) continue;
      // (on the quay its last 0.35 m, sloping no steeper than 1 in 1.3)
      const y1 = top - this.y + 0.04, run = Math.max(d + 0.35, (sill - y1) * 1.3);
      if (run > d + 1.6) continue; // (too steep from here: a little further out it may be lower)
      best = { x, z0: sg * (side - 0.06), z1: sg * (side + run), y0: sill, y1 }; bestD = d;
    }
    set(best);
  }
  /** the gangplank: a cleated board with a hand rope each side on stanchions; a gate across the port where it isn't */
  private plankTris(t: Tris) {
    const port = this.built.port, p = this.plank;
    if (port) for (const sg of [-1, 1]) {
      if (p && p.z1 * sg > 0) continue;
      const w = this.half((port.x0 + port.x1) / 2, port.sill) - 0.05 * this.g;
      for (const h of [0.35, 0.75]) t.box(port.x0, port.sill + h * this.g, sg * w - 0.03, port.x1, port.sill + (h + 0.09) * this.g, sg * w + 0.03, SPAR_B);
      t.box((port.x0 + port.x1) / 2 - 0.03, port.sill, sg * w - 0.025, (port.x0 + port.x1) / 2 + 0.03, port.sill + 0.84 * this.g, sg * w + 0.025, SPAR_B);
    }
    if (!p) return;
    const dz = p.z1 - p.z0, dy = p.y1 - p.y0, L = Math.hypot(dz, dy), a: [number, number, number] = [0, dy / L, dz / L];
    const n: [number, number, number] = [0, a[2] * Math.sign(dz), -a[1] * Math.sign(dz)], nn = n[1] < 0 ? n.map((v) => -v) as [number, number, number] : n;
    const at = (k: number, up = 0): [number, number, number] => [p.x, p.y0 + dy * k + up, p.z0 + dz * k];
    const c = at(0.5, -0.04);
    t.obox(c, a, [1, 0, 0], nn, [L / 2, 0.36, 0.04], PLANK);
    for (let s = 0.3; s < L - 0.2; s += 0.34) { const q = at(s / L, 0.01); t.obox(q, a, [1, 0, 0], nn, [0.03, 0.34, 0.02], SPAR_B); } // cleats
    for (const sx of [-0.34, 0.34]) {
      for (const k of [0.04, 0.96]) { const q = at(k); rod(t, [q[0] + sx, q[1], q[2]], [q[0] + sx, q[1] + 0.9, q[2]], 0.022, SPAR_B); }
      const A = at(0.04, 0.88), B = at(0.96, 0.88); rod(t, [A[0] + sx, A[1], A[2]], [B[0] + sx, B[1], B[2]], 0.012, ROPE);
    }
  }
  /** a world point → the boat's own frame (level: pitch and roll left out) */
  toLocal(x: number, y: number, z: number) {
    const dx = x - this.x, dz = z - this.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [dx * c - dz * s, y - this.y, dx * s + dz * c] as const;
  }
  /** how far her deck, as drawn (pitched and rolled), is over where it would be if she lay level, at a world point */
  heaveAt(x: number, y: number, z: number) {
    const [lx, ly, lz] = this.toLocal(x, y, z), a = this.world(lx, ly, lz), d = this.toLocal(a[0]!, y, a[2]!);
    return this.world(2 * lx - d[0], ly, 2 * lz - d[2])[1]! - y; // (the plank that is now over that point)
  }
  /** the boat's own frame → the world (level) */
  fromLocal(lx: number, ly: number, lz: number) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.x + lx * c + lz * s, this.y + ly, this.z - lx * s + lz * c] as const;
  }
  // ── cargo ──
  private loadCache: (Load & { c: Cargo })[] | null = null;
  /** everything stowed aboard with its size and place (what had none is given one) */
  get loads() {
    if (this.loadCache) return this.loadCache;
    const out: (Load & { c: Cargo })[] = [], homeless: [Cargo, boolean][] = [];
    for (const [list, below] of [[this.hold, true], [this.deckLoad, false]] as const) for (const c of list) {
      if (c.at) out.push({ size: sizeOf(c), at: c.at, c }); else homeless.push([c, below]);
    }
    this.loadCache = out;
    for (const [c, below] of homeless) {
      // (nowhere left, in a boat she was traded into: on top of the first thing there)
      const s = sizeOf(c), b = this.built, p = (below ? b.holdSlots : b.deckSlots)[0] ?? b.holdSlots[0] ?? [0, this.deckY, 0];
      c.at = this.place(s, below) ?? [p[0]!, p[1]!, p[2]!, 0];
      out.push({ size: s, at: c.at, c });
    }
    return out;
  }
  /** where her passengers sit or stand (game/jobdesk.ts): no cargo is set down there */
  riders: readonly Clear[] = [];
  /** what a thing set down aboard has to fit round (game/stowage.ts) */
  private get inside(): Hull {
    const b = this.built, g = this.g, clear: Clear[] = [], e = this.seat as V3;
    const way = (s: { x: number; y: number; z: number } | null, r: number, why: string) => { if (s) clear.push({ x: s.x, y: s.y, z: s.z, r, why }); };
    way(b.hatch, 0.42, "Keep the ladder clear"); way(b.foot, 0.42, "Keep the ladder clear");
    clear.push({ x: e[0] + 0.35, y: e[1] - 1.6, z: e[2], r: 0.45, why: "Keep the helm clear" });
    if (b.port) for (const sg of [-1, 1]) { const x = (b.port.x0 + b.port.x1) / 2; clear.push({ x, y: this.deckY, z: sg * (this.half(x, b.port.sill) - 0.45), r: 0.42, why: "Keep the gangway clear" }); }
    if (this.crew) for (const c of b.crew.slice(0, this.crew)) way(c, 0.28, "The hands need room to work");
    clear.push(...this.riders);
    return { slabs: b.fittings.length ? [...b.solids, ...b.fittings] : b.solids, floor: this.floorY, wall: (x, y) => this.wallAt(x / g, y / g) * g, clear };
  }
  private get stockLoads(): Load[] { return this.stock.map((s) => ({ size: s.size, at: s.at, live: true })); }
  /** can a thing of this size stand at (x, z) in her frame, put there by someone standing at `feet`? (`far`: or that near to it) */
  spot(s: Size, x: number, z: number, yaw: number, feet: number, far = 0, extra: readonly Clear[] = []): Fit {
    const all = [...this.loads, ...this.stockLoads];
    return far ? near(this.inside, all, s, x, z, yaw, feet, far, extra) : fit(this.inside, all, s, x, z, yaw, feet, extra);
  }
  /** may an animal step to (x, z) at the height it stands at? */
  roams(me: Beast, x: number, z: number) {
    const f = fit(this.inside, [...this.loads, ...this.stock.filter((o) => o !== me).map((o) => ({ size: o.size, at: o.at, live: true }))], { ...me.size, hd: me.size.hw }, x, z, 0, me.at[1]);
    return f.ok && Math.abs(f.at[1] - me.at[1]) < 0.05;
  }
  /** a free place she finds herself, below or on deck: the plan's own slots first, stacked two or three high, then anywhere */
  place(s: Size, below: boolean): At | null {
    const b = this.built, feet = below ? this.floorY : this.deckY, slots = below ? b.holdSlots : b.deckSlots, h = this.inside, all = [...this.loads, ...this.stockLoads];
    for (const up of [0.1, 9]) for (const p of slots) { const f = fit(h, all, s, p[0], p[2], 0, feet); if (f.ok && f.at[1] < p[1] + up) return f.at; } // (side by side first, then on top)
    const mid = slots[0]?.[0] ?? 0, spots: [number, number][] = [];
    for (let x = -this.LH; x < this.LH; x += 0.35) for (let z = -this.form.B * this.g; z < this.form.B * this.g; z += 0.3) spots.push([x, z]);
    spots.sort((p, q) => Math.abs(p[0] - mid) - Math.abs(q[0] - mid));
    for (const [x, z] of spots) { const f = fit(h, all, s, x, z, 0, feet); if (f.ok && f.at[1] < feet + 1) return f.at; }
    return null;
  }
  /** a place for a thing near (x, z), wherever that is aboard on the level you stand on: the nearest that will do, turned another way if need be */
  berth(s: Size, x: number, z: number, yaw: number, feet: number, extra: readonly Clear[] = []): Fit | null {
    const h = this.inside, all = [...this.loads, ...this.stockLoads], B = this.form.B * this.g, spots: [number, number][] = [];
    for (const p of [...this.built.holdSlots, ...this.built.deckSlots]) spots.push([p[0], p[2]]);
    for (let a = -this.LH; a < this.LH; a += 0.2) for (let c = -B; c < B; c += 0.2) spots.push([a, c]);
    const far = (p: [number, number]) => Math.hypot(p[0] - x, p[1] - z); spots.sort((p, q) => far(p) - far(q));
    for (const clear of [extra, []]) for (const up of [0.6, 9]) for (const p of spots) for (const t of [yaw, 0, Math.PI / 2]) { const f = fit(h, all, s, p[0], p[1], t, feet, clear); if (f.ok && Math.abs(f.at[1] - feet) < up) return f; }
    return null;
  }
  /** load a crate: where its `at` says, else she finds it a place, below or on deck as `where` says (false when full) */
  stow(c: Cargo, where: "hold" | "deck" | "any" = "any") {
    if (c.kind === WELL) { // (the catch of a boat traded in)
      if (!this.well) return Object.keys(c.items).length === 0;
      for (const [k, n] of Object.entries(c.items)) { this.well.items[k] = (this.well.items[k] ?? 0) + n; this.well.ages[k] = Math.max(this.well.ages[k] ?? 0, c.ages?.[k] ?? 0); }
      return true;
    }
    if (!this.carries) return false;
    let below = !this.decked || where !== "deck";
    if (c.at) below = !this.decked || this.below(c.at[1]);
    else {
      const s = sizeOf(c);
      let at = this.place(s, below);
      if (!at && where === "any" && this.decked) { below = false; at = this.place(s, false); }
      if (!at) return false;
      c = { ...c, at };
    }
    (below ? this.hold : this.deckLoad).push(c); this.cargoChanged();
    return true;
  }
  /** is any cargo or animal within r of a point of the deck or a seat (her frame)? */
  cluttered(x: number, y: number, z: number, r: number) { return [...this.loads, ...this.stockLoads].some((l) => topOf(l) > y + 0.05 && l.at[1] < y + 1.6 && Math.hypot(l.at[0] - x, l.at[2] - z) < r + Math.min(l.size.hw, l.size.hd)); }
  /** what stands on a piece of cargo (it can't be taken out from under it) */
  piled(c: Cargo) { const l = this.loads.find((o) => o.c === c); return l ? onTop<Load>(l, [...this.loads, ...this.stockLoads]).length > 0 : false; }
  /** take one piece off her */
  take(c: Cargo) {
    this.hold = this.hold.filter((o) => o !== c); this.deckLoad = this.deckLoad.filter((o) => o !== c);
    this.cargoChanged();
  }
  /** take several off her at once (sold on the quay): what stood on them is set down again */
  takeAll(gone: ReadonlySet<Cargo>) {
    const loose = new Set<Cargo>(), all = this.loads, go = all.filter((l) => gone.has(l.c));
    for (const l of go) for (const o of onTop(l, all)) if (!gone.has(o.c) && !loose.has(o.c)) { loose.add(o.c); go.push(o); } // (and what stands on that)
    const keep = (c: Cargo) => !gone.has(c);
    this.hold = this.hold.filter(keep); this.deckLoad = this.deckLoad.filter(keep);
    for (const c of loose) c.at = undefined;
    this.cargoChanged();
  }
  /** everything aboard, as a save or a friend online has it */
  setCargo(hold: readonly Cargo[] = [], deck: readonly Cargo[] = []) {
    const w = hold.find((c) => c.kind === WELL); if (w && this.well) this.well = { items: { ...w.items }, ages: { ...w.ages } }; // (none told of: it is as it was)
    this.hold = hold.filter((c) => c.kind !== WELL); this.deckLoad = [...deck]; this.cargoChanged();
  }
  /** her hold as a save or a friend online is told of it: what is in her live well goes along */
  get manifest(): Cargo[] { return this.well ? [...this.hold, { kind: WELL, items: this.well.items, ages: this.well.ages }] : this.hold; }
  /** her live well, or the tubs, in her own frame */
  get wells(): readonly Solid[] { return this.built.wells; }
  /** the cargo was changed from outside (a friend online loaded or sold it): draw it afresh */
  cargoChanged() { this.cargoMesh = null; this.loadCache = null; this.stirred = true; this.reloaded = true; this.roomLeft = null; this.roomFor = null; }
  private roomLeft: number | null = null;
  private roomFor: boolean | null = null;
  /** is there room for one more crate? (sooner told than `room`) */
  get roomy() { return (this.roomFor ??= this.carries && !!(this.place(sizeOf({ kind: "crate" }), true) ?? (this.decked ? this.place(sizeOf({ kind: "crate" }), false) : null))); }
  /** about how many more crates would fit, below and on deck: nothing else limits what she carries */
  get room() { return (this.roomLeft ??= this.carries ? this.fits() : 0); }
  /** what is aboard, and what would fit besides */
  get capacity() { return this.hold.length + this.deckLoad.length + this.room; }
  /** crates set down in every free place, then on top of one another (as `place` does it), and counted */
  private fits() {
    const h = this.inside, all: Load[] = [...this.loads, ...this.stockLoads], s = sizeOf({ kind: "crate" }), spots = this.plan(); let n = 0;
    for (const feet of this.decked ? [this.floorY, this.deckY] : [this.floorY]) for (let pass = 0; pass < 3; pass++) {
      const had = n;
      for (const [x, z] of spots) { const f = fit(h, all, s, x, z, 0, feet); if (f.ok && f.at[1] > feet - 0.5 && f.at[1] < feet + 1) { all.push({ size: s, at: f.at }); n++; } }
      if (n === had) break;
    }
    return n;
  }
  /** places all over her: where her cargo is planned, then a grid */
  private plan(): [number, number][] {
    const out: [number, number][] = [...this.built.holdSlots, ...this.built.deckSlots].map((p) => [p[0], p[2]]), B = this.form.B * this.g;
    for (let x = -this.LH; x < this.LH; x += 0.35) for (let z = -B; z < B; z += 0.3) out.push([x, z]);
    return out;
  }
  /** take everything out of the hold and off the deck */
  unload() { const h = [...this.manifest, ...this.deckLoad]; this.setCargo(); if (this.well) this.well = { items: {}, ages: {} }; return h; }
  /** a crate on deck goes over the side (a storm's sea): one with nothing on it, nearest the rail */
  lose() {
    const free = this.loads.filter((l) => this.deckLoad.includes(l.c) && !onTop<Load>(l, [...this.loads, ...this.stockLoads]).length).sort((p, q) => Math.abs(q.at[2]) - Math.abs(p.at[2]));
    if (!free[0]) return null;
    this.take(free[0].c); return free[0].c;
  }
  /** a point of the world → her frame as she is drawn, pitched and rolled (the inverse of `world`) */
  toDrawn(x: number, y: number, z: number): V3 {
    const dx = x - this.x, dz = z - this.z, c = Math.cos(this.yaw), s = Math.sin(this.yaw), x1 = dx * c - dz * s, z2 = dx * s + dz * c, y2 = y - this.y;
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll), y1 = y2 * cr + z2 * sr, lz = -y2 * sr + z2 * cr, cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    return [x1 * cp + y1 * sp, -x1 * sp + y1 * cp, lz];
  }
  /** the crates, barrels and jars where they stand (her frame); a rope over those on deck with nothing on them */
  private cargo() {
    if (this.cargoMesh) return this.cargoMesh;
    const out: number[] = [];
    for (const l of this.loads) {
      const t = new Tris(), { hw, hd, h } = l.size, items = l.c.items;
      const covered = onTop<Load>(l, [...this.loads, ...this.stockLoads]).length > 0;
      let a = t.a;
      if (l.c.kind === "barrel") { // (plainer than the one in your arms: dozens may be aboard, and she is drawn every frame)
        for (const [y0, y1, r] of [[0, 0.2, 0.87], [0.2, 0.52, 1], [0.52, 0.72, 0.87]] as const) t.cylinder("y", 0, (y0 + y1) / 2, 0, hw * r, y1 - y0, 10, OAK, OAK_END);
        for (const y of [0.1, 0.62]) t.cylinder("y", 0, y, 0, hw * 0.9, 0.035, 10, HOOP);
      } else if (l.c.kind === "jar") {
        for (const [y0, y1, r] of [[0, 0.12, 0.6], [0.12, 0.44, 1], [0.44, 0.56, 0.7], [0.56, 0.68, 0.42]] as const) t.cylinder("y", 0, (y0 + y1) / 2, 0, hw * r, y1 - y0, 10, TERRA);
      } else a = covered ? [...crate()] : [...crate(), ...crateTop(items)]; // (what is in one that has another on it can't be seen)
      if (this.decked && l.c.kind !== "jar" && l.c.kind !== "barrel" && this.deckLoad.includes(l.c) && !covered) {
        const r = new Tris(), w = 0.014, o = 0.012; // (up one side, over the top and down the other, both ways)
        for (const sg of [-1, 1]) { r.box(-w, 0, sg * (hd + o / 2) - o / 2, w, h + 0.02, sg * (hd + o / 2) + o / 2, LASH); r.box(sg * (hw + o / 2) - o / 2, 0, -w, sg * (hw + o / 2) + o / 2, h + 0.02, w, LASH); }
        r.box(-w, h + 0.004, -hd, w, h + 0.02, hd, LASH); r.box(-hw, h + 0.004, -w, hw, h + 0.02, w, LASH);
        a = [...a, ...r.a];
      }
      const c = Math.cos(l.at[3]), n = Math.sin(l.at[3]);
      for (let i = 0; i < a.length; i += 6) out.push(l.at[0] + a[i]! * c + a[i + 2]! * n, l.at[1] + a[i + 1]!, l.at[2] - a[i]! * n + a[i + 2]! * c, a[i + 3]!, a[i + 4]!, a[i + 5]!);
    }
    return (this.cargoMesh = out);
  }

  /** the bow's direction on the ground */
  get fwd() { return [Math.cos(this.yaw), -Math.sin(this.yaw)] as const; }
  private at(lx: number, lz = 0) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.z - lx * s + lz * c] as const; }
  private ground(lx: number, lz = 0) { const [x, z] = this.at(lx, lz); return this.scene.heightAt(x, z); }
  /** the keel's depth (m below the waterline) */
  get draught() { return this.form.keel * this.g; }

  /** the hull's points the ground can touch: the keel's two ends, and the sides */
  private get feet() {
    const L = this.LH, B = this.form.B * this.g, e = 0.15 * this.k;
    return [[L - e, 0], [-L + e, 0], [0, 0.9 * B], [0, -0.9 * B], [0.52 * L, 0.62 * B], [0.52 * L, -0.62 * B], [-0.52 * L, 0.62 * B], [-0.52 * L, -0.62 * B]] as const;
  }
  /**
   * On the beach: sit on the rollers, nose following the ground. As she goes in, each end is borne by whichever is
   * higher, the ground or the water, so the bow lifts first while the stern still rides the sand; she is afloat only
   * when the water carries all of her (floated any sooner, her stern dropped into the sand and she stuck there).
   */
  private settle() {
    if (this.afloat) return;
    const wy = this.scene.waterY, dr = this.draught;
    if (this.shoal() <= wy - dr + 0.02) { this.afloat = true; this.y = wy; this.pitch = 0; return; }
    /** how high her waterline is held at a point `d` m deep (the rollers count for less as she leaves them for the water) */
    const held = (lx: number, lz: number, d: number) => { const over = this.ground(lx, lz) + d - wy; return over <= 0 ? wy : wy + over + ROLL_R * 2 * Math.min(1, over / 0.3); };
    const pts = [...this.feet, [0, 0] as const].map(([lx, lz]) => [lx, held(lx, lz, lz ? dr * 0.5 : dr)] as const); // (her sides are not as deep as her keel)
    const [[xb, hb], [xs, hs]] = pts as unknown as [readonly [number, number], readonly [number, number]], slope = (hb - hs) / (xb - xs), mid = (hb + hs) / 2;
    let lift = 0; // (a hump under her middle holds her up off both ends)
    for (const [lx, h] of pts) lift = Math.max(lift, h - (mid + slope * lx));
    this.y = mid + lift; this.pitch = Math.atan(slope);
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
    let h = -Infinity;
    for (const [lx, lz] of this.feet) h = Math.max(h, this.ground(lx, lz));
    return h;
  }
  /** is the ground holding her here, not the water? (a scrape on a shoal doesn't count: she can be rowed off it) */
  get aground() { return this.shoal() > this.scene.waterY - this.draught + 0.06; }
  /** how much of the hull's waterline is in something solid (the pier's deck, the quay), of 8 points round it */
  private blocked(w: Shore) {
    const L = this.LH, B = this.form.B * this.g; let n = 0;
    for (const [lx, lz] of [[L, 0], [-L, 0], [0, B], [0, -B], [0.6 * L, 0.75 * B], [0.6 * L, -0.75 * B], [-0.6 * L, 0.75 * B], [-0.6 * L, -0.75 * B]] as const) {
      const [x, z] = this.at(lx, lz);
      if (w.solid(x, this.scene.waterY + 0.15, z)) n++;
    }
    return n;
  }
  /** is she lying in something: aground, through a pier or a quay, or through another boat? (a save from before the
   * dock grew, or from before the berths fitted her) */
  fouled(w: Shore, others: readonly Boat[] = []) {
    if (!this.afloat) return false;
    if (this.shoal() > this.scene.waterY - this.draught + 0.02) return true; // (her keel on the ground)
    const wy = this.scene.waterY, near = others.filter((o) => o !== this && o.afloat && Math.hypot(o.x - this.x, o.z - this.z) < o.LH + this.LH);
    for (let i = -10; i <= 10; i++) {
      const lx = (i / 10) * this.LH * 0.97, half = this.half(lx, 0.3 * this.g);
      for (const k of [-1, -0.5, 0, 0.5, 1]) {
        const lz = k * half, [x, z] = this.at(lx, lz);
        if (Math.abs(k) < 1 && this.scene.heightAt(x, z) > wy - this.draught * 0.5) return true;
        if (w.solid(x, wy + 0.15, z) || w.solid(x, wy + 0.5, z)) return true;
        for (const o of near) { const [ox, , oz] = o.toLocal(x, wy, z); if (Math.abs(oz) < o.half(ox, 0.3 * o.g)) return true; }
      }
    }
    return false;
  }
  /** how far she can run on straight ahead before a shoal, a pier, another boat or the end of the sea stops her (m, up to `far`) */
  clearAhead(w: Shore, others: readonly Boat[], far: number) {
    const x = this.x, z = this.z, [fx, fz] = this.fwd, n0 = this.blocked(w), h0 = this.shoal(), lim = this.scene.waterY - this.draught + 0.02;
    const half = (this.scene.reach ?? this.scene.half) + OPEN_SEA, step = Math.max(0.8, this.LH * 0.4);
    let free = far;
    for (let d = step; d <= far; d += step) {
      this.x = x + fx * d; this.z = z + fz * d;
      const h = this.shoal();
      if ((h > lim && h > h0 + 1e-4) || this.blocked(w) > n0 || this.touches(others, x, z) || Math.abs(this.x) > half || Math.abs(this.z) > half) { free = d - step; break; }
    }
    this.x = x; this.z = z;
    return free;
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

  // ── the rig's controls ──
  /** a fore-and-aft rig (gaff or lateen), not a square one */
  private get foreAft() { return this.form.rig !== "square"; }
  /** the sail's trim range: a square sail's yard can only be braced so far round */
  get trimRange(): [number, number] { return this.foreAft ? [0.08, 1.45] : [0.6, Math.PI / 2]; }
  /** set more sail (or reef, or furl): one step up or down */
  setSail(dir: 1 | -1) {
    const i = SET_STEPS.findIndex((v) => Math.abs(v - this.setGoal) < 0.01), j = clamp((i < 0 ? 0 : i) + dir, 0, SET_STEPS.length - 1);
    this.setGoal = SET_STEPS[j]!; return j;
  }
  get setStep() { const i = SET_STEPS.findIndex((v) => Math.abs(v - this.setGoal) < 0.01); return i < 0 ? 0 : i; }
  /** let the anchor go (false: too deep for the rode, or already down) */
  dropAnchor(depth: number) {
    if (this.anchored || !this.afloat) return "down" as const;
    if (depth > this.form.rode * this.g) return "deep" as const;
    this.anchored = true; this.weighing = false; this.anchorAt = [this.x, this.z]; this.anchorT = 1; this.stirred = true;
    return "ok" as const;
  }
  /** start bringing the anchor up (it takes a few seconds; the hands help) */
  weigh() { if (this.anchored) this.weighing = true; }
  /** how long weighing takes (s) */
  get weighTime() { return this.form.id === "rowboat" ? 1.2 : !this.decked ? 2.2 : (this.crew > 0 ? 3 : 5.5); }

  /**
   * Steer it for a frame: `fwd` and `right` from the move stick (−1..1). Rowing: pull and turn. Sailing: haul the
   * sheets in (up) or ease them out (down), steer with the helm. Returns how much it turned (to turn the view with it).
   */
  drive(dt: number, fwd: number, right: number, w: Shore, t: number, wind: Wind, others: readonly Boat[] = [], idle = false) {
    if (!this.afloat) return 0;
    const was = { x: this.x, z: this.z, yaw: this.yaw }, n0 = this.blocked(w), h0 = this.shoal(), lim = this.scene.waterY - this.draught + 0.02, f = this.form;
    let heel = 0;
    // the wind in her own frame
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), wx = wind.x * c - wind.z * s, wz = wind.x * s + wind.z * c;
    this.windL = [wx, wz];
    // the anchor: going down, holding, coming up
    if (this.anchored) {
      if (this.weighing) { this.anchorT = Math.min(1, this.anchorT + dt / this.weighTime); if (this.anchorT >= 1) { this.anchored = false; this.weighing = false; this.anchorAt = null; } }
      else this.anchorT = Math.max(0, this.anchorT - dt / 1.2);
    }
    const held = this.anchored && !this.weighing;
    if (!this.sails) {
      if (!held) this.speed += fwd * 1.8 * dt;
      this.speed *= Math.exp(-dt * 0.7); this.speed = Math.max(-1.2, Math.min(f.top, this.speed));
      const want = -right * (0.5 + 0.25 * Math.min(1, Math.abs(this.speed))); // it turns standing still too (one oar back)
      this.turn += ((held ? 0 : want) - this.turn) * Math.min(1, dt * 3);
    } else {
      // how far off the wind she points (0 head to wind .. pi running before it); the sails go to leeward
      const off = Math.acos(clamp(-wx, -1, 1)), side = Math.sign(wz) || this.tack;
      if (side !== this.tack && off > 0.35) this.tack = side; // (the boom crosses over once she is through the wind)
      this.set += (this.setGoal - this.set) * Math.min(1, dt * 1.4);
      // the sheets: the stick hauls them in or eases them out; the hands trim them for you
      const [lo, hi] = this.trimRange;
      this.ideal = clamp(0.62 * (off - 0.6) + 0.14, lo, hi);
      if (Math.abs(fwd) > 0.2) this.trim -= Math.sign(fwd) * (Math.abs(fwd) - 0.2) * 1.0 * dt;
      else if (this.handsTrim) this.trim += (this.ideal - this.trim) * Math.min(1, dt * 0.9);
      this.trim = clamp(this.trim, lo, hi);
      const err = this.trim - this.ideal;
      this.eff = err > 0.13 ? Math.max(0, 1 - (err - 0.13) * 2.6) : err < -0.13 ? Math.max(0.2, 1 - (-err - 0.13) * 1.5) : 1;
      this.trimHint = this.set < 0.05 ? "" : err > 0.13 ? "luff" : err < -0.13 ? "stall" : "good";
      // a fore-and-aft rig points higher; a square rig runs best before the wind
      const pt = f.point, drive = sstep(pt, pt + 0.55, off) * (this.foreAft ? 1 - 0.18 * sstep(2.3, Math.PI, off) : 0.92 + 0.08 * sstep(2.0, Math.PI, off));
      this.upwind = off < pt * 0.92 && this.set > 0.05;
      // into the wind she works her way up slowly, however the sheets are set (well trimmed, a little faster), till the sails draw
      const beat = BEAT * (1 - drive * this.eff) * (1 - sstep(1.2, 1.9, off)) * (0.75 + 0.25 * this.eff);
      const power = this.set * wind.k;
      this.over = clamp((power - f.stiff) / 0.4, 0, 1);
      const want = held || idle || this.contact > 0 ? 0 : this.drag * f.top * (drive * this.eff + beat) * Math.pow(this.set, 0.7) * (0.55 + 0.45 * Math.min(1.2, wind.k)) * (1 - 0.55 * this.over);
      this.speed += (want - this.speed) * Math.min(1, dt * (want > this.speed ? 0.4 : 0.28));
      const steer = 0.22 + 0.4 * Math.min(1, Math.abs(this.speed) / 2);
      // (overpressed, she gripes up toward the wind)
      const gripe = this.over * 0.12 * -side;
      this.turn += ((held ? 0 : -right * steer + gripe) - this.turn) * Math.min(1, dt * 2.5);
      const drawing = this.set > 0.05 && this.eff > 0.3;
      this.full += ((this.upwind ? 0.35 : drawing ? Math.min(1, this.eff + 0.2) : 0) - this.full) * Math.min(1, dt * 2);
      const flap = (1 - this.full) * 0.12 * Math.sin(t * 9);
      this.boom += (this.tack * this.trim + flap - this.boom) * Math.min(1, dt * 2.5);
      heel = this.tack * this.full * this.set * drive * this.eff * (0.1 + 0.08 * wind.k) * (1 + 1.6 * this.over) * (1 - 0.6 * sstep(2.2, 3, off)) * (f.own ? f.own.heel : f.id === "jol" ? 1.3 : f.id === "smack" ? 1.1 : f.id === "lugger" ? 0.8 : 1);
    }
    if (held && this.anchorAt) { // the anchor holds her: she stops, and swings head to wind on her rode
      this.speed *= Math.exp(-dt * 1.6);
      const head = Math.atan2(wind.z, -wind.x); // (her yaw with the bow into the wind)
      let e = head - this.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
      this.turn += (clamp(e * 0.25, -0.15, 0.15) - this.turn) * Math.min(1, dt * 1.5);
      const ax = this.anchorAt[0] - this.x, az = this.anchorAt[1] - this.z, d = Math.hypot(ax, az), R = this.LH * 0.5;
      if (d > R) { this.x += (ax / d) * (d - R) * Math.min(1, dt * 2); this.z += (az / d) * (d - R) * Math.min(1, dt * 2); }
    }
    this.yaw += this.turn * dt;
    const [fx, fz] = this.fwd;
    this.contact = Math.max(0, this.contact - dt);
    for (const k of [0, 1] as const) this.fend[k] += ((this.contact > 0 ? this.fendTo[k] * 0.6 : 0) - this.fend[k]) * Math.min(1, dt * 2.5);
    this.x += (fx * this.speed + this.fend[0]) * dt; this.z += (fz * this.speed + this.fend[1]) * dt;
    // it may always move off a shoal, never further onto one; the pier, the quay and other boats stop it
    const stopped = () => { const h = this.shoal(); return (h > lim && h > h0 + 1e-4) || this.blocked(w) > n0 || !!this.touches(others, was.x, was.z); };
    if (stopped()) this.fendOff(was, stopped, dt);
    const half = (this.scene.reach ?? this.scene.half) + OPEN_SEA; // the open sea runs on past the edge of the world
    this.x = Math.max(-half, Math.min(half, this.x)); this.z = Math.max(-half, Math.min(half, this.z));
    this.wave(dt, t, heel);
    if (Math.abs(this.speed) > 0.02 || this.contact > 0 || this.yaw !== was.yaw) this.stirred = true;
    return this.yaw - was.yaw;
  }
  /** rise, fall, pitch and roll with the sea under her (`heel`: how far the sails lean her) */
  private wave(dt: number, t: number, heel: number) {
    // riding the waves (farm/sea.ts, the very ones drawn): the hull's middle rises and falls with the sea under it,
    // and it pitches and rolls with the slope between bow and stern, and side and side. A bigger hull spans more of a
    // wave, so it rides steadier.
    const st = seaClock(), sw = sky.swell, ch = sky.chop, [fx2, fz2] = this.fwd, L = this.LH * 0.8, B = Math.min(0.75 * this.k, this.form.B * this.g * 0.9);
    const H = (dx: number, dz: number) => waveHeight(this.x + dx, this.z + dz, st, sw, ch);
    const bow = H(fx2 * L, fz2 * L), stern = H(-fx2 * L, -fz2 * L), port = H(-fz2 * B, fx2 * B), stbd = H(fz2 * B, -fx2 * B);
    const mid = (bow + stern + port + stbd) / 4, k2 = Math.min(1, dt * 6);
    this.y += (this.scene.waterY + mid - 0.03 - this.y) * k2;
    this.roll += (0.035 * Math.sin(t * 0.9) * (1 - Math.min(1, sw * 3)) + Math.atan2(stbd - port, 2 * B) * 0.8 + this.turn * this.speed * 0.04 + heel - this.roll) * Math.min(1, dt * 3);
    this.pitch += (Math.atan2(bow - stern, 2 * L) * 0.85 + 0.018 * Math.sin(t * 1.1 + 1) * (1 - Math.min(1, sw * 3)) - this.speed * 0.008 - this.pitch) * k2;
  }
  /** carried along a course that is known to be clear, under sail (the ferry: game/ferry.ts): put there, and riding the waves */
  glide(dt: number, t: number, x: number, z: number, yaw: number, speed: number, set: number) {
    this.turn = dt > 0 ? (yaw - this.yaw) / dt : 0;
    this.x = x; this.z = z; this.yaw = yaw; this.speed = speed; this.afloat = true; this.stirred = true;
    this.set = this.setGoal = set; this.full = set; this.boom = 1.35;
    this.wave(dt, t, 0);
  }
  /** seconds left of being fended off after she touched something (one knock for a whole scrape) */
  private contact = 0;
  /** how she is being fended off (m/s over the ground), and where to */
  private fend: [number, number] = [0, 0]; private fendTo: [number, number] = [0, 0];
  /**
   * She has run against something: she loses her way, and is fended off, slowly, whichever way has the most room (so
   * she can always turn away from a pier, or be poled off a shore). The push builds up and dies away over a second or
   * so, and she never bounces: thrown back each time the sails put her on again, she shook where she lay.
   */
  private fendOff(was: { x: number; z: number; yaw: number }, stopped: () => boolean, dt: number) {
    if (Math.abs(this.speed) > 0.6 && this.contact <= 0) this.bump = 1;
    const push = Math.hypot(this.fend[0], this.fend[1]), fresh = this.contact <= 0 || (this.speed === 0 && push > 0.05), now = { x: this.x, z: this.z, yaw: this.yaw }, slow = Math.exp(-dt * 6);
    const free = (x: number, z: number, yaw: number) => { this.x = x; this.z = z; this.yaw = yaw; return !stopped(); };
    this.contact = 1.2;
    if (fresh) { // of eight ways, the one with the most water, where she could also turn as she wants to
      let best: [number, number] = [0, 0], room = Infinity;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
        if (!free(was.x + dx * 0.05, was.z + dz * 0.05, was.yaw)) continue;
        const r = (free(was.x + dx, was.z + dz, was.yaw) ? 0 : 8) + (free(was.x + dx, was.z + dz, now.yaw + this.turn) ? 0 : 4) + this.shoal();
        if (r < room - 1e-3) { room = r; best = [dx, dz]; }
      }
      this.fendTo = best;
    }
    this.turn *= slow;
    if (free(now.x, now.z, was.yaw)) return; // (it was only the turn: straight on)
    this.speed = 0;
    if (free(was.x + this.fend[0] * dt, was.z + this.fend[1] * dt, now.yaw) || free(was.x + this.fend[0] * dt, was.z + this.fend[1] * dt, was.yaw)) return;
    this.fend = [0, 0]; this.x = was.x; this.z = was.z; this.yaw = was.yaw;
  }
  /** no one aboard: it drifts to a stop; the sails flap loose unless furled (the anchor still holds) */
  drift(dt: number, w: Shore, t: number, wind: Wind, others: readonly Boat[]) {
    if (!this.afloat || (!this.stirred && this.pushed === 0)) return;
    this.drive(dt, 0, 0, w, t, wind, others, true);
    this.speed *= Math.exp(-dt * 0.8); this.turn *= Math.exp(-dt * 2);
  }
  /** still enough to rest with the moored boats (drawn once, rocked by the swell on the GPU) */
  get resting() { return this.afloat && !this.cut && !this.airy && sky.swell + sky.chop * CHOP_H < 0.12 && Math.abs(this.speed) < 0.03 && Math.abs(this.turn) < 0.01 && this.contact <= 0 && this.set < 0.05 && !(this.anchored && this.anchorT > 0) && !this.weighing; }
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
  /** the seat (the boat's own frame) the eye is over, 1.6 m above the sitter's feet */
  get seat() { const e = this.form.helm.eye, g = this.g; return [e[0] * g, e[1] * g, e[2] * g]; }
  /**
   * The sitter's own space (farm/character.ts: y up, facing the bow, feet 1.6 m under the eye) in the world, and in
   * it: the seat's height, the right oarlock (the left is its mirror) and the tiller's end (or the wheel's spokes),
   * swung by `tiller` (rad).
   */
  sitter(tiller = 0) {
    const [sx, sy, sz] = this.seat as [number, number, number], oy = sy - 1.6, O = this.world(sx, oy, sz), k = this.k, g = this.g, h = this.form.helm;
    const ax = (lx: number, ly: number, lz: number) => { const p = this.world(sx + lx, oy + ly, sz + lz); return [p[0]! - O[0]!, p[1]! - O[1]!, p[2]! - O[2]!]; };
    // the sitter's x is the boat's +z, their y its y, their z its −x
    const toMe = (bx: number, by: number, bz: number): [number, number, number] => [bz - sz, by - oy, -(bx - sx)];
    const bench = (this.form.id === "rowboat" ? 0.23 * k : this.decked ? oy + h.bench * g : (this.form.floor + h.bench) * g); // (a ship's helm may be on a raised deck)
    let hand: [number, number, number];
    if (this.foreAft) { const L = 1.05 * g; hand = toMe(h.hand[0] * g + L * Math.cos(tiller), h.hand[1] * g, L * Math.sin(tiller)); }
    else if (h.wheel) hand = toMe(h.hand[0] * g, h.hand[1] * g + 0.2 * Math.sin(tiller), 0.25 + 0.2 * Math.cos(tiller));
    else hand = toMe(h.hand[0] * g, h.hand[1] * g, 0.3 + 0.4 * Math.sin(tiller));
    return {
      frame: { m: [...ax(0, 0, 1), ...ax(0, 1, 0), ...ax(-1, 0, 0)], t: O as [number, number, number] },
      seatY: bench - oy,
      lock: toMe(sx + 0.38 * k, 0.5 * k, 0.765 * k),
      tiller: hand,
    };
  }
  get faceBow() { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return Math.atan2(-c, s); }
  /** the deepest water round it (for what bites) */
  depth() { return this.scene.waterY - this.ground(0); }

  // ── drawing ──
  /** the fixed hull (cut away to see below deck, when `cut`) */
  private hullTris() {
    if (this.airy && this.built.roof) return (this.airyTris ??= this.bare());
    if (!this.cut) return this.built.tris;
    return (this.cutTris ??= below(this.built.tris, this.cutY));
  }
  /** the boat in its own frame: hull, cargo, oars, anchor, rig and sails (6-float vertices) */
  private local(t: number) {
    const tr = new Tris();
    if (this.rig === "oars" && !this.rowing) for (const z of [-0.18, 0.18]) { const k = this.k; tr.box(-1.4 * k, 0.24, z - 0.025, 1.45 * k, 0.27, z + 0.025, OAR); tr.box(1.1 * k, 0.235, z - 0.07, 1.45 * k, 0.255, z + 0.07, BLADE); }
    this.anchorGear(tr);
    if (!this.cut) this.plankTris(tr);
    if (this.sails && !this.cut) this.rigging(tr, t);
    const hull = this.hullTris(), cargo = this.hold.length || this.deckLoad.length ? this.cargo() : [];
    return hull.concat(this.cut ? below(cargo, this.cutY) : cargo, tr.a);
  }
  /** the anchor: at the cathead when stowed, its rode down into the water while it is out */
  private anchorGear(t: Tris) {
    const [cx, cy, cz] = this.built.cathead, s = Math.max(0.35, this.k * 0.42), down = 1 - this.anchorT;
    if (this.anchored || this.anchorT < 1) {
      const deep = -0.6 - down * 2.5;
      rod(t, [cx, cy, cz], [cx + 0.5 * s, deep, cz + 0.2 * s], 0.012 + 0.006 * this.k, ROPE);
      if (this.anchorT > 0.15) this.anchorShape(t, cx + 0.5 * s, deep + (this.anchorT - 0.15) * (cy - deep) * 1.15, cz + 0.2 * s, s);
    } else this.anchorShape(t, cx + 0.04, cy - 0.55 * s, cz + 0.05 * Math.sign(cz || 1), s);
  }
  private anchorShape(t: Tris, x: number, y: number, z: number, s: number) {
    t.box(x - 0.03 * s, y - 0.5 * s, z - 0.03 * s, x + 0.03 * s, y + 0.5 * s, z + 0.03 * s, IRON); // the shank
    t.box(x - 0.32 * s, y + 0.42 * s, z - 0.038 * s, x + 0.32 * s, y + 0.48 * s, z + 0.038 * s, SPAR_B); // the stock
    rod(t, [x, y - 0.5 * s, z], [x - 0.3 * s, y - 0.25 * s, z], 0.03 * s, IRON); rod(t, [x, y - 0.5 * s, z], [x + 0.3 * s, y - 0.25 * s, z], 0.03 * s, IRON); // the arms
    t.box(x - 0.06 * s, y + 0.5 * s, z - 0.06 * s, x + 0.06 * s, y + 0.6 * s, z + 0.06 * s, IRON); // the ring
  }
  /** yards, booms, gaffs and the sails themselves, trimmed and set as they are now, and a pennant */
  private rigging(tr: Tris, t: number) {
    const g = this.g, look = this.look, cloth = SAILS[look.sail ?? (this.form.own ? this.form.own.sail : this.form.id === "cog" ? "stripes" : this.form.id === "smack" ? "slate" : this.form.id === "lugger" ? "ochre" : this.form.id === "jol" ? "tan" : "linen")];
    const a = Math.abs(this.boom), sd = Math.sign(this.boom) || this.tack;
    const cx = -Math.cos(a), cz = sd * Math.sin(a), nx = Math.sin(a), nz = sd * Math.cos(a); // chord (luff → leech) and belly direction
    const draft = 0.1 + 0.12 * this.full, flap = (1 - this.full) * 0.16, set = this.set;
    const dark = cloth[0][0] + cloth[0][1] < 1.1, emb = dark ? EMBLEM_ON_DARK : EMBLEM_RGB;
    let sail = -1;
    const sheet = (n: number, m: number, P: (u: number, v: number) => V3, col: (i: number, j: number) => RGB) => {
      sail++;
      if (this.sight) {
        let hit = false;
        for (let i = 0; i < 4 && !hit; i++) for (let j = 0; j < 4 && !hit; j++) {
          const q = [P(i / 4, j / 4), P((i + 1) / 4, j / 4), P((i + 1) / 4, (j + 1) / 4), P(i / 4, (j + 1) / 4)] as const;
          hit = this.sight.some(([a, b]) => crosses(a, b, q[0], q[1], q[2]) || crosses(a, b, q[0], q[2], q[3]));
        }
        if (hit) this.inWay.set(sail, t);
        const last = this.inWay.get(sail);
        if (last !== undefined && t - last >= 0 && t - last < 0.5) return;
      }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const q = [P(i / n, j / m), P((i + 1) / n, j / m), P((i + 1) / n, (j + 1) / m), P(i / n, (j + 1) / m)];
        const c = col(i, j);
        tr.tri(q[0]!, q[1]!, q[2]!, c); tr.tri(q[0]!, q[2]!, q[3]!, c);
      }
    };
    const ripple = (u: number, v: number) => flap * Math.sin(t * 11 + u * 7 + v * 3);
    for (const sp of this.form.sails as SailPlan[]) {
      if (sp.kind === "square") {
        const mx = sp.x * g, yy = sp.yard * g, W = sp.w * g, drop = (sp.yard - sp.foot) * g * (0.3 + 0.7 * set);
        // the yard across the mast along the sail's chord (braced round by the trim)
        rod(tr, [mx - cx * W - 0.15, yy, -cz * W], [mx + cx * W + 0.15, yy, cz * W], 0.06 * Math.max(1, g * 1.3) * (W > 3 ? 1.3 : W < 1.5 ? 0.6 : 1), SPAR);
        if (set < 0.04) { tr.tube([mx - cx * W * 0.95, yy - 0.12, -cz * W * 0.95], [mx + cx * W * 0.95, yy - 0.12, cz * W * 0.95], 0.13 * g + 0.05, 0.13 * g + 0.05, 6, cloth[0]); continue; }
        const P = (u: number, v: number): V3 => {
          const s = (u - 0.5) * 2 * W, b = Math.sin(Math.PI * u) * (draft * this.full + ripple(u, v)) * 2.2 * Math.sin(Math.PI * (0.12 + 0.88 * v)) * Math.max(1, g);
          return [mx + cx * s + nx * b, yy - 0.08 - v * drop, cz * s + nz * b];
        };
        sheet(8, 6, P, (i, j) => (sp.emblem && emblemAt(look.emblem ?? (this.form.id === "cog" ? "lions" : "none"), i, j, 8, 6) ? emb : look.sail === "stripes" || (!look.sail && (this.form.own?.striped || this.form.id === "cog")) ? cloth[i % 2]! : cloth[(i + j) % 4 === 0 ? 1 : 0]!));
        // sheets from the clews down to the rail
        for (const u of [0, 1]) { const p = P(u, 1); rod(tr, p, [p[0] * 0.8 - 0.4, (this.form.deck ?? 0.5) * g + 0.6, Math.sign(p[2] || 1) * this.form.B * g * 0.9], 0.012, ROPE); }
      } else if (sp.kind === "gaff") {
        const mx = sp.x * g, by = sp.boom * g, BL = sp.boomLen * g, th = (sp.boom + (sp.throat - sp.boom) * (0.45 + 0.55 * set)) * g;
        const gl = Math.hypot(sp.peak[0] - sp.x, sp.peak[1] - sp.throat) * g, ga = Math.atan2(sp.peak[1] - sp.throat, -(sp.peak[0] - sp.x)); // the gaff's length and rise
        const tack: V3 = [mx, by + 0.05, 0], clew: V3 = [mx + cx * BL, by + 0.05, cz * BL];
        const throat: V3 = [mx, th, 0], peak: V3 = [mx + cx * gl * Math.cos(ga), th + gl * Math.sin(ga) * (0.4 + 0.6 * set), cz * gl * Math.cos(ga)];
        rod(tr, [mx, by, 0], [mx + cx * BL, by, cz * BL], 0.045, SPAR); // the boom
        rod(tr, throat, peak, 0.04, SPAR); // the gaff
        if (set < 0.04) { tr.tube([mx + cx * 0.2, by + 0.1, cz * 0.2], [mx + cx * BL * 0.9, by + 0.1, cz * BL * 0.9], 0.11, 0.08, 6, cloth[0]); continue; }
        const P = (u: number, v: number): V3 => { // u luff → leech, v foot → head (a bilinear patch on the four corners)
          const lo = [tack[0] + (clew[0] - tack[0]) * u, tack[1] + (clew[1] - tack[1]) * u, tack[2] + (clew[2] - tack[2]) * u];
          const hi = [throat[0] + (peak[0] - throat[0]) * u, throat[1] + (peak[1] - throat[1]) * u, throat[2] + (peak[2] - throat[2]) * u];
          const b = Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.7 * v)) * (draft * this.full + ripple(u, v)) * 1.6;
          return [lo[0]! + (hi[0]! - lo[0]!) * v + nx * b, lo[1]! + (hi[1]! - lo[1]!) * v, lo[2]! + (hi[2]! - lo[2]!) * v + nz * b];
        };
        sheet(6, 6, P, (i, j) => (emblemAt(look.emblem, i, 5 - j, 6, 6) ? emb : cloth[look.sail === "stripes" ? j % 2 : i % 3 === 2 ? 1 : 0]!));
        rod(tr, clew, [-this.LH + 0.3, (this.form.floor + 0.8) * g, 0], 0.01, ROPE); // the mainsheet
      } else if (sp.kind === "lateen") { // (the yard turns about the mast: its peak goes to leeward, its fore end to windward)
        const mx = sp.x * g, mast = this.form.masts.reduce((a, m) => (Math.abs(m.x - sp.x) < Math.abs(a.x - sp.x) ? m : a)), at = (q: readonly [number, number]): V3 => { const d = (sp.x - q[0]) * g; return [mx + cx * d, q[1] * g, cz * d]; };
        // the yard lies on the mast's lee side
        const F = at(sp.fore), K = at(sp.peak), T = at(sp.tack), C2 = at(sp.clew), off = 0.12 * g;
        for (const q of [F, K, T, C2]) { q[0] += nx * off; q[2] += nz * off; }
        const Y = (u: number): V3 => [F[0] + (K[0] - F[0]) * u, F[1] + (K[1] - F[1]) * u, F[2] + (K[2] - F[2]) * u];
        tr.tube(Y(-0.05), Y(0.45), 0.065 * g, 0.06 * g, 6, SPAR); tr.tube(Y(0.45), Y(1.05), 0.06 * g, 0.032 * g, 6, SPAR);
        const sling = Y((sp.fore[0] - sp.x) / (sp.fore[0] - sp.peak[0]));
        tr.cylinder("y", mx + nx * off * 0.5, sling[1], nz * off * 0.5, 0.13 * g, 0.12 * g, 6, ROPE); // (the parrel holding it to the mast)
        rod(tr, sling, [(mast.x + (mast.lean ?? 0)) * g, (mast.top - 0.35) * g, 0], 0.012, ROPE); // the halyard
        const lee = (p: V3): V3 => [p[0] * g, p[1] * g, sd * p[2] * g], quarter: V3 = sp.vang ? lee(sp.vang) : [-this.LH * 1.02, 1.95 * g, 0];
        rod(tr, Y(0.98), quarter, 0.011, ROPE); // the vang from the yard's peak to the stern
        if (set < 0.04) { // furled along the yard, tied every so often
          const L = (u: number): V3 => { const p = Y(u); return [p[0], p[1] - 0.13 * g, p[2]]; };
          tr.tube(L(0.04), L(0.5), 0.09 * g, 0.12 * g, 6, cloth[0]); tr.tube(L(0.5), L(0.95), 0.12 * g, 0.05 * g, 6, cloth[0]);
          for (const u of [0.15, 0.35, 0.55, 0.75, 0.9]) { const p = L(u); tr.box(p[0] - 0.03, p[1] - 0.14 * g, p[2] - 0.13 * g, p[0] + 0.03, p[1] + 0.12 * g, p[2] + 0.13 * g, ROPE); }
          continue;
        }
        const drop = 0.25 + 0.75 * set; // (reefed, the foot is gathered up toward the yard)
        const P = (u: number, v: number): V3 => { // u luff → leech, v yard → foot
          const hi = Y(0.02 + 0.95 * u), lo: V3 = [T[0] + (C2[0] - T[0]) * u, T[1] + (C2[1] - T[1]) * u, T[2] + (C2[2] - T[2]) * u], w = v * drop;
          const b = Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.1 + 0.75 * v)) * (draft * this.full + ripple(u, v)) * 2.4 * g;
          const hollow = -0.3 * g * u * Math.sin(Math.PI * v), sag = -0.14 * g * v * Math.sin(Math.PI * u); // (the leech cut hollow, the foot round)
          return [hi[0] + (lo[0] - hi[0]) * w + nx * b + cx * hollow, hi[1] - 0.05 * g + (lo[1] - hi[1]) * w + sag, hi[2] + (lo[2] - hi[2]) * w + nz * b + cz * hollow];
        };
        sheet(9, 6, P, (i, j) => (!sp.off && emblemAt(look.emblem ?? (this.form.id === "lugger" ? "sun" : undefined), 8 - i, j, 9, 6) ? emb : cloth[look.sail === "stripes" || !look.sail ? i % 2 : i % 3 === 2 ? 1 : 0]!));
        rod(tr, P(1, 1), sp.sheet ? lee(sp.sheet) : [-this.LH * 0.93, 2.02 * g, sd * 0.9 * g], 0.012, ROPE); // the sheet, back to the quarter
        rod(tr, P(0, 1), sp.lead ? [sp.lead[0] * g, sp.lead[1] * g, 0] : [T[0] + 0.1 * g, (sheerAt(this.form, sp.tack[0] / this.form.L) + 0.02) * g, T[2] * 0.8], 0.012, ROPE); // the tack line
      } else { // the jib on the forestay, its clew to leeward
        const cloth = sp.own && !look.sail ? SAILS.linen : SAILS[look.sail ?? "linen"]!;
        const T: V3 = [sp.tack[0] * g, sp.tack[1] * g, 0], Hd: V3 = [sp.head[0] * g, sp.head[1] * g, 0];
        if (set < 0.3) { tr.tube(T, [T[0] + (Hd[0] - T[0]) * 0.3, T[1] + (Hd[1] - T[1]) * 0.3, 0], 0.07, 0.05, 5, cloth[0]); continue; }
        const ja = Math.min(1.1, a * 0.85), C2: V3 = [sp.clewX * g + (1 - Math.cos(ja)) * 0.5, sp.clewY * g, sd * Math.sin(ja) * (T[0] - sp.clewX * g) * 0.55];
        const P = (u: number, v: number): V3 => { // u along the foot, v up toward the head
          const lo = [T[0] + (C2[0] - T[0]) * u, T[1] + (C2[1] - T[1]) * u, T[2] + (C2[2] - T[2]) * u];
          const b = Math.sin(Math.PI * u) * (1 - v) * (draft * this.full + ripple(u, v)) * 1.3;
          return [lo[0]! + (Hd[0] - lo[0]!) * v + nx * b * 0.3, lo[1]! + (Hd[1] - lo[1]!) * v, lo[2]! + (Hd[2] - lo[2]!) * v + sd * b];
        };
        sheet(4, 4, P, (i) => cloth[i % 2 ? 1 : 0]!);
      }
    }
    // a pennant streaming downwind from the masthead (and the flag you chose)
    const m = this.masthead, col = look.flag ? hex(look.flag) : hex("#b8432f"), [wx, wz] = this.windL, wl = Math.hypot(wx, wz) || 1;
    const dx = wx / wl, dz = wz / wl, L = 1.2 + this.k * 0.5, wave = (q: number) => 0.12 * q * Math.sin(t * 7 - q * 4);
    for (let i = 0; i < 6; i++) {
      const q0 = i / 6, q1 = (i + 1) / 6, h0 = 0.22 * (1 - q0) * Math.max(1, this.k * 0.5), h1 = 0.22 * (1 - q1) * Math.max(1, this.k * 0.5);
      const A: V3 = [m[0] + dx * L * q0 - dz * wave(q0), m[1] + 0.1, m[2] + dz * L * q0 + dx * wave(q0)], B: V3 = [m[0] + dx * L * q1 - dz * wave(q1), m[1] + 0.1, m[2] + dz * L * q1 + dx * wave(q1)];
      tr.quad(A, B, [B[0], B[1] - h1, B[2]], [A[0], A[1] - h0, A[2]], col);
    }
    if (look.bunting) { // a line of little flags from the bow up to the masthead and down to the stern
      const bow: V3 = [this.LH * 0.98, sheerAt(this.form, 1) * g + 0.2, 0], stern: V3 = [-this.LH * 0.95, sheerAt(this.form, -1) * g + 0.2, 0];
      const cols = [hex("#e0b43c"), hex("#2f6fa8"), hex("#c0452f"), hex("#3b7d5c"), hex("#f3eee2")];
      let k = 0;
      for (const [p, q] of [[bow, m], [m, stern]] as const) for (let i = 0; i < 10; i++) {
        const u0 = i / 10, u1 = (i + 1) / 10, sag = (u: number) => -Math.sin(Math.PI * u) * 0.3;
        const A: V3 = [p[0] + (q[0] - p[0]) * u0, p[1] + (q[1] - p[1]) * u0 + sag(u0), 0], B: V3 = [p[0] + (q[0] - p[0]) * u1, p[1] + (q[1] - p[1]) * u1 + sag(u1), 0];
        tr.tri(A, B, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 0.28, 0.02 * Math.sin(t * 5 + i)], cols[k++ % cols.length]!);
      }
    }
  }

  /** the boat as 7-float vertices, as it is now */
  mesh(out: number[], t: number) {
    const h = this.local(t);
    // (`world`, its turns worked out once: a full hold is hundreds of thousands of corners, every frame)
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cr = Math.cos(this.roll), sr = Math.sin(this.roll), c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    let o = out.length; const all = h.length; out.length = o + (all / 6) * 7;
    for (let i = 0; i < all; i += 6) {
      const lx = h[i]!, ly = h[i + 1]!, lz = h[i + 2]!, x1 = lx * cp - ly * sp, y1 = lx * sp + ly * cp, z2 = y1 * sr + lz * cr;
      out[o++] = this.x + x1 * c + z2 * s; out[o++] = this.y + y1 * cr - lz * sr; out[o++] = this.z - x1 * s + z2 * c; out[o++] = h[i + 3]!; out[o++] = h[i + 4]!; out[o++] = h[i + 5]!; out[o++] = 41;
    }
    if (this.cut) return;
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
   *  - at her mooring or at anchor: one white all-round anchor light where it is best seen (rule 30): at the
   *    masthead of a sailing boat, on the rowboat's stern staff.
   * Port is the boat's −z side (own +x is the bow, y up: +z lies to starboard).
   */
  nav(moored: boolean) {
    moored = moored || (this.anchored && !this.weighing);
    const key = `${moored}${this.afloat}`;
    let c = this.navCache.get(key);
    if (c) return c;
    const t = new Tris(), lamps: NavLamp[] = [], k = this.k, LH = this.LH, f = this.form, g = this.g;
    const lamp = (x: number, y: number, z: number, col: "red" | "green" | "white", s = 1, screen = 0) => {
      const gl = col === "red" ? NAV_RED : col === "green" ? NAV_GREEN : NAV_WHITE, a = 0.05 * s, h = 0.07 * s;
      t.box(x - a - 0.012, y + h, z - a - 0.012, x + a + 0.012, y + h + 0.03, z + a + 0.012, IRON);
      t.box(x - a, y - h, z - a, x + a, y + h, z + a, gl);
      t.box(x - a - 0.01, y - h - 0.025, z - a - 0.01, x + a + 0.01, y - h, z + a + 0.01, IRON);
      if (screen) t.box(x - a - 0.05, y - h - 0.03, z - screen * (a + 0.03), x + a + 0.02, y + h + 0.03, z - screen * (a + 0.012), SCREEN); // (the inboard screen)
      lamps.push({ p: [x, y, z], c: col });
    };
    const sternTop = sheerAt(f, -1) * g;
    const stern = () => { // a short staff on the stern post with the white light at its top
      const x = -LH + 0.06 * k, y0 = sternTop + 0.05;
      t.box(x - 0.015, y0 - 0.1, -0.015, x + 0.015, y0 + 0.42, 0.015, IRON);
      t.box(x - 0.015, y0 + 0.4, -0.015, x + 0.1, y0 + 0.43, 0.015, IRON);
      lamp(x + 0.1, y0 + 0.31, 0, "white");
    };
    if (!this.sails) { if (this.afloat || moored) stern(); }
    else if (moored) { const m = this.masthead; lamp(m[0], m[1] + 0.08, 0, "white"); }
    else {
      const x = LH * 0.42, y = (sheerAt(f, 0.42) + f.rail) * g + 0.1, w = this.half(x, sheerAt(f, 0.42) * g) + 0.06;
      lamp(x, y, -w, "red", 1, -1); lamp(x, y, w, "green", 1, 1);
      for (const z of [-w, w]) t.box(x - 0.02, y - 0.35, z - 0.012, x + 0.02, y - 0.08, z + 0.012, IRON); // (their brackets)
      stern();
      if (this.decked) { const m = this.masthead; lamp(m[0] + 0.24, m[1] - 0.35, 0, "red", 1.2); lamp(m[0] + 0.24, m[1] - 0.75, 0, "green", 1.2); }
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
    this.pitch = 0; this.roll = 0; this.y = this.scene.waterY; this.boom = 0; this.full = 0; this.stirred = false; this.reloaded = false;
    put(this.local(0), this.x, this.y, this.z, this.yaw, out, 77);
    put(this.nav(true).tris, this.x, this.y, this.z, this.yaw, out, 77);
  }
  /** the water inside the hull, as a depth-only lid just over the waterline (so the sea is not drawn in the boat) */
  dry(out: number[], level = false) {
    if (!this.afloat && !this.pushed) return; // (part way in, her bow is in the water already)
    // (cut away below deck, the lid goes up to the cut: heeled, the lee side of her hold floor is under the sea's level,
    // and the camera looks down into the hold from above the cut)
    // (a beamy open boat, heeled: the lid rises with the sea along her lee side, or it shows over her floorboards)
    const heeled = (this.form.id === "smack" || this.form.id === "lugger" || (this.form.own && this.LH > 4)) && !level ? clamp(Math.abs(this.roll) * this.form.B * this.g + 0.08, 0.1, this.form.sheer * this.g * 0.7) : 0.1;
    // (an open Norse hull in a big sea: the crests stand above her floorboards, so the lid rises with the swell)
    const swamp = this.form.own && !level ? Math.min(sky.swell * 0.7, this.form.sheer * this.g * 0.6) : 0;
    const N = 18, y = this.cut ? this.cutY : Math.min(level ? 0.012 : Math.max(heeled, swamp), this.decked ? this.floorY - 0.04 : 9), LH = this.LH, at = (i: number) => -LH + ((2 * LH) * i) / N;
    const W = level ? (lx: number, ly: number, lz: number) => { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + lx * c + lz * s, this.scene.waterY + ly, this.z - lx * s + lz * c]; } : this.world.bind(this);
    for (let i = 0; i < N; i++) {
      const x0 = at(i), x1 = at(i + 1), yi = this.cut || y > 0.1 ? y : 0.02, w0 = this.inner(x0, yi) * 0.97, w1 = this.inner(x1, yi) * 0.97;
      if (w0 <= 0 && w1 <= 0) continue;
      const P = [W(x0, y, -w0), W(x1, y, -w1), W(x1, y, w1), W(x0, y, w0)];
      for (const q of [P[0], P[1], P[2], P[0], P[2], P[3]]) out.push(q![0]!, q![1]!, q![2]!, 0, 0, 0, 1);
    }
  }
  /** somewhere to step out: land, a pier deck or water shallow enough to wade, within reach of the side */
  landing(w: Shore): number[] | null {
    let best: number[] | null = null, bestY = -Infinity;
    const wy = this.scene.waterY, sea = this.scene.sea, B = this.form.B * this.g, r0 = 0.5 + Math.max(this.LH * 0.35, B);
    for (let r = r0; r <= r0 + 2.1 + this.LH * 0.3; r += 0.35) for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2, x = this.x + Math.cos(a) * r, z = this.z + Math.sin(a) * r;
      let top = this.scene.heightAt(x, z);
      for (let y = wy + 1.5; y > top; y -= 0.05) if (w.solid(x, y, z)) { top = y + 0.05; break; } // a deck over the ground
      if (top < wy - (sea ? sea.wade - 0.25 : 0.5) || top > wy + 1.6) continue;
      const score = top - r * 0.15;
      if (score > bestY) { bestY = score; best = [x, top, z]; }
    }
    return best;
  }
  /** a spot in the water beside it, to slip over the side and swim */
  overSide(): number[] { const [x, z] = this.at(0, this.form.B * this.g + 0.9); return [x, this.scene.waterY, z]; }
  /** the solid parts (her frame), for tests */
  get solids(): readonly Solid[] { return this.built.solids; }
  /** where the crew stand (her frame) */
  get crewSpots() { return this.built.crew; }
}
