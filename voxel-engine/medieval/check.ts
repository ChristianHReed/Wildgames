/**
 * Lakeby's trade and upgrades checked as data (npm run realm):
 *
 *  - over a whole year, hour by hour, nothing a trade or the pedlar sells can be sold at the market for more than it cost,
 *    loose or by the crate at the top rank, and no regular pays more for a thing than it costs in town
 *  - what the market is short of, what the regulars ask for and what the festivals want can all be had here
 *  - every upgrade can be reached, and everything to be found or bought for the house has a model
 *  - every quest can be taken and done: its people are there, its places are dry, open ground out of town, its goods can be had
 *  - the compass turns the right way past north and names what matters most
 *  - the land spirits' gifts can be had and are worth about the same, and the two ravens find something every day
 *  - a wall, and the eaves of a roof, can be climbed to the top; one breath has its limit; no climbing indoors
 *  - prints what a crate of each thing fetches, best first, and what the regulars pay
 *
 * Exit code 1 when a check fails.
 */
import { facing, turnTo, type Way } from "../game/wayfind";
import { Climb } from "../farm/climb";
import { Player } from "../farm/player";
import type { World } from "../farm/world";
import { Breath } from "../game/breath";
import { Vitals, WHOLE } from "../game/survival";
import { TITLE } from "./setting"; // (first, as on the page)
import { sky } from "../farm/sky";
import { Wildlife } from "./wildlife";
import { SeaLife } from "../game/sealife";
import { Ecology, GRAZERS, HEADS, HUNTERS, SEA, likes, suits } from "./ecology";
import { PELT } from "./ironwood";
import { MILLFORD, REALM, SALTMOUTH } from "./terms";
import { PACK, TRADES } from "./lakeside";
import { lakeside } from "./lakeside";
import { SOLD } from "./shown";
import { GIFTS } from "../game/flock";
import { LIVESTOCK } from "../game/barn";
import { CROPS } from "../game/crops";
import { SPECIES } from "../game/catches";
import { ordersOn } from "../game/customers";
import { SPEECH_PAYS } from "../game/runes";
import { FEST_WANTS, ISLE_PRICES, pricesNow, SEASON_WANTS, SHORT_OF, TRADING } from "../game/demand";
import { DECOR, decorModel } from "../game/decor";
import { CRATE_BONUS, CRATE_FILL, lotAt, priceOf, PRESERVED, SHOP, type Market } from "../game/economy";
import { ICONS, RECIPES } from "../game/items";
import { MAKES } from "../game/making";
import { cutsOf } from "../farm/world";
import { overflow, PACKS, slotsUsed } from "../game/pack";
import { ARROW, toolOf } from "../game/kit";
import { packIn, packOut, type Loaded } from "../game/cart";
import { takes } from "../game/storage";
import { DEAR, NAME_MOST, sellPrice, type Trade as Shop } from "../game/places";
import { CHAPTERS, stateOf, STEPS_ALL, type Holdings } from "../game/progress";
import { DEEDS } from "../game/property";
import { PATHS, PERK, TOP } from "../game/ranks";
import { Arms, CLASSES, GEAR, gearOf, isWeapon, MASTER, SKILLS, tell } from "../game/arms";
import { gearMesh } from "../farm/armory";
import { DAYS, seasonAt, seasonOf } from "../game/seasons";
import { REP } from "../game/jobs";
import { enter, FESTS, festOn, marketOf, prizeFor, standings } from "../game/festivals";
import { contractsAt, payOf, REGULAR } from "../game/network";
import { draw, GREAT, SIZES } from "../game/orders";
import { HELPERS, nightsFish, ROUTES, voyage } from "../game/helpers";
import { bonusFor, crateCost, GOODS, Trade } from "../game/trade";
import { YARD } from "../game/yard";
import { classOf } from "../game/fleet";
import { castle, CASTLE_TRADES } from "./castle-life";
import { bergel, giantsPass } from "./giants-pass-life";
import { millford, MILLFORD_TRADES } from "./millford-life";
import { saltmouth, SALTMOUTH_TRADES } from "./saltmouth-life";
import { EAR, GIFTS as LEFT, Hush } from "./grove-life";
import { CRAFTS } from "./wares";
import { bears, fruits, gives, RAW, seen, type Yield } from "./forage";
import { PLANTS, type PlantName } from "./undergrowth";
import { TREES, treeName, treeNo, type TreeName } from "./trees";
import { COATS } from "../game/arms";
import { FEED } from "../game/livestock";
import { HEALS } from "../game/survival";
import { FOOD } from "../game/items";
import { useOf } from "../game/things";
import { boxRate, keepsOf, PER_SALT, SALTS, saltDown } from "../game/pantry";
import { withKept } from "../game/cook";
import { SEASONS } from "../game/seasons";
import type { Quest } from "../game/quests";
import { BLESS } from "../game/blessing";
import { GIFTS_FOR } from "./land-spirits";
import { FINDS, Ravens } from "./ravens";
import { BONE, SHELTER } from "./serpent";
import { ASH } from "./ash";
import { Trolls } from "./trolls";
import { BONES_AT, FLOOR, HOARD_AT, POT_AT, TOLL, TROLL_LAND, WARNING, WAY } from "./crags";
import type { TalkInteraction } from "../game/talk";
import { townsfolk } from "./folk";
import { ALDERMERE, FAIRS, feastWork } from "./feasts";
import { feastErrands } from "../game/errands";
import { heightAt, makeLand, trunkAt, WILD } from "./land";
import { loadRealm } from "./realm";
import { PATHS as ROADS, townLayout } from "./town";
import { INNS, inTown } from "./towns";
import { GOLD } from "./terms";
import { KEEP, LAKE, MILL, QUAY, QUESTS } from "./quests";
import { FOUND, barrows } from "./barrow-life";
import { B as BARROW, BARROWS, GROUND, LEVEL as BARROW_Y, insideOf } from "./barrows";
import { BACK, Dead, RISES } from "./dead";
import { KINGS } from "./mounds";
import { within } from "./plan";
import { greatRoad, rankOf, rankRoad, skillRoad, nameRoad } from "../game/roads";
import { caches, source } from "./spoils";

const MAKERS = [...TRADES, ...MILLFORD_TRADES, ...CASTLE_TRADES, ...SALTMOUTH_TRADES, bergel];
const problems: string[] = [], YEAR = DAYS * 4;
const CLOAK = (gearOf("elf-cloak") as unknown as { hush: number }).hush;

// ── what can be had here ──
const have = new Set<string>([...CROPS.map((c) => c.crop), ...SPECIES.map((s) => s.item), ...SHOP[REALM]!.map((s) => s.item), ...YARD.flatMap((y) => (y.fruit ? [y.fruit] : [])), ...LIVESTOCK[REALM]!.flatMap((a) => (GIFTS[a.kind] ? [GIFTS[a.kind]!.item] : [])), "Wood", "Flowers", "Wild meat", "Hide", "Compost", "Cloth", "Planks", "Stone", "Flint", "Iron ore", "Antler", PELT, "Troll hide", "Heartstone", ...RAW, ...TRADING.flatMap((t) => SHOP[t]!.map((s) => s.item)), ...MAKERS.flatMap((t) => (t.sells ?? []).map((s) => s.item)), "Clay", GOLD, ...FOUND, "Baldr's brow", "Angelica", BONE]);
for (let n = -1; n !== have.size;) { n = have.size; for (const r of RECIPES) if (Object.keys(r.needs).every((k) => have.has(k))) have.add(r.out); for (const c of Object.values(CRAFTS)) if (Object.keys(c.needs).every((k) => have.has(k))) have.add(c.to); for (const m of MAKES) if ("item" in m.out && Object.keys(m.needs).every((k) => have.has(k))) have.add(m.out.item); }
const need = (who: string, k: string) => { if (k !== "preserved" && !have.has(k)) problems.push(`${who} wants ${k}, which can't be had in the realm`); };
for (const k of SHORT_OF) need("the market", k);
for (const isle of TRADING) for (const k of Object.keys(ISLE_PRICES[isle]!)) need("the market", k);
for (const s of Object.values(SEASON_WANTS)) for (const k of Object.keys(s.mul)) need("the season", k);
for (const s of Object.values(FEST_WANTS)) for (const k of Object.keys(s)) need("a festival", k);
for (const t of MAKERS) for (const b of t.buys ?? []) need(t.name, b.item);
if (TRADING.join() !== `${REALM},${MILLFORD},${SALTMOUTH}`) problems.push(`the market prices are for ${TRADING.join()}, not ${REALM}, ${MILLFORD} and ${SALTMOUTH}`);

