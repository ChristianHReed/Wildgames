/**
 * The player character: an islander in a Breton-striped linen shirt, terracotta trousers rolled to the calf, leather
 * sandals, a red neckerchief and a straw hat, made the way the tools are (tools.ts `Carver`): every body part is
 * painted into voxel cells (2 cm for the body, 1 cm for the head and hands, where the face and fists need it),
 * merged into boxes and meshed by the engine once. Each frame the parts are posed on a small skeleton and placed.
 *
 * Skeleton (metres, the character's own space: y up, facing −z, right hand +x, feet on y = 0, the origin between
 * the feet, where the walker stands): hips at 0.95 → chest (waist 1.0) → head (neck 1.47); shoulders ±0.19 at 1.40,
 * upper arm 0.29, forearm to the grip 0.285; hips ±0.09 at 0.90, thigh 0.42, shin to the sole 0.48. Every part
 * hangs from its joint; a joint turns by (x, y, z) = pitch (+ swings a hanging limb forward), yaw (+ turns left),
 * roll (+ swings a hanging limb toward +x). Arms and legs can also reach for a point instead (two-bone IK): oar
 * handles, a tiller, handlebars, pedals, a fishing rod's grip.
 *
 * Actions (`AvatarState.act`): stand, walk/run, air (jumping, falling), swim (breaststroke; treading water when
 * still), row (sitting, pushing the oars facing the bow, the Mediterranean way), helm (sitting, a hand on the
 * tiller and one on the sheet), fish (rod in hand, standing or sitting), cook (stir the pot, turn the hand mill,
 * tend the oven), push (leaning on the boat's stern), ride (bike). A tool swing (axe, pick, scythe, sword, place,
 * bow) plays on the arms over whatever the legs do. The pose eases toward each frame's target, so actions blend.
 */
import { Carver, heldModel, bowTips, arrowModel, IMPACT, type ToolKind } from "./tools";
import { Tris } from "./farm-scene";
import { COZY, chunky } from "./style";

type V3 = [number, number, number];
type RGB = readonly [number, number, number];
/** a 3x3 rotation, column-major: [X axis, Y axis, Z axis] */
type M3 = number[];
/** where the character's own space goes in the world: rotation (column-major 3x3) and origin */
export type Affine = { m: M3; t: V3 };

export type AvatarAct = "stand" | "walk" | "air" | "swim" | "row" | "helm" | "fish" | "cook" | "push" | "ride" | "sit" | "sleep" | "dance";
export type AvatarState = {
  act: AvatarAct;
  /** placement: the walker's feet and heading (yaw, the walker's convention), or a whole frame (in a boat) */
  x: number; y: number; z: number; yaw: number;
  frame?: Affine;
  /** ground (or swimming) speed in m/s, running, vertical speed, the camera's pitch (the head follows it) */
  speed?: number; run?: boolean; vy?: number; look?: number;
  /** sitting: the seat's height in the character's space (rowing, sailing, fishing from a boat, on a bench) */
  seatY?: number;
  /** rowing: the oarlocks (character space, the right one; the left is its mirror), the stroke (0..1 a cycle) and
   * whether the blades bite (pulling) */
  oars?: { lock: V3; phase: number; pull: number };
  /** sailing: the tiller's end (character space) */
  tiller?: V3;
  /** fishing: the line's state (fishing.ts) and seconds in it */
  fish?: { state: string; t: number };
  /** cooking: what at, and how far in front the station is (m) */
  cook?: { at: "pot" | "oven" | "quern" | "press"; d: number };
  /** carrying something in both arms (a crate, a barrel, a jar): where the hands hold it (character space, the
   * right hand; the left is its mirror). Walking and standing only */
  carry?: { x: number; y: number; z: number };
  /** riding the bike: crank angle and steering (bike.ts) */
  bike?: { crank: number; steer: number };
  /** the tool in hand: its kind, how far into a swing (0 = at rest), the bow's draw, the block's colour, and
   * whether it is shown at rest (axe, scythe, sword and bow are carried; the pick and a block only while used) */
  tool?: { kind: ToolKind; t: number; draw: number; nocked: boolean; rgb: RGB; carry: boolean };
  /** what the weather has them wearing over the striped shirt (game/weather.ts) */
  outfit?: Outfit;
};
/** a navy knitted fisherman's jumper (cold), or yellow oilskins and a sou'wester (rain: worn over the jumper) */
export type Outfit = { jumper?: boolean; oilskin?: boolean };

// ───────────────────────── looks ─────────────────────────
const C = {
  skin: [0.80, 0.58, 0.42] as RGB, skinD: [0.70, 0.47, 0.33] as RGB, cheek: [0.84, 0.50, 0.40] as RGB, lips: [0.62, 0.33, 0.28] as RGB,
  hair: [0.36, 0.22, 0.12] as RGB, beard: [0.42, 0.26, 0.14] as RGB, beardD: [0.30, 0.18, 0.09] as RGB, stache: [0.20, 0.11, 0.05] as RGB, eye: [0.10, 0.08, 0.07] as RGB, white: [0.96, 0.95, 0.91] as RGB,
  shirt: [0.94, 0.92, 0.86] as RGB, stripe: [0.17, 0.29, 0.54] as RGB, scarf: [0.76, 0.19, 0.14] as RGB, scarfD: [0.62, 0.14, 0.11] as RGB,
  trousers: [0.67, 0.35, 0.22] as RGB, cuff: [0.76, 0.45, 0.30] as RGB, belt: [0.33, 0.20, 0.12] as RGB, brass: [0.74, 0.58, 0.26] as RGB,
  sandal: [0.45, 0.28, 0.15] as RGB, straw: [0.88, 0.76, 0.48] as RGB, strawD: [0.77, 0.64, 0.37] as RGB, band: [0.17, 0.27, 0.48] as RGB,
  wood: [0.55, 0.38, 0.22] as RGB, woodD: [0.40, 0.27, 0.15] as RGB, oar: [0.70, 0.55, 0.36] as RGB, blade: [0.75, 0.30, 0.20] as RGB, string: [0.90, 0.87, 0.78] as RGB,
};
const BODY = 0.02, FINE = 0.01;
const sq = (v: number) => v * v;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** the Breton stripes: one 2 cm blue row in three */
const stripe = (y: number) => (Math.floor(y / BODY + 1000) % 3 === 0 ? C.stripe : C.shirt);
// the weather's clothes: the jumper knitted in ribbed rows, the oilskin with a darker seam every 12 cm (rows, so the
// engine still merges cells into long boxes)
const KNIT: RGB = [0.17, 0.23, 0.37], KNIT_D: RGB = [0.12, 0.17, 0.29], OIL: RGB = [0.93, 0.72, 0.15], OIL_D: RGB = [0.79, 0.58, 0.1];
const covered = (o: Outfit) => !!(o.jumper || o.oilskin);
/** the top's colour at a height: oilskin, jumper, or the striped shirt */
const top = (o: Outfit, y: number) => o.oilskin ? (Math.floor(y / BODY + 1000) % 6 === 0 ? OIL_D : OIL) : o.jumper ? (Math.floor(y / BODY + 1000) % 3 === 0 ? KNIT_D : KNIT) : stripe(y);
/** how much bulkier the top is than the shirt (m) */
const bulk = (o: Outfit) => (o.oilskin ? 0.018 : o.jumper ? 0.009 : 0);

