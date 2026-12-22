/**
 * The sea chart: where the islands of the chain lie (sea coordinates in metres, north -z, the home isle at the
 * middle) and how rough the sea is between them.
 *
 *  - Near the home isle: Gull Skerry (the fishing islet, east) and the Carthage harbour town (north), both a short
 *    row away across calm water.
 *  - Far out: Highfield (the plateau farm, west) and Vinara (the vineyard, north-east), across open water where
 *    the swell runs too high for a rowboat.
 *
 * Only the island you are at is a world in memory (each is its own Scene); the others are drawn on the horizon
 * (voyage.ts). Each island's own coordinates have its middle at `at`.
 */
import type { Scene } from "../../farm/scene";
import type { Layout } from "../../game/layout";
import type { Beast } from "../../game/livestock";
import type { BoatSpec, Cargo } from "../../game/boat";
import { islandScene, ISLAND_LAYOUT, releaseIsland } from "../island-scene";
import { homeScene, HOME_LAYOUT } from "./home";
import { skerryScene, SKERRY_LAYOUT } from "./skerry";
import { highfieldScene, HIGHFIELD_LAYOUT } from "./highfield";
import { vinaraScene, VINARA_LAYOUT } from "./vinara";

export type IsleId = "home" | "skerry" | "porto" | "highfield" | "vinara";
export type Isle = {
  id: IsleId; name: string; at: [number, number];
  /** about how far its coast lies from its middle (m): for the swell and for telling when you are close */
  r: number;
  /** in the home waters (a rowboat may go) */
  near: boolean;
  scene: Scene; layout: Layout;
  /** let its things go when you sail away */
  release(): void;
  /** a line for the chart */
  blurb: string;
};

export const ISLES: Isle[] = [
  { id: "home", name: "Home isle", at: [0, 0], r: 34, near: true, scene: homeScene, layout: HOME_LAYOUT, release: homeScene.release, blurb: "Your house and garden" },
  { id: "skerry", name: "Gull Skerry", at: [300, 70], r: 34, near: true, scene: skerryScene, layout: SKERRY_LAYOUT, release: skerryScene.release, blurb: "Fishing village · fish quay" },
  {
    id: "porto", name: "Carthage town", at: [-30, -400], r: 100, near: true, scene: islandScene, release: releaseIsland, blurb: "Harbour town · market",
    // (your home is on the home isle: the town keeps its market and the berth where a ship you buy here waits)
    layout: (({ home: _h, plot2: _p, jars: _j, ...rest }) => rest)(ISLAND_LAYOUT),
  },
  { id: "highfield", name: "Highfield", at: [-720, -200], r: 80, near: false, scene: highfieldScene, layout: HIGHFIELD_LAYOUT, release: highfieldScene.release, blurb: "Plateau farm · wheat, vegetables, sheep" },
  { id: "vinara", name: "Vinara", at: [690, -560], r: 64, near: false, scene: vinaraScene, layout: VINARA_LAYOUT, release: vinaraScene.release, blurb: "Vineyards · wine and olives" },
];
export const isle = (id: string) => ISLES.find((i) => i.id === id) ?? ISLES[0]!;

/**
 * How rough the sea is at a point (sea coordinates): 0 calm (the home waters, and the lee close round any island),
 * 1 a moderate swell (the edge of the home waters), 2 rough open water (between the home waters and the far
 * islands), 3 the open ocean beyond the chain. A boat may go where the swell is no more than its `seaworthy`
 * (0 rowboat and dinghy, 1 fishing sailboat, 2 trader, 3 merchant vessel: game/fleet.ts).
 */
export function swellAt(sx: number, sz: number) {
  let near = Infinity, any = Infinity;
  for (const i of ISLES) {
    const d = Math.hypot(sx - i.at[0], sz - i.at[1]) - i.r;
    any = Math.min(any, d);
    if (i.near) near = Math.min(near, d);
  }
  if (any < 45 || near < 150) return 0;
  if (near < 230) return 1;
  return any < 460 ? 2 : 3;
}
/**
 * The same, smoothly (0..3, for the height of the waves and how hard they push a boat back): it climbs through
 * each step over a few dozen metres, and falls to calm within ~60 m of any island's coast (its lee).
 */
export function roughAt(sx: number, sz: number) {
  let near = Infinity, any = Infinity;
  for (const i of ISLES) {
    const d = Math.hypot(sx - i.at[0], sz - i.at[1]) - i.r;
    any = Math.min(any, d);
    if (i.near) near = Math.min(near, d);
  }
  const c = (x: number) => Math.max(0, Math.min(1, x));
  const lee = c((any - 30) / 30);
  return (c((near - 130) / 40) + c((near - 215) / 30) + c((any - 445) / 30)) * lee * lee * (3 - 2 * lee);
}
export const SWELL_NAME = ["calm", "a moderate swell", "rough open water", "the open ocean"];

/** how much sea a boat can take when the fleet does not say (BoatSpec.seaworthy): the big sailing merchantmen 2, a sailing dinghy 1, oars 0 */
export const seaworthyOf = (s: BoatSpec) => s.seaworthy ?? (s.rig === "sail" && (s.scale ?? 1) > 1.3 ? 2 : s.rig === "sail" || s.rig === "dinghy" ? 1 : 0);

// ── a voyage under way: what the next island's game picks up ──
export type Arrival = { isle: IsleId; spec: BoatSpec; speed: number; hold: Cargo[]; stock?: Beast[]; crew: number; ship: boolean };
let pending: Arrival | null = null;
export const setArrival = (a: Arrival | null) => { pending = a; };
/** the boat sailed in on, for the island that has just been built (once) */
export const takeArrival = (id: IsleId) => { const a = pending && pending.isle === id ? pending : null; if (a) pending = null; return a; };

const SAVE = "cozy-chain-1";
/** where you were: you come back to the exact island on the next visit, restoring an active boat if one was saved */
export function lastIsle(): IsleId {
  try { const s = JSON.parse(localStorage.getItem(SAVE) ?? "null"); const i = s && ISLES.find((x) => x.id === s.isle); return i ? i.id : "home"; } catch { return "home"; }
}
export function rememberIsle(id: IsleId) { try { localStorage.setItem(SAVE, JSON.stringify({ isle: id })); } catch { /* private mode */ } }
