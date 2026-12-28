/**
 * How a person looks: the player's own character (made in the character creator, creator.ts) and every islander.
 *
 * A `Look` is a few small numbers and names (body, age, skin, hair, facial hair, face, and what they wear from hat to
 * shoes), so it saves in a line of JSON. Everything fits everybody: there is one list of hair, beards, hats and
 * clothes for men and women alike, and `sex` only picks the body underneath. `buildParts` turns a look into eleven
 * low-poly parts (head.ts, clothes.ts), cached by what they depend on, so changing the hair rebuilds only the head.
 *
 * Part spaces follow character.ts (y up, facing −z, right hand +x): hips at 0.95, chest from the waist, head from
 * the neck, limbs hanging from their joints.
 */
import { setting } from "../game/setting";
import { chestModel, forearm, hipsModel, shinModel, thighModel, upperArmModel } from "./clothes";
import { weathered } from "./gear";
import { headModel } from "./head";
import { hx, type RGB } from "./lowmesh";
import { HEAD, NECK, TOON, chunky } from "./style";

export type { RGB };

// ───────────────────────── the options ─────────────────────────
export type Sex = "m" | "f";
export type Age = "young" | "old";
export type HatKind = "none" | "straw" | "sunhat" | "cap" | "captain" | "scarf" | "beanie" | "bobble" | "beret" | "bucket" | "felt" | "drover" | "bandana" | "flowers" | "tricorn" | "souwester" | "earflaps" | "harvest" | "vine" | "turban";
export type TopKind = "breton" | "shirt" | "dungarees" | "captain" | "strap" | "bodice" | "waistcoat" | "jumper" | "tee" | "check" | "peacoat" | "vest" | "blouse" | "snowknit" | "smock" | "wavetop" | "tunic";
export type LegKind = "rolled" | "long" | "shorts" | "skirt" | "dots" | "apron" | "pleats" | "ruffle" | "striped" | "plaid" | "wave" | "sirwal";
export type ShoeKind = "sandal" | "boot" | "shoe" | "welly" | "clog" | "bare";
export type NeckKind = "none" | "kerchief" | "scarf" | "beads";
export type Look = {
  name: string;
  /** which body is underneath (it limits nothing: every option below fits both) */
  sex: Sex; age: Age;
  /** the body type, its place in BUILDS (left out: Medium), and how tall, as a share of the usual height (left out: 1) */
  build?: number; height?: number;
  /** where the head sits on the neck, in cm from the usual place: up (+) or down, forward (+) or back (left out: 0) */
  headUp?: number; headFwd?: number;
  /** a whole outfit to start from. `kit` is its place in OUTFITS; looks made before there was one list have only
   * `outfit`, 0..2 of the three their body had then */
  outfit: number; kit?: number;
  /** wear a hat */
  hat: boolean;
  skin: number; hair: number; hairColour: number; beard: number;
  eyes: number; brows: number; nose: number; lips: number; blush: boolean;
  /** the face's shape, its place in FACES (left out: as `faceOf` says) */
  face?: number;
  /** the facial hair's colour, its place in HAIR_COLOURS (left out: the hair's own) */
  beardColour?: number;
  /** long lashes (left out: as the body had them before this was a choice) */
  lashes?: boolean;
  glasses?: number; earrings?: number;
  /** pieces and colours chosen instead of the outfit's own */
  topKind?: TopKind; top?: RGB; legKind?: LegKind; legs?: RGB; shoe?: ShoeKind; shoeRgb?: RGB; hatKind?: HatKind; hatRgb?: RGB; neck?: NeckKind; neckRgb?: RGB;
};
/** what the weather has them wearing over their clothes (game/weather.ts) */
export type Weather = { jumper?: boolean; oilskin?: boolean; armored?: boolean;
  /** armor over it all (game/arms.ts, by id; armory.ts): on the head, the body and the legs, and a shield (on the arm when a hand weapon is held) */
  helm?: string; body?: string; legs?: string; shield?: string };

// (these lists are saved by place: add to the end, never in the middle. `order` is how the creator shows them)
/** body types, for either body at either age: how much wider (or narrower) than the usual one each measurement is, and
 * how the belly comes out (its share of the usual one, and how much is added, m) */
