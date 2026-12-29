/**
 * The boats' hulls, drawn after real plans (Christian's blueprints, 2026-12-21) instead of one rowboat scaled up:
 *
 *  - Rowboat: a Norwegian church boat (kyrkjebåt, Stavanger maritime museum plan): double-ended and clinker built,
 *    five lapped strakes a side, raked stem and stern posts that rise high above the gunwale, ribs, three thwarts and
 *    tholes for the oars.
 *  - Fishing sailboat: a small dhow (Christian's reference picture, 2026-12-22): varnished carvel planking on a dark
 *    bottom, a long raked stem with a bowsprit, a planked deckhouse aft under a slatted canopy, a tall main mast with a
 *    grey lateen sail on a long leaning yard, a cream jib, a short bare mizzen mast through the canopy, tyre fenders.
 *  - Fishing lugger: a bragozzo, the Adriatic's decked fishing boat: a full, flat-floored, round-ended hull with a painted bow, a
 *    flush working deck with a live well in it, two masts with coloured lugsails, a net on its roller and a capstan.
 *  - Sailing dinghy (the islanders' small boats, never yours): a Dutch pilot jol ("kleine loodsjol", Marinemuseum Den Helder): a beamy clinker boat with a
 *    narrow transom, an outboard rudder and tiller, a centreboard, a short foredeck, and a gaff mainsail with a jib.
 *  - Trading cog: a medieval cog (the "Sandwich cog" plan): flat floored and high sided, a long straight raked stem
 *    and sternpost, clinker planking, a deck over a walk-in hold, a castle aft (the helm and the chart table under it)
 *    and a smaller one forward, one mast with a big square sail.
 *  - Merchant vessel: a three-masted xebec (Christian's reference pictures, 2026-12-22): a long, low, fine-lined hull
 *    in pale planking with black wales, a square tuck over a raking sternpost, a long quarterdeck under black panels
 *    with gilded carving that run on past the stern as an open gallery, a beak with a beast's head under the bowsprit,
 *    gun ports and little oar ports, a launch stowed amidships, a foremast raking forward and three lateen sails; below
 *    deck a hold, a galley stove forward and bunks and the chart table aft.
 *
 * Everything here is in the boat's own frame: +x the bow, y = 0 the waterline, +z starboard. One shape function
 * (`HullForm.half`) gives the hull's half width at any point; the mesh is built from it, and so are the walls and
 * floors you walk on (`Solid`s: decks with holes for the hatches, stairs, the castles, furniture) in game/boat.ts.
 */
import { Tris, hex } from "../farm/farm-scene";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];
export type HullId = "rowboat" | "jol" | "smack" | "lugger" | "cog" | "merchant" | "ferry" | "faering" | "knarr" | "longship";
export type RigKind = "oars" | "gaff" | "lateen" | "square" | "xebec";

/** a walkable or blocking box in the boat's frame (a deck plank run, a stair step, a castle, a bunk) */
export type Solid = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
/** a sail on a mast: square (on a yard), gaff (a four-cornered fore-and-aft sail) or lateen (on a long yard slung aslant
 * across the mast: `fore` and `peak` are the yard's ends, `tack` and `clew` the foot's, all [x, y] with the sail
 * amidships; `off`: no emblem on it; `sheet`, `vang` and `lead`: where its clew's rope, its peak's and its tack's are made
 * fast, z to leeward, else as on the dhow), or a jib on the forestay (`own`: in its own linen, whatever cloth the main is) */
export type SailPlan =
  | { kind: "square"; x: number; yard: number; foot: number; w: number; emblem: boolean }
  | { kind: "gaff"; x: number; boom: number; boomLen: number; throat: number; peak: [number, number] }
  | { kind: "lateen"; x: number; fore: [number, number]; peak: [number, number]; tack: [number, number]; clew: [number, number]; off?: boolean; sheet?: V3; vang?: V3; lead?: [number, number] }
  | { kind: "jib"; tack: V3; head: V3; clewX: number; clewY: number; own?: boolean };
export type Spot = { x: number; y: number; z: number; yaw: number };

/** how a boat looks: paint, sail cloth and what is fitted on her (game/shipwright.ts sells these) */
export type Look = {
  hull?: string; trim?: string; bottom?: string;
  sail?: SailCloth; emblem?: EmblemId;
  figure?: FigureId; eyes?: boolean; flag?: string; bunting?: boolean; lanterns?: boolean; name?: string;
};
export type SailCloth = "slate" | "linen" | "tan" | "ochre" | "stripes" | "white" | "blue";
export type EmblemId = "none" | "lions" | "sun" | "fish" | "star" | "rose";
export type FigureId = "none" | "dragon" | "lion" | "swan" | "maiden";

/** what a boat a land brings of its own (medieval/ships.ts) needs besides her plan, so nothing here has to know her */
export type OwnPlan = {
  /** everything built into her: floors, benches, places for crates and hands */
  fit(t: Tris, f: HullForm, solids: Solid[], b: Built, main: RGB, trim: RGB): void;
  /** her own carving at the stem, while no figurehead from the shipwright is on it */
  head?(t: Tris, f: HullForm): void;
  /** the colours she comes in below the paint, and her sail; `striped`: its cloths run in two colours */
  trim: string; bottom: string; sail: SailCloth; striped?: boolean;
  /** her mast's thickness; what the shipwright's figures and prices go by; how far she heels */
  mast: number; carve: number; size: number; heel: number;
};
export type HullForm = {
  id: HullId;
  own?: OwnPlan;
  /** half length at the gunwale, half beam at the gunwale amidships */
  L: number; B: number;
  /** the keel's depth below the waterline and the gunwale's height above it, amidships; how much higher the gunwale
   * rises at the bow (and the stern, times riseAft) */
  keel: number; sheer: number; rise: number; riseAft: number;
  /** how far the stem and the stern post rake out (a part of L that the keel is shorter by) */
  rakeF: number; rakeA: number;
  /** the stern's half width as a part of B (0: double-ended) */
  transom: number;
  /** a square tuck: the transom's width fades out below, from the second to the first height (0 the keel .. 1 the
   * gunwale), into a sharp run to the sternpost (none: the transom goes all the way down) */
  tuck?: [number, number];
  /** plan fullness (higher = fuller ends) forward and aft; flatness of the floor 0..1; the sides' tumblehome */
  pf: number; pa: number; flat: number; tumble: number;
  strakes: number; clinker: boolean; stations: number;
  /** where you stand below: the floorboards (open boats) or the hold's floor; the main deck (decked ships) */
  floor: number; deck: number | null;
  /** bulwark rail above the gunwale */
  rail: number;
  /** a gangway port each side (x0..x1 along her): the side is open down to the deck there, to walk aboard from a quay */
  port?: [number, number];
  /** hull planking thickness */
  th: number;
  rig: RigKind;
  /** `lean`: how far forward of its foot its head is. The last is the one the flag and the masthead lights are on */
  masts: { x: number; top: number; lean?: number }[];
  sails: SailPlan[];
  /** the helmsman's seat (the eye 1.6 m above the feet: game/boat.ts `seat`), the bench height above the feet and
   * where the hands go (the tiller's end or the wheel) */
  helm: { eye: V3; bench: number; hand: V3; wheel?: boolean };
  /** top speed (m/s) at full sail in a fresh breeze, the slowest pointing (rad off the wind that still drives),
   * and the wind it carries full sail in before she is overpressed */
  top: number; point: number; stiff: number;
  /** how deep the anchor's rode reaches (m) */
  rode: number;
};

// ───────────────────────── the forms ─────────────────────────

const ROW: HullForm = {
  id: "rowboat", L: 2.3, B: 0.8, keel: 0.36, sheer: 0.48, rise: 0.2, riseAft: 0.9, rakeF: 0.16, rakeA: 0.14, transom: 0,
  pf: 2.2, pa: 2.2, flat: 0.25, tumble: 0, strakes: 5, clinker: true, stations: 20, floor: -0.26, deck: null, rail: 0, th: 0.03,
  rig: "oars", masts: [], sails: [], helm: { eye: [-1.1, 1.02, 0], bench: 0.23, hand: [0, 0, 0] }, top: 2.8, point: 0, stiff: 1, rode: 10,
};
const JOL: HullForm = {
  id: "jol", L: 2.8, B: 1.02, keel: 0.44, sheer: 0.56, rise: 0.2, riseAft: 0.55, rakeF: 0.2, rakeA: 0.05, transom: 0.42,
  pf: 2.3, pa: 2.6, flat: 0.32, tumble: 0, strakes: 6, clinker: true, stations: 22, floor: -0.28, deck: null, rail: 0, th: 0.03,
  rig: "gaff", masts: [{ x: 1.35, top: 5.7 }],
  sails: [
    { kind: "gaff", x: 1.35, boom: 1.05, boomLen: 3.35, throat: 4.6, peak: [-1.55, 5.85] },
    { kind: "jib", tack: [2.95, 0.85, 0], head: [1.38, 4.75, 0], clewX: 0.45, clewY: 0.95 },
  ],
  helm: { eye: [-1.95, 1.14, 0.36], bench: 0.4, hand: [-2.78, 0.54, 0] }, top: 4.6, point: 0.66, stiff: 0.85, rode: 18,
};
const SMACK: HullForm = {
  id: "smack", L: 4.2, B: 1.42, keel: 0.62, sheer: 0.86, rise: 0.75, riseAft: 0.5, rakeF: 0.4, rakeA: 0.015, transom: 0.55,
  pf: 2.1, pa: 2.8, flat: 0.35, tumble: 0, strakes: 8, clinker: false, stations: 24, floor: -0.2, deck: null, rail: 0, th: 0.05,
  rig: "lateen", masts: [{ x: -2.7, top: 4.35 }, { x: 0.85, top: 7.1 }],
  sails: [
    { kind: "lateen", x: 0.85, fore: [2.35, 3.85], peak: [-1.85, 8.25], tack: [2.3, 1.55], clew: [-1.25, 2.65] },
    { kind: "jib", tack: [5.05, 2.33, 0], head: [2.7, 4.86, 0], clewX: 2.2, clewY: 1.5, own: true },
  ],
  helm: { eye: [-3.32, 1.22, 0.36], bench: 0.4, hand: [-4.15, 0.62, 0] }, top: 4.6, point: 0.66, stiff: 0.85, rode: 18,
};
const LUGGER: HullForm = {
  id: "lugger", L: 5.3, B: 1.78, keel: 0.7, sheer: 1.12, rise: 0.85, riseAft: 0.6, rakeF: 0.1, rakeA: 0.05, transom: 0,
  pf: 2.7, pa: 2.7, flat: 0.75, tumble: 0, strakes: 8, clinker: false, stations: 26, floor: 0.34, deck: null, rail: 0, th: 0.06,
  rig: "lateen", masts: [{ x: 3.15, top: 5.6 }, { x: -0.75, top: 8.1 }],
  sails: [
    { kind: "lateen", x: -0.75, fore: [1.35, 5.3], peak: [-3.1, 8.3], tack: [1.25, 2.1], clew: [-3.2, 2.35] },
    { kind: "lateen", x: 3.15, fore: [4.5, 4.0], peak: [1.75, 6.0], tack: [4.45, 2.15], clew: [1.7, 2.2], off: true, sheet: [1.2, 1.2, 1.3] },
  ],
  helm: { eye: [-4.05, 1.76, 0.36], bench: 0.4, hand: [-4.85, 1.16, 0] }, top: 4.5, point: 0.72, stiff: 1.05, rode: 30,
};
const COG: HullForm = {
  id: "cog", L: 5.6, B: 2.25, keel: 0.95, sheer: 2.85, rise: 0.3, riseAft: 1.6, rakeF: 0.3, rakeA: 0.2, transom: 0,
  pf: 3.0, pa: 2.6, flat: 0.8, tumble: 0, strakes: 9, clinker: true, stations: 26, floor: 0.1, deck: 2.0, rail: 0.22, th: 0.06, port: [-2.585, -1.723],
  rig: "square", masts: [{ x: 0.3, top: 12.2 }],
  sails: [{ kind: "square", x: 0.3, yard: 10.6, foot: 4.1, w: 3.7, emblem: true }],
  helm: { eye: [-4.55, 3.6, 0], bench: 0.45, hand: [-4.05, 2.92, 0] }, top: 4.0, point: 1.1, stiff: 1.0, rode: 35,
};
const MERCHANT: HullForm = {
  id: "merchant", L: 8.7, B: 2.3, keel: 1.25, sheer: 2.156, rise: 0.8, riseAft: 0.9, rakeF: 0.3, rakeA: 0.1, transom: 0.55, tuck: [0.12, 0.5],
  pf: 2.3, pa: 2.4, flat: 0.45, tumble: 0, strakes: 12, clinker: false, stations: 30, floor: -0.45, deck: 1.45, rail: 0.12, th: 0.07, port: [-0.58, 0.58],
  rig: "xebec", masts: [{ x: -5.2, top: 8.2 }, { x: 5.7, top: 11.4, lean: 1.0 }, { x: 0.35, top: 12.6 }],
  sails: [
    { kind: "lateen", x: 0.35, fore: [3.1, 4.7], peak: [-4.7, 14.6], tack: [3.0, 3.5], clew: [-3.8, 4.7], sheet: [-3.4, 3.2, 1.9], vang: [-5.6, 3.3, 1.9], lead: [3.0, 1.5] },
    { kind: "lateen", x: 6.4, fore: [9.7, 5.1], peak: [3.2, 13.2], tack: [9.4, 4.3], clew: [3.4, 3.9], off: true, sheet: [1.4, 2.35, 2.2], vang: [-0.9, 2.35, 2.2], lead: [9.4, 3.2] },
    { kind: "lateen", x: -5.2, fore: [-4.1, 5.4], peak: [-8.5, 10.4], tack: [-4.15, 4.75], clew: [-8.2, 5.0], off: true, sheet: [-9.8, 3.9, 0.8], vang: [-9.9, 4.0, 0], lead: [-4.4, 2.45] },
    { kind: "jib", tack: [12.7, 4.8, 0], head: [6.95, 10.4, 0], clewX: 9.3, clewY: 4.7 },
  ],
  helm: { eye: [-6.95, 4.0, 0.42], bench: 0.45, hand: [-7.45, 3.02, 0] }, top: 5.4, point: 0.72, stiff: 1.12, rode: 55,
};
/** the islands' ferry (game/ferry.ts): a beamy double-ender, benches under a striped awning, one square sail well forward */
const FERRY: HullForm = {
  id: "ferry", L: 3.7, B: 1.35, keel: 0.45, sheer: 0.72, rise: 0.42, riseAft: 0.9, rakeF: 0.2, rakeA: 0.14, transom: 0,
  pf: 2.8, pa: 2.8, flat: 0.55, tumble: 0, strakes: 6, clinker: true, stations: 24, floor: -0.16, deck: null, rail: 0, th: 0.045,
  rig: "square", masts: [{ x: 1.95, top: 6.3 }],
  sails: [{ kind: "square", x: 1.95, yard: 5.75, foot: 2.55, w: 1.75, emblem: false }],
  helm: { eye: [-2.75, 1.24, 0], bench: 0.45, hand: [-2.95, 0.95, 0] }, top: 4.6, point: 0.9, stiff: 1, rode: 18,
};
/** (a land's own boats are put in by the land, before any of them is built: medieval/ships.ts) */
export const FORMS = { rowboat: ROW, jol: JOL, smack: SMACK, lugger: LUGGER, cog: COG, merchant: MERCHANT, ferry: FERRY } as Record<HullId, HullForm>;

