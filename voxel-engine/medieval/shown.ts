/**
 * What is on display in Lakeby and what can be done with it (game/shown.ts): the goods on every stall and shelf are
 * for sale, the smith's and the carpenter's tools too, and the forge, the loom, the kegs, the chests and the plough are
 * there to be used. Where the loose things lie comes with the models they lie on (loose.ts, rooms.ts); `WHAT` says what
 * each is. A new town hands its own houses, stalls and trades to the same functions.
 */
import { priceOf } from "../game/economy";
import { DEAR, choreOf, isOpen, onceADay, type Marks, type PlaceAct, type PlaceCtx, type Trade } from "../game/places";
import type { Shown } from "../game/shown";
import { PI } from "../island/med-kit";
import { inHall, inTower, lid, banner, onJetty, onStall, plough, stook, cabbage, type Goods, type Loose } from "./loose";
import { front } from "./longhouse";
import { ARMOR_STANDS, looseIn, type Room } from "./rooms";
import { gearOf } from "../game/arms";
import { BENCH, makeRows, type Bench } from "../game/making";
import { gearMesh } from "../farm/armory";
import { type TownHouse } from "./kit";
import { armed } from "./wares";

type H = (x: number, z: number) => number;
type At = { x: number; y: number; z: number; yaw: number };
export type ShownHouse = TownHouse & { x: number; z: number; yaw: number; room: Room; who: string; shed?: 1 | -1 };
/** the trades a town's things belong to, by where they stand, and what each trade remembers (its odd job is done once a day, wherever you ask) */
export type Trades = { smith: Trade; baker: Trade; weaver: Trade; carpenter: Trade; herbs: Trade; greens: Trade; inn: Trade; marks(t: Trade): Marks };

/** what a thing off a table costs: never less than anyone would give for it again (these are dearer: some days the market is short of them) */
const DEARER: Record<string, number> = { Wool: 24, Fish: 12, Apple: 7 };
export const priced = (item: string) => DEARER[item] ?? Math.ceil(priceOf(item) * DEAR);
/** the tools a craftsman sells off his wall, and what they cost */
export const HANDTOOLS = { Hammer: 9, Tongs: 8, Plane: 12 } as const;
/** everything sold off a table or a shelf, and its price (check.ts) */
export const SOLD: Record<string, number> = {};
export const sale = (item: string, price = priced(item)) => { if (!(item in HANDTOOLS)) SOLD[item] = price; return price; };

const shut = (t: Trade) => (c: PlaceCtx) => (isOpen(t, c.clock().hour) ? null : `${t.who} opens again at ${t.hours[0]}:00`);
const place = (at: At, x: number, y: number, z: number, yaw = 0): At => { const c = Math.cos(at.yaw), s = Math.sin(at.yaw); return { x: at.x + x * c + z * s, y: at.y + y, z: at.z - x * s + z * c, yaw: at.yaw + yaw }; };
/** take so many of a thing and make another of it */
const make = (c: PlaceCtx, from: string, n: number, to: string, k: number, sound: string, said: string) => {
  if (!c.take(from, n)) { c.say(`That takes ${n} ${from.toLowerCase()}`, 1.8); return; }
  c.give(to, k); c.feed(-2); c.sound(sound); c.say(said, 1.8);
};

/** goods for sale: what the button says, the thing you get, whose they are */
const goods = (t: Trade, item: string, name: string, icon: string, r = 0.14, up = 0.08): Partial<Shown> => ({ item, name, icon, r, up, price: sale(item), shut: shut(t) });
const tool = (t: Trade, item: keyof typeof HANDTOOLS, name: string, icon: string, up: number, where: string, does: string): Partial<Shown> => ({ ...goods(t, item, name, icon, 0.18, up), price: HANDTOOLS[item], said: `${icon} Yours. Try it ${where}`, one: `You have ${name}. ${does}` });
const FORGE = "With hammer and tongs you can make arrows, arms and armor at the anvil";

