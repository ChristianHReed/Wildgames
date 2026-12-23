/**
 * What the realm has in place of the islands' things: its lake's fish, its market, its people's news, its festivals and
 * upgrades. The game's own lists (game/) are changed in place, once, after they are loaded and before a game starts.
 */
import { SPECIES, RODS, type Species } from "../game/catches";
import { LIKES } from "../game/running";
import { ARROW, BOW, SWORD, TOOLS, ISLE_NAME } from "../game/kit";
import { DEEDS } from "../game/property";
import { CHAPTERS, STEPS_ALL } from "../game/progress";
import { RANKS } from "../game/ranks";
import { PRICES, SHOP } from "../game/economy";
import { YARD } from "../game/yard";
import { FOOD, ICONS, RECIPES } from "../game/items";
import { addFood } from "../game/cook";
import { KEEPS } from "../game/pantry";
import { HOLDS } from "../game/storage";
import { FESTS, ISLE_TITLE } from "../game/festivals";
import { TELLERS, SHOP_TALK, ISLE_NEWS, HI, TIP, MEN, WOMEN } from "../game/talk";
import { DEFAULT_LOOK, OUTFITS } from "../farm/looks";
import { hex } from "../farm/farm-scene";

export const REALM = "realm", TOWN = "Lakeside";

/** keep only what `ok` in a list the rest of the game holds on to */
const keep = <T>(l: T[], ok: (v: T) => boolean) => { l.splice(0, l.length, ...l.filter(ok)); };
const fill = <T>(l: T[], v: T[]) => { l.splice(0, l.length, ...v); };

// ── the water ── (sea fish off the coast, as in the islands; these in the lake and the rivers)
const c = hex;
// (the sea off the realm's coast is shallower than the islands' deep)
const DEEP: Record<string, number> = { Dorado: 4, Amberjack: 5.5, "Bluefin tuna": 7, Swordfish: 8.5 };
const NOTE: Record<string, string> = { Lobster: "Blue until it's cooked; fetches a fortune", Squid: "Off the coast, at dusk best" };
const sea: Species[] = SPECIES.map((s) => ({ ...s, water: "sea" as const, deep: DEEP[s.name] ?? s.deep, note: NOTE[s.name] ?? s.note }));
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
} satisfies typeof LIKES);
const rods: Record<string, [string, string]> = {
  hand: ["Hand rod", "The shallows of lake, river and coast"], cane: ["Cane rod", "Reaches 4 m down: carp and eels, octopus and squid"],
  brass: ["Brass-reel rod", "Reaches 12 m down: pike and char, lobster and grouper"], deep: ["Heavy rod", "The giants: catfish and sturgeon, tuna and swordfish"],
};
for (const r of RODS) [r.name, r.blurb] = rods[r.id] ?? [r.name, r.blurb];

// (who you are before you have made your own character: no sailor)
DEFAULT_LOOK.kit = OUTFITS.findIndex((o) => o.name === "Vintner");

// ── what is sold, all at the one market ──
keep(TOOLS, (t) => t.id !== "pots");
TOOLS.splice(2, 0, BOW, SWORD); // (hunting and fighting: medieval/wildlife.ts)
for (const t of TOOLS) if (t.isle) t.isle = REALM;
const noDocks = new Set(["farmhouse", "estate", "dock2", "dock3", "net", "barn", "depot-skerry", "depot-highfield", "depot-vinara", "depot-porto", "farmhand", "deckhand", "captain"]);
keep(DEEDS, (d) => !noDocks.has(d.id));
for (const d of DEEDS) if (d.isle) d.isle = REALM;
SHOP[REALM] = [...SHOP.porto!];
const foreign = new Set(["palm", "orange", "lemon", "sandpath", "cypress"]);
keep(YARD, (y) => !foreign.has(y.id));
for (const y of YARD) y.isles = [REALM];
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

// ── the way up ── (the trader's path is all ships and docks: it comes with wagons and a second town)
const drop = new Set(["pots", "farmhouse", "estate", "hands", "net", "barn", "depot-skerry", "depot-highfield", "depot-vinara", "depot-porto", "farmhand", "deckhand", "captain"]);
keep(CHAPTERS, (ch) => ch.id !== "trader");
for (const ch of CHAPTERS) {
  keep(ch.steps, (s) => s.kind !== "boat" && !drop.has(s.id));
  for (const s of ch.steps) if (s.isle) s.isle = REALM;
}
fill(STEPS_ALL, CHAPTERS.flatMap((ch) => ch.steps));
const say = (id: string, unlocks: string[]) => { const s = STEPS_ALL.find((e) => e.id === id); if (s) s.unlocks = unlocks; };
say("cane", ["Reaches 4 m down: carp and eels, octopus and squid", "Casts farther, a little more time on each circle"]);
say("brass", ["Reaches 12 m down: pike and char, lobster and grouper", "4 slips before a fish gets away"]);
say("deep", ["The giants: catfish and sturgeon, tuna and swordfish", "Casts 24 m · 5 slips · rare fish bite more"]);
say("cottage", ["A bigger house: a second room, and a pergola to sit under"]);
say("jars", ["Make potted fish, relish and pickled onions", "They keep for good and sell best"]);
say("bedroll", ["Sleep under the stars: roll it out anywhere after dark", "Wake rested, and hungry slower all day"]);
CHAPTERS[0]!.blurb = "What everyone needs: tools, warm clothes and a better rod";
RANKS.fisher.names = ["New to the water", "Angler", "Lake hand", "Boatman", "Master fisher", "Old man of the lake"];
RANKS.fisher.how = "Grows with every fish you land"; CHAPTERS.find((ch) => ch.id === "fisher")!.blurb = RANKS.fisher.how;
RANKS.fisher.adds = ["", "", "The map (🗺️) shows where fish are running", "Fish bite sooner", "The map shows sturgeon out in the deep", "One catch in four brings one more"];

