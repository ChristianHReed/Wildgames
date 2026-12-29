/**
 * The sky's state, shared by the viewer (which draws it) and a game (which runs the clock and the weather): the
 * hour of the day and how cloudy, rainy, foggy and windy it is. A scene without a game leaves `cycle` off and the
 * viewer keeps its old day/night switch.
 *
 * The day: the sun rises at 6:00 in the east (+x), climbs to ~58° over the south (+z) at 13:15 and sets at 20:30 in
 * the west. The moon rises in the east an hour after sunset and sets in the west before dawn. The one light there is
 * swaps from sun to moon in between, while neither is up and it gives nothing (`moonlit`), so no shadow is seen to
 * jump. The sun and the moon themselves are drawn where they are (`sunDir`, `moonDir`), not where the light is.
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
  /** northern lights (0..1): on clear winter nights. The dead in the barrows are most restless then, and the land spirits kindest */
  aurora: 0,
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
/** the light never comes from lower than this (its shadows would have no end) */
const LOW = 0.08;
/**
 * What the viewer lights with at an hour: the light's direction (always a little above the horizon), day (1) to
 * night (0), how much the low sun's warm dusk shows (0..1), and how strong the moonlight is (0..1: none till it is up).
 */
export function lightAt(hour: number) {
  const s = sunDir(hour), m = moonDir(hour);
  const day = smooth(-0.15, 0.1, s[1]!);
  const dusk = day * Math.exp(-((Math.max(0, s[1]!) / 0.22) ** 2));
  const moonlit = smooth(LOW, 0.24, m[1]!);
  let l: number[];
  if (day < 0.02 && m[1]! > LOW) l = m;
  else l = norm([s[0]!, Math.max(LOW, s[1]!), s[2]!]);
  return { light: l, day, dusk, moonlit };
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** "14:05" */
export const clockText = (hour: number) => { const h = wrap(hour), hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${hh}:${String(mm).padStart(2, "0")}`; };
