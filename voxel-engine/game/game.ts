/**
 * The cozy survival loop, put on top of a scene (`withGame`): fish from a rowboat or the shore, harvest wheat with
 * the scythe and grind it, pick tomatoes, onions and basil, then bake bread and pizza and cook a fish stew. Food
 * fills the hunger bar, which slowly empties. Let it run dry and you pass out: the ferryman carries you home, and
 * charges the fare for the ride (all the coins you have, if that is less). The Realm has thirst, sleep and health as
 * well, and you come round in the nearest town (game/survival.ts).
 *
 * The day turns and the weather changes (game/weather.ts): out in the cold or the rain without the right clothes,
 * the hunger bar drains faster. The clothes are bought on the upgrade path and put on by themselves.
 *
 * The viewer calls `update` every frame and `tap` on every tap (scene.ts `Game`); the game draws its moving things
 * as extra meshes (`layers`) and holds the fishing rod when fishing. The bag is the viewer's (the one the scythe
 * gathers wheat into), kept between visits in localStorage.
 */
import { lob, Thrown } from "./thrown";
import { setting } from "./setting";
import type { Scene, Game, GameHost, PadAct, GameNet, Friend, NetBoat, NetBox, NetPart } from "../farm/scene";
import { SEATS } from "../farm/coop";
import type { Player } from "../farm/player";
import type { AvatarState } from "../farm/character";
import type { Input } from "../farm/player";
import { smoothKinds, hex } from "../farm/farm-scene";
import { ICONS, STATION_NAME, has, give, hotCompost, batch, type Recipe } from "./items";
import { useOf, keepTip, buyBack, decorBack, EMPTY_BOXES } from "./things";
import { cookMix, cookable, cooksAnything, dishOf, fillOf, iconOf, label, withKept, type Mix } from "./cook";
import { Boat, SET_NAME, berthFor, sizeOf, type Berth, type BoatSpec, type Cargo, type Wind } from "./boat";
import { waresOfBoat } from "./cart";
import { sharedHelm, setSeaChart, seaChart, bearing, mapMark, clearMark, type Helm, type HelmAct, type HelmView } from "./helm";
import { SECTIONS, options as wrightOptions, has as wrightHas, current as wrightNow, apply as wrightApply, NAMES, type WrightSection } from "./shipwright";
import { FORMS, type HullId, type Look } from "./hulls";
import { SeaLife } from "./sealife";
import { Fishing } from "./fishing";
import { RODS, SPECIES, gradeOf, logCatch, readBook, rodTier, seaDepth, type Species } from "./catches";
import { Garden, gardenBedTris } from "./garden";
import { groundOf, within, wildName, type Place } from "./grounds";
import { W0, cutsOf } from "../farm/world";
import { openGround } from "./unstick";
import { AFTER_BITE, DIP, healsOf, wakesOf, JUG, JUG_HOLDS, LOW, ROUND, SKIN, Vitals, wetsOf, WHOLE } from "./survival";
import { Kitchen, type Spot } from "./kitchen";
import { farText, Wayfinder, type Way } from "./wayfind";
import { Hud, type Action, type PathView } from "./hud";
import { buzz } from "./haptics";
import type { Layout, Extra, ExtraCtx, Guide, Harbour, Harm, Noticed, Rect, Voyage, Wares } from "./layout";
export type { Extra, ExtraCtx };
import { Tour, STEPS, type TourWorld } from "./tutorial";
import { classOf, specOf, CREW_FEE, type BoatClass, FLEET, DOCKS, dockLevel, docksOwed, past, sellsFor, shipCost, tradedFor } from "./fleet";
import { DEEP, DRAG, Net } from "./net";
import { rateAt, priceOf, crateKind, CRATE_FILL, PRESERVED, type Market } from "./economy";
import { Trade, GOODS, sellsHere, crateCost, looseCost } from "./trade";
import { Property, DEEDS, marketStall, STALL_BOXES, hatchDoors, dryingRack, smokehouse, barnModel, compostBin, type Deed } from "./property";
import { Estate, STORE_NAME } from "./estate";
import { Ferry } from "./ferry";
import { CHAPTERS, stateOf, costNow, nextStep, chapterOf, doneShare, owns, ships, rankShort, ranksOwed, waitsFor, whereToBuy, type ChapterId, type Holdings, type PathStep } from "./progress";
import { CROPS, FINE_PRICE, cropOf, fineChance, inSeason, isFine, type CropSpec } from "./crops";
import { pace, running, seaTalk, whenRuns, type Sea } from "./running";
import { buyRoad, greatRoad, nameRoad, Pinned, rankRoad, skillRoad, type Road, type RoadItem } from "./roads";
import { TRADING } from "./demand";
import { AT, more, PATHS, PERK, RANKS, Ranks, TOP, WORTH, type Path } from "./ranks";
import { Decks } from "./deck";
import { Climb } from "../farm/climb";
import { Character, placeAt, type AvatarState as Av } from "../farm/character";
import { randomLook } from "../farm/looks";
import { openCreator } from "../farm/creator";
import { editTouch } from "../farm/touch";
import { openPadPanel } from "../farm/padmap";
import { keysOn, openKeyPanel, withKeys } from "../farm/keymap";
import { SPECIALS, TOPS, buyGarment, hasGarment, playerLook, saveLook, wears } from "../farm/looks";
/** a small repeatable random sequence (the crew's looks) */
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
import { burden, FRIEND_SLOTS, inPouch, overflow, packOf, PACKS, slotsUsed, stacks, type Hold } from "./pack";
import { BENCH, makeRows, planRows } from "./making";
import { accepts, WATER, takes, Stores, HOLDS, count, carryPose, spotsAround, type Box, type BoxSpot } from "./storage";
import { OliveGrove } from "./olives";
import { Vines, type VineRow } from "./vines";
import { COOL, depotId, Network, ROOM as DEPOT_ROOM } from "./network";
import { Barn, HEARTS, LIVESTOCK, ROOM, TROUGH, WHAT_FOR, nameOf as petName, newId } from "./barn";
import { Flock, GIFTS } from "./flock";
import { BEASTS, FEED, beast, beastId, heldBeast, hungry, localId, restock, saved, stockMesh, tendStock, upset, type Beast, type BeastSave } from "./livestock";
import { Loader, aimAboard } from "./loading";
import type { At } from "./stowage";
import { BOX_SIZE } from "./props";
import { nearSeat, seatSpot, type SeatSpot } from "./seats";
import type { Talk, TalkCtx, TalkInteraction, Talker } from "./talk";
import { HOST_NEARER } from "./talk";
import type { Order } from "./customers";
import type { Bed, PlaceAct, PlaceCtx, Row as PlaceRow } from "./places";
import { teller } from "./teller";
import { JOBS, JobDesk, noticeBoard, boardAt, PARCEL_ICONS } from "./jobdesk";
import { isParcel } from "./parcels";
import { atWork, bestRoute, chore, CHORE, finish, Helpers, HELPERS, HELPER_IDS, hourAgo, isHelper, ROUTES, TILL, voyage, type Chore, type HelperId } from "./helpers";
import { HelperFolk, wayTo } from "./helper-folk";
import { wayTo as leagues } from "./errands";
import { BLESS, blessing, blest, wearOff } from "./blessing";
import { gearOf, Arms, CLASSES, COATS, isWeapon, LESSON, MASTER, PRACTICE_TO, SKILLS, SLOTS, TROT, WEAPON_CLASSES, type Armor, type Gear, type Hit, type Shot, type SkillId, type Weapon, type WeaponClass } from "./arms";
import { RUNES, carvedRune, ALE_SLOWS, SPEECH_PAYS } from "./runes";
import { Fight, REEL, ROLL, type Foe } from "./fight";
import { Hands, other, TWO_HANDED, type Has, type Side } from "./hands";
import { ARROW, FIRST_ARROWS, Kit, TOOLS, SEEDS, POTS, toolOf, ISLE_NAME, type ToolId, type Crop } from "./kit";
import { Pots } from "./pots";
import { age, boxRate, carryAge, freshness, kegSalt, keepsOf, PER_SALT, PER_SALT_KEG, SALTS, saltDown, SPOILED } from "./pantry";
import { SHOP } from "./economy";
import { Weather, CLOTHES, NEED_TEXT, NEED_DRAIN, WEATHER, clothesFor, type Need, type WeatherId } from "./weather";
import { sky, clockText, storminess } from "../farm/sky";
import { Sight } from "../farm/sight";
import { applySeason, seasonAt, seasonOf, dayOfSeason, dayFor, DAYS, SEASONS, type SeasonId } from "./seasons";
import { Yard, YARD, yardFor, yardOf, fruits, ripe as fruitRipe, type Thing } from "./yard";
import { Decor, decorTris, bedrollModel, cotBoards, slots, itemOf, DECOR, mountPrice, type DecorItem } from "./decor";
import { put } from "./models";
import type { Door } from "../farm/fittings";
import { Build, type BuildOp } from "./build";
import { PieceKit, Pieces, hangings as pieceDoors, type Land as PieceLand } from "./pieces";
import { Beachcomb } from "./beachcomb";
import { along } from "./shown";
import { FESTS, GAME_POINTS, ringOf, rivalScore, festOn, festHere, nextFest, enter, progress, standings, scoreText, place as placeName, prizeFor, yearOf, hourText, whenText, calledFest, ISLE_TITLE, type Entry, type Fest } from "./festivals";
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);
import { SUNRISE } from "../farm/sky";
import { audio, sfx, step, soundControls, type Ground } from "./audio";
import { music } from "./music";
import { ambience } from "./ambience";
import * as saves from "./saves";
import { setFreshWorld } from "../farm/online";
import { NightLife, darkness } from "./nightlife";

/** in a rowing boat, whose sides close in toward the ends, the bedroll is folded in to this much of its width */
const SLIM = 0.75;
/** a bedroll laid out aboard: where, in the boat's own frame */
type Cot = { b: Boat; x: number; y: number; z: number; turn: number; raised: boolean; side: readonly [number, number, number] };

/** the camera while you choose where cargo goes: nearer and higher, looking down over your shoulder at the planks */
const LOAD_CAM = { far: 2.2, up: 1.35 };
const SAVE = `${setting.save}island-1`;
/** how near its market a cart's load can be sold (m) */
const BY_MARKET = 24;
/** hired hands, in the market's tabs */
const HANDS = setting.lake ? "🤝" : "🧑‍✈️";
/** the backpack's screens */
/** a tool, a weapon or a shield you own, and the hand it is in (null: it is in the pack) */
type Carried = { /** a weapon: how much is left in it (1: as new, 0: broken) */ left?: number; key: string; id: Has; gear?: Gear; icon: string; name: string; use: string; both: boolean; side: Side | null };
type PackTab = "pack" | "worn" | "stow" | "make";
type Load = { items: Record<string, number>; ages?: Record<string, number>; tag?: string }; type Crate = { kind: Box["kind"]; items: Record<string, number> };
/** the market's tabs for the sea's trade (a land with only a lake has none of the boats, and the goods only where a town makes some: game/setting.ts) */
const SEA_TABS = new Set(["goods", "boats"]);
/** empty crates and barrels bought at a market, waiting to be set down at home */
const DELIVERY = `${setting.save}island-delivery-1`;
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
/** out at sea on the ferry when the last island was let go: she sails you in to the dock of the next one */
let ferried = false;
/** the islands in the ferry's list */
const ISLE_ICON: Record<string, string> = { home: "🏡", skerry: "🐟", porto: "🏛", highfield: "🌾", vinara: "🍇" };
/** the first game of the page (not one started by sailing on): it puts you back where you stood when it was saved */
let pageStart = true;
// (a friend's world, joined online: its game reads the clock and the weather from the save it brought)
setFreshWorld(() => { weather = null; });

/** every market in the land: this island's, and its other towns' */
const marketsOf = (l: Layout) => (l.market ? [{ isle: l.isle ?? "porto", market: l.market }, ...(l.towns ?? [])] : []);

/** the scene with the cozy loop's places added (garden beds, kitchen) and the game started on it */
export function withGame(scene: Scene, layout: Layout): Scene {
  const garden = new Garden(scene, layout.garden, layout.wild), kitchen = new Kitchen(scene, layout.cook, layout.press, layout.wild).add(layout.stations ?? []);
  const all = marketsOf(layout).map((t) => t.market), on = (p: { x: number; z: number; yaw?: number }) => ({ x: p.x, y: scene.heightAt(p.x, p.z), z: p.z, yaw: p.yaw ?? 0 });
  const stall = all.length ? [{ name: "market-stall", parts: marketStall(), at: all.map(on) }, { name: "notice-board", parts: noticeBoard(), at: all.map((m) => on(boardAt(m))) }] : [];
  return {
    ...scene,
    kinds: () => [...scene.kinds(), ...smoothKinds([...garden.kinds(), ...kitchen.kinds(), ...stall])],
    game: (host) => new CozyGame(host, scene, layout, garden, kitchen),
  };
}

/** the layers the game draws: what changes slowly, and what moves every frame */
/** what each level of the home island adds, told when you reach it (game/estate.ts) */
const ESTATE_NEWS: Record<number, string> = {
  2: "The kitchen gets walls and a tiled roof, and a skiff ties up at your pier. A store shed and a new garden plot are yours to place.",
  3: "A scullery with a second oven and a big copper, and a fishing boat moored at your pier. A stone granary and a wheat plot are yours to place.",
  4: "A canning hall with a boiler and a canning line, a stone quay with a crane and a trading cog alongside. A cannery and a fifth plot are yours to place.",
};
const L_GARDEN = 0, L_MOVING = 1, L_DRY = 2, L_MOORED = 3, L_MOORED_DRY = 4, L_LIFE = 5, L_STORES = 6, L_OLIVES = 7, L_HOME = 8, L_CREW = 9, L_POTS = 10, L_COMB = 11, L_YARD = 12, L_NIGHT = 13, L_EXTRA = 14;
/** cut stalks to one wheat (or one flower) in the bag: a swing cuts dozens; and when a mown field stands again (s: a day) */
/** a crop's seasons, in a few words; and a packet of seed's */
const seasonsText = (c: CropSpec) => setting.plain ? c.seasons.join(" and ") : `${c.seasons.map((s) => SEASONS.find((x) => x.id === s)!.icon).join("")} ${c.seasons.join(" and ")}`;
const seedNote = (item: string) => { const c = CROPS.find((x) => x.seed === item); return c ? `${inSeason(c.crop, sky.season) ? "✓ In season" : "Out of season now"}: ${seasonsText(c)}` : ""; };
/** what things are worth at the usual price */
const worth = (items: Record<string, number>) => Object.entries(items).reduce((v, [k, n]) => v + n * priceOf(k), 0);
/** what makes a bed on the ground, and how much of it */
const BEDDING = ["Leaves", "Hay"], BED_OF = 8;
const SHEAF = 30, REGROW = 1440;
/** hunger drains this much slower for a day after a night in your own bed */
const RESTED = 0.7;

/** the game on the island you are on now (sailing to another island makes a new one) */
let live: CozyGame | null = null;
/** a barrel, standing about or aboard */
type Barrel = { kind: string; items: Record<string, number>; tag?: string };
/** a ship laid up in the boatyard, as the save keeps her: her class, and all that is aboard */
type Laid = { id: string; hold: Cargo[]; deck: Cargo[]; stock: BeastSave[]; crew: number };

class CozyGame implements Game {
  layers: { mesh: Float32Array; v: number; dry?: boolean; people?: boolean; built?: boolean }[];
  /** every boat: the rowboat on the beach first, then those moored in the harbours */
  private boats: Boat[];
  /** the one you are in (or were last in) */
  private boat: Boat;
  /** the boats drawn as one still mesh, rocked by the swell on the GPU (rebuilt when one leaves or joins) */
  private moored = new Set<Boat>();
  private sea: SeaLife;
  /** firelight, lanterns, fireflies and the glowing sea (game/nightlife.ts) */
  private nightLife: NightLife;
  private wind: Wind = { x: -1, z: 0, k: 0.8 };
  /** seconds till the next word about the sails, and whether going upwind was explained (once is enough: the compass says it too) */
  private sailT = 0; private upwindSaid = false;
  private fishing: Fishing;
  private hud = new Hud();
  /** the compass, the rigging buttons and the chart (game/helm.ts) */
  private helm: Helm = sharedHelm();
  /** each boat's paint and fittings (the shipwright's work), by class */
  private looks: Record<string, Look> = {};
  /** how long the chart has been out (the character takes it out first) */
  private mapT = 0;
  /** the galley stove on your ship (a cooking spot that sails with her) */
  private galley: Spot | null = null;
  /** where you sleep tonight (your bed at home, or a bunk aboard): read each frame, a ship moves */
  private bedOf: (() => Bed) | null = null;
  /** a storm's seas wash crates off the deck now and then */
  private washT = 20;
  private time = 0;
  private hunger = 80;
  /** water and sleep (The Realm: game/survival.ts); the clock when they were last looked at, and which need wears you down */
  private vit = new Vitals(); private vitAt = -1; private worn: string | null = null;
  private seated = false;
  /** sitting on a bench, a stool, a pew or a table's edge, and where you stood before (to stand up there again) */
  private sitting: { spot: SeatSpot; from: { x: number; y: number; z: number }; armed: boolean } | null = null;
  private landing: number[] | null = null;
  private castTo: [number, number, number] | null = null;
  private scanT = 0; private saveT = 0;
  /** the oars' stroke (cycles) and how hard you pull; the tiller's swing (rad): the player character follows them */
  private rowPh = 0; private rowPull = 0; private tillerA = 0;
  private panel: { kind: "place"; title: string; rows: () => PlaceRow[]; at: { x: number; z: number } | null } | { kind: "sky" } | { kind: "roads"; id: string | null } | { kind: "calendar" } | { kind: "bag"; tab?: PackTab; pick?: string; hold?: string } | { kind: "cook"; spot: Spot; mix?: Mix } | { kind: "tour" } | { kind: "box"; box: Box; aboard?: Boat; put?: boolean } | { kind: "cargo"; boat: Boat } | { kind: "well"; boat: Boat } | { kind: "market"; tab: "sell" | "goods" | "shop" | "only" | "decor" | "boats" | "up" | "crew" | "jobs" } | { kind: "jobs" } | { kind: "depot"; tab: "have" | "in" | "bag" } | { kind: "prices" } | { kind: "path" } | { kind: "boats" } | { kind: "boathouse" } | { kind: "ferry" } | { kind: "book" } | { kind: "talk"; who: Talker; by: TalkInteraction; talk: Talk; node: string }
    | { kind: "decor" } | { kind: "pick"; slot: string } | { kind: "wright"; boat: string; section: WrightSection | null } | { kind: "collection" } | { kind: "fair" } | { kind: "standings" } | { kind: "saves"; tab: "save" | "load" } | null = null;
  /** the purse, and your ship (one at a time, besides the rowboat: a bigger one takes the smaller in part exchange) */
  private coins = 0;
  /** the rod you own (index in catches.ts RODS): bought on the upgrade path */
  private rod = 0;
  private ship: Boat | null = null;
  private property: Property | null = null;
  private decks: Decks;
  /** setting things down aboard (game/loading.ts), and the animal in your arms */
  private loader = new Loader();
  private armful: Beast | null = null; private armfulTris: number[] = [];
  /** the hired hands, drawn on your ship's deck */
  private crewMen: Character[] = [];
  /** crates, barrels and oil jars, and the one in your arms */
  private stores: Stores;
  private grove: OliveGrove;
  private vines: Vines; private flock: Flock; private barn = new Barn(); private dawnT = 0; private regrowT = 0;
  /** the bedroll, laid out for tonight */
  private camp: Bed | null = null;
  /** where the character stood and faced last frame (the carried box goes in its arms) */
  private body = { x: 0, y: 0, z: 0, yaw: 0, t: -1 };
  /** the optional tour for new players (asked on the first visit; ❓ brings it back) */
  private tour: Tour;
  /** takes this game's page-wide listeners away when you sail on (dispose) */
  private off = new AbortController();
  private fishWas = "idle";
  private warnedHungry = false;
  /** more going on here (layout.extras): each draws one layer after the game's own */
  private extras: Extra[] = [];
  private ctx: ExtraCtx;
  /** ... and what a place of the town can do (game/places.ts), and what can be done where you stand */
  private pctx: PlaceCtx; private here: PlaceAct[] = []; private bedPaid = false;
  /** the tools slot: what you own and what is in your hand (game/kit.ts) */
  private kit = this.twoHands(new Kit());
  private pots: Pots;
  /** the fishing net (game/net.ts), and the boat it is towed by */
  private trawl: Net = new Net(); private towing: Boat | null = null;
  /** the ship laid up in the boatyard (the other of your two), as the save keeps her */
  private laid: Laid | null = null;
  /** how old the fresh food in your bag is, and the counts last seen (game/pantry.ts); the same for each box */
  private ages: Record<string, number> = {}; private seenBag: Record<string, number> = {};
  private boxSeen = new Map<number, Record<string, number>>();
  private spoilSaid: Record<string, number> = {};
  private pantryT = 0;
  /** builder tools were open last frame (the engine's tool bar has the hand then) */
  private devWas = false;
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
  private faintT = -1; private faintText = ""; private faintLag = 0;
  private faintGo: (() => void) | null = null;
  /** the trees, bushes, flowers, fences, paths and garden furniture you put out on your home isle (game/yard.ts) */
  private yard: Yard;
  /** the home's decorations (game/decor.ts) and the collectables found and won */
  private decor = new Decor();
  /** build mode (game/build.ts): putting out the yard's things and the house's decorations, with a ghost and snapping */
  private build: Build;
  /** the building pieces you have put up, where the land takes them (game/pieces.ts) */
  private pieces: Pieces | null = null;
  private canBuildWas = false; private buildWas = false;
  /** the shore's finds today (game/beachcomb.ts), and what was picked on each island which day */
  private comb: Beachcomb | null = null;
  /** the customers' orders filled, by the day (game/customers.ts) */
  private served: Record<string, number> = {};
  private combSave: Record<string, { day: number; taken: number[] }> = {};
  /** the fishing contest you have signed up for (game/festivals.ts), and the year each keepsake and contest was last had */
  private entry: Entry | null = null;
  private festYear: Record<string, number> = {};
  private festSaid = "";
  /** asleep in your bed (seconds in, and whether the night has been skipped yet), dancing at a fair */
  private sleeping: { t: number; done: boolean; faded: boolean; nap: boolean } | null = null;
  /** the ferry at the dock, and your ride on her: to which island (null: coming in from the last one) */
  private ferry: Ferry | null = null;
  /** the delivery jobs: the notice board, the passengers (game/jobdesk.ts) */
  private desk: JobDesk;
  private ride: { to: string | null; paid: number } | null = null;
  private dancing: { t: number; armed: boolean } | null = null;
  /** rested till this moment (days × 24 + hour); up past midnight */
  private restedUntil = -1;
  private tired = false;
  /** sound: how far you have walked since the last footstep, the last oar stroke, the lightning seen, how much sea is near */
  private stepD = 0; private fallsWas = 0; private stepAt = [0, 0]; private oarWas = 0; private flashWas = 0; private seaNear = 0; private seaT = 0; private swamWas = false;

  constructor(private h: GameHost, private scene: Scene, private layout: Layout, private garden: Garden, private kitchen: Kitchen) {
    Object.assign(h.icons, ICONS, PARCEL_ICONS);
    for (const y of YARD) h.icons[y.item] = y.icon;
    this.yard = new Yard(scene);
    const moorings: BoatSpec[] = layout.moorings ?? [];
    this.boats = [new Boat(scene, { ...layout.beach, paint: hex("#c0452f"), rig: "oars", beached: scene.heightAt(layout.beach.x, layout.beach.z) > scene.waterY, id: "rowboat", seaworthy: 0, owned: true, crates: FLEET[0]!.crates, beasts: FLEET[0]!.beasts }), ...moorings.map((m) => new Boat(scene, m))];
    this.boat = this.boats[0]!;
    const hb = layout.harbour;
    this.sea = new SeaLife(scene, hb ? [{ x: hb.x + 15, z: hb.z + 3 }, { x: hb.x, z: hb.z + 52 }] : layout.schools ?? [], layout.water, () => layout.fishery);
    this.fishing = new Fishing(scene, {
      circle: (o) => this.hud.circle(o), cancelCircle: () => this.hud.cancelCircle(), say: (t, s) => this.hud.say(t, s), tug: (on) => this.hud.tug(on),
      caught: (s, cm, n) => {
        const first = logCatch(s.name, cm), lucky = Math.random() < PERK.extraFish(this.ranks.level("fisher")) ? 1 : 0;
        if (lucky) { give(this.h.inventory, s.item, lucky); n += lucky; this.h.showInventory(); }
        this.earn("fisher", n * priceOf(s.item) * WORTH.caught);
        const size = gradeOf(s, cm);
        if (size) this.tour.event("caught-big");
        this.hud.caught(size === "prize" ? "🏆" : s.icon, `${size === "prize" ? "Prize " : size === "big" ? "Big " : ""}${size ? s.name.toLowerCase() : s.name}`, `${cm} cm · +${n} ${ICONS[s.item] ?? ""} ${s.item}${first ? " · new in your 📖 catch book!" : ""}`);
        this.tour.event("caught"); if (first) this.tour.event("catch-new");
        this.contestCatch(s.name, cm);
        this.layout.fishery?.took(this.who.x, this.who.z, 1, s.water === "sea" && s.deep >= 6);
        sfx("caught");
      },
      fishNear: (x, z) => this.fishNear(x, z),
      sea: () => this.seaNow,
    }, layout.water, layout.ground);
    const empty = (dry = false) => ({ mesh: new Float32Array(0), v: 0, dry });
    this.layers = [empty(), empty(), empty(true), empty(), empty(true), empty(), empty(), empty(), empty(), empty(), empty(), empty(), empty(), empty()];
    this.nightLife = new NightLife(scene, layout.isle ?? "porto", new URLSearchParams(location.search).get("glow") === "1" || !!layout.glow, setting.lake);
    if (layout.home) {
      const jars = layout.jars ?? { x: (layout.cook.x0 + layout.cook.x1) / 2 + 3.2, z: (layout.cook.z0 + layout.cook.z1) / 2, yaw: 0 }, g = layout.garden;
      this.property = new Property(scene, layout.home, jars, {
        barn: layout.barn ?? null,
        smoke: layout.grounds ? null : layout.smoke ?? { x: (layout.cook.x0 + layout.cook.x1) / 2 - 6, z: (layout.cook.z0 + layout.cook.z1) / 2, yaw: 0 },
        rack: layout.grounds ? null : layout.rack ?? { x: (layout.cook.x0 + layout.cook.x1) / 2 - 3.2, z: (layout.cook.z0 + layout.cook.z1) / 2, yaw: 0 },
        compost: layout.grounds ? null : layout.compost ?? { x: g.x1 + 1.1, z: g.z0 + 0.9, yaw: 0 },
      });
      if (layout.estate) this.property.estate = new Estate(scene, layout.estate);
      this.property.decorate = (tier) => decorTris(tier, this.decor.at, this.decor.turn, this.build?.hiddenSlot ?? null);
    }
    this.pots = new Pots(scene, layout.water);
    this.stores = new Stores(startBoxes(scene, layout), layout.isle ?? "home");
    if (scene.window) this.stores.gather(scene.window, scene.spawn, scene.heightAt);
    this.decks = new Decks(() => this.boats, this.property, this.stores, this.yard, (x, y, z) => { for (const e of this.extras) { const t = e.topAt?.(x, y, z); if (t !== undefined && t !== null) return t; } return null; });
    // (an island that doesn't list its olive trees: every one standing in its world)
    this.grove = new OliveGrove(layout.olives ?? (h.world.standing.length ? h.world.standing.map((s) => ({ kind: s.kind, at: s.from })) : h.world.things).filter((t) => /^olive-\d$/.test(t.kind)).map((t) => ({ x: t.at.x, y: t.at.y, z: t.at.z, yaw: t.at.yaw, scale: t.at.scale ?? 1, seed: 91 + +t.kind.slice(6) })));
    if (h.world.standing.length) this.grove.settle(h.world.standing);
    this.vines = new Vines(h.world.things.filter((t) => /^vines-\d+$/.test(t.kind)).map((t) => t.at));
    this.flock = new Flock(layout.isle ?? "home", this.vines);
    // (the treading vat, where the scene has one)
    for (const t of h.world.things) if (t.kind === "vat") this.kitchen.spots.push({ at: "vat", x: t.at.x, y: t.at.y, z: t.at.z, yaw: t.at.yaw });
    h.world.sheaf = SHEAF; if (scene.gives) h.world.gives = (kind) => scene.gives!(kind, seasonOf(this.seaNow.season).id);
    const self = this;
    this.ctx = {
      host: h, get seated() { return self.seated; }, get boat() { return self.boat; },
      specOf: (b) => b.spec, ship: () => self.ship,
      say: (t, secs) => self.hud.say(t, secs), save: () => self.save(),
      handOver: () => { const b = self.stores.carried; if (!b) return null; self.stores.remove(b); return { kind: b.kind, items: b.items, ages: b.ages }; },
      coins: () => self.coins, clock: () => ({ day: self.wx.day, hour: self.wx.hour }), hush: () => self.arms?.hush ?? 1,
      pay: (n) => { if (self.coins < n) return false; self.pay(-n); return true; },
      buzz: (ms) => buzz(ms), cooking: (s) => self.kitchen.busy(s),
      hurt: (by, x, z, how) => self.hurt(by, x, z, how), riding: () => self.saddled?.driverSeat!().speed ?? null, away: () => !!self.sleeping || !!self.ride || (!!self.driver && !self.saddled) || self.faintT >= 0 || self.hud.panelOpen || self.h.mode() !== "walk",
      friends: () => self.friends, seat: () => self.netSeat, person: (name) => self.named(name)?.t ?? null,
    };
    this.extras = layout.extras?.() ?? []; if (this.thrown) this.extras.push(this.thrown);
    const place: Omit<PlaceCtx, keyof ExtraCtx> = {
      get me() { return self.who; }, get bag() { return self.h.inventory; }, get hunger() { return self.hunger; }, get stores() { return self.stores; },
      give: (k, n) => { give(this.h.inventory, k, n); this.h.showInventory(); this.toolUi(); },
      holds: () => this.boats.filter((b) => layout.harbours && b.spec.owned && b.afloat).map((b) => ({ load: [...b.hold, ...b.deckLoad] as Box[], x: b.x, z: b.z, hand: (x) => b.takeAll(new Set([x as Cargo])) })),
      take: (k, n) => { const b = this.h.inventory; if (n <= 0 || (b[k] ?? 0) < n) return false; b[k]! -= n; if (b[k]! < 1e-6) delete b[k]; this.h.showInventory(); this.toolUi(); return true; },
      paid: (n) => { this.pay(n); this.earn("trader", n); buzz([15, 30, 15]); },
      feed: (n) => { this.hunger = Math.max(1, Math.min(100, this.hunger + n)); if (n < 0) this.vit.drink(n * 0.6); }, // (hungry work is thirsty work)
      drink: (n) => { if (n === "fill") this.vit.fill(this.drinks); else this.vit.drink(n); this.tour.event("drink"); },
      barrel: () => !!this.toFill(), fillBarrel: () => this.fillBarrel(this.toFill()),
      rest: (hours) => { this.vit.rest(hours * 4); this.restedUntil = Math.max(this.restedUntil, this.wx.day * 24 + this.wx.hour + hours); this.tired = false; },
      panel: (title, rows, at = true) => this.open({ kind: "place", title, rows, at: at ? { x: this.who.x, z: this.who.z } : null }),
      close: () => this.open(null), meet: (name) => { const w = this.named(name); if (w) this.talkTo(w.t, w.by); },
      sleep: (bed) => { this.bedPaid = true; this.goToSleep(() => bed); },
      put: (x, y, z, yaw) => { const p = this.who; this.fishing.stop(); p.x = x; p.y = y; p.z = z; p.vy = 0; p.yaw = yaw; for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05; this.scanT = 0; },
      can: () => (!this.kit.has("can") ? "none" : this.kit.water < this.kit.canSize ? "low" : "full"), fillCan: () => this.fillCan(),
      has: (d) => this.deeds().has(d) || this.ownGear().has(d), gain: (d) => { this.deeds().add(d); this.gotGear(d); this.refreshGoal(true); this.save(); this.tellDo("deed", this.who.x, this.who.z, { id: d }); }, rank: (p) => this.ranks.level(p), mends: (who) => this.mendRows(who), renews: (id) => this.renews(id), renew: (id) => this.renew(id), forged: () => this.levelled(this.arms?.forged() ?? null),
      owns: (t) => this.kit.has(t), wield: (t) => { this.inHand(t); this.h.swing?.(); },
      learnTool: (t) => { this.kit.own.add(t); this.inHand(t); this.tellDo("tool", this.who.x, this.who.z, { id: t }); },
      icon: (k) => iconOf(k) ?? h.icons[k] ?? "📦", sound: (n) => sfx(n), done: (what) => this.tour.event(what),
      heave: (times, done) => { let met = 0, n = times; const pull = () => this.hud.circle({ where: "reel", secs: 1.25 + RODS[this.rod]!.ease, done: (g) => { if (g === "miss") { buzz([40, 30, 40]); sfx("snap"); } else { met++; buzz(g === "perfect" ? 30 : 18); sfx("reel"); } if (--n > 0) setTimeout(pull, 480); else done(met / times); } }); setTimeout(pull, 500); },
      caught: (icon, title, text) => { this.hud.caught(icon, title, text); sfx("caught"); buzz([20, 40, 20]); }, keep: (id) => { const first = !this.decor.has(id); this.decor.give(id); return first; },
    };
    place.fire = () => { const no = this.extras.reduce<string | null | undefined>((r, x) => (r === undefined && x.layFire ? x.layFire(this.pctx) : r), undefined); if (no) this.hud.say(no, 2.4); this.scanT = 0; return no === null; };
    this.pctx = Object.defineProperties({} as PlaceCtx, { ...Object.getOwnPropertyDescriptors(this.ctx), ...Object.getOwnPropertyDescriptors(place) });
    { const a = this.animalExtra(); if (a) { a.shorn = (id) => this.flock.shorn(id, this.time); a.ground = (x, y, z) => this.footing(x, y, z); } }
    for (const t of marketsOf(layout)) this.extras.push(teller(t.market, t.isle, scene.heightAt)); // (someone behind every market's counter)
    const mart = () => this.mart;
    if (layout.ferry) { this.ferry = new Ferry(scene, layout.ferry); this.boats.push(this.ferry.boat); this.extras.push(this.ferry); }
    this.desk = new JobDesk({
      scene, get isle() { return layout.towns ? mart().isle : layout.isle ?? "home"; }, get market() { return mart().market; }, jobs: !setting.lake, // (one town: nowhere to carry anything)
      stores: this.stores, stand: layout.ferry?.stand ?? null,
      bag: () => this.h.inventory, bagChanged: () => { this.h.showInventory(); this.toolUi(); },
      boats: () => this.boats.filter((b) => b.spec.owned), ship: () => this.ship, shipClass: () => this.holdings().ship ?? undefined, shipAtQuay: () => this.shipAtQuay(),
      aboard: () => { const b = this.seated ? this.boat : this.decks.under(this.who); return b?.spec.owned ? b : null; },
      clock: () => ({ day: this.wx.day, hour: this.wx.hour }),
      pay: (n) => this.pay(n), say: (t, secs) => this.hud.say(t, secs), cheer: () => { buzz([15, 30, 15]); sfx("bell"); },
      clear: (x, y, z) => !this.h.world.solid(x, y, z) && !this.decks.solid(x, y, z),
      event: (id) => this.tour.event(id), refresh: () => this.refreshPanel(), trade: () => this.trade, tomorrow: () => PERK.tomorrow(this.ranks.level("trader")), delivered: (pay, contract) => this.earn("trader", pay * (contract ? WORTH.contract : WORTH.job)),
      ranks: () => PATHS.reduce((n, p) => n + this.ranks.level(p), 0),
      feasted: () => { this.hunger = 100; this.vit.water = 100; this.restedUntil = Math.max(this.restedUntil, this.wx.day * 24 + this.wx.hour + 24); this.save(); },
      gift: (id) => { this.decor.give(id); const it = itemOf(id); return it ? `A gift: ${it.icon} ${it.name}, in your 🐚 collection` : ""; },
      carts: () => (setting.lake ? this.cartsBy() : []), townJobs: (isle) => layout.townJobs?.(isle) ?? 0, pays: (k) => (this.property?.owned.has(carvedRune("speech")) && !layout.sold?.(k) ? SPEECH_PAYS : 1),
      network: () => this.network, depot: (isle) => this.ownsDepot(isle), trader: () => this.ranks.level("trader"), fromDepot: (k, n) => { this.depotMove(k, -n); }, prices: () => this.open({ kind: "prices" }),
    });
    this.extras.push(this.desk);
    this.extras.push(this.helperFolk = new HelperFolk(scene.heightAt, () => this.pctx.panel("🤝 Your helpers", () => this.helperRows())));
    for (const _ of this.extras) this.layers.push(empty());
    this.hud.onBag = () => this.open(this.panel?.kind === "bag" ? null : { kind: "bag" });
    this.hud.onDrag = (dx, dy) => { if (this.hud.holding === "draw" || (this.hud.holding === "strike" && this.kit.held === "throw")) { const q = h.player; q.yaw -= dx * 0.006; q.pitch = Math.max(-1.5, Math.min(1.5, q.pitch - dy * 0.006)); } };
    this.hud.onTool = () => (this.kit.hands ? this.tapHand(this.mainSide()) : this.showTray(!this.hud.trayOpen));
    this.hud.onOff = () => this.tapHand(other(this.mainSide()));
    this.hud.onSeed = () => { if (this.kit.held === "spade") { this.open(null); this.build.toggle(); return; } this.kit.nextSeed(this.h.inventory); buzz(8); this.toolUi(); };
    if (layout.pieces) this.pieces = new Pieces(new PieceKit(layout.pieces.defs), () => this.pieceLand(), `${setting.save}pieces-1:${layout.isle ?? "home"}`);
    this.build = new Build({
      scene, yard: this.yard, decor: this.decor,
      pieces: this.pieces,
      aim: (eye, d, max) => {
        const hit = this.h.world.raycast(eye, d, max); if (!hit || hit.t === undefined) return null;
        const p = [eye[0]! + d[0]! * hit.t, eye[1]! + d[1]! * hit.t, eye[2]! + d[2]! * hit.t] as [number, number, number], n = [0, 0, 0] as [number, number, number];
        n[hit.axis] = hit.sign;
        return { p, n, onPiece: !!this.pieces?.at(p, 0.25) };
      },
      property: () => this.property ?? null, who: () => this.who, bag: () => this.h.inventory, icon: (k) => this.h.icons[k] ?? "🌳",
      rayDir: (ndc) => this.h.rayDir(ndc),
      groundAt: (eye, d, max) => { const hit = this.h.world.raycast(eye, d, max); return hit && hit.t !== undefined ? [eye[0]! + d[0]! * hit.t, eye[1]! + d[1]! * hit.t, eye[2]! + d[2]! * hit.t] : null; },
      blocked: (a, b, c) => this.h.world.solid(a, b, c) || this.decks.solid(a, b, c) || !!this.property?.inside(a, c) || !!this.property?.estate?.storeAt(a, c) || this.garden.plants.some((pl) => Math.abs(pl.x - a) < 0.8 && Math.abs(pl.z - c) < 0.8),
      keepClear: (x, z) => { const G = this.layout.grounds; return !!G && (within(x, z, G.plan.foundation, 0.3) || !!G.under(x, z, 0.3)); },
      grounds: this.h.reshape ? layout.grounds ?? null : null,
      waiting: () => this.waiting(), wilds: () => this.wilds(), standing: (r, but) => this.standingIn(r, but),
      grew: (id) => { const s = this.h.world.standing.find((o) => wildName(o.kind, o.from) === id); return s ? [s.from.x, s.from.z, s.from.yaw] : null; },
      model: (id) => this.pieceModel(id),
      wallAt: (eye, d, max) => this.property?.rayHit(eye, d, max) ?? null,
      rearranged: (id, was, at, box) => this.rearranged(id, was, at, box),
      land: this.h.reshape ? layout.land ?? null : null,
      busy: (x, z, how, but) => this.inTheWay(x, z, how, but),
      reshaped: (box) => {
        this.h.reshape?.(box);
        this.grove.settle(this.h.world.standing); this.comb?.settle(); this.helm.repaint();
      },
      clearPlants: (box) => this.h.clearPlants?.(box),
      say: (t, secs) => this.hud.say(t, secs),
      bagChanged: () => { this.h.showInventory(); this.toolUi(); },
      homeChanged: () => this.property?.build(),
      chose: (k) => { this.kit.yard = k; },
      done: (op) => { this.save(); this.toldBuild(op); },
      event: (id) => this.tour.event(id),
      list: () => this.open({ kind: "decor" }),
    });
    this.helm.act = (id) => { if (live === this || !live) this.rigAct(id); };
    if (!seaChart()) setSeaChart({ here: "here", rough: () => 0, isles: [{ id: "here", name: scene.label ?? "The island", at: [0, 0], r: scene.half * 0.6, half: scene.half, near: true, heightAt: (x, z) => scene.heightAt(x, z) - scene.waterY, groundColor: (x, z) => scene.groundColor(x, z) }] });
    this.freshSky = !weather;
    this.wx = weather ??= new Weather();
    this.load(); pageStart = false;
    const w = h.world;
    this.landDelivery();
    if (layout.finds) this.comb = new Beachcomb(scene, layout.isle ?? "home", () => false, layout.finds.perDay, layout.finds);
    else if (!setting.lake) this.comb = new Beachcomb(scene, layout.isle ?? "home", (x, y, z) => !!w.raycast([x, y + 2.5, z], [0, -1, 0], 2.3), layout.wild && !layout.whole ? 6 : 3); // (nobody else walks the islets' beaches)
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
    (window as unknown as { __game?: unknown }).__game = this; // (for tests and screenshots)
    const keep = () => { if (live === this) this.save(); }, signal = this.off.signal;
    addEventListener("pagehide", keep, { signal });
    addEventListener("beforeunload", keep, { signal });
    addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") keep(); }, { signal });
    addEventListener("keydown", (e) => { if (live === this && (e.ctrlKey || e.metaKey) && e.code === "KeyS") { e.preventDefault(); this.quickSave(); } }, { signal });
    // sailed in from another island: in that boat, under way (your ship, with its hold and hands, if it was her)
    const came = layout.arrive?.();
    if (came && !came.ship && came.spec.id === "rowboat") { // rowed in: this island's own rowboat is the one you came in (not a second one beside it)
      const r = this.boats[0]!;
      r.recall({ x: came.spec.x, z: came.spec.z, yaw: came.spec.yaw }); r.speed = came.speed;
      for (const c of came.hold) r.stow(c);
      r.stock = came.stock ?? [];
      this.boat = r; this.seated = true; this.moored.clear();
    } else if (came) {
      const b = new Boat(scene, came.spec); b.speed = came.speed;
      for (const c of came.hold) b.stow(c);
      b.stock = came.stock ?? [];
      b.crew = came.crew;
      if (came.ship) { if (this.ship) this.boats = this.boats.filter((o) => o !== this.ship); this.ship = b; }
      this.boats.push(b); this.boat = b; this.seated = true; this.moored.clear();
    }
    // walked in from the next section with a box in your arms
    const box = layout.carryIn?.();
    if (box) this.stores.lift(this.stores.add({ ...box, x: this.who.x, y: this.who.y, z: this.who.z, yaw: 0 }));
    if (came) this.desk.sailedIn(this.boat);
    // in on the ferry: aboard her still, coming in to the dock
    if (ferried && this.ferry && !came) { this.ride = { to: null, paid: 0 }; this.ferry.arrive(() => this.ashore()); this.faceBow(); }
    ferried = false;
    // home without your ship (rowed, or by the ferry): she has been brought round, and lies at your dock
    const brought = this.property && !this.ship ? this.fetchShip() : null;
    this.desk.settle(); this.desk.price(); this.desk.sweep();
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
    this.helm.onCard = () => (this.panel ? this.open(null) : this.vitalsPanel());
    this.hud.onRank = () => this.open(this.panel?.kind === "roads" ? null : { kind: "roads", id: null });
    this.hud.onCoins = () => setting.roads ? this.hud.onRank() : this.open(this.panel?.kind === "path" ? null : { kind: "path" });
    this.hud.onGuide = () => (this.toMark ? this.rigAct("map") : this.quests());
    if (setting.wayfind) this.ways = new Wayfinder(() => { this.hud.sheet(false); this.rigAct("map"); });
    this.hud.onVitals = () => (this.panel ? this.open(null) : this.vitalsPanel());
    this.hud.onSky = () => this.open(this.panel?.kind === "sky" ? null : { kind: "sky" });
    const entry = {
      build: [{ label: "🔨 Build mode", go: () => { this.open(null); this.build.enter(); } }],
      path: [{ label: "🏝 Island upgrades", go: () => this.open({ kind: "path" }) }],
      roads: setting.roads ? [{ label: "🎖️ Ranks", go: () => this.open({ kind: "roads", id: null }) }] : [],
      quests: this.extras.some((x) => x.log) ? [{ label: "🛡️ Quests", go: () => this.quests() }] : [],
      work: layout.work ? [{ label: "📜 Town work", go: () => this.pctx.panel("📜 Town work", () => layout.work!(this.pctx), false) }] : [],
      jobs: [{ label: JOBS, go: () => this.open({ kind: "jobs" }) }],
      prices: [{ label: setting.lake ? "📈 Market prices" : "📈 Island prices", go: () => this.open({ kind: "prices" }) }],
      boats: setting.lake && !layout.harbours ? [] : [{ label: layout.harbours ? "⛵ Your boats" : "⛵ Boats & dock", go: () => this.open({ kind: "boats" }) }],
      arms: this.arms ? [{ label: "⚔️ Arms, armor & skills", go: () => this.armsPanel() }] : [],
      calendar: [{ label: "🗓️ Planting calendar", go: () => this.open({ kind: "calendar" }) }],
      book: [{ label: "📖 Catch book", go: () => this.open({ kind: "book" }) }],
      comb: this.comb ? [{ label: "🐚 Collection", go: () => this.open({ kind: "collection" }) }] : [],
      me: [{ label: "🧑 My character", go: () => { this.open(null); void openCreator({ first: false }); } }],
      emotes: h.emotes ? [{ label: "😊 Emotes", go: () => { this.open(null); h.emotes!(); } }] : [],
      saves: [{ label: "💾 Save & load", go: () => this.open({ kind: "saves", tab: "save" }) }],
      map: setting.map ? [{ label: "🗺 Map", go: () => { this.open(null); this.rigAct("map"); } }] : [],
      together: h.together && setting.together ? [{ label: "🎮 Play together", go: () => { this.open(null); h.together!(); } }] : [],
      online: h.online && setting.online ? [{ label: "🌐 Play online", go: () => { this.open(null); h.online!(); } }] : [],
      touch: h.touchy ? [{ label: "👆 Touch controls", go: () => { this.open(null); editTouch(); } }] : [],
      keys: setting.keyMap ? [{ label: "⌨️ Keys and mouse", go: () => { this.open(null); openKeyPanel(); } }] : [],
      pad: setting.padMap ? [{ label: "🎮 Controller buttons", go: () => { this.open(null); openPadPanel(); } }] : [],
      heard: [{ label: "💬 Recent messages", go: () => this.heard() }],
      dev: [{ label: "🛠 Builder tools", go: () => document.body.classList.toggle("g-dev"), on: () => document.body.classList.contains("g-dev") }],
      unstuck: [{ label: "🧭 Unstuck me", go: () => this.unstick() }],
      fresh: [{ label: "🔄 Start a new game", go: () => this.startOver(), warn: true }],
    }, E = entry;
    if (setting.wayfind) this.hud.menu([
      ...E.map, ...E.roads, ...E.quests, ...E.work, ...E.build,
      { tab: "Town" }, ...(setting.roads ? [] : E.path), ...E.jobs, ...E.prices, ...E.boats, ...E.calendar,
      { tab: "You" }, ...E.arms, ...E.me, ...E.book, ...E.comb, ...E.emotes, ...E.together, ...E.online,
      { tab: "Settings" }, soundControls(), ...E.touch, ...E.keys, ...E.pad, "night", "cam", "view", "gfx", ...E.dev,
      { tab: "Game" }, ...E.saves, ...E.heard, "g-tour", ...E.unstuck, ...E.fresh,
    ]);
    else this.hud.menu([
      ...E.build, ...E.path, ...E.quests, ...E.work, ...E.jobs, ...E.prices, ...E.boats, ...E.arms, ...E.calendar, ...E.book, ...E.comb, ...E.me, ...E.emotes, ...E.saves, ...E.map, ...E.together, ...E.online, ...E.touch, ...E.keys, ...E.pad,
      soundControls(), "night", "cam", "view", "gfx", "g-tour", null, ...E.dev, ...E.unstuck, ...E.fresh,
    ]);
    if (!this.tour.on && !document.getElementById("t-ask")) this.hud.say(setting.lake ? "Fish the lake, grow, cook, trade ✨" : "Push the boat out, fish, pick, cook ✨", 3);
    { const G = this.layout.grounds, l = G ? this.waiting().filter((id) => G.fresh(id)) : [];
      if (l.length && !this.tour.on) this.hud.say(`📦 Waiting for a place: ${l.map((id) => G!.nameOf(id).toLowerCase()).join(", ")}. Press 🔨 to put ${l.length > 1 ? "them" : "it"} where you like`, 5); }
    if (brought) this.hud.say(`${brought.icon} Your ${brought.name.toLowerCase()} has been brought round to your dock`, 4);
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
      get touchy() { return h.touchy; },
      me: () => ({ x: h.player.x, z: h.player.z, yaw: h.player.yaw, swimming: h.player.swimming, riding: h.riding() }),
      boat: () => ({ seated: this.seated, sails: this.boat.sails, speed: Math.abs(this.boat.speed), x: this.boat.x, z: this.boat.z }),
      rowboat: () => { const r = this.boats[0]!, [x, z] = r.stern; return { afloat: r.afloat, stern: { x: x!, z: z! } }; },
      bag: () => h.inventory,
      fishNear: () => this.fishNear(h.player.x, h.player.z),
      school: () => this.sea.nearestSchool(h.player.x, h.player.z),
      doors: () => h.world.doors.map((d) => (d.open ? 1 : 0)).join(""),
      door: () => nearest(h.world.doors.map((d) => ({ x: d.p[0]!, z: d.p[2]! }))),
      bike: () => nearest(scene.bikes ?? []), driving: () => !!this.driver,
      cart: () => nearest(this.extras.filter((x) => x.drive && (x as { owned?: boolean }).owned) as unknown as { x: number; z: number }[]),
      garden: () => { const at = layout.grounds?.of("plot0"); return at ? { x: at[0], z: at[1] } : mid(layout.garden); },
      wheat: () => nearest((layout.wheat ?? []).map(mid)),
      station: (at) => nearest(this.kitchen.spots.filter((s) => s.at === at)),
      harbour: () => nearest((layout.harbours ?? []).flatMap((h) => (h.desk && h.sells.length ? [h.desk] : []))),
      sailboat: () => nearest(this.boats.filter((b) => b.sails && b.afloat && b.spec.owned)),
      market: () => (layout.market ? { x: layout.market.x, z: layout.market.z } : null),
      olive: () => nearest(this.grove.trees.filter((t) => this.grove.ripe(t, this.time) >= 1)),
      animal: () => this.animalExtra()?.animalNear?.(h.player.x, h.player.z, 80, (a) => this.flock.ready(a, this.time)) ?? null,
      box: (kind) => nearest(this.stores.boxes.filter((b) => (kind ? b.kind === kind : b.kind !== "store"))),
      carrying: () => !!this.stores.carried,
      seat: () => nearest(this.seats().map((st) => ({ x: st.p[0]!, z: st.p[2]! }))),
      boathouse: () => { const b = layout.boathouse; return b ? { x: b.x + Math.sin(b.yaw) * 2.6, z: b.z + Math.cos(b.yaw) * 2.6 } : null; },
      ferry: () => { const s = layout.ferry?.stand; return s ? { x: s.x + Math.sin(s.yaw) * 1.8, z: s.z + Math.cos(s.yaw) * 1.8 } : null; },
    };
  }

  // ── saving ──
  private load() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null");
      if (s) {
        if (!s.dock) { // (a save from before docks were sold apart: the dock that stood there, and the one your ship lies at, are yours)
          s.dock = 1; s.deeds = [...new Set([...(s.deeds ?? []), ...docksOwed(new Set(s.deeds ?? []), s.ship?.id)])];
          localStorage.setItem(SAVE, JSON.stringify(s));
        }
        Object.assign(this.h.inventory, s.bag ?? {}); this.hunger = s.hunger ?? 80; if (setting.survival) { this.vit.load(s.vit); if (typeof s.hearts === "number") this.hearts = Math.max(0.3, Math.min(WHOLE, s.hearts)); } this.h.showInventory();
        this.coins = s.coins ?? 0;
        this.rod = rodTier(s.rod);
        this.time = typeof s.clock === "number" ? s.clock : 0;
        this.kit.load(s.kit);
        if (s.ages) Object.assign(this.ages, s.ages);
        for (const d of s.deeds ?? []) this.property?.owned.add(d);
        for (const c of s.clothes ?? []) this.clothes.add(c);
        this.decor.load(s.decor);
        if (s.fest && typeof s.fest === "object") { this.entry = s.fest.entry ?? null; this.festYear = s.fest.year ?? {}; }
        if (typeof s.rested === "number") this.restedUntil = s.rested;
        if (s.served && typeof s.served === "object") this.served = s.served;
        if (s.comb && typeof s.comb === "object") this.combSave = s.comb;
        if (this.freshSky) this.wx.load(s.weather);
        if (s.looks && typeof s.looks === "object") this.looks = s.looks;
        if (classOf(s.laid?.id)) this.laid = s.laid;
        if (s.net && typeof s.net === "object") for (const [k, n] of Object.entries(s.net as Record<string, number>)) give(this.h.inventory, k, n); // (left with the net out: it came aboard)
        if (this.layout.harbours) for (const o of [s.second, ...(s.fleet ?? [])]) if (classOf(o?.id) && o.id !== "rowboat") this.raise(o);
        const c = classOf(s.ship?.id);
        if (c && c.id !== "rowboat" && (!s.ship.isle || !this.layout.isle || s.ship.isle === this.layout.isle)) { // (moored at another island of a chain: not here)
          const at = this.layout.berth && typeof s.ship.x !== "number" ? berthFor(this.layout.berth, FORMS[c.id as HullId]) : { x: s.ship.x, z: s.ship.z, yaw: s.ship.yaw };
          this.newShip(c, at);
          this.ship!.setCargo(s.ship.hold, s.ship.deck); restock(this.ship!, s.ship.stock);
          if (s.ship.anchored) this.ship!.restore({ x: this.ship!.x, z: this.ship!.z, yaw: this.ship!.yaw, anchored: true });
          this.ship!.crew = s.ship.crew ?? 0;
        }
        for (const saved of s.ownedBoats ?? []) {
          if (saved.isle && this.layout.isle && saved.isle !== this.layout.isle) continue;
          if (saved.id === "rowboat") {
            const r = this.boats[0], edge = (this.layout.harbours ? this.scene.reach ?? this.scene.half : this.scene.half) - 8;
            // (left out at the edge of these waters, where you rowed away to another island: back up its beach)
            if (r && (Math.abs(saved.x) > edge || Math.abs(saved.z) > edge)) r.home();
            else if (r) r.restore(saved);
            if (r) { r.setCargo(saved.hold, saved.deck); restock(r, saved.stock); }
          } else {
            const ownedClass = classOf(saved.id);
            // (only the ship you own now, where she was saved: never an old one traded in, or a copy left behind)
            if (ownedClass && ownedClass.id !== "rowboat" && s.ship?.id === saved.id && (s.ship.isle ?? saved.isle) === saved.isle) {
              const at = { x: saved.x, z: saved.z, yaw: saved.yaw, anchored: saved.anchored };
              if (!this.ship || this.ship.spec.id !== ownedClass.id) this.newShip(ownedClass, at);
              this.ship!.restore(at);
              this.ship!.speed = saved.speed ?? 0;
              this.ship!.setCargo(saved.hold, saved.deck); restock(this.ship!, saved.stock);
              this.ship!.crew = saved.crew ?? 0;
            }
          }
        }
        if (this.layout.harbours) {
          for (const id of s.had ?? []) this.had.add(id);
          // (a save from when a bigger boat took the smaller in part exchange: those are waiting at the harbour)
          const mine = this.fleet.map((b) => b.spec.id!); this.back = Array.isArray(s.back) ? s.back : FLEET.filter((c) => c.price > 0 && !mine.includes(c.id) && past(c, mine)).map((c) => c.id);
        }
        const pos = s.pos;
        if (pageStart && pos && typeof pos.x === "number" && (pos.isle ?? "home") === (this.layout.isle ?? "home") && Math.max(Math.abs(pos.x), Math.abs(pos.z)) < (this.scene.reach ?? this.scene.half) + 60) {
          const p = this.who, was = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
          p.x = pos.x; p.y = pos.y; p.z = pos.z; p.yaw = pos.yaw ?? p.yaw; p.vy = 0;
          p.extra = this.decks; this.decks.onto(p);
          for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.1; // (a box set down where you stood since)
          if (p.stuck()) Object.assign(p, was);
        }
        // (older saves wrote one for someone standing on a deck too, always as the rowboat: those have a `pos`)
        const active = s.pos ? null : s.active;
        if (active && (!this.layout.isle || active.isle === this.layout.isle)) {
          if (active.ship && this.ship) {
            this.ship.restore({ x: active.x, z: active.z, yaw: active.yaw, anchored: active.anchored });
            this.ship.speed = active.speed ?? 0;
            this.ship.setCargo(active.hold, active.deck); restock(this.ship, active.stock);
            this.ship.crew = active.crew ?? 0;
            this.boat = this.ship; this.seated = true;
          } else {
            const r = this.boats.find((o) => o.spec.id === active.id && o.spec.owned) ?? this.boats[0]!;
            r.restore({ x: active.x, z: active.z, yaw: active.yaw, anchored: active.anchored, afloat: true });
            r.speed = active.speed ?? 0;
            this.boat = r;
            if (r.afloat) this.seated = true;
            else { const [x, z] = r.stern, p = this.who; p.x = x; p.z = z; p.y = this.scene.heightAt(x, z) + 0.05; p.vy = 0; p.yaw = r.faceBow; } // (saved sunk in the sand: she is back on her rollers, and you behind her, ready to push)
          }
        }
      }
    } catch { /* a fresh start */ }
    // (each boat in the paint and fittings the shipwright gave her)
    for (const b of this.boats) if (b.spec.owned && b.spec.id && this.looks[b.spec.id] && b.spec.look !== this.looks[b.spec.id]) b.restyle(this.looks[b.spec.id]!);
    // a pouch of seeds to start a garden with (once: a new game, or a save from before the tools slot)
    try { if (!JSON.parse(localStorage.getItem(SAVE) ?? "null")?.kit) for (const [k, n] of [["Tomato seeds", 2], ["Onion sets", 3], ["Basil seeds", 2], ["Strawberry runners", 2], ["Wheat seed", 4]] as const) give(this.h.inventory, k, n); } catch { /* private mode */ }
    this.fishing.rod = RODS[this.rod]!;
    this.loadRanks(); this.refreshGoal(true); this.hud.coins(this.coins);
    if (this.property) { this.addPlots(); this.placePieces(); this.property.build(); this.estateBoats(); }
    this.clearShip();
    // the garden, the cooking and the pots carry on from where they were (the game's clock is in the save)
    const isle = this.layout.isle ?? "home";
    this.garden.load(isle, this.time, this.farmhandAway());
    this.yard.load(isle, this.time);
    if (this.property && !this.yard.gift) { // (a start on making the island yours: once, a new game or an older save)
      this.yard.gift = true;
      for (const [k, n] of [["Apple sapling", 1], ["Tulip bulbs", 4], ["Picket fence", 6]] as const) give(this.h.inventory, k, n);
      if (!this.kit.yard) this.kit.yard = "Apple sapling";
    }
    this.kitchen.hearths(this.extras.flatMap((x) => x.hearths ?? [])); this.kitchen.load(isle); this.flock.load();
    const herd = this.animalExtra();
    for (const id of this.flock.away) herd?.takeAnimal?.(id);
    this.barn.load();
    for (const [id, k] of this.flock.kept) herd?.putAnimal?.(id, k.kind, k.x, k.y, k.z, id % 6);
    this.pots.load(isle); this.captainsShip();
    this.kit.big = this.deeds().has("bigcan");
    this.firstPack();
    this.arms?.load(); this.firstHands(); this.armKit(); if (this.arms) this.hud.arm(); if (setting.sneak) this.hud.sneak(() => { this.crouchAsk = true; });
    for (const [k, n] of Object.entries(this.h.inventory)) this.seenBag[k] = n; // (what was in the bag is as old as it was)
    this.h.setTool?.(this.kit.spec.kind);
    this.toolUi();
  }
  private save() {
    if (this.wiped || this.ride?.to) return; // (on the ferry's way out: left now, you never took her, and keep the fare)
    const sh = this.ship, cargo = this.cargoSaves(), bed = this.sleeping && this.bedOf?.(), at = this.driver?.downAt!(this.ctx) ?? this.sitting?.from ?? (bed ? { x: bed.side.x, y: bed.floor + 0.02, z: bed.side.z } : this.who); // (driving, sitting or asleep: where you would get down or up)
    const currentIsle = this.layout.isle ?? "home";
    const currentOwnedBoats = this.boats
      .filter((b) => b.spec.owned)
      .map((b) => ({
        id: b.spec.id,
        x: b.x, z: b.z, yaw: b.yaw, speed: b.speed, afloat: b.afloat, pushed: b.pushed,
        ...cargo.of(b), crew: b.crew, isle: currentIsle, anchored: b.anchored && !b.weighing,
      }));
    // (only a boat you sit in: standing on a deck, or leaning on the rowboat up on its beach, `pos` puts you back)
    const ab = this.boat, activeBoat = this.seated
      ? {
          isle: this.layout.isle ?? "home",
          ship: ab === sh,
          id: ab.spec.id,
          x: ab.x, z: ab.z, yaw: ab.yaw,
          speed: ab.speed, ...cargo.of(ab), crew: ab.crew, anchored: ab.anchored && !ab.weighing,
        }
      : null;
    // (a ship moored at another island of a chain is kept as it was saved there)
    let s0: { deeds?: string[]; ship?: { isle?: string }; ownedBoats?: { id?: string; x: number; z: number; yaw: number; speed?: number; afloat?: boolean; pushed?: number; hold?: Cargo[]; deck?: Cargo[]; stock?: BeastSave[]; crew?: number; isle?: string; anchored?: boolean }[] } | null = null;
    try { s0 = JSON.parse(localStorage.getItem(SAVE) ?? "null"); } catch { /* a fresh start */ }
    const ownedBoats = [
      // (your ship lives in `ship`, wherever she is: an old copy of her left at another island would come back as a second ship)
      ...(s0?.ownedBoats ?? []).filter((b) => b.isle !== currentIsle && b.id === "rowboat"),
      ...currentOwnedBoats,
    ];
    try {
      localStorage.setItem(SAVE, JSON.stringify({
        dock: 1, packed: setting.pack || undefined, bag: this.h.inventory, hunger: this.hunger, ...(setting.survival ? { vit: this.vit.save(), hearts: +this.hearts.toFixed(2) } : {}), coins: this.coins, rod: RODS[this.rod]!.id,
        clock: this.time, kit: this.kit.save(), ages: this.ages,
        clothes: [...this.clothes], weather: this.wx.save(),
        decor: this.decor.save(), fest: { entry: this.entry, year: this.festYear }, rested: this.restedUntil,
        served: this.served,
        comb: this.comb && this.comb.day >= 0 ? { ...this.combSave, [this.layout.isle ?? "home"]: { day: this.comb.day, taken: this.comb.taken } } : this.combSave,
        // (the deeds are kept as they were on islands where your home isn't)
        deeds: this.property ? [...this.property.owned] : (s0?.deeds ?? []),
        ship: sh ? { id: sh.spec.id, x: sh.x, z: sh.z, yaw: sh.yaw, ...cargo.of(sh), crew: sh.crew, isle: this.layout.isle, anchored: sh.anchored && !sh.weighing } : (s0?.ship?.isle && s0.ship.isle !== this.layout.isle ? s0.ship : null),
        ...(this.layout.harbours ? { fleet: this.rest.map((b) => ({ id: b.spec.id, x: b.x, z: b.z, yaw: b.yaw, ...cargo.of(b), crew: b.crew, isle: this.layout.isle, anchored: b.anchored && !b.weighing })), had: [...this.had], back: this.back } : {}),
        laid: this.laid, net: this.trawl.out && this.trawl.n ? this.trawl.got : null,
        active: activeBoat, ownedBoats, looks: this.looks,
        // where you stand (on foot): a reload puts you back there, not at the landing
        pos: this.seated || this.ride ? null : { isle: currentIsle, x: +at.x.toFixed(2), y: +at.y.toFixed(2), z: +at.z.toFixed(2), yaw: +this.who.yaw.toFixed(3) },
      }));
      this.savedAt = Date.now();
    } catch { /* private mode */ }
    this.stores.save(cargo.box);
    const isle = this.layout.isle ?? "home";
    this.garden.save(this.time); this.yard.save(this.time); this.layout.land?.save(); this.layout.grounds?.save(); this.kitchen.save(isle); this.pots.save(); this.flock.save(cargo.ashore); if (this.property) this.barn.save(); if (!saves.visit.on) this.network.save();
    for (const x of this.extras) x.save?.();
    if (!saves.visit.on) this.helpers.save();
  }
  /**
   * What each boat carries, as the save keeps it. What is in your arms aboard is kept with her cargo (`box`: the crate is),
   * and she finds it a place on the next visit; an animal carried ashore off a boat is kept where you stand.
   */
  private cargoSaves() {
    const p = this.who, on = this.decks.under(p), c = on ? this.stores.carried : null, a = this.armful;
    const n = a ? localId(this.layout.isle ?? "home", a.id) : 0, mine = !!a && (this.flock.kept.has(n) || (n < 1000 && !this.flock.away.has(n))); // (still in the island's flock: it stays there till you take it off)
    return {
      box: !!c, ashore: a && !on && !mine ? { id: n, kind: a.kind, x: p.x, y: p.footY, z: p.z } : null,
      of: (b: Boat) => ({
        hold: c && b === on ? [...b.manifest, { kind: c.kind, items: c.items, ages: c.ages }] : b.manifest, deck: b.deckLoad,
        stock: [...b.stock.map(saved), ...(a && b === on && !mine ? [this.stowBeast(b, a)] : [])],
      }),
    };
  }
  /** a carried animal as if set down where you stand aboard */
  private stowBeast(b: Boat, a: Beast): BeastSave { const [x, y, z] = b.toLocal(this.who.x, this.who.footY, this.who.z); return { ...saved(a), at: [x, y, z, 0] }; }
  /** your new ship, moored at the berth */
  private newShip(c: BoatClass, at: { x: number; z: number; yaw: number }) {
    // (with harbours, the boats you have all stay afloat: only another copy of the same one makes way)
    const old = !this.layout.harbours ? this.ship : this.fleet.find((b) => b.spec.id === c.id) ?? null;
    if (old) this.dropBoat(old);
    if (this.layout.harbours) { if (this.ship) this.rest.push(this.ship); this.had.add(c.id); }
    this.ship = new Boat(this.scene, { ...specOf(c, at), look: this.looks[c.id] });
    this.boats.push(this.ship); this.moored.clear(); // (the moored boats' mesh is made again)
  }
  // ── harbours for all your boats (layout.ts `Harbour`: medieval/) ──
  /** your other boats, afloat too: `ship` is whichever of them all you are aboard, or nearest to */
  private rest: Boat[] = [];
  /** the boats you ever had, sold ones too; and those a bigger one took in part exchange before you kept them all, for a harbourmaster to give back */
  private had = new Set<string>(); private back: string[] = [];
  /** every boat you bought and still have */
  private get fleet(): Boat[] { return this.ship ? [this.ship, ...this.rest] : this.rest; }
  /** one of your boats is no longer there */
  private dropBoat(b: Boat) {
    this.boats = this.boats.filter((o) => o !== b); this.moored.clear(); if (this.boat === b) { this.seated = false; this.boat = this.boats[0]!; }
    if (this.ship === b) this.ship = this.rest.shift() ?? null; else this.rest = this.rest.filter((o) => o !== b);
  }
  private manned(b: Boat) { return (this.seated ? this.boat === b : this.decks.under(this.who) === b) || this.friends.some((f) => Math.hypot(f.x - b.x, f.z - b.z) < b.LH); }
  /** she is brought to this harbour's berth for her kind. A boat of yours that lies there makes room: along the quay, or out to a mooring */
  private bring(h: Harbour, b: Boat) {
    const at = this.berthIn(h, classOf(b.spec.id)!); if (!at) return;
    b.recall(at); const open = { solid: () => false }, there = this.boats.filter((o) => o !== b && o.afloat && b.fouled(open, [o]));
    if (there.some((o) => !o.spec.owned || this.manned(o))) this.aside(h, b); else for (const o of there) this.aside(h, o);
    this.moored.clear(); for (const o of new Set([b, ...there])) if (o.spec.owned) this.mooring.post?.({ id: o.spec.id!, x: o.x, z: o.z, yaw: o.yaw });
  }
  /** a free place for her at this harbour: beside the quay where there is one, else at anchor off it */
  private aside(h: Harbour, b: Boat) {
    const c = classOf(b.spec.id)!, wy = this.scene.waterY ?? 0, berths = [h.berths[c.trade], h.berths.fish, h.berths.cargo].filter((q): q is Berth => !!q);
    const good = (q: { x: number; z: number; yaw: number }) => { b.recall(q); return !b.fouled(this.shore, this.boats); };
    for (const q of berths) { // (along the quay, as far as there is quay to step onto)
      const e = q.edge, fx = Math.cos(q.yaw), fz = -Math.sin(q.yaw); if (!e) continue;
      const n = Math.hypot(e[0] - q.x, e[1] - q.z) || 1, ix = (e[0] - q.x) / n, iz = (e[1] - q.z) / n;
      const quay = (d: number) => [0.3, 0.6, 0.9].some((y) => this.shore.solid(e[0] + fx * d + ix * 0.5, wy + y, e[1] + fz * d + iz * 0.5));
      for (let k = 0; k <= 34; k++) { const d = Math.ceil(k / 2) * 2.5 * (k % 2 ? 1 : -1); if (quay(d) && quay(d - 2) && quay(d + 2) && good(berthFor({ x: q.x + fx * d, z: q.z + fz * d, yaw: q.yaw, edge: [e[0] + fx * d, e[1] + fz * d] }, b.form))) return; }
    }
    const q = berths[0] ?? h.slip!; // (at anchor: rings round the berth, the nearest first)
    for (let r = b.LH + 6; r < h.r + 60; r += 5) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, o = { x: q.x + Math.cos(a) * r, z: q.z + Math.sin(a) * r, yaw: q.yaw }; if (good(o)) { b.restore({ ...o, anchored: true }); return; } }
    b.recall(this.berthIn(h, c) ?? q);
  }
  /** one of your boats as the save has her */
  private raise(s: { id: string; x: number; z: number; yaw: number; hold?: Cargo[]; deck?: Cargo[]; stock?: BeastSave[]; crew?: number; anchored?: boolean }) {
    this.newShip(classOf(s.id)!, s);
    const b = this.ship!;
    b.setCargo(s.hold, s.deck); restock(b, s.stock); b.crew = s.crew ?? 0;
    if (s.anchored) b.restore({ x: b.x, z: b.z, yaw: b.yaw, anchored: true });
  }
  /** which of your boats is the one at hand */
  private pickShip() {
    const a = this.ship; if (!a || !this.rest.length) return;
    const p = this.who, on = this.seated ? this.boat : this.decks.under(p), far = (b: Boat) => Math.hypot(b.x - p.x, b.z - p.z); if (on === a) return;
    const b = this.rest.find((o) => o === on) ?? (this.galley ? null : this.rest.reduce((m, o) => (far(o) < far(m) ? o : m)));
    if (b && (b === on || far(b) + 3 < far(a))) { this.rest[this.rest.indexOf(b)] = a; this.ship = b; }
  }
  /** the harbour whose harbourmaster you stand by */
  private harbourHere(): Harbour | null { const p = this.who; return this.layout.harbours?.find((h) => h.desk && Math.hypot(h.desk.x - p.x, h.desk.z - p.z) < 3.6 && Math.abs(h.desk.y - p.footY) < 1.6) ?? null; }
  /** where a boat of this class lies in a harbour, if it has room for her kind */
  private berthIn(h: Harbour, c: BoatClass) { const b = c.id === "rowboat" ? h.slip : h.berths[c.trade]; return b && berthFor(b, FORMS[c.id as HullId]); }
  /** the harbour that keeps boats of this class */
  private homeOf(c: BoatClass) { const l = this.layout.harbours ?? []; return l.find((h) => h.sells.includes(c.id)) ?? l.find((h) => h.berths[c.trade]) ?? null; }
  /** your boats that lie in a harbour now (of this market: `isle`) */
  private fleetIn(isle?: string) { return (this.layout.harbours ?? []).filter((h) => !isle || h.isle === isle).flatMap((h) => this.boats.filter((b) => b.spec.owned && b.afloat && b.carries && Math.abs(b.speed) < 0.6 && Math.hypot(b.x - h.x, b.z - h.z) < h.r)); }
  /** a boat in the harbour as the market sees her: her crates are sold and loaded like a cart's */
  /** her live well as something to put the catch in and take it out of */
  private wellHold(b: Boat): Hold {
    const w = b.well!, cap = b.spec.well!, n = Object.values(w.items).reduce((a, m) => a + m, 0), bag = { items: this.h.inventory, ages: this.ages }, tubs = b.wells.length > 1;
    const move = (k: string, m: number, from: typeof bag, to: typeof bag) => {
      m = Math.floor(Math.min(m, from.items[k] ?? 0)); if (m < 1) return 0;
      carryAge(k, m, from, to); to.items[k] = (to.items[k] ?? 0) + m; from.items[k]! -= m; if (from.items[k]! < 1e-6) { delete from.items[k]; if (from === w) delete w.ages[k]; }
      this.save(); return this.shifted(k, m);
    };
    return { id: `well:${b.spec.id}`, name: tubs ? "Live tubs" : "Live well", icon: "🐟", n, cap, items: w.items, ages: w.ages,
      no: (k) => (!CATCHES.has(k) ? "Only what you catch goes in here" : n >= cap ? "It's full" : null),
      put: (k, m) => move(k, Math.min(m, cap - Object.values(w.items).reduce((a, q) => a + q, 0)), bag, w), take: (k, m) => move(k, m, w, bag),
      tip: "The catch stays alive and fresh in here, and the net empties into it" };
  }
  /** the live well within reach aboard; `ahead`: right in front of you */
  private wellBy(b: Boat | null): { ahead: boolean } | null {
    if (!b?.spec.owned || !b.well) return null;
    const p = this.who, off = (r: number) => { const [x, y, z] = b.toLocal(p.x - Math.sin(p.yaw) * r, p.footY, p.z - Math.cos(p.yaw) * r); return Math.min(...b.wells.map((q) => (Math.abs(y - q.y0) > 1.2 ? 9 : Math.hypot(Math.max(0, q.x0 - x, x - q.x1), Math.max(0, q.z0 - z, z - q.z1))))); };
    return off(0) < 0.9 ? { ahead: off(0.5) < 0.25 } : null;
  }
  private wellAct(b: Boat): Action { const h = this.wellHold(b); return { id: "live-well", icon: "🐟", label: `${h.name} ${h.n}/${h.cap}` }; }
  private wareOf(b: Boat): Wares {
    const c = classOf(b.spec.id);
    return waresOfBoat(b, c?.name ?? "Your boat", c?.icon ?? "⛵", b.x, b.z, (gone) => { b.takeAll(gone as Set<Cargo>); this.moored.clear(); }, () => this.moored.clear());
  }
  /** (online: a boat bought or sent for lies there for everyone) */
  private mooring: NetPart = { id: "harbour", told: (m) => { const c = classOf(m.id), b = this.boats.find((o) => o.spec.id === m.id && o.spec.owned); if (m.gone && b && c?.price) { this.dropBoat(b); return; } if (!c || ![m.x, m.z, m.yaw].every(Number.isFinite)) return; if (b) b.recall(m as { x: number; z: number; yaw: number }); else if (c.price) this.newShip(c, m as { x: number; z: number; yaw: number }); if (Number.isFinite(m.crew) && b) b.crew = m.crew; this.moored.clear(); } };
  /** a boat is sent for: brought to this harbour with all that is aboard her */
  private sendFor(h: Harbour, c: BoatClass) {
    const b = this.boats.find((o) => o.spec.id === c.id && o.spec.owned), at = this.berthIn(h, c); if (!b || !at || this.hostBuys()) return;
    if (this.seated ? this.boat === b : this.decks.under(this.who) === b) { this.hud.say("Step ashore first", 1.8); return; }
    if (this.towing === b) this.bringIn();
    this.bring(h, b);
    this.save(); sfx("bell"); buzz([20, 40, 20]); this.tour.event("call-boat"); this.hud.say(`${c.icon} Your ${c.name.toLowerCase()} is brought round to ${h.name}`, 2.6); this.refreshPanel();
  }
  // ── a long passage, made in one go (layout.ts `voyages`) ──
  private passage: { t: number; done: boolean; b: Boat; v: Voyage; out: boolean } | null = null;
  /** can she make this one: seaworthy enough, and with the hands she needs (why not, or null) */
  private unfit(b: Boat, v: Voyage) { const c = classOf(b.spec.id)!; return c.seaworthy < v.rough ? `Too rough for the ${c.name.toLowerCase()}` : b.crew < c.crew ? `The ${c.name.toLowerCase()} needs ${c.crew} hands: hire them here` : null; }
  /** the passages from the harbour you stand in, or home from the one you have made */
  private voyageRows(here: Harbour | null) {
    const p = this.who, on = this.seated ? this.boat : this.decks.under(p), about = (v: Voyage) => `${v.hours} hours under sail`;
    return (this.layout.voyages ?? []).flatMap((v) => {
      if (here?.id === v.harbour) {
        const mine = this.boats.filter((b) => b.spec.owned && b.afloat && b.spec.id !== "rowboat" && Math.hypot(b.x - here.x, b.z - here.z) < here.r).sort((a, b) => classOf(b.spec.id)!.seaworthy - classOf(a.spec.id)!.seaworthy), b = mine.find((o) => !this.unfit(o, v)) ?? null, able = FLEET.filter((c) => c.seaworthy >= v.rough).sort((x, y) => x.price - y.price).map((c) => c.name.toLowerCase());
        const no = b ? null : mine[0] ? this.unfit(mine[0], v) : "No boat of yours in the harbour";
        return [{ icon: v.icon, name: `Sail to ${v.name}`, sub: b ? `${v.about} · ${about(v)} in your ${classOf(b.spec.id)!.name.toLowerCase()}` : `${v.about} · ${no}${mine[0] && classOf(mine[0].spec.id)!.seaworthy >= v.rough ? "" : `. It takes a ${able.slice(0, -1).join(", ")} or ${able[able.length - 1]}`}`, btn: "Cast off", ok: !!b, go: () => { if (b) this.setOff(b, v, true); } }];
      }
      const h = this.layout.harbours?.find((o) => o.id === v.harbour);
      return !here && h && on?.spec.owned && on !== this.ferry?.boat && classOf(on.spec.id)?.price && Math.hypot(on.x - v.at[0], on.z - v.at[1]) < v.r ? [{ icon: "⚓", name: `Sail home to ${h.name}`, sub: `${about(v)}, with all that's aboard`, btn: "Set sail", ok: true, go: () => this.setOff(on, v, false) }] : [];
    });
  }
  private setOff(b: Boat, v: Voyage, out: boolean) {
    if (this.passage || this.sleeping || this.stores.carried) { if (this.stores.carried) this.hud.say("Put down what you're carrying first", 1.8); return; }
    this.fishing.stop(); if (this.trawl.out) this.bringIn(); this.passage = { t: 0, done: false, b, v, out }; this.open(null); sfx("bell"); buzz([20, 40, 20]);
  }
  /** the screen goes dark, the hours pass, and you are there: at the helm out at sea, or ashore by the harbourmaster */
  private passageStep(dt: number, inp: Input) {
    const s = this.passage; if (!s) return;
    if (!s.t) this.hud.faint(`<b>${s.v.icon} ${s.out ? s.v.name : "Homeward"}</b>${s.out ? s.v.out : s.v.home}`);
    s.t += dt; inp.fwd = 0; inp.right = 0; inp.run = false; inp.jump = false;
    if (s.t > 1.4 && !s.done) {
      s.done = true; const p = this.who, { b, v } = s, c = classOf(b.spec.id)!, h = this.layout.harbours!.find((o) => o.id === v.harbour)!, at = s.out ? v.to : this.berthIn(h, c) ?? h.slip!;
      const secs = v.hours * 75; this.wx.hour += v.hours; if (this.wx.hour >= 24) { this.wx.hour -= 24; this.wx.day++; } sky.hour = this.wx.hour; this.wx.left = Math.max(5, this.wx.left - secs);
      this.time += secs; this.keepFood(secs); this.hunger = Math.max(12, this.hunger - v.hours * 2.5);
      if (setting.survival) { this.vit.water = Math.max(15, this.vit.water - v.hours * 2.5); this.vit.sleep = Math.max(15, this.vit.sleep - v.hours * 2); }
      if (s.out) { b.recall(at); this.moored.clear(); this.mooring.post?.({ id: b.spec.id!, x: at.x, z: at.z, yaw: at.yaw }); } else this.bring(h, b); b.set = b.setGoal = 0; this.course = null;
      if (s.out) { this.boat = b; this.seated = true; p.yaw = b.faceBow; p.pitch = -0.05; p.x = b.x; p.z = b.z; }
      else { this.seated = false; const d = h.desk!; this.pctx.put(d.x + Math.sin(d.yaw ?? 0) * 1.6, d.y + 0.05, d.z + Math.cos(d.yaw ?? 0) * 1.6, (d.yaw ?? 0)); }
      this.scanT = 0; this.save();
    }
    if (s.t > 4.2) { this.passage = null; this.hud.faint(null); this.hud.say(s.out ? `${s.v.icon} ${s.v.name}. ☰ Your boats takes you home again` : `⚓ Home, and tied up at the quay`, 3.4); }
  }
  /** the harbourmaster's list (or, away from one, ☰ Your boats): what you own and where she lies, and what each harbour sells */
  private harbourRows() {
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    const here = this.harbourHere(), mine = ships(this.holdings()), rows: Row[] = [], none = { btn: "", ok: false, go: () => {} }, p = this.who, all = this.layout.harbours!;
    rows.push(...this.voyageRows(here));
    if (!here) rows.push({ icon: "⚓", name: "Two harbours", sub: `${all.flatMap((h) => h.desk ? [`${h.name} (${leagues(p.x, p.z, h.desk)}): ${h.sells.map((id) => classOf(id)!.name.toLowerCase()).join(", ")}`] : []).join(" · ")}. The harbourmaster there sells boats, and sends for yours`, ...none });
    for (const c of [...FLEET].sort((a, b) => +!here?.sells.includes(a.id) - +!here?.sells.includes(b.id) || a.price - b.price)) {
      const b = this.boats.find((o) => o.spec.id === c.id && o.spec.owned), name = `${c.name} · ${Math.round(c.len)} m`, home = this.homeOf(c);
      if (b) {
        const at = here && this.berthIn(here, c), lies = !!at && b.afloat && Math.hypot(b.x - at.x, b.z - at.z) < 2, port = all.find((h) => b.afloat && Math.hypot(b.x - h.x, b.z - h.z) < h.r), load = b.capacity > 1 ? ` · ${b.hold.length + b.deckLoad.length}/${b.capacity} crates` : "";
        rows.push({ icon: c.icon, name, sub: `✓ Yours, ${!b.afloat ? "up on the beach" : port ? `at ${port.name}` : "out on the water"}, ${leagues(p.x, p.z, b)}${load}${!c.price || (here && port === here) ? "" : here && at ? ` · send for her to sell her here` : ` · a harbourmaster buys her for ${sellsFor(c)} 🪙`}`, btn: here && at && !lies ? "Send for her" : "", ok: true, go: () => this.sendFor(here!, c) });
        const need = Math.max(c.crew, 1) + 1;
        if (here && c.price && !c.solo && b.crew < need && Math.hypot(b.x - here.x, b.z - here.z) < here.r) rows.push({ icon: HANDS, name: `Hire a hand · ${CREW_FEE} 🪙`, sub: `${b.crew} aboard${c.crew ? `, ${c.crew} needed to sail her` : ""} · they hold her course while you walk the deck`, btn: "Hire", ok: this.coins >= CREW_FEE, go: () => this.hire(b) });
        if (here && c.price && port === here) { const sure = this.selling?.id === c.id && this.time < this.selling.until; rows.push({ icon: "🪙", name: sure ? `Sell your ${c.name.toLowerCase()} for good?` : `Sell your ${c.name.toLowerCase()}`, sub: `${sellsFor(c)} 🪙 toward another boat, or anything else${b.hold.length + b.deckLoad.length ? " · her cargo is set down on the quay" : ""}${b.crew ? " · her hands go ashore" : ""}`, btn: sure ? "Yes, sell her" : `Sell for ${sellsFor(c)}`, ok: true, go: () => { if (sure) this.sellBoat(here, b); else { this.selling = { id: c.id, until: this.time + 12 }; this.refreshPanel(); } } }); }
      } else if (this.back.includes(c.id)) {
        const at = here && this.berthIn(here, c); rows.push({ icon: c.icon, name, sub: `Your old one, that went in part exchange for a bigger boat: she's yours again, for nothing${at ? "" : `, at ${home?.name}`}`, btn: at ? "Take her back" : "", ok: !!at, go: () => this.takeBack(here!, c) });
      } else {
        const cost = c.price, wait = !!this.waitRank(c.id), sold = !!here?.sells.includes(c.id);
        rows.push({ icon: wait ? "🔒" : c.icon, name, sub: `${wait ? `${cost} 🪙${this.rankNote(c.id)}` : sold ? "" : `${cost} 🪙, at ${home?.name}`}${wait || !sold ? " · " : ""}${c.blurb}${mine.length ? " · you keep the boats you have" : ""}`,
          btn: wait || !sold ? "" : `Buy ${cost}`, ok: !wait && sold && this.coins >= cost, go: () => this.buyBoat(c, cost) });
      }
    }
    return rows;
  }
  /** your ship, moored at another island by the save, brought here to the berth with her cargo and her hands (null: she
   * isn't anywhere else). A ship you bought and then rowed home without used to stay behind at the island that sold her */
  private fetchShip(): BoatClass | null {
    if (this.ship || !this.layout.berth) return null;
    let sv: { id?: string; hold?: Cargo[]; deck?: Cargo[]; stock?: BeastSave[]; crew?: number } | null = null;
    try { sv = JSON.parse(localStorage.getItem(SAVE) ?? "null")?.ship ?? null; } catch { /* a fresh start */ }
    const c = classOf(sv?.id);
    if (!c || c.id === "rowboat") return null;
    this.newShip(c, berthFor(this.layout.berth, FORMS[c.id as HullId]));
    this.ship!.setCargo(sv!.hold, sv!.deck); restock(this.ship!, sv!.stock);
    this.ship!.crew = sv!.crew ?? 0;
    return c;
  }
  /** a ship left where the dock now stands (or aground, or through another boat) goes to her berth, and you with her */
  private clearShip() {
    if (this.layout.harbours) { for (const b of this.fleet) { const c = classOf(b.spec.id), h = c && this.homeOf(c); if (h && !this.seated && b.fouled(this.shore, this.boats) && this.decks.under(this.who) !== b) this.bring(h, b); } return; }
    const sh = this.ship, at = this.layout.berth, p = this.who;
    if (!sh || !at || !sh.fouled(this.shore, this.boats)) return;
    p.extra = this.decks;
    const l = !this.seated && this.decks.under(p) === sh ? sh.toLocal(p.x, p.y, p.z) : null, yaw = sh.yaw;
    sh.recall(berthFor(at, sh.form));
    if (l) { const [x, y, z] = sh.fromLocal(l[0], l[1], l[2]); p.x = x; p.y = y; p.z = z; p.yaw += sh.yaw - yaw; }
    this.moored.clear();
  }
  /** empty boxes bought at a market, on their way home (kept with the save till you are there) */
  private sendHome(kind: Box["kind"]) {
    try { const l = JSON.parse(localStorage.getItem(DELIVERY) ?? "[]"); localStorage.setItem(DELIVERY, JSON.stringify([...(Array.isArray(l) ? l : []), kind])); } catch { /* private mode */ }
  }
  /** home: what was sent is set down in rows in front of the kitchen, clear of what stands there */
  private landDelivery() {
    if (!this.property || saves.visit.on) return;
    let list: Box["kind"][] = [];
    try { list = JSON.parse(localStorage.getItem(DELIVERY) ?? "[]"); } catch { return; }
    if (!Array.isArray(list) || !list.length) return;
    const c = this.layout.cook, w = this.h.world, left: Box["kind"][] = [];
    for (const kind of list) {
      if (!HOLDS[kind]) continue;
      let put = false;
      for (let k = 0; k < 40 && !put; k++) {
        const x = c.x0 + 0.5 + (k % 8) * 0.95, z = c.z1 + 2.6 + Math.floor(k / 8) * 0.95, y = this.scene.heightAt(x, z);
        if (this.stores.boxes.some((b) => Math.hypot(b.x - x, b.z - z) < 0.85) || w.solid(x, y + 0.4, z) || this.decks.solid(x, y + 0.4, z) || this.property.inside(x, z) || !!this.property.estate?.storeAt(x, z) || this.garden.plants.some((pl) => Math.hypot(pl.x - x, pl.z - z) < 0.8)) continue;
        this.stores.add({ kind, x, y, z, yaw: 0, items: {} }); put = true;
      }
      if (!put) left.push(kind);
    }
    this.stores.save();
    try { if (left.length) localStorage.setItem(DELIVERY, JSON.stringify(left)); else localStorage.removeItem(DELIVERY); } catch { /* private mode */ }
  }
  /** what stops a boat and what you can step out onto: the world, and the dock your home has grown */
  private shore = { solid: (x: number, y: number, z: number) => this.h.world.solid(x, y, z) || !!this.property?.estate?.dockAt(x, y, z) };
  // ── the boathouse: your boats, called to this dock ──
  /** at the boathouse's counter or its door (`m`: that much further off) */
  private atBoathouse(m = 0) {
    const h = this.layout.boathouse, p = this.who;
    return !!h && Math.hypot(h.x + Math.sin(h.yaw) * 2.4 - p.x, h.z + Math.cos(h.yaw) * 2.4 - p.z) < 2.3 + m;
  }
  /** a boat brought to this dock to load: your ship to the berth, from wherever she lies, the rowboat to the boathouse's slip */
  private callBoat(row: boolean) {
    const bh = this.layout.boathouse, at = this.layout.berth, r = this.boats[0]!;
    if (row) { if (bh) { r.recall(bh.slip); this.hud.say("🚣 Your rowboat is by the boathouse", 2.4); } }
    else {
      if (!this.ship) this.fetchShip();
      if (!this.ship || !at) return;
      this.desk.settle();
      this.ship.recall(berthFor(at, this.ship.form));
      this.hud.say(this.ship.carries ? "⚓ She's at the dock: carry your crates aboard" : "⚓ She's at the dock", 3);
    }
    this.moored.clear(); this.save(); sfx("bell"); buzz([20, 40, 20]); this.tour.event("call-boat"); this.refreshPanel();
  }
  private boathouseRows() {
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    const rows: Row[] = [], bh = this.layout.boathouse!, at = this.layout.berth, r = this.boats[0]!, by = (b: Boat, q: { x: number; z: number }) => b.afloat && Math.hypot(b.x - q.x, b.z - q.z) < 1.5;
    if (saves.visit.on) return [{ icon: "⚓", name: "Your host's boats", sub: "On a friend's island, the host calls the boats", btn: "", ok: false, go: () => {} }];
    let sv: { id?: string; isle?: string; hold?: Cargo[]; deck?: Cargo[] } | null = null;
    try { sv = JSON.parse(localStorage.getItem(SAVE) ?? "null")?.ship ?? null; } catch { /* a fresh start */ }
    const c = classOf(this.ship?.spec.id ?? sv?.id);
    if (c && c.id !== "rowboat" && at) {
      const sh = this.ship, n = sh ? sh.hold.length + sh.deckLoad.length : (sv?.hold?.length ?? 0) + (sv?.deck?.length ?? 0), here = !!sh && by(sh, berthFor(at, sh.form));
      const load = `${n} crate${n === 1 ? "" : "s"} aboard`;
      rows.push({ icon: c.icon, name: c.name, sub: here ? `✓ At the dock · ${load}. Carry crates over the side to load her` : `${sh ? "Out on the water here" : `At ${ISLE_NAME[sv?.isle ?? ""] ?? "another island"}`} · ${load}`, btn: here ? "" : "Call to dock", ok: !here, go: () => this.callBoat(false) });
    } else rows.push({ icon: "⛵", name: "No ship yet", sub: "Buy one that carries crates, and you can call her to any island's dock", btn: "", ok: false, go: () => {} });
    const slip = by(r, bh.slip);
    rows.push({ icon: "🚣", name: "Rowboat", sub: slip ? "✓ By the boathouse, ready to row" : r.afloat ? "Out on the water here" : "Up on the beach", btn: !slip ? "Call to dock" : r.spec.beached ? "To the beach" : "", ok: !slip || !!r.spec.beached,
      go: () => { if (slip) { r.home(); this.moored.clear(); this.save(); buzz(15); this.refreshPanel(); } else this.callBoat(true); } });
    rows.push({ icon: "📋", name: "Boats & dock", sub: "Every boat there is, and the dock each one needs", btn: "Open", ok: true, go: () => this.open({ kind: "boats" }) });
    return rows;
  }

  // ── the ferry: the captain sails you to another island ──
  private get lines() { return this.extras.find((x) => typeof x.trips === "function"); }
  private ferryRows() {
    const have = Math.floor(this.coins);
    if (saves.visit.on) return [{ icon: "⛴", name: "With your host", sub: "When your host takes the ferry, you all go together", btn: "", ok: false, go: () => {} }];
    return (this.lines?.trips?.() ?? []).map((t) => {
      // (short of the fare, the captain still sees you home for all the coins you have: nobody is stranded. With an empty purse it is free)
      const short = have < t.fare, home = t.id === "home", cost = short && home ? have : t.fare;
      return { icon: ISLE_ICON[t.id] ?? "🏝", name: t.name, sub: `${t.blurb} · ${Math.round(t.d / 10) * 10} m over the sea${short ? (home ? ` · the fare is ${t.fare} 🪙, but the captain will see you home` : ` · ${t.fare - have} 🪙 short`) : ""}`,
        btn: cost > 0 ? `Sail ${cost} 🪙` : "Sail free", ok: !short || home, go: () => this.sailTo(t.id, t.name, cost) };
    });
  }
  private sailTo(id: string, name: string, cost: number) {
    const f = this.ferry, l = this.lines;
    if (!f || f.sailing || this.ride || !l?.passage || this.coins < cost) return;
    this.open(null); this.fishing.stop(); this.save();
    if (cost > 0) this.pay(-cost);
    this.ride = { to: id, paid: cost };
    this.scanT = 0; this.faceBow(); sfx("bell"); buzz([20, 40, 20]); this.tour.event("ferry");
    this.hud.say(`⛴ All aboard for ${name}!`, 2.6);
    f.depart(() => { this.ride = null; ferried = true; l.passage!(id, this.ctx); });
  }
  /** alongside: off the ferry and onto the dock */
  private ashore() {
    const p = this.who, l = this.layout.ferry!.land;
    this.ride = null; this.scanT = 0;
    p.x = l[0]; p.y = l[1] + 0.02; p.z = l[2]; p.vy = 0; p.extra = this.decks;
    for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
    this.save(); buzz(20); sfx("bell");
    this.hud.say(`⛴ ${this.scene.label ?? "Here we are"}! Mind your step`, 2.6);
  }
  private faceBow() { const p = this.who; p.yaw = this.ferry!.boat.faceBow; p.pitch = -0.08; }
  /** the preserving bench and the drying rack, once bought, and the compost heap are kitchen stations */
  private addStations() {
    const pr = this.property; if (!pr) return;
    const add = (at: "jars" | "rack" | "compost" | "smoke", b: { x: number; z: number; yaw: number }) => {
      if ((at === "compost" || pr.owned.has(at)) && !this.kitchen.spots.some((s) => s.at === at && Math.hypot(s.x - b.x, s.z - b.z) < 0.5)) this.kitchen.spots.push({ at, x: b.x, y: this.scene.heightAt(b.x, b.z), z: b.z, yaw: b.yaw });
    };
    add("jars", pr.jarsAt);
    for (const [at, b] of [["rack", pr.rackAt], ["compost", pr.compostAt], ["smoke", pr.smokeAt]] as const) { // (these can be moved, or put away: the spot goes with them)
      const s = this.layout.grounds && this.kitchen.spots.find((o) => o.at === at);
      if (s) Object.assign(s, b ? { x: b.x, y: this.scene.heightAt(b.x, b.z), z: b.z, yaw: b.yaw } : { x: 1e6, z: 1e6 });
      else if (b) add(at, b);
    }
    // the second oven, the copper and the canning line, as the home grows (game/estate.ts)
    for (const s of pr.estate?.stations(pr.owned) ?? []) if (!this.kitchen.spots.some((o) => o.at === s.at && Math.hypot(o.x - s.x, o.z - s.z) < 0.5)) this.kitchen.spots.push({ at: s.at, x: s.x, y: this.scene.heightAt(s.x, s.z), z: s.z, yaw: s.yaw });
  }
  /** the garden plots you have: the second plot (bought), and those the estate adds as the home grows */
  private addPlots() {
    const pr = this.property; if (!pr) return;
    if (pr.estate) { for (const p of pr.estate.plots(pr.owned)) if (p.order > 0) this.garden.addPlot(p.r, p.order, p.crops); }
    else if (pr.owned.has("beds") && this.layout.plot2) this.garden.addPlot(this.layout.plot2);
  }
  // ── the pieces of your island (game/grounds.ts), which you move in build mode ──
  /** the pieces your upgrades have given you, wherever they are */
  private ownPieces() { const G = this.layout.grounds; return G && this.property ? G.plan.pieces.filter((p) => p.start).map((p) => p.id).concat(G.plan.owned(this.property.owned).filter((id) => !G.piece(id)?.start)) : []; }
  /** the ones that stand nowhere: just bought, or put away */
  private waiting() { const G = this.layout.grounds!, l = this.ownPieces().filter((id) => !G.of(id)); return [...l.filter((id) => G.fresh(id)), ...l.filter((id) => !G.fresh(id))]; }
  /** the garden, the rack, the compost heap and their cooking spots put where their pieces stand */
  private placePieces() {
    const pr = this.property, G = this.layout.grounds; if (!pr) return;
    if (G) {
      for (const p of G.plan.pieces) if (p.plot !== undefined) this.garden.move(p.plot, G.of(p.id));
      const at = (id: string) => { const q = G.of(id); return q && { x: q[0], z: q[1], yaw: q[2] }; };
      pr.rackAt = at("rack"); pr.compostAt = at("compost"); pr.smokeAt = at("smoke"); pr.barnAt = at("barn");
      this.build?.waits(this.waiting().filter((id) => G.fresh(id)).length);
    }
    this.addStations();
  }
  /** the island's own trees, rocks and lamps, by their names in the save */
  private wilds() {
    const G = this.layout.grounds, w = this.h.world; if (!G) return [];
    if (this.wildCache.v !== G.v || this.wildCache.w !== w || this.wildCache.l !== this.layout.land?.v)
      this.wildCache = { v: G.v, w, l: this.layout.land?.v, list: w.standing.flatMap((s) => (s.at && G.look(s.kind) ? [{ id: wildName(s.kind, s.from), x: s.at.x, y: s.at.y, z: s.at.z, yaw: s.at.yaw, scale: s.at.scale ?? 1 }] : [])) };
    return this.wildCache.list;
  }
  private wildCache: { v: number; w: unknown; l?: number; list: { id: string; x: number; y: number; z: number; yaw: number; scale: number }[] } = { v: -1, w: null, list: [] };
  /** a piece's or a tree's model, for build mode's ghost */
  private models = new Map<string, number[]>();
  private pieceModel(id: string): number[] {
    const pr = this.property!, G = this.layout.grounds!, p = G.piece(id), key = `${id}|${pr.estate?.level}|${dockLevel(pr.owned)}`;
    const kept = this.models.get(key); if (kept) return kept;
    let m: number[];
    if (!p) m = (this.h.world.standing.find((s) => wildName(s.kind, s.from) === id)?.parts ?? []).flatMap((q) => [...q.tris]);
    else if (p.kind === "landing") m = this.boats[0]!.model();
    else if (id === "rack") m = dryingRack();
    else if (id === "smoke") m = smokehouse();
    else if (id === "barn") m = barnModel();
    else if (id === "compost") m = compostBin(pr.owned.has("compost"));
    else {
      m = pr.estate!.model(id, pr.owned);
      if (p.plot !== undefined) for (const b of this.garden.bedsOf(p.plot)) put6(gardenBedTris(), b[0], 0, b[1], m);
      if (p.kind === "dock") for (const s of this.h.world.standing) if (/^(boathouse|ferry-stand)/.test(s.kind)) for (const q of s.parts) put6([...q.tris], s.from.x - p.at[0], s.from.y, s.from.z - p.at[1], m, s.from.yaw);
    }
    this.models.set(key, m); return m;
  }
  /** what of yours stands in a piece of ground, apart from the piece `but` and what belongs to it */
  private standingIn(r: Rect, but: string): string | null {
    const inR = (o: { x: number; z: number }, m = 0.3) => within(o.x, o.z, r, m), y = this.yard.things.find((t) => !t.hidden && inR(t)), G = this.layout.grounds!, p = G.piece(but);
    if (y) return `Your ${yardOf(y.id)!.item.toLowerCase().replace(/ sapling| bulbs| seeds/, "")} is in the way: tap it to move it`;
    const w = this.wilds().find((o) => o.id !== but && inR(o, 0.4)); if (w) return `The ${G.nameOf(w.id).toLowerCase()} is in the way: tap it to move it`;
    if (this.stores.boxes.some((b) => b !== this.stores.carried && b.kind !== "store" && inR(b, 0.4))) return "Carry the crates and barrels off this ground first";
    if (this.garden.plants.some((pl) => pl.dug && inR(pl))) return "A patch of your garden is here";
    if (this.pots.list.some((o) => inR(o))) return "A crab pot lies here: haul it first";
    const row = this.boats[0]!; // (the ships, the ferry and the moored boats go with the dock; the rowboat goes with her landing)
    if (p?.kind !== "landing" && !row.afloat && Math.hypot(row.x - (r.x0 + r.x1) / 2, row.z - (r.z0 + r.z1) / 2) < 30 && inR(row, 1.5)) return "The rowboat is in the way";
    if (p?.kind !== "dock" && this.boats.some((b) => b.afloat && inR(b, b.LH * 0.6))) return "A boat lies here: move her first";
    return null;
  }
  /** a piece, a tree or a rock has been moved (or put out, or away): everything that goes with it follows */
  private rearranged(id: string, was: Place | null, at: Place | null, box: readonly [number, number, number, number] | null) {
    const G = this.layout.grounds!, p = G.piece(id), spots = p && p.plot !== undefined ? [was, at].flatMap((q) => (q ? [groundOf(p, q)] : [])) : [];
    // (the ground itself: what was levelled, the soil of a plot; one cell is enough for a thing that only moves)
    const o = at ?? was ?? [0, 0, 0], list = [...(box ? [box] : []), ...spots.map((r) => [r.x0, r.z0, r.x1, r.z1] as const)];
    for (const b of list.length ? list : [[o[0] - 0.1, o[1] - 0.1, o[0] + 0.1, o[1] + 0.1] as const]) this.h.reshape?.(b);
    this.grove.settle(this.h.world.standing); this.comb?.settle(); this.helm.repaint();
    if (!p) return;
    this.placePieces(); this.property?.build();
    const row = this.boats[0]!;
    if (p.kind === "landing") { const up = !row.afloat; row.settleAt(this.layout.beach); if (up) row.home(); this.moored.clear(); }
    if (p.kind === "dock") {
      this.ferry?.moved();
      for (const s of this.property?.estate?.boats(this.property.owned) ?? []) { const b = this.boats.find((q) => (q.spec as { key?: string }).key === s.key); if (b) { b.settleAt(s); b.recall(s); } }
      const sh = this.ship, berth = this.layout.berth;
      if (sh && berth && !this.seated && was && within(sh.x, sh.z, groundOf(p, was), 12)) sh.recall(berthFor(berth, sh.form));
      if (row.afloat && !(this.seated && this.boat === row) && was && within(row.x, row.z, groundOf(p, was), 1)) row.recall(this.layout.boathouse!.slip);
      this.clearShip(); this.moored.clear();
    }
    // (whoever stands where it went is put beside it)
    if (at) for (const q of [this.h.player, ...(this.h.others?.() ?? [])] as Player[]) {
      const r = groundOf(p, at); if (p.plot !== undefined || p.kind === "landing" || !within(q.x, q.z, r) || !q.stuck()) continue;
      const out = [[q.x - r.x0, r.x0 - 0.5, q.z], [r.x1 - q.x, r.x1 + 0.5, q.z], [q.z - r.z0, q.x, r.z0 - 0.5], [r.z1 - q.z, q.x, r.z1 + 0.5]].sort((a, b) => a[0]! - b[0]!)[0]!;
      q.x = out[1]!; q.z = out[2]!; q.y = this.scene.heightAt(q.x, q.z) + 0.05; q.vy = 0;
      for (let k = 0; k < 60 && q.stuck(); k++) q.y += 0.1;
    }
  }
  /** trees felled by the axe on your island: the stump goes when the wood has fallen, and it doesn't come back */
  private stumps: { id: string; t: number }[] = [];
  private fellStep(dt: number) {
    const w = this.h.world, G = this.layout.grounds;
    w.timber.heard ??= (what, x, z, tall) => {
      const d = Math.hypot(x - this.who.x, z - this.who.z), vol = Math.min(1, 0.5 + tall / 24) / (1 + d / 12);
      if (what === "cut") { sfx("knock", { vol }); if (d < 6) for (const e of this.extras) e.axe?.(x, z); } else sfx(what === "creak" ? "timber" : "treefall", { vol }); if (what === "crash" && d < 16) buzz([30, 40, 20]);
    };
    if (w.felled.length) {
      const l = w.felled.splice(0);
      for (const e of this.extras) e.timber?.(l.map((t) => ({ x: t.at.x, z: t.at.z })), this.ctx);
      if (!G && setting.pack) { if (!this.scene.topples) sfx("dig"); this.tour.event("fell"); this.hud.say(l.some((t) => w.toppled.has(t)) ? "🪓 Timber! Chop the fallen trunk into logs" : "🪓 Timber! Walk up to the wood to gather it", 2.4); }
      if (G && this.property) for (const t of l) { const s = w.standing.find((o) => o.things.includes(t)); if (s) { this.stumps.push({ id: wildName(s.kind, s.from), t: 2.5 }); sfx("dig"); this.tour.event("fell"); } }
    }
    if (!this.stumps.length || !G) return;
    for (const s of this.stumps) if ((s.t -= dt) <= 0) { const at = this.wilds().find((o) => o.id === s.id); G.put(s.id, 0); if (at) this.rearranged(s.id, [at.x, at.z, 0], null, null); if (live === this) this.save(); }
    this.stumps = this.stumps.filter((s) => s.t > 0);
  }
  /** the axe on a tree you planted: three blows (one for a sapling) */
  private blows = new Map<Thing, number>();
  private chopYard(t: Thing) {
    const n = (this.blows.get(t) ?? 0) + 1, need = t.g < 0.4 ? 1 : 3; this.h.swing?.(); buzz(n < need ? 12 : 40); sfx("knock");
    this.blows.set(t, n); if (n < need) return;
    this.blows.delete(t);
    const sp = yardOf(t.id)!, wood = Math.max(1, Math.round(t.g * 6)), op: BuildOp = { o: "yx", x: t.x, z: t.z };
    if (!this.build.apply(op, true)) return;
    give(this.h.inventory, "Wood", wood); this.h.showInventory(); this.tour.event("fell");
    if (!this.actor) this.toldBuild(op);
    this.save(); this.hud.say(`🪓 +${wood} wood from the ${sp.item.toLowerCase().replace(" sapling", "")} tree`, 1.6);
  }
  /** the spade on a tree, a rock, a bush or a fence: a big one takes two digs; it comes up whole, to be put out elsewhere */
  private dug: { of: unknown; n: number } = { of: null, n: 0 };
  private digUp(what: { id: string } | { t: Thing }) {
    const G = this.layout.grounds!, big = "id" in what ? /^(olive|pine|cypress|outcrop)/.test(what.id) : yardOf(what.t.id)?.kind === "tree" && what.t.g > 0.6, key = "id" in what ? what.id : what.t;
    this.dug = { of: key, n: this.dug.of === key ? this.dug.n + 1 : 1 };
    this.h.swing?.(); buzz(14); sfx("dig");
    if (big && this.dug.n < 2) { this.hud.say("🌳 It's loose: dig once more", 1.4); return; }
    this.dug = { of: null, n: 0 };
    if ("id" in what) { this.build.storePiece(what.id); this.tour.event("piece"); return; }
    const t = what.t, item = yardOf(t.id)!.item;
    if (this.build.run({ o: "yl", x: t.x, z: t.z }, { o: "yp", i: item, x: t.x, z: t.z, r: t.yaw, s: t.seed, g: t.g, f: t.f })) this.hud.say(`🎒 +1 ${item.toLowerCase()}`, 1.4);
    void G;
  }
  /** which way the axe must swing to bite the tree's wood: trunks lean and fork, so its foot is not always the place */
  private trunkRay(t: { id: string; x: number; y: number; z: number }) {
    const w = this.h.world, e = this.who.eye, l = Math.hypot(t.x - e[0]!, t.z - e[2]!) || 1, sx = -(t.z - e[2]!) / l, sz = (t.x - e[0]!) / l;
    for (const y of [0.7, 0.5, 0.9, 0.3, 1.2]) for (const s of [0, -0.15, 0.15, -0.3, 0.3, -0.45, 0.45]) {
      const d = [t.x + sx * s - e[0]!, t.y + y - e[1]!, t.z + sz * s - e[2]!], n = Math.hypot(d[0]!, d[1]!, d[2]!), v = d.map((k) => k / n), hit = w.raycast(e, v, 3.2), th = hit && w.thingAt(hit.cell);
      if (th && w.standing.some((o) => o.things.includes(th) && wildName(o.kind, o.from) === t.id)) return v;
    }
    return null;
  }
  /** in a land whose woods are not yours to rearrange: the way the axe must swing to bite the standing tree in front of you, or a trunk that lies felled there (null: none in reach) */
  private wildTree(): number[] | null {
    const w = this.h.world, p = this.who, a = this.ahead(1.1), e = p.eye; let best: (typeof w.things)[number] | null = null, bd = 1.3;
    for (const t of w.things) {
      const d = Math.hypot(t.at.x - a.x, t.at.z - a.z); if (d >= bd || t.gone || Math.abs(t.at.y - p.footY) > 1.5 || cutsOf(t.kind) !== "tree" || w.stumps.has(t)) continue;
      bd = d; best = t;
    }
    if (!best) {
      const near = [...w.timber.logs()].map((q) => ({ q, d: Math.hypot(q.x - a.x, q.z - a.z) })).filter((o) => o.d < 1.6 && Math.abs(o.q.y - p.footY) < 1.8).sort((m, n) => m.d - n.d);
      for (const { q } of near) { const d = [q.x - e[0]!, q.y - e[1]!, q.z - e[2]!], n = Math.hypot(d[0]!, d[1]!, d[2]!), v = d.map((k) => k / n), hit = w.raycast(e, v, 3.2); if (hit && w.isLog(hit.cell)) return v; }
      return null;
    }
    const l = Math.hypot(best.at.x - e[0]!, best.at.z - e[2]!) || 1, sx = -(best.at.z - e[2]!) / l, sz = (best.at.x - e[0]!) / l;
    for (const y of [0.7, 0.9, 0.5, 1.2]) for (const s of [0, -0.15, 0.15, -0.3, 0.3]) {
      const d = [best.at.x + sx * s - e[0]!, best.at.y + y - e[1]!, best.at.z + sz * s - e[2]!], n = Math.hypot(d[0]!, d[1]!, d[2]!), v = d.map((k) => k / n), hit = w.raycast(e, v, 3.2);
      if (hit && w.isAt(best, hit.cell, 1.75)) return v;
    }
    return null;
  }
  /** the tree in front of you for the axe's button, or anything the spade can dig up */
  private aheadThing(tree: boolean): { id: string; x: number; y: number; z: number } | { t: Thing } | null {
    const p = this.who, a = this.ahead(1.1), G = this.layout.grounds; if (!G || !this.property) return null;
    let best: { id: string; x: number; y: number; z: number } | { t: Thing } | null = null, bd = 1.3;
    for (const w of this.wilds()) { const l = G.look(w.id)!; if (tree && !l.tree) continue; const d = Math.hypot(w.x - a.x, w.z - a.z) - l.r * 0.5; if (d < bd && Math.abs(w.y - p.footY) < 1.5) { bd = d; best = w; } }
    for (const t of this.yard.things) { if (tree && yardOf(t.id)?.kind !== "tree") continue; const d = Math.hypot(t.x - a.x, t.z - a.z); if (d < Math.min(bd, 1)) { bd = d; best = { t }; } }
    return best;
  }

  /** the islanders' boats moored at your dock: more of them as the home grows */
  private estateBoats() {
    const pr = this.property; if (!pr?.estate) return;
    for (const spec of pr.estate.boats(pr.owned)) if (!this.estateKeys.has(spec.key)) { this.estateKeys.add(spec.key); this.boats.push(new Boat(this.scene, spec)); this.moored.clear(); }
  }
  private estateKeys = new Set<string>();


  // ── frame ──
  /**
   * Sailing away (the viewer calls this before it builds the next island): let go of everything on the page that
   * points back at this game. Otherwise its window listeners, HUD and tour keep the game, and through it the old
   * island's world, alive: Carthage is ~600 MB, and an iPhone tab with two islands in memory is killed (it reloads).
   */
  dispose() {
    this.off.abort("sailed away"); // (a plain reason: the default one keeps a stack that holds this)
    this.build.dispose(); this.hud.dispose(); this.ways?.dispose(); this.tour.dispose();
    if (live === this) { live = null; sky.skip = null; this.wx.onChange = null; }
    const w = window as unknown as { __game?: unknown };
    if (w.__game === this) w.__game = null;
  }
  update(dt: number, inp: Input): boolean {
    this.time += dt;
    const t = this.time, p = this.who, bag = this.h.inventory;
    // the clock and the weather; what the weather asks of you (checked twice a second)
    this.wx.update(dt, this.tour.on);
    // the year turns with the days; the sea is choppier in a storm (out at sea, island/chain/seas.ts says how big the swell is there)
    const se = seasonOf(applySeason(this.wx.day, this.wx.hour));
    if (se.id !== this.seasonSeen) { if (this.seasonSeen) this.hud.say(`${se.icon} ${se.tell}`, 3); this.seasonSeen = se.id; }
    sky.chop = storminess() * 0.55; sky.swell = 0.07 * (1 + storminess());
    if ((this.needT -= dt) <= 0) { this.needT = 0.5; this.weatherCheck(); }
    // hunger: it drains faster for each need your clothes don't meet; empty, you pass out
    const now = this.wx.day * 24 + this.wx.hour, rested = now < this.restedUntil;
    if (!this.sleeping && !this.ride) this.hunger = Math.max(0, this.hunger - HUNGER_PER_S * (1 + NEED_DRAIN * (this.needs.length + (this.tired ? 1 : 0))) * (rested ? RESTED : 1) * this.aled * dt);
    this.sleepStep(dt, inp); this.passageStep(dt, inp);
    this.hud.hunger(this.hunger);
    if (setting.survival) this.vitalStep(dt, now, inp);
    else if (this.hearts < 3 && (this.mendT -= dt) <= 0) { this.mendT = 20; this.hearts = Math.min(3, this.hearts + 1); this.hud.hearts(this.hearts < 3 ? this.hearts : null); }
    this.fightStep(dt, inp); this.sneakStep(dt, inp); this.climbStep(dt);
    if (this.faintT >= 0) {
      this.faintT += dt; inp.fwd = 0; inp.right = 0; inp.run = false; inp.jump = false;
      if (this.faintText && this.faintT > this.faintLag) { this.hud.faint(this.faintText); this.faintText = ""; }
      if (this.faintGo && this.faintT > 1.4 + this.faintLag) { const go = this.faintGo; this.faintGo = null; go(); }
      if (this.faintT > 5 + this.faintLag) { this.faintT = -1; this.faintLag = 0; this.hud.faint(null); }
    } else if ((setting.survival ? this.hearts : this.hunger) <= 0 && !this.sleeping && !this.ride) this.passOut();
    this.hud.bagCount(setting.pack ? slotsUsed(bag) : Object.values(bag).reduce((a, n) => a + (n >= 1 ? Math.floor(n) : 0), 0));
    if (setting.survival) { /* (game/survival.ts says so itself) */ }
    else if (this.hunger < 20 && !this.warnedHungry) { this.warnedHungry = true; this.hud.say("Hungry! Open 🎒 and eat, or cook something", 3); }
    else if (this.hunger > 30) this.warnedHungry = false;
    if (this.hunger <= 0 || (setting.survival && (this.vit.water <= 0 || this.vit.sleep <= 0))) { inp.run = false; inp.fwd *= 0.65; inp.right *= 0.65; }
    if ((this.stores.carried || this.carryingAnimal()) && !this.seated) { inp.run = false; inp.fwd *= 0.8; inp.right *= 0.8; } // a load in your arms: no running
    if (this.arms && !this.seated && !this.driver) { const w = 1 - this.arms.weight; inp.fwd *= w; inp.right *= w; } // (iron is heavy)
    if (setting.pack) this.packStep(inp);
    this.bowStep(dt, inp);
    if (this.gripping) { inp.run = false; inp.jump = false; inp.fwd *= 0.85; inp.right *= 0.85; } // (a cart behind you)
    this.grove.update(dt, t, p.x, p.z);
    if (this.grove.v !== this.layers[L_OLIVES]!.v) this.layers[L_OLIVES] = { mesh: this.grove.mesh, v: this.grove.v };
    // what was mown grows back in a day, out of your sight
    if ((this.regrowT -= dt) <= 0) { this.regrowT = 2; this.h.regrow?.(t, REGROW, 12); }
    this.pots.update(t);
    if (this.pots.v !== this.layers[L_POTS]!.v) this.layers[L_POTS] = { mesh: this.pots.mesh, v: this.pots.v };
    if ((this.pantryT += dt) >= 1) {
      if (!saves.visit.on) this.keepFood(this.pantryT); // (visiting online: the host's pantry ages the household's food)
      this.pantryT = 0;
      if (this.wx.spell.rain > 0.3) this.garden.rain(this.time); // (rain waters every garden and patch on the island)
      this.contestTick(); this.festNews();
      const isle = this.layout.isle ?? "home", cs = this.combSave[isle], d = Math.floor(this.wx.day);
      this.comb?.setDay(d, cs && cs.day === d ? cs.taken : []);
    }
    const dev = document.body.classList.contains("g-dev");
    if (dev !== this.devWas) { this.devWas = dev; if (!dev) this.h.setTool?.(this.kit.spec.kind); if (dev) this.showTray(false); }
    this.stores.update();
    if (this.stores.v !== this.layers[L_STORES]!.v) this.layers[L_STORES] = { mesh: this.stores.mesh, v: this.stores.v };
    // cooking (and the fires laid in the open, game/campfire.ts)
    if (setting.pack) this.kitchen.hearths(this.extras.flatMap((x) => x.hearths ?? []));
    for (const r of this.kitchen.update(dt, (j) => j.seat === undefined || j.seat === this.netSeat || (this.netSeat === 0 && !this.netCarriers.has(j.seat)))) { sfx("done"); give(bag, r.out, r.n); this.h.showInventory(); this.hud.say(`${iconOf(r.out) ?? ""} ${label(r.out)} is ready!`, 2); buzz([20, 40, 20]); this.refreshPanel(); }
    this.hud.jobs([...this.kitchen.jobs.map((j) => ({ icon: iconOf(j.r.out) ?? "", name: label(j.r.out), left: j.r.secs - j.t })), ...this.contestChip(), ...this.desk.chips()]);
    this.garden.update(t);
    if (this.garden.v !== this.layers[L_GARDEN]!.v) this.layers[L_GARDEN] = { mesh: this.garden.mesh, v: this.garden.v };
    this.buildStep(dt); this.fellStep(dt); this.pieceStep(dt);
    this.hangDoor();
    this.yard.update(t);
    const land = this.layout.land, yv = this.yard.v + (land?.v ?? 0) * 1e6;
    if (yv !== this.layers[L_YARD]!.v) { // (with the flowers of the meadows you painted)
      const a = this.yard.mesh, b = land?.flowers((x, z) => !!this.yard.at(x, z)), m = b?.length ? new Float32Array(a.length + b.length) : a;
      if (b?.length) { m.set(a); m.set(b, a.length); }
      this.layers[L_YARD] = { mesh: m, v: yv };
    }
    this.fishing.trail = !!setting.lake && (this.seated || !!this.underway);
    this.fishing.update(dt, t, (k, n) => { give(bag, k, n); this.h.showInventory(); });
    const fs = this.fishing.state;
    if (fs !== this.fishWas) { if (fs === "wait") this.tour.event("cast"); if (fs === "reel") this.tour.event("hooked"); this.fishWas = fs; }
    this.tour.update(dt);
    this.sound(dt, inp);

    // the wind turns slowly round the east and gusts
    // (stronger in a gale or a storm, softer in fog: farm/sky.ts wind)
    const wa = Math.PI + 0.45 * Math.sin(t / 95) + 0.15 * Math.sin(t / 23);
    this.wind = { x: Math.cos(wa), z: Math.sin(wa), k: (0.7 + 0.3 * Math.sin(t / 41)) * Math.min(1.5, 0.6 + 0.4 * sky.wind) * (blest("water") ? BLESS.water.k : 1) };
    { const over = wearOff(this.wx.day * 24 + this.wx.hour); if (over) this.hud.say(`${BLESS[over].icon} The land spirits' blessing has worn off`, 2.6); }
    // the boats: the one you sit in is steered with the move stick; the rest drift to a stop and rest
    let moved = false;
    const b = this.boat;
    this.pickShip();
    for (const s of this.fleet) s.handsTrim = s.crew > 0 && s.crew >= (classOf(s.spec.id)?.crew ?? 0);
    if (this.helm.mapMode) { this.mapT += dt; inp.fwd = 0; inp.right = 0; inp.jump = false; inp.run = false; } // (reading the chart: you stand still, the boat holds on)
    else this.mapT = 0;
    // standing on a deck: the boat carries you (and the walls of your house stand in the way)
    p.extra = this.decks;
    if (!this.seated) this.decks.hold(p);
    // (the other players at this screen stand on the decks too, and are carried the same way)
    const others = this.h.others?.() ?? [], grips = others.map((o) => { o.extra = this.decks; return this.decks.grip(o); });
    if (this.seated || this.course?.b !== this.underway) this.course = null; // (steered again, or no one was aboard: a new heading next time)
    this.underway = null;
    for (const o of this.boats) {
      if ((o === b && this.seated) || (o === this.ferry?.boat && this.ferry.sailing)) continue;
      if (this.netSteer(o, dt)) continue; // (a friend online is in her: she goes where they sail her)
      if (setting.lake) { // (sails set and someone aboard: she sails on; no one aboard: she loses her way, and waits)
        if (this.sailsOn(o, grips)) this.holdCourse(o, dt, t); else o.drift(dt, this.shore, t, this.wind, this.boats);
      } else if (o.crew > 0 && this.fleet.includes(o) && Math.abs(o.speed) > 0.05) o.drive(dt, 0, 0, this.shore, t, this.wind, this.boats); // the hands hold her course
      else o.drift(dt, this.shore, t, this.wind, this.boats);
    }
    if (!this.seated) { const turn = this.decks.carry(p); p.yaw += turn; this.decks.sway(p, dt); } else p.heave = 0;
    others.forEach((o, i) => { o.yaw += this.decks.release(o, grips[i]!); this.decks.sway(o, dt); });
    if (this.dancing) { // the move stick or jump stops the dance (let go of it first); the fair's music stopping does too
      const push = Math.hypot(inp.fwd, inp.right) > 0.5 || inp.jump, fh = this.festNow();
      if (!push && Math.hypot(inp.fwd, inp.right) < 0.2) this.dancing.armed = true;
      if ((push && this.dancing.armed) || !fh?.dancing || this.seated) this.stopDance();
      else { inp.fwd = 0; inp.right = 0; inp.jump = false; inp.run = false; this.danceStep(dt, fh.f); }
    }
    if (this.sitting) { // the move stick or jump gets you up; till then you stay put on the seat
      // (still holding the stick from walking up to it doesn't count: it must be let go first)
      const push = Math.hypot(inp.fwd, inp.right) > 0.5 || inp.jump;
      if (!push && Math.hypot(inp.fwd, inp.right) < 0.2) this.sitting.armed = true;
      if (this.seated || (push && this.sitting.armed)) this.getUp();
      else { const sp = this.sitting.spot; p.x = sp.x; p.z = sp.z; p.y = sp.y + 0.82 - 1.6; p.vy = 0; moved = true; }
    }
    if (this.ride && this.ferry) { // on the ferry's bench: the captain sails, you look about
      const t0 = this.ferry.seat().frame.t, fb = this.ferry.boat;
      p.x = t0[0]; p.y = t0[1] + 0.27; p.z = t0[2]; p.vy = 0; p.heave = 0; p.yaw += fb.turn * dt; moved = true;
      inp.fwd = 0; inp.right = 0; inp.jump = false; inp.run = false;
    }
    const reins = this.driver;
    if (reins) { // up on a cart or a wagon: the move stick drives the horses
      if (this.panel || this.faintT >= 0) { inp.fwd = 0; inp.right = 0; inp.jump = false; }
      p.yaw += reins.drive!(dt, inp, this.ctx);
      const s = reins.driverSeat!(), f = s.frame; p.x = f.t[0]; p.z = f.t[2]; p.y = f.t[1] + s.seatY + 0.8 - 1.6; p.vy = 0; p.heave = 0; moved = true;
      inp.fwd = 0; inp.right = 0; inp.jump = false; inp.run = false;
    }
    this.hud.breath(this.driver?.breath ?? null);
    const short = this.seated && b === this.ship && b.crew < (classOf(b.spec.id)?.crew ?? 0);
    if (this.seated) {
      if (short && (inp.fwd > 0.2) && this.sailT <= 0) { this.sailT = 4; this.hud.say(`She needs ${classOf(b.spec.id)!.crew} hands to sail: hire them at ${this.layout.harbours ? "the harbourmaster's" : "the market"}`, 2.4); }
      const turn = this.fishing.busy || short ? b.drive(dt, short ? -1 : 0, short ? inp.right : 0, this.shore, t, this.wind, this.boats) : b.drive(dt, inp.fwd, inp.right, this.shore, t, this.wind, this.boats);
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
        this.sailT -= dt;
        if (b.upwind && !this.upwindSaid && b.set > 0.4 && this.sailT <= 0) { this.sailT = 6; this.upwindSaid = true; this.hud.say("Into the wind: slow going. Steer off it to go faster", 2.4); }
        if (b.over > 0.5 && this.sailT <= 0) { this.sailT = 8; this.hud.say("⚠️ Too much sail for this wind: reef!", 2); buzz([20, 30, 20]); }
      }
    } else {
      if (this.hud.holding === "push") {
        const r = this.boats[0]!, d = r.push(1.1 * dt), [fx, fz] = r.fwd;
        // you walk along behind it: square to the stern, wherever you took hold and whatever the stick says
        const [sx, sz] = r.stern, k = 1 - Math.exp(-dt * 10);
        p.x += fx * d; p.z += fz * d; p.x += (sx - p.x) * k; p.z += (sz - p.z) * k;
        p.y = Math.max(p.y, this.scene.heightAt(p.x, p.z));
        if (r.afloat) { this.hud.holding = null; this.hud.say("It floats! Wade out and get in", 2.2); buzz(30); }
        else if (Math.random() < dt * 3) buzz(6);
      }
    }

    this.towNet(dt);
    this.hud.wind(null);
    this.seafaring(dt);

    // what can be done here (checked a few times a second), and what was pressed
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.2; this.scan(); }
    const a = this.hud.take();
    if (a) this.press(a);
    if (this.panel?.kind === "cook" && Math.hypot(this.panel.spot.x - p.x, this.panel.spot.z - p.z) > 3.5) this.open(null);
    const mk = this.mart.market;
    if (this.panel?.kind === "place" && this.panel.at && Math.hypot(this.panel.at.x - p.x, this.panel.at.z - p.z) > 4) this.open(null);
    if (this.panel?.kind === "market" && mk && Math.hypot(mk.x - p.x, mk.z - p.z) > 5) this.open(null);
    // the upgrade path's Buy buttons work where you stand: redraw it when you come to (or leave) your house or a market
    if (this.panel?.kind === "path" || this.panel?.kind === "roads" || this.panel?.kind === "boats" || (this.panel?.kind === "market" && this.panel.tab === "up")) {
      const w = this.where(), k = `${w.home}${w.market}${w.boats}`;
      if (k !== this.whereWas) { this.whereWas = k; this.refreshPanel(); }
    }
    if (this.panel?.kind === "depot" && !this.atDepot()) this.open(null);
    if (this.panel?.kind === "jobs" && this.atBoard() !== this.jobsAt) this.refreshPanel(); // (taken and handed in only at the board)
    if ((this.panel?.kind === "ferry" && !this.ferry?.near(p.x, p.z)) || (this.panel?.kind === "boathouse" && !this.atBoathouse(1.5))) this.open(null);
    if (this.panel?.kind === "talk" && Math.hypot(this.panel.who.x - p.x, this.panel.who.z - p.z) > 4.5) this.open(null); // walked off mid-chat
    if (this.panel?.kind === "well" && !this.aboard(this.panel.boat)) this.open(null);
    if (this.panel?.kind === "cargo" && (this.nearBoat() !== this.panel.boat || this.stores.carried)) this.open(null);
    if (this.panel?.kind === "box" && this.panel.box.kind === "store") { if (!this.storeHere()) this.open(null); }
    else if (this.panel?.kind === "box" && (Math.hypot(this.panel.box.x - p.x, this.panel.box.z - p.z) > 3 || this.stores.carried === this.panel.box)) this.open(null);
    if (this.panel?.kind === "bag" && this.panel.tab === "stow" && this.panel.hold && !this.holds().some((o) => o.id === (this.panel as { hold?: string }).hold)) this.refreshPanel(); // (walked away from it)
    if ((this.dawnT -= dt) <= 0) { this.dawnT = 2; this.helpersDue(); this.barnDawn(); this.contractsDue(); }
    if (setting.roads && (this.badgeT -= dt) <= 0) { this.badgeT = 1.5; this.badge(); }
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }

    // moving meshes: the boats under way, the line and bobber, the fires; the moored boats when one comes or goes
    const out: number[] = [], dry: number[] = [];
    let changed = false;
    // (The Realm: standing on a deck under sail, a sail between the camera and you is left off the picture)
    const under = setting.lake && !this.seated && !this.ride ? this.decks.boat : null;
    if (setting.lake) document.body.classList.toggle("h-deck", !!this.underway);
    for (const o of this.boats) o.sight = o === under && o.sails && o.set > 0.05 ? this.deckSight(o) : null;
    this.sight.look(this.h);
    for (const o of this.boats) {
      const rest = o.resting && !(this.seated && o === b);
      if (rest !== this.moored.has(o)) { changed = true; if (rest) this.moored.add(o); else this.moored.delete(o); }
      else if (rest && o.reloaded) changed = true; // (loaded or unloaded where she lies)
      // (out of view, or so far off that it is less than a few pixels, it is not made)
      if (!rest && !(o === b && this.seated) && (Math.hypot(o.x - p.x, o.z - p.z) > 30 * o.LH + 200 || !this.sight.sees(o.x, o.y + o.LH, o.z, o.LH * 3 + 4))) continue;
      if (!rest) { o.mesh(out, t); o.dry(dry); }
      o.rollerMesh(out);
      if (o.stock.length && Math.hypot(o.x - p.x, o.z - p.z) < 110) stockMesh(out, o, t, rest);
    }
    if (changed) {
      const m: number[] = [], md: number[] = [];
      for (const o of this.moored) { o.restMesh(m); o.dry(md, true); }
      this.layers[L_MOORED] = { mesh: new Float32Array(m), v: this.layers[L_MOORED]!.v + 1 };
      this.layers[L_MOORED_DRY] = { mesh: new Float32Array(md), v: this.layers[L_MOORED_DRY]!.v + 1, dry: true };
    }
    this.fishing.mesh(out, p.eye, t);
    if (this.towing) { const o = this.towing, sx = -o.LH * 0.86, w = o.half(sx, 0.4) + 0.05, y = o.form.sheer * o.g * 1.1; this.trawl.mesh(out, o.world(sx, y, w), o.world(sx, y, -w), this.scene.waterY, t); }
    this.kitchen.mesh(out, t);
    if (this.cot) this.cotMesh(out);
    else if (this.camp) put(bedrollModel(), this.camp.x, this.camp.floor + 0.01, this.camp.z, Math.atan2(-this.camp.head[1], this.camp.head[0]), out);
    this.property?.estate?.smoke(out, t);
    if (this.property?.owned.has("cellar")) { // (its doors go up while you look in, and shut when you have done)
      if (this.panel?.kind !== "box") this.cellarOpen = false;
      this.cellarT = Math.max(0, Math.min(1, this.cellarT + (this.cellarOpen ? dt : -dt) / 0.45));
      const at = this.property.cellarAt; put(hatchDoors(this.cellarT), at.x, this.scene.heightAt(at.x, at.z), at.z, at.yaw, out);
    }
    if (this.comb) { this.comb.glints(out, t, p.eye); if (this.comb.v !== this.layers[L_COMB]!.v) this.layers[L_COMB] = { mesh: this.comb.mesh, v: this.comb.v }; }
    if (this.property && this.property.v !== this.layers[L_HOME]!.v) this.layers[L_HOME] = { mesh: this.property.mesh, v: this.property.v, built: true };
    this.crewMesh(dt); this.helpersStep(dt);
    // the box in your arms: where the character stood last frame (in first person, just in front of you)
    const bd = this.time - this.body.t < 0.2 ? this.body : { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    this.stores.carriedMesh(out, bd.x, bd.y, bd.z, bd.yaw);
    if (this.armful) heldBeast(out, this.armful, bd, t, t);
    this.placing();
    for (const [, e] of this.netHeld) { const c = this.netCarriers.get(e.seat); if (c) this.stores.heldMesh(out, e.b, c.x, c.y, c.z, c.yaw); }
    this.layers[L_MOVING] = { mesh: new Float32Array(out), v: this.layers[L_MOVING]!.v + 1 };
    this.layers[L_DRY] = { mesh: new Float32Array(dry), v: this.layers[L_DRY]!.v + 1, dry: true };
    // the sea's life: dolphins come to ride with a boat that is under way
    const [bx, bz] = b.fwd;
    this.extras.forEach((x, i) => {
      x.update(dt, t, this.ctx);
      const l = this.layers[L_EXTRA + i]!;
      if (l.v !== x.v) this.layers[L_EXTRA + i] = { mesh: x.mesh, v: x.v, people: x.snowless };
    });
    this.guideStep(dt); this.ways?.update(this.tour.on || this.sleeping || this.faintT >= 0 ? null : this.heading(null));
    this.layers[L_LIFE] = { mesh: this.sea.update(dt, t, p.eye, this.seated ? { x: b.x, z: b.z, fx: bx, fz: bz, speed: b.speed } : null), v: this.layers[L_LIFE]!.v + 1 };
    const wy = this.scene.waterY, wet = p.swimming || (!this.seated && p.y < wy - 0.12);
    this.nightLife.update(dt, t, {
      eye: p.eye, day: this.wx.day, boats: this.boats.map((o) => ({ b: o, moored: this.moored.has(o) })),
      me: { boat: this.seated ? b : null, rowing: this.seated && !b.sails ? this.rowPull : 0, rowPh: this.rowPh, inWater: wet, moving: Math.hypot(inp.fwd, inp.right) > 0.2, x: p.x, z: p.z },
      kitchen: this.kitchen, yard: this.yard, say: (text) => { this.hud.say(text, 5); buzz(20); },
    });
    if (this.nightLife.v !== this.layers[L_NIGHT]!.v) this.layers[L_NIGHT] = { mesh: this.nightLife.mesh, v: this.nightLife.v };
    return moved;
  }

  // ── seafaring: the compass and rigging, below deck, the galley, the chart, the shipwright ──
  private readonly sight = new Sight();
  /** where you are on the sea chart (sea coordinates: this island's place on it plus where you stand) */
  private seaPos(): [number, number] {
    const c = seaChart(), at = c?.isles.find((i) => i.id === c.here)?.at ?? [0, 0], p = this.who;
    return [at[0] + p.x, at[1] + p.z];
  }
  /** the season, the hour and the weather, for what bites (game/running.ts) */
  private get seaNow(): Sea { return { season: seasonAt(this.wx.day, this.wx.hour), hour: this.wx.hour, weather: this.wx.id }; }
  /** the water nearest you, in a land with a sea and fresh water both */
  private get waterHere() { return this.layout.water && this.sea.waterNear(this.who.x, this.who.z); }
  /** the kinds running now, by name; one you haven't caught yet stays a riddle */
  private runText() {
    const book = readBook(), l = running(this.seaNow, this.rod, 3, this.waterHere, this.layout.ground?.(this.who.x, this.who.z)).map((s) => (book[s.name] ? `${s.icon} ${s.name}` : "❔ something new"));
    return [...new Set(l)].join(" · ") || "Nothing much: try at dawn or dusk";
  }
  /** where fish are running round this island, for the chart (sea coordinates): a deckhand sees the shoals, a master fisher the tuna too */
  private fishOnChart() {
    const l = this.ranks.level("fisher"), c = seaChart(), at = c?.isles.find((i) => i.id === c.here)?.at ?? [0, 0];
    return PERK.shoals(l) ? this.sea.shoals(PERK.tuna(l)).map((f) => ({ x: at[0]! + f.x, z: at[1]! + f.z, tuna: f.tuna })) : [];
  }
  /** the heading as a bearing: the boat's bow (or where you face, ashore) */
  private heading(b: Boat | null) {
    if (b) { const [fx, fz] = b.fwd; return bearing(fx, fz); }
    const p = this.who; return bearing(-Math.sin(p.yaw), -Math.cos(p.yaw));
  }
  private helmView(b: Boat): HelmView {
    const w = this.wind;
    return {
      afloat: true, helm: this.seated && b === this.boat && !this.fishing.busy && !!b.spec.owned, heading: this.heading(b), speed: b.speed,
      windTo: bearing(w.x, w.z), windK: w.k, sea: this.seaPos(),
      sails: b.sails && b !== this.ferry?.boat && !this.loader.on, setStep: b.setStep, // (the ferry's sail is the captain's business)
      setName: SET_NAME[b.setStep]!, anchored: b.anchored, weighing: b.weighing, handMap: !b.places.chart,
      trim: b.trim, ideal: b.ideal, trimRange: b.trimRange, hint: b.trimHint, over: b.over, upwind: b.upwind, handsTrim: b.handsTrim, tack: b.tack,
      ship: this.seated && b === this.boat && b.spec.owned ? { name: classOf(b.spec.id)?.name ?? "Your boat", icon: classOf(b.spec.id)?.icon ?? "⛵", load: b.hold.length + b.deckLoad.length, holds: b.capacity, crew: b.crew, point: b.form.point, square: b.form.rig === "square", fed: this.hunger / 100, wet: this.vit.water / 100 } : null,
    };
  }
  /** the top of what you can stand on at (x, z) below `under` (the world, the house and estate, the stores: not the
   * boats), down to just over the water; null if nothing */
  private surf = (x: number, z: number, under: number) => {
    const w = this.h.world, wy = this.scene.waterY;
    for (let y = under; y > wy; y -= 0.05) {
      const t = this.property?.topAt(x, y, z) ?? this.stores?.topAt(x, y, z) ?? null;
      if (t !== null) return t;
      if (w.solid(x, y, z)) { let top = y; while (top < under && w.solid(x, top + 0.01, z)) top += 0.01; return top; }
    }
    return null;
  };
  /** each frame: the compass, the cut-away view below deck, the ship's galley stove, a storm's seas on deck */
  private seafaring(dt: number) {
    const p = this.who, under = this.seated ? null : this.decks.under(p), on = this.seated ? this.boat : under;
    for (const o of this.boats) { const c = !!under && o === under && o.below(p.y - o.y); if (c !== o.cut) { o.cut = c; o.stirred = true; }
      const a = this.loader.on && o === under && o.canopied; if (a !== o.airy) { o.airy = a; o.stirred = true; } }
    // the big ships lying alongside run a gangplank out to the quay (game/boat.ts gangway), so you walk aboard
    for (const o of this.boats) if (o.decked) o.gangway(this.surf);
    this.helm.update(dt, on ? this.helmView(on) : null);
    if (this.helm.mapMode) {
      this.markChart(); this.helm.tick(this.seaPos(), this.heading(on));
      if (this.helm.mapMode === "table" && !on) this.helm.close();
    }
    // the galley stove sails with her: a cooking spot the kitchen knows, moved to where the stove is now
    const sh = this.ship, gl = sh?.afloat ? sh.places.galley : null;
    if (sh && gl) {
      if (!this.galley) { this.galley = { at: "pot", x: 0, y: 0, z: 0, yaw: 0 }; this.kitchen.spots.push(this.galley); }
      const [x, y, z] = sh.fromLocal(gl.x, gl.y, gl.z);
      Object.assign(this.galley, { x, y, z, yaw: sh.yaw });
    } else if (this.galley) { const g = this.galley; this.kitchen.spots = this.kitchen.spots.filter((s) => s !== g); this.kitchen.jobs = this.kitchen.jobs.filter((j) => j.spot !== g); this.galley = null; }
    // in a storm, a sea over the deck may take a crate lashed there (stow it below!)
    const storm = sky.chop > 0.55;
    for (const o of this.boats) if (o.stock.length) {
      for (const s of tendStock(o, dt, storm && Math.abs(o.speed) > 0.3, p)) this.hud.say(`${BEASTS[s.kind].icon} The ${BEASTS[s.kind].name} aboard is hungry: give it some wheat or greens`, 3);
      const scared = o.stock.some((s) => s.fear > 0.6);
      if (scared && !this.fearSaid) { this.fearSaid = true; this.hud.say("⛈️ The storm has frightened your animals: stand by them, or take them below", 3.4); buzz([20, 40, 20]); }
      else if (!scared && !storm) this.fearSaid = false;
    }
    if (sh && sh.deckLoad.length && Math.abs(sh.speed) > 0.6 && storm) {
      if ((this.washT -= dt) <= 0) {
        this.washT = 25 + Math.random() * 20;
        if (Math.random() < 0.45) { const c = sh.lose(); if (c) { this.hud.say(`🌊 A sea swept a ${HOLDS[c.kind as Box["kind"]]?.name.toLowerCase() ?? "crate"} off the deck! Stow cargo below in a storm`, 3); buzz([30, 50, 30]); sfx("splash"); } }
      }
    }
  }
  /** the rigging buttons (and keys): sail, anchor, the map */
  private rigAct(id: HelmAct) {
    const b = this.boat, p = this.who;
    if (id === "map-closed") { this.scanT = 0; return; }
    if (id === "map") {
      if (this.helm.mapMode) { this.helm.close(); return; }
      const on = this.seated ? b : this.decks.under(p);
      if (on?.places.chart) { this.hud.say(on.form.id === "cog" ? "🧭 Her chart lies on the chart table, under the after castle" : "🧭 Her chart table is below deck, aft in the great cabin", 2.6); return; }
      this.fishing.stop(); this.open(null); this.mapT = 0;
      this.markChart(); this.helm.open("hand", this.seaPos(), this.heading(on)); buzz(10); sfx("rustle", { vol: 0.6 });
      return;
    }
    if (!this.seated || !b.spec.owned) return;
    if (id === "sail-up" || id === "sail-down") {
      if (!b.sails) return;
      const j = b.setSail(id === "sail-up" ? 1 : -1);
      this.hud.say(j === 0 ? "🪢 Sails furled" : `⛵ ${SET_NAME[j]}${b.anchored && !b.weighing ? " · weigh the anchor to get under way" : id === "sail-up" && j === 1 ? " · trim: stick ↑ hauls in, ↓ eases" : ""}`, 1.8);
      buzz(12); sfx("rustle", { vol: 0.5 }); this.tour.event("set-sail");
    } else if (id === "anchor") {
      if (b.anchored) { if (!b.weighing) { b.weigh(); this.hud.say(b.crew ? "⚓ The hands heave the anchor up…" : "⚓ Weighing anchor…", 1.6); buzz(10); } }
      else {
        const r = b.dropAnchor(seaDepth(this.scene, b.x, b.z));
        if (r === "deep") this.hud.say(`Too deep to anchor here: her rode reaches ${Math.round(b.form.rode * b.g)} m`, 2.2);
        else if (r === "ok") { this.hud.say("⚓ Anchor's down: she'll lie head to wind", 1.8); buzz([10, 40, 10]); sfx("splash"); }
      }
    }
  }
  /** from head, waist and both sides of you back to where the camera is (farm/viewer.ts), in the boat's frame */
  private deckSight(b: Boat) {
    const p = this.who, e = p.eye, d = p.dir, rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), far = 5.5;
    const at = (x: number, y: number, z: number) => [...b.toLocal(x, y, z)] as [number, number, number];
    const cam = [e[0]! - d[0]! * far, e[1]! - d[1]! * far + 0.6, e[2]! - d[2]! * far] as const;
    return ([[0, 0], [0, -0.9], [0.8, -0.3], [-0.8, -0.3], [0, 0.5]] as const).map(([s, h]) => [at(e[0]! + rx * s, e[1]! + h, e[2]! + rz * s), at(cam[0] + rx * s * 1.5, cam[1] + h * 0.6, cam[2] + rz * s * 1.5)] as const);
  }
  /** the boat whose helm is lashed while you do other things aboard, and the heading she keeps */
  private course: { b: Boat; yaw: number; look: number; told: boolean } | null = null;
  /** ... and is she sailing on this frame? (friends online are told where she goes) */
  private underway: Boat | null = null;
  /** The Realm: does she sail on by herself, with sails set, no one at the helm and someone aboard? */
  private sailsOn(o: Boat, grips: readonly ({ b: Boat } | null)[]) {
    if (!o.sails || !o.afloat || !o.spec.owned || o.anchored || o.setGoal <= 0 || o === this.ferry?.boat) return false;
    if (o.crew < (classOf(o.spec.id)?.crew ?? 0)) return false; // (too few hands to work her)
    return this.decks.boat === o || grips.some((x) => x?.b === o);
  }
  /** her helm lashed: she keeps her heading, the sheets are tended, and the sails come down before she runs into anything */
  private holdCourse(o: Boat, dt: number, t: number) {
    if (this.course?.b !== o) this.course = { b: o, yaw: o.yaw, look: 0, told: false };
    const c = this.course; this.underway = o;
    let e = c.yaw - o.yaw; e = Math.atan2(Math.sin(e), Math.cos(e));
    o.handsTrim = true;
    o.drive(dt, 0, Math.max(-1, Math.min(1, -e * 2.5)), this.shore, t, this.wind, this.boats);
    if ((c.look -= dt) > 0) return;
    c.look = 0.25;
    const v = Math.abs(o.speed), room = o.clearAhead(this.shore, this.boats, v * 8 + 6);
    if (room < v * 1.4 + 1.5) {
      o.setGoal = 0; buzz([20, 40, 20]);
      this.hud.say(`${o.crew ? "The hands take the sails in" : "You let the sail down"}: no room ahead. Take the helm to go on`, 3);
    } else if (room < v * 7 + 4) { if (!c.told) { c.told = true; buzz([30, 40, 30]); this.hud.say("⚠️ Shallows or shore ahead! Take the helm to steer", 2.6); } }
    else c.told = false;
  }
  /** a bunk aboard as a bed: its middle and mattress top, where the head lies, and where to stand beside it */
  private bunkBed(b: Boat, k: { x: number; y: number; z: number; head: number }): Bed {
    const [x, y, z] = b.fromLocal(k.x, k.y, k.z), c = Math.cos(b.yaw), s = Math.sin(b.yaw), hx = k.head * c, hz = -k.head * s;
    const [sx, , sz] = b.fromLocal(k.x, b.floorY, k.z - Math.sign(k.z || 1) * 0.75);
    return { x, z, y, floor: b.y + b.floorY, head: [hx, hz], side: { x: sx, z: sz } };
  }
  /** a bed within reach: yours at home, or a bunk aboard your ship */
  private bedNear(): (() => Bed) | null {
    const p = this.who, pr = this.property;
    if (pr && pr.inside(p.x, p.z)) { const b = pr.bed; if (Math.hypot(b.x - p.x, b.z - p.z) < 1.7 && Math.abs(p.footY - b.floor) < 0.9) return () => pr.bed; }
    const deck = this.decks.under(p);
    if (deck?.spec.owned) for (const k of deck.places.bunks) { const f = () => this.bunkBed(deck, k), b = f(); if (Math.hypot(b.x - p.x, b.z - p.z) < 1.6 && Math.abs(p.footY - b.floor) < 0.9) return f; }
    return null;
  }
  /** at the chart table: stand at it, facing it, and spread the chart */
  private chartTable(deck: Boat) {
    const ct = deck.places.chart; if (!ct) return;
    const p = this.who, [x, y, z] = deck.fromLocal(ct.x, ct.y, ct.z), c = Math.cos(deck.yaw), s = Math.sin(deck.yaw);
    const lx = Math.cos(ct.yaw), lz = Math.sin(ct.yaw), dx = lx * c + lz * s, dz = -lx * s + lz * c;
    p.x = x; p.z = z; p.y = y + 0.01; p.vy = 0; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.4;
    for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05;
    this.fishing.stop(); this.open(null); this.mapT = 0;
    this.markChart(); this.helm.open("table", this.seaPos(), this.heading(deck)); buzz(10); sfx("rustle", { vol: 0.6 }); this.tour.event("chart");
  }
  /** below or up on deck in one step, by the companion ladder */
  private companion(deck: Boat, down: boolean) {
    const s = down ? deck.places.foot : deck.places.hatch; if (!s) return;
    const p = this.who, [x, y, z] = deck.fromLocal(s.x, s.y, s.z);
    p.x = x; p.z = z; p.y = y + 0.02; p.vy = 0;
    for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05;
    buzz(10); sfx("knock", { vol: 0.4 });
    if (down) this.hud.say(deck.places.galley ? "Below deck: the hold, the galley forward, bunks and the chart table aft" : "Below deck: the hold", 2.2);
  }
  /** the shipwright's panel: a section list for the boat chosen, or a section's choices */
  private wrightPanel(w: Extract<NonNullable<CozyGame["panel"]>, { kind: "wright" }>) {
    const ids = [...new Set(this.boats.filter((o) => o.spec.owned && o.spec.id && classOf(o.spec.id)).map((o) => o.spec.id!))];
    const tabs = ids.map((i) => ({ label: `${classOf(i)!.icon} ${classOf(i)!.name}`, on: i === w.boat, go: () => this.open({ kind: "wright", boat: i, section: null }) }));
    const id = w.boat as HullId, look = this.looks[id] ?? {}, cls = classOf(id);
    if (!cls) { this.open(null); return; }
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    if (!w.section) {
      const rows: Row[] = SECTIONS.filter((x) => !x.sails || id !== "rowboat").map((x) => ({ icon: x.icon, name: x.name, sub: wrightNow(id, look, x.id), btn: "Choose", ok: true, go: () => this.open({ ...w, section: x.id }) }));
      if (Object.keys(look).length) rows.push({ icon: "🧽", name: "Back to how she came", sub: "Strip her paint and fittings (free)", btn: "Strip", ok: true, go: () => { this.looks[id] = {}; this.restyleAll(id); this.refreshPanel(); } });
      this.hud.panel(`🎨 Shipwright · ${cls.name}`, rows, tabs);
      return;
    }
    const toggle = w.section === "extras";
    const rows: Row[] = wrightOptions(id, w.section).map((o) => {
      const on = wrightHas(look, o);
      return { icon: o.icon, name: o.label, sub: on ? (toggle ? "✓ Fitted · take it off for free" : "✓ She has this") : o.price ? `${o.price} 🪙` : "Free", btn: on ? (toggle ? "Remove" : "") : o.price ? `Buy ${o.price}` : "Choose", ok: on ? toggle : this.coins >= o.price, go: () => {
        let pick = o;
        if (!on && o.set.name === "?") { const n = prompt("What will you call her?", NAMES[Math.floor(Math.random() * NAMES.length)]); if (!n || !n.trim()) return; pick = { ...o, set: { name: n.trim().slice(0, 18) } }; }
        if (!on && this.coins < o.price) return;
        this.looks[id] = wrightApply(look, pick);
        if (!on && o.price) this.pay(-o.price);
        this.restyleAll(id); buzz([10, 30, 10]); sfx("knock", { vol: 0.5 });
        this.hud.say(on ? "Taken off" : `🎨 ${o.label}: the shipwright's done!`, 1.6);
        this.save(); this.refreshPanel();
      } };
    });
    rows.push({ icon: "↩️", name: "Back", sub: "", btn: "Back", ok: true, go: () => this.open({ ...w, section: null }) });
    this.hud.panel(`${SECTIONS.find((x) => x.id === w.section)!.icon} ${SECTIONS.find((x) => x.id === w.section)!.name} · ${cls.name}`, rows, tabs);
  }
  /** every boat of this class you own gets its new look (and the moored boats' mesh is made again) */
  private restyleAll(id: string) {
    for (const b of this.boats) if (b.spec.owned && b.spec.id === id) { b.restyle(this.looks[id] ?? {}); this.moored.delete(b); }
    this.moored.clear(); this.layers[L_MOORED] = { mesh: new Float32Array(0), v: this.layers[L_MOORED]!.v + 1 };
  }

  /** the hired hands on your ship's deck: one at the helm when you are not, the other by the mast (not while you are below: the deck they stand on is cut away) */
  private crewMesh(dt: number) {
    const sh = this.ship, p = this.who, L = this.layers[L_CREW]!;
    const show = !!sh && !sh.cut && sh.crew > 0 && Math.hypot(sh.x - p.x, sh.z - p.z) < 90;
    if (!show) { if (L.mesh.length) this.layers[L_CREW] = { mesh: new Float32Array(0), v: L.v + 1, people: true }; return; }
    while (this.crewMen.length < sh.crew) { const k = this.crewMen.length; this.crewMen.push(new Character(randomLook(seeded(31 + k * 17), k % 2 ? "f" : "m"))); }
    const parts: Float32Array[] = [];
    for (let i = 0; i < sh.crew; i++) {
      const c = this.crewMen[i]!, atHelm = i === 0 && !(this.seated && this.boat === sh);
      let st: Av;
      if (atHelm) { const s2 = sh.sitter(0); st = { act: "helm", x: 0, y: 0, z: 0, yaw: 0, frame: s2.frame, seatY: s2.seatY, tiller: s2.tiller }; }
      else {
        const cs = sh.crewSpots[i], lx = cs?.x ?? 0.9 - i * 1.4, lz = cs?.z ?? (i % 2 ? 0.55 : -0.55), [x, y, z] = sh.world(lx, cs?.y ?? sh.deckY, lz);
        st = { act: "stand", x: x!, y: y!, z: z!, yaw: sh.faceBow + (cs?.yaw ?? (i % 2 ? 0.9 : -0.9)), speed: 0 };
      }
      c.update(st, dt); parts.push(c.mesh);
    }
    const n = parts.reduce((a, m) => a + m.length, 0), mesh = new Float32Array(n);
    let o = 0; for (const m of parts) { mesh.set(m, o); o += m.length; }
    this.layers[L_CREW] = { mesh, v: L.v + 1, people: true };
  }

  /** the player character: rowing, at the helm or fishing in a boat; pushing the boat out; fishing; cooking */
  avatar(base: AvatarState): AvatarState {
    const o = this.outfit, fall = this.faintT >= 0 && !!this.faintGo; let st = this.pose(this.who.low ? { ...base, low: true } : base);
    if (this.arms) {
      const F = this.fight, tl = st.tool, c = this.kit.held as WeaponClass, armed = CLASSES.includes(c) && !!this.arms.hold[c];
      if (tl && (tl.t > 0 || (tl.draw ?? 0) > 0)) F.used();
      st = { ...st, kit: { ...this.onBody(), out: F.out(this.kit.held, armed), ready: armed && F.ready && !this.who.low, guard: F.guarding, arrows: Math.floor(this.h.inventory[ARROW] ?? 0) } };
      if (this.outOf(this.kit.held)) st = { ...st, tool: undefined };
      if (F.rolling) st.move = { id: "roll", t: F.rollT }; else if (F.bashT < 0.5 && this.arms.shielded(c)) st.move = { id: "bash", t: F.bashT };
    }
    if (fall || this.hitT >= 0) st = { ...st, move: fall ? { id: "fall", t: this.faintT } : { id: "hurt", t: this.hitT } };
    const w = this.arms?.wear, wear = w && (w.head || w.body || w.legs || w.back || w.shield) ? { cloak: w.back?.id, helm: w.head?.id, body: w.body?.id, legs: w.legs?.id, shield: w.shield?.id } : null;
    return o.jumper || o.oilskin || wear ? { ...st, outfit: { ...o, ...wear } } : st;
  }
  private pose(base: AvatarState): AvatarState {
    const p = this.who, b = this.boat, f = this.fishing, still = (base.speed ?? 0) < 0.3;
    const fish = { state: f.state, t: f.stateT };
    for (const o of this.boats) o.rowing = false;
    const reins = this.driver?.driverSeat!();
    if (reins?.saddle && !this.helm.mapMode) { // on horseback: your hands are your own
      const { yaw, ...saddle } = reins.saddle, k = this.aimK;
      return { ...base, act: "saddle", frame: reins.frame, seatY: reins.seatY, saddle, lookYaw: Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)), look: p.pitch, speed: 0, cam: { far: lerp(reins.cam.far, 2.4, k), up: lerp(reins.cam.up, 0.3, k), side: 0.75 * k, zoom: 0.12 * k }, tool: CLASSES.includes(this.kit.held as WeaponClass) ? base.tool : undefined };
    }
    if (reins) return this.helm.mapMode ? { ...base, act: "map", frame: reins.frame, seatY: reins.seatY, map: { lean: false, t: this.mapT }, tool: undefined, cam: reins.cam } : { ...base, act: "sit", frame: reins.frame, seatY: reins.seatY, reins: !reins.passenger, speed: 0, tool: undefined, cam: reins.cam };
    if (this.helm.mapMode) { // the chart out: in the hands (sitting or standing), or spread on a chart table
      const map = { lean: this.helm.mapMode === "table", t: this.mapT };
      if (this.seated) { const s = b.sitter(this.tillerA); return { ...base, act: "map", frame: s.frame, seatY: s.seatY, map, tool: undefined }; }
      return { ...base, act: "map", yaw: p.yaw, speed: 0, map, tool: undefined };
    }
    if (this.seated) {
      const s = b.sitter(this.tillerA);
      if (f.busy) return { ...base, act: "fish", frame: s.frame, seatY: s.seatY, fish, tool: undefined };
      // (a decked ship's helm is under her castle: the camera stands back and up, over the castle, to see her sails and the sea ahead)
      const cam = b.decked ? { far: 4 + b.form.L * b.g * 0.75, up: 1.4 + b.form.L * b.g * 0.25 } : undefined;
      if (b.sails) return { ...base, act: "helm", frame: s.frame, seatY: s.seatY, tiller: s.tiller, tool: undefined, cam };
      b.rowing = true;
      return { ...base, act: "row", frame: s.frame, seatY: s.seatY, oars: { lock: s.lock, phase: this.rowPh, pull: this.rowPull }, tool: undefined };
    }
    if (this.sleeping && this.bedOf) { // lying on your back in bed, head on the pillow
      const b = this.bedOf(), [hx, hz] = b.head, X: [number, number, number] = [hz, 0, -hx], L = 1.96 / 2;
      return { ...base, act: "sleep", frame: { m: [X[0], X[1], X[2], hx, 0, hz, 0, -1, 0], t: [b.x - hx * (L - 0.12), b.y + 0.13, b.z - hz * (L - 0.12)] }, speed: 0, tool: undefined };
    }
    if (this.ride && this.ferry) { const s = this.ferry.seat(); return { ...base, act: "sit", frame: s.frame, seatY: s.seatY, speed: 0, tool: undefined, cam: { far: 7, up: 2.2 } }; }
    if (this.dancing) return { ...base, act: "dance", speed: 0, tool: undefined };
    if (this.sitting) {
      const sp = this.sitting.spot, fx = -Math.sin(sp.yaw), fz = -Math.cos(sp.yaw); // (the hips sit 6 cm behind the frame)
      return { ...base, act: "sit", frame: placeAt(sp.x + fx * 0.06, sp.y - sp.h, sp.z + fz * 0.06, sp.yaw), seatY: sp.h, speed: 0, tool: undefined };
    }
    if (this.hud.holding === "push") return { ...base, act: "push", yaw: this.boats[0]!.faceBow, speed: 1.1, tool: undefined };
    const c = this.stores.carried;
    if (c) {
      this.body = { x: base.x, y: base.y, z: base.z, yaw: base.yaw, t: this.time };
      if (base.act === "stand" || base.act === "walk") return { ...base, carry: carryPose(c.kind).hands, tool: undefined, cam: this.loader.on ? LOAD_CAM : undefined };
      return { ...base, tool: undefined };
    }
    if (this.carryingAnimal()) {
      this.body = { x: base.x, y: base.y, z: base.z, yaw: base.yaw, t: this.time };
      if (base.act === "stand" || base.act === "walk") return { ...base, carry: { x: 0, y: 0.38, z: -0.3 }, tool: undefined, cam: this.loader.on ? LOAD_CAM : undefined };
      return { ...base, tool: undefined };
    }
    if (f.busy && base.act !== "swim") return { ...base, act: "fish", yaw: p.yaw, fish, tool: undefined };
    const s = this.panel?.kind === "cook" ? this.panel.spot : this.kitchen.jobs.map((j) => j.spot).find((sp) => Math.hypot(sp.x - p.x, sp.z - p.z) < 2.2);
    if (s && still && (base.act === "stand" || base.act === "walk")) {
      const dx = s.x - p.x, dz = s.z - p.z;
      return { ...base, act: "cook", yaw: Math.atan2(-dx, -dz), cook: { at: s.at === "jars" || s.at === "rack" || s.at === "compost" || s.at === "smoke" || s.at === "vat" ? "pot" : s.at, d: Math.hypot(dx, dz) }, tool: undefined };
    }
    if (this.aimK > 0) return { ...base, cam: { far: lerp(3.6, 2, this.aimK), up: lerp(0.45, 0.12, this.aimK), side: 0.6 * this.aimK, zoom: 0.12 * this.aimK } }; // (the bow in use: close in, over the right shoulder)
    return base;
  }

  /** the camera stops short of your house's walls (drawn by the game, so not in the world it looks through) */
  /** a patch you have dug: no wild grass in it */
  bare(x: number, z: number) { return this.garden.plants.some((p) => Math.abs(p.x - x) < 0.36 && Math.abs(p.z - z) < 0.36); }
  snug() { const p = this.h.player; return !!this.property?.estate?.storeAt(p.x, p.z); }
  rayHit(o: readonly number[], d: readonly number[], len: number) { return this.property?.rayHit(o, d, len) ?? null; }

  /** the home whose doors hang in the world, and which world (they are hung again when either is made again) */
  private hungFor: { w: unknown; v: number; p: number } | null = null;
  private hangDoor() {
    const pr = this.property, w = this.h.world;
    const pv = this.pieces?.v ?? 0;
    if (!pr || (this.hungFor?.w === w && this.hungFor.v === pr.v && this.hungFor.p === pv)) return;
    this.hungFor = { w, v: pr.v, p: pv };
    w.hang([...pr.hangings(), ...pieceDoors(this.pieces?.all ?? [])], (d) => this.standsIn(d));
    if (pr.storeCap || this.stores.home) this.stores.keepHome(pr.storeCap, pr.estate?.shelf ?? null); // (put away, the shed keeps what is on its shelves)
  }
  /** is anyone in this doorway (or in its other leaf's half)? */
  private standsIn(d: Door) {
    const w = this.h.world;
    return [this.who, ...(this.h.others?.() ?? []), ...this.netCarriers.values()].some((o) => w.inDoorway(d, o.x, o.y, o.z) || (!!d.mate && w.inDoorway(d.mate, o.x, o.y, o.z)));
  }

  // ── the home stores: the shed's shelves, the granary, the cannery and the cellar are one stock (game/storage.ts) ──
  /** the cellar's doors: open while you look in it, and how far they are (0..1) */
  private cellarOpen = false; private cellarT = 0;
  /** the store building you stand in, or the cellar you stand by: what it is called */
  private storeHere(): string | null {
    const p = this.who, pr = this.property; if (!pr || !this.stores.home || p.held || this.decks.under(p)) return null;
    const s = pr.estate?.storeAt(p.x, p.z);
    return s ? STORE_NAME[s] : this.byCellar() ? "Cellar" : null;
  }
  private byCellar() {
    const pr = this.property, p = this.who; if (!pr?.owned.has("cellar") || !this.stores.home) return false;
    return Math.hypot(pr.cellarAt.x - p.x, pr.cellarAt.z - p.z) < 1.7 && Math.abs(p.footY - this.scene.heightAt(pr.cellarAt.x, pr.cellarAt.z)) < 0.8;
  }
  /** what there is to cook with at a cooking spot: your bag, and at home what your stores hold too */
  private larder(s: Spot): Record<string, number> {
    const bag = this.h.inventory, st = s === this.galley || !this.property ? null : this.stores.home;
    if (!st) return bag;
    const all = { ...bag };
    for (const [k, n] of Object.entries(st.items)) all[k] = (all[k] ?? 0) + n;
    return all;
  }
  /** a box you carried in, emptied onto the shelves */
  private emptyIn() {
    const c = this.stores.carried, st = this.stores.home; if (!c || !st || !this.storeHere()) return;
    c.ages ??= {}; st.ages ??= {};
    let n = 0;
    for (const k of Object.keys(c.items)) {
      const m = Math.min(c.items[k]!, this.stores.room(st)); if (m <= 0) break;
      carryAge(k, m, { items: c.items, ages: c.ages }, { items: st.items, ages: st.ages });
      this.stores.take(c, st.items, k, m); n += m;
      const seen = this.boxSeen.get(st.id); if (seen) seen[k] = st.items[k]!;
    }
    this.stores.touch(); this.save(); this.scanT = 0;
    if (n) { buzz([15, 30, 15]); sfx("drop"); }
    this.hud.say(n ? `🧺 ${n} put away${count(c) ? ": the stores are full" : ""}` : "The stores are full", 1.6);
  }
  // ── the net (game/net.ts) ──
  /** the net's button, aboard a boat that can tow one: shoot it, or haul it in */
  private netHere(): Action | null {
    if (this.trawl.out) return this.trawl.pulls || !this.aboard(this.towing!) ? null : { id: "net-in", icon: "🥅", label: `Haul net · ${this.trawl.n}/${this.trawl.size.cap}` };
    const b = this.seated ? this.boat : this.decks.under(this.who), size = classOf(b?.spec.id)?.net;
    return b && b.afloat && b.spec.owned && size && this.deeds().has("net") && !this.fishing.busy && !b.anchored && seaDepth(this.scene, b.x, b.z) >= DEEP && !b.landing(this.shore) ? { id: "net-out", icon: "🥅", label: "Shoot the net" } : null;
  }
  /** how near a school (0..1): in a fishing ground they are never far */
  private fishNear(x: number, z: number) { const n = this.sea.fishNear(x, z); return (this.layout.ground?.(x, z) ? Math.max(0.6, n) : n) * Math.min(1, (this.layout.fishery?.stock(x, z) ?? 1) / 0.5); } // (fewer bite where the water has been fished out)
  private aboard(b: Boat) { return this.seated ? this.boat === b : this.decks.under(this.who) === b || Math.hypot(this.who.x - b.x, this.who.z - b.z) < b.LH + 4; }
  private shootNet() {
    const b = this.seated ? this.boat : this.decks.under(this.who), size = classOf(b?.spec.id)?.net; if (!b || !size || this.trawl.out) return;
    this.trawl.shoot(size, b.stern); this.towing = b; b.drag = DRAG; sfx("splash"); buzz(20); this.scanT = 0;
    this.hud.say(`🥅 The net's out: sail on, through the fish if you can. It holds ${size.cap}`, 3);
  }
  private netSaid = "";
  /** it follows her and fills; left behind, or the bottom coming up, it says so */
  private towNet(dt: number) {
    const n = this.trawl, b = this.towing; if (!n.out || !b) return;
    if (!this.aboard(b)) { this.landNet(); return; } // (you left her: the net comes in by itself)
    const deep = seaDepth(this.scene, n.tail[0], n.tail[1]), full = n.full;
    if (n.tow(dt, b.stern, Math.abs(b.speed), deep, this.fishNear(n.tail[0], n.tail[1]), this.seaNow, Math.random, this.layout.water?.(n.tail[0], n.tail[1]), this.layout.ground?.(n.tail[0], n.tail[1]))) { this.layout.fishery?.took(n.tail[0], n.tail[1], 1); buzz(10); sfx("plop", { vol: 0.5 }); this.scanT = 0; }
    const say = n.full && !full ? "🥅 The net's full: haul it in!" : n.pulls ? "" : deep < DEEP && Math.abs(b.speed) > 0.3 ? "Too shallow for the net: it takes nothing here" : "";
    if (say && say !== this.netSaid) { this.hud.say(say, 2.4); if (n.full) buzz([30, 40, 30]); }
    this.netSaid = say;
  }
  /** haul away: a response circle for each heave, then in over the side */
  private haulNet() {
    const n = this.trawl; if (!n.out || n.pulls) return;
    if (!n.n) { this.landNet(); return; }
    if (this.helped("deckhand")) { this.hud.say(`${HELPERS.deckhand.icon} ${HELPERS.deckhand.name} hauls it in with you`, 1.6); this.landNet(); return; }
    n.pulls = n.heaves(); this.scanT = 0; this.hud.say("Haul! Tap as the ring meets the circle", 1.6);
    const heave = () => { if (n.out) this.hud.circle({ where: "reel", secs: 1.25 + RODS[this.rod]!.ease, done: (g) => {
      if (!n.out) return;
      if (g === "miss") { n.kept *= 0.8; buzz([40, 30, 40]); sfx("snap"); this.hud.say("It slips: some of them got out", 1.2); } else { buzz(g === "perfect" ? 30 : 18); sfx("reel"); }
      if (--n.pulls > 0) setTimeout(heave, 480); else this.landNet();
    } }); };
    setTimeout(heave, 500);
  }
  private landNet() {
    const b = this.towing, full = this.trawl.full, { got, kinds } = this.trawl.land(); this.towing = null; this.netSaid = ""; this.scanT = 0;
    if (b) b.drag = 1;
    const list = Object.entries(got);
    if (!list.length) { this.hud.say("🥅 The net's in, and empty", 1.8); return; }
    let first = false;
    for (const [name, cm] of kinds) if (logCatch(name, cm)) first = true;
    const well = b?.well ? this.wellHold(b) : null; let kept = 0; // (into her live well, and what it has no room for into your bag)
    for (const [k, n] of list) { give(this.h.inventory, k, n); if (well && !well.no(k)) kept += well.put(k, n); this.earn("fisher", n * priceOf(k) * WORTH.caught); }
    this.h.showInventory(); sfx("caught"); buzz([20, 40, 20]); this.tour.event("net");
    this.hud.caught("🥅", full ? "A full net!" : "The net's in", `${list.map(([k, n]) => `+${n} ${ICONS[k] ?? ""} ${k}`).join(" · ")}${kept ? ` · ${kept} into the ${well!.name.toLowerCase()}` : ""}${first ? " · new in your 📖 catch book!" : ""}`);
    this.save();
  }

  /** what aboard found no room on the two buttons: it goes on the way button when nothing else does */
  private spareAct: Action | null = null;
  /** the way through here: a door to open or shut, or a decked ship's companion ladder (its own button: Hud.way) */
  private wayHere(): Action | null {
    const p = this.who;
    if (this.seated && this.h.mode() === "walk") return this.netHere() ?? (this.boat.spec.owned && this.boat.well && !this.fishing.busy ? this.wellAct(this.boat) : null);
    if (this.h.mode() !== "walk" || this.h.riding() || this.build.on || this.seated || this.ride || this.driver || this.sitting || this.sleeping || this.passage || this.dancing || this.fishing.busy || this.helm.mapMode) return null;
    const deck = this.decks.under(p);
    if (deck) {
      const hs = deck.places.hatch;
      const carry = !!this.stores.carried || !!this.armful, c = !carry && deck.spec.owned ? this.cargoBy(deck) : null, open = c ? { id: "open-cargo", icon: HOLDS[c.kind as Box["kind"]]?.icon ?? "📦", label: `Open ${HOLDS[c.kind as Box["kind"]]?.name.toLowerCase() ?? "crate"}` } : null;
      if (!hs) return (carry || c || this.wellBy(deck) || (deck.spec.owned && this.beastBy(deck))) && (this.landing = deck.landing(this.shore)) ? { id: "get-out", icon: "🪜", label: "Step ashore" } : this.netHere() ?? this.spareAct ?? open;
      const ft = deck.places.foot;
      if (deck.below(p.y - deck.y) && open && ft) { const [ax, , az] = deck.toLocal(p.x, p.y, p.z); if (Math.hypot(ft.x - ax, ft.z - az) > 1.5) return open; } // (a crate before you, and the ladder over there)
      if (deck.below(p.y - deck.y)) return { id: "above", icon: "🪜", label: "Go on deck" };
      const [hx, , hz] = deck.fromLocal(hs.x, hs.y, hs.z); // (her deck's own height, not the feet's: they rise and fall with her pitch)
      return Math.hypot(hx - p.x, hz - p.z) < 2.9 && Math.abs(p.y - (deck.y + hs.y)) < 0.6 ? { id: "below", icon: "🪜", label: "Go below" } : carry && (this.landing = deck.landing(this.shore)) ? { id: "get-out", icon: "🪜", label: "Step ashore" } : this.spareAct ?? open;
    }
    if (this.byCellar()) return { id: "cellar", icon: "🚪", label: "Open cellar" };
    const d = p.held ? null : this.h.world.doorNear(p.x, p.y, p.z, p.yaw);
    if (d) return { id: "door", icon: "🚪", label: d.open ? "Close door" : "Open door" };
    // by a boat of yours: her cargo, or with a crate in your arms, putting it down ashore after all
    const b = this.nearBoat(), c = this.stores.carried; if (!b) return null;
    if (c) return b.carries && (b.decked ? b.roomy : this.freshHere() && !!this.toFill()) ? { id: "drop", icon: HOLDS[c.kind].icon, label: "Put down" } : null;
    return !this.armful && (b.hold.length || b.deckLoad.length || b.stock.length || b.well) ? { id: "cargo", icon: "📦", label: "Unload" } : null;
  }
  /** a controller's button for it */
  way() { return this.hud.pressWay(); }
  /** open the door here, or shut it (not on someone standing in it) */
  private useDoor() {
    const p = this.who, w = this.h.world, d = w.doorNear(p.x, p.y, p.z, p.yaw);
    if (!d) return;
    if (d.open && this.standsIn(d)) { this.hud.say("Step out of the doorway to close it", 1.6); return; }
    w.toggleDoor(d); buzz(10); sfx("knock", { vol: 0.4 });
    this.net.told?.("door", p.eye, p.dir, null, JSON.stringify({ i: w.doors.indexOf(d), open: d.open }), { x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  }

  /** a cart's handles are in your hands */
  private get gripping() { return this.extras.some((x) => x.grips?.()); }
  /** what you are driving: a cart or a wagon whose reins are in your hands (game/wagon.ts) */
  private get driver() { return this.extras?.find((x) => x.reins) ?? null; }
  /** the horse you are riding (game/mount.ts) */
  private get saddled() { const d = this.driver; return d?.saddle ? d : null; }
  /** what the town's things here offer (game/places.ts) */
  private placeActs(how: "free" | "carry" | "cart" | "drive"): Action[] {
    this.here = this.who.held ? [] : this.extras.flatMap((x) => x.acts?.(this.pctx) ?? []).filter((a) => (a.when ?? ["free"]).includes(how));
    return this.here.map(({ id, icon, label }) => ({ id: `pl:${id}`, icon, label }));
  }
  /** ... and what the sea round your boat does (layout.ts `afloat`) */
  private seaActs(): Action[] {
    this.here = this.extras.flatMap((x) => x.afloat?.(this.pctx) ?? []);
    return this.here.map(({ id, icon, label }) => ({ id: `pl:${id}`, icon, label }));
  }

  /** the actions for where you are, best first */
  private scan() {
    const wayTo = this.wayHere(); this.hud.way(wayTo); this.spareAct = null;
    const p = this.who, list: Action[] = [], b = this.boat, f = this.fishing, r = this.boats[0]!;
    if (this.h.mode() !== "walk") { this.hud.actions([]); return; }
    if (this.ride) { this.hud.actions([{ id: "ferry-skip", icon: "⏩", label: this.ride.to ? "Skip the ride" : "Skip to the dock" }]); return; }
    if (this.build.on) { this.hud.actions(this.build.actions()); return; }
    if (this.saddled) { this.toolUi(); this.hud.actions([...this.toolActions().filter(() => CLASSES.includes(this.kit.held as WeaponClass)), ...this.placeActs("drive")].slice(0, 2)); return; }
    if (this.driver) { this.hud.actions(this.placeActs("drive").slice(0, 2)); return; }
    if (this.seated) {
      this.landing = b.landing(this.shore);
      const sea = f.state === "idle" ? this.seaActs() : [], spent = (x: Action) => !!this.here.find((h) => `pl:${h.id}` === x.id)?.last;
      list.push(...sea.filter((x) => !spent(x)));
      if (f.state === "idle") { this.castTo = this.trawl.out ? null : f.aim(p.eye, p.dir, 0.4); if (this.castTo) list.push({ id: "cast", icon: "🎣", label: "Cast" }); }
      else if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
      if (this.landing && f.state === "idle") list.push({ id: "get-out", icon: "🪜", label: "Get out" });
      else if (f.state === "idle" && list.length < 2) list.push({ id: "stand", icon: "🧍", label: "Stand up" });
      list.push(...sea.filter(spent));
      this.hud.actions(list.slice(0, 2)); return;
    }
    if (this.sitting) { this.hud.actions([{ id: "get-up", icon: "🧍", label: "Stand up" }]); return; }
    if (this.sleeping || this.passage) { this.hud.actions([]); return; }
    if (this.dancing) { this.hud.actions([{ id: "stop-dance", icon: "🧍", label: "Stop dancing" }]); return; }
    this.toolUi();
    const deck = this.decks.under(p);
    if (f.state === "wait" || f.state === "cast") list.push({ id: "reel-in", icon: "↩️", label: "Reel in" });
    if (f.busy) { this.hud.actions(list); return; }
    if (this.gripping) { this.hud.actions(this.placeActs("cart").slice(0, 2)); return; }
    const c = this.stores.carried;
    if (c) { // both arms full: set it down (aboard a boat alongside, if one will take it)
      const H = HOLDS[c.kind], b = this.nearBoat(), room = b?.roomy ? 1 : 0;
      if (this.loader.on) { this.hud.actions([{ id: "set-here", icon: "✓", label: "Put here" }, { id: "turn-load", icon: "↻", label: "Turn" }]); return; }
      if (b && b.carries && b.decked) { // a decked ship: below into the hold, or lashed on deck
        list.push(...(room > 0 ? [{ id: "stow-hold", icon: "⚓", label: "Stow below" }, { id: "stow-deck", icon: "🪢", label: "Lash on deck" }] : [{ id: "drop", icon: H.icon, label: "Put down" }]));
      } else {
        if (count(c) && this.storeHere()) list.push({ id: "empty-in", icon: "🧺", label: "Put it all away" });
        list.push(b && b.carries ? { id: "stow", icon: "⚓", label: "Load aboard" } : { id: "drop", icon: H.icon, label: "Put down" });
        if (b && b.carries) list.push({ id: "drop", icon: H.icon, label: "Put down" });
      }
      if (this.freshHere() && this.toFill()) list.unshift({ id: "fill-barrel", icon: "🛢️", label: "Fill the barrel" });
      list.unshift(...this.placeActs("carry"));
      { const i = list.findIndex((a) => a.id === "stow" || a.id === "stow-hold"); if (i > 1) list.splice(1, 0, ...list.splice(i, 1)); } // (loading her always has a button)
      this.hud.actions(list.slice(0, 2)); return;
    }
    if (this.carryingAnimal()) {
      if (this.loader.on) { this.hud.actions([{ id: "set-here", icon: "✓", label: "Put here" }, { id: "turn-load", icon: "↻", label: "Turn" }]); return; }
      const b = this.nearBoat();
      list.push({ id: "put-animal-down", icon: "🐾", label: `Put ${BEASTS[this.armful!.kind].name} down` });
      if (b && b.stock.length < b.stockCap) list.unshift({ id: "beast-aboard", icon: "⚓", label: "Load aboard" });
      this.hud.actions(list); return;
    }
    const [sx, sz] = r.stern;
    if (!r.afloat && Math.hypot(sx - p.x, sz - p.z) < 2.6) list.push({ id: "push", icon: "💪", label: "Hold to push", hold: true });
    if (deck && !f.busy && (this.landing = deck.landing(this.shore))) list.push({ id: "get-out", icon: "🪜", label: "Step ashore" });
    if (deck && deck.spec.owned && !f.busy) list.push({ id: "helm", icon: deck.sails ? "⛵" : "🚣", label: deck.sails ? "Take the helm" : "Sit down" });
    const atStall = this.atStall();
    const who = deck ? null : this.talkerNear(atStall ? 3.4 : 2.2); // (the teller is across the counter)
    if (atStall) {
      if (who) list.push({ id: "talk", icon: "💬", label: `Talk to ${who.t.name}` });
      list.push({ id: "market", icon: "🏪", label: "Market" });
    }
    if ((!deck || deck === this.ferry?.boat) && this.ferry?.near(p.x, p.z)) list.unshift({ id: "ferry", icon: "⛴", label: "Take the ferry" });
    if (!deck && this.desk.near(p.x, p.z)) list.unshift({ id: "jobs", icon: "📜", label: "Notice board" });
    if (!deck && this.atDepot()) list.unshift({ id: "depot", icon: "🏚️", label: this.ownsDepot() ? "Your warehouse" : "Warehouse" });
    if (!deck && this.atBarn()) list.unshift({ id: "barn", icon: "🌾", label: "Barn" });
    if (!deck && this.atBoathouse()) list.unshift({ id: "boathouse", icon: "🛎", label: "Call a boat" });
    if (!deck && this.property?.estate?.storeAt(p.x, p.z) && this.stores.home) list.unshift({ id: "stores", icon: "🧺", label: "Open stores" });
    const fh = this.festNow(), fair = this.fairSpot();
    if (fh?.dancing && fair && !deck && Math.hypot(fair.x - p.x, fair.z - p.z) < fair.r + 3) list.unshift({ id: "dance", icon: "💃", label: "Join the dance" });
    const hm = this.layout.home, inside = !!this.property && !deck && this.property.inside(p.x, p.z);
    if (this.bedNear()) list.push({ id: "sleep", icon: "🛏️", label: this.wx.hour >= 19 || this.wx.hour < SUNRISE ? "Sleep till morning" : "Take a nap" });
    if (deck && !f.busy) { // aboard a decked ship: the chart table (the companion ladder has its own button: wayHere)
      const ct = deck.places.chart;
      if (ct) { const [cx, cy, cz] = deck.fromLocal(ct.x, ct.y, ct.z); if (Math.hypot(cx - p.x, cz - p.z) < 1.5 && Math.abs(p.footY - cy) < 0.8) list.unshift({ id: "chart", icon: "🧭", label: "Chart table" }); }
    }
    const wb = this.layout.isle === "porto" ? this.layout.berth : undefined;
    if (wb && !deck && Math.hypot(wb.x - p.x, wb.z - p.z) < 9) list.push({ id: "wright", icon: "🎨", label: "Shipwright" });
    const hh = deck ? null : this.harbourHere(), hw = !deck && this.layout.harbours?.some((h) => h.wright && Math.hypot(h.wright.x - p.x, h.wright.z - p.z) < 3.4 && Math.abs(h.wright.y - p.footY) < 1.6);
    if (hh) list.push({ id: "harbour", icon: "⚓", label: "Harbourmaster" });
    if (hw) list.push({ id: "wright", icon: "🎨", label: "Shipwright" });
    if (this.property && hm && !deck && !inside && Math.hypot(hm.x - p.x, hm.z - p.z) < 4.5 && list.length < 2) list.push({ id: "home", icon: "🏡", label: "Improve home" });
    const near = deck ? null : this.nearBoat();
    if (near) list.push({ id: "get-in", icon: near.sails ? "⛵" : "🚣", label: near.sails ? "Sail" : "Get in" });
    if (near && wayTo?.id !== "cargo" && (near.hold.length + near.deckLoad.length + near.stock.length || near.well)) list.push({ id: "cargo", icon: "📦", label: "Unload" });
    const s = this.kitchen.near(p.x, p.z);
    if (s && !(s === this.galley && Math.abs(p.footY - (s.y - 0.84)) > 0.9)) list.push({ id: "cook", icon: STATION_ICON[s.at], label: s === this.galley ? "Cook in the galley" : s.camp ? "Cook over the fire" : STATION_VERB[s.at] });
    const pl = this.garden.ripeNear(p.x, p.z, this.time);
    if (pl) list.push({ id: "pick", icon: ICONS[pl.crop!]!, label: `Pick ${pl.crop!.toLowerCase()}` });
    const pot = this.pots.near(p.x, p.z, 3.2);
    if (pot) list.unshift({ id: "haul", icon: POT_ICON, label: this.pots.ready(pot, this.time) ? `Haul ${POT}` : `Haul ${POT} (soaking)` });
    if (!pl && this.grove.ripeNear(p.x, p.z, this.time)) list.unshift({ id: "olives", icon: "🫒", label: "Pick olives" });
    if (!deck && this.vines.ripeNear(p.x, p.footY, p.z, this.time)) list.unshift({ id: "grapes", icon: "🍇", label: "Pick grapes" });
    const fruitTree = pl ? null : this.yard.ripeNear(p.x, p.z);
    if (fruitTree) { const sp = yardOf(fruitTree.id)!; list.unshift({ id: "fruit", icon: ICONS[sp.fruit!] ?? sp.icon, label: sp.kind === "tree" ? `Shake the ${sp.id === "palm" ? "palm" : `${sp.id} tree`}` : sp.fruit === "Honey" ? "Take the honey" : `Pick ${fruits(sp.fruit!)}` }); }
    const box = this.stores.near(p.x, p.y, p.z), animal = deck ? null : this.animalExtra()?.animalNear?.(p.x, p.z);
    const pickups: Action[] = [];
    const place = deck ? (deck.spec.owned ? this.seaActs() : []) : this.placeActs("free"), later = new Set(this.here.filter((a) => a.last || a.spare).map((a) => `pl:${a.id}`)), spare = new Set(this.here.filter((a) => a.spare).map((a) => `pl:${a.id}`));
    list.unshift(...place.filter((a) => !later.has(a.id)));
    const giver = this.giver();
    if (giver) { const g = GIFTS[giver.kind]!; list.push({ id: "tend", icon: g.icon, label: g.label }); }
    const find = this.comb?.near(p.x, p.z);
    if (find) { const it = itemOf(find.id)!; list.unshift({ id: "comb", icon: it.icon, label: `Pick up ${it.name.toLowerCase()}` }); }
    if (animal) {
      const name = animal.kind;
      const icon = animal.kind === "hen" ? "🐔" : animal.kind === "goat" ? "🐐" : "🐑";
      pickups.push({ id: "lift-animal", icon, label: `Pick up ${name}` });
    }
    if (deck?.spec.owned) { // aboard: the cargo and the animals round you
      const s = this.beastBy(deck), c = this.cargoBy(deck), w = this.wellBy(deck);
      if (w?.ahead) pickups.push(this.wellAct(deck));
      if (s && s.fed < 0.7 && this.feed()) pickups.push({ id: "feed-beast", icon: "🌾", label: `Feed the ${BEASTS[s.kind].name}` });
      if (s && GIFTS[s.kind] && !upset(s) && this.time - s.last >= GIFTS[s.kind]!.every) pickups.push({ id: "tend-beast", icon: GIFTS[s.kind]!.icon, label: GIFTS[s.kind]!.label });
      if (c) pickups.push({ id: "lift-cargo", icon: "🙌", label: `Move ${HOLDS[c.kind as Box["kind"]]?.name.toLowerCase() ?? "crate"}` });
      if (s) pickups.push({ id: "lift-beast", icon: BEASTS[s.kind].icon, label: `Pick up ${BEASTS[s.kind].name}` });
      if (w && !w.ahead) pickups.push(this.wellAct(deck));
    }
    if (box) pickups.push({ id: "open-box", icon: HOLDS[box.kind].icon, label: `Open ${HOLDS[box.kind].name.toLowerCase()}` }, { id: "lift", icon: "🙌", label: `Pick up ${HOLDS[box.kind].name.toLowerCase()}` });
    // (aboard among the cargo: stepping ashore goes to the way button, or she has a gangplank)
    if (deck?.spec.owned && pickups.length) { const i = list.findIndex((x) => x.id === "get-out"); if (i >= 0) list.splice(i, 1); }
    // the place's own job (cook, press, market, pick...) keeps the big button; a box or an animal beside it gets the
    // other one (a box can also be opened with a tap on it), and casting and diving only when nothing else is here
    const thirsty = this.vit.water < 92 || this.vit.skin < this.drinks, fresh = this.freshHere(), butt = fresh ? null : this.waterBy(), sip = !setting.survival || !thirsty ? null : fresh ? { id: "drink", icon: "💧", label: "Drink" } : butt ? { id: "dip", icon: "🛢️", label: `Drink from the barrel (${butt.items[WATER]})` } : null;
    const fill = fresh && this.toFill() ? { id: "fill-barrel", icon: "🛢️", label: "Fill the barrel" } : null, moving = pickups.some((x) => x.id === "lift-cargo");
    if (fill && !moving) list.unshift(fill);
    const out = list.length ? [list[0]!, ...pickups.filter((x) => x.id !== "open-box"), ...list.slice(1)] : pickups;
    if (who && out.length < 2 && !out.some((a) => a.id === "talk")) out.push({ id: "talk", icon: "💬", label: `Talk to ${who.t.name}` });
    const seat = !deck && out.length < 2 && p.grounded && !p.held ? nearSeat(this.seats(), p.x, p.footY, p.z) : null;
    if (seat) out.push({ id: "sit", icon: "🪑", label: seat.kind === "table" ? "Sit on the table" : "Sit down" });
    for (const a of place) if (out.length < 2 && later.has(a.id) && !spare.has(a.id)) out.push(a);
    if (inside && out.length < 2) out.push({ id: "decorate", icon: "🔨", label: "Decorate" });
    // (aboard by day it is a nap: what you hold in your hands comes first)
    // (with a backpack, the bedroll is laid out from there: tiredness never takes a button)
    const camp = !setting.pack && this.canCamp() ? { id: "camp", icon: "🏕️", label: deck ? "Sleep on deck" : this.deeds().has("bedroll") ? "Lay out bedroll" : this.litter ? `Make a bed of ${this.litter.toLowerCase()}` : "Sleep rough" } : null, deckCot = deck && this.wx.hour >= SUNRISE && this.wx.hour < 19 ? camp : null;
    if (out.length < 2 && camp && !deckCot) out.push(camp);
    for (const ta of this.toolActions()) if (out.length < 2 && !out.some((x) => x.id === ta.id)) out.push(ta);
    if (out.length < 2 && this.kit.held === "rod") { this.castTo = f.aim(p.eye, p.dir, 0.35); if (this.castTo) out.push({ id: "cast", icon: "🎣", label: "Cast" }); }
    if (deckCot && out.length < 2) out.push(deckCot);
    if (setting.pack && !deck && out.length < 2 && this.kit.held !== "axe" && this.kit.has("axe") && p.grounded && !p.held && !this.h.world.warmNear(p.x, p.z, "tree", 1) && this.wildTree()) out.push({ id: "chop", icon: "🪓", label: "Chop" }); // (it takes the axe out of the pack; the trees in reach are made ready for the blow first, one kind a look)
    for (const a of place) if (out.length < 2 && spare.has(a.id)) out.push(a);
    if (deck && out.length < 2 && deck.depth() > 1.2) out.push({ id: "dive", icon: "🏊", label: "Dive in" });
    // (the bow or the sword in hand and a wolf about: using it stays under the thumb, shouting beside it)
    if (CLASSES.includes(this.kit.held as WeaponClass) && out[0]?.id === "pl:wild:shout") { const [d] = this.toolActions(); if (d) out.splice(0, 2, d, out[0]); }
    // (among the cargo aboard: the helm and moving it keep the buttons; a barrel with water in it is filled sooner than moved)
    if (fill && moving) out.splice(fill && this.cargoBy(deck!)?.items[WATER] ? 1 : 2, 0, fill);
    // (what is ripe before you, or what the tool in your hand would work on, always has one of the two)
    const work = this.toolActions().find((a) => TARGETED.has(a.id) && (a.id !== "reap" || a.label === "Reap")) ?? out.find((a) => a.id === "pick" || a.id === "tend") ?? this.reapHere();
    if (work && !out.slice(0, 2).some((a) => a.id === work.id)) { const i = out.findIndex((a) => a.id === work.id); if (i >= 0) out.splice(i, 1); out.splice(Math.min(1, out.length), 0, work); }
    if (deck?.spec.owned && pickups.length) this.spareAct = out[2] ?? null;
    // (thirst never takes a button from anything else: beside water, a drink is on the small one while that is free)
    if (sip && out.length < 2) { this.hud.actions([out[0] ?? null, sip]); return; }
    this.hud.actions(out.slice(0, 2));
  }

  private animalExtra() {
    return this.extras.find((x) => x.animalNear && x.takeAnimal && x.putAnimal);
  }
  /** an animal within reach with something to give */
  private giver() { return this.decks.under(this.who) ? null : this.animalExtra()?.animalNear?.(this.who.x, this.who.z, undefined, (a) => this.flock.ready(a, this.time)) ?? null; }
  /** an egg, a pail of milk or a fleece */
  private tendAnimal() {
    const a = this.giver(), g = a && GIFTS[a.kind]; if (!a || !g) return;
    const n = g.n * this.barnGives(a.id), fond = this.keeps(a.id) && this.barn.meet(a.id, Math.floor(this.wx.day));
    this.flock.tend(a.id, this.time); give(this.h.inventory, g.item, n); this.h.showInventory(); this.earn("farmer", n * priceOf(g.item) * WORTH.grown);
    buzz(12); sfx("rustle"); this.tour.event("tend"); this.hud.say(`+${n} ${g.icon} ${g.item} · ${fond ? `${petName(a.id)} ${hearts(this.barn.love(a.id))}` : g.said}`, 1.8); this.scanT = 0;
    this.tellDo("tend", a.x, a.z, { id: a.id, f: fond });
  }
  // ── the barn (game/barn.ts) ──
  private yourHerd() { const r = this.layout.homestead, all = this.animalExtra()?.herd?.() ?? []; return r ? all.filter((a) => within(a.x, a.z, r, 0)) : all; }
  private atBarn() { const b = this.property?.owned.has("barn") ? this.property.barnAt : null; return !!b && this.who.grounded && (Math.hypot(...before2(b, 1.7, this.who)) < 2.3 || Math.hypot(b.x - this.who.x, b.z - this.who.z) < 2.2); }
  /** the animals of your isle the barn looks after (none without one) */
  private inBarn() { return this.property?.owned.has("barn") && this.property.barnAt ? this.barn.residents(this.yourHerd()) : []; }
  private keeps(id: number) { return this.inBarn().some((a) => a.id === id); }
  private barnGives(id: number) { return this.keeps(id) ? this.barn.gives(id) : 1; }
  /** each dawn: they eat, grow fonder or not, and now and then there is a lamb */
  private barnDawn() {
    const pr = this.property, herd = this.animalExtra(), b = pr?.owned.has("barn") ? pr.barnAt : null; if (!b || !herd?.herd) return;
    const d = this.barn.dawns(Math.floor(this.wx.day + (this.wx.hour - SUNRISE) / 24), this.yourHerd(), this.farmhandFeeds()), says: string[] = [];
    const put = (id: number, kind: Beast["kind"], x: number, z: number) => { const y = this.scene.heightAt(x, z); herd.putAnimal!(id, kind, x, y, z, 0); this.flock.landed(id, kind, x, y, z, this.time); };
    for (const { id, by } of d.born) {
      const ewe = herd.herd().find((a) => a.id === by), [x, z] = ewe ? [ewe.x + 0.5, ewe.z + 0.5] : [b.x + Math.sin(b.yaw) * 3.4, b.z + Math.cos(b.yaw) * 3.4];
      put(id, "lamb", x, z); says.push(`🐑 ${ewe ? `${petName(by)} has a lamb` : "A lamb is born"}: ${petName(id)}!`);
    }
    for (const id of d.grown) { const a = herd.herd().find((o) => o.id === id); if (a) { put(id, "sheep", a.x, a.z); says.push(`🐑 ${petName(id)} is all grown up`); } }
    if (d.hungry) says.push(`🌾 The trough ran out: ${d.hungry} went hungry`);
    if (says.length) { this.hud.say(says.slice(0, 2).join(" · "), 3.2); if (d.born.length) buzz([20, 40, 20]); }
    if (d.fed || d.hungry) this.save();
  }
  private barnRows(): PlaceRow[] {
    const rows: PlaceRow[] = [], bag = this.h.inventory, c = this.pctx, herd = this.yourHerd(), here = this.inBarn(), eat = this.barn.ration(herd), t = this.barn.trough;
    const feed = this.barn.feedFrom(bag), full = Math.ceil(TROUGH - t) < 1;
    rows.push({ icon: "🌾", name: `Trough · ${Math.floor(t)} of ${TROUGH}`, sub: `${here.length ? `They eat ${eat} a day${t >= eat ? `: enough for ${Math.floor(t / eat)} day${t >= 2 * eat ? "s" : ""}` : ""}` : "No animals yet: the markets sell them"}${full ? "" : feed ? ` · put in ${feed.n} ${label(feed.k)}` : ` · bring ${FEED.includes("Hay") ? "hay, " : ""}wheat, greens or fruit`}`, btn: full ? "Full" : "Fill", ok: !!feed, go: () => {
      const f = this.barn.feedFrom(bag); if (!f || !c.take(f.k, f.n)) return;
      const n = f.n; this.barn.pour(n);
      buzz(15); sfx("rustle"); this.tour.event("trough"); this.tellDo("trough", this.who.x, this.who.z, { v: n }); this.save();
    } });
    const ready = here.filter((a) => this.flock.ready(a, this.time));
    if (here.length) rows.push({ icon: "🧺", name: "Collect", sub: ready.length ? `${ready.length} of them have something for you` : "Nothing more just now: come back in a few hours", btn: "Collect", ok: ready.length > 0, go: () => {
      const got: Record<string, number> = {};
      for (const a of this.inBarn()) { const g = GIFTS[a.kind]; if (!g || !this.flock.ready(a, this.time)) continue; got[g.item] = (got[g.item] ?? 0) + g.n * this.barn.gives(a.id); this.flock.tend(a.id, this.time); this.tellDo("tend", a.x, a.z, { id: a.id }); }
      for (const [k, n] of Object.entries(got)) { c.give(k, n); this.earn("farmer", n * priceOf(k) * WORTH.grown); }
      buzz([10, 20, 10]); sfx("rustle"); this.tour.event("tend"); this.hud.say(Object.entries(got).map(([k, n]) => `+${n} ${iconOf(k)} ${k}`).join(" · "), 2); this.save();
    } });
    for (const a of here) {
      const love = this.barn.love(a.id), g = GIFTS[a.kind];
      rows.push({ icon: BEASTS[a.kind].icon, name: `${petName(a.id)} · ${hearts(love)}`, sub: a.kind === "lamb" ? WHAT_FOR.lamb : love >= HEARTS ? `Gives ${g!.n * 2} ${g!.item.toLowerCase()}${a.kind === "hen" ? "s" : ""} at a time` : `Gives ${g!.n} ${g!.item.toLowerCase()} · twice as much at ♥♥♥`, btn: "", ok: false, go: () => {} });
    }
    if (herd.length > ROOM) rows.push({ icon: "🌿", name: `${herd.length - ROOM} more graze outside`, sub: `The barn has room for ${ROOM}`, btn: "", ok: false, go: () => {} });
    else if (here.length) rows.push({ icon: "♥", name: "A heart a day", sub: "For a full trough at dawn, and for taking an egg, milk or wool yourself instead of with Collect", btn: "", ok: false, go: () => {} });
    return rows;
  }
  /** one from a stall, into your arms: yours to carry home */
  private buyBeast(kind: Beast["kind"], price: number) {
    if (this.coins < price) return;
    if (this.armful || this.stores.carried) { this.hud.say("Your arms are full: put that down first", 1.8); return; }
    this.pay(-price); this.pickUp(beast({ id: newId(), kind, last: this.time })); this.save();
    this.hud.say(`${BEASTS[kind].icon} ${petName(this.armful!.id)} is yours! Carry the ${BEASTS[kind].name} ${setting.lake ? "home and set it down by your house" : "to your boat, and home"}`, 3);
  }
  private pickGrapes(r: VineRow) {
    const n = this.reaped("Grapes", this.vines.pick(r, this.time)); give(this.h.inventory, "Grapes", n); this.h.showInventory();
    buzz(12); sfx("rustle"); this.hud.say(`+${n} 🍇 Grapes`, 1); this.scanT = 0; this.tellDo("grapes", r.x, r.z);
  }
  /** with a bedroll to lie on: after dark, on dry land away from your own bed; in The Realm on any dry land or your boat's deck, at any hour */
  /** tired enough to lie down anywhere, at any hour, bedroll or none */
  private get weary() { return setting.survival && this.vit.sleep < 40; }
  private canCamp() {
    const p = this.who, hm = this.layout.home;
    if (setting.lake) {
      const d = this.decks.under(p);
      if (d) return !!d.spec.owned && p.grounded && !p.held && this.deeds().has("bedroll");
      if (this.deeds().has("bedroll")) return p.grounded && !p.held && p.footY > this.scene.waterY + 0.15; // (out of your pack: the night, or a nap by day)
    }
    // (The Realm is one land with your house in it: "away" is out of sight of it, not on another island)
    return (!this.property || (!!setting.lake && !!hm && Math.hypot(hm.x - p.x, hm.z - p.z) > 40) || this.weary) && (this.wx.hour >= 19 || this.wx.hour < SUNRISE || this.weary) && p.grounded && !p.held && !this.decks.under(p) && p.footY > this.scene.waterY + 0.15 && (this.deeds().has("bedroll") || this.weary);
  }
  /** what a bed out of doors can be made of, and how much it takes: with it a night on the ground is as good as one in a bedroll */
  private get litter() { return setting.survival ? BEDDING.find((k) => (this.h.inventory[k] ?? 0) >= BED_OF) : undefined; }
  private strewn = false;
  /** on the bare ground: half a rest */
  private get rough() { return !!this.camp && !this.deeds().has("bedroll") && !this.strewn; }
  /** roll it out where you stand, and lie down */
  private makeCamp() {
    if (!this.canCamp()) return;
    const deck = setting.lake ? this.decks.under(this.who) : null;
    if (deck) {
      const cot = this.cotSpot(deck);
      if (!cot) { this.hud.say("No room to lie down here: try another spot on deck", 2); return; }
      this.cot = cot; this.goToSleep(() => this.cotBed(cot)); if (!this.sleeping) this.cot = null;
      return;
    }
    const p = this.who, hx = -Math.sin(p.yaw), hz = -Math.cos(p.yaw), at = (d: number) => this.scene.heightAt(p.x + hx * d, p.z + hz * d);
    const onGround = Math.abs(at(0) - p.footY) < 0.3;
    if (onGround && Math.max(at(-1), at(0), at(1)) - Math.min(at(-1), at(0), at(1)) > 0.4) { this.hud.say("Too steep to sleep here: find flatter ground", 1.8); return; }
    const y = onGround ? Math.max(p.footY, at(-0.8), at(0.8)) : p.footY;
    this.camp = { x: p.x, z: p.z, y: y + 0.12, floor: y, head: [hx, hz], side: { x: p.x, z: p.z } };
    const soft = this.deeds().has("bedroll") ? undefined : this.litter;
    this.goToSleep(() => this.camp!); if (!this.sleeping) this.camp = null;
    this.strewn = !!this.sleeping && !!soft && this.pctx.take(soft, BED_OF);
  }
  /** the bedroll laid out aboard: where, in the boat's own frame (`turn`: which way the head lies; `raised`: on boards across
   * the benches, where the floor is too short to lie on), and where you stood */
  private cot: Cot | null = null;
  /** the nearest clear two metres of deck to where you stand, or of benches in a small boat */
  private cotSpot(b: Boat): Cot | null {
    // (the feet lag a little behind a deck that rises and falls: the planks under them are what counts)
    const p = this.who; let stood = p.footY - b.y;
    for (const d of [0.02, -0.06, -0.14, -0.22]) { const h = b.topAt(p.x, p.footY + d, p.z); if (h !== null && Math.abs(h - p.footY) < 0.25) { stood = h - b.y; break; } }
    // (up on a crate or a bench: the deck under it will do)
    for (const feet of [stood, b.deckY]) if (feet === stood || (stood > feet + 0.1 && stood < feet + 1.2)) { const c = this.cotAt(b, feet, stood); if (c) return c; }
    return null;
  }
  private cotAt(b: Boat, feet: number, stood: number): Cot | null {
    const p = this.who, [px, , pz] = b.toLocal(p.x, p.y, p.z);
    const top = (x: number, y: number, z: number) => { const q = b.benches.find((s) => x >= s.x0 && x <= s.x1 && y >= s.y0 && y < s.y1 && z >= s.z0 && z <= s.z1); if (q) return q.y1; const [wx, wy, wz] = b.fromLocal(x, y, z), h = b.topAt(wx, wy, wz); return h === null ? null : h - b.y; };
    const tries: { x: number; z: number; turn: number; raised: boolean; d: number }[] = [];
    for (let i = -10; i <= 10; i++) for (let k = -6; k <= 6; k++) for (const turn of [0, Math.PI / 2]) for (const raised of [false, true])
      tries.push({ x: px + i * 0.15, z: pz + k * 0.15, turn, raised, d: Math.hypot(i, k) * 0.15 + (turn ? 0.3 : 0) + (raised ? 3 : 0) });
    tries.sort((a, c) => a.d - c.d);
    for (const q of tries) {
      const c = Math.cos(q.turn), s = Math.sin(q.turn);
      let y = q.raised ? -Infinity : feet, ok = true;
      const tops: [number, number][] = [];
      for (let u = -1; u <= 1 && ok; u += 0.25) for (const w of q.raised ? [-0.4 * SLIM, 0, 0.4 * SLIM] : [-0.4, 0, 0.4]) {
        const x = q.x + u * 0.98 * c + w * s, z = q.z - u * 0.98 * s + w * c;
        if (!q.raised) {
          const h = top(x, feet - 0.06, z);
          if (h === null || Math.abs(h - feet) > 0.05 || top(x, feet + 0.08, z) !== null || top(x, feet + 0.4, z) !== null) { ok = false; break; }
        } else {
          if (top(x, feet + 0.62, z) !== null || top(x, feet + 0.9, z) !== null) { ok = false; break; }
          let h = feet; for (let v = 0.58; v > 0; v -= 0.06) { const g = top(x, feet + v, z); if (g !== null) { h = g; break; } }
          tops.push([u, h]); y = Math.max(y, h);
        }
      }
      // (boards need something to rest on toward each end)
      if (ok && q.raised) ok = y > feet + 0.05 && [-1, 1].every((e) => tops.some(([u, h]) => u * e >= 0.2 && h > y - 0.07));
      if (ok) return { b, x: q.x, y: q.raised ? y + 0.06 : y, z: q.z, turn: q.turn, raised: q.raised, side: [px, stood, pz] };
    }
    return null;
  }
  /** it goes where she goes, so it is asked for anew each frame */
  private cotBed(c: Cot): Bed {
    const b = c.b, [x, y, z] = b.world(c.x, c.y, c.z) as [number, number, number], yaw = b.yaw + c.turn, [sx, sy, sz] = b.fromLocal(...c.side);
    return { x, z, y: y + 0.12, floor: sy, head: [Math.cos(yaw), -Math.sin(yaw)], side: { x: sx, z: sz } };
  }
  private cotMesh(out: number[]) {
    const c = this.cot!, cs = Math.cos(c.turn), sn = Math.sin(c.turn), k = c.raised ? SLIM : 1;
    for (const m of c.raised ? [bedrollModel(), cotBoards()] : [bedrollModel()]) for (let i = 0; i < m.length; i += 6) {
      const [x, y, z] = c.b.world(c.x + m[i]! * cs + m[i + 2]! * k * sn, c.y + 0.01 + m[i + 1]!, c.z - m[i]! * sn + m[i + 2]! * k * cs) as [number, number, number];
      out.push(x, y, z, m[i + 3]!, m[i + 4]!, m[i + 5]!, 41);
    }
  }
  private carryingAnimal() { return !!this.armful; }

  // ── loading by hand (game/loading.ts, game/livestock.ts) ──
  private fearSaid = false;
  /** each frame, with something in your arms on one of your boats: the preview of where it would go */
  private placing() {
    const c = this.stores.carried, a = this.armful, p = this.who, on = (c || a) && !this.seated && !p.swimming ? this.decks.under(p) : null;
    const b = on?.spec.owned && (c ? on.carries : on.stock.length < on.stockCap) ? on : null;
    this.loader.update(b, c ? sizeOf(c) : a?.size ?? null, p, () => (c ? this.stores.model(c) : this.armfulTris));
  }
  /** an animal in your arms (it is drawn in the preview standing still) */
  private pickUp(b: Beast) {
    this.armful = b; b.to = null; b.pose.state = "look";
    this.armfulTris = []; const m: number[] = [];
    heldBeast(m, { ...b, pose: { ...b.pose } }, { x: 0, y: -0.38, z: 0, yaw: Math.PI }, 0, this.time);
    const k = b.kind === "hen" ? 0.8 : 0.62; // (held, it is drawn a little small, and ahead of you)
    for (let i = 0; i < m.length; i += 7) this.armfulTris.push(m[i]! / k, m[i + 1]! / k, (m[i + 2]! - 0.28) / k, m[i + 3]!, m[i + 4]!, m[i + 5]!);
    this.open(null); buzz(15); sfx("lift"); this.scanT = 0;
  }
  /** what an animal eats, if you have any */
  private feed() { return FEED.find((k) => (this.h.inventory[k] ?? 0) >= 1) ?? null; }
  /** the cargo, and the animal, in front of you aboard */
  private cargoBy(b: Boat): Cargo | null {
    const p = this.who, [x, y, z] = b.toLocal(p.x - Math.sin(p.yaw) * 0.5, p.footY, p.z - Math.cos(p.yaw) * 0.5); let best: Cargo | null = null, bd = 0.95;
    for (const l of b.loads) { const d = Math.hypot(l.at[0] - x, l.at[2] - z) - l.at[1] * 0.02; if (d < bd && l.at[1] < y + 1.6 && l.at[1] > y - 0.7 && !b.piled(l.c)) { bd = d; best = l.c; } }
    if (best) return best;
    // (none before you: the nearest at your side, behind you or under your feet)
    const [mx, , mz] = b.toLocal(p.x, p.footY, p.z); bd = 1.5;
    for (const l of b.loads) { const d = Math.hypot(l.at[0] - mx, l.at[2] - mz); if (d < bd && l.at[1] < y + 1.6 && l.at[1] > y - 1.15 && !b.piled(l.c)) { bd = d; best = l.c; } }
    return best;
  }
  private beastBy(b: Boat): Beast | null {
    const p = this.who, [x, y, z] = b.toLocal(p.x, p.footY, p.z); let best: Beast | null = null, bd = 1.6;
    for (const s of b.stock) { const d = Math.hypot(s.at[0] - x, s.at[2] - z); if (d < bd && Math.abs(s.at[1] - y) < 1) { bd = d; best = s; } }
    return best;
  }
  /** a piece of cargo off its place into your arms */
  private liftCargo(b: Boat, c: Cargo) {
    if (this.stores.carried || this.armful) return false;
    if (b.piled(c)) { this.hud.say("Lift the top one off first", 1.4); return false; }
    b.take(c);
    const p = this.who;
    this.stores.lift(this.stores.add({ kind: (c.kind in HOLDS ? c.kind : "crate") as Box["kind"], items: { ...c.items }, ages: { ...c.ages }, x: p.x, y: p.footY, z: p.z, yaw: p.yaw, ...(c.tag ? { tag: c.tag } : {}) }));
    this.open(null); buzz([15, 30]); sfx("lift"); this.scanT = 0;
    return true;
  }
  /** set down what you carry aboard, where the preview is */
  private setHere() {
    const b = this.decks.under(this.who), f = this.loader.spot(), c = this.stores.carried, a = this.armful;
    if (!b || !f) return;
    if (!f.ok) { this.hud.say(f.why, 1.4); buzz([8, 30, 8]); return; }
    const at = f.at.map((v) => Math.round(v * 1000) / 1000) as At;
    if (c) {
      if (!b.stow({ kind: c.kind, items: c.items, ages: c.ages, at, ...(c.tag ? { tag: c.tag } : {}) })) return;
      this.stores.remove(c); sfx("knock"); this.tour.event("drop");
      this.hud.say(`${HOLDS[c.kind].icon} ${!b.decked ? "Stowed" : b.below(at[1]) ? "Stowed below" : "Lashed down: a storm can still take it off the deck"}`, 1.6);
    } else if (a) this.beastAboard(b, a, at);
    for (let k = 0, p = this.who; k < 20 && p.stuck(); k++) p.y += 0.1; // (set down right where you stood, in a small boat: you are up on it)
    buzz([15, 30, 15]); this.save(); this.scanT = 0;
  }
  private beastAboard(b: Boat, a: Beast, at: At) {
    this.gone(a.id);
    b.stock.push({ ...a, at: [...at], home: [at[0], at[2]], t: 1.5 }); this.armful = null;
    sfx("rustle"); this.hud.say(`${BEASTS[a.kind].icon} The ${BEASTS[a.kind].name} is aboard. Bring wheat or greens to feed it`, 2);
  }
  /** an animal has left this island's flock for good (yours or a friend's doing) */
  private gone(id: number) { const n = localId(this.layout.isle ?? "home", id); this.animalExtra()?.takeAnimal?.(n); this.flock.boarded(n); }
  /** what something set down ashore would stand on near height y: null in the water, against a wall, over a drop */
  private footing(x: number, y: number, z: number): number | null {
    const wy = this.scene.waterY ?? 0, top = this.surf(x, z, y + 0.45), g = Math.max(top ?? -Infinity, this.scene.heightAt(x, z));
    return g > wy + 0.05 && Math.abs(g - y) < 0.42 && !this.h.world.solid(x, g + 0.5, z) ? g : null;
  }

  /** the afloat boat within reach to climb into (from a quay, the shallows or swimming), nearest first */
  private nearBoat() {
    const p = this.who; let best: Boat | null = null, d = Infinity;
    for (const o of this.boats) { const e = Math.hypot(o.x - p.x, o.z - p.z) - o.LH * 0.6; if (o.afloat && o.spec.owned && e < 2.4 && e < d) { d = e; best = o; } }
    return best;
  }
  private press(id: string) {
    const p = this.who;
    if (id.startsWith("b-")) { this.build.press(id); return; }
    if (id.startsWith("pl:")) { const a = this.here.find((o) => `pl:${o.id}` === id); if (a) { buzz(12); a.go(this.pctx); this.scanT = 0; } return; }
    if (id === "stores" || id === "cellar") { const st = this.stores.home; if (st) { this.cellarOpen = this.byCellar(); if (this.cellarOpen) sfx("knock", { vol: 0.4 }); buzz(10); this.open({ kind: "box", box: st }); } return; }
    if (id === "empty-in") { this.emptyIn(); return; }
    if (id === "draw") return; // (held, not pressed: bowStep)
    if (id === "strike") { if (this.kit.held !== "throw" || this.hud.holding !== "strike") this.strike(); return; } // (something to throw is aimed first: a short tap strikes, fightStep)
    if (id === "mend-held") { this.toMendIt(); return; }
    if (id === "none-left") { this.hud.say("All thrown. Walk up to them to pick them up", 2); return; }
    if (id === "no-arrows") { this.noArrows(); return; }
    if (id === "ferry-skip") { this.ferry?.skip(); return; }
    if (id === "ferry") { this.open({ kind: "ferry" }); return; }
    if (id === "boathouse") { this.open({ kind: "boathouse" }); return; }
    if (id === "cast" && this.castTo) {
      const from = this.seated ? this.boat : this.decks.under(p);
      this.fishing.quick = ((from && classOf(from.spec.id)?.bites) ?? 1) * PERK.wait(this.ranks.level("fisher")) * (blest("water") ? BLESS.water.soon : 1) * (this.layout.ground?.(this.who.x, this.who.z) ? 0.7 : 1);
      this.fishing.cast(this.castTo, p.eye); this.open(null);
    }
    else if (id === "net-out") this.shootNet();
    else if (id === "net-in") this.haulNet();
    else if (id === "reel-in") this.fishing.stop();
    else if (id === "fill") this.fillCan();
    else if (id === "water") { const a = this.ahead(), pl = this.garden.dryNear(a.x, a.z, this.time); if (pl && this.waterAround(pl.x, pl.z)) this.tellDo("water", pl.x, pl.z); }
    else if (id === "plant") { const a = this.ahead(), sp = this.garden.emptyNear(a.x, a.z); if (sp) this.plantAt(sp); }
    else if (id === "feed") { const a = this.ahead(), sp = this.garden.hungryNear(a.x, a.z); if (sp) this.feedAt(sp); }
    else if (id === "dig") { const a = this.ahead(0.8), n = this.garden.plants.length; this.digAt(a.x, this.scene.heightAt(a.x, a.z), a.z); const d = this.garden.plants[n]; if (d) this.tellDo("dig", d.x, d.z); }
    else if (id === "reap") {
      if (this.kit.held !== "sickle" && this.kit.held !== "scythe") this.inHand(this.kit.has("scythe") ? "scythe" : "sickle");
      const a = this.ahead(this.kit.held === "scythe" ? 1.2 : 0.8), r = this.kit.held === "scythe" ? 2.0 : 1.0; if (this.reapAround(a.x, a.z, r)) this.tellDo("reap", a.x, a.z, { r }); else this.h.mow?.(this.kit.held === "scythe" ? "scythe" : "sickle", [-Math.sin(p.yaw), 0, -Math.cos(p.yaw)]);
    }
    else if (id === "dig-up") { const t = this.aheadThing(false); if (t) this.digUp(t); }
    else if (id === "chop") {
      if (!this.layout.grounds) { const d = this.wildTree(); if (d) { this.inHand("axe"); this.h.chop?.(p.eye, d); } return; }
      const t = this.aheadThing(true); if (!t) return;
      if ("t" in t) this.chopYard(t.t);
      else { const d = this.trunkRay(t); if (d) this.h.chop?.(p.eye, d); }
    }
    else if (id === "set-pot") { const f = this.ahead(3.5), n = this.pots.list.length; this.setPot(f.x, f.z); if (this.pots.list.length > n) this.tellDo("pot", f.x, f.z); }
    else if (id === "fruit") { const t = this.yard.ripeNear(p.x, p.z); if (t) { this.pickFruit(t); this.tellDo("fruit", t.x, t.z); } }
    else if (id === "haul") { const pt = this.pots.near(p.x, p.z, 3.2); if (pt) { this.haulPot(pt); this.tellDo("haul", pt.x, pt.z); } }
    else if (id === "sit") this.sitDown();
    else if (id === "sleep") this.goToSleep();
    else if (id === "drink") { this.vit.fill(this.drinks); sfx("pour"); buzz(12); this.tour.event("drink"); this.hud.say(`💧 You drink your fill, and fill your ${this.jugs ? "jug and waterskin" : "waterskin"}`, 1.8); }
    else if (id === "dip") this.dip(this.waterBy());
    else if (id === "fill-barrel") this.fillBarrel(this.toFill());
    else if (id === "sip") this.sip();
    else if (id === "camp") this.makeCamp();
    else if (id === "tend") this.tendAnimal();
    else if (id === "grapes") { const r = this.vines.ripeNear(p.x, p.footY, p.z, this.time); if (r) this.pickGrapes(r); }
    else if (id === "decorate") { this.open(null); this.build.enter("home"); }
    else if (id === "dance") this.startDance();
    else if (id === "stop-dance") this.stopDance();
    else if (id === "comb") { const f = this.comb?.near(p.x, p.z); if (f) { this.pickFind(f); this.tellDo("comb", f.x, f.z); } }
    else if (id === "get-up") this.getUp();
    else if (id === "get-in") {
      const b = this.nearBoat(); if (!b || this.stores.carried) return;
      this.boat = b; this.seated = true; this.tour.event("get-in"); p.yaw = b.faceBow; p.pitch = -0.05; this.open(null);
      this.hud.say(b.sails ? (b.setStep ? "Trim: stick ↑ hauls in, ↓ eases · left/right steers" : "⛵ Set sail, then trim: stick ↑ hauls in, ↓ eases · left/right steers") : "Row with the move stick · cast from the boat", 2.8); buzz(15);
    } else if (id === "swim" || id === "dive") {
      const b = id === "dive" ? this.decks.under(p) ?? this.boat : this.boat;
      this.seated = false; this.fishing.stop();
      const [x, y, z] = b.overSide();
      p.x = x!; p.z = z!; p.y = y! - 1.32; p.vy = -1; buzz(20); this.tour.event("swim");
      this.hud.say("Splash! Swim with the move stick", 1.8);
    } else if (id === "stand") { // out of the seat onto the floorboards (or the deck), still afloat
      const b = this.boat; this.seated = false; this.fishing.stop();
      // (in front of the seat, or to either side where the wheel stands there; up onto a raised quarterdeck)
      const [sx, , sz] = b.seat as number[]; p.vy = 0; p.extra = this.decks;
      for (const [dx, dz] of b.decked ? [[0.9, 0], [0.9, 0.75], [0.9, -0.75], [0.3, 0.8], [0.3, -0.8]] : [[0.5, 0], [0.9, 0]]) {
        const [x, y, z] = b.fromLocal(sx! + dx!, b.deckY + 0.02, sz! + dz!);
        p.x = x; p.y = y; p.z = z;
        for (let k = 0; k < 24 && p.stuck(); k++) p.y += 0.05;
        if (!p.stuck()) break;
      }
      buzz(12); this.hud.say(setting.lake && b.sails && b.setGoal > 0 && !b.anchored && b.crew >= (classOf(b.spec.id)?.crew ?? 0) ? `${b.crew ? "The hands hold her course" : "Helm lashed: she sails on"} · fish, cook or sleep aboard` : b.crew > 0 && !setting.lake ? "The hands hold her course · walk the deck" : "Walk about the boat · jump over the side to swim", 2.2);
    } else if (id === "helm") {
      const b = this.decks.under(p); if (!b) return;
      this.boat = b; this.seated = true; p.yaw = b.faceBow; p.pitch = -0.05; this.open(null); buzz(12);
    } else if (id === "market") {
      this.open({ kind: "market", tab: "sell" });
    } else if (id === "talk") {
      const m = this.mart.market, w = this.talkerNear(m && Math.hypot(m.x - p.x, m.z - p.z) < 3.6 ? 3.4 : 2.2); if (w) this.talkTo(w.t, w.by);
    } else if (id === "jobs") {
      this.open({ kind: "jobs" }); sfx("rustle");
    } else if (id === "home") {
      this.open({ kind: "path" });
    } else if (id === "get-out" && this.landing) {
      this.seated = false; this.fishing.stop();
      p.x = this.landing[0]!; p.y = this.landing[1]! + 0.02; p.z = this.landing[2]!; p.vy = 0;
      for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
    } else if (id === "pick") {
      const pl = this.garden.ripeNear(p.x, p.z, this.time);
      if (pl) { this.picked(pl); this.tellDo("pick", pl.x, pl.z); }
    } else if (id === "cook") {
      const s = this.kitchen.near(p.x, p.z);
      if (s) this.open({ kind: "cook", spot: s });
    } else if (id === "olives") {
      const t = this.grove.ripeNear(p.x, p.z, this.time);
      if (t) { this.pickedOlives(t); this.tellDo("olives", t.x, t.z); }
    } else if (id === "open-box") {
      const b = this.stores.near(p.x, p.y, p.z);
      if (b) this.open({ kind: "box", box: b });
    } else if (id === "lift") {
      const b = this.stores.near(p.x, p.y, p.z);
      if (b && this.stores.lift(b)) { this.open(null); buzz(15); this.tour.event("lift"); sfx("lift"); this.hud.say(`${HOLDS[b.kind].icon} Carrying: no running`, 1.4); }
      else if (b) this.hud.say("Lift the top one off first", 1.4);
    } else if (id === "lift-animal") {
      const animal = this.animalExtra()?.animalNear?.(p.x, p.z);
      if (animal && !this.armful && this.animalExtra()?.takeAnimal?.(animal.id)) {
        this.pickUp(beast({ id: beastId(this.layout.isle ?? "home", animal.id), kind: animal.kind, last: this.flock.lastOf(animal.id) }));
        this.tellDo("beast-up", p.x, p.z, { id: animal.id });
        this.hud.say(`${BEASTS[animal.kind].icon} Picked up the ${BEASTS[animal.kind].name}${setting.lake ? "" : " · carry it aboard a boat to take it with you"}`, 2);
      }
    } else if (id === "set-here") this.setHere();
    else if (id === "turn-load") { this.loader.rotate(); buzz(6); sfx("knock", { vol: 0.25, rate: 1.4 }); }
    else if (id === "lift-cargo") { const b = this.decks.under(p), c = b && this.cargoBy(b); if (b && c && this.liftCargo(b, c)) this.hud.say("Tap where it goes, or walk and press ✓", 1.8); }
    else if (id === "depot") this.open({ kind: "depot", tab: "have" });
    else if (id === "barn") this.pctx.panel("🐐 Barn", () => this.barnRows());
    else if (id === "live-well") { const b = this.seated ? this.boat : this.decks.under(p); if (b?.spec.owned && b.well) { buzz(10); sfx("splash", { vol: 0.25 }); this.open({ kind: "well", boat: b }); } }
    else if (id === "open-cargo") { const b = this.decks.under(p), c = b && this.cargoBy(b); if (b && c) this.openCargo(b, c); }
    else if (id === "lift-beast") { const b = this.decks.under(p), s = b && this.beastBy(b); if (b && s) { b.stock = b.stock.filter((o) => o !== s); this.pickUp(s); this.hud.say(`${BEASTS[s.kind].icon} Tap where it goes, or carry it ashore`, 1.8); } }
    else if (id === "feed-beast") {
      const b = this.decks.under(p), s = b && this.beastBy(b), k = this.feed();
      if (s && k) { const bag = this.h.inventory; bag[k]! -= 1; if (bag[k]! < 1e-6) delete bag[k]; s.fed = 1; s.fear = 0; this.h.showInventory(); buzz(12); sfx("rustle"); this.hud.say(`${BEASTS[s.kind].icon} Munch munch · -1 ${k.toLowerCase()}`, 1.4); }
    } else if (id === "tend-beast") {
      const b = this.decks.under(p), s = b && this.beastBy(b), g = s && GIFTS[s.kind];
      if (s && g && this.time - s.last >= g.every) { s.last = this.time; give(this.h.inventory, g.item, g.n); this.h.showInventory(); buzz(12); sfx("rustle"); this.hud.say(`+${g.n} ${g.icon} ${g.item} · ${g.said}`, 1.8); }
    } else if (id === "beast-aboard") {
      const b = this.nearBoat(), a = this.armful;
      if (b && a) {
        const at = b.place(a.size, false) ?? b.place(a.size, true);
        if (at) { this.beastAboard(b, a, at); buzz([15, 30, 15]); this.save(); } else this.hud.say("No room for it aboard", 1.4);
      }
    } else if (id === "cargo") { const b = this.nearBoat(); if (b) this.open({ kind: "cargo", boat: b }); }
    else if (id === "drop") this.putDown();
    else if (id === "put-animal-down") this.putAnimalDown();
    else if (id === "stow" || id === "stow-hold" || id === "stow-deck") {
      const c = this.stores.carried, b = this.nearBoat(), where = id === "stow-hold" ? "hold" : id === "stow-deck" ? "deck" : "any";
      if (c && b?.stow({ kind: c.kind, items: c.items, ages: c.ages, ...(c.tag ? { tag: c.tag } : {}) }, where)) { this.stores.remove(c); buzz([15, 30, 15]); sfx("knock"); this.tour.event("drop"); this.hud.say(`${HOLDS[c.kind].icon} ${where === "deck" ? "Lashed on deck: mind it in a storm" : where === "hold" ? "Stowed below" : "Loaded aboard"}`, 1.6); }
      else if (c) this.hud.say(b && !b.roomy ? "There's no room left aboard" : where === "deck" ? "No room left on deck" : "No room left in there", 1.4);
    }
    else if (id === "chart") { const d = this.decks.under(p); if (d) this.chartTable(d); }
    else if (id === "door") this.useDoor();
    else if (id === "below" || id === "above") { const d = this.decks.under(p); if (d) this.companion(d, id === "below"); }
    else if (id === "harbour") this.open({ kind: "boats" });
    else if (id === "wright") {
      const sh = this.ship, berth = this.layout.harbours?.find((h) => h.wright && Math.hypot(h.wright.x - this.who.x, h.wright.z - this.who.z) < 9) ?? this.layout.berth, near = sh && berth && Math.hypot(sh.x - berth.x, sh.z - berth.z) < ("r" in berth ? berth.r : 40);
      this.open({ kind: "wright", boat: near ? sh!.spec.id! : "rowboat", section: null }); this.tour.event("wright");
    }
    this.scanT = 0;
  }
  /** every seat on this island: the world's benches, pews, stools and tables, and those in your house */
  private seats() { return this.property ? [...this.h.world.seats, ...this.property.seats, ...this.yard.seats] : this.h.world.seats; }
  /** sit on the seat within reach, facing the way it is sat on (or from where you stand) */
  private sitDown() {
    const p = this.who, s = nearSeat(this.seats(), p.x, p.footY, p.z);
    if (!s || this.seated || this.stores.carried || this.carryingAnimal()) return;
    const spot = seatSpot(s, p.x, p.z);
    this.sitting = { spot, from: { x: p.x, y: p.y, z: p.z }, armed: false };
    this.fishing.stop(); this.open(null);
    p.yaw = spot.yaw; p.pitch = -0.05; buzz(12); this.tour.event("sit"); sfx("knock", { vol: 0.5 });
    this.hud.say(this.h.touchy ? "Take a rest · move the stick to stand up" : "Take a rest · move to stand up", 1.8);
  }
  /** up off the seat, back where you stood to sit down */
  private getUp() {
    const s = this.sitting; if (!s) return;
    this.sitting = null;
    if (this.seated) return;
    const p = this.who;
    p.x = s.from.x; p.y = s.from.y; p.z = s.from.z; p.vy = 0;
    for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05;
    this.scanT = 0;
  }
  /** set the box in your arms down just in front of you: on the ground, a quay, or on another box */
  private putDown() {
    const p = this.who, c = this.stores.carried; if (!c) return;
    const bd = this.time - this.body.t < 0.2 ? this.body : { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, f = carryPose(c.kind).fwd + 0.05;
    // (before you, else to a side or behind: on a quay's edge, just off a boat, there is only water ahead)
    let x = 0, z = 0, y: number | null = null;
    if (!p.swimming) for (const a of [0, 0.8, -0.8, 1.57, -1.57, 2.4, -2.4, Math.PI]) {
      x = bd.x - Math.sin(bd.yaw + a) * f; z = bd.z - Math.cos(bd.yaw + a) * f; y = this.stores.restAt(this.h.world, x, z, p.y, this.scene.waterY ?? 0);
      if (y !== null) break;
    }
    if (y === null || p.swimming) { this.hud.say("Nowhere to set it down here", 1.4); return; }
    this.stores.drop(x, y, z, bd.yaw); buzz(20); sfx("drop"); this.tour.event("drop");
    this.hud.say(`${HOLDS[c.kind].icon} Set down`, 1);
  }
  private putAnimalDown() {
    const p = this.who, a = this.armful, herd = this.animalExtra();
    if (!a || !herd) return;
    let x = 0, z = 0, y: number | null = null; // (before you, else beside or behind you: see `putDown`)
    if (!p.swimming) for (const t of [0, 0.8, -0.8, 1.57, -1.57, 2.4, -2.4, Math.PI]) { x = p.x - Math.sin(p.yaw + t) * 0.75; z = p.z - Math.cos(p.yaw + t) * 0.75; y = this.footing(x, p.footY, z); if (y !== null) break; }
    if (y === null) { this.hud.say("Find solid ground to set the animal down", 1.5); return; }
    this.landBeast(a, x, y, z);
    buzz(20); this.hud.say(`${BEASTS[a.kind].icon} The ${BEASTS[a.kind].name} is set down${hungry(a) ? ": it needs a while to graze before it gives anything" : " and will graze about here"}`, 1.8);
  }
  private landBeast(a: Beast, x: number, y: number, z: number) {
    const n = localId(this.layout.isle ?? "home", a.id), g = GIFTS[a.kind], last = upset(a) && g ? Math.max(a.last, this.time - g.every / 2) : a.last;
    this.animalExtra()?.putAnimal?.(n, a.kind, x, y, z, this.who.yaw + Math.PI); this.flock.landed(n, a.kind, x, y, z, last);
    this.armful = null; this.save(); this.scanT = 0;
    this.tellDo("beast-down", x, z, { id: n, k: a.kind, y, last });
  }
  private pickedOlives(t: OliveGrove["trees"][number]) {
    const n = this.reaped("Olives", this.grove.pick(t, this.time));
    give(this.h.inventory, "Olives", n); this.h.showInventory(); buzz(12); this.tour.event("olives"); sfx("rustle");
    this.hud.say(`+${n} 🫒 Olives`, 1);
  }
  private picked(pl: Parameters<Garden["pick"]>[0]) {
    const l = this.ranks.level("farmer"), { item: k, n: n0, seed } = this.garden.pick(pl, this.time, undefined, PERK.seeds(l), PERK.fine(l)), n = this.reaped(k, n0);
    if (isFine(k)) this.tour.event("fine");
    give(this.h.inventory, k, n); if (seed) give(this.h.inventory, seed, 1);
    this.h.showInventory(); buzz(12); this.tour.event("pick"); sfx("rustle");
    this.hud.say(`${isFine(k) ? "✨ " : ""}+${n} ${ICONS[k]} ${k}${seed ? ` · +1 🌱 ${seed.toLowerCase()}` : ""}`, 1.2);
  }


  // ── the tools slot (game/kit.ts): what is in your hand and what it does ──
  /** put a tool in your hand */
  private holdTool(id: ToolId, side?: Side) {
    this.kit.hold(id, side); this.handsMoved(); this.h.drawBack?.(null); this.fight.charge = null; this.fight.used(); this.h.setTool?.(this.kit.spec.kind); this.showTray(false); this.toolUi(); buzz(10); this.tour.event(`tool:${id}`);
    const t = this.kit.spec;
    this.hud.say(`${t.icon} ${t.name} · ${t.use}`, 1.8);
    this.scanT = 0;
  }
  // ── two hands, and the rest in the pack (game/hands.ts; The Realm) ──
  private twoHands(k: Kit) { if (setting.pack && toolOf("sword")) k.hands = new Hands((id) => TWO_HANDED.has(id) || !!this.arms?.both(id)); return k; }
  /** an older save, or a new game: what was in use is in the hand, and a shield you wore is in the other */
  private firstHands() {
    const K = this.kit, H = K.hands, A = this.arms; if (!H || !A || !K.handless) return; K.handless = false;
    if (A.wear.shield) H.take("shield");
    A.tools(); if (A.hold.sword && K.held !== "sword") H.take("sword", "right");
    if (K.held !== "hands") H.take(K.held, A.both(K.held) || TWO_HANDED.has(K.held) ? undefined : "right");
  }
  /** after something changed hands: the shield is on the arm or in the pack, and what is in use is one of the two */
  private handsMoved() {
    const K = this.kit, H = K.hands, A = this.arms; if (!H || !A) return;
    // (from a longsword back to what was there before it: the sword that goes in one hand)
    if (!H.both) for (const x of H.list()) if (x !== "shield" && x !== "bow" && A.both(x)) { const w = this.lighter(x as WeaponClass); if (w) A.use(w); const t = toolOf(x); if (w && t) { t.name = w.name; t.icon = w.icon; } }
    const on = H.now.left === "shield"; if (on !== !!A.wear.shield) A.strap(on);
    if (K.held !== "hands" && !H.sideOf(K.held)) { K.held = H.list().find((x): x is ToolId => x !== "shield") ?? "hands"; this.h.setTool?.(K.spec.kind); }
  }
  /** what hangs on you or is in your hands, by its model, and the pack on your back */
  private onBody() {
    const H = this.kit.hands, A = this.arms!, of = (x: Has | null) => (!x || x === "shield" || this.outOf(x) ? undefined : A.hold[x as WeaponClass]?.id ?? toolOf(x)?.kind);
    return H ? { worn: H.list().flatMap((x) => of(x) ?? []), left: H.both ? undefined : of(H.now.left), pack: this.packSize } : { worn: CLASSES.flatMap((k) => A.hold[k]?.id ?? []) };
  }
  private packSize = 0;
  /** the weapon a two-handed one of its class took the place of (or any other of the class for one hand) */
  private laidBy: Weapon | null = null;
  private lighter(c: WeaponClass) { return this.laidBy?.cls === c ? this.laidBy : this.arms!.list().find((g): g is Weapon => isWeapon(g) && g.cls === c && !g.both) ?? null; }
  lefty() { const H = this.kit.hands; return !!H && !H.both && H.sideOf(this.kit.held) === "left"; }
  /** every tool, weapon and shield you own: each by itself, whatever its class */
  private things(): Carried[] {
    const A = this.arms!, H = this.kit.hands!;
    return [
      ...this.kit.list().filter((t) => t.id !== "hands" && !CLASSES.includes(t.id as WeaponClass)).map((t): Carried => ({ key: `tool:${t.id}`, id: t.id, icon: t.icon, name: t.name, use: t.use, both: TWO_HANDED.has(t.id), side: H.sideOf(t.id) })),
      ...A.list().filter((g) => isWeapon(g) || g.slot === "shield").map((g): Carried => {
        const id: Has = isWeapon(g) ? g.cls : "shield";
        return { key: `gear:${g.id}`, id, gear: g, icon: g.icon, name: g.name, use: isWeapon(g) ? `${A.left(g) < 0.995 ? `${A.state(g)}. ` : ""}${WEAPON_CLASSES[g.cls].use}` : A.told(g), ...(isWeapon(g) ? { left: A.left(g) } : {}), both: isWeapon(g) && (g.cls === "bow" || !!g.both), side: A.using(g) ? H.sideOf(id) : null };
      }),
    ];
  }
  /** out of the pack, into a hand (the left or the right; or wherever there is room) */
  private equip(t: Carried, side?: Side) {
    const A = this.arms!, g = t.gear;
    if (t.id === "shield") { this.kit.hands!.take("shield"); A.strap(true, g as Armor); this.handsMoved(); this.showTray(false); this.toolUi(); buzz(10); sfx("rustle"); this.hud.say(`${t.icon} ${t.name}: on your left arm`, 1.6); return; }
    if (g && isWeapon(g)) { const w = A.hold[g.cls]; if (g.both && w && !w.both) this.laidBy = w; A.use(g); const c = toolOf(g.cls)!; c.name = g.name; c.icon = g.icon; }
    const N = this.kit.hands!, now = N.both ? N.before : N.now; if (t.id === "lantern" && side === "right" && now?.right && now.right !== "lantern" && !now.left) side = "left"; // (it doesn't cost you the sword while your other hand is free)
    this.holdTool(t.id, side); sfx("rustle");
  }
  /** back into the pack */
  private putAway(id: Has, back = false) {
    this.kit.hands!.drop(id, back); this.handsMoved(); this.fight.charge = null; this.h.drawBack?.(null); this.h.setTool?.(this.kit.spec.kind); this.showTray(false); this.toolUi(); buzz(10); sfx("rustle");
  }
  /** how much is left in the weapon in a hand (none told: it is no weapon, or as new) */
  private leftOf(x: Has | null | undefined) { const w = x && x !== "shield" ? this.arms!.hold[x as WeaponClass] : null, l = w ? this.arms!.left(w) : 1; return l < 0.995 ? Math.round(l * 50) / 50 : undefined; }
  private nameOf(x: Has) { const l = this.things().find((t) => t.id === x && t.side); return l ? { icon: l.icon, name: l.name } : x === "shield" ? { icon: "🛡️", name: this.arms!.shield?.name ?? "Shield" } : { icon: toolOf(x)!.icon, name: toolOf(x)!.name }; }
  /** which hand the first tile at the top left is: the one in use, or the one with something in it */
  private mainSide(): Side { const H = this.kit.hands!; return H.sideOf(this.kit.held) ?? (H.now.right || !H.now.left || H.now.left === "shield" ? "right" : "left"); }
  private tapHand(side: Side) {
    const H = this.kit.hands!, x = H.now[side];
    if (this.hud.trayOpen) { const same = this.traySide === side; this.showTray(false); if (same) return; this.showTray(true, side); return; }
    if (x && x !== "shield" && x !== this.kit.held) this.holdTool(x); else this.showTray(true, side);
  }
  private traySide: Side = "right";
  /** what is in the pack, for one hand or the other */
  private handTray(side: Side) {
    this.traySide = side;
    const H = this.kit.hands!, here = H.now[side], b = H.before, was = H.both, rows: { icon: string; name: string; use: string; key?: number; on: boolean; go: () => void }[] = [], nums = this.numbered();
    if (was && b) { const l = [b.right, b.left].filter((x): x is Has => !!x).map((x) => (x !== "shield" && x !== "bow" && this.arms!.both(x) ? this.lighter(x as WeaponClass) : null) ?? this.nameOf(x)); if (l.length) rows.push({ icon: "↩️", name: l.map((x) => x.name).join(" and "), use: "What you had in your hands before", on: false, go: () => this.putAway(was, true) }); }
    if (here) { const n = this.nameOf(here); rows.push({ icon: "🎒", name: "Put in the pack", use: `${n.icon} ${n.name}`, on: false, go: () => this.putAway(here) }); }
    rows.push({ icon: "✋", name: "Empty hands", use: "Pick, carry, open, talk. What you have out hangs on you", on: this.kit.held === "hands", go: () => this.holdTool("hands") });
    const l = this.things().filter((t) => side === "left" || t.id !== "shield").sort((x, y) => (y.side ? 1 : 0) - (x.side ? 1 : 0));
    rows.push(...l.map((t) => ({ icon: t.icon, name: t.name, use: `${t.both ? "Both hands. " : ""}${t.use}`, key: nums.findIndex((o) => o.key === t.key) + 1, on: t.side === side || (!!t.side && t.both), go: () => this.equip(t, t.both ? undefined : side) })));
    this.hud.tray(rows, this.toFind(), [["left", "✋ Left hand"], ["right", "Right hand 🤚"]].map(([s, label]) => ({ label: label!, on: s === side, go: () => this.handTray(s as Side) })));
  }
  /** the tools you are short of, and where they are sold */
  private toFind() {
    const missing = TOOLS.filter((t) => !this.kit.has(t.id) && t.isle); // (spears and axes are arms, not tools you are short of)
    return missing.length ? `Still to find: ${missing.map((t) => `${t.icon} ${t.name} (${ISLE_NAME[t.isle ?? ""] ?? "a market"})`).join(" · ")}` : "You have every tool ✨";
  }
  /** open or shut the tray of tools you own */
  private showTray(on: boolean, side?: Side) {
    if (!on) { this.hud.tray(null); return; }
    if (this.kit.hands) { this.handTray(side ?? this.mainSide()); return; }
    this.hud.tray(this.kit.list().map((t) => ({ icon: t.icon, name: t.name, use: t.use, on: t.id === this.kit.held, go: () => this.holdTool(t.id) })), this.toFind());
  }
  /** the slot shows the tool in hand, the water left in the can, and the seed the trowel plants */
  private toolUi() {
    const H = this.kit.hands, bag = this.h.inventory; let t = this.kit.spec;
    if (H) {
      const m = this.mainSide(), x = H.now[m], y = H.both ? null : H.now[other(m)]; if (x && x !== "shield") t = toolOf(x)!;
      this.packSize = PACKS.indexOf(packOf((id) => this.deeds().has(id)));
      this.hud.hands({ side: m, lit: !!x && x === this.kit.held, both: !!H.both, off: y ? this.nameOf(y) : null, left: this.leftOf(x), offLeft: this.leftOf(y) });
    }
    if (t.id === "can") this.hud.toolSlot(t.icon, t.name, `💧${this.kit.water}`, this.kit.water === 0);
    else if (t.id === "trowel") {
      const s = this.kit.seedToPlant(bag), sd = SEEDS.find((x) => x.item === s);
      this.hud.toolSlot(t.icon, t.name, sd ? String(Math.floor(bag[sd.item] ?? 0)) : "0", !sd, sd ? sd.icon : "");
    } else if (t.id === "spade") {
      const it = this.yardItem();
      this.hud.toolSlot(t.icon, t.name, it ? String(Math.floor(bag[it] ?? 0)) : "0", !it, it ? (this.h.icons[it] ?? "🌳") : "＋");
    } else if (t.id === "bow") { const n = Math.floor(bag[ARROW] ?? 0); this.hud.toolSlot(t.icon, t.name, String(n), n < 1); }
    else if (t.id === "pots") this.hud.toolSlot(t.icon, t.name, String(POTS - this.pots.list.length), this.pots.list.length >= POTS);
    else this.hud.toolSlot(t.icon, t.name);
  }
  /** where a tap's ray first meets the world (the ground, a floor), within 6 m */
  private groundAt(eye: number[], d: number[]) {
    const hit = this.h.world.raycast(eye, d, 6);
    if (!hit || hit.t === undefined) return null;
    return [eye[0]! + d[0]! * hit.t, eye[1]! + d[1]! * hit.t, eye[2]! + d[2]! * hit.t];
  }
  /** where a tap's ray comes down on the water, within `max` m */
  private waterAt(eye: number[], d: number[], max: number) {
    const wy = this.scene.waterY ?? 0;
    if (d[1]! > -0.02) return null;
    const t = (wy - eye[1]!) / d[1]!;
    if (t < 0 || t > max) return null;
    const ground = this.h.world.raycast(eye, d, t);
    if (ground && ground.t !== undefined && ground.t < t - 0.05) return null; // (the ground is in the way: a tap on the shore)
    return [eye[0]! + d[0]! * t, wy, eye[2]! + d[2]! * t];
  }
  /** a spot in front of you, where a tool works when it is used from the button rather than a tap */
  private ahead(k = 0.9) { const p = this.who; return { x: p.x - Math.sin(p.yaw) * k, z: p.z - Math.cos(p.yaw) * k }; }
  /** is the rain butt within reach */
  private atButt(x: number, z: number, reach = 1.8) { const b = this.garden.butt; return Math.hypot(b.x - x, b.z - z) < reach; }

  private fillCan() {
    if (!this.kit.has("can")) return;
    this.kit.water = this.kit.canSize; sfx("pour", { rate: 0.8 }); this.h.swing?.(); buzz([10, 20, 10]); this.toolUi();
    this.hud.say(`🚿 Filled: ${this.kit.water} waterings`, 1.4); this.tour.event("fill");
  }
  private waterAround(x: number, z: number) {
    if (this.kit.water <= 0) { this.hud.say(this.atButt(this.who.x, this.who.z, 4) ? "The can is empty: fill it at the rain butt" : "The can is empty: fill it at the rain butt by the garden", 2); return true; }
    const n = this.garden.water(x, z, this.time, this.kit.big ? 1.2 : 0.95);
    if (!n) return false;
    this.kit.water--; this.h.swing?.(); buzz(12); this.toolUi(); this.tour.event("water"); sfx("pour");
    this.hud.say(`💧 Watered ${n === 1 ? "a plant" : `${n} plants`}: they grow 3× as fast for 4 min`, 1.6);
    return true;
  }
  private plantAt(p: NonNullable<ReturnType<Garden["emptyNear"]>>) {
    const bag = this.h.inventory, seed = this.kit.seedToPlant(bag);
    if (!seed) { this.hud.say("No seeds: buy them at a market's 🧺 Shop, or harvest crops (they drop seeds)", 2.4); return; }
    const crop = SEEDS.find((s) => s.item === seed)!.crop as Crop, fed = (bag.Compost ?? 0) >= 1;
    if (!this.garden.plant(p, crop, fed)) return;
    bag[seed]! -= 1; if (bag[seed]! < 1) delete bag[seed];
    if (fed) { bag.Compost! -= 1; if (bag.Compost! < 1) delete bag.Compost; }
    this.h.showInventory(); this.h.swing?.(); buzz(12); this.toolUi(); this.tour.event("plant"); sfx("rustle");
    this.tellDo("plant", p.x, p.z, { c: crop, f: fed });
    this.hud.say(`🌱 ${crop} planted${fed ? " with compost: grows twice as fast" : ""}${inSeason(crop, sky.season) ? "" : ` · out of season: slow until ${cropOf(crop).seasons[0]}`}${this.kit.has("can") ? " · water it 💧" : ""}`, 1.8);
  }
  /** compost round a plant that is already growing */
  private feedAt(p: NonNullable<ReturnType<Garden["hungryNear"]>>) {
    const bag = this.h.inventory;
    if (!((bag.Compost ?? 0) >= 1) || !this.garden.feed(p)) return;
    bag.Compost! -= 1; if (bag.Compost! < 1) delete bag.Compost;
    this.h.showInventory(); this.h.swing?.(); buzz(12); this.toolUi(); this.tour.event("feed"); sfx("rustle");
    this.tellDo("feed", p.x, p.z);
    this.hud.say(`🪱 Compost for the ${p.crop!.toLowerCase()}: it grows twice as fast`, 1.8);
  }
  private digAt(x: number, y: number, z: number) {
    const w = this.h.world, at = this.garden.canDig(x, z, y, (a, b, c) => w.solid(a, b, c) || this.decks.solid(a, b, c));
    if (typeof at === "string") { this.hud.say(at, 1.6); return true; }
    this.h.clearPlants?.([at.x - 0.32, at.y + 0.04, at.z - 0.32, at.x + 0.32, at.y + 1.4, at.z + 0.32]); // (the grass and flowers there are dug up)
    this.garden.dig(at); this.h.swing?.(); buzz(18); this.tour.event("dig"); sfx("dig");
    this.hud.say("🪏 A patch of soil: plant it with the 🌱 trowel", 1.6);
    return true;
  }
  // ── your island (game/yard.ts): trees, bushes, flowers, fences, paths, garden furniture ──
  /** the bag item the spade puts down next: the chosen one if you have any, else the first you have */
  private yardItem() {
    const bag = this.h.inventory;
    if (this.kit.yard && (bag[this.kit.yard] ?? 0) >= 1 && yardFor(this.kit.yard)) return this.kit.yard;
    return this.yardChoices()[0] ?? null;
  }
  /** what in your bag the spade can put down (saplings, bulbs, fences... and fruit, which grows its tree) */
  private yardChoices() { return Object.keys(this.h.inventory).filter((k) => (this.h.inventory[k] ?? 0) >= 1 && yardFor(k)); }
  /** build mode is there on foot on the home isle (the 🔨 button shows); anything else (a boat, a seat, a load) ends it */
  private buildStep(dt: number) {
    const can = !!this.property && this.h.mode() === "walk" && !this.seated && !this.ride && !this.driver && !this.sitting && !this.sleeping && !this.dancing && !this.fishing.busy && !this.stores.carried && !this.carryingAnimal() && this.faintT < 0;
    if (can !== this.canBuildWas) { this.canBuildWas = can; this.build.canBuild(can); }
    if (this.build.on && !can) this.build.exit();
    if (this.build.on !== this.buildWas) { this.buildWas = this.build.on; this.h.setTool?.(this.build.on ? "hands" : this.kit.spec.kind); } // (empty hands while building)
    this.build.update(dt);
  }
  /** what the building pieces need to know of the land (game/pieces.ts) */
  private pieceLand(): PieceLand {
    const w = this.h.world, s = this.scene, p = this.who;
    return { ground: (x, z) => s.heightAt(x, z), grid: { u: w.u, x: W0[0], z: W0[2] }, water: s.waterY, no: this.layout.pieces?.no,
      taken: (x, y, z) => { const [I, J, K] = w.cell(x, y, z); return w.occAt(I, J, K) === 3 || !!this.property?.inside(x, z) || !!this.property?.estate?.storeAt(x, z) || this.yard.things.some((t) => !t.hidden && Math.abs(t.x - x) < 0.5 && Math.abs(t.z - z) < 0.5); },
      body: this.h.mode() === "walk" ? { x: p.x, y: p.y, z: p.z } : undefined };
  }
  /** building pieces: stood in the world, and what tools have left them holding nothing let fall */
  private pieceStep(dt: number) {
    const P = this.pieces; if (!P) return;
    P.attach(this.h.world);
    const fell = P.check(dt); if (!fell.length) return;
    for (const i of fell) for (const [k, n] of Object.entries(i.def.cost)) give(this.h.inventory, k, n);
    this.h.showInventory(); this.toolUi();
    this.hud.say(`🧱 ${fell.length === 1 ? "A piece" : `${fell.length} pieces`} had nothing left to hold ${fell.length === 1 ? "it" : "them"}: the makings are back in your bag`, 2.6);
  }
  /** what must be moved before the ground at a point is shaped (build mode's land tools) */
  private inTheWay(x: number, z: number, how: "move" | "wet" | "paint", but?: string): string | null {
    if (how === "paint") return null;
    const near = (l: readonly { x: number; z: number }[], r: number) => l.some((o) => Math.abs(o.x - x) < r && Math.abs(o.z - z) < r);
    const G = this.layout.grounds, on = G?.under(x, z, 0.4, but);
    if (on) return `The ${on.name.toLowerCase()} stands here: move it first (🌳 Garden, tap it)`;
    if (this.layout.ferry?.out.some(([a, b], i, l) => i > 0 && segD(x, z, l[i - 1]!, [a, b]) < 4)) return "Keep the ferry's way out clear";
    if (this.boats.some((b) => Math.hypot(b.x - x, b.z - z) < b.LH + 1)) return "A boat lies here: move her first";
    if (near(this.stores.boxes, 0.9)) return "Carry the crates and barrels off this ground first";
    if (near(this.garden.plants.filter((pl) => pl.dug), 0.85)) return "Your garden grows here";
    if (near(this.pots.list, 1)) return "A crab pot lies here: haul it first";
    if (how === "wet" && this.yard.at(x, z)) return "Move what stands here first (🌳 Garden)";
    if (how === "wet" && near(this.h.world.things.filter((t) => !t.gone && !/^meadow/.test(t.kind)).map((t) => t.at), 0.6)) return "A tree or a rock stands here";
    return null;
  }
  /** build mode's see-through ghost, for the viewer */
  get ghost() {
    const on = this.loader.on, g = on ? this.loader.ghost : this.build.ghost;
    if (g !== this.ghostWas.of) this.ghostWas = { of: g, mesh: g.mesh, v: this.ghostWas.v + 1 };
    else if (g.v !== this.ghostWas.gv) { this.ghostWas.gv = g.v; this.ghostWas.mesh = g.mesh; this.ghostWas.v++; }
    return this.ghostWas;
  }
  private ghostWas: { of: unknown; mesh: Float32Array; v: number; gv?: number } = { of: null, mesh: new Float32Array(0), v: 0 };
  /** shake a fruit tree, or pick a bush */
  private pickFruit(t: Thing) {
    const { item, n: n0 } = this.yard.pick(t), n = this.reaped(item, n0);
    give(this.h.inventory, item, n); this.h.showInventory(); buzz([10, 20, 10]); sfx("rustle"); this.tour.event("fruit");
    this.hud.say(item === "Honey" ? `+${n} 🍯 Honey · more flowers and fruit trees round the hives, more honey` : `+${n} ${ICONS[item] ?? ""} ${item} · plant one in 🔨 Build to grow another tree`, 2);
  }
  /** harvest every ripe plant within r of (x, z): the sickle and the scythe */
  private reapAround(x: number, z: number, r: number) {
    const list = this.garden.ripeAround(x, z, r);
    if (!list.length) return false;
    const got: Record<string, number> = {}, l = this.ranks.level("farmer");
    for (const pl of list) { const h = this.garden.pick(pl, undefined, undefined, PERK.seeds(l), PERK.fine(l)); got[h.item] = (got[h.item] ?? 0) + h.n; if (isFine(h.item)) this.tour.event("fine"); if (h.seed) got[h.seed] = (got[h.seed] ?? 0) + 1; }
    for (const [k, n] of Object.entries(got)) give(this.h.inventory, k, got[k] = priceOf(k) && !SEEDS.some((s) => s.item === k) ? this.reaped(k, n) : n);
    this.h.showInventory(); this.h.swing?.(); buzz(15); this.tour.event("pick"); sfx("rustle"); this.toolUi();
    this.hud.say(Object.entries(got).map(([k, n]) => `+${n} ${isFine(k) ? "✨" : ""}${ICONS[k] ?? ""}`).join("  "), 1.6);
    return true;
  }
  private setPot(x: number, z: number) {
    if (this.pots.list.length >= POTS) { this.hud.say("All three pots are in the water: haul one up first", 1.8); return true; }
    if (!this.pots.set(x, z, this.time)) { this.hud.say(`Too shallow for a ${POT}: try deeper water`, 1.4); return true; }
    this.h.swing?.(); buzz([10, 30]); this.toolUi(); this.tour.event("pot"); sfx("splash", { vol: 0.5 });
    this.hud.say(setting.lake ? "🦞 Creel set: come back in a few minutes and haul it up" : "🦀 Pot set: come back in a few minutes and haul it up", 2);
    return true;
  }
  private haulPot(pt: Pots["list"][number]) {
    const got = this.pots.haul(pt, this.time);
    const list = Object.entries(got);
    for (const [k, n] of list) give(this.h.inventory, k, n);
    this.earn("fisher", worth(got) * WORTH.caught);
    this.h.showInventory(); buzz([15, 30, 15]); this.toolUi(); this.tour.event("haul"); sfx("splash", { vol: 0.6, rate: 0.9 });
    this.hud.say(list.length ? `Hauled up: ${list.map(([k, n]) => `+${n} ${ICONS[k] ?? ""} ${k}`).join(", ")}` : "Empty: it hadn't soaked long enough", 2);
  }
  /** a tap with the tool in hand: true when it did something */
  private useTool(eye: number[], d: number[]) {
    const id = this.kit.held, p = this.who;
    if (id === "rod") {
      const w = this.waterAt(eye, d, this.fishing.rod.reach);
      const to = w && seaDepth(this.scene, w[0]!, w[2]!) > 0.35 ? (w as [number, number, number]) : this.fishing.aim(eye, d, 0.35);
      if (!to) return false;
      this.castTo = to; this.press("cast"); return true;
    }
    if (id === "bow") { // (the shot itself is the viewer's: hold to draw, let go)
      if (this.arms && this.outOf(id)) this.toMendIt(); else if (!this.noArrows()) this.hud.say(keysOn() ? withKeys("Hold {use} to draw the bow, aim, let go to shoot") : "Hold to draw the bow, drag to aim, let go to shoot", 2); return true;
    }
    if (CLASSES.includes(id as WeaponClass) && this.arms?.broken(this.arms.hold[id as WeaponClass])) { this.toMendIt(); return true; }
    if (this.outOf(id)) { this.hud.say("All thrown. Walk up to them to pick them up", 2); return true; }
    if (CLASSES.includes(id as WeaponClass)) { this.strike(); return true; }
    if (id === "pots") {
      const w = this.waterAt(eye, d, 9);
      return w ? this.setPot(w[0]!, w[2]!) : false;
    }
    if (id === "can") {
      const b = this.garden.butt;
      if (this.atButt(p.x, p.z, 2.4) && rayNear(eye, d, [b.x, b.y + 0.6, b.z], 0.45)) { this.fillCan(); return true; }
      const sp = this.garden.spotUnder(eye, d), g = sp ?? this.groundAt(eye, d);
      if (!g) return false;
      const [x, z] = sp ? [sp.x, sp.z] : [(g as number[])[0]!, (g as number[])[2]!];
      return Math.hypot(x - p.x, z - p.z) < 3.5 && this.waterAround(x, z);
    }
    if (id === "trowel") {
      const sp = this.garden.spotUnder(eye, d, (x) => !x.crop);
      if (sp && Math.hypot(sp.x - p.x, sp.z - p.z) < 3.5) { this.plantAt(sp); return true; }
      const hungry = (this.h.inventory.Compost ?? 0) >= 1 ? this.garden.spotUnder(eye, d, (x) => !!x.crop && x.g < 1 && !x.fed) : null;
      if (hungry && Math.hypot(hungry.x - p.x, hungry.z - p.z) < 3.5) { this.feedAt(hungry); return true; }
      return false;
    }
    if (id === "hoe") {
      const g = this.groundAt(eye, d);
      if (!g || Math.hypot(g[0]! - p.x, g[2]! - p.z) > 3.5 || d[1]! > -0.1) return false;
      return this.digAt(g[0]!, g[1]!, g[2]!);
    }
    if (id === "spade") { // (the spade is build mode's way in: what it plants and sets out is placed there, with a ghost)
      if (this.property) {
        const g = this.groundAt(eye, d), far = 4.5, wild = this.build.wildUnder(eye, d, g ? Math.hypot(g[0]! - eye[0]!, g[1]! - eye[1]!, g[2]! - eye[2]!) + 0.4 : far), w = wild && this.wilds().find((o) => o.id === wild), t = this.yard.under(eye, d, far);
        if (t && Math.hypot(t.x - p.x, t.z - p.z) < 3.5) { if (!this.actor) this.digUp({ t }); return false; }
        if (w && Math.hypot(w.x - p.x, w.z - p.z) < 4) { if (!this.actor) this.digUp({ id: w.id }); return false; }
      }
      if (this.actor || d[1]! > -0.05) return false;
      this.build.enter("yard"); return false;
    }
    if (id === "axe") {
      if (!this.property) { this.hud.say("These trees aren't yours: the axe is for your home isle", 1.6); return true; }
      const t = this.yard.under(eye, d, 4);
      if (t && yardOf(t.id)?.kind === "tree" && Math.hypot(t.x - p.x, t.z - p.z) < 3) { if (!this.netTap) this.chopYard(t); return true; }
      const wild = this.build.wildUnder(eye, d, 4.5), l = wild ? this.layout.grounds?.look(wild) : null;
      if (l && !l.tree) { this.hud.say(`${l.icon} The axe is for trees: dig it up with the 🌳 spade`, 1.6); return true; }
      return false; // (the viewer swings, and the world's tree takes the blow)
    }
    if (id === "sickle" || id === "scythe") {
      const g = this.groundAt(eye, d), a = this.ahead(id === "scythe" ? 1.2 : 0.8);
      const x = g && Math.hypot(g[0]! - p.x, g[2]! - p.z) < 3 ? g[0]! : a.x, z = g && Math.hypot(g[0]! - p.x, g[2]! - p.z) < 3 ? g[2]! : a.z;
      return this.reapAround(x, z, id === "scythe" ? 2.0 : 1.0); // (nothing of ours to reap: the viewer mows the wheat)
    }
    return false;
  }
  // ── arms, armor and skills (game/arms.ts; medieval/) ──
  private readonly arms: Arms | null = toolOf("sword") ? new Arms(() => { const own = this.ownGear(); return own.size ? new Set([...this.deeds(), ...own]) : this.deeds(); }) : null;
  /** visiting a friend online, your own arms and armor from home (your deeds there) */
  private ownGear() { return (this.gearFromHome ??= new Set(saves.visit.on ? saves.ownDeeds().filter((d) => gearOf(d) || d.startsWith("carved:")) : [])); }
  private gearFromHome: Set<string> | null = null;
  /** what you own as arms goes into the kit, under the names of the weapons you carry */
  private armKit() {
    const A = this.arms; if (!A) return; const has = A.tools();
    for (const c of CLASSES) { const t = toolOf(c), w = A.hold[c]; if (!t) continue; if (w) { t.name = w.name; t.icon = w.icon; } if (has.includes(c)) this.kit.own.add(c); else this.kit.own.delete(c); }
    this.kit.hands?.check((x) => (x === "shield" ? !!A.shield : this.kit.has(x)));
    if (!this.kit.has(this.kit.held)) { this.kit.held = "hands"; this.h.setTool?.("hands"); }
    this.handsMoved();
    this.toolUi();
  }
  /** a piece of arms or armor has come to you: it is carried, or put on */
  private gotGear(id: string) {
    const g = this.arms?.gained(id); if (!g) return; this.armKit(); buzz([15, 30, 40]);
    const H = this.kit.hands; if (H && !isWeapon(g) && g.slot === "shield" && !H.both && (!H.now.left || (H.now.left === "shield" && g.guard > (this.arms!.wear.shield?.guard ?? 0)))) { H.take("shield"); this.arms!.strap(true, g); this.toolUi(); }
    if (isWeapon(g)) { this.holdTool(g.cls); this.hud.say(`${g.icon} ${g.name}: yours, and in your hand${this.kit.hands?.both ? "s" : ""}`, 2.6); }
    else this.hud.say(`${g.icon} ${g.name}: yours${this.arms!.using(g) ? ", and on" : ""}. ${this.arms!.told(g)}`, 2.8);
  }
  /** (a friend's blacksmith or your own: PlaceCtx.mends, renews) one like it lies here whole, and yours is worn: change them */
  private renews(id: string) { const g = gearOf(id); return !!g && isWeapon(g) && !!this.arms && this.arms.has(g) && this.arms.left(g) < 0.75; }
  private renew(id: string) { const g = gearOf(id); if (!g || !isWeapon(g)) return; this.arms!.mend(g); this.armKit(); this.hud.say(`${g.icon} A whole one. You leave your worn ${g.name.toLowerCase()} behind`, 2.4); }
  weapon(kind: string) { const w = this.arms?.hold[kind as WeaponClass]; return w ? { model: w.id, secs: w.cls === "bow" ? undefined : this.arms!.secs(w.cls) * 1.5 } : null; }
  /** how fast hunger and thirst come on: slower with the Ale rune on your drinking horn (game/runes.ts) */
  private get aled() { return this.property?.owned.has(carvedRune("ale")) ? ALE_SLOWS : 1; }
  /** the things of yours with a rune carved in them */
  private runeRows(): PlaceRow[] {
    return RUNES.filter((r) => r.thing && this.property?.owned.has(carvedRune(r.id))).map((r) => ({ icon: r.icon, name: `Carved ${r.thing}`, sub: `${r.name} rune: ${r.does}`, btn: "", ok: false, go: () => {} }));
  }
  /** the panel: what you carry and wear, what you have learnt, and a whistle for the horse */
  private armsPanel() {
    const A = this.arms!, none = { btn: "", ok: false, go: () => {} };
    this.pctx.panel("⚔️ Arms, armor & skills", () => {
      const rows: PlaceRow[] = [], horse = this.extras.find((x) => x.saddle), gear = (g: Gear): PlaceRow => { const on = A.using(g); return { icon: g.icon, name: g.name, sub: `${on ? "✓ Worn · " : ""}${A.told(g)}`, btn: on ? "Take off" : "Put on", ok: true, go: () => { A.use(g); this.armKit(); buzz(10); sfx("rustle"); } }; };
      if (horse) rows.push({ icon: "🐎", name: "Your horse", sub: horse.reins ? "You're on it" : "It comes when you whistle, wherever you left it", btn: horse.reins ? "" : "Whistle", ok: true, go: () => { const no = horse.call!(this.ctx); if (no) this.hud.say(no, 1.8); else this.open(null); } });
      rows.push(...this.things().filter((t) => t.gear).map((t): PlaceRow => ({ icon: t.icon, name: t.name, sub: `${t.side ? "✓ Out of the pack · " : ""}${A.told(t.gear!)}`, btn: t.side ? "Put away" : "Take out", ok: true, go: () => (t.side ? this.putAway(t.id) : this.equip(t)) })));
      for (const s of SLOTS) if (s !== "shield") rows.push(...A.list().filter((g) => !isWeapon(g) && g.slot === s).map(gear));
      if (!A.list().some((g) => !isWeapon(g))) rows.push({ icon: "🛡️", name: "No armor yet", sub: "Godfrey at the smithy sells it, and more weapons", ...none });
      rows.push(...this.runeRows());
      for (const id of Object.keys(SKILLS) as SkillId[]) {
        const S = SKILLS[id], l = A.level(id);
        rows.push({ icon: S.icon, name: `${S.name} · level ${l} of ${MASTER}`, sub: l >= MASTER ? "Mastered" : `${S.how}. ${Math.floor(A.share(id) * 100)}% of the way to: ${S.adds[l + 1]}`, btn: "See all", ok: true, go: () => this.pctx.panel(`${S.icon} ${S.name}`, () => [{ icon: "↩️", name: "Back", sub: S.how, btn: "Back", ok: true, go: () => this.armsPanel() }, ...S.adds.slice(1).map((a, k) => ({ icon: k < l ? "✅" : "🔒", name: `Level ${k + 1}`, sub: a, ...none }))], false) });
      }
      return rows;
    }, false);
  }
  /** a blow or an arrow went home: what it teaches */
  private taught(id: SkillId, hit: Hit) {
    const A = this.arms!, up = A.learn(id, Arms.worth(hit), hit.practice);
    if (up) { this.news = { t: 1.3, text: `${SKILLS[id].icon} ${SKILLS[id].name}: level ${up.level}! ${SKILLS[id].adds[up.level]}` }; }
    else if (hit.practice && A.level(id) >= PRACTICE_TO && !this.toldPractice.has(id)) { this.toldPractice.add(id); this.news = { t: 0.8, text: "You've learnt what practice can teach. The rest is learnt in the woods" }; }
  }
  private toldPractice = new Set<SkillId>(); private news: { t: number; text: string } | null = null; private rode = 0;
  // ── striking ──
  /** until the next blow can start; until this one lands (s; −1: none); since you were hit (s; −1: long ago) */
  private strikeT = 0; private cutT = -1; private hitT = -1;
  /** how many blows in a row; how long since the last (s); and since you were bitten */
  private inRow = 0; private restT = 99; private sinceBite = 99;
  /** the fight itself (game/fight.ts): what is in the hand, the guard, the roll, the heavy blow */
  private readonly fight = new Fight();
  /** what is nearest to fight, looked for a few times a second; what the blow under way is aimed at, how much more it does, and the step into it */
  private foe: Foe | null = null; private seekT = 0; private aimed: Foe | null = null; private extra: ReturnType<Fight["loose"]> | null = null; private jumpWas = false;
  /** the weapon you carry of this class has struck so many blows: it wears, and in the end it breaks */
  private wearDown(c: WeaponClass, n = 1) {
    const A = this.arms; if (!A || this.devWas) return; const w = A.hold[c], r = A.strain(c, n); this.toolUi(); if (!w || !r) return; const own = A.level("mend") >= 1;
    if (r === "thin") { this.hud.say(`${w.icon} Your ${w.name.toLowerCase()} is nearly worn through. ${own ? "Mend it in 🎒 Pack" : "A blacksmith can mend it"}`, 2.8); return; }
    const next = A.whole(c); this.fight.charge = null; this.fight.queued = false; this.h.drawBack?.(null); sfx("snap"); buzz([60, 40, 90]); if (next) A.use(next); this.armKit(); this.scanT = 0;
    this.hud.say(`${w.icon} Your ${w.name.toLowerCase()} breaks! ${next ? `You take up your ${next.name.toLowerCase()}. ` : ""}${own ? "The pieces are in your pack: mend it there" : "Keep the pieces: a blacksmith can mend it"}`, 3.6);
  }
  /** mend one yourself, wherever you are */
  private mendIt(w: Weapon) {
    const A = this.arms!, m = A.toMend(w), bag = this.h.inventory; if (!m) return false;
    if (this.fight.calm < 3) { this.hud.say("Not with something after you", 1.8); return false; }
    if ((bag[m[0]] ?? 0) < m[1]) { this.hud.say(`Mending it takes ${m[1]} ${label(m[0]).toLowerCase()}`, 2); return false; }
    this.pctx.take(m[0], m[1]); const up = A.mend(w, true); this.armKit(); this.scanT = 0; sfx("knock"); buzz([20, 60, 20]); this.hud.say(`🛠️ ${w.name}: ${A.state(w).toLowerCase()}`, 1.8); this.levelled(up); this.save(); return true;
  }
  private levelled(up: { id: SkillId; level: number } | null) { if (up) this.news = { t: 1.3, text: `${SKILLS[up.id].icon} ${SKILLS[up.id].name}: level ${up.level}! ${SKILLS[up.id].adds[up.level]}` }; }
  /** what a blacksmith does for your weapons: mends each for coins, and shows you how it is done */
  private mendRows(who: string): PlaceRow[] {
    const A = this.arms!, c = this.pctx, l = A.list().filter((g): g is Weapon => isWeapon(g) && A.asks(g) > 0).sort((a, b) => A.left(a) - A.left(b)), all = l.reduce((n, w) => n + A.asks(w), 0), rows: PlaceRow[] = [];
    const done = (some: Weapon[], cost: number) => { if (!c.pay(cost)) return; for (const w of some) A.mend(w); this.armKit(); sfx("knock"); buzz(20); this.hud.say(`🛠️ “Good as new,” says ${who}`, 1.6); this.save(); };
    if (A.level("mend") < 1) rows.push({ icon: "📖", name: "Learn to mend", sub: `${who} shows you how, once. Then you can mend your own, with iron, wood or stone, wherever you are`, btn: `${LESSON} 🪙`, ok: c.coins() >= LESSON, go: () => { if (c.pay(LESSON)) { this.levelled(A.taught()); sfx("knock"); this.save(); } } });
    if (l.length > 1) rows.push({ icon: "🛠️", name: "Mend them all", sub: `${l.length} weapons, as good as new`, btn: `${all} 🪙`, ok: c.coins() >= all, go: () => done(l, all) });
    for (const w of l) rows.push({ icon: w.icon, name: w.name, sub: `${A.state(w)} · mended as good as new`, btn: `${A.asks(w)} 🪙`, ok: c.coins() >= A.asks(w), go: () => done([w], A.asks(w)) });
    if (!l.length) rows.push({ icon: "✨", name: "Nothing to mend", sub: `${who} looks along each edge and hands it back`, btn: "", ok: false, go: () => {} });
    return rows;
  }
  /** the weapon in hand is one to strike with */
  private melee(): WeaponClass | null { const c = this.kit.held as WeaponClass; return CLASSES.includes(c) && c !== "bow" && this.arms?.hold[c] && !this.outOf(c) ? c : null; }
  /** every one of them thrown, and none picked up yet */
  private outOf(c: string) { return this.arms!.broken(this.arms!.hold[c as WeaponClass]) || (c === "throw" && !!this.thrown && this.thrown.left < 1); }
  /** what you have thrown (game/thrown.ts) */
  private readonly thrown: Thrown | null = !this.arms ? null : new Thrown(() => this.arms!.many, (a, b) => this.landed(a, b, 60, this.arms!.cast(), "throw"),
    (n, id, found) => { const w = gearOf(id); this.toolUi(); sfx("rustle"); buzz(10); this.hud.say(found ? `+${n} ${w?.icon ?? ""} ${(w?.name ?? "").toLowerCase()} back in hand` : `${w?.icon ?? ""} You take another from your pack`, 1.2); });
  /** let go of one: at what the ring is on, or at what you are fighting if the ring is nearly on it */
  private hurl(k: number) {
    const A = this.arms!, T = this.thrown!, w = A.hold.throw!, p = this.who, e = this.h.aimFrom?.() ?? p.eye, d = this.h.rayDir([0, 0]), foe = this.foe;
    let far = 40; for (const x of this.extras) far = x.quarry?.mark(e, d, far) ?? far;
    const solid = far >= 40 ? this.h.world.raycast([...e], [...d], 40) : null; if (solid?.t !== undefined) far = Math.max(2.5, solid.t);
    let to = e.map((v, i) => v + d[i]! * far); if (far >= 40 && foe && foe.off < 22 && Math.abs(this.round(foe)) < 0.16) to = [foe.x, p.footY + 0.9, foe.z];
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), from = [p.x + c * 0.28 - s * 0.35, p.footY + 1.5, p.z - s * 0.28 - c * 0.35], speed = A.pace * (0.75 + 0.25 * k);
    T.fire(w.id, from, lob(from, to, speed), speed); this.toolUi(); if (T.left < 1) this.hud.say(`That was the last. Walk up to your ${w.name.toLowerCase()} to pick them up`, 2.4);
  }
  /** something that flew from a to b: did it strike, and what comes of that */
  private landed(a: readonly number[], b: readonly number[], speed: number, shot: Shot & { up?: boolean }, by: "bow" | "throw") {
    for (const x of this.extras) {
      const hit = x.quarry?.struck(a, b, speed, shot); if (!hit) continue;
      if (this.arms) { this.taught(by, hit); this.wearDown(by, hit.practice ? 0.34 : 1); if (shot.up) this.taught("saddle", hit); }
      if (hit.fell) { for (const y of this.extras) y.felled?.(hit.fell, { cls: by, saddle: !!shot.up }, this.pctx); this.contestKill(hit.fell); }
      if (hit.off !== undefined && by === "bow") this.contestRing(hit.off); return true;
    }
    return false;
  }
  /** what there is to fight within `far` (m): what is after you before what is not, what is in front before what is behind */
  private seek(far: number): Foe | null {
    const p = this.who; let best: Foe | null = null, least = Infinity;
    for (const x of this.extras) for (const f of x.quarry?.foes?.(p.x, p.z, far) ?? []) {
      const a = Math.abs(this.round(f)); if (!f.threat && a > 1.3) continue;
      const w = f.off + a * (f.threat ? 0.8 : 2.2) - (f.threat ? 3 : 0); if (w < least) { least = w; best = f; }
    }
    return best;
  }
  /** the way to something (the walker's yaw), and how far round from where you look it is */
  private toward(f: { x: number; z: number }) { return Math.atan2(-(f.x - this.who.x), -(f.z - this.who.z)); }
  private round(f: { x: number; z: number }) { const a = this.toward(f) - this.who.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); }
  stowed() { return !!this.arms && !this.fight.out(this.kit.held, CLASSES.includes(this.kit.held as WeaponClass)); }
  jolt() { return this.fight.jolt; }
  facing(): number | null {
    const F = this.fight; if (!this.arms || this.driver) return null;
    if (F.rolling) return F.rollYaw;
    if (!this.melee() || (this.cutT < 0 && !F.guarding && F.charge === null)) return null;
    if (this.kit.held === "throw" && F.charge !== null) return this.who.yaw;
    const f = this.aimed ?? this.foe; return f && f.off < 7 ? this.toward(f) : this.who.yaw;
  }
  /** the blow under way is at something that has not noticed you */
  private unseen = false;
  private strike(let_go = false) {
    const c = this.melee(), A = this.arms, F = this.fight; if (!c || !A || this.who.held || this.faintT >= 0 || F.rolling) return;
    if (this.strikeT > 0) { F.queued = true; return; }
    const s = A.secs(c), k = let_go ? F.charge ?? 0 : 0;
    if (c === "throw" && let_go) { this.hurl(k); F.loose(); F.queued = false; F.used(); this.aimed = null; this.strikeT = s * 1.1; this.cutT = -1; this.h.swing?.(true); sfx("cast", { rate: 1.2 }); buzz(18); return; } this.inRow = this.restT < s + 0.5 ? this.inRow + 1 : 0; this.restT = 0;
    this.extra = let_go ? F.loose() : null; F.queued = false; F.used(); this.aimed = this.saddled ? null : this.seek(A.blow(c, 0, null, 99).reach + 1.8);
    this.unseen = c === "seax" && this.who.low && !!this.aimed && !this.aimed.threat;
    // (the blow lands where the swing does, 0.45 of the way; one drawn back has some of it behind it already)
    this.strikeT = s * (let_go ? 1.25 : 1); this.cutT = s * 1.5 * (0.45 - (let_go ? 0.02 + 0.2 * k : 0)); this.h.swing?.(this.extra?.heavy); sfx("cast", { rate: (c === "great" ? 0.85 : c === "waraxe" ? 1.1 : c === "seax" ? 1.8 : 1.5) * (this.extra?.heavy ? 0.75 : 1), vol: 0.5 + 0.3 * k }); buzz(8 + 10 * k);
  }
  private fightStep(dt: number, inp: Input) {
    this.strikeT = Math.max(0, this.strikeT - dt); if (this.hitT >= 0 && (this.hitT += dt) > 0.6) this.hitT = -1;
    this.restT += dt; this.sinceBite += dt;
    if (this.news && (this.news.t -= dt) <= 0) { this.hud.say(this.news.text, 4); if (this.news.text.includes("level")) { buzz([20, 40, 20, 40, 60]); sfx("bell"); } this.news = null; }
    const pace = this.saddled?.driverSeat!().speed ?? 0; if (this.arms && Math.abs(pace) > TROT && (this.rode += dt) > 10) { this.rode = 0; const up = this.arms.learn("saddle", 1.5, true); if (up) this.news = { t: 0.1, text: `${SKILLS.saddle.icon} ${SKILLS.saddle.name}: level ${up.level}! ${SKILLS.saddle.adds[up.level]}` }; }
    if (!this.arms) return;
    // what is near, and what your hands are doing about it
    const F = this.fight, p = this.who, c = this.melee(), afoot = !this.driver && !this.seated && !this.ride && !this.sitting && !this.sleeping && this.faintT < 0 && !p.held && this.h.mode() === "walk";
    const free = afoot && !this.stores.carried && !this.carryingAnimal() && !this.gripping && !this.build.on && !this.hud.panelOpen;
    if ((this.seekT -= dt) <= 0) { this.seekT = 0.1; this.foe = this.seek(14); if (this.aimed) this.aimed = this.cutT >= 0 && this.foe ? this.foe : null; }
    const danger = !!this.foe?.threat;
    F.step(dt, { threat: danger, guard: free && !!c && (this.hud.guarding || (F.guardT >= 0 && F.guardT < 0.25)) && this.cutT < 0 });
    if (!F.guarding && this.hud.panelOpen && !danger) F.putAway();
    this.hud.guard(free && !!c && (danger || F.out(c, true))); this.hud.dodge(free && danger && this.foe!.off < 10);
    this.hud.foe(this.foe && this.foe.name !== "post" && (danger || (this.foe.left < 1 && F.idle < 4)) ? this.foe : null, F.open > 0);
    // rolling clear
    const press = inp.jump && !this.jumpWas; this.jumpWas = inp.jump;
    if (free && danger && this.foe!.off < 10) {
      if (press && p.grounded) {
        const st = Math.hypot(inp.fwd, inp.right) > 0.2, way = st ? p.yaw - Math.atan2(inp.right, inp.fwd) : this.toward(this.foe!) + Math.PI / 2; // (no way given: aside)
        if (F.roll(way)) { this.h.drawBack?.(null); this.cutT = -1; p.vel[0] = -Math.sin(way) * ROLL.pace; p.vel[1] = -Math.cos(way) * ROLL.pace; sfx("rustle"); buzz(12); }
      }
      inp.jump = false;
    }
    const go = (yaw: number, k: number) => { const a = yaw - p.yaw; inp.fwd = Math.cos(a) * k; inp.right = -Math.sin(a) * k; };
    if (F.rolling) { go(F.rollYaw, 1); inp.run = true; }
    else if (F.guarding) { inp.run = false; inp.fwd *= 0.5; inp.right *= 0.5; }
    else if (free && this.cutT >= 0 && this.aimed && c) { // (a step in, when it is just out of reach)
      inp.run = false; const gap = this.aimed.off - this.arms.blow(c, 0, null, 99).reach * 0.7; if (gap > 0.1) { go(this.toward(this.aimed), Math.min(1, gap * 2)); inp.run = gap > 0.7; } else { inp.fwd *= 0.4; inp.right *= 0.4; }
    }
    // the button still down after a blow: a heavy one is drawn back, and falls when it is let go
    const can = (free || !!this.saddled) && !!c && !F.guarding && !F.rolling && this.faintT < 0 && !p.held;
    if (can && this.hud.holding === "strike" && this.strikeT <= 0) { F.wind(dt); this.h.drawBack?.(F.charge!); if (!this.saddled) { inp.run = false; inp.fwd *= 0.6; inp.right *= 0.6; } }
    else if (F.charge !== null) { if (can && F.charge > 0.2) this.strike(true); else { F.charge = null; this.h.drawBack?.(null); if (can && c === "throw") this.strike(); } }
    else if (F.queued && this.strikeT <= 0) { F.queued = false; if (can) this.strike(); }
    if (this.cutT < 0 || (this.cutT -= dt) > 0) return;
    this.cutT = -1; const A = this.arms; if (!c || this.faintT >= 0) return;
    const blow = A.blow(c, this.inRow, this.saddled ? pace : null, this.sinceBite), X = this.extra; this.extra = null;
    const turn = this.aimed ? this.toward(this.aimed) : p.yaw; blow.push = Math.max(blow.push ?? 0, X?.push ?? 0.3); if (this.unseen) blow.harm *= A.unseen; if (X) { blow.harm *= X.harm; blow.stun *= X.stun; } blow.harm *= this.coated * (blest("blows") ? BLESS.blows.k : 1);
    if (F.open > 0 && this.foe && this.foe.off < blow.reach) blow.harm *= F.riposte();
    for (const x of this.extras) {
      const hit = x.quarry?.cut?.(p.x, p.z, turn, blow); if (!hit) continue;
      if (this.unseen && !hit.down && !hit.practice) this.hud.say(`🗡️ Unseen: ${A.unseen === 3 ? "three times" : "twice"} the harm`, 1.4); this.unseen = false;
      this.taught(c, hit); this.wearDown(c, (hit.practice ? 0.34 : 1) * (X?.heavy ? 1.5 : 1)); if (hit.fell) for (const y of this.extras) y.felled?.(hit.fell, { cls: c, saddle: !!this.saddled }, this.pctx); if (hit.fell) this.contestKill(hit.fell); buzz(hit.down ? [20, 30, 40] : X?.heavy ? 35 : 18); const stop = X?.heavy ? 0.1 : 0.055; this.h.hitch?.(stop); this.strikeT += stop; F.jolt = Math.max(F.jolt, X?.heavy ? 1 : 0.5); this.seekT = 0; break;
    }
  }
  // ── climbing (farm/climb.ts does it; here: when you may, what it sounds like, and the ring) ──
  private climbSaid = 0; private climbHint = false;
  private climbStep(dt: number) {
    if (!setting.climb) return;
    const p = this.h.player, F = this.fight; this.climbSaid -= dt;
    if (!p.climb) { // (a new walker for each world)
      p.climb = new Climb(p, (x, y, z) => this.h.world.solid(x, y, z));
      p.climbs = (x, y, z) => {
        if (this.h.world.doors.some((d) => !d.open && Math.abs(d.p[1]! - y) < 1 && Math.hypot(d.p[0]! + d.a[0]! * d.w / 2 - x, d.p[2]! + d.a[2]! * d.w / 2 - z) < d.w / 2 + 0.35)) return false; // (you lean on a shut door to open it, not to climb it)
        const no = this.layout.noClimb?.(x, z) ?? null; if (no && this.climbSaid <= 0) { this.climbSaid = 4; this.hud.say(no, 2.2); } return !no; };
      p.climbed = (what) => {
        if (what === "hand") sfx("rustle", { vol: 0.22 });
        else if (what === "slip") { sfx("rustle", { vol: 0.8 }); buzz(60); this.hud.say("Out of breath: you lost your grip", 1.8); }
        else { sfx("rustle", { vol: 0.55 }); buzz(what === "leap" ? 14 : 10); if (what === "hold" && !this.climbHint) { this.climbHint = true; this.hud.say("Climbing: stop on something flat to get your breath back", 3); } }
      };
    }
    const c = p.climb;
    p.canClimb = !this.driver && !this.seated && !this.ride && !this.sitting && !this.sleeping && !this.dancing && !this.fishing.busy && this.faintT < 0 && !this.h.riding() && this.h.mode() === "walk"
      && !this.stores.carried && !this.carryingAnimal() && !this.gripping && !this.build.on && !this.helm.mapMode && this.cutT < 0 && F.charge === null && !F.rolling && !F.guarding;
    this.hud.grip(c.on || c.left < 0.999 ? c : null);
  }
  // ── crouching (medieval/: creeping up on what you hunt) ──
  private crouchAsk = false; private jumpHeld = false; private noticeT = 0;
  /** down with the button, up with it or with a jump; and up by itself for whatever is not done crouched (a blow, a load, a saddle) */
  private sneakStep(dt: number, inp: Input) {
    if (!setting.sneak) return;
    const p = this.h.player, F = this.fight, ask = this.crouchAsk; this.crouchAsk = false;
    const afoot = !this.driver && !this.seated && !this.ride && !this.sitting && !this.sleeping && !this.dancing && !this.fishing.busy && this.faintT < 0 && !p.held && !this.h.riding() && this.h.mode() === "walk";
    const can = afoot && !this.stores.carried && !this.carryingAnimal() && !this.gripping && !this.build.on, busy = this.cutT >= 0 || F.charge !== null || F.rolling || F.guarding;
    if (!inp.jump) this.jumpHeld = false;
    if (p.low) {
      const up = ask || (inp.jump && !this.jumpHeld); if (inp.jump) this.jumpHeld = true;
      if (!afoot || ((up || busy || !can) && p.canStand())) { p.low = false; if (up) sfx("rustle", { vol: 0.4 }); }
      else if (up) this.hud.say("No room to stand up here", 1.4);
    } else if (ask && can && !busy && p.grounded) { p.low = true; sfx("rustle", { vol: 0.5 }); buzz(8); }
    if (this.jumpHeld) inp.jump = false; // (the jump that stood you up is not a jump as well)
    if (p.low) { inp.run = false; inp.fwd *= 0.5; inp.right *= 0.5; }
    p.lowK += ((p.low ? 1 : 0) - p.lowK) * (1 - Math.exp(-dt * 11)); if (!p.low && p.lowK < 0.002) p.lowK = 0;
    this.hud.crouch(can && !this.hud.panelOpen, p.low);
    if ((this.noticeT -= dt) <= 0) { this.noticeT = 0.15; let n: Noticed | null = null; if (p.low && !this.hud.panelOpen) for (const x of this.extras) n ??= x.quarry?.noticed?.() ?? null; this.hud.noticed(n); }
  }
  // ── the bow (medieval/: hunting) ──
  private thumb = false; private aimK = 0; private sinceAim = 9;
  /** no arrows left, and says so */
  private toMendIt() { const w = this.arms?.hold[this.kit.held as WeaponClass]; if (!w) return; if (this.arms!.level("mend") >= 1) this.open({ kind: "bag", tab: "pack", pick: `gear:${w.id}` }); else this.hud.say(`Your ${w.name.toLowerCase()} is broken. A blacksmith can mend it, or teach you how`, 2.8); }
  private noArrows() { if ((this.h.inventory[ARROW] ?? 0) >= 1) return false; this.hud.say("No arrows left. Look for the ones you shot, or get more from the smith", 2.6); return true; }
  readonly bow: Game["bow"] = !toolOf("bow") ? undefined : {
    ready: () => this.devWas || (this.kit.held === "bow" && !(this.arms && this.outOf("bow")) && (this.h.inventory[ARROW] ?? 0) >= 1 && !(this.seated || this.ride || (this.driver && !this.saddled) || this.sitting || this.sleeping || this.dancing || this.fishing.busy || this.stores.carried
      || this.carryingAnimal() || this.gripping || this.build.on || this.faintT >= 0 || this.hud.panelOpen || this.h.player.held)),
    loosed: () => {
      const pace = this.saddled?.driverSeat!().speed ?? null; if (this.arms) { const s = this.arms.shot(pace); this.lastShot = { ...s, harm: s.harm * this.coated * (blest("bow") ? BLESS.bow.k : 1), up: pace !== null }; }
      this.contestShot(); sfx("loose"); buzz(15); if (this.devWas) return;
      const bag = this.h.inventory; bag[ARROW]! -= 1; if (bag[ARROW]! < 1) delete bag[ARROW];
      this.h.showInventory(); this.toolUi(); this.scanT = 0; this.tour.event("arrow");
    },
    mark: (o, d, len) => { let best: number | null = null; for (const x of this.extras) { const e: number | null = x.quarry?.mark(o, d, best ?? len) ?? null; if (e !== null) best = e; } return best; },
    secs: () => (this.arms?.drawSecs(!!this.saddled) ?? 0.9) * (blest("bow") ? BLESS.bow.soon : 1),
    // (on horseback the aim wanders with the horse's stride: slowly from side to side, quicker up and down)
    sway: () => { const H = this.saddled, a = H && this.arms ? this.arms.sway(H.driverSeat!().speed) * (blest("bow") ? BLESS.bow.sway : 1) : 0, t = this.time; return a ? [a * 1.1 * Math.sin(t * 2.7) * (innerHeight / Math.max(1, innerWidth)), a * Math.sin(t * 4.9 + 1)] : [0, 0]; },
    struck: (a, b, speed) => {
      return this.landed(a, b, speed, this.lastShot, "bow");
    },
  };
  private lastShot: Shot & { up?: boolean } = { harm: 1, vital: 1 };
  /** the thumb's button, the mark in the middle of the view, a slower step while it is drawn, and arrows to pick up */
  private bowStep(dt: number, inp: Input) {
    const B = this.h.bow, bag = this.h.inventory, p = this.h.player; if (!B || !this.bow) return;
    const key = `${setting.save}island-bow-1`;
    if (!this.quiver) { // (the first arrows, once in a game: an older save gets them too)
      this.quiver = true;
      try { if (!localStorage.getItem(key)) { give(bag, ARROW, FIRST_ARROWS); this.h.showInventory(); localStorage.setItem(key, "1"); this.save(); } } catch { /* private mode */ }
    }
    const thumb = this.kit.held === "bow" && this.hud.holding === "draw";
    if (thumb !== this.thumb) { this.thumb = thumb; B.draw(thumb); }
    const k = this.kit.held === "bow" && !this.devWas ? B.drawn : 0;
    if (k > 0 && !this.saddled) { inp.run = false; inp.fwd *= 0.5; inp.right *= 0.5; }
    const cast = this.kit.held === "throw" ? this.fight.charge : null; // (something to throw, drawn back)
    this.sinceAim = k > 0 || cast !== null ? 0 : this.kit.held === "bow" && !this.hud.panelOpen ? this.sinceAim + dt : 9; // (it stays there a moment, for the next arrow)
    this.aimK += ((this.sinceAim < 0.9 ? 1 : 0) - this.aimK) * (1 - Math.exp(-dt * 8)); if (this.aimK < 0.005) this.aimK = 0;
    const show = !this.devWas && this.h.mode() === "walk" && this.bow.ready();
    const off = show ? this.bow.sway!() : ([0, 0] as [number, number]);
    this.hud.aim(show ? k : null, show && this.bow.mark(this.h.aimFrom?.() ?? p.eye, this.h.rayDir(off), 60) !== null, off);
    if (cast !== null) this.hud.aim(Math.max(0.05, cast), this.bow.mark(this.h.aimFrom?.() ?? p.eye, this.h.rayDir([0, 0]), 30) !== null, [0, 0]);
    if (this.devWas) return;
    let n = 0;
    const l = B.arrows.list;
    for (let i = l.length - 1; i >= 0; i--) { const a = l[i]!; if (a.stuck && Math.hypot(a.p[0]! - p.x, a.p[2]! - p.z) < 1.5 && Math.abs(a.p[1]! - p.footY - 1) < 1.8) { l.splice(i, 1); n++; } }
    if (n) { B.arrows.dirty = true; give(bag, ARROW, n); this.h.showInventory(); this.toolUi(); sfx("rustle"); buzz(10); this.hud.say(`+${n} ${ICONS[ARROW] ?? ""} ${n > 1 ? "arrows" : "arrow"}`, 1); }
  }
  private quiver = false;
  /** what the tool in hand can do right here, for the action buttons (the same as a tap, for thumbs) */
  /** wheat standing before you and a blade for it in your pack, though something else is in your hand */
  private reapHere(): Action | null {
    const p = this.who, a = this.ahead(), t = this.kit.has("scythe") ? "scythe" : "sickle";
    return setting.pack && this.kit.held !== "sickle" && this.kit.held !== "scythe" && this.kit.has(t) && p.grounded && !p.held && !this.decks.under(p) && this.h.world.fieldNear("wheat", a.x, a.z, 0.5) ? { id: "reap", icon: t === "scythe" ? "🌾" : "🌙", label: "Reap wheat" } : null;
  }
  private toolActions(): Action[] {
    const p = this.who, id = this.kit.held, a = this.ahead(), out: Action[] = [];
    if (id === "can") {
      if (this.atButt(p.x, p.z) && this.kit.water < this.kit.canSize) out.push({ id: "fill", icon: "🪣", label: "Fill the can" });
      else if (this.garden.dryNear(a.x, a.z, this.time)) out.push({ id: "water", icon: "💧", label: this.kit.water ? "Water" : "Can's empty" });
    } else if (id === "trowel") {
      const sp = this.garden.emptyNear(a.x, a.z), seed = this.kit.seedToPlant(this.h.inventory);
      if (sp) out.push({ id: "plant", icon: "🌱", label: seed ? `Plant ${SEEDS.find((x) => x.item === seed)!.crop.toLowerCase()}` : "No seeds" });
      if ((!sp || !seed) && (this.h.inventory.Compost ?? 0) >= 1 && this.garden.hungryNear(a.x, a.z)) out.unshift({ id: "feed", icon: "🪱", label: "Feed compost" });
    } else if (id === "hoe") {
      if (!this.garden.emptyNear(a.x, a.z, 0.6) && !this.garden.ripeNear(a.x, a.z, 0, 0.6) && p.grounded && !p.held) out.push({ id: "dig", icon: "🪏", label: "Dig here" });
    } else if (id === "sickle" || id === "scythe") {
      if (this.garden.ripeAround(a.x, a.z, id === "scythe" ? 2.0 : 1.0).length) out.push({ id: "reap", icon: id === "scythe" ? "🌾" : "🌙", label: "Reap" });
      else if (p.grounded && !p.held && !this.decks.under(p)) out.push({ id: "reap", icon: id === "scythe" ? "🌾" : "🌙", label: this.h.world.fieldNear("wheat", a.x, a.z, 0.8, true) ? "Reap" : "Mow" }); // (the fields' wheat, or the grass and flowers)
    } else if (id === "spade") {
      const t = p.grounded && !p.held ? this.aheadThing(false) : null;
      if (t) out.push({ id: "dig-up", icon: "🌳", label: `Dig up ${("t" in t ? yardOf(t.t.id)!.item.replace(/ sapling| bulbs| seeds/, "") : this.layout.grounds!.nameOf(t.id)).toLowerCase()}` });
      if (this.property && p.grounded && !p.held) out.push({ id: "b-enter", icon: "🔨", label: "Build" });
    } else if (id === "axe") {
      if (p.grounded && !p.held && (this.layout.grounds ? this.aheadThing(true) : setting.pack && this.wildTree())) out.push({ id: "chop", icon: "🪓", label: "Chop" });
    } else if (CLASSES.includes(id as WeaponClass) && this.arms?.broken(this.arms.hold[id as WeaponClass])) {
      if (!p.held) out.push({ id: "mend-held", icon: "🛠️", label: "Broken" });
    } else if (id === "bow") {
      if (!p.held) out.push((this.h.inventory[ARROW] ?? 0) >= 1 ? { id: "draw", icon: "🏹", label: "Draw", hold: true } : { id: "no-arrows", icon: "🏹", label: "No arrows" });
    } else if (CLASSES.includes(id as WeaponClass)) {
      if (!p.held) out.push(this.outOf(id) ? { id: "none-left", icon: this.kit.spec.icon, label: "All thrown" } : { id: "strike", icon: this.kit.spec.icon, label: id === "spear" ? "Thrust" : id === "seax" ? "Stab" : id === "throw" ? `Throw · ${this.thrown!.left}` : "Strike", hold: true });
    } else if (id === "pots") {
      if (this.pots.list.length < POTS) { const f = this.ahead(3.5), d = this.pots.canSet(f.x, f.z); if (d !== null) out.push({ id: "set-pot", icon: POT_ICON, label: `Set a ${POT}` }); }
    }
    return out;
  }

  // ── keeping food (game/pantry.ts) ──
  private keepFood(dt: number) {
    const bag = this.h.inventory, home = this.layout.home, cellar = this.deeds().has("cellar") && !!this.property;
    const on = this.seated ? this.boat : this.decks.under(this.who), well = !!on?.spec.owned && !!classOf(on.spec.id)?.well; // (what you caught lives on in her well)
    const gone = age(bag, this.ages, this.seenBag, dt, (k) => (well && CATCHES.has(k) ? 0 : 1));
    for (const b of this.stores.boxes) {
      b.ages ??= {};
      let seen = this.boxSeen.get(b.id);
      if (!seen) { seen = { ...b.items }; this.boxSeen.set(b.id, seen); }
      const inCellar = cellar && (b.kind === "store" || (!!home && Math.hypot(b.x - home.x, b.z - home.z) < 10));
      if (Object.keys(b.items).some((k) => keepsOf(k))) if (age(b.items, b.ages, seen, dt, (k) => boxRate(b.kind, b.items, k, inCellar)).length) this.stores.touch();
    }
    this.network.keep(dt);
    if (gone.length) {
      this.h.showInventory(); this.refreshPanel();
      const k = gone[0]!;
      if (this.time - (this.spoilSaid[k] ?? -1e9) > 90) {
        this.spoilSaid[k] = this.time;
        this.hud.say(`🤢 ${iconOf(k) ?? ""} ${label(k)} went off: ${keepTip(k)}. Put it on the 🪱 compost heap at home`, 4);
      }
    }
  }
  /** move all of k (or `most` of it) between your bag and a box, taking its age along */
  private moveFood(b: Box, k: string, toBox: boolean, most = Infinity) {
    const bag = this.h.inventory, n = Math.min(most, toBox ? Math.min(Math.floor(bag[k] ?? 0), this.stores.room(b)) : (b.items[k] ?? 0));
    b.ages ??= {};
    const B = { items: bag, ages: this.ages }, X = { items: b.items, ages: b.ages };
    carryAge(k, n, toBox ? B : X, toBox ? X : B);
    const moved = toBox ? this.stores.store(b, bag, k, n) : this.stores.take(b, bag, k, n);
    this.seenBag[k] = bag[k] ?? 0;
    const seen = this.boxSeen.get(b.id); if (seen) seen[k] = b.items[k] ?? 0;
    if (this.panel?.kind === "box") this.panel.aboard?.cargoChanged(); // (its heap shows what is left)
    return moved;
  }

  // ── panels ──
  private open(p: CozyGame["panel"]) {
    if (p?.kind === "saves" && saves.visit.on) { this.hud.say("You're on a friend's island: leave the online game (☰ ▸ 🌐 Play online) to save or load your own", 3); return; }
    if ((p?.kind === "market" || p?.kind === "boathouse") && this.panel?.kind !== p.kind) sfx("bell");
    if (this.panel?.kind === "talk" && (p?.kind !== "talk" || p.who.id !== this.panel.who.id || p.by !== this.panel.by)) this.letGo();
    this.panel = p; this.refreshPanel();
  }

  // ── talking with people (talk.ts): the tellers and every islander ──
  private talkers() { return this.extras.filter((x): x is typeof x & TalkInteraction => typeof (x as Partial<TalkInteraction>).talkerNear === "function"); }
  /** the nearest person to talk to, within reach */
  private talkerNear(reach = 2.2) {
    const p = this.who; let best: { t: Talker; by: TalkInteraction } | null = null, bd = Infinity;
    for (const by of this.talkers()) { const t = by.talkerNear(p.x, p.z, reach); if (t) { const d = Math.hypot(t.x - p.x, t.z - p.z) - (t.host ? HOST_NEARER : 0); if (d < bd) { bd = d; best = { t, by }; } } }
    return best;
  }
  /** somebody by name, wherever they are */
  private named(name: string): { t: Talker; by: TalkInteraction } | null { for (const by of this.talkers()) { const t = by.named?.(name); if (t) return { t, by }; } return null; }
  /** what somebody says, with what anything going on adds to it (quests.ts) */
  private says(who: Talker) { return this.extras.reduce((t, x) => x.speak?.(who.name, t, this.pctx) ?? t, who.talk(this.talkCtx())); }
  /** the arrow at the top of the screen, to where you are bound */
  private guideT = 0; private guiding: Guide | null = null;
  private guideStep(dt: number) {
    if ((this.guideT -= dt) > 0) return; this.guideT = 0.1;
    let g: Guide | null = null; if (!this.tour.on && !this.build.on && !this.sleeping) for (const x of this.extras) if ((g = x.guide?.(this.pctx) ?? null)) break;
    const p = this.h.player;
    this.toMark = false; if (this.ways) g = this.wayStep(g);
    this.guiding = g; if (!g) { this.hud.guide(null); return; }
    const dx = (g.to?.x ?? 0) - p.x, dz = (g.to?.z ?? 0) - p.z, s = Math.sin(p.yaw), c = Math.cos(p.yaw), d = Math.hypot(dx, dz);
    this.hud.guide({ icon: g.icon, text: g.text, turn: g.to && d >= 4 ? Math.atan2(dx * c - dz * s, -dx * s - dz * c) : null, far: !g.to ? "" : d < 4 ? "here" : farText(d), left: g.left });
  }
  // ── finding your way (wayfind.ts): the compass on foot, and the mark on the map ──
  private ways: Wayfinder | null = null;
  /** the line at the top of the screen leads to your mark on the map */
  private toMark = false;
  /** what the compass has to show, a few times a second; with no quest to follow, the mark on the map is what guides you */
  private wayStep(quest: Guide | null): Guide | null {
    const [x, z] = this.seaPos(), out: Way[] = [], at = (kind: Way["kind"], name: string, to: { x: number; z: number }, more?: Partial<Way>) => out.push({ kind, name, to: bearing(to.x - x, to.z - z), d: Math.hypot(to.x - x, to.z - z), ...more });
    let m = this.seated ? null : mapMark(); const near = m ? Math.hypot(m.x - x, m.z - z) : 0;
    if (m && near < (m.place ? 22 : 6) && !this.helm.mapMode) { this.hud.say(m.place ? `📍 Here you are: ${m.place}` : "📍 You're at your mark", 3); buzz(12); clearMark(); m = null; }
    for (const q of seaChart()?.places ?? []) { const to = { x: q.at[0], z: q.at[1] }; if (m?.place !== q.name && Math.hypot(to.x - x, to.z - z) > 60) at(q.castle ? "castle" : q.wood ? "wood" : q.crag ? "crag" : "town", q.name, to); }
    for (const f of this.friends) at("friend", f.name, f, { color: SEATS[f.seat]?.main });
    if (m) at("mark", m.place ?? "Your mark", m, { told: !quest });
    if (quest?.to && Math.hypot(quest.to.x - x, quest.to.z - z) >= 4) at("quest", quest.text, quest.to, { told: true });
    for (const e of this.extras) for (const f of e.quarry?.foes?.(x, z, 45) ?? []) if (f.threat) at("threat", f.name[0]!.toUpperCase() + f.name.slice(1), f, { icon: f.icon });
    this.ways!.find(out);
    if (quest || !m || this.tour.on || this.build.on || this.sleeping) return quest;
    this.toMark = true; return { icon: "📍", text: m.place ?? "Your mark", to: m };
  }
  /** what was said lately, for whoever missed it */
  private heard() {
    this.pctx.panel("💬 Recent messages", () => this.hud.heard.length ? this.hud.heard.map((l) => { const m = Math.floor((performance.now() - l.at) / 60000); return { icon: "💬", name: l.text, sub: m < 1 ? "just now" : `${m} min ago`, btn: "", ok: false, go: () => {} }; }) : [{ icon: "💬", name: "Nothing yet", sub: "What the game tells you is kept here for a while", btn: "", ok: false, go: () => {} }], false);
  }
  /** where an island's jobs are given out and handed in: its notice board, its stall, and its fair */
  private jobsAt = false;
  private atBoard() {
    const p = this.who, f = this.fairSpot(), fh = f && this.festNow();
    return this.desk.near(p.x, p.z) || this.atStall() || (!!fh && Math.hypot(f.x - p.x, f.z - p.z) < f.r + (f.gap ?? 3.4) + 4);
  }
  /** the market you trade at: this island's, or the nearest town's in a land with more than one */
  private get mart(): { isle: string; market: Market | null } {
    const l = this.layout, p = this.who, main = { isle: l.isle ?? "porto", market: l.market ?? null };
    return l.towns && l.market ? marketsOf(l).reduce((a, b) => (Math.hypot(b.market.x - p.x, b.market.z - p.z) < Math.hypot(a.market.x - p.x, a.market.z - p.z) ? b : a)) : main;
  }
  /** at the market stall */
  private atStall() { const m = this.mart.market, p = this.who; return !!m && Math.hypot(m.x - p.x, m.z - p.z) < 3.6; }
  private talkCtx(): TalkCtx {
    const h = this.holdings(), n = nextStep(h);
    return { ...this.mart, coins: this.coins, next: n ? { icon: n.icon, name: n.name, cost: costNow(n, h) } : null, bag: this.h.inventory, day: this.wx.hour / 24, dayN: Math.floor(this.wx.day), served: (id) => this.served[id] === Math.floor(this.wx.day), soon: this.soonText(), sea: seaTalk(this.seaNow, this.rod), fest: this.festTalk() };
  }
  private talkTo(who: Talker, by: TalkInteraction) {
    const talk = this.says(who);
    this.fishing.stop();
    this.open({ kind: "talk", who, by, talk, node: talk.start });
    const p = this.who;
    by.listen(who.id, { x: p.x, z: p.z });
    p.yaw = Math.atan2(p.x - who.x, p.z - who.z); p.pitch = -0.12; // (and you turn to them: the camera looks along −z at yaw 0)
    buzz(10); this.tour.event("talk");
  }
  /** hand a customer what they asked for (once a day each) */
  private deliver(o: Order, t: Extract<NonNullable<CozyGame["panel"]>, { kind: "talk" }>) {
    const bag = this.h.inventory, day = Math.floor(this.wx.day);
    if ((bag[o.item] ?? 0) < o.n || this.served[o.id] === day) { this.open(null); return; }
    bag[o.item]! -= o.n; if (bag[o.item]! < 1) delete bag[o.item];
    this.served[o.id] = day; this.h.showInventory(); this.pay(o.pay); buzz([10, 30, 10]); this.tour.event("sell"); this.tellDo("served", this.who.x, this.who.z, { id: o.id, v: day });
    this.hud.say(`+${o.pay} 🪙`, 1.4);
    const talk = this.says(t.who);
    this.open({ ...t, talk, node: talk.start });
  }
  /** they go back to work */
  private letGo() { const t = this.panel?.kind === "talk" ? this.panel : null; if (t) t.by.listen(t.who.id, null); }
  private talkPanel(t: Extract<NonNullable<CozyGame["panel"]>, { kind: "talk" }>) {
    const node = t.talk.nodes[t.node] ?? t.talk.nodes[t.talk.start]!;
    const answers = node.choices.map((c) => ({
      label: c.label,
      go: () => {
        buzz(8); c.go?.();
        if (c.next) { this.open({ ...t, node: c.next }); return; }
        if (c.act === "sell") this.open({ kind: "market", tab: "sell" });
        else if (c.act === "goods") this.open({ kind: "market", tab: "goods" });
        else if (c.act === "shop") this.open({ kind: "market", tab: "shop" });
        else if (c.act === "upgrades") this.open({ kind: "market", tab: "up" });
        else if (c.act === "path") this.open({ kind: "path" });
        else if (c.act === "jobs") this.open(this.panel?.kind === "talk" && this.atStall() ? { kind: "market", tab: "jobs" } : { kind: "jobs" });
        else if (c.act === "prices") this.open({ kind: "prices" });
        else if (c.act === "ferry") this.open({ kind: "ferry" });
        else if (c.act === "enter") this.enterContest();
        else if (c.act === "standings") this.open({ kind: "standings" });
        else if (c.act === "fair-shop") this.open({ kind: "fair" });
        else if (c.act === "deliver" && c.order) this.deliver(c.order, t);
        else if (c.act === "dance") { this.open(null); this.startDance(); }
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
    if (p.kind === "place") { // (a press does its thing and shows the rows as they are now, unless it closed the panel)
      this.hud.panel(p.title, p.rows().map((r) => ({ ...r, go: () => { r.go(); if (this.panel === p) this.refreshPanel(); } }))); return;
    }
    if (p.kind === "market") { this.marketPanel(p.tab); return; }
    if (p.kind === "sky") { this.skyPanel(); this.tour.event("sky"); return; }
    if (p.kind === "calendar") { this.calendarPanel(); this.tour.event("calendar"); return; }
    if (p.kind === "book") { this.bookPanel(); this.tour.event("book"); return; }
    if (p.kind === "talk") { this.talkPanel(p); return; }
    if (p.kind === "decor") { this.decorPanel(); return; }
    if (p.kind === "pick") { this.pickPanel(p.slot); return; }
    if (p.kind === "collection") { this.collectionPanel(); return; }
    if (p.kind === "fair") { this.fairPanel(); return; }
    if (p.kind === "standings") { this.standingsPanel(); return; }
    if (p.kind === "saves") { this.savesPanel(p.tab); return; }
    if (p.kind === "cargo") { this.cargoPanel(p.boat); return; }
    if (p.kind === "well") { this.stowPanel([this.wellHold(p.boat)]); return; }
    if (p.kind === "wright") { this.wrightPanel(p); return; }
    if (p.kind === "boats") { const H = this.layout.harbours, h = H && this.harbourHere(); this.hud.panel(`${H ? (h ? `⚓ ${h.name}` : "⛵ Your boats") : "⛵ Boats & dock"} · 🪙 ${Math.floor(this.coins)}`, H ? this.harbourRows() : this.boatRows()); return; }
    if (p.kind === "boathouse") { this.hud.panel("🛎 Boathouse", this.boathouseRows()); return; }
    if (p.kind === "jobs") { this.jobsAt = this.atBoard(); this.hud.panel(`${JOBS} · 🪙 ${Math.floor(this.coins)}`, this.desk.rows(this.jobsAt)); return; }
    if (p.kind === "depot") { this.depotPanel(p.tab); return; }
    if (p.kind === "prices") { this.hud.panel(setting.lake ? "📈 What each market pays more for" : "📈 What each island pays more for", this.desk.priceRows()); return; }
    if (p.kind === "ferry") { this.hud.panel(`⛴ The ferry · 🪙 ${Math.floor(this.coins)}`, this.ferryRows()); return; }
    if (p.kind === "roads" || (p.kind === "path" && setting.roads)) { this.roadsPanel(p.kind === "roads" ? p.id : null); this.tour.event("path"); return; }
    if (p.kind === "path") { this.hud.path("🏝 Island upgrades", this.pathView()); this.tour.event("path"); return; }
    if (setting.pack && p.kind === "bag") { this.packPanel(p.tab ?? "pack", p.pick, p.hold); return; }
    if (setting.survival && p.kind === "box" && !p.put && p.box.kind === "barrel" && (p.box.items[WATER] || (!count(p.box) && this.freshHere()))) { this.barrelPanel(p.box, p.aboard); return; }
    if (setting.pack && p.kind === "box") { this.stowPanel([this.boxHold(p.box)], undefined); return; }
    if (p.kind === "box" && p.box.kind === "store") { this.storePanel(p.box, !!p.put); return; }
    if (p.kind === "box") {
      const b = p.box, H = HOLDS[b.kind], rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] = [];
      const cellar = this.deeds().has("cellar") && !!this.layout.home && !!this.property && Math.hypot(b.x - this.layout.home.x, b.z - this.layout.home.z) < 10;
      for (const [k, n] of Object.entries(b.items)) rows.push({
        icon: this.iconFor(k), name: `${label(k)} × ${n}`, sub: `In here · ${freshness(k, b.ages?.[k], boxRate(b.kind, b.items, k, cellar))}`, btn: "Take",
        ok: true, go: () => { this.moveFood(b, k, false); this.h.showInventory(); buzz(10); this.refreshPanel(); },
      });
      for (const k of [...H.takes, ...Object.keys(bag).filter((d) => (dishOf(d) || isParcel(d)) && takes(b.kind, d))]) if ((bag[k] ?? 0) >= 1) rows.push({
        icon: this.iconFor(k), name: `${label(k)} × ${Math.floor(bag[k]!)}`, sub: `In your bag${keepsOf(k) ? ` · keeps ${b.kind === "barrel" && k !== "Salt" ? ((b.items.Salt ?? 0) ? "for good with salt" : "2× longer, for good with salt") : "3× longer"} in here` : ""}`, btn: "Put in",
        ok: this.stores.room(b) > 0, go: () => { if (this.moveFood(b, k, true)) { this.tour.event("store"); buzz(10); } this.h.showInventory(); this.refreshPanel(); },
      });
      if (!rows.length) rows.push({ icon: H.icon, name: "Empty", sub: `${H.name}s hold ${H.takes.join(", ").toLowerCase()}`, btn: "", ok: false, go: () => {} });
      this.hud.panel(`${H.icon} ${H.name} · ${count(b)}/${H.cap}`, rows);
      return;
    }
    if (p.kind === "bag") {
      const rows = Object.entries(bag).filter(([, n]) => n >= 1).map(([k, n]) => ({
        icon: this.iconFor(k), name: `${label(k)} × ${Math.floor(n)}`,
        sub: [this.foodText(k), keepsOf(k) ? freshness(k, this.ages[k]) : "", useOf(k)].filter(Boolean).join(" · "),
        btn: fillOf(k) ? "Eat" : k === SPOILED && this.property ? "Compost" : "", ok: k === SPOILED || this.wants(k), go: () => (k === SPOILED ? this.toHeap() : this.eat(k)),
      }));
      this.hud.panel(`🎒 Bag · hunger ${Math.round(this.hunger)}%`, rows);
      return;
    }
    const s = p.spot, busy = this.kitchen.jobs.find((j) => j.spot === s), have = this.larder(s);
    const chips = (r: Recipe) => Object.entries(r.needs).map(([k, n]) => `<span class="${(have[k] ?? 0) >= n ? "" : "no"}">${this.h.icons[k] ?? ""} ${k} ${Math.floor(have[k] ?? 0)}/${n}</span>`).join("");
    if (s.at === "compost") { this.heapPanel(s, busy, chips); return; }
    // (jars and dried food go in for whatever fresh is short)
    const rows = this.kitchen.recipes(s.at).map((r0) => withKept(r0, have)).map((r) => ({
      icon: ICONS[r.out] ?? "", name: r.out + (busy?.r.out === r.out ? ` · ${Math.ceil(r.secs - busy.t)}s` : ""), sub: chips(r),
      btn: STATION_VERB[s.at], ok: !busy && has(have, r.needs),
      go: () => { this.startCooking(r, s); this.refreshPanel(); },
    }));
    // the pot and the oven cook anything (game/cook.ts): the recipes, or a mix of your own
    const title = `${s.camp ? "🔥 Campfire" : STATION_NAME[s.at]}${busy ? " · busy" : have !== this.h.inventory ? " · bag + 🧺 stores" : ""}`;
    if (!cooksAnything(s.at)) { this.hud.panel(title, rows); return; }
    const tabs = [
      { label: "📖 Recipes", on: !p.mix, go: () => this.open({ kind: "cook", spot: s }) },
      { label: "🥣 Mix your own", on: !!p.mix, go: () => this.open({ kind: "cook", spot: s, mix: p.mix ?? {} }) },
    ];
    if (!p.mix) { this.hud.panel(title, rows, tabs); return; }
    // (the bag may have changed under it: food goes off, friends share it)
    const mix: Mix = {}; for (const [k, n] of Object.entries(p.mix)) { const m = Math.min(n, Math.floor(have[k] ?? 0)); if (m >= 1) mix[k] = m; }
    const set = (m: Mix) => () => { buzz(8); this.open({ kind: "cook", spot: s, mix: m }); };
    const r = cookMix(mix, s.at), any = Object.keys(mix).length > 0, foods = Object.keys(have).filter((k) => have[k]! >= 1 && cookable(k));
    this.hud.mix(title, tabs, {
      icon: r ? iconOf(r.out) ?? "🍲" : "🥣", name: r ? label(r.out) : any ? "That's cooked already" : "Put anything in",
      sub: r ? [`Fills ${fillOf(r.out)}%`, `sells for ${priceOf(r.out)} 🪙`, `${r.secs}s`].join(" · ") : any ? "Add something else to it" : "Tap what you have below: one thing, or any mix",
      btn: busy ? `${Math.ceil(busy.r.secs - busy.t)}s` : STATION_VERB[s.at], ok: !!r && !busy,
      cook: () => { if (r && this.startCooking(r, s)) { this.tour.event("cook:mix"); this.open({ kind: "cook", spot: s, mix: {} }); } else this.refreshPanel(); },
      all: set({ ...Object.fromEntries(foods.map((k) => [k, 1])), ...mix }), clear: set({}),
      items: foods.map((k) => ({ icon: this.iconFor(k), name: label(k), have: Math.floor(have[k]!), n: mix[k] ?? 0, add: set({ ...mix, [k]: (mix[k] ?? 0) + 1 }), less: set({ ...mix, [k]: (mix[k] ?? 0) - 1 }) })),
    });
  }
  // ── the backpack (game/pack.ts) and what stands near it, for a land that has one ──
  private packSlots() { return packOf((id) => this.deeds().has(id)).slots + this.friends.length * FRIEND_SLOTS; }
  private heavySaid = false;
  /** more than it holds: slower, and no running */
  private packStep(inp: Input) {
    const over = slotsUsed(this.h.inventory) - this.packSlots();
    if (over <= 0) { this.heavySaid = false; return; }
    if (!this.heavySaid && !this.hud.panelOpen) { this.heavySaid = true; this.hud.say(`🎒 Too heavy to run: ${over} slot${over > 1 ? "s" : ""} too many. Put something in a chest, a crate or your cart`, 4); }
    if (this.seated || this.driver) return;
    const k = burden(over); inp.run = false; inp.fwd *= k; inp.right *= k;
  }
  /** the first time an older save, whose bag had no end, is opened with a backpack: what doesn't fit waits in the chest by your door */
  private firstPack() {
    if (!setting.pack || saves.visit.on) return;
    try { if (JSON.parse(localStorage.getItem(SAVE) ?? "null")?.packed) return; } catch { return; }
    const bag = this.h.inventory, home = this.layout.home, chest = this.stores.boxes.filter((b) => b.kind === "chest").sort((a, b) => (home ? Math.hypot(a.x - home.x, a.z - home.z) - Math.hypot(b.x - home.x, b.z - home.z) : 0))[0];
    if (!chest) return;
    const extra = overflow(bag, this.packSlots(), (k) => (this.isTool(k) ? 5 : fillOf(k) >= 14 ? 4 : fillOf(k) ? 3 : yardFor(k) ? 1 : 2)), n = Object.keys(extra).length;
    let to = chest, i = 0;
    for (const [k, m] of Object.entries(extra)) for (let left = m; left > 0;) { // (a full chest gets another beside it, in twos: all of it is kept)
      if (this.stores.room(to) < 1) { i++; to = this.stores.add({ kind: "chest", items: {}, x: chest.x - 0.8 * Math.floor(i / 2), y: chest.y + (i % 2) * BOX_SIZE.chest.h, z: chest.z, yaw: chest.yaw }); }
      const q = Math.min(left, this.stores.room(to)), ages = (to.ages ??= {}); left -= q;
      carryAge(k, q, { items: bag, ages: this.ages }, { items: to.items, ages });
      to.items[k] = (to.items[k] ?? 0) + q; bag[k]! -= q; if (bag[k]! < 1e-6) delete bag[k];
    }
    if (!n) return;
    this.stores.touch(); this.h.showInventory();
    this.news = { t: 5, text: `🎒 You have a backpack now. What didn't fit is in the 🧰 chest${i ? "s" : ""} by your front door` };
  }
  /** a tool in your hand, without a word */
  private inHand(t: ToolId) { if (this.kit.held !== t) { this.kit.hold(t); this.handsMoved(); this.h.setTool?.(this.kit.spec.kind); this.toolUi(); } }
  private isTool(k: string) { return Object.values(BENCH).some((b) => b.tools.includes(k)); }
  /** after things moved between the pack and somewhere else */
  private shifted(k: string, n: number) { this.seenBag[k] = this.h.inventory[k] ?? 0; if (n) { this.tour.event("store"); buzz(10); sfx("rustle", { vol: 0.5 }); } this.h.showInventory(); this.toolUi(); return n; }
  private boxHold(b: Box): Hold {
    const H = HOLDS[b.kind], cellar = this.deeds().has("cellar"), store = b.kind === "store";
    return { id: `box:${b.id}`, name: store ? this.storeHere() ?? "Stores" : H.name, icon: H.icon, n: count(b), cap: this.stores.cap(b), items: b.items, ages: b.ages,
      no: (k) => (b.items[WATER] ? "It's full of water" : !takes(b.kind, k) ? `${H.name}s don't take ${label(k).toLowerCase()}: a chest takes anything` : this.stores.room(b) < 1 ? "It's full" : null),
      state: b.kind === "barrel" ? () => { const s = kegSalt(b.items); return !s.need ? "" : s.short ? `add ${s.short} salt to keep it for good` : "salted: keeps for good"; } : undefined,
      put: (k, n) => this.shifted(k, this.moveFood(b, k, true, n)), take: (k, n) => this.shifted(k, this.moveFood(b, k, false, Math.min(n, b.items[k] ?? 0))),
      tip: b.kind === "barrel" ? `Fish${setting.pack ? " and raw meat keep" : " keeps"} twice as long in here, and for good with 1 salt for every ${PER_SALT_KEG}${setting.survival ? ". Empty, it can be filled with water at a well, a river or the lake" : ""}` : b.kind === "jar" ? "For olive oil" : `Food keeps ${store && cellar ? 12 : 3} times as long in here${store ? ", and your kitchen cooks straight from it" : ""}` };
  }
  /** everything near you that takes things out of the pack: carts first, then the home stores, a storehouse, chests and crates */
  private holds(): Hold[] {
    const p = this.who, out: Hold[] = [], bag = this.h.inventory, mine = { items: bag, ages: this.ages };
    // (a cart or wagon you stand by; a boat of yours you are aboard, or that lies still beside you)
    const boats = this.boats.filter((b) => b.spec.owned && b.afloat && b.carries && ((this.seated && this.boat === b) || this.decks.under(p) === b || (Math.abs(b.speed) < 0.6 && Math.hypot(b.x - p.x, b.z - p.z) < b.LH + 3)));
    const near = [...boats.map((b) => ({ id: `boat:${b.spec.id}`, w: this.wareOf(b) })), ...this.extras.flatMap((x) => (x.wares && Math.hypot(x.wares.x - p.x, x.wares.z - p.z) <= 5 ? [{ id: `cart:${x.net?.id ?? x.wares.name}`, w: x.wares }] : []))];
    for (const { id, w } of near) {
      const items: Record<string, number> = {}, load = w.load.filter((b) => !b.tag && !b.items[WATER]); let cap = (w.holds - w.load.length) * HOLDS.crate.cap;
      for (const b of load) { cap += HOLDS[b.kind as Box["kind"]]?.cap ?? 0; for (const [k, n] of Object.entries(b.items)) items[k] = (items[k] ?? 0) + n; }
      const n = Object.values(items).reduce((a, m) => a + m, 0);
      out.push({ id, name: w.name, icon: w.icon, n, cap, items, no: (k) => (w.roomFor(k) < 1 ? (n >= cap ? "It's fully loaded" : `Only a chest on it would take ${label(k).toLowerCase()}`) : null),
        put: (k, m) => this.shifted(k, w.pack(k, m, mine)), take: (k, m) => this.shifted(k, w.unpack(k, m, mine)), tip: `${w.load.length} of ${w.holds} crates on it. Goods in crates sell for more at a market` });
    }
    for (const b of boats) if (b.well) out.push(this.wellHold(b));
    const st = this.stores.home; if (st && this.storeHere()) out.push(this.boxHold(st));
    if (this.atDepot() && this.ownsDepot()) {
      const { isle } = this.mart, g = this.network.at(isle), d = DEEDS.find((x) => x.id === depotId(isle))!;
      out.push({ id: "depot", name: d.name, icon: d.icon, n: this.network.count(isle), cap: DEPOT_ROOM, items: g.items, ages: g.ages, no: (k) => (!priceOf(k) || isParcel(k) ? "Only goods you can sell are kept here" : this.network.room(isle) < 1 ? "It's full" : null),
        put: (k, n) => { const m = this.depotMove(k, Math.min(n, Math.floor(bag[k] ?? 0)), this.ages[k] ?? 0); if (m) { bag[k]! -= m; if (bag[k]! < 1e-6) delete bag[k]; } return this.shifted(k, m); },
        take: (k, n) => { const had = Math.floor(bag[k] ?? 0), a = g.ages[k] ?? 0, m = this.depotMove(k, -Math.min(n, g.items[k] ?? 0)); if (m && keepsOf(k)) this.ages[k] = ((this.ages[k] ?? 0) * had + a * m) / (had + m); give(bag, k, m); return this.shifted(k, m); },
        tip: `Fresh food keeps ${COOL} times as long in here` });
    }
    const by = this.stores.boxes.filter((b) => b !== this.stores.carried && b.kind !== "store" && !b.tag && !b.items[WATER] && Math.hypot(b.x - p.x, b.z - p.z) < 3 && Math.abs(b.y - p.footY) < 1.8);
    return [...out, ...by.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 6).map((b) => this.boxHold(b))];
  }
  private packTabs(on: PackTab) {
    return ([["pack", "Pack"], ["worn", "Worn"], ["stow", "Storage"], ["make", "Make"]] as const).filter(([t]) => t !== "worn" || this.arms).map(([t, l]) => ({ label: l, on: t === on, go: () => this.open({ kind: "bag", tab: t }) }));
  }
  /** the pack's own part of a screen: its slots in order (food, goods, tools), the empty ones, and what is over */
  private packPart(tile: (k: string) => { on?: boolean; dim?: boolean; go: () => void }) {
    const bag = this.h.inventory, used = slotsUsed(bag), all = this.packSlots(), over = used - all, rank = (k: string) => (fillOf(k) >= 14 ? 0 : fillOf(k) || k === SPOILED ? 1 : this.isTool(k) ? 4 : yardFor(k) ? 3 : 2);
    const l = stacks(bag, (k) => !inPouch(k)).map((s, i) => ({ ...s, i })).sort((a, b) => rank(a.k) - rank(b.k) || a.i - b.i);
    return { title: packOf((id) => this.deeds().has(id)).name, note: over > 0 ? `${used} of ${all} slots: too heavy to run` : `${used} of ${all} slots`, share: used / all, over: over > 0, blanks: Math.max(0, all - used), tiles: l.map((s) => ({ icon: this.iconFor(s.k), name: label(s.k), n: s.n, ...tile(s.k) })) };
  }
  private packPanel(tab: PackTab, pick?: string, hold?: string) {
    const bag = this.h.inventory, title = `🎒 ${tab === "pack" ? `Hunger ${Math.round(this.hunger)}%` : tab === "worn" ? "In your hands and worn" : tab === "stow" ? "Put away and take out" : "Make things"}`, tabs = this.packTabs(tab);
    if (tab === "stow") { this.stowPanel(this.holds(), hold); return; }
    if (tab === "make") {
      const head = (icon: string, name: string, sub: string) => ({ icon, name, sub, btn: "", ok: false, go: () => {} }), redo = (r: PlaceRow) => ({ ...r, go: () => { r.go(); if (this.panel?.kind === "bag") this.refreshPanel(); } });
      const plans = planRows(this.pctx);
      this.hud.panel(title, [head(BENCH.hand.icon, "By hand, anywhere", "Wood from trees, flint and ore from the rocks in the hills, hides from hunting, reeds and herbs from the wild"), ...makeRows(this.pctx, "hand").map(redo), ...(plans.length ? [head("⚒️", "At a craftsman's bench", "The smithy and the carpenter's in town. Bring what it takes"), ...plans] : [])], tabs);
      this.tour.event("making"); return;
    }
    if (tab === "worn") {
      const A = this.arms!, H = this.kit.hands!, hand = (s: Side, name: string) => { const x = H.now[s], n = x ? this.nameOf(x) : null; return { icon: n?.icon ?? "✋", name: `${name}: ${n?.name ?? "empty"}`, sub: H.both ? "It takes both hands" : x === "shield" ? A.told(A.wear.shield ?? A.shield!) : x ? "Hangs on you, ready to use" : "Take a tool or a weapon from the pack", btn: "Change", ok: true, go: () => { this.open(null); this.showTray(true, s); } }; };
      const rows = [...A.list().filter((g) => !isWeapon(g) && g.slot !== "shield")].sort((a, b) => (A.using(b) ? 1 : 0) - (A.using(a) ? 1 : 0)).map((g) => { const on = A.using(g); return { icon: g.icon, name: g.name, sub: `${on ? "✓ Worn · " : ""}${A.told(g)}`, btn: on ? "Take off" : "Put on", ok: true, go: () => { A.use(g); this.armKit(); buzz(10); sfx("rustle"); this.refreshPanel(); } }; });
      const have = packOf((id) => this.deeds().has(id)), next = PACKS[PACKS.indexOf(have) + 1];
      this.hud.panel(title, [hand("right", "Right hand"), ...(H.both ? [] : [hand("left", "Left hand")]), { icon: "🎒", name: have.name, sub: `${have.slots} slots${next ? `. A ${next.name.toLowerCase()} has ${next.slots}: you can make one` : ""}`, btn: next ? "See how" : "", ok: true, go: () => this.open({ kind: "bag", tab: "make" }) }, ...rows, ...this.runeRows(), { icon: "🏇", name: "Skills and your horse", sub: "What you have learnt, and a whistle", btn: "Open", ok: true, go: () => this.armsPanel() }], tabs);
      return;
    }
    const show = (k?: string) => this.open({ kind: "bag", tab: "pack", pick: k }), k = pick && (bag[pick] ?? 0) >= 1 ? pick : undefined, pouch = stacks(bag, inPouch), tile = (e: string) => ({ on: e === k, go: () => { buzz(6); show(e === k ? undefined : e); } });
    const btns: { label: string; ok?: boolean; go: () => void }[] = [];
    if (k) {
      if (k === SPOILED) { if (this.property) btns.push({ label: "Compost", go: () => this.toHeap() }); } else if (fillOf(k)) btns.push({ label: "Eat", ok: this.wants(k), go: () => this.eat(k) });
      else if (setting.survival && healsOf(k)) btns.push({ label: "Use", ok: this.hearts < WHOLE, go: () => this.eat(k) });
      for (const f of k === "Salt" ? Object.keys(SALTS).filter((s) => (bag[s] ?? 0) >= 1) : SALTS[k] ? [k] : []) btns.push({ label: k === "Salt" ? `Salt the ${label(f).toLowerCase()}` : "🧂 Salt it", ok: !!saltDown(f, bag[f]!, bag.Salt ?? 0)!.done, go: () => { const s = this.saltFood(f); show(s && k !== "Salt" && (bag[f] ?? 0) < 1 ? SALTS[f]!.out : k); } });
      if (COATS[k]) btns.push({ label: "Smear it on", ok: this.coated === 1, go: () => { this.smear(k); } });
      if (k === JUG) { const src = this.freshHere(), butt = this.waterBy(); if (src || butt) btns.push({ label: "Fill", ok: this.vit.skin < this.drinks, go: () => { if (src) this.press("drink"); else this.dip(butt); show(k); } }); btns.push({ label: "Drink", ok: this.vit.skin > 0 && this.vit.water < 95, go: () => { this.sip(); show(k); } }); }
      if (SEEDS.some((s) => s.item === k)) btns.push({ label: "Plant these", go: () => { this.kit.seed = k; this.open(null); this.holdTool("trowel"); } });
      for (const h of this.holds().filter((o) => !o.no(k)).slice(0, 2)) btns.push({ label: `Put in ${h.icon} ${h.name.replace(/^Your /, "").toLowerCase()}`, go: () => { const n = h.put(k, Infinity); if (n) this.hud.say(`${h.icon} ${n} ${label(k).toLowerCase()} put away`, 1.2); show((bag[k] ?? 0) >= 1 ? k : undefined); } });
    }
    // the tools and weapons: out of the pack into a hand, and back
    const T = this.kit.hands ? this.things() : [], one = T.find((t) => t.key === pick);
    const bed = this.deeds().has("bedroll"), own = pick === "own:bedroll" && bed ? { icon: "🏕️", name: "Bedroll", sub: this.canCamp() ? (this.wx.hour >= 19 || this.wx.hour < SUNRISE ? "Lay it out here and sleep till morning" : "Lay it out here for a nap. After 19:00 you sleep the night through") : "Stand on dry land, or on your own boat's deck, to lay it out" }
      : pick === "own:skin" && setting.survival ? { icon: "💧", name: `Water · ${this.vit.skin} of ${this.drinks} drinks`, sub: "Fill up at a well, a river, the lake or a barrel of water" } : undefined;
    if (own && pick === "own:bedroll") btns.push({ label: "Lay it out", ok: this.canCamp(), go: () => { this.open(null); this.makeCamp(); } });
    else if (own) { const src = this.freshHere(), butt = this.waterBy(); btns.push({ label: "Drink", ok: this.vit.skin > 0 && this.vit.water < 95, go: () => { this.sip(); show(pick); } }); if (src || butt) btns.push({ label: src ? "Drink and fill" : "Fill from the barrel", ok: this.vit.skin < this.drinks || this.vit.water < 92, go: () => { if (src) this.press("drink"); else this.dip(butt); show(pick); } }); }
    if (k && !bed && BEDDING.includes(k) && k === this.litter && this.canCamp()) btns.push({ label: "Make a bed of it", go: () => { this.open(null); this.makeCamp(); } });
    if (one) {
      const w = one.gear && isWeapon(one.gear) ? one.gear : null, m = w && this.arms!.toMend(w); if (w && m) btns.push({ label: `Mend · ${m[1]} ${label(m[0]).toLowerCase()}`, ok: (bag[m[0]] ?? 0) >= m[1], go: () => { this.mendIt(w); show(one.key); } });
      const go = (f: () => void) => () => { f(); show(one.key); };
      if (one.side) btns.push({ label: "Put in the pack", go: go(() => this.putAway(one.id)) });
      if (one.both) { if (!one.side) btns.push({ label: "Both hands", go: go(() => this.equip(one)) }); }
      else { if (one.side !== "left") btns.push({ label: one.id === "shield" ? "Left arm" : "Left hand", go: go(() => this.equip(one, "left")) }); if (one.id !== "shield" && one.side !== "right") btns.push({ label: "Right hand", go: go(() => this.equip(one, "right")) }); }
    }
    const where = (t: Carried) => (t.both ? "Both hands" : t.side === "left" ? "Left hand" : "Right hand"), gears = (l: Carried[]) => l.map((t) => ({ icon: t.icon, name: t.name, n: 1, left: t.left, tag: t.side ? (t.both ? "L+R" : t.side === "left" ? "L" : "R") : undefined, on: t === one, go: () => { buzz(6); show(t === one ? undefined : t.key); } }));
    this.hud.slots(title, tabs, {
      card: one ? { icon: one.icon, name: one.name, sub: `${one.side ? `✓ ${where(one)}` : one.both ? "In the pack · takes both hands" : "In the pack"} · ${one.gear ? this.arms!.told(one.gear) : one.use}`, btns } : k ? { icon: this.iconFor(k), name: `${label(k)} × ${Math.floor(bag[k]!)}`, sub: [k === JUG ? `${this.vit.skin} of ${this.drinks} drinks, with your waterskin` : "", this.foodText(k), keepsOf(k) ? freshness(k, this.ages[k]) : Object.values(SALTS).some((e) => e.out === k) ? "Keeps for good" : "", useOf(k), SALTS[k] && !saltDown(k, bag[k]!, bag.Salt ?? 0)!.done ? `You have ${(bag.Salt ?? 0) >= 1 ? "too little" : "no"} salt: every market sells it` : ""].filter(Boolean).join(" · ") || (priceOf(k) ? "Sell it at a market" : ""), btns } : own ? { ...own, btns } : undefined,
      parts: [...(T.length ? [{ title: "Tools and weapons", note: "Tap one to take it in hand", tiles: gears(T) }] : []), ...(bed || setting.survival ? [{ title: "Bed and water", note: "Take no slots", tiles: [...(bed ? [{ icon: "🏕️", name: "Bedroll", n: 1, ...tile("own:bedroll") }] : []), ...(setting.survival ? [{ icon: "💧", name: "Water", n: this.vit.skin, ...tile("own:skin") }] : [])] }] : []), this.packPart(tile), ...(pouch.length ? [{ title: "Pouches and quiver", note: "Take no slots", tiles: Object.entries(bag).filter(([e, n]) => inPouch(e) && n >= 1).map(([e, n]) => ({ icon: this.iconFor(e), name: label(e), n: Math.floor(n), ...tile(e) })) }] : [])],
    });
  }
  /** the pack beside something it can be emptied into: a tap moves a stack across */
  private stowPanel(list: Hold[], id?: string) {
    const bag = this.h.inventory, h = list.find((o) => o.id === id) ?? list[0], box = this.panel?.kind === "box" || this.panel?.kind === "well", aboard = this.panel?.kind === "box" ? this.panel.aboard : undefined, tabs = this.packTabs("stow"), title = "🎒 Put away and take out";
    if (!h) { this.hud.slots(title, tabs, { card: { icon: "🛒", name: "Nothing to put things in here", sub: "Stand by your cart or wagon, a chest, a crate or barrel, your home stores or your storehouse", btns: [] }, parts: [this.packPart(() => ({ dim: true, go: () => {} }))] }); return; }
    if (this.panel?.kind === "bag") this.panel.hold = h.id;
    const keep = (k: string) => inPouch(k) || this.isTool(k) || !!yardFor(k) || fillOf(k) >= 14, goods = Object.keys(bag).filter((k) => bag[k]! >= 1 && !keep(k) && !h.no(k));
    const all = () => { let n = 0; for (const k of goods) n += h.put(k, Infinity); this.hud.say(n ? `${h.icon} ${n} things put away` : "Nothing went in", 1.4); this.refreshPanel(); };
    const inside = stacks(h.items), room = h.cap - h.n;
    this.hud.slots(title, tabs, {
      chips: !box && list.length > 1 ? list.map((o) => ({ label: `${o.icon} ${o.name} ${o.n}/${o.cap}`, on: o === h, go: () => this.open({ kind: "bag", tab: "stow", hold: o.id }) })) : undefined,
      quick: [{ label: h.id.startsWith("well:") ? "Put in all your catch" : "Put away all goods", ok: goods.length > 0, go: all },
        ...(h.id.startsWith("well:") ? [{ label: "Take it all", ok: h.n > 0, go: () => { for (const [k, n] of Object.entries(h.items)) h.take(k, n); this.refreshPanel(); } }] : []),
        ...(aboard ? [{ label: "Pick it up", ok: !this.stores.carried && !this.armful, go: () => this.liftOpen() }] : [])],
      parts: [
        { title: `${h.icon} ${h.name}`, note: `${h.n} of ${h.cap}${h.state?.() ? ` · ${h.state()}` : ""}`, share: h.n / Math.max(1, h.cap), over: room < 0, empty: `Empty. Tap something in your pack to put it in. ${h.tip ?? ""}`,
          tiles: inside.map((s) => ({ icon: this.iconFor(s.k), name: label(s.k), n: s.n, go: () => { h.take(s.k, s.n); this.refreshPanel(); } })) },
        this.packPart((k) => { const no = h.no(k); return { dim: !!no, go: () => { if (no) this.hud.say(no, 1.8); else h.put(k, Infinity); this.refreshPanel(); } }; }),
        ...(Object.keys(bag).some((k) => inPouch(k) && bag[k]! >= 1) ? [{ title: "Pouches and quiver", note: "Take no slots", tiles: Object.entries(bag).filter(([k, n]) => inPouch(k) && n >= 1).map(([k, n]) => { const no = h.no(k); return { icon: this.iconFor(k), name: label(k), n: Math.floor(n), dim: !!no, go: () => { if (no) this.hud.say(no, 1.8); else h.put(k, Infinity); this.refreshPanel(); } }; }) }] : []),
      ],
    });
  }
  /** the crate or barrel aboard that is open, up into your arms */
  private liftOpen() {
    const P = this.panel, b = P?.kind === "box" ? P.aboard : undefined, c = b && P?.kind === "box" ? b.loads.find((l) => l.c.items === P.box.items)?.c : null;
    if (b && c && this.liftCargo(b, c)) this.hud.say("Tap where it goes, or press ✓. Step ashore to unload it", 2);
  }
  /** the home stores: what they hold, or what in your bag could go in */
  private storePanel(st: Box, put: boolean) {
    const bag = this.h.inventory, room = this.stores.room(st), cellar = this.deeds().has("cellar");
    const inBag = Object.keys(bag).filter((k) => bag[k]! >= 1), done = () => { this.h.showInventory(); buzz(10); this.refreshPanel(); };
    const tabs = [
      { label: `🧺 In store · ${count(st)}`, on: !put, go: () => this.open({ kind: "box", box: st }) },
      { label: "🎒 Put away", on: put, go: () => this.open({ kind: "box", box: st, put: true }) },
    ];
    const row = (icon: string, name: string, sub: string, btn = "", ok = false, go = () => {}) => ({ icon, name, sub, btn, ok, go });
    let rows: ReturnType<typeof row>[];
    if (put) {
      // (what you would keep on you stays: seeds and plants, and meals to eat on the way)
      const goods = inBag.filter((k) => !SEEDS.some((s) => s.item === k) && !yardFor(k) && fillOf(k) < 14);
      rows = inBag.map((k) => row(this.iconFor(k), `${label(k)} × ${Math.floor(bag[k]!)}`, keepsOf(k) ? `Keeps ${cellar ? 12 : 3}× longer in the stores` : "Keeps", "Put in", room > 0, () => { if (this.moveFood(st, k, true)) this.tour.event("store"); done(); }));
      if (goods.length > 1) rows.unshift(row("🧺", "All ingredients and goods", "Your seeds, plants and meals stay in your bag", "Put in", room > 0, () => { let n = 0; for (const k of goods) n += this.moveFood(st, k, true); if (n) this.tour.event("store"); done(); }));
      if (!rows.length) rows.push(row("🎒", "Your bag is empty", "Fish, pick and harvest, then bring it here"));
    } else {
      rows = Object.entries(st.items).map(([k, n]) => row(this.iconFor(k), `${label(k)} × ${n}`, freshness(k, st.ages?.[k], boxRate("store", st.items, k, cellar)), "Take", true, () => { this.moveFood(st, k, false); done(); }));
      if (!rows.length) rows.push(row("🧺", "Nothing here yet", "Put your goods away: they keep longer, and your kitchen cooks straight from here"));
    }
    this.hud.panel(`🧺 ${this.storeHere() ?? "Stores"} · ${count(st)}/${this.stores.cap(st)}`, rows, tabs);
  }
  /** the compost heap: what rots down in it, all you have at once, and what the compost is for */
  private heapPanel(s: Spot, busy: { r: Recipe; t: number } | undefined, chips: (r: Recipe) => string) {
    const bag = this.larder(s), hot = this.deeds().has("compost"), have = Math.floor(this.h.inventory.Compost ?? 0);
    const rows = this.kitchen.recipes("compost").map((r0) => {
      const from = Object.keys(r0.needs)[0]!, need = r0.needs[from]!, k = Math.max(1, Math.floor((bag[from] ?? 0) / need)), r = batch(hot ? hotCompost(r0) : r0, k);
      const now = busy && from in busy.r.needs;
      return { icon: ICONS[from] ?? "", name: now ? `${busy.r.n} compost · ${Math.ceil(busy.r.secs - busy.t)}s` : `${from} → ${r.n} compost`, sub: `${chips(hot ? hotCompost(r0) : r0)}${k > 1 ? ` · all ${need * k} go in` : ""}`, btn: "Compost", ok: !busy && has(bag, r.needs),
        go: () => { this.startCooking(r, s); this.refreshPanel(); } };
    });
    rows.push({ icon: "🌱", name: `Compost${have ? ` · ${have} in bag` : ""}`, sub: "Plants grow twice as fast with it. Take the 🌱 trowel: it goes in with each seed you plant, or press Feed by a growing plant", btn: "", ok: false, go: () => {} });
    if (!hot) rows.push({ icon: "✨", name: "Hot compost bin", sub: `Twice as much, twice as quick: at ${ISLE_NAME.highfield}'s market`, btn: "", ok: false, go: () => {} });
    this.hud.panel(`${STATION_NAME.compost}${busy ? " · busy" : ""}`, rows); this.tour.event("open:compost");
  }
  /** from the bag: open the compost heap if you are by it, else say which way it is */
  private toHeap() {
    const s = this.kitchen.spots.find((o) => o.at === "compost"), p = this.who; if (!s) return;
    const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
    if (d < 3.4 && !this.seated) { this.open({ kind: "cook", spot: s }); return; }
    // (forward is (−sin yaw, −cos yaw), right is (cos yaw, −sin yaw))
    const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), way = ["ahead of you", "to your right", "behind you", "to your left"][(Math.round(Math.atan2(dx * cs - dz * sn, -dx * sn - dz * cs) / (Math.PI / 2)) + 4) % 4];
    this.open(null); this.hud.say(`🪱 The compost heap is by the garden, ${Math.round(d)} m ${way}`, 3.5);
  }
  /** a boat's cargo and animals, from beside her: take one off into your arms */
  private cargoPanel(b: Boat) {
    const free = !this.stores.carried && !this.armful;
    const row = (list: Cargo[], where: string) => list.map((c) => {
      const H = HOLDS[c.kind as Box["kind"]], under = b.piled(c);
      return {
        icon: H?.icon ?? "📦", name: `${H?.name ?? "Crate"} · ${where}`, sub: `${Object.entries(c.items).map(([k, n]) => `${n} ${label(k)}`).join(", ") || "Empty"}${under ? " · something stands on it" : ""}`, btn: "Take off", ok: free && !under,
        go: () => { if (list.includes(c) && this.liftCargo(b, c)) { this.save(); this.hud.say("Carry it ashore and put it down where you want it", 2); } },
      };
    });
    const beasts = b.stock.map((s) => ({ icon: BEASTS[s.kind].icon, name: `${BEASTS[s.kind].name[0]!.toUpperCase()}${BEASTS[s.kind].name.slice(1)}`, sub: hungry(s) ? "Hungry" : s.fear > 0.5 ? "Frightened" : "Content", btn: "Lift out", ok: free, go: () => {
      if (this.armful || this.stores.carried || !b.stock.includes(s)) return;
      b.stock = b.stock.filter((o) => o !== s); this.pickUp(s); this.save(); this.hud.say("Put it down where you want it to live", 2);
    } }));
    const w = b.well ? this.wellHold(b) : null, tank = w ? [{ icon: w.icon, name: `${w.name} · ${w.n}/${w.cap}`, sub: Object.entries(w.items).map(([k, n]) => `${n} ${label(k)}`).join(", ") || "Empty", btn: "Open", ok: true, go: () => this.open({ kind: "well", boat: b }) }] : [];
    this.hud.panel(`📦 ${classOf(b.spec.id)?.name ?? "Boat"} · ${b.hold.length + b.deckLoad.length} aboard, room for ${b.room}${b.stock.length ? ` · ${b.stock.length}/${b.stockCap} animals` : ""}`, [...tank, ...beasts, ...row(b.hold, b.decked ? "in the hold" : "aboard"), ...row(b.deckLoad, "on deck")]);
  }
  /** a crate aboard, opened where it stands: the box panel on it (it moves with her) */
  private openCargo(b: Boat, c: Cargo) {
    const at = () => b.fromLocal(...((c.at ?? [0, 0, 0, 0]).slice(0, 3) as [number, number, number]));
    c.ages ??= {};
    this.open({ kind: "box", aboard: b, box: { id: -1, kind: (c.kind in HOLDS ? c.kind : "crate") as Box["kind"], items: c.items, ages: c.ages, yaw: 0, get x() { return at()[0]; }, get y() { return at()[1]; }, get z() { return at()[2]; } } });
  }
  /** put a recipe on at a station, if the bag holds what it needs and nothing is cooking there */
  private startCooking(r: Recipe, s: Spot) {
    if (this.kitchen.busy(s) || !has(this.larder(s), r.needs)) return false;
    for (const [k, n] of Object.entries(r.needs)) { // (what the bag is short of comes off the shelves)
      const short = Math.ceil(n - (this.h.inventory[k] ?? 0) - 1e-6), st = this.stores.home;
      if (short > 0 && st) this.moveFood(st, k, false, short);
    }
    if (!this.kitchen.start(r, s, this.h.inventory)) return false;
    this.kitchen.jobs[this.kitchen.jobs.length - 1]!.seat = this.netSeat; this.net.cooked?.(r.out, s.at, s.x, s.z);
    this.h.showInventory(); buzz(15); this.tour.event(`cook:${r.out}`); this.hud.say(`${iconOf(r.out)} ${label(r.out)}: ${r.secs}s`, 1.4);
    return true;
  }
  /** a thing's icon in the panels */
  private iconFor(k: string) { return this.h.icons[k] ?? iconOf(k) ?? "•"; }
  // ── the bed: sleeping through the night (or a nap by day) ──

  /** into bed: the screen fades, the night passes (the garden grows, the pots fill), you wake rested */
  private goToSleep(bed = this.bedNear()) {
    if (!bed || this.sleeping || this.stores.carried || this.carryingAnimal()) return;
    if (this.hunger < 12) { this.bedPaid = false; this.hud.say("Too hungry to sleep! Eat something first 🍞", 2.4); return; }
    const nap = !(this.wx.hour >= 19 || this.wx.hour < SUNRISE);
    this.sleeping = { t: 0, done: false, faded: false, nap }; this.fishing.stop(); this.open(null); this.tired = false;
    this.bedOf = bed;
    const p = this.who, b = bed();
    p.x = b.side.x; p.z = b.side.z; p.y = b.floor + 0.02; p.vy = 0;
    buzz(12);
  }
  private sleepStep(dt: number, inp: Input) {
    const z = this.sleeping; if (!z) return;
    z.t += dt; inp.fwd = 0; inp.right = 0; inp.run = false; inp.jump = false;
    if (z.t > 1.2 && !z.faded) { z.faded = true; this.hud.faint(z.nap ? "<b>💤 A nap…</b>" : "<b>💤 Goodnight…</b>"); }
    if (z.t > 2.0 && !z.done) {
      z.done = true;
      const from = this.wx.hour, wake = z.nap ? from + 2 : SUNRISE + 0.5;
      // the hours asleep, in the game's own seconds (night hours pass twice as fast): the garden and the pots go on
      let hrs = z.nap ? 2 : (wake + 24 - from) % 24 || 24, secs = 0;
      for (let h = from, k = 0; k < hrs; k += 0.25, h += 0.25) secs += 0.25 * ((h % 24) < SUNRISE || (h % 24) >= 20.5 ? 37.5 : 75);
      if (!z.nap && from >= SUNRISE) this.wx.day++;
      this.wx.hour = wake % 24; sky.hour = this.wx.hour; this.wx.left = Math.max(5, this.wx.left - secs);
      this.time += secs; this.keepFood(secs);
      this.hunger = Math.max(8, this.hunger - (z.nap ? 3 : 10));
      const rough = this.rough; // (on the bare ground: half a rest)
      if (setting.survival) {
        const V = this.vit; V.water = Math.max(8, V.water - (z.nap ? 3 : 12)); V.sleep = z.nap ? Math.min(100, V.sleep + 40) : Math.max(V.sleep, rough ? 60 : 100);
        this.hearts = z.nap || rough ? Math.min(WHOLE, this.hearts + 1) : WHOLE;
      }
      const day = this.wx.day * 24;
      if (!rough) this.restedUntil = z.nap ? day + this.wx.hour + 4 : day + 20;
      this.hud.faint(z.nap ? "<b>💤 A nap</b>Two hours' rest. You feel better for it." : rough ? `<b>💤 A hard night</b>Roots, stones and an owl. You feel half rested.<br><br>☀️ ${this.wakeText()}` : `<b>💤 Goodnight…</b>${this.cot ? (this.underway ? "You sleep soundly on deck while she sails on." : "You sleep soundly on deck, rocked by the water.") : this.decks.under(this.who) ? "You sleep soundly in your bunk, rocked by the sea." : this.camp ? "You sleep soundly under the stars." : this.bedPaid ? "You sleep soundly in a bed at the inn." : "You sleep soundly in your own bed."}<br><br>☀️ ${this.wakeText()}`);
      this.save();
    }
    if (z.t > (z.nap ? 3.8 : 5.6)) {
      this.sleeping = null; this.hud.faint(null);
      const p = this.who, b = this.bedOf?.();
      if (b) { p.x = b.side.x; p.z = b.side.z; p.y = b.floor + 0.02; p.vy = 0; for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05; }
      const rough = this.rough;
      this.hud.say(rough ? (z.nap ? "😌 That's a little better" : "☀️ Good morning! Stiff, and half rested: a bed or a bedroll does more") : z.nap ? "😌 Rested: you'll get hungry slower for a few hours" : "☀️ Good morning! Well rested: you'll get hungry slower today", 3);
      this.camp = null; this.cot = null; this.bedPaid = false; this.festSaid = ""; this.scanT = 0;
    }
  }
  /** a line for the morning: the weather and what's on */
  private wakeText() {
    const nf = nextFest(this.wx.day, this.wx.hour);
    const fest = nf && nf.in <= 1 ? ` ${nf.f.icon} ${upper(calledFest(nf.f))} is ${whenText(nf.in)} at ${ISLE_TITLE[nf.f.isle]}!` : "";
    return `${this.wx.spell.tell}.${fest}`;
  }

  // ── festivals (game/festivals.ts): the news, the dance, the contests ──
  /** the place of this land's a festival is held at (one island, or a town of its own in a land with several) */
  private hostsFest(isle: string) { return isle === (this.layout.isle ?? "") || !!this.layout.fairs?.[isle]; }
  /** what is on today in this land, and where its fair stands */
  private festNow() { const f = festOn(this.wx.day); return f && this.hostsFest(f.isle) ? festHere(f.isle, this.wx.day, this.wx.hour) : null; }
  private fairSpot() { const f = festOn(this.wx.day); return (f && this.layout.fairs?.[f.isle]) ?? this.layout.fair; }
  /** what the islanders say is coming (in the days before a festival) */
  private soonText() {
    const nf = nextFest(this.wx.day, this.wx.hour);
    if (!nf || nf.in > 2) return undefined;
    const f = nf.f, here = f.isle === this.mart.isle ? "here" : `over at ${ISLE_TITLE[f.isle]}`;
    return `Have you heard? ${upper(calledFest(f))} is ${whenText(nf.in)}, ${here}! ${f.tell}.${f.contest ? ` Bring your ${!f.contest.sport ? "rod" : "bow"}: the ${f.contest.name} starts at ${hourText(f.contest.from)}.` : ""}${nf.in <= 1 ? " They need things brought over for it: look at the notice board by any market." : ""}`;
  }
  /** a word on screen each morning when a festival is today or tomorrow */
  private festNews() {
    if (this.wx.hour < SUNRISE || this.sleeping) return;
    const nf = nextFest(this.wx.day, this.wx.hour), key = `${Math.floor(this.wx.day)}`;
    if (!nf || nf.in > 1 || this.festSaid === key) return;
    this.festSaid = key;
    this.hud.say(`${nf.f.icon} ${nf.in ? "Tomorrow" : "Today"}: ${calledFest(nf.f)} at ${ISLE_TITLE[nf.f.isle]}! ${nf.f.contest && !nf.in ? `${nf.f.contest.name} ${hourText(nf.f.contest.from)}–${hourText(nf.f.contest.to)}, ` : ""}dancing from ${hourText(nf.f.dance[0])}`, 4);
  }
  /** what the judge and the stall keeper know */
  private festTalk(): TalkCtx["fest"] {
    const fh = this.festNow(); if (!fh) return undefined;
    const c = fh.f.contest, e = this.entry && this.entry.fest === fh.f.id && this.entry.day === Math.floor(this.wx.day) ? this.entry : null;
    const done = !!c && this.festYear[`contest:${c.id}`] === yearOf(this.wx.day);
    let score = "", where = "";
    if (c && e) {
      const st = standings(e, progress(e, this.wx.day, this.wx.hour)), i = st.findIndex((x) => x.you);
      score = c.kind !== "biggest" ? `You've ${scoreText(c.kind, e.n)} so far${c.shots ? `, with ${c.shots - (e.shots ?? 0)} arrows left` : ""}.` : e.best ? `Your best is a ${e.best} cm ${e.bestName.toLowerCase()}.` : "Nothing on the scales yet.";
      where = fh.contestOver || done ? `You came ${placeName(i)}.` : `That puts you ${placeName(i)}.`;
    }
    return { name: fh.f.name, icon: fh.f.icon, dancing: fh.dancing, contest: c ? { name: c.name, open: fh.contest, over: fh.contestOver, entered: !!e, fee: c.fee, hours: `${hourText(c.from)}–${hourText(c.to)}`,
      rule: c.words ? c.words.rule : c.kind === "most" ? "Whoever lands the most fish wins." : "The biggest single fish wins.", score, place: where, done, words: c.words } : null };
  }
  private enterContest() {
    const fh = this.festNow(), c = fh?.f.contest;
    if (!fh || !c || !fh.contest) return;
    if (this.entry && this.entry.fest === fh.f.id && this.entry.day === Math.floor(this.wx.day)) { this.open({ kind: "standings" }); return; }
    if (this.coins < c.fee) { this.hud.say(`The entry is ${c.fee} 🪙: sell something first`, 2); return; }
    this.pay(-c.fee); this.entry = enter(fh.f, Math.floor(this.wx.day)); buzz([20, 40, 20]); this.save();
    this.open(null);
    this.hud.say(`${fh.f.icon} You're in the ${c.name}! ${c.words ? c.words.how : `${c.kind === "most" ? "Land as many fish as you can" : "Land the biggest fish you can"} round ${ISLE_TITLE[fh.f.isle]}`} till ${hourText(c.to)}`, 3.6);
  }
  /** is the contest on, and are you where it counts? */
  private inContest(e: Entry) {
    const f = FESTS.find((x) => x.id === e.fest)!, c = f.contest!, p = this.who;
    if (!this.hostsFest(f.isle) || Math.floor(this.wx.day) !== e.day || this.wx.hour < c.from || this.wx.hour >= c.to) return false;
    if (c.at && Math.hypot(p.x - c.at.x, p.z - c.at.z) > c.at.r) { this.hud.say(`🏆 Too far from ${ISLE_TITLE[f.isle]} to count for the ${c.name}`, 2.2); return false; }
    return true;
  }
  /** points in a contest of another sort: a beast brought down, a ring hit */
  private contestPoints(n: number, what: string) {
    const e = this.entry!, c = FESTS.find((x) => x.id === e.fest)!.contest!;
    e.n += n; if (n > e.best) { e.best = n; e.bestName = what; }
    const st = standings(e, progress({ ...e, over: false }, this.wx.day, this.wx.hour));
    this.hud.say(`🏆 ${what[0]!.toUpperCase()}${what.slice(1)}: +${n}. ${scoreText(c.kind, e.n)}, ${placeName(st.findIndex((x) => x.you))}`, 2.4); this.save();
  }
  private contestKill(kinds: readonly string[]) {
    const e = this.entry; if (!e || FESTS.find((x) => x.id === e.fest)?.contest?.sport !== "hunt") return;
    const n = kinds.reduce((a, k) => a + (GAME_POINTS[k] ?? 0), 0); if (n && this.inContest(e)) this.contestPoints(n, `a ${kinds[0]}`);
  }
  /** an arrow loosed near the butts counts, once you are entered: when it left, till it lands */
  private shotT = -99; private flying = false;
  private contestShot() {
    const e = this.entry, c = e && FESTS.find((x) => x.id === e.fest)?.contest; this.flying = false;
    if (!e || !c || c.sport !== "archery" || !c.at || e.over || (e.shots ?? 0) >= c.shots! || Math.hypot(this.who.x - c.at.x, this.who.z - c.at.z) > c.at.r || !this.inContest(e)) return;
    if (Math.hypot(this.who.x - c.at.x, this.who.z - c.at.z) < c.stand!) { this.hud.say("Too near! Only a shot from behind the rope counts", 2); return; }
    e.shots = (e.shots ?? 0) + 1; this.shotT = this.time; this.flying = true; this.save();
  }
  private contestRing(off: number) { if (this.entry && this.flying && this.time - this.shotT < 3) { this.flying = false; const r = ringOf(off); this.contestPoints(r.points, `the ${r.name}`); } }
  /** a fish landed: does it count for the contest? */
  private contestCatch(name: string, cm: number) {
    const e = this.entry; if (!e) return;
    const f = FESTS.find((x) => x.id === e.fest)!, c = f.contest!;
    if (c.sport || !this.inContest(e)) return;
    e.n++; const better = cm > e.best; if (better) { e.best = cm; e.bestName = name; }
    const st = standings(e, progress(e, this.wx.day, this.wx.hour)), i = st.findIndex((x) => x.you);
    setTimeout(() => this.hud.say(c.kind === "most" ? `🏆 ${e.n} fish for the ${c.name}: you're ${placeName(i)}` : better ? `🏆 ${cm} cm: your best for the ${c.name}! You're ${placeName(i)}` : `🏆 Not bigger than your ${e.best} cm. Still ${placeName(i)}`, 2.4), 2600);
    this.save();
  }
  /** once a second: the rivals' catches called out, and the prizes when it's over */
  private contestTick() {
    const e = this.entry; if (!e) return;
    const f = FESTS.find((x) => x.id === e.fest)!, c = f.contest!;
    if (c.shots && (e.shots ?? 0) >= c.shots && this.time - this.shotT > 3 && !this.hud.panelOpen) e.over = true; // (the last arrow is in, or lost)
    const p = progress(e, this.wx.day, this.wx.hour);
    if (this.hostsFest(f.isle)) e.rivals.forEach((r, i) => {
      const got = r.catches.filter((x) => x.at <= p), last = got[got.length - 1];
      if (got.length > e.told[i]!) { e.told[i] = got.length; if (last && p < 1 && c.sport) this.hud.say(`📣 ${r.name} brings in a ${last.name}: ${scoreText(c.kind, rivalScore(r, c.kind, p))}`, 2.2); else if (last && p < 1 && (c.kind === "most" || last.cm >= Math.max(...got.map((x) => x.cm)))) this.hud.say(`📣 ${r.name} lands a ${last.cm} cm ${last.name.toLowerCase()}${c.kind === "most" ? ` (${got.length} fish)` : ""}!`, 2.2); }
    });
    if (p < 1) return;
    // over: the prizes (wherever you are now)
    const st = standings(e, 1), i = st.findIndex((x) => x.you), pr = e.best || e.n ? prizeFor(c, i) : null;
    this.entry = null; this.festYear[`contest:${c.id}`] = yearOf(e.day);
    const lines = st.map((x, k) => `${placeName(k)} ${x.you ? "⭐ You" : x.name}: ${scoreText(c.kind, x.score)}`).join("<br>");
    let won = "";
    if (pr) {
      this.decor.give(pr.cup); this.pay(pr.coins);
      won = `You came ${placeName(i)}: ${pr.coins} 🪙 and the ${itemOf(pr.cup)!.name.toLowerCase()} ${itemOf(pr.cup)!.icon}`;
      if (i === 0 && e.bestName && !c.sport) { const id = `fish:${e.bestName}@${e.best}`; this.swapMount(e.bestName, id); won += `, and your ${e.best} cm ${e.bestName.toLowerCase()} mounted for the wall!`; }
      buzz([30, 60, 30, 60, 30]);
    } else won = e.best || e.n ? `You came ${placeName(i)}. Better luck next year!` : c.sport ? "Nothing to show for it this time. Next year!" : "You didn't land anything this time. Next year!";
    this.hud.faint(`<b>${f.icon} ${c.name}: the results</b>${lines}<br><br>${won}`);
    setTimeout(() => this.hud.faint(null), 6500);
    this.save();
  }
  /** the contest's chip under the bars */
  private contestChip() {
    const e = this.entry; if (!e) return [];
    const f = FESTS.find((x) => x.id === e.fest)!, c = f.contest!, p = progress(e, this.wx.day, this.wx.hour);
    const st = standings(e, p), i = st.findIndex((x) => x.you), left = Math.round(Math.max(0, c.to - this.wx.hour) * 60);
    if (p >= 1 || !this.hostsFest(f.isle) && left <= 0) return [];
    return [{ icon: "🏆", name: c.name, left: 0, text: `· ${scoreText(c.kind, c.kind === "biggest" ? e.best : e.n)} · ${placeName(i)} · ${c.shots ? `${c.shots - (e.shots ?? 0)} arrows · ` : ""}${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} left` }];
  }
  private standingsPanel() {
    const e = this.entry, f = e ? FESTS.find((x) => x.id === e.fest)! : null;
    if (!e || !f) { this.hud.panel("🏆 Contest", [{ icon: "🏆", name: "You're not in a contest", sub: "Sign up with the judge at a festival", btn: "", ok: false, go: () => {} }]); return; }
    const c = f.contest!, st = standings(e, progress(e, this.wx.day, this.wx.hour));
    this.hud.panel(`${f.icon} ${c.name} · till ${hourText(c.to)}`, st.map((x, k) => ({ icon: ["🥇", "🥈", "🥉", "🎣"][k]!, name: `${x.you ? "You" : x.name} · ${scoreText(c.kind, x.score)}`, sub: x.you && c.kind === "biggest" && e.bestName ? `A ${e.best} cm ${e.bestName.toLowerCase()}` : "", btn: "", ok: false, go: () => {} })));
  }
  private startDance() {
    const fh = this.festNow();
    if (!fh?.dancing || this.dancing || this.stores.carried || this.carryingAnimal()) return;
    if (this.sitting) this.getUp();
    this.fishing.stop(); this.open(null);
    this.dancing = { t: 0, armed: false }; buzz(12);
    this.hud.say(`💃 ${this.h.touchy ? "Move the stick" : "Move"} to stop dancing`, 1.8);
  }
  private danceStep(dt: number, f: Fest) {
    const d = this.dancing!; d.t += dt;
    const k = `keep:${f.id}`, y = yearOf(this.wx.day);
    if (d.t > 8 && this.festYear[k] !== y) {
      this.festYear[k] = y; this.decor.give(f.keepsake); this.save(); buzz([20, 40, 20]);
      const it = itemOf(f.keepsake)!;
      this.hud.say(`${it.icon} A keepsake from ${calledFest(f)}: a ${it.name.toLowerCase()}! It's in your 🐚 collection`, 3.2);
    }
  }
  private stopDance() { if (!this.dancing) return; this.dancing = null; this.scanT = 0; }

  // ── beachcombing and the collection ──
  private pickFind(f: NonNullable<ReturnType<Beachcomb["near"]>>) {
    const it = itemOf(f.id)!, first = !this.decor.has(f.id);
    this.comb!.take(f); this.decor.give(f.id); buzz(15); this.tour.event("find");
    const isle = this.layout.isle ?? "home"; this.combSave[isle] = { day: this.comb!.day, taken: this.comb!.taken.slice() };
    this.hud.say(`${it.icon} ${it.name}${first ? ": new in your 🐚 collection!" : ""}`, 2);
    this.save(); this.scanT = 0;
  }
  private collectionPanel() {
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    const rows: Row[] = [], groups: [DecorItem["collect"], string][] = [["beach", "🐚 Beach finds"], ["wood", "🍂 Woodland finds"], ["keepsake", "🎉 Festival keepsakes"], ["trophy", "🏆 Trophies"], ["great", "🎪 Gifts for great orders"], ["deep", "🌊 Out of the deep"]];
    const all = DECOR.filter((d) => d.collect), got = all.filter((d) => this.decor.has(d.id)).length;
    for (const [g, title] of groups) {
      if (!all.some((d) => d.collect === g)) continue;
      rows.push({ icon: "", name: `<b>${title}</b>`, sub: "", btn: "", ok: false, go: () => {} });
      for (const d of all.filter((x) => x.collect === g)) {
        const n = this.decor.own[d.id] ?? 0;
        rows.push(n ? { icon: d.icon, name: `${d.name}${n > 1 ? ` × ${n}` : ""}`, sub: `${d.blurb} · put it on a shelf in 🔨 Build`, btn: "", ok: false, go: () => {} }
          : { icon: "❔", name: "Not found yet", sub: d.hint ?? "", btn: "", ok: false, go: () => {} });
      }
    }
    this.hud.panel(`🐚 Collection · ${got}/${all.length}`, rows);
  }

  // ── decorating the house ──
  private decorPanel() {
    const pr = this.property;
    if (!pr) { this.hud.panel("🖼️ Decorate", [{ icon: "🏡", name: "Your house is on the home isle", sub: "", btn: "", ok: false, go: () => {} }]); return; }
    const rows = slots(pr.tier).map((sl) => {
      const id = this.decor.at[sl.id], it = id ? itemOf(id) : null, n = this.decor.choices(sl.kind, sl.id).length;
      return { icon: it?.icon ?? (sl.kind === "wall" ? "🖼️" : sl.kind === "floor" ? "🟫" : "🫙"), name: sl.name, sub: it ? `${it.name}${id!.includes("@") ? ` · ${id!.split("@")[1]} cm` : ""}` : n ? `Empty · ${n} thing${n > 1 ? "s" : ""} to put here` : "Empty",
        btn: it ? "Change" : "Choose", ok: !!it || n > 0, go: () => this.open({ kind: "pick", slot: sl.id }) };
    });
    rows.push({ icon: "🛍️", name: "Want more?", sub: "Markets sell rugs, pictures and plants (🖼️ Home tab) and mount your best fish. Fairs sell things you can't get anywhere else. Shells and sea glass wash up on the beaches; cups are won at the fishing contests", btn: "", ok: false, go: () => {} });
    this.hud.panel("🖼️ Decorate your home", rows);
  }
  private pickPanel(slotId: string) {
    const pr = this.property; if (!pr) return;
    const sl = slots(pr.tier).find((x) => x.id === slotId); if (!sl) { this.open({ kind: "decor" }); return; }
    const put = (id: string | null) => () => { // (through build mode's changes: saved, told to friends online, and ↶ can take it back)
      const was = this.decor.at[sl.id], r = this.decor.turn[sl.id] ?? 0;
      if (was) this.build.run({ o: "dl", s: sl.id }, { o: "dp", s: sl.id, i: was, r });
      if (id) this.build.run({ o: "dp", s: sl.id, i: id, r: 0 }, { o: "dl", s: sl.id });
      this.open({ kind: "decor" });
    };
    const rows = this.decor.choices(sl.kind, sl.id).map((id) => { const it = itemOf(id)!; return { icon: it.icon, name: `${it.name}${id.includes("@") ? ` · ${id.split("@")[1]} cm` : ""}`, sub: it.blurb, btn: this.decor.at[sl.id] === id ? "Here" : "Put here", ok: this.decor.at[sl.id] !== id, go: put(id) }; });
    if (this.decor.at[sl.id]) rows.unshift({ icon: "✖️", name: "Take it down", sub: "Leave this place empty", btn: "Clear", ok: true, go: put(null) });
    if (!rows.length) rows.push({ icon: "🛍️", name: `Nothing for the ${sl.kind} yet`, sub: sl.kind === "shelf" ? "Pick up shells on the beaches, win cups, or buy a ship in a bottle" : sl.kind === "wall" ? "Have a fish mounted at a market, or buy a picture" : "Markets sell rugs, a lemon tree, a sea chest", btn: "", ok: false, go: () => {} });
    this.hud.panel(`🖼️ ${sl.name}`, [...rows, { icon: "↩️", name: "Back", sub: "", btn: "Back", ok: true, go: () => this.open({ kind: "decor" }) }]);
  }
  /** a mounted fish for a species: the new one replaces the old (and takes its place on the wall) */
  private swapMount(name: string, id: string) {
    const old = this.decor.mountOf(name);
    if (old && old !== id) { delete this.decor.own[old]; for (const [k, v] of Object.entries(this.decor.at)) if (v === old) this.decor.at[k] = id; }
    this.decor.own[id] = 1; this.property?.build(); this.save();
  }
  private decorShopRows(list: DecorItem[]) {
    return list.map((d) => {
      const n = this.decor.own[d.id] ?? 0;
      return { icon: d.icon, name: `${d.name}${n ? ` · ${n} at home` : ""}`, sub: `${d.blurb} · for the ${d.slot}`, btn: `Buy ${d.price}`, ok: this.coins >= d.price!, go: () => {
        if (this.coins < d.price!) return;
        this.decor.give(d.id); this.pay(-d.price!); buzz([15, 30, 15]); this.hud.say(`${d.icon} ${d.name}: put it up at home in 🔨 Build`, 2.4); this.refreshPanel();
      } };
    });
  }
  private fairPanel() {
    const fh = this.festNow();
    if (!fh) { this.open(null); return; }
    const rows = this.decorShopRows(DECOR.filter((d) => d.fair === fh.f.id));
    this.hud.panel(`${fh.f.icon} ${fh.f.name} stall · 🪙 ${Math.floor(this.coins)}`, rows);
  }

  // ── the market: sell, the ship's hold, boats, hands, land ──
  /** the soundtrack, the world's sounds and the footsteps (game/audio.ts, music.ts, ambience.ts) */
  private sound(dt: number, inp: Input) {
    if (!audio.running) return;
    const p = this.who, wy = this.scene.waterY ?? 0, sc = this.scene;
    // how much of what is around is sea (checked twice a second): the shore's waves are louder the nearer the water
    if ((this.seaT -= dt) <= 0) {
      this.seaT = 0.5; let n = 0, k = 0;
      for (const r of [8, 20, 40]) for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + r, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
        n++; if (Math.abs(x) > sc.half || Math.abs(z) > sc.half || sc.heightAt(x, z) < wy - 0.15) k += r === 8 ? 1.5 : 1;
      }
      this.seaNear = Math.min(1, k / n);
    }
    const m = this.mart.market, town = m ? Math.max(0, 1 - Math.hypot(p.x - m.x, p.z - m.z) / 45) : 0;
    const fs = this.fishing.state;
    music.follow(this.wx.hour, this.wx.id, storminess());
    audio.duck(this.faintT >= 0 ? 0.3 : fs === "bite" || fs === "reel" || fs === "land" ? 0.35 : fs === "wait" ? 0.7 : 1);
    ambience.update(dt, {
      hour: this.wx.hour, weather: this.wx.id, rain: sky.rain, wind: sky.wind, storm: storminess(), season: sky.season, snow: sky.snow,
      sea: this.seated ? 1 : this.seaNear, afloat: this.seated || (p.onExtra && this.seaNear > 0.6), swimming: p.swimming, alt: p.y + 1.6 - wy, town,
    });
    // thunder follows the flash, a moment later
    if (sky.flash > 0.8 && this.flashWas <= 0.8) sfx("thunder", { delay: 0.4 + Math.random() * 2, vol: 0.7 + Math.random() * 0.3 });
    this.flashWas = sky.flash;
    // into the water with a splash; the oars' strokes
    if (p.swimming && !this.swamWas) sfx("splashIn");
    this.swamWas = p.swimming;
    if (this.seated && !this.boat.sails && !this.fishing.busy) {
      const k = Math.floor(this.rowPh * 2); // (twice a stroke: the blades bite, then lift)
      if (k !== this.oarWas && this.rowPull > 0.25) sfx(k % 2 ? "stroke" : "oar", { vol: 0.6 + this.rowPull * 0.5 });
      this.oarWas = k;
    }
    // footsteps: one every stride, by what is underfoot
    const dx = p.x - this.stepAt[0]!, dz = p.z - this.stepAt[1]!, d = Math.hypot(dx, dz);
    this.stepAt = [p.x, p.z];
    const walking = Math.hypot(inp.fwd, inp.right) > 0.1 && !this.seated && !this.ride && !this.driver && !this.sitting && !this.h.riding() && this.h.mode() === "walk";
    if (!walking || d > 2) { this.stepD = 0; return; }
    if (!p.grounded && !p.swimming) return;
    const run = d / Math.max(dt, 1e-3) > 3.6, stride = p.swimming ? 1.1 : run ? 0.95 : 0.72;
    this.stepD += d;
    // (seen from behind, a step sounds as the character's foot comes down; through your own eyes, every so far)
    if (p.footfalls >= 0 && !p.swimming) { const was = this.fallsWas; this.fallsWas = p.footfalls; if (was === p.footfalls) return; }
    else if (this.stepD < stride) return;
    this.stepD = 0;
    const g: Ground = p.swimming ? "water" : p.onExtra ? "wood" : sky.snow > 0.4 ? "snow" : p.footY - wy < 0.15 ? "water"
      : p.footY - wy < 1.3 && this.seaNear > 0.2 ? "sand" : town > 0.45 ? "stone" : "grass";
    step(g, run, this.who.low ? 0.4 : 1);
  }

  /** what the islands have had from you and you from them (game/trade.ts) */
  private trade = new Trade().load();
  /** your ranks as fisherman, farmer and trader (game/ranks.ts) */
  private ranks = new Ranks();
  /** work done on a path: the household's rank grows, here and for everyone else online */
  private earn(p: Path, worth: number) {
    if (!(worth > 0) || !CHAPTERS.some((c) => c.id === p)) return; // (a way of living this land does not have earns nothing: medieval/terms.ts)
    const w = this.who; this.tellDo("earn", w.x, w.z, { p, v: Math.round(worth * 10) / 10 });
    this.earned(p, worth);
  }
  private earned(p: Path, worth: number) {
    const up = this.ranks.earn(p, worth), R = RANKS[p];
    if (up) {
      const opens = CHAPTERS.find((c) => c.id === p)!.steps.filter((s) => s.rank === up).map((s) => s.name.toLowerCase());
      buzz([20, 40, 20, 40, 60]); sfx("caught"); this.tour.event("rank");
      this.hud.rankUp(R.icon, `You're now ${/^[AEIOU]/.test(R.names[up]!) ? "an" : "a"} ${R.names[up]}!`, [...(R.adds[up] ? [R.adds[up]!] : []), ...(opens.length ? [`Now for sale: ${opens.join(", ")}`] : [])]);
    }
    this.refreshGoal();
  }
  /** what a harvest comes to at your rank (a third more at the top), counted for the farmer */
  private reaped(k: string, n: number) { const got = more(n, PERK.harvest(this.ranks.level("farmer"))); this.earn("farmer", got * priceOf(k) * WORTH.grown); return got; }
  /** mown wheat, gathered up (wood and flowers aren't the farmer's work) */
  gathered(got: Record<string, number>) { if (got.Wheat) this.earn("farmer", got.Wheat * priceOf("Wheat") * WORTH.grown); }
  /** an upgrade that waits for a rank */
  private waitRank(id: string) { return rankShort(id, this.ranks.levels); }
  private rankNote(id: string) { const w = this.waitRank(id); return w ? ` · 🔒 ${w.icon} ${w.name} rank` : ""; }
  /** the ranks as kept; a save from before them starts with what it owns and has caught */
  private loadRanks() {
    if (this.ranks.load()) return;
    const book = readBook();
    this.ranks.start(ranksOwed(this.holdings()), SPECIES.reduce((v, s) => v + (book[s.name]?.n ?? 0) * (s.n ?? 1) * priceOf(s.item) * WORTH.caught, 0));
  }
  /** the moment, in days */
  private get now() { return this.wx.day + this.wx.hour / 24; }
  /** goods sold to this island's stall or bought from it: noted here, and by everyone else online */
  private dealt(what: "sold" | "bought", items: Record<string, number>) {
    this.noteDeal(what, items); const m = this.mart.market; if (m) this.tellDo(what, m.x, m.z, { items });
  }
  private noteDeal(what: "sold" | "bought", items: Record<string, number>) {
    const isle = this.mart.isle;
    for (const [k, n] of Object.entries(items)) if (what === "sold") this.trade.sold(isle, k, n, this.now); else this.trade.bought(isle, k, n, this.wx.day);
  }
  /** the carts and wagons standing by the market */
  private cartsBy(): Wares[] { const m = this.mart.market; return [...this.extras.flatMap((e) => { const w = e.wares; return w && m && Math.hypot(w.x - m.x, w.z - m.z) < BY_MARKET ? [w] : []; }), ...this.fleetIn(this.mart.isle).map((b) => this.wareOf(b))]; }
  /** the boat of yours that trades at this quay: your ship, or else the rowboat if she is in the water by it */
  private cargoBoat() {
    if (this.layout.harbours) return null; // (she trades as a cart does: `cartsBy`)
    const m = this.layout.market, near = (b: Boat) => b.spec.owned && b.carries && b.afloat && Math.hypot(b.x - m!.x, b.z - m!.z) < 26;
    return this.shipAtQuay() ?? (m ? this.boats.find(near) ?? null : null);
  }
  // ── the trader's network (game/network.ts) ──
  private network = new Network().load();
  /** the warehouse by the market you are nearest */
  private get depotSpot() { const l = this.layout, { isle } = this.mart; return l.towns?.find((t) => t.isle === isle)?.depot ?? (isle === (l.isle ?? "porto") ? l.depot : undefined); }
  /** what of yours by this market carries crates: your boat at the quay, or your carts and wagons */
  private hauler() {
    const sh = this.cargoBoat();
    if (sh) return { name: classOf(sh.spec.id)?.name ?? "Your boat", on: "aboard", get loads(): Load[] { return [...sh.hold, ...sh.deckLoad]; }, holds: sh.capacity, room: sh.room, stow: (b: Crate) => sh.stow(b), take: (gone: Set<Load>) => sh.takeAll(gone as Set<Cargo>) };
    const by = setting.lake ? this.cartsBy().sort((a, b) => b.holds - a.holds) : []; if (!by.length) return null; // (the biggest first)
    // (a job's own crates stay on)
    return { name: by.length > 1 ? `${by.length} carts of yours` : by[0]!.name, on: "loaded", get loads(): Load[] { return by.flatMap((w) => w.load.filter((b) => !b.tag && b.kind !== "chest")); }, holds: by.reduce((n, w) => n + w.holds, 0), room: by.reduce((n, w) => n + w.holds - w.load.length, 0),
      stow: (b: Crate) => by.some((w) => w.load.length < w.holds && w.stow(b)), take: (gone: Set<Load>) => { for (const w of by) if (w.load.some((b) => gone.has(b))) w.sell(gone); } };
  }
  private ownsDepot(isle = this.mart.isle) { return this.deeds().has(depotId(isle)); }
  private atDepot() {
    const d = this.depotSpot, p = this.who;
    return !!d && DEEDS.some((x) => x.id === depotId(this.mart.isle)) && Math.hypot(d.x + Math.sin(d.yaw) * 2.2 - p.x, d.z + Math.cos(d.yaw) * 2.2 - p.z) < 1.9;
  }
  /** contracts whose time is up: sent from the warehouse, or missed (the host's game does it, when friends are here) */
  private contractsDue() {
    if (saves.visit.on || !this.network.contracts.length) return;
    const words = this.network.settle({ day: this.wx.day, hour: this.wx.hour }, (isle) => this.ownsDepot(isle));
    for (const w of words) if (w.pay) this.tellDepot(w.c.isle, w.c.item, -w.c.n);
    this.desk.kept(words);
  }
  // ── helpers (game/helpers.ts): hired hands who go on working while you do something else ──
  private helpers = new Helpers().load();
  private helperFolk: HelperFolk | null = null;
  /** the day by which they work and are paid: it begins at dawn */
  private get workDay() { return Math.floor(this.now - SUNRISE / 24); }
  private helped(id: HelperId) { return this.deeds().has(id) && this.helpers.works(id, this.workDay); }
  /** each dawn: wages, the night's fish, the captain's round (the host's game does it, when friends are here) */
  private helpersDue() {
    if (saves.visit.on) return;
    const H = this.helpers, deeds = this.deeds(), tier = (i: string) => this.desk.goodName(i);
    const came = H.dawns(this.workDay, this.coins, {
      hired: (id) => deeds.has(id), sea: (day) => ({ season: seasonAt(day, 5), hour: 5, weather: this.wx.id }),
      round: (r, day) => {
        const v = voyage(this.trade, r ?? (H.route = bestRoute(this.trade, day, tier)), day, tier);
        for (const l of v.legs) { for (const [k, n] of Object.entries(l.items)) this.trade.sold(l.to, k, n, day + 0.7); this.tellDo("eased", this.who.x, this.who.z, { isle: l.to, items: l.items }); }
        return v;
      },
    });
    if (came.length) {
      const wages = came.reduce((n, m) => n + m.paid, 0), made = came.reduce((n, m) => n + (m.round?.made ?? 0), 0), fish = came.reduce((n, m) => n + Object.values(m.fish).reduce((a, b) => a + b, 0), 0), left = came.flatMap((m) => m.left), says: string[] = [];
      this.pay(made - wages);
      if (fish) says.push(`🎣 ${fish} fish from ${HELPERS.deckhand.name}`);
      if (made) says.push(`${HELPERS.captain.icon} +${made} 🪙 from ${HELPERS.captain.name}`);
      if (wages) says.push(`wages ${wages} 🪙`);
      if (left.length) says.push(`${left.map((id) => HELPERS[id].name).join(" and ")} went home unpaid`);
      this.hud.say(says.join(" · "), 4);
    }
    this.shelve(); this.gatherHerd();
  }
  /** what they brought in goes from their baskets to your stores, as far as there is room */
  private shelve() {
    const st = this.property ? this.stores.home : null, H = this.helpers; if (!st) return;
    st.ages ??= {}; const seen = this.boxSeen.get(st.id);
    for (const k of Object.keys(H.basket)) {
      const n = Math.min(H.basket[k]!, this.stores.room(st)); if (n <= 0) continue;
      carryAge(k, n, { items: H.basket, ages: {} }, { items: st.items, ages: st.ages });
      this.stores.store(st, H.basket, k, n); if (seen) seen[k] = st.items[k]!;
    }
    H.space = this.stores.room(st);
  }
  /** seed and feed they may use: in your stores, and in their own baskets */
  private helperStock() { const st = this.property ? this.stores.home : null, out = { ...(st?.items ?? {}) }; for (const [k, n] of Object.entries(this.helpers.basket)) out[k] = (out[k] ?? 0) + n; return out; }
  /** the farmhand leaves room for the deckhand's catch */
  private get farmRoom() { return this.helpers.room - (this.helped("deckhand") ? 30 : 0); }
  private helperTakes(k: string, n: number) { const mine = Math.min(this.helpers.basket[k] ?? 0, n), st = this.stores.home; if (mine) this.helpers.add(k, -mine); if (n > mine && st) this.stores.take(st, {}, k, n - mine); }
  private choreDone(c: Chore, now: number) { for (const [k, n] of Object.entries(finish(c, this.garden, now))) if (n < 0) this.helperTakes(k, -n); else this.helpers.add(k, n); }
  /** the farmhand went on while you were away: the hours between, half a minute at a time (garden.ts load) */
  private farmhandAway() {
    if (saves.visit.on || !this.property?.owned.has("farmhand")) return undefined;
    let left = 0;
    return (t: number, secs: number) => {
      const ago = this.time - t, day = Math.floor(this.now - SUNRISE / 24 - ago / 1443.75);
      if (!this.helpers.works("farmhand", day) || !atWork(hourAgo(this.wx.hour, ago))) return;
      left = Math.min(left, 0) + secs;
      for (let c: Chore | null; left > 0 && (c = chore(this.garden, t, sky.season, this.helperStock(), this.farmRoom)); left -= CHORE[c.what]) this.choreDone(c, t);
    };
  }
  /** ... and saw to the trough: only the plain feed out of your stores, and no more than they eat */
  private farmhandFeeds() {
    if (saves.visit.on || !this.property?.owned.has("farmhand")) return undefined;
    return (day: number, need: number) => {
      if (!this.helpers.works("farmhand", day)) return;
      for (const k of ["Hay", "Wheat", "Cabbage", "Carrot", "Onion"]) { const n = Math.min(need, Math.floor(this.helperStock()[k] ?? 0)); if (n <= 0) continue; this.helperTakes(k, n); this.barn.pour(n); this.tellDo("trough", this.who.x, this.who.z, { v: n }); need -= n; }
    };
  }
  /** once a day, from noon: what the animals have for you, and what they had on the days you were away */
  private gatherHerd() {
    const H = this.helpers, day = this.workDay, here = this.inBarn();
    if (!here.length || !this.helped("farmhand") || H.gathered >= day || this.wx.hour < 12 || this.wx.hour >= TILL) return;
    const days = Math.min(5, day - H.gathered); H.gathered = day;
    for (const a of here) {
      const g = GIFTS[a.kind]; if (!g || !this.flock.ready(a, this.time)) continue;
      H.add(g.item, Math.min(Math.max(0, H.room), g.n * this.barn.gives(a.id) * days)); this.flock.tend(a.id, this.time); this.tellDo("tend", a.x, a.z, { id: a.id });
    }
    this.shelve();
  }
  /** the captain's cog, at anchor off this market when it is one of her two (she is there when you arrive, by the hour) */
  private cog: Boat | null = null;
  private captainsShip() {
    const r = this.helpers.route, isle = this.layout.isle ?? "home", at = this.layout.berth, h = this.wx.hour;
    if (this.cog || !at || !r || !this.helped("captain") || isle !== (h >= 12 && h < 17 ? r[1] : r[0])) return;
    const c = classOf("cog")!;
    for (let d = 20; d <= 90; d += 5) for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
      let ok = !this.boats.some((b) => Math.hypot(b.x - x, b.z - z) < 14);
      for (let q = 0; ok && q < 12; q++) for (const w of [3, 6.5, 9]) if (seaDepth(this.scene, x + Math.cos((q * Math.PI) / 6) * w, z + Math.sin((q * Math.PI) / 6) * w) < 1.6) ok = false;
      if (!ok) continue;
      this.boats.push(this.cog = new Boat(this.scene, { ...specOf(c, { x, z, yaw: at.yaw }), owned: false, seed: 93, paint: [0.17, 0.29, 0.42] })); this.moored.clear(); return;
    }
  }
  /** each frame, for those about: at work by day, home for the night */
  private farmBusy = false; private farmWait = 0; private farmLoad = false; private noWay = new Map<number, number>();
  private helpersStep(dt: number) {
    const f = this.helperFolk; if (!f) return;
    const hour = this.wx.hour, up = hour >= 6.5 && hour < 19.5;
    if (this.cog) { const s = this.cog.crewSpots[0], [x, y, z] = this.cog.world(s?.x ?? 0, s?.y ?? this.cog.deckY, s?.z ?? 0); f.steer("captain", { x: x!, y: y!, z: z!, yaw: this.cog.faceBow + Math.PI + (s?.yaw ?? 0) }); }
    { const by = this.helped("captain"); f.cart = null; for (const e of this.extras) if (e.carter) f.cart = e.carter(by); }
    if (!this.property) return;
    if ((this.farmWait -= dt) > 0) return;
    this.farmWait = 0.5;
    const G = this.layout.grounds, dock = this.layout.estate?.dock, shore = this.layout.angler;
    if (!up || !(dock || shore) || !this.helped("deckhand")) f.hide("deckhand");
    else if (!dock) {
      if (!f.is("deckhand")) f.show("deckhand", shore!.mend, [{ act: "mend", secs: 40 }, { go: [shore!.fish], act: "fish", secs: 34, face: shore!.face }, { go: [shore!.mend], carry: "fish", act: "stand", secs: 5 }]);
    } else if (!f.is("deckhand")) {
      const [x, z] = G?.carry("dock", dock.x0 + 1.4, dock.z + 0.55) ?? [dock.x0 + 1.4, dock.z + 0.55], [bx, bz] = G?.carry("dock", dock.x0 + 6, dock.z + 0.55) ?? [dock.x0 + 6, dock.z + 0.55], y = Math.max(this.scene.heightAt(x, z), dock.y);
      const by = Math.max(this.scene.heightAt(bx, bz), dock.y);
      f.show("deckhand", [x, y, z], [{ act: "mend", secs: 40 }, { go: [[bx, by, bz]], act: "stand", secs: 14 }, { act: "fish", secs: 30, face: Math.atan2(bz - z, x - bx) }, { go: [[x, y, z]], carry: "fish", act: "stand", secs: 4 }]);
    }
    if (!up || !this.helped("farmhand")) { f.hide("farmhand"); this.farmBusy = false; return; }
    const free = (x: number, z: number) => this.walkable(x, z);
    if (!f.is("farmhand")) {
      const b = this.garden.butt.x < 1e5 ? this.garden.butt : this.garden.plants.find((p) => p.x < 1e5); if (!b) return;
      for (let d = 1; d < 6; d += 0.5) for (let k = 0; k < 12; k++) { const x = b.x + Math.cos(k / 2) * d, z = b.z + Math.sin(k / 2) * d; if (free(x, z)) { f.show("farmhand", [x, z], [{ act: "stand", secs: 1e9 }]); this.farmBusy = false; return; } }
      return;
    }
    if (this.farmBusy || !atWork(hour)) return;
    const me = f.where("farmhand"), c = chore(this.garden, this.time, sky.season, this.helperStock(), this.farmRoom, me);
    if (!c) { this.farmWait = 4; return; }
    const stuck = (this.noWay.get(c.p.seed) ?? 0) > this.time, way = stuck ? null : wayTo([me.x, me.z], [c.p.x, c.p.z], 0.85, free);
    if (!way) this.noWay.set(c.p.seed, this.time + 300); // (walled in: it gets done, but not before your eyes)
    this.farmBusy = true;
    const walk = way && way.length > 1 ? way.slice(1) : undefined;
    f.send("farmhand", { go: walk, pace: 1.3, carry: this.farmLoad && c.what !== "water" ? "veg" : undefined, act: c.what === "water" ? "water" : c.what === "pick" ? (c.p.crop === "Tomato" ? "pick" : "weed") : "weed", hold: c.what === "water" ? "can" : undefined, secs: c.what === "water" ? 3 : 6, face: [c.p.x, c.p.z] }, () => {
      this.farmBusy = false; this.farmLoad = c.what === "pick";
      if (saves.visit.on) return; // (the host's farmhand does it)
      const bare = this.garden.plants.filter((p) => !p.crop);
      this.choreDone(c, this.time); this.shelve();
      if (c.what === "sow") for (const p of bare) { if (p.crop) this.tellDo("plant", p.x, p.z, { c: p.crop, f: false }); }
      else this.tellDo(c.what === "pick" ? "reap" : "water", c.p.x, c.p.z, { r: 0.95 });
      if (Math.hypot(c.p.x - this.who.x, c.p.z - this.who.z) < 9) sfx(c.what === "water" ? "plop" : "rustle", { vol: 0.25 });
    });
  }
  /** can someone stand here: dry, level, and nothing in the way from the shins to the head */
  private walkable(x: number, z: number) {
    const g = this.scene.heightAt, h = g(x, z), w = this.h.world, R = 0.24;
    if (h < this.scene.waterY + 0.1 || Math.abs(g(x + 0.4, z) - h) > 0.4 || Math.abs(g(x, z + 0.4) - h) > 0.4) return false;
    for (const y of [h + 0.38, h + 1.2]) for (const [dx, dz] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]] as const) if (w.solid(x + dx, y, z + dz) || this.decks.solid(x + dx, y, z + dz)) return false;
    return true;
  }
  /** who works for you, how they are getting on, and what you can tell them */
  private helperRows(): PlaceRow[] {
    const H = this.helpers, deeds = this.deeds(), rows: PlaceRow[] = [], none = { btn: "", ok: false, go: () => {} }, day = this.workDay;
    for (const id of HELPER_IDS) {
      const h = HELPERS[id], d = DEEDS.find((e) => e.id === id)!;
      if (!deeds.has(id)) { const here = (!d.isle || d.isle === this.mart.isle) && this.where().market, wait = !!this.waitRank(id); rows.push({ icon: h.icon, name: `${d.name} · ${d.price} 🪙`, sub: `${h.does}${h.wage ? ` · ${h.wage} 🪙 a day` : ""}${this.rankNote(id)}`, btn: wait ? "" : here ? "Hire" : d.isle ? `At ${ISLE_NAME[d.isle]}` : "At a market", ok: here && !wait && this.coins >= d.price, go: () => { this.buyDeed(d); this.refreshPanel(); } }); continue; }
      const off = H.resting(id), last = H.last.day >= day - 1 ? H.last : null;
      const news = id === "deckhand" ? (last ? last.fish ? `${last.fish} fish this morning` : "Nothing this morning: there is no room for more" : "Out before dawn: fish in your stores in the morning") : id === "captain" ? (last?.made != null ? `Your half this morning: ${last.made} 🪙` : "Your half comes every dawn") : this.farmRoom <= 4 ? "Picks nothing more: there is no room for it" : "What he picks goes in your stores";
      rows.push({ icon: h.icon, name: `${h.name}, ${h.title.toLowerCase()}`, sub: off ? "At home, and paid nothing" : `${news}${h.wage ? ` · ${h.wage} 🪙 a day` : ""}`, btn: off ? "Call back" : "Send home", ok: true, go: () => { if (this.hostBuys()) return; H.setRest(id, !off, day); buzz(12); this.refreshPanel(); } });
      if (id === "captain" && !off && ROUTES.length > 1) for (const r of ROUTES) {
        const on = H.route?.[0] === r[0] && H.route[1] === r[1], made = voyage(this.trade, r, day, (i) => this.desk.goodName(i)).made;
        rows.push({ icon: on ? "✓" : "🧭", name: r.map((i) => ISLE_NAME[i]).join(" and "), sub: `About ${made} 🪙 for you today${on ? " · her round now" : ""}`, btn: on ? "" : "Sail this", ok: !on, go: () => { if (this.hostBuys()) return; H.route = r; H.save(); buzz(12); this.refreshPanel(); } });
      }
    }
    if (H.count) rows.push({ icon: "🧺", name: `${H.count} in their baskets`, sub: this.property ? `${Object.entries(H.basket).slice(0, 4).map(([k, n]) => `${n} ${label(k).toLowerCase()}`).join(", ")} · ${this.stores.home ? "your stores are full" : `a ${setting.lake ? "cool cellar" : "store shed"} at home would take it`}` : "Waiting for you at home", ...(this.property ? { btn: "Take", ok: true, go: () => { if (this.hostBuys()) return; for (const [k, n] of Object.entries(H.basket)) give(this.h.inventory, k, n); H.basket = {}; this.h.showInventory(); this.save(); this.refreshPanel(); } } : none) });
    return rows;
  }
  /** goods into this island's warehouse (n > 0) or out of it, here and for everyone else online; how many went */
  private depotMove(k: string, n: number, aged = 0) {
    const { isle } = this.mart, m = this.network.move(isle, k, n, aged); if (!m) return 0;
    this.network.save(); this.tellDepot(isle, k, n > 0 ? m : -m); return m;
  }
  private tellDepot(isle: string, k: string, v: number) { this.tellDo("depot", this.who.x, this.who.z, { isle, item: k, v }); }
  /** (the big jars are for oil) */
  private boxFor(k: string): Box["kind"] { const b = crateKind(k) as Box["kind"]; return b === "jar" && k !== "Olive oil" ? "crate" : b; }
  /** your warehouse: what is in it, to load as crates; what could go in, from your boat, the quay and your bag; and a few for your bag */
  private depotPanel(tab: "have" | "in" | "bag") {
    const { isle, market } = this.mart, d = DEEDS.find((x) => x.id === depotId(isle))!, yard = setting.lake ? "by the stall" : "on the quay", bag = this.h.inventory, none = () => {};
    const row = (icon: string, name: string, sub: string, btn = "", ok = false, go = none) => ({ icon, name, sub, btn, ok, go });
    if (!this.ownsDepot()) {
      const wait = this.waitRank(d.id);
      this.hud.panel(`${d.icon} ${d.name} · 🪙 ${Math.floor(this.coins)}`, [row(d.icon, "For sale", `${d.blurb}${this.rankNote(d.id)}`, wait ? "" : `Buy ${d.price}`, this.coins >= d.price, () => this.buyDeed(d)),
        row("🪙", "Wait for a better price", "Leave a big cargo here and sell it a crate at a time, as the price comes back"), row("❄️", "Cool inside", `Fresh food keeps ${COOL} times as long as in your bag`), row("🤝", "Standing contracts", "Keep enough in it and each delivery goes over by itself, wherever you are")]);
      return;
    }
    const net = this.network, g = net.at(isle), room = net.room(isle), sh = this.hauler(), done = (m: number) => { if (!m) return; this.h.showInventory(); buzz(12); this.save(); this.refreshPanel(); };
    const tabs = ([["have", "🏚️ In store"], ["in", "📥 Put in"], ["bag", "🎒 To your bag"]] as const).map(([t, l]) => ({ label: l, on: t === tab, go: () => this.open({ kind: "depot", tab: t }) }));
    const rows: ReturnType<typeof row>[] = [], fresh = (k: string) => freshness(k, g.ages[k], 1 / COOL);
    const boat = sh ? `${sh.name} · ${sh.holds - sh.room}/${sh.holds} crates ${sh.on}` : setting.lake ? "No cart of yours by the market" : "No boat of yours at this quay", to = sh && (!setting.lake || sh.room > 0) ? sh : null, carrier = setting.lake ? "🛒" : "⚓", from = setting.lake ? "off your cart, from beside the stall or out of your bag" : "from your boat, the quay or your bag";
    if (tab === "have") {
      rows.push(row(carrier, boat, sh ? "Goods are packed in crates of 8 as you load" : "Crates you take out are set by the stall"));
      for (const [k, n] of Object.entries(g.items)) {
        const crates = to ? Math.min(Math.floor(n / CRATE_FILL), to.room) : Math.min(1, Math.floor(n / CRATE_FILL));
        rows.push(row(this.iconFor(k), `${label(k)} × ${n}`, `${fresh(k)}${n < CRATE_FILL ? " · less than a crate" : ""}`, to ? (crates > 0 ? `Load ${crates} crate${crates > 1 ? "s" : ""}` : "Load") : "Set out one", crates > 0, () => {
          let m = 0;
          for (let i = 0; i < crates && (g.items[k] ?? 0) >= CRATE_FILL; i++) {
            if (to) { if (!to.stow({ kind: this.boxFor(k), items: { [k]: CRATE_FILL } })) break; } else this.desk.setOut(k, CRATE_FILL, this.boxFor(k));
            m += this.depotMove(k, -CRATE_FILL);
          }
          if (m) this.hud.say(to ? `${carrier} ${m} ${label(k).toLowerCase()} ${to.on}` : "📦 It's by the stall", 1.6); done(m);
        }));
      }
      if (rows.length < 2) rows.push(row("🏚️", "Nothing in it yet", `Put goods in ${from}`));
    } else if (tab === "in") {
      // whole crates off the boat and from the quay, a kind at a time, then what is in your bag
      const free = (c: { items: Record<string, number> }) => { const ks = Object.keys(c.items); return ks.length > 0 && ks.every((k) => priceOf(k) > 0 && !isParcel(k)); };
      const total = (l: { items: Record<string, number> }[]) => { const o: Record<string, number> = {}; for (const c of l) for (const [k, n] of Object.entries(c.items)) o[k] = (o[k] ?? 0) + n; return o; };
      const fits = <T extends { items: Record<string, number> }>(l: T[]) => { let left = room; return l.filter((c) => { const n = Object.values(c.items).reduce((a, b) => a + b, 0); if (n > left) return false; left -= n; return true; }); };
      const put = (list: { items: Record<string, number>; ages?: Record<string, number> }[]) => { let m = 0; for (const c of list) for (const [k, n] of Object.entries(c.items)) m += this.depotMove(k, n, c.ages?.[k] ?? 0); return m; };
      const kinds = <T extends { items: Record<string, number> }>(l: T[]) => { const o = new Map<string, T[]>(); for (const c of l) { const ks = Object.keys(c.items), k = ks.length === 1 ? ks[0]! : ""; o.set(k, [...(o.get(k) ?? []), c]); } return o; };
      rows.push(row(carrier, boat, "Crates are unpacked as they go in"));
      if (sh) for (const [k, list] of kinds(sh.loads.filter(free))) {
        const l = fits(list), n = Object.values(total(l)).reduce((a, b) => a + b, 0);
        rows.push(row(k ? this.iconFor(k) : "📦", k ? `${list.length} crate${list.length > 1 ? "s" : ""} of ${label(k)} ${sh.on}` : `${list.length} mixed crate${list.length > 1 ? "s" : ""} ${sh.on}`, l.length < list.length ? `Room for ${l.length} of them` : `${n} things`, "Unload", l.length > 0, () => {
          const aboard = sh.loads; if (l.some((c) => !aboard.includes(c))) { this.refreshPanel(); return; }
          sh.take(new Set(l)); done(put(l));
        }));
      }
      const m = market, dp = this.depotSpot!, near = this.stores.boxes.filter((b) => b !== this.stores.carried && b.kind !== "store" && !b.tag && free(b) && ((m && Math.hypot(b.x - m.x, b.z - m.z) < 14) || Math.hypot(b.x - dp.x, b.z - dp.z) < 8));
      for (const [k, list] of kinds(near)) {
        const l = fits(list);
        rows.push(row(k ? this.iconFor(k) : "📦", k ? `${list.length} crate${list.length > 1 ? "s" : ""} of ${label(k)} ${yard}` : `${list.length} mixed crate${list.length > 1 ? "s" : ""} ${yard}`, l.length < list.length ? `Room for ${l.length} of them` : "The empty crates stay where they are", "Bring in", l.length > 0, () => {
          if (l.some((c) => !this.stores.boxes.includes(c))) { this.refreshPanel(); return; }
          const n = put(l); for (const b of l) { b.items = {}; b.ages = {}; } this.stores.touch(); done(n);
        }));
      }
      for (const [k, n0] of Object.entries(bag)) {
        const n = Math.min(Math.floor(n0), room); if (n0 < 1 || !priceOf(k) || isParcel(k)) continue;
        rows.push(row(this.iconFor(k), `${label(k)} × ${Math.floor(n0)} in your bag`, keepsOf(k) ? `Keeps ${COOL}× longer in here` : "Keeps", "Put in", n > 0, () => {
          const m = this.depotMove(k, Math.min(n, Math.floor(bag[k] ?? 0)), this.ages[k] ?? 0); bag[k]! -= m; if (bag[k]! < 1) delete bag[k]; this.seenBag[k] = bag[k] ?? 0; done(m);
        }));
      }
      if (rows.length < 2) rows.push(row("📥", "Nothing to put in", setting.lake ? "Bring goods on a cart, in crates or in your bag" : "Bring goods in your boat, in crates or in your bag"));
    } else {
      for (const [k, n] of Object.entries(g.items)) { const m = Math.min(n, CRATE_FILL); rows.push(row(this.iconFor(k), `${label(k)} × ${n}`, fresh(k), `Take ${m}`, true, () => {
        const had = Math.floor(bag[k] ?? 0), a = g.ages[k] ?? 0, got = this.depotMove(k, -m); if (!got) return;
        if (keepsOf(k)) this.ages[k] = ((this.ages[k] ?? 0) * had + a * got) / (had + got);
        give(bag, k, got); this.seenBag[k] = bag[k] ?? 0; done(got);
      })); }
      if (!rows.length) rows.push(row("🏚️", "Nothing in it yet", `Put goods in ${from}`));
    }
    this.hud.panel(`🏚️ ${d.name} · ${net.count(isle)}/${DEPOT_ROOM}`, rows, tabs); this.tour.event("depot");
  }
  /** what this island sells of its own (the market's Goods tab) */
  private goodsRows() {
    const { isle, market: m } = this.mart, { day, hour } = this.wx, bag = this.h.inventory, tier = this.desk.goodName(), sh = this.cargoBoat(), rank = this.ranks.level("trader"), off = PERK.crateCost(rank), extra = PERK.moreCrates(rank);
    const none = () => {}, refresh = () => this.refreshPanel(), goods = GOODS[isle] ?? [];
    const rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] = [];
    const cart = () => this.cartsBy().sort((a, b) => b.holds - a.holds).find((w) => w.load.length < w.holds), by = cart();
    if (setting.lake) rows.push({ icon: by?.icon ?? "🛒", name: by ? `${by.name} · ${by.load.length}/${by.holds} crates` : "No cart of yours with room by the market", sub: by ? "Crates you buy go straight onto it" : this.ownsDepot() && this.network.room(isle) >= CRATE_FILL ? "Crates you buy go into your warehouse here" : "Crates you buy are set out beside the stall for you to load", btn: "", ok: false, go: none });
    else rows.push({ icon: "⚓", name: sh ? `${classOf(sh.spec.id)?.name ?? "Your boat"} · ${sh.hold.length + sh.deckLoad.length}/${sh.capacity} crates aboard` : "No boat of yours at this quay",
      sub: sh && sh.room > 0 ? "Crates you buy go straight aboard" : this.ownsDepot() && this.network.room(isle) >= CRATE_FILL ? "Crates you buy go into your warehouse here" : `Crates you buy are set out beside the stall for you to carry${sh ? ": she is full" : ""}`, btn: "", ok: false, go: none });
    for (const k of goods) {
      const kind = this.boxFor(k);
      const cost = crateCost(isle, k, day, hour, off), left = Math.floor(this.trade.left(isle, k, day, tier, extra) / CRATE_FILL), to = this.desk.bestSale(k);
      rows.push({ icon: this.iconFor(k), name: `${label(k)} · ${kind} of ${CRATE_FILL}`, sub: `${left ? `${left} left today` : "Sold out: more tomorrow"} · ${to.name} pays about ${to.pays} now`, btn: left ? `Buy ${cost}` : "", ok: left > 0 && this.coins >= cost, go: () => {
        if (this.coins < cost || this.trade.left(isle, k, this.wx.day, tier, extra) < CRATE_FILL) return;
        const items = { [k]: CRATE_FILL }, b = this.cargoBoat(), aboard = setting.lake ? !!cart()?.stow({ kind, items: { ...items } }) : !!b?.stow({ kind, items: { ...items } }), stored = !aboard && this.ownsDepot() && this.network.room(isle) >= CRATE_FILL && this.depotMove(k, CRATE_FILL) > 0;
        if (!aboard && !stored) this.desk.setOut(k, CRATE_FILL, kind);
        this.dealt("bought", items); this.pay(-cost); buzz(15); this.tour.event("buy-goods");
        this.hud.say(`${this.iconFor(k)} ${aboard ? (setting.lake ? "Loaded" : "Loaded aboard") : stored ? "In your warehouse" : `It's by the stall: carry it to your ${setting.lake ? "cart" : "boat"}`}`, 2); refresh();
      } });
    }
    rows.push({ icon: "🧺", name: "A few for your kitchen", sub: "One at a time, and dearer than by the crate", btn: "", ok: false, go: none });
    for (const k of goods) {
      const cost = looseCost(isle, k, day, hour), left = this.trade.left(isle, k, day, tier, extra), have = Math.floor(bag[k] ?? 0);
      if (left >= 1) rows.push({ icon: this.iconFor(k), name: `1 × ${label(k)}${have ? ` · ${have} in bag` : ""}`, sub: "", btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => {
        if (this.coins < cost || this.trade.left(isle, k, this.wx.day, tier, extra) < 1) return;
        give(bag, k, 1); this.h.showInventory(); this.dealt("bought", { [k]: 1 }); this.pay(-cost); buzz(10); refresh();
      } });
    }
    if (tier < 3) rows.push({ icon: "🤝", name: "They sell more to friends", sub: `Do ${setting.lake ? "work off this town's notice board" : `jobs for ${m?.name ?? "the island"} (📜 Jobs)`} and there are more crates for you each day`, btn: "", ok: false, go: none });
    return rows;
  }
  private pay(n: number) { if (n > 0) sfx("coins"); else if (n < 0) sfx("pay"); this.coins += n; this.refreshGoal(); this.hud.coins(this.coins); this.save(); }
  /** your ship, if it is moored within reach of the market's quay */
  private shipAtQuay() {
    const sh = this.ship, m = this.layout.market;
    return sh && m && sh.afloat && Math.hypot(sh.x - m.x, sh.z - m.z) < 26 ? sh : null;
  }
  private marketPanel(tab: "jobs" | "goods" | "sell" | "shop" | "only" | "decor" | "boats" | "up" | "crew") {
    const { isle, market: m } = this.mart, bag = this.h.inventory, icons = this.h.icons;
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    const rows: Row[] = [], go = (t: typeof tab) => () => this.open({ kind: "market", tab: t });
    const tabs: [typeof tab, string, string][] = [["sell", "🪙", "Sell"], ["goods", "📦", "Goods"], ["jobs", "📜", JOBS.slice(3)], ["shop", "🧺", "Shop"], setting.lake ? ["only", "👕", "Clothes"] : ["only", "✨", "Only here"], ["boats", "⛵", "Boats"], ["decor", "🖼️", "Home"], ["up", "🏝", "Upgrades"], ["crew", HANDS, "Hands"]];
    const tabBar = tabs.filter(([t]) => !setting.lake || !SEA_TABS.has(t) || (t === "goods" && !!GOODS[isle])).map(([t, i, n]) => ({ label: `${i} ${n}`, on: t === tab, go: go(t) }));
    const refresh = () => this.refreshPanel();
    if (tab === "up") { this.tour.event("path"); this.hud.path(`🏪 ${m?.name ?? "Market"} · upgrades`, this.pathView(), tabBar); return; }
    if (tab === "jobs") rows.push(...this.desk.rows(true));
    else if (tab === "goods") rows.push(...this.goodsRows());
    else if (tab === "sell") {
      const want = this.desk.wantRow(); if (want) rows.push(want);
      if (!Object.entries(bag).some(([k, n]) => n >= 1 && priceOf(k)) && !this.fleetIn(isle).some((b) => Object.keys(b.well?.items ?? {}).length)) rows.push({ icon: "🧺", name: "Nothing to sell yet", sub: "Fish, pick, harvest and cook, then bring it here", btn: "", ok: false, go: () => {} });
      for (const [k, n] of Object.entries(bag)) {
        const c = Math.floor(n), lot = this.trade.lot(isle, m, k, c, this.now);
        if (!lot || c < 1) continue;
        rows.push({ icon: this.iconFor(k), name: `${label(k)} × ${c}`, sub: `${+(rateAt(m, k) * this.trade.share(isle, k, this.now)).toFixed(1)} 🪙 each${this.desk.priceNote(k)}${PRESERVED.has(k) ? " · keeps: travels well" : ""}`, btn: `Sell ${lot}`, ok: true, go: () => {
          if (!((bag[k] ?? 0) >= c)) return;
          delete bag[k]; this.h.showInventory(); this.dealt("sold", { [k]: c }); this.earn("trader", lot * WORTH.loose); this.pay(lot); buzz([10, 30, 10]); this.tour.event("sell"); this.hud.say(`+${lot} 🪙`, 1); refresh();
        } });
      }
      // (straight out of the live well of a boat of yours at this quay)
      for (const b of new Set([...this.fleetIn(isle), ...(this.cargoBoat() ? [this.cargoBoat()!] : [])])) for (const [k, n] of Object.entries(b.well?.items ?? {})) {
        const lot = this.trade.lot(isle, m, k, n, this.now), w = b.well!; if (!lot || n < 1) continue;
        rows.push({ icon: this.iconFor(k), name: `${label(k)} × ${n}`, sub: `In your ${classOf(b.spec.id)!.name.toLowerCase()}'s ${this.wellHold(b).name.toLowerCase()}${this.desk.priceNote(k)}`, btn: `Sell ${lot}`, ok: true, go: () => {
          if (b.well !== w || w.items[k] !== n) { refresh(); return; }
          delete w.items[k]; delete w.ages[k]; this.dealt("sold", { [k]: n }); this.earn("trader", lot * WORTH.loose); this.pay(lot); buzz([10, 30, 10]); this.tour.event("sell"); this.hud.say(`+${lot} 🪙`, 1); this.save(); refresh();
        } });
      }
      const sh = this.cargoBoat();
      if (sh) {
        rows.push({ icon: "⚓", name: `${classOf(sh.spec.id)?.name ?? "Your ship"} · ${sh.hold.length + sh.deckLoad.length}/${sh.capacity} crates aboard`, sub: "Crates from another island sell for 30% more than loose goods; far islands pay more for jars", btn: "", ok: false, go: () => {} });
        for (const [k, n] of Object.entries(bag)) {
          if (!priceOf(k) || n < CRATE_FILL) continue;
          const here = this.trade.cargo(isle, m, [{ items: { [k]: CRATE_FILL } }], this.now);
          rows.push({ icon: "📦", name: `Pack a ${crateKind(k)} of ${CRATE_FILL} ${label(k)}`, sub: `Worth ${here} 🪙 here${sellsHere(isle, k) ? ", no more than loose: they have their own" : ""}`, btn: "Load", ok: sh.room > 0, go: () => {
            if (!sh.stow({ kind: crateKind(k), items: { [k]: CRATE_FILL } })) return;
            bag[k]! -= CRATE_FILL; if (bag[k]! < 1) delete bag[k]; this.h.showInventory(); buzz(15); this.tour.event("load"); this.save(); refresh();
          } });
        }
        // (the crates of a delivery job stay aboard: they aren't yours to sell)
        const job = (c: Cargo) => Object.keys(c.items).some(isParcel), all = [...sh.hold, ...sh.deckLoad].filter((c) => !job(c) && c.kind !== "chest" && Object.keys(c.items).some((k) => priceOf(k)));
        const sell = (name: string, icon: string, sub: string, list: Cargo[]) => {
          const v = this.trade.cargo(isle, m, list, this.now);
          rows.push({ icon, name, sub, btn: `Sell ${v}`, ok: true, go: () => {
            const aboard = [...sh.hold, ...sh.deckLoad]; if (list.some((c) => !aboard.includes(c))) { refresh(); return; }
            const items: Record<string, number> = {}; for (const c of list) for (const [k, n] of Object.entries(c.items)) items[k] = (items[k] ?? 0) + n;
            sh.takeAll(new Set(list)); this.dealt("sold", items); this.earn("trader", v * WORTH.cargo); this.pay(v); buzz([10, 30, 10, 30]); this.tour.event("sell"); this.hud.say(`+${v} 🪙`, 1.4); refresh();
          } });
        };
        // (each kind of thing by itself, so what sells better on the next island can stay aboard)
        const groups = new Map<string, Cargo[]>();
        for (const c of all) { const ks = Object.keys(c.items), k = ks.length === 1 ? ks[0]! : ""; groups.set(k, [...(groups.get(k) ?? []), c]); }
        for (const [k, list] of groups) sell(k ? `${list.length} ${list.every((c) => c.kind === list[0]!.kind) ? list[0]!.kind : "crate"}${list.length > 1 ? "s" : ""} of ${label(k)}` : `${list.length} mixed crate${list.length > 1 ? "s" : ""}`, k ? this.iconFor(k) : "📦",
          k ? `Aboard${this.desk.priceNote(k)}${sellsHere(isle, k) ? " · nothing extra for the crate: they have their own" : ""}` : "Aboard, several things in each", list);
        if (groups.size > 1) sell(`Everything aboard (${all.length} crates)`, "💰", m?.name ? `At ${m.name}'s prices` : "", all);
      } else if (this.ship && this.ship.carries && !this.fleetIn(isle).includes(this.ship)) rows.push({ icon: "⚓", name: "Bring your ship to this quay to load crates", sub: "Moor within sight of the stall", btn: "", ok: false, go: () => {} });
      // the carts standing by (game/wagon.ts, game/cart.ts): their crates of goods, each kind by itself, crate and all
      const by = this.cartsBy(), extra = PERK.crateSale(this.ranks.level("trader"));
      for (const w of by) {
        const goods = w.load.filter((b) => !b.tag && b.kind !== "chest" && Object.entries(b.items).some(([k, n]) => n >= 1 && priceOf(k)) && !Object.keys(b.items).some(isParcel)), groups = new Map<string, (typeof w.load)[number][]>();
        rows.push({ icon: w.icon, name: `${w.name} · ${w.load.length}/${w.holds} crates`, sub: goods.length ? "Goods in crates sell for 30% more than loose ones" : "Bring crates of goods on it: they sell for 30% more than loose ones", btn: "", ok: false, go: () => {} });
        for (const b of goods) { const ks = Object.keys(b.items).filter((k) => b.items[k]! >= 1), k = ks.length === 1 ? ks[0]! : ""; groups.set(k, [...(groups.get(k) ?? []), b]); }
        const sell = (name: string, icon: string, sub: string, list: (typeof w.load)[number][]) => {
          const v = Math.round(this.trade.cargo(isle, m, list, this.now) * extra);
          rows.push({ icon, name, sub, btn: `Sell ${v}`, ok: true, go: () => {
            if (list.some((b) => !w.load.includes(b))) { refresh(); return; }
            const items: Record<string, number> = {}; for (const b of list) for (const [k, n] of Object.entries(b.items)) items[k] = (items[k] ?? 0) + n;
            w.sell(new Set(list)); this.dealt("sold", items); this.earn("trader", v * WORTH.cargo); this.pay(v); buzz([10, 30, 10, 30]); this.tour.event("sell"); this.tour.event("sell-load"); this.hud.say(`+${v} 🪙`, 1.4); this.scanT = 0; refresh();
          } });
        };
        const count = (list: (typeof w.load)[number][], k: string) => list.reduce((n, b) => n + Math.floor(b.items[k] ?? 0), 0);
        for (const [k, list] of groups) { const s = list.length > 1 ? "s" : ""; sell(k ? `${label(k)} × ${count(list, k)}` : `${list.length} mixed crate${s}`, k ? this.iconFor(k) : "📦", `${list.length} crate${s}, sold with what's in ${s ? "them" : "it"}${k ? this.desk.priceNote(k) : ""}`, list); }
        if (groups.size > 1) sell(`Everything on it (${goods.length} crates)`, "💰", "The whole load", goods);
      }
      // your warehouse here, a crate at a time
      if (this.ownsDepot()) {
        const g = this.network.at(isle).items, l = Object.entries(g).filter(([k]) => priceOf(k));
        if (l.length) rows.push({ icon: "🏚️", name: "In your warehouse here", sub: "Sold a crate at a time: leave the rest until the price is back", btn: "", ok: false, go: () => {} });
        for (const [k, n] of l) {
          const c = Math.min(n, CRATE_FILL), full = c === CRATE_FILL, v = full ? this.trade.cargo(isle, m, [{ items: { [k]: c } }], this.now) : this.trade.lot(isle, m, k, c, this.now);
          rows.push({ icon: this.iconFor(k), name: `${label(k)} × ${n}`, sub: `In store${this.desk.priceNote(k)}`, btn: `Sell ${c} · ${v}`, ok: true, go: () => {
            if ((g[k] ?? 0) < c || !this.depotMove(k, -c)) return;
            this.dealt("sold", { [k]: c }); this.earn("trader", v * (full ? WORTH.cargo : WORTH.loose)); this.pay(v); buzz([10, 30, 10]); this.tour.event("sell"); this.hud.say(`+${v} 🪙`, 1); refresh();
          } });
        }
      }
      // what isn't goods: spare seeds, garden things and house things
      const spare: Row[] = [];
      for (const [k, n] of Object.entries(bag)) { const pr = buyBack(k), c = Math.floor(n); if (pr && c >= 1) spare.push({ icon: this.iconFor(k), name: `${k} × ${c}`, sub: `${pr} 🪙 each`, btn: `Sell ${pr}`, ok: true, go: () => {
        if (!((bag[k] ?? 0) >= 1)) return;
        bag[k]! -= 1; if (bag[k]! < 1) delete bag[k]; this.h.showInventory(); this.toolUi(); this.pay(pr); buzz(10); refresh();
      } }); }
      // (one of each find is kept for the collection)
      for (const id of Object.keys(this.decor.own)) { const d = itemOf(id), pr = d ? decorBack(d) : 0, c = Math.min(this.decor.free(id), (this.decor.own[id] ?? 0) - (d?.collect ? 1 : 0)); if (d && pr && c > 0) spare.push({ icon: d.icon, name: `${d.name} × ${c}`, sub: `${pr} 🪙 each · not put up at home`, btn: `Sell ${pr}`, ok: true, go: () => {
        if (this.decor.free(id) < 1) return;
        if ((this.decor.own[id]! -= 1) < 1) delete this.decor.own[id];
        this.pay(pr); buzz(10); refresh();
      } }); }
      if (spare.length) rows.push({ icon: "🧹", name: "Things you have spare", sub: "Seeds, garden and house things, bought back one at a time", btn: "", ok: false, go: () => {} }, ...spare);
    } else if (tab === "shop") {
      // this island's tools and food-keeping upgrades first, then its seeds and salt
      for (const t of TOOLS.filter((x) => x.isle === isle)) rows.push({
        icon: t.icon, name: t.name, sub: this.kit.has(t.id) ? "✓ In your kit" : `${t.use}${this.rankNote(t.id)}`, btn: this.kit.has(t.id) || this.waitRank(t.id) ? "" : `Buy ${t.price}`,
        ok: this.coins >= t.price, go: () => this.buyTool(t.id),
      });
      for (const d of DEEDS.filter((x) => x.isle === isle)) rows.push({
        icon: d.icon, name: d.name, sub: this.deeds().has(d.id) ? "✓ Yours" : `${d.blurb}${this.rankNote(d.id)}`, btn: this.deeds().has(d.id) || this.waitRank(d.id) ? "" : `Buy ${d.price}`,
        ok: this.coins >= d.price, go: () => this.buyDeed(d),
      });
      const now = (item: string) => { const c = CROPS.find((x) => x.seed === item); return c && !inSeason(c.crop, sky.season) ? 1 : 0; }; // (seeds to plant now come first)
      for (const g of [...(SHOP[isle] ?? [])].sort((a, b) => now(a.item) - now(b.item))) {
        const have = Math.floor(bag[g.item] ?? 0);
        rows.push({ icon: icons[g.item] ?? "•", name: `${g.item}${have ? ` · ${have} in bag` : ""}`, sub: g.item === "Salt" ? useOf("Salt") || "Salt a barrel of fish so it keeps · or dry fish with it" : g.item === "Compost" ? "Plant with it: seeds grow twice as fast" : g.item === JUG ? useOf(JUG) : `${seedNote(g.item)} · plant with the 🌱 trowel`,
          btn: `Buy ${g.price}`, ok: this.coins >= g.price, go: () => { if (this.coins < g.price) return; give(bag, g.item, 1); this.h.showInventory(); this.pay(-g.price); buzz(10); this.tour.event("buy-seed"); refresh(); } });
        if (g.item !== JUG && this.coins >= g.price * 5) rows.push({ icon: icons[g.item] ?? "•", name: `5 × ${g.item}`, sub: "", btn: `Buy ${g.price * 5}`, ok: true, go: () => { if (this.coins < g.price * 5) return; give(bag, g.item, 5); this.h.showInventory(); this.pay(-g.price * 5); buzz(10); this.tour.event("buy-seed"); refresh(); } });
      }
      for (const a of LIVESTOCK[isle] ?? []) rows.push({ icon: BEASTS[a.kind].icon, name: `A ${BEASTS[a.kind].name}`, sub: `${WHAT_FOR[a.kind]} · you carry it home`, btn: `Buy ${a.price}`, ok: this.coins >= a.price, go: () => this.buyBeast(a.kind, a.price) });
      for (const e of EMPTY_BOXES) { const H = HOLDS[e.kind]; rows.push({ icon: H.icon, name: `Empty ${H.name.toLowerCase()}`, sub: `Holds ${H.cap}: ${e.kind === "crate" ? "produce, meals, jars, seeds" : e.kind === "barrel" ? `the catch, and salt to keep it${setting.survival ? ", or water to drink" : ""}` : "olive oil"} · sent to your home isle`, btn: `Buy ${e.price}`, ok: this.coins >= e.price, go: () => {
        if (this.hostBuys() || this.coins < e.price) return;
        this.sendHome(e.kind); this.pay(-e.price); buzz(10); this.hud.say(`${H.icon} ${H.name} sent home: it'll be by your kitchen`, 2.4); refresh();
      } }); }
      // for your home isle: saplings, bushes, flower seeds, fences, paths and garden furniture (game/yard.ts)
      const yard = YARD.filter((y) => y.isles.includes(isle) && !y.only);
      if (yard.length) rows.push({ icon: "🌳", name: "For your home isle", sub: "Plant and set them out in 🔨 Build (or with the 🌳 spade)", btn: "", ok: false, go: () => {} });
      for (const y of yard) {
        const have = Math.floor(bag[y.item] ?? 0), many = y.kind === "fence" || y.kind === "path" || y.kind === "flower" ? 5 : 0;
        const buy = (n: number) => () => { if (this.coins < y.price * n) return; give(bag, y.item, n); this.h.showInventory(); this.pay(-y.price * n); buzz(10); this.tour.event("buy-yard"); if (!this.kit.yard || !(bag[this.kit.yard]! >= 1)) this.kit.yard = y.item; this.toolUi(); refresh(); };
        rows.push({ icon: y.icon, name: `${y.item}${have ? ` · ${have} in bag` : ""}`, sub: y.blurb, btn: `Buy ${y.price}`, ok: this.coins >= y.price, go: buy(1) });
        if (many && this.coins >= y.price * many) rows.push({ icon: y.icon, name: `${many} × ${y.item}`, sub: "", btn: `Buy ${y.price * many}`, ok: true, go: buy(many) });
      }
      const elsewhere = TOOLS.filter((t) => t.isle && t.isle !== isle && !this.kit.has(t.id));
      if (elsewhere.length) rows.push({ icon: "🧭", name: setting.lake ? "Sold in other towns" : "Sold on other islands", sub: elsewhere.map((t) => `${t.icon} ${t.name}: ${ISLE_NAME[t.isle!]}`).join(" · "), btn: "", ok: false, go: () => {} });
      if (!rows.length) rows.push({ icon: "🧺", name: "Nothing for sale here", sub: "", btn: "", ok: false, go: () => {} });
    } else if (tab === "only") {
      // what this island makes and no other sells: clothes, things for the house, a piece for the garden
      const head = (icon: string, name: string, sub: string) => rows.push({ icon, name, sub, btn: "", ok: false, go: () => {} });
      if (!setting.lake) head("👕", "Clothes", "They fit everybody. Change any time in ☰ 🧑 My character");
      for (const g of SPECIALS.filter((x) => x.isle === isle)) {
        const own = hasGarment(g.kind), on = own && wears(playerLook(), g.kind);
        rows.push({ icon: g.icon, name: g.name, sub: on ? "✓ You are wearing it" : own ? "✓ In your wardrobe" : g.blurb, btn: on ? "" : own ? "Wear" : `Buy ${g.price}`, ok: own || this.coins >= g.price, go: () => {
          if (!own) { if (this.coins < g.price) return; buyGarment(g.kind); this.pay(-g.price); }
          saveLook({ ...playerLook(), ...g.wear }); buzz([15, 30, 15]); this.hud.say(`${g.icon} ${g.name}: it suits you!`, 2.2); refresh();
        } });
      }
      const house = DECOR.filter((d) => d.only === isle);
      if (house.length) head("🏠", "For your house", "Put them up at home in 🔨 Build");
      rows.push(...this.decorShopRows(house));
      const yard = YARD.filter((y) => y.only && y.isles.includes(isle));
      if (yard.length) head("🌳", "For your garden", "Set it out on your home isle in 🔨 Build");
      for (const y of yard) { const have = Math.floor(bag[y.item] ?? 0); rows.push({ icon: y.icon, name: `${y.item}${have ? ` · ${have} in bag` : ""}`, sub: y.blurb, btn: `Buy ${y.price}`, ok: this.coins >= y.price, go: () => { if (this.coins < y.price) return; give(bag, y.item, 1); this.h.showInventory(); this.pay(-y.price); buzz(10); this.tour.event("buy-yard"); refresh(); } }); }
      if (!setting.lake) head("🧭", "On the other islands", (["skerry", "porto", "highfield", "vinara"] as const).filter((i) => i !== isle).map((i) => `${ISLE_NAME[i]}: ${SPECIALS.find((g) => g.isle === i && TOPS.some((t) => t.kind === g.kind))!.name.toLowerCase()}, ${DECOR.find((d) => d.only === i)!.name.toLowerCase()}`).join(" · "));
    } else if (tab === "decor") {
      rows.push(...this.decorShopRows(DECOR.filter((d) => d.price && !d.fair && !d.only)));
      // your best catches, mounted on an oak plaque for the wall
      const book = readBook();
      for (const sp of SPECIES.filter((x) => book[x.name])) {
        const cm = book[sp.name]!.best, have = this.decor.mountOf(sp.name), pr = mountPrice(cm), same = have === `fish:${sp.name}@${cm}`;
        rows.push({ icon: sp.icon, name: `Mount your ${sp.name.toLowerCase()} · ${cm} cm`, sub: same ? "✓ On its plaque: put it up at home in 🔨 Build" : have ? `You have a smaller one mounted: this is your new best` : "Your best catch, on an oak plaque for the wall",
          btn: same ? "" : `Mount ${pr}`, ok: this.coins >= pr, go: () => { if (this.coins < pr) return; this.swapMount(sp.name, `fish:${sp.name}@${cm}`); this.pay(-pr); buzz([20, 40, 20]); this.hud.say(`${sp.icon} Your ${sp.name.toLowerCase()} is mounted! Put it up at home in 🔨 Build`, 2.6); refresh(); } });
      }
      if (!Object.keys(book).length) rows.push({ icon: "🎣", name: "Catch something worth mounting", sub: "Your best of each kind can be mounted here", btn: "", ok: false, go: () => {} });
    } else if (tab === "boats") {
      rows.push(...this.boatRows());
    } else if (tab === "crew") {
      const sh = this.ship, need = classOf(sh?.spec.id)?.crew ?? 0;
      if (!setting.lake) rows.push({ icon: "🧑‍✈️", name: `Hire a hand · ${CREW_FEE} 🪙`, sub: sh ? `${sh.crew} aboard${need ? `, ${need} needed to sail her` : sh.spec.id === "smack" ? ": the sailboat has no berth for a hand, a bigger ship does" : " · they hold her course while you walk the deck"}` : "You need a ship first",
        btn: "Hire", ok: !!sh && !classOf(sh.spec.id)?.solo && sh.crew < Math.max(need, 1) + 1 && this.coins >= CREW_FEE, go: () => this.hire() });
      rows.push(...this.helperRows());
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
    if (this.laid?.id === "merchant") crew = this.laid.crew;
    const big = this.rest.find((b) => b.spec.id === "merchant"); if (big) crew = big.crew;
    return { deeds: this.deeds(), ship, laid: this.laid?.id ?? null, fleet: this.rest.map((b) => b.spec.id!), had: [...this.had], crew, coins: Math.floor(this.coins), clothes: this.clothes, rod: this.rod, tools: new Set(this.kit.own), ranks: this.ranks.levels, lean: this.ranks.lean() };
  }
  /** standing at your house, or at a market */
  private where() {
    const p = this.who, hm = this.layout.home, m = this.mart.market, b = this.layout.berth, d = this.property ? this.layout.estate?.dock : undefined;
    const home = !!this.property && !!hm && Math.hypot(hm.x - p.x, hm.z - p.z) < 9, market = !!m && Math.hypot(m.x - p.x, m.z - p.z) < 5;
    // (your own dock: from the jetty's root out along the pier; any quay a ship berths at)
    const [dx, dz] = (d && this.layout.grounds?.plain("dock", p.x, p.z)) ?? [p.x, p.z]; // (wherever the dock is now)
    const dock = !!d && dx > d.x0 - 12 && dx < d.x1 + 5 && Math.abs(dz - d.z) < 10;
    return { home, market, dock, boats: this.layout.harbours ? !!this.harbourHere() : !!b && (home || market || dock || Math.hypot(b.x - p.x, b.z - p.z) < 7) };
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
      const here = !s.isle || s.isle === this.mart.isle;
      if (s.kind === "tool") return w.market && here ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyTool(s.id as ToolId) } : { btn: here ? "At market" : `At ${ISLE_NAME[s.isle!]}`, ok: false, go: () => {} };
      if (s.kind === "deed" && s.isle) return w.market && here ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyDeed(DEEDS.find((d) => d.id === s.id)!) } : { btn: `At ${ISLE_NAME[s.isle]}`, ok: false, go: () => {} };
      if (s.kind === "deed") return w.home || w.market || (s.id.startsWith("dock") && w.boats) ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyDeed(DEEDS.find((d) => d.id === s.id)!) } : { btn: "At home", ok: false, go: () => {} };
      if (s.kind === "clothes") return w.market ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyClothes(s.id) } : { btn: "At market", ok: false, go: () => {} };
      if (s.kind === "rod") return w.market ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyRod(rodTier(s.id)) } : { btn: "At market", ok: false, go: () => {} };
      if (this.layout.harbours && (s.kind === "boat" || s.kind === "crew")) {
        const h = this.harbourHere(), c = classOf(s.kind === "crew" ? "merchant" : s.id)!, there = !!h?.sells.includes(c.id), b = this.boats.find((o) => o.spec.id === c.id && o.spec.owned);
        if (!there || (s.kind === "crew" && (!b || !this.fleetIn(h!.isle).includes(b)))) return { btn: `At ${this.homeOf(c)?.name ?? "the port"}`, ok: false, go: () => {} };
        return s.kind === "crew" ? { btn: `Hire ${CREW_FEE}`, ok: this.coins >= CREW_FEE, go: () => this.hire(b) } : { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyBoat(c, cost) };
      }
      if (s.kind === "boat") return w.boats ? { btn: `Buy ${cost}`, ok: this.coins >= cost, go: () => this.buyBoat(classOf(s.id)!, cost) } : { btn: "At a dock", ok: false, go: () => {} };
      const sh = this.ship;
      return w.market && sh?.spec.id === "merchant" ? { btn: `Hire ${CREW_FEE}`, ok: this.coins >= CREW_FEE, go: () => this.hire() } : { btn: "At market", ok: false, go: () => {} };
    };
    const show = this.pathOpen ?? now;
    return {
      coins: Math.floor(this.coins), share: doneShare(h),
      next: n ? { icon: n.icon, name: n.name, cost: costNow(n, h) } : null,
      chapters: CHAPTERS.map((c) => {
        const p = c.id === "start" || c.id === "home" ? null : c.id, l = p ? this.ranks.level(p) : 0, R = p ? RANKS[p] : null;
        const got = c.steps.filter((s) => owns(s, h)).length;
        return {
          icon: c.icon, title: c.title, blurb: c.blurb, state: got === c.steps.length ? "done" as const : c.id === now ? "now" as const : "later" as const,
          open: show === c.id, have: got, all: c.steps.length, toggle: () => { this.pathOpen = show === c.id ? "" : c.id; this.refreshPanel(); },
          rank: R && p ? {
            level: l, name: R.names[l]!, share: this.ranks.share(p),
            to: l < TOP ? `${Math.max(1, Math.ceil(AT[l + 1]! - this.ranks.points[p]))} points to ${R.names[l + 1]}` : "The top rank",
            adds: R.adds.flatMap((a, i) => (a ? [{ text: a, name: R.names[i]!, got: i <= l }] : [])),
          } : undefined,
          steps: c.steps.map((s) => {
            const st = stateOf(s, h), cost = costNow(s, h), v = st === "own" || st === "locked" ? { btn: "", ok: false, go: () => {} } : verdict(s);
            const mine = s.kind === "boat" ? tradedFor(classOf(s.id)!, ships(h)) : null;
            const note = st === "locked" ? `${waitsFor(s, h)} · ${cost} 🪙`
              : s.kind === "boat" && mine && cost < s.price ? `${s.price - cost} 🪙 off for your ${mine.name.toLowerCase()}`
              : s.kind === "crew" ? `${CREW_FEE} 🪙 a hand` : "";
            return { icon: s.icon, name: s.name, cost, state: st, note, unlocks: s.unlocks, where: whereToBuy(s), ...v };
          }),
        };
      }),
    };
  }
  // ── the road maps (roads.ts) ──
  private pinned = new Pinned(); private badgeT = 0;
  /** every way up there is here, and how far along each you are */
  private roads(): Road[] {
    const v = this.pathView(), lv = this.ranks.levels, out: Road[] = [];
    const items = (k: number) => v.chapters[k]!.steps.map((s): RoadItem => ({ icon: s.icon, name: s.name, state: s.state, note: s.state === "locked" ? s.note : `${s.cost} 🪙${s.note ? ` · ${s.note}` : ""}`, does: s.unlocks, where: s.where, ...(/^(Buy|Hire)/.test(s.btn) ? { btn: s.btn, ok: s.ok, go: s.go } : {}) }));
    const bought = (id: ChapterId) => { const k = CHAPTERS.findIndex((c) => c.id === id), c = CHAPTERS[k]; if (c?.steps.length) out.push(buyRoad(id, c.title, c.icon, c.blurb, items(k))); };
    bought("start");
    CHAPTERS.forEach((c, k) => { if (c.id !== "start" && c.id !== "home") out.push(rankRoad(c.id, this.ranks.points[c.id], lv[c.id], c.steps, items(k))); });
    out.push(greatRoad(lv.fisher + lv.farmer + lv.trader));
    const own = this.extras.flatMap((x) => x.road?.(this.pctx) ?? []);
    for (const r of own) for (const i of r.more?.items ?? []) if (i.go) { const go = i.go; i.go = () => { go(); buzz(10); this.refreshPanel(); }; }
    out.push(...own);
    if (this.arms) for (const id of Object.keys(SKILLS) as SkillId[]) out.push(skillRoad(id, this.arms, "Sold at the smithies"));
    for (const i of TRADING) out.push(nameRoad(i, ISLE_NAME[i] ?? i, this.desk.rep(i)));
    bought("home");
    if (out[0]!.at >= out[0]!.of) out.push(out.shift()!); // (done with: out of the way)
    return out;
  }
  /** the road on the badge: the one you chose, or the work you do most just now */
  private roadShown(all: Road[]) { return all.find((r) => r.id === this.pinned.id) ?? all.find((r) => r.id === this.ranks.lean())!; }
  private roadsPanel(id: string | null) {
    const all = this.roads(), h = this.holdings(), n = nextStep(h), cost = n ? costNow(n, h) : 0, shown = this.roadShown(all), go = (i: string | null) => this.open({ kind: "roads", id: i });
    this.hud.roads({ roads: all, pick: all.find((r) => r.id === id) ?? null, shown: shown.id, pinned: this.pinned.id === shown.id, go,
      pin: (i) => { this.pinned.set(this.pinned.id === i ? "" : i); buzz(10); this.badge(); this.refreshPanel(); },
      next: n ? { icon: n.icon, name: n.name, note: cost <= this.coins ? `You can afford it! ${whereToBuy(n)}` : `${cost - Math.floor(this.coins)} 🪙 to go`, share: Math.min(1, this.coins / Math.max(1, cost)), go: () => go(CHAPTERS.find((c) => c.steps.includes(n))!.id) } : null });
  }
  private badge() { const r = setting.roads ? this.roadShown(this.roads()) : null; this.hud.badge(r && { icon: r.icon, name: r.id.startsWith("skill-") ? `${r.title}: ${r.rank.toLowerCase()}` : r.id.startsWith("name-") ? `${r.rank}, ${r.title}` : r.rank, share: r.share }); }
  /** the part of the upgrades unfolded (null: the one with your goal; "": none) */
  private pathOpen: ChapterId | "" | null = null;
  /**
   * The boat list: your dock and what it takes, then every boat from the smallest up. A boat too long for the dock you have
   * can't be bought: her row says which dock she needs, and that dock's row stands over hers.
   */
  private boatRows() {
    type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
    const h = this.holdings(), w = this.where(), lvl = dockLevel(h.deeds), dock = DOCKS[lvl - 1]!, mine = ships(h), rows: Row[] = [], none = { btn: "", ok: false, go: () => {} };
    const m = (n: number) => `${Math.round(n)} m`;
    rows.push({ icon: "⚓", name: `Your dock: ${dock.name.toLowerCase()}`, sub: `Boats up to ${m(dock.fits)} long can lie here${w.boats ? "" : ". Buy at your dock, a harbour quay or a market"}`, ...none });
    let shown = lvl;
    for (const c of FLEET) {
      const own = c.id === "rowboat" || mine.includes(c.id), behind = !own && past(c, mine), was = tradedFor(c, mine);
      for (; shown < c.dock && !own && !behind; shown++) { // the docks between yours and the one she needs
        const d = DOCKS[shown]!, deed = DEEDS.find((e) => e.id === d.id)!, locked = !!deed.needs && !h.deeds.has(deed.needs), wait = !!this.waitRank(deed.id);
        rows.push({ icon: deed.icon, name: `${d.name} · ${deed.price} 🪙`, sub: `Makes your dock take boats up to ${m(d.fits)}${locked ? `. First: ${DEEDS.find((e) => e.id === deed.needs)!.name.toLowerCase()}` : this.rankNote(deed.id)}`,
          btn: locked || wait ? "" : w.boats ? `Build ${deed.price}` : "At a dock", ok: !locked && !wait && w.boats && this.coins >= deed.price, go: () => this.buyDeed(deed) });
      }
      const name = `${c.name} · ${m(c.len)}`;
      if (own) {
        if (this.laid?.id === c.id) {
          rows.push({ icon: c.icon, name, sub: "✓ Yours, laid up in the boatyard with all that's aboard", btn: w.boats && this.layout.berth ? "Take her out" : "At a dock", ok: w.boats && !!this.layout.berth, go: () => this.swapShips() });
          continue;
        }
        const away = c.id !== "rowboat" && !this.ship;
        rows.push({ icon: c.icon, name, sub: c.id === "rowboat" ? "✓ Yours, on the beach" : away ? "✓ Yours, moored at another island" : "✓ Yours, moored at this island", btn: away && w.boats && this.layout.berth ? "Bring here" : "", ok: away,
          go: () => { if (saves.visit.on || !this.fetchShip()) return; this.save(); buzz(15); this.hud.say(`⚓ Your ${c.name.toLowerCase()} is at the ${this.property ? "dock" : "quay"}`, 2.6); this.refreshPanel(); } });
      } else if (behind) rows.push({ icon: c.icon, name, sub: "Behind you: you have gone on to a bigger one", ...none });
      else {
        const cost = shipCost(c, mine), fits = c.dock <= lvl, wait = !!this.waitRank(c.id);
        rows.push({ icon: fits && !wait ? c.icon : "🔒", name, sub: `${wait ? `${cost} 🪙${this.rankNote(c.id)}` : fits ? "✓ Fits your dock" : `${cost} 🪙 · needs the ${DOCKS[c.dock - 1]!.name.toLowerCase()}`} · ${c.blurb}${cost < c.price ? ` · ${c.price - cost} 🪙 off for your ${was!.name.toLowerCase()}` : mine.length ? " · you keep your other ship too" : ""}`,
          btn: wait ? "" : !fits ? "Dock too small" : w.boats ? `Buy ${cost}` : "At a dock", ok: fits && !wait && w.boats && this.coins >= cost, go: () => this.buyBoat(c, cost) });
      }
    }
    return rows;
  }
  /** land or a building was bought by the host, online: it stands here too */
  private deedCame(id: string) {
    const owned = this.deeds(), pr = this.property; if (owned.has(id) || !(gearOf(id) || DEEDS.some((d) => d.id === id))) return;
    owned.add(id); if (id === "bigcan") { this.kit.big = true; this.kit.own.add("can"); this.toolUi(); }
    if (pr && !gearOf(id)) { this.addPlots(); this.placePieces(); pr.build(); this.estateBoats(); this.clearShip(); }
    if (gearOf(id)) this.armKit(); this.refreshGoal(true); if (!saves.visit.on) this.save(); this.refreshPanel();
  }
  /** buy land or a building: built at once if your home is on this island, else kept in the save for when you're back */
  private buyDeed(d: Deed) {
    if (this.hostBuys()) return;
    const pr = this.property, owned = this.deeds();
    if (this.coins < d.price || owned.has(d.id) || (d.needs && !owned.has(d.needs)) || (d.isle && d.isle !== this.mart.isle) || this.waitRank(d.id)) return;
    owned.add(d.id); this.coins -= d.price; this.hud.coins(this.coins);
    let news = "";
    if (isHelper(d.id)) { this.helpers.hire(d.id, this.workDay); if (d.id === "captain") { this.helpers.route = bestRoute(this.trade, this.workDay, (i) => this.desk.goodName(i)); this.helpers.save(); this.captainsShip(); } this.tour.event("helper"); }
    if (d.id === "bigcan") { this.kit.big = true; this.kit.own.add("can"); this.kit.water = this.kit.canSize; this.toolUi(); }
    if (pr) {
      const was = pr.estate?.level ?? 0;
      this.addPlots();
      this.placePieces();
      pr.build();
      this.estateBoats(); this.clearShip();
      const now = pr.estate?.level ?? 0;
      if (now > was) news = ESTATE_NEWS[now] ?? "";
      if (setting.lake && d.id === "wagon") news = "It stands across the road from your house, horses and all.";
      const dk = DOCKS.find((o) => o.id === d.id);
      if (dk) news = `Boats up to ${dk.fits} m can lie at your dock now.`;
      const G = this.layout.grounds;
      if (G && this.waiting().some((id) => G.fresh(id))) news += `${news ? " " : ""}Put it where you like: 🔨 Build, then 📦 in the strip.`;
    }
    this.save();
    if (!pr) this.saveDeeds(owned);
    this.tellDo("deed", this.who.x, this.who.z, { id: d.id });
    this.refreshGoal(); this.hud.coins(this.coins);
    buzz([20, 40, 20]); this.tour.event("buy-land"); this.hud.say(`${d.icon} ${d.name} ${d.id === "farmhand" || d.id === "deckhand" || (setting.lake && d.id === "captain") ? "hired" : "is yours"}!${pr || d.id === "bigcan" ? "" : d.id === "bedroll" ? (setting.lake ? " It's in your 🎒 pack: lay it out on dry land, or on your boat's deck" : " Lay it out on any island after dark") : d.id.startsWith("depot-") ? (setting.lake ? " It stands by the market" : " It's the stone store by the market") : isHelper(d.id) ? ` ${HELPERS[d.id].name} starts today: see ${HANDS} Hands` : " It waits for you at home"}${news ? ` ${news}` : ""}`, news ? 5 : 2); this.refreshPanel();
  }
  /** a tool from this island's market: in your kit, and in your hand */
  private buyTool(id: ToolId) {
    if (this.hostBuys()) return;
    const t = toolOf(id);
    if (!t || this.kit.has(id) || this.coins < t.price || (t.isle && t.isle !== this.mart.isle) || this.waitRank(id)) return;
    this.kit.own.add(id); this.tellDo("tool", this.who.x, this.who.z, { id }); this.pay(-t.price); this.tour.event("buy-tool"); buzz([20, 40, 20]);
    if (id === "can") this.kit.water = this.kit.canSize;
    this.holdTool(id);
    this.hud.say(`${t.icon} The ${t.name.toLowerCase()} is yours! ${t.use}`, 2.6);
    this.refreshPanel();
  }
  /** a better rod: in hand at once (the one before it goes back to the teller) */
  private buyRod(tier: number) {
    if (this.hostBuys()) return;
    const r = RODS[tier]!;
    if (tier <= this.rod || this.coins < r.price || tier > this.rod + 1 || this.waitRank(r.id)) return;
    this.rod = tier; this.fishing.rod = r;
    this.pay(-r.price); buzz([20, 40, 20]); this.tour.event("buy-rod");
    this.hud.say(`${r.icon} The ${r.name.toLowerCase()} is yours! ${r.blurb}`, 3);
    this.refreshPanel();
  }
  /** what to plant when: the crops in season first, each with its seasons, what it sells for and what it is for */
  private calendarPanel() {
    const now = sky.season, se = seasonOf(now), l = this.ranks.level("farmer"), none = { btn: "", ok: false, go: () => {} };
    const rows = [...CROPS].sort((a, b) => +inSeason(b.crop, now) - +inSeason(a.crop, now)).map((c) => ({
      icon: c.icon, name: `${c.crop}${inSeason(c.crop, now) ? " · in season" : ""}`,
      sub: `${seasonsText(c)} · ${c.gives > 1 ? `${c.gives} a picking, ` : ""}${c.price} 🪙${c.gives > 1 ? " each" : ""}, fine ${c.price * FINE_PRICE} 🪙${c.again ? " · crops again" : ""} · ${c.use}`, ...none }));
    const pc = (fed: boolean) => Math.round(fineChance("Basil", 0, 1, fed, PERK.fine(l)) * 100);
    rows.unshift({ icon: "✨", name: "How to grow fine ones", sub: `Pick in season from a plant you kept watered: ${pc(false)}% come up fine, ${pc(true)}% with compost. They sell for twice as much`, ...none });
    this.hud.panel(`🗓️ Planting calendar · ${se.icon} ${se.name}`, rows);
  }
  /** every creature in these waters: the ones you've caught with your biggest, the rest still to find (and the rod they want) */
  private bookPanel() {
    const book = readBook(), got = SPECIES.filter((s) => book[s.name]).length, run = new Set(running(this.seaNow, this.rod, 99));
    const home = (s: Species) => (s.water === "sea" ? "🌊 Sea · " : s.water ? "🏞️ Lakes and rivers · " : "");
    const rows = SPECIES.map((s) => {
      const e = book[s.name], need = RODS[s.rod]!;
      if (e) return { icon: s.icon, name: s.name, sub: `${home(s)}${run.has(s) ? "🔥 Running now · " : ""}${s.note} · ${whenRuns(s)} · best ${e.best} cm · caught ${e.n}`, btn: "", ok: false, go: () => {} };
      const where = s.shallow !== undefined ? "the shallows" : s.deep >= 6 ? `water over ${Math.round(s.deep)} m deep, out past the shelf` : `water over ${s.deep} m deep`;
      return { icon: "❔", name: run.has(s) ? "Not caught yet · 🔥 running now" : "Not caught yet", sub: `${home(s)}${s.rod > this.rod ? `Needs the ${need.name.toLowerCase()} · ` : ""}lives in ${where} · ${whenRuns(s)}`, btn: "", ok: false, go: () => {} };
    });
    rows.unshift({ icon: "🌊", name: pace(this.seaNow), sub: `Running now: ${this.runText()}. Big fish fill more of your bag, a prize one most of all`, btn: "", ok: false, go: () => {} });
    rows.unshift({ icon: RODS[this.rod]!.icon, name: `Your rod: ${RODS[this.rod]!.name}`, sub: `${RODS[this.rod]!.blurb} · casts ${RODS[this.rod]!.reach} m`, btn: "", ok: false, go: () => {} });
    this.hud.panel(`📖 Catch book · ${got}/${SPECIES.length}`, rows);
  }
  /** a hand signs on (your ship, here) */
  private hire(sh = this.ship) {
    const need = classOf(sh?.spec.id)?.crew ?? 0;
    if (!sh || classOf(sh.spec.id)?.solo || sh.crew >= Math.max(need, 1) + 1 || this.coins < CREW_FEE) return;
    if (this.layout.harbours && this.hostBuys()) return;
    sh.crew++; if (this.layout.harbours) this.mooring.post?.({ id: sh.spec.id, x: sh.x, z: sh.z, yaw: sh.yaw, crew: sh.crew }); this.pay(-CREW_FEE); buzz(15); this.tour.event("hire"); this.hud.say("A hand signs on 🤝", 1.4); this.refreshPanel();
  }
  /** (bought away from home: written straight into the save, which `save` then keeps) */
  private saveDeeds(owned: Set<string>) {
    try { const s = JSON.parse(localStorage.getItem(SAVE) ?? "{}") ?? {}; s.deeds = [...owned]; localStorage.setItem(SAVE, JSON.stringify(s)); } catch { /* private mode */ }
  }
  /** when "Unstuck me" was last pressed, and how far it moved you at least: pressed again soon after, it looks further out */
  private freed = { t: -1e9, least: 0 };
  /** stuck in a wall, lost at sea, fallen through the ground: out of any boat, back where this island's visit starts
   * (The Realm is 8 km across: there, onto open ground close by) */
  private unstick() {
    const p = this.who, sp = this.scene.spawn;
    this.driver?.letGo!(this.ctx);
    this.seated = false; this.fishing.stop(); this.open(null);
    if (this.stores.carried) this.putDown();
    if (setting.lake) {
      const least = this.time - this.freed.t < 60 ? Math.min(50, this.freed.least * 3) : 2, at = openGround(this.h.world, this.decks, p.x, p.z, least);
      if (at) {
        this.freed = { t: this.time, least };
        p.x = at.x; p.y = at.y; p.z = at.z; p.vy = 0; p.extra = this.decks; this.save();
        this.hud.say(at.shore ? "On the nearest shore" : "On the nearest open ground", 1.8); return;
      }
    }
    p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw ?? p.yaw; p.vy = 0;
    for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
    this.hud.say("Back at the landing", 1.6);
  }
  /** wipe the save (bag, coins, boats, home, boxes, the tour, which island) and load the page afresh */
  private startOver() {
    if (saves.visit.on) { this.hud.say("You're on a friend's island: leave the online game first", 2.4); return; }
    if (!confirm("Start a new game? Your bag, coins, boats and home start again. (This game is kept: you can load it again from Save & load.)")) return;
    this.wiped = true;
    saves.startOver(); // (the game you had is kept: ☰ ▸ Save & load ▸ Load ▸ The game before)
    location.reload();
  }
  private wiped = false;
  /** when the game in play was last written (it is written every few seconds) */
  private savedAt = 0;
  /** the slot Ctrl+S (or the controller's quick save) writes to: the one saved to or loaded last */
  private quickSlot = 1;

  // ── save slots (game/saves.ts) ──
  private saveSlot(id: number) {
    this.save();
    if (saves.saveTo(id)) { this.quickSlot = id; sfx("coins"); this.hud.say(`💾 Saved to slot ${id}`, 1.6); buzz(15); }
    else this.hud.say("Couldn't save: this browser is out of room", 2.4);
    this.refreshPanel();
  }
  private loadSlot(id: saves.SlotId) {
    if (!confirm("Load this save? The game you are playing now is kept as \"The game before\".")) return;
    this.save();
    if (!saves.loadFrom(id)) { this.hud.say("That save couldn't be loaded", 2.4); return; }
    this.wiped = true; // (nothing more of this game is written on the way out)
    location.reload();
  }
  /** Ctrl+S / Cmd+S, or a controller button given to it (farm/padmap.ts): save to the quick slot */
  quickSave() { this.saveSlot(this.quickSlot); }
  private savesPanel(tab: "save" | "load") {
    const tabs = [{ label: "💾 Save", on: tab === "save", go: () => this.open({ kind: "saves", tab: "save" }) }, { label: "📂 Load", on: tab === "load", go: () => this.open({ kind: "saves", tab: "load" }) }];
    const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const list = saves.slots();
    const rows: { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void }[] = [
      { icon: "⏱", name: "Autosave", sub: `Kept as you play · ${this.savedAt ? saves.when(this.savedAt) : "soon"} · ${esc(saves.describe(saves.snapshot()))}`, btn: "", ok: false, go: () => {} },
    ];
    for (const { id, info } of list) {
      if (id === "prev") {
        if (tab === "load") rows.push({ icon: "↩️", name: "The game before", sub: info ? `${saves.when(info.at)} · ${esc(info.line)} · kept when you last started over or loaded` : "Empty: kept when you start a new game or load a save", btn: "Load", ok: !!info, go: () => this.loadSlot("prev") });
        continue;
      }
      const sub = info ? `${saves.when(info.at)} · ${esc(info.line)}` : "Empty";
      if (tab === "save") rows.push({ icon: "💾", name: `Slot ${id}${id === this.quickSlot ? " · quick save" : ""}`, sub, btn: info ? "Save over" : "Save", ok: true, go: () => { if (!info || confirm(`Save over slot ${id}?`)) this.saveSlot(id as number); } });
      else rows.push({ icon: "📂", name: `Slot ${id}`, sub, btn: "Load", ok: !!info, go: () => this.loadSlot(id) });
    }
    if (tab === "save") rows.push({ icon: "📤", name: "Save to a file", sub: "Keep a copy, or carry this game to another device", btn: "Download", ok: true, go: () => { this.save(); saves.exportFile(); } });
    else rows.push({ icon: "📥", name: "Load a file", sub: "A save downloaded from this game, on any device", btn: "Choose", ok: true, go: () => {
      this.save();
      void saves.importFile().then((ok) => { if (ok) { this.wiped = true; location.reload(); } else this.hud.say("That file isn't an island save", 2.4); });
    } });
    this.hud.panel("💾 Save & load", rows, tabs);
  }
  private asLaid(b: Boat): Laid { return { id: b.spec.id!, hold: b.manifest, deck: b.deckLoad, stock: b.stock.map(saved), crew: b.crew }; }
  /** the net comes in before she changes hands or goes to the yard */
  private bringIn() { if (this.trawl.out) this.landNet(); }
  /** the ship laid up is brought to the berth, and the one you sailed goes to the boatyard with all that is aboard her */
  private swapShips() {
    const l = this.laid, c = classOf(l?.id), at = this.layout.berth; if (!l || !c || !at || this.hostBuys()) return;
    this.fetchShip();
    const sh = this.ship;
    if (sh && (this.seated ? this.boat === sh : this.decks.under(this.who) === sh)) { this.hud.say("Step ashore first", 1.8); return; }
    if (this.stores.carried || this.armful) { this.hud.say("Put down what you're carrying first", 1.8); return; }
    this.bringIn(); this.desk.settle();
    this.laid = sh ? this.asLaid(sh) : null;
    this.newShip(c, berthFor(at, FORMS[c.id as HullId]));
    this.ship!.setCargo(l.hold, l.deck); restock(this.ship!, l.stock); this.ship!.crew = l.crew;
    this.moored.clear(); this.save(); this.refreshGoal(); sfx("bell"); buzz([20, 40, 20]);
    this.hud.say(`${c.icon} Your ${c.name.toLowerCase()} is at the ${this.property ? "dock" : "quay"}${sh ? `; the ${classOf(sh.spec.id)!.name.toLowerCase()} is laid up` : ""}`, 3); this.refreshPanel();
  }
  /** bought off a harbourmaster: she lies at his quay, and the boats you have stay yours */
  private buyHere(c: BoatClass, cost: number) {
    const h = this.harbourHere(), at = h && this.berthIn(h, c); if (!h || !at || !h.sells.includes(c.id) || this.coins < cost || this.waitRank(c.id) || this.fleet.some((b) => b.spec.id === c.id)) return;
    this.newShip(c, at); this.bring(h, this.ship!); this.back = this.back.filter((id) => id !== c.id);
    this.pay(-cost); buzz([20, 40, 20, 40]); sfx("bell"); this.tour.event("buy-boat");
    this.hud.say(`${c.icon} The ${c.name.toLowerCase()} is yours! She lies at ${h.name}: step aboard with Sail`, 4); this.save(); this.refreshPanel();
  }
  /** a boat that went in part exchange, before every boat was yours to keep, given back */
  private takeBack(h: Harbour, c: BoatClass) {
    if (this.hostBuys() || !this.back.includes(c.id) || !this.berthIn(h, c)) return;
    this.back = this.back.filter((id) => id !== c.id); this.newShip(c, this.berthIn(h, c)!); this.bring(h, this.ship!);
    this.save(); sfx("bell"); buzz([20, 40, 20]); this.hud.say(`${c.icon} Your ${c.name.toLowerCase()} is yours again, at ${h.name}`, 3); this.refreshPanel();
  }
  /** the boat whose Sell was pressed once (it asks again) */
  private selling: { id: string; until: number } | null = null;
  /** sold to the harbourmaster for good: her cargo is set down round you, and what her live well holds goes in your bag */
  private sellBoat(h: Harbour, b: Boat) {
    const c = classOf(b.spec.id); this.selling = null;
    if (!c?.price || this.hostBuys() || !this.fleet.includes(b) || Math.hypot(b.x - h.x, b.z - h.z) >= h.r) return;
    const no = this.manned(b) ? "Everybody has to step ashore first" : b.stock.length ? "Take the animals off her first" : null;
    if (no) { this.hud.say(no, 2.2); this.refreshPanel(); return; }
    if (this.towing === b) this.bringIn();
    this.desk.settle();
    const left = b.unload().filter((l) => !this.quayDown(l)); this.stores.touch(); this.h.showInventory();
    if (left.length) { b.setCargo(left, []); this.moored.clear(); this.save(); this.hud.say(`No room on the quay for the last ${left.length} of her crates: clear some away first`, 3.4); this.refreshPanel(); return; }
    this.dropBoat(b); this.mooring.post?.({ id: c.id, gone: 1 });
    this.pay(sellsFor(c)); sfx("bell"); buzz([20, 40, 20]); this.hud.say(`${c.icon} Sold: +${sellsFor(c)} 🪙 for your ${c.name.toLowerCase()}`, 3); this.save(); this.refreshGoal(); this.refreshPanel();
  }
  /** a piece of cargo out of the boat she replaces: what she has no room for stands on the quay by you, and the catch goes in your bag */
  private crossLoad(to: Boat, c: Cargo) {
    if (to.stow({ ...c, at: undefined }) || this.quayDown(c)) return;
    to.setCargo([...to.manifest, { ...c, at: undefined }], to.deckLoad); // (nowhere to stand it: piled aboard after all)
  }
  /** a piece of cargo set down on the ground round you, or the catch of a live well put in your bag; false: no room */
  private quayDown(c: Cargo) {
    if (c.kind === "well") { for (const [k, n] of Object.entries(c.items)) give(this.h.inventory, k, n); return true; }
    const p = this.who;
    for (let i = 0; i < 400; i++) {
      const a = i * 2.4, r = 1.1 + Math.sqrt(i) * 0.28, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = this.stores.restAt(this.h.world, x, z, p.y, this.scene.waterY ?? 0);
      if (y === null || y < p.footY - 0.6 || y > p.footY + 1.3) continue;
      this.stores.add({ kind: (c.kind in HOLDS ? c.kind : "crate") as Box["kind"], items: { ...c.items }, ages: { ...c.ages }, x, y, z, yaw: 0, ...(c.tag ? { tag: c.tag } : {}) }); return true;
    }
    return false;
  }
  private buyBoat(c: BoatClass, cost: number) {
    if (this.hostBuys()) return;
    if (this.layout.harbours) { this.buyHere(c, cost); return; }
    if (this.coins < cost || !this.layout.berth || dockLevel(this.deeds()) < c.dock || this.waitRank(c.id)) return; // (no room at home for her)
    this.fetchShip(); this.bringIn(); // (your old ship may lie at another island)
    // (the one taken in part exchange, her cargo and hands going aboard the new one; a ship of the other trade is laid up)
    const was = tradedFor(c, ships(this.holdings()))?.id;
    let keep: Cargo[] = [], stock: Beast[] = [], crew = 0;
    if (was && this.laid?.id === was) { const l = this.laid, b = new Boat(this.scene, specOf(classOf(was)!, this.layout.berth)); b.setCargo(l.hold, l.deck); restock(b, l.stock); keep = b.unload(); stock = b.stock; crew = l.crew; this.laid = null; }
    else if (was && this.ship) { keep = this.ship.unload(); stock = this.ship.stock; crew = this.ship.crew; }
    if (this.ship && this.ship.spec.id !== was) this.laid = this.asLaid(this.ship);
    if (this.seated && this.boat === this.ship) { this.seated = false; this.boat = this.boats[0]!; }
    this.newShip(c, berthFor(this.layout.berth, FORMS[c.id as HullId]));
    for (const h of keep) this.crossLoad(this.ship!, h);
    for (const s of stock) { const at = this.ship!.place(s.size, false) ?? this.ship!.place(s.size, true); if (at) this.ship!.stock.push({ ...s, at, home: [at[0], at[2]], to: null }); }
    this.ship!.crew = c.solo ? 0 : crew;
    this.pay(-cost); buzz([20, 40, 20, 40]); this.tour.event("buy-boat");
    this.hud.say(`${c.icon} The ${c.name.toLowerCase()} is yours! ${this.property ? "She's moored at the end of your pier" : "She's at the quay here, or go home and she'll be at your dock"}`, 4);
    this.refreshPanel();
  }

  // ── the weather, the clothes, and passing out ──
  /** the first dark evening out of doors: you are told of the lantern in your pack, once */
  private duskTip(sheltered: boolean) {
    if (this.duskTold || (darkness() < 0.6 && !this.lantern())) return; const key = `${setting.save}island-lantern-1`; let was = this.lantern();
    if (!was && (sheltered || this.seated || this.sleeping || this.faintT >= 0 || this.hud.panelOpen)) return;
    this.duskTold = true; try { was ||= !!localStorage.getItem(key); localStorage.setItem(key, "1"); } catch { /* private mode */ }
    if (!was) this.hud.say(`🔦 It's getting dark. There's a lantern in your pack: ${keysOn() ? withKeys("press {tools}") : "tap the tool you hold"} to choose it`, 4.5);
  }
  private duskTold = false;
  /** what the weather asks of you now, what you wear for it, and the clock chip */
  private weatherCheck() {
    const p = this.who, deck = this.decks.under(p), e = p.eye;
    const sheltered = !this.seated && !deck && (!!this.property?.inside(p.x, p.z) || !!this.property?.estate?.storeAt(p.x, p.z) || !!this.h.world.raycast([e[0]!, e[1]! + 0.3, e[2]!], [0, 1, 0], 14));
    const atSea = this.seated || !!deck, out = this.wx.needs(atSea, false), warm = this.kitchen.spots.some((k) => k.camp && Math.hypot(k.x - this.who.x, k.z - this.who.z) < 4.5), now = sheltered ? [] : warm ? out.filter((n) => n !== "cold") : out; // (a campfire keeps the cold off)
    // (you keep your coat on under a roof: only out in it do the needs count)
    this.outfit = { jumper: out.includes("cold") && this.clothes.has("jumper"), oilskin: out.includes("wet") && this.clothes.has("oilskins") };
    if (this.kit.has("lantern")) this.duskTip(sheltered);
    const unmet = now.filter((n) => !this.clothes.has(clothesFor(n).id));
    for (const n of unmet) if (!this.needs.includes(n) && this.faintT < 0) this.hud.say(`${NEED_TEXT[n].icon} ${NEED_TEXT[n].name}! ${NEED_TEXT[n].fix}: you'll get hungry faster`, 3);
    this.needs = unmet;
    // up past midnight: tired, and hungry faster for it, till you sleep
    const tired = (setting.survival ? this.vit.sleep < LOW : this.wx.hour < SUNRISE) && !this.sleeping && this.faintT < 0;
    if (tired && !this.tired && !setting.survival) this.hud.say("🥱 It's past midnight: you're tired. Sleep in a bed or a bedroll, or you'll get hungry faster", 3.2);
    this.tired = tired;
    const rested = this.wx.day * 24 + this.wx.hour < this.restedUntil;
    this.hud.sky(`${blessing() ? "✨ " : ""}${this.wx.icon}`, clockText(this.wx.hour), unmet.map((n) => NEED_TEXT[n].icon).join("") + (setting.survival && this.vit.water < LOW ? "🚱" : "") + (setting.survival && this.hunger < LOW ? "🍽" : "") + (tired ? "🥱" : rested ? "😌" : ""));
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
    rows.push({ icon: "🌱", name: "In season in the garden", sub: CROPS.filter((c) => inSeason(c.crop, sky.season)).map((c) => `${c.icon} ${c.crop}`).join(" · "), btn: "🗓️ Calendar", ok: true, go: () => this.open({ kind: "calendar" }) });
    rows.push({ icon: "🎣", name: pace(this.seaNow), sub: `Running now: ${this.runText()}`, btn: "📖 Book", ok: true, go: () => this.open({ kind: "book" }) });
    if (this.layout.hunting) rows.push({ ...this.layout.hunting(), btn: "", ok: false, go: () => {} });
    for (const n of this.needs) rows.push({ icon: NEED_TEXT[n].icon, name: `${NEED_TEXT[n].name}: hungry faster`, sub: `${NEED_TEXT[n].fix}, or get under a roof`, btn: "", ok: false, go: () => {} });
    if (setting.survival) rows.push({ icon: "❤️", name: "How you are", sub: `Health ${this.health}% · food ${Math.round(this.hunger)}% · water ${Math.round(this.vit.water)}% · sleep ${Math.round(this.vit.sleep)}%`, btn: "Look", ok: true, go: () => this.vitalsPanel() });
    else if (this.tired) rows.push({ icon: "🥱", name: "Tired: hungry faster", sub: this.deeds().has("bedroll") ? (setting.lake ? "It's past midnight. Sleep in your bed, or lay out your bedroll away from home or on your boat" : "It's past midnight. Sleep in your bed, or lay out your bedroll on another island") : "It's past midnight. Sleep in your bed at home. Markets sell a bedroll for nights away", btn: "", ok: false, go: () => {} });
    if (!(this.tired && !setting.survival) && this.wx.day * 24 + this.wx.hour < this.restedUntil) rows.push({ icon: "😌", name: "Well rested", sub: `You had a good rest: hunger drains slower till ${hourText(this.restedUntil % 24)}`, btn: "", ok: false, go: () => {} });
    { const b = blessing(); if (b) rows.push({ icon: BLESS[b.kind].icon, name: `Blessed: ${BLESS[b.kind].name.toLowerCase()}`, sub: `${BLESS[b.kind].does} · ${b.left < 1 ? "less than an hour" : `${Math.round(b.left)} hours`} left`, btn: "", ok: false, go: () => {} }); }
    if (sky.aurora > 0.3) rows.push({ icon: "✨", name: "Northern lights", sub: "The dead walk their mounds on nights like this, and the land spirits are kind: a blessing asked for now, at the well under the Ash, lasts two days", btn: "", ok: false, go: () => {} });
    const nf = nextFest(this.wx.day, this.wx.hour);
    if (nf) rows.push({ icon: nf.f.icon, name: `${nf.f.name} · ${whenText(nf.in)}`, sub: `${nf.f.tell}. At ${nf.f.where}${nf.f.contest ? `; the ${nf.f.contest.name} ${hourText(nf.f.contest.from)}–${hourText(nf.f.contest.to)}` : ""}, dancing from ${hourText(nf.f.dance[0])}`, btn: "", ok: false, go: () => {} });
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
  /** how whole you are: a bite takes one, and they mend by themselves; at none you are carried home */
  private hearts = 3; private mendT = 0;
  private get health() { return Math.ceil((100 * this.hearts) / WHOLE); }
  private showHearts() { if (!setting.survival) this.hud.hearts(this.hearts); }
  // ── thirst, sleep and health (The Realm: game/survival.ts) ──
  private vitalStep(dt: number, now: number, inp: Input) {
    const V = this.vit; V.skin = Math.min(V.skin, this.drinks); // (a jug sold or put away takes its water along)
    const hours = this.vitAt < 0 ? 0 : now - this.vitAt; this.vitAt = now; if (this.mendT > 0) this.mendT -= dt;
    if (!this.sleeping && !this.ride && this.faintT < 0) {
      // (a jump of the clock, slept through or caught up with a friend's online, is not time spent awake)
      const w = this.wx, hot = sky.season >= 0 && seasonOf(sky.season).id === "summer" && !w.night && sky.rain < 0.1 && sky.cloud < 0.6;
      const r = V.step(dt, { hours: hours > 0 && hours < 0.5 ? hours : 0, food: this.hunger, whole: this.hearts, bitten: this.mendT > 0, run: inp.run && Math.hypot(inp.fwd, inp.right) > 0.3 && !this.driver && !this.seated, hot, slow: this.aled });
      this.hearts = Math.max(0, this.hearts + r.hearts); this.worn = r.by; if (r.say) { this.hud.say(r.say, 3.2); buzz(25); }
    }
    this.hud.vitals([(100 * this.hearts) / WHOLE, this.hunger, V.water, V.sleep], LOW);
  }
  /** at the edge of fresh water, or in it, on foot; or aboard a boat that lies in it */
  private freshHere() {
    if (!setting.survival) return false;
    const p = this.who, S = this.scene, d = this.seated ? this.boat : this.decks.under(p); if (d) return d.afloat && !!this.layout.water && this.layout.water(d.x, d.z) !== "sea";
    if (p.footY > S.waterY + 1.1) return false;
    for (const r of [0, 1.3]) { const x = p.x - Math.sin(p.yaw) * r, z = p.z - Math.cos(p.yaw) * r; if (S.heightAt(x, z) < S.waterY - 0.05 && this.layout.water?.(x, z) !== "sea") return true; }
    return false;
  }
  /** the jugs in your pack, and the drinks they and the waterskin hold */
  private get jugs() { return Math.floor(this.h.inventory[JUG] ?? 0); }
  private get drinks() { return SKIN + JUG_HOLDS * this.jugs; }
  /** the boat of yours you are aboard */
  private get onBoat() { const b = this.seated ? this.boat : this.decks.under(this.who); return b?.spec.owned ? b : null; }
  /** a barrel with water in it to drink from: anywhere aboard your boat, or beside you */
  private waterBy(): Barrel | null {
    if (!setting.survival) return null;
    const b = this.onBoat, p = this.who, full = (c: Barrel) => c.kind === "barrel" && (c.items[WATER] ?? 0) > 0;
    if (b) return b.loads.map((l) => l.c).find(full) ?? null;
    return this.stores.boxes.filter((o) => o !== this.stores.carried && full(o) && Math.hypot(o.x - p.x, o.z - p.z) < 1.9 && Math.abs(o.y - p.footY) < 1.6)[0] ?? null;
  }
  /** a barrel that takes (more) water: the one in your arms, else one aboard your boat, else one beside you */
  private toFill(): Barrel | null {
    if (!setting.survival) return null;
    const b = this.onBoat, p = this.who, c = this.stores.carried, ok = (o: Barrel) => o.kind === "barrel" && !o.tag && (o.items[WATER] ?? 0) < HOLDS.barrel.cap && Object.keys(o.items).every((k) => k === WATER || !(o.items[k]! > 0));
    if (c) return ok(c) ? c : null;
    if (b) { const by = this.cargoBy(b); return by && ok(by) ? by : b.loads.map((l) => l.c).find((o) => ok(o) && !!o.items[WATER]) ?? null; } // (one meant for fish is left alone till you stand by it)
    return this.stores.boxes.filter((o) => ok(o) && Math.hypot(o.x - p.x, o.z - p.z) < 1.9 && Math.abs(o.y - p.footY) < 1.6)[0] ?? null;
  }
  /** what is in a barrel has changed */
  private barrelled(o: Barrel, n: number) { if (n > 0) o.items[WATER] = n; else delete o.items[WATER]; this.stores.touch(); this.onBoat?.cargoChanged(); this.scanT = 0; this.save(); this.refreshPanel(); }
  private fillBarrel(o: Barrel | null) { if (!o) return; this.barrelled(o, HOLDS.barrel.cap); sfx("pour"); buzz(20); this.hud.say(`🛢️ The barrel is full of water: ${HOLDS.barrel.cap * DIP} drinks`, 2); }
  /** drink out of a barrel, and fill what you carry from it */
  private dip(o: Barrel | null) {
    if (!o) return; const had = o.items[WATER] ?? 0, used = this.vit.dip(had, this.drinks); if (!used) { this.hud.say("You've had enough, and what you carry is full", 1.6); return; }
    sfx("pour"); buzz(12); this.tour.event("drink"); this.barrelled(o, had - used); this.hud.say(had > used ? `💧 ${(had - used) * DIP} drinks left in the barrel` : "🛢️ That was the last of the barrel's water", 1.8);
  }
  /** a barrel of water opened, or an empty one beside water */
  private barrelPanel(o: Box, on?: Boat) {
    const n = o.items[WATER] ?? 0, cap = HOLDS.barrel.cap, fresh = this.freshHere(), row = (icon: string, name: string, sub: string, btn: string, ok: boolean, go: () => void) => ({ icon, name, sub, btn, ok, go });
    this.hud.panel(`🛢️ Barrel · ${n ? `${n * DIP} of ${cap * DIP} drinks` : "empty"}`, [
      ...(n ? [row("💧", "Drink", "And fill your waterskin and jugs from it", "Drink", this.vit.water < 92 || this.vit.skin < this.drinks, () => this.dip(o))] : []),
      ...(n < cap ? [row("🛢️", "Fill it with water", fresh ? "Fresh water, right here" : "At a well, a river or the lake", fresh ? "Fill" : "", fresh, () => this.fillBarrel(o))] : []),
      n ? row("🫗", "Pour it out", setting.pack ? "To use the barrel for fish and meat again" : "To use the barrel for fish again", "Empty", true, () => { this.barrelled(o, 0); sfx("splash"); }) : row("🐟", "Keep fish in it", `${setting.pack ? "Raw meat too. It keeps" : "They keep"} twice as long, and for good with salt`, "Open", true, () => this.open({ kind: "box", box: o, aboard: on, put: true })),
    ]);
  }
  private sip() {
    if (!this.vit.sip()) { this.hud.say("You have no water with you: fill up at a well, a river or the lake", 2.2); return; }
    sfx("pour"); buzz(12); this.tour.event("drink"); this.hud.say(`💧 ${this.vit.skin} of ${this.drinks} drinks left`, 1.6);
  }
  /** is there any good in eating this now? */
  private wants(k: string) { return this.hunger < 99 || (setting.survival && ((healsOf(k) > 0 && this.hearts < WHOLE) || (wetsOf(k) > 0 && this.vit.water < 95) || (wakesOf(k) > 0 && this.vit.sleep < 95))); }
  private foodText(k: string) { const f = fillOf(k); return f || (setting.survival && healsOf(k)) ? `${f ? `Fills ${f}%` : "Mends you"}${setting.survival && wetsOf(k) ? `, 💧 ${wetsOf(k)}%` : ""}${setting.survival && healsOf(k) ? `, ❤️ ${healsOf(k)}%` : ""}${setting.survival && wakesOf(k) ? `, 🌙 ${wakesOf(k)}%` : ""}` : ""; }
  /** the four bars, and what you can do about each here and now */
  private vitalsPanel() {
    this.pctx.panel("❤️ How you are", () => {
      const V = this.vit, bag = this.h.inventory, foods = Object.keys(bag).filter((k) => bag[k]! >= 1 && fillOf(k) >= 5), room = 100 - this.hunger, low = (v: number, t: string, ok: string) => (v <= 0 ? `Empty: it's costing you health. ${t}` : v < LOW ? `Low: nothing mends. ${t}` : ok);
      // (what fills the gap best without waste, else the least of what there is)
      const food = foods.filter((k) => fillOf(k) <= room).sort((a, b) => fillOf(b) - fillOf(a))[0] ?? foods.sort((a, b) => fillOf(a) - fillOf(b))[0], cure = this.cures[0];
      const mends = Math.min(this.hunger, V.water, V.sleep) >= LOW, bed = !this.driver && !this.seated && !this.sitting && !!(this.bedNear() || this.canCamp());
      return [
        { icon: "❤️", name: `Health · ${this.health}%`, sub: this.hearts >= WHOLE ? "Fit and well" : `${mends ? "It mends by itself" : "It won't mend while a bar below is low"}. Honey, dried herbs and a bandage help, and a night's sleep`, btn: cure && this.hearts < WHOLE ? `Take ${label(cure).toLowerCase()}` : "", ok: true, go: () => this.eat(cure!) },
        { icon: "🍽", name: `Food · ${Math.round(this.hunger)}%`, sub: low(this.hunger, "Eat something", food ? "Cooked food fills you most" : "Nothing to eat in your pack"), btn: food ? `Eat ${label(food).toLowerCase()}` : "", ok: this.hunger < 99, go: () => this.eat(food!) },
        { icon: "💧", name: `Water · ${Math.round(V.water)}%`, sub: low(V.water, "Drink something", "Wells, rivers and the lake are good to drink, the sea isn't") + ` · you carry ${V.skin} of ${this.drinks} drinks${this.waterBy() ? `, and the barrel ${this.waterBy()!.items[WATER]! * DIP}` : ""}`, btn: this.freshHere() ? "Drink your fill" : this.waterBy() ? "From the barrel" : "Drink", ok: this.freshHere() || (!!this.waterBy() && (V.water < 92 || V.skin < this.drinks)) || (V.skin > 0 && V.water < 95), go: () => (this.freshHere() ? this.press("drink") : this.waterBy() ? this.dip(this.waterBy()) : this.sip()) },
        { icon: "😴", name: `Sleep · ${Math.round(V.sleep)}%`, sub: low(V.sleep, "Find a bed, or lie down where you are", "A night in a bed or a bedroll is a full rest, a nap or the bare ground less"), btn: bed ? "Lie down" : "", ok: true, go: () => { this.open(null); if (this.bedNear()) this.goToSleep(); else this.makeCamp(); } },
      ];
    }, false);
  }
  private hurt(by: string, x = this.who.x, z = this.who.z, how: Harm = {}) {
    // rolling clear or a guard first (game/fight.ts); then your armor takes a share of it, and a shield that only hangs on your arm may take it all, if you face what bites
    const p = this.h.player, F = this.fight, face = this.facing() ?? p.yaw, w = Math.atan2(-(x - p.x), -(z - p.z)) - face, off = Math.atan2(Math.sin(w), Math.cos(w)), shield = !!this.arms?.shielded(this.kit.held);
    const { met, through } = this.arms ? F.meet(off, shield, how.heavy ?? /bear|great wolf/.test(by)) : { met: "hit" as const, through: 1 };
    if (met === "rolled") { this.hud.say("💨 You roll clear", 1); return false; }
    if ((met === "parry" || met === "guard") && !shield) { const c = this.melee(); if (c) this.wearDown(c, how.heavy ? 2 : 1); }
    if (met === "parry") { for (const e of this.extras) e.quarry?.reel?.(x, z, REEL); F.jolt = 0.8; this.h.hitch?.(0.08); buzz([30, 20, 60]); sfx("knock", { rate: 1.5 }); this.hud.say("✨ Turned aside! Strike now: twice the harm", 1.6); return false; }
    const bite = (how.harm ?? 1) * (met === "guard" ? through * (1 - (this.arms?.guard ?? 0)) : (how.heavy ? 1 - (this.arms?.guard ?? 0) : this.arms?.bitten(this.kit.held, off)) ?? 1); this.sinceBite = 0;
    if (bite <= 0) { F.jolt = 0.6; buzz([40, 20, 20]); sfx("knock"); this.hud.say(`🛡️ Your shield takes ${by}'s ${how.blow ?? "teeth"}`, 1.4); return false; }
    F.jolt = 1; this.h.drawBack?.(null); F.charge = null;
    if (met === "guard") { this.hearts -= bite; this.mendT = AFTER_BITE; buzz([50, 30, 30]); sfx("knock"); if (this.hearts > 0.02) { this.showHearts(); this.hud.say(shield ? `🛡️ ${by[0]!.toUpperCase()}${by.slice(1)} hits hard, but your shield holds` : "⚔️ You fend off most of it", 1.4); return false; } this.hearts += bite; }
    this.hearts -= bite; if (this.hearts < 0.02) this.hearts = 0; this.mendT = AFTER_BITE; this.hitT = 0; this.hud.ouch(); buzz([90, 40, 90]); sfx("drop"); this.fishing.stop();
    if (this.stores.carried) this.putDown();
    if (this.hearts > 0) { this.showHearts(); this.hud.say(`${by[0]!.toUpperCase()}${by.slice(1)} got you! ${this.hearts <= bite ? "One more and you're done for" : "Get away from it"}`, 2.4); return false; }
    if (!setting.survival) { this.hearts = 3; this.hud.hearts(null); }
    this.passOut(by, how.tip); return true;
  }
  private passOut(by?: string, tip = "Shout, throw it food, or raise your guard before it springs") {
    this.faintT = 0;
    this.open(null); this.fishing.stop();
    if (this.sitting) this.getUp();
    this.stopDance(); if (this.helm.mapMode) this.rigAct("map"); // (the map is put away)
    this.driver?.letGo!(this.ctx);
    if (this.stores.carried) this.putDown();
    if (this.armful) { const p = this.who, b = this.decks.under(p), a = this.armful; if (b) this.beastAboard(b, a, this.stowBeast(b, a).at); else this.landBeast(a, p.x, p.swimming ? Math.max(0, this.scene.heightAt(p.x, p.z)) : p.footY, p.z); }
    this.seated = false; this.hud.holding = null;
    const ferry = this.extras.find((x) => typeof x.homeFare === "function"), away = ferry?.homeFare?.() ?? null;
    const fare = away ?? HOME_FARE, have = Math.floor(this.coins), paid = Math.min(have, fare);
    if (paid > 0) this.pay(-paid);
    const by0 = this.worn; this.hunger = by || setting.survival ? Math.max(setting.survival ? ROUND.food : WAKE_HUNGER, this.hunger) : WAKE_HUNGER;
    this.wx.hour += 2; if (this.wx.hour >= 24) { this.wx.hour -= 24; this.wx.day++; } sky.hour = this.wx.hour;
    const bill = paid >= fare ? `The ride cost ${fare} 🪙.` : paid > 0 ? `The ride is ${fare} 🪙: he took the ${paid} 🪙 you had.` : `The ride is ${fare} 🪙, but your purse was empty, so he let it go.`;
    const inn = setting.survival ? this.nearestInn() : null, bearer = inn ? this.extras.find((x) => x.bearer)?.bearer : undefined;
    const carried = !inn ? "" : bearer ? `${bearer.told(inn.town)}${paid > 0 ? ` ${paid} 🪙 fell from your purse on the way.` : ""}` : `A passing carter found you and took you to the inn at ${inn.town}, the nearest town. ${bill}`;
    if (setting.survival) { const V = this.vit; V.water = Math.max(V.water, ROUND.water); V.sleep = Math.max(V.sleep, ROUND.sleep); this.hearts = ROUND.hearts; this.worn = null; this.mendT = 0; }
    const text = inn ? `<b>${by ? `🤕 ${by[0]!.toUpperCase()}${by.slice(1)} was too much for you` : by0 === "water" ? "😵 You collapsed from thirst" : by0 === "sleep" ? "😵 You collapsed, worn out" : "😵 You collapsed from hunger"}</b>${carried}<br><br>${by ? tip : "Eat, drink and get some sleep 🍞"}`
      : by ? `<b>🤕 ${by[0]!.toUpperCase()}${by.slice(1)} was too much for you</b>The ferryman frightened it off and carried you home. ${bill}<br><br>${tip}`
      : `<b>😵 You passed out from hunger</b>The ferryman found you and carried you home. ${bill}<br><br>Eat something soon 🍞`;
    this.faintText = text; this.faintLag = by || inn ? 1.1 : 0; buzz([60, 80, 60]); // (beaten down, you are seen to fall before it goes dark)
    this.faintGo = () => {
      if (inn) { this.standAt(inn.x, inn.z, inn.yaw); bearer?.setDown(inn.x, inn.z, inn.yaw); this.save(); return; }
      if (away !== null && ferry?.carryHome && !saves.visit.on) { wake = text; this.save(); ferry.carryHome(this.ctx); }
      else { this.toDoor(); this.save(); }
    };
  }
  /** where you come round when your health runs out */
  private nearestInn() { const p = this.who, off = (o: { x: number; z: number }) => Math.hypot(o.x - p.x, o.z - p.z); return [...(this.layout.inns ?? [])].sort((a, b) => off(a) - off(b))[0] ?? null; }
  private standAt(x: number, z: number, yaw: number) {
    const p = this.who; this.seated = false; p.x = x; p.z = z; p.y = this.scene.heightAt(x, z) + 0.05; p.yaw = yaw; p.vy = 0;
    for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
  }
  /** stand at your front door (or the island's landing, with no home here) */
  private toDoor() {
    const p = this.who, d = this.property?.door, sp = this.scene.spawn;
    this.seated = false;
    if (d) { p.x = d.x; p.z = d.z; p.y = this.scene.heightAt(d.x, d.z) + 0.05; p.yaw = this.layout.home!.yaw + Math.PI; }
    else { p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw ?? p.yaw; }
    p.vy = 0;
    for (let k = 0; k < 40 && p.stuck(); k++) p.y += 0.1;
  }

  /** what is on your blade and your arrowheads, and until when */
  private coat: { harm: number; until: number } | null = null;
  private get coated() { return this.coat && this.time < this.coat.until ? this.coat.harm : 1; }
  private smear(k: string) {
    const c = COATS[k]; if (!c || !this.pctx.take(k, 1)) return;
    this.coat = { harm: c.harm, until: this.time + c.secs }; sfx("rustle"); buzz(20);
    this.hud.say(`${this.iconFor(k)} On your blade and your arrowheads: ${Math.round((c.harm - 1) * 100)}% more harm for ${Math.round(c.secs / 60)} minutes`, 2.6); this.save(); this.refreshPanel();
  }
  /** raw fish or meat salted by hand, as much as the salt will do: it keeps for good */
  private saltFood(k: string) {
    const bag = this.h.inventory, n = Math.floor(bag[k] ?? 0), s = saltDown(k, n, bag.Salt ?? 0); if (!s?.done || !this.pctx.take("Salt", s.salt)) return false;
    this.pctx.take(k, s.done); this.pctx.give(s.out, s.makes); sfx("rustle"); buzz(20); this.tour.event("salt");
    this.hud.say(`${this.iconFor(s.out)} ${s.makes} ${label(s.out).toLowerCase()}: it keeps for good${s.done < n ? `. ${n - s.done} left: you need more salt` : ""}`, 2.6); this.save(); return true;
  }
  /** what mends you, the gentlest first */
  private get cures() { return Object.keys(this.h.inventory).filter((k) => this.h.inventory[k]! >= 1 && healsOf(k) >= 10 && fillOf(k) < 10).sort((a, b) => healsOf(a) - healsOf(b)); }

  private eat(k: string) {
    const bag = this.h.inventory;
    if ((bag[k] ?? 0) < 1) return;
    bag[k]! -= 1; if (bag[k]! < 1) delete bag[k];
    this.hunger = Math.min(100, this.hunger + fillOf(k));
    if (setting.survival) { if (wetsOf(k)) this.vit.drink(wetsOf(k)); if (wakesOf(k)) this.vit.rest(wakesOf(k)); this.hearts = Math.min(WHOLE, this.hearts + (healsOf(k) / 100) * WHOLE); }
    this.tour.event("eat");
    this.h.showInventory(); buzz(15); this.hud.say(`${fillOf(k) ? "Yum!" : "That's better."} ${iconOf(k) ?? this.h.icons[k] ?? ""}`, 1.2); this.refreshPanel();
  }

  tap(ndc: [number, number]) {
    if (this.build.on) return this.build.tap(ndc);
    if (this.saddled && CLASSES.includes(this.kit.held as WeaponClass)) { this.useTool(this.who.eye, this.h.rayDir(ndc)); return true; }
    if (this.tapAboard(ndc)) return true;
    if (this.seated || this.ride || this.driver || this.sitting || this.sleeping || this.dancing || this.fishing.busy || this.stores.carried || this.carryingAnimal() || this.gripping) return true; // in the boat, sitting, while fishing or carrying, taps don't swing tools
    const eye = this.who.eye, dir = this.h.rayDir(ndc);
    for (const by of this.talkers()) { // tap someone to talk with them
      const t = by.talkerUnder(eye, dir, 6);
      if (t && Math.hypot(t.x - this.who.x, t.z - this.who.z) < 4) { this.talkTo(t, by); return true; }
    }
    const from = this.h.aimFrom?.() ?? eye;
    for (const x of this.extras) { // something on a table, a wall or a post (game/shown.ts)
      const a = x.tapAt?.(this.pctx, from, dir);
      if (a) { buzz(12); a.go(this.pctx); this.scanT = 0; return true; }
    }
    const mk = this.mart.market;
    if (mk && this.atStall() && [-1.1, -0.4, 0.4, 1.1].some((u) => along(from, dir, mk.x + u * Math.cos(mk.yaw ?? 0), this.scene.heightAt(mk.x, mk.z) + 1.05, mk.z - u * Math.sin(mk.yaw ?? 0), 0.45) !== null)) { this.press("market"); return true; } // (the goods on the counter)
    const find = this.comb?.under(eye, dir);
    if (find && Math.hypot(find.x - this.who.x, find.z - this.who.z) < 3) { this.pickFind(find); return this.told(eye, dir); }
    const pt = this.pots.under(eye, dir);
    if (pt && Math.hypot(pt.x - this.who.x, pt.z - this.who.z) < 10) { this.haulPot(pt); return this.told(eye, dir); }
    const pl = this.garden.under(eye, dir, this.time);
    if (pl && this.kit.held !== "sickle" && this.kit.held !== "scythe") { this.picked(pl); return this.told(eye, dir); }
    const box = this.stores.under(eye, dir);
    if (box && Math.hypot(box.x - this.who.x, box.z - this.who.z) < 3) { this.open({ kind: "box", box }); return true; }
    const cuts = this.kit.held === "axe" || this.kit.held === "spade"; // (these work on the tree itself, not its fruit)
    const tree = cuts ? null : this.grove.under(eye, dir, this.time);
    if (tree && Math.hypot(tree.x - this.who.x, tree.z - this.who.z) < 3.5 * tree.scale) { this.pickedOlives(tree); return this.told(eye, dir); }
    const th = cuts ? null : this.yard.under(eye, dir);
    if (th && fruitRipe(th) && Math.hypot(th.x - this.who.x, th.z - this.who.z) < 4) { this.pickFruit(th); return this.told(eye, dir); }
    if (this.kit.held === "axe") return this.useTool(eye, dir); // (what it did is told by its own means)
    if (this.kit.held !== "rod" && this.useTool(eye, dir)) return this.kit.held === "trowel" || this.told(eye, dir); // (the trowel has told already: tellDo)
    if (this.kit.held === "rod" && this.useTool(eye, dir)) return true;
    return this.kit.held !== "sickle" && this.kit.held !== "scythe"; // (the sickle and the scythe mow the world's wheat; nothing else of the engine's acts)
  }
  /** a tap aboard: where what you carry goes; with empty arms, the crate or the animal to pick up */
  private tapAboard(ndc: [number, number]) {
    const p = this.who, b = this.seated || this.ride || this.driver || this.sitting || this.sleeping || this.fishing.busy ? null : this.decks.under(p);
    if (!b?.spec.owned) return false;
    const eye = this.h.aimFrom?.() ?? p.eye, dir = this.h.rayDir(ndc), c = this.stores.carried, a = this.armful;
    if (c || a) { if (this.loader.on) { if (this.loader.tap(b, c ? sizeOf(c) : a!.size, eye, dir, p)) this.setHere(); else buzz(5); } return true; }
    const h = aimAboard(b, eye, dir, p);
    if (h?.c && !setting.pack) { if (this.liftCargo(b, h.c)) this.hud.say("Tap where it goes, tap again to set it down", 1.8); return true; }
    if (h?.c) { buzz(8); this.openCargo(b, h.c); return true; } // (opened, as ashore: what is in it, and picking it up)
    if (h && b.well && this.wellBy(b) && b.wells.some((q) => h.p[0] > q.x0 - 0.05 && h.p[0] < q.x1 + 0.05 && h.p[2] > q.z0 - 0.05 && h.p[2] < q.z1 + 0.05 && h.p[1] < q.y1 + 0.2)) { this.press("live-well"); return true; }
    if (h?.s) { b.stock = b.stock.filter((o) => o !== h.s); this.pickUp(h.s); return true; }
    return false;
  }
  // ── controllers and the other players at this screen (farm/coop.ts) ──
  grab(down: boolean) {
    if (!down) { if (this.grabbed >= 0) this.hud.pressAct(this.grabbed as 0 | 1, false); this.grabbed = -1; return false; }
    if (this.build.on) return false;
    if (this.hud.circling) { this.hud.pressAct(0, true); return true; }
    const k = this.hud.actAt((id) => id === "strike" || id === "draw"); if (k < 0) return false;
    this.grabbed = k; this.hud.pressAct(k as 0 | 1, true); return true;
  }
  /** the button the mouse holds down (−1: none) */
  private grabbed = -1;
  /** what a number key takes: the weapons and then the tools in the pack, in an order that stays (the tray says each one's number) */
  private numbered() { const l = this.things().filter((t) => t.id !== "shield"); return [...l.filter((t) => t.gear), ...l.filter((t) => !t.gear)]; }
  pick(n: number) {
    if (this.build.on || !this.kit.hands) return;
    if (!n) { this.holdTool("hands"); return; }
    const t = this.numbered()[n - 1]; if (!t) return;
    if (t.side) { if (t.id !== this.kit.held && t.id !== "shield") this.holdTool(t.id); this.showTray(false); } else this.equip(t);
    if (t.side || t.gear) this.hud.say(`${t.icon} ${t.name}`, 1); // (a tool out of the pack says its own)
  }
  hover(ndc: [number, number]) { this.build.hover(ndc); }
  private whistle() {
    const horse = this.extras.find((x) => x.saddle); if (!horse || horse.reins) return;
    const no = horse.call!(this.ctx); if (no) this.hud.say(no, 1.8);
  }
  pad(b: PadAct, down: boolean) {
    if (this.build.on && !keysOn()) this.build.aim = "centre"; // (a controller: the ghost follows the middle of the screen)
    if (b === "act" || b === "act2") { this.hud.pressAct(b === "act" ? 0 : 1, down); return; }
    if (b === "guard") { this.hud.pressGuard(down); return; }
    if (!down) return;
    if (b === "tools") { this.hud.onTool(); if (!this.hud.trayOpen) this.showTray(true); return; }
    if (b === "off") { this.hud.onOff(); return; }
    if (b === "seed") { if (this.kit.held === "trowel") this.hud.onSeed(); return; }
    if (b === "quests") { this.quests(); return; }
    if (b === "ranks") { if (setting.roads) this.open({ kind: "roads", id: null }); return; }
    if (b === "build") { if (this.build.canNow) this.build.toggle(); else this.hud.say("🔨 You build at your own home", 1.8); return; }
    if (b === "whistle") { this.whistle(); return; }
    if (b === "crouch") { if (this.hud.canCrouch) this.crouchAsk = true; return; }
    if (b === "map") { if (setting.map) this.rigAct("map"); return; }
    if (b === "anchor") { this.rigAct("anchor"); return; }
    if (b === "sailUp" || b === "sailDown") { this.rigAct(b === "sailUp" ? "sail-up" : "sail-down"); return; }
    if (this.build.on && (b === "toolNext" || b === "toolPrev")) { this.build.cycle(b === "toolNext" ? 1 : -1); return; }
    if (this.build.on && b === "bag") { this.build.exit(); return; }
    if (b === "save") { this.quickSave(); return; }
    if (b === "bag") { this.open(this.panel?.kind === "bag" ? null : { kind: "bag" }); return; }
    if (keysOn() && this.kit.hands) { // (the wheel goes through them by their numbers, which the tray shows)
      const n = this.numbered().length + 1, i = this.numbered().findIndex((t) => t.side && t.id === this.kit.held) + 1, to = (i + (b === "toolNext" ? 1 : n - 1)) % n;
      this.pick(to); if (!to) this.hud.say("✋ Empty hands", 1); return;
    }
    const H = this.kit.hands, list = H ? [toolOf("hands")!, ...H.list().flatMap((x) => (x === "shield" ? [] : toolOf(x) ?? []))] : this.kit.list(); if (list.length < 2) return;
    const i = list.findIndex((t) => t.id === this.kit.held), n = list[(i + (b === "toolNext" ? 1 : list.length - 1)) % list.length]!;
    this.holdTool(n.id); this.hud.say(`${n.icon} ${n.name}`, 1);
  }
  helperTools() { return this.kit.list().filter((t) => t.id !== "rod").map((t) => ({ id: t.id, icon: t.icon, name: t.name })); }
  /**
   * Another player at this screen uses their tool, or picks what is in front of them: what a tap does for you (the
   * garden, olives, beach finds, crab pots, the hoe, the can, the trowel, the sickle), done where they stand. Talking
   * and opening boxes stay yours, and so do fishing and the boats: the panels and the line are one each.
   */
  helperTap(p: Player, dir: number[], tool: string) {
    const held = this.kit.held, eye = p.eye;
    this.actor = p;
    try {
      if (toolOf(tool)) this.kit.held = tool as ToolId;
      const find = this.comb?.under(eye, dir);
      if (find && Math.hypot(find.x - p.x, find.z - p.z) < 3) { this.pickFind(find); return true; }
      const pt = this.pots.under(eye, dir);
      if (pt && Math.hypot(pt.x - p.x, pt.z - p.z) < 10) { this.haulPot(pt); return true; }
      const pl = this.garden.under(eye, dir, this.time);
      if (pl && this.kit.held !== "sickle" && this.kit.held !== "scythe") { this.picked(pl); return true; }
      const tree = this.grove.under(eye, dir, this.time);
      if (tree && Math.hypot(tree.x - p.x, tree.z - p.z) < 3.5 * tree.scale) { this.pickedOlives(tree); return this.told(eye, dir); }
      const th = this.yard.under(eye, dir);
      if (th && fruitRipe(th) && Math.hypot(th.x - p.x, th.z - p.z) < 4) { this.pickFruit(th); return this.told(eye, dir); }
      return this.kit.held !== "rod" && this.useTool(eye, dir) && (this.kit.held === "trowel" || this.told(eye, dir));
    } finally { this.kit.held = held; this.actor = null; this.toolUi(); }
  }

  // ── playing online (farm/online.ts): one household in the host's world ──
  /** the online game is told of what a tap did to the shared world (garden, pots, finds, olives, fruit, tools) */
  net: GameNet = {
    told: null,
    purse: () => ({ coins: this.coins, bag: { ...this.h.inventory } }),
    setPurse: (coins, bag) => {
      this.coins = coins; const inv = this.h.inventory;
      for (const k of Object.keys(inv)) if (!(k in bag)) delete inv[k];
      Object.assign(inv, bag); this.hud.coins(this.coins); this.h.showInventory(); this.refreshPanel();
    },
    addPurse: (coins, bag) => {
      this.coins += coins; const inv = this.h.inventory;
      for (const [k, n] of Object.entries(bag)) { const v = (inv[k] ?? 0) + n; if (v > 1e-6) inv[k] = v; else delete inv[k]; }
      this.hud.coins(this.coins); this.h.showInventory();
    },
    clock: () => ({ w: this.wx.save(), time: this.time }),
    setClock: (w, time) => {
      const x = this.wx;
      if (w.id !== x.id) x.load(w as Parameters<Weather["load"]>[0]);
      else { const d = (w.day * 24 + w.hour) - (x.day * 24 + x.hour); if (Math.abs(d) > 0.03) { x.day = w.day; x.hour = w.hour; } }
      if (Math.abs(time - this.time) > 2) this.time = time;
    },
    isle: () => this.layout.isle ?? "home",
    myBoat: () => this.ride && this.ferry ? { id: "ferry", x: this.ferry.boat.x, z: this.ferry.boat.z, yaw: this.ferry.boat.yaw, speed: this.ferry.boat.speed, set: this.ferry.boat.set } : this.seated || this.underway ? this.boatNow(this.seated ? this.boat : this.underway!) : null,
    boats: (list) => {
      this.netBoats = list;
      for (const n of list) { // (a ship sailed here by a friend, not moored here in this copy of the world: she comes too)
        if (this.boats.some((o) => o.spec.id === n.id)) continue;
        const c = classOf(n.id); if (!c || c.id === "rowboat") continue;
        this.newShip(c, { x: n.x, z: n.z, yaw: n.yaw });
      }
    },
    seat: (n) => { this.netSeat = n ?? 0; this.stores.seat = this.netSeat; },
    parts: () => [...this.extras.flatMap((x) => (x.net ? [x.net] : [])), ...(this.layout.harbours ? [this.mooring] : [])],
    mine: () => {
      const x = this.extras.find((e) => e.net && e.place && e.place() !== null);
      return { on: x ? { id: x.net!.id, n: x.place!()! } : null, safe: this.seated || this.h.player.swimming || !!this.ctx.away?.() };
    },
    cooked: null,
    cook: (out, at, x, z, seat) => this.kitchen.mirror(out, at, x, z, seat),
    boxes: () => [...this.stores.boxes.map((b) => ({ id: b.id, kind: b.kind, x: b.x, y: b.y, z: b.z, yaw: b.yaw, items: b.items, held: b === this.stores.carried, tag: b.tag }))],
    setBoxes: (put, gone, seat) => {
      const st = this.stores;
      for (const id of gone) { const b = st.boxes.find((o) => o.id === id); if (b && b !== st.carried) st.remove(b); this.netHeld.delete(id); }
      for (const w of put) {
        if (st.carried?.id === w.id) continue; // (in my arms: mine till I put it down)
        if (w.held) { const b = st.boxes.find((o) => o.id === w.id); if (b) st.remove(b); this.netHeld.set(w.id, { b: { ...(b ?? {}), ...w, items: { ...w.items } } as Box, seat }); }
        else { this.netHeld.delete(w.id); st.upsert(w); }
      }
      if (this.panel?.kind === "box") this.refreshPanel();
    },
    carriers: (list) => {
      // (a friend went home with a box in their arms: the host's copy of it stands where they were)
      if (!this.netSeat) for (const [id, e] of this.netHeld) if (this.netCarriers.has(e.seat) && !list.some((c) => c.seat === e.seat)) { const c = this.netCarriers.get(e.seat)!; this.netHeld.delete(id); this.stores.upsert({ ...e.b, x: c.x, y: this.scene.heightAt(c.x, c.z), z: c.z, yaw: c.yaw, held: false } as NetBox); }
      this.friends = list; this.netCarriers = new Map(list.map((c) => [c.seat, c]));
    },
    holds: () => this.boats.filter((b) => b.spec.id).map((b) => ({ id: b.spec.id!, hold: b.manifest, deck: b.deckLoad, stock: b.stock.map(saved) })),
    setHold: (id, hold, deck, stock) => {
      const b = this.boats.find((o) => o.spec.id === id); if (!b) return;
      b.setCargo(hold.map((c) => ({ ...c })), deck.map((c) => ({ ...c })));
      if (stock) { restock(b, stock); for (const s of b.stock) this.gone(s.id); }
      if (this.panel?.kind === "cargo" || this.panel?.kind === "well" || (this.panel?.kind === "bag" && this.panel.tab === "stow")) this.refreshPanel();
    },
    tap: (p, dir, tool, seed, yard) => {
      if (tool === "do") { try { this.done(JSON.parse(yard ?? "null")); } catch { /* not ours */ } return; }
      if (tool === "door") { // (a friend opened or shut a door)
        try { const o = JSON.parse(yard ?? "null"), w = this.h.world, d = w.doors[o?.i]; if (d && d.open !== !!o.open) w.toggleDoor(d); } catch { /* not ours */ }
        return;
      }
      if (tool === "build") { // (a friend's change in build mode: the op itself, done here to the world only)
        try { const op = JSON.parse(yard ?? "null") as BuildOp | null; if (op && typeof op.o === "string") this.build.apply(op, false); } catch { /* not ours */ }
        return;
      }
      // (only the world changes: the household's purse and bag are kept by the host, so what was picked is not counted twice)
      const inv = this.h.inventory, keep = { ...inv }, coins = this.coins, k0 = this.kit.seed, y0 = this.kit.yard, w0 = this.kit.water, told = this.net.told;
      this.net.told = null;
      try {
        if (seed) { this.kit.seed = seed; inv[seed] = (inv[seed] ?? 0) + 1; }
        if (yard) { this.kit.yard = yard; inv[yard] = (inv[yard] ?? 0) + 1; }
        this.kit.water = this.kit.canSize; this.netTap = true;
        this.helperTap(p, dir, tool);
      } finally {
        this.netTap = false;
        this.net.told = told; this.kit.seed = k0; this.kit.yard = y0; this.kit.water = w0;
        for (const k of Object.keys(inv)) delete inv[k];
        Object.assign(inv, keep); this.coins = coins; this.h.showInventory();
      }
    },
    save: () => this.save(),
    stopSaving: () => { this.wiped = true; },
  };
  private netBoats: NetBoat[] = [];
  /** this device's seat online (cooking it starts is its own); boxes in friends' arms, and where those friends stand */
  private netSeat = 0;
  /** doing a friend's tap over again */
  private netTap = false;
  private netHeld = new Map<number, { b: Box; seat: number }>();
  private netCarriers = new Map<number, Friend>();
  /** the other players here */
  private friends: readonly Friend[] = [];
  /** the list of quests */
  private quests() { this.extras.find((x) => x.log)?.log!(this.pctx); }
  /** what the map shows besides the land: running fish, where quests lead, and friends */
  private markChart() { this.helm.fish = this.fishOnChart(); this.helm.folk = [...this.extras.flatMap((x) => x.chart?.(this.ctx) ?? []), ...this.friends.map((f) => ({ x: f.x, z: f.z, name: f.name, color: SEATS[f.seat]?.main ?? "#4a321d" }))]; }
  /** a change made in build mode, for everyone else online (the op rides in the tap message's yard field) */
  private toldBuild(op: BuildOp) {
    const w = this.who; this.net.told?.("build", w.eye, [0, -1, 0], null, JSON.stringify(op), { x: w.x, y: w.y, z: w.z, yaw: w.yaw });
  }
  /** what an action button did to the shared world, for everyone else online: which thing, and where it is (a tap tells
   * where it pointed instead: `told`). Planting and feeding always go this way, with the crop and whether it had compost */
  private tellDo(what: string, x: number, z: number, more: Record<string, unknown> = {}) {
    const w = this.who; this.net.told?.("do", w.eye, [0, -1, 0], null, JSON.stringify({ do: what, x, z, ...more }), { x: w.x, y: w.y, z: w.z, yaw: w.yaw });
  }
  /** ... and a friend's, done here: only the world changes (what they got is in their bag, which the host counts) */
  private done(o: { do: string; x: number; z: number; r?: number; c?: Crop; f?: boolean; id?: number | string; k?: Beast["kind"]; y?: number; last?: number; items?: Record<string, number>; p?: Path; v?: number; isle?: string; item?: string } | null) {
    if (!o || typeof o.x !== "number" || typeof o.z !== "number") return;
    const g = this.garden, { x, z } = o, now = this.time, spot = g.spotAt(x, z), near = <T extends { x: number; z: number }>(l: T[]) => l.find((e) => Math.hypot(e.x - x, e.z - z) < 0.5);
    if (o.do === "sold" || o.do === "bought") {
      this.noteDeal(o.do, Object.fromEntries(Object.entries(o.items ?? {}).filter(([, v]) => typeof v === "number" && v > 0 && v < 1e5)));
      if (this.panel?.kind === "market") this.refreshPanel();
    }
    else if (o.do === "deed") { if (typeof o.id === "string") this.deedCame(o.id); }
    else if (o.do === "tool") { if (typeof o.id === "string" && toolOf(o.id) && !this.kit.own.has(o.id as ToolId)) { this.kit.own.add(o.id as ToolId); this.toolUi(); } }
    else if (o.do === "served") { if (typeof o.id === "string" && typeof o.v === "number") this.served[o.id] = o.v; }
    else if (o.do === "earn") { if (o.p && PATHS.includes(o.p) && typeof o.v === "number" && o.v > 0 && o.v < 1e5) this.earned(o.p, o.v); }
    else if (o.do === "depot") { if (o.isle && o.item && typeof o.v === "number" && Math.abs(o.v) <= DEPOT_ROOM) { this.network.move(o.isle, o.item, o.v); this.network.save(); if (this.panel?.kind === "depot" || this.panel?.kind === "market") this.refreshPanel(); } }
    else if (o.do === "eased") { if (o.isle) for (const [k, v] of Object.entries(o.items ?? {})) if (typeof v === "number" && v > 0 && v < 1e4) this.trade.sold(o.isle, k, v, this.now); }
    else if (o.do === "pick") { if (spot?.crop) g.pick(spot); }
    else if (o.do === "water") g.water(x, z, now, this.kit.big ? 1.2 : 0.95);
    else if (o.do === "plant") { if (spot && SEEDS.some((s) => s.crop === o.c)) g.plant(spot, o.c!, !!o.f); }
    else if (o.do === "feed") { if (spot) g.feed(spot); }
    else if (o.do === "reap") for (const pl of g.ripeAround(x, z, Math.min(2, o.r ?? 1))) g.pick(pl);
    else if (o.do === "dig") {
      if (spot) return;
      const y = this.scene.heightAt(x, z);
      this.h.clearPlants?.([x - 0.32, y + 0.04, z - 0.32, x + 0.32, y + 1.4, z + 0.32]); g.dig({ x, y, z });
    }
    else if (o.do === "pot") { if (this.pots.list.length < POTS) this.pots.set(x, z, now); }
    else if (o.do === "haul") { const p = near(this.pots.list); if (p) this.pots.haul(p, now); }
    else if (o.do === "olives") { const t = near(this.grove.trees); if (t) this.grove.pick(t, now); }
    else if (o.do === "grapes") { const r = near(this.vines.rows); if (r) this.vines.pick(r, now); }
    else if (o.do === "tend") { if (typeof o.id === "number") { this.flock.tend(o.id, now); if (o.f) this.barn.meet(o.id, Math.floor(this.wx.day)); } }
    else if (o.do === "trough") { if (typeof o.v === "number" && o.v > 0) this.barn.pour(Math.min(TROUGH, o.v)); }
    else if (o.do === "beast-up") { if (typeof o.id === "number") this.animalExtra()?.takeAnimal?.(o.id); }
    else if (o.do === "beast-down") { if (typeof o.id === "number" && typeof o.y === "number" && o.k && o.k in BEASTS) { this.animalExtra()?.putAnimal?.(o.id, o.k, x, o.y, z, 0); this.flock.landed(o.id, o.k, x, o.y, z, typeof o.last === "number" ? o.last : -1e9); } }
    else if (o.do === "fruit") { const t = near(this.yard.things); if (t) this.yard.pick(t); }
    else if (o.do === "comb" && this.comb) { const f = near(this.comb.finds); if (f) { this.comb.take(f); this.combSave[this.layout.isle ?? "home"] = { day: this.comb.day, taken: this.comb.taken.slice() }; } }
  }
  private told(eye: number[], dir: number[]) {
    const w = this.who; this.net.told?.(this.kit.held, eye, dir, this.kit.seed, this.kit.yard || null, { x: w.x, y: w.y, z: w.z, yaw: w.yaw });
    return true;
  }
  private boatNow(b: Boat): NetBoat { return { id: b.spec.id ?? "", x: b.x, z: b.z, yaw: b.yaw, speed: b.speed, set: b.set, ...(setting.lake && b.anchored ? { a: 1 as const } : {}) }; }
  /** a boat a friend online sits in follows them (the one you sit in yourself stays yours) */
  private netSteer(o: Boat, dt: number) {
    if (!this.netBoats.length || !o.spec.id) return false;
    const n = this.netBoats.find((x) => x.id === o.spec.id);
    if (!n) return false;
    if (this.seated && this.boat === o) return false;
    const k = Math.min(1, dt * 8), far = Math.hypot(n.x - o.x, n.z - o.z) > 8;
    let dy = n.yaw - o.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
    o.x = far ? n.x : o.x + (n.x - o.x) * k; o.z = far ? n.z : o.z + (n.z - o.z) * k; o.yaw += far ? dy : dy * k;
    o.y = this.scene.waterY; o.afloat = true; o.speed = n.speed; o.set = n.set; o.stirred = true;
    // (as they left her, for whoever takes her on: sails, and the anchor)
    if (setting.lake) {
      o.setGoal = n.set > 0.78 ? 1 : n.set > 0.2 ? 0.55 : 0; if (this.course?.b === o) this.course = null;
      if (n.a && !o.anchored) { o.anchored = true; o.anchorAt = [o.x, o.z]; o.anchorT = 0; } else if (!n.a && o.anchored) { o.anchored = false; o.weighing = false; o.anchorAt = null; }
    }
    return true;
  }
  /** visiting online: land, boats and upgrades are bought by the host */
  private hostBuys() {
    if (!saves.visit.on) return false;
    this.hud.say("On a friend's island the host buys land, boats and upgrades", 2.6); return true;
  }
  /** who a tap is done by: you, or (for a moment) another player at this screen */
  private actor: Player | null = null;
  private get who() { return this.actor ?? this.h.player; }
  /** a lantern is out of the pack: in a hand, or on the belt */
  lantern() { const H = this.kit.hands; return !!H && !!H.sideOf("lantern") && !this.sleeping && !this.devWas; }
  lights() { return this.nightLife.lights(); }
  glows() {
    const own = this.nightLife.glows(), more = this.extras.flatMap((e) => (e.halos?.length ? [e.halos] : [])); if (!more.length) return own;
    const all = new Float32Array(own.length + more.reduce((n, h) => n + h.length, 0)); all.set(own); let at = own.length; for (const h of more) { all.set(h, at); at += h.length; }
    return all;
  }
  seaGlow() { return this.nightLife.seaGlow(); }
  held(eye: number[], dir: number[], bob: number) {
    const rod = this.seated || this.fishing.busy;
    if (rod !== document.body.classList.contains("g-rod")) document.body.classList.toggle("g-rod", rod); // the tool bar steps aside
    if (this.seated !== document.body.classList.contains("g-boat")) document.body.classList.toggle("g-boat", this.seated);
    if (!!(this.ride || this.driver) !== document.body.classList.contains("g-ride")) document.body.classList.toggle("g-ride", !!(this.ride || this.driver));
    if (!rod) return null;
    return this.fishing.held(eye, dir, bob, this.time);
  }
}

const hearts = (n: number) => "♥".repeat(n) + "♡".repeat(HEARTS - n);
/** from someone to a point `d` m before a thing's front */
/** the crab pots are creels for crayfish in the realm */
const POT = setting.lake ? "creel" : "pot", POT_ICON = setting.lake ? "🦞" : "🦀";
const before2 = (b: { x: number; z: number; yaw: number }, d: number, p: { x: number; z: number }): [number, number] => [b.x + Math.sin(b.yaw) * d - p.x, b.z + Math.cos(b.yaw) * d - p.z];
/** what comes out of the sea (it lives on in a boat's live well) */
/** what a tool in hand does to something right before you */
const TARGETED = new Set(["reap", "chop", "dig-up", "plant", "feed", "water", "fill"]);
const CATCHES = { has: (k: string) => SPECIES.some((s) => s.item === k) };
const STATION_ICON: Record<Spot["at"], string> = { quern: "🌾", oven: "🔥", pot: "🍲", press: "🫒", jars: "🫙", rack: "🎏", compost: "🪱", smoke: "💨", vat: "🍇" };
const STATION_VERB: Record<Spot["at"], string> = { quern: "Grind", oven: "Bake", pot: "Cook", press: "Press", jars: "Preserve", rack: "Dry", compost: "Compost", smoke: "Smoke", vat: "Tread" };

/**
 * The containers on this island when you first come: two crates (one stacked on the other) and a barrel by the
 * outdoor kitchen, two oil jars beside the olive press (kept flat by the layout's plots), the crates and the barrel
 * round the market stall, and every crate and barrel the island's scene sets out on its quays and by its doors
 * (`layout.boxes`). All of them can be opened and carried.
 */
function startBoxes(scene: Scene, layout: Layout): BoxSpot[] {
  const c = layout.cook, at = (kind: Box["kind"], x: number, z: number, yaw = 0, up = 0): BoxSpot => ({ kind, x, y: scene.heightAt(x, z) + up, z, yaw, legacy: true });
  const list = layout.wild ? [] : [
    at("crate", c.x0 + 0.45, c.z1 - 0.4, 0.1), at("crate", c.x0 + 0.45, c.z1 - 0.4, 0.1, BOX_SIZE.crate.h),
    at("barrel", c.x0 + 0.4, c.z1 - 1.25),
  ];
  const pr = layout.press;
  if (pr) list.push(at("jar", pr.x1 - 0.35, pr.z1 - 0.35), at("jar", pr.x1 - 0.85, pr.z1 - 0.3));
  for (const { market: m } of marketsOf(layout)) list.push(...spotsAround({ x: m.x, y: scene.heightAt(m.x, m.z), z: m.z, yaw: m.yaw ?? 0 }, STALL_BOXES));
  return [...list, ...(layout.boxes?.() ?? [])];
}

/** 6-float triangles set down at (x, y, z), turned, on the end of another list */
function put6(src: readonly number[], x: number, y: number, z: number, dst: number[], yaw = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < src.length; i += 6) { const a = src[i]!, b = src[i + 2]!; dst.push(x + a * c + b * s, y + src[i + 1]!, z - a * s + b * c, src[i + 3]!, src[i + 4]!, src[i + 5]!); }
}
/** how far (x, z) is from a line a..b */
function segD(x: number, z: number, a: readonly [number, number], b: readonly [number, number]) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
/** does the ray (eye, unit d) pass within r of point c */
function rayNear(eye: number[], d: number[], c: number[], r: number) {
  const ox = c[0]! - eye[0]!, oy = c[1]! - eye[1]!, oz = c[2]! - eye[2]!, t = ox * d[0]! + oy * d[1]! + oz * d[2]!;
  if (t < 0) return false;
  return Math.hypot(ox - d[0]! * t, oy - d[1]! * t, oz - d[2]! * t) < r;
}
