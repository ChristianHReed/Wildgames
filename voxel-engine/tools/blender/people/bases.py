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


RACES = {
    "human": dict(m=dict(body="man", head=.251, skin="#cf9b6a", dye="#49311f", hair="tousled", beard="trim", face={"gaunt": .4}), f=dict(body="woman", head=.235, skin="#d3a072", dye="#5b402b", hair="bob"), ear="round", iris="#33211a"),
    "elf": dict(m=dict(body="slim", head=.244, skin="#e2b893", dye="#bfc1c6", hair="elflong", iris="#5b7a8e", face={"gaunt": .9}), f=dict(body="woman", head=.232, skin="#dcaa7c", dye="#cbad74", iris="#3f6d62", hair="elfqueen"), ear="reach", iris="#4a7c98"),
    "darkelf": dict(m=dict(body="slim", head=.242, skin="#5c6484", dye="#b4bcc0", hair="elflong", face={"gaunt": 1.2}), f=dict(body="woman", head=.232, skin="#6a6f92", dye="#c9ccd2", hair="elfqueen"), ear="reach", iris="#aab8cc", dusk=True),
    "dwarf": dict(m=dict(body="big", head=.435, skin="#d99a70", dye="#7f7d7a", hair="greybob", beard="braided"), f=dict(body="big", head=.335, skin="#cb915c", dye="#61432a", hair="fourbraids"), ear="round", iris="#2c1c14"),
}
RACE_NAMES = {"human": "Human", "elf": "Elf", "darkelf": "Dark elf", "dwarf": "Dwarf"}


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
    H = S["H"]; h = lambda n: S[n] * H; hk = {"dwarf": 1.16 if sex == "m" else 1.10}.get(race, 1.10 if sex == "m" else 1.02); reach = .087 * hk * (.88 if race != "dwarf" else 1) * (1 if sex == "m" and race != "elf" and race != "darkelf" else .84)
    s = Skel(waist=h("waist"), neck=h("chin") - .012, sh=h("sh"), shz=h("shz"), ua=(S["elbow"] - S["sh"]) * H, fa=(S["tip"] - S["elbow"]) * H - reach, hip=h("hip"), hipz=h("hipz"), th=(S["hipz"] - S["knee"]) * H, ankle=.045 * H)
    rows = [(z * H, x * H, a * H, b * H, 0) for z, x, a, b in S["torso"]]
    f = Figure(f"{race}-{sex}", kind, skel=s, seed=seed, torso=shaped(rows, s, build, weight), neck=S["neck"] * H, thin=1.0 if race == "dwarf" else .72, sh=s.sh * (1 + .065 * build + .03 * weight))
    f.arm, f.leg = S["arm"][1] * H / .066 * k, S["leg"][1][1] * H / .098 * q; f.shape = S; f.footk = 1.0; f.handk = hk
    f.arm0, f.leg0 = f.arm / k, f.leg / q; f.m.fixed = True; f.race, f.sex = race, sex
    f.form = muscle(f); f.on = dict(chest=0.0, waist=0.0, arm=0.0, fore=0.0, thigh=0.0, shin=0.0); f.hides = set(); f.worn = []; f.flat = False
    return f


def muscle(f):
    """what stands out from the plain rings of the chest and back: (degrees round, height) to metres"""
    s = f.s; H = f.shape["H"] / 1.76 if f.shape else .75; k = {"man": 1.0, "slim": .72, "big": 1.25}.get(f.kind, .5) if f.sex == "m" else .42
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


