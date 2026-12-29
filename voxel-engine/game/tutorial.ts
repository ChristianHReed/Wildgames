/**
 * The island tour: an optional tutorial that walks a new player round the cozy loop, one small task at a time.
 *
 * On the first visit a card asks whether you want the tour or would rather explore. The answer is kept in
 * localStorage (with the step you reached, so a reload picks up where you were), and the ❓ button brings the tour
 * back at any time: from the start, or from any one step.
 *
 * Each step is a short card at the top of the screen: what to do (worded for thumbs on a phone, keys on a computer),
 * an arrow with the distance to where it is done when there is a place to go, and Skip. The step finishes by
 * itself when the game sees you do it (the game reports what happens with `event` and lets the tour look at the
 * world through `TourWorld`), so the tour never needs its own buttons pressed.
 */
import { setting } from "./setting";
import { withKeys } from "../farm/keymap";
import { buzz } from "./haptics";

const SAVE = `${setting.save}island-tour-1`;

type P = { x: number; z: number };
/** what the tour may look at; the game fills it in */
export type TourWorld = {
  touchy: boolean;
  /** the player: where, which way (yaw: forward is (−sin, −cos)), swimming, on a bike */
  me(): { x: number; z: number; yaw: number; swimming: boolean; riding: boolean };
  /** in a boat, and that boat */
  boat(): { seated: boolean; sails: boolean; speed: number; x: number; z: number };
  /** the beached rowboat: afloat yet, and where to push it from */
  rowboat(): { afloat: boolean; stern: P };
  bag(): Record<string, number>;
  /** how close to a fish school (1 inside it) and the nearest one */
  fishNear(): number;
  school(): P | null;
  /** the doors: a signature of which are open (changes when any opens or shuts), and the nearest one */
  doors(): string;
  door(): P | null;
  bike(): P | null;
  /** your nearest cart or wagon, and whether you are driving one */
  cart(): P | null; driving(): boolean;
  garden(): P;
  wheat(): P | null;
  station(at: "quern" | "oven" | "pot" | "press" | "compost"): P | null;
  sailboat(): P | null;
  /** the nearest harbour that sells boats (game/layout.ts `harbours`), if the land has them */
  harbour(): P | null;
  /** the market stall on the quay */
  market(): P | null;
  /** the nearest olive tree with ripe olives; the nearest container (of a kind); whether you carry one */
  olive(): P | null;
  /** the nearest animal with something to give (an egg, milk, wool) */
  animal(): P | null;
  box(kind?: "crate" | "barrel" | "jar"): P | null;
  carrying(): boolean;
  /** the nearest bench, stool, pew or table to sit on */
  seat(): P | null;
  /** the boathouse and the ferry stand at the main dock */
  boathouse(): P | null;
  ferry(): P | null;
};

type Mem = Record<string, number | string | boolean>;
type Step = {
  icon: string; title: string;
  /** what to do: on a phone, and with a keyboard and mouse */
  touch: string; keys?: string;
  /** where to go (the arrow), if anywhere */
  to?: (w: TourWorld) => P | null;
  /** a button to make glow */
  glow?: string;
  /** done yet: m is this step's own memory (cleared when it starts), seen the events since it started */
  done: (w: TourWorld, m: Mem, seen: Set<string>, dt: number) => boolean;
};

