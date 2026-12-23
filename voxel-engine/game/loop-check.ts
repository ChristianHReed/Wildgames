/**
 * What a day of each way of living earns: the trader, the fisherman and the farmer (npm run loops).
 *
 *  - checks trading as data, every hour of a year at every good name: nothing a stall sells can be sold back there for
 *    more than it cost, no board and no customer asks an island for its own goods, and every island always has a cargo
 *    worth carrying to another;
 *  - then plays a year of each loop, roughly, with the game's own prices, stock, catches and harvests, and prints the
 *    coins a day. The times are estimates (`WORK`, `STOP`, the seconds a catch or a plot takes), so read them against each
 *    other, not as promises. Selling cargo eases prices for all three alike.
 *  - checks that something is running at every season, hour and weather, and that no season leaves a rod idle;
 *  - and with the same days, how long each rank takes, and that every upgrade can be reached.
 *
 * Exit code 1 when a check fails.
 */
import { RODS, SPECIES, bite, landed } from "./catches";
import { LIKES, mood, running, seaValue, wait, type Sea } from "./running";
import { WEATHER, type WeatherId } from "./weather";
import { ordersOn } from "./customers";
import { mulNow, pricesNow, TRADING } from "./demand";
import { CROPS, fineChance, fineOf, inSeason, paceOf } from "./crops";
import { CRATE_FILL, priceOf, PRICES, SHOP, type Market } from "./economy";
import { FLEET, classOf, tradedFor } from "./fleet";
import { FORMS, type HullId } from "./hulls";
import { offers, REP } from "./jobs";
import { fills, taken } from "./net";
import { DAYS, seasonAt } from "./seasons";
import { CHAPTERS, nextStep, rankShort, ranksOwed, ships, STEPS_ALL, type Holdings } from "./progress";
import { AT as RANK_AT, levelAt, PATHS, PERK, RANKS, TOP, WORTH, type Path } from "./ranks";
import { Barn, HEARTS, LIVESTOCK, RATION, ROOM } from "./barn";
import { GIFTS } from "./flock";
import { contractsAt, depotId, EVERY, KEPT, mostContracts, MOST_KEPT, Network, payOf, REGULAR, RUNS } from "./network";
import { DEEDS } from "./property";
import { DAYS_FOR, draw, GREAT, greatAt, GreatOrders, laden, OVER, SIZES } from "./orders";
import { RECIPES } from "./items";
import { decorModel, itemOf } from "./decor";
import { FESTS, festOn } from "./festivals";
import { Garden } from "./garden";
import { atWork, bestRoute, chore, CHORE, finish, Helpers, HELPERS, HELPER_IDS, nightsFish, voyage, type HelperId } from "./helpers";
import { sky } from "../farm/sky";
import type { Scene } from "../farm/scene";
import { crateCost, GOODS, looseCost, sellsHere, stockOf, Trade } from "./trade";

const SEASON_NAMES = ["spring", "summer", "autumn", "winter"];
const YEAR = DAYS * 4, problems: string[] = [];
const market = (isle: string, day: number, hour: number, rep = 1): Market => ({ x: 0, z: 0, name: isle, prices: pricesNow(isle, day, hour, rep) });

// ── the goods, as data ──
let poorest = Infinity, where = "";
for (const isle of TRADING) for (const k of GOODS[isle] ?? []) if (!PRICES[k]) problems.push(`${isle} sells ${k}, which has no price`);
for (let day = 0; day < YEAR; day++) for (const isle of TRADING) {
  for (const j of offers(isle, day, 12, () => 600)) if (j.kind === "supply" && sellsHere(j.to, j.item!)) problems.push(`day ${day}: ${j.to} asks for ${j.item}, which its own stall sells`);
  for (const o of ordersOn(isle, day, null)) if (sellsHere(isle, o.item)) problems.push(`day ${day}: ${o.who} on ${isle} asks for ${o.item}, which the stall there sells`);
  for (let hour = 0; hour < 24; hour++) {
    const now = day + hour / 24, t = new Trade();
    REP.forEach((r) => {
      const m = market(isle, day, hour, 1 + r.add);
      for (const k of GOODS[isle] ?? []) {
        const cost = crateCost(isle, k, day, hour), items = { [k]: CRATE_FILL };
        if (t.cargo(isle, m, [{ items }], now) >= cost || t.lot(isle, m, k, CRATE_FILL, now) >= cost) problems.push(`${k} bought on ${isle} for ${cost} sells back there for as much (day ${day}, ${hour}:00)`);
        if (looseCost(isle, k, day, hour) * CRATE_FILL < cost) problems.push(`${k} on ${isle} is cheaper loose than by the crate`);
      }
    });
    let best = 0;
    for (const k of GOODS[isle] ?? []) for (const to of TRADING) if (to !== isle) best = Math.max(best, t.cargo(to, market(to, day, hour), [{ items: { [k]: CRATE_FILL } }], now) - crateCost(isle, k, day, hour));
    if (best < poorest) { poorest = best; where = `${isle}, day ${day}`; }
  }
}
if (poorest < 10) problems.push(`nothing worth carrying from ${where}: the best crate makes ${poorest}`);
console.log(`goods: the best crate from any island always makes ${poorest} coins or more (least: ${where})`);
{ // selling a hold of one thing, and the price coming back
  const t = new Trade(), m = market("porto", 0, 12), one = [{ items: { Wine: CRATE_FILL } }], full = t.cargo("porto", m, one, 0), sixteen = t.cargo("porto", m, Array(16).fill(one[0]), 0);
  for (let i = 0; i < 16; i++) t.sold("porto", "Wine", CRATE_FILL, 0);
  const back = [0, 1, 2, 3].map((d) => Math.round(t.share("porto", "Wine", d) * 100));
  console.log(`easing: one crate of wine fetches ${full} in Carthage, sixteen together ${sixteen} (${Math.round((sixteen / 16 / full) * 100)}% each); after that the price is ${back.join("%, ")}% on the days that follow`);
  if (back[2]! < 90) problems.push(`prices are only ${back[2]}% back after two days`);
}

