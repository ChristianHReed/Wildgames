/**
 * What there is to do in Millwath (millford.ts is its plan): the brewer, the potter, the chandler, the butcher, the tanner and
 * the miller at their trades, the Black Swan, the guild's book of prices, the church with its pastor and bell, the mill's wheel, the
 * market stalls, and a notice board of its own. The same lists over the same places and trades as Lakeby (lakeside.ts).
 */
import { feastStops, feastWork } from "./feasts";
import { served, type Dish } from "./dishes";
import { mulNow, percent } from "../game/demand";
import { Errands, type Stop } from "../game/errands";
import { priceOf } from "../game/economy";
import { label } from "../game/cook";
import { ISLE_NAME } from "../game/kit";
import { festOn } from "../game/festivals";
import type { Extra } from "../game/layout";
import type { Spot } from "../game/kitchen";
import { Places, onceADay, spot, tradePlace, type Place, type PlaceCtx, type Row, type Trade } from "../game/places";
import { PERK } from "../game/ranks";
import { OnShow, type Shown } from "../game/shown";
import { crateCost, GOODS } from "../game/trade";
import { YARD } from "../game/yard";
import { Folk, LOOKS, islander, type Job } from "../island/chain/folk";
import { hex } from "../farm/farm-scene";
import { customerJobs } from "../game/customers";
import { LANDS, landings, lakesidePost, saltmouthPost } from "./loads";
import { bargePlace } from "./quays";
import { ALTAR, CANDLES, FONT } from "./masonry";
import { PASTOR, pastorTalk } from "./pastor";
import { BELL_AT, BOARD, CHURCH_AT, CROSS, HAY, HOUSES, JETTY, MARKET, O, PASTURE, QUAY, RAIL, REGULARS, STALLS, STANDS, STRIPS, VEG, WELL, WHEAT_AT, houseOf, p } from "./millford";
import { inside, within, type Built } from "./plan";
import { hearthAt, innBeds } from "./rooms";
import { houseThings, jettyFish, leftGreens, ploughIn, stooks, tapFor, trough, type Trades } from "./shown";
import { MILLFORD, REALM, SALTMOUTH } from "./terms";
import { ORDERS, bedPlace, boardPlace, daily, gardenPick, haySearch, stablePlace, wellPlace, type H, type Teams } from "./town-life";
import { clayHeap, put, shopThings, stallThings, type Shops } from "./wares";
import { MILL_FOOT, MillWheel } from "./works";
import { benchOf } from "./workshops";

const ID = MILLFORD, FLOOR = 0.2, BED = 8;
const piece = (id: string, n = 2) => { const y = YARD.find((e) => e.id === id); return y ? [{ item: y.item, n, price: y.price }] : []; };

