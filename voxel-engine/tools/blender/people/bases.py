"""
The base people players start from: one man and one woman of each race in plain linen underclothes. Every number that a
player can change goes in through `look`, and everything a person wears is a separate piece from wardrobe.py.

    base("elf", "f", skin="#e6b48f", hair="waves", dye="#7f7b8c", build=.4, weight=.1, height=1.03, wear=["shirt", "kilt"])

build -1 (slight) .. 1 (strong), weight 0 .. 1 (full), height .9 .. 1.1. The same pieces come out with the same facets at
every setting, so the game can slide between two exported bodies point by point.
"""
import math, random, zlib
from kit import *
from figure import *
from head import Head
import hair as hr
import creatures as cr
import figures as F_

LINEN, CORD = "#dccfae", "#8a6a48"
STD = [(0, "floor"), (.48, "knee"), (.90, "hipz"), (1.0, "waist"), (1.40, "shz"), (1.47, "neck")]


def Z(f, z):
    """a height on the plain human body, moved to where that place is on this one"""
    A = [(a, 0 if n == "floor" else getattr(f.s, n)) for a, n in STD]
    for (a, p), (b, q) in zip(A, A[1:]):
        if z <= b: return lerp(p, q, (z - a) / (b - a))
    return A[-1][1] + (z - A[-1][0])


DWARF = {"m": dict(waist=.56, neck=.95, sh=.265, shz=.87, ua=.21, fa=.225, hip=.125, hipz=.46, th=.18, ankle=.08),
         "f": dict(waist=.57, neck=.94, sh=.215, shz=.86, ua=.20, fa=.215, hip=.115, hipz=.46, th=.18, ankle=.08)}
BURROW = dict(waist=.60, neck=.965, sh=.128, shz=.90, ua=.19, fa=.215, hip=.085, hipz=.54, th=.20, ankle=.08)
TORSOS = {
    ("dwarf", "m"): [(.38, .21, .17, .17, 0), (.46, .235, .195, .185, 0), (.56, .245, .215, .185, 0), (.65, .255, .215, .185, 0), (.76, .270, .195, .185, 0), (.86, .260, .165, .175, .008), (.92, .19, .125, .14, .014), (.95, .12, .095, .10, .014)],
    ("dwarf", "f"): [(.38, .20, .15, .17, 0), (.46, .222, .16, .185, 0), (.56, .190, .15, .15, 0), (.64, .185, .155, .145, 0), (.73, .205, .200, .150, 0), (.79, .210, .190, .150, 0), (.86, .200, .135, .145, .008), (.91, .15, .105, .12, .014), (.94, .09, .075, .085, .014)],
    ("burrow", "m"): [(z, x * .88, a * .92, b * .92, y) for z, x, a, b, y in [(.42, .15, .12, .12, .01), (.50, .170, .14, .14, .01), (.60, .138, .115, .115, .005), (.70, .132, .110, .105, 0), (.82, .140, .110, .105, 0), (.90, .125, .09, .10, .005), (.95, .08, .065, .075, .0), (.98, .055, .05, .055, -.01)]],
    ("burrow", "f"): [(z, x * .88, a * .92, b * .92, y) for z, x, a, b, y in [(.42, .155, .12, .13, .01), (.50, .176, .138, .15, .01), (.60, .124, .104, .105, .005), (.70, .118, .106, .098, 0), (.80, .128, .118, .098, 0), (.90, .112, .084, .092, .005), (.95, .072, .06, .07, .0), (.98, .050, .046, .05, -.01)]],
}
RACES = {
    "human": dict(m=dict(body="man", head=.251, skin="#dfa37a", dye="#5a3a26", hair="swept", face={"gaunt": .4}), f=dict(body="woman", head=.235, skin="#e8b592", dye="#8a4f2c", hair="waves"), ear="round", iris="#4a5f66"),
    "elf": dict(m=dict(body="slim", head=.244, skin="#e6b48f", dye="#c4a05c", hair="falls", face={"gaunt": .9}), f=dict(body="woman", head=.232, skin="#ecc3a4", dye="#cdbfa8", hair="long"), ear="elf", iris="#4d6a48", height=1.04),
    "darkelf": dict(m=dict(body="slim", head=.242, skin="#5c6484", dye="#b4bcc0", hair="falls", face={"gaunt": 1.2}), f=dict(body="woman", head=.232, skin="#6a6f92", dye="#c9ccd2", hair="long"), ear="longelf", iris="#aab8cc", height=1.02, dusk=True),
    "dwarf": dict(m=dict(body="big", head=.435, skin="#d58f64", dye="#8a4a26", hair="mane", beard="long"), f=dict(body="big", head=.335, skin="#dfa07a", dye="#a3522a", hair="braids"), ear="round", iris="#2f4a52"),
    "burrow": dict(m=dict(body="slim", skin="#c06a44", dye="#57504e", hair="quills"), f=dict(body="slim", skin="#c98a5a", dye="#6b4a3a", hair="quills"), iris="#1f1716"),
}
RACE_NAMES = {"human": "Human", "elf": "Elf", "darkelf": "Dark elf", "dwarf": "Dwarf", "burrow": "Burrow folk"}


