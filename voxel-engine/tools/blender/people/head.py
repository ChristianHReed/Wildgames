"""
Heads, hair and beards. The face is one planar mesh set point by point (half of it; the other half is its mirror): a
brow shelf, sunk eyes, a wedge of a nose, cheekbones, a cornered jaw. Centimetres from under the chin, then scaled.
"""
import math
from kit import *

P0 = dict(  # (x out, y: - is forward, z up)
    cu=(0, -6.3, -.2), c1=(0, -9.3, .2), c2=(0, -10.0, 2.5), lb=(0, -9.2, 4.2), mo=(0, -10.0, 5.6), nb=(0, -9.9, 7.2), nt=(0, -12.7, 8.1),
    nm=(0, -11.5, 10.6), na=(0, -9.8, 12.5), gl=(0, -10.5, 13.9), f1=(0, -10.1, 17), f2=(0, -7.9, 21.3), t1=(0, -3, 24.3), t2=(0, 3, 24.6),
    b1=(0, 8, 21.5), b2=(0, 10.4, 16.5), b3=(0, 9.6, 11), b4=(0, 6.6, 6.5),
    C1=(2.5, -8.7, .4), C2=(2.8, -9.0, 2.8), MC=(2.8, -8.7, 5.5), NW=(1.8, -9.6, 7.6), NS=(1.35, -9.4, 10.3), EI=(1.6, -8.9, 11.5), EB=(3.7, -8.3, 10.3),
    EO=(6.0, -6.8, 11.3), ET=(3.8, -8.4, 12.5), BI=(1.5, -10.2, 12.9), BM=(4.4, -9.5, 13.7), BO=(6.9, -6.7, 12.8), CF=(3.4, -9.0, 8.3), CB=(6.5, -6.4, 8.9),
    CL=(5.2, -6.7, 5.0), J1=(5.0, -6.5, 1.5), J2=(6.8, -.8, 4.0), JU=(3.5, -2, 1.8), T1=(7.8, -3.4, 13.2), EF=(7.7, -1.2, 9.5), F1=(4.6, -8.7, 17.2),
    F2=(4.3, -6.4, 21.0), T2=(7.2, -4.2, 17.8), S1=(8.0, 1, 14), S2=(7.2, 1.3, 19), TS=(4.6, -1.5, 23.2), TB=(4.4, 4.5, 22.6), B1=(6.0, 7.0, 18),
    B2=(6.6, 6.6, 12.5), B3=(5.4, 6.2, 7), E2=(7.2, 1.6, 8))
FACES = """cu c1 C1|cu C1 J1 JU|JU J1 J2|c1 c2 C2 C1|C1 C2 J1|C2 CL J1|c2 lb C2|lb mo MC|lb MC C2|C2 MC CL|mo nb MC|nb NW MC|nb nt NW|nt nm NS NW|nm na EI NS
NW NS CF|NW CF MC|CF CL MC|CF CB CL|NS EI EB CF|EB EO CB CF|EI ET EB|ET EO EB|na gl BI|na BI EI|EI BI ET|BI BM ET|BM BO ET|ET BO EO|gl f1 F1|gl F1 BI|BI F1 BM
BM F1 T2|BM T2 BO|BO T2 T1|BO T1 EO|EO T1 EF CB|CB EF CL|CL EF J2|CL J2 J1|f1 f2 F2 F1|F1 F2 T2|f2 t1 TS F2|t1 t2 TB TS|F2 TS S2 T2|TS TB S2|T1 T2 S2 S1|T1 S1 EF
EF S1 E2|EF E2 J2|t2 b1 B1 TB|TB B1 S2|S2 B1 B2 S1|b1 b2 B1|b2 b3 B2 B1|S1 B2 E2|E2 B2 B3|b3 b4 B3 B2|E2 B3 J2|J2 B3 JU|B3 b4 cu JU""".replace("\n", "|").split("|")
ROSY = {"nb nt NW": .3, "nt nm NS NW": .22, "CF CB CL": .22, "NW CF MC": .1, "EB EO CB CF": .1}
SHADE = {"EI ET EB": .82, "ET EO EB": .74, "EI BI ET": .70, "BI BM ET": .70, "BM BO ET": .72, "ET BO EO": .78, "na BI EI": .78, "nb nt NW": .86, "lb MC C2": .95}

MORPH = {
    "man": {},
    "woman": dict(C1=(-.9, .3, .3), C2=(-.8, .3, 0), c1=(0, .2, .3), c2=(0, .4, 0), J1=(-.9, 0, .6), J2=(-.9, -.4, .9), CL=(-.1, .1, .2), CB=(.1, 0, .3), nt=(0, 1.0, .4), nm=(0, .7, 0), NW=(-.4, .1, .2),
                  NS=(-.2, .2, 0), BI=(0, .8, .7), BM=(0, .7, .8), BO=(-.1, .3, .8), gl=(0, .8, .4), na=(0, .2, .2), ET=(0, -.2, .7), EB=(0, 0, -.35), f1=(0, -.1, .2), T1=(-.4, 0, 0), B3=(-.6, 0, 0), b4=(0, -.8, 0), MC=(-.4, .1, 0)),
    "gaunt": dict(CL=(-.7, .5, 0), CB=(.2, -.2, .2), C1=(-.7, -.2, -.3), C2=(-.6, 0, 0), c1=(0, -.4, -.4), J1=(-.7, 0, .2), J2=(-.5, 0, .3), nt=(0, -.4, -.4), nm=(0, -.5, 0), T1=(-.4, 0, 0), S1=(-.4, 0, 0)),
    "youth": dict(C1=(-.7, .1, .1), J1=(-.7, 0, .3), J2=(-.5, 0, .4), BM=(0, .3, .3), BI=(0, .3, .3), gl=(0, .3, 0), ET=(0, -.1, .3), nt=(0, .4, .2)),
    "block": dict(F2=(1.2, -.4, -.4), TS=(2.0, -.6, -1.2), TB=(1.8, .4, -.9), T2=(.7, -.4, 0), S2=(1.0, 0, .8), t1=(0, -.8, -1.6), t2=(0, .4, -1.7), f2=(0, -.8, -.3), F1=(.8, 0, 0), T1=(.4, 0, 0), S1=(.4, 0, 0)),
    "bignose": dict(nt=(0, -1.8, -.6), nm=(0, -.5, 0), NW=(.9, -.6, -.2)),
    "doll": dict(nt=(0, 2.0, .5), nm=(0, 1.3, 0), NW=(-.5, .7, .3), NS=(0, .4, 0), CB=(.4, -.2, -.8), CL=(.5, -.4, .3), C1=(.3, 0, .8), c1=(0, .4, .9), cu=(0, .4, .8), c2=(0, .2, .6), J1=(.2, 0, .9), MC=(-.7, 0, .2), EI=(.2, -.3, -.4), EB=(0, -.3, -1.0), EO=(.3, -.2, -.4), ET=(0, -.3, 0)),
    "heavy": dict(C1=(.6, -.2, -.1), C2=(.6, -.2, 0), J1=(.8, -.1, 0), J2=(.8, 0, -.4), CB=(.4, -.2, 0), CL=(.7, -.2, 0), BI=(0, -.3, -.1), BM=(.1, -.4, -.1), nt=(0, -.6, -.2), NW=(.5, 0, 0)),
}