function hipsModel(o: Outfit = {}) {
  const v = new Carver(BODY);
  v.fill([-0.2, -0.16, -0.15], [0.2, 0.1, 0.15], (x, y, z) => {
    if (o.oilskin) { // the coat's skirt over the hips
      const d = z < 0 ? 0.15 : 0.135;
      if (sq(sq(x / 0.198)) + sq(sq(z / d)) > 1) return null;
      return Math.abs(x) < 0.012 && z < 0 ? OIL_D : top(o, y);
    }
    const belt = y > 0.02 && y < 0.08, k = belt ? 1.08 : 1, d = z < 0 ? 0.135 : 0.12;
    if (sq(sq(x / (0.18 * k))) + sq(sq(z / (d * k))) > 1) return null;
    if (belt) return o.jumper ? top(o, 0.04) : Math.abs(x) < 0.03 && z < -0.06 ? C.brass : C.belt; // (the jumper hangs over the belt)
    return C.trousers;
  });
  return v.mesh();
}
function chestModel(o: Outfit = {}) {
  const v = new Carver(BODY), g = bulk(o);
  // a burly old man: broad and deep, a round belly over the belt, heavy sloping shoulders, a rounded upper back
  v.fill([-0.27, -0.02, -0.26], [0.27, 0.46, 0.21], (x, y, z) => {
    const hw = g + (y < 0.12 ? 0.185 + 0.03 * Math.sin((Math.PI * clamp(y + 0.02, 0, 0.14)) / 0.14) : y < 0.36 ? 0.19 + 0.04 * ((y - 0.12) / 0.24) : 0.23 - sq(y - 0.36) * 9);
    const hd = g + 0.11 + 0.02 * Math.sin((Math.PI * clamp(y, 0, 0.42)) / 0.42);
    const lim = z < 0 ? hd + 0.075 * Math.exp(-sq((y - 0.1) / 0.11)) : hd + 0.035 * Math.exp(-sq((y - 0.34) / 0.09));
    if (Math.abs(x) ** 3 / hw ** 3 + Math.abs(z) ** 3 / lim ** 3 > 1) return null;
    if (!covered(o) && z < -0.02 && y > 0.33 && Math.abs(x) < (y - 0.33) * 0.9 + 0.012) return C.scarf; // the neckerchief's knot hangs in the open collar
    if (o.oilskin && z < -0.02 && Math.abs(x) < 0.012) return OIL_D; // the coat's buttoned front
    return top(o, y);
  });
  // neck and the neckerchief round it
  v.fill([-0.07, 0.38, -0.07], [0.07, 0.52, 0.07], (x, y, z) => {
    const r = Math.hypot(x, z - 0.005);
    if (y < 0.45 && r < 0.08 + g * 0.5) return y > 0.41 ? (o.oilskin ? OIL : o.jumper ? KNIT_D : C.scarfD) : null; // (a roll neck, or the coat's collar)
    return r < 0.062 ? C.skin : null; // a thick neck
  });
  return v.mesh();
}
function headModel(o: Outfit = {}) {
  const v = new Carver(FINE), cy = 0.125, cz = 0.005, rx = 0.092, ry = 0.118, rz = 0.105;
  const rxAt = (y: number) => rx * (0.8 + 0.2 * clamp((y - 0.02) / 0.1, 0, 1)); // the jaw is narrower
  const inSkull = (x: number, y: number, z: number) => sq(x / rxAt(y)) + sq((y - cy) / ry) + sq((z - cz) / rz) <= 1;
  v.fill([-0.05, -0.04, -0.05], [0.05, 0.03, 0.05], (x, _y, z) => (Math.hypot(x, z) < 0.045 ? C.skin : null)); // neck
  v.fill([-0.1, 0, -0.11], [0.1, 0.25, 0.12], (x, y, z) => {
    if (!inSkull(x, y, z)) return null;
    const face = z < -0.025 && y < 0.18 || z < 0.03 && y < 0.07 && Math.abs(x) < 0.07;
    if (!face && (y > 0.15 || z > 0.0 && y > 0.05 || Math.abs(x) > 0.07 && y > 0.1)) return C.hair;
    return C.skin;
  });
  // ears
  for (const s of [-1, 1]) v.fill([s > 0 ? 0.075 : -0.105, 0.085, -0.015], [s > 0 ? 0.105 : -0.075, 0.14, 0.03], (x, y) => (Math.abs(x) > 0.08 && (y < 0.13 || Math.abs(x) < 0.1) ? C.skinD : null));
  // the face, painted on the front of the skull (and its features pushed out a cell where they stand proud)
  const front = (x: number, y: number) => { const q = 1 - sq(x / rxAt(y)) - sq((y - cy) / ry); return q > 0 ? cz - rz * Math.sqrt(q) : null; };
  const paint = (x0: number, x1: number, y0: number, y1: number, c: RGB, out = 0) => {
    for (let i = Math.round(x0 / FINE); i < Math.round(x1 / FINE); i++) for (let j = Math.round(y0 / FINE); j < Math.round(y1 / FINE); j++) {
      const z = front((i + 0.5) * FINE, (j + 0.5) * FINE); if (z === null) continue;
      const k = Math.floor(z / FINE);
      for (let d = -out; d <= 1; d++) v.cell(i, j, k + d, c);
    }
  };
  // a simple face: two dark eyes, brows, a nose; then a big brown beard and a curly moustache over the mouth
  for (const s of [-1, 1]) {
    paint(s > 0 ? 0.02 : -0.04, s > 0 ? 0.04 : -0.02, 0.12, 0.14, C.eye);
    paint(s > 0 ? 0.018 : -0.046, s > 0 ? 0.046 : -0.018, 0.158, 0.168, C.beardD, 1); // brows
  }
  paint(-0.01, 0.01, 0.095, 0.122, C.skinD, 1); // nose
  const inSkullBy = (x: number, y: number, z: number, k: number) => sq(x / (rxAt(y) * k)) + sq((y - cy) / (ry * k)) + sq((z - cz) / (rz * k)) <= 1;
  v.fill([-0.12, -0.09, -0.15], [0.12, 0.14, 0.06], (x, y, z) => {
    const ax = Math.abs(x), band = Math.floor(y / 0.02 + 100) % 3 === 0 ? C.beardD : C.beard; // (rows of shade, so cells still merge)
    // the full beard: round and deep, from the cheeks down over the throat, rising to the sideburns
    if (sq(x / 0.1) + sq((y - 0.03) / 0.115) + sq((z + 0.045) / 0.09) <= 1 && y < 0.074 + Math.max(0, ax - 0.03) * 1.4 && z < 0.045) return band;
    // sideburns in front of the ears
    if (ax > 0.06 && y > 0.06 && y < 0.14 && z < -0.012 && inSkullBy(x, y, z, 1.12)) return band;
    return null;
  });
  // the moustache: a thick bar under the nose, standing proud of the beard, each end sweeping out past the cheeks
  // and curling up and round in the air (rods, darker than the beard so it reads)
  const mz = (x: number) => -0.137 + sq(x) * 4.2;
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [[0, 0.086], [0.03, 0.084], [0.055, 0.08], [0.078, 0.079], [0.097, 0.086], [0.106, 0.1], [0.1, 0.113], [0.088, 0.114], [0.083, 0.104], [0.091, 0.098]];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!, th = i < 3 ? 0.012 : i < 5 ? 0.009 : 0.006;
      v.rod([s * x0, y0, mz(x0)], [s * x1, y1, mz(x1)], th, C.stache);
    }
  }
  if (o.oilskin) { // a sou'wester: a round yellow crown, the brim short in front and long down the back of the neck
    v.fill([-0.22, 0.1, -0.22], [0.22, 0.3, 0.26], (x, y, z) => {
      const dz = z - cz, r = Math.hypot(x, dz), back = r > 1e-6 ? Math.max(0, dz / r) : 0;
      const brimR = 0.165 + 0.06 * back, brimY = 0.185 - Math.max(0, r - 0.1) * (0.12 + 0.6 * back);
      if (r > 0.1 && r < brimR && y >= brimY && y < brimY + 0.014) return Math.floor(r / 0.03) & 1 ? OIL : OIL_D;
      const cr = 0.112;
      if (r < cr && y >= 0.18 && y < 0.18 + 0.1 * Math.sqrt(Math.max(0, 1 - sq(r / cr)))) return y < 0.2 ? OIL_D : OIL;
      return null;
    });
    return v.mesh();
  }
  // the straw hat: a brim that droops a little at its edge, a crown with a blue band, the straw woven in two shades
  v.fill([-0.22, 0.17, -0.22], [0.22, 0.3, 0.22], (x, y, z) => {
    // (the straw is plaited in rings round the brim and rows up the crown: a per-cell checker would stop the
    // engine merging cells and cost ten times the triangles)
    const r = Math.hypot(x, z - cz), weave = (y > 0.205 ? Math.floor(y / 0.02) : Math.floor(r / 0.025)) & 1 ? C.straw : C.strawD;
    const brimY = 0.19 - Math.max(0, r - 0.15) * 0.25;
    if (r < 0.205 && y >= brimY && y < brimY + 0.014) return weave;
    const top = 0.29 - Math.max(0, r - 0.07) * 0.4, cr = 0.108 - (y - 0.19) * 0.12;
    if (y >= 0.19 && y < top && r < cr) return y < 0.222 && r > cr - 0.016 ? C.band : weave;
    return null;
  });
  return v.mesh();
}
function upperArmModel(o: Outfit = {}) {
  const v = new Carver(BODY);
  v.fill([-0.1, -0.32, -0.1], [0.1, 0.08, 0.1], (x, y, z) => {
    const r = Math.hypot(x, z);
    if (covered(o)) { // a long sleeve all the way down
      if (y > -0.02) return Math.hypot(x, y + 0.02, z) < 0.08 + bulk(o) * 0.5 ? top(o, y + 1.4) : null;
      return r < 0.066 + bulk(o) * 0.5 ? top(o, y + 1.4) : null;
    }
    if (y > -0.02) return Math.hypot(x, y + 0.02, z) < 0.08 ? stripe(y + 1.4) : null; // the shoulder
    if (y > -0.15) return r < 0.072 ? (y < -0.13 ? C.shirt : stripe(y + 1.4)) : null; // a short sleeve, its hem rolled
    return r < 0.056 + (y + 0.29) * 0.03 ? C.skin : null;
  });
  return v.mesh();
}
function forearmModel(o: Outfit = {}) {
  const v = new Carver(FINE);
  v.fill([-0.07, -0.33, -0.07], [0.07, 0.03, 0.07], (x, y, z) => {
    if (covered(o) && y > -0.215) { // the sleeve to the wrist, a turned cuff at its end
      const r = Math.hypot(x, z), cuff = y < -0.18;
      return r < 0.058 + bulk(o) * 0.4 + (cuff ? 0.004 : 0) || Math.hypot(x, y, z) < 0.058 ? (o.oilskin ? (cuff ? OIL_D : OIL) : cuff ? KNIT_D : KNIT) : null;
    }
    if (y > -0.235) return Math.hypot(x, z) < 0.052 - (-y) * 0.04 || Math.hypot(x, y, z) < 0.052 ? C.skin : null;
    // the fist (big and square): closed knuckles forward-in, the thumb over them
    if (y > -0.33 && Math.abs(x) < 0.037 && z > -0.045 && z < 0.048) return C.skin;
    if (y > -0.305 && y < -0.26 && x > 0.032 && x < 0.047 && z > -0.035 && z < 0.025) return C.skinD;
    return null;
  });
  return v.mesh();
}
function thighModel() {
  const v = new Carver(BODY);
  v.fill([-0.09, -0.44, -0.09], [0.09, 0.04, 0.09], (x, y, z) => (Math.hypot(x, z) < 0.092 + y * 0.04 ? C.trousers : null));
  return v.mesh();
}
function shinModel() {
  const v = new Carver(BODY);
  v.fill([-0.08, -0.49, -0.19], [0.08, 0.04, 0.08], (x, y, z) => {
    const r = Math.hypot(x, z);
    if (y > -0.17) return r < 0.072 ? C.trousers : null;
    if (y > -0.225) return r < 0.078 ? C.cuff : null; // rolled up
    if (y > -0.41) return r < 0.056 + (y + 0.22) * 0.06 ? C.skin : null;
    // the foot in its sandal: a sole, a strap over the toes and one round the ankle
    if (y < -0.462) return Math.abs(x) < 0.05 && z > -0.175 && z < 0.055 ? C.sandal : null;
    if (Math.abs(x) > 0.044 || z < -0.165 || z > 0.048) return null;
    if (y > -0.44 && z > -0.04) return r < 0.05 ? (y < -0.425 ? C.sandal : C.skin) : null;
    if (y < -0.44 + (-0.03 - z) * 0.25) return z > -0.125 && z < -0.095 ? C.sandal : C.skin;
    return null;
  });
  return v.mesh();
}

