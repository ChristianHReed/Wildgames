# Asset rules

How every asset in this voxel engine is made, written so another game (or an AI building one) can make new things that look and behave the same way. The rules are engine-agnostic: they give sizes, colours, build order and behaviour, not code. Where a rule comes from this repo, the file is named so you can check it.

Units are **metres**, **y is up**, colours are **sRGB hex**. "Cell" means one cube of the world grid.

---

## 1. The ten core rules

1. **One kind of voxel.** The ground, buildings, trees, vehicles, crops and every block the player places are the same thing: boxes of whole cells on **one world grid**. Never have a separate "world voxel" and "player voxel" type.
2. **The cell is the minimum piece size.** Nothing can be thinner than one cell. Supported cell sizes are **10 cm (default), 20 cm and 40 cm**. Changing it rebuilds the world and replays the player's edits.
3. **Boxes, not fixed cubes.** A plank, pole or wall course is one long box. Merge cells greedily into the biggest boxes you can (x, then z, then y). Split a box only where something cuts it ("stretch blocks": big merged blocks, small pieces only where broken).
4. **Smooth look, voxel logic.** Everything authored (house, trees, crops, truck, fences, bales) is drawn as its smooth triangle model while whole. Its cells exist on the grid for walking into, aiming and cutting. A break cuts the smooth surface with the grid-aligned region and closes the cut with flat faces. Only the ground and placed blocks are drawn as plain cubes.
5. **Built, not filled.** Structures (buildings, vehicles) are assembled from real-size real parts (studs, joists, panels, axles). Rooms, cabs and wall bays stay hollow when broken open.
6. **Single stalks.** Wheat, grass and flowers are individual stalks, never solid blobs or cards. Cut stalks topple whole and lie down; they never shatter.
7. **Fall whole, break on landing.** A broken-off part falls as one rigid lump (with its cut faces) and breaks apart where it hits the ground. Things never burst into a cloud of cubes.
8. **Everything is made with the engine.** Tools, weapons, arms and arrows are voxel models too (1 cm cells). Long-term target: a medieval game where every weapon, tool and object is built this way.
9. **Deterministic.** Every random choice comes from a seeded RNG or world-space noise, so the same scene and the same hit give the same result on every machine.
10. **Author once, place many.** A kind of thing is authored once and stood in many places (position, yaw, uniform scale). Variety comes from a few seeded variants, yaw and scale 0.85 to 1.2.

---

## 2. Authoring format

- An asset is a **triangle list**: 6 floats per vertex (x, y, z, r, g, b), one flat colour per triangle. Indexed meshes are expanded; the first vertex's colour is used.
- Meshed output is 7 floats per vertex (x, y, z, r, g, b, a). Alpha is a free channel the renderer uses for flags (wind, smooth, detail ring).
- A quad stays one quad however big it is. Never pre-tile big faces.
- Boxes are pulled in by 1 mm on every side, so a box from 0 to 0.3 m fills exactly 3 cells of 10 cm.
- Colours snap to **15 shades per channel** when voxelized, so near-equal colours merge into one box but greens and golds stay distinct.
- An asset is a list of **parts**. Each part says:
  - `solid`: fill the inside (trunks, melons, walls) or keep it a shell.
  - `soft`: the player walks through it but can still cut it (crops, flowers, grass).
  - `detail`: the cell size it is voxelized at, a whole number of world cells (trees at **20 cm**, everything else at the grid size).
  - `maxFloor`: leave it out on coarser grids where it would only be noise (grass and flowers exist only on the 10 cm grid).
  - `stalks`: the list of single stalks (base point, top point, triangle range) for crops.
  - `vol` (built things only): the list of real pieces (box, cylinder or ellipsoid with centre, axes, half-sizes, colour) that the thing is made of.
- A kind made of several parts (house walls + roof + porch, birch bark + leaves) breaks as **one** shell, so the roof stays held up by the walls.
- Primitives used to author everything: box, oriented box, quad, cylinder, tapered tube (any direction), thin 3-sided prism (stalks, vines), cone (with optional ragged radius), ellipsoid (colour picked per facet by latitude/longitude).

---

## 3. Palette

Use these exact colours. Anything that sways in the wind is recognised **by exact colour**, so do not reuse a sway colour on something rigid (see §9).

