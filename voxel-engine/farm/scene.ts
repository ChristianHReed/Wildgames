/**
 * What a World is built from: a scene. The farm (farm-scene.ts) and the island (island/island-scene.ts) are two.
 *
 * A scene is only a description: the size of the ground, a height and colour function written straight into the
 * grid, the kinds of things that stand on it (each a triangle list placed many times), the colours that sway in
 * the wind, and where water is. `useScene` picks the one the next World is built from (the farm if none).
 */
import type { SeasonId } from "../game/seasons";
import type { Light } from "./fittings";
import type { ToolKind } from "./tools";
import type { AvatarState } from "./character";
import type { Placement } from "../voxelcore";
import type { Kind } from "./farm-scene";
import type { World } from "./world";
import type { Arrows } from "./arrows";
import type { Player, Input } from "./player";

type RGB = readonly [number, number, number];

export type Scene = {
  name: string;
  /** ground runs -half..half in x and z (2·half is a whole number of 4 m chunks) */
  readonly half: number;
  /** how far the ground really goes on, when `half` is only the part the game looks after (a land that is streamed) */
  readonly reach?: number;
  /**
   * The part of the ground that is built (whole 4 m chunks, in the scene's own coordinates; all of it if not given):
   * one section of an island too big to hold in memory at once. The land outside it is not walkable; the island's
   * game draws it from afar and travels to the next section when you reach the edge (island/chain/voyage.ts).
   */
  readonly window?: { x0: number; z0: number; x1: number; z1: number };
  /** the grid's bottom and top in metres (whole cells of every grid size; y = 0 lies on a grid line) */
  ymin: number; ymax: number;
  /** wild grass and flowers grow over the ground (farm/grass.ts): how thick (0..1), how tall (m) and how many flowers (0..1) at a place, and the ground's height there without its steps, or null */
  grass?(x: number, z: number): { thick: number; tall: number; bloom: number; y: number } | null;
  /** the ground near the water, for the foam and the flow drawn on it (farm/shore.ts): how high it is, whether the water there is the sea's, and which way a river runs (0, 0: it does not) */
  shore?(x: number, z: number): { h: number; sea: boolean; fx: number; fz: number };
  /** the water line: still water stands up to here */
  waterY: number;
  heightAt(x: number, z: number): number;
  groundColor(x: number, z: number): RGB;
  /**
   * The colours of the ground under its top cell, in bands 0.6 m thick from y = 0 (a cliff's strata). If not given,
   * the top colour a little darker. A big scene wants few of them: columns whose cells are all one colour merge
   * into big boxes, which is most of what the ground costs in memory and build time.
   */
  innerOf?(x: number, z: number): readonly RGB[];
  kinds(): Kind[];
  /**
   * A world too big to build at once (medieval/): only the square tiles of `tile` metres (a whole number of 4 m chunks)
   * within `ring` tiles of the player are there, loaded and let go as they travel (World.stream). `kindsAt` lists what
   * stands in a tile, the same every time it is asked: a thing belongs to the tile under its origin, and may reach at
   * most one tile past it. `kinds` is not used. `far` is the land past the loaded tiles, drawn as a simple mesh:
   * its colour from afar (seen in squares `step` metres wide) and the trees that stand in for the real ones, one in
   * `thin` of them, 4 floats each (x, y, z, height; a conifer's height is negative), of `treeColor`.
   */
  stream?: { tile: number; ring: number; kindsAt(tx: number, tz: number): Kind[];
    /** make one model that will be needed further on, the nearest to (x, z) first (called when nothing else is going on); false: all are made */
    ahead?(x: number, z: number): boolean;
    /** the ground's height for that coarse land (`heightAt`, if there is no cheaper one) */
    farHeight?(x: number, z: number): number;
    farColor(x: number, z: number, h: number, step: number): RGB; farTrees(x0: number, z0: number, size: number, thin: number): ArrayLike<number>; /** `far`: from so far off that a bare tree is still drawn as a crown */ treeColor(x: number, z: number, conifer: boolean, far: boolean): RGB; /** the bare branches of the others, if their crowns go in winter */ twigColor?: RGB;
    /** what is built in a square of ground, in plain outline, to be seen from far off: triangles, 6 floats a corner (x y z, r g b) */
    farThings?(x0: number, z0: number, size: number): ArrayLike<number> };
  /** a tree cut through at the trunk falls over whole and lies there to be chopped up (timber.ts), instead of breaking up where it lands */
  topples?: boolean;
  /** ground the player can reshape (game/land.ts): called before a World is built from it, so its saved shape is in
   * `heightAt` and `groundColor` */
  begin?(): void;
  /** where a copy of a kind stands now (reshaped ground carries its trees; a tree or the dock can be moved), or null if it is
   * not there any more; asked when the World is built and again where `World.reshape` changes the ground */
  standAt?(kind: string, at: Placement): Placement | null;
  /** still water standing above the sea (ponds, streams), in the water's own vertex format (farm/water.ts mesh) */
  still?(): Float32Array;
  /** colours that sway in the wind (matched exactly): stalks bend from the ground, leaves drift */
  sway: { stalk(): RGB[]; leaf(): RGB[];
    /** which of its plants' colours turn with the seasons, and into what (year.ts); the rest are tinted by how green they are */
    year?(): readonly (readonly [RGB, import("./year").Look])[] };
  /** where columns whose ground is below the water line are filled with flowing (cellular) water at load: x0, z0, x1, z1 */
  pondArea?: number[];
  /** basins filled with cellular water at load: [x0, y0, z0, x1, y1, z1, round?] in metres, filled up to y1 wherever it is open (round: 1 for a round basin) */
  pools?: number[][];
  /**
   * An endless sea at the water line, drawn by the viewer as one surface out to the horizon: whatever lies below the
   * water line is under it. `floorY` and `floor` are the sea bed beyond the edge of the world; the player may wade
   * until the ground is `wade` metres under the water line, and then only back toward the shore.
   */
  sea?: { floorY: number; floor: RGB; wade: number;
    /** how deep the sea bed falls far out (m below the water line; default 40), over `shelf` metres past the edge */
    deep?: number; shelf?: number;
    /** how far you see through the water (m): the bed fades into deep water colour with depth and distance (default 9) */
    clear?: number };
  /** natural ground drawn with slopes, corners and bevelled cliff tops where it steps (default true) */
  slopes?: boolean;
  /** the slopes follow a soft average of the ground's height, so one-cell terraces become an even hillside (default true) */
  smooth?: boolean;
  /** how far out (m) chunks keep full detail before the detail rings start (default 12) */
  detail?: number;
  /** how far (m) the walking view reaches: past it the haze is whole and nothing is drawn (default 320) */
  view?: number;
  /** where the player starts, and the overview camera */
  spawn: Placement & { pitch?: number };
  orbit: { yaw: number; pitch: number; dist: number; tx: number; tz: number };
  /** what a kind of wild thing gives when it is cut in this season: a whole plant's worth, or what a tree bears besides
   * its wood ("grass" and "flower": one plant of the wild grass). null: nothing just now; undefined: not one of these, it gives what its kind always does */
  gives?(kind: string, season: SeasonId): { item: string; n: number } | null | undefined;
  /** a scene that can grow (the farm's size button) */
  sizes?: { list: number[]; set(n: number): void; label: string };
  /** how thick the haze is (1: the farm's; an island seen across open sea wants less) */
  haze?: number;
  /** the page's name for the HUD */
  label: string;
  /** the grid size a page opens at (m; 0.1 if not given): a big scene can start coarser to save memory */
  floor?: number;
  /** the size of the ambient-occlusion cells (m, a whole number of grid cells; 0.2 if not given). The AO grid spans
   * the whole world, so a big scene wants it coarser (0.4: an eighth of the memory) */
  aoCell?: number;
  /** where the sea must not show inside things that float (a boat's hull below its gunwale): world triangles, x y z
   * a corner, drawn into the depth buffer only, just before the sea */
  dry?: number[];
  /** bicycles standing ready to ride (origin on the ground between the axles, yaw its heading) */
  bikes?: Placement[];
  /** walking starts seen from behind the player character (farm/character.ts) instead of through their eyes */
  thirdPerson?: boolean;
  /** gameplay that runs on top of the viewer (the island's cozy survival loop, game/): made once the world is built */
  game?: (host: GameHost) => Game;
};

