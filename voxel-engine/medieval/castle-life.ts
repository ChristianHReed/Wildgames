/**
 * What there is to do in Aldermere Castle (castle.ts is its plan): the kitchen, the armoury and the barracks, the lord in
 * his hall and his steward in the keep, the towers and the gate's portcullis, the yard with its butts and posts, and the
 * castle's own notice board.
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
import { C, CBOARD, CRAIL, CSTANDS, CWELL, GATE_AT, HALL_AT, HERBS, KEEP_AT, LEVEL, ROOMS, STABLE_AT, TOWERS, c } from "./castle";
import { served, type Dish } from "./dishes";
import { LANDS } from "./loads";
import { lid } from "./loose";
import { DRUM, GATE, HEARTH, KEEP, THRONE, WALL } from "./masonry";
import { E, N, S, W, inside, within, type Built, type Post } from "./plan";
import { tapFor, trough } from "./shown";
import { bedPlace, boardPlace, daily, gardenPick, stablePlace, wellPlace, type H, type Teams } from "./town-life";
import { armed, ledger, put, shopThings, tankards, type Shops } from "./wares";
import { Portcullis } from "./works";
import { CHESS, barrackBeds, benchOf, keepBed, kitchenOven, kitchenPot } from "./workshops";

export const CASTLE_ID = "aldermere";
const ID = CASTLE_ID, F = 0.2, piece = (id: string, n = 2) => { const y = YARD.find((e) => e.id === id); return y ? [{ item: y.item, n, price: y.price }] : []; };
/** jobs done for the castle before the serjeant lends you a bed, and the lord knows your name */
const TRUSTED = 3;

// ── the trades ──
const MENU: Dish[] = [{ icon: "🍲", name: "Pottage from the big pot", fills: 50, cost: 8 }, { icon: "🍗", name: "What came back from the high table", fills: 70, cost: 14 }];
const kitchen: Trade = {
  id: "kitchen", name: "Castle kitchen", icon: "🍳", who: "Marjory", hours: [5, 22], buys: [{ item: "Egg", n: 12, price: 4.4 }, { item: "Milk", n: 6, price: 6 }, { item: "Cabbage", n: 8, price: 3 }, { item: "Wild meat", n: 8, price: 10 }, { item: "Fish", n: 8, price: 7.5 }, { item: "Smoked fish", n: 2, price: 36 }],
  sells: [{ item: "Meat pie", n: 4 }], chore: { icon: "🍖", name: "Turn the spit", sub: "An hour by the fire, turning", item: "Meat pie", hunger: 6, done: "🥧 “Burnt one side. Here, have a pie anyway.”" }, more: (x) => served(x, MENU),
};
const SHEAF = 6;
const armourer: Trade = {
  id: "armourer", name: "Armoury", icon: "🛡️", who: "Ulric", hours: [7, 20], buys: [{ item: "Leather", n: 4, price: 26 }, { item: "Hide", n: 4, price: 13 }],
  chore: { icon: "🧽", name: "Scour the mail", sub: "Sand, vinegar, and an hour of shaking", pay: 10, hunger: 9, done: "🧽 Every ring shines. All thirty thousand. +10 🪙" },
  more: (x) => [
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
  id: "steward", name: "The steward", icon: "🗝️", who: "Dame Rohese", hours: [7, 21], buys: [{ item: "Honey cake", n: 1, price: 54 }, { item: "Pottery", n: 4, price: 19 }, { item: "Cloth", n: 3, price: 38 }, { item: "Ale", n: 6, price: 15 }], sells: [...piece("rose", 3), ...piece("lion", 1)],
  chore: { icon: "🪵", name: "Carry up the firewood", sub: "Four storeys. The lord sleeps at the top", pay: 12, hunger: 14, done: "🪵 The last flight is the worst. +12 🪙" },
};
export const CASTLE_TRADES: readonly Trade[] = [kitchen, armourer, watch, steward];
const WANTS: Partial<Record<string, Stop["wants"]>> = { kitchen: [{ item: "Egg", n: 10, pay: 58 }, { item: "Wild meat", n: 6, pay: 74 }, { item: "Fish", n: 8, pay: 72 }], barracks: [{ item: "Bread", n: 6, pay: 92 }, { item: "Candles", n: 6, pay: 86 }], armoury: [{ item: "Leather", n: 3, pay: 98 }, { item: "Wood", n: 14, pay: 40 }], keep: [{ item: "Ale", n: 6, pay: 108 }, { item: "Cloth", n: 2, pay: 88 }] };

const LORD = islander({ sex: "m", age: "old", outfit: 1, hatKind: "none", top: hex("#2f4a7a"), legs: hex("#2f2f3a"), hair: 3, hairColour: 6, beard: 7 }), LADY = islander({ sex: "f", age: "old", outfit: 1, hatKind: "scarf", top: hex("#4a5a3a"), legs: hex("#3a4230"), hair: 6, hairColour: 6 });
const GUARD = islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hex("#2f5a8a"), legs: hex("#3b3a42"), beard: 4, hair: 1, hairColour: 1 }), ODA = islander({ sex: "f", age: "old", outfit: 1, hatKind: "cap", top: hex("#2f5a8a"), legs: hex("#3b3a42"), hair: 1, hairColour: 6 });
const COOK = islander({ sex: "f", age: "old", outfit: 2, hatKind: "scarf", top: hex("#e3ddcc"), legs: hex("#6b4a3a"), hair: 6, hairColour: 2, blush: true });

