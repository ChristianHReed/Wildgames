/**
 * Making the home isle your own (Animal Crossing's island, the cozy way): plant trees, bushes and flowers anywhere
 * on open ground, and set out fences, paths and garden furniture. All of it with the 🌳 spade.
 *
 *  - Trees grow from a sapling over a few days of the clock (`grow`, days): a stick with a tuft, a small tree, a young
 *    one, then grown. Fruit trees then bear in their seasons (`seasons`: 0 spring, 1 summer, 2 autumn, 3 winter):
 *    the fruit swells green, ripens, and once picked comes again a day later. Out of season the tree rests. The
 *    viewer colours the leaves with the year (blossom in spring, gold in autumn, brown and snowy in winter) the same as the
 *    island's own trees; citrus and cypress keep their dark leaves all year.
 *  - Plant a fruit and it grows into a tree of its kind, as in AC: an apple from your tree is an apple tree's seed.
 *  - Bushes grow in a day or two; roses and hydrangeas flower spring to autumn, blueberries crop in summer.
 *  - Flowers come up in half a day and bloom all but winter (in winter only their leaves show).
 *  - Fences join up with their neighbours (a picket fence, a dry-stone wall, a clipped hedge); paths are 1 m tiles
 *    that follow the ground; benches can be sat on.
 *  - Everything is on a 1 m grid, so rows line up. Tap a thing with the spade to dig it up again (a grown tree asks
 *    for a second tap): it goes back in your bag.
 *
 * Phone cost: each thing's model is a few hundred triangles at most, cached by kind and look, and the whole yard
 * is one game layer rebuilt only when something changes how it looks. `MAX` caps how much one island holds.
 *
 * Saved per island in localStorage "cozy-island-yard-1:<isle>" (the save slots copy every "cozy-" key).
 */
import { setting } from "./setting";
import { glow } from "../farm/fittings";
import { Tris, hex, rng } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import type { Seat } from "../farm/fittings";
import { sky } from "../farm/sky";
import { seasonGrowth } from "./seasons";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];

export type YardKind = "tree" | "bush" | "flower" | "fence" | "path" | "furn";
export type YardSpec = {
  id: string;
  /** the thing in your bag that plants or places it */
  item: string; icon: string; kind: YardKind; blurb: string;
  /** what it bears, and in which seasons (0 spring .. 3 winter) */
  fruit?: string; seasons?: number[];
  /** days from planting to grown */
  grow?: number;
  /** what one costs at a market, and the islands that sell it */
  price: number; isles: string[];
  /** sold on its one island and nowhere else: shown in that market's ✨ Only here tab */
  only?: boolean;
};
const ALL = ["porto", "skerry", "highfield", "vinara"];
export const YARD: YardSpec[] = [
  // ── trees ──
  { id: "apple", item: "Apple sapling", icon: "🍎", kind: "tree", fruit: "Apple", seasons: [1, 2], grow: 3, price: 30, isles: ["porto", "highfield"], blurb: "Apples in summer and autumn; blossom in spring" },
  { id: "cherry", item: "Cherry sapling", icon: "🍒", kind: "tree", fruit: "Cherries", seasons: [0, 1], grow: 3, price: 35, isles: ["highfield"], blurb: "Pink blossom, then cherries in spring and summer" },
  { id: "peach", item: "Peach sapling", icon: "🍑", kind: "tree", fruit: "Peach", seasons: [1], grow: 3, price: 35, isles: ["vinara"], blurb: "Sweet peaches in summer" },
  { id: "orange", item: "Orange sapling", icon: "🍊", kind: "tree", fruit: "Orange", seasons: [3, 0], grow: 3.5, price: 40, isles: ["vinara", "porto"], blurb: "Evergreen; oranges in winter and spring" },
  { id: "lemon", item: "Lemon sapling", icon: "🍋", kind: "tree", fruit: "Lemon", seasons: [2, 3, 0], grow: 3.5, price: 40, isles: ["vinara"], blurb: "Evergreen; lemons from autumn to spring" },
  { id: "palm", item: "Palm sapling", icon: "🌴", kind: "tree", fruit: "Coconut", seasons: [0, 1, 2, 3], grow: 4, price: 45, isles: ["skerry"], blurb: "Loves the shore; coconuts all year" },
  { id: "oak", item: "Oak sapling", icon: "🌳", kind: "tree", grow: 4, price: 20, isles: ["porto", "highfield"], blurb: "A big round shade tree that turns gold in autumn" },
  { id: "cypress", item: "Cypress sapling", icon: "🌲", kind: "tree", grow: 3, price: 20, isles: ["porto", "vinara"], blurb: "A tall dark spire, green all year" },
  // ── bushes ──
  { id: "rose", item: "Rose bush", icon: "🌹", kind: "bush", grow: 1.5, price: 15, isles: ["porto", "vinara"], blurb: "Red roses from spring to autumn" },
  { id: "hydrangea", item: "Hydrangea", icon: "💠", kind: "bush", grow: 1.5, price: 15, isles: ["porto", "skerry"], blurb: "Big blue flower heads, pink in autumn" },
  { id: "blueberry", item: "Blueberry bush", icon: "🫐", kind: "bush", fruit: "Blueberries", seasons: [1], grow: 1.5, price: 18, isles: ["highfield"], blurb: "Blueberries in summer" },
  { id: "lavender", item: "Lavender", icon: "🪻", kind: "bush", grow: 1, price: 10, isles: ["vinara", "highfield"], blurb: "Purple spikes that smell of summer" },
  // ── flowers (a packet plants one clump) ──
  { id: "tulip", item: "Tulip bulbs", icon: "🌷", kind: "flower", grow: 0.5, price: 3, isles: ALL, blurb: "Red, yellow and pink cups" },
  { id: "sunflower", item: "Sunflower seeds", icon: "🌻", kind: "flower", grow: 0.6, price: 3, isles: ["highfield", "porto"], blurb: "Tall, with faces that follow the sun" },
  { id: "poppy", item: "Poppy seeds", icon: "🌺", kind: "flower", grow: 0.4, price: 2, isles: ["porto", "vinara"], blurb: "Scarlet field poppies" },
  { id: "daisy", item: "Daisy seeds", icon: "🌼", kind: "flower", grow: 0.4, price: 2, isles: ["porto", "skerry"], blurb: "White daisies with golden eyes" },
  // ── fences and paths ──
  { id: "picket", item: "Picket fence", icon: "🪵", kind: "fence", price: 6, isles: ["porto", "highfield"], blurb: "White pickets; joins up with its neighbours" },
  { id: "drystone", item: "Stone wall", icon: "🧱", kind: "fence", price: 8, isles: ["porto", "highfield", "vinara"], blurb: "A low dry-stone wall" },
  { id: "hedge", item: "Hedge", icon: "🌿", kind: "fence", price: 8, isles: ["porto", "vinara"], blurb: "A clipped box hedge" },
  { id: "stonepath", item: "Stone path", icon: "🪨", kind: "path", price: 3, isles: ALL, blurb: "Flat stepping stones" },
  { id: "brickpath", item: "Brick path", icon: "🟫", kind: "path", price: 4, isles: ["porto"], blurb: "Terracotta bricks in a basket weave" },
  { id: "sandpath", item: "Shell path", icon: "🐚", kind: "path", price: 2, isles: ["skerry", "porto"], blurb: "Crushed shell and sand" },
  // ── garden furniture ──
  { id: "bench", item: "Garden bench", icon: "🪑", kind: "furn", price: 40, isles: ["porto"], blurb: "Sit and watch the sea" },
  { id: "picnic", item: "Picnic table", icon: "🧺", kind: "furn", price: 55, isles: ["porto", "highfield"], blurb: "A table with benches on both sides" },
  { id: "lamp", item: "Lamp post", icon: "🏮", kind: "furn", price: 35, isles: ["porto"], blurb: "A lantern on an iron post" },
  { id: "planter", item: "Flower planter", icon: "🪴", kind: "furn", price: 20, isles: ["porto", "vinara"], blurb: "A wooden box of geraniums" },
  { id: "birdbath", item: "Bird bath", icon: "🐦", kind: "furn", price: 30, isles: ["porto", "skerry"], blurb: "Stone bowl of rainwater for the birds" },
  // (one on each island, and nowhere else)
  { id: "runestone", item: "Rune stone", icon: "🗿", kind: "furn", price: 90, isles: ["skerry"], only: true, blurb: "A tall grey stone with a red serpent carved round it" },
  { id: "skeps", item: "Bee bench", icon: "🐝", kind: "furn", fruit: "Honey", seasons: [0, 1, 2], price: 80, isles: ["highfield"], only: true, blurb: "Three straw hives: honey every other day but in winter, and more of it with flowers and fruit trees round them" },
  { id: "pithos", item: "Painted garden jar", icon: "🏺", kind: "furn", price: 85, isles: ["vinara"], only: true, blurb: "Waist high, white and blue, spilling flowers" },
  { id: "lion", item: "Stone lion", icon: "🦁", kind: "furn", price: 110, isles: ["porto"], only: true, blurb: "He has watched the harbour for five hundred years" },
  { id: "scarecrow", item: "Scarecrow", icon: "🧑‍🌾", kind: "furn", price: 25, isles: ["highfield"], blurb: "Keeps the gulls off the garden" },
];
export const yardOf = (id: string) => YARD.find((y) => y.id === id);
/** the spec a bag item plants or places: its own item, or a fruit (planting a fruit grows its tree) */
export const yardFor = (item: string) => YARD.find((y) => y.item === item) ?? YARD.find((y) => y.fruit === item && y.kind === "tree");
/** a fruit's name for many of them ("apples", "peaches") */
export const fruits = (f: string) => (f.endsWith("s") ? f : f.endsWith("ch") ? `${f}es` : `${f}s`).toLowerCase();
/** the one piece of garden furniture that bears something: the bee bench, and how far its bees fly (m) */
const HIVE = "skeps", FORAGE = 8;
/** how many one picking gives */
const YIELD: Record<string, number> = { tree: 3, bush: 2 };
/** the game seconds in a day of the clock (game/weather.ts: about 24 minutes) */
export const DAY = 1440;
/** most things one island holds, and most of them trees */
const MAX = 220, MAX_TREES = 40;

