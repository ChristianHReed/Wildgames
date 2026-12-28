"""Hairstyles: a scalp cap, then big locks laid over it from the largest shapes to the small ones that break the outline."""
import math
from kit import *


def ov(h, q, ts, off, tail=()):
    """a line over the head from front to back: q degrees to the side (+ left), ts degrees from the brow (0) over the crown (90) to the nape (180)"""
    c = h.g((0, .5, 13)); P, N = [], []; O = off if isinstance(off, (list, tuple)) else [off] * len(ts); a = math.radians(q)
    for t, o in zip(ts, O):
        b = math.radians(t); d = V((math.sin(a), -math.cos(a) * math.cos(b), math.cos(a) * math.sin(b)))
        p, *_ = h.bvh.ray_cast(c + d, -d); P.append((p or c) + d * o * h.k); N.append(d)
    for p in tail: P.append(h.g(p)); N.append(V((p[0] * .5, p[1] - .5, 1.5)).normalized())
    return P, N


def put(h, PN, w, t, c, k=.06, tip=.12, skew=0.0):
    P, N = PN; n = len(P); W = w if isinstance(w, (list, tuple)) else [w * .8] + [w] * (n - 2) + [w * tip]; T = t if isinstance(t, (list, tuple)) else [t * .5] + [t] * (n - 2) + [t * .2]
    h.m.on("head").lock(P, N, [x * h.k for x in W], [x * h.k for x in T], h.m.tint(c, k), skew=skew, k=.025)


def swept(h, c, tail=None, vol=1.3, back=170, n=7, wide=78, front=34, knot=None):
    """swept straight back off the brow: each lock runs over the skull to the nape"""
    h.cap(c); 
    for i in range(n):
        q = lerp(-wide, wide, i / (n - 1)); a = abs(q) / 90; t0 = front + 34 * a ** 2 + (6 if i % 2 else 0)
        put(h, ov(h, q, [t0, t0 + 18, 95, 130, back], [.5, vol + .5, vol, vol * .9, .6]), 7.0 - 1.6 * a, 1.5, c, tip=.5)
    if knot: tie(h, c, *knot)


def tie(h, c, at=(0, 11.5, 14), r=2.6, tail=None, w=5.0, band="#4a2e1e", up=0.0):
    m = h.m.on("head"); p = h.g(at); ax = V((0, 1, up)).normalized()
    m.tube([p - ax * 1.6 * h.k, p + ax * .4 * h.k], [r * .62 * h.k, r * .62 * h.k], band, n=7)
    m.tube([p, p + ax * 1.2 * h.k, p + ax * 3.0 * h.k, p + ax * 4.4 * h.k], [r * .6 * h.k, r * h.k, r * .95 * h.k, r * .3 * h.k], c, n=6)
    if tail:
        for j, (dx, k) in enumerate(((-1.1, .92), (1.1, 1.0), (0, 1.12))):
            P = [p + ax * 1.0 * h.k] + [h.g((x + dx * (1 + .4 * i), y + (.6 if j == 2 else 0), lerp(at[2], z, k))) for i, (x, y, z) in enumerate(tail)]
            m.lock(P, V((dx * .3, 1, .2)), [w * .5 * h.k] + [w * h.k * .8] * (len(P) - 2) + [w * .1 * h.k], [.8 * h.k] + [1.4 * h.k] * (len(P) - 2) + [.2 * h.k], m.tint(c, .07), k=.02)


