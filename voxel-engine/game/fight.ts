/**
 * Fighting, for a land with something to fight (medieval/): when a weapon is in the hand and when it hangs on belt or back, the tap, the
 * long blow, holding your guard and rolling clear. What a blow is worth and what armor does is arms.ts; what an animal
 * makes of it is its own affair (layout.ts `Quarry`); game.ts puts the three together.
 *
 *   tap                  a blow; tapped again while it lasts, the next follows on. You turn to what is nearest in front, and step in if it is
 *                        just out of reach.
 *   hold                 after the first blow the weapon is drawn back; let go, and a heavy blow falls (`HEAVY`): more harm, and it is thrown back.
 *   Guard, held          a shield stops what comes from in front; a weapon alone takes most of it. Raised in the last moment (`PARRY`)
 *                        it stops everything, the animal reels, and your next blow does twice as much.
 *   the jump button      with danger near: a roll the way the stick points. Nothing touches you while you roll.
 *
 * An animal gives warning before it bites (medieval/wildlife.ts `WIND`), which is the time to do one of these.
 *
 * Guard with its short moment for a parry, the roll and the long blow follow Cat Prisbrey's Souls-like template for Godot (public
 * domain); nothing is copied from it.
 */

/** what a heavy blow at its fullest does: times the harm, times the stun, and how long it takes to draw right back (s) */
export const HEAVY = { harm: 1.9, stun: 1.5, secs: 0.65 };
/** a guard raised no longer than this before the bite turns it (s); how long the animal reels; how long you have for the blow that follows, and what that is worth */
export const PARRY = 0.38, REEL = 2.2, OPEN = 2.4, RIPOSTE = 2;
/** a roll: how long you are moving, how long nothing can touch you, and how soon you can roll again (s); how fast (m/s) */
export const ROLL = { secs: 0.5, safe: 0.42, again: 0.85, pace: 7.4 };
/** a weapon goes back on the belt after so long unused, a tool after so long (s) */
export const AWAY = 7, AWAY_TOOL = 12;
/** the share of a bite that gets through a weapon held up without a shield; a bear's, through a shield */
export const THROUGH = 0.35, BEAR = 0.2;
/** how far round from in front a guard reaches (rad) */
export const GUARD_ARC = 1.35;

/** how a bite was met */
export type Met = "hit" | "guard" | "parry" | "rolled";
/** something to fight: how far its side is, which way (the walker's yaw), how whole it is (0..1); `threat`: it is after you */
export type Foe = { x: number; z: number; off: number; name: string; icon: string; left: number; threat: boolean };

export class Fight {
  /** seconds since the thing in hand was last used or picked; since a threat was near; since the guard went up; since the roll began */
  idle = 99; calm = 99; guardT = -1; rollT = 99;
  /** the way the roll goes (the walker's yaw) */
  rollYaw = 0;
  /** how far the heavy blow is drawn back (0..1), or null */
  charge: number | null = null;
  /** time left to make use of a parry (s) */
  open = 0;
  /** one more blow was asked for while this one lasts */
  queued = false;
  /** a blow you gave or took: how much the picture shakes yet (0..1) */
  jolt = 0;
  /** the shield took it: seconds since */
  bashT = 99;

  /** the weapon or tool in the hand (or put away) */
  out(tool: string, weapon: boolean) { return tool === "lantern" || tool !== "hands" && (this.guarding || this.charge !== null || this.idle < (weapon ? AWAY : AWAY_TOOL) || (weapon && this.calm < 3)); }
  get ready() { return this.calm < 3 || this.idle < 2.2; }
  get guarding() { return this.guardT >= 0; }
  get rolling() { return this.rollT < ROLL.secs; }
  get safe() { return this.rollT < ROLL.safe; }
  used() { this.idle = 0; }
  /** put away at once (you are talking to someone) */
  putAway() { this.idle = 99; this.calm = 99; this.charge = null; this.guardT = -1; }

  step(dt: number, o: { threat: boolean; guard: boolean }) {
    this.idle += dt; this.calm = o.threat ? 0 : this.calm + dt; this.rollT += dt; this.bashT += dt; this.open = Math.max(0, this.open - dt); this.jolt = Math.max(0, this.jolt - dt * 4);
    if (o.guard && !this.rolling) { this.guardT = this.guardT < 0 ? 0 : this.guardT + dt; this.idle = Math.min(this.idle, 2); this.charge = null; this.queued = false; } else this.guardT = -1;
  }
  /** roll clear: false when it is too soon */
  roll(yaw: number) {
    if (this.rollT < ROLL.again) return false;
    this.rollT = 0; this.rollYaw = yaw; this.charge = null; this.queued = false; this.guardT = -1; return true;
  }
  /** the button is still held after a blow: draw back further */
  wind(dt: number) { this.charge = Math.min(1, (this.charge ?? 0) + dt / HEAVY.secs); this.idle = 0; }
  /** the blow that is let go: how much more it does than a tap. A tap's worth when hardly drawn */
  loose() { const k = this.charge ?? 0; this.charge = null; return { harm: 1 + (HEAVY.harm - 1) * k, stun: 1 + (HEAVY.stun - 1) * k, push: 0.35 + 1.1 * k, heavy: k > 0.35 }; }
  /** a blow has landed: what a parry before it adds */
  riposte() { const k = this.open > 0 ? RIPOSTE : 1; this.open = 0; return k; }
  /** a bite comes from `off` round from in front of you (rad): how it is met, and the share that gets through */
  meet(off: number, shield: boolean, bear: boolean): { met: Met; through: number } {
    if (this.safe) return { met: "rolled", through: 0 };
    if (!this.guarding || Math.abs(off) > GUARD_ARC) return { met: "hit", through: 1 };
    if (this.guardT <= PARRY) { this.open = OPEN; this.bashT = 0; return { met: "parry", through: 0 }; }
    this.bashT = 0; return { met: "guard", through: shield ? (bear ? BEAR : 0) : THROUGH };
  }
}