/** what the lord says to you: more once you have worked for the castle */
const lordTalk = (work: Errands) => (): Talk => {
  const known = work.done >= TRUSTED, bye = { label: "👋 My lord", act: "close" as const };
  return { name: "Lord Aldermere", role: "Lord of the castle", icon: "👑", start: "hi", nodes: {
    hi: { text: known ? "Ah, there you are. My steward tells me you've been more use this week than my cousins have in a year. The gate is open to you, day or night." : "A new face. You came up the ramp like everybody else, I take it? Good. The last one tried the wall.", choices: [{ label: "🏰 Tell me about the castle", next: "castle" }, { label: "📜 Is there work here?", next: "work" }, ...(known ? [{ label: "🛏️ Somewhere to sleep?", next: "bed" }] : []), bye] },
    castle: { text: "My grandfather's grandfather built the keep. My father built the wall, because of my grandfather. Walk it, if you like: it goes all the way round, and you can see the sea on a clear day from any tower.", choices: [{ label: "📜 Is there work here?", next: "work" }, bye] },
    work: { text: `There's a board by the gate. ${known ? "You know it by now." : "Do three turns off it and Serjeant Oda will find you a bed."} Marjory never has enough in the kitchen, and somebody has to bring the flour up from Millford.`, choices: [{ label: "🏰 Tell me about the castle", next: "castle" }, bye] },
    bed: { text: "There's a bed for you in the barracks, over the serjeant's head, and the one on the second floor of the keep when I've no guests. I never have guests. Mine is at the top. Mine is mine.", choices: [bye] },
  } };
};

