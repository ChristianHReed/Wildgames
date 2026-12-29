/**
 * What there is to do in Aldermere Castle (castle.ts is its plan): the kitchen, the armoury and the barracks, the jarl in
 * his hall with his steward, the loom and the gallery, the mead cellar in the rock, the gate's portcullis and the walk
 * on the giants' wall, the beacon on the cliff, the yard with its butts and posts, and the castle's own notice board.
 */
import { ALDERMERE, feastStops, feastWork } from "./feasts";
import { armsRows } from "../game/arms";
import { Drill } from "../game/drill";
import { Errands, type Stop } from "../game/errands";
import { ARROW } from "../game/kit";
import type { Extra } from "../game/layout";
import type { Spot } from "../game/kitchen";
import { Places, onceADay, spot, tradePlace, type Place, type PlaceCtx, type Trade } from "../game/places";
import { PERK } from "../game/ranks";
import { OnShow, type Shown } from "../game/shown";
import type { Talk } from "../game/talk";
import { YARD } from "../game/yard";
import { Folk, LOOKS, islander, type Job } from "../island/chain/folk";
import { hex } from "../farm/farm-scene";
import { BEACON_AT, BRAZIERS, BUTTS, CBOARD, CELLAR_AT, CLIFF, CRAIL, CSTANDS, CUT, CWELL, FLAGS, GATE_AT, HALL_AT, HERBS, LADDERS, LEVEL, ORIGIN, ROOMS, STABLE_AT, STRIKE, d } from "./castle";
import { served, type Dish } from "./dishes";
import { LANDS } from "./loads";
import { lid } from "./loose";
import { RAMPART } from "./giant";
import { BANNERS, POLES, POLE_Z, CASKS, CHESS_AT, DESK, GUEST_BED, GUEST_CHEST, HALL, HAM, HEARTH, JARL_BED, JARL_CHEST, LADY_SEAT, LOFT, LOOM, SACKS, TABLES, THRONE } from "./jarlhall";
import { front } from "./longhouse";
import { PI } from "../island/med-kit";
import { inOwn, inside, within, type Built, type Post } from "./plan";
import { tapFor, trough } from "./shown";
import { bedPlace, boardPlace, daily, gardenPick, stablePlace, wellPlace, type H, type Teams } from "./town-life";
import { armed, ledger, put, shopThings, tankards, type Shops } from "./wares";
import { Portcullis } from "./works";
import { barrackBeds, benchOf, kitchenOven, kitchenPot } from "./workshops";
import { GOLD } from "./terms";

export const CASTLE_ID = "aldermere";
const ID = CASTLE_ID, F = 0.2, piece = (id: string, n = 2) => { const y = YARD.find((e) => e.id === id); return y ? [{ item: y.item, n, price: y.price }] : []; };
/** jobs done for the castle before the serjeant lends you a bed, and the jarl knows your name */
const TRUSTED = 3;