/** a thing in the yard: what (spec id), where (the middle of its 1 m cell, on the ground), how it faces, grown 0..1, fruit 0..1 */
export type Thing = { id: string; x: number; y: number; z: number; yaw: number; g: number; f: number; seed: number; shown?: string;
  /** lifted in build mode (game/build.ts): not drawn or solid till it is put down again */
  hidden?: boolean };

export class Yard {
  things: Thing[] = [];
  mesh = new Float32Array(0); v = 0;
  /** benches and the picnic table, to sit on (game/seats.ts) */
  seats: Seat[] = [];
  /** the boxes you walk round: trunks, bushes, fences, furniture */
  private solids: { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number }[] = [];
  private key = `${setting.save}island-yard-1`;
  private dirty = true;
  private last = -1;
  /** the starter gift (a sapling and some bulbs) has been given */
  gift = false;
  constructor(private scene: Scene) {}

  // ── growing ──
  private season() { return Math.round(sky.season) % 4; }
  private grow(dt: number) {
    if (dt <= 0) return;
    const s = this.season(), k = seasonGrowth();
    for (const t of this.things) {
      const sp = yardOf(t.id); if (sp?.id === HIVE) { if (sp.seasons!.includes(s)) t.f = Math.min(1, t.f + (dt * this.bees(t).pace) / (2 * DAY)); continue; }
      if (!sp?.grow) continue;
      if (t.g < 1) { t.g = Math.min(1, t.g + (dt * k) / (sp.grow * DAY)); continue; }
      if (!sp.fruit) continue;
      if (sp.seasons!.includes(s)) t.f = Math.min(1, t.f + dt / DAY); // (a day to bear again)
      else if (t.f < 1) t.f = 0; // (out of season: no new fruit sets; ripe fruit waits for you)
    }
  }
  /**
   * A bee bench's bees: they fly `FORAGE` m, to flowers, blossoming bushes and fruit trees, planters. One honey for the wild
   * flowers, one more for every four of yours, up to three; benches in reach of each other share the flowers, and more than two fill slowly.
   */
  bees(t: Thing) {
    const near = (o: Thing) => !o.hidden && Math.hypot(o.x - t.x, o.z - t.z) < FORAGE, benches = Math.max(1, this.things.filter((o) => o.id === HIVE && near(o)).length);
    const blooms = this.things.filter((o) => { const k = yardOf(o.id); return !!k && o.g >= 1 && near(o) && (k.kind === "flower" || k.kind === "bush" || (k.kind === "tree" && !!k.fruit) || k.id === "planter" || k.id === "pithos"); }).length;
    return { n: 1 + Math.min(2, Math.floor(blooms / 4 / benches)), blooms, pace: Math.min(1, 2 / benches) };
  }
  /** grow, and rebuild the mesh when anything looks different */
  update(now: number) {
    if (this.last < 0) this.last = now;
    if (now - this.last >= 1) { this.grow(now - this.last); this.last = now; }
    const s = this.season();
    let changed = this.dirty; this.dirty = false;
    for (const t of this.things) { const k = look(t, s); if (k !== t.shown) { t.shown = k; changed = true; } }
    if (changed) this.build();
  }

