/**
 * How a person looks: the player's own character (made in the character creator, creator.ts) and every islander.
 *
 * A `Look` is a few small numbers (body, age, outfit, skin, hair, facial hair, eyes, brows, nose, lips, cheeks), so it
 * saves in a line of JSON. `buildParts` paints it into voxel cells part by part (2 cm for the body, 1 cm for the
 * head and hands, where faces and fists need it) and meshes each part as one smooth surface (Carver.smooth →
 * voxelcore `smoothCells`: surface nets, relaxed, then greedily simplified so flat runs of one colour become big
 * triangles). Parts are cached by what they depend on, so changing the hair rebuilds only the head.
 *
 * Part spaces follow character.ts (y up, facing −z, right hand +x): hips at 0.95, chest from the waist, head from
 * the neck, limbs hanging from their joints.
 */
import { Carver } from "./tools";
import { chunky } from "./style";

export type RGB = readonly [number, number, number];
type V3 = [number, number, number];

// ───────────────────────── the options ─────────────────────────
export type Sex = "m" | "f";
export type Age = "young" | "old";
export type Look = {
  name: string;
  sex: Sex; age: Age;
  /** 0..2: the outfits for the body (OUTFITS[sex]) */
  outfit: number;
  /** wear the outfit's hat */
  hat: boolean;
  skin: number; hair: number; hairColour: number; beard: number;
  eyes: number; brows: number; nose: number; lips: number; blush: boolean;
  /** islanders only: other colours for the outfit's top and legs, a hat of another kind */
  top?: RGB; legs?: RGB; hatKind?: HatKind;
};
/** what the weather has them wearing over their clothes (game/weather.ts) */
export type Weather = { jumper?: boolean; oilskin?: boolean };

export const SKINS: { name: string; rgb: RGB }[] = [
  { name: "Fair", rgb: [0.93, 0.77, 0.65] }, { name: "Light", rgb: [0.88, 0.67, 0.52] }, { name: "Warm", rgb: [0.80, 0.58, 0.42] },
  { name: "Olive", rgb: [0.69, 0.50, 0.34] }, { name: "Brown", rgb: [0.54, 0.36, 0.24] }, { name: "Deep", rgb: [0.37, 0.24, 0.16] },
];
export const HAIR_COLOURS: { name: string; rgb: RGB }[] = [
  { name: "Black", rgb: [0.09, 0.08, 0.07] }, { name: "Dark brown", rgb: [0.22, 0.13, 0.07] }, { name: "Brown", rgb: [0.40, 0.25, 0.13] },
  { name: "Auburn", rgb: [0.55, 0.24, 0.12] }, { name: "Ginger", rgb: [0.82, 0.44, 0.17] }, { name: "Blonde", rgb: [0.90, 0.76, 0.47] },
  { name: "Grey", rgb: [0.62, 0.62, 0.60] }, { name: "White", rgb: [0.91, 0.90, 0.87] },
];
export const HAIRS = ["Balding", "Cropped", "Swept", "Curly", "Bob", "Long", "Bun", "Ponytail"];
export const BEARDS = ["None", "Stubble", "Moustache", "Curly moustache", "Goatee", "Short beard", "Big beard"];
export const EYES: { name: string; rgb: RGB }[] = [
  { name: "Brown", rgb: [0.28, 0.16, 0.08] }, { name: "Hazel", rgb: [0.48, 0.35, 0.13] }, { name: "Blue", rgb: [0.24, 0.45, 0.74] },
  { name: "Green", rgb: [0.24, 0.52, 0.30] }, { name: "Grey", rgb: [0.46, 0.51, 0.56] },
];
export const BROWS = ["Thin", "Soft", "Bushy"];
export const NOSES = ["Button", "Round", "Big"];
export const LIPS: { name: string; rgb: RGB | null }[] = [{ name: "Natural", rgb: null }, { name: "Rose", rgb: [0.78, 0.33, 0.38] }, { name: "Berry", rgb: [0.55, 0.16, 0.25] }];

export type HatKind = "none" | "straw" | "sunhat" | "cap" | "captain" | "scarf";
type Legs = "rolled" | "long" | "bare";
type Feet = "sandal" | "boot" | "shoe";
type Sleeve = "short" | "rolled" | "long" | "none";
/** an outfit: how each part of the clothes is coloured (the paint functions get the part's own coordinates) */
type Outfit = {
  name: string; icon: string; hat: HatKind;
  /** the top's colour at a point of the chest (y from the waist) */
  top: (x: number, y: number, z: number, L: Look) => RGB | null;
  sleeve: Sleeve; sleeveRgb: (y: number, L: Look) => RGB;
  /** what shows in the open neck: a knotted neckerchief, a white shirt in a V, bare skin (a scoop neck) */
  neck: "scarf" | "vee" | "skin" | "collar";
  legs: Legs; legRgb: (L: Look) => RGB; cuff?: RGB; belt?: RGB;
  /** a soft sash round the waist instead of a buckled belt */
  sash?: RGB;
  /** the hips' colour above the legs (dungarees, a dress's waist) */
  hips?: (x: number, y: number, z: number, L: Look) => RGB;
  /** a skirt from the waist: its length below the hips' origin, flare, colour and hem, an apron on the front */
  skirt?: { len: number; flare: number; rgb: (L: Look) => RGB; hem?: RGB; apron?: RGB; dots?: RGB };
  feet: Feet; footRgb: RGB;
};
const hx = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const BODY = 0.02, FINE = 0.01;
const rows = (y: number, n: number, k = BODY) => Math.floor(y / k + 1000) % n === 0;
const WHITE: RGB = hx("#f2eee4"), NAVY: RGB = hx("#2b3f6b"), BRASS: RGB = hx("#c4993f"), LEATHER: RGB = hx("#5a3a20"), BOOT: RGB = hx("#3d2a1c");
const pick = (L: Look, own: RGB | undefined, d: RGB) => own ?? d;

