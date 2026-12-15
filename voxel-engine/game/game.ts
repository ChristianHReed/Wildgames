/**
 * The cozy survival loop, put on top of a scene (`withGame`): fish from a rowboat or the shore, harvest wheat with
 * the scythe and grind it, pick tomatoes, onions and basil, then bake bread and pizza and cook a fish stew. Food
 * fills the hunger bar, which slowly empties (when it is empty you can no longer run).
 *
 * The viewer calls `update` every frame and `tap` on every tap (scene.ts `Game`); the game draws its moving things
 * as extra meshes (`layers`) and holds the fishing rod when fishing. The bag is the viewer's (the one the scythe
 * gathers wheat into), kept between visits in localStorage.
 */
import type { Scene, Game, GameHost } from "../farm/scene";
import type { AvatarState } from "../farm/character";
import type { Input } from "../farm/player";
import { smoothKinds, hex } from "../farm/farm-scene";
import { ICONS, FOOD, STATION_NAME, has, give, type Recipe } from "./items";
import { Boat, type BoatSpec, type Wind } from "./boat";
import { SeaLife } from "./sealife";
import { Fishing } from "./fishing";
import { Garden } from "./garden";
import { Kitchen, type Spot } from "./kitchen";
import { Hud, type Action } from "./hud";
import { buzz } from "./haptics";
import type { Layout, Extra, ExtraCtx } from "./layout";
export type { Extra, ExtraCtx };
import { Tour, STEPS, type TourWorld } from "./tutorial";
import { Stores, HOLDS, count, carryPose, type Box } from "./storage";
import { OliveGrove } from "./olives";
import { BOX_SIZE } from "./props";

const SAVE = "cozy-island-1";
/** the hunger bar empties in 15 minutes */
const HUNGER_PER_S = 100 / (15 * 60);

/** the scene with the cozy loop's places added (garden beds, kitchen) and the game started on it */
export function withGame(scene: Scene, layout: Layout): Scene {
  const garden = new Garden(scene, layout.garden), kitchen = new Kitchen(scene, layout.cook, layout.press);
  return {
    ...scene,
    kinds: () => [...scene.kinds(), ...smoothKinds([...garden.kinds(), ...kitchen.kinds()])],
    game: (host) => new CozyGame(host, scene, layout, garden, kitchen),
  };
}

/** the layers the game draws: what changes slowly, and what moves every frame */
const L_GARDEN = 0, L_MOVING = 1, L_DRY = 2, L_MOORED = 3, L_MOORED_DRY = 4, L_LIFE = 5, L_STORES = 6, L_OLIVES = 7, L_EXTRA = 8;

class CozyGame implements Game {
  layers: { mesh: Float32Array; v: number; dry?: boolean }[];
  /** every boat: the rowboat on the beach first, then those moored in the harbours */
  private boats: Boat[];
  /** the one you are in (or were last in) */
  private boat: Boat;
  /** the boats drawn as one still mesh, rocked by the swell on the GPU (rebuilt when one leaves or joins) */
  private moored = new Set<Boat>();
  private sea: SeaLife;
  private wind: Wind = { x: -1, z: 0, k: 0.8 };
  private ironsT = 0;
  private fishing: Fishing;
  private hud = new Hud();
  private time = 0;
  private hunger = 80;
  private seated = false;
  private landing: number[] | null = null;
  private castTo: [number, number, number] | null = null;
  private scanT = 0; private saveT = 0;
  /** the oars' stroke (cycles) and how hard you pull; the tiller's swing (rad): the player character follows them */
  private rowPh = 0; private rowPull = 0; private tillerA = 0;
  private panel: { kind: "bag" } | { kind: "cook"; spot: Spot } | { kind: "tour" } | { kind: "box"; box: Box } | null = null;
  /** crates, barrels and oil jars, and the one in your arms */
  private stores: Stores;
  private grove: OliveGrove;
  /** where the character stood and faced last frame (the carried box goes in its arms) */
  private body = { x: 0, y: 0, z: 0, yaw: 0, t: -1 };
  /** the optional tour for new players (asked on the first visit; ❓ brings it back) */
  private tour: Tour;
  private fishWas = "idle";
  /** what each boat was made from (a voyage to another island takes it along) */
  private specs = new Map<Boat, BoatSpec>();
  /** more going on here (layout.extras): each draws one layer after the game's own */
  private extras: Extra[] = [];
  private ctx: ExtraCtx;