def falls(h, c, length=-10, front=True, wave=0.0, part=0, vol=1.2, back_y=8.5, w=6.2, lift=36, backn=7, frontlen=None, fringe=None, over=0):
    """parted on top and falling: slabs down the sides and the back to `length` (cm below the chin: negative)"""
    h.cap(c); fl = length if frontlen is None else frontlen; r = h.m.rng
    ths = [180 + (i - (backn - 1) / 2) * (196 / (backn - 1)) for i in range(backn)]
    for i, th in enumerate(ths):
        a = math.radians(th); L = length + r.uniform(-1.5, 2.0); x, y = math.sin(a), -math.cos(a); tail = []
        side = abs(x); Y = max(back_y * .75, y * back_y + 2.2) if y > -.1 else 3.5
        for j in range(4):
            u = (j + 1) / 4; z = lerp(5, L, u); ot = over * max(0, min(1, (3 - z) / 5)); tail.append((x * (9.8 + 1.4 * u + ot) + wave * (1 if (i + j) % 2 else -1), Y + ot * max(0, y) + 1.6 * math.sin(u * 3) + (wave * .7 if (i + j) % 2 else 0), z))
        put(h, h.path(th, [84, 50, 18, -8], [.8, vol + .6, vol + .4, vol], tail), [w * .55, w * 1.05, w * 1.1, w, w * 1.05, w, w * .8, w * .12], [.6, 1.4, 1.5, 1.4, 1.5, 1.4, 1.0, .2], c)
    if front:
        for sx in (1, -1):
            for q, (th, x, y, ln, ww) in enumerate(((66, 8.6, -5.6, fl, 4.6), (88, 9.8, -2.2, fl - 1.5, 5.2))):
                z0 = 6; tail = [(sx * (x + .4 * j + (over * .5 if j else 0) * (q == 1)) + wave * (1 if (j + q) % 2 else -1) * .8, y - (.5 * j if q == 0 else 0) - (over * (.5 * j) if j else 0), lerp(z0, ln, (j + 1) / 3)) for j in range(3)]
                put(h, h.path(sx * th, [82, 52, 22, 2], [.9, vol + 1.0, vol + .9, vol + .6], tail), [ww * .6, ww * 1.15, ww, ww * .92, ww, ww * .9, ww * .12], [.6, 1.4, 1.3, 1.2, 1.2, 1.0, .2], c)
            P = h.path([sx * 4 + part, sx * 22 + part, sx * 44, sx * 60], [66, 52, 34, 14], [1.4, 2.0, 1.7, 1.2]); put(h, P, 5.4, 1.4, light(c, .05), tip=.3)
    if fringe: tufts(h, c, fringe, n=4)


def tufts(h, c, spec, n=5):
    """a fringe thrown to one side: spec (from angle, to angle, how far down)"""
    a, b, low = spec
    for i in range(n):
        u = i / max(1, n - 1); th = lerp(a, b, u); put(h, h.path([a * .3, lerp(a, b, u * .8), th], [62, 46, low + 6 * (i % 2)], [1.6, 2.4, 1.6]), 4.6, 1.5, c, tip=.12)


def spiky(h, c, ln=4.2, rows=((-6, 9), (18, 10), (42, 8), (64, 6), (84, 2)), fwd=.5, line=None, up=.5, w=6.4):
    """short and thrown about: thick wedges lying close together, their tips lifting off"""
    h.cap(c, line=line, off=1.3, crown=1.3); r = h.m.rng; m = h.m.on("head")
    for q, (ph, n) in enumerate(rows):
        for i in range(n):
            th = -180 + 360 * (i + (.5 if q % 2 else 0)) / n + r.uniform(-7, 7)
            if ph < hair_low(h, th) + 5: continue
            p, d = h.hit(th, ph, .5); front = max(0, math.cos(math.radians(th))); f = V((r.uniform(-.45, .45), -fwd * (.4 + front) + .5 * (1 - front), up * (1 if ph > 10 else -.8)))
            t = f - d * f.dot(d); t = t.normalized() if t.length > .1 else V((0, -1, 0)); L = ln * r.uniform(.8, 1.25) * h.k
            m.lock([p - t * L * .45, p + t * L * .35 + d * 1.5 * h.k, p + t * L * 1.05 + d * (1.7 + .9 * up) * h.k], d, [w * .7 * h.k, w * h.k, .3 * h.k], [.8 * h.k, 1.9 * h.k, .2 * h.k], m.tint(c, .09), k=.03)


def hair_low(h, th):
    from head import hairline
    return hairline(th)


def crop(h, c, off=.55): h.cap(c, off=off + .35, th=22, k=.03)


def strip(h, c, shaved, wide=22, vol=3.2, tail=None, knot=None, n=3, front=30):
    """shaved sides and a raised middle"""
    h.cap(shaved, off=.75, th=22, k=.02)
    for i in range(n):
        q = lerp(-wide, wide, i / (n - 1)) if n > 1 else 0; v = vol * (1 if abs(q) < 5 else .75)
        put(h, ov(h, q, [front, front + 16, 80, 120, 160], [.6, v, v, v * .8, .8]), wide * .24 + 2.4, 1.6, c, tip=.5)
    if knot: tie(h, c, *knot)


