/**
 * Weapons, armor and the skills that grow with them, for a land with something to fight (medieval/).
 *
 *  - `GEAR`: every weapon and piece of armor. A weapon belongs to a class (`WEAPON_CLASSES`: swords, spears, axes and maces,
 *    knives, great weapons, things to throw, bows),
 *    and each class is one tool in the kit (game/kit.ts), whichever of its weapons you carry. Armor goes on the head,
 *    the body, the legs, the back (a cloak) and the arm (a shield).
 *  - `SKILLS`: one for each class, and one for shooting from the saddle. They grow by use: with the harm you do, and
 *    more for what you bring down. A practice post teaches the first two levels, the rest is learnt in the woods.
 *  - Weapons wear with every blow that strikes, and break (`Arms.strain`). A broken one stays yours, in the pack, until a blacksmith
 *    mends it or you do (`SKILLS.mend`).
 *  - `Arms`: what you wield and wear and what you have learnt; it works out a blow (`blow`), a shot (`shot`), what a
 *    bite does to you (`bitten`) and how much it all weighs.
 *
 * What you own is kept with your deeds (`PlaceCtx.has`, `gain`), by the piece's id, so anything in the world can hand
 * you a piece. The models are farm/armory.ts. Kept in localStorage "island-arms-1".
 */
import { setting } from "./setting";
import { nums } from "./nums";
import { carvedRune, THOUGHT_LEARNS, WIN_HARM } from "./runes";
import type { ToolId } from "./kit";
import type { PlaceCtx, Row } from "./places";

export type WeaponClass = "sword" | "seax" | "spear" | "waraxe" | "great" | "throw" | "bow";
export type Slot = "head" | "body" | "legs" | "back" | "shield";
export type SkillId = WeaponClass | "saddle" | "mend";
/** what can be smeared on a blade and on arrowheads: how many times the harm, and for how long (s). A land fills it (medieval/terms.ts) */
export const COATS: Record<string, { harm: number; secs: number }> = {};
export const CLASSES: WeaponClass[] = ["sword", "seax", "spear", "waraxe", "great", "throw", "bow"];
export const SLOTS: Slot[] = ["head", "body", "legs", "back", "shield"];

type Base = { id: string; name: string; icon: string; blurb: string;
  /** 0: yours from the start */
  price: number;
  /** nobody sells it: you make it (game/making.ts) */
  made?: boolean;
  /** won, and not to be had for coins (its price is only what it is worth) */
  won?: boolean;
  /** what is left of a second one, when you find another (else iron, by what it is worth) */
  scrap?: readonly [string, number] };
export type Weapon = Base & { cls: WeaponClass;
  /** what a blow takes (an arrow from a full draw of the hunting bow: 1); for a bow, how many times an arrow's harm */
  harm: number;
  /** how far from an animal's side it reaches (m), the time from one blow to the next (s), and how long a blow stops it (s) */
  reach: number; secs: number; stun: number;
  /** a bow: the seconds to a full draw; one made for the saddle is as quick there */
  draw?: number; saddle?: boolean;
  /** how many blows it stands (none told: by its price, `lastsOf`) */
  lasts?: number;
  /** a bow: an arrow that goes past close by is not heard */
  quiet?: boolean;
  /** it takes both hands: no shield */
  both?: boolean;
  /** the barrow-dead do not get up from it (medieval/dead.ts) */
  lays?: boolean };
export type Armor = Base & { slot: Slot;
  /** the share of a bite it takes; a shield: how often it stops one from in front */
  guard: number;
  /** how much slower you go in it (a share) */
  weight: number;
  /** a cloak: the share of your steps' sound that still gets out */
  hush?: number };
export type Gear = Weapon | Armor;
export const isWeapon = (g: Gear): g is Weapon => "cls" in g;

