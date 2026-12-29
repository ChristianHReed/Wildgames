/**
 * What the realm has in place of the islands' things: its lake's fish, its market, its people's news, its festivals and
 * upgrades. The game's own lists (game/) are changed in place, once, after they are loaded and before a game starts.
 */
import { HEALS, JUG, JUG_HOLDS, WAKES, WETS } from "../game/survival";
import { COATS } from "../game/arms";
import { FEED } from "../game/livestock";
import { POUCHED } from "../game/pack";
import { RAW } from "./forage";
import { SPECIES, RODS, type Species } from "../game/catches";
import { LIKES } from "../game/running";
import { ARROW, BOW, LANTERN, PICK, GREATW, SEAX, SPEAR, SWORD, THROWN, WARAXE, TOOLS, ISLE_NAME } from "../game/kit";
import { DEEDS } from "../game/property";
import { CHAPTERS, STEPS_ALL } from "../game/progress";
import { RANKS } from "../game/ranks";
import { PRESERVED, PRICES, SHOP } from "../game/economy";
import { YARD } from "../game/yard";
import { FOOD, ICONS, RECIPES } from "../game/items";
import { addFood, IN_DISH, RAW_FILL, STANDS_IN } from "../game/cook";
import { CURED, KEEPS, SALTS } from "../game/pantry";
import { tellUse } from "../game/things";
import { HOLDS } from "../game/storage";
import { BENCH, MAKES, type Bench, type Make } from "../game/making";
import { ISLE_TITLE } from "../game/festivals";
import { DECOR } from "../game/decor";
import { LIVESTOCK } from "../game/barn";
import { CUSTOMERS } from "../game/customers";
import { GOODS } from "../game/trade";
import { FEST_WANTS, ISLE_PRICES, SEASON_WANTS, SHORT_OF, TRADING } from "../game/demand";
import { classOf, yard } from "../game/fleet";
import { norseBoats } from "./ships";
import { REGULAR, depotId } from "../game/network";
import { GREAT, type GreatSpec } from "../game/orders";
import { HELPERS, ROUTES } from "../game/helpers";
import { SAYS } from "../game/helper-folk";
import { islander } from "../island/chain/folk";
import { TELLERS, SHOP_TALK, ISLE_NEWS, HI, TIP, MEN, WOMEN } from "../game/talk";
import { DEFAULT_LOOK, LEGS, OUTFITS, SPECIALS, TOPS } from "../farm/looks";
import { hex } from "../farm/farm-scene";
import { PELT } from "./ironwood";

export const REALM = "realm", TOWN = "Lakeby";
/** the second town, down the west road, as the market knows it (millford.ts) */
export const MILLFORD = "millford", TOWN2 = "Millwath";
/** the sea port at the river's mouth (saltmouth.ts) */
export const SALTMOUTH = "saltmouth", TOWN3 = "Saltwick";

/** what comes up from the wrecks of Rán's deep, and the name its fishing ground goes by (deep.ts) */
export const GOLD = "Sunken gold", GROUND = "ran";

/** keep only what `ok` in a list the rest of the game holds on to */
const keep = <T>(l: T[], ok: (v: T) => boolean) => { l.splice(0, l.length, ...l.filter(ok)); };
const fill = <T>(l: T[], v: T[]) => { l.splice(0, l.length, ...v); };

// ── the water ── (sea fish off the coast, as in the islands; these in the lake and the rivers)
const c = hex;
// (the sea off the realm's coast is shallower than the islands' deep)
const DEEP: Record<string, number> = { Dorado: 4, Amberjack: 5.5, "Bluefin tuna": 7, Swordfish: 8.5 };
const NOTE: Record<string, string> = { Lobster: "Blue until it's cooked; fetches a fortune", Squid: "Off the coast, at dusk best" };
const sea: Species[] = SPECIES.map((s) => ({ ...s, water: "sea" as const, deep: DEEP[s.name] ?? s.deep, note: NOTE[s.name] ?? s.note }));
// (and the fish of Rán's deep, that live nowhere else: deep.ts)
sea.push(
  { name: "Cod", icon: "🐟", item: "Fish", n: 5, min: 50, max: 130, deep: 8.5, rod: 2, pull: 4, w: 1.6, shape: "fish", rgb: c("#7c7a52"), belly: c("#e9e4cf"), mark: c("#4d4c32"), water: "sea", ground: GROUND, note: "The fish the whole north lives on, out of Rán's deep" },
  { name: "Ling", icon: "🐟", item: "Fish", n: 6, min: 70, max: 180, deep: 8.5, rod: 2, pull: 4, w: 0.9, shape: "eel", rgb: c("#6e6350"), belly: c("#ddd3b8"), note: "As long as an oar. It lives in the wrecks of Rán's deep" },
  { name: "Halibut", icon: "🐟", item: "Fish", n: 12, min: 90, max: 250, deep: 8.5, rod: 3, pull: 5, w: 0.8, shape: "ray", rgb: c("#5c5640"), belly: c("#efebdf"), note: "Flat as a door, and as heavy. Only in Rán's deep" },
);
const fresh: Species[] = [
  // the hand rod: the shallows
  { name: "Roach", icon: "🐟", item: "Fish", min: 12, max: 28, deep: 0, rod: 0, pull: 1, shape: "fish", rgb: c("#8a979c"), belly: c("#e4e6e2"), mark: c("#c2452e"), note: "Silver, with red fins; there's always one" },
  { name: "Perch", icon: "🐟", item: "Fish", min: 15, max: 38, deep: 0.4, rod: 0, pull: 2, shape: "tall", rgb: c("#7d8a3e"), belly: c("#e6dcae"), mark: c("#2f3a22"), note: "Dark stripes and a spiny back" },
  { name: "Bream", icon: "🐟", item: "Fish", min: 25, max: 55, deep: 0.9, rod: 0, pull: 2, shape: "tall", rgb: c("#8c7a4e"), belly: c("#e2d3a4"), note: "Broad as a platter" },
  { name: "Brown trout", icon: "🐟", item: "Fish", n: 2, min: 25, max: 60, deep: 1.3, rod: 0, pull: 3, w: 0.8, shape: "fish", rgb: c("#8a6a38"), belly: c("#ecd9a0"), mark: c("#a8321f"), note: "Red spots; the best the shallows give" },
  { name: "Crayfish", icon: "🦞", item: "Crab", min: 8, max: 14, deep: 0, shallow: 1.6, rod: 0, pull: 1, w: 0.6, shape: "lobster", rgb: c("#5a4a34"), belly: c("#a8845a"), mark: c("#a8522e"), note: "Under the jetty, by the stones" },
  // the cane rod: down to 4 m
  { name: "Tench", icon: "🐟", item: "Fish", n: 2, min: 25, max: 55, deep: 1.2, rod: 1, pull: 3, shape: "tall", rgb: c("#4e5c2c"), belly: c("#b8a04e"), note: "Green and slimy, and very stubborn" },
  { name: "Carp", icon: "🐟", item: "Fish", n: 3, min: 40, max: 90, deep: 1.6, rod: 1, pull: 4, w: 0.7, shape: "tall", rgb: c("#9a7434"), belly: c("#e8cf8a"), note: "The monks breed them; this one got away" },
  { name: "Eel", icon: "🐍", item: "Fish", n: 2, min: 40, max: 100, deep: 1.0, rod: 1, pull: 3, w: 0.6, shape: "eel", rgb: c("#3e3a28"), belly: c("#c9b878"), note: "Good in a stew, hard to hold" },
  // the brass reel: down to 12 m
  { name: "Pike", icon: "🐟", item: "Fish", n: 4, min: 50, max: 120, deep: 2.2, rod: 2, pull: 4, w: 0.7, shape: "long", rgb: c("#5c6e34"), belly: c("#e2dca8"), mark: c("#c8c878"), note: "The wolf of the lake. Mind the teeth" },
  { name: "Zander", icon: "🐟", item: "Fish", n: 3, min: 40, max: 95, deep: 3, rod: 2, pull: 3, shape: "fish", rgb: c("#7a8260"), belly: c("#e6e2c8"), mark: c("#3e4630"), note: "Glass eyes; it bites at dusk" },
  { name: "Arctic char", icon: "🐟", item: "Fish", n: 3, min: 30, max: 75, deep: 4.5, rod: 2, pull: 4, w: 0.6, shape: "fish", rgb: c("#3f5a5e"), belly: c("#d8602e"), mark: c("#efc0a0"), note: "Red-bellied, from the cold deep water" },
  // the deep rod: the middle of the lake
  { name: "Wels catfish", icon: "🐟", item: "Fish", n: 8, min: 100, max: 230, deep: 6, rod: 3, pull: 5, w: 0.9, shape: "long", rgb: c("#4a4438"), belly: c("#cfc4a2"), mark: c("#2e2a22"), note: "As long as a boat, says everyone" },
  { name: "Sturgeon", icon: "🐟", item: "Fish", n: 10, min: 120, max: 260, deep: 7.5, rod: 3, pull: 5, w: 0.35, shape: "tuna", rgb: c("#5a6068"), belly: c("#e0dcd0"), mark: c("#b8b4a4"), note: "The king's fish. Don't tell the king" },
];
fill(SPECIES, [...fresh.map((s) => ({ ...s, water: "fresh" as const })), ...sea]);
/** when each kind is about (running.ts) */
Object.assign(LIKES, {
  Roach: { season: ["spring", "autumn", "winter"], watch: ["day", "dawn"] },
  Perch: { season: ["summer", "autumn"], watch: ["dawn", "day"], sky: ["cloudy", "windy"] },
  Bream: { season: ["spring", "summer"], watch: ["dusk", "night"], sky: ["cloudy"] },
  "Brown trout": { season: ["spring", "autumn"], watch: ["dawn", "dusk"], sky: ["rain", "cloudy"] },
  Crayfish: { season: ["summer", "autumn"], watch: ["night"] },
  Tench: { season: ["spring", "summer"], watch: ["dawn", "dusk"] },
  Carp: { season: ["summer", "autumn"], watch: ["dusk", "day"], sky: ["clear"] },
  Eel: { season: ["summer", "autumn", "winter"], watch: ["night"], sky: ["rain", "storm"] },
  Pike: { season: ["autumn", "winter"], watch: ["dawn", "day"], sky: ["cloudy", "windy"] },
  Zander: { season: ["autumn", "winter"], watch: ["dusk", "night"], sky: ["fog", "cloudy"] },
  "Arctic char": { season: ["winter", "spring"], watch: ["day", "dawn"] },
  "Wels catfish": { season: ["summer", "spring"], watch: ["night", "dusk"], sky: ["storm", "rain"] },
  Sturgeon: { season: ["autumn", "winter"], watch: ["dawn", "night"], sky: ["fog"] },
  Cod: { season: ["winter", "spring"], watch: ["day", "dawn"], sky: ["cloudy", "windy"] },
  Ling: { season: ["autumn", "winter"], watch: ["night", "dusk"], sky: ["storm", "rain"] },
  Halibut: { season: ["summer", "autumn"], watch: ["dawn", "day"], sky: ["clear", "fog"] },
} satisfies typeof LIKES);
const rods: Record<string, [string, string]> = {
  hand: ["Hand rod", "The shallows of lake, river and coast"], cane: ["Cane rod", "Reaches 4 m down: carp and eels, octopus and squid"],
  brass: ["Brass-reel rod", "Reaches 12 m down: pike and char, lobster and grouper"], deep: ["Heavy rod", "The giants: catfish and sturgeon, tuna and swordfish"],
};
for (const r of RODS) [r.name, r.blurb] = rods[r.id] ?? [r.name, r.blurb];

