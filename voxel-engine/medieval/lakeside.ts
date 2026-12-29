/**
 * What there is to do in Lakeby: its trades, the well, the tower, the gardens and hay, the notice board and the
 * handcarts. It is only lists: another town is another file like this one, over the same places, trades, work and carts
 * (game/places.ts, game/errands.ts, game/cart.ts).
 */
import { feastStops, feastWork } from "./feasts";
import { priceOf } from "../game/economy";
import { label } from "../game/cook";
import { YARD } from "../game/yard";
import { ARROW } from "../game/kit";
import { armsRows } from "../game/arms";
import { BENCH, makeRows, type Bench } from "../game/making";
import { Drill } from "../game/drill";
import { Mount } from "../game/mount";
import { Cart } from "../game/cart";
import { Errands, type Far, type Stop } from "../game/errands";
import { Places, onceADay, spot, tradePlace, type Place, type PlaceCtx, type Row, type Trade } from "../game/places";
import type { Extra } from "../game/layout";
import type { Spot } from "../game/kitchen";
import { Wagon, type Ground, type WagonClass } from "../game/wagon";
import { farmCart, farmWagon, handcart, loneWheel, wagonPole } from "./kit";
import { BIT, cartHorse, saddleHorse } from "./horse";
import { BOARD, RACK, CARTS, FAR, HALL, HAY, HOUSES, JETTY, PATHS, PEDLAR, STABLES, STALLS, STALL_YAW, STRIPS, TILTS, TOWER, VEG, WELL, houseOf, inHouse } from "./town";
import { served } from "./dishes";
import { REALM, WAGON } from "./terms";
import { ORDERS, bedPlace, boardPlace, gardenPick, haySearch, stablePlace, wellPlace, type Teams } from "./town-life";
import { inStreets } from "./towns";
import { LANDS, landings, millfordPost, saltmouthPost } from "./loads";
import { bargePlace } from "./quays";
import { PERK } from "../game/ranks";
import { OnShow, type Shown } from "../game/shown";
import { Lamps } from "../game/lamps";
import { hallGoods, houseThings, jettyFish, leftGreens, ploughIn, stallGoods, stooks, tapFor, towerThings, trough, type Trades } from "./shown";
import { hearthAt, innBeds, millAt, ovenAt } from "./rooms";

type H = (x: number, z: number) => number;
const ID = "lakeside", FLOOR = 0.2, WALL = 0.41;
const piece = (id: string, n = 2) => { const y = YARD.find((e) => e.id === id); return y ? [{ item: y.item, n, price: y.price }] : []; };

