/**
 * Three ranks, one for each way of living: fisherman, farmer, trader. Nobody picks a calling: a rank grows by doing the
 * work, and one player can reach the top of all three.
 *
 *  - `RANKS`: each path's five steps up, with what each opens (progress.ts `rank` on an upgrade) and what it adds to the
 *    way you play (`PERK`: the numbers the game reads)
 *  - points follow the worth in coins of what you landed, picked or carried (`WORTH`), so dear work counts for more, and
 *    `AT` is how many each rank takes. By the time you can pay for a path's next upgrade by its own work, you are about
 *    ready for it: `npm run loops` prints the days
 *  - a save from before the ranks starts with what its boats, rods, buildings and catch book show for (progress.ts `ranksOwed`)
 *
 * Kept in localStorage "cozy-island-ranks-1". Online the household shares its ranks, like its purse.
 */
import { setting } from "./setting";
export type Path = "fisher" | "farmer" | "trader";
export const PATHS: Path[] = ["fisher", "farmer", "trader"];

/** points for each rank */
export const AT = [0, 80, 400, 1500, 4500, 11000];
export const TOP = AT.length - 1;

export const RANKS: Record<Path, { icon: string; title: string; how: string; names: string[]; adds: string[] }> = {
  fisher: {
    icon: "🎣", title: "Fisherman", how: "Grows with every fish you land and every pot you haul",
    names: ["New to the water", "Angler", "Deckhand", "Skipper", "Master fisher", "Old salt"],
    adds: ["", "", "The chart (🗺️) shows where fish are running", "Fish bite sooner", "The chart shows tuna out in the deep", "One catch in four brings one more"],
  },
  farmer: {
    icon: "🌾", title: "Farmer", how: "Grows with everything you pick, reap, milk and gather. More of your crops come up fine with every rank",
    names: ["New to the soil", "Gardener", "Grower", "Smallholder", "Master farmer", "Keeper of the land"],
    adds: ["", "", "Your plants give 10% more", "Seeds come back twice as often", "Your plants give 20% more", "Your plants give a third more"],
  },
  trader: {
    icon: "📦", title: "Trader", how: "Grows with goods you sell, most of all by the crate, and with every job you deliver",
    names: ["New to the quay", "Pedlar", "Dealer", "Shipper", "Master trader", "Merchant of the isles"],
    adds: ["", "", "Hear today what each island will be short of tomorrow, and sign a standing contract (📜 Jobs)", "Crates cost you 5% less, and you can run two contracts", "Every island sells you one more crate of each thing a day", "Crates cost you 10% less, and you can run three contracts"],
  },
};

/** what a rank adds, as numbers */
export const PERK = {
  shoals: (l: number) => l >= 2, tuna: (l: number) => l >= 4,
  /** the wait for a bite */
  wait: (l: number) => (l >= 3 ? 0.8 : 1),
  extraFish: (l: number) => (l >= 5 ? 0.25 : 0),
  harvest: (l: number) => (l >= 5 ? 1 / 3 : l >= 4 ? 0.2 : l >= 2 ? 0.1 : 0),
  seeds: (l: number) => (l >= 3 ? 2 : 1),
  /** more of what you grow comes up fine (crops.ts) */
  fine: (l: number) => l * 0.05,
  tomorrow: (l: number) => l >= 2,
  crateCost: (l: number) => (l >= 5 ? 0.9 : l >= 3 ? 0.95 : 1),
  /** where the roads are the trade (the realm): what crates fetch, the cartloads on the board each day, and what those pay */
  crateSale: (l: number) => (l >= 4 ? 1.1 : 1), loads: (l: number) => (l >= 3 ? 2 : 1), haulage: (l: number) => (l >= 5 ? 1.25 : 1),
  moreCrates: (l: number) => (l >= 4 ? 1 : 0),
};
/** points for each coin's worth: caught, grown (sold raw, both: what you cook of them is worth more), sold as cargo, sold out of
 * your bag (which you mostly grew or caught yourself), paid for a job, and for a standing contract */
export const WORTH = { caught: 1.5, grown: 1.5, cargo: 0.25, loose: 0.1, job: 1, contract: 0.4 };

export const levelAt = (points: number) => { let l = 0; while (l < TOP && points >= AT[l + 1]!) l++; return l; };
/** n things, and now and then more: `share` of them again on average */
export const more = (n: number, share: number, r = Math.random) => { const x = n * share, w = Math.floor(x); return n + w + (r() < x - w ? 1 : 0); };

const KEY = `${setting.save}island-ranks-1`, none = (): Record<Path, number> => ({ fisher: 0, farmer: 0, trader: 0 });
export class Ranks {
  points = none();
  /** what you have been doing lately: old work fades as new work comes in */
  private warm = none();
  /** false when there was nothing kept: a new game, or a save from before the ranks */
  load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (!s?.points) return false;
      for (const p of PATHS) { this.points[p] = Math.max(0, +s.points[p] || 0); this.warm[p] = Math.max(0, +s.warm?.[p] || 0); }
      return true;
    } catch { return false; }
  }
  save() {
    const r = (o: Record<Path, number>) => Object.fromEntries(PATHS.map((p) => [p, Math.round(o[p] * 10) / 10]));
    try { localStorage.setItem(KEY, JSON.stringify({ points: r(this.points), warm: r(this.warm) })); } catch { /* private mode */ }
  }
  level(p: Path) { return levelAt(this.points[p]); }
  get levels(): Record<Path, number> { return { fisher: this.level("fisher"), farmer: this.level("farmer"), trader: this.level("trader") }; }
  name(p: Path) { return RANKS[p].names[this.level(p)]!; }
  /** how far to the next rank, 0..1 (at the top: 1) */
  share(p: Path) { const l = this.level(p); return l >= TOP ? 1 : (this.points[p] - AT[l]!) / (AT[l + 1]! - AT[l]!); }
  /** the path you are on just now: what the next goal follows */
  lean(): Path { return PATHS.reduce((a, b) => (this.warm[b] > this.warm[a] ? b : a)); }
  /** work done; the new rank when it brought one, else 0 */
  earn(p: Path, worth: number) {
    if (!(worth > 0)) return 0;
    const was = this.level(p);
    for (const q of PATHS) this.warm[q] *= Math.exp(-worth / 250);
    this.warm[p] += worth; this.points[p] += worth; this.save();
    const now = this.level(p); return now > was ? now : 0;
  }
  /** an old save: at least this rank on each path */
  start(levels: Record<Path, number>, caught = 0) {
    for (const p of PATHS) this.points[p] = Math.max(this.points[p], AT[Math.min(TOP - 1, levels[p])]!), this.warm[p] = levels[p];
    this.points.fisher = Math.max(this.points.fisher, caught); this.save();
  }
}