// (who you are before you have made your own character: no sailor)
DEFAULT_LOOK.kit = OUTFITS.findIndex((o) => o.name === "Vintner");

// ── what is sold, all at the one market ──
Object.assign(TOOLS.find((t) => t.id === "pots")!, { name: "Crayfish creels", icon: "🦞", use: "Drop them in lake or river, haul up crayfish later, and now and then an eel" });
TOOLS.splice(2, 0, BOW, SWORD, SEAX, SPEAR, WARAXE, GREATW, THROWN); // (hunting and fighting: medieval/wildlife.ts)
for (const t of TOOLS) if (t.isle) t.isle = REALM;
const noDocks = new Set(["estate", "dock2", "dock3", "depot-skerry", "depot-highfield", "depot-vinara", "depot-porto"]);
keep(DEEDS, (d) => !noDocks.has(d.id));
for (const d of DEEDS) if (d.isle) d.isle = REALM;
const deed = (id: string) => DEEDS.find((d) => d.id === id)!;
Object.assign(deed("farmhouse"), { name: "Tall house", blurb: "A second storey under the thatch, with a stair and your bed upstairs" });
deed("bedroll").blurb = "Sleep soundly under the stars, or on your boat's deck: lay it out from your pack";
deed("barn").blurb = "A timber barn and a trough behind your house: animals that eat well give twice as much, and sheep have lambs";
/** what the farm wagon costs, at the stables or from the upgrades */
export const WAGON = 320;
DEEDS.push({ id: "wagon", name: "Farm wagon", icon: "🐎", blurb: "Four wheels and a pair of horses: room for sixteen crates", price: WAGON },
  { id: "tyres", name: "Iron tyres", icon: "🛞", blurb: "The smith shoes the wheels of your cart and wagon: a load doesn't slow them, and they roll better on a road", price: 180 });
// a net to tow, from the dock's fishing boats; the two harbours keep a kind of boat each (town.ts, saltmouth.ts)
yard.keep = true;
// a trader's storehouse in each town (game/network.ts), and people to hire at any market (game/helpers.ts)
DEEDS.push({ id: depotId(REALM), name: "Lakeby storehouse", icon: "🏚️", blurb: "A thatched store by the square: 160 things, kept cool. Sell from it a crate at a time, and it sends your contracts' goods over by itself", price: 300, isle: REALM },
  { id: depotId(MILLFORD), name: "Millwath storehouse", icon: "🏚️", blurb: "160 things by Millwath's square, for its market, its orders and its contracts", price: 400, isle: MILLFORD },
  { id: depotId(SALTMOUTH), name: "Saltwick storehouse", icon: "🏚️", blurb: "160 things on Saltwick's quay, a few steps from the ships", price: 450, isle: SALTMOUTH });
Object.assign(HELPERS.farmhand, { name: "Wilf" }); Object.assign(HELPERS.deckhand, { title: "Fisher lad", name: "Jankin", does: "Fishes the lake before dawn" });
Object.assign(HELPERS.captain, { icon: "🐴", title: "Carter", name: "Gytha", does: "Drives a wagon to Millwath and back every day, buying and selling, for half of what it makes. Ride along whenever you like" });
Object.assign(SAYS, { deckhand: "I'm out on the lake before the jackdaws are up, and home with the catch by breakfast. Then it's all mending, mending, mending.",
  captain: "Lakeby at first light, Millwath by noon, home before dark. Half for me and the horses, half for you, every dawn. There's room on the seat, if you're going my way." });
Object.assign(deed("farmhand"), { isle: undefined }); Object.assign(deed("deckhand"), { name: "Fisher lad", isle: undefined, blurb: "Fishes the lake for you before dawn · 60 🪙 a day" });
Object.assign(deed("captain"), { name: "Carter with a wagon", icon: "🐴", isle: undefined, blurb: "She drives to Millwath and back every day, for half of what it makes. You can ride along" });
fill(ROUTES, [[REALM, MILLFORD]]);
SHOP[REALM] = [...SHOP.porto!]; SHOP[MILLFORD] = [...SHOP.porto!]; SHOP[SALTMOUTH] = [...SHOP.porto!];
for (const t of [REALM, MILLFORD, SALTMOUTH]) SHOP[t]!.unshift({ item: JUG, price: 12 });
ICONS[JUG] = "⚱️"; PRICES[JUG] = 6; HOLDS.crate.takes.push(JUG); tellUse(JUG, `Carries ${JUG_HOLDS} drinks in your backpack, besides your waterskin. Fill it at a well, a river or the lake`);
const foreign = new Set(["palm", "orange", "lemon", "sandpath", "cypress"]);
keep(YARD, (y) => !foreign.has(y.id));
for (const y of YARD) { y.isles = [REALM, MILLFORD, SALTMOUTH]; y.only = false; }
(SPECIALS as { isle: string }[]).forEach((g) => { g.isle = g.isle === "skerry" || g.isle === "highfield" ? REALM : MILLFORD; }); // (warm and working clothes at Lakeby, the finer ones at Millwath)
LIVESTOCK[REALM] = [{ kind: "hen", price: 40 }, { kind: "lamb", price: 90 }, { kind: "goat", price: 130 }, { kind: "sheep", price: 150 }];
for (const d of DECOR) for (const k of ["name", "hint", "blurb"] as const) if (d[k]) d[k] = d[k]!.replace(/ \((\w+), [^)]+\)/, " ($1, on the green)").replace(/Blossom Dance/g, "Spring Gathering dance").replace(/Vintage Feast/g, "Winter Nights").replace(/Lantern Night/g, "Yule").replace(/Fishing Derby|Derby/g, "Lake Fair");
// (nothing here needs what only an olive grove gives)
keep(RECIPES, (r) => !["Olive oil", "Olives"].some((k) => k in r.needs));

// what the town's own gardens grow, besides the crops you can grow yourself (game/crops.ts)
for (const [k, one, many, icon, price, fills, keeps] of [["Lettuce", "lettuce", "lettuces", "🥗", 1, 4, 700]] as const) {
  addFood(k, [one, many]); PRICES[k] = price; FOOD[k] = fills; ICONS[k] = icon; KEEPS[k] = keeps; HOLDS.crate.takes.push(k);
}

// what the hunters leave, and what a pot makes of it
addFood("Wild meat", ["wild meat", "wild meat"]); addFood("Roast meat", ["roast meat", "roast meat"]); addFood("Hunter's stew", ["hunter's stew", "hunter's stews"]);
Object.assign(PRICES, { "Wild meat": 7, "Roast meat": 13, "Hunter's stew": 34 }); Object.assign(FOOD, { "Roast meat": 38, "Hunter's stew": 75 });
Object.assign(ICONS, { "Wild meat": "🥩", "Roast meat": "🍖", "Hunter's stew": "🍲" }); Object.assign(KEEPS, { "Wild meat": 600, "Roast meat": 1500, "Hunter's stew": 1500 });
RECIPES.unshift({ out: "Roast meat", n: 1, at: "pot", needs: { "Wild meat": 1 }, secs: 7, fresh: true }, { out: "Hunter's stew", n: 1, at: "pot", needs: { "Wild meat": 2, Onion: 1, Cabbage: 1 }, secs: 14 });
// hides, and the arrows (no price: they can't be sold back)
PRICES.Hide = 10; ICONS.Hide = "🟫"; ICONS[ARROW] = "🪶";
HOLDS.crate.takes.push("Wild meat", "Roast meat", "Hunter's stew", "Hide", ARROW);

