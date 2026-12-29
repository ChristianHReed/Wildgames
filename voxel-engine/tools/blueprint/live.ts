/**
 * What is in the game today, read out of the game's own lists, so the blueprint can't say what the game doesn't do.
 * Only the ways to play (`MECH` in mechanics.ts) are written by hand.
 */
import { TITLE } from "../../medieval/setting"; // (first, as on the page)
import { setting } from "../../game/setting";
import { MILLFORD, REALM, SALTMOUTH, TOWN, TOWN2, TOWN3 } from "../../medieval/terms";
import { PACK, TRADES, lakeside } from "../../medieval/lakeside";
import { MILLFORD_TRADES, millford } from "../../medieval/millford-life";
import { CASTLE_TRADES, castle } from "../../medieval/castle-life";
import { SALTMOUTH_TRADES, saltmouth } from "../../medieval/saltmouth-life";
import { HANDTOOLS, SOLD } from "../../medieval/shown";
import { CRAFTS } from "../../medieval/wares";
import { RAW, bears, fruits, gives } from "../../medieval/forage";
import { PLANTS, UNDER, type PlantName } from "../../medieval/undergrowth";
import { GROWS, TREES, treeNo, type TreeName } from "../../medieval/trees";
import { QUESTS } from "../../medieval/quests";
import { PASTOR, TOPICS } from "../../medieval/pastor";
import { PIECES } from "../../medieval/music";
import { ROCKS } from "../../medieval/rocks";
import { EATS } from "../../medieval/ecology";
import { YEAR } from "../../medieval/wildlife";
import { FOOD, ICONS, RECIPES, STATION_NAME } from "../../game/items";
import { BENCH, MAKES } from "../../game/making";
import { CLASSES, COATS, GEAR, SKILLS, WEAPON_CLASSES, isWeapon, tell } from "../../game/arms";
import { DECOR } from "../../game/decor";
import { LIVESTOCK, WHAT_FOR } from "../../game/barn";
import { GIFTS } from "../../game/flock";
import { FEED } from "../../game/livestock";
import { YARD } from "../../game/yard";
import { CROPS } from "../../game/crops";
import { REGULAR } from "../../game/network";
import { GREAT } from "../../game/orders";
import { GOODS } from "../../game/trade";
import { CUSTOMERS } from "../../game/customers";
import { priceOf, SHOP } from "../../game/economy";
import { FEST_WANTS, SEASON_WANTS, TRADING } from "../../game/demand";
import { CHAPTERS } from "../../game/progress";
import { RODS, SPECIES } from "../../game/catches";
import { FESTS, prizeFor } from "../../game/festivals";
import { TOOLS } from "../../game/kit";
import { PACKS } from "../../game/pack";
import { FLEET } from "../../game/fleet";
import { HELPERS } from "../../game/helpers";
import { PATHS, RANKS } from "../../game/ranks";
import { HEALS, WAKES, WETS } from "../../game/survival";
import { SEASONS } from "../../game/seasons";
import { useOf } from "../../game/things";
import { label } from "../../game/cook";
import type { Quest } from "../../game/quests";
import type { Edge, Kind, Node, Rel, Status, Sys } from "./graph";
import { MECH, MECH_LINKS } from "./mechanics";
import { source } from "../../medieval/spoils";

