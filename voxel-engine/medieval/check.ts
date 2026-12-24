/**
 * Lakeside's trade and upgrades checked as data (npm run realm):
 *
 *  - over a whole year, hour by hour, nothing a trade or the pedlar sells can be sold at the market for more than it cost,
 *    loose or by the crate at the top rank, and no regular pays more for a thing than it costs in town
 *  - what the market is short of, what the regulars ask for and what the festivals want can all be had here
 *  - every upgrade can be reached, and everything to be found or bought for the house has a model
 *  - prints what a crate of each thing fetches, best first, and what the regulars pay
 *
 * Exit code 1 when a check fails.
 */
import { TITLE } from "./setting"; // (first, as on the page)
import { REALM } from "./terms";
import { PACK, TRADES } from "./lakeside";
import { FAR, HOUSES } from "./town";
import { lakeside } from "./lakeside";
import { SOLD } from "./shown";
import { GIFTS } from "../game/flock";
import { LIVESTOCK } from "../game/barn";
import { CROPS } from "../game/crops";
import { SPECIES } from "../game/catches";
import { ordersOn } from "../game/customers";
import { FEST_WANTS, ISLE_PRICES, pricesNow, SEASON_WANTS, SHORT_OF, TRADING } from "../game/demand";
import { DECOR, decorModel } from "../game/decor";
import { CRATE_BONUS, CRATE_FILL, lotAt, priceOf, PRESERVED, SHOP, type Market } from "../game/economy";
import { errandsOn, type Stop } from "../game/errands";
import { RECIPES } from "../game/items";
import { DEAR, NAME_MOST, sellPrice } from "../game/places";
import { CHAPTERS, stateOf, STEPS_ALL, type Holdings } from "../game/progress";
import { DEEDS } from "../game/property";
import { PERK, TOP } from "../game/ranks";
import { CLASSES, GEAR, isWeapon, MASTER, SKILLS, tell } from "../game/arms";
import { gearMesh } from "../farm/armory";
import { DAYS } from "../game/seasons";
import { YARD } from "../game/yard";

const problems: string[] = [], YEAR = DAYS * 4;

// ── what can be had here ──
const have = new Set<string>([...CROPS.map((c) => c.crop), ...SPECIES.map((s) => s.item), ...SHOP[REALM]!.map((s) => s.item), ...YARD.flatMap((y) => (y.fruit ? [y.fruit] : [])), ...LIVESTOCK[REALM]!.flatMap((a) => (GIFTS[a.kind] ? [GIFTS[a.kind]!.item] : [])), "Wood", "Flowers", "Wild meat", "Hide", "Compost", "Cloth", "Planks"]);
for (let n = -1; n !== have.size;) { n = have.size; for (const r of RECIPES) if (Object.keys(r.needs).every((k) => have.has(k))) have.add(r.out); }
const need = (who: string, k: string) => { if (k !== "preserved" && !have.has(k)) problems.push(`${who} wants ${k}, which can't be had in the realm`); };
for (const k of SHORT_OF) need("the market", k);
for (const k of Object.keys(ISLE_PRICES[REALM]!)) need("the market", k);
for (const s of Object.values(SEASON_WANTS)) for (const k of Object.keys(s.mul)) need("the season", k);
for (const s of Object.values(FEST_WANTS)) for (const k of Object.keys(s)) need("a festival", k);
for (const t of TRADES) for (const b of t.buys ?? []) need(t.name, b.item);
if (TRADING.join() !== REALM) problems.push(`the market prices are for ${TRADING.join()}, not ${REALM}`);

