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


def shell(h, c, qs, ts, off, t=1.3, wob=.45, part="head"):
    """hair as one slab lying over the skull: columns `qs` degrees aside, rows `ts` from the brow over to the nape, `off` how thick by row"""
    G = []
    for i, q in enumerate(qs):
        P, _ = ov(h, q, [tt + (3 if i % 2 else 0) for tt in ts], [o + (wob if i % 2 else -wob * .3) * (0 < k < len(ts) - 1) for k, o in enumerate(off)]); G.append(P)
    h.m.on("head").sheet(G, t * h.k, lambda i, j: h.m.tint(dark(c, 1.05 if i % 2 else .92), .05), away=lambda p: p - h.g((0, .5, 11)), k=.04)


def mane(h, c, length=-12, spread=220, n=11, vol=1.8, w=10.6, back=9.6, flare=.6, jag=6.0, start=62, wave=0.0, over=0.0, rows=4, t=1.6, point=0.0):
    """long hair as one mass: from the crown over the back of the head, falling to `length` and ending in points"""
    G = []; r = h.m.rng; ths = [180 + lerp(-spread / 2, spread / 2, j / (n - 1)) for j in range(n)]
    for ph, o in ((start, .5), (36, vol), (10, vol + .3)): G.append([h.hit(th, ph, o + (.5 if j % 2 else -.1))[0] for j, th in enumerate(ths)])
    for i in range(1, rows + 1):
        u = i / rows; row = []
        for j, th in enumerate(ths):
            a = math.radians(th); x, y = math.sin(a), -math.cos(a); z = lerp(4.5, length, u); ot = over * max(0, min(1, (2 - z) / 6 if rows < 6 else (6 - z) / 14)); ft = .7 if j % 2 else -.3
            z += (jag * ((1 if j % 2 else 0) * r.uniform(.5, 1.3) + .5 * math.sin(j * 1.7)) - point * max(0, y)) * (1 if i == rows else 0); k = 1 + (flare * math.sin(u * 2.4) - (1.6 * u if i == rows else 0)) / 10
            row.append(h.g((x * (w * k + ot + ft) + wave * math.sin(i * 1.9 + j), max(y * back, -3.0) * k + 2.0 + ot * max(0, y) + ft * max(0, y), z)))
        G.append(row)
    h.m.on("head").sheet(G, t * h.k, lambda i, j: h.m.tint(dark(c, 1.06 if j % 2 else .9), .06), away=lambda p: V((p.x, p.y - h.o.y - .02, 0)), k=.04)


def curtain(h, c, length=-10, sides=(1, -1), a0=34, a1=104, vol=1.7, x=9.6, wave=0.0, t=1.4, n=4, jag=3.0, fwd=0.0, part=0, over=0.0):
    """the hair at the front: from the parting, over the temple and down beside the face as one slab"""
    r = h.m.rng
    for sx in sides:
        G = []; ths = [lerp(a0, a1, j / (n - 1)) for j in range(n)]
        G.append(ov(h, part - sx * 1.0, [lerp(40, 112, j / (n - 1)) for j in range(n)], vol + .7)[0]); G.append(ov(h, sx * 17 + part, [lerp(43, 112, j / (n - 1)) for j in range(n)], vol + 1.1)[0])
        for ph, o in ((44, vol + .7), (22, vol + .5), (4, vol)): G.append([h.hit(sx * (th * (1 - (.42 if ph == 44 else .16 if ph == 22 else 0) * (1 - j / (n - 1)))) + part * .6 * (ph / 44) * (1 - j / (n - 1)), ph + (4 if j == 0 else 0), o + (.45 if j % 2 else 0))[0] for j, th in enumerate(ths)])
        for i in range(1, 4):
            u = i / 3; row = []
            for j, th in enumerate(ths):
                v = j / (n - 1); z = lerp(5.5, length - 1.5 * v, u) + (jag * (1 if j % 2 else 0) if i == 3 else 0); ot = over * max(0, min(1, (2 - z) / 6))
                row.append(h.g((sx * (lerp(x - 1.6, x + .8, v) + ot * .4 - (1.4 * u * (1 - v))) + wave * math.sin(i * 2.1 + j * .8), lerp(-7.6 - fwd * u, 1.8, v) - ot, z)))
            G.append(row)
        h.m.on("head").sheet(G, t * h.k, lambda i, j: h.m.tint(dark(c, 1.06 if j % 2 else .94), .06), away=lambda p: V((p.x, p.y * .4, 0)), k=.04)