const W = (id: string, cls: WeaponClass, name: string, icon: string, price: number, harm: number, reach: number, secs: number, stun: number, blurb: string, more: Partial<Weapon> = {}): Weapon => ({ id, cls, name, icon, price, harm, reach, secs, stun, blurb, ...(cls === "great" ? { both: true } : {}), ...more });
const A = (id: string, slot: Slot, name: string, icon: string, price: number, guard: number, weight: number, blurb: string, more: Partial<Armor> = {}): Armor => ({ id, slot, name, icon, price, guard, weight, blurb, ...more });
export const GEAR: Gear[] = [
  W("arming-sword", "sword", "Arming sword", "⚔️", 0, 0.75, 1.75, 0.46, 0.9, "Quick, and good at everything"),
  W("longsword", "sword", "Longsword", "🗡️", 260, 1.15, 2.1, 0.56, 0.9, "Longer and heavier, for both hands", { both: true }),
  W("barrow-sword", "sword", "Barrow blade", "🗡️", 320, 1.05, 1.9, 0.5, 1.0, "Old iron out of the mounds. The dead don't get up from it", { made: true, lays: true }),
  W("hewing-sword", "sword", "Hewing sword", "⚔️", 130, 0.95, 1.75, 0.52, 1.2, "One edge, and heavy toward the point. It bites deep"),
  W("grave-sword", "sword", "Grave sword", "🗡️", 90, 0.9, 1.85, 0.5, 0.9, "One of the barrow-dead held it for a very long time", { won: true, scrap: ["Barrow iron", 1], lasts: 60 }),
  W("river-sword", "sword", "River sword", "🗡️", 300, 1.1, 1.9, 0.43, 0.9, "Steel folded till it runs like water. Nobody makes these now", { won: true }),
  W("ring-sword", "sword", "Ring sword", "🗡️", 420, 1.3, 1.95, 0.5, 1.1, "Gold and garnets, and a ring a jarl swore on", { won: true }),
  W("flint-knife", "seax", "Flint knife", "⟦seax⟧", 12, 0.4, 1.2, 0.34, 0.4, "Sharp as glass, and about as strong", { made: true, lasts: 45 }),
  W("seax", "seax", "Seax", "⟦seax⟧", 60, 0.55, 1.3, 0.33, 0.5, "The knife everybody carries. It cuts bread as well"),
  W("war-seax", "seax", "War seax", "⟦seax⟧", 190, 0.8, 1.5, 0.37, 0.6, "As long as your forearm, with one good edge", { won: true }),
  W("smiths-seax", "seax", "Dwarf-made seax", "⟦seax⟧", 310, 0.95, 1.4, 0.32, 0.7, "Black iron and gold runes. It has never been sharpened, and never needed it", { won: true }),
  W("boar-spear", "spear", "Boar spear", "🔱", 90, 0.85, 2.7, 0.62, 0.8, "Keeps teeth at a distance"),
  W("winged-spear", "spear", "Winged spear", "🔱", 240, 1.2, 3.0, 0.64, 1.0, "A long blade with wings below it, made for riders too"),
  W("flint-spear", "spear", "Flint spear", "🔱", 30, 0.65, 2.5, 0.64, 0.7, "Flint on an ash pole, bound with rawhide", { made: true, lasts: 45 }),
  W("serpent-spear", "spear", "Serpent spear", "🔱", 230, 1.35, 3.1, 0.62, 1.1, "A splinter of the world serpent on an ash pole: nothing holds a point like it", { made: true }),
  W("hewing-spear", "spear", "Hewing spear", "🔱", 270, 1.15, 2.8, 0.58, 1.1, "A blade like a short sword's on a long shaft: it cuts as well as it stabs", { won: true }),
  W("oak-club", "waraxe", "Oak club", "⟦greatclub⟧", 15, 0.7, 1.5, 0.78, 1.3, "A root end and a good swing", { made: true, lasts: 50 }),
  W("grave-axe", "waraxe", "Grave axe", "🪓", 70, 1.0, 1.65, 0.82, 1.4, "Rust, and an edge under the rust. Its owner may want it back", { won: true, scrap: ["Barrow iron", 1], lasts: 60 }),
  W("bearded-axe", "waraxe", "Bearded axe", "⟦beardaxe⟧", 150, 1.1, 1.65, 0.72, 1.4, "Light and hooked: quicker than it looks"),
  W("war-axe", "waraxe", "War axe", "🪓", 120, 1.2, 1.7, 0.85, 1.5, "Slow, and it hits hard"),
  W("mace", "waraxe", "Flanged mace", "🔨", 250, 1.5, 1.6, 0.9, 2.4, "Nothing gets up quickly from this"),
  W("troll-maul", "waraxe", "Troll maul", "🔨", 420, 2.0, 1.9, 1.05, 3, "Two heartstones on an ash pole, for both hands. It hums when you swing it", { made: true, both: true }),
  W("jotun-axe", "waraxe", "Jotun axe", "🪓", 320, 1.9, 2.0, 1.1, 2.6, "A giant child's hatchet. It takes both arms", { won: true }),
  W("smiths-hammer", "waraxe", "Dwarf hammer", "🔨", 340, 1.6, 1.55, 0.86, 2.8, "Short in the haft, and it lands where you look", { won: true }),
  W("dane-axe", "great", "Dane axe", "⟦daneaxe⟧", 300, 1.75, 2.5, 1.0, 1.8, "A long haft and a broad, thin blade. Stand well back, friends too"),
  W("long-hammer", "great", "Long hammer", "⟦longhammer⟧", 280, 1.65, 2.3, 1.05, 3, "Whatever it meets sits down for a while", { made: true }),
  W("kings-glaive", "great", "King's jawbone", "⟦glaive⟧", 460, 2.1, 2.8, 1.05, 1.8, "The king under the hill made it of something's jaw. The dead stay down for it", { won: true, lays: true, scrap: ["Hacksilver", 4] }),
  W("troll-club", "great", "Troll's tree", "⟦greatclub⟧", 200, 1.8, 2.4, 1.2, 3, "Mossback's club, less the end you couldn't lift", { won: true, scrap: ["Wood", 4] }),
  W("oar-scythe", "great", "Oar scythe", "⟦glaive⟧", 260, 1.9, 2.9, 1.1, 1.4, "Longshanks lashed a scythe to an oar. It works, too", { won: true }),
  W("boulder-club", "great", "Boulder club", "⟦greatclub⟧", 280, 2.2, 2.2, 1.35, 3.6, "Cragjaw's idea of a hammer", { won: true, scrap: ["Stone", 5] }),
  W("rime-club", "great", "Rime club", "⟦greatclub⟧", 480, 2.4, 2.4, 1.35, 3.6, "Off a frost giant. There is ice in the grain, and it doesn't melt", { won: true }),
  W("throwing-axe", "throw", "Throwing axes", "⟦throwaxe⟧", 80, 1.0, 1.35, 0.6, 1.0, "Three of them, light and well balanced"),
  W("javelin", "throw", "Javelins", "⟦javelin⟧", 45, 0.8, 1.9, 0.6, 0.7, "Three short spears with a feather at the back"),
  W("harpoon", "throw", "Whaler's harpoons", "⟦harpoon⟧", 220, 1.45, 2.1, 0.7, 1.6, "Barbed bone on a heavy shaft, out of Saltwick", { won: true, scrap: ["Rope", 1] }),
  W("hunting-bow", "bow", "Hunting bow", "🏹", 0, 1, 0, 0, 0, "Light and easy to draw", { draw: 0.9 }),
  W("longbow", "bow", "Yew longbow", "🏹", 280, 1.45, 0, 0, 0, "The hardest hitter, slow to draw, and awkward on a horse", { draw: 1.25 }),
  W("horn-bow", "bow", "Horn bow", "🏹", 240, 1.15, 0, 0, 0, "Short and springy: made for the saddle", { draw: 0.8, saddle: true }),
  W("watch-bow", "bow", "Watchman's bow", "🏹", 210, 1.25, 0, 0, 0, "A broad flat bow, kept dry at the top of a tower", { draw: 0.8, won: true }),
  W("elf-bow", "bow", "Elf bow", "🏹", 260, 1, 0, 0, 0, "Light as a reed. A shot that misses goes by unheard", { draw: 0.6, quiet: true, made: true }),

  A("kettle-hat", "head", "Kettle hat", "🪖", 60, 0.08, 0, "A broad iron brim"),
  A("mail-coif", "head", "Mail coif", "🪖", 130, 0.12, 0.01, "Rings over head and neck"),
  A("great-helm", "head", "Spectacle helm", "🪖", 280, 0.18, 0.02, "An iron cap with guards round the eyes, and mail at the neck"),
  A("gambeson", "body", "Gambeson", "🥋", 80, 0.18, 0, "A quilted coat: warm, light, and better than nothing"),
  A("hauberk", "body", "Mail hauberk", "🦺", 270, 0.3, 0.04, "Thirty thousand rings, says Godfrey"),
  A("coat-of-plates", "body", "Laced plate coat", "🦺", 540, 0.42, 0.07, "Small iron plates laced together with leather"),
  A("troll-coat", "body", "Troll-hide coat", "🧥", 380, 0.38, 0.02, "Thick as a door and light as one coat: it turns more than mail does", { made: true }),
  A("wolf-hood", "head", "Great wolf hood", "🪖", 300, 0.2, 0, "It looked at people like that when it was alive", { made: true }),
  A("wolf-mantle", "body", "Great wolf mantle", "🧥", 620, 0.46, 0.03, "A plated leather coat under a pelt that turns teeth, and hardly any weight", { made: true }),
  A("leather-greaves", "legs", "Leather greaves", "👢", 45, 0.06, 0, "Boiled hide, laced behind"),
  A("steel-greaves", "legs", "Steel greaves", "👢", 170, 0.12, 0.02, "Wolves go for the legs"),
  A("elf-cloak", "back", "Elf cloak", "⟦cloak⟧", 240, 0, 0, "Grey and green, and never quite where you look", { hush: 0.5, made: true }),
  A("round-shield", "shield", "Round shield", "🛡️", 70, 0.35, 0.01, "Lime boards and an iron boss"),
  A("heater-shield", "shield", "Painted shield", "🛡️", 210, 0.5, 0.02, "A broad round board, painted in a red and gold whorl"),
  A("gilded-shield", "shield", "Gilded shield", "🛡️", 420, 0.58, 0.02, "Black boards under a serpent of sunken gold"),
];
export const gearOf = (id: string) => GEAR.find((g) => g.id === id);
export const WEAPON_CLASSES: Record<WeaponClass, { name: string; icon: string; use: string }> = {
  sword: { name: "Swords", icon: "⚔️", use: "Tap to strike, three cuts in a row. Hold for a heavy blow" },
  seax: { name: "Knives and seaxes", icon: "⟦seax⟧", use: "Tap to stab, quickly. From a crouch, on what hasn't noticed you, it does twice as much" },
  great: { name: "Great weapons", icon: "⟦daneaxe⟧", use: "Tap to swing, with both hands. Hold for a heavy blow. There is no room for a shield" },
  throw: { name: "Throwing weapons", icon: "⟦throwaxe⟧", use: "Hold to aim, let go to throw. Walk up to them to pick them up. Tap to strike close by" },
  spear: { name: "Spears", icon: "🔱", use: "Tap to thrust: the longest reach there is. Hold for a heavy one" },
  waraxe: { name: "Axes and maces", icon: "🪓", use: "Tap to swing: slow, but it stops them. Hold for a heavy blow" },
  bow: { name: "Archery", icon: "🏹", use: "Hold to draw, drag to aim, let go to shoot" },
};

