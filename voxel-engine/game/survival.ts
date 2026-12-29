/**
 * Staying alive (`setting.survival`, The Realm): water and sleep beside the hunger bar, and health under them all.
 *
 * Each of the three needs runs down by itself. None of them kills at once: one that is empty wears your health away
 * (`RUIN`), slowly enough to reach a well or a bed, and health mends by itself only while none of them is low. At no
 * health you fall, and come round at the inn of the nearest town (game.ts `passOut`).
 *
 * Health is the game's three hearts (a bite takes about one: game.ts `hurt`), shown as a bar.
 */
export const WHOLE = 3;
/** a full bar of water lasts this long (s); running and a summer's day use it up faster */
const WATER_LASTS = 13 * 60, RUNNING = 1.4, HOT = 1.3;
/** a night's sleep keeps you going for this many hours of the clock: from sunrise till past midnight, and then you tire */
const AWAKE = 24;
/** how long an empty bar takes to wear all your health away (s) */
export const RUIN = { food: 330, water: 240, sleep: 600 };
/** all your health back, with every need met (s), and how long after a bite it starts */
const MENDS = 150; export const AFTER_BITE = 30;
/** under this a need is low: its bar turns red, and nothing mends */
export const LOW = 25;
/** the drinks a full waterskin holds, and what one gives */
export const SKIN = 4, SIP = 25;
/** a water jug, for the backpack: each one carries this many drinks more */
export const JUG = "Water jug", JUG_HOLDS = 8;
/** the drinks in one measure of a barrel's water (a barrel holds 12: storage.ts HOLDS) */
export const DIP = 2;
/** where the needs stand when you come round at an inn (at least) */
export const ROUND = { food: 40, water: 60, sleep: 50, hearts: WHOLE / 2 };

/** what food gives besides: water, and health (0..100) */
export const WETS: Record<string, number> = { Milk: 20, Apple: 6, Peach: 8, Orange: 10, Lemon: 5, Coconut: 15, Grapes: 4, Cherries: 3, Blueberries: 3, Tomato: 5, Strawberries: 4, Ale: 25 };
/** (a land adds its own: medieval/terms.ts) */
export const HEALS: Record<string, number> = { "Dried herbs": 20, Honey: 12 };
const BOWL = /\b(stew|soup)$/i;
export const wetsOf = (k: string) => WETS[k] ?? (BOWL.test(k) ? 15 : 0);
/** and what wakes you up (0..100 of the sleep bar) */
export const WAKES: Record<string, number> = {};
export const wakesOf = (k: string) => WAKES[k] ?? 0;
export const healsOf = (k: string) => HEALS[k] ?? (BOWL.test(k) ? 10 : 0);

export type Need = "food" | "water" | "sleep";
const WARN: Record<Need, readonly [string, string]> = {
  food: ["🍽 Hungry! Open 🎒 and eat, or cook something", "🍽 You're starving, and it's wearing you down. Eat something!"],
  water: ["💧 Thirsty! Drink at a well, a river or the lake, from your waterskin, or a barrel of water", "💧 You're parched, and it's wearing you down. Find water!"],
  sleep: ["😴 Tired! Find a bed at an inn, or lie down where you are", "😴 You're worn out, and it's wearing you down. Get some sleep!"],
};

export class Vitals {
  /** 0..100 each; the drinks you carry, in the waterskin and the jugs together */
  water = 100; sleep = 85; skin = SKIN;
  private told = new Map<Need, number>();
  /**
   * Time goes by, awake: `hours` on the game's clock. `food`: the hunger bar; `whole`: the hearts now; `bitten`: too
   * soon after a bite to mend. Returns how the hearts change, what they are being worn away by, and a warning if one is due.
   */
  step(dt: number, o: { hours: number; food: number; whole: number; bitten: boolean; run: boolean; hot: boolean; /** a share of the usual thirst (game/runes.ts) */ slow?: number }): { hearts: number; by: Need | null; say: string | null } {
    this.water = Math.max(0, this.water - (100 / WATER_LASTS) * (o.run ? RUNNING : 1) * (o.hot ? HOT : 1) * (o.slow ?? 1) * dt);
    this.sleep = Math.max(0, this.sleep - (100 / AWAKE) * o.hours);
    const now: Record<Need, number> = { food: o.food, water: this.water, sleep: this.sleep }, needs: Need[] = ["water", "food", "sleep"];
    let hearts = 0, by: Need | null = null, say: string | null = null;
    for (const n of needs) {
      if (now[n] <= 0) { hearts -= (WHOLE / RUIN[n]) * dt; by ??= n; }
      const lvl = now[n] <= 0 ? 2 : now[n] < LOW - 3 ? 1 : 0, was = this.told.get(n) ?? 0;
      if (lvl > was && !say) { say = WARN[n][lvl - 1]!; this.told.set(n, lvl); } else if (now[n] > LOW + 5) this.told.delete(n);
    }
    if (!by && !o.bitten && o.whole < WHOLE && needs.every((n) => now[n] >= LOW)) hearts = Math.min(WHOLE - o.whole, (WHOLE / MENDS) * dt);
    return { hearts, by, say };
  }
  drink(n: number) { this.water = Math.max(1, Math.min(100, this.water + n)); }
  rest(n: number) { this.sleep = Math.max(1, Math.min(100, this.sleep + n)); }
  /** a drink from what you carry (false: it is empty) */
  sip() { if (this.skin < 1) return false; this.skin--; this.drink(SIP); return true; }
  /** at a well or a stream: all you want, and the skin and the jugs filled (`most`: the drinks they hold) */
  fill(most = SKIN) { this.water = 100; this.skin = most; }
  /** the same out of a barrel with so many measures in it; returns how many are gone */
  dip(measures: number, most = SKIN) {
    let used = 0;
    while (used < measures && this.water <= 100 - SIP / 2) { this.drink(DIP * SIP); used++; }
    while (used < measures && this.skin < most) { this.skin = Math.min(most, this.skin + DIP); used++; }
    return used;
  }
  save() { return { w: +this.water.toFixed(1), s: +this.sleep.toFixed(1), k: this.skin }; }
  load(v: unknown) {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, num = (x: unknown, most: number, d: number) => (typeof x === "number" && isFinite(x) ? Math.max(0, Math.min(most, x)) : d);
    this.water = num(o.w, 100, this.water); this.sleep = num(o.s, 100, this.sleep); this.skin = Math.floor(num(o.k, 999, this.skin));
  }
}