// ── a year of each loop ──
/** minutes of real work in a day of 24 (the rest: eating, building, looking about), and a stop at a market (s) */
const WORK = 12 * 60, STOP = 50;
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** where the islands lie (island/chain/chart.ts `at`), their shores, and who may sail there (fleet.ts seaworthy) */
const AT: Record<string, { at: [number, number]; r: number; sea: number }> = { porto: { at: [-30, -400], r: 100, sea: 0 }, skerry: { at: [300, 70], r: 34, sea: 0 }, highfield: { at: [-720, -200], r: 80, sea: 2 }, vinara: { at: [690, -560], r: 64, sea: 2 } };
const HOURS = [7, 9, 11, 13, 15, 17, 19];

/** what the last loop played earned towards its rank, a day (ranks.ts) */
let points = 0;
/** standing contracts (network.ts), so many at once, for goods some stall sells: the pay less the goods and what the same room in the hold makes otherwise (`perCrate`), a day */
function contracts(count: number, tier: number, perCrate: number) {
  let sum = 0;
  for (let day = 0; day < YEAR; day++) {
    const nets = TRADING.flatMap((isle) => contractsAt(isle, day, tier).flatMap((c) => {
      const from = TRADING.filter((i) => i !== isle && sellsHere(i, c.item)); if (!from.length) return [];
      const cost = Math.min(...from.map((i) => crateCost(i, c.item, day, 12))) * (c.n / CRATE_FILL), kept = Array.from({ length: RUNS }, (_, i) => Math.min(MOST_KEPT, i * KEPT)).reduce((a, b) => a + b, 0) / RUNS;
      return [{ net: (c.pay * (1 + kept) - cost - perCrate * (c.n / CRATE_FILL)) / EVERY, pay: (c.pay * (1 + kept)) / EVERY }];
    })).filter((x) => x.net > 0).sort((a, b) => b.net - a.net).slice(0, count);
    for (const x of nets) { sum += x.net / YEAR; points += (x.pay * WORTH.contract) / YEAR; }
  }
  return sum;
}
function trader(boat: string, coins: number, tier: number, rank = 0) {
  const b = FLEET.find((c) => c.id === boat)!, room = b.crates + b.deckCrates, t = new Trade(), start = coins, rep = 1 + REP[tier]!.add, isles = TRADING.filter((i) => AT[i]!.sea <= b.seaworthy);
  let isle = "porto", hold: string[] = [], carried = 0; points = 0;
  for (let day = 0; day < YEAR; day++) for (let left = WORK, h = 0; left > 0; h++) {
    const hour = HOURS[Math.min(h, HOURS.length - 1)]!, now = day + hour / 24;
    const list = hold.map((k) => ({ items: { [k]: CRATE_FILL } }));
    const paid = t.cargo(isle, market(isle, day, hour, rep), list, now); coins += paid; points += (paid * WORTH.cargo) / YEAR; t.soldCargo(isle, list, now); hold = [];
    // the hold that makes the most for the way, bought a crate at a time
    let best = { to: "", load: [] as string[], rate: -1, secs: 0 };
    for (const to of isles) if (to !== isle) {
      const secs = STOP + Math.max(60, Math.hypot(AT[to]!.at[0] - AT[isle]!.at[0], AT[to]!.at[1] - AT[isle]!.at[1]) - AT[to]!.r - AT[isle]!.r) / (FORMS[boat as HullId].top * 0.75);
      const m = market(to, day, hour, rep), load: string[] = [], val = (l: string[]) => t.cargo(to, m, l.map((k) => ({ items: { [k]: CRATE_FILL } })), now);
      let purse = coins, made = 0;
      while (load.length < room) {
        const o = (GOODS[isle] ?? []).filter((k) => load.filter((x) => x === k).length < Math.floor(t.left(isle, k, day, tier) / CRATE_FILL) && crateCost(isle, k, day, hour) <= purse)
          .map((k) => ({ k, gain: val([...load, k]) - val(load) - crateCost(isle, k, day, hour) })).sort((p, q) => q.gain - p.gain)[0];
        if (!o || o.gain <= 0) break;
        load.push(o.k); purse -= crateCost(isle, o.k, day, hour); made += o.gain;
      }
      if (made / secs > best.rate) best = { to, load, rate: made / secs, secs };
    }
    if (left < best.secs) break;
    for (const k of best.load) { coins -= crateCost(isle, k, day, hour); t.bought(isle, k, CRATE_FILL, day); }
    carried += best.load.length; hold = best.load; isle = best.to; left -= best.secs;
  }
  const made = (coins - start) / YEAR;
  return made + contracts(mostContracts(rank), tier, carried ? (coins - start) / carried : 0);
}