# The trunk is drawn on twelve lines: the breastbone and navel, the edge of the belly muscle, the corner of the ribs, the flank, the edge of the back's broad
# muscle, the shoulder blade, the spine. Each row: how high (0 the waist, 1 the shoulder joint), then for the seven lines how far it stands out, and how much
# it is raised or lowered, both in thousandths of the height; then how its patches fold about the lines (see `trunk`).
LINES = (0, 27, 57, 90, 121, 151, 180)
TRUNK = {
    "m": [(-.24, (-7,) * 7, (0,) * 7, "AVAVAVA"),
          (.06, (-3, 3, -2, 3, 0, 2, -5), (-4, 0, 6, 8, 4, 0, 0), "VAVAVAV"),  # the navel; the flank rolls over the hip bone
          (.42, (-5, -1, 7, 1, 3, 1, -6), (30, 10, -16, -10, 0, 8, 0), "AVAVAVA"),  # the arch of the ribs: high at the breastbone, low at the corner
          (.62, (-3, 1, 1, 0, 5, 1, -6), (4, -4, 2, 4, 0, -6, 0), "VAVAVAV"),  # under the breast
          (.70, (-1, 7, 5, 1, 6, 2, -6), (4, -4, 4, 6, 0, -10, 0), "VAVAVAV"),  # the lower edge of the breast; the back's broad muscle under the arm
          (.90, (-1, 4, 3, 0, 3, 10, -7), (0, 0, 0, 0, 0, 0, 0), "AVAVAVA"),  # the shoulder blade
          (1.03, (-3, 3, 0, 0, 0, 2, -3), (-13, 4, 6, 0, 0, 4, 0), "VAVAVAV")],  # the collarbones, dropping to the pit of the neck
    "f": [(-.24, (-7,) * 7, (0,) * 7, "AVAVAVA"),
          (.06, (-1, 1, 0, 0, 0, 2, -4), (-4, 0, 6, 8, 4, 0, 0), "VAVAVAV"),
          (.40, (-3, -1, 4, 0, 2, 1, -5), (20, 6, -12, -8, 0, 6, 0), "AVAVAVA"),
          (.68, (0, 1, 0, 0, 2, 1, -4), (0, 0, 0, 0, 0, -8, 0), "VAVAVAV"),
          (.90, (-1, 1, 0, 0, 1, 4, -4), (0, 0, 0, 0, 0, 0, 0), "AVAVAVA"),
          (1.03, (-3, 2, 0, 0, 0, 1, -2), (-12, 4, 5, 0, 0, 3, 0), "VAVAVAV")]}


def around(f, z, off=0.0):
    """the trunk's twelve lines at one height"""
    return [f.body.p(LINES[j] if j < 7 else 360 - LINES[12 - j], z, off) for j in range(12)]


def paired(i, j):
    """folds that answer each other left and right, for cloth on the trunk's lines"""
    return ((i + min(j, 11 - j)) % 2 == 0) == (j < 6)


def trunk(f, c, low=None):
    """the bare trunk and neck in planes from line to line. low: the height it starts from, for the skin seen in the neck of a shirt"""
    s = f.s; H = f.shape["H"]; g = H / 1000 / f.body.hug * {"big": 2.4, "slim": 1.4}.get(f.kind, 1.9 if f.sex == "m" else 1.4); R, W = [], []
    a = [LINES[j] if j < 7 else 360 - LINES[12 - j] for j in range(12)]; line = lambda j: min(j, 12 - j)
    for u, out, up, w in TRUNK[f.sex]:
        z = lerp(s.waist, s.shz, u)
        if low is not None and z < low: continue
        R.append([f.body.p(a[j], z + up[line(j)] * H / 1000, (out[line(j)] * g if low is None else min(0, out[line(j)]) * g * .5 - .002)) for j in range(12)]); W.append(w)
    top = max(s.neck - .038, lerp(s.shz, s.neck, .60))
    for z, w in ((lerp(s.shz, s.neck, .55), "VVAVAVA"), (top, "V" * 7)): R.append([f.body.p(d, z) for d in a]); W.append(w)
    def cut(i, j):  # (from line `p` to the next: the fold starts high on `p`, or low)
        p = line(j); q = line((j + 1) % 12); return (W[i][p] == "A") if p < q else not (W[i][q] == "A")
    f.m.on("chest").loft(R, c, cut=lambda i, j: not cut(i, j))  # (rows run upward here)


def bare(f, skin, hid):
    """the skin: only what no piece of clothing covers"""
    m = f.m; g0 = m.grain, m.facet; m.grain, m.facet = .010, .0  # (a plane is one colour: the light tells it from the next)
    if "torso" not in hid: trunk(f, skin)
    if "arm" not in hid: bare_arms(f, skin)
    if "leg" not in hid: bare_legs(f, skin)
    if "foot" not in hid: feet(f, skin)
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


