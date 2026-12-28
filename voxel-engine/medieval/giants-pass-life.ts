/**
 * What there is to do at the giants' pass (giants-pass.ts is its plan, jotnar.ts the giants themselves): Bergel's trade
 * under his roof of stone, a fire to cook at, a glove to sleep in, the toll for the frost giants and the horn that draws
 * them off, the iron in their cliff and the box they keep; and what each of the giants has to say.
 */
import type { Extra } from "../game/layout";
import type { Spot } from "../game/kitchen";
import { Places, onceADay, spot, tradePlace, type Place, type PlaceCtx, type Trade } from "../game/places";
import { OnShow, type Shown } from "../game/shown";
import type { Choice, Talk } from "../game/talk";
import { ORE } from "./diggings";
import { COUNTER, FIRE_AT, GATE_AT, GATE_Y, GLOVE_AT, HOARD_AT, HORN_AT, LEVERS, MARKS, MOOT_Y, RIME_Y, SEAMS, SHELTER_AT, START_AT, TOLL_AT, TURN_AT, BONFIRE_AT, by } from "./giants-pass";
import { HOARDED, Jotnar, TOLL, type Contest } from "./jotnar";
import { M } from "./kit";
import { Tris, hex } from "../farm/farm-scene";
import { bedPlace, type H } from "./town-life";
import { put } from "./wares";
import { sale } from "./shown";

/** what the one who trades wants from the towns, and what they dig out of the mountain */
export const bergel: Trade = {
  id: "giant", name: "Under the stone", icon: "🗿", who: "Bergel", hours: [0, 24],
  buys: [{ item: "Ham", n: 4, price: 24 }, { item: "Ale", n: 6, price: 16 }, { item: "Cloth", n: 3, price: 38 }, { item: "Honey", n: 4, price: 17 }, { item: "Candles", n: 4, price: 13 }],
  sells: [{ item: "Iron", n: 4 }, { item: "Antler", n: 3 }, { item: "Stone", n: 8 }, { item: "Flint", n: 8 }],
};

const bye: Choice = { label: "👋 Goodbye", act: "close" };
/** what each of them says to you, by how things stand */
export function words(who: string, g: Jotnar): Talk {
  const T = (name: string, role: string, icon: string, nodes: Talk["nodes"]): Talk => ({ name, role, icon, start: "hi", nodes });
  const tries = (k: Contest, label: string): Choice => ({ label, act: "close", go: () => { const no = g.begin(k); if (no) g.tells(no); } });
  if (who === "Bergel") return T("Bergel", "Mountain giant, trader", "🗿", {
    hi: { text: "Mind the step. It is a hill, to you. I am Bergel, after the one who sat out the flood in a flour bin. We buy what small hands make, and we sell what big ones dig.", choices: [{ label: "❄️ Who is up the path?", next: "frost" }, { label: "💪 And the others here?", next: "kin" }, { label: "🧱 A giant built the jarl's wall?", next: "wall" }, bye] },
    frost: { text: g.calm() ? "Hrimnir and Hrimgerd. They are quiet today, so go and look at their iron while you can. Tomorrow they will have forgotten you." : "Hrimnir and Hrimgerd. Frost giants. They hit whatever walks on their snow, but never past the tall stones. Leave them ale, wine, a ham or two roasts on the flat stone, and they'll let you be for the day. Or blow the horn, and creep.", choices: [{ label: "⛏️ What do they have up there?", next: "iron" }, { label: "↩️ Something else", next: "hi" }, bye] },
    iron: { text: "Iron, in the rock, three good seams. And a box they keep their savings in. Take from the rock and they shrug. Take from the box, and there is no toll in the world.", choices: [{ label: "↩️ Something else", next: "hi" }, bye] },
    kin: { text: "Aurnir lifts. Ofoti eats. Hrossthjof runs, down by the gate. Beat one of them at it and you'll have something worth carrying home. They are my sister's boys. They have never lost to anybody under four metres.", choices: [{ label: "↩️ Something else", next: "hi" }, bye] },
    wall: { text: "My father. He bet that he could do it in one winter, and he did. They were to pay him in ale. He waited at that gate until the spring. Then he came home, and he didn't say anything, and he still doesn't.", choices: [{ label: "↩️ Something else", next: "hi" }, bye] },
  });
  if (who === "Aurnir") return T("Aurnir", "Giant, strong", "💪", {
    hi: { text: g.wins("lift") ? "You! I have not slept. I have been thinking about how you did that. Again?" : "Small one. That stone is yours, this one is mine. Push your end down. First stone up wins. I have never lost, but nobody your size has tried.", choices: [tries("lift", "💪 I'll lift against you"), { label: "❓ How is it done?", next: "how" }, bye] },
    how: { text: "Stand at the end of the log. Heave, and heave again, and don't stop, or it sinks. Eat first. An empty stomach never lifted anything.", choices: [tries("lift", "💪 Ready"), bye] },
  });
  if (who === "Ofoti") return T("Ofoti", "Giant, hungry", "🍖", {
    hi: { text: g.wins("eat") ? "Mm. You again. Sit. There's a place kept for you, one meal a day. Or did you want to race?" : "Mm? This end's mine. That end's yours, if you're quick. My grandfather lost at this trough to a stranger who turned out to be fire. You're not fire, are you?", choices: [tries("eat", "🍖 I'll eat against you"), { label: "❓ How is it done?", next: "how" }, bye] },
    how: { text: "Chew. Then swallow. Not before you've chewed, or you'll choke, and I'll have yours too. After the first time, bring some meat.", choices: [tries("eat", "🍖 Ready"), bye] },
  });
  if (who === "Hrossthjof") return T("Hrossthjof", "Giant, runner", "🦌", {
    hi: { text: g.wins("race") ? "How is the knot holding? I untied it from the north wind, so be polite to it. We could run again." : "I run down to the cairn with the flag, round it, and home. You may bring a horse. You will need the horse.", choices: [{ label: "🏇 How do I start?", next: "how" }, { label: "🐎 Your name means horse thief", next: "name" }, bye] },
    how: { text: "Ride up to this cairn and say the word. Don't gallop him flat all the way out, or you'll come home on something that can only walk.", choices: [bye] },
    name: { text: "It does. It was one horse. It was following me.", choices: [{ label: "🏇 How do I start?", next: "how" }, bye] },
  });
  const beaten = g.beaten(who === "Hrimnir" ? 0 : 1);
  return T(who, "Frost giant", "❄️", { hi: { text: beaten ? "Enough. You hit like hail. Take the iron and let me kneel here. It's nice and cool." : who === "Hrimnir" ? "You left something on the stone. So you are a guest. Guests walk about, and guests go home again. Tomorrow you are only small." : "Hrimnir says I am not to hit you today. Tomorrow I will ask him again.", choices: [{ label: "⛏️ May I dig here?", next: "dig" }, bye] },
    dig: { text: "The red rock? Dig. It itches. But put one hand on the box, and I'll count your fingers for you.", choices: [bye] } });
}