// (in the order they can be done: everything at home first, then the crossing, then what only the town has)
const ALL: Step[] = [
  {
    icon: "👀", title: "Look around",
    touch: "Drag your thumb <b>anywhere but the round stick</b> to look around.", keys: "<b>Drag</b> with the mouse to look around.",
    done: (w, m) => { const y = w.me().yaw; if (m.y === undefined) m.y = y; m.turn = (m.turn as number ?? 0) + Math.abs(y - (m.y as number)); m.y = y; return (m.turn as number) > 1.4; },
  },
  {
    icon: "🚶", title: "Walk",
    touch: "Push the <b>round stick</b> to walk. Push it all the way to jog. <b>Jump</b> hops up steps and walls. Move or resize any button in <b>☰ ▸ Touch controls</b>.",
    keys: "<b>WASD</b> to walk, <b>Shift</b> to run, <b>Space</b> to jump.",
    done: (w, m) => {
      const p = w.me(); if (m.x === undefined) { m.x = p.x; m.z = p.z; m.d = 0; }
      m.d = (m.d as number) + Math.hypot(p.x - (m.x as number), p.z - (m.z as number)); m.x = p.x; m.z = p.z;
      return (m.d as number) > 8;
    },
  },
  {
    icon: "🚪", title: "Open a door",
    touch: "Walk up to a house and press <b>🚪 Open door</b>. Press it again to close it behind you.", keys: "Walk up to a house and press <b>🚪 Open door</b> (or <b>O</b>). Press it again to close it.",
    to: (w) => w.door(),
    done: (w, m) => { const s = w.doors(); if (m.s === undefined) m.s = s; return s !== m.s; },
  },
  {
    icon: "🍅", title: "Pick vegetables",
    touch: "Go to the garden and <b>tap a ripe plant</b> (or press <b>Pick</b>). Tomatoes, onions and basil grow back.",
    keys: "Go to the garden and <b>click a ripe plant</b> (or press <b>Enter</b> for Pick). They grow back.",
    to: (w) => w.garden(),
    done: (_w, _m, seen) => seen.has("pick"),
  },
  {
    icon: "🌱", title: "Plant a seed",
    touch: "Tap the <b>tool slot</b> (top left) and choose the <b>🌱 Trowel</b>. Then tap an <b>empty spot</b> in a bed (or press <b>Plant</b>). The chip beside the slot picks which seed.",
    keys: "Click the <b>tool slot</b> (top left) and choose the <b>🌱 Trowel</b>, then click an <b>empty spot</b> in a bed (or press <b>Enter</b> for Plant).",
    to: (w) => w.garden(), glow: "#g-tool .slot",
    done: (_w, _m, seen) => seen.has("plant"),
  },
  {
    icon: "💪", title: "Launch the rowboat",
    touch: "Go to the red rowboat on the beach. Stand behind it and <b>hold Push</b> until it floats.",
    keys: "Go to the red rowboat on the beach. Stand behind it and <b>hold Enter</b> (Push) until it floats.",
    to: (w) => (w.rowboat().afloat ? null : w.rowboat().stern),
    done: (w) => w.rowboat().afloat,
  },
  {
    icon: "🚣", title: "Row out",
    touch: "Wade out to the boat and press <b>Get in</b>. Push the stick <b>up to row</b>, sideways to turn, down to back up. Row a little way out.",
    keys: "Wade out and press <b>Enter</b> (Get in). <b>W</b> rows, A/D turn, S backs up. Row a little way out.",
    done: (w, m) => {
      const b = w.boat(); if (!b.seated) { delete m.x; return false; }
      if (m.x === undefined) { m.x = b.x; m.z = b.z; }
      return Math.hypot(b.x - (m.x as number), b.z - (m.z as number)) > 12;
    },
  },
  {
    icon: "🐠", title: "Find a fish school",
    touch: "Fish gather in schools. Look for <b>ripples</b>, a fish <b>jumping</b> and gulls overhead. The arrow points to the nearest one.",
    to: (w) => w.school(),
    done: (w) => w.fishNear() > 0.5,
  },
  {
    icon: "🎣", title: "Cast",
    touch: "With the <b>🎣 rod</b> in your tool slot, <b>tap the water</b> over the school (or press <b>Cast</b>). The bobber lands where you tapped.",
    keys: "With the <b>🎣 rod</b> in your tool slot, <b>click the water</b> over the school (or press <b>Enter</b> for Cast).",
    done: (_w, _m, seen) => seen.has("cast"),
  },
  {
    icon: "⭕", title: "Strike when it bites",
    touch: "Wait for a <b>tug</b>: the bobber dips and the screen glows. A circle appears: <b>tap it when the yellow ring meets it</b>. Missed? Just cast again.",
    keys: "Wait for a <b>tug</b>: the bobber dips and the screen glows. <b>Click the circle</b> (or Enter) when the yellow ring meets it. Missed? Cast again.",
    done: (_w, _m, seen) => seen.has("hooked") || seen.has("caught"),
  },
  {
    icon: "🐟", title: "Reel it in",
    touch: "The fish pulls: more circles pop up. <b>Tap each one</b> as its ring closes. Three misses and it gets away.",
    done: (_w, _m, seen) => seen.has("caught"),
  },
  {
    icon: "🏊", title: "Swim",
    touch: "Out on the water, press <b>Stand up</b> to walk about the boat, then <b>Dive in</b> (or jump over the side). Swim with the stick, then come back and press <b>Get in</b>.",
    keys: "Out on the water, press <b>Stand up</b> to walk about the boat, then <b>Dive in</b> (or jump over the side). Swim with WASD, then come back and press <b>Get in</b>.",
    done: (_w, m, seen) => { if (seen.has("swim")) m.wet = true; return !!m.wet && seen.has("get-in:after-swim"); },
  },
  {
    icon: "🍲", title: "Cook a fish stew",
    touch: "At the <b>stew pot</b> press <b>Cook</b>: fish stew takes 2 fish, 2 tomatoes and an onion. Or grill one fish. Under <b>Mix your own</b>, any food goes in with any other.",
    to: (w) => w.station("pot"),
    done: (_w, _m, seen) => seen.has("cook:Fish stew") || seen.has("cook:Grilled fish") || seen.has("cook:mix"),
  },
  {
    icon: "📦", title: "Store and carry",
    touch: "Walk up to a crate, barrel or oil jar and press <b>Open</b> to put things in (crates: produce, barrels: fish, jars: oil). Then <b>Pick up</b> one, carry it and <b>Put down</b>. Stack crates on each other.",
    keys: "Walk up to a crate, barrel or oil jar and <b>Open</b> it to put things in (crates: produce, barrels: fish, jars: oil). Then <b>Pick up</b> one, carry it and <b>Put down</b>.",
    to: (w) => (w.carrying() ? null : w.box()),
    done: (_w, m, seen) => { if (seen.has("store")) m.s = true; if (seen.has("lift")) m.l = true; return !!m.s && !!m.l && seen.has("drop"); },
  },
  {
    icon: "🧂", title: "Keep food fresh",
    touch: "Fresh fish and vegetables <b>go off</b> in your bag after a while (🎒 shows how long they keep). Crates keep produce 3× longer, barrels keep fish longer, and a <b>barrel with salt</b> in it keeps fish for good. Jars and the drying rack keep food forever: eat it as it is, or cook with it to fill up more. Put something in a crate or barrel.",
    to: (w) => (w.carrying() ? null : w.box()),
    done: (_w, _m, seen) => seen.has("store"),
  },
  {
    icon: "🪱", title: "Compost what goes off",
    touch: "Food that <b>goes off</b> isn't wasted. Take it to the <b>🪱 compost heap</b> by your garden and press <b>Compost</b>: 2 spoiled food make 1 compost. With the <b>🌱 trowel</b> it goes in with each seed you plant, or press <b>Feed compost</b> by a growing plant: it grows twice as fast. Have a look at the heap.",
    to: (w) => w.station("compost"),
    done: (_w, _m, seen) => seen.has("open:compost"),
  },
  {
    icon: "🥚", title: "Eggs from your hens",
    touch: "Your hens lay. Walk up to one and press <b>Take an egg</b>: each has another a few hours later. Two eggs and an onion make an <b>omelette</b>. On other islands goats give <b>milk</b> and sheep <b>wool</b>.",
    to: (w) => w.animal(),
    done: (_w, _m, seen) => seen.has("tend"),
  },
  {
    icon: "🍽", title: "Eat",
    touch: "The <b>bar at the top left</b> is your hunger. It empties slowly (faster when you are cold or wet), and if it runs out you pass out and the ferryman carries you home, for the fare. Open the <b>🎒</b> bag (top right) and press <b>Eat</b>.",
    glow: "#g-bag",
    done: (_w, _m, seen) => seen.has("eat"),
  },
  {
    icon: "💧", title: "Drink and rest",
    touch: "Drink at a <b>well</b>, or from any <b>river or lake</b>: it fills your <b>waterskin</b> too, for the road. Sea water is no good. <b>Tap the bars</b> at the top left to drink from the skin, or to lie down when you're tired: a bed is best. Drink something now.",
    glow: "#g-vit",
    done: (_w, _m, seen) => seen.has("drink"),
  },
  {
    icon: "🧭", title: "Row to another island",
    touch: "Row out to <b>Gull Skerry</b> (east) or the <b>Carthage harbour town</b> (north): the <b>chart</b> in the boat shows where each island lies. Row into its waters and you make landfall there. The far islands need a bigger boat.",
    done: (_w, _m, seen) => seen.has("landfall"),
  },
  {
    icon: "🪙", title: "Sell at the market",
    touch: "Take what you caught and cooked to the <b>market stall</b> on the harbour quay and press <b>Market</b> (or talk to the teller behind the counter). Cooked food pays more than raw, and jars from the preserving bench pay the most.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("sell"),
  },
  {
    icon: "💧", title: "Water and wait",
    touch: "Plants grow on their own, <b>3× as fast when watered</b> (rain waters them too). Buy a <b>🚿 watering can</b> at Carthage town's market (🧺 Shop), fill it at the <b>rain butt</b> by the garden and tap your plants. Picked crops sometimes drop seeds.",
    done: (_w, _m, seen) => seen.has("water") || seen.has("buy-tool"),
  },
  {
    icon: "🚲", title: "Ride a bike",
    touch: "There are bikes in Carthage town. Find one and <b>tap it</b> to get on. Left thumb up pedals, down brakes, sideways steers. <b>Get off</b> when you like.",
    keys: "There are bikes in Carthage town. Find one and <b>click it</b> (or press <b>G</b> by it). W pedals, S brakes, A/D steer. G gets off.",
    to: (w) => (w.me().riding ? null : w.bike()),
    done: (w) => w.me().riding,
  },
  {
    icon: "🐎", title: "Drive your cart",
    touch: "Your horse and cart stand across the road from your house. Walk up and press <b>Drive</b>. Left thumb up walks on, <b>all the way up runs</b>, down stops and backs up, sideways steers. <b>Trot on</b> follows the road by itself.",
    keys: "Your horse and cart stand across the road from your house. Walk up and press <b>Drive</b>. W goes on, <b>Shift+W runs</b>, S stops and backs up, A/D steer. <b>Trot on</b> follows the road by itself.",
    to: (w) => (w.driving() ? null : w.cart()),
    done: (w) => w.driving(),
  },
  {
    icon: "🌾", title: "Harvest wheat",
    touch: "Choose the <b>🌙 Sickle</b> in the tool slot, then <b>tap</b> the wheat to cut it (in town, or wheat you planted). Walk over what you cut to gather it. Get 3 wheat.",
    keys: "Choose the <b>🌙 Sickle</b> in the tool slot and <b>click</b> the wheat to cut it. Walk over what you cut to gather it. Get 3 wheat.",
    to: (w) => w.wheat(), glow: "#g-tool .slot",
    done: (w) => (w.bag().Wheat ?? 0) >= 3 || (w.bag().Flour ?? 0) >= 1,
  },
  {
    icon: "🥡", title: "Mill the grain",
    touch: "At the outdoor kitchen, stand by the <b>hand mill</b> and press <b>Grind</b>. 3 wheat make 1 flour.",
    to: (w) => w.station("quern"),
    done: (_w, _m, seen) => seen.has("cook:Flour"),
  },
  {
    icon: "🍞", title: "Bake",
    touch: "At the <b>bread oven</b> press <b>Bake</b>: bread takes 2 flour, pizza 1 flour, 2 tomatoes and basil. It bakes while you walk away and goes into your bag.",
    to: (w) => w.station("oven"),
    done: (_w, _m, seen) => seen.has("cook:Bread") || seen.has("cook:Pizza"),
  },
  {
    icon: "🫒", title: "Pick olives",
    touch: "Carthage town and Vinara have olive groves. Under a tree with <b>dark ripe olives</b> press <b>Pick olives</b>, or tap the tree. Get 8.",
    keys: "Carthage town and Vinara have olive groves. Under a tree with <b>dark ripe olives</b> press <b>Enter</b> (Pick olives), or click the tree. Get 8.",
    to: (w) => w.olive(),
    done: (w, _m, seen) => (w.bag().Olives ?? 0) >= 8 || seen.has("cook:Olive oil"),
  },
  {
    icon: "🏺", title: "Press olive oil",
    touch: "At the <b>olive press</b> by Carthage town's garden press <b>Press</b>: 8 olives make a jar of oil. The millstone rolls round while you wait.",
    to: (w) => w.station("press"),
    done: (_w, _m, seen) => seen.has("cook:Olive oil"),
  },
  {
    icon: "🏝", title: "See what's next",
    touch: "Tap your <b>🪙 coins</b> (top left) for the <b>island upgrades</b>: a <b>start</b> for everyone, a path each for the <b>fisherman, farmer and trader</b>, and your home. Tap one to open it. The bar under your coins fills toward the next one.",
    keys: "Click your <b>🪙 coins</b> (top left), or ☰ ▸ Island upgrades: a start for everyone, a path each for the fisherman, farmer and trader, and your home. Click one to open it.",
    glow: "#g-coins",
    done: (_w, _m, seen) => seen.has("path"),
  },
  {
    icon: "🏅", title: "Earn a rank",
    touch: "Whatever you do most, you get better at: <b>land fish</b>, <b>pick your garden</b> or <b>sell goods and do jobs</b>. Each has its own rank, with new things to buy and new tricks. Do one or all three: you never have to choose.",
    done: (_w, _m, seen) => seen.has("rank"),
  },
  {
    icon: "⛵", title: "Save up for a boat",
    touch: "At the market or at your own dock, open <b>⛵ Boats</b>. A <b>fishing sailboat</b> sails faster and fish bite sooner; the trading cog reaches the far islands with crates of goods, but she needs a bigger dock at home first.",
    to: (w) => w.harbour() ?? w.market(),
    done: (_w, _m, seen) => seen.has("buy-boat"),
  },
  {
    icon: "⛵", title: "Go sailing",
    touch: "Your boat waits at the quay where you bought her, or at your dock once you go home. Step aboard with <b>Sail</b>, tap <b>⛵ Set sail</b>, then trim: stick <b>up hauls the sheet in</b>, <b>down eases it out</b>, sideways steers. Keep the marker under the compass in the green. She sails into the wind too, just slowly.",
    keys: "Your boat waits at the quay where you bought her, or at your dock once you go home: press <b>Sail</b> by it, then <b>Z</b> (⛵ Set sail). <b>W hauls the sheet in, S eases it out</b>, A/D steer: keep the marker under the compass in the green. Into the wind she goes slowly. X drops the anchor, M the map.",
    to: (w) => (w.boat().seated && w.boat().sails ? null : w.sailboat()),
    done: (w) => { const b = w.boat(); return b.seated && b.sails && b.speed > 1; },
  },
  {
    icon: "🪑", title: "Take a rest",
    touch: "Walk up to a <b>bench, stool or table</b> and press <b>🪑 Sit down</b>. Push the stick (or press <b>Stand up</b>) to get up again.",
    keys: "Walk up to a <b>bench, stool or table</b> and press <b>🪑 Sit down</b> (Enter). Walk (or press <b>Stand up</b>) to get up again.",
    to: (w) => w.seat(),
    done: (_w, _m, seen) => seen.has("sit"),
  },
  {
    icon: "💬", title: "Have a chat",
    touch: "Islanders love to talk. Walk up to someone (or the <b>teller at a market stall</b>) and press <b>💬 Talk</b>, or just <b>tap them</b>. They know what sells, where, and what to save for.",
    keys: "Islanders love to talk. Walk up to someone (or the <b>teller at a market stall</b>) and press <b>💬 Talk</b> (Enter), or <b>click them</b>. They know what sells, where, and what to save for.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("talk"),
  },
  {
    icon: "📜", title: "Take a job",
    touch: "Beside every market stall stands a <b>notice board</b>. Press <b>📜 Notice board</b> and take a job: carry the mail, bring food, ship crates, or give someone a ride in your boat. Before a festival there are more, and they pay better. <b>☰ → 📈 Island prices</b> shows what each island pays more for.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("job"),
  },
  {
    icon: "📦", title: "Buy and carry goods",
    touch: "Every island sells what it has plenty of. At a market open <b>📦 Goods</b> and buy a crate: it goes aboard if your boat is at the quay, or stands by the stall for you to carry. Sell it on an island that's short of it. The more of one thing you sell in one place, the less they pay, so spread it about: <b>prices are back in two days</b>.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("buy-goods"),
  },
  {
    icon: "🤝", title: "Sign a standing contract",
    touch: "From the rank of <b>Dealer</b>, islands that know you offer contracts on their <b>📜 notice board</b>: the same goods every two days, at a price that never drops, and more for each delivery in a row. A <b>🏚️ warehouse</b> by a market keeps goods there and sends them over by itself when a delivery is due.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("contract") || seen.has("depot"),
  },
  {
    icon: "🧑‍🌾", title: "Hire a helper",
    touch: "At the fourth rank of a path you can hire someone. Highfield has a <b>farmhand</b>, Gull Skerry a <b>deckhand</b>, and Carthage a <b>captain</b> with a second ship. They go on working while you do something else, and bring in less than you would. See to them under <b>🧑‍✈️ Hands</b> at any market.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("helper"),
  },
  {
    icon: "🎪", title: "Take on a great order",
    touch: "When your three ranks add up to <b>5</b>, islands ask for <b>great orders</b> on their <b>📜 notice board</b>: a festival's whole feast, or stores for a lighthouse. Each needs something you <b>catch</b>, something you <b>grow</b> and something you <b>trade</b> for. Bring it bit by bit. It pays well, and the first time there is a gift for your home.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("great"),
  },
  {
    icon: "🥅", title: "Shoot a net",
    touch: "Gull Skerry sells a <b>fishing net</b> once you're a Deckhand. At the helm of a fishing sailboat or a lugger, tap <b>🥅 Shoot the net</b> and sail through the fish: it fills behind you. Tap <b>Haul net</b> and answer the circles to bring it in.",
    done: (_w, _m, seen) => seen.has("net"),
  },
  {
    icon: "🐐", title: "Keep animals",
    touch: "Markets sell <b>hens, goats and sheep</b>: you carry one home in your arms, or aboard a boat. Highfield sells a <b>barn</b> to place in <b>🔨 Build</b>. Fill its <b>trough</b> with wheat, and animals that eat every day win ♥♥♥ and give <b>twice as much</b>.",
    done: (_w, _m, seen) => seen.has("trough"),
  },
  {
    icon: "🗓️", title: "Plant with the seasons",
    touch: "Every crop has its <b>seasons</b>: it grows fast in them and slowly outside them. Open <b>☰ → 🗓️ Planting calendar</b> to see what to plant now. Keep a plant <b>watered</b> and pick it in season, and it may come up <b>✨ fine</b>: those sell for twice as much.",
    done: (_w, _m, seen) => seen.has("calendar") || seen.has("fine"),
  },
  {
    icon: "🌊", title: "Read the sea",
    touch: "Different fish run at different <b>seasons, hours and weathers</b>. Tap the <b>clock</b> (top right) to see what's running now, and look in <b>☰ → 📖 Catch book</b> for when each kind is about. <b>Big ones</b> are worth more than small ones.",
    keys: "Different fish run at different <b>seasons, hours and weathers</b>. Click the <b>clock</b> (top right) to see what's running now, and look in <b>☰ → 📖 Catch book</b> for when each kind is about. <b>Big ones</b> are worth more than small ones.",
    done: (_w, _m, seen) => seen.has("book") || seen.has("sky"),
  },
  {
    icon: "🎋", title: "A better rod",
    touch: "Every market's teller sells tackle: in <b>🏝 Upgrades</b> buy the <b>cane rod</b>. It casts farther and reaches deeper water, where octopus and squid live. <b>☰ → 📖 Catch book</b> shows what's still out there.",
    done: (_w, _m, seen) => seen.has("buy-rod"),
  },
  {
    icon: "🌳", title: "Plant a tree",
    touch: "On your home isle press <b>🔨</b> (top right) for build mode. Pick what to put out in the strip: you start with an apple sapling, tulip bulbs and a few fence pieces. <b>Tap open ground</b> and a ghost shows where it goes (green: it fits), then <b>tap it again</b> or ✓ to plant it. ↻ turns it; tap a thing to move it. Trees grow over a few days and fruit trees bear in their season. Markets sell more saplings, flowers, fences, paths and benches (🧺 Shop).",
    keys: "On your home isle press <b>B</b> (or 🔨) for build mode. Pick from the strip, <b>click open ground</b> to set the ghost, click it again (or Enter) to plant it. <b>R</b> turns it, <b>[ ]</b> pick the next thing, click a thing to move it, <b>Esc</b> leaves.",
    glow: "#g-build-btn",
    done: (_w, _m, seen) => seen.has("yard-put"),
  },
  {
    icon: "⛰️", title: "Shape the land",
    touch: "In build mode (<b>🔨</b>) press <b>⛰️ Land</b> to change the island itself. Pick a tool, <b>tap the ground</b> to see what it would do, then tap again or ✓. Raise terraces, cut ramps between them, dig ponds and streams (at a terrace's edge they fall), add beach or cut it back, paint sand, paths and meadows. <b>↶</b> takes a change back and <b>♻️ As found</b> puts the ground back. Only the house's paved foundation stays as it is.",
    keys: "In build mode (<b>B</b>) press <b>L</b> to change the island itself. <b>[ ]</b> pick a tool, <b>K</b> the brush size, click the ground to see what it would do, click again to do it, <b>R</b> turns a ramp, <b>Ctrl+Z</b> takes a change back. Only the house's paved foundation stays as it is.",
    glow: "#g-build-btn",
    done: (_w, _m, seen) => seen.has("land"),
  },
  {
    icon: "📦", title: "Move your island about",
    touch: "Everything but the house can go where you like. In build mode (<b>🔨</b>) <b>tap a tree, a rock, a garden plot, a building or the dock</b> to pick it up, tap where it goes, then ✓. 🎒 puts it away for later. What you buy for the island (a plot, the store shed, the granary...) waits in the same strip, marked <b>new</b>, for you to place. The <b>🌳 spade</b> digs things up as you walk, and the <b>🪓 axe</b> fells trees for wood.",
    keys: "Everything but the house can go where you like. In build mode (<b>B</b>) <b>click a tree, a rock, a garden plot, a building or the dock</b> to pick it up, click where it goes, then click again. <b>R</b> turns it, <b>Delete</b> puts it away for later. What you buy for the island waits in the same strip, marked <b>new</b>. The <b>🌳 spade</b> digs things up as you walk, and the <b>🪓 axe</b> fells trees for wood.",
    glow: "#g-build-btn",
    done: (_w, _m, seen) => seen.has("piece"),
  },
  {
    icon: "🛎", title: "Call a boat",
    touch: "The blue <b>boathouse</b> at every island's main dock keeps your boats. Stand at its counter, press <b>🛎 Call a boat</b> and pick one: she comes to the dock, whichever island you left her at, ready to load.",
    to: (w) => w.boathouse(),
    done: (_w, _m, seen) => seen.has("call-boat"),
  },
  {
    icon: "⛴", title: "Take the ferry",
    touch: "Look for the <b>red and white awning</b> at the main dock. Captain Barnaby sails you to any island for a few coins: press <b>⛴ Take the ferry</b> and pick one. Sit back, or press <b>Skip</b> to be there at once.",
    to: (w) => w.ferry(),
    done: (_w, _m, seen) => seen.has("ferry"),
  },
  {
    icon: "🏹", title: "Try your bow",
    touch: "Tap the <b>tool slot</b> and take the <b>🏹 bow</b>. <b>Hold</b> the 🏹 button or anywhere on the screen to draw, <b>drag to aim</b>, and let go when the ring is small. Deer, boar and goats live outside town: walk up slowly, for they bolt if you run. Pick your arrows up again by walking to them.",
    keys: "Click the <b>tool slot</b> and take the <b>🏹 bow</b>. <b>Hold the mouse still a moment</b> to draw, <b>drag to aim</b>, and let go when the ring is small. Deer, boar and goats live outside town: walk up slowly, for they bolt if you run. Pick your arrows up again by walking to them.",
    glow: "#g-tool",
    done: (_w, _m, seen) => seen.has("arrow"),
  },
  {
    icon: "🐎", title: "Take a load to market",
    touch: "The market pays <b>30% more for goods in crates</b> on a cart. At home put what you've grown, caught or cooked into a crate (<b>Open</b>), carry it to your cart and load it. Drive to the market and press <b>🪙 Sell</b>: your cart's load is on the list. Prices change with the <b>season</b>, and each day the town is short of something.",
    to: (w) => w.market(),
    done: (_w, _m, seen) => seen.has("sell-load"),
  },
  {
    icon: "🍂", title: "Search the woods",
    touch: "Each morning a few things lie in the woods by the roads: feathers, acorns, now and then an antler or an old coin. Look for a <b>glint</b> and walk up to it. What you find goes in <b>☰ → 🍂 Collection</b>, and looks well on a shelf at home.",
    done: (_w, _m, seen) => seen.has("find"),
  },
  {
    icon: "🔥", title: "Cook over a campfire",
    touch: "Walk up to a tree in the woods and press <b>🪓 Chop</b> three times, then walk to the wood to pick it up. On open ground outside a town press <b>🔥 Make a fire</b> (3 wood) and <b>🍲 Cook over the fire</b>: meat from the hunt, fish, or any mix of your own. <b>🪵 Tend the fire</b> keeps it going.",
    done: (_w, m, seen) => { if (seen.has("campfire")) m.lit = true; return !!m.lit && [...seen].some((e) => e.startsWith("cook:")); },
  },
];
/** the steps this setting has (game/setting.ts) */
export const STEPS: Step[] = ALL.filter((s) => !setting.tourSkips.includes(s.title)).map((s) => ({ ...s, title: setting.words(s.title), touch: setting.tourTexts[s.title] ?? setting.words(s.touch), keys: setting.tourKeys[s.title] ?? (setting.tourTexts[s.title] ? undefined : s.keys && setting.words(s.keys)) }));