/** props: an oar (along +x from its handle, the blade's flat across y), a wooden spoon (along −y) */
function oarModel() {
  const t = new Tris();
  t.box(0, -0.018, -0.018, 0.14, 0.018, 0.018, C.woodD);
  t.box(0.14, -0.024, -0.024, 1.75, 0.024, 0.024, C.oar);
  t.box(1.75, -0.07, -0.009, 2.45, 0.07, 0.009, C.oar);
  t.box(2.2, -0.072, -0.011, 2.45, 0.072, 0.011, C.blade);
  return t.a;
}
function spoonModel() {
  const v = new Carver(FINE);
  v.rod([0, 0.02, 0], [0, -0.42, 0], 0.01, C.wood);
  v.fill([-0.03, -0.5, -0.02], [0.03, -0.41, 0.02], (x, y, z) => (sq(x / 0.028) + sq((y + 0.455) / 0.045) + sq(z / 0.016) < 1 ? C.woodD : null));
  return v.mesh();
}

type Part = "hips" | "chest" | "head" | "armR" | "foreR" | "armL" | "foreL" | "thighR" | "shinR" | "thighL" | "shinL";
const PARTS: { n: Part; p: number; at: V3; make: (o: Outfit) => Float32Array }[] = [
  { n: "hips", p: -1, at: [0, 0, 0], make: hipsModel },
  { n: "chest", p: 0, at: [0, 0.05, 0], make: (o) => chunky(chestModel(o), 1, 1.06) }, // (and a rounder middle)
  { n: "head", p: 1, at: [0, 0.46, -0.035], make: (o) => chunky(headModel(o), 1.2) }, // (cozy: a bigger, friendlier head)
  { n: "armR", p: 1, at: [0.225, 0.38, 0.01], make: upperArmModel },
  { n: "foreR", p: 3, at: [0, -0.29, 0], make: forearmModel },
  { n: "armL", p: 1, at: [-0.225, 0.38, 0.01], make: upperArmModel },
  { n: "foreL", p: 5, at: [0, -0.29, 0], make: forearmModel },
  { n: "thighR", p: 0, at: [0.1, -0.05, 0], make: thighModel },
  { n: "shinR", p: 7, at: [0, -0.42, 0], make: shinModel },
  { n: "thighL", p: 0, at: [-0.1, -0.05, 0], make: thighModel },
  { n: "shinL", p: 9, at: [0, -0.42, 0], make: shinModel },
];
/** actions that keep the hands busy (no tool shown) */
const BUSY = new Set<AvatarAct>(["row", "helm", "fish", "cook", "push", "swim", "ride", "sit", "sleep", "dance"]);
const IX = Object.fromEntries(PARTS.map((p, i) => [p.n, i])) as Record<Part, number>;
const ARM = 0.29, FORE = 0.285, THIGH = 0.42, SHIN = 0.445; // (the shin to the ball of the foot, for pedals)
/** how high that point of the shin sits when standing straight (hips 0.95, hip joints 0.90) */
const FOOT_Y = 0.95 - 0.05 - THIGH - SHIN;
/** the grip in a forearm's space, and the tool frame there (tool x, y, z as forearm-space axes; the tool models
 * are mirrored in x first, see `held`) */