/** how you go on to another scene: by sea, or on foot into the next section of the same island (a bike you ride
 * comes with you) */
export type TravelHow = "sea" | "foot";

/** what the viewer hands a game: the live world and player (both change when the grid size changes) and the bag */
export type GameHost = {
  readonly world: World; readonly player: Player; readonly touchy: boolean;
  /** the bag the tools gather into (wood, wheat...); the game adds to it and takes from it */
  inventory: Record<string, number>;
  /** an emoji for each thing in the bag */
  icons: Record<string, string>;
  /** redraw the bag after changing it */
  showInventory(): void;
  /** the view ray through a screen point (ndc -1..1) */
  rayDir(ndc: [number, number]): number[];
  /** where that ray starts: the eye, or the camera behind you */
  aimFrom?(): number[];
  /** walking (first person) or the overview */
  mode(): "walk" | "orbit";
  /** on a bike */
  riding(): boolean;
  /** sail on to another scene (an island of a chain): the world is built afresh for it, the player put at `at`
   * (that scene's coordinates) and its game started; this game is dropped (save first) */
  travel?(next: Scene, at: { x: number; y: number; z: number; yaw: number }, how?: TravelHow): void;
  /** put a tool in the hand (the game's tools slot: game/kit.ts); its model, swing and the engine's own action follow it */
  setTool?(kind: ToolKind): void;
  /** cut the grass, flowers and crops standing in a box (metres), leaving the ground (a patch dug with the hoe) */
  clearPlants?(box: number[]): void;
  /** a wild animal ate the plant that grows at (x, z) (World.nibble): it grows back like what is mown */
  nibble?(x: number, z: number): boolean;
  /** the ground in a box (metres: x0, z0, x1, z1) was reshaped (Scene.heightAt gives new heights there): build it again */
  reshape?(box: readonly [number, number, number, number]): void;
  /** let what was mown grow back (World.regrow), and draw it */
  regrow?(now: number, after: number, away: number): void;
  /** play a swing of the tool in hand (the game did something with it: dug, watered, planted) */
  swing?(heavy?: boolean): void;
  /** hold the tool drawn back (0..1 of the way; null: no more), before `swing(true)` lets it go; and stop a swing for a moment as it strikes home (s) */
  drawBack?(k: number | null): void; hitch?(secs: number): void;
  /** swing the axe along a ray (its thumb button; a tap swings it by itself) */
  chop?(eye: number[], dir: number[]): void;
  /** swing the sickle or the scythe that is in hand, through what stands that way */
  mow?(kind: "sickle" | "scythe", dir: number[]): void;
  /** the bow in the hand (a game with `Game.bow`): begin or let go a draw aimed at the middle of the view, how far it is
   * drawn (0..1), and every arrow in the world */
  bow?: { draw(on: boolean): void; readonly drawn: number; readonly arrows: Arrows };
  /** open the "Play together" panel (split-screen co-op, farm/coop.ts); only there on tablets and computers */
  together?(): void;
  /** open the "Play online" panel (farm/online.ts): friends on other devices and networks */
  online?(): void;
  /** open the tray of emotes (farm/social.ts) */
  emotes?(): void;
  /** the other players at this screen (split-screen co-op): they stand on boat decks and are carried like you */
  others?(): Player[];
};
/** what a controller's buttons ask of the game (farm/coop.ts): the two action buttons, the tools slot, the bag, your guard, the rigging */
export type PadAct = "act" | "act2" | "toolNext" | "toolPrev" | "bag" | "save" | "guard" | "crouch" | "map" | "sailUp" | "sailDown" | "anchor"
  /** (from a keyboard: keymap.ts) the tray for either hand, the next seed, and what else has a key */
  | "tools" | "off" | "seed" | "quests" | "ranks" | "build" | "whistle";
