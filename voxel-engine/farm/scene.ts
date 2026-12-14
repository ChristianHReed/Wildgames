/**
 * What a World is built from: a scene. The farm (farm-scene.ts) and the island (island/island-scene.ts) are two.
 *
 * A scene is only a description: the size of the ground, a height and colour function written straight into the
 * grid, the kinds of things that stand on it (each a triangle list placed many times), the colours that sway in
 * the wind, and where water is. `useScene` picks the one the next World is built from (the farm if none).
 */
import type { Placement } from "../voxelcore";
import type { Kind } from "./farm-scene";
import type { World } from "./world";
import type { Player, Input } from "./player";

type RGB = readonly [number, number, number];

export type Scene = {
  name: string;
  /** ground runs -half..half in x and z (2·half is a whole number of 4 m chunks) */
  readonly half: number;
  /** the grid's bottom and top in metres (whole cells of every grid size; y = 0 lies on a grid line) */
  ymin: number; ymax: number;
  /** the water line: still water stands up to here */
  waterY: number;
  heightAt(x: number, z: number): number;
  groundColor(x: number, z: number): RGB;
  kinds(): Kind[];
  /** colours that sway in the wind (matched exactly): stalks bend from the ground, leaves drift */
  sway: { stalk(): RGB[]; leaf(): RGB[] };
  /** where columns whose ground is below the water line are filled with flowing (cellular) water at load: x0, z0, x1, z1 */
  pondArea?: number[];
  /** basins filled with cellular water at load: [x0, y0, z0, x1, y1, z1, round?] in metres, filled up to y1 wherever it is open (round: 1 for a round basin) */
  pools?: number[][];
  /**
   * An endless sea at the water line, drawn by the viewer as one surface out to the horizon: whatever lies below the
   * water line is under it. `floorY` and `floor` are the sea bed beyond the edge of the world; the player may wade
   * until the ground is `wade` metres under the water line, and then only back toward the shore.
   */
  sea?: { floorY: number; floor: RGB; wade: number };
  /** where the player starts, and the overview camera */
  spawn: Placement & { pitch?: number };
  orbit: { yaw: number; pitch: number; dist: number; tx: number; tz: number };
  /** a scene that can grow (the farm's size button) */
  sizes?: { list: number[]; set(n: number): void; label: string };
  /** how thick the haze is (1: the farm's; an island seen across open sea wants less) */
  haze?: number;
  /** the page's name for the HUD */
  label: string;
  /** gameplay that runs on top of the viewer (the island's cozy survival loop, game/): made once the world is built */
  game?: (host: GameHost) => Game;
};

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
  /** walking (first person) or the overview */
  mode(): "walk" | "orbit";
};
/** a game: called by the viewer every frame and on every tap; draws its own moving things as world meshes */
export type Game = {
  /** before the player moves (walk mode). Return true when the game placed the player itself (riding a boat) */
  update(dt: number, inp: Input): boolean;
  /** a tap or click in walk mode: true when the game used it, so the tool does not act */
  tap(ndc: [number, number]): boolean;
  /** meshes to draw (7 floats a vertex, world space); `v` changes when a mesh has changed. `dry` layers only write
   * depth before the sea is drawn (inside a hull floating on the water) */
  layers: { mesh: Float32Array; v: number; dry?: boolean }[];
  /** what the hand holds instead of the tool (a fishing rod), or null */
  held(eye: number[], dir: number[], bob: number): Float32Array | null;
};