// ── a year of prices ──
/** what a thing costs to buy in town, at the cheapest */
const cost = new Map<string, number>(), sells = (k: string, p: number) => { if (priceOf(k)) cost.set(k, Math.min(cost.get(k) ?? Infinity, p)); };
for (const t of TRADES) for (const s of t.sells ?? []) sells(s.item, sellPrice(s));
lakeside(() => 1); // (lists what lies on the tables and shelves)
for (const [k, p] of Object.entries(SOLD)) sells(k, p);
for (const t of TRADES) for (const b of t.buys ?? []) if (SOLD[b.item] && b.price * (1 + NAME_MOST) > SOLD[b.item]!) problems.push(`${b.item} off a shelf for ${SOLD[b.item]} can be sold to the ${t.name} for more`);
for (const k of PACK) sells(k, Math.ceil(priceOf(k) * DEAR));
const best = new Map<string, number>(), paid = new Map<string, number>(), bad = new Set<string>();
for (let day = 0; day < YEAR; day++) for (let hour = 0; hour < 24; hour++) {
  const m: Market = { x: 0, z: 0, name: REALM, prices: pricesNow(REALM, day, hour) };
  // (the pedlar's few and the trades' day's worth: too few of a dear thing to fill a crate still go in one)
  for (const [k, c] of cost) if (lotAt(m, k, CRATE_FILL) * CRATE_BONUS * PERK.crateSale(TOP) > c * CRATE_FILL) bad.add(k);
  for (const k of have) if (priceOf(k)) best.set(k, Math.max(best.get(k) ?? 0, lotAt(m, k, CRATE_FILL) * CRATE_BONUS));
  if (hour === 12) for (const o of ordersOn(REALM, day, m)) { need(o.who, o.item); paid.set(`${o.who}: ${o.n} ${o.item}`, o.pay); if (cost.has(o.item) && cost.get(o.item)! * o.n < o.pay) problems.push(`${o.who} pays ${o.pay} for ${o.n} ${o.item}, which cost less in town`); }
}
for (const k of bad) problems.push(`${k} bought in town for ${cost.get(k)} can be sold back at the market for more`);

// ── the notice board ──
const stops: Stop[] = HOUSES.map((o) => ({ id: o.room === "home" ? o.who : o.room, who: o.who, what: o.what, x: 0, y: 0, z: 0, hauls: o.room === "inn" })), far = FAR.map((f) => ({ ...f, y: 0 }));
for (let day = 0; day < YEAR; day++) for (const n of [1, 2]) {
  const l = errandsOn("lakeside", day, stops, far, n), carts = l.filter((e) => e.kind === "cart");
  if (carts.length !== n || new Set(l.map((e) => e.id)).size !== l.length) problems.push(`day ${day}: ${carts.length} cartloads on the board, not ${n}`);
}

// ── the way up ──
const all: Holdings = { deeds: new Set(), ship: null, crew: 0, coins: 1e6, clothes: new Set(), rod: 0, tools: new Set(), ranks: { fisher: TOP, farmer: TOP, trader: TOP }, lean: "farmer" };
for (let k = 0; k < STEPS_ALL.length; k++) for (const s of STEPS_ALL) if (stateOf(s, all) === "open" || stateOf(s, all) === "next") {
  if (s.kind === "deed") all.deeds.add(s.id); else if (s.kind === "tool") all.tools!.add(s.id); else if (s.kind === "clothes") all.clothes.add(s.id); else if (s.kind === "rod") all.rod = (all.rod ?? 0) + 1; else problems.push(`${s.name} is a ${s.kind}: there is nowhere to buy one here`);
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
for (const c of CLASSES) if (!GEAR.some((g) => isWeapon(g) && g.cls === c)) problems.push(`no weapon of the class ${c}`);
for (const [id, k] of Object.entries(SKILLS)) if (k.adds.length !== MASTER + 1) problems.push(`${id} has ${k.adds.length - 1} levels, not ${MASTER}`);

for (const d of DECOR) if (!decorModel(d.id).length) problems.push(`${d.name} has no model`);

console.log(`${TITLE}: a crate of ${CRATE_FILL} at its best, off a cart`);
console.log([...best].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([k, v]) => `  ${k}${PRESERVED.has(k) ? " (keeps)" : ""} ${Math.round(v)}`).join("\n"));
console.log("the regulars pay about:\n" + [...paid].map(([k, v]) => `  ${k} · ${v}`).join("\n"));
console.log("upgrades: " + CHAPTERS.map((c) => `${c.title}: ${c.steps.map((s) => `${s.name} ${s.price}${s.rank ? ` (rank ${s.rank})` : ""}`).join(", ")}`).join("\n          "));
if (problems.length) { console.error("\nPROBLEMS\n" + [...new Set(problems)].map((p) => "  " + p).join("\n")); process.exitCode = 1; } else console.log("\nall good");