// ── the trades ──
const brewer: Trade = {
  id: "brewer", name: "Brewhouse", icon: "🍺", who: "Osbert", hours: [6, 20], buys: [{ item: "Wheat", n: 16, price: 1.6 }, { item: "Honey", n: 2, price: 17 }, { item: "Heather", n: 16, price: 1.3 }], sells: [{ item: "Ale", n: 6 }],
  chore: { icon: "🥄", name: "Stir the mash", sub: "Round and round with the big paddle", pay: 8, hunger: 9, done: "🍺 It smells like bread and trouble. +8 🪙" },
};
const potter: Trade = {
  id: "potter", name: "Pottery", icon: "🏺", who: "Ysolt", hours: [7, 19], buys: [{ item: "Clay", n: 8, price: 2 }, { item: "Wood", n: 12, price: 1.5 }], sells: [{ item: "Pottery", n: 4 }, ...piece("planter", 3), ...piece("pithos", 1)],
  chore: { icon: "🔥", name: "Feed the kiln", sub: "It eats wood like a dragon", pay: 9, hunger: 9, done: "🔥 White hot. Ysolt nods, which is a lot, from Ysolt. +9 🪙" },
};
const chandler: Trade = {
  id: "chandler", name: "Chandler", icon: "🕯️", who: "Perkin", hours: [7, 19], buys: [{ item: "Honey", n: 4, price: 18 }], sells: [{ item: "Candles", n: 8 }, ...piece("lamp"), ...piece("skeps", 1)],
  chore: { icon: "🕯️", name: "Dip the wicks", sub: "In, out, wait. In, out, wait", pay: 7, hunger: 5, done: "🕯️ Forty candles, all of them nearly straight. +7 🪙" },
};
const butcher: Trade = {
  id: "butcher", name: "Butcher", icon: "🥩", who: "Drew", hours: [6, 18], buys: [{ item: "Wild meat", n: 8, price: 10 }, { item: "Salt", n: 10, price: 1.3 }], sells: [{ item: "Sausages", n: 6 }, { item: "Ham", n: 2 }],
  chore: { icon: "🔪", name: "Chop the bones", sub: "For the soup. Mind your fingers", pay: 8, hunger: 10, done: "🔪 All ten fingers still there. +8 🪙" },
};
const tanner: Trade = {
  id: "tanner", name: "Tannery", icon: "🟤", who: "Beric", hours: [7, 18], buys: [{ item: "Hide", n: 6, price: 14 }, { item: "Salt", n: 10, price: 1.3 }], sells: [{ item: "Leather", n: 4 }],
  chore: { icon: "🥄", name: "Stir the pit", sub: "Hold your nose with the other hand", pay: 11, hunger: 9, done: "🟤 You'll want a wash. +11 🪙" },
};
const miller: Trade = {
  id: "miller", name: "Watermill", icon: "🌾", who: "Hob", hours: [6, 19], buys: [{ item: "Wheat", n: 24, price: 1.5 }], sells: [{ item: "Flour", n: 12 }],
  chore: { icon: "🌾", name: "Fill the hopper", sub: "Up the steps with a sack, and again", pay: 9, hunger: 11, done: "🌾 The stones take it all. +9 🪙" },
};
/** the guild keeps the book of what each town pays: what to load a wagon with, today */
const guild: Trade = {
  id: "guild", name: "Guildhall", icon: "⚖️", who: "Master Lambert", hours: [8, 18], buys: [{ item: "Cloth", n: 4, price: 36 }, { item: "Dyed cloth", n: 4, price: 54 }],
  chore: { icon: "🧮", name: "Count the tally sticks", sub: "Somebody has to, and it won't be him", pay: 7, hunger: 4, done: "🧮 A hundred and twelve. Or eleven. +7 🪙" },
  more: (c) => {
    const { day, hour } = c.clock(), off = PERK.crateCost(c.rank?.("trader") ?? 0), rows: Row[] = [];
    for (const [from, to] of [[MILLFORD, REALM], [REALM, MILLFORD], [MILLFORD, SALTMOUTH], [SALTMOUTH, MILLFORD]] as const) for (const k of GOODS[from]!) {
      const cost = crateCost(from, k, day, hour, off), pays = Math.round(priceOf(k) * mulNow(to, k, day, hour) * 1.3 * 8);
      rows.push({ icon: c.icon(k), name: `${label(k)}: ${ISLE_NAME[from]} to ${ISLE_NAME[to]}`, sub: `A crate costs ${cost} today and sells for about ${pays} (${percent(pays / cost)})`, btn: "", ok: false, go: () => {} });
    }
    return rows;
  },
};
const MENU: Dish[] = [{ icon: "🥧", name: "Eel pie", fills: 60, cost: 12 }, { icon: "🌭", name: "Sausages and mash", fills: 45, cost: 9 }, { icon: "🥖", name: "Yesterday's bread, toasted", fills: 18, cost: 3 }];
const RUMOURS = [
  "“Bread! If someone brought bread from Lakeby every day they'd be rich by winter.”", "“Ysolt's clay is free if you'll dig it. The bank below the tannery.”", "“Up at the castle the serjeant lends beds to anyone who's done her three good turns.”",
  "“The burners half way to Lakeby always have a load of charcoal wants fetching.”", "“You can shoot at the butts in the castle yard. Nobody minds, so long as it's the butts you hit.”", "“Edric in Lakeby says I owe him for a barrel. I say it leaked.”",
  "“If the mill stops, look to the sluice. Boys.”", "“Jarl Aldermere is a fair man, if you catch him after breakfast.”",
];
const inn: Trade = {
  id: "swan", name: "The Black Swan", icon: "🦢", who: "Winifred", hours: [0, 24], buys: [{ item: "Bread", n: 6, price: 14 }, { item: "Fish", n: 6, price: 7 }, { item: "Crab", n: 4, price: 11 }, { item: "Wild meat", n: 4, price: 9 }],
  chore: { icon: "🧹", name: "Sweep the taproom", sub: "Mostly dogs", pay: 6, hunger: 5, done: "🧹 The dogs are back already. +6 🪙" },
  more: (c) => [
    ...served(c, MENU),
    { icon: "👂", name: "What's the talk?", sub: RUMOURS[(Math.floor(c.clock().day) * 5 + Math.floor(c.clock().hour / 4)) % RUMOURS.length]!, btn: "", ok: false, go: () => {} },
    { icon: "🛏️", name: "A room for the night", sub: `Up the stairs: lie down on a bed, and it's ${BED} 🪙 for the night`, btn: "", ok: false, go: () => {} },
  ],
};
/** every trade in the town (check.ts) */
export const MILLFORD_TRADES: readonly Trade[] = [brewer, potter, chandler, butcher, tanner, miller, guild, inn];
const WANTS: Partial<Record<string, Stop["wants"]>> = {
  brewery: [{ item: "Wheat", n: 16, pay: 40 }, { item: "Honey", n: 2, pay: 44 }], inn: [{ item: "Bread", n: 4, pay: 62 }, { item: "Fish", n: 6, pay: 48 }], potter: [{ item: "Clay", n: 6, pay: 20 }, { item: "Wood", n: 12, pay: 28 }], chandler: [{ item: "Honey", n: 3, pay: 62 }],
  butcher: [{ item: "Wild meat", n: 5, pay: 60 }, { item: "Salt", n: 8, pay: 18 }], tanner: [{ item: "Hide", n: 3, pay: 52 }], guild: [{ item: "Cloth", n: 2, pay: 84 }], mill: [{ item: "Wheat", n: 20, pay: 46 }],
};