// ── a year of prices ──
/** what a thing costs to buy, at the cheapest: at Lakeby, and at Millwath and the castle over it (what is cheap in one and dear in the other is trade, and worth the drive) */
type Cost = Map<string, number>;
const costs: Record<string, Cost> = {}, boards: Record<string, ReturnType<typeof lakeside>["work"]> = {};
function shops(town: string, makers: readonly Shop[], lay: () => void) {
  const cost: Cost = costs[town] = new Map(), sells = (k: string, p: number) => { if (priceOf(k)) cost.set(k, Math.min(cost.get(k) ?? Infinity, p)); };
  for (const k of Object.keys(SOLD)) delete SOLD[k];
  lay(); // (lists what lies on the tables and shelves)
  for (const [k, p] of Object.entries(SOLD)) sells(k, p);
  for (const t of makers) for (const s of t.sells ?? []) sells(s.item, sellPrice(s));
  for (const t of makers) for (const b of t.buys ?? []) if (SOLD[b.item] && b.price * (1 + NAME_MOST) > SOLD[b.item]!) problems.push(`${b.item} off a shelf for ${SOLD[b.item]} can be sold to the ${t.name} for more`);
  if (makers === TRADES) for (const k of PACK) sells(k, Math.ceil(priceOf(k) * DEAR));
}
let teams: ReturnType<typeof lakeside>["teams"];
shops(REALM, TRADES, () => { const l = lakeside(() => 1); teams = l.teams; boards.Lakeby = l.work; });
shops(MILLFORD, [...MILLFORD_TRADES, ...CASTLE_TRADES], () => { boards.Millwath = millford(() => 1, teams).work; boards["the castle"] = castle(() => 1, teams).work; });
shops(SALTMOUTH, SALTMOUTH_TRADES, () => { boards.Saltwick = saltmouth(() => 1, teams).work; });
const best = new Map<string, number>(), paid = new Map<string, number>(), bad = new Set<string>();
/** the Speech rune (game/runes.ts) adds nothing to what can be bought somewhere, so only what is made from bought things could open a loop with it */
const shelved = new Set(Object.values(costs).flatMap((o) => [...o.keys()])), rune = (k: string) => (shelved.has(k) ? 1 : SPEECH_PAYS);
const gain = new Map<string, number>();
for (let day = 0; day < YEAR; day++) for (let hour = 0; hour < 24; hour++) {
  const at = TRADING.map((name): Market => ({ x: 0, z: 0, name, prices: pricesNow(name, day, hour, REP[REP.length - 1]!.add + 1) })); // (to a trader with the best of names there)
  for (const m of at) {
    const cost = costs[m.name]!;
    // (the pedlar's few and the trades' day's worth: too few of a dear thing to fill a crate still go in one)
    for (const [k, c] of cost) if (lotAt(m, k, CRATE_FILL) * bonusFor(m.name, k) * PERK.crateSale(TOP) > c * CRATE_FILL) bad.add(`${k} bought in ${m.name} for ${c}`);
    for (const k of have) if (priceOf(k)) best.set(k, Math.max(best.get(k) ?? 0, lotAt(m, k, CRATE_FILL) * bonusFor(m.name, k)));
    // a town's own goods by the crate: nothing to be made in the same town, something in the other
    for (const k of GOODS[m.name]!) {
      const c = crateCost(m.name, k, day, hour); if (!have.has(k)) problems.push(`${m.name} sells ${k}, which can't be had`);
      if (lotAt(m, k, CRATE_FILL) * PERK.crateSale(TOP) > c) bad.add(`A crate of ${k}`);
      for (const o of at) if (o !== m) { const p = `${k} from ${m.name} to ${o.name}`; gain.set(p, (gain.get(p) ?? 0) + (lotAt(o, k, CRATE_FILL) * CRATE_BONUS - c) / (YEAR * 24)); }
    }
    if (hour === 12) for (const o of ordersOn(m.name, day, m)) { need(o.who, o.item); paid.set(`${o.who}: ${o.n} ${o.item}`, o.pay); if (cost.has(o.item) && cost.get(o.item)! * o.n < o.pay) problems.push(`${o.who} pays ${o.pay} for ${o.n} ${o.item}, which cost less in town`); }
  }
}
for (const k of bad) problems.push(`${k} can be sold back at the market for more`);
for (const [k, g] of gain) if (g < 10) problems.push(`a crate of ${k} makes ${Math.round(g)} in the other town: not worth the drive`);
// what a workshop makes from what you bring: nothing to be made from what the shops by it sell
for (const { needs, to, n } of Object.values(CRAFTS)) {
  const spent = Math.min(...[MILLFORD, SALTMOUTH].map((town) => Object.entries(needs).reduce((v, [k, q]) => v + (costs[town]!.get(k) ?? Infinity) * q, 0))), made = (best.get(to)! / CRATE_FILL) * n * rune(to);
  for (const k of Object.keys(needs)) if (!have.has(k)) problems.push(`${to} is made from ${k}, which can't be had`);
  if (spent < made) problems.push(`${n} ${to} made from ${spent} of bought things sell for ${Math.round(made)}`);
}
// what you make by hand and at the benches: all of it from things to be had, none of it to be bought, made and sold at a gain
// ── the wild ── (Christian's rule: no useless plants. Each gives something in every season it can be seen, and all of it is good for something)
{
  const uses = (k: string) => [FOOD[k] ? "eaten" : "", HEALS[k] ? "mends" : "", COATS[k] ? "smeared" : "", FEED.includes(k) ? "feed" : "", ...RECIPES.filter((r) => k in r.needs).map((r) => r.out), ...MAKES.filter((m) => k in m.needs).map((m) => String(Object.values(m.out)[0])), ...Object.values(CRAFTS).filter((c) => k in c.needs).map((c) => c.to)].filter(Boolean);
  const got = new Map<string, Set<string>>(), note = (who: string, y: Yield) => { let l = got.get(y.item); if (!l) got.set(y.item, (l = new Set())); l.add(who); };
  for (const p of Object.keys(PLANTS) as PlantName[]) { let ever = false; for (const { id } of SEASONS) { const y = gives(PLANTS[p].name, id); if (seen(p, id) && !y) problems.push(`${p} gives nothing in ${id}`); const b = bears(p, id); if (b) { ever = true; note(p, b); } else if (y) note(p, y); } if (!ever && gives(PLANTS[p].name, "summer")?.item !== "Leaves") problems.push(`${p} never bears a thing`); }
  for (const t of Object.keys(treeNo) as TreeName[]) { if (cutsOf(treeName(treeNo[t])) !== "tree") problems.push(`${t} can't be felled for its wood`); for (const { id } of SEASONS) { const y = fruits(t, id); if (y) note(t, y); } }
  for (const k of RAW) if (k !== "Hay" && !got.has(k)) problems.push(`nothing in the wild gives ${k}`);
  for (const k of [...got.keys(), ...RAW, "Moss bandage", "Blade poison"]) { if (!uses(k).length) problems.push(`${k} is good for nothing`); if (!useOf(k)) problems.push(`the pack doesn't say what ${k} is for`); if (!ICONS[k]) problems.push(`${k} has no icon`); if (!takes("crate", k)) problems.push(`${k} goes in no crate`); }
  console.log(`the wild: ${Object.keys(PLANTS).length} plants and ${TREES.length} trees and bushes`); for (const [k, l] of got) console.log(`  ${k} (${[...l].join(", ")}): ${uses(k).join(", ")}`);
}
if (new Set(MAKES.map((m) => m.id)).size !== MAKES.length - 1) problems.push("two things to make share an id"); // (arrows have two ways at the anvil)
for (const m of MAKES) {
  for (const k of Object.keys(m.needs)) { if (!have.has(k)) problems.push(`${m.id} is made from ${k}, which can't be had`); if (!ICONS[k]) problems.push(`${k} has no icon`); if (!takes("crate", k) && !takes("barrel", k)) problems.push(`${k} goes in no crate`); }
  const o = m.out; if ("gear" in o && !gearOf(o.gear)) problems.push(`there is no ${o.gear} to make`); if ("pack" in o && !PACKS.some((p) => p.id === o.pack)) problems.push(`there is no ${o.pack} to make`); if ("tool" in o && !toolOf(o.tool)) problems.push(`there is no ${o.tool} to make`);
  if ("item" in o && priceOf(o.item)) for (const town of TRADING) { const spent = Object.entries(m.needs).reduce((v, [k, q]) => v + (costs[town]!.get(k) ?? Infinity) * q, 0), made = (best.get(o.item)! / CRATE_FILL) * o.n * rune(o.item), few = "Fish" in m.needs ? 25 : 0; /* (fresh fish is only for sale on a jetty, three a day: that much is let be) */ if (spent + few < made) problems.push(`${o.n} ${o.item} made from ${spent} of bought things sell for ${Math.round(made)}`); }
}
{ // salting: nothing lost, never more salt than you have; what comes of it keeps, does for fresh in the pot, and is worth more
  for (const [k, { out, n }] of Object.entries(SALTS)) {
    for (let have = 1; have < 40; have++) for (let salt = 0; salt < 20; salt++) { const s = saltDown(k, have, salt)!; if (s.done > have || s.salt > salt || s.salt * PER_SALT < s.makes || s.makes !== s.done * n || (salt * PER_SALT >= have * n && s.done !== have)) problems.push(`salting ${have} ${k} with ${salt} salt: ${JSON.stringify(s)}`); }
    if (!keepsOf(k) || keepsOf(out) || !FOOD[out] || !useOf(out).startsWith("Eat")) problems.push(`${out} doesn't keep, or can't be eaten`);
    if (priceOf(out) * n + 5 < priceOf(k)) problems.push(`${k} is worth more fresh than salted`);
  }
  for (const k of ["Fish", "Wild meat"]) { const keg = (salt: number) => boxRate("barrel", { [k]: 10, ...(salt ? { Salt: salt } : {}) }, k, false); if (!takes("barrel", k) || keg(0) !== 0.5 || keg(1) !== 0.5 || keg(2) !== 0) problems.push(`a barrel with salt doesn't keep ${k}`); }
  for (const r of RECIPES) if (r.at === "pot" && !r.fresh) for (const [k, o] of [["Fish", "Salt fish"], ["Wild meat", "Salt meat"]] as const) if (r.needs[k]) {
    const bag = { ...r.needs, [o]: 9 } as Record<string, number>; delete bag[k]; const w = withKept(r, bag).needs; if (w[o] !== r.needs[k] || w[k]) problems.push(`${r.out} can't be made with ${o}`);
    if ((FOOD[r.out] ?? 0) <= Object.entries(w).reduce((a, [i, n]) => a + (FOOD[i] ?? 0) * n, 0)) problems.push(`${r.out} fills less than the ${o} in it`);
  }
}
if (cutsOf("tree-0") !== "tree") problems.push("the axe doesn't fell the trees in the woods (medieval/land.ts names them tree-0, tree-1...)");
for (const g of GEAR) if (g.made && !MAKES.some((m) => "gear" in m.out && m.out.gear === g.id)) problems.push(`${g.name} is neither sold nor made`);
for (const p of PACKS.slice(1)) if (!MAKES.some((m) => "pack" in m.out && m.out.pack === p.id)) problems.push(`${p.name} can't be made`);
{ // the backpack: nothing is lost when an old bag is packed into it, and what is left fits
  const bag: Record<string, number> = Object.fromEntries([...have].map((k, i) => [k, 1 + ((i * 37) % 90)])), was = { ...bag }, out = overflow(bag, PACKS[0]!.slots, (k) => priceOf(k));
  for (const [k, n] of Object.entries(out)) { if (n !== was[k]) problems.push(`packing loses some ${k}`); delete bag[k]; }
  if (slotsUsed(bag) > PACKS[0]!.slots) problems.push("an old bag doesn't fit the backpack"); if (slotsUsed({ Wood: 41, Stone: 1 }) !== 2 || slotsUsed({ Wood: 0.5, [ARROW]: 400 }) !== 0) problems.push("slots are counted wrong");
  // and into a cart and out again
  const w: Loaded = { load: [], holds: 6, save() {} }, a = { items: { Wood: 70, Fish: 20 } as Record<string, number>, ages: { Fish: 50 } as Record<string, number> };
  if (packIn(w, "Wood", 70, a) !== 70 || packIn(w, "Fish", 20, a) !== 20 || w.load.length !== 5 || Object.keys(a.items).length) problems.push("a cart doesn't take what it is given");
  if (packOut(w, "Wood", 99, a) !== 70 || packOut(w, "Fish", 20, a) !== 20 || a.items.Wood !== 70 || a.items.Fish !== 20 || Math.abs(a.ages.Fish! - 50) > 1e-6) problems.push("a cart doesn't hand back what it took");
}

