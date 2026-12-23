"""The realm's design, from the reference map: where the sea is, how high the land should stand, and the coarse
map of heights and climate that Terrain Diffusion is asked to follow (generate.py).

  python design.py <map image> <out dir>

Writes coast.npy (signed distance to the coast in game metres, + inland), design.npy (the land's broad height in real
metres), both 2048 x 1448 at 4 game metres a pixel, and cond.json (one number every 256 pixels, all five channels).
The map picture itself is not kept in the repository. Pixels in the comments are the picture's (736 x 520).
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

W, H, CELL = 2048, 1448, 256
src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
im = Image.open(src).convert("RGB")
a = np.asarray(im).astype(np.float32)
PW, PH = im.size
r, g, b = a[..., 0], a[..., 1], a[..., 2]
blue = nd.gaussian_filter(np.where((b > g) & (b > r + 14) & (r + g + b < 300), 1.0, 0.0), 0.45) > 0.5
# the sea and its inlets are what joins up with the edge of the map; inland lakes and dark woods are not
lab, n = nd.label(blue, np.ones((3, 3)))
edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0]]))) - {0}
big = {k for k in edge if (lab == k).sum() > 400}
sea = np.isin(lab, list(big))
sea = nd.zoom(sea.astype(np.float32), (H / PH, W / PW), order=1) > 0.5
# (specks of land or water under about 1,000 m2 are dropped)
for flip in (False, True):
    m = sea != flip
    l2, k = nd.label(m); size = nd.sum(m, l2, range(1, k + 1)); small = np.isin(l2, 1 + np.where(size < 60)[0])
    sea[small] = flip
dist = np.where(sea, -nd.distance_transform_edt(sea), nd.distance_transform_edt(~sea)).astype(np.float32) * 4.0
np.save(os.path.join(out, "coast.npy"), nd.gaussian_filter(dist, 1.0))

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); px, py = xx * PW / W, yy * PH / H
def ridge(pts, w):
    d = np.full((H, W), 1e9, np.float32)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        dx, dy = x1 - x0, y1 - y0; t = np.clip(((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.minimum(d, np.hypot(px - x0 - dx * t, py - y0 - dy * t))
    return np.exp(-((d / w) ** 2))
E = 130 + 120 * np.clip(dist / 900, 0, 1)
for h, w, pts in [
    (2900, 30, [(530, 392), (548, 345), (575, 312), (620, 288), (665, 292), (740, 288)]),  # the great snow range
    (900, 34, [(545, 425), (590, 428)]),            # its foothills to the southern sea
    (900, 17, [(515, 330), (540, 262), (580, 225)]),  # the wooded ridges above the lake
    (900, 17, [(585, 190), (612, 100)]), (700, 17, [(625, 185), (668, 60)]),  # two dark ranges either side of the vale
    (1000, 48, [(420, 330), (440, 415), (385, 470)]),  # the old green uplands
    (2000, 20, [(-10, 498), (120, 505), (260, 505), (380, 510)]),  # the southern border range
    (350, 40, [(470, 60), (540, 40)]), (180, 40, [(90, 180), (150, 190)])]:
    E += h * ridge(pts, w)
np.save(os.path.join(out, "design.npy"), E.astype(np.float32))
rows, cols = -(-H // CELL), W // CELL
ep = np.pad(E, ((0, rows * CELL - H), (0, 0)), mode="edge")
c = ep.reshape(rows, CELL, cols, CELL).mean((1, 3))
warm = np.linspace(9, 14, rows)[:, None] - c * 0.004
json.dump({"width": W, "height": H, "cell_px": CELL, "elevation": c.round(1).tolist(), "temperature": warm.round(2).tolist()}, open(os.path.join(out, "cond.json"), "w"), indent=1)
print(c.round()); print("land", 1 - sea.mean())
v = (np.clip(E / 3000, 0, 1) * 200 + 40).astype("u1"); rgb = np.stack([np.where(sea, 20, v), np.where(sea, 60, v), np.where(sea, 160, v)], -1).astype("u1")
Image.fromarray(rgb).resize((1024, 724)).save(os.path.join(out, "design.png"))