const CSS = `
#t-card{position:fixed;left:50%;top:calc(50px + env(safe-area-inset-top,0px));transform:translateX(-50%);width:min(440px,calc(100vw - 16px));box-sizing:border-box;background:#fbf6eaf0;color:#2a2018;border-radius:14px;box-shadow:0 6px 20px #0006;font:14px/1.3 system-ui,sans-serif;padding:9px 11px 10px;display:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#t-card.on{display:block}
#t-card .hd{display:flex;align-items:center;gap:8px;font-weight:700;font-size:15px}
#t-card .hd .ic{font-size:22px}#t-card .hd .n{margin-left:auto;font:600 12px system-ui,sans-serif;color:#7a6a58}
#t-card .tx{margin-top:5px}
#t-card .ft{display:flex;align-items:center;gap:8px;margin-top:7px}
#t-card .go{display:none;align-items:center;gap:6px;font-weight:700;color:#1d4f5c}#t-card .go.on{display:flex}
#t-card .go i{display:block;width:0;height:0;border:8px solid transparent;border-bottom:18px solid #1d4f5c;border-top:0;transform-origin:50% 60%}
#t-card button{font:600 13px system-ui,sans-serif;padding:7px 11px;border-radius:9px;border:0;background:#e9dfc8;color:#2a2018}
#t-card .sp{flex:1}
#t-card.min .tx,#t-card.min .ft{display:none}
#t-card.yay{animation:tyay .6s}
@keyframes tyay{30%{transform:translateX(-50%) scale(1.05);background:#d9f2d2}}
body.g-tut #help{display:none!important}
body.g-tut #toolbar{top:calc(58px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #g-tool{top:calc(58px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #inv{top:calc(228px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #night{top:calc(54px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #g-bag,body.g-tut #g-wind{top:calc(98px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #cam{top:calc(186px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #g-tour{top:calc(142px + var(--tut,0px) + env(safe-area-inset-top,0px))}
body.g-tut #g-jobs{top:calc(52px + var(--tut,0px) + env(safe-area-inset-top,0px))}
#g-panel{z-index:6}
#g-tour{position:fixed;right:10px;top:calc(142px + env(safe-area-inset-top,0px));font-size:15px}
.t-glow{animation:tglow 1s infinite!important}
@keyframes tglow{50%{box-shadow:0 0 0 4px #ffd24a,0 0 18px 6px #ffd24acc}}
#t-ask{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center;z-index:20;touch-action:none}
#t-ask div{width:min(360px,calc(100vw - 32px));background:#fbf6ea;color:#2a2018;border-radius:18px;padding:20px 20px 18px;text-align:center;font:15px/1.35 system-ui,sans-serif;box-shadow:0 12px 40px #0008}
#t-ask b.big{display:block;font-size:44px;line-height:1.1}
#t-ask h2{margin:6px 0 8px;font-size:21px}
#t-ask p{margin:0 0 16px;color:#5a4a3a}
#t-ask button{display:block;width:100%;margin-top:8px;padding:14px;border:0;border-radius:12px;font:700 16px system-ui,sans-serif}
#t-ask .yes{background:#2f6f4f;color:#fff}#t-ask .no{background:#e9dfc8;color:#2a2018}
`;

