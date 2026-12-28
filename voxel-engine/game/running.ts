/**
 * What is running: the season, the hour and the weather decide which creatures bite, and how soon.
 *
 *  - `LIKES`: when each kind is about. Every kind can be had all year, but out of its season it is rare, and at its own
 *    hour, in weather it likes, it bites many times as often (`mood`)
 *  - `wait`: fish bite soonest at dawn and dusk and in soft rain, slowest at noon under a clear sky, in a storm and in
 *    the cold of winter
 *  - `running`: the kinds to go out for now, for the catch book, the clock's panel and the fishers' talk
 *
 * How deep the water is and what the rod reaches still come first (catches.ts `bite`). `npm run loops` checks that no
 * season, hour or weather leaves a fisherman with nothing worth casting for.
 */
import { setting } from "./setting";
import { SPECIES, type Species, type Water } from "./catches";
import { priceOf } from "./economy";
import { SEASONS, seasonOf, type SeasonId } from "./seasons";
import { WEATHER, type WeatherId } from "./weather";

export type Watch = "dawn" | "day" | "dusk" | "night";
export const WATCHES: Record<Watch, { icon: string; name: string; from: number }> = {
  dawn: { icon: "🌅", name: "at dawn", from: 5 }, day: { icon: "☀️", name: "by day", from: 9 },
  dusk: { icon: "🌇", name: "at dusk", from: 17 }, night: { icon: "🌙", name: "at night", from: 21 },
};
export const watchAt = (hour: number): Watch => (hour < 5 || hour >= 21 ? "night" : hour < 9 ? "dawn" : hour < 17 ? "day" : "dusk");

/** the sea at a moment: the season (seasons.ts `seasonAt`), the hour and the weather */
export type Sea = { season: number; hour: number; weather: WeatherId };
type Likes = { season: SeasonId[]; watch: Watch[]; sky?: WeatherId[] };
export const LIKES: Record<string, Likes> = {
  Sardine: { season: ["spring", "summer"], watch: ["dusk", "night"] },
  "Red mullet": { season: ["summer", "autumn"], watch: ["dawn"] },
  Mackerel: { season: ["summer", "autumn"], watch: ["dawn", "day"], sky: ["windy", "cloudy"] },
  "Sea bream": { season: ["spring", "autumn"], watch: ["day"], sky: ["clear"] },
  "Sea bass": { season: ["autumn", "winter"], watch: ["dawn", "dusk"], sky: ["windy", "rain", "storm"] },
  Garfish: { season: ["spring", "summer"], watch: ["day"], sky: ["clear"] },
  "Shore crab": { season: ["summer", "autumn"], watch: ["night"] },
  Octopus: { season: ["winter", "spring"], watch: ["night", "dawn"] },
  Squid: { season: ["autumn", "winter"], watch: ["dusk", "night"], sky: ["fog", "cloudy"] },
  Scorpionfish: { season: ["winter", "spring"], watch: ["dusk", "day"], sky: ["cloudy", "rain"] },
  "Thornback ray": { season: ["spring", "summer"], watch: ["night", "dawn"] },
  "Dusky grouper": { season: ["summer", "autumn"], watch: ["day", "dusk"] },
  "Moray eel": { season: ["summer", "autumn"], watch: ["night"] },
  Lobster: { season: ["winter", "spring"], watch: ["night", "dusk"], sky: ["fog", "storm"] },
  Dorado: { season: ["summer", "autumn"], watch: ["day"], sky: ["clear"] },
  Amberjack: { season: ["spring", "winter"], watch: ["dawn", "day"], sky: ["windy"] },
  "Bluefin tuna": { season: ["summer", "autumn"], watch: ["dawn", "day"], sky: ["windy", "cloudy"] },
  Swordfish: { season: ["summer", "winter"], watch: ["night", "dusk"], sky: ["clear"] },
};
/** out of season; at its hour, and at any other; in weather it likes */
const RARE = 0.25, ITS_HOUR = 2, OFF_HOUR = 0.6, ITS_SKY = 1.7;

