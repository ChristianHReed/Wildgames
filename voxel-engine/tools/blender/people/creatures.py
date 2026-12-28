"""The one that is not a person: the barrow brute (bone and horn)."""
import math
import figures as F_
from kit import *
from figure import *
import hair as hr


def brute():
    """the barrow brute: a horned giant of bone, two and a half metres and hunched"""
    B, BD, LE, LD, MANE = "#e8dabc", "#b8946e", "#4a2c22", "#33201b", "#1d1c26"
    sk = Skel(waist=1.12, neck=2.03, sh=.47, shz=1.80, ua=.50, fa=.52, hip=.19, hipz=1.02, th=.50, ankle=.10)
    T = [(.86, .22, .17, .17, .02), (1.0, .26, .19, .19, .02), (1.12, .22, .17, .17, .02), (1.3, .26, .19, .20, .02), (1.5, .38, .27, .25, .0), (1.7, .44, .30, .27, -.02), (1.84, .38, .24, .25, -.02), (1.95, .2, .16, .18, -.04)]
    f = Figure("brute", "big", skel=sk, torso=T, neck=.10, seed=53); m = f.m; m.grain = .07; s = sk; P = s.pivots()
    # a dark hollow, the spine, the ribs and the breastbone
    m.on("chest").loft([f.ring(z, -k, 10) for z, k in ((1.10, .10), (1.24, .13), (1.42, .11), (1.6, .10), (1.78, .11), (1.9, .10))], "#241f26")
    for i in range(7): z = 1.06 + i * .085; m.on("hips" if i < 2 else "chest").box((.15 - .008 * i, .15, .062), (0, .05 + .01 * i, z), B if i % 2 else BD, taper=(.75, .8)); m.box((.05, .09, .04), (0, .15 + .014 * i, z), BD, taper=(.5, .6))
    for i in range(6):
        z = 1.80 - i * .083; k = 1 - .06 * max(0, i - 2)
        for sx in (1, -1):
            pts = []; W = []
            for j, d in enumerate((3, 34, 70, 108, 145, 180)): p = f.body.p(d * sx, z + .02, -.012); p = V((p.x * k, p.y * k, z + .075 * math.sin(math.radians(d)) - (.055 if d < 60 else .02 if d > 150 else 0) - .02 * i * (d < 60))); pts.append(p); W.append(.066 if j else .050)
            m.on("chest").lock(pts, [V((p.x, p.y, .25)) for p in pts], W, [.036] * 6, m.tint(B, .06), under=dark(B, .55), k=.04)
    m.on("chest").loft([[V((x * w, -y, z)) for x, y in ((-1, .28 + d), (0, .315 + d), (1, .28 + d), (0, .25 + d))] for z, w, d in ((1.88, .10, -.04), (1.74, .085, .012), (1.56, .070, .0), (1.42, .03, -.05))], B)
    for sx in (1, -1): m.tube([(sx * .05, -.24, 1.88), (sx * .25, -.22, 1.92), (sx * .44, -.06, 1.86)], [.032, .036, .045], B, n=6)
    m.tube([(0, .06, 1.60), (0, .02, 1.90), (0, -.07, 2.04)], [.10, .11, .09], MANE, n=7)
    # hips, belt, loincloth and its skull
    m.on("hips").loft([f.ring(z, o, 10) for z, o in ((.90, -.02), (.98, .06), (1.10, .095), (1.17, -.06))], LD)
    f.belt(LE, z=1.06, h=.15, off=.105, bk=None); f.belt(LD, z=1.13, h=.05, off=.095, bk=None)
    for i in range(18):
        d = -180 + 20 * i; f.panel([LE, LD, "#5c382a"][i % 3], w=.21, top=1.06, hem=.50 + m.rng.uniform(-.06, .14) + (.0 if abs(d) < 50 or abs(d) > 140 else .16), deg=d, off=.085 + .014 * (i % 2), point=.07, rows=4, flare=.05, taper=.8)
    skull(m.on("hips"), V((0, -.345, 1.03)), .0150, B, small=True)
    # limbs: bones that swell at the joints
    for k, sx in (("R", -1), ("L", 1)):
        p = P["uarm" + k]; q = lambda x, y, d, p=p, sx=sx: p + V((sx * x, y, -d))
        m.on("uarm" + k).tube([q(0, 0, -.06), q(.01, 0, .08), q(.015, 0, .26), q(0, 0, .42), q(0, 0, .53)], [.12, .115, .090, .105, .12], B, n=7)
        m.loft([[q(.03 + math.cos(2 * math.pi * j / 9) * r, math.sin(2 * math.pi * j / 9) * r * .95, d) for j in range(9)] for d, r in ((-.24, .07), (-.19, .16), (-.06, .225), (.07, .20), (.13, .13))], lambda i, j: B if (i + j) % 3 else mix(B, BD, .4))
        for x, y, z, l in ((.04, -.10, -.20, .26), (.10, .06, -.21, .24), (.19, -.05, -.10, .20), (-.05, .02, -.24, .17), (.20, .10, -.04, .16)): c0 = V((x - .03, y, z + .06)); d = V((x * .7, y * .5, z)).normalized(); b = q(x, y, z); e = b + V((sx * d.x, d.y, -d.z)) * l; m.tube([b - (e - b) * .15, b.lerp(e, .5) + V((0, 0, .008)), e], [.045, .028, 0], light(B, .1), n=5)
        p2 = P["farm" + k]; q2 = lambda x, y, d, p=p2, sx=sx: p + V((sx * x, y, -d))
        m.on("farm" + k).tube([q2(0, 0, -.05), q2(0, 0, .08), q2(0, 0, .30), q2(0, 0, .42)], [.115, .11, .09, .09], B, n=7)
        for i, (d, r) in enumerate(((.10, .135), (.17, .128), (.24, .122), (.31, .115))): f.band("farm" + k, d, .078, LE if i % 2 else LD, r, r, n=9, flare=.012)
        for i in range(9): a = 2 * math.pi * i / 9 + .3; d = .14 + .075 * (i % 3); o = V((math.cos(a), math.sin(a), .25)); b = q2(0, 0, d) + V((o.x, o.y, 0)) * .115; m.on("farm" + k).tube([b, b + o * .10], [.028, 0], "#5c382a", n=4)
        claw(m, "farm" + k, q2, B, BD, shut=(k == "R"))
        p3 = P["thigh" + k]; m.on("thigh" + k).tube([p3 + V((0, 0, .06)), p3 - V((0, 0, .10)), p3 - V((0, 0, .32)), p3 - V((0, .0, .50))], [.13, .130, .105, .150], B, n=7)
        p4 = P["shin" + k]; m.on("shin" + k).tube([p4 + V((0, -.01, .05)), p4 - V((0, .01, .08)), p4 - V((0, -.02, .28)), p4 - V((0, -.02, .44))], [.135, .13, .10, .10], B, n=7)
        for i, (z, r) in enumerate(((.34, .135), (.27, .130), (.20, .135), (.13, .150))): f.band("shin" + k, s.knee - z, .085, LD if i % 2 else LE, r, r * 1.04, y=.015, n=9, flare=.014, jag=.0)
        for i in range(8): a = 2 * math.pi * i / 8; o = V((math.cos(a), math.sin(a), .3)); b = V((p4.x, .015, .18 + .07 * (i % 3))) + V((o.x, o.y, 0)) * .13; m.on("shin" + k).tube([b, b + o * .09], [.028, 0], "#5c382a", n=4)
        m.on("shin" + k).loft([[V((p4.x + x * w, y, z * h)) for x, z in ((-1, 0), (1, 0), (.8, .7), (.3, 1), (-.3, 1), (-.8, .7))] for y, w, h in ((.15, .08, .09), (.05, .12, .15), (-.10, .14, .12), (-.18, .14, .08))], B)
        for x, l in ((-.095, .15), (0, .19), (.095, .15)): m.tube([(p4.x + x, -.12, .06), (p4.x + x * 1.15, -.12 - l * .55, .075), (p4.x + x * 1.2, -.12 - l, .012)], [.052, .045, .008], light(B, .08), n=5)
    skull(m.on("head"), V((0, -.25, 2.17)), .0222, B, horns=True, mane=MANE)
    # the cleaver: a split bone
    xf = f.grip("R", 0, 0); xf = Matrix.Translation(P["farmR"] + V((.0, -.02, -.60))) @ (xf.to_3x3() @ Matrix.Rotation(math.radians(46), 3, "X") @ Matrix.Rotation(math.radians(50), 3, "Z")).to_4x4() @ Matrix.Scale(1.25, 4); m.on("farmR", xf)
    m.tube([(0, 0, -.22), (0, 0, .16)], [.032, .030], LE, n=6)
    m.loft([[V((x, y, z)) for x, y in ((-a, 0), (0, -t), (b, 0), (0, t))] for z, a, b, t in ((.12, .05, .05, .035), (.24, .06, .10, .035), (.62, .07, .15, .032), (.92, .06, .17, .026), (1.12, -.06, .10, .004))], lambda i, j: light(B, .12) if j in (1, 2) else BD)
    f.pose = {"chest": (15, 0, -9), "head": (-10, 0, 14), "uarmR": (-2, 24, 0), "farmR": (-44, 0, -40), "uarmL": (-4, -22, 0), "farmL": (-28, 0, 14), "thighR": (-10, 9, -12), "shinR": (12, -8, 0), "thighL": (-15, -13, 24), "shinL": (15, 11, 0)}; f.lift = -.018; return f


