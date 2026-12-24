/**
 * Talking to people: the market tellers and every islander at work.
 *
 * A conversation is a little tree of `Node`s: a line the person says and the answers you can tap. An answer leads to
 * another node, or does something (open the market's Sell or Upgrades tab, open the island upgrades) and ends the
 * talk. The game shows a node in the panel (Hud.talk); whoever you are talking to stops what they are doing, turns
 * to you and talks with their hands until you walk off or say goodbye.
 *
 * Who says what is worked out here from what the game knows when you start talking (`TalkCtx`): the island, its
 * market's prices, your coins and the next thing on the upgrade path, so the hints are always true for this save.
 * Anyone can be given their own conversation; everyone else gets one made from what they are doing (`islanderTalk`).
 */
import { calledFest } from "./festivals";
import { setting } from "./setting";
import type { Market } from "./economy";
import { PRESERVED, priceOf } from "./economy";
import { GOODS } from "./trade";
import { percent, wants, type Want } from "./demand";
import { label } from "./cook";
import { ordersOn, orderText, type Order } from "./customers";

/** what an answer does when it doesn't lead to another line */
export type TalkAct = "sell" | "shop" | "upgrades" | "path" | "close" | "enter" | "standings" | "fair-shop" | "dance" | "deliver" | "ferry" | "jobs" | "prices" | "goods";
export type Choice = { label: string; next?: string; act?: TalkAct; /** "deliver": the order handed over */ order?: Order; /** done as it is tapped, before what comes next */ go?: () => void };
export type Node = { text: string; choices: Choice[] };
export type Talk = { name: string; role: string; icon: string; start: string; nodes: Record<string, Node> };

/** what the game knows when you start talking */
export type TalkCtx = {
  isle: string;
  market: Market | null;
  coins: number;
  /** the next thing on the upgrade path, and what it costs you now */
  next: { icon: string; name: string; cost: number } | null;
  bag: Record<string, number>;
  /** 0..1, 0 = midnight (for "good morning") */
  day?: number;
  /** the day count, and whether a customer's order has been filled today (game/customers.ts) */
  dayN?: number; served?(id: string): boolean;
  /** the next festival, told as news (game/festivals.ts) */
  soon?: string;
  /** what is biting now (game/running.ts), from anyone who fishes */
  sea?: string;
  /** the festival on here now: what the judge and the stall keeper say (game/game.ts festTalk) */
  fest?: { name: string; icon: string; dancing: boolean; contest: null | { name: string; open: boolean; over: boolean; entered: boolean; fee: number; hours: string; rule: string; score: string; place: string; done: boolean; words?: { doing: string; prizes: string; icon: string } } };
};

/** someone you can talk to (an Extra lists them: Folk, the market tellers) */
export type Talker = { id: number; name: string; x: number; y: number; z: number; talk(c: TalkCtx): Talk;
  /** has something of their own to say or do (a judge, a keeper): chosen before a passer-by who happens to stand nearer */
  host?: boolean };
/** how much nearer a host counts as (m) */
export const HOST_NEARER = 1.2;
export type TalkInteraction = {
  /** the nearest person within reach (m) of a point on the ground */
  talkerNear(x: number, z: number, reach?: number): Talker | null;
  /** somebody by name, wherever they are */
  named?(name: string): Talker | null;
  /** the person a tap's ray (from the eye) goes through, within `reach` of the eye */
  talkerUnder(eye: readonly number[], dir: readonly number[], reach?: number): Talker | null;
  /** stop and face this point while you talk (null: back to work) */
  listen(id: number, at: { x: number; z: number } | null): void;
};

/** a ray through a standing figure (a 0.38 m upright cylinder, 1.9 m tall): the distance along it, or null */
export function rayPerson(eye: readonly number[], dir: readonly number[], x: number, y: number, z: number, reach: number): number | null {
  const ox = eye[0]! - x, oz = eye[2]! - z, dx = dir[0]!, dz = dir[2]!, R = 0.38;
  const a = dx * dx + dz * dz; if (a < 1e-6) return null;
  const b = ox * dx + oz * dz, c = ox * ox + oz * oz - R * R, disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > reach) return null;
  const hy = eye[1]! + dir[1]! * t - y;
  return hy >= -0.1 && hy <= 1.95 ? t : null;
}