export const OUTFITS: Record<Sex, Outfit[]> = {
  m: [
    { // the Breton fisherman: striped shirt, red neckerchief, terracotta trousers rolled to the calf, sandals, straw hat
      name: "Fisherman", icon: "🎣", hat: "straw",
      top: (_x, y, _z, L) => (rows(y, 3) ? pick(L, L.top, hx("#2c4a8a")) : WHITE), sleeve: "short", sleeveRgb: (y, L) => (rows(y, 3) ? pick(L, L.top, hx("#2c4a8a")) : WHITE),
      neck: "scarf", legs: "rolled", legRgb: (L) => pick(L, L.legs, hx("#ab5938")), cuff: hx("#c27350"), belt: hx("#54331e"), feet: "sandal", footRgb: hx("#734726"),
    },
    { // the farmer: a cream shirt, sleeves rolled, denim dungarees, boots, a flat cap
      name: "Farmer", icon: "🌾", hat: "cap",
      top: (x, y, z, L) => {
        const denim = pick(L, L.legs, hx("#4d6a8c"));
        if (z < 0 && Math.abs(x) < 0.12 && y < 0.31) return Math.abs(x) < 0.05 && y > 0.22 && y < 0.28 ? hx("#3f5a78") : denim; // the bib and its pocket
        if (z < 0 && Math.abs(Math.abs(x) - 0.095) < 0.02 && y >= 0.27 && y < 0.31) return BRASS; // the straps' buttons
        if (Math.abs(Math.abs(x) - 0.095) < 0.022 && y >= 0.31) return denim; // the straps over the shoulders
        if (z > 0 && Math.abs(x) < 0.13 && y < 0.2) return denim; // the back
        return pick(L, L.top, hx("#ece3cb"));
      },
      sleeve: "rolled", sleeveRgb: (_y, L) => pick(L, L.top, hx("#ece3cb")), neck: "collar",
      legs: "long", legRgb: (L) => pick(L, L.legs, hx("#4d6a8c")), hips: (_x, _y, _z, L) => pick(L, L.legs, hx("#4d6a8c")), feet: "boot", footRgb: BOOT,
    },
    { // the captain: a navy jacket with brass buttons over a white shirt, white trousers, boots, a peaked cap
      name: "Captain", icon: "⚓", hat: "captain",
      top: (x, y, z, L) => {
        if (z < 0 && y > 0.3 && Math.abs(x) < (y - 0.3) * 0.75 + 0.012) return WHITE; // the shirt in the V
        if (z < 0 && Math.abs(Math.abs(x) - 0.065) < 0.02 && y > 0.06 && y < 0.3 && ((y - 0.06) % 0.08) < 0.04) return BRASS; // two rows of brass buttons
        return pick(L, L.top, NAVY);
      },
      sleeve: "long", sleeveRgb: (y, L) => (y < 1.4 - 0.47 ? BRASS : pick(L, L.top, NAVY)), neck: "vee",
      legs: "long", legRgb: (L) => pick(L, L.legs, hx("#ebe5d6")), belt: hx("#2a2622"), feet: "boot", footRgb: hx("#2a2320"),
    },
  ],
  f: [
    { // the fisherwoman: a red striped top, navy trousers rolled to the calf, sandals, a headscarf
      name: "Fisherwoman", icon: "🎣", hat: "scarf",
      top: (_x, y, _z, L) => (rows(y, 3) ? pick(L, L.top, hx("#b8392e")) : WHITE), sleeve: "short", sleeveRgb: (y, L) => (rows(y, 3) ? pick(L, L.top, hx("#b8392e")) : WHITE),
      neck: "skin", legs: "rolled", legRgb: (L) => pick(L, L.legs, hx("#2f4470")), cuff: hx("#435a88"), belt: hx("#54331e"), feet: "sandal", footRgb: hx("#734726"),
    },
    { // the sundress: sunflower yellow, bare shoulders, a white sash, a knee-length polka-dot skirt with a white hem, sandals, a wide sun hat
      name: "Sundress", icon: "🌻", hat: "sunhat",
      top: (x, y, _z, L) => (y > 0.36 && !(Math.abs(Math.abs(x) - 0.08) < 0.022) ? null : pick(L, L.top, hx("#f0c23a"))), // (straps over bare shoulders)
      sleeve: "none", sleeveRgb: (_y, L) => pick(L, L.top, hx("#f0c23a")), neck: "skin",
      legs: "bare", legRgb: (L) => pick(L, L.top, hx("#f0c23a")), hips: (_x, _y, _z, L) => pick(L, L.top, hx("#f0c23a")),
      skirt: { len: 0.44, flare: 0.1, rgb: (L) => pick(L, L.top, hx("#f0c23a")), hem: WHITE, dots: WHITE }, sash: WHITE, feet: "sandal", footRgb: hx("#8a5a30"),
    },
    { // the market keeper: a cream blouse, a sage bodice, a long brown skirt with an apron, boots
      name: "Market", icon: "🧺", hat: "none",
      top: (x, y, z, L) => (y < 0.3 && (z < 0 || Math.abs(x) < 0.12) ? pick(L, L.top, hx("#7d9a6a")) : hx("#efe6d0")),
      sleeve: "rolled", sleeveRgb: () => hx("#efe6d0"), neck: "skin",
      legs: "bare", legRgb: (L) => pick(L, L.legs, hx("#7a5236")), hips: (_x, _y, _z, L) => pick(L, L.legs, hx("#7a5236")),
      skirt: { len: 0.5, flare: 0.08, rgb: (L) => pick(L, L.legs, hx("#7a5236")), apron: hx("#f1ead8") }, feet: "boot", footRgb: BOOT,
    },
  ],
};

/** the player as Christian first drew him: a burly old fisherman with a big brown beard and a curly moustache */
export const DEFAULT_LOOK: Look = { name: "", sex: "m", age: "old", outfit: 0, hat: true, skin: 2, hair: 1, hairColour: 2, beard: 6, eyes: 0, brows: 2, nose: 2, lips: 0, blush: false };
/** a starting point for each body and age, picked in the creator */
export function baseLook(sex: Sex, age: Age, from: Look): Look {
  const L = { ...from, sex, age };
  if (sex !== from.sex) {
    L.outfit = 0;
    if (sex === "f") { L.hair = age === "old" ? 6 : 5; L.beard = 0; L.lips = 1; L.blush = true; L.brows = 0; L.nose = 0; }
    else { L.hair = age === "old" ? 0 : 1; L.beard = age === "old" ? 6 : 0; L.lips = 0; L.blush = false; L.brows = age === "old" ? 2 : 1; L.nose = age === "old" ? 2 : 1; }
  }
  return L;
}
/** a random look (the creator's dice, and islanders) from a seed in 0..1 steps */
export function randomLook(rnd: () => number, sex?: Sex, age?: Age): Look {
  const r = (n: number) => Math.floor(rnd() * n);
  const s: Sex = sex ?? (rnd() < 0.5 ? "m" : "f"), a: Age = age ?? (rnd() < 0.5 ? "young" : "old");
  const old = a === "old";
  return {
    name: "", sex: s, age: a, outfit: r(3), hat: rnd() < 0.6, skin: r(SKINS.length),
    hair: s === "f" ? [3, 4, 5, 6, 7][r(5)]! : old ? [0, 1, 2, 3][r(4)]! : [1, 2, 3][r(3)]!,
    hairColour: old ? (rnd() < 0.7 ? 6 + r(2) : r(6)) : r(6),
    beard: s === "f" ? 0 : old ? [0, 2, 3, 5, 6][r(5)]! : [0, 0, 1, 2, 4, 5][r(6)]!,
    eyes: r(EYES.length), brows: s === "f" ? r(2) : r(3), nose: r(3), lips: s === "f" ? r(3) : 0, blush: rnd() < (s === "f" ? 0.7 : 0.3),
  };
}