def curly(h, c, length=-13, vol=3.0, n=70, size=5.2):
    """a great head of loose curls: a dark mass with fat hooked locks standing off it"""
    r = h.m.rng; h.cap(dark(c, .8), off=1.8, crown=1.0); mane(h, dark(c, .82), length=length + 3, spread=190, vol=2.0, w=11, back=10, over=3, jag=2); m = h.m.on("head")
    for sx in (1, -1):
        for q, th in enumerate((66, 82, 98)): put(h, h.path(sx * th, [70, 44, 20, 0], [1.6, vol + .4, vol, vol], [(sx * (9.6 + q * .4), -6 + q * 2.6, -1), (sx * (11 + q * .3), -7.5 + q * 2.6, length * .35), (sx * 9.6, -9 + q * 3, length * .62 - q)]), [3, 4.4, 4.4, 4.2, 4.4, 3.8, .6], [1, 2, 2, 2, 2, 1.6, .3], c, k=.12)
    for i in range(n):
        th = r.uniform(62, 298); z = r.uniform(length + 4, 21); a = math.radians(th); x, y = math.sin(a), -math.cos(a)
        if z > 11: p, d = h.hit(th, lerp(0, 64, (z - 11) / 10), 2.2)
        else: k = 1 + .025 * (11 - z); p = h.g((x * 11.0 * k, max(-3, y * 10.4) * k + 2, z)); d = V((x, y, .1)).normalized()
        L = size * h.k * r.uniform(.75, 1.2); sd = V((-d.y, d.x, 0)).normalized() * r.choice((-1, 1)); dn = V((0, 0, -1)); dn = (dn - d * dn.dot(d)).normalized()
        P = [p - dn * L * .5, p + d * 1.5 * h.k + sd * L * .22, p + dn * L * .55 + d * 1.9 * h.k - sd * L * .10, p + dn * L * .80 + d * 2.7 * h.k + sd * L * .30]
        m.lock(P, d, [2.2 * h.k, 3.9 * h.k, 3.2 * h.k, .4 * h.k], [.8 * h.k, 1.9 * h.k, 1.5 * h.k, .2 * h.k], m.tint(c, .16), k=.04)


def swept(h, c, vol=1.5, back=156, wide=76, front=30, knot=None, n=9, quiff=.8):
    """swept straight back off the brow in broad planes"""
    h.cap(c, off=.9, k=.04); qs = [lerp(-wide, wide, i / (n - 1)) for i in range(n)]
    G = []
    for i, q in enumerate(qs):
        a = abs(q) / 90; t0 = front + 40 * a ** 2 + (5 if i % 2 else 0); w = .55 if i % 2 else -.2
        P, _ = ov(h, q, [t0, t0 + 9, t0 + 32, 104, 136, back], [.3, vol * quiff + w, vol + .3 + w, vol + .4 + w, vol + 1.1 + w, vol + 1.0]); G.append(P)
    h.m.on("head").sheet(G, 1.2 * h.k, lambda i, j: h.m.tint(dark(c, 1.06 if i % 2 else .9), .05), away=lambda p: p - h.g((0, .5, 11)), k=.04)
    if knot: tie(h, c, *knot)

def tie(h, c, at=(0, 11.5, 14), r=2.6, tail=None, w=5.0, band="#4a2e1e", up=0.0):
    m = h.m.on("head"); p = h.g(at); ax = V((0, 1, up)).normalized()
    m.tube([p - ax * 1.6 * h.k, p + ax * .4 * h.k], [r * .62 * h.k, r * .62 * h.k], band, n=7)
    m.tube([p, p + ax * 1.2 * h.k, p + ax * 3.0 * h.k, p + ax * 4.4 * h.k], [r * .6 * h.k, r * h.k, r * .95 * h.k, r * .3 * h.k], c, n=6)
    if tail:
        for j, (dx, k) in enumerate(((-1.1, .92), (1.1, 1.0), (0, 1.12))):
            P = [p + ax * 1.0 * h.k] + [h.g((x + dx * (1 + .4 * i), y + (.6 if j == 2 else 0), lerp(at[2], z, k))) for i, (x, y, z) in enumerate(tail)]
            m.lock(P, V((dx * .3, 1, .2)), [w * .5 * h.k] + [w * h.k * .8] * (len(P) - 2) + [w * .1 * h.k], [.8 * h.k] + [1.4 * h.k] * (len(P) - 2) + [.2 * h.k], m.tint(c, .07), k=.02)


def falls(h, c, length=-10, wave=0.0, part=0, vol=1.7, w=10.6, back=9.6, frontlen=None, over=0.0, spread=190, jag=6.0, a0=30, x=9.6, fwd=0.0, flare=.6, point=0.0, short=None):
    """parted on top and falling: one mass behind, a slab down each side of the face. `short`: the left slab's own length"""
    h.cap(c, off=1.2, crown=.8); fl = length if frontlen is None else frontlen
    mane(h, c, length, spread=spread, start=80, vol=vol, w=w, back=back, over=over, wave=wave, jag=jag, flare=flare, point=point)
    curtain(h, c, fl, sides=(-1,), a0=a0, vol=vol, wave=wave, part=part, x=x, fwd=fwd, over=over); curtain(h, c, fl if short is None else short, sides=(1,), a0=a0, vol=vol, wave=wave, part=part, x=x, fwd=fwd, over=over)