/** a purse of goods sold where it pays best today, by the lot or (with a boat) by the crate */
function sellOff(t: Trade, day: number, goods: Record<string, number>, isles: string[], crates: boolean) {
  let sum = 0; const now = day + 0.75;
  for (const [k, n] of Object.entries(goods)) {
    const v = isles.map((isle) => ({ isle, v: crates ? t.cargo(isle, market(isle, day, 18), [{ items: { [k]: n } }], now) : t.lot(isle, market(isle, day, 18), k, n, now) })).sort((a, b) => b.v - a.v)[0]!;
    sum += v.v; t.sold(v.isle, k, n, now);
  }
  return sum;
}
const near = ["porto", "skerry"];
/** how much of the day is left to fish or farm when you sell next door, or as far as the far islands */
const share = (isles: string[]) => (isles.length > 2 ? 0.55 : 0.7);
/** a run of weather, about as often as it comes (weather.ts NEXT) */
const SKIES: WeatherId[] = ["clear", "cloudy", "rain", "clear", "windy", "cloudy", "clear", "fog", "clear", "rain", "storm", "cloudy"];
function fisherman(tier: number, depth: number, jars: boolean, isles = near, boat = "", smoke = false) {
  const net = classOf(boat)?.net, rod = RODS[tier]!, t = new Trade(); let coins = 0; points = 0;
  for (let day = 0; day < YEAR; day++) {
    const got: Record<string, number> = {};
    const all = WORK * share(isles);
    for (let left = all; left > 0;) { // (the rest: sailing out, home and to market; from six in the morning to ten at night)
      const hour = 6 + 16 * (1 - left / all), sea: Sea = { season: seasonAt(day, hour), hour, weather: SKIES[Math.floor(hour / 4 + day * 5) % SKIES.length]! };
      if (net && left % 200 < 100) { // (half the time with the net out: half of it through a school, and a minute's worth of turning and hauling to each)
        let secs = 25, n = 0;
        for (let due = 0; n < net.cap && secs < 150; secs++) if ((due += fills(net, 1.9, 0.5, sea)) >= 1) { due--; const f = taken(depth, sea, rnd); if (f) { got[f.s.item] = (got[f.s.item] ?? 0) + f.n; n += f.n; } }
        left -= secs; continue;
      }
      const { s, cm } = bite(depth, rod, rnd, (x) => mood(x, sea));
      left -= 7 * wait(sea) + 5 + (s.pull + 1 + (cm > 40 ? 1 : 0)) * 1.7; // (cast, wait and land it; a circle at a time)
      if (rnd() > 0.12) got[s.item] = (got[s.item] ?? 0) + landed(s, cm);
    }
    for (const [k, n] of Object.entries(got)) points += (n * priceOf(k) * WORTH.caught) / YEAR;
    if (smoke) { const n = Math.min(12, Math.floor((got.Fish ?? 0) / 8)); if (n) { got["Smoked fish"] = n * 4; got.Fish! -= n * 8; } } // (a dozen fires a day)
    if (jars && got.Fish) { const n = Math.floor(got.Fish / 3); got["Jar of sardines"] = n; got.Fish -= n * 3; }
    if (jars && got.Tuna) { got["Jar of tuna"] = got.Tuna * 3; coins -= got.Tuna * 16; delete got.Tuna; } // (the oil)
    coins += sellOff(t, day, Object.fromEntries(Object.entries(got).filter((e) => e[1] > 0)), isles, isles.length > 2);
  }
  return coins / YEAR;
}
/** the pot and the jars: what a farmer turns the plain crops into, dearest first (a stew or soup takes standing at the stove, so so many a day) */
const PUT_UP: [string, Record<string, number>, number][] = [["Pumpkin soup", { Pumpkin: 1, Onion: 1 }, 12], ["Vegetable stew", { Carrot: 2, Cabbage: 1, Onion: 1 }, 12], ["Sauerkraut", { Cabbage: 2 }, 30], ["Strawberry jam", { Strawberries: 4 }, 30], ["Passata", { Tomato: 4, Basil: 1 }, 30], ["Pickled onions", { Onion: 3 }, 30]];
/** what a plot grows in each season: the best paid of what is in season, a third of it each */
const inBeds = (season: number) => CROPS.filter((c) => inSeason(c.crop, season) && c.crop !== "Wheat").sort((a, b) => b.gives * b.price - a.gives * a.price).slice(0, 3);
/** a barn of animals at a full trough, seen to twice a day: the milk made into cheese */
type Herd = Partial<Record<"hen" | "goat" | "sheep", number>>;
function barnDay(herd: Herd) {
  const got: Record<string, number> = {}; let eat = 0;
  for (const [k, n] of Object.entries(herd) as [keyof Herd, number][]) { const g = GIFTS[k]!; got[g.item] = (got[g.item] ?? 0) + n * g.n * 2 * (g.every < 1440 ? 2 : 1); eat += n * RATION[k]; }
  const cheese = Math.floor((got.Milk ?? 0) / 3); if (cheese) { got["Goat's cheese"] = cheese; got.Milk! -= cheese * 3; }
  return { got, cost: Math.ceil(eat) + cheese * 3 };
}
const PLANTS = 24;
function farmer(plots: number, made: boolean, isles = near, rank = 0, secs = 90, herd: Herd = {}) {
  const t = new Trade(); let coins = 0; points = 0;
  for (let day = 0; day < YEAR; day++) {
    const season = seasonAt(day, 12), beds = inBeds(season), beasts = barnDay(herd), work = WORK * share(isles) - (Object.keys(herd).length ? 60 : 0), got: Record<string, number> = {};
    for (const c of beds) {
      const rounds = Math.floor(work / Math.max((c.secs * (1 - (c.again ?? 0))) / paceOf(c.crop, season), plots * secs)); // (`secs`: to pick, plant and water one plot; by hand at first, quicker with a sickle, a hoe and the brass can)
      const picked = (PLANTS / beds.length) * plots * rounds, fine = Math.floor(picked * fineChance(c.crop, season, 1, false, PERK.fine(rank))) * c.gives;
      got[c.crop] = Math.floor(picked * c.gives) - fine; got[fineOf(c.crop)] = fine;
      if (!c.again) coins -= picked * 0.65 * SEED_COST(c.seed); // (but for those that come back)
    }
    for (const [k, n] of Object.entries(beasts.got)) got[k] = (got[k] ?? 0) + n;
    coins -= beasts.cost;
    for (const [k, n] of Object.entries(got)) points += (n * priceOf(k) * WORTH.grown) / YEAR;
    if (made) for (const [out, needs, most] of PUT_UP) {
      const n = Math.min(most, ...Object.entries(needs).map(([k, m]) => Math.floor((got[k] ?? 0) / m)));
      if (n > 0) { for (const [k, m] of Object.entries(needs)) got[k]! -= n * m; got[out] = n; if (out === "Sauerkraut") coins -= n * 3; } // (the salt)
    }
    const v = sellOff(t, day, Object.fromEntries(Object.entries(got).filter((e) => e[1] > 0)), isles, isles.length > 2);
    coins += v; bySeason[Math.round(season) % 4]! += v / DAYS;
  }
  return coins / YEAR;
}
const SEED_COST = (item: string) => Math.min(...Object.values(SHOP).flatMap((l) => l.filter((s) => s.item === item).map((s) => s.price)));
let bySeason = [0, 0, 0, 0];
const n = (v: number) => String(Math.round(v)).padStart(5);
const rate: number[] = [], keep = (v: number) => { rate.push(points); return v; };
const early = { trader: keep(trader("rowboat", 150, 0)), fisherman: keep(fisherman(0, 2, false)), farmer: keep(farmer(1, false)) };
const middle = { trader: keep(trader("cog", 800, 1, 2)), fisherman: keep(fisherman(2, 10, true, TRADING, "smack")), farmer: keep(farmer(3, true, TRADING, 2, 45, { hen: 5, goat: 2 })) };
bySeason = [0, 0, 0, 0];
const late = { trader: keep(trader("merchant", 4000, 3, 4)), fisherman: keep(fisherman(3, 25, true, TRADING, "lugger", true)), farmer: keep(farmer(5, true, TRADING, 4, 30, { hen: 3, goat: 6, sheep: 3 })) };
console.log("coins a day, roughly          trader  fisherman  farmer");
for (const [name, l] of Object.entries({ "early (rowboat, first tools)": early, "middle (cog, jars)": middle, "late (merchant vessel)": late })) console.log(`  ${name.padEnd(29)} ${n(l.trader)}      ${n(l.fisherman)}   ${n(l.farmer)}`);
for (const [name, l] of Object.entries({ early, middle, late })) { const v = Object.values(l); if (Math.max(...v) > 3 * Math.min(...v)) problems.push(`${name}: one loop earns over three times another (${v.map(Math.round).join(", ")})`); }
console.log(`a late farmer's sales a day       ${SEASON_NAMES.map((s, i) => `${s} ${Math.round(bySeason[i]!)}`).join(" · ")}`);
if (Math.max(...bySeason) > 2.2 * Math.min(...bySeason)) problems.push("the garden earns over twice as much in one season as in another");

