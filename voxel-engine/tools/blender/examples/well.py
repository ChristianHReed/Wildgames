"""A worked recipe: a stone well with a timber frame, a roof and a bucket (900 triangle budget).

    python tools/blender/examples/well.py _work/blender/well     (writes well.blend and well.json)
    npm run asset -- file _work/blender/well.json --budget 900
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import lowpoly as lp
import voxel_export

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else (sys.argv[1] if len(sys.argv) > 1 else "_work/blender/well")
os.makedirs(os.path.dirname(out) or ".", exist_ok=True)

lp.reset()
# brief: well · 1.6 m across, 2.6 m tall · 900 tris · island Mediterranean kit colours
P = lp.Palette({"stone": "#a49883", "stone_dark": "#7d7262", "water": "#1d5a63", "wood": "#7a5232", "wood_dark": "#5a3a22",
                "tile": "#c4633a", "tile_dark": "#a2492b", "iron": "#2b2a29", "rope": "#c8b48a"})
parts = [
    lp.prism("shaft", 10, 0.78, 0.7, P["stone"]),                                   # the round wall: 10 sides
    lp.prism("rim", 10, 0.84, 0.12, P["stone_dark"], at=(0, 0, 0.7)),               # a coping 6 cm proud
    lp.prism("water", 10, 0.62, 0.02, P["water"], at=(0, 0, 0.55)),                 # (inside, below the rim)
    lp.box("post_l", (0.14, 0.14, 1.9), P["wood"], at=(-0.64, 0, 0.0)),                    # (inside the 10-gon wall: its flats are 0.74 m out)
    lp.box("beam", (1.6, 0.16, 0.16), P["wood_dark"], at=(0, 0, 1.9)),
    lp.prism("axle", 8, 0.05, 1.3, P["wood_dark"], at=(0, 0, 0)),                    # turned into place below
    lp.sweep("roof_l", [(0.0, 0), (0.95, 0), (0.95, 0.06), (0.0, 0.48)], 1.2, P["tile"], at=(0, 0, 2.06)),
    lp.lathe("bucket", [(0.0, 0.0), (0.13, 0.0), (0.16, 0.24), (0.0, 0.24)], 8, P["wood"], at=(0.0, -0.25, 1.05)),
    lp.prism("rope", 6, 0.012, 0.55, P["rope"], at=(0.0, -0.25, 1.29)),
]
parts.append(lp.mirror_x(parts[3], "post_r"))
parts.append(lp.mirror_x(parts[6], "roof_r"))
parts[-1].data.materials[0] = P["tile_dark"]                                       # (the far slope a shade darker)
ax = parts[5]; ax.rotation_euler = (0, 1.5708, 0); ax.location = (-0.65, -0.0, 1.62)
well = lp.finish("well", parts, budget=900)
lp.save(os.path.abspath(out + ".blend"))
data = voxel_export.export([well], "well")
import json
json.dump(data, open(out + ".json", "w"))
print(f"wrote {out}.blend and {out}.json ({len(data['tris']) // 18} triangles)")