def shaped(rows, s, build, weight):
    """the torso's rings for a build: strength widens the chest and shoulders, weight fills the belly and the hips"""
    out = []
    for z, x, a, b, y in rows:
        u = (z - s.waist) / (s.shz - s.waist)  # 0 at the waist, 1 at the shoulders
        up = max(0, min(1, u * 1.25)); mid = math.exp(-((u - .12) / .42) ** 2)
        out.append((z, x * (1 + .085 * build * up + .035 * build + .27 * weight * mid + .07 * weight), a * (1 + .07 * build * up + .62 * weight * mid + .05 * weight), b * (1 + .06 * build * up + .15 * weight * mid + .05 * weight), y))
    return out


def body(race, sex, build=0.0, weight=0.0, seed=3):
    R = RACES[race][sex]; kind = R["body"]
    skel = Skel(**DWARF[sex]) if race == "dwarf" else Skel(**BURROW) if race == "burrow" else None
    rows = TORSOS.get((race, sex)) or TORSO[kind]; s = skel or Skel(); k = 1 + .15 * build + .12 * weight
    f = Figure(f"{race}-{sex}", kind, skel=skel, seed=seed, torso=shaped(rows, s, build, weight), neck={("dwarf", "m"): .095, ("dwarf", "f"): .068, ("burrow", "m"): .052, ("burrow", "f"): .046}.get((race, sex)),
               arm=k * {("dwarf", "m"): 1.25, ("dwarf", "f"): .92, ("burrow", "m"): .84, ("burrow", "f"): .76}.get((race, sex), 1), leg=(1 + .10 * build + .16 * weight) * {("dwarf", "m"): 1.35, ("dwarf", "f"): 1.18}.get((race, sex), 1),
               sh=(skel.sh if skel else {"man": .165, "slim": .147, "woman": .132}[kind]) * (1 + .065 * build + .03 * weight))
    f.arm0, f.leg0 = f.arm / k, f.leg / (1 + .10 * build + .16 * weight); f.m.fixed = True; f.race, f.sex = race, sex; f.footk = {"dwarf": 1.40 if sex == "m" else 1.15}.get(race, 1.0); f.handk = {"dwarf": 1.9 if sex == "m" else 1.55, "burrow": 1.12}.get(race, 1.10)
    f.on = dict(chest=0.0, waist=0.0, arm=0.0, fore=0.0, thigh=0.0, shin=0.0); f.hides = set(); f.worn = []
    return f


def muscle(f):
    """what stands out from the plain rings of a bare chest: (degrees round, height) to metres"""
    s = f.s; k = {"man": 1.0, "slim": .75, "big": 1.6}.get(f.kind, 0) if f.sex == "m" and f.race != "burrow" else 0
    def w(d, z):
        u = (z - s.waist) / (s.shz - s.waist); a = abs((d + 180) % 360 - 180); o = 0
        if k:
            if .58 < u < .92: o += .010 * k * max(0, 1 - abs(a - 34) / 30)
            if u < .56: o += .005 * k * max(0, 1 - abs(a - 18) / 14)
            if a < 6 and u < .95: o -= .006 * k
            if a > 172: o -= .006 * k
        return o
    return w