def tufts(h, c, spec, n=5):
    """a fringe thrown to one side: spec (from angle, to angle, how far down)"""
    a, b, low = spec
    for i in range(n):
        u = i / max(1, n - 1); th = lerp(a, b, u); put(h, h.path([a * .3, lerp(a, b, u * .8), th], [62, 46, low + 6 * (i % 2)], [1.6, 2.4, 1.6]), 4.6, 1.5, c, tip=.12)


def crown(h, c, sweep=0, up=0.0, side=0.0, top=True, big=1.0, wide=62):
    """short hair, thick on top: a dark close back and sides, then rows of fat wedges combed over the top and off the brow.
    `sweep`: thrown to one side in front, `up`: standing in spikes, `side`: tufts at the temples"""
    r = h.m.rng; m = h.m.on("head"); h.cap(dark(c, .84), off=1.9, crown=.8, th=16)
    if side:
        for sx in (1, -1):
            for i in range(6): p, d = h.hit(sx * (58 + 17 * i), 10 - 3 * i, .6); m.lock([p - V((0, -.01, .0)), p + d * 1.8 * h.k + V((0, 1.6, .6)) * h.k, p + d * (2.2 + 1.2 * side) * h.k + V((0, 4.2, .8 + 1.5 * (i % 2))) * h.k], d, [2.6 * h.k, 4.0 * h.k, .4 * h.k], [.8 * h.k, 1.6 * h.k, .2 * h.k], m.tint(c, .10), k=.04)
    for q, (t, n, L) in enumerate(() if not top else ((128, 6, 6.5), (100, 7, 7.0), (72, 7, 7.0), (46, 6, 5.8))):
        n = max(3, round(n / big)); L *= .5 + .5 * big
        for i in range(n):
            a = lerp(-wide, wide, (i + .5 * 0) / (n - 1)) + r.uniform(-4, 4); P, N = ov(h, a, [t], 1.2); p, d = P[0], N[0]
            f = V((sweep * .55 + r.uniform(-.25, .25) + a / 260, (-.75 if q > 1 else -.35) + (.0 if not up else .30), .10 + up * .55)); f = (f - d * f.dot(d)).normalized(); l = L * h.k * r.uniform(.85, 1.2)
            m.lock([p - f * l * .5, p + d * 1.7 * h.k, p + f * l * .6 + d * (1.3 + 2.4 * up) * h.k], d, [4.0 * big * h.k, 5.0 * big * h.k, .5 * h.k], [.8 * h.k, 1.9 * h.k, .2 * h.k], m.tint(c, .12), k=.04)
    if sweep:
        for i, (a, b, lo) in enumerate(((30, -26, 30), (12, -44, 22), (-10, -60, 12))): put(h, h.path([a, lerp(a, b, .6), b], [60, 46, lo], [2.0, 3.4, 2.4]), 6.4, 2.0, light(c, .05), tip=.10)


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


def braid(h, c, at, end, w=3.4, n=7, band="#c49a45", fat=1.0):
    m = h.m.on("head"); a, b = V(at), V(end)
    for i in range(n):
        u, u2 = i / n, (i + 1.25) / n; k = 1 - .4 * u
        for sx in (1, -1):
            p, q = a.lerp(b, u), a.lerp(b, min(1, u2)); m.lock([h.g(p + V((sx * w * .45 * k, 0, 0))), h.g(p.lerp(q, .5) + V((sx * w * .3 * k, 0, 0))), h.g(q + V((-sx * w * .1, 0, 0)))], V((a.x * .1, -1 if a.y < 0 else 1, 0)), [w * .5 * k * h.k, w * .72 * k * h.k, w * .2 * h.k], [.6 * fat * h.k, 1.2 * fat * k * h.k, .3 * fat * h.k], m.tint(c, .08), k=.02)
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


def fringe(h, c, part=16, side=-1, low=-7):
    """hair combed from a side parting across the brow and behind the temple, in three broad planes. `low`: where its tips end"""
    s = side
    for t, p, w, k in (((part + 2, s * 18, s * 52, s * 84), (78, 74, 48, 8), 8.6, .97), ((part + 1, s * 12, s * 44, s * 72), (66, 62, 38, 0), 7.6, 1.0), ((part, s * 6, s * 34, s * 60), (56, 50, 28, -4), 6.2, 1.05)):
        put(h, h.path(list(t), list(p), [.9, 1.9, 2.3, 2.2], [(s * 9.9, -6.4, 1), (s * 10.0, -6.6, low)]), [w * .5, w, w, w * .85, w * .6, .5], [.7, 1.4, 1.5, 1.4, 1.2, .2], dark(c, k), k=.03)


