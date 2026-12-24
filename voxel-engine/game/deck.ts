/**
 * Standing on boats. A boat is the game's (drawn every frame, never in the world's grid), so the walker can't stand
 * on it through the grid: this hook (farm/player.ts `Extra`) tells it where each afloat boat's deck (or floorboards)
 * and sides are, where the walls of bought buildings are (game/property.ts), and where the crates and barrels stand
 * (game/storage.ts: you walk round them, or step up onto a crate), and the trees, fences and benches you put out (game/yard.ts). You can step out of the helm and
 * walk about a boat in the middle of the sea, step aboard from a quay, and jump over the side to swim.
 *
 * While you stand on a boat, it carries you: each frame `carry` moves you by however far the boat moved and turned.
 */
import type { Extra, Player } from "../farm/player";
import type { Boat } from "./boat";
import type { Property } from "./property";
import type { Stores } from "./storage";
import { setting } from "./setting";

export class Decks implements Extra {
  /** the boat whose deck you stood on last frame (and where, in its own frame) */
  private on: { b: Boat; l: readonly [number, number, number]; yaw: number } | null = null;
  constructor(private boats: () => readonly Boat[], private property: Property | null, private stores: Stores | null = null,
    /** the trees, bushes, fences and garden furniture you have put out (game/yard.ts) */
    private yard: { topAt(x: number, y: number, z: number): number | null } | null = null,
    /** carts and wagons standing about (game/wagon.ts) */
    private carts: ((x: number, y: number, z: number) => number | null) | null = null) {}
  solid(x: number, y: number, z: number) { return this.top(x, y, z) !== null; }
  top(x: number, y: number, z: number) {
    for (const b of this.boats()) { const t = b.topAt(x, y, z); if (t !== null) return t; }
    const t = this.property ? this.property.topAt(x, y, z) : null;
    return t ?? (this.stores ? this.stores.topAt(x, y, z) : null) ?? (this.yard ? this.yard.topAt(x, y, z) : null) ?? (this.carts ? this.carts(x, y, z) : null);
  }
  /** the same as it is drawn: a deck where her pitching and rolling have it now (where the character's feet go) */
  floor(x: number, y: number, z: number) {
    for (const b of this.boats()) { const t = b.topAt(x, y, z); if (t !== null) return t + b.heaveAt(x, t, z); }
    return this.top(x, y, z);
  }
  /** the boat under the player's feet, if any */
  under(p: Player) {
    for (const b of this.boats()) if (b.topAt(p.x, p.y - 0.06, p.z) !== null || b.topAt(p.x, p.y - 0.3, p.z) !== null) return b;
    // (or under the edge of the feet: standing half off a bench or a step)
    for (const b of this.boats()) for (const [dx, dz] of [[0.21, 0], [-0.21, 0], [0, 0.21], [0, -0.21]] as const) if (b.topAt(p.x + dx, p.y - 0.06, p.z + dz) !== null) return b;
    return null;
  }
  /** before the boats move: remember where you stand on one */
  hold(p: Player) {
    let b = this.under(p);
    if (!b && setting.lake && this.on && !p.grounded && !p.swimming) b = this.on.b; // (in a jump you keep the way she had on)
    this.on = b ? { b, l: b.toLocal(p.x, p.y, p.z), yaw: b.yaw } : null;
  }
  /** after the boats moved: move you with the one you stand on (returns how much it turned, to turn you too) */
  carry(p: Player) {
    if (!this.on) return 0;
    const { b, l } = this.on, [x, y, z] = b.fromLocal(l[0], l[1], l[2]);
    const turn = b.yaw - this.on.yaw;
    p.carried[0] += x - p.x; p.carried[1] += z - p.z; p.carried[2] += turn;
    p.x = x; p.z = z; if (y > p.y || p.grounded) p.y = y; // a swell lifts you and lowers you (in a jump, only lifts)
    return turn;
  }
  /** the feet and the eye of someone standing on a boat go with her deck as she pitches and rolls */
  sway(p: Player, dt: number) {
    if (!p.grounded && !p.swimming) return; // (in a jump: as it was when you left the deck)
    const b = p.grounded ? this.under(p) : null, want = b ? Math.max(-1.5, Math.min(1.5, b.heaveAt(p.x, p.y, p.z))) : 0;
    p.heave += Math.max(-4 * dt, Math.min(4 * dt, want - p.heave)); // (faster than any deck moves: only stepping aboard or ashore is eased)
  }
  /** put down inside a deck's planks or just under them (a save made on a wave's back, read in calm water): up onto them */
  onto(p: Player) {
    for (let d = 0.6; d > -0.05; d -= 0.05) for (const b of this.boats()) {
      const t = b.topAt(p.x, p.y + d, p.z);
      if (t !== null && t - p.y < 0.7 && b.topAt(p.x, t + 0.05, p.z) === null) { p.y = Math.max(p.y, t + 0.01); return true; }
    }
    return false;
  }
  get boat() { return this.on?.b ?? null; }
  /** the same for another player (split-screen co-op): where they stand on a boat before it moves... */
  grip(p: Player) { const b = this.under(p); return b ? { b, l: b.toLocal(p.x, p.y, p.z), yaw: b.yaw } : null; }
  /** ...and carried with it after (returns how much it turned) */
  release(p: Player, g: { b: Boat; l: readonly [number, number, number]; yaw: number } | null) {
    if (!g) return 0;
    const [x, y, z] = g.b.fromLocal(g.l[0], g.l[1], g.l[2]);
    p.carried[0] += x - p.x; p.carried[1] += z - p.z; p.carried[2] += g.b.yaw - g.yaw;
    p.x = x; p.z = z; if (y > p.y || p.grounded) p.y = y;
    return g.b.yaw - g.yaw;
  }
}