/** what a jar on the mantel or a chest by the door holds in each home: [in the jar, in the chest] */
const HOMES: Record<string, { jar: string; chest: [string, number, string] }> = {
  Agnes: { jar: "Dried herbs", chest: ["Wool", 2, "“Take the wool, dear. My eyes are past knitting.”"] }, Joan: { jar: "Salt", chest: ["Pumpkin seeds", 3, "“Seeds from last year's best. Plant them somewhere sunny.”"] },
  Wat: { jar: "Dried fish", chest: ["Arrow", 6, "“I've no more use for arrows. Shoot straight.”"] }, Cecily: { jar: "Basil", chest: ["Strawberry runners", 3, "“My strawberries run everywhere. Have some.”"] },
  Avice: { jar: "Dried herbs", chest: ["Pottery", 1, "“One jug too many. Ysolt keeps giving me them.”"] }, Dunstan: { jar: "Dried fish", chest: ["Arrow", 6, "“From when I was a bowman at the castle. Mind the points.”"] },
  Meriel: { jar: "Honey", chest: ["Tulip bulbs", 3, "“Put them in before the frost, and don't tell my neighbour.”"] }, Gervase: { jar: "Salt", chest: ["Leather", 1, "“For a pair of boots I never got round to.”"] },
  Edony: { jar: "Basil", chest: ["Candles", 2, "“The nights are long out here. Take some light with you.”"] }, Ralf: { jar: "Salt", chest: ["Wood", 5, "“Good dry oak. I've a shed full.”"] },
  Sabina: { jar: "Dried herbs", chest: ["Wool", 2, "“From my sister's sheep. She has too many opinions, and too many sheep.”"] }, Walter: { jar: "Honey", chest: ["Pumpkin seeds", 3, "“They'll take over the garden. You've been warned.”"] },
  Marjory: { jar: "Salt", chest: ["Rope", 1, "“My husband's. He has gone off knots.”"] }, Tobias: { jar: "Dried herbs", chest: ["Spices", 1, "“Fell off a ship. That's my story.”"] },
  Lettice: { jar: "Honey", chest: ["Salt fish", 2, "“Take them, please. It's all we ever eat.”"] }, Barnaby: { jar: "Dried fish", chest: ["Arrow", 6, "“For the gulls. I never hit one.”"] }, Emmot: { jar: "Salt", chest: ["Wine", 1, "“The captain gave it me for sewing his buttons on.”"] },
  Alard: { jar: "Salt", chest: ["Hide", 1, "“A good deer hide. It's only feeding moths here.”"] }, Simon: { jar: "Honey", chest: ["Cloth", 1, "“Bought too much for the curtains. It's yours.”"] },
};
const KEGS = [["ale", "🍺"], ["cider", "🍏"], ["mead", "🍯"], ["perry", "🍐"]] as const, MUG = 2;
const drink = (c: PlaceCtx, what: string, icon: string, who: string) => ({ label: `Drink ${what} · ${MUG} 🪙`, icon, go: () => {
  if (!c.pay(MUG)) { c.say(`A mug is ${MUG} 🪙`, 1.8); return; }
  c.feed(4); c.drink?.(30); c.sound("pour"); c.say(`${icon} ${who}'s ${what}. That goes down well`, 1.8);
} });
const chore = (T: Trades, t: Trade, label: string) => (c: PlaceCtx) => { const j = choreOf(c, t, T.marks(t)); return j && { icon: t.chore!.icon, label, go: () => { const no = shut(t)(c); if (no) c.say(no, 2); else if (!j.ready) c.say("Done for today. Come back tomorrow", 1.8); else if (!j.fit) c.say("Too hungry for hard work", 1.8); else j.go(); } }; };

/** a craftsman's bench: what can be made at it (game/making.ts) */
const bench = (at: Bench, label: string) => (c: PlaceCtx) => ({ label, go: () => c.panel(`${BENCH[at].icon} ${BENCH[at].name}`, () => makeRows(c, at)) });
/** loose things made usable: each by what it is, in the space of `at` */
function listed(id: string, at: At, l: readonly Loose[], what: (o: Loose, i: number) => Partial<Shown>): Shown[] {
  return l.map((o, i) => ({ id: `${id}/${o.what}${i}`, icon: "📦", name: o.what, ...place(at, o.x, o.y, o.z, o.yaw), tris: o.tris, ...what(o, i) }));
}
const GOODS = (T: Trades): Record<Goods, Partial<Shown>> => ({
  bread: goods(T.baker, "Bread", "a loaf", "🍞"), apple: goods(T.greens, "Apple", "an apple", "🍎", 0.07, 0.045), cabbage: goods(T.greens, "Cabbage", "a cabbage", "🥬"), cloth: goods(T.weaver, "Cloth", "a bolt of cloth", "🧵", 0.2, 0.1),
});
/** what lies on a stall */
export const stallGoods = (id: string, at: At, what: Goods, T: Trades) => listed(id, at, onStall(what), () => GOODS(T)[what]);
/** ... and on the market hall's tables */
export const hallGoods = (id: string, at: At, T: Trades) => listed(id, at, inHall(), (o) => GOODS(T)[o.what as Goods]);

