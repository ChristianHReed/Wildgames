"""
The wardrobe: every piece of clothing on its own, cut to whoever wears it. A piece reads the body it is put on (its rings,
its limbs, its joints) and what is already worn under it (`f.on`, metres of cloth at each place), so one piece fits every
race, man or woman, at every build, and any pieces go together. To add one: write a function and give it @piece.

    slot    what it takes the place of: a person wears one piece of each slot
    layer   the order pieces go on, from the skin out
    hides   what of the body need not be drawn under it
"""
import math
from mathutils.bvhtree import BVHTree
from kit import *
from figure import *
import hair as hr
from figures import helm as _helm, plaid

WEAR = {}
SLOTS = ["top", "legs", "feet", "hands", "armor", "straps", "belt", "shoulders", "cloak", "head"]


class Piece:
    def __init__(p, fn, title, slot, layer, dye, hides): p.name, p.fn, p.title, p.slot, p.layer, p.dye, p.hides = fn.__name__, fn, title, slot, layer, dye, set(hides)


def piece(title, slot, layer, dye, hides=()):
    def put(fn): WEAR[fn.__name__] = Piece(fn, title, slot, layer, dye, hides); return fn
    return put


def add(f, t, *where):
    for w in where: f.on[w] = f.on[w] + t


def hugged(f, t): return t / f.body.hug  # metres off the body, for the calls that take the body's own measure
def weave(a, k=.90): return lambda i, j: dark(a, k) if fleck(i, j) else a


def full(f): return bool(f.wears & {"kilt", "skirts", "robe"})  # something wide hangs from the waist
def broad(f): return .032 if f.thin == 1 and f.race == "dwarf" else 0.0  # their shoulders stand higher than the plain rule for capes


def ring_on(f, part, d, h, c, over, flare=0.0, jag=0.0, n=8):
    """a cuff, a strap or a band round a limb, over what is worn there"""
    from bases import profile
    P = profile(f, part); r = min(P, key=lambda q: abs(q[0] - d - h / 2))
    for a, b in zip(P, P[1:]):
        if a[0] <= d + h / 2 <= b[0]: r = tuple(lerp(p, q, (d + h / 2 - a[0]) / (b[0] - a[0])) for p, q in zip(a, b))
    f._band(part, d, h, c, r[1] + over, r[2] + over, y=r[4], n=n, flare=flare, jag=jag)


def sleeves(f, c, t, long=True, puff=0.0, cuff=None, at=.62, over=None):
    """over: the colour of what covers the shoulder itself (a vest over a shirt)"""
    from bases import profile
    from bases import arm
    s = f.s; o = f.on["arm"] + t; g = tall(f)
    for k in "RL":
        if long:
            e = profile(f, "farm" + k)[-1][0] - .008; arm(f, k, c, o, end=e, puff=puff, crumple=.005 * g)
            if cuff: ring_on(f, "farm" + k, e - .030, .032, cuff, o + .004, n=10)
        else:
            arm(f, k, c, o, end=s.ua * at, puff=puff, fore=False, crumple=.004 * g, col=(lambda i, j: over if i < 2 else c) if over else None)
            if cuff: ring_on(f, "uarm" + k, s.ua * (at - .09), s.ua * .11, cuff, o + puff + .003, n=10)
    add(f, t, "arm", *(["fore"] if long else []))


# ───────── next to the skin ─────────
@piece("Linen shirt", "top", 10, "#d9cdb0", ("torso", "arm", "top"))
def shirt(f, c):
    from bases import Z
    t = .007; f.torso(c, hugged(f, t), n=16, col=weave(c, .94)); f.skirt(c, top=Z(f, 1.02), hem=Z(f, .845), flare=.012, n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .004), rows=2)
    sleeves(f, c, t, puff=.010, cuff=dark(c, .84)); add(f, t, "chest", "waist")
    z = f.s.neck - .012; f.m.on("chest").tube([f.body.p(d, z - .040 * max(0, math.cos(math.radians(d))) ** 3, hugged(f, t + .003)) for d in range(-180, 181, 30)], [.007] * 13, dark(c, .82), n=4)
    for i in range(3): zz = Z(f, 1.395 - .032 * i); f.m.rod(f.body.p(-7, zz, hugged(f, t + .003)), f.body.p(7, zz - .012, hugged(f, t + .003)), .0032, .0032, "#7a5a3a", 4)


@piece("Wool tunic", "top", 12, "#4c6b3a", ("torso", "top"))
def tunic(f, c):
    from bases import Z
    t = .010; tr = light(mix(c, "#c9a24a", .45), .1); f.torso(c, hugged(f, t), n=16, col=weave(c)); f.skirt(c, top=Z(f, 1.03), hem=Z(f, .60), flare=.055, n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .003), rows=5, pleat=.006, trim=tr)
    sleeves(f, c, t, long=False, puff=.006, cuff=tr); add(f, t, "chest", "waist")
    z = f.s.neck - .014; f.m.on("chest").tube([f.body.p(d, z - .030 * max(0, math.cos(math.radians(d))) ** 3, hugged(f, t + .004)) for d in range(-180, 181, 30)], [.009] * 13, tr, n=4)


@piece("Laced bodice", "top", 12, "#8a4c2f", ("top",))
def bodice(f, c):
    from bases import Z, LINEN
    t = .009; o = hugged(f, t + f.on["chest"]); z1 = Z(f, 1.325); f.torso(c, o, z0=Z(f, .97), z1=z1, n=16, col=lambda i, j: c if j % 2 else dark(c, .87)); f.belt(light(LINEN, .2), z=z1, h=.026, off=o * .8, bk=None, part="chest")
    if not full(f): f.skirt(c, top=Z(f, 1.0), hem=Z(f, .865), flare=.02, n=14, jag=.03, off=o, gap=9, rows=2)
    from bases import shoulder_strap
    for sx in (-1, 1): shoulder_strap(f, sx, z1, dark(c, .87))
    for i in range(5):
        for sg in (1, -1): f.m.on("chest").rod(f.body.p(-13 * sg, Z(f, 1.045 + i * .044), o + hugged(f, .005)), f.body.p(13 * sg, Z(f, 1.085 + i * .044), o + hugged(f, .005)), .004, .004, "#e6dcc0", 4)
    add(f, t + .006, "chest"); add(f, t, "waist")


