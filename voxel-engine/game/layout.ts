/**
 * Where the cozy loop's places are on a map: a vegetable garden (~8 x 6 m), an outdoor kitchen (~4 x 4 m: the bread
 * oven, the stew pot, the hand mill) and a beach to launch the rowboat from (the boat's bow points out to sea,
 * `yaw` the engine's way: the bow lies along (cos yaw, 0, −sin yaw)). The island scene reserves these places and
 * keeps them flat and clear and exports them (island-scene.ts `ISLAND_LAYOUT`); `CURRENT_ISLAND` fits the small island of PR 22.
 */
import type { Road } from "./roads";
import type { PieceDef } from "./pieces";
import type { Blow, Hit, Shot, WeaponClass } from "./arms";
import type { Talk } from "./talk";
import type { Foe } from "./fight";
import type { Breath } from "./breath";
import type { Boat, BoatSpec, Cargo, Berth } from "./boat";
import type { Beast } from "./livestock";
import type { Friend, GameHost, NetPart } from "../farm/scene";
import type { Market } from "./economy";
import type { Box, BoxSpot } from "./storage";
import type { EstatePlan } from "./estate";
import type { Land } from "./land";
import type { Grounds } from "./grounds";
export type Rect = { x0: number; z0: number; x1: number; z1: number };
import type { Water } from "./catches";
/** a place something stands: on what (y), turned by yaw */
export type Spot = { x: number; y: number; z: number; yaw: number };
/**
 * A harbour in a land with more than one (medieval/): both your boats lie afloat, a fishing boat and a trading ship, and
 * any harbour can send for the ones it has a berth for. `isle`: the market it serves; boats lying within `r` of (x, z)
 * trade there, as carts by the stall do. `sells`: the classes its harbourmaster sells (game/fleet.ts).
 */
