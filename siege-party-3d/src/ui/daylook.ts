/**
 * The moments of the day, for the light in both views: a pink, misty dawn; a fresh morning; a clear
 * midday; a honey-gold late afternoon; an orange-pink sunset; a violet blue hour as the lamps come on;
 * a silvery moonlit night. Each is a weight from 0 to 1 that rises and falls smoothly with the clock.
 */
import { dayTime, daylight, sunHeight } from "../game/wild";

export type DayLook = {
  /** 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset */
  t: number;
  /** 1 in full day, 0 at night */
  day: number;
  /** the sun's height: 1 at noon, -1 at midnight */
  h: number;
  dawn: number;
  golden: number;
  sunset: number;
  blue: number;
  night: number;
  /** mist lying on the water and in the hollows, early in the day */
  mist: number;
  /** how low the sun is: 0 high, 1 on the horizon (for long shadows) */
  low: number;
};

const ss = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** up from a to b, then down from c to d */
const bump = (a: number, b: number, c: number, d: number, v: number) => ss(a, b, v) * (1 - ss(c, d, v));

export function dayLook(clock: number): DayLook {
  const t = dayTime(clock);
  const day = daylight(clock);
  const h = sunHeight(clock);
  const night = 1 - day;
  return {
    t,
    day,
    h,
    dawn: bump(0.15, 0.21, 0.27, 0.34, t) * (1 - night * 0.6),
    golden: bump(0.6, 0.68, 0.72, 0.77, t),
    sunset: bump(0.7, 0.76, 0.79, 0.84, t),
    blue: bump(0.77, 0.83, 0.88, 0.93, t) * (1 - night * 0.5),
    night,
    mist: bump(0.13, 0.2, 0.3, 0.42, t),
    low: 1 - ss(0.0, 0.55, Math.max(0, h)),
  };
}

type Vec = [number, number, number];
/** a weighted blend of colours: [colour, weight] pairs, the weights need not add to one */
export function blend(parts: [Vec, number][]): Vec {
  let w = 0;
  const o: Vec = [0, 0, 0];
  for (const [c, k] of parts) {
    if (k <= 0) continue;
    w += k;
    for (let i = 0; i < 3; i++) o[i]! += c[i]! * k;
  }
  return w > 0 ? [o[0] / w, o[1] / w, o[2] / w] : o;
}
