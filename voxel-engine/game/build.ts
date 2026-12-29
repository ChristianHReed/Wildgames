/**
 * Build mode: every way of making the home isle and the house your own, in one place. Press 🔨 (or ☰ ▸ Build mode,
 * or B on a keyboard) and the tools step aside for a strip of the things you can put out:
 *
 *  - Outdoors, the yard (game/yard.ts): saplings, bushes, flowers, fences, paths and garden furniture from your bag.
 *    Everything snaps to the 1 m grid and turns in quarter turns; fences join their neighbours as you go.
 *  - Outdoors, the land itself (⛰️ Land, game/shaper.ts): raise it, lower it, dig ponds, paint the ground.
 *  - Outdoors, the pieces your upgrades gave you (📦 in the strip: garden plots, the store shed, the granary, the cannery...),
 *    the dock, the rowboat's landing, and the island's own trees, rocks and lamps (game/grounds.ts): tap one to carry it, put
 *    it down anywhere it fits. The ground under a building is levelled for it as it goes down.
 *  - Indoors, the house (game/decor.ts): the decorations you own. They snap into the house's places (on the walls,
 *    on the floor, on the table and the shelf); the rings show the free places for the thing you have chosen.
 *
 * Phone first: tap a spot and a see-through ghost of the thing jumps there, green where it can go and red (with
 * why) where it can't. Tap the ghost again, or the big ✓ button, to put it down. ↻ turns it. Tap something already
 * out to pick it up: carry it to another spot (a tree keeps its growth, a fish keeps its plaque), or 🎒 put it away.
 * ↶ takes back the last change. After a fence or a path piece the ghost steps on to the next cell, so a line is
 * ✓ ✓ ✓. With a controller the ghost follows the middle of the screen: Y/RT puts down, X is the big button, B the
 * other, LB/RB pick what to put down, View leaves.
 *
 * Every change is one small op (`BuildOp`), done here and told to friends online through the same tap message the
 * garden uses (tool "build", the op as JSON in its `yard` field), so their copy of the island and house changes the
 * same way. Saves are the yard's and the decor's own, as before ("cozy-island-yard-1:<isle>", "cozy-island-1".decor).
 */
import type { Scene } from "../farm/scene";
import type { Player } from "../farm/player";
import { yardFor, yardOf, type Thing, type Yard, type YardSpec } from "./yard";
import { decorModel, itemOf, slots, turns, place as placeIn, type Decor, type Slot, type SlotKind } from "./decor";
import type { Property } from "./property";
import type { Action } from "./hud";
import { buzz } from "./haptics";
import { sfx } from "./audio";
import type { Land, Patch } from "./land";
import { setting } from "./setting";
import { forKeys } from "../farm/keymap";
import { Shaper, LAND_TOOLS, landTool } from "./shaper";
import { partsOf, touching, within, type Grounds, type Place } from "./grounds";
import { turn, type Aim, type Inst, type Pieces, type Placed } from "./pieces";
import { give, has, take } from "./items";
import type { Rect } from "./layout";

/** one change: a yard thing put out from the bag (with its look when it is put back), moved, or put away; a
 * decoration put up, moved (swapped with what is there) or taken down */
export type BuildOp =
  | { o: "yp"; i: string; x: number; z: number; r: number; s: number; g?: number; f?: number }
  | { o: "ym"; x: number; z: number; X: number; Z: number; r: number }
  | { o: "yl"; x: number; z: number }
  | { o: "dp"; s: string; i: string; r: number }
  | { o: "dm"; s: string; S: string; r: number }
  | { o: "dl"; s: string }
  /** the land reshaped: those cells as they are now (game/land.ts Patch) */
  | { o: "ls"; c: Patch }
  /** a piece of the island (or one of its own trees, rocks...) stands here now (null: put away), on ground made ready for it */
  | { o: "gp"; id: string; at: [number, number, number] | null; c?: Patch }
  /** a tree you planted, felled with the axe */
  | { o: "yx"; x: number; z: number }
  /** a building piece put up (with any that fell when it was taken down, put back) or taken down (game/pieces.ts) */
  | ({ o: "pp"; also?: Placed[] } & Placed)
  | ({ o: "pr" } & Placed);

/** what build mode needs of the game */
export type BuildHost = {
  scene: Scene; yard: Yard; decor: Decor;
  /** the building pieces, where they can be put up */
  pieces: Pieces | null;
  /** where a ray meets the ground or a piece, within `max` m, and which way that face looks */
  aim(eye: number[], d: number[], max: number): Aim | null;
  /** the island's ground, where it can be shaped */
  land: Land | null;
  /** what is in the way of shaping the ground at a point: moving it, putting it under water */
  busy(x: number, z: number, how: "move" | "wet" | "paint", but?: string): string | null;
  /** where the island's pieces, trees and rocks stand, where they can be moved */
  grounds: Grounds | null;
  /** the pieces you own that stand nowhere yet, or were put away */
  waiting(): string[];
  /** the island's trees, rocks and lamps: each one's name in the save, and where it stands */
  wilds(): { id: string; x: number; y: number; z: number; yaw: number; scale: number }[];
  /** where one stood when you came */
  grew(id: string): Place | null;
  /** a piece's (or a tree's) model in its own frame (6 floats a vertex) */
  model(id: string): number[];
  /** the first piece's wall along a ray, and how far */
  wallAt(eye: number[], d: number[], max: number): number | null;
  /** what of yours stands in a piece of ground (not of the piece `but`) */
  standing(r: Rect, but: string): string | null;
  /** a piece or a tree has been moved, put out or put away: draw it all where it is now (`box`: the ground that changed with it) */
  rearranged(id: string, was: Place | null, at: Place | null, box: readonly [number, number, number, number] | null): void;
  /** the ground in a box has changed: build it again, and settle what stands on it */
  reshaped(box: readonly [number, number, number, number]): void;
  property(): Property | null;
  who(): Player;
  bag(): Record<string, number>;
  icon(item: string): string;
  rayDir(ndc: [number, number]): number[];
  /** where a ray first meets the world (ground, floor, quay) within `max` m */
  groundAt(eye: number[], d: number[], max: number): number[] | null;
  /** something of the game's or the world's in the way at (x, y, z): walls, boards, the garden's plants */
  blocked(x: number, y: number, z: number): boolean;
  /** ground kept clear for the estate to grow on */
  keepClear(x: number, z: number): boolean;
  /** the wild grass and flowers in a box make way */
  clearPlants(box: number[]): void;
  say(text: string, secs?: number): void;
  bagChanged(): void;
  homeChanged(): void;
  /** the yard item chosen (kept in the kit's save) */
  chose(item: string): void;
  /** a change made here: save it and tell friends online */
  done(op: BuildOp): void;
  /** the tour's events */
  event(id: string): void;
  /** the house's places as a list (game.ts decorPanel): another way to decorate, one place at a time */
  list(): void;
};

type Cell = { x: number; y: number; z: number };
const QT = Math.PI / 2;
const KIND_ORDER = ["tree", "bush", "flower", "fence", "path", "furn"];
const PLACE_NAME: Record<SlotKind, string> = { wall: "wall", floor: "floor", shelf: "table or shelf" };
const OK = [0.2, 0.9, 0.35] as const, NO = [1, 0.3, 0.22] as const, FREE = [1, 0.97, 0.85] as const, WEAK = [1, 0.82, 0.2] as const;
/** the strip's tool that takes pieces down */
const TAKE = "!down";
const PIECE_HINT = "🧱 Tap the ground or a piece to set the next one · tap again or ✓ to put it up · ↻ turns it";
const costText = (cost: Record<string, number>) => Object.entries(cost).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ");
const samePlace = (a: Placed, b: Placed) => a.k === b.k && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 0.02 && a.r === b.r;
const cellOf = (x: number, z: number) => ({ x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5 });

export class Build {
  on = false;
  /** outdoors (the yard) or in the house (decorations): where you stand decides */
  area: "yard" | "home" | "land" | "pieces" = "yard";
  /** outdoors: shaping the land, rather than putting things out */
  landOn = false;
  /** outdoors: putting up building pieces */
  piecesOn = false;
  /** where the next piece would go (and why it can't), what was pointed at, and the piece picked to take down */
  private spot: { at: Inst; why: string | null; strain: number } | null = null;
  private pointed: Aim | null = null;
  private down: Inst | null = null;
  private spotKey = "";
  readonly shaper: Shaper | null;
  /** what is chosen to put down: a bag item outdoors, a decoration's id indoors */
  pick: { yard: string | null; home: string | null; land: string | null; pieces: string | null } = { yard: null, home: null, land: null, pieces: null };
  /** how the next thing faces (quarter turns) */
  yaw = 0;
  /** a thing picked up to move or put away */
  held: { k: "yard"; t: Thing } | { k: "piece"; id: string } | { k: "home"; slot: string; id: string; r: number } | null = null;
  /** where the ghost is: a yard cell, or a place in the house */
  cursor: Cell | null = null;
  slot: string | null = null;
  /** touch: the ghost goes where you tap; a controller: it follows the middle of the screen */
  aim: "tap" | "centre" | "mouse" = "tap";
  private at: [number, number] = [0, 0];
  /** the mouse moved: the ghost goes with it, and one click puts it down */
  hover(ndc: [number, number]) { this.at = ndc; if (this.on) this.aim = "mouse"; }
  get canNow() { return this.on || !!this.btn?.classList.contains("on"); }
  /** the see-through preview for the viewer */
  ghost = { mesh: new Float32Array(0), v: 0 };
  /** the ops that take back the last changes (↶) */
  private undos: BuildOp[] = [];
  /** what was already too near a piece where it stood before it was moved (rocks at a field's edge): it may go back there all the same */
  private stoodSo = new WeakMap<BuildOp, string>();
  /** the last fence or path cell put down (the next one steps on along the line) */
  private lastLine: { x: number; z: number; id: string } | null = null;
  private ghostKey = "";
  private why: true | string = true;
  private seed = Math.floor(Math.random() * 1e6);
  private el: HTMLElement | null = null;
  private btn: HTMLElement | null = null;
  private barKey = "";
  private barT = 0;
  private off = new AbortController();
  constructor(private h: BuildHost) {
    this.shaper = h.land ? new Shaper(h.land, h.busy) : null;
    this.makeUi();
  }