// ── the trades ──
const MENU: Dish[] = [{ icon: "🍲", name: "Pottage from the big pot", fills: 50, cost: 8 }, { icon: "🍗", name: "What came back from the high table", fills: 70, cost: 14 }];
const kitchen: Trade = {
  id: "kitchen", name: "Castle kitchen", icon: "🍳", who: "Marjory", hours: [5, 22], buys: [{ item: "Egg", n: 12, price: 4.4 }, { item: "Milk", n: 6, price: 6 }, { item: "Cabbage", n: 8, price: 3 }, { item: "Wild meat", n: 8, price: 10 }, { item: "Fish", n: 8, price: 7.5 }, { item: "Smoked fish", n: 2, price: 36 }],
  sells: [{ item: "Meat pie", n: 4 }], chore: { icon: "🍖", name: "Turn the spit", sub: "An hour by the fire, turning", item: "Meat pie", hunger: 6, done: "🥧 “Burnt one side. Here, have a pie anyway.”" }, more: (x) => served(x, MENU),
};
const SHEAF = 6;
const armourer: Trade = {
  id: "armourer", name: "Armoury", icon: "🛡️", who: "Ulric", hours: [7, 20], buys: [{ item: "Leather", n: 4, price: 26 }, { item: "Hide", n: 4, price: 13 }, { item: "Troll hide", n: 2, price: 72 }],
  chore: { icon: "🧽", name: "Scour the mail", sub: "Sand, vinegar, and an hour of shaking", pay: 10, hunger: 9, done: "🧽 Every ring shines. All thirty thousand. +10 🪙" },
  more: (x) => [
    { icon: "🛠️", name: "Mend weapons", sub: "As good as new, for coins. Or learn to do it yourself", btn: "Look", ok: true, go: () => x.panel("🛠️ Ulric mends", () => x.mends?.("Ulric") ?? []) },
    { icon: "⚔️", name: "Weapons", sub: "Swords, spears, axes, maces and bows", btn: "Look", ok: true, go: () => x.panel("⚔️ Ulric's weapons", () => armsRows(x, "weapons")) },
    { icon: "🛡️", name: "Armor and shields", sub: "Worn as soon as you buy it. A bite hurts less", btn: "Look", ok: true, go: () => x.panel("🛡️ Ulric's armor", () => armsRows(x, "armor")) },
    { icon: x.icon(ARROW), name: `${SHEAF} arrows`, sub: `Good iron heads · you have ${Math.floor(x.bag[ARROW] ?? 0)}`, btn: `Buy ${SHEAF}`, ok: x.coins() >= SHEAF, go: () => { if (x.pay(SHEAF)) x.give(ARROW, SHEAF); } },
  ],
};
const watch: Trade = {
  id: "watch", name: "Barracks", icon: "🪖", who: "Serjeant Oda", hours: [0, 24], buys: [{ item: "Grilled fish", n: 6, price: 11 }, { item: "Bread", n: 6, price: 13 }, { item: "Candles", n: 4, price: 12 }],
  chore: { icon: "🥾", name: "Stand a watch on the wall", sub: "Four hours of nothing at all", pay: 12, hunger: 12, done: "🥾 One owl, no enemies. +12 🪙" },
};
const steward: Trade = {
  id: "steward", name: "The steward", icon: "🗝️", who: "Dame Rohese", hours: [7, 21], buys: [{ item: GOLD, n: 2, price: 46 }, { item: "Honey cake", n: 1, price: 54 }, { item: "Pottery", n: 4, price: 19 }, { item: "Cloth", n: 3, price: 38 }, { item: "Ale", n: 6, price: 15 }, { item: "Gold arm ring", n: 1, price: 105 }], sells: [...piece("rose", 3), ...piece("lion", 1)],
  chore: { icon: "🪵", name: "Carry up the firewood", sub: "Up to the gallery, armful after armful", pay: 12, hunger: 14, done: "🪵 The top step creaks every time. +12 🪙" },
};
export const CASTLE_TRADES: readonly Trade[] = [kitchen, armourer, watch, steward];
const WANTS: Partial<Record<string, Stop["wants"]>> = { kitchen: [{ item: "Egg", n: 10, pay: 58 }, { item: "Wild meat", n: 6, pay: 74 }, { item: "Fish", n: 8, pay: 72 }], barracks: [{ item: "Bread", n: 6, pay: 92 }, { item: "Candles", n: 6, pay: 86 }, { item: "Salt meat", n: 6, pay: 104 }], armoury: [{ item: "Leather", n: 3, pay: 98 }, { item: "Wood", n: 14, pay: 40 }], keep: [{ item: "Ale", n: 6, pay: 108 }, { item: "Cloth", n: 2, pay: 88 }] };

const LORD = islander({ sex: "m", age: "old", outfit: 1, hatKind: "none", top: hex("#2f4a7a"), legs: hex("#2f2f3a"), hair: 3, hairColour: 6, beard: 7 }), LADY = islander({ sex: "f", age: "old", outfit: 1, hatKind: "scarf", top: hex("#4a5a3a"), legs: hex("#3a4230"), hair: 6, hairColour: 6 });
const GUARD = islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hex("#2f5a8a"), legs: hex("#3b3a42"), beard: 4, hair: 1, hairColour: 1 }), ODA = islander({ sex: "f", age: "old", outfit: 1, hatKind: "cap", top: hex("#2f5a8a"), legs: hex("#3b3a42"), hair: 1, hairColour: 6 });
const COOK = islander({ sex: "f", age: "old", outfit: 2, hatKind: "scarf", top: hex("#e3ddcc"), legs: hex("#6b4a3a"), hair: 6, hairColour: 2, blush: true });