/** Easter and Christmas at the church (words from the King James Bible: Matthew 28:6 and Luke 2:11) */
const HOLY: Record<string, { name: string; say: string }> = {
  spring: { name: "Easter", say: "⛪ “He is not here: for he is risen.” Easter Day, and the whole church sings" },
  winter: { name: "Christmas", say: "⛪ “For unto you is born this day in the city of David a Saviour, which is Christ the Lord.” Candles in every window" },
};
export function millford(h: H, teams: Teams) {
  const at = (o: Built) => ({ x: o.x, y: h(o.x, o.z), z: o.z, yaw: o.yaw }), y = (x: number, z: number) => h(x, z), room = (r: Built["room"]) => { const o = houseOf(r); return inside(o, h(o.x, o.z) + FLOOR); };
  const stops: Stop[] = HOUSES.map((o) => { const [x, z] = within(o, 0, o.hz + (o.roof === "turf" ? 2.3 : 1.2)); return { id: `${ID}/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: o.who, what: o.what, x, y: h(x, z), z, wants: WANTS[o.room], hauls: o.room === "brewery" || o.room === "inn" }; });
  const work = new Errands(ID, [...stops, ...lakesidePost(h), ...saltmouthPost(h), ...feastStops(h)], { feasts: feastWork(MILLFORD), name: "Millwath", also: ORDERS, quay: { x: QUAY[0], y: h(...QUAY), z: QUAY[1], what: "at the river landing" }, far: LANDS.millford.map((f) => ({ ...f, y: h(f.x, f.z) })), carts: () => [...teams.wagons], loads: (c) => PERK.loads(c.rank?.("trader") ?? 0), haulage: (c) => PERK.haulage(c.rank?.("trader") ?? 0) });
  const name = () => work.name(), stall = (o: { x: number; z: number }) => spot(o.x, h(o.x, o.z), o.z, 2.3);
  const list: Place[] = [
    tradePlace(brewer, room("brewery"), "Brewhouse", name), tradePlace(potter, room("potter"), "Pottery", name), tradePlace(chandler, room("chandler"), "Chandler", name), tradePlace(butcher, room("butcher"), "Butcher", name),
    tradePlace(tanner, room("tanner"), "Tannery", name), tradePlace(miller, room("mill"), "Watermill", name), tradePlace(guild, room("guild"), "Guildhall", name), tradePlace(inn, room("inn"), "Order at the Black Swan", name),
    tradePlace(brewer, stall(STALLS.ale), "Ale stall", name), tradePlace(potter, stall(STALLS.pots), "Pot stall", name), tradePlace(tanner, stall(STALLS.hides), "Leather stall", name),
    boardPlace("board", "Millwath notice board", BOARD.x, y(BOARD.x, BOARD.z), BOARD.z + 0.6, work), wellPlace("well", WELL[0], y(...WELL), WELL[1]), stablePlace("stable", RAIL.x, y(RAIL.x, RAIL.z), RAIL.z, STANDS, teams), bargePlace(ID, landings(h)),
  ];
  const io = houseOf("inn"), iy = h(io.x, io.z);
  innBeds(io.hx, io.hz).forEach((b, i) => list.push(bedPlace(`inn-bed-${i}`, b, iy + b.y, io.yaw, (x, z) => within(io, x, z), { cost: BED, hungry: "Too hungry to sleep! Winifred has eel pie downstairs" })));
  VEG.forEach(([, kind, x, z]) => { const [a, b] = p(x, z); list.push(gardenPick(`veg-${kind}`, kind, { x: a, z: b }, h(a, b + 1))); });
  HAY.forEach(([x, z], i) => list.push(haySearch(`hay-${i}`, i + 2, x, h(x, z), z)));

  // the church: a candle, a prayer, the font; the bell beside it, and the way up to it
  const cy = h(CHURCH_AT.x, CHURCH_AT.z), nave = (q: { x: number; z: number }) => { const [x, z] = within(CHURCH_AT, q.x, q.z); return { x, z }; }, altar = nave({ x: ALTAR.x, z: ALTAR.z + 1.2 }), font = nave(FONT), lights = nave(CANDLES);
  list.push({ id: "candles", near: spot(lights.x, cy, lights.z, 1.5), acts: (c, m) => { const o = onceADay(c, m, "lit"); return [{ id: "candles", icon: "🕯️", label: o.ready ? "Light a candle" : "Sit with the candles", go: () => {
    if (!o.ready) { c.say("🕯️ Yours is still burning", 1.8); return; }
    if (!(c.bag.Candles && c.take("Candles", 1)) && !c.pay(1)) { c.say("A candle is 1 🪙, in the box", 1.8); return; }
    o.done(); c.rest(3); c.say("🕯️ One small light, and you feel the better for it", 2.6);
  } }]; } });
  list.push(daily("altar", altar.x, cy, altar.z, 1.7, "🙏", "Kneel a while", (c) => { c.rest(3); c.say("🙏 Quiet, and the light through blue glass", 2.6); }));
  list.push({ id: "font", near: spot(font.x, cy, font.z, 1.2), acts: () => [{ id: "font", icon: "💧", label: "Dip your fingers", go: (c) => { c.sound("pour"); c.say("💧 Cold as the river it came from", 1.8); } }] });
  // the two holy days the church keeps, on the days of the spring and winter feasts
  list.push({ id: "service", near: spot(CHURCH_AT.x, cy, CHURCH_AT.z, CHURCH_AT.hz), acts: (c, m) => {
    const holy = c.clock().hour >= 6 ? HOLY[festOn(c.clock().day)?.season ?? ""] : undefined; if (!holy) return [];
    return [{ id: "service", icon: "⛪", label: `Join the ${holy.name} service`, go: () => { const o = onceADay(c, m, "service"); c.sound("bell"); if (o.ready) { o.done(); c.rest(3); } c.say(holy.say, 6); } }];
  } });
  const by = h(BELL_AT.x, BELL_AT.z), belfry = by + 8.02;
  list.push({ id: "bell", near: (x, fy, z) => Math.hypot(x - BELL_AT.x, z - BELL_AT.z) < 2.3 && (Math.abs(fy - by) < 1.6 || Math.abs(fy - belfry) < 1.6), acts: (c) => (c.me.footY > by + 6
    ? [{ id: "bell-down", icon: "🪜", label: "Climb down", go: () => c.put(BELL_AT.x + 0.9, by + 0.22, BELL_AT.z, BELL_AT.yaw) }]
    : [{ id: "bell-ring", icon: "🔔", label: "Ring the bell", go: () => { c.sound("bell"); c.buzz?.(30); c.say(["🔔 It carries all the way to the castle", "🔔 Every dog in Millwath has something to say about it", "🔔 The rope nearly takes you up with it"][Math.floor(c.clock().hour * 7) % 3]!, 2.2); } }, { id: "bell-up", icon: "🪜", label: "Climb to the bell", go: () => { c.put(BELL_AT.x + 0.9, belfry, BELL_AT.z, BELL_AT.yaw); c.sound("knock"); c.say("Roofs, the river, and the castle on its hill", 2.6); } }]) });
  list.push({ id: "cross", near: spot(CROSS[0], y(...CROSS), CROSS[1], 2.9), acts: () => [{ id: "cross", icon: "✝️", label: "Read the cross", last: true, go: (c) => c.say("“Fair weight and open hand. Whoso cheats here, let the river have him.”", 3.6) }] });

  // the mill's wheel, and the sluice that stops it
  const mo = houseOf("mill"), [wx, wz] = within(mo, 0, -mo.hz - 0.85), wheel = new MillWheel({ x: wx, y: MILL_FOOT + 0.35, z: wz, yaw: mo.yaw }), [sx, sz] = within(mo, -mo.hx + 0.6, -mo.hz + 0.75);
  list.push({ id: "sluice", near: spot(sx, MILL_FOOT + FLOOR, sz, 1.6), acts: () => [{ id: "sluice", icon: "🌊", label: wheel.running ? "Close the sluice" : "Open the sluice", go: (c) => { wheel.running = !wheel.running; c.sound("creak"); c.say(wheel.running ? "🌊 The river takes hold of the wheel again" : "🌊 The wheel slows, and stops. Hob looks up", 2.4); } }] });

  const stations: Spot[] = HOUSES.filter((o) => o.room === "home").map((o) => { const q = hearthAt(o.hx), [x, z] = within(o, q.x, q.z); return { at: "pot" as const, x, y: h(o.x, o.z) + FLOOR, z, yaw: o.yaw }; });

  // what is on show
  const places = new Places(ID, list), marks = (t: Trade) => places.of(`trade:${t.id}`), S: Shops = { of: { brewery: brewer, potter, chandler, butcher, tanner, guild, mill: miller, inn }, marks };
  const T = { smith: brewer, baker: brewer, weaver: guild, carpenter: potter, herbs: chandler, greens: inn, inn, marks } as Trades; // (only homes and the inn are asked of it here)
  const stand = (id: string, c: PlaceCtx) => list.find((l) => l.id === id)?.acts(c, places.of(id))[0], tap = (id: string, x: number, up: number, z: number, r: number) => tapFor(`tap-${id}`, x, y(x, z) + up, z, r, (c) => stand(id, c));
  const F = 0.2, W = HOUSES.map((o) => ({ o, id: o.room === "home" ? o.who.toLowerCase() : o.room }));
  const shown: Shown[] = [
    ...W.flatMap(({ o, id }) => (o.room === "home" || o.room === "inn" ? houseThings(id, { ...o, room: o.room }, at(o), T) : shopThings(id, o, at(o), S))),
    ...stallThings("stall-ale", { ...STALLS.ale, y: y(STALLS.ale.x, STALLS.ale.z) }, "Ale", brewer), ...stallThings("stall-pots", { ...STALLS.pots, y: y(STALLS.pots.x, STALLS.pots.z) }, "Pottery", potter), ...stallThings("stall-hides", { ...STALLS.hides, y: y(STALLS.hides.x, STALLS.hides.z) }, "Leather", tanner),
    ...jettyFish("jetty", { ...JETTY, y: 0.62 }, JETTY.len), trough("trough", { ...RAIL, y: y(RAIL.x, RAIL.z) }),
    ...[STRIPS[0]!, STRIPS[3]!].flatMap((s, i) => stooks(`stooks${i}`, s[0], h)), ...[STRIPS[2]!, STRIPS[5]!].flatMap((s, i) => leftGreens(`greens${i}`, s[0], h)), ...[STRIPS[1]!, STRIPS[4]!].map((s, i) => ploughIn(`plough${i}`, s[0], h)),
    ...([[66, 46], [62.5, 53], [68, 41.5]] as const).map(([a, b], i): Shown => { const [x, z] = p(a, b); return { id: `clay${i}`, icon: "🧱", name: "some clay", x, y: h(x, z), z, yaw: i * 2, tris: clayHeap(), item: "Clay", n: 2, r: 0.5, up: 0.2, far: 80, reach: 2.3, said: "🧱 Two good lumps of clay, and mud to the elbows" }; }),
    tap("well", WELL[0], 1, WELL[1], 0.8), tap("board", BOARD.x, 1.4, BOARD.z, 0.7), tap("cross", CROSS[0], 2, CROSS[1], 0.6),
    ...[["altar", altar, 1.1], ["font", font, 0.9], ["candles", lights, 0.9]].map(([id, q, up]) => { const o = q as { x: number; z: number }; return tapFor(`tap-${id as string}`, o.x, cy + (up as number), o.z, 0.5, (c) => stand(id as string, c)); }),
    { id: "bell-rope", icon: "🔔", name: "the bell rope", ...put({ ...BELL_AT, y: by }, 0.1, 1.3, 0), r: 0.3, quiet: true, use: (c) => { const a = stand("bell", c); return a ? { icon: a.icon, label: a.label, go: () => a.go(c) } : null; } },
    { id: "sluice-bar", icon: "🌊", name: "the sluice lever", ...put(at(mo), -mo.hx + 0.6, F + 1, -mo.hz + 0.6), r: 0.35, quiet: true, use: (c) => { const a = stand("sluice", c)!; return { icon: a.icon, label: a.label, go: () => a.go(c) }; } },
  ], show = new OnShow(ID, shown);
  return { stations, work, extras: (): Extra[] => [work, show, show.mark, wheel, places, new Folk(h, millfolk(h))] };
}

/** the sheep and hens of Millwath (they are kept with Lakeby's: folk.ts) */
export const MILLFORD_PENS = [
  { kind: "sheep" as const, n: 8, x0: PASTURE.x0 + 1, z0: PASTURE.z0 + 1, x1: PASTURE.x1 - 1, z1: PASTURE.z1 - 1 },
  { kind: "hen" as const, n: 5, x0: O.x - 21, z0: O.z + 26, x1: O.x - 15, z1: O.z + 33 }, { kind: "hen" as const, n: 4, x0: O.x + 11, z0: O.z + 27, x1: O.x + 15, z1: O.z + 32 },
];
/** the pastor: plainly dressed, with no robes */
const PREACHER = islander({ sex: "m", age: "old", outfit: 1, hatKind: "none", top: hex("#2f3542"), legs: hex("#26242c"), hair: 1, hairColour: 6, beard: 4 });
const MONK = islander({ sex: "m", age: "old", outfit: 1, hatKind: "none", top: hex("#5a4636"), legs: hex("#4b3a2e"), hair: 0, hairColour: 6, beard: 0 }), GUARD = islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hex("#2f5a8a"), legs: hex("#3b3a42"), beard: 4, hair: 1, hairColour: 1 });
function millfolk(h: H): Job[] {
  const jobs: Job[] = [], end = within(JETTY, 0, JETTY.len - 0.8), back = within(JETTY, 0, 3);
  const inRoom = (room: Built["room"], look: Job["look"], act: "stand" | "talk", face = Math.PI / 2 * 0.4) => { const o = houseOf(room), b = benchOf(room, o.hx), [x, z] = within(o, b.x, b.z); jobs.push({ look, name: o.who, steps: [{ go: [[x, (room === "mill" ? MILL_FOOT : h(o.x, o.z)) + 0.2, z]], act, secs: 1e6, face: o.yaw + face }] }); };
  inRoom("brewery", LOOKS.porter, "stand"); inRoom("potter", LOOKS.wife, "stand"); inRoom("chandler", LOOKS.farmerB, "stand"); inRoom("butcher", LOOKS.fisherB, "stand"); inRoom("tanner", LOOKS.farmer, "stand"); inRoom("mill", LOOKS.old, "stand"); inRoom("guild", LOOKS.vintner, "stand", Math.PI / 2);
  { const o = houseOf("inn"), [x, z] = within(o, -(o.hx - 0.41) + 0.98, 0.4); jobs.push({ look: LOOKS.wife, name: o.who, steps: [{ go: [[x, h(o.x, o.z) + 0.2, z]], act: "stand", secs: 1e6, face: o.yaw + Math.PI / 2 }] }); }
  jobs.push({ look: LOOKS.girl, name: "Tamsin", steps: [{ go: [p(9.8, 3.4)], act: "draw", secs: 9, face: WELL }, { go: [p(1.5, 8), p(-1, 24), p(-3.6, 30)], carry: "jar", act: "stand", secs: 7 }, { go: [p(-1, 24), p(1.5, 8)], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.fisher, name: "Old Jory", steps: [{ go: [[end[0], 0.62, end[1]]], act: "fish", secs: 90, face: JETTY.yaw }, { go: [[back[0], 0.62, back[1]]], act: "stand", secs: 6 }] });
  // the pastor stands below the altar step, facing whoever comes in at the door (pastor.ts: what he can be asked)
  { const [x, z] = within(CHURCH_AT, 1.35, -3.2); jobs.push({ look: PREACHER, name: PASTOR, talk: () => pastorTalk(), steps: [{ go: [[x, h(CHURCH_AT.x, CHURCH_AT.z) + FLOOR, z]], act: "stand", secs: 1e6, face: CHURCH_AT.yaw }] }); }
  jobs.push({ look: MONK, name: "The verger", steps: [{ go: [p(17.6, -9)], act: "lean", hold: "crook", secs: 24, face: -Math.PI / 2 }, { go: [p(16.6, -4), p(16, 1.2)], act: "talk", secs: 9, face: -Math.PI / 2 }, { go: [p(16.6, -4)], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.old, name: "Goodwife Ellen", steps: [{ go: [p(-4.4, 2.6)], act: "talk", secs: 28, face: p(-5.8, 2.6) }, { go: [p(-4, 3.6)], act: "stand", secs: 8, face: 0 }] }, { look: LOOKS.vintner, name: "Hamo", steps: [{ go: [p(-5.8, 2.6)], act: "talk", secs: 35, face: p(-4.4, 2.6) }] });
  jobs.push({ look: GUARD, name: "A castle guard", steps: [{ go: [p(-15, 0.6)], act: "stand", secs: 26, face: Math.PI / 2 }, { go: [p(-30, 0.4), p(-46, -0.4)], act: "stand", secs: 8, face: -Math.PI / 2 }, { go: [p(-30, 0.4)], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.porter, name: "Hick the porter", steps: [{ go: [p(52, 9), p(54, 30), p(56.4, 56)], act: "stand", secs: 7, face: 0 }, { go: [p(54, 30), p(52, 9), p(34, 1), p(15, 0)], carry: "fish", act: "talk", secs: 8, face: -Math.PI / 2 }, { go: [p(34, 1)], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.farmer, name: "Diccon", steps: [0, 1, 2, 3].map((k) => ({ go: [[WHEAT_AT.x0 + 2 + k * 4.5, WHEAT_AT.z0 - 0.9] as [number, number]], act: "scythe" as const, secs: 9, face: 0 })) });
  jobs.push({ look: LOOKS.farmerB, name: "Perrin", steps: [0, 1, 2].map((k) => ({ go: [p(-90 + k * 7, -31)], act: "hoe" as const, secs: 10, face: 1.57 })) });
  jobs.push({ look: LOOKS.shepherd, name: "Amice", steps: [{ go: [p(27, 38)], hold: "crook", act: "lean", secs: 20, face: p(40, 50) }, { go: [p(38, 49)], hold: "crook", act: "lean", secs: 18, face: p(26, 38) }] });
  jobs.push(...customerJobs(MILLFORD, REGULARS, MARKET_NOW));
  return jobs;
}
/** Millwath's market, as the game trades at it (app.ts) */
export const MARKET_NOW = { x: MARKET.x, z: MARKET.z, yaw: MARKET.yaw, name: "Millwath market", prices: {} as Record<string, number> };