  /** the house's place a carried decoration came from (drawn empty while it is carried) */
  get hiddenSlot() { return this.held?.k === "home" ? this.held.slot : null; }

  // ───────────────────────── in and out ─────────────────────────
  enter(area?: "yard" | "home") {
    const pr = this.h.property();
    if (!pr) { this.h.say("🔨 Build on your own home isle", 1.8); return; }
    const p = this.h.who();
    this.on = true; this.area = area ?? this.areaAt(pr, p);
    if (area === "yard") this.landOn = this.piecesOn = false;
    this.aim = "tap"; this.undos = []; this.lastLine = null; this.yaw = this.area === "home" || this.area === "pieces" ? 0 : Math.round(p.yaw / QT) * QT + Math.PI;
    this.spot = this.down = this.pointed = null;
    this.placeCursorAhead();
    document.body.classList.add("g-building");
    this.barKey = ""; this.refreshBar(); buzz(10); sfx("knock", { vol: 0.4 });
    this.h.say(this.area === "pieces" ? PIECE_HINT : this.area === "land" ? LAND_HINT : this.area === "home" ? "🔨 Tap a ring to set the ghost · tap again or ✓ to put it up · tap a decoration to move it" : "🔨 Tap the ground to set the ghost · tap again or ✓ to put it down · tap anything to move it: trees, rocks, buildings, the dock", 3.6);
    this.h.event("build");
  }
  /** in the house, on the land, or in the yard: where you stand and what you chose */
  private areaAt(pr: Property, p: Player) { return pr.inside(p.x, p.z) ? "home" as const : this.piecesOn && this.h.pieces ? "pieces" as const : this.landOn && this.shaper ? "land" as const : "yard" as const; }
  /** the outdoor kinds of building there are here, in the order the button goes round them */
  private areas() { return ["yard", ...(this.h.pieces ? ["pieces"] : []), ...(this.shaper ? ["land"] : [])] as ("yard" | "pieces" | "land")[]; }
  private nextArea() { const l = this.areas(); return l[(l.indexOf(this.area as "yard") + 1) % l.length]!; }
  /** outdoors: from putting things out to putting up pieces, to shaping the land, and round */
  swap() {
    if (this.areas().length < 2 || this.area === "home") return;
    this.cancelHeld(); const to = this.nextArea(); this.area = to; this.landOn = to === "land"; this.piecesOn = to === "pieces"; this.lastLine = null;
    this.spot = this.down = this.pointed = null; if (to === "pieces") this.yaw = 0;
    this.placeCursorAhead(); this.barKey = ""; this.refreshBar(); buzz(8);
    if (to === "land") this.h.say(LAND_HINT, 3); else if (to === "pieces") this.h.say(PIECE_HINT, 3);
  }
  exit() {
    if (!this.on) return;
    this.cancelHeld();
    this.on = false; this.cursor = null; this.slot = null; this.spot = this.down = this.pointed = null;
    document.body.classList.remove("g-building");
    this.ghostKey = ""; this.ghost = { mesh: new Float32Array(0), v: this.ghost.v + 1 };
    buzz(8);
  }
  toggle() { if (this.on) this.exit(); else this.enter(); }
  /** how many new pieces wait to be put out (on the 🔨 button) */
  waits(n: number) { if (this.btn) { if (n) this.btn.dataset.n = `${n}`; else delete this.btn.dataset.n; } }
  /** the 🔨 button shows where you could build (on the home isle, on foot) */
  canBuild(on: boolean) { this.btn?.classList.toggle("on", on); }
  dispose() {
    this.off.abort("sailed away"); this.el?.remove(); this.btn?.remove(); this.el = this.btn = null;
    document.body.classList.remove("g-building");
  }

  // ───────────────────────── every frame ─────────────────────────
  update(dt: number) {
    if (!this.on) return;
    const pr = this.h.property(), p = this.h.who();
    if (!pr) { this.exit(); return; }
    const area = this.areaAt(pr, p);
    if (area !== this.area) { this.cancelHeld(); this.area = area; this.yaw = 0; this.lastLine = null; this.placeCursorAhead(); this.barKey = ""; }
    if (this.aim !== "tap") this.aimAt(this.h.rayDir(this.aim === "mouse" ? this.at : [0, 0]), false);
    if ((this.barT -= dt) <= 0) { this.barT = 0.3; this.refreshBar(); }
    this.drawGhost();
  }

  // ───────────────────────── the island's pieces ─────────────────────────
  /** turn the dock and the landing to face the sea by themselves (till you turn them) */
  private face = true;
  /** the strip's name for a piece ("@shed"), and back */
  private pieceOf(k: string | null) { return k?.startsWith("@") ? k.slice(1) : null; }
  /** the piece carried, or chosen in the strip */
  private pieceNow() { return this.area !== "yard" ? null : this.held ? (this.held.k === "piece" ? this.held.id : null) : this.pieceOf(this.chosen()); }
  /** the pieces waiting to be put out, then the trees and rocks dug up (one of each kind: the first of them goes out first) */
  private pieceList() {
    const G = this.h.grounds; if (!G) return [];
    const seen = new Set<string>();
    return [...this.h.waiting(), ...G.stored().filter((id) => { const n = G.nameOf(id); return !seen.has(n) && !!seen.add(n); })].map((id) => `@${id}`);
  }
  private countOf(k: string) {
    const id = this.pieceOf(k), G = this.h.grounds; if (!id || !G) return Math.floor(this.h.bag()[k] ?? 0);
    return G.piece(id) ? 1 : G.stored().filter((o) => G.nameOf(o) === G.nameOf(id)).length;
  }
  /** where the piece would stand with the ghost at the cursor */
  private pieceSpot(id: string): Place | null {
    const c = this.cursor, G = this.h.grounds; if (!c || !G) return null;
    const p = G.piece(id), at: Place = [c.x, c.z, this.yaw];
    return p && G.plan.snap ? G.plan.snap(p, at, this.face) : at;
  }
  /** can it stand there: the ground made ready for it, or why not */
  private piecePlan(id: string, at: Place): Patch | string {
    const G = this.h.grounds!, land = this.h.land, why = this.pieceFits(id, at); if (why) return why;
    const p = G.piece(id); if (!p || !land) return [];
    return G.level(land, p, at, (x, z) => !within(x, z, G.plan.foundation, 0.5) && !G.under(x, z, 0, id) && this.h.busy(x, z, "move", id) === null && !this.h.yard.at(x, z));
  }
  /** what is in the way of it there (null: nothing) */
  private pieceFits(id: string, at: Place): string | null {
    const G = this.h.grounds!, p = G.piece(id), sc = this.h.scene;
    if (p) {
      const mine = partsOf(p, at);
      if (mine.some((r) => touching(r, G.plan.foundation))) return "That's your home's foundation: the house needs all of it";
      for (const o of G.plan.pieces) { const to = o.id === id ? null : G.of(o.id); if (to && partsOf(o, to).some((q) => mine.some((r) => touching(r, q)))) return `The ${o.name.toLowerCase()} is in the way: tap it to move it`; }
      for (const r of mine) { const why = this.h.standing(r, id); if (why) return why; }
      return null;
    }
    const [x, z] = at, look = G.look(id)!, h = sc.heightAt(x, z), on = G.under(x, z, look.r);
    if (within(x, z, G.plan.foundation, look.r)) return "That's your home's foundation: the house needs all of it";
    if (on) return `The ${on.name.toLowerCase()} is in the way`;
    if (h < sc.waterY + (look.tree ? 0.15 : -0.4) || this.h.land?.water(this.h.land.at(x, z)) !== undefined) return "It can't stand in the water";
    if (this.h.yard.at(x, z)) return "Something is there already";
    if (this.h.wilds().some((o) => o.id !== id && Math.hypot(o.x - x, o.z - z) < 0.5 + Math.max(look.r, G.look(o.id)!.r) * 0.6)) return "Something is there already";
    return this.h.standing({ x0: x - 0.4, z0: z - 0.4, x1: x + 0.4, z1: z + 0.4 }, id);
  }
  /** the piece, tree or rock a ray points at (its ground, its walls, its crown), nearer than `max` */
  private pieceUnder(eye: number[], d: number[], ground: number[] | null, max: number) {
    const G = this.h.grounds; if (!G) return null;
    const far = ground ? Math.hypot(ground[0]! - eye[0]!, ground[1]! - eye[1]!, ground[2]! - eye[2]!) + 0.4 : max;
    const wall = this.h.wallAt(eye, d, Math.min(max, far)), P = wall !== null ? [0, 1, 2].map((k) => eye[k]! + d[k]! * (wall + 0.05)) : ground;
    const tree = this.wildUnder(eye, d, wall ?? far); if (tree) return tree;
    const p = P && G.under(P[0]!, P[2]!); if (!p) return null;
    // (the dock and the landing hold a lot of open water: only what stands on it is the thing itself)
    if (p.kind === "dock" && !(P![1]! > this.h.scene.heightAt(P![0]!, P![2]!) + 0.15 && P![1]! > this.h.scene.waterY + 0.1)) return null;
    if (p.kind === "landing") { const at = G.of(p.id)!; if (Math.hypot(P![0]! - at[0], P![2]! - at[1]) > 2.4) return null; }
    return p.id;
  }
  /** the island's own tree, rock or lamp along a ray */
  wildUnder(eye: number[], d: number[], max: number) {
    const G = this.h.grounds; if (!G) return null;
    let best: string | null = null, bt = max;
    for (const w of this.h.wilds()) {
      if (Math.abs(w.x - eye[0]!) > max + 3 || Math.abs(w.z - eye[2]!) > max + 3) continue;
      const l = G.look(w.id)!, k = w.scale, balls: [number, number][] = l.tall > 1.6 ? [[0.5, 0.35], [l.tall * 0.4 * k, l.tree ? 0.45 : 0.35], [(l.tall - l.crown * 0.8) * k, l.crown * k]] : [[l.tall * 0.4 * k, l.crown * k]];
      for (const [h, r] of balls) {
        const ox = w.x - eye[0]!, oy = w.y + h - eye[1]!, oz = w.z - eye[2]!, t = ox * d[0]! + oy * d[1]! + oz * d[2]!, near = t - r;
        if (t < 0 || near > bt) continue;
        if (Math.hypot(ox - d[0]! * t, oy - d[1]! * t, oz - d[2]! * t) < r) { bt = near; best = w.id; }
      }
    }
    return best;
  }
  /** pick up a piece or a tree to carry it: it stays where it is till you put it down */
  liftPiece(id: string) {
    const G = this.h.grounds!, w = G.piece(id) ? null : this.h.wilds().find((o) => o.id === id), at = G.of(id) ?? (w ? [w.x, w.z, w.yaw] as const : null); if (!at) return;
    this.held = { k: "piece", id }; this.face = false; this.yaw = at[2]; this.lastLine = null;
    this.cursor = { x: at[0], z: at[1], y: this.h.scene.heightAt(at[0], at[1]) };
    buzz(10); sfx("dig", { vol: 0.5 });
    this.h.say(`✋ ${G.nameOf(id)}: tap where it goes, then ✓${G.piece(id)?.needed ? "" : " · 🎒 puts it away"}`, 2.4);
  }
  private commitPiece(id: string) {
    const G = this.h.grounds!, at = this.pieceSpot(id), c = at ? this.piecePlan(id, at) : "Tap the ground"; if (!at) return;
    if (typeof c === "string") { this.h.say(c, 2.2); buzz([8, 30, 8]); return; }
    const was = this.stood(id), put: [number, number, number] = [at[0], at[1], at[2]], fresh = G.fresh(id);
    this.held = null;
    if (!this.run({ o: "gp", id, at: put, c }, { o: "gp", id, at: was, c: this.h.land?.now(c) ?? [] })) return;
    sfx("knock"); this.h.event("piece");
    this.h.say(`${G.iconOf(id)} ${G.nameOf(id)} ${fresh ? "is up" : "moved"}`, 1.4);
  }
  /** where it stands now, as an op says it */
  private stood(id: string): [number, number, number] | null {
    const G = this.h.grounds!, at = G.piece(id) ? G.of(id) : G.wild(id) === undefined ? this.h.grew(id) : G.wild(id) || null;
    return at ? [at[0], at[1], at[2]] : null;
  }
  /** off the island and into the strip, to be put out again when you like (false: it can't be) */
  storePiece(id: string) {
    const G = this.h.grounds!, was = this.stood(id);
    if (G.piece(id)?.needed) { this.h.say(`You'd be stranded without the ${G.nameOf(id).toLowerCase()}: move it, but keep it`, 2); return false; }
    if (!was) return false;
    const ok = this.run({ o: "gp", id, at: null }, { o: "gp", id, at: was });
    if (ok) { sfx("dig"); this.h.say(`🎒 ${G.nameOf(id)} put away: it waits in 🔨 Build`, 1.8); }
    return ok;
  }

