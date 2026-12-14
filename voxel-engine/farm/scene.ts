/**
 * What a World is built from: a scene. The farm (farm-scene.ts) and the island (island/island-scene.ts) are two.
 *
 * A scene is only a description: the size of the ground, a height and colour function written straight into the
 * grid, the kinds of things that stand on it (each a triangle list placed many times), the colours that sway in
 * the wind, and where water is. `useScene` picks the one the next World is built from (the farm if none).
 */
import type { Placement } from "../voxelcore";
import type { Kind } from "./farm-scene";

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
};