  private build() {
    const out: number[] = [], s = this.season(), cells = new Map<string, Thing>();
    this.solids = []; this.seats = [];
    const shown = this.things.filter((t) => !t.hidden);
    for (const t of shown) cells.set(cellKey(t.x, t.z), t);
    for (const t of shown) {
      const sp = yardOf(t.id); if (!sp) continue;
      if (sp.kind === "path") { pathTile(t, sp.id, (x, z) => this.scene.heightAt(x, z), out); continue; }
      if (sp.kind === "fence") {
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => yardOf(cells.get(cellKey(t.x + dx!, t.z + dz!))?.id ?? "")?.id === sp.id) as [number, number][];
        fence(sp.id, n, t, out);
        const h = sp.id === "picket" ? 0.95 : sp.id === "hedge" ? 1.0 : 0.8;
        this.solids.push({ x0: t.x - 0.12, z0: t.z - 0.12, x1: t.x + 0.12, z1: t.z + 0.12, y0: t.y - 0.2, y1: t.y + h });
        const runs = n.length ? n : (Math.abs(Math.cos(t.yaw)) > 0.5 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) as [number, number][];
        for (const [dx, dz] of runs) {
          const w = sp.id === "picket" ? 0.05 : 0.2, x0 = Math.min(t.x, t.x + dx * 0.5), x1 = Math.max(t.x, t.x + dx * 0.5), z0 = Math.min(t.z, t.z + dz * 0.5), z1 = Math.max(t.z, t.z + dz * 0.5);
          this.solids.push({ x0: x0 - (dx ? 0 : w), z0: z0 - (dz ? 0 : w), x1: x1 + (dx ? 0 : w), z1: z1 + (dz ? 0 : w), y0: t.y - 0.2, y1: t.y + h });
        }
        continue;
      }
      const m = model(sp, t, s);
      emit(m, t.x, t.y, t.z, t.yaw, out);
      const st = stageOf(t.g);
      if (sp.kind === "tree" && st >= 2) { const r = st === 3 ? 0.22 : 0.14; this.solids.push({ x0: t.x - r, z0: t.z - r, x1: t.x + r, z1: t.z + r, y0: t.y - 0.3, y1: t.y + 3 }); }
      else if (sp.kind === "bush" && st >= 2 && sp.id !== "lavender") this.solids.push({ x0: t.x - 0.35, z0: t.z - 0.35, x1: t.x + 0.35, z1: t.z + 0.35, y0: t.y - 0.2, y1: t.y + 0.85 });
      else if (sp.kind === "furn") this.furnish(sp.id, t);
    }
    this.mesh = new Float32Array(out); this.v++;
  }
  /** the walk-round boxes and seats of a piece of furniture */
  private furnish(id: string, t: Thing) {
    const c = Math.cos(t.yaw), sn = Math.sin(t.yaw), turned = Math.abs(sn) > 0.7;
    const box = (hx: number, hz: number, h: number) => { const ax = turned ? hz : hx, az = turned ? hx : hz; this.solids.push({ x0: t.x - ax, z0: t.z - az, x1: t.x + ax, z1: t.z + az, y0: t.y - 0.2, y1: t.y + h }); };
    if (id === "bench") { box(0.75, 0.25, 0.85); this.seats.push({ p: [t.x + 0.05 * sn, t.y + 0.45, t.z + 0.05 * c], hx: 0.7, hz: 0.2, h: 0.45, kind: "bench", yaw: t.yaw, face: t.yaw }); }
    else if (id === "picnic") {
      box(0.8, 0.75, 0.8);
      this.seats.push({ p: [t.x, t.y + 0.75, t.z], hx: 0.75, hz: 0.38, h: 0.75, kind: "table", yaw: t.yaw });
      for (const k of [-1, 1]) this.seats.push({ p: [t.x + k * 0.62 * sn, t.y + 0.45, t.z + k * 0.62 * c], hx: 0.75, hz: 0.12, h: 0.45, kind: "bench", yaw: t.yaw, face: t.yaw + (k > 0 ? 0 : Math.PI) });
    }
    else if (id === "lamp") box(0.12, 0.12, 2.4);
    else if (id === "planter") box(0.45, 0.25, 0.9);
    else if (id === "birdbath") box(0.3, 0.3, 0.9);
    else if (id === "scarecrow") box(0.15, 0.15, 1.8);
    else if (id === "runestone") box(0.35, 0.2, 1.7);
    else if (id === "skeps") box(0.85, 0.3, 1.5);
    else if (id === "pithos") box(0.36, 0.36, 1.1);
    else if (id === "lion") box(0.3, 0.62, 1.2);
  }

  // ── where you stand and walk (the Decks hook: farm/player.ts Extra) ──
  topAt(x: number, y: number, z: number) {
    for (const s of this.solids) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && y >= s.y0 && y < s.y1) return s.y1;
    return null;
  }

  // ── finding things ──
  at(x: number, z: number) { const k = cellKey(x, z); return this.things.find((t) => cellKey(t.x, t.z) === k) ?? null; }
  /** the thing a tap points at, within `max` m: a tree's crown or trunk, a bush, a fence post, a tile */
  under(eye: number[], d: number[], max = 6) {
    let best: Thing | null = null, bt = max;
    for (const t of this.things) {
      if (t.hidden) continue;
      if (Math.abs(t.x - eye[0]!) > max + 2 || Math.abs(t.z - eye[2]!) > max + 2) continue;
      const sp = yardOf(t.id)!, st = stageOf(t.g), k = sp.kind === "tree" ? [0.35, 0.55, 0.78, 1][st]! : 1;
      const balls: [number, number][] = sp.kind === "tree" ? (t.id === "cypress" ? [[1.2, 0.5], [2.4, 0.55], [3.5, 0.45]] : t.id === "palm" ? [[1.5, 0.35], [3.3, 1.1]] : [[0.8, 0.3], [2.3, 1.25]])
        : sp.kind === "bush" ? [[0.45, 0.5]] : sp.kind === "path" ? [[0.0, 0.5]] : sp.kind === "flower" ? [[0.2, 0.42]] : sp.id === "lamp" ? [[0.6, 0.3], [1.6, 0.3], [2.3, 0.35]] : [[0.45, 0.55]];
      for (const [h, r] of balls) {
        const cy = t.y + h * k, rad = Math.max(0.3, r * k), ox = t.x - eye[0]!, oy = cy - eye[1]!, oz = t.z - eye[2]!, s = ox * d[0]! + oy * d[1]! + oz * d[2]!;
        if (s < 0 || s > bt) continue;
        if (Math.hypot(ox - d[0]! * s, oy - d[1]! * s, oz - d[2]! * s) < rad) { bt = s; best = t; }
      }
    }
    return best;
  }
  /** fruit ready to pick: within reach of (x, z) */
  ripeNear(x: number, z: number, reach = 1.9) {
    let best: Thing | null = null, bd = reach;
    for (const t of this.things) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd && !t.hidden && ripe(t)) { bd = d; best = t; } }
    return best;
  }
  /** pick a tree's or bush's fruit: what and how many */
  pick(t: Thing) {
    const sp = yardOf(t.id)!, honey = t.id === HIVE ? this.bees(t).n : 0; t.f = 0; this.dirty = true;
    if (honey) return { item: sp.fruit!, n: honey };
    return { item: sp.fruit!, n: YIELD[sp.kind] ?? 2 };
  }

  // ── planting, placing, digging up ──
  /**
   * Can this go at (x, z)? The middle of its 1 m cell, on open natural ground: not in the sea or on the shore (a palm
   * may go nearer the water), not steep, not on a floor, quay or boards, not where something already is. Trees want
   * room round them. Returns the spot or why not.
   */
  canPlace(sp: YardSpec, x: number, z: number, hitY: number, blocked: (x: number, y: number, z: number) => boolean, moving?: Thing): { x: number; y: number; z: number } | string {
    if (!moving && this.things.length >= MAX) return "Your island is full: dig something up first";
    if (!moving && sp.kind === "tree" && this.things.filter((t) => yardOf(t.id)?.kind === "tree").length >= MAX_TREES) return `That's ${MAX_TREES} trees: dig one up to plant another`;
    const cx = Math.floor(x) + 0.5, cz = Math.floor(z) + 0.5, h = this.scene.heightAt(cx, cz);
    if (Math.abs(hitY - h) > 0.35) return sp.kind === "path" ? "Lay paths on open ground" : "Plant in open ground, not on stone or boards";
    if (h < (this.scene.waterY ?? -1e9) + (sp.id === "palm" || sp.kind === "path" ? 0.12 : 0.3)) return "Too near the water here";
    const steep = sp.kind === "path" ? 0.3 : 0.24;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(this.scene.heightAt(cx + dx! * 0.45, cz + dz! * 0.45) - h) > steep) return "Too steep here";
    const there = this.at(cx, cz);
    if (there && there !== moving) return "Something is there already";
    if (sp.kind === "tree") for (const t of this.things) if (t !== moving && yardOf(t.id)?.kind === "tree" && Math.abs(t.x - cx) < 1.6 && Math.abs(t.z - cz) < 1.6) return "Too close to another tree: give it a metre's room";
    if (sp.kind !== "path" && blocked(cx, h + 0.4, cz)) return "Something is in the way";
    return { x: cx, y: h, z: cz };
  }
  place(sp: YardSpec, at: { x: number; y: number; z: number }, yaw: number, fruit = false, keep?: { seed?: number; g?: number; f?: number }) {
    const t: Thing = { id: sp.id, x: at.x, y: at.y, z: at.z, yaw: quarter(yaw), g: keep?.g ?? (sp.grow ? (fruit ? 0 : 0.02) : 1), f: keep?.f ?? 0, seed: keep?.seed ?? Math.floor(Math.random() * 1e6) };
    this.things.push(t); this.build(); // (at once: what's solid now, for the next thing put down)
    return t;
  }
  /** move a thing to another cell (or turn it where it is), keeping how grown it is and its fruit */
  move(t: Thing, at: { x: number; y: number; z: number }, yaw: number) {
    t.x = at.x; t.y = at.y; t.z = at.z; t.yaw = quarter(yaw); t.hidden = false; t.shown = undefined; this.build();
  }
  /** the ground in a box has been reshaped: what stands there goes up or down with it */
  settle([x0, z0, x1, z1]: readonly [number, number, number, number]) {
    let moved = false;
    for (const t of this.things) if (t.x > x0 && t.x < x1 && t.z > z0 && t.z < z1) { t.y = this.scene.heightAt(t.x, t.z); moved = true; } // (a path lies on the ground: drawn again even if its middle stayed)
    if (moved) this.build();
  }
  /** hide a thing while build mode carries it (or show it again) */
  hide(t: Thing, on: boolean) { if (!!t.hidden !== on) { t.hidden = on; this.build(); } }
  /**
   * The see-through preview of a thing at (x, z) for build mode: its model as it would look there (a fence joined to
   * its neighbours, a path following the ground), 7 floats a vertex, every alpha 40 + `see` (smooth, half clear).
   */
  ghost(id: string, x: number, z: number, yaw: number, look: { g: number; f: number; seed: number }, see = 0.5): number[] {
    const sp = yardOf(id), out: number[] = [];
    if (!sp) return out;
    const t: Thing = { id, x, y: this.scene.heightAt(x, z), z, yaw: quarter(yaw), ...look };
    if (sp.kind === "path") pathTile(t, id, (a, b) => this.scene.heightAt(a, b), out);
    else if (sp.kind === "fence") {
      const n = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][]).filter(([dx, dz]) => { const o = this.at(t.x + dx, t.z + dz); return !!o && !o.hidden && o.id === id; });
      fence(id, n, t, out);
    } else emit(model(sp, t, this.season()), t.x, t.y, t.z, t.yaw, out);
    for (let i = 6; i < out.length; i += 7) out[i] = 40 + see;
    return out;
  }
  /** dig up / lift a thing: what goes back in your bag */
  lift(t: Thing) {
    this.things = this.things.filter((o) => o !== t); this.build();
    return yardOf(t.id)!.item;
  }
  /** grown (worth asking before digging up) */
  big(t: Thing) { const sp = yardOf(t.id); return sp?.kind === "tree" && t.g >= 0.66; }

  // ── saving: everything, by island ──
  save(now: number) {
    try { localStorage.setItem(this.key, JSON.stringify({ at: now, gift: this.gift, things: this.things.map((t) => [t.id, t.x, t.z, +t.yaw.toFixed(2), +t.g.toFixed(3), +t.f.toFixed(3), t.seed]) })); } catch { /* private mode */ }
  }
  load(isle: string, now: number) {
    this.key = `${setting.save}island-yard-1:${isle}`;
    try {
      const s = JSON.parse(localStorage.getItem(this.key) ?? "null");
      if (s?.things) {
        for (const e of s.things as [string, number, number, number, number, number, number][]) {
          if (!yardOf(e[0]) || !isFinite(e[1]) || !isFinite(e[2])) continue;
          this.things.push({ id: e[0], x: e[1], z: e[2], y: this.scene.heightAt(e[1], e[2]), yaw: e[3] || 0, g: e[4] ?? 1, f: e[5] ?? 0, seed: e[6] ?? 1 });
        }
        this.gift = !!s.gift;
        this.grow(Math.max(0, now - (typeof s.at === "number" ? s.at : now)));
      }
    } catch { /* a fresh yard */ }
    this.last = now; this.dirty = true;
  }
}

