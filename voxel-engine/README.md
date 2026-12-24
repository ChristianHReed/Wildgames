# Voxel engine

A standalone box-voxel engine (`voxelcore.ts`), plus a farm test scene that runs as a web app and is rebuilt from the engine in this folder.

**Farm test, online:** https://christianhreed.github.io/Wildgames/voxel-engine/

It shows a farmhouse beside a forest, a pickup truck, a wheat field and a watermelon field. You start on foot in front of the house.

**Fair Shores (the island game), online:** https://christianhreed.github.io/Wildgames/voxel-engine/island/ is a cozy survival game on a chain of islands. It began as a Mediterranean town on an island in a clear sea, built from the same engine and viewer (`island/`: `island-scene.ts` is the land and layout, `med-kit.ts` the stone houses, church, bell tower, fountain and windmill, `harbour.ts` the pier, boats and barrels, `plants.ts` stone pines, cypresses and olives). A World is built from a scene (`farm/scene.ts`, `useScene`); the viewer runs on any scene (`start(scene)`). `npm run stats -- island` measures it. Version 2 is five times bigger (now a 256 m world) with Carthage's harbours after a floor plan (a round naval harbour ringed by ship sheds with boats on their slips, the admiral's island with its own sheds and a causeway, a trade harbour of warehouses, jetties and a chain across the mouth), farmed hills, a cliff path and a sandy bay; doors that open and close with their own button (🚪, or O), lamps in every room and a night mode (🌙), clear glass, boats that float dry and rock on the swell, and a bike to ride (tap it, or G). It opens on the 20 cm grid.

