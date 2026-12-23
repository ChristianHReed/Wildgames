/**
 * Everything that stands on your home isle and can be moved: the pieces your upgrades give you (garden plots, the store
 * shed, the granary, the cannery, the drying rack, the compost heap, the dock, the rowboat's landing) and what grew or
 * stood there when you came (trees, bushes, rocks, street lamps). Only the house's foundation stays where it is: a
 * paved pad as big as the house will ever be (`foundation`), its kitchen wing with it.
 *
 * `Grounds` only says where each thing is; the island (island/chain/home.ts), the estate (game/estate.ts) and the
 * garden (game/garden.ts) draw it there. A place is [x, z, yaw]. In the save:
 *
 *  - a piece that isn't listed has never been placed: it waits in build mode's strip (game/build.ts), except the few
 *    you start with (`start`), which stand where the island had them;
 *  - `null`: put away, waiting in the strip too;
 *  - a tree or rock that isn't listed is where the island grew it; 0: felled, gone for good.
 *
 * A save from before pieces could be moved has every piece it owned standing where it always stood (`load`).
 * Saved as "cozy-island-grounds-1:<isle>" (the save slots copy every "cozy-" key).
 */
import { setting } from "./setting";
import type { Land, Patch, Cell } from "./land";
import type { Rect } from "./layout";

export type Place = readonly [number, number, number];
export type Piece = {
  id: string; name: string; icon: string;
  /** its ground in its own frame (its place is 0, 0), room to walk round it included */
  g: Rect;
  /** ... or the parts of that it really needs (the dock: its root on the shore, and its water) */
  parts?: Rect[];
  /** where the island had it before pieces could be moved */
  at: Place;
  /** there from the first day */
  start?: boolean;
  /** it can be moved but not put away (you'd be stranded without it) */
  needed?: boolean;
  /** which it is of: a garden plot (its order), a store building, something for the yard, the dock, the rowboat's landing */
  kind: "plot" | "store" | "yard" | "dock" | "landing";
  plot?: number;
};
/** what the isle grew or had on it: how a kind (by the start of its name) is called, how far round it is, how tall */
export type Wild = { like: RegExp; name: string; icon: string; r: number; tall: number; crown: number; tree?: boolean };

export type GroundsPlan = {
  isle: string; pieces: Piece[]; wild: Wild[];
  /** the house's ground, for good */
  foundation: Rect;
  /** the pieces a save's deeds have already paid for */
  owned(deeds: ReadonlySet<string>): string[];
  /** a piece now stands somewhere else (the island moves its dock and its beach) */
  moved?(id: string, at: Place | null): void;
  /** the place nearest `at` where it lies right (the dock and the rowboat's landing lie along the shore); `face`: turn it to the sea too */
  snap?(p: Piece, at: Place, face: boolean): Place;
  /** ground made ready for the pieces that belong to the shore (null: any other, `level` does it) */
  shore?(p: Piece, at: Place, free: (x: number, z: number) => boolean): Patch | string | null;
};

