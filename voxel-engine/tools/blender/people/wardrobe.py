"""
The wardrobe: every piece of clothing on its own, cut to whoever wears it. A piece reads the body it is put on (its rings,
its limbs, its joints) and what is already worn under it (`f.on`, metres of cloth at each place), so one piece fits every
race, man or woman, at every build, and any pieces go together. To add one: write a function and give it @piece.

    slot    what it takes the place of: a person wears one piece of each slot
    layer   the order pieces go on, from the skin out
    hides   what of the body need not be drawn under it
"""
import math
from kit import *
from figure import *
import hair as hr
from figures import helm as _helm, plaid
import creatures as cr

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


def sleeves(f, c, t, long=True, puff=0.0, cuff=None):
    from bases import profile
    from bases import arm
    s = f.s; o = f.on["arm"] + t
    for k in "RL":
        if long:
            e = profile(f, "farm" + k)[-1][0] - .008; arm(f, k, c, o, end=e, puff=puff)
            if cuff: ring_on(f, "farm" + k, e - .030, .032, cuff, o + .004, n=10)
        else:
            arm(f, k, c, o, end=s.ua * .62, puff=puff, fore=False)
            if cuff: ring_on(f, "uarm" + k, s.ua * .55, s.ua * .09, cuff, o + puff + .003, n=10)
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
    top = lerp(f.s.shz, f.s.neck, .50) - .006; r = f.neckr + .010; z1 = f.s.neck + high; G = []; N = 12; o = hugged(f, t + .006)
    for i, u in enumerate((0, .38, 1)):
        g = lerp(gap * .55, gap * 1.35, u); row = []
        for j in range(N + 1):
            d = lerp(g, 360 - g, j / N); a = math.radians(d); q = V((math.sin(a) * r * 1.16, .010 - math.cos(a) * r * 1.16, z1 - .006 * (j in (0, N)))); b = f.body.p(d, top, o); p = b.lerp(q, u); k = .55 * (1 - u) * u; row.append(V((p.x * (1 - k), p.y * (1 - k), p.z)))
        G.append(row)
    f.m.on("chest").sheet(G, thick, lambda i, j: c if (i + j) % 2 else dark(c, .92), away=lambda p: V((p.x, p.y, 0)), k=.03)


def neckline(f, t, c, depth=.10, wide=15, lace=False):
    """an open neck cut in a V, edged with `c`: the skin inside it and a border lying on the cloth"""
    from bases import Z
    m = f.m.on("chest"); top = lerp(f.s.shz, f.s.neck, .50); lo = top - depth * f.shape["H"] / 1.75 if f.shape else top - depth * .55; o = hugged(f, t + .002); N = 5; P = lambda u, d, e: f.body.p(d, lerp(lo, top, u), o + hugged(f, e)); w = lambda u: 1.5 + wide * u ** 1.25
    m.loft([f.ring(z, 0, 24) for z in (lo - .03, lerp(lo, top, .5), top, max(f.s.neck - .038, lerp(top, f.s.neck, .2)))], f.skin, k=.012)  # (the chest behind the opening)
    m.sheet([[P(i / N, w(i / N) * x, .001) for x in (-1, -.5, 0, .5, 1)] for i in range(N, -1, -1)], .002, f.skin, away=lambda p: V((0, -1, 0)), k=.012)
    for sx in (-1, 1): m.sheet([[P(i / N, sx * w(i / N) * .96, .005), P(max(0, i / N - .06), sx * (w(i / N) + 9.5), .005)] for i in range(N, -1, -1)], .006, c, away=lambda p: V((p.x * .4, -1, 0)), k=.03)
    m.sheet([[f.body.p(d, z, o + hugged(f, .004)) for z in (top + .006, top - .016 * f.s.shz)] for d in [wide + 1.5 + (360 - 2 * wide - 3) * j / 16 for j in range(17)]], .006, c, k=.03)
    if lace:
        for u in (.30, .62):
            for sg in (1, -1): m.rod(P(u, -(w(u) + 3) * sg, .010), P(u + .18, (w(u) + 3) * sg, .010), .0032, .0032, "#5a3a26", 4)