def waves(h, c, length, over=4.0, curl=1.5, n=10, a0=80, w=5.4, x=9.8):
    """loose locks laid over the back and sides, each an S that swells and ends in a flicked-out point"""
    r = h.m.rng
    for i in range(n):
        th = lerp(a0, 360 - a0, i / (n - 1)) + r.uniform(-4, 4); a = math.radians(th); X, Y = math.sin(a), -math.cos(a); L = length * r.uniform(.72, 1.05); s = 1 if i % 2 else -1; tail = []
        for u in (.12, .42, .72, 1.0):
            z = lerp(4, L, u); o = over * max(0, min(1, (2 - z) / 6)); R = x + 1.6 + o + curl * .55 * math.sin(u * 6.5 + s) + (curl * .9 if u == 1 else 0); t = s * curl * .75 * math.sin(u * 6.0 + .6)
            tail.append((X * R - Y * t, max(Y * R, -2.5) * .95 + 1.6 + X * t, z))
        put(h, h.path(th, [46, 18], [2.0, 2.6], tail), [w * .55, w * .95, w, w * 1.05, w * .8, w * .10], [.7, 1.5, 1.7, 1.7, 1.2, .2], dark(c, 1.08 if i % 3 else .88), k=.05)


def forelock(h, c, sx=-1):
    """two locks thrown over one brow, hanging past the eye"""
    for th, w, z, q in ((26, 5.2, 9.5, 0), (46, 4.8, 6.5, 1)):
        put(h, h.path([sx * th * .1, sx * th * .6, sx * th], [66, 48, 28], [2.2, 3.4, 3.2], [(sx * (4.6 + 3.2 * q), -11.4 + 2.6 * q, z + 4), (sx * (3.4 + 3.4 * q), -12.2 + 2.6 * q, z)]), [w * .6, w, w, w * .7, .4], [.8, 1.8, 1.7, 1.2, .2], light(c, .04 * q), k=.04)


def chop(h, c, rows=((13, 2.0, 3.0), (13, 5.5, 2.5), (9, 10.5, 2.0)), a0=48, x=9.4, top=(58, 34, 12)):
    """a choppy cut: layers of short pointed locks, each ending a little higher than the one under it. rows: (locks, where they end, how far they lie out)"""
    r = h.m.rng
    for q, (n, z1, o) in enumerate(rows):
        for i in range(n):
            th = lerp(a0, 360 - a0, i / (n - 1)) + r.uniform(-3, 3); a = math.radians(th); X, Y = math.sin(a), -math.cos(a); z = z1 + r.uniform(-1.4, 1.4) - (1.4 if i % 2 else 0); s = 1 if X > 0 else -1; R = x + o * .5
            put(h, h.path([th * 1.0, th, th], [top[0] - 4 * q * (top[0] > 20), top[1], top[2]], [1.6 + q * .5, 2.0 + q * .5, 1.8 + q * .5], [(X * (R + .7), max(Y * R, -5.5) + 1.2, lerp(9, z, .55)), (X * (R + .4 * (i % 2)) + s * .5, max(Y * R, -6.4) + 1.0, z)]), [2.6, 5.6, 6.6, 4.8, .2], [.6, 1.4, 1.7, 1.4, .1], dark(c, 1.08 if i % 3 == 0 else .90 if i % 3 == 1 else 1), k=.05)


# ───────── hair as big planes ─────────
def along(L, a):
    """a line given by points (a, value), read at `a`"""
    if a <= L[0][0]: return L[0][1]
    for (p, u), (q, v) in zip(L, L[1:]):
        if a <= q: return lerp(u, v, (a - p) / (q - p))
    return L[-1][1]