const GRIP: V3 = [0, -0.285, 0], TX: V3 = [-1, 0, 0], TY: V3 = [0, 0, -1], TZ: V3 = [0, -1, 0];

export let MODELS: Float32Array[] | null = null;
/** the parts dressed for each outfit, made the first time it is worn */
const DRESSED = new Map<string, Float32Array[]>();
const dressed = (o: Outfit | undefined) => {
  const key = o?.oilskin ? "o" : o?.jumper ? "j" : "";
  if (!key) return MODELS!;
  let m = DRESSED.get(key);
  if (!m) { m = PARTS.map((p) => p.make(o!)); DRESSED.set(key, m); }
  return m;
};
let PROPS: { oar: number[]; spoon: Float32Array } | null = null;

// ───────────────────────── maths ─────────────────────────
const I3 = (): M3 => [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mv = (m: M3, v: readonly number[]): V3 => [m[0]! * v[0]! + m[3]! * v[1]! + m[6]! * v[2]!, m[1]! * v[0]! + m[4]! * v[1]! + m[7]! * v[2]!, m[2]! * v[0]! + m[5]! * v[1]! + m[8]! * v[2]!];
const mm = (a: M3, b: M3): M3 => [...mv(a, [b[0]!, b[1]!, b[2]!]), ...mv(a, [b[3]!, b[4]!, b[5]!]), ...mv(a, [b[6]!, b[7]!, b[8]!])];
const add = (a: readonly number[], b: readonly number[]): V3 => [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
const sub = (a: readonly number[], b: readonly number[]): V3 => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const scl = (a: readonly number[], k: number): V3 => [a[0]! * k, a[1]! * k, a[2]! * k];
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const norm = (a: readonly number[]): V3 => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return [a[0]! / l, a[1]! / l, a[2]! / l]; };
/** pitch x, yaw y, roll z: R = Ry · Rx · Rz */
function rot(x: number, y: number, z: number): M3 {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  const Ry: M3 = [cy, 0, -sy, 0, 1, 0, sy, 0, cy], Rx: M3 = [1, 0, 0, 0, cx, sx, 0, -sx, cx], Rz: M3 = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
  return mm(Ry, mm(Rx, Rz));
}
const basis = (X: V3, Y: V3): M3 => { const Z = cross(X, Y); return [...X, ...Y, ...Z]; };
/** the world frame of a walker at (x, y, z) turned by yaw */
export function placeAt(x: number, y: number, z: number, yaw: number): Affine { return { m: rot(0, yaw, 0), t: [x, y, z] }; }
const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** the tools' 3-key swing: rest → wound up (30%) → the blow (held a moment) → rest */
function curve(t: number, rest: number, wind: number, through: number) {
  if (t <= 0 || t >= 1) return rest;
  if (t < 0.3) return lerp(rest, wind, ease(t / 0.3));
  if (t < IMPACT) return lerp(wind, through, ease((t - 0.3) / (IMPACT - 0.3)));
  if (t < IMPACT + 0.1) return through;
  return lerp(through, rest, ease((t - IMPACT - 0.1) / (1 - IMPACT - 0.1)));
}

/** a pose: where the hips are and how they turn, each joint's (pitch, yaw, roll), and points the hands and feet reach for */
type Pose = { root: V3; rootR: V3; r: V3[]; ik: { armR?: V3; armL?: V3; legR?: V3; legL?: V3 }; ride?: number };
const restPose = (): Pose => ({ root: [0, 0.95, 0], rootR: [0, 0, 0], r: PARTS.map(() => [0, 0, 0] as V3), ik: {} });

export class Character {
  /** the posed character as world vertices (7 floats each), remade by `update` */
  mesh = new Float32Array(0);
  /** where to hold the fishing rod from: a stand-in eye and look so the rod's own grip lands in the right hand */
  rodEye: V3 = [0, 0, 0]; rodDir: V3 = [0, 0, -1];
  private pose = restPose();
  private R: M3[] = PARTS.map(() => I3());
  private P: V3[] = PARTS.map(() => [0, 0, 0] as V3);
  private walkPh = 0; private stride = 1.4; private gait = 0; private swimPh = 0; private time = 0;
  private buf = new Float32Array(0);

  constructor() {
    MODELS ??= PARTS.map((p) => p.make({}));
    PROPS ??= { oar: oarModel(), spoon: spoonModel() };
  }

  /** pose the character for this frame and remake its mesh */
  update(s: AvatarState, dt: number) {
    this.time += dt;
    const want = this.target(s, dt);
    // ease toward the target (fast enough to keep up with a swing, slow enough to blend one action into the next)
    const k = 1 - Math.exp(-dt * (s.tool && s.tool.t > 0 ? 40 : 14)), p = this.pose;
    for (let a = 0; a < 3; a++) { p.root[a] = lerp(p.root[a]!, want.root[a]!, k); p.rootR[a] = lerp(p.rootR[a]!, want.rootR[a]!, k); }
    if (want.ride) p.root[1] = lerp(p.root[1], want.root[1], Math.max(k, want.ride)); // the hips ride the planted legs, unlagged
    for (let i = 0; i < PARTS.length; i++) for (let a = 0; a < 3; a++) p.r[i]![a] = lerp(p.r[i]![a]!, want.r[i]![a]!, k);
    p.ik = want.ik;
    this.solve();
    if (this.bowOn) { // the right hand draws the string back to the nock (which sits on the bow in the left hand)
      p.ik.armR = add(this.bowFrame().W([0, 0, -0.03 - this.bowDraw * 0.42]), [0.02, -0.01, 0]);
      this.solve();
    }
    const place = s.frame ?? placeAt(s.x, s.y, s.z, s.yaw);
    this.build(s, place);
  }

  // ── the target pose for an action ──
  private target(s: AvatarState, dt: number): Pose {
    const p = restPose(), r = p.r, t = this.time, look = clamp(s.look ?? 0, -0.8, 0.8);
    const set = (n: Part, x: number, y = 0, z = 0) => { r[IX[n]] = [x, y, z]; };
    const arms = (x: number, z: number, fore: number) => { set("armR", x, 0, z); set("armL", x, 0, -z); set("foreR", fore); set("foreL", fore); };
    const sit = (seat: number) => {
      p.root = [0, seat + 0.1, 0.06];
      set("thighR", 1.45, 0, 0.1); set("thighL", 1.45, 0, -0.1); set("shinR", -1.35); set("shinL", -1.35);
    };
    const speed = s.speed ?? 0;
    set("head", look * 0.6);
    switch (s.act) {
      case "stand": case "walk": case "push": {
        // Feet are placed, not swung: each foot is down for a share of the stride (duty) and slides back under the
        // body at exactly the ground speed, so it stays put on the ground; then it lifts and swings forward to the next
        // footfall. The legs reach for those points (two-bone IK). Stride grows with speed and the duty shrinks, so a
        // walk becomes a jog (feet briefly both off the ground) and a run. The hips ride on the planted leg: high over
        // a straight leg mid-step, low when the feet are spread (walking); low mid-step and up in the flight (running).
        // An old man's gait on top: short steps, a wide stance, a rolling sway from foot to foot, arms out round the
        // belly, and a lumbering trot rather than a sprint.
        const run = !!s.run && s.act === "walk";
        this.gait = lerp(this.gait, clamp(speed / 0.6, 0, 1), 1 - Math.exp(-dt * 10)); // eased, so a stop settles the feet
        const m = this.gait;
        const wantD = clamp(0.45 + 0.52 * speed, 0.8, run ? 3.0 : 2.3);
        if (speed > 0.05) this.stride = lerp(this.stride, wantD, 1 - Math.exp(-dt * 6));
        const D = this.stride, jog = run ? 1 : clamp((speed - 1.8) / 1.6, 0, 1), duty = Math.min(lerp(0.62, 0.36, jog), (run ? 1.0 : 0.75) / D);
        this.walkPh = (this.walkPh + (dt * speed) / D) % 1;
        const u = this.walkPh, half = (duty * D) / 2, walky = 1 - jog;
        const lift = (0.06 + 0.06 * clamp(speed / 4, 0, 1) + (run ? 0.12 : 0)) * m;
        const L = (THIGH + SHIN) * 0.985, reach = (z: number) => FOOT_Y + 0.05 + Math.sqrt(Math.max(0, L * L - sq(Math.max(0, Math.abs(z) - (run ? 0.08 : 0.16)))));
        let hy = 0.94;
        const foot = (uu: number, x: number): V3 => {
          if (uu < duty) { const z = lerp(-half, half, uu / duty) * m; hy = Math.min(hy, reach(z)); return [x, FOOT_Y, z]; }
          const q = (uu - duty) / (1 - duty); // lifts early (toe-off), reaches forward, sets down gently
          return [x, FOOT_Y + lift * Math.sin(Math.PI * Math.pow(q, 0.75)), lerp(half, -half, ease(q)) * m];
        };
        p.ik.legR = foot(u, 0.12); p.ik.legL = foot((u + 0.5) % 1, -0.12);
        const sn = Math.cos(2 * Math.PI * u), side = Math.cos(2 * Math.PI * (u - duty / 2)); // sn 1: right foot forward
        const bob = walky * Math.min(0.94, hy) + (1 - walky) * (Math.min(0.92, reach(half * m)) - 0.03 * m + 0.035 * m * Math.cos(4 * Math.PI * (u - duty / 2) + Math.PI));
        // (the FK angles roughly match the IK legs, so switching to a jump or a fall starts close to where the legs are)
        const A = Math.asin(clamp(half / 0.87, 0, 0.95)) * m;
        set("thighR", sn * A); set("thighL", -sn * A); set("shinR", -0.3 * m); set("shinL", -0.3 * m);
        set("armR", -sn * (run ? 0.45 : 0.25) * m, 0, 0.17); set("armL", sn * (run ? 0.45 : 0.25) * m, 0, -0.17);
        set("foreR", 0.25 + (run ? 1.0 : 0.15) * m); set("foreL", 0.25 + (run ? 1.0 : 0.15) * m);
        set("chest", (run ? -0.1 : -0.02 - 0.02 * clamp(speed / 4, 0, 1)) * m + 0.015 * Math.sin(t * 1.3) * (1 - m), sn * 0.06 * m, side * 0.05 * m);
        set("hips", 0, -sn * 0.06 * m, -side * 0.07 * m); // the pelvis turns with the stride and drops over the swing leg
        p.root = [side * 0.035 * m, lerp(0.95, bob, m), 0]; p.ride = m; // weight shifts over the planted foot
        if (s.act === "push") { // leaning into the boat's stern, arms out to it, short steps
          p.rootR = [-0.42, 0, 0]; p.root[1] -= 0.04; p.root[2] = 0.12;
          set("chest", -0.15); p.ik.armR = [0.2, 1.08, -0.62]; p.ik.armL = [-0.2, 1.08, -0.62];
        }
        if (s.carry && s.act !== "push") { // the load held against the chest, leaning back a little under it
          const c = s.carry;
          set("chest", 0.07 + 0.015 * Math.sin(t * 1.7) * (1 - m), sn * 0.05 * m);
          p.ik.armR = [c.x, c.y, c.z]; p.ik.armL = [-c.x, c.y, c.z];
        }
        break;
      }
      case "air": {
        const up = clamp((s.vy ?? 0) / 6, -1, 1);
        set("thighR", 0.7 + up * 0.2); set("shinR", -1.0); set("thighL", 0.15); set("shinL", -0.5 - up * 0.3);
        arms(0.2, 0.55 + up * 0.25, 0.5);
        break;
      }
      case "swim": {
        if (speed > 0.3) { // breaststroke: pull out and round, hands together under the chin, shoot forward; frog kick
          this.swimPh += dt * (0.55 + speed * 0.18);
          const c = this.swimPh % 1;
          p.root = [0, 1.06, 0.5]; p.rootR = [-1.2, 0, 0]; set("head", 1.0);
          let ax: number, az: number, fore: number;
          if (c < 0.4) { const q = ease(c / 0.4); ax = lerp(2.85, 1.35, q); az = lerp(0.15, 1.25, q); fore = lerp(0.1, 0.6, q); }
          else if (c < 0.6) { const q = ease((c - 0.4) / 0.2); ax = lerp(1.35, 1.9, q); az = lerp(1.25, 0.2, q); fore = lerp(0.6, 1.9, q); }
          else { const q = ease((c - 0.6) / 0.4); ax = lerp(1.9, 2.85, q); az = 0.15; fore = lerp(1.9, 0.1, q); }
          arms(ax, az, fore);
          const kick = c < 0.45 ? ease(c / 0.45) : 1 - ease(Math.min(1, (c - 0.45) / 0.2));
          set("thighR", -0.05 + 0.85 * kick, 0, 0.12 + 0.35 * kick); set("thighL", -0.05 + 0.85 * kick, 0, -0.12 - 0.35 * kick);
          set("shinR", -0.1 - 1.7 * kick); set("shinL", -0.1 - 1.7 * kick);
        } else { // treading water: upright, legs cycling, hands sculling
          const w = t * 2.2;
          p.root = [0, 0.93 + 0.02 * Math.sin(w * 2), 0]; set("chest", -0.08);
          set("thighR", 0.45 + 0.35 * Math.sin(w), 0, 0.1); set("thighL", 0.45 - 0.35 * Math.sin(w), 0, -0.1);
          set("shinR", -0.8 - 0.4 * Math.cos(w)); set("shinL", -0.8 + 0.4 * Math.cos(w));
          set("armR", 0.55, 0.3 * Math.sin(w * 1.3), 0.75); set("armL", 0.55, -0.3 * Math.sin(w * 1.3), -0.75);
          set("foreR", 0.6); set("foreL", 0.6);
        }
        break;
      }
      case "row": {
        sit(s.seatY ?? 0.8);
        const o = s.oars;
        if (o) {
          // pushing the oars facing the bow: handles forward through the water (blades bite), lifted back
          const c = o.phase % 1, drive = c < 0.55, q = drive ? ease(c / 0.55) : ease((c - 0.55) / 0.45);
          const sweep = drive ? lerp(-0.55, 0.5, q) : lerp(0.5, -0.55, q);
          const dip = drive ? lerp(0.22, 0.32, Math.sin(Math.PI * q)) * (0.4 + 0.6 * o.pull) + 0.05 : 0.12 - 0.05 * Math.sin(Math.PI * q);
          set("chest", drive ? lerp(0.05, -0.28, q) : lerp(-0.28, 0.05, q));
          for (const sd of [1, -1]) {
            const lock: V3 = [o.lock[0] * sd, o.lock[1], o.lock[2]];
            const dir: V3 = [sd * Math.cos(sweep) * Math.cos(dip), -Math.sin(dip), Math.sin(sweep) * Math.cos(dip)];
            const handle = sub(lock, scl(dir, 0.62));
            this.oarAt[sd > 0 ? 0 : 1] = { from: sub(handle, scl(dir, 0.05)), dir };
            p.ik[sd > 0 ? "armR" : "armL"] = handle;
          }
        }
        break;
      }
      case "sit": { // at rest on a bench, a stool or a table's edge: hands on the knees, breathing slowly
        const h = s.seatY ?? 0.45, br = Math.sin(t * 1.4);
        sit(h);
        if (h > 0.6) { set("shinR", -1.2 + 0.08 * Math.sin(t * 1.1)); set("shinL", -1.3 - 0.08 * Math.sin(t * 1.1 + 1)); } // up high: the legs swing a little
        set("chest", 0.02 + 0.015 * br);
        p.ik.armR = [0.17, h + 0.14 + 0.005 * br, -0.3]; p.ik.armL = [-0.17, h + 0.14 + 0.005 * br, -0.3];
        break;
      }
      case "sleep": { // lying on the back in bed (the frame lays the body down): legs out straight, hands folded on the belly, breathing slowly
        const br = Math.sin(t * 0.9);
        set("thighR", -0.06, 0, 0.05); set("thighL", -0.06, 0, -0.05); set("shinR", 0); set("shinL", 0);
        set("chest", 0.04 + 0.02 * br); set("head", 0.25);
        p.ik.armR = [0.06, 1.12 + 0.01 * br, -0.24]; p.ik.armL = [-0.08, 1.08 + 0.01 * br, -0.24];
        break;
      }
      case "dance": { // a jolly old man's jig: a hop from foot to foot, arms up and swinging, the body swaying with the tune
        const w = t * 5.2, k = Math.sin(w), up = Math.abs(Math.sin(w));
        p.root = [k * 0.05, 0.93 + up * 0.06, 0];
        set("thighR", 0.15 + Math.max(0, k) * 0.7, 0, 0.1); set("shinR", -Math.max(0, k) * 1.1 - 0.05);
        set("thighL", 0.15 + Math.max(0, -k) * 0.7, 0, -0.1); set("shinL", -Math.max(0, -k) * 1.1 - 0.05);
        set("chest", -0.04, k * 0.25, k * 0.08); set("hips", 0, -k * 0.2, 0);
        set("armR", 2.3 + 0.4 * Math.sin(w * 0.5), 0, 0.5 + 0.2 * k); set("foreR", 0.9);
        set("armL", 2.3 - 0.4 * Math.sin(w * 0.5), 0, -0.5 + 0.2 * k); set("foreL", 0.9);
        break;
      }
      case "helm": {
        sit(s.seatY ?? 0.8);
        set("chest", -0.06, 0.25 * Math.sin(t * 0.3) * 0.2);
        if (s.tiller) p.ik.armR = s.tiller;
        p.ik.armL = [-0.12, (s.seatY ?? 0.8) + 0.55, -0.32]; // the sheet in hand
        break;
      }
      case "fish": {
        if (s.seatY !== undefined) sit(s.seatY); else set("chest", 0.0);
        const f = s.fish ?? { state: "idle", t: 0 }, eyeY = s.seatY !== undefined ? s.seatY + 0.76 : 1.6;
        let raise = 0, push = 0;
        if (f.state === "cast") raise = f.t < 0.18 ? (f.t / 0.18) * 0.16 : f.t < 0.36 ? 0.16 - ((f.t - 0.18) / 0.18) * 0.24 : -0.08 + Math.min(1, (f.t - 0.36) / 0.6) * 0.08;
        if (f.state === "cast") push = f.t < 0.18 ? (f.t / 0.18) * 0.12 : f.t < 0.36 ? 0.12 - ((f.t - 0.18) / 0.18) * 0.2 : -0.08 * (1 - Math.min(1, (f.t - 0.36) / 0.6));
        if (f.state === "reel" || f.state === "bite") { raise = 0.06 + 0.02 * Math.sin(t * 7); set("chest", 0.12); }
        p.ik.armR = [0.25, eyeY - 0.36 + raise, -0.42 + push];
        p.ik.armL = f.state === "reel" ? [0.13 + 0.04 * Math.cos(t * 9), eyeY - 0.5 + 0.04 * Math.sin(t * 9), -0.3] : [0.12, eyeY - 0.52 + raise * 0.5, -0.3 + push];
        this.rodLocal = [0, eyeY + raise, push];
        break;
      }
      case "cook": {
        const c = s.cook ?? { at: "pot", d: 0.8 }, d = clamp(c.d - 0.25, 0.25, 0.7);
        if (c.at === "pot") { // stirring with a long spoon
          const w = t * 3.2;
          set("chest", -0.22); p.root[1] = 0.93; set("thighR", 0.15); set("thighL", 0.05); set("shinR", -0.25); set("shinL", -0.12);
          p.ik.armR = [0.06 + 0.07 * Math.cos(w), 1.02, -d + 0.07 * Math.sin(w)];
          set("armL", 0.1, 0, -0.45); set("foreL", 1.9); // hand on the hip
        } else if (c.at === "quern") { // turning the hand mill's peg, the other hand on the top stone
          const w = t * 2.6;
          p.root[1] = 0.86; set("chest", -0.45); set("thighR", 0.55, 0, 0.12); set("thighL", 0.55, 0, -0.12); set("shinR", -0.95); set("shinL", -0.95);
          p.ik.armR = [0.05 + 0.13 * Math.cos(w), 0.72, -d + 0.13 * Math.sin(w)];
          p.ik.armL = [-0.14, 0.7, -d + 0.05];
        } else { // tending the oven: sliding the loaves in with both hands
          const w = Math.sin(t * 1.8);
          set("chest", -0.18); p.ik.armR = [0.14, 1.05, -d - 0.08 * w]; p.ik.armL = [-0.14, 1.05, -d - 0.08 * w];
        }
        break;
      }
      case "ride": {
        p.root = [0, 1.02, 0.03]; set("chest", -0.38); set("head", 0.25 + look * 0.4);
        const b = s.bike ?? { crank: 0, steer: 0 }, sc = Math.cos(-b.steer), ss = Math.sin(-b.steer);
        // (the bike's own space is ours moved 0.26 m forward: we sit over its saddle)
        const grip = (x: number): V3 => { const dz = 0.15; return [x * sc + dz * ss, 1.03, -0.45 - x * ss + dz * sc - 0.26]; }; // (about the steering pivot)
        p.ik.armR = grip(0.29); p.ik.armL = grip(-0.29);
        const a = -b.crank, ca = Math.cos(a), sa = Math.sin(a);
        const pedal = (sd: number): V3 => { const y = -sd * 0.17; return [sd * 0.11, y * ca + 0.3 + 0.03, y * sa + 0.08 - 0.26]; };
        p.ik.legR = pedal(1); p.ik.legL = pedal(-1);
        break;
      }
    }
    // an old man's stoop: the back rounded forward, the head lifted to look ahead, knees never quite straight
    if (s.act === "stand" || s.act === "walk" || s.act === "fish" || s.act === "cook" || s.act === "air") {
      r[IX.chest]![0] -= 0.16; r[IX.head]![0] += 0.14;
      if (s.act === "stand" || s.act === "walk") { p.root[1] -= 0.018; r[IX.thighR]![0] += 0.07; r[IX.thighL]![0] += 0.07; r[IX.shinR]![0] -= 0.13; r[IX.shinL]![0] -= 0.13; }
    } else if (s.act === "row" || s.act === "helm" || s.act === "sit") { r[IX.chest]![0] -= 0.08; r[IX.head]![0] += 0.08; }
    this.bowOn = false;
    if (s.tool && !BUSY.has(s.act)) this.toolArms(p, s.tool);
    return p;
  }

  /** the arms (and a twist of the body) for the tool in hand, over whatever the legs do */
  private toolArms(p: Pose, tl: NonNullable<AvatarState["tool"]>) {
    const r = p.r, t = tl.t, set = (n: Part, x: number, y = 0, z = 0) => { r[IX[n]] = [x, y, z]; };
    const shown = tl.carry || t > 0;
    if (!shown) return;
    const ch = r[IX.chest]!;
    switch (tl.kind) {
      case "axe": case "break": case "hoe":
        set("armR", curve(t, 0.35, 2.75, 0.75), 0, curve(t, 0.12, 0.3, 0.05)); set("foreR", curve(t, 1.15, 1.3, 0.35));
        set("armL", curve(t, 0.2, 2.4, 0.7), 0, -0.25); set("foreL", curve(t, 0.4, 1.4, 0.5));
        ch[0] += curve(t, 0, 0.18, -0.35); break;
      case "sword": case "sickle":
        set("armR", curve(t, 0.75, 1.45, 1.35), 0, curve(t, 0.15, 1.1, -0.45)); set("foreR", curve(t, 1.0, 1.35, 0.15));
        ch[1] += curve(t, 0, 0.6, -0.75); break;
      case "scythe":
        set("armR", 1.0, 0, 0.18); set("foreR", 0.45); set("armL", 0.85, 0, -0.05); set("foreL", 0.9);
        ch[0] -= 0.25; ch[1] += curve(t, 0.35, 0.9, -0.85); break;
      case "can": // carried at the side, raised and tipped forward to pour
        set("armR", curve(t, 0.25, 0.5, 1.05), 0, 0.14); set("foreR", curve(t, 0.35, 0.5, 0.25)); break;
      case "rod": // held up ahead; back over the shoulder and a flick forward
        set("armR", curve(t, 0.75, 2.3, 0.95), 0, 0.1); set("foreR", curve(t, 1.0, 1.4, 0.4)); break;
      case "place": case "trowel": case "pots":
        set("armR", curve(t, 0.4, 0.3, 1.15), 0, 0.12); set("foreR", curve(t, 1.0, 1.2, 0.35)); break;
      case "bow": {
        set("armL", 1.5, 0, -0.08); set("foreL", 0.0); ch[1] += 0.25;
        this.bowDraw = tl.draw; this.bowOn = true;
        break;
      }
    }
  }
  private bowDraw = 0; private bowOn = false;
  /** the bow's frame in the left hand: tool space (mirrored, like the model) to character space */
  private bowFrame() {
    const R = this.R[IX.foreL]!, c = Math.cos(0.05), sn = Math.sin(0.05);
    const F = mm(basis(mv(R, TX), mv(R, TY)), [1, 0, 0, 0, c, sn, 0, -sn, c]), G = this.at("foreL", GRIP);
    return { F, G, W: (q: readonly number[]) => add(G, mv(F, [-q[0]!, q[1]!, q[2]!])) };
  }
  private rodLocal: V3 | null = null;
  private oarAt: ({ from: V3; dir: V3 } | null)[] = [null, null];

  // ── forward kinematics, then the reaching limbs ──
  private solve() {
    const p = this.pose, R = this.R, P = this.P;
    for (let i = 0; i < PARTS.length; i++) {
      const b = PARTS[i]!, a = p.r[i]!;
      if (b.p < 0) { R[i] = mm(rot(p.rootR[0], p.rootR[1], p.rootR[2]), rot(a[0], a[1], a[2])); P[i] = [...p.root]; continue; }
      R[i] = mm(R[b.p]!, rot(a[0], a[1], a[2])); P[i] = add(P[b.p]!, mv(R[b.p]!, b.at));
    }
    const ik = p.ik;
    const limb = (up: Part, low: Part, T: V3 | undefined, a: number, b: number, pole: V3, sign: number) => {
      if (!T) return;
      const iu = IX[up], il = IX[low], S = P[iu]!, d = sub(T, S);
      const L = clamp(Math.hypot(...d), Math.abs(a - b) + 1e-3, a + b - 1e-4), u = norm(d);
      const cosA = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
      let v = sub(pole, scl(u, dot(pole, u)));
      if (Math.hypot(...v) < 1e-4) v = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
      v = norm(v);
      const E = add(S, add(scl(u, a * cosA), scl(v, a * sinA))), Tt = add(S, scl(u, L));
      const X = scl(norm(cross(v, u)), sign);
      const d1 = norm(sub(E, S)), d2 = norm(sub(Tt, E));
      const ortho = (X: V3, Y: V3) => norm(sub(X, scl(Y, dot(X, Y))));
      R[iu] = basis(ortho(X, scl(d1, -1)), scl(d1, -1)); R[il] = basis(ortho(X, scl(d2, -1)), scl(d2, -1));
      P[il] = E;
    };
    const ch = R[IX.chest]!, hp = R[IX.hips]!;
    // elbows out behind and below; knees forward
    limb("armR", "foreR", ik.armR, ARM, FORE, mv(ch, [0.5, -0.4, 1]), 1);
    limb("armL", "foreL", ik.armL, ARM, FORE, mv(ch, [-0.5, -0.4, 1]), 1);
    limb("thighR", "shinR", ik.legR, THIGH, SHIN, mv(hp, [0.15, 0.2, -1]), -1);
    limb("thighL", "shinL", ik.legL, THIGH, SHIN, mv(hp, [-0.15, 0.2, -1]), -1);
  }

  /** a point of a part's own space in the character's space */
  private at(part: Part, local: readonly number[]) { const i = IX[part]; return add(this.P[i]!, mv(this.R[i]!, local)); }

  // ── the mesh: every part posed, then whatever is in the hands, placed in the world ──
  private build(s: AvatarState, place: Affine) {
    // written straight into one typed buffer (grown when needed), so a frame makes no garbage
    let buf = this.buf, n = 0;
    const M = place.m, T0 = place.t;
    const emit = (m: Float32Array | number[], R: M3, P: readonly number[], stride: number, mirror = false) => {
      const need = n + (m.length / stride) * 7;
      if (need > buf.length) { const b = new Float32Array(Math.ceil(need * 1.25)); b.set(buf.subarray(0, n)); buf = this.buf = b; }
      // character space → world in one matrix: W = M · R, origin T0 + M · P
      const a0 = M[0]! * R[0]! + M[3]! * R[1]! + M[6]! * R[2]!, a1 = M[1]! * R[0]! + M[4]! * R[1]! + M[7]! * R[2]!, a2 = M[2]! * R[0]! + M[5]! * R[1]! + M[8]! * R[2]!;
      const b0 = M[0]! * R[3]! + M[3]! * R[4]! + M[6]! * R[5]!, b1 = M[1]! * R[3]! + M[4]! * R[4]! + M[7]! * R[5]!, b2 = M[2]! * R[3]! + M[5]! * R[4]! + M[8]! * R[5]!;
      const c0 = M[0]! * R[6]! + M[3]! * R[7]! + M[6]! * R[8]!, c1 = M[1]! * R[6]! + M[4]! * R[7]! + M[7]! * R[8]!, c2 = M[2]! * R[6]! + M[5]! * R[7]! + M[8]! * R[8]!;
      const o0 = T0[0] + M[0]! * P[0]! + M[3]! * P[1]! + M[6]! * P[2]!, o1 = T0[1] + M[1]! * P[0]! + M[4]! * P[1]! + M[7]! * P[2]!, o2 = T0[2] + M[2]! * P[0]! + M[5]! * P[1]! + M[8]! * P[2]!;
      const sx = mirror ? -1 : 1;
      for (let i = 0; i < m.length; i += stride, n += 7) {
        const x = m[i]! * sx, y = m[i + 1]!, z = m[i + 2]!;
        buf[n] = o0 + a0 * x + b0 * y + c0 * z; buf[n + 1] = o1 + a1 * x + b1 * y + c1 * z; buf[n + 2] = o2 + a2 * x + b2 * y + c2 * z;
        buf[n + 3] = m[i + 3]!; buf[n + 4] = m[i + 4]!; buf[n + 5] = m[i + 5]!; buf[n + 6] = 41;
      }
    };
    const models = dressed(s.outfit);
    for (let i = 0; i < PARTS.length; i++) emit(models[i]!, this.R[i]!, this.P[i]!, 7);
    /** the tool frame in a hand (character space), turned by a tilt about the tool's own x */
    const handFrame = (fore: Part, tilt = 0): [M3, V3] => {
      const R = this.R[IX[fore]]!, F = basis(mv(R, TX), mv(R, TY)), c = Math.cos(tilt), sn = Math.sin(tilt);
      return [mm(F, [1, 0, 0, 0, c, sn, 0, -sn, c]), this.at(fore, GRIP)];
    };
    const tl = s.tool;
    if (tl && !BUSY.has(s.act) && (tl.carry || tl.t > 0)) {
      if (tl.kind === "bow") {
        const { F, G, W } = this.bowFrame(), tips = bowTips();
        emit(heldModel("bow", tl.rgb), F, G, 7, true);
        const nock = W([0, 0, -0.03 - this.bowDraw * 0.42]), str = new Tris();
        for (const e of [W(tips[0]), W(tips[1])]) seg(str, e, nock, 0.004, C.string);
        emit(str.a, I3(), [0, 0, 0], 6);
        if (tl.nocked) { // the arrow on the string, its tip forward past the bow
          const f = norm(sub(W([0, 0, 0.7]), nock)), X = norm(cross([0, 1, 0], f));
          emit(arrowModel(), basis(X, cross(f, X)), add(nock, scl(f, 0.72)), 7);
        }
      } else {
        const [F, G] = handFrame("foreR", tl.kind === "scythe" ? -1.3 : 0);
        emit(heldModel(tl.kind, tl.rgb), F, G, 7, true);
      }
    }
    if (s.act === "row") for (const o of this.oarAt) if (o) {
      const X = o.dir, Y = norm(cross([0, 0, 1], X)); emit(PROPS!.oar, basis(X, Y), o.from, 6);
    }
    if (s.act === "cook" && s.cook?.at === "pot") { const [F, G] = handFrame("foreR", -1.5); emit(PROPS!.spoon, F, G, 7); }
    // the fishing rod's stand-in eye: the rod's grip (0.25 right, 0.36 down, 0.42 ahead of it) lands in the right hand
    if (s.act === "fish" && this.rodLocal) {
      const e = this.rodLocal;
      this.rodEye = add(T0, mv(M, e));
      this.rodDir = norm(mv(M, [0, 0, -1]));
    }
    this.mesh = buf.subarray(0, n);
  }

  /** the head's top in the world (for a camera to look over) */
  headTop(place: Affine) { return add(place.t, mv(place.m, this.at("head", [0, COZY ? 0.24 : 0.2, 0]))); }
  /** how many triangles the character is (without what is in its hands) */
  static triangles() { MODELS ??= PARTS.map((p) => p.make({})); return MODELS.reduce((n, m) => n + m.length / 21, 0); }
}

/** a thin square rod from a to b (the bow string) */
function seg(t: Tris, a: V3, b: V3, r: number, c: RGB) {
  const d = sub(b, a), L = Math.hypot(...d), x = norm(d), up: V3 = Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], y = norm(cross(up, x)), z = cross(x, y);
  t.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], x, y, z, [L / 2, r, r], c);
}