// ── the barn (barn.ts) ──
{
  const b = new Barn(), kinds = new Map<number, "goat" | "sheep" | "lamb">([[1, "sheep"], [2, "sheep"], [3, "goat"]]); let born = 0, grown = 0;
  const herd = () => [...kinds].map(([id, kind]) => ({ id, kind }));
  b.dawns(0, herd());
  for (let day = 1; day <= 60; day++) { b.pour(99); const d = b.dawns(day, herd()); for (const x of d.born) { kinds.set(x.id, "lamb"); born++; } for (const id of d.grown) { kinds.set(id, "sheep"); grown++; } }
  if (kinds.size !== ROOM || born !== ROOM - 3 || grown < born - 1) problems.push(`a fed barn comes to ${kinds.size} animals of ${ROOM} in 60 days (${born} born, ${grown} grown)`);
  if (b.gives(3) !== 2) problems.push("a goat fed for 60 days doesn't give double");
  for (let day = 61; day <= 66 + 60 / 5; day++) b.dawns(day, herd());
  if (b.love(3) !== 0 || HEARTS < 1) problems.push("a hungry goat stays as fond of you");
  const pay = (kind: "hen" | "goat" | "sheep") => { const { got, cost } = barnDay({ [kind]: 6 }), v = Object.entries(got).reduce((s, [k, n]) => s + n * priceOf(k), 0) - cost, price = Math.min(...Object.values(LIVESTOCK).flat().filter((a) => a.kind === kind).map((a) => a.price)); return (price * 6) / v; };
  console.log(`animals pay for themselves in     ${(["hen", "goat", "sheep"] as const).map((k) => `${k} ${pay(k).toFixed(1)}`).join(" · ")} days`);
  for (const k of ["hen", "goat", "sheep"] as const) if (pay(k) > 12) problems.push(`a ${k} takes ${pay(k).toFixed(0)} days to pay for itself`);
}