// ───────────────────────── skills ─────────────────────────
/** what has to be learnt for each level */
export const LEARN = [0, 30, 100, 240, 480, 900], MASTER = LEARN.length - 1;
/** how far a practice post or a target takes you */
export const PRACTICE_TO = 2;
/** how much more harm at each level, on foot and off it */
const EDGE = [1, 1, 1.15, 1.15, 1.3, 1.3];
export const SKILLS: Record<SkillId, { name: string; icon: string; how: string; adds: readonly string[] }> = {
  sword: { name: "Swords", icon: "⚔️", how: "Grows as you strike with a sword",
    adds: ["", "Quick hands: cuts follow 15% faster", "Cuts do 15% more", "Riposte: for 3 seconds after a bite your cuts do twice as much", "Cuts do 30% more", "Whirl: every third cut hits everything round you"] },
  seax: { name: "Knives", icon: "⟦seax⟧", how: "Grows as you strike with a knife or a seax",
    adds: ["", "Quick wrist: stabs follow 15% faster", "Stabs do 15% more", "Unseen: three times the harm, not twice, to what hasn't noticed you", "Stabs do 30% more", "Flurry: every third stab leaves it reeling"] },
  great: { name: "Great weapons", icon: "⟦daneaxe⟧", how: "Grows as you swing a great axe, hammer or club",
    adds: ["", "Wide swing: hits everything in front of you", "Blows do 15% more", "Weight behind it: stops them half as long again, and knocks them back", "Blows do 30% more", "Full circle: every blow hits everything round you"] },
  throw: { name: "Throwing", icon: "⟦throwaxe⟧", how: "Grows with every axe or javelin that strikes",
    adds: ["", "Strong arm: they fly a third faster", "Throws do 15% more", "Five in the belt: you carry two more", "Throws do 30% more", "Clean throw: 40% more in the chest or the head"] },
  spear: { name: "Spears", icon: "🔱", how: "Grows as you thrust with a spear",
    adds: ["", "Long arm: you reach 40 cm further", "Thrusts do 15% more", "Set the spear: twice the harm to what is charging you", "Thrusts do 30% more", "Couched: from a galloping horse a thrust does two and a half times as much"] },
  waraxe: { name: "Axes and maces", icon: "🪓", how: "Grows as you swing an axe or a mace",
    adds: ["", "Heavy blow: stops them half as long again", "Blows do 15% more", "Wide swing: hits everything in front of you", "Blows do 30% more", "Finish it: anything more than half beaten falls at once"] },
  bow: { name: "Archery", icon: "🏹", how: "Grows with every arrow that strikes",
    adds: ["", "Steady hand: drawn 15% sooner", "Arrows do 15% more", "Quick draw: drawn 30% sooner", "Arrows do 30% more", "Clean shot: 40% more in the chest or the head"] },
  saddle: { name: "Mounted archery", icon: "🏇", how: "Grows with every arrow that strikes from horseback, and a little as you ride",
    adds: ["", "Sure seat: your aim sways a third less", "You draw as quickly mounted as on foot", "Steady at a trot: hardly any sway below a gallop", "Steady at a gallop: little sway at any pace", "Parting shot: arrows loosed at a gallop do half as much again"] },
  mend: { name: "Mending", icon: "🛠️", how: "Grows as you mend your weapons and make new ones. A blacksmith teaches you to start",
    adds: ["", "Mend weapons yourself, wherever you are, to three fifths of new", "Mending takes half the iron, wood or stone", "What you mend is as good as new", "A light hand: your weapons wear a quarter slower", "Master's edge: what you mend lasts half as long again"] },
};
// ───────────────────────── wear and mending ─────────────────────────
/** how many blows that strike (of a bow: shots) a weapon stands before it breaks: the dearer, the longer; flint, plain wood and grave iron the least */
export const lastsOf = (w: Weapon) => w.lasts ?? Math.min(220, Math.round((w.cls === "bow" ? 120 : w.cls === "throw" ? 110 : 90) + w.price * 0.25));
/** what it is mended with, and how much of that when it is broken */
export const mendsWith = (w: Weapon): readonly [string, number] => [w.cls === "bow" || /^(oak|troll)-club$/.test(w.id) ? "Wood" : /^flint-|^serpent-/.test(w.id) ? "Flint" : w.id === "boulder-club" ? "Stone" : "Iron", w.cls === "bow" ? 4 : Math.min(3, 1 + Math.round(w.price / 200))];
/** a lesson from a blacksmith: his price, and what it teaches */
export const LESSON = 40;
/** the share of new that a beginner's mending gets a weapon back to; a master's */
const PATCHED = 0.6, BETTER = 1.5;
/** what a mended weapon teaches, from broken to new; and a weapon made */
const MENDED = 36, MADE = 15;
export const levelOf = (points: number) => { let l = 0; while (l < MASTER && points >= LEARN[l + 1]!) l++; return l; };