// ───────────────────────── saving the player's look ─────────────────────────
const KEY = "cozy-island-look-1";
let mine: Look | null = null;
const listeners = new Set<(l: Look) => void>();
/** the player's saved look, or null before the creator has been used */
export function savedLook(): Look | null {
  if (mine) return mine;
  try { const s = localStorage.getItem(KEY); if (s) mine = { ...DEFAULT_LOOK, ...JSON.parse(s) } as Look; } catch { /* no storage */ }
  return mine;
}
/** the look the player's character wears (the default old fisherman until one is saved) */
export const playerLook = () => savedLook() ?? DEFAULT_LOOK;
export function saveLook(l: Look) {
  mine = { ...l };
  try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* no storage */ }
  for (const f of listeners) f(mine);
}
export function onLook(f: (l: Look) => void) { listeners.add(f); return () => listeners.delete(f); }

// ───────────────────────── bodies ─────────────────────────
/** body measurements: width and depth profiles of the chest (half sizes, m), the bumps in front and behind, the
 * joints (shoulders' x), how thick the limbs are */
export type Body = {
  w: [number, number][]; depth: number; bulge: number; belly: [number, number, number]; bust: [number, number, number]; back: number;
  neck: number; shoulder: number; arm: number; leg: number; hipW: number; hipD: number; stoop: number; stance: number; armOut: number;
};
export function bodyOf(L: Look): Body {
  const old = L.age === "old";
  if (L.sex === "m") return old
    ? { w: [[-0.02, 0.185], [0.06, 0.215], [0.12, 0.19], [0.36, 0.23], [0.41, 0.207], [0.46, 0.14]], depth: 0.11, bulge: 0.02, belly: [0.075, 0.1, 0.11], bust: [0, 0, 1], back: 0.035, neck: 0.062, shoulder: 0.225, arm: 1, leg: 1, hipW: 0.18, hipD: 0.135, stoop: 1, stance: 0.12, armOut: 0.17 }
    : { w: [[-0.02, 0.16], [0.1, 0.155], [0.22, 0.18], [0.35, 0.21], [0.41, 0.19], [0.46, 0.12]], depth: 0.095, bulge: 0.015, belly: [0.012, 0.08, 0.1], bust: [0.018, 0.3, 0.06], back: 0.015, neck: 0.055, shoulder: 0.205, arm: 0.92, leg: 0.95, hipW: 0.16, hipD: 0.12, stoop: 0, stance: 0.11, armOut: 0.12 };
  return old
    ? { w: [[-0.02, 0.18], [0.1, 0.16], [0.22, 0.165], [0.34, 0.175], [0.41, 0.16], [0.46, 0.1]], depth: 0.088, bulge: 0.014, belly: [0.03, 0.08, 0.1], bust: [0.045, 0.24, 0.07], back: 0.025, neck: 0.05, shoulder: 0.178, arm: 0.86, leg: 0.9, hipW: 0.185, hipD: 0.14, stoop: 0.6, stance: 0.1, armOut: 0.1 }
    : { w: [[-0.02, 0.165], [0.1, 0.132], [0.22, 0.148], [0.34, 0.168], [0.41, 0.152], [0.46, 0.1]], depth: 0.082, bulge: 0.012, belly: [0, 0.08, 0.1], bust: [0.05, 0.27, 0.06], back: 0.01, neck: 0.049, shoulder: 0.172, arm: 0.85, leg: 0.9, hipW: 0.172, hipD: 0.13, stoop: 0, stance: 0.095, armOut: 0.08 };
}
const sq = (v: number) => v * v;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const prof = (pts: [number, number][], y: number) => {
  if (y <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) if (y <= pts[i]![0]) { const [y0, a] = pts[i - 1]!, [y1, b] = pts[i]!; return a + ((b - a) * (y - y0)) / (y1 - y0); }
  return pts[pts.length - 1]![1];
};

// the weather's clothes: the jumper knitted in ribbed rows, the oilskin with a darker seam every 12 cm
const KNIT: RGB = [0.17, 0.23, 0.37], KNIT_D: RGB = [0.12, 0.17, 0.29], OIL: RGB = [0.93, 0.72, 0.15], OIL_D: RGB = [0.79, 0.58, 0.1];
const covered = (w: Weather) => !!(w.jumper || w.oilskin);
const overTop = (w: Weather, y: number) => (w.oilskin ? (rows(y, 6) ? OIL_D : OIL) : rows(y, 3) ? KNIT_D : KNIT);
const bulk = (w: Weather) => (w.oilskin ? 0.018 : w.jumper ? 0.009 : 0);

/** how the parts are meshed (?smooth=relax,err,border,curves to try others) */
const SMOOTH = (() => {
  const q = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("smooth");
  const [relax, err, border] = (q ?? "").split(",").map(Number);
  const [, , , cv] = (q ?? "").split(",").map(Number);
  const curves = Number.isFinite(cv) ? cv! : 3;
  return { relax: relax || 20, err: Number.isFinite(err) ? err! : 0.2, border: border || 20, curves };
})();