export type Harbour = {
  id: string; name: string; isle: string; x: number; z: number; r: number;
  sells: readonly string[]; berths: { fish?: Berth; cargo?: Berth }; /** where a rowboat is brought */ slip?: { x: number; z: number; yaw: number };
  /** where you ask the harbourmaster, and the shipwright (his yard paints and fits what lies in the harbour); a mere landing has neither */
  desk?: Spot; wright?: Spot;
};
export type Layout = {
  /** where fish always gather (off every shore if not given); and, in a land with a sea and fresh water both, which a place is */
  schools?: { x: number; z: number }[]; water?(x: number, z: number): Water; /** a fishing ground here, by name: fish that live nowhere else, more schools and quicker bites */ ground?(x: number, z: number): string | undefined;
  /** long passages the harbourmasters see you off on, and home again (game.ts `voyageRows`) */ voyages?: Voyage[];
  /** (on a `wild` place the garden is not made and `cook` is only a campfire's clearing) */
  garden: Rect; cook: Rect; beach: { x: number; z: number; yaw: number };
  /** boats moored afloat that you can take out (game/boat.ts), and the harbour's middle (a fish school lives there) */
  moorings?: BoatSpec[]; harbour?: { x: number; z: number };
  /** the wheat fields (the scythe's harvest), for the tour's arrow */
  wheat?: Rect[];
  /** the markets of other towns in the same land: each trades as `isle` does (game/demand.ts, trade.ts); you deal with the nearest */
  towns?: { isle: string; market: Market; /** its trader's warehouse */ depot?: Spot }[];
  /** where you come round when your health runs out: at the inn of the nearest of these */
  inns?: { town: string; x: number; z: number; yaw: number }[];
  /** the market stall on a quay (sell, buy boats, hire hands, buy land: game/economy.ts), where the ship you buy is
   * moored (bow along the quay), your home (a hut that grows: game/property.ts, its door to local +z), a second
   * garden plot for sale, and where the preserving bench goes */
  /** the boathouse at the main dock (island/chain/dockside.ts; its front, where you call your boats, to local +z; `piles`:
   * it stands over the water), and where the rowboat lies when you call her there */
  harbours?: readonly Harbour[];
  boathouse?: Spot & { piles?: boolean; slip: { x: number; z: number; yaw: number } };
  /** the ferry (game/ferry.ts): the stand on the dock (its front to local +z), where the boat lies, where you step
   * ashore from her, and her way out to the open sea: the first point is clear abeam of her mooring; `turn`: how far along it she has room to swing round (m, 9 unless told) */
  ferry?: { stand: Spot; boat: { x: number; z: number; yaw: number }; land: readonly [number, number, number]; out: readonly (readonly [number, number])[]; turn?: number };
  /** the warehouse for sale by the market (game/network.ts), its doors to local +z */
  depot?: Spot;
  market?: Market; /** where the market's regular customers stand (game/customers.ts) */ regulars?: readonly (readonly [number, number])[]; berth?: Berth; home?: { x: number; z: number; yaw: number };
  plot2?: Rect; jars?: { x: number; z: number; yaw: number };
  /** where the drying rack and the compost heap go, if not by the kitchen and the garden */
  rack?: { x: number; z: number; yaw: number }; compost?: { x: number; z: number; yaw: number }; smoke?: { x: number; z: number; yaw: number };
  /** where the barn goes, and the ground whose animals are yours for it to keep (the rest are the town's), if they are not a piece you place */
  barn?: { x: number; z: number; yaw: number }; homestead?: Rect;
  /** building pieces to put up (🔨 Build ▸ 🧱, game/pieces.ts), and why nothing may be built at a place (null: it may) */
  /** why what is here can't be climbed, if it can't (Setting.climb) */
  noClimb?(x: number, z: number): string | null;
  pieces?: { defs: readonly PieceDef[]; no(x: number, z: number): string | null };
  /** things that lie about to be found each day (game/beachcomb.ts), if not along the shore: where they may lie, and how many a day */
  finds?: { kind: "wood"; spots: [number, number, number][]; perDay: number };
  /** how the home island grows with the house: kitchen wing, plots, stores, dock, moored boats (game/estate.ts) */
  estate?: EstatePlan;
  /** where the plots, the stores, the dock, the trees and the rocks stand, on an island you can rearrange (game/grounds.ts) */
  grounds?: Grounds;
  /** the island's ground as you shape it in build mode (game/land.ts) */
  land?: Land;
  /** the olive press's plot (kept flat), and the olive trees to pick (placed as scene kinds; `seed` is plants.ts `olive`'s) */
  press?: Rect;
  olives?: { x: number; y: number; z: number; yaw: number; scale: number; seed: number }[];
  /** more that goes on in this place, made when the game starts on it (a chain of islands: the voyage between them,
   * the islanders at work: island/chain/) */
  extras?: () => Extra[];
  /** the boat you sailed in on from another island (taken once, when the game starts): you are in it, under way */
  arrive?: () => { spec: BoatSpec; speed: number; hold: Cargo[]; stock?: Beast[]; crew: number; ship: boolean } | null;
  /** the crates and barrels the scene sets out (on quays, by doors, in a winery): carryable containers
   * (game/storage.ts), never still scene kinds */
  boxes?: () => BoxSpot[];
  /** nobody farms here (an uninhabited islet, the country outside the town): no garden beds, no kitchen but a campfire
   * with a pot, no boxes set out */
  wild?: boolean;
  /** the sea round it glows every night (game/nightlife.ts) */
  glow?: boolean;
  /** which island of a chain this is (where your ship is moored is saved by it) */
  isle?: string;
  /** the island this is a section of, if it is only a part of one (island/island-scene.ts SECTIONS): your ship lies at
   * the whole island's berth */
  whole?: string;
  /** the box you walked in with over the line from another section (taken once, when the game starts) */
  carryIn?: () => { kind: Box["kind"]; items: Record<string, number>; ages?: Record<string, number> } | null;
  /** hearths, ovens and mills about the town that anyone may cook at (game/kitchen.ts) */
  stations?: import("./kitchen").Spot[];
  /** where a hired fisher mends his lines, where he fishes, and the way he faces there (game/helpers.ts), if there is no dock of yours */
  angler?: { mend: [number, number, number]; fish: [number, number, number]; face: number };
  /** the jobs done for a town off its own notice board: they make your good name there too (game/jobdesk.ts) */
  townJobs?: (isle: string) => number;
  /** can a thing be bought somewhere here? (the Speech rune adds nothing to the price of those: game/runes.ts) */
  sold?: (item: string) => boolean;
  /** the town's work (its notice board: game/errands.ts), for the menu */
  work?: (c: PlaceCtx) => Row[];
  /** where the island gathers for a festival (game/festivals.ts, island/chain/fair.ts): the middle of the dance and
   * the ring's radius (the fair's tables and poles stand round it) */
  fair?: FairSpot;
  /** the same for each place of a land with several towns, by the festival's `isle` (medieval/feasts.ts) */
  fairs?: Record<string, FairSpot>;
  /** what the season means for the hunting, told with the weather (medieval/wildlife.ts) */
  /** what lives in the water (medieval/ecology.ts) */
  fishery?: Fishery;
  hunting?: () => { icon: string; name: string; sub: string };
};
export type Fishery = {
  /** how full of fish the water is at a place (0..1), and that fish were taken out of it there (`big`: tuna and their like, which live on the small ones) */
  stock(x: number, z: number): number; took(x: number, z: number, n: number, big?: boolean): void;
  /** who lives in the sea at a place, each against what is usual (1), and how much weed and small fish there is for them (0..1) */
  waters(x: number, z: number): Record<"big" | "dolphin" | "orca" | "whale" | "fish" | "green", number>;
  /** the seals in the water near a place; an orca got one; and where the orcas are, so that the rest get out */
  seals(x: number, z: number, r: number): { id: number; x: number; z: number }[]; seized(id: number): void; orcas(x: number, z: number): void;
};
export type FairSpot = { x: number; z: number; yaw?: number; r: number; gap?: number; at?: Partial<Record<"stall" | "judge" | "food" | "fiddler", readonly [number, number]>>; /** a rope laid on the ground to shoot from behind (from, to) */ rope?: readonly [readonly [number, number], readonly [number, number]] };

