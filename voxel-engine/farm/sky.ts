/**
 * The sky's state, shared by the viewer (which draws it) and a game (which runs the clock and the weather): the
 * hour of the day and how cloudy, rainy, foggy and windy it is. A scene without a game leaves `cycle` off and the
 * viewer keeps its old day/night switch.
 *
 * The day: the sun rises at 6:00 in the east (+x), climbs to ~58° over the south (+z) at 13:15 and sets at 20:30 in
 * the west. The moon rises an hour after sunset and sets before dawn, so the light only swaps from sun to moon
 * while it is fully dark (a shadow that jumped across the ground in daylight would show).
 */
export const SUNRISE = 6, SUNSET = 20.5, MOONRISE = 21.5, MOONSET = 5;

export const sky = {
  /** the game runs a clock (false: the viewer's own day/night switch) */
  cycle: false,
  /** 0..24 */
  hour: 10,
  /** 0..1: more cloud, an overcast grey; rain falling; fog thickening the haze; the wind (1: a breeze, 2.5: a gale) */
  cloud: 0, rain: 0, fog: 0, wind: 1,
  /** a lightning flash, 0..1 (fades by itself) */
  flash: 0,
  /** the sea (farm/sea.ts): the swell's height where you are (m, crest over the still water line) and a storm's
   * short breaking chop on top (0..1) */
  swell: 0.07, chop: 0,
  /** the year (game/seasons.ts): 0 spring, 1 summer, 2 autumn, 3 winter, in between while one turns into the next;
   * snow lying on the ground (0..1); ice on the sea (0..1) */
  season: 1, snow: 0, ice: 0,
  /** the ☰ menu's day/night button: the game moves its clock on (to the evening, or the next morning) */
  skip: null as null | (() => void),
};

/** how stormy it is, 0..1 (the wind past a breeze) */
export const storminess = () => Math.max(0, Math.min(1, (sky.wind - 1) / 1.6));

const norm = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!, v[2]!); return v.map((x) => x / l); };
const wrap = (h: number) => ((h % 24) + 24) % 24;

/** the sun's direction at an hour (unit, toward it; below the horizon at night) */
export function sunDir(hour: number) {
  const th = (Math.PI * (wrap(hour) - SUNRISE)) / (SUNSET - SUNRISE);
  return norm([Math.cos(th), Math.sin(th) * 0.85, 0.42]);
}
/** the moon's (it crosses the sky lower, through the night) */
export function moonDir(hour: number) {
  const th = (Math.PI * (wrap(hour - MOONRISE))) / (24 - MOONRISE + MOONSET);
  return norm([Math.cos(th), Math.sin(th) * 0.6, 0.3]);
}
/**
 * What the viewer lights with at an hour: the light's direction (always a little above the horizon), day (1) to
 * night (0), and how much the low sun's warm dusk shows (0..1).
 */
export function lightAt(hour: number) {
  const s = sunDir(hour), m = moonDir(hour);
  const day = smooth(-0.15, 0.1, s[1]!);
  const dusk = day * Math.exp(-((Math.max(0, s[1]!) / 0.22) ** 2));
  let l: number[];
  if (day < 0.02 && m[1]! > 0.08) l = m;
  else l = norm([s[0]!, Math.max(0.08, s[1]!), s[2]!]);
  return { light: l, day, dusk };
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** "14:05" */
export const clockText = (hour: number) => { const h = wrap(hour), hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${hh}:${String(mm).padStart(2, "0")}`; };