// ── contracts, great orders and hired hands ──
/** what goods in a town's own shops would cost there (Infinity: not to be had) */
const there = (town: string, k: string) => costs[town]!.get(k) ?? Infinity;
console.log("contracts, at a friend's rate:");
for (const town of TRADING) {
  if (new Set(REGULAR[town]).size !== REGULAR[town]!.length) problems.push(`${town} wants a thing twice by contract`);
  const seen = new Map<string, string>();
  for (const tier of [1, 3]) for (let day = 0; day < YEAR; day += 4) for (const c of contractsAt(town, day, tier)) {
    need(`a contract in ${town}`, c.item); const most = payOf({ ...c, kept: 9 }); seen.set(c.item, `${c.n} ${c.item} ${c.pay}`);
    if (there(town, c.item) * c.n < most) problems.push(`${c.n} ${c.item} for a contract in ${town} pay ${most}, and cost less in its own shops`);
  }
  console.log(`  ${town}: ${[...seen.values()].join(" · ")}`);
}
console.log("great orders, at their smallest and biggest:");
for (const g of GREAT) {
  if (!TRADING.includes(g.isle)) problems.push(`${g.name} is asked for in ${g.isle}, which is nowhere`);
  if (PATHS.some((p) => g.wants.filter((x) => x.path === p).length !== 1) || Math.abs(g.wants.reduce((a, x) => a + x.share, 0) - 1) > 0.001) problems.push(`${g.name} doesn't take all three ways of living`);
  if (!DECOR.some((d) => d.id === g.gift && d.collect === "great")) problems.push(`${g.name} gives ${g.gift}, which there is none of`);
  if (g.fest && !FESTS.some((f) => f.id === g.fest && marketOf(f) === g.isle)) problems.push(`${g.name} is for a festival that isn't held there`);
  for (const x of g.wants) { need(g.name, x.item); if (x.path === "trader" && !TRADING.some((t) => t !== g.isle && GOODS[t]!.includes(x.item))) problems.push(`${g.name} wants ${x.item}, which no other town makes`); }
  const l = [0, SIZES.length - 1].map((s) => draw(g, 10, { day: 14, hour: 20 }, s));
  for (const o of l) if (o.lines.every((q) => there(g.isle, q.item) < Infinity) && o.lines.reduce((a, q) => a + there(g.isle, q.item) * q.n, 0) < o.pay) problems.push(`${g.name} can be bought whole in its own town for less than it pays`);
  console.log(`  ${g.name}: ${l.map((o) => `${o.lines.map((q) => `${q.n} ${q.item}`).join(", ")} for ${o.pay}`).join(" · ")}`);
}
{
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, sky = ["clear", "cloudy", "rain", "windy", "fog"] as const, t = new Trade(); let fish = 0, count = 0, made = 0;
  if (ROUTES.length !== 1) problems.push(`the carter has ${ROUTES.length} ways to go`);
  for (let day = 0; day < YEAR; day++) {
    for (const [k, n] of Object.entries(nightsFish({ season: seasonAt(day, 5), hour: 5, weather: sky[day % sky.length]! }, rnd, true))) { fish += n * priceOf(k); count += n; }
    const v = voyage(t, ROUTES[0]!, day, () => 3); made += v.made; for (const l of v.legs) for (const [k, n] of Object.entries(l.items)) t.sold(l.to, k, n, day + 0.7);
  }
  const fee = (id: string) => DEEDS.find((d) => d.id === id)!.price, lad = fish / YEAR - HELPERS.deckhand.wage;
  console.log(`the fisher lad lands ${Math.round(count / YEAR)} fish a night, worth ${Math.round(fish / YEAR)} for a wage of ${HELPERS.deckhand.wage}: his fee back in ${Math.round(fee("deckhand") / lad)} days`);
  console.log(`the carter makes you ${Math.round(made / YEAR)} a day: her fee back in ${Math.round(fee("captain") / (made / YEAR))} days`);
  if (lad < 20 || lad > 160) problems.push(`the fisher lad brings ${Math.round(lad)} a day over his wage`);
  if (made / YEAR < 40 || made / YEAR > 320) problems.push(`the carter brings ${Math.round(made / YEAR)} a day`);
}

// ── the notice boards ──
for (const [name, w] of Object.entries(boards)) for (let day = 0; day < YEAR; day++) for (const n of [1, 2]) {
  const l = w.offersOn(day, n), carts = l.filter((e) => e.kind === "cart");
  if (carts.length !== n || new Set(l.map((e) => e.id)).size !== l.length) problems.push(`day ${day}: ${carts.length} cartloads on ${name}'s board, not ${n}`);
  for (const e of l) if (!w.goesTo(e.to)) problems.push(`${name}'s board has a ${e.item} for ${e.to}, which is nowhere`);
}

// ── the feasts ── (one a season, each in a place of its own, with work for it on the boards and something to win)
{
  const homes: Record<string, string> = { [REALM]: "lakeside", [MILLFORD]: "millford", [SALTMOUTH]: "saltmouth", [ALDERMERE]: "castle" }, list = Object.keys(boards);
  if (new Set(FESTS.map((f) => f.isle)).size !== FESTS.length) problems.push("two feasts are held in one place");
  for (const f of FESTS) {
    const at = FAIRS[f.isle]; if (!at) { problems.push(`${f.name} is held at ${f.isle}, which has no place for it`); continue; }
    const ys = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => heightAt(at.x + Math.cos(k * Math.PI / 4) * (at.r + 2), at.z + Math.sin(k * Math.PI / 4) * (at.r + 2))); if (Math.min(...ys) < 0.3 || Math.max(...ys) - Math.min(...ys) > 0.8) problems.push(`the ground for ${f.name} is not level and dry (${ys.map((y) => y.toFixed(1)).join(" ")})`);
    if (!DECOR.some((d) => d.id === f.keepsake) || !DECOR.some((d) => d.fair === f.id)) problems.push(`${f.name} has no keepsake, or nothing on its stall`);
    if (f.contest) for (const k of [0, 1, 2]) { const p = prizeFor(f.contest, k)!; if (!DECOR.some((d) => d.id === p.cup)) problems.push(`${f.contest.name} gives ${p.cup}, which there is none of`); }
    // (every board has something for it the day before and on the day, and none after the dancing starts)
    const day = [...Array(DAYS * 4).keys()].find((d) => festOn(d)?.id === f.id)!;
    for (const place of Object.keys(homes)) { const w = feastWork(place); for (const [d, h, n] of [[day - 1, 9, true], [day, 9, true], [day, 23, false], [day + 1, 9, false]] as const) { const l = feastErrands(w, d, h).filter((e) => e.to === `${f.isle}/feast`); if (l.length > 0 !== n) problems.push(`${place}'s board has ${l.length} things for ${f.name} on day ${d} at ${h}:00`); } for (const e of w) need(`the board at ${place}`, e.item); }
    for (const b of list) if (!boards[b as keyof typeof boards]!.goesTo(`${f.isle}/feast`)) problems.push(`${b}'s board can't send anything to ${f.name}`);
    if (f.contest) { const won = [0, 0, 0]; for (let y = 0; y < 60; y++) { const e = enter(f, day + y * DAYS * 4), t = standings(e, 1).filter((x) => !x.you); won[f.contest.rivals.indexOf(t[0]!.name)]!++; if (!t[0]!.score) problems.push(`nobody scores in ${f.contest.name}`); }
      const best = [...Array(60).keys()].map((y) => standings(enter(f, day + y * DAYS * 4), 1).find((x) => !x.you)!.score).sort((a, b) => a - b); console.log(`${f.icon} ${f.name}: to win the ${f.contest.name} takes over ${best[6]} to ${best[53]} (${f.contest.rivals.map((r, i) => `${r} ${won[i]}`).join(", ")} of 60)`); }
  }
}