import type { PlaceAct, PlaceCtx, Row } from "./places";
import type { Input } from "../farm/player";
import type { Affine } from "../farm/character";
/** how something hits, if not as a wolf bites: how many times as hard, too heavy for a shield to stop all of it, what it strikes with ("teeth" if not told), and what to try next time */
export type Harm = { harm?: number; heavy?: boolean; blow?: string; tip?: string };
/** what the game lets an extra see and do */
export type ExtraCtx = {
  readonly host: GameHost;
  /** in a boat, and which (or the last one) */
  readonly seated: boolean; readonly boat: Boat;
  /** what a boat was made from */
  specOf(b: Boat): BoatSpec;
  /** your own ship (bought at a market), if any */
  ship(): Boat | null;
  say(text: string, secs: number): void;
  /** the purse */
  coins(): number;
  /** take a fare (false: not enough coins) */
  pay(n: number): boolean;
  /** the box in your arms, taken out of this place's things to go on with you (null: empty hands) */
  handOver(): ReturnType<NonNullable<Layout["carryIn"]>>;
  /** keep the game's state (before the world is rebuilt for another island) */
  save(): void;
  /** something bit you (`by`: "the wolf"), from (x, z): true if that was one too many and you are carried home. `how`: more than a bite */
  hurt?(by: string, x: number, z: number, how?: Harm): boolean;
  /** you are not really there to be hurt: asleep, on a ferry, passed out, looking over a panel or the map */
  away?(): boolean;
  /** somebody in the land by name: where they are now */
  person?(name: string): { x: number; y: number; z: number } | null;
  /** on a horse: how fast it goes (m/s; null: on foot) */
  riding?(): number | null;
  /** the other players here, and this device's seat among them (0: the host, or alone) */
  friends?(): readonly Friend[]; seat?(): number;
  /** is something cooking at this spot */
  cooking?(s: import("./kitchen").Spot): boolean;
  /** the phone gives a knock (ms) */
  buzz?(ms: number): void;
  /** the day count and the hour (game/weather.ts) */
  clock(): { day: number; hour: number };
  /** the share of your steps' sound that gets out (1: all of it; less in a quiet cloak: game/arms.ts) */
  hush?(): number;
};
export type AnimalTarget = { id: number; kind: "sheep" | "goat" | "hen" | "lamb"; x: number; z: number };
export type AnimalInteraction = {
  /** (`ok`: only the ones it says yes to) */
  animalNear(x: number, z: number, reach?: number, ok?: (a: AnimalTarget) => boolean): AnimalTarget | null;
  /** set by the game: is this sheep's fleece off? */
  shorn?: (id: number) => boolean;
  /** set by the game: what an animal set down here can walk on at (x, z), near height y */
  ground?: (x: number, y: number, z: number) => number | null;
  /** one leaves the flock (into your arms, or away on a boat); one is set down here and stays */
  takeAnimal(id: number): AnimalTarget | null;
  /** every one here now */
  herd?(): AnimalTarget[];
  putAnimal(id: number, kind: AnimalTarget["kind"], x: number, y: number, z: number, yaw: number): void;
};
/** the ferry that carries you home when you pass out (island/chain/voyage.ts): the fare from here (null: this is
 * the home island), and the passage itself (the world is built afresh for home) */
