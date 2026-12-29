/**
 * A blessing: one good thing at a time that stays with you for a day (medieval/land-spirits.ts gives them, for goods
 * left at a well). What each does is asked for here by whatever it helps: your blows and your bow (game.ts), the garden
 * (garden.ts), the animals' gifts (flock.ts), the wind in your sails and the fish on your line (game.ts).
 *
 * It is yours, not the land's: online it goes with you, and it runs out by the hours you live through, wherever that is.
 */
import { setting } from "./setting";

export type Blessing = "blows" | "growth" | "water" | "bow";
/** (`k`: how many times as much; `soon`: how long something takes, against what it did) */
export const BLESS = {
  blows: { icon: "⚔️", name: "Heavier blows", does: "Whatever you strike with hits a quarter harder", k: 1.25 },
  growth: { icon: "🌱", name: "Good crops and herds", does: "Your crops grow half as fast again, and animals give sooner", k: 1.5, soon: 0.7 },
  water: { icon: "🐟", name: "Fair wind and fish", does: "More wind in your sails, and fish bite much sooner", k: 1.2, soon: 0.6 },
  bow: { icon: "🏹", name: "A truer bow", does: "Drawn sooner, arrows hit a fifth harder, and a horse shakes your aim half as much", k: 1.2, soon: 0.8, sway: 0.5 },
} as const;
/** how long one lasts (hours), and the most there can be left of it */
export const LASTS = 24, MOST = 48;

const KEY = `${setting.save}island-blessing-1`;
let on: { kind: Blessing; left: number } | null = null, last = -1, saved = 0;
try { const s = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (s && s.kind in BLESS && s.left > 0 && s.left <= MOST) on = { kind: s.kind, left: +s.left }; } catch { /* none */ }
const save = () => { saved = on?.left ?? 0; try { if (on) localStorage.setItem(KEY, JSON.stringify(on)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

export const blest = (k: Blessing) => on?.kind === k;
/** which one you have, and the hours left of it */
export const blessing = (): Readonly<{ kind: Blessing; left: number }> | null => on;
export function bless(kind: Blessing, hours = LASTS) { on = { kind, left: Math.min(MOST, hours) }; save(); }
/** the clock has moved on to `now` (hours since the first day): what has just run out, if anything has */
export function wearOff(now: number): Blessing | null {
  const gone = last < 0 ? 0 : now - last; last = now;
  if (!on || gone <= 0 || gone > MOST) return null; // (the clock was set, or this is another's land)
  if ((on.left -= gone) > 0) { if (saved - on.left > 0.25) save(); return null; }
  const k = on.kind; on = null; save(); return k;
}