// what the rocks in the hills give (diggings.ts), what the smith's forge makes of it, and antler off a stag
for (const [k, price, icon] of [["Stone", 3, "🪨"], ["Flint", 2, "🔺"], ["Iron ore", 5, "🟠"], ["Iron", 14, "🔩"], ["Antler", 9, "🦌"], ["Gold ore", 24, "⟦goldore⟧"]] as const) { PRICES[k] = price; ICONS[k] = icon; HOLDS.crate.takes.push(k); }
ICONS.Wood ??= "🪵"; tellUse("Wood", "From trees you fell with the 🪓 axe: 3 make a 🔥 campfire to cook over, and it is what bows, spears and planks are made of"); HOLDS.crate.takes.push("Wood"); // (the islands have little of it to carry)
tellUse("Stone", "Broken out of the rocks in the hills with a pick: grinds an edge on a blade"); tellUse("Flint", "Prised out of the rocks in the hills: a pick, a spear or arrows, made by hand");
tellUse("Iron ore", "Mined from the red rocks in the hills: 2 and some wood make a bar of iron at the smith's forge"); tellUse("Iron", "A bar from the forge: arms and armor are made of it at the smith's anvil"); tellUse("Gold ore", "Dug from the gold seams in the dwarves' mine. A rune stone takes one to fill a carving; their scale buys it, and so does any market"); tellUse("Antler", "Off a stag, a reindeer or a bull elk: for a horn bow, at the carpenter's bench");
// what can be made of all that, and where (game/making.ts)
TOOLS.push(PICK); TOOLS.splice(TOOLS.findIndex((t) => t.id === "axe") + 1, 0, LANTERN); TOOLS.find((t) => t.id === "axe")!.use = "Fell any tree in three blows, and pick up its wood";
BENCH.forge.sold = BENCH.anvil.sold = "Godfrey sells his, off the smithy's wall"; BENCH.wood.sold = "Piers sells his, off the bench";
const make = (at: Bench, out: Make["out"], needs: Make["needs"]) => MAKES.push({ id: `${at}:${Object.values(out)[0]}`, at, out, needs });
make("hand", { fire: "Campfire" }, { Wood: 3 }); make("hand", { tool: "pick" }, { Wood: 2, Flint: 2 }); make("hand", { gear: "oak-club" }, { Wood: 4 }); make("hand", { gear: "flint-spear" }, { Wood: 3, Flint: 2, Hide: 1 });
make("hand", { gear: "flint-knife" }, { Flint: 1, Wood: 1 }); make("hand", { item: ARROW, n: 4 }, { Wood: 1, Flint: 1 }); make("hand", { gear: "leather-greaves" }, { Leather: 2 }); make("hand", { gear: "gambeson" }, { Cloth: 3, Wool: 2 });
make("hand", { pack: "pack-large" }, { Leather: 3, Cloth: 2 }); make("hand", { pack: "pack-frame" }, { Planks: 6, Leather: 4, Cloth: 2 });
make("forge", { item: "Iron", n: 1 }, { "Iron ore": 2, Wood: 1 });
make("anvil", { item: ARROW, n: 6 }, { Wood: 2 }); make("anvil", { item: ARROW, n: 20 }, { Wood: 3, Iron: 1 });
make("anvil", { gear: "boar-spear" }, { Iron: 2, Wood: 3, Stone: 1 }); make("anvil", { gear: "war-axe" }, { Iron: 3, Wood: 2, Stone: 1 }); make("anvil", { gear: "winged-spear" }, { Iron: 5, Wood: 3, Leather: 1, Stone: 2 });
make("anvil", { gear: "longsword" }, { Iron: 6, Leather: 1, Stone: 2 }); make("anvil", { gear: "mace" }, { Iron: 6, Leather: 1 });
make("anvil", { gear: "seax" }, { Iron: 1, Wood: 1, Stone: 1 }); make("anvil", { gear: "hewing-sword" }, { Iron: 4, Leather: 1, Stone: 1 }); make("anvil", { gear: "bearded-axe" }, { Iron: 3, Wood: 2, Leather: 1 });
make("anvil", { gear: "dane-axe" }, { Iron: 5, Wood: 4, Leather: 2, Stone: 2 }); make("anvil", { gear: "long-hammer" }, { Iron: 6, Wood: 4, Leather: 2 });
make("anvil", { gear: "javelin" }, { Iron: 1, Wood: 3 }); make("anvil", { gear: "throwing-axe" }, { Iron: 3, Wood: 2 });
make("anvil", { gear: "barrow-sword" }, { "Barrow iron": 4, Leather: 1, "Bone ash": 1 }); make("anvil", { gear: "kettle-hat" }, { Iron: 2 }); make("anvil", { gear: "mail-coif" }, { Iron: 3, Leather: 1 }); make("anvil", { gear: "great-helm" }, { Iron: 6, Leather: 1 });
make("anvil", { gear: "steel-greaves" }, { Iron: 4, Leather: 1 }); make("anvil", { gear: "hauberk" }, { Iron: 7, Leather: 1 }); make("anvil", { gear: "coat-of-plates" }, { Iron: 11, Leather: 2, Cloth: 2 });
// (what the great wolves of Ironwood give: ironwood.ts)
PRICES[PELT] = 90; ICONS[PELT] = "🐺"; HOLDS.crate.takes.push(PELT); tellUse(PELT, "Off a great wolf, and they live only in Ironwood: 2 make a hood and 3 a mantle at the smith's anvil, the best armor there is");
make("anvil", { gear: "wolf-hood" }, { [PELT]: 2, Leather: 1 }); make("anvil", { gear: "wolf-mantle" }, { [PELT]: 3, Iron: 4, Leather: 2 });
make("wood", { item: "Planks", n: 2 }, { Wood: 3 }); make("wood", { box: "chest" }, { Planks: 8, Iron: 1 }); make("wood", { box: "crate" }, { Planks: 4 });
make("wood", { gear: "longbow" }, { Wood: 4, Leather: 1, Antler: 1 }); make("wood", { gear: "horn-bow" }, { Planks: 2, Antler: 2, Hide: 2 });
make("wood", { gear: "round-shield" }, { Planks: 4, Iron: 1, Leather: 1 }); make("wood", { gear: "heater-shield" }, { Planks: 5, Iron: 2, Leather: 2 }); make("wood", { gear: "gilded-shield" }, { [GOLD]: 3, Planks: 5, Iron: 2, Leather: 2 });

// what the trolls leave (trolls.ts): a hide off a beaten one, and the heart out of one that is stone
for (const [k, price, icon] of [["Troll hide", 55, "🦎"], ["Heartstone", 80, "💗"]] as const) { PRICES[k] = price; ICONS[k] = icon; HOLDS.crate.takes.push(k); }
tellUse("Troll hide", "Off a troll beaten in the crags: 4 make a troll-hide coat, by hand. Ulric at the castle's armoury buys it too"); tellUse("Heartstone", "Chipped out of a troll the sun has turned to stone: 2 make a troll maul at the smith's anvil");
make("hand", { gear: "troll-coat" }, { "Troll hide": 4, Leather: 2 }); make("anvil", { gear: "troll-maul" }, { Heartstone: 2, Iron: 3, Wood: 3 });

// what the workshops make: at the loom, and at the bench with a plane (shown.ts)
PRICES.Cloth = 28; ICONS.Cloth = "🧵"; PRICES.Planks = 2; ICONS.Planks = "🪚"; HOLDS.crate.takes.push("Cloth", "Planks");
tellUse("Cloth", "Woven on the weaver's loom from 3 wool: sell it, best by the crate"); tellUse("Planks", "Planed at the carpenter's bench from wood: for chests, shields and bows");
// what the barrows give up (barrow-life.ts): silver the dead barter with, their old iron, a king's ring, and what is left of one that was burnt
for (const [k, icon, price] of [["Hacksilver", "🥈", 16], ["Barrow iron", "🔩", 14], ["Gold arm ring", "💍", 70], ["Bone ash", "💀", 3]] as const) { PRICES[k] = price; ICONS[k] = icon; HOLDS.crate.takes.push(k); }
RECIPES.push({ out: "Compost", n: 4, at: "compost", needs: { "Bone ash": 1 }, secs: 20 });
tellUse("Hacksilver", "Cut silver from the barrows. Ketil and Asa, who are dead, barter for it, and any market buys it"); tellUse("Barrow iron", "Old iron from the grave mounds: 4 of it, leather and bone ash make a barrow blade at the smith's anvil"); tellUse("Gold arm ring", "It was a king's. The steward at Aldermere Castle pays best for it");
tellUse("Bone ash", "What is left of the barrow-dead: 1 makes 4 compost on the heap, and a barrow blade needs one");
Object.assign(ICONS, { Hammer: "🔨", Tongs: "🗜️", Plane: "🪵" });
for (const k of ["Hammer", "Tongs"]) tellUse(k, "With hammer and tongs you can make arms and armor at the smith's anvil");
tellUse("Plane", "At the carpenter's bench: planks, bows, shields and chests");