export type FerryHome = {
  homeFare(): number | null; carryHome(c: ExtraCtx): void;
  /** every island the ferry sails to from here, nearest first, and the passage there (the fare is the game's business) */
  trips(): Trip[]; passage(id: string, c: ExtraCtx): void;
};
/** a ferry ride: to which island, how far over the sea (m), the fare */
export type Trip = { id: string; name: string; blurb: string; d: number; fare: number };
/** a driver's place: the frame you sit in (facing ahead, its origin on the footboard), the seat's height over it, where the camera goes, how fast you go */
export type Driver = { frame: Affine; seatY: number; cam: { far: number; up: number }; speed: number;
  /** on a horse's back: its pace (character.ts `saddle`), and the way the rider faces */
  saddle?: { gait: number; beat: number; yaw: number };
  /** somebody else has the reins: you only ride along */
  passenger?: boolean };
/** animals an arrow can hit: how far along a ray one stands (null: none), and an arrow's flight from a to b at `speed` (null: it struck nothing);
 * and `cut`: a blow by someone at (x, z) facing `yaw`. What the blow and the shot are worth, and what they did: game/arms.ts */
export type Noticed = { icon: string; name: string; heed: number; gone: boolean; /** its own words, for something that is no animal */ says?: string };
export type Quarry = { mark(o: readonly number[], d: readonly number[], len: number): number | null; struck(a: readonly number[], b: readonly number[], speed: number, shot: Shot): Hit | null; cut?(x: number, z: number, yaw: number, blow: Blow): Hit | null;
  /** what there is to fight within `far` (m, to its side) of someone at (x, z), nearest first (game/fight.ts) */ foes?(x: number, z: number, far: number): Foe[];
  /** crouched, you are near this: how much it has noticed (0..1; it runs at 1), or it has run from you */ noticed?(): Noticed | null;
  /** what just bit at someone at (x, z) was turned aside: it reels for so long (s) */ reel?(x: number, z: number, secs: number): void };
/** what to do next, where (null: nowhere to point at), and the seconds left for it */
export type Guide = { icon: string; text: string; to: { x: number; z: number } | null; left?: number };
/** a passage made in one go: from a harbour out to `to`, and back while you are within `r` of `at`. `rough`: how seaworthy a boat must be for it */
export type Voyage = { harbour: string; name: string; icon: string; about: string; hours: number; rough: number; at: readonly [number, number]; r: number; to: { x: number; z: number; yaw: number }; out: string; home: string };
/** a cart's load, as a market sees it */
export type Wares = { name: string; icon: string; x: number; z: number; holds: number; load: readonly { kind: string; items: Record<string, number>; tag?: string }[]; /** put a box of goods on it (false: no room) */ stow(b: { kind: Box["kind"]; items: Record<string, number> }): boolean; sell(boxes: ReadonlySet<unknown>): void;
  /** things put straight into its crates (another is set on it when the ones it has are full), and taken out again: how many went; how many it can still take of k */
  pack(k: string, n: number, from: Aged): number; unpack(k: string, n: number, to: Aged): number; roomFor(k: string): number };