  /** the ghost starts a little in front of you (or at the house's place you face) */
  private placeCursorAhead() {
    const p = this.h.who();
    if (this.area === "pieces") { this.cursor = null; this.slot = null; return; }
    if (this.area !== "home") {
      const c = cellOf(p.x - Math.sin(p.yaw) * 2, p.z - Math.cos(p.yaw) * 2);
      this.cursor = { ...c, y: this.h.scene.heightAt(c.x, c.z) }; this.slot = null;
    } else { this.cursor = null; this.slot = this.slotUnder(p.eye, this.h.rayDir([0, 0]), this.kindNow(), "any")?.id ?? null; }
  }

  // ───────────────────────── what can be put down ─────────────────────────
  /** the yard things in your bag, trees first */
  yardList() {
    const bag = this.h.bag();
    return this.pieceList().concat(Object.keys(bag).filter((k) => (bag[k] ?? 0) >= 1 && yardFor(k))
      .sort((a, b) => KIND_ORDER.indexOf(yardFor(a)!.kind) - KIND_ORDER.indexOf(yardFor(b)!.kind) || a.localeCompare(b)));
  }
  /** the decorations you own that are not up yet */
  homeList() {
    const d = this.h.decor;
    return Object.keys(d.own).filter((id) => itemOf(id) && d.free(id) > 0)
      .sort((a, b) => ["wall", "floor", "shelf"].indexOf(itemOf(a)!.slot) - ["wall", "floor", "shelf"].indexOf(itemOf(b)!.slot) || a.localeCompare(b));
  }
  private list(): string[] { return this.area === "pieces" ? [...this.h.pieces!.kit.defs.map((d) => d.id), TAKE] : this.area === "land" ? LAND_TOOLS.map((t) => t.id) : this.area === "yard" ? this.yardList() : this.homeList(); }
  /** how many of a piece the bag would pay for */
  private affords(k: string) { const d = this.h.pieces?.kit.get(k), bag = this.h.bag(); return d ? Math.min(...Object.entries(d.cost).map(([i, n]) => Math.floor(((bag[i] ?? 0) + 1e-6) / n))) : 0; }
  /** the chosen thing (the first one you have, if the chosen one ran out) */
  private chosen() {
    const l = this.list(), k = this.pick[this.area];
    return k && l.includes(k) ? k : l[0] ?? null;
  }
  choose(k: string) {
    this.cancelHeld();
    this.pick[this.area] = k; this.face = true; if (this.area === "yard" && !this.pieceOf(k)) this.h.chose(k);
    this.lastLine = null; this.barKey = ""; this.refreshBar(); buzz(6);
    if (this.area === "pieces") { this.down = null; this.respot(); const d = this.h.pieces!.kit.get(k); if (d) this.h.say(`${d.icon} ${d.name}: ${costText(d.cost)}`, 1.6); }
    if (this.area === "home" && this.slot && !this.slotFits(this.slot, itemOf(k)!.slot)) this.slot = null;
  }
  /** LB / RB: the next or the last thing in the strip */
  cycle(dir: number) {
    const l = this.list(); if (!l.length) return;
    const i = l.indexOf(this.chosen() ?? "");
    this.choose(l[(i + dir + l.length) % l.length]!);
    const k = this.chosen()!; this.h.say(`${this.iconOf(k)} ${this.nameOf(k)}`, 1);
  }
  private iconOf(k: string) { if (this.area === "pieces") return k === TAKE ? "🪓" : this.h.pieces!.kit.get(k)!.icon; const id = this.pieceOf(k); return id ? this.h.grounds!.iconOf(id) : this.area === "land" ? landTool(k)!.icon : this.area === "yard" ? this.h.icon(k) : itemOf(k)?.icon ?? "❔"; }
  private nameOf(k: string) { if (this.area === "pieces") return k === TAKE ? "Take down" : this.h.pieces!.kit.get(k)!.name; const id = this.pieceOf(k); return id ? this.h.grounds!.nameOf(id) : this.area === "land" ? landTool(k)!.name : this.area === "yard" ? k : itemOf(k)?.name ?? k; }
  /** the kind of house place the chosen or carried decoration goes in */
  private kindNow(): SlotKind | null {
    if (this.held?.k === "home") return itemOf(this.held.id)?.slot ?? null;
    const k = this.chosen(); return k ? itemOf(k)?.slot ?? null : null;
  }

