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