  constructor(private h: GameHost, private scene: Scene, layout: Layout, private garden: Garden, private kitchen: Kitchen) {
    Object.assign(h.icons, ICONS);
    const moorings: BoatSpec[] = layout.moorings ?? [];
    const specs: BoatSpec[] = [{ ...layout.beach, paint: hex("#c0452f"), rig: "oars", beached: true }, ...moorings];
    this.boats = specs.map((m) => { const b = new Boat(scene, m); this.specs.set(b, m); return b; });
    this.boat = this.boats[0]!;
    // sailed in from another island: in your boat, under way
    const came = layout.arrive?.();
    if (came) {
      const b = new Boat(scene, came.spec); b.speed = came.speed; this.specs.set(b, came.spec);
      this.boats.push(b); this.boat = b; this.seated = true;
    }
    const hb = layout.harbour;
    this.sea = new SeaLife(scene, hb ? [{ x: hb.x + 15, z: hb.z + 3 }, { x: hb.x, z: hb.z + 52 }] : []);
    this.fishing = new Fishing(scene, {
      circle: (o) => this.hud.circle(o), cancelCircle: () => this.hud.cancelCircle(), say: (t, s) => this.hud.say(t, s), tug: (on) => this.hud.tug(on),
      caught: (name, cm) => { this.hud.caught("🐟", name, `${cm} cm · into the bag`); this.tour.event("caught"); },
      fishNear: (x, z) => this.sea.fishNear(x, z),
    });
    const empty = (dry = false) => ({ mesh: new Float32Array(0), v: 0, dry });
    this.layers = [empty(), empty(), empty(true), empty(), empty(true), empty(), empty(), empty()];
    this.stores = new Stores(startBoxes(scene, layout));
    this.grove = new OliveGrove(layout.olives ?? []);
    const self = this;
    this.ctx = {
      host: h, get seated() { return self.seated; }, get boat() { return self.boat; },
      specOf: (b) => self.specs.get(b) ?? { x: b.x, z: b.z, yaw: b.yaw, paint: hex("#c0452f"), rig: b.rig },
      say: (t, secs) => self.hud.say(t, secs), save: () => self.save(),
    };
    this.extras = layout.extras?.() ?? [];
    for (const _ of this.extras) this.layers.push(empty());
    this.hud.onBag = () => this.open(this.panel?.kind === "bag" ? null : { kind: "bag" });
    this.load();
    this.tour = new Tour(this.tourWorld(scene, layout));
    this.tour.onSay = (t, s) => this.hud.say(t, s);
    this.tour.onMenu = () => this.open(this.panel?.kind === "tour" ? null : { kind: "tour" });
    if (!this.tour.on && !document.getElementById("t-ask")) this.hud.say("Push the boat out, fish, pick, cook ✨", 3);
  }

  /** what the tour looks at */
  private tourWorld(scene: Scene, layout: Layout): TourWorld {
    const h = this.h, mid = (r: { x0: number; z0: number; x1: number; z1: number }) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
    const nearest = <T extends { x: number; z: number }>(list: T[]) => {
      const p = h.player; let b: T | null = null, d = Infinity;
      for (const o of list) { const e = Math.hypot(o.x - p.x, o.z - p.z); if (e < d) { d = e; b = o; } }
      return b ? { x: b.x, z: b.z } : null;
    };
    return {
      touchy: h.touchy,
      me: () => ({ x: h.player.x, z: h.player.z, yaw: h.player.yaw, swimming: h.player.swimming, riding: h.riding() }),
      boat: () => ({ seated: this.seated, sails: this.boat.sails, speed: Math.abs(this.boat.speed), x: this.boat.x, z: this.boat.z }),
      rowboat: () => { const r = this.boats[0]!, [x, z] = r.stern; return { afloat: r.afloat, stern: { x: x!, z: z! } }; },
      bag: () => h.inventory,
      fishNear: () => this.sea.fishNear(h.player.x, h.player.z),
      school: () => this.sea.nearestSchool(h.player.x, h.player.z),
      doors: () => h.world.doors.map((d) => (d.open ? 1 : 0)).join(""),
      door: () => nearest(h.world.doors.map((d) => ({ x: d.p[0]!, z: d.p[2]! }))),
      bike: () => nearest(scene.bikes ?? []),
      garden: () => mid(layout.garden),
      wheat: () => nearest((layout.wheat ?? []).map(mid)),
      station: (at) => nearest(this.kitchen.spots.filter((s) => s.at === at)),
      sailboat: () => nearest(this.boats.filter((b) => b.sails && b.afloat)),
      olive: () => nearest(this.grove.trees.filter((t) => this.grove.ripe(t, this.time) >= 1)),
      box: (kind) => nearest(this.stores.boxes.filter((b) => !kind || b.kind === kind)),
      carrying: () => !!this.stores.carried,
    };
  }