@piece("Long robe", "top", 12, "#6b4a6e", ("torso", "arm", "top", "hips"))
def robe(f, c):
    from bases import Z
    t = .009; tr = mix(light(c, .3), "#d8b45a", .5); f.torso(c, hugged(f, t), n=16, col=weave(c)); f.skirt(c, top=Z(f, 1.04), hem=Z(f, .13), flare=.13, n=18, jag=.0, off=hugged(f, t + f.on["waist"] + .003), rows=7, pleat=.010, trim=tr)
    f.panel(light(c, .16), w=.12, top=Z(f, 1.0), hem=Z(f, .20), off=hugged(f, t + .016), flare=.125, point=.0, rows=6, trim=tr); sleeves(f, c, t, puff=.012); add(f, t, "chest", "waist")
    from bases import profile
    for k in "RL": e = profile(f, "farm" + k)[-1][0]; ring_on(f, "farm" + k, e - .075, .075, tr, t + .010, flare=.026)
    z = f.s.neck - .012; f.m.on("chest").tube([f.body.p(d, z - .055 * max(0, math.cos(math.radians(d))) ** 3, hugged(f, t + .004)) for d in range(-180, 181, 30)], [.010] * 13, tr, n=4)


def collar(f, t, c, gap=26, high=.022, thick=.006):
    """a standing collar that rises off the shoulders of the shirt, open at the throat"""
    top = nape(f) - .004; r = f.neckr + .010; z1 = f.s.neck + high; G = []; N = 12; o = hugged(f, t + .006)
    for i, u in enumerate((0, .38, 1)):
        g = lerp(gap * .55, gap * 1.35, u); row = []
        for j in range(N + 1):
            d = lerp(g, 360 - g, j / N); a = math.radians(d); q = V((math.sin(a) * r * 1.16, .010 - math.cos(a) * r * 1.16, z1 - .006 * (j in (0, N)))); b = f.body.p(d, top, o); p = b.lerp(q, u); k = .55 * (1 - u) * u; row.append(V((p.x * (1 - k), p.y * (1 - k), p.z)))
        G.append(row)
    f.m.on("chest").sheet(G, thick, lambda i, j: c if (i + j) % 2 else dark(c, .92), away=lambda p: V((p.x, p.y, 0)), k=.03)


def nape(f): return f.shape["torso"][-2][0] * f.shape["H"]  # where a shirt's collar lies on the slope of the neck
def tall(f): return f.shape["H"] / 1.76


def lay(f, x, z, o):
    """the place on the front of the body seen at (x, z) from straight ahead, `o` metres of cloth over the skin"""
    rx = f.body.at(z)[0] + o; u = min(.999, abs(x) / rx); d = math.degrees(math.asin(u ** (1 / f.body.e))); return f.body.p(math.copysign(d, x), z, hugged(f, o))


def vee(f, lo, hi, w, o, c, thick=.002):
    """an open neck seen through the cloth: a wedge from a point at height `lo` to `w` wide on each side at `hi`"""
    N = 5; f.m.on("chest").sheet([[lay(f, w * lerp(.03, 1, u) * x, lerp(lo, hi, u), o) for x in (-1, -.5, 0, .5, 1)] for u in (1 - i / N for i in range(N + 1))], thick, c, away=lambda p: V((p.x * .5, -1, .2)), k=.03)


def neckline(f, t, c, depth=.095, wide=.76, band=.016, lace=False, skin=True, back=True):
    """a neck cut open in a wide V from the slopes of the shoulders, with a border of `c` along it and round behind. depth and band: shares of the height"""
    from bases import trunk
    H = f.shape["H"]; m = f.m.on("chest"); hi = nape(f) + .004 * H; lo = hi - depth * H; w = wide * f.body.at(hi)[0]; q = t + .002; b = band * H
    if skin: g0 = m.grain, m.facet; m.grain, m.facet = .010, .0; trunk(f, f.skin, low=lo - .035 * H); m.grain, m.facet = g0; vee(f, lo, hi, w, q + .003, f.skin)
    ln = math.hypot(w, hi - lo); a, e = w / ln, (hi - lo) / ln; N = 5
    for sx in (-1, 1):
        G = []
        for i in range(N + 1):
            u = 1 - i / N; x, z = w * u, lerp(lo, hi, u); X, Y = x + b * e, z - b * a
            if i == N: X, Y = 0, lo - b * 1.35
            G.append([lay(f, sx * x, z, q + .007), lay(f, sx * X, Y, q + .005)])
        m.sheet(G, .006, lambda i, j: c if i % 2 else dark(c, .90), away=lambda p: V((p.x * .6, -1, .3)), k=.06)
    if back:
        r = f.body.at(hi)[0] + q; d0 = math.degrees(math.asin(min(.999, w / r) ** (1 / f.body.e))) - 2; o = hugged(f, q + .003); m.sheet([[f.body.p(d, z, o) for z in (hi + .002, hi - b * .62)] for d in [d0 + (360 - 2 * d0) * j / 14 for j in range(15)]], .006, lambda i, j: c if i % 2 else dark(c, .90), away=lambda p: V((p.x, p.y, .6)), k=.06)
    if lace:
        for u in (.16, .38):
            for sg in (1, -1): m.rod(lay(f, -sg * (w * u + b * .5), lerp(lo, hi, u), q + .011), lay(f, sg * (w * (u + .16) + b * .4), lerp(lo, hi, u + .18), q + .011), .0034, .0034, "#5a3a26", 4)


# ───────── from the turnaround pictures ─────────
@piece("Belted tunic", "top", 12, "#6b6744", ("torso", "top"))
def smock(f, c):
    from bases import Z
    t = .009; tr = "#4a301c"; g = tall(f); hem = Z(f, .805 if f.sex == "m" else .935); f.torso(c, hugged(f, t), z1=nape(f), n=14, crumple=.005 * g)
    f.skirt(c, top=Z(f, .985), hem=hem, flare=.004, n=14, jag=.0, off=hugged(f, t + f.on["waist"] + .002), us=(0, .34, .66, .90, 1) if f.sex == "m" else (0, .4, .78, 1), crumple=.007 * g, col=lambda i, j: tr if i == 3 and f.sex == "m" else c)
    sleeves(f, c, t, long=False, puff=.004, cuff=tr); add(f, t, "chest", "waist"); neckline(f, t, tr, depth=.090 if f.sex == "m" else .082)