// ───────────────────────── words ─────────────────────────
const pick = <T>(list: readonly T[], k: number) => list[((k % list.length) + list.length) % list.length]!;
const hello = (c: TalkCtx) => { const d = c.day; if (d === undefined) return "Hello"; return d < 0.22 || d > 0.85 ? "Evening" : d < 0.5 ? "Morning" : "Good day"; };
const lc = (s: string) => s.toLowerCase();
const listAnd = (xs: string[]) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

/** what each island's people say about the others (true to the markets' prices and the sea chart) */
export const ISLE_NEWS: Record<string, string[]> = {
  home: [
    "The harbour town lies north of you, and Gull Skerry east. Both are an easy row.",
    "Keep your garden watered and your oven warm, and you'll never go hungry out here.",
    "The harbour town sells watering cans and hoes, and seed for anything you care to grow.",
    "Every market has a notice board beside it. Carry the mail, a few crates or a passenger and they'll pay you for the trip.",
  ],
  porto: [
    "Gull Skerry, south-east of here, is drowning in fish. They'll pay well for tomatoes and onions though.",
    "Highfield sits up on its cliffs far to the west. Fish fetches a fine price up there, they've only wheat and sheep.",
    "Vinara, out north-east past the rough water, pays the most for jars and bread. You'll want a cog to get through that swell.",
    "A merchantman needs two hands to sail. Hire them here, at the market.",
    "Bram on Gull Skerry sells crab pots and drying racks. Highfield has the scythes; Vinara the brass cans and cellars.",
  ],
  "porto-wood": [
    "The harbour town is down the hill to the south, and the windmills are over east.",
    "Mushrooms come up under the pines here. Take a basket, and something for the pot.",
    "There's a ring for a fire in the clearing. Anyone may cook there.",
  ],
  "porto-ridge": [
    "The mills grind all the town's wheat. The road down goes straight to the harbour.",
    "Walk the cliff path on a clear day and you can see your own isle.",
    "White Bay is south-east of here, down past the farms.",
  ],
  "porto-bay": [
    "The olives on this side are the best on the island. Pick what you like.",
    "Town's a short walk west, over the rise. They'll buy your fish there.",
    "It's quiet here. The big ships keep to the harbour and leave us the beach.",
  ],
  skerry: [
    "Everyone here fishes, so fish sells cheap. Take your catch to the harbour town, or further to Highfield and Vinara.",
    "We'd give a lot for vegetables. Nothing grows on this rock but goats.",
    "The goats up on the ridge want milking. Three milks and a pinch of salt make a cheese.",
    "The far islands are past the open water. A rowboat will swamp out there; get yourself a cog first.",
  ],
  highfield: [
    "Wheat and flour are cheap up here, there's a sea of it. Bread from your own oven sells better elsewhere.",
    "We pay dear for fish, and for a good fish stew. Nobody here has time to sit with a line.",
    "Our sheep need shearing. Help yourself to the wool: Vinara pays half again for it.",
    "Vinara's across the water north-east. They pay best of all for preserved jars.",
    "Mind the cliff stair, it's a long way down to the quay.",
  ],
  vinara: [
    "Pick what grapes you like off the terraces and tread them in our vat. The wine sells best anywhere but here.",
    "Fish fetches a fortune here. We're too busy with the grapes to fish.",
    "Pick all the olives you like, the grove's full. The press is in Carthage town: take the oil on to Highfield or the skerry.",
    "Jars of preserves sell better here than anywhere in the islands.",
    "Bread and flour come dear: we grow vines, not wheat. Highfield is where the grain is.",
  ],
};

