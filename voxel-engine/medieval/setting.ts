/**
 * The realm's setting (game/setting.ts): the same game as Fair Shores, told in a medieval land. Its page imports this
 * first, before any of the game, so the saves it reads and writes are its own.
 */
import { useSetting } from "../game/setting";
import { M, timbered } from "./kit";

/** the islands' words in the realm's terms, in the order they are tried */
const WORDS: [RegExp, string][] = [
  // (the trader's orders)
  [/\byour ship at the quay\b/g, "your cart by the market, your boat at the dock"], [/\bOther islands may have one\b/g, "The other town may have one"], [/\bwarehouse\b/g, "storehouse"], [/\bWarehouse\b/g, "Storehouse"],
  // (playing online)
  [/\bon a friend's island\b/g, "in a friend's realm"], [/\bOn a friend's island\b/g, "In a friend's realm"], [/\bon your friend's island\b/g, "in your friend's realm"], [/\bbuys land, boats and upgrades\b/g, "buys land, boats, wagons and upgrades"],
  [/\bfriends join your island\b/g, "friends join your realm"], [/\bbag, boats and home\b/g, "bag, boats, wagons and home"], [/\bHost my island\b/g, "Host my realm"], [/\bOpening your island\b/g, "Opening your realm"], [/\byour own island\b/g, "your own realm"], [/\bthat island\b/g, "that realm"],
  [/\bRowing to The Realm\b/g, "On the road to your friend"], [/\bMaking landfall at The Realm\b/g, "On the road to your friend"],
  [/\b([Yy]our) islander\b/g, "$1 character"], [/\bSave & set sail ⛵/g, "Save & set off 🐎"],
  [/\bChart of the isles\b/g, "Map of the realm"], [/\btap the sea to set a course\b/g, "tap the map to mark a place"],
  [/📜 Jobs\b/g, "📜 Town work"],
  [/\bIsland upgrades\b/g, "Upgrades"], [/\bisland upgrades\b/g, "upgrades"],
  [/\bat Carthage town's market\b/g, "at the town market"], [/\bCarthage town\b/g, "the town"], [/\bharbour town\b/g, "town"],
  [/\b[Oo]n your home isle\b/g, "By your house"], [/\b(your|the) home isle\b/gi, "your homestead"], [/\bhome isle\b/g, "homestead"], [/\bYour island\b/g, "Your land"],
  [/\bon any island\b/g, "anywhere"], [/\bwhat (do )?the other islands want\b/gi, "what's the news about"], [/\bon other islands\b/g, "elsewhere"], [/\bat a market's\b/g, "at the market's"],
  [/\bIslanders\b/g, "Townsfolk"], [/\bislanders\b/g, "townsfolk"], [/\bIslander\b/g, "Townsfolk"], [/\bislander\b/g, "traveller"],
  // (the boats and the tour)
  [/\bcalm water by the home islands\b/g, "calm water near the shore"], [/\bnear islands\b/g, "the lake and the river"], [/\bthe far islands\b/g, "the open sea"], [/\bIsland tour\b/g, "The tour"], [/\b[Tt]he shallows round the islands\b/g, "The shallows of the lake and the rivers"],
  [/\bAll islands\b/g, "All towns"], [/\bround the island\b/g, "in the lake"], [/\bthe islands\b/g, "the realm"], [/\bthe island\b/g, "the realm"], [/\bisland\b/g, "land"],
  [/\b(on|at) the harbour quay\b/g, "in the square"],
  [/\b[Ff]erryman\b/g, "carter"],
  [/\bJars? of sardines\b/g, "Potted fish"], [/\bjars? of sardines\b/g, "potted fish"], [/\bsardines\b/g, "potted fish"],
  [/\bPizza\b/g, "Tomato flatbread"], [/\bpizza\b/g, "tomato flatbread"], [/\bPassata\b/g, "Tomato relish"], [/\bpassata\b/g, "tomato relish"],
  [/\bBoiled crab\b/g, "Boiled crayfish"], [/(?<![Ss]hore )\bcrabs?\b/g, "crayfish"], [/\bCrabs?\b/g, "Crayfish"], [/🦀/g, "🦞"],
  [/🐚/g, "🍂"], [/\bShells and sea glass wash up on the beaches\b/g, "Acorns, feathers and antlers lie in the woods"], [/\bfind them on the beaches\b/g, "find them in the woods"],
  [/\bFair winds!/g, "Safe roads!"], [/\bfull hold\b/g, "full cart"], [/\bthe gulls\b/g, "the jackdaws"],
];

/** (package.json says nothing here has side effects, so the page must use what it imports) */
export const TITLE = "The Realm";
useSetting({
  title: TITLE, save: "realm-", sounds: "../island/audio/", lake: true,
  barn: { wall: M.daub, foot: M.stone, footB: M.stoneB, beam: M.oak, roof: [M.thatchA, M.thatchB, M.thatchC], ridge: M.thatchD, door: M.plank, doorB: M.plankB, trim: M.oakB, frame: true },
  map: true, wayfind: true, roads: true, plain: true, pack: true, sneak: true, climb: true, padMap: true, keyMap: true, aurora: true, survival: true, together: false, online: true, quickWords: ["oak", "mill", "barley", "stag", "raven", "forge", "thatch", "wagon", "heron", "bramble", "tower", "fox", "hearth", "ale", "crown", "brook"],
  words: (s) => WORDS.reduce((a, [re, to]) => a.replace(re, to), s),
  house: { style: timbered("thatch", M.daub), plaster: M.daub },
  tourIcon: "🏰", tourText: "It shows you how to get about, grow and grind food, fish the lake, hunt with a bow, and trade at the market.",
  tourSkips: ["Ride a bike", "Pick olives", "Press olive oil", "Row to another island", "Swim",
    "Take a job", "Buy and carry goods", "Shape the land", "Move your island about", "Call a boat", "Take the ferry"],
  tourKeys: {
    "Look around": "<b>Click</b> on the world, then move the <b>mouse</b> to look around. <b>Esc</b> gives you the pointer back and opens the menu.",
    "Walk": "<b>{fwd} {left} {back} {right}</b> to walk, hold <b>{run}</b> to run, <b>{jump}</b> to jump. Every key can be changed: ☰ ▸ Settings ▸ Keys and mouse.",
    "Open a door": "Walk up to a house and press <b>{way}</b> for <b>🚪 Open door</b>. Press it again to close it.",
    "Pick vegetables": "Go to the garden, point at a <b>ripe plant</b> and <b>click</b>, or press <b>{act}</b>. They grow back.",
    "Plant a seed": "Press <b>{tools}</b> and take the <b>🌱 Trowel</b>. Point at an <b>empty spot</b> in a bed and <b>click</b>, or press <b>{act}</b>. <b>{seed}</b> changes the seed.",
    "Launch the rowboat": "Go to the rowboat at the water's edge. Stand behind it and <b>hold {act}</b> (Push) until it floats.",
    "Row out": "Wade out and press <b>{act}</b> (Get in). <b>{fwd}</b> rows, <b>{left}</b> and <b>{right}</b> turn, <b>{back}</b> backs up. Row a little way out.",
    "Cast": "With the <b>🎣 rod</b> in your hand, point at the water over the fish and <b>click</b>, or press <b>{act}</b>.",
    "Strike when it bites": "Wait for a <b>tug</b>: the bobber dips and the screen glows. <b>Click</b> (or press <b>{act}</b>) when the yellow ring meets the circle. Missed? Cast again.",
    "Eat": "The <b>bars at the top left</b> are your ❤️ health, 🍽 food, 💧 water and 💤 sleep. With no health left you come round at the <b>inn of the nearest town</b>. Press <b>{bag}</b> for your <b>🎒 pack</b>, click something to eat and press <b>Eat</b>.",
    "Drive your cart": "Your horse and cart stand by the road. Walk up and press <b>{act}</b> (Drive). <b>{fwd}</b> goes on, with <b>{run}</b> for a canter, <b>{jump}</b> goes flat out, <b>{back}</b> stops and backs up, <b>{left}</b> and <b>{right}</b> steer.",
    "Harvest wheat": "Press <b>{tools}</b> and take the <b>🌙 Sickle</b>. Point at the wheat and <b>click</b> to cut it. Walk over what you cut to gather it. Get 3 wheat.",
    "See what's next": "The badge with the gold edge, under your tools, is <b>your rank</b>. Press <b>{ranks}</b> for the <b>road maps</b>: one for every way to move up. Each shows <b>where you are</b>, what the next rank takes, and what it gives and opens. Open one now.",
    "Go sailing": "Your boat waits at the harbour where you bought her. Step aboard with <b>{act}</b> (Sail), press <b>{sailUp}</b> for more sail, then trim: <b>{fwd} hauls the sheet in</b>, <b>{back} eases it out</b>, <b>{left}</b> and <b>{right}</b> steer. On the wind dial, keep your sail over its <b>green shadow</b>. <b>{sailDown}</b> takes sail in, <b>{anchor}</b> drops the anchor.",
    "Take a rest": "Walk up to a <b>bench, stool or table</b> and press <b>{act}</b> (Sit down). Walk to get up again.",
    "Have a chat": "People love to talk. Walk up to someone and press <b>{act}</b> (Talk). Answer with the <b>number keys</b> or the mouse. They know what sells, where, and what to save for.",
    "Plant a tree": "At home press <b>{build}</b> for build mode. Choose from the strip (the <b>wheel</b> goes through it), point at open ground and <b>click</b> to plant it. <b>R</b> turns it, click a thing to move it, <b>Esc</b> leaves.",
    "Try your bow": "Press <b>{tools}</b> and take the <b>🏹 bow</b>. <b>Hold the left button</b> to draw, aim with the mouse, and let go when the ring is small. Deer, boar and goats live outside town, and bolt if you run. <b>{crouch}</b> crouches: creep up from behind, and keep still while one is listening. Walk to your arrows to pick them up.",
  },
  tourTexts: {
    "See what's next": "The badge with the gold edge, under your tools, is <b>your rank</b>. Tap it for the <b>road maps</b>: one for every way to move up, from fishing, farming and trade to quests, weapon skills and your good name in each town. Each shows <b>where you are</b>, what the next rank takes, and what it gives and opens. Open one now.",
    "Drink and rest": "Drink at a <b>well</b>, or from any <b>river or lake</b>: it fills your <b>waterskin</b> too. Markets sell a <b>water jug</b> for your backpack, and a <b>barrel</b> can be filled the same way and taken aboard a boat. Sea water is no good. <b>Tap the bars</b> at the top left to drink what you carry, or to lie down when you're tired. Drink something now.",
    "Eat": "The <b>bars at the top left</b> are your ❤️ health, 🍽 food, 💧 water and 💤 sleep. A bar that is empty wears your health away, and with no health left you come round at the <b>inn of the nearest town</b>. Open the <b>🎒</b> bag (top right) and press <b>Eat</b>.",
    "Try your bow": "Take the <b>🏹 bow</b> from the <b>tool slot</b>. <b>Hold</b> to draw, <b>drag to aim</b>, and let go when the ring is small. Deer, boar and goats live outside town, and bolt if you run. Press <b>Crouch</b> to creep up on them: keep still while one is listening, and come from behind. Walk to your arrows to pick them up.",
    "Save up for a boat": "Lakeby's <b>⚓ harbourmaster</b> keeps a booth at the foot of the dock, and sells a little <b>færing</b>, a <b>fishing sailboat</b> and, later, a <b>lugger</b>. For a ship with a hold, go to <b>Saltwick</b>, the port where the river meets the sea: its shipwright builds the <b>trading cog</b>, the <b>knarr</b>, the <b>merchant vessel</b> and the dragon-headed <b>longship</b>. The last three can take <b>Rán's deep</b>, far out in the west: rough water, great cod and sunken gold. Every boat you buy is yours to keep: collect them all, or <b>sell</b> one to a harbourmaster for half her price and put it toward another.",
    "Go sailing": "Your boat waits at the harbour where you bought her. Step aboard with <b>Sail</b>, tap <b>▲ Set sail</b> on the lever, then trim: stick <b>up hauls the sheet in</b>, <b>down eases it out</b>, sideways steers. On the wind dial, keep your sail over its <b>green shadow</b>. The river runs from the lake past Millwath to the sea, deep enough for any of them.",
    "Shoot a net": "Once you're a <b>Lake hand</b>, a <b>fishing net</b> is yours to buy at the market. At the helm of a fishing sailboat or a lugger, tap <b>🥅 Shoot the net</b> and sail through the fish: it fills behind you. Tap <b>Haul net</b> and answer the circles to bring it in.",
    "Keep animals": "The market sells <b>hens, goats, lambs and sheep</b> (🧺 Shop): carry one home in your arms and set it down by your house. Once you're a Grower, buy a <b>barn</b>. Fill its <b>trough</b> with wheat, and animals that eat every day win ♥♥♥ and give <b>twice as much</b>.",
    "Sign a standing contract": "From the rank of <b>Carter</b>, a town that knows you offers contracts at its market, under <b>📜 Orders</b>: the same goods every two days, at a price that never drops, and more for each delivery in a row. A <b>🏚️ storehouse</b> by the square keeps goods there and sends them over by itself when a delivery is due.",
    "Hire a helper": "At the fourth rank of a path you can hire someone at any market, under <b>🤝 Hands</b>: a <b>farmhand</b>, a <b>fisher lad</b>, or a <b>carter</b> who drives a second wagon to Millwath and back. They go on working while you do something else, and bring in less than you would. You can ride along with the carter.",
    "Take on a great order": "When your three ranks add up to <b>5</b>, the towns ask for <b>great orders</b> at their markets, under <b>📜 Orders</b>: a festival's whole supper, or stores for the castle. Each needs something you <b>catch or hunt</b>, something you <b>grow</b> and something the <b>other town</b> makes. Bring it bit by bit. It pays well, and the first time there is a gift for your home.",
  },
});
