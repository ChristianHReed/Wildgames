/**
 * What the realm's people ask of you (game/quests.ts has how it works): daily bounties, hunts and rides, and the tales
 * that are told once. The places are in world metres; `npm run realm` checks each is dry, open ground out of town, that
 * the people are who they say, and that nothing asked for could be bought and handed over at a gain every day.
 */
import type { Quest, Told, Prey } from "../game/quests";
import { GOLD, TOWN, TOWN2, TOWN3 } from "./terms";
import { IRON } from "./ironwood";
import type { Vow } from "./feasts";
import { KETTLE_AT } from "./crags";

type At = { x: number; z: number; where: string };
const at = (x: number, z: number, where: string): At => ({ x, z, where });
/** the ids of the boards their quests are counted at (Errands): Lakeby's, Millwath's the castle's and Saltwick's */
export const LAKE = "lakeside", MILL = "millford", KEEP = "aldermere", QUAY = "saltmouth";
const SQUARE = `by ${TOWN}'s market`, HALL = "in the castle";

/** where the serjeants know of beasts, round the castle and round Lakeby */
export const CASTLE_WOODS: readonly At[] = [at(-1256, 481, "west of the castle"), at(-1060, 240, "north of the castle"), at(-1100, 680, "south of the castle"), at(-1330, 640, "in the hills past the castle")];
export const LAKE_WOODS: readonly At[] = [at(10, -220, "on the north road"), at(260, -60, "on the east road"), at(-240, -60, "in the woods to the west")];
/** where a pedlar's pack may have come off, along the roads */
export const DROPPED: readonly At[] = [at(-420, 20, "by the west road"), at(-240, 14, "by the west road"), at(-655, 226, "by the Millwath road"), at(14, -154, "by the north road"), at(250, -36, "by the east road")];
const pick = <T>(l: readonly T[], day: number, salt: number) => l[((day * 7 + salt * 3) % 101) % l.length]!;

const bounty = (from: string, where: string, credit: string, woods: readonly At[], beasts: readonly (readonly [Prey, number, number, string])[], salt: number, thanks: string) => (day: number): Quest => {
  const [kind, n, pay, name] = pick(beasts, day, salt), w = pick(woods, Math.floor(day / 2) + day, salt + 1);
  return { id: "", icon: { wolf: "🐺", bear: "🐻", lion: "🐆", dead: "💀", king: "👑", deer: "🦌", boar: "🐗", goat: "🐐", greatwolf: "🐺", troll: "🧌" }[kind], name, from, where, credit, pay,
    ask: `${kind === "wolf" ? "Wolves have" : kind === "bear" ? "A bear has" : "A lynx has"} been seen ${w.where}, and folk have to travel. I'll pay for ${n === 1 ? "it" : "two of them"} brought down.`,
    yes: `They keep ${w.where}. Go armed, and don't go hungry. Come and tell me when it's done.`,
    steps: [{ do: "hunt", kind, n, at: w, where: w.where }, { do: "talk", who: from, say: thanks }] };
};
/** Marjory's table, by the day */
const TABLE: readonly (readonly [Prey, number, number, string])[] = [["deer", 2, 48, "Venison, she says, and plenty of it."], ["boar", 2, 58, "He wants boar. He wants the head on a dish, too, looking at people."], ["goat", 2, 52, "Goat, from up in the hills. Don't ask me. He read it in a book."]];
/** the grave mounds (barrows.ts), and how folk speak of them */
export const MOUNDS = at(-1530, -330, "at the barrows");
const RIDES = ["Godfrey", "Edric", "Rosamund"] as const;