/** (the wardrobe lists the pieces, the market its own copies of those it sells) */
const tell = (kind: string, change: { name?: string; blurb?: string }) => { for (const p of [...SPECIALS, ...TOPS, ...LEGS] as { kind: string }[]) if (p.kind === kind) Object.assign(p, change); };
tell("snowknit", { blurb: "A white star yoke, knitted by the weaver" });
tell("wavetop", { name: "Wave-hemmed shirt", blurb: "White linen with a running blue wave round it" });
tell("tunic", { blurb: "Dyed purple, edged in gold: fit for a lord" });
tell("plaid", { blurb: "Woven from the hill farms' own wool" });
tell("wave", { name: "Blue-banded skirt" });
Object.assign(deed("smoke"), { blurb: "Smoke fish and cheese over a slow fire, a whole barrel's worth at a time: it keeps for good and sells best" });

// what Millwath makes and sells (millford-life.ts), and the clay it is dug from
for (const [k, one, many, icon, price, fills, keeps] of [["Ale", "jug of ale", "jugs of ale", "🍺", 11, 8, 0], ["Pottery", "pot", "pots", "🏺", 14, 0, 0], ["Candles", "bundle of candles", "bundles of candles", "🕯️", 9, 0, 0], ["Leather", "piece of leather", "pieces of leather", "🟤", 20, 0, 0],
  ["Sausages", "string of sausages", "strings of sausages", "🌭", 12, 34, 2400], ["Ham", "ham", "hams", "🍖", 18, 45, 4800], ["Meat pie", "meat pie", "meat pies", "🥧", 16, 48, 1200]] as const) {
  if (fills) { addFood(k, [one, many]); FOOD[k] = fills; } if (keeps) KEEPS[k] = keeps;
  PRICES[k] = price; ICONS[k] = icon; HOLDS.crate.takes.push(k);
}
// what Saltwick makes, and what the ships bring in there (saltmouth-life.ts)
for (const [k, one, many, icon, price, fills, keeps] of [["Salt fish", "salt fish", "salt fish", "⟦saltfish⟧", 11, 22, 0], ["Salt meat", "salt meat", "salt meat", "⟦saltmeat⟧", 12, 24, 0], ["Wine", "flask of wine", "flasks of wine", "🍷", 24, 6, 0], ["Spices", "pouch of spices", "pouches of spices", "🌶️", 30, 0, 0], ["Rope", "coil of rope", "coils of rope", "🪢", 13, 0, 0],
  ["Sailcloth", "bolt of sailcloth", "bolts of sailcloth", "⛵", 58, 0, 0], ["Cask", "cask", "casks", "🛢️", 16, 0, 0]] as const) {
  if (fills) { addFood(k, [one, many]); FOOD[k] = fills; } if (keeps) KEEPS[k] = keeps;
  PRICES[k] = price; ICONS[k] = icon; HOLDS.crate.takes.push(k);
}
// salting by hand (game/pantry.ts): fish and hunted meat, and the big fish cut up; it keeps for good, and does for fresh in the pot
Object.assign(SALTS, { Fish: { out: "Salt fish", n: 1 }, "Wild meat": { out: "Salt meat", n: 1 }, Tuna: { out: "Salt fish", n: 4 }, Swordfish: { out: "Salt fish", n: 8 } });
make("hand", { item: "Salt fish", n: 3 }, { Fish: 3, Salt: 1 }); make("hand", { item: "Salt meat", n: 3 }, { "Wild meat": 3, Salt: 1 });
CURED.add("Wild meat"); HOLDS.barrel.takes.push("Wild meat");
Object.assign(IN_DISH, { "Salt fish": 26, "Salt meat": 28 }); STANDS_IN.Fish!.unshift({ item: "Salt fish", n: 1 }); STANDS_IN["Wild meat"] = [{ item: "Salt meat", n: 1 }];
tellUse("Salt", "Tap fish or wild meat in your pack to salt it: 1 salt does 3, and they keep for good. Or put 1 for every 6 in a barrel with them");
tellUse("Fish", "Cook it, or salt it to keep: 1 salt does 3"); tellUse("Wild meat", "Cook it, or salt it to keep: 1 salt does 3");
for (const k of ["Tuna", "Swordfish"]) tellUse(k, `Cook it, or salt it to keep: it cuts up into ${SALTS[k]!.n} salt fish`);
tellUse("Salt fish", "Eat it, or use it for fresh fish in a stew · the towns up the river pay well for it"); tellUse("Salt meat", "Eat it, or use it for wild meat in a stew · the ships at Saltwick and the castle's garrison pay well for it"); tellUse("Wine", "Landed at Saltwick: both towns up the river pay well for it"); tellUse("Spices", "Landed at Saltwick from over the sea: light to carry, and dear inland");
tellUse("Rope", "Twisted on Saltwick's rope walk: sell it inland"); tellUse("Sailcloth", "Sewn in Saltwick's sail loft from 2 cloth: sell it"); tellUse("Cask", "Made at Saltwick's cooperage from 5 planks: sell it");
// what comes up out of Rán's deep (deep.ts)
PRICES[GOLD] = 32; ICONS[GOLD] = "👑"; HOLDS.crate.takes.push(GOLD);
tellUse(GOLD, "Hauled up from the wrecks of Rán's deep: the jarl's steward pays best for it, and 3 make a gilded shield at a carpenter's bench");
ICONS.Clay = "🧱"; HOLDS.crate.takes.push("Clay");
tellUse("Clay", "Dug from the bank by the river at Millwath: 2 make a jug on the potter's wheel"); tellUse("Leather", "Tanned at Millwath from a hide and salt: Lakeby pays best for it");
tellUse("Pottery", "Thrown at Millwath's pottery: Lakeby pays best for it"); tellUse("Candles", "Dipped at Millwath's chandlery from honeycomb: Lakeby pays best for them");

// what the sea works loose of the world serpent (serpent.ts)
PRICES["Serpent bone"] = 12; ICONS["Serpent bone"] = "🦴"; HOLDS.crate.takes.push("Serpent bone");
tellUse("Serpent bone", "Off the great bones in the sea by Saltwick: 1 and some wood make 12 arrows by hand, 4 a spear at the carpenter's bench, and 3 are a gift the land spirits like");
MAKES.push({ id: "hand:bone-arrows", at: "hand", out: { item: ARROW, n: 12 }, needs: { "Serpent bone": 1, Wood: 2 } }); make("wood", { gear: "serpent-spear" }, { "Serpent bone": 4, Wood: 3, Leather: 1 });

// what the wild gives (forage.ts), and what each thing of it is good for. A new one needs its line here, or `npm run realm` stops
for (const k of [...RAW, "Flowers"]) POUCHED.add(k);
Object.assign(ICONS, { Leaves: "🍂", Hay: "⟦hay⟧", Reeds: "⟦reeds⟧", Down: "⟦down⟧", Moss: "⟦moss⟧", Nettles: "⟦nettle⟧", Heather: "⟦heather⟧", "Wild garlic": "⟦garlic⟧", "Bane herbs": "⟦foxglove⟧", Mushrooms: "🍄", Lingonberries: "⟦lingonberry⟧", Crowberries: "⟦crowberry⟧", Cloudberries: "⟦cloudberry⟧", "Hedge berries": "⟦hedgeberry⟧", Hazelnuts: "⟦hazelnut⟧" });
Object.assign(PRICES, { Hay: 0.5, Reeds: 1, Down: 2, Moss: 1, Nettles: 1, Heather: 1, "Bane herbs": 2 });
// (one, several, price, fills raw, fills in a dish, keeps for so many seconds: 0 for good)
for (const [k, one, many, price, fills, dish, keeps] of [["Wild garlic", "wild garlic", "wild garlic", 2, 3, 6, 900], ["Nettles", "nettle", "nettles", 1, 0, 5, 1200], ["Mushrooms", "mushroom", "mushrooms", 3, 0, 9, 900], ["Lingonberries", "lingonberry", "lingonberries", 3, 4, 6, 2400],
  ["Crowberries", "crowberry", "crowberries", 2, 4, 5, 1500], ["Cloudberries", "cloudberry", "cloudberries", 6, 6, 8, 1200], ["Hedge berries", "hedge berry", "hedge berries", 2, 0, 5, 1500], ["Hazelnuts", "hazelnut", "hazelnuts", 3, 6, 8, 0],
  // (made of them)
  ["Nettle soup", "nettle soup", "nettle soups", 12, 40, 40, 720], ["Mushroom soup", "mushroom soup", "mushroom soups", 20, 48, 48, 720], ["Meat with lingonberries", "meat with lingonberries", "meats with lingonberries", 28, 60, 60, 1500], ["Hazelnut bread", "hazelnut bread", "hazelnut breads", 24, 46, 46, 2400],
  ["Dried mushrooms", "dried mushroom", "dried mushrooms", 13, 5, 16, 0], ["Cloudberry jam", "cloudberry jam", "cloudberry jams", 34, 14, 24, 0], ["Hedgerow jam", "hedgerow jam", "hedgerow jams", 14, 10, 17, 0]] as const) {
  addFood(k, [one, many]); PRICES[k] = price; if (fills) FOOD[k] = fills; else RAW_FILL[k] = dish; if (fills !== dish) IN_DISH[k] = dish; if (keeps) KEEPS[k] = keeps;
}
Object.assign(ICONS, { "Nettle soup": "🥣", "Mushroom soup": "🥣", "Meat with lingonberries": "🍖", "Hazelnut bread": "🍞", "Dried mushrooms": "🍄", "Cloudberry jam": "🫙", "Hedgerow jam": "🫙", "Moss bandage": "⟦bandage⟧", "Blade poison": "⟦poison⟧", "Dyed cloth": "🧵" });
STANDS_IN.Onion!.unshift({ item: "Wild garlic", n: 1 }); STANDS_IN.Mushrooms = [{ item: "Dried mushrooms", n: 3 }];
Object.assign(WETS, { Crowberries: 12, Lingonberries: 4, Cloudberries: 6 }); Object.assign(HEALS, { "Wild garlic": 4, "Hedgerow jam": 12, "Moss bandage": 35 });
for (const k of ["Cloudberry jam", "Hedgerow jam", "Dried mushrooms"]) PRESERVED.add(k);
RECIPES.push({ out: "Nettle soup", n: 1, at: "pot", needs: { Nettles: 4, "Wild garlic": 1 }, secs: 9 }, { out: "Mushroom soup", n: 1, at: "pot", needs: { Mushrooms: 4, Onion: 1 }, secs: 10 },
  { out: "Meat with lingonberries", n: 1, at: "pot", needs: { "Wild meat": 1, Lingonberries: 3 }, secs: 9 }, { out: "Hazelnut bread", n: 1, at: "oven", needs: { Flour: 2, Hazelnuts: 4 }, secs: 9 },
  { out: "Dried mushrooms", n: 1, at: "rack", needs: { Mushrooms: 3 }, secs: 40 }, { out: "Cloudberry jam", n: 1, at: "jars", needs: { Cloudberries: 4 }, secs: 10 }, { out: "Hedgerow jam", n: 1, at: "jars", needs: { "Hedge berries": 5 }, secs: 10 },
  { out: "Compost", n: 1, at: "compost", needs: { Leaves: 6 }, secs: 30 });