export const nodes = new Map<string, Node>(), edges: Edge[] = [];
export const say = (s: string) => setting.words(s).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
/** the words a thing is called by */
export const called = (k: string) => { const s = say(label(k)); return s[0]!.toUpperCase() + s.slice(1); };
export function add(id: string, kind: Kind, name: string, sys: Sys, o: Partial<Node> = {}) {
  if (nodes.has(id)) return nodes.get(id)!;
  const n: Node = { id, kind, name, sys, st: "live", ...o }; nodes.set(id, n); return n;
}
const seen = new Set<string>();
export function link(from: string, to: string, rel: Rel, note?: string | number, st?: Status) {
  const k = `${from}|${to}|${rel}|${note ?? ""}`; if (seen.has(k)) return; seen.add(k);
  edges.push(st && st !== "live" ? [from, to, rel, note === undefined ? "" : `${note}`, st] : note === undefined ? [from, to, rel] : [from, to, rel, `${note}`]);
}
const coins = (n: number) => `${Math.round(n * 10) / 10} coins`, cap = (s: string) => s[0]!.toUpperCase() + s.slice(1), list = (l: readonly string[]) => l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`;

const l0 = lakeside(() => 1); // (what lies on the tables is listed as each town is laid out)
const TOWNS: { id: string; name: string; trades: typeof TRADES; sold: Record<string, number> }[] = [];
const lay = (id: string, name: string, trades: typeof TRADES, go: () => unknown) => { for (const k of Object.keys(SOLD)) delete SOLD[k]; go(); TOWNS.push({ id, name, trades, sold: { ...SOLD } }); };
lay("lakeby", TOWN, TRADES, () => lakeside(() => 1)); lay("millwath", TOWN2, MILLFORD_TRADES, () => millford(() => 1, l0.teams)); lay("castle", "Aldermere Castle", CASTLE_TRADES, () => castle(() => 1, l0.teams)); lay("saltwick", TOWN3, SALTMOUTH_TRADES, () => saltmouth(() => 1, l0.teams));
const MARKET: Record<string, string> = { [REALM]: "lakeby", [MILLFORD]: "millwath", [SALTMOUTH]: "saltwick" };

// ── the seasons and the country ──
for (const s of SEASONS) { const y = YEAR[s.id]; add(`season:${s.id}`, "season", cap(s.name), "land", { ic: s.icon, d: say(s.tell), f: [["The hunting", `${say(y.sub)}`]] }); }
const COUNTRY: Record<string, [string, string, string]> = {
  shore: ["Shore", "🏖️", "The sea's sand and dunes: black in the north, white in the south, golden elsewhere."], bank: ["River banks and lakesides", "🏞️", "The edge of a lake or a river."], bog: ["Bog", "💧", "Flat, wet, open ground with pools."],
  meadow: ["Meadow", "🌼", "Open grass with wild flowers and lone trees."], greenwood: ["Greenwood", "🌳", "Oak, ash, elm and birch, low down."], pinewood: ["Pinewood", "🌲", "Spruce, pine and larch on higher ground."],
  oldwood: ["Old wood", "🌲", "The middle of a big wood, where nobody has felled: giants of 23 to 32 m."], ironwood: ["Ironwood", "🌲", "The black forest on the north coast, where the great wolves live. More deer and boar than any other wood."], heath: ["Heath", "🪻", "Open heather on poor ground."], fell: ["Fells", "⛰️", "Above the trees."], snow: ["Snow", "❄️", "The high tops. Nothing grows here."], water: ["Lakes, rivers and sea", "🌊", "Fresh water you can drink, and salt water you can't."],
};
for (const [k, [name, ic, d]] of Object.entries(COUNTRY)) add(`country:${k}`, "country", name, "land", { ic, d });

// ── goods ──
const RAWS = new Set<string>([...RAW, "Wood", "Stone", "Flint", "Iron ore", "Flowers", "Wild meat", "Hide", "Antler", "Leaves", "Hay"]);
const MATERIAL = new Set(["Iron", "Planks", "Cloth", "Dyed cloth", "Leather", "Rope", "Sailcloth", "Cask", "Pottery", "Candles", "Salt", "Arrow", "Clay", "Blade poison", "Moss bandage", "Compost", "Spoiled food", "Wood", "Stone", "Flint", "Iron ore", "Hide", "Antler", "Wool", "Water jug"]);
const seeds = new Map(CROPS.map((c) => [c.seed, c])), yards = new Map(YARD.map((y) => [y.item, y]));
const CLAY = "Clay";
export function item(k: string, o: Partial<Node> = {}) {
  const y = yards.get(k); if (y) return `yard:${y.id}`; if (seeds.has(k)) return `seed:${k}`;
  const id = `item:${k}`; if (nodes.has(id)) return id;
  const eat = FOOD[k], crop = CROPS.find((c) => c.crop === k), wild = RAWS.has(k), f: [string, string][] = [];
  if (eat) f.push(["Eaten", `fills ${eat} of 100 food`]); if (WETS[k]) f.push(["Drink", `fills ${WETS[k]} of 100 water`]); if (HEALS[k]) f.push(["Mends", `${HEALS[k]} of 100 health`]); if (COATS[k]) f.push(["On a blade or arrow", `${Math.round((COATS[k]!.harm - 1) * 100)}% more harm for ${COATS[k]!.secs / 60} minutes`]);
  const p = priceOf(k); if (p) f.push(["Market price", `about ${coins(p)}`]);
  const kind: Kind = eat || RECIPES.some((r) => r.out === k && r.at !== "compost") && !MATERIAL.has(k) ? "food" : "item";
  const sys: Sys = MATERIAL.has(k) || wild ? "craft" : crop ? "farm" : kind === "food" || k === "Flour" || k === "Honey" || k === "Spices" ? "food" : SPECIES.some((s) => s.item === k) ? "fish" : ["Milk", "Egg"].includes(k) ? "farm" : kind === "item" ? "craft" : "food";
  add(id, kind, called(k), sys, { ic: ICONS[k], d: say(useOf(k)) || undefined, f, price: p || undefined, ...o }); return id;
}

// ── what grows wild ──
const grown = (id: string, name: string, kind: Kind, ic: string, where: string[], yields: Map<string, string[]>, f: [string, string][] = []) => {
  add(id, kind, name, "land", { ic, f }); for (const w of where) link(`country:${w}`, id, "home"); for (const [k, when] of yields) link(id, item(k), "gives", when.length === 4 ? "all year" : list(when));
};
const TREE_AT: Record<string, string[]> = { low: ["greenwood"], high: ["pinewood"], water: ["bank"], field: ["meadow"], fell: ["fell", "heath"], shore: ["shore"], old: ["oldwood"], iron: ["ironwood"] };
for (const p of Object.keys(PLANTS) as PlantName[]) {
  const y = new Map<string, string[]>(); for (const s of SEASONS) { const g = bears(p, s.id) ?? gives(PLANTS[p].name, s.id); if (g) y.set(g.item, [...(y.get(g.item) ?? []), s.name.toLowerCase()]); }
  const where = Object.entries(UNDER).filter(([, u]) => u!.grow.some((g) => g[0] === p) || u!.also?.some((g) => g[0] === p)).map(([b]) => b);
  grown(`plant:${p}`, plantName(p), "plant", p === "cep" || p === "chanterelle" || p === "agaric" ? "🍄" : "🌿", where.length ? where : ["water"], y);
}
function plantName(p: string) { const N: Record<string, string> = { garlic: "Wild garlic", cowparsley: "Cow parsley", cottongrass: "Cotton grass", softrush: "Soft rush", marigold: "Marsh marigold", seaholly: "Sea holly", agaric: "Fly agaric", avens: "Mountain avens", litter: "Fallen leaves", lily: "Water lily", iris: "Yellow iris", cep: "Cep" }; return N[p] ?? cap(p.replace(/([A-Z])/g, " $1").toLowerCase()); }
const TREE_NAMES: Record<string, string> = { oakA: "Oak", ash: "Ash", elm: "Elm", birchA: "Birch", aspen: "Aspen", rowan: "Rowan", birdcherry: "Bird cherry", spruceA: "Spruce", pine: "Scots pine", larch: "Larch", alder: "Alder", willow: "Willow", hawthorn: "Hawthorn", fellbirch: "Fell birch", hazel: "Hazel", holly: "Holly", elder: "Elder", youngash: "Young ash", dogrose: "Dog rose", youngspruce: "Young spruce", juniper: "Juniper", dwarfbirch: "Dwarf birch", gorse: "Gorse", seabuckthorn: "Sea buckthorn", ironspruceA: "Black spruce", irondead: "Dead spruce", youngiron: "Young black spruce", oldiron: "Old black spruce", oldoak: "Old oak", oldash: "Old ash", oldspruce: "Old spruce", oldpine: "Old pine", yew: "Yew" };
export const treeIds: [string, number][] = [];
for (const t of Object.keys(treeNo) as TreeName[]) {
  if (/B$/.test(t) && TREE_NAMES[t.replace(/B$/, "A")]) continue; // (a second shape of the same tree)
  const where = new Set<string>(); for (const [k, at] of Object.entries(TREE_AT)) { const g = k === "old" ? [...GROWS.old.low, ...GROWS.old.high] : [...GROWS[k as "low"].trees, ...GROWS[k as "low"].brush]; if (g.includes(t)) at.forEach((a) => where.add(a)); }
  if (t === "yew") { where.add("greenwood"); where.add("pinewood"); } // (deep in a wood with giants: land.ts treeAt)
  if (t === "oldiron") where.add("ironwood");
  const y = new Map<string, string[]>([["Wood", ["spring", "summer", "autumn", "winter"]]]); for (const s of SEASONS) { const g = fruits(t, s.id); if (g) y.set(g.item, [...(y.get(g.item) ?? []), s.name.toLowerCase()]); }
  grown(`tree:${t}`, TREE_NAMES[t] ?? cap(t), "tree", "🌳", [...where], y, /^old/.test(t) ? [["To fell it", "up to 8 blows of the axe"]] : []); treeIds.push([`tree:${t}`, treeNo[t]]);
}
add("plant:grass", "plant", "Tall grass", "land", { ic: "🌾", d: "Knee high, in drifts with six kinds of wild flower. Cut it with a sickle, a scythe or a low sword cut." }); link("plant:grass", item("Hay"), "gives", "mown"); link("plant:grass", item("Flowers"), "gives", "3 flowering plants make one"); link("country:meadow", "plant:grass", "home");
add("rock:rocks", "rock", "Rocks of the hills", "land", { ic: "🪨", d: "Sea stacks, basalt columns, limestone blocks, boulders and crags. Every one can be worked, and is full again after two days.", f: [["Kinds", `${Object.keys(ROCKS).length} in the land`]] });
for (const [k, n] of [["Flint", "by hand"], ["Stone", "with a pick"], ["Iron ore", "with a pick"]] as const) link("rock:rocks", item(k), "gives", n); link("country:fell", "rock:rocks", "home"); link("country:shore", "rock:rocks", "home"); link("country:pinewood", "rock:rocks", "home");
link("country:bank", item(CLAY), "gives");

// ── animals ── (what each gives is SPECS in medieval/wildlife.ts, which it keeps to itself)
const BEASTS: [string, string, string, string, [string, string][], string[], string][] = [
  ["deer", "Deer", "🦌", "Herds of hinds with a stag or two. They hear you, listen, and bolt.", [["Wild meat", "4 to 5"], ["Hide", "1"], ["Antler", "stags"]], ["meadow", "greenwood", "pinewood"], ""],
  ["boar", "Boar", "🐗", "Tough, and in the woods, most of all in autumn.", [["Wild meat", "4"], ["Hide", "1"]], ["greenwood", "oldwood"], ""],
  ["goat", "Mountain goat", "🐐", "Up on the heights. In winter they come down.", [["Wild meat", "2"], ["Hide", "1"]], ["fell", "heath"], ""],
  ["wolf", "Wolf", "🐺", "Hunts the herds. A hungry one looks at you, and packs are bigger in winter.", [["Hide", "1"]], ["pinewood", "greenwood"], "danger"],
  ["bear", "Bear", "🐻", "Rare and very tough. Sleeps through the winter.", [["Hide", "2"]], ["pinewood", "oldwood"], "danger"],
  ["lion", "Lynx", "🐆", "The fastest thing on land. Rare, and it hunts alone.", [["Hide", "1"]], ["pinewood", "fell"], "danger"],
];
for (const [k, name, ic, d, g, where, bad] of BEASTS) { add(`animal:${k}`, "animal", name, "wild", { ic, d, f: bad ? [["Danger", "can attack you when it is hungry"]] : [] }); for (const [i, n] of g) link(`animal:${k}`, item(i), "gives", n); for (const w of where) link(`country:${w}`, `animal:${k}`, "home"); if (bad) { link(`animal:${k}`, "need:health", "leads", "a bite takes health"); } }
add("animal:hare", "animal", "Hare", "wild", { ic: "🐇", d: "Small and quick, and what the lynx lives on." }); link("animal:hare", item("Wild meat"), "gives", "1"); for (const w of ["meadow", "heath", "shore"]) link(`country:${w}`, "animal:hare", "home");
add("animal:raven", "animal", "Raven", "wild", { ic: "🐦‍⬛", d: "Comes down to what others left dead. Where ravens circle, something has been killed." }); for (const b of ["wolf", "bear", "lion"]) link(`animal:${b}`, "animal:raven", "eats", "what it leaves");
const NEW: [string, string, string, string, [string, string][], string[]][] = [
  ["elk", "Elk", "🫎", "The biggest thing on four hooves in the realm. Alone or in twos, in bogs and pinewoods.", [["Wild meat", "7"], ["Hide", "2"], ["Antler", "2, bulls"]], ["bog", "pinewood", "ironwood", "bank"]],
  ["reindeer", "Reindeer", "🦌", "Herds on the heights and the heaths, in the snow too.", [["Wild meat", "4"], ["Hide", "1"], ["Antler", "1"]], ["fell", "snow", "heath"]],
  ["beaver", "Beaver", "🦫", "Lives by lakes and rivers, and swims off when it hears you.", [["Wild meat", "1"], ["Hide", "1"]], ["water"]],
  ["otter", "Otter", "🦦", "Fishes along lakes and rivers.", [["Hide", "1"]], ["water"]],
  ["seal", "Seal", "🦭", "Lies on the beaches and fishes at sea. It leaves the water when orcas are near.", [["Wild meat", "3"], ["Hide", "1"]], ["water", "shore"]],
  ["fox", "Fox", "🦊", "Catches hares and birds, and runs from people. White on the heights.", [["Hide", "1"]], ["meadow", "greenwood", "oldwood", "heath", "fell", "snow"]],
  ["grouse", "Grouse", "⟦bird⟧", "Flies up from under your feet. A ptarmigan in the snow.", [["Wild meat", "1"], ["Down", "2"]], ["pinewood", "oldwood", "heath", "fell", "snow", "greenwood", "bog"]],
  ["goose", "Goose", "🪿", "Flocks in the bogs and on fresh water.", [["Wild meat", "2"], ["Down", "4"]], ["bog", "water", "meadow", "shore"]],
];
for (const [k, name, ic, d, g, where] of NEW) { add(`animal:${k}`, "animal", name, "wild", { ic, d }); for (const [i, n] of g) link(`animal:${k}`, item(i), "gives", n); for (const w of where) link(`country:${w}`, `animal:${k}`, "home"); }
for (const [k, name, ic, d] of [["dolphin", "Dolphin", "🐬", "Rounds up a school with gulls over it, and rides with a boat under way."], ["orca", "Orca", "🐬", "Hunts tuna and seals. When the fish go, the orcas go."], ["whale", "Whale", "🐬", "Comes up through a school of fish, mouth open."]] as const) { add(`animal:${k}`, "animal", name, "wild", { ic, d, f: [["Hunted", "no: to look at only"]] }); link("country:water", `animal:${k}`, "home", "the sea"); if (k !== "orca") link("country:water", `animal:${k}`, "eats", "the small fish"); link("mech:fishing", `animal:${k}`, "leads", "what you net, they go without"); }
link("animal:seal", "animal:orca", "eats"); link("fish:Bluefin tuna", "animal:orca", "eats");
// (who eats what: EATS in medieval/ecology.ts)
for (const [k, e] of Object.entries(EATS)) { const id = k === "greatwolf" ? "monster:greatwolf" : `animal:${k}`; if (e.grass) link("plant:grass", id, "eats"); for (const [n, ripe] of e.plants) link(`plant:${n}`, id, "eats", ripe ? "when it is ripe" : undefined); for (const q of e.prey ?? []) link(`animal:${q}`, id, "eats"); if (e.fish) link("country:water", id, "eats", "fish in the shallows"); }
for (const k of ["Fish", "Wild meat", "Dried fish"]) link(item(k), "mech:bait", "needs");

// ── fish ──
for (const s of SPECIES) {
  const id = `fish:${s.name}`; add(id, "fish", say(s.name), "fish", { ic: s.icon, d: s.note ? say(s.note) : undefined, f: [["Size", `${s.min} to ${s.max} cm`], ["Lives", s.water === "fresh" ? "in lake and river" : "in the sea"]] });
  link(id, item(s.item), "gives", (s.n ?? 1) > 1 ? `counts as ${s.n}` : undefined); link("country:water", id, "home", s.water === "fresh" ? "fresh water" : "sea"); link(`rod:${RODS[s.rod ?? 0]!.id}`, id, "needs", s.rod ? "or better" : "any rod");
}
RODS.forEach((r) => { add(`rod:${r.id}`, "tool", r.name, "fish", { ic: r.icon, d: say(r.blurb), f: [r.price ? ["Price", coins(r.price)] : ["Price", "yours from the start"], ["Line", `${r.line} m deep`]] }); link(`rod:${r.id}`, "mech:fishing", "needs"); });

// ── crops, animals at home, the garden ──
for (const c of CROPS) {
  const s = `seed:${c.seed}`; add(s, "seed", called(c.seed), "farm", { ic: c.icon }); item(c.crop); const id = item(c.crop); add(`crop:${c.crop}`, "crop", `${called(c.crop)} plant`, "farm", { ic: c.icon, d: say(c.use), f: [["Grows in", `${Math.round(c.secs / 60 * 10) / 10} minutes`], ["Gives", `${c.gives} a picking${c.again ? ", and grows back" : ""}`]] });
  link(s, `crop:${c.crop}`, "into"); link(`crop:${c.crop}`, id, "gives", c.gives); for (const n of c.seasons) link(`season:${n}`, `crop:${c.crop}`, "time"); link("mech:growing", `crop:${c.crop}`, "leads");
  for (const t of TRADING) if (SHOP[t]!.some((x) => x.item === c.seed)) link(`market:${MARKET[t]}`, s, "sells", coins(SHOP[t]!.find((x) => x.item === c.seed)!.price));
}
const BEAST_IC: Record<string, string> = { hen: "🐔", goat: "🐐", sheep: "🐑", lamb: "🐑" };
for (const a of LIVESTOCK[REALM]!) { const id = `farm:${a.kind}`; add(id, "farmbeast", a.kind === "goat" ? "Milk goat" : cap(a.kind), "farm", { ic: BEAST_IC[a.kind], d: say(WHAT_FOR[a.kind]), f: [["Price", coins(a.price)]] }); const g = GIFTS[a.kind]; if (g) link(id, item(g.item), "gives", `${g.n} every ${g.every / 60} game hours`); link("market:lakeby", id, "sells", coins(a.price)); link("mech:livestock", id, "leads"); }
link("farm:lamb", "farm:sheep", "leads", "after 3 days fed"); link("farm:sheep", "farm:lamb", "gives", "two of them, at a full trough");
for (const k of [...FEED, "Hay"]) if (k !== "Blueberries" || true) link(item(k), "mech:livestock", "needs", "feed for the trough");
for (const y of YARD) {
  const id = `yard:${y.id}`; add(id, "yard", say(y.item), "farm", { ic: y.icon, d: say(y.blurb), f: [["Price", coins(y.price)]] }); if (y.fruit) link(id, item(y.fruit), "gives", y.seasons ? list(y.seasons.map((n) => SEASONS[n]!.name.toLowerCase())) : undefined);
  for (const t of TRADING) if (y.isles?.includes(t)) link(`market:${MARKET[t]}`, id, "sells", coins(y.price)); link(id, "mech:build", "needs");
  if (y.kind === "tree" || y.kind === "bush" || y.kind === "flower") link(id, "yard:skeps", "helps", "more honey with flowers and fruit near");
}

// ── making ──
const STATION_OF: Record<string, string> = { rack: "upgrade:deed:rack", jars: "upgrade:deed:jars", smoke: "upgrade:deed:smoke", compost: "upgrade:deed:compost" };
const ST_D: Record<string, string> = { quern: "In your kitchen, and at the bakery.", oven: "In your kitchen, and at the bakery.", pot: "In your kitchen. A campfire does all a pot does.", jars: "Jars and pots keep for good, and sell best.", rack: "Dried food keeps for good.", smoke: "A whole barrel's worth at a time.", compost: "By your garden, from the start. The hot bin makes twice as much, twice as quick.", vat: "Where grapes are trodden." };
const used = new Set(RECIPES.map((r) => r.at));
for (const at of used) add(`station:${at}`, "station", STATION_NAME[at], "food", { ic: ({ quern: "🌾", oven: "🍞", pot: "🍲", jars: "🫙", rack: "🎏", compost: "🪱", smoke: "💨", vat: "🍇" } as Record<string, string>)[at], d: ST_D[at] });
const NO_VAT = "vat"; { const v = nodes.get(`station:${NO_VAT}`); if (v) { v.st = "leftover"; v.d = "Where grapes are trodden into wine. The Realm has none, so the recipe can't be made: wine is only landed at Saltwick."; } }
for (const r of RECIPES) { if (r.at === NO_VAT) { link(`station:${NO_VAT}`, item(r.out), "made", "nowhere to do it", "leftover"); for (const k of Object.keys(r.needs)) link(item(k), item(r.out), "into", "nowhere to do it", "leftover"); continue; } const o = item(r.out); for (const [k, n] of Object.entries(r.needs)) link(item(k), o, "into", n); link(`station:${r.at}`, o, "made", r.n > 1 ? `${r.n} at a time` : undefined); }
for (const [k, u] of Object.entries(STATION_OF)) if (k !== "compost") link(u, `station:${k}`, "needs"); else link(u, "station:compost", "helps", "twice as much, twice as quick");
const WORKSHOP: Record<string, string> = { salt: "trade:salter", cask: "trade:cooper", sail: "trade:sailmaker", cure: "trade:fishmonger", clay: "trade:potter", wax: "trade:chandler", ale: "trade:brewer", heather: "trade:brewer", nettle: "trade:weaver", down: "trade:weaver", tan: "trade:tanner", mince: "trade:butcher", grind: "trade:miller" };
for (const [k, c] of Object.entries(CRAFTS)) { const o = item(c.to); if (!WORKSHOP[k]) throw new Error(`no workshop for ${k}`); for (const [i, n] of Object.entries(c.needs)) link(item(i), o, "into", c.n > 1 ? `${n} make ${c.n}` : n); link(WORKSHOP[k]!, o, "made", "from what you bring"); }
link(item("Wool"), item("Cloth"), "into", 3); link("trade:weaver", item("Cloth"), "made", "from what you bring"); // (the loom: medieval/shown.ts)
link(item("Compost"), "mech:growing", "needs", "plants grow twice as fast"); add("item:Spoiled food", "item", "Spoiled food", "food", { ic: ICONS["Spoiled food"], d: say(useOf("Spoiled food")) }); link("mech:keeping", "item:Spoiled food", "leads", "food left too long");
for (const [k, b] of Object.entries(BENCH)) { if (k === "hand") { add("bench:hand", "bench", "By hand", "craft", { ic: "✋", d: "Out of the pack, wherever you are." }); continue; } add(`bench:${k}`, "bench", b.name, "craft", { ic: b.icon, d: `${cap(b.where)}. ${b.sold}.`, }); for (const t of b.tools) link(`tool:${t}`, `bench:${k}`, "needs"); }
for (const [t, p] of Object.entries(HANDTOOLS)) { add(`tool:${t}`, "tool", t, "craft", { ic: ICONS[t], d: say(useOf(t)), f: [["Price", coins(p)]] }); link(t === "Plane" ? "trade:carpenter" : "trade:smith", `tool:${t}`, "sells", coins(p)); }
link("trade:smith", "bench:forge", "home"); link("trade:smith", "bench:anvil", "home"); link("trade:carpenter", "bench:wood", "home");
add("mech:campfire", "mech", MECH.campfire![0], "body");
for (const m of MAKES) {
  const o = m.out as Record<string, string>, to = o.item ? item(o.item) : o.gear ? `gear:${o.gear}` : o.tool ? `tool:${o.tool}` : o.pack ? `pack:${o.pack}` : o.box ? `box:${o.box}` : "mech:campfire", n = "n" in m.out && (m.out as { n: number }).n > 1 ? (m.out as { n: number }).n : 0;
  for (const [k, q] of Object.entries(m.needs)) link(item(k), to, "into", n ? `${q} make ${n}` : q); link(`bench:${m.at}`, to, "made");
}
for (const p of PACKS) { add(`pack:${p.id}`, "upgrade", p.name, "move", { ic: "🎒", f: [["Room", `${p.slots} kinds of thing`]] }); link(`pack:${p.id}`, "mech:pack", "needs"); }
for (const [k, name, ic, d] of [["chest", "Chest", "🧰", "Holds 60 of anything, and rides on a cart."], ["crate", "Crate", "📦", "Keeps fresh food three times longer, and sells whole at a market."]] as const) { add(`box:${k}`, "item", name, "craft", { ic, d }); link(`box:${k}`, "mech:keeping", "needs"); } link("box:crate", "mech:market", "needs", "a crate sells for 30% more off a cart");

// ── arms ──
const SKILL_IC: Record<string, string> = { sword: "⚔️", spear: "🔱", seax: "⟦seax⟧", waraxe: "🪓", great: "⟦daneaxe⟧", throw: "⟦throwaxe⟧", bow: "🏹", saddle: "🐎" };
for (const [k, s] of Object.entries(SKILLS)) add(`skill:${k}`, "skill", s.name, "arms", { ic: s.icon ?? SKILL_IC[k], d: say(s.how), f: s.adds.slice(1).map((a, i) => [`Level ${i + 1}`, say(a)] as [string, string]) });
for (const g of GEAR) {
  const id = `gear:${g.id}`; add(id, "gear", g.name, "arms", { ic: g.icon, d: say(g.blurb), f: [["What it does", say(tell(g))], ["Price", g.made || (isWeapon(g) && g.won) ? "never sold" : g.price ? coins(g.price) : "yours from the start"], ...(isWeapon(g) && source(g.id) ? [["Found", say(source(g.id)!)] as [string, string]] : [])] });
  if (isWeapon(g)) { link(id, `skill:${g.cls}`, "trains"); link(id, g.cls === "bow" ? "mech:hunting" : "mech:fight", "needs"); } else if (g.hush) link(id, "mech:sneak", "helps", "your steps make half the noise"); else link(id, "mech:fight", "helps", "a bite hurts less");
  if (g.price && !g.made && !(isWeapon(g) && g.won)) { link("trade:smith", id, "sells", coins(g.price)); link("trade:armourer", id, "sells", coins(g.price)); }
}
link("mech:riding", "skill:saddle", "trains", "shoot from the saddle"); for (const c of CLASSES) link(`skill:${c}`, c === "bow" ? "mech:hunting" : "mech:fight", "helps"); link("skill:saddle", "mech:hunting", "helps");
link(item("Arrow"), "mech:hunting", "needs"); link("trade:smith", item("Arrow"), "sells"); link(item("Blade poison"), "mech:fight", "helps", "50% more harm for 4 minutes"); link(item("Blade poison"), "mech:hunting", "helps", "on arrows");
void WEAPON_CLASSES;

// ── the towns ──
const PLACE_D: Record<string, string> = { lakeby: "The first town, by the lake. Your house and garden are here, with the smith, the baker, the carpenter and the dock.", millwath: "A river town a kilometre west by road: brewer, potter, tanner, mill, the church and the guildhall.", castle: "The jarl's castle, cut into the hill above Millwath behind a wall that giants are said to have built.", saltwick: "The port where the river meets the sea. The bigger ships are built here." };
for (const t of TOWNS) {
  add(`place:${t.id}`, "place", t.name, "town", { ic: t.id === "castle" ? "🏰" : t.id === "saltwick" ? "⚓" : "🏘️", d: PLACE_D[t.id] });
  if (t.id !== "castle") { add(`market:${t.id}`, "trade", `${t.name} market`, "town", { ic: "🧺", d: "Buys any goods at today's price, sells seeds, trees, animals and upgrades, and has the town's orders." }); link(`place:${t.id}`, `market:${t.id}`, "home"); link(`market:${t.id}`, "mech:market", "needs"); }
  for (const s of t.trades) {
    const id = `trade:${s.id}`, who = say(s.who).replace(/'s stall$/, ""); add(id, "trade", s.name, "town", { ic: s.icon, f: [["Open", s.hours[1] - s.hours[0] >= 24 ? "day and night" : `${s.hours[0]}:00 to ${s.hours[1]}:00`], ...(s.chore ? [["Work for you", `${say(s.chore.name)}: ${s.chore.item ? called(s.chore.item) : `${(s.chore as { pay?: number }).pay ?? 0} coins`}`] as [string, string]] : [])] });
    link(`place:${t.id}`, id, "home"); person(who, `Keeps the ${s.name.replace(/^The /, "").toLowerCase()} in ${t.name}.`.replace(/Keeps the (crane|steward)/, (_, w) => w === "crane" ? "Works the crane" : "The steward").replace("The steward in Aldermere Castle.", "The steward of Aldermere Castle."), t.id, s.icon); link(`person:${who}`, id, "runs");
    for (const b of s.buys ?? []) link(item(b.item), id, "buys", `${coins(b.price)} each, ${b.n} a day`); for (const b of s.sells ?? []) link(id, item(b.item), "sells", b.price ? coins(b.price) : undefined);
    if (s.chore) { link(id, "mech:chores", "leads"); if (s.chore.item) link(id, item(s.chore.item), "gives", "for a chore"); }
  }
  for (const [k, p] of Object.entries(t.sold)) { const own = t.trades.find((s) => s.sells?.some((x) => x.item === k)); if (!own) link(t.id === "castle" ? "place:castle" : `market:${t.id}`, item(k), "sells", `off the stalls, ${coins(p)}`); }
}
for (const k of PACK) link("trade:pedlar", item(k), "sells", "some days");
for (const t of TRADING) {
  const m = MARKET[t]!; for (const s of SHOP[t]!) if (!seeds.has(s.item) && !yards.has(s.item)) link(`market:${m}`, item(s.item), "sells", coins(s.price)); for (const k of GOODS[t]!) link(`market:${m}`, item(k), "sells", "by the crate, to sell elsewhere");
  add(`contract:${m}`, "contract", `Contracts in ${nodes.get(`place:${m}`)!.name}`, "town", { ic: "📜", d: "The same goods every two days, at a price that never drops, and more for each delivery in a row.", f: [["Opens at", "Trader rank 2, Carter, once the town knows you"]] }); link(`market:${m}`, `contract:${m}`, "home"); link("rank:trader", `contract:${m}`, "then", "rank 2"); for (const k of REGULAR[t]!) link(item(k), `contract:${m}`, "wanted");
  for (const c of CUSTOMERS[t] ?? []) { person(c.name, `${say(c.role)}. ${say(c.why)}`, m, c.icon); link(`market:${m}`, `person:${c.name}`, "meets", "at the market"); for (const w of c.wants) link(item(w.item), `person:${c.name}`, "wanted", `${w.n}, on some days`); }
}
for (const g of GREAT) { const id = `order:${g.id}`; add(id, "order", g.name, "town", { ic: g.icon, d: say(g.tell), f: [["Opens at", "three ranks that add up to 5"]] }); link(`market:${MARKET[g.isle]}`, id, "home"); for (const w of g.wants) link(item(w.item), id, "wanted", ({ fisher: "caught or hunted", farmer: "grown", trader: "from another town" } as Record<string, string>)[w.path]); if (g.fest) link(id, `feast:${g.fest}`, "leads", "its supper"); link(id, `decor:${g.gift}`, "pays"); }
export function person(name: string, d: string, place: string | null, ic = "🧑") { const id = `person:${name}`; if (!nodes.has(id)) { add(id, "person", name, "quest", { d, ic }); if (place) link(`place:${place}`, id, "home"); } return id; }

// ── ranks and upgrades ──
for (const p of PATHS) { const r = RANKS[p]; add(`rank:${p}`, "rank", say(r.title), "rise", { ic: r.icon, d: say(r.how), f: r.names.map((n, i) => [`Rank ${i}`, `${say(n)}${r.adds[i] ? `. ${say(r.adds[i]!)}` : ""}`] as [string, string]) }); }
link("mech:fishing", "rank:fisher", "trains"); link("mech:growing", "rank:farmer", "trains"); link("mech:gather", "rank:farmer", "trains"); link("mech:livestock", "rank:farmer", "trains"); link("mech:loads", "rank:trader", "trains"); link("mech:market", "rank:trader", "trains");
for (const c of CHAPTERS) for (const s of c.steps) {
  const id = s.kind === "boat" ? `boat:${s.id}` : s.kind === "rod" ? `rod:${s.id}` : s.kind === "tool" ? `tool:${s.id}` : `upgrade:${s.kind}:${s.id}`, sys: Sys = s.kind === "boat" || s.kind === "crew" || s.id === "wagon" || s.id === "tyres" ? "move" : s.kind === "rod" || s.id === "net" || s.id === "pots" ? "fish" : "rise";
  const n = add(id, s.kind === "boat" ? "boat" : s.kind === "tool" ? "tool" : s.id === "wagon" ? "ride" : "upgrade", say(s.name), sys, { ic: s.icon }); n.f = [...(n.f ?? []).filter(([k]) => k !== "Price"), ["Price", coins(s.price)], ["Part of", say(c.title)]]; n.d = s.unlocks.map(say).join(". ") + ".";
  if (s.rank) link(`rank:${c.id}`, id, "then", `rank ${s.rank}`); if (s.needs) link(CHAPTERS.flatMap((x) => x.steps).filter((x) => x.id === s.needs).map((x) => x.kind === "boat" ? `boat:${x.id}` : x.kind === "rod" ? `rod:${x.id}` : `upgrade:${x.kind}:${x.id}`)[0]!, id, "then", "first");
  if (s.kind === "boat" || s.kind === "crew") link(s.id === "smack" || s.id === "lugger" ? "place:lakeby" : "place:saltwick", id, "sells", coins(s.price)); else link("market:lakeby", id, "sells", coins(s.price));
}
const DOES: [string, string, Rel, string?][] = [
  ["tool:can", "mech:growing", "helps", "plants grow 3 times as fast"], ["tool:hoe", "mech:growing", "helps", "new ground to plant"], ["tool:scythe", "mech:growing", "helps", "reaps whole rows"], ["tool:scythe", "mech:gather", "helps", "mows wide"], ["upgrade:deed:beds", "mech:growing", "helps", "3 more beds"], ["upgrade:deed:bigcan", "mech:growing", "helps", "20 waterings a fill"],
  ["upgrade:deed:barn", "mech:livestock", "helps", "fed animals give twice as much"], ["upgrade:deed:net", "mech:fishing", "helps", "a boat's haul at once"], ["tool:pots", "fish:Crayfish", "helps", "while you do something else"], ["tool:pots", "fish:Eel", "helps", "now and then"],
  ["upgrade:deed:bedroll", "need:sleep", "helps", "anywhere, half a rest"], ["upgrade:deed:cellar", "mech:keeping", "helps", "food keeps 4 times longer"], ["upgrade:deed:cottage", "mech:home", "helps"], ["upgrade:deed:farmhouse", "mech:home", "helps"], ["upgrade:clothes:jumper", "need:health", "helps", "keeps the cold off"], ["upgrade:clothes:oilskins", "need:health", "helps", "keeps the rain off"],
  ["upgrade:deed:tyres", "mech:loads", "helps", "the cart runs easier"], ["upgrade:deed:wagon", "mech:loads", "helps", "more to a load"], ["upgrade:crew:hands", "boat:merchant", "needs", "she needs 2 to sail"],
  ["upgrade:deed:depot-realm", "contract:lakeby", "helps", "sends goods by itself"], ["upgrade:deed:depot-millford", "contract:millwath", "helps", "sends goods by itself"], ["upgrade:deed:depot-saltmouth", "contract:saltwick", "helps", "sends goods by itself"], ["upgrade:deed:depot-realm", "mech:keeping", "helps", "160 things, kept cool"], ["upgrade:deed:depot-millford", "mech:keeping", "helps", "160 things, kept cool"], ["upgrade:deed:depot-saltmouth", "mech:keeping", "helps", "160 things, kept cool"],
];
for (const [a, b, r, n] of DOES) { if (!nodes.has(a)) throw new Error(`no ${a}`); link(a, b, r, n); }
const HELP_AT: Record<string, string> = { farmhand: "mech:growing", deckhand: "mech:fishing", captain: "mech:loads" };
for (const [k, h] of Object.entries(HELPERS)) { const id = `helper:${k}`; add(id, "helper", `${h.name}, ${say(h.title).toLowerCase()}`, "rise", { ic: h.icon, d: say(h.does), f: [["Wage", h.wage ? `${h.wage} coins a day` : "half of what the wagon makes"]] }); link(`upgrade:deed:${k}`, id, "needs"); link(id, HELP_AT[k]!, "helps", "goes on without you"); }
for (const b of FLEET) { const n = nodes.get(`boat:${b.id}`); if (n) n.d = say(b.blurb); else { add(`boat:${b.id}`, "boat", b.name, "move", { ic: b.icon, d: say(b.blurb), f: [["Price", "yours from the start"]] }); link("place:lakeby", `boat:${b.id}`, "home", "on the shore by the jetty"); } link(`boat:${b.id}`, "mech:sailing", "needs"); link(`boat:${b.id}`, b.trade === "fish" ? "mech:fishing" : "mech:loads", "helps"); }
link("boat:smack", "upgrade:deed:net", "needs", "to tow it"); link("boat:lugger", "upgrade:deed:net", "needs", "to tow it");
for (const t of TOOLS) { if (t.kind === "hands") continue; if (t.kind === "rod" || (CLASSES as string[]).includes(t.id)) continue; const id = `tool:${t.id}`; const n = add(id, "tool", t.name, "craft", { ic: t.icon, d: say(t.use) }); n.d ??= say(t.use); if (!t.price) n.f = [["Price", "yours from the start"]]; }
for (const [t, m] of [["trowel", "growing"], ["sickle", "growing"], ["sickle", "gather"], ["spade", "build"], ["axe", "felling"], ["pick", "mining"]] as const) link(`tool:${t}`, `mech:${m}`, "needs");

// ── the house ──
for (const d of DECOR) {
  const id = `decor:${d.id}`, how = d.price && !d.fair ? "" : d.fair ? "fair" : d.collect ?? "none"; add(id, "decor", say(d.name), "rise", { ic: d.icon, d: say(d.blurb ?? ""), st: how === "none" ? "leftover" : "live", f: [["Goes on", `the ${d.slot}`], ...(d.price ? [["Price", coins(d.price)] as [string, string]] : []), ...(d.hint ? [["Where", say(d.hint)] as [string, string]] : [])] });
  if (how === "") link("market:lakeby", id, "sells", coins(d.price!)); if (d.fair) link(`feast:${d.fair}`, id, "sells", `at its stall, ${coins(d.price ?? 0)}`); if (d.collect === "wood") link("mech:finds", id, "gives"); link(id, "mech:home", "helps");
}
for (const f of FESTS) {
  const id = `feast:${f.id}`, at = f.isle === REALM ? "lakeby" : f.isle === MILLFORD ? "millwath" : f.isle === SALTMOUTH ? "saltwick" : "castle"; add(id, "feast", say(f.name), "feast", { ic: f.icon, d: `${say(f.tell)}.`, f: [["Where", say(f.where)], ["Dancing", `from ${f.dance[0]}:00`]] });
  link(`season:${f.season}`, id, "time", "on its last day"); link(`place:${at}`, id, "home"); link(id, `decor:${f.keepsake}`, "pays", "for dancing"); for (const w of Object.values((f as { folk?: Record<string, string> }).folk ?? {})) { if (typeof w !== "string") continue; person(say(w), `At ${say(f.name)}.`, null); link(id, `person:${say(w)}`, "meets"); }
  if (f.contest) { const c = f.contest, cid = `contest:${c.id}`; add(cid, "contest", say(c.name), "feast", { ic: c.words?.icon ?? f.icon, d: say(`${c.words?.rule ?? ""} ${c.words?.how ?? ""}.`), f: [["Hours", `${c.from}:00 to ${c.to}:00`], ["Entry", coins(c.fee)], ["Against", list(c.rivals.map(say))]] }); link(id, cid, "home"); for (const k of [0, 1, 2]) { const p = prizeFor(c, k)!; link(cid, `decor:${p.cup}`, "pays", `${["first", "second", "third"][k]}, with ${p.coins} coins`); }
    link(c.kind === "biggest" || c.kind === "most" ? "mech:fishing" : "mech:hunting", cid, "needs"); }
}
for (const [f, w] of Object.entries(FEST_WANTS)) for (const [k, m] of Object.entries(w)) link(item(k), `feast:${f}`, "wanted", `pays ${Math.round((m - 1) * 100)}% more that day`);
for (const [s, w] of Object.entries(SEASON_WANTS)) for (const [k, m] of Object.entries(w.mul)) link(item(k), `season:${s}`, "wanted", `pays ${Math.round((m - 1) * 100)}% more`);

// ── needs ──
for (const [k, name, ic, d] of [["health", "Health", "❤️", "Three bites, or a bar that stays empty, and you come round at the inn of the nearest town, 5 coins poorer. It mends while no other bar is low."], ["food", "Food", "🍽️", "Eat out of the pack. Empty, it wears your health away in about five and a half minutes."], ["water", "Water", "💧", "Lasts 13 minutes, less when you run or in summer sun. Wells, rivers and lakes fill it, and your waterskin. The sea doesn't."], ["sleep", "Sleep", "💤", "Lasts a day and a night of the game's clock. A bed is a whole rest, sleeping rough is half."]] as const) add(`need:${k}`, "need", name, "body", { ic, d });
for (const k of ["food", "water", "sleep"]) link(`need:${k}`, "need:health", "leads", "empty, it wears you down");

// ── quests ──
const LIVE_Q: { q: Quest; daily: boolean; names: string[]; id: string }[] = QUESTS.map((t) => { const d = "on" in t, q = d ? t.on(0) : t, all = d ? [...new Set(Array.from({ length: 28 }, (_, i) => say(t.on(i).name)))] : []; return { q: d ? { ...q, needs: (t as { needs?: string[] }).needs ?? q.needs } : q, daily: d, names: all, id: t.id }; });
const PRIZED: Record<string, string> = { lakeside: "lakeby", millford: "millwath", aldermere: "castle", saltmouth: "saltwick" };
export function quest(q: Quest, id: string, daily: boolean, names: string[] = [], st: Status = "live") {
  const n = `quest:${id}`, step = (s: Quest["steps"][number]) => s.do === "talk" ? `Talk to ${s.who}` : s.do === "bring" ? `Bring ${s.who} ${s.n} ${called(s.item).toLowerCase()}` : s.do === "hunt" ? `Bring down ${s.n} ${({ lion: "lynx", greatwolf: "great wolf" } as Record<string, string>)[s.kind] ?? s.kind}${s.where ? ` ${s.where}` : ""}` : s.do === "find" ? `Find ${say(s.what)}${s.where ? ` ${s.where}` : ""}` : `Ride to ${s.who} in ${s.secs} seconds`;
  add(n, daily ? "daily" : "quest", say(q.name), "quest", { ic: q.icon, st, d: `“${say(q.ask)}”`, f: [...q.steps.map((s, i) => [`Step ${i + 1}`, say(step(s))] as [string, string]), ["Pays", coins(q.pay)], ...(names.length > 1 ? [["On other days", list(names.filter((x) => x !== say(q.name)))] as [string, string]] : [])] });
  const giver = person(q.from, `Found ${say(q.where)}.`, PRIZED[q.credit] ?? null); link(giver, n, "asks", undefined, st); for (const k of q.needs ?? []) link(`quest:${k}`, n, "then", undefined, st); if (q.gain) link(n, `gear:${q.gain}`, "pays", undefined, st);
  for (const s of q.steps) { if ("who" in s && s.who !== q.from) { person(s.who, "", null); link(n, `person:${s.who}`, "meets", undefined, st); } if (s.do === "bring") link(item(s.item), n, "wanted", s.n, st); if (s.do === "hunt") link(({ troll: "monster:troll", dead: "monster:dead", king: "monster:king", greatwolf: "monster:greatwolf" } as Record<string, string>)[s.kind] ?? `animal:${s.kind}`, n, "hunt", s.n, st); if (s.do === "ride") link("mech:riding", n, "needs", undefined, st); if (s.do === "find") link("mech:tracks", n, "needs", undefined, st); }
}
for (const { q, daily, names, id } of LIVE_Q) quest(q, id, daily, names); for (const { id, q } of LIVE_Q) if (q.sworn) { link("feast:lantern", `quest:${id}`, "then", "sworn at the Yule fire"); }
person("Jarl Aldermere", "The jarl of the castle over Millwath. He has quests, and hears the vows sworn at Yule.", "castle", "👑");

// ── the church, the music, the looks ──
add("place:church", "place", "The church in Millwath", "feast", { ic: "⛪", d: "A small Protestant church. It keeps Easter and Christmas beside the older feasts, with a service on both days." }); link("place:millwath", "place:church", "home"); person(PASTOR, "The pastor. Ask about Jesus, being saved, the Holy Spirit, the Bible and prayer, and about the old gods.", "millwath", "✝️"); link("place:church", `person:${PASTOR}`, "home"); link(`person:${PASTOR}`, "mech:faith", "leads", `${TOPICS.flatMap((t) => t.about).length + 1} questions he answers`); link("place:church", "feast:blossom", "helps", "keeps Easter"); link("place:church", "feast:lantern", "helps", "keeps Christmas");
for (const p of PIECES) { const id = `music:${p.name}`; add(id, "music", p.name, "look", { ic: "🎵", d: "Lo-fi medieval music made for the game.", f: [["Pace", `${p.bpm} beats a minute`]] }); link(id, "mech:music", "leads"); }

// ── ways to play, by hand ──
for (const [k, [name, ic, sys, d]] of Object.entries(MECH)) { const id = `mech:${k}`; nodes.delete(id); add(id, "mech", name, sys, { ic, d }); }
for (const [a, b, r, n] of MECH_LINKS) link(a.startsWith("item!") ? item(a.slice(5)) : a, b.startsWith("item!") ? item(b.slice(5)) : b, r, n);

// ── coins, and what you set out with ──
for (const n of [...nodes.values()]) {
  const pay = n.f?.find(([k]) => k === "Pays")?.[1]; if (pay && (n.kind === "quest" || n.kind === "daily")) link(n.id, "mech:coins", "gives", pay);
  if (n.kind === "contract" || n.kind === "order") link(n.id, "mech:coins", "gives"); if (n.kind === "upgrade" || n.kind === "boat" || n.id === "upgrade:deed:wagon") if (n.f?.some(([k, v]) => k === "Price" && /coins/.test(v))) link("mech:coins", n.id, "needs", n.f.find(([k]) => k === "Price")![1]);
  if (n.f?.some(([k, v]) => k === "Price" && v === "yours from the start")) link("mech:start", n.id, "gives");
}
for (const m of ["market", "chores", "loads"]) link(`mech:${m}`, "mech:coins", "gives"); for (const h of Object.keys(HELPERS)) link("mech:coins", `helper:${h}`, "needs", "wages"); for (const c of FESTS) if (c.contest) link(`contest:${c.contest.id}`, "mech:coins", "gives", "60, 30 or 15");
link("mech:start", "mech:riding", "gives", "a saddle horse"); link("mech:start", "mech:driving", "gives", "a farm cart"); link("mech:start", "mech:home", "gives", "a house by Lakeby"); link("mech:start", item("Arrow"), "gives", "12"); link("mech:start", "pack:pack-first", "gives"); link("mech:start", "station:compost", "gives"); link("mech:start", "mech:water", "gives", "a waterskin");

// ── eating and drinking ── (last, when every thing there is has been named)
export function feed() { for (const n of [...nodes.values()]) if (n.id.startsWith("item:")) { const k = n.id.slice(5); if (FOOD[k]) link(n.id, "need:food", "helps", `fills ${FOOD[k]}`); if (WETS[k]) link(n.id, "need:water", "helps", `fills ${WETS[k]}`); if (HEALS[k]) link(n.id, "need:health", "helps", `mends ${HEALS[k]}`); if (WAKES[k]) link(n.id, "need:sleep", "helps", `wakes you, ${WAKES[k]}`); } }
export const all = { TITLE, ICONS, RECIPES };