FAWN = dict(  # a young, storybook face: high brow, wide low eyes, hardly any nose, a small pointed chin (points set outright)
    cu=(0, -6.6, .4), c1=(0, -8.9, .3), c2=(0, -9.5, 1.5), lb=(0, -9.6, 2.8), mo=(0, -9.8, 3.5), nb=(0, -10.0, 4.9), nt=(0, -11.2, 5.5), nm=(0, -10.35, 7.2), na=(0, -10.1, 9.5), gl=(0, -10.2, 12), f1=(0, -9.9, 16.5),
    C1=(1.7, -8.5, .6), C2=(2.0, -8.9, 2.0), MC=(2.0, -9.3, 3.5), NW=(.8, -9.8, 5.1), NS=(.8, -9.9, 7), EI=(1.5, -9.7, 8), EB=(3.9, -8.9, 6.4), EO=(6.6, -6.9, 8.6), ET=(3.9, -8.9, 10.8), BI=(1.6, -9.8, 11.8), BM=(4.3, -8.9, 12.4),
    BO=(7.0, -6.5, 11.6), CF=(3.0, -9.2, 5.4), CB=(6.7, -6.7, 5.8), CL=(5.0, -7.5, 3.2), J1=(4.0, -6.8, 1.6), J2=(6.9, -1.2, 4.6), T1=(7.8, -3.6, 11.6))

HERO = dict(  # a handsome, clean-planed face: straight nose, level brow, high cheekbones, a firm narrow jaw
    cu=(0, -6.2, 0), c1=(0, -9.1, .1), c2=(0, -9.8, 2.2), lb=(0, -9.5, 4.0), mo=(0, -9.9, 5.2), nb=(0, -10.0, 6.9), nt=(0, -12.2, 7.5), nm=(0, -11.4, 10.2), na=(0, -10.5, 12.4), gl=(0, -10.6, 13.6), f1=(0, -10.2, 17), f2=(0, -8.2, 21.3),
    C1=(2.3, -8.5, .3), C2=(2.6, -9.0, 2.5), MC=(2.5, -9.15, 5.3), NW=(1.3, -9.7, 7.2), NS=(1.0, -9.75, 10.2), EI=(1.5, -9.4, 11.4), EB=(3.7, -8.7, 10.2), EO=(6.0, -6.9, 11.5), ET=(3.8, -8.75, 12.5), BI=(1.4, -10.0, 12.9), BM=(4.2, -9.2, 13.6),
    BO=(6.6, -6.8, 13.0), CF=(3.2, -9.05, 8.2), CB=(6.3, -6.5, 9.0), CL=(4.6, -7.2, 4.8), J1=(4.3, -6.7, 1.5), J2=(6.3, -1.0, 4.2), T1=(7.3, -3.4, 13.2), F1=(4.3, -8.9, 17.2), T2=(6.8, -4.3, 17.8), S1=(7.5, 1, 14), S2=(6.9, 1.3, 19), EF=(7.2, -1.2, 9.5), E2=(6.8, 1.6, 8))
LADY = {**HERO, **dict(  # the same, finer: a small chin, a lighter nose, wider eyes, fuller lips
    c1=(0, -8.9, .4), c2=(0, -9.4, 2.3), C1=(1.7, -8.4, .6), C2=(2.1, -8.8, 2.4), J1=(3.7, -6.7, 2.0), J2=(5.8, -1.0, 5.0), CL=(4.4, -7.2, 4.9), nt=(0, -11.5, 7.7), nm=(0, -10.8, 10.2), na=(0, -10.2, 12.4), gl=(0, -10.2, 13.9), NW=(1.05, -9.65, 7.3), NS=(.85, -9.7, 10.2),
    EB=(3.7, -8.6, 9.7), ET=(3.8, -8.6, 12.7), BI=(1.5, -9.8, 13.3), BM=(4.3, -9.0, 14.3), BO=(6.6, -6.6, 13.8))}
WARM = {"CF CB CL": .20, "EB EO CB CF": .16, "CL J2 J1": .14, "CB EF CL": .14, "CL EF J2": .16, "nb nt NW": .30, "nt nm NS NW": .18, "nm na EI NS": .12}


FACES_V = [g for f in FACES for g in {"nb nt NW": ["nt nu NU NT", "NT NU NW", "nb nu NU NW"], "nt nm NS NW": ["nt nm NM NT", "NT NM NS NW"], "nm na EI NS": ["nm na NA NM", "NM NA EI NS"], "na gl BI": ["na gl BI NA"], "na BI EI": ["NA BI EI"]}.get(f, [f])]  # (the nose with a flat ridge)
SHADE.update({"nb nu NU NW": .62, "NT NU NW": .93, "NA BI EI": .80, "NT NM NS NW": .93, "NM NA EI NS": .93})


