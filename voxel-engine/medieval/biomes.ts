/**
 * Which kind of country a place in the realm is. The one map that all of nature goes by: the plants (land.ts, undergrowth.ts,
 * trees.ts) and the ground they stand on.
 *
 * It is worked out from the land itself (how high, how steep, how wooded, what water is near), so it needs no data of its own
 * and is the same each time. Places are in the game's metres, the town's square at 0, 0.
 */
import { noise } from "../farm/farm-scene";
import { WATER_Y, smooth as ease } from "../island/chain/kit";
import { countryAt, lowBogAt, seaAt, slopeAt, woodAt } from "./realm";
import { ironAt } from "./ironwood";

export type Biome =
  | "water" /** the sea's sand and dunes */ | "shore" /** the edge of a lake or a river */ | "bank" /** flat, wet, open ground: low by the water, or in a hollow of the uplands */ | "bog"
  | "meadow" /** oak, ash, elm, birch */ | "greenwood" /** spruce and pine, on higher ground */ | "pinewood" /** the middle of a big wood, where nobody has ever felled: `old` is over a half */ | "oldwood"
/** the dark spruces of Ironwood (ironwood.ts), and nowhere else */ | "ironwood"
  | "heath" /** above the trees */ | "fell" | "snow";
export const BIOMES: readonly Biome[] = ["water", "shore", "bank", "bog", "meadow", "greenwood", "pinewood", "oldwood", "ironwood", "heath", "fell", "snow"];

/** where the town's square is on the map */
const OX = 2100, OZ = 160;

/** how high the snow lies here (it is ragged, and lower in the lee) */
export const snowLine = (x: number, z: number) => 82 + (noise(x * 0.012, z * 0.012, 77) - 0.5) * 26 + (noise(x * 0.1, z * 0.1, 78) - 0.5) * 7;
/** is this high enough for spruce and pine rather than oak and ash? */
export const conifers = (x: number, z: number, h: number) => h + (noise(x * 0.008, z * 0.008, 907) - 0.5) * 50 > 24;

/** how far inside a big wood a place is, 0 to 1: it must be thick here and 45 m off on every side. Kept by the 12 m, as it takes a look round */
const olds = new Map<number, number>(), STEP = 12, REACH = 45;
export function oldAt(x: number, z: number) {
  const i = Math.floor(x / STEP), j = Math.floor(z / STEP), key = (j + 32768) * 65536 + i + 32768, had = olds.get(key);
  if (had !== undefined) return had;
  const cx = (i + 0.5) * STEP + OX, cz = (j + 0.5) * STEP + OZ; let v = ease(0.5, 0.68, woodAt(cx, cz));
  if (v > 0) { let sum = 0, least = 1; for (let k = 0; k < 6; k++) { const w = woodAt(cx + Math.cos(k * 1.0472) * REACH, cz + Math.sin(k * 1.0472) * REACH); sum += w / 6; least = Math.min(least, w); } v *= ease(0.52, 0.66, sum) * ease(0.2, 0.45, least); }
  if (olds.size > 40000) olds.clear();
  olds.set(key, v); return v;
}
/** how wet flat open ground is, 0 to 1 (over a half: a bog): low by the water (realm.ts cuts the pools there), and in the flattest hollows of the uplands */
export function wetAt(x: number, z: number, h: number, slope?: number, wood?: number) {
  if (h < WATER_Y || h > 58) return 0;
  if (h < 7) return lowBogAt(x + OX, z + OZ);
  const up = ease(24, 32, h); if (up <= 0) return 0;
  const w = ease(0.5, 0.66, noise(x * 0.011, z * 0.011, 941) * 0.75 + noise(x * 0.05, z * 0.05, 942) * 0.25 + up * 0.04) * up;
  return w <= 0 ? 0 : w * (1 - ease(0.1, 0.24, slope ?? slopeAt(x + OX, z + OZ))) * (1 - ease(0.35, 0.6, wood ?? woodAt(x + OX, z + OZ)));
}
/** whose sand and rock a place has: black sand under basalt in the north, white under limestone in the south, gold and granite elsewhere (they mingle, grain by grain, where they meet) */
export type Sand = "black" | "gold" | "white";
export function sandAt(x: number, z: number): Sand {
  const c = countryAt(x + OX, z + OZ), k = Math.abs(c); if (k < 0.02) return "gold";
  return k > 0.98 || k > noise(x * 0.9, z * 0.9, 943) ? (c < 0 ? "black" : "white") : "gold";
}

/** the kind of country at a place; `h`: how high its ground is */
export function biomeAt(x: number, z: number, h: number): Biome {
  if (h < WATER_Y) return "water";
  if (h > 55 && h > snowLine(x, z)) return "snow";
  const X = x + OX, Z = z + OZ, wood = woodAt(X, Z);
  if (h < 7 && lowBogAt(X, Z) > 0.5) return "bog";
  if (h < 2.6) { const sea = seaAt(X, Z); if (sea && h < 2.6 - wood) return "shore"; if (!sea && h < 1.1) return "bank"; }
  if (h > 66 || (h > 52 && wood < 0.35)) return "fell";
  if (ironAt(x, z) > 0.5 && h >= 1.4) return "ironwood";
  if (wood > 0.42) return oldAt(x, z) > 0.5 ? "oldwood" : conifers(x, z, h) ? "pinewood" : "greenwood";
  if (h >= 7 && wetAt(x, z, h, undefined, wood) > 0.5) return "bog";
  return h > 34 ? "heath" : "meadow";
}
