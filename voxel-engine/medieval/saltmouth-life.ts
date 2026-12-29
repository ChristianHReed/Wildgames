/**
 * What there is to do in Saltwick (saltmouth.ts is its plan): the harbourmaster and the shipwright on the quay (the game's
 * own: game.ts, layout.ts `Harbour`), the salter, the cooper, the sailmaker and the fishmonger at their trades, the custom
 * house and its book of prices, the Mermaid, the crane, the salt pans, the beacon on the hill and a notice board with
 * freight for a boat. The same lists over the same places and trades as Millwath (millford-life.ts).
 */
import { feastStops, feastWork } from "./feasts";
import { served, type Dish } from "./dishes";
import { mulNow, percent } from "../game/demand";
import { Errands, type Stop } from "../game/errands";
import { priceOf } from "../game/economy";
import { label } from "../game/cook";
import { ISLE_NAME } from "../game/kit";
import type { Extra } from "../game/layout";
import type { Spot } from "../game/kitchen";
import { Places, choreOf, onceADay, spot, tradePlace, type Place, type PlaceCtx, type Row, type Trade } from "../game/places";
import { PERK } from "../game/ranks";
import { OnShow, type Shown } from "../game/shown";
import { crateCost, GOODS } from "../game/trade";
import { YARD } from "../game/yard";
import { Folk, LOOKS, islander, type Job } from "../island/chain/folk";
import { hex } from "../farm/farm-scene";
import { customerJobs } from "../game/customers";
import { LANDS, landings, lakesidePost, millfordPost } from "./loads";
import { inside, within, type Built } from "./plan";
import { bargePlace } from "./quays";
import { hearthAt, innBeds } from "./rooms";
import { ANCHOR, BARGE, BEACON, BOARD, BOOTH, CRANE, HOUSES, MARKET, PANS, RACKS, RAIL, REGULARS, STALLS, STANDS, VEG, WELL, WRIGHT, YARD as SLIP, houseOf, p, quayTop } from "./saltmouth";
import { houseThings, tapFor, towerThings, trough, type Trades } from "./shown";
import { MILLFORD, REALM, SALTMOUTH, TOWN3 } from "./terms";
import { ORDERS, bedPlace, boardPlace, gardenPick, stablePlace, wellPlace, type H, type Teams } from "./town-life";
import { saltHeap, shopThings, stallThings, type Shops } from "./wares";
import { benchOf } from "./workshops";

const ID = SALTMOUTH, FLOOR = 0.2, BED = 9;
const piece = (id: string, n = 2) => { const y = YARD.find((e) => e.id === id); return y ? [{ item: y.item, n, price: y.price }] : []; };