function hipsModel(L: Look, w: Weather) {
  const v = new Carver(BODY), O = OUTFITS[L.sex][L.outfit]!, B = bodyOf(L), sk = O.skirt;
  const legs = O.legRgb(L), skin = SKINS[L.skin]!.rgb;
  v.fill([-0.32, sk ? -sk.len - 0.02 : -0.16, -0.3], [0.32, 0.1, 0.3], (x, y, z) => {
    if (w.oilskin && !sk) { // the coat's skirt over the hips
      const d = z < 0 ? B.hipD + 0.015 : B.hipD;
      if (y < -0.16 || sq(sq(x / (B.hipW + 0.018))) + sq(sq(z / d)) > 1) return null;
      return Math.abs(x) < 0.012 && z < 0 ? OIL_D : overTop(w, y);
    }
    if (sk && y < 0.04) { // the skirt flares from the waist to its hem
      const t = clamp(-y / sk.len, 0, 1), rx = B.hipW * 1.02 + sk.flare * Math.sqrt(t) + 0.02 * t, rz = B.hipD * 1.04 + sk.flare * 0.8 * Math.sqrt(t) + 0.02 * t;
      const r = sq(x / rx) + sq(z / rz);
      if (r > 1 || y < -sk.len) return null;
      if (y > -sk.len + 0.12 && r < 0.72) return y > -0.16 ? skin : null; // hollow below the hips: the legs swing inside
      if (sk.apron && z < 0 && Math.abs(x) < rx * 0.62 && y > -sk.len + 0.08) return sk.apron;
      if (sk.hem && y < -sk.len + 0.045) return sk.hem;
      if (sk.dots && y < -0.03 && y > -sk.len + 0.07) { // dots on a staggered lattice round the skirt, about 5 cm across
        const D = 0.09, row = Math.round(y / D), a = Math.atan2(x, z) * 0.2 + (row & 1) * D * 0.5;
        if (sq(a - Math.round(a / D) * D) + sq(y - row * D) < sq(0.024)) return sk.dots;
      }
      if (O.sash && y > -0.02) return O.sash;
      return sk.rgb(L);
    }
    if (y < -0.16) return null;
    const belt = y > 0.02 && y < 0.08 && !!O.belt, k = belt ? 1.08 : 1, d = z < 0 ? B.hipD : B.hipD - 0.015;
    if (sq(sq(x / (B.hipW * k))) + sq(sq(z / (d * k)))> 1) return null;
    if (w.jumper && y > 0.02) return overTop(w, 0.04); // (the jumper hangs over the belt)
    if (belt) return Math.abs(x) < 0.03 && z < -0.06 ? BRASS : O.belt!;
    if (sk) return O.hips ? O.hips(x, y, z, L) : sk.rgb(L);
    return O.hips ? O.hips(x, y, z, L) : legs;
  });
  return v.smooth(SMOOTH);
}
function chestModel(L: Look, w: Weather) {
  const v = new Carver(BODY), O = OUTFITS[L.sex][L.outfit]!, B = bodyOf(L), g = bulk(w), skin = SKINS[L.skin]!.rgb;
  v.fill([-0.3, -0.02, -0.3], [0.3, 0.46, 0.26], (x, y, z) => {
    const hw = g + prof(B.w, y);
    const hd = g + B.depth + B.bulge * Math.sin((Math.PI * clamp(y, 0, 0.42)) / 0.42);
    const [ba, by, bs] = B.belly, [ua, uy, us] = B.bust;
    const front = hd + ba * Math.exp(-sq((y - by) / bs)) + ua * Math.exp(-sq((y - uy) / us)) * Math.exp(-sq((Math.abs(x) - hw * 0.45) / (hw * 0.42)));
    const lim = z < 0 ? front : hd + B.back * Math.exp(-sq((y - 0.34) / 0.09));
    if (Math.abs(x) ** 3 / hw ** 3 + Math.abs(z) ** 3 / lim ** 3 > 1) return null;
    if (covered(w)) return w.oilskin && z < -0.02 && Math.abs(x) < 0.012 ? OIL_D : overTop(w, y);
    if (O.neck === "scarf" && z < -0.02 && y > 0.33 && Math.abs(x) < (y - 0.33) * 0.9 + 0.012) return hx("#c2301f"); // the neckerchief's knot
    if (O.neck === "skin" && z < -0.02 && y > 0.37 && Math.abs(x) < (y - 0.37) * 1.6 + 0.03) return skin; // a scoop neck
    const c = O.top(x, y, z, L);
    return c ?? skin; // (bare shoulders above a dress)
  });
  // the neck, and a collar or neckerchief round it
  v.fill([-0.08, 0.38, -0.08], [0.08, 0.52, 0.08], (x, y, z) => {
    const r = Math.hypot(x, z - 0.005);
    if (y < 0.45 && r < B.neck + 0.018 + g * 0.5) {
      if (y <= 0.41) return null;
      if (w.oilskin) return OIL; if (w.jumper) return KNIT_D;
      if (O.neck === "scarf") return hx("#9e2418");
      if (O.neck === "collar" && z > -0.03) return O.top(0, 0.4, 0.05, L) ?? skin;
      if (O.neck === "vee" && z > -0.02) return WHITE;
      return r < B.neck ? skin : null;
    }
    return r < B.neck ? skin : null;
  });
  return v.smooth(SMOOTH);
}
function upperArmModel(L: Look, w: Weather) {
  const v = new Carver(BODY), O = OUTFITS[L.sex][L.outfit]!, B = bodyOf(L), k = B.arm, skin = SKINS[L.skin]!.rgb;
  v.fill([-0.1, -0.32, -0.1], [0.1, 0.08, 0.1], (x, y, z) => {
    const r = Math.hypot(x, z);
    if (covered(w)) {
      if (y > -0.02) return Math.hypot(x, y + 0.02, z) < 0.072 * k + bulk(w) * 0.5 ? overTop(w, y + 1.4) : null;
      return r < 0.066 * k + bulk(w) * 0.5 ? overTop(w, y + 1.4) : null;
    }
    const cloth = O.sleeve === "none" ? skin : O.sleeveRgb(y + 1.4, L);
    if (y > -0.02) return Math.hypot(x, y + 0.02, z) < 0.07 * k ? cloth : null; // the shoulder, round under the sleeve
    if (O.sleeve === "long") return r < 0.066 * k ? cloth : null;
    if (O.sleeve === "rolled") return r < (y < -0.2 ? 0.07 : 0.064) * k ? (y < -0.2 ? O.sleeveRgb(1.2, L) : cloth) : null;
    if (O.sleeve === "short" && y > -0.15) return r < 0.07 * k ? cloth : null;
    return r < (0.056 + (y + 0.29) * 0.03) * k ? skin : null;
  });
  return v.smooth(SMOOTH);
}
function forearmModel(L: Look, w: Weather) {
  const v = new Carver(FINE), O = OUTFITS[L.sex][L.outfit]!, B = bodyOf(L), k = B.arm, skin = SKINS[L.skin]!.rgb, skD = shade(skin, 0.88);
  const sleeveTo = covered(w) || O.sleeve === "long" ? -0.215 : O.sleeve === "rolled" ? -0.02 : 1;
  const fk = 0.85 + 0.15 * k; // (a smaller fist for a smaller body)
  v.fill([-0.07, -0.33, -0.07], [0.07, 0.03, 0.07], (x, y, z) => {
    if (y > sleeveTo) {
      const r = Math.hypot(x, z), cuff = y < -0.18;
      const c = w.oilskin ? (cuff ? OIL_D : OIL) : w.jumper ? (cuff ? KNIT_D : KNIT) : O.sleeveRgb(cuff ? 0.9 : 1.0, L);
      return r < (0.058 + bulk(w) * 0.4 + (cuff ? 0.004 : 0)) * k || Math.hypot(x, y, z) < 0.058 * k ? c : null;
    }
    if (y > -0.235) return Math.hypot(x, z) < (0.052 - -y * 0.04) * k || Math.hypot(x, y, z) < 0.052 * k ? skin : null;
    // the fist: closed knuckles forward-in, the thumb over them
    if (sq(x / (0.04 * fk)) + sq((y + 0.285) / 0.05) + sq((z - 0.002) / (0.05 * fk)) < 1) return skin; // a round mitten of a fist
    if (y > -0.305 && y < -0.26 && x > 0.032 * fk && x < 0.047 * fk && z > -0.035 && z < 0.025) return skD;
    return null;
  });
  return v.smooth(SMOOTH);
}
function thighModel(L: Look) {
  const v = new Carver(BODY), O = OUTFITS[L.sex][L.outfit]!, k = bodyOf(L).leg;
  const c = O.legs === "bare" ? SKINS[L.skin]!.rgb : O.legRgb(L);
  v.fill([-0.1, -0.44, -0.1], [0.1, 0.04, 0.1], (x, y, z) => (Math.hypot(x, z) < (0.092 + y * 0.04) * k ? c : null));
  return v.smooth(SMOOTH);
}
function shinModel(L: Look) {
  const v = new Carver(BODY), O = OUTFITS[L.sex][L.outfit]!, k = bodyOf(L).leg, skin = SKINS[L.skin]!.rgb;
  const legs = O.legRgb(L), foot = O.footRgb, boot = O.feet === "boot";
  v.fill([-0.08, -0.49, -0.19], [0.08, 0.04, 0.08], (x, y, z) => {
    const r = Math.hypot(x, z);
    if (boot && y < -0.3) { // a boot: the shaft to mid-shin, the foot, a darker sole
      if (y < -0.462) return Math.abs(x) < 0.052 && z > -0.178 && z < 0.058 ? shade(foot, 0.7) : null;
      if (y > -0.41) return r < 0.064 * k ? foot : null;
      if (Math.abs(x) > 0.05 || z < -0.17 || z > 0.055) return null;
      return y < -0.41 + (-0.02 - z) * 0.35 || z > -0.04 ? foot : null;
    }
    if (O.legs === "long") { if (y > -0.41) return r < 0.068 * k ? legs : null; }
    else if (O.legs === "rolled") {
      if (y > -0.17) return r < 0.072 * k ? legs : null;
      if (y > -0.225) return r < 0.078 * k ? O.cuff ?? legs : null;
    }
    if (y > -0.41) return r < (0.056 + (y + 0.22) * 0.06) * k ? skin : null;
    if (O.feet === "shoe") {
      if (y < -0.462) return Math.abs(x) < 0.05 && z > -0.175 && z < 0.055 ? shade(foot, 0.7) : null;
      if (Math.abs(x) > 0.046 || z < -0.168 || z > 0.05) return null;
      return y < -0.425 + (-0.03 - z) * 0.2 || z > -0.04 && y < -0.425 ? foot : r < 0.05 ? skin : null;
    }
    // the foot in its sandal: a sole, a strap over the toes and one round the ankle
    if (y < -0.462) return Math.abs(x) < 0.05 && z > -0.175 && z < 0.055 ? foot : null;
    if (Math.abs(x) > 0.044 || z < -0.165 || z > 0.048) return null;
    if (y > -0.44 && z > -0.04) return r < 0.05 ? (y < -0.425 ? foot : skin) : null;
    if (y < -0.44 + (-0.03 - z) * 0.25) return z > -0.125 && z < -0.095 ? foot : skin;
    return null;
  });
  return v.smooth(SMOOTH);
}
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ───────────────────────── the head ─────────────────────────
function headModel(L: Look, w: Weather) {
  const v = new Carver(FINE), f = L.sex === "f", old = L.age === "old";
  const skin = SKINS[L.skin]!.rgb, skinD = shade(skin, 0.86), hair = HAIR_COLOURS[L.hairColour]!.rgb, hairD = shade(hair, 0.78);
  const beardC = L.hairColour === 2 ? hx("#6b4224") : hair, stache = shade(beardC, 0.5);
  const cy = 0.125, cz = 0.005, rx = f ? 0.088 : 0.092, ry = f ? 0.114 : 0.118, rz = f ? 0.102 : 0.105;
  const jaw = f ? 0.74 : old && L.sex === "m" ? 0.82 : 0.78;
  const rxAt = (y: number) => rx * (jaw + (1 - jaw) * clamp((y - 0.02) / 0.1, 0, 1)); // the jaw is narrower
  const skull = (x: number, y: number, z: number, k = 1) => sq(x / (rxAt(y) * k)) + sq((y - cy) / (ry * k)) + sq((z - cz) / (rz * k));
  const hatKind: HatKind = w.oilskin ? "none" : L.hat ? L.hatKind ?? OUTFITS[L.sex][L.outfit]!.hat : "none";
  const souwester = !!w.oilskin, hatted = souwester || hatKind !== "none";
  /** under a hat, hair stays below its band (a headscarf covers the top and back) */
  const hatCut = (x: number, y: number, z: number) => souwester ? y > 0.17 : hatKind === "scarf" ? y > 0.07 && skull(x, y, z, 1.25) <= 1 && !(z < -0.02 && y < 0.2) : hatted ? y > 0.185 : false;
  v.fill([-0.05, -0.04, -0.05], [0.05, 0.03, 0.05], (x, _y, z) => (Math.hypot(x, z) < 0.045 ? skin : null)); // neck
  // the face's region (bare skin) and the scalp (where hair grows)
  const faceAt = (x: number, y: number, z: number) => (z < -0.025 && y < (f ? 0.19 : 0.18)) || (z < 0.03 && y < 0.07 && Math.abs(x) < 0.07);
  const scalp = (x: number, y: number, z: number) => !faceAt(x, y, z) && (y > 0.15 || (z > 0 && y > 0.05) || (Math.abs(x) > 0.07 && y > 0.1));
  const st = L.hair;
  v.fill([-0.1, 0, -0.11], [0.1, 0.25, 0.12], (x, y, z) => {
    if (skull(x, y, z) > 1) return null;
    if (st === 0) return !faceAt(x, y, z) && y < 0.17 && z > -0.03 && y > 0.06 && !hatCut(x, y, z) ? hair : skin; // a horseshoe of hair round the back
    return scalp(x, y, z) && !hatCut(x, y, z) ? hair : skin;
  });
  // ears
  for (const s of [-1, 1]) v.fill([s > 0 ? 0.06 : -0.11, 0.07, -0.03], [s > 0 ? 0.11 : -0.06, 0.16, 0.04], (x, y, z) => (sq((Math.abs(x) - 0.083) / 0.017) + sq((y - 0.115) / 0.028) + sq((z - 0.008) / 0.02) < 1 ? skin : null)); // rounded ears
  // the hair's volume, outside the skull
  const shell = (k: number, where: (x: number, y: number, z: number) => boolean, c = hair, bump = 0) => v.fill([-0.17, -0.2, -0.17], [0.17, 0.32, 0.25], (x, y, z) => {
    const kk = bump ? k + bump * Math.sin(x * 90) * Math.sin(y * 90 + 1) * Math.sin(z * 90 + 2) : k;
    if (skull(x, y, z) <= 1 || skull(x, y, z, kk) > 1 || !where(x, y, z) || hatCut(x, y, z)) return null;
    return c;
  });
  const top = (x: number, y: number, z: number) => scalp(x, y, z) && !(z < -0.03 && y < 0.19);
  if (st === 1) shell(1.07, top);
  else if (st === 2) { // swept: volume on top, a quiff over the forehead, parted on the left
    shell(1.13, (x, y, z) => top(x, y, z) || (z < 0 && y > 0.18 && y < 0.26), hair);
    v.fill([-0.07, 0.2, -0.13], [0.07, 0.27, -0.03], (x, y, z) => (sq(x / 0.07) + sq((y - 0.22) / 0.04) + sq((z + 0.08) / 0.05) < 1 && !hatCut(x, y, z) && skull(x, y, z) > 1 ? (x < -0.03 && x > -0.045 ? hairD : hair) : null));
  } else if (st === 3) shell(1.16, (x, y, z) => top(x, y, z) || (z < 0 && y > 0.17), hair, 0.05); // curls
  else if (st === 4 || st === 5) { // a bob to the chin, or long hair down the back, with a fringe
    const bottom = st === 4 ? 0.025 : -0.13, long = st === 5;
    shell(1.1, (x, y, z) => top(x, y, z) || (y > 0.165 && z < -0.03 && y < 0.205));
    // the fall: hangs straight down from the widest part of the head (an oval round it), framing the face, the ends
    // turned under
    v.fill([-0.16, bottom, -0.16], [0.16, 0.2, 0.2], (x, y, z) => {
      if (y > 0.17 || skull(x, y, z) <= 1 || hatCut(x, y, z)) return null;
      const under = clamp((bottom + 0.035 - y) / 0.035, 0, 1), flare = long ? 0.012 * clamp((0.06 - y) / 0.15, 0, 1) : 0;
      const Rx = (rx * 1.2 + flare) * (1 - 0.18 * under), Rz = (rz * 1.13 + flare) * (1 - 0.18 * under);
      if (sq(x / Rx) + sq((z - cz - 0.008) / Rz) > 1) return null;
      if (z < cz - rz * 0.25 && Math.abs(x) < rx * (y > 0.1 ? 0.86 : 0.9)) return null; // the face stays open
      if (long && y < 0.02 && z < cz) return null; // (long hair falls behind the shoulders, not over the chest)
      return hair;
    });
  } else if (st === 6 || st === 7) {
    shell(1.06, top);
    if (!hatted) {
      if (st === 6) v.fill([-0.07, 0.17, 0.0], [0.07, 0.31, 0.15], (x, y, z) => (sq(x / 0.056) + sq((y - 0.245) / 0.05) + sq((z - 0.075) / 0.052) < 1 ? hair : null)); // a round bun on the crown
      else { // a ponytail: tied at the back of the crown, falling to the shoulders
        v.rod([0, 0.17, 0.1], [0, 0.12, 0.14], 0.03, hairD);
        v.rod([0, 0.12, 0.14], [0, 0.0, 0.15], 0.028, hair);
        v.rod([0, 0.0, 0.15], [0, -0.07, 0.135], 0.02, hair);
      }
    }
  }
  // the face, painted on the front of the skull (its features pushed out a cell where they stand proud)
  const front = (x: number, y: number) => { const q = 1 - sq(x / rxAt(y)) - sq((y - cy) / ry); return q > 0 ? cz - rz * Math.sqrt(q) : null; };
  const paint = (x0: number, x1: number, y0: number, y1: number, c: RGB, out = 0) => {
    for (let i = Math.round(x0 / FINE); i < Math.round(x1 / FINE); i++) for (let j = Math.round(y0 / FINE); j < Math.round(y1 / FINE); j++) {
      const z = front((i + 0.5) * FINE, (j + 0.5) * FINE); if (z === null) continue;
      const k = Math.floor(z / FINE);
      for (let d = -out; d <= 1; d++) v.cell(i, j, k + d, c);
    }
  };
  /** an oval patch of the face (cells whose centres fall inside it) */
  const oval = (x: number, y: number, rx: number, ry: number, c: RGB, out = 0) => {
    for (let i = Math.floor((x - rx) / FINE); i <= Math.ceil((x + rx) / FINE); i++) for (let j = Math.floor((y - ry) / FINE); j <= Math.ceil((y + ry) / FINE); j++) {
      const px = (i + 0.5) * FINE, py = (j + 0.5) * FINE;
      if (sq((px - x) / rx) + sq((py - y) / ry) <= 1) paint(px - FINE / 2, px + FINE / 2, py - FINE / 2, py + FINE / 2, c, out);
    }
  };
  const eye = EYES[L.eyes]!.rgb, dark: RGB = [0.1, 0.08, 0.07], browC = L.hairColour >= 6 ? shade(hair, 0.85) : shade(hair, 0.7);
  for (const s of [-1, 1]) {
    // the eyes: tall dark ovals tinted by their colour, a white glint up toward the outside (the cozy-game look)
    const ex = s * 0.035;
    oval(ex, 0.12, 0.016, 0.019, mix(eye, dark, 0.6));
    paint(s > 0 ? 0.04 : -0.05, s > 0 ? 0.05 : -0.04, 0.125, 0.135, WHITE);
    if (f) paint(s > 0 ? 0.03 : -0.06, s > 0 ? 0.06 : -0.03, 0.14, 0.15, dark); // lashes over the eye, flicking out
    // brows, well above the eyes: a thin line, a soft line standing a little proud, or a bushy one
    const bx0 = s > 0 ? 0.02 : -0.05;
    if (L.brows === 0) paint(bx0, bx0 + 0.03, 0.16, 0.168, browC);
    else if (L.brows === 1) paint(bx0, bx0 + 0.03, 0.158, 0.168, browC, 1);
    else paint(s > 0 ? 0.017 : -0.057, s > 0 ? 0.057 : -0.017, 0.155, 0.175, browC, 1);
    if (L.blush) oval(s * 0.058, 0.09, 0.016, 0.009, mix(skin, hx("#e98a80"), 0.5));
    if (old) paint(s > 0 ? 0.06 : -0.07, s > 0 ? 0.07 : -0.06, 0.12, 0.13, skinD); // crow's feet
  }
  if (old) paint(-0.03, 0.03, 0.188, 0.195, skinD); // a line across the brow
  const nose = skin; // (a bump, not a patch of colour: it reads as a soft nose in the light)
  if (L.nose === 0) paint(-0.01, 0.01, 0.095, 0.115, nose, 1);
  else if (L.nose === 1) { paint(-0.01, 0.01, 0.092, 0.115, nose, 1); paint(-0.006, 0.006, 0.096, 0.108, nose, 2); }
  else { paint(-0.02, 0.02, 0.09, 0.12, nose, 1); paint(-0.01, 0.01, 0.09, 0.11, nose, 2); }
  // the mouth: a little smile (under a moustache it is hidden)
  const lip = LIPS[L.lips]!.rgb ?? mix(skin, hx("#9a4a3e"), 0.55);
  paint(-0.02, 0.02, 0.07, 0.08, lip); paint(-0.03, -0.02, 0.08, 0.09, lip); paint(0.02, 0.03, 0.08, 0.09, lip); // (cells either side of the middle line)
  // facial hair
  const bd = L.beard;
  if (bd === 1) { // stubble: the jaw and upper lip shaded
    const stub = mix(skin, beardC, 0.45);
    v.fill([-0.1, -0.02, -0.12], [0.1, 0.1, 0.06], (x, y, z) => skull(x, y, z) <= 1 && skull(x, y, z, 0.9) > 1 && z < 0.03 && y < 0.068 + Math.max(0, Math.abs(x) - 0.04) * 1.2 && !(y > 0.062 && Math.abs(x) < 0.028) ? stub : null);
    paint(-0.03, 0.03, 0.08, 0.09, stub);
  }
  if (bd >= 5) { // a beard round the jaw: short and close, or big and deep
    const big = bd === 6, ry2 = big ? 0.115 : 0.08, rz2 = big ? 0.09 : 0.072, yc = big ? 0.03 : 0.05;
    v.fill([-0.12, -0.09, -0.15], [0.12, 0.14, 0.06], (x, y, z) => {
      const ax = Math.abs(x);
      if (sq(x / (big ? 0.1 : 0.094)) + sq((y - yc) / ry2) + sq((z + 0.045) / rz2) <= 1 && y < 0.074 + Math.max(0, ax - 0.03) * 1.4 && z < 0.045 && !(y > 0.055 && ax < 0.03 && !big)) return beardC;
      if (ax > 0.06 && y > 0.06 && y < 0.14 && z < -0.012 && skull(x, y, z, 1.12) <= 1 && skull(x, y, z) > 1) return beardC; // sideburns
      return null;
    });
  }
  if (bd === 4) v.fill([-0.04, -0.03, -0.14], [0.04, 0.07, -0.02], (x, y, z) => (skull(x, y, z, 1.1) <= 1 && skull(x, y, z) > 1 && Math.abs(x) < 0.03 - Math.max(0, 0.02 - y) * 0.4 && y < 0.062 ? beardC : null)); // a goatee
  if (bd === 2 || bd === 4) { // a plain moustache over the lip
    const mz = (x: number) => -0.124 + sq(x) * 4.2;
    v.rod([-0.03, 0.085, mz(0.03)], [0.03, 0.085, mz(0.03)], 0.009, stache);
    for (const s of [-1, 1]) v.rod([s * 0.03, 0.085, mz(0.03)], [s * 0.042, 0.074, mz(0.042)], 0.007, stache);
  }
  if (bd === 3 || bd === 6) { // the curly moustache: a thick bar under the nose, each end curling up and round in the air
    const mz = (x: number) => (bd === 6 ? -0.137 : -0.126) + sq(x) * 4.2;
    for (const s of [-1, 1]) {
      const pts: [number, number][] = [[0, 0.086], [0.03, 0.084], [0.055, 0.08], [0.078, 0.079], [0.097, 0.086], [0.106, 0.1], [0.1, 0.113], [0.088, 0.114], [0.083, 0.104], [0.091, 0.098]];
      for (let i = 0; i + 1 < pts.length; i++) {
        const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!, th = i < 3 ? 0.012 : i < 5 ? 0.009 : 0.006;
        v.rod([s * x0, y0, mz(x0)], [s * x1, y1, mz(x1)], th, stache);
      }
    }
  }
  // the hat
  if (souwester) { // a yellow sou'wester, the brim long down the back of the neck
    v.fill([-0.22, 0.1, -0.22], [0.22, 0.3, 0.26], (x, y, z) => {
      const dz = z - cz, r = Math.hypot(x, dz), back = r > 1e-6 ? Math.max(0, dz / r) : 0;
      const brimR = 0.165 + 0.06 * back, brimY = 0.185 - Math.max(0, r - 0.1) * (0.12 + 0.6 * back);
      if (r > 0.1 && r < brimR && y >= brimY && y < brimY + 0.014) return Math.floor(r / 0.03) & 1 ? OIL : OIL_D;
      const cr = 0.112;
      if (r < cr && y >= 0.17 && y < 0.18 + 0.1 * Math.sqrt(Math.max(0, 1 - sq(r / cr)))) return y < 0.2 ? OIL_D : OIL;
      return null;
    });
  } else if (hatKind === "straw" || hatKind === "sunhat") {
    const sun = hatKind === "sunhat", R = sun ? 0.24 : 0.205, ribbon: RGB = sun ? pick(L, L.top, hx("#f0c23a")) : hx("#2b4579");
    const straw: RGB = hx("#e0c27a"), strawD: RGB = hx("#c4a35e");
    v.fill([-0.26, 0.15, -0.26], [0.26, 0.3, 0.26], (x, y, z) => {
      const r = Math.hypot(x, z - cz), weave = (y > 0.205 ? Math.floor(y / 0.02) : Math.floor(r / 0.025)) & 1 ? straw : strawD;
      const brimY = 0.19 - Math.max(0, r - 0.15) * (sun ? 0.35 : 0.25);
      if (r < R && y >= brimY && y < brimY + 0.014) return weave;
      const t = (sun ? 0.275 : 0.29) - Math.max(0, r - 0.07) * 0.4, cr = 0.108 - (y - 0.19) * 0.12;
      if (y >= 0.19 && y < t && r < cr) return y < 0.222 && r > cr - 0.016 ? ribbon : weave;
      return null;
    });
  } else if (hatKind === "cap" || hatKind === "captain") { // a flat cap, or a captain's cap: a crown, a band and a peak
    const capt = hatKind === "captain", crown: RGB = capt ? WHITE : pick(L, undefined, hx("#7a5a3c")), bandC: RGB = capt ? hx("#1d1d22") : hx("#5e4430");
    v.fill([-0.14, 0.15, -0.2], [0.14, 0.29, 0.15], (x, y, z) => {
      const r = Math.hypot(x, (z - cz) * (capt ? 1 : 0.92)), base = 0.18 + Math.max(0, z) * 0.15;
      if (z < -0.06 && y >= 0.175 && y < 0.19 && Math.abs(x) < 0.085 && z > -0.165 + sq(x) * 6) return bandC; // the peak
      if (y < base || r > 0.118 + (capt ? (y - 0.18) * 0.25 : 0) || skull(x, y, z) <= 1) return null;
      const topY = capt ? 0.27 : 0.25 - Math.max(0, -z) * 0.25;
      if (y > topY) return null;
      if (capt && y < base + 0.03) return y < base + 0.008 ? BRASS : bandC;
      return crown;
    });
  } else if (hatKind === "scarf") { // a headscarf over the top and back, knotted at the nape
    const sc = pick(L, L.top, hx("#c0452f")), scD = shade(sc, 0.8);
    v.fill([-0.13, 0.04, -0.13], [0.13, 0.27, 0.16], (x, y, z) => {
      if (skull(x, y, z) <= 1 || skull(x, y, z, 1.12) > 1 || (z < -0.02 && y < 0.2) || y < 0.07) return null;
      return Math.abs(y - 0.19) < 0.006 ? scD : sc;
    });
    v.fill([-0.04, 0.02, 0.09], [0.04, 0.1, 0.15], (x, y, z) => (sq(x / 0.035) + sq((y - 0.07) / 0.03) + sq((z - 0.115) / 0.025) < 1 ? scD : null));
  }
  return v.smooth({ ...SMOOTH, err: SMOOTH.err * 0.45 }); // (finer on the face, which is seen up close)
}