/** a piece of armor or a weapon as a thing to show: its model without the last of its seven floats a vertex */
const gearTris = (id: string) => { const m = gearMesh(id), out: number[] = []; for (let i = 0; i < m.length; i += 7) out.push(m[i]!, m[i + 1]!, m[i + 2]!, m[i + 3]!, m[i + 4]!, m[i + 5]!); return out; };
/** the smith's arms on his walls, shelves and stands, at the prices of game/arms.ts: gone from there once they are yours */
function armsAt(id: string, o: ShownHouse, at: At, t: Trade): Shown[] {
  const ix = o.hx - PI, iz = o.hz - PI, F = 0.2, out: Shown[] = [], [s0, s1, s2] = ARMOR_STANDS(o), Q = Math.PI / 2;
  const add = (gear: string, x: number, y: number, z: number, yaw: number, up: number, r: number) => {
    const g = gearOf(gear)!, n = g.name.toLowerCase(), some = /greaves$/.test(gear);
    out.push({ id: `${id}/${gear}`, icon: g.icon, name: some ? n : `a ${n}`, ...place(at, x, F + y, z, yaw), tris: gearTris(gear), up, r, price: g.price, owned: gear, single: true, back: 0, far: 14, shut: shut(t) });
  };
  // right of the door: long things and heavy ones; left of it: bows and shields
  add("war-axe", 0.7, 1.15, iz - 0.08, Q, 0.3, 0.16); add("mace", 0.98, 1.15, iz - 0.13, 0, 0.3, 0.16); add("longsword", 1.2, 0.95, iz - 0.08, 0, 0.35, 0.16); add("boar-spear", 1.42, 0.86, iz - 0.08, 0, 0.5, 0.14); add("winged-spear", 1.62, 0.96, iz - 0.08, 0, 0.5, 0.14);
  add("round-shield", -0.95, 1.72, iz - 0.09, 0, 0, 0.3); add("heater-shield", -0.95, 1.05, iz - 0.09, 0, 0, 0.26); add("horn-bow", -1.38, 1.3, iz - 0.07, -Q, 0, 0.2); add("longbow", -1.62, 1.3, iz - 0.07, -Q, 0, 0.2);
  // the shelves by the window, and the stands
  ["kettle-hat", "mail-coif", "great-helm"].forEach((g, k) => add(g, ix - 0.21, 0.8, -0.35 + k * 0.42, Q, 0.14, 0.18));
  ["leather-greaves", "steel-greaves"].forEach((g, k) => add(g, ix - 0.21, 0.25, -0.25 + k * 0.6, Q, 0.2, 0.22));
  [["gambeson", s0], ["hauberk", s1], ["coat-of-plates", s2]].forEach(([g, s]) => { const p = s as { x: number; z: number; yaw: number }; add(g as string, p.x, 0.38, p.z, p.yaw, 0.4, 0.34); });
  return out;
}