@piece("Laced tunic", "top", 12, "#4e5230", ("torso", "top"))
def lacetunic(f, c):
    from bases import Z
    t = .009; g = tall(f); f.torso(c, hugged(f, t), z1=nape(f), n=14, crumple=.007 * g); f.skirt(c, top=Z(f, .972), hem=Z(f, .84), flare=.006, n=14, jag=.0, off=hugged(f, t + f.on["waist"] + .002), us=(0, .34, .66, .93, 1), crumple=.009 * g)
    sleeves(f, c, t, long=False, puff=.005, cuff=dark(c, .86), at=.46 if f.race == "dwarf" else .62); add(f, t, "chest", "waist"); neckline(f, t, dark(c, .84), depth=.070, wide=.82, band=.013, lace=True)


@piece("Slit coat tunic", "top", 12, "#6b2522", ("torso", "arm", "top"))
def redcoat(f, c):
    from bases import Z, profile
    t = .010; g = tall(f); f.torso(c, hugged(f, t), z1=nape(f), n=14, crumple=.008 * g); under = "#4a3322"; f.skirt(under, top=Z(f, 1.0), hem=Z(f, .80), flare=.0, n=14, jag=.0, off=hugged(f, t + f.on["waist"]) * .6, rows=2)
    f.skirt(c, top=Z(f, .965), hem=Z(f, .775), flare=.012, n=14, jag=.0, off=hugged(f, t + f.on["waist"] + .008), gap=10, us=(0, .33, .66, .93, 1), crumple=.009 * g); sleeves(f, c, t, puff=.006); add(f, .006, "fore"); add(f, t, "chest", "waist"); neckline(f, t, dark(c, .82), depth=.060, wide=.85, band=.012)


@piece("Elven tunic", "top", 12, "#4f6585", ("torso", "arm", "top"))
def elventunic(f, c):
    from bases import Z
    t = .008; tr = dark(c, .74); f.torso(c, hugged(f, t), z1=nape(f), n=14, col=weave(c, .93), crumple=.004 * tall(f)); sleeves(f, c, t, puff=.005); o = hugged(f, t + f.on["waist"] + .003); m = f.m
    tail = lambda d: -.17 * f.shape["H"] / 1.86 * max(0, -math.cos(math.radians(d))) ** 3 - .045 * max(0, abs(math.sin(math.radians(d)))) ** 6 if f.shape else -.05 * max(0, -math.cos(math.radians(d))) ** 3
    f.skirt(c, top=Z(f, 1.02), hem=Z(f, .80), flare=.026, n=20, jag=.0, off=o, gap=8, rows=4, lift=tail, col=lambda i, j: tr if i == 3 or j in (0, 19) else (dark(c, .92) if fleck(i, j) else c)); f.skirt(light(c, .08), top=Z(f, 1.0), hem=Z(f, .82), flare=.016, n=14, jag=.0, off=o * .7, rows=2)
    for d in (152, -152): f.panel(tr, w=.034, top=Z(f, .99), hem=Z(f, .72), deg=d, off=o + hugged(f, .010), flare=.034, point=.0, rows=3)
    for i in range(2 if f.on["arm"] else 1):  # the short over-sleeve
        for k in "RL": ring_on(f, "uarm" + k, f.s.ua * .36, f.s.ua * .20, tr if i else c, f.on["arm"] + .006, flare=.010)
    z0, z1 = Z(f, 1.215), lerp(f.s.shz, f.s.neck, .72); P = lambda d, z, e: f.body.p(d, z, hugged(f, t + e)); m.on("chest")  # crossed over from the left shoulder
    m.sheet([[P(lerp(34, -20, i / 6), lerp(z1 - .02, z0 - .10, i / 6), .005), P(lerp(24, -34, i / 6), lerp(z1 - .02, z0 - .10, i / 6), .005)] for i in range(7)], .005, tr, away=lambda p: V((0, -1, 0)))
    m.sheet([[P(lerp(-34, 2, i / 4), lerp(z1 - .02, z0, i / 4), .007), P(lerp(-22, 8, i / 4), lerp(z1 - .02, z0 + .02, i / 4), .007)] for i in range(5)], .005, tr, away=lambda p: V((0, -1, 0)))
    neckline(f, t + .002, tr, depth=.070, wide=.60); collar(f, t + .002, tr); add(f, t, "chest", "waist"); return


@piece("Ranger vest and shirt", "top", 12, "#545a35", ("torso", "top"))
def rangervest(f, c):
    from bases import Z
    t = .007; g = tall(f); H = f.shape["H"]; linen = "#cdbb98"; dk = dark(c, .80); hi = nape(f); sleeves(f, linen, t + .004, long=False, puff=.004, cuff=dark(linen, .92), at=.42, over=c)
    f.torso(c, hugged(f, t + .005), z0=Z(f, .97), z1=hi, n=14, crumple=.004 * g); q = t + .008; w = f.body.at(hi)[0]
    vee(f, hi - .090 * H, hi + .004 * H, w * .98, q, linen); neckline(f, q + .003, linen, depth=.060, wide=.46, band=.010, back=False)
    ln = .090 * H; m = f.m.on("chest")
    for sx in (-1, 1):  # the vest's own edge, turned back
        m.sheet([[lay(f, sx * w * .98 * u, hi - ln * (1 - u), q + .006), lay(f, sx * min(w * 1.25, w * .98 * u + .016 * H * (u > 0)), hi - ln * (1 - u) - .012 * H * (1 if u else 1.9), q + .005)] for u in (1, .75, .5, .25, 0)], .006, dk, away=lambda p: V((p.x * .5, -1, .3)), k=.05)
        j = f.s.pivots()["uarmL" if sx > 0 else "uarmR"]; r = f.shape["arm"][0] * H; x0, x1 = -.030 * H, .034 * H  # and a cap drawn to a point over the shoulder
        m.sheet([[j + V((sx * x, y * r * k, z * r + dz)) for y, z in ((-1.22, -.55), (-1.12, .35), (-.5, 1.12), (0, 1.28), (.5, 1.12), (1.12, .35), (1.22, -.55))] for x, k, dz in ((x0, 1.02, .014 * H), (0, 1.04, .004 * H), (x1 * .75, .96, -.001 * H))] , .006, lambda i, j_: c if (i + j_) % 2 else dk, away=lambda p: V((0, p.y, 1)))
    f.skirt(c, top=Z(f, .985), hem=Z(f, .885), flare=.004, n=14, jag=.0, off=hugged(f, t + .005 + f.on["waist"]), rows=2, col=weave(c, .92), lift=lambda d: -.028 * H * (max(0, math.cos(math.radians(d))) ** 6 + max(0, -math.cos(math.radians(d))) ** 6) + .010 * H * abs(math.sin(math.radians(d))) ** 4)
    collar(f, t + .004, linen, gap=24, high=.026 * g, thick=.005); add(f, t + .005, "chest", "waist")