/** one blow as it lands: what the animals' side needs to know of it (layout.ts `Quarry.cut`) */
export type Blow = { harm: number; reach: number; stun: number;
  /** it hits everything within reach: in front, or all round */
  sweep?: "front" | "round";
  /** how many times the harm to what is charging you */
  set?: number;
  /** something more than half beaten falls at once */
  finish?: boolean;
  /** how far it is thrown back (m, something the size of a wolf) */
  push?: number;
  /** the barrow-dead do not get up again from it */
  lays?: boolean };
/** an arrow as it strikes: how many times its usual harm, and how many times again in the chest or the head */
export type Shot = { harm: number; vital: number; /** one that goes past is not heard */ quiet?: boolean; /** no arrow but an axe or a spear, thrown: the barrow-dead feel it as they do a blow; and it stops what it hits so long (s) */ iron?: boolean; stun?: number; lays?: boolean };
/** what a blow or an arrow did: how much harm, whether it fell, and whether it was only practice */
export type Hit = { harm: number; down: boolean; practice?: boolean; /** what fell, by kind */ fell?: string[]; /** a target: how far from its middle (m) */ off?: number };
/** what has just been learnt */
export type Learnt = { id: SkillId; level: number };

/** galloping, as far as shooting and couching go (m/s); a trot */
export const GALLOP = 9.5, TROT = 2.6;