const PLURAL: Record<string, string> = { preserved: "jars and dried food", Tomato: "tomatoes", Onion: "onions", Egg: "eggs", Carrot: "carrots", Cabbage: "cabbages", Pumpkin: "pumpkins", Watermelon: "watermelons" };
/** what sells well here today and what doesn't, and why today is different (game/demand.ts) */
function priceTalk(c: TalkCtx) {
  const w = wants(c.isle, c.dayN ?? 0, (c.day ?? 0.5) * 24), name = (x: Want) => PLURAL[x.item] ?? lc(x.item), short = PLURAL[w.short] ?? lc(w.short);
  let s = `I pay best for ${listAnd(w.up.slice(0, 4).map((x) => `${name(x)} (${percent(x.by)})`))}. We've run short of ${short} today, so bring me that if you have it.`;
  if (w.fest) s += ` And with ${calledFest(w.fest)} coming, we want everything for the table.`;
  if (w.down.length) s += ` I can't give much for ${listAnd(w.down.slice(0, 3).map(name))}: everyone here has plenty.`;
  return s;
}

/** something good in your bag to sell here, if you have it */
function bagTalk(c: TalkCtx) {
  const m = c.market, have = Object.entries(c.bag).filter(([k, n]) => n >= 1 && priceOf(k));
  if (!have.length) return "Your bag looks light. Go and catch, pick or bake something, and come back!";
  const mulOf = (k: string) => m?.prices?.[k] ?? (PRESERVED.has(k) ? m?.prices?.preserved : undefined) ?? 1;
  const best = have.sort((a, b) => priceOf(b[0]) * mulOf(b[0]) - priceOf(a[0]) * mulOf(a[0]))[0]![0];
  return mulOf(best) > 1.05 ? `Is that ${lc(label(best))} in your bag? I'll give you a good price for that.` : `I see some ${lc(label(best))} in your bag. Shall we trade?`;
}

function upgradeTalk(c: TalkCtx) {
  const n = c.next;
  if (!n) return "There's nothing more I can point you to just now. If something is still locked, it opens as your rank grows: fish, farm or trade.";
  const left = n.cost - Math.floor(c.coins);
  return left <= 0
    ? `You've ${Math.floor(c.coins)} coins: enough for the ${lc(n.name)} ${n.icon} right now! Shall I show you?`
    : `Next for you is the ${lc(n.name)} ${n.icon}, for ${n.cost} coins. ${left} more to go: keep selling and you'll have it soon.`;
}

// ───────────────────────── the market tellers ─────────────────────────
export type TellerSpec = { name: string; greet: string };
export const TELLERS: Record<string, TellerSpec> = {
  porto: { name: "Marta", greet: "Welcome to the harbour market! Fish, bread, oil, I buy it all." },
  skerry: { name: "Old Bram", greet: "Fish quay's open, not that we're short of fish round here." },
  highfield: { name: "Hedda", greet: "You climbed all those steps? Or came by boat? Either way, welcome to the quay." },
  vinara: { name: "Lucio", greet: "Welcome to Vinara pier! Taste the wine later, trade first." },
};

/** what each island's market sells for the garden and the catch (game/kit.ts, game/economy.ts SHOP) */
export const SHOP_TALK: Record<string, string> = {
  porto: "Watering cans and hoes, and seed for tomatoes, onions, basil and wheat. Salt too, for a barrel of fish. Plant it, water it, and it grows itself!",
  skerry: "Crab pots: drop one off the mole and come back for crabs. And drying racks, so your fish keeps for good. Salt's cheap here.",
  highfield: "Scythes, for real fields of wheat. Wheat seed for next to nothing, and a hot compost bin: twice the compost from whatever goes off at home.",
  vinara: "A brass watering can that holds twenty, and a cool cellar for your house: food in it keeps four times longer. Tomato, basil, strawberry and melon seed, cheap.",
};