# ───────── legs ─────────
def breech(f, c, t, puff=0.0, end=None, col=None, n=10, crumple=.007):
    """drawn over both legs from the waist: to the ankle, or to `end` metres below the knee"""
    from bases import leg, Z
    s = f.s; o = f.on["thigh"] + t; g = tall(f); W = lambda z: hugged(f, t + .003); m = f.m.on("hips")
    from bases import seat_of, around, paired
    m.loft(seat_of(f, W(0)) + [around(f, lerp(s.hipz, s.waist, .55), W(0)), around(f, s.waist + .012, W(0)), around(f, s.waist + .014, -.002)], c, k=.06, cut=paired)
    for k in "RL": leg(f, k, c, o, end=end, puff=puff, col=col, crumple=crumple * g)
    add(f, t, "thigh", "waist"); add(f, t + .3 * crumple * g if end is None else 0, "shin")


@piece("Trousers", "legs", 5, "#5d4a38", ("leg", "hips"))
def trousers(f, c): breech(f, c, .007, puff=.005, crumple=.013 if f.race == "dwarf" else .010)


@piece("Striped breeches", "legs", 5, "#2f5357", ("hips",))
def breeches(f, c):
    st = lambda i, j: "#c5cbb6" if j % 4 == 1 else (c if j % 2 else dark(c, .85)); breech(f, c, .008, puff=.022, end=.055, col=st, n=16)
    for k in "RL": ring_on(f, "shin" + k, .040, .030, dark(c, .7), .012)


@piece("Plaid kilt", "legs", 6, "#24513f", ("hips",))
def kilt(f, c):
    from bases import Z
    f.skirt(c, top=Z(f, 1.03), hem=Z(f, .50), flare=.075, n=32, jag=.0, off=hugged(f, .012 + f.on["waist"]), pleat=.009, col=plaid(c, dark(c, .68), light(mix(c, "#8aa060", .5), .1), 4), rows=9); f.belt(dark(c, .6), z=Z(f, 1.015), h=.030, off=hugged(f, .016 + f.on["waist"]), bk=None); add(f, .010, "waist")


@piece("Layered skirt", "legs", 6, "#3f7c8a", ("hips",))
def skirts(f, c):
    from bases import Z
    o = f.on["waist"]; w = "#dfe2d6"; f.skirt(w, top=Z(f, 1.02), hem=Z(f, .36), flare=.10, n=18, jag=.0, off=hugged(f, .008 + o), rows=5, pleat=.008); f.skirt(light(c, .28), top=Z(f, 1.025), hem=Z(f, .42), flare=.105, n=14, jag=.09, off=hugged(f, .013 + o), gap=26, pleat=.010)
    f.skirt(c, top=Z(f, 1.03), hem=Z(f, .54), flare=.10, n=12, jag=.10, off=hugged(f, .019 + o), gap=54, pleat=.010); f.belt(dark(c, .7), z=Z(f, 1.015), h=.034, off=hugged(f, .022 + o), bk=None); add(f, .016, "waist")