type Build = { name: string; waist: number; chest: number; depth: number; belly: [number, number]; hip: number; arm: number; leg: number; neck: number };
export const BUILDS: Build[] = [
  { name: "Medium", waist: 1, chest: 1, depth: 1, belly: [1, 0], hip: 1, arm: 1, leg: 1, neck: 1 },
  { name: "Slim", waist: 0.82, chest: 0.87, depth: 0.85, belly: [0.15, 0], hip: 0.86, arm: 0.78, leg: 0.81, neck: 0.92 },
  { name: "Athletic", waist: 0.95, chest: 1.14, depth: 1.06, belly: [0.15, 0], hip: 0.97, arm: 1.22, leg: 1.08, neck: 1.1 },
  { name: "Stocky", waist: 1.17, chest: 1.13, depth: 1.14, belly: [0.9, 0.02], hip: 1.12, arm: 1.17, leg: 1.14, neck: 1.12 },
  { name: "Round", waist: 1.37, chest: 1.13, depth: 1.16, belly: [0.55, 0.092], hip: 1.27, arm: 1.12, leg: 1.16, neck: 1.1 },
];
export const BUILD_ORDER = [1, 0, 2, 3, 4];
/** how short and how tall anyone can be (shares of the usual height), and that height in cm */
export const HEIGHTS = { min: 0.88, max: 1.1, cm: 175 };
/** how tall a look is, as a share of the usual height (always in range, whatever a save or a friend's game says) */
export const heightOf = (L: Look) => (typeof L.height === "number" && Number.isFinite(L.height) ? Math.max(HEIGHTS.min, Math.min(HEIGHTS.max, L.height)) : 1);
export const SKINS: { name: string; rgb: RGB }[] = [
  { name: "Fair", rgb: [0.96, 0.81, 0.70] }, { name: "Light", rgb: [0.93, 0.73, 0.59] }, { name: "Warm", rgb: [0.87, 0.65, 0.49] },
  { name: "Olive", rgb: [0.77, 0.57, 0.41] }, { name: "Brown", rgb: [0.61, 0.41, 0.29] }, { name: "Deep", rgb: [0.45, 0.29, 0.21] },
  { name: "Porcelain", rgb: [0.98, 0.88, 0.81] }, { name: "Golden", rgb: [0.90, 0.69, 0.47] }, { name: "Chestnut", rgb: [0.53, 0.34, 0.24] }, { name: "Ebony", rgb: [0.35, 0.23, 0.18] },
];
export const HAIR_COLOURS: { name: string; rgb: RGB }[] = [
  { name: "Black", rgb: [0.13, 0.11, 0.11] }, { name: "Dark brown", rgb: [0.25, 0.15, 0.09] }, { name: "Brown", rgb: [0.42, 0.27, 0.15] },
  { name: "Auburn", rgb: [0.55, 0.24, 0.12] }, { name: "Ginger", rgb: [0.82, 0.44, 0.17] }, { name: "Blonde", rgb: [0.90, 0.76, 0.47] },
  { name: "Grey", rgb: [0.62, 0.62, 0.60] }, { name: "White", rgb: [0.91, 0.90, 0.87] },
  { name: "Sandy", rgb: [0.68, 0.51, 0.31] }, { name: "Copper", rgb: [0.70, 0.32, 0.14] }, { name: "Sea blue", rgb: [0.20, 0.46, 0.66] }, { name: "Teal", rgb: [0.16, 0.55, 0.52] },
  { name: "Rose", rgb: [0.86, 0.45, 0.56] }, { name: "Plum", rgb: [0.46, 0.25, 0.48] },
];
export const HAIRS = ["Balding", "Cropped", "Swept", "Curly", "Bob", "Long", "Bun", "Ponytail", "Buzz cut", "Side part", "Afro", "Locs", "Braid", "Two braids", "Pixie", "Top knot", "Wavy", "Shoulder curls", "Mullet", "Puffs", "Bald", "Mohawk", "Slicked back"];
export const HAIR_ORDER = [20, 0, 8, 1, 9, 2, 22, 14, 3, 10, 21, 18, 4, 17, 5, 16, 11, 6, 15, 7, 12, 13, 19];
export const BEARDS = ["None", "Stubble", "Moustache", "Curly moustache", "Goatee", "Short beard", "Big beard", "Walrus", "Mutton chops", "Sailor's beard", "Van Dyke", "Wizard beard", "Forked beard", "Braided beard", "Soul patch"];
export const BEARD_ORDER = [0, 1, 14, 2, 3, 7, 4, 10, 8, 9, 5, 6, 12, 13, 11];
export const EYES: { name: string; rgb: RGB }[] = [
  { name: "Brown", rgb: [0.42, 0.25, 0.13] }, { name: "Hazel", rgb: [0.58, 0.43, 0.17] }, { name: "Blue", rgb: [0.27, 0.52, 0.84] },
  { name: "Green", rgb: [0.27, 0.6, 0.35] }, { name: "Grey", rgb: [0.52, 0.58, 0.64] }, { name: "Amber", rgb: [0.80, 0.52, 0.14] }, { name: "Violet", rgb: [0.50, 0.38, 0.74] },
];
export const BROWS = ["Thin", "Soft", "Bushy", "Extra bushy", "None"];
/** the colour of the facial hair, its place in HAIR_COLOURS */
export const beardDye = (L: Look) => (HAIR_COLOURS[L.beardColour ?? -1] ? L.beardColour! : L.hairColour);
/** face shapes (looks from before there was a choice have none: a square jaw for a man, an oval for a woman) */
export const FACES = ["Round", "Oval", "Square jaw", "Chiselled", "Heart", "Long", "Full cheeks"];
export const FACE_ORDER = [2, 3, 1, 0, 4, 5, 6];
export const faceOf = (L: Look) => (FACES[L.face ?? -1] ? L.face! : L.sex === "f" ? 1 : 2);
export const NOSES = ["Button", "Round", "Big", "Long", "Upturned"];
export const LIPS: { name: string; rgb: RGB | null }[] = [{ name: "Natural", rgb: null }, { name: "Rose", rgb: [0.78, 0.33, 0.38] }, { name: "Berry", rgb: [0.55, 0.16, 0.25] }, { name: "Coral", rgb: [0.88, 0.42, 0.32] }];
export const GLASSES = ["None", "Round", "Square", "Dark", "Eye patch"];
export const EARRINGS = ["None", "Studs", "Hoops", "Drops"];

