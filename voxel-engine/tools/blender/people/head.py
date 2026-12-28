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
SHADE = {"EI ET EB": .82, "ET EO EB": .82, "EI BI ET": .8, "BI BM ET": .8, "BM BO ET": .82, "ET BO EO": .85, "na BI EI": .85, "nb nt NW": .86, "lb MC C2": .95}

MORPH = {
    "man": {},
    "woman": dict(C1=(-.9, .3, .3), C2=(-.8, .3, 0), c1=(0, .2, .3), c2=(0, .4, 0), J1=(-.9, 0, .6), J2=(-.9, -.4, .9), CL=(-.1, .1, .2), CB=(.1, 0, .3), nt=(0, 1.0, .4), nm=(0, .7, 0), NW=(-.4, .1, .2),
                  NS=(-.2, .2, 0), BI=(0, .8, .7), BM=(0, .7, .8), BO=(-.1, .3, .8), gl=(0, .8, .4), na=(0, .2, .2), ET=(0, -.2, .7), EB=(0, 0, -.35), f1=(0, -.1, .2), T1=(-.4, 0, 0), B3=(-.6, 0, 0), b4=(0, -.8, 0), MC=(-.4, .1, 0)),
    "gaunt": dict(CL=(-.7, .5, 0), CB=(.2, -.2, .2), C1=(-.7, -.2, -.3), C2=(-.6, 0, 0), c1=(0, -.4, -.4), J1=(-.7, 0, .2), J2=(-.5, 0, .3), nt=(0, -.4, -.4), nm=(0, -.5, 0), T1=(-.4, 0, 0), S1=(-.4, 0, 0)),
    "youth": dict(C1=(-.7, .1, .1), J1=(-.7, 0, .3), J2=(-.5, 0, .4), BM=(0, .3, .3), BI=(0, .3, .3), gl=(0, .3, 0), ET=(0, -.1, .3), nt=(0, .4, .2)),
    "heavy": dict(C1=(.6, -.2, -.1), C2=(.6, -.2, 0), J1=(.8, -.1, 0), J2=(.8, 0, -.4), CB=(.4, -.2, 0), CL=(.7, -.2, 0), BI=(0, -.3, -.1), BM=(.1, -.4, -.1), nt=(0, -.6, -.2), NW=(.5, 0, 0)),
}


