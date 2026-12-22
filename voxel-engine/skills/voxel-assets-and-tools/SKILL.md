---
name: voxel-assets-and-tools
description: Author new assets for Christian's voxel engine the way the farm was built: real-part buildings (framed house), vehicles (pickup), props (fences, bales), 1 cm voxel tools and weapons (pick, axe, scythe, sword, bow, arrows), and the posed voxel player character.
---

# Voxel assets and tools

How each asset in the Wildgames voxel engine is made, so new buildings, vehicles, props, tools and weapons match. Long-term target is a **medieval game where every weapon, tool and object is made with this engine**.

Reference code in `ChristianHReed/Wildgames/voxel-engine/`: `farm/farm-scene.ts` (`Tris` builder, parts, palette `C`, fence, bale), `farm/structures.ts` (house, truck, `cullCovered`), `farm/tools.ts` (`Carver`, tool models, poses), `farm/arrows.ts`, `farm/character.ts` (player character), `farm/world.ts` (`chop`, `mow`, `slash`, `gather`, `cut`). `voxel-engine/ASSET_RULES.md` is the full rules list; keep it updated when a rule changes. Read the code before editing it.

Units metres, y up, hex sRGB colours. Companion skills: **voxel-engine-core** (grid, shells, breaking, LOD, look), **voxel-nature-and-water** (terrain, plants, wind, water), and **voxel-lowpoly-modeling** (the budget → parts → five views → gates procedure for any new model, with `npm run asset`).

## Authoring format

- An asset is a **triangle list**, 6 floats a vertex (x, y, z, r, g, b), one flat colour per triangle, built with `Tris`: `tri`, `quad`, `box(x0,y0,z0,x1,y1,z1,side,top)`, `obox(centre, axisA, axisB, normal, halfSizes)`, `cylinder(axis,…)`, `tube`, `prism`, `cone`, `ellipsoid`.
- **A quad stays one quad**, however big. Boxes are pulled in 1 mm (EPS) each side so they fill whole cells exactly.
- An asset is a list of **parts** (`Part`): `solid`, `soft`, `detail`, `maxFloor`, `smooth`, `stalks`, and for built things `vol` (piece list) and `hid` (hidden triangles). `shellOnly` / `cellsOnly` let a multi-part kind break as **one shell** (house walls + roof + porch).
- Placement: sits on y = 0; vehicles face **+x**, buildings' fronts face **+z**; centred on the origin. Placed with `{x, y, z, yaw, scale}`.
- Colours snap to 15 steps per channel when voxelized; pick palette colours that stay distinct, and **never reuse a wind-sway colour** (wheat, grass, flower, leaf colours) on something rigid.
- Smooth things carry a `kind` name; `cutsOf(kind)` maps kinds to `"tree"` or `"crop"` for tools, and `gatherName(kind)` to a resource.

## Built things: real parts, hollow where real ones are hollow

Every structure is assembled from **real-size real parts**, never filled. Each part also goes into `vol` as a `Stuff` piece `{ c, a, b, n, h, k, rgb }` (centre, three unit axes, half sizes; k 0 box, 1 cylinder round across a/b long along n, 2 ellipsoid; later pieces win overlaps). Breaking then opens rooms, stud bays and the cab instead of solid fill. Cut faces are drawn from the piece list at **⅓ of a cell (3.3 cm)** so each piece shows its own colour.

**Hidden pieces** (`cullCovered`): a face whose outside, sampled a few mm out at its middle and its three corners (pulled 2 mm in), lies inside another piece is flagged `hid`. Studs, joists, sheathing and backs of siding boards are not drawn while whole, only near a hole once broken. Bucket pieces in a 0.5 m grid to test quickly.