/** sold on one island only (game: the market's ✨ Only here tab): where, and for how much */
type Special = { isle?: IsleOf; price?: number; icon?: string; blurb?: string };
export type IsleOf = "porto" | "skerry" | "highfield" | "vinara";
export const HATS: ({ kind: HatKind; name: string } & Special)[] = [
  { kind: "none", name: "No hat" }, { kind: "straw", name: "Straw hat" }, { kind: "sunhat", name: "Sun hat" }, { kind: "cap", name: "Flat cap" }, { kind: "captain", name: "Captain's cap" }, { kind: "scarf", name: "Headscarf" },
  { kind: "beanie", name: "Beanie" }, { kind: "bobble", name: "Bobble hat" }, { kind: "beret", name: "Beret" }, { kind: "bucket", name: "Bucket hat" }, { kind: "felt", name: "Felt hat" }, { kind: "drover", name: "Drover's hat" },
  { kind: "bandana", name: "Bandana" }, { kind: "flowers", name: "Flower crown" }, { kind: "tricorn", name: "Tricorn" }, { kind: "souwester", name: "Sou'wester" },
  { kind: "earflaps", name: "Earflap hat", isle: "skerry", price: 35, icon: "🧢", blurb: "Knitted, with flaps to tie down in a gale" }, { kind: "harvest", name: "Harvest hat", isle: "highfield", price: 35, icon: "👒", blurb: "Straw, with wheat ears and poppies in the band" },
  { kind: "vine", name: "Vine wreath", isle: "vinara", price: 40, icon: "🍇", blurb: "Vine leaves and ripe grapes" }, { kind: "turban", name: "Wrapped turban", isle: "porto", price: 45, icon: "👳", blurb: "Striped cloth, held by a gold pin" },
];
type Piece<K> = { kind: K; name: string; rgb: RGB } & Special;
export const TOPS: Piece<TopKind>[] = [
  { kind: "breton", name: "Striped top", rgb: hx("#2c4a8a") }, { kind: "tee", name: "T-shirt", rgb: hx("#5f9a94") }, { kind: "vest", name: "Vest", rgb: hx("#efe6d0") }, { kind: "strap", name: "Strappy top", rgb: hx("#f0c23a") },
  { kind: "shirt", name: "Linen shirt", rgb: hx("#ece3cb") }, { kind: "check", name: "Checked shirt", rgb: hx("#c4523f") }, { kind: "blouse", name: "Festival blouse", rgb: hx("#b8392e") }, { kind: "bodice", name: "Laced bodice", rgb: hx("#7d9a6a") },
  { kind: "waistcoat", name: "Waistcoat", rgb: hx("#6b4a34") }, { kind: "dungarees", name: "Dungarees", rgb: hx("#ece3cb") }, { kind: "jumper", name: "Roll-neck", rgb: hx("#e4dac2") }, { kind: "captain", name: "Captain's jacket", rgb: hx("#2b3f6b") }, { kind: "peacoat", name: "Pea coat", rgb: hx("#34405a") },
  { kind: "snowknit", name: "Snowflake jumper", rgb: hx("#33507a"), isle: "skerry", price: 60, icon: "🧶", blurb: "A white star yoke, knitted by the net menders" }, { kind: "smock", name: "Embroidered smock", rgb: hx("#e9dfc4"), isle: "highfield", price: 55, icon: "🌼", blurb: "Farm linen, stitched with red and gold flowers" },
  { kind: "wavetop", name: "Sea wave top", rgb: hx("#2f6ea5"), isle: "vinara", price: 55, icon: "🌊", blurb: "White linen with a running wave round it" }, { kind: "tunic", name: "Purple tunic", rgb: hx("#6b2f63"), isle: "porto", price: 80, icon: "👘", blurb: "Real Punic purple, edged in gold" },
];
export const LEGS: Piece<LegKind>[] = [
  { kind: "rolled", name: "Rolled trousers", rgb: hx("#ab5938") }, { kind: "long", name: "Trousers", rgb: hx("#4d6a8c") }, { kind: "shorts", name: "Shorts", rgb: hx("#b99b6b") }, { kind: "skirt", name: "Skirt", rgb: hx("#4f7a78") },
  { kind: "pleats", name: "Pleated skirt", rgb: hx("#8a4a42") }, { kind: "dots", name: "Dotted skirt", rgb: hx("#f0c23a") }, { kind: "apron", name: "Skirt and apron", rgb: hx("#7a5236") }, { kind: "ruffle", name: "Festival skirt", rgb: hx("#b8392e") },
  { kind: "striped", name: "Striped wool trousers", rgb: hx("#5a6470"), isle: "skerry", price: 45, icon: "👖", blurb: "Thick wool in broad stripes" }, { kind: "plaid", name: "Plaid skirt", rgb: hx("#4f6b3c"), isle: "highfield", price: 45, icon: "🌾", blurb: "Woven from the plateau's own wool" },
  { kind: "wave", name: "Island skirt", rgb: hx("#f1ede2"), isle: "vinara", price: 45, icon: "💠", blurb: "White, with sea blue bands" }, { kind: "sirwal", name: "Baggy trousers", rgb: hx("#b85a3a"), isle: "porto", price: 50, icon: "👖", blurb: "Loose and cool, with gold cuffs" },
];
export const SHOES: Piece<ShoeKind>[] = [
  { kind: "sandal", name: "Sandals", rgb: hx("#734726") }, { kind: "shoe", name: "Shoes", rgb: hx("#6a4a34") }, { kind: "boot", name: "Boots", rgb: hx("#4f3727") }, { kind: "welly", name: "Wellies", rgb: hx("#4a6b4a") }, { kind: "clog", name: "Clogs", rgb: hx("#c9a26a") }, { kind: "bare", name: "Barefoot", rgb: hx("#734726") },
];
export const NECKS: Piece<NeckKind>[] = [{ kind: "none", name: "Nothing", rgb: hx("#c2301f") }, { kind: "kerchief", name: "Neckerchief", rgb: hx("#c2301f") }, { kind: "scarf", name: "Woolly scarf", rgb: hx("#d9902f") }, { kind: "beads", name: "Beads", rgb: hx("#3f9aa0") }];
/** dyes for clothes and hats */
export const DYES: { name: string; rgb: RGB }[] = [
  ["Cream", "#efe6d0"], ["Sand", "#c9ae7c"], ["Sunflower", "#f0c23a"], ["Orange", "#d9802f"], ["Terracotta", "#b85a3a"], ["Red", "#b8392e"], ["Rose", "#d98a96"], ["Plum", "#74405f"], ["Lavender", "#9a8cc0"],
  ["Sky", "#7fb0d0"], ["Blue", "#2f5a9a"], ["Navy", "#2b3a5e"], ["Teal", "#2f7f80"], ["Sage", "#7d9a6a"], ["Forest", "#3f6346"], ["Brown", "#6b4a34"], ["Grey", "#77777a"], ["Black", "#2c2a2e"],
].map(([name, h]) => ({ name: name!, rgb: hx(h!) }));