def bare(f, skin, hid):
    """the skin: only what no piece of clothing covers"""
    s, m = f.s, f.m; nd = lambda c: dark(c, .93); w = muscle(f); n = 20; g0 = m.grain, m.facet; m.grain, m.facet = .012, .28
    if "torso" not in hid:
        zs = [s.waist - .05] + [lerp(s.waist, s.shz, u) for u in (.02, .20, .38, .55, .62, .80, .97)] + [lerp(s.shz, s.neck, .55), s.neck - .005]
        m.on("chest").loft([[f.body.p(360 * j / n, z, w(360 * j / n, z) / f.body.hug) for j in range(n)] for z in zs], skin)
    if "arm" not in hid: bare_arms(f, skin)
    if "leg" not in hid:
        if f.race == "burrow":
            for k, sx in (("R", -1), ("L", 1)): hare_thigh(f, k, sx, skin, 0); cr.hare_leg(f, k, sx, skin)
        else: bare_legs(f, skin)
    elif f.race == "burrow":
        for k, sx in (("R", -1), ("L", 1)): cr.hare_leg(f, k, sx, skin)
    if "foot" not in hid and f.race != "burrow": feet(f, skin)
    if "hand" not in hid: f.hands(skin, fist="", scale=f.handk, tips=None)
    m.grain, m.facet = g0


def profile(f, part, plain=False):
    """the bare limb as rings hung from its joint: (how far down, half width, half depth, x, y). Clothes are grown from these, so they follow every build"""
    s = f.s; q = part[:-1]
    if q in ("uarm", "farm"):
        a = f.arm0 if plain else f.arm; u, l = s.ua, s.fa; g = 1.0 if f.sex == "m" else .92; e = l - .075 * f.handk * (.88 if f.thin < 1 else 1) * (1 if f.kind in ("man", "big") else .84) + .012
        if q == "uarm": R = [(-.064 * a, .020, .022, -.004, 0), (-.052 * a, .045, .049, -.003, 0), (-.020 * a, .068, .073, -.001, 0), (.030 * a, .074 * g, .078 * g, .003, 0), (u * .32, .066 * g, .071 * g, .002, 0), (u * .52, .060 * g, .068 * g, 0, 0), (u * .78, .049, .053, 0, 0), (u - .012 * a, .044, .047, 0, 0), (u + .020 * a, .036, .038, 0, 0)]
        else: R = [(-.036 * a, .030, .034, 0, 0), (-.008 * a, .044, .046, 0, 0), (l * .12, .050, .053, 0, 0), (l * .26, .052 * g, .056 * g, 0, 0), (l * .52, .041, .046, 0, 0), (e - .02, .028, .034, 0, 0), (e + .010, .027, .034, 0, 0)]
    else:
        a = f.leg0 if plain else f.leg; t, L = s.th, s.knee; w = 1.10 if f.sex == "f" else 1.02
        if q == "thigh": R = [(-.06 * a, .070, .084, 0, .004), (t * .06, .098 * w, .104 * w, -.004, .002), (t * .28, .095 * w, .103 * w, -.003, -.002), (t * .55, .080, .089, 0, -.004), (t * .80, .062, .069, 0, -.002), (t - .012 * a, .056, .062, 0, 0), (t + .022 * a, .044, .046, 0, 0)]
        else: R = [(-.050 * a, .038, .044, 0, -.002), (-.018 * a, .054, .060, 0, -.003), (.030 * a, .054, .058, 0, 0), (L * .20, .059, .066, .003, .008), (L * .36, .060, .068, .003, .012), (L * .58, .047, .053, 0, .012), (L - s.ankle * 1.35, .034, .040, 0, .010)]
    return [(d, x * a, y * a, ox, oy) for d, x, y, ox, oy in R]