# An arm runs on eight lines: outer, outer front, front, inner front, inner, inner back, back, outer back. Rows: how far down the bone, how far each line stands
# out against a plain round arm, how far it is moved along the arm (thousandths of the height), and the fold about the outer, front, inner and back ridges.
UPPER = [(.0, (1.08, .92, .98, .86, .92, .88, 1.02, .92), (0, 0, 0, 0, 0, 0, 0, 0), "VAVA"),  # the shoulder muscle at its fullest, the hollow of the armpit
         (.40, (.94, .84, 1.07, .92, .95, .90, 1.10, .86), (3, 0, 0, 0, 0, 0, -8, 0), "VAAV"),  # it ends in a point on the outside; upper arm muscle before, the three-headed one behind
         (.76, (1.0, .88, 1.0, .84, .96, .86, .96, .84), (-6, 0, 0, 0, 0, 0, 0, 0), "AVAV")]
FORE = [(.0, (1.0, .88, .94, .86, 1.04, .88, 1.10, .86), (0, 0, 0, 0, 0, 0, 0, 0), "AVAV"),  # the elbow: its point behind, the crook in front
        (.24, (1.09, .95, .98, .90, 1.08, .92, .98, .88), (2, 0, 0, 0, -5, 0, 0, 0), "VAVA"),  # the thick of the forearm, higher outside than inside
        (.58, (1.0, .86, 1.0, .84, .98, .86, 1.0, .84), (0,) * 8, "VAVA"),
        (.90, (.96, .94, 1.0, .94, .96, .94, 1.0, .94), (0,) * 8, "AAAA"),  # the wrist: a flat box
        (1.0, (.96, .94, 1.0, .94, .96, .94, 1.0, .94), (0,) * 8, "AAAA")]


def ringed(o, r, sx, e, out, up, H, soft, first=0.0, fold=None):
    """eight points round a limb, on its lines: r a row of `profile`, e how far cloth stands off, soft: how much of the muscle shows"""
    d, rx, ry, ox, oy = r; Q = []; plain = (1, .85)
    for j in range(8):
        a = math.pi / 4 * j + (math.radians(first) if j == 0 else 0); w = plain[j % 2] + (out[j] - (1, .88)[j % 2]) * soft; q = fold(j) if fold else (0, 0)
        Q.append((a, w, e + q[0], ox, oy, -d + up[j] * H / 1000 + q[1], rx, ry))
    return Q


def arm(f, k, c, off=0.0, end=None, puff=0.0, col=None, fore=True, crumple=0.0):
    """the shoulder and the arm as one skin: it leaves the chest along the collarbone, the breast, the armpit and the shoulder blade, rounds the shoulder and
    runs unbroken over the elbow. `end`: how far below the shoulder's joint it stops (a short sleeve), or (with `fore`) below the elbow's"""
    s = f.s; sx = -1 if k == "R" else 1; J = s.pivots()["uarm" + k]; H = f.shape["H"]; h = H / 1.76; U, F = "uarm" + k, "farm" + k; P = profile(f, U); Q = profile(f, F); under = not off and "torso" in f.hides; D = P[2][1] * (.84 if under else 1) + off * .9; ho = off / f.body.hug - (.016 if under else .004)  # (tucked in under a shirt)
    def at(L, d):
        for a, b in zip(L, L[1:]):
            if d <= b[0]: t = max(0, (d - a[0]) / (b[0] - a[0])); return tuple(lerp(p, q, t) for p, q in zip(a, b))
        return L[-1]
    zn = s.neck - s.shz; g = lambda d, z: f.body.p(sx * d, s.shz + z, ho + .45 * f.form(d, s.shz + z) / f.body.hug)
    A = [g(90, zn * .60), g(52, zn * .30), g(42, -.044 * h), g(57, -.100 * h), g(90, -.128 * h), g(124, -.104 * h), g(142, -.046 * h), g(122, zn * .34)]
    q = lambda x, y, d: J + V((sx * x * D, y * D, -d * D))
    B = [q(-.05, .06, -.90), q(-.08, -.70, -.50), q(-.20, -1.06, .26), q(-.40, -.70, 1.15), q(-.46, 0, 1.52), q(-.40, .74, 1.20), q(-.20, 1.08, .28), q(-.08, .78, -.48)]; b2 = ("chest", U); bb = ["chest", "chest", b2, b2, "chest", b2, b2, "chest"]
    C = [q(.92, 0, .12), q(.76, -.72, .22), q(.04, -1.08, .66), q(-.56, -.64, 1.40), q(-.74, 0, 1.66), q(-.56, .66, 1.42), q(.04, 1.10, .70), q(.76, .74, .22)]
    soft = (1.7 if f.sex == "m" else 1.0) * (.5 if crumple else 1); n = [0]
    def ring(p, r, o, out=(1, .88) * 4, up=(0,) * 8, flat=False):
        i = n[0]; n[0] += 1; fold = None if flat or not crumple else (lambda j: (max(-o * .6, crumple * crease(i, j)), .10 * D * crease(i, j, 9)))
        return [p + V((sx * (ox + math.cos(a) * w * (rx + e)), oy - math.sin(a) * w * (ry + e), z)) for a, w, e, ox, oy, z, rx, ry in ringed(p, r, sx, o, out, up, H, soft, fold=fold)]
    u = s.ua; R, bones, W = [A, B, C], ["chest", bb, U], ["AVAV", "AVAV", "AVAV"]; d0 = 2.0 * D; dp = 2.0 * profile(f, U, True)[2][1]; stop = end if end is not None and not fore else None
    for t, out, up, w in UPPER:
        d = lerp(d0, u, t)
        if stop is not None and lerp(dp, u, t) > stop - .012: break  # (goes by the plain build, so every build has the same facets)
        if stop is not None: d = min(d, stop - .004)
        R.append(ring(J, at(P, d), off + puff * min(1, .5 + t), out, up)); bones.append(U); W.append(w)
    if stop is not None:
        r = at(P, stop); R += [ring(J, r, off + puff, flat=True), ring(J, (stop - .001,) + tuple(r[1:]), off + puff - .004, flat=True)]; bones += [U, U]
    else:
        K = s.pivots()[F]; e = at(Q, 0); T = end if end is not None else Q[-1][0]
        for t, out, up, w in FORE:
            r = at(Q, T * t) if t else (0.0, e[1], e[2] * 1.04, 0, .002 * H); R.append(ring(K, r, off + puff * .8 * (1 - t) ** .5, out, up)); bones.append(F if t else (U, F)); W.append(w)
    f.m.on("chest").weld(R, bones, col or c, k=.10 if crumple else None, cut=folds(W))