| Group | Colours |
| --- | --- |
| Grass ground | `#6aa84f` `#5b9a43` `#7bb85a` (picked by low-frequency noise) |
| Field soil | `#6b4a2f` soil, `#553a24` furrow (alternating 30 cm rows) |
| Track / yard | `#a4895f` path, `#9a9384` gravel |
| Pond | `#cdb57d` sand, `#b39a63` dark sand, `#8f8a7c` pebble |
| House | `#efe4c4` siding, `#e2d4ad` siding B, `#fbfaf4` trim/sash, `#8a8680` stone, `#8e2f25` / `#7a271f` roof, `#a0442e` brick, `#5c2a1e` dark brick, `#2c4a6b` glass, `#2f5e3a` shutter, `#6e4428` door |
| Building materials | `#d9b98c` / `#cfae7f` lumber, `#bf9a5e` OSB, `#dcdad2` drywall, `#c4a272` plywood, `#9a6a40` floor, `#8f8c86` concrete, `#2a2422` flue |
| Wood (props) | `#9c7046` wood, `#6d4c30` dark wood, `#6b4a2e` trunk |
| Truck | `#c0392b` body, `#8f2a20` dark body, `#c9cdd1` chrome, `#1d1d1f` tyre, `#8c9196` hub, `#9cc3d9` cab glass, `#fff3c4` headlight, `#e8221a` tail light, `#2b2b2e` chassis, `#4a4e54` engine, `#5b4433` seat, `#2f3134` dash, `#3b3b3e` drum, `#3a3d40` radiator, `#6d6a66` exhaust |
| Spruce | `#22472c` `#2b5634` `#1b3a25` tiers, `#3b6a3a` tip |
| Oak | `#4f8f3a` `#3f7a30` `#6aa646` `#5c9c3c` |
| Birch | `#ece8dc` bark, `#bdb9ad` grey bark, `#2b2b2b` marks, leaves `#97bf4e` `#b4c85a` `#78a944` and `#d6b847` gold (10%) |
| Wheat | `#b9a04a` stalk, `#8e8a3e` low stalk, ears `#e3bb4f` `#d3a53a` `#efd27c` `#c99a36`, unripe `#b8b35a` |
| Meadow | grass tufts `#5fa03c` `#4c8c33` `#7ab44d` `#93c25c`; flowers daisy `#f5f2e6`, buttercup `#f3cd30`, poppy `#d9412c`, clover `#a46fd2`, cornflower `#5b7ddb`, pink `#e98bb6`; eyes `#f0b51e` / `#3d2c1c` |
| Melons | `#3f7d2b` vine, `#4e9a34` / `#3b7f28` leaf, `#285a1c` / `#77a84d` stripes, `#f2d43a` flower |
| Straw | `#d9b54c` hay, `#c49a35` hay end, `#e6c766` / `#b88f37` straw |
| Tools (linear RGB 0–1) | wood 0.55,0.38,0.22; dark wood 0.40,0.27,0.15; grip 0.30,0.20,0.13; leather 0.36,0.22,0.13; steel 0.50,0.52,0.55; edge 0.84,0.86,0.88; brass 0.72,0.56,0.24; iron 0.33,0.34,0.36; skin 0.87,0.67,0.52; sleeve 0.32,0.38,0.52; feather 0.92,0.90,0.84 / red 0.72,0.18,0.14; string 0.90,0.87,0.78 |

---

## 4. Terrain and ground

- The ground is a **height and colour function** written straight into the grid, not a model.
- Height steps are **20 cm**. Open yard and fields are flat at y = 0.
- Forest ground rises gently: value noise (scale 0.18/m) times 2.4 steps, ramped in over 4 m from the forest edge.
- Ground colour: grass from noise, fields as alternating 30 cm soil/furrow rows, a 1.9 m wide dirt track, a gravel pad where vehicles park, sand within 0.6 m of water.
- Planned next (not built yet): hills, rock outcrops and snowy mountains on the horizon.

## 5. Water

