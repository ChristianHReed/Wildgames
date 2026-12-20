/**
 * The cozy survival loop, put on top of a scene (`withGame`): fish from a rowboat or the shore, harvest wheat with
 * the scythe and grind it, pick tomatoes, onions and basil, then bake bread and pizza and cook a fish stew. Food
 * fills the hunger bar, which slowly empties. Let it run dry and you pass out: the ferryman carries you home, and
 * charges the fare for the ride (all the coins you have, if that is less).
 *
 * The day turns and the weather changes (game/weather.ts): out in the cold or the rain without the right clothes,
 * the hunger bar drains faster. The clothes are bought on the upgrade path and put on by themselves.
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
import { Boat, type BoatSpec, type Cargo, type Wind } from "./boat";
import { SeaLife } from "./sealife";
import { Fishing } from "./fishing";
import { RODS, SPECIES, logCatch, readBook, rodTier } from "./catches";
import { Garden } from "./garden";
import { Kitchen, type Spot } from "./kitchen";
import { Hud, type Action, type PathView } from "./hud";
import { buzz } from "./haptics";
import type { Layout, Extra, ExtraCtx } from "./layout";
export type { Extra, ExtraCtx };
import { Tour, STEPS, type TourWorld } from "./tutorial";
import { classOf, specOf, CREW_FEE, type BoatClass } from "./fleet";
import { priceAt, crateValue, crateKind, CRATE_FILL, PRESERVED } from "./economy";
import { Property, DEEDS, marketStall, STALL_BOXES, type Deed } from "./property";
import { CHAPTERS, stateOf, costNow, nextStep, chapterOf, doneShare, owns, whereToBuy, type Holdings, type PathStep } from "./progress";
import { Decks } from "./deck";
import { Character, placeAt, type AvatarState as Av } from "../farm/character";
import { Stores, HOLDS, count, carryPose, spotsAround, type Box, type BoxSpot } from "./storage";
import { OliveGrove } from "./olives";
import { BOX_SIZE } from "./props";
import { nearSeat, seatSpot, type SeatSpot } from "./seats";
import type { Talk, TalkCtx, TalkInteraction, Talker } from "./talk";
import { teller } from "./teller";
import { Weather, CLOTHES, NEED_TEXT, NEED_DRAIN, WEATHER, clothesFor, type Need, type WeatherId } from "./weather";
import { sky, clockText, storminess } from "../farm/sky";
import { applySeason, seasonOf, dayOfSeason, dayFor, DAYS, SEASONS, type SeasonId } from "./seasons";

const SAVE = "cozy-island-1";
/** the hunger bar empties in 15 minutes */
const HUNGER_PER_S = 100 / (15 * 60);
/** the ferryman's fare for carrying you to your door on the home island itself */
const HOME_FARE = 5;
/** where hunger is when you come round at home */
const WAKE_HUNGER = 30;
/** the day and the weather go on from island to island (one for the page) */
let weather: Weather | null = null;
/** passed out and carried to another island: what to wake up to there */
let wake: string | null = null;

/** the scene with the cozy loop's places added (garden beds, kitchen) and the game started on it */
export function withGame(scene: Scene, layout: Layout): Scene {
  const garden = new Garden(scene, layout.garden), kitchen = new Kitchen(scene, layout.cook, layout.press);
  const m = layout.market, stall = m ? [{ name: "market-stall", parts: marketStall(), at: [{ x: m.x, y: scene.heightAt(m.x, m.z), z: m.z, yaw: m.yaw ?? 0 }] }] : [];
  return {
    ...scene,
    kinds: () => [...scene.kinds(), ...smoothKinds([...garden.kinds(), ...kitchen.kinds(), ...stall])],
    game: (host) => new CozyGame(host, scene, layout, garden, kitchen),
  };
}

/** the layers the game draws: what changes slowly, and what moves every frame */
const L_GARDEN = 0, L_MOVING = 1, L_DRY = 2, L_MOORED = 3, L_MOORED_DRY = 4, L_LIFE = 5, L_STORES = 6, L_OLIVES = 7, L_HOME = 8, L_CREW = 9, L_EXTRA = 10;