# ───────── from the turnaround pictures ─────────
@piece("Belted tunic", "top", 12, "#646a42", ("torso", "top"))
def smock(f, c):
    from bases import Z
    t = .009; tr = "#54361f"; f.torso(c, hugged(f, t), z1=lerp(f.s.shz, f.s.neck, .50), n=16, col=weave(c, .93)); lo = .805 if f.sex == "m" else .865
    f.skirt(c, top=Z(f, 1.02), hem=Z(f, lo), flare=.020, n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .003), rows=3, col=lambda i, j: tr if i == 2 and f.sex == "m" else (dark(c, .93) if fleck(i, j) else c))
    sleeves(f, c, t, long=False, puff=.004, cuff=tr); add(f, t, "chest", "waist"); neckline(f, t, tr)


@piece("Laced tunic", "top", 12, "#46552f", ("torso", "top"))
def lacetunic(f, c):
    from bases import Z
    t = .009; f.torso(c, hugged(f, t), z1=lerp(f.s.shz, f.s.neck, .50), n=16, col=weave(c)); f.skirt(c, top=Z(f, 1.02), hem=Z(f, .80), flare=.024, n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .003), rows=3, col=weave(c))
    sleeves(f, c, t, long=False, puff=.005, cuff=dark(c, .86)); add(f, t, "chest", "waist"); neckline(f, t, dark(c, .84), depth=.075, wide=12, lace=True)


@piece("Slit coat tunic", "top", 12, "#702428", ("torso", "arm", "top"))
def redcoat(f, c):
    from bases import Z, profile
    t = .010; f.torso(c, hugged(f, t), n=16, col=weave(c)); f.skirt(dark(c, .45), top=Z(f, 1.0), hem=Z(f, .80), flare=.006, n=14, jag=.0, off=hugged(f, t + f.on["waist"]) * .6, rows=2); f.skirt(c, top=Z(f, 1.02), hem=Z(f, .775), flare=.030, n=16, jag=.0, off=hugged(f, t + f.on["waist"] + .011), gap=9, rows=3, col=weave(c)); sleeves(f, c, t, puff=.006); add(f, .006, "fore"); add(f, t, "chest", "waist")


@piece("Elven tunic", "top", 12, "#4f6585", ("torso", "arm", "top"))
def elventunic(f, c):
    from bases import Z
    t = .008; tr = dark(c, .74); f.torso(c, hugged(f, t), z1=lerp(f.s.shz, f.s.neck, .50), n=16, col=weave(c, .93)); sleeves(f, c, t, puff=.005); o = hugged(f, t + f.on["waist"] + .003); m = f.m
    tail = lambda d: -.17 * f.shape["H"] / 1.86 * max(0, -math.cos(math.radians(d))) ** 3 - .045 * max(0, abs(math.sin(math.radians(d)))) ** 6 if f.shape else -.05 * max(0, -math.cos(math.radians(d))) ** 3
    f.skirt(c, top=Z(f, 1.02), hem=Z(f, .80), flare=.026, n=20, jag=.0, off=o, gap=8, rows=4, lift=tail, col=lambda i, j: tr if i == 3 or j in (0, 19) else (dark(c, .92) if fleck(i, j) else c)); f.skirt(light(c, .08), top=Z(f, 1.0), hem=Z(f, .82), flare=.016, n=14, jag=.0, off=o * .7, rows=2)
    for d in (152, -152): f.panel(tr, w=.034, top=Z(f, .99), hem=Z(f, .72), deg=d, off=o + hugged(f, .010), flare=.034, point=.0, rows=3)
    for i in range(2 if f.on["arm"] else 1):  # the short over-sleeve
        for k in "RL": ring_on(f, "uarm" + k, f.s.ua * .36, f.s.ua * .20, tr if i else c, f.on["arm"] + .006, flare=.010)
    z0, z1 = Z(f, 1.215), lerp(f.s.shz, f.s.neck, .72); P = lambda d, z, e: f.body.p(d, z, hugged(f, t + e)); m.on("chest")  # crossed over from the left shoulder
    m.sheet([[P(lerp(34, -20, i / 6), lerp(z1 - .02, z0 - .10, i / 6), .005), P(lerp(24, -34, i / 6), lerp(z1 - .02, z0 - .10, i / 6), .005)] for i in range(7)], .005, tr, away=lambda p: V((0, -1, 0)))
    m.sheet([[P(lerp(-34, 2, i / 4), lerp(z1 - .02, z0, i / 4), .007), P(lerp(-22, 8, i / 4), lerp(z1 - .02, z0 + .02, i / 4), .007)] for i in range(5)], .005, tr, away=lambda p: V((0, -1, 0)))
    neckline(f, t + .002, tr, depth=.075, wide=13); collar(f, t + .002, tr); add(f, t, "chest", "waist"); return