  // ───────────────────────── taps ─────────────────────────
  tap(ndc: [number, number]) {
    if (!this.on) return false;
    if (this.aim !== "mouse" && (ndc[0] !== 0 || ndc[1] !== 0)) this.aim = "tap"; // (a controller's press comes from the middle of the screen)
    this.aimAt(this.h.rayDir(ndc), true);
    return true;
  }
  /** a tap (or the middle of the screen, `tapped` false) along d: pick up what is there, set the ghost, or put down */
  private aimAt(d: number[], tapped: boolean) {
    const eye = this.h.who().eye;
    if (this.area === "home") { this.aimHome(eye, d, tapped); return; }
    if (this.area === "pieces") { this.aimPieces(eye, d, tapped); return; }
    if (this.area === "land") { this.aimLand(eye, d, tapped); return; }
    const now = this.pieceNow(), g = this.h.groundAt(eye, d, now ? 26 : 14), yard = this.h.yard;
    if (!this.held) {
      const th = yard.under(eye, d, 12);
      if (th && (!g || Math.hypot(th.x - eye[0]!, th.z - eye[2]!) <= Math.hypot(g[0]! - eye[0]!, g[2]! - eye[2]!) + 0.6)) {
        if (tapped) this.liftYard(th);
        else this.cursor = { x: th.x, y: th.y, z: th.z };
        return;
      }
      const pc = tapped ? this.pieceUnder(eye, d, g, 14) : null;
      if (pc) { this.liftPiece(pc); return; }
    }
    if (!g) { if (tapped) this.h.say("Tap the ground nearer you", 1.2); return; }
    const c = cellOf(g[0]!, g[2]!), same = this.cursor && this.cursor.x === c.x && this.cursor.z === c.z;
    if (tapped && same) { this.commit(); return; }
    this.cursor = { ...c, y: g[1]! };
    if (tapped) { buzz(5); if (now) { const at = this.pieceSpot(now), w = at && this.piecePlan(now, at); if (typeof w === "string") this.h.say(w, 2.2); } else this.explain(); }
  }
  private aimPieces(eye: number[], d: number[], tapped: boolean) {
    const P = this.h.pieces!, k = this.chosen()!, a = this.h.aim(eye, d, 14);
    if (!a) { if (tapped) this.h.say("Tap the ground or a piece nearer you", 1.2); else this.spot = this.down = null; return; }
    if (k === TAKE) {
      const i = a.onPiece ? P.at(a.p) : null;
      if (tapped && i && i === this.down) { this.commit(); return; }
      this.down = i; this.spot = null;
      if (tapped) { buzz(5); this.h.say(i ? `${i.def.icon} ${i.def.name}: tap again or ✓ to take it down` : "Tap one of the pieces you put up", 1.6); }
      return;
    }
    const was = this.spot?.at;
    this.pointed = a; this.respot();
    if (tapped && was && this.spot && samePlace(was, this.spot.at)) { this.commit(); return; }
    if (tapped) { buzz(5); if (this.spot?.why) this.h.say(this.spot.why, 2); }
  }
  /** work out again where the chosen piece would go (it is turned, another is chosen, or one has gone up) */
  private respot() {
    const k = this.area === "pieces" ? this.chosen() : null, a = this.pointed, P = this.h.pieces;
    if (!k || k === TAKE || !a || !P) { this.spot = null; this.spotKey = ""; return; }
    // (with a controller this is asked every frame: only when something has changed is it worked out)
    const r = Math.round(this.yaw / QT), who = this.h.who(), key = `${k}|${r}|${a.p.map((v) => v.toFixed(1))}|${a.n}|${a.onPiece}|${P.all.length}|${who.x.toFixed(1)},${who.z.toFixed(1)}`;
    if (key === this.spotKey && this.spot) return;
    this.spotKey = key; this.spot = P.aim(k, r, a);
  }
  private commitPieces() {
    const P = this.h.pieces!, k = this.chosen()!;
    if (k === TAKE) {
      const i = this.down; if (!i || !P.all.includes(i)) { this.h.say("Tap one of the pieces you put up", 1.4); return; }
      // (what falls with it is put back by ↶ too)
      const at = (o: Inst): Placed => ({ k: o.k, x: o.x, y: o.y, z: o.z, r: o.r }), before = [...P.all];
      this.down = null;
      const back: BuildOp = { o: "pp", ...at(i), also: [] };
      if (this.run({ o: "pr", ...at(i) }, back)) { back.also = before.filter((o) => o !== i && !P.all.includes(o)).sort((a, b) => a.lo[1] - b.lo[1]).map(at); sfx("knock"); }
      return;
    }
    const s = this.spot; if (!s) { this.h.say("Tap where it goes", 1.2); return; }
    if (s.why) { this.h.say(s.why, 2); buzz([8, 30, 8]); return; }
    const def = P.kit.get(k)!;
    if (this.affords(k) < 1) { this.h.say(`${def.icon} ${def.name} takes ${costText(def.cost)}`, 2.2); buzz([8, 30, 8]); return; }
    const p: Placed = { k, x: s.at.x, y: s.at.y, z: s.at.z, r: s.at.r };
    if (!this.run({ o: "pp", ...p }, { o: "pr", ...p })) { this.respot(); return; }
    sfx("knock"); this.h.event("piece-up"); this.spot = null;
  }

  private aimLand(eye: number[], d: number[], tapped: boolean) {
    const wy = this.h.scene.waterY, g = this.h.groundAt(eye, d, 18), s = d[1]! < -0.02 ? (wy - eye[1]!) / d[1]! : Infinity; // (out at sea: where it meets the water)
    const p = s > 0 && s < 18 && (!g || g[1]! < wy) ? [eye[0]! + d[0]! * s, wy, eye[2]! + d[2]! * s] : g;
    if (!p) { if (tapped) this.h.say("Tap the ground nearer you", 1.2); return; }
    const c = cellOf(p[0]!, p[2]!), same = this.cursor && this.cursor.x === c.x && this.cursor.z === c.z;
    if (tapped && same) { this.commit(); return; }
    this.cursor = { ...c, y: p[1]! };
    if (tapped) { buzz(5); const w = this.landPlan(); if (typeof w === "string") this.h.say(w, 1.6); }
  }
  private landPlan() { const c = this.cursor; return c && this.shaper ? this.shaper.plan(this.chosen()!, c.x, c.z, this.yaw) : "Tap the ground"; }
  private commitLand() {
    const w = this.landPlan(), t = landTool(this.chosen()!)!;
    if (typeof w === "string") { this.h.say(w, 1.8); buzz([8, 30, 8]); return; }
    if (this.run({ o: "ls", c: w }, { o: "ls", c: this.h.land!.now(w) })) { sfx("dig"); this.h.event("land"); this.h.say(`${t.icon} ${t.did}`, 0.9); }
  }
  /** a bigger or smaller brush */
  private size() { if (!this.shaper) return; this.shaper.grow(); this.barKey = ""; buzz(6); this.h.say(`Brush: ${this.shaper.size} × ${this.shaper.size} m`, 0.9); }
  private aimHome(eye: number[], d: number[], tapped: boolean) {
    const kind = this.kindNow();
    if (!this.held) {
      const full = this.slotUnder(eye, d, null, "full"), empty = kind ? this.slotUnder(eye, d, kind, "empty") : null;
      if (full && (!empty || full.d <= empty.d)) {
        if (tapped) this.liftHome(full.id); else this.slot = full.id;
        return;
      }
      if (!empty) { if (tapped) this.h.say(kind ? `Tap a ring: a free place on the ${PLACE_NAME[kind]}` : "Nothing to put up: buy decorations at a market's 🖼️ Home tab, or win and find them", 1.8); if (!tapped) this.slot = null; return; }
      if (tapped && this.slot === empty.id) { this.commit(); return; }
      this.slot = empty.id; if (tapped) buzz(5);
      return;
    }
    const to = this.slotUnder(eye, d, kind, "any");
    if (!to) { if (tapped) this.h.say(`Tap a place on the ${PLACE_NAME[kind ?? "floor"]}`, 1.4); return; }
    if (tapped && this.slot === to.id) { this.commit(); return; }
    this.slot = to.id; if (tapped) buzz(5);
  }

  /** the ghost was set on a spot it can't go: say why */
  private explain() {
    if (this.pieceNow()) return;
    const c = this.cursor, H = this.held?.k === "yard" ? this.held.t : null, item = H ? null : this.chosen(), sp = H ? yardOf(H.id) : item ? yardFor(item) : null;
    if (!c || !sp) return;
    const w = this.yardSpot(sp, c, H ?? undefined);
    if (typeof w === "string") this.h.say(w, 1.4);
  }

  // ───────────────────────── the buttons ─────────────────────────
  actions(): Action[] {
    if (!this.on) return [];
    if (this.area === "pieces") return [{ id: "b-put", icon: "✓", label: this.chosen() === TAKE ? "Take down" : "Put up" }, { id: "b-turn", icon: "↻", label: "Turn" }];
    if (this.held) return [{ id: "b-put", icon: "✓", label: this.area === "home" ? "Put it here" : "Put down" }, this.held.k === "piece" && this.h.grounds?.piece(this.held.id)?.needed ? { id: "b-turn", icon: "↻", label: "Turn" } : { id: "b-away", icon: "🎒", label: "Put away" }];
    const k = this.chosen();
    if (this.area === "land") return [{ id: "b-put", icon: "✓", label: landTool(k!)!.act }, k === "slope" ? { id: "b-turn", icon: "↻", label: "Turn" } : { id: "b-size", icon: "⛶", label: `${this.shaper!.size} m wide` }];
    if (!k) return [{ id: "b-done", icon: "✓", label: "Done" }];
    return [{ id: "b-put", icon: "✓", label: this.area === "home" ? "Put up" : this.pieceOf(k) ? "Place it" : yardFor(k) && ["tree", "bush", "flower"].includes(yardFor(k)!.kind) ? "Plant" : "Place" }, { id: "b-turn", icon: "↻", label: "Turn" }];
  }
  press(id: string) {
    if (id === "b-put") this.commit();
    else if (id === "b-turn") this.turn();
    else if (id === "b-size") this.size();
    else if (id === "b-away") this.putAway();
    else if (id === "b-undo") this.undo();
    else if (id === "b-done") this.exit();
    else if (id === "b-enter") this.enter();
  }
  turn() {
    if (this.area === "home") {
      const k = this.kindNow();
      if (k && !turns(k)) { this.h.say("Things on the wall hang straight", 1.2); return; }
    }
    if (this.pieceNow()) this.face = false;
    this.yaw = (this.yaw + QT) % (Math.PI * 2); buzz(6); sfx("knock", { vol: 0.25, rate: 1.4 });
    if (this.area === "pieces") this.respot();
  }

