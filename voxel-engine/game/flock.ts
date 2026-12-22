/**
 * What the animals give: hens an egg, goats their milk, sheep their wool. Each one is kept by its number on its
 * island, with when it was last tended (the game's clock), so it carries on after a reload or a voyage. The picked
 * vines (vines.ts) are kept in the same save: localStorage "cozy-island-flock-1:<isle>".
 */
import type { AnimalTarget } from "./layout";
import type { Vines } from "./vines";

export type Gift = { item: string; n: number; every: number; icon: string; label: string; said: string };
/** (a lamb gives nothing yet) */
export const GIFTS: Partial<Record<AnimalTarget["kind"], Gift>> = {
  hen: { item: "Egg", n: 1, every: 480, icon: "🥚", label: "Take an egg", said: "Another egg in a few hours" },
  goat: { item: "Milk", n: 1, every: 480, icon: "🥛", label: "Milk the goat", said: "She'll have more in a few hours" },
  sheep: { item: "Wool", n: 2, every: 1440, icon: "🧶", label: "Shear the sheep", said: "The fleece grows back in a day" },
};
const SAVE = "cozy-island-flock-1";

export class Flock {
  private last = new Map<number, number>();
  constructor(private isle: string, private vines: Vines) {}
  ready(a: { id: number; kind: AnimalTarget["kind"] }, now: number) { const g = GIFTS[a.kind]; return !!g && now - (this.last.get(a.id) ?? -1e9) >= g.every; }
  /** a sheep whose fleece has yet to grow back */
  shorn(id: number, now: number) { return now - (this.last.get(id) ?? -1e9) < GIFTS.sheep!.every * 0.7; }
  tend(id: number, now: number) { this.last.set(id, now); }
  save() {
    const vines = this.vines.rows.map((r, i) => [i, Math.round(r.picked)]).filter((e) => e[1]! > -1e8);
    if (!this.last.size && !vines.length) return;
    try { localStorage.setItem(`${SAVE}:${this.isle}`, JSON.stringify({ animals: [...this.last].map(([i, t]) => [i, Math.round(t)]), vines })); } catch { /* private mode */ }
  }
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(`${SAVE}:${this.isle}`) ?? "null");
      for (const [i, t] of s?.animals ?? []) this.last.set(+i, +t);
      for (const [i, t] of s?.vines ?? []) if (this.vines.rows[+i]) this.vines.rows[+i]!.picked = +t;
    } catch { /* all of them ready */ }
  }
}
