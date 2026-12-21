---
name: voxel-lowpoly-modeling
description: Use when making or reviewing a low-poly model (prop, building piece, boat, tool, furniture, creature) for Christian's voxel engine. Covers the budget, part list, recipe, five views and the gate report (npm run asset), in code with Tris or in Blender.
---

# Low-poly models for the voxel engine

Low poly is a discipline, not a decimate button. **Silhouette first. One flat colour per part. Every triangle earns its place. Numbers before opinions.** This is the procedure from the *Blender Low Poly Modelling Skill* (see `NOTICE.md`), rewritten for this engine. Here a model is a flat-coloured triangle list that the engine draws smooth and breaks like voxels.

Companion skills: **voxel-assets-and-tools** (the formats, real-part buildings, tools), **voxel-engine-core** (grid, shells, breaking), **blender-for-voxel-assets** (making the same parts in Blender).

## Procedure

1. **Brief → budget.** Write one line: *asset · real size in metres · triangle budget · palette · where it stands (scene, grid 10 or 20 cm)*. Take the budget from [references/budgets.md](references/budgets.md). The budgets there come from what the game already ships.
2. **Part list.** Split the object, top-down, into **4–12 primitive parts**. A well, for example, is shaft, rim, water, two posts, beam, axle, two roof slopes, bucket and rope. Give each part one palette colour. Note which parts are mirrored.
3. **Recipe.** Build each part at its final position with `Tris`: `box`, `obox`, `prism`, `cylinder`, `tube`, `cone`, `ellipsoid`, `quad`/`tri`. In Blender, use `tools/blender/lowpoly.py`: `box`, `prism`, `lathe`, `sweep`, `mirror_x`. Units are metres. The engine is y up, the model stands on y = 0, and a building's front faces +z (a vehicle's faces +x). A built thing (house, boat) also lists its pieces in `vol` and flags hidden faces (`hid`), as voxel-assets-and-tools explains.
4. **Look at it.** Run `npm run asset -- <scene> <kind> --budget N`, or `npm run asset -- file model.json --budget N` for a Blender export. It writes `_work/asset/<kind>.png` with front, right, back, top and three-quarter views, flat-lit, with a scale bar (1 m, or 10 cm for small things). Read the sheet:
   - **Silhouette:** from the front and the side.
   - **Proportion:** against the brief's metres.
   - **Readability:** do the colours separate the parts?
   - **Facets:** is a curve wasting triangles?

   Fix the recipe and run it again. Three rounds is normal. More than five means the part list was wrong, so go back to step 2. The side and top views catch what one flattering view hides. The worked example's first side view showed a post poking out through the flat of a 10-sided wall.
5. **Reference** (when there is a concept image or photo). Before any code, write the audit table:

   | Field | Example (a stone well) |
   | --- | --- |
   | Object and real size | well, 1.6 m across, 2.5 m tall |
   | Camera in the image | three-quarter from front-left, about 25° up |
   | Parts, top-down, with their primitive | roof (2 sweeps) · beam (box) · axle (prism 8) · posts (box, mirrored) · rope (prism 6) · bucket (lathe 8) · rim (prism 10) · shaft (prism 10) · water (prism 10) |
   | Proportions as ratios | roof is 1.2 × the shaft's width; posts 1.2 × the shaft's height |
   | Palette cells | stone, stone_dark, wood, wood_dark, tile, tile_dark, rope, water |
   | Symmetry | mirror across x |

   Proportions go in as ratios first, then into metres from the real size. Compare the front and side views against the reference. Fix the part that owns the biggest difference first, one cause per round, at most three rounds.
6. **Gates.** `npm run asset` prints PASS or FAIL and writes `<kind>.json`. A gate FAILs on:
   - **Budget:** more triangles than the budget.
   - **Z-fighting:** two differently coloured faces in the same plane, facing the same way and overlapping. Faces hidden while whole, faces under the ground and the underside it stands on are left out. Colours a shade apart only warn.

   It warns on:
   - **Wind:** a rigid thing painted in a colour the scene sways in the wind.
   - **Colour merge:** colours that become one after the 15-shade snap when voxelized.
   - **Degenerate triangles.**
   - **Floating:** a base that sits above y = 0.
7. **Deliver.** Commit the recipe (the TS builder, or the Blender recipe plus its JSON), and report triangles against the budget, the size, and any deliberate change from the reference. Add a PNG of the views to the project files when Christian should see it.

## Style rules

- **Flat colour per face. Curvature comes from the facet count.** 6 sides for rivets, rope and pegs; 8 for posts, hafts, handles, buckets and pots; 10–12 for wells, domes and barrels; 12–16 for hero wheels, towers and fountains. Never subdivide.
- **Silhouette over surface.** Spend triangles where the outline changes (tips, crests, rims, eaves). A flat region is one quad, however big. `Tris.quad` never tiles.
- **Detail is geometry.** Bands, hoops, lintels and shutters are parts, so they show in the palette and break as their own colour. There are no textures and no normal maps.
- **No coplanar faces between parts.** Sink a part at least 2 mm into its neighbour or stand it at least 2 mm proud. The kit's lintels stand 1 cm proud. Halves that meet (two roof slopes) meet edge to edge and do not overlap. The checker finds every coplanar overlap.
- **Real scale:** a door is 2.2 m, a bench seat 0.45 m, a barrel 0.73 m, a crate 0.5 m, a step at most 19 cm, a storey 2.9 m.
- **Readable at 3 m:** contrast between neighbouring parts (wood beside stone beside iron). Never put two near-equal mid-greys side by side. Pair each hue with a darker shade for undersides and recesses, which is cheap fake AO (`stone`/`stone_dark`, `tile`/`tile_dark`).
- **Mirror symmetric halves; never model them twice.**
- **Palette per kit:** share the kit's colours (island kit, farm `C`, chain `PR`, game `PK`). Never reuse a wind colour on a rigid thing. Keep colours more than one 15-shade step apart, or they merge into one box.
- **Grid sense:** on a 10 cm grid, a part thinner than a third of a cell vanishes when it breaks. Put a grid line through the main members of built things (voxel-assets-and-tools).
- **Cozy look:** chunky and slightly oversized parts read best under the cozy style (`farm/style.ts`). Saturate accents (shutters, flowers, trim), not big areas.

## Do not

- Decimate a dense mesh and call it low poly. Rebuild it from primitives.
- Accept a model from one view.
- Go over the budget "just a little". Drop a facet ring, merge two parts, or lose a rivet instead.
- Leave a gate FAIL unexplained. An existing building's z-fighting is a bug to list, not a reason to skip the gate on new work.
