/**
 * Which game this page is. Fair Shores is the default; a page with another setting (medieval/) says what differs, and
 * everything else (the loop, the HUD, the tools, the people, the weather) is the same game.
 *
 * It is read while the other modules load (their save keys), so a page's own setting must be its first import.
 */
import type { HouseStyle } from "../island/med-kit";

/** a barn's colours: its walls and footing, its timbers, the roof's courses and ridge, the doors; `frame`: its timbers show */
export type BarnLook = Record<"wall" | "foot" | "footB" | "beam" | "ridge" | "door" | "doorB" | "trim", readonly [number, number, number]> & { roof: readonly (readonly [number, number, number])[]; frame?: boolean };

export type Setting = {
  title: string;
  /** what its localStorage keys begin with: each game keeps its own saves */
  save: string;
  /** where the recorded sounds are, from the page */
  sounds: string;
  /** words said on screen, put in this setting's terms */
  words(s: string): string;
  /** the water by the start is a lake: no tide-line shells, no glowing sea, one rowboat */
  lake: boolean;
  /** how your own house is built, if not in the islands' way (roof: what covers it) */
  house: { style: HouseStyle; plaster: readonly [number, number, number] } | null;
  /** how a barn is built, if not in the islands' way */
  barn: BarnLook | null;
  /** the player can open the map on foot */
  map: boolean;
  /** a compass on foot, marks on the map that guide you there, the ☰ menu in tabs, and messages that wait for each other (game/wayfind.ts, game/hud.ts) */
  wayfind: boolean;
  /** a badge with your rank on the screen, and a road map for every way up (game/roads.ts) in place of the list of upgrades */
  roads: boolean;
  /** its icons are small and drawn (tools/icons), so lists of seasons, hours and weather are in words, without a row of icons before them */
  plain: boolean;
  /** the bag is a backpack with slots (pack.ts), and there are things to make by hand and at benches (making.ts) */
  pack: boolean;
  /** you can crouch, and creep up on what would hear you (game/game.ts `sneakStep`) */
  sneak: boolean;
  /** you can climb what is too steep to walk up, as long as your breath lasts (farm/climb.ts, game/game.ts `climbStep`) */
  climb: boolean;
  /** a controller's buttons can be changed, and the screen shows them while one is in use (farm/padmap.ts) */
  padMap: boolean;
  /** the whole game by mouse and keyboard, with keys you can change (farm/keymap.ts); what the tour says then, by a step's title (`{act}`: the key it is on) */
  keyMap: boolean; tourKeys: Record<string, string>;
  /** thirst, sleep and health beside hunger, and you come round in the nearest town (game/survival.ts) */
  survival: boolean;
  /** northern lights on clear winter nights (farm/sky.ts) */
  aurora: boolean;
  /** playing together on one screen; online (farm/online.ts), and words to make up a shared word of there */
  together: boolean; online: boolean; quickWords?: string[];
  /** the tour's steps left out, by title, and its emblem and welcome */
  tourSkips: string[]; tourIcon: string; tourText: string;
  /** what a step says here instead, by title */
  tourTexts: Record<string, string>;
};
export const setting: Setting = {
  title: "Fair Shores", save: "cozy-", sounds: "audio/", words: (s) => s, lake: false, house: null, barn: null, map: false, wayfind: false, roads: false, plain: false, pack: false, sneak: false, climb: false, padMap: false, keyMap: false, tourKeys: {}, aurora: false, survival: false, together: true, online: true, tourTexts: {}, tourSkips: ["Try your bow", "Drive your cart", "Take a load to market", "Search the woods", "Cook over a campfire", "Drink and rest"], tourIcon: "🏝️",
  tourText: "It shows you how to get about, fish from a boat, grow and grind food, and cook a feast.",
};
export const useSetting = (s: Partial<Setting>) => { Object.assign(setting, s); };