// ── helpers (helpers.ts): what each brings in a day, less the wage, against your own late day ──
{
  const flat = { heightAt: () => 0, waterY: -9 } as unknown as Scene, R = { x0: 0, z0: 0, x1: 8, z1: 6 };
  const farm = new Garden(flat, R); for (let i = 1; i < 5; i++) farm.addPlot({ x0: i * 20, z0: 0, x1: i * 20 + 8, z1: 6 }, i, i === 4 ? ["Wheat", "Wheat", "Wheat"] : undefined);
  farm.plants.forEach((p, i) => { p.crop = (["Strawberries", "Pumpkin", "Cabbage", "Watermelon", "Tomato"] as const)[i % 5]!; p.g = 0.02; }); // (what a late farmer has in them)
  const store: Record<string, number> = {}, picked: Record<string, number> = {}; let clock = 0, budget = 0, fish = 0;
  const G = farm as unknown as { grow(dt: number, now: number): void };
  for (let day = 0; day < YEAR; day++) {
    sky.season = seasonAt(day, 12);
    // (you see to what is planted: some seed of what sells best in each season, left in the stores)
    if (day % DAYS === 0) for (const c of inBeds(sky.season)) store[c.seed] = (store[c.seed] ?? 0) + 40;
    for (let s = 0; s < 1440; s += 30) {
      const hour = 6 + s / 75; clock += 30; G.grow(30, clock); if (atWork(hour)) budget += 30;
      for (let c; budget > 0 && (c = chore(farm, clock, sky.season, store, 99)); budget -= CHORE[c.what]) for (const [k, n] of Object.entries(finish(c, farm, clock, rnd))) { store[k] = (store[k] ?? 0) + n; if (n > 0 && priceOf(k)) picked[k] = (picked[k] ?? 0) + n; }
      if (budget > 0) budget = 0;
    }
    for (const [k, n] of Object.entries(nightsFish({ season: seasonAt(day, 5), hour: 5, weather: SKIES[day % SKIES.length]! }, rnd))) fish += n * priceOf(k);
  }
  const t = new Trade(), route = bestRoute(t, 0, () => 3); let made = 0;
  for (let day = 0; day < YEAR; day++) { const v = voyage(t, route, day, () => 3); made += v.made; for (const l of v.legs) for (const [k, n] of Object.entries(l.items)) t.sold(l.to, k, n, day + 0.7); }
  const own: Record<HelperId, number> = { farmhand: late.farmer, deckhand: late.fisherman, captain: late.trader }, brings: Record<HelperId, number> = { farmhand: Object.entries(picked).reduce((a, [k, n]) => a + n * priceOf(k), 0) / YEAR, deckhand: fish / YEAR, captain: made / YEAR };
  for (const id of HELPER_IDS) {
    const net = brings[id] - HELPERS[id].wage, fee = DEEDS.find((d) => d.id === id)!.price;
    console.log(`${id.padEnd(9)} brings ${Math.round(brings[id])} a day for ${HELPERS[id].wage}: ${Math.round((net / own[id]) * 100)}% of your own late day; pays the fee of ${fee} back in ${(fee / net).toFixed(1)} days`);
    if (net < 0.06 * own[id]) problems.push(`the ${id} is hardly worth hiring (${Math.round(net)} a day)`);
    if (net > 0.3 * own[id]) problems.push(`the ${id} earns too much without you (${Math.round(net)} a day)`);
  }
  console.log(`  the farmhand picks ${Object.entries(picked).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${(n / YEAR).toFixed(0)} ${k}`).join(", ")} a day`);
  console.log(`  the captain's best route: ${route.join(" and ")}`);
  const h = new Helpers(); h.hire("deckhand", 0); // (no money: he stays at home, and is owed nothing)
  const w = h.dawns(3, 0, { hired: (id) => id === "deckhand", sea: () => ({ season: 1, hour: 5, weather: "clear" }), round: () => ({ made: 0, legs: [] }) });
  if (w.length !== 1 || w[0]!.paid || !h.resting("deckhand")) problems.push("a deckhand who can't be paid goes on working");
  const c = new Helpers(); c.hire("captain", 0); // (she has no wage: her rounds count all the same)
  if (c.dawns(3, 0, { hired: (id) => id === "captain", sea: () => ({ season: 1, hour: 5, weather: "clear" }), round: () => ({ made: 50, legs: [] }) }).reduce((n, x) => n + x.round!.made, 0) !== 150) problems.push("a captain's rounds are not all paid");
}