/** cos and sin of a place's turn (exact for quarter turns) */
const cs = (yaw: number) => { const q = yaw / (Math.PI / 2), r = Math.round(q); return Math.abs(q - r) < 1e-6 ? [[1, 0], [0, 1], [-1, 0], [0, -1]][((r % 4) + 4) % 4]! : [Math.cos(yaw), Math.sin(yaw)]; };
/** a point of something standing at `at`, in the world; and back */
export const fromLocal = ([x, z, yaw]: Place, lx: number, lz: number): [number, number] => { const [c, s] = cs(yaw) as [number, number]; return [x + lx * c + lz * s, z - lx * s + lz * c]; };
export const toLocal = ([x, z, yaw]: Place, wx: number, wz: number): [number, number] => { const [c, s] = cs(yaw) as [number, number], dx = wx - x, dz = wz - z; return [dx * c - dz * s, dx * s + dz * c]; };
/** a piece's ground where it stands (turned by quarters) */
export const groundOf = (p: Piece, at: Place, g = p.g): Rect => {
  const [ax, az] = fromLocal(at, g.x0, g.z0), [bx, bz] = fromLocal(at, g.x1, g.z1);
  return { x0: Math.min(ax, bx), z0: Math.min(az, bz), x1: Math.max(ax, bx), z1: Math.max(az, bz) };
};
/** all of it, part by part */
export const partsOf = (p: Piece, at: Place) => (p.parts ?? [p.g]).map((g) => groundOf(p, at, g));
/** a tree's, a rock's or a lamp's name in the save: its kind, and where the island grew it */
export const wildName = (kind: string, at: { x: number; z: number }) => `${kind}@${at.x.toFixed(1)},${at.z.toFixed(1)}`;
export const touching = (a: Rect, b: Rect, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m;
export const within = (x: number, z: number, r: Rect, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;

export class Grounds {
  /** where things are, for those not where they began (0: felled) */
  private set = new Map<string, Place | null | 0>();
  /** goes up with every change */
  v = 0;
  constructor(readonly plan: GroundsPlan) {}
  piece(id: string) { return this.plan.pieces.find((p) => p.id === id); }
  /** where a piece stands (null: not placed) */
  of(id: string): Place | null {
    const at = this.set.get(id); if (at !== undefined) return at || null;
    const p = this.piece(id); return p?.start ? p.at : null;
  }
  /** never yet put out: it has just been bought */
  fresh(id: string) { return !this.set.has(id) && !this.piece(id)?.start; }
  /** where a tree or a rock is: undefined where the island grew it, null put away, 0 felled */
  wild(id: string) { return this.set.get(id); }
  /** the trees and rocks dug up and put away */
  stored() { return [...this.set].filter(([id, at]) => at === null && !this.piece(id)).map(([id]) => id); }
  look(id: string) { return this.plan.wild.find((w) => w.like.test(id)); }
  nameOf(id: string) { return this.piece(id)?.name ?? this.look(id)?.name ?? "Thing"; }
  iconOf(id: string) { return this.piece(id)?.icon ?? this.look(id)?.icon ?? "🌿"; }
  put(id: string, at: Place | null | 0) {
    this.set.set(id, at && [at[0], at[1], at[2]]); this.v++;
    if (this.piece(id)) this.plan.moved?.(id, at || null);
  }
  /** the placed piece whose ground a point is on */
  under(x: number, z: number, m = 0, but?: string) {
    return this.plan.pieces.find((p) => { const at = p.id === but ? null : this.of(p.id); return !!at && partsOf(p, at).some((r) => within(x, z, r, m)); }) ?? null;
  }
  /** where a point of the island's own plan of a piece is now that the piece stands somewhere else (null: put away), and how far it turned */
  carry(id: string, x: number, z: number): [number, number, number] | null {
    const p = this.piece(id)!, at = this.of(id); if (!at) return null;
    return [...fromLocal(at, ...toLocal(p.at, x, z)), at[2] - p.at[2]];
  }
  /** the other way: a point of the world, in the island's plan of the piece */
  plain(id: string, x: number, z: number): [number, number] | null { const at = this.of(id); return at ? fromLocal(this.piece(id)!.at, ...toLocal(at, x, z)) : null; }
  /** everything where the island had it (tests; and a save from before pieces could be moved) */
  settle(ids: readonly string[] = this.plan.pieces.map((p) => p.id)) { for (const id of ids) { const p = this.piece(id); if (p) this.put(id, p.at); } }

  private get key() { return `${setting.save}island-grounds-1:${this.plan.isle}`; }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ v: 1, at: Object.fromEntries(this.set) })); } catch { /* private mode */ } }
  load() {
    this.set.clear(); this.v++;
    for (const p of this.plan.pieces) if (p.kind === "dock" || p.kind === "landing") this.plan.moved?.(p.id, p.at);
    try {
      const s = JSON.parse(localStorage.getItem(this.key) ?? "null");
      if (s?.at && typeof s.at === "object") {
        for (const [id, at] of Object.entries(s.at)) {
          if (!this.piece(id) && !this.look(id)) continue;
          if (at === 0 && !this.piece(id)) this.put(id, 0);
          else if (Array.isArray(at) && at.length === 3 && at.every((v) => typeof v === "number" && isFinite(v))) this.put(id, at as unknown as Place);
          else if (at === null && !this.piece(id)?.needed) this.put(id, null);
        }
      } else { // (from before: what you had bought stands where it stood)
        const deeds = JSON.parse(localStorage.getItem(`${setting.save}island-1`) ?? "null")?.deeds;
        if (Array.isArray(deeds)) this.settle(this.plan.owned(new Set(deeds)));
      }
    } catch { /* a fresh island */ }
  }

  /**
   * The ground made ready for a piece at `at`: level under all of it at the ground's middling height, and eased into the
   * land round it over the next two metres where that may change (`free`). An empty change if it is level already;
   * why not, if it can't be.
   */
  level(land: Land, p: Piece, at: Place, free: (x: number, z: number) => boolean): Patch | string {
    const own = this.plan.shore?.(p, at, free); if (own) return own;
    const r = groundOf(p, at), x0 = Math.floor(r.x0 + 0.01), z0 = Math.floor(r.z0 + 0.01), x1 = Math.ceil(r.x1 - 0.01), z1 = Math.ceil(r.z1 - 0.01), hs: number[] = [];
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const c = land.at(x + 0.5, z + 0.5); if (c < 0) return "That's too far out to sea";
      if (land.water(c) !== undefined || land.mid(c) <= land.plan.waterY + 0.1) return "This needs dry land under all of it";
      hs.push(land.mid(c));
    }
    hs.sort((a, b) => a - b);
    const T = Math.max(3, Math.round(hs[hs.length >> 1]! * 10)), lo = hs[0]! * 10, hi = hs[hs.length - 1]! * 10;
    if (hi - lo > 35) return "Too steep for this: level the ground first (⛰️ Land)";
    const out: Patch = [], keep = (c: number, h: number[]) => { const g = (land.cells.get(c) as Cell | undefined)?.g ?? 0; out.push([c, g, -99, ...h]); };
    if (hi - T < 0.6 && T - lo < 0.6) return out;
    for (let z = z0 - 2; z < z1 + 2; z++) for (let x = x0 - 2; x < x1 + 2; x++) {
      const c = land.at(x + 0.5, z + 0.5), inside = x >= x0 && x < x1 && z >= z0 && z < z1; if (c < 0) continue;
      if (inside) { keep(c, [T]); continue; }
      if (land.water(c) !== undefined || land.mid(c) <= land.plan.waterY + 0.1 || !free(x + 0.5, z + 0.5)) continue;
      const corner = (i: number, k: number) => {
        const d = Math.min(1, Math.hypot(Math.max(x0 - i, 0, i - x1), Math.max(z0 - k, 0, k - z1)) / 2);
        return Math.round(T * (1 - d) + Math.max(0, land.heightAt(i, k) * 10) * d);
      };
      const h = [corner(x, z), corner(x + 1, z), corner(x + 1, z + 1), corner(x, z + 1)];
      if (Math.abs(h.reduce((a, b) => a + b, 0) / 4 - land.mid(c) * 10) > 0.7) keep(c, h);
    }
    return land.leaks(out) ? "The water beside it would run out: fill it in first" : out;
  }
}
