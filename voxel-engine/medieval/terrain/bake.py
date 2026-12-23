"""The realm's ground as the game loads it: the design's broad heights (design.py) with the relief that Terrain
Diffusion's detailed stage made for it (generate.py), cut to our own coast and scaled to the game's size, as World
Shard's islands are (src/worldgen/isles.rs), with the great lake laid in.

  python bake.py <map image> <dir with coast.npy, design.npy> <dir with part-*.npz> <out .bin> [preview.png]

realm.bin: "REALM1", then u16 width, height, forest width, forest height; then deflated: the ground, i16 (row by row,
each number less what its three neighbours above and to the left predict) in steps of 0.1 m, and the forest map, u8.
"""
import glob, struct, sys, zlib
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, ddir, gdir, out = sys.argv[1:5]
W, H = 2048, 1448
STEP, FW, FH = 0.1, 512, 362
UP = 0.044            # game metres to a real one: 90 m across is 4 m here
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
dist, E = np.load(f"{ddir}/coast.npy"), np.load(f"{ddir}/design.npy")
L = np.zeros((H, W), np.float32)
for f in glob.glob(f"{gdir}/part-*.npz"):
    z = np.load(f); r, c, e = int(z["r0"]), int(z["c0"]), z["elev"]; L[r:r + e.shape[0], c:c + e.shape[1]] = e
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# relief: what the model made, less its own broad heights; and how strong it is here, so that the plains roll and the ranges stand
rel = L - nd.gaussian_filter(L, 45)
amp = np.sqrt(nd.gaussian_filter(rel ** 2, 60)) + 12
rel = 3.4 * np.tanh(rel / amp / 3.4)
broad = E * UP
tall = nd.gaussian_filter(np.maximum(broad - 9, 0), 14)
h = np.minimum(broad, 9) * 0.94 + tall * 0.55 + rel * (1.5 + 0.30 * tall)
h = np.where(h > 6, h, 6 - 5 * (1 - np.exp((np.minimum(h, 6) - 6) / 5)))  # (valley floors level out)
# the shore: the land comes down to the sea over ~150 m on the plains, quicker under the ranges
ramp = sm(0, 1, dist / np.clip(170 - broad, 50, 170))
h = np.maximum(h, 2.2 + 0.4 * rel) * ramp + (1 - ramp) * 0.5
h = np.where(dist > 0, h, -np.minimum(11, 0.3 - dist * 0.085))

# the great lake, where the map has its long lake at the foot of the snow range: a crescent, and round it a bowl
LX, LZ = 1525, 836
u, v = (xx - LX) * 4, (yy - LZ) * 4
v2 = v - 0.00075 * u * u + 70  # (a crescent, its middle to the north)
rng = np.random.default_rng(5)
wob = sum(w * (lambda n: n / n.std())(nd.gaussian_filter(rng.standard_normal((H, W)), s)) for s, w in [(16, 0.8), (6, 0.55), (3, 0.2)])
d = (np.hypot(u / 480, v2 / 165) - 1) * 165 + wob * 14   # ~ metres outside the shore
near = sm(420, 40, d)
bowl = 2.0 + np.maximum(d, 0) * 0.030 + 0.9 * sm(0, 60, d) * (1 + 0.5 * rel)
h = np.where(h > bowl, h * (1 - near) + bowl * near, np.maximum(h, bowl * near + h * (1 - near)))
beach = sm(46, 0, d)
h = h * (1 - beach) + (0.15 + np.maximum(d, 0) * 0.055) * beach
h = np.where(d < 0, np.maximum(-10.5, 0.15 + d * 0.13), h)
# no ground inland dips under the water line but the lake's own bed
h = np.where((dist > 25) & (d > 25), np.maximum(h, 1.6), h)
h = np.clip(h, -11, 190)

# where the picture is dark green, woods
a = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
lum, green = a.mean(-1), a[..., 1] - np.maximum(a[..., 0], a[..., 2])
print("lum pct", np.percentile(lum, [5, 25, 50, 75, 95]), "green pct", np.percentile(green, [5, 25, 50, 75, 95]))
wood = sm(92, 62, nd.gaussian_filter(lum, 0.8)) * sm(-14, 0, nd.gaussian_filter(green, 1.0))
fo = np.asarray(Image.fromarray((wood * 255).astype("u1")).resize((FW, FH), Image.BILINEAR))

q = np.round(h / STEP).astype(np.int32)
p = np.pad(q, ((1, 0), (1, 0)))
res = (p[1:, 1:] - p[:-1, 1:] - p[1:, :-1] + p[:-1, :-1]).astype("<i2")
b = res.tobytes(); lo, hi = np.frombuffer(b, "u1")[0::2], np.frombuffer(b, "u1")[1::2]
body = zlib.compress(lo.tobytes() + hi.tobytes() + fo.tobytes(), 9)
open(out, "wb").write(b"REALM1" + struct.pack("<4H", W, H, FW, FH) + body)
print("heights", h.min(), h.max(), "bytes", len(body), "std lowland", h[(broad < 12) & (dist > 200)].std())
if len(sys.argv) > 5:
    gy, gx = np.gradient(h, 4.0); shade = np.clip(0.75 + (-gx * 0.6 - gy * 0.6) * 1.1, 0.3, 1.25)
    big = np.asarray(Image.fromarray(fo).resize((W, H)))[..., None] / 255
    col = np.array([125, 150, 70]) * (1 - big) + np.array([55, 85, 45]) * big
    rock = sm(0.55, 0.95, np.hypot(gx, gy))[..., None]; snow = sm(74, 96, h)[..., None]
    col = col * (1 - rock) + np.array([125, 118, 105]) * rock; col = col * (1 - snow) + np.array([240, 244, 250]) * snow
    col = np.where((h < 0)[..., None], np.array([35, 85, 130]), col) * shade[..., None]
    im = Image.fromarray(np.clip(col, 0, 255).astype("u1")); im.save(sys.argv[5])