/** a game: called by the viewer every frame and on every tap; draws its own moving things as world meshes */
export type Game = {
  /** sailing away to another scene: let go of the page (listeners, HUD) so this game and its world can be freed */
  dispose?(): void;
  /** before the player moves (walk mode). Return true when the game placed the player itself (riding a boat) */
  update(dt: number, inp: Input): boolean;
  /** cut pieces (wheat, wood) the player just gathered into the bag */
  gathered?(got: Record<string, number>): void;
  /** a tap or click in walk mode: true when the game used it, so the tool does not act */
  tap(ndc: [number, number]): boolean;
  /** meshes to draw (7 floats a vertex, world space); `v` changes when a mesh has changed. `dry` layers only write
   * depth before the sea is drawn (inside a hull floating on the water) */
  layers: { mesh: Float32Array; v: number; dry?: boolean; people?: boolean; built?: boolean }[];
  /** a see-through preview drawn blended over everything solid (build mode's ghost, game/build.ts): 7 floats a vertex,
   * alpha 40 + how solid it looks (0..1); `v` changes when it has changed */
  ghost?: { mesh: Float32Array; v: number };
  /** what the player character is doing, given what the viewer sees (walking, swimming, riding, a tool): the game
   * says when it is rowing, sailing, fishing, cooking or pushing the boat, and may place it in a boat's frame */
  avatar?(base: AvatarState): AvatarState;
  /** how far along a ray (origin o, unit d, up to len) it first meets one of the game's own solid things (the walls
   * of a house it draws), or null: the camera behind the player stops short of them as it does of the world's */
  rayHit?(o: readonly number[], d: readonly number[], len: number): number | null;
  /** something of the game's lies on the ground here (a dug patch, a campfire): no wild grass grows through it */
  bare?(x: number, z: number): boolean;
  /** in a room so small that the character would fill the picture: they are left out of it sooner */
  snug?(): boolean;
  /** a controller button (pressed: down true; let go: down false) */
  pad?(b: PadAct, down: boolean): void;
  /** the mouse's button went down or up on what you hold (farm/keymap.ts): true when it is something you hold down or answer (a blow, a draw, a bite) */
  grab?(down: boolean): boolean;
  /** the nth thing to hold (0: bare hands); where the mouse points, for what follows it (building) */
  pick?(n: number): void; hover?(ndc: [number, number]): void;
  /** open or shut the door here, or take the ship's ladder: true if there was one (a controller's button) */
  way?(): boolean;
  /** another player at this screen uses `tool` on what is in front of them (picks, digs, waters, plants): true if it did something */
  helperTap?(p: Player, dir: number[], tool: string): boolean;
  /** playing online (farm/online.ts): the household's purse, the clock, the boats friends sail, taps on the shared world */
  net?: GameNet;
  /** the tools another player can carry (the household's, less the rod: one line in the water at a time) */
  helperTools?(): { id: string; icon: string; name: string }[];
  /** lights the game carries (a cooking fire, a boat's lanterns), added to the world's lamps (fittings.ts Light) */
  lights?(): Light[];
  /** soft glowing points drawn over everything, added (fireflies, the halo round a lantern, a jellyfish's glow):
   * 8 floats each, x y z, size (m across), r g b (screen colour), strength */
  glows?(): Float32Array;
  /** where the sea's glowing plankton is stirred up (a boat's wake, an oar's stroke, a swimmer): 4 floats each,
   * x z, strength, radius (m); `rgb` the glow's colour (linear) */
  seaGlow?(): { pts: Float32Array; n: number; rgb: readonly number[] } | null;
  /** a game you hunt in: its arrows go where the middle of the view is, not where the finger lets go */
  bow?: {
    /** can the bow be drawn now (in hand, hands free, an arrow left)? */
    ready(): boolean;
    /** an arrow has gone */
    loosed(): void;
    /** how far along a ray (origin o, unit d, up to len) it meets an animal, or null */
    mark(o: readonly number[], d: readonly number[], len: number): number | null;
    /** how long a full draw takes (s; 0.9), and how far off the middle of the view the aim is now (ndc: it sways on horseback) */
    secs?(): number; sway?(): [number, number];
    /** an arrow flew from a to b at `speed` m/s: true if it struck an animal */
    struck(a: readonly number[], b: readonly number[], speed: number): boolean;
  };
  /** which weapon of its kind a tool is (farm/tools.ts), and how long a swing of it takes (s), where the game has its own idea */
  weapon?(kind: string): { model: string; secs?: number } | null;
  /** the tool chosen hangs on the belt or the back, not in the hand (your own eyes see none) */
  stowed?(): boolean;
  /** the tool in use is in the left hand (game/hands.ts) */
  lefty?(): boolean;
  /** a lantern is out: in a hand or on the belt */ lantern?(): boolean;
  /** the way you face while a tool is in use, or in a fight (the walker's yaw), if not the way you look; null: as you please */
  facing?(): number | null;
  /** how much the picture shakes now (0..1) */
  jolt?(): number;
  /** what the hand holds instead of the tool (a fishing rod), or null */
  held(eye: number[], dir: number[], bob: number): Float32Array | null;
};