export function tellerTalk(c: TalkCtx): Talk {
  const t = TELLERS[c.isle] ?? { name: "The teller", greet: "Welcome to the market!" }, m = c.market;
  const menu = (): Choice[] => [
    { label: "🪙 Let's trade", act: "sell" },
    ...(setting.lake && !GOODS[c.isle] ? [] : [{ label: "📦 What goods do you sell?", act: "goods" } as Choice]),
    { label: "💰 What sells well here?", next: "prices" },
    { label: "🧺 Who's buying today?", next: "orders" },
    ...(setting.lake ? [] : [{ label: "📜 Any work going?", act: "jobs" } as Choice]),
    { label: "🧰 What tools and seeds do you sell?", next: "tools" },
    { label: `${setting.lake ? "🏠" : "🏝"} What should I save for?`, next: "upgrades" },
    { label: setting.lake ? "🧭 Any news from the road?" : "🧭 What do the other islands want?", next: "isles" },
    { label: "👋 Goodbye", next: "bye" },
  ];
  const news = ISLE_NEWS[c.isle] ?? ISLE_NEWS.porto!, open = ordersOn(c.isle, c.dayN ?? 0, m).filter((o) => !c.served?.(o.id));
  return {
    name: t.name, role: m?.name ?? "Market", icon: "🧑‍🌾", start: "hi",
    nodes: {
      hi: { text: `${hello(c)}! I'm ${t.name}. ${t.greet} ${bagTalk(c)}`, choices: menu() },
      prices: { text: priceTalk(c), choices: [{ label: setting.lake ? "📈 Show me the prices" : "📈 And on the other islands?", act: "prices" }, { label: "🪙 Then let's trade", act: "sell" }, { label: "💬 Something else…", next: "more" }, { label: "👋 Goodbye", next: "bye" }] },
      orders: { text: open.length ? `${open.map((o) => `${o.who} wants ${orderText(o)}, for ${o.pay} coins.`).join(" ")} They're standing about by the stall, and they pay better than I do.` : "Everyone's had what they came for. There'll be new orders tomorrow.", choices: [{ label: "💬 Something else…", next: "more" }, { label: "👋 Goodbye", next: "bye" }] },
      tools: { text: SHOP_TALK[c.isle] ?? SHOP_TALK.porto!, choices: [{ label: "🧺 Show me the shop", act: "shop" }, { label: "💬 Something else…", next: "more" }, { label: "👋 Goodbye", next: "bye" }] },
      upgrades: { text: upgradeTalk(c), choices: [{ label: "🏝 Show me the upgrades", act: "upgrades" }, { label: "💬 Something else…", next: "more" }, { label: "👋 Goodbye", next: "bye" }] },
      isles: { text: news.slice(0, 3).join(" "), choices: [{ label: setting.lake ? "📈 Show me every town's prices" : "📈 Show me every island's prices", act: "prices" }, { label: "💬 Something else…", next: "more" }, { label: "👋 Thanks, goodbye", next: "bye" }] },
      more: { text: "What else can I do for you?", choices: menu() },
      bye: { text: pick(setting.lake ? ["Safe roads!", "Come back with a full cart!", "Mind the geese, they bite.", "Until next time, friend."] : ["Fair winds!", "Come back with a full hold!", "Mind the gulls, they steal from the counter.", "Until next time, friend."], Math.floor(c.coins)), choices: [{ label: "👋 Bye", act: "close" }] },
    },
  };
}