// ── the way up ──
const all: Holdings = { deeds: new Set(), ship: null, crew: 0, coins: 1e6, clothes: new Set(), rod: 0, tools: new Set(), ranks: { fisher: TOP, farmer: TOP, trader: TOP }, lean: "farmer" };
for (let k = 0; k < STEPS_ALL.length; k++) for (const s of STEPS_ALL) if (stateOf(s, all) === "open" || stateOf(s, all) === "next") {
  if (s.kind === "deed") all.deeds.add(s.id); else if (s.kind === "tool") all.tools!.add(s.id); else if (s.kind === "clothes") all.clothes.add(s.id); else if (s.kind === "rod") all.rod = (all.rod ?? 0) + 1; else if (s.kind === "crew") all.crew = 2;
  else if (s.kind === "boat") { const c = classOf(s.id)!; if (c.trade === "fish") all.ship = c.id; else all.laid = c.id; }
  else problems.push(`${s.name} is a ${s.kind}: there is nowhere to buy one here`);
}
for (const s of STEPS_ALL) {
  if (stateOf(s, all) !== "own") problems.push(`${s.name} can never be bought`);
  const d = DEEDS.find((e) => e.id === s.id); if (s.kind === "deed" && d?.price !== s.price) problems.push(`${s.name} costs ${s.price} on the list and ${d?.price} in the shop`);
}
// ── arms and armor ──
if (new Set(GEAR.map((g) => g.id)).size !== GEAR.length) problems.push("two arms or pieces of armor share an id");
for (const g of GEAR) {
  if (!gearMesh(g.id).length) problems.push(`${g.name} has no model`);
  if (!tell(g) || !g.blurb) problems.push(`${g.name} says nothing of itself`);
}
// (every weapon wears out, and can be mended: by a smith, and by your own hand as far as you have learnt)
{ const every = new Set(GEAR.map((g) => g.id)); for (const w of GEAR) { if (!isWeapon(w)) continue; const A = new Arms(() => every); A.use(w); let n = 0; while (!A.broken(w) && n < 2000) { A.strain(w.cls); n++; }
  if (n < 40 || n > 260) problems.push(`${w.name} breaks after ${n} blows`); if (A.toMend(w)) problems.push(`${w.name} can be mended by someone who never learnt it`); if (!(A.asks(w) > 0)) problems.push(`no smith mends ${w.name}`);
  A.taught(); const m = A.toMend(w); if (!m || !(priceOf(m[0]) > 0)) problems.push(`${w.name} can't be mended by hand${m ? `: ${m[0]} is nowhere to be had` : ""}`); A.mend(w, true); if (A.broken(w) || A.left(w) > 0.7) problems.push(`${w.name} is mended to ${A.left(w)} by a beginner`); A.mend(w); if (A.left(w) !== 1) problems.push(`a smith leaves ${w.name} at ${A.left(w)}`); } }
// (a weapon no shop sells and no bench makes must be somewhere: on a monster, in a rack or a crate, or given for something done)
const GIVEN = ["jotun-axe"];
for (const g of GEAR) if (isWeapon(g) && g.won && !source(g.id) && !GIVEN.includes(g.id)) problems.push(`${g.name} is won, and nothing has it`);
for (const k of caches(() => 0)) for (const id of k.arms) if (!GEAR.some((g) => g.id === id && isWeapon(g))) problems.push(`${k.id} holds ${id}, which is no weapon`);
for (const c of CLASSES) if (!GEAR.some((g) => isWeapon(g) && g.cls === c)) problems.push(`no weapon of the class ${c}`);
for (const [id, k] of Object.entries(SKILLS)) if (k.adds.length !== MASTER + 1) problems.push(`${id} has ${k.adds.length - 1} levels, not ${MASTER}`);

for (const d of DECOR) if (!decorModel(d.id).length) problems.push(`${d.name} has no model`);

console.log(`${TITLE}: a crate of ${CRATE_FILL} at its best, off a cart`);
console.log([...best].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => `  ${k}${PRESERVED.has(k) ? " (keeps)" : ""} ${Math.round(v)}`).join("\n"));
console.log("the regulars pay about:\n" + [...paid].map(([k, v]) => `  ${k} · ${v}`).join("\n"));
// the road maps: every step to buy stands on one, at the rank it really opens at, and no rank anywhere is empty
{
  const paths = CHAPTERS.flatMap((c) => (c.id === "start" || c.id === "home" ? [] : [rankRoad(c.id, 0, 0, c.steps, c.steps.map((s) => ({ icon: s.icon, name: s.name, state: "locked" as const, note: "", does: s.unlocks })))]));
  for (const c of CHAPTERS) if (c.id !== "start" && c.id !== "home") { const r = paths.find((o) => o.id === c.id)!, on = r.stops.reduce((n, s) => n + s.items.length, 0); if (on !== c.steps.length) problems.push(`${c.title}'s road map shows ${on} of its ${c.steps.length} steps`); for (const s of c.steps) if (rankOf(s) > 5) problems.push(`${s.name} opens at no rank there is`); }
  const A = new Arms(() => new Set()), roads = [...paths, greatRoad(0), ...(Object.keys(SKILLS) as (keyof typeof SKILLS)[]).map((k) => skillRoad(k, A, "")), nameRoad("realm", "Lakeby", 0)];
  for (const r of roads) { if (r.stops[0]?.state !== "here" || r.stops.length !== r.of + 1) problems.push(`${r.title}'s road map doesn't start at its start`); r.stops.slice(1).forEach((s) => { if (!s.gives.length && !s.items.length) problems.push(`${r.title}: nothing comes of being ${s.name}`); }); }
  console.log(`road maps: ${roads.map((r) => `${r.title} (${r.stops.length} stops)`).join(", ")}`);
}
console.log("upgrades: " + CHAPTERS.map((c) => `${c.title}: ${c.steps.map((s) => `${s.name} ${s.price}${s.rank ? ` (rank ${s.rank})` : ""}`).join(", ")}`).join("\n          "));

// ── a horse's wind: a gallop runs out, a blown horse must rest, and every pace gives some of it back ──
{
  const b = new Breath(), run = (secs: number, o: { press?: boolean; push?: boolean; speed: number }) => { let r = b.step(0, { push: true, canter: 8, ...o, press: false }); for (let t = 0; t < secs; t += 0.05) r = b.step(0.05, { push: true, canter: 8, ...o, press: !!o.press }); return r; };
  run(0.1, { speed: 8, press: true }); if (!b.on) problems.push("Gallop does not set a horse galloping");
  run(8, { speed: 12.8 }); if (!b.on || b.left < 0.3 || b.left > 0.7) problems.push(`half a gallop leaves ${b.left.toFixed(2)} of a horse's wind`);
  run(12, { speed: 12.8 }); if (!b.blown || b.on) problems.push("a horse gallops for ever");
  run(0.1, { speed: 8, press: true }); if (b.on) problems.push("a blown horse gallops");
  run(12, { speed: 8 }); if (b.blown) problems.push("a horse never gets its wind back at a canter");
  run(0.1, { speed: 8, press: true }); run(1, { speed: 8, push: false }); if (b.on) problems.push("a horse gallops on with the stick let go");
}

// ── thirst, sleep and health: a day out needs a drink and ends tired; an empty bar hurts but leaves time; all met, you mend ──
{
  const go = (v: Vitals, secs: number, o: { food?: number; whole?: number; run?: boolean; asleep?: boolean }) => { let h = o.whole ?? WHOLE, t = 0; for (; t < secs && h > 0; t += 0.5) h += v.step(0.5, { hours: o.asleep ? 0 : 0.5 / 75, food: o.food ?? 80, whole: h, bitten: false, run: !!o.run, hot: false }).hearts; return { h, t }; };
  const day = new Vitals(); day.sleep = 100; go(day, 17.5 * 75 / 2, {}); if (day.water < 5 || day.water > 40) problems.push(`half a day leaves ${Math.round(day.water)}% water`);
  day.fill(); go(day, 17.5 * 75 / 2, {}); if (day.sleep < 15 || day.sleep > 40) problems.push(`a day awake leaves ${Math.round(day.sleep)}% sleep`);
  const dry = new Vitals(); dry.water = 0; const end = go(dry, 3600, { asleep: true }); if (end.h > 0 || end.t < 180 || end.t > 420) problems.push(`thirst kills in ${end.t} s`);
  const well = new Vitals(); if (go(well, 200, { whole: 0.5 }).h < WHOLE - 0.01) problems.push("health doesn't mend in 200 s with every need met");
  const jug = new Vitals(); jug.water = 20; jug.skin = 0; const dipped = jug.dip(12, 12); if (jug.water < 88 || jug.skin !== 12 || dipped !== 8 || jug.dip(4, 12)) problems.push(`out of a barrel: ${dipped} measures, ${jug.water}% water, ${jug.skin} drinks`);
  const low = new Vitals(); if (go(low, 100, { whole: 1, food: 10 }).h > 1) problems.push("health mends on an empty stomach");
  console.log(`thirst: a full bar lasts ${Math.round(100 / (100 - go2()))} min; empty, it kills in ${Math.round(end.t)} s`);
  function go2() { const v = new Vitals(); go(v, 60, {}); return v.water; }
}

