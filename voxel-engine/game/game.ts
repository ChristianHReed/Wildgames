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
import type { Input } from "../farm/player";
import { smoothKinds, hex } from "../farm/farm-scene";
import { ICONS, FOOD, STATION_NAME, has, give, type Recipe } from "./items";
import { Rowboat } from "./boat";
import { Fishing } from "./fishing";
import { Garden } from "./garden";
import { Kitchen, type Spot } from "./kitchen";
import { Hud, type Action } from "./hud";
import { buzz } from "./haptics";
import type { Layout } from "./layout";

const SAVE = "cozy-island-1";
/** the hunger bar empties in 15 minutes */
const HUNGER_PER_S = 100 / (15 * 60);

/** the scene with the cozy loop's places added (garden beds, kitchen) and the game started on it */
export function withGame(scene: Scene, layout: Layout): Scene {
  const garden = new Garden(scene, layout.garden), kitchen = new Kitchen(scene, layout.cook);
  return {
    ...scene,
    kinds: () => [...scene.kinds(), ...smoothKinds([...garden.kinds(), ...kitchen.kinds()])],
    game: (host) => new CozyGame(host, scene, layout, garden, kitchen),
  };
}

class CozyGame implements Game {
  layers: { mesh: Float32Array; v: number; dry?: boolean }[];
  private boat: Rowboat;
  private fishing: Fishing;
  private hud = new Hud();
  private time = 0;
  private hunger = 80;
  private seated = false;
  private landing: number[] | null = null;
  private castTo: [number, number, number] | null = null;
  private scanT = 0; private saveT = 0;
  private panel: { kind: "bag" } | { kind: "cook"; spot: Spot } | null = null;

  constructor(private h: GameHost, private scene: Scene, layout: Layout, private garden: Garden, private kitchen: Kitchen) {
    Object.assign(h.icons, ICONS);
    this.boat = new Rowboat(scene, layout.beach, hex("#c0452f"));
    this.fishing = new Fishing(scene, {
      circle: (o) => this.hud.circle(o), cancelCircle: () => this.hud.cancelCircle(), say: (t, s) => this.hud.say(t, s), tug: (on) => this.hud.tug(on),
      caught: (name, cm) => this.hud.caught("🐟", name, `${cm} cm · into the bag`),
    });
    this.layers = [{ mesh: new Float32Array(0), v: 0 }, { mesh: new Float32Array(0), v: 0 }, { mesh: new Float32Array(0), v: 0, dry: true }];
    this.hud.onBag = () => this.open(this.panel?.kind === "bag" ? null : { kind: "bag" });
    this.load();
    this.hud.say("Push the boat out, fish, pick, cook ✨", 3);
  }