/** what may be sworn at the Yule fire (feasts.ts): hunting that can't be bought, told to the jarl when it is done */
export const VOWS: readonly (Vow & { kind: Prey; n: number; pay: number })[] = [
  { id: "vow-wolves", icon: "🐺", name: "Bring down three wolves", sub: "Jarl Aldermere pays 120 for a kept vow", kind: "wolf", n: 3, pay: 120 },
  { id: "vow-bear", icon: "🐻", name: "Bring down a bear", sub: "They sleep till spring. 110 for a kept vow", kind: "bear", n: 1, pay: 110 },
  { id: "vow-boar", icon: "🐗", name: "Bring down three boar", sub: "90 for a kept vow", kind: "boar", n: 3, pay: 90 },
];
const sworn = VOWS.map((v): Quest => ({ id: v.id, icon: v.icon, name: `Your vow: ${v.name.toLowerCase()}`, from: "Jarl Aldermere", where: `${HALL} hall`, credit: KEEP, pay: v.pay, sworn: true,
  ask: "You swore it at the Yule fire.", yes: "You swore it before them all. Come and tell me when it is done.",
  steps: [{ do: "hunt", kind: v.kind, n: v.n }, { do: "talk", who: "Jarl Aldermere", say: "Sworn at the fire, and kept. There are men twice your size who can't say it. Sit, and take this." }] }));

