# Claude skills for this voxel engine

Three skills that capture how the engine and everything in it is made, so Claude (or anyone) can build new things the same way in this repo or in another game.

| Skill | What it covers |
| --- | --- |
| [voxel-engine-core](voxel-engine-core/SKILL.md) | One world grid, 4 m chunks, greedy boxes, per-plane face merging, hidden-face and seam culling, carving, smooth shells that break like voxels, falling pieces, detail rings, the lighting look, performance rules. Full GLSL in [references/shaders.md](voxel-engine-core/references/shaders.md) |
| [voxel-nature-and-water](voxel-nature-and-water/SKILL.md) | Terrain and ground colour, spruce / oak / birch, single-stalk wheat, meadow grass and flowers, melon vines, cutting stalks, wind sway, flowing cellular water and its shader |
| [voxel-assets-and-tools](voxel-assets-and-tools/SKILL.md) | Authoring format, real-part buildings (the framed farmhouse), the pickup, fences and bales, 1 cm voxel tools and weapons (pick, axe, scythe, sword, bow, arrows), swings, what each tool cuts, gathering |

To use one in Claude Code, copy its folder into `.claude/skills/` (project) or `~/.claude/skills/` (personal). The code in this folder stays the source of truth; update the skills with `ASSET_RULES.md` and `PERFORMANCE_GUIDE.md` when a rule changes.