// ───────────────────────── the shape ─────────────────────────

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** the plan's half width (a part of B) at u = x / L, at height s (a square tuck narrows her stern low down) */
function plan(f: HullForm, u: number, s = 1) {
  const a = Math.min(1, Math.abs(u));
  if (u >= 0) return Math.sqrt(Math.max(0, 1 - Math.pow(a, f.pf)));
  let k = 1;
  if (f.tuck) { const v = clamp((s - f.tuck[0]) / (f.tuck[1] - f.tuck[0]), 0, 1); k = v * v * (3 - 2 * v); }
  const p = Math.sqrt(Math.max(0, 1 - Math.pow(a, f.pa * (0.65 + 0.35 * k)))), w = f.transom * k;
  return w > 0 ? w + (1 - w) * p : p;
}
/** the keel line's height at u (rising a little to the ends) */
export const bottomAt = (f: HullForm, u: number) => -f.keel * (1 - 0.38 * Math.pow(Math.min(1, Math.abs(u)), 3));
/** the gunwale's height at u */
export const sheerAt = (f: HullForm, u: number) => f.sheer + f.rise * (u > 0 ? 1 : f.riseAft) * u * u;
/** the section's width at height s (0 the keel .. 1 the gunwale) as a part of the plan width */
function section(f: HullForm, s: number) {
  const a = 0.1 + 0.55 * f.flat, k = 0.55 - 0.25 * f.flat;
  let w = a + (1 - a) * Math.pow(Math.sin(Math.min(1, s / k) * Math.PI / 2), 0.8);
  if (f.tumble && s > 0.72) w *= 1 - f.tumble * ((s - 0.72) / 0.28) ** 2;
  return w;
}
/** the hull's outer surface: u along (−1 stern .. 1 bow), s up (0 keel .. 1 gunwale), side ±1 */
export function hullPt(f: HullForm, u: number, s: number, side: number): V3 {
  const rake = u > 0 ? f.rakeF : f.rakeA, Lb = f.L * (1 - rake * (1 - s) * (1 - s));
  const b = bottomAt(f, u), t = sheerAt(f, u);
  return [u * Lb, b + s * (t - b), side * f.B * plan(f, u, s) * section(f, s)];
}
/** the outer half width at a point of the boat's frame (0 outside the hull's length or below its keel) */
export function halfAt(f: HullForm, x: number, y: number) {
  let u = clamp(x / f.L, -1, 1), s = 0.5;
  for (let i = 0; i < 3; i++) {
    const b = bottomAt(f, u), t = sheerAt(f, u);
    s = (y - b) / (t - b);
    const sc = clamp(s, 0, 1), rake = u > 0 ? f.rakeF : f.rakeA, Lb = f.L * (1 - rake * (1 - sc) * (1 - sc));
    u = x / Lb;
    if (Math.abs(u) > 1) return 0;
  }
  if (s < 0) return 0;
  s = Math.min(1, s);
  return f.B * plan(f, u, s) * section(f, s);
}

// ───────────────────────── colours ─────────────────────────

export const HULL = {
  tar: hex("#3b2e26"), oak: hex("#8b6a45"), oakL: hex("#9d7a51"), oakD: hex("#6f5236"), inside: hex("#a77b4f"), insideD: hex("#8d6741"),
  deck: hex("#b48a5c"), deckB: hex("#a27a4f"), seam: hex("#5d4630"), spar: hex("#8a6440"), sparD: hex("#6e4f33"), iron: hex("#2b2a29"),
  rope: hex("#c9b48a"), ropeD: hex("#8f7c5a"), brass: hex("#c9a04a"), white: hex("#efebe1"), black: hex("#1d1b1a"), red: hex("#b8432f"),
  canvas: hex("#efe6d2"), mattress: hex("#d9cdb4"), blanket: hex("#6d8fae"), blanket2: hex("#b0574a"), stove: hex("#3a3633"), fire: hex("#ff9a3a"),
  chart: hex("#e9dcb8"), gold: hex("#d9b44a"), net: hex("#c46a3a"),
  board: hex("#94694a"), boardB: hex("#7d553a"), slat: hex("#dccba0"), slatB: hex("#c6b283"), tyre: hex("#3a2a22"), tyreD: hex("#241a16"), awning: hex("#7d8674"), cap: hex("#c3c7c6"),
  gilt: hex("#cfb27a"), giltD: hex("#a98a55"), block: hex("#6f3b26"),
};
const C = HULL;
export const PAINTS: Record<string, string> = {
  red: "#c0452f", blue: "#2f6fa8", green: "#3b7d5c", yellow: "#e0b43c", white: "#efebe1", black: "#2a2624", teal: "#2c8a8a", plum: "#7a3b5e", oak: "#8b6a45", sky: "#7fb6d9",
};
const rgb = (h: string | undefined, d: RGB) => (h ? hex(h) : d);

// ───────────────────────── building ─────────────────────────

export type Built = {
  /** everything fixed on her (hull, decks, castles, masts, standing rigging, furniture), 6-float vertices */
  tris: number[];
  /** the solid parts you walk on inside the hull (decks, stairs, castles, masts, bunks...) */
  solids: Solid[];
  /** thwarts and the like: you step over them, but nothing can be stowed where they are */
  fittings: Solid[];
  /** the live well, or the tubs, the catch is kept alive in (solid too) */
  wells: Solid[];
  /** places: the galley stove, the bunks (head toward +x... see `head`), the chart table, the hatch, crates' slots */
  galley: Spot | null; bunks: (Spot & { head: number })[]; chart: Spot | null;
  /** the deck by the companion's top, and the hold's floor at its foot (to go below and back up in one step) */
  hatch: Spot | null; foot: Spot | null;
  /** crate slots (bottom centre) in the hold and on deck */
  holdSlots: V3[]; deckSlots: V3[];
  /** where the crew stand, and the cathead the anchor hangs from */
  crew: Spot[]; cathead: V3;
  /** the highest standing level over x (for the rail's height: a wall a metre above wherever you can stand) */
  stand(x: number): number;
  /** the gangway port (x0..x1 along her) and the top of its sill, or null */
  port: { x0: number; x1: number; sill: number } | null;
  /** a canopy over her stern: from x0 to x1, y0 to y1 (taken off the picture while you load her: Boat.airy) */
  roof?: { x0: number; x1: number; y0: number; y1: number };
};

const rod = (t: Tris, a: V3, b: V3, r: number, col: RGB) => {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1e-4, x: V3 = [d[0] / L, d[1] / L, d[2] / L];
  const up: V3 = Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const y = norm([up[1] * x[2] - up[2] * x[1], up[2] * x[0] - up[0] * x[2], up[0] * x[1] - up[1] * x[0]]);
  const z: V3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  t.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], x, y, z, [L / 2, r, r], col);
};
export { rod };
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

/**
 * Build a hull of form `f` in a look. Returns its mesh, its solids and its places.
 */
export function buildHull(f: HullForm, paint: RGB, look: Look = {}, seed = 64): Built {
  const t = new Tris(), solids: Solid[] = [];
  const main = rgb(look.hull, paint), trim = rgb(look.trim, f.own ? hex(f.own.trim) : f.id === "cog" ? C.oakD : f.id === "merchant" ? hex("#352a22") : f.id === "smack" ? hex("#5e3d2a") : f.id === "lugger" ? hex("#e0b43c") : C.white);
  const bottom = rgb(look.bottom, f.own ? hex(f.own.bottom) : f.id === "cog" ? C.tar : f.id === "merchant" ? hex("#8a7356") : f.id === "smack" ? hex("#3f4b48") : f.id === "lugger" ? C.tar : hex("#8e3b2c"));
  shell(t, f, main, trim, bottom, seed, !!look.hull);
  const out: Built = { tris: [], solids, fittings: [], wells: [], galley: null, bunks: [], chart: null, hatch: null, foot: null, holdSlots: [], deckSlots: [], crew: [], cathead: [f.L * 0.92, sheerAt(f, 0.92) + 0.05, 0], stand: () => f.floor, port: null };
  if (f.own) f.own.fit(t, f, solids, out, main, trim);
  else if (f.id === "rowboat") rowboatFit(t, f, out);
  else if (f.id === "jol") jolFit(t, f, solids, out);
  else if (f.id === "smack") smackFit(t, f, solids, out);
  else if (f.id === "lugger") luggerFit(t, f, solids, out);
  else if (f.id === "ferry") ferryFit(t, f, solids, out);
  else if (f.id === "cog") cogFit(t, f, solids, out, main);
  else merchantFit(t, f, solids, out, main, trim);
  if (f.port) out.port = gangwayPort(t, f, trim);
  mastsAndStays(t, f);
  dress(t, f, look, main);
  out.tris = t.a;
  return out;
}

/** inner half width (the inside of the planking) */
export const innerAt = (f: HullForm, x: number, y: number) => Math.max(0, halfAt(f, x, y) - f.th - 0.01);

/** the planking: strakes (lapped on a clinker boat), the inside skin, the gunwale, keel, stem and stern */
function shell(t: Tris, f: HullForm, main: RGB, trim: RGB, bottom: RGB, seed: number, painted = false) {
  const N = f.stations, M = f.strakes, lap = f.clinker ? Math.max(0.012, f.th * 0.35) : 0;
  const us = Array.from({ length: N + 1 }, (_, i) => -1 + (2 * i) / N);
  // the strakes' edges: a little closer together near the keel (the garboards are narrow)
  const ss = Array.from({ length: M + 1 }, (_, j) => { const a = j / M; return a * a * 0.25 + a * 0.75; });
  const yMid = (j: number) => { const b = bottomAt(f, 0), tp = sheerAt(f, 0); return b + ((ss[j]! + ss[j + 1]!) / 2) * (tp - b); };
  const wl = (j: number) => { const b = bottomAt(f, 0), tp = sheerAt(f, 0); return [b + ss[j]! * (tp - b), b + ss[j + 1]! * (tp - b)] as const; };
  const colOf = (j: number): RGB => {
    const [y0, y1] = wl(j);
    if (j === M - 1 && f.id !== "merchant") return trim;
    if (y1 < 0.02) return bottom;
    if (y0 < 0.02) return f.id === "cog" ? C.tar : f.own || f.id === "smack" || f.id === "merchant" ? bottom : C.white; // the boot top
    if (f.own || f.id === "smack" || f.id === "merchant") return j % 2 ? main : main.map((v) => v * 0.9) as unknown as RGB; // varnished planks, light and dark
    // (the cog comes varnished oak; paint from the shipwright covers the planking, every other strake a shade darker)
    const wood = painted ? (j % 2 ? main : main.map((v) => v * 0.86) as unknown as RGB) : j % 2 ? C.oak : C.oakL;
    if (f.id === "cog") return wood;
    return main;
  };
  void yMid; void seed;
  const out = (u: number, s: number, side: number, push = 0): V3 => {
    const p = hullPt(f, u, s, side);
    if (push) p[2] += side * push * (0.4 + 0.6 * Math.min(1, plan(f, u, s) * 3)), p[1] -= push * 0.4;
    return p;
  };
  // the gangway port: the strakes wholly above the deck are left out there (gangwayPort frames the opening)
  const inPort = (u0: number, u1: number) => !!f.port && u0 * f.L >= f.port[0] - 1e-3 && u1 * f.L <= f.port[1] + 1e-3;
  const portSill = f.port ? sillOf(f) : 0, sOf = (u: number, y: number) => { const b = bottomAt(f, u); return (y - b) / (sheerAt(f, u) - b); };
  for (const side of [-1, 1]) for (let j = 0; j < M; j++) {
    const c = colOf(j), s0 = ss[j]!, s1 = ss[j + 1]!;
    for (let i = 0; i < N; i++) {
      const u0 = us[i]!, u1 = us[i + 1]!;
      if (inPort(u0, u1) && s0 >= sOf((u0 + u1) / 2, portSill) - 1e-3) continue;
      const A = out(u0, s0, side, j ? lap : 0), B = out(u1, s0, side, j ? lap : 0), Cc = out(u1, s1, side), D = out(u0, s1, side);
      t.quad(A, B, Cc, D, c);
      if (lap && j) t.quad(out(u0, s0, side), out(u1, s0, side), B, A, c); // the lap's edge
    }
  }
  // the inside skin from the floor up, and the gunwale's cap
  const inner = (u: number, s: number, side: number): V3 => { const p = hullPt(f, u, s, side); p[2] -= side * f.th * Math.min(1, plan(f, u, s) * 4); return p; };
  const sFloor = (u: number) => { const b = bottomAt(f, u), tp = sheerAt(f, u); return clamp((f.floor - b) / (tp - b), 0, 1); };
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
    const u0 = us[i]!, u1 = us[i + 1]!, a0 = sFloor(u0), a1 = sFloor(u1);
    const port = inPort(u0, u1), top0 = port ? sOf(u0, portSill) : 1, top1 = port ? sOf(u1, portSill) : 1;
    const nk = f.tuck && u0 < -0.55 ? 9 : 3; // (the sharp run under a square tuck is hollow: three straight bands would stick out through it)
    for (let k = 0; k < nk; k++) {
      const v0 = k / nk, v1 = (k + 1) / nk;
      t.quad(inner(u0, a0 + (top0 - a0) * v0, side), inner(u1, a1 + (top1 - a1) * v0, side), inner(u1, a1 + (top1 - a1) * v1, side), inner(u0, a0 + (top0 - a0) * v1, side), k >= (nk * 2) / 3 ? C.inside : C.insideD);
    }
    if (port) continue;
    t.quad(out(u0, 1, side), out(u1, 1, side), inner(u1, 1, side), inner(u0, 1, side), trim);
    // the gunwale (a rubbing strake along the top outside)
    const g0 = out(u0, 1, side), g1 = out(u1, 1, side), gw = f.th * 1.4 + 0.015;
    t.quad([g0[0], g0[1] - 0.06 - f.th, g0[2] + side * gw], [g1[0], g1[1] - 0.06 - f.th, g1[2] + side * gw], [g1[0], g1[1] + 0.005, g1[2] + side * gw], [g0[0], g0[1] + 0.005, g0[2] + side * gw], f.id === "merchant" ? C.black : C.oakD);
  }
  // the bottom between the garboards (a flat run of planks on the cog's floor)
  for (let i = 0; i < N; i++) {
    const u0 = us[i]!, u1 = us[i + 1]!;
    t.quad(out(u0, 0, -1), out(u1, 0, -1), out(u1, 0, 1), out(u0, 0, 1), bottom);
  }
  // the keel, the stem and the stern post (following the hull's ends from the keel up past the gunwale)
  const kw = f.th * 1.3 + 0.025;
  for (let i = 0; i < N; i++) {
    const a = hullPt(f, us[i]!, 0, 0), b = hullPt(f, us[i + 1]!, 0, 0);
    t.quad([a[0], a[1] - 0.06 - f.th, -kw], [b[0], b[1] - 0.06 - f.th, -kw], [b[0], b[1] - 0.06 - f.th, kw], [a[0], a[1] - 0.06 - f.th, kw], bottom);
    for (const z of [-kw, kw]) t.quad([a[0], a[1] - 0.06 - f.th, z], [b[0], b[1] - 0.06 - f.th, z], [b[0], b[1], z], [a[0], a[1], z], bottom);
  }
  for (const end of [1, -1]) {
    if (end < 0 && f.transom > 0) { transomPanel(t, f, main, trim, bottom, ss); continue; }
    const up = f.id === "rowboat" ? 0.42 : f.id === "cog" ? 0.5 : 0.25, K = 8;
    for (let k = 0; k < K; k++) {
      const s0 = k / K, s1 = (k + 1) / K, a = hullPt(f, end, s0, 0), b = hullPt(f, end, s1, 0);
      const c = s1 * (sheerAt(f, end) - bottomAt(f, end)) + bottomAt(f, end) < 0.02 ? bottom : f.id === "cog" || f.id === "merchant" ? C.oakD : trim;
      rod(t, [a[0] + end * 0.02, a[1], 0], [b[0] + end * 0.02, b[1], 0], kw * 0.9 + (c === bottom ? 0 : 0.004), c); // (a hair wider than the painted foot: they lap at the waterline)
    }
    // the post's head above the gunwale: it curls on the Norwegian boat, stands straight on the cog
    const top = hullPt(f, end, 1, 0), tip: V3 = [top[0] + end * (f.id === "rowboat" ? 0.16 : 0.08 * f.L / 5), top[1] + up, 0];
    rod(t, [top[0] + end * 0.02, top[1] - 0.05, 0], tip, kw * 0.85, f.id === "cog" || f.id === "merchant" ? C.oakD : trim);
    if (f.id === "rowboat") rod(t, tip, [tip[0] - end * 0.1, tip[1] + 0.06, 0], kw * 0.7, trim);
  }
}
function transomPanel(t: Tris, f: HullForm, main: RGB, trim: RGB, bottom: RGB, ss: number[]) {
  for (let j = 0; j < ss.length - 1; j++) {
    const a = hullPt(f, -1, ss[j]!, 1), b = hullPt(f, -1, ss[j + 1]!, 1);
    const c = b[1] < 0.02 ? bottom : j === ss.length - 2 && f.id !== "merchant" ? trim : main;
    if (b[2] < 0.02) continue; // (the sharp run under a square tuck)
    t.quad([a[0] - 0.01, a[1], -a[2]], [a[0] - 0.01, a[1], a[2]], [b[0] - 0.01, b[1], b[2]], [b[0] - 0.01, b[1], -b[2]], c);
    t.quad([a[0] + f.th, a[1], Math.min(0, -a[2] + f.th)], [a[0] + f.th, a[1], Math.max(0, a[2] - f.th)], [b[0] + f.th, b[1], Math.max(0, b[2] - f.th)], [b[0] + f.th, b[1], Math.min(0, -b[2] + f.th)], C.inside);
  }
  const top = hullPt(f, -1, 1, 1);
  t.box(top[0] - 0.04, top[1] - 0.05, -top[2] - 0.03, top[0] + f.th + 0.03, top[1] + 0.03, top[2] + 0.03, trim);
}