@piece("Ranger vest and shirt", "top", 12, "#3f5a34", ("torso", "top"))
def rangervest(f, c):
    from bases import Z
    t = .008; cr_ = "#dccfb2"; sleeves(f, cr_, t, long=False, puff=.008, cuff=dark(cr_, .9)); add(f, t, "chest", "waist"); z1 = lerp(f.s.shz, f.s.neck, .72); f.torso(cr_, hugged(f, t), z0=Z(f, 1.15), z1=z1, n=16, col=weave(cr_, .95)); o = hugged(f, t + .007)
    neckline(f, t, cr_, depth=.095, wide=9); V_ = lambda i, j: cr_ if False else (dark(c, .86) if fleck(i, j) else c); f.torso(c, o, z0=Z(f, .97), z1=Z(f, 1.285), n=16, col=V_); m = f.m.on("chest"); top = Z(f, 1.435); lo = Z(f, 1.25)
    for sx in (-1, 1):  # each side of the open neck, over the shoulder and out past it
        G = [[f.body.p(sx * lerp(d0, d1, u), lerp(za, zb, u), o + hugged(f, .004)) for u in (0, .33, .66, 1)] for d0, d1, za, zb in ((2, 88, lo - .02, lo - .02), (14, 92, lerp(lo, top, .4), lerp(lo, top, .4)), (26, 92, lerp(lo, top, .8), lerp(lo, top, .74)), (50, 90, top + .004, top - .012))]
        G.append([f.body.p(sx * lerp(118, 92, u), top - .012 * u, o + hugged(f, .004)) for u in (0, .33, .66, 1)]); G.append([f.body.p(sx * lerp(178, 92, u), lo, o + hugged(f, .004)) for u in (0, .33, .66, 1)]); m.sheet(G, .007, V_, away=lambda p: V((p.x, p.y, .1)))
        j = f.s.pivots()["uarmL" if sx > 0 else "uarmR"]; h = f.s.shz; w = f.arm * .066; m.sheet([[j + V((sx * x, y, z)) for y, z in ((-.050 * w / .034, -.012), (-.022, w * 1.25), (.022, w * 1.25), (.050 * w / .034, -.012))] for x, z in ((-.045, 0), (.030, 0))], .007, dark(c, .9), away=lambda p: V((0, p.y, 1)))
    f.skirt(c, top=Z(f, 1.02), hem=Z(f, .845), flare=.018, n=14, jag=.03, off=hugged(f, t + .008 + f.on["waist"]), gap=5, rows=2, col=V_)
    collar(f, t, cr_, gap=24, high=.026, thick=.005); add(f, .008, "chest", "waist")