FEED.unshift("Hay"); // (the barn's trough: hay first, so the wheat is kept for bread)
COATS["Blade poison"] = { harm: 1.5, secs: 240 };
make("hand", { item: "Rope", n: 1 }, { Reeds: 8 }); make("hand", { box: "crate" }, { Reeds: 14 }); make("hand", { item: "Moss bandage", n: 1 }, { Moss: 4 }); make("hand", { item: "Blade poison", n: 1 }, { "Bane herbs": 4 }); make("hand", { item: "Dyed cloth", n: 1 }, { Cloth: 1, Flowers: 6 });
MAKES.push({ id: "hand:reed-arrows", at: "hand", out: { item: ARROW, n: 4 }, needs: { Reeds: 3, Flint: 1 } }, { id: "hand:down-gambeson", at: "hand", out: { gear: "gambeson" }, needs: { Cloth: 3, Down: 12 } });
PRICES["Moss bandage"] = 7; PRICES["Blade poison"] = 13; PRICES["Dyed cloth"] = 42;
HOLDS.crate.takes.push(...RAW, "Nettle soup", "Mushroom soup", "Meat with lingonberries", "Hazelnut bread", "Dried mushrooms", "Cloudberry jam", "Hedgerow jam", "Moss bandage", "Blade poison", "Dyed cloth");
for (const [k, text] of [
  ["Leaves", "Bracken, ferns and fallen leaves: 6 rot down into compost at your heap, and 8 make a soft bed when you lie down outdoors"], ["Hay", "Cut from the wild grass: fill your barn's trough with it, or lie on it: 8 make a soft bed outdoors"],
  ["Reeds", "From the water's edge, the bogs and the dunes: 8 twist into a rope, 3 and a flint make arrows, 14 weave a crate"], ["Down", "The fluff of cotton grass and thistles, or off a goose or a grouse: spin 8 into cloth at Rosamund's loom, or stuff a gambeson with 12"],
  ["Moss", "4 make a bandage that mends you, by hand"], ["Nettles", "4 and some wild garlic make soup, or 10 weave into cloth at Rosamund's loom"], ["Heather", "8 and some honey brew ale at Osbert's in Millwath, with no wheat at all"],
  ["Wild garlic", "Use it for onions in any recipe. Good raw, too"], ["Bane herbs", "Foxglove, fly agaric and holly: never eat them! 4 make a poison for blades and arrows, by hand"],
  ["Mushrooms", "Cook them: 4 and an onion make soup. Dried they keep for good"], ["Lingonberries", "3 with wild meat in the pot. They keep long"], ["Crowberries", "Full of juice: good against thirst up on the heath"], ["Cloudberries", "The gold of the bogs: 4 make a jam that sells dear"],
  ["Hedge berries", "Rowan, elder, rose hips and sea buckthorn: too sour raw, but 5 make a jam that does you good"], ["Hazelnuts", "They keep for good: eat them on the road, or bake 4 into bread"], ["Flowers", "6 dye a piece of cloth, by hand · 4 rot down into compost at your heap · Hilda at the herb house buys them"],
  ["Moss bandage", "Use it when you're hurt"], ["Blade poison", "Smear it on your blade and arrowheads: half as much harm again for four minutes"], ["Dyed cloth", "Sell it: the guild at Millwath pays well"], ["Blueberries", "Eat them, cook with them, or give them to your animals"], ["Hedgerow jam", "It mends you a little, too"],
  ["Rope", "Twisted from 8 reeds, or on Saltwick's rope walk: sell it inland"]] as const) tellUse(k, text);

// what grows in the elves' grove and nowhere else, and what is made with it (grove-life.ts)
for (const [k, one, many, icon, price, fills, keeps] of [["Baldr's brow", "Baldr's brow", "Baldr's brows", "⟦brow⟧", 9, 2, 2400], ["Angelica", "stem of angelica", "stems of angelica", "⟦angelica⟧", 7, 4, 2400], ["Healing salve", "healing salve", "healing salves", "⟦salve⟧", 30, 1, 0]] as const) {
  addFood(k, [one, many]); FOOD[k] = fills; if (keeps) KEEPS[k] = keeps; PRICES[k] = price; ICONS[k] = icon; HOLDS.crate.takes.push(k);
}
Object.assign(HEALS, { "Baldr's brow": 30, "Healing salve": 75 }); Object.assign(WAKES, { Angelica: 25 });
make("hand", { item: "Healing salve", n: 1 }, { "Baldr's brow": 2, Honey: 1 });
make("bower", { gear: "elf-bow" }, { Wood: 3, Antler: 2, "Baldr's brow": 1 }); make("loom", { gear: "elf-cloak" }, { Cloth: 2, Wool: 2, Angelica: 2 });
tellUse("Baldr's brow", "From the elves' grove. It heals almost a third of your health; two and some honey make a salve, by hand, that heals far more"); tellUse("Angelica", "From the elves' grove. It fills a quarter of your sleep bar, and the elves dye with it"); tellUse("Healing salve", "Heals three quarters of your health");
for (const k of ["Baldr's brow", "Angelica"]) POUCHED.add(k);

// ── the way up ── (the trader's path is ships and docks in the islands; here it is carts and wagons first, and the ships of the sea port after)
const PORT = `From the harbourmaster at ${TOWN3}, where the river meets the sea`, DOCK = `From the harbourmaster at ${TOWN}'s dock`;
norseBoats();
{ // (the Norse boats, each beside today's of its size)
  const add = (ch: string, before: string | null, id: string, unlocks: string[], rank?: number) => { const b = classOf(id)!, l = CHAPTERS.find((o) => o.id === ch)!.steps, i = before ? l.findIndex((s) => s.id === before) : l.length; l.splice(i, 0, { id, kind: "boat", icon: b.icon, name: b.name, price: b.price, unlocks, ...(rank ? { rank } : {}) }); };
  add("start", "smack", "faering", ["Four oars' worth of boat with a little square sail", "The cheapest way onto the water under sail", "About 10 crates, 1 animal"]);
  add("trader", "merchant", "knarr", ["As many crates as fit, 6 animals, and no hands to pay", "Takes the open sea: Rán's deep, for the fishing and the sunken gold", "Sell from her hold at any town's landing"], 3);
  add("fisher", null, "longship", ["The dragon-headed longship: the fastest thing afloat", "A net for 60 fish, and tubs that keep the catch fresh", "Takes the open sea: Rán's deep, for the fishing and the sunken gold"], 4);
}
for (const ch of CHAPTERS) {
  keep(ch.steps, (s) => !noDocks.has(s.id));
  for (const s of ch.steps) if (s.kind === "boat") { s.needs = undefined; s.where = s.id === "faering" || s.id === "smack" || s.id === "lugger" ? DOCK : PORT; } else if (s.kind === "crew") s.where = PORT;
  for (const s of ch.steps) if (s.isle) s.isle = DEEDS.find((d) => d.id === s.id && s.kind === "deed" && !d.isle) ? undefined : REALM;
}
CHAPTERS.find((ch) => ch.id === "trader")!.steps.push(
  { id: "wagon", kind: "deed", icon: "🐎", name: "Farm wagon", price: WAGON, unlocks: ["A pair of horses, and room for 16 crates", "A whole cartload off the notice board, and your own goods besides"] },
  { id: "tyres", kind: "deed", icon: "🛞", name: "Iron tyres", price: 180, rank: 1, unlocks: ["A full load doesn't slow your cart or wagon", "They go a tenth faster on the roads"] },
  { id: depotId(REALM), kind: "deed", icon: "🏚️", name: "", price: 300, rank: 3, isle: REALM, unlocks: ["Room for 160 things by the square: they keep 12× longer", "Sell from it a crate at a time, as prices come back", "It sends your contracts' goods over by itself"] },
  { id: depotId(MILLFORD), kind: "deed", icon: "🏚️", name: "", price: 400, rank: 3, isle: MILLFORD, unlocks: ["The same by Millwath's square"] },
  { id: depotId(SALTMOUTH), kind: "deed", icon: "🏚️", name: "", price: 450, rank: 3, isle: SALTMOUTH, unlocks: ["The same on Saltwick's quay, by the ships"] });