/** what the jarl says to you: more once you have worked for the castle */
const jarlTalk = (work: Errands) => (): Talk => {
  const known = work.done >= TRUSTED, bye = { label: "👋 My jarl", act: "close" as const };
  return { name: "Jarl Aldermere", role: "Jarl of Aldermere", icon: "👑", start: "hi", nodes: {
    hi: { text: known ? "Ah, there you are. My steward tells me you've been more use this week than my cousins have in a year. The gate is open to you, day or night." : "A new face. You came up the ramp like everybody else, I take it? Good. The last one tried the cliff.", choices: [{ label: "🏰 Tell me about the castle", next: "castle" }, { label: "📜 Is there work here?", next: "work" }, ...(known ? [{ label: "🛏️ Somewhere to sleep?", next: "bed" }] : []), bye] },
    castle: { text: "My grandfather cut the hill and set this hall into it, so there's only the one way at us. The walls are older. A giant built them for a bet, the old people say, and was never paid.", choices: [{ label: "🧱 Never paid?", next: "giant" }, { label: "📜 Is there work here?", next: "work" }, bye] },
    giant: { text: "Never. Walk his wall if you like. There's a ladder at each end up to the top of the cliff, and from the beacon you can see the sea. If you see him coming, come and tell me.", choices: [{ label: "📜 Is there work here?", next: "work" }, bye] },
    work: { text: `There's a board by the gate. ${known ? "You know it by now." : "Do three turns off it and Serjeant Oda will find you a bed."} Marjory never has enough in the kitchen, and somebody has to bring the flour up from Millwath.`, choices: [{ label: "🏰 Tell me about the castle", next: "castle" }, bye] },
    bed: { text: "There's a bed for you in the barracks, over the serjeant's head, and the guests' bed up in my gallery when I've no guests. I never have guests. The other bed is mine. Mine is mine.", choices: [bye] },
  } };
};