// ── the trades ──
const salter: Trade = {
  id: "salter", name: "Salt house", icon: "🧂", who: "Odo", hours: [6, 19], buys: [{ item: "Wood", n: 20, price: 1.7 }], sells: [{ item: "Salt", n: 20 }],
  chore: { icon: "🥄", name: "Skim the pans", sub: "The scum comes off, the salt stays in", pay: 9, hunger: 9, done: "🧂 White as snow, and so are your eyebrows. +9 🪙" },
};
const cooper: Trade = {
  id: "cooper", name: "Cooperage", icon: "🛢️", who: "Hamond", hours: [7, 19], buys: [{ item: "Planks", n: 16, price: 2.4 }, { item: "Wood", n: 12, price: 1.5 }], sells: [{ item: "Cask", n: 3 }, ...piece("planter", 2)],
  chore: { icon: "🔨", name: "Drive the hoops", sub: "Round and round, a tap at a time", pay: 9, hunger: 9, done: "🛢️ Not a drop gets out. +9 🪙" },
};
const sailmaker: Trade = {
  id: "sailmaker", name: "Sail loft", icon: "⛵", who: "Jocelyn", hours: [7, 19], buys: [{ item: "Cloth", n: 6, price: 38 }, { item: "Wool", n: 6, price: 11 }], sells: [{ item: "Rope", n: 6 }, { item: "Sailcloth", n: 2 }],
  chore: { icon: "🧵", name: "Wax the thread", sub: "Sit on the bench and mind the needles", pay: 8, hunger: 5, done: "🧵 Your fingers will shine for a week. +8 🪙" },
};
const fishmonger: Trade = {
  id: "fishmonger", name: "Fishmonger", icon: "🐟", who: "Gunnora", hours: [5, 18], buys: [{ item: "Fish", n: 30, price: 6.4 }, { item: "Crab", n: 8, price: 10 }], sells: [{ item: "Salt fish", n: 8 }],
  chore: { icon: "🔪", name: "Gut the catch", sub: "The gulls are watching", pay: 10, hunger: 9, done: "🐟 The gulls had their share. So did your sleeves. +10 🪙" },
};
const vintner: Trade = { id: "vintner", name: "Wine stall", icon: "🍷", who: "Aldo", hours: [8, 20], sells: [{ item: "Wine", n: 6 }] };
const spicer: Trade = { id: "spicer", name: "Spice stall", icon: "🌶️", who: "Yasmin", hours: [8, 19], buys: [{ item: "Dried herbs", n: 10, price: 9 }], sells: [{ item: "Spices", n: 5 }] };
/** the custom house keeps the book of what the port's goods fetch up the river, and what is wanted here */
const customs: Trade = {
  id: "customs", name: "Custom house", icon: "⚖️", who: "Master Godwin", hours: [8, 18], buys: [{ item: "Ale", n: 6, price: 15 }],
  chore: { icon: "🖋️", name: "Copy out the bills of lading", sub: "Item: one goat, seasick", pay: 8, hunger: 4, done: "🖋️ Three pages, and only one blot. +8 🪙" },
  more: (c) => {
    const { day, hour } = c.clock(), off = PERK.crateCost(c.rank?.("trader") ?? 0), rows: Row[] = [];
    for (const [from, to] of [[SALTMOUTH, MILLFORD], [SALTMOUTH, REALM], [MILLFORD, SALTMOUTH], [REALM, SALTMOUTH]] as const) for (const k of GOODS[from]!) {
      const cost = crateCost(from, k, day, hour, off), pays = Math.round(priceOf(k) * mulNow(to, k, day, hour) * 1.3 * 8);
      rows.push({ icon: c.icon(k), name: `${label(k)}: ${ISLE_NAME[from]} to ${ISLE_NAME[to]}`, sub: `A crate costs ${cost} today and sells for about ${pays} (${percent(pays / cost)})`, btn: "", ok: false, go: () => {} });
    }
    return rows;
  },
};
const MENU: Dish[] = [{ icon: "🍲", name: "Fish soup with saffron", fills: 58, cost: 11 }, { icon: "🐚", name: "A bowl of mussels", fills: 40, cost: 8 }, { icon: "🫓", name: "Ship's biscuit, tapped twice", fills: 16, cost: 2 }];
const RUMOURS = [
  "“The harbourmaster's got a three-master for sale. Sixteen crates. You'd need two hands and a deep breath.”", "“Keep to the middle of the river and you'll never touch the bottom. Mostly.”", "“They'll pay silly money for our spices in Millwath. I've seen it. I've done it.”",
  "“There's tuna past the headland, if your rod can stand it.”", "“Odo's salt goes in everything here. Even the beer. Especially the beer.”", "“Whales! Big as the custom house! No, bigger. No, I hadn't.”",
  "“Nine ships went down in Rán's deep, west of here. On a still day you can see the gold. There are no still days.”", "“You'd want a knarr for Rán's deep. Or a longship, if you're showing off. The cod out there come up as long as your leg.”",
  "“A lugger brings in forty fish at a haul. Then Gunnora has you gut them.”", "“The barge to Lakeby goes when you've paid. That's the timetable.”",
];
const inn: Trade = {
  id: "mermaid", name: "The Mermaid", icon: "🧜", who: "Hawise", hours: [0, 24], buys: [{ item: "Bread", n: 8, price: 15 }, { item: "Ale", n: 6, price: 15 }, { item: "Cabbage", n: 6, price: 4 }, { item: "Wild meat", n: 5, price: 10 }, { item: "Salt meat", n: 6, price: 16 }],
  chore: { icon: "🍽️", name: "Scrape the mussel pots", sub: "A mountain of shells", pay: 7, hunger: 5, done: "🍽️ You'll hear the sea all night. +7 🪙" },
  more: (c) => [
    ...served(c, MENU),
    { icon: "👂", name: "What's the talk?", sub: RUMOURS[(Math.floor(c.clock().day) * 5 + Math.floor(c.clock().hour / 4)) % RUMOURS.length]!, btn: "", ok: false, go: () => {} },
    { icon: "🛏️", name: "A room for the night", sub: `Up the stairs: lie down on a bed, and it's ${BED} 🪙 for the night`, btn: "", ok: false, go: () => {} },
  ],
};
/** what the dockers will pay you for: a turn in the crane's wheel */
const crane: Trade = { id: "crane", name: "The crane", icon: "🏗️", who: "Big Joan", hours: [6, 20], chore: { icon: "🏗️", name: "Walk the crane's wheel", sub: "Ten casks up, ten casks over", pay: 12, hunger: 12, done: "🏗️ Ten casks, and you never left the spot. +12 🪙" } };
/** every trade in the town (check.ts) */
export const SALTMOUTH_TRADES: readonly Trade[] = [salter, cooper, sailmaker, fishmonger, vintner, spicer, customs, inn, crane];
const WANTS: Partial<Record<string, Stop["wants"]>> = {
  inn: [{ item: "Bread", n: 4, pay: 66 }, { item: "Cabbage", n: 6, pay: 34 }], salter: [{ item: "Wood", n: 14, pay: 32 }], cooper: [{ item: "Planks", n: 10, pay: 34 }], sailmaker: [{ item: "Cloth", n: 2, pay: 88 }, { item: "Wool", n: 4, pay: 56 }],
  fishmonger: [{ item: "Fish", n: 12, pay: 90 }, { item: "Crab", n: 4, pay: 50 }], guild: [{ item: "Candles", n: 4, pay: 58 }],
};

