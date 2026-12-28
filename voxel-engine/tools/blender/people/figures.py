"""
The people of The Realm, one function each, dressed from the inside out as the build steps say (shirt, tunic, leather,
plates, fur, belts, straps, gear). They follow the kind of character in Christian's reference pictures and are our own designs.
"""
import math
from kit import *
from figure import *
from head import Head
import hair as hr

FIG = {}
def fig(fn): FIG[fn.__name__] = fn; return fn
def make(n):
    if n in FIG: return FIG[n]()
    import bases
    return bases.spec(n)

SKIN, PALE, TAN = "#dfa37a", "#e6b48f", "#cb8c63"
GREEN, DGREEN, TEAL, DTEAL, RUST, RED, OLIVE = "#4c6b3a", "#35502f", "#2c7069", "#1f4f52", "#a4552c", "#9c3527", "#6d7040"
WOOL = "#d8c7a0"


def plaid(a, b, line=None, every=4):
    """a woven check: a grid of close shades"""
    return lambda i, j: (line if line and j % every == 0 and i % 3 == 1 else (mix(a, line or a, .38) if j % every == 0 or i % 3 == 1 else (a if (j // 2) % 2 else b)))


def bodyf(f, name="man"): return f


@fig
def ranger():
    """the forest elf: pointed green hood, green cape and cloak, rust jerkin, quiver, long knife"""
    f = Figure("ranger", "slim", seed=3); a = f.s
    f.pelvis("#3b2a22"); f.legs("#cbb78e", "#4b3a2e", off=.004); f.boots("#54321f", top=.40, off=.010); f.wraps("#3d2418", .20, .30, 2)
    for k in "RL": f.band("thigh" + k, .33, .09, "#6d4226", .074 * f.leg, .080 * f.leg, flare=.012, n=7)
    f.knee("#6d4226")
    f.torso(WOOL, .004); f.arms("#d9caa6", "#d9caa6", puff=.010); f.bracer("#6d4226", top=.02, straps="#3b2519"); f.hands("#4a2e1e", fist="R", glove="#4a2e1e")
    f.skirt("#3f5733", hem=.60, flare=.05, n=14, jag=.07, off=.016, gap=14, pleat=.006); f.skirt("#7a4527", hem=.74, flare=.035, n=12, jag=.05, off=.026, gap=38)
    f.panel("#5a7440", w=.15, hem=.50, trim="#6f8a52", off=.038, point=.06)
    f.torso("#8a4c2a", .017, z1=a.shz + .02, n=12)
    f.belt("#5a3420", h=.05, off=.032, bcol="#b9bdb6", bs=.034); f.belt("#6d4226", z=a.waist + .075, h=.032, off=.026, bk=None, part="chest")
    f.pouch("#8a4c2a", 52, w=.10, h=.115, d=.05, stud="#c3c8c0"); f.pouch("#6d4226", -58, w=.07, h=.08); 
    f.strap("#4a2c1b", (-62, 1.33), (48, 1.09), w=.036, off=.024, studs="#b9bdb6"); f.strap("#4a2c1b", (62, 1.33), (-48, 1.09), w=.030, off=.030, buckle=(.5, .022, "#b9bdb6"))
    f.cloak("#354a2c", hem=.24, half=80, fold=.030, n=10, off=.022, spread=.10); f.cape("#4a6138", low=.13, jag=.045, n=14, c2="#3a4f2e", narrow=(.92, .92)); f.cowl("#4c6b3a", r=.046, drop=.004)
    f.m.on("chest").gem(f.mantle.p(0, a.shz + .045, .030), .020, BRASS, axis=(0, -1, .3), n=7)
    h = Head(f, .249, {"gaunt": .9}, skin=PALE, ear="hood", iris="#33402a", brow="#4a4038", stern=1.3, browk=1.2); hr.fronts(h, "#d9d2c2", -15, w=5.4); f.hood_up(h, "#48603a")
    f.quiver((-.02, .20, 1.10), (-.46, .06, 1), "#4f2d1c", n=9, L=.44, r=.072, fl=("#8a8f86", "#5a3a2a", "#c9c2ae"), trim="#6d4226")
    f.sword("farmR", f.grip("R", 62, 5), L=.46, w=.046, gl=.12, guard=.09, hilt="#8d98a1"); f.dagger("hips", f.hang("hips", (.185, .03, .97), (.25, .25, -1)), sheath="#4a2c1b")
    stand(f, R=(20, -4, 28, 20), L=(15, 4, 24, 0), head=(2, 0, 10), free="R", yaw=-10); return f


@fig
def wanderer():
    """the road-worn wanderer: long dark waves, a chest-long beard, tan cloak, striped breeches, bedroll"""
    f = Figure("wanderer", "man", seed=5); a = f.s; c = "#4a2c24"; tr = lambda i, j: "#c5cbb6" if j % 5 == 1 else ("#2f5357" if j % 2 else "#26444b")
    f.pelvis("#26444b"); s = a; 
    for k in "RL": f.limb("thigh" + k, [(-.05, .09, .10), (.04, .108, .114), (.20, .128, .132), (.33, .124, .128), (.42, .075, .08)], "#26444b", n=25, col=tr)
    f.legs("#26444b", "#5a3823"); f.boots("#6b3f24", top=.34, off=.014, size=1.12)
    for k in "RL": f.band("shin" + k, a.knee - .40, .11, "#7a4a2a", .088, .094, n=8, flare=.016)
    f.torso("#e4dcc4", .006); f.arms("#e4dcc4", "#e4dcc4", puff=.034); f.bracer("#6b3a22", top=.10, straps="#3b2217"); f.hands(SKIN, fist="R")
    f.torso("#7a4c2c", .018, z1=a.shz - .02, col=lambda i, j: "#e4dcc4" if j in (0, 11) else ("#7a4c2c" if j % 2 else "#6b4126")); f.skirt("#7a4c2c", hem=.86, flare=.02, n=12, jag=.03, off=.022, gap=22, rows=2)
    f.belt("#7b3a22", h=.10, off=.030, bk=None, z=1.02); f.belt("#4f2d1b", h=.05, off=.040, bs=.044, z=1.02); f.belt("#7b3a22", h=.045, off=.036, bs=.036, z=1.09, deg=-12, part="chest"); f.panel("#5f3620", w=.05, hem=.70, off=.052, flare=.02, point=.02, rows=3, deg=0)
    f.strap("#5a321d", (-60, 1.36), (55, 1.05), w=.05, off=.030, studs=BRASS, buckle=(.22, .032)); f.belt("#6b3a22", z=.95, h=.038, off=.046, bk=None, tilt=-.05); f.pouch("#7b3a22", 62, w=.10, h=.10, off=.044)
    f.cloak("#b98f58", hem=.30, half=98, fold=.030, n=20, spread=.10, back=.08, c2="#9c7645", jag=.06); f.cape("#c49c64", low=.20, off=.034, jag=.02, n=16, c2="#b58f59", gapf=7, narrow=(1.0, 1.0), skew=.05); f.cowl("#b58c56", r=.034, drop=-.016)
    h = Head(f, .253, {"heavy": .7}, skin=SKIN, ear="elf", iris="#2e2018", brow="#33201b", browk=1.35, stern=1.3); hr.curly(h, c, length=-13); h.beard(c, length=17, width=9.4, fwd=3.0, tip=.36, rows=5, style="tufts")
    f.roll((0, .27, 1.32), L=.50, r=.092); f.sword("chest", f.hang("chest", (.20, .22, 1.50), (-.42, .06, -1)), L=.80, sheath="#4a2c1b", gl=.18, guard=.16)
    f.sword("farmR", f.grip("R", 70, 5), L=.70, hilt=BRASS); stand(f, R=(24, 0, 24, 30), L=(20, 6, 46, 0), yaw=12, head=(0, 0, 14)); return f


@fig
def horned():
    """the horned housecarl: face-guard helm, layered plates, pale pelt, teal skirts and a red marked panel"""
    f = Figure("horned", "big", seed=7); a = f.s; st = "#527180"
    f.pelvis("#24343a"); f.legs("#6e5a42", "#4f3324", off=.0); f.boots("#6b3626", top=.27, off=.014, size=1.1); f.bootfur("#c2a97c", z=.36, h=.075); f.wraps("#8d7656", .36, .45, 2, off=.016)
    f.torso("#6b3a2a", .008); f.arms("#235a62", "#d2bf92", off=.006); f.bracer("#8a4c2a", top=.05, straps="#4a2a1b", plate=None); f.hands("#4a2a22", fist="", glove="#4a2a22")
    for k in "RL": f.band("uarm" + k, .17, .04, "#a63d30", .066 * f.arm / f.thin, .070 * f.arm / f.thin); f.band("uarm" + k, .21, .07, "#d2bf92", .064 * f.arm / f.thin, .067 * f.arm / f.thin); f.band("farm" + k, .15, .06, st, .052 * f.arm / f.thin, .056 * f.arm / f.thin)
    f.skirt("#1b5a58", hem=.44, flare=.075, n=10, jag=.09, off=.018, gap=13, pleat=.008); f.skirt("#174b50", hem=.44, flare=.05, n=12, jag=.10, off=.010, gap=20)
    f.panel("#8f3229", w=.18, hem=.42, trim="#a4453a", mark=("chevron", "#e6d7ae"), off=.034, point=.09)
    f.cuirass("#6b3a2a", off=.014, ridge=.004, c2="#8a3a2c"); f.belt(st, h=.05, z=1.075, off=.030, bk=None, part="chest"); f.belt("#4f2d20", h=.07, off=.036, z=1.01, bk="diamond", bs=.046, bcol="#8fa3ab"); f.belt("#5f3524", z=.94, h=.036, off=.040, bk=None, tilt=.03)
    f.pouch("#5f3524", -48, w=.09, h=.10, stud=st); f.pouch("#7c4430", 165, w=.17, h=.10, d=.06, stud=st); f.pouch("#5f3524", 50, w=.08, h=.09, stud=st)
    f.strap("#8a4c2a", (-58, 1.36), (52, 1.10), w=.046, off=.030, buckle=(.25, .026, st), studs=st); f.strap("#8a4c2a", (58, 1.36), (-52, 1.10), w=.046, off=.036, studs=st)
    f.fur("#cdbb90", low=.14, off=.034, back=.20, size=1.0, c2="#b9a67c", gap=30, spikes=0, n=13, side="L", jag=.07, lump=.6); f.pauldron(st, 3, side="R", size=1.42, rivet="#a9bcc2", drop=.030, c2="#4b6875"); f.pauldron(st, 3, side="L", size=1.25, rivet="#a9bcc2", drop=.085, c2="#4b6875")
    h = Head(f, .247, {"heavy": .8}, skin=TAN, brow="#2d1c16", iris="#2a2a2a", ear=None, stern=1.4); hr.mane(h, "#3a221b", -10, spread=200, start=8, vol=.6, over=2, w=9.6, back=8.6, jag=5); h.beard("#3a221b", length=12, width=7.4, fwd=2.0, tip=.34, rows=4)
    helm(f, h, st, horns="#2e3038"); f.axe("hips", f.hang("hips", (-.225, .02, .80), (-.10, -.12, 1), up=(1, 0, 0)), L=.44, head=.8, c=st); f.sword("hips", f.hang("hips", (.215, -.02, .97), (.28, .20, -1)), L=.62, sheath="#5f3524", hilt=st)
    f.panel("#5f3524", w=.055, hem=.62, deg=-24, off=.055, point=.0, rows=3, flare=.04); stand(f, arms=20, bend=18, wide=8, yaw=0, ease=.5); return f


def helm(f, h, c, horns=None, guard=True, trim=None, crest=None, wings=None):
    """an iron helm over the head: a faceted dome, a brow band, cheek plates and a nose guard; horns if it has them"""
    m = f.m.on("head"); g = h.g; tr = trim or light(c, .15); n = 12
    def ring(z, rx, ry, cy=.6): return [g((math.sin(2 * math.pi * j / n) * rx, cy - math.cos(2 * math.pi * j / n) * ry, z)) for j in range(n)]
    m.loft([ring(14.2, 9.0, 11.6), ring(15, 9.9, 12.3), ring(18.4, 9.8, 12.2), ring(18.8, 9.4, 11.8), ring(23, 7.8, 9.8), ring(26.4, 4.0, 5.0), ring(28.6, .5, .6)], lambda i, j: tr if i in (1, 2) else (c if (i + j) % 2 else dark(c, .87)))
    m.tube([g((0, -11.6, 18)), g((0, -9.4, 24)), g((0, -3.6, 28.0)), g((0, 4, 28.2)), g((0, 10.4, 23.5)), g((0, 12.6, 16))], [.9 * h.k, .8 * h.k, .8 * h.k, .8 * h.k, .8 * h.k, .8 * h.k], tr, n=4)
    # neck guard
    m.sheet([[g((math.sin(t) * 9.6, .6 - math.cos(t) * 11.8, z)) for t in (math.radians(x) for x in range(95, 270, 25))] for z in (15, 10, 5)], .008, lambda i, j: c if (i + j) % 2 else dark(c, .86), away=lambda p: p - g((0, 0, 10)))
    if guard:
        for sx in (1, -1):
            m.sheet([[g((x, y, z), sx) for x, y, z in r] for r in (((9.7, -1.0, 15), (8.6, -6.2, 15), (6.6, -9.2, 15)), ((9.4, -1.0, 9.5), (8.0, -6.6, 10), (6.2, -9.0, 10.8)), ((8.8, -1.4, 4.5), (7.2, -7.2, 4.0), (4.6, -10.2, 6.6)), ((7.6, -3.2, 2.2), (6.2, -7.6, .6), (4.0, -10.4, .4)))], .008, lambda i, j: c if (i + j) % 2 else dark(c, .88), away=lambda p: p - g((0, 0, 8)))
        m.loft([[g((-1.5, -11.4, 16)), g((0, -12.6, 16)), g((1.5, -11.4, 16)), g((0, -10.6, 16))], [g((-1.0, -11.8, 12)), g((0, -13.0, 12)), g((1.0, -11.8, 12)), g((0, -11.0, 12))], [g((-1.7, -12.0, 8.4)), g((0, -13.9, 8.2)), g((1.7, -12.0, 8.4)), g((0, -11.4, 8.4))]], tr)
        for sx in (1, -1): m.lock([g((.4, -12.0, 15.4), sx), g((4, -11.0, 14.9), sx), g((8.0, -7.2, 14.4), sx)], V((sx * .3, -1, 0)), [1.6 * h.k] * 3, [.9 * h.k] * 3, tr)
    if horns:
        for sx in (1, -1):
            m.tube([g(p, sx) for p in ((8.6, 0, 18), (12.5, -.2, 18.6), (18, -.6, 20.6), (21, -1.2, 25.6), (20.2, -1.6, 32), (17.0, -1.8, 37))], [2.9 * h.k, 2.8 * h.k, 2.5 * h.k, 2.0 * h.k, 1.3 * h.k, .1 * h.k], lambda i, j: horns if (i + j) % 3 else light(horns, .1), n=6)
            m.tube([g(p, sx) for p in ((8.4, 0, 18), (10.4, -.1, 18.3))], [3.5 * h.k, 3.3 * h.k], tr, n=6)


@fig
def shieldman():
    """the red-haired shield bearer: green cape with a laid hood, segmented shoulders, checked kilt, plank shield"""
    f = Figure("shieldman", "big", seed=11); a = f.s; c = "#93391c"; st = "#8d9496"
    f.pelvis("#24453a"); f.legs("#4a3226", "#5f3420", off=.004); f.boots("#743c22", top=.42, off=.014, size=1.1); f.knee("#9aa1a2"); f.wraps("#5f3420", .14, .28, 2)
    for k in "RL": f.band("shin" + k, a.knee - .43, .07, "#87482a", .078, .084, flare=.008, jag=.02)
    f.torso("#7a4427", .010); f.arms("#d5c8a4", SKIN, off=.004); f.bracer("#6b341f", top=.03, straps="#3c2015", plate=None); f.hands("#6b341f", fist="RL", glove="#6b341f")
    f.skirt("#1f6b54", hem=.50, flare=.075, n=28, jag=.012, off=.018, pleat=.008, col=plaid("#1c5f4b", "#174f3f", "#2a7a60", 4), rows=8); f.panel("#22735a", w=.17, hem=.46, trim="#6fa287", mark=("chevron", "#b9d3b4"), off=.036, point=.08); f.panel("#175243", w=.24, hem=.40, deg=180, trim="#3e7f68", off=.036, point=.09)
    f.cuirass("#8a4a2b", off=.018, ridge=.010, c2="#70391f", pec=.006); f.cuirass(st, z0=1.22, z1=1.43, off=.024, ridge=.010, c2="#6f7779")
    f.belt("#5f2f1c", h=.065, off=.034, z=1.01, bk="round", bs=.046, bcol="#a9b0b0"); f.belt("#743c22", z=.945, h=.036, off=.040, bk=None, tilt=-.035)
    for d in (30, -30): f.panel("#70391f", w=.055, hem=.66, deg=d, off=.044, point=.02, rows=3, flare=.05); 
    f.pouch("#7f4226", -52, w=.10, h=.10, stud="#a9b0b0"); f.pouch("#5f2f1c", 58, w=.08, h=.09, stud="#a9b0b0")
    f.strap("#8a4a2b", (-56, 1.36), (54, 1.09), w=.050, off=.034, studs="#a9b0b0"); f.strap("#70391f", (-30, 1.18), (60, 1.13), w=.034, off=.032)
    f.pauldron(st, 5, size=1.05, c2="#737b7d", n=6); f.cape("#1f6b52", low=.075, jag=.01, n=14, c2="#17523f", off=.006, narrow=(.80, .80)); f.cowl("#1f6b52", r=.062, drop=.0); f.hood_down("#1f6b52", 1.30); f.m.on("chest").gem(f.mantle.p(-26, a.shz + .025, .034), .030, "#b4bbba", axis=(-.4, -1, .3), n=8); f.m.gem(f.mantle.p(-26, a.shz + .025, .050), .015, "#6d7675", axis=(-.4, -1, .3), n=6)
    h = Head(f, .252, {"heavy": .5}, skin=PALE, iris="#2c3a40", brow="#5a1f10", browk=1.3, stern=1.35); hr.swept(h, c, vol=1.6, knot=((0, 10.5, 18), 2.2, [(0, 13, 14), (0, 12.5, 8)], 5.0)); hr.mane(h, c, -9, spread=196, start=22, over=2.0, jag=5, vol=1.2, w=9.4); hr.waves(h, c, -9, over=3.5, curl=1.5, n=10, a0=88)
    h.beard(c, length=8, width=7.6, fwd=1.8, tip=.42, rows=3)
    f.sword("farmR", f.grip("R", 58, 5), L=.72, w=.058, hilt="#6b341f", blade="#cfd3d2"); f.shield("farmL", f.hang("farmL", a.pivots()["farmL"] + V((.085, -.0, -.14)), (1, 0, 0), up=(0, 0, 1)), r=.32)
    stand(f, R=(22, -4, 26, 34), L=(22, 14, 40, -38), wide=7, yaw=12, head=(0, 0, 16)); return f


@fig
def kilted():
    """the clansman: shaved sides and a top knot, square red beard, iron chest and shoulders, a plaid kilt, bare knees"""
    f = Figure("kilted", "man", seed=13); a = f.s; c = "#973b1c"; st = "#9298a0"; pl = plaid("#24513f", "#173529", "#5b8262", 4)
    f.pelvis("#24453a"); f.legs(SKIN, SKIN); f.boots("#6b2f20", top=.33, off=.014, size=1.1); f.bootfur("#8d7a66", z=.36, jag=.085, h=.07, flare=.03); f.wraps("#4f2a20", .13, .27, 3, off=.018)
    f.torso("#24513f", .006, col=pl); f.arms("#24513f", SKIN, off=.012); f.hands(SKIN, fist="RL"); f.bracer("#6b2f20", top=.11, straps="#3c1d15", plate=st)
    for k in "RL": f.band("uarm" + k, .20, .05, "#1b3f31", .062, .066, n=8, flare=.006)
    f.skirt("#2f6a50", hem=.50, flare=.085, n=32, jag=.0, off=.018, pleat=.010, col=pl, rows=9)
    for d, w_ in ((-19, .062), (0, .070), (19, .062)): f.panel("#5f3026" if d else "#6f3a2c", w=w_, hem=.56, deg=d, off=.042, point=.03, rows=4, flare=.06, trim=None, mark=("diamond", "#b98a5a") if d == 0 else None)
    f.cuirass(st, off=.020, ridge=.014, c2="#a9adb2", pec=.008); f.belt("#6b2a20", h=.09, z=1.03, off=.030, bk=None); f.belt("#4a2018", h=.045, z=1.03, off=.040, bk="round", bs=.052, bcol="#aab0b4"); f.belt("#7a3626", z=.955, h=.034, off=.044, bk=None, tilt=.04)
    f.pouch("#5a4030", 62, w=.10, h=.10, stud="#aab0b4"); f.strap("#7a3626", (-58, 1.35), (52, 1.10), w=.042, off=.034, buckle=(.5, .026, "#aab0b4")); f.strap("#6b2a20", (58, 1.35), (-52, 1.10), w=.042, off=.040)
    f.pauldron(st, 3, size=1.10, c2="#7a8088"); None
    h = Head(f, .249, {"gaunt": .5, "heavy": .3}, skin=PALE, iris="#33505a", brow="#5a1f10", browk=1.35, stern=1.35, drop=.026); hr.strip(h, c, "#b98a6c", wide=19, vol=1.9, n=3, front=30, knot=((0, 8.0, 23.0), 3.0, [(0, 12, 21), (0, 13.5, 14), (0, 12, 6)], 5.4, "#4a2018", .8)); hr.mane(h, c, -14, spread=70, n=5, start=40, over=2.0, w=9, vol=1.6, jag=3); h.beard(c, length=9, width=7.0, fwd=1.6, flat=False, tip=.52, rows=3)
    h.m.on("head"); paint(h, "#c9d8d6")
    f.sword("farmR", f.grip("R", 66, 5), L=.92, w=.070, gl=.20, guard=.20, hilt="#6d7378", grip="#5a2a1f"); f.dagger("hips", f.hang("hips", (.19, -.03, .97), (.4, -.1, -1)), sheath="#6b2a20")
    stand(f, R=(24, 8, 34, -10), L=(24, -6, 40, 0), wide=7, free="R", yaw=10, head=(0, 0, -12)); return f


def paint(h, c):
    """a band of war paint across the brow"""
    for sx in (1, -1): h.m.poly([h.g(p, sx) for p in ((0, -10.62, 15.6), (4.7, -9.3, 15.6), (7.4, -5.0, 15.8), (7.5, -4.9, 17.0), (4.75, -9.0, 16.9), (0, -10.5, 16.9))], c, .02)


@fig
def shieldmaiden():
    """the shield maiden: ash-brown hair swept back, faceted steel, a thick pelt, teal panel, olive skirts"""
    f = Figure("shieldmaiden", "woman", seed=17); a = f.s; c = "#6b563c"; st = "#8797a3"
    f.pelvis(OLIVE); f.legs("#75784a", "#6b6d42", off=.012); f.boots("#7b4426", top=.36, off=.012); f.wraps("#653620", .14, .30, 3); f.bootfur("#d3bd8f", z=.40, h=.06, jag=.05)
    f.torso("#3f7561", .004); f.arms("#d8c79c", "#d8c79c", off=.010, puff=.004); f.hands("#4a4642", fist="R", glove="#4a4642"); f.bracer("#7b4426", top=.05, straps="#4a2a1b", plate=st)
    for k in "RL": f.band("uarm" + k, .16, .022, "#3f7561", .060 * f.arm / f.thin + .010, .064 * f.arm / f.thin + .010)
    f.skirt("#6b6d42", hem=.62, flare=.06, n=16, jag=.03, off=.016, pleat=.008, c=None) if False else f.skirt("#6b6d42", hem=.62, flare=.06, n=16, jag=.03, off=.016, pleat=.008); f.skirt("#cdb98c", hem=.76, flare=.05, n=14, jag=.05, off=.026, gap=20)
    f.panel("#3f7c7a", w=.17, hem=.42, off=.040, point=.09)
    f.torso("#7b4426", .014, z1=1.20); f.cuirass(st, z0=1.15, off=.018, ridge=.010, c2="#a3b1ba", n=18)
    for z in (1.07, 1.12): f.belt("#5f3420", z=z, h=.030, off=.024, bs=.022, bcol="#b9c0c2", part="chest")
    f.belt("#8a4c2a", h=.05, z=1.00, off=.034, bk=None); f.belt("#7b4426", z=.945, h=.034, off=.042, bk=None, tilt=.035); f.pouch("#7b4426", 54, w=.09, h=.10); f.pouch("#5f3420", -56, w=.08, h=.08)
    f.strap("#a05a2e", (52, 1.35), (-50, 1.09), w=.036, off=.034, studs="#b9c0c2"); f.fur("#bfa274", low=.075, size=.95, c2="#947a50", back=.05, gap=34, spikes=14, n=22, jag=.055); f.pauldron(st, 4, size=1.5, c2="#6a7a86", drop=.050, spike=.020, tilt=20)
    h = Head(f, .235, {"woman": 1}, skin="#e8b592", iris="#3a4c55", eye=1.35, stern=1.0, lash=True, lip="#b5604f", browk=.75, soft=.45, brow="#33251a"); hr.swept(h, c, wide=78, vol=2.0, quiff=1.1, back=150); hr.mane(h, c, -19, spread=214, over=6.0, wave=.8, vol=1.9, jag=6, flare=1.6, start=40, w=9.6); hr.waves(h, c, -20, over=5.0, curl=1.6, n=11, a0=84); hr.curtain(h, c, -15, a0=74, a1=112, vol=1.5, x=10.2, fwd=2.0, over=5.0, n=3, jag=5)
    hr.shell(h, light(c, .06), [-60, -30, 0, 30, 60], [46, 74, 104], [1.6, 2.7, 1.6], wob=.5)
    f.sword("farmR", f.grip("R", 62, 5), L=.64, w=.046, hilt="#7f8a90"); stand(f, R=(19, -2, 24, 26), L=(16, 4, 26, 0), wide=4, free="R", yaw=8, head=(0, 0, 12)); return f


@fig
def darkelf():
    """the dark elf of the old halls: slate skin, white hair in slabs, layered black plates and a torn grey cloak"""
    f = Figure("darkelf", "slim", seed=19); a = f.s; st, lt, sk = "#465062", "#30323f", "#6f7893"
    f.pelvis("#23232d"); f.legs("#2b2b36", "#2b2b36", off=.004); f.boots("#30323f", top=.44, off=.012, toe=1.1)
    for k in "RL":
        for i, z in enumerate((.36, .26)): f.band("shin" + k, a.knee - z, .055, st if i % 2 == 0 else "#3a3f4d", .062 - i * .004, .068 - i * .004, jag=.02, flare=.008)
    f.knee(st, size=1.05); f.torso("#2f3240", .006); f.arms("#a9b1b2", "#a9b1b2", off=.006); f.hands("#2b2d39", fist="", glove="#2b2d39"); f.bracer("#3a3f4d", top=.02, plate=st, point=.085, off=.014)
    f.skirt("#a3abab", hem=.30, flare=.075, n=8, jag=.10, off=.020, gap=52, pleat=.010); f.skirt("#2b2d39", hem=.60, flare=.05, n=14, jag=.08, off=.034, gap=10)
    for d, hm in ((-34, .62), (34, .62), (-17, .55), (17, .55), (0, .48)): f.panel(st if d % 2 else "#3a3f4d", w=.095, hem=hm, deg=d, off=.044 + .002 * (abs(d) < 20), point=.05, flare=.03, rows=4)
    f.cuirass(st, off=.016, ridge=.014, c2="#3a3f4d"); f.belt("#4f2f33", h=.045, z=1.01, off=.034, bk="round", bs=.034, bcol="#a4adb6"); f.belt("#5c363a", z=.96, h=.030, off=.040, bk=None, tilt=.04); f.pouch("#5c363a", -58, w=.08, h=.09, stud="#a4adb6")
    f.strap("#4f2f33", (-60, 1.34), (50, 1.09), w=.034, off=.028, studs="#a4adb6"); f.strap("#4f2f33", (60, 1.34), (-50, 1.09), w=.034, off=.034, studs="#a4adb6")
    f.cloak("#343a4a", hem=.22, half=58, fold=.026, n=11, jag=.12, spread=.08, c2="#2f3443"); f.cape("#3a3f4d", low=.09, jag=.02, n=14, c2=st, off=-.006, narrow=(.80, .80))
    f.pauldron(st, 3, size=1.28, spike=.040, c2="#3a3f4d", n=8, tilt=22, drop=.01)
    h = Head(f, .238, {"gaunt": 1.2}, skin="#5c6484", ear="longelf", iris="#aab8cc", brow="#8d94a6", rosy="#4a5070", lip="#454b68", stern=1.5, browk=.9); hr.falls(h, "#b4bcc0", length=-13, frontlen=-21, short=-12, vol=1.7, fwd=5.0, over=4.5, jag=6, a0=46, part=-6, w=9.8); hr.waves(h, "#b4bcc0", -15, over=4.0, curl=.7, n=8, a0=112)
    f.sword("chest", f.hang("chest", (.20, .19, 1.52), (-.50, .06, -1)), L=.95, sheath="#2b2d39", hilt="#7d8794", gl=.24, guard=.13); stand(f, arms=20, bend=24, wide=5, yaw=10, head=(6, 0, -6)); return f


DW = dict(waist=.56, neck=.95, sh=.265, shz=.87, ua=.21, fa=.225, hip=.125, hipz=.46, th=.18, ankle=.08)
DWT = [(.38, .21, .17, .17, 0), (.46, .235, .195, .185, 0), (.56, .245, .215, .185, 0), (.65, .255, .215, .185, 0), (.76, .270, .195, .185, 0), (.86, .260, .165, .175, .008), (.92, .19, .125, .14, .014), (.95, .12, .095, .10, .014)]


@fig
def dwarf():
    """the dwarf of the deep forges: as wide as a door, a beard in tiers to the belt, red coat, pack and a long axe"""
    f = Figure("dwarf", "big", skel=Skel(**DW), torso=DWT, neck=.095, arm=1.25, leg=1.35, seed=23); a = f.s; c = "#8b8070"; sk = "#d58f64"
    f.pelvis("#2c4a4c"); f.legs("#4a3226", "#4a3226"); f.boots("#573420", top=.19, off=.018, size=1.45, toe=.86); 
    for k in "RL": f.band("shin" + k, a.knee - .215, .05, "#6e4429", .100, .108, flare=.010)
    f.torso("#2f5558", .006); f.arms("#2f5558", sk, off=.016); f.hands(sk, fist="RL", scale=1.9)
    for k in "RL": f.band("uarm" + k, .15, .05, "#3b676a", .098, .101, flare=.006); f.band("farm" + k, .09, .065, "#5f3a24", .080, .084)
    f.skirt("#2f5558", hem=.25, flare=.05, n=22, jag=.0, off=.018, col=plaid("#345d60", "#284a4d"), rows=4, trim="#264a4d"); f.skirt("#93382a", hem=.36, flare=.045, n=12, jag=.0, off=.030, gap=30, rows=3)
    f.torso("#93382a", .024, z1=.885, col=lambda i, j: "#2f5558" if j in (0, 11) else ("#7f2e23" if fleck(i, j) else "#93382a")); f.belt("#4a2c1c", h=.075, z=.55, off=.040, bs=.066, bcol="#9aa0a0"); f.pouch("#6e4429", 58, z=.50, w=.10, h=.10); f.pouch("#6e4429", -56, z=.50, w=.10, h=.10)
    for d in (-34, 34): f.strap("#6e4429", (d, .86), (d * .8, .58), w=.045, off=.036, n=5, studs="#9aa0a0")
    h = Head(f, .435, face="broad", morph={"heavy": 1.2, "bignose": 1.2, "block": 1}, skin=sk, width=1.12, iris="#2a3236", brow="#6b6457", browk=2.2, nose="#cf5a40", drop=-.025, fwd=.045, ear="round", earsize=1.45, stern=1.0, rosy="#d0583c"); hr.swept(h, c, vol=1.7, wide=66, front=33, quiff=1.3); hr.mane(h, c, -5, spread=138, start=40, over=2, vol=2.0, jag=4, flare=1.6)
    h.beard(c, length=17, width=11.4, fwd=5.0, tip=.30, rows=5, style="tiers", stache=False); h.stache(light(c, .10), droop=6.5, w=5.4, reach=10.5)
    h.beard(c, length=17, width=11.8, fwd=4.0, tip=.34, rows=5, style="tiers", stache=False); h.stache(light(c, .10), droop=5.5, w=4.6, reach=9.0)
    pack(f, "#b0803f", (0, .31, .72)); f.roll((0, .31, .97), L=.50, r=.085, c=("#4a2c20", "#7a4a2a"))
    f.axe("farmR", f.grip("R", 0, 180) @ Matrix.Scale(1.25, 4), L=.82, head=1.3, c="#5f7078", back=.40, thick=1.7); f.axe("hips", f.hang("hips", (.27, .02, .44), (.06, -.2, 1), up=(1, 0, 0)), L=.34, head=.6, c="#5f7078")
    stand(f, R=(30, 18, 92, 0, 14), L=(26, 2, 44, 10), wide=5, turn=14, yaw=8, ease=.7, head=(0, 0, 10)); return f


def pack(f, c, at, size=(.36, .17, .30), strap="#5a3824"):
    m = f.m.on("chest"); x, y, z = size; at = V(at); m.box((x, y, z), at, c, taper=(.88, .82)); m.box((x * 1.03, y * 1.08, z * .34), at + V((0, .004, z * .36)), light(c, .1), taper=(.86, .8))
    for sx in (-1, 1):
        m.box((.035, y * 1.14, z * 1.02), at + V((sx * x * .27, .004, .004)), strap, taper=(1, .86)); m.box((.045, .014, .035), at + V((sx * x * .27, y * .60, -z * .04)), BRASS); m.box((.07, y * .8, z * .5), at + V((sx * (x * .5 + .02), 0, -z * .16)), dark(c, .85), taper=(.8, .8))


@fig
def scout():
    """the young scout: swept red hair, orange wrap, patched leather, one iron shoulder, a red half cloak"""
    f = Figure("scout", "slim", seed=29); a = f.s; c = "#8a2a2c"; st = "#8d989f"
    f.pelvis("#2f3847"); f.legs("#343e50", "#5f5a55", off=.006); f.boots("#5a5450", top=.20, off=.012, sole="#3a2c28"); f.wraps("#6b645d", .12, .30, 3, c2="#57504a"); [f.band("thigh" + k, .34, .10, "#8d6a4c", .084, .092, n=7, flare=.012) for k in "RL"]; [f.band("shin" + k, .02, .12, "#775741", .084, .094, n=7, flare=-.006, jag=.02) for k in "RL"]
    for k in "RL": f.band("shin" + k, a.knee - .30, .06, "#a8683a", .062, .068, jag=.02); f.band("thigh" + k, .25, .08, "#9a6238", .078, .084, flare=.006)
    f.torso("#6f6a5c", .004); f.arms("#c9bfa4", "#cbbd98", off=.008); f.hands("#3a3f4a", fist="R", glove="#3a3f4a", tips=SKIN); f.bracer("#5a6470", top=.05, plate=st, straps="#3a2c28")
    pt = lambda i, j: ["#a4562a", "#7a4228", "#b8672f", "#8f4a28"][(i * 3 + j * 2) % 4]
    f.skirt("#99502a", hem=.76, flare=.05, n=12, jag=.05, off=.022, gap=12, col=pt); f.panel("#b04f22", w=.12, hem=.67, off=.036, point=.05, trim="#3c4c6a"); f.torso("#b4622c", .016, z1=a.shz + .01, col=pt)
    f.belt("#5f3421", h=.05, off=.034, bs=.030); f.belt("#7a4527", z=1.10, h=.036, off=.026, bk=None, part="chest"); f.pouch("#7a4527", 56, w=.09, h=.09); f.pouch("#7a4527", -56, w=.10, h=.12); f.strap("#5f3421", (-60, 1.33), (50, 1.10), w=.036, off=.026, studs=BRASS)
    f.cloak("#a52f24", hem=.26, half=66, one="L", fold=.026, n=8, spread=.12, c2="#87241d"); f.pauldron(st, 3, size=1.15, c2="#75808a"); f.cape("#a8401f", low=.09, jag=.01, n=12, c2="#8f3319", off=.0, behind=.02, narrow=(.72, .72)); f.cowl("#c04a22", r=.054, drop=.004)
    h = Head(f, .245, {"youth": 1}, skin="#e8b796", ear="elf", iris="#3a2418", brow="#4a1714", stern=1.25, eye=1.0, browk=1.0); hr.crown(h, c, sweep=1.2, up=.35, big=1.45); hr.forelock(h, c, -1)
    f.sword("chest", f.hang("chest", (.17, .20, 1.48), (-.5, .12, -1)), L=.72, sheath="#5f3421", hilt="#8a7a66", gl=.16); f.dagger("farmR", f.grip("R", 60, 5), L=.26); stand(f, R=(18, 4, 44, 14), L=(20, -8, 34, 0), free="R", yaw=-10, head=(0, 0, 16)); return f


@fig
def silverranger():
    """the silver-haired wayfinder: laced bodice, a blue cape and long cloak, split skirt, thigh boots, a tied staff"""
    f = Figure("silverranger", "woman", seed=31); a = f.s; c = "#7f7b8c"
    f.pelvis("#cfd2cc"); f.legs(PALE, "#6b3b28", off=.004); f.boots("#74402a", top=.44, off=.012)
    for k in "RL": f.band("thigh" + k, .20, .17, "#7f4830", .072, .078, flare=.004); f.band("thigh" + k, .19, .026, "#a8683f", .076, .082); f.wraps("#8a5236", .16, .32, 3)
    f.knee("#8a5236"); f.torso("#e6e0d2", .006); f.arms("#e6e0d2", "#e6e0d2", puff=.012); f.bracer("#74402a", top=.04, straps="#40241a"); f.hands("#74402a", fist="R", glove="#74402a", tips=PALE)
    f.skirt("#b9c8c6", hem=.66, flare=.035, n=14, jag=.03, off=.010, pleat=.006); f.skirt("#c9d6d2", hem=.52, flare=.08, n=14, jag=.10, off=.014, gap=34, pleat=.012, col=lambda i, j: ["#c9d6d2", "#9fc0c6", "#e0e2d8"][(i + j) % 3]); f.skirt("#3f8a97", hem=.46, flare=.06, n=12, jag=.12, off=.022, gap=62, pleat=.010)
    f.panel("#5aa3a4", w=.11, hem=.50, deg=14, off=.034, point=.06); f.torso("#8a4c2f", .014, z1=1.24, col=lambda i, j: "#8a4c2f" if j % 2 else "#74402a")
    for i in range(4):
        z = 1.07 + i * .045
        for sg in (1, -1): f.m.on("chest").rod(f.body.p(-14 * sg, z, .022), f.body.p(14 * sg, z + .04, .022), .0045, .0045, "#e6dcc0", 4)
    f.belt("#74402a", h=.045, z=1.01, off=.030, bs=.028); f.belt("#8a5236", z=.955, h=.032, off=.038, bk=None, tilt=-.04); f.pouch("#8a5236", 56, w=.085, h=.09); f.pouch("#74402a", -54, w=.08, h=.09); f.pouch("#8a5236", -84, w=.07, h=.08)
    f.cloak("#25607e", off=.045, hem=.16, half=92, fold=.030, n=12, jag=.09, c2="#22587a", spread=.12); f.cape("#2f7896", off=.026, behind=.045, narrow=(.96, .96), low=.13, jag=.05, n=14, c2="#2b6f8f"); f.cowl("#2f7796", r=.040)
    h = Head(f, .233, {"woman": 1}, skin="#ecc3a4", ear="elf", iris="#3a4058", eye=1.2, stern=1.2, lash=True, lip="#a8574f", browk=.62, soft=.4, brow="#3a3644"); hr.falls(h, c, length=-13, wave=.8, vol=2.0, over=4.0, frontlen=-6, jag=5, a0=44, spread=200, part=12, w=9.8); hr.waves(h, c, -17, over=4.5, curl=2.8, n=13, a0=70)
    m = f.m.on("farmR", f.grip("R")); m.tube([(0, 0, -.98), (0, .008, -.4), (0, -.006, .2), (0, 0, .66)], [.012, .014, .014, .015], "#6b4630", n=6)
    m.gem((0, 0, .70), .040, "#5fb0c0", axis=(0, 0, 1), h=.07, n=6); m.gem((0, 0, .70), .040, "#4a94a8", axis=(0, 0, -1), h=.05, n=6)
    for i, x in enumerate((-.02, .02, .0)): m.lock([(x, -.012, .62), (x * 2.2, -.03, .50), (x * 2.4, -.02, .34 - .05 * i)], V((0, -1, 0)), [.02, .026, .004], [.005, .006, .002], "#3f93ae")
    stand(f, R=(26, 4, 80, 0, 34), L=(16, 2, 30, 0), wide=4, yaw=10, head=(0, 0, -10)); return f


@fig
def swordsman():
    """the pale-cloaked swordsman: black spikes, a thick cream wrap, a long coat, one dark shoulder, belts and a great sword"""
    f = Figure("swordsman", "man", seed=37); a = f.s; st = "#4d5764"
    f.pelvis("#2c2c33"); f.legs("#33333b", "#33333b", off=.006, puff=.008); f.boots("#5f3626", top=.38, off=.016, size=1.1); f.wraps("#7a4830", .16, .36, 3)
    f.torso("#e2d6b8", .006); f.arms("#e6dcc2", "#e6dcc2", puff=.022); f.bracer("#7a4830", top=.06, straps="#3f241b"); f.hands("#5f3626", fist="R", glove="#6b3f28", scale=1.3)
    f.skirt("#e2d6b8", hem=.42, flare=.09, n=14, jag=.05, off=.020, gap=20, pleat=.014, col=lambda i, j: ["#e6dcc2", "#d2c4a2", "#ded1b0"][(i * 2 + j) % 3]); f.skirt("#7a4830", hem=.80, flare=.03, n=12, jag=.05, off=.030, gap=8)
    f.torso("#6b3f2a", .018, z1=1.33); f.belt("#7a4830", h=.05, z=1.03, off=.030, bs=.034, bcol="#b9bdb6"); f.belt("#5f3626", h=.040, z=1.10, off=.026, bs=.024, bcol="#b9bdb6", part="chest"); f.belt("#8a5436", z=.955, h=.036, off=.042, bk=None, tilt=.05); f.pouch("#7a4830", -54, w=.09, h=.10, stud="#b9bdb6"); f.panel("#7a4830", w=.045, hem=.70, deg=-16, off=.050, point=.02, rows=3)
    f.strap("#7a4830", (-58, 1.35), (52, 1.10), w=.044, off=.028, buckle=(.45, .026, "#b9bdb6")); f.cloak("#d8cba8", hem=.34, half=70, fold=.030, n=10, c2="#c4b48e")
    f.pauldron(st, 4, side="R", size=1.55, c2="#3f4854"); f.cape("#d8cdb0", behind=.03, low=.13, jag=.02, n=14, c2="#bfb291", thick=.016, off=.060, skew=-.05, narrow=(.70, 1)); f.cowl("#ddd3b8", r=.050, drop=.010)
    h = Head(f, .251, {"gaunt": .6}, skin=PALE, iris="#2a2f36", brow="#17161a", browk=1.25, stern=1.45); hr.crown(h, "#2a2a31", sweep=.2, up=1.1, big=1.5, wide=44)
    f.sword("chest", f.hang("chest", (-.18, .225, 1.55), (.42, .10, -1)), L=1.0, w=.075, sheath="#4a2c20", hilt=st, gl=.26, guard=.17); stand(f, R=(26, 0, 36, 10), L=(24, -6, 40, 0), wide=7, yaw=12, head=(0, 0, 12)); return f


@fig
def archer():
    """the grove archer: small, straight pale hair to the hips, leather bodice, green over skirt, puffed breeches, a long bow"""
    f = Figure("archer", "woman", seed=41); a = f.s; c = "#cdbfa8"; w = "#e6d9b8"
    f.pelvis("#e0d2ae"); f.legs(w, "#6b3b28", off=.003); f.boots("#6f3e2a", top=.42, off=.010); f.wraps("#7d4932", .16, .24, 1)
    for k in "RL": f.limb("thigh" + k, [(-.04, .076, .084), (.06, .092, .098), (.24, .112, .114), (.37, .100, .104), (.43, .058, .062)], w, n=9); f.band("thigh" + k, .40, .035, "#d2c29a", .064, .068, jag=.035, flare=.022)
    f.torso("#e0a182", .002); f.arms("#e0a182", "#e0a182"); f.hands("#e0a182", fist="L"); f.bracer("#6b3b28", top=.07, straps="#40241a"); 
    for k in "RL": f.band("uarm" + k, .10, .022, "#6b3b28", .052, .054)
    f.skirt("#55603f", hem=.60, flare=.05, n=14, jag=.09, off=.018, pleat=.010, gap=10); f.skirt("#8a583c", hem=.755, flare=.045, n=14, jag=.05, off=.028, gap=16); f.panel("#b0866a", w=.13, hem=.46, off=.042, trim="#e6d9b8", mark=("diamond", "#efe4c6"), point=.07)
    f.torso("#8a583c", .013, z1=1.315, col=lambda i, j: "#754730" if fleck(i, j) else "#8a583c"); f.belt("#d8c39a", z=1.31, h=.020, off=.016, bk=None, part="chest"); f.belt("#5f3524", h=.045, z=1.01, off=.032, bs=.030); f.belt("#6b3b28", h=.045, z=1.09, off=.024, bs=.024, part="chest")
    f.strap("#6b3b28", (-34, 1.31), (26, 1.42), w=.018, off=.008, n=5); f.strap("#6b3b28", (34, 1.31), (-26, 1.42), w=.018, off=.012, n=5)
    h = Head(f, .305, {}, skin="#eab092", ear="hood", iris="#43261d", eye=1.0, brow="#8a4a38", drop=.004, soft=.9, rosy="#e08a70", fawn=True); hr.falls(h, c, length=-26, frontlen=-17, vol=1.6, w=10.6, back=9.6, over=1.0, jag=1.5, flare=1.6, a0=50, spread=196, x=10.0, part=16); hr.fringe(h, c, 16)
    f.quiver((-.06, .17, 1.02), (-.40, .10, 1), "#6b3b28", n=7, L=.42, r=.045); f.bow("farmL", f.grip("L"), H=1.35, c="#7a4a34", deep=.30)
    f.lift = 0; stand(f, L=(28, 4, 80, 0, 38), R=(15, 0, 28, 0), wide=3, turn=7, yaw=8, head=(0, 0, 6)); f.size = .94; return f


@fig
def viking():
    """the hearth-lord: huge pale mantle, olive cloak, criss-cross leather, hanging flaps, sword and round shield"""
    f = Figure("viking", "big", seed=43); a = f.s; c = "#8f391b"
    f.pelvis("#4a4a30"); f.legs("#46362c", "#5f3626", off=.006); f.boots("#6b3324", top=.36, off=.016, size=1.15); f.wraps("#5f3024", .14, .28, 2)
    for k in "RL": f.band("shin" + k, a.knee - .45, .10, "#d9c69c", .092, .098, n=7, flare=.030, jag=.012)
    f.torso("#7a3f26", .010, col=lambda i, j: "#6d3620" if fleck(i, j) else "#8a4a2c"); f.arms("#8f8a78", SKIN, off=.010); f.hands(SKIN, fist="RL", scale=1.05); f.bracer("#7a3f26", top=.05, straps="#3f2017")
    for k in "RL": f.band("uarm" + k, .16, .06, "#a7a596", .074, .078, flare=.008); f.band("uarm" + k, .21, .05, "#8f8a78", .072, .076, flare=.008)
    f.skirt("#5c6340", hem=.50, flare=.09, n=16, jag=.012, off=.018, pleat=.010, col=plaid("#74774a", "#5d6238", "#8f8a55", 4), rows=5, trim="#d9c69c")
    for d in (-44, -26, -9, 9, 26, 44): f.panel(["#8a4a2c", "#7a3f26", "#99552f"][abs(d) % 3], w=.075, hem=.63 - .04 * (abs(d) < 12), deg=d, off=.036, point=.012, rows=4, flare=.055, trim=None)
    for s_ in (1, -1):
        for z0, z1 in ((1.36, 1.16), (1.27, 1.09)): f.strap("#5a2c1b", (-52 * s_, z0), (46 * s_, z1), w=.020, off=.022 + .004 * (s_ > 0))
    f.belt("#4a2519", h=.085, z=1.02, off=.036, bk="round", bs=.056, bcol="#c4c0ae"); f.pouch("#7a3420", -48, w=.11, h=.12, stud="#d9d2ba"); f.pouch("#5a2c1b", 56, w=.08, h=.12, stud=None)
    f.cloak("#465836", hem=.22, half=94, fold=.034, n=12, spread=.14, back=.06, c2="#36462b", jag=.04); f.fur("#d6c6a2", low=.165, size=1.75, c2="#b8a47c", gap=30, spikes=0, n=13, jag=.03, lump=1.3)
    for d in (-24, 24): f.m.on("chest"); bx = f.mantle.p(d, a.shz - .01, .088); m = f.m; m.box((.085, .026, .070), bx, "#4d6660"); m.gem(bx + V((0, -.012, 0)), .016, BRASS, n=6)
    f.m.gem(f.body.p(0, a.shz - .10, .040), .026, "#a9a48e", n=8)
    h = Head(f, .256, {"heavy": .7}, skin=PALE, iris="#2c3c40", brow="#5f2210", browk=1.4, stern=1.4); hr.swept(h, c, vol=1.5, knot=((0, 9.5, 21), 2.2, [(-3, 13, 24), (-4, 16, 25)], 4.6, "#4a2519", .6)); hr.mane(h, c, -12, spread=190, start=30, over=3.5, vol=1.3, jag=6, w=9.4); hr.waves(h, c, -13, over=4.5, curl=1.4, n=10, a0=88); h.beard(c, length=19, width=8.2, fwd=2.6, tip=.16, rows=5)
    f.sword("farmR", f.grip("R", 58, 5), L=.74, w=.066, hilt="#8a7f6c", blade="#d3d3cc"); f.shield("farmL", f.hang("farmL", a.pivots()["farmL"] + V((.09, 0, -.14)), (1, 0, 0), up=(0, 0, 1)), r=.33, c=("#6b3823", "#58301f"), rim="#b7ac90", cross=False)
    stand(f, R=(27, 8, 40, -10), L=(26, 14, 40, -38), wide=8, yaw=12, head=(0, 0, 12)); return f


@fig
def pastor():
    """the old pastor: tousled grey hair, round glasses, a long brown coat edged in teal, books and a small brass cross"""
    f = Figure("pastor", "man", seed=47); a = f.s; c = "#85827c"; tl = "#23383f"
    f.pelvis("#4a3524"); f.legs("#4f3726", "#4f3726", off=.006); f.boots("#5a3621", top=.30, off=.012); f.torso("#e2d4b2", .008)
    f.skirt("#dccca6", hem=.62, flare=.03, n=14, jag=.0, off=.014, rows=4); f.panel("#e6d9b8", w=.15, hem=.585, off=.030, point=.0, flare=.01, rows=4, mark=("diamond", "#6b4a30"), trim="#c4ae82")
    f.arms("#7a5632", "#7a5632", off=.010); f.hands(SKIN, fist="R")
    for k in "RL":
        f.limb("farm" + k, [(-.02, .058, .060), (.08, .084, .092), (.17, .116, .130)], "#7a5632", n=8, cap=(True, False)); f.limb("farm" + k, [(.13, .106, .118), (.185, .124, .140), (.186, .104, .118), (.14, .06, .066)], tl, n=8, cap=(False, True)); f.band("farm" + k, .16, .06, "#e2d4b2", .044, .050, n=8)
    f.belt(tl, h=.075, z=1.085, off=.040, bk=None, part="chest"); f.belt("#4a2c1c", h=.055, z=1.02, off=.044, bs=.044)
    ct = lambda i, j: tl if i == 5 else ("#634428" if fleck(i, j) else "#74522f")
    f.skirt("#7f5a34", top=1.06, hem=.24, flare=.13, n=16, jag=.0, off=.040, gap=22, rows=6, col=lambda i, j: tl if (i == 5 or j in (0, 15)) else ("#634428" if fleck(i, j) else "#74522f"), pleat=.006)
    f.torso("#7f5a34", .032, z0=1.04, z1=a.shz + .04, n=16, col=lambda i, j: "#e2d4b2" if j in (0, 15) else ("#634428" if fleck(i, j) else "#74522f"))
    for i, z in enumerate((1.36, 1.29)): m = f.m.on("chest"); p = f.body.p(0, z, .038); m.box((.075, .010, .014), p, "#5a3621"); m.gem(p + V((0, -.006, 0)), .011, "#7a4a2a", n=5)
    p = f.body.p(0, 1.205, .046); f.m.box((.012, .010, .062), p, BRASS); f.m.box((.038, .010, .012), p + V((0, 0, .012)), BRASS)
    f.cape("#54301e", low=.21, jag=.0, n=12, c2="#43261a", gapf=26, off=.028, narrow=(.95, .95)); f.cowl("#d8caa6", r=.026, drop=.016); f.hood_down("#4f2d1c", 1.40)
    h = Head(f, .254, {"gaunt": .7}, skin=SKIN, iris="#2a2622", brow="#4a4a48", browk=1.4, stern=1.1); hr.crown(h, c, side=.6, top=False); hr.swept(h, c, vol=1.5, quiff=1.5, wide=60, front=33); h.beard("#8a8780", length=8.5, width=7.2, fwd=2.0, tip=.24, rows=4); glasses(h)
    ph = a.pivots()["farmL"]; 
    f.book("farmL", Matrix.Translation(ph + V((-.075, .035, -.17))) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "Y"), "#1f4f4a", (.20, .055, .27)); f.book("farmL", Matrix.Translation(ph + V((-.125, .03, -.16))) @ Matrix.Rotation(math.pi / 2, 4, "Z") @ Matrix.Rotation(math.pi / 2, 4, "Y"), "#7d2b26", (.18, .042, .24))
    g = f.grip("R"); 
    for i, (x, r_) in enumerate(((0, .013), (.024, .011))): f.m.on("farmR", g).tube([(x, 0, -.13), (x, 0, .15)], [r_, r_], "#e0d0a6", n=6); f.m.tube([(x, 0, -.012), (x, 0, .012)], [r_ * 1.2] * 2, "#8a2f26", n=6)
    stand(f, R=(15, 2, 34, 30), L=(10, 0, 76, 8), wide=4, yaw=5, ease=.6, head=(6, 0, 4)); return f


def glasses(h, c="#3a2c24"):
    m = h.m.on("head"); P = h.P
    for sx in (1, -1):
        o = V((3.9, -10.9, 11.4)); n = 9; R = [(o.x + math.cos(2 * math.pi * j / n) * 2.5, o.y + .7 * max(0, math.cos(2 * math.pi * j / n)), o.z + math.sin(2 * math.pi * j / n) * 2.2) for j in range(n + 1)]
        m.tube([h.g(p, sx) for p in R], [.24 * h.k] * (n + 1), c, n=4, cap=(False, False)); m.rod(h.g((6.4, -10.2, 11.8), sx), h.g((8.7, -.6, 11.8), sx), .22 * h.k, .22 * h.k, c, 4); m.rod(h.g((1.4, -11, 11.7), sx), h.g((0, -11.9, 12.0), sx), .24 * h.k, .24 * h.k, c, 4)


HAIRS = {"dark": "#2b2628", "berry": "#5a2f42", "red": "#8f2f24", "silver": "#9c9288", "gold": "#a8742f", "amber": "#a8481f", "blond": "#d9a53f"}


def bust(style, colour):
    """head and shoulders, for the sheet of hair and beards"""
    f = Figure(f"{style}-{colour}", "big", seed=61 + style); c = HAIRS[colour]; grey = "#a08d80"; f.torso(SKIN, .0, z0=1.27)
    h = Head(f, .233, {"heavy": [.9, 1.1, .8, .6, .5][style]}, skin=SKIN, iris="#5f8494", brow=dark(c, .78), browk=1.3, stern=1.15)
    if style == 0: hr.falls(h, c, length=-7, vol=1.6, frontlen=-7, jag=3, a0=22); h.beard(c, length=10, width=8.0, fwd=2.0, tip=.30)
    if style == 1: hr.crop(h, grey, .45); h.beard(c, length=8.5, width=8.6, fwd=2.2, flat=True, tip=.80, rows=3)
    if style == 2: hr.strip(h, c, grey, wide=20, vol=2.8, n=3, front=30); hr.mane(h, c, -5, spread=50, n=5, start=20, jag=3); h.beard(c, length=10, width=7.4, fwd=2.0, tip=.34)
    if style == 3: hr.swept(h, c, vol=1.5, knot=((0, 11, 14), 2.4, [(0, 14, 9), (0, 13.5, 1)], 5.4)); h.beard(c, length=6.5, width=7.4, fwd=1.4, tip=.46, rows=3)
    if style == 4: hr.crown(h, c, sweep=0, side=.4); h.beard(c, length=3.4, width=5.6, fwd=.8, tip=.6, rows=2)
    return f


for _s in range(5):
    for _c in HAIRS: FIG[f"bust-{_s}-{_c}"] = lambda s_=_s, c_=_c: bust(s_, c_)

from creatures import *  # noqa