# ───────── legs ─────────
def breech(f, c, t, puff=0.0, end=None, col=None, n=10):
    """drawn over both legs from the waist: to the ankle, or to `end` metres below the knee"""
    from bases import leg, hare_thigh, Z
    s = f.s; o = f.on["thigh"] + t; zs = [s.hipz - .035, s.hipz, lerp(s.hipz, s.waist, .5), s.waist + .012]; W = lambda z: hugged(f, t + .003); m = f.m.on("hips")
    m.loft([[V((q.x * .62, q.y * .72, s.hipz - .080 * f.leg - .040)) for q in f.ring(s.hipz - .05, W(0), 14)]] + [f.ring(z, W(z), 14) for z in zs] + [f.ring(s.waist + .014, -.002, 14)], c)
    for k, sx in (("R", -1), ("L", 1)):
        if f.race == "burrow": hare_thigh(f, k, sx, c, o, puff + .010); continue
        leg(f, k, c, o, end=end, puff=puff, col=col, n=n)
    add(f, t, "thigh", "waist"); add(f, t if end is None else 0, "shin")


@piece("Trousers", "legs", 5, "#5d4a38", ("leg", "hips"))
def trousers(f, c): breech(f, c, .007, puff=.004)


@piece("Striped breeches", "legs", 5, "#2f5357", ("hips",))
def breeches(f, c):
    st = lambda i, j: "#c5cbb6" if j % 4 == 1 else (c if j % 2 else dark(c, .85)); breech(f, c, .008, puff=.022, end=.055, col=st, n=16)
    if f.race != "burrow":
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
def foot(f, c, sole=None):
    """a boot's foot: a round toe cap, a strap over the instep, a thick sole and a heel"""
    from bases import profile
    s, m = f.s, f.m; T, E, W = (v * f.shape["H"] for v in f.shape["foot"]); P = profile(f, "shinL")[-1]; y1 = P[4]; hi = s.knee - P[0]; o = f.on["shin"] + .008; sole = sole or dark(c, .55); st = hi * .15
    for k in "RL":
        p = s.pivots()["shin" + k]; sx = -1 if k == "R" else 1; q = lambda x, y, z: V((p.x + sx * x, y, z)); m.on("shin" + k)
        H = [(E * .94, W * .62, hi * .62), (E * .66, W * .82, hi * 1.0), (y1 - P[2] * .2, W * .88, hi * 1.10), (y1 - P[2] * 1.25, W * .92, hi * 1.0), (-T * .44, W * 1.0, hi * .80), (-T * .72, W * 1.05, hi * .68), (-T * .92, W * .84, hi * .52), (-T, W * .48, hi * .34)]
        m.loft([[q(-w * .96, y, st), q(w * 1.0, y, st), q(w * 1.02, y, st + (h - st) * .45), q(w * .60, y, h), q(-w * .60, y, h), q(-w * .98, y, st + (h - st) * .45)] for y, w, h in H], lambda i, j: c if (i + j) % 3 else dark(c, .88))
        m.loft([[q(-w * 1.05, y, z0), q(w * 1.09, y, z0), q(w * 1.09, y, st + .003), q(-w * 1.05, y, st + .003)] for y, w, z0 in ((E, W * .70, 0), (E * .60, W * .88, 0), (E * .30, W * .90, 0), (E * .26, W * .90, st * .45), (-T * .30, W * .94, st * .45), (-T * .38, W * .97, 0), (-T * .76, W * 1.0, 0), (-T * .95, W * .82, 0), (-T * 1.03, W * .50, 0))], sole)
        ring_on(f, "shin" + k, s.knee - hi * 1.42, hi * .24, dark(c, .74), o + .003)


def shaft(f, c, top, t=.008):
    from bases import grow, Z
    from bases import profile
    s = f.s; o = f.on["shin"] + t; d0 = max(.03, s.knee - Z(f, top)); d1 = profile(f, "shinL")[-1][0] + .02
    for k in "RL": grow(f, "shin" + k, c, o, d0=d0, d1=d1, col=lambda i, j: c if i % 2 else dark(c, .88))
    return d0, o