def grow(f, part, c, off=0.0, d0=None, d1=None, puff=0.0, n=8, close=True, col=None):
    """cloth or leather on a limb: the bare limb between d0 and d1 below its joint, pushed out by `off`, and `puff` more in the middle"""
    P = profile(f, part); Q = profile(f, part, True); lo, hi = P[0][0], P[-1][0]; head, foot = d0 is not None, d1 is not None; q0 = d0 if head else Q[0][0]; q1 = d1 if foot else Q[-1][0]; d0 = d0 if head else lo; d1 = d1 if foot else hi  # (which rings are kept goes by the plain build, so every build has the same facets)
    def at(d):
        if d <= lo: return P[0]
        for a, b in zip(P, P[1:]):
            if d <= b[0]: return tuple(lerp(p, q, (d - a[0]) / (b[0] - a[0])) for p, q in zip(a, b))
        return P[-1]
    D = [d0] + [r[0] for r, q in zip(P, Q) if q0 + .012 < q[0] < q1 - .012] + [d1]; R = []
    for d in D: r = at(d); o = off + puff * max(0, math.sin(math.pi * (d - d0) / max(.01, d1 - d0))) ** .7; R.append((d, r[1] + o, r[2] + o, r[3], r[4]))
    if close:
        if head: r = at(d0); R = [(d0 + .001, r[1] - .003, r[2] - .003, r[3], r[4])] + R
        if foot: r = at(d1); R = R + [(d1 - .001, r[1] - .003, r[2] - .003, r[3], r[4])]
    f._limb(part, R, c, n=n, col=col)


def yoke(f, c, off=0.0):
    """the slope from the neck to the round of each shoulder"""
    s = f.s; r = .066 * f.arm
    for sx in (-1, 1): f.m.on("chest").tube([(sx * f.neckr * .7, .012, lerp(s.shz, s.neck, .62)), (sx * lerp(f.neckr, s.sh, .55), .010, s.shz + .024), (sx * s.sh, .004, s.shz + .004)], [f.neckr * .75 + off, r * .84 + off, r * .86 + off], c, n=8)


def bare_arms(f, c):
    yoke(f, c)
    for k in "RL": grow(f, "uarm" + k, c); grow(f, "farm" + k, c)


def bare_legs(f, c):
    for k in "RL": grow(f, "thigh" + k, c); grow(f, "shin" + k, c)


def hare_thigh(f, k, sx, c, off, puff=0.0):
    p = f.s.pivots()["thigh" + k]; q = f.leg / .86
    f.m.on("thigh" + k).loft([[p + V((sx * .008 + math.sin(2 * math.pi * j / 9) * (r * q + o), y - math.cos(2 * math.pi * j / 9) * (r * q + o) * 1.08, -d)) for j in range(9)] for d, r, y, o in ((-.05, .066, 0, off), (.04, .074, -.008, off + puff), (.12, .066, -.026, off + puff), (.18, .050, -.044, off + puff * .4), (.21, .040, -.045, off * .5))], c)


def feet(f, c):
    """bare feet: an arch, a heel and five toes"""
    s, m = f.s, f.m; k = f.footk * (.80 if f.thin < 1 else 1) * (.92 if f.sex == "f" else 1); a = f.leg
    for side in "RL":
        p = s.pivots()["shin" + side]; sx = -1 if side == "R" else 1; m.on("shin" + side); w = .043 * k; q = lambda x, y, z: V((p.x + sx * x, y, z))
        f._limb("shin" + side, [(s.knee - .13, .038 * a, .046 * a, 0, .010), (s.knee - .085, .039 * a, .047 * a, 0, .008), (s.knee - .045, .040 * a, .052 * a, 0, .004)], c)
        H = [(.070 * k, w * .66, .050 * k), (.045 * k, w * .86, .080 * k), (0, w * .92, .092 * k), (-.055 * k, w * 1.0, .066 * k), (-.115 * k, w * 1.12, .040 * k), (-.142 * k, w * 1.06, .026 * k)]
        m.loft([[q(-ww + .003, y, 0), q(ww + .005, y, 0), q(ww + .003, y, h * .55), q(ww * .42, y, h), q(-ww * .55, y, h), q(-ww * .95, y, h * .6)] for y, ww, h in H], c)
        for i in range(5):
            x = lerp(-w * .86, w * .96, i / 4); r = (.0135 if i == 0 else .0100 - .0006 * i) * k; y0 = (-.136 + .0045 * i * i * .5) * k; ln = (.036 if i == 0 else .033 - .003 * i) * k
            m.tube([q(x, y0 + .012, r * 1.05), q(x, y0 - ln * .6, r * 1.05), q(x, y0 - ln, r * .8)], [r, r * .98, r * .55], c, n=5)