/** whole outfits: a quick way to dress, for anybody */
type Kit = { name: string; icon: string; top: TopKind; topRgb?: string; legs: LegKind; legRgb?: string; shoe: ShoeKind; shoeRgb?: string; hat: HatKind; hatRgb?: string; neck?: NeckKind; neckRgb?: string; /** the skirt matches the top (a dress) */ dress?: boolean; /** made of one island's own clothes */ isle?: IsleOf };
export const OUTFITS: Kit[] = [
  { name: "Fisherman", icon: "🎣", top: "breton", legs: "rolled", shoe: "sandal", hat: "straw", neck: "kerchief" },
  { name: "Farmer", icon: "🌾", top: "dungarees", legs: "long", shoe: "boot", hat: "cap" },
  { name: "Captain", icon: "⚓", top: "captain", legs: "long", legRgb: "#ebe5d6", shoe: "boot", shoeRgb: "#38302c", hat: "captain" },
  { name: "Deckhand", icon: "🦀", top: "breton", topRgb: "#b8392e", legs: "rolled", legRgb: "#2f4470", shoe: "sandal", hat: "scarf" },
  { name: "Sundress", icon: "🌻", top: "strap", legs: "dots", shoe: "sandal", shoeRgb: "#8a5a30", hat: "sunhat", dress: true },
  { name: "Market", icon: "🧺", top: "bodice", legs: "apron", shoe: "boot", hat: "none" },
  { name: "Sailor", icon: "⛵", top: "jumper", legs: "long", legRgb: "#2f3a52", shoe: "boot", hat: "beanie" },
  { name: "Harbour", icon: "🌊", top: "peacoat", legs: "long", legRgb: "#5a5348", shoe: "boot", hat: "cap", hatRgb: "#4a4f5c", neck: "scarf" },
  { name: "Festival", icon: "🎉", top: "blouse", legs: "ruffle", shoe: "shoe", hat: "flowers", neck: "beads" },
  { name: "Vintner", icon: "🍇", top: "waistcoat", topRgb: "#74405f", legs: "long", legRgb: "#4a3f35", shoe: "shoe", hat: "felt" },
  { name: "Beach", icon: "🏖️", top: "tee", legs: "shorts", shoe: "sandal", hat: "bucket" },
  { name: "Drover", icon: "🐑", top: "check", legs: "long", legRgb: "#6b5a44", shoe: "boot", hat: "drover", neck: "kerchief", neckRgb: "#2f7f80" },
  { name: "Pirate", icon: "🏴‍☠️", top: "waistcoat", topRgb: "#7a2f2a", legs: "rolled", legRgb: "#3a3633", shoe: "boot", shoeRgb: "#38302c", hat: "tricorn", neck: "kerchief", neckRgb: "#2c2a2e" },
  { name: "Gardener", icon: "🌷", top: "dungarees", topRgb: "#d98a96", legs: "long", legRgb: "#5f8a6a", shoe: "welly", hat: "sunhat", hatRgb: "#5f8a6a" },
  { name: "Gull Skerry", icon: "❄️", top: "snowknit", legs: "striped", shoe: "boot", hat: "earflaps", isle: "skerry" },
  { name: "Highfield", icon: "🌾", top: "smock", legs: "plaid", shoe: "clog", hat: "harvest", isle: "highfield" },
  { name: "Vinara", icon: "🍇", top: "wavetop", legs: "wave", shoe: "sandal", hat: "vine", isle: "vinara" },
  { name: "Carthage", icon: "🐘", top: "tunic", legs: "sirwal", shoe: "sandal", hat: "turban", isle: "porto" },
];
/** an outfit's place in OUTFITS (older looks have only their body's three) */
export const kitOf = (L: Look) => { const n = L.kit ?? (L.sex === "f" ? 3 : 0) + L.outfit; return OUTFITS[n] ? n : 0; };
/** what a look wears, piece by piece: its own choices, else its outfit's */
export function wearOf(L: Look) {
  const o = OUTFITS[kitOf(L)]!, own = (h?: string) => (h ? hx(h) : undefined);
  const T = TOPS.find((x) => x.kind === (L.topKind ?? o.top)) ?? TOPS[0]!, G = LEGS.find((x) => x.kind === (L.legKind ?? o.legs)) ?? LEGS[0]!, S = SHOES.find((x) => x.kind === (L.shoe ?? o.shoe)) ?? SHOES[0]!, K = NECKS.find((x) => x.kind === (L.neck ?? o.neck ?? "none")) ?? NECKS[0]!;
  const top = L.top ?? (T.kind === o.top ? own(o.topRgb) : undefined) ?? T.rgb;
  const legs = L.legs ?? (G.kind === o.legs ? (o.dress && T.kind === o.top ? top : own(o.legRgb)) : undefined) ?? G.rgb;
  const hat = L.hat ? HATS.find((x) => x.kind === (L.hatKind ?? o.hat))?.kind ?? "none" : "none";
  return {
    top: { kind: T.kind, rgb: top }, legs: { kind: G.kind, rgb: legs }, shoes: { kind: S.kind, rgb: L.shoeRgb ?? (S.kind === o.shoe ? own(o.shoeRgb) : undefined) ?? S.rgb },
    hat, hatRgb: L.hatRgb ?? (hat === o.hat ? own(o.hatRgb) : undefined), neck: K.kind, neckRgb: L.neckRgb ?? (K.kind === o.neck ? own(o.neckRgb) : undefined) ?? K.rgb,
  };
}

