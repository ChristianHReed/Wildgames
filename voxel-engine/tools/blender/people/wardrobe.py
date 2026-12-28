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
SLOTS = ["top", "legs", "feet", "hands", "armor", "belt", "shoulders", "cloak", "head"]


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
    from bases import grow, yoke, profile
    s = f.s; o = f.on["arm"] + t; yoke(f, c, o * .8)
    for k in "RL":
        if long:
            e = profile(f, "farm" + k)[-1][0] - .008; grow(f, "uarm" + k, c, o, puff=puff); grow(f, "farm" + k, c, o, puff=puff * .8, d1=e)
            if cuff: ring_on(f, "farm" + k, e - .030, .032, cuff, o + .004)
        else:
            grow(f, "uarm" + k, c, o, d1=s.ua * .62, puff=puff)
            if cuff: ring_on(f, "uarm" + k, s.ua * .55, s.ua * .09, cuff, o + .003)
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


# ───────── legs ─────────
def breech(f, c, t, puff=0.0, end=None, col=None, n=8):
    """drawn over both legs from the waist: to the ankle, or to `end` metres below the knee"""
    from bases import grow, hare_thigh, Z
    s = f.s; o = f.on["thigh"] + t; zs = [s.hipz - .035, s.hipz, lerp(s.hipz, s.waist, .5), s.waist + .012]; W = lambda z: hugged(f, t + .003); m = f.m.on("hips")
    m.loft([[V((q.x * .62, q.y * .72, s.hipz - .080 * f.leg - .040)) for q in f.ring(s.hipz - .05, W(0), 14)]] + [f.ring(z, W(z), 14) for z in zs] + [f.ring(s.waist + .014, -.002, 14)], c)
    for k, sx in (("R", -1), ("L", 1)):
        if f.race == "burrow": hare_thigh(f, k, sx, c, o, puff + .010); continue
        grow(f, "thigh" + k, c, o, puff=puff, n=n, col=col); grow(f, "shin" + k, c, o if end is None else o + puff * .5, d1=end, n=n if n == 8 else 8)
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
def foot(f, c, sole=None): f.boots(c, shaft=False, size=1.05 * f.footk * (.93 if f.sex == "f" else 1), sole=sole, off=.016)


def shaft(f, c, top, t=.008):
    from bases import grow, Z
    s = f.s; o = f.on["shin"] + t; d0 = max(.03, s.knee - Z(f, top))
    for k in "RL": grow(f, "shin" + k, c, o, d0=d0, d1=s.knee - .060, col=lambda i, j: c if i % 2 else dark(c, .88))
    return d0, o


def paws(f, cols):
    for k, sx in (("R", -1), ("L", 1)): cr.hare_wraps(f, k, sx, cols)


@piece("Tall boots", "feet", 20, "#6b3f24", ("foot",))
def boots(f, c):
    if f.race == "burrow": return paws(f, (c, dark(c, .8)))
    foot(f, c); d0, o = shaft(f, c, .40); L = f.s.knee
    for k in "RL":
        ring_on(f, "shin" + k, d0 - .010, .055 * L / .48, light(c, .1), o + .004, flare=.010)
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
    l = f.s.fa; o = f.on["fore"] + .008
    for k in "RL":
        e = profile(f, "farm" + k)[-1][0]; grow(f, "farm" + k, c, o, d0=l * .16, d1=e - .012, col=lambda i, j: c if (i + j) % 2 else dark(c, .86))
        for u in (.2, .5, .8): ring_on(f, "farm" + k, lerp(l * .16, e - .012, u) - .006, .013, dark(c, .5), o + .003)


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