def bare_arms(f, c):
    for k in "RL": arm(f, k, c)


# A leg runs on eight lines too: front (the thigh's straight muscle, the kneecap, the edge of the shin), outer front, outer, outer back, back, inner back, inner,
# inner front. Rows as for the arm, with how many degrees the front line lies outward; the folds are about the front, outer, back and inner ridges.
THIGH = [(.08, (.98, .92, 1.04, .92, 1.06, .88, .96, .84), (0, 0, 0, 0, 0, 0, 0, 0), 9, "AVAV"),  # the hip's bony corner outside, the seat behind
         (.42, (1.08, .93, 1.0, .86, 1.03, .84, .95, .83), (0, 0, 0, 0, 0, 0, 0, 0), 7, "AVVV"),  # the thigh's front at its fullest
         (.76, (1.0, .98, .98, .90, .96, .92, 1.0, 1.03), (0, 16, 8, 0, 0, 0, -4, -10), 3, "AAVA"),  # muscle over the knee: high outside, low inside
         (.94, (.99, .80, .97, .95, .88, .95, .98, .82), (0,) * 8, 0, "AVAV")]  # the top of the kneecap; two tendons behind and the hollow between
SHIN = [(.0, (1.15, .84, 1.0, .92, .88, .92, 1.0, .84), (0,) * 8, 0, "VAAA"),  # the kneecap
        (.12, (1.01, .82, .95, .92, .98, .94, .97, .80), (0,) * 8, -4, "VAAA"),  # where its tendon meets the shin
        (.34, (1.0, .90, 1.07, 1.0, 1.08, 1.03, 1.05, .78), (0, 0, 12, 12, 0, -10, -10, 0), -10, "AVVV"),  # the calf: higher outside, lower inside; the flat of the shin inside
        (.58, (1.0, .84, .96, .88, .98, .94, .98, .80), (0, 0, 6, 8, 0, -8, -6, 0), -10, "AVVV"),  # where the calf ends
        (.84, (1.0, .84, .96, .84, 1.02, .84, .96, .82), (0,) * 8, -6, "AAAA"),
        (1.0, (1.0, .88, 1.0, .88, 1.0, .88, 1.0, .88), (0,) * 8, 0, "AAAA")]