// ── places, festivals, people ──
ISLE_NAME[REALM] = TOWN; ISLE_NAME.home = `your house in ${TOWN}`; ISLE_TITLE[REALM] = TOWN;
const fest: Record<string, [string, string]> = {
  blossom: ["May Day", "Blossom on every tree and a dance on the green"], derby: ["Lake Fair", "The biggest fish wins a cup, then a dance on the green"],
  vintage: ["Harvest Home", "The last sheaf is in: a long table, and dancing till late"], lantern: ["Candle Night", "The Winter Cup for the most fish, then lanterns over the green"],
};
for (const f of FESTS) { f.isle = REALM; f.where = "the green"; const n = fest[f.id]; if (n) [f.name, f.tell] = n; if (f.contest) f.contest.rivals = ["Old Wat", "Hugh", "Maud"]; }

TELLERS[REALM] = { name: "Maud", greet: "Welcome to Lakeside market! Fish, bread, eggs in a basket, I buy it all." };
SHOP_TALK[REALM] = "Everything a holding needs: a watering can, a hoe, a scythe. Seed for the garden, and salt so your fish keeps. Plant it, water it, and it grows itself!";
ISLE_NEWS[REALM] = [
  "Follow the river out of the west end of the lake and it takes you down to the open sea. Other fish down there, and whales, if you wait.",
  "The mountains in the east are the end of the world, near enough. Nobody has ever got over them.",
  "They say there are castles over the hills, and towns ten times this size. All I've seen is Lakeside.",
  "There are deer in the woods and boar under the oaks. Take your bow, walk, don't run, and aim behind the shoulder.",
  "Edric at the inn pays well for wild meat, and the weaver takes hides. The smith has arrows when you run out.",
  "Pike as long as your arm in the deep water off the jetty. You'll want a better rod than that one.",
  "The watchman sees the whole lake from the top of his tower. He doesn't mind if you climb up.",
];
Object.assign(HI, {
  fish: ["Shh, you'll scare them off. …Ah, never mind, they're not biting anyway.", "Quiet day on the lake. Want to know a secret?"],
  draw: ["The town well's sweet water. Best for miles.", "Thirsty? There's plenty."],
  stand: ["Lovely weather for it, isn't it?", "Hello, stranger! New to Lakeside?"], talk: ["Nice to see a new face around here.", "Oh, hello! We were just talking about you, the newcomer."],
});
Object.assign(TIP, {
  fish: ["Look for ripples and a jumping fish: that's a school. Cast right over it, and tap the circle when the ring meets it.", "The rowboat on the shore will take you out to the deep water. Bigger fish out there, if your rod can reach them."],
  carry: ["Crates keep food fresh three times longer than your bag does.", "Barrels for fish, crates for everything else. A barrel with salt in it keeps fish for good."],
  lean: ["Animals can be picked up and carried. Mind your back with the ram.", "Follow the road and you'll never be lost. It's off the road that people wander into the mountains."],
  draw: ["Sit and rest on a bench when your legs are tired. Nobody minds.", "Your hut can grow into a proper house. Ask Maud at the market about upgrades."],
  stand: ["Doors open with a tap. Most houses here don't mind a visitor.", "Open ☰ and look at the 🗺 map. It's a big country."],
  clap: ["The fishing contests pay a cup and coins, and they'll mount the winner's fish.", "Best night of the year. Stay for the fiddler!"],
  mend: ["Barrels are for fish, crates for produce. Pack one full before you carry it.", "Salt keeps fish. Maud sells it by the pinch."],
});
fill(MEN, ["Wat", "Hugh", "Alard", "Oswin", "Piers", "Godfrey", "Rowan", "Simon", "Edric", "Tybalt"]);
fill(WOMEN, ["Agnes", "Isolde", "Mabel", "Edith", "Joan", "Rosamund", "Hilda", "Cecily"]);
