/**
 * The day and the weather on the islands, and the clothes that keep you going through them.
 *
 * The clock: a day passes in about 24 minutes. Daylight (6:00 to 20:30) runs at 1 hour every 75 seconds; the night
 * goes twice as fast (it is dark, and there is less to do). The ☰ menu can skip to the evening or the next morning.
 *
 * The weather comes in spells of 3 to 6 minutes, each leading to the next by the odds in `NEXT` (clouds before
 * rain, rain before a storm, fog on calm mornings). A spell fades into the next over half a minute.
 *
 * What it asks of you: being cold (at night, in fog, in a storm, out at sea in a strong wind) or wet (rain, storms)
 * without the clothes for it makes you burn food faster: the hunger bar drains nearly twice as fast for each. A
 * wool jumper keeps out the cold; oilskins and a sou'wester keep you dry. Under your own roof you need neither.
 * The clothes are bought on the upgrade path (game/progress.ts) and put on by themselves when the weather calls
 * for them (the player character wears them: farm/character.ts `Outfit`).
 */
import { setting } from "./setting";
import { sky, lightAt, SUNRISE, SUNSET } from "../farm/sky";

export type WeatherId = "clear" | "cloudy" | "windy" | "rain" | "storm" | "fog";
export type Spell = { name: string; icon: string; nightIcon?: string; cloud: number; rain: number; fog: number; wind: number; cold: boolean; wet: boolean; coldAtSea?: boolean; tell: string };
export const WEATHER: Record<WeatherId, Spell> = {
  clear: { name: "Clear", icon: "☀️", nightIcon: "🌙", cloud: 0.04, rain: 0, fog: 0, wind: 1, cold: false, wet: false, tell: "Fine and clear" },
  cloudy: { name: "Cloudy", icon: "⛅", nightIcon: "☁️", cloud: 0.55, rain: 0, fog: 0.05, wind: 1.15, cold: false, wet: false, tell: "Grey skies" },
  windy: { name: "Windy", icon: "🌬️", cloud: 0.3, rain: 0, fog: 0, wind: 2.1, cold: false, wet: false, coldAtSea: true, tell: "A stiff wind: cold out on the water" },
  rain: { name: "Rain", icon: "🌧️", cloud: 0.85, rain: 0.7, fog: 0.15, wind: 1.4, cold: false, wet: true, tell: "Rain: you'll get soaked without oilskins" },
  storm: { name: "Storm", icon: "⛈️", cloud: 1, rain: 1, fog: 0.25, wind: 2.6, cold: true, wet: true, tell: "A storm: wet and cold. Best stay in" },
  fog: { name: "Fog", icon: "🌫️", cloud: 0.6, rain: 0, fog: 1, wind: 0.5, cold: true, wet: false, tell: "Thick fog: damp and chilly" },
};
/** what each spell may turn into (weights) */
const NEXT: Record<WeatherId, Partial<Record<WeatherId, number>>> = {
  clear: { clear: 3, cloudy: 3, windy: 1.5, fog: 1 },
  cloudy: { clear: 2, cloudy: 1, rain: 3, windy: 1 },
  windy: { clear: 2, cloudy: 2, storm: 1 },
  rain: { cloudy: 3, rain: 1, storm: 1, clear: 1 },
  storm: { rain: 3, cloudy: 1 },
  fog: { clear: 3, cloudy: 2 },
};
/** while you are learning (the tour), the weather stays kind */
const KIND: WeatherId[] = ["clear", "cloudy"];

export type Need = "cold" | "wet";
export type ClothesId = "jumper" | "oilskins";
export type Clothes = { id: ClothesId; icon: string; name: string; price: number; keeps: Need; blurb: string };
export const CLOTHES: Clothes[] = [
  { id: "jumper", icon: "🧶", name: "Wool jumper", price: 30, keeps: "cold", blurb: "Warm through cold nights, fog and storms" },
  { id: "oilskins", icon: "🧥", name: "Oilskins & sou'wester", price: 70, keeps: "wet", blurb: "Dry in rain and storms" },
];
export const NEED_TEXT: Record<Need, { icon: string; name: string; fix: string }> = {
  cold: { icon: "🥶", name: "Cold", fix: "A wool jumper would keep you warm" },
  wet: { icon: "💧", name: "Soaked", fix: "Oilskins would keep you dry" },
};
/** how much faster the hunger bar drains for each need the clothes don't meet */
export const NEED_DRAIN = 0.8;