// ── great orders (orders.ts) ──
{
  const over: number[] = [], raw = (k: string, n: number, out: Record<string, number> = {}) => { const r = RECIPES.find((x) => x.out === k); if (!r) out[k] = (out[k] ?? 0) + n; else for (const [i, m] of Object.entries(r.needs)) raw(i, (m * n) / r.n, out); return out; };
  console.log("great orders at their biggest (2 days' trade in coins for all three together, to compare: " + Math.round(((late.trader + late.farmer + late.fisherman) / 3) * 2) + ")");
  for (const g of GREAT) {
    if (PATHS.some((p) => g.wants.filter((x) => x.path === p).length !== 1) || Math.abs(g.wants.reduce((a, x) => a + x.share, 0) - 1) > 0.001) problems.push(`${g.name} doesn't take all three loops`);
    for (const x of g.wants) {
      if (!priceOf(x.item)) problems.push(`${x.item} in ${g.name} has no price`);
      if (sellsHere(g.isle, x.item)) problems.push(`${g.name} asks ${g.isle} for its own ${x.item}`);
      if (x.path === "trader" && !TRADING.some((i) => i !== g.isle && sellsHere(i, x.item))) problems.push(`no stall sells ${x.item} for ${g.name}`);
      const from = Object.keys(raw(x.item, 1)), sea = from.some((k) => SPECIES.some((s) => s.item === k)), grown = from.some((k) => CROPS.some((c) => c.crop === k) || k === "Egg");
      if ((x.path === "fisher" && !sea) || (x.path === "farmer" && (!grown || sea))) problems.push(`${x.item} in ${g.name} is not ${x.path}'s work`);
    }
    if (!itemOf(g.gift) || !decorModel(g.gift).length) problems.push(`${g.name} has no gift`);
    if (g.fest && FESTS.find((f) => f.id === g.fest)?.isle !== g.isle) problems.push(`${g.name} is on the wrong island`);
    let seen = 0; for (let day = 0; day < YEAR; day++) for (const o of greatAt(g.isle, { day, hour: 12 }, 0)) if (o.id === g.id) { seen++; if (o.by.day - day > DAYS_FOR || o.by.day < day) problems.push(`${g.name} has the wrong day`); }
    if (seen < 3) problems.push(`${g.name} is asked for on only ${seen} days a year`);
    for (let day = 0; day < YEAR; day++) SIZES.forEach((_, size) => {
      const o = draw(g, day, { day: day + 3, hour: 20 }, size), m = market(g.isle, day, 12), stall = new Trade().cargo(g.isle, m, o.lines.map((l) => ({ items: { [l.item]: l.n } })), day);
      over.push(o.pay / stall); if (o.pay < 0.9 * stall) problems.push(`${g.name} pays much less than the stall on day ${day}`); // (a shortage on the one day may beat it)
    });
    const o = draw(g, 0, { day: 3, hour: 20 }, SIZES.length - 1);
    console.log(`  ${g.name.padEnd(26)} ${String(o.pay).padStart(5)} for ${o.lines.map((l) => `${l.n} ${l.item}`).join(", ")}`);
  }
  const avg = over.reduce((a, b) => a + b, 0) / over.length;
  console.log(`a great order pays ${avg.toFixed(2)}x what the same goods fetch by the crate (${Math.min(...over).toFixed(2)} to ${Math.max(...over).toFixed(2)})`);
  if (avg < 1.15 || avg > 2) problems.push(`great orders pay ${avg.toFixed(2)}x the stall`);
  // taken on, brought bit by bit, finished; and one that runs out of time
  const derby = Array.from({ length: YEAR }, (_, i) => i).find((i) => festOn(i)?.id === "derby")!, G = new GreatOrders(), at = { day: derby, hour: 9 }, a = G.offers("skerry", at, 1); if (a.length !== 2) problems.push(`Gull Skerry asks for ${a.length} great orders the day of the Derby`);
  const d = a.find((o) => o.id === "derby")!; G.take(d, derby); if (G.offers("skerry", at, 1).some((o) => o.id === "derby")) problems.push("a great order can be taken twice");
  let all = false; for (const l of d.lines) { if (all) problems.push("a great order is over too soon"); G.bring(d, l, 3); all = G.bring(d, l, 999); if (l.got !== l.n) problems.push("a great order takes too much"); }
  if (!all || !G.finish(d) || G.active.length || laden.fest !== "derby" || laden.day !== derby) problems.push("a great order can't be finished");
  const l2 = a.find((o) => o.id === "light")!; G.take(l2, derby); G.bring(l2, l2.lines[0]!, 2); const w = G.late({ day: derby + 6, hour: 1 }); if (w.length !== 1 || w[0]!.pay !== 2 * priceOf(l2.lines[0]!.item) || G.active.length || OVER <= 1) problems.push("a late great order isn't settled");
}