  // ───────────────────────── changes ─────────────────────────
  /** put down the chosen (or carried) thing where the ghost is */
  commit() {
    if (this.area === "home") { this.commitHome(); return; }
    if (this.area === "land") { this.commitLand(); return; }
    if (this.area === "pieces") { this.commitPieces(); return; }
    const c = this.cursor; if (!c) return;
    const yard = this.h.yard, piece = this.pieceNow();
    if (piece) { this.commitPiece(piece); return; }
    if (this.held?.k === "yard") {
      const t = this.held.t, sp = yardOf(t.id)!, why = this.yardSpot(sp, c, t);
      if (typeof why === "string") { this.h.say(why, 1.6); buzz([8, 30, 8]); return; }
      const op: BuildOp = { o: "ym", x: t.x, z: t.z, X: c.x, Z: c.z, r: this.yaw }, back: BuildOp = { o: "ym", x: c.x, z: c.z, X: t.x, Z: t.z, r: t.yaw };
      this.held = null;
      if (this.run(op, back)) { sfx(sp.kind === "tree" || sp.kind === "bush" || sp.kind === "flower" ? "dig" : "knock"); this.h.say(`${sp.icon} Moved`, 1); }
      return;
    }
    const item = this.chosen();
    if (!item) { this.h.say("Nothing to put down: buy saplings, flowers, fences and paths at a market's 🧺 Shop", 2.4); return; }
    const sp = yardFor(item)!, why = this.yardSpot(sp, c);
    if (typeof why === "string") { this.h.say(why, 1.6); buzz([8, 30, 8]); return; }
    const op: BuildOp = { o: "yp", i: item, x: c.x, z: c.z, r: this.yaw, s: this.seed };
    if (!this.run(op, { o: "yl", x: c.x, z: c.z })) return;
    this.seed = Math.floor(Math.random() * 1e6);
    sfx(sp.kind === "fence" || sp.kind === "furn" || sp.kind === "path" ? "knock" : "dig");
    this.h.event("yard-put");
    const fruit = item === sp.fruit, days = sp.grow ? (sp.grow >= 1 ? `${sp.grow} days` : "half a day") : "";
    this.h.say(sp.kind === "tree" ? `${sp.icon} ${fruit ? `Planted ${item.toLowerCase()}: it grows into a tree` : `${item} planted`} · grown in about ${days}`
      : sp.kind === "bush" || sp.kind === "flower" ? `${sp.icon} Planted · ${sp.kind === "flower" ? "flowers" : "grown"} in about ${days}` : `${sp.icon} ${item} set down`, 1.8);
    if (sp.kind === "fence" || sp.kind === "path") { // (step on along the line, so a fence is ✓ ✓ ✓)
      const L = this.lastLine;
      let dx = 0, dz = 0;
      if (L && L.id === sp.id && Math.abs(c.x - L.x) + Math.abs(c.z - L.z) === 1) { dx = c.x - L.x; dz = c.z - L.z; }
      else { const p = this.h.who(), fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); if (Math.abs(fx) > Math.abs(fz)) dx = Math.sign(fx); else dz = Math.sign(fz); }
      this.lastLine = { x: c.x, z: c.z, id: sp.id };
      const n = { x: c.x + dx, z: c.z + dz };
      this.cursor = { ...n, y: this.h.scene.heightAt(n.x, n.z) };
    }
  }
  private commitHome() {
    const s = this.slot; if (!s) { this.h.say("Tap a ring to choose a place", 1.4); return; }
    const d = this.h.decor;
    if (this.held?.k === "home") {
      const H = this.held, r = turns(itemOf(H.id)!.slot) ? this.yaw : 0;
      this.held = null;
      const back: BuildOp = s === H.slot ? { o: "dm", s, S: s, r: H.r } : { o: "dm", s, S: H.slot, r: H.r };
      if (this.run({ o: "dm", s: H.slot, S: s, r }, back)) { sfx("knock"); this.h.say(`${itemOf(H.id)!.icon} ${s === H.slot ? "Turned" : d.at[H.slot] ? "Swapped round" : "Moved"}`, 1); }
      else this.h.homeChanged();
      return;
    }
    const id = this.chosen(); if (!id) return;
    const it = itemOf(id)!;
    if (d.at[s]) { this.h.say("Something is up there already: tap it to move it", 1.6); return; }
    if (!this.slotFits(s, it.slot)) { this.h.say(`That goes on the ${PLACE_NAME[it.slot]}`, 1.4); return; }
    if (this.run({ o: "dp", s, i: id, r: turns(it.slot) ? this.yaw : 0 }, { o: "dl", s })) { sfx("knock"); this.h.say(`${it.icon} ${it.name} put up`, 1.4); this.h.event("decorate"); }
  }
  /** pick up a thing in the yard to carry it */
  private liftYard(t: Thing) {
    this.held = { k: "yard", t }; this.h.yard.hide(t, true);
    this.cursor = { x: t.x, y: t.y, z: t.z }; this.yaw = t.yaw; this.lastLine = null;
    buzz(10); sfx("dig", { vol: 0.5 });
    const sp = yardOf(t.id)!;
    this.h.say(`✋ ${sp.item.replace(/ sapling| bulbs| seeds/, "")}: tap where it goes, then ✓ · 🎒 puts it away`, 2.2);
  }
  private liftHome(slot: string) {
    const id = this.h.decor.at[slot]; if (!id) return;
    this.held = { k: "home", slot, id, r: this.h.decor.turn[slot] ?? 0 }; this.slot = slot; this.yaw = this.held.r;
    this.h.homeChanged(); buzz(10); sfx("knock", { vol: 0.4 });
    this.h.say(`✋ ${itemOf(id)!.name}: tap another place, then ✓ · 🎒 takes it down`, 2.2);
  }
  /** what is carried goes back where it was */
  cancelHeld() {
    const H = this.held; if (!H) return;
    this.held = null;
    if (H.k === "yard") this.h.yard.hide(H.t, false); else if (H.k === "home") this.h.homeChanged();
  }
  /** what is carried goes into the bag (a yard thing) or comes down off the wall (a decoration) */
  putAway() {
    const H = this.held; if (!H) return;
    if (H.k === "piece") { if (this.storePiece(H.id)) this.held = null; return; }
    this.held = null;
    if (H.k === "yard") {
      const t = H.t, sp = yardOf(t.id)!;
      if (this.run({ o: "yl", x: t.x, z: t.z }, { o: "yp", i: sp.item, x: t.x, z: t.z, r: t.yaw, s: t.seed, g: t.g, f: t.f })) { sfx("dig"); this.h.say(`🎒 +1 ${sp.item.toLowerCase()}`, 1.4); }
      else this.h.yard.hide(t, false);
    } else if (this.run({ o: "dl", s: H.slot }, { o: "dp", s: H.slot, i: H.id, r: H.r })) { sfx("knock"); this.h.say(`🎒 ${itemOf(H.id)!.name} taken down`, 1.4); }
    else this.h.homeChanged();
  }
  undo() {
    this.cancelHeld();
    const op = this.undos.pop();
    if (!op) { this.h.say("Nothing to take back", 1); return; }
    const w = op.o === "ls" ? this.shaper!.held(op.c) : op.o === "gp" && op.at ? this.pieceFits(op.id, op.at) : null; // (something put there since)
    if (w && w !== this.stoodSo.get(op)) { this.undos.push(op); this.h.say(w, 1.6); return; }
    if (this.apply(op, true)) { this.h.done(op); buzz([6, 20, 6]); this.h.say("↶ Taken back", 1); }
    else this.h.say("That can't be taken back now", 1.4);
    this.lastLine = null; this.barKey = "";
  }
  /** do a change here (`back` takes it back), save it and tell friends online */
  run(op: BuildOp, back: BuildOp) {
    if (back.o === "gp" && back.at) { const w = this.pieceFits(back.id, back.at); if (w) this.stoodSo.set(back, w); }
    if (!this.apply(op, true)) return false;
    this.undos.push(back); if (this.undos.length > 30) this.undos.shift();
    this.h.done(op); this.barKey = ""; buzz(14);
    return true;
  }

  /**
   * Make a change to the yard or the house. `local`: done here, so it comes out of (or goes back into) the bag; a
   * friend's change online only changes the world (the host keeps the household's bag).
   */
  apply(op: BuildOp, local: boolean): boolean {
    const yard = this.h.yard, bag = this.h.bag(), d = this.h.decor, sc = this.h.scene;
    if (!local) this.dropIfTouched(op);
    switch (op.o) {
      case "ls": {
        const r = Array.isArray(op.c) ? this.h.land?.apply(op.c) : null; if (!r) return false;
        yard.settle(r); this.h.reshaped(r); this.ghostKey = "";
        if (this.cursor) this.cursor.y = sc.heightAt(this.cursor.x, this.cursor.z);
        return true;
      }
      case "gp": {
        const G = this.h.grounds, at = op.at ?? null; if (!G || typeof op.id !== "string" || !(G.piece(op.id) || G.look(op.id))) return false;
        if (at && !(Array.isArray(at) && at.length === 3 && at.every((v) => typeof v === "number" && isFinite(v)))) return false;
        if (!at && G.piece(op.id)?.needed) return false;
        const was = G.piece(op.id) ? G.of(op.id) : this.stood(op.id), r = Array.isArray(op.c) && op.c.length ? this.h.land?.apply(op.c) ?? null : null;
        G.put(op.id, at); if (r) yard.settle(r);
        this.h.rearranged(op.id, was, at, r); this.ghostKey = ""; this.barKey = "";
        if (this.cursor) this.cursor.y = sc.heightAt(this.cursor.x, this.cursor.z);
        return true;
      }
      case "pp": {
        const P = this.h.pieces; if (!P) return false;
        let put = 0;
        for (const q of [op as Placed, ...(Array.isArray(op.also) ? op.also : [])]) {
          const def = P.kit.get(q.k); if (!def || ![q.x, q.y, q.z, q.r].every((v) => typeof v === "number" && isFinite(v))) continue;
          if (local && !has(bag, def.cost)) continue;
          const i = P.add({ k: q.k, x: q.x, y: q.y, z: q.z, r: q.r }); if (!i) continue;
          if (local) { take(bag, def.cost); this.h.bagChanged(); }
          if (i.strain === 0) this.h.clearPlants([i.lo[0], i.lo[1], i.lo[2], i.hi[0], Math.max(i.hi[1], i.lo[1] + 1.4), i.hi[2]]);
          put++;
        }
        this.barKey = ""; this.ghostKey = "";
        return put > 0;
      }
      case "pr": {
        const P = this.h.pieces, i = P?.find(op); if (!P || !i) return false;
        const fell = P.take(i);
        if (local) {
          for (const o of [i, ...fell]) for (const [item, n] of Object.entries(o.def.cost)) give(bag, item, n);
          this.h.bagChanged();
          this.h.say(fell.length ? `${i.def.icon} Taken down · ${fell.length} more had nothing left to hold them: it is all back in your bag` : `${i.def.icon} Taken down: ${costText(i.def.cost)} back in your bag`, 2.4);
        }
        if (this.down === i) this.down = null;
        this.barKey = ""; this.ghostKey = "";
        return true;
      }
      case "yx": {
        const t = yard.at(op.x, op.z); if (!t || yardOf(t.id)?.kind !== "tree") return false;
        yard.lift(t); return true;
      }
      case "yp": {
        const sp = yardFor(op.i), c = cellOf(op.x, op.z); if (!sp || yard.at(c.x, c.z)) return false;
        if (local) { if ((bag[op.i] ?? 0) < 1) return false; bag[op.i]! -= 1; if (bag[op.i]! < 1) delete bag[op.i]; this.h.bagChanged(); }
        const y = sc.heightAt(c.x, c.z);
        yard.place(sp, { x: c.x, y, z: c.z }, op.r, op.i === sp.fruit, { seed: op.s, g: op.g, f: op.f });
        this.h.clearPlants([c.x - 0.5, y + 0.04, c.z - 0.5, c.x + 0.5, y + 1.4, c.z + 0.5]);
        return true;
      }
      case "ym": {
        const t = yard.at(op.x, op.z), c = cellOf(op.X, op.Z); if (!t) return false;
        const there = yard.at(c.x, c.z); if (there && there !== t) return false;
        const y = sc.heightAt(c.x, c.z);
        yard.move(t, { x: c.x, y, z: c.z }, op.r);
        this.h.clearPlants([c.x - 0.5, y + 0.04, c.z - 0.5, c.x + 0.5, y + 1.4, c.z + 0.5]);
        return true;
      }
      case "yl": {
        const t = yard.at(op.x, op.z); if (!t) return false;
        const item = yard.lift(t);
        if (local) { bag[item] = (bag[item] ?? 0) + 1; this.h.bagChanged(); }
        return true;
      }
      case "dp": {
        if (d.at[op.s] || !itemOf(op.i)) return false;
        if (d.free(op.i) < 1) { if (local) return false; d.own[op.i] = d.placed(op.i) + 1; } // (a friend's own decoration: it is the household's now)
        d.at[op.s] = op.i; if (op.r) d.turn[op.s] = op.r; else delete d.turn[op.s];
        this.h.homeChanged(); return true;
      }
      case "dm": {
        const a = d.at[op.s], b = d.at[op.S]; if (!a) return false;
        const tb = d.turn[op.S];
        if (b && itemOf(b)?.slot !== itemOf(a)?.slot) return false;
        d.at[op.S] = a; if (op.r) d.turn[op.S] = op.r; else delete d.turn[op.S];
        if (op.S !== op.s) { if (b) { d.at[op.s] = b; if (tb) d.turn[op.s] = tb; else delete d.turn[op.s]; } else { delete d.at[op.s]; delete d.turn[op.s]; } }
        this.h.homeChanged(); return true;
      }
      case "dl": {
        if (!d.at[op.s]) return false;
        delete d.at[op.s]; delete d.turn[op.s];
        this.h.homeChanged(); return true;
      }
    }
    return false;
  }
  /** a friend changed what we are carrying: let go of it first */
  private dropIfTouched(op: BuildOp) {
    const H = this.held; if (!H) return;
    if (H.k === "piece" && op.o === "gp" && op.id === H.id) this.cancelHeld();
    if (H.k === "yard" && (op.o === "ym" || op.o === "yl" || op.o === "yx") && cellOf(op.x, op.z).x === H.t.x && cellOf(op.x, op.z).z === H.t.z) this.cancelHeld();
    if (H.k === "home" && ((op.o === "dm" && (op.s === H.slot || op.S === H.slot)) || (op.o === "dl" && op.s === H.slot))) this.cancelHeld();
  }

  // ───────────────────────── where things can go ─────────────────────────
  /** can this yard thing go in this cell: the spot, or why not */
  private yardSpot(sp: YardSpec, c: Cell, moving?: Thing) {
    if (this.h.keepClear(c.x, c.z)) { const p = this.h.grounds?.under(c.x, c.z, 0.3); return p ? `The ${p.name.toLowerCase()} needs this ground` : "Keep the house's foundation clear: it grows here"; }
    return this.h.yard.canPlace(sp, c.x, c.z, c.y, (a, b, e) => this.h.blocked(a, b, e), moving);
  }
  /** the house's places (its own frame) and where they are in the world */
  private slotsNow() {
    const pr = this.h.property(); if (!pr) return [];
    const c = Math.cos(pr.at.yaw), s = Math.sin(pr.at.yaw);
    return slots(pr.tier).map((sl) => ({ sl, x: pr.at.x + sl.x * c + sl.z * s, y: pr.baseY + sl.y, z: pr.at.z - sl.x * s + sl.z * c, yaw: pr.at.yaw + sl.yaw }));
  }
  private slotFits(id: string, kind: SlotKind) { return this.slotsNow().some((w) => w.sl.id === id && w.sl.kind === kind); }
  /** the house's place nearest a ray (of a kind, empty, full or any), within reach */
  private slotUnder(eye: number[], d: number[], kind: SlotKind | null, want: "empty" | "full" | "any") {
    const at = this.h.decor.at, hide = this.hiddenSlot;
    let best: { id: string; d: number } | null = null;
    for (const w of this.slotsNow()) {
      if (kind && w.sl.kind !== kind) continue;
      const full = !!at[w.sl.id] && w.sl.id !== hide;
      if ((want === "empty" && full) || (want === "full" && !full)) continue;
      const up = w.sl.kind === "floor" ? 0.25 : w.sl.kind === "shelf" ? 0.08 : 0;
      const ox = w.x - eye[0]!, oy = w.y + up - eye[1]!, oz = w.z - eye[2]!, t = ox * d[0]! + oy * d[1]! + oz * d[2]!;
      if (t < 0.2 || t > 9) continue;
      const off = Math.hypot(ox - d[0]! * t, oy - d[1]! * t, oz - d[2]! * t), lim = w.sl.kind === "shelf" ? 0.35 : 0.6;
      if (off > lim) continue;
      const score = off / lim + t * 0.02;
      if (!best || score < best.d) best = { id: w.sl.id, d: score };
    }
    return best;
  }

  // ───────────────────────── the ghost ─────────────────────────
  private drawGhost() {
    const yard = this.h.yard;
    let key = "";
    if (this.area === "pieces") {
      const s = this.spot?.at, D = this.down;
      key = s ? `b|${s.k}|${s.x}|${s.y}|${s.z}|${s.r}|${this.spot!.why}` : D ? `b|down|${D.x}|${D.y}|${D.z}` : "b";
      if (key === this.ghostKey) return;
      this.ghostKey = key; const out: number[] = [];
      if (s) this.pieceShape(s, this.spot!.why ? NO : this.spot!.strain > 2 ? WEAK : OK, this.spot!.why ? 0.42 : 0.62, this.spot!.why ? 0.6 : 0.3, out);
      else if (D) this.pieceShape(D, NO, 0.55, 0.8, out);
      this.ghost = { mesh: new Float32Array(out), v: this.ghost.v + 1 };
      return;
    } else if (this.area === "land") {
      const c = this.cursor; key = c ? `l|${this.chosen()}|${c.x}|${c.z}|${this.yaw}|${this.shaper!.size}|${this.h.land!.v}|${yard.v}` : "";
    } else if (this.pieceNow()) {
      const id = this.pieceNow()!, at = this.pieceSpot(id); key = at ? `p|${id}|${at.join()}|${this.h.grounds!.v}|${this.h.land?.v}|${yard.v}` : "";
      if (key === this.ghostKey) return;
      this.ghostKey = key; const out: number[] = []; if (at) this.pieceGhost(id, at, out);
      this.ghost = { mesh: new Float32Array(out), v: this.ghost.v + 1 };
      return;
    } else if (this.area === "yard") {
      const c = this.cursor, H = this.held?.k === "yard" ? this.held.t : null, item = H ? null : this.chosen();
      const sp = H ? yardOf(H.id) : item ? yardFor(item) : null;
      if (c && sp) {
        const w = this.yardSpot(sp, c, H ?? undefined); this.why = typeof w === "string" ? w : true;
        key = `y|${sp.id}|${c.x}|${c.z}|${this.yaw}|${this.why === true}|${yard.v}|${H ? `${H.g.toFixed(2)}${H.f.toFixed(2)}` : item}`;
      } else if (c) key = `y|-|${c.x}|${c.z}|${yard.v}`;
    } else {
      const k = this.kindNow(), id = this.held?.k === "home" ? this.held.id : this.chosen();
      key = `h|${k}|${id}|${this.slot}|${this.yaw}|${JSON.stringify(this.h.decor.at)}`;
    }
    if (key === this.ghostKey) return;
    this.ghostKey = key;
    const out: number[] = [];
    if (this.area === "land") { if (this.cursor) this.shaper!.ghost(this.chosen()!, this.cursor.x, this.cursor.z, this.yaw, out); }
    else if (this.area === "yard") this.yardGhost(out); else this.homeGhost(out);
    this.ghost = { mesh: new Float32Array(out), v: this.ghost.v + 1 };
  }
  /** a building piece see-through where it stands or would stand, tinted `col` by `t` */
  private pieceShape(i: Inst, col: readonly number[], see: number, t: number, out: number[]) {
    const m = this.h.pieces!.kit.part(i.k).tris, o = [i.x, i.y, i.z], grow = 1.006;
    for (let n = 0; n < m.length; n += 6) {
      const p = turn([m[n]! * grow, m[n + 1]!, m[n + 2]! * grow], i.r);
      out.push(o[0]! + p[0], o[1]! + p[1] + 0.003, o[2]! + p[2], m[n + 3]! * (1 - t) + col[0]! * t, m[n + 4]! * (1 - t) + col[1]! * t, m[n + 5]! * (1 - t) + col[2]! * t, 40 + see);
    }
  }
  /** the piece's model see-through where it would stand, its ground outlined, and the ground as it would be levelled */
  private pieceGhost(id: string, at: Place, out: number[]) {
    const G = this.h.grounds!, p = G.piece(id), plan = this.piecePlan(id, at), ok = typeof plan !== "string", col = ok ? OK : NO, sc = this.h.scene, land = this.h.land, [x, z, yaw] = at;
    const c = Math.cos(yaw), s = Math.sin(yaw), m = this.h.model(id), w = p ? null : this.h.wilds().find((o) => o.id === id), k = w?.scale ?? 1;
    const draw = () => {
      const base = p?.kind === "dock" ? 0 : Math.max(sc.waterY, sc.heightAt(x, z)), y = (a: number, b: number) => Math.max(sc.waterY, sc.heightAt(a, b)) + 0.07;
      for (let i = 0; i < m.length; i += 6) {
        const lx = m[i]! * k, lz = m[i + 2]! * k, t = ok ? 0 : 0.55;
        out.push(x + lx * c + lz * s, base + m[i + 1]! * k, z - lx * s + lz * c, m[i + 3]! * (1 - t) + NO[0] * t, m[i + 4]! * (1 - t) + NO[1] * t, m[i + 5]! * (1 - t) + NO[2] * t, 40 + (ok ? 0.68 : 0.42));
      }
      const T = 0.07;
      const side = (x0: number, z0: number, x1: number, z1: number) => { // (in short lengths, so it follows the ground)
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0))), nx = z1 === z0 ? 0 : T, nz = z1 === z0 ? T : 0;
        for (let i = 0; i < n; i++) {
          const a = x0 + ((x1 - x0) * i) / n, b = z0 + ((z1 - z0) * i) / n, e = x0 + ((x1 - x0) * (i + 1)) / n, f = z0 + ((z1 - z0) * (i + 1)) / n;
          quad(out, [a - nx, y(a, b), b - nz], [e - nx, y(e, f), f - nz], [e + nx, y(e, f), f + nz], [a + nx, y(a, b), b + nz], col, 0.9);
        }
      };
      for (const r of p ? partsOf(p, at) : [{ x0: x - 0.6, z0: z - 0.6, x1: x + 0.6, z1: z + 0.6 }]) { side(r.x0, r.z0, r.x1, r.z0); side(r.x1, r.z0, r.x1, r.z1); side(r.x1, r.z1, r.x0, r.z1); side(r.x0, r.z1, r.x0, r.z0); }
      if (ok && land) for (const [cell] of plan) { // (ground that would move)
        const [a, b] = land.corner(cell!), P = (i: number, j: number) => [a + i, y(a + Math.min(0.98, Math.max(0.02, i)), b + Math.min(0.98, Math.max(0.02, j))) - 0.02, b + j];
        quad(out, P(0, 0), P(0, 1), P(1, 1), P(1, 0), FREE, 0.3);
      }
    };
    if (ok && land && plan.length) land.preview(plan, draw); else draw();
  }
  private yardGhost(out: number[]) {
    const c = this.cursor; if (!c) return;
    const H = this.held?.k === "yard" ? this.held.t : null, item = H ? null : this.chosen(), sp = H ? yardOf(H.id) : item ? yardFor(item) : null;
    const ok = !!sp && this.why === true, col = !sp ? FREE : ok ? OK : NO, sc = this.h.scene;
    if (sp) {
      const look = H ? { g: H.g, f: H.f, seed: H.seed } : { g: sp.grow ? (item === sp.fruit ? 0 : 0.02) : 1, f: 0, seed: this.seed };
      for (const v of this.h.yard.ghost(sp.id, c.x, c.z, this.yaw, look, ok ? 0.68 : 0.4)) out.push(v);
    }
    // the cell's outline on the ground, and an arrow for which way it faces
    const y = (x: number, z: number) => sc.heightAt(x, z) + 0.04, w = 0.045, e = 0.5;
    const bar = (x0: number, z0: number, x1: number, z1: number) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w;
      quad(out, [x0 + nx, y(x0, z0), z0 + nz], [x1 + nx, y(x1, z1), z1 + nz], [x1 - nx, y(x1, z1), z1 - nz], [x0 - nx, y(x0, z0), z0 - nz], col, 0.9);
    };
    bar(c.x - e, c.z - e, c.x + e, c.z - e); bar(c.x + e, c.z - e, c.x + e, c.z + e); bar(c.x + e, c.z + e, c.x - e, c.z + e); bar(c.x - e, c.z + e, c.x - e, c.z - e);
    if (sp && sp.kind !== "path" && sp.kind !== "fence") {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), ax = c.x + fx * 0.62, az = c.z + fz * 0.62, sx = -fz * 0.13, sz = fx * 0.13;
      const tip = [ax + fx * 0.2, y(ax, az) + 0.01, az + fz * 0.2];
      quad(out, [ax + sx, y(ax, az) + 0.01, az + sz], tip, tip, [ax - sx, y(ax, az) + 0.01, az - sz], col, 0.9);
    }
  }
  private homeGhost(out: number[]) {
    const kind = this.kindNow(), id = this.held?.k === "home" ? this.held.id : this.chosen(), at = this.h.decor.at, hide = this.hiddenSlot;
    for (const w of this.slotsNow()) {
      const here = w.sl.id === this.slot, full = !!at[w.sl.id] && w.sl.id !== hide;
      if (kind && w.sl.kind !== kind && !here) continue;
      if (!kind && !here) continue;
      if (full && !here && !this.held) continue; // (a full place shows its own thing; while carrying, it can be swapped with)
      const ok = !full || !!this.held;
      ring(out, w, here ? (ok ? OK : NO) : FREE, here ? 0.95 : 0.6, here ? 1 : 0.7);
      if (here && id && ok) {
        const it = itemOf(id)!, m = decorModel(id, w.sl.w ?? 1.4), tmp: number[] = [];
        placeIn(m, w.x, w.y, w.z, w.yaw + (turns(it.slot) ? this.yaw : 0), tmp);
        for (let i = 0; i < tmp.length; i += 6) out.push(tmp[i]!, tmp[i + 1]!, tmp[i + 2]!, tmp[i + 3]!, tmp[i + 4]!, tmp[i + 5]!, 40.6);
      }
    }
  }

  // ───────────────────────── the strip ─────────────────────────
  private makeUi() {
    if (!document.getElementById("g-build-css")) { const st = document.createElement("style"); st.id = "g-build-css"; st.textContent = CSS; document.head.appendChild(st); }
    const right = document.getElementById("g-right"), btn = document.createElement("button");
    btn.id = "g-build-btn"; btn.className = "g-glass"; btn.textContent = "🔨"; btn.title = "Build"; btn.setAttribute("aria-label", "Build mode");
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    btn.addEventListener("click", (e) => { e.stopPropagation(); this.toggle(); });
    if (right) right.insertBefore(btn, right.firstChild); else document.body.appendChild(btn);
    this.btn = btn;
    const el = document.createElement("div"); el.id = "g-build"; el.className = "g-glass";
    el.innerHTML = "<div class='top'><button class='done' aria-label='Leave build mode'>✓ Done</button><b class='where'></b><button class='swap'></button><button class='size' aria-label='Brush size'>⛶</button><button class='turn' aria-label='Turn'>↻</button><button class='undo' aria-label='Take back'>↶</button><button class='list' aria-label='Places as a list'>📋</button></div><div class='chips'></div><div class='tip'></div>";
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
    el.querySelector(".done")!.addEventListener("click", (e) => { e.stopPropagation(); this.exit(); });
    el.querySelector(".swap")!.addEventListener("click", (e) => { e.stopPropagation(); this.swap(); });
    el.querySelector(".size")!.addEventListener("click", (e) => { e.stopPropagation(); this.size(); });
    el.querySelector(".turn")!.addEventListener("click", (e) => { e.stopPropagation(); this.turn(); });
    el.querySelector(".undo")!.addEventListener("click", (e) => { e.stopPropagation(); this.undo(); });
    el.querySelector(".list")!.addEventListener("click", (e) => { e.stopPropagation(); this.cancelHeld(); this.h.list(); });
    document.body.appendChild(el); this.el = el;
    addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.("input,textarea")) { if (this.on && (e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); this.undo(); } return; }
      if (document.body.classList.contains("g-dev")) return; // (the builder tools have their own keys)
      if (e.code === "KeyB" && this.btn?.classList.contains("on")) this.toggle();
      else if (!this.on) return;
      else if (e.code === "KeyR") this.turn();
      else if (e.code === "Escape") { if (this.held) this.cancelHeld(); else this.exit(); }
      else if (e.code === "Delete" || e.code === "Backspace") this.putAway();
      else if (e.code === "KeyL") this.swap();
      else if (e.code === "KeyK" && this.area === "land") this.size();
      else if (e.code === "BracketRight") this.cycle(1);
      else if (e.code === "BracketLeft") this.cycle(-1);
    }, { signal: this.off.signal });
  }
  private refreshBar() {
    const el = this.el; if (!el || !this.on) return;
    const list = this.list(), now = this.chosen(), d = this.h.decor;
    const count = (k: string) => (this.area === "pieces" ? this.affords(k) : this.area === "land" ? 0 : this.area === "yard" ? this.countOf(k) : d.free(k));
    const key = `${this.area}|${now}|${!!this.held}|${this.undos.length}|${this.shaper?.size}|${list.map((k) => `${k}:${count(k)}`).join(",")}`;
    if (key === this.barKey) return;
    this.barKey = key;
    el.classList.toggle("home", this.area === "home"); el.classList.toggle("land", this.area === "land");
    const swap = el.querySelector(".swap") as HTMLElement; swap.style.display = this.areas().length > 1 && this.area !== "home" ? "" : "none";
    const to = this.area === "home" ? "yard" : this.nextArea();
    swap.textContent = to === "yard" ? "🌳 Garden" : to === "land" ? "⛰️ Land" : "🧱 Pieces"; swap.setAttribute("aria-label", to === "yard" ? "Put things out" : to === "land" ? "Shape the land" : "Put up building pieces");
    (el.querySelector(".size") as HTMLElement).textContent = `⛶ ${this.shaper?.size ?? 1}`;
    (el.querySelector(".where") as HTMLElement).textContent = this.area === "home" ? "🏠 Your home" : this.area === "land" ? "⛰️ Your land" : this.area === "pieces" ? "🧱 Building" : setting.words("🏝 Your island");
    (el.querySelector(".undo") as HTMLButtonElement).disabled = !this.undos.length;
    const chips = el.querySelector(".chips") as HTMLElement; chips.replaceChildren();
    for (const k of list) {
      if (this.area === "pieces") {
        const b = document.createElement("button"), def = this.h.pieces!.kit.get(k), n = def ? this.affords(k) : 0;
        b.className = `${k === now ? "on" : ""}${def && !n ? " cant" : ""}`;
        b.innerHTML = `<b>${this.iconOf(k)}</b><span>${this.nameOf(k)}</span><small>${def ? costText(def.cost) : "yours"}</small><i>${n > 1 ? Math.min(99, n) : ""}</i>`;
        b.setAttribute("aria-label", def ? `${def.name}, ${costText(def.cost)}, you can make ${n}` : "Take down");
        b.addEventListener("click", (e) => { e.stopPropagation(); this.choose(k); });
        chips.appendChild(b);
        continue;
      }
      const b = document.createElement("button"), n = this.area === "land" ? 1 : this.area === "yard" ? this.countOf(k) : d.free(k), id = this.pieceOf(k);
      b.className = `${k === now && !this.held ? "on" : ""}${id && this.h.grounds!.fresh(id) ? " new" : ""}`;
      const nm = this.nameOf(k).replace(/ sapling| bulbs| seeds/, ""), sub = id ? (this.h.grounds!.fresh(id) ? "new" : this.h.grounds!.piece(id) ? "yours" : "island") : this.area === "land" ? landTool(k)!.kind : this.area === "home" ? itemOf(k)!.slot : yardFor(k)!.kind === "furn" ? "garden" : yardFor(k)!.kind;
      b.innerHTML = `<b>${this.iconOf(k)}</b><span>${nm}</span><small>${sub}</small><i>${n > 1 ? n : ""}</i>`;
      b.setAttribute("aria-label", this.area === "land" ? this.nameOf(k) : `${this.nameOf(k)}, ${n}`);
      b.addEventListener("click", (e) => { e.stopPropagation(); this.choose(k); });
      chips.appendChild(b);
    }
    if (!list.length) {
      const p = document.createElement("div"); p.className = "none";
      p.textContent = this.area === "home" ? "Every decoration you own is up. Buy more at a market's 🖼️ Home tab, win them at the fairs, find them on the beaches." : "Nothing to put out. Tap a tree, a rock or a building to move it. Markets sell saplings, flowers, fences, paths and benches (🧺 Shop); fruit from your trees plants too.";
      chips.appendChild(p);
    }
    (el.querySelector(".tip") as HTMLElement).textContent = forKeys(this.area === "pieces" ? (now === TAKE ? "Tap a piece of yours, then again (or ✓) to take it down" : "Tap, then again (or ✓) · pieces snap to each other · green holds, yellow is near its limit") : this.held ? "Tap where it goes · ✓ puts it down · 🎒 puts it away" : this.area === "land" ? landTool(now!)!.tip : this.area === "home" ? "Tap a ring, then again (or ✓) · tap a decoration to move it" : "Tap the ground, then again (or ✓) · tap a thing to move it");
    const on = chips.querySelector("button.on") as HTMLElement | null;
    on?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
}