/**
 * Something in the world that players online share: a wagon, a town's shelves, the wild animals (farm/online.ts carries it).
 * `tell` gives its state by field: a field that has changed since it was last told or heard goes to the others, who `hear` it.
 * Things that happen (an arrow strikes an animal another device keeps) are `post`ed as they are, and `told` to the others.
 * `me` and `from` are players' seats (0: the host).
 */
export type NetPart = {
  id: string;
  /** each player has their own of it (a saddle horse): told by its owner, never by the host for them */
  own?: boolean;
  tell?(me: number): Record<string, unknown>;
  hear?(m: Record<string, any>, from: number, me: number): void;
  /** set by the online game; `loose`: said again soon anyway, so it may be left out when the line is slow */
  post?: ((m: Record<string, unknown>, loose?: boolean) => void) | null;
  told?(m: Record<string, any>, from: number, me: number): void;
  /** a player has left (`host`: this device is the host's) */
  left?(seat: number, host: boolean): void;
  /** where the player `from` sits on it, in place `n` */
  seatOf?(n: number, from: number): NetSeat | null;
};
/** a place on something that moves: its frame now, the seat's height, a horse's stride */
export type NetSeat = { frame: { m: number[]; t: [number, number, number] }; seatY: number; saddle?: { gait: number; beat: number } };
/** another player online, as the game sees them (`safe`: no animal can hurt them now; `on`: what they sit on) */
export type Friend = { seat: number; name: string; x: number; y: number; z: number; yaw: number; safe: boolean; /** crouched */ low?: boolean; /** the share of their steps' sound that gets out */ hush?: number; on: { id: string; n: number } | null };