/** real seconds for one hour of the clock: by day, by night */
const DAY_HOUR = 75, NIGHT_HOUR = 37.5;
const isNight = (h: number) => h < SUNRISE || h >= SUNSET;

export class Weather {
  hour = 9;
  /** whole days gone by (the seasons turn with them: game/seasons.ts) */
  day = 0;
  id: WeatherId = "clear";
  next: WeatherId = "cloudy";
  /** seconds left of this spell */
  left = 240;
  private flashT = 6;
  /** told when the spell changes (for a word on screen) */
  onChange: ((w: Spell, id: WeatherId) => void) | null = null;

  constructor() { sky.cycle = true; this.apply(1); }

  load(s: { hour?: number; day?: number; id?: WeatherId; next?: WeatherId; left?: number } | undefined) {
    if (!s) return;
    if (typeof s.day === "number" && isFinite(s.day)) this.day = Math.max(0, s.day);
    if (typeof s.hour === "number") this.hour = ((s.hour % 24) + 24) % 24;
    if (s.id && WEATHER[s.id]) this.id = s.id;
    if (s.next && WEATHER[s.next]) this.next = s.next;
    if (typeof s.left === "number") this.left = s.left;
    this.apply(1);
  }
  save() { return { hour: this.hour, day: this.day, id: this.id, next: this.next, left: this.left }; }

  get spell() { return WEATHER[this.id]; }
  get night() { return lightAt(this.hour).day < 0.5; }
  /** the icon for now (a moon on a clear night) */
  get icon() { const w = this.spell; return this.night && w.nightIcon ? w.nightIcon : w.icon; }

  /** force a spell now (tests, ?weather=) */
  set(id: WeatherId) { this.id = id; this.left = 240; this.next = this.pick(id, false); this.apply(1); }

  update(dt: number, calm: boolean) {
    this.hour += dt / (isNight(this.hour) ? NIGHT_HOUR : DAY_HOUR);
    if (this.hour >= 24) { this.hour -= 24; this.day++; }
    sky.hour = this.hour;
    if (calm && !KIND.includes(this.id)) this.set(this.pick(this.id, true));
    if ((this.left -= dt) <= 0) {
      this.id = calm && !KIND.includes(this.next) ? "cloudy" : this.next;
      this.next = this.pick(this.id, calm);
      this.left = 180 + Math.random() * 180;
      this.onChange?.(this.spell, this.id);
    }
    this.apply(Math.min(1, dt / 30));
    // a storm's lightning, every 8-20 s
    if (this.id === "storm" && sky.rain > 0.6 && (this.flashT -= dt) <= 0) { this.flashT = 8 + Math.random() * 12; sky.flash = 1; }
  }
  /** the sky eases toward the spell's look */
  private apply(k: number) {
    const w = this.spell;
    sky.cloud += (w.cloud - sky.cloud) * k; sky.rain += (w.rain - sky.rain) * k;
    sky.fog += (w.fog - sky.fog) * k; sky.wind += (w.wind - sky.wind) * k;
    const lit = setting.aurora && this.id === "clear" && Math.round(sky.season) % 4 === 3 && lightAt(this.hour).day < 0.05 ? 1 : 0;
    sky.aurora += (lit - sky.aurora) * Math.min(1, k * 2);
    sky.hour = this.hour;
  }
  private pick(from: WeatherId, calm: boolean): WeatherId {
    const odds = Object.entries(NEXT[from]).filter(([id]) => !calm || KIND.includes(id as WeatherId)) as [WeatherId, number][];
    if (!odds.length) return "clear";
    let r = Math.random() * odds.reduce((a, [, n]) => a + n, 0);
    for (const [id, n] of odds) if ((r -= n) <= 0) return id;
    return odds[0]![0];
  }
  /** on to the evening (by day) or the next morning (at night) */
  skip() {
    if (!this.night) this.hour = SUNSET - 0.4;
    else { if (this.hour > SUNRISE) this.day++; this.hour = SUNRISE + 0.4; }
    sky.hour = this.hour;
  }

  /** what the weather asks of you now (out in it: under a roof, nothing) */
  needs(atSea: boolean, sheltered: boolean): Need[] {
    if (sheltered) return [];
    const w = this.spell, out: Need[] = [];
    if (this.night || w.cold || (atSea && w.coldAtSea)) out.push("cold");
    if (w.wet && sky.rain > 0.3) out.push("wet");
    return out;
  }
}

/** the clothes that meet a need */
export const clothesFor = (n: Need) => CLOTHES.find((c) => c.keeps === n)!;