/** things, and how old the fresh ones among them are (game/pantry.ts) */
export type Aged = { items: Record<string, number>; ages: Record<string, number> };
/** something more going on, updated every frame, drawing one mesh (7 floats a vertex, world space; `v` changes with it) */
/** `snowless`: its mesh is islanders (and their animals): no snow lies on them */
export type Extra = { mesh: Float32Array; v: number; snowless?: boolean; update(dt: number, t: number, c: ExtraCtx): void;
  /** what can be done with it here (game/places.ts); is it in your hands, so you can do nothing else (a cart's handles); keep its state */
  acts?(c: PlaceCtx): PlaceAct[]; /** ... and with what a tap meets (its ray, from the camera) */ tapAt?(c: PlaceCtx, eye: readonly number[], dir: readonly number[]): PlaceAct | null; grips?(): boolean; save?(): void; quarry?: Quarry;
  /** what can be done from a boat you are aboard, at the helm or on deck */ afloat?(c: PlaceCtx): PlaceAct[];
  /** what somebody says, with anything this adds to it; something of the hunt fell to you (by kind) */
  speak?(who: string, talk: Talk, c: PlaceCtx): Talk; felled?(kinds: readonly string[], how: { cls: WeaponClass; saddle: boolean }, c: ExtraCtx): void;
  /** somebody of the land's own who carries you to the inn when you fall (medieval/valkyrie.ts): what the screen says of it, and that you have been set down */
  readonly bearer?: { told(town: string): string; setDown(x: number, z: number, yaw: number): void };
  /** fires of its own to cook at, burning now (game/campfire.ts); and lay one where you stand (null: done; or why not) */
  readonly hearths?: readonly import("./kitchen").Spot[]; layFire?(c: PlaceCtx): string | null;
  /** where you are bound, for the top of the screen; what it marks on the map; and its list, on a tap */
  guide?(c: PlaceCtx): Guide | null; chart?(c: ExtraCtx): { x: number; z: number; name: string; color: string }[]; log?(c: PlaceCtx): void; /** a way up of its own, for the road maps (null: you know nothing of it yet) */ road?(c: PlaceCtx): Road | null;
  /** what of it players online share, and which place on it is yours now */
  net?: NetPart; place?(): number | null;
  /** trees fell to your axe there; and a blow of it bit into a trunk at (x, z) */ timber?(trees: readonly { x: number; z: number }[], c: ExtraCtx): void; axe?(x: number, z: number): void;
  /** something you drive (game/wagon.ts): are its reins in your hands; go on, by the move stick (returns how far it turned); where you sit; get down */
  /** the wind of the horses you ride or drive, while you do: there is a Gallop button then */ readonly breath?: Breath | null;
  readonly reins?: boolean; /** it is a horse you sit on: your hands are free to shoot and strike */ readonly saddle?: boolean; /** whistle for it (null: it comes; or why not) */ call?(c: ExtraCtx): string | null;
  drive?(dt: number, inp: Input, c: ExtraCtx): number; driverSeat?(): Driver; letGo?(c: ExtraCtx): void; downAt?(c: ExtraCtx): { x: number; y: number; z: number };
  /** it can stand by a market with goods on it (a cart): the crates it carries, and taking them off for good */
  readonly wares?: Wares;
  /** a hired carter's wagon (game/helpers.ts `captain`): told whether she works for you, it says where she is (null: nowhere about) */
  carter?(hired: boolean): { x: number; z: number } | null;
  /** soft glowing points it has about it now: 8 numbers each, as farm/scene.ts `glows` */
  readonly halos?: readonly number[];
  /** the top of what is solid of it at a point, or null: you walk round it */
  topAt?(x: number, y: number, z: number): number | null } & Partial<AnimalInteraction> & Partial<FerryHome>;

/** today's island (PR 22): the garden north of the wheat field, the kitchen above the harbour beach, the boat on the
 * south-west beach with its bow to the south */
export const CURRENT_ISLAND: Layout = {
  garden: { x0: -21, z0: -1, x1: -13, z1: 5 },
  cook: { x0: -12, z0: 17, x1: -8, z1: 21 },
  beach: { x: -6, z: 28.5, yaw: -Math.PI / 2 },
};