type Saved = { on: boolean; step: number; asked: boolean };

export class Tour {
  /** the step shown, or −1 when the tour is off */
  step = -1;
  private seen = new Set<string>();
  private mem: Mem = {};
  private doneT = -1;
  private card: HTMLElement;
  private off = new AbortController();
  private glowing: Element | null = null;
  private arrowT = 0;
  /** told when the tour starts, moves on or ends (to save, to say something) */
  onSay: (text: string, secs: number) => void = () => {};
  /** the ❓ button was pressed */
  onMenu: () => void = () => {};

  constructor(private w: TourWorld) {
    if (!document.getElementById("t-css")) { const st = document.createElement("style"); st.id = "t-css"; st.textContent = CSS; document.head.appendChild(st); }
    const card = (this.card = document.createElement("div")); card.id = "t-card";
    card.innerHTML = `<div class="hd"><span class="ic"></span><span class="ti"></span><span class="n"></span></div><div class="tx"></div>
      <div class="ft"><span class="go"><i></i><span></span></span><span class="sp"></span><button class="skip">Skip step</button><button class="end">End tour</button></div>`;
    document.body.appendChild(card);
    const stop = (e: Event) => e.stopPropagation();
    card.addEventListener("pointerdown", stop);
    card.querySelector(".hd")!.addEventListener("click", (e) => { stop(e); card.classList.toggle("min"); this.fit(); });
    card.querySelector(".skip")!.addEventListener("click", (e) => { stop(e); this.next(); });
    card.querySelector(".end")!.addEventListener("click", (e) => { stop(e); this.end("The tour is over. It is in the ☰ menu any time", 3); });
    const q = document.createElement("button"); q.id = "g-tour"; q.textContent = "❓ Tour";
    q.addEventListener("pointerdown", stop);
    q.addEventListener("click", (e) => { stop(e); this.onMenu(); });
    document.body.appendChild(q);
    addEventListener("resize", () => this.fit(), { signal: this.off.signal });

    const s = this.load(), force = new URLSearchParams(location.search).get("tutorial");
    if (force === "0") return;
    if (force === "1" || !s.asked) this.ask();
    else if (s.on && s.step >= 0 && s.step < STEPS.length) this.go(s.step, "Welcome back! The tour carries on");
  }