/** the game on the island you are on now (sailing to another island makes a new one) */
let live: CozyGame | null = null;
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
  /** sitting on a bench, a stool, a pew or a table's edge, and where you stood before (to stand up there again) */
  private sitting: { spot: SeatSpot; from: { x: number; y: number; z: number }; armed: boolean } | null = null;
  private landing: number[] | null = null;
  private castTo: [number, number, number] | null = null;
  private scanT = 0; private saveT = 0;
  /** the oars' stroke (cycles) and how hard you pull; the tiller's swing (rad): the player character follows them */
  private rowPh = 0; private rowPull = 0; private tillerA = 0;
  private panel: { kind: "sky" } | { kind: "bag" } | { kind: "cook"; spot: Spot } | { kind: "tour" } | { kind: "box"; box: Box } | { kind: "market"; tab: "sell" | "up" | "crew" } | { kind: "path" } | { kind: "book" } | { kind: "talk"; who: Talker; by: TalkInteraction; talk: Talk; node: string } | null = null;
  /** the purse, and your ship (one at a time, besides the rowboat: a bigger one takes the smaller in part exchange) */
  private coins = 0;
  /** the rod you own (index in catches.ts RODS): bought on the upgrade path */
  private rod = 0;
  private ship: Boat | null = null;
  private property: Property | null = null;
  private decks: Decks;
  /** the hired hands, drawn on your ship's deck */
  private crewMen: Character[] = [];
  /** crates, barrels and oil jars, and the one in your arms */
  private stores: Stores;
  private grove: OliveGrove;
  /** where the character stood and faced last frame (the carried box goes in its arms) */
  private body = { x: 0, y: 0, z: 0, yaw: 0, t: -1 };
  /** the optional tour for new players (asked on the first visit; ❓ brings it back) */
  private tour: Tour;
  private fishWas = "idle";
  private warnedHungry = false;
  /** more going on here (layout.extras): each draws one layer after the game's own */
  private extras: Extra[] = [];
  private ctx: ExtraCtx;
  /** the clock and the weather; the clothes you own; what the weather asks of you that they don't meet */
  private wx: Weather;
  /** the season last told of */
  private seasonSeen: SeasonId | null = null;
  private freshSky: boolean;
  private clothes = new Set<string>();
  private needs: Need[] = [];
  private needT = 0;
  private outfit: { jumper: boolean; oilskin: boolean } = { jumper: false, oilskin: false };
  /** seconds since you passed out (-1: awake), and the trip home, made once the screen is dark */
  private faintT = -1;
  private faintGo: (() => void) | null = null;

  constructor(private h: GameHost, private scene: Scene, private layout: Layout, private garden: Garden, private kitchen: Kitchen) {
    Object.assign(h.icons, ICONS);
    const moorings: BoatSpec[] = layout.moorings ?? [];
    this.boats = [new Boat(scene, { ...layout.beach, paint: hex("#c0452f"), rig: "oars", beached: true, id: "rowboat", seaworthy: 0, owned: true }), ...moorings.map((m) => new Boat(scene, m))];
    this.boat = this.boats[0]!;
    const hb = layout.harbour;
    this.sea = new SeaLife(scene, hb ? [{ x: hb.x + 15, z: hb.z + 3 }, { x: hb.x, z: hb.z + 52 }] : []);
    this.fishing = new Fishing(scene, {
      circle: (o) => this.hud.circle(o), cancelCircle: () => this.hud.cancelCircle(), say: (t, s) => this.hud.say(t, s), tug: (on) => this.hud.tug(on),
      caught: (s, cm, n) => {
        const first = logCatch(s.name, cm);
        this.hud.caught(s.icon, s.name, `${cm} cm · +${n} ${ICONS[s.item] ?? ""} ${s.item}${first ? " · new in your 📖 catch book!" : ""}`);
        this.tour.event("caught"); if (first) this.tour.event("catch-new");
      },
      fishNear: (x, z) => this.sea.fishNear(x, z),
    });
    const empty = (dry = false) => ({ mesh: new Float32Array(0), v: 0, dry });
    this.layers = [empty(), empty(), empty(true), empty(), empty(true), empty(), empty(), empty(), empty(), empty()];
    if (layout.home) this.property = new Property(scene, layout.home, layout.jars ?? { x: (layout.cook.x0 + layout.cook.x1) / 2 + 3.2, z: (layout.cook.z0 + layout.cook.z1) / 2, yaw: 0 });
    this.stores = new Stores(startBoxes(scene, layout), layout.isle ?? "home");
    this.decks = new Decks(() => this.boats, this.property, this.stores);
    this.grove = new OliveGrove(layout.olives ?? []);
    const self = this;
    this.ctx = {
      host: h, get seated() { return self.seated; }, get boat() { return self.boat; },
      specOf: (b) => b.spec, ship: () => self.ship,
      say: (t, secs) => self.hud.say(t, secs), save: () => self.save(),
      recall: (at) => self.recallBoats(at),
      coins: () => self.coins,
      pay: (n) => { if (self.coins < n) return false; self.pay(-n); return true; },
    };
    this.extras = layout.extras?.() ?? [];
    if (layout.market) this.extras.push(teller(layout.market, layout.isle ?? "porto", scene.heightAt)); // (someone behind every market's counter)
    for (const _ of this.extras) this.layers.push(empty());
    this.hud.onBag = () => this.open(this.panel?.kind === "bag" ? null : { kind: "bag" });
    this.freshSky = !weather;
    this.wx = weather ??= new Weather();
    this.load();
    if (this.freshSky) { // (for tests and screenshots: ?hour=19.5 &weather=rain)
      const q = new URLSearchParams(location.search), hr = q.get("hour"), wq = q.get("weather") as WeatherId | null;
      if (hr !== null && isFinite(+hr)) { this.wx.hour = +hr; sky.hour = +hr; }
      else if (q.get("night") === "1") { this.wx.hour = 23; sky.hour = 23; }
      if (wq && WEATHER[wq]) this.wx.set(wq);
      const sq = q.get("season") as SeasonId | null;
      if (sq && SEASONS.some((e) => e.id === sq)) this.wx.day = dayFor(sq, this.wx.day);
    }
    sky.skip = () => { if (live === this) { this.wx.skip(); this.save(); } };
    this.wx.onChange = (w) => { if (live === this) this.hud.say(`${w.icon} ${w.tell}`, 2.6); };
    // (only the island you are on saves: the game left behind on another island keeps its listeners, and its old
    // state written over the new would put your ship and boats back where they were there)
    live = this;
    const keep = () => { if (live === this) this.save(); };
    addEventListener("pagehide", keep);
    addEventListener("beforeunload", keep);
    addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") keep(); });
    // sailed in from another island: in that boat, under way (your ship, with its hold and hands, if it was her)
    const came = layout.arrive?.();
    if (came && !came.ship && came.spec.id === "rowboat") { // rowed in: this island's own rowboat is the one you came in (not a second one beside it)
      const r = this.boats[0]!;
      r.recall({ x: came.spec.x, z: came.spec.z, yaw: came.spec.yaw }); r.speed = came.speed;
      for (const c of came.hold) r.stow(c);
      this.boat = r; this.seated = true; this.moored.clear();
    } else if (came) {
      const b = new Boat(scene, came.spec); b.speed = came.speed;
      for (const c of came.hold) b.stow(c);
      b.crew = came.crew;
      if (came.ship) { if (this.ship) this.boats = this.boats.filter((o) => o !== this.ship); this.ship = b; }
      this.boats.push(b); this.boat = b; this.seated = true; this.moored.clear();
    }
    this.tour = new Tour(this.tourWorld(scene, layout));
    if (came) this.tour.event("landfall");
    if (wake) { // carried here by the ferryman: come round at your door
      const text = wake; wake = null;
      this.hud.faint(text); this.faintT = 1.5; this.faintGo = null;
      this.toDoor();
    }
    this.tour.onSay = (t, s) => this.hud.say(t, s);
    this.tour.onMenu = () => this.open(this.panel?.kind === "tour" ? null : { kind: "tour" });
    this.hud.onClose = () => { this.letGo(); this.panel = null; };
    this.hud.onCoins = () => this.open(this.panel?.kind === "path" ? null : { kind: "path" });
    this.hud.onSky = () => this.open(this.panel?.kind === "sky" ? null : { kind: "sky" });
    this.hud.menu([
      { label: "🏝 Island upgrades", go: () => this.open({ kind: "path" }) },
      { label: "📖 Catch book", go: () => this.open({ kind: "book" }) },
      "night", "cam", "view", "g-tour", null,
      { label: "🛠 Builder tools", go: () => document.body.classList.toggle("g-dev"), on: () => document.body.classList.contains("g-dev") },
      { label: "🧭 Unstuck me", go: () => this.unstick() },
      { label: "🔄 Start a new game", go: () => this.startOver(), warn: true },
    ]);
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
      sailboat: () => nearest(this.boats.filter((b) => b.sails && b.afloat && b.spec.owned)),
      market: () => (layout.market ? { x: layout.market.x, z: layout.market.z } : null),
      olive: () => nearest(this.grove.trees.filter((t) => this.grove.ripe(t, this.time) >= 1)),
      box: (kind) => nearest(this.stores.boxes.filter((b) => !kind || b.kind === kind)),
      carrying: () => !!this.stores.carried,
      seat: () => nearest(this.seats().map((st) => ({ x: st.p[0]!, z: st.p[2]! }))),
    };
  }

  // ── saving ──
  private load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null");
      if (s) {
        Object.assign(this.h.inventory, s.bag ?? {}); this.hunger = s.hunger ?? 80; this.h.showInventory();
        this.coins = s.coins ?? 0;
        this.rod = rodTier(s.rod);
        for (const d of s.deeds ?? []) this.property?.owned.add(d);
        for (const c of s.clothes ?? []) this.clothes.add(c);
        if (this.freshSky) this.wx.load(s.weather);
        const c = classOf(s.ship?.id);
        if (c && c.id !== "rowboat" && (!s.ship.isle || !this.layout.isle || s.ship.isle === this.layout.isle)) { // (moored at another island of a chain: not here)
          const at = this.layout.berth && typeof s.ship.x !== "number" ? this.layout.berth : { x: s.ship.x, z: s.ship.z, yaw: s.ship.yaw };
          this.newShip(c, at);
          for (const h of s.ship.hold ?? []) this.ship!.stow(h);
          this.ship!.crew = s.ship.crew ?? 0;
        }
        for (const saved of s.ownedBoats ?? []) {
          if (saved.isle && this.layout.isle && saved.isle !== this.layout.isle) continue;
          if (saved.id === "rowboat") {
            const r = this.boats[0], edge = this.scene.half - 8;
            // (left out at the edge of these waters, where you rowed away to another island: back up its beach)
            if (r && (Math.abs(saved.x) > edge || Math.abs(saved.z) > edge)) r.home();
            else if (r) r.recall({ x: saved.x, z: saved.z, yaw: saved.yaw });
          } else {
            const ownedClass = classOf(saved.id);
            // (only the ship you own now, where she was saved: never an old one traded in, or a copy left behind)
            if (ownedClass && ownedClass.id !== "rowboat" && s.ship?.id === saved.id && (s.ship.isle ?? saved.isle) === saved.isle) {
              const at = { x: saved.x, z: saved.z, yaw: saved.yaw };
              if (!this.ship || this.ship.spec.id !== ownedClass.id) this.newShip(ownedClass, at);
              else this.ship.recall(at);
              this.ship!.speed = saved.speed ?? 0;
              this.ship!.hold = saved.hold ?? [];
              this.ship!.crew = saved.crew ?? 0;
            }
          }
        }
        const active = s.active;
        if (active && (!this.layout.isle || active.isle === this.layout.isle)) {
          if (active.ship && this.ship) {
            this.ship.recall({ x: active.x, z: active.z, yaw: active.yaw });
            this.ship.speed = active.speed ?? 0;
            this.ship.hold = active.hold ?? [];
            this.ship.crew = active.crew ?? 0;
            this.boat = this.ship; this.seated = true;
          } else {
            const r = this.boats.find((o) => o.spec.id === active.id && o.spec.owned) ?? this.boats[0]!;
            r.recall({ x: active.x, z: active.z, yaw: active.yaw });
            r.speed = active.speed ?? 0;
            this.boat = r; this.seated = true;
          }
        }
      }
    } catch { /* a fresh start */ }
    this.fishing.rod = RODS[this.rod]!;
    this.refreshGoal(true); this.hud.coins(this.coins);
    if (this.property) { if (this.property.owned.has("beds") && this.layout.plot2) this.garden.addPlot(this.layout.plot2); this.addJars(); this.property.build(); }
  }
  private save() {
    if (this.wiped) return;
    const sh = this.ship;
    const currentIsle = this.layout.isle ?? "home";
    const currentOwnedBoats = this.boats
      .filter((b) => b.spec.owned)
      .map((b) => ({
        id: b.spec.id,
        x: b.x, z: b.z, yaw: b.yaw, speed: b.speed,
        hold: b.hold, crew: b.crew, isle: currentIsle,
      }));
    const activeBoat = this.seated || this.decks.under(this.h.player)
      ? {
          isle: this.layout.isle ?? "home",
          ship: this.boat === sh,
          id: this.boat.spec.id,
          x: this.boat.x, z: this.boat.z, yaw: this.boat.yaw,
          speed: this.boat.speed, hold: this.boat.hold, crew: this.boat.crew,
        }
      : null;
    // (a ship moored at another island of a chain is kept as it was saved there)
    let s0: { deeds?: string[]; ship?: { isle?: string }; ownedBoats?: { id?: string; x: number; z: number; yaw: number; speed?: number; hold?: Cargo[]; crew?: number; isle?: string }[] } | null = null;
    try { s0 = JSON.parse(localStorage.getItem(SAVE) ?? "null"); } catch { /* a fresh start */ }
    const ownedBoats = [
      // (your ship lives in `ship`, wherever she is: an old copy of her left at another island would come back as a second ship)
      ...(s0?.ownedBoats ?? []).filter((b) => b.isle !== currentIsle && b.id === "rowboat"),
      ...currentOwnedBoats,
    ];
    try {
      localStorage.setItem(SAVE, JSON.stringify({
        bag: this.h.inventory, hunger: this.hunger, coins: this.coins, rod: RODS[this.rod]!.id,
        clothes: [...this.clothes], weather: this.wx.save(),
        // (the deeds are kept as they were on islands where your home isn't)
        deeds: this.property ? [...this.property.owned] : (s0?.deeds ?? []),
        ship: sh ? { id: sh.spec.id, x: sh.x, z: sh.z, yaw: sh.yaw, hold: sh.hold, crew: sh.crew, isle: this.layout.isle } : (s0?.ship?.isle && s0.ship.isle !== this.layout.isle ? s0.ship : null),
        active: activeBoat, ownedBoats,
      }));
    } catch { /* private mode */ }
    this.stores.save();
  }
  /** your new ship, moored at the berth */
  private newShip(c: BoatClass, at: { x: number; z: number; yaw: number }) {
    if (this.ship) { this.boats = this.boats.filter((b) => b !== this.ship); this.moored.delete(this.ship); }
    this.ship = new Boat(this.scene, specOf(c, at));
    this.boats.push(this.ship); this.moored.clear(); // (the moored boats' mesh is made again)
  }
  /** Recall station: return owned boats to this island's berth. */
  private recallBoats(at: { x: number; z: number; yaw: number }) {
    if (this.ship) this.ship.recall(at);
    this.boats[0]!.home(); // (the rowboat goes back up its beach, out of the ship's way)
    this.moored.clear();
    this.boat = this.ship ?? this.boats[0]!;
    this.seated = false;
    this.save();
  }
  /** the preserving bench, once bought, is a kitchen station */
  private addJars() {
    const j = this.property?.jarsAt;
    if (j && this.property!.owned.has("jars") && !this.kitchen.spots.some((s) => s.at === "jars")) this.kitchen.spots.push({ at: "jars", x: j.x, y: this.scene.heightAt(j.x, j.z), z: j.z, yaw: j.yaw });
  }

  // ── frame ──
  update(dt: number, inp: Input): boolean {
    this.time += dt;
    const t = this.time, p = this.h.player, bag = this.h.inventory;
    // the clock and the weather; what the weather asks of you (checked twice a second)
    this.wx.update(dt, this.tour.on);
    // the year turns with the days; the sea is choppier in a storm (out at sea, island/chain/seas.ts says how big the swell is there)
    const se = seasonOf(applySeason(this.wx.day, this.wx.hour));
    if (se.id !== this.seasonSeen) { if (this.seasonSeen) this.hud.say(`${se.icon} ${se.tell}`, 3); this.seasonSeen = se.id; }
    sky.chop = storminess() * 0.55; sky.swell = 0.07 * (1 + storminess());
    if ((this.needT -= dt) <= 0) { this.needT = 0.5; this.weatherCheck(); }
    // hunger: it drains faster for each need your clothes don't meet; empty, you pass out
    this.hunger = Math.max(0, this.hunger - HUNGER_PER_S * (1 + NEED_DRAIN * this.needs.length) * dt);
    this.hud.hunger(this.hunger);
    if (this.faintT >= 0) {
      this.faintT += dt; inp.fwd = 0; inp.right = 0; inp.run = false; inp.jump = false;
      if (this.faintGo && this.faintT > 1.4) { const go = this.faintGo; this.faintGo = null; go(); }
      if (this.faintT > 5) { this.faintT = -1; this.hud.faint(null); }
    } else if (this.hunger <= 0) this.passOut();
    this.hud.bagCount(Object.values(bag).reduce((a, n) => a + (n >= 1 ? Math.floor(n) : 0), 0));
    if (this.hunger < 20 && !this.warnedHungry) { this.warnedHungry = true; this.hud.say("Hungry! Open 🎒 and eat, or cook something", 3); }
    else if (this.hunger > 30) this.warnedHungry = false;
    if (this.hunger <= 0) { inp.run = false; inp.fwd *= 0.65; inp.right *= 0.65; }
    if ((this.stores.carried || this.carryingAnimal()) && !this.seated) { inp.run = false; inp.fwd *= 0.8; inp.right *= 0.8; } // a load in your arms: no running
    this.grove.update(dt, t, p.x, p.z);
    if (this.grove.v !== this.layers[L_OLIVES]!.v) this.layers[L_OLIVES] = { mesh: this.grove.mesh, v: this.grove.v };
    this.stores.update();
    if (this.stores.v !== this.layers[L_STORES]!.v) this.layers[L_STORES] = { mesh: this.stores.mesh, v: this.stores.v };
    // cooking
    for (const r of this.kitchen.update(dt)) { give(bag, r.out, r.n); this.h.showInventory(); this.hud.say(`${ICONS[r.out] ?? ""} ${r.out} is ready!`, 2); buzz([20, 40, 20]); this.refreshPanel(); }
    this.hud.jobs(this.kitchen.jobs.map((j) => ({ icon: ICONS[j.r.out] ?? "", name: j.r.out, left: j.r.secs - j.t })));
    this.garden.update(t);
    if (this.garden.v !== this.layers[L_GARDEN]!.v) this.layers[L_GARDEN] = { mesh: this.garden.mesh, v: this.garden.v };
    this.fishing.update(dt, t, (k, n) => { give(bag, k, n); this.h.showInventory(); });
    const fs = this.fishing.state;
    if (fs !== this.fishWas) { if (fs === "wait") this.tour.event("cast"); if (fs === "reel") this.tour.event("hooked"); this.fishWas = fs; }
    this.tour.update(dt);

    // the wind turns slowly round the east and gusts
    // (stronger in a gale or a storm, softer in fog: farm/sky.ts wind)
    const wa = Math.PI + 0.45 * Math.sin(t / 95) + 0.15 * Math.sin(t / 23);
    this.wind = { x: Math.cos(wa), z: Math.sin(wa), k: (0.7 + 0.3 * Math.sin(t / 41)) * Math.min(1.5, 0.6 + 0.4 * sky.wind) };
    // the boats: the one you sit in is steered with the move stick; the rest drift to a stop and rest
    let moved = false;
    const b = this.boat;
    // standing on a deck: the boat carries you (and the walls of your house stand in the way)
    p.extra = this.decks;
    if (!this.seated) this.decks.hold(p);
    for (const o of this.boats) {
      if (o === b && this.seated) continue;
      if (o.crew > 0 && o === this.ship && Math.abs(o.speed) > 0.05) o.drive(dt, 0, 0, this.h.world, t, this.wind, this.boats); // the hands hold her course
      else o.drift(dt, this.h.world, t, this.wind, this.boats);
    }
    if (!this.seated) { const turn = this.decks.carry(p); p.yaw += turn; }
    if (this.sitting) { // the move stick or jump gets you up; till then you stay put on the seat
      // (still holding the stick from walking up to it doesn't count: it must be let go first)
      const push = Math.hypot(inp.fwd, inp.right) > 0.5 || inp.jump;
      if (!push && Math.hypot(inp.fwd, inp.right) < 0.2) this.sitting.armed = true;
      if (this.seated || (push && this.sitting.armed)) this.getUp();
      else { const sp = this.sitting.spot; p.x = sp.x; p.z = sp.z; p.y = sp.y + 0.82 - 1.6; p.vy = 0; moved = true; }
    }
    const short = this.seated && b === this.ship && b.crew < (classOf(b.spec.id)?.crew ?? 0);
    if (this.seated) {
      if (short && (inp.fwd > 0.2) && this.ironsT <= 0) { this.ironsT = 4; this.hud.say(`She needs ${classOf(b.spec.id)!.crew} hands to sail: hire them at the market`, 2.4); }
      const turn = this.fishing.busy || short ? b.drive(dt, short ? -1 : 0, short ? inp.right : 0, this.h.world, t, this.wind, this.boats) : b.drive(dt, inp.fwd, inp.right, this.h.world, t, this.wind, this.boats);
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
    const mk = this.layout.market;
    if (this.panel?.kind === "market" && mk && Math.hypot(mk.x - p.x, mk.z - p.z) > 5) this.open(null);
    // the upgrade path's Buy buttons work where you stand: redraw it when you come to (or leave) your house or a market
    if (this.panel?.kind === "path" || (this.panel?.kind === "market" && this.panel.tab === "up")) {
      const w = this.where(), k = `${w.home}${w.market}`;
      if (k !== this.whereWas) { this.whereWas = k; this.refreshPanel(); }
    }
    if (this.panel?.kind === "talk" && Math.hypot(this.panel.who.x - p.x, this.panel.who.z - p.z) > 4.5) this.open(null); // walked off mid-chat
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
    if (this.property && this.property.v !== this.layers[L_HOME]!.v) this.layers[L_HOME] = { mesh: this.property.mesh, v: this.property.v };
    this.crewMesh(dt);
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

  /** the hired hands on your ship's deck: one at the helm when you are not, the other by the mast */
  private crewMesh(dt: number) {
    const sh = this.ship, p = this.h.player, L = this.layers[L_CREW]!;
    const show = !!sh && sh.crew > 0 && Math.hypot(sh.x - p.x, sh.z - p.z) < 90;
    if (!show) { if (L.mesh.length) this.layers[L_CREW] = { mesh: new Float32Array(0), v: L.v + 1 }; return; }
    while (this.crewMen.length < sh.crew) this.crewMen.push(new Character());
    const parts: Float32Array[] = [];
    for (let i = 0; i < sh.crew; i++) {
      const c = this.crewMen[i]!, atHelm = i === 0 && !(this.seated && this.boat === sh);
      let st: Av;
      if (atHelm) { const s2 = sh.sitter(0); st = { act: "helm", x: 0, y: 0, z: 0, yaw: 0, frame: s2.frame, seatY: s2.seatY, tiller: s2.tiller }; }
      else {
        const lx = 0.9 - i * 1.4, lz = i % 2 ? 0.55 : -0.55, [x, y, z] = sh.world(lx, sh.deckY, lz);
        st = { act: "stand", x: x!, y: y!, z: z!, yaw: sh.faceBow + (i % 2 ? 0.9 : -0.9), speed: 0 };
      }
      c.update(st, dt); parts.push(c.mesh);
    }
    const n = parts.reduce((a, m) => a + m.length, 0), mesh = new Float32Array(n);
    let o = 0; for (const m of parts) { mesh.set(m, o); o += m.length; }
    this.layers[L_CREW] = { mesh, v: L.v + 1 };
  }

  /** the player character: rowing, at the helm or fishing in a boat; pushing the boat out; fishing; cooking */
  avatar(base: AvatarState): AvatarState {
    const o = this.outfit, st = this.pose(base);
    return o.jumper || o.oilskin ? { ...st, outfit: o } : st;
  }
  private pose(base: AvatarState): AvatarState {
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
    if (this.sitting) {
      const sp = this.sitting.spot, fx = -Math.sin(sp.yaw), fz = -Math.cos(sp.yaw); // (the hips sit 6 cm behind the frame)
      return { ...base, act: "sit", frame: placeAt(sp.x + fx * 0.06, sp.y - sp.h, sp.z + fz * 0.06, sp.yaw), seatY: sp.h, speed: 0, tool: undefined };
    }
    if (this.hud.holding === "push") return { ...base, act: "push", yaw: this.boats[0]!.faceBow, speed: 1.1, tool: undefined };
    const c = this.stores.carried;
    if (c) {
      this.body = { x: base.x, y: base.y, z: base.z, yaw: base.yaw, t: this.time };
      if (base.act === "stand" || base.act === "walk") return { ...base, carry: carryPose(c.kind).hands, tool: undefined };
      return { ...base, tool: undefined };
    }
    if (this.carryingAnimal()) {
      this.body = { x: base.x, y: base.y, z: base.z, yaw: base.yaw, t: this.time };
      if (base.act === "stand" || base.act === "walk") return { ...base, carry: { x: 0, y: 0.38, z: -0.3 }, tool: undefined };
      return { ...base, tool: undefined };
    }
    if (f.busy && base.act !== "swim") return { ...base, act: "fish", yaw: p.yaw, fish, tool: undefined };
    const s = this.panel?.kind === "cook" ? this.panel.spot : this.kitchen.jobs.map((j) => j.spot).find((sp) => Math.hypot(sp.x - p.x, sp.z - p.z) < 2.2);
    if (s && still && (base.act === "stand" || base.act === "walk")) {
      const dx = s.x - p.x, dz = s.z - p.z;
      return { ...base, act: "cook", yaw: Math.atan2(-dx, -dz), cook: { at: s.at === "jars" ? "pot" : s.at, d: Math.hypot(dx, dz) }, tool: undefined };
    }
    return base;
  }

  /** the camera stops short of your house's walls (drawn by the game, so not in the world it looks through) */
  rayHit(o: readonly number[], d: readonly number[], len: number) { return this.property?.rayHit(o, d, len) ?? null; }

  /** the actions for where you are, best first */
  private scan() {
    const p = this.h.player, list: Action[] = [], b = this.boat, f = this.fishing, r = this.boats[0]!;
    if (this.h.mode() !== "walk") { this.hud.actions([]); return; }
    if (this.seated) {
      this.landing = b.landing(this.h.world);
      if (f.state === "idle") { this.castTo = f.aim(p.eye, p.dir, 0.4); if (this.castTo) list.push({ id: "cast", icon: "🎣", label: "Cast" }); }
      else if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
      if (this.landing && f.state === "idle") list.push({ id: "get-out", icon: "🪜", label: "Get out" });
      else if (f.state === "idle" && list.length < 2) list.push({ id: "stand", icon: "🧍", label: "Stand up" });
      this.hud.actions(list); return;
    }
    if (this.sitting) { this.hud.actions([{ id: "get-up", icon: "🧍", label: "Stand up" }]); return; }
    const deck = this.decks.under(p);
    if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
    if (f.busy) { this.hud.actions(list); return; }
    const c = this.stores.carried;
    if (c) { // both arms full: set it down (aboard a boat alongside, if one will take it)
      const H = HOLDS[c.kind], b = this.nearBoat() as (Boat & { stow?: (x: Box) => boolean }) | null;
      list.push(b?.stow ? { id: "stow", icon: "⚓", label: "Load aboard" } : { id: "drop", icon: H.icon, label: "Put down" });
      if (b?.stow) list.push({ id: "drop", icon: H.icon, label: "Put down" });
      this.hud.actions(list); return;
    }
    if (this.carryingAnimal()) {
      list.push({ id: "put-animal-down", icon: "🐾", label: "Put animal down" });
      this.hud.actions(list); return;
    }
    const [sx, sz] = r.stern;
    if (!r.afloat && Math.hypot(sx - p.x, sz - p.z) < 2.6) list.push({ id: "push", icon: "💪", label: "Hold to push", hold: true });
    if (deck && !f.busy && (this.landing = deck.landing(this.h.world))) list.push({ id: "get-out", icon: "🪜", label: "Step ashore" });
    if (deck && deck.spec.owned && !f.busy) list.push({ id: "helm", icon: deck.sails ? "⛵" : "🚣", label: deck.sails ? "Take the helm" : "Sit down" });
    const m = this.layout.market;
    const atStall = !!m && Math.hypot(m.x - p.x, m.z - p.z) < 3.6;
    const who = deck ? null : this.talkerNear(atStall ? 3.4 : 2.2); // (the teller is across the counter)
    if (atStall) {
      if (who) list.push({ id: "talk", icon: "💬", label: `Talk to ${who.t.name}` });
      list.push({ id: "market", icon: "🏪", label: "Market" });
    }
    const hm = this.layout.home;
    if (this.property && hm && !deck && Math.hypot(hm.x - p.x, hm.z - p.z) < 4.5 && list.length < 2) list.push({ id: "home", icon: "🏡", label: "Improve home" });
    const near = deck ? null : this.nearBoat();
    if (near) list.push({ id: "get-in", icon: near.sails ? "⛵" : "🚣", label: near.sails ? "Sail" : "Get in" });
    const s = this.kitchen.near(p.x, p.z);
    if (s) list.push({ id: "cook", icon: STATION_ICON[s.at], label: STATION_VERB[s.at] });
    const pl = this.garden.ripeNear(p.x, p.z, this.time);
    if (pl) list.push({ id: "pick", icon: ICONS[pl.crop]!, label: `Pick ${pl.crop.toLowerCase()}` });
    if (!pl && this.grove.ripeNear(p.x, p.z, this.time)) list.unshift({ id: "olives", icon: "🫒", label: "Pick olives" });
    const box = this.stores.near(p.x, p.y, p.z), animal = this.animalExtra()?.animalNear?.(p.x, p.z);
    const pickups: Action[] = [];
    if (animal) {
      const name = animal.kind === "hen" ? "hen" : animal.kind === "goat" ? "goat" : "sheep";
      const icon = animal.kind === "hen" ? "🐔" : animal.kind === "goat" ? "🐐" : "🐑";
      pickups.push({ id: "lift-animal", icon, label: `Pick up ${name}` });
    }
    if (box) pickups.push({ id: "open-box", icon: HOLDS[box.kind].icon, label: `Open ${HOLDS[box.kind].name.toLowerCase()}` }, { id: "lift", icon: "🙌", label: `Pick up ${HOLDS[box.kind].name.toLowerCase()}` });
    // the place's own job (cook, press, market, pick...) keeps the big button; a box or an animal beside it gets the
    // other one (a box can also be opened with a tap on it), and casting and diving only when nothing else is here
    const out = list.length ? [list[0]!, ...pickups.filter((x) => x.id !== "open-box"), ...list.slice(1)] : pickups;
    if (who && out.length < 2 && !out.some((a) => a.id === "talk")) out.push({ id: "talk", icon: "💬", label: `Talk to ${who.t.name}` });
    const seat = !deck && out.length < 2 && p.grounded && !p.swimming ? nearSeat(this.seats(), p.x, p.footY, p.z) : null;
    if (seat) out.push({ id: "sit", icon: "🪑", label: seat.kind === "table" ? "Sit on the table" : "Sit down" });
    if (out.length < 2) { this.castTo = f.aim(p.eye, p.dir, 0.35); if (this.castTo) out.push({ id: "cast", icon: "🎣", label: "Cast" }); }
    if (deck && out.length < 2 && deck.depth() > 1.2) out.push({ id: "dive", icon: "🏊", label: "Dive in" });
    this.hud.actions(out.slice(0, 2));
  }

  private animalExtra() {
    return this.extras.find((x) => x.animalNear && x.pickAnimal && x.dropAnimal && x.carryingAnimal);
  }
  private carryingAnimal() { return this.extras.some((x) => x.carryingAnimal?.()); }

  /** the afloat boat within reach to climb into (from a quay, the shallows or swimming), nearest first */
  private nearBoat() {
    const p = this.h.player; let best: Boat | null = null, d = Infinity;
    for (const o of this.boats) { const e = Math.hypot(o.x - p.x, o.z - p.z) - o.LH * 0.6; if (o.afloat && o.spec.owned && e < 2.4 && e < d) { d = e; best = o; } }
    return best;
  }
  private press(id: string) {
    const p = this.h.player;
    if (id === "cast" && this.castTo) {
      const from = this.seated ? this.boat : this.decks.under(p);
      this.fishing.quick = (from && classOf(from.spec.id)?.bites) ?? 1;
      this.fishing.cast(this.castTo, p.eye); this.open(null);
    }
    else if (id === "reel-in") this.fishing.stop();
    else if (id === "sit") this.sitDown();
    else if (id === "get-up") this.getUp();
    else if (id === "get-in") {
      const b = this.nearBoat(); if (!b || this.stores.carried) return;
      this.boat = b; this.seated = true; this.tour.event("get-in"); p.yaw = b.faceBow; p.pitch = -0.05; this.open(null);
      this.hud.say(b.sails ? "Stick up: haul in the sail · left/right: steer" : "Row with the move stick · cast from the boat", 2.6); buzz(15);
    } else if (id === "swim" || id === "dive") {
      const b = id === "dive" ? this.decks.under(p) ?? this.boat : this.boat;
      this.seated = false; this.fishing.stop();
      const [x, y, z] = b.overSide();
      p.x = x!; p.z = z!; p.y = y! - 1.32; p.vy = -1; buzz(20); this.tour.event("swim");
      this.hud.say("Splash! Swim with the move stick", 1.8);
    } else if (id === "stand") { // out of the seat onto the floorboards (or the deck), still afloat
      const b = this.boat; this.seated = false; this.fishing.stop();
      const [sx, , sz] = b.seat as number[], [x, y, z] = b.fromLocal(sx! + (b.decked ? 0.9 : 0.5), b.deckY + 0.02, sz!);
      p.x = x; p.y = y; p.z = z; p.vy = 0;
      for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05;
      buzz(12); this.hud.say(b.crew > 0 ? "The hands hold her course · walk the deck" : "Walk about the boat · jump over the side to swim", 2.2);
    } else if (id === "helm") {
      const b = this.decks.under(p); if (!b) return;
      this.boat = b; this.seated = true; p.yaw = b.faceBow; p.pitch = -0.05; this.open(null); buzz(12);
    } else if (id === "market") {
      this.open({ kind: "market", tab: "sell" });
    } else if (id === "talk") {
      const m = this.layout.market, w = this.talkerNear(m && Math.hypot(m.x - p.x, m.z - p.z) < 3.6 ? 3.4 : 2.2); if (w) this.talkTo(w.t, w.by);
    } else if (id === "home") {
      this.open({ kind: "path" });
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
    } else if (id === "lift-animal") {
      const animals = this.animalExtra();
      const animal = animals?.animalNear?.(p.x, p.z);
      if (animal && animals?.pickAnimal?.(p.x, p.z)) {
        this.open(null); buzz(15);
        const name = animal.kind === "hen" ? "hen" : animal.kind === "goat" ? "goat" : "sheep";
        this.hud.say(`Picked up the ${name}`, 1.4);
      }
    } else if (id === "drop") this.putDown();
    else if (id === "put-animal-down") this.putAnimalDown();
    else if (id === "stow") {
      const c = this.stores.carried, b = this.nearBoat() as (Boat & { stow?: (x: Box) => boolean }) | null;
      if (c && b?.stow?.(c)) { this.stores.remove(c); buzz([15, 30, 15]); this.tour.event("drop"); this.hud.say(`${HOLDS[c.kind].icon} Loaded aboard`, 1.4); }
      else if (c) this.hud.say("The hold is full", 1.4);
    }
    this.scanT = 0;
  }
  /** every seat on this island: the world's benches, pews, stools and tables, and those in your house */
  private seats() { return this.property ? [...this.h.world.seats, ...this.property.seats] : this.h.world.seats; }
  /** sit on the seat within reach, facing the way it is sat on (or from where you stand) */
  private sitDown() {
    const p = this.h.player, s = nearSeat(this.seats(), p.x, p.footY, p.z);
    if (!s || this.seated || this.stores.carried || this.carryingAnimal()) return;
    const spot = seatSpot(s, p.x, p.z);
    this.sitting = { spot, from: { x: p.x, y: p.y, z: p.z }, armed: false };
    this.fishing.stop(); this.open(null);
    p.yaw = spot.yaw; p.pitch = -0.05; buzz(12); this.tour.event("sit");
    this.hud.say(this.h.touchy ? "Take a rest · move the stick to stand up" : "Take a rest · move to stand up", 1.8);
  }
  /** up off the seat, back where you stood to sit down */
  private getUp() {
    const s = this.sitting; if (!s) return;
    this.sitting = null;
    if (this.seated) return;
    const p = this.h.player;
    p.x = s.from.x; p.y = s.from.y; p.z = s.from.z; p.vy = 0;
    for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05;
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
  private putAnimalDown() {
    const p = this.h.player, animals = this.animalExtra();
    if (!animals?.carryingAnimal?.()) return;
    const x = p.x - Math.sin(p.yaw) * 0.75, z = p.z - Math.cos(p.yaw) * 0.75;
    if (p.swimming || this.stores.restAt(this.h.world, x, z, p.y, this.scene.waterY ?? 0) === null) {
      this.hud.say("Find solid ground to set the animal down", 1.5); return;
    }
    if (animals.dropAnimal?.(x, z, p.yaw)) { buzz(20); this.hud.say("Animal set down", 1); }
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
  private open(p: CozyGame["panel"]) {
    if (this.panel?.kind === "talk" && (p?.kind !== "talk" || p.who.id !== this.panel.who.id || p.by !== this.panel.by)) this.letGo();
    this.panel = p; this.refreshPanel();
  }

  // ── talking with people (talk.ts): the tellers and every islander ──
  private talkers() { return this.extras.filter((x): x is typeof x & TalkInteraction => typeof (x as Partial<TalkInteraction>).talkerNear === "function"); }
  /** the nearest person to talk to, within reach */
  private talkerNear(reach = 2.2) {
    const p = this.h.player; let best: { t: Talker; by: TalkInteraction } | null = null, bd = Infinity;
    for (const by of this.talkers()) { const t = by.talkerNear(p.x, p.z, reach); if (t) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = { t, by }; } } }
    return best;
  }
  private talkCtx(): TalkCtx {
    const h = this.holdings(), n = nextStep(h);
    return { isle: this.layout.isle ?? "porto", market: this.layout.market ?? null, coins: this.coins, next: n ? { icon: n.icon, name: n.name, cost: costNow(n, h) } : null, bag: this.h.inventory, day: this.wx.hour / 24 };
  }
  private talkTo(who: Talker, by: TalkInteraction) {
    const talk = who.talk(this.talkCtx());
    this.fishing.stop();
    this.open({ kind: "talk", who, by, talk, node: talk.start });
    const p = this.h.player;
    by.listen(who.id, { x: p.x, z: p.z });
    p.yaw = Math.atan2(p.x - who.x, p.z - who.z); p.pitch = -0.12; // (and you turn to them: the camera looks along −z at yaw 0)
    buzz(10); this.tour.event("talk");
  }
  /** they go back to work */
  private letGo() { const t = this.panel?.kind === "talk" ? this.panel : null; if (t) t.by.listen(t.who.id, null); }
  private talkPanel(t: Extract<NonNullable<CozyGame["panel"]>, { kind: "talk" }>) {
    const node = t.talk.nodes[t.node] ?? t.talk.nodes[t.talk.start]!;
    const answers = node.choices.map((c) => ({
      label: c.label,
      go: () => {
        buzz(8);
        if (c.next) { this.open({ ...t, node: c.next }); return; }
        if (c.act === "sell") this.open({ kind: "market", tab: "sell" });
        else if (c.act === "upgrades") this.open({ kind: "market", tab: "up" });
        else if (c.act === "path") this.open({ kind: "path" });
        else this.open(null);
      },
    }));
    this.hud.talk(`💬 ${t.talk.name} · ${t.talk.role}`, { icon: t.talk.icon, name: t.talk.name }, node.text, answers);
  }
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
    if (p.kind === "market") { this.marketPanel(p.tab); return; }
    if (p.kind === "book") { this.bookPanel(); return; }
    if (p.kind === "sky") { this.skyPanel(); return; }
    if (p.kind === "talk") { this.talkPanel(p); return; }
    if (p.kind === "path") { this.hud.path("🏝 Island upgrades", this.pathView()); this.tour.event("path"); return; }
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
  // ── the market: sell, the ship's hold, boats, hands, land ──
  private pay(n: number) { this.coins += n; this.refreshGoal(); this.hud.coins(this.coins); this.save(); }
  /** your ship, if it is moored within reach of the market's quay */
  private shipAtQuay() {
    const sh = this.ship, m = this.layout.market;
    return sh && m && sh.afloat && Math.hypot(sh.x - m.x, sh.z - m.z) < 26 ? sh : null;
  }
  private marketPanel(tab: "sell" | "up" | "crew") {
    const m = this.layout.market ?? null, bag = this.h.inventory, icons = this.h.icons;
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    const rows: Row[] = [], go = (t: typeof tab) => () => this.open({ kind: "market", tab: t });
    const tabs: [typeof tab, string, string][] = [["sell", "🪙", "Sell"], ["up", "🏝", "Upgrades"], ["crew", "🧑‍✈️", "Hands"]];
    const tabBar = tabs.map(([t, i, n]) => ({ label: `${i} ${n}`, on: t === tab, go: go(t) }));
    const refresh = () => this.refreshPanel();
    if (tab === "up") { this.tour.event("path"); this.hud.path(`🏪 ${m?.name ?? "Market"} · upgrades`, this.pathView(), tabBar); return; }
    if (tab === "sell") {
      if (!Object.entries(bag).some(([k, n]) => n >= 1 && priceAt(m, k))) rows.push({ icon: "🧺", name: "Nothing to sell yet", sub: "Fish, pick, harvest and cook, then bring it here", btn: "", ok: false, go: () => {} });
      for (const [k, n] of Object.entries(bag)) {
        const pr = priceAt(m, k), c = Math.floor(n);
        if (!pr || c < 1) continue;
        rows.push({ icon: icons[k] ?? "•", name: `${k} × ${c}`, sub: `${pr} 🪙 each${PRESERVED.has(k) ? " · keeps: travels well" : ""}`, btn: `Sell ${pr * c}`, ok: true, go: () => {
          delete bag[k]; this.h.showInventory(); this.pay(pr * c); buzz([10, 30, 10]); this.tour.event("sell"); this.hud.say(`+${pr * c} 🪙`, 1); refresh();
        } });
      }
      const sh = this.shipAtQuay();
      if (sh && sh.capacity > 0) {
        rows.push({ icon: "⚓", name: `${classOf(sh.spec.id)?.name ?? "Your ship"}'s hold · ${sh.hold.length}/${sh.capacity} crates`, sub: "Crates sell for 30% more than loose goods; far islands pay more for jars", btn: "", ok: false, go: () => {} });
        for (const [k, n] of Object.entries(bag)) {
          const pr = priceAt(m, k);
          if (!pr || n < CRATE_FILL) continue;
          rows.push({ icon: "📦", name: `Pack a ${crateKind(k)} of ${CRATE_FILL} ${k}`, sub: `Worth ${crateValue(m, { kind: crateKind(k), items: { [k]: CRATE_FILL } })} 🪙 here`, btn: "Load", ok: sh.hold.length < sh.capacity, go: () => {
            if (!sh.stow({ kind: crateKind(k), items: { [k]: CRATE_FILL } })) return;
            bag[k]! -= CRATE_FILL; if (bag[k]! < 1) delete bag[k]; this.h.showInventory(); buzz(15); this.tour.event("load"); this.save(); refresh();
          } });
        }
        if (sh.hold.length) {
          const v = sh.hold.reduce((a, c) => a + crateValue(m, c), 0);
          rows.push({ icon: "💰", name: `Sell the hold (${sh.hold.length} crates)`, sub: m?.name ? `At ${m.name}'s prices` : "", btn: `Sell ${v}`, ok: true, go: () => { sh.unload(); this.pay(v); buzz([10, 30, 10, 30]); this.tour.event("sell"); this.hud.say(`+${v} 🪙`, 1.4); refresh(); } });
        }
      } else if (this.ship && this.ship.capacity > 0) rows.push({ icon: "⚓", name: "Bring your ship to this quay to load crates", sub: "Moor within sight of the stall", btn: "", ok: false, go: () => {} });
    } else if (tab === "crew") {
      const sh = this.ship, need = classOf(sh?.spec.id)?.crew ?? 0;
      rows.push({ icon: "🧑‍✈️", name: `Hire a hand · ${CREW_FEE} 🪙`, sub: sh ? `${sh.crew} aboard${need ? `, ${need} needed to sail her` : " · they hold her course while you walk the deck"}` : "You need a ship first",
        btn: "Hire", ok: !!sh && sh.spec.id !== "smack" && sh.crew < Math.max(need, 1) + 1 && this.coins >= CREW_FEE, go: () => this.hire() });
    }
    this.hud.panel(`🏪 ${m?.name ?? "Market"} · 🪙 ${Math.floor(this.coins)}`, rows, tabBar);
  }
  // ── the upgrade path (game/progress.ts): what you own, what's next, and buying it where you stand ──
  private whereWas = "";
  private goalWas: string | null = null;
  /** the deeds you own (your home's, or from the save when your home is on another island) */
  private deeds(): Set<string> {
    if (this.property) return this.property.owned;
    try { return new Set(JSON.parse(localStorage.getItem(SAVE) ?? "null")?.deeds ?? []); } catch { return new Set(); }
  }
  private holdings(): Holdings {
    let ship = this.ship ? this.ship.spec.id ?? null : null, crew = this.ship?.crew ?? 0;
    if (!this.ship) { // (your ship may be moored at another island: the save knows her)
      try { const sv = JSON.parse(localStorage.getItem(SAVE) ?? "null")?.ship; if (sv?.id && sv.id !== "rowboat") { ship = sv.id; crew = sv.crew ?? 0; } } catch { /* a fresh start */ }
    }
    return { deeds: this.deeds(), ship, crew, coins: Math.floor(this.coins), rod: this.rod, clothes: this.clothes };
  }
  /** standing at your house, or at a market */
  private where() {
    const p = this.h.player, hm = this.layout.home, m = this.layout.market;
    return {
      home: !!this.property && !!hm && Math.hypot(hm.x - p.x, hm.z - p.z) < 9,
      market: !!m && Math.hypot(m.x - p.x, m.z - p.z) < 5,
    };
  }
  /** the coins' bar: how far to the next step; and a word when you can first afford it */
  private refreshGoal(quiet = false) {
    const h = this.holdings(), n = nextStep(h), cost = n ? costNow(n, h) : 0;
    this.hud.goal(n ? { icon: n.icon, cost } : null);
    const key = n ? n.id : null, can = !!n && this.coins >= cost;
    if (can && this.goalWas !== key && !quiet) { buzz([15, 30, 15]); this.hud.say(`✨ You can afford the ${n!.name.toLowerCase()}! Tap 🪙 to see`, 3); }
    if (can || quiet) this.goalWas = can ? key : null;
  }
  private pathView(): PathView {
    const h = this.holdings(), w = this.where(), now = chapterOf(h), n = nextStep(h);
    const verdict = (s: PathStep) => {
      const cost = costNow(s, h);
      if (s.kind === "deed") return w.home || w.market ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyDeed(DEEDS.find((d) => d.id === s.id)!) } : { btn: "At home", ok: false, go: () => {} };
      if (s.kind === "rod") return w.market ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyRod(rodTier(s.id)) } : { btn: "At market", ok: false, go: () => {} };
      if (s.kind === "clothes") return w.market ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyClothes(s.id) } : { btn: "At market", ok: false, go: () => {} };
      if (s.kind === "boat") return w.market && this.layout.berth ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyBoat(classOf(s.id)!, cost) } : { btn: "At market", ok: false, go: () => {} };
      const sh = this.ship;
      return w.market && sh?.spec.id === "merchant" ? { btn: `Hire ${CREW_FEE}`, ok: this.coins >= CREW_FEE, go: () => this.hire() } : { btn: "At market", ok: false, go: () => {} };
    };
    return {
      now, coins: Math.floor(this.coins), share: doneShare(h),
      next: n ? { icon: n.icon, name: n.name, cost: costNow(n, h) } : null,
      chapters: CHAPTERS.map((c, i) => ({
        icon: c.icon, title: c.title, blurb: c.blurb,
        state: i < now ? "done" as const : i === now ? "now" as const : "later" as const,
        steps: c.steps.map((s) => {
          const st = stateOf(s, h), cost = costNow(s, h), v = st === "own" || st === "locked" ? { btn: "", ok: false, go: () => {} } : verdict(s);
          const mine = classOf(h.ship ?? undefined);
          const note = st === "locked" ? `First: ${CHAPTERS.flatMap((x) => x.steps).find((o) => o.id === s.needs)!.name}`
            : s.kind === "boat" && mine && cost < s.price ? `${s.price - cost} 🪙 off for your ${mine.name.toLowerCase()}`
            : s.kind === "crew" ? `${CREW_FEE} 🪙 a hand` : "";
          return { icon: s.icon, name: s.name, cost, state: st, note, unlocks: s.unlocks, where: whereToBuy(s), ...v };
        }),
      })),
    };
  }
  /** buy land or a building: built at once if your home is on this island, else kept in the save for when you're back */
  private buyDeed(d: Deed) {
    const pr = this.property, owned = this.deeds();
    if (this.coins < d.price || owned.has(d.id) || (d.needs && !owned.has(d.needs))) return;
    owned.add(d.id); this.coins -= d.price; this.hud.coins(this.coins);
    if (pr) {
      if (d.id === "beds" && this.layout.plot2) this.garden.addPlot(this.layout.plot2);
      if (d.id === "jars") this.addJars();
      pr.build();
    }
    this.save();
    if (!pr) this.saveDeeds(owned);
    this.refreshGoal(); this.hud.coins(this.coins);
    buzz([20, 40, 20]); this.tour.event("buy-land"); this.hud.say(`${d.icon} ${d.name} is yours!${pr ? "" : " It's built at home"}`, 2); this.refreshPanel();
  }
  /** a better rod: in hand at once (the one before it goes back to the teller) */
  private buyRod(tier: number) {
    const r = RODS[tier]!;
    if (tier <= this.rod || this.coins < r.price || tier > this.rod + 1) return;
    this.rod = tier; this.fishing.rod = r;
    this.pay(-r.price); buzz([20, 40, 20]); this.tour.event("buy-rod");
    this.hud.say(`${r.icon} The ${r.name.toLowerCase()} is yours! ${r.blurb}`, 3);
    this.refreshPanel();
  }
  /** every creature in these waters: the ones you've caught with your biggest, the rest still to find (and the rod they want) */
  private bookPanel() {
    const book = readBook(), got = SPECIES.filter((s) => book[s.name]).length;
    const rows = SPECIES.map((s) => {
      const e = book[s.name], need = RODS[s.rod]!;
      if (e) return { icon: s.icon, name: s.name, sub: `${s.note} · best ${e.best} cm · caught ${e.n}`, btn: "", ok: false, go: () => {} };
      const where = s.shallow !== undefined ? "the shallows" : s.deep >= 6 ? `water over ${Math.round(s.deep)} m deep, out past the shelf` : `water over ${s.deep} m deep`;
      return { icon: "❔", name: "Not caught yet", sub: `${s.rod > this.rod ? `Needs the ${need.name.toLowerCase()} · ` : ""}lives in ${where}`, btn: "", ok: false, go: () => {} };
    });
    rows.unshift({ icon: RODS[this.rod]!.icon, name: `Your rod: ${RODS[this.rod]!.name}`, sub: `${RODS[this.rod]!.blurb} · casts ${RODS[this.rod]!.reach} m`, btn: "", ok: false, go: () => {} });
    this.hud.panel(`📖 Catch book · ${got}/${SPECIES.length}`, rows);
  }
  /** a hand signs on (your ship, here) */
  private hire() {
    const sh = this.ship, need = classOf(sh?.spec.id)?.crew ?? 0;
    if (!sh || sh.spec.id === "smack" || sh.crew >= Math.max(need, 1) + 1 || this.coins < CREW_FEE) return;
    sh.crew++; this.pay(-CREW_FEE); buzz(15); this.tour.event("hire"); this.hud.say("A hand signs on 🤝", 1.4); this.refreshPanel();
  }
  /** (bought away from home: written straight into the save, which `save` then keeps) */
  private saveDeeds(owned: Set<string>) {
    try { const s = JSON.parse(localStorage.getItem(SAVE) ?? "{}") ?? {}; s.deeds = [...owned]; localStorage.setItem(SAVE, JSON.stringify(s)); } catch { /* private mode */ }
  }
  /** stuck in a wall, lost at sea, fallen through the ground: out of any boat, back where this island's visit starts */
  private unstick() {
    const p = this.h.player, sp = this.scene.spawn;
    this.seated = false; this.fishing.stop(); this.open(null);
    if (this.stores.carried) this.putDown();
    p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw ?? p.yaw; p.vy = 0;
    for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
    this.hud.say("Back at the landing", 1.6);
  }
  /** wipe the save (bag, coins, boats, home, boxes, the tour, which island) and load the page afresh */
  private startOver() {
    if (!confirm("Start a new game? Your bag, coins, boats and home will be lost.")) return;
    this.wiped = true;
    try { for (const k of Object.keys(localStorage)) if (k.startsWith("cozy-")) localStorage.removeItem(k); } catch { /* private mode */ }
    location.reload();
  }
  private wiped = false;
  private buyBoat(c: BoatClass, cost: number) {
    if (this.coins < cost || !this.layout.berth) return;
    const keep = this.ship?.hold ?? [], crew = this.ship?.crew ?? 0;
    if (this.seated && this.boat === this.ship) { this.seated = false; this.boat = this.boats[0]!; }
    this.newShip(c, this.layout.berth);
    for (const h of keep) this.ship!.stow(h);
    this.ship!.crew = c.id === "smack" ? 0 : crew;
    this.pay(-cost); buzz([20, 40, 20, 40]); this.tour.event("buy-boat");
    this.hud.say(`${c.icon} The ${c.name.toLowerCase()} is yours! She's moored at the quay`, 2.6);
    this.refreshPanel();
  }

  // ── the weather, the clothes, and passing out ──
  /** what the weather asks of you now, what you wear for it, and the clock chip */
  private weatherCheck() {
    const p = this.h.player, deck = this.decks.under(p), e = p.eye;
    const sheltered = !this.seated && !deck && (!!this.property?.inside(p.x, p.z) || !!this.h.world.raycast([e[0]!, e[1]! + 0.3, e[2]!], [0, 1, 0], 14));
    const atSea = this.seated || !!deck, out = this.wx.needs(atSea, false), now = sheltered ? [] : out;
    // (you keep your coat on under a roof: only out in it do the needs count)
    this.outfit = { jumper: out.includes("cold") && this.clothes.has("jumper"), oilskin: out.includes("wet") && this.clothes.has("oilskins") };
    const unmet = now.filter((n) => !this.clothes.has(clothesFor(n).id));
    for (const n of unmet) if (!this.needs.includes(n) && this.faintT < 0) this.hud.say(`${NEED_TEXT[n].icon} ${NEED_TEXT[n].name}! ${NEED_TEXT[n].fix}: you'll get hungry faster`, 3);
    this.needs = unmet;
    this.hud.sky(this.wx.icon, clockText(this.wx.hour), unmet.map((n) => NEED_TEXT[n].icon).join(""));
  }
  /** the forecast and your clothes */
  private skyPanel() {
    const w = this.wx.spell, nx = WEATHER[this.wx.next], mins = Math.max(1, Math.round(this.wx.left / 60));
    const rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] = [
      { icon: this.wx.icon, name: `${w.name}${this.wx.night ? " night" : ""}`, sub: w.tell, btn: "", ok: false, go: () => {} },
      { icon: nx.icon, name: `Later: ${nx.name.toLowerCase()}`, sub: `In about ${mins} min`, btn: "", ok: false, go: () => {} },
    ];
    const se = seasonOf(sky.season), nextSe = SEASONS[(SEASONS.indexOf(se) + 1) % 4]!;
    rows.push({ icon: se.icon, name: `${se.name} · day ${dayOfSeason(this.wx.day)} of ${DAYS}`, sub: se.tell, btn: `${nextSe.icon} ${nextSe.name}`, ok: true,
      go: () => { this.wx.day = dayFor(nextSe.id, this.wx.day + 1); this.wx.hour = 9; this.save(); this.refreshPanel(); } });
    for (const n of this.needs) rows.push({ icon: NEED_TEXT[n].icon, name: `${NEED_TEXT[n].name}: hungry faster`, sub: `${NEED_TEXT[n].fix}, or get under a roof`, btn: "", ok: false, go: () => {} });
    const m = this.where().market;
    for (const c of CLOTHES) {
      const own = this.clothes.has(c.id);
      rows.push({ icon: c.icon, name: own ? `${c.name} · yours` : `${c.name} · ${c.price} 🪙`, sub: own ? `${c.blurb}. You put it on when you need it` : `${c.blurb}. Sold at any market`,
        btn: own ? "" : m ? "Buy" : "Upgrades", ok: !own && (!m || this.coins >= c.price), go: () => (m ? this.buyClothes(c.id) : this.open({ kind: "path" })) });
    }
    this.hud.panel(`${this.wx.icon} ${clockText(this.wx.hour)} · ${w.name}`, rows);
  }
  private buyClothes(id: string) {
    const c = CLOTHES.find((e) => e.id === id);
    if (!c || this.clothes.has(id) || this.coins < c.price) return;
    this.clothes.add(id); this.pay(-c.price); this.save();
    this.refreshGoal(); buzz([20, 40, 20]);
    this.hud.say(`${c.icon} ${c.name}: yours! You'll put ${c.id === "jumper" ? "it" : "them"} on when the weather calls for it`, 2.6);
    this.needT = 0; this.refreshPanel();
  }
  /**
   * The hunger bar ran dry: you pass out. The screen goes dark, the ferryman carries you home (to your door), and
   * charges the ride: the fare home from this island (5 🪙 on the home island itself). Short of it, he takes what
   * coins you have; with an empty purse the ride is free. You come round a couple of hours later, still hungry.
   */
  private passOut() {
    this.faintT = 0;
    this.open(null); this.fishing.stop();
    if (this.sitting) this.getUp();
    if (this.stores.carried) this.putDown();
    if (this.carryingAnimal()) { const p = this.h.player; this.animalExtra()?.dropAnimal?.(p.x, p.z, p.yaw); }
    this.seated = false; this.hud.holding = null;
    const ferry = this.extras.find((x) => typeof x.homeFare === "function"), away = ferry?.homeFare?.() ?? null;
    const fare = away ?? HOME_FARE, have = Math.floor(this.coins), paid = Math.min(have, fare);
    if (paid > 0) this.pay(-paid);
    this.hunger = WAKE_HUNGER; this.wx.hour = (this.wx.hour + 2) % 24; sky.hour = this.wx.hour;
    const bill = paid >= fare ? `The ride cost ${fare} 🪙.` : paid > 0 ? `The ride is ${fare} 🪙: he took the ${paid} 🪙 you had.` : `The ride is ${fare} 🪙, but your purse was empty, so he let it go.`;
    const text = `<b>😵 You passed out from hunger</b>The ferryman found you and carried you home. ${bill}<br><br>Eat something soon 🍞`;
    this.hud.faint(text); buzz([60, 80, 60]);
    this.faintGo = () => {
      if (away !== null && ferry?.carryHome) { wake = text; this.save(); ferry.carryHome(this.ctx); }
      else { this.toDoor(); this.save(); }
    };
  }
  /** stand at your front door (or the island's landing, with no home here) */
  private toDoor() {
    const p = this.h.player, d = this.property?.door, sp = this.scene.spawn;
    this.seated = false;
    if (d) { p.x = d.x; p.z = d.z; p.y = this.scene.heightAt(d.x, d.z) + 0.05; p.yaw = this.layout.home!.yaw + Math.PI; }
    else { p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw ?? p.yaw; }
    p.vy = 0;
    for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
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
    if (this.seated || this.sitting || this.fishing.busy || this.stores.carried || this.carryingAnimal()) return true; // in the boat, sitting, while fishing or carrying, taps don't swing tools
    const eye = this.h.player.eye, dir = this.h.rayDir(ndc);
    for (const by of this.talkers()) { // tap someone to talk with them
      const t = by.talkerUnder(eye, dir, 6);
      if (t && Math.hypot(t.x - this.h.player.x, t.z - this.h.player.z) < 4) { this.talkTo(t, by); return true; }
    }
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

const STATION_ICON: Record<Spot["at"], string> = { quern: "🌾", oven: "🔥", pot: "🍲", press: "🫒", jars: "🫙" };
const STATION_VERB: Record<Spot["at"], string> = { quern: "Grind", oven: "Bake", pot: "Cook", press: "Press", jars: "Preserve" };

/**
 * The containers on this island when you first come: two crates (one stacked on the other) and a barrel by the
 * outdoor kitchen, two oil jars beside the olive press (kept flat by the layout's plots), the crates and the barrel
 * round the market stall, and every crate and barrel the island's scene sets out on its quays and by its doors
 * (`layout.boxes`). All of them can be opened and carried.
 */
function startBoxes(scene: Scene, layout: Layout): BoxSpot[] {
  const c = layout.cook, at = (kind: Box["kind"], x: number, z: number, yaw = 0, up = 0): BoxSpot => ({ kind, x, y: scene.heightAt(x, z) + up, z, yaw, legacy: true });
  const list = [
    at("crate", c.x0 + 0.45, c.z1 - 0.4, 0.1), at("crate", c.x0 + 0.45, c.z1 - 0.4, 0.1, BOX_SIZE.crate.h),
    at("barrel", c.x0 + 0.4, c.z1 - 1.25),
  ];
  const pr = layout.press;
  if (pr) list.push(at("jar", pr.x1 - 0.35, pr.z1 - 0.35), at("jar", pr.x1 - 0.85, pr.z1 - 0.3));
  const m = layout.market;
  if (m) list.push(...spotsAround({ x: m.x, y: scene.heightAt(m.x, m.z), z: m.z, yaw: m.yaw ?? 0 }, STALL_BOXES));
  return [...list, ...(layout.boxes?.() ?? [])];
}