// ── the trader's network (network.ts) ──
{
  const seen: string[] = [], over: number[] = [];
  for (const isle of TRADING) {
    if (!DEEDS.some((d) => d.id === depotId(isle) && d.isle === isle)) problems.push(`${isle} has no warehouse for sale`);
    for (const k of REGULAR[isle] ?? []) { if (sellsHere(isle, k)) problems.push(`${isle} wants a contract for ${k}, which its own stall sells`); if (!priceOf(k)) problems.push(`${k} in a contract has no price`); }
    if (contractsAt(isle, 5, 0).length) problems.push(`${isle} offers contracts to a stranger`);
    for (let day = 0; day < YEAR; day++) for (const tier of [1, 2, 3]) {
      const l = contractsAt(isle, day, tier); if (l.length !== 2 || l[0]!.item === l[1]!.item) problems.push(`${isle} offers ${l.length} contracts on day ${day}`);
      for (const c of l) { const m = new Trade().cargo(isle, market(isle, day, 12), Array(c.n / CRATE_FILL).fill({ items: { [c.item]: CRATE_FILL } }), day); over.push(c.pay / m); }
    }
  }
  for (const isle of TRADING) for (let day = 0; day < 40; day++) for (const c of contractsAt(isle, day, 3)) seen.push(`${isle}:${c.item}`); // (forty days, for the whole list to come round)
  const avg = over.reduce((a, b) => a + b, 0) / over.length;
  console.log(`a contract pays ${avg.toFixed(2)}x what the stall would, before the bonus for keeping it (${Math.min(...over).toFixed(2)} to ${Math.max(...over).toFixed(2)})`);
  if (avg < 1 || avg > 1.8) problems.push(`contracts pay ${avg.toFixed(2)}x the stall`);
  for (const isle of TRADING) for (const k of REGULAR[isle]!) if (!seen.includes(`${isle}:${k}`)) problems.push(`${isle} never asks for ${k}`);
  // a warehouse with enough in it keeps a contract by itself; without, it is off after two
  const net = new Network(), c = contractsAt("skerry", 10, 2)[0]!, run = (days: number, own: boolean) => { const w = []; for (let d = 10; d <= 10 + days; d++) for (const hour of [6, 19.9, 20.1]) w.push(...net.settle({ day: d, hour }, () => own)); return w; };
  net.sign(c); net.move("skerry", c.item, c.n * (RUNS - 1)); net.keep(60);
  const w = run(20, true), sent = w.filter((x) => x.pay > 0);
  if (sent.length !== RUNS - 1 || sent[0]!.pay !== c.pay || sent[RUNS - 2]!.pay !== payOf({ ...c, kept: RUNS - 2 }) || net.contracts.length || w[w.length - 1]!.what !== "lost" || net.count("skerry")) problems.push(`a contract kept from the warehouse goes wrong: ${w.map((x) => x.what).join()}`);
  net.sign(c); if (run(20, false).map((x) => x.what).join() !== "missed,lost") problems.push("an empty-handed contract doesn't end after two misses");
}

// ── what is running (running.ts) ──
for (const s of SPECIES) if (!LIKES[s.name]) problems.push(`${s.name} has no season`);
console.log("a day's casts, in coins each      hand   cane  brass   deep");
{
  const worthAt = (tier: number, depth: number, sea: Sea) => { let v = 0; for (let i = 0; i < 1500; i++) { const { s, cm } = bite(depth, RODS[tier]!, rnd, (x) => mood(x, sea)); v += (seaValue(s) / (s.n ?? 1)) * landed(s, cm); } return v / 1500; };
  const DEPTHS = [1.5, 3.5, 9, 25], year: number[][] = [];
  SEASON_NAMES.forEach((name, i) => {
    const row = DEPTHS.map((d, tier) => { let v = 0, n = 0; for (const hour of [6, 12, 18, 23]) for (const weather of ["clear", "rain"] as WeatherId[]) { v += worthAt(tier, d, { season: i, hour, weather }); n++; } return v / n; });
    year.push(row); console.log(`  ${name.padEnd(28)} ${row.map((v) => v.toFixed(1).padStart(6)).join(" ")}`);
  });
  RODS.forEach((r, t) => { const v = year.map((y) => y[t]!); if (Math.max(...v) > 2 * Math.min(...v)) problems.push(`the ${r.name.toLowerCase()} earns over twice as much in one season as in another`); });
  for (let season = 0; season < 4; season++) for (let hour = 0; hour < 24; hour++) for (const weather of Object.keys(WEATHER) as WeatherId[]) {
    const sea = { season, hour, weather }; if (!running(sea, 1).length) problems.push(`nothing runs for a cane rod in ${SEASON_NAMES[season]} at ${hour}:00 in ${weather}`);
  }
}

