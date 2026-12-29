/**
 * Two hands for what you carry, in a land with a backpack (setting.ts `pack`): the tools and weapons you own stay in the
 * pack, and two of them hang on you ready to use, one for each hand.
 *
 *  - A thing for one hand goes in the left or the right. A shield is a left-hand thing.
 *  - A thing for both hands (`TWO_HANDED`, a bow, a longsword) takes both places, and is then the only thing out of the pack.
 *    What it took the place of is remembered (`before`), to go back to in one tap, and to come out
 *    again with the next thing for one hand.
 *  - What you use is one of them (game/kit.ts `Kit.held`), or your bare hands.
 *
 * The body shows the same (farm/character.ts `AvatarState.kit`): what is not used hangs on the belt or the back, on that hand's side.
 */
import type { ToolId } from "./kit";

export type Side = "left" | "right";
export const SIDES: readonly Side[] = ["left", "right"];
/** what a hand has: a tool or a class of weapon, or the shield (game/arms.ts knows which) */
export type Has = ToolId | "shield";
export const other = (s: Side): Side => (s === "left" ? "right" : "left");
/** the tools that take both hands (of the weapons: game/arms.ts `Weapon.both`, and every bow) */
export const TWO_HANDED: ReadonlySet<string> = new Set<ToolId>(["rod", "spade", "hoe", "scythe", "pick", "pots", "bow"]);

type Pair = Record<Side, Has | null>;
export class Hands {
  now: Pair = { left: null, right: null };
  /** what the thing for both hands took the place of */
  before: Pair | null = null;
  /** `two`: does this take both hands */
  constructor(private two: (id: Has) => boolean = (id) => TWO_HANDED.has(id)) {}

  /** the thing that takes both hands, if one is out */
  get both(): Has | null { return this.now.left && this.now.left === this.now.right ? this.now.left : null; }
  /** whose hand it is in (a thing for both: the right) */
  sideOf(id: Has): Side | null { return this.now.right === id ? "right" : this.now.left === id ? "left" : null; }
  /** what is out of the pack, each thing once */
  list(): Has[] { return [...new Set([this.now.right, this.now.left])].filter((x): x is Has => !!x); }
  /**
   * Out of the pack into a hand. With no `side` given it stays where it is, else goes to a free hand, else takes the place
   * of what is in the hand you use (`used`).
   */
  take(id: Has, side?: Side, used?: Has) {
    const was = this.both;
    if (this.two(id)) {
      if (was === id) return;
      if (!was) this.before = this.list().length ? this.now : null; // (the same class of weapon may be in it: game/game.ts knows which one it was)
      this.now = { left: id, right: id }; return;
    }
    if (was) { this.now = this.before ?? { left: null, right: null }; this.before = null; }
    const N = this.now, at = this.sideOf(id), use = used && used !== was ? this.sideOf(used) : null;
    const to = id === "shield" ? "left" : side ?? at ?? (id === "lantern" && !N.left ? "left" : !N.right ? "right" : !N.left ? "left" : use ?? "right");
    if (at === to) return;
    if (at) N[at] = N[to] === "shield" ? null : N[to]; // (from one hand to the other: they change places)
    N[to] = id;
  }
  /** back into the pack; what a thing for both hands took the place of comes out again if `back` */
  drop(id: Has, back = false) {
    const N = this.now, was = this.both === id, b = this.before;
    for (const s of SIDES) if (N[s] === id) N[s] = null;
    if (was && back && b) this.now = { ...b };
    if (was) this.before = null;
  }
  /** only what you still have, and nothing in one hand that takes two */
  check(own: (id: Has) => boolean) {
    const fit = (p: Pair) => { for (const s of SIDES) if (p[s] && !own(p[s]!)) p[s] = null; };
    fit(this.now); if (this.before) { fit(this.before); if (!this.before.left && !this.before.right) this.before = null; }
    for (const s of SIDES) { const id = this.now[s]; if (id && this.two(id) && this.both !== id) this.now.left = this.now.right = id; else if (id && this.both === id && !this.two(id)) this.now[other(s)] = null; }
  }
  save() { const p = (x: Pair) => [x.left, x.right]; return { now: p(this.now), ...(this.before ? { before: p(this.before) } : {}) }; }
  /** false: nothing was saved (a save from before there were two hands) */
  load(s: { now?: unknown; before?: unknown } | undefined) {
    const p = (v: unknown): Pair | null => (Array.isArray(v) ? { left: typeof v[0] === "string" ? (v[0] as Has) : null, right: typeof v[1] === "string" ? (v[1] as Has) : null } : null), now = p(s?.now);
    if (!now) return false;
    this.now = now; this.before = p(s?.before); return true;
  }
}
