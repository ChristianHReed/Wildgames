"""Lay our outlines over the turnaround pictures: python silhouette.py REFDIR OUT.png race-sex:pieces ...  (pictures named human-m.jpg and so on)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
import bases as B
from kit import placed

S = 420  # pixels for the whole height


def ours(f, view, W):
    M = f.matrices(); P = [placed(M, p, pts) for p, pts, _ in f.m.faces]; z0 = min(q.z for r in P for q in r); H = max(q.z for r in P for q in r) - z0
    im = Image.new("L", (W, S + 20), 0); d = ImageDraw.Draw(im); k = S / H; h = W / 2
    for r in P: d.polygon([((h + (q.x if view == "front" else q.y) * k), S + 10 - (q.z - z0) * k) for q in r], fill=255)
    return np.asarray(im) > 0, H


def theirs(path, W):
    a = np.asarray(Image.open(path).convert("RGB")).astype(int); m = (a.max(2) - a.min(2) > 22) | (a.mean(2) < 205); col = m.sum(0) > 2; R = []; s = None
    for x, v in enumerate(col):
        if v and s is None: s = x
        if not v and s is not None:
            if x - s > 60: R.append((s, x))
            s = None
    out = []
    for i, (x0, x1) in enumerate(R[:2]):
        q = m[:, x0:x1]; ys = np.where(q.sum(1) > 2)[0]; q = q[ys[0]:ys[-1] + 1]; H = len(q); r = np.where(q[int(H * .60)])[0]; c = (r[0] + r[-1]) / 2
        if i == 0: c = np.mean([(np.where(q[int(H * u)])[0][0] + np.where(q[int(H * u)])[0][-1]) / 2 for u in (.05, .35, .4)])
        im = Image.fromarray((q * 255).astype("uint8")).resize((int(q.shape[1] * S / H), S)); g = Image.new("L", (W, S + 20), 0); g.paste(im, (int(W / 2 - c * S / H), 10)); out.append(np.asarray(g) > 127)
    return out


if __name__ == "__main__":
    ref, out, rows = sys.argv[1], sys.argv[2], []
    for spec in sys.argv[3:]:
        who, _, wear = spec.partition(":"); r, s = who.split("-"); f = B.base(r, s, [w for w in wear.split("+") if w], pose="T", flat=True); T = theirs(f"{ref}/{who}.jpg", 480); row = []; line = who
        for v, t, W in (("front", T[0], 480), ("side", T[1], 480)):
            o, H = ours(f, v, W)
            if v == "side":  # (the pictures have no axis: slide ours to where it fits best)
                k = max(range(-30, 31), key=lambda k: (np.roll(o, k, 1) & t).sum()); o = np.roll(o, k, 1)
            iou = (o & t).sum() / (o | t).sum(); line += f"  {v} {iou:.3f}"; im = np.full(o.shape + (3,), 255, "uint8"); im[o & t] = (90, 96, 104); im[o & ~t] = (222, 90, 60); im[t & ~o] = (60, 130, 222); row.append(im if v == "front" else im[:, 120:360])
        print(line, f" height {H:.2f} m, {f.tris()} triangles"); rows.append(np.concatenate(row, 1))
    n = 2; rows += [np.full_like(rows[0], 255)] * (-len(rows) % n); Image.fromarray(np.concatenate([np.concatenate(rows[i:i + n], 1) for i in range(0, len(rows), n)], 0)).save(out)