def leg(f, k, c, off=0.0, end=None, puff=0.0, col=None, crumple=0.0, short=None):
    """the leg as one skin over the knee: from the hip to the ankle, or to `end` below the knee, or only as far as `short` (a share of the thigh).
    crumple: how deep (m) the cloth folds, most round the knee"""
    s = f.s; sx = -1 if k == "R" else 1; T, S = "thigh" + k, "shin" + k; P, Q = profile(f, T)[:-2], profile(f, S)[2:]; p, q = s.pivots()[T], s.pivots()[S]; R, B, W = [], [], []; H = f.shape["H"]
    soft = (1.15 if f.race == "dwarf" or f.sex == "f" else 1.6) * (.8 if crumple else 1)
    def at(L, d):
        for a, b in zip(L, L[1:]):
            if d <= b[0]: t = max(0, (d - a[0]) / (b[0] - a[0])); return (d,) + tuple(lerp(x, y, t) for x, y in zip(a, b))[1:]
        return (d,) + tuple(L[-1][1:])
    def ring(o, r, e, out=(1, .88) * 4, up=(0,) * 8, first=0, flat=False):
        i = len(R); near = max(.25, 1 - abs(o.z - r[0] - s.knee + .01 * H) / (.10 * H))
        fold = None if flat or not crumple else (lambda j: (max(-e * .7, crumple * near * crease(i, j, 3)), near * .010 * H * crease(i, j, 9)))
        return [o + V((sx * (ox + math.sin(a) * w * (rx + g)), oy - math.cos(a) * w * (ry + g), z)) for a, w, g, ox, oy, z, rx, ry in ringed(o, r, sx, e, out, up, H, soft, first, fold)]
    e = Q[0]; P = P + [(s.th,) + tuple(e[1:])]; r = P[0]
    _, rx, ry, ox, oy = r; rim = []  # the top runs up to the hip bone outside and along the groin inside
    for u, d in ((16, 26), (56, 54), (74, 90), (56, 128), (14, 152)): rim.append(f.body.p(sx * d, s.hipz + u * H / 1000, off / f.body.hug - (.004 if off else .030)))  # on the trunk itself (the bare leg ends well under the linen)
    low = f.shape["crotch"] * H; rim += [V((sx * x * H, p.y + oy + y * (ry + off if off else ry * .6), low + (z if off else z - .014) * H)) for x, y, z in ((.010, .74, .040), (.002, .05, .010), (.010, -.70, .044))]  # the two thighs meet under the middle
    R.append(rim)
    B.append(T); W.append("AVAV"); bulge = lambda t: off + puff * math.sin(math.pi * min(1, max(0, t)))
    for t, out, up, first, w in THIGH:
        if short is not None and t > short - .06: break
        R.append(ring(p, at(P, s.th * t), bulge(t * .5), out, up, first)); B.append(T); W.append(w)
    if short is not None:
        r = at(P, s.th * short); i = next((i for i, x in enumerate(THIGH) if x[0] >= short), 3); x, y = THIGH[max(0, i - 1)], THIGH[i]; t = min(1, max(0, (short - x[0]) / max(.01, y[0] - x[0])))
        R += [ring(p, r, off + puff, [lerp(a, b, t) for a, b in zip(x[1], y[1])], first=lerp(x[3], y[3], t), flat=True), ring(p, (r[0] - .001,) + r[1:], .001, flat=True)]; B += [T, T]
    else:
        L = Q[-1][0]; stop = end if end is not None else L
        for t, out, up, first, w in SHIN if end is not None or off else SHIN[:-1]:
            if end is not None and L * t > end - .012: break
            R.append(ring(q, at(Q, L * t) if t else (0.0,) + tuple(e[1:]), bulge(.5 + t * .5), out, up, first)); B.append(S if t else (T, S)); W.append(w)
        if end is not None: R.append(ring(q, at(Q, stop), off + puff * .5)); B.append(S)
        elif not off:  # the ankle: its inner knuckle sits higher than its outer one
            r = Q[-1]; hi = s.knee - L
            for t, w, dy, up in ((.10, .98, 1.02, (0,) * 8), (.52, 1.22, 1.16, (0, 0, -5, 0, 0, 0, 5, 0)), (.66, .95, 1.05, (0,) * 8)): R.append(ring(q, (L + hi * t, r[1] * w, r[2] * dy, r[3], r[4] - .003 * (t > .5)), 0, up=up)); B.append(S); W.append("AAAA")
    f.m.on(T).weld(R, B, col or c, cap=(True, True), k=.10 if crumple else None, cut=folds(W))