type Save = { hold?: Partial<Record<WeaponClass, string>>; wear?: Partial<Record<Slot, string | null>>; points?: Partial<Record<SkillId, number>>; used?: Record<string, number>; spare?: string | null };
export class Arms {
  /** the weapon carried of each class (null: you have none), and the armor worn */
  hold: Record<WeaponClass, Weapon | null> = { sword: null, seax: null, spear: null, waraxe: null, great: null, throw: null, bow: null };
  wear: Record<Slot, Armor | null> = { head: null, body: null, legs: null, back: null, shield: null };
  /** the shield you used last, while it is in the pack */
  private spare: string | null = null;
  points: Record<SkillId, number> = { sword: 0, seax: 0, spear: 0, waraxe: 0, great: 0, throw: 0, bow: 0, saddle: 0, mend: 0 };
  /** the blows each weapon has struck since it was new or mended, by its id (under 0: a master mended it) */
  private used: Record<string, number> = {};
  private key = `${setting.save}island-arms-1`;
  /** `owned`: the ids you have been given or have bought (your deeds) */
  constructor(private owned: () => ReadonlySet<string>) {}

  has(g: Gear) { return g.price === 0 || this.owned().has(g.id); }
  list() { return GEAR.filter((g) => this.has(g)); }
  load() {
    let s: Save = {};
    try { s = JSON.parse(localStorage.getItem(this.key) ?? "null") ?? {}; } catch { /* a new start */ }
    for (const k of Object.keys(this.points) as SkillId[]) this.points[k] = Math.max(0, +(s.points?.[k] ?? 0) || 0);
    for (const c of CLASSES) { const g = gearOf(s.hold?.[c] ?? ""); this.hold[c] = g && isWeapon(g) && g.cls === c && this.has(g) ? g : null; }
    for (const k of SLOTS) { const g = gearOf(s.wear?.[k] ?? ""); this.wear[k] = g && !isWeapon(g) && g.slot === k && this.has(g) ? g : null; }
    this.used = nums(s.used); for (const k in this.used) if (!gearOf(k)) delete this.used[k];
    this.spare = typeof s.spare === "string" ? s.spare : null;
    this.settle();
  }
  save() {
    const ids = <K extends string>(o: Record<K, Gear | null>) => Object.fromEntries(Object.entries<Gear | null>(o).map(([k, g]) => [k, g?.id ?? null])), points = Object.fromEntries(Object.entries(this.points).map(([k, v]) => [k, Math.round(v * 10) / 10]));
    try { localStorage.setItem(this.key, JSON.stringify({ hold: ids(this.hold), wear: ids(this.wear), points, used: Object.fromEntries(Object.entries(this.used).map(([k, v]) => [k, Math.round(v * 10) / 10])), ...(this.spare ? { spare: this.spare } : {}) })); } catch { /* private mode */ }
  }
  /** a class you own something of has a weapon to hand */
  private settle() { for (const c of CLASSES) this.hold[c] ??= GEAR.find((g): g is Weapon => isWeapon(g) && g.cls === c && this.has(g)) ?? null; }
  /** the tools in the kit these make */
  tools(): ToolId[] { this.settle(); return CLASSES.filter((c) => this.hold[c]); }
  /** a shield you have: the one on your arm, the one you used last, or the best */
  get shield(): Armor | null { const l = this.list().filter((g): g is Armor => !isWeapon(g) && g.slot === "shield"); return this.wear.shield ?? l.find((g) => g.id === this.spare) ?? l.sort((a, b) => b.guard - a.guard)[0] ?? null; }
  /** the shield on your arm (which: that one), or in the pack */
  strap(on: boolean, which?: Armor) { const g = which ?? this.shield; if (g) this.spare = g.id; this.wear.shield = on ? g : null; this.save(); }
  /** does what you carry of this class take both hands */
  both(c: string) { return c === "bow" || !!this.hold[c as WeaponClass]?.both; }
  /** a piece is yours now: carried, or put on if it is better than what you have on (a shield: game/game.ts sees if there is a hand for it) */
  gained(id: string) {
    const g = gearOf(id); if (!g) return null;
    if (isWeapon(g)) this.hold[g.cls] = g; else if (g.slot !== "shield" && (g.guard > (this.wear[g.slot]?.guard ?? 0) || !this.wear[g.slot])) this.wear[g.slot] = g;
    this.save(); return g;
  }
  using(g: Gear) { return isWeapon(g) ? this.hold[g.cls] === g : this.wear[g.slot] === g; }
  /** carry this weapon; put this piece on, or take it off */
  use(g: Gear) { if (isWeapon(g)) this.hold[g.cls] = g; else this.wear[g.slot] = this.wear[g.slot] === g ? null : g; this.save(); }