export function giantsPass(h: H) {
  const big = new Jotnar(h, words), F = { x: SHELTER_AT.x, y: MOOT_Y, z: SHELTER_AT.z, yaw: SHELTER_AT.yaw };
  const counter = by(SHELTER_AT, 0, COUNTER.z + COUNTER.hz + 0.6);
  // the toll: the least dear thing you have that they like
  const has = (c: PlaceCtx) => TOLL.find(([k, n]) => (c.bag[k] ?? 0) >= n);
  const toll = (c: PlaceCtx) => { const t = has(c); if (!t) { c.say("🪨 Dish-shaped, and licked clean. Ale, wine, a ham or two roasts of meat would do", 3); return; } c.take(t[0], t[1]); big.pay(); c.sound("knock"); c.say(`${c.icon(t[0])} You leave ${t[1] > 1 ? `${t[1]} ` : "the "}${t[0].toLowerCase()} on the stone. Up in the snow, somebody grunts. Peace, until tomorrow`, 4); };
  const [bx, bz] = by(GLOVE_AT, 0, -0.95), list: Place[] = [
    tradePlace(bergel, spot(counter[0], MOOT_Y, counter[1], 2), "Trade with Bergel"),
    bedPlace("glove", { x: 0, z: -0.95 }, MOOT_Y + 0.05, GLOVE_AT.yaw, (x, z) => (x || z !== -0.95 ? by(GLOVE_AT, x + 0.85, 0.9) : [bx, bz]), { cost: 0, hungry: "Too hungry to sleep! There is a pot over the fire", label: "Sleep in the glove" }),
    { id: "toll", near: spot(TOLL_AT.x, h(TOLL_AT.x, TOLL_AT.z), TOLL_AT.z, 2.4), acts: (c) => (big.calm() ? [] : [{ id: "toll", icon: "🍺", label: has(c) ? `Leave ${has(c)![0].toLowerCase()} as a toll` : "Look at the flat stone", go: toll }]) },
    { id: "horn", near: spot(HORN_AT.x, MOOT_Y, HORN_AT.z, 2.1), acts: () => [{ id: "horn", icon: "📣", label: "Blow the horn", go: (c) => { c.sound("howl"); c.say(big.blow(), 3.6); } }] },
    ...SEAMS.map((o, i): Place => { const [x, z] = by(o, 0, 1.5); return { id: `seam-${i}`, near: spot(x, RIME_Y, z, 1.7), acts: (c, m) => { const d = onceADay(c, m, "dug"); return !d.ready ? [] : [{ id: `seam-${i}`, icon: "⛏️", label: "Mine the seam", go: () => {
      if (!c.owns?.("pick")) { c.say("⛏️ Good red iron, and no pick. Make one: 🎒 ▸ Make", 2.6); return; } if (c.hunger < 6) { c.say("Too hungry to swing a pick", 1.8); return; }
      d.done(); c.me.yaw = Math.atan2(c.me.x - o.x, c.me.z - o.z); c.wield?.("pick"); c.sound("knock"); c.buzz?.(30); c.feed(-2); c.give(ORE, 3); c.say(`+3 ${c.icon(ORE)} iron ore. It rings all along the cliff`, 2.4); big.noise(o);
    } }]; } }; }),
    { id: "hoard", near: spot(HOARD_AT.x, RIME_Y, HOARD_AT.z, 2), acts: () => (big.took("hoard") ? [] : [{ id: "hoard", icon: "🧰", label: "Open the giants' box", go: (c) => {
      const first = !big.ever("hoard"); big.take("hoard"); c.sound("creak");
      if (first) c.paid(HOARDED); else c.give("Iron", 2); const cross = big.wrong(); big.rouse(); c.say(`${first ? `🧰 Coins, a comb the size of a rake, and somebody's milk tooth. +${HOARDED} 🪙` : "🧰 They have started saving again. +2 iron"}${cross ? ". So much for the toll!" : ". The lid creaks, and they hear it!"}`, 4);
    } }]) },
  ];
  const places = new Places("giants", list), stand = (id: string, c: PlaceCtx) => list.find((l) => l.id === id)!.acts(c, places.of(id))[0] ?? null;
  const use = (id: string, icon: string, o: { x: number; y: number; z: number; yaw?: number }, r: number, label: string, go: (c: PlaceCtx) => void, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, yaw: 0, ...o, r, use: (c) => ({ label, go: () => go(c) }), ...more });
  const tap = (id: string, o: { x: number; y: number; z: number }, r: number, of: string): Shown => ({ id: `tap-${id}`, icon: "👆", name: id, yaw: 0, ...o, r, quiet: true, reach: 3.2, use: (c) => { const a = stand(of, c); return a && { icon: a.icon, label: a.label, go: () => a.go(c) }; } });
  const at = (o: { x: number; z: number; yaw: number }, y: number, lx: number, ly: number, lz: number) => put({ x: o.x, y, z: o.z, yaw: o.yaw }, lx, ly, lz);
  const cook = { x: FIRE_AT[0], z: FIRE_AT[1], yaw: 0 }, top = COUNTER.top;
  const shown: Shown[] = [
    // Bergel's slab: a bar or two of each thing, sold from where it lies
    ...([["Iron", -2.0], ["Iron", -1.35], ["Antler", -0.4], ["Stone", 0.7], ["Flint", 1.45], ["Flint", 1.9]] as const).map(([item, x], i): Shown => { return { id: `slab-${i}`, icon: "🗿", name: { Iron: "a bar of iron", Antler: "an antler", Stone: "a block of stone", Flint: "a good flint" }[item], ...put(F, x, top, COUNTER.z + (i % 2 ? 0.12 : -0.08), i * 0.5), tris: ware(item), r: 0.22, up: 0.1, item, n: 1, price: sale(item, WORTH[item]), back: 1, said: `🗿 “${["Heavy, for you. Lift with the legs.", "Good. Next.", "It grew on a stag my cousin sat on.", "It's a stone. I'll be honest.", "Mind. That one bites.", "Older than your jarl."][i]}”`, quiet: true, reach: 2.8 }; }),
    ...([-1, 1] as const).map((e): Shown => use(`runes${e}`, "🪨", at(GATE_AT, GATE_Y, e * 3.65, 1.5, 1.05), 0.9, "Read the carving", (c) => c.say(e < 0 ? "🪨 “Whoever is small may come in. Whoever is large, mind your head.”" : "🪨 “This gate was set up in one morning, for a bet.” Under it, small and deep: “Never paid.”", 4.5), { reach: 3, last: true })),
    use("fire", "🔥", { x: cook.x, y: MOOT_Y + 0.6, z: cook.z }, 0.9, "Warm yourself", (c) => { c.rest(1); c.say("🔥 A whole tree, burning. You could roast an ox at this, and somebody has", 2.6); }, { quiet: true, reach: 3.4 }),
    ...([-3, 3] as const).map((x): Shown => use(`hide${x}`, "🟫", at(SHELTER_AT, MOOT_Y, x, 5.6, 3.0), 0.9, "Feel the hide", (c) => { c.sound("rustle"); c.say("🟫 “Leave it! That's my winter hat,” says Bergel", 2.2); }, { quiet: true, reach: 5 })),
    ...MARKS.map((o, i): Shown => use(`mark${i}`, "❄️", { x: o.x, y: h(o.x, o.z) + 1.6, z: o.z }, 0.8, "Read the tall stone", (c) => c.say(big.calm() ? "❄️ “OURS.” Today, though, nobody up there minds" : "❄️ “OURS,” cut a hand deep, and iced over. Past here they will hit you: toll on the flat stone, or go softly", 4), { reach: 2.6, last: true })),
    use("bonfire", "🔥", { x: BONFIRE_AT[0], y: RIME_Y + 0.6, z: BONFIRE_AT[1] }, 0.9, "Warm your hands", (c) => { c.rest(1); c.say("🔥 It gives light, and no heat at all. They like it that way. Your hands feel better anyway", 3); }, { reach: 3, last: true }),
    use("cairn", "🏇", { x: START_AT.x, y: h(START_AT.x, START_AT.z) + 1.2, z: START_AT.z }, 0.8, "Look at the cairn", (c) => c.say("🏇 The race begins here: ride up on a horse and Hrossthjof will run you to the flag and back", 3.4), { reach: 2.6, last: true }),
    use("flag", "🚩", { x: TURN_AT.x, y: h(TURN_AT.x, TURN_AT.z) + 1.4, z: TURN_AT.z }, 0.9, "Straighten the flag", (c) => { c.sound("rustle"); c.say("🚩 There. Now they can see it from the gate, up the road to the east", 2.8); }, { reach: 2.8, last: true }),
    ...LEVERS.map((o, i): Shown => use(`stone${i}`, "🪨", { x: o.x + 1.7 * o.big, y: MOOT_Y + 0.6 * o.big, z: o.z }, 0.6 * o.big, "Try to lift it by hand", (c) => { c.buzz?.(30); c.say(i ? "🪨 You might as well push the mountain" : "🪨 Not a hair's breadth. That is what the log is for", 2.2); }, { quiet: true, reach: 2.6 })),
    tap("horn", at(HORN_AT, MOOT_Y, 0.6, 2, 0), 1, "horn"), tap("toll", { x: TOLL_AT.x, y: h(TOLL_AT.x, TOLL_AT.z) + 0.7, z: TOLL_AT.z }, 0.9, "toll"), tap("hoard", { x: HOARD_AT.x, y: RIME_Y + 0.6, z: HOARD_AT.z }, 1, "hoard"), tap("glove", { x: bx, y: MOOT_Y + 0.4, z: bz }, 0.6, "glove"),
    ...SEAMS.map((o, i) => tap(`seam-${i}`, { x: o.x, y: RIME_Y + 1, z: o.z }, 1.3, `seam-${i}`)),
  ];
  const show = new OnShow("giants", shown), [px, pz] = [cook.x, cook.z + 1.35], stations: Spot[] = [{ at: "pot", x: px, y: MOOT_Y, z: pz, yaw: 0 }];
  return { stations, giants: big, extras: (): Extra[] => [big, show, show.mark, places] };
}
/** the things on his slab */
function ware(item: "Iron" | "Antler" | "Stone" | "Flint"): number[] {
  const t = new Tris(), bone = hex("#e3d3ae"), flint = hex("#4a4f58");
  if (item === "Iron") { t.box(-0.17, 0, -0.05, 0.17, 0.07, 0.05, M.iron); t.box(-0.15, 0.07, -0.035, 0.15, 0.085, 0.035, hex("#6a7079")); }
  else if (item === "Antler") { t.tube([-0.24, 0.03, 0], [0, 0.09, 0.03], 0.03, 0.025, 6, bone); t.tube([0, 0.09, 0.03], [0.24, 0.05, -0.02], 0.025, 0.01, 6, bone); t.tube([-0.1, 0.06, 0.01], [-0.06, 0.2, 0.08], 0.02, 0.006, 5, bone); t.tube([0.06, 0.09, 0.02], [0.12, 0.21, 0.06], 0.018, 0.006, 5, bone); }
  else if (item === "Stone") { t.box(-0.16, 0, -0.11, 0.16, 0.15, 0.11, M.stoneA); t.box(-0.13, 0.15, -0.09, 0.12, 0.18, 0.08, M.stoneC); }
  else { t.cone(0, 0, 0, 0.12, 0.13, 5, flint); t.cone(0.13, 0, 0.05, 0.07, 0.09, 5, hex("#5c626c")); }
  return t.a;
}
/** what each thing off the slab costs (as his trade asks) */
const WORTH: Record<string, number> = { Iron: 23, Antler: 15, Stone: 5, Flint: 4 };
