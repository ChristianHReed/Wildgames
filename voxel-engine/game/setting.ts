/**
 * Which game this page is. Fair Shores is the default; a page with another setting (medieval/) says what differs, and
 * everything else (the loop, the HUD, the tools, the people, the weather) is the same game.
 *
 * It is read while the other modules load (their save keys), so a page's own setting must be its first import.
 */
import type { HouseStyle } from "../island/med-kit";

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
  /** the player can open the map on foot */
  map: boolean;
  /** playing together, on one screen or online */
  together: boolean;
  /** the tour's steps left out, by title, and its emblem and welcome */
  tourSkips: string[]; tourIcon: string; tourText: string;
};
export const setting: Setting = {
  title: "Fair Shores", save: "cozy-", sounds: "audio/", words: (s) => s, lake: false, house: null, map: false, together: true, tourSkips: ["Try your bow", "Drive your cart"], tourIcon: "🏝️",
  tourText: "It shows you how to get about, fish from a boat, grow and grind food, and cook a feast.",
};
export const useSetting = (s: Partial<Setting>) => { Object.assign(setting, s); };