# ───────── feet ─────────
def foot(f, c, sole=None, strap=None):
    """a boot's foot as one leather shape: slack folds at the ankle, a sloping instep, a blunt toe, a sole and a heel block. strap: a buckled strap over the instep"""
    from bases import profile, at_height
    s, m = f.s, f.m; H = f.shape["H"]; T, E, W = (v * H for v in f.shape["foot"]); toe = f.shape.get("toe", .05) * H; P = profile(f, "shinL"); y1 = P[-1][4]; hi = s.knee - P[-1][0]; r = P[-1][2]; o = f.on["shin"] + .006; fem = f.sex == "f" and f.thin < 1
    sole = sole or dark(c, .80); st = H * (.024 if fem else .018 if f.thin < 1 else .024); top = hi * 1.62; R = [(s.knee - p[0], p[1], p[2], 0, p[4]) for p in P]; n = 10
    S = [(E, W * .60, hi * .60), (E * .80, W * .80, hi * .84), (y1 - r * .1, W * .86, hi * .98), (y1 - r * 1.05, W * .88, hi * .93), (lerp(y1 - r, -T, .36), W * .94, lerp(hi * .9, toe, .62)), (-T * .66, W * 1.02, toe * 1.04), (-T * .86, W * .95, toe * .93), (-T * .97, W * .72, toe * .72), (-T, W * .56, toe * .45)]
    arch = lambda q, y, w, h, e=0.0: [q(-w - e, y, st), q(w + e, y, st), q(w * 1.02 + e, y, lerp(st, h, .52)), q(w * .74 + e * .8, y, lerp(st, h, .88)), q(w * .28, y, h + e), q(-w * .32, y, h + e), q(-w * .76 - e * .8, y, lerp(st, h, .86)), q(-w - e, y, lerp(st, h, .50))]
    for k in "RL":
        p = s.pivots()["shin" + k]; sx = -1 if k == "R" else 1; q = lambda x, y, z: V((p.x + sx * x, y, z)); m.on("shin" + k)
        m.loft([arch(q, *v) for v in S], lambda i, j: c if fleck(i, j) else dark(c, .90), k=.07)
        Q = []; turn = []
        for i, (z, e) in enumerate(((top, .000), (hi * 1.30, .0040), (hi * 1.08, -.001), (hi * .84, .004), (hi * .60, .0))):
            v = at_height(R, max(z, hi)); t = .5 * (i % 2); turn.append(t); e = o + e * H / 1.76 * 1.5; Q.append([q(math.sin(a) * (v[1] + e), v[4] - math.cos(a) * (v[2] + e), z + .004 * H * math.cos(a) * (0 < i < 3) + .003 * H * crease(i, j, 5)) for j, a in enumerate(2 * math.pi * (j + .5 + t) / n for j in range(n))])
        m.loft(Q, lambda i, j: c if fleck(i, j) else dark(c, .88), k=.07, turn=turn)
        up = st * (.55 if not fem else .72)
        m.loft([[q(-w * 1.05, y, z0), q(w * 1.08, y, z0), q(w * 1.08, y, st + .004), q(-w * 1.05, y, st + .004)] for y, w, z0 in ((E * 1.04, W * .62, 0), (E * .80, W * .84, 0), (E * .22, W * .88, 0), (E * .16, W * .88, up), (-T * .22, W * .92, up), (-T * .36, W * .97, 0), (-T * .70, W * 1.04, 0), (-T * .90, W * .96, 0), (-T * 1.04, W * .60, 0))], sole, k=.05)
        if strap:
            a, b = S[3], S[4]; e = .006 * H; w = .62; G = [[lerp(u, v, x) for u, v in zip(a, b)] for x in (.30, .30 + w)]; B = [arch(q, *g, e) for g in G]; m.sheet([[B[0][j], B[1][j]] for j in (1, 2, 3, 4, 5, 6, 7, 0)], .004, strap, k=.05, away=lambda v: V((v.x - p.x, 0, .6)))
            j = (B[0][2] + B[1][2] + B[0][1] + B[1][1]) / 4 + V((sx * .004, 0, .010 * H)); rr = .016 * H; D = [V((0, y, z)) for y, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            for i in range(4): m.rod(j + D[i] * rr, j + D[(i + 1) % 4] * rr, .0035 * H, .0035 * H, dark(BRASS, .8), 4)


def shaft(f, c, top, t=.006):
    """a boot's leg from height `top` down to its slack ankle"""
    from bases import shell, profile
    s = f.s; o = f.on["shin"] + t; g = tall(f); L = profile(f, "shinL")[-1][0]; d0 = max(.03, s.knee - top); d1 = s.knee - (s.knee - L) * 1.50; lo = max(d0 + .02, .58 * L)
    for k in "RL": shell(f, k, c, [(d0, o), (max(d0 + .012, .34 * L), o + .002 * g), (lo, o + .002 * g), (d1, o)], crumple=.0035 * g, grain=.06)
    return d0, o


@piece("Tall boots", "feet", 20, "#3f2d1d", ("foot",))
def boots(f, c):
    """a turned cuff under the knee, a leather leg and a foot with a sole and a heel; the dwarves' have a buckled strap"""
    from bases import shell
    H = f.shape["H"]; z0, z1 = (v * H for v in f.shape["cuff"]); foot(f, c, strap=dark(c, .86) if f.race == "dwarf" else None); d0, o = shaft(f, c, z0 - .012 * H); L = f.s.knee; cc = light(c, .05)
    for k in "RL":
        e = o + .012 * tall(f); shell(f, k, cc, [(L - z0 + .001, o - .002), (L - z0, e), (L - z1, e + .004 * tall(f)), (L - z1 + .001, o - .002)], fold="VAVA", grain=.05)


@piece("Fur boots", "feet", 20, "#6b3626", ("foot",))
def furboots(f, c):
    from bases import Z
    foot(f, c); d0, o = shaft(f, c, Z(f, .33)); q = "#c2a97c"; L = f.s.knee; h = .070 * L / .48
    for k in "RL": ring_on(f, "shin" + k, d0 + .010, h, dark(q, .82), o + .008, flare=.020, jag=.040, n=7); ring_on(f, "shin" + k, d0 - .016, h * .8, q, o + .012, flare=.022, jag=.030, n=7)


@piece("Shoes and leg wraps", "feet", 20, "#7a5a3c", ("foot",))
def wraps(f, c):
    foot(f, c); L = f.s.knee; w = "#b7a888"; o = f.on["shin"] + .006; n = 6; a = L * .16; b = L - .085
    for k in "RL":
        for i in range(n): d = lerp(a, b, i / n); ring_on(f, "shin" + k, d, (b - a) / n * 1.08, w if i % 2 else dark(w, .84), o, flare=.003)


# ───────── hands ─────────
@piece("Leather gloves", "hands", 30, "#4a2e1e", ("hand",))
def gloves(f, c):
    from bases import profile
    f.hands(c, fist="", scale=f.handk * 1.05, glove=c)
    for k in "RL": e = profile(f, "farm" + k)[-1][0]; ring_on(f, "farm" + k, e - .070 * f.s.fa / .285, .075 * f.s.fa / .285, dark(c, .86), f.on["fore"] + .008, flare=-.004)


@piece("Leather bracers", "hands", 30, "#4a3424", ())
def bracers(f, c):
    """three bands of thick leather lying over each other from the wrist up"""
    from bases import profile
    H = f.shape["H"]; o = f.on["fore"] + .006; P = profile(f, "farmL"); e = P[-1][0]; l = .115 * H if f.race == "dwarf" else .10 * H; w = max(r[1] for r in P) * (.88 if f.race == "dwarf" else 1) + o; w1 = lerp(P[-1][1] + o, w, .60 if f.race == "dwarf" else .35)
    for k in "RL":
        for i in range(3): u = i / 3; r = lerp(w, w1, u) + .004 * (2 - i) * tall(f); f._band("farm" + k, e - l + l * u, l * .36, c if i % 2 else dark(c, .90), r, r * 1.06, n=9, flare=.001)


@piece("Steel bracers", "hands", 30, "#8d98a1", ("hand",))
def steelbracers(f, c):
    from bases import grow, profile
    l = f.s.fa; g = "#4a3a34"; o = f.on["fore"] + .009; f.hands(g, fist="", scale=f.handk * 1.05, glove=g)
    for k in "RL":
        e = profile(f, "farm" + k)[-1][0]; grow(f, "farm" + k, g, o - .004, d0=l * .14, d1=e); grow(f, "farm" + k, c, o, d0=l * .18, d1=e - .020, col=lambda i, j: c if (i + j) % 2 else dark(c, .84))
        ring_on(f, "farm" + k, l * .15, .020, light(c, .2), o + .004, flare=.006); ring_on(f, "farm" + k, e - .034, .018, light(c, .2), o + .003)


# ───────── over the clothes ─────────
@piece("Leather jerkin", "armor", 40, "#7a4427", ())
def jerkin(f, c):
    from bases import Z
    t = .010; o = hugged(f, t + f.on["chest"]); w = hugged(f, t + f.on["waist"] + .003); f.torso(c, o, z0=Z(f, .96), z1=Z(f, 1.415), n=16, col=weave(c, .86)); f.skirt(c, top=Z(f, 1.02), hem=Z(f, .77), flare=.03 + .035 * full(f), n=14, jag=.035, off=w, gap=10, rows=2, col=weave(c, .86))
    for i in range(4): z = Z(f, 1.36 - i * .075); f.m.on("chest").gem(f.body.p(0, z, o + hugged(f, .003)), .009, BRASS, n=6)
    add(f, t, "chest", "waist"); f.strap(dark(c, .62), (-58, Z(f, 1.35)), (52, Z(f, 1.09)), w=.036, off=o + hugged(f, .006), studs="#b9bdb6"); 


@piece("Steel breastplate", "armor", 40, "#8d98a1", ())
def breastplate(f, c):
    from bases import Z
    t = .012; o = hugged(f, t + f.on["chest"]); f.torso("#5a3420", o * .7, z0=Z(f, .97), z1=Z(f, 1.22), n=16); f.cuirass(c, z0=Z(f, 1.10), z1=Z(f, 1.425), off=o, ridge=.012, c2=light(c, .14), n=16)
    for i, (z, k) in enumerate(((1.02, 0), (.965, .010))): f.skirt(c, top=Z(f, z), hem=Z(f, z - .085), flare=.022 + .014 * full(f), n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .004 + k), rows=1, col=weave(c, .84))
    add(f, t, "chest", "waist"); f.on["waist"] += .006