def claw(m, part, q, c, cd, shut=False):
    m.on(part).loft([[q(x * w, y * h, d) for x, y in ((-1, -.8), (.4, -1), (1, -.4), (1, .4), (.4, 1), (-1, .8))] for d, w, h in ((.40, .045, .06), (.48, .06, .095), (.58, .055, .11))], c)
    for i in range(4):
        y = -.085 + .057 * i; L = [(.01, .56), (.035, .68), (-.03, .76), (-.10, .72)] if shut else [(.01, .56), (.05, .69), (.02, .80), (-.05, .87)]
        m.tube([q(x, y * (1.1 if j else 1), d) for j, (x, d) in enumerate(L)], [.034, .034, .028, .004], c if i % 2 else cd, n=5)
    m.tube([q(-.02, -.10, .47), q(-.05, -.17, .56), q(-.09, -.17, .66), q(-.13, -.12, .71)], [.036, .034, .027, .004], c, n=5)


def skull(m, o, k, c, horns=False, small=False, mane=None):
    """a skull, centimetres about its middle: x out, y - forward, z up"""
    g = lambda x, y, z, sx=1: o + V((x * sx, y, z)) * k
    D, cd = "#17141a", dark(c, .84)
    if mane:
        for i in range(17):
            a = math.radians(-104 + 13 * i + 180); r = m.rng.uniform(.9, 1.15); x, y = math.sin(a), -math.cos(a)
            m.lock([g(x * 7, y * 7 + 2, 9), g(x * 12, y * 11 + 3, 3), g(x * 15 * r, y * 13 + 4, -10 * r), g(x * 15.5 * r, y * 14 + 3, -26 * r)], V((x, y, .2)), [7 * k, 8.5 * k, 7 * k, .5 * k], [1.5 * k, 2.4 * k, 2 * k, .2 * k], m.tint(mane, .15), k=.05)
    half = dict(t0=(0, -9, 9), t1=(0, 0, 12.5), t2=(0, 9, 8), t3=(0, 9, 0), br=(0, -11, 5), nb=(0, -11.2, 2.2), F=(5, -8, 9), B=(5.2, -10.2, 4.6), Bo=(8.4, -6.2, 4.8), S=(8.4, 0, 6), S2=(6.0, 0, 10.6), Bk=(6, 7.5, 4), Ei=(1.8, -9.6, 3.2), Eb=(4.6, -9.0, -.8), Eo=(7.8, -6.4, 1.4), C=(7.6, -5.8, -2.2), Ct=(5.6, -8.2, -2.4), N=(1.7, -10.0, -1.8), Nb=(0, -10.8, -2.6), M=(3.8, -9.6, -5.4), Mb=(0, -11.0, -5.6), J=(7.0, 0, -2), Bb=(5, 7, -2))
    faces = "t0 t1 S2 F|t1 t2 Bk S2|t0 F B br|F S2 S Bo|F Bo B|br B Ei nb|S S2 Bk|S Bk Bb J|S J C Eo Bo|t2 t3 Bb Bk|Eb Eo C Ct|N Ei Eb Ct|N Ct M|Nb N M Mb|C J M Ct|J Bb t3".split("|")
    for f_ in faces:
        for sx in (1, -1):
            pts = [g(*half[n], sx) for n in f_.split()]; m.poly(pts if sx > 0 else pts[::-1], c if len(f_) % 2 else light(c, .07))
    for sx in (1, -1):  # sunk eyes, a nose hole
        e = [half[n] for n in ("Ei", "B", "Bo", "Eo", "Eb")]; dp = g(4.8, -4.8, 1.6, sx)
        for a, b in zip(e, e[1:] + e[:1]): m.poly([g(*a, sx), g(*b, sx), dp], D, .2)
        if not small: m.gem(g(4.6, -6.6, 1.6, sx), .75 * k, "#e08a3a", axis=(0, -1, 0), n=5)
        for a, b in (("nb", "Ei"), ("Ei", "N"), ("N", "Nb")): m.poly([g(*half[a], sx), g(*half[b], sx), g(0, -7.5, -.4)], D, .2)
    n = 3 if small else 4
    for i in range(-n + 1, n): x = i * 1.25; m.tube([g(x, -10.6 + abs(i) * .35, -5.0), g(x, -10.8 + abs(i) * .35, -7.4)], [.72 * k, .15 * k], light(c, .22), n=4)
    if not small:
        m.loft([[g(x, y, z) for x, y, z in r] for r in (((-7.4, -.5, -4), (-6.6, -.5, -7.5), (-5.6, .5, -7.5), (-6.4, .5, -4)), ((-6.2, -6.5, -8.6), (-5.4, -7, -12), (-4.2, -5, -12), (-5, -5, -8.6)), ((-3, -10.4, -9.2), (-2.6, -11, -13.4), (-2, -8.6, -13), (-2.4, -8.4, -9.2)), ((3, -10.4, -9.2), (2.6, -11, -13.4), (2, -8.6, -13), (2.4, -8.4, -9.2)), ((6.2, -6.5, -8.6), (5.4, -7, -12), (4.2, -5, -12), (5, -5, -8.6)), ((7.4, -.5, -4), (6.6, -.5, -7.5), (5.6, .5, -7.5), (6.4, .5, -4)))], c)
        for x in (-4.4, -2.6, -.9, .9, 2.6, 4.4): m.tube([g(x, -9.8 + abs(x) * .55, -9.4), g(x * 1.02, -10.6 + abs(x) * .55, -6.6 if abs(x) < 4 else -5.0)], [.85 * k, .1 * k], light(c, .22), n=4)
    if horns:
        for sx in (1, -1):
            m.tube([g(*p, sx) for p in ((7, 0, 6), (13, -.5, 6.6), (19, -2, 9.6), (22.5, -4.5, 16), (21.6, -6.5, 23), (17.6, -7.5, 29))], [3.9 * k, 3.7 * k, 3.4 * k, 2.8 * k, 1.8 * k, .1 * k], lambda i, j: ("#4a2c22" if i < 2 else (light(c, .1) if (i + j) % 2 else c)), n=6)
        for x, y, z in ((0, 1, 12), (4, 5, 10.5), (-4, 5, 10.5)): m.tube([g(x, y, z), g(x * 1.4, y + 2, z + 5)], [1.6 * k, 0], light(c, .1), n=4)


F_.FIG["brute"] = brute
