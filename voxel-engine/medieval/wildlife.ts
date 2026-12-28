/**
 * The realm's wild animals, going about their lives: herds of deer, sounders of boar and mountain goats, and now and
 * then something that hunts them. Wolves, bears and lynxes are the only danger in the land. They are not
 * common, they keep away from town, and what they want is deer: how hungry one is decides whether it hunts, and
 * whether it also looks at you. A fed one leaves you be; a starving one will charge.
 *
 * The land is far too big to fill, so the animals are kept near whoever is there to meet them: herds come and go a few
 * hundred metres off, out of sight. You can frighten a hunter off (shout and wave: the hungrier it is, the less it
 * cares), throw it something to eat, get into deep water, or run for the town. Three bites and you wake up at home.
 *
 * One that has reached you gathers itself before it bites (`WIND`): crouched, with a growl. Then it springs where you stood. That is
 * the time to raise your guard, roll clear or strike first (game/fight.ts): a blow stops it, though only a heavy one stops a bear.
 *
 * The year changes all of it (`YEAR`): fat herds and rutting stags in autumn, few deer and thick hides in winter, when the bears
 * sleep, the goats come down off the heights and the wolves are hungry in big packs; lean deer and woken bears in spring.
 *
 * All of them can be hunted with the bow (`quarry`): an arrow in the chest or the head does the most, one that only wounds
 * leaves the animal slower, so you can go after it, and a hunter that is hit runs, or (a bear, mostly) comes for you.
 *
 * In Ironwood (ironwood.ts) live the great wolves, there and nowhere else, and no other hunter goes in. A pack of them minds you
 * whether it is hungry or not, and hunts together: one comes at you while the others go round you and wait for their turn, and when
 * you run they all come. Hurt, they turn on you rather than run. They stop at the forest's edge, and lose whoever leaves it.
 * Each gives a great wolf's pelt (terms.ts: armor is made of them). A pack brought down is not followed by another for a while (`REST`).
 *
 * Playing together (farm/online.ts), everyone meets the same animals. Each herd is kept by the device that brought it, which
 * tells the others where its animals are (`tell`); they draw them there, count them as about, and do not think for them
 * (`Herd.from`). What a player does to an animal another device keeps goes to that device (`told`), and so does nothing twice.
 * A hunter goes for whoever is nearest, and one that charges a friend can be shot at or shouted off by you.
 */
import { Sight } from "../farm/sight";
import { BEAST_ROOM, drawBeast, mm, moveBeast, ry, rz, standing, type BeastPose, type Frame } from "../island/chain/beasts";
import { priceOf } from "../game/economy";
import { sfx } from "../game/audio";
import { sky } from "../farm/sky";
import { seasonOf, type SeasonId } from "../game/seasons";
import type { Extra, ExtraCtx, Noticed, Quarry } from "../game/layout";
import type { Hit, Shot } from "../game/arms";
import type { Foe } from "../game/fight";
import type { NetPart } from "../farm/scene";
import { ARROW } from "../game/kit";
import { arrowMesh } from "../farm/tools";
import { buzz } from "../game/haptics";
import type { PlaceAct, PlaceCtx } from "../game/places";
import { PELT } from "./ironwood";
import { wildBeasts, type WildKind } from "./beasts";

type Kind = WildKind | "goat";
type Spec = {
  name: string; icon: string;
  /** how fast it walks, and runs (m/s); for how long it can run (s) before it must stop */
  walk: number; run: number; wind: number;
  /** room it keeps from others (m), and how much meat a hunter leaves of it */
  room: number; meat: number;
  /** what you get when you shoot it yourself: meat, hides; how much it takes (1: a fully drawn arrow in the flank; half as much again in the chest, twice in the head) */
  game: readonly [meat: number, hides: number]; tough: number;
  /** its body standing, for arrows: from the tail to the chest (z), half its width, from the belly to the back (y); its neck and head: z, z, y, y */
  hull: readonly [number, number, number, number, number]; head: readonly [number, number, number, number];
  /** a hunter: how bold it is with people when starving (chance a second to charge), how it takes a shout (0..1), how near it lets you come fed */
  bold?: number; nerve?: number; guard?: number; many?: string;
};
const SPECS: Record<Kind, Spec> = {
  stag: { name: "stag", icon: "🦌", walk: 1.1, run: 8.0, wind: 14, room: 2.2, meat: 3, game: [5, 1], tough: 1.5, hull: [-0.6, 0.6, 0.24, 0.6, 1.24], head: [0.4, 1.0, 1.0, 1.75] },
  hind: { name: "hind", icon: "🦌", walk: 1.0, run: 7.5, wind: 14, room: 1.8, meat: 2, game: [4, 1], tough: 1.3, hull: [-0.54, 0.52, 0.21, 0.55, 1.1], head: [0.36, 0.9, 0.9, 1.55] },
  boar: { name: "boar", icon: "🐗", walk: 0.9, run: 6.2, wind: 12, room: 1.4, meat: 2, game: [4, 1], tough: 1.8, hull: [-0.5, 0.44, 0.25, 0.28, 0.86], head: [0.44, 0.88, 0.36, 0.76] },
  goat: { name: "mountain goat", icon: "🐐", walk: 0.7, run: 6.6, wind: 16, room: 1.1, meat: 1, game: [2, 1], tough: 0.9, hull: [-0.35, 0.3, 0.16, 0.32, 0.7], head: [0.22, 0.6, 0.55, 1.0] },
  wolf: { name: "wolf", many: "wolves", icon: "🐺", walk: 1.5, run: 8.6, wind: 22, room: 1.6, meat: 0, bold: 0.4, nerve: 0.3, guard: 4, game: [0, 1], tough: 1.5, hull: [-0.45, 0.4, 0.18, 0.45, 0.84], head: [0.34, 0.85, 0.65, 1.05] },
  bear: { name: "bear", icon: "🐻", walk: 1.2, run: 8.1, wind: 20, room: 3, meat: 0, bold: 0.45, nerve: 0.6, guard: 8, game: [0, 2], tough: 4, hull: [-0.74, 0.62, 0.37, 0.4, 1.2], head: [0.58, 1.12, 0.65, 1.1] },
  lion: { name: "lynx", many: "lynxes", icon: "🐆", walk: 1.3, run: 10.4, wind: 11, room: 2, meat: 0, bold: 0.32, nerve: 0.4, guard: 6, game: [0, 1], tough: 1.7, hull: [-0.43, 0.4, 0.16, 0.42, 0.79], head: [0.34, 0.7, 0.64, 0.94] },
  greatwolf: { name: "great wolf", many: "great wolves", icon: "🐺", walk: 1.6, run: 9.2, wind: 30, room: 2.6, meat: 0, bold: 0.8, nerve: 0.8, guard: 16, game: [0, 1], tough: 5, hull: [-0.72, 0.62, 0.3, 0.75, 1.4], head: [0.6, 1.3, 0.95, 1.6] },
};
/** the great wolves' pack: how far off they mind you by day and by night (m), how far off those that wait keep (m), how long one has its turn, and how long till the next (s), how fast they go round you (m/s); and how long
 * after a pack is dead the next comes (s) */
const PACK = { sees: 36, night: 48, ring: 6.5, turn: 5, gap: 0.8, round: 3.6 }, REST = 360;
/** past this hungry (0..1) it hunts; past this it thinks of you too; and how long from full to starving (s) */
const HUNTS = 0.35, BOLD = 0.6, STARVES = 420;
/** how long one gathers itself before it springs (s); how long it is in the air, and how fast (m/s); how long it takes to turn round after it missed */
const WIND: Partial<Record<Kind, number>> = { wolf: 0.5, lion: 0.45, bear: 0.75, greatwolf: 0.6 }, LEAP = 0.3, SPRING = 9, MISSED = 1.3;
/** how near a grazer lets somebody come (m): running or riding, walking, standing still; and crouched, creeping and still. */
const BOLTS = { run: 26, walk: 13, stand: 6, creep: 5, crouch: 2.5 };
/** Creeping nearer than `ear` (m) is heard bit by bit (so much a metre, at the edge and right beside it); keep still and it forgets (a second).
 * From behind, all of it counts for less. Hunters notice somebody crouched as if they were this much farther off */
const SNEAK = { ear: 13, far: 0.07, near: 0.4, forget: 0.3, behind: 0.65, unseen: 1.8 };
/** herds live between these far off you (m); past the last they are gone */
const NEAR = 85, FAR = 240, GONE = 330;
/** what you can throw to one, the least dear first */
const BAIT = ["Fish", "Wild meat", "Crab", "Octopus", "Squid", "Dried fish", "Tuna"];

/** what each season makes of the animals: how many herds about, stags to a herd, how likely boar are in the woods, how high the goats keep (m);
 * meat and hides more or less on a grazer; how often a hunter comes, how hungry at best and at worst, how soon it starves, wolves more to a pack; and are bears about */