// ── creeping up on a deer: walking scares it, creeping all the way is heard, pausing gets you close, and from behind closer ──
{
  const flat = { heightAt: () => 5, steep: () => 0, wood: () => 0, town: () => false, iron: () => 0, trunk: () => null };
  /** how near somebody gets who comes at `v` m/s, pausing whenever it has heard this much; `behind` it, or before it */
  const nearest = (v: number, low: boolean, pause = 9, behind = false) => {
    const w = new Wildlife(flat), h = w.add("deer", 0, 0), a = h.list[0]!; h.list.length = 1; Object.assign(a, { x: 0, z: 0, yaw: 0 });
    const P = { x: 0, z: behind ? -30 : 30, footY: 5, eye: [0, 6, 30], swimming: false, low }, c = { host: { player: P, mode: () => "orbit", aimFrom: () => P.eye, rayDir: () => [0, 0, -1] }, seated: false, say() {} } as unknown as Parameters<Wildlife["update"]>[2];
    let still = false;
    for (let t = 0; t < 120; t += 0.05) {
      if (a.mood !== "flee") Object.assign(a, { x: 0, z: 0, yaw: 0, state: a.state === "look" ? "look" : "graze", t: 5 }); else return Math.abs(P.z);
      const heed = w.quarry.noticed!()?.heed ?? 0; still = still ? heed > 0.05 : heed > pause;
      if (!still) P.z -= Math.sign(P.z) * v * 0.05; if (Math.abs(P.z) < 1) return 1;
      (w as unknown as { herds: unknown[] }).herds = [h]; w.update(0.05, t, c);
    }
    return Math.abs(P.z);
  };
  // (a deer's ears are partly luck, so each way of coming is tried eight times)
  const usual = (...a: Parameters<typeof nearest>) => { let d = 0; for (let i = 0; i < 8; i++) d += nearest(...a) / 8; return d; };
  const run = usual(7.5, false), walk = usual(4.2, false), creep = usual(2.1, true), wait = usual(2.1, true, 0.5), back = usual(2.1, true, 0.5, true);
  console.log(`a deer bolts from you at ${[run, walk, creep, wait, back].map((d) => d.toFixed(1)).join(", ")} m: running, walking, creeping, creeping with pauses, and so from behind`);
  if (!(run > walk + 5 && walk > creep + 3 && creep > wait + 0.5 && wait > back + 1)) problems.push("creeping up on a deer doesn't get you nearer");
}

// ── the barrow-dead: they sleep by day unless they hear you, walk by night and keep to their ground, fear fire, and only fire or their own iron ends them ──
{
  (navigator as { vibrate?: unknown }).vibrate = () => true; // (no hand to buzz here)
  type C = Parameters<Dead["update"]>[2]; type One = Dead["all"][number]; const was = sky.hour, flat = () => BARROW_Y, king = BARROWS[0]!, say = (what: string) => problems.push(`the barrow-dead: ${what}`);
  /** a night or a day with them: `at` is where you are, second by second */
  const stage = (hour: number, fires: { x: number; z: number }[] = []) => {
    sky.hour = hour; const got: Record<string, number> = {}, bag: Record<string, number> = { Wood: 9 }, P = { x: BARROW.x + 90, z: BARROW.z, footY: BARROW_Y, eye: [0, 10, 0], yaw: 0, swimming: false, low: false, hush: 1 }, clock = { day: 100, hour }; let hurts = 0, laid = 0;
    const d = new Dead(flat, () => fires, () => { laid++; }, () => ({}) as never), c = { host: { player: P, mode: () => "orbit", aimFrom: () => [0, 9, 0], rayDir: () => [0, 0, -1] }, me: P, bag, seated: false, say() {}, sound() {}, clock: () => clock, give: (k: string, n: number) => { got[k] = (got[k] ?? 0) + n; }, take: (k: string, n: number) => (bag[k] ?? 0) >= n && ((bag[k]! -= n), true), hurt: () => { hurts++; return false; }, hush: () => P.hush } as unknown as C; let t = 0;
    return { d, P, c, got, clock, get hurts() { return hurts; }, get laid() { return laid; }, run(secs: number, each?: (t: number) => void) { for (let u = 0; u < secs; u += 0.05) { each?.(u); P.eye = [P.x, P.footY + 1.6, P.z]; d.update(0.05, (t += 0.05), c); } } };
  };
  const up = (d: Dead) => d.all.filter((a) => a.mood !== "rest" && a.mood !== "ash").length;
  /** from the mouth of the king's mound to his silver and out again */
  const visit = (v: number, low: boolean, hush = 1) => { const s = stage(12); s.P.low = low; s.P.hush = hush; let way = king.m.mouth + 4; const end = KINGS.hoard.z; s.run((way - end) / v, () => { way -= v * 0.05; const [x, z] = within(king, way < 0 ? KINGS.hoard.x * 0.6 : 0, way); s.P.x = x; s.P.z = z; }); return up(s.d); };
  if (visit(2.1, true)) say("a creeping visitor wakes them"); if (!visit(4.2, false)) say("somebody walking in is not heard"); if (!visit(7.5, false)) say("somebody running in is not heard");
  // (walking in with an elf cloak on, you get about twice as far before they stir)
  const deep = (hush: number) => { const s = stage(12); s.P.hush = hush; let gone = 0, way = king.m.mouth + 1, woke = 0; s.run(8, () => { if (!woke && up(s.d)) woke = gone; way -= 0.05 * 2.1; gone += 0.05 * 2.1; const [x, z] = within(king, 0, Math.max(way, KINGS.hoard.z)); s.P.x = x; s.P.z = z; }); return woke; };
  { const bare = deep(1), cloaked = deep(CLOAK); console.log(`the barrow-dead stir ${bare.toFixed(1)} m into the king's mound, for an elf cloak ${cloaked.toFixed(1)} m`); if (!bare || cloaked < bare * 1.4) say("an elf cloak doesn't help you get further in"); }
  { const s = stage(12); s.run(60); if (up(s.d)) say("they are up at noon"); s.d.stir("king", false); s.run(4); if (up(s.d) !== 3) say(`lifting the silver wakes ${up(s.d)}, not the three who lie there`); if (s.d.all.some((a) => a.mood !== "rest" && a.in !== king)) say("one comes out by day"); s.run(120); if (up(s.d)) say("they never lie down again by day"); }
  { // a night: out of their mounds, on their ground, clear of the fires, and home by day
    const f = [{ x: BARROW.x, z: BARROW.z }], s = stage(23, f); const been = new Set<number>(); let far = 0, near = Infinity, stuck = "";
    s.run(420, () => { for (const a of s.d.all) { if (!a.in) { been.add(a.id); far = Math.max(far, Math.hypot(a.x - BARROW.x, a.z - BARROW.z)); near = Math.min(near, Math.hypot(a.x - f[0]!.x, a.z - f[0]!.z)); const o = insideOf(a.x, BARROW_Y, a.z); if (o && o !== a.home) stuck = `${a.kind} ${a.id} in ${o.name}`; } if (!Number.isFinite(a.x + a.z + a.y)) stuck = "nowhere"; } });
    if (been.size !== 6) say(`${been.size} of the 6 who walk came out in a night`); if (far > GROUND + 1.5) say(`one went ${far.toFixed(0)} m out`); if (near < 4) say(`one came within ${near.toFixed(1)} m of a fire`); if (stuck) say(stuck);
    sky.hour = 8; s.run(150); if (up(s.d)) say(`${s.d.all.filter((a) => a.mood !== "rest").map((a) => `${a.kind} ${a.mood} (${(a.x - BARROW.x).toFixed(1)}, ${(a.z - BARROW.z).toFixed(1)})`).join(", ")} still up in the morning`);
    console.log(`the barrow-dead: at night they go ${far.toFixed(0)} m out at most, and come within ${near.toFixed(1)} m of a fire`);
  }
  const stand = (fire: boolean) => { const at = { x: BARROW.x, z: BARROW.z + 2 }, s = stage(23, fire ? [{ x: at.x + 1, z: at.z }] : []); s.run(300, () => { s.P.x = at.x; s.P.z = at.z; }); return s.hurts; };
  const cold = stand(false), warm = stand(true); if (!cold) say("nobody touches somebody who stands among them all night"); if (warm) say(`${warm} blows land on somebody by a fire`);
  { // fighting one: iron, and then their own
    const fell = (blow: Parameters<NonNullable<Dead["quarry"]["cut"]>>[3], kind: One["kind"]) => { const s = stage(23), a = s.d.all.find((o) => o.kind === kind)!; Object.assign(a, { x: BARROW.x + 30, z: BARROW.z, in: null, mood: "walk", up: 1 }); s.P.x = a.x; s.P.z = a.z + 1; s.run(0.1); let n = 0; while (s.d.all.includes(a) && a.mood !== "down" && a.mood !== "burn" && n < 60) { s.P.x = a.x; s.P.z = a.z + 0.8; s.run(0.05); s.d.quarry.cut!(s.P.x, s.P.z, 0, blow); n++; } return { s, a, n }; };
    const iron = { harm: 0.75, reach: 1.75, stun: 0.9 }, own = { harm: 1.05, reach: 1.9, stun: 1, lays: true }, one = fell(iron, "axe"), two = fell(own, "axe"), three = fell(own, "king");
    console.log(`the barrow-dead: an arming sword fells one in ${one.n} blows, the barrow blade in ${two.n}, and the king in ${three.n}`);
    if (one.a.mood !== "down" || one.s.laid) say("iron puts one down for good"); one.s.P.x += 40; one.s.run(RISES + 3); if (!["walk", "after", "home"].includes(one.a.mood)) say(`one felled by iron does not get up again (${one.a.mood})`);
    if (two.a.mood !== "burn" || two.s.laid !== 1 || !two.s.got["Bone ash"]) say("the barrow blade does not put one to rest"); if (!three.s.got.Hacksilver) say("the king leaves nothing");
    const four = fell(iron, "sword"), act = four.s.d.acts(four.s.c as never)[0]; if (!act) say("one that lies there can't be burnt"); act?.go(four.s.c as never); four.s.run(4); if (four.a.mood !== "ash" || four.s.laid !== 1) say("burning one does not put it to rest");
    four.s.clock.day += BACK; four.s.run(1); if (four.a.mood === "ash") say(`one is still ashes after ${BACK} days`);
  }
  sky.hour = was;
}