  // ── saving ──
  private load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null");
      if (s) { Object.assign(this.h.inventory, s.bag ?? {}); this.hunger = s.hunger ?? 80; this.h.showInventory(); }
    } catch { /* a fresh start */ }
  }
  private save() { try { localStorage.setItem(SAVE, JSON.stringify({ bag: this.h.inventory, hunger: this.hunger })); } catch { /* private mode */ } this.stores.save(); }

  // ── frame ──
  update(dt: number, inp: Input): boolean {
    this.time += dt;
    const t = this.time, p = this.h.player, bag = this.h.inventory;
    // hunger: empty means no running and a slower walk
    this.hunger = Math.max(0, this.hunger - HUNGER_PER_S * dt);
    this.hud.hunger(this.hunger);
    if (this.hunger <= 0) { inp.run = false; inp.fwd *= 0.65; inp.right *= 0.65; }
    if (this.stores.carried && !this.seated) { inp.run = false; inp.fwd *= 0.8; inp.right *= 0.8; } // a load in your arms: no running
    this.grove.update(dt, t, p.x, p.z);
    if (this.grove.v !== this.layers[L_OLIVES]!.v) this.layers[L_OLIVES] = { mesh: this.grove.mesh, v: this.grove.v };
    this.stores.update();
    if (this.stores.v !== this.layers[L_STORES]!.v) this.layers[L_STORES] = { mesh: this.stores.mesh, v: this.stores.v };
    // cooking
    for (const r of this.kitchen.update(dt)) { give(bag, r.out, r.n); this.h.showInventory(); this.hud.say(`${ICONS[r.out] ?? ""} ${r.out} is ready!`, 2); buzz([20, 40, 20]); this.refreshPanel(); }
    this.hud.jobs(this.kitchen.jobs.map((j) => ({ icon: ICONS[j.r.out] ?? "", name: j.r.out, left: j.r.secs - j.t })));
    this.garden.update(t);
    if (this.garden.v !== this.layers[L_GARDEN]!.v) this.layers[L_GARDEN] = { mesh: this.garden.mesh, v: this.garden.v };
    this.fishing.update(dt, t, (k) => { give(bag, k); this.h.showInventory(); });
    const fs = this.fishing.state;
    if (fs !== this.fishWas) { if (fs === "wait") this.tour.event("cast"); if (fs === "reel") this.tour.event("hooked"); this.fishWas = fs; }
    this.tour.update(dt);

    // the wind turns slowly round the east and gusts
    const wa = Math.PI + 0.45 * Math.sin(t / 95) + 0.15 * Math.sin(t / 23);
    this.wind = { x: Math.cos(wa), z: Math.sin(wa), k: 0.7 + 0.3 * Math.sin(t / 41) };
    // the boats: the one you sit in is steered with the move stick; the rest drift to a stop and rest
    let moved = false;
    const b = this.boat;
    for (const o of this.boats) if (o !== b || !this.seated) o.drift(dt, this.h.world, t, this.wind, this.boats);
    if (this.seated) {
      const turn = this.fishing.busy ? b.drive(dt, 0, 0, this.h.world, t, this.wind, this.boats) : b.drive(dt, inp.fwd, inp.right, this.h.world, t, this.wind, this.boats);
      if (b.knocked()) buzz(25);
      const e = b.eye;
      if (!this.fishing.busy) {
        const pull = Math.min(1, Math.hypot(inp.fwd, inp.right * 0.7));
        this.rowPull += (pull - this.rowPull) * Math.min(1, dt * 4);
        this.rowPh += dt * 0.8 * pull * (inp.fwd < -0.2 ? -1 : 1);
        this.tillerA += (-inp.right * 0.6 - this.tillerA) * Math.min(1, dt * 5);
      }
      p.yaw += turn; p.x = e[0]!; p.z = e[2]!; p.y = e[1]! - 1.6; p.vy = 0;
      moved = true;
      if (b.sails) {
        this.ironsT -= dt;
        if (b.irons && b.sheet > 0.4 && this.ironsT <= 0) { this.ironsT = 6; this.hud.say("In irons: steer off the wind ↩︎", 1.8); }
        const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
        this.hud.wind(Math.atan2(this.wind.x * rx + this.wind.z * rz, this.wind.x * fx + this.wind.z * fz), b.irons && b.sheet > 0.1, b.sheet);
      } else this.hud.wind(null);
    } else {
      this.hud.wind(null);
      if (this.hud.holding === "push") {
        const r = this.boats[0]!, d = r.push(1.1 * dt), [fx, fz] = r.fwd;
        p.x += fx * d; p.z += fz * d; // you walk along behind it
        if (r.afloat) { this.hud.holding = null; this.hud.say("It floats! Wade out and get in", 2.2); buzz(30); }
        else if (Math.random() < dt * 3) buzz(6);
      }
    }

    // what can be done here (checked a few times a second), and what was pressed
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.2; this.scan(); }
    const a = this.hud.take();
    if (a) this.press(a);
    if (this.panel?.kind === "cook" && Math.hypot(this.panel.spot.x - p.x, this.panel.spot.z - p.z) > 3.5) this.open(null);
    if (this.panel?.kind === "box" && (Math.hypot(this.panel.box.x - p.x, this.panel.box.z - p.z) > 3 || this.stores.carried === this.panel.box)) this.open(null);
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }

    // moving meshes: the boats under way, the line and bobber, the fires; the moored boats when one comes or goes
    const out: number[] = [], dry: number[] = [];
    let changed = false;
    for (const o of this.boats) {
      const rest = o.resting && !(this.seated && o === b);
      if (rest !== this.moored.has(o)) { changed = true; if (rest) this.moored.add(o); else this.moored.delete(o); }
      if (!rest) { o.mesh(out, t); o.dry(dry); }
      o.rollerMesh(out);
    }
    if (changed) {
      const m: number[] = [], md: number[] = [];
      for (const o of this.moored) { o.restMesh(m); o.dry(md, true); }
      this.layers[L_MOORED] = { mesh: new Float32Array(m), v: this.layers[L_MOORED]!.v + 1 };
      this.layers[L_MOORED_DRY] = { mesh: new Float32Array(md), v: this.layers[L_MOORED_DRY]!.v + 1, dry: true };
    }
    this.fishing.mesh(out, p.eye, t);
    this.kitchen.mesh(out, t);
    // the box in your arms: where the character stood last frame (in first person, just in front of you)
    const bd = this.time - this.body.t < 0.2 ? this.body : { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    this.stores.carriedMesh(out, bd.x, bd.y, bd.z, bd.yaw);
    this.layers[L_MOVING] = { mesh: new Float32Array(out), v: this.layers[L_MOVING]!.v + 1 };
    this.layers[L_DRY] = { mesh: new Float32Array(dry), v: this.layers[L_DRY]!.v + 1, dry: true };
    // the sea's life: dolphins come to ride with a boat that is under way
    const [bx, bz] = b.fwd;
    this.extras.forEach((x, i) => {
      x.update(dt, t, this.ctx);
      const l = this.layers[L_EXTRA + i]!;
      if (l.v !== x.v) this.layers[L_EXTRA + i] = { mesh: x.mesh, v: x.v };
    });
    this.layers[L_LIFE] = { mesh: this.sea.update(dt, t, p.eye, this.seated ? { x: b.x, z: b.z, fx: bx, fz: bz, speed: b.speed } : null), v: this.layers[L_LIFE]!.v + 1 };
    return moved;
  }

  /** the player character: rowing, at the helm or fishing in a boat; pushing the boat out; fishing; cooking */
  avatar(base: AvatarState): AvatarState {
    const p = this.h.player, b = this.boat, f = this.fishing, still = (base.speed ?? 0) < 0.3;
    const fish = { state: f.state, t: f.stateT };
    for (const o of this.boats) o.rowing = false;
    if (this.seated) {
      const s = b.sitter(this.tillerA);
      if (f.busy) return { ...base, act: "fish", frame: s.frame, seatY: s.seatY, fish, tool: undefined };
      if (b.sails) return { ...base, act: "helm", frame: s.frame, seatY: s.seatY, tiller: s.tiller, tool: undefined };
      b.rowing = true;
      return { ...base, act: "row", frame: s.frame, seatY: s.seatY, oars: { lock: s.lock, phase: this.rowPh, pull: this.rowPull }, tool: undefined };
    }
    if (this.hud.holding === "push") return { ...base, act: "push", yaw: this.boats[0]!.faceBow, speed: 1.1, tool: undefined };
    const c = this.stores.carried;
    if (c) {
      this.body = { x: base.x, y: base.y, z: base.z, yaw: base.yaw, t: this.time };
      if (base.act === "stand" || base.act === "walk") return { ...base, carry: carryPose(c.kind).hands, tool: undefined };
      return { ...base, tool: undefined };
    }
    if (f.busy && base.act !== "swim") return { ...base, act: "fish", yaw: p.yaw, fish, tool: undefined };
    const s = this.panel?.kind === "cook" ? this.panel.spot : this.kitchen.jobs.map((j) => j.spot).find((sp) => Math.hypot(sp.x - p.x, sp.z - p.z) < 2.2);
    if (s && still && (base.act === "stand" || base.act === "walk")) {
      const dx = s.x - p.x, dz = s.z - p.z;
      return { ...base, act: "cook", yaw: Math.atan2(-dx, -dz), cook: { at: s.at, d: Math.hypot(dx, dz) }, tool: undefined };
    }
    return base;
  }

  /** the actions for where you are, best first */
  private scan() {
    const p = this.h.player, list: Action[] = [], b = this.boat, f = this.fishing, r = this.boats[0]!;
    if (this.h.mode() !== "walk") { this.hud.actions([]); return; }
    if (this.seated) {
      this.landing = b.landing(this.h.world);
      if (f.state === "idle") { this.castTo = f.aim(p.eye, p.dir, 0.4); if (this.castTo) list.push({ id: "cast", icon: "🎣", label: "Cast" }); }
      else if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
      if (this.landing && f.state === "idle") list.push({ id: "get-out", icon: "🪜", label: "Get out" });
      else if (f.state === "idle" && list.length < 2) list.push({ id: "swim", icon: "🏊", label: "Swim" });
      this.hud.actions(list); return;
    }
    if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
    if (f.busy) { this.hud.actions(list); return; }
    const c = this.stores.carried;
    if (c) { // both arms full: set it down (aboard a boat alongside, if one will take it)
      const H = HOLDS[c.kind], b = this.nearBoat() as (Boat & { stow?: (x: Box) => boolean }) | null;
      list.push(b?.stow ? { id: "stow", icon: "⚓", label: "Load aboard" } : { id: "drop", icon: H.icon, label: "Put down" });
      if (b?.stow) list.push({ id: "drop", icon: H.icon, label: "Put down" });
      this.hud.actions(list); return;
    }
    const [sx, sz] = r.stern;
    if (!r.afloat && Math.hypot(sx - p.x, sz - p.z) < 2.6) list.push({ id: "push", icon: "💪", label: "Hold to push", hold: true });
    const near = this.nearBoat();
    if (near) list.push({ id: "get-in", icon: near.sails ? "⛵" : "🚣", label: near.sails ? "Sail" : "Get in" });
    const s = this.kitchen.near(p.x, p.z);
    if (s) list.push({ id: "cook", icon: STATION_ICON[s.at], label: STATION_VERB[s.at] });
    const pl = this.garden.ripeNear(p.x, p.z, this.time);
    if (pl) list.push({ id: "pick", icon: ICONS[pl.crop]!, label: `Pick ${pl.crop.toLowerCase()}` });
    const box = this.stores.near(p.x, p.y, p.z);
    if (box) { list.push({ id: "open-box", icon: HOLDS[box.kind].icon, label: `Open ${HOLDS[box.kind].name.toLowerCase()}` }); list.push({ id: "lift", icon: "🙌", label: "Pick up" }); }
    if (!pl && this.grove.ripeNear(p.x, p.z, this.time)) list.unshift({ id: "olives", icon: "🫒", label: "Pick olives" });
    if (list.length < 2) { this.castTo = f.aim(p.eye, p.dir, 0.35); if (this.castTo) list.push({ id: "cast", icon: "🎣", label: "Cast" }); }
    this.hud.actions(list);
  }

  /** the afloat boat within reach to climb into (from a quay, the shallows or swimming), nearest first */
  private nearBoat() {
    const p = this.h.player; let best: Boat | null = null, d = Infinity;
    for (const o of this.boats) { const e = Math.hypot(o.x - p.x, o.z - p.z) - o.LH * 0.6; if (o.afloat && e < 2.4 && e < d) { d = e; best = o; } }
    return best;
  }
  private press(id: string) {
    const p = this.h.player;
    if (id === "cast" && this.castTo) { this.fishing.cast(this.castTo, p.eye); this.open(null); }
    else if (id === "reel-in") this.fishing.stop();
    else if (id === "get-in") {
      const b = this.nearBoat(); if (!b || this.stores.carried) return;
      this.boat = b; this.seated = true; this.tour.event("get-in"); p.yaw = b.faceBow; p.pitch = -0.05; this.open(null);
      this.hud.say(b.sails ? "Stick up: haul in the sail · left/right: steer" : "Row with the move stick · cast from the boat", 2.6); buzz(15);
    } else if (id === "swim") {
      this.seated = false; this.fishing.stop();
      const [x, y, z] = this.boat.overSide();
      p.x = x!; p.z = z!; p.y = y! - 1.32; p.vy = -1; buzz(20); this.tour.event("swim");
      this.hud.say("Splash! Swim with the move stick", 1.8);
    } else if (id === "get-out" && this.landing) {
      this.seated = false; this.fishing.stop();
      p.x = this.landing[0]!; p.y = this.landing[1]! + 0.02; p.z = this.landing[2]!; p.vy = 0;
      for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
    } else if (id === "pick") {
      const pl = this.garden.ripeNear(p.x, p.z, this.time);
      if (pl) this.picked(pl);
    } else if (id === "cook") {
      const s = this.kitchen.near(p.x, p.z);
      if (s) this.open({ kind: "cook", spot: s });
    } else if (id === "olives") {
      const t = this.grove.ripeNear(p.x, p.z, this.time);
      if (t) this.pickedOlives(t);
    } else if (id === "open-box") {
      const b = this.stores.near(p.x, p.y, p.z);
      if (b) this.open({ kind: "box", box: b });
    } else if (id === "lift") {
      const b = this.stores.near(p.x, p.y, p.z);
      if (b && this.stores.lift(b)) { this.open(null); buzz(15); this.tour.event("lift"); this.hud.say(`${HOLDS[b.kind].icon} Carrying: no running`, 1.4); }
      else if (b) this.hud.say("Lift the top one off first", 1.4);
    } else if (id === "drop") this.putDown();
    else if (id === "stow") {
      const c = this.stores.carried, b = this.nearBoat() as (Boat & { stow?: (x: Box) => boolean }) | null;
      if (c && b?.stow?.(c)) { this.stores.remove(c); buzz([15, 30, 15]); this.tour.event("drop"); this.hud.say(`${HOLDS[c.kind].icon} Loaded aboard`, 1.4); }
      else if (c) this.hud.say("The hold is full", 1.4);
    }
    this.scanT = 0;
  }
  /** set the box in your arms down just in front of you: on the ground, a quay, or on another box */
  private putDown() {
    const p = this.h.player, c = this.stores.carried; if (!c) return;
    const bd = this.time - this.body.t < 0.2 ? this.body : { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, f = carryPose(c.kind).fwd + 0.05;
    const x = bd.x - Math.sin(bd.yaw) * f, z = bd.z - Math.cos(bd.yaw) * f;
    const y = this.stores.restAt(this.h.world, x, z, p.y, this.scene.waterY ?? 0);
    if (y === null || p.swimming) { this.hud.say("Nowhere to set it down here", 1.4); return; }
    this.stores.drop(x, y, z, bd.yaw); buzz(20); this.tour.event("drop");
    this.hud.say(`${HOLDS[c.kind].icon} Set down`, 1);
  }
  private pickedOlives(t: OliveGrove["trees"][number]) {
    const n = this.grove.pick(t, this.time);
    give(this.h.inventory, "Olives", n); this.h.showInventory(); buzz(12); this.tour.event("olives");
    this.hud.say(`+${n} 🫒 Olives`, 1);
  }
  private picked(pl: Parameters<Garden["pick"]>[0]) {
    const [k, n] = this.garden.pick(pl, this.time);
    give(this.h.inventory, k, n); this.h.showInventory(); buzz(12); this.tour.event("pick");
    this.hud.say(`+${n} ${ICONS[k]} ${k}`, 1);
  }

  // ── panels ──
  private open(p: CozyGame["panel"]) { this.panel = p; this.refreshPanel(); }
  private refreshPanel() {
    const bag = this.h.inventory, p = this.panel;
    if (!p) { this.hud.panel("", null); return; }
    if (p.kind === "tour") {
      const go = (i: number) => () => { this.open(null); this.tour.go(i); };
      const rows = [
        { icon: "▶️", name: "From the beginning", sub: "Every step, one at a time", btn: "Start", ok: true, go: go(0) },
        ...STEPS.map((s, i) => ({ icon: s.icon, name: s.title, sub: i === this.tour.step ? "You are here" : "", btn: "Show", ok: true, go: go(i) })),
      ];
      if (this.tour.on) rows.push({ icon: "✋", name: "Stop the tour", sub: "Tap ❓ Tour to come back", btn: "Stop", ok: true, go: () => { this.open(null); this.tour.end(); } });
      this.hud.panel("❓ Island tour", rows);
      return;
    }
    if (p.kind === "box") {
      const b = p.box, H = HOLDS[b.kind], rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] = [];
      for (const [k, n] of Object.entries(b.items)) rows.push({
        icon: this.h.icons[k] ?? "•", name: `${k} × ${n}`, sub: "In here", btn: "Take",
        ok: true, go: () => { this.stores.take(b, bag, k); this.h.showInventory(); buzz(10); this.refreshPanel(); },
      });
      for (const k of H.takes) if ((bag[k] ?? 0) >= 1) rows.push({
        icon: this.h.icons[k] ?? "•", name: `${k} × ${Math.floor(bag[k]!)}`, sub: "In your bag", btn: "Put in",
        ok: this.stores.room(b) > 0, go: () => { if (this.stores.store(b, bag, k)) { this.tour.event("store"); buzz(10); } this.h.showInventory(); this.refreshPanel(); },
      });
      if (!rows.length) rows.push({ icon: H.icon, name: "Empty", sub: `${H.name}s hold ${H.takes.join(", ").toLowerCase()}`, btn: "", ok: false, go: () => {} });
      this.hud.panel(`${H.icon} ${H.name} · ${count(b)}/${H.cap}`, rows);
      return;
    }
    if (p.kind === "bag") {
      const rows = Object.entries(bag).filter(([, n]) => n >= 1).map(([k, n]) => ({
        icon: this.h.icons[k] ?? "•", name: `${k} × ${Math.floor(n)}`, sub: FOOD[k] ? `Fills ${FOOD[k]}% of your hunger` : "",
        btn: FOOD[k] ? "Eat" : "", ok: this.hunger < 99, go: () => this.eat(k),
      }));
      this.hud.panel(`🎒 Bag · hunger ${Math.round(this.hunger)}%`, rows);
      return;
    }
    const s = p.spot, busy = this.kitchen.jobs.find((j) => j.spot === s);
    const chips = (r: Recipe) => Object.entries(r.needs).map(([k, n]) => `<span class="${(bag[k] ?? 0) >= n ? "" : "no"}">${this.h.icons[k] ?? ""} ${k} ${Math.floor(bag[k] ?? 0)}/${n}</span>`).join("");
    const rows = this.kitchen.recipes(s.at).map((r) => ({
      icon: ICONS[r.out] ?? "", name: r.out + (busy?.r === r ? ` · ${Math.ceil(r.secs - busy.t)}s` : ""), sub: chips(r),
      btn: STATION_VERB[s.at], ok: !busy && has(bag, r.needs),
      go: () => { if (this.kitchen.start(r, s, bag)) { this.h.showInventory(); buzz(15); this.tour.event(`cook:${r.out}`); this.hud.say(`${ICONS[r.out]} ${r.out}: ${r.secs}s`, 1.4); } this.refreshPanel(); },
    }));
    this.hud.panel(`${STATION_NAME[s.at]}${busy ? " · busy" : ""}`, rows);
  }
  private eat(k: string) {
    const bag = this.h.inventory;
    if ((bag[k] ?? 0) < 1) return;
    bag[k]! -= 1; if (bag[k]! < 1) delete bag[k];
    this.hunger = Math.min(100, this.hunger + (FOOD[k] ?? 0));
    this.tour.event("eat");
    this.h.showInventory(); buzz(15); this.hud.say(`Yum! ${this.h.icons[k] ?? ""}`, 1.2); this.refreshPanel();
  }

  tap(ndc: [number, number]) {
    if (this.seated || this.fishing.busy || this.stores.carried) return true; // in the boat, while fishing or carrying, taps don't swing tools
    const eye = this.h.player.eye, dir = this.h.rayDir(ndc);
    const pl = this.garden.under(eye, dir, this.time);
    if (pl) { this.picked(pl); return true; }
    const box = this.stores.under(eye, dir);
    if (box && Math.hypot(box.x - this.h.player.x, box.z - this.h.player.z) < 3) { this.open({ kind: "box", box }); return true; }
    const tree = this.grove.under(eye, dir, this.time);
    if (tree && Math.hypot(tree.x - this.h.player.x, tree.z - this.h.player.z) < 3.5 * tree.scale) { this.pickedOlives(tree); return true; }
    return false;
  }
  held(eye: number[], dir: number[], bob: number) {
    const rod = this.seated || this.fishing.busy;
    if (rod !== document.body.classList.contains("g-rod")) document.body.classList.toggle("g-rod", rod); // the tool bar steps aside
    if (this.seated !== document.body.classList.contains("g-boat")) document.body.classList.toggle("g-boat", this.seated);
    if (!rod) return null;
    return this.fishing.held(eye, dir, bob, this.time);
  }
}

const STATION_ICON: Record<Spot["at"], string> = { quern: "🌾", oven: "🔥", pot: "🍲", press: "🫒" };
const STATION_VERB: Record<Spot["at"], string> = { quern: "Grind", oven: "Bake", pot: "Cook", press: "Press" };

/**
 * The containers you start with: two crates (one stacked on the other) and a barrel by the outdoor kitchen, and two
 * oil jars beside the olive press. Kept flat by the layout's plots.
 */
function startBoxes(scene: Scene, layout: Layout): Omit<Box, "id" | "items">[] {
  const c = layout.cook, at = (kind: Box["kind"], x: number, z: number, yaw = 0, up = 0) => ({ kind, x, y: scene.heightAt(x, z) + up, z, yaw });
  const list = [
    at("crate", c.x0 + 0.45, c.z1 - 0.4, 0.1), at("crate", c.x0 + 0.45, c.z1 - 0.4, 0.1, BOX_SIZE.crate.h),
    at("barrel", c.x0 + 0.4, c.z1 - 1.25),
  ];
  const pr = layout.press;
  if (pr) list.push(at("jar", pr.x1 - 0.35, pr.z1 - 0.35), at("jar", pr.x1 - 0.85, pr.z1 - 0.3));
  return list;
}