/** a boat someone sits in (or sails with her helm lashed), as told to the other players online */
export type NetBoat = { id: string; x: number; z: number; yaw: number; speed: number; set: number; /** at anchor */ a?: 1 };
export type NetBox = { id: number; kind: "crate" | "barrel" | "jar" | "store" | "chest"; x: number; y: number; z: number; yaw: number; items: Record<string, number>; held: boolean; /** the job it belongs to (game/errands.ts) */ tag?: string };
type WeatherSave = { hour: number; day: number; id: string; next?: string; left?: number };
/**
 * What the online game (farm/online.ts) asks of a game. The host's game is the household's: its purse and bag, its
 * clock and weather. Guests play a copy of the host's world; what a tap does to it (a pick, a dig, a watering) is
 * told to everyone and done again there, so the gardens stay the same on every device.
 */
export type GameNet = {
  /** set by the online game: called when a tap here changed the shared world */
  told: ((tool: string, eye: number[], dir: number[], seed: string | null, yard: string | null, at: { x: number; y: number; z: number; yaw: number }) => void) | null;
  purse(): { coins: number; bag: Record<string, number> };
  setPurse(coins: number, bag: Record<string, number>): void;
  addPurse(coins: number, bag: Record<string, number>): void;
  clock(): { w: WeatherSave; time: number };
  setClock(w: WeatherSave, time: number): void;
  /** the island this game is on (its id in the chain) */
  isle(): string;
  myBoat(): NetBoat | null;
  /** the boats friends on this island sit in now */
  boats(list: NetBoat[]): void;
  /** a friend's tap: `p` stands where they stood */
  tap(p: Player, dir: number[], tool: string, seed: string | null, yard: string | null): void;
  /** write the game in play now (before it is sent to a friend who joins) */
  save(): void;
  /** this device's seat online: what cooking it starts is its own */
  seat(n: number | undefined): void;
  /** set by the online game: called when cooking was started here (recipe out, station kind, where) */
  cooked: ((out: string, at: string, x: number, z: number) => void) | null;
  /** a friend started cooking: it cooks here too, and goes to their bag when done */
  cook(out: string, at: string, x: number, z: number, seat: number): void;
  /** the crates, barrels and jars here (held: in my arms), and how a friend left some (gone: stowed aboard) */
  boxes(): NetBox[];
  setBoxes(put: NetBox[], gone: number[], seat: number): void;
  /** where the friends here stand (and carry boxes) */
  carriers(list: Friend[]): void;
  /** what players share besides (wagons, wild animals, shelves), what I sit on, and whether nothing can hurt me now */
  parts(): NetPart[]; mine(): { on: { id: string; n: number } | null; safe: boolean };
  /** what each boat carries, and a friend's change to it */
  holds(): { id: string; hold: unknown[]; deck: unknown[]; stock?: unknown[] }[];
  setHold(id: string, hold: any[], deck: any[], stock?: any[]): void;
  /** this game was replaced (joining a friend): nothing more of it is written */
  stopSaving(): void;
};