type Turn = { herds: number; stags: number; boar: number; heights: number; meat: number; hides: number; rare: number; hunger: readonly [number, number]; starves: number; pack: number; bears: boolean; icon: string; name: string; sub: string };
export const YEAR: Record<SeasonId, Turn> = {
  spring: { herds: 3, stags: 1, boar: 0.45, heights: 34, meat: -1, hides: 0, rare: 1.15, hunger: [0.3, 0.95], starves: 0.85, pack: 0, bears: true, icon: "🐻", name: "Hunting: lean herds", sub: "The deer are thin after the winter: a piece less meat on each. The bears are awake, and hungry" },
  summer: { herds: 3, stags: 1, boar: 0.45, heights: 34, meat: 0, hides: 0, rare: 0.75, hunger: [0.05, 0.7], starves: 1.2, pack: 0, bears: true, icon: "🦌", name: "Hunting: quiet woods", sub: "Herds on every hill, goats up on the heights, and hunters too well fed to look at you" },
  autumn: { herds: 4, stags: 2, boar: 0.6, heights: 30, meat: 1, hides: 0, rare: 1, hunger: [0.15, 0.85], starves: 1, pack: 0, bears: true, icon: "🐗", name: "Hunting: the best of the year", sub: "More herds, with two stags to each, boar under the oaks, and a piece more meat on every one" },
  winter: { herds: 2, stags: 1, boar: 0.3, heights: 14, meat: 0, hides: 1, rare: 1.5, hunger: [0.4, 1], starves: 0.6, pack: 1, bears: false, icon: "🐺", name: "Hunting: thick coats, hungry wolves", sub: "Fewer deer, but two hides on each. The goats come down off the heights, the bears sleep, and the wolves run in bigger packs" },
};
const turnNow = () => YEAR[seasonOf(sky.season).id];
/** ... as the weather panel tells it (game/layout.ts `hunting`) */
export const huntingNow = () => { const { icon, name, sub } = turnNow(); return { icon, name, sub }; };
/** what you get of one: a grazer is fatter or leaner with the year, and never less than a piece */
const spoils = (kind: Kind): [number, number] => { const [m, h] = SPECS[kind].game, y = turnNow(); return SPECS[kind].bold ? [m, h] : [Math.max(1, m + y.meat), h + y.hides]; };

type Mood = "calm" | "flee" | "stalk" | "chase" | "charge" | "eat" | "dead";
type Beast = BeastPose<Kind> & {
  id: number; x: number; y: number; z: number; yaw: number; v: number; tx: number; tz: number;
  herd: Herd; mood: Mood; t: number; think: number; breath: number;
  /** a hunter's: how hungry (0 full .. 1 starving), what it is after or eating, how long till it may bite again; and a carcass's meat */
  hunger: number; prey: Beast | null; bite: number; meat: number;
  /** hurt by arrows so far (dead at its `tough`), the arrows in it (tip and direction, in its own frame), the hides on it; and since when and to which side it lies */
  hurt: number; darts: { p: V3; d: V3 }[]; hides: number; mine: boolean; down: number; side: 1 | -1;
  /** reeling from a blow for so long yet (s) */
  stun: number;
  /** gathering itself to bite: how long yet (s; none: not); how far into its spring (s; none: not); thrown back this fast (m/s) */
  crouch?: number; leap?: number; back?: [number, number];
  /** how much it has heard of somebody creeping up (0..1: at 1 it bolts) */
  heed?: number;
  /** who it is after, charging; and (a great wolf) is it waiting for its turn, going round them this way */
  at?: Person; waits?: 1 | -1;
  /** one another device keeps: where it was last heard to be (x, z, yaw) and how long ago; and till when what I did to it stands, whatever is heard */
  goal?: number[]; heard?: number; held?: number;
  /** how many arrows are in it, by whoever shot them */
  shafts?: number;
};
/** somebody the animals mind: you, or a friend online */
type Person = { seat: number; x: number; y: number; z: number; v: number; safe: boolean; riding: boolean; low?: boolean };
/** `from`: the player whose device keeps it (none: this one) */
type Herd = { id: number; from?: number; x: number; z: number; hunter: boolean; list: Beast[]; told: boolean; seenT: number;
  /** (great wolves) whose turn it is to come at you, and how long yet (s) */
  turn?: Beast; last?: Beast; turnT?: number };
