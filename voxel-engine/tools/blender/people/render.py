"""Render figures: python render.py out.png name[,name...] [--views 25,90,180] [--w 480] [--h 860] [--samples 24] [--close] [--grey]"""
import sys, os, math, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector as V

ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("names"); ap.add_argument("--views", default="0,35,90,180"); ap.add_argument("--w", type=int, default=420); ap.add_argument("--h", type=int, default=900)
ap.add_argument("--samples", type=int, default=20); ap.add_argument("--close", action="store_true"); ap.add_argument("--grey", action="store_true"); ap.add_argument("--span", type=float, default=0); ap.add_argument("--bg", default="#e6ebec"); ap.add_argument("--blend"); ap.add_argument("--tilt", type=float, default=7); ap.add_argument("--flat", action="store_true", help="black outlines on white")
A = ap.parse_args()
import figures
from kit import placed

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = A.samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4
sc.view_settings.view_transform = "Standard"; sc.view_settings.exposure = -.25
lin = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
mat = bpy.data.materials.new("facets"); mat.use_nodes = True; b = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Roughness"].default_value = .82; b.inputs["Specular IOR Level"].default_value = .25
if A.flat:
    e = mat.node_tree.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (0, 0, 0, 1); mat.node_tree.links.new(e.outputs[0], next(n for n in mat.node_tree.nodes if n.type == "OUTPUT_MATERIAL").inputs[0])
elif A.grey: b.inputs["Base Color"].default_value = (.5, .5, .5, 1)
else:
    at = mat.node_tree.nodes.new("ShaderNodeVertexColor"); at.layer_name = "Col"; mat.node_tree.links.new(at.outputs["Color"], b.inputs["Base Color"])
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.86, .87, .90, 1); bg.inputs[1].default_value = .66
def sun(e, c, rot, ang):
    l = bpy.data.lights.new("s", "SUN"); l.energy = e; l.color = c; l.angle = math.radians(ang); o = bpy.data.objects.new("s", l); o.rotation_euler = [math.radians(r) for r in rot]; sc.collection.objects.link(o)
sun(3.0, (1, .96, .90), (52, 0, -30), 5)  # (plain daylight from above, and the open sky for the shade)
views = [float(v) for v in A.views.split(",")]; names = A.names.split(";") if ":" in A.names or ";" in A.names else A.names.split(","); 
gm = bpy.data.materials.new("ground"); gm.use_nodes = True; g = next(n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); h = A.bg; g.inputs["Base Color"].default_value = [lin(int(h[i:i + 2], 16) / 255) * .92 for i in (1, 3, 5)] + [1]; g.inputs["Roughness"].default_value = 1
figs = {n: figures.make(n) for n in names}
top = max(max(q.z for M in (f.matrices(),) for p, pts, _ in f.m.faces for q in placed(M, p, pts)) for f in figs.values())
sp = A.span or (1.25 if not A.close else .62); i = 0; cells = [(n, v) for n in names for v in views]
for n, v in cells:
    f = figs[n]
    if v == views[0]: me = f.build(); me.materials.append(mat); print(n, f.tris(), "triangles")
    o = bpy.data.objects.new(n, me); o.rotation_euler = (0, 0, math.radians(v)); o.location.x = i * sp; sc.collection.objects.link(o); i += 1
if A.blend: bpy.ops.wm.save_as_mainfile(filepath=A.blend)
W = len(cells) * sp; bpy.ops.mesh.primitive_plane_add(size=200); bpy.context.object.data.materials.append(gm)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 60, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(gm)
cam = bpy.data.cameras.new("c"); cam.type = "ORTHO"; co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
sc.render.resolution_x = A.w * len(cells); sc.render.resolution_y = A.h
tilt = A.tilt; vis = sp * A.h / A.w; cam.ortho_scale = max(W, vis) if W > vis else vis
zc = vis / 2 - .10 if not A.close else top - vis / 2 + .05
co.rotation_euler = (math.radians(90 - tilt), 0, 0); t = math.radians(tilt); co.location = (W / 2 - sp / 2, -20 * math.cos(t), zc + 20 * math.sin(t))
sc.render.filepath = os.path.abspath(A.out); sc.render.image_settings.file_format = "PNG"; sc.render.image_settings.compression = 15
bpy.ops.render.render(write_still=True)