/** what is in a house, on its ground floor (`at`: the floor's house, its y the ground) */
export function houseThings(id: string, o: ShownHouse, at: At, T: Trades): Shown[] {
  const L = -(o.hx - PI), ix = -L, iz = o.hz - PI, F = 0.2, home = HOMES[o.who], out: Shown[] = [];
  const fixed = (k: string, x: number, y: number, z: number, more: Partial<Shown> & Pick<Shown, "use">) => out.push({ id: `${id}/${k}`, icon: "📦", name: k, ...place(at, x, F + y, z), r: 0.3, ...more });
  out.push(...listed(id, at, looseIn(o.room, o), (l, i): Partial<Shown> => {
    switch (l.what) {
      case "loaf": return goods(T.baker, "Bread", "a loaf", "🍞");
      case "wool": return goods(T.weaver, "Wool", "a ball of wool", "🧶", 0.18, 0.14);
      case "herb-jar": return i % 3 === 2 ? goods(T.herbs, "Salt", "a jar of salt", "🧂", 0.1, 0.09) : goods(T.herbs, "Dried herbs", "a jar of herbs", "🍃", 0.1, 0.09);
      case "bunch": return goods(T.herbs, "Dried herbs", "a bunch of herbs", "🍃", 0.16, -0.16);
      case "plank": return { ...goods(T.carpenter, "Planks", "a plank", "🪚", 0.3, 0.03), reach: 2.2 };
      case "hammer": return tool(T.smith, "Hammer", "a hammer", "🔨", -0.1, "at the anvil", FORGE);
      case "tongs": return tool(T.smith, "Tongs", "tongs", "🗜️", -0.25, "at the anvil", FORGE);
      case "plane": return tool(T.carpenter, "Plane", "a plane", "🪵", 0.06, "on the bench", "At this bench you can make planks, bows, shields and chests");
      case "tankard": return { r: 0.12, up: 0.07, use: (c) => drink(c, "small beer", "🍺", o.who) };
      case "mantel-jar": return { icon: "🏺", r: 0.12, up: 0.09, use: (c, m) => ({ label: "Look in the jar", go: () => {
        // (one jar of the three has something in it, and a different one tomorrow)
        const d = onceADay(c, m, "looked"), full = home && (Math.floor(c.clock().day) + o.seed) % 3 === i;
        c.sound("rustle");
        if (full && d.ready) { d.done(); c.give(home.jar, 1); c.say(`🏺 ${home.jar}. “Help yourself,” says ${o.who}`, 2); } else c.say(full ? "🏺 Empty now" : ["🏺 Buttons and a bent pin", "🏺 A dead moth", "🏺 It smells of cloves"][i]!, 1.6);
      } }) };
      case "lid": return { icon: "🧰", r: 0.35, up: 0, secs: 4, tris: (on) => lid(0.74, 0.49, on), use: (c, m) => ({ label: "Open the chest", go: () => {
        c.sound("knock");
        if (home && !m.get("had")) { m.set("had", 1); const [k, n, said] = home.chest; c.give(k, n); c.say(`🧰 ${said}`, 3); } else c.say(`🧰 ${o.who}'s blankets, neatly folded`, 1.8);
      } }) };
    }
    return {};
  }));
  // a longhouse's own things: the shields along its front, the winter's wood under the lean-to
  if (o.roof === "turf") front(o.hx, o.hz, o.floors, o.door).shields.forEach((q, k) => fixed(`shield${k}`, q.x, q.y - F, q.z, { icon: "🛡️", r: q.r, quiet: true, reach: 2.6, use: (c) => ({ label: "Knock on the shield", go: () => { c.sound("knock"); c.say(`🛡️ Tock. ${o.who} paints it again every spring`, 2); } }) }));
  if (o.shed) fixed("woodpile", o.shed * (o.hx + 0.55), 0.45, 0.1, { icon: "🪓", r: 0.7, reach: 2.4, use: (c, m) => { const d = onceADay(c, m, "split"); return { label: d.ready ? "Split some firewood" : "Look at the woodpile", go: () => { if (d.ready) { d.done(); c.sound("knock"); c.give("Wood", 2); c.say(`🪓 +2 Wood. “Stack the rest,” says ${o.who}`, 2.2); } else c.say("🪵 Enough split for today", 1.6); } }; } });
  if (o.room === "home" && o.floors === 1) {
    const x = ix - 0.5, z = -iz + 1.02, b = place(at, x, F, z), side = place(at, x - 0.85, F, z), head = place({ x: 0, y: 0, z: 0, yaw: at.yaw }, 0, 0, -1);
    fixed("bed", x, 0.45, z, { icon: "🛏️", r: 0.5, last: true, use: (c) => ({ label: "Rest on the bed · 4 🪙", go: () => {
      if (c.hunger < 12) { c.say("Too hungry to sleep!", 1.8); return; }
      if (!c.pay(4)) { c.say(`${o.who} asks 4 🪙 for the bed`, 1.8); return; }
      c.sleep({ x: b.x, z: b.z, y: b.y + 0.47, floor: b.y, head: [head.x, head.z], side: { x: side.x, z: side.z } });
    } }) });
  } else if (o.room === "smithy") {
    out.push(...armsAt(id, o, at, T.smith));
    fixed("forge", L + 0.55, 0.85, 0.35, { r: 0.5, use: (c) => ((c.bag["Iron ore"] ?? 0) >= 1 ? bench("forge", "Smelt iron")(c) : chore(T, T.smith, "Work the bellows")(c)) });
    fixed("anvil", L + 1.55, 0.76, 1.55, { icon: "⚒️", use: bench("anvil", "Make arms and armor") });
  } else if (o.room === "inn") {
    KEGS.forEach(([what, icon], k) => fixed(`keg${k}`, L + 0.6, 0.57, -0.42 + k * 0.6, { icon, r: 0.27, use: (c) => drink(c, what, icon, o.who) }));
  } else if (o.room === "weaver") {
    fixed("loom", L + 0.4, 1.1, 0.45, { icon: "🧵", r: 0.6, use: (c) => ((c.bag.Wool ?? 0) >= 3 ? { label: "Weave cloth from 3 wool", go: () => make(c, "Wool", 3, "Cloth", 1, "rustle", "🧵 A bolt of cloth, and hardly a crooked thread") } : (c.bag.Down ?? 0) >= 8 ? { label: "Weave cloth from 8 down", go: () => make(c, "Down", 8, "Cloth", 1, "rustle", "🧵 A bolt of bog-cotton cloth, soft as a cloud") } : (c.bag.Nettles ?? 0) >= 10 ? { label: "Weave cloth from 10 nettles", go: () => make(c, "Nettles", 10, "Cloth", 1, "rustle", "🧵 A bolt of nettle cloth, and not a sting left in it") } : chore(T, T.weaver, "Card the wool")(c)) });
  } else if (o.room === "carpenter") {
    fixed("bench", L + 0.45, 0.95, 1.05, { icon: "🪚", r: 0.35, use: (c) => ((c.bag.Plane ?? 0) >= 1 ? bench("wood", "Work at the bench")(c) : chore(T, T.carpenter, "Saw planks")(c)) });
    fixed("shavings", L + 1.2, 0.03, 0.6, { icon: "🧹", r: 0.4, last: true, use: (c, m) => { const d = onceADay(c, m, "swept"); return d.ready ? { label: "Sweep the shavings", go: () => { d.done(); c.sound("rustle"); c.paid(2); c.say("🧹 Piers flips you two coins", 1.8); } } : null; } });
  } else if (o.room === "bakery") {
    fixed("table", 0.6, 0.78, 0.4, { r: 0.5, last: true, use: chore(T, T.baker, "Knead the dough") });
  }
  if (o.sign) { // the painted board over the door
    const t = ({ smithy: T.smith, bakery: T.baker, weaver: T.weaver, inn: T.inn, carpenter: T.carpenter, herbs: T.herbs } as Partial<Record<Room, Trade>>)[o.room];
    if (t) fixed("sign", -o.hx + 0.35, 2.03, o.hz + 0.63, { icon: t.icon, r: 0.4, reach: 2.6, quiet: true, use: (c) => ({ label: "Read the sign", go: () => c.say(`${t.icon} ${t.name} · ${t.who} · ${t.hours[1] - t.hours[0] >= 24 ? "always open" : `open ${t.hours[0]}:00 to ${t.hours[1]}:00`}`, 2.4) }) });
  }
  return out;
}