def shell(f, k, c, rows, crumple=0.0, fold="AVVV", grain=None):
    """leather round the shin, on the leg's own lines. rows: (how far below the knee, how far it stands off the skin), top to bottom"""
    s = f.s; sx = -1 if k == "R" else 1; S = "shin" + k; Q = profile(f, S); o = s.pivots()[S]; R = []; H = f.shape["H"]; L = Q[-1][0]
    def at(d):
        for a, b in zip(Q, Q[1:]):
            if d <= b[0]: t = max(0, (d - a[0]) / (b[0] - a[0])); return tuple(lerp(x, y, t) for x, y in zip(a, b))
        return Q[-1]
    def lines(t):
        for a, b in zip(SHIN, SHIN[1:]):
            if t <= b[0]: u = max(0, (t - a[0]) / (b[0] - a[0])); return [lerp(x, y, u) for x, y in zip(a[1], b[1])], lerp(a[3], b[3], u)
        return SHIN[-1][1], 0
    for i, (d, e) in enumerate(rows):
        out, first = lines(d / L); w0 = crumple * (0 < i < len(rows) - 1)
        R.append([o + V((sx * (ox + math.sin(a) * w * (rx + g)), oy - math.cos(a) * w * (ry + g), z)) for a, w, g, ox, oy, z, rx, ry in ringed(o, (d,) + tuple(at(d)[1:]), sx, e, out, (0,) * 8, H, .9, first, lambda j: (w0 * crease(i, j, 6), 1.2 * w0 * crease(i, j, 2)))])
    f.m.on(S).loft(R, c, k=grain, cut=folds([fold, "VAVA", "AVAV", "VAVA"]))


def bare_legs(f, c):
    for k in "RL": leg(f, k, c)


def feet(f, c):
    """bare feet: an arch, a heel and five toes"""
    s, m = f.s, f.m; T, E, W = (v * f.shape["H"] for v in f.shape["foot"]); T *= .93; E *= .84; W *= .84; P = profile(f, "shinL")[-1]
    for side in "RL":
        p = s.pivots()["shin" + side]; sx = -1 if side == "R" else 1; m.on("shin" + side); q = lambda x, y, z: V((p.x + sx * x, y, z)); y1 = P[4]; hi = s.knee - P[0]
        H = [(E, W * .62, hi * .40), (E * .66, W * .84, hi * .70), (y1 - P[2] * .9, W * .86, hi * .66), (-T * .40, W * .96, hi * .40), (-T * .66, W * 1.08, hi * .26), (-T * .80, W * 1.02, hi * .18)]
        m.loft([[q(-ww + .003, y, 0), q(ww + .005, y, 0), q(ww + .003, y, h * .55), q(ww * .42, y, h), q(-ww * .55, y, h), q(-ww * .95, y, h * .6)] for y, ww, h in H], c)
        for i in range(5):
            x = lerp(-W * .84, W * .94, i / 4); r = W * (.29 if i == 0 else .215 - .013 * i); y0 = -T * (.78 - .011 * i * i); ln = T * (.22 if i == 0 else .20 - .018 * i)
            m.tube([q(x, y0 + .012, r * 1.05), q(x, y0 - ln * .6, r * 1.05), q(x, y0 - ln, r * .8)], [r, r * .98, r * .55], c, n=5)


def seat_of(f, off):
    """the rings under the hips of anything with two legs, drawn in to a narrow bridge at the crotch"""
    H = f.shape["H"]; c = f.shape["crotch"] * H; q = lambda x, y, z: [V((p.x * x, p.y * (y if p.y > 0 else y - .10 * (1 - x) - .06), z)) for p in around(f, max(z, f.s.hipz - .01 * H), off)]
    return [q(.10, .50, c), q(.34 if f.sex == "m" else .60, .80 if f.sex == "m" else .88, c + .014 * H), q(*((.64, .93) if f.sex == "m" else (.80, .97)), c + .042 * H), q(.89 if f.sex == "m" else .98, 1.0, c + .078 * H)]