// ── the food web: left alone it holds; what is hunted out is missed by those who live on it, and comes back; and each animal finds its food and water ──
{
  const dry = { heightAt: (x: number, z: number) => (((x % 256) + 256) % 256 < 50 ? -1 : 5 + 0 * z), salt: () => false };
  for (const [country, lots] of [["meadow", ["deer", "hare"]], ["greenwood", ["deer", "boar"]], ["fell", ["goat"]], ["heath", ["goat", "hare", "grouse"]], ["pinewood", ["elk", "grouse"]], ["bog", ["elk", "goose"]], ["snow", ["reindeer", "grouse"]], ["shore", ["seal"]]] as const) {
    const e = new Ecology({ ...dry, salt: () => country === "shore", biome: () => country }), least: Record<string, number> = {}, most: Record<string, number> = {};
    for (let d = 0; d < 40; d += 0.25) { e.now(d); const s = e.by(100, 100); for (const [k, v] of [["green", s.green], ["fish", s.fish], ...lots.map((k) => [k, s.herd[k] / s.most[k]]), ...HUNTERS.map((k) => [k, s.pack[k]]), ...(s.sea ? SEA.map((k) => [k, s.swim[k]]) : [])] as [string, number][]) { least[k] = Math.min(least[k] ?? 9, v); most[k] = Math.max(most[k] ?? 0, v); } }
    for (const k in least) if (!(least[k]! > 0.2 && most[k]! < 1.9)) problems.push(`left alone, ${k} in a ${country} goes from ${least[k]!.toFixed(2)} to ${most[k]!.toFixed(2)}`);
  }
  const e = new Ecology({ ...dry, biome: () => "meadow" }); e.now(20); const s = e.by(100, 100), was = { deer: s.herd.deer, green: s.green, wolf: s.pack.wolf, lean: e.lean(100, 100, "wolf") };
  for (let d = 20; d < 23; d += 0.25) { e.now(d); e.by(100, 100); for (let k = 0; k < 4; k++) e.lost("deer", 100, 100); }
  const hungry = e.lean(100, 100, "wolf"); let fewest = 9, back = 0; for (let d = 23; d < 45; d += 0.25) { e.now(d); e.by(100, 100); fewest = Math.min(fewest, s.pack.wolf); if (!back && s.herd.deer > was.deer * 0.8) back = d - 23; }
  if (!(hungry > was.lean + 0.3 && fewest < was.wolf * 0.8)) problems.push("wolves don't miss the deer you shot"); if (!back || back > 16) problems.push(`deer that were hunted out take ${back} days to come back`);
  console.log(`the food web: with the deer hunted out the wolves go from ${Math.round(was.lean * 100)}% to ${Math.round(hungry * 100)}% hungry and down to ${Math.round((fewest / was.wolf) * 100)}% of what they were; the deer are back in ${back} days`);

  for (const b of ["meadow", "greenwood", "pinewood", "oldwood", "ironwood", "heath", "fell", "snow", "bog"] as const) if (HEADS.filter((k) => suits(k, b) >= 0.6).length < 3) problems.push(`fewer than 3 kinds of animals live in a ${b}`);
  // the sea: netted empty, first those who live on the small fish go, then the orcas who live on those; left alone it fills again
  const bay = new Ecology({ heightAt: (x) => (x < 100 ? -3 : -9), biome: () => "shore", salt: () => true }); bay.now(20); const b = bay.by(100, 100), full = { fish: b.fish, big: b.swim.big, dolphin: b.swim.dolphin, orca: b.swim.orca }, low = { ...full };
  for (let d = 20; d < 28; d += 0.25) { bay.now(d); bay.by(100, 100); bay.fished(100, 100, 60); for (const k of ["big", "dolphin", "orca"] as const) low[k] = Math.min(low[k], b.swim[k]); low.fish = Math.min(low.fish, b.fish); }
  let filled = 0; for (let d = 28; d < 70; d += 0.25) { bay.now(d); bay.by(100, 100); for (const k of ["big", "dolphin", "orca"] as const) low[k] = Math.min(low[k], b.swim[k]); if (!filled && b.fish > full.fish * 0.8 && b.swim.dolphin > full.dolphin * 0.8 && b.swim.big > full.big * 0.8) filled = d - 28; }
  console.log(`a bay fished empty for 8 days: down to ${(["fish", "big", "dolphin", "orca"] as const).map((k) => `${Math.round((low[k] / full[k]) * 100)}% of its ${{ fish: "small fish", big: "tuna", dolphin: "dolphins", orca: "orcas" }[k]}`).join(", ")}; full again ${filled} days after`);
  if (!(low.fish < full.fish * 0.3 && low.big < full.big * 0.75 && low.dolphin < full.dolphin * 0.75 && low.orca < full.orca * 0.95)) problems.push("those who live in the sea don't miss the fish"); if (!filled) problems.push("a bay that was fished empty stays empty");

  for (const k of GRAZERS) for (let q = 0; q < 4; q++) if (!likes(k, q).length) problems.push(`a ${k} finds no plant it likes in ${seasonOf(q).id}`);

  // one of each, by a river, with what it likes growing about
  const land = { iron: () => 0, heightAt: (x: number) => (x > 20 ? -1.6 : 2), steep: () => 0, wood: () => 0, town: () => false, trunk: () => null, salt: () => false, biome: () => "meadow" as const, turf: () => 0,
    plants: (x: number, z: number, r: number) => [["bilberry", 4, 3], ["garlic", -5, 2], ["bracken", 2, -6], ["avens", -3, -4], ["thistle", 6, 0], ["heather", -6, -1], ["marigold", 5, -4], ["iris", 3, 6]].map(([kind, X, Z]) => ({ kind, x: X, z: Z, y: 5, yaw: 0, s: 1 }) as import("./land").Plant).filter((p) => Math.hypot(p.x - x, p.z - z) < r) };
  const P = { x: -30, z: 0, footY: 5, eye: [-30, 6, 0], swimming: false, low: false }; let ate = 0;
  const c = { host: { player: P, mode: () => "orbit", aimFrom: () => P.eye, rayDir: () => [0, 0, -1], nibble: () => !!++ate }, seated: true, say() {}, clock: () => ({ day: 0, hour: 12 }) } as unknown as Parameters<Wildlife["update"]>[2];
  const watch = (kind: Parameters<Wildlife["add"]>[0], secs: number, how: (a: Wildlife["all"][number], w: Wildlife) => void, done: (a: Wildlife["all"][number]) => boolean, what: string) => {
    for (let k = 0; k < 3; k++) { // (one may wander off first: three of them, one after the other)
    const w = new Wildlife(land), h = w.add(kind, 0, 0); h.list.length = 1; const a = h.list[0]!; Object.assign(a, { x: 0, z: 0, t: 0 }); how(a, w);
    for (let t = 0; t < secs; t += 0.1) { const own = w as unknown as { herds: unknown[]; lookT: number }; own.lookT = 9; w.update(0.1, t, c); if (done(a)) return; }
    }
    problems.push(`a ${kind} doesn't ${what}`);
  };
  for (const kind of ["deer", "boar", "goat", "hare", "wolf", "elk", "reindeer", "grouse", "fox"] as const) watch(kind, 90, (a) => { a.thirst = 0.7; a.hunger = 0; }, (a) => a.thirst < 0.1 && a.x > 15, "go down to the water and drink");
  const season = sky.season; sky.season = 1;
  for (const kind of ["deer", "boar", "goat", "hare", "elk", "reindeer", "grouse", "goose", "beaver"] as const) { const n = ate; watch(kind, 150, (a) => { a.thirst = 0; a.hunger = 0.6; }, () => ate > n, "eat what it likes"); }
  watch("bear", 240, (a) => { a.thirst = 0; a.hunger = 0.5; }, (a) => a.act?.do === "fish" && !!a.act.on, "fish");
  watch("wolf", 90, (a, w) => { a.thirst = 0; a.hunger = 0.5; const d = w.add("deer", 14, 8).list; d.length = 1; Object.assign(d[0]!, { x: 14, z: 8, mood: "dead", meat: 3, hides: 1, t: 900 }); }, (a) => a.mood === "eat", "eat what lies dead");
  for (const kind of ["otter", "seal"] as const) { land.salt = () => kind === "seal"; watch(kind, 200, (a) => { a.hunger = 0.5; Object.assign(a, { x: 18 }); a.herd.x = 18; }, (a) => a.act?.do === "fish" && !!a.act.on && a.y < -0.4 && a.x > 20, "swim out and fish"); }
  // (an orca off the beach: whoever is in the water comes out)
  watch("seal", 60, (a, w) => { a.herd.x = 18; Object.assign(a, { x: 34, y: -0.5, shore: [18, 0] }); w.update(0.1, 0, c); const at = w.update.bind(w); w.update = (dt, t, x) => { w.orcasAt(60, 0); at(dt, t, x); }; }, (a) => a.x < 20, "get out of an orca's way");
  land.salt = () => false;
  watch("fox", 120, (a, w) => { a.hunger = 0.8; const d = w.add("hare", 12, 6); d.list.length = 1; const v = d.list[0]!; Object.assign(v, { x: 12, z: 6, yaw: 0, state: "graze", t: 60 }); const own = w as unknown as { herds: unknown[] }, both = own.herds, at = w.update.bind(w); w.update = (dt, t, x) => { own.herds = both; at(dt, t, x); }; }, (a) => a.mood === "eat", "catch a hare");
  // (birds: up out of reach, away, and down on good ground)
  for (const kind of ["grouse", "goose"] as const) { let top = 0; watch(kind, 60, (a) => { P.x = -3; a.t = 0; }, (a) => { if ((a.fly ?? 0) > 4) P.x = -90; top = Math.max(top, a.fly ?? 0); return top > 4 && !a.fly && a.mood === "calm" && Math.hypot(a.x, a.z) > 8; }, "fly up and come down again"); P.x = -30; }
  { // (the last of a lot is eaten up and gone: the land goes on)
    const w = new Wildlife(land), h = w.add("hare", 5, 5); h.list.length = 1; Object.assign(h.list[0]!, { mood: "dead", t: 0, meat: 0, hides: 0 }); try { (w as unknown as { stock(x: number, z: number): void }).stock(0, 0); } catch (e) { problems.push(`an eaten hare stops the game: ${e}`); }
    if (w.all.some((a) => a.mood === "dead")) problems.push("an eaten hare lies there for ever");
  }
  sky.season = season;
}