/** a heading snapped to a quarter turn (things in the yard line up with the 1 m grid) */
const quarter = (yaw: number) => Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
const cellKey = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;
/** 0 sapling, 1 small, 2 young, 3 grown */
const stageOf = (g: number) => (g >= 1 ? 3 : g >= 0.66 ? 2 : g >= 0.33 ? 1 : 0);
/** fruit ready to pick */
export const ripe = (t: Thing) => { const sp = yardOf(t.id); return !!sp?.fruit && t.g >= 1 && t.f >= 1; };
/** what decides how a thing looks: its stage, its fruit (in thirds) and, for flowers and bushes, the season */
function look(t: Thing, season: number) {
  const sp = yardOf(t.id); if (!sp) return "";
  const st = stageOf(t.g), fr = sp.fruit && st === 3 ? Math.floor(t.f * 3) : 0;
  return `${st}${fr}${sp.kind === "flower" || sp.kind === "bush" ? season : ""}`;
}

// ───────────────────────── models ─────────────────────────
/** a model in three sets: still, leaves (sway a little, and the viewer turns them with the seasons), stalks (bend) */
type M = { s: Tris; l: Tris; k: Tris };
const mk = (): M => ({ s: new Tris(), l: new Tris(), k: new Tris() });
/** into the layer: turned by yaw, moved to (x, y, z), alpha marks each set (41 still smooth; 60+h leaf; 42+h stalk) */
function emit(m: { s: number[]; l: number[]; k: number[] }, x: number, y: number, z: number, yaw: number, out: number[]) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const go = (a: number[], base: number) => {
    for (let i = 0; i < a.length; i += 6) {
      const lx = a[i]!, ly = a[i + 1]!, lz = a[i + 2]!;
      out.push(x + lx * c + lz * s, y + ly, z - lx * s + lz * c, a[i + 3]!, a[i + 4]!, a[i + 5]!, base < 0 ? 41 : base + Math.min(15.5, Math.max(0, ly)));
    }
  };
  go(m.s, -1); go(m.l, 60); go(m.k, 42);
}
const C = {
  bark: hex("#6e4c33"), barkD: hex("#5a3d29"), barkL: hex("#8c7058"), palmBark: hex("#a08060"), palmRing: hex("#7d6247"),
  leaf: hex("#6aa845"), leafB: hex("#5c9a3c"), leafC: hex("#7cb850"), // broad leaves: the seasons turn them
  citrus: hex("#2f6b34"), citrusB: hex("#3a7a3c"), cyp: hex("#25492a"), cypB: hex("#2f5733"), palm: hex("#3f8a5a"), palmB: hex("#4f9a62"),
  bushL: hex("#4f8a3a"), bushD: hex("#3f7430"),
  apple: hex("#d8342c"), cherry: hex("#a4122a"), peach: hex("#f2a066"), orange: hex("#f08a1c"), lemon: hex("#f4d63a"), coconut: hex("#7a5532"), blue: hex("#3c4f9e"), unripe: hex("#9cc45a"),
  rose: hex("#d6283c"), hyd: hex("#6f8fe0"), hydP: hex("#e08ab8"), lav: hex("#9a7ad8"), stem: hex("#5a9a3a"),
  tulipR: hex("#e0342c"), tulipY: hex("#f4cf2a"), tulipP: hex("#f08ab8"), sun: hex("#f6c21c"), sunEye: hex("#5a3a1c"), poppy: hex("#e0301e"), daisy: hex("#f7f4ea"), eye: hex("#f0b51e"),
  white: hex("#f1ece0"), whiteD: hex("#d9d2c2"), stone: hex("#a8a094"), stoneB: hex("#958c80"), stoneL: hex("#bcb4a6"), brick: hex("#b8603c"), brickB: hex("#a5522f"),
  sand: hex("#e8dcc0"), shell: hex("#f4ece0"), wood: hex("#9a6e48"), woodD: hex("#7a5436"), iron: hex("#2f2f33"), lampLit: glow(hex("#ffd27a"), true),
  soil: hex("#4e3722"), geranium: hex("#e0304a"), water: hex("#7ab8c8"), straw: hex("#e0c060"), shirt: hex("#4a6fa8"), hat: hex("#c9a24a"), sack: hex("#d8c8a0"),
};
const cache = new Map<string, { s: number[]; l: number[]; k: number[] }>();
function model(sp: YardSpec, t: Thing, season: number) {
  const st = stageOf(t.g), fr = sp.fruit && st === 3 ? Math.min(1, t.f) : 0, v = t.seed % 3;
  const key = `${sp.id}|${st}|${Math.floor(fr * 3)}|${sp.kind === "flower" || sp.kind === "bush" ? season : ""}|${v}`;
  let m = cache.get(key);
  if (!m) { const x = mk(); build(sp, st, fr, season, v, x); m = { s: x.s.a, l: x.l.a, k: x.k.a }; cache.set(key, m); }
  return m;
}
function build(sp: YardSpec, st: number, fr: number, season: number, v: number, m: M) {
  const r = rng(1000 + v * 77 + sp.id.length * 13);
  if (sp.kind === "tree") {
    if (st === 0) { // a sapling: a stake, a thin stem and a couple of tufts of leaves
      if (sp.id === "palm" || sp.id === "orange" || sp.id === "lemon") m = { ...m, l: m.s };
      m.s.box(-0.015, 0, 0.05, 0.015, 0.7, 0.08, C.barkL);
      m.s.tube([0, 0, 0], [0.02, 0.55, 0], 0.025, 0.015, 5, C.bark);
      const lc = sp.id === "orange" || sp.id === "lemon" ? C.citrus : sp.id === "cypress" ? C.cyp : sp.id === "palm" ? C.palm : C.leaf;
      m.l.ellipsoid(0.02, 0.6, 0, 0.13, 0.1, 0.13, 0, 6, () => lc);
      m.l.ellipsoid(-0.06, 0.45, 0.04, 0.08, 0.06, 0.08, 1, 6, () => lc);
      m.s.cylinder("y", 0, 0.01, 0, 0.18, 0.03, 8, C.soil);
      return;
    }
    const k = [0.35, 0.55, 0.78, 1][st]!;
    // (palms and citrus keep their leaves all year: drawn still, so the viewer's seasons leave them green, with no blossom)
    if (sp.id === "palm" || sp.id === "orange" || sp.id === "lemon") m = { ...m, l: m.s };
    if (sp.id === "palm") return palm(m, k, fr, r);
    if (sp.id === "cypress") {
      m.s.tube([0, 0, 0], [0, 0.9 * k, 0], 0.12 * k, 0.08 * k, 6, C.barkD);
      const H = 4.4 * k, n = 6;
      for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, rad = (0.55 * Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * f)), 0.7) + 0.1) * k; m.l.ellipsoid((r() - 0.5) * 0.08, 0.5 * k + f * (H - 0.8 * k), (r() - 0.5) * 0.08, rad, (H / n) * 0.9, rad, r() * 3, 8, () => (i % 2 ? C.cyp : C.cypB)); }
      m.l.cone(0, H - 0.5 * k, 0, 0.22 * k, 0.9 * k, 6, C.cypB);
      return;
    }
    const evergreen = sp.id === "orange" || sp.id === "lemon", oak = sp.id === "oak";
    const cols = evergreen ? [C.citrus, C.citrusB] : [C.leaf, C.leafB, C.leafC];
    const H = (oak ? 1.9 : 1.5) * k, R = (oak ? 1.45 : 1.05) * k;
    // the trunk, leaning a little, and three or four limbs up into the crown
    const top: V3 = [(r() - 0.5) * 0.15 * k, H, (r() - 0.5) * 0.15 * k];
    m.s.tube([0, -0.05, 0], top, (oak ? 0.2 : 0.14) * k, (oak ? 0.13 : 0.09) * k, 7, C.bark);
    const limbs = 3 + (v % 2), tips: V3[] = [];
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * Math.PI * 2 + r(), e: V3 = [top[0] + Math.cos(a) * R * 0.55, H + R * (0.35 + r() * 0.25), top[2] + Math.sin(a) * R * 0.55];
      m.s.tube(top, e, 0.08 * k, 0.04 * k, 5, C.barkD); tips.push(e);
    }
    // the crown: a big round middle and a cushion over each limb
    const cy = H + R * 0.62, blobs: { c: V3; s: number }[] = [{ c: [top[0], cy, top[2]], s: R * 0.95 }];
    for (const e of tips) blobs.push({ c: [e[0], e[1] + 0.05, e[2]], s: R * (0.55 + r() * 0.15) });
    blobs.push({ c: [top[0] + (r() - 0.5) * 0.3, cy + R * 0.55, top[2] + (r() - 0.5) * 0.3], s: R * 0.6 });
    for (const b of blobs) { const c0 = cols[Math.floor(r() * cols.length)]!, c1 = cols[Math.floor(r() * cols.length)]!; m.l.ellipsoid(b.c[0], b.c[1], b.c[2], b.s, b.s * 0.8, b.s, r() * 3, 8, (lat) => (lat < 0.45 ? c0 : c1)); }
    // fruit on the outside of the crown: green and small at first, then ripe
    if (fr > 0 && sp.fruit) {
      const ripeC = ({ apple: C.apple, cherry: C.cherry, peach: C.peach, orange: C.orange, lemon: C.lemon } as Record<string, RGB>)[sp.id] ?? C.apple;
      const n = sp.id === "cherry" ? 14 : 9, size = (sp.id === "cherry" ? 0.05 : 0.085) * (fr >= 1 ? 1 : 0.7);
      const fruitR = rng(4242 + v);
      for (let i = 0; i < n; i++) {
        const b = blobs[i % blobs.length]!, a = fruitR() * Math.PI * 2, lat = 0.55 + fruitR() * 0.9;
        const p: V3 = [b.c[0] + Math.cos(a) * Math.sin(lat) * b.s * 0.95, b.c[1] + Math.cos(lat) * b.s * 0.75, b.c[2] + Math.sin(a) * Math.sin(lat) * b.s * 0.95];
        m.s.ellipsoid(p[0], p[1], p[2], size, size * 1.05, size, a, 5, () => (fr >= 1 ? ripeC : C.unripe));
      }
    }
    return;
  }
  if (sp.kind === "bush") {
    const k = [0.35, 0.6, 0.82, 1][st]!, winter = season === 3;
    if (sp.id === "lavender") {
      const n = Math.round(10 + 14 * k);
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = r() * 0.28 * k, x = Math.cos(a) * d, z = Math.sin(a) * d, h = (0.35 + r() * 0.2) * k + 0.08;
        m.k.box(x - 0.008, 0, z - 0.008, x + 0.008, h, z + 0.008, C.stem);
        if (!winter && st >= 1) m.k.box(x - 0.02, h - 0.12 * k, z - 0.02, x + 0.02, h + 0.02, z + 0.02, C.lav);
      }
      m.l.ellipsoid(0, 0.1 * k, 0, 0.32 * k, 0.14 * k, 0.32 * k, 0, 8, () => C.bushL);
      return;
    }
    const R = 0.55 * k;
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + r(), d = i === 0 ? 0 : R * 0.45; m.l.ellipsoid(Math.cos(a) * d, R * (0.85 + r() * 0.2), Math.sin(a) * d, R * (i ? 0.7 : 0.95), R * 0.8, R * (i ? 0.7 : 0.95), r() * 3, 8, (lat) => (lat < 0.4 ? C.bushL : C.bushD)); }
    const bloom = sp.id === "rose" || sp.id === "hydrangea" ? (season !== 3 && st >= 2) : fr > 0;
    if (bloom) {
      const n = sp.id === "hydrangea" ? 7 : sp.id === "rose" ? 12 : 16, fr2 = rng(99 + v);
      const col = sp.id === "rose" ? C.rose : sp.id === "hydrangea" ? (season === 2 ? C.hydP : C.hyd) : fr >= 1 ? C.blue : C.unripe;
      const sz = sp.id === "hydrangea" ? 0.13 : sp.id === "rose" ? 0.06 : 0.035;
      for (let i = 0; i < n; i++) {
        const a = fr2() * Math.PI * 2, lat = 0.2 + fr2() * 0.9;
        m.s.ellipsoid(Math.cos(a) * Math.sin(lat) * R * 1.02, R * 0.85 + Math.cos(lat) * R * 0.85, Math.sin(a) * Math.sin(lat) * R * 1.02, sz, sz * 0.85, sz, a, 5, () => col);
      }
    }
    return;
  }
  if (sp.kind === "flower") {
    const winter = season === 3, k = st === 3 ? 1 : 0.5, n = sp.id === "sunflower" ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.8, d = i === 0 ? 0.02 : 0.08 + r() * 0.14, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const h = (sp.id === "sunflower" ? 1.05 + r() * 0.35 : sp.id === "tulip" ? 0.32 : 0.26 + r() * 0.1) * (winter ? 0.25 : k);
      m.k.box(x - 0.007, 0, z - 0.007, x + 0.007, h, z + 0.007, C.stem);
      m.k.box(x - 0.04, 0.02, z - 0.008, x + 0.04, 0.05, z + 0.008, C.stem); // a pair of leaves
      if (winter || st < 3) continue;
      if (sp.id === "tulip") m.k.tube([x, h - 0.02, z], [x, h + 0.07, z], 0.025, 0.035, 6, [C.tulipR, C.tulipY, C.tulipP][(i + v) % 3]!);
      else if (sp.id === "sunflower") { m.k.cylinder("z", x, h, z, 0.15, 0.03, 10, C.sun); m.k.cylinder("z", x, h, z + 0.012, 0.07, 0.02, 8, C.sunEye); }
      else if (sp.id === "poppy") { m.k.ellipsoid(x, h, z, 0.045, 0.025, 0.045, 0, 6, () => C.poppy); m.k.box(x - 0.01, h + 0.02, z - 0.01, x + 0.01, h + 0.03, z + 0.01, C.sunEye); }
      else { m.k.cylinder("y", x, h, z, 0.04, 0.01, 8, C.daisy); m.k.cylinder("y", x, h + 0.008, z, 0.014, 0.01, 6, C.eye); }
    }
    return;
  }
  furniture(sp.id, m);
}

