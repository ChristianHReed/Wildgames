/**
 * Where the cozy loop's places are on a map: a vegetable garden (~8 x 6 m), an outdoor kitchen (~4 x 4 m: the bread
 * oven, the stew pot, the hand mill) and a beach to launch the rowboat from (the boat's bow points out to sea,
 * `yaw` the engine's way: the bow lies along (cos yaw, 0, −sin yaw)). The island scene reserves these places and
 * keeps them flat and clear and exports them (island-scene.ts `ISLAND_LAYOUT`); `CURRENT_ISLAND` fits the small island of PR 22.
 */
import type { BoatSpec } from "./boat";
import type { Market } from "./economy";
export type Rect = { x0: number; z0: number; x1: number; z1: number };
export type Layout = {
  garden: Rect; cook: Rect; beach: { x: number; z: number; yaw: number };
  /** boats moored afloat that you can take out (game/boat.ts), and the harbour's middle (a fish school lives there) */
  moorings?: BoatSpec[]; harbour?: { x: number; z: number };
  /** the wheat fields (the scythe's harvest), for the tour's arrow */
  wheat?: Rect[];
  /** the market stall on a quay (sell, buy boats, hire hands, buy land: game/economy.ts), where the ship you buy is
   * moored (bow along the quay), your home (a hut that grows: game/property.ts, its door to local +z), a second
   * garden plot for sale, and where the preserving bench goes */
  market?: Market; berth?: { x: number; z: number; yaw: number }; home?: { x: number; z: number; yaw: number };
  plot2?: Rect; jars?: { x: number; z: number; yaw: number };
  /** the olive press's plot (kept flat), and the olive trees to pick (placed as scene kinds; `seed` is plants.ts `olive`'s) */
  press?: Rect;
  olives?: { x: number; y: number; z: number; yaw: number; scale: number; seed: number }[];
};

/** today's island (PR 22): the garden north of the wheat field, the kitchen above the harbour beach, the boat on the
 * south-west beach with its bow to the south */
export const CURRENT_ISLAND: Layout = {
  garden: { x0: -21, z0: -1, x1: -13, z1: 5 },
  cook: { x0: -12, z0: 17, x1: -8, z1: 21 },
  beach: { x: -6, z: 28.5, yaw: -Math.PI / 2 },
};