// ── the ranks (ranks.ts) and the upgrades that wait for them (progress.ts) ──
console.log("days of work to each rank, one path alone");
(["trader", "fisher", "farmer"] as Path[]).forEach((p, i) => {
  // (the early way of earning up to the second rank, the middle one to the fourth, then the late one)
  let days = 0; const at = RANK_AT.slice(1).map((need, l) => (days += (need - RANK_AT[l]!) / rate[(l < 2 ? 0 : l < 4 ? 3 : 6) + i]!));
  console.log(`  ${p.padEnd(8)} ${at.map((d, l) => `${RANKS[p].names[l + 1]} ${d.toFixed(1)}`).join(" · ")}`);
  if (at[0]! > 1.5) problems.push(`the first ${p} rank takes ${at[0]!.toFixed(1)} days`);
  if (at[TOP - 1]! > 45 || at[TOP - 1]! < 8) problems.push(`the top ${p} rank takes ${at[TOP - 1]!.toFixed(1)} days`);
});
{
  const all = (lvl: number) => ({ fisher: lvl, farmer: lvl, trader: lvl });
  const bare = (): Holdings => ({ deeds: new Set(), ship: null, crew: 0, coins: 0, clothes: new Set(), rod: 0, tools: new Set(), ranks: all(0), lean: "fisher" });
  const buy = (h: Holdings, id: string) => { const s = STEPS_ALL.find((x) => x.id === id)!; if (s.kind === "deed") h.deeds.add(id); else if (s.kind === "tool") h.tools!.add(id); else if (s.kind === "clothes") h.clothes.add(id); else if (s.kind === "rod") h.rod = RODS.findIndex((r) => r.id === id); else if (s.kind === "boat") { const c = classOf(id)!, was = tradedFor(c, ships(h))?.id; if (h.ship && h.ship !== was) h.laid = h.ship; h.ship = id; } else h.crew = 2; };
  for (const lean of PATHS) { // everything can be bought, whichever path you lean to, as the ranks come in one at a time
    const h = bare(); h.lean = lean;
    for (let l = 0; l <= TOP; l++) { h.ranks = all(l); for (let s = nextStep(h), n = 0; s; s = nextStep(h)) { buy(h, s.id); if (++n > 99) break; } }
    const left = STEPS_ALL.filter((s) => !(s.kind === "deed" ? h.deeds.has(s.id) : s.kind === "tool" ? h.tools!.has(s.id) : true));
    if (left.length || !ships(h).includes("merchant") || !ships(h).includes("lugger") || h.crew < 2 || h.rod !== RODS.length - 1) problems.push(`leaning to ${lean}, some upgrades can never be bought: ${left.map((s) => s.name).join(", ")}`);
  }
  const old = bare(); buy(old, "dock2"); buy(old, "cog"); old.ranks = ranksOwed(old); // (a save from before the ranks: what comes next stays open)
  if (rankShort("cog", old.ranks) || rankShort("dock3", old.ranks)) problems.push("an old save with a cog can't buy the next dock");
  if (new Set(STEPS_ALL.map((s) => s.id)).size !== STEPS_ALL.length) problems.push("an upgrade is on two paths");
  for (const c of CHAPTERS) for (const s of c.steps) if (s.rank && (c.id === "start" || c.id === "home" || s.rank > TOP)) problems.push(`${s.name} waits for a rank nobody can have`);
  if (levelAt(RANK_AT[TOP]!) !== TOP) problems.push("the top rank can't be reached");
  // a trader's discount never makes a crate worth selling straight back
  for (let day = 0; day < YEAR; day++) for (const isle of TRADING) for (const k of GOODS[isle] ?? [])
    if (new Trade().cargo(isle, market(isle, day, 12, 1 + REP[REP.length - 1]!.add), [{ items: { [k]: CRATE_FILL } }], day) >= crateCost(isle, k, day, 12, PERK.crateCost(TOP))) problems.push(`a top trader can sell ${k} straight back to ${isle}`);
}
if (stockOf("Wine", 3) < CRATE_FILL * 3) problems.push("a friend of the island can't fill a hold");
if (mulNow("vinara", "Wine", 0, 12) >= 1) problems.push("wine isn't cheap where it's made");

if (problems.length) { for (const p of new Set(problems)) console.log(`FAIL ${p}`); process.exitCode = 1; }
else console.log("PASS: every island has something to carry, and no loop leaves another far behind");