def underwear(f, hid, c=LINEN):
    """linen drawers tied with a cord, and for the women a short linen top"""
    s, m = f.s, f.m; o = .008 / f.body.hug
    if "hips" not in hid:
        t = Z(f, .985); L = {"dwarf": .62}.get(f.race, .36 if f.sex == "m" else .24); a = f.leg; h0 = s.hipz; dz = s.waist - s.hipz; m.on("hips")
        seat = f.ring(h0 - .045, 0, 14); lo = [V((q.x * .62, q.y * .70, h0 - .080 * a - .034)) for q in seat]
        m.loft([lo, [V((q.x * .86, q.y * .92, h0 - .060 * a - .012)) for q in f.ring(h0 - .06, o, 14)]] + [f.ring(z, o, 14) for z in (h0 - .015, h0 + dz * .35, t)] + [f.ring(t + .002, 0, 14)], c)
        f.belt(CORD, z=Z(f, .974), h=.016, off=o + .003, bk=None)
        for sx in (-1, 1): p = f.body.p(4 * sx, Z(f, .974), o + .008); m.on("hips").tube([p, p + V((sx * .012, -.006, -.035)), p + V((sx * .016, .000, -.075))], [.004, .004, .005], CORD, n=4)
        for k, sx in (("R", -1), ("L", 1)):
            if f.race == "burrow": hare_thigh(f, k, sx, c, .006, .004); continue
            grow(f, "thigh" + k, c, off=.010 * (1.5 if f.thin == 1 else 1), d1=L * s.th)
    if f.sex == "f" and not hid & {"torso", "top"}:
        z0, z1 = Z(f, 1.150), Z(f, 1.330); zs = [z0, Z(f, 1.21), Z(f, 1.27), z1]; m.on("chest")
        m.loft([f.ring(z0, -.002, 18)] + [f.ring(z, o, 18) for z in zs] + [f.ring(z1 + .002, -.002, 18)], c)
        f.belt(dark(c, .86), z=z0 + .010, h=.022, off=o + .002, bk=None, part="chest")
        for sx in (-1, 1): shoulder_strap(f, sx, z1, c)


def shoulder_strap(f, sx, z1, c):
    top = Z(f, 1.432); P = [(36, z1 - .012, .007), (44, lerp(z1, top, .55), .006), (62, top, .008), (100, top + .004, .010), (136, top - .004, .008), (150, lerp(z1, top, .5), .006), (152, z1 - .012, .007)]
    pts = [f.body.p(sx * d, z, o / f.body.hug) for d, z, o in P]; nor = [f.body.n(sx * d, z) + V((0, 0, .9 if 1 < i < 5 else .1)) for i, (d, z, o) in enumerate(P)]
    f.m.on("chest").lock(pts, nor, [.026] * len(pts), [.005] * len(pts), c)


