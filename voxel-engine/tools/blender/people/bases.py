"""
The base people players start from: one man and one woman of each race in plain linen underclothes. Every number that a
player can change goes in through `look`, and everything a person wears is a separate piece from wardrobe.py.

    base("elf", "f", skin="#e2b893", hair="waves", dye="#7f7b8c", build=.4, weight=.1, height=1.03, wear=["shirt", "kilt"])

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
from shapes import SHAPES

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
    "human": dict(m=dict(body="man", head=.251, skin="#d39a6a", dye="#4a3022", hair="tousled", beard="trim", face={"gaunt": .4}), f=dict(body="woman", head=.235, skin="#dba274", dye="#634026", hair="bob"), ear="round", iris="#33211a"),
    "elf": dict(m=dict(body="slim", head=.244, skin="#e2b893", dye="#bfc1c6", hair="elflong", iris="#5b7a8e", face={"gaunt": .9}), f=dict(body="woman", head=.232, skin="#dcaa7c", dye="#cfa45a", iris="#3f6d62", hair="elfqueen"), ear="reach", iris="#4a7c98"),
    "darkelf": dict(m=dict(body="slim", head=.242, skin="#5c6484", dye="#b4bcc0", hair="elflong", face={"gaunt": 1.2}), f=dict(body="woman", head=.232, skin="#6a6f92", dye="#c9ccd2", hair="elfqueen"), ear="reach", iris="#aab8cc", dusk=True),
    "dwarf": dict(m=dict(body="big", head=.435, skin="#d99a70", dye="#7e7f82", hair="greybob", beard="braided"), f=dict(body="big", head=.335, skin="#c98c58", dye="#5c3a24", hair="fourbraids"), ear="round", iris="#2c1c14"),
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
    k, q = 1 + .15 * build + .12 * weight, 1 + .10 * build + .16 * weight; S = SHAPES.get((race, sex)); kind = RACES[race][sex]["body"]
    if S:
        H = S["H"]; h = lambda n: S[n] * H; hk = {"dwarf": 1.16 if sex == "m" else 1.10}.get(race, 1.10 if sex == "m" else 1.02); reach = .087 * hk * (.88 if race != "dwarf" else 1) * (1 if sex == "m" and race != "elf" and race != "darkelf" else .84)
        s = Skel(waist=h("waist"), neck=h("chin") - .012, sh=h("sh"), shz=h("shz"), ua=(S["elbow"] - S["sh"]) * H, fa=(S["tip"] - S["elbow"]) * H - reach, hip=h("hip"), hipz=h("hipz"), th=(S["hipz"] - S["knee"]) * H, ankle=.045 * H)
        rows = [(z * H, x * H, a * H, b * H, 0) for z, x, a, b in S["torso"]]
        f = Figure(f"{race}-{sex}", kind, skel=s, seed=seed, torso=shaped(rows, s, build, weight), neck=S["neck"] * H, thin=1.0 if race == "dwarf" else .72, sh=s.sh * (1 + .065 * build + .03 * weight))
        f.arm, f.leg = S["arm"][1] * H / .066 * k, S["leg"][1][1] * H / .098 * q; f.shape = S; f.footk = 1.0; f.handk = hk
    else:
        skel = Skel(**BURROW); f = Figure(f"{race}-{sex}", kind, skel=skel, seed=seed, torso=shaped(TORSOS[(race, sex)], skel, build, weight), neck={"m": .052, "f": .046}[sex], arm=k * {"m": .84, "f": .76}[sex], leg=q, sh=skel.sh * (1 + .065 * build + .03 * weight)); f.shape = None; f.footk = 1.0; f.handk = 1.12
    f.arm0, f.leg0 = f.arm / k, f.leg / q; f.m.fixed = True; f.race, f.sex = race, sex
    f.form = muscle(f); f.on = dict(chest=0.0, waist=0.0, arm=0.0, fore=0.0, thigh=0.0, shin=0.0); f.hides = set(); f.worn = []; f.flat = False
    return f


def muscle(f):
    """what stands out from the plain rings of the chest and back: (degrees round, height) to metres"""
    s = f.s; H = f.shape["H"] / 1.76 if f.shape else .75; k = {"man": 1.0, "slim": .72, "big": 1.25}.get(f.kind, .5) if f.sex == "m" else .42
    if f.race == "burrow": k = .3
    b = lambda x, c, w: max(0, 1 - abs(x - c) / w)
    def w(d, z):
        u = (z - s.waist) / (s.shz - s.waist); a = abs((d + 180) % 360 - 180); o = 0
        if f.sex == "m":  # the breast: two plates with a hard lower edge, and the belly under them
            if .60 < u < 1.0 and 5 < a < 70: o += .013 * (1 if u < .84 else .5) * min(1, (70 - a) / 22)
            if u < .56 and 8 < a < 32: o += .005
        if a < 6 and u < .95: o -= .007
        if u < .62: o += .005 * b(a, 62, 24)  # the flank
        o += .008 * b(a, 112, 28) * b(u, .72, .30)  # under the arm, down the side of the back
        o += .011 * b(a, 142, 26) * b(u, .84, .26)  # the shoulder blade
        if a > 170: o -= .009  # the spine
        return o * k * H
    return w


def bare(f, skin, hid):
    """the skin: only what no piece of clothing covers"""
    s, m = f.s, f.m; nd = lambda c: dark(c, .93); w = f.form; n = 24; g0 = m.grain, m.facet; m.grain, m.facet = .030, .55
    if "torso" not in hid:
        zs = [s.waist - .05] + [lerp(s.waist, s.shz, u) for u in (.02, .20, .38, .56, .62, .80, .97)] + [lerp(s.shz, s.neck, .55), max(s.neck - .038, lerp(s.shz, s.neck, .60))]
        turn = [.5 * (i % 2) for i in range(len(zs))]; m.on("chest").loft([[f.body.p(360 * (j + t) / n, z, w(360 * (j + t) / n, z) / f.body.hug) for j in range(n)] for z, t in zip(zs, turn)], skin, turn=turn)
    if "arm" not in hid: bare_arms(f, skin)
    if "leg" not in hid:
        if f.race == "burrow":
            for k, sx in (("R", -1), ("L", 1)): hare_thigh(f, k, sx, skin, 0); cr.hare_leg(f, k, sx, skin)
        else: bare_legs(f, skin)
    elif f.race == "burrow":
        for k, sx in (("R", -1), ("L", 1)): cr.hare_leg(f, k, sx, skin)
    if "foot" not in hid and f.race != "burrow": feet(f, skin)
    if "hand" not in hid: f.hands(skin, fist="", scale=f.handk, tips=None, flat=f.flat)
    m.grain, m.facet = g0


def wrist(f): return f.s.fa - .075 * f.handk * (.88 if f.thin < 1 else 1) * (1 if f.kind in ("man", "big") else .84) + .012  # how far below the elbow the hand begins


def at_height(R, z):
    for a, b in zip(R, R[1:]):
        if b[0] <= z <= a[0]: t = (z - b[0]) / (a[0] - b[0]); return tuple(lerp(p, q, t) for p, q in zip(b, a))
    return R[-1]


def profile(f, part, plain=False):
    """the bare limb as rings hung from its joint: (how far down, half width, half depth, x, y). Clothes are grown from these, so they follow every build"""
    s = f.s; q = part[:-1]
    if f.shape:
        S = f.shape; H = S["H"]
        if q in ("uarm", "farm"):
            k = 1 if plain else f.arm / f.arm0; d, r, e, fo, w = (x * H * k for x in S["arm"]); u = s.ua; W = wrist(f)
            if q == "uarm": return [(-.95 * d, d * .30, d * .32, -.004, 0), (-.72 * d, d * .68, d * .70, -.003, 0), (-.25 * d, d * .97, d * 1.0, -.001, 0), (.45 * d, d * 1.0, d * 1.02, 0, 0), (u * .36, lerp(d, r, .7), lerp(d, r, .7) * 1.04, 0, 0), (u * .58, r, r * 1.07, 0, 0), (u * .82, lerp(r, e, .65), lerp(r, e, .65) * 1.05, 0, 0), (u - .012 * k, e, e * 1.05, 0, 0), (u + .4 * e, e * .82, e * .86, 0, 0)]
            return [(-.55 * e, e * .66, e * .72, 0, 0), (-.12 * e, e * .98, e * 1.03, 0, 0), (W * .20, lerp(e, fo, .8), lerp(e, fo, .8) * 1.05, 0, 0), (W * .36, fo, fo * 1.07, 0, 0), (W * .66, lerp(fo, w, .5), lerp(fo, w, .5) * 1.10, 0, 0), (W - .018, w, w * 1.18, 0, 0), (W + .012, w * .96, w * 1.16, 0, 0)]
        k = 1 if plain else f.leg / f.leg0; R = [(z * H, x * H * k, y * H * k, 0, o * H) for z, x, y, o in S["leg"]]; kn = s.knee
        if q == "thigh":
            A = [r for r in R if r[0] > kn + .02]; e = at_height(R, kn); top = A[0]
            return [(s.hipz - top[0] - top[1] * .75, top[1] * .74, top[2] * .84, 0, top[4])] + [(s.hipz - z, x, y, ox, oy) for z, x, y, ox, oy in A] + [(s.th - .008, e[1] * .99, e[2] * .99, 0, e[4]), (s.th + e[1] * .5, e[1] * .80, e[2] * .80, 0, e[4])]
        B = [r for r in R if r[0] < kn - .02]; e = at_height(R, kn); u = at_height(R, kn + e[1] * .35)
        return [(-e[1] * .85, u[1] * .72, u[2] * .74, 0, u[4]), (-e[1] * .35, u[1] * .98, u[2] * .98, 0, u[4]), (.004, e[1], e[2], 0, e[4])] + [(kn - z, x, y, ox, oy) for z, x, y, ox, oy in B]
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


def arm(f, k, c, off=0.0, end=None, puff=0.0, col=None, n=10, fore=True, crumple=0.0):
    """the shoulder and the arm as one skin: it leaves the chest along the collarbone, the breast, the armpit and the shoulder blade, rounds the shoulder and
    runs unbroken over the elbow. `end`: how far below the shoulder's joint it stops (a short sleeve), or (with `fore`) below the elbow's"""
    s = f.s; sx = -1 if k == "R" else 1; J = s.pivots()["uarm" + k]; H = f.shape["H"] / 1.76 if f.shape else .72; U, F = "uarm" + k, "farm" + k; P = profile(f, U); Q = profile(f, F); D = P[2][1] + off * .9; ho = off / f.body.hug - .004
    def at(L, d):
        for a, b in zip(L, L[1:]):
            if d <= b[0]: t = max(0, (d - a[0]) / (b[0] - a[0])); return tuple(lerp(p, q, t) for p, q in zip(a, b))
        return L[-1]
    zn = s.neck - s.shz; g = lambda d, z: f.body.p(sx * d, s.shz + z, ho + .45 * f.form(d, s.shz + z) / f.body.hug)
    A = [g(90, zn * .60), g(60, zn * .34), g(43, -.012 * H), g(42, -.055 * H), g(58, -.098 * H), g(90, -.128 * H), g(120, -.110 * H), g(140, -.066 * H), g(143, -.012 * H), g(122, zn * .36)]
    q = lambda x, y, d: J + V((sx * x * D, y * D, -d * D))
    B = [q(-.05, .06, -.90), q(-.08, -.62, -.56), q(-.16, -1.02, -.02), q(-.28, -1.0, .62), q(-.42, -.62, 1.22), q(-.46, 0, 1.52), q(-.42, .66, 1.30), q(-.28, 1.04, .66), q(-.16, 1.06, -.02), q(-.08, .72, -.54)]; h = ("chest", U); bb = ["chest", "chest", "chest", h, h, "chest", h, h, "chest", "chest"]
    C = [q(.90, 0, .16), q(.78, -.64, .22), q(.32, -1.06, .42), q(-.30, -.98, .98), q(-.66, -.56, 1.48), q(-.74, 0, 1.66), q(-.66, .56, 1.50), q(-.30, 1.0, 1.02), q(.32, 1.08, .46), q(.78, .68, .22)]
    turn = [0, 0, 0]
    def ring(p, r, o, bulge=0.0, flat=False):
        d, rx, ry, ox, oy = r; Q = []; i = len(turn); t = .5 * (i % 2) if not flat else turn[-1]; turn.append(t)
        for j in range(n): a = 2 * math.pi * (j + t + (.28 * crease(i, j, 7) if crumple and not flat else 0)) / n; w = bulge * max(0, math.cos(a)) + (max(-o * .6, crumple * crease(i, j)) if not flat else 0); Q.append(p + V((sx * (ox + math.cos(a) * (rx + o + w)), oy - math.sin(a) * (ry + o + w), -d + (.10 * D * crease(i, j, 9) if crumple and not flat else 0))))
        return Q
    u = s.ua; R, bones = [A, B, C], ["chest", bb, U]; d0 = 2.0 * D; dp = 2.0 * profile(f, U, True)[2][1]; stop = end if end is not None and not fore else None
    for i, t in enumerate((0, .30, .56, .80)):
        d = lerp(d0, u, t)
        if stop is not None and lerp(dp, u, t) > stop - .012: break  # (goes by the plain build, so every build has the same facets)
        if stop is not None: d = min(d, stop - .004)
        r = list(at(P, d)); m = (1.04, .98, 1.05, 1.0)[i]; r[1] *= m; r[2] *= m; r[4] += (0, -.003, -.004, 0)[i] * H; R.append(ring(J, r, off + puff * min(1, .5 + t))); bones.append(U)
    if stop is not None:
        r = at(P, stop); R += [ring(J, r, off + puff), ring(J, (stop - .001,) + tuple(r[1:]), off + puff - .004, flat=True)]; bones += [U, U]
    else:
        K = s.pivots()[F]; e = at(Q, 0); R.append(ring(K, (0.0, e[1], e[2] * 1.04, 0, .002 * H), off + puff * .7)); bones.append((U, F)); W = end if end is not None else Q[-1][0]
        for t, w in ((.16, .004), (.32, .005), (.58, .002), (.84, 0), (1, 0)):
            d = W * t; r = list(at(Q, d)); R.append(ring(K, r, off + puff * .8 * (1 - t) ** .5, w * H)); bones.append(F)
    f.m.on("chest").weld(R, bones, col or c, turn=turn, k=.13 if crumple else None)


def bare_arms(f, c):
    for k in "RL": arm(f, k, c)


def leg(f, k, c, off=0.0, end=None, puff=0.0, col=None, n=10, crumple=0.0):
    """the leg as one skin over the knee: from the hip to the ankle, or to `end` below the knee. crumple: how deep (m) the cloth folds, most round the knee"""
    s = f.s; sx = -1 if k == "R" else 1; T, S = "thigh" + k, "shin" + k; P, Q = profile(f, T), profile(f, S); p, q = s.pivots()[T], s.pivots()[S]; R, B = [], []; H = f.shape["H"] / 1.76
    turn = []
    def ring(o, r, e, kn=0.0):
        d, rx, ry, ox, oy = r; i = len(turn); t = .5 * (i % 2); turn.append(t); Q = []; near = max(.35, 1 - abs(o.z - d - s.knee + .02 * H) / (.17 * H))
        wob = .30 if crumple and 0 < i else 0
        for j in range(n): a = 2 * math.pi * (j + .5 + t + wob * crease(i, j, 7)) / n; w = e + max(-e * .7, crumple * near * crease(i, j, 3)); Q.append(o + V((sx * (ox + math.sin(a) * (rx + w)), oy - math.cos(a) * (ry + w) - kn * max(0, math.cos(a)) ** 4, -d + (wob * .045 * H * crease(i, j, 9)))))
        return Q
    P, Q = P[:-2], Q[2:]; m = len(P) + len(Q)
    for i, r in enumerate(P): R.append(ring(p, r, off + puff * math.sin(math.pi * i / m))); B.append(T)
    e = Q[0]; R.append(ring(q, (0.0,) + tuple(e[1:]), off + puff * .8, .007 * H)); B.append((T, S)); W = end if end is not None else Q[-1][0]; last = None
    for i, r in enumerate(Q[1:]):
        if r[0] > W - .012 and i < len(Q) - 2: break
        if r[0] <= W: R.append(ring(q, r, off + puff * max(0, math.sin(math.pi * (len(P) + 1 + i) / m)))); B.append(S)
    if end is not None:
        a = next(((a, b) for a, b in zip(Q, Q[1:]) if b[0] >= W), (Q[-2], Q[-1])); t = max(0, (W - a[0][0]) / (a[1][0] - a[0][0])); r = tuple(lerp(x, y, t) for x, y in zip(*a)); R.append(ring(q, r, off + puff * .5)); B.append(S)
    f.m.on(T).weld(R, B, col or c, cap=(True, True), turn=turn, k=.13 if crumple else None)


def bare_legs(f, c):
    for k in "RL": leg(f, k, c)


def hare_thigh(f, k, sx, c, off, puff=0.0):
    p = f.s.pivots()["thigh" + k]; q = f.leg / .86
    f.m.on("thigh" + k).loft([[p + V((sx * .008 + math.sin(2 * math.pi * j / 9) * (r * q + o), y - math.cos(2 * math.pi * j / 9) * (r * q + o) * 1.08, -d)) for j in range(9)] for d, r, y, o in ((-.05, .066, 0, off), (.04, .074, -.008, off + puff), (.12, .066, -.026, off + puff), (.18, .050, -.044, off + puff * .4), (.21, .040, -.045, off * .5))], c)


def feet(f, c):
    """bare feet: an arch, a heel and five toes"""
    s, m = f.s, f.m; T, E, W = (v * f.shape["H"] for v in f.shape["foot"]); T *= .93; E *= .84; W *= .84; P = profile(f, "shinL")[-1]
    for side in "RL":
        p = s.pivots()["shin" + side]; sx = -1 if side == "R" else 1; m.on("shin" + side); q = lambda x, y, z: V((p.x + sx * x, y, z)); y1 = P[4]; hi = s.knee - P[0]
        f._limb("shin" + side, [(P[0] - .012, P[1], P[2], 0, y1), (s.knee - hi * .72, P[1] * 1.04, P[2] * 1.06, 0, y1), (s.knee - hi * .42, P[1] * 1.12, P[2] * 1.20, 0, y1 - .004)], c)
        H = [(E, W * .62, hi * .34), (E * .62, W * .80, hi * .62), (y1 - P[2] * .9, W * .86, hi * .66), (-T * .40, W * .96, hi * .40), (-T * .66, W * 1.08, hi * .26), (-T * .80, W * 1.02, hi * .18)]
        m.loft([[q(-ww + .003, y, 0), q(ww + .005, y, 0), q(ww + .003, y, h * .55), q(ww * .42, y, h), q(-ww * .55, y, h), q(-ww * .95, y, h * .6)] for y, ww, h in H], c)
        for i in range(5):
            x = lerp(-W * .84, W * .94, i / 4); r = W * (.29 if i == 0 else .215 - .013 * i); y0 = -T * (.78 - .011 * i * i); ln = T * (.22 if i == 0 else .20 - .018 * i)
            m.tube([q(x, y0 + .012, r * 1.05), q(x, y0 - ln * .6, r * 1.05), q(x, y0 - ln, r * .8)], [r, r * .98, r * .55], c, n=5)


def seat_of(f, off):
    """the rings under the hips of anything with two legs, drawn in to a narrow bridge at the crotch"""
    H = f.shape["H"]; c = f.shape["crotch"] * H; q = lambda x, y, z, t=0: [V((p.x * x, p.y * y, z)) for p in f.ring(max(z, f.s.hipz - .01 * H), off, 14, spin=180 / 14 * t)]
    return [q(.16, .55, c), q(.52, .86, c + .012 * H, 1), q(.90, .98, c + .034 * H), q(1, 1, c + .062 * H, 1)]


def underwear(f, hid, c=LINEN):
    """linen drawers tied with a cord, and for the women a short linen top"""
    s, m = f.s, f.m; o = .008 / f.body.hug
    if "hips" not in hid:
        t = Z(f, .985); L = {"dwarf": .62}.get(f.race, .36 if f.sex == "m" else .24); m.on("hips")
        m.loft(seat_of(f, o) + [f.ring(t, o, 14), f.ring(t + .002, 0, 14)], c, turn=[0, .5, 0, .5, 0, 0])
        f.belt(CORD, z=Z(f, .974), h=.016, off=o + .003, bk=None)
        if "top" not in hid:  # (the ends of the cord go under a tunic)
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
    "bob": hr.layered,
    "elflong": hr.parted,
    "elfqueen": lambda h, c, top=True: hr.parted(h, c, True, top),
    "tousled": hr.shorn,
    "fourbraids": hr.ropes,
    "greybob": hr.greylocks,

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
PLANED = {"bob", "elflong", "elfqueen", "tousled", "greybob", "fourbraids"}  # (these know how to leave the crown out under a hat)


def _braided_beard(h, c):
    """a broad pointed beard in big planes, a heavy moustache sweeping down over it and a ringed braid at each side"""
    m = h.m.on("head"); hr.helm(h, [(-3, 10.4, -10.6, 6), (1, 10.6, -10.8, 6), (6, 9.8, -10.6, 6), (10, 9.2, -10.0, 6), (16, 8.9, -9.8, 6)], dark(c, .93), [(44, -3.6), (62, -2.4), (84, 1.0), (92, 3.4)], [(44, 3.2), (58, 7.0), (68, 13.0), (80, 15.6), (92, 15.0)], a=(44, 88), n=4, rows=4, t=1.8, rough=.35, k=.10)
    hr.helm(h, [(-3, 10.4, -10.6, 6), (1, 10.6, -10.8, 6), (6, 9.8, -10.6, 6), (10, 9.2, -10.0, 6), (16, 8.9, -9.8, 6)], dark(c, .93), [(-92, 3.4), (-84, 1.0), (-62, -2.4), (-44, -3.6)], [(-92, 15.0), (-80, 15.6), (-68, 13.0), (-58, 7.0), (-44, 3.2)], a=(-88, -44), n=4, rows=4, t=1.8, rough=.35, k=.10)
    R = [(3.6, 4.6, -10.6), (.4, 6.6, -12.0), (-4.0, 7.0, -13.0), (-8.6, 5.6, -13.4), (-12.4, 2.8, -13.2), (-15.2, .2, -12.8)]; n = 6  # the beard: (height, half width, how far forward)
    G = [[h.g((w * u * (1 if (i + j) % 2 else .94), y + 4.2 * abs(u) ** 1.8 * min(1, w / 5) - (.5 if (i + j) % 2 else 0), z + 1.6 * abs(u) ** 2 * (i > 0))) for j, u in enumerate(2 * q / n - 1 for q in range(n + 1))] for i, (z, w, y) in enumerate(R)]
    m.sheet(G, 2.6 * h.k, lambda i, j: m.tint(dark(c, 1.10 - .05 * i), .10), away=lambda p: V((0, -1, 0)), k=.03)
    nb = h.P["nb"].z
    for sx in (1, -1):
        P = [(sx * -.2, -10.9, nb - 1.3), (sx * 3.2, -10.9, nb - 1.2), (sx * 7.0, -9.4, nb - 4.0), (sx * 10.2, -8.0, nb - 8.2)]
        hr.rope(h, P, [V((sx * .1, -1, .35)), V((sx * .25, -1, .3)), V((sx * .5, -1, .2)), V((sx * .7, -1, 0))], [.9, 1.9, 2.3, .4], [1.0, 1.9, 1.8, .3], light(c, .10), n=8, k=.05)
        hr.plait(h, [(sx * 9.4, -7.2, -.6), (sx * 9.2, -10.6, -6), (sx * 8.6, -12.2, -11.4)], 5.2, 9, c, band="#a8743a", tail=4.2, deep=1.0)


def _trim(h, c):
    """a short beard along the jaw, a chin tuft up to the lip and a moustache that runs down into it"""
    m = h.m.on("head"); h.close_beard(c, off=.9); P = h.P; mo = P["mo"]; nb = P["nb"].z
    for sx in (1, -1):
        L = [(0, mo.y - .35, nb - .55), (1.9, -10.35, nb - .75), (3.0, -9.75, mo.z - .2), (3.5, -9.35, mo.z - 2.6)]
        m.lock([h.g(p, sx) for p in L], [V((0, -1, .2)), V((sx * .2, -1, .2)), V((sx * .5, -1, 0)), V((sx * .5, -1, 0))], [q * h.k for q in (1.35, 1.7, 1.45, 1.2)], [q * h.k for q in (.55, .75, .6, .25)], m.tint(c, .03), k=.04)
    m.lock([h.g((0, P["lb"].y - .1, mo.z - 1.7)), h.g((0, P["c2"].y - .05, mo.z - 2.9)), h.g((0, P["c2"].y + .15, mo.z - 4.4))], V((0, -1, 0)), [2.2 * h.k, 4.4 * h.k, 3.0 * h.k], [.4 * h.k, .8 * h.k, .5 * h.k], m.tint(c, .03), k=.04)


BEARDS = {
    "trim": _trim,
    "braided": _braided_beard,

    "none": lambda h, c: None,
    "short": lambda h, c: h.beard(c, length=3.4, width=5.6, fwd=.8, tip=.6, rows=2),
    "pointed": lambda h, c: h.beard(c, length=10, width=7.4, fwd=2.0, tip=.34),
    "square": lambda h, c: h.beard(c, length=8.5, width=8.0, fwd=2.0, flat=True, tip=.80, rows=3),
    "curly": lambda h, c: h.beard(c, length=13, width=9.0, fwd=2.6, tip=.36, rows=5, style="tufts"),
    "long": lambda h, c: h.beard(c, length=17, width=8.4, fwd=2.6, tip=.18, rows=5) if h.w <= 1.1 else (h.beard(c, length=17, width=11.8, fwd=4.0, tip=.34, rows=5, style="tiers", stache=False), h.stache(light(c, .10), droop=5.5, w=4.6, reach=9.0)),
}


# the faces of the turnaround pictures, in face units (the head is 25 high): heights of the eyes, brows, nose and mouth over the chin; half widths of the
# cheekbones, jaw, chin, nose and mouth (mw); how far out the eyes sit, their half width and half height; how thick the brow, how far the nose stands out
VISAGE = {
    ("human", "m"): dict(eye=12.3, brow=14.4, nose=7.6, mouth=5.0, cheek=7.3, jaw=5.3, chin=2.8, wing=1.95, mw=2.6, ex=3.5, ew=1.62, eh=.92, bt=1.12, tilt=.30, out=.3, heavy=.5),
    ("human", "f"): dict(eye=11.6, brow=13.8, nose=6.7, mouth=4.3, cheek=7.4, jaw=4.3, chin=1.9, wing=1.35, mw=2.75, ex=3.9, ew=2.05, eh=1.16, bt=.80, out=-.1, heavy=0),
    ("elf", "m"): dict(eye=12.4, brow=14.0, nose=6.7, mouth=4.5, cheek=7.4, jaw=4.7, chin=2.4, wing=1.45, mw=2.95, ex=3.9, ew=1.85, eh=.84, bt=.72, out=.4, heavy=.1),
    ("elf", "f"): dict(eye=12.2, brow=14.3, nose=7.0, mouth=4.5, cheek=7.3, jaw=4.0, chin=1.7, wing=1.2, mw=2.7, ex=4.0, ew=2.05, eh=1.14, bt=.62, out=-.1, heavy=0),
    ("dwarf", "m"): dict(eye=11.4, brow=13.6, nose=6.4, mouth=4.0, cheek=8.6, jaw=7.0, chin=3.8, wing=3.2, mw=3.0, ex=4.2, ew=1.75, eh=1.05, bt=1.75, tilt=.75, out=1.9, heavy=1.0, eardrop=.7, age=1.0),
    ("dwarf", "f"): dict(eye=11.7, brow=13.9, nose=6.9, mouth=4.5, cheek=8.2, jaw=6.9, chin=3.7, wing=2.45, mw=3.2, ex=4.1, ew=1.75, eh=1.0, bt=1.30, tilt=.80, out=.6, heavy=.9, eardrop=.7, age=.75),
}


def face(f, look, hid):
    R = RACES[f.race]; S = dict(R[f.sex], head=f.shape["head"] * f.shape["H"] if f.shape else 0); sk = look["skin"]; dye = look["dye"]; ir = look.get("iris") or S.get("iris") or R["iris"]
    if f.race == "burrow":
        fem = f.sex == "f"; cr.burrow_head(f, sk, light(sk, .32 if fem else .22), dye, light(mix(sk, "#e07a68", .5), .05), size=.95 if fem else 1.0, hair="hair" not in hid)
        r = f.neckr; s = f.s; f.m.on("head").loft([[V((math.sin(a) * r, .0 - math.cos(a) * r, z)) for a in (2 * math.pi * j / 8 for j in range(8))] for z in (s.neck - .06, s.neck + .06)], sk); return None
    ear = None if "ears" in hid else R["ear"]; dusk = R.get("dusk"); br = look.get("brow") or (dark(dye, .62 if f.race != "dwarf" or f.sex == "f" else .80) if not dusk else "#8d94a6")
    fem = f.sex == "f"; dw = f.race == "dwarf"; extra = dict(rosy="#4a5070", lip="#454b68" if not fem else "#4a4468") if dusk else dict(lip=mix(sk, "#9c4a42", .34 if not dw else .22)) if fem else {}
    h = Head(f, S["head"], face=VISAGE[("elf" if dusk else f.race, f.sex)], skin=sk, ear=ear, iris=ir, brow=br, lash=fem, soft=.42 if fem else 0, earsize=1.0, **extra)
    if "hairtop" in hid and look["hair"] in PLANED: HAIRS[look["hair"]](h, dye, top=False)
    elif "hairtop" in hid: (hr.mane(h, dye, 5, spread=164, start=12, vol=1.0, jag=1, flare=1.0, w=9.6, back=9.0), hr.chop(h, dye, ((11, 0, 2.2), (9, 5, 2.4)), a0=104, top=(8, 1, -8)) if f.race == "dwarf" else hr.mane(h, dye, -8, spread=196, start=12, vol=1.0, jag=4, flare=1.2, over=3, w=9.6, back=9.2))
    elif "hair" not in hid: HAIRS[look["hair"]](h, dye)
    elif "fronts" in hid: hr.fronts(h, dye, -8, w=5.0)
    elif look["hair"] in ("long", "falls", "waves", "mane", "topknot", "braids"): hr.mane(h, dye, -10, spread=190, start=6, vol=.6, over=2, w=9.6, back=8.6, jag=5)
    if f.sex == "m": BEARDS[look.get("beard") or "none"](h, dye)
    return h


def base(race, sex, wear=(), build=0.0, weight=0.0, height=1.0, dyes=None, pose=True, flat=False, **look):
    import wardrobe as W
    f = body(race, sex, build, weight); f.flat = flat; R = RACES[race]; S = R[sex]; look = {**dict(skin=S["skin"], dye=S["dye"], hair=S["hair"], beard=S.get("beard")), **{k: v for k, v in look.items() if v is not None}}
    dyes = {**(dyes or {}), **{n.split("@")[0]: "#" + n.split("@")[1] for n in wear if "@" in n}}; wear = [n.split("@")[0] for n in wear]  # "boots@4a3424": that piece in that colour
    P = sorted((W.WEAR[n] for n in wear), key=lambda p: p.layer); hid = set().union(*[p.hides for p in P]) if P else set(); f.hides = hid
    f.skin = look["skin"]; bare(f, look["skin"], hid); underwear(f, hid)
    if "hips" not in hid: f.on["thigh"] = .014
    f.wears = set(wear)
    if race == "burrow":
        T = [(0, .10, .50), (0, .20, .42), (0, .32, .30), (0, .43, .18), (.02, .55, .11), (.06, .67, .09), (.10, .76, .13), (.12, .79, .19)]; f.m.on("hips").tube(T, [.050, .050, .046, .040, .034, .027, .018, .003], lambda i, j: look["skin"] if (i + j) % 2 else dark(look["skin"], .85), n=7)
    h = face(f, look, hid); f.head = h
    for p in P:
        f.m.rng = random.Random(zlib.crc32(p.name.encode())); p.fn(f, (dyes or {}).get(p.name) or p.dye); f.worn.append(p.name)
    f.size = height * R.get("height", 1.0)
    if pose == "T": tpose(f)
    elif pose: idle(f)
    return f


def tpose(f):
    """arms straight out, as in the turnaround pictures"""
    a = 90 - ((f.shape or {}).get("droop", 5)); f.pose = {"uarmR": (0, a, 0), "uarmL": (0, -a, 0), "thighR": (0, 3.6, 0), "thighL": (0, -3.6, 0), "shinR": (0, 0, -8), "shinL": (0, 0, 8)}


def idle(f):
    if f.race == "burrow": f.pose = {"chest": (7, 0, -6), "head": (-5, 0, 14), "uarmR": (2, 22, 0), "farmR": (-44, 0, -14), "uarmL": (-4, -20, 0), "farmL": (-34, 0, 14), "thighR": (0, 5, -10), "shinR": (0, -5, 0), "thighL": (0, -5, 10), "shinL": (0, 5, 0)}
    elif f.race == "dwarf": stand(f, R=(27, 0, 34, 10), L=(27, 0, 30, 0), wide=5, turn=14, yaw=6, ease=.5)
    elif f.sex == "f": stand(f, R=(18, -2, 22, 14), L=(16, 4, 20, 0), wide=.8, turn=9, free="L", yaw=8, head=(0, 0, 2))
    else: stand(f, R=(21, 0, 24, 14), L=(20, 3, 22, 0), wide=2.2, turn=11, free="R", yaw=8, head=(0, 0, 0))


def spec(t):
    """"elf-f:shirt+kilt:build=.5,hair=waves" as a figure"""
    P = t.split(":"); race, sex = P[0].split("-"); wear = [w for w in (P[1].split("+") if len(P) > 1 else []) if w]; kw = {}
    for q in (P[2].split(",") if len(P) > 2 and P[2] else []):
        k, v = q.split("="); kw[k] = float(v) if k in ("build", "weight", "height") else bool(int(v)) if k == "flat" else v
    return base(race, sex, wear, **kw)