def paws(f, cols):
    for k, sx in (("R", -1), ("L", 1)): cr.hare_wraps(f, k, sx, cols)


@piece("Tall boots", "feet", 20, "#6b3f24", ("foot",))
def boots(f, c):
    if f.race == "burrow": return paws(f, (c, dark(c, .8)))
    foot(f, c); d0, o = shaft(f, c, .40); L = f.s.knee
    for k in "RL":
        ring_on(f, "shin" + k, d0 - .022, .075 * L / .48, light(c, .08), o + .010, flare=.008)
        for u in (.40, .68): ring_on(f, "shin" + k, lerp(d0, L, u), .018, dark(c, .62), o + .002)


@piece("Fur boots", "feet", 20, "#6b3626", ("foot",))
def furboots(f, c):
    if f.race == "burrow": return paws(f, (c, "#c2a97c"))
    foot(f, c); d0, o = shaft(f, c, .33); q = "#c2a97c"; L = f.s.knee; h = .070 * L / .48
    for k in "RL": ring_on(f, "shin" + k, d0 + .010, h, dark(q, .82), o + .008, flare=.020, jag=.040, n=7); ring_on(f, "shin" + k, d0 - .016, h * .8, q, o + .012, flare=.022, jag=.030, n=7)


@piece("Shoes and leg wraps", "feet", 20, "#7a5a3c", ("foot",))
def wraps(f, c):
    if f.race == "burrow": return paws(f, ("#cdb98e", "#7a6a55", "#a3412f"))
    foot(f, c); L = f.s.knee; w = "#b7a888"; o = f.on["shin"] + .006; n = 6; a = L * .16; b = L - .085
    for k in "RL":
        for i in range(n): d = lerp(a, b, i / n); ring_on(f, "shin" + k, d, (b - a) / n * 1.08, w if i % 2 else dark(w, .84), o, flare=.003)


# ───────── hands ─────────
@piece("Leather gloves", "hands", 30, "#4a2e1e", ("hand",))
def gloves(f, c):
    from bases import profile
    f.hands(c, fist="", scale=f.handk * 1.05, glove=c)
    for k in "RL": e = profile(f, "farm" + k)[-1][0]; ring_on(f, "farm" + k, e - .070 * f.s.fa / .285, .075 * f.s.fa / .285, dark(c, .86), f.on["fore"] + .008, flare=-.004)


@piece("Leather bracers", "hands", 30, "#7a4a2a", ())
def bracers(f, c):
    from bases import grow, profile
    l = f.s.fa; o = f.on["fore"] + (.024 if f.thin == 1 else .008)
    for k in "RL":
        e = profile(f, "farm" + k)[-1][0]; grow(f, "farm" + k, c, o, d0=l * .16, d1=e - .012, col=lambda i, j: c if (i + j) % 2 else dark(c, .86))
        for u in ((.12, .88) if f.thin == 1 else (.2, .5, .8)): ring_on(f, "farm" + k, lerp(l * .16, e - .012, u) - .006, .013, dark(c, .5), o + .003)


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