def curls(h, c, size=3.6, vol=1.6, low=None, seed=0):
    """a tousled head of short thick curls"""
    h.cap(c, crown=1.5); r = h.m.rng; m = h.m.on("head")
    for ph, n in ((2, 14), (24, 13), (46, 10), (68, 6), (86, 1)):
        for i in range(n):
            th = -180 + 360 * (i + (.5 if ph in (24, 68) else 0)) / n + r.uniform(-5, 5)
            if ph < hair_low(h, th) + 7: continue
            p, d = h.hit(th, ph, vol * .5); s = size * r.uniform(.8, 1.2) * h.k; tw = r.uniform(-1, 1); u = V((-d.y, d.x, 0)).normalized() * tw + V((0, 0, r.uniform(-.8, .3)))
            u = (u - d * u.dot(d)).normalized(); m.lock([p - u * s * .7, p + d * s * .34, p + u * s * .75], d, [s * .7, s * 1.15, s * .4], [.4 * h.k, vol * h.k, .4 * h.k], m.tint(c, .09), k=.03)


def braid(h, c, at, end, w=3.4, n=7, band="#c49a45"):
    m = h.m.on("head"); a, b = V(at), V(end)
    for i in range(n):
        u, u2 = i / n, (i + 1.25) / n; k = 1 - .4 * u
        for sx in (1, -1):
            p, q = a.lerp(b, u), a.lerp(b, min(1, u2)); m.lock([h.g(p + V((sx * w * .45 * k, 0, 0))), h.g(p.lerp(q, .5) + V((sx * w * .3 * k, 0, 0))), h.g(q + V((-sx * w * .1, 0, 0)))], V((a.x * .1, -1 if a.y < 0 else 1, 0)), [w * .5 * k * h.k, w * .72 * k * h.k, w * .2 * h.k], [.6 * h.k, 1.2 * k * h.k, .3 * h.k], m.tint(c, .08), k=.02)
    m.tube([h.g(b + V((0, 0, .5))), h.g(b - V((0, 0, .8)))], [w * .3 * h.k] * 2, band, n=6); m.tube([h.g(b - V((0, 0, .6))), h.g(b - V((0, 0, 3)))], [w * .34 * h.k, 0], c, n=5)


def fronts(h, c, length, x=7.4, w=4.4, top=True):
    """only what shows from under a hood or a helm: a parting and two locks beside the face"""
    for sx in (1, -1):
        if top: put(h, h.path([sx * 6, sx * 26, sx * 46, sx * 60], [44, 36, 24, 8], [.5, 1.0, 1.0, .8]), 4.6, 1.0, c, tip=.5)
        L = length * (1 if sx > 0 else .72); put(h, h.path([sx * 40, sx * 56, sx * 64], [32, 16, 2] if top else [6, 2, -4], [.6, 1.0, 1.0], [(sx * x, -8.8, 0), (sx * x * .95, -13.6, L * .5), (sx * x * .8, -15.4, L)]), [w * .5, w, w, w, w * .9, w * .1], 1.1, c)


def back_locks(h, c, length, n=5, w=5.8, y=8.6, spread=150, wave=0.4, over=0, top=46):
    """loose hair down the back only"""
    for i in range(n):
        th = 180 + lerp(-spread / 2, spread / 2, i / (n - 1)); a = math.radians(th); x = math.sin(a)
        tail = [(x * (9 + u * (1.5 + over)) + wave * (1 if (i + q) % 2 else -1), max(4.5, -math.cos(a) * y + 2) + over * min(1, u * 1.4) + 1.4 * math.sin(u * 3), lerp(6, length + h.m.rng.uniform(-1.5, 1.5), u)) for q, u in enumerate((.3, .65, 1))]
        put(h, h.path(th, [top, min(18, top - 6), -10], [1.2, 1.9, 1.7], tail), [w * .8, w, w, w, w * .9, w * .12], [.7, 1.4, 1.4, 1.4, 1.1, .2], c)