HAIRS = {
    "none": lambda h, c: None,
    "cropped": lambda h, c: hr.crop(h, c, .5),
    "swept": lambda h, c: (hr.crown(h, c, sweep=.6, up=.5, big=1.35), ),
    "spikes": lambda h, c: hr.crown(h, c, sweep=.2, up=1.1, big=1.5, wide=44),
    "forelock": lambda h, c: (hr.crown(h, c, sweep=1.2, up=.35, big=1.45), hr.forelock(h, c, -1)),
    "curls": lambda h, c: hr.curly(h, c, length=-9),
    "topknot": lambda h, c: (hr.swept(h, c, vol=1.5, knot=((0, 9.5, 21), 2.2, [(-3, 13, 24), (-4, 16, 25)], 4.6, "#4a2519", .6)), hr.mane(h, c, -10, spread=190, start=30, over=2.5, vol=1.3, jag=5, w=9.4)),
    "mohawk": lambda h, c: (hr.strip(h, c, mix(h.skin, c, .35), wide=19, vol=1.9, n=3, front=30), hr.mane(h, c, -14, spread=70, n=5, start=40, over=2.0, w=9, vol=1.6, jag=3)),
    "falls": lambda h, c: (hr.falls(h, c, length=-13, frontlen=-14, vol=1.7, fwd=2.0, over=4.0, jag=6, a0=46, part=-6, w=9.8), hr.waves(h, c, -15, over=4.0, curl=.7, n=8, a0=112)),
    "waves": lambda h, c: (hr.falls(h, c, length=-13, wave=.8, vol=2.0, over=4.0, frontlen=-6, jag=5, a0=44, spread=200, part=12, w=9.8), hr.waves(h, c, -17, over=4.5, curl=2.8, n=13, a0=70)),
    "long": lambda h, c: (hr.falls(h, c, length=-26, frontlen=-17, vol=1.6, w=10.6, back=9.6, over=1.6, jag=1.5, flare=1.6, a0=50, spread=196, x=10.0, part=16), ),
    "mane": lambda h, c: (hr.swept(h, c, vol=1.7, wide=66, front=33, quiff=1.3), hr.mane(h, c, -5, spread=138, start=40, over=2, vol=2.0, jag=4, flare=1.6)),
    "braids": lambda h, c: (hr.falls(h, c, length=-1, frontlen=0, vol=1.7, w=9.8, over=.6, jag=1.5, a0=46, part=0, spread=190), [hr.braid(h, c, (sx * 9.4, -3.5, 5), (sx * 9.0, -12.5, -19 if h.w < 1.05 else -9), w=5.0, n=7) for sx in (-1, 1)]),
    "bun": lambda h, c: hr.swept(h, c, vol=1.5, knot=((0, 11, 15), 3.6, None, 5.0)),
}
BEARDS = {
    "none": lambda h, c: None,
    "short": lambda h, c: h.beard(c, length=3.4, width=5.6, fwd=.8, tip=.6, rows=2),
    "pointed": lambda h, c: h.beard(c, length=10, width=7.4, fwd=2.0, tip=.34),
    "square": lambda h, c: h.beard(c, length=8.5, width=8.0, fwd=2.0, flat=True, tip=.80, rows=3),
    "curly": lambda h, c: h.beard(c, length=13, width=9.0, fwd=2.6, tip=.36, rows=5, style="tufts"),
    "long": lambda h, c: h.beard(c, length=17, width=8.4, fwd=2.6, tip=.18, rows=5) if h.w <= 1.1 else (h.beard(c, length=17, width=11.8, fwd=4.0, tip=.34, rows=5, style="tiers", stache=False), h.stache(light(c, .10), droop=5.5, w=4.6, reach=9.0)),
}


def face(f, look, hid):
    R = RACES[f.race]; S = R[f.sex]; sk = look["skin"]; dye = look["dye"]; ir = look.get("iris") or R["iris"]
    if f.race == "burrow":
        fem = f.sex == "f"; cr.burrow_head(f, sk, light(sk, .32 if fem else .22), dye, light(mix(sk, "#e07a68", .5), .05), size=.95 if fem else 1.0, hair="hair" not in hid)
        r = f.neckr; s = f.s; f.m.on("head").loft([[V((math.sin(a) * r, .0 - math.cos(a) * r, z)) for a in (2 * math.pi * j / 8 for j in range(8))] for z in (s.neck - .06, s.neck + .06)], sk); return None
    ear = None if "ears" in hid else R["ear"]; dusk = R.get("dusk"); br = look.get("brow") or (dark(dye, .62) if not dusk else "#8d94a6")
    if f.sex == "f": h = Head(f, S["head"], {"woman": 1}, skin=sk, ear=ear, iris=ir, eye=1.25, stern=.85, lash=True, lip=mix(sk, "#a0424a", .52) if not dusk else "#4a4468", browk=.68, soft=.42, brow=br, width=1.10 if f.race == "dwarf" else 1.0, **(dict(rosy="#4a5070") if dusk else {}))
    elif f.race == "dwarf": h = Head(f, S["head"], face="broad", morph={"heavy": 1.2, "bignose": 1.2, "block": 1}, skin=sk, width=1.12, iris=ir, brow=br, browk=1.8, nose=mix(sk, "#c94a34", .45), drop=-.025, fwd=.045, ear=ear, earsize=1.45, stern=1.0, rosy="#d0583c")
    else: h = Head(f, S["head"], S["face"], skin=sk, ear=ear, iris=ir, brow=br, browk=1.1, eye=1.22, stern=.95, **(dict(rosy="#4a5070", lip="#454b68") if dusk else {}))
    if "hair" not in hid: HAIRS[look["hair"]](h, dye)
    elif "fronts" in hid: hr.fronts(h, dye, -8, w=5.0)
    elif look["hair"] in ("long", "falls", "waves", "mane", "topknot", "braids"): hr.mane(h, dye, -10, spread=190, start=6, vol=.6, over=2, w=9.6, back=8.6, jag=5)
    if f.sex == "m": BEARDS[look.get("beard") or "none"](h, dye)
    return h