/** ribs inside, from the floor up (every `every` stations) */
export function ribs(t: Tris, f: HullForm, from: number, to: number, step: number, y0: number, y1: number) {
  for (let x = from; x <= to; x += step) for (const sg of [-1, 1]) {
    const w0 = innerAt(f, x, y0), w1 = innerAt(f, x, y1);
    if (w0 < 0.08 || w1 < 0.08 || (f.port && x > f.port[0] - 0.05 && x < f.port[1] + 0.05)) continue;
    rod(t, [x, y0, sg * (w0 - 0.015)], [x, y1, sg * (w1 - 0.015)], 0.022 + f.th * 0.2, C.insideD);
  }
}
/** a plank floor across the inside at height y from x0 to x1, in boards along the boat; holes left open */
export function planks(t: Tris, f: HullForm, y: number, x0: number, x1: number, holes: Solid[] = [], col: [RGB, RGB] = [C.deck, C.deckB], th = 0.05, run = 0.45, wide = 0.22) {
  const n = Math.max(4, Math.round((x1 - x0) / run));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, w = Math.min(innerAt(f, a, y - th), innerAt(f, b, y - th), innerAt(f, a, y), innerAt(f, b, y));
    if (w < 0.05) continue;
    // split across the boat round any hole in this run
    let zs: [number, number][] = [[-w, w]];
    for (const h of holes) if (h.x1 > a && h.x0 < b) zs = zs.flatMap(([p, q]) => (h.z1 <= p || h.z0 >= q ? [[p, q]] : [[p, Math.max(p, h.z0)], [Math.min(q, h.z1), q]]).filter(([m, n2]) => n2 - m > 0.02) as [number, number][]);
    for (const [p, q] of zs) {
      // boards along the boat: 3 tones
      const nb = Math.max(1, Math.round((q - p) / wide));
      for (let k = 0; k < nb; k++) { const z0 = p + ((q - p) * k) / nb, z1 = p + ((q - p) * (k + 1)) / nb; t.box(a, y - th, z0 + 0.004, b, y, z1 - 0.004, (k + i) % 3 === 0 ? col[1] : col[0]); }
    }
  }
}
/** solid deck boxes between x0 and x1 at height y (top), the hull's inside width, minus holes */
function deckSolids(f: HullForm, solids: Solid[], y: number, x0: number, x1: number, holes: Solid[], th = 0.1) {
  const n = Math.max(2, Math.round((x1 - x0) / 0.3));
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n, w = Math.max(innerAt(f, a, y), innerAt(f, b, y)) + 0.05;
    let zs: [number, number][] = [[-w, w]];
    for (const h of holes) if (h.x1 > a + 1e-6 && h.x0 < b - 1e-6) zs = zs.flatMap(([p, q]) => (h.z1 <= p || h.z0 >= q ? [[p, q]] : [[p, Math.max(p, h.z0)], [Math.min(q, h.z1), q]]).filter(([m, n2]) => n2 - m > 0.02) as [number, number][]);
    for (const [p, q] of zs) solids.push({ x0: a, y0: y - th, z0: p, x1: b, y1: y, z1: q });
  }
}
/** a flight of steps from a low floor up to a deck: `n` risers along x from xa (the top end) to xb */
function stairs(t: Tris, solids: Solid[], xa: number, xb: number, z0: number, z1: number, lo: number, hi: number, n: number) {
  const run = (xb - xa) / n, rise = (hi - lo) / (n + 1);
  for (let i = 0; i < n; i++) {
    const a = xa + run * i, b = a + run, top = hi - rise * (i + 1);
    const x0 = Math.min(a, b), x1 = Math.max(a, b);
    solids.push({ x0, y0: lo - 0.05, z0, x1, y1: top, z1 });
    t.box(x0, top - 0.05, z0, x1, top, z1, C.deck);
    t.box(x0, lo, z0 - 0.04, x1, top, z0, C.insideD); t.box(x0, lo, z1, x1, top, z1 + 0.04, C.insideD); // stringers
  }
}
/** a coaming (raised frame) round a hatch, and its grating or opening */
function hatch(t: Tris, h: Solid, y: number, grating: boolean) {
  const c = C.sparD, e = 0.06, hy = 0.08;
  t.box(h.x0 - e, y, h.z0 - e, h.x1 + e, y + hy, h.z0, c); t.box(h.x0 - e, y, h.z1, h.x1 + e, y + hy, h.z1 + e, c);
  t.box(h.x0 - e, y, h.z0, h.x0, y + hy, h.z1, c); t.box(h.x1, y, h.z0, h.x1 + e, y + hy, h.z1, c);
  if (grating) {
    for (let x = h.x0 + 0.1; x < h.x1 - 0.05; x += 0.2) t.box(x - 0.025, y + 0.02, h.z0, x + 0.025, y + hy - 0.01, h.z1, C.deckB);
    for (let z = h.z0 + 0.1; z < h.z1 - 0.05; z += 0.2) t.box(h.x0, y + 0.03, z - 0.025, h.x1, y + hy, z + 0.025, C.deck);
  }
}
/** the companion hatch's cover: boards you can walk over (it lies in the middle of the deck: open, you fell down it),
 * with a ring each end. The ladder under it is taken with the "Go below" and "Go on deck" buttons */
function hatchCover(t: Tris, solids: Solid[], h: Solid, y: number) {
  const n = Math.max(3, Math.round((h.x1 - h.x0) / 0.28));
  for (let i = 0; i < n; i++) t.box(h.x0 + ((h.x1 - h.x0) * i) / n + 0.006, y, h.z0, h.x0 + ((h.x1 - h.x0) * (i + 1)) / n - 0.006, y + 0.06, h.z1, i % 2 ? C.deckB : C.oakL);
  for (const z of [h.z0 + 0.16, h.z1 - 0.22]) t.box(h.x0 + 0.02, y + 0.06, z, h.x1 - 0.02, y + 0.085, z + 0.06, C.oakD);
  for (const x of [h.x0 + 0.2, h.x1 - 0.2]) t.box(x - 0.05, y + 0.06, (h.z0 + h.z1) / 2 - 0.05, x + 0.05, y + 0.09, (h.z0 + h.z1) / 2 + 0.05, C.iron);
  solids.push({ x0: h.x0, y0: y - 0.1, z0: h.z0, x1: h.x1, y1: y, z1: h.z1 });
}
/** a bulwark rail on posts above the gunwale, from x0 to x1 */
/** the top of a gangway port's sill: the first strake edge at or above the deck (amidships of the port) */
function sillOf(f: HullForm) {
  const M = f.strakes, u = (f.port![0] + f.port![1]) / 2 / f.L, b = bottomAt(f, u), tp = sheerAt(f, u), D = f.deck ?? f.floor;
  for (let j = 0; j <= M; j++) { const a = j / M, y = b + (a * a * 0.25 + a * 0.75) * (tp - b); if (y >= D - 0.02) return y; }
  return tp;
}
/** the gangway port each side: a capped sill, a post at each end up to the rail; returns where it is */
function gangwayPort(t: Tris, f: HullForm, trim: RGB) {
  const [x0, x1] = f.port!, sill = sillOf(f), top = sheerAt(f, ((x0 + x1) / 2) / f.L) + f.rail;
  for (const sg of [-1, 1]) {
    const w0 = halfAt(f, x0, sill), w1 = halfAt(f, x1, sill), w = (w0 + w1) / 2;
    t.box(x0, sill - 0.05, sg > 0 ? w - f.th - 0.04 : -w - 0.03, x1, sill + 0.02, sg > 0 ? w + 0.03 : -w + f.th + 0.04, trim);
    for (const x of [x0, x1]) { const wx = halfAt(f, x, sill); rod(t, [x, sill - 0.05, sg * (wx - f.th * 0.5)], [x, top + 0.03, sg * (wx - f.th * 0.5)], 0.06, C.oakD); }
  }
  return { x0, x1, sill: sill + 0.02 };
}
function bulwark(t: Tris, f: HullForm, x0: number, x1: number, h: number, col: RGB) {
  const n = Math.max(3, Math.round((x1 - x0) / 0.55));
  for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n, b = x0 + ((x1 - x0) * (i + 1)) / n;
    const pa = halfAt(f, a, sheerAt(f, a / f.L)), pb = halfAt(f, b, sheerAt(f, b / f.L)), ya = sheerAt(f, a / f.L), yb = sheerAt(f, b / f.L);
    if (pa < 0.1 || pb < 0.1 || (f.port && b > f.port[0] - 0.05 && a < f.port[1] + 0.05)) continue;
    rod(t, [a, ya + h, sg * (pa - 0.02)], [b, yb + h, sg * (pb - 0.02)], 0.035, col);
    rod(t, [a, ya, sg * (pa - 0.02)], [a, ya + h, sg * (pa - 0.02)], 0.03, col);
  }
}

// ── the open boats ──

function rowboatFit(t: Tris, f: HullForm, b: Built) {
  ribs(t, f, -1.8, 1.9, 0.4, f.floor, f.sheer - 0.04);
  planks(t, f, f.floor, -1.6, 1.6, [], [C.inside, C.insideD], 0.03);
  for (const x of [-1.1, 0.2, 1.3]) { const w = innerAt(f, x, 0.21); t.box(x - 0.13, 0.19, -w, x + 0.13, 0.23, w, C.inside); b.fittings.push({ x0: x - 0.13, y0: 0.19, z0: -w, x1: x + 0.13, y1: 0.23, z1: w }); }
  // the tholes: a pair of pegs on each gunwale by the rowing thwart
  for (const sg of [-1, 1]) for (const dx of [-0.08, 0.08]) { const x = -0.72 + dx, w = halfAt(f, x, f.sheer); t.box(x - 0.018, f.sheer - 0.02, sg * w - 0.018, x + 0.018, f.sheer + 0.13, sg * w + 0.018, C.oakD); }
  // a heap of net in the stern
  b.fittings.push({ x0: -2.03, y0: f.floor, z0: -0.26, x1: -1.27, y1: -0.02, z1: 0.26 });
  b.holdSlots = [[0.75, f.floor, 0]];
  t.ellipsoid(-1.65, -0.18, 0, 0.38, 0.16, 0.26, 0.3, 8, (lat) => (lat < 0.5 ? C.net : C.rope));
}
function jolFit(t: Tris, f: HullForm, solids: Solid[], b: Built) {
  ribs(t, f, -2.5, 2.5, 0.42, f.floor, f.sheer - 0.04);
  planks(t, f, f.floor, -2.45, 2.2, [], [C.inside, C.insideD], 0.03);
  // the foredeck over the bow: you can't walk under it
  const fd = 1.62, fy = sheerAt(f, fd / f.L) - 0.05;
  planks(t, f, fy, fd, f.L * 0.98, [], [C.deck, C.deckB], 0.04);
  solids.push({ x0: fd, y0: f.floor - 0.1, z0: -1.2, x1: f.L + 0.3, y1: fy, z1: 1.2 });
  t.box(fd - 0.04, f.floor, -innerAt(f, fd, 0.2), fd, fy, innerAt(f, fd, 0.2), C.inside);
  // the mast thwart, the centreboard trunk, stern sheets (side benches aft and across)
  { const x = f.masts[0]!.x, w = innerAt(f, x, 0.3); t.box(x - 0.14, 0.26, -w, x + 0.14, 0.31, w, C.inside); }
  t.box(-0.1, f.floor, -0.06, 1.0, 0.22, 0.06, C.insideD); t.box(-0.15, 0.2, -0.09, 1.05, 0.25, 0.09, C.inside);
  solids.push({ x0: -0.1, y0: f.floor - 0.1, z0: -0.07, x1: 1.0, y1: 0.22, z1: 0.07 });
  t.box(0.15, -0.95, -0.025, 0.85, f.floor, 0.025, C.sparD); // the board itself, let down
  for (const sg of [-1, 1]) { const w = innerAt(f, -1.6, 0.12); t.box(-2.55, 0.07, sg * (w - 0.3), -0.9, 0.12, sg * w, C.inside); }
  { const w = innerAt(f, -2.5, 0.12); t.box(-2.62, 0.07, -w, -2.3, 0.12, w, C.inside); }
  // the rudder on the transom and the tiller over it
  const sx = hullPt(f, -1, 1, 0)[0];
  t.box(sx - 0.42, -0.55, -0.025, sx - 0.02, 0.5, 0.025, C.sparD);
  t.box(sx - 0.07, 0.48, -0.03, sx + 1.05, 0.54, 0.03, C.spar);
  b.holdSlots = [[0.3, f.floor, 0.5]];
  b.cathead = [f.L * 0.96, sheerAt(f, 0.96) + 0.02, 0.12];
  b.stand = () => f.floor;
}

// ── the ferry ──

