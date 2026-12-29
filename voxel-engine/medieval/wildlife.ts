/**
 * The realm's wild animals, going about their lives: each kind of country has its own (ecology.ts `FEEDS`): deer, boar, hares and foxes in
 * the lowlands, grouse in the big woods, elk and geese in the bogs, reindeer, goats, ptarmigan and white foxes on the heights, beavers and
 * otters by fresh water, seals on the beaches; and now and then something that hunts them. Wolves, bears and lynxes are the only danger in the land. They are not
 * common, they keep away from town, and what they want is deer: how hungry one is decides whether it hunts, and
 * whether it also looks at you. A fed one leaves you be; a starving one will charge.
 *
 * They live off the land and off one another (ecology.ts: what each kind eats, and how many of each a stretch of country has).
 * Every one gets hungry and thirsty. Grazers graze, look for the plants they like (which are gone then, and grow back in a day)
 * and go down to the nearest fresh water together; bears pick berries and stand in the shallows for fish; hunters take what they
 * can catch, and what somebody else left lying, your kill too. Ravens gather over anything dead (`act`, `needs`).
 *
 * Foxes stalk hares and birds, and run from you. Otters, beavers and seals swim (`Spec.swims`): the water is where they feed and where they
 * flee to, but seals come ashore when the orcas are about (game/sealife.ts tells: `orcasAt`). Grouse and geese fly up (`Spec.flies`).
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
import { BEAST_ROOM, child, drawBeast, mm, moveBeast, put, rx, ry, rz, standing, type BeastPose, type Frame } from "../island/chain/beasts";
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
import { ravenParts, wildBeasts, type WildKind } from "./beasts";
import { EATS, Ecology, HEADS, HUNTERS, WATERSIDE, likes, suits, type Country, type Headed, type Hunter, type Lot } from "./ecology";
import { coatFor, rootOf, wingOf, type Newcomer } from "./fauna";
import { WATER_Y } from "../island/chain/kit";
import type { Plant } from "./land";

type Kind = WildKind | "goat";
type Spec = {
  name: string; icon: string;
  /** how fast it walks, and runs (m/s); for how long it can run (s) before it must stop */
  walk: number; run: number; wind: number;
  /** room it keeps from others (m), and how much meat a hunter leaves of it */
  room: number; meat: number;
  /** how far off it bolts from you, against a deer (1) */
  shy?: number;
  /** what you get when you shoot it yourself: meat, hides; how much it takes (1: a fully drawn arrow in the flank; half as much again in the chest, twice in the head) */
  game: readonly [meat: number, hides: number]; tough: number;
  /** its body standing, for arrows: from the tail to the chest (z), half its width, from the belly to the back (y); its neck and head: z, z, y, y */
  hull: readonly [number, number, number, number, number]; head: readonly [number, number, number, number];
  /** a hunter: how bold it is with people when starving (chance a second to charge), how it takes a shout (0..1), how near it lets you come fed */
  bold?: number; nerve?: number; guard?: number; many?: string;
  /** it hunts small things, and is afraid of you */
  sly?: boolean;
  /** it swims, in which water, how fast (m/s) and how deep its feet hang there (m); it flies up when it is frightened */
  swims?: { in: "fresh" | "salt" | "any"; v: number; deep: number }; flies?: boolean;
  /** what else you get of one */
  gives?: readonly [string, number];
};
const SPECS: Record<Kind, Spec> = {
  stag: { name: "stag", icon: "🦌", walk: 1.1, run: 8.0, wind: 14, room: 2.2, meat: 3, game: [5, 1], tough: 1.5, hull: [-0.6, 0.6, 0.24, 0.6, 1.24], head: [0.4, 1.0, 1.0, 1.75] },
  hind: { name: "hind", icon: "🦌", walk: 1.0, run: 7.5, wind: 14, room: 1.8, meat: 2, game: [4, 1], tough: 1.3, hull: [-0.54, 0.52, 0.21, 0.55, 1.1], head: [0.36, 0.9, 0.9, 1.55] },
  boar: { name: "boar", icon: "🐗", walk: 0.9, run: 6.2, wind: 12, room: 1.4, meat: 2, game: [4, 1], tough: 1.8, hull: [-0.5, 0.44, 0.25, 0.28, 0.86], head: [0.44, 0.88, 0.36, 0.76] },
  goat: { name: "mountain goat", icon: "🐐", walk: 0.7, run: 6.6, wind: 16, room: 1.1, meat: 1, game: [2, 1], tough: 0.9, hull: [-0.35, 0.3, 0.16, 0.32, 0.7], head: [0.22, 0.6, 0.55, 1.0] },
  hare: { name: "hare", icon: "🐇", walk: 0.8, run: 9.2, wind: 9, room: 0.5, meat: 0, shy: 0.55, game: [1, 0], tough: 0.5, hull: [-0.22, 0.17, 0.1, 0.08, 0.3], head: [0.12, 0.28, 0.2, 0.48] },
  wolf: { name: "wolf", many: "wolves", icon: "🐺", walk: 1.5, run: 8.6, wind: 22, room: 1.6, meat: 0, bold: 0.4, nerve: 0.3, guard: 4, game: [0, 1], tough: 1.5, hull: [-0.45, 0.4, 0.18, 0.45, 0.84], head: [0.34, 0.85, 0.65, 1.05] },
  bear: { name: "bear", icon: "🐻", walk: 1.2, run: 8.1, wind: 20, room: 3, meat: 0, bold: 0.45, nerve: 0.6, guard: 8, game: [0, 2], tough: 4, hull: [-0.74, 0.62, 0.37, 0.4, 1.2], head: [0.58, 1.12, 0.65, 1.1] },
  lion: { name: "lynx", many: "lynxes", icon: "🐆", walk: 1.3, run: 10.4, wind: 11, room: 2, meat: 0, bold: 0.32, nerve: 0.4, guard: 6, game: [0, 1], tough: 1.7, hull: [-0.43, 0.4, 0.16, 0.42, 0.79], head: [0.34, 0.7, 0.64, 0.94] },
  greatwolf: { name: "great wolf", many: "great wolves", icon: "🐺", walk: 1.6, run: 9.2, wind: 30, room: 2.6, meat: 0, bold: 0.8, nerve: 0.8, guard: 16, game: [0, 1], tough: 5, hull: [-0.72, 0.62, 0.3, 0.75, 1.4], head: [0.6, 1.3, 0.95, 1.6] },
  fox: { name: "fox", icon: "🦊", walk: 1.1, run: 8.4, wind: 12, room: 1, meat: 0, sly: true, shy: 0.9, game: [0, 1], tough: 0.8, hull: [-0.27, 0.22, 0.1, 0.22, 0.46], head: [0.2, 0.46, 0.36, 0.64] },
  otter: { name: "otter", icon: "🦦", walk: 0.9, run: 4.6, wind: 9, room: 0.7, meat: 0, shy: 0.7, swims: { in: "fresh", v: 2.6, deep: 0.2 }, game: [0, 1], tough: 0.7, hull: [-0.3, 0.26, 0.1, 0.06, 0.28], head: [0.24, 0.45, 0.16, 0.36] },
  beaver: { name: "beaver", icon: "🦫", walk: 0.6, run: 3, wind: 8, room: 0.8, meat: 1, shy: 0.8, swims: { in: "fresh", v: 2, deep: 0.26 }, game: [1, 1], tough: 1, hull: [-0.3, 0.22, 0.17, 0.05, 0.4], head: [0.2, 0.42, 0.18, 0.4] },
  seal: { name: "seal", icon: "🦭", walk: 0.45, run: 1.9, wind: 20, room: 1.9, meat: 3, shy: 0.75, swims: { in: "salt", v: 4.2, deep: 0.42 }, game: [3, 1], tough: 1.6, hull: [-0.8, 0.55, 0.27, 0.04, 0.5], head: [0.5, 0.86, 0.26, 0.6] },
  elk: { name: "elk", icon: "🫎", walk: 1.2, run: 7.8, wind: 18, room: 3, meat: 4, shy: 0.9, game: [7, 2], tough: 2.6, hull: [-0.78, 0.66, 0.3, 0.95, 1.72], head: [0.7, 1.5, 1.35, 2.05] },
  reindeer: { name: "reindeer", icon: "🦌", walk: 1.1, run: 8, wind: 20, room: 1.9, meat: 2, game: [4, 1], tough: 1.3, hull: [-0.55, 0.48, 0.23, 0.52, 1.02], head: [0.5, 1.05, 0.9, 1.4], gives: ["Antler", 1] },
  grouse: { name: "grouse", icon: "🐦", walk: 0.5, run: 10, wind: 7, room: 0.6, meat: 0, shy: 0.6, flies: true, game: [1, 0], tough: 0.35, hull: [-0.25, 0.18, 0.12, 0.1, 0.36], head: [0.1, 0.3, 0.3, 0.52], gives: ["Down", 2] },
  goose: { name: "goose", many: "geese", icon: "🪿", walk: 0.6, run: 11, wind: 9, room: 0.8, meat: 1, shy: 0.8, flies: true, swims: { in: "any", v: 0.9, deep: 0.24 }, game: [2, 0], tough: 0.5, hull: [-0.34, 0.22, 0.15, 0.16, 0.5], head: [0.16, 0.42, 0.4, 0.86], gives: ["Down", 4] },
};
/** which of the land's lots a kind is counted with */
const lotOf = (k: Kind): Lot => (k === "stag" || k === "hind" ? "deer" : k);
/** how much of a hunter's hunger a kill stills, by kind (all of it, if not said) */
const MEAL: Partial<Record<Kind, number>> = { hare: 0.4, goat: 0.8, grouse: 0.3, goose: 0.4, beaver: 0.7 };
/** how many of a kind go together: at least, and up to so many more */
const GROUPS: Record<Newcomer, readonly [number, number]> = { fox: [1, 1], otter: [1, 2], beaver: [2, 2], seal: [3, 5], elk: [1, 3], reindeer: [4, 5], grouse: [2, 4], goose: [4, 5] };
/** how many lots at most are about at once: of the small ones, of those by the water, of foxes (the big grazers: `Turn.herds`) */
const SMALL = 3, WATERY = 3, FOXES = 1;
const sortOf = (k: Lot) => (k === "hare" || k === "grouse" ? "small" : k === "fox" ? "fox" : WATERSIDE[k] || k === "goose" ? "water" : "big");
/** how far off the orcas put seals ashore (m), and how high a bird flies up (m) */
const ORCAS = 70, UP = 7;
/** thirstier than this one goes to drink, and the herd with it; how long from full to parched (s), and for a grazer from full to empty; how far off it knows of water (m) */
const DRY = 0.55, PARCHED = 480, EMPTY = 280, KNOWS = 190;
/** an eaten plant is back after so many days (ecology.ts counts the days) */
const BACK = 1;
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
/** how the living is where you are (Ecology.tell) */
let roundHere: () => string = () => "";
const turnNow = () => YEAR[seasonOf(sky.season).id];
/** ... as the weather panel tells it (game/layout.ts `hunting`) */
export const huntingNow = () => { const { icon, name, sub } = turnNow(), here = roundHere(); return { icon, name, sub: here ? `${sub}. ${here}` : sub }; };
/** what you get of one: a grazer is fatter or leaner with the year, and never less than a piece */
const spoils = (kind: Kind): [number, number] => { const [m, h] = SPECS[kind].game, y = turnNow(); return SPECS[kind].bold ? [m, h] : [m && Math.max(1, m + y.meat), h && h + y.hides]; };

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
  /** how thirsty it is (0..1); what it is about besides grazing; its meal is a small one: some of its hunger stays; there is grass where it grazes (0..1) */
  thirst: number; act?: Act; light?: number; turf?: number;
  /** gathering itself to bite: how long yet (s; none: not); how far into its spring (s; none: not); thrown back this fast (m/s) */
  crouch?: number; leap?: number; back?: [number, number];
  /** how much it has heard of somebody creeping up (0..1: at 1 it bolts) */
  heed?: number;
  /** who it is after, charging; and (a great wolf) is it waiting for its turn, going round them this way */
  at?: Person; waits?: 1 | -1;
  /** one another device keeps: where it was last heard to be (x, z, yaw) and how long ago; and till when what I did to it stands, whatever is heard */
  goal?: number[]; heard?: number; held?: number;
  /** how high it flies (m); where it last had dry land under it; how deep it has dived (m) */
  fly?: number; shore?: [number, number]; dive?: number;
  /** how many arrows are in it, by whoever shot them */
  shafts?: number;
};
/** an errand of its own: where it goes to, which way it faces there, since when it is at it (`on`), till when it tries */
type Act = { do: "drink" | "browse" | "fish" | "carrion"; x: number; z: number; yaw: number; on?: boolean; until: number; plant?: Plant; dead?: Beast };
/** somebody the animals mind: you, or a friend online */
type Person = { seat: number; x: number; y: number; z: number; v: number; safe: boolean; riding: boolean; low?: boolean; /** the share of their steps' sound that gets out (a quiet cloak: game/arms.ts) */ hush?: number };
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
  /** what the water at a place is; what country it is; the low plants round it; how thick the grass is (0..1). (Without them, in tests: bare land) */
  salt?(x: number, z: number): boolean; biome?: Country["biome"]; plants?(x: number, z: number, r: number): Plant[]; turf?(x: number, z: number): number;
};
type V3 = [number, number, number];
/** the speed of an arrow from a full draw (m/s: farm/viewer.ts); how much bigger a mark an animal is than its body, for thumbs (m) */
const FULL = 60, KIND = 0.12;
/** (online) what goes over the line as a number: its kind, how it stands, its mood; how often (s), and how often all of them; how near a friend must be to be told (m) */
const KINDS: Kind[] = ["stag", "hind", "boar", "goat", "wolf", "bear", "lion", "hare", "greatwolf", "fox", "otter", "beaver", "seal", "elk", "reindeer", "grouse", "goose"], STATES = ["graze", "walk", "look", "lie"] as const, MOODS: Mood[] = ["calm", "flee", "stalk", "chase", "charge", "eat", "dead"];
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
  /** how the country is doing: what grows, who lives there, what is in the water */
  readonly ecology: Ecology;
  constructor(private land: Land) {
    wildBeasts(); this.ecology = new Ecology({ heightAt: land.heightAt, biome: land.biome ?? (() => "meadow"), salt: land.salt ?? (() => false) });
    roundHere = () => this.ecology.tell(this.you.x, this.you.z);
  }
  save() { this.ecology.save(); }

  /** every animal about (for the tests) */
  /** the herds and the hunters to be seen from a place, nearest first */
  about(o: { x: number; z: number }) {
    return this.herds.map((h) => ({ h, l: h.list.filter((a) => a.mood !== "dead") })).filter(({ l }) => l.length).map(({ l }) => { const a = l[0]!, S = SPECS[a.kind]; return { icon: S.icon, name: l.length > 1 ? `${l.length} ${a.kind === "stag" || a.kind === "hind" ? "deer" : S.many ?? (a.kind === "boar" ? "boar" : `${S.name}s`)}` : `A ${S.name}`, sub: "", x: a.x, z: a.z, d: Math.hypot(a.x - o.x, a.z - o.z) }; }).sort((a, b) => a.d - b.d).slice(0, 4);
  }
  get all() { return this.herds.flatMap((h) => h.list); }
  /** ground an animal can stand on */
  private ok(x: number, z: number, kind?: Kind) {
    if (kind === "greatwolf" && this.land.iron(x, z) <= 0.12) return false;
    const h = this.land.heightAt(x, z), W = kind && SPECS[kind].swims; if (this.land.town(x, z)) return false;
    if (W && h < 0.15) return h > -7 && (W.in === "any" || h > WATER_Y || !!this.land.salt?.(x, z) === (W.in === "salt"));
    return h > 0.15 && this.land.steep(x, z) < 1.05 && (!W || W.in === "any" || h < 4); // (what lives by the water stays by it)
  }
  /** where the feet of one are that stands or swims here: on the ground, or hanging in the water */
  private under(a: { x: number; z: number; kind: Kind; dive?: number }) { const h = this.land.heightAt(a.x, a.z), W = SPECS[a.kind].swims; return W ? Math.max(h, WATER_Y - W.deep - (a.dive ?? 0)) : h; }
  private wet(a: { x: number; z: number; kind: Kind }) { const W = SPECS[a.kind].swims; return !!W && this.land.heightAt(a.x, a.z) < WATER_Y - W.deep * 0.6; }
  /** the orcas (of whoever's device sees them: game/sealife.ts) */
  private orca = { x: 0, z: 0, t: -99 };
  orcasAt(x: number, z: number) { this.orca = { x, z, t: this.t }; }
  private hunted(a: { x: number; z: number }, far = ORCAS) { return this.t - this.orca.t < 3 && apart(a, this.orca) < far; }
  /** the seals out in the water near a place, for the orcas */
  swimmers(x: number, z: number, r: number) { return this.herds.flatMap((h) => (h.from === undefined && h.list[0]!.kind === "seal" ? h.list.filter((a) => a.mood !== "dead" && this.wet(a) && Math.hypot(a.x - x, a.z - z) < r) : [])); }
  /** an orca got one */
  seized(id: number) { for (const h of this.herds) if (h.from === undefined) { const a = h.list.find((o) => o.id === id); if (a) { this.died(a, 0.4); h.list = h.list.filter((o) => o !== a); this.net.post?.({ k: "gone", id }); } } this.herds = this.herds.filter((h) => h.list.length > 0); }

  /** ... or can get over: a narrow strip of wet or steep ground, with good ground on its far side (`way`: where it heads) */
  private over(a: { x: number; z: number; kind?: Kind }, x: number, z: number, way: number) {
    if (a.kind === "greatwolf" || this.land.heightAt(x, z) < -0.5 || this.land.town(x, z) || this.land.steep(x, z) > 1.7) return false;
    return !this.ok(a.x, a.z) || this.ok(x + Math.sin(way) * 1.2, z + Math.cos(way) * 1.2) || this.ok(x + Math.sin(way) * 2.4, z + Math.cos(way) * 2.4);
  }

  // ── who is about ──
  /** a new herd, somewhere at (x, z) */
  add(kind: Lot, x: number, z: number, hunger = turnNow().hunger[0] + rnd() * (turnNow().hunger[1] - turnNow().hunger[0]), most = 99): Herd {
    const kinds: Kind[] = kind === "deer" ? [...Array<Kind>(turnNow().stags).fill("stag"), ...Array<Kind>(2 + Math.floor(rnd() * 4)).fill("hind")] : kind === "boar" ? Array<Kind>(2 + Math.floor(rnd() * 3)).fill("boar") : kind === "goat" ? Array<Kind>(3 + Math.floor(rnd() * 3)).fill("goat") : kind === "hare" ? Array<Kind>(1 + Math.floor(rnd() * 3)).fill("hare")
      : kind === "greatwolf" ? Array<Kind>(3 + turnNow().pack).fill(kind) // (one of each look: greatwolf.ts, by its number)
      : kind === "wolf" ? Array<Kind>(2 + turnNow().pack + Math.floor(rnd() * 2)).fill("wolf") : kind in GROUPS ? Array<Kind>(GROUPS[kind as Newcomer][0] + Math.floor(rnd() * (GROUPS[kind as Newcomer][1] + 1))).fill(kind as Kind) : [kind as Kind];
    if (kinds.length > most) kinds.length = Math.max(1, Math.floor(most));
    const herd: Herd = { id: this.ids++, x, z, hunter: !!SPECS[kinds[0]!].bold, list: [], told: false, seenT: 0 };
    const cold = this.land.heightAt(x, z) > 45 || this.land.biome?.(x, z) === "snow";
    kinds.forEach((k, i) => {
      let X = x, Z = z; for (let q = 0; q < 8; q++) { const a = rnd() * TAU, r = i ? 2 + rnd() * 9 : 0; X = x + Math.cos(a) * r; Z = z + Math.sin(a) * r; if (this.ok(X, Z, k)) break; }
      const id = this.ids++;
      herd.list.push({ id, kind: k, state: "graze", ph: rnd() * 6, coat: k in GROUPS ? coatFor(k as Newcomer, i, cold, sky.season > 2.5 || sky.season < 0.3) : id, x: X, y: this.land.heightAt(X, Z), z: Z, yaw: rnd() * TAU, v: 0, tx: X, tz: Z, herd, mood: "calm", t: rnd() * 8, think: rnd(), breath: SPECS[k].wind, hunger: herd.hunter ? hunger : rnd() * 0.7, thirst: rnd() * 0.5, prey: null, bite: 0, meat: 0, hurt: 0, stun: 0, darts: [], hides: 0, mine: false, down: 0, side: 1 });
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
  private turn = false;
  /** a bank or a beach somewhere round a place, out of sight: dry land with the water beside it; and is that the sea */
  private shoreline(ex: number, ez: number): [number, number, boolean] | null {
    for (let k = 0; k < 4; k++) {
      const a = rnd() * TAU, s = Math.sin(a), c = Math.cos(a); let was = this.land.heightAt(ex + s * NEAR, ez + c * NEAR) < -0.3;
      for (let r = NEAR + 9; r < FAR; r += 9) {
        const x = ex + s * r, z = ez + c * r, now = this.land.heightAt(x, z) < -0.3; if (now === was) continue; was = now;
        const e = this.edge(x, z, now ? a : a + Math.PI); if (!e) break;
        if (this.herds.every((h) => Math.hypot(h.x - e.x, h.z - e.z) > 45) && this.folk.every((p) => Math.hypot(p.x - e.x, p.z - e.z) >= NEAR * 0.8)) return [e.x, e.z, !!this.land.salt?.(e.x + Math.sin(e.yaw) * 5, e.z + Math.cos(e.yaw) * 5)];
      }
    }
    return null;
  }
  private stock(ex: number, ez: number) {
    const e = { x: ex, z: ez }, Y = turnNow();
    const near = (a: Beast, r: number) => this.folk.some((p) => apart(a, p) < r);
    this.herds = this.herds.filter((h) => { if (h.from === undefined) h.list = h.list.filter((a) => {
      if (near(a, GONE) && !(a.mood === "dead" && a.t <= 0 && (!near(a, 40) || (a.meat <= 0 && a.hides <= 0)))) return true;
      if (a.mood === "dead") this.ecology.fed(a.x, a.z); // (what is left of it goes back into the ground)
      return false;
    }); return h.list.length > 0; });
    const about = this.herds.filter((h) => h.list.some((a) => apart(a, e) < GONE)); // (those a friend has round them are not yours)
    const place = (): [number, number] | null => {
      for (let k = 0; k < 6; k++) { const a = rnd() * TAU, r = NEAR + rnd() * (FAR - NEAR), x = ex + Math.cos(a) * r, z = ez + Math.sin(a) * r; if (this.ok(x, z) && this.ok(x + 6, z) && this.ok(x - 6, z) && this.herds.every((h) => Math.hypot(h.x - x, h.z - z) > 60) && this.folk.every((p) => Math.hypot(p.x - x, p.z - z) >= NEAR)) return [x, z]; }
      return null;
    };
    // as many as live in the country round you (ecology.ts) and are not about already: what is shot is missed until it has bred again
    const alive = about.filter((h) => !h.hunter && h.list.some((a) => a.mood !== "dead")), lots = { big: 0, small: 0, water: 0, fox: 0 }, room = { big: Y.herds, small: SMALL, water: WATERY, fox: FOXES };
    for (const h of alive) lots[sortOf(lotOf(h.list[0]!.kind))]++;
    if (alive.length < Y.herds + SMALL + WATERY + FOXES) {
      const country = this.ecology.round(ex, ez, GONE), left = {} as Record<Headed, number>;
      for (const k of HEADS) left[k] = country.reduce((n, s) => n + s.herd[k], 0) - alive.reduce((n, o) => n + o.list.filter((a) => a.mood !== "dead" && lotOf(a.kind) === k).length, 0);
      // (turn about: once by the water's edge, once on the land)
      const edge = (this.turn = !this.turn) && lots.water < room.water ? this.shoreline(ex, ez) : null, p = edge ?? place();
      if (p) {
        const h = this.land.heightAt(p[0], p[1]), biome = this.land.biome?.(p[0], p[1]) ?? "meadow", salt = !!edge && edge[2];
        const w = HEADS.map((k) => {
          const by = WATERSIDE[k]; if (left[k] < 0.8 || lots[sortOf(k)] >= room[sortOf(k)] || (by && (!edge || (by === "salt") !== salt)) || (edge && !by && k !== "goose")) return 0;
          return Math.min(6, left[k]) * (by || edge ? (k === "goose" ? 0.6 : 1.5) : suits(k, biome) + (k === "goat" && h > Y.heights ? 2 : 0)) * (k === "boar" ? Y.boar / 0.45 : k === "hare" || k === "grouse" ? 0.6 : 1);
        });
        let r = rnd() * w.reduce((a, b) => a + b, 0); const i = r > 0 ? w.findIndex((v) => (r -= v) <= 0) : -1, kind = HEADS[i]; if (kind) this.add(kind, p[0], p[1], undefined, Math.round(left[kind]));
      }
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
      const packs = this.ecology.by(ex, ez).pack; // (fewer come where there is little for them, or where they were shot)
      if (!about.some((h) => h.hunter) && rnd() < (night ? 0.26 : 0.15) * Y.rare * Math.min(1.3, (packs.wolf + packs.bear + packs.lion) / 3.2)) {
        const p = place(); if (p && ![0, 1, 2, 3].some((k) => this.land.town(p[0] + [90, -90, 0, 0][k]!, p[1] + [0, 0, 90, -90][k]!))) {
          const h = this.land.heightAt(p[0], p[1]), here = this.ecology.by(p[0], p[1]).pack, w = HUNTERS.map((k, i) => (k === "bear" && !Y.bears ? 0 : (h > 26 ? [0.2, 0.2, 0.6] : [0.6, 0.3, 0.1])[i]! * (here[k] + 0.05)));
          let r = rnd() * w.reduce((a, b) => a + b, 0); const kind: Hunter = HUNTERS[w.findIndex((v) => (r -= v) <= 0)] ?? "wolf", [lo, hi] = Y.hunger;
          this.add(kind, p[0], p[1], lo + (hi - lo) * clamp(rnd() * 0.7 + this.ecology.lean(p[0], p[1], kind) * 0.6 - 0.05, 0, 1)); // (where the game is gone they come hungry)
        }
      }
    }
  }

  // ── what one does ──
  private go(a: Beast, x: number, z: number) { a.tx = x; a.tz = z; }
  private calm(a: Beast, secs = 3 + rnd() * 6) { a.mood = "calm"; a.state = "look"; a.t = secs; a.prey = null; a.tx = a.x; a.tz = a.z; }
  private flee(a: Beast, from: { x: number; z: number }) {
    const d = apart(a, from) || 1, w = (rnd() - 0.5) * 0.7, dx = (a.x - from.x) / d, dz = (a.z - from.z) / d;
        a.mood = "flee"; a.t = 3 + rnd() * 2; a.prey = null; a.heed = 0; a.dive = 0;
    // (what swims makes for the water; and out of it, if that is where the danger is)
    const W = SPECS[a.kind].swims; if (W && !SPECS[a.kind].flies) {
      const out = from === this.orca; if (out && a.shore) { this.go(a, a.shore[0], a.shore[1]); a.t = 9; return; }
      let best: [number, number] | null = null, most = -1e9; for (let k = 0; k < 12; k++) for (const r of [5, 11, 18]) { const q = (k / 12) * TAU, X = a.x + Math.sin(q) * r, Z = a.z + Math.cos(q) * r; if (!this.ok(X, Z, a.kind) || !this.wet({ x: X, z: Z, kind: a.kind })) continue; const v = Math.hypot(X - from.x, Z - from.z) - r * 0.8; if (v > most) { most = v; best = [X, Z]; } }
      if (best && !this.hunted(a)) { this.go(a, best[0], best[1]); a.t = 7 + rnd() * 5; return; }
    }
    for (const s of [w, w + 0.8, w - 0.8, w + 1.6, w - 1.6]) { const far = SPECS[a.kind].flies ? 60 : 34, X = a.x + (dx * Math.cos(s) - dz * Math.sin(s)) * far, Z = a.z + (dx * Math.sin(s) + dz * Math.cos(s)) * far; if (this.ok(X, Z, a.kind) || s === w - 1.6) { this.go(a, X, Z); if (this.ok(X, Z, a.kind)) break; } }
  }
  /** does somebody make a grazer bolt? Creeping up on one is heard bit by bit: it lifts its head first, and calms down if you keep still */
  private hears(a: Beast, p: Person): boolean {
    const off = apart(a, p) / (SPECS[a.kind].shy ?? 1), hush = p.riding ? 1 : p.hush ?? 1; if (!p.low) return off < (1 + hush) / 2 * (p.v > 5 ? BOLTS.run : p.v > 0.6 ? BOLTS.walk : BOLTS.stand);
    const back = Math.abs(turnTo(Math.atan2(p.x - a.x, p.z - a.z), a.yaw)) > 1.9 ? SNEAK.behind : 1, moves = p.v > 0.35, ear = SNEAK.ear * back * (1 + hush) / 2;
    if (off < (moves ? BOLTS.creep : BOLTS.crouch) * back) return true;
    if (a.mood !== "calm" || !moves || off > ear) return false;
    const e = off / ear; a.heed = Math.min(1, (a.heed ?? 0) + (SNEAK.near + (SNEAK.far - SNEAK.near) * e) * p.v * hush * THINK + SNEAK.forget * THINK);
    if (a.heed > 0.25 + SNEAK.forget * THINK && a.state !== "lie") { a.state = "look"; a.t = Math.max(a.t, 1.6); a.tx = a.x; a.tz = a.z; }
    return a.heed >= 1;
  }
  /** once in a while (4 times a second): what now? */
  private mind(a: Beast, c: ExtraCtx) {
    const S = SPECS[a.kind], Y = a.mood === "charge" && a.at && this.folk.includes(a.at) ? a.at : this.closest(a), off = apart(a, Y), night = sky.hour < 5.5 || sky.hour > 20.5;
    if (!S.bold) {
      a.heed = Math.max(0, (a.heed ?? 0) - SNEAK.forget * THINK);
      let threat: { x: number; z: number } | null = this.folk.find((p) => this.hears(a, p)) ?? null;
      for (const h of this.herds) if (h.hunter) { for (const p of h.list) if (apart(a, p) < (p.mood === "chase" ? 38 : p.mood === "eat" || p.hunger < HUNTS ? 10 : p.mood === "stalk" ? 12 : 17)) threat = p; }
        else if (h.list[0]?.kind === "fox" && EATS.fox.prey!.includes(lotOf(a.kind) as Headed)) for (const p of h.list) if (p.mood !== "dead" && apart(a, p) < (p.mood === "chase" ? 16 : p.mood === "stalk" ? 5 : 8)) threat = p;
      if (a.kind === "seal" && !threat && this.wet(a) && this.hunted(a)) threat = this.orca;
      // (one starts, and the rest go with it)
      if (threat) { if (a.mood !== "flee" || a.t < 1) this.flee(a, threat); for (const o of a.herd.list) if (o.mood === "calm" && apart(o, a) < 24) this.flee(o, threat); return; }
      if (a.mood === "flee" && (a.t <= 0 || Math.hypot(a.tx - a.x, a.tz - a.z) < 3)) this.calm(a);
      if (!S.sly || a.mood === "flee" || a.mood === "eat") return;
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
    if (S.bold && !great && !Y.safe && !this.land.town(Y.x, Y.z)) {
      // hungry, it dares more the nearer you are and the hungrier it is; by night more again. Fed, it only guards its ground
      const want = a.hunger > BOLD ? S.bold * ((a.hunger - BOLD) / (1 - BOLD) + 0.35) * clamp(1.5 - (off * (Y.low ? SNEAK.unseen : 1) / (0.6 + 0.4 * (Y.hush ?? 1))) / (night ? 44 : 34), 0, 1) * (night ? 1.5 : 1) : 0;
      if (rnd() < want * 0.25 || (off * (Y.low ? SNEAK.unseen : 1) / (0.6 + 0.4 * (Y.hush ?? 1)) < S.guard! && rnd() < (a.kind === "bear" ? 0.1 : 0.03) + a.hunger * 0.1)) {
        for (const o of a.herd.list) if (o === a || (o.hunger > BOLD && apart(o, a) < 30 && o.mood !== "eat")) { o.mood = "charge"; o.at = Y; o.breath = SPECS[o.kind].wind * 0.5; o.bite = 0; }
        this.coming(a, Y, off); return;
      }
      if (a.hunger < BOLD && off < 9 && Y.v > 3) { this.flee(a, Y); return; } // (fed and startled)
    }
    if (a.mood === "chase" || a.mood === "stalk") {
      const p = a.prey; if (!p || p.mood === "dead" || apart(a, p) > 130 || a.breath <= 0) { this.calm(a, 7); if (a.breath <= 0) a.breath = 0; return; }
      if (a.mood === "stalk" && (apart(a, p) < (S.sly ? 7 : 13) || p.mood === "flee")) { a.mood = "chase"; a.breath = S.wind; }
      const lead = a.mood === "chase" ? clamp(apart(a, p) / 14, 0, 1) : 0; this.go(a, p.x + Math.sin(p.yaw) * p.v * lead, p.z + Math.cos(p.yaw) * p.v * lead); return;
    }
    if (a.act?.on) return; // (it finishes its drink first)
    const lot = lotOf(a.kind) as Hunter, wants = EATS[lot].prey ?? [];
    if (a.hunger > HUNTS && a.breath > S.wind * 0.8 && rnd() < (lot === "bear" ? 0.03 : 0.12)) {
      // the one that is easiest to catch: near, slow, and to its liking
      let best: Beast | null = null, d = 150;
      for (const h of this.herds) if (!h.hunter && h.from === undefined && wants.includes(lotOf(h.list[0]!.kind) as Headed)) for (const p of h.list) if (p.mood !== "dead" && !p.fly && !(p.y < -0.2)) { const e = apart(a, p) + SPECS[p.kind].run * 4 + (p.id % 5) * 5 + wants.indexOf(lotOf(p.kind) as Headed) * 14 - 4; if (e < d) { d = e; best = p; } }
      if (best) for (const o of a.herd.list) if (o.mood === "calm") { o.prey = best; o.mood = "stalk"; }
    }
  }
  // ── what it lives on ──
  /** fresh water near a place, and which way it lies: looked for once in each 40 m of the land, a little at a time (null: there is none; undefined: not known yet) */
  private springs = new Map<string, { x: number; z: number; yaw: number } | null>(); private seeks = new Map<string, { x: number; z: number; r: number; k: number }>();
  private water(x: number, z: number) {
    const key = `${Math.floor(x / 40)}:${Math.floor(z / 40)}`, w = this.springs.get(key);
    if (w === undefined && !this.seeks.has(key)) this.seeks.set(key, { x, z, r: 5, k: 0 });
    return w;
  }
  /** look on, at so many places: outwards ring by ring from where it was asked for */
  private seek(places = 10) {
    for (const [key, s] of this.seeks) {
      for (; places > 0; places--) {
        const n = s.r < 40 ? 10 : 18, q = ((s.k + (s.r % 2) / 2) / n) * TAU, X = s.x + Math.sin(q) * s.r, Z = s.z + Math.cos(q) * s.r; let w: ReturnType<Wildlife["edge"]> = null;
        if (this.land.heightAt(X, Z) < -0.05 && !this.land.salt?.(X, Z)) { const p = this.edge(X, Z, q); if (p && Math.hypot(p.x - X, p.z - Z) < 9 && this.clear(s, p.x, p.z)) w = p; }
        if (++s.k >= n) { s.k = 0; s.r += s.r < 60 ? 7 : 12; }
        if (w || s.r > KNOWS) { if (this.springs.size > 400) this.springs.clear(); this.springs.set(key, w); this.seeks.delete(key); break; }
      }
      if (places <= 0) return;
    }
  }
  /** the water's edge at a place: where one can stand and drink, facing `yaw` */
  private edge(x: number, z: number, yaw: number, kind?: Kind): { x: number; z: number; yaw: number } | null {
    const s = Math.sin(yaw), c = Math.cos(yaw), dry = this.ok(x, z, kind), way = dry ? 0.5 : -0.5;
    for (let d = 0; Math.abs(d) < 12; d += way) {
      const X = x + s * d, Z = z + c * d, on = this.ok(X, Z, kind);
      if (on !== dry) { const px = dry ? X - s * 0.5 : X, pz = dry ? Z - c * 0.5 : Z; return this.land.heightAt(px + s * 1.6, pz + c * 1.6) < 0.05 || this.land.heightAt(px + s * 2.6, pz + c * 2.6) < 0 ? { x: px, z: pz, yaw } : null; }
    }
    return null;
  }
  /** can it walk straight there? (a cliff, a river or a town's edge may lie between) */
  private clear(a: { x: number; z: number; kind?: Kind }, x: number, z: number) { const d = Math.hypot(x - a.x, z - a.z), n = Math.ceil(d / 1.5); for (let i = 1; i < n; i++) if (!this.ok(a.x + ((x - a.x) * i) / n, a.z + ((z - a.z) * i) / n, a.kind)) return false; return true; }
  private set(a: Beast, act: Omit<Act, "until">) {
    a.act = { ...act, until: this.t + 14 + Math.hypot(act.x - a.x, act.z - a.z) / (SPECS[a.kind].walk * 0.9) }; a.state = "walk"; a.t = 1e3; this.go(a, act.x, act.z); return true;
  }
  /** is it time to drink, or for something better than grass? It sets out then (true) */
  private needs(a: Beast): boolean {
    const H = a.herd, lot = lotOf(a.kind), E = EATS[lot], S = SPECS[a.kind];
    if (S.swims) a.thirst = 0; // (it has the water at its feet)
    if (a.thirst > DRY) {
      const w = this.water(a.x, a.z); if (w === undefined) { a.state = "look"; a.t = 0.5; return true; } // (it snuffs the air for it)
      const i = H.list.indexOf(a), side = ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) * (S.room + 0.4);
      const p = w && (this.edge(w.x + Math.cos(w.yaw) * side, w.z - Math.sin(w.yaw) * side, w.yaw, a.kind) ?? w);
      if (!p || !this.ok(p.x, p.z, a.kind)) a.thirst = 0.2; // (dew, and puddles; a great wolf leaves its wood for nothing)
      else {
        // (where one goes to drink they all go)
        H.x = w.x - Math.sin(w.yaw) * 5; H.z = w.z - Math.cos(w.yaw) * 5;
        for (const o of H.list) if (o !== a && o.mood === "calm" && !o.act && o.thirst > 0.15) { o.thirst = Math.max(o.thirst, DRY + 0.01); if (o.state !== "lie") o.t = Math.min(o.t, rnd() * 4); }
        return this.set(a, { do: "drink", ...p });
      }
    }
    if (a.hunger < 0.3) return false;
    if (E.carrion) {
      let best: Beast | null = null, d = 130;
      for (const h of this.herds) if (h.from === undefined) for (const o of h.list) if (o.mood === "dead" && o.meat > 0 && lotOf(o.kind) !== lot && apart(a, o) < d) { d = apart(a, o); best = o; }
      if (best && this.ok(best.x, best.z, a.kind) && this.clear(a, best.x, best.z)) { const q = Math.atan2(a.x - best.x, a.z - best.z) + (rnd() - 0.5) * 1.6, r = S.hull[1] + 0.7; return this.set(a, { do: "carrion", x: best.x + Math.sin(q) * r, z: best.z + Math.cos(q) * r, yaw: q + Math.PI, dead: best }); }
    }
    if (E.fish && S.swims) { // (out into the water after them)
      if (this.ecology.stock(a.x, a.z) < 0.12 || (a.kind === "seal" && this.hunted(a, ORCAS * 1.5))) return false;
      for (let k = 0; k < 12; k++) { const q = rnd() * TAU, r = 5 + rnd() * 14, x = a.x + Math.sin(q) * r, z = a.z + Math.cos(q) * r; if (this.land.heightAt(x, z) < -0.8 && this.ok(x, z, a.kind) && this.clear(a, x, z)) return this.set(a, { do: "fish", x, z, yaw: q }); }
      return false;
    }
    if (E.fish && rnd() < 0.5) { const w = this.water(a.x, a.z); if (w && this.ecology.stock(w.x, w.z) > 0.15) return this.set(a, { do: "fish", ...w }); }
    if (E.plants.length && this.land.plants && rnd() < 0.75) {
      const l = likes(lot, sky.season); let best: Plant | null = null, least = Infinity;
      for (const p of this.land.plants(a.x, a.z, 9)) { const n = l.indexOf(p.kind); if (n < 0 || this.bare(p)) continue; const v = Math.hypot(p.x - a.x, p.z - a.z) + n * 4; if (v > 1 && v < least) { least = v; best = p; } }
      if (best) {
        const q = Math.atan2(best.x - a.x, best.z - a.z), r = S.head[1] * 0.85, x = best.x - Math.sin(q) * r, z = best.z - Math.cos(q) * r; // (its lips at the plant)
        if (this.ok(x, z) && !this.land.trunk(x, z) && this.clear(a, x, z)) return this.set(a, { do: "browse", x, z, yaw: q, plant: best });
      }
    }
    return false;
  }
  /** how it gets on with it */
  private errand(a: Beast, dt: number) {
    const A = a.act!, near = apart(a, this.you), off = Math.hypot(A.x - a.x, A.z - a.z), dead = A.dead;
    if (dead && (dead.meat <= 0 || !dead.herd.list.includes(dead))) { a.act = undefined; a.t = 0; return; }
    if (!A.on) {
      if (off < 0.6 || (off < 1.8 && this.t > A.until - 3)) { A.on = true; a.state = "graze"; a.t = A.do === "fish" ? 9 + rnd() * 5 : A.do === "browse" ? 3.5 + rnd() * 2 : 6 + rnd() * 4; }
      else if (this.t > A.until) { a.act = undefined; a.t = 0; if (A.do === "drink") a.thirst = 0.3; }
      else if (a.state !== "walk" && a.t <= 0) { a.state = "walk"; a.t = 1e3; this.go(a, A.x, A.z); } // (it had stopped to listen)
      return;
    }
    if (A.do === "fish" && SPECS[a.kind].swims) { a.yaw += dt * 0.7; a.dive = Math.max(0, Math.sin(a.t * 0.9)) * Math.min(1.1, Math.max(0, -0.3 - this.land.heightAt(a.x, a.z))); } // (round and round, down and up again)
    else a.yaw += clamp(turnTo(A.yaw, a.yaw) * 3, -2, 2) * dt;
    if (a.t > 0) return;
    a.dive = 0;
    a.act = undefined; a.state = "look"; a.t = 1 + rnd() * 2;
    if (A.do === "drink") a.thirst = 0;
    else if (A.do === "browse") { a.hunger = Math.max(0, a.hunger - (SPECS[a.kind].bold || SPECS[a.kind].sly ? 0.12 : 0.3)); this.eaten(A.plant!.x, A.plant!.z); this.ecology.grazed(a.x, a.z); this.net.post?.({ k: "ate", x: A.plant!.x, z: A.plant!.z }); }
    else if (A.do === "fish") { if (rnd() < 0.25 + 0.6 * this.ecology.stock(a.x, a.z)) { a.hunger = Math.max(0, a.hunger - 0.45); this.fished(a.x, a.z, SPECS[a.kind].bold ? 2 : 0.5); if (near < 45) sfx("splash", { vol: 0.5 * (1 - near / 50) }); } }
    else if (dead) {
      dead.meat = Math.max(0, dead.meat - 1); a.mood = "eat"; a.t = 14; a.light = Math.max(0, a.hunger - 0.55); a.prey = null;
      if (dead.mine && near < 60) this.say(`${SPECS[a.kind].icon} The ${SPECS[a.kind].name} has found your ${SPECS[dead.kind].name}! Shout it off before it eats the lot`, 3);
    }
  }
  /** plants that were eaten, and when (days) */
  private cropped = new Map<string, number>();
  private bare(p: { x: number; z: number }) { const d = this.cropped.get(`${p.x.toFixed(1)},${p.z.toFixed(1)}`); return d !== undefined && this.day - d < BACK && this.day >= d; }
  private get day() { const c = this.ctx?.clock?.(); return c ? c.day + c.hour / 24 : 0; }
  private eaten(x: number, z: number) {
    if (this.cropped.size > 500) this.cropped.clear();
    this.cropped.set(`${x.toFixed(1)},${z.toFixed(1)}`, this.day);
    if (Math.hypot(x - this.you.x, z - this.you.z) < 40) this.ctx?.host.nibble?.(x, z);
  }
  /** the host keeps count for everyone: a friend's device tells it, and counts for itself until it hears back */
  private died(a: Beast, share = 1) { const lot = lotOf(a.kind); this.ecology.lost(lot, a.x, a.z, share); if (this.you.seat) this.net.post?.({ k: "lost", to: 0, lot, n: share, x: cm(a.x), z: cm(a.z) }); }
  /** fish were taken out of the water at a place (by a bear, or by you) */
  fished(x: number, z: number, n: number, big = false) { this.ecology.fished(x, z, n, big); if (this.you.seat) this.net.post?.({ k: "fished", to: 0, x: cm(x), z: cm(z), n, b: big ? 1 : 0 }); }

  // ── the ravens ──
  /** over what is dead: they circle while somebody is at it, and come down to it when it is left alone. How far down they are (0..1), and since when */
  private flocks = new Map<number, { down: number; ate: number }>();
  private ravens(dt: number, t: number, eye: readonly number[]) {
    if (sky.hour < 5.5 || sky.hour > 21) { this.flocks.clear(); return; }
    const seen = new Set<number>(); let P: ReturnType<typeof ravenParts> | null = null;
    for (const h of this.herds) for (const a of h.list) {
      if (a.mood !== "dead" || a.down < 8 || (a.meat <= 0 && a.hides <= 0)) continue;
      const d = Math.hypot(a.x - eye[0]!, a.z - eye[2]!); if (d > 260 || seen.size >= 3) continue;
      seen.add(a.id); let f = this.flocks.get(a.id); if (!f) this.flocks.set(a.id, (f = { down: 0, ate: 0 }));
      const busy = this.folk.some((p) => apart(p, a) < 18) || this.herds.some((o) => o.list.some((b) => b !== a && b.mood !== "dead" && SPECS[b.kind].bold && apart(b, a) < 9));
      f.down = clamp(f.down + (busy ? dt / 1.2 : a.down > 25 ? dt / 5 : 0) * (busy ? -1 : 1), 0, 1);
      if (f.down === 1 && h.from === undefined && (f.ate += dt) > 50) { f.ate = 0; if (a.meat > 0) a.meat--; } // (and what they leave is not worth much)
      P ??= ravenParts();
      const ground = this.land.heightAt(a.x, a.z), e = f.down * f.down * (3 - 2 * f.down);
      for (let i = 0; i < 3; i++) {
        const w = t * (0.55 + i * 0.07) + i * 2.1 + a.id, far = 6 + i * 1.7, stand = a.id * 1.3 + i * 2.2, up = 11 + i * 2.2 + Math.sin(t * 0.4 + i) * 1.2, sx = a.x + Math.sin(stand) * 1.1, sz = a.z + Math.cos(stand) * 1.1;
        const x = a.x + Math.sin(w) * far + (sx - a.x - Math.sin(w) * far) * e, z = a.z + Math.cos(w) * far + (sz - a.z - Math.cos(w) * far) * e, y = (ground + up) * (1 - e) + (this.land.heightAt(sx, sz) + 0.12) * e;
        if (this.n + 9000 > this.buf.length || !this.sight.sees(x, y, z, 1)) continue;
        const on = e > 0.99, peck = on ? Math.max(0, Math.sin(t * 2.2 + i * 2)) * 0.7 : 0, soft = d < 70, B: Frame = { m: mm(ry(on ? stand + Math.PI : w + Math.PI / 2), mm(rz(on ? 0 : 0.3 * (1 - e)), rx(peck))), t: [x, y, z] };
        this.n = put(this.buf, this.n, P.body, B, soft, 41);
        if (on) { this.n = put(this.buf, this.n, P.shut, B, soft, 41); continue; }
        // (it soars, with a few beats now and then; coming down or going up it beats all the way)
        const beat = (f.down > 0 || (t * 0.23 + i * 0.37) % 1 < 0.3 ? Math.sin(t * 13 + i) * 0.6 : 0.06) + 0.1;
        this.n = put(this.buf, this.n, P.wing, { m: mm(B.m, rz(beat)), t: B.t }, soft, 41);
        this.n = put(this.buf, this.n, P.left, { m: mm(B.m, rz(-beat)), t: B.t }, soft, 41);
      }
    }
    for (const id of this.flocks.keys()) if (!seen.has(id)) this.flocks.delete(id);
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
  /** up it goes when it takes fright, and down again when it has calmed down, if there is somewhere to stand */
  private wing(a: Beast, dt: number) {
    const f = a.fly ?? 0; if (a.mood === "flee") { a.fly = Math.min(UP + (a.id % 4) * 0.6, f + dt * 4.5); return; }
    if (!f) return;
    a.fly = Math.max(this.ok(a.x, a.z, a.kind) ? 0 : 2, f - dt * 3.2); if (a.mood === "dead") return;
    if (a.fly) { a.state = "walk"; a.t = Math.max(a.t, 0.3); a.act = undefined; if (Math.hypot(a.tx - a.x, a.tz - a.z) < 4 || a.fly === 2) this.go(a, a.herd.x + (a.id % 5) - 2, a.herd.z + (a.id % 3) - 1); a.v = Math.max(a.v, 4); }
  }
  private step(a: Beast, dt: number, c: ExtraCtx) {
    const S = SPECS[a.kind]; a.t -= dt; a.bite -= dt; a.stun -= dt;
    if (a.mood === "calm") a.thirst = Math.min(1, a.thirst + dt / PARCHED); else a.act = undefined;
    if (a.mood !== "eat") a.hunger = clamp(a.hunger + dt / (S.bold || S.sly ? STARVES * turnNow().starves : EMPTY) - (!S.bold && !a.act && a.state === "graze" && a.mood === "calm" ? (dt / 40) * (a.turf ?? 0) : 0), 0, 1);
    if (a.mood === "dead") {
      a.v = 0; a.down += dt; a.dive = 0; if (a.fly) a.fly = Math.max(0, a.fly - dt * 11);
      if (a.shore && this.land.heightAt(a.x, a.z) < 0) { const d = Math.hypot(a.shore[0] - a.x, a.shore[1] - a.z); if (d > 0.3) { a.x += ((a.shore[0] - a.x) / d) * dt; a.z += ((a.shore[1] - a.z) / d) * dt; } } // (the water brings it in)
      return;
    }
    if ((a.think -= dt) <= 0) { a.think = THINK; this.mind(a, c); }
    const quick = a.mood === "chase" || a.mood === "charge" || a.mood === "flee";
    if (a.mood !== "charge") a.waits = undefined;
    a.breath = quick && !a.waits ? a.breath - dt : Math.min(S.wind, a.breath + dt * 0.7);
    if (a.mood === "eat") {
      a.state = "graze"; a.v *= 1 - Math.min(1, dt * 6); a.hunger = Math.max(0, a.hunger - dt / 24);
      if (a.t <= 0) { a.hunger = a.light ?? 0; a.light = undefined; this.calm(a); }
      return;
    }
    if (a.act && a.mood === "calm") this.errand(a, dt);
    if (a.mood === "calm" && a.t <= 0 && !a.act && !this.needs(a)) {
      // graze here a while, lie down, look up, or move on, keeping with the herd
      const H = a.herd, r = rnd(), lead = a === H.list.find((o) => o.mood !== "dead"), night = sky.hour < 5 || sky.hour > 21.5;
      if (lead && rnd() < 0.5) for (let k = 0; k < 4; k++) { const q = rnd() * TAU, far = S.swims && !S.flies ? 9 : a.hunger > 0.75 ? 60 : 24, X = H.x + Math.cos(q) * far, Z = H.z + Math.sin(q) * far; if (this.ok(X, Z, a.kind) && (!S.swims || this.land.heightAt(X, Z) > 0.1)) { H.x = X; H.z = Z; break; } }
      if (!S.bold && r < (night ? 0.5 : a.kind === "seal" ? 0.45 : 0.1) && !this.wet(a)) { a.state = "lie"; a.t = 14 + rnd() * 24; }
      else if (r < 0.3) { a.state = "look"; a.t = 2 + rnd() * 3; }
      else if (r < 0.6 && !S.bold) { a.state = "graze"; a.t = 5 + rnd() * 9; a.turf = (this.land.turf?.(a.x, a.z) ?? 1) * (EATS[lotOf(a.kind)].grass ?? 0); if (S.swims && this.wet(a)) { a.state = "look"; a.t = 3; } }
      else { a.state = "walk"; a.t = 14; const q = rnd() * TAU, R = rnd() * (S.bold ? 14 : 8); this.go(a, H.x + Math.cos(q) * R, H.z + Math.sin(q) * R); }
    }
    const moving = quick || a.mood === "stalk" || a.state === "walk";
    let want = 0;
    if (moving) {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      let to = Math.atan2(dx, dz);
      // round trees, and along the edge of what it cannot cross
      const look = 1.2 + a.v * 0.35, ahead = (y: number, r: number): [number, number] => [a.x + Math.sin(y) * r, a.z + Math.cos(y) * r];
      const up = (a.fly ?? 0) > 0.6, trunk = up ? null : this.land.trunk(...ahead(a.yaw, look)); if (trunk) { const s = Math.sin(a.yaw) * (trunk.z - a.z) - Math.cos(a.yaw) * (trunk.x - a.x); to = a.yaw + (s > 0 ? 0.9 : -0.9); }
      const see = a.act ? Math.min(look + 1, d) : look + 1; // (what it is after may lie at the very edge)
      if (!up && !this.ok(...ahead(to, see), a.kind)) { const o = [0.6, -0.6, 1.2, -1.2, 1.9, -1.9].find((q) => this.ok(...ahead(to + q, see), a.kind)); if (o !== undefined) to += o; else if (a.mood !== "charge") { if (a.act) a.act.until = 0; this.calm(a, 2); return; } }
      const turn = turnTo(to, a.yaw), rate = quick ? 5 : 2;
      a.yaw += clamp(turn * 4, -rate, rate) * dt;
      const pace = S.swims && !a.fly && this.wet(a) ? S.swims.v * (quick ? 1 : 0.6) : quick ? S.run * (a.id % 5 === 0 ? 0.88 : 1) * (a.breath > 0 ? 1 : 0.55) * (1 - 0.45 * Math.min(1, a.hurt / S.tough)) : a.mood === "stalk" ? S.walk * 1.25 : a.act && d > 9 ? S.walk * 1.5 : S.walk;
      want = Math.min(pace, 0.2 + d * 1.6) * clamp(1.3 - Math.abs(turn) * 0.7, 0.1, 1);
      if (d < 0.6 && !quick) { if (a.mood === "calm" && !a.act) { a.state = "graze"; a.t = 3 + rnd() * 8; } }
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
      if (this.ok(x, z, a.kind) || ((a.fly ?? 0) > 0.6 && !this.land.town(x, z)) || (moving && this.over(a, x, z, a.yaw))) { a.x = x; a.z = z; } else a.v *= 0.5;
    }
    if (S.flies) this.wing(a, dt);
    if (S.swims && this.land.heightAt(a.x, a.z) > 0.2) { if (a.shore) { a.shore[0] = a.x; a.shore[1] = a.z; } else a.shore = [a.x, a.z]; }
    a.y += (this.under(a) + (a.fly ?? 0) - a.y) * Math.min(1, dt * 12);
    // caught it
    const p = a.prey;
    if (a.mood === "chase" && p && p.mood !== "dead" && apart(a, p) < 3) {
      p.mood = "dead"; p.t = SPECS[p.kind].meat ? 240 : 9; p.meat = SPECS[p.kind].meat; p.down = 0; a.v = 0; this.died(p, 0.4); const small = S.sly ? undefined : MEAL[p.kind];
      for (const o of a.herd.list) if (o.prey === p) { o.mood = "eat"; o.t = small ? 8 : 22 + rnd() * 8; o.light = small ? Math.max(0, o.hunger - small) : 0; o.yaw = Math.atan2(p.x - o.x, p.z - o.z); }
      for (const o of a.herd.list) if (o.mood === "eat" && apart(o, p) > 3) { o.mood = "calm"; o.state = "walk"; o.t = 12; this.go(o, p.x + rnd() * 2 - 1, p.z + rnd() * 2 - 1); o.hunger = small ? Math.max(0, o.hunger - small / 3) : 0.1; }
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
    Y.v += ((v < 14 ? v : 0) - Y.v) * Math.min(1, dt * 6); Y.x = P.x; Y.z = P.z; Y.y = P.footY; Y.safe = c.seated || P.swimming || !!c.away?.(); Y.riding = c.riding?.() != null; Y.low = P.low; Y.hush = c.hush?.() ?? 1; Y.seat = c.seat?.() ?? 0;
    this.friends(c, dt); this.ctx = c;
    const when = c.clock?.(); if (when) this.ecology.now(when.day + when.hour / 24);
    if ((this.lookT -= dt) <= 0) { this.lookT = 1.5; this.stock(P.x, P.z); }
    if (this.seeks.size) this.seek();
    this.n = 0; this.sight.look(c.host);
    for (const h of this.herds) {
      for (const a of h.list) {
        if (h.from === undefined) this.step(a, dt, c); else this.trail(a, dt);
        const small = SPECS[a.kind].hull[4] < 0.55, d = Math.hypot(a.x - eye[0]!, a.z - eye[2]!); if (d > (small && !a.fly ? 95 : 190)) continue; // (a hare in the grass is not to be seen from far off)
        if (this.n + BEAST_ROOM + 9000 > this.buf.length) { const b = new Float32Array(this.n + BEAST_ROOM * 3); b.set(this.buf.subarray(0, this.n)); this.buf = b; }
        if (a.mood === "dead" && !this.sight.sees(a.x, a.y + 0.4, a.z, 3)) continue;
        if (a.mood === "dead") { // (on its side, still: the pose has no feet of its own, and its clock stands)
          const at = this.fallen(a);
          this.n = drawBeast(this.buf, this.n, { kind: a.kind, state: "look", ph: 0, coat: a.coat }, at, 0, { lo: d > 26, flat: d > 60 });
          if (d < 45) this.darts(a, at);
          continue;
        }
        const by = this.closest(a), wary = (SPECS[a.kind].bold ? a.mood === "calm" && d < 30 && a.hunger > 0.4 : d < 24) && (!by.low || (a.heed ?? 0) > 0.25); // (it does not look at whom it has not noticed)
        moveBeast(a, a.x, a.y, a.z, a.yaw, t, dt, { ground: d < 60 && !a.fly && a.y > WATER_Y ? this.land.heightAt : undefined, watch: wary ? by : null, scared: a.mood === "flee" });
        if (!this.sight.sees(a.x, a.y + 0.8, a.z, 3)) continue;
        const low = a.crouch !== undefined ? Math.min(1, ((WIND[a.kind] ?? 0.5) - a.crouch) / 0.16) : a.leap !== undefined ? -Math.sin(Math.min(1, a.leap / LEAP) * Math.PI) : a.stun > 0.4 ? 0.45 : 0;
        const at = standing(a.x, a.y + Math.max(0, -low) * 0.35, a.z, a.yaw);
        const aloft = (a.fly ?? 0) > 0.15; this.n = drawBeast(this.buf, this.n, a, at, t, { lo: d > (small ? 14 : 26), flat: d > (small ? 35 : 60), crouch: low, aloft });
        if (aloft) { // (its wings: beating hard on the way up, slower as it comes down)
          const k = a.kind as "grouse" | "goose", [X, Y, Z] = rootOf(k), beat = Math.sin(t * (k === "goose" ? 15 : 27) + a.id) * (a.mood === "flee" ? 0.75 : 0.45) + 0.15, W = wingOf(k, a.coat ?? 0);
          for (const [i, side] of [[0, 1], [1, -1]] as const) this.n = put(this.buf, this.n, W[i], child(at, side * X * 0.7, Y, Z, rz(side * beat)), d < 60, 41);
        }
        if (d < 45) this.darts(a, at);
      }
      // a word of warning, the first time a hunter shows itself
      if (h.hunter && !h.told) { const a = h.list[0]!, S = SPECS[a.kind]; if (apart(a, Y) < 62 && !this.land.town(Y.x, Y.z)) { h.told = true; sfx(a.kind === "wolf" || a.kind === "greatwolf" ? "howl" : "growl", { vol: 0.8 }); c.say(`${S.icon} ${h.list.length > 1 ? `${S.many![0]!.toUpperCase()}${S.many!.slice(1)}` : `A ${S.name}`} nearby. ${a.kind === "greatwolf" ? "They have smelled you. Stand and fight, or leave the wood" : a.hunger > BOLD ? "Thin and hungry: keep your distance!" : a.hunger > HUNTS ? "Looking for something to eat" : "Well fed, and in no hurry"}`, 4); } }
    }
    this.ravens(dt, t, eye);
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
  private ctx: ExtraCtx | null = null; private tellT = 0; private ecoT = 0; private allT = 0; private lines = new Map<number, string>(); private gone = new Map<string, number>();
  private friends(c: ExtraCtx, dt: number) {
    const list = c.friends?.() ?? []; if (!list.length && this.folk.length === 1) return;
    this.folk = [this.you, ...list.map((f) => {
      const p = this.folk.find((o) => o !== this.you && o.seat === f.seat) ?? { seat: f.seat, x: f.x, y: f.y, z: f.z, v: 0, safe: true, riding: false }, v = dt > 0 ? Math.hypot(f.x - p.x, f.z - p.z) / dt : 0;
      p.v += ((v < 14 ? v : 0) - p.v) * Math.min(1, dt * 6); p.x = f.x; p.y = f.y; p.z = f.z; p.safe = f.safe; p.riding = f.on?.id === "mount"; p.low = f.low; p.hush = f.hush; return p;
    })];
  }
  /** the animals I keep that a friend could see: those that did something since they were last told of, and now and then all */
  private tell(dt: number) {
    if (this.folk.length < 2 || !this.net.post || (this.tellT -= dt) > 0) return;
    this.tellT = TELL; const all = (this.allT -= TELL) <= 0, rows: number[][] = [], ids: number[] = []; if (all) { this.allT = TELL_ALL; this.lines.clear(); }
    for (const h of this.herds) if (h.from === undefined) for (const a of h.list) {
      if (!this.folk.some((p) => p !== this.you && apart(p, a) < TOLD_FAR)) continue;
      ids.push(a.id);
      const row = [a.id, h.id, KINDS.indexOf(a.kind), cm(a.x), cm(a.z), cm(a.yaw), cm(a.v), STATES.indexOf(a.state), MOODS.indexOf(a.mood), cm(a.hurt), Math.round(a.hunger * 20) / 20, a.meat, a.hides, a.mine ? 1 : 0, a.side, a.shafts ?? 0, a.coat ?? 0], line = row.join();
      if (all || this.lines.get(a.id) !== line) { this.lines.set(a.id, line); rows.push(row); }
    }
    if (all && this.you.seat === 0 && (this.ecoT -= TELL_ALL) <= 0) { this.ecoT = 10; this.net.post({ k: "land", l: this.ecology.rows(this.folk) }); }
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
    if (SPECS[a.kind].flies) { if (a.mood === "dead") a.fly = Math.max(0, (a.fly ?? 0) - dt * 11); else { const f = a.fly ?? 0; a.fly = a.mood === "flee" ? Math.min(UP, f + dt * 4.5) : Math.max(0, f - dt * 3.2); } }
    const y = this.under(a) + (a.fly ?? 0); a.y = k === 1 ? y : a.y + (y - a.y) * Math.min(1, dt * 12);
  }
  private hearRow(r: number[], from: number) {
    const [id, hid, kind, x, z, yaw, v, state, mood, hurt, hunger, meat, hides, mine, side, shafts, coat] = r as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
    if (r.length !== 17 || !r.every(Number.isFinite) || !KINDS[kind] || !STATES[state] || !MOODS[mood] || (this.gone.get(`${from}:${id}`) ?? 0) > this.t) return;
    let h = this.herds.find((o) => o.from === from && o.id === hid); if (!h) this.herds.push((h = { id: hid, from, x, z, hunter: !!SPECS[KINDS[kind]].bold, list: [], told: false, seenT: 0 }));
    let a = h.list.find((o) => o.id === id);
    if (!a) h.list.push((a = { id, kind: KINDS[kind], state: STATES[state], ph: (id * 1.7) % 6, coat, x, y: this.land.heightAt(x, z), z, yaw, v, tx: x, tz: z, herd: h, mood: MOODS[mood], t: 5, think: rnd(), breath: SPECS[KINDS[kind]].wind, hunger, thirst: 0.3, prey: null, bite: 0, meat, hurt, stun: 0, darts: [], hides, mine: !!mine, down: MOODS[mood] === "dead" ? 1 : 0, side: side < 0 ? -1 : 1 }));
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
      if (m.k === "land") { if (from === 0) this.ecology.hear(m.l); return; }
      if (m.k === "ate") { if (Number.isFinite(m.x) && Number.isFinite(m.z)) this.eaten(m.x, m.z); return; }
      if (m.k === "gone") { for (const h of this.herds) if (h.from === from) h.list = h.list.filter((a) => a.id !== m.id); return; }
      if (m.k === "wind") { const a = this.herds.flatMap((h) => (h.from === from ? h.list : [])).find((o) => o.id === m.id); if (a && a.mood !== "dead") { a.crouch = WIND[a.kind] ?? 0.5; if (apart(a, this.you) < 40) sfx("growl", { vol: 0.7, rate: 1.25 }); } return; }
      if (m.to !== me) return;
      if (m.k === "comes") { if (KINDS[m.kind]) this.comes(KINDS[m.kind]!); return; }
      if (m.k === "went") { if (KINDS[m.kind]) this.shouted(KINDS[m.kind]!, +m.n, +m.all); return; }
      if (m.k === "bite") {
        const S = SPECS[KINDS[m.kind]!]; if (!S || this.you.safe) return; sfx("growl");
        if (this.ctx?.hurt?.(`the ${S.name}`, +m.x, +m.z)) this.net.post?.({ k: "down", to: from, id: m.id }); return;
      }
      if (m.k === "lost") { if ([...HEADS, ...HUNTERS].includes(m.lot) && Number.isFinite(m.x) && Number.isFinite(m.z) && m.n > 0) this.ecology.lost(m.lot, m.x, m.z, Math.min(1, m.n)); return; }
      if (m.k === "fished") { if (Number.isFinite(m.x) && Number.isFinite(m.z) && m.n > 0) this.ecology.fished(m.x, m.z, Math.min(9, m.n), !!m.b); return; }
      // (done to one I keep)
      const Y = this.folk.find((p) => p.seat === from), a = this.herds.flatMap((h) => (h.from === undefined ? h.list : [])).find((o) => o.id === m.id); if (!Y || !a) return;
      if (m.k === "down") this.sated(a.herd);
      else if (m.k === "reel") { if (a.mood !== "dead" && m.s > 0) { a.leap = a.crouch = undefined; this.stop(a, Math.min(6, +m.s)); } }
      else if (m.k === "dress") { if (a.mood === "dead") { a.herd.list = a.herd.list.filter((o) => o !== a); this.net.post?.({ k: "gone", id: a.id }); } }
      else if (m.k === "meat") { if (a.mood === "dead") { a.meat = 0; a.t = Math.min(a.t, 20); } }
      else if (m.k === "scare") { for (const q of a.herd.list) if (q.mood === "calm") this.flee(q, Y); }
      else if (m.k === "shout") { const n = this.shout(a.herd, Y); this.net.post?.({ k: "went", to: from, n, all: a.herd.list.length, kind: KINDS.indexOf(a.kind) }); }
      else if (m.k === "feed") { if (a.mood !== "dead") { a.mood = "eat"; a.t = 14; a.prey = null; a.light = undefined; } }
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
    const g = Math.max(this.land.heightAt(a.x, a.z), WATER_Y - S.hull[2]) + (a.fly ?? 0), y = g + mid + (S.hull[2] * 0.9 - mid) * e;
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
        if (!m && !shot.quiet && !h.hunter && o.mood === "calm" && passes(o) < 3) { if (h.from !== undefined) { if (!((o.held ?? 0) > this.t)) this.ask(o, { k: "scare" }); } else for (const q of h.list) if (q.mood === "calm") this.flee(q, this.you); }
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
      a.mood = "dead"; a.t = 900; a.down = 0; a.v = 0; a.prey = null; [a.meat, a.hides] = spoils(a.kind); a.mine = true; this.died(a);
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
        o.mood = "eat"; o.t = 14; o.prey = null; o.light = undefined; if (o.herd.from !== undefined) this.ask(o, { k: "feed" }); c.say(`${S.icon} It stops for the ${food === "Wild meat" ? "meat" : "fish"}. Now's your chance`, 2.4);
      } });
    }
    if (dead?.mine) {
      const a = dead, S = SPECS[a.kind];
      out.unshift({ id: "wild:dress", icon: S.icon, label: `Dress the ${a.kind === "greatwolf" ? "wolf" : S.name}`, go: () => {
        const got: string[] = [], n = Math.max(a.darts.length, a.shafts ?? 0); let worth = 0;
        for (const [k, m] of [["Wild meat", a.meat], [a.kind === "greatwolf" ? PELT : "Hide", a.hides]] as const) if (m) { c.give(k, m); got.push(`+${m} ${c.icon(k)} ${k.toLowerCase()}`); worth += m * priceOf(k); }
        const more = a.kind === "stag" ? (["Antler", 1] as const) : a.kind === "elk" && !a.coat ? (["Antler", 2] as const) : S.gives;
        if (more) { c.give(more[0], more[1]); got.push(`+${more[1]} ${c.icon(more[0])} ${more[0].toLowerCase()}`); worth += more[1] * priceOf(more[0]); }
        if (n) { c.give(ARROW, n); got.push(`+${n} ${c.icon(ARROW)}`); }
        this.take(a); buzz([15, 30, 15]); c.sound("rustle"); c.say(`${got.join(" · ")} (worth ${worth} 🪙${a.meat ? ", more cooked" : ""})`, 3);
      } });
    } else if (dead) { const a = dead; out.push({ id: "wild:meat", icon: "🥩", label: "Take the meat", go: () => { const n = a.meat; a.meat = 0; a.t = Math.min(a.t, 20); if (a.herd.from !== undefined) this.ask(a, { k: "meat" }); c.give("Wild meat", n); c.sound("rustle"); c.say(`🥩 ${n} wild meat, worth ${n * priceOf("Wild meat")} 🪙. The hunters won't miss it`, 2.6); } }); }
    return out;
  }
}