def visage(v):
    """the points of a face from its measures (bases.VISAGE): the clean-planed face, its features moved to their own heights and widths"""
    Z = [(-5, -5), (0, 0), (5.2, v["mouth"]), (7.2, v["nose"]), (11.4, v["eye"]), (13.6, v["brow"]), (25, 25)]; P = {}; g = v["heavy"]
    def z(q):
        for (a, p), (b, r) in zip(Z, Z[1:]):
            if q <= b: return lerp(p, r, (q - a) / (b - a))
        return q
    ck, jw, ch, wg, ex, ew = (v[n] for n in ("cheek", "jaw", "chin", "wing", "ex", "ew")); k = ck / 7.3
    for n, (x, y, q) in HERO.items(): P[n] = [x * k, y, z(q)]
    for n in P0:
        if n not in P: x, y, q = P0[n]; P[n] = [x * k, y, z(q)]
    X = dict(C1=ch, C2=ch + .25, J1=jw, J2=lerp(jw, ck, .72), CL=lerp(jw, ck, .30), CB=ck * .93, T1=ck, EF=ck, E2=ck * .95, S1=ck * 1.03, NW=wg, NS=wg * .62 + .12, MC=v["mw"] + .25, CF=max(wg + 1.2, 3.1, v["mw"] + .5), EI=ex - ew - .35, EO=ex + ew + .45, ET=ex, EB=ex, BI=max(1.2, ex - ew - .5), BM=ex + .35, BO=ex + ew + .75)
    for n, x in X.items(): P[n][0] = x
    for n, (dy, dz) in dict(nt=(-v["out"], 0), nm=(-v["out"] * .5, 0), J1=(-.2, .3), J2=(-.3, .3), C1=(-.1 * g, 0), BI=(-.35 * g, -.1 * g), BM=(-.45 * g, 0), gl=(-.3 * g, 0), EO=(.25, .1), CL=(-.25 * g, 0), CB=(-.2, .1), EI=(.35, 0)).items(): P[n][1] += dy; P[n][2] += dz
    P["BI"][2] = v["brow"] - v.get("tilt", .62); P["BM"][2] = v["brow"] - .10; P["BO"][2] = v["brow"] - .15; P["BO"][1] -= .5
    n0 = v["nose"]; o = v["out"]; w = v["wing"]
    P.update(nt=[0, -12.45 - o, n0 + 1.9], NT=[w * (.46 + .16 * g), -12.15 - o, n0 + 1.75], nu=[0, -12.25 - o, n0 + .75], NU=[w * (.40 + .18 * g), -11.95 - o * .9, n0 + .62], NW=[w, -9.75, n0 + .70], nb=[0, -10.7, n0 - .05], nm=[0, -11.5 - o * .6, lerp(n0, v["eye"], .66)], NM=[.62 + w * .10, -11.2 - o * .6, lerp(n0, v["eye"], .66)], NS=[w * .72 + .2, -9.7, lerp(n0, v["eye"], .50)], NA=[.80 + w * .08, -10.15, P["na"][2]], na=[0, -10.45, P["na"][2]])
    m = v["mouth"]; P.update(mo=[0, -10.5, m], MC=[v["mw"] + .25, -9.3 + .35 * (v["mw"] - 2.3), m], lb=[0, -10.05, m - 1.7], c2=[0, -10.15, m * .40], c1=[0, -9.5, 0], C2=[v["chin"] + .3, -9.35, m * .46], C1=[v["chin"], -8.75, .15])
    return {n: tuple(p) for n, p in P.items()}