/** a palm: a curving ringed trunk, a head of drooping fronds, and coconuts under them */
function palm(m: M, k: number, fr: number, r: () => number) {
  const H = 3.6 * k, n = 7, lean = 0.5 * k;
  let p: V3 = [0, -0.05, 0];
  for (let i = 0; i < n; i++) {
    const f = (i + 1) / n, q: V3 = [lean * f * f, H * f, 0];
    m.s.tube(p, q, 0.16 * k * (1 - f * 0.35), 0.16 * k * (1 - (f + 0.14) * 0.35), 6, i % 2 ? C.palmBark : C.palmRing); p = q;
  }
  const fronds = 8;
  for (let j = 0; j < fronds; j++) {
    const a = (j / fronds) * Math.PI * 2 + r() * 0.3, ca = Math.cos(a), sa = Math.sin(a), L = 1.7 * k;
    let prev: V3 = [p[0], p[1] + 0.05, p[2]];
    for (let s = 1; s <= 4; s++) {
      const f = s / 4, q: V3 = [p[0] + ca * L * f, p[1] + 0.25 * k - 0.9 * k * f * f, p[2] + sa * L * f], w = 0.3 * k * Math.sin(Math.PI * Math.min(0.95, f * 0.85 + 0.15));
      const px = -sa * w, pz = ca * w, col = (j + s) % 2 ? C.palm : C.palmB;
      m.l.quad([prev[0] - px * 0.6, prev[1], prev[2] - pz * 0.6], [prev[0] + px * 0.6, prev[1], prev[2] + pz * 0.6], [q[0] + px, q[1] - 0.03, q[2] + pz], [q[0] - px, q[1] - 0.03, q[2] - pz], col);
      prev = q;
    }
  }
  if (fr > 0) for (let i = 0; i < 4; i++) { const a = i * 1.7; m.s.ellipsoid(p[0] + Math.cos(a) * 0.17 * k, p[1] - 0.12 * k, p[2] + Math.sin(a) * 0.17 * k, 0.1 * k, 0.11 * k, 0.1 * k, a, 6, () => (fr >= 1 ? C.coconut : C.unripe)); }
}