class Head:
    """a head on the neck joint of `fig`. `size`: how tall it is (m); morphs {name: amount}"""
    def __init__(h, fig, size=0.258, morph=None, skin="#d9986d", width=1.0, drop=0.012, fwd=0.012, iris="#3b5a6a", brow="#3a2418", eye=1.0, stern=1.0, lash=False, lip=None, ear="round", rosy="#c0523a", nose=None, browk=1.0):
        m = h.m = fig.m; h.fig = fig; h.k = size / 25.0; h.skin = skin
        z0 = fig.s.neck + drop; h.o = V((0, -fwd, z0)); h.w = width
        P = {n: V(p) for n, p in P0.items()}
        for name, amt in (morph or {"man": 1}).items():
            for n, d in MORPH[name].items(): P[n] += V(d) * amt
        h.P = P; m.on("head")
        F = []
        for f in FACES:
            ns = f.split(); c = mix(skin, rosy, ROSY.get(f, 0)); 
            if nose and "nt" in ns: c = nose
            c = dark(c, SHADE.get(f, 1))
            for sx in (1, -1): F.append(([h.g(P[n], sx) for n in ns], m.tint(c, .025)))
        F = orient(F)
        for pts, c in F: m.poly(pts, c, raw=True)
        vs, fs = [], []
        for pts, _ in F: fs.append(list(range(len(vs), len(vs) + len(pts)))); vs += pts
        h.bvh = BVHTree.FromPolygons(vs, fs)
        h.eyes(iris, brow, eye, stern, lash, lip, browk)
        if ear: h.ear(ear)
        # neck
        s = fig.s; r = fig.neckr
        m.on("head")
        m.loft([[V((math.sin(a) * r * 1.0, .012 - math.cos(a) * r, z)) for a in (2 * math.pi * j / 8 for j in range(8))] for z, r in ((s.neck - .05, r * 1.15), (s.neck + .0, r), (z0 + 6 * h.k, r * .92))], dark(skin, .9), k=.03)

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
            c = (a + b) / 2 + v * .05 * h.k; W = 1.75 * h.k * (1 + .12 * (e - 1)); H = .56 * h.k * e
            f = max((q - c).dot(n) for q in (a, b, top, bot)) + .06 * h.k
            q = lambda x, y, d=0: c + u * x * W + v * y * H + n * (f + d * h.k)
            inn, outr = (-1, 1)
            drop = .55 * stern
            white = [q(-1, -.25), q(-.35, -.95), q(.55, -.85), q(1, .15), q(.5, 1.0 - .2 * drop), q(-.45, 1.0 - .9 * drop)]
            m.poly(white, "#dcd2c6", .01)
            ir = .86 * H if e < 1.4 else .92 * H
            ic = c + u * (.02 * W) + v * (.02 - .16 * drop) * H + n * (f + .05 * h.k)
            top_y = (1.0 - .55 * drop) * H
            disc = [ic + u * math.cos(t) * ir + v * min(math.sin(t) * ir, top_y) for t in (math.pi * i / 4 + .39 for i in range(8))]
            m.poly(disc, iris, .02)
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
                bi = bi + V((-.35 * sx, -.1, -.25 * stern + .3)) * h.k; bm = bm + V((0, -.1, .35)) * h.k; bo = bo + V((.1 * sx, -.1, .15)) * h.k
                t = [.95 * browk, 1.0 * browk, .3]; d = [.5, .55, .3]; R = []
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

    def ear(h, kind):
        m = h.m; c = h.skin
        for sx in (1, -1):
            g = lambda x, y, z: h.g((x, y, z), sx)
            L = {"round": [(-.9, 7.2), (-1.4, 9.5), (-1.1, 12.0), (.6, 13.0), (2.2, 12.0), (2.0, 9.4), (.2, 7.0)],
                 "elf": [(-.9, 7.2), (-1.4, 9.5), (-1.2, 11.8), (1.2, 13.6), (7.5, 17.6), (3.4, 11.6), (1.6, 9.0), (.2, 7.0)],
                 "hood": [(-.9, 7.2), (-1.4, 9.5), (-1.2, 11.8), (1.0, 13.8), (6.6, 16.6), (3.2, 11.6), (1.6, 9.0), (.2, 7.0)],
                 "longelf": [(-.9, 7.2), (-1.4, 9.5), (-1.2, 11.8), (2.0, 13.8), (12.5, 18.0), (5.2, 11.6), (1.8, 9.0), (.2, 7.0)]}[kind]
            tip = kind != "round"
            out = lambda y: 8.6 + max(0, y) * (1.55 if kind == 'hood' else .42 if tip else .28)
            O = [g(out(y) + .5, y, z) for y, z in L]; I = [g(7.0 + (max(0, y - 2) * (1.5 if kind == 'hood' else .42)), y, z) for y, z in L]
            mid = V((sum(y for y, _ in L[:4]) / 4 + .7, sum(z for _, z in L[:4]) / 4 - .2, 0))
            inner = [g(out(lerp(y, mid[0], .34)) + .1, lerp(y, mid[0], .34), lerp(z, mid[1], .34)) for y, z in L]
            F = []; n = len(L)
            for i in range(n):
                j = (i + 1) % n
                F.append(([O[i], O[j], I[j], I[i]], c)); F.append(([O[i], O[j], inner[j], inner[i]], light(c, .06)))
            F.append((inner, mix(dark(c, .72), "#a03a2a", .25))); F.append((I, dark(c, .8)))
            m.solid(F, .03)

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

    def beard(h, c, length=9, width=6.6, tip=.25, fwd=2.0, stache=True, rows=4, fork=False, flat=False, cheek=9.0, k=.06, locks=True, droop=3.2):
        """grown off the jaw: from the sideburns round the chin, drawn down and forward to a point (or cut square)"""
        m = h.m.on("head"); P = h.P
        # the jaw line it hangs from, sideburn to chin (x, y, z), and the edge on the cheek above it
        top = [(7.9, -1.4, cheek + 1.0), (7.2, -4.4, cheek - 2.6), (5.4, -7.5, cheek - 3.6), (3.1, -9.5, 5.2), (0, -10.3, 4.3)]
        mid = [(8.0, -.7, 4.6), (7.0, -4.6, 2.6), (5.6, -8.0, 1.6), (3.0, -10.6, 1.2), (0, -11.8, 1.2)]
        und = [(6.4, .4, 3.6), (5.0, -2.6, 1.6), (3.6, -4.4, .6), (2.0, -5.6, 0), (0, -6.0, -.2)]
        ex = V((max(0, P["J2"][0] - 6.8), 0, 0))
        full = lambda L: [V(p) + (ex if p[0] > 4 else V((0, 0, 0))) for p in L] + [V((-p[0], p[1], p[2])) - (ex if p[0] > 4 else V((0, 0, 0))) for p in reversed(L[:-1])]
        T, M, U = full(top), full(mid), full(und); n = len(T)
        front = [T, M]
        for i in range(1, rows + 1):
            s = i / rows; ww = lerp(1.0, tip, s ** 1.3); r = []
            for j, p in enumerate(M):
                sx = p[0] / 8.0
                z = lerp(p[2], -length, s) if not flat else lerp(p[2], -length + abs(sx) * 2.5, s)
                z += (abs(sx) * length * .42 * (1 - s * .2) if not flat else 0) * s
                y = lerp(p[1], -9.8 - fwd - max(0, length - 8) * .30 * s, min(1, s * 1.25)) + (1.2 if (j + i) % 2 else -.2) + max(0, s - .6) * 2.0
                x = sx * width * 1.12 * ww + ((.35 if j % 2 else -.35) * (1 - s))
                if fork: x += math.copysign(1.6 * s, sx) if abs(sx) > .05 else 0; z += (3.0 * s if abs(sx) < .05 else 0)
                r.append(V((x, y, z + (.8 if j % 2 else 0) * s)))
            front.append(r)
        back = [[V((p[0] * .8, p[1] + (3.4 * (1 - i / (rows + 1)) + .9), p[2] + .2)) for p in r] for i, r in enumerate(front[2:])]
        F = []; G = lambda p: h.g(p)
        cols = lambda i, j: m.tint(dark(c, 1.0 - .13 * (i / rows) - (.09 if (i + j) % 2 else 0)), k)
        for i in range(len(front) - 1):
            for j in range(n - 1):
                a, b, cc, d = front[i][j], front[i][j + 1], front[i + 1][j + 1], front[i + 1][j]
                q = cols(i, j)
                F += [([G(a), G(b), G(d)], q), ([G(b), G(cc), G(d)], light(q, .04))] if (i + j) % 2 else [([G(a), G(b), G(cc)], q), ([G(a), G(cc), G(d)], light(q, .04))]
        B = [U] + back; un = dark(c, .58)
        for i in range(len(B) - 1):
            for j in range(n - 1): F.append(([G(B[i][j]), G(B[i][j + 1]), G(B[i + 1][j + 1]), G(B[i + 1][j])], un))
        for j in range(n - 1):
            F.append(([G(T[j]), G(T[j + 1]), G(U[j + 1]), G(U[j])], un)); F.append(([G(front[-1][j]), G(front[-1][j + 1]), G(back[-1][j + 1]), G(back[-1][j])], un))
        m.solid(F, .0)
        if locks and length > 5:  # wedges laid over it
            for x, l, w in ((-3.6, .62, 3.0), (3.4, .66, 3.0), (-1.5, .9, 2.9), (1.8, .86, 2.8), (.1, 1.12, 2.6)):
                f = width / 6.6
                dp = max(0, length - 8) * .30; P3 = [h.g(q) for q in ((x * f, -11.4 + abs(x) * .22, 2.0), (x * 1.05 * f, -12.6 - fwd * .7 - dp * .5, -length * .36 * l), (x * .78 * f * (1 if not fork else 1.5), -12.0 - fwd - dp, -length * l * 1.06))]
                m.lock(P3, V((x * .06, -1, 0)), [w * .9 * h.k, w * 1.15 * f * h.k, .3 * h.k], [.5 * h.k, 1.3 * h.k, .1 * h.k], m.tint(light(c, .04), k), k=.02)
        if stache: h.stache(c, droop)

    def stache(h, c, droop=3.2, w=2.0, reach=5.4):
        m = h.m.on("head")
        for sx in (1, -1):
            P3 = [h.g(q, sx) for q in ((.0, -10.9, 6.9), (2.4, -10.6, 6.3), (4.4, -9.0, 6.0 - droop * .5), (reach, -8.2, 5.8 - droop))]
            m.lock(P3, V((sx * .3, -1, .2)), [w * .7 * h.k, w * h.k, w * .8 * h.k, .2 * h.k], [.9 * h.k, 1.2 * h.k, .8 * h.k, .1 * h.k], m.tint(light(c, .07), .04), k=.02)


def hairline(t):
    a = abs(t)
    pts = [(0, 38), (28, 36), (45, 22), (58, 14), (72, -8), (88, -8), (105, -14), (130, -34), (180, -38)]
    for (a0, p0), (a1, p1) in zip(pts, pts[1:]):
        if a <= a1: return lerp(p0, p1, (a - a0) / (a1 - a0))
    return -38