class Head:
    """a head on the neck joint of `fig`. `size`: how tall it is (m); morphs {name: amount}"""
    def __init__(h, fig, size=0.258, morph=None, skin="#d9986d", width=1.0, drop=0.012, fwd=0.012, iris="#3b5a6a", brow="#3a2418", eye=1.0, stern=1.0, lash=False, lip=None, ear="round", rosy="#c0523a", nose=None, browk=1.0, soft=0.0, fawn=False, earsize=1.0, face=None):
        m = h.m = fig.m; h.fig = fig; h.k = size / 25.0; h.skin = skin
        z0 = fig.s.neck + drop; h.o = V((0, -fwd, z0)); h.w = width
        P = {n: V(p) for n, p in {**P0, **(visage(face) if isinstance(face, dict) else FAWN if fawn else (LADY if "woman" in (morph or {}) else HERO) if face != "broad" else {})}.items()}; h.earsize = earsize
        h.v = face if isinstance(face, dict) else None
        for name, amt in (morph or {"man": 1}).items():
            for n, d in (() if name == "woman" else MORPH[name].items()): P[n] += V(d) * amt * (.45 if face != "broad" else 1)
        h.P = P; m.on("head"); hero = not fawn and face != "broad"
        F = []
        for f in (FACES_V if h.v else FACES):
            ns = f.split(); c = mix(skin, rosy, (WARM if hero else ROSY).get(f, 0) * (1 - .5 * soft) * (.45 if h.v else 1)); soft = max(soft, .55 if hero else 0)
            if nose and "nt" in ns: c = nose
            c = dark(c, lerp(SHADE.get(f, 1), 1, soft))
            one = m.tint(c, .030) if h.v and any(P[n].x == 0 for n in ns) else None  # (the two halves of the nose, lips and chin are one plane: no seam)
            for sx in (1, -1): F.append(([h.g(P[n], sx) for n in ns], one or m.tint(c, .030 if h.v else .012 if hero or fawn else .025)))
        F = orient(F)
        for pts, c in F: m.poly(pts, c, raw=True)
        vs, fs = [], []
        for pts, _ in F: fs.append(list(range(len(vs), len(vs) + len(pts)))); vs += pts
        h.bvh = BVHTree.FromPolygons(vs, fs)
        (h.true_eyes if h.v else h.fawn_eyes if fawn else h.hero_eyes if hero else h.eyes)(iris, brow, eye, stern, lash, lip, browk)
        if h.v and h.v.get("age"): h.lines(h.v["age"])
        if ear: h.ear(ear)
        # neck
        s = fig.s; r = fig.neckr
        m.on("head")
        col = lambda z, r: [V((math.sin(a) * r, .012 - math.cos(a) * r, z)) for a in (2 * math.pi * j / 12 for j in range(12))]
        low = [[p.lerp(q, t) for p, q in zip(fig.ring(s.neck - dz, .0015, 12), col(s.neck - dz, r))] for dz, t in ((.045, 0), (.028, .12), (.012, .55))] if h.v else [col(s.neck - .05, r * 1.15)]  # (it grows out of the chest)
        m.loft(low + [col(s.neck + .004, r), col(z0 + 6 * h.k, r * .92)], dark(skin, .97), k=.025)

    def g(h, p, sx=1):
        """from the face's centimetres to where it is"""
        return h.o + V((p[0] * sx * h.w, p[1], p[2])) * h.k

    def hit(h, th, ph, off=0.0):
        """the skull's skin seen from inside it: th degrees round from the front (+ left), ph degrees up"""
        c = h.g((0, .5, 13)); a, b = math.radians(th), math.radians(ph)
        d = V((math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b)))
        p, *_ = h.bvh.ray_cast(c + d * 1.0, -d)
        return (p or c) + d * off * h.k, d

    def eyes(h, iris, brow, e, stern, lash, lip, browk):
        m, P = h.m, h.P
        for sx in (1, -1):
            a, b = h.g(P["EI"], sx), h.g(P["EO"], sx); top, bot = h.g(P["ET"], sx), h.g(P["EB"], sx)
            u = (b - a).normalized(); n = u.cross(V((0, 0, 1))) * sx; n = n.normalized()
            if n.y > 0: n = -n
            v = V((0, 0, 1)); v = (v - n * v.dot(n)).normalized()
            c = (a + b) / 2 + v * .05 * h.k; W = 1.75 * h.k * (1 + .12 * (e - 1)); H = .50 * h.k * e
            f = max((q - c).dot(n) for q in (a, b, top, bot)) + .06 * h.k
            q = lambda x, y, d=0: c + u * x * W + v * y * H + n * (f + d * h.k)
            inn, outr = (-1, 1)
            drop = .55 * stern
            white = [q(-1, -.25), q(-.35, -.95), q(.55, -.85), q(1, .15), q(.5, 1.0 - .2 * drop), q(-.45, 1.0 - .9 * drop)]
            m.poly(white, "#c9bdb2" if e < 1.4 else ("#e4dcd4" if e < 1.7 else "#2a1a15"), .01)
            ir = .86 * H if e < 1.4 else .92 * H
            ic = c + u * (.02 * W) + v * (.02 - .16 * drop) * H + n * (f + .05 * h.k)
            top_y = (1.0 - .55 * drop) * H
            disc = [ic + u * math.cos(t) * ir + v * min(math.sin(t) * ir, top_y) for t in (math.pi * i / 4 + .39 for i in range(8))]
            m.poly(disc, dark(iris, .8), .02)
            m.poly([ic + n * .04 * h.k + u * math.cos(t) * ir * .5 + v * math.sin(t) * ir * .5 for t in (math.pi * i / 3 for i in range(6))], "#17120f", .01)
            if e > 1.2: m.poly([ic + n * .07 * h.k + u * (.25 * ir + x * ir * .3) + v * (.35 * ir + y * ir * .3) for x, y in ((-1, 0), (0, -1), (1, 0), (0, 1))], "#ffffff", 0)
            # the upper lid (and lashes): a dark band over the top
            lc = "#241710"; th = .34 if not lash else .5
            L = [q(-1.08, -.2, .08), q(-.45, 1.0 - .9 * drop, .1), q(.5, 1.0 - .2 * drop, .1), q(1.12 + (.22 if lash else 0), .2 + (.35 if lash else 0), .06)]
            for i in range(3):
                a0, a1 = L[i], L[i + 1]
                m.poly([a0, a1, a1 + v * th * h.k * (1 if i < 2 else .35), a0 + v * th * h.k * (.5 if i == 0 else 1)], lc, .02)
            # the brow: a thick wedge, low at the inner end
            if browk:
                bi, bm, bo = (h.g(P[x], sx) for x in ("BI", "BM", "BO"))
                bi = bi + V((-.35 * sx, -.1, -.45 * stern + .25)) * h.k; bm = bm + V((0, -.1, .35)) * h.k; bo = bo + V((.1 * sx, -.1, .15)) * h.k
                t = [1.15 * browk, 1.45 * browk, .4]; d = [.75, .95, .4]; R = []
                for p, tt, dd in zip((bi, bm, bo), t, d):
                    o = V((p.x * .4, p.y - .0, 0)).normalized()
                    lo, hi = p - V((0, 0, tt * .5 * h.k)), p + V((0, 0, tt * .5 * h.k))
                    R.append([lo + o * dd * h.k, hi + o * dd * .55 * h.k, hi - o * .8 * h.k, lo - o * .8 * h.k])
                m.loft(R, brow, k=.04)
        # the mouth
        mo, MC = P["mo"], P["MC"]; f = -.12
        lipc = lip or mix(h.skin, "#8c3f33", .32)
        for sx in (1, -1):
            g = lambda x, y, z: h.g((x, y + f, z), sx)
            w = MC[0] * .92; yc = lerp(mo[1], MC[1], .92)
            m.poly([g(0, mo[1], mo[2] + .12), g(w, yc, MC[2] - .12), g(w, yc, MC[2] - .26), g(0, mo[1], mo[2] - .2)], "#4a2219", .02)
            lb = P["lb"]
            m.poly([g(0, mo[1] - .1, mo[2] - .2), g(w * .85, lerp(mo[1], yc, .85) + .05, MC[2] - .22), g(w * .45, lerp(mo[1], MC[1], .45) + .2, mo[2] - .95 ), g(0, mo[1] + .22, mo[2] - 1.05)], lipc, .02)
            if lip: m.poly([g(0, mo[1], mo[2] + .5), g(.7, mo[1] + .22, mo[2] + .72), g(w * .95, yc, MC[2] - .1), g(0, mo[1], mo[2] + .12)], dark(lipc, .88), .02)

    def hero_eyes(h, iris, brow, e, stern, lash, lip, browk):
        """eyes cut as dark angular slits under a strong slanting brow (with `lash`: almond eyes, a winged lid and full lips)"""
        m, P, k = h.m, h.P, h.k
        for sx in (1, -1):
            a, b, top, bot = (h.g(P[n], sx) for n in ("EI", "EO", "ET", "EB")); u = (b - a).normalized(); n = u.cross(V((0, 0, 1))); n = n if n.y < 0 else -n; n.normalize(); v = n.cross(u); v = v if v.z > 0 else -v
            c = a.lerp(b, .48) - v * (.15 if lash else 0) * k; f = max((q - c).dot(n) for q in (a, b, top, bot)) + .02 * k; W = 2.05 * k; H = (1.18 if lash else .98) * k
            q = lambda x, y, d=0: c + u * x * W + v * y * H + n * (f + d * k)
            if lash:
                m.poly([q(-1, -.25), q(-.35, -.72), q(.45, -.66), q(1.0, .10), q(.45, .62), q(-.45, .52)], "#eadfd4", 0)
                m.poly([q(-.36, .52, .04), q(-.40, -.1, .04), q(-.18, -.68, .04), q(.22, -.68, .04), q(.42, -.05, .04), q(.36, .60, .04)], iris, 0); m.poly([q(-.17, .50, .07), q(-.18, .0, .07), q(.02, -.22, .07), q(.22, .0, .07), q(.20, .56, .07)], "#1b1416", 0)
                L = [(-1.12, -.30, -1.05, .0), (-.48, .40, -.42, .86), (.48, .52, .55, 1.0), (1.05, .10, 1.45, .72)]
                for (x0, y0, x1, y1), (x2, y2, x3, y3) in zip(L, L[1:]): m.poly([q(x0, y0, .10), q(x2, y2, .10), q(x3, y3, .10), q(x1, y1, .10)], "#231513", 0)
            else:
                m.poly([q(-1.0, -.28), q(-.40, -.62), q(.50, -.52), q(1.08, .16), q(.55, .72), q(-.92, .20)], "#2b1714", 0)
                m.poly([q(-.30, .16, .04), q(-.26, -.40, .04), q(.24, -.38, .04), q(.30, .30, .04)], light(iris, .22), 0); m.poly([q(-.12, .20, .07), q(-.10, -.24, .07), q(.12, -.24, .07), q(.14, .26, .07)], "#150e0e", 0)
                m.poly([q(.48, .18, .05), q(.44, -.34, .05), q(.86, .02, .05)], "#cdb6a4", 0)
            if browk:
                w = browk * (.80 if lash else 1.18); y0 = .95 if lash else .62; B = [(-1.18, y0 + .10 - .30 * stern, .80), (.35, y0 + .62, 1.0), (1.35, y0 + .66 - .1 * stern, .22)]; R = []
                for x, y, t in B:
                    lo, hi = q(x, y), q(x, y + 1.05 * t * w * .8 / (H / k)); R.append([lo + n * .30 * k, hi + n * .12 * k, hi - n * .7 * k, lo - n * .7 * k])
                m.loft(R, brow, k=.03)
        Y = lambda x: lerp(P["mo"].y, P["MC"].y, x / P["MC"].x) - .10; z = P["mo"].z; lc = lip or mix(h.skin, "#8c3f33", .45)
        for sx in (1, -1):
            g = lambda x, zz, d=0: h.g((x, Y(x) - d, z + zz), sx)
            if lip:
                m.poly([g(0, .10), g(2.05, .02), g(.85, .68), g(0, .42)], dark(lc, .90), 0); m.poly([g(0, .10), g(2.05, .02), g(.95, -.80), g(0, -.80)], lc, 0); m.poly([g(0, .14, .03), g(1.98, .06, .03), g(1.98, -.04, .03), g(0, -.02, .03)], "#5b2a24", 0)
            else: m.poly([g(0, .10), g(1.85, -.10), g(1.75, -.30), g(0, -.16)], "#5a2c22", 0); m.poly([g(0, -.62), g(1.0, -.62), g(.7, -1.0), g(0, -1.05)], dark(h.skin, .84), 0)

    def true_eyes(h, iris, brow, e, stern, lash, lip, browk):
        """open eyes under a clear lid, a thick brow laid along the brow's edge, and a mouth with two lips"""
        m, P, k, v = h.m, h.P, h.k, h.v
        for sx in (1, -1):
            a, b, top, bot = (h.g(P[n], sx) for n in ("EI", "EO", "ET", "EB")); u = (b - a).normalized(); n = u.cross(V((0, 0, 1))); n = n if n.y < 0 else -n; n.normalize(); w = n.cross(u); w = w if w.z > 0 else -w
            c = (a + b) / 2 + w * .02 * k; f = max((q - c).dot(n) for q in (a, b, top, bot)) + .03 * k; W, E = v["ew"] * k, v["eh"] * k
            q = lambda x, y, d=0: c + u * x * W + w * y * E + n * (f + d * k)
            m.poly([q(-1.0, -.22), q(-.50, -.74), q(.35, -.80), q(1.0, .16), q(.52, .72), q(-.45, .62)], "#dccfc2" if lash else "#c9b8a8", 0)
            r = .56 if lash else .52; X = lambda x: x + .04; m.poly([q(X(-r), .62, .04), q(X(-r), -.10, .04), q(X(-r * .5), -.76, .04), q(X(r * .5), -.78, .04), q(X(r), -.10, .04), q(X(r), .70, .04)], iris, 0); m.poly([q(X(-r * .60), .62, .07), q(X(-r * .60), -.02, .07), q(X(0), -.42, .07), q(X(r * .60), -.02, .07), q(X(r * .60), .68, .07)], "#17110f", 0)
            m.poly([q(X(-r * .50), .44, .10), q(X(-r * .50), .26, .10), q(X(-r * .30), .26, .10), q(X(-r * .30), .44, .10)], "#d8d2ca", 0)
            o = .34 if lash else .16; t = .52 if lash else .46; L = [(-1.12, -.26, .4), (-.48, .50, .9), (.52, .62, 1.0), (1.04 + o * .5, .14 + o * .5, .5)]; lid = "#2a1712" if lash else dark(h.skin, .36)  # the upper lid's edge
            for (x0, y0, t0), (x1, y1, t1) in zip(L, L[1:]): m.poly([q(x0, y0, .12), q(x1, y1, .12), q(x1 + (o * .5 if x1 > 1 else 0), y1 + t * t1, .12), q(x0, y0 + t * t0, .12)], lid, 0)
            m.poly([q(-.85, -.52, .02), q(-.45, -.98, .02), q(.40, -1.02, .02), q(.95, -.16, .02), q(.40, -.76, .05), q(-.48, -.72, .05)], dark(h.skin, .74), 0)  # and the lower one's shadow
            bi, bm, bo = (V(P[x]) for x in ("BI", "BM", "BO")); R = []; bl, bt, tl = v["bl"], v["bt"], v.get("tilt", .3)  # the brow: blunt and low by the nose, highest two thirds out, then a tail
            for p, z0, th, d in ((bi, -tl, .84, .62), (bi.lerp(bm, .55), -tl * .45, 1.0, .74), (bm.lerp(bo, .10), .10, 1.0, .72), (bo, -.30, .16, .42)):
                p = h.g((p.x, p.y, bl + z0), sx); o = V((p.x * .5, p.y, 0)).normalized(); hi = p + V((0, 0, bt * th * k)); R.append([p + o * d * k, hi + o * d * .6 * k, hi - o * .9 * k, p - o * .9 * k])
            m.loft(R, brow, k=.03)
        mo, MC = P["mo"], P["MC"]; z = mo.z; lc = lip or mix(h.skin, "#8c3f33", .30); Y = lambda x: lerp(mo.y, MC.y, min(1, x / MC.x)) - .05; W = v["mw"]; fat = 1.3 if lash and v["jaw"] < 5 else .9 if lash else .72
        for sx in (1, -1):
            g = lambda x, zz, d=0: h.g((x, Y(x) - d * .5 + max(0, -zz) * .27 * max(0, 1 - x / MC.x) + max(0, zz) * .14, z + zz), sx)
            m.poly([g(0, .06, .05), g(W, -.10), g(W * .36, .46 * fat, .03), g(0, .32 * fat, .04)], dark(lc, .88), 0); m.poly([g(0, .02, .05), g(W * .96, -.12), g(W * .46, -.72 * fat, .04), g(0, -.78 * fat, .06)], lc, 0); m.poly([g(0, .09, .09), g(W, -.06, .03), g(W, -.17, .03), g(0, -.05, .09)], "#6b382b", 0)
            m.poly([g(0, -1.0 * fat - .06, .02), g(W * .46, -.94 * fat - .06, .0), g(W * .30, -1.42 * fat, .0), g(0, -1.5 * fat, .0)], dark(h.skin, .80), 0)

    def lines(h, age):
        """what the years leave on a face: a fold from the nose to the corner of the mouth, a bag under the eye and two creases between the brows"""
        m, v, k = h.m, h.v, h.k; c = dark(h.skin, lerp(1, .74, age))
        def on(x, z, sx, off=.05):
            p, *_ = h.bvh.ray_cast(h.g((x, -30, z), sx), V((0, 1, 0))); return (p or h.g((x, -9, z), sx)) - V((0, off * k, 0))
        n, mo, e, w = v["nose"], v["mouth"], v["eye"], v["wing"]
        for sx in (1, -1):
            F = [((w + .35, n + .9), .0), ((w + 1.2, lerp(n, mo, .45)), .40), ((v["mw"] + .75, mo + .1), .30), ((v["mw"] + .9, mo - 1.1), .0)]
            for (a, t0), (b, t1) in zip(F, F[1:]): m.poly([on(a[0], a[1], sx), on(b[0], b[1], sx), on(b[0] + t1, b[1] + t1 * .4, sx), on(a[0] + t0, a[1] + t0 * .4, sx)], c, .01)
            x0, x1 = v["ex"] - v["ew"] * .9, v["ex"] + v["ew"] * .8; z = e - v["eh"] - .55; m.poly([on(x0, z + .35, sx), on(lerp(x0, x1, .4), z - .30, sx), on(x1, z + .25, sx), on(lerp(x0, x1, .45), z + .02, sx)], c, .01)
            m.poly([on(.55, v["brow"] - .9, sx), on(.80, v["brow"] - .7, sx), on(.62, v["brow"] + .7, sx)], c, .01)

    def fawn_eyes(h, iris, brow, e, stern, lash, lip, browk):
        """big dark eyes laid flat on the face, a winged lash, thin brows and a small straight mouth"""
        m, P = h.m, h.P; k = h.k
        for sx in (1, -1):
            a, b, top, bot = (h.g(P[n], sx) for n in ("EI", "EO", "ET", "EB")); u = (b - a).normalized(); n = u.cross(V((0, 0, 1))); n = n if n.y < 0 else -n; n.normalize(); v = n.cross(u); v = v if v.z > 0 else -v
            c = a.lerp(b, .50) - v * .05 * k; f = max((q - c).dot(n) for q in (a, b, top, bot)) - .02 * k; W, H = 1.95 * k * e, 1.95 * k * e
            q = lambda x, y, d=0: c + u * x * W + v * y * H + n * (f + d * k)
            m.poly([q(-.95, .10), q(-.72, -.55), q(-.2, -.86), q(.45, -.80), q(.95, -.25), q(1.05, .45), q(.45, .80), q(-.5, .72)], "#efdccb", 0)
            m.poly([q(-.44, .74, .05), q(-.52, .1, .05), q(-.36, -.55, .05), q(.0, -.84, .05), q(.38, -.55, .05), q(.54, .1, .05), q(.46, .80, .05)], iris, 0)
            m.poly([q(-.32, .74, .08), q(-.36, .25, .08), q(.0, .0, .08), q(.38, .25, .08), q(.34, .80, .08)], dark(iris, .5), 0); m.poly([q(-.30, .46, .11), q(-.30, .18, .11), q(-.06, .18, .11), q(-.06, .46, .11)], "#ffffff", 0)
            L = [(-1.12, .02, -1.02, .34), (-.55, .62, -.5, 1.0), (.42, .72, .5, 1.12), (1.02, .36, 1.2, .78), (1.62, .70, 1.62, .72)]
            for (x0, y0, x1, y1), (x2, y2, x3, y3) in zip(L, L[1:]): m.poly([q(x0, y0, .14), q(x2, y2, .14), q(x3, y3, .14), q(x1, y1, .14)], "#2a1713", 0)
            B = [(-.95, 1.52, 1.98), (.25, 1.72, 2.12), (1.28, 1.60, 1.70)]
            for (x0, l0, h0), (x1, l1, h1) in zip(B, B[1:]): m.poly([q(x0, l0 * 1.0, .30), q(x1, l1, .22), q(x1, h1, .10), q(x0, h0, .16)], brow, .02)
            g = lambda x, z: h.g((x, lerp(P["mo"].y, P["MC"].y, x / P["MC"].x) - .12, z), sx); m.poly([g(0, 3.62), g(1.05, 3.50), g(1.05, 3.40), g(0, 3.34)], lip or "#a4584a", 0)

    def ear(h, kind):
        m = h.m; c = h.skin
        for sx in (1, -1):
            g = lambda x, y, z: h.g((x, y, z), sx)
            L = {"round": [(-.9, 7.2), (-1.4, 9.5), (-1.1, 12.0), (.6, 13.0), (2.2, 12.0), (2.0, 9.4), (.2, 7.0)],
                 "elf": [(-.9, 7.2), (-1.4, 9.5), (-1.2, 11.8), (1.2, 13.6), (7.5, 17.6), (3.4, 11.6), (1.6, 9.0), (.2, 7.0)],
                 "hood": [(-.9, 7.2), (-1.4, 9.5), (-1.2, 11.8), (1.0, 13.8), (6.6, 16.6), (3.2, 11.6), (1.6, 9.0), (.2, 7.0)],
                 "longelf": [(-.9, 7.2), (-1.4, 9.5), (-1.2, 11.8), (2.0, 13.8), (12.5, 18.0), (5.2, 11.6), (1.8, 9.0), (.2, 7.0)],
                 "reach": [(1.2, 7.0), (.7, 9.4), (1.0, 12.2), (2.6, 14.2), (13.8, 17.0), (7.4, 11.4), (4.4, 8.6), (2.6, 6.8)]}[kind]
            if kind == "round" and h.v: L = [(y, z - h.v.get("eardrop", 0)) for y, z in ((.7, 6.4), (.1, 8.6), (.2, 10.8), (.9, 12.6), (2.3, 13.4), (3.8, 12.8), (4.5, 11.1), (4.0, 9.2), (2.9, 7.3), (1.8, 6.1))]
            tip = kind != "round"
            E = h.earsize
            if E != 1: L = [(y * E + .4, 10 + (z - 10) * E) for y, z in L]
            out = lambda y: 8.6 + (E - 1) * 2.0 + max(0, y) * (1.55 if kind == 'hood' else .42 if tip else .28)
            if kind == "reach": out = lambda y: 8.4 + max(0, y - .7) * .72  # standing out to the side, clear of the hair
            O = [g(out(y) + .5, y, z) for y, z in L]; I = [g(7.0 + (max(0, y - 2) * (1.5 if kind == 'hood' else .42)), y, z) for y, z in L]
            if kind == "reach": I = [g(out(y) - 1.9 * (1 - max(0, y) / 14), y + .4, z) for y, z in L]
            mid = V((sum(y for y, _ in L[:4]) / 4 + .7, sum(z for _, z in L[:4]) / 4 - .2, 0))
            inner = [g(out(lerp(y, mid[0], .34)) + .1, lerp(y, mid[0], .34), lerp(z, mid[1], .34)) for y, z in L]
            if h.v:  # a raised rim round a shallow hollow
                q = 1 - .30 if kind == "round" else 1 - .36; cy, cz = sum(y for y, _ in L) / len(L) - (.3 if kind == "round" else 1.0), sum(z for _, z in L) / len(L); inner = [g(out(lerp(cy, y, q)) + .05, lerp(cy, y, q), lerp(cz, z, q)) for y, z in L]
            F = []; n = len(L)
            for i in range(n):
                j = (i + 1) % n
                F.append(([O[i], O[j], I[j], I[i]], c)); F.append(([O[i], O[j], inner[j], inner[i]], light(c, .04)))
            F.append((inner, mix(dark(c, .74 if not h.v else .90), "#a03a2a", .10))); F.append((I, dark(c, .8)))
            m.solid(F, .03)
            if h.v:  # and the hole's own shade, low and to the front
                y0, z0 = (1.7, 9.0 - h.v.get("eardrop", 0)) if kind == "round" else (3.0, 9.6); m.poly([g(out(y0 + y) + .16, y0 + y, z0 + z) for y, z in ((-.8, -.7), (-.9, .5), (.2, 2.0), (1.3, 1.9), (.9, .4), (.2, -1.2))], dark(c, .72), .01)

    # ───────── hair ─────────
    def cap(h, c, line=None, off=1.0, th=18, k=.05, low=-25, crown=0.0):
        """the scalp: a faceted shell over the skull down to the hairline `line(th)` (degrees up at that angle round)"""
        m = h.m.on("head"); line = line or hairline
        rows = 8; R = []
        for i in range(rows):
            r = []
            for j in range(th):
                t = -180 + 360 * j / th + (180 / th if i % 2 else 0)
                a = line(t); ph = lerp(a, 78, (i / (rows - 1)) ** .9)
                r.append(h.hit(t, ph, off * (1 if i else .35) + crown * max(0, i / (rows - 1) - .5) * 2)[0])
            R.append(r)
        m.loft(R, c, cap=(False, True), k=k)

    def path(h, th, phs, off, tail=(), cm=True):
        """points over the skull at angle round `th` (a number, or one for each) and heights `phs`, then on to `tail` (face centimetres)"""
        n = len(phs); T = th if isinstance(th, (list, tuple)) else [th] * n; O = off if isinstance(off, (list, tuple)) else [off] * n
        A = [h.hit(t, p, o) for t, p, o in zip(T, phs, O)]
        P, N = [a[0] for a in A], [a[1] for a in A]
        for q in tail:
            P.append(h.g(q)); d = V((q[0], q[1] - .5, 0)); N.append(d.normalized() if d.length > .1 else V((0, 1, 0)))
        return P, N

    def strand(h, th, phs, off, w, t, c, tail=(), skew=0.0, k=.05):
        P, N = h.path(th, phs, off, tail); n = len(P)
        W = w if isinstance(w, (list, tuple)) else [w * (1 - .0 * i) for i in range(n - 1)] + [w * .12]
        T = t if isinstance(t, (list, tuple)) else [t * .5] + [t] * (n - 2) + [t * .15]
        h.m.on("head").lock(P, N, [x * h.k for x in W], [x * h.k for x in T], h.m.tint(c, k * 1.6), skew=skew, k=k * .5)

    def beard(h, c, length=9, width=6.6, tip=.25, fwd=2.0, stache=True, rows=4, flat=False, cheek=9.0, k=.05, style="wedge", droop=3.2, full=1.0):
        """one solid mass grown off the jaw, sideburn to sideburn, drawn down and forward to a point (or cut square: `flat`).
        style: "wedge" (big smooth planes), "tufts" (curly, thrown about), "tiers" (broad locks in layers)"""
        m = h.m.on("head"); n = 9; ex = max(0, h.P["J2"][0] - 6.8); r = m.rng
        T = [(8.2 + ex, -1.6, cheek + 1.6), (7.7 + ex, -4.6, cheek - 2.2), (5.6, -7.9, cheek - 3.3), (3.1, -9.9, 5.4), (0, -10.6, 4.5)]
        U = [(6.4, .8, 4.2), (5.0, -2.6, 1.6), (3.6, -4.4, .6), (2.0, -5.6, 0), (0, -6.0, -.2)]
        half = lambda L: [V(p) for p in L] + [V((-p[0], p[1], p[2])) for p in reversed(L[:-1])]
        T, U = half(T), half(U)
        def S(u, s, out=0.0):
            """the front of the mass: u -1..1 across, s 0 (at the jaw) to 1 (the tip)"""
            a = abs(u); w = (8.5 + ex) * max(0, 1 - s) ** 1.4 + width * full * lerp(1.12, tip, s ** 1.35) * (1 - max(0, 1 - s) ** 1.4)
            z0 = lerp(2.2, 5.2, a ** 1.5); z1 = -length + (a ** 1.3 * length * .40 if not flat else a * 1.4)
            y = lerp(-11.6, -11.2 - fwd - max(0, length - 8) * .16, s ** .8) - 1.1 * math.sin(math.pi * min(1, s * 1.1)) + a ** 1.7 * lerp(10.0, 4.4, s ** .5)
            return V((u * (w + out), y - out * (1 - a * .6), lerp(z0, z1, s)))
        us = [math.sin(math.pi / 2 * (2 * j / (n - 1) - 1)) * -1 for j in range(n)]
        F0 = [T] + [[S(u, i / rows, (.45 if (i + j) % 2 else -.15)) for j, u in enumerate(us)] for i in range(rows + 1)]
        B0 = [U] + [[V((p.x * .72, p.y + lerp(4.2, 2.0, i / rows), p.z + .5)) for p in F0[i + 1]] for i in range(1, rows + 1)]
        F = []; G = h.g
        for i in range(len(F0) - 1):
            for j in range(n - 1):
                a, b, d, e = F0[i][j], F0[i][j + 1], F0[i + 1][j + 1], F0[i + 1][j]; mid = abs(us[j] + us[j + 1]) / 2
                q = m.tint(dark(c, 1.06 - .16 * mid - .16 * max(0, i / rows - .5)), k); q2 = m.shade(q, .12)
                F += [([G(a), G(b), G(e)], q), ([G(b), G(d), G(e)], q2)] if (i + j) % 2 else [([G(a), G(b), G(d)], q), ([G(a), G(d), G(e)], q2)]
        un = dark(c, .55)
        for i in range(len(B0) - 1):
            for j in range(n - 1): F.append(([G(B0[i][j]), G(B0[i][j + 1]), G(B0[i + 1][j + 1]), G(B0[i + 1][j])], un))
        for j in range(n - 1): F.append(([G(T[j]), G(T[j + 1]), G(U[j + 1]), G(U[j])], un)); F.append(([G(F0[-1][j]), G(F0[-1][j + 1]), G(B0[-1][j + 1]), G(B0[-1][j])], un))
        m.solid(F, .0)
        if style != "wedge":
            R = {"tufts": ((.02, 7, 5.2), (.26, 6, 5.6), (.50, 5, 5.4), (.74, 3, 5.0)), "tiers": ((.44, 4, 6.6), (.74, 3, 6.0))}[style]
            for q, (s0, N, ln) in enumerate(reversed(R)):
                for j in range(N):
                    u = lerp(-.92, .92, (j + (.5 if False else 0)) / (N - 1)) + r.uniform(-.08, .08) * (style == 'tufts'); s1 = min(.99, s0 + ln / (length + 4)); w = (2.1 if style == "tufts" else 2.3) * width * full / N * (1.15 if N > 3 else .8)
                    bend = r.uniform(-1.6, 1.6) if style == "tufts" else 0; o = 1.0 if style == "tufts" else .7
                    P3 = [S(u, max(0, s0 - .04), -.2), S(u, lerp(s0, s1, .5), o) + V((bend * .5, 0, 0)), S(u * .95, s1, o * (1.3 if style == "tufts" else .4)) + V((bend, -.6 if style == "tufts" else 0, 0))]
                    m.lock([G(p) for p in P3], V((u * .7, -1, .1)), [w * .8 * h.k, w * 1.1 * h.k, w * (.16 if style == "tufts" else .52) * h.k], [.6 * h.k, (1.9 if style == "tufts" else 1.0) * h.k, .25 * h.k], m.tint(dark(c, 1.08 - .06 * abs(u)), .10), k=.03)
        if stache: h.stache(c, droop, 2.9 if style != "tiers" else 3.6)

    def close_beard(h, c, off=1.05):
        """a short full beard lying on the jaw from ear to ear, open round the lower lip"""
        m = h.m.on("head"); n = 21; T = [(0, -43), (10, -43), (17, -40), (24, -36), (34, -32), (48, -23), (62, -10), (76, 8)]; B = [(0, -62), (30, -64), (55, -62), (76, -30)]
        def at(L, t):
            for (a, p), (b, q) in zip(L, L[1:]):
                if t <= b: return lerp(p, q, (t - a) / (b - a))
            return L[-1][1]
        ths = [lerp(-76, 76, j / (n - 1)) for j in range(n)]; G = [[h.hit(t, lerp(at(T, abs(t)), at(B, abs(t)), u), off * (.45 if u == 0 else .3 if u == 1 else 1) + (.22 if (i + j) % 2 else 0))[0] for j, t in enumerate(ths)] for i, u in enumerate((0, .22, .5, .75, 1))]
        m.sheet(G, .5 * h.k, lambda i, j: h.m.tint(dark(c, 1.06 if (i + j) % 2 else .92), .05), away=lambda p: p - h.g((0, .5, 13)), k=.04)

    def stache(h, c, droop=3.2, w=2.9, reach=6.2):
        """two broad wedges from under the nose, over the mouth and down"""
        m = h.m.on("head")
        dz = h.P["nb"][2] - 7.0 if h.v else 0
        for sx in (1, -1):
            P3 = [h.g((q[0], q[1], q[2] + dz), sx) for q in ((-.1, -11.3 if reach > 5 else -10.6, 6.7), (2.6 * min(1, reach / 6), -11.2 if reach > 5 else -10.7, 6.0 - (reach < 5) * .2), (4.8 * min(1, reach / 6), -9.8 if reach > 5 else -9.9, 5.4 - droop * .5), (reach, -8.8 if reach > 5 else -9.3, 5.0 - droop))]
            m.lock(P3, V((sx * .3, -1, .25)), [w * .75 * h.k, w * h.k, w * .85 * h.k, .25 * h.k], [1.0 * h.k, 1.5 * h.k, 1.1 * h.k, .1 * h.k], m.tint(light(c, .06), .05), k=.03)

def hairline(t):
    a = abs(t)
    pts = [(0, 38), (28, 36), (45, 22), (58, 14), (72, -8), (88, -8), (105, -14), (130, -34), (180, -38)]
    for (a0, p0), (a1, p1) in zip(pts, pts[1:]):
        if a <= a1: return lerp(p0, p1, (a - a0) / (a1 - a0))
    return -38