  // ── saving ──
  private load(): Saved {
    try { return { on: false, step: 0, asked: false, ...JSON.parse(localStorage.getItem(SAVE) ?? "{}") }; } catch { return { on: false, step: 0, asked: false }; }
  }
  private save() { try { localStorage.setItem(SAVE, JSON.stringify({ on: this.step >= 0, step: Math.max(0, this.step), asked: true })); } catch { /* private mode */ } }

  /** the first-visit question: take the tour, or explore */
  ask() {
    document.getElementById("t-ask")?.remove();
    const a = document.createElement("div"); a.id = "t-ask";
    a.innerHTML = `<div><b class="big">${setting.tourIcon}</b><h2>Welcome to ${setting.title}</h2>
      <p>Want a quick tour? ${setting.tourText} You can skip any step.</p>
      <button class="yes">Show me around</button><button class="no">I'll explore on my own</button></div>`;
    for (const ev of ["pointerdown", "pointermove", "pointerup", "touchstart", "wheel"]) a.addEventListener(ev, (e) => e.stopPropagation());
    a.querySelector(".yes")!.addEventListener("click", () => { a.remove(); this.go(0); });
    a.querySelector(".no")!.addEventListener("click", () => { a.remove(); this.end("Have fun! The tour is in the ☰ menu if you want it later", 3); });
    document.body.appendChild(a);
  }

