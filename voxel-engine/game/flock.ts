/**
 * What the animals give: hens an egg, goats their milk, sheep their wool. Each one is kept by its number on its
 * island, with when it was last tended (the game's clock), so it carries on after a reload or a voyage. The picked
 * vines (vines.ts) are kept in the same save: localStorage "cozy-island-flock-1:<isle>".
 */
import { setting } from "./setting";
import { BLESS, blest } from "./blessing";
import type { AnimalTarget } from "./layout";
import type { Vines } from "./vines";

export type Gift = { item: string; n: number; every: number; icon: string; label: string; said: string };
/** (a lamb gives nothing yet) */
export const GIFTS: Partial<Record<AnimalTarget["kind"], Gift>> = {
  hen: { item: "Egg", n: 1, every: 480, icon: "🥚", label: "Take an egg", said: "Another egg in a few hours" },
  goat: { item: "Milk", n: 1, every: 480, icon: "🥛", label: "Milk the goat", said: "She'll have more in a few hours" },
  sheep: { item: "Wool", n: 2, every: 1440, icon: "🧶", label: "Shear the sheep", said: "The fleece grows back in a day" },
};
const SAVE = `${setting.save}island-flock-1`;

export class Flock {
  private last = new Map<number, number>();
  /** the island's own that have gone away on a boat, and those you set down here: which, and where (game/livestock.ts) */
  away = new Set<number>();
  kept = new Map<number, { kind: AnimalTarget["kind"]; x: number; y: number; z: number }>();
  constructor(private isle: string, private vines: Vines) {}
  ready(a: { id: number; kind: AnimalTarget["kind"] }, now: number) { const g = GIFTS[a.kind]; return !!g && now - (this.last.get(a.id) ?? -1e9) >= g.every * (blest("growth") ? BLESS.growth.soon : 1); }
  /** a sheep whose fleece has yet to grow back */
  shorn(id: number, now: number) { return now - (this.last.get(id) ?? -1e9) < GIFTS.sheep!.every * 0.7; }
  tend(id: number, now: number) { this.last.set(id, now); }
  lastOf(id: number) { return this.last.get(id) ?? -1e9; }
  /** one goes aboard: it is not on this island any more */
  boarded(id: number) { this.kept.delete(id); this.last.delete(id); if (id < 1000) this.away.add(id); }
  /** one is set down on this island */
  landed(id: number, kind: AnimalTarget["kind"], x: number, y: number, z: number, last: number) { this.away.delete(id); this.kept.set(id, { kind, x, y, z }); if (last > -1e8) this.last.set(id, last); }
  /** `held`: one in your arms that came off a boat, kept as if you had set it down where you stand */
  save(held: { id: number; kind: AnimalTarget["kind"]; x: number; y: number; z: number } | null = null) {
    const vines = this.vines.rows.map((r, i) => [i, Math.round(r.picked)]).filter((e) => e[1]! > -1e8);
    const r2 = (v: number) => Math.round(v * 100) / 100, kept = [...this.kept].map(([id, k]) => ({ id, ...k }));
    if (held) kept.push(held);
    if (!this.last.size && !vines.length && !this.away.size && !kept.length && !localStorage.getItem(`${SAVE}:${this.isle}`)) return;
    try { localStorage.setItem(`${SAVE}:${this.isle}`, JSON.stringify({ animals: [...this.last].map(([i, t]) => [i, Math.round(t)]), vines, away: [...this.away], kept: kept.map((k) => ({ id: k.id, kind: k.kind, x: r2(k.x), y: r2(k.y), z: r2(k.z) })) })); } catch { /* private mode */ }
  }
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(`${SAVE}:${this.isle}`) ?? "null");
      for (const [i, t] of s?.animals ?? []) this.last.set(+i, +t);
      for (const i of s?.away ?? []) this.away.add(+i);
      for (const k of s?.kept ?? []) if (k.kind in GIFTS || k.kind === "lamb") this.kept.set(+k.id, { kind: k.kind, x: +k.x, y: +k.y, z: +k.z });
      for (const [i, t] of s?.vines ?? []) if (this.vines.rows[+i]) this.vines.rows[+i]!.picked = +t;
    } catch { /* all of them ready */ }
  }
}