/** a flat quad in a ghost mesh (7 floats a vertex, smooth, `see` solid) */
function quad(out: number[], a: number[], b: number[], c: number[], d: number[], col: readonly number[], see: number) {
  for (const p of [a, b, c, a, c, d]) out.push(p[0]!, p[1]!, p[2]!, col[0]!, col[1]!, col[2]!, 40 + see);
}
/** the ring that marks a place in the house: in the wall's plane for a wall, flat on the floor, table or shelf */
function ring(out: number[], w: { sl: Slot; x: number; y: number; z: number; yaw: number }, col: readonly number[], see: number, k: number) {
  const r = (w.sl.kind === "wall" ? 0.28 : w.sl.kind === "floor" ? 0.32 : 0.11) * k, t = w.sl.kind === "shelf" ? 0.018 : 0.035, c = Math.cos(w.yaw), s = Math.sin(w.yaw);
  // local (a along the wall / x, b up or forward) to the world
  const P = (a: number, b: number) => w.sl.kind === "wall"
    ? [w.x + a * c + 0.03 * s, w.y + b, w.z - a * s + 0.03 * c]
    : [w.x + a * c + b * s, w.y + 0.015, w.z - a * s + b * c];
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2, ca = Math.cos(a0), sa = Math.sin(a0), cb = Math.cos(a1), sb = Math.sin(a1);
    quad(out, P(ca * r, sa * r), P(cb * r, sb * r), P(cb * (r - t), sb * (r - t)), P(ca * (r - t), sa * (r - t)), col, see);
  }
}

