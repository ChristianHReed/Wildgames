---
name: blender-for-voxel-assets
description: Use when a model for Christian's voxel engine is made or checked in Blender, headless (pip bpy) or on his desktop. Covers running Blender from scripts, building low-poly parts with tools/blender/lowpoly.py, exporting with voxel_export.py, and which Blender techniques carry over.
---

# Blender for the voxel engine

Blender is an **authoring aid** here, never a runtime dependency. The game's models stay flat-coloured triangle lists that the engine voxelizes, draws smooth and breaks. Blender earns its place for three jobs:
- **Shapes that are slow to type:** lathed pots, swept outlines, curved hulls, organic blobs.
- **Blocking out against a reference image or photo.**
- **Letting Christian shape something by hand** on his computer.

Everything goes back into the engine through one exporter and one checker. This skill condenses the Blender practices of *blender-skills* (see `NOTICE.md`), keeping what fits this engine.

Companions: **voxel-lowpoly-modeling** (the procedure: budget, parts, five views, gates) and **voxel-assets-and-tools** (formats, built things).

## Running Blender

- **Headless, no install:** `python3 -m venv /tmp/bpyenv && /tmp/bpyenv/bin/pip install bpy==5.3.1` (about 400 MB; it needs a matching Python, 3.13 for 5.3). Then `/tmp/bpyenv/bin/python script.py`. This works in a cloud session, and `import bpy` is the whole of Blender.
- **On a desktop:** `blender -b model.blend --python tools/blender/voxel_export.py -- out.json`. Runner arguments go before `--` and script arguments after it.
- **One job per process.** Start from factory settings (`lowpoly.reset()` = `read_factory_settings(use_empty=True)`) so runs repeat exactly. Save a working copy, and read what the script prints before taking the next step.
- **A live scene with unsaved edits** is only visible to a background process once it is saved. Never reset someone's open scene to get a clean one.

## Build parts (tools/blender/lowpoly.py)

```python
import sys; sys.path.insert(0, "tools/blender"); import lowpoly as lp, voxel_export
lp.reset()
P = lp.Palette({"stone": "#a49883", "stone_dark": "#7d7262", "wood": "#7a5232"})  # sRGB hex, like the engine's palettes
parts = [lp.prism("shaft", 10, 0.78, 0.7, P["stone"]),
         lp.prism("rim", 10, 0.84, 0.12, P["stone_dark"], at=(0, 0, 0.7)),
         lp.box("post", (0.14, 0.14, 1.9), P["wood"], at=(-0.64, 0, 0))]
parts.append(lp.mirror_x(parts[2], "post_r"))
well = lp.finish("well", parts, budget=900)      # joins, base on z = 0, prints triangles against the budget
```

| Call | Makes |
| --- | --- |
| `box(name, (x, y, z), mat, at, taper)` | a block standing on `at`, with an optional top taper |
| `prism(name, sides, r, h, mat, at, r_top, spin)` | an n-sided column, ring, post or rivet |
| `lathe(name, [(r, z), …], segments, mat, at)` | a turned shape (pot, bucket, dome) |
| `sweep(name, [(x, z), …], depth, mat, at)` | an outline extruded along y (blade, plank, roof slope, gable) |
| `mirror_x(ob)` | the mirrored copy (symmetry by mirroring) |
| `finish(name, parts, budget)` / `save(path)` | join and report / save the .blend |

The worked example is `tools/blender/examples/well.py`. It writes `.blend` and `.json`, and passes the gates at 248 triangles.

Blender is **Z up, with the front toward −Y**. The exporter maps that to the engine's y up and front +z: `(x, y, z)_engine = (x, z, −y)_blender`. Model standing on Blender's ground (z = 0), centred on x = 0.

## Export and check

```bash
/tmp/bpyenv/bin/python tools/blender/voxel_export.py model.blend _work/blender/model.json [--objects A B]
npm run asset -- file _work/blender/model.json --budget 900      # five views + gates (voxel-lowpoly-modeling)
```

- The exporter applies modifiers (it uses the evaluated mesh), bakes object transforms in, and triangulates every face.
- Colour comes from a face-domain colour attribute, or else from the face's material Base Color (or its viewport colour). Blender stores colour as linear; the exporter writes sRGB.
- In the game, a JSON model becomes a smooth part with `blenderPart(json)` from `farm/blender.ts`. esbuild bundles JSON imports.

## What carries over from Blender practice, and what does not

| Blender practice | Here |
| --- | --- |
| Hard-surface: dominant shapes from front, side and three-quarter, one known dimension, contact points before panels | Yes. That is step 1 of every model. Use the five-view sheet. |
| Booleans, bevels, weighted normals, subdivision | No. Flat colour per face. A bevel is one chamfer quad at most, and only where it reads at 3 m. |
| PBR textures, baking, UVs, normal maps | No. One colour per face. Detail is geometry. |
| Asset QA: z-fighting, floating parts, inside-out islands, degenerate faces, unapplied scale | Yes, through `npm run asset`. It flags z-fighting, floating, degenerate faces and colours that merge. Apply scale before export: the exporter bakes transforms, but negative scale flips winding, which the engine draws two-sided anyway. |
| Game optimization: find the limiting resource first; draw calls; budgets by platform | Yes. On phones the island is pixel-bound (PERFORMANCE.md "Phones"), so a model's triangles cost build and break time more than frame rate. No LOD meshes: the engine makes its own detail rings (farm/lod.ts). |
| Stylized NPR: two tone bands, cool shadow tint, rim light, outlines | Already in the engine's cozy shader (`#ifdef COZY`: toon wrap, lavender shade, rim). Choose colours for it rather than lighting in Blender. Outlines are not drawn. |
| Environment kits: one pivot convention and grid; flat contact faces; test two modules side by side | Yes. Kit pieces sit on whole 10 cm (or 20 cm), turn by quarter turns, and put a grid line through the main members (voxel-assets-and-tools). Terrain and scatter stay in the scene code (`heightAt`, kinds' `at` lists), not in Blender. |
| Character rigging, shape keys, retargeting, mocap | No. The character is procedural: rigid parts posed in code with IK (farm/character.ts, docs/ANIMATION.md). A Blender character is only a shape reference for its parts. |
| Render, lookdev, turntables | Only to judge a model. The engine's own five views or a game screenshot are the truth. |

## Do not

- Ship a .blend, an FBX or a glTF in the game. Only the exported JSON or a TS recipe goes in.
- Decimate a sculpt or a generated mesh and call it done. Rebuild it from primitives (voxel-lowpoly-modeling).
- Trust a Blender viewport. Check with `npm run asset` and then in the game.