// ── the sea before your eyes: tuna, dolphins, whales and orcas come where there is food for them, and take it; there is little to see in an empty sea ──
{
  const scene = { waterY: -0.06, half: 50, heightAt: () => -14 } as unknown as ConstructorParameters<typeof SeaLife>[0];
  const look = (left: number, mins: number) => {
    const took = { small: 0, big: 0, seals: 0 }, seen = { dolphin: 0, orca: 0, whale: 0, schools: 0, tuna: 0 }; let sums = 0; const seal = { id: 1, x: 40, z: 0 };
    const web = { stock: () => left, took: (_x: number, _z: number, n: number, big?: boolean) => { took[big ? "big" : "small"] += n; }, waters: () => ({ fish: left, green: 0.6, big: left, dolphin: left, orca: left, whale: left }), seals: (x: number, z: number, r: number) => (!took.seals && Math.hypot(x - seal.x, z - seal.z) < r ? [seal] : []), seized: () => { took.seals++; }, orcas() {} };
    const sea = new SeaLife(scene, [], () => "sea", () => web);
    for (let t = 0; t < mins * 60; t += 0.1) { const m = sea.update(0.1, t, [0, 2, 0], null); if (!m) problems.push("the sea is not drawn"); if (Math.round(t * 10) % 40) continue; sums++; const on = sea.about(), s = sea.shoals(true); for (const k of ["dolphin", "orca", "whale"] as const) seen[k] += +on[k]; seen.schools += s.filter((o) => !o.tuna).length; seen.tuna += s.filter((o) => o.tuna).length; }
    for (const k in seen) seen[k as keyof typeof seen] /= sums; return { took, seen };
  };
  const rich = look(0.7, 30), poor = look(0.05, 30), r1 = (v: number) => v.toFixed(1), row = (o: typeof rich) => `${r1(o.seen.schools)} schools, ${r1(o.seen.tuna)} of tuna, dolphins ${Math.round(o.seen.dolphin * 100)}%, orcas ${Math.round(o.seen.orca * 100)}%, whales ${Math.round(o.seen.whale * 100)}% of the time, ${r1(o.took.small)} small fish, ${r1(o.took.big)} tuna and ${o.took.seals} seals eaten`;
  console.log(`half an hour at sea: ${row(rich)}; in an emptied sea: ${row(poor)}`);
  if (!(rich.took.small > 1 && rich.took.big > 0 && rich.took.seals > 0)) problems.push("those who live in the sea don't eat each other"); if (rich.took.small > 60) problems.push("the pods you see eat the sea empty");
  if (!(rich.seen.schools > 2 && rich.seen.dolphin > 0.2 && poor.seen.schools < rich.seen.schools / 2 && poor.seen.dolphin < rich.seen.dolphin * 0.5)) problems.push("an emptied sea is as full of life as a rich one");
}

// ── the great wolves of Ironwood: a pack comes for you one at a time, all of them after you if you run, and never past the edge of the wood ──
{
  Object.assign(navigator, { vibrate: () => true }); // (nobody's hand to buzz here)
  const wood = { heightAt: () => 5, steep: () => 0, wood: () => 0.8, town: () => false, iron: (_x: number, z: number) => (z < 60 ? 1 : 0), trunk: () => null };
  const meet = (runs: boolean) => {
    const w = new Wildlife(wood), h = w.add("greatwolf", 0, 0), P = { x: 0, z: 25, footY: 5, eye: [0, 6, 25], swimming: false, low: false }; let bites = 0, first = 0, most = 0, out = -Infinity, ended = 0;
    const c = { host: { player: P, mode: () => "orbit", aimFrom: () => P.eye, rayDir: () => [0, 0, -1] }, seated: false, say() {}, hurt: () => { bites++; return false; } } as unknown as Parameters<Wildlife["update"]>[2];
    if (new Set(h.list.map((a) => a.coat! % 3)).size !== 3) problems.push("a pack of great wolves lacks one of its three looks"); h.list.length = 3;
    for (let t = 0; t < 60; t += 0.05) {
      if (runs && h.list.some((a) => a.mood === "charge")) P.z = Math.min(100, P.z + 7.5 * 0.05);
      (w as unknown as { herds: unknown[] }).herds = [h]; w.update(0.05, t, c);
      most = Math.max(most, h.list.filter((a) => a.crouch !== undefined || a.leap !== undefined).length); out = Math.max(out, ...h.list.map((a) => a.z)); if (bites && !first) first = t; if (P.z > 60 && !ended && !h.list.some((a) => a.mood === "charge")) ended = t;
    }
    return { bites, first, most, out, ended, w, h };
  };
  const stand = meet(false), run = meet(true);
  console.log(`three great wolves: ${stand.bites} bites in a minute on someone who stands still, the first after ${stand.first.toFixed(0)} s; ${run.bites} on someone who runs 35 m to the edge of the wood`);
  if (stand.most !== 1) problems.push(`${stand.most} great wolves sprang at once`);
  if (stand.bites < 10 || stand.bites > 30) problems.push("a pack of great wolves bites too seldom or too often");
  if (run.out > 61) problems.push(`a great wolf came ${Math.round(run.out - 60)} m out of Ironwood`); if (!run.ended) problems.push("great wolves don't let go of someone who has left Ironwood");
  // (brought down with a sword, it is skinned for one pelt)
  const a = stand.h.list[0]!, got: Record<string, number> = {}; let blows = 0; while (a.mood !== "dead" && blows < 50) { blows++; stand.w.quarry.cut!(a.x, a.z + 1.5, 0, { reach: 1.75, harm: 0.75, stun: 0.5 } as never); }
  const dress = stand.w.acts({ me: { x: a.x, z: a.z }, bag: {}, icon: () => "", give: (k: string, n: number) => { got[k] = (got[k] ?? 0) + n; }, sound() {}, say() {} } as never).find((o) => o.id === "wild:dress"); dress?.go({} as never);
  console.log(`a great wolf takes ${blows} blows of an arming sword, and gives ${Object.entries(got).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ")}`);
  if (got[PELT] !== 1 || got.Hide) problems.push("a great wolf is not skinned for one pelt");
}

