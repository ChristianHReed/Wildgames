# Claude skills for this voxel engine

Skills that capture how the engine and everything in it is made, so Claude (or anyone) can build new things the same way in this repo or in another game.

| Skill | What it covers |
| --- | --- |
| [voxel-engine-core](voxel-engine-core/SKILL.md) | One world grid, 4 m chunks, greedy boxes, per-plane face merging, hidden-face and seam culling, carving, smooth shells that break like voxels, falling pieces, detail rings, the lighting look, performance rules. Full GLSL in [references/shaders.md](voxel-engine-core/references/shaders.md) |
| [voxel-nature-and-water](voxel-nature-and-water/SKILL.md) | Terrain and ground colour, spruce / oak / birch, single-stalk wheat, meadow grass and flowers, melon vines, cutting stalks, wind sway, flowing cellular water and its shader |
| [voxel-assets-and-tools](voxel-assets-and-tools/SKILL.md) | Authoring format, real-part buildings (the framed farmhouse), the pickup, fences and bales, 1 cm voxel tools and weapons (pick, axe, scythe, sword, bow, arrows), swings, what each tool cuts, gathering |
| [voxel-lowpoly-modeling](voxel-lowpoly-modeling/SKILL.md) | Making a new model: brief → budget → 4–12 primitive parts → recipe → five views → gates, with `npm run asset` (triangles, size, z-fighting, wind colours, colours that merge). Budgets measured from what ships. Adapted from blender-LPM-skill (MIT) |
| [blender-for-voxel-assets](blender-for-voxel-assets/SKILL.md) | Using Blender headless (`pip install bpy`) or on a desktop: `tools/blender/lowpoly.py` parts, `voxel_export.py` into the engine's triangle format, `blenderPart()`, and which Blender practices carry over. Adapted from EL4CTEO/blender-skills (MIT) |
| [voxel-game-design](voxel-game-design/SKILL.md) | The cozy loop's ladder, hunger and the day clock, `npm run recipes`, juice tiers and haptics, camera, island layout from the player's real measurements, seeded generation, phone frame rate, browser playtests. Adapted from awesome-gamedev-agent-skills (Apache-2.0) |

To use one in Claude Code, copy its folder into `.claude/skills/` (project) or `~/.claude/skills/` (personal). The code in this folder stays the source of truth; update the skills with `ASSET_RULES.md` and `PERFORMANCE_GUIDE.md` when a rule changes.

The three adapted skills keep their sources' licences and credits in a `NOTICE.md` in each folder (and the Apache-2.0 `LICENSE` for voxel-game-design).