/** fences: a post in its cell, and rails half way to each neighbour of the same kind (alone, a short run along its heading) */
function fence(id: string, n: [number, number][], t: Thing, out: number[]) {
  const m = mk(), runs = n.length ? n : (Math.abs(Math.cos(t.yaw)) > 0.5 ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]]) as [number, number][];
  if (id === "picket") {
    m.s.box(-0.05, -0.1, -0.05, 0.05, 1.0, 0.05, C.white, C.whiteD);
    for (const [dx, dz] of runs) {
      const ex = dx * 0.5, ez = dz * 0.5, wx = dx ? 0 : 0.02, wz = dz ? 0 : 0.02;
      for (const y of [0.35, 0.75]) m.s.box(Math.min(0, ex) - wx, y, Math.min(0, ez) - wz, Math.max(0, ex) + wx, y + 0.06, Math.max(0, ez) + wz, C.whiteD);
      for (const f of [0.2, 0.4]) { const x = dx * f, z = dz * f; m.s.box(x - 0.035, 0, z - 0.035, x + 0.035, 0.85, z + 0.035, C.white); m.s.tube([x, 0.85, z], [x, 0.93, z], 0.035, 0.005, 4, C.white); }
    }
  } else if (id === "drystone") {
    m.s.box(-0.2, -0.1, -0.2, 0.2, 0.78, 0.2, C.stoneB, C.stoneL);
    for (const [dx, dz] of runs) {
      const ex = dx * 0.5, ez = dz * 0.5, wx = dx ? 0 : 0.18, wz = dz ? 0 : 0.18;
      m.s.box(Math.min(0, ex) - wx, -0.1, Math.min(0, ez) - wz, Math.max(0, ex) + wx, 0.4, Math.max(0, ez) + wz, C.stone);
      m.s.box(Math.min(0, ex) - wx * 0.85, 0.4, Math.min(0, ez) - wz * 0.85, Math.max(0, ex) + wx * 0.85, 0.72, Math.max(0, ez) + wz * 0.85, C.stoneB, C.stoneL);
    }
  } else { // hedge: clipped box, a little rounded
    m.l.box(-0.28, -0.05, -0.28, 0.28, 0.95, 0.28, C.bushD, C.bushL);
    for (const [dx, dz] of runs) {
      const ex = dx * 0.5, ez = dz * 0.5, wx = dx ? 0 : 0.26, wz = dz ? 0 : 0.26;
      m.l.box(Math.min(0, ex) - wx, -0.05, Math.min(0, ez) - wz, Math.max(0, ex) + wx, 0.92, Math.max(0, ez) + wz, C.bushD, C.bushL);
    }
  }
  emit({ s: m.s.a, l: m.l.a, k: [] }, t.x, t.y, t.z, 0, out);
}