**Grid placement trick**: put framing so a **grid line runs through the main members** (the farmhouse's outer framing face is at x ±3.44, z ±2.44, so 10 cm lines at ±3.4 / ±2.4 cut the studs). Keep skins more than ⅓ cell off that line. One break then removes the skin and shows stud ends and open bays.

### The farmhouse (`builtHouse`)

Lumber actual sizes: 2-by thickness **3.8 cm**; depth 2x4 **8.9**, 2x6 **14**, 2x8 **18.4** cm; studs **40.6 cm on centre**; siding 1.5 cm, OSB 1.1 cm, drywall 1.3 cm. Build bottom to top:
1. Block foundation 20 cm wide (−0.2 to 0.1 m), sill plate.
2. 2x6 floor joists, plywood subfloor; floor top **0.3 m**.
3. Walls: 2x4 studs on a bottom plate (none across the doorway) under a doubled top plate; wall top **3.3 m**. Front/back walls full length, side walls between them.
4. Every opening: king studs, jack studs, header, sill, cripples. Windows sill 1.3 m, head 2.5 m, 1.0 m wide. Door 1.0 m wide to 2.5 m, **standing open** (swung in on hinges) so the player can walk in.
5. Outside: OSB, then lap siding in **20 cm rows** each with a lip at its foot, corner boards. Inside: drywall.
6. Window trim, sills, shutters on the siding face.
7. Drywall ceiling under 2x6 ceiling joists.
8. Roof: 2x8 rafters on a ridge board, foot on the outer corner of the top plate; **pitch 0.8**, eave overhang 45 cm, gable 30 cm; sheathing, shingle strips (each with a lip), ridge cap, fascia, rake boards.
9. Gables framed to the rafters, sheathed, siding cut to the slope, a small attic window each.
10. Chimney: four brick walls round a dark flue, from the ceiling joists through the roof.
11. Porch: piers, joists, decking, a step, posts and beam, railings with balusters, its own rafter roof (ledger at 2.83 m, slope 0.18).

Colours: siding `#efe4c4`/`#e2d4ad`, trim `#fbfaf4`, stone `#8a8680`, roof `#8e2f25`/`#7a271f` alternating strips, brick `#a0442e`, dark brick `#5c2a1e`, glass `#2c4a6b`, shutter `#2f5e3a`, door `#6e4428`; lumber `#d9b98c`/`#cfae7f`, OSB `#bf9a5e`, drywall `#dcdad2`, plywood `#c4a272`, floor `#9a6a40`, concrete `#8f8c86`, flue `#2a2422`.

For medieval buildings, apply the same rule as the Mediterranean kit below: real timber framing, stone courses, terracotta tile roofs, hollow rooms, a grid line through the main members.

### The Mediterranean kit (`island/med-kit.ts`, `island/harbour.ts`)

- **Walls**: lime plaster 2 cm, rubble stone 37 cm, plaster 2 cm. The stone is laid in **25 cm courses** of blocks 0.35–0.75 m long in four shades (`#b8ab94 #a49883 #c7bca6 #968a76`), staggered, cut round openings; it and the plaster's backs are `hide` (seen when broken). Outer faces at **±(k + 0.255) m**: on the 10 cm grid the lines run through the stone and both skins stay more than ⅓ cell off them. Place buildings on whole 10 cm, turned by quarter turns.
- Plaster colours: white `#f1ede2`, ochre `#dcae6a`, pink `#e3aa95`, yellow `#ecd086`, rose `#d79a72`; inside `#ece6d8`; a stone plinth `#958e81` to 0.45 m. A few random patches where the plaster has fallen off show the stone.
- **Openings**: a dressed stone lintel (`#d9d0bc`, 15 cm past each side, 20 cm tall, 1 cm proud), a stone sill on windows, plastered reveals, a white frame set 14–20 cm in, glass `#2b4458` with a mullion and transom; **louvred shutters** opened flat against the wall (each half the opening wide, louvres every 13 cm in a darker shade); doors 1.0 × 2.2 m stand open inward; balcony doors get a stone slab on two corbels and an iron railing (`#2b2a29`, balusters every 12 cm). Geranium pots on sills.
- **Floors**: ground floor = screed under 33 cm terracotta tiles (`#b9623e`/`#aa5838` checker) at 0.2 m; storeys **2.9 m**; upper floors = chestnut beams 14 × 19 cm every 0.6 m, boards, tiles, cut round the stair. **Stair**: 12 stone steps of 0.24 m rise (under the walker's 0.36 m step) along the back wall, the floor open above it from the fifth step up.
- **Roofs**: gable at pitch **0.33** (church 0.4): wall plates, rafters 8 × 14 cm every 0.6 m on a ridge beam, 2.5 cm boards, then **barrel tiles (coppi)**: channel rows every 0.3 m (`#8d4027`), cover rows between them of single 0.42 m tiles in four terracottas (`#c4633a #b0522f #d27749 #a2492b`), alternately 1.2 cm thicker so each tile's foot shows, a ridge of cover tiles; eaves 0.35 m, gables 0.25 m. Gable walls are stepped courses under one smooth plaster triangle. Or **flat**: beams, boards, screed and stone tiles behind a 0.75 m parapet with a dressed coping, a water tank.
- **Church** (facade on a gable end, +x in its own frame), **bell tower** (bare stone, quoins, belfry arches, a bronze bell, a tile pyramid), **fountain** (round basin of 18 stones, filled with cellular water by the scene's `pools`), **windmill** (round whitewashed tower of ring courses, a cap of boards, six canvas sails), **pier** (piles, bearers, joists, boards with gaps, bollards), **fishing boat** (four strakes a side painted antifouling/white/colour, keel, stem and stern posts, ribs, gunwale, thwarts, oars, a net), **barrel** (bellied staves, hoops; kept for scenes without the game), **stone bench**. On the islands every crate and barrel is a carryable game box (`game/storage.ts`): a scene lists them in `Layout.boxes` (`spotsAt`, `spotsAround` with `CRATE_STACK` / `CARGO_CRATES`) and never adds a still one as a kind. Gather: buildings give Stone, boats and the pier Planks.

### The pickup (`builtTruck`)

Nose +x, wheels on y = 0. Ladder frame (two rails 5 × 14 cm at z ±0.42, five cross members); two axles on leaf springs, rear differential, driveshaft; engine block, valve cover, air cleaner, gearbox, radiator. Wheels radius **0.42**, 30 cm tyre, rim, brake drum, hub cap; axles at x **+1.75 / −1.55**, track ±0.8. Body of **2 cm panels** at ±0.95: hood, fenders cut round arches (arch = wheel + 8 cm), nose, grille, lights, bumper. Cab x −0.25 to 1.25, belt line 1.3, roof 1.9: floor, firewall, back wall round the window, doors, pillars, glass, dash, steering column and wheel (driver left), bench seat. Bed: floor, front, tailgate, sides round the arches, wheel wells, rail caps, tail lights, bumper. Cargo is its own small built thing (a slatted crate). Colours: body `#c0392b`/`#8f2a20`, chrome `#c9cdd1`, tyre `#1d1d1f`, hub `#8c9196`, glass `#9cc3d9`, headlight `#fff3c4`, tail `#e8221a`, chassis `#2b2b2e`, engine `#4a4e54`, seat `#5b4433`, dash `#2f3134`.

Fittings (`farm/fittings.ts`): the Mason collects `fit` as it builds. A ground-floor `door` opening adds a `DoorSpec` (hinge at the foot of the leaf on its inside face, the way it runs shut, the way it swings open into the room) instead of a fixed leaf; `m.lamp()` hangs a lamp in each room with the room's inner box as its light box; `m.lantern()` puts a wall lantern by each front door lighting the street in front. Return `fit: m.fit` on the part. Window glass is `GLASS` (clear). `slipSheds({ rw, rb, span, bays, gate })` is one sector of a ring of covered ship sheds (water side rw, back wall rb: rw < rb for the ring round a basin, rw > rb for the ring round an island; place copies round the middle, origin on the arc), `causeway(len)` a stone bridge on piers, `harbourChain(len, sag)` a sagging chain of links, `cargo(seed)` sacks and amphorae (its crates, `CARGO_CRATES`, are game boxes); `medWarehouse` (med-kit.ts) a quay warehouse with hinged loading doors and a hoist; `lowWall`, `outcrop` for the cliff path; `boatDry(at)` gives a floating boat's dry triangles for `Scene.dry`. Boats at the water line rock on a swell in the vertex shader (alpha 77 = smooth 40 + bob 37, set from the kind name `boat*`).

Vehicles you ride (`farm/bike.ts`): parts built once in their own space (frame, front assembly about the steering pivot, a wheel about its axle, the cranks), put together each frame (wheel turn = distance / radius, steering, cranks); riding is the walker's own physics with a velocity (`Player.update(dt, inp, vel)`), so kerbs up to 36 cm, walls and deep water stop it like they stop walking.

## Props

- **Fence segment**: 2 m along +x; posts 12 cm square at both ends (−0.1 to 1.1 m, `#9c7046` with `#6d4c30` top); two rails `#6d4c30` at 0.4 and 0.8 m, 12 cm tall. Gates are gaps in the middle of the side facing the farm. ≤400 triangles, so LOD draws it unchanged.
- **Round bale**: radius 0.6, length 1.2, lying along z. A core cylinder `#c49a35`, then **real straw stalks** (3-sided tubes, r 1.2 cm) laid round it in bands every 3.5 cm with a little wander, and coiled from the middle out on both ends. Four shades `#d9b54c #c49a35 #e6c766 #b88f37`, none a sway colour, so it does not move in the wind. Smooth, solid.
- New props follow the same pattern: real parts, one shell, palette colours, a gather resource.

## Tools and weapons: 1 cm voxel models

Every tool, the arms and the arrows are painted into **1 cm cells** with a `Carver` (`cell`, `box` = every cell whose middle is inside, `rod(a, b, r)` = round rod at least one cell thick), then merged by `fromCells` and meshed by `faces` (pad one air cell all round first). Built **once** per tool and cached; each frame the vertices are posed and placed in front of the eye (alpha 41 = smooth, no per-cell shade).

Tool colours (linear 0–1): wood 0.55,0.38,0.22; dark wood 0.40,0.27,0.15; grip 0.30,0.20,0.13; leather 0.36,0.22,0.13; steel 0.50,0.52,0.55; edge 0.84,0.86,0.88; brass 0.72,0.56,0.24; iron 0.33,0.34,0.36; skin 0.87,0.67,0.52; sleeve 0.32,0.38,0.52; feather 0.92,0.90,0.84 / red 0.72,0.18,0.14; string 0.90,0.87,0.78. The grip is at the tool origin; a fist box (6.5 × 7 × 5.5 cm, skin) closes round the handle.

- **Pick** (break tool): 3 cm haft −0.2 to 0.48 m; iron collar; a head curving down to bright points both ways (10 steps, `dy = −0.0011·i²`, narrowing, last 2 steps edge colour).
- **Axe**: 3.4 cm haft to 0.5 m; steel eye block, cheek tapering out to **0.12 m**, bright 5 cm edge.
- **Scythe**: 3.6 cm snath ~1.1 m long with a dark-wood hand grip partway; the **blade is a separate model** hanging level off the foot: 18 segments over 0.72 m curving back (`z = 0.03 + a²·0.16`), 10 → 3 cm wide, bright 1.2 cm edge. It only turns with the swing, never tilts.
- **Sword**: leather grip 19 cm, brass pommel, brass cross guard 22 cm wide; blade **70 cm** of 1 cm rows, 5.2 cm wide, 1 cm thick, **8 mm bright edges**, tapering to the point over its last 12 cm.
- **Bow**: leather grip 12 cm; two dark-wood limbs of 0.5 m (24 rod segments each), 2.8 cm thick tapering 40%, bowing away from the archer `z = 0.02 + 0.1q² − 0.3·max(0, q − 0.85)` so the tips flick forward. The string is two stretched rods from each tip to the nock, which moves back 0.42 m at full draw.
- **Arrow**: 72 cm, tip at the origin, shaft along −z; 1 cm wood shaft; stepped iron head (5 steps); two crossed fins 12 cm long, the cock feather red.
- **Forearm**: a voxel rod (sleeve 3 cm, wrist 2.2 cm skin) stretched from a fixed elbow (±0.34, −0.56, 0.22 in view space) to the grip.

**Poses**: a tool turns about its grip: `roll` about its handle, then `tilt` (top forward), then `turn` (swing left), plus an optional `cant`. Each swing is a 3-key curve: **rest → wound up (30%) → blow (45%, held 10%) → rest**, smoothstep eased; impact at 0.45. Durations: break **0.32 s**, place 0.26, axe **0.42**, scythe **0.5**, sword **0.36**, bow 0.3. Walking adds a small bob.
- Axe/pick: tilt 0.55 → −0.6 → 1.25; turn −0.1 → −0.05 → 0.3; grip (0.3, −0.27, 0.42).
- Sword: a level slash right to left, blade turned flat: tilt 0.6 → 1.1 → 1.45, turn −0.12 → −1.1 → 1.1, roll 0 → −1.3 → −1.5.
- Scythe: tilt about −1.3 (held low), turn 0.2 → −0.75 → 0.95.
- Bow: held left of centre, canted 0.45; the right hand draws the nock toward the cheek; the free hand comes in to catch gathered pieces.

## The player character (`farm/character.ts`)

A person is a set of low-poly parts on a skeleton, not a scene thing. Build it once, pose it every frame.

- **Look** (the islander): Breton-striped linen shirt (one 2 cm row `0.17,0.29,0.54` in three on `0.94,0.92,0.86`), red neckerchief knotted in the open collar, terracotta trousers `0.67,0.35,0.22` rolled to mid-calf (cuff `0.76,0.45,0.30`), leather belt with a brass buckle, sandals `0.45,0.28,0.15`, tanned skin `0.80,0.58,0.42`, dark hair, straw hat (brim r 20 cm drooping at the edge, crown with a blue band). A medieval character swaps the clothes, not the method.
- **Looks** (`farm/looks.ts`): every person, the player and every islander, is a `Look`: a body (man or woman, young or old) and, **for any body**, 10 skins, 23 hairstyles in 14 colours, 14 kinds of facial hair, brows, nose, lips, lashes, glasses, earrings, 15 hats, 13 tops, 8 bottoms, 6 kinds of shoe, neckwear and 18 dyes. `OUTFITS` are whole sets to start from. **No option belongs to one sex**: `sex` only picks the body (`bodyOf`). Looks are saved by place in these lists, so **add at the end, never in the middle** (`HAIR_ORDER` and `BEARD_ORDER` say how they are shown), and keep new `Look` fields optional so old saves still load (`tidy`).
- **Low-poly parts** (`farm/lowmesh.ts` kit, `farm/head.ts`, `farm/clothes.ts`): each part is lofted from rings, 8 sides on a limb and 14 to 18 round the head and body, about 5.4k triangles a person (limit 6.7k) in a few ms, cached by what it depends on. Stripes and hems are ring rows placed on the colour's edge. Eyes, bibs, necklines and dots are **decals** (`Low.stamp`): clipped to the facets and lifted 2 mm, 1.5 mm more per layer. A hat gives a limit that presses the hair flat under its band; long hair and beards lie further out over a coat. A skirt folds over the lap when its wearer sits (`seated`).
- **Check people**: `npm run people` builds every option, every hat on every hairstyle and every top under long hair and beards. `npm run asset -- people all --budget 6700` runs the gates; `npm run asset -- people <look>` draws one.
- **Skeleton** (own space: y up, facing −z, right hand +x, feet on y = 0): hips 0.95 → chest (waist 1.0) → head (neck 1.47); shoulders ±0.19 at 1.40, upper arm 0.29, forearm to the grip 0.285; hips ±0.09 at 0.90, thigh 0.42, shin to the sole 0.48. Eye height 1.6 = the walker's eye. Each part is modelled hanging from its joint; a joint turns by pitch/yaw/roll (R = Ry·Rx·Rz; + pitch swings a hanging limb forward).
- **Reaching**: arms and legs solve two-bone IK to a point (elbows out behind and below, knees forward; the hinge axis is the part's x so held tools keep their frame): oar handles, tiller, handlebars, pedals, a rod's grip, a stern to push.
- **Held things**: a tool's own model (grip at origin, handle +y, working side +z) sits in the fist with tool x/y/z = forearm −x/−z/−y, the model mirrored in x so it matches the first-person view. Carried at rest: axe, scythe, sword, bow; pick and block only while swinging. The fishing rod is the game's own: it is drawn from a stand-in eye placed so its grip lands in the right hand.
- **Actions**: stand (breathing), walk/run (stride 1.45/2.3 m a cycle, thigh ±0.42/0.72, knee bends on the swing, arms counter-swing, hips bob twice a cycle), air, swim (breaststroke, body pitched −1.2 with the head up; treading water when still), row (sitting facing the bow, pushing the oars the Mediterranean way: drive 55% with blades dipped, recovery lifted; the boat hides its stowed oars), helm (hand on the tiller, the other on the sheet), fish (cast: back 0.18 s, whip forward; reel), cook (stir with a spoon, turn the quern, tend the oven), push (leaning 0.42 rad onto the stern), ride. Tool swings play on the arms over the legs, on the tools' own 3-key curve. Each frame the pose eases toward its target (14/s, 40/s mid-swing), so actions blend.
- **Drawing**: write straight into one reused Float32Array (one matrix per part, ~0.3 ms a frame); alpha 41 (smooth). It is not in the sun's shadow map: draw a soft blended disc under the feet (alpha 40 + 0..0.42). In a boat it is placed in the boat's frame (`Boat.sitter`).
- **Third-person camera**: from the eye, back 3.6 m (4.8 in a boat) along the look and 0.45 m up, pulled in at once before a wall (raycast), eased back out, kept over the ground and the sea. Taps aim from the camera; reach is still measured from the eye.

## What each tool does

All of them act **where the finger or cursor is**, never screen centre. Tools that cut (axe, scythe, sword) **never dig the ground or placed blocks**: they go through `World.cut`/`breakThings` on smooth things only.

- **Break / place**: see the snap-and-stretch rules in voxel-engine-core. Tap = one cell placed or a ~30 cm cube broken.
- **Axe** (`World.chop`): trees only. Each blow cuts a notch **12 cm deeper** from the side you face (box 0.6 m wide, one cell tall); the **third blow** cuts 1.2 m clean through and the top **topples away from you** (spin the biggest new lump about the axis across your look).
- **Scythe** (`World.mow`): crops and flowers only. An arc **0.35–1.6 m** out, **±0.95 rad (~110°)** wide, a band a hand (7 cm) above the soil and ≥12 cm tall. Stubble stays; each cut stalk topples.
- **Sword** (`World.slash`): a blade-thin sheet (half thickness max(5 cm, 0.55 cell)) from 0.3 to **1.8 m**, ±1.22 rad (~140°) round the look direction, its normal the camera's up. Cuts anything smooth (trees, crops, fences, house, truck); what is cut off falls. Never below 5 cm over the ground.
- **Bow** (`farm/arrows.ts`): hold to draw (full in ~1 s), release to shoot. Arrows fly under gravity 9.8, march the tip a third of a cell at a time, **pass through soft things** (crops), and stop in solid cells (occupancy 1 or 3), driving in `clamp(speed·0.008, 0.03, 0.32)` m. If the holding cell is cut away the arrow drops and sticks where it lands. Keep at most **80** (drop the oldest stuck first); remove after 30 s or below −20 m.
- **Gather** (`World.gather`): cut pieces that come to rest within **3 m** (and 2.5 m vertically) after 0.6 s fly to the chest in a little arc and are counted. Trees → Wood, wheat → Wheat, meadow → Flowers, melons → Melons, bales → Straw, vehicles → Scrap, everything else → Planks. A stalk is worth 1; a lump `max(1, round(size·4))`.
- Holding a cutting tool warms the nearest tree or crop patch (`warmNear`) so the first blow doesn't stall. Every hit is logged as an edit (box, or slab/arc) so the world can be rebuilt at another grid size and replayed, and so the same hit makes the same hole on every client.

## Breaking behaviour every asset gets

- Breaks are grid-aligned regions; boxes split at the region's edges; cut faces are flat and take the colour of what was cut.
- Knocked-out stuff drops as **one lump**; whatever loses its hold falls **whole**, tipping with its own cut faces, and breaks into ~cluster-sized parts where it lands (up to two generations). Never a burst of cubes.
- Crops and other stalks: the part above the cut **topples and lies down**.

## Checklist for a new asset

1. Real-world size; y up; on y = 0; vehicles face +x, buildings +z.
2. Palette colours (or new ones that don't collide with sway colours unless it should sway).
3. Structures: real parts with a `vol` piece list and `cullCovered`, so they stay hollow and hide inner faces.
4. A grid line runs through its main members, not along a skin.
5. Plants that get cut: single stalks/vines with `stalks` metadata.
6. Parts flagged: solid or shell, soft or not, detail (20 cm for foliage), maxFloor.
7. Seeded randomness only; a few variants placed many times.
8. Breaks: falls whole, breaks on landing, gives a gather resource; tools/weapons: 1 cm Carver model, a 3-key swing, and a clear rule for what it may cut.
9. A sensible far form: snapped triangles, coarse voxels, or ≤400 triangles kept as is.
10. Fits the look: warm sun, soft shadows, natural colour variation; medieval or Mediterranean if it is a building.