/** the watchtower's spears, chest and banner (`at`: its foot) */
export function towerThings(id: string, at: At): Shown[] {
  const ii = 2.755 - PI;
  return listed(id, at, inTower(ii, 10), (l): Partial<Shown> => {
    if (l.what === "spear") return { icon: "🔱", name: "a boar spear", tris: armed("spear", "boar-spear", at, "stood").tris, up: 1.3, r: 0.22, owned: "boar-spear", back: 1e9, said: "🔱 A boar spear. The watchman nods: “Bring it back in one piece.”" };
    if (l.what === "guard-lid") return { icon: "🧰", up: 0, r: 0.45, secs: 4, tris: (on) => lid(0.96, 0.61, on), use: (c, m) => ({ label: "Open the watch's chest", go: () => {
      const d = Math.floor(c.clock().day) + 1, last = m.get("had");
      c.sound("knock"); if (!last || d - last >= 3 || d < last) { m.set("had", d); c.give("Arrow", 4); c.say("🧰 Four arrows the watch can spare", 2); } else c.say("🧰 Nothing to spare today", 1.6);
    } }) };
    return { icon: "🚩", r: 0.3, up: 1.3, far: 160, keeps: true, reach: 2.4, tris: (furled) => banner(!furled), use: (c) => ({ label: "Haul on the banner", go: () => { c.sound("rustle"); c.say("🚩 They'll see that from the far shore", 1.8); } }) };
  });
}