def helm(h, T, c, hem, top=None, a=(-180, 180), n=20, rows=5, off=0.0, jag=0.0, ridge=0.0, flick=0.0, t=1.3, k=.07, rough=.18, yc=.5, both=False, bow=0.0, sweep=0.0, fade=0.0):
    """a mass of hair cut in broad planes, from outlines read off a picture. T: (height, half width, front, back) rising from the lowest; `hem`, `top`: height by
    angle round the head (0 the brow, + left; `both`: the same on each side). No `top`: it closes over the crown. jag: every other point hangs lower;
    ridge: combed grooves; flick: the points stand out; bow: every other column of a row sits lower, which turns squares into diamonds; sweep: the points lean round the head by so many degrees; fade: how far the two ends of an open mass sink into the hair"""
    r = h.m.rng; Z = lambda i: [(q[0], q[i]) for q in T]; W, F, B = Z(1), Z(2), Z(3); crown = T[-1][0]; ang = lambda x: abs((x + 180) % 360 - 180) if both else x
    def at(x, z, o):
        q = math.radians(x); sn, cs = math.sin(q), math.cos(q); w = along(W, z); f, b = yc - along(F, z), along(B, z) - yc
        return V((spow(sn, .88) * (w + o), yc - spow(cs, .88) * ((f if cs > 0 else b) + o), z))
    G = [[] for _ in range(rows + 1)]; closed = a[1] - a[0] >= 359.9; st = (a[1] - a[0]) / n
    for j in range(n + 1):
        jj = j % n if closed else j; x0 = a[0] + st * j; lo = along(hem, ang(x0)) - (jag if jj % 2 else 0); hi = crown if top is None else along(top, ang(x0))
        for i in range(rows + 1):
            u = i / rows; edge = i == rows; x = x0 + (st * .5 if i % 2 and not edge and closed and not ridge else 0) + (sweep * (1 if jj % 2 else .3) if edge else 0)
            z = lerp(hi, lo, 1 - math.cos(u * math.pi / 2) if top is None else u) + (0 if edge or i == 0 or not bow else (bow if (i + jj) % 2 else -bow))
            G[i].append(h.g(at(x, z, off - (fade if j in (0, n) else 0) + (ridge * (1 if jj % 2 else -1) * (.4 if i == 0 else 1)) + (flick * (1 if jj % 2 else -.4) if edge else 0) + (0 if closed and j in (0, n) else r.uniform(-rough, rough)))))
    m = h.m.on("head"); m.sheet(G, t * h.k, lambda i, j: m.tint(dark(c, 1.10 - .22 * (i + .5) / rows + (.05 if (i * 3 + j) % 4 == 0 else 0)), k), away=lambda p: p - h.g((0, yc, 11)), k=.03, inner=dark(c, .85))
    return at


def spike(h, base, tip, w, t, c, lift=1.6, k=.08):
    """one thick wedge from a place on the hair to where its point ends (face centimetres)"""
    a, b = V(base), V(tip); mid = a.lerp(b, .38); out = (mid - V((0, .5, 12))).normalized(); m = h.m.on("head")
    m.lock([h.g(a), h.g(mid + out * lift), h.g(b)], [out] * 3, [w * .75 * h.k, w * h.k, .15 * h.k], [.6 * h.k, t * h.k, .1 * h.k], m.tint(c, k), k=.03)