- Water is a **cellular fluid on the world grid**: each open cell holds 0 to 1 of water. Water is never created or lost.
- Each step: water falls into an open cell below, then spreads sideways to open cells holding less (needs a difference of at least 0.005). Films thinner than 0.04 do not spread across a floor.
- Every 4 steps a moving pool's surface is levelled at once. Cap work at 6000 cells per step, spread across frames.
- Only cells near a change are stepped; water at rest costs nothing. Breaking next to water wakes it; placing a block in water pushes it up.
- No pressure (water does not climb a U-bend) and no swimming yet.
- Ponds: a shelving bed 1, 2 then 3 steps deep (20/40/60 cm) toward the middle, sand and pebble bed, water line at y = −0.06.
- Look: clear turquoise body (linear `0.004, 0.19, 0.17`), Fresnel sky reflection, a sharp sun glint, ripples, the bed visible through it, white foam on falling water.

## 6. Buildings (rules from the farmhouse, `farm/structures.ts`)

Build every building the way a real one is built, at real lumber sizes. The finest grid (10 cm) is bigger than a stud, so a break works in whole cells, but cut faces are drawn from the piece list at a third of a cell (3.3 cm) so each piece shows in its own colour.

**Lumber (actual sizes):** 2-by thickness 3.8 cm; 2x4 depth 8.9 cm; 2x6 14 cm; 2x8 18.4 cm. Studs **40.6 cm (16 in) on centre**. Siding 1.5 cm, sheathing (OSB) 1.1 cm, drywall 1.3 cm.

**Build order, bottom to top:**
1. Block/stone foundation (20 cm wide, from −0.2 to 0.1 m), sill plate.
2. 2x6 floor joists, plywood subfloor; floor top at **0.3 m**.
3. Walls: 2x4 studs on a bottom plate (none across a doorway) under a doubled top plate. Wall top **3.3 m**. Front and back walls run full length; side walls fit between them.
4. Every opening gets king studs, jack studs, a header, a sill and cripples. Windows: sill 1.3 m, head 2.5 m, 1.0 m wide. Door: 1.0 m wide, to 2.5 m.
5. Outside the studs: OSB sheathing, then lap siding in **20 cm rows**, each with a lip at its foot. Corner boards. Inside: drywall.
6. Window trim, sills and shutters on the face of the siding. The door stands open (swung in on its hinges) so the player can walk in.
7. Drywall ceiling under 2x6 ceiling joists.
8. Roof: 2x8 rafters on a ridge board, bottom edge resting on the outside corner of the top plate. **Pitch 0.8** (rise per run), eave overhang 45 cm, gable overhang 30 cm. Sheathing, shingles in strips (each with a lip), ridge cap, fascia and rake boards.
9. Gable ends framed up to the rafters, sheathed and sided cut to the slope, a small attic window each.
10. Chimney: four brick walls round a dark flue, from the ceiling joists up through the roof.
11. Porch: piers, joists, decking, a step, posts and beam, railings with balusters, its own rafter roof.

