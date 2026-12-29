/**
 * What there is to do in the dwarves' hall (dwarfhall.ts is its plan, dwarfhall-shapes.ts what it is made of): the
 * smiths' scale, where ore is sold and a little bought, the forge and its two anvils, the mine and its gold, and the
 * four rune stones. Nobody is at home: the smiths are down at the deep workings, and leave the door on the latch.
 */
import type { Extra } from "../game/layout";
import { Places, onceADay, tradePlace, spot, type PlaceCtx, type Row, type Trade } from "../game/places";
import { OnShow, type Shown } from "../game/shown";
import { BENCH, makeRows, type Bench } from "../game/making";
import { GEAR, isWeapon } from "../game/arms";
import { CARVE, RUNES, carvedRune, knownRune, type Rune } from "../game/runes";
import { ORE } from "./diggings";
import { hallAt } from "./dwarfhall";
import { ANVILS, BARRELS, BARREL_Z, BEDS, BED_Z, BELLOWS, BRAZIERS, CARTS, CART_Z, COAL_AT, GALLERY, GOLD_BOXES, GOLD_Z, HATCH_MINE, HATCH_STORE, HEARTH, IN0, LADDER_UP, RACK, ROOMS, RUNE_STAIR, RUNE_STAIR_UP, SCALE, SEAMS, SHELVES, SLATE, STONES, TABLES, TABLE_Z, TROUGH } from "./dwarfhall-shapes";
import { HANDTOOLS } from "./shown";

/** the smiths' scale: what they pay for, and what they leave out to be bought. The coins go in a box, on trust */
export const smiths: Trade = {
  id: "dwarves", name: "The smiths' scale", icon: "⚖️", who: "an honest box", hours: [0, 24],
  buys: [{ item: CARVE, n: 8, price: 30 }, { item: "Iron", n: 8, price: 18 }, { item: ORE, n: 12, price: 7 }],
  sells: [{ item: "Iron", n: 4 }, { item: "Candles", n: 6 }, { item: "Ale", n: 6 }],
};

/** the rows of a rune stone: learn its rune, then carve it */
export function runeRows(c: PlaceCtx, rune: Rune): Row[] {
  if (!c.has?.(knownRune(rune.id))) return [{ icon: "🪨", name: `The rune of ${rune.name}`, sub: `Trace it till your finger knows it. Carved ${rune.thing ? `into a ${rune.thing}` : "into a weapon"}: ${rune.does}`, btn: "Learn", ok: true, go: () => {
    c.gain?.(knownRune(rune.id)); c.sound("bell"); c.buzz?.(40); c.say(`✨ You know the rune of ${rune.name}. Carving it takes one piece of gold ore, out of the mine`, 4); c.save();
  } }];
  const have = Math.floor(c.bag[CARVE] ?? 0), cost = `takes 1 gold ore (you have ${have})`;
  const carve = (icon: string, name: string, sub: string, id: string, said: string): Row => (c.has?.(id) ? { icon, name, sub: `✓ Carved · ${rune.does}`, btn: "", ok: false, go: () => {} } : { icon, name, sub: `${sub} · ${cost}`, btn: "Carve", ok: have >= 1, go: () => {
    if (!c.take(CARVE, 1)) return;
    c.gain?.(id); c.sound("knock"); c.buzz?.(60); c.say(said, 4); c.save();
  } });
  if (rune.thing) return [carve(rune.icon, `A ${rune.thing} off the shelf`, rune.does, carvedRune(rune.id), `✨ You cut it, and run the gold in. From now on ${rune.does}`)];
  const mine = GEAR.filter(isWeapon).filter((g) => g.price === 0 || c.has?.(g.id));
  return mine.map((g) => carve(g.icon, g.name, rune.does, carvedRune(rune.id, g.id), `✨ Gold in the groove. Your ${g.name.toLowerCase()} does 20% more harm`));
}

type At = { x: number; y: number; z: number };
const at = (x: number, y: number, z: number): At => { const [wx, wy, wz] = hallAt(x, y, z); return { x: wx, y: wy, z: wz }; };
/** which way to look (the walker's own yaw) along the hall's x, against it, along its z and against that */
const LOOK = { in: Math.PI, out: 0, south: Math.PI / 2, north: -Math.PI / 2 };