  level(k: SkillId) { return levelOf(this.points[k]); }
  /** how far to the next level, 0..1 */
  share(k: SkillId) { const l = this.level(k); return l >= MASTER ? 1 : (this.points[k] - LEARN[l]!) / (LEARN[l + 1]! - LEARN[l]!); }
  /** learnt by doing (`practice`: only as far as a post can teach); the new level, if it brought one */
  learn(k: SkillId, points: number, practice = false): Learnt | null {
    const was = this.level(k); if (!(points > 0) || (practice && was >= PRACTICE_TO)) return null;
    if (this.owned().has(carvedRune("thought"))) points *= THOUGHT_LEARNS;
    this.points[k] = practice ? Math.min(LEARN[PRACTICE_TO]!, this.points[k] + points) : this.points[k] + points; this.save();
    const level = this.level(k); return level > was ? { id: k, level } : null;
  }
  /** what a hit teaches */
  static worth(h: Hit) { return h.practice ? 2.5 : h.harm * 8 + (h.down ? 12 : 0); }

  // ── wear and mending ──
  /** how much is left in a weapon: 1 as new, 0 broken (over 1: a master mended it) */
  left(w: Weapon) { return Math.max(0, 1 - (this.used[w.id] ?? 0) / lastsOf(w)); }
  broken(w: Weapon | null | undefined) { return !!w && this.left(w) <= 0; }
  /** the weapon of this class that you carry has struck (or stopped) so many blows: what came of it */
  strain(c: WeaponClass, n = 1): "broke" | "thin" | null {
    const w = this.hold[c]; if (!w || this.broken(w)) return null;
    const was = this.left(w); this.used[w.id] = (this.used[w.id] ?? 0) + n * (this.level("mend") >= 4 ? 0.75 : 1); const now = this.left(w); this.save();
    return now <= 0 ? "broke" : was > 0.2 && now <= 0.2 ? "thin" : null;
  }
  /** another whole one of the class, to take up when one breaks: first one that is held the same way */
  whole(c: WeaponClass) { const w = this.hold[c]; return this.list().filter((g): g is Weapon => isWeapon(g) && g.cls === c && g !== w && !this.broken(g)).sort((a, b) => +(!!b.both === !!w?.both) - +(!!a.both === !!w?.both) || this.left(b) - this.left(a))[0] ?? null; }
  /** how far your own mending gets it: a share of new */
  get mendsTo() { const l = this.level("mend"); return l >= 5 ? BETTER : l >= 3 ? 1 : l >= 1 ? PATCHED : 0; }
  /** what it takes you to mend it as it is now (null: you can't, or it would be no better for it) */
  toMend(w: Weapon): readonly [string, number] | null { const gap = Math.min(1, this.mendsTo) - this.left(w); if (gap < 0.05) return null; const [k, n] = mendsWith(w); return [k, Math.max(1, Math.ceil(n * gap * (this.level("mend") >= 2 ? 0.5 : 1)))]; }
  /** what a blacksmith asks to make it as new (0: there is nothing to do) */
  asks(w: Weapon) { const gap = 1 - this.left(w); return gap < 0.05 ? 0 : Math.max(2, Math.ceil(gap * (8 + w.price * 0.1))); }
  /** mended, by a smith or by you (`own`), who learn by it */
  mend(w: Weapon, own = false): Learnt | null { const gap = Math.max(0, Math.min(1, this.mendsTo) - this.left(w)); this.used[w.id] = own ? lastsOf(w) * (1 - this.mendsTo) : 0; if (this.used[w.id] === 0) delete this.used[w.id]; this.save(); return own ? this.learn("mend", gap * MENDED) : null; }
  /** a weapon came off your own anvil */
  forged(): Learnt | null { return this.learn("mend", MADE); }
  /** a blacksmith showed you how */
  taught(): Learnt | null { return this.learn("mend", Math.max(0, LEARN[1]! - this.points.mend)); }
  /** in words */
  state(w: Weapon) { const l = this.left(w); return l <= 0 ? "Broken" : l >= 0.995 ? (l > 1.02 ? "Better than new" : "As new") : `${Math.max(1, Math.round(l * 100))}% left`; }