@piece("Crossed straps", "straps", 45, "#5a3a26", ())
def straps(f, c):
    from bases import Z
    o = hugged(f, f.on["chest"] + .007); w = .040 * (1.25 if f.thin == 1 else .9); hi, lo = Z(f, 1.40), Z(f, 1.10); q = .28 if f.sex == "m" else 0
    f.strap(c, (-44, hi), (74, lo), w=w, off=o); f.strap(c, (44, hi), (-74, lo), w=w, off=o + hugged(f, .006)); f.strap(c, (128, hi), (250, lo), w=w, off=o); f.strap(c, (232, hi), (110, lo), w=w, off=o + hugged(f, .006))
    for sx in (-1, 1):
        a, b = f.body.p(sx * 44, hi, o), f.body.p(sx * 128, hi, o); top = f.s.shz + .060 * f.arm + f.on["chest"] + .004; x = (a.x + b.x) / 2; f.m.on("chest").lock([a - V((0, 0, .012)), V((x, a.y * .55, top - .006)), V((x, .010, top + .006)), V((x, b.y * .55, top - .006)), b - V((0, 0, .012))], [V((sx * .2, -1, .3)), V((0, -.4, 1)), V((0, 0, 1)), V((0, .4, 1)), V((sx * .2, 1, .3))], [w] * 5, [.007] * 5, c)
    z = lerp(hi, lo, 44 / 118); p = f.body.p(0, z, o + hugged(f, .012)); m = f.m.on("chest"); r = w * .82; D = [V((0, 0, r * 1.15)), V((r, 0, 0)), V((0, 0, -r * 1.15)), V((-r, 0, 0))]
    for i in range(4): m.rod(p + D[i], p + D[(i + 1) % 4], .0055, .0055, "#9aa0a0", 4)


@piece("Wristbands", "hands", 30, "#4a2e1e", ())
def wristbands(f, c):
    from bases import grow, profile
    for k in "RL": e = profile(f, "farm" + k)[-1][0]; ring_on(f, "farm" + k, e - .070, .058, c, f.on["fore"] + .005, flare=.002); ring_on(f, "farm" + k, e - .046, .010, dark(c, .7), f.on["fore"] + .008)


@piece("Simple belt", "belt", 50, "#54341f", ())
def plainbelt(f, c):
    from bases import Z
    q = 1.35 if f.thin == 1 else 1; o = hugged(f, f.on["waist"] + .010); z = Z(f, 1.005); f.belt(c, h=.058, z=z, off=o, bs=.040, bcol="#9aa0a0"); f.panel(c, w=.034, top=z - .01, hem=Z(f, .865), deg=26, off=o + hugged(f, .008), flare=.014, point=.012, rows=3)
    f.pouch(light(c, .05), 128, z=Z(f, .945), w=.085, h=.095, d=.045, off=o + f._clear(128, Z(f, .945)) * .8)


@piece("Leather tassets", "belt", 50, "#5a3a24", ())
def tassets(f, c):
    from bases import Z
    o = hugged(f, f.on["waist"] + .010); z = Z(f, 1.005); f.belt(c, h=.055, z=z, off=o, bs=.038, bcol="#a8a690"); f.belt(dark(c, .9), h=.036, z=Z(f, .955), off=max(o, f._clear(90, Z(f, .955)) * .6 + o), bk=None, tilt=.018)
    for sx in (-1, 1):
        for d, hm, w in ((62, .85, .075), (88, .79, .085), (112, .83, .075)): f.panel(light(c, .04 * (d == 88)), w=w, top=Z(f, .985), hem=Z(f, hm), deg=sx * d, off=o + hugged(f, .012), flare=.030, point=.030, rows=3)


@piece("Belt and pouches", "belt", 50, "#5a3420", ())
def belt(f, c):
    from bases import Z
    o = hugged(f, f.on["waist"] + .012); z = Z(f, 1.005); f.belt(c, h=.052, z=z, off=o, bs=.034); f.belt(light(c, .12), h=.032, z=Z(f, .955), off=max(o, f._clear(90, Z(f, .955)) * .6 + o), bk=None, tilt=.028)
    q = 1.0 if f.race != "burrow" else .62
    for d, w, h, k in ((52, .10, .11, 1), (-56, .085, .095, .85), (84, .07, .085, 1.15)): f.pouch(dark(light(c, .15), k), d, z=Z(f, .955), w=w * q, h=h * q, d=.045 * q, off=o + f._clear(d, Z(f, .955)) * .8)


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


@piece("Leather cap", "head", 70, "#702c2a", ("hairtop",))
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