const LAND_HINT = "⛰️ Pick a tool, tap the ground to see what it does · tap again or ✓ to do it · ↶ takes it back";

const CSS = `
#g-build-btn{display:none!important}
#g-build-btn.on{display:flex!important}
#g-build-btn[data-n]::after{content:attr(data-n);position:absolute;right:-3px;top:-3px;min-width:17px;height:17px;border-radius:9px;background:#f0b44a;color:#2a1a08;font:800 11px/17px system-ui,sans-serif;text-align:center}
body.g-building #g-build-btn{background:#2b7186}
#g-build{position:fixed;left:calc(8px + var(--sl));right:calc(8px + var(--sr));top:calc(56px + var(--st) + var(--tut));z-index:6;border-radius:16px;padding:6px;box-sizing:border-box;display:none;flex-direction:column;gap:5px;max-width:640px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
body.g-building #g-build{display:flex}
body.g-building #g-tool,body.g-building #g-tray,body.g-building #g-jobs{display:none!important}
#g-build .top{display:flex;gap:6px;align-items:center}
#g-build .top b{flex:1;font:700 14px system-ui,sans-serif;color:var(--g-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#g-build .top button{height:38px;min-width:42px;border-radius:12px;background:rgba(255,255,255,.1);color:var(--g-text);font:700 18px system-ui,sans-serif;padding:0 10px;border:0;touch-action:manipulation}
#g-build:not(.home) .top .list,#g-build:not(.land) .top .size,#g-build.land .top .turn{display:none}
#g-build .top .swap{font-size:13px;background:#5a7f3a;color:#fff;white-space:nowrap}
#g-build .top .size{font-size:14px}
#g-build .top .done{background:#2b7186;font-size:14px;color:#fff}
#g-build .top button:disabled{opacity:.35}
#g-build .top button:active{transform:scale(.94)}
#g-build .chips{display:flex;gap:5px;overflow-x:auto;overscroll-behavior:contain;scrollbar-width:none;padding-bottom:1px}
#g-build .chips::-webkit-scrollbar{display:none}
#g-build .chips button{position:relative;flex:none;width:70px;height:72px;border-radius:12px;border:0;background:rgba(255,255,255,.08);color:var(--g-text);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:3px;touch-action:manipulation}
#g-build .chips button b{font-size:26px;line-height:1}
#g-build .chips button span{font:650 10.5px/1.1 system-ui,sans-serif;max-width:64px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#g-build .chips button small{font:500 9px system-ui,sans-serif;opacity:.65}
#g-build .chips button i{position:absolute;right:3px;top:3px;font:800 10px/16px system-ui,sans-serif;font-style:normal;min-width:16px;border-radius:8px;background:#f0b44a;color:#2a1a08}
#g-build .chips button i:empty{display:none}
#g-build .chips button.new{background:rgba(240,180,74,.28)}
#g-build .chips button.on{background:#2b7186;outline:2px solid #fff;outline-offset:-2px}
#g-build .chips button.cant{opacity:.5}
#g-build .none{font:500 12.5px/1.3 system-ui,sans-serif;color:var(--g-text);opacity:.85;padding:6px 4px}
#g-build .tip{font:500 11px system-ui,sans-serif;color:var(--g-text);opacity:.7;padding:0 4px}
/* a phone on its side: one row (Done, the strip, turn, take back), clear of the action buttons below */
@media (max-height:500px){
#g-build{flex-direction:row;align-items:center;max-width:min(640px,calc(100vw - 130px - var(--sl) - var(--sr)));padding:5px}
#g-build .top{display:contents}
#g-build .top b,#g-build .tip,#g-build .chips button small{display:none}
#g-build .top .done{order:-1;height:54px;padding:0 9px}
#g-build .chips{order:0;flex:1;min-width:0}
#g-build .top .turn,#g-build .top .undo,#g-build .top .list,#g-build .top .size,#g-build .top .swap{order:1;height:54px}
#g-build .chips button{height:54px;width:58px}
#g-build .chips button b{font-size:22px}
}
`;