// (the carter comes last: the dearest of them)
{ const l = CHAPTERS.find((ch) => ch.id === "trader")!.steps, i = l.findIndex((s) => s.id === "captain"); l.push(...l.splice(i, 1)); }
fill(STEPS_ALL, CHAPTERS.flatMap((ch) => ch.steps));
for (const s of STEPS_ALL) { const d = s.kind === "deed" ? DEEDS.find((e) => e.id === s.id) : s.kind === "tool" ? TOOLS.find((e) => e.id === s.id) : s.kind === "rod" ? RODS.find((e) => e.id === s.id) : null; if (d) { s.name = d.name; s.icon = d.icon; } }
const say = (id: string, unlocks: string[]) => { const s = STEPS_ALL.find((e) => e.id === id); if (s) s.unlocks = unlocks; };
say("cane", ["Reaches 4 m down: carp and eels, octopus and squid", "Casts farther, a little more time on each circle"]);
say("brass", ["Reaches 12 m down: pike and char, lobster and grouper", "4 slips before a fish gets away"]);
say("deep", ["The giants: catfish and sturgeon, tuna and swordfish", "Casts 24 m · 5 slips · rare fish bite more"]);
say("deckhand", ["Fish in your stores every morning", "60 🪙 a day"]);
say("captain", ["A second wagon that trades while you do something else", "She keeps half of what each round makes, and you get the rest at dawn", "Ride along to Millwath or home again on the seat beside her"]);
say("smack", ["Sail with the wind, faster than rowing: over the lake and down the river", "Fish bite sooner · tows a net", "As many crates as fit, 2 animals"]);
say("net", ["Shoot it from a fishing boat and sail: it fills with whatever is running", "16 fish in one haul from the sailboat, 40 from a lugger, 60 from a longship"]);
say("lugger", ["A wide working deck, a big net and a live well: your catch stays fresh aboard", "Fish bite soonest from her", "You keep the boats you have, too"]);
say("cog", ["As many crates as fit and 5 animals, down the river and up again", "Sell from her hold at any town's landing: crates pay 30% more", "A deck to walk on"]);
say("merchant", ["As many crates as fit and 10 animals: the biggest trade runs", "She sails the river too, all the way up to the lake"]);
say("cottage", ["A bigger house: a second room, and a pergola to sit under"]);
say("farmhouse", ["Two storeys under the thatch, with a stair up to your bed", "More room on the walls and floors for what you find and win"]);
say("pots", ["Three creels to set in the lake or the river", "Come back for crayfish, now and then an eel"]);
say("jars", ["Make potted fish, relish and pickled onions", "They keep for good and sell best"]);
say("bedroll", ["Sleep soundly under the stars after dark: without one, a night on the ground is only half a rest", "Or on the deck of your boat, at any hour, while she sails on", "Wake rested, and hungry slower all day"]);
CHAPTERS[0]!.blurb = "What everyone needs: tools, warm clothes and a better rod";
RANKS.fisher.names = ["New to the water", "Angler", "Lake hand", "Boatman", "Master fisher", "Old man of the lake"];
RANKS.fisher.how = "Grows with every fish you land and every creel you haul"; CHAPTERS.find((ch) => ch.id === "fisher")!.blurb = RANKS.fisher.how;
RANKS.fisher.adds = ["", "", "The map (🗺️) shows where fish are running", "Fish bite sooner", "The map shows sturgeon out in the deep", "One catch in four brings one more"];

Object.assign(RANKS.trader, {
  icon: "🐎", how: "Grows with cartloads and work off the notice board, and with what you sell, most of all to the trades and by the crate",
  names: ["New to the road", "Pedlar", "Carter", "Dealer", "Master carter", "Merchant of the realm"],
  adds: ["", "", "📈 Market prices tells you what the town will be short of tomorrow, and you can sign a standing contract (📜 Orders)", "Two cartloads on the notice board each day, and two contracts at once", "Your crates fetch a tenth more at the market", "Cartloads pay you a quarter more, and three contracts at once"],
});
Object.assign(CHAPTERS.find((ch) => ch.id === "trader")!, { icon: RANKS.trader.icon, blurb: RANKS.trader.how });

// ── what the market pays ── (never so much that what a trade sells could be sold back at a gain: medieval/check.ts)
for (const k of Object.keys(ISLE_PRICES)) delete ISLE_PRICES[k];
ISLE_PRICES[REALM] = { Honey: 1.3, Wool: 1.15, "Roast meat": 1.15, "Smoked fish": 1.15, Strawberries: 1.2, Bread: 0.85, Flour: 0.85, Cabbage: 0.85, Onion: 0.9, Tomato: 0.9, Pumpkin: 0.9 };
/** (a town pays little for what it makes itself, and well for what the other brings: the reason to load a wagon) */
Object.assign(ISLE_PRICES[REALM]!, { Cloth: 0.9, "Dried herbs": 0.85, Crab: 0.9, Ale: 1.35, Pottery: 1.35, Leather: 1.3, Candles: 1.35, Ham: 1.15, Flour: 1.05, Wine: 1.35, Spices: 1.35, "Salt fish": 1.3, Rope: 1.35, Cask: 1.1 });
Object.assign(ISLE_PRICES[REALM]!, { [GOLD]: 1.1 });
ISLE_PRICES[MILLFORD] = { [GOLD]: 1.25, Flour: 0.75, Ale: 0.8, Leather: 0.85, Pottery: 0.8, Candles: 0.8, Wheat: 0.8, "Wild meat": 0.9, "Salt meat": 1.1, Hide: 0.9, Fish: 1.1, Crab: 1.4, "Grilled fish": 1.2, "Smoked fish": 1.3, "Dried fish": 1.2, Bread: 1.3, Cloth: 1.35, "Dried herbs": 1.4, Honey: 1.35, Milk: 1.2, "Goat's cheese": 1.05, Strawberries: 1.3, Wine: 1.35, Spices: 1.4, "Salt fish": 1.35, Rope: 1.3 };
/** (the port: rich in fish and what the ships bring, poor in everything that grows) */
ISLE_PRICES[SALTMOUTH] = { [GOLD]: 0.9, "Salt fish": 0.8, "Salt meat": 1.35, Wine: 0.8, Spices: 0.8, Rope: 0.8, Sailcloth: 0.9, Cask: 0.8, Salt: 0.5, Fish: 0.85, Crab: 1.4, Bread: 1.4, Cloth: 1.35, "Dried herbs": 1.45, Flour: 1.35, Ale: 1.4, Leather: 1.35, Pottery: 1.35, Candles: 1.4, Cabbage: 1.2, Carrot: 1.2, Apple: 1.3, Honey: 1.2, Ham: 1.2, Sauerkraut: 1.2, "Pickled onions": 1.2, Egg: 1.2 };
fill(TRADING, [REALM, MILLFORD, SALTMOUTH]);
for (const k of Object.keys(GOODS)) delete GOODS[k];
GOODS[REALM] = ["Bread", "Cloth", "Dried herbs", "Crab"]; GOODS[MILLFORD] = ["Flour", "Ale", "Leather", "Pottery", "Candles"]; GOODS[SALTMOUTH] = ["Salt fish", "Wine", "Spices", "Rope"];
// what each town takes by contract (game/network.ts): nothing its own trades sell
for (const k of Object.keys(REGULAR)) delete REGULAR[k];
REGULAR[REALM] = ["Ale", "Wool", "Pottery", "Smoked fish", "Leather", "Honey"]; REGULAR[MILLFORD] = ["Bread", "Smoked fish", "Cloth", "Honey", "Dried herbs"]; REGULAR[SALTMOUTH] = ["Bread", "Ale", "Cloth", "Sauerkraut", "Honey", "Leather", "Salt meat"];
fill(SHORT_OF, ["Fish", "Wool", "Egg", "Hide", "Roast meat", "Grilled fish", "Fish stew", "Smoked fish", "Carrot", "Strawberries", "Crab", "Honey", "Wild meat"]);
Object.assign(SEASON_WANTS.spring, { mul: { Carrot: 1.3, Basil: 1.3, Egg: 1.15, "Pickled onions": 1.15 } });
Object.assign(SEASON_WANTS.summer, { mul: { Strawberries: 1.2, Watermelon: 1.2, "Grilled fish": 1.15 } });
Object.assign(SEASON_WANTS.autumn, { mul: { Wood: 1.5, "Jar of sardines": 1.1, "Smoked fish": 1.1, Sauerkraut: 1.08, "Roast meat": 1.1 } });
Object.assign(SEASON_WANTS.winter, { mul: { Wool: 1.18, Hide: 1.25, "Fish stew": 1.2, "Hunter's stew": 1.2, "Vegetable stew": 1.2, "Pumpkin soup": 1.2 } });
Object.assign(FEST_WANTS, { blossom: { Egg: 1.4, Cherries: 1.4, Honey: 1.3 }, derby: { "Grilled fish": 1.4, Strawberries: 1.4 }, vintage: { "Roast meat": 1.4, Apple: 1.4, Honey: 1.2 }, lantern: { "Hunter's stew": 1.3, "Honey cake": 1.3, "Fish stew": 1.3 } });