export function castle(h: H, teams: Teams) {
  const room = (r: Built["room"]) => ROOMS.find((o) => o.room === r)!, inRoom = (o: Post & { hx: number; hz: number }) => inside(o, LEVEL + F), at = (o: Post) => ({ x: o.x, y: LEVEL, z: o.z, yaw: o.yaw });
  const doors = [...ROOMS.map((o) => ({ o, id: o.room as string, who: o.who, what: o.what })), { o: KEEP_AT, id: "keep", who: "Dame Rohese", what: "The keep, across the yard from the gate" }];
  const stops: Stop[] = doors.map(({ o, id, who, what }) => { const [x, z] = within(o, 0, o.hz + 1.2); return { id: `${ID}/${id}`, who, what, x, y: LEVEL, z, wants: WANTS[id], hauls: id === "kitchen" || id === "keep" }; });
  const [qx, qz] = c(26, 12), work = new Errands(ID, [...stops, ...feastStops(h)], { feasts: feastWork(ALDERMERE), name: "Aldermere Castle", quay: { x: qx, y: LEVEL, z: qz, what: "in the yard, south of the gate" }, far: LANDS.castle.map((f) => ({ ...f, y: h(f.x, f.z) })), carts: () => [...teams.wagons], loads: (x) => PERK.loads(x.rank?.("trader") ?? 0), haulage: (x) => PERK.haulage(x.rank?.("trader") ?? 0) });
  const name = () => work.name(), gate = new Portcullis((() => { const [x, z] = within(GATE_AT, 0, GATE.hz - 0.85); return { x, y: LEVEL, z, yaw: GATE_AT.yaw }; })());
  const keepFloor = (k: number) => LEVEL + (k ? 2.9 * k : F), keepAt = (lx: number, lz: number) => within(KEEP_AT, lx, lz), trusted = () => (work.done >= TRUSTED ? null : `“That's for them as works here,” says Oda. ${TRUSTED - work.done} more job${TRUSTED - work.done > 1 ? "s" : ""} off the castle's board`);
  const list: Place[] = [
    tradePlace(kitchen, inRoom(room("kitchen")), "Castle kitchen", name), tradePlace(armourer, inRoom(room("armoury")), "Armoury", name), tradePlace(watch, inRoom(room("barracks")), "Barracks", name),
    tradePlace(steward, inside(KEEP_AT, LEVEL + F), "The steward", name),
    boardPlace("board", "The castle's notice board", CBOARD.x, LEVEL, CBOARD.z + 0.6, work), wellPlace("well", CWELL[0], LEVEL, CWELL[1]), stablePlace("stable", CRAIL.x, LEVEL, CRAIL.z, CSTANDS, teams),
  ];
  HERBS.forEach(([, kind, x, z]) => { const [a, b] = c(x, z); list.push(gardenPick(`veg-${kind}`, kind, { x: a, z: b }, LEVEL)); });
  const bo = room("barracks"), hungry = "Too hungry to sleep! Marjory has pottage across the yard";
  barrackBeds(bo.hx, bo.hz).forEach((b, i) => list.push(bedPlace(`bunk-${i}`, b, LEVEL + b.y, bo.yaw, (x, z) => within(bo, x, z), { cost: 0, hungry, ok: trusted })));
  const kb = keepBed(KEEP.hx, KEEP.hz);
  list.push(bedPlace("guest-bed", kb, keepFloor(1), KEEP_AT.yaw, keepAt, { cost: 0, hungry, ok: trusted }), bedPlace("lord-bed", kb, keepFloor(3), KEEP_AT.yaw, keepAt, { cost: 0, hungry, label: "Try the lord's bed", ok: () => "👑 Goose down. You hear a step on the stair, and think better of it" }));

  // the towers' ladders, through the walk's floor to the roof; the gatehouse's, from the winch's room
  TOWERS.forEach((o, i) => { const [lx, lz] = within(o, 0, -1.5), ys = [LEVEL + F, LEVEL + WALL.walk, LEVEL + DRUM.top], go = (x: PlaceCtx, k: number) => { x.put(lx, ys[k]! + 0.02, lz, o.yaw); x.sound("knock"); if (k === 2) x.say(["Forest to the north, and a road going into it", "The river, going down to the sea", "Millford, and all its chimneys", "The road to Lakeside, a long way"][i]!, 2.6); };
    list.push({ id: `drum-${i}`, near: (px, _y, pz) => Math.hypot(px - o.x, pz - o.z) < 2.9, acts: (x) => { const k = ys.reduce((b, v, q) => (Math.abs(x.me.footY - v) < Math.abs(x.me.footY - ys[b]!) ? q : b), 0); if (Math.abs(x.me.footY - ys[k]!) > 1.2) return []; return [...(k < 2 ? [{ id: `drum-up${i}`, icon: "🪜", label: "Climb up", go: () => go(x, k + 1) }] : []), ...(k ? [{ id: `drum-down${i}`, icon: "🪜", label: "Climb down", go: () => go(x, k - 1) }] : [])]; } }); });
  const [gx, gz] = within(GATE_AT, 4.7, -1.5), winch = within(GATE_AT, 0, 1.5), gy = LEVEL + GATE.room;
  list.push({ id: "gate-roof", near: (px, py, pz) => Math.hypot(px - gx, pz - gz) < 1.7 && (Math.abs(py - gy) < 1.2 || Math.abs(py - LEVEL - GATE.roof) < 1.2), acts: (x) => { const up = x.me.footY < gy + 2; return [{ id: "gate-roof", icon: "🪜", label: up ? "Climb to the roof" : "Climb down", go: () => { x.put(gx, (up ? LEVEL + GATE.roof : gy) + 0.02, gz, GATE_AT.yaw); x.sound("knock"); } }]; } });
  const wind = (id: string, icon: string, down: string, up: string) => [{ id, icon, label: gate.down ? up : down, last: true, go: (x: PlaceCtx) => gate.toggle(x) }];
  list.push({ id: "winch", near: spot(winch[0], gy, winch[1], 2), acts: () => wind("winch", "⛓️", "Let the portcullis down", "Wind the portcullis up") });
  for (const [i, lz] of [[0, GATE.hz + 0.9], [1, GATE.hz - 2.6]] as const) { const [x, z] = within(GATE_AT, 0, lz); list.push({ id: `gate-${i}`, near: spot(x, LEVEL, z, 1.9), acts: () => (gate.down ? [{ id: `gate-${i}`, icon: "📣", label: "Call for the gate", go: (q) => gate.toggle(q) }] : []) }); }

  // the great hall: a place at the table, the fire
  const hallAt = (lx: number, lz: number) => within(HALL_AT, lx, lz), [tx, tz] = hallAt(-1.75, 0.5), [fx, fz] = hallAt(HEARTH.x - 0.4, HEARTH.z);
  list.push({ id: "table", near: spot(tx, LEVEL, tz, 3), acts: (x, m) => { const o = onceADay(x, m, "ate"); return o.ready ? [{ id: "table", icon: "🍗", label: "Eat at the lord's table", go: () => { o.done(); x.feed(45); x.drink?.(40); x.say("🍗 Roast goose and white bread. Nobody asks who you are", 2.4); } }] : []; } });
  list.push(daily("hearth", fx, LEVEL, fz, 1.7, "🔥", "Warm yourself", (x) => { x.rest(4); x.say("🔥 Warm right through. You could sit here till spring", 2.4); }));

  const ko = room("kitchen"), stationAt = (o: Built, q: { x: number; z: number }, kind: Spot["at"], yaw: number): Spot => { const [x, z] = within(o, q.x, q.z); return { at: kind, x, y: LEVEL + F, z, yaw: o.yaw + yaw }; };
  const stations: Spot[] = [stationAt(ko, kitchenPot(ko.hx), "pot", 0), stationAt(ko, kitchenOven(ko.hx), "oven", Math.PI / 2)];

  const places = new Places(ID, list), marks = (t: Trade) => places.of(`trade:${t.id}`), shops: Shops = { of: { kitchen, armoury: armourer, barracks: watch }, marks };
  const stand = (id: string, x: PlaceCtx) => list.find((l) => l.id === id)?.acts(x, places.of(id))[0], ix = KEEP.hx - 0.41, chess = CHESS(KEEP.hx), K = at(KEEP_AT), Hq = at(HALL_AT);
  /** a thing of a room that is not for taking: what a hand on it does */
  const use = (id: string, icon: string, o: { x: number; y: number; z: number; yaw: number }, r: number, label: string, go: (x: PlaceCtx) => void, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, ...o, r, use: (x) => ({ label, go: () => go(x) }), ...more });
  const chest = (id: string, y: number, open: (x: PlaceCtx, m: Parameters<NonNullable<Shown["use"]>>[1]) => void): Shown => ({ id, icon: "🧰", name: "the chest", ...put(K, ix - 0.33, y + 0.42, 0.28, -Math.PI / 2), tris: (on: boolean) => lid(0.55, 0.9, on), r: 0.45, secs: 4, use: (x, m) => ({ label: "Open the chest", go: () => { x.sound("knock"); open(x, m); } }) });
  const shown: Shown[] = [
    ...ROOMS.flatMap((o) => shopThings(o.room, o, at(o), shops)),
    use("ledger", "📖", put(K, ix - 1.9, F + 0.77, 1.25, Math.PI), 0.25, "Read the ledger", (x) => x.say("📖 “Item: flour. Item: more flour. Item: one goose, that bit the bishop”", 3), { tris: ledger() }),
    use("strongbox", "🔒", put(K, ix - 0.33, F + 0.5, 0.65), 0.45, "Try the strongbox", (x) => { x.sound("knock"); x.say("🔒 “Four locks,” says Dame Rohese. “And me.”", 2.2); }),
    chest("guest-chest", 2.9, (x, m) => { const d = onceADay(x, m, "had"); if (d.ready) { d.done(); x.give("Dried herbs", 1); x.say("🧰 Clean linen, and a bunch of herbs to keep the moths off. You keep the herbs", 2.6); } else x.say("🧰 Clean linen", 1.4); }),
    chest("lord-chest", 8.7, (x, m) => { if (!m.get("had")) { m.set("had", 1); x.paid(30); x.say("🧰 A purse, with a note: “For whoever carries up the wood.” +30 🪙", 3.4); } else x.say("🧰 Furs, and a wooden horse with three legs", 2.2); }),
    use("chess", "♟️", put(K, chess.x, 6.6, chess.z), 0.35, "Make a move", (x) => { x.sound("click"); x.say(["♟️ You take a pawn. You'll be sorry", "♟️ Somebody has moved your bishop since yesterday", "♟️ Check! Probably", "♟️ A good, sound, losing move"][Math.floor(x.clock().day * 24 + x.clock().hour) % 4]!, 2.2); }, { tris: chessmen() }),
    { ...armed("lord-helm", "great-helm", put(K, ix - 0.35, 8.7 + 0.42, -0.4), "lies"), owned: undefined, price: undefined, name: "the lord's helm", use: (x) => ({ label: "Try on the lord's helm", go: () => { x.sound("knock"); x.say("🪖 Dark, and it smells of the last lord", 2); } }) },
    ...tankards("mugs", Hq, [[-1.85, F + 0.76, -2.6], [-1.6, F + 0.76, -0.9], [-1.9, F + 0.76, 1.3], [1.4, F + 0.76, -2.1], [1.65, F + 0.76, 0.4], [1.4, F + 0.76, 2.6]], "Osbert's best, from Millford"),
    use("throne", "👑", put(Hq, THRONE.x + 1.5, F + 1.2, THRONE.z), 0.4, "Look at the lady's chair", (x) => x.say("👑 Blue cushions. Lady Aveline is at market, as usual", 2.4), { last: true }),
    ...([[-1, -4.2], [-1, 0], [-1, 4.2], [1, -4.2], [1, 0], [1, 4.2]] as const).map(([s, z], i) => use(`banner${i}`, "🚩", put(Hq, s * (4.5 - 0.5), 2.4, z), 0.4, "Touch the banner", (x) => { x.sound("rustle"); x.say(z ? "🚩 A gold square on blue: Aldermere" : "🚩 Red, from a war nobody will talk about", 2.2); }, { quiet: true, reach: 2.6 })),
    ...TOWERS.map((o, i) => use(`flag${i}`, "🚩", { x: o.x, y: LEVEL + DRUM.top + 1.4, z: o.z, yaw: 0 }, 0.35, "Shake out the flag", (x) => { x.sound("rustle"); x.say("🚩 They'll see that from Millford", 1.8); }, { last: true })),
    use("manger", "🌾", put(at(STABLE_AT), 0, 0.8, -2), 1.2, "Fork up some hay", (x) => { x.sound("rustle"); x.say("🐴 Something behind you whickers approval", 1.8); }, { last: true }),
    ...([[24.6, 4.2], [-13.6, -10.2], [-13.6, -17.8], [-10, 6.6], [-10, 13.4]] as const).map(([x, z], i) => { const [a, b] = c(x, z); return use(`brazier${i}`, "🔥", { x: a, y: LEVEL + 1, z: b, yaw: 0 }, 0.35, "Warm your hands", (q) => q.say("🔥 That's better", 1.2), { quiet: true }); }),
    trough("trough", at(CRAIL)), tapFor("tap-well", CWELL[0], LEVEL + 1, CWELL[1], 0.8, (x) => stand("well", x)), tapFor("tap-board", CBOARD.x, LEVEL + 1.4, CBOARD.z, 0.7, (x) => stand("board", x)), tapFor("tap-winch", winch[0], gy + 0.9, winch[1], 0.6, (x) => stand("winch", x)),
  ], show = new OnShow(ID, shown);
  const yard = (x: number, z: number, yaw: number, kind: "target" | "post") => { const [a, b] = c(x, z); return { x: a, z: b, yaw, kind }; };
  return {
    stations, work, gate,
    extras: (): Extra[] => [work, show, show.mark, gate, new Drill([yard(28.6, 8, W, "target"), yard(28.6, 11, W, "target"), yard(28.6, 14, W, "target"), yard(20, 19.6, N, "post"), yard(23.4, 19.6, N, "post")], h), places, new Folk(h, castlefolk(work))],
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
  const jobs: Job[] = [], y = LEVEL + F, walk = LEVEL + WALL.walk;
  const inside = (o: Post, lx: number, lz: number, face: number, j: Omit<Job, "steps">, act: "stand" | "talk" = "stand", up = y) => { const [x, z] = within(o, lx, lz); jobs.push({ ...j, steps: [{ go: [[x, up, z]], act, secs: 1e6, face: o.yaw + face }] }); };
  for (const [room, look] of [["kitchen", COOK], ["armoury", LOOKS.porter]] as const) { const o = ROOMS.find((r) => r.room === room)!, b = benchOf(room, o.hx); inside(o, b.x, b.z, 0.5, { look, name: o.who }); }
  { const [x, z] = within(HALL_AT, THRONE.x, THRONE.z + 0.62); jobs.push({ look: LORD, name: "Lord Aldermere", talk: lordTalk(work), steps: [{ go: [[x, LEVEL + THRONE.y, z]], act: "stand", secs: 40, face: HALL_AT.yaw }, { go: [[x, LEVEL + THRONE.y, z]], act: "talk", secs: 6, face: HALL_AT.yaw }] }); }
  inside(KEEP_AT, KEEP.hx - 2.3, 0.5, 0.2, { look: LADY, name: "Dame Rohese" });
  const way = (x: number, z: number) => c(x, z);
  jobs.push({ look: ODA, name: "Serjeant Oda", steps: [{ go: [way(18, 13)], act: "stand", secs: 22, face: way(28, 11) }, { go: [way(17, 16.4)], act: "talk", secs: 9, face: way(20, 19) }] });
  jobs.push({ look: GUARD, name: "Wulf", steps: [{ go: [way(23, 2.8)], act: "stand", secs: 40, face: E }, { go: [way(23, 2.8)], act: "talk", secs: 5, face: Math.PI }] }, { look: GUARD, name: "Col", steps: [{ go: [way(39, -2.9)], act: "stand", secs: 50, face: E }] });
  // the watch on the wall: along the south side and back
  jobs.push({ look: GUARD, name: "The watch", steps: [{ go: [[C.x - 20, walk, C.z + 26.8]], act: "stand", secs: 14, face: S }, { go: [[C.x + 4, walk, C.z + 26.8]], act: "stand", secs: 9, face: N }, { go: [[C.x + 17, walk, C.z + 26.8]], act: "stand", secs: 12, face: N }] });
  jobs.push({ look: LOOKS.girl, name: "Bess", steps: [{ go: [way(3.4, 6.4)], act: "draw", secs: 8, face: way(2, 6) }, { go: [way(0, 11), way(-4, 14.6)], carry: "jar", act: "stand", secs: 6 }, { go: [way(0, 11)], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.farmerB, name: "The groom", steps: [{ go: [way(17, -15.4)], act: "stand", secs: 16, face: S }, { go: [way(22, -14.4)], act: "hoe", secs: 12, face: S }] });
  return jobs;
}
