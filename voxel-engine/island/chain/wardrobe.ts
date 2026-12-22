/**
 * How each island's people dress. The islanders share ten characters (folk.ts LOOKS: the farmer, the net mender, the
 * porter...), and every island puts its own clothes, hats and colouring on them, so you can tell by the crowd on
 * the quay where you have landed:
 *
 *  - Carthage: the big southern harbour. Festival blouses, waistcoats, beads and sashes in madder and saffron; olive
 *    to deep skins, dark hair.
 *  - Gull Skerry: the cold northern rock. Roll-necks, oilskin yellow, wellies, beanies and sou'westers; fair skins,
 *    sandy and copper hair, big beards.
 *  - Highfield: the inland farm. Checked shirts, felt and drover's hats, clogs, bodices and aprons in greens and browns.
 *  - Vinara: the white island. Loose linen in white and sea blue, sun hats and flower crowns, sandals or bare feet.
 */
import { LOOKS, type Look } from "./folk";

const hx = (h: string) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255] as const;
type Who = keyof typeof LOOKS;
export type People = Record<Who, Look>;
type Dress = Partial<Look>;
const MEN: Who[] = ["farmer", "farmerB", "fisher", "fisherB", "vintner", "shepherd", "porter"];
/** an island's clothes, dealt out to its men and women in turn, and its people's skins and hair (looks.ts lists) */
type Style = { men: Dress[]; women: Dress[]; skins: number[]; hair: number[] };