/** the market's three regulars (game/customers.ts): never after what a trade in town sells */
CUSTOMERS[REALM] = [
  { name: "Brother Anselm", role: "Cellarer of the abbey", icon: "📿", look: () => islander({ sex: "m", age: "old", outfit: 1, hatKind: "none", top: hex("#5a4636"), legs: hex("#4b3a2e"), hair: 0, hairColour: 6, beard: 0 }), why: "Forty brothers at table, and the abbot is fond of his supper.", thanks: "Bless you. You'll be in our prayers, somewhere after the cheese.", wants: [{ item: "Fish", n: 6 }, { item: "Egg", n: 6 }, { item: "Fish stew", n: 1 }, { item: "Carrot", n: 8 }, { item: "Sauerkraut", n: 2 }] },
  { name: "Dame Philippa", role: "Steward of the manor", icon: "🗝️", look: () => islander({ sex: "f", age: "young", outfit: 1, hatKind: "scarf", top: hex("#6b2f4a"), legs: hex("#3f3040"), hair: 6, hairColour: 1, lashes: true }), why: "My lord hunts badly and eats well, so somebody has to do the finding.", thanks: "Splendid. I shall tell him he shot it himself.", wants: [{ item: "Roast meat", n: 3 }, { item: "Strawberries", n: 8 }, { item: "Hunter's stew", n: 1 }, { item: "Goat's cheese", n: 1 }] },
  { name: "Serjeant Hew", role: "Captain of the road watch", icon: "🛡️", look: () => islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hex("#4a5a68"), legs: hex("#3b3a42"), hair: 1, hairColour: 2, beard: 4 }), why: "Three days out to the passes, and the lads won't march on turnips.", thanks: "That'll see us there and back. Safe roads!", wants: [{ item: "Grilled fish", n: 5 }, { item: "Hide", n: 3 }, { item: "Pickled onions", n: 3 }, { item: "Roast meat", n: 2 }] },
];

/** ... and Millwath's */
CUSTOMERS[MILLFORD] = [
  { name: "Abbot Crispin", role: "Abbot of Saint Osyth's", icon: "⛪", look: () => islander({ sex: "m", age: "old", outfit: 1, hatKind: "none", top: hex("#e3ddcc"), legs: hex("#5a4636"), hair: 0, hairColour: 6, beard: 5 }), why: "The river gives us eels, and eels, and then on feast days eels.", thanks: "A change from eels! The Lord provides, and so, it seems, do you.", wants: [{ item: "Fish stew", n: 1 }, { item: "Carrot", n: 8 }, { item: "Grilled fish", n: 4 }, { item: "Pumpkin soup", n: 2 }] },
  { name: "Lady Aveline", role: "Of Aldermere Castle", icon: "👑", look: () => islander({ sex: "f", age: "young", outfit: 1, hatKind: "none", top: hex("#2f5a8a"), legs: hex("#2f3a5a"), hair: 12, hairColour: 3, lashes: true, earrings: 2 }), why: "Forty guests on Sunday, and the cook has given me a list and a look.", thanks: "You have saved the feast, and the cook's temper with it.", wants: [{ item: "Strawberries", n: 10 }, { item: "Honey cake", n: 1 }, { item: "Smoked fish", n: 1 }, { item: "Roast meat", n: 3 }] },
  { name: "Wilkin", role: "Bargeman", icon: "🛶", look: () => islander({ sex: "m", age: "young", outfit: 1, hatKind: "straw", top: hex("#7a4a2c"), legs: hex("#3f3a36"), hair: 2, hairColour: 4, beard: 3 }), why: "Two days down to the sea and no one to cook but me.", thanks: "That'll see me to salt water. Ta!", wants: [{ item: "Pickled onions", n: 3 }, { item: "Omelette", n: 2 }, { item: "Egg", n: 6 }, { item: "Hunter's stew", n: 1 }] },
];

/** ... and Saltwick's */
CUSTOMERS[SALTMOUTH] = [
  { name: "Captain Isaut", role: "Of the ship Halcyon", icon: "🧭", look: () => islander({ sex: "f", age: "old", outfit: 1, hatKind: "scarf", top: hex("#2f3f5a"), legs: hex("#3a3633"), hair: 6, hairColour: 6, skin: 3, earrings: 2 }), why: "Three weeks to the next port, and the ship's biscuit has started walking about.", thanks: "Fresh food! The crew will sing, I'm sorry to say.", wants: [{ item: "Carrot", n: 8 }, { item: "Sauerkraut", n: 2 }, { item: "Salt meat", n: 6 }, { item: "Egg", n: 6 }, { item: "Pickled onions", n: 3 }] },
  { name: "Sister Beatrix", role: "Of the seamen's hospital", icon: "🕊️", look: () => islander({ sex: "f", age: "young", outfit: 2, hatKind: "scarf", top: hex("#e3ddcc"), legs: hex("#5a4636"), hair: 6, hairColour: 2, blush: true }), why: "Twelve sailors in bed, and every one of them better the moment supper is mentioned.", thanks: "You'd be surprised how many get up for that.", wants: [{ item: "Vegetable stew", n: 1 }, { item: "Milk", n: 3 }, { item: "Fish stew", n: 1 }, { item: "Apple", n: 6 }] },
  { name: "Old Noll", role: "Keeper of the beacon", icon: "🔥", look: () => islander({ sex: "m", age: "old", outfit: 0, hatKind: "cap", top: hex("#6b5a44"), legs: hex("#3a3633"), beard: 6, hairColour: 7, skin: 1 }), why: "Up there all night with a fire and nothing to put on it but wood.", thanks: "Look for the light tonight. That one's for you.", wants: [{ item: "Roast meat", n: 2 }, { item: "Hunter's stew", n: 1 }, { item: "Wood", n: 12 }, { item: "Pumpkin soup", n: 1 }] },
];

// ── things for the house, and things to find ── (the islands' ships and shells stay there)
const sailors = new Set(["lemon", "anchor", "painting", "wheel", "bottle-ship", "po-elephant", "po-mosaic", "sk-puffin"]);
keep(DECOR, (d) => (d.collect !== "beach" || d.id === "coin") && d.id !== "gift-light");
for (const d of DECOR) { if (sailors.has(d.id)) d.price = 0; d.only = undefined; } // (a price of nothing: no longer sold, but one you have stays yours)
const redo = (id: string, o: Partial<(typeof DECOR)[number]>) => Object.assign(DECOR.find((d) => d.id === id)!, o);
redo("chest", { name: "Iron-bound chest", blurb: "Oak and iron, with a lock that sticks" }); redo("oars", { blurb: "Off an old lake boat" });
redo("sk-hanging", { blurb: "White stars on red wool, for long nights" }); redo("po-lamp", { name: "Bronze lamp stand" });
redo("coin", { collect: "wood", w: 0.4, isles: undefined, hint: "In the woods, rarely", blurb: "A king on one side nobody can name" });
const wood = (id: string, name: string, icon: string, w: number, blurb: string) => DECOR.push({ id, name, icon, slot: "shelf", collect: "wood", w, hint: w < 1 ? "In the woods, rarely" : "In the woods by the roads", blurb });
wood("oak-sprig", "Sprig of oak", "🌰", 3, "Two acorns, and leaves gone gold"); wood("pine-cone", "Pine cone", "🌲", 3, "It opens when the weather's dry"); wood("feather", "Buzzard's feather", "🪶", 2, "Barred brown and cream");
wood("toadstool", "Red toadstool", "🍄", 2, "For looking at, never for eating"); wood("horseshoe", "Lost horseshoe", "🧲", 1, "Hang it points up, or the luck runs out"); wood("antler", "Shed antler", "🦌", 0.8, "Three points: a young stag's"); wood("flint", "Flint arrowhead", "🔺", 0.5, "Older than the town, older than the road");

// ── places, festivals, people ──
/** what a whole town wants at once (game/orders.ts): the feasts' tables (feasts.ts), and the big works. Each takes what you catch, what you grow, and what
 * the other town makes */