/** her awning's posts (x), half width and height; the passengers' benches (their middles along her), and where one sits */
const AWNING = { x0: -2.0, x1: 1.35, w: 1.12, y: 1.95 };
export const FERRY_SEATS: V3[] = [[-0.25, 0.29, 0.5], [-0.25, 0.29, -0.5], [0.75, 0.29, 0.45], [0.75, 0.29, -0.45]];
/** where her captain stands to steer (on the floorboards, by the tiller) */
export const FERRY_HELM: V3 = [-2.45, -0.16, 0.12];
function ferryFit(t: Tris, f: HullForm, solids: Solid[], b: Built) {
  const F = f.floor, red = C.red, cream = C.canvas, K = AWNING;
  ribs(t, f, -2.7, 2.7, 0.54, F, f.sheer - 0.05);
  planks(t, f, F, -3.1, 2.75, [], [C.deck, C.deckB], 0.04);
  // the passengers' benches, each with a back, a gap to walk through between them
  for (const x of [-0.25, 0.75]) for (const sg of [-1, 1]) {
    const w = Math.min(innerAt(f, x - 0.25, 0.29), innerAt(f, x + 0.2, 0.29)) - 0.02, z0 = Math.min(sg * 0.18, sg * w), z1 = Math.max(sg * 0.18, sg * w);
    t.box(x - 0.2, 0.24, z0, x + 0.2, 0.29, z1, C.inside); t.box(x - 0.25, 0.42, z0, x - 0.21, 0.72, z1, C.inside);
    for (const z of [z0 + 0.03, z1 - 0.1]) { t.box(x - 0.245, F, z, x - 0.205, 0.42, z + 0.06, C.insideD); t.box(x + 0.12, F, z, x + 0.17, 0.24, z + 0.06, C.insideD); }
    solids.push({ x0: x - 0.25, y0: F - 0.1, z0, x1: x + 0.2, y1: 0.29, z1 });
  }
  // the awning: four posts, a rail along each side, stripes across, a scalloped edge
  for (const x of [K.x0, K.x1]) for (const sg of [-1, 1]) {
    const y0 = sheerAt(f, x / f.L) - 0.04, z = sg * Math.min(K.w, halfAt(f, x, y0) - 0.04);
    rod(t, [x, y0, z], [x, K.y, sg * (K.w - 0.02)], 0.03, C.white);
  }
  const n = 9, w = (K.x1 - K.x0 + 0.3) / n, crown = 0.2;
  for (let i = 0; i < n; i++) {
    const a = K.x0 - 0.15 + i * w, c = i % 2 ? cream : red, h = 0.13;
    for (const sg of [-1, 1]) {
      t.quad([a, K.y, sg * (K.w + 0.08)], [a + w, K.y, sg * (K.w + 0.08)], [a + w, K.y + crown, 0], [a, K.y + crown, 0], c);
      t.quad([a, K.y - 0.02, sg * (K.w + 0.06)], [a + w, K.y - 0.02, sg * (K.w + 0.06)], [a + w, K.y + crown - 0.02, 0], [a, K.y + crown - 0.02, 0], cream);
      t.quad([a + 0.008, K.y - h, sg * (K.w + 0.09)], [a + w - 0.008, K.y - h, sg * (K.w + 0.09)], [a + w - 0.008, K.y, sg * (K.w + 0.08)], [a + 0.008, K.y, sg * (K.w + 0.08)], c);
    }
  }
  for (const sg of [-1, 1]) rod(t, [K.x0 - 0.15, K.y - 0.05, sg * (K.w - 0.02)], [K.x1 + 0.15, K.y - 0.05, sg * (K.w - 0.02)], 0.025, C.spar);
  // life rings on her sides, the rudder and its tiller, the mast's thwart
  for (const sg of [-1, 1]) for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, c = ((i + 1) * Math.PI) / 4, z = sg * (halfAt(f, -1.25, 0.55) + 0.1);
    t.tube([-1.25 + 0.22 * Math.cos(a), 0.5 + 0.22 * Math.sin(a), z], [-1.25 + 0.22 * Math.cos(c), 0.5 + 0.22 * Math.sin(c), z], i % 2 ? 0.052 : 0.046, i % 2 ? 0.052 : 0.046, 5, i % 2 ? red : C.white);
  }
  const sx = hullPt(f, -1, 1, 0)[0], ry = sheerAt(f, -1);
  t.box(sx - 0.5, -0.55, -0.025, sx - 0.05, ry - 0.1, 0.025, C.sparD); rod(t, [sx - 0.12, ry - 0.06, 0], [-2.8, 0.95, 0], 0.028, C.spar);
  { const m = f.masts[0]!.x, z = innerAt(f, m, 0.3); t.box(m - 0.13, 0.28, -z, m + 0.13, 0.33, z, C.inside); solids.push({ x0: m - 0.1, y0: F - 0.1, z0: -0.1, x1: m + 0.1, y1: 2.4, z1: 0.1 }); }
  b.cathead = [f.L * 0.94, sheerAt(f, 0.94) + 0.02, 0.14];
}

// ── the fishing sailboat (the small dhow) ──

/** the canopy over her deckhouse: from x0 (aft) to x1, its eaves' half width and height, and its crown over them */
const CANOPY = { x0: -4.05, x1: -0.2, w: 1.42, y: 1.88, crown: 0.16 };
function smackFit(t: Tris, f: HullForm, solids: Solid[], b: Built) {
  const F = f.floor, side = (x: number, y: number) => innerAt(f, x, y), rim = (x: number) => sheerAt(f, x / f.L);
  // the lowest height at which her side is at least z wide (so that a bulkhead's boards end on the planking)
  const foot = (x: number, z: number) => { let y = F; while (y < 0.9 && side(x, y) < Math.abs(z)) y += 0.03; return y; };
  ribs(t, f, -0.3, 1.7, 0.5, F, f.sheer - 0.06);
  planks(t, f, F, -3.9, 2.0, [], [C.deck, C.deckB], 0.04);
  for (let i = 0; i < 16; i++) { // (the ceiling under the boards, out to the planking: no bare bottom shows past their ends)
    const a = -4.0 + (6.1 * i) / 16, c = a + 6.1 / 16, y = F - 0.012, p = side(a, F) + 0.05, q = side(c, F) + 0.05;
    t.quad([a, y, -p], [c, y, -q], [c, y, q], [a, y, p], C.insideD);
  }
  // the foredeck, and the bulkhead under it
  const fd = 1.95, fy = rim(fd) - 0.1;
  planks(t, f, fy, fd, f.L * 0.97, [], [C.deck, C.deckB], 0.05);
  solids.push({ x0: fd, y0: F - 0.1, z0: -1.4, x1: f.L + 0.3, y1: fy, z1: 1.4 });
  { const w = side(fd, 0.75), n = 8; for (let i = 0; i < n; i++) { const p = -w + (2 * w * i) / n, q = -w + (2 * w * (i + 1)) / n; t.box(fd - 0.05, foot(fd, Math.max(Math.abs(p), Math.abs(q))), p + 0.004, fd - 0.004, fy + 0.02, q - 0.004, i % 2 ? C.board : C.boardB); } }
  t.box(2.5, fy, -0.3, 3.0, fy + 0.1, 0.3, C.boardB); t.box(2.54, fy + 0.1, -0.26, 2.96, fy + 0.13, 0.26, C.board); // the fore hatch
  // the main mast's thwart and step
  { const m = f.masts[1]!, w = side(m.x, 0.42); t.box(m.x - 0.14, 0.38, -w, m.x + 0.14, 0.44, w, C.board); b.fittings.push({ x0: m.x - 0.14, y0: 0.38, z0: -w, x1: m.x + 0.14, y1: 0.44, z1: w }); solids.push({ x0: m.x - 0.1, y0: F - 0.1, z0: -0.1, x1: m.x + 0.1, y1: 2.6, z1: 0.1 }); }
  // the deckhouse: planked sides aft standing on the gunwale, open posts forward, a beam along each eave
  const K = CANOPY, houseF = -2.25, eave = K.y - 0.05; b.roof = { x0: K.x0 - 0.2, x1: K.x1 + 0.2, y0: K.y - 0.1, y1: K.y + 0.4 };
  for (const sg of [-1, 1]) {
    const zAt = (x: number) => sg * (halfAt(f, x, rim(x)) - 0.07);
    for (let i = 0, n = 8; i < n; i++) { // upright boards, light and dark
      const a = -3.95 + ((houseF + 3.95) * i) / n, c = -3.95 + ((houseF + 3.95) * (i + 1)) / n, m = (a + c) / 2, z = zAt(m), dz = (zAt(c) - zAt(a)) / (c - a), l = Math.hypot(1, dz), y0 = rim(m) - 0.03;
      t.obox([m, (y0 + eave) / 2, z], [1 / l, 0, dz / l], [0, 1, 0], [-dz / l, 0, 1 / l], [((c - a) * l) / 2 - 0.004, (eave - y0) / 2, 0.022], i % 2 ? C.board : C.boardB);
    }
    { const xa = -3.95, xb = houseF; rod(t, [xa, 1.52, zAt(xa) + sg * 0.03], [xb, 1.52, zAt(xb) + sg * 0.03], 0.03, C.oakD); } // a rail along them
    for (const x of [-3.98, houseF, -1.35, K.x1 - 0.08]) rod(t, [x, rim(x) - 0.06, zAt(x)], [x, K.y, sg * (K.w - 0.14)], 0.042, C.oakD);
    rod(t, [K.x0, K.y, sg * (K.w - 0.14)], [K.x1, K.y, sg * (K.w - 0.14)], 0.045, C.spar);
    // an awning rolled half down between the posts
    t.quad([houseF + 0.08, K.y - 0.04, sg * (K.w - 0.11)], [-1.42, K.y - 0.04, sg * (K.w - 0.11)], [-1.5, 1.42, sg * (K.w + 0.02)], [houseF + 0.14, 1.36, sg * (K.w + 0.02)], C.awning);
  }
  // the bulkhead at the house's front, with a wide doorway in the middle (the helmsman looks out through it)
  for (const sg of [-1, 1]) { const w = side(houseF, 0.9); for (let i = 0; i < 2; i++) { const p = 0.78 + ((w - 0.78) * i) / 2, q = 0.78 + ((w - 0.78) * (i + 1)) / 2; t.box(houseF - 0.05, foot(houseF, q), Math.min(sg * p, sg * q) + 0.004, houseF, eave, Math.max(sg * p, sg * q) - 0.004, i % 2 ? C.board : C.boardB); }
    solids.push({ x0: houseF - 0.08, y0: F - 0.1, z0: sg > 0 ? 0.78 : -1.4, x1: houseF + 0.03, y1: eave, z1: sg > 0 ? 1.4 : -0.78 }); }
  // the canopy: beams across, then slats running fore and aft over them, crowned in the middle
  const top = (z: number) => K.y + 0.045 + K.crown * (1 - (z / K.w) ** 2), nb = 5, ns = 12;
  for (let i = 0; i < nb; i++) { const x = K.x0 + 0.1 + ((K.x1 - K.x0 - 0.2) * i) / (nb - 1); for (const sg of [-1, 1]) rod(t, [x, top(0) - 0.05, 0], [x, top(K.w) - 0.05, sg * K.w], 0.035, C.spar); }
  for (let i = 0; i < ns; i++) {
    const z0 = -K.w + (2 * K.w * i) / ns + 0.008, z1 = -K.w + (2 * K.w * (i + 1)) / ns - 0.008, y0 = top(z0), y1 = top(z1), dz = z1 - z0, dy = y1 - y0, l = Math.hypot(dz, dy), over = i % 3 === 1 ? 0.07 : 0;
    t.obox([(K.x0 + K.x1 + over) / 2, (y0 + y1) / 2 + 0.02, (z0 + z1) / 2], [1, 0, 0], [0, dz / l, -dy / l], [0, dy / l, dz / l], [(K.x1 - K.x0 + over) / 2 + 0.04, 0.018, l / 2], i % 2 ? C.slat : C.slatB);
  }
  // her stern: a pole across under the canopy's end, stanchions leaning out to it, a boathook lashed along the quarter
  const sx = hullPt(f, -1, 1, 0)[0], py = K.y + 0.02;
  rod(t, [K.x0 - 0.22, py, -K.w - 0.4], [K.x0 - 0.22, py, K.w + 0.4], 0.045, C.spar);
  for (const sg of [-1, 1]) { rod(t, [sx + 0.05, rim(-f.L) - 0.05, sg * 0.62], [K.x0 - 0.22, py + 0.1, sg * 1.18], 0.038, C.oakD); rod(t, [K.x0 - 0.22, py, sg * 1.18], [K.x0 + 0.1, py, sg * 1.18], 0.03, C.spar); }
  rod(t, [-5.0, 1.22, 1.02], [-2.6, 1.36, 1.5], 0.028, C.spar);
  // the helm: a seat across, the rudder on the transom and the tiller through to it
  { const w = Math.min(side(-3.72, 0.14), side(-3.12, 0.14)) - 0.02; t.box(-3.72, 0.14, -w, -3.12, 0.2, w, C.board); { const v = side(-3.14, F); t.box(-3.16, F, -v, -3.125, 0.138, v, C.boardB); } }
  t.box(sx - 0.44, -0.75, -0.03, sx - 0.03, 0.8, 0.03, C.sparD); t.box(sx - 0.1, 0.59, -0.035, sx + 1.12, 0.65, 0.035, C.spar);
  // amidships: a sea chest to port, a coil of rope; the crates go to starboard and by the house
  t.box(-0.35, F, -1.0, 0.5, 0.2, -0.6, C.boardB); t.box(-0.39, 0.2, -1.03, 0.54, 0.27, -0.57, C.board); for (const x of [-0.15, 0.27]) t.box(x, F + 0.02, -0.598, x + 0.05, 0.196, -0.585, C.iron);
  solids.push({ x0: -0.39, y0: F - 0.1, z0: -1.4, x1: 0.54, y1: 0.27, z1: -0.57 });
  t.cylinder("y", 2.2, fy + 0.05, 0.62, 0.2, 0.1, 8, C.rope, C.ropeD);
  // the fenders: old tyres hung on ropes from the gunwale, five a side
  for (const sg of [-1, 1]) for (const x of [-3.2, -2.1, -1.35, 0.25, 2.3]) {
    const R = 0.19, y = rim(x) - 0.42, z = sg * (halfAt(f, x, y + R) + 0.03);
    tyre(t, x, y, z, sg, R);
    rod(t, [x, y + R, z + sg * 0.04], [x, rim(x) + 0.01, sg * (halfAt(f, x, rim(x)) + 0.05)], 0.012, C.rope);
  }
  // the bowsprit, out over the raked stem, gammoned to it with rope
  t.tube([f.L - 1.0, rim(f.L) - 0.08, 0], [5.85, 2.32, 0], 0.085, 0.05, 6, C.spar);
  for (const x of [f.L - 0.12, f.L + 0.02]) t.box(x, rim(f.L) - 0.02, -0.11, x + 0.07, rim(f.L) + 0.2, 0.11, C.rope);
  b.holdSlots = [[0.1, F, 0.72], [1.45, F, 0.72]];
  b.cathead = [f.L * 0.88, sheerAt(f, 0.88) + 0.02, 0.42];
  b.stand = () => F;
}
/** a tyre lying flat against the side at (x, y, z), facing out along sg·z */
function tyre(t: Tris, x: number, y: number, z: number, sg: number, R: number) {
  const n = 8, r = R * 0.52, d = 0.1 * sg;
  for (let i = 0; i < n; i++) {
    const p = (a: number, q: number, o: number): V3 => [x + Math.cos((a / n) * 2 * Math.PI) * q, y + Math.sin((a / n) * 2 * Math.PI) * q, z + o], j = i + 1;
    t.quad(p(i, R, 0), p(j, R, 0), p(j, R, d), p(i, R, d), C.tyre);
    t.quad(p(i, R, d), p(j, R, d), p(j, r, d), p(i, r, d), i % 2 ? C.tyre : C.tyreD);
    t.quad(p(i, r, d), p(j, r, d), p(j, r, 0), p(i, r, 0), C.tyreD);
  }
}
/** her two masts, capped, with their shrouds, and the stay out to the bowsprit */
function smackRig(t: Tris, f: HullForm) {
  const [mz, mn] = [f.masts[0]!, f.masts[1]!], F = f.floor;
  for (const [m, r, n] of [[mz, 0.05, 2], [mn, 0.08, 3]] as const) {
    t.tube([m.x, F, 0], [m.x, m.top, 0], r, r * 0.72, 8, C.spar);
    t.cylinder("y", m.x, m.top + 0.02, 0, r * 1.15, 0.2, 6, C.cap);
    t.cylinder("y", m.x, m.top - 0.32, 0, r * 1.35, 0.14, 6, C.rope);
    for (const sg of [-1, 1]) for (let k = 0; k < n; k++) {
      const x = m.x + 0.3 - k * 0.42, y0 = sheerAt(f, x / f.L), w = halfAt(f, x, y0);
      const lo: V3 = m === mz ? [x, CANOPY.y + 0.06, sg * (CANOPY.w - 0.04)] : [x, y0 + 0.02, sg * (w + 0.02)];
      rod(t, [m.x, m.top - 0.3, 0], lo, 0.011, C.rope);
      if (m === mn) t.box(x - 0.035, lo[1] + 0.05, lo[2] - 0.035, x + 0.035, lo[1] + 0.2, lo[2] + 0.035, C.oakD); // its deadeyes
    }
  }
  rod(t, [mn.x, mn.top - 0.25, 0], [5.28, 2.1, 0], 0.011, C.rope); // the forestay the jib is set on
  rod(t, [mz.x, mz.top - 0.2, 0], [CANOPY.x0 - 0.22, CANOPY.y + 0.06, 0], 0.011, C.rope);
}

