/**
 * The sea chart: where the islands of the chain lie (sea coordinates in metres, north -z, the home isle at the
 * middle) and how rough the sea is between them.
 *
 *  - Near the home isle: Gull Skerry (the fishing islet, east) and the Carthage harbour town (north), both a short
 *    row away across calm water.
 *  - Far out: Highfield (the plateau farm, west) and Vinara (the vineyard, north-east), across open water where
 *    the swell runs too high for a rowboat.
 *
 *  - Between them, four uninhabited islets (islets.ts) to put in at on the way: Turtle Cay and Wreck Rock in the home
 *    waters, Ember Rock and the Seal Skerries out in the open sea.
 *
 * Only the island you are at is a world in memory (each is its own Scene); the others are drawn on the horizon
 * (voyage.ts). Each island's own coordinates have its middle at `at`.
 */
import type { Scene } from "../../farm/scene";
import type { Layout } from "../../game/layout";
import type { Beast } from "../../game/livestock";
import type { BoatSpec, Cargo } from "../../game/boat";
import { islandScene, woodScene, ridgeScene, bayScene, ISLAND_LAYOUT, CAMPS, BEACHES, FIELDS, SECTIONS, sectionAt, type SectionId, type SectionScene } from "../island-scene";
import { homeScene, HOME_LAYOUT } from "./home";
import { skerryScene, SKERRY_LAYOUT } from "./skerry";
import { highfieldScene, HIGHFIELD_LAYOUT } from "./highfield";
import { vinaraScene, VINARA_LAYOUT } from "./vinara";
import { ISLETS, type IsletId } from "./islets";

export type IsleId = "home" | "skerry" | "porto" | "highfield" | "vinara" | PartId | IsletId;
/** the sections of the largest island beside its town (which keeps the island's own id) */
export type PartId = "porto-wood" | "porto-ridge" | "porto-bay";
export type Isle = {
  id: IsleId; name: string; at: [number, number];
  /** about how far its coast lies from its middle (m): for the swell and for telling when you are close */
  r: number;
  /** in the home waters (a rowboat may go) */
  near: boolean;
  scene: Scene; layout: Layout;
  /** let its things go when you sail away */
  release(): void;
  /** uninhabited: no market, no ferry; its waters are no part of the home waters */
  wild?: boolean;
  /** a line for the chart */
  blurb: string;
  /** a section of a bigger island (island-scene.ts SECTIONS): which island, and which part of it */
  part?: { of: IsleId; id: SectionId };
};

/** the wheat fields in a section */
function fieldsIn(s: SectionId) { const w = SECTIONS[s].window; return FIELDS.filter((f) => f.x0 >= w.x0 && f.x1 <= w.x1 && f.z0 >= w.z0 && f.z1 <= w.z1); }

/** the islands of the chain, each once (the largest by its town) */
export const ISLES: Isle[] = [
  { id: "home", name: "Home isle", at: [0, 0], r: 34, near: true, scene: homeScene, layout: HOME_LAYOUT, release: homeScene.release, blurb: "Your house and garden" },
  { id: "skerry", name: "Gull Skerry", at: [300, 70], r: 34, near: true, scene: skerryScene, layout: SKERRY_LAYOUT, release: skerryScene.release, blurb: "Fishing village · fish quay" },
  {
    id: "porto", name: "Carthage town", at: [-30, -400], r: 100, near: true, scene: islandScene, release: islandScene.release, blurb: "Harbour town · market", part: { of: "porto", id: "town" },
    // (your home is on the home isle: the town keeps its market and the berth where a ship you buy here waits)
    layout: (({ home: _h, plot2: _p, jars: _j, ...rest }) => ({ ...rest, wheat: fieldsIn("town") }))(ISLAND_LAYOUT),
  },
  { id: "highfield", name: "Highfield", at: [-720, -200], r: 80, near: false, scene: highfieldScene, layout: HIGHFIELD_LAYOUT, release: highfieldScene.release, blurb: "Plateau farm · wheat, vegetables, sheep" },
  { id: "vinara", name: "Vinara", at: [690, -560], r: 64, near: false, scene: vinaraScene, layout: VINARA_LAYOUT, release: vinaraScene.release, blurb: "Vineyards · wine and olives" },
  // the islets nobody lives on (islets.ts)
  ...ISLETS.map(({ herds: _h, ...i }): Isle => ({ ...i, release: i.scene.release, wild: true })),
];

// ── the largest island's other sections: each a world of its own, on the same place on the chart ──
const portoPart = (id: "wood" | "ridge" | "bay", scene: SectionScene, blurb: string): Isle => ({
  id: `porto-${id}`, name: SECTIONS[id].label, at: [-30, -400], r: 100, near: true, scene, release: scene.release, blurb, part: { of: "porto", id },
  layout: { garden: CAMPS[id], cook: CAMPS[id], beach: BEACHES[id], wheat: fieldsIn(id), olives: ISLAND_LAYOUT.olives, wild: true, whole: "porto" },
});
export const PARTS: Isle[] = [
  portoPart("wood", woodScene, "The wooded hill · timber, mushrooms"),
  portoPart("ridge", ridgeScene, "Windmills, wheat and the cliff path"),
  portoPart("bay", bayScene, "Olive groves and a white beach"),
];
const ALL = [...ISLES, ...PARTS];
/** the place with this id: an island, or a section of the largest one */
export const placeOf = (id: string | null | undefined): Isle | null => ALL.find((i) => i.id === id) ?? null;
export const isle = (id: string) => placeOf(id) ?? ISLES[0]!;
/** the whole island a place belongs to (itself, unless it is a section) */
export const wholeOf = (i: Isle): Isle => (i.part ? isle(i.part.of) : i);
/** the section of the largest island with this id */
export const sectionIsle = (s: SectionId) => ALL.find((i) => i.part?.id === s)!;
/** the place you land at an island's own point (x, z): the section there, if it has sections */
export const landingAt = (i: Isle, x: number, z: number) => (i.part ? sectionIsle(sectionAt(x, z)) : i);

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
    if (i.near && !i.wild) near = Math.min(near, d);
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
    if (i.near && !i.wild) near = Math.min(near, d);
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
/** the box in your arms, carried over the line from one section into the next */
type Carried = { kind: "crate" | "barrel" | "jar" | "store" | "chest"; items: Record<string, number>; ages?: Record<string, number> };
let carried: Carried | null = null;
export const setCarried = (b: Carried | null) => { carried = b; };
export const takeCarried = () => { const b = carried; carried = null; return b; };
export const setArrival = (a: Arrival | null) => { pending = a; };
/** the boat sailed in on, for the island that has just been built (once) */
export const takeArrival = (id: IsleId) => { const a = pending && pending.isle === id ? pending : null; if (a) pending = null; return a; };

const SAVE = "cozy-chain-1";
/** where you were: you come back to the exact island on the next visit, restoring an active boat if one was saved */
export function lastIsle(): IsleId {
  try { const s = JSON.parse(localStorage.getItem(SAVE) ?? "null"); return placeOf(s?.isle)?.id ?? "home"; } catch { return "home"; }
}
export function rememberIsle(id: IsleId) { try { localStorage.setItem(SAVE, JSON.stringify({ isle: id })); } catch { /* private mode */ } }