@piece("Long coat", "armor", 40, "#7f5a34", ())
def coat(f, c):
    from bases import Z
    t = .010; tr = "#23383f"; o = hugged(f, t + f.on["chest"]); f.skirt(c, top=Z(f, 1.04), hem=Z(f, .24), flare=.13, n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .004), gap=20, rows=6, pleat=.006, col=lambda i, j: tr if (i == 5 or j in (0, 15)) else (dark(c, .86) if fleck(i, j) else c))
    f.torso(c, o, z0=Z(f, 1.0), z1=Z(f, 1.44), n=16, col=lambda i, j: tr if j in (0, 15) else (dark(c, .86) if fleck(i, j) else c)); sleeves(f, c, t, puff=.004)
    from bases import profile
    for k in "RL": e = profile(f, "farm" + k)[-1][0]; ring_on(f, "farm" + k, e - .060, .055, tr, f.on["fore"] + .005, flare=.010)
    add(f, t, "chest", "waist")


@piece("Crossed straps", "straps", 45, "#4c3422", ())
def straps(f, c):
    """over each shoulder and across to the other side, front and back, meeting under the arm; a ring where they cross"""
    from bases import Z
    H = f.shape["H"]; o = hugged(f, f.on["chest"] + .006); w = (.036 if f.thin == 1 else .024) * H; hi = f.s.shz + .012 * H; lo = {("dwarf", "m"): .545, ("dwarf", "f"): .580}.get((f.race, f.sex), .665 if f.sex == "f" else .66) * H; a0 = 44; k = hugged(f, .005)
    for s, e in ((1, 0), (-1, k)):
        f.strap(c, (-a0 * s, hi), (90 * s, lo), w=w, off=o + e, n=11); f.strap(c, ((180 - a0) * s + (0 if s > 0 else 360), hi), (270 if s > 0 else 90, lo), w=w, off=o + e, n=11)
    F = [(p, q) for p, q, _ in f.m.faces if p == "chest" or isinstance(p, tuple)]; vs, fs = [], []
    for _, q in F: fs.append(list(range(len(vs), len(vs) + len(q)))); vs += q
    T = BVHTree.FromPolygons(vs, fs); m = f.m.on("chest")
    for sx in (-1, 1):  # over the top, lying on whatever is there
        a, b = f.body.p(sx * a0, hi, o), f.body.p(sx * (180 - a0), hi, o); P = [a - V((0, 0, .010))]; x = (a.x + b.x) / 2
        for u in (.18, .38, .60, .82):
            y = lerp(a.y, b.y, u); h, *_ = T.ray_cast(V((x, y, f.s.neck + .3)), V((0, 0, -1))); P.append((h or V((x, y, f.s.shz))) + V((0, 0, .004)))
        P.append(b - V((0, 0, .010))); m.lock(P, [V((sx * .3, -1, .5)), V((sx * .2, -.7, 1)), V((sx * .2, -.1, 1)), V((sx * .2, .1, 1)), V((sx * .2, .7, 1)), V((sx * .3, 1, .5))], [w] * 6, [.007] * 6, c, k=.04)
    z = lerp(hi, lo, a0 / (90 + a0)); p = f.body.p(0, z, o + k + hugged(f, .010)); r = w * .86; D = [V((0, 0, r * 1.15)), V((r, 0, 0)), V((0, 0, -r * 1.15)), V((-r, 0, 0))]; met = BRASS if f.race == "dwarf" and f.sex == "m" else "#8f8b80"
    for i in range(4): m.rod(p + D[i], p + D[(i + 1) % 4], .0042 * H, .0042 * H, met, 4)


@piece("Wristbands", "hands", 30, "#4a2e1e", ())
def wristbands(f, c):
    from bases import grow, profile
    for k in "RL": e = profile(f, "farm" + k)[-1][0]; ring_on(f, "farm" + k, e - .070, .058, c, f.on["fore"] + .005, flare=.002); ring_on(f, "farm" + k, e - .046, .010, dark(c, .7), f.on["fore"] + .008)