// ── the trades ──
/** arrows are sold by the sheaf */
const SHEAF = 6;
/** a craftsman lets you use his bench: what can be made there (game/making.ts) */
const atBench = (c: PlaceCtx, at: Bench, sub: string): Row => ({ icon: BENCH[at].icon, name: `Make things at ${BENCH[at].name.toLowerCase()}`, sub, btn: "Make", ok: true, go: () => c.panel(`${BENCH[at].icon} ${BENCH[at].name}`, () => makeRows(c, at)) });
const smith: Trade = {
  id: "smith", name: "Smithy", icon: "⚒️", who: "Godfrey", hours: [7, 19],
  buys: [{ item: "Wood", n: 14, price: 1.5 }, { item: "Iron", n: 4, price: 16 }], sells: [...piece("lamp"), ...piece("birdbath", 1)],
  more: (c) => [
    atBench(c, "forge", "Smelt iron ore with wood"), atBench(c, "anvil", "Weapons, armor and arrows from your own iron"),
    { icon: "🛠️", name: "Mend weapons", sub: "As good as new, for coins. Or learn to do it yourself", btn: "Look", ok: true, go: () => c.panel("🛠️ Godfrey mends", () => c.mends?.("Godfrey") ?? []) },
    { icon: "⚔️", name: "Weapons", sub: "Swords, spears, axes, maces and bows", btn: "Look", ok: true, go: () => c.panel("⚔️ Godfrey's weapons", () => armsRows(c, "weapons")) },
    { icon: "🛡️", name: "Armor and shields", sub: "Worn as soon as you buy it. A bite hurts less", btn: "Look", ok: true, go: () => c.panel("🛡️ Godfrey's armor", () => armsRows(c, "armor")) },
    { icon: c.icon(ARROW), name: `${SHEAF} arrows`, sub: `Good iron heads · you have ${Math.floor(c.bag[ARROW] ?? 0)}`, btn: "Buy 6", ok: c.coins() >= 6, go: () => { if (c.pay(6)) c.give(ARROW, SHEAF); } },
    { icon: c.icon(ARROW), name: `${SHEAF} arrows for wood`, sub: `Bring the shafts: 3 wood · you have ${Math.floor(c.bag.Wood ?? 0)}`, btn: "Swap", ok: (c.bag.Wood ?? 0) >= 3, go: () => { if (c.take("Wood", 3)) c.give(ARROW, SHEAF); } },
  ],
  chore: { icon: "🔥", name: "Work the bellows", sub: "The iron won't heat itself", pay: 8, hunger: 10, done: "🔥 The forge roars. +8 🪙" },
};
const baker: Trade = {
  id: "baker", name: "Bakery", icon: "🍞", who: "Mabel", hours: [5, 18],
  buys: [{ item: "Flour", n: 8, price: 5 }, { item: "Egg", n: 6, price: 4 }, { item: "Pumpkin", n: 2, price: 5 }],
  sells: [{ item: "Bread", n: 6 }, { item: "Flour", n: 6 }],
  chore: { icon: "👐", name: "Knead the dough", sub: "Forty loaves before noon", item: "Bread", hunger: 8, done: "🍞 A warm loaf for your trouble" },
};
const weaver: Trade = {
  id: "weaver", name: "Weaver", icon: "🧶", who: "Rosamund", hours: [7, 19],
  buys: [{ item: "Wool", n: 8, price: 10 }, { item: "Hide", n: 4, price: 13 }, { item: "Down", n: 12, price: 2.5 }],
  chore: { icon: "🧺", name: "Card the wool", sub: "Comb it till it lies one way", pay: 7, hunger: 6, done: "🧶 Soft as a cloud. +7 🪙" },
};
const carpenter: Trade = {
  id: "carpenter", name: "Carpenter", icon: "🪚", who: "Piers", hours: [7, 19],
  buys: [{ item: "Wood", n: 20, price: 1.4 }, { item: "Stone", n: 12, price: 3.4 }], sells: [...piece("bench"), ...piece("picnic", 1), ...piece("planter", 3), ...piece("picket", 12), ...piece("scarecrow", 1)],
  more: (c) => [atBench(c, "wood", "Planks, chests, crates, bows and shields")],
  chore: { icon: "🪵", name: "Saw planks", sub: "Take the other end of the saw", pay: 9, hunger: 12, done: "🪵 A neat stack of boards. +9 🪙" },
};
const herbs: Trade = {
  id: "herbs", name: "Herb house", icon: "🌿", who: "Hilda", hours: [6, 20],
  buys: [{ item: "Flowers", n: 12, price: 1 }, { item: "Basil", n: 8, price: 1.5 }, { item: "Moss", n: 12, price: 1.4 }, { item: "Bane herbs", n: 8, price: 2.8 }, { item: "Baldr's brow", n: 4, price: 13 }, { item: "Angelica", n: 2, price: 10 }],
  sells: [{ item: "Dried herbs", n: 4 }, ...piece("lavender", 4), ...piece("rose")],
  more: (c, m) => {
    const o = onceADay(c, m, "tonic");
    return [{ icon: "🍵", name: "A cup of Hilda's tonic", sub: o.ready ? "You'll get hungry slower for eight hours" : "One a day is plenty", btn: o.ready ? "Drink 5" : "", ok: c.coins() >= 5, go: () => { if (c.pay(5)) { o.done(); c.rest(8); c.say("🍵 Bitter! But you feel wonderful", 2.2); } } }];
  },
};
const greens: Trade = {
  id: "greens", name: "Greengrocer", icon: "🥬", who: "Joan's stall", hours: [7, 18],
  buys: [{ item: "Tomato", n: 12, price: 1.3 }, { item: "Onion", n: 12, price: 1.3 }, { item: "Cabbage", n: 4, price: 2.5 }, { item: "Apple", n: 8, price: 3.6 }],
  sells: [{ item: "Cabbage", n: 6 }, { item: "Lettuce", n: 6 }, { item: "Pumpkin", n: 3 }, { item: "Onion", n: 10 }, { item: "Tomato", n: 10 }],
};
/** the pedlar's wagon holds three things from far away, and others tomorrow */
const PACK = ["Olive oil", "Goat's cheese", "Salt", "Peach", "Grapes", "Dried fish", "Blueberries"];
const pedlar: Trade = {
  id: "pedlar", name: "Pedlar", icon: "🎒", who: "Tybalt", hours: [7, 20],
  buys: [{ item: "Dried fish", n: 4, price: 22 }, { item: "Jar of sardines", n: 4, price: 34 }],
  more: (c, m) => {
    const d = Math.floor(c.clock().day);
    return [0, 1, 2].map((k): Row => {
      const item = PACK[(d * 3 + k) % PACK.length]!, cost = Math.ceil(priceOf(item) * 1.6), o = onceADay(c, m, `pack${k}`);
      return { icon: c.icon(item), name: label(item), sub: o.ready ? "Today only, from a long way off" : "Sold: something else tomorrow", btn: o.ready ? `Buy ${cost}` : "", ok: c.coins() >= cost, go: () => { if (c.pay(cost)) { o.done(); c.give(item, 1); } } };
    });
  },
};
/** the inn's board: eaten at the table, so it isn't for the bag */
const DISHES = [{ icon: "🍲", name: "A bowl of fish stew", fills: 65, cost: 13 }, { icon: "🧀", name: "Bread and cheese", fills: 32, cost: 7 }, { icon: "🍎", name: "A baked apple", fills: 12, cost: 3 }];
const RUMOURS = [
  "“Pike go for the bait at dawn in autumn, down in the deep water.”", "“The smith never has wood enough. Nor does Piers.”", "“Winifred at the Black Swan in Millwath owes me for a barrel. Tell her Edric hasn't forgotten.”",
  "“Do a few turns off the notice board and folk pay you better.”", "“Hilda's tonic tastes of ditch water, but it keeps you going all day.”", "“A handcart takes six crates. Two hands take one.”", "“There's good money in cartloads, if you've a horse. See the notice board.”",
  "“A cart full of crates does better at market than a full bag. Always has.”", "“The monk by the market pays half as much again. Holy orders, but he knows what he wants.”", "“Hens are easy. It's goats that eat your washing.”",
];
const inn: Trade = {
  id: "inn", name: "Inn", icon: "🍺", who: "Edric", hours: [0, 24],
  buys: [{ item: "Fish", n: 6, price: 6 }, { item: "Wild meat", n: 6, price: 9 }, { item: "Milk", n: 3, price: 5 }, { item: "Cabbage", n: 3, price: 2.6 }, { item: "Mushrooms", n: 12, price: 4 }, { item: "Cloudberries", n: 8, price: 8 }],
  chore: { icon: "🧽", name: "Wash the tankards", sub: "There's always more", pay: 6, hunger: 5, done: "🧽 They nearly shine. +6 🪙" },
  more: (c) => [
    ...served(c, DISHES),
    { icon: "👂", name: "What's the talk?", sub: RUMOURS[(Math.floor(c.clock().day) * 5 + Math.floor(c.clock().hour / 4)) % RUMOURS.length]!, btn: "", ok: false, go: () => {} },
    { icon: "🛏️", name: "A room for the night", sub: `Up the stairs: lie down on a bed, and it's ${BED} 🪙 for the night`, btn: "", ok: false, go: () => {} },
  ],
};
const BED = 8;