export function castle(h: H, teams: Teams) {
  const room = (r: Built["room"]) => ROOMS.find((o) => o.room === r)!, inRoom = (o: Post & { hx: number; hz: number }) => inside(o, LEVEL + F), at = (o: Post) => ({ x: o.x, y: LEVEL, z: o.z, yaw: o.yaw });
  const hallAt = (lx: number, lz: number) => within(HALL_AT, lx, lz), cellarAt = (lx: number, lz: number) => within(CELLAR_AT, lx, lz);
  const stops: Stop[] = [
    ...ROOMS.map((o) => { const [x, z] = within(o, 0, o.hz + 1.9); return { id: `${ID}/${o.room}`, who: o.who, what: o.what, x, y: LEVEL, z, wants: WANTS[o.room], hauls: o.room === "kitchen" }; }),
    // (still "keep" to the errands, as saved games know it)
    (() => { const [x, z] = hallAt(0, HALL_AT.hz + 3.2); return { id: `${ID}/keep`, who: "Dame Rohese", what: "The jarl's hall, under the cliff", x, y: LEVEL, z, wants: WANTS.keep, hauls: true }; })(),
  ];
  const [qx, qz] = d(10, 20), work = new Errands(ID, [...stops, ...feastStops(h)], { feasts: feastWork(ALDERMERE), name: "Aldermere Castle", quay: { x: qx, y: LEVEL, z: qz, what: "in the yard, inside the gate" }, far: LANDS.castle.map((f) => ({ ...f, y: h(f.x, f.z) })), carts: () => [...teams.wagons], loads: (x) => PERK.loads(x.rank?.("trader") ?? 0), haulage: (x) => PERK.haulage(x.rank?.("trader") ?? 0) });
  const name = () => work.name(), gate = new Portcullis((() => { const [x, z] = within(GATE_AT, 0, 0.45); return { x, y: LEVEL, z, yaw: GATE_AT.yaw }; })());
  const trusted = () => (work.done >= TRUSTED ? null : `“That's for them as works here,” says Oda. ${TRUSTED - work.done} more job${TRUSTED - work.done > 1 ? "s" : ""} off the castle's board`);
  /** in the steward's counting room, behind the screen on the left */
  const counting = (px: number, py: number, pz: number) => { const [a, b] = inOwn(HALL_AT, px, pz); return a > -HALL.hx + PI && a < 0 && b > -HALL.hz + PI && b < LOFT.z && Math.abs(py - LEVEL - F) < 1.2; };
  const [bx, bz] = within(CBOARD, 0, 0.6);
  const list: Place[] = [
    tradePlace(kitchen, inRoom(room("kitchen")), "Castle kitchen", name), tradePlace(armourer, inRoom(room("armoury")), "Armoury", name), tradePlace(watch, inRoom(room("barracks")), "Barracks", name),
    tradePlace(steward, counting, "The steward", name),
    boardPlace("board", "The castle's notice board", bx, LEVEL, bz, work), wellPlace("well", CWELL[0], LEVEL, CWELL[1]), stablePlace("stable", CRAIL.x, LEVEL, CRAIL.z, CSTANDS, teams),
  ];
  HERBS.forEach(([, kind, x, z]) => { const [a, b] = d(x, z); list.push(gardenPick(`veg-${kind}`, kind, { x: a, z: b }, LEVEL)); });
  const bo = room("barracks"), hungry = "Too hungry to sleep! Marjory has pottage across the yard";
  barrackBeds(bo.hx, bo.hz).forEach((b, i) => list.push(bedPlace(`bunk-${i}`, b, LEVEL + b.y, bo.yaw, (x, z) => within(bo, x, z), { cost: 0, hungry, ok: trusted })));
  list.push(bedPlace("guest-bed", GUEST_BED, LEVEL + LOFT.y, HALL_AT.yaw, hallAt, { cost: 0, hungry, ok: trusted }), bedPlace("lord-bed", JARL_BED, LEVEL + LOFT.y, HALL_AT.yaw, hallAt, { cost: 0, hungry, label: "Try the jarl's bed", ok: () => "👑 Goose down under a bearskin. You hear a step on the stair, and think better of it" }));

  // the ladders from the ends of the wall walk to the top of the cliff, and the beacon up there
  const walk = LEVEL + RAMPART.walk, top = LEVEL + CLIFF;
  LADDERS.forEach((lx, i) => {
    const [ax, az] = d(lx, CUT + 1.3), [cx, cz] = d(lx, CUT - 1.7);
    list.push({ id: `wall-up${i}`, near: (px, py, pz) => (Math.hypot(px - ax, pz - az) < 1.5 && Math.abs(py - walk) < 1.2) || (Math.hypot(px - cx, pz - cz) < 1.8 && Math.abs(py - top) < 1.2), acts: (x) => { const up = x.me.footY < top - 2; return [{ id: `wall-up${i}`, icon: "🪜", label: up ? "Climb up the cliff" : "Climb down to the wall", go: () => { x.put(up ? cx : ax, (up ? top : walk) + 0.02, up ? cz : az, ORIGIN.yaw); x.sound("knock"); } }]; } });
  });
  const views = ["Forest to the north, and a road going into it", "The river, going down to the sea", "Millwath, and all its chimneys", "The road to Lakeby, a long way"]; let seen = 0;
  list.push({ id: "beacon", near: spot(BEACON_AT.x, top, BEACON_AT.z, 3), acts: () => [{ id: "beacon", icon: "👁️", label: "Look out from the beacon", go: (x) => x.say(views[seen++ % views.length]!, 2.6) }] });

  // the gate: its winch up in the guard room, and somebody to call to from below
  const winch = within(GATE_AT, 0, -0.1), gy = walk;
  const wind = (id: string, icon: string, down: string, up: string) => [{ id, icon, label: gate.down ? up : down, last: true, go: (x: PlaceCtx) => gate.toggle(x) }];
  list.push({ id: "winch", near: spot(winch[0], gy, winch[1], 1.8), acts: () => wind("winch", "⛓️", "Let the portcullis down", "Wind the portcullis up") });
  for (const [i, lz] of [[0, RAMPART.half + 0.9], [1, -RAMPART.half - 0.7]] as const) { const [x, z] = within(GATE_AT, 0, lz); list.push({ id: `gate-${i}`, near: spot(x, LEVEL, z, 1.9), acts: () => (gate.down ? [{ id: `gate-${i}`, icon: "📣", label: "Call for the gate", go: (q) => gate.toggle(q) }] : []) }); }

  // the jarl's hall: a place at the table, the fire
  const [tx, tz] = hallAt(-TABLES, 2.5), [fx, fz] = hallAt(HEARTH.x, HEARTH.z);
  list.push({ id: "table", near: spot(tx, LEVEL, tz, 3), acts: (x, m) => { const o = onceADay(x, m, "ate"); return o.ready ? [{ id: "table", icon: "🍗", label: "Eat at the jarl's table", go: () => { o.done(); x.feed(45); x.drink?.(40); x.say("🍗 Roast goose and white bread. Nobody asks who you are", 2.4); } }] : []; } });
  list.push(daily("hearth", fx, LEVEL, fz, 2.2, "🔥", "Warm yourself", (x) => { x.rest(4); x.say("🔥 Warm right through. You could sit here till spring", 2.4); }));

  // the mead cellar: the casks, the hams and cheeses, the barley
  const [mx, mz] = cellarAt(CASKS[1]![0], CASKS[1]![1] + 1.2), [hx, hz] = cellarAt(HAM.x, HAM.z), [chx, chz] = cellarAt(-1.6, 0.4), [sx, sz] = cellarAt(SACKS.x - 0.4, SACKS.z);
  list.push(daily("mead", mx, LEVEL, mz, 1.5, "🍺", "Draw a horn of mead", (x) => { x.sound("pour"); x.feed(5); x.drink?.(30); x.say("🍺 Honey, and last summer in it", 2.2); }));
  list.push(daily("ham", hx, LEVEL, hz, 1.3, "🍖", "Cut a slice of ham", (x) => { x.feed(15); x.say("🍖 Smoky. You tie the string back up", 2); }));
  list.push(daily("cheese", chx, LEVEL, chz, 1.3, "🧀", "Cut a wedge of cheese", (x) => { x.feed(12); x.say("🧀 Sharp enough to wake the dead. Don't", 2); }));
  list.push(daily("barley", sx, LEVEL, sz, 1.2, "🌾", "Take a scoop of barley", (x) => { x.give("Wheat", 2); x.say("🌾 +2. The mice have had their share already", 2); }));

  const ko = room("kitchen"), stationAt = (o: Built, q: { x: number; z: number }, kind: Spot["at"], yaw: number): Spot => { const [x, z] = within(o, q.x, q.z); return { at: kind, x, y: LEVEL + F, z, yaw: o.yaw + yaw }; };
  const stations: Spot[] = [stationAt(ko, kitchenPot(ko.hx), "pot", 0), stationAt(ko, kitchenOven(ko.hx), "oven", Math.PI / 2)];

  const places = new Places(ID, list), marks = (t: Trade) => places.of(`trade:${t.id}`), shops: Shops = { of: { kitchen, armoury: armourer, barracks: watch }, marks };
  const stand = (id: string, x: PlaceCtx) => list.find((l) => l.id === id)?.acts(x, places.of(id))[0], ix = HALL.hx - PI, Hq = at(HALL_AT), Cq = at(CELLAR_AT);
  /** a thing of a room that is not for taking: what a hand on it does */
  const use = (id: string, icon: string, o: { x: number; y: number; z: number; yaw: number }, r: number, label: string, go: (x: PlaceCtx) => void, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, ...o, r, use: (x) => ({ label, go: () => go(x) }), ...more });
  const chest = (id: string, q: { x: number; z: number }, open: (x: PlaceCtx, m: Parameters<NonNullable<Shown["use"]>>[1]) => void): Shown => ({ id, icon: "🧰", name: "the chest", ...put(Hq, q.x, LOFT.y + 0.42, q.z - 0.275), tris: (on: boolean) => lid(0.9, 0.55, on), r: 0.45, secs: 4, use: (x, m) => ({ label: "Open the chest", go: () => { x.sound("knock"); open(x, m); } }) });
  const shown: Shown[] = [
    ...ROOMS.flatMap((o) => shopThings(o.room, o, at(o), shops)),
    ...ROOMS.flatMap((o, i) => front(o.hx, o.hz, o.floors, o.door).shields.map((q, k) => use(`house-shield${i}-${k}`, "🛡️", put(at(o), q.x, q.y, q.z), q.r, "Knock on the shield", (x) => { x.sound("knock"); x.say("🛡️ Tock. Old limewood, painted again every spring", 2); }, { quiet: true, reach: 2.6 }))),
    ...POLES.map(([px, side], i) => use(`pole${i}`, "🚩", put(Hq, px, 3.4, POLE_Z + 0.12), 0.5, "Touch the banner", (x) => { x.sound("rustle"); x.say(side < 0 ? "🚩 A gold square on blue: Aldermere" : "🚩 Red, so friends can find the door from the gate", 2.2); }, { quiet: true, reach: 2.6 })),
    use("ledger", "📖", put(Hq, DESK.x + 0.35, F + 0.77, DESK.z), 0.25, "Read the ledger", (x) => x.say("📖 “Item: flour. Item: more flour. Item: one goose, that bit the bishop”", 3), { tris: ledger() }),
    use("strongbox", "🔒", put(Hq, -ix + 0.4, F + 0.55, -HALL.hz + PI + 0.9), 0.45, "Try the strongbox", (x) => { x.sound("knock"); x.say("🔒 “Four locks,” says Dame Rohese. “And me.”", 2.2); }),
    use("tallies", "🪵", put(Hq, DESK.x + 0.4, F + 1.7, -HALL.hz + PI + 0.15), 0.5, "Look over the tallies", (x) => x.say("🪵 Notched sticks: who owes what, back to before the great fight", 2.6)),
    use("loom", "🧶", put(Hq, LOOM.x, F + 1.45, LOOM.z), 0.55, "Weave a few rows", (x) => { x.sound("click"); x.say("🧶 Three rows, and only one of them crooked", 2.2); }),
    use("hanging", "🐍", put(Hq, 0, 2.15, LOFT.z + 0.12), 0.55, "Look at the hanging", (x) => x.say("🐍 The last great fight, and the serpent going down. The jarl's grandmother wove it", 3)),
    use("cloaks", "🧥", put(Hq, -ix + 0.12, F + 1.4, 9.4), 0.5, "Shake out a cloak", (x) => { x.sound("rustle"); x.say("🧥 Wet wool and woodsmoke", 1.8); }),
    use("spears", "🔱", put(Hq, ix - 0.25, F + 1.5, 9.4), 0.55, "Look over the spears", (x) => x.say("🔱 The hearth-guard's spears. Somebody counts them every night", 2.4)),
    use("shields", "🛡️", put(Hq, -2.55, 2.7, HALL.hz + 0.12), 0.5, "Knock on the shield", (x) => { x.sound("knock"); x.say("🛡️ Bong. It has stopped worse than you", 2); }, { reach: 2.6 }),
    chest("guest-chest", GUEST_CHEST, (x, m) => { const day = onceADay(x, m, "had"); if (day.ready) { day.done(); x.give("Dried herbs", 1); x.say("🧰 Clean linen, and a bunch of herbs to keep the moths off. You keep the herbs", 2.6); } else x.say("🧰 Clean linen", 1.4); }),
    chest("lord-chest", JARL_CHEST, (x, m) => { if (!m.get("had")) { m.set("had", 1); x.paid(30); x.say("🧰 A purse, with a note: “For whoever carries up the wood.” +30 🪙", 3.4); } else x.say("🧰 Furs, and a wooden horse with three legs", 2.2); }),
    use("chess", "♟️", put(Hq, CHESS_AT.x, LOFT.y + 0.73, CHESS_AT.z), 0.35, "Make a move", (x) => { x.sound("click"); x.say(["♟️ You take a pawn. You'll be sorry", "♟️ Somebody has moved your bishop since yesterday", "♟️ Check! Probably", "♟️ A good, sound, losing move"][Math.floor(x.clock().day * 24 + x.clock().hour) % 4]!, 2.2); }, { tris: chessmen() }),
    { ...armed("lord-helm", "great-helm", put(Hq, ix - 0.45, LOFT.y, -7.3), "lies"), owned: undefined, price: undefined, name: "the jarl's helm", use: (x) => ({ label: "Try on the jarl's helm", go: () => { x.sound("knock"); x.say("🪖 Dark, and it smells of the last jarl", 2); } }) },
    ...tankards("mugs", Hq, [[-TABLES - 0.15, F + 0.76, 0.1], [-TABLES + 0.15, F + 0.76, 2.1], [-TABLES, F + 0.76, 4.6], [TABLES + 0.15, F + 0.76, 0.8], [TABLES - 0.15, F + 0.76, 3.1], [TABLES, F + 0.76, 5.4]], "Osbert's best, from Millwath"),
    use("throne", "👑", put(Hq, LADY_SEAT.x, F + 1.15, LADY_SEAT.z), 0.4, "Look at the lady's chair", (x) => x.say("👑 Blue cushions. Lady Aveline is at market, as usual", 2.4), { last: true }),
    ...BANNERS.map(([s, z], i) => use(`banner${i}`, "🚩", put(Hq, s * (ix - 0.2), 2.6, z), 0.4, "Touch the banner", (x) => { x.sound("rustle"); x.say(z > 1 && z < 4 ? "🚩 Red, from a war nobody will talk about" : "🚩 A gold square on blue: Aldermere", 2.2); }, { quiet: true, reach: 2.6 })),
    ...FLAGS.map((o, i) => use(`flag${i}`, "🚩", { x: o.x, y: walk + 2.9, z: o.z, yaw: 0 }, 0.4, "Shake out the flag", (x) => { x.sound("rustle"); x.say("🚩 They'll see that from Millwath", 1.8); }, { last: true })),
    use("horn", "📣", put(at(GATE_AT), 2.6, RAMPART.walk + 1.7, 0.55), 0.3, "Blow the watch horn", (x) => { x.sound("creak"); x.say("📣 A long note. Wulf looks up, and goes back to his bread", 2.4); }),
    use("manger", "🌾", put(at(STABLE_AT), 0, 0.8, -2), 1.2, "Fork up some hay", (x) => { x.sound("rustle"); x.say("🐴 Something behind you whickers approval", 1.8); }, { last: true }),
    ...BRAZIERS.slice(0, 5).map(([a, b], i) => use(`brazier${i}`, "🔥", { x: a, y: LEVEL + 1, z: b, yaw: 0 }, 0.35, "Warm your hands", (q) => q.say("🔥 That's better", 1.2), { quiet: true })),
    trough("trough", at(CRAIL)), tapFor("tap-well", CWELL[0], LEVEL + 1, CWELL[1], 0.8, (x) => stand("well", x)), tapFor("tap-board", CBOARD.x, LEVEL + 1.4, CBOARD.z, 0.7, (x) => stand("board", x)), tapFor("tap-winch", winch[0], gy + 0.8, winch[1], 0.6, (x) => stand("winch", x)),
    ...CASKS.map(([x, z], i) => { const q = put(Cq, x, 0.82, z + 0.5); return tapFor(`tap-mead${i}`, q.x, q.y, q.z, 0.45, (c) => stand("mead", c)); }),
  ], show = new OnShow(ID, shown);
  const yard = (p: readonly [number, number], yaw: number, kind: "target" | "post") => ({ x: p[0], z: p[1], yaw: ORIGIN.yaw + yaw, kind });
  return {
    stations, work, gate,
    extras: (): Extra[] => [work, show, show.mark, gate, new Drill([...BUTTS.map((p) => yard(p, Math.PI / 2, "target")), ...STRIKE.map((p) => yard(p, Math.PI, "post"))], h), places, new Folk(h, castlefolk(work))],
  };
}