def buckled(f, c, h, z, met, r=None):
    """a wide belt lying close, with a big plain frame of a buckle, its prong and two keeper loops"""
    H = f.shape["H"]; o = hugged(f, f.on["waist"] + .004); m = f.m; h *= H; f.belt(c, h=h / (.5 + .5 * f.thin), z=z, off=o, bk=None, n=18, low=lambda d: f._clear(d, z - h / 2) + hugged(f, .004)); r = (r or .62) * h; at = f.body.p(0, z, o) + V((0, -.012, 0)); m.on("hips"); D = [V((x * r * 1.08, 0, y * r)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; b = r * .15
    ring = lambda k, y: [at + V((x * k * r * 1.08, y, q * k * r)) for x, q in ((-1, -.62), (-.70, -1), (.70, -1), (1, -.62), (1, .62), (.70, 1), (-.70, 1), (-1, .62), (-1, -.62))]
    m.sheet([ring(1.0, .003), ring(.95, -.006), ring(.72, -.006), ring(.67, .003)], .003, met, away=lambda p: V((0, -1, 0)), k=.06)
    m.rod(at + V((-r, -.002, 0)), at + V((r * .75, -.004, 0)), b * .6, b * .5, dark(met, .85), 4)
    for d in (24, 34): m.tube([f.body.p(d, z + s_ * h * .58, o + hugged(f, .008)) for s_ in (-1, 1)], [.0055 * H] * 2, dark(c, .80), n=4)
    return o


def satchel(f, c, deg, z, w=.062, h=.085, d=.036, met=BRASS):
    """a belt pouch: a deep leather box, wider below, under a flap that comes down to a point. sizes: shares of the height"""
    H = f.shape["H"]; w, h, d = w * H, h * H, d * H; s = f.s; zz = max(z - h * .5, s.hipz - .02); n = f.body.n(deg, zz); side = V((-n.y, n.x, 0)); tilt = V((0, 0, 1)) - n * .10; tilt.normalize(); base = f.body.p(deg, zz, f._clear(deg, z - h * .5) * (.75 if f.thin == 1 else 1) + hugged(f, f.on["waist"] + .002)); at = V((base.x, base.y, z)) - n * (.022 if f.thin == 1 else .010) * H; m = f.m.on("hips")
    P = lambda x, y, u: at + side * (x * w / 2) + n * (y * d) - tilt * (u * h)
    ring = lambda u, k, q: [P(-k, 0, u), P(k, 0, u), P(k, q * .78, u), P(k * .72, q, u), P(-k * .72, q, u), P(-k, q * .78, u)]
    m.loft([ring(0, .82, .62), ring(.30, .92, .92), ring(.80, 1.0, 1.0), ring(1, .80, .80)], lambda i, j: c if fleck(i, j) else dark(c, .9), k=.06); q = light(c, .06)
    m.sheet([[P(x, y, u) for x in (-1, -.5, 0, .5, 1)] for y, u in ((-.02, -.05), (.60, -.07), (1.03, .16))] + [[P(x, 1.14, .34 + .22 * (1 - abs(x))) for x in (-1, -.5, 0, .5, 1)]], .006, lambda i, j: q if (i + j) % 2 else dark(q, .9), away=lambda p: n + V((0, 0, .5)), k=.05)
    m.gem(P(0, 1.18, .44), .0085 * H, met, axis=n, n=4)


@piece("Simple belt", "belt", 50, "#4a3220", ())
def plainbelt(f, c):
    from bases import Z
    H = f.shape["H"]; z = Z(f, .985); o = buckled(f, c, .031, z, "#8f8b82", r=.70); f.panel(c, w=.021 * H, top=z - .01, hem=z - .095 * H, deg=32, off=o + hugged(f, .010), flare=.012, point=.010, rows=3); satchel(f, c, 146, z - .012 * H, w=.056, h=.072, met=dark(c, .7))


@piece("Leather tassets", "belt", 50, "#54391f", ())
def tassets(f, c):
    """a belt, a second one slung low behind, and at each hip a leather plate drawn down to a point over a shorter one"""
    from bases import Z
    H = f.shape["H"]; z = Z(f, .985); o = buckled(f, c, .032, z, "#a09674", r=.66); f.belt(dark(c, .92), h=.030, z=z - .036 * H, off=o + max(0, f._clear(180, z - .036 * H)) * .8, bk=None, tilt=.0)
    for sx in (-1, 1):
        for d, hm, w, e in ((118, .100, .060, .004), (64, .092, .058, .006), (90, .150, .078, .014)): f.panel(light(c, .06 * (d == 90)), w=w * H, top=z - .014 * H, hem=z - hm * H, deg=sx * d, off=o + hugged(f, e), flare=.016, point=.034 * H, rows=3, t=.006)


@piece("Belt and pouches", "belt", 50, "#4a3020", ())
def belt(f, c):
    """a broad belt with a big buckle; the women's also has a second strap slung across the hips. One pouch on a human, one at each hip on a dwarf"""
    from bases import Z
    H = f.shape["H"]; dw = f.race == "dwarf"; z = Z(f, .985 if dw else 1.0); m = f.sex == "m"; met = BRASS if m or not dw else "#8f8b82"; o = buckled(f, c, (.062 if m else .052) if dw else .038, z, met, r=.70 if dw else .64)
    if not dw:  # the second strap, slung lower to the side the pouch hangs on
        zz = lambda d: z - (.034 + .016 * math.sin(math.radians(d))) * H; e = lambda d, q: f.body.p(d, q, max(o, f._clear(d, q) + hugged(f, f.on["waist"])) + hugged(f, .006)); f.m.on("hips").sheet([[e(d, zz(d) + .0095 * H), e(d, zz(d) - .0095 * H)] for d in range(-180, 181, 20)], .006, lambda i, j: light(c, .05) if i % 2 else c, away=lambda p: V((p.x, p.y, 0)), k=.05)
    for d in ((84, -84) if dw else (76,)): satchel(f, light(c, .04), d, z - (.030 if dw else .024) * H, *((.080, .105, .042) if dw else (.066, .090, .038)), met=met)


@piece("War belt", "belt", 50, "#4a2519", ())
def warbelt(f, c):
    from bases import Z
    o = hugged(f, f.on["waist"] + .012); f.belt(c, h=.095, z=Z(f, 1.02), off=o, bk=None); f.belt(light(c, .1), h=.040, z=Z(f, 1.02), off=o + hugged(f, .007), bk="round", bs=.052, bcol="#b9bdb6")
    for d in (-30, -11, 11, 30): f.panel(light(c, .10 if d % 3 else .16), w=.072 * f.body.at(f.s.waist)[0] / .104, top=Z(f, .985), hem=Z(f, .66 - .03 * (abs(d) < 20)), deg=d, off=o + hugged(f, .004), point=.014, rows=4, flare=.05)


@piece("Steel shoulders", "shoulders", 60, "#8d98a1", ())
def pauldrons(f, c): f.pauldron(c, 4, size=1.22 + f.on["arm"] * 14, c2=dark(c, .84), rivet=light(c, .4))


@piece("Fur mantle", "shoulders", 65, "#cdbb90", ())
def pelt(f, c): f.fur(c, low=.13 * (f.s.shz - f.s.waist) / .4, size=1.15 * (1 if f.thin < 1 else .8), off=f.on["chest"] * .6, c2=dark(c, .84), gap=26, spikes=10, n=18, back=.06, jag=.05)


@piece("Pointed mantle", "shoulders", 65, "#4a505e", ())
def mantle(f, c):
    """two layers over the shoulders, each drawn to a point at the shoulder and between the blades, and a brooch"""
    k = (f.s.shz - f.s.waist) / .4; su = f.mantle; n = 24; hi = f.s.shz + .085; m = f.m.on("chest"); e = f.on["chest"] * .8 + broad(f)
    for q, (lo, o, cc) in enumerate(((.105, .012, dark(c, .84)), (.055, .024, c))):
        G = []
        for i in range(4):
            u = i / 3; r = []
            for j in range(n + 1):
                d = lerp(24, 336, j / n); a = math.radians(d); side = max(0, abs(math.sin(a))) ** 10; back = max(0, -math.cos(a)) ** 6; low = (lo + .012 * side + (.13 - .04 * q) * back) * k; z = lerp(hi, f.s.shz + .02 - low, u); p = su.p(d, max(z, f.s.shz - .10 * k), o + e + .004 * i + (.030 * side + .010 * back) * u * u); r.append(V((p.x, p.y, z)))
            G.append(r)
        m.sheet(G, .008, lambda i, j, cc=cc: dark(cc, 1.05 if (j // 2) % 2 else .92), inner=dark(cc, .5))
    b = f.body.p(0, f.s.shz - .055 * k, e + .030); r = .030 * k; D = [V((0, 0, r)), V((r * .85, 0, 0)), V((0, 0, -r)), V((-r * .85, 0, 0))]; t = b + V((0, -.014, 0)); m.solid([([b + D[i], b + D[(i + 1) % 4], t], "#a8a48f") for i in range(4)] + [([b + x for x in D], "#6b675a")])


@piece("Travel cloak", "cloak", 55, "#465836", ())
def cloak(f, c):
    from bases import Z
    k = (f.s.shz - f.s.waist) / .4; f.cloak(c, hem=Z(f, .20), half=82, fold=.028, n=12, spread=.11 + .05 * full(f), off=.024 + broad(f) + f.on["chest"], back=.07, jag=.04); f.cape(c, low=.12 * k, jag=.03, n=14, off=.004 + 1.4 * broad(f) + f.on["chest"] * .8, c2=dark(c, .84)); f.m.on("chest").gem(f.mantle.p(0, f.s.shz + .03 * k, .040), .020, BRASS, axis=(0, -1, .3), n=7)


@piece("Hooded cape", "cloak", 55, "#8f3229", ("hair", "fronts"))
def hood(f, c):
    from bases import Z
    k = (f.s.shz - f.s.waist) / .4; f.cloak(c, hem=Z(f, .42), half=74, fold=.026, n=10, spread=.09 + .07 * full(f), off=.024 + broad(f) + f.on["chest"], jag=.07); f.cape(c, low=.12 * k, jag=.04, n=14, off=.004 + 1.4 * broad(f) + f.on["chest"] * .8, c2=dark(c, .84)); f.cowl(c, r=.044)
    if f.head: f.hood_up(f.head, c)
    else: f.hood_down(c, 1.05)


@piece("Iron helm", "head", 70, "#6f7c88", ("hair",))
def ironhelm(f, c):
    if f.head: _helm(f, f.head, c, guard=True)


@piece("Horned helm", "head", 70, "#527180", ("hair",))
def hornhelm(f, c):
    if f.head: _helm(f, f.head, c, horns="#d8cba8")


@piece("Leather cap", "head", 70, "#74342d", ("hairtop",))
def cap(f, c):
    """a close cap with a turned band and a brass lozenge at the brow"""
    h = f.head
    if not h: return
    import hair as hr
    T = [(8, 10.2, -10.8, 13.0), (13, 10.6, -11.8, 13.4), (17, 10.4, -12.0, 12.9), (20.5, 9.2, -11.4, 11.4), (23.6, 6.6, -8.8, 8.4), (25.6, 2.6, -3.6, 4.0), (26.2, .4, .2, .8)]; m = f.m
    lo = [(0, 17.0), (50, 15.8), (90, 13.2), (180, 9.4)]; hr.helm(h, T, c, [(q, z + 1.6) for q, z in lo], n=16, rows=4, both=True, rough=.22, t=1.0, k=.08)
    at = hr.helm(h, T, light(c, .03), lo, [(q, z + 4.0) for q, z in lo], n=16, rows=1, both=True, off=.8, rough=.0, t=1.3, k=.05)
    a, b = h.g(at(0, 16.9, .8)), h.g(at(0, 21.0, .8)); up = (b - a) / 2; w = V((2.4 * h.k, 0, 0)); d = V((0, -up.z, up.y)).normalized(); mid = (a + b) / 2 + d * -.25 * h.k; up = up.normalized() * 2.7 * h.k; q = [mid + up, mid + w, mid - up, mid - w]
    m.on("head").solid([([q[i], q[(i + 1) % 4], q[(i + 1) % 4] * .55 + mid * .45 + d * .8 * h.k, q[i] * .55 + mid * .45 + d * .8 * h.k], dark(BRASS, .80)) for i in range(4)] + [([p * .55 + mid * .45 + d * .8 * h.k for p in q], BRASS), (q, dark(BRASS, .6))])
