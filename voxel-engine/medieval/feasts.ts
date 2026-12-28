/**
 * The realm's year: four seasons, and at the end of each a feast in another place, so there is always one to travel to.
 * The old Norse feasts are kept without offerings, and the church keeps Easter and Christmas alongside them.
 *
 *   spring  Spring Gathering  Aldermere Castle: a maypole in the yard, and the Silver Arrow: six arrows at the butts.  Easter
 *   summer  Lake Fair         Lakeby's green, at midsummer: the biggest fish out of the lake
 *   autumn  Winter Nights     Millwath, on the meadow by the mill road: winter is at the door. The hunt, for the most game
 *   winter  Yule              Saltwick's quay: a bonfire in the snow, vows sworn aloud, and the Winter Cup.  Christmas
 *
 * The feasts themselves (the fair, the dance, the contests, the news of them) are the islands': game/festivals.ts and
 * island/chain/fair.ts. Here is what they are in this land, where they stand, and what there is to do at one besides.
 * From the day before, every town's notice board has things to bring to it (`FEAST_WORK`, game/errands.ts).
 * A vow sworn at the Yule fire is a quest (`VOWS`, quests.ts). The church's service on the two holy days is millford-life.ts.
 */
import { DECOR } from "../game/decor";
import { FESTS, ISLE_TITLE, festHere, type ContestSpec, type Fest } from "../game/festivals";
import type { FeastWork, Stop } from "../game/errands";
import type { Extra, ExtraCtx, FairSpot } from "../game/layout";
import { Places, onceADay, spot, type Marks, type Place, type PlaceAct, type PlaceCtx } from "../game/places";
import { SEASONS, year } from "../game/seasons";
import { OnShow, type Shown } from "../game/shown";
import { priceOf } from "../game/economy";
import { BUTTS, FAIR as CASTLE_FAIR } from "./castle";
import { FAIR as MILL_FAIR, O } from "./millford";
import { FAIR as PORT_FAIR, O as P } from "./saltmouth";
import { tapFor } from "./shown";
import { MILLFORD, REALM, SALTMOUTH, TOWN, TOWN2, TOWN3 } from "./terms";
import { FAIR } from "./town";
import type { H } from "./town-life";

export const ALDERMERE = "aldermere", CASTLE_NAME = "Aldermere Castle";
/** where each place holds its feast */
export const FAIRS: Record<string, FairSpot> = { [REALM]: { ...FAIR, yaw: 0 }, [MILLFORD]: MILL_FAIR, [SALTMOUTH]: PORT_FAIR, [ALDERMERE]: CASTLE_FAIR };

// ── the seasons, as they are told here ── (they turn late in the last night: Yule has snow, the Spring Gathering its blossom)
year.turn = 1.5 / 48;
const TELL: Record<string, string> = {
  spring: "Spring: blossom on the trees. The bears are awake, and the deer are lean", summer: "Summer: long warm days, and the hunters are well fed",
  autumn: "Autumn: the leaves are turning, and the deer and boar are fat. The best hunting of the year", winter: "Winter: snow, few deer, thick hides, and hungry wolves",
};
for (const s of SEASONS) s.tell = TELL[s.id]!;