  // ── saving ──
  private load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null");
      if (s) { Object.assign(this.h.inventory, s.bag ?? {}); this.hunger = s.hunger ?? 80; this.h.showInventory(); }
    } catch { /* a fresh start */ }
  }
  private save() { try { localStorage.setItem(SAVE, JSON.stringify({ bag: this.h.inventory, hunger: this.hunger })); } catch { /* private mode */ } }

  // ── frame ──
  update(dt: number, inp: Input): boolean {
    this.time += dt;
    const t = this.time, p = this.h.player, bag = this.h.inventory;
    // hunger: empty means no running and a slower walk
    this.hunger = Math.max(0, this.hunger - HUNGER_PER_S * dt);
    this.hud.hunger(this.hunger);
    if (this.hunger <= 0) { inp.run = false; inp.fwd *= 0.65; inp.right *= 0.65; }
    // cooking
    for (const r of this.kitchen.update(dt)) { give(bag, r.out, r.n); this.h.showInventory(); this.hud.say(`${ICONS[r.out] ?? ""} ${r.out} is ready!`, 2); buzz([20, 40, 20]); this.refreshPanel(); }
    this.hud.jobs(this.kitchen.jobs.map((j) => ({ icon: ICONS[j.r.out] ?? "", name: j.r.out, left: j.r.secs - j.t })));
    this.garden.update(t);
    if (this.garden.v !== this.layers[0]!.v) this.layers[0] = { mesh: this.garden.mesh, v: this.garden.v };
    this.fishing.update(dt, t, (k) => { give(bag, k); this.h.showInventory(); });

    // the boat: pushed down the beach, or rowed with the move stick while you sit in it
    let moved = false;
    if (this.seated) {
      const turn = this.fishing.busy ? this.boat.row(dt, 0, 0, this.h.world, t) : this.boat.row(dt, inp.fwd, inp.right, this.h.world, t);
      if (this.boat.knocked()) buzz(25);
      const e = this.boat.eye;
      p.yaw += turn; p.x = e[0]!; p.z = e[2]!; p.y = e[1]! - 1.6; p.vy = 0;
      moved = true;
    } else {
      this.boat.row(dt, 0, 0, this.h.world, t); // it bobs (and drifts to a stop) while you are ashore
      if (this.hud.holding === "push") {
        const d = this.boat.push(1.1 * dt), [fx, fz] = this.boat.fwd;
        p.x += fx * d; p.z += fz * d; // you walk along behind it
        if (this.boat.afloat) { this.hud.holding = null; this.hud.say("It floats! Wade out and get in", 2.2); buzz(30); }
        else if (Math.random() < dt * 3) buzz(6);
      }
    }

    // what can be done here (checked a few times a second), and what was pressed
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.2; this.scan(); }
    const a = this.hud.take();
    if (a) this.press(a);
    if (this.panel?.kind === "cook" && Math.hypot(this.panel.spot.x - p.x, this.panel.spot.z - p.z) > 3.5) this.open(null);
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }

    // moving meshes: the boat, the line and bobber, the fires
    const out: number[] = [], dry: number[] = [];
    this.boat.mesh(out); this.boat.dry(dry);
    this.fishing.mesh(out, p.eye, t);
    this.kitchen.mesh(out, t);
    this.layers[1] = { mesh: new Float32Array(out), v: this.layers[1]!.v + 1 };
    this.layers[2] = { mesh: new Float32Array(dry), v: this.layers[2]!.v + 1, dry: true };
    return moved;
  }

  /** the actions for where you are, best first */
  private scan() {
    const p = this.h.player, list: Action[] = [], b = this.boat, f = this.fishing;
    if (this.h.mode() !== "walk") { this.hud.actions([]); return; }
    if (this.seated) {
      this.landing = b.landing(this.h.world);
      if (f.state === "idle") { this.castTo = f.aim(p.eye, p.dir, 0.4); if (this.castTo) list.push({ id: "cast", icon: "🎣", label: "Cast" }); }
      else if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
      if (this.landing && f.state === "idle") list.push({ id: "get-out", icon: "🪜", label: "Get out" });
      this.hud.actions(list); return;
    }
    if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
    if (f.busy) { this.hud.actions(list); return; }
    const [sx, sz] = b.stern;
    if (!b.afloat && Math.hypot(sx - p.x, sz - p.z) < 2.6) list.push({ id: "push", icon: "💪", label: "Hold to push", hold: true });
    if (b.afloat && Math.hypot(b.x - p.x, b.z - p.z) < 3.4) list.push({ id: "get-in", icon: "⛵", label: "Get in" });
    const s = this.kitchen.near(p.x, p.z);
    if (s) list.push({ id: "cook", icon: s.at === "quern" ? "🌾" : s.at === "oven" ? "🔥" : "🍲", label: s.at === "quern" ? "Grind" : s.at === "oven" ? "Bake" : "Cook" });
    const pl = this.garden.ripeNear(p.x, p.z, this.time);
    if (pl) list.push({ id: "pick", icon: ICONS[pl.crop]!, label: `Pick ${pl.crop.toLowerCase()}` });
    if (list.length < 2) { this.castTo = f.aim(p.eye, p.dir, 0.35); if (this.castTo) list.push({ id: "cast", icon: "🎣", label: "Cast" }); }
    this.hud.actions(list);
  }

  private press(id: string) {
    const p = this.h.player, b = this.boat;
    if (id === "cast" && this.castTo) { this.fishing.cast(this.castTo, p.eye); this.open(null); }
    else if (id === "reel-in") this.fishing.stop();
    else if (id === "get-in" && b.afloat) {
      this.seated = true; p.yaw = b.faceBow; p.pitch = -0.05; this.open(null);
      this.hud.say("Row with the move stick · cast from the boat", 2.4); buzz(15);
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
    }
    this.scanT = 0;
  }
  private picked(pl: Parameters<Garden["pick"]>[0]) {
    const [k, n] = this.garden.pick(pl, this.time);
    give(this.h.inventory, k, n); this.h.showInventory(); buzz(12);
    this.hud.say(`+${n} ${ICONS[k]} ${k}`, 1);
  }

  // ── panels ──
  private open(p: CozyGame["panel"]) { this.panel = p; this.refreshPanel(); }
  private refreshPanel() {
    const bag = this.h.inventory, p = this.panel;
    if (!p) { this.hud.panel("", null); return; }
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
      btn: s.at === "quern" ? "Grind" : s.at === "oven" ? "Bake" : "Cook", ok: !busy && has(bag, r.needs),
      go: () => { if (this.kitchen.start(r, s, bag)) { this.h.showInventory(); buzz(15); this.hud.say(`${ICONS[r.out]} ${r.out}: ${r.secs}s`, 1.4); } this.refreshPanel(); },
    }));
    this.hud.panel(`${STATION_NAME[s.at]}${busy ? " · busy" : ""}`, rows);
  }
  private eat(k: string) {
    const bag = this.h.inventory;
    if ((bag[k] ?? 0) < 1) return;
    bag[k]! -= 1; if (bag[k]! < 1) delete bag[k];
    this.hunger = Math.min(100, this.hunger + (FOOD[k] ?? 0));
    this.h.showInventory(); buzz(15); this.hud.say(`Yum! ${this.h.icons[k] ?? ""}`, 1.2); this.refreshPanel();
  }

  tap(ndc: [number, number]) {
    if (this.seated || this.fishing.busy) return true; // in the boat and while fishing, taps don't swing tools
    const pl = this.garden.under(this.h.player.eye, this.h.rayDir(ndc), this.time);
    if (pl) { this.picked(pl); return true; }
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