const want = (fish: [string, number], farm: [string, number], trade: [string, number]): GreatSpec["wants"] => [{ path: "fisher", item: fish[0], share: fish[1] }, { path: "farmer", item: farm[0], share: farm[1] }, { path: "trader", item: trade[0], share: trade[1] }];
fill(GREAT, [
  { id: "blossom", fest: "blossom", isle: MILLFORD, icon: "🌸", name: "The Spring Gathering table", tell: "A table in the castle yard for all who come up the hill", done: "There will be a place for the whole town", gift: "gift-platter", wants: want(["Grilled fish", 0.3], ["Strawberry jam", 0.3], ["Bread", 0.4]) },
  { id: "derby", fest: "derby", isle: REALM, icon: "🎣", name: "The Lake Fair supper", tell: "Hot stew for everyone who fishes the fair, and a bowl to eat it from", done: "Every one of them will eat their fill", gift: "gift-platter", wants: want(["Fish stew", 0.34], ["Passata", 0.28], ["Pottery", 0.38]) },
  { id: "vintage", fest: "vintage", isle: MILLFORD, icon: "🌾", name: "The Winter Nights supper", tell: "The long table on the meadow, for all who brought the harvest in", done: "The reapers will eat till the lamps burn low", gift: "gift-platter", wants: want(["Roast meat", 0.32], ["Pumpkin soup", 0.3], ["Bread", 0.38]) },
  { id: "lantern", fest: "lantern", isle: SALTMOUTH, icon: "🕯️", name: "The Yule supper", tell: "Something hot for everyone who comes, and a light for every window", done: "Nobody will go cold or dark tonight", gift: "gift-platter", wants: want(["Fish stew", 0.34], ["Vegetable stew", 0.28], ["Candles", 0.38]) },
  { id: "shearing", isle: REALM, icon: "🐑", name: "The shearing supper", tell: "Every shepherd of the hills comes down with their flock, and they shear till dark", done: "The hills are full of singing", gift: "gift-bell", wants: want(["Roast meat", 0.3], ["Pickled onions", 0.26], ["Ale", 0.44]) },
  { id: "garrison", isle: MILLFORD, icon: "🏰", name: "Stores for Aldermere Castle", tell: "The garrison lays in food for half a year, and the cellars are bare", done: "The castle could sit out any siege", gift: "gift-keep", wants: want(["Dried fish", 0.36], ["Sauerkraut", 0.26], ["Bread", 0.38]) },
  { id: "fleet", isle: SALTMOUTH, icon: "⚓", name: "Stores for the spring fleet", tell: "Nine ships sail on the same tide, and every one of them wants filling", done: "They blew their horns for you, all nine", gift: "gift-ship", wants: want(["Smoked fish", 0.34], ["Sauerkraut", 0.26], ["Ale", 0.4]) },
  { id: "wedding", isle: MILLFORD, icon: "💍", name: "A wedding at the castle", tell: "Two families, a hundred guests and new cloth for every table", done: "The bells ring all over Millwath", gift: "gift-knot", wants: want(["Smoked fish", 0.3], ["Strawberry jam", 0.26], ["Cloth", 0.44]) },
]);
redo("gift-ship", { hint: "Fill the stores of the spring fleet at Saltwick" }); redo("gift-bell", { hint: "Lay the shearing supper at Lakeby" }); redo("gift-knot", { hint: "Provide for the wedding at Aldermere Castle" });
const deepFind = (id: string, name: string, icon: string, blurb: string) => DECOR.push({ id, name, icon, slot: "shelf", collect: "deep", hint: "Now and then with the gold from the wrecks of Rán's deep", blurb });
deepFind("deep-ring", "Silver arm ring", "💍", "Twisted from two rods. Somebody swore an oath on this"); deepFind("deep-cup", "Drowned king's cup", "🏺", "Horn and gold. It still tastes of salt"); deepFind("deep-comb", "Whalebone comb", "🐉", "Two beasts back to back, and not a tooth missing");
DECOR.push({ id: "gift-keep", name: "Little silver castle", icon: "🏰", slot: "shelf", collect: "great", hint: "Fill the stores of Aldermere Castle", blurb: "Every window is there, if you look closely" });

ISLE_NAME[SALTMOUTH] = TOWN3; ISLE_TITLE[SALTMOUTH] = TOWN3; ISLE_NAME[MILLFORD] = TOWN2; ISLE_TITLE[MILLFORD] = TOWN2; ISLE_NAME[REALM] = TOWN; ISLE_NAME.home = `your house in ${TOWN}`; ISLE_TITLE[REALM] = TOWN;

TELLERS[REALM] = { name: "Maud", greet: "Welcome to Lakeby market! Fish, bread, eggs in a basket, I buy it all. Bring crates on a cart and I pay better." };
SHOP_TALK[REALM] = "Everything a holding needs: a watering can, a hoe, creels for crayfish, a scythe. Hens, goats and sheep. Seed for the garden, and salt so your fish keeps. Plant it, water it, and it grows itself!";
ISLE_NEWS[REALM] = [
  "Follow the river out of the west end of the lake and it takes you down to the open sea, and to Saltwick on its west bank. Other fish down there, and whales, if you wait.",
  "The harbourmaster down at our dock sells sailing boats now. A net behind one of those and you'll never go hungry.",
  "Saltwick is all fish and salt and foreign wine. They've no bread, no beer and no pots: load a boat with those and let the river do the work.",
  "The mountains in the east are the end of the world, near enough. Nobody has ever got over them.",
  "Follow the west road to its end and you're in Millwath, with Aldermere Castle up on the hill behind it. An easy trot, and the horses know the way.",
  "Millwath has a potter, a tanner and a brewer, and not one baker. Take them bread and cloth on a wagon, and bring pots and ale back.",
  "My gran saw lights in the hills to the north-east, up in the old wood. She stepped on a twig, and that was that. Out they went.",
  "If you ever go looking for the elves, go on your hands and knees, and don't so much as sneeze. And leave the axe at home.",
  "There are deer in the woods and boar under the oaks. Take your bow, walk, don't run, and aim behind the shoulder.",
  "Edric at the inn pays well for wild meat, and the weaver takes hides. The smith has arrows when you run out.",
  "Things turn up in the woods by the roads: feathers, antlers, a coin now and then. Look for the glint.",
  "Pike as long as your arm in the deep water off the jetty. You'll want a better rod than that one.",
  "The watchman sees the whole lake from the top of his tower. He doesn't mind if you climb up.",
];
TELLERS[SALTMOUTH] = { name: "Philomena", greet: "Welcome to Saltwick market! If it came down the river I'll buy it, and if it came over the sea I'll sell it." };
SHOP_TALK[SALTMOUTH] = "Seed, saplings and salt, more salt than you'll ever want. For ships, see the harbourmaster on the quay: small ones for coastal trade, and one that would carry this whole market.";
ISLE_NEWS[SALTMOUTH] = [
  "Wine and spices come in here by the shipload. Take a crate up the river and they'll pay you half as much again.",
  "A merchant vessel won't move without two hands aboard. The harbourmaster signs them on.",
  "Out past the headland the tuna run, and the whales come up to look at you. You'll need a boat under you, not a bridge.",
  "There's salt to be raked in the pans south of the town. Nobody will stop you, so long as you leave some.",
  "Old Noll keeps the beacon burning on the hill. He likes a visitor who climbs up with something hot to eat.",
  "The road north goes over the hill to Millwath. By water it's quicker, and the river never needs shoeing.",
  "The barge goes up to Millwath and Lakeby whenever there's someone to pay for it.",
];
TELLERS[MILLFORD] = { name: "Cuthbert", greet: "Welcome to Millwath market! Come from Lakeby? Then I hope you've bread and cloth on that cart." };
SHOP_TALK[MILLFORD] = "Seed for the garden, salt, saplings, and clothes a cut above Lakeby's, if you'll forgive me saying so. Watering cans and hoes and beasts you'll have to buy from Maud, I'm afraid. I'm allergic to goats.";
ISLE_NEWS[MILLFORD] = [
  "The castle's always short of something. There's a board of their own up in the yard, by the gate, and they pay properly.",
  "Lakeby has no potter, no tanner and no brewer worth the name. Load up here, and Maud will be glad of you.",
  "Ysolt digs her clay from the bank by the river. She doesn't mind sharing, there's a lot of river.",
  "You can walk the castle wall the whole way round. Serjeant Oda pretends not to notice.",
  "The bell in the church tower wants a strong arm. The verger lets anybody have a pull.",
  "The mill's never stopped but twice. Once for a flood, and once for a cow.",
];
Object.assign(HI, {
  fish: ["Shh, you'll scare them off. …Ah, never mind, they're not biting anyway.", "Quiet day on the lake. Want to know a secret?"],
  draw: ["The town well's sweet water. Best for miles.", "Thirsty? There's plenty."],
  stand: ["Lovely weather for it, isn't it?", "Hello, stranger! New around here?"], talk: ["Nice to see a new face around here.", "Oh, hello! We were just talking about you, the newcomer."],
});
Object.assign(TIP, {
  fish: ["Look for ripples and a jumping fish: that's a school. Cast right over it, and tap the circle when the ring meets it.", "The rowboat on the shore will take you out to the deep water, and the harbourmaster at the dock sells better. Bigger fish out there, if your rod can reach them."],
  carry: ["Crates keep food fresh three times longer than your bag does.", "Fish or meat going off? Tap it in your pack and rub salt in: it keeps for good."],
  lean: ["Animals can be picked up and carried. Mind your back with the ram.", "Follow the road and you'll never be lost. It's off the road that people wander into the mountains."],
  draw: ["Sit and rest on a bench when your legs are tired. Nobody minds.", "Your hut can grow into a proper house. Ask Maud at the market about upgrades."],
  stand: ["The road west goes to Millwath. Pots, ale, leather, all things we can't make here. Take a cart.", "Doors open with a tap. Most houses here don't mind a visitor.", "Open ☰ and look at the 🗺 map. It's a big country."],
  clap: ["The fishing contests pay a cup and coins, and they'll mount the winner's fish.", "Best night of the year. Stay for the fiddler!"],
  mend: ["Barrels are for fish, crates for produce. Pack one full before you carry it.", "Salt keeps fish, and meat. Maud sells it by the pinch."],
});
fill(MEN, ["Wat", "Hugh", "Alard", "Oswin", "Piers", "Godfrey", "Rowan", "Simon", "Edric", "Tybalt"]);
fill(WOMEN, ["Agnes", "Isolde", "Mabel", "Edith", "Joan", "Rosamund", "Hilda", "Cecily"]);