/** the player as Christian first drew him: a burly old fisherman with a big brown beard and a curly moustache */
export const DEFAULT_LOOK: Look = { name: "", sex: "m", age: "old", outfit: 0, hat: true, skin: 2, hair: 1, hairColour: 2, beard: 6, eyes: 0, brows: 2, nose: 2, lips: 0, blush: false };
/** the look with every number in range, so one saved by another version of the game (or sent by a friend's) still draws */
export function tidy(L: Look): Look {
  const n = (v: unknown, len: number, d = 0) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < len ? v : d);
  const c = (v: unknown) => (Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && x >= 0 && x <= 1) ? (v as unknown as RGB) : undefined);
  return {
    ...L, sex: L.sex === "f" ? "f" : "m", age: L.age === "young" ? "young" : "old", build: n(L.build, BUILDS.length), height: heightOf(L), headUp: headUpOf(L), headFwd: headFwdOf(L), face: faceOf(L), outfit: n(L.outfit, 3), kit: L.kit === undefined ? undefined : n(L.kit, OUTFITS.length),
    skin: n(L.skin, SKINS.length, 2), hair: n(L.hair, HAIRS.length, 1), hairColour: n(L.hairColour, HAIR_COLOURS.length, 2), beard: n(L.beard, BEARDS.length), beardColour: HAIR_COLOURS[L.beardColour ?? -1] ? L.beardColour : undefined, eyes: n(L.eyes, EYES.length), brows: n(L.brows, BROWS.length, 1),
    nose: n(L.nose, NOSES.length, 1), lips: n(L.lips, LIPS.length), glasses: n(L.glasses, GLASSES.length), earrings: n(L.earrings, EARRINGS.length), top: c(L.top), legs: c(L.legs), shoeRgb: c(L.shoeRgb), hatRgb: c(L.hatRgb), neckRgb: c(L.neckRgb),
  };
}
/** the same person on the other body or at another age: everything they chose stays as it was */
export const withBody = (sex: Sex, age: Age, from: Look): Look => ({ ...from, kit: kitOf(from), lashes: from.lashes ?? from.sex === "f", sex, age });
/** a random look (the creator's dice, and islanders) from a seed in 0..1 steps: anything goes with anybody */
export function randomLook(rnd: () => number, sex?: Sex, age?: Age): Look {
  const r = (n: number) => Math.floor(rnd() * n), from = <T>(a: readonly T[]) => a[r(a.length)]!;
  const s: Sex = sex ?? (rnd() < 0.5 ? "m" : "f"), a: Age = age ?? (rnd() < 0.5 ? "young" : "old"), old = a === "old", all = <K extends { isle?: IsleOf }>(l: readonly K[]) => l.filter((x) => !x.isle), kit = OUTFITS.indexOf(from(all(OUTFITS)));  // (one island's own clothes have to be bought)
  const L: Look = {
    name: "", sex: s, age: a, outfit: 0, kit, hat: rnd() < 0.6, skin: r(SKINS.length), hair: r(HAIRS.length),
    hairColour: old && rnd() < 0.6 ? 6 + r(2) : rnd() < 0.88 ? from([0, 1, 2, 3, 4, 5, 8, 9]) : 10 + r(4),
    beard: rnd() < (s === "m" ? 0.6 : 0.08) ? 1 + r(BEARDS.length - 1) : 0,
    eyes: r(EYES.length), brows: r(3), nose: r(NOSES.length), lips: rnd() < 0.4 ? 1 + r(LIPS.length - 1) : 0, blush: rnd() < 0.5, lashes: rnd() < (s === "f" ? 0.8 : 0.2),
    glasses: rnd() < 0.2 ? 1 + r(GLASSES.length - 1) : 0, earrings: rnd() < 0.3 ? 1 + r(EARRINGS.length - 1) : 0,
  };
  if (rnd() < 0.45) L.top = from(DYES).rgb;
  if (rnd() < 0.3) L.legs = from(DYES).rgb;
  if (rnd() < 0.35) { L.topKind = from(all(TOPS)).kind; L.legKind = from(all(LEGS)).kind; }
  if (L.hat && rnd() < 0.4) L.hatKind = from(all(HATS).slice(1)).kind;
  L.build = r(BUILDS.length); L.height = Math.round((HEIGHTS.min + (HEIGHTS.max - HEIGHTS.min) * (rnd() + rnd()) / 2) * 100) / 100; L.face = r(FACES.length); // (last, so a seed's other picks stay as they were)
  return L;
}