export function saltmouth(ground: H, teams: Teams) {
  const h = quayTop(ground);
  const at = (o: Built) => ({ x: o.x, y: h(o.x, o.z), z: o.z, yaw: o.yaw }), y = (x: number, z: number) => h(x, z), room = (r: Built["room"]) => { const o = houseOf(r); return inside(o, h(o.x, o.z) + FLOOR); };
  const stops: Stop[] = HOUSES.map((o) => { const [x, z] = within(o, 0, o.hz + (o.roof === "turf" ? 2.3 : 1.2)); return { id: `${ID}/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: o.who, what: o.what, x, y: h(x, z), z, wants: WANTS[o.room], hauls: o.room === "cooper" || o.room === "inn" }; });
  const post = [...lakesidePost(h), ...millfordPost(h)].map((s) => ({ ...s, post: s.post! + 12 })), quay = p(31, 24);
  const work = new Errands(ID, [...stops, ...post, ...feastStops(h)], { feasts: feastWork(SALTMOUTH), name: TOWN3, also: ORDERS, quay: { x: quay[0], y: h(...quay), z: quay[1], what: "at the south end of the quay" }, far: LANDS.saltmouth.map((f) => ({ ...f, y: h(f.x, f.z) })), carts: () => [...teams.wagons], loads: (c) => PERK.loads(c.rank?.("trader") ?? 0), haulage: (c) => PERK.haulage(c.rank?.("trader") ?? 0) });
  const name = () => work.name(), stall = (o: { x: number; z: number }) => spot(o.x, h(o.x, o.z), o.z, 2.3);
  const list: Place[] = [
    tradePlace(salter, room("salter"), "Salt house", name), tradePlace(cooper, room("cooper"), "Cooperage", name), tradePlace(sailmaker, room("sailmaker"), "Sail loft", name), tradePlace(fishmonger, room("fishmonger"), "Fishmonger", name),
    tradePlace(customs, room("guild"), "Custom house", name), tradePlace(inn, room("inn"), "Order at the Mermaid", name),
    tradePlace(fishmonger, stall(STALLS.fish), "Fish stall", name), tradePlace(spicer, stall(STALLS.spices), "Spice stall", name), tradePlace(vintner, stall(STALLS.wine), "Wine stall", name),
    boardPlace("board", `${TOWN3} notice board`, BOARD.x, y(BOARD.x, BOARD.z), BOARD.z + 0.6, work), wellPlace("well", WELL[0], y(...WELL), WELL[1]), stablePlace("stable", RAIL.x, y(RAIL.x, RAIL.z), RAIL.z, STANDS, teams), bargePlace(ID, landings(h)),
  ];
  const io = houseOf("inn"), iy = h(io.x, io.z);
  innBeds(io.hx, io.hz).forEach((b, i) => list.push(bedPlace(`inn-bed-${i}`, b, iy + b.y, io.yaw, (x, z) => within(io, x, z), { cost: BED, hungry: "Too hungry to sleep! Hawise has soup downstairs" })));
  VEG.forEach(([, kind, x, z]) => { const [a, b] = p(x, z); list.push(gardenPick(`veg-${kind}`, kind, { x: a, z: b }, h(a, b + 1))); });

  // the crane, the anchor, the boat on the stocks, the nets
  const [wx, wz] = within(CRANE, 0, -1.9), qy = y(CRANE.x, CRANE.z);
  list.push({ id: "crane", near: spot(wx, qy, wz, 2.5), acts: (c, m) => { const j = choreOf(c, crane, m); return j ? [{ id: "crane", icon: "🏗️", label: "Walk the crane's wheel", go: () => { if (j.ready) { j.go(); c.sound("creak"); } else c.say("“That's the lot for today,” says Big Joan. “Come back tomorrow.”", 2.2); } }] : []; } });
  list.push({ id: "anchor", near: spot(ANCHOR[0], y(...ANCHOR), ANCHOR[1], 2.7), acts: () => [{ id: "anchor", icon: "⚓", label: "Read the stone", last: true, go: (c) => c.say("“Off the ship Constance, that held us all one night in the great storm. She may rest now.”", 3.8) }] });
  list.push({ id: "stocks", near: spot(SLIP.x, y(SLIP.x, SLIP.z), SLIP.z, 3.4), acts: (c, m) => { const o = onceADay(c, m, "tar"); return [{ id: "stocks", icon: "🖌️", label: o.ready ? "Tar a plank" : "Knock on the hull", last: true, go: () => {
    if (!o.ready) { c.sound("knock"); c.say("🛶 Sound as a bell. She'll be launched when she's ready", 2.2); return; }
    o.done(); c.paid(6); c.feed(-4); c.sound("rustle"); c.say("🖌️ One plank tarred, and one elbow. +6 🪙", 2.2);
  } }]; } });
  RACKS.forEach((r, i) => list.push({ id: `net-${i}`, near: spot(r.x, y(r.x, r.z), r.z, 2.2), acts: (c, m) => { const o = onceADay(c, m, "mend"); return o.ready ? [{ id: `net-${i}`, icon: "🥅", label: "Look through the net", go: () => {
    o.done(); c.sound("rustle"); const k = (Math.floor(c.clock().day) + i) % 3; if (k === 0) { c.give("Crab", 1); c.say("🦞 One left behind, and it's cross about it", 2); } else if (k === 1) { c.give("Fish", 1); c.say("+1 🐟 Missed by everybody but you", 2); } else { c.paid(4); c.say("🥅 You knot up a hole. “Bless you,” says someone. +4 🪙", 2.2); }
  } }] : []; } }));
  // the beacon on its hill
  const by = y(BEACON.x, BEACON.z), top = by + 10.05;
  list.push({ id: "beacon", near: (x, _y, z) => Math.hypot(x - BEACON.x, z - BEACON.z) < 4.4, acts: (c) => (c.me.footY > by + 8
    ? [{ id: "beacon-down", icon: "🪜", label: "Climb down", go: () => c.put(BEACON.x, by + 0.22, BEACON.z + 1.2, Math.PI) }]
    : [{ id: "beacon-up", icon: "🪜", label: "Climb the beacon tower", go: () => { c.put(BEACON.x - 1.4, top, BEACON.z + 1.4, Math.PI); c.sound("knock"); c.say("The whole gulf, the river, and the sails coming home", 2.6); } }]) });

  const stations: Spot[] = HOUSES.filter((o) => o.room === "home").map((o) => { const q = hearthAt(o.hx), [x, z] = within(o, q.x, q.z); return { at: "pot" as const, x, y: h(o.x, o.z) + FLOOR, z, yaw: o.yaw }; });

  // what is on show
  const places = new Places(ID, list), marks = (t: Trade) => places.of(`trade:${t.id}`), S: Shops = { of: { salter, cooper, sailmaker, fishmonger, guild: customs, inn }, marks };
  const T = { smith: cooper, baker: inn, weaver: sailmaker, carpenter: cooper, herbs: spicer, greens: inn, inn, marks } as Trades; // (only homes and the inn are asked of it here)
  const stand = (id: string, c: PlaceCtx) => list.find((l) => l.id === id)?.acts(c, places.of(id))[0], tap = (id: string, x: number, up: number, z: number, r: number) => tapFor(`tap-${id}`, x, y(x, z) + up, z, r, (c) => stand(id, c));
  const stallAt = (o: { x: number; z: number; yaw: number }) => ({ ...o, y: y(o.x, o.z) });
  const shown: Shown[] = [
    ...HOUSES.flatMap((o) => { const id = o.room === "home" ? o.who.toLowerCase() : o.room; return o.room === "home" || o.room === "inn" ? houseThings(id, { ...o, room: o.room }, at(o), T) : shopThings(id, o, at(o), S); }),
    ...stallThings("stall-fish", stallAt(STALLS.fish), "Salt fish", fishmonger), ...stallThings("stall-spices", stallAt(STALLS.spices), "Spices", spicer), ...stallThings("stall-wine", stallAt(STALLS.wine), "Wine", vintner),
    trough("trough", stallAt(RAIL)), ...towerThings("beacon", { ...BEACON, y: by }),
    ...PANS.flatMap((r, i): Shown[] => [0, 1].map((k) => { const x = r.x0 + 2 + k * 3, z = r.z0 + 2 + ((i + k) % 2) * 3; return { id: `salt${i}${k}`, icon: "🧂", name: "some salt", x, y: h(x, z), z, yaw: i + k * 2, tris: saltHeap(), item: "Salt", n: 3, r: 0.5, up: 0.25, far: 90, reach: 2.3, said: "🧂 Three good handfuls, still warm from the sun" }; })),
    tap("well", WELL[0], 1, WELL[1], 0.8), tap("board", BOARD.x, 1.4, BOARD.z, 0.7), tap("anchor", ANCHOR[0], 2, ANCHOR[1], 0.8), tap("crane", wx, 1.7, wz, 1.4), tap("stocks", SLIP.x, 0.9, SLIP.z, 1.6), ...RACKS.map((r, i) => tap(`net-${i}`, r.x, 1.2, r.z, 1.1)),
  ], show = new OnShow(ID, shown);
  return { stations, work, extras: (): Extra[] => [work, show, show.mark, places, new Folk(h, portfolk(h))] };
}

const HARBOURMASTER = islander({ sex: "m", age: "old", outfit: 1, hatKind: "cap", top: hex("#2f3f5a"), legs: hex("#3a3633"), beard: 6, hairColour: 7 }), WRIGHT_LOOK = islander({ sex: "f", age: "young", outfit: 1, hatKind: "scarf", top: hex("#8a6a3a"), legs: hex("#4a3f35"), hair: 6, hairColour: 1 }), JOAN = islander({ sex: "f", age: "young", outfit: 1, hatKind: "none", top: hex("#7a4a2c"), legs: hex("#3f3a36"), hair: 7, hairColour: 3 });
export { HARBOURMASTER };
function portfolk(h: H): Job[] {
  const jobs: Job[] = [];
  const inRoom = (room: Built["room"], look: Job["look"], face = Math.PI / 2 * 0.4) => { const o = houseOf(room), b = benchOf(room, o.hx), [x, z] = within(o, b.x, b.z); jobs.push({ look, name: o.who, steps: [{ go: [[x, h(o.x, o.z) + 0.2, z]], act: "stand", secs: 1e6, face: o.yaw + face }] }); };
  inRoom("salter", LOOKS.farmerB); inRoom("cooper", LOOKS.porter); inRoom("sailmaker", LOOKS.wife); inRoom("fishmonger", LOOKS.old); inRoom("guild", LOOKS.vintner, Math.PI / 2);
  { const o = houseOf("inn"), [x, z] = within(o, -(o.hx - 0.41) + 0.98, 0.4); jobs.push({ look: LOOKS.girl, name: o.who, steps: [{ go: [[x, h(o.x, o.z) + 0.2, z]], act: "stand", secs: 1e6, face: o.yaw + Math.PI / 2 }] }); }
  { const [x, z] = within(BOOTH, 0, -0.2); jobs.push({ look: HARBOURMASTER, name: "The harbourmaster", steps: [{ go: [[x, h(x, z), z]], act: "stand", secs: 1e6, face: BOOTH.yaw }] }); }
  jobs.push({ look: WRIGHT_LOOK, name: "Ingrith the shipwright", steps: [{ go: [[WRIGHT.x + 0.9, WRIGHT.z]], act: "stand", secs: 40, face: -Math.PI / 2 }, { go: [p(24.2, -27)], act: "stand", secs: 25, face: Math.PI / 2 }] });
  { const [x, z] = within(CRANE, 1.6, -2.2); jobs.push({ look: JOAN, name: "Big Joan", steps: [{ go: [[x, z]], act: "talk", secs: 30, face: CRANE.yaw }, { go: [p(30, -1)], act: "stand", secs: 10, face: Math.PI / 2 }] }); }
  jobs.push({ look: LOOKS.fisher, name: "Old Peterkin", steps: [{ go: [p(36.9, 28)], act: "fish", secs: 90, face: Math.PI / 2 }, { go: [p(33, 25)], act: "stand", secs: 6 }] });
  jobs.push({ look: LOOKS.porter, name: "Sim the docker", steps: [{ go: [p(35, 6), p(31, 9)], carry: "fish", act: "stand", secs: 5, face: Math.PI }, { go: [p(17, 6), p(12.6, 10.4), p(11.4, 13)], act: "talk", secs: 8, face: 0 }, { go: [p(12.6, 10.4), p(17, 6), p(31, 9)], act: "stand", secs: 4 }] });
  jobs.push({ look: LOOKS.fisherB, name: "The bargeman", steps: [{ go: [[BARGE.x + 1.6, BARGE.z]], act: "lean", hold: "crook", secs: 1e6, face: -Math.PI / 2 }] });
  jobs.push({ look: LOOKS.wife, name: "Mistress Clemence", steps: [{ go: [p(3, 3.6)], act: "talk", secs: 26, face: p(1.8, 4.6) }, { go: [p(-1.4, -7)], act: "stand", secs: 12, face: 0 }] }, { look: LOOKS.shepherd, name: "Gaffer Tull", steps: [{ go: [p(1.8, 4.6)], act: "talk", secs: 30, face: p(3, 3.6) }] });
  { const r = PANS[1]!; jobs.push({ look: LOOKS.farmer, name: "Wymond", steps: [0, 1, 2].map((k) => ({ go: [[r.x0 - 1 + k * 4, r.z0 - 0.9] as [number, number]], act: "hoe" as const, secs: 11, face: 0 })) }); }
  jobs.push(...customerJobs(SALTMOUTH, REGULARS, PORT_MARKET));
  return jobs;
}
/** Saltwick's market, as the game trades at it (app.ts) */
export const PORT_MARKET = { x: MARKET.x, z: MARKET.z, yaw: MARKET.yaw, name: `${TOWN3} market`, prices: {} as Record<string, number> };