// ───────────────────────── islanders ─────────────────────────
/** what someone is busy with, as the game's folk see it */
export type Busy = "fish" | "mend" | "hoe" | "scythe" | "pick" | "weed" | "tread" | "draw" | "lean" | "carry" | "talk" | "stand" | "dance" | "play" | "clap";
export const HI: Record<Busy, string[]> = {
  fish: ["Shh, you'll scare them off. …Ah, never mind, they're not biting anyway.", "Quiet day on the water. Want to know a secret?"],
  mend: ["These nets don't mend themselves. Sit a while, if you like.", "Every storm, another hole. Hello there."],
  hoe: ["Hard ground today. Good for the arms, bad for the back!", "Hello! Mind the rows, I just hoed them."],
  scythe: ["Stand clear of the blade, friend! Harvest waits for no one.", "The wheat's heavy this year. Good bread coming."],
  pick: ["Want a taste? Go on, one won't be missed.", "Ripe and sweet today. Hello!"],
  weed: ["Oof, my knees. Weeds grow faster than anything I plant.", "Hello down here! Don't step on the seedlings."],
  tread: ["Squish, squish! Best job on the island. Come to try?", "Hello! Don't mind the purple feet."],
  draw: ["The well's sweet water, the best on the island.", "Thirsty? There's plenty."],
  lean: ["The flock's grazing nicely. Just you and me and the sheep up here.", "Easy, they spook at strangers. Hello though."],
  carry: ["Heavy load, can't stop long!", "Coming through! Oh, hello."],
  talk: ["Nice to see a new face around here.", "Oh, hello! We were just talking about you, the newcomer."],
  stand: ["Lovely weather for it, isn't it?", "Hello, stranger! New to the islands?"],
  dance: ["Come on, join the ring! Nobody minds the steps.", "Whew! I'm out of breath. Isn't it grand?"],
  play: ["Any requests? I know three tunes, and they all sound the same!", "Dance, friend! The fiddle's not for listening."],
  clap: ["Best night of the year, this.", "Look at them go! Will you dance?"],
};
export const TIP: Record<Busy, string[]> = {
  fish: ["Look for ripples, a jumping fish and gulls overhead: that's a school. Cast right over it, and tap the circle when the ring meets it.", "A sailboat's better than a rowboat for fishing. The fish come quicker out where she can take you."],
  mend: ["Barrels are for fish, crates for produce and jars for oil. Pack a crate full and it sells for more than the loose goods.", "Carry a crate to your boat and load it aboard. Bigger boats hold more crates."],
  hoe: ["Tomatoes, onions and basil grow back after you pick them. Come back to the garden every few minutes.", "A second garden plot doubles your harvest. Worth saving for."],
  scythe: ["Swing the scythe through standing wheat, then walk over what you cut to gather it. Three wheat grind into one flour.", "Flour, tomatoes and basil make a pizza. That sells far better than the wheat."],
  pick: ["Pick olives when they're dark. Eight make a jar of oil at the press.", "Fresh goods sell, but cooked or preserved goods sell for much more."],
  weed: ["Eat before your belly's empty: a hungry body can't run.", "A fish stew fills you right up: two fish, two tomatoes and an onion.", "Food gone off? Don't throw it out. Your compost heap turns it into feed for the garden."],
  tread: ["Jars from a preserving bench pay the most of anything at market.", "Every island pays different prices. Buy where it's cheap, sell where it's dear."],
  draw: ["Caught out after dark? A bedroll from the market lets you sleep on any island.", "Sit and rest on a bench when your legs are tired. Nobody minds.", "Your house can grow: a cottage, then a farmhouse. Ask at any market about upgrades."],
  lean: ["A sheep gives wool, a goat milk and a hen an egg. Give them a while and they'll have more.", "Animals can be picked up and carried. Just don't drop them in the sea.", "Get a boat with sails before trying the far islands. The swell out there is no joke."],
  carry: ["Cargo pays better carried in crates. Load them aboard and sail them to a market that wants them.", "If you're stuck, there's a ferry at the dock. The captain will always see you home."],
  talk: ["The market teller knows what sells best. Have a word before you trade.", "Tap your coins at the top to see what you can save for next."],
  stand: ["Walk up to a door and press the door button. Most houses don't mind a visitor.", "Bikes are quicker than walking on the roads. Hop on one."],
  dance: ["Dance once at every festival and you get a keepsake to take home.", "There's a stall at every fair with things you can't buy anywhere else."],
  play: ["The year goes round: a festival every season, on its last day.", "Sleep in your own bed: you'll wake rested and not get hungry so fast."],
  clap: ["The fishing contests pay a cup and coins, and they'll mount the winner's fish.", "Shells and sea glass wash up on the beaches every morning. Pretty on a shelf!"],
};