/** the box at a jetty's end */
export const jettyFish = (id: string, at: At, len: number) => listed(id, at, onJetty(len), () => ({ item: "Fish", name: "a fresh fish", icon: "🐟", r: 0.12, up: 0.03, price: sale("Fish") }));
/** the trough by a hitching rail */
export const trough = (id: string, at: At): Shown => ({ id, icon: "🪣", name: "the trough", ...place(at, 0, 0.42, 0.68), r: 0.5, last: true, use: (c) => (c.can() === "low" ? { label: "Fill the can", go: () => c.fillCan() } : { label: "Splash your face", go: () => { c.sound("pour"); c.say("💦 Cold! The horses look on", 1.6); } }) });
/** something that stands there already, whose own button does it: a tap on it does the same */
export const tapFor = (id: string, x: number, y: number, z: number, r: number, act: (c: PlaceCtx) => PlaceAct | undefined): Shown => ({ id, icon: "📦", name: id, x, y, z, r, quiet: true, use: (c) => { const a = act(c); return a ? { icon: a.icon, label: a.label, go: () => a.go(c) } : null; } });

type Rect = { x0: number; z0: number; x1: number; z1: number };
/** a cut field: stooks of wheat in two rows, free for the gleaning */
export function stooks(id: string, r: Rect, h: H): Shown[] {
  const out: Shown[] = [];
  for (let k = 0; k < 6; k++) { const x = r.x0 + ((k + 0.5) / 6) * (r.x1 - r.x0), z = r.z0 + (r.z1 - r.z0) * (k % 2 ? 0.7 : 0.3); out.push({ id: `${id}/${k}`, icon: "🌾", name: "a sheaf of wheat", x, y: h(x, z), z, yaw: k, tris: stook(), item: "Wheat", n: 2, seasons: ["summer", "autumn"], r: 0.5, up: 0.6, far: 130, reach: 2.2 }); }
  return out;
}
/** a green field: cabbages left after the harvest */
export function leftGreens(id: string, r: Rect, h: H): Shown[] {
  return [...Array(8).keys()].map((k) => { const x = r.x0 + ((k + 0.5) / 8) * (r.x1 - r.x0), z = r.z0 + (r.z1 - r.z0) * [0.25, 0.7, 0.45][k % 3]!; return { id: `${id}/${k}`, icon: "🥬", name: "a cabbage", x, y: h(x, z), z, yaw: k, tris: cabbage(), item: "Cabbage", r: 0.2, up: 0.1, far: 70, seasons: ["summer", "autumn", "winter"] }; });
}
/** a ploughed field, the plough standing in it: a day's furrow for a day's coins */
export const ploughIn = (id: string, r: Rect, h: H): Shown => {
  const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
  return { id, icon: "🐂", name: "the plough", x, y: h(x, z), z, yaw: Math.PI / 2, tris: plough(), r: 0.7, up: 0.5, far: 130, reach: 2.4, use: (c, m) => { const d = onceADay(c, m, "row"); return { label: "Plough a furrow", go: () => {
    if (!d.ready) { c.say("Enough for one day. The field can wait", 1.8); return; }
    if (c.hunger < 18) { c.say("Too hungry for the plough", 1.8); return; }
    d.done(); c.feed(-12); c.sound("knock"); c.paid(9); c.say("🐂 Straight as a rule, nearly. +9 🪙", 2.2);
  } }; } };
};
