/**
 * Every place built on the realm: Lakeby (town.ts), Millwath (millford.ts), Aldermere Castle (castle.ts), Saltwick (saltmouth.ts) and, out in the wild, the barrows (barrows.ts), the trolls' crags (crags.ts), the giants' pass (giants-pass.ts), the elves' grove (grove.ts), the Ash (ash.ts) and the serpent's bones (serpent.ts),
 * as the land sees them (land.ts): the ground each keeps level, its colours, what it keeps clear of trees and what stands on it.
 * Another town is another `Site` in the list. The roads between them are all in one `PATHS` (town.ts).
 */
import type { Kind } from "../farm/farm-scene";
import { inR, type Flats, type Rect, type RGB } from "../island/chain/kit";
import { FLATS, HOUSES, PATHS, TOWN_R, levelTown, roadColor, townColor, townKeeps, townKinds } from "./town";
import { HOUSES as MILL_HOUSES, MILLFORD } from "./millford";
import { CASTLE } from "./castle";
import { GROVE } from "./grove";
import { SITE as BARROWS } from "./barrows";
import { GIANTS_PASS } from "./giants-pass";
import { HOUSES as PORT_HOUSES, SALTMOUTH_SITE } from "./saltmouth";
import { ASH_SITE } from "./ash";
import { SERPENT_SITE } from "./serpent";
import { CRAGS } from "./crags";
import { HALL_SITE, inHall } from "./dwarfhall";
import { within, type Built } from "./plan";
import { TOWN, TOWN2, TOWN3 } from "./terms";

export type H = (x: number, z: number) => number;
export type Site = {
  id: string;
  /** nothing of it (its roads aside) is outside this */
  bounds: Rect;
  /** its streets: among houses and people, where a wagon goes no faster than a trot */
  streets: Rect;
  /** where the town's own ground is level */
  flats: Flats;
  /** level the ground, given the land as it lies */
  level(h: H): void;
  /** its ground, where it makes its own (a bar in the sea) in place of levelling the land's (`h`) */
  ground?(x: number, z: number, h: number): number;
  /** the ground's colour where it has its own; `wide` as townColor's */
  color(x: number, z: number, wide: number): RGB | null;
  /** is this kept clear of wild trees and flowers? */
  keeps(x: number, z: number, m: number): boolean;
  kinds(h: H): Kind[];
  /** nobody lives here: it is no town, wild things may come and fires be laid */
  wild?: boolean;
  /** the land round it keeps its cliffs, in place of being calmed (crags.ts) */
  craggy?: boolean;
  /** why no fire is lit there, though it is no town */
  noFire?: string;
};
const LAKESIDE: Site = { id: "lakeside", bounds: { x0: -TOWN_R, z0: -90, x1: TOWN_R, z1: 90 }, streets: { x0: -46, z0: -50, x1: 46, z1: 46 }, flats: FLATS, level: levelTown, color: townColor, keeps: townKeeps, kinds: townKinds };
export const SITES: readonly Site[] = [LAKESIDE, MILLFORD, CASTLE, SALTMOUTH_SITE, BARROWS, CRAGS, GIANTS_PASS, GROVE, ASH_SITE, SERPENT_SITE, HALL_SITE];
/** everywhere the roads go (coarse, so the open country costs nothing) */
const ROADS: Rect[] = PATHS.lines.map((l) => ({ x0: Math.min(...l.pts.map((p) => p[0])) - 6, z0: Math.min(...l.pts.map((p) => p[1])) - 6, x1: Math.max(...l.pts.map((p) => p[0])) + 6, z1: Math.max(...l.pts.map((p) => p[1])) + 6 }));
const roads = (x: number, z: number) => ROADS.some((r) => inR(x, z, r));

export const levelSites = (h: H) => { for (const s of SITES) s.level(h); };
/** the ground's height with every town's flats in it (`h`: the land's own) */
export function sited(x: number, z: number, h: number) {
  for (const s of SITES) if (inR(x, z, s.bounds)) return s.ground ? s.ground(x, z, h) : h < 0.4 && !s.flats.on(x, z) ? h : s.flats.clamp(x, z, h);
  return h;
}
/** ground made level for something to stand on */
export const levelled = (x: number, z: number) => SITES.some((s) => inR(x, z, s.bounds) && !!s.flats.on(x, z));
export function siteColor(x: number, z: number, wide = 0): RGB | null {
  for (const s of SITES) if (inR(x, z, s.bounds)) return s.color(x, z, wide);
  return roads(x, z) ? roadColor(x, z, wide) : null;
}
export const siteKeeps = (x: number, z: number, m: number) => (roads(x, z) && PATHS.dist(x, z) < m) || SITES.some((s) => inR(x, z, s.bounds, m) && s.keeps(x, z, m));
let kinds: Kind[] | null = null;
/** everything that stands in every town; each model is made when a tile it stands in is first loaded (farm-scene.ts laterKind) */
export const siteKinds = (h: H) => (kinds ??= SITES.flatMap((s) => s.kinds(h)));
/** in a town, or near enough to one that nothing wild comes */
export const inTown = (x: number, z: number, m = 25) => SITES.some((s) => !s.wild && inR(x, z, s.bounds, m));
/** why no fire may be lit there, if it may not */
export const noFireAt = (x: number, z: number) => (inTown(x, z) ? "No open fires in the town: the watchman won't have it" : SITES.find((s) => s.noFire && inR(x, z, s.bounds))?.noFire ?? null);
/** ... or among the giants, where no beast comes either */
export const noBeasts = (x: number, z: number) => inTown(x, z) || inR(x, z, GIANTS_PASS.bounds, 10) || inHall(x, z, 8); // (the ground under the dwarves' hall is far down inside the mountain)
/** in front of each town's inn, facing the street: where you come round when your health runs out (a castle is no town) */
export const INNS = ([[TOWN, HOUSES], [TOWN2, MILL_HOUSES], [TOWN3, PORT_HOUSES]] as [string, readonly Built[]][]).map(([town, l]) => {
  const o = l.find((h) => h.room === "inn")!, [x, z] = within(o, 0, o.hz + 1.9);
  return { town, x, z, yaw: o.yaw + Math.PI };
});
/** on a town's streets */
export const inStreets = (x: number, z: number) => SITES.some((s) => !s.wild && inR(x, z, s.streets));