// ── the fishing lugger (the bragozzo) ──

/** the live well in her deck: a coaming round a tank of sea water, to keep the catch alive */
const WELL = { x0: 0.55, x1: 1.95, w: 0.55, h: 0.32 };
function luggerFit(t: Tris, f: HullForm, solids: Solid[], b: Built) {
  const F = f.floor, rim = (x: number) => sheerAt(f, x / f.L), side = (x: number, y: number) => innerAt(f, x, y);
  const block = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: RGB, top: RGB = col) => { t.box(x0, y0, z0, x1, y1, z1, col, top); solids.push({ x0, y0: y0 - 0.1, z0, x1, y1, z1 }); };
  ribs(t, f, -4.4, 4.4, 0.55, F, f.sheer - 0.06);
  planks(t, f, F, -4.9, 4.9, [], [C.deck, C.deckB], 0.04);
  for (let i = 0; i < 20; i++) { // (under the boards, out to the planking: no bare bottom shows past their ends)
    const a = -5.0 + (10 * i) / 20, c = a + 0.5, y = F - 0.012, p = side(a, F) + 0.05, q = side(c, F) + 0.05;
    t.quad([a, y, -p], [c, y, -q], [c, y, q], [a, y, p], C.insideD);
  }
  // the live well: a coaming round dark water, a slatted lid slid half across, a few of the catch in it
  const W = WELL, y1 = F + W.h;
  for (const z of [-W.w, W.w - 0.07]) t.box(W.x0, F, z, W.x1, y1, z + 0.07, C.board, C.oakL);
  for (const x of [W.x0, W.x1 - 0.07]) t.box(x, F, -W.w + 0.07, x + 0.07, y1, W.w - 0.07, C.boardB, C.oakL);
  t.box(W.x0 + 0.04, F + 0.01, -W.w + 0.04, W.x1 - 0.04, y1 - 0.09, W.w - 0.04, hex("#3f7c86"));
  for (let i = 0; i < 4; i++) t.box(W.x0 + 0.02, y1 + 0.004, -W.w + 0.03 + i * 0.27, W.x0 + 0.72, y1 + 0.034, -W.w + 0.26 + i * 0.27, i % 2 ? C.slat : C.slatB);
  for (const [x, z, a] of [[1.45, -0.15, 0.4], [1.65, 0.22, -0.5]] as const) t.ellipsoid(x, y1 - 0.09, z, 0.15, 0.03, 0.045, a, 8, () => hex("#c3cfd4"));
  const tank = { x0: W.x0, y0: F - 0.1, z0: -W.w, x1: W.x1, y1, z1: W.w }; solids.push(tank); b.wells.push(tank);
  // the net: heaped abaft the mast with its corks, and the roller it goes out over, on two posts at the stern quarter
  for (const [x, z, r, h] of [[-2.05, 0.72, 0.42, 0.26], [-2.45, 0.45, 0.34, 0.2], [-1.75, 0.4, 0.3, 0.17]] as const) t.ellipsoid(x, F + h * 0.4, z, r, h, r * 0.85, 0.3, 9, (lat, lon) => ((Math.floor(lat * 9) + Math.floor(lon * 14)) % 2 ? C.net : hex("#a85a30")));
  for (let i = 0; i < 9; i++) { const a = i * 0.72; t.ellipsoid(-2.08 + Math.cos(a) * 0.36, F + 0.22 - (i % 3) * 0.03, 0.62 + Math.sin(a) * 0.3, 0.06, 0.045, 0.045, a, 6, () => hex("#d9b277")); }
  solids.push({ x0: -2.75, y0: F - 0.1, z0: 0.1, x1: -1.5, y1: F + 0.28, z1: 1.2 });
  { const x = -3.05, z = halfAt(f, x, rim(x)); for (const d of [-0.5, 0.5]) rod(t, [x + d, rim(x + d) - 0.35, z - 0.06], [x + d, rim(x) + 0.3, z + 0.02], 0.04, C.oakD); t.cylinder("x", x, rim(x) + 0.24, z + 0.02, 0.075, 1.0, 10, C.spar, C.sparD); }
  // the capstan that hauls it, forward of the well; a coil of rope; oilskin-yellow fish baskets by the rail
  t.cylinder("y", 2.45, F + 0.06, 0, 0.26, 0.12, 10, C.oakD); t.cylinder("y", 2.45, F + 0.38, 0, 0.13, 0.52, 10, C.oakL, C.oakD); t.cylinder("y", 2.45, F + 0.68, 0, 0.21, 0.1, 10, C.oakD);
  for (const a of [0.4, 0.4 + Math.PI / 2]) rod(t, [2.45 - Math.cos(a) * 0.62, F + 0.68, -Math.sin(a) * 0.62], [2.45 + Math.cos(a) * 0.62, F + 0.68, Math.sin(a) * 0.62], 0.026, C.spar);
  solids.push({ x0: 2.2, y0: F - 0.1, z0: -0.25, x1: 2.7, y1: F + 0.74, z1: 0.25 });
  t.cylinder("y", 3.6, F + 0.06, 0.5, 0.24, 0.12, 10, C.rope, C.ropeD);
  for (const x of [-0.2, 0.28]) { t.cylinder("y", x, F + 0.15, -1.22, 0.2, 0.3, 9, C.slat, C.net); t.cylinder("y", x, F + 0.29, -1.22, 0.17, 0.05, 9, hex("#b8c6cc")); }
  solids.push({ x0: -0.42, y0: F - 0.1, z0: -1.45, x1: 0.5, y1: F + 0.32, z1: -1.0 });
  // aft: the helmsman's bench, the tiller and the rudder hung deep on the sternpost
  block(-4.4, F, -0.85, -3.8, F + 0.4, 0.85, C.boardB, C.board);
  const sx = hullPt(f, -1, 0.9, 0)[0];
  t.box(sx - 0.62, -0.95, -0.045, sx - 0.02, rim(-f.L) + 0.02, 0.045, C.sparD);
  t.box(sx - 0.3, 1.13, -0.035, -4.55, 1.19, 0.035, C.spar);
  // the bow: a samson post, and the anchor's cathead
  t.box(4.1, F, -0.08, 4.26, F + 0.62, 0.08, C.oakD); t.box(4.12, F + 0.42, -0.24, 4.24, F + 0.5, 0.24, C.oakD);
  for (const sg of [-1, 1]) for (const x of [-2.2, 0, 2.2]) { const R = 0.2, y = rim(x) - 0.5, z = sg * (halfAt(f, x, y + R) + 0.03); tyre(t, x, y, z, sg, R); rod(t, [x, y + R, z + sg * 0.04], [x, rim(x) + 0.01, sg * (halfAt(f, x, rim(x)) + 0.05)], 0.012, C.rope); }
  for (const m of f.masts) solids.push({ x0: m.x - 0.12, y0: F - 0.1, z0: -0.12, x1: m.x + 0.12, y1: F + 3, z1: 0.12 });
  b.holdSlots = [[-1.35, F, -0.95], [-2.45, F, -0.85], [1.25, F, 1.1]];
  b.crew = [{ x: 2.9, y: F, z: -0.6, yaw: 0.9 }, { x: -3.35, y: F, z: -0.7, yaw: -0.6 }];
  b.cathead = [f.L * 0.86, sheerAt(f, 0.86) + 0.05, 0.62];
  // (where the bench, the net and the baskets lie against her side you can stand on them, and stepped from there onto the rail)
  b.stand = (x) => F + (x < -3.3 ? 0.4 : (x > -3.2 && x < -1.0) || (x > -0.9 && x < 1.0) ? 0.32 : 0);
}

// ── the cog ──

function cogFit(t: Tris, f: HullForm, solids: Solid[], b: Built, main: RGB) {
  const D = f.deck!, aft = -3.05, castleY = D + 1.95, fwd = 3.75, foreY = sheerAt(f, 0.8) + 0.85;
  const comp: Solid = { x0: 0.95, y0: f.floor, z0: -0.55, x1: 3.15, y1: D + 1, z1: 0.55 }, grate: Solid = { x0: -2.4, y0: 0, z0: -0.85, x1: -0.45, y1: 0, z1: 0.85 };
  ribs(t, f, -4.6, 4.6, 0.55, f.floor, f.sheer - 0.1);
  // the hold's floor, the deck (open over the companion), the stair
  planks(t, f, f.floor, -4.4, 4.5, [], [C.inside, C.insideD], 0.05);
  planks(t, f, D, -5.15, 5.15, [comp]);
  deckSolids(f, solids, D, -5.2, 5.2, [comp]);
  stairs(t, solids, comp.x0, comp.x1 - 0.2, comp.z0, comp.z1, f.floor, D, 6);
  hatch(t, comp, D, false); hatch(t, grate, D, true); hatchCover(t, solids, comp, D);
  // beams under the deck (seen from the hold) and pillars
  for (let x = -4.4; x < 4.6; x += 1.1) { const w = innerAt(f, x, D - 0.1); if (w > 0.2 && !(x > comp.x0 - 0.1 && x < comp.x1 + 0.1)) t.box(x - 0.08, D - 0.26, -w, x + 0.08, D - 0.1, w, C.insideD); }
  // the aft castle: a platform on posts over the stern, a crenellated rail round it; the helm under it
  const cw = (x: number) => halfAt(f, x, castleY - 0.3) + 0.12;
  for (let x = aft; x > -f.L - 0.45; x -= 0.42) { const w = Math.max(0.6, cw(Math.max(x, -f.L + 0.2))); t.box(x - 0.42, castleY - 0.12, -w, x, castleY, w, (Math.round(x * 10) % 2) ? C.deck : C.deckB); }
  for (const z of [-1.55, 1.55]) t.box(aft - 0.12, D, z - 0.1, aft + 0.08, castleY - 0.1, z + 0.1, C.oakD);
  t.box(aft - 0.14, castleY - 0.32, -cw(aft), aft + 0.1, castleY - 0.1, cw(aft), C.oakD); // its front beam
  crenels(t, aft, -f.L - 0.45, castleY, cw, main);
  solids.push({ x0: -f.L - 0.6, y0: castleY - 0.12, z0: -2.6, x1: aft, y1: castleY, z1: 2.6 });
  for (const z of [-1.55, 1.55]) solids.push({ x0: aft - 0.12, y0: D - 0.1, z0: z - 0.1, x1: aft + 0.08, y1: castleY, z1: z + 0.1 });
  // the forecastle: a smaller platform over the bow, on its own posts
  const fcw = (x: number) => halfAt(f, Math.min(x, f.L - 0.5), foreY - 0.3) + 0.12;
  for (let x = fwd; x < f.L + 0.6; x += 0.4) { const w = Math.max(0.35, fcw(x)); t.box(x, foreY - 0.1, -w, x + 0.4, foreY, w, C.deck); }
  for (const z of [-1.0, 1.0]) t.box(fwd, D, z - 0.09, fwd + 0.16, foreY - 0.1, z + 0.09, C.oakD);
  crenels(t, fwd, f.L + 0.6, foreY, fcw, main, true);
  solids.push({ x0: fwd, y0: foreY - 0.1, z0: -2, x1: f.L + 1, y1: foreY, z1: 2 });
  for (const z of [-1.0, 1.0]) solids.push({ x0: fwd, y0: D - 0.1, z0: z - 0.09, x1: fwd + 0.16, y1: foreY, z1: z + 0.09 });
  bulwark(t, f, aft, fwd, 0.22, C.oakD);
  // the helm under the castle: a bench, the tiller from the sternpost
  t.box(-4.85, D, -0.35, -4.35, D + 0.45, 0.35, C.oakD); solids.push({ x0: -4.85, y0: D - 0.1, z0: -0.35, x1: -4.35, y1: D + 0.45, z1: 0.35 });
  t.box(-f.L - 0.1, D + 0.86, -0.04, -4.0, D + 0.94, 0.04, C.spar);
  // the sternpost rudder
  const s0 = hullPt(f, -1, 0.05, 0), s1 = hullPt(f, -1, 0.85, 0);
  t.quad([s0[0] - 0.05, s0[1], -0.05], [s1[0] - 0.05, s1[1], -0.05], [s1[0] - 0.75, s1[1] - 0.2, -0.05], [s0[0] - 0.9, s0[1], -0.05], C.oakD);
  t.quad([s0[0] - 0.05, s0[1], 0.05], [s1[0] - 0.05, s1[1], 0.05], [s1[0] - 0.75, s1[1] - 0.2, 0.05], [s0[0] - 0.9, s0[1], 0.05], C.oakD);
  // the chart table under the castle (port side), a lantern over it
  chartTable(t, solids, -3.55, D, -1.25, 0.82, 0.62);
  b.chart = { x: -3.55, y: D, z: -0.62, yaw: -Math.PI / 2 }; // (yaw: the way you face, in her frame: −z, the table is to port)
  b.hatch = { x: comp.x0 - 0.4, y: D, z: 0, yaw: 0 }; b.foot = { x: comp.x1 + 0.1, y: f.floor, z: 0, yaw: 0 };
  b.holdSlots = [[-1.2, f.floor, -0.75], [-1.2, f.floor, 0.0], [-1.2, f.floor, 0.75], [-2.0, f.floor, -0.4], [-2.0, f.floor, 0.4], [-2.8, f.floor, 0]].slice(0, 4) as V3[];
  b.deckSlots = [[-1.15, D, -1.45], [-1.15, D, 1.45], [2.55, D, -1.3], [2.55, D, 1.3]].slice(0, 2) as V3[]; // (clear of the gangway port)
  b.crew = [{ x: 0.85, y: D, z: 0.9, yaw: 0.9 }, { x: -2.2, y: D, z: -1.2, yaw: -0.9 }];
  b.cathead = [f.L * 0.86, sheerAt(f, 0.86) + 0.1, 0.9];
  b.stand = (x) => (x < aft ? Math.max(castleY, D) : x > fwd ? foreY : D);
  // the mast's step through the deck (solid)
  const m = f.masts[0]!; solids.push({ x0: m.x - 0.18, y0: f.floor - 0.1, z0: -0.18, x1: m.x + 0.18, y1: D + 3, z1: 0.18 });
}
/** crenellations round a castle's edge (from xa to xb; `open` leaves the aft side open: the forecastle's back) */
function crenels(t: Tris, xa: number, xb: number, y: number, w: (x: number) => number, col: RGB, fore = false) {
  const n = Math.max(3, Math.round(Math.abs(xb - xa) / 0.42)), dir = Math.sign(xb - xa);
  for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
    const a = xa + (dir * Math.abs(xb - xa) * i) / n, c = xa + (dir * Math.abs(xb - xa) * (i + 1)) / n, z = sg * Math.max(fore ? 0.35 : 0.6, w((a + c) / 2));
    const x0 = Math.min(a, c), x1 = Math.max(a, c);
    t.box(x0, y, z - 0.07, x1, y + 0.5, z + 0.07, i % 2 ? C.oakL : col);
    if (i % 2 === 0) t.box(x0 + 0.04, y + 0.5, z - 0.08, x1 - 0.04, y + 0.78, z + 0.08, col);
  }
  // the end across the boat (the stern's, or the forecastle's front)
  const xe = fore ? xb - 0.1 : xb + 0.1, we = Math.max(fore ? 0.35 : 0.6, w(fore ? xb - 0.8 : xb + 0.6));
  t.box(xe - 0.07, y, -we, xe + 0.07, y + 0.6, we, col);
}
function chartTable(t: Tris, solids: Solid[], x: number, y: number, z: number, w: number, d: number) {
  t.box(x - w / 2, y + 0.84, z - d / 2, x + w / 2, y + 0.9, z + d / 2, C.oakD);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) t.box(x + dx * (w / 2 - 0.06) - 0.03, y, z + dz * (d / 2 - 0.06) - 0.03, x + dx * (w / 2 - 0.06) + 0.03, y + 0.84, z + dz * (d / 2 - 0.06) + 0.03, C.sparD);
  t.box(x - w / 2 + 0.06, y + 0.9, z - d / 2 + 0.06, x + w / 2 - 0.06, y + 0.905, z + d / 2 - 0.06, C.chart); // a chart on it
  t.box(x + w / 2 - 0.22, y + 0.907, z - d / 2 + 0.1, x + w / 2 - 0.1, y + 0.98, z - d / 2 + 0.22, C.brass); // the compass box
  rod(t, [x - 0.1, y + 0.91, z], [x + 0.05, y + 0.96, z + 0.12], 0.006, C.brass); rod(t, [x + 0.05, y + 0.96, z + 0.12], [x + 0.18, y + 0.91, z + 0.02], 0.006, C.brass); // dividers
  solids.push({ x0: x - w / 2, y0: y - 0.1, z0: z - d / 2, x1: x + w / 2, y1: y + 0.9, z1: z + d / 2 });
}