  // ── runes (game/runes.ts) ──
  /** how much harder a weapon hits for the rune carved into it */
  private edge(w: Weapon) { return this.owned().has(carvedRune("win", w.id)) ? WIN_HARM : 1; }
  /** `tell`, with what is carved into this one */
  told(g: Gear) { return `${isWeapon(g) ? `${this.state(g)} · ` : ""}${tell(g)}${isWeapon(g) && this.edge(g) > 1 ? ` · Winning rune: ${pct(WIN_HARM - 1)} more harm` : ""}`; }

  // ── fighting ──
  /** the time from one blow to the next (s) */
  secs(c: WeaponClass) { return (this.hold[c]?.secs ?? 0.46) * ((c === "sword" || c === "seax") && this.level(c) >= 1 ? 0.85 : 1); }
  /** a blow now: the `n`th in a row, `riding` so fast (null: on foot), so long `since` you were bitten (s) */
  blow(c: WeaponClass, n: number, riding: number | null, since: number): Blow {
    const w = this.hold[c]!, l = this.level(c), b: Blow = { harm: w.harm * this.edge(w) * EDGE[l]!, reach: w.reach + (riding === null ? 0 : 0.7), stun: w.stun, ...(w.lays ? { lays: true } : {}) };
    if (c === "sword") { if (l >= 3 && since < 3) b.harm *= 2; if (l >= 5 && n % 3 === 2) b.sweep = "round"; }
    if (c === "spear") { if (l >= 1) b.reach += 0.4; if (l >= 3) b.set = 2; if (l >= 5 && (riding ?? 0) >= GALLOP) b.harm *= 2.5; }
    if (c === "waraxe") { if (l >= 1) b.stun *= 1.5; if (l >= 3) b.sweep = "front"; if (l >= 5) b.finish = true; }
    if (c === "seax" && l >= 5 && n % 3 === 2) b.stun = Math.max(b.stun, 2.5);
    if (c === "great") { if (l >= 1) b.sweep = "front"; if (l >= 3) { b.stun *= 1.5; b.push = 0.6; } if (l >= 5) b.sweep = "round"; }
    return b;
  }
  /** how many times the harm a stab does to something that has not noticed you */
  get unseen() { return this.level("seax") >= 3 ? 3 : 2; }
  /** how many you carry to throw; how fast they fly (m/s); and what one does */
  get many() { return this.level("throw") >= 3 ? 5 : 3; }
  get pace() { return this.level("throw") >= 1 ? 28 : 21; }
  cast(): Shot { const w = this.hold.throw!, l = this.level("throw"); return { harm: w.harm * this.edge(w) * EDGE[l]! * 1.15, vital: l >= 5 ? 1.4 : 1, iron: true, stun: w.stun, ...(w.lays ? { lays: true } : {}) }; }
  /** how long a full draw takes (s) */
  drawSecs(mounted: boolean) {
    const w = this.hold.bow, l = this.level("bow"), slow = !mounted || w?.saddle || this.level("saddle") >= 2 ? 1 : 1.3;
    return (w?.draw ?? 0.9) * (l >= 3 ? 0.7 : l >= 1 ? 0.85 : 1) * slow;
  }
  shot(riding: number | null): Shot {
    const l = this.level("bow"), fast = (riding ?? 0) >= GALLOP && this.level("saddle") >= 5;
    const bow = this.hold.bow;
    return { harm: (bow?.harm ?? 1) * (bow ? this.edge(bow) : 1) * EDGE[l]! * (fast ? 1.5 : 1), vital: l >= 5 ? 1.4 : 1, ...(this.hold.bow?.quiet ? { quiet: true } : {}) };
  }
  /** how far the aim sways in the saddle, as a share of half the view */
  sway(speed: number) {
    const l = this.level("saddle"), v = Math.abs(speed), raw = v < 0.4 ? 0.006 : v < TROT ? 0.022 : v < GALLOP ? 0.055 : 0.095;
    return raw * (this.hold.bow?.saddle ? 0.75 : 1) * (l >= 4 ? 0.2 : l >= 3 ? (v < GALLOP ? 0.15 : 0.6) : l >= 1 ? 0.67 : 1);
  }