  /** sailing away: off the page (the next island's game makes its own tour, which carries on from the saved step) */
  dispose() {
    this.off.abort("sailed away"); // (a plain reason: the default one keeps a stack that holds this)
    for (const id of ["t-card", "g-tour", "t-ask"]) document.getElementById(id)?.remove();
    this.onSay = this.onMenu = () => {};
  }

  /** what a step says, for a thumb or for a keyboard and mouse */
  private words(s: Step) { return this.w.touchy ? s.touch : withKeys(s.keys ?? (setting.keyMap ? s.touch.replace(/\bTap\b/g, "Click").replace(/\btap\b/g, "click") : s.touch)); }
  /** show step i (from the start, the ❓ menu, or after the last one) */
  go(i: number, hello?: string) {
    document.getElementById("t-ask")?.remove();
    this.step = i; this.seen.clear(); this.mem = {}; this.doneT = -1;
    document.body.classList.add("g-tut");
    const s = STEPS[i]!, c = this.card;
    c.className = "on";
    (c.querySelector(".ic") as HTMLElement).textContent = s.icon;
    (c.querySelector(".ti") as HTMLElement).textContent = s.title;
    (c.querySelector(".n") as HTMLElement).textContent = `${i + 1} / ${STEPS.length}`;
    (c.querySelector(".tx") as HTMLElement).innerHTML = this.words(s);
    (c.querySelector(".skip") as HTMLElement).textContent = i === STEPS.length - 1 ? "Finish" : "Skip step";
    this.glow(s.glow ?? null);
    this.arrowT = 0; this.arrow();
    this.fit(); this.save();
    if (hello) this.onSay(hello, 2);
  }
  private next() {
    if (this.step + 1 < STEPS.length) this.go(this.step + 1);
    else this.end("That's the whole loop 🎉 The tour is in the ☰ menu to see any step again", 3.5);
  }
  end(msg?: string, secs = 3) {
    this.step = -1; this.card.className = ""; this.glow(null);
    document.body.classList.remove("g-tut"); this.save();
    if (msg) this.onSay(msg, secs);
  }
  get on() { return this.step >= 0; }