export const QUESTS: readonly Told[] = [
  ...sworn,
  // ── every day ──
  { id: "bounty-castle", on: bounty("Serjeant Oda", `${HALL} yard`, KEEP, CASTLE_WOODS, [["wolf", 2, 76, "Wolves by the castle"], ["bear", 1, 92, "A bear by the castle"], ["wolf", 2, 76, "Wolves by the castle"], ["lion", 1, 88, "A lynx by the castle"]], 1, "That's the best news since the ale came. Here's your bounty. I'd have gone myself, but there's the knee.") },
  { id: "bounty-road", on: bounty("Serjeant Hew", SQUARE, LAKE, LAKE_WOODS, [["wolf", 2, 72, "Wolves on the road"], ["wolf", 2, 72, "Wolves on the road"], ["bear", 1, 88, "A bear on the road"]], 4, "Then the road's open again. The lads will be glad of it. So will I. Here you are.") },
  { id: "bounty-barrows", on: () => ({ id: "", icon: "💀", name: "Quiet at the barrows", from: "Serjeant Oda", where: `${HALL} yard`, credit: KEEP, pay: 84, needs: ["barrow-lights"],
    ask: "They're walking again, out at the mounds. They don't come this far, but the shepherds have stopped going that way, and then the mutton stops. Two of them put to rest, properly.", yes: "Properly means burnt. Take wood. The knee sends its regrets.",
    steps: [{ do: "hunt", kind: "dead", n: 2, at: MOUNDS, where: MOUNDS.where }, { do: "talk", who: "Serjeant Oda", say: "Two fewer. It never lasts, but nor does mutton. Here." }] }) },
  { id: "table", on: (day) => {
    const [kind, n, pay, why] = pick(TABLE, day, 2);
    return { id: "", icon: "🍖", name: "For the jarl's table", from: "Marjory", where: "in the castle kitchen", credit: KEEP, pay, ask: `Guests tonight, and nobody told me till now. ${why}`, yes: "Keep the meat you bring down. The lads will carry in the rest. Just tell me when it's done.",
      steps: [{ do: "hunt", kind, n }, { do: "talk", who: "Marjory", say: "You're an angel, and you've got blood on my floor. Off with you, and take your money." }] };
  } },
  { id: "saddle-hunt", on: () => ({ id: "", icon: "🏇", name: "A deer from the saddle", from: "Dame Philippa", where: SQUARE, credit: LAKE, pay: 66,
    ask: "My jarl has told the whole shire that he shoots deer from a galloping horse. He falls off at a trot. One deer, with the bow, from the saddle, and he need never prove it.", yes: "On horseback, mind, and with the bow. People do check.",
    steps: [{ do: "hunt", kind: "deer", n: 1, how: { cls: "bow", saddle: true } }, { do: "talk", who: "Dame Philippa", say: "Marvellous. He was there all along, you understand, just behind a tree." }] }) },
  { id: "fast-ride", on: (day) => { const who = pick(RIDES, day, 3); return { id: "", icon: "⏳", name: `A letter for ${who}`, from: "Master Lambert", where: `in the guildhall, ${TOWN2}`, credit: MILL, pay: 58,
    ask: `This has to be with ${who} in ${TOWN} before the ink is dry. Two and a half minutes, no more. You have a horse?`, yes: "Then why are you still standing here? Whistle for it: ☰, Arms.",
    steps: [{ do: "ride", who, secs: 150, say: "From Lambert? He always writes as though the house were on fire. Here, he said to pay you." }] }; } },
  { id: "lost-pack", on: (day) => { const w = pick(DROPPED, day, 5); return { id: "", icon: "🎒", name: "Something fell off", from: "Tybalt", where: "by his wagon, on the square's east side", credit: LAKE, pay: 34, needs: ["pack"],
    ask: `It's happened again. A pack, ${w.where}. I heard it go, and I thought, that'll be nothing.`, yes: "I've bought new rope. I've bought it twice.",
    steps: [{ do: "find", look: "pack", what: "the pack", spots: [w], where: w.where, found: ["🎒 One pack of ribbons and buttons, hardly muddy"] }, { do: "talk", who: "Tybalt", say: "Not a button missing! I counted. I shall tie it on this time." }] }; } },

  // ── told once ──
  { id: "barrel", icon: "🍺", name: "The barrel", from: "Edric", where: `in the inn, ${TOWN}`, credit: LAKE, pay: 45,
    ask: "Winifred at the Black Swan owes me for a barrel of ale. She says it leaked. I say it leaked into her. Next time you're in Millwath, find out, will you?", yes: "The Black Swan, in Millwath, down the west road. Don't let her give you the eel pie story.",
    steps: [
      { do: "talk", who: "Winifred", say: "Still on about that? It came in here as light as a drum. If Edric wants to know why, he can ask Old Jory. He was on the river landing when it came off the boat." },
      { do: "talk", who: "Old Jory", say: "The barrel. Aye. Beautiful thing, the way it rolled. Hick had hold of it, and then Hick didn't. Been the best fishing I ever had here, since." },
      { do: "talk", who: "Hick the porter", say: "Jory told you. Of course he did. All right! It went in the river, and I never said. Here's the price of it. Tell Edric I'm sorry, and tell Winifred I'm sorrier." },
      { do: "talk", who: "Edric", say: "In the river! So she was telling the truth. I'll have to be polite to her now. This is worse than losing the ale." },
    ] },
  { id: "pack", icon: "🎒", name: "The pedlar's packs", from: "Tybalt", where: "by his wagon, on the square's east side", credit: LAKE, pay: 40, gain: "round-shield",
    ask: "I came in from Millwath last night with three packs fewer than I set out with. They'll be along the west road, if the foxes haven't taken up trade. I've a shield here I can't sell, if you'd look.", yes: "Follow the west road. Three packs. One of them rattles.",
    steps: [{ do: "find", look: "pack", what: "the packs", where: "along the west road", spots: [{ x: -196, z: 18 }, { x: -322, z: 31 }, { x: -506, z: 66 }], found: ["🎒 Needles, ribbon and a very good cheese. Two more to find", "🎒 This one rattles. One more, further along", "🎒 Hats, slightly slept in. Something with a tail runs off"] },
      { do: "talk", who: "Tybalt", say: "All three! And the cheese. You're an honest soul, there can't be many left. Take the shield, and don't ask why nobody would buy it." }] },
  { id: "fold", icon: "🐑", name: "Wolves at the fold", from: "Amice", where: `with the sheep, south of ${TOWN2}`, credit: MILL, pay: 35, gain: "boar-spear",
    ask: "Two lambs since Sunday. They come over the plough from the south, as soon as the light goes. I have a crook and a loud voice, and they've got used to both.", yes: "South of here, across the fields. There's a pair of them at the least.",
    steps: [{ do: "hunt", kind: "wolf", n: 2, at: { x: -680, z: 640 }, where: "south of Millwath" }, { do: "talk", who: "Amice", say: "I heard them go quiet. Here, this was my father's boar spear. He'd sooner it was used than hung over a door." }] },
  { id: "smith", icon: "⚒️", name: "The smith's order", from: "Godfrey", where: `in the smithy, ${TOWN}`, credit: LAKE, pay: 80, gain: "mail-coif",
    ask: "I've six bridles and a bellows to finish, and nothing to finish them with. Bring me hides, and wood for the fire, and I'll see your ears stay on your head.", yes: "Five hides first. Any beast will do, it's not going to a wedding. Then a stack of wood.",
    steps: [{ do: "bring", who: "Godfrey", item: "Hide", n: 5, hint: "From what you hunt", say: "Good hides. That one's still got an arrow in it. Now the wood, and we're square." }, { do: "bring", who: "Godfrey", item: "Wood", n: 20, hint: "Fell trees with the axe", say: "That'll burn. Hold still. There: a mail coif, and it fits, near enough. Mind it doesn't catch your hair." }] },
  { id: "letter", icon: "💌", name: "Lady Aveline's letter", from: "Lady Aveline", where: `by ${TOWN2}'s market`, credit: MILL, pay: 40, gain: "horn-bow", needs: ["barrel"],
    ask: `I need a letter in Dame Philippa's hand, in ${TOWN}, before my uncle's messenger gets there. He left a moment ago, and he rides well. You would have two and a half minutes.`, yes: "Ride! Whistle for your horse (☰, Arms), and keep to the road.",
    steps: [{ do: "ride", who: "Dame Philippa", secs: 150, strict: true, say: "From Aveline? Oh, the clever girl. So her uncle means to sell the hunting woods. Tell her yes, and tell her I shall wear the green." },
      { do: "talk", who: "Lady Aveline", say: "She said yes? Then the woods are safe, and my uncle may sulk. You ride like someone who ought to have this. It is a horn bow, made for the saddle." }] },
  { id: "brow", icon: "⟦brow⟧", name: "The whitest flower", from: "Hilda", where: `in the herb house, ${TOWN}`, credit: LAKE, pay: 70,
    ask: "There's a flower called Baldr's brow. It closes a wound overnight, and I haven't had any since I was a girl, because the only ones who grow it are the elves, and they don't care for visitors.", yes: "North-east of here, a good way, up in the old wood on the hills. Look for small things out of place. Then get down low and go softly: one noise and they'll be gone. And don't you dare cut a tree up there.",
    steps: [{ do: "find", look: "tracks", what: "signs of the elves", where: "in the hills to the north-east", spots: [{ x: 152, z: -930 }, { x: 197, z: -1090 }, { x: 230, z: -1192 }], found: ["🌿 Footprints, bare and very light. They don't bend the grass. They go north", "🌿 Shavings of ash wood, curled like hair, and a thread of grey-green wool", "🌿 Small lights, away among the trees to the north. Crouch now, and find the way in through the thorns"] },
      { do: "bring", who: "Hilda", item: "Baldr's brow", n: 3, hint: "In the elves' grove. Go crouched: noise makes them vanish", say: "Oh, look at them. White as milk. So they're still up there! I'll buy more, whenever you have them. Put two in a pot of honey and you'll have a salve that could mend a cart." }] },
  { id: "passes", icon: "🐆", name: "The lynx in the passes", from: "Serjeant Hew", where: SQUARE, credit: LAKE, pay: 60, gain: "steel-greaves", needs: ["pack"],
    ask: "Something is taking pack mules on the way up to the passes. The lads say a ghost. I say a lynx, but I'd like to be sure before I tell them.", yes: "Go out by the east road and look for tracks. And look behind you.",
    steps: [{ do: "find", look: "tracks", what: "the tracks", where: "along the east road", spots: [{ x: 196, z: -40 }, { x: 300, z: -50 }, { x: 387, z: -83 }], found: ["🐾 Round prints, no claws. That's a big cat, going uphill", "🐾 Here it lay and watched the road", "🐾 Fresh. It isn't far off now"] },
      { do: "hunt", kind: "lion", n: 1, at: { x: 480, z: -120 }, where: "below the passes" }, { do: "talk", who: "Serjeant Hew", say: "So it was a lynx. I'll tell them you fought a ghost, they'll like it better. These are steel. It's always the legs they go for." }] },
  { id: "east-noise", icon: "🗿", name: "The noise in the east", from: "Serjeant Hew", where: SQUARE, credit: LAKE, pay: 45,
    ask: "Thunder, every fine day, out past the end of the east road. Thunder doesn't stop for dinner. This does. Go and see what's up there, will you, and be polite to it.", yes: "Follow the road east till it climbs to the mountain wall. It's a long way. Take the horse, and take some ale.",
    steps: [{ do: "talk", who: "Bergel", say: "Thunder? That's Aurnir, putting his stone down. He could be gentler. Tell your serjeant we've been here since before there was a road, and we'd like it swept. And stay off the snow up the path, unless you've left something on the flat stone." },
      { do: "talk", who: "Serjeant Hew", say: "Giants. With a shop. I'll put it down as thunder. Here, for your trouble, and for not telling the lads." }] },
  { id: "giant-wage", icon: "🍺", name: "The giant's wages", from: "Bergel", where: "under the stone at the giants' pass", credit: KEEP, pay: 40, gain: "winged-spear", needs: ["east-noise"],
    ask: "My father built your jarl's wall in one winter, for a bet. They said they'd pay him in ale. That was eighty years ago. I'm not angry. Go and ask the jarl if he is a man who pays.", yes: "Aldermere, in the west. Tell him it stands because my father says so.",
    steps: [{ do: "talk", who: "Jarl Aldermere", say: "So it's true! My grandfather swore it was only a story. Four jugs of ale, that was the bargain. Osbert brews in Millwath. Take them over there with my name on them, and tell me he doesn't want the wall back." },
      { do: "bring", who: "Bergel", item: "Ale", n: 4, hint: "Osbert brews and sells it in Millwath", say: "Eighty years, and it's still cold. He'll cry. He'll say it's the smoke. This was his toothpick. On you it's a spear. Tell the jarl the wall is his, now, and we'll look after our end of the mountain." }] },
  { id: "stone", icon: "🌊", name: "A stone for Arni", from: "Gunnora", where: `at the fishmonger's, ${TOWN3}`, credit: QUAY, pay: 170,
    ask: "My brother Arni went down in Rán's deep, him and eight ships with him. The old folk say she likes gold, and he had none on him. There's no body to bury. I want a stone for him on the hill, with his name in gold, and it ought to be gold out of there.",
    yes: "It takes a boat that can stand up to it: a knarr, a merchant, a longship. The harbourmaster will see you off. Look for the masts, and for a gleam in the water.",
    steps: [{ do: "bring", who: "Gunnora", item: GOLD, n: 2, hint: "Let a grapnel down where the water gleams, in Rán's deep", say: "This was somebody's. Well. It's Arni's now. I shall have it beaten thin, and there'll be enough for all the names. Here, take this, and don't argue. He'd have argued." }] },
  { id: "feast", icon: "🍗", name: "The feast at Aldermere", from: "Marjory", where: "in the castle kitchen", credit: KEEP, pay: 290, needs: ["fold"],
    ask: "Forty to dinner on Sunday. Forty! I need deer, I need boar, I need ten good pieces of meat for the pies, and I need ale, because by the third course nobody will taste anything else.", yes: "Deer first, then boar. Hang on to the meat, I'll want it.",
    steps: [{ do: "hunt", kind: "deer", n: 2 }, { do: "hunt", kind: "boar", n: 2 }, { do: "bring", who: "Marjory", item: "Wild meat", n: 10, hint: "From the deer and boar you hunt", say: "Put it there. No, there. Now the ale: six jugs, and it has to be Osbert's, or they'll notice." },
      { do: "bring", who: "Marjory", item: "Ale", n: 6, hint: "Osbert brews and sells it in Millwath", say: "Bless you. Go up to the hall and tell my jarl his dinner is safe. He's been pacing." },
      { do: "talk", who: "Jarl Aldermere", say: "You're the one who filled my table? Then sit at it, any time you please. And hold out your hand. Hunters never ask, I've noticed." }] },
  { id: "barrow-lights", icon: "🕯️", name: "Lights on the barrows", from: "Serjeant Oda", where: `${HALL} yard`, credit: KEEP, pay: 130,
    ask: "The watch sees lights out west, at the old grave mounds, and one of my lads swears he heard somebody asking for ale. Nobody will go and look. I've told them the dead don't drink. Go by day, would you, and see who does?", yes: "The road goes round the hill and out over the plain. By day, mind. And go in softly: the ship mound, he said.",
    steps: [{ do: "talk", who: "Ketil", say: "It was me. I called out, and he dropped his spear and ran. I have been dead a long time, and nobody has offered me a drink. Three jugs, and I'll tell you what your serjeant wants to know." },
      { do: "bring", who: "Ketil", item: "Ale", n: 3, hint: "Osbert brews and sells it in Millwath", say: "Ah. No, nothing. But I remember it. Tell her this: they walk after dark, they stay by the mounds, and they fear fire. If she must send somebody, send them with wood." },
      { do: "talk", who: "Serjeant Oda", say: "So the dead do drink. I owe a lad an apology and a spear. After dark, by the mounds, and they fear fire. That I can work with. Here's for the ale, and for going in." }] },
  { id: "sisters", icon: "🧶", name: "Asa's sisters", from: "Asa", where: "in the weaver's mound, at the barrows", credit: KEEP, pay: 120, needs: ["barrow-lights"],
    ask: "They walk, and they don't know what for. All of them, not only mine. I hear their feet go round and round while I work. Give three of them a rest. I have silver from the days when I was paid for this.", yes: "Fire, where they fall. Any three. It's all one to them, and to me.",
    steps: [{ do: "hunt", kind: "dead", n: 3, at: MOUNDS, where: MOUNDS.where }, { do: "talk", who: "Asa", say: "It's quieter. I got a whole hand's breadth done and never dropped a thread. They'll be back, I know. But they have slept." }] },
  { id: "barrow-king", icon: "👑", name: "The king under the hill", from: "Ketil", where: "in the ship mound, at the barrows", credit: KEEP, pay: 340, needs: ["sisters"],
    ask: "I steered for him. He had me put in the ground beside him, so he'd not be without a ship. I'd like one night with nobody shouting for me. The great mound. Go armed, go with fire, and don't stand where his axe is going.", yes: "Make yourself a blade of our old iron first, if you're wise: four bars, leather, and the ash of one of us. If you're not, take plenty of wood.",
    steps: [{ do: "hunt", kind: "king", n: 1, at: MOUNDS, where: "under the great mound" }, { do: "talk", who: "Ketil", say: "Hear that? No, nor do I. A week of it, before he's back. Go and tell your jarl whose hill it is. He ought to know who his neighbours are." },
      { do: "talk", who: "Jarl Aldermere", say: "My great-grandfather's great-grandfather swore to that king, and was glad when he died. And you put him down. Sit. Eat. I shall have the gate lamps lit at night, all the same." }] },
  { id: "den", icon: "🐻", name: "The bear of the west woods", from: "Jarl Aldermere", where: `${HALL} hall`, credit: KEEP, pay: 220, gain: "heater-shield", needs: ["feast", "passes", "letter"],
    ask: "There is a bear in my west woods that has put four of my huntsmen up trees. One of them is still up there. I have asked knights. They all had something else on. I'm asking you.", yes: "Serjeant Oda has seen it closer than anybody. Speak to her in the yard before you go.",
    steps: [{ do: "talk", who: "Serjeant Oda", say: "Closer than I liked. It goes west, along the hill, and down into the trees. Follow the prints, keep something long between you and it, and if it stands up, don't be there." },
      { do: "find", look: "tracks", what: "the tracks", where: "west of the castle", spots: [{ x: -1210, z: 440 }, { x: -1282, z: 470 }, { x: -1360, z: 500 }], found: ["🐾 A print you could put both feet in. It goes west", "🐾 A tree with its bark torn off, higher than you can reach", "🐾 The brambles are pushed flat. It's in there"] },
      { do: "hunt", kind: "bear", n: 1, at: { x: -1416, z: 520 }, where: "in the west woods" },
      { do: "talk", who: "Jarl Aldermere", say: "Kneel. No, on the rug, the stone is freezing. There. My grandfather carried this shield, and never did anything half so useful with it. Get up: you are a friend of Aldermere, and I shall say so to everyone." }] },
  { id: "kettle", icon: "🫖", name: "Winifred's kettle", from: "Winifred", where: `at the Black Swan, ${TOWN2}`, credit: MILL, pay: 70, gain: "leather-greaves",
    ask: "You'll laugh. A troll has my kettle. I sent the lad down the Saltwick road with it to be mended, and he came back quicker than he went, and without. It's my mother's kettle. It pours.", yes: "The crags, west of the Saltwick road. They've a den at the back, shut with a stone till dusk. There's a toll. I'd pay it, if I were you, and I'd be out before they counted the spoons.",
    steps: [{ do: "find", look: "kettle", what: "the kettle", where: "in the trolls' den, after dusk", spots: [{ x: KETTLE_AT[0], z: KETTLE_AT[1] }], found: ["🫖 A copper kettle with a dent the shape of a thumb. It still pours"] },
      { do: "talk", who: "Winifred", say: "That's a thumb. That's a thumb the size of my foot! It'll have to stay like that. Sit down, it's on the house, and these were the lad's. He won't be wanting to go so far again." }] },
  { id: "sunrise", icon: "🌅", name: "Out until sunrise", from: "Serjeant Oda", where: `${HALL} yard`, credit: KEEP, pay: 180, gain: "steel-greaves", needs: ["kettle"],
    ask: "Three trolls in the crags, and every winter they want a bit more road. I can't spare the people to shift them. But my gran used to say you don't have to beat a troll. You only have to be better company than the time.", yes: "They're out from dusk to sunrise. Fight one if you've the arm for it. Or feed it, quarrel with it, ask it riddles, and keep it from its bed till the sun's up. Either way there's one fewer.",
    steps: [{ do: "hunt", kind: "troll", n: 1, where: "in the crags, by fighting or by sunrise" }, { do: "talk", who: "Serjeant Oda", say: "One fewer! Gran would have liked you. She'd have checked your pockets, but she'd have liked you. Here: steel, and your money, and I'm putting it on the board that the road's safer." }] },
  { id: "ironwood", icon: "🌲", name: "The brood of Ironwood", from: "Serjeant Oda", where: `${HALL} yard`, credit: KEEP, pay: 260, needs: ["passes"],
    ask: "You've seen wolves. You haven't seen these. There's a black forest on the north coast, Ironwood, where nobody cuts wood twice. My father said a giantess raised wolves there, before the world ended, and nobody told the wolves that it had. They stand as high as my chest. Bring down one, so I know it can be done.",
    yes: "Ironwood, on the north coast. It's on the map. Wear what armor you have. They hunt in packs, one at you and the rest behind you, so put your back to a tree, and don't run: that's what they want. If it goes badly, get out from under the trees. They won't follow.",
    steps: [{ do: "hunt", kind: "greatwolf", n: 1, at: { x: IRON.x, z: IRON.z }, where: "in Ironwood" },
      { do: "talk", who: "Serjeant Oda", say: "Let me see your hands. All there? Then it can be done. Keep the pelt, you'd be mad to sell it: Godfrey in Lakeby will make you a hood or a mantle of them at his anvil, and there's no better coat in the realm. I'd go with you next time. There's the knee." }] },
];
