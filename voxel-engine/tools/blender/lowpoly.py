"""
Low-poly parts in Blender for the voxel engine: build a model from a few primitives with one flat colour each, then
export it with voxel_export.py. The method (budget, part list, facet counts, no coplanar faces, five views) is in
skills/voxel-lowpoly-modeling; the primitives match the engine's own `Tris` builder so a model can move either way.

    import sys; sys.path.insert(0, "tools/blender"); import lowpoly as lp
    lp.reset()
    P = lp.Palette({"stone": "#a49883", "wood": "#6e4428", "iron": "#2b2a29"})
    parts = [lp.prism("rim", 10, 0.75, 0.25, P["stone"], at=(0, 0, 0.6)), ...]
    lp.finish("well", parts, budget=900)          # joins, sets the base on z = 0, checks the budget
    lp.save("well.blend")

Blender units are metres, Z up, the front faces -Y (the exporter turns that into the engine's y up, front +z).
Colours are written as sRGB hex, like the engine's palettes.
"""
import math
import bpy, bmesh


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


class Palette(dict):
    """name -> "#hex": one material a colour (its viewport and base colour), looked up by name"""

    def __init__(self, cols):
        super().__init__()
        for name, h in cols.items():
            rgb = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
            m = bpy.data.materials.new(name)
            lin = [_srgb_to_lin(c) for c in rgb] + [1.0]
            m.diffuse_color = lin
            m.use_nodes = True
            m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin
            self[name] = m


def _object(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    return ob


def box(name, size, mat, at=(0, 0, 0), taper=1.0):
    """a block size (x, y, z) standing on `at` (its base middle); taper < 1 narrows the top"""
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2]
    x, y, z = at
    v = [(x - sx, y - sy, z), (x + sx, y - sy, z), (x + sx, y + sy, z), (x - sx, y + sy, z)]
    v += [(x + (px - x) * taper, y + (py - y) * taper, z + sz) for px, py, _ in v]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return _object(name, v, f, mat)


def prism(name, sides, r, h, mat, at=(0, 0, 0), r_top=None, spin=0.0):
    """an n-sided column (ring, post, rivet) of radius r, height h, standing on `at`"""
    r_top = r if r_top is None else r_top
    x, y, z = at
    v = []
    for k in range(sides):
        a = spin + 2 * math.pi * k / sides
        v.append((x + r * math.cos(a), y + r * math.sin(a), z))
    for k in range(sides):
        a = spin + 2 * math.pi * k / sides
        v.append((x + r_top * math.cos(a), y + r_top * math.sin(a), z + h))
    f = [tuple(range(sides - 1, -1, -1)), tuple(range(sides, 2 * sides))]
    f += [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)]
    return _object(name, v, f, mat)


def lathe(name, profile, segments, mat, at=(0, 0, 0)):
    """a turned shape (pot, dome, pommel) from a (radius, z) profile, bottom to top"""
    x, y, z = at
    v, f = [], []
    for r, h in profile:
        for k in range(segments):
            a = 2 * math.pi * k / segments
            v.append((x + r * math.cos(a), y + r * math.sin(a), z + h))
    for i in range(len(profile) - 1):
        for k in range(segments):
            a, b = i * segments + k, i * segments + (k + 1) % segments
            f.append((a, b, b + segments, a + segments))
    if profile[0][0] > 0:
        f.append(tuple(range(segments - 1, -1, -1)))
    if profile[-1][0] > 0:
        n = (len(profile) - 1) * segments
        f.append(tuple(range(n, n + segments)))
    ob = _object(name, v, f, mat)
    bpy.context.view_layer.objects.active = ob
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # (closed poles)
    bm.to_mesh(ob.data); bm.free()
    return ob


def sweep(name, outline, depth, mat, at=(0, 0, 0)):
    """an outline in (x, z), front facing, extruded `depth` along y and centred on `at` (blade, plank, gable)"""
    x, y, z = at
    n = len(outline)
    v = [(x + px, y - depth / 2, z + pz) for px, pz in outline] + [(x + px, y + depth / 2, z + pz) for px, pz in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    f += [(k, n + k, n + (k + 1) % n, (k + 1) % n) for k in range(n)]
    return _object(name, v, f, mat)


def mirror_x(ob, name=None):
    """a copy mirrored across x = 0 (symmetry by mirroring, never by modelling twice)"""
    c = ob.copy(); c.data = ob.data.copy(); c.name = name or ob.name + "_R"
    bpy.context.scene.collection.objects.link(c)
    for vtx in c.data.vertices:
        vtx.co.x = -vtx.co.x
    c.data.flip_normals()
    return c


def finish(name, parts, budget=None):
    """join the parts into one object, put its base on z = 0 and report triangles against the budget"""
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    zmin = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z -= zmin
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    dims = [round(d, 3) for d in ob.dimensions]
    ok = budget is None or tris <= budget
    print(f"{name}: {tris} triangles{f' / {budget}' if budget else ''}, {dims} m (x, y, z){'' if ok else '  OVER BUDGET'}")
    return ob


def save(path):
    bpy.ops.wm.save_as_mainfile(filepath=path)