// ── carts and wagons ── (the first is yours; the others are sold at the stables)
/** rows of two across the bed, front to back, and on top of the first ones */
const stow = (y: number, x: number, zs: number[], top: number) => { const low = zs.flatMap((z) => [-x, x].map((q) => ({ at: [q, y, z] as const }))); return [...low, ...low.slice(0, top).map((s, on) => ({ ...s, on }))]; };
export const WAGONS: WagonClass[] = [
  { id: "cart", name: "Cart", icon: "🐴", blurb: "One axle and one horse: quick, and it turns in the width of a street", price: 0,
    slots: stow(0.79, 0.32, [-0.7, -0.12], 4), base: 0, ahead: 2.35, team: [{ x: 0, coat: 0 }], half: 0.86, back: 1.05, front: 1.2,
    seat: { y: 1.24, foot: 0.8, z: 0.72 }, wheels: [{ z: 0, r: 0.6, x: 0.8 }], pace: [1.8, 5.6, 7.6, 10.8], body: farmCart, wheel: loneWheel },
  { id: "wagon", name: "Farm wagon", icon: "🐎", blurb: "Four wheels and a pair of horses", price: WAGON,
    slots: stow(0.89, 0.32, [-0.42, 0.14, 0.7, 1.26, 1.82], 6), base: 2.3, ahead: 1.95, team: [{ x: -0.46, coat: 1 }, { x: 0.46, coat: 1 }], half: 0.98, back: 0.8, front: 3.3,
    seat: { y: 1.52, foot: 0.9, z: 2.6 }, wheels: [{ z: 0, r: 0.58, x: 0.86 }, { z: 0, r: 0.5, x: 0.86, turns: true }], pace: [1.7, 5.2, 7.1, 9.8], body: farmWagon, pole: wagonPole, wheel: loneWheel },
];