/** the ferry's captain (game/ferry.ts), the same at every island */
export const CAPTAIN = "Captain Barnaby";
export function captainTalk(c: TalkCtx): Talk {
  const k = Math.floor(c.coins) + Math.floor((c.day ?? 0) * 24), ride = { label: "⛴ Take me across", act: "ferry" as const }, bye = { label: "👋 Goodbye", next: "bye" };
  return {
    name: CAPTAIN, role: "Ferry captain", icon: "🧔", start: "hi",
    nodes: {
      hi: { text: `${hello(c)}! ${CAPTAIN}, at your service. Where shall I sail you?`, choices: [ride, { label: "💬 How does it work?", next: "how" }, { label: "🌊 What's it like out there?", next: "sea" }, bye] },
      how: { text: "Pick an island, pay the fare and take a seat. The further it is, the more it costs. If your purse is short I'll still see you home. You come with what's in your bag; for crates you'll want your own ship.", choices: [ride, { label: "⚓ And my boats?", next: "boats" }, bye] },
      boats: { text: "They stay where you moored them. Ring the bell at the boathouse and your ship is brought to that dock, whichever island she's at.", choices: [ride, bye] },
      sea: { text: pick(["The far islands lie past the big swell. A rowboat turns back out there, but she's a steady old thing, my ferry.", "I've seen whales off Vinara, big as a chapel. Keep your eyes open on the way.", "Calm as a pond round the home waters. It's past them that you hold on to your hat."], k), choices: [ride, bye] },
      bye: { text: pick(["Fair winds to you!", "I'll be here when you need me.", "Mind the gap between boat and dock!"], k), choices: [{ label: "👋 Bye", act: "close" }] },
    },
  };
}

/** a conversation made from what an islander is doing */
export function islanderTalk(name: string, busy: Busy, k: number, c: TalkCtx): Talk {
  const news = ISLE_NEWS[c.isle] ?? ISLE_NEWS.home!, role = ROLE[busy];
  const shop = c.market ? [{ label: "🏪 Where's the market?", next: "market" }] : [];
  return {
    name, role, icon: "🙂", start: "hi",
    nodes: {
      hi: { text: `${hello(c)}! I'm ${name}. ${pick(HI[busy], k)}`, choices: [{ label: "💡 Any advice?", next: "tip" }, { label: "🗞 What's the news?", next: "news" }, ...shop, { label: "👋 Goodbye", next: "bye" }] },
      tip: { text: busy === "fish" && c.sea ? c.sea : pick(TIP[busy], k + 1), choices: [{ label: "💡 Anything else?", next: "tip2" }, { label: "🗞 What's the news?", next: "news" }, { label: "👋 Thanks!", next: "bye" }] },
      tip2: { text: pick(TIP[busy], k), choices: [{ label: "🗞 What's the news?", next: "news" }, { label: "👋 Thanks!", next: "bye" }] },
      news: { text: c.soon ?? pick(news, k), choices: [{ label: "🗞 Anything else?", next: "news2" }, { label: "💡 Any advice?", next: "tip" }, { label: "👋 Goodbye", next: "bye" }] },
      news2: { text: pick(news, k + 1), choices: [{ label: "💡 Any advice?", next: "tip" }, { label: "👋 Goodbye", next: "bye" }] },
      market: { text: `${c.market!.name}. Look for the striped awning. ${(TELLERS[c.isle]?.name ?? "The teller")} runs it, and knows what sells.`, choices: [{ label: "👋 Thanks!", next: "bye" }] },
      bye: { text: pick(["Take care now.", "See you around!", "Back to work for me.", "Mind how you go."], k), choices: [{ label: "👋 Bye", act: "close" }] },
    },
  };
}
export const ROLE: Record<Busy, string> = {
  fish: "Fisher", mend: "Net mender", hoe: "Farmer", scythe: "Harvester", pick: "Picker", weed: "Gardener", tread: "Grape treader",
  draw: "Water carrier", lean: "Shepherd", carry: "Porter", talk: "Islander", stand: "Islander", dance: "Dancer", play: "Fiddler", clap: "Islander",
};
/** (medieval/terms.ts has its own names, news and advice) */
export const MEN = ["Nikos", "Tomas", "Aurelio", "Yannis", "Pietro", "Matteo", "Corin", "Stavros", "Emil", "Dario"];
export const WOMEN = ["Elena", "Rosa", "Mira", "Sofia", "Lena", "Irini", "Chiara", "Thea"];
/** a name for the k-th islander (women in skirts and old women get theirs from the second list) */
export const nameFor = (k: number, woman: boolean, old: boolean) => (old ? "Old " : "") + pick(woman ? WOMEN : MEN, k * 3 + (woman ? 1 : 0));