// ── the merchant ship: a xebec ──

/** her quarterdeck's front and forecastle's back, and how far the stern gallery runs on past the sternpost */
const XEBEC = { qx: -3.3, fx: 5.2, over: 1.3, panel: 0.52, rail: 0.8, tip: [11.7, 3.72] as [number, number] };
/** the shell's height s (hullPt) at height y over station u */
const sAt = (f: HullForm, u: number, y: number) => clamp((y - bottomAt(f, u)) / (sheerAt(f, u) - bottomAt(f, u)), 0, 1);
/** a bead run along her side (a wale, a moulding): `drop` below the sheer, `h` high, standing `proud` of the planking */
function wale(t: Tris, f: HullForm, drop: number, h: number, proud: number, col: RGB) {
  const n = f.stations, y = (u: number) => sheerAt(f, u) - drop;
  for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
    const u0 = -1 + (2 * i) / n, u1 = u0 + 2 / n;
    const at = (u: number, v: number, o: number): V3 => { const p = hullPt(f, u, sAt(f, u, y(u) + v), sg); return [p[0], p[1], p[2] + sg * o]; };
    const a = at(u0, 0, proud), b = at(u1, 0, proud), c = at(u1, h, proud), d = at(u0, h, proud);
    t.quad(a, b, c, d, col); t.quad(at(u0, 0, -0.01), at(u1, 0, -0.01), b, a, col); t.quad(d, c, at(u1, h, -0.01), at(u0, h, -0.01), col);
  }
}
/** a board across the deck at x with round holes along it (the breast of the quarterdeck and the forecastle) */
function holedBoard(t: Tris, x: number, y: number, h: number, za: number, zb: number, n: number, col: RGB, cap: RGB) {
  const w = (zb - za) / n, K = 8, d = 0.035; // (its cap ends inside the posts and the quarters' pilasters)
  for (let i = 0; i < n; i++) {
    const zc = za + w * (i + 0.5), yc = y + h / 2, r = Math.min(w, h) * 0.29;
    // (the square round the hole, and the hole, taken at the same eight angles: the corners fall on every other one)
    const P = (k: number, o: boolean, sx: number): V3 => {
      const a = (k / K) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s));
      return o ? [x + sx, yc + (s / m) * (h / 2), zc + (c / m) * (w / 2)] : [x + sx, yc + s * r, zc + c * r];
    };
    for (let k = 0; k < K; k++) {
      for (const sx of [-d, d]) t.quad(P(k, true, sx), P(k + 1, true, sx), P(k + 1, false, sx), P(k, false, sx), col);
      t.quad(P(k, false, -d), P(k + 1, false, -d), P(k + 1, false, d), P(k, false, d), cap);
    }
  }
  t.box(x - 0.07, y + h - 0.01, za - 0.012, x + 0.07, y + h + 0.07, zb + 0.012, cap);
}
/** a small bronze-black gun on its carriage, run out through a port (sg: the side) */
function gun(t: Tris, solids: Solid[], f: HullForm, x: number, y: number, D: number, sg: number) {
  const w = halfAt(f, x, y), a = sg * (w + 0.34), b = sg * (w - 0.72);
  t.tube([x, y, b], [x, y + 0.02, a], 0.105, 0.07, 8, C.iron); t.cylinder("z", x, y + 0.02, a, 0.09, 0.07, 8, C.black); t.cylinder("z", x, y, b - sg * 0.05, 0.05, 0.1, 6, C.black);
  const z0 = Math.min(b, sg * (w - 0.22)), z1 = Math.max(b, sg * (w - 0.22));
  for (const e of [-0.13, 0.07]) t.box(x + e, D + 0.07, z0, x + e + 0.06, y + 0.02, z1, C.boardB);
  t.box(x - 0.09, D + 0.1, z0 + 0.03, x + 0.09, D + 0.17, z1 - 0.03, C.board);
  for (const z of [z0 + 0.09, z1 - 0.09]) t.box(x - 0.18, D + 0.005, z - 0.07, x + 0.18, D + 0.13, z + 0.07, C.oakD);
  solids.push({ x0: x - 0.2, y0: D - 0.1, z0, x1: x + 0.2, y1: D + 1.6, z1 }); // (taller than it is: stepping up onto it, you could step on over the rail)
}
/** the ship's launch, stowed on chocks amidships */
function launch(t: Tris, solids: Solid[], x0: number, x1: number, y: number) {
  const n = 8, W = 0.52, xc = (x0 + x1) / 2, H = (x1 - x0) / 2;
  const P = (i: number, v: number, sg: number, inn = 0): V3 => { // v 0 keel, 1 bilge, 2 gunwale
    const u = -1 + (2 * i) / n, p = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 1.9)), up = 0.16 * u * u;
    return [xc + u * (H - (2 - v) * 0.08), y + [0.1, 0.24, 0.56][v]! + up * (v / 2) + (inn && v < 2 ? 0.03 : 0), sg * Math.max(0, W * p * [0.12, 0.8, 1][v]! - inn)];
  };
  for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
    for (const v of [0, 1]) { t.quad(P(i, v, sg), P(i + 1, v, sg), P(i + 1, v + 1, sg), P(i, v + 1, sg), v ? C.white : hex("#7f9a94")); t.quad(P(i, v, sg, 0.03), P(i + 1, v, sg, 0.03), P(i + 1, v + 1, sg, 0.03), P(i, v + 1, sg, 0.03), C.insideD); }
    rod(t, P(i, 2, sg), P(i + 1, 2, sg), 0.028, C.oakD);
  }
  for (let i = 0; i < n; i++) t.quad(P(i, 0, -1), P(i + 1, 0, -1), P(i + 1, 0, 1), P(i, 0, 1), C.insideD);
  for (const u of [-0.5, 0, 0.5]) t.box(xc + u * H - 0.09, y + 0.4, -W * (u ? 0.62 : 0.8), xc + u * H + 0.09, y + 0.44, W * (u ? 0.62 : 0.8), C.board);
  for (const z of [-0.16, 0.16]) t.box(xc - H * 0.6, y + 0.45, z - 0.025, xc + H * 0.62, y + 0.49, z + 0.025, C.spar); // her oars
  for (const u of [-0.55, 0.55]) t.box(xc + u * H - 0.06, y, -0.42, xc + u * H + 0.06, y + 0.2, 0.42, C.oakD); // the chocks
  solids.push({ x0, y0: y - 0.1, z0: -W, x1, y1: y + 0.6, z1: W });
}
/** a gilded rosette lying against her stern, facing aft */
function rosette(t: Tris, x: number, y: number, z: number, r: number) {
  t.cylinder("x", x, y, z, r, 0.06, 10, C.gilt, C.gilt); t.cylinder("x", x - 0.04, y, z, r * 0.72, 0.04, 10, C.giltD, C.giltD); t.cylinder("x", x - 0.07, y, z, r * 0.3, 0.05, 6, C.gilt, C.gilt);
}