// ── the feasts ──
ISLE_TITLE[ALDERMERE] = CASTLE_NAME;
const cup = (words: ContestSpec["words"], o: Omit<ContestSpec, "words" | "fee">): ContestSpec => ({ ...o, fee: 5, words });
const NEW: Record<string, Partial<Fest>> = {
  blossom: { name: "Spring Gathering", isle: ALDERMERE, market: MILLFORD, where: "the castle yard", tell: "It is Easter, which the church at Millwath keeps, and the jarl opens his gates: a maypole, and a silver arrow for the best archer", middle: "maypole", folk: { stall: "Linnet", judge: "Old Gawen", plays: "Robin" },
    contest: cup({ icon: "🏹", doing: "shooting for", rule: "Six arrows at the butts, from behind the rope. Ten for the gold, seven for the red, five, three, and one for hitting straw at all.", how: "Six arrows at the butts by the south wall, from behind the rope: come any time", prizes: "First: 60 coins and the silver arrow. Second: 30 coins and the bright arrow. Third: 15, and the plain one, which flies just as well." },
      { id: "archery", name: "Silver Arrow", kind: "points", sport: "archery", shots: 6, stand: 11.5, at: { x: BUTTS[1]![0], z: BUTTS[1]![1], r: 34 }, from: 8, to: 17, rivals: ["Col", "Wulf", "Serjeant Oda"] }) },
  derby: { name: "Lake Fair", isle: REALM, where: "Lakeby's green", tell: "Midsummer: the biggest fish out of the lake wins a cup, then a dance on the green", middle: "kettle", folk: { stall: "Averil", judge: "Old Torkel", plays: "Robin" } },
  vintage: { name: "Winter Nights", bare: true, icon: "🌾", isle: MILLFORD, where: "the meadow east of Millwath's square", tell: "The last sheaf is in and winter is at the door: a hunt by day, a long table, and dancing till late", middle: "sheaf", folk: { stall: "Goody Marl", judge: "Aldous the reeve", plays: "Robin" }, colours: ["#c0452f", "#e0b43c", "#6f8f3a", "#f3efe6"],
    contest: cup({ icon: "🏹", doing: "hunting in", rule: "The most game wins: two for a goat, three for a hind, four for a boar, five for a stag, and more for anything that bites.", how: "Bring down all the game you can within a mile of Millwath, with any weapon,", prizes: "First: 60 coins and the golden horn. Second: 30 and the silver one. Third: 15 and the bronze. The meat is yours, whoever wins." },
      { id: "hunt", name: "Harvest Hunt", kind: "points", sport: "hunt", at: { x: O.x, z: O.z, r: 1600 }, from: 7, to: 16, rivals: ["Perrin", "Amice", "Drew"] }) },
  lantern: { name: "Yule", bare: true, icon: "🕯️", isle: SALTMOUTH, where: "Saltwick's quay", tell: "Yule, and Christmas at the church in Millwath: the Winter Cup for the most fish from the sea, then a bonfire in the snow and vows sworn aloud", middle: "bonfire", folk: { stall: "Sabina", judge: "Captain Rolf", plays: "Robin" } },
};
for (const f of FESTS) Object.assign(f, NEW[f.id]);
const fest = (id: string) => FESTS.find((f) => f.id === id)!;
Object.assign(fest("derby").contest!, { name: "Lake Fair cup", rivals: ["Old Wat", "Hugh", "Maud"], at: { x: 0, z: 60, r: 600 }, words: { icon: "🎣", doing: "fishing for", rule: "The biggest single fish wins.", how: "Land the biggest fish you can out of the lake", prizes: "First: 60 coins, the gold cup, and I'll have your best fish mounted for your wall. Second: 30 and the silver cup. Third: 15 and the bronze. Fish anywhere in the lake; I hear about every catch!" } } satisfies Partial<ContestSpec>);
Object.assign(fest("lantern").contest!, { name: "Winter Cup", rivals: ["Old Noll", "Hamond", "Gunnora"], sea: true, at: { x: P.x + 60, z: P.z + 60, r: 700 }, words: { icon: "🎣", doing: "fishing for", rule: "Whoever lands the most fish wins.", how: "Land as many fish as you can off the quay, or from a boat near the port", prizes: "First: 60 coins, the winter cup, and I'll have your best fish mounted for your wall. Second: 30 and the silver cup. Third: 15 and the bronze. Off the quay or out of a boat, it's all one to me." } } satisfies Partial<ContestSpec>);

// ── what is won, bought and kept ──
const redo = (id: string, o: Partial<(typeof DECOR)[number]>) => Object.assign(DECOR.find((d) => d.id === id)!, o);
redo("wreath", { name: "Spring wreath", blurb: "Hawthorn blossom woven on willow" }); redo("derby-reel", { name: "Old reel on a board", blurb: "It landed the winner, forty years ago" });
redo("amphora", { name: "Feast jug", icon: "🏺", blurb: "Reapers dancing round it, waist high" }); redo("lantern-string", { name: "String of lanterns", blurb: "They glow at night" });
const kept = (id: string, name: string, f: string, where: string, season: string) => redo(id, { name, hint: `Dance at ${f} (${season}, ${where})`, blurb: `From ${f}` });
kept("garland", "Flower garland", "the Spring Gathering", CASTLE_NAME, "spring"); kept("rosette", "Lake Fair rosette", "the Lake Fair", TOWN, "summer"); kept("wine-cup", "Winter Nights cup", "Winter Nights", TOWN2, "autumn"); kept("lantern", "Yule lantern", "Yule", TOWN3, "winter");
const PLACES = [["gold", "Win", "🥇"], ["silver", "Come second in", "🥈"], ["bronze", "Come third in", "🥉"]] as const;
for (const [id, what, names] of [["archery", "the Silver Arrow at the castle's Spring Gathering", ["Silver arrow", "Bright arrow", "Plain arrow"]], ["hunt", "the Harvest Hunt at Millwath", ["Golden horn", "Silver horn", "Bronze horn"]]] as const) PLACES.forEach(([k, how, icon], i) => {
  if (!DECOR.some((d) => d.id === `${id}-${k}`)) DECOR.push({ id: `${id}-${k}`, name: names[i]!, icon, slot: "shelf", collect: "trophy", hint: `${how} ${what}`, blurb: ["Best of them all, that day", "Second, and closer than it sounds", "Third, and glad of it"][i]! });
});