/** how much of a season it is now, 0..1 (blended as one turns into the next) */
const share = (id: SeasonId, season: number) => { const d = Math.abs(season - SEASONS.findIndex((s) => s.id === id)); return Math.max(0, 1 - Math.min(d, 4 - d)); };
/** how readily a kind bites now, beside its usual */
export function mood(s: Species, sea: Sea) {
  const l = LIKES[s.name]; if (!l) return 1;
  const inSeason = Math.min(1, l.season.reduce((v, id) => v + share(id, sea.season), 0));
  return (RARE + (1 - RARE) * inSeason) * (l.watch.includes(watchAt(sea.hour)) ? ITS_HOUR : OFF_HOUR) * (l.sky?.includes(sea.weather) ? ITS_SKY : 1);
}
const WAIT_WATCH: Record<Watch, number> = { dawn: 0.8, day: 1.1, dusk: 0.8, night: 1 };
const WAIT_SKY: Record<WeatherId, number> = { clear: 1.05, cloudy: 0.95, windy: 1, rain: 0.8, storm: 1.25, fog: 0.95 };
/** how long a bite takes now, beside the usual */
export const wait = (sea: Sea) => WAIT_WATCH[watchAt(sea.hour)] * WAIT_SKY[sea.weather] * (1 + 0.15 * share("winter", sea.season));
/** ... in a word */
export function pace(sea: Sea) { const w = wait(sea); return w < 0.85 ? "They're biting fast" : w < 1.05 ? "They're biting well" : w < 1.2 ? "A little slow" : "Slow just now"; }

/** what one of the usual size is worth */
export const seaValue = (s: Species) => (s.n ?? 1) * priceOf(s.item);
/** the kinds that bite best now with a rod of this tier: in season and at their hour, the dearest first */
export function running(sea: Sea, tier: number, most = 3, water?: Water, ground?: string) {
  return SPECIES.filter((s) => (!water || s.water === water) && (!water || !s.ground || s.ground === ground) && s.rod <= tier && mood(s, sea) > 1.2).sort((a, b) => mood(b, sea) * seaValue(b) - mood(a, sea) * seaValue(a)).slice(0, most);
}
const SKY_WORD: Record<WeatherId, string> = { clear: "clear skies", cloudy: "clouds", windy: "wind", rain: "rain", storm: "storms", fog: "fog" };
/** when to look for a kind, in a line: its seasons, its hours and the weather it likes */
export function whenRuns(s: Species) {
  const l = LIKES[s.name]; if (!l) return "";
  const list = (a: string[]) => a.join(" and ");
  if (setting.plain) return `${list(l.season)}, ${list(l.watch.map((w) => WATCHES[w].name))}${l.sky ? `, likes ${list(l.sky.map((w) => SKY_WORD[w]))}` : ""}`;
  return `${l.season.map((id) => SEASONS.find((x) => x.id === id)!.icon).join("")} ${list(l.season)}, ${l.watch.map((w) => WATCHES[w].icon).join("")} ${list(l.watch.map((w) => WATCHES[w].name))}${l.sky ? `, likes ${l.sky.map((w) => WEATHER[w].icon).join("")}` : ""}`;
}
/** what a fisher on the mole would tell you */
export function seaTalk(sea: Sea, tier: number) {
  const r = running(sea, tier, 2).map((s) => s.name.toLowerCase()), se = seasonOf(sea.season).name.toLowerCase();
  return `${pace(sea)}. ${r.length ? `It's the ${r.join(" and the ")} you want ${WATCHES[watchAt(sea.hour)].name} in ${se}.` : `Not much about ${WATCHES[watchAt(sea.hour)].name} in ${se}. Try at dawn or dusk.`} And keep the big ones: they count for more at market.`;
}
