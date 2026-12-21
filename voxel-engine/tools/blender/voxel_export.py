"""
Export Blender meshes as the voxel engine's triangle list: one flat colour per triangle, metres, y up.

    python voxel_export.py model.blend model.json [--objects A B ...]     (with the `bpy` module: pip install bpy)
    blender -b model.blend --python voxel_export.py -- model.json          (with Blender itself)

Output: {"name", "tris": [x, y, z, r, g, b, ...] (6 floats a vertex, 3 vertices a triangle), "size": [x, y, z],
"palette": {"#hex": triangles}}. Load it in TypeScript with `blenderPart(json)` (farm/blender.ts) and check it with
`npm run asset -- file model.json`.

Axes: Blender is Z up with the front toward -Y. The engine is y up, and a building's front faces +z, so
(x, y, z)_engine = (x, z, -y)_blender. Things stand on y = 0: model them standing on Blender's ground (z = 0).
Colour per face, first found: a face colour attribute (Color Attribute, face domain), else the face's material base
colour (Principled BSDF "Base Color", or the material's viewport colour). Blender keeps colours linear; they are
written as sRGB, the way the engine's palettes are written (#hex / 255).
Modifiers are applied (the evaluated mesh), object transforms are baked in, every face is triangulated.
"""
import sys, json, math

import bpy, bmesh


def lin_to_srgb(c):
    c = max(0.0, min(1.0, c))
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def material_rgb(mat):
    if mat is None:
        return (0.8, 0.8, 0.8)
    if mat.use_nodes and mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                v = n.inputs["Base Color"].default_value
                return tuple(lin_to_srgb(v[i]) for i in range(3))
    v = mat.diffuse_color
    return tuple(lin_to_srgb(v[i]) for i in range(3))


def export(objects, name):
    dg = bpy.context.evaluated_depsgraph_get()
    out, palette = [], {}
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    for ob in objects:
        if ob.type != "MESH" or ob.hide_render:
            continue
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:])
        layer = None
        ca = me.color_attributes.active_color
        if ca is not None and ca.domain == "FACE":
            layer = bm.faces.layers.float_color.get(ca.name) or bm.faces.layers.color.get(ca.name)
        mats = [material_rgb(s.material) for s in ob.material_slots] or [(0.8, 0.8, 0.8)]
        M = ob.matrix_world
        for f in bm.faces:
            if layer is not None:
                v = f[layer]; rgb = tuple(lin_to_srgb(v[i]) for i in range(3))
            else:
                rgb = mats[min(f.material_index, len(mats) - 1)]
            for vert in f.verts:
                p = M @ vert.co
                q = (p.x, p.z, -p.y)
                for a in range(3):
                    lo[a] = min(lo[a], q[a]); hi[a] = max(hi[a], q[a])
                out += [round(q[0], 5), round(q[1], 5), round(q[2], 5), round(rgb[0], 4), round(rgb[1], 4), round(rgb[2], 4)]
            h = "#%02x%02x%02x" % tuple(round(c * 255) for c in rgb)
            palette[h] = palette.get(h, 0) + 1
        bm.free(); ev.to_mesh_clear()
    return {"name": name, "tris": out, "size": [round(hi[a] - lo[a], 3) for a in range(3)] if out else [0, 0, 0], "palette": palette}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    if argv and argv[0].endswith(".blend"):
        bpy.ops.wm.open_mainfile(filepath=argv.pop(0))
    if not argv:
        sys.exit("usage: voxel_export.py [model.blend] out.json [--objects A B ...]")
    path = argv.pop(0)
    names = argv[argv.index("--objects") + 1:] if "--objects" in argv else None
    obs = [bpy.data.objects[n] for n in names] if names else [o for o in bpy.context.scene.objects if o.type == "MESH"]
    data = export(obs, path.rsplit("/", 1)[-1].rsplit(".", 1)[0])
    with open(path, "w") as fh:
        json.dump(data, fh)
    print(f"{data['name']}: {len(data['tris']) // 18} triangles, {data['size']} m, {len(data['palette'])} colours -> {path}")


if __name__ == "__main__":
    main()