// ── on the notice boards ──
const at = (isle: string, k: "food" | "stall") => { const s = FAIRS[isle]!, d = s.r + (s.gap ?? 3.4) - (k === "food" ? 0.2 : 0), v = s.at?.[k] ?? (k === "food" ? [-0.97, 0.24] : [0, -1]), l = Math.hypot(v[0]!, v[1]!); return { x: s.x + (v[0]! / l) * d, z: s.z + (v[1]! / l) * d }; };
/** the doors feast work goes to: each feast's own table */
export const feastStops = (h: H): Stop[] => FESTS.map((f) => { const p = at(f.isle, "food"); return { id: `${f.isle}/feast`, who: `${f.name}'s table`, what: `The feast's table, ${f.isle === ALDERMERE ? "in" : "on"} ${f.where}`, x: p.x, y: h(p.x, p.z), z: p.z, feast: true }; });
const bring = (item: string, n: number, far = 24) => ({ item, n, pay: Math.round(priceOf(item) * n * 1.4) + far });
const LISTS: Record<string, Record<string, { item: string; n: number; pay: number }[]>> = {
  blossom: { [ALDERMERE]: [bring("Egg", 10, 8), bring("Strawberries", 8, 8)], [MILLFORD]: [bring("Ale", 4)], [REALM]: [bring("Bread", 6)], [SALTMOUTH]: [bring("Wine", 2)] },
  derby: { [REALM]: [bring("Grilled fish", 4, 8), bring("Carrot", 10, 8)], [MILLFORD]: [bring("Ale", 5)], [ALDERMERE]: [bring("Ale", 3)], [SALTMOUTH]: [bring("Salt fish", 4)] },
  vintage: { [MILLFORD]: [bring("Roast meat", 4, 8), bring("Apple", 10, 8)], [REALM]: [bring("Bread", 6)], [ALDERMERE]: [bring("Wild meat", 6)], [SALTMOUTH]: [bring("Wine", 2)] },
  lantern: { [SALTMOUTH]: [bring("Hunter's stew", 1, 8), bring("Wood", 16, 8)], [MILLFORD]: [bring("Candles", 6)], [REALM]: [bring("Bread", 6)], [ALDERMERE]: [bring("Candles", 4)] },
};
/** what a place's board asks for, by feast */
export const feastWork = (place: string): FeastWork[] => FESTS.flatMap((f) => (LISTS[f.id]?.[place] ?? []).map((w) => ({ fest: f.id, to: `${f.isle}/feast`, ...w })));

// ── at the feast ──
type Do = { icon: string; label: string; go(c: PlaceCtx): void };
const MID: Record<NonNullable<Fest["middle"]>, Do & { again: string }> = {
  maypole: { icon: "🎀", label: "Tie a ribbon", go: (c) => { c.rest(3); c.say("🎀 A ribbon for luck. The whole pole leans to look at you", 2.4); }, again: "🎀 Yours is the blue one, half way up" },
  kettle: { icon: "🍲", label: "Taste the fish kettle", go: (c) => { c.feed(16); c.drink?.(10); c.say("🍲 Pike, perch and something nobody will name. Good, though", 2.4); }, again: "🍲 “One ladle each!”" },
  sheaf: { icon: "🌾", label: "Pull a handful for luck", go: (c) => { c.give("Wheat", 4); c.say("+4 🌾 From the last sheaf: plant it first, they say", 2.4); }, again: "🌾 Leave some for the others" },
  bonfire: { icon: "🔥", label: "Light a candle at the fire", go: (c) => { c.rest(4); c.say("🕯️ One more light, and you are warm right through", 2.4); }, again: "🔥 Your candle is still burning" },
};
const PLATE: Record<string, string> = { blossom: "🍗 White bread and strawberries, from the jarl's own kitchen", derby: "🍗 Bread, stew and plums. The whole town cooked", vintage: "🍗 Ham, apples and new ale, and more ham", lantern: "🍗 Hot pies, passed from hand to hand in the snow" };