export type Land = {
  heightAt(x: number, z: number): number;
  /** how steep it is, how wooded */
  steep(x: number, z: number): number; wood(x: number, z: number): number;
  /** the town and its fields: no wild thing comes in */
  town(x: number, z: number): boolean;
  /** how far inside Ironwood it is, 0 to 1 */
  iron(x: number, z: number): number;
  /** a tree standing at a place (its trunk's middle) */
  trunk(x: number, z: number): { x: number; z: number } | null;
};
type V3 = [number, number, number];
/** the speed of an arrow from a full draw (m/s: farm/viewer.ts); how much bigger a mark an animal is than its body, for thumbs (m) */
const FULL = 60, KIND = 0.12;
/** (online) what goes over the line as a number: its kind, how it stands, its mood; how often (s), and how often all of them; how near a friend must be to be told (m) */
const KINDS: Kind[] = ["stag", "hind", "boar", "goat", "wolf", "bear", "lion", "greatwolf"], STATES = ["graze", "walk", "look", "lie"] as const, MOODS: Mood[] = ["calm", "flee", "stalk", "chase", "charge", "eat", "dead"];
const TELL = 0.2, TELL_ALL = 2.5, TOLD_FAR = 280;
const cm = (v: number) => Math.round(v * 100) / 100;
/** how often an animal makes up its mind (s) */
const THINK = 0.25;
const TAU = Math.PI * 2, rnd = Math.random, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), turnTo = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export class Wildlife implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private buf = new Float32Array(BEAST_ROOM); private n = 0;
  private herds: Herd[] = []; private ids = 1; private t = 0; private lookT = 0; private rareT = 70; private packT = 0; private shoutT = 0;
  private you: Person = { seat: 0, x: 0, y: 0, z: 0, v: 0, safe: true, riding: false };
  /** you, and the friends here */
  private folk: Person[] = [this.you];
  private closest(a: { x: number; z: number }) { let p = this.you; for (const o of this.folk) if (apart(o, a) < apart(p, a)) p = o; return p; }
  constructor(private land: Land) { wildBeasts(); }

  /** every animal about (for the tests) */
  get all() { return this.herds.flatMap((h) => h.list); }
  /** ground an animal can stand on */
  private ok(x: number, z: number, kind?: Kind) { return (kind !== "greatwolf" || this.land.iron(x, z) > 0.12) && this.land.heightAt(x, z) > 0.15 && !this.land.town(x, z) && this.land.steep(x, z) < 1.05; }

  // ── who is about ──
  /** a new herd, somewhere at (x, z) */
  add(kind: "deer" | "boar" | "goat" | "wolf" | "bear" | "lion" | "greatwolf", x: number, z: number, hunger = turnNow().hunger[0] + rnd() * (turnNow().hunger[1] - turnNow().hunger[0])): Herd {
    const kinds: Kind[] = kind === "deer" ? [...Array<Kind>(turnNow().stags).fill("stag"), ...Array<Kind>(2 + Math.floor(rnd() * 4)).fill("hind")] : kind === "boar" ? Array<Kind>(2 + Math.floor(rnd() * 3)).fill("boar") : kind === "goat" ? Array<Kind>(3 + Math.floor(rnd() * 3)).fill("goat")
      : kind === "greatwolf" ? Array<Kind>(3 + turnNow().pack).fill(kind) // (one of each look: greatwolf.ts, by its number)
      : kind === "wolf" ? Array<Kind>(2 + turnNow().pack + Math.floor(rnd() * 2)).fill(kind) : [kind];
    const herd: Herd = { id: this.ids++, x, z, hunter: !!SPECS[kinds[0]!].bold, list: [], told: false, seenT: 0 };
    kinds.forEach((k, i) => {
      let X = x, Z = z; for (let q = 0; q < 8; q++) { const a = rnd() * TAU, r = i ? 2 + rnd() * 9 : 0; X = x + Math.cos(a) * r; Z = z + Math.sin(a) * r; if (this.ok(X, Z, k)) break; }
      const id = this.ids++;
      herd.list.push({ id, kind: k, state: "graze", ph: rnd() * 6, coat: id, x: X, y: this.land.heightAt(X, Z), z: Z, yaw: rnd() * TAU, v: 0, tx: X, tz: Z, herd, mood: "calm", t: rnd() * 8, think: rnd(), breath: SPECS[k].wind, hunger, prey: null, bite: 0, meat: 0, hurt: 0, stun: 0, darts: [], hides: 0, mine: false, down: 0, side: 1 });
    });
    this.herds.push(herd);
    return herd;
  }
  /** (quests.ts) a lot of a kind comes to a place, hungry if it hunts, where nobody is near enough to see it come */
  bring(kind: Parameters<Wildlife["add"]>[0], x: number, z: number): boolean {
    for (let k = 0; k < 24; k++) {
      const a = rnd() * TAU, r = rnd() * 110, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r;
      if (this.ok(X, Z, kind === "deer" ? undefined : kind) && this.folk.every((p) => Math.hypot(p.x - X, p.z - Z) >= 70)) { this.add(kind, X, Z, 0.7); return true; }
    }
    return false;
  }
  nearest(kind: Parameters<Wildlife["add"]>[0], x: number, z: number, r: number): { x: number; z: number } | null {
    let best: Beast | null = null;
    for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead" && (kind === "deer" ? a.kind === "stag" || a.kind === "hind" : a.kind === kind)) { const d = Math.hypot(a.x - x, a.z - z); if (d < r) { r = d; best = a; } }
    return best && { x: best.x, z: best.z };
  }
  private stock(ex: number, ez: number) {
    const e = { x: ex, z: ez }, Y = turnNow();
    const near = (a: Beast, r: number) => this.folk.some((p) => apart(a, p) < r), about = this.herds.filter((h) => h.list.some((a) => apart(a, e) < GONE)); // (those a friend has round them are not yours)
    this.herds = this.herds.filter((h) => { if (h.from === undefined) h.list = h.list.filter((a) => near(a, GONE) && !(a.mood === "dead" && a.t <= 0 && !near(a, 40))); return h.list.length > 0; });
    const place = (): [number, number] | null => {
      for (let k = 0; k < 6; k++) { const a = rnd() * TAU, r = NEAR + rnd() * (FAR - NEAR), x = ex + Math.cos(a) * r, z = ez + Math.sin(a) * r; if (this.ok(x, z) && this.ok(x + 6, z) && this.ok(x - 6, z) && this.herds.every((h) => Math.hypot(h.x - x, h.z - z) > 60) && this.folk.every((p) => Math.hypot(p.x - x, p.z - z) >= NEAR)) return [x, z]; }
      return null;
    };
    if (about.filter((h) => !h.hunter && h.list.some((a) => a.mood !== "dead")).length < Y.herds) {
      const p = place(); if (p) { const h = this.land.heightAt(p[0], p[1]); this.add(h > Y.heights ? "goat" : this.land.wood(p[0], p[1]) > 0.45 && rnd() < Y.boar ? "boar" : "deer", p[0], p[1]); }
    }
    // in Ironwood, the pack: always one lot of great wolves about, and no other hunter
    const iron = this.land.iron(ex, ez) > 0.1, pack = about.filter((h) => h.list[0]!.kind === "greatwolf");
    this.packT -= 1.5; if (pack.length && pack.every((h) => h.list.every((a) => a.mood === "dead"))) this.packT = REST;
    if (iron && !pack.length && this.packT <= 0) for (let k = 0; k < 10; k++) {
      const a = rnd() * TAU, r = 75 + rnd() * 70, x = ex + Math.cos(a) * r, z = ez + Math.sin(a) * r;
      if (this.land.iron(x, z) > 0.5 && this.ok(x, z) && this.folk.every((p) => Math.hypot(p.x - x, p.z - z) >= 70)) { this.add("greatwolf", x, z); break; }
    }
    if (iron) return;
    // a hunter only now and then, only one lot at a time, and never at the town's edge
    const night = sky.hour < 5.5 || sky.hour > 20.5;
    if ((this.rareT -= 1.5) <= 0) {
      this.rareT = 40;
      if (!about.some((h) => h.hunter) && rnd() < (night ? 0.26 : 0.15) * Y.rare) {
        const p = place(); if (p && ![0, 1, 2, 3].some((k) => this.land.town(p[0] + [90, -90, 0, 0][k]!, p[1] + [0, 0, 90, -90][k]!))) {
          const h = this.land.heightAt(p[0], p[1]), r = rnd(), kind = h > 26 ? (r < 0.6 ? "lion" : r < 0.8 ? "bear" : "wolf") : r < 0.6 ? "wolf" : r < 0.9 ? "bear" : "lion"; this.add(kind === "bear" && !Y.bears ? "wolf" : kind, p[0], p[1]);
        }
      }
    }
  }

  // ── what one does ──
  private go(a: Beast, x: number, z: number) { a.tx = x; a.tz = z; }
  private calm(a: Beast, secs = 3 + rnd() * 6) { a.mood = "calm"; a.state = "look"; a.t = secs; a.prey = null; a.tx = a.x; a.tz = a.z; }
  private flee(a: Beast, from: { x: number; z: number }) {
    const d = apart(a, from) || 1, w = (rnd() - 0.5) * 0.7, dx = (a.x - from.x) / d, dz = (a.z - from.z) / d;
        a.mood = "flee"; a.t = 3 + rnd() * 2; a.prey = null; a.heed = 0;
    for (const s of [w, w + 0.8, w - 0.8, w + 1.6, w - 1.6]) { const X = a.x + (dx * Math.cos(s) - dz * Math.sin(s)) * 34, Z = a.z + (dx * Math.sin(s) + dz * Math.cos(s)) * 34; if (this.ok(X, Z, a.kind) || s === w - 1.6) { this.go(a, X, Z); if (this.ok(X, Z, a.kind)) break; } }
  }
  /** does somebody make a grazer bolt? Creeping up on one is heard bit by bit: it lifts its head first, and calms down if you keep still */
  private hears(a: Beast, p: Person): boolean {
    const off = apart(a, p); if (!p.low) return off < (p.v > 5 ? BOLTS.run : p.v > 0.6 ? BOLTS.walk : BOLTS.stand);
    const back = Math.abs(turnTo(Math.atan2(p.x - a.x, p.z - a.z), a.yaw)) > 1.9 ? SNEAK.behind : 1, moves = p.v > 0.35, ear = SNEAK.ear * back;
    if (off < (moves ? BOLTS.creep : BOLTS.crouch) * back) return true;
    if (a.mood !== "calm" || !moves || off > ear) return false;
    const e = off / ear; a.heed = Math.min(1, (a.heed ?? 0) + (SNEAK.near + (SNEAK.far - SNEAK.near) * e) * p.v * THINK + SNEAK.forget * THINK);
    if (a.heed > 0.25 + SNEAK.forget * THINK && a.state !== "lie") { a.state = "look"; a.t = Math.max(a.t, 1.6); a.tx = a.x; a.tz = a.z; }
    return a.heed >= 1;
  }
  /** once in a while (4 times a second): what now? */
  private mind(a: Beast, c: ExtraCtx) {
    const S = SPECS[a.kind], Y = a.mood === "charge" && a.at && this.folk.includes(a.at) ? a.at : this.closest(a), off = apart(a, Y), night = sky.hour < 5.5 || sky.hour > 20.5;
    if (!S.bold) {
      a.heed = Math.max(0, (a.heed ?? 0) - SNEAK.forget * THINK);
      let threat: { x: number; z: number } | null = this.folk.find((p) => this.hears(a, p)) ?? null;
      for (const h of this.herds) if (h.hunter) for (const p of h.list) if (apart(a, p) < (p.mood === "chase" ? 38 : p.mood === "eat" || p.hunger < HUNTS ? 10 : p.mood === "stalk" ? 12 : 17)) threat = p;
      // (one starts, and the rest go with it)
      if (threat) { if (a.mood !== "flee" || a.t < 1) this.flee(a, threat); for (const o of a.herd.list) if (o.mood === "calm" && apart(o, a) < 24) this.flee(o, threat); return; }
      if (a.mood === "flee" && (a.t <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 3)) this.calm(a);
      return;
    }
    // a hunter. Charging at you:
    const great = a.kind === "greatwolf";
    if (a.mood === "charge") {
      if (great && this.land.iron(Y.x, Y.z) < 0.08) { this.calm(a, 6); return; } // (out of its wood: it lets them go)
      if (Y.safe || this.land.town(Y.x, Y.z) || a.breath <= 0 || off > 75) { this.calm(a, 5); a.hunger = Math.min(a.hunger, a.breath <= 0 ? BOLD - 0.02 : 1); return; }
      a.waits = great ? this.waiting(a, Y) : undefined;
      if (a.waits) { const w = Math.atan2(a.x - Y.x, a.z - Y.z) + a.waits * 0.75; this.go(a, Y.x + Math.sin(w) * PACK.ring, Y.z + Math.cos(w) * PACK.ring); } else this.go(a, Y.x, Y.z);
      return;
    }
    if (a.mood === "flee") { if (a.t <= 0) this.calm(a, 8); return; }
    if (a.mood === "eat") return;
    if (great && !Y.safe && this.land.iron(Y.x, Y.z) > 0.15 && a.breath > S.wind * 0.4 && off * (Y.low ? SNEAK.unseen : 1) < (night ? PACK.night : PACK.sees)) {
      // (the pack comes together: at a walk while you are far, sure of itself)
      if (rnd() < 0.3) { for (const o of a.herd.list) if (o.mood !== "dead" && o.mood !== "eat" && apart(o, a) < 60) { o.mood = "charge"; o.at = Y; o.bite = 0; o.prey = null; } this.coming(a, Y, off); return; }
    } else if (great && a.mood === "calm" && a.hunger > HUNTS && !Y.safe && this.land.iron(Y.x, Y.z) > 0.15 && off > PACK.sees && off < 120 && rnd() < 0.04) { a.state = "walk"; a.t = 14; a.herd.x = Y.x; a.herd.z = Y.z; this.go(a, Y.x, Y.z); return; } // (it has your scent)
    if (!great && !Y.safe && !this.land.town(Y.x, Y.z)) {
      // hungry, it dares more the nearer you are and the hungrier it is; by night more again. Fed, it only guards its ground
      const want = a.hunger > BOLD ? S.bold * ((a.hunger - BOLD) / (1 - BOLD) + 0.35) * clamp(1.5 - (off * (Y.low ? SNEAK.unseen : 1)) / (night ? 44 : 34), 0, 1) * (night ? 1.5 : 1) : 0;
      if (rnd() < want * 0.25 || (off * (Y.low ? SNEAK.unseen : 1) < S.guard! && rnd() < (a.kind === "bear" ? 0.1 : 0.03) + a.hunger * 0.1)) {
        for (const o of a.herd.list) if (o === a || (o.hunger > BOLD && apart(o, a) < 30 && o.mood !== "eat")) { o.mood = "charge"; o.at = Y; o.breath = SPECS[o.kind].wind * 0.5; o.bite = 0; }
        this.coming(a, Y, off); return;
      }
      if (a.hunger < BOLD && off < 9 && Y.v > 3) { this.flee(a, Y); return; } // (fed and startled)
    }
    if (a.mood === "chase" || a.mood === "stalk") {
      const p = a.prey; if (!p || p.mood === "dead" || apart(a, p) > 130 || a.breath <= 0) { this.calm(a, 7); if (a.breath <= 0) a.breath = 0; return; }
      if (a.mood === "stalk" && (apart(a, p) < 13 || p.mood === "flee")) { a.mood = "chase"; a.breath = S.wind; }
      const lead = a.mood === "chase" ? clamp(apart(a, p) / 14, 0, 1) : 0; this.go(a, p.x + Math.sin(p.yaw) * p.v * lead, p.z + Math.cos(p.yaw) * p.v * lead); return;
    }
    if (a.hunger > HUNTS && a.breath > S.wind * 0.8 && rnd() < 0.12) {
      // the one that is easiest to catch: near, and slow
      let best: Beast | null = null, d = 150;
      for (const h of this.herds) if (!h.hunter && h.from === undefined) for (const p of h.list) if (p.mood !== "dead") { const e = apart(a, p) + SPECS[p.kind].run * 4 + (p.id % 5) * 5; if (e < d) { d = e; best = p; } }
      if (best) for (const o of a.herd.list) if (o.mood === "calm") { o.prey = best; o.mood = "stalk"; }
    }
  }
  /** whoever it is after is told */
  private coming(a: Beast, Y: Person, off: number) { if (Y === this.you) this.comes(a.kind); else { this.net.post?.({ k: "comes", to: Y.seat, kind: KINDS.indexOf(a.kind) }); if (off < 70) sfx("growl", { vol: 0.6 }); } }
  /** (great wolves) must this one wait for its turn, and which way does it go round? One at a time comes at somebody who stands; one who runs has them all after them */
  private waiting(a: Beast, Y: Person): 1 | -1 | undefined {
    const H = a.herd, after = H.list.filter((o) => o.mood === "charge" && o.at === Y); if (after.length < 2 || Y.v > 3.5) return undefined;
    H.turnT = (H.turnT ?? 0) - THINK / after.length; const T = H.turn;
    // (its turn is over once it has bitten, missed or been knocked back)
    if (!T || !after.includes(T) || T.stun > 0.3 || T.bite > 0.6 || (H.turnT <= 0 && T.crouch === undefined && T.leap === undefined)) {
      if (T) { H.last = T; H.turn = undefined; H.turnT = PACK.gap; }
      if (!H.turn && H.turnT! <= 0) { H.turn = after.filter((o) => o !== H.last && o.stun <= 0 && o.bite <= 0.6).sort((p, q) => apart(p, Y) - apart(q, Y))[0] ?? after[0]!; H.turnT = PACK.turn; }
    }
    return H.turn === a ? undefined : a.waits ?? (a.id % 2 ? 1 : -1);
  }
  private step(a: Beast, dt: number, c: ExtraCtx) {
    const S = SPECS[a.kind]; a.t -= dt; a.bite -= dt; a.stun -= dt;
    if (S.bold && a.mood !== "eat") a.hunger = Math.min(1, a.hunger + dt / (STARVES * turnNow().starves));
    if (a.mood === "dead") { a.v = 0; a.down += dt; return; }
    if ((a.think -= dt) <= 0) { a.think = THINK; this.mind(a, c); }
    const quick = a.mood === "chase" || a.mood === "charge" || a.mood === "flee";
    if (a.mood !== "charge") a.waits = undefined;
    a.breath = quick && !a.waits ? a.breath - dt : Math.min(S.wind, a.breath + dt * 0.7);
    if (a.mood === "eat") {
      a.state = "graze"; a.v *= 1 - Math.min(1, dt * 6); a.hunger = Math.max(0, a.hunger - dt / 24);
      if (a.t <= 0) { a.hunger = 0; this.calm(a); }
      return;
    }
    if (a.mood === "calm" && a.t <= 0) {
      // graze here a while, lie down, look up, or move on, keeping with the herd
      const H = a.herd, r = rnd(), lead = a === H.list.find((o) => o.mood !== "dead"), night = sky.hour < 5 || sky.hour > 21.5;
      if (lead && rnd() < 0.5) for (let k = 0; k < 4; k++) { const q = rnd() * TAU, X = H.x + Math.cos(q) * 24, Z = H.z + Math.sin(q) * 24; if (this.ok(X, Z, a.kind)) { H.x = X; H.z = Z; break; } }
      if (!S.bold && r < (night ? 0.5 : 0.1)) { a.state = "lie"; a.t = 14 + rnd() * 24; }
      else if (r < 0.3) { a.state = "look"; a.t = 2 + rnd() * 3; }
      else if (r < 0.6 && !S.bold) { a.state = "graze"; a.t = 5 + rnd() * 9; }
      else { a.state = "walk"; a.t = 14; const q = rnd() * TAU, R = rnd() * (S.bold ? 14 : 8); this.go(a, H.x + Math.cos(q) * R, H.z + Math.sin(q) * R); }
    }
    const moving = quick || a.mood === "stalk" || a.state === "walk";
    let want = 0;
    if (moving) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      let to = Math.atan2(dx, dz);
      // round trees, and along the edge of what it cannot cross
      const look = 1.2 + a.v * 0.35, ahead = (y: number, r: number): [number, number] => [a.x + Math.sin(y) * r, a.z + Math.cos(y) * r];
      const trunk = this.land.trunk(...ahead(a.yaw, look)); if (trunk) { const s = Math.sin(a.yaw) * (trunk.z - a.z) - Math.cos(a.yaw) * (trunk.x - a.x); to = a.yaw + (s > 0 ? 0.9 : -0.9); }
      if (!this.ok(...ahead(to, look + 1), a.kind)) { const o = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9].find((q) => this.ok(...ahead(to + q, look + 1), a.kind)); if (o !== undefined) to += o; else if (a.mood !== "charge") { this.calm(a, 2); return; } }
      const turn = turnTo(to, a.yaw), rate = quick ? 5 : 2;
      a.yaw += clamp(turn * 4, -rate, rate) * dt;
      const pace = quick ? S.run * (a.id % 5 === 0 ? 0.88 : 1) * (a.breath > 0 ? 1 : 0.55) * (1 - 0.45 * Math.min(1, a.hurt / S.tough)) : a.mood === "stalk" ? S.walk * 1.25 : S.walk;
      want = Math.min(pace, 0.2 + d * 1.6) * clamp(1.3 - Math.abs(turn) * 0.7, 0.1, 1);
      if (d < 0.6 && !quick) { if (a.mood === "calm") { a.state = "graze"; a.t = 3 + rnd() * 8; } }
    }
    if (a.waits) want = Math.min(want, apart(a, a.at ?? this.you) < PACK.ring + 4 ? PACK.round : S.run);
    if (a.state === "lie" && !moving) want = 0;
    if (quick) a.state = "walk";
    if (a.stun > 0) want *= 0.12;
    // (beside someone who stands and fights it stops to gather itself; after one who runs, it does so on the run)
    if (a.crouch !== undefined && (a.at ?? this.you).v < 3) want *= 0.1;
    if (a.mood === "charge" && a.bite > 0 && a.stun <= 0 && a.crouch === undefined && a.leap === undefined && apart(a, a.at ?? this.you) < 3.2) want = apart(a, a.at ?? this.you) < 2.2 ? 0 : Math.min(want, 1); // (having bitten, it circles before it comes again)
    a.v += (want - a.v) * Math.min(1, dt * (a.crouch !== undefined ? 9 : quick ? 3.2 : 4)); if (a.v < 0.01) a.v = 0;
    if (a.leap !== undefined) a.v = Math.max(SPRING, S.run * 1.15);
    if (a.back) { const x = a.x + a.back[0] * dt, z = a.z + a.back[1] * dt, k = Math.exp(-dt * 7); if (this.ok(x, z, a.kind)) { a.x = x; a.z = z; } a.back = Math.hypot(...a.back) < 0.2 ? undefined : [a.back[0] * k, a.back[1] * k]; }
    if (a.v) {
      let x = a.x + Math.sin(a.yaw) * a.v * dt, z = a.z + Math.cos(a.yaw) * a.v * dt;
      for (const o of a.herd.list) if (o !== a && o.mood !== "dead") { const e = apart(o, { x, z }), room = (S.room + SPECS[o.kind].room) / 2; if (e < room && e > 0.01) { x += ((x - o.x) / e) * 0.9 * dt; z += ((z - o.z) / e) * 0.9 * dt; } }
      if (this.ok(x, z, a.kind)) { a.x = x; a.z = z; } else a.v *= 0.5;
    }
    a.y += (this.land.heightAt(a.x, a.z) - a.y) * Math.min(1, dt * 12);
    // caught it
    const p = a.prey;
    if (a.mood === "chase" && p && p.mood !== "dead" && apart(a, p) < 3) {
      p.mood = "dead"; p.t = 240; p.meat = SPECS[p.kind].meat; p.down = 0; a.v = 0;
      for (const o of a.herd.list) if (o.prey === p) { o.mood = "eat"; o.t = 22 + rnd() * 8; o.yaw = Math.atan2(p.x - o.x, p.z - o.z); }
      for (const o of a.herd.list) if (o.mood === "eat" && apart(o, p) > 3) { o.mood = "calm"; o.state = "walk"; o.t = 12; this.go(o, p.x + rnd() * 2 - 1, p.z + rnd() * 2 - 1); o.hunger = 0.1; }
      if (apart(a, this.you) < 70) sfx("growl", { vol: 0.5 });
    }
    // caught you
    const Y = a.at ?? this.you;
    const reach = Y.riding ? 2.1 : 1.5, off = apart(a, Y), level = Math.abs(a.y - Y.y) < 1.6;
    if (a.mood !== "charge" || Y.safe || a.stun > 0) { a.crouch = a.leap = undefined; return; }
    // (it stops short of you: its nose at your side, not its middle where you stand)
    const least = S.hull[1] + 0.45; if (off < least && level && !Y.riding) { const w = off > 0.05 ? Math.atan2(a.x - Y.x, a.z - Y.z) : a.yaw + Math.PI, k = Math.min(1, dt * 10), x = a.x + (Y.x + Math.sin(w) * least - a.x) * k, z = a.z + (Y.z + Math.cos(w) * least - a.z) * k; if (this.ok(x, z)) { a.x = x; a.z = z; } }
    if (a.leap !== undefined) {
      if (off < reach && level) {
        a.leap = undefined; a.bite = 2.2; a.v = 0; sfx("growl"); if (off > 0.05) a.back = [((a.x - Y.x) / off) * 6, ((a.z - Y.z) / off) * 6]; // (and lets go again)
        if (Y !== this.you) this.net.post?.({ k: "bite", to: Y.seat, id: a.id, kind: KINDS.indexOf(a.kind), x: cm(a.x), z: cm(a.z) });
        else if (c.hurt?.(`the ${S.name}`, a.x, a.z)) this.sated(a.herd);
      } else if ((a.leap += dt) > LEAP) { a.leap = undefined; a.bite = MISSED; }
    } else if (a.crouch !== undefined) { if ((a.crouch -= dt) <= 0) { a.crouch = undefined; if (off < 5) { a.leap = 0; a.yaw = Math.atan2(Y.x - a.x, Y.z - a.z); } } }
    else if (a.bite <= 0 && !a.waits && level && off < reach + 1.1) { a.crouch = WIND[a.kind] ?? 0.5; if (apart(a, this.you) < 40) sfx("growl", { vol: 0.7, rate: 1.25 }); if (this.folk.length > 1) this.net.post?.({ k: "wind", id: a.id }); }
  }

  update(dt: number, t: number, c: ExtraCtx) {
    dt = Math.min(dt, 0.1); this.t = t; this.shoutT -= dt; this.say = c.say;
    const P = c.host.player, eye = P.eye, Y = this.you, v = dt > 0 ? Math.hypot(P.x - Y.x, P.z - Y.z) / dt : 0;
    Y.v += ((v < 14 ? v : 0) - Y.v) * Math.min(1, dt * 6); Y.x = P.x; Y.z = P.z; Y.y = P.footY; Y.safe = c.seated || P.swimming || !!c.away?.(); Y.riding = c.riding?.() != null; Y.low = P.low; Y.seat = c.seat?.() ?? 0;
    this.friends(c, dt); this.ctx = c;
    if ((this.lookT -= dt) <= 0) { this.lookT = 1.5; this.stock(P.x, P.z); }
    this.n = 0; this.sight.look(c.host);
    for (const h of this.herds) {
      for (const a of h.list) {
        if (h.from === undefined) this.step(a, dt, c); else this.trail(a, dt);
        const d = Math.hypot(a.x - eye[0]!, a.z - eye[2]!); if (d > 190) continue;
        if (this.n + BEAST_ROOM + 9000 > this.buf.length) { const b = new Float32Array(this.n + BEAST_ROOM * 3); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
        if (a.mood === "dead" && !this.sight.sees(a.x, a.y + 0.4, a.z, 3)) continue;
        if (a.mood === "dead") { // (on its side, still: the pose has no feet of its own, and its clock stands)
          const at = this.fallen(a);
          this.n = drawBeast(this.buf, this.n, { kind: a.kind, state: "look", ph: 0, coat: a.coat }, at, 0, { lo: d > 26, flat: d > 60 });
          if (d < 45) this.darts(a, at);
          continue;
        }
        const by = this.closest(a), wary = (SPECS[a.kind].bold ? a.mood === "calm" && d < 30 && a.hunger > 0.4 : d < 24) && (!by.low || (a.heed ?? 0) > 0.25); // (it does not look at whom it has not noticed)
        moveBeast(a, a.x, a.y, a.z, a.yaw, t, dt, { ground: d < 60 ? this.land.heightAt : undefined, watch: wary ? by : null, scared: a.mood === "flee" });
        if (!this.sight.sees(a.x, a.y + 0.8, a.z, 3)) continue;
        const low = a.crouch !== undefined ? Math.min(1, ((WIND[a.kind] ?? 0.5) - a.crouch) / 0.16) : a.leap !== undefined ? -Math.sin(Math.min(1, a.leap / LEAP) * Math.PI) : a.stun > 0.4 ? 0.45 : 0;
        const at = standing(a.x, a.y + Math.max(0, -low) * 0.35, a.z, a.yaw);
        this.n = drawBeast(this.buf, this.n, a, at, t, { lo: d > 26, flat: d > 60, crouch: low });
        if (d < 45) this.darts(a, at);
      }
      // a word of warning, the first time a hunter shows itself
      if (h.hunter && !h.told) { const a = h.list[0]!, S = SPECS[a.kind]; if (apart(a, Y) < 62 && !this.land.town(Y.x, Y.z)) { h.told = true; sfx(a.kind === "wolf" || a.kind === "greatwolf" ? "howl" : "growl", { vol: 0.8 }); c.say(`${S.icon} ${h.list.length > 1 ? `${S.many![0]!.toUpperCase()}${S.many!.slice(1)}` : `A ${S.name}`} nearby. ${a.kind === "greatwolf" ? "They have smelled you. Stand and fight, or leave the wood" : a.hunger > BOLD ? "Thin and hungry: keep your distance!" : a.hunger > HUNTS ? "On the hunt for deer" : "Well fed, and in no hurry"}`, 4); } }
    }
    if (this.n || this.mesh.length) { this.mesh = this.buf.subarray(0, this.n); this.v++; }
    this.tell(dt);
  }
  private readonly sight = new Sight();
  private comes(kind: Kind) { const S = SPECS[kind]; sfx("growl"); this.say(kind === "greatwolf" ? `${S.icon} The pack is on you! They come one at a time: guard, strike back, and don't run` : `${S.icon} The ${S.name} is coming for you! Guard and strike, shout, throw it food, or get to water`, 3.4); }
  /** a blow stops it for a moment and throws it back; a bear or a great wolf that is about to spring only heeds one that is heavy enough */
  private stop(a: Beast, secs: number, back?: [number, number]) {
    if (back) a.back = back;
    if ((a.kind === "bear" || a.kind === "greatwolf") && (a.crouch !== undefined || a.leap !== undefined) && secs < 1) return;
    a.v = 0; a.bite = Math.max(a.bite, secs); a.stun = Math.max(a.stun, secs); a.crouch = a.leap = undefined;
  }
  /** they have had what they came for */
  private sated(h: Herd) { for (const o of h.list) if (o.mood !== "dead") { this.calm(o, 20); o.hunger = 0.3; } }

  // ── playing together ──
  private ctx: ExtraCtx | null = null; private tellT = 0; private allT = 0; private lines = new Map<number, string>(); private gone = new Map<string, number>();
  private friends(c: ExtraCtx, dt: number) {
    const list = c.friends?.() ?? []; if (!list.length && this.folk.length === 1) return;
    this.folk = [this.you, ...list.map((f) => {
      const p = this.folk.find((o) => o !== this.you && o.seat === f.seat) ?? { seat: f.seat, x: f.x, y: f.y, z: f.z, v: 0, safe: true, riding: false }, v = dt > 0 ? Math.hypot(f.x - p.x, f.z - p.z) / dt : 0;
      p.v += ((v < 14 ? v : 0) - p.v) * Math.min(1, dt * 6); p.x = f.x; p.y = f.y; p.z = f.z; p.safe = f.safe; p.riding = f.on?.id === "mount"; p.low = f.low; return p;
    })];
  }
  /** the animals I keep that a friend could see: those that did something since they were last told of, and now and then all */
  private tell(dt: number) {
    if (this.folk.length < 2 || !this.net.post || (this.tellT -= dt) > 0) return;
    this.tellT = TELL; const all = (this.allT -= TELL) <= 0, rows: number[][] = [], ids: number[] = []; if (all) { this.allT = TELL_ALL; this.lines.clear(); }
    for (const h of this.herds) if (h.from === undefined) for (const a of h.list) {
      if (!this.folk.some((p) => p !== this.you && apart(p, a) < TOLD_FAR)) continue;
      ids.push(a.id);
      const row = [a.id, h.id, KINDS.indexOf(a.kind), cm(a.x), cm(a.z), cm(a.yaw), cm(a.v), STATES.indexOf(a.state), MOODS.indexOf(a.mood), cm(a.hurt), Math.round(a.hunger * 20) / 20, a.meat, a.hides, a.mine ? 1 : 0, a.side, a.shafts ?? 0], line = row.join();
      if (all || this.lines.get(a.id) !== line) { this.lines.set(a.id, line); rows.push(row); }
    }
    if (rows.length || all) this.net.post(all ? { k: "are", l: rows, all: ids } : { k: "are", l: rows }, true);
  }
  /** where one that another device keeps has got to: run on from what was last heard, for a second at most */
  private trail(a: Beast, dt: number) {
    const g = a.goal; if (!g) return;
    if (a.stun > 0) a.stun -= dt;
    if (a.leap !== undefined && (a.leap += dt) > LEAP) a.leap = undefined;
    if (a.crouch !== undefined && (a.crouch -= dt) <= 0) { a.crouch = undefined; a.leap = 0; }
    a.heard = (a.heard ?? 0) + dt; if (a.mood === "dead") a.down += dt;
    if (a.heard < 1 && a.mood !== "dead") { g[0] = g[0]! + Math.sin(g[2]!) * a.v * dt; g[1] = g[1]! + Math.cos(g[2]!) * a.v * dt; }
    const k = Math.hypot(g[0]! - a.x, g[1]! - a.z) > 12 ? 1 : Math.min(1, dt * 6); a.x += (g[0]! - a.x) * k; a.z += (g[1]! - a.z) * k; a.yaw += turnTo(g[2]!, a.yaw) * k;
    const y = this.land.heightAt(a.x, a.z); a.y = k === 1 ? y : a.y + (y - a.y) * Math.min(1, dt * 12);
  }
  private hearRow(r: number[], from: number) {
    const [id, hid, kind, x, z, yaw, v, state, mood, hurt, hunger, meat, hides, mine, side, shafts] = r as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
    if (r.length !== 16 || !r.every(Number.isFinite) || !KINDS[kind] || !STATES[state] || !MOODS[mood] || (this.gone.get(`${from}:${id}`) ?? 0) > this.t) return;
    let h = this.herds.find((o) => o.from === from && o.id === hid); if (!h) this.herds.push((h = { id: hid, from, x, z, hunter: !!SPECS[KINDS[kind]].bold, list: [], told: false, seenT: 0 }));
    let a = h.list.find((o) => o.id === id);
    if (!a) h.list.push((a = { id, kind: KINDS[kind], state: STATES[state], ph: (id * 1.7) % 6, coat: id, x, y: this.land.heightAt(x, z), z, yaw, v, tx: x, tz: z, herd: h, mood: MOODS[mood], t: 5, think: rnd(), breath: SPECS[KINDS[kind]].wind, hunger, prey: null, bite: 0, meat, hurt, stun: 0, darts: [], hides, mine: !!mine, down: MOODS[mood] === "dead" ? 1 : 0, side: side < 0 ? -1 : 1 }));
    a.goal = [x, z, yaw]; a.heard = 0; a.v = v; a.shafts = shafts; if (h.list[0] === a) { h.x = x; h.z = z; }
    if ((a.held ?? 0) > this.t) return; // (what I just did to it is on its way there)
    a.state = STATES[state]; a.mood = MOODS[mood]; a.hurt = hurt; a.hunger = hunger; a.meat = meat; a.hides = hides; a.mine = !!mine; a.side = side < 0 ? -1 : 1;
  }
  /** something was done to an animal: by whoever keeps it. What I see of it at once stands for a moment */
  private ask(a: Beast, m: Record<string, unknown>) { a.held = this.t + 1.2; this.net.post?.({ ...m, to: a.herd.from, id: a.id }); }
  private take(a: Beast) { // (it is nobody's any more)
    a.herd.list = a.herd.list.filter((o) => o !== a);
    if (a.herd.from === undefined) this.net.post?.({ k: "gone", id: a.id }); else { this.gone.set(`${a.herd.from}:${a.id}`, this.t + 6); this.ask(a, { k: "dress" }); }
  }
  private shout(h: Herd, Y: Person): number {
    let went = 0; const S = SPECS[h.list[0]!.kind];
    for (const o of h.list) if (apart(o, Y) < 26 && o.mood !== "eat" && o.mood !== "dead" && rnd() < clamp(1 - S.nerve! * 0.55 - Math.max(0, o.hunger - 0.4) * 0.75, 0.15, 0.95)) { this.flee(o, Y); o.t = 9; went++; }
    if (!went) for (const o of h.list) o.v = 0;
    return went;
  }
  private shouted(kind: Kind, went: number, all: number) { const S = SPECS[kind]; this.say(went ? `${S.icon} That did it: ${went < all ? "one has had enough" : "off it goes"}!` : `${S.icon} It only stops for a moment. Again!`, 1.8); }
  readonly net: NetPart = {
    id: "wild",
    told: (m, from, me) => {
      if (m.k === "are") {
        if (Array.isArray(m.l)) for (const r of m.l) if (Array.isArray(r)) this.hearRow(r, from);
        if (Array.isArray(m.all)) { const ids = new Set(m.all); this.herds = this.herds.filter((h) => { if (h.from === from) h.list = h.list.filter((a) => ids.has(a.id)); return h.list.length > 0; }); }
        return;
      }
      if (m.k === "gone") { for (const h of this.herds) if (h.from === from) h.list = h.list.filter((a) => a.id !== m.id); return; }
      if (m.k === "wind") { const a = this.herds.flatMap((h) => (h.from === from ? h.list : [])).find((o) => o.id === m.id); if (a && a.mood !== "dead") { a.crouch = WIND[a.kind] ?? 0.5; if (apart(a, this.you) < 40) sfx("growl", { vol: 0.7, rate: 1.25 }); } return; }
      if (m.to !== me) return;
      if (m.k === "comes") { if (KINDS[m.kind]) this.comes(KINDS[m.kind]!); return; }
      if (m.k === "went") { if (KINDS[m.kind]) this.shouted(KINDS[m.kind]!, +m.n, +m.all); return; }
      if (m.k === "bite") {
        const S = SPECS[KINDS[m.kind]!]; if (!S || this.you.safe) return; sfx("growl");
        if (this.ctx?.hurt?.(`the ${S.name}`, +m.x, +m.z)) this.net.post?.({ k: "down", to: from, id: m.id }); return;
      }
      // (done to one I keep)
      const Y = this.folk.find((p) => p.seat === from), a = this.herds.flatMap((h) => (h.from === undefined ? h.list : [])).find((o) => o.id === m.id); if (!Y || !a) return;
      if (m.k === "down") this.sated(a.herd);
      else if (m.k === "reel") { if (a.mood !== "dead" && m.s > 0) { a.leap = a.crouch = undefined; this.stop(a, Math.min(6, +m.s)); } }
      else if (m.k === "dress") { if (a.mood === "dead") { a.herd.list = a.herd.list.filter((o) => o !== a); this.net.post?.({ k: "gone", id: a.id }); } }
      else if (m.k === "meat") { if (a.mood === "dead") { a.meat = 0; a.t = Math.min(a.t, 20); } }
      else if (m.k === "scare") { for (const q of a.herd.list) if (q.mood === "calm") this.flee(q, Y); }
      else if (m.k === "shout") { const n = this.shout(a.herd, Y); this.net.post?.({ k: "went", to: from, n, all: a.herd.list.length, kind: KINDS.indexOf(a.kind) }); }
      else if (m.k === "feed") { if (a.mood !== "dead") { a.mood = "eat"; a.t = 14; a.prey = null; } }
      else if (m.k === "hit" && a.mood !== "dead" && Number.isFinite(m.n) && m.n > 0) {
        if (Array.isArray(m.p) && m.p.length === 6 && m.p.every(Number.isFinite)) { a.darts.push({ p: m.p.slice(0, 3) as V3, d: m.p.slice(3) as V3 }); a.shafts = (a.shafts ?? 0) + 1; }
        if (m.s > 0) this.stop(a, Math.min(6, +m.s), Array.isArray(m.u) && m.u.length === 2 && m.u.every(Number.isFinite) ? [clamp(m.u[0], -9, 9), clamp(m.u[1], -9, 9)] : undefined);
        this.wound(a, Math.min(9, m.n), !!m.c, !!m.b, Y);
      }
    },
    left: (seat, host) => {
      // (the host keeps on the animals of a friend who goes home; everyone else hears of them from the host)
      for (const h of this.herds) if (h.from === seat && host) { h.from = undefined; h.id = this.ids++; for (const a of h.list) { do a.id = this.ids++; while (a.kind === "greatwolf" && (a.id - a.coat!) % 3); /* (it keeps its look for everyone) */ a.goal = undefined; a.tx = a.x; a.tz = a.z; if (a.mood !== "dead") this.calm(a); else a.t = 300; } }
      this.herds = this.herds.filter((h) => h.from !== seat);
    },
  };

  // ── the bow ──
  /** how it lies when it is dead: toppled over onto its side, where it fell */
  private fallen(a: Beast): Frame {
    const S = SPECS[a.kind], k = Math.min(1, a.down / 0.7), e = k * k * (3 - 2 * k), mid = (S.hull[3] + S.hull[4]) / 2, m = mm(ry(a.yaw), rz(a.side * e * 1.5));
    const g = this.land.heightAt(a.x, a.z), y = g + mid + (S.hull[2] * 0.9 - mid) * e;
    return { m, t: [a.x - m[3] * mid, y - m[4] * mid, a.z - m[5] * mid] };
  }
  /** the arrows in it */
  private darts(a: Beast, at: Frame) {
    const m = at.m, turn = (v: V3): V3 => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
    const out: number[] = []; for (const s of a.darts) { const p = turn(s.p); arrowMesh(out, [p[0] + at.t[0], p[1] + at.t[1], p[2] + at.t[2]], turn(s.d)); }
    if (this.n + out.length > this.buf.length) return;
    this.buf.set(out, this.n); this.n += out.length;
  }
  /** where the way from `o` along `d` (any length: 1 is the whole of it) first meets an animal's body or head, in its own frame */
  private meets(a: Beast, o: readonly number[], d: readonly number[]): { t: number; head: boolean; p: V3; d: V3 } | null {
    const S = SPECS[a.kind], c = Math.cos(a.yaw), s = Math.sin(a.yaw), dx = o[0]! - a.x, dz = o[2]! - a.z;
    const p: V3 = [dx * c - dz * s, o[1]! - a.y, dx * s + dz * c], v: V3 = [d[0]! * c - d[2]! * s, d[1]!, d[0]! * s + d[2]! * c];
    const lie = a.state === "lie" ? S.hull[3] * 0.8 : 0, [hz0, hz1, hy0, hy1] = S.head, low = a.state === "graze" ? hy0 : 0; // (grazing, its head is at the grass)
    const box = (z0: number, z1: number, w: number, y0: number, y1: number) => {
      let t0 = 0, t1 = 1; const lo = [-w - KIND, y0 - KIND, z0 - KIND], hi = [w + KIND, y1 + KIND, z1 + KIND];
      for (let k = 0; k < 3; k++) {
        if (Math.abs(v[k]!) < 1e-9) { if (p[k]! < lo[k]! || p[k]! > hi[k]!) return null; continue; }
        const q = (lo[k]! - p[k]!) / v[k]!, r = (hi[k]! - p[k]!) / v[k]!; t0 = Math.max(t0, Math.min(q, r)); t1 = Math.min(t1, Math.max(q, r));
        if (t0 > t1) return null;
      }
      return t0;
    };
    const [z0, z1, w, y0, y1] = S.hull, body = box(z0, z1, w, y0 - lie, y1 - lie), head = box(hz0, hz1, w * 0.5, Math.max(0.05, hy0 - lie - low), hy1 - lie - low);
    if (body === null && head === null) return null;
    const first = head !== null && (body === null || head < body), t = first ? head! : body!, l = Math.hypot(...v) || 1;
    return { t, head: first, p: [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t], d: [v[0] / l, v[1] / l, v[2] / l] };
  }
  readonly quarry: Quarry = {
    mark: (o, d, len) => {
      let best: number | null = null; const way = d.map((x) => x * len);
      for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead" && Math.hypot(a.x - o[0]!, a.z - o[2]!) < len + 2) { const m = this.meets(a, o, way); if (m && (best === null || m.t * len < best)) best = m.t * len; }
      return best;
    },
    struck: (a, b, speed, shot) => {
      const way = b.map((x, k) => x - a[k]!), len2 = way.reduce((n, x) => n + x * x, 0) || 1;
      const passes = (o: Beast) => { const c = [o.x - a[0]!, o.y + 1 - a[1]!, o.z - a[2]!], k = clamp(way.reduce((n, x, i) => n + x * c[i]!, 0) / len2, 0, 1); return Math.hypot(...way.map((x, i) => c[i]! - x * k)); };
      let who: Beast | null = null, at: ReturnType<Wildlife["meets"]> = null;
      for (const h of this.herds) for (const o of h.list) if (o.mood !== "dead") {
        const m = this.meets(o, a, way); if (m && (!at || m.t < at.t)) { who = o; at = m; }
        // (one that goes past close by is heard)
        if (!m && !h.hunter && o.mood === "calm" && passes(o) < 3) { if (h.from !== undefined) { if (!((o.held ?? 0) > this.t)) this.ask(o, { k: "scare" }); } else for (const q of h.list) if (q.mood === "calm") this.flee(q, this.you); }
      }
      return who && at ? this.hit(who, at, speed, shot) : null;
    },
    cut: (x, z, yaw, blow) => {
      // the nearest one in front, as far from its side as the weapon reaches; or, with a sweep, every one there
      let who: Beast | null = null, near = blow.reach; const all: Beast[] = [];
      for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead") {
        const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz), S = SPECS[a.kind], gap = d - (S.hull[1] - S.hull[0]) / 2;
        if (gap < blow.reach && Math.abs(this.land.heightAt(x, z) - a.y) < 1.8 && (d < 0.9 || blow.sweep === "round" || Math.abs(turnTo(Math.atan2(-dx, -dz), yaw)) < 1.25)) { all.push(a); if (gap < near) { near = gap; who = a; } }
      }
      if (!who) return null;
      const done: Hit = { harm: 0, down: false };
      for (const o of blow.sweep ? all : [who]) {
        const S = SPECS[o.kind], w = Math.atan2(o.x - x, o.z - z), f = ((blow.push ?? 0) * 7 * 1.5) / Math.max(1.2, S.tough), back: [number, number] = [Math.sin(w) * f, Math.cos(w) * f]; this.stop(o, blow.stun, back);
        let much = blow.harm * (o.mood === "charge" ? blow.set ?? 1 : 1); if (blow.finish && o.hurt + much > S.tough * 0.5) much = Math.max(much, S.tough);
        const left = S.tough - o.hurt, h = o.herd.from === undefined ? this.wound(o, much, false, true) : this.hurtFar(o, much, false, true, blow.stun, undefined, back); done.harm += Math.min(left, much); done.down ||= h; if (h) (done.fell ??= []).push(o.kind);
      }
      return done;
    },
    noticed: () => {
      let best: Noticed | null = null, rank = -Infinity;
      for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead" && a.mood !== "charge") {
        const off = apart(a, this.you); if (off > 45) continue;
        // (one another device keeps does not say what it has heard: with its head up near you, it has heard something)
        const gone = a.mood === "flee", heed = h.from !== undefined && a.state === "look" && !SPECS[a.kind].bold && off < SNEAK.ear ? 0.5 : a.heed ?? 0, r = (gone ? 200 : heed > 0.25 ? 100 + heed * 50 : 0) - off;
        if (r > rank) { rank = r; best = { icon: SPECS[a.kind].icon, name: SPECS[a.kind].name, heed, gone }; }
      }
      return best;
    },
    foes: (x, z, far) => {
      const out: Foe[] = [];
      for (const h of this.herds) for (const a of h.list) if (a.mood !== "dead") {
        const S = SPECS[a.kind], off = Math.hypot(a.x - x, a.z - z) - (S.hull[1] - S.hull[0]) / 2; if (off > far) continue;
        const you = h.from === undefined ? a.at === this.you : this.closest(a) === this.you; // (whom one kept elsewhere is after, it does not say)
        out.push({ x: a.x, z: a.z, off, name: S.name, icon: S.icon, left: Math.max(0, 1 - a.hurt / S.tough), threat: a.mood === "charge" && you });
      }
      return out;
    },
    reel: (x, z, secs) => {
      let who: Beast | null = null, d = 2; for (const h of this.herds) for (const a of h.list) if (a.mood === "charge") { const e = apart(a, { x, z }); if (e < d) { d = e; who = a; } }
      if (!who) return;
      who.leap = who.crouch = undefined; if (who.herd.from !== undefined) { who.stun = secs; this.ask(who, { k: "reel", s: secs }); } else this.stop(who, secs);
    },
  };
  private hit(a: Beast, at: { head: boolean; p: V3; d: V3 }, speed: number, shot: Shot): Hit {
    const S = SPECS[a.kind], chest = !at.head && at.p[2] > (S.hull[0] + S.hull[1]) / 2;
    const deep = Math.min(0.22, S.hull[2]), dart = { p: [at.p[0] + at.d[0] * deep, at.p[1] + at.d[1] * deep, at.p[2] + at.d[2] * deep] as V3, d: at.d }; a.darts.push(dart); a.shafts = (a.shafts ?? 0) + 1;
    const left = SPECS[a.kind].tough - a.hurt, much = Math.min(1.1, speed / FULL) * (at.head ? 2 : chest ? 1.5 : 1) * shot.harm * (at.head || chest ? shot.vital : 1);
    const down = a.herd.from === undefined ? this.wound(a, much, at.head || chest, false) : this.hurtFar(a, much, at.head || chest, false, 0, [...dart.p, ...dart.d]);
    return { down, harm: Math.min(left, much), ...(down ? { fell: [a.kind] } : {}) };
  }
  /** I struck one another device keeps: it is told, and what it will say is shown at once */
  private hurtFar(a: Beast, much: number, clean: boolean, blade: boolean, stun: number, dart?: number[], back?: number[]): boolean {
    const S = SPECS[a.kind]; a.hurt += much; sfx("struck");
    this.ask(a, { k: "hit", n: much, c: clean ? 1 : 0, b: blade ? 1 : 0, s: stun, ...(dart ? { p: dart.map(cm) } : {}), ...(back ? { u: back.map(cm) } : {}) });
    if (a.hurt < S.tough) { buzz(25); this.say(`${S.icon} Hit! ${S.bold ? "Watch what it does" : "It's hurt and slower now: go after it"}`, 2.2); return false; }
    a.mood = "dead"; a.down = 0; a.v = 0; [a.meat, a.hides] = spoils(a.kind); a.mine = true; a.held = this.t + 3;
    a.side = Math.sin(a.yaw) * (this.you.z - a.z) - Math.cos(a.yaw) * (this.you.x - a.x) > 0 ? 1 : -1;
    buzz([20, 40, 40]); this.say(`${S.icon} ${clean ? "A clean shot" : "Down it goes"}! Walk up to the ${S.name}`, 2.4); return true;
  }
  /** hurt by an arrow or a blade: it falls (true), runs, or turns on you */
  private wound(a: Beast, much: number, clean: boolean, blade: boolean, Y = this.you): boolean {
    const S = SPECS[a.kind], me = Y === this.you, say = (t: string, secs: number) => { if (me) this.say(t, secs); }, buz = (v: number | number[]) => { if (me) buzz(v); };
    a.hurt += much; if (me || apart(a, this.you) < 50) sfx("struck");
    if (a.hurt >= S.tough) {
      a.mood = "dead"; a.t = 900; a.down = 0; a.v = 0; a.prey = null; [a.meat, a.hides] = spoils(a.kind); a.mine = true;
      a.side = Math.sin(a.yaw) * (Y.z - a.z) - Math.cos(a.yaw) * (Y.x - a.x) > 0 ? 1 : -1;
      buz([20, 40, 40]); say(`${S.icon} ${clean ? "A clean shot" : "Down it goes"}! Walk up to the ${S.name}`, 2.4);
    } else buz(25);
    for (const o of a.herd.list) if (o.mood !== "dead" && o.mood !== "eat" && (o === a || apart(o, a) < 45)) {
      if (o.state === "lie") o.state = "look";
      const angry = S.bold && apart(o, Y) < 45 && !Y.safe && !this.land.town(Y.x, Y.z) && (a.kind !== "greatwolf" || this.land.iron(Y.x, Y.z) > 0.08) && rnd() < (a.kind === "greatwolf" ? 1 : a.kind === "bear" ? 0.65 : o.hunger > BOLD ? 0.35 : 0.1) + (blade ? 0.3 : 0); // (face to face it fights back more often than it runs)
      if (angry) { o.mood = "charge"; o.at = Y; o.breath = S.wind * 0.6; o.bite = 0; o.prey = null; if (o === a) sfx("growl"); }
      else { this.flee(o, Y); o.t = S.bold ? 14 : 6; if (S.bold) o.hunger = Math.min(o.hunger, BOLD - 0.05); }
    }
    if (a.mood === "eat") { this.flee(a, Y); a.t = 14; }
    if (a.mood === "charge" && !me) this.net.post?.({ k: "comes", to: Y.seat, kind: KINDS.indexOf(a.kind) });
    if (a.mood === "charge") say(`${S.icon} You've made the ${S.name} angry! ${blade ? "Strike" : "Shoot"} again, or get to water`, 2.8);
    else if (a.mood !== "dead") say(`${S.icon} Hit! ${S.bold ? "It runs from you" : "It's hurt and slower now: go after it"}`, 2.2);
    return a.mood === "dead";
  }
  private say: (text: string, secs: number) => void = () => {};

  // ── what you can do ──
  acts(c: PlaceCtx): PlaceAct[] {
    const out: PlaceAct[] = [], Y = { x: c.me.x, z: c.me.z }, any = ["free", "carry", "cart"] as const;
    let near: Beast | null = null, d = 22, dead: Beast | null = null;
    for (const h of this.herds) for (const a of h.list) {
      const e = apart(a, Y);
      if (a.mood === "dead" && (a.meat > 0 || a.hides > 0) && e < 2.6 && !this.herds.some((o) => o.hunter && o.list.some((p) => p.mood === "eat" && apart(p, a) < 5))) dead = a;
      if (h.hunter && a.mood !== "dead" && a.mood !== "eat" && a.mood !== "flee" && e < (a.mood === "charge" ? 40 : d)) { if (!near || a.mood === "charge") near = a; if (a.mood !== "charge") d = e; }
    }
    if (near) {
      const a = near, S = SPECS[a.kind];
      out.push({ id: "wild:shout", icon: "📣", label: "Shout", when: any, go: () => {
        if (this.shoutT > 0) return; this.shoutT = 1.6; sfx("shout");
        if (a.herd.from !== undefined) { this.net.post?.({ k: "shout", to: a.herd.from, id: a.id }); return; } // (how it took it, whoever keeps it says)
        this.shouted(a.kind, this.shout(a.herd, this.you), a.herd.list.length);
      } });
      const food = BAIT.find((k) => (c.bag[k] ?? 0) >= 1);
      if (food) out.push({ id: "wild:feed", icon: c.icon(food), label: "Throw food", when: any, go: () => {
        if (!c.take(food, 1)) return; c.sound("cast");
        const o = [...a.herd.list].filter((q) => q.mood !== "eat" && q.mood !== "dead").sort((p, q) => (q.mood === "charge" ? 1 : 0) - (p.mood === "charge" ? 1 : 0) || apart(p, Y) - apart(q, Y))[0]; if (!o) return;
        o.mood = "eat"; o.t = 14; o.prey = null; if (o.herd.from !== undefined) this.ask(o, { k: "feed" }); c.say(`${S.icon} It stops for the ${food === "Wild meat" ? "meat" : "fish"}. Now's your chance`, 2.4);
      } });
    }
    if (dead?.mine) {
      const a = dead, S = SPECS[a.kind];
      out.unshift({ id: "wild:dress", icon: S.icon, label: `Dress the ${a.kind === "greatwolf" ? "wolf" : S.name}`, go: () => {
        const got: string[] = [], n = Math.max(a.darts.length, a.shafts ?? 0); let worth = 0;
        for (const [k, m] of [["Wild meat", a.meat], [a.kind === "greatwolf" ? PELT : "Hide", a.hides]] as const) if (m) { c.give(k, m); got.push(`+${m} ${c.icon(k)} ${k.toLowerCase()}`); worth += m * priceOf(k); }
        if (a.kind === "stag") { c.give("Antler", 1); got.push(`+1 ${c.icon("Antler")} antler`); worth += priceOf("Antler"); }
        if (n) { c.give(ARROW, n); got.push(`+${n} ${c.icon(ARROW)}`); }
        this.take(a); buzz([15, 30, 15]); c.sound("rustle"); c.say(`${got.join(" · ")} (worth ${worth} 🪙${a.meat ? ", more cooked" : ""})`, 3);
      } });
    } else if (dead) { const a = dead; out.push({ id: "wild:meat", icon: "🥩", label: "Take the meat", go: () => { const n = a.meat; a.meat = 0; a.t = Math.min(a.t, 20); if (a.herd.from !== undefined) this.ask(a, { k: "meat" }); c.give("Wild meat", n); c.sound("rustle"); c.say(`🥩 ${n} wild meat, worth ${n * priceOf("Wild meat")} 🪙. The hunters won't miss it`, 2.6); } }); }
    return out;
  }
}