/** a game half played: two rows of little turned pieces */
function chessmen(): number[] {
  const out: number[] = [], man = (x: number, z: number, y: number, col: readonly [number, number, number]) => { for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2, b = a + Math.PI / 2, r = 0.022; const A = [x + Math.cos(a) * r, z + Math.sin(a) * r], B = [x + Math.cos(b) * r, z + Math.sin(b) * r]; out.push(B[0]!, 0, B[1]!, ...col, A[0]!, 0, A[1]!, ...col, x, y, z, ...col); } };
  const at = (i: number) => -0.245 + i * 0.07, cream = hex("#efe4c8"), dark = hex("#3a2a22");
  for (const [i, j, y] of [[0, 0, 0.08], [2, 0, 0.09], [4, 0, 0.12], [3, 1, 0.05], [4, 2, 0.05], [6, 1, 0.05], [5, 3, 0.09]] as const) man(at(i), at(j), y, cream);
  for (const [i, j, y] of [[0, 7, 0.08], [4, 7, 0.12], [3, 6, 0.05], [5, 6, 0.05], [2, 4, 0.1], [7, 5, 0.05]] as const) man(at(i), at(j), y, dark);
  return out;
}

function castlefolk(work: Errands): Job[] {
  const jobs: Job[] = [], y = LEVEL + F, walk = LEVEL + RAMPART.walk;
  const inside = (o: Post, lx: number, lz: number, face: number, j: Omit<Job, "steps">, act: "stand" | "talk" = "stand", up = y) => { const [x, z] = within(o, lx, lz); jobs.push({ ...j, steps: [{ go: [[x, up, z]], act, secs: 1e6, face: o.yaw + face }] }); };
  for (const [room, look] of [["kitchen", COOK], ["armoury", LOOKS.porter]] as const) { const o = ROOMS.find((r) => r.room === room)!, b = benchOf(room, o.hx); inside(o, b.x, b.z, 0.5, { look, name: o.who }); }
  { const [x, z] = within(HALL_AT, THRONE.x, THRONE.z + 0.62); jobs.push({ look: LORD, name: "Jarl Aldermere", talk: jarlTalk(work), steps: [{ go: [[x, LEVEL + THRONE.y, z]], act: "stand", secs: 40, face: HALL_AT.yaw }, { go: [[x, LEVEL + THRONE.y, z]], act: "talk", secs: 6, face: HALL_AT.yaw }] }); }
  inside(HALL_AT, DESK.x, DESK.z - 0.75, 0, { look: LADY, name: "Dame Rohese" });
  const way = d, out = (yaw: number) => ORIGIN.yaw + yaw;
  jobs.push({ look: ODA, name: "Serjeant Oda", steps: [{ go: [way(-13.6, 14)], act: "stand", secs: 22, face: way(-25, 14) }, { go: [way(-13, 19.5)], act: "talk", secs: 9, face: way(-15, 21.5) }] });
  jobs.push({ look: GUARD, name: "Wulf", steps: [{ go: [way(3.8, 23)], act: "stand", secs: 40, face: out(Math.PI) }, { go: [way(3.8, 23)], act: "talk", secs: 5, face: out(-Math.PI / 2) }] }, { look: GUARD, name: "Col", steps: [{ go: [way(-4.6, 30.4)], act: "stand", secs: 50, face: out(0) }] });
  // the watch on the giants' wall: along the north side and back
  const beat = (z: number): [number, number, number] => { const [a, b] = d(31.2, z); return [a, walk, b]; };
  jobs.push({ look: GUARD, name: "The watch", steps: [{ go: [beat(-19)], act: "stand", secs: 14, face: out(Math.PI / 2) }, { go: [beat(-4)], act: "stand", secs: 9, face: out(-Math.PI / 2) }, { go: [beat(11)], act: "stand", secs: 12, face: out(Math.PI / 2) }] });
  jobs.push({ look: LOOKS.girl, name: "Bess", steps: [{ go: [way(-9.6, 9.5)], act: "draw", secs: 8, face: way(-9, 11) }, { go: [way(-13, 7), way(-17.6, 4)], carry: "jar", act: "stand", secs: 6 }, { go: [way(-13, 7)], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.farmerB, name: "The groom", steps: [{ go: [way(-17.4, -13.4)], act: "stand", secs: 16, face: out(Math.PI) }, { go: [way(-23, -13)], act: "hoe", secs: 12, face: out(Math.PI) }] });
  return jobs;
}