/** a vow to swear at the Yule fire (its quest is in quests.ts, by the same id) */
export type Vow = { id: string; icon: string; name: string; sub: string };
/** what there is to do at the feasts, and what marks today's on the map; `vows` are sworn at Yule (`swear`: false if it can't be taken on) */
export function feasts(h: H, vows: readonly Vow[], swear: (id: string, c: PlaceCtx) => boolean): Extra[] {
  const on = (f: Fest, c: ExtraCtx) => !!festHere(f.isle, c.clock().day, c.clock().hour), list: Place[] = [], shown: Shown[] = [];
  for (const f of FESTS) {
    const s = FAIRS[f.isle]!, food = at(f.isle, "food"), stall = at(f.isle, "stall"), y = (p: { x: number; z: number }) => h(p.x, p.z), mid = MID[f.middle!];
    const eat: Place = { id: `${f.id}-food`, near: spot(food.x, y(food), food.z, 2.4), acts: (c, m) => { const o = onceADay(c, m, "ate"); return on(f, c) && o.ready ? [{ id: "feast-food", icon: "🍗", label: "Help yourself", go: () => { o.done(); c.feed(30); c.drink?.(30); c.say(PLATE[f.id]!, 2.4); } }] : []; } };
    const aloud = (c: PlaceCtx, m: Marks) => c.panel("🛡️ Swear a vow", () => vows.map((v) => ({ icon: v.icon, name: v.name, sub: v.sub, btn: "Swear", ok: onceADay(c, m, "vowed").ready, go: () => {
      const o = onceADay(c, m, "vowed"); if (!o.ready) return;
      if (!swear(v.id, c)) { c.say("You have enough on your hands to keep one more vow", 2.6); return; }
      o.done(); c.close(); c.sound("bell"); c.say(`🛡️ You swear it aloud before them all: ${v.name.toLowerCase()}`, 3.4);
    } })));
    const middle: Place = { id: `${f.id}-mid`, near: spot(s.x, y(s), s.z, 2.3), acts: (c, m) => (!on(f, c) ? [] : [{ id: "feast-mid", icon: mid.icon, label: mid.label, last: true, go: () => { const o = onceADay(c, m, "had"); if (!o.ready) { c.say(mid.again, 1.8); return; } o.done(); c.sound("rustle"); mid.go(c); } },
      ...(f.id === "lantern" && onceADay(c, m, "vowed").ready ? [{ id: "feast-vow", icon: "🛡️", label: "Swear a vow", last: true, go: () => aloud(c, m) }] : [])]) };
    list.push(eat, middle);
    const tap = (id: string, p: { x: number; z: number }, up: number, r: number, what: (c: PlaceCtx) => PlaceAct | undefined) => shown.push(tapFor(`tap-${f.id}-${id}`, p.x, y(p) + up, p.z, r, what));
    const marks = (p: Place): Marks => places.of(p.id);
    tap("food", food, 0.9, 0.9, (c) => eat.acts(c, marks(eat))[0]); tap("mid", s, 1.1, 0.7, (c) => middle.acts(c, marks(middle))[0]);
    tap("stall", stall, 0.95, 0.9, (c) => (on(f, c) ? { id: "feast-stall", icon: "🧺", label: "See what's for sale", go: () => c.meet?.(f.folk!.stall) } : undefined));
  }
  const places = new Places("feasts", list), show = new OnShow("feasts", shown);
  const map: Extra = { mesh: new Float32Array(0), v: 0, update() {}, chart: (c) => FESTS.filter((f) => on(f, c)).map((f) => ({ x: FAIRS[f.isle]!.x, z: FAIRS[f.isle]!.z, name: f.name, color: "#e86a4a" })) };
  return [places, show, map];
}