// ───────────────────────── all the parts ─────────────────────────
export type PartName = "hips" | "chest" | "head" | "armR" | "foreR" | "armL" | "foreL" | "thighR" | "shinR" | "thighL" | "shinL";
const cache = new Map<string, Float32Array>();
const cached = (key: string, make: () => Float32Array) => { let m = cache.get(key); if (!m) { m = make(); cache.set(key, m); } return m; };
const wKey = (w: Weather) => (w.oilskin ? "o" : w.jumper ? "j" : "");
/** the 11 part meshes of a look (character.ts order), each in its own space, cozy proportions applied */
export function buildParts(L: Look, w: Weather = {}): Float32Array[] {
  const body = `${L.sex}${L.age}${L.outfit}|${L.skin}|${L.top ?? ""}|${L.legs ?? ""}`, wk = wKey(w);
  const headK = `${L.sex}${L.age}|${L.skin}|${L.hair}|${L.hairColour}|${L.beard}|${L.eyes}|${L.brows}|${L.nose}|${L.lips}|${L.blush}|${L.hat ? L.hatKind ?? OUTFITS[L.sex][L.outfit]!.hat : "-"}|${L.top ?? ""}|${w.oilskin ? "o" : ""}`;
  const hips = cached(`hips|${body}|${wk}`, () => hipsModel(L, w));
  const chest = cached(`chest|${body}|${wk}`, () => chunky(chestModel(L, w), 1, L.sex === "m" && L.age === "old" ? 1.06 : 1.02));
  const head = cached(`head|${headK}`, () => chunky(headModel(L, w), 1.2));
  const arm = cached(`arm|${body}|${wk}`, () => upperArmModel(L, w));
  const fore = cached(`fore|${body}|${wk}`, () => forearmModel(L, w));
  const thigh = cached(`thigh|${body}`, () => thighModel(L));
  const shin = cached(`shin|${body}`, () => shinModel(L));
  return [hips, chest, head, arm, fore, arm, fore, thigh, shin, thigh, shin];
}
/** a short label for a look ("Young woman, Sundress") */
export const describe = (L: Look) => `${L.age === "old" ? "Old" : "Young"} ${L.sex === "m" ? "man" : "woman"}, ${OUTFITS[L.sex][L.outfit]!.name}`;
