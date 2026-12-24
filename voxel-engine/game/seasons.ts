/**
 * The year on the islands: summer, autumn, winter, spring, each lasting `DAYS` days of the clock (game/weather.ts,
 * ~24 minutes a day), so a whole year is about three hours of play. You arrive at the start of summer.
 *
 * A season holds for most of its days and turns into the next over the last half day, so the colours and the
 * snow come and go gradually (farm/viewer.ts reads `sky.season` and `sky.snow`):
 *  - spring: fresh bright green, blossom on the broad-leaved trees, green young wheat
 *  - summer: the islands as painted, golden wheat
 *  - autumn: leaves gold and rust, the grass gone olive
 *  - every garden crop has its own seasons (crops.ts); planted trees, bushes and flowers grow fastest in spring and slowly
 *    in winter (`seasonGrowth`)
 *  - winter: brown trees and grass, snow lying on what faces the sky; ice floes and bergs out at sea (island/chain/seas.ts)
 *
 * ?season=spring|summer|autumn|winter starts in that season (tests, screenshots).
 */
import { sky } from "../farm/sky";

export type SeasonId = "spring" | "summer" | "autumn" | "winter";
export const SEASONS: { id: SeasonId; name: string; icon: string; tell: string }[] = [
  { id: "spring", name: "Spring", icon: "🌸", tell: "Spring: blossom on the trees and the wheat coming up green" },
  { id: "summer", name: "Summer", icon: "🌻", tell: "Summer: long warm days and the wheat turning gold" },
  { id: "autumn", name: "Autumn", icon: "🍂", tell: "Autumn: the leaves are turning" },
  { id: "winter", name: "Winter", icon: "❄️", tell: "Winter: snow on the hills, and ice floes and bergs out at sea" },
];
/** days of the clock in each season */
export const DAYS = 2;
/** the day count is offset so day 0 is the first morning of summer */
const START = 1;
/** how much of a season's end it takes to turn into the next (medieval/feasts.ts makes it shorter, so a feast on a season's last evening still has its weather) */
export const year = { turn: 0.25 };

const smooth = (x: number) => x * x * (3 - 2 * x);
/** where in the year a moment is: 0 spring, 1 summer, 2 autumn, 3 winter (4 is spring again); held flat through most of a season */
export function seasonAt(day: number, hour: number) {
  const x = START + (day + hour / 24) / DAYS, i = Math.floor(x), f = x - i;
  return (i + smooth(Math.max(0, (f - (1 - year.turn)) / year.turn))) % 4;
}
/** which season it is now (the nearest) */
export const seasonOf = (s: number) => SEASONS[Math.round(s) % 4]!;
/** the day within this season, from 1 */
export const dayOfSeason = (day: number) => (Math.floor(day) % DAYS) + 1;

/** the first day of a season (from a day count, the next one at or after it) */
export function dayFor(id: SeasonId, from: number) {
  const want = SEASONS.findIndex((s) => s.id === id);
  let d = Math.ceil(from / DAYS) * DAYS;
  while ((START + d / DAYS) % 4 !== want) d += DAYS;
  return d;
}

/** set the sky's season, snow and sea ice for this moment */
export function applySeason(day: number, hour: number) {
  const s = seasonAt(day, hour);
  sky.season = s;
  // snow and ice lie through winter, gathering as autumn turns and melting as spring comes
  const w = Math.max(0, 1 - Math.abs(s - 3) * 1.6);
  sky.snow = w; sky.ice = w;
  return s;
}

/** how fast planted trees, bushes and flowers grow now (yard.ts; the garden's crops go by crops.ts paceOf): spring 1.3, summer 1, autumn 0.75, winter 0.35 (blended as one season turns into the next) */
export function seasonGrowth() {
  const s = sky.season, R = [1.3, 1, 0.75, 0.35], i = Math.floor(s) % 4, f = s - Math.floor(s);
  return R[i]! + (R[(i + 1) % 4]! - R[i]!) * f;
}