// ───────────────────────── saving the player's look ─────────────────────────
const KEY = "cozy-island-look-1";
/** the pieces bought on one island only, by kind (a hat, a top or a bottom) */
const CLOSET = `${setting.save}island-wardrobe-1`;
export type Garment = HatKind | TopKind | LegKind;
const closet = (): string[] => { try { const l = JSON.parse(localStorage.getItem(CLOSET) ?? "[]"); return Array.isArray(l) ? l : []; } catch { return []; } };
/** every piece sold on one island only, and how it is put on */
export const SPECIALS: { kind: Garment; name: string; isle: IsleOf; price: number; icon: string; blurb: string; wear: Partial<Look> }[] = [
  ...HATS.map((p) => ({ ...p, wear: { hat: true, hatKind: p.kind, hatRgb: undefined } })), ...TOPS.map((p) => ({ ...p, wear: { topKind: p.kind, top: undefined } })), ...LEGS.map((p) => ({ ...p, wear: { legKind: p.kind, legs: undefined } })),
].flatMap((p) => (p.isle ? [{ kind: p.kind, name: p.name, isle: p.isle, price: p.price ?? 50, icon: p.icon ?? "👕", blurb: p.blurb ?? "", wear: p.wear as Partial<Look> }] : []));
/** how far the head can be moved on the neck (cm) */
export const HEAD_UP = { min: -3, max: 5 }, HEAD_FWD = { min: -3, max: 3 };
const within = (v: unknown, r: { min: number; max: number }) => (typeof v === "number" && Number.isFinite(v) ? Math.max(r.min, Math.min(r.max, v)) : 0);
export const headUpOf = (L: Look) => within(L.headUp, HEAD_UP), headFwdOf = (L: Look) => within(L.headFwd, HEAD_FWD);
/** may you put this on: anything not sold on one island, or bought there */
export const hasGarment = (k: Garment) => !SPECIALS.some((p) => p.kind === k) || closet().includes(k);
/** is a look wearing this piece */
export const wears = (L: Look, k: Garment) => { const w = wearOf(L); return w.hat === k || w.top.kind === k || w.legs.kind === k; };
export function buyGarment(k: Garment) { try { localStorage.setItem(CLOSET, JSON.stringify([...new Set([...closet(), k])])); } catch { /* no storage */ } }
let mine: Look | null = null;
const listeners = new Set<(l: Look) => void>();
/** the player's saved look, or null before the creator has been used */
export function savedLook(): Look | null {
  if (mine) return mine;
  try { const s = localStorage.getItem(KEY); if (s) mine = tidy({ ...DEFAULT_LOOK, ...JSON.parse(s) } as Look); } catch { /* no storage */ }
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
  /** how far out the thighs hang, how much fuller they are at the top than a plain leg (it tapers off to the knee),
   * and how much the hips draw in towards the waist, at the sides and in front and behind (shares) */
  legX: number; thigh: number; cinch: number; tuck: number;
  /** where the head joins the chest: how high above the waist, and how far behind (+) the middle */
  headY: number; headZ: number;
};
/** the measurements of a look's body, with its body type */
export function bodyOf(L: Look): Body {
  const b = builtBody(L), woman = L.sex === "f", waist = Math.max(...b.w.filter(([y]) => y > 0.05 && y < 0.15).map(([, x]) => x));
  return { ...b, headY: NECK + headUpOf(L) / 100, headZ: -0.035 - headFwdOf(L) / 100, legX: Math.max(woman ? 0.103 : 0.1, 0.092 * b.leg * (1 + (b.thigh - 1) * 0.6)), cinch: woman ? Math.max(0, Math.min(0.22, 1 - (waist * 1.1) / b.hipW)) : 0, tuck: woman ? Math.max(0, Math.min(0.2, 1 - (b.depth + b.bulge + b.belly[0] + 0.012) / b.hipD)) : 0 };
}
type Plain = Omit<Body, "headY" | "headZ">;
/** The Realm's faceted figure (style.ts `TOON`): broad in his shoulders, neck and limbs, her waist drawn in */
function toonBody(L: Look, b: Plain): Plain {
  if (!TOON) return b;
  const woman = L.sex === "f", waist = (y: number) => (y < 0.2 ? (woman ? 0.9 : 0.97) : y < 0.28 ? (woman ? 0.96 : 1.05) : woman ? 1.02 : 1.13);
  return { ...b, w: b.w.map(([y, x]) => [y, x * waist(y)]), depth: b.depth * (woman ? 0.97 : 1.04), belly: [b.belly[0] * 0.85, b.belly[1], b.belly[2]], neck: b.neck * (woman ? 0.9 : 1.14), shoulder: b.shoulder * (woman ? 1.01 : 1.09), arm: b.arm * (woman ? 0.95 : 1.12), leg: b.leg * (woman ? 1.02 : 1.15), hipW: b.hipW, hipD: b.hipD };
}
function builtBody(L: Look): Plain { return toonBody(L, shapedBody(L)); }
function shapedBody(L: Look): Plain {
  const b = plainBody(L), k = BUILDS[L.build ?? 0] ?? BUILDS[0]!, hip = L.sex === "f" && k.hip > 1 ? 1 + (k.hip - 1) * 0.6 : k.hip; // (her hips are wide to begin with)
  if (k === BUILDS[0]) return b;
  const wide = (y: number) => k.waist + (k.chest - k.waist) * Math.max(0, Math.min(1, (y - 0.08) / 0.26)); // (the waist's share low down, the chest's from the armpits up)
  return {
    ...b, w: b.w.map(([y, x]) => [y, x * wide(y)]), depth: b.depth * k.depth, belly: [b.belly[0] * k.belly[0] + k.belly[1], b.belly[1] + (k.belly[1] > 0.05 ? 0.015 : 0), b.belly[2] + (k.belly[1] > 0.05 ? 0.02 : 0)],
    neck: b.neck * k.neck, shoulder: b.shoulder * k.chest, arm: b.arm * k.arm, leg: b.leg * k.leg, hipW: b.hipW * hip, hipD: b.hipD * (1 + (hip - 1) * 0.8),
    stance: b.stance * Math.max(1, k.hip), armOut: b.armOut * (1 + (k.waist - 1) * 0.5) + Math.max(0, k.waist - k.chest) * 0.35,
  };
}
/** a man's thighs are the plain leg; a woman's shoulders are narrower than her hips, and her thighs full at the top */
function plainBody(L: Look): Plain {
  const old = L.age === "old";
  if (L.sex === "m") return old
    ? { w: [[-0.02, 0.185], [0.06, 0.215], [0.12, 0.19], [0.36, 0.23], [0.41, 0.207], [0.46, 0.14]], depth: 0.11, bulge: 0.02, belly: [0.075, 0.1, 0.11], bust: [0, 0, 1], back: 0.035, neck: 0.062, shoulder: 0.225, arm: 1, leg: 1, hipW: 0.18, hipD: 0.135, stoop: 1, stance: 0.12, armOut: 0.17, legX: 0, thigh: 1, cinch: 0, tuck: 0 }
    : { w: [[-0.02, 0.16], [0.1, 0.155], [0.22, 0.18], [0.35, 0.21], [0.41, 0.19], [0.46, 0.12]], depth: 0.095, bulge: 0.015, belly: [0.012, 0.08, 0.1], bust: [0.018, 0.3, 0.06], back: 0.015, neck: 0.055, shoulder: 0.205, arm: 0.92, leg: 0.95, hipW: 0.16, hipD: 0.12, stoop: 0, stance: 0.11, armOut: 0.12, legX: 0, thigh: 1, cinch: 0, tuck: 0 };
  return old
    ? { w: [[-0.02, 0.18], [0.1, 0.16], [0.22, 0.157], [0.34, 0.156], [0.41, 0.137], [0.46, 0.09]], depth: 0.088, bulge: 0.014, belly: [0.03, 0.08, 0.1], bust: [0.045, 0.24, 0.07], back: 0.025, neck: 0.05, shoulder: 0.155, arm: 0.82, leg: 0.9, hipW: 0.206, hipD: 0.147, stoop: 0.6, stance: 0.1, armOut: 0.18, legX: 0, thigh: 1.27, cinch: 0, tuck: 0 }
    : { w: [[-0.02, 0.165], [0.1, 0.132], [0.22, 0.138], [0.34, 0.146], [0.41, 0.128], [0.46, 0.088]], depth: 0.082, bulge: 0.012, belly: [0, 0.08, 0.1], bust: [0.05, 0.27, 0.06], back: 0.01, neck: 0.049, shoulder: 0.146, arm: 0.8, leg: 0.9, hipW: 0.198, hipD: 0.138, stoop: 0, stance: 0.095, armOut: 0.18, legX: 0, thigh: 1.32, cinch: 0, tuck: 0 };
}

