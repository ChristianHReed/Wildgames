/**
 * Graphics quality: how many pixels are drawn and how much each one costs, chosen to keep the frame rate up.
 *
 * The island is limited by its pixels, not its triangles (a quarter of the pixels draws ~2.3x faster; only ~30-50k
 * triangles are in view), so the levers are the resolution and the per-pixel work: shadow taps, ambient-occlusion
 * taps, cloud octaves and the water's ripples. A phone starts at Medium; Auto then steps down when frames take too
 * long and back up when there is room, one step at a time. A step is either a resolution change (free: the canvas
 * is resized) or a shader tier (its programs are compiled the first time, a short hitch once).
 *
 * The ☰ menu's Graphics button (and ?quality=auto|high|medium|low|lowest) fixes a tier instead; it is remembered.
 */

/** one shader tier: what each pixel does */
export type Tier = {
  name: "High" | "Medium" | "Low" | "Lowest";
  /** soft shadow taps per pixel (12, 8, 4 or 1) */
  taps: number;
  /** shadow map size (texels a side, over the same 104 m) */
  shadowMap: number;
  /** ambient occlusion: 2 = 8 taps, 1 = 4 taps, 0 = 2 taps */
  ao: number;
  /** cloud noise octaves */
  clouds: number;
  /** water ripples: 1 = two octaves and sparkles, 0 = one octave */
  water: number;
  /** how far the view reaches, as a part of the scene's own view distance */
  far: number;
  /** least time between shadow map redraws while the detail rings move (ms) */
  shadowEvery: number;
};
export const TIERS: Tier[] = [
  { name: "High", taps: 12, shadowMap: 4096, ao: 2, clouds: 5, water: 1, far: 1, shadowEvery: 400 },
  { name: "Medium", taps: 8, shadowMap: 2048, ao: 1, clouds: 4, water: 1, far: 1, shadowEvery: 600 },
  { name: "Low", taps: 4, shadowMap: 2048, ao: 1, clouds: 3, water: 0, far: 0.8, shadowEvery: 900 },
  { name: "Lowest", taps: 1, shadowMap: 1024, ao: 0, clouds: 3, water: 0, far: 0.62, shadowEvery: 1400 },
];
/** the GLSL #defines of a tier (every pass's shaders take them) */
export const tierDefines = (t: Tier) =>
  `#define SH_TAPS ${t.taps}\n#define AO_Q ${t.ao}\n#define CLOUD_OCT ${t.clouds}\n#define WATER_Q ${t.water}\n`;

/** the steps Auto moves through, best first: a tier, and the most device pixels per CSS pixel it draws */
export const STEPS: { tier: number; res: number }[] = [
  { tier: 0, res: 2 },
  { tier: 0, res: 1.7 },
  { tier: 1, res: 1.7 },
  { tier: 1, res: 1.45 },
  { tier: 2, res: 1.45 },
  { tier: 2, res: 1.2 },
  { tier: 3, res: 1.0 },
  { tier: 3, res: 0.8 },
];
/** the step a fixed tier (from the menu) is drawn at */
const FIXED = [0, 3, 5, 7];

export type Choice = "auto" | 0 | 1 | 2 | 3;
const KEY = "voxel-gfx-1";
const NAMES = ["high", "medium", "low", "lowest"];

/** frames a second Auto aims for, and when it thinks there is room for more */
const LOW_FPS = 27, HIGH_FPS = 50;

export class Quality {
  choice: Choice;
  /** the step drawn now (an index into STEPS) */
  step: number;
  /** when each step was last given up for being too slow (Auto keeps off it for a while) */
  private failed = new Map<number, number>();
  private winT = 0; private winFrames = 0; private winBusy = 0; private good = 0; private quietUntil = 0;
  /** the frame rate of the last window and the main thread's share of each frame (ms), for the stats line */
  fps = 0; busy = 0;
  /** told when the step changes */
  onChange: () => void = () => {};

  constructor(q: URLSearchParams, phone: boolean, tablet: boolean) {
    const want = q.get("quality") ?? (() => { try { return localStorage.getItem(KEY); } catch { return null; } })() ?? "auto";
    const ix = NAMES.indexOf(want);
    this.choice = ix >= 0 ? (ix as Choice) : "auto";
    this.step = this.choice === "auto" ? (phone ? 3 : tablet ? 2 : 0) : FIXED[this.choice]!;
  }
  get tier() { return TIERS[STEPS[this.step]!.tier]!; }
  get tierIx() { return STEPS[this.step]!.tier; }
  /** device pixels per CSS pixel to draw at */
  dpr(device: number) { return Math.min(device, STEPS[this.step]!.res); }
  label() { return this.choice === "auto" ? `Auto (${this.tier.name})` : this.tier.name; }

  /** the menu: Auto → High → Medium → Low → Lowest → Auto */
  cycle() {
    const order: Choice[] = ["auto", 0, 1, 2, 3], next = order[(order.indexOf(this.choice) + 1) % order.length]!;
    this.choice = next;
    try { localStorage.setItem(KEY, next === "auto" ? "auto" : NAMES[next]!); } catch { /* private mode */ }
    if (next !== "auto") this.set(FIXED[next]!);
    this.failed.clear(); this.quiet(1500);
  }
  /** hold off judging for a while (a world being built, a hitch we caused ourselves) */
  quiet(ms: number) { this.quietUntil = performance.now() + ms; this.winT = 0; this.winFrames = 0; this.winBusy = 0; }

  private set(s: number) {
    s = Math.max(0, Math.min(STEPS.length - 1, s));
    if (s === this.step) return;
    this.step = s; this.good = 0; this.onChange();
  }

  /**
   * Once a frame: `busy` is how long the main thread worked on it (ms). Every two seconds Auto looks at the frame
   * rate. Too slow, and the time is not all spent in our own code (which a cheaper picture would not help): one step
   * down. Fast for six seconds running: one step up, unless that step was too slow less than a minute ago.
   */
  frame(now: number, busy: number) {
    if (now < this.quietUntil || document.hidden) { this.winT = 0; return; }
    if (!this.winT) { this.winT = now; this.winFrames = 0; this.winBusy = 0; return; }
    this.winFrames++; this.winBusy += busy;
    const span = now - this.winT;
    if (span < 2000) return;
    const fps = (this.winFrames * 1000) / span, ms = span / this.winFrames, b = this.winBusy / this.winFrames;
    this.fps = fps; this.busy = b;
    this.winT = now; this.winFrames = 0; this.winBusy = 0;
    if (this.choice !== "auto") return;
    if (fps < LOW_FPS && b < ms * 0.75 && this.step < STEPS.length - 1) {
      this.failed.set(this.step, now); this.set(this.step + 1); this.quiet(1200);
    } else if (fps > HIGH_FPS && this.step > 0) {
      if (++this.good >= 3 && now - (this.failed.get(this.step - 1) ?? -1e9) > 60000) { this.set(this.step - 1); this.quiet(1200); }
    } else this.good = 0;
  }
}