  // ── being bitten ──
  /** the shield is on your arm with this in hand (a bow and a longsword take both) */
  shielded(tool: string) { const c = CLASSES.find((k) => k === tool); return !!this.wear.shield && !!c && c !== "bow" && !this.hold[c]?.both; }
  /** the share of a bite your armor takes */
  get guard() { return (["head", "body", "legs"] as const).reduce((n, k) => n + (this.wear[k]?.guard ?? 0), 0); }
  /** the share of your steps' sound that gets out (1: all of it) */
  get hush() { return this.wear.back?.hush ?? 1; }
  /** how much slower you go in it (a share) */
  get weight() { return SLOTS.reduce((n, k) => n + (this.wear[k]?.weight ?? 0), 0); }
  /** what a bite does to you (1: with nothing on; 0: the shield took it). `off`: how far round from in front of you it came (rad) */
  bitten(tool: string, off: number, r = Math.random) {
    if (this.shielded(tool) && Math.abs(off) < 1.2 && r() < this.wear.shield!.guard) return 0;
    return 1 - this.guard;
  }
}

/** what is left of another of something you have already: the item, and how many */
export const scrapOf = (g: Gear): readonly [string, number] => g.scrap ?? ["Iron", Math.max(1, Math.min(5, Math.round(g.price / 90)))];
// ───────────────────────── in words, and for sale ─────────────────────────
const pct = (n: number) => `${Math.round(n * 100)}%`, times = (n: number) => `${Math.round(n * 100) / 100}`;
/** what a piece does, in a line */
export function tell(g: Gear): string {
  if (!isWeapon(g) && g.hush) return `Your steps make ${pct(1 - g.hush)} less noise`;
  if (!isWeapon(g)) return g.slot === "shield" ? `Stops ${pct(g.guard)} of bites from in front` : `Takes ${pct(g.guard)} off a bite${g.weight >= 0.01 ? ` · ${pct(g.weight)} slower` : ""}`;
  if (g.cls === "bow") return `Harm ${times(g.harm)} · drawn in ${times(g.draw!)} s${g.saddle ? " · steadier on a horse" : ""}${g.quiet ? " · a miss scares nothing" : ""}`;
  return `Harm ${times(g.harm)} · reach ${times(g.reach)} m · a blow every ${times(g.secs)} s${g.both ? " · both hands" : ""}`;
}
/** the rows of a shop that sells arms (weapons, or armor), `only` some of them if given: bought, a piece is carried or worn at once */
export function armsRows(c: PlaceCtx, what: "weapons" | "armor", only?: readonly string[]): Row[] {
  return GEAR.filter((g) => g.price > 0 && !g.made && !(isWeapon(g) && g.won) && isWeapon(g) === (what === "weapons") && (!only || only.includes(g.id))).map((g): Row => {
    const own = !!c.has?.(g.id);
    return { icon: g.icon, name: own ? g.name : `${g.name} · ${g.price} 🪙`, sub: `${own ? "✓ Yours · " : ""}${tell(g)}. ${g.blurb}`, btn: own ? "" : `Buy ${g.price}`, ok: !own && c.coins() >= g.price, go: () => { if (own || !c.pay(g.price)) return; c.gain?.(g.id); c.sound("bell"); } };
  });
}