**Placement on the grid:** put the framing so a grid line runs **through the studs** (the farmhouse's outer framing face is at x ±3.44, z ±2.44, so the 10 cm lines at ±3.4 / ±2.4 cut the studs). Keep sheathing and drywall more than a third of a cell from that line. One break then takes off the skin and shows the stud ends and open bays.

**Hidden pieces:** a face whose outside is inside another piece (stud faces, joists, backs of siding boards) is not drawn while the building is whole. It is drawn only near a hole once broken.

**Visual direction for new buildings:** Mediterranean stone and terracotta (the kit is `island/med-kit.ts`: walls of plaster 2 cm, stone courses 37 cm, plaster 2 cm with outer faces at ±(k + 0.255) m so grid lines run through the stone; louvred shutters, dressed lintels and sills, tile floors on chestnut beams, a 12-step stone stair, barrel-tile or flat terrace roofs; see the voxel-assets-and-tools skill) and, for the medieval game, the same build-it-real rule applied to timber framing, stone courses and tile roofs.

- Doors open and close: never bake a door leaf into the building. Declare it as a fitting (`Part.fit.doors`: hinge, shut direction, open direction, size, colour); it is solid on the grid while shut.
- Every room gets a lamp (`Part.fit.lights`: a point and the room's inner box); front doors get a wall lantern lighting the street. Lamp glass uses the `LAMP` colour (glows); window glass uses `GLASS` (drawn clear). Never use either colour for anything else.
- Anything that gives off its own light paints it with a glow colour (`fittings.ts glow(rgb)`: +2 on every channel, always lit, for flames and embers; `glow(rgb, true)`: +4, lit only at night, for lantern glass and running lights; by day it shows as the plain colour). The shader takes the mark off and draws the colour as light. Street lamps (`lampPost`, glass `LAMP_NIGHT`) carry a `night: true` light that lights the street round them at dusk. A light may name its colour (`LightSpec.rgb`, linear); without one it is the lamps' honey.
- Boats carry their running lights where the rules of the road put them (game/boat.ts `nav`): red to port (−z), green to starboard (+z), each screened inboard, a white sternlight, a white anchor light at the masthead when moored; a rowing boat a white lantern on a stern staff.

## 7. Vehicles (rules from the pickup)

Same rule as buildings: real parts, hollow where real ones are hollow.

- Ladder frame: two rails (5 cm wide, 14 cm tall, at ±0.42 m) with five cross members.
- Two axles on leaf springs, a differential on the rear, a driveshaft.
- Engine block, valve cover, air cleaner, gearbox, radiator.
- Wheels: radius **0.42 m**, 30 cm wide tyre, rim, brake drum, hub cap. Axles at x = +1.75 (front) and −1.55 (rear); track ±0.8 m.
- Body of 2 cm panels at ±0.95 m: hood, fenders cut round the wheel arches (arch radius = wheel + 8 cm), nose, grille, lights, bumper.
- Cab: floor, firewall, back wall round the rear window, doors, pillars, roof (cab from x −0.25 to 1.25, belt line 1.3 m, roof 1.9 m), glass, dash, steering column and wheel (driver on the left), bench seat.
- Bed: floor, front, tailgate, sides round the wheel arches, wheel wells, rail caps, tail lights, bumper. Cargo as its own small built things (a slatted crate). On the islands, crates, barrels and jars are never still scene kinds: they are carryable game boxes (`game/storage.ts`), set out through `Layout.boxes`.
- Nose points +x, wheels sit on y = 0, centred on the origin.

## 8. Trees

All trees: smooth models, foliage voxelized at **20 cm**, placed with random yaw, scale 0.85–1.2, sunk 5 cm into the ground. Forests use a minimum spacing of 2.3 m (dense) to 2.9 m, or a jittered 3 m grid with 15% left empty.

- **Spruce** (≈48% of trees): bare lower trunk (radius 17 cm, 1.6 m tall), then **8 ragged tiers** (cones whose radius varies 0.75–1.25 per branch) shrinking to a spike; total height ≈7.4 m × scale. Tiers pick from three dark greens; a lighter tip.
- **Oak** (≈22%): trunk radius 26 cm, 2.4 m, one side branch; a main crown ellipsoid (1.7 × 1.35 × 1.6 m at 3.2 m) plus 4 smaller lobes. Darker underneath, lighter on top.
- **Birch** (≈30%): **one to three thin white stems** (radius 10 cm tapering to 4 cm) that lean apart and wander as they grow (13–16 segments of ~42 cm, each turned a little, never flatter than ~40° from vertical). Black bark marks on ~45% of segments, grey bark on 25%. Side branches in the upper half end in **leaf clusters** (an ellipsoid plus two smaller ones below). Bark is cut at the world grid, leaves at 20 cm.
- A few hero trees placed by hand (a shade tree in the yard, birches by the water).

## 9. Crops and plants

Every stalk is its own object with a base and a top, so it can be cut and topple on its own.

- **Wheat:** 2 × 2 m patches, a 16 × 16 cell grid, one or two stalks per cell (**≈50 per m²**). Each stalk is a thin 3-sided prism stem (radius 9 → 7 mm) with an ear on top (a prism 15 → 7 mm, 13–19 cm long, capped): **13 triangles a stalk**. Height 0.78–1.1 m from world-space noise, an occasional short (1.5%) or tall (6%) one; lean 4–11 cm in a noise-driven direction. Ear colour from noise, with patches of unripe green. One row per patch left empty: **tramlines every 2 m**. Rows stay aligned (patches turn only by 180°).
- **Meadow:** 2 × 2 m patches on a 10 cm grid of spots. Grass is **tufts of 3–5 single blades** (each blade two crossed tapering strips, 4 triangles, 12–49 cm tall). Flowers are a stem (prism) with **five petals round an eye**, 20–48 cm tall, in drifts of one colour chosen by low-frequency noise. Only exists on the 10 cm grid.
- **Watermelons:** 2 × 2 m patches, **two plants each from one root**. Each root sends out 5–7 single vines that wander over the soil in 10 cm steps. Along each vine: lobed leaves (five lobes, middle longest) on short stalks, the odd yellow flower. Striped melons (8 stripes, ≈64 × 40 × 42 cm) lie beside some vines.
- **Round bale:** radius 0.6 m, length 1.2 m. A core, then real straw stalks laid round it in bands and coiled on both ends, four straw shades. Bales are rigid: their colours must **not** match any sway colour.
- **Fence:** 2 m segments, posts 12 cm square at each end, two rails at 0.4 and 0.8 m. Gates are gaps in the middle of the side facing the farm.

**Wind:** stalks bend from the ground up, leaves drift. The renderer marks sway in vertex alpha: `2 + h` for a stalk, `20 + h` for a leaf (h = height above ground, max 15 m). Collision, aiming and shadows use the still cells.

## 10. Tools, weapons and projectiles

- Painted into **1 cm cells**, merged into boxes and meshed with the same engine path as the world. Built once per tool, posed every frame by the swing about the grip.
- Pose axes: `tilt` tips the top forward, `turn` swings it left, `roll` turns it about the handle. The forearm is a voxel rod stretched from a fixed elbow to the grip; a fist closes round the handle.
- Swing times: break 0.32 s, place 0.26 s, axe 0.42 s, scythe 0.5 s, sword 0.36 s, bow 0.3 s. Each swing is rest → wound up → blow (held a moment) → rest.
- **Pick:** 3 cm haft, 70 cm; iron collar; a curved steel head tapering to bright edges at both points.
- **Axe:** 3.4 cm haft, 70 cm; steel head with a bright 5 cm edge.
- **Scythe:** 3.6 cm snath ~1.1 m with a hand grip; the blade is a separate model that hangs level off the foot.
- **Sword:** leather grip 19 cm, brass pommel, brass cross guard 22 cm wide; steel blade 70 cm long, 5.2 cm wide and 1 cm thick with 8 mm bright edges, tapering to the point over its last 12 cm.
- **Bow:** leather grip 12 cm; two dark-wood limbs 50 cm each, 2.8 cm thick tapering by 40%, bowing away from the archer and flicking forward at the tips; the string bends to the nock as it draws.
- **Arrow:** 72 cm; 1 cm wood shaft, a stepped iron head, two crossed feather fins 12 cm long with the cock feather red. Tip at the origin, shaft along −z.

**What each tool does:**
- **Break / place:** acts exactly where the finger or cursor is (never screen centre). A tap places one cell or breaks a ~30 cm cube. Hold, then look around to **snap and stretch** across a face in whole cells; depth sets how far out (rod = 1×1 face with depth 12, plate = wide face depth 1, cube = equal). A thin outline (white when breaking) previews it.
- **Axe:** only trees. Each blow cuts a notch 12 cm deeper from the side you face; the **third blow fells** it and it topples away from you.
- **Scythe:** only crops and flowers. An arc 1.6 m out and 110° wide, a hand above the soil. Stubble stays.
- **Sword:** a blade-thin sheet out to 1.8 m, 140° wide, across the swing. Cuts anything smooth (trees, crops, fences, buildings, vehicles); what is cut off falls. Never the ground or placed blocks.
- **Bow:** hold to draw (full in about 1 s), release to shoot. Arrows fly under gravity, pass through crops, drive into solid things by an amount that grows with speed and stay. If what holds an arrow is cut away, it drops and sticks where it lands. Keep at most 80.
- **Gather:** cut pieces that come to rest within 3 m fly to the player in a little arc and are counted: trees → Wood, wheat → Wheat, meadow → Flowers, melons → Melons, bales → Straw, vehicles → Scrap, everything else → Planks. A stalk is worth 1; a lump is worth more the bigger it is.
- Tools that cut (axe, scythe, sword) never dig the ground.

## 10b. The player character (`farm/character.ts`)

A person is a set of low-poly parts on a skeleton, not a scene thing. Build it once, pose it every frame.

- **Looks** (`farm/looks.ts`): every person, the player and every islander, is a `Look`: a body (man or woman, young or old) and, **for any body**, 10 skins, 23 hairstyles in 14 colours, 14 kinds of facial hair, brows, nose, lips, lashes, glasses, earrings, 15 hats, 13 tops, 8 bottoms, 6 kinds of shoe, neckwear and 18 dyes. `OUTFITS` are whole sets to start from. **No option belongs to one sex**: `sex` only picks the body (`bodyOf`). Looks are saved by place in these lists, so **add at the end, never in the middle** (`HAIR_ORDER` and `BEARD_ORDER` say how they are shown), and keep new `Look` fields optional so old saves still load (`tidy`).
- **Low-poly parts** (`farm/lowmesh.ts` kit, `farm/head.ts`, `farm/clothes.ts`): each part is lofted from rings, 8 sides on a limb and 14 to 18 round the head and body, about 5.4k triangles a person (limit 6.7k) in a few ms, cached by what it depends on. Stripes and hems are ring rows placed on the colour's edge. Eyes, bibs, necklines and dots are **decals** (`Low.stamp`): clipped to the facets and lifted 2 mm, 1.5 mm more per layer. A hat gives a limit that presses the hair flat under its band; long hair and beards lie further out over a coat. A skirt folds over the lap when its wearer sits (`seated`).
- **People are lit softly** (`farm/soft.ts`): each corner carries a smooth normal, packed in the fraction of its alpha, so the vertex size does not change. Edges sharper than 75° stay crisp. Decals are lit as the surface under them. Islanders are only lit this way within 40 m. The head is drawn at `HEAD` (1.38, `farm/style.ts`); anything worn on the head uses the same number.
- **Face shapes** (`FACES` in `looks.ts`, `SHAPES` in `head.ts`) change the head from the cheeks down only, so hats, hair and glasses fit all of them; beards follow `headAt`. A jaw with `cut` has a crisp edge that climbs to the ears.
- **The woman's body**: hips wider than the shoulders, drawn in at the waist (`cinch`, `tuck`), thighs full at the top and tapering to the knee (`thigh`). New clothes read the same `Body` numbers.
- **The neck shows**: the head joins the chest at `NECK` and the shoulders at `SHOULDER` (`farm/style.ts`). The neck belongs to the chest and runs up into the head. `Look.headUp` and `Look.headFwd` (cm, creator sliders) move the head, so read `Body.headY` and `Body.headZ`, not the constant. Collars, scarves and kerchiefs sit on the slope of the shoulders, below the chin.
- **Shape hair with light and dark, not ridges alone**: smooth normals hide shallow ridges, so paint them too (`comb`, `Low.wash`), and break up a straight hairline with a `fringe` of locks.
- **Check people**: `npm run people` builds every option, every hat on every hairstyle and every top under long hair and beards. `npm run asset -- people all --budget 6700` runs the gates; `npm run asset -- people <look>` draws one.
- **The creator** (`farm/creator.ts`) opens before the world on the first visit (`?creator=1` always, `?creator=0` never) and from ☰ 🧑 My character. Saved in localStorage `cozy-island-look-1`. Ten tabs of picture tiles, drawn from the live models one after another; the hat comes off in the Hair tab.

- **Look** (the islander): Breton-striped linen shirt (one 2 cm row `0.17,0.29,0.54` in three on `0.94,0.92,0.86`), red neckerchief knotted in the open collar, terracotta trousers `0.67,0.35,0.22` rolled to mid-calf (cuff `0.76,0.45,0.30`), leather belt with a brass buckle, sandals `0.45,0.28,0.15`, tanned skin `0.80,0.58,0.42`, dark hair, straw hat (brim r 20 cm drooping at the edge, crown with a blue band). A medieval character swaps the clothes, not the method.
- **Skeleton** (own space: y up, facing −z, right hand +x, feet on y = 0): hips 0.95 → chest (waist 1.0) → head (neck 1.47); shoulders ±0.19 at 1.40, upper arm 0.29, forearm to the grip 0.285; hips ±0.09 at 0.90, thigh 0.42, shin to the sole 0.48. Eye height 1.6 = the walker's eye. Each part is modelled hanging from its joint; a joint turns by pitch/yaw/roll (R = Ry·Rx·Rz; + pitch swings a hanging limb forward).
- **Reaching**: arms and legs solve two-bone IK to a point (elbows out behind and below, knees forward; the hinge axis is the part's x so held tools keep their frame): oar handles, tiller, handlebars, pedals, a rod's grip, a stern to push.
- **Held things**: a tool's own model (grip at origin, handle +y, working side +z) sits in the fist with tool x/y/z = forearm −x/−z/−y, the model mirrored in x so it matches the first-person view. Carried at rest: axe, scythe, sword, bow; pick and block only while swinging. The fishing rod is the game's own: it is drawn from a stand-in eye placed so its grip lands in the right hand.
- **Actions**: stand (breathing), walk/run (stride 1.45/2.3 m a cycle, thigh ±0.42/0.72, knee bends on the swing, arms counter-swing, hips bob twice a cycle), air, swim (breaststroke, body pitched −1.2 with the head up; treading water when still), row (sitting facing the bow, pushing the oars the Mediterranean way: drive 55% with blades dipped, recovery lifted; the boat hides its stowed oars), helm (hand on the tiller, the other on the sheet), fish (cast: back 0.18 s, whip forward; reel), cook (stir with a spoon, turn the quern, tend the oven), push (leaning 0.42 rad onto the stern), ride. Tool swings play on the arms over the legs, on the tools' own 3-key curve. Each frame the pose eases toward its target (14/s, 40/s mid-swing), so actions blend.
- **Drawing**: write straight into one reused Float32Array (one matrix per part, ~0.3 ms a frame); alpha 41 (smooth). It is not in the sun's shadow map: draw a soft blended disc under the feet (alpha 40 + 0..0.42). In a boat it is placed in the boat's frame (`Boat.sitter`).
- **Third-person camera**: from the eye, back 3.6 m (4.8 in a boat) along the look and 0.45 m up, pulled in at once before a wall (raycast), eased back out, kept over the ground and the sea. Taps aim from the camera; reach is still measured from the eye.

## 10c. Sea life and fishing rods (`game/catches.ts`)

Everything you can catch follows the 10 cm plan's **smooth look**: one triangle model per creature from real parts, at real size (the catch's length in cm), no cell-by-cell colour, a few hundred triangles (octopus and squid ~1.3k). Head at +x, middle at the origin, back up; cached per species and size. The same models are reused live in the sea (rays on the sand, tuna in their boils).

- **Fish** (`fishBody`): an ellipsoid body (poles on x) painted by (lat head→tail, lon back→belly): belly band, flank line in the species' mark colour, optional dark bars (mackerel) or a band over the head (bream). A tapered tail stalk, a forked tail (tuna and swordfish: a tall crescent, plus finlets), a dorsal fin (dorado and scorpionfish: one long fin down the back), an anal fin, two pectorals, eyes with a white ring. Proportions: plain 0.12 high / 0.07 wide of length, tall 0.2, long 0.05 with a bill, tuna 0.15 / 0.12. Swordfish: a 0.3-length bill.
- **Crab**: a shell wider than long, four two-piece legs a side, claws (arm, palm, finger and thumb), eyes on stalks. **Lobster**: carapace, rostrum, six tail shells to a five-blade fan, two crusher claws, four walking legs a side, long antennae.
- **Octopus**: mantle and head at +x, eight arms as chains of tapering tubes that curl at the tips (alternate segments in the pale underside colour). **Squid**: long mantle with arrow fins, eight short arms and two long tentacles with clubs. **Ray**: a flat fan of triangles (spotted back, pale belly), a thorny tail. **Moray**: a sinuous chain of tubes, a fin all down the back, open jaw.
- **Rods**: smooth tapered tubes in 9 bending segments over a grip, a fist, a reel (drum, foot, handle) and wraps with line guides on every other segment. Tiers differ in blank colour, segment length (16–20 cm), thickness, reel size and finish; the deep-sea rod has a gimbal butt.
- **Gameplay numbers**: depth of water under the bobber (`seaDepth`, which follows the viewer's shelf past the world's edge) and the rod's tier decide what bites; each species has a shallowest depth, an optional deepest (crabs), a pull 1–5 and a rarity. Rods: hand (2 m, cast 11 m, 3 slips), cane (4 m, 14 m), brass reel (12 m, 18 m, 4 slips), deep-sea (60 m, 24 m, 5 slips).

## 11. Breaking and destruction

- A break is a grid-aligned region. Boxes it touches split at its edges (a plank becomes two planks); the cut faces are flat and take the colour of what was cut.
- Smooth things: the shell is cut by the same region at the grid size; cuts are closed with flat cap faces worked out on a grid up to 3× finer than the cell, so thin trunks get clean ends.
- What is knocked out drops as **one lump**. Whatever is no longer connected to the ground falls **whole**, tipping over with its own cut faces, and breaks into parts about one cluster across where it hits the ground. Bigger bits can break again on a hard landing (up to two generations).
- Crops: each stalk the region crosses is cut there; the stub stays and the part above **topples on its foot and lies down**.
- Debris bounces, sinks in water and fades. Cut things lie ~15 s to be picked up. Building rubble lasts ~12 s.
- Phone budgets: at most ~1500 flying pieces, ~30k debris triangles, a per-frame throw budget shared fairly between everything hit that frame.
- Same hit, same hole on every client (seeded per thing and blow number).

## 12. Look (rendering)

Target: shader-style voxel renders. Warm sun, soft shadows, AO, big clouds, haze, clear turquoise water, organic trees, dense wheat, flower meadows, snowy mountains, Mediterranean stone/terracotta.

- All lighting in linear light, filmic tone curve at the end.
- Sun: warm white (linear `1.0, 0.86, 0.68` × 2.7), direction normalised from (0.55, 0.75, 0.38).
- Soft sun shadows: shadow map with 3×3 PCF, redrawn only when the world changes.
- Ambient: sky light from above (`0.30, 0.40, 0.55` → `0.45, 0.62, 0.95`) plus warm bounce from below (`0.32, 0.27, 0.18`), both occluded by a coarse 3D occupancy grid (≥20 cm a cell, updated on every edit).
- A slight per-cell shade variation so surfaces read as textured. Flat normals.
- Sky: gradient with sun glow and drifting noise clouds lit from the sun's side. Aerial haze with distance.
- Phones render at no more than 2× pixel density.

## 13. Level of detail and performance

- **Detail rings:** every **7.62 m (25 ft)** out from the player, voxels get **25% bigger**, compounding: cell = u × 1.25^ring (on a 10 cm grid: full detail, then 12.5, 15.6, 19.5, 24.4 cm…). The ring for a chunk is floor(distance to the chunk square / 7.62), with 1 m of slack so chunks don't flicker.
- Thin stuff (wheat, grass, flowers, vines, straw: average triangle under 0.004 m²) becomes coarse voxels that thin out with distance (a coarse cell stays only if its contents cover 15% of a face).
- Big shapes (trunks, crowns, buildings, vehicles) keep their triangles with corners snapped to the ring's grid (vertex clustering); never voxelize them at distance.
- Small things (≤400 triangles, e.g. a fence segment) are drawn as they are at every ring.
- All coarse grids share one world origin so neighbouring chunks line up.
- Only drawing changes: walking, aiming, breaking and water always use the full-detail grid.
- World in **4 m chunks**; mesh only faces open to air, merged into the fewest rectangles; no faces between chunks; back faces culled; draw front to back; occlusion queries.
- Work out a smooth thing's cells lazily, only near the player or when first needed.

## 14. Laying out a world

- The original farm is a 72 m square. Bigger worlds add **24 m plots** around it: 30% fenced wheat field, 10% fenced melon field, 20% meadow, 40% forest, chosen by a hash of the plot index (same every time). Fields are 18 m squares fenced 1 m outside.
- Keep yards, tracks, ponds and fields clear of trees and meadow.
- Reuse a handful of crop patches across many places rather than authoring new ones.

---

## Checklist for a new asset

1. Real-world size in metres; y up; sits on y = 0; faces +x (vehicles) or +z (buildings' front).
2. Colours from the palette above, or new ones that don't collide with sway colours unless it should sway.
3. Built from real parts if it is a structure, with a piece list so it stays hollow when broken.
4. Placed so a grid line cuts through its main members, not along a skin.
5. Single stalks / single vines if it is a plant that gets cut.
6. Parts flagged: solid or shell, soft or not, detail (20 cm for foliage), max grid size.
7. Seeded randomness only; a few variants placed many times.
8. Breaks: falls whole, breaks on landing, gives a gather resource.
9. Has a sensible far-distance form (snapped triangles or coarse voxels).
10. Fits the look: warm sun, soft shadows, natural colour variation, medieval/Mediterranean where it's a building.
11. Within its triangle budget, built from 4–12 primitive parts with no two parts coplanar (sink ≥ 2 mm or stand ≥ 2 mm proud), and checked from five sides: `npm run asset -- <scene> <kind> --budget N` (or `-- file model.json` for a Blender export) must PASS. Procedure and budgets: skills/voxel-lowpoly-modeling.