function merchantFit(t: Tris, f: HullForm, solids: Solid[], b: Built, main: RGB, trim: RGB) {
  const F = f.floor, D = f.deck!, QD = D + 0.95, FD = D + 0.55, { qx, fx, over, panel, rail, tip } = XEBEC, xs = -f.L, xe = xs - over;
  const comp: Solid = { x0: -2.0, y0: F, z0: 0.35, x1: 0, y1: D + 1, z1: 1.35 };
  // ── the hold's floor, the main deck, the ladder below ──
  ribs(t, f, -6.4, 6.4, 0.58, F, f.sheer - 0.08);
  planks(t, f, F, -6.6, 6.2, [], [C.inside, C.insideD], 0.05, 0.85, 0.32);
  planks(t, f, D, qx, fx, [comp], [C.deck, C.deckB], 0.05, 0.85, 0.25);
  deckSolids(f, solids, D, qx - 0.05, fx + 0.05, [comp]);
  stairs(t, solids, comp.x0, comp.x1 - 0.2, comp.z0, comp.z1, F, D, 6);
  hatch(t, comp, D, false); hatchCover(t, solids, comp, D);
  for (let x = -6.4; x < 6.6; x += 1.2) { const w = innerAt(f, x, D - 0.1); if (w > 0.2 && !(x > comp.x0 - 0.1 && x < comp.x1 + 0.1)) t.box(x - 0.09, D - 0.28, -w, x + 0.09, D - 0.1, w, C.insideD); }
  // ── the long quarterdeck and the low forecastle, solid under; a board pierced with round holes along each ──
  planks(t, f, QD, xs + 0.12, qx - 0.07, [], [C.deck, C.deckB], 0.05, 0.65, 0.25);
  deckSolids(f, solids, QD, xs - 0.1, qx, []);
  solids.push({ x0: xs - 0.1, y0: D - 0.1, z0: -3, x1: qx, y1: QD - 0.1, z1: 3 });
  stairs(t, solids, qx, qx + 0.9, -0.55, 0.55, D, QD, 3);
  planks(t, f, FD, fx + 0.07, f.L - 0.2);
  deckSolids(f, solids, FD, fx, f.L + 0.3, []);
  solids.push({ x0: fx, y0: D - 0.1, z0: -3, x1: f.L + 0.3, y1: FD - 0.1, z1: 3 });
  const lad: [number, number] = [0.42, 1.6]; // (the forecastle's steps go up along the starboard side, clear of the foremast)
  stairs(t, solids, fx, fx - 0.6, lad[0], lad[1], D, FD, 2);
  for (const [x, y] of [[qx, QD], [fx, FD]] as const) { // the bulkhead under each, boarded upright
    const w = innerAt(f, x, D + 0.3), n = 10;
    for (let i = 0; i < n; i++) { const p = -w + (2 * w * i) / n, q = p + (2 * w) / n; t.box(x - 0.05, D, p + 0.004, x + 0.05, y - 0.012, q - 0.004, i % 2 ? C.board : C.boardB); }
    t.box(x - 0.074, y - 0.01, -w, x + 0.074, y + 0.02, w, trim);
  }
  { const w = innerAt(f, qx, QD) + 0.02, g = 0.6; for (const sg of [-1, 1]) {
    holedBoard(t, qx, QD + 0.02, 0.62, sg > 0 ? g : -w, sg > 0 ? w : -g, 3, trim, C.oakL);
    t.box(qx - 0.08, QD, sg * g - 0.07, qx + 0.08, QD + 0.86, sg * g + 0.07, C.oakL); t.ellipsoid(qx, QD + 0.94, sg * g, 0.09, 0.09, 0.09, 0, 6, () => C.gilt);
    solids.push({ x0: qx - 0.15, y0: QD - 0.1, z0: sg > 0 ? g : -3, x1: qx + 0.15, y1: QD + 1.1, z1: sg > 0 ? 3 : -g });
  } }
  { const w = innerAt(f, fx, FD) + 0.02; holedBoard(t, fx, FD + 0.02, 0.56, -w, lad[0] - 0.06, 4, trim, C.oakL);
    solids.push({ x0: fx - 0.15, y0: FD - 0.1, z0: -3, x1: fx + 0.15, y1: FD + 1.1, z1: lad[0] - 0.06 }); } // (both thicker than drawn: end on, a thinner board slips between the points the walker's body is felt at)
  // ── her sides: two black wales, and a row of gun ports with the little oar ports between them ──
  wale(t, f, 1.02, 0.11, 0.035, C.black); wale(t, f, 1.42, 0.09, 0.03, C.black); wale(t, f, 0.6, 0.05, 0.025, C.oakD);
  bulwark(t, f, qx + 0.1, f.L - 1.2, f.rail, C.black);
  const onSide = (x: number, y: number, sg: number, o: number): V3 => [x, y, sg * (halfAt(f, x, y) + o)];
  const hole = (x: number, y: number, a: number, h: number, sg: number) => {
    t.quad(onSide(x - a, y - h, sg, 0.012), onSide(x + a, y - h, sg, 0.012), onSide(x + a, y + h, sg, 0.012), onSide(x - a, y + h, sg, 0.012), C.black);
    t.quad(onSide(x - a, y - h, sg, -f.th - 0.02), onSide(x + a, y - h, sg, -f.th - 0.02), onSide(x + a, y + h, sg, -f.th - 0.02), onSide(x - a, y + h, sg, -f.th - 0.02), C.black);
  };
  const ports = [-2.7, -1.8, -1.0, 1.0, 1.9, 2.8, 3.7, 4.7], guns = [1.9, 2.8, 3.7];
  for (const sg of [-1, 1]) {
    for (const x of ports) {
      const y = sheerAt(f, x / f.L) - 0.33;
      hole(x, y, 0.2, 0.15, sg);
      { const p = onSide(x, y + 0.17, sg, 0.02), l = Math.hypot(1, 0.7); t.obox([x, p[1] + 0.05, p[2] + sg * 0.1], [1, 0, 0], [0, 0.7 / l, sg / l], [0, 1 / l, (-sg * 0.7) / l], [0.21, 0.13, 0.018], main.map((v) => v * 0.8) as unknown as RGB); } // its lid, triced up
      if (guns.includes(x)) gun(t, solids, f, x, y - 0.03, D, sg);
    }
    for (const x of [-2.25, -1.4, 1.45, 2.35, 3.25, 4.2]) hole(x, sheerAt(f, x / f.L) - 0.36, 0.07, 0.07, sg);
  }
  // ── the quarters: black panels with gilded carving, a row of balusters and a rail, running on past the stern ──
  const rim = (x: number) => (x > xs ? sheerAt(f, x / f.L) : sheerAt(f, -1) + (xs - x) * 0.22), ws = halfAt(f, xs + 0.02, sheerAt(f, -1));
  const wide = (x: number) => (x > xs + 0.02 ? halfAt(f, x, rim(x)) : ws + (xs - x) * -0.12);
  const np = 8, px = (i: number) => qx - 0.13 + ((xe - qx + 0.13) * i) / np;
  for (const sg of [-1, 1]) for (let i = 0; i < np; i++) {
    const x0 = px(i), x1 = px(i + 1), xm = (x0 + x1) / 2, z0 = wide(x0) - 0.05, z1 = wide(x1) - 0.05, dz = (z1 - z0) / (x1 - x0);
    const at = (x: number, y: number, o: number): V3 => [x, rim(x) + y, sg * (z0 + (x - x0) * dz + o)];
    for (const o of [-0.03, 0.03]) t.quad(at(x0, 0, o), at(x1, 0, o), at(x1, panel, o), at(x0, panel, o), trim);
    // the carving: a lozenge with a boss in it, a scroll to each side
    const q = (dx: number, dy: number, r: number, s: number, col: RGB, o: number) => t.quad(at(xm + dx - r, panel / 2 + dy, o), at(xm + dx, panel / 2 + dy - s, o), at(xm + dx + r, panel / 2 + dy, o), at(xm + dx, panel / 2 + dy + s, o), col);
    q(0, 0, 0.19, 0.17, C.gilt, 0.036); q(0, 0, 0.09, 0.08, trim, 0.041);
    for (const e of [-1, 1]) { q(e * 0.24, 0.05, 0.075, 0.05, C.giltD, 0.036); q(e * 0.27, -0.09, 0.06, 0.04, C.gilt, 0.037); }
    rod(t, at(x0, panel + 0.02, 0), at(x1, panel + 0.02, 0), 0.045, C.oakL); rod(t, at(x0, rail, 0), at(x1, rail, 0), 0.05, C.oakL); rod(t, at(x0, 0.01, 0.01), at(x1, 0.01, 0.01), 0.05, C.oakL);
    rod(t, at(x0, 0, 0.01), at(x0, rail + 0.03, 0.01), 0.06, C.oakL); // the pilaster
    for (let k = 1; k < 5; k++) { const x = x0 + ((x1 - x0) * k) / 5; rod(t, at(x, panel, 0), at(x, rail, 0), 0.022, C.oakL); }
  }
  // the gallery over the stern: a grating between the quarters, the counter sloping up under it, the carved taffrail
  { const y0 = rim(xs) + 0.02, y1 = rim(xe) + 0.02, w0 = ws - 0.06, w1 = wide(xe) - 0.06;
    for (let i = 0; i <= 8; i++) { const k = i / 8, x = xs - 0.03 + (xe - xs + 0.05) * k, w = w0 + (w1 - w0) * k, y = y0 + (y1 - y0) * k; t.box(x - 0.035, y, -w, x + 0.035, y + 0.05, w, C.deckB); }
    for (let i = -4; i <= 4; i++) rod(t, [xs, y0 + 0.06, (i / 4.4) * w0], [xe, y1 + 0.06, (i / 4.4) * w1], 0.03, C.deck);
    const u0: V3 = [xs, rim(xs) - 0.3, ws - 0.05], u1: V3 = [xe, rim(xe) - 0.03, wide(xe) - 0.02];
    t.quad([u0[0], u0[1], -u0[2]], [u0[0], u0[1], u0[2]], u1, [u1[0], u1[1], -u1[2]], main);
    for (const sg of [-1, 1]) t.tri([u0[0], u0[1], sg * u0[2]], [u1[0], u1[1], sg * u1[2]], [xs, rim(xs), sg * (ws - 0.03)], main);
    // the taffrail: an arched black board, a gilded shell in the middle and scrolls to each side
    const W = wide(xe) + 0.02, n = 8, top = (z: number) => rim(xe) + 0.72 + 0.34 * (1 - (z / W) ** 2), foot = rim(xe) - 0.05;
    for (let i = 0; i < n; i++) { const p = -W + (2 * W * i) / n, q = p + (2 * W) / n;
      for (const o of [0, -0.07]) t.quad([xe + o, foot, p], [xe + o, foot, q], [xe + o, top(q), q], [xe + o, top(p), p], trim);
      rod(t, [xe - 0.035, top(p), p], [xe - 0.035, top(q), q], 0.06, C.oakL); }
    t.ellipsoid(xe - 0.08, foot + 0.6, 0, 0.09, 0.3, 0.27, 0, 8, () => C.gilt);
    for (const sg of [-1, 1]) {
      const V = 5, S = (k: number): V3 => { const q = k / V; return [xe - 0.1, foot + 0.4 + 0.3 * Math.sin(Math.PI * q ** 0.8) - 0.06 * q, sg * (0.24 + (W - 0.44) * q)]; };
      for (let k = 0; k < V; k++) rod(t, S(k), S(k + 1), 0.05 - k * 0.004, C.gilt);
      t.ellipsoid(xe - 0.09, foot + 0.34, sg * (W - 0.2), 0.05, 0.13, 0.13, 0, 6, () => C.giltD);
    }
    // the black band across the stern under the counter, a rosette each side of the rudder
    const yb = rim(xs) - 0.62, zb = halfAt(f, xs + 0.1, yb) - 0.02;
    t.box(xs - 0.045, yb - 0.2, -zb, xs - 0.012, yb + 0.28, zb, trim); t.box(xs - 0.07, yb - 0.25, -zb - 0.03, xs - 0.008, yb - 0.19, zb + 0.03, C.oakL); t.box(xs - 0.07, yb + 0.27, -zb - 0.03, xs - 0.008, yb + 0.33, zb + 0.03, C.oakL);
    for (const sg of [-1, 1]) rosette(t, xs - 0.05, yb + 0.04, sg * zb * 0.56, 0.2);
  }
  // the raking sternpost and the rudder hung on it, iron straps across, its head up through the counter to the long tiller
  { const lo = hullPt(f, -1, 0, 0), hi: V3 = [xs, rim(xs) - 0.3, 0];
    for (let k = 0; k < 5; k++) { const a = hullPt(f, -1, k / 5.6, 0), c = hullPt(f, -1, (k + 1) / 5.6, 0); rod(t, [a[0], a[1], 0], [c[0], c[1], 0], 0.12, main); }
    const post = (k: number): V3 => { const s = k * sAt(f, -1, hi[1]), p = hullPt(f, -1, s, 0); return [p[0] - 0.13, p[1], 0]; }, wd = (k: number) => 0.62 - 0.4 * k;
    for (let k = 0; k < 5; k++) { const a = post(k / 5), c = post((k + 1) / 5), wa = wd(k / 5), wc = wd((k + 1) / 5);
      for (const z of [-0.07, 0.07]) t.quad([a[0], a[1], z], [c[0], c[1], z], [c[0] - wc, c[1], z], [a[0] - wa, a[1], z], C.board);
      t.quad([a[0] - wa, a[1], -0.07], [c[0] - wc, c[1], -0.07], [c[0] - wc, c[1], 0.07], [a[0] - wa, a[1], 0.07], C.boardB);
      if (k) rod(t, [a[0] + 0.3, a[1], 0], [a[0] - wa * 0.8, a[1] - 0.03, 0], 0.085, C.iron); }
    t.quad([lo[0] - 0.13, lo[1], -0.07], [lo[0] - 0.13, lo[1], 0.07], [lo[0] - 0.13 - wd(0), lo[1], 0.07], [lo[0] - 0.13 - wd(0), lo[1], -0.07], C.boardB);
    t.box(xs - 0.42, hi[1] - 0.05, -0.095, xs - 0.18, QD + 0.95, 0.09, C.oakL);
    const y = QD + 0.62, line: V3[] = [[xs - 0.35, y + 0.2, 0], [xs + 0.5, y + 0.36, 0], [xs + 1.4, y + 0.24, 0], [-6.4, y, 0]];
    for (let k = 0; k < 3; k++) t.tube(line[k]!, line[k + 1]!, 0.075 - k * 0.012, 0.063 - k * 0.012, 6, C.sparD);
  }
  // the helmsman's bench, to starboard of the tiller; a grating let into the quarterdeck
  t.box(-7.2, QD, 0.16, -6.7, QD + 0.45, 0.72, C.oakD); solids.push({ x0: -7.2, y0: QD - 0.1, z0: 0.16, x1: -6.7, y1: QD + 0.45, z1: 0.72 });
  hatch(t, { x0: -4.6, y0: 0, z0: -0.4, x1: -3.8, y1: 0, z1: 0.4 }, QD, true);
  // ── the launch amidships; the bitts before the foremast's foot ──
  launch(t, solids, 1.6, 4.0, D);
  for (const z of [-0.42, 0.42]) t.box(6.35, FD, z - 0.08, 6.51, FD + 0.62, z + 0.08, C.oakD);
  t.box(6.3, FD + 0.36, -0.62, 6.54, FD + 0.48, 0.62, C.oakL); solids.push({ x0: 6.3, y0: FD - 0.1, z0: -0.62, x1: 6.54, y1: FD + 1.1, z1: 0.62 });
  // ── the beak: a knee sweeping out from the stem, rails from each bow meeting over it, bars across, the head at its tip ──
  { const hx = 7.75, w0 = halfAt(f, hx, sheerAt(f, hx / f.L)), y0 = sheerAt(f, hx / f.L) + 0.12, n = 9;
    const P = (k: number, sg: number, dy = 0): V3 => [hx + (tip[0] - hx) * k, y0 + (tip[1] - y0) * (0.55 * k + 0.45 * k * k) + dy, sg * (w0 * (1 - k) ** 0.9 + 0.08)];
    for (const sg of [-1, 1]) for (let i = 0; i < 6; i++) { rod(t, P(i / 6, sg), P((i + 1) / 6, sg), 0.06, trim); if (i > 0) rod(t, P(i / 6, sg, -0.3 * (1 - i / 6)), P((i + 1) / 6, sg, -0.3 * (1 - (i + 1) / 6)), 0.045, C.oakL); }
    for (let i = 2; i < n; i++) { const a = P(i / n, 1, -0.02); rod(t, [a[0], a[1], -a[2]], a, 0.04, C.oakL); }
    const s0 = hullPt(f, 1, 0.55, 0), s1 = hullPt(f, 1, 0.98, 0), m = 6, up = (k: number): V3 => [s1[0] + (tip[0] - s1[0]) * k, s1[1] + (tip[1] - 0.05 - s1[1]) * (0.4 * k + 0.6 * k * k), 0], dn = (k: number): V3 => [s0[0] + (tip[0] - s0[0]) * k, s0[1] + (tip[1] - 0.16 - s0[1]) * k ** 0.8, 0];
    for (let i = 0; i < m; i++) { const a = up(i / m), b2 = up((i + 1) / m), c = dn((i + 1) / m), d = dn(i / m);
      for (const z of [-0.07, 0.07]) t.quad([a[0], a[1], z], [b2[0], b2[1], z], [c[0], c[1], z], [d[0], d[1], z], main);
      t.quad([d[0], d[1], -0.07], [c[0], c[1], -0.07], [c[0], c[1], 0.07], [d[0], d[1], 0.07], C.black); t.quad([a[0], a[1], -0.07], [b2[0], b2[1], -0.07], [b2[0], b2[1], 0.07], [a[0], a[1], 0.07], C.oakL); }
  }
  // ── below: the galley stove forward with its chimney up through the deck, a pot on it; a stack of firewood ──
  const gx = 4.5, gz = -0.6;
  t.box(gx - 0.4, F, gz - 0.4, gx + 0.4, F + 0.8, gz + 0.4, C.stove);
  t.box(gx - 0.42, F + 0.78, gz - 0.42, gx + 0.42, F + 0.84, gz + 0.42, C.iron);
  t.box(gx - 0.3, F + 0.2, gz + 0.401, gx + 0.05, F + 0.45, gz + 0.41, C.fire);
  t.cylinder("y", gx + 0.1, F + 0.95, gz - 0.05, 0.16, 0.22, 8, C.iron);
  t.cylinder("y", gx - 0.2, (F + 0.84 + D + 1.05) / 2, gz - 0.2, 0.07, D + 1.05 - F - 0.84, 6, C.iron); t.cylinder("y", gx - 0.2, D + 1.08, gz - 0.2, 0.11, 0.07, 6, C.iron);
  t.box(gx - 0.42, D + 0.004, gz - 0.42, gx + 0.02, D + 0.3, gz + 0.02, C.boardB); // (a boarded casing round it on deck)
  solids.push({ x0: gx - 0.42, y0: D - 0.1, z0: gz - 0.42, x1: gx + 0.02, y1: D + 1.6, z1: gz + 0.02 });
  for (let i = 0; i < 3; i++) t.cylinder("z", gx - 0.1, F + 0.08 + i * 0.13, gz + 1.05, 0.06, 0.6, 6, C.oakD);
  solids.push({ x0: gx - 0.42, y0: F - 0.1, z0: gz - 0.42, x1: gx + 0.42, y1: F + 0.84, z1: gz + 0.42 });
  b.galley = { x: gx, y: F + 0.84, z: gz, yaw: 0 }; // (the stove's top)
  // aft below: two pairs of bunks along the sides and the chart table between them
  for (const sg of [-1, 1]) {
    const x0 = -6.2, x1 = -4.35, wIn = innerAt(f, x0, F + 0.35), z0 = sg * (wIn - 0.77), z1 = sg * wIn;
    const za = Math.min(z0, z1), zb = Math.max(z0, z1);
    for (const [y, top] of [[F + 0.3, F + 0.45], [F + 0.98, F + 1.08]] as const) {
      t.box(x0, y, za, x1, top, zb, C.oakD); t.box(x0 + 0.05, top, za + 0.05, x1 - 0.05, top + 0.1, zb - 0.05, C.mattress);
      t.box(x0 + 0.45, top + 0.1, za + 0.06, x1 - 0.06, top + 0.14, zb - 0.06, sg < 0 ? C.blanket : C.blanket2);
      t.box(x0 + 0.08, top + 0.1, za + 0.15, x0 + 0.4, top + 0.18, zb - 0.15, C.white); // the pillow
      solids.push({ x0, y0: y - 0.4, z0: za, x1, y1: top + 0.1, z1: zb });
    }
    for (const x of [x0 - 0.004, x1 - 0.046]) t.box(x, F, sg > 0 ? za - 0.004 : zb - 0.05, x + 0.05, F + 1.2, sg > 0 ? za + 0.05 : zb + 0.004, C.sparD);
    b.bunks.push({ x: (x0 + x1) / 2, y: F + 0.55, z: (za + zb) / 2, yaw: 0, head: -1 });
  }
  chartTable(t, solids, -3.6, F, -0.15, 1.0, 0.7);
  b.chart = { x: -2.9, y: F, z: -0.15, yaw: Math.PI }; // (standing forward of it, facing aft)
  b.hatch = { x: comp.x0 - 0.4, y: D, z: (comp.z0 + comp.z1) / 2, yaw: 0 }; b.foot = { x: comp.x1 + 0.1, y: F, z: (comp.z0 + comp.z1) / 2, yaw: 0 };
  // cargo: in the hold between the ladder and the galley (3 along, 2 across, 2 high), on deck along the sides
  for (let h = 0; h < 2; h++) for (const x of [1.5, 2.3, 3.1]) for (const z of [-0.65, 0.65]) b.holdSlots.push([x, F + h * 0.6, z]);
  b.deckSlots = [[-1.2, D, -1.45], [-1.9, D, -1.45], [-2.6, D, -1.4], [1.0, D, 1.4]];
  b.crew = [{ x: 1.15, y: D, z: -0.95, yaw: 0.9 }, { x: -1.3, y: D, z: -0.6, yaw: -0.9 }];
  b.cathead = [f.L * 0.84, sheerAt(f, 0.84) + 0.1, 1.3];
  b.stand = (x) => (x < qx + 0.1 ? QD : x > fx - 0.8 ? FD : D); // (the steps up to the forecastle run by her side: the rail there is out of reach from them too)
  for (const m of f.masts) solids.push({ x0: m.x - 0.2, y0: F - 0.1, z0: -0.2, x1: m.x + 0.2, y1: D + 3, z1: 0.2 });
}
/** her three pole masts, the fore one raking far forward, each with a black block at its head, shrouds set up with
 * tackles to the rail (no ratlines: her people went up the yards), and the bowsprit over the beak */