/** a path tile: its four corners follow the ground, so a run of them lies smooth over the slopes */
function pathTile(t: Thing, id: string, heightAt: (x: number, z: number) => number, out: number[]) {
  const T = new Tris(), y = (lx: number, lz: number) => heightAt(t.x + lx, t.z + lz) - t.y + 0.025;
  const flat = (x0: number, z0: number, x1: number, z1: number, c: RGB, up = 0) =>
    T.quad([x0, y(x0, z0) + up, z0], [x1, y(x1, z0) + up, z0], [x1, y(x1, z1) + up, z1], [x0, y(x0, z1) + up, z1], c);
  const r = rng(t.seed);
  if (id === "stonepath") {
    flat(-0.5, -0.5, 0.5, 0.5, hex("#8a9a5a"), -0.012); // (moss between the stones)
    for (const [cx, cz, s] of [[-0.24, -0.24, 0.21], [0.24, -0.22, 0.2], [-0.22, 0.25, 0.2], [0.25, 0.24, 0.21]] as const) {
      const w = s * (0.85 + r() * 0.2), d = s * (0.85 + r() * 0.2), c = [C.stone, C.stoneB, C.stoneL][Math.floor(r() * 3)]!;
      flat(cx - w, cz - d, cx + w, cz + d, c, 0.01);
    }
  } else if (id === "brickpath") {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x0 = -0.5 + i * 0.25, z0 = -0.5 + j * 0.25, c = (i + j) % 2 ? C.brick : C.brickB;
      if ((i + j) % 2) { flat(x0 + 0.01, z0 + 0.01, x0 + 0.24, z0 + 0.12, c); flat(x0 + 0.01, z0 + 0.13, x0 + 0.24, z0 + 0.24, c); }
      else { flat(x0 + 0.01, z0 + 0.01, x0 + 0.12, z0 + 0.24, c); flat(x0 + 0.13, z0 + 0.01, x0 + 0.24, z0 + 0.24, c); }
    }
    flat(-0.5, -0.5, 0.5, 0.5, hex("#d8c8a8"), -0.008);
  } else {
    flat(-0.5, -0.5, 0.5, 0.5, C.sand);
    for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 0.8, z = (r() - 0.5) * 0.8; flat(x - 0.03, z - 0.02, x + 0.03, z + 0.02, C.shell, 0.006); }
  }
  emit({ s: T.a, l: [], k: [] }, t.x, t.y, t.z, 0, out);
}