// ───────────────────────── at a festival ─────────────────────────
/** the contest's judge, at a table at the fair: the rules, signing up, how it stands, the prizes */
export function judgeTalk(name: string, c: TalkCtx): Talk {
  const f = c.fest, k = f?.contest;
  const bye: Choice = { label: "👋 Goodbye", next: "bye" };
  if (!f || !k) return { name, role: "Judge", icon: "🧑‍⚖️", start: "hi", nodes: { hi: { text: "The contest's over for this year. Come back next year!", choices: [{ label: "👋 Bye", act: "close" }] } } };
  const hi = k.done ? `That's the ${k.name} done for this year. ${k.place}`
    : k.over ? `The ${k.name}'s over! ${k.entered ? k.place : "Next year, sign up early!"}`
    : k.entered ? `You're ${k.words?.doing ?? "fishing"} the ${k.name}. ${k.score} ${k.place}`
    : k.open ? `${hello(c)}! The ${k.name} is on till ${k.hours.split("–")[1]}. ${k.rule} Entry's ${k.fee} coins. Fancy it?`
    : `${hello(c)}! The ${k.name} starts at ${k.hours.split("–")[0]}. ${k.rule}`;
  const choices: Choice[] = [];
  if (!k.entered && k.open && !k.done) choices.push({ label: `${k.words?.icon ?? "🎣"} Sign me up (${k.fee} 🪙)`, act: "enter" });
  if (k.entered || k.over) choices.push({ label: "📋 How does it stand?", act: "standings" });
  choices.push({ label: "🏆 What are the prizes?", next: "prizes" }, bye);
  return {
    name, role: `${f.icon} ${k.name} judge`, icon: "🧑‍⚖️", start: "hi",
    nodes: {
      hi: { text: hi, choices },
      prizes: { text: k.words?.prizes ?? "First: 60 coins, the gold cup, and I'll have your best fish mounted for your wall. Second: 30 and the silver cup. Third: 15 and the bronze. Fish anywhere round the island; I hear about every catch!", choices: choices.filter((x) => x.next !== "prizes") },
      bye: { text: pick(k.words ? ["Good luck, friend.", "Aim true!"] : ["Tight lines!", "May the big one bite!", "Good luck, friend."], Math.floor(c.coins)), choices: [{ label: "👋 Bye", act: "close" }] },
    },
  };
}
/** the fair's stall keeper: things you can only get at this festival */
export function stallTalk(name: string, c: TalkCtx): Talk {
  const f = c.fest;
  return {
    name, role: f ? `${f.icon} ${f.name} stall` : "Fair stall", icon: "🧺", start: "hi",
    nodes: {
      hi: { text: `${hello(c)}! ${f ? `Happy ${f.name}!` : ""} Everything here's made for the festival: you won't find it in any market.${f?.dancing ? " And the dancing's started!" : ""}`, choices: [{ label: "🛍 Show me", act: "fair-shop" }, { label: "📜 Can I bring you anything?", act: "jobs" }, ...(f?.dancing ? [{ label: "💃 Join the dance", act: "dance" as const }] : []), { label: "👋 Goodbye", act: "close" }] },
    },
  };
}