**The Realm (the medieval game):** https://christianhreed.github.io/Wildgames/voxel-engine/medieval/ is the same game as Fair Shores in a different set-up and setting: an 8 km by 6 km land of plains, woods, snowy mountains and deep inlets, with one small test town, Lakeside, by a large lake. A wall of mountains closes it off in the east and there is open sea on the other sides.
- `game/setting.ts` holds what differs between the two games as far as `game/` is concerned: title, where saves are kept (`realm-…`), the words, whether there is a sea, the look of your house. A page's own setting must be its **first import** (`medieval/setting.ts`), and the page must use something from it (package.json says modules have no side effects). `medieval/terms.ts` swaps the lists: the lake's fish, the shop, upgrades, festivals, news.
- The loading screen is a cart on the road (`medieval/loader.ts`) where Fair Shores has its rower (`farm/loader.ts`); both are made with `farm/loader-kit.ts`, and `build.mjs` says which page gets which.
- **The land streams** (`Scene.stream`, `farm/world.ts` `stream`): 32 m tiles round you load a few milliseconds a frame and are let go behind you; the ground of a chunk that is not loaded is `heightAt`, so nothing falls through. Past them `farm/far.ts` draws the same land coarsely (three sizes of patch, trees as cones and round heads) out to 2.6 km. In a streamed scene a chunk's ground past the first detail ring is one sheet (`farm/lod.ts` `sheet`), not cells.
- **The heights** (`medieval/realm.bin`, read by `realm.ts`) were made with [Terrain Diffusion](https://github.com/xandergos/terrain-diffusion) (MIT) from a design map (`medieval/terrain/design.py`), as World Shard's refined islands were: `terrain/generate.py` ran it, `terrain/bake.py` packs the result with the woods. `terrain/realm-terrain.yml` is the GitHub Actions workflow that ran it on eight machines; copy it into `.github/workflows/` to run it again.
- `medieval/land.ts` is the ground, woods and colours; `town.ts` the plan of Lakeside; `kit.ts` the timber houses, market hall, watchtower, stalls and carts; `folk.ts` its people.
- **The land's edges and rivers** are made in `realm.ts` on top of the baked heights: `edged` raises the mountain wall and brings the coasts down to the sea, `carved` cuts the rivers (`RIVERS`, points on the map). `seaAt` tells the sea from inland water: other fish live in each (`Species.water`), and whales, orcas, dolphins, rays and turtles only in the sea. In a land this size `game/sealife.ts` keeps them near whoever is there (`follow`).
- **Things to use in a town** are lists, so another town is another list (`medieval/lakeside.ts`): places and trades (`game/places.ts`), the notice board's work and your good name (`game/errands.ts`), handcarts (`game/cart.ts`), and the furniture (`medieval/rooms.ts`).
- **Nothing on display is only scenery** (`game/shown.ts`): goods on stalls and shelves, tools on walls, the tower's spears, chests, kegs, the forge, the loom and the plough are each a `Shown` in a list, with its model and what you get (free or for a price) or what using it does. `OnShow` draws them one by one, so what is taken leaves the table until the next morning; the button offers the one you face and a tap takes any in reach (`Extra.tapAt`). `medieval/shown.ts` makes the lists from the same places the models use (`medieval/loose.ts`). The smith's arms (`armsAt`) hang on his walls at `GEAR` prices; a `single` thing is gone from there for good once you own it. A new town calls `stallGoods`, `hallGoods`, `houseThings` and `towerThings` with its own trades, and builds those models `bare`. Every lamp can be put out and lit (`game/lamps.ts`); the watchman lights them all again at dusk.
- **Wild animals** (`medieval/wildlife.ts`, models in `medieval/beasts.ts` on the farm animals' skeleton, `addBeast`): herds of deer, boar and mountain goats, and now and then wolves, a bear or a mountain lion. A hunter gets hungry (`hunger`), hunts the herds past `HUNTS`, and past `BOLD` may charge you. Shout, throw it food, swim, or reach the town; three bites (`ExtraCtx.hurt`) and you wake at home.
- **Hunting**: the bow (`BOW` in `game/kit.ts`, put in the tools by `medieval/terms.ts`) is in your kit from the start, with 12 arrows. Hold the 🏹 button or the screen to draw, drag to aim, let go to shoot at the mark in the middle of the view (`Game.bow` and `GameHost.bow` in `farm/scene.ts`; the viewer raises the aim for the arrow's drop). `Wildlife.quarry` says what an arrow hits: each kind has its body and head (`hull`, `head`), how much it takes (`tough`) and what it gives (`game`). A wounded animal is slower; a hunter that is hit runs or charges. Arrows that missed are picked up by walking to them; the smith sells more, for coins or wood. Meat is cooked or sold (the inn pays best), hides go to the weaver.
- **Fighting**: four classes of weapon are each a tool in the kit: swords, spears, axes and maces, and bows. Strike with the button or a tap; the sword's three cuts follow one another. `Quarry.cut` in `medieval/wildlife.ts` says what is in reach in front of you; a blow (`Blow`) takes its harm from an animal's `tough` and stops it for a moment, and a hunter that is hit fights back or runs. The moves are an animator's clips ([docs/ANIMATION.md](docs/ANIMATION.md)).
- **Arms, armor and skills** (`game/arms.ts`): `GEAR` lists every weapon, piece of armor and shield with its price and what it does; `SKILLS` the five skills (one for each class, and mounted archery), five levels each. They grow with the harm you do; practice posts and targets (`game/drill.ts`) teach the first two levels only. What you own is a deed, so anything in the world can hand you a piece with `c.gain(id)`, and `armsRows` gives a shop its rows. Armor takes a share of a bite and slows you a little; a shield can stop one from in front. The models, worn or lying about (`gearMesh`), are in `farm/armory.ts`. ☰ ▸ Arms, armor & skills shows it all.
- **Fighting** (`game/fight.ts`; `Game.fightStep`): tap Strike for a cut, tap on for the next, hold it to draw back a heavy blow. Hold Guard (J on a keyboard): a shield stops what comes from in front, a weapon alone takes most of it, and a guard raised in the last moment (`PARRY`) turns the bite, makes the animal reel and doubles your next blow. With something after you the jump button is Dodge, a roll in which nothing touches you. You turn to the nearest foe and step into reach. An animal crouches and growls before it springs (`WIND` in `medieval/wildlife.ts`); what can be fought says so through `Quarry.foes` and `Quarry.reel`.
- **Crouching and sneaking** (The Realm only: `setting.sneak`; `Game.sneakStep`, `Player.low`): the Crouch button beside Jump (C on a keyboard) goes down and up; a jump also stands you up, and so does a blow, a guard, a load or a saddle. Crouched you go at half pace, are 1.25 m tall (so you fit under low things, and stay down where there is no room to stand), step more quietly, and can still draw the bow. A grazer hears somebody creeping bit by bit (`Wildlife.hears`, `SNEAK`, `BOLTS`): it lifts its head, forgets if you keep still, and bolts when it has heard enough or you are right beside it; from behind you get nearer. Hunters notice you only from nearer too. A card (`Quarry.noticed`) says what the animal near you has noticed. Friends online see you crouch (`AvatarState.low`), and their animals hear you as quietly.
- **Aiming the bow** (`viewer.ts` `trueAim`, `aimNow`; `Character.aimBow`): the arrow leaves the bow you see and comes down at the ring in the middle of the view; the same way (`AvatarState.aim`) turns the bow, the arrow and the arms, on foot and in the saddle, and for friends online. While the bow is drawn, and for a moment after, the camera is close over the right shoulder (`cam.side`, `cam.zoom`).
- **Belt and back** (`farm/slung.ts`, `AvatarState.kit`): what is out of the backpack (see Two hands) but not in use hangs on you: swords in a scabbard on the left hip, axes and maces on the right, spears, longsword, bow and shield on the back, a quiver with the arrows you have. A weapon goes back by itself 7 seconds after its last use (`AWAY`) and is drawn when you strike or something comes for you. Friends online see the same. The left hand's thing hangs on the other side (`across`, `crossed`). A new weapon only needs an id `spotOf` knows.
- **The saddle horse** (`game/mount.ts`): an `Extra` with `saddle`. It stands by the home stable from the start, comes to a whistle, and the stables bring it. The stick rides it (a walk, a trot, all the way for a canter), and Gallop (the jump button, or Space) spurs it on flat out until you ease the stick, press again or its wind runs out (`game/breath.ts`: 16 s of gallop, shown as a ring round the button; a blown horse needs a third of its wind back). Cart and wagon teams have the same button, and tire sooner with a load. At a canter and a gallop the legs change their beat (`Build.gallop` in `island/chain/beasts.ts`). A drag looks and aims, and every weapon works from its back: the aim sways with the pace until mounted archery is learnt. A bite is still a bite up there.
- **Carts and wagons** (`game/wagon.ts`): the land's boats. A `WagonClass` is a list entry in `medieval/lakeside.ts` (slots, axles, team, pace, price): the cart is yours from the start, the farm wagon is sold at the stables, which also send for one left behind. An `Extra` with `reins` is being driven (`Driver` in `game/layout.ts` says where you sit). The horses look ahead eight times a second and bend round what stands in the way; "Trot on" follows the road (`along`). The horse is `medieval/horse.ts`, on the beasts' skeleton. Cartloads on the notice board (`Far` in `game/errands.ts`) are fetched from out along the roads, or from the other town.
- **The backpack** (`setting.pack`, `game/pack.ts`): the bag is still one record (item to number), so saves, recipes and trade work as before; slots are only counted from it (one for each kind of thing, however many; seeds and arrows take none). It has 16 slots, 24 or 36 with a bigger pack you make, and 8 more for each friend online. The limit is soft: over it you walk slower and can't run, but nothing is ever refused or dropped. 🎒 has four tabs: Pack, Worn (hands and armor), Storage and Make. It is seen on the back in its three sizes (`farm/backpack.ts`), and spears, bows and shields hang outside it.
- **Two hands** (`game/hands.ts`, `Kit.hands`): the tools and weapons you own stay in the pack and take no slots; two are out, one for each hand, with a tile each at the top left. Tap a tile to use that one, tap it again to change what is in that hand; the Pack tab does the same. A shield is a left-hand thing. What takes both hands (`TWO_HANDED`, every bow, `Weapon.both`) is then the only thing out, and what it replaced comes back with the next one-handed thing or with ↩️. `Kit.hold` puts a thing in a hand if it was in the pack, so the game can still call for a tool (`wield`). Fair Shores has no `hands` and its kit is as it was.
- **Storage**: `Game.holds()` lists everything in reach that keeps things (a chest, crate, barrel or basket, your cart or wagon, a boat of yours beside you or under your feet, a storehouse), each as a `Hold` with `put` and `take`; the Storage tab and an opened box draw the same panel. A chest (`BoxKind` "chest") holds 60 of anything, can be carried and rides on a cart. Loading a cart packs goods into crates and barrels by itself (`packIn` and `packOut` in `game/cart.ts`; a boat the same, `waresOfBoat`, as far as she has places for them). An old save's bag that is too big for the pack goes into chests by the front door, once (`firstPack`).
- **Gathering and making** (`game/making.ts`, recipes in `medieval/terms.ts`): any tree falls to the axe in three blows and leaves wood; the outcrops in the woods (`medieval/diggings.ts`) give flint by hand, and stone or iron ore with a miner's pick, and are full again after two days; stags drop antler. By hand you make the pick, an oak club, a flint spear, arrows and packs; ore is smelted at the smith's forge, iron weapons and armor are made at the anvil (hammer and tongs), bows, shields, planks and chests at the carpenter's bench (plane). A new recipe is one `make(bench, what, needs)` line. `npm run realm` checks that everything a recipe needs can be had, the pack, the old-save step and the cart.
- **Chopping and campfires** (`game/campfire.ts`): beside a standing tree the action button is Chop, whatever is in hand (`Game.wildTree`; it takes the axe out of the pack). Three wood make a fire on flat open ground outside the towns (the 🔥 button, or 🎒 ▸ Make). A burning fire is one more cooking spot (`Extra.hearths`, `Kitchen.hearths`), so it cooks all a stew pot does; meat and fish turn on the spit (`onSpit` in `models.ts`), and it keeps the cold off. It burns 4 hours, each wood adds 2 (12 at most), and a burnt-out one can be lit again for half a day. Four can be about at once; they are saved and shared online. A `PlaceAct` marked `spare` only takes a button nothing else wants.
- **What came over from Fair Shores**, retold by the lists in `medieval/terms.ts`: the barn, livestock and honey (the barn stands behind your house, `BARN` in `town.ts`; only animals inside `homestead` are yours), changing market prices, three regulars with a wish each day (`CUSTOMERS`), crates sold straight off a cart or wagon by the market for 30% more (`Extra.wares`), the trader's path as carter's ranks (`RANKS.trader`, `PERK`), crayfish creels, the garments and the Tall house. Finds lie in the woods by the roads instead of on beaches (`layout.finds`, `woodland` in `land.ts`). Left in the islands: boats, nets, docks, olives and shaping the land.
- **Bigger trade and hired hands**, also Fair Shores': a storehouse for sale by each market (`DEPOT` in `town.ts` and `millford.ts`, deeds `depot-realm` and `depot-millford`), standing contracts and great orders (📜 Orders at a market; `REGULAR` and `GREAT` in `terms.ts`), a good name kept town by town (`layout.townJobs` counts notice-board work; up to 5% here), and helpers (🤝 Hands): a farmhand, a fisher lad on the jetty (`layout.angler`) and a carter whose wagon really drives Lakeside to Millford and back each day (`medieval/carter.ts`; ride along). What is on a cart or wagon by the market counts as there for orders and contracts.
- **Quests** (`game/quests.ts`; what they are is the list in `medieval/quests.ts`): what people ask of you to your face, where the notice boards have what trades are short of. Six are drawn afresh each day (bounties, a hunt for the lord's table, a deer from the saddle, a timed ride, a lost pack), eight are tales told once, and most of those end in a weapon or a piece of armor. A `Quest` is who gives it, what they say, and its `Step`s: `talk`, `bring`, `hunt`, `find`, `ride`; the last ends with a person, who pays.
  - `Quests` is an `Extra`. It adds to what people say (`speak`), hears what falls to you (`felled`), and points the way (`guide`, the chip at the top of the screen; `chart`, the map; `log`, ☰ ▸ 🛡️ Quests). People are found by name (`ExtraCtx.person`), so a name in the list must be that of somebody in a `Folk`.
  - A bounty's beasts come to its place when a player is near and none is there (`Wildlife.bring`), out of sight. Online each quest is a field of its own in the `quests` part, and whoever sets out on a ride keeps its time.
  - A quest done counts as a job for its town (`Errands.credit`); how many you have done gives you a title, which adds to what the daily ones pay.
- `npm run realm` checks the realm's lists: prices, that nothing bought in town sells back there for more, that regulars, contracts, great orders and the collection can be satisfied, that every quest can be taken and done (on the real land), what helpers earn, and what each upgrade path costs.
- **More towns and a castle**: Lakeside, Millford (a river town a kilometre west by road) and Aldermere Castle over it. A place is a `Site` (`medieval/plan.ts`): `millford.ts` and `castle.ts` lay out the ground, buildings and roads (add its roads to `PATHS`: wagons follow them, the map draws them and trees keep off them), `masonry.ts` has walls, towers, gatehouse, keep, halls and church, `afar.ts` how each looks from across the land. `millford-life.ts` and `castle-life.ts` are who lives there and what everything does, made of the same parts as Lakeside (`town-life.ts` stables, wells, boards and beds; `wares.ts` workshops and arms; `dishes.ts` food at table).
- **Boats, the dock and the sea port**: Fair Shores' four sailing boats, sold at two harbours (`layout.harbours`, `game/layout.ts` `Harbour`): the fishing sailboat and lugger at Lakeside's lengthened dock, the trading cog and merchant vessel at **Saltmouth** (`saltmouth.ts`, `saltmouth-life.ts`), a port town where the river meets the sea. You keep one fishing boat and one trading ship, both afloat (`Game.ship` and `second`; `yard.apart`, `game/fleet.ts`). The harbourmaster (`harbourRows`) sells, sends for a boat and hires hands; the shipwright at Saltmouth paints. Crates sell straight from a boat lying within a harbour's `r`, at Millford's landing too. The river is deep enough for the merchant vessel (1.25 m) from the lake to the sea. `quays.ts` has the quay wall, crane, booth, nets and the river barge (a ride between the three landings). Some loads on the boards go by water (`Far.by`, `game/errands.ts`).
- **The screen at the helm** (`game/bridge.ts`, The Realm only): while you have a boat's helm, the town's bars, tool and jobs are put away (`body.h-helm`) for the ship's card, a compass strip with your speed and the chart's mark, a wind dial that shows your sail against where it would draw best, a sail lever, and the anchor and map by the right thumb. If you moved the stick or the action buttons yourself, the lever stands on the left instead (`tl-own-*`, `farm/touch.ts`).
- **Sailing on while you do other things** (The Realm only; `holdCourse` in `game/game.ts`): with sails set and enough hands, a boat keeps her heading when you leave the helm, as long as someone is aboard: walk the deck, fish (the line trails behind her: `trail` in `game/fishing.ts`), cook or sleep. She warns you of land, a pier or another boat ahead, and takes her sail in before she gets there (`Boat.clearAhead`). With no one aboard she drifts to a stop. A sail between the camera and you is left off the picture while you stand on deck (`Boat.sight`). Online, whoever last had the helm goes on telling the others where she is. In Fair Shores she still drifts to a stop unless she has hands.
- **Getting unstuck** (`game/unstick.ts`, The Realm only): "Unstuck me" in the menu puts you on the nearest open ground you can walk away from, or on the nearest shore if you are far out on the water. Pressed again within a minute it looks further out. In Fair Shores it takes you back to the landing.
- **Sleeping on deck** (The Realm only; `cotSpot`): with a bedroll, "Sleep on deck" lays it out on the nearest clear two metres, or on boards across a rowing boat's benches: the night after 19:00, a nap by day. On land it works after dark, over 40 m from your house.
- **The year** (`medieval/feasts.ts`): four seasons of two days, and on the second day of each a feast in another place: the Lake Fair at Lakeside (summer), Harvest Home at Millford (autumn), Candle Night at Saltmouth (winter), May Day in Aldermere's yard (spring). The systems are the islands' (`game/festivals.ts`, `game/seasons.ts`, `island/chain/fair.ts`); the realm's list says where each stands (`FAIRS`, `layout.fairs`), who keeps it (`Fest.folk`) and what is in its middle. The season turns late in the feast's night (`year.turn`), so Candle Night has its snow.
  - Contests: the two for fish, and two scored in points (`ContestSpec.sport`): the Silver Arrow, six arrows at the butts from behind the rope (`RINGS`), and the Harvest Hunt, points for each beast brought down (`GAME_POINTS`). What hits is told by `Game.contestRing` and `Game.contestKill`.
  - Notice boards ask for things for the table from the day before (`feastWork`, `Errands` option `feasts`), and the table, the maypole, kettle, sheaf and bonfire can each be used.
  - The year changes the hunting (`YEAR` in `medieval/wildlife.ts`): how many herds, stags and boar, how low the goats come, how much meat and hide each gives, how hungry the hunters are, and no bears in winter. The sky panel says what the season means for it. Stooks stand in the cut fields only in summer and autumn.
  - A new feast needs its ground kept flat and clear in its place's plan, an `ISLE_TITLE`, and a model for each prize in `game/decor.ts`; `npm run realm` checks the last, and that what the boards ask for can be had.
- **Kept smooth**: give `K.add` its model as a function, so it is made only when its tile first loads; anything meshed every frame asks `farm/sight.ts` whether it is in view first. Numbers in [PERFORMANCE.md](PERFORMANCE.md).
- **Trade between towns**: `layout.towns` lists the other markets, and `Game.mart` is the one you stand nearest. Each town has its own goods by the crate (`GOODS`) and prices (`ISLE_PRICES`, `medieval/terms.ts`); what is cheap in one is dear in the other. `loads.ts` holds the cartloads and letters that go from place to place.
- Playing together (☰ ▸ 🌐 Play online): Fair Shores' online play (`farm/online.ts`), up to 4 devices, joined by a shared word.
  The host's game is the household (purse, bag, home, work, goods); a guest's own game is put by and comes back when they
  leave. Guests bring their own armor, weapons, skills and horse. Rooms are kept apart from Fair Shores' (`farm/meet.ts`).
  - Whatever else a game shares is a **part** (`farm/scene.ts` `NetPart`, an extra's `net`): `tell` gives its state by field,
    a changed field goes to the others, who `hear` it; events are `post`ed and `told`. Anything new that players can change
    needs one, or it changes for them alone: see `game/shown.ts` for the smallest.
  - Carts and wagons (`game/wagon.ts`): whoever has the reins says where it is; two more can ride along. Friends who sit on
    something are drawn on this device's own copy of it (`seatOf`).
  - Wild animals (`medieval/wildlife.ts`): each herd is run by the device that brought it; the others draw it, and what they
    do to it is sent there. When a guest leaves, the host takes on their herds.
  - Split screen on one device is off: the streamed land follows one player.

**Cozy survival loop (island page):** `game/` puts a small game on top of a scene (`withGame(scene, layout)`, the viewer calls the scene's `game` hooks: `update`, `tap`, `layers`, `held`). Push a rowboat off the beach on rollers (hold the big action button), get in and row with the move stick, cast, wait for the tug (the bobber plunges, the screen edge glows, the phone buzzes), tap the response circle as the ring meets it, then hit one more circle per pull to reel the fish in. Cut wheat with the scythe and grind it at the hand mill, pick tomatoes, onions and basil in the garden, then bake bread or pizza in the wood oven and cook fish stew or grilled fish in the pot. The pot and the oven also cook any food or ingredient alone or with any others ("Mix your own": `cook.ts`). Food fills the hunger bar. Files: `items.ts` (things, recipes, fish), `boat.ts`, `fishing.ts`, `garden.ts`, `kitchen.ts`, `models.ts`, `hud.ts`, `haptics.ts` (navigator.vibrate, or the iOS 18 switch-checkbox tap on iPhone), `layout.ts` (the places it needs; the island passes its `ISLAND_LAYOUT`). The bag and hunger are saved in localStorage.

**At sea (island page):** every boat moored in the harbours can be taken out (`boat.ts` `Boat`, `ISLAND_LAYOUT.moorings`), and boats may go 260 m past the edge of the world. A one-sail dinghy waits by the west quay and the two big merchantmen carry a square sail: stick up hauls the sail in, left/right steers, and the wind dial shows where the wind blows (into the wind you still sail, but slowly). In water too deep to stand in you swim with your head out (`farm/player.ts`), and you climb out onto quays and slips; from a boat at sea, Swim slips you over the side. `sealife.ts`: a pod of dolphins (they come to ride beside a boat under way), three orcas, two humpbacks far out (blow, roll, flukes up, the odd breach) and schools of fish near the shore and in the harbours, shown by ripples, jumping fish and gulls overhead. A line cast into a school bites much sooner.

**Use it in your own project.** The engine is `voxelcore.ts` (box voxels) and `shellcore.ts` (smooth things that break like voxels), with no dependencies. `dist/` has them prebuilt: `voxel-engine.js` (ES module), `voxel-engine.min.js` (a script tag, global `VoxelEngine`) and TypeScript types. [API.md](API.md) is the reference, and [examples/hello.html](examples/hello.html) is a small page you can open straight from the folder: a tower and a tree to click and break. `npm run package` builds everything and writes `voxel-engine-<version>.zip` to hand to someone. MIT licensed (see [LICENSE](LICENSE)).

**One kind of voxel.** The ground, the house, the trees, the truck, the crops and every piece you place are the same thing: an engine box of whole cells on one world grid. The grid's cell size is the **minimum piece size**, so nothing can be thinner than it. Breaking and placing are one operation on that grid. `carve` cuts the region out of the boxes there, and placing then adds one new box. The world is cut into 4 m chunks, and each chunk is an engine `Model` meshed with `faces`.

**Smooth things that break like voxels.** Everything in the farm (the house, trees, wheat, melons, meadow, fences, truck, bales) is a smooth model (`shellcore.ts`). Only the ground and the pieces you place are grid voxels. A smooth thing keeps its cells on the world grid, so you walk into it, walk through crops, and aim at it like anything else. A break that reaches it cuts its shell with the same region, at the grid size. The cut is closed with flat faces (worked out on a grid up to three times finer than the piece size, so thin trunks get clean ends). What is knocked out drops as a lump, and whatever is no longer held up falls whole, tipping over with its own cut faces. Each breaks apart where it hits the ground, and the bigger bits can break again on a hard landing. A kind made of several parts (the house's walls, roof and porch, or a birch's bark and leaves) breaks as one shell, so a roof stays held up by its walls. Smooth things are drawn with their chunk, so they get view culling, shadows, AO and wind like the voxels.

**Built things.** The farmhouse and the pickup (`farm/structures.ts`) are built the way real ones are, not filled in. The house: block foundation, sill, 2x6 floor joists and subfloor, 2x4 stud walls 16 in on centre with king/jack studs, headers, sills and cripples round every opening, OSB sheathing and lap siding outside, drywall inside, a drywall ceiling under 2x6 joists, 2x8 rafters on a ridge board under sheathing and shingles, framed gables, and a porch on joists and posts with a rafter roof. The door stands open, so you can walk in. The truck: ladder frame, leaf springs, two axles and a differential, driveshaft, engine, wheels, and a body of panels with a cab (seat, dash, steering wheel, glass) and a bed. Each lists what it is made of, piece by piece (`Shell.vol`), so breaking it opens real hollows (rooms, stud bays, the cab) instead of everything closed in counting as solid; the cut faces show each piece in its own colour at a third of a grid cell. The house's walls are placed so a grid line runs through the studs: one break takes off the skin and shows the stud ends and bays. Pieces covered by other pieces (studs, joists, sheathing, the backs of siding boards) are not drawn while the thing is whole, and are drawn only near a hole once it is broken.

**Crops of single stalks.** The wheat, the meadow grass and the flowers are single stalks: wheat stems with ears, grass blades in tufts, and flowers on stems with five petals round an eye (`Part.stalks`, cut by `farm/stalks.ts`). A cut leaves each stub standing, and what is above it topples over on its foot and lies down (`Chunks.topple`). The watermelons grow from one root per plant, with single vines, lobed leaves and flowers. `World.cut(box)` cuts smooth things only, leaving the ground alone, for tools such as an axe or a scythe; the viewer exposes it as `__farm.cut`.

**Snap and stretch.** Point at any face, press, and look around while holding: the piece stretches across that face in whole cells. Depth sets how far it goes out from the face (or into it, when breaking). That makes a 1×1 face with depth 12 a rod, a wide face with depth 1 a plate, and equal sizes a cube. A thin outline shows the piece before you let go (white when breaking). A quick tap places one cell, or breaks a ~30 cm cube.

| | Computer | iPhone / iPad |
| --- | --- | --- |
| Walk, look | WASD, and drag with the mouse to look. Shift runs | The round stick walks (push it all the way to run), a drag anywhere else looks. On the island, ☰ ▸ Touch controls moves, resizes and fades the stick and buttons (`farm/touch.ts`) |
| Jump | Space | Jump button |
| Aim | Every click lands where the cursor is (an outline shows where) | Every tap lands where your finger is |
| Break | ⛏ (B), left button: click, or hold still and then drag to stretch | ⛏ tool: tap, or hold still for a moment and then look around to stretch |
| Place | Right button: click, or hold still and then drag to stretch | Pick a colour (switches to 🧱), then tap or hold |
| Axe | 🪓 (X), then click a tree. Each blow cuts a deeper notch; the third fells it, and it topples away from you | 🪓 button, then tap a tree |
| Sword | 🗡 (V), then click: a level slash toward the cursor cuts through anything smooth it meets (trees, crops, fences, the house, the truck); what is cut off falls | 🗡 button, then tap |
| Bow | 🏹 (R): hold the button to draw (full in about a second), let go to shoot at the cursor. Arrows fly under gravity, pass through crops, drive into anything solid and stay there; one drops if what holds it is cut away | 🏹 button: hold to draw, let go to shoot where your finger is |
| Gather | Walk near pieces you cut off once they have come to rest: they fly to you and are counted (wood, wheat, flowers, straw, planks, scrap) | The same |
| Scythe | 🌾 (C), then click: mows the wheat and flowers in an arc in front of you, a hand above the ground | 🌾 button, then tap (the swing goes toward where you tapped) |
| Depth | Mouse wheel while holding, or Q / E | − / + at the top left |
| Colour | 1–7 or the mouse wheel | Colour buttons |
| Grid (minimum piece size) | [ / ] or the Grid button: 10, 20 or 40 cm | Grid button |
| Overview camera | F or the Overview button (drag to orbit, right-drag to pan, scroll or pinch to zoom) | Overview button |

**Look.** Sky with drifting clouds and sun glow, warm sun with soft shadows, ambient light occluded by the voxels around each face (a coarse 3D occupancy texture, at least 20 cm a cell, updated on every edit), a slight per-cell shade so surfaces read as textured, aerial haze, filmic tone mapping, and a clear pond whose bed shows through rippling water. The water flows: dig a hole or trench next to the pond and it runs in (white, falling) and the pond levels out. Phones render at no more than 2× pixel density; `?scale=0.75` lowers it further.

Changing the grid rebuilds the world at the new size and replays your edits on it. Crops can be walked through but still cut. The axe only cuts trees and the scythe only crops and flowers (`World.chop`, `World.mow`); neither digs the ground. Every tool in hand, the arms and the arrows (`farm/tools.ts`) are voxel-engine models: painted into 1 cm cells, merged by `fromCells` and meshed by `faces`, then posed each frame by the swing (break swings a pick, place pushes the block out, the bow draws its string back) and drawn over the world. Arrows are `farm/arrows.ts`; the sword's cut is `World.slash`; gathering is `World.gather`. With a tool out, the nearest trees or crop patches get their insides worked out between swings (`World.warmNear`), so the first blow on one doesn't stall. Each part of the farm is authored at a detail that is a whole number of cells: trees at 20 cm, everything else at the grid size. `?floor=0.2` starts at a given grid, `?view=orbit` opens in the overview, and `?yaw=&pitch=&dist=&tx=&tz=` set its camera. The bar at the bottom shows chunks, triangles drawn (and how many a full-detail world would be, and how many are in view), how far the detail rings reach, the farm's size, build time and frame rate.

**Detail by distance** (`farm/lod.ts`). Every 25 ft (7.62 m) out from the player the world is drawn with voxels 25% bigger, compounding: full detail within 7.6 m, then 12.5 cm, 15.6 cm, 19.5 cm, 24.4 cm cubes and so on (on the 10 cm grid; the rings scale with the grid). Thin stuff (wheat, grass, flowers, vines, straw) becomes coarse voxels that thin out with distance; bigger shapes (trunks, crowns, the house, melons) keep their triangles with their corners snapped to the ring's grid; small things like fence segments stay as they are. Only drawing changes: walking, aiming, breaking and water always use the full-detail grid, so a hit far away cuts at full detail and the chunk is drawn coarse again. `?lod=0` turns the rings off to compare.

**Farm size.** The **Farm** button (or `?farm=1.5`, `2`, `3`) rebuilds a bigger farm: 72 m (the original), 112 m, 144 m or 216 m across. The land added round the original is 24 m plots, each a fenced wheat or watermelon field, meadow or forest, the same every time. Smooth things' cells (to walk into and aim at) are only voxelized for chunks near the player or when something first needs them (`World.ensure`, `World.warmCells`), so a big farm loads in seconds.

## Working on it

```sh
cd voxel-engine
npm install        # esbuild only
npm run build      # farm/*.ts + engine -> index.html (commit it; GitHub Pages serves it), and the library -> dist/ (commit it too)
npm run package    # build, then zip the folder (engine, dist, examples, farm demo, docs) into voxel-engine-<version>.zip
npm run stats      # chunks, boxes, triangles, memory and build ms at each grid size, plus the cost of one edit
npm run example    # the engine's smoke test
```

The farm test imports `voxelcore.ts` directly, so `npm run build` after any engine change keeps the app in step. Compare `npm run stats` before and after an optimisation. Known performance issues to work through are in [PERFORMANCE.md](PERFORMANCE.md).

| File | What it is |
| --- | --- |
| `voxelcore.ts` | The engine. Start here |
| `index.ts` | The library entry: everything `voxelcore.ts` and `shellcore.ts` export |
| `dist/` | The library, built (generated by `npm run build`): ES module, script-tag bundle, types |
| `API.md` | Reference for using the engine in another project |
| `ASSET_RULES.md` | How every asset is built (scale, grid, palette, buildings, vehicles, trees, crops, tools, breaking, LOD), written to recreate things the same way in another game |
| `PERFORMANCE_GUIDE.md` | How the big map loads and draws fast (chunks, face merging, culling, occlusion, detail rings, stalks and wind, lazy loading), with measured numbers, written to do the same in another game |
| `skills/` | Claude skills (engine core, nature and water, assets and tools) that teach how everything here is made |
| `examples/hello.html` | Smallest working page: a box-voxel tower and a smooth tree to click and break |
| `shellcore.ts` | Smooth look, voxel breaking (ported from the reference v1.60): `shellOf`, `Breakable` (`blow`/`blowIn`, `collapse`, `surface` with cut caps), `Chunks` (flying pieces: `drop` falls as a lump that breaks on the ground, `throwPieces` flings them) |
| `example.ts` | Smoke test and usage walk-through |
| `reference-siege-party-voxel.ts` | How it was wired into Siege Party (v1.60: smooth look, voxel-piece breaking, falling trees, phone limits; see the updates at the end). Read it for ideas, don't import it (its imports point into the game) |
| `farm/farm-scene.ts` | Describes the farm: each kind of thing is a triangle list (parts: solid or not, walk-through or not, detail, largest grid it shows on) plus where its copies stand; the ground is a height and colour function. Also lists the colours that sway in the wind |
| `farm/viewer.ts` | WebGL2 app: sky pass, one mesh per chunk with view culling, flat normals from screen derivatives, soft sun shadows (map redrawn only when the world changes), voxel AO, haze, water, wind sway in the vertex shader, ghost preview, controls |
| `farm/world.ts` | The one voxel world: builds the chunks, grid ray picking, snap-and-stretch regions, break and place (carve, add a box, re-mesh), edit replay |
| `farm/water.ts` | Water as a cellular fluid on the world grid: each open cell holds 0 to 1 of water. Only cells next to a change are stepped (falls down, then spreads to lower side cells; every few steps a moving pool surface is made flat at once, since side flow alone evens out slowly). Dig next to the pond and it runs in and levels out; a block set in water pushes it up. Water is never lost. Meshed as tops, sides and falling curtains for the water shader |
| `farm/player.ts` | First-person walker: collision, gravity, jump, step-up |
| `farm/stats.ts` | Prints world stats at each grid size |
| `index.html` | The built app (generated) |

---


Voxels that are **boxes, not fixed cubes**. A long pole or plank is one voxel; a roof course is one flat voxel.
Every box edge sits on a whole-cube boundary, so any box can still be cut into cubes.

Files
- `voxelcore.ts` — the engine. Standalone, zero dependencies, plain TypeScript. **Start here.**
- `example.ts` — runnable smoke test and usage walk-through.
- `reference-siege-party-voxel.ts` — how it was wired into the Siege Party game (hp→blows, hurt-only meshes, watching a sim). Game-specific; read for ideas, don't import.

## How the engine works
1. `voxelize(tris, u)` — triangle list (6 floats/vertex: x,y,z,r,g,b) → sampled into cubes of size `u` → each cube takes its majority colour (colours snap to `steps` shades, default 7, so shades merge) → greedy-merged into long boxes (x, then z, then y). `solid:true` fills columns (walls, rocks). `origin`/`dims` fix the grid so variants line up.
2. `faces(model, boxes, out, placement)` — meshes **only faces open to the outside air** (flood-fill, so sealed hollows and joins between boxes cost nothing), merged into the fewest rectangles. Output: 7 floats/vertex (x,y,z,r,g,b,a), triangle list.
3. `carve(boxes, x0..z1)` / `blow(model, boxes, seed, k, hash)` — cut a block out in place. Boxes it touches split at its edges (a plank becomes two planks); the removed boxes are returned. `blow` is deterministic per (seed, k): same hit → same hole on every client.
4. `Debris` — flying/bouncing/fading box pieces. `throwBoxes(model, removed, placement)`, `step(dt)`, `mesh()`.

## Pattern for a game (what worked)
- Intact things: voxelize once per model variant, mesh once, draw as shared/instanced geometry.
- Hurt things only: keep a per-object `boxes` copy; apply `blow` once per N% of hp lost (blow count = floor(lostFraction / 0.03)); re-run `faces` and draw that object's own mesh instead of the shared one. Cap re-meshes per frame (~4).
- Destroyed: `throwBoxes` the remaining boxes with a piece cap (`want`).
- Keep it view-only: derive damage from hp so saves/networking/AI never change.

## Tuning (cost vs look)
- Cube size `u`: ~0.05 of a building tile for buildings, 0.12 for blobby trees (big win), 0.06 small props.
- `steps` (colour shades): fewer = longer boxes = fewer triangles.
- Measured in Siege Party: fixed cubes ≈ 695k tris for the test scene; boxes ≈ 189k; smooth meshes ≈ 72k. Trees (blobby foliage) are the worst case.

## Vertex format notes
Input from other formats: expand indexed meshes to a flat triangle list and use per-triangle colour in all three vertices' r,g,b (the first vertex's colour is used). Output y is up; yaw rotates about Y.

## Known limits / ideas
- No collapse of floating chunks after a carve.
- Shadow-pass proxy meshes and distance LOD (smooth far, voxel near) not done.
- Memory: grid arrays are per-model (nx·ny·nz); keep `u` coarse for big objects.

## Update: one engine for everything (see the reference file)
`reference-siege-party-voxel.ts` now drives every breakable: a generic `Thing` (model + remaining boxes + blow count) with a per-kind table `KINDS` (hp share per blow, cut size, max blows):
- buildings: 3% per blow, big cuts; drawn from their own boxes once hurt
- trees/rocks/bushes: 10–12% (one gathered load) per blow, small cuts low on the trunk; the rest falls in chunks when used up
- boats/rams: 6% per blow; re-placed each frame from the cached local faces (`emitPlaced`)
- people/riders: animated, so they stay smooth and shed chunks per blow, then fall as big box chunks
- debris that lands hard splits in two across its long side (up to 2 generations)
The `all:true` voxelize option cuts animated parts too, for things that only break.

## Update 2: smooth look, voxel logic (the current game approach — see the reference file)
`reference-siege-party-voxel.ts` was rewritten: whole things draw as the ORIGINAL smooth models (identical look, shared instances). Each thing also has a `Shell`: the surface triangles clipped into a grid of big cubes (`Piece`s that keep the real clean surface, so a roof slope stays one slope). `blow()` splits the big pieces near a hit into halves (8 children, triangles clipped to each), repeatedly down to a smallest size, and knocks the smallest pieces at the centre off; pieces near it end up medium, far ones stay big. Knocked-off pieces fly as rigid triangle chunks (`Bit`), and chunks that land hard split in two along their long axis (`breakBit`). Hurt things are drawn from their pieces; the shared smooth instance is hidden. `voxelcore.ts` (the box-voxel engine) is the earlier, cube-look approach and is kept for blocky styles. The functions `clipPoly`, `clipToBox`, `split`, `shellOf`, `blow`, `breakBit` are the reusable parts; the watchers (buildings/nodes/units) are game-specific.

Cut faces: `solidOf` (inside/outside grid by flood fill) and `capsOf` close each cut with flat coloured faces where the thing's stuff meets a knocked-off smallest piece.

## Update 3: trees fall, harvest, collapse, and phone performance (reference file v1.60)
- Trees: cut down at 50% of their wood, they tip away from the nearest unit (`tipOver`), burst on landing, lie there shrinking while workers harvest them (`felled`/`Fall`), then fade. Pieces no longer connected to the ground fall (`collapse`).
- Only what the player sees is broken: `update(sim, player, now, reach)` takes the visible tile rectangle. Hurt things outside it (plus a small margin) draw as the plain smooth model; flying chunks, falling trees and moving boats outside it are not drawn. Hurt things draw from pieces nearest the screen centre first, up to `HURT_TRIS` (90k triangles); the rest draw whole. The rectangle is re-checked when the view moves.
- Phone limits: `MAX_BITS` 1500, `MAX_TRIS` 30000, and a per-frame throw budget (360 pieces) shared fairly between the things hit that frame (`perBlow` in `hurtTo`), so the first thing hit cannot use it all.
- Building debris lasts `RUBBLE` = 12 seconds; eviction drops the pieces with the least life left first.
- Measured (headless software GL, a stress scene, not a real GPU): hurt 50% 491k -> 228k triangles; crumble all 534k -> 276k.

## Smooth shells in this engine (`shellcore.ts`)
The reusable part of Update 2 and 3 is now a standalone module, game-agnostic, in the same vertex format as `voxelcore` (7 floats: x, y, z, r, g, b, a).
1. `shellOf(tris, smin)`: a triangle list in voxelize's 6-float format becomes a `Shell`, which is the surface cut into cubes 8x the smallest piece. Call `prepare(shell)` after building, so the first hit doesn't stall while the inside is worked out.
2. `new Breakable(shell)`, one per copy. `blow(x, y, z, R)` knocks out a ball, and `blowIn(lo, hi, inside)` knocks out any shape (the farm passes its break box). Both return the smallest pieces knocked off. `collapse()` returns what is no longer joined to the ground. `surface()` is the smooth triangles while whole, otherwise the pieces plus the flat caps that close the cut. `holds(x, y, z)` tells whether a point is still there.
3. `Chunks` throws pieces and steps them. `drop(pieces, place, cluster, spin, extra)` lets them fall as one rigid lump, which breaks into parts about `cluster` across where its lowest point meets the ground; `extra` carries more surface, such as `Breakable.fallCaps` (the faces that close a fallen part). `throwPieces(pieces, place, want, speed, life, cubes)` sends them flying, and with `cubes` they fly as solid cubes of their colour. Chunks bounce, split on hard landings, sink in water and fade, and `mesh()` returns them to draw.
4. `place` and `toLocal` move between a thing's own space and the world.


## Sound and music (island game)

- `game/audio.ts`: one AudioContext for the page, started by the first tap (iPhone Safari needs that), suspended while
  the page is hidden. Music / sounds sliders and a mute switch live in the ☰ menu (`soundControls()`), saved in
  localStorage `cozy-island-audio-1`. `sfx("splash")` plays a one-shot by name; footsteps by ground with `step()`.
- `game/music.ts`: the soundtrack, composed in code: a 6/8 Venetian barcarolle (nylon guitar, mandolin tremolo,
  musette accordion, soft strings). Day theme in D major, softer night theme in A minor for night, rain, fog and
  storms. The music ducks under the fishing minigame. A page with its own soundtrack hands it over with `useMusic()`.
- `medieval/music.ts`: The Realm's own soundtrack, lo-fi medieval and also composed in code: five original pieces in the
  church modes (three by day, "Embers" at night, "Rain on the Thatch" in the rain and on every other night turn) for recorder,
  harp, lute, fiddles and a soft swung drum beat, through a worn-tape filter with a little hiss and crackle. Nothing is
  downloaded and nothing is made before the first tap; its samples are then worked out one at a time (one per 90 ms).
- `game/ambience.ts`: shore waves by how much sea is near, lapping when afloat, wind, rain, birds, gulls, crickets.
- Recordings are in `island/audio/` (all CC0, under 1 MB). Every file's source and licence is in
  `island/audio/CREDITS.md`; add a row there with any new file. Opened from disk (file://) the code-made sounds stand in.

## Emotes and chat (island game)

- `farm/emotes.ts` is the list of 16 emotes and their timing; the poses are `emotePose` in `farm/character.ts`. Arm emotes
  play while walking, sitting or at the helm; whole-body ones (dance, sit, bow) only while standing. To add one: a row in
  `EMOTES` and a case in `emotePose`. 😊 or H opens the tray; a controller's d-pad does four of them.
- `farm/social.ts` is the tray, the emoji and speech bubbles, and the chat (💬 or Y). Chat exists only while a friend is in
  the room (`Online.friends`); messages go through `farm/online.ts` (`say`), are always shown as plain text, and are not saved.

## Saving (island game)

- The game in play saves itself every few seconds, on every purchase and when the page is hidden: every
  localStorage key starting `cozy-` is part of it (the main save `cozy-island-1` with bag, coins, boats, deeds,
  clock, weather and now where you stand; each island's garden, kitchen, pots and boxes; the catch book; your look;
  the tour; which island; who plays together). A new module that saves under a `cozy-…` key is saved with it.
- `game/saves.ts`: ☰ ▸ 💾 Save & load. Three slots of your own, "The game before" (kept automatically when you start a
  new game or load another save, so a slip loses nothing), Save to a file / Load a file (carry a game to another
  device). Ctrl+S / Cmd+S saves to the quick slot (the one used last). Slots live under `wild-island-slot-*`, so
  Start a new game never wipes them. The sound settings (`cozy-island-audio-1`) belong to the device and are left
  out of slots. Laid out like Siege Party's saves (`siege-party/src/ui/save.ts`).

## Playing together: split screen (island game, tablets and computers)

- `farm/coop.ts` + `farm/pads.ts`. Up to four players at one screen, each with a controller. Built from Siege
  Party's shared-screen seats: the same seat colours (Blue, Red, Green, Gold), the same `bigScreen` test (every iPad
  counts, no phone does: phones never offer it), each seat in the next place round the screen. Controllers are read
  as in `engine/gamepad.js` (standard layout, same dead zone and menu moves), but each one on its own.
- On your own, the first controller plays for you (X / B the two action buttons, Y or RT the tool, LB / RB change
  tool, View the bag, Menu the menu, L3 run, R3 camera). Any other controller joins with A (or in ☰ ▸ 🎮 Play
  together). Players 2–4 walk, swim, ride the boat decks, and use a tool of their own (X / RT; LB / RB to change:
  pick, dig, water, plant, reap, haul pots) through `Game.helperTap`; View brings them back beside player 1. The
  purse, bag, boats and home are shared by the household.
- Touch (iPad): ☰ ▸ 🎮 Play together ▸ 👆 Add a player on touch. They get their own stick, look, use, jump, next-tool
  and home buttons inside their part of the screen; player 1's buttons stay inside player 1's part. Touch seats come
  straight back after a reload.
- Switch controllers: Pro Controller, a pair of Joy-Cons, or one Joy-Con held sideways (its stick walks and turns).
  A, B, X and Y work as printed (swappable per controller in Play together, a device setting in `voxel-pads-1`).
  Any face button joins, so every brand's "confirm" works.
- Each view draws the world once more: the views share one shadow map and the detail rings (measured from the
  middle of everyone), and occlusion queries are off while split. Seats, looks, tools and positions are kept in
  `cozy-coop-1` (in every save slot); after a reload each seat waits for the next controller pressed.