def underwear(f, hid, c=LINEN):
    """linen drawers tied with a cord, and for the women a short linen top"""
    s, m = f.s, f.m; o = .009 / f.body.hug; g0 = m.facet; m.facet = .25
    if "hips" not in hid:
        t = Z(f, .985); L = {"dwarf": .62}.get(f.race, .36 if f.sex == "m" else .24); m.on("hips")
        m.loft(seat_of(f, o) + [around(f, t, o), around(f, t + .002)], c, k=.02, cut=paired)
        f.belt(CORD, z=Z(f, .974), h=.016, off=o + .003, bk=None)
        if "top" not in hid:  # (the ends of the cord go under a tunic)
          for sx in (-1, 1): p = f.body.p(4 * sx, Z(f, .974), o + .008); m.on("hips").tube([p, p + V((sx * .012, -.006, -.035)), p + V((sx * .016, .000, -.075))], [.004, .004, .005], CORD, n=4)
        for k, sx in (("R", -1), ("L", 1)):
            leg(f, k, c, off=.009 * (1.5 if f.thin == 1 else 1), short=L)
    if f.sex == "f" and not hid & {"torso", "top"}:
        z0, z1 = Z(f, 1.150), Z(f, 1.330); zs = [z0, Z(f, 1.235), z1]; m.on("chest")
        m.loft([around(f, z0, -.002)] + [around(f, z, o) for z in zs] + [around(f, z1 + .002, -.002)], c, k=.02, cut=paired)
        f.belt(dark(c, .86), z=z0 + .010, h=.022, off=o + .002, bk=None, part="chest")
        for sx in (-1, 1): shoulder_strap(f, sx, z1, c)
    m.facet = g0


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
    m = h.m.on("head"); hr.helm(h, [(-4, 12.4, -10.6, 6), (1, 12.6, -10.8, 6), (6, 11.6, -10.6, 6), (10, 10.5, -10.0, 6), (16, 9.2, -9.8, 6)], dark(c, .93), [(44, -3.6), (62, -2.4), (84, 1.0), (92, 3.4)], [(44, 3.2), (58, 7.0), (68, 13.0), (80, 15.6), (92, 15.0)], a=(44, 88), n=4, rows=4, t=1.8, rough=.35, k=.10)
    hr.helm(h, [(-4, 12.4, -10.6, 6), (1, 12.6, -10.8, 6), (6, 11.6, -10.6, 6), (10, 10.5, -10.0, 6), (16, 9.2, -9.8, 6)], dark(c, .93), [(-92, 3.4), (-84, 1.0), (-62, -2.4), (-44, -3.6)], [(-92, 15.0), (-80, 15.6), (-68, 13.0), (-58, 7.0), (-44, 3.2)], a=(-88, -44), n=4, rows=4, t=1.8, rough=.35, k=.10)
    R = [(3.6, 4.6, -10.6), (.4, 6.6, -12.0), (-4.0, 7.0, -13.0), (-8.6, 5.6, -13.4), (-12.4, 2.8, -13.2), (-15.2, .2, -12.8)]; n = 6  # the beard: (height, half width, how far forward)
    G = [[h.g((w * u * (1 if (i + j) % 2 else .94), y + 4.2 * abs(u) ** 1.8 * min(1, w / 5) - (.5 if (i + j) % 2 else 0), z + 1.6 * abs(u) ** 2 * (i > 0))) for j, u in enumerate(2 * q / n - 1 for q in range(n + 1))] for i, (z, w, y) in enumerate(R)]
    m.sheet(G, 2.6 * h.k, lambda i, j: m.tint(dark(c, 1.10 - .05 * i), .10), away=lambda p: V((0, -1, 0)), k=.03)
    nb = h.P["nb"].z
    for sx in (1, -1):
        P = [(sx * -.2, -10.9, nb - 1.3), (sx * 3.2, -10.9, nb - 1.2), (sx * 7.4, -9.8, nb - 4.0), (sx * 11.2, -8.4, nb - 8.8)]
        hr.rope(h, P, [V((sx * .1, -1, .35)), V((sx * .25, -1, .3)), V((sx * .5, -1, .2)), V((sx * .7, -1, 0))], [1.0, 2.2, 2.7, .5], [1.1, 2.0, 2.0, .4], light(c, .08), n=8, k=.05)
        hr.plait(h, [(sx * 9.4, -7.2, -.6), (sx * 9.2, -10.6, -6), (sx * 8.6, -12.2, -11.4)], 5.2, 9, c, band="#a8743a", tail=4.2, deep=1.0)


