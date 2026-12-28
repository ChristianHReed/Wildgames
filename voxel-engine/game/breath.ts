/**
 * A horse's wind: what a gallop costs it (mount.ts for the one you ride, wagon.ts for a team). It walks, trots and
 * canters all day; flat out it lasts `LASTS` seconds, and gets its breath back the sooner the slower it goes. Run
 * right out it is blown, and will not gallop again till it has `READY` of its wind back.
 *
 * The Gallop button (Space, or A on a controller) is a spur, not something to hold, so your thumb is free to aim:
 * press it and they go flat out till you ease the stick, press it again, or they are blown.
 */
const LASTS = 16, READY = 0.3;
/** the seconds to get all of its wind back: standing or walking, trotting, cantering; and how fast each is at most (m/s) */
const REST = 9, EASY = 16, STEADY = 28, WALKING = 2.6, TROTTING = 6.2;
/** a spur counts for this long while the stick is not pushed (s) */
const SLACK = 0.5;

/** how much longer than most your horses last flat out (medieval/jotnar.ts: a knot a giant ties) */
export const WIND = { more: 1 };

export class Breath {
  /** how much wind it has (0..1); it is blown; it has been spurred on */
  left = 1; blown = false; on = false;
  private down = true; private slack = 0;
  /** you take the reins (a button already held then is no spur) */
  take() { this.on = false; this.down = true; }
  /**
   * Time goes by. `press`: the button is down; `push`: the stick asks for more than a walk; `speed` now, and the
   * `canter` that it can keep up; `heavy`: how much harder the going is (1: a light load). Returns whether to gallop,
   * and what a press just did: "off" they go, "ease"d again, or "blown" (they can't).
   */
  step(dt: number, o: { press: boolean; push: boolean; speed: number; canter: number; heavy?: number }): { gallop: boolean; did: "off" | "ease" | "blown" | null } {
    let did: "off" | "ease" | "blown" | null = null;
    if (o.press && !this.down) { if (this.on) { this.on = false; did = "ease"; } else if (this.blown) did = "blown"; else { this.on = true; this.slack = 0; did = "off"; } }
    this.down = o.press;
    this.slack = o.push ? 0 : this.slack + dt; if (this.slack > SLACK) this.on = false;
    if (this.on && o.speed > o.canter + 0.4) {
      this.left -= (dt / (LASTS * WIND.more)) * (o.heavy ?? 1);
      if (this.left <= 0) { this.left = 0; this.blown = true; this.on = false; did = "blown"; }
    } else this.rest(dt, o.speed);
    return { gallop: this.on && o.push, did };
  }
  /** it gets its breath back */
  rest(dt: number, speed: number) {
    const v = Math.abs(speed); this.left = Math.min(1, this.left + dt / (v < WALKING ? REST : v < TROTTING ? EASY : STEADY));
    if (this.left >= READY) this.blown = false;
  }
}