export function dwarfHall() {
  const G = GALLERY.y, MY = ROOMS.mine.y0, SY = ROOMS.store.y0, RY = ROOMS.runes.y0;
  const scale = tradePlace(smiths, spot(...hallAt(SCALE.x, 0, SCALE.z + 1), 2.2), "The smiths' scale"), places = new Places("dwarves", [scale]);

  const use = (id: string, icon: string, o: At, r: number, label: string, go: (c: PlaceCtx) => void, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, yaw: 0, ...o, r, use: (c) => ({ label, go: () => go(c) }), ...more });
  /** something there is once a day */
  const daily = (id: string, icon: string, o: At, r: number, label: string, go: (c: PlaceCtx) => void, done: string, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, yaw: 0, ...o, r, use: (c, m) => {
    const d = onceADay(c, m, "had");
    return { label, go: () => { if (!d.ready) { c.say(done, 2.2); return; } d.done(); go(c); } };
  }, ...more });
  const climb = (id: string, o: At, label: string, to: At, yaw: number): Shown => use(id, "🪜", o, 0.7, label, (c) => { c.sound("knock"); c.put(to.x, to.y + 0.15, to.z, yaw); }, { reach: 2 });
  const talk = (id: string, icon: string, o: At, r: number, label: string, text: string, more: Partial<Shown> = {}): Shown => use(id, icon, o, r, label, (c) => c.say(text, 4.2), { last: true, ...more });
  /** the casks, the shelves and the scale itself all open the scale's own panel */
  const trade = (id: string, o: At, r: number): Shown => use(id, "⚖️", o, r, "Trade at the scale", (c) => scale.acts(c, places.of(scale.id))[0]!.go(c), { reach: 2.2 });
  const water = (id: string, x: number): Shown => use(id, "💧", at(x, 0.9, BARREL_Z), 0.5, "Drink from the water butt", (c) => { c.sound("pour"); c.drink?.("fill"); c.say("💧 Snowmelt, out of the rock. What you carry is full, too", 2.4); }, { reach: 2.2, last: true });
  const bench = (id: string, o: At, r: number, which: Bench, label: string): Shown => use(id, BENCH[which].icon, o, r, label, (c) => c.panel(`${BENCH[which].icon} The smiths' ${which}`, () => makeRows(c, which)), { reach: 2.4 });
  const tool = (name: keyof typeof HANDTOOLS, x: number): Shown => ({ id: `rack-${name}`, icon: "🔨", name: name === "Tongs" ? "a pair of tongs" : "a hammer", ...at(x, 1.7, IN0 + 0.15), r: 0.35, item: name, n: 1, price: HANDTOOLS[name], one: `You have ${name === "Tongs" ? "tongs" : "a hammer"} already`, back: 0, reach: 2.4 });
  const sleep = (i: number, x: number): Shown => use(`bed${i}`, "🛏️", at(x, G + 0.65, BED_Z), 0.9, "Sleep in a box bed", (c) => {
    if (c.hunger < 12) { c.say("Too hungry to sleep! There's ale on the tables below", 2.2); return; }
    const mid = at(x, G + 0.62, BED_Z), side = at(x, G, BED_Z + 1.2);
    c.sleep({ x: mid.x, z: mid.z, y: mid.y, floor: side.y, head: [0, -1], side: { x: side.x, z: side.z } });
  }, { reach: 2.2 });

  const shown: Shown[] = [
    // ── before the door ──
    talk("slate", "📜", at(-24.4, 1.65, (SLATE.z0 + SLATE.z1) / 2), 0.5, "Read the slate", "📜 “Gone to the deep workings. Take what you pay for. Keep the fire in. Mind the third step. — The Smiths”", { reach: 2.4, last: false }),
    ...BRAZIERS.map((b, i) => use(`brazier${i}`, "🔥", at(b.x, 1.6, b.z), 0.6, "Warm your hands", (c) => { c.rest(1); c.say("🔥 Real heat, off coals that never seem to burn down", 2.4); }, { reach: 2.2, last: true })),
    // ── the trade hall ──
    ...TABLES.map((t, i) => daily(`table${i}`, "🍺", at(t.x, 0.95, TABLE_Z), 0.8, "Drink from a horn cup", (c) => { c.sound("pour"); c.drink?.(25); c.feed(3); c.say("🍺 Small beer, left out for callers", 2.4); }, "Empty. It'll be filled tomorrow", { reach: 2.2 })),
    ...BARRELS.map((x, i) => trade(`cask${i}`, at(x, 0.8, BARREL_Z), 0.5)),
    trade("shelves", at(SHELVES.x + SHELVES.w / 2, 1.3, SHELVES.z), 1.1),
    trade("scale", at(SCALE.x, 1.3, SCALE.z), 0.6),
    ...[-14.4, -10.2, -8.2].map((x, i) => talk(`banner${i}`, "🧵", at(x, 2.05, IN0 + 0.1), 0.6, "Look at the banner", ["🧵 A gold square on teal: a chest, or a door. They're fond of both", "🧵 Red, with the gold worked thick. It smells of forge smoke", "🧵 Teal again. Someone has darned one corner, very neatly"][i]!, { quiet: true, reach: 3.4 })),
    water("butt0", 3.7),
    climb("down-mine", at(HATCH_MINE.x, 0.3, HATCH_MINE.z), "Climb down to the mine", at(HATCH_MINE.x, MY, HATCH_MINE.z), LOOK.north),
    climb("down-store", at(HATCH_STORE.x, 0.3, HATCH_STORE.z), "Climb down to the store", at(HATCH_STORE.x, SY, HATCH_STORE.z), LOOK.in),
    // ── the gallery ──
    ...BEDS.map((x, i) => sleep(i, x)),
    climb("rune-up", at(RUNE_STAIR.x, G + 1.1, IN0 + 0.4), "Climb to the rune room", at(RUNE_STAIR_UP.x, RY, IN0 + 1.3), LOOK.in),
    // ── the forge ──
    bench("hearth", at((HEARTH.x0 + HEARTH.x1) / 2, 1.5, HEARTH.z1), 1.3, "forge", "Smelt iron"),
    ...ANVILS.map((a, i) => bench(`anvil${i}`, at(a.x, 0.9, a.z), 0.5, "anvil", "Make arms and armor")),
    daily("bellows", "💨", at(BELLOWS.x, 1.1, BELLOWS.z), 0.9, "Work the bellows", (c) => { c.sound("knock"); c.feed(-3); c.paid(6); c.say("💨 The fire roars up. A coin drawer clicks open: +6 🪙 for keeping it in", 3); }, "The fire's fine for today", { reach: 2.4 }),
    talk("coal", "🔥", at(COAL_AT.x, 0.4, COAL_AT.z), 0.7, "Throw coal on the fire", "🔥 A shovelful. The hearth takes it with a cough of sparks", { reach: 2.2 }),
    use("trough", "💧", at(TROUGH.x, 0.7, TROUGH.z), 0.9, "Splash your face", (c) => { if (c.can() === "low") { c.fillCan(); return; } c.sound("pour"); c.say("💦 Black with quenching. Cold, though", 2); }, { reach: 2.2, last: true }),
    tool("Hammer", RACK.x - 0.9), tool("Tongs", RACK.x + 0.9),
    water("butt1", 6.5),
    // ── the rune room ──
    ...STONES.map((s, k) => { const r = RUNES[k]!; return use(`stone-${r.id}`, "🪨", at(s.x, RY + 0.36 + s.h * 0.5, s.z + 0.2), 0.6, `Read the stone of ${r.name}`, (c) => c.panel(`🪨 The stone of ${r.name}`, () => runeRows(c, r)), { reach: 2.2 }); }),
    climb("rune-down", at(RUNE_STAIR_UP.x, RY + 1.1, IN0 + 0.4), "Go down to the gallery", at(RUNE_STAIR.x, G, IN0 + 1.3), LOOK.south),
    // ── the store ──
    ...[2.9, 5.7].map((x, i) => daily(`candles${i}`, "🕯️", at(x, SY + 1.4, -7.2), 1, "Take a candle", (c) => { c.give("Candles", 1); c.sound("lift"); c.say("+1 🕯️ One each, the slate says", 2); }, "One each, and you've had yours", { reach: 2.2 })),
    daily("casks", "🍺", at(11, SY + 0.8, -6.4), 1.4, "Draw a horn of ale", (c) => { c.sound("pour"); c.drink?.(35); c.feed(5); c.say("🍺 Brown, thick and very good. You wipe the tap", 2.6); }, "That cask's had enough of you for one day", { reach: 2.4 }),
    ...GOLD_BOXES.map((x, i) => talk(`chest${i}`, "🧰", at(x, SY + 0.7, GOLD_Z), 0.6, "Look in the chest", "🟨 Nuggets to the brim, and a slate: “Counted.” You put the lid back. The mine has gold of its own", { reach: 2, last: false })),
    climb("store-up", at(2.6, SY + 1.1, -0.65), "Climb up", at(HATCH_STORE.x, 0, -1), LOOK.out),
    // ── the mine ──
    climb("mine-up", at(LADDER_UP.x, MY + 1.1, -0.45), "Climb up", at(HATCH_MINE.x, 0, -1), LOOK.in),
    ...CARTS.map((x, i) => daily(`cart${i}`, "🛒", at(x, MY + 0.9, CART_Z), 0.7, "Pick over the cart", (c) => { c.give(ORE, 1); c.sound("knock"); c.say(`+1 ${c.icon(ORE)} iron ore, out of the cart`, 2); }, "Nothing but rock left in this one", { reach: 2.2 })),
    ...SEAMS.map((s, i): Shown => ({ id: `seam${i}`, icon: "⛏️", name: `seam ${i}`, ...at(s.x, MY + 1.3, IN0 + 0.1), r: 1.1, reach: 2.4, use: (c, m) => {
      const d = onceADay(c, m, "dug");
      return { label: s.gold ? "Mine the gold seam" : "Mine the seam", go: () => {
        if (!d.ready) { c.say("Worked out for today", 2); return; }
        if (!c.owns?.("pick")) { c.say("⛏️ You need a pick. Make one: 🎒 ▸ Make", 2.6); return; }
        if (c.hunger < 6) { c.say("Too hungry to swing a pick", 1.8); return; }
        d.done(); c.wield?.("pick"); c.sound("knock"); c.buzz?.(30); c.feed(-2);
        const item = s.gold ? CARVE : ORE, n = s.gold ? 1 : 3;
        c.give(item, n); c.say(`+${n} ${c.icon(item)} ${item.toLowerCase()}`, 2.2);
      } };
    } })),
  ];
  const show = new OnShow("dwarves", shown);
  return { shown, extras: (): Extra[] => [show, show.mark, places] };
}