// ── quests, on the land as it is ──
async function quests() {
  await loadRealm(); makeLand();
  if (INNS.length !== 3) problems.push(`${INNS.length} towns have an inn, not 3`);
  for (const o of INNS) if (heightAt(o.x, o.z) < 0.5 || !inTown(o.x, o.z)) problems.push(`you come round in the wrong place at ${o.town}`);
  const town = lakeside(heightAt), folk = [townsfolk(heightAt, townLayout(heightAt)), ...[millford(heightAt, town.teams), castle(heightAt, town.teams), saltmouth(heightAt, town.teams), barrows(heightAt, () => [], () => {}), giantsPass(heightAt)].flatMap((t) => t.extras())] as Partial<TalkInteraction>[];
  const somebody = (q: Quest, who: string) => { if (!folk.some((f) => f.named?.(who))) problems.push(`${q.name}: there is no ${who}`); };
  const lies = (q: Quest, p: { x: number; z: number }, beasts: boolean) => {
    const say = (what: string) => problems.push(`${q.name}: (${p.x}, ${p.z}) is ${what}`);
    if (heightAt(p.x, p.z) < 0.6) say("in the water"); if (inTown(p.x, p.z)) say("in a town"); if (WILD.steep(p.x, p.z) > (beasts ? 0.6 : 0.45)) say("too steep"); if (!beasts && trunkAt(p.x, p.z, 1.6)) say("in a tree");
    if (!beasts) return;
    // (room round it for them to come to)
    let ok = 0; for (let k = 0; k < 32; k++) { const a = k * 2.4, r = 30 + (k % 8) * 11, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r; if (heightAt(x, z) > 0.15 && !inTown(x, z) && WILD.steep(x, z) < 1.05) ok++; }
    if (ok < 16) say("no place for beasts");
  };
  const look = (q: Quest) => {
    somebody(q, q.from); const last = q.steps[q.steps.length - 1]!; if (last.do === "hunt" || last.do === "find") problems.push(`${q.name} ends with nobody to pay`);
    if (![LAKE, MILL, KEEP, QUAY].includes(q.credit)) problems.push(`${q.name} is a job for ${q.credit}, which is nowhere`);
    if (q.gain && !gearOf(q.gain)?.price) problems.push(`${q.name} gives ${q.gain}, which there is none of`);
    let worth = 0;
    for (const s of q.steps) {
      if ("who" in s) somebody(q, s.who);
      if (s.do === "bring") { need(q.name, s.item); worth += s.n * Math.max(priceOf(s.item), (best.get(s.item) ?? 0) / CRATE_FILL); if (q.daily && Object.values(costs).some((c) => (c.get(s.item) ?? Infinity) * s.n < q.pay)) problems.push(`${q.name} can be bought for less than it pays, every day`); }
      if (s.do === "find") { if (s.found.length !== s.spots.length) problems.push(`${q.name} has ${s.spots.length} places and ${s.found.length} finds`); for (const p of s.spots) lies(q, p, false); }
      if (s.do === "hunt" && s.at) lies(q, s.at, true);
    }
    if (q.pay + (gearOf(q.gain ?? "")?.price ?? 0) / 2 < worth) problems.push(`${q.name} pays ${q.pay} for ${Math.round(worth)} of goods`);
  };
  if (new Set(QUESTS.map((q) => q.id)).size !== QUESTS.length) problems.push("two quests share an id");
  const done = new Set<string>(); for (let n = -1; n !== done.size;) { n = done.size; for (const t of QUESTS) if (("on" in t ? t.on(0) : t).needs?.every((k) => done.has(k)) ?? true) done.add(t.id); }
  for (const t of QUESTS) { if (!done.has(t.id)) problems.push(`${t.id} can never be taken`); if ("on" in t) for (let day = 0; day < YEAR; day++) look({ ...t.on(day), daily: true }); else look(t); }
  console.log(`quests: ${QUESTS.filter((q) => "on" in q).length} every day, ${QUESTS.filter((q) => !("on" in q)).length} told once`);
}
// the land spirits' gifts: to be had, and worth about the same; what the ravens find: a day's small wages, somewhere to walk to every day of a year; deep water among the serpent's ribs
async function signs() {
  for (const [k, l] of Object.entries(GIFTS_FOR)) for (const [item, n] of l) { need(`the blessing of ${k}`, item); const w = priceOf(item) * n; if (w < 22 || w > 42) problems.push(`${n} ${item} for ${BLESS[k as keyof typeof BLESS].name} is worth ${w}`); }
  for (const f of FINDS) { let w = f.coins; for (const [k, n] of Object.entries(f.items)) { need("the ravens", k); w += priceOf(k) * n; } if (w < 30 || w > 75) problems.push(`the ravens' ${f.name} is worth ${w}`); }
  await loadRealm(); makeLand();
  const r = new Ravens({ ...WILD, kept: () => false }, [[0, 0], [ASH.x, ASH.z]]); let far = 0;
  for (let day = 1; day <= YEAR; day++) { const s = r.spot(day); if (!s) problems.push(`the ravens find nothing on day ${day}`); else if (s.y < 1 || inTown(s.x, s.z)) problems.push(`the ravens' find on day ${day} is at ${s.x}, ${s.z}`); else far = Math.max(far, Math.min(Math.hypot(s.x, s.z), Math.hypot(s.x - ASH.x, s.z - ASH.z))); }
  for (const [x, z] of SHELTER) if (heightAt(x, z) > -4) problems.push(`the sea among the serpent's bones is ${-heightAt(x, z)} m deep at ${Math.round(x)}, ${Math.round(z)}`);
  console.log(`signs: the ravens find something every day of the year, ${Math.round(far)} m at most from a town or the Ash`);
}
// the elves' grove: creep and you get there, walk and they are gone; the cloak lets you be careless; gifts are things to be had
{
  const go = (low: boolean, v: number, hush = 1) => { const h = new Hush(); for (let off = EAR + 2; off > 16; off -= v * 0.05) if (h.step(0.05, { v, off, low, riding: false, inside: false, hush })) return off; return 0; };
  const crept = go(true, 1.6), cloaked = go(true, 1.6, 0.5), walked = go(false, 3.2), ran = go(false, 6);
  console.log(`the elves hear you at ${walked.toFixed(0)} m walking, ${ran.toFixed(0)} m running${crept ? `, ${crept.toFixed(0)} m creeping` : ", and not at all creeping"}`);
  if (crept || cloaked || walked < 17 || ran < walked) problems.push("the way into the elves' grove is not by sneaking");
  { const h = new Hush(); h.add(1); let t = 0; while (!h.here && t < 90) { h.step(0.05, { v: 0, off: 25, low: true, riding: false, inside: false, hush: 1 }); t += 0.05; } if (t > 45) problems.push(`the elves stay away ${t.toFixed(0)} s`); }
  for (const k of Object.keys(LEFT)) need("the elves' stone", k);
}
// the compass: the short way round past north, and what matters most is named first
{
  const w = (kind: Way["kind"], to: number): Way => ({ kind, name: kind, to, d: 10 });
  if (turnTo(350, 10) !== -20 || turnTo(10, 350) !== 20 || Math.abs(turnTo(190, 10)) !== 180) problems.push("the compass turns the wrong way round");
  if (facing([w("town", 0), w("threat", 356), w("quest", 40)], 359)?.kind !== "threat" || facing([w("town", 90)], 0) !== null) problems.push("the compass names the wrong thing");
}
// climbing: up a wall and over the top, out round the eaves of a roof, off a wall too high for one breath, and never up a step or a wall indoors
{
  /** walk at what stands past z = 0 for some seconds; how high you got, and whether you stand there */
  const go = (solid: (x: number, y: number, z: number) => boolean, secs: number) => {
    const w = { u: 0.2, solid: (x: number, y: number, z: number) => y < 0 || solid(x, y, z), surfaceY: (_x: number, y: number) => y, leafy: () => false, extraTop: () => null, scene: { waterY: -50, half: 500, heightAt: () => 0 } } as unknown as World;
    const p = new Player(w, { x: 0, y: 0, z: 1.5, yaw: 0 }), c = p.climb = new Climb(p, w.solid.bind(w)); p.canClimb = true; let top = 0, held = false, slip = false, left = 1; p.climbed = (k) => { if (k === "slip") slip = true; };
    for (let i = 0; i < secs * 60; i++) { p.update(1 / 60, { fwd: p.grounded && p.y > 1 ? 0 : 1, right: 0, jump: false, run: false }); top = Math.max(top, p.y); held ||= c.on; left = Math.min(left, c.left); }
    return { y: p.y, top, held, slip, stands: p.grounded, left };
  };
  const wall = go((_x, y, z) => z < 0 && y < 6, 12), eaves = go((_x, y, z) => (z < 0 && y < 4) || (z < 0.6 && y > 4 && y < 4.4), 14), cliff = go((_x, y, z) => z < 0 && y < 60, 26), step = go((_x, y, z) => z < 0 && y < 0.9, 4), room = go((_x, y, z) => (z < 0 && y < 6) || (y > 2.6 && y < 2.9), 5);
  if (Math.abs(wall.y - 6) > 0.25 || !wall.stands) problems.push(`a 6 m wall can't be climbed to its top (${wall.y.toFixed(1)} m)`);
  if (Math.abs(eaves.y - 4.4) > 0.25 || !eaves.stands) problems.push(`the eaves of a roof can't be climbed round (${eaves.y.toFixed(1)} m)`);
  if (!cliff.slip || cliff.top < 25 || cliff.top > 40) problems.push(`one breath climbs ${cliff.top.toFixed(1)} m, not about 32`);
  if (step.held) problems.push("a low wall is climbed instead of jumped"); if (room.held) problems.push("a wall indoors is climbed");
  console.log(`one breath climbs ${cliff.top.toFixed(0)} m`);
}
// ── the trolls' crags, on the land as it is ──
/** every troll can get from its place in the den to all of its beat, and home again; nothing of it lies where nobody could get */
async function crags() {
  await loadRealm(); makeLand(); const T = new Trolls(heightAt);
  WAY.forEach((p, i) => { if (!T.ok(p[0], p[1])) problems.push(`the way through the gorge is blocked at (${p})`); const q = WAY[i + 1]; if (q) for (let k = 1; k < 12; k++) { const x = p[0] + ((q[0] - p[0]) * k) / 12, z = p[1] + ((q[1] - p[1]) * k) / 12; if (!T.ok(x, z)) problems.push(`no troll gets past (${x.toFixed(0)}, ${z.toFixed(0)}) in the gorge`); } });
  for (const [what, x, z] of [["the hoard", ...HOARD_AT], ["the bones", ...BONES_AT], ["the cauldron", ...POT_AT]] as const) if (Math.abs(heightAt(x, z) - FLOOR) > 0.01) problems.push(`${what} is not on the den's floor`);
  if (Math.abs(heightAt(TOLL.x, TOLL.z) - heightAt(TOLL.x, TOLL.z + 3)) > 1 || ROADS.dist(WARNING.x, WARNING.z) > 6) problems.push("the toll stone or the warning board is out of the way");
  if (WAY.some((p) => Math.hypot(p[0] - TROLL_LAND.x, p[1] - TROLL_LAND.z) > TROLL_LAND.r) || ROADS.lines.some((l) => l.w > 1.35 && l.pts.some((p) => Math.hypot(p[0] - TROLL_LAND.x, p[1] - TROLL_LAND.z) < TROLL_LAND.r + 40))) problems.push("the trolls come too near a road, or not far enough");
  // how far off one sees you, standing in front of it, with an elf cloak and without
  const was = sky.hour; sky.hour = 22;
  const seen = (hush: number) => { for (let far = 40; far > 4; far--) {
    const W = new Trolls(() => FLOOR), a = W.all[0]!, me = { x: TROLL_LAND.x, z: TROLL_LAND.z, footY: FLOOR, eye: [0, FLOOR + 1.6, 0], yaw: 0, low: false, swimming: false }, c = { host: { player: me, mode: () => "map" }, me, seated: false, say() {}, clock: () => ({ day: 3, hour: 22 }), hush: () => hush } as unknown as Parameters<Trolls["update"]>[2];
    W.update(0.05, 0, c); for (const o of W.all) o.mood = o === a ? "roam" : "in"; Object.assign(a, { x: me.x, z: me.z + far, yaw: Math.PI, goal: [me.x, me.z + far] }); W.update(0.05, 0.05, c); if ((a.mood as string) === "come") return far;
  } return 0; };
  const bare = seen(1), cloaked = seen(CLOAK); sky.hour = was; console.log(`a troll sees you at ${bare} m, in an elf cloak at ${cloaked} m`); if (!cloaked || cloaked > bare * 0.8) problems.push("an elf cloak is no help against a troll");
}
void quests().then(signs).then(crags).then(() => {
  if (problems.length) { console.error("\nPROBLEMS\n" + [...new Set(problems)].map((p) => "  " + p).join("\n")); process.exitCode = 1; } else console.log("\nall good");
});