def rope(h, P, N, W, D, c, n=8, k=.05, under=.80):
    """a rounded lock along the points P (face centimetres), N the way out, W half widths and D half depths by point"""
    m = h.m.on("head"); P = [V(p) for p in P]; R = []; e = len(P) - 1
    for i, p in enumerate(P):
        d = (P[min(i + 1, e)] - P[max(i - 1, 0)]).normalized(); o = V(N[i] if isinstance(N, list) else N); o = (o - d * o.dot(d)).normalized(); s = d.cross(o)
        R.append([h.g(p + s * (math.cos(t) * W[i]) + o * (math.sin(t) * D[i])) for t in (2 * math.pi * (q + .5) / n for q in range(n))])
    m.loft(R, lambda i, j: c if j < n // 2 else dark(c, under), k=k)


def plait(h, P, w, n, c, band="#8d98a1", tail=3.0, deep=.62):
    """a thick braid along the points P: fat strands lying over each other from each side in turn, a ring and a tuft"""
    m = h.m.on("head"); P = [V(p) for p in P]; L = [0]
    for a, b in zip(P, P[1:]): L.append(L[-1] + (b - a).length)
    def at(u):
        d = max(0, min(1, u)) * L[-1]
        for i in range(len(P) - 1):
            if d <= L[i + 1] + 1e-6: return P[i].lerp(P[i + 1], (d - L[i]) / (L[i + 1] - L[i]))
        return P[-1]
    n = max(6, round(L[-1] / (w * .36)))
    for i in range(n):
        u = (i + .5) / n; g = w * (1 - .22 * u) * (1 if i else .85); p = at(u); d = (at(u + .04) - at(u - .04)).normalized(); out = V((p.x * .30, p.y - 1.5, 0)); out = (out - d * out.dot(d)).normalized(); s = d.cross(out); sd = 1 if i % 2 else -1
        ax = (d * .80 - s * sd * .60).normalized(); o = p + s * sd * .20 * g; hue = m.tint(dark(c, 1.06 if i % 4 < 2 else .97), .05)
        rope(h, [o + ax * (q * g * .72) for q in (-1, -.42, .30, 1)], out, [g * q for q in (.12, .32, .30, .05)], [g * deep * q for q in (.24, .62, .56, .10)], hue, n=6, k=.03, under=.86)
    e = at(1); d = (e - at(.9)).normalized()
    m.tube([h.g(e - d * .2), h.g(e + d * 1.1)], [w * .30 * h.k] * 2, band, n=6); m.tube([h.g(e + d * 1.0), h.g(e + d * (1 + tail * .45)), h.g(e + d * (1 + tail))], [w * .24 * h.k, w * .33 * h.k, 0], c, n=6)


def combed(h, T, c, line, wide=78, n=16, rows=6, ridge=.35, off=.0, back=38, z1=7.0, up=.55, t=1.4, k=.05, yc=.5):
    """hair combed from the hairline straight back in ridges, over the crown and round the sides. T as in `helm`; line: the hairline's height by angle; `back`:
    how far apart (degrees) the ridges end behind, at the height z1; up: how high the side ones climb over the ear"""
    Z = lambda i: [(q[0], q[i]) for q in T]; W, F, B = Z(1), Z(2), Z(3); mid = V((0, yc, 11)); r = h.m.rng
    def on(d):
        lo, hi = 1.0, 24.0
        for _ in range(26):
            q = (lo + hi) / 2; p = mid + d * q; w = along(W, p.z); D = (yc - along(F, p.z)) if p.y < yc else (along(B, p.z) - yc)
            if p.z < T[-1][0] and abs(p.x / w) ** 2.27 + abs((p.y - yc) / D) ** 2.27 < 1: lo = q
            else: hi = q
        return mid + d * lo
    def place(a, z):
        q = math.radians(a); w = along(W, z); D = (yc - along(F, z)) if math.cos(q) > 0 else (along(B, z) - yc); return V((spow(math.sin(q), .88) * w, yc - spow(math.cos(q), .88) * D, z))
    G = [[] for _ in range(rows + 1)]
    for j in range(n + 1):
        v = 2 * j / n - 1; a = v * wide; s = (place(a, along(line, abs(a))) - mid).normalized(); e = (place((180 - back * abs(v)) * (1 if v >= 0 else -1), z1) - mid).normalized(); om = s.angle(e)
        if abs(v) < .01: e = (place(180, z1) - mid).normalized(); om = s.angle(e)
        for i in range(rows + 1):
            u = i / rows; d = (s * math.sin((1 - u) * om) + e * math.sin(u * om)) / math.sin(om); d = (d + V((0, 0, up * abs(v) ** 1.5 * math.sin(math.pi * u)))).normalized()
            G[i].append(h.g(on(d) + d * (off + ridge * (1 if j % 2 else -1) * (.5 if i == 0 else 1) + r.uniform(-.08, .08))))
    m = h.m.on("head"); m.sheet(G, t * h.k, lambda i, j: m.tint(dark(c, 1.10 if j % 2 == 0 else .92), k), away=lambda p: p - h.g(mid), k=.03)


def shorn(h, c, top=True):
    """short at the back and sides in broad planes; the top is thrown forward and to one side in thick wedges that stand clear of the outline"""
    T = [(2, 6.2, -5, 7.0), (6, 7.8, -7, 9.6), (11, 8.8, -9.4, 11.2), (15, 9.4, -11.0, 11.9), (19, 9.6, -11.8, 11.6), (22, 8.9, -11.4, 9.9), (24.4, 6.8, -9.6, 6.2), (26.0, .5, -4.6, -2.0)]
    if not top: helm(h, T, dark(c, .92), [(60, 13.6), (69, 8.6), (80, 8.6), (85, 13.4), (104, 13.4), (114, 6.0), (130, 4.0), (180, 2.6)], [(60, 15.5), (104, 14.8), (180, 12.5)], a=(60, 300), n=18, rows=3, both=True, rough=.2, k=.10); return
    helm(h, T, dark(c, .97), [(0, 20.0), (34, 19.6), (50, 18.0), (60, 14.4), (70, 9.0), (80, 9.0), (85, 13.4), (104, 13.4), (114, 6.0), (130, 4.0), (180, 2.8)], n=18, rows=4, both=True, rough=.35, k=.10)
    for b, q, w in (((3.5, .5, 23.0), (-3.9, -8.4, 26.4), 6.6), ((7.0, .5, 21.8), (2.6, -7.2, 25.6), 6.4), ((-.8, -1.5, 22.6), (-7.6, -9.2, 24.3), 6.4), ((-3.6, -2.0, 21.4), (-10.0, -8.2, 21.8), 6.2), ((-5.6, -1.0, 20.0), (-10.4, -6.4, 17.8), 6.0),
                    ((-.6, -6.4, 22.0), (-7.0, -11.6, 18.8), 6.4), ((3.0, -6.0, 22.4), (-3.8, -12.8, 17.0), 6.8), ((6.0, -5.0, 21.8), (.6, -12.8, 19.4), 6.4), ((8.2, -3.0, 20.6), (4.4, -11.4, 19.8), 5.8), ((6.0, 1.0, 22.4), (9.6, -4.8, 21.2), 5.6), ((7.4, .4, 20.4), (10.2, -5.0, 16.6), 5.6),
                    ((-2.0, 7.4, 13.0), (-3.8, 9.6, 6.6), 5.4), ((3.4, 7.2, 13.6), (2.6, 10.0, 7.6), 5.6), ((-6.6, 3.8, 14.0), (-7.6, 6.8, 7.0), 5.0), ((6.8, 3.8, 14.4), (7.6, 6.6, 7.6), 5.0)): spike(h, (V(b) - V((0, .5, 12))) * .93 + V((0, .5, 12)), q, w, 2.7, light(c, .03), lift=.5, k=.09)


def layered(h, c, top=True):
    """to the jaw, full and wide: overlapping rows of broad pointed locks like shingles, parted on the left, a fringe across the brow"""
    T = [(-4, 14.0, -6, 13.8), (0, 15.2, -7, 15.6), (4, 15.4, -7.5, 16.4), (9, 14.6, -9, 16.0), (14, 12.5, -11.2, 14.8), (18, 11.0, -12.0, 13.2), (21.5, 9.0, -11.4, 10.8), (24.4, 6.0, -8.4, 6.6), (26.2, .5, -.6, .6)]
    helm(h, T, dark(c, .70), [(80, .5), (180, -1.5)], [(80, 11), (180, 12)], a=(116, 244), n=10, rows=2, off=-2.4, rough=.1, t=.5, fade=1.5)
    helm(h, T, dark(c, .84), [(88, .6), (120, -.4), (180, -1.0)], [(88, 11), (180, 12)], a=(106, 254), n=16, rows=2, off=-1.0, jag=2.8, flick=-.2, rough=.25, k=.10, fade=1.6, t=.7)
    helm(h, T, dark(c, .94), [(86, 6.0), (120, 5.2), (180, 4.6)], [(86, 13), (180, 17)], a=(109, 251), n=14, rows=2, off=-.1, jag=3.8, flick=.3, rough=.25, k=.10, fade=1.6, t=.8)
    if not top: return
    helm(h, T, c, [(92, 12.6), (120, 11.4), (180, 10.8)], [(92, 18), (180, 22)], a=(110, 250), n=12, rows=2, off=.6, jag=4.2, flick=.7, rough=.25, k=.10, fade=1.4, t=.9)
    at = helm(h, T, light(c, .03), [(-180, 15.0), (-104, 14.0), (-88, 13.0), (-72, 11.6), (-58, 12.6), (-44, 14.8), (-26, 17.2), (-6, 19.6), (20, 21.4), (34, 18.6), (48, 15.4), (62, 12.4), (76, 11.4), (90, 13.0), (104, 14.0), (180, 15.0)], n=18, rows=3, jag=.6, rough=.35, t=1.6, k=.10, off=.7)
    for a, z, q, w in ((18, 22.6, (-1.2, -13.2, 14.2), 5.6), (8, 23.2, (-6.4, -11.8, 13.6), 6.8), (-30, 21.6, (-11.4, -6.0, 11.4), 6.6), (34, 21.6, (10.6, -6.2, 11.4), 6.4), (-70, 20.0, (-15.6, -.6, 8.4), 6.6), (70, 20.0, (15.6, -.6, 8.0), 6.6)): spike(h, at(a, z, -1.4), q, w, 1.6, light(c, .05), lift=.9, k=.08)
    for sx in (1, -1): spike(h, (sx * 8.6, -2.6, 13), (sx * 8.4, -1.0, 4.6), 3.0, .8, dark(c, .9), lift=.5)


def parted(h, c, queen=False, top=True):
    """an elf's long hair: parted over the brow in a point, a broad lock before each ear and shoulder, the rest behind in long planes; a woman's runs down to a point at the waist"""
    over = getattr(h.fig, "wears", set()) & {"mantle", "cloak", "hood", "pelt"}; E = -21 if over or not queen else -30; tip = E - 3 if E == -21 else -47
    T = [(-50, 6.0, -2, 13.5), (-40, 10.6, -2, 17.5), (-30, 14.0, -2, 19.6), (-18, 15.6, -4, 20.0), (-8, 15.2, -7, 19.0), (0, 13.8, -8, 17.4), (6, 12.4, -9, 16.0), (12, 11.3, -10.8, 14.9), (17, 10.8, -11.6, 14.0), (21.5, 9.2, -11.2, 11.6), (24.6, 6.0, -8.8, 7.0), (26.2, .5, -1.0, 1.4)]
    if over: T = [(z, w + .8 * q, f, b + 2.2 * q) for z, w, f, b in T for q in (max(0, min(1, (2 - z) / 10)),)]  # lying over what hangs from the shoulders
    if not top: T = [(z, w if z < 5 else min(w, 9.8), f, b if z < 5 else min(b, 12.0)) for z, w, f, b in T]  # tucked under the hat
    helm(h, T, dark(c, .80), [(66, -13), (110, E + 4), (180, tip + 6)], [(66, 7), (180, 9)], a=(70, 290), n=14, rows=3, off=-3.4, rough=.1, both=True)  # (what shows between the locks: hair, not a hole)
    helm(h, T, dark(c, .93), [(100, E + 9), (118, E + 4), (140, lerp(E, tip, .42)), (160, lerp(E, tip, .80)), (180, tip)], [(100, 15), (180, 15)], a=(102, 258), n=10, rows=5, off=-.7, jag=0, rough=.55, t=1.6, k=.08, both=True)
    for sx in (1, -1):  # before the ear
        z1 = -24 if queen and not over else -17; P = [(sx * 8.4, -4.2, 18), (sx * 9.6, -2.2, 11), (sx * 10.2, -2.2, 3), (sx * 10.8, -4.8, -5), (sx * 10.4, -7.0, -12), (sx * 9.4, -7.8, z1)]
        rope(h, P, [V((sx * .9, -.75, .1))] * 6, [1.6, 2.7, 3.2, 3.3, 2.5, .2], [.7, 1.3, 1.6, 1.7, 1.3, .15], dark(c, .98), n=6, k=.08)
    if not top: return
    h.cap(dark(c, .74), off=.5, crown=0, k=.02)
    at = helm(h, T, light(c, .04), [(0, 20.6), (12, 22.6), (30, 20.6), (46, 16.6), (62, 12.4), (74, 9.8), (86, 14.2), (104, 14.6), (116, 6.0), (136, E * .30), (180, tip * .45)], n=16, rows=3, both=True, rough=.22, t=1.5, k=.05, jag=.0)
    for sx in (1, -1): spike(h, at(sx * 42, 20.5, -1.0), at(sx * 78, 7.4, .5), 7.0, 1.4, light(c, .07), lift=1.0)


def ropes(h, c, top=True):
    """combed back from a peak in deep ridges; a thick braid before each shoulder and two behind"""
    T = [(4, 8.4, -5, 9.6), (9, 10.2, -7.5, 13.4), (13.5, 10.9, -9.6, 14.6), (17, 10.6, -10.8, 14.4), (20.5, 9.5, -11.4, 12.8), (23.8, 7.0, -9.6, 9.4), (25.8, .5, -1.6, 2.6)]
    if top:
        h.cap(dark(c, .75), off=.6, crown=0, k=.02)
        helm(h, T, dark(c, .80), [(66, 9.0), (76, 9.4), (83, 14.2), (106, 14.2), (118, 8.0), (180, 6.0)], [(66, 14), (90, 18), (180, 18)], a=(64, 296), n=16, rows=3, both=True, off=-.7, rough=.1, t=1.0)
        combed(h, T, c, [(0, 18.2), (11, 19.7), (28, 20.0), (44, 18.4), (58, 15.4), (74, 13.8)], wide=71, up=.42, off=.5, ridge=.72, k=.08)
    q, e = (4.6, -12) if getattr(h.fig, "wears", set()) & {"mantle", "cloak", "hood", "pelt"} else (0, -18)  # over what hangs from the shoulders
    for sx in (1, -1):
        plait(h, [(sx * 9.0, 6.4, 9.4), (sx * 10.4, 3.4, 3.6), (sx * 11.0, -2.6, -2.8), (sx * 11.0, -8.4, -9.4), (sx * 10.2, -10.2, -15.0)], 5.9, 12, c)
        plait(h, [(sx * 5.0, 12.6, 10.0), (sx * 5.2, 15.2, 3.6), (sx * 5.4, 16.8 + q, -5), (sx * 5.6, 17.4 + q * 1.3, e)], 6.6, 14, c)


def greylocks(h, c, top=True):
    """an old dwarf's: thick and cut straight at the neck behind the ear, a broad lock before it"""
    T = [(-1, 11.6, -6, 11.8), (2.5, 13.6, -7, 14.2), (7, 12.6, -8.4, 14.4), (12, 10.8, -9.8, 13.2), (17, 9.8, -11.0, 12.2), (21, 9.0, -11.2, 10.8), (24.4, 6.2, -8.8, 7.0), (26.4, .5, -1.0, 1.4)]
    helm(h, T, dark(c, .84), [(112, 1.6), (136, .8), (180, -.4)], [(112, 14.5), (180, 13)], a=(112, 248), n=11, rows=3, jag=1.6, rough=.5, t=1.2, fade=1.8, k=.10)
    if top: h.cap(dark(c, .7), off=.5, crown=0, k=.02); helm(h, T, c, [(0, 19.6), (30, 19.6), (48, 17.0), (62, 13.0), (74, 10.0), (86, 13.6), (106, 13.4), (120, 9.0), (180, 8.0)], n=26, rows=5, both=True, ridge=.25, rough=.2, t=1.5)