// ───────────────────────── all the parts ─────────────────────────
export type PartName = "hips" | "chest" | "head" | "armR" | "foreR" | "armL" | "foreL" | "thighR" | "shinR" | "thighL" | "shinL";
const cache = new Map<string, Float32Array>();
/** (the creator can go through hundreds of looks: the oldest parts are forgotten. Characters keep the ones they wear) */
const cached = (key: string, make: () => Float32Array, skin: RGB) => { let m = cache.get(key); if (!m) { m = make(); if (TOON) weathered(m, skin); if (cache.size > 600) cache.delete(cache.keys().next().value!); cache.set(key, m); } return m; };
/** the 11 part meshes of a look (character.ts order), each in its own space, cozy proportions applied */
export function buildParts(look: Look, w: Weather = {}): Float32Array[] {
  const L = tidy(look), W = wearOf(L), wk = `${w.oilskin ? "o" : w.jumper ? "j" : ""}${w.armored ? "a" : ""}${w.helm ?? ""}`, who = `${L.sex}${L.age}${L.build}|${L.skin}|${wk}`;
  const sk = SKINS[L.skin]!.rgb, top = `${W.top.kind}${W.top.rgb}`, legs = `${W.legs.kind}${W.legs.rgb}`;
  const at = `${L.headUp}/${L.headFwd}`, headK = `${who}|${at}|${L.hair}|${L.hairColour}|${L.beard}|${L.beard ? beardDye(L) : ""}|${L.eyes}|${L.brows}|${L.nose}|${L.face}|${L.lips}|${L.blush}|${L.lashes ?? ""}|${L.glasses}|${L.earrings}|${W.hat}${W.hatRgb ?? ""}|${W.hat === "scarf" || W.hat === "sunhat" ? W.top.rgb : ""}|${W.top.kind === "peacoat" || W.top.kind === "jumper"}`;
  const hips = cached(`hips|${who}|${legs}|${top}`, () => hipsModel(L, w), sk);
  const chest = cached(`chest|${who}|${at}|${top}|${W.top.kind === "dungarees" ? legs : ""}|${W.neck}${W.neckRgb}|${TOON ? `${L.hair}/${L.beard}` : ""}`, () => chunky(chestModel(L, w), 1, L.sex === "m" && L.age === "old" ? 1.06 : 1.02), sk);
  const head = cached(`head|${headK}`, () => chunky(headModel(L, w), HEAD), sk);
  const arm = cached(`arm|${who}|${top}`, () => upperArmModel(L, w), sk);
  const foreR = cached(`foreR|${who}|${top}`, () => forearm(L, w).mesh(), sk), foreL = cached(`foreL|${who}|${top}`, () => forearm(L, w).mirrored().mesh(), sk);
  const thigh = cached(`thigh|${who}|${legs}`, () => thighModel(L), sk);
  const shin = cached(`shin|${who}|${legs}|${W.shoes.kind}${W.shoes.rgb}`, () => shinModel(L), sk);
  return [hips, chest, head, arm, foreR, arm, foreL, thigh, shin, thigh, shin];
}
/** a short label for a look ("Young woman, Sundress") */
export const describe = (L: Look) => `${L.age === "old" ? "Old" : "Young"} ${L.sex === "m" ? "man" : "woman"}, ${OUTFITS[kitOf(L)]!.name}${L.topKind || L.legKind || L.shoe ? " (own style)" : ""}`;