def base(race, sex, wear=(), build=0.0, weight=0.0, height=1.0, dyes=None, pose=True, **look):
    import wardrobe as W
    f = body(race, sex, build, weight); R = RACES[race]; S = R[sex]; look = {**dict(skin=S["skin"], dye=S["dye"], hair=S["hair"], beard=S.get("beard")), **{k: v for k, v in look.items() if v is not None}}
    P = sorted((W.WEAR[n] for n in wear), key=lambda p: p.layer); hid = set().union(*[p.hides for p in P]) if P else set(); f.hides = hid
    bare(f, look["skin"], hid); underwear(f, hid)
    if "hips" not in hid: f.on["thigh"] = .014
    f.wears = set(wear)
    if race == "burrow":
        T = [(0, .10, .50), (0, .20, .42), (0, .32, .30), (0, .43, .18), (.02, .55, .11), (.06, .67, .09), (.10, .76, .13), (.12, .79, .19)]; f.m.on("hips").tube(T, [.050, .050, .046, .040, .034, .027, .018, .003], lambda i, j: look["skin"] if (i + j) % 2 else dark(look["skin"], .85), n=7)
    h = face(f, look, hid); f.head = h
    for p in P:
        f.m.rng = random.Random(zlib.crc32(p.name.encode())); p.fn(f, (dyes or {}).get(p.name) or p.dye); f.worn.append(p.name)
    f.size = height * R.get("height", 1.0)
    if pose: idle(f)
    return f


def idle(f):
    if f.race == "burrow": f.pose = {"chest": (7, 0, -6), "head": (-5, 0, 14), "uarmR": (2, 22, 0), "farmR": (-44, 0, -14), "uarmL": (-4, -20, 0), "farmL": (-34, 0, 14), "thighR": (0, 5, -10), "shinR": (0, -5, 0), "thighL": (0, -5, 10), "shinL": (0, 5, 0)}
    elif f.race == "dwarf": stand(f, R=(27, 0, 34, 10), L=(27, 0, 30, 0), wide=5, turn=14, yaw=6, ease=.5)
    elif f.sex == "f": stand(f, R=(18, -2, 22, 14), L=(16, 4, 20, 0), wide=.8, turn=9, free="L", yaw=8, head=(0, 0, 2))
    else: stand(f, R=(21, 0, 24, 14), L=(20, 3, 22, 0), wide=2.2, turn=11, free="R", yaw=8, head=(0, 0, 0))


def spec(t):
    """"elf-f:shirt+kilt:build=.5,hair=waves" as a figure"""
    P = t.split(":"); race, sex = P[0].split("-"); wear = [w for w in (P[1].split("+") if len(P) > 1 else []) if w]; kw = {}
    for q in (P[2].split(",") if len(P) > 2 and P[2] else []):
        k, v = q.split("="); kw[k] = float(v) if k in ("build", "weight", "height") else v
    return base(race, sex, wear, **kw)