/** garden furniture, in its own frame (z forward: a bench is sat on facing +z) */
/** a piece of furniture by itself (npm run asset -- special) */
export function furnitureTris(id: string) { const m = mk(); furniture(id, m); return [...m.s.a, ...m.l.a, ...m.k.a]; }
function furniture(id: string, m: M) {
  const s = m.s;
  if (id === "bench") {
    for (const x of [-0.62, 0.62]) { s.box(x - 0.04, 0, -0.18, x + 0.04, 0.42, -0.12, C.iron); s.box(x - 0.04, 0, 0.12, x + 0.04, 0.42, 0.18, C.iron); s.box(x - 0.035, 0.42, -0.24, x + 0.035, 0.85, -0.18, C.iron); s.box(x - 0.04, 0.6, -0.2, x + 0.04, 0.64, 0.18, C.iron); }
    for (const z of [-0.14, -0.04, 0.06, 0.16]) s.box(-0.72, 0.42, z - 0.045, 0.72, 0.46, z + 0.045, C.wood);
    for (const y of [0.56, 0.7, 0.82]) s.box(-0.72, y - 0.045, -0.23, 0.72, y + 0.035, -0.2, C.wood);
  } else if (id === "picnic") {
    for (const z of [-0.36, -0.12, 0.12, 0.36]) s.box(-0.8, 0.72, z - 0.11, 0.8, 0.76, z + 0.11, C.wood);
    for (const k of [-1, 1]) {
      s.box(-0.8, 0.42, k * 0.62 - 0.12, 0.8, 0.46, k * 0.62 + 0.12, C.wood);
      for (const x of [-0.6, 0.6]) s.box(x - 0.04, 0, k * 0.62 - 0.04, x + 0.04, 0.42, k * 0.62 + 0.04, C.woodD);
    }
    for (const x of [-0.6, 0.6]) { s.box(x - 0.04, 0.3, -0.72, x + 0.04, 0.36, 0.72, C.woodD); s.box(x - 0.04, 0.36, -0.04, x + 0.04, 0.72, 0.04, C.woodD); }
    s.box(-0.25, 0.76, -0.15, 0.15, 0.78, 0.15, hex("#c0452f")); // a checked cloth
    s.ellipsoid(0.35, 0.8, 0.05, 0.08, 0.05, 0.08, 0, 6, () => C.apple);
  } else if (id === "lamp") {
    s.cylinder("y", 0, 0.06, 0, 0.12, 0.12, 8, C.iron);
    s.tube([0, 0.1, 0], [0, 2.1, 0], 0.035, 0.03, 6, C.iron);
    s.box(-0.13, 2.1, -0.13, 0.13, 2.14, 0.13, C.iron);
    s.box(-0.1, 2.14, -0.1, 0.1, 2.42, 0.1, C.lampLit);
    s.cone(0, 2.42, 0, 0.17, 0.16, 4, C.iron);
  } else if (id === "planter") {
    s.box(-0.45, 0, -0.25, 0.45, 0.45, 0.25, C.woodD, C.soil);
    for (const x of [-0.3, 0, 0.3]) s.box(x - 0.13, 0.05, 0.25, x + 0.13, 0.42, 0.26, C.wood);
    for (let i = 0; i < 6; i++) { const x = -0.33 + i * 0.13, z = (i % 2 ? 0.07 : -0.07); m.l.ellipsoid(x, 0.55, z, 0.1, 0.09, 0.1, i, 6, () => C.bushL); s.ellipsoid(x + 0.02, 0.66, z, 0.06, 0.05, 0.06, i, 5, () => C.geranium); }
  } else if (id === "birdbath") {
    s.cylinder("y", 0, 0.05, 0, 0.22, 0.1, 10, C.stoneB);
    s.tube([0, 0.1, 0], [0, 0.7, 0], 0.08, 0.1, 8, C.stone);
    s.tube([0, 0.68, 0], [0, 0.82, 0], 0.12, 0.33, 12, C.stoneL);
    s.cylinder("y", 0, 0.8, 0, 0.29, 0.02, 12, C.water);
    s.ellipsoid(0.24, 0.88, 0.05, 0.05, 0.04, 0.03, 0.4, 6, () => hex("#8a6a4a")); s.ellipsoid(0.27, 0.92, 0.05, 0.025, 0.025, 0.025, 0, 5, () => hex("#8a6a4a")); // a sparrow on the rim
  } else if (id === "runestone") {
    const red = hex("#b0452f"), g = hex("#8f949a"), gD = hex("#7d8288");
    s.obox([0, 0.8, 0], [1, 0.03, 0], [-0.03, 1, 0], [0, 0, 1], [0.34, 0.85, 0.13], g); s.obox([-0.05, 1.66, 0], [0.96, 0.28, 0], [-0.28, 0.96, 0], [0, 0, 1], [0.24, 0.16, 0.115], gD);
    for (const [x, z, r] of [[-0.35, 0.1, 0.16], [0.32, 0.14, 0.14], [0.1, -0.22, 0.17]] as const) s.ellipsoid(x, 0.05, z, r, r * 0.6, r, x, 6, () => gD);
    const pt = (k: number): V3 => { const a = (k / 16) * Math.PI * 1.75 - 1.2; return [Math.cos(a) * 0.22, 0.95 + Math.sin(a) * 0.52, 0.135]; };
    for (let k = 0; k < 16; k++) s.tube(pt(k), pt(k + 1), 0.024, 0.024, 4, red); s.ellipsoid(pt(16)[0], pt(16)[1], 0.14, 0.05, 0.035, 0.02, 0.6, 6, () => red);
    for (let k = 0; k < 5; k++) { const y = 0.65 + k * 0.14; s.box(-0.045, y, 0.11, -0.025, y + 0.1, 0.148, red); s.obox([0.005, y + 0.07 - (k % 2) * 0.03, 0.1375], [0.8, k % 2 ? -0.6 : 0.6, 0], [k % 2 ? 0.6 : -0.6, 0.8, 0], [0, 0, 1], [0.035, 0.01, 0.012], red); }
  } else if (id === "skeps") {
    for (const x of [-0.75, 0.75]) for (const z of [-0.22, 0.22]) s.box(x - 0.04, 0, z - 0.04, x + 0.04, z > 0 ? 1.2 : 1.35, z + 0.04, C.woodD);
    s.box(-0.85, 0.48, -0.27, 0.85, 0.54, 0.27, C.wood); s.obox([0, 1.33, 0], [1, 0, 0], [0, 0.945, 0.327], [0, -0.327, 0.945], [0.95, 0.035, 0.42], C.straw);
    for (const x of [-0.5, 0, 0.5]) { [0.19, 0.195, 0.185, 0.165, 0.13, 0.08].forEach((r, i) => s.ellipsoid(x, 0.58 + i * 0.065, 0, r, 0.045, r, 0, 10, () => (i % 2 ? hex("#c0954a") : hex("#d9b060")))); s.ellipsoid(x, 0.58, 0.18, 0.04, 0.03, 0.02, 0, 6, () => C.iron); }
    for (const [x, y, z] of [[-0.3, 0.9, 0.3], [0.2, 0.75, 0.33], [0.62, 1.0, 0.28], [-0.62, 0.7, 0.3]] as const) s.ellipsoid(x, y, z, 0.025, 0.018, 0.018, 0, 5, () => hex("#e8b52c"));
  } else if (id === "pithos") {
    const w = hex("#f1ede2"), b = hex("#2f6ea5");
    for (const [y0, y1, r0, r1, c] of [[0, 0.08, 0.17, 0.2, b], [0.08, 0.35, 0.2, 0.33, w], [0.35, 0.43, 0.33, 0.35, b], [0.43, 0.6, 0.35, 0.345, w], [0.6, 0.66, 0.345, 0.32, b], [0.66, 0.84, 0.32, 0.22, w], [0.84, 0.94, 0.22, 0.27, b]] as const) s.tube([0, y0 && y0 - 0.004, 0], [0, y1, 0], r0, r1, 14, c);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; s.ellipsoid(Math.cos(a) * 0.345, 0.515, Math.sin(a) * 0.345, 0.035, 0.05, 0.035, 0, 6, () => b); }
    for (const q of [-1, 1]) { s.tube([q * 0.24, 0.85, 0], [q * 0.4, 0.78, 0], 0.025, 0.025, 6, w); s.tube([q * 0.4, 0.78, 0], [q * 0.32, 0.64, 0], 0.025, 0.025, 6, w); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.07 + 0.02 * i, x = Math.cos(a) * r, z = Math.sin(a) * r; m.l.ellipsoid(x, 0.98 + (i % 3) * 0.03, z, 0.1, 0.08, 0.1, a, 6, () => C.bushL); s.ellipsoid(x * 1.15, 1.06 + (i % 3) * 0.03, z * 1.15, 0.05, 0.045, 0.05, a, 5, () => (i % 2 ? hex("#c9479a") : hex("#e070b4"))); }
  } else if (id === "lion") { // lying on his plinth, looking out along +z
    const a = hex("#d8c6a0"), b = hex("#c4ae84"), d = hex("#8a7450");
    s.box(-0.3, 0, -0.62, 0.3, 0.3, 0.62, C.stone); s.box(-0.34, 0.3, -0.66, 0.34, 0.36, 0.66, C.stoneL);
    s.ellipsoid(0, 0.55, -0.12, 0.19, 0.2, 0.42, 0, 10, () => a); for (const q of [-1, 1]) { s.ellipsoid(q * 0.17, 0.48, -0.32, 0.1, 0.13, 0.2, 0, 8, () => a); s.tube([q * 0.13, 0.42, 0.1], [q * 0.13, 0.41, 0.56], 0.065, 0.055, 7, a); s.ellipsoid(q * 0.13, 0.41, 0.58, 0.065, 0.045, 0.06, 0, 7, () => a); }
    s.ellipsoid(0, 0.8, 0.22, 0.24, 0.27, 0.18, 0, 10, () => b); for (let k = 0; k < 10; k++) { const t = (k / 10) * Math.PI * 2; s.ellipsoid(Math.cos(t) * 0.21, 0.82 + Math.sin(t) * 0.22, 0.27, 0.07, 0.07, 0.06, 0, 6, () => (k % 2 ? b : d)); }
    s.ellipsoid(0, 0.85, 0.35, 0.14, 0.15, 0.12, 0, 9, () => a); s.ellipsoid(0, 0.79, 0.45, 0.08, 0.06, 0.07, 0, 7, () => a); s.ellipsoid(0, 0.82, 0.515, 0.03, 0.02, 0.018, 0, 6, () => d);
    for (const q of [-1, 1]) { s.ellipsoid(q * 0.06, 0.88, 0.45, 0.018, 0.018, 0.014, 0, 6, () => d); s.ellipsoid(q * 0.13, 0.99, 0.32, 0.045, 0.045, 0.025, 0, 6, () => a); }
    s.tube([0.05, 0.45, -0.5], [0.24, 0.4, -0.42], 0.03, 0.025, 6, a); s.ellipsoid(0.25, 0.4, -0.36, 0.045, 0.04, 0.07, 0, 6, () => d);
  } else if (id === "scarecrow") {
    s.tube([0, 0, 0], [0, 1.75, 0], 0.03, 0.03, 5, C.woodD);
    s.tube([-0.55, 1.25, 0], [0.55, 1.25, 0], 0.025, 0.025, 5, C.woodD);
    s.box(-0.2, 0.85, -0.1, 0.2, 1.32, 0.1, C.shirt);
    s.tube([-0.2, 1.25, 0], [-0.52, 1.22, 0], 0.06, 0.05, 6, C.shirt); s.tube([0.2, 1.25, 0], [0.52, 1.22, 0], 0.06, 0.05, 6, C.shirt);
    for (const x of [-0.55, 0.55]) m.k.cone(x, 1.12, 0, 0.05, 0.12, 5, C.straw);
    s.ellipsoid(0, 1.48, 0, 0.13, 0.15, 0.13, 0, 8, () => C.sack);
    s.box(-0.06, 1.5, 0.11, -0.03, 1.53, 0.13, C.iron); s.box(0.03, 1.5, 0.11, 0.06, 1.53, 0.13, C.iron);
    s.cylinder("y", 0, 1.6, 0, 0.26, 0.02, 10, C.hat); s.cylinder("y", 0, 1.67, 0, 0.13, 0.13, 8, C.hat);
    m.k.cone(0, 0.65, 0, 0.12, 0.22, 6, C.straw);
  }
}