/** every trade in the town (check.ts) */
export const TRADES: readonly Trade[] = [smith, baker, weaver, carpenter, herbs, greens, pedlar, inn];
export { PACK };

/** what each trade is short of now and then (the notice board) */
const WANTS: Partial<Record<string, Stop["wants"]>> = {
  smithy: [{ item: "Wood", n: 10, pay: 22 }], carpenter: [{ item: "Wood", n: 12, pay: 26 }], weaver: [{ item: "Wool", n: 4, pay: 48 }, { item: "Hide", n: 2, pay: 34 }],
  bakery: [{ item: "Flour", n: 4, pay: 26 }, { item: "Egg", n: 5, pay: 25 }], inn: [{ item: "Fish", n: 5, pay: 38 }, { item: "Wild meat", n: 4, pay: 46 }, { item: "Bread", n: 2, pay: 30 }],
  herbs: [{ item: "Flowers", n: 8, pay: 14 }, { item: "Basil", n: 5, pay: 12 }],
};

export function lakeside(h: H) {
  const at = (room: Parameters<typeof houseOf>[0]) => houseOf(room);
  /** in the ground floor of a house */
  const inside = (o: (typeof HOUSES)[number]): Place["near"] => {
    const y = h(o.x, o.z) + FLOOR;
    return (px, py, pz) => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = px - o.x, dz = pz - o.z; return Math.abs(dx * c - dz * s) < o.hx - WALL && Math.abs(dx * s + dz * c) < o.hz - WALL && Math.abs(py - y) < 1.2; };
  };
  const stops: Stop[] = HOUSES.map((o) => { const [x, z] = inHouse(o, 0, o.hz + (o.roof === "turf" ? 2.3 : 1.2)); return { id: `${ID}/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: o.who, what: o.what, x, y: h(x, z), z, wants: WANTS[o.room], hauls: o.room === "bakery" || o.room === "inn" }; });
  cartHorse(); saddleHorse();
  const ground: Ground = { heightAt: h, waterY: 0, roads: PATHS, town: inStreets, bit: BIT };
  const home = STABLES[0]!, mount = new Mount(ID, [[4.4, -1.6], [6.4, -2], [4.4, 2], [-5, 1.5], [9, -3]].map(([x, z]) => ({ x: home.x + x!, z: home.z + z!, yaw: Math.PI / 2 })), ground);
  const wagons = WAGONS.map((k, i) => new Wagon(ID, k, STABLES[0]!.stand[i]!, ground)), teams: Teams = { wagons, mount };
  const far: Far[] = [...FAR.map((f) => ({ ...f, y: h(f.x, f.z), to: f.to.map((t) => `${ID}/${t}`) })), ...LANDS.lakeside.map((f) => ({ ...f, y: h(f.x, f.z) }))];
  const quay = { x: JETTY.x + 2.6, z: JETTY.z - 4 }, carts: Cart[] = [];
  const work = new Errands(ID, [...stops, ...millfordPost(h), ...saltmouthPost(h), ...feastStops(h)], { feasts: feastWork(REALM), name: "Lakeby", also: ORDERS, quay: { ...quay, y: h(quay.x, quay.z) }, far, carts: () => [...carts, ...wagons], loads: (c) => PERK.loads(c.rank?.("trader") ?? 0), haulage: (c) => PERK.haulage(c.rank?.("trader") ?? 0) });
  const name = () => work.name(), stall = (p: readonly [number, number]) => spot(p[0], h(p[0], p[1]), p[1], 2.3);

  const list: Place[] = [
    tradePlace(smith, inside(at("smithy")), "Smithy", name), tradePlace(baker, inside(at("bakery")), "Bakery", name), tradePlace(weaver, inside(at("weaver")), "Weaver", name),
    tradePlace(carpenter, inside(at("carpenter")), "Carpenter", name), tradePlace(herbs, inside(at("herbs")), "Herb house", name), tradePlace(inn, inside(at("inn")), "Order at the inn", name),
    tradePlace(baker, stall(STALLS.bread), "Bread stall", name), tradePlace(greens, stall(STALLS.greens), "Vegetable stall", name), tradePlace(weaver, stall(STALLS.cloth), "Cloth stall", name),
    tradePlace(pedlar, spot(PEDLAR[0], h(PEDLAR[0], PEDLAR[1]), PEDLAR[1], 3), "Pedlar's wagon", name),
    boardPlace("board", "Lakeby notice board", BOARD.x, h(BOARD.x, BOARD.z), BOARD.z + 0.6, work), wellPlace("well", WELL[0], h(WELL[0], WELL[1]), WELL[1]), bargePlace(REALM, landings(h)),
    { id: "net", near: spot(RACK.x, h(RACK.x, RACK.z), RACK.z, 2.2), acts: (c, m) => { const o = onceADay(c, m, "mend"); return o.ready ? [{ id: "net", icon: "🥅", label: "Look through the net", go: () => { o.done(); c.sound("rustle"); if (Math.floor(c.clock().day) % 2) { c.give("Fish", 1); c.say("+1 🐟 Missed by everybody but you", 2); } else { c.paid(4); c.say("🥅 You knot up a hole. “Bless you,” says someone. +4 🪙", 2.2); } } }] : []; } },
  ];

  // the tower: up to the wall walk, and down again
  const ty = h(TOWER.x, TOWER.z), top = ty + 10.05;
  list.push({ id: "tower", near: (x, y, z) => Math.hypot(x - TOWER.x, z - TOWER.z) < 4.4, acts: (c) => (c.me.footY > ty + 8
    ? [{ id: "tower-down", icon: "🪜", label: "Climb down", go: () => c.put(TOWER.x, ty + 0.22, TOWER.z + 1.2, Math.PI) }]
    : [{ id: "tower-up", icon: "🪜", label: "Climb the tower", go: () => { c.put(TOWER.x - 1.4, top, TOWER.z + 1.4, Math.PI); c.sound("knock"); c.say("The whole lake, and the mountains past the woods", 2.6); } }]) });

  // a bed upstairs at the inn
  const io = at("inn"), iy = h(io.x, io.z);
  innBeds(io.hx, io.hz).forEach((b, i) => list.push(bedPlace(`inn-bed-${i}`, b, iy + b.y, io.yaw, (x, z) => inHouse(io, x, z), { cost: BED, hungry: "Too hungry to sleep! Edric has stew downstairs" })));

  // a vegetable a day from each garden, and whatever is lost in the hay
  for (const [, kind, x, z] of VEG) list.push(gardenPick(`veg-${kind}`, kind, { x, z }, h(x, z + 1)));
  HAY.forEach(([x, z], i) => list.push(haySearch(`hay-${i}`, i, x, h(x, z), z)));

  // the stables: send for a cart left behind, or buy a bigger one
  for (const s of STABLES) list.push(stablePlace(`stable-${s.id}`, s.x, h(s.x, s.z), s.z, s.stand, teams));

  // hearths anyone may cook at, and the baker's oven and mill
  const stations: Spot[] = HOUSES.filter((o) => o.room === "home").map((o) => { const p = hearthAt(o.hx), [x, z] = inHouse(o, p.x, p.z); return { at: "pot" as const, x, y: h(o.x, o.z) + FLOOR, z, yaw: o.yaw }; });
  const bo = at("bakery"), by = h(bo.x, bo.z) + FLOOR, op = ovenAt(bo.hx), mp = millAt(bo.hx, bo.hz), [ox, oz] = inHouse(bo, op.x, op.z), [mx, mz] = inHouse(bo, mp.x, mp.z);
  stations.push({ at: "oven", x: ox, y: by, z: oz, yaw: bo.yaw + Math.PI / 2 }, { at: "quern", x: mx, y: by, z: mz, yaw: bo.yaw });


  // what is on display (shown.ts): the goods, the tools, the chests and the fields
  const places = new Places(ID, list), T: Trades = { smith, baker, weaver, carpenter, herbs, greens, inn, marks: (t) => places.of(`trade:${t.id}`) };
  const on = (x: number, z: number, yaw = 0) => ({ x, y: h(x, z), z, yaw });
  const stand = (id: string, c: PlaceCtx) => { const p = list.find((l) => l.id === id); return p?.acts(c, places.of(id))[0]; };
  const shown: Shown[] = [
    ...HOUSES.flatMap((o) => houseThings(o.who.toLowerCase(), o, on(o.x, o.z, o.yaw), T)),
    ...stallGoods("stall-bread", on(...STALLS.bread, STALL_YAW.bread), "bread", T), ...stallGoods("stall-greens", on(...STALLS.greens, STALL_YAW.greens), "cabbage", T), ...stallGoods("stall-cloth", on(...STALLS.cloth, STALL_YAW.cloth), "cloth", T),
    ...hallGoods("hall", on(...HALL), T), ...towerThings("tower", on(TOWER.x, TOWER.z)), ...jettyFish("jetty", { x: JETTY.x, y: 0.62, z: JETTY.z, yaw: 0 }, JETTY.len),
    ...STABLES.map((s) => trough(`trough-${s.id}`, on(s.x, s.z, s.yaw))), ...FAR.map((f) => trough(`trough-${f.id}`, on(f.x - 4, f.z + (f.yaw ? 3.6 : -5)))),
    ...[STRIPS[0]!, STRIPS[3]!].flatMap((s, i) => stooks(`stooks${i}`, s[0], h)), ...leftGreens("greens", STRIPS[2]![0], h), ...[STRIPS[1]!, STRIPS[4]!].map((s, i) => ploughIn(`plough${i}`, s[0], h)),
    tapFor("tap-pedlar", PEDLAR[0], h(...PEDLAR) + 1.4, PEDLAR[1], 1.2, (c) => stand("trade:pedlar", c)), tapFor("tap-well", WELL[0], h(WELL[0], WELL[1]) + 1, WELL[1], 0.8, (c) => stand("well", c)), tapFor("tap-board", BOARD.x, h(BOARD.x, BOARD.z) + 1.4, BOARD.z, 0.7, (c) => stand("board", c)),
    tapFor("tap-net", RACK.x, h(RACK.x, RACK.z) + 1.2, RACK.z, 1.1, (c) => stand("net", c)),
  ], show = new OnShow(ID, shown);

  const model = handcart(false)[0]!.tris;
  return {
    stations, work, teams, ground,
    extras: (): Extra[] => { carts.splice(0, carts.length, ...CARTS.map((k) => new Cart(`${ID}-${k.id}`, model, k, h))); return [work, show, show.mark, ...wagons, mount, new Drill(TILTS, h), ...carts, places, new Lamps()]; },
  };
}