const STYLE: Record<string, Style> = {
  porto: {
    skins: [3, 4, 2, 5, 3, 8], hair: [0, 1, 0, 0, 1],
    men: [
      { topKind: "waistcoat", top: hx("#8a2f35"), legKind: "long", legs: hx("#4a3f35"), shoe: "sandal", hatKind: "felt", hatRgb: hx("#b85a3a"), neck: "kerchief", neckRgb: hx("#e0a93c") },
      { topKind: "shirt", top: hx("#e8c987"), legKind: "rolled", legs: hx("#74405f"), shoe: "sandal", hatKind: "bandana", hatRgb: hx("#b8392e") },
      { topKind: "breton", top: hx("#b8392e"), legKind: "rolled", legs: hx("#2f4470"), shoe: "bare", hatKind: "scarf", hatRgb: hx("#e0a93c") },
      { topKind: "vest", top: hx("#efe6d0"), legKind: "long", legs: hx("#7a4b2a"), shoe: "sandal", hat: false, neck: "beads", neckRgb: hx("#3f9aa0") },
    ],
    women: [
      { topKind: "blouse", top: hx("#b8392e"), legKind: "ruffle", legs: hx("#74405f"), shoe: "sandal", hatKind: "scarf", hatRgb: hx("#e0a93c"), neck: "beads", neckRgb: hx("#e0a93c") },
      { topKind: "blouse", top: hx("#e0a93c"), legKind: "pleats", legs: hx("#b85a3a"), shoe: "sandal", hat: false, neck: "beads", neckRgb: hx("#3f9aa0"), earrings: 2 },
      { topKind: "bodice", top: hx("#74405f"), legKind: "skirt", legs: hx("#8a2f35"), shoe: "sandal", hatKind: "scarf", hatRgb: hx("#efe6d0"), neck: "beads" },
    ],
  },
  skerry: {
    skins: [0, 1, 0, 1], hair: [8, 9, 8, 5, 9],
    men: [
      { topKind: "jumper", top: hx("#2b3a5e"), legKind: "long", legs: hx("#4a4f5c"), shoe: "welly", shoeRgb: hx("#33383a"), hatKind: "souwester", hatRgb: hx("#e8b52c") },
      { topKind: "jumper", top: hx("#e4dac2"), legKind: "long", legs: hx("#34405a"), shoe: "welly", hatKind: "beanie", hatRgb: hx("#a23f2e") },
      { topKind: "peacoat", top: hx("#34405a"), legKind: "long", legs: hx("#5a5348"), shoe: "boot", hatKind: "bobble", hatRgb: hx("#7fa0b0"), neck: "scarf", neckRgb: hx("#a23f2e") },
      { topKind: "dungarees", top: hx("#e8b52c"), legKind: "long", legs: hx("#e8b52c"), shoe: "welly", shoeRgb: hx("#33383a"), hatKind: "beanie", hatRgb: hx("#34405a") },
    ],
    women: [
      { topKind: "jumper", top: hx("#a23f2e"), legKind: "skirt", legs: hx("#34405a"), shoe: "welly", hatKind: "scarf", hatRgb: hx("#e9e6dc"), neck: "none" },
      { topKind: "jumper", top: hx("#5f8a94"), legKind: "long", legs: hx("#4a4f5c"), shoe: "welly", hatKind: "bobble", hatRgb: hx("#e9e6dc"), neck: "scarf", neckRgb: hx("#d9a441") },
      { topKind: "peacoat", top: hx("#4c5a52"), legKind: "skirt", legs: hx("#3a3f4a"), shoe: "boot", hatKind: "beanie", hatRgb: hx("#d9a441") },
    ],
  },
  highfield: {
    skins: [1, 2, 7, 1], hair: [2, 3, 4, 2, 5],
    men: [
      { topKind: "check", top: hx("#6f8a4a"), legKind: "long", legs: hx("#6b5a44"), shoe: "boot", hatKind: "drover", hatRgb: hx("#7a5236"), neck: "kerchief", neckRgb: hx("#c9ae7c") },
      { topKind: "check", top: hx("#b85a3a"), legKind: "long", legs: hx("#5a4a3a"), shoe: "clog", hatKind: "straw" },
      { topKind: "dungarees", top: hx("#efe6d0"), legKind: "long", legs: hx("#55708a"), shoe: "boot", hatKind: "felt", hatRgb: hx("#6b5a34") },
      { topKind: "waistcoat", top: hx("#3f6346"), legKind: "long", legs: hx("#6b4a34"), shoe: "clog", hatKind: "drover", hatRgb: hx("#4a3f2f") },
    ],
    women: [
      { topKind: "bodice", top: hx("#6f8a4a"), legKind: "apron", legs: hx("#7a5236"), shoe: "clog", hatKind: "straw" },
      { topKind: "check", top: hx("#c9793a"), legKind: "apron", legs: hx("#3f6346"), shoe: "clog", hatKind: "scarf", hatRgb: hx("#efe6d0") },
      { topKind: "bodice", top: hx("#8a4a42"), legKind: "apron", legs: hx("#5a4a3a"), shoe: "boot", hatKind: "scarf", hatRgb: hx("#c9ae7c") },
    ],
  },
  vinara: {
    skins: [3, 2, 7, 3, 4], hair: [0, 1, 0, 2, 1],
    men: [
      { topKind: "shirt", top: hx("#f4f0e4"), legKind: "rolled", legs: hx("#2f6ea5"), shoe: "sandal", hatKind: "sunhat" },
      { topKind: "tee", top: hx("#7fb0d0"), legKind: "rolled", legs: hx("#efe6d0"), shoe: "bare", hatKind: "straw", neck: "kerchief", neckRgb: hx("#2f6ea5") },
      { topKind: "shirt", top: hx("#cfe0e8"), legKind: "shorts", legs: hx("#c9ae7c"), shoe: "sandal", hatKind: "bucket", hatRgb: hx("#f4f0e4") },
      { topKind: "vest", top: hx("#f4f0e4"), legKind: "rolled", legs: hx("#74405f"), shoe: "bare", hatKind: "beret", hatRgb: hx("#2f6ea5") },
    ],
    women: [
      { topKind: "strap", top: hx("#f4f0e4"), legKind: "skirt", legs: hx("#2f6ea5"), shoe: "sandal", hatKind: "sunhat" },
      { topKind: "strap", top: hx("#7fb0d0"), legKind: "pleats", legs: hx("#f4f0e4"), shoe: "bare", hatKind: "flowers" },
      { topKind: "blouse", top: hx("#f4f0e4"), legKind: "skirt", legs: hx("#74405f"), shoe: "sandal", hatKind: "scarf", hatRgb: hx("#2f6ea5") },
    ],
  },
};

const made = new Map<string, People>();
/** the ten characters as they are on an island (a section of one dresses like the whole) */
export function peopleOf(isle: string): People {
  const id = isle.split("-")[0]!, got = made.get(id), S = STYLE[id];
  if (got) return got;
  if (!S) return LOOKS;
  let m = 0, w = 0, n = 0;
  const out = Object.fromEntries((Object.keys(LOOKS) as Who[]).map((k) => {
    const L = LOOKS[k], man = MEN.includes(k), d = man ? S.men[m++ % S.men.length]! : S.women[w++ % S.women.length]!, i = n++;
    return [k, { ...L, ...d, hat: d.hat ?? true, skin: S.skins[i % S.skins.length]!, hairColour: L.hairColour === 6 || L.hairColour === 7 ? L.hairColour : S.hair[i % S.hair.length]! }];
  })) as People;
  made.set(id, out);
  return out;
}
/** clothes of an island for anyone else there (the k-th person: a customer, the market's teller) */
export function dressed(isle: string, k: number, L: Look): Look {
  const S = STYLE[isle.split("-")[0]!]; if (!S) return L;
  const l = L.sex === "m" ? S.men : S.women;
  return { ...L, hat: true, ...l[k % l.length]!, skin: S.skins[k % S.skins.length]!, hairColour: L.hairColour >= 6 && L.hairColour <= 7 ? L.hairColour : S.hair[k % S.hair.length]! };
}