def _trim(h, c):
    """a short beard along the jaw, a chin tuft up to the lip and a moustache that runs down into it"""
    m = h.m.on("head"); h.close_beard(c, off=.9); P = h.P; mo = P["mo"]; nb = P["nb"].z
    for sx in (1, -1):
        L = [(0, mo.y - .35, nb - .55), (1.9, -10.35, nb - .75), (3.0, -9.75, mo.z - .2), (3.5, -9.35, mo.z - 2.6)]
        m.lock([h.g(p, sx) for p in L], [V((0, -1, .2)), V((sx * .2, -1, .2)), V((sx * .5, -1, 0)), V((sx * .5, -1, 0))], [q * h.k for q in (1.6, 2.1, 1.8, 1.5)], [q * h.k for q in (.6, .85, .7, .3)], m.tint(c, .03), k=.04)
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
    ("human", "m"): dict(eye=12.3, brow=14.1, nose=7.6, mouth=5, cheek=7.8, jaw=6.1, chin=3.2, wing=1.95, mw=2.6, ex=3.6, ew=1.62, eh=0.86, bt=1.3, tilt=0.22, out=0.3, heavy=0.5, bl=13.45),
    ("human", "f"): dict(eye=11.6, brow=13.8, nose=6.7, mouth=4.3, cheek=7.7, jaw=4.1, chin=1.8, wing=1.35, mw=2.75, ex=3.9, ew=2.15, eh=1.26, bt=0.98, out=-0.1, heavy=0, bl=13.35, tilt=0.72),
    ("elf", "m"): dict(eye=12.4, brow=14, nose=6.7, mouth=4.5, cheek=7.4, jaw=4.7, chin=2.4, wing=1.45, mw=2.95, ex=3.9, ew=1.85, eh=0.84, bt=0.75, out=0.4, heavy=0.1, bl=13.8, tilt=0.5),
    ("elf", "f"): dict(eye=12.2, brow=14.3, nose=7, mouth=4.5, cheek=7.4, jaw=4.2, chin=1.7, wing=1.2, mw=2.7, ex=4, ew=2.12, eh=1.2, bt=0.72, out=-0.1, heavy=0, bl=14.25, tilt=0.42),
    ("dwarf", "m"): dict(eye=11.4, brow=13.6, nose=6.4, mouth=4, cheek=8.6, jaw=7, chin=3.8, wing=3.2, mw=3, ex=4.2, ew=1.85, eh=1, bt=1.95, tilt=1.05, out=1.1, heavy=1, eardrop=0.7, age=1, bl=13.3),
    ("dwarf", "f"): dict(eye=11.7, brow=13.9, nose=6.9, mouth=4.5, cheek=8.2, jaw=5.8, chin=2.9, wing=2.45, mw=3.2, ex=4.1, ew=1.8, eh=1.06, bt=1.3, tilt=0.75, out=0.6, heavy=0.9, eardrop=0.7, age=0.18, bl=13.45),
}


def face(f, look, hid):
    R = RACES[f.race]; S = dict(R[f.sex], head=f.shape["head"] * f.shape["H"] if f.shape else 0); sk = look["skin"]; dye = look["dye"]; ir = look.get("iris") or S.get("iris") or R["iris"]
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
    if f.race == "dwarf": stand(f, R=(27, 0, 34, 10), L=(27, 0, 30, 0), wide=5, turn=14, yaw=6, ease=.5)
    elif f.sex == "f": stand(f, R=(18, -2, 22, 14), L=(16, 4, 20, 0), wide=.8, turn=9, free="L", yaw=8, head=(0, 0, 2))
    else: stand(f, R=(21, 0, 24, 14), L=(20, 3, 22, 0), wide=2.2, turn=11, free="R", yaw=8, head=(0, 0, 0))


def spec(t):
    """"elf-f:shirt+kilt:build=.5,hair=waves" as a figure"""
    P = t.split(":"); race, sex = P[0].split("-"); wear = [w for w in (P[1].split("+") if len(P) > 1 else []) if w]; kw = {}
    for q in (P[2].split(",") if len(P) > 2 and P[2] else []):
        k, v = q.split("="); kw[k] = float(v) if k in ("build", "weight", "height") else bool(int(v)) if k == "flat" else v
    return base(race, sex, wear, **kw)