  /** something happened in the game: "pick", "cook:Bread", "cast", "hooked", "caught", "swim", "get-in", "eat" */
  event(e: string) {
    if (!this.on) return;
    if (e === "get-in" && this.seen.has("swim")) this.seen.add("get-in:after-swim");
    this.seen.add(e);
  }

  update(dt: number) {
    if (!this.on) return;
    if (this.doneT >= 0) { if (performance.now() > this.doneT) this.next(); return; }
    const s = STEPS[this.step]!;
    if (s.done(this.w, this.mem, this.seen, dt)) {
      this.doneT = performance.now() + 1100; this.card.classList.remove("yay"); void this.card.offsetWidth; this.card.classList.add("yay");
      this.onSay(`✓ ${s.title}`, 1.1); buzz([15, 40, 15]);
      return;
    }
    if ((this.arrowT -= dt) <= 0) { this.arrowT = 0.1; this.arrow(); }
  }

  /** the arrow to where the step is done: up is the way you face */
  private arrow() {
    const s = STEPS[this.step], go = this.card.querySelector(".go") as HTMLElement;
    const p = s?.to?.(this.w) ?? null;
    if (!p) { go.classList.remove("on"); return; }
    const m = this.w.me(), dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz);
    const f = dx * -Math.sin(m.yaw) + dz * -Math.cos(m.yaw), r = dx * Math.cos(m.yaw) + dz * -Math.sin(m.yaw);
    go.classList.add("on");
    (go.querySelector("i") as HTMLElement).style.transform = `rotate(${Math.atan2(r, f).toFixed(3)}rad)`;
    (go.querySelector("span") as HTMLElement).textContent = d < 4 ? "here" : `${Math.round(d)} m`;
  }
  private glow(sel: string | null) {
    this.glowing?.classList.remove("t-glow");
    this.glowing = sel ? document.querySelector(sel) : null;
    this.glowing?.classList.add("t-glow");
  }
  /** the card's height moves the buttons under it down */
  private fit() { document.body.style.setProperty("--tut", this.on ? `${this.card.offsetHeight + 8}px` : "0px"); }
}