function merchantRig(t: Tris, f: HullForm) {
  const { tip, qx, rail } = XEBEC;
  f.masts.forEach((m, i) => {
    const r = i ? 0.19 : 0.12, l = m.lean ?? 0, at = (y: number): V3 => { const k = (y - f.deck!) / (m.top - f.deck!); return [m.x + l * k, y, 0]; }, hd = i ? 1.0 : 0.6;
    t.tube(at(f.floor), at(m.top - hd), r, r * 0.72, 8, C.spar);
    t.tube(at(m.top - hd - 0.04), at(m.top), r * 0.92, r * 0.8, 6, C.black);
    t.cylinder("y", ...at(m.top + 0.05), r * 0.6, 0.1, 6, C.gilt);
    const n = i ? 4 : 2;
    for (const sg of [-1, 1]) for (let k = 0; k < n; k++) {
      const x = m.x + 0.25 - k * 0.62, y = sheerAt(f, x / f.L), lo: V3 = [x, x < qx ? y + rail + 0.03 : y + f.rail, sg * halfAt(f, x, y)], hi = at(m.top - hd - 0.1);
      const e = (q: number): V3 => [lo[0] + (hi[0] - lo[0]) * q, lo[1] + (hi[1] - lo[1]) * q, lo[2] * (1 - q)];
      rod(t, lo, hi, 0.014, C.ropeD);
      for (const q of [0.09, 0.22]) { const p = e(q); t.box(p[0] - 0.05, p[1] - 0.1, p[2] - 0.05, p[0] + 0.05, p[1] + 0.1, p[2] + 0.05, C.block); } // the tackle's two blocks
    }
  });
  const fore = f.masts[1]!, a: V3 = [fore.x + 0.95, f.deck! + 1.15, 0], b: V3 = [13.0, 4.85, 0];
  t.tube(a, b, 0.13, 0.06, 6, C.spar);
  for (const x of [8.35, 9.6]) { const k = (x - a[0]) / (b[0] - a[0]), y = a[1] + (b[1] - a[1]) * k; t.box(x - 0.09, y - 0.16, -0.15, x + 0.09, y + 0.15, 0.15, C.rope); } // the gammoning
  rod(t, [12.7, 4.72, 0], [fore.x + (fore.lean ?? 0), fore.top - 0.6, 0], 0.014, C.ropeD);
  rod(t, [12.7, 4.7, 0], [tip[0], tip[1], 0], 0.012, C.ropeD);
}

// ── rig: masts, shrouds, stays, the bowsprit ──

function mastsAndStays(t: Tris, f: HullForm) {
  if (!f.masts.length) return;
  if (f.id === "smack") { smackRig(t, f); return; }
  if (f.id === "merchant") { merchantRig(t, f); return; }
  const base = f.deck ?? f.floor, r = f.own ? f.own.mast : f.id === "jol" ? 0.06 : f.id === "ferry" ? 0.075 : f.id === "lugger" ? 0.1 : 0.17;
  for (const [i, m] of f.masts.entries()) {
    t.cylinder("y", m.x, (base + m.top) / 2, 0, r, m.top - base, 8, C.spar, C.sparD);
    if (f.id === "cog") { const ty = m.top - 1.0; t.cylinder("y", m.x, ty, 0, 0.55, 0.7, 10, C.oakD); } // the cog's round top
    // shrouds from the mast to the sides (ratlines on the big ships), a stay forward
    const small = !!f.own || f.id === "jol" || f.id === "ferry" || f.id === "lugger", n = small ? 1 : 3;
    for (const sg of [-1, 1]) for (let k = 0; k < n; k++) {
      const x = m.x - 0.3 - k * 0.45, w = halfAt(f, x, sheerAt(f, x / f.L)) + 0.04, y0 = sheerAt(f, x / f.L) + f.rail;
      const top: V3 = [m.x, m.top - 0.4, 0];
      rod(t, top, [x, y0, sg * w], small ? 0.006 : 0.014, C.ropeD);
      if (!small && k === 1) for (let q = 1; q < 9; q++) { // ratlines
        const a = q / 10, b2 = (q + 0.2) / 10;
        const pA: V3 = [x + (top[0] - x) * a, y0 + (top[1] - y0) * a, sg * w * (1 - a)], prev: V3 = [x + 0.45 + (top[0] - x - 0.45) * b2, y0 + (top[1] - y0) * b2, sg * w * (1 - b2)];
        rod(t, pA, prev, 0.008, C.ropeD);
      }
    }
    // the forestay: to the stem head (or the bowsprit, or the mast ahead)
    const ahead = f.masts[i - 1];
    const to: V3 = ahead ? [ahead.x, ahead.top * 0.6, 0] : [hullPt(f, 1, 1, 0)[0], sheerAt(f, 1) + 0.15, 0];
    rod(t, [m.x, m.top - 0.6, 0], to, f.id === "jol" ? 0.006 : 0.016, C.ropeD);
  }
}

// ── the look: figurehead, eyes, pennant, bunting, lanterns, a name board ──

function dress(t: Tris, f: HullForm, look: Look, main: RGB) {
  const head = hullPt(f, 1, 1, 0), k = f.own ? f.own.carve : f.id === "rowboat" ? 0.45 : f.id === "jol" ? 0.55 : f.id === "smack" ? 0.75 : f.id === "lugger" ? 0.95 : f.id === "cog" ? 1.0 : 1.2;
  const fig = look.figure ?? "none";
  if (f.own?.head && !look.figure) f.own.head(t, f);
  if (f.id === "merchant" && !look.figure) beast(t, XEBEC.tip[0], XEBEC.tip[1]);
  if (fig !== "none") figurehead(t, fig, f.id === "merchant" ? [XEBEC.tip[0] + 0.05, XEBEC.tip[1] - 0.1, 0] : [head[0] + 0.08 * k, head[1] - 0.15 * k, 0], k);
  if (look.eyes ?? f.id === "lugger") for (const sg of [-1, 1]) { // the oculus: a painted eye each side of the bow (the junk plate)
    const u = 0.86, s = f.id === "rowboat" ? 0.72 : 0.78, p = hullPt(f, u, s, sg), r = 0.11 * k * 1.4;
    // (the bow's side runs in along x: the disc lies in the plane of x and y, set out from the planking)
    const q2 = hullPt(f, u - 0.04, s, sg), sl = (p[2] - q2[2]) / Math.max(1e-3, p[0] - q2[0]);
    const disc = (rad: number, col: RGB, off: number, sx = 1.6) => {
      for (let a = 0; a < 12; a++) {
        const a0 = (a / 12) * Math.PI * 2, a1 = ((a + 1) / 12) * Math.PI * 2;
        const P = (q: number): V3 => { const dx = Math.cos(q) * rad * sx; return [p[0] + dx, p[1] + Math.sin(q) * rad, p[2] + dx * sl + sg * off]; };
        t.tri([p[0], p[1], p[2] + sg * off], P(a0), P(a1), col);
      }
    };
    disc(r, C.white, 0.02); disc(r * 0.55, C.black, 0.026, 1); disc(r * 0.2, C.white, 0.03, 1);
  }
  if (look.name && f.id !== "rowboat") { // a name board across the stern (or the quarter) in gold on black
    const p = hullPt(f, -1, 0.92, 0), w = Math.min(1.2, halfAt(f, p[0] + 0.3, p[1]) * 0.7) * (f.transom ? 1 : 0.6);
    t.box(p[0] - 0.05 + (f.transom ? 0 : 0.3), p[1] - 0.09, -w, p[0] - 0.02 + (f.transom ? 0 : 0.3), p[1] + 0.09, w, C.black);
    for (let i = 0; i < Math.min(10, look.name.length); i++) { const z = -w + 0.08 + ((2 * w - 0.16) * (i + 0.5)) / Math.min(10, look.name.length); t.box(p[0] - 0.06 + (f.transom ? 0 : 0.3), p[1] - 0.05, z - 0.03, p[0] - 0.05 + (f.transom ? 0 : 0.3), p[1] + 0.05, z + 0.03, C.gold); }
  }
  if (look.lanterns) { // a lantern on a bracket at each quarter and on the bow (lit at night with the rest: nightlife)
    const q = hullPt(f, -0.82, 1, 1), y = q[1] + (f.id === "merchant" ? XEBEC.rail : f.rail) + 0.35, lp: V3[] = [[q[0], y, q[2]], [q[0], y, -q[2]]];
    for (const p of lp) { t.box(p[0] - 0.07, p[1] - 0.12, p[2] - 0.07, p[0] + 0.07, p[1] + 0.12, p[2] + 0.07, hex("#ffd27a")); t.box(p[0] - 0.09, p[1] + 0.12, p[2] - 0.09, p[0] + 0.09, p[1] + 0.16, p[2] + 0.09, C.iron); rod(t, [p[0], p[1] - 0.12, p[2]], [p[0], p[1] - 0.4, p[2]], 0.015, C.iron); }
  }
  void main;
}
/** the xebec's own head at the tip of her beak: a carved beast, its jaws open, ears back and a ruff behind them */
function beast(t: Tris, x: number, y: number) {
  const G = C.gilt, k = 1.25, at = (dx: number, dy: number, z: number): V3 => [x + (dx - dy * 0.3) * k, y + (dy + dx * 0.3) * k, z * k]; // (looking a little up, along the beak)
  rod(t, at(-0.2, -0.04, 0), at(0.14, 0, 0), 0.11 * k, C.giltD);
  t.ellipsoid(...at(0.2, 0.04, 0), 0.17 * k, 0.16 * k, 0.14 * k, 0, 8, () => G);
  t.tube(at(0.26, 0.06, 0), at(0.56, 0.05, 0), 0.105 * k, 0.06 * k, 6, G); t.ellipsoid(...at(0.55, 0.075, 0), 0.05 * k, 0.045 * k, 0.05 * k, 0, 6, () => C.giltD); // the muzzle and the nose
  t.tube(at(0.22, -0.07, 0), at(0.47, -0.13, 0), 0.075 * k, 0.04 * k, 6, C.giltD); // the lower jaw
  rod(t, at(0.3, -0.035, 0), at(0.45, -0.055, 0), 0.03 * k, C.red); // the tongue
  for (const sg of [-1, 1]) {
    t.ellipsoid(...at(0.31, 0.12, sg * 0.085), 0.03 * k, 0.03 * k, 0.025 * k, 0, 6, () => C.black);
    rod(t, at(0.18, 0.13, sg * 0.09), at(0.0, 0.29, sg * 0.15), 0.035 * k, G);
    for (const [a, c] of [[-0.02, 0.1], [-0.08, -0.03], [-0.03, -0.15]] as const) rod(t, at(0.1, c * 0.7, sg * 0.1), at(a - 0.08, c * 1.3, sg * 0.21), 0.032 * k, C.giltD);
  }
}
/** a carved figure at the stem head: a dragon (the junk and the longships), a lion (the ship plates), a swan, a maiden */
function figurehead(t: Tris, kind: FigureId, at: V3, k: number) {
  const [x, y] = at, G = C.gold, R2 = hex("#b8432f"), Wd = hex("#e8e1d0");
  if (kind === "dragon") {
    rod(t, [x - 0.1 * k, y - 0.15 * k, 0], [x + 0.25 * k, y + 0.35 * k, 0], 0.07 * k, hex("#3b7d5c"));
    t.box(x + 0.15 * k, y + 0.3 * k, -0.08 * k, x + 0.5 * k, y + 0.45 * k, 0.08 * k, hex("#3b7d5c")); // the head
    t.box(x + 0.4 * k, y + 0.26 * k, -0.06 * k, x + 0.55 * k, y + 0.32 * k, 0.06 * k, R2); // the open jaw
    for (const sg of [-1, 1]) { t.box(x + 0.3 * k, y + 0.4 * k, sg * 0.085 * k - 0.02 * k, x + 0.36 * k, y + 0.44 * k, sg * 0.085 * k + 0.02 * k, G); rod(t, [x + 0.2 * k, y + 0.45 * k, sg * 0.05 * k], [x + 0.05 * k, y + 0.62 * k, sg * 0.09 * k], 0.02 * k, G); }
  } else if (kind === "lion") {
    rod(t, [x - 0.2 * k, y - 0.3 * k, 0], [x + 0.15 * k, y + 0.1 * k, 0], 0.09 * k, G);
    t.ellipsoid(x + 0.2 * k, y + 0.2 * k, 0, 0.17 * k, 0.17 * k, 0.15 * k, 0, 8, () => hex("#c88a2a"));
    t.box(x + 0.3 * k, y + 0.12 * k, -0.06 * k, x + 0.42 * k, y + 0.24 * k, 0.06 * k, G);
    for (const sg of [-1, 1]) t.box(x + 0.36 * k, y + 0.25 * k, sg * 0.05 * k - 0.012 * k, x + 0.39 * k, y + 0.28 * k, sg * 0.05 * k + 0.012 * k, C.black);
  } else if (kind === "swan") {
    rod(t, [x - 0.05 * k, y - 0.1 * k, 0], [x + 0.2 * k, y + 0.2 * k, 0], 0.06 * k, Wd);
    rod(t, [x + 0.2 * k, y + 0.2 * k, 0], [x + 0.18 * k, y + 0.5 * k, 0], 0.045 * k, Wd);
    t.box(x + 0.15 * k, y + 0.48 * k, -0.04 * k, x + 0.3 * k, y + 0.56 * k, 0.04 * k, Wd);
    t.box(x + 0.3 * k, y + 0.5 * k, -0.02 * k, x + 0.38 * k, y + 0.53 * k, 0.02 * k, hex("#e07a2a"));
  } else { // a maiden: a blue gown, folded arms, golden hair
    rod(t, [x - 0.15 * k, y - 0.35 * k, 0], [x + 0.1 * k, y + 0.05 * k, 0], 0.1 * k, hex("#2f6fa8"));
    t.ellipsoid(x + 0.14 * k, y + 0.12 * k, 0, 0.09 * k, 0.1 * k, 0.1 * k, 0, 8, () => hex("#e8c3a0"));
    t.ellipsoid(x + 0.1 * k, y + 0.16 * k, 0, 0.1 * k, 0.1 * k, 0.11 * k, 0, 8, (lat) => (lat < 0.6 ? G : hex("#e8c3a0")));
  }
}

// ── sail emblems: 8x8 pictures painted on a sail's cloth ──

const EMB: Record<Exclude<EmblemId, "none">, string[]> = {
  lions: ["........", ".##..##.", "#####.##", ".######.", "..####..", ".##..##.", ".#....#.", "........"],
  sun: ["...##...", ".#.##.#.", "..####..", "########", "########", "..####..", ".#.##.#.", "...##..."],
  fish: ["........", "..###...", ".#####.#", "########", ".#####.#", "..###...", "........", "........"],
  star: ["...##...", "...##...", "########", ".######.", "..####..", ".##..##.", "##....##", "........"],
  rose: ["...##...", "...##...", "..#..#..", "###..###", "###..###", "..#..#..", "...##...", "...##..."],
};
/** is cell (i across, j down, of n x m) of a sail part of its emblem? */
export function emblemAt(id: EmblemId | undefined, i: number, j: number, n: number, m: number) {
  if (!id || id === "none") return false;
  const g = EMB[id], gi = Math.floor(((i + 0.5) / n) * 12) - 2, gj = Math.floor(((j + 0.5) / m) * 12) - 2;
  return gi >= 0 && gi < 8 && gj >= 0 && gj < 8 && g[gj]![gi] === "#";
}
export const SAILS: Record<SailCloth, [RGB, RGB]> = {
  slate: [hex("#84918f"), hex("#768583")], linen: [hex("#efe6d2"), hex("#e4d9c0")], white: [hex("#f6f3ea"), hex("#ece8dc")], tan: [hex("#c9955e"), hex("#bb874f")],
  ochre: [hex("#c86a3a"), hex("#b85f32")], stripes: [hex("#efe2c4"), hex("#b8432f")], blue: [hex("#7fa7c9"), hex("#f1ece0")],
};
export const EMBLEM_RGB = hex("#b8432f"), EMBLEM_ON_DARK = hex("#f3e7c6");
