"""
The mesh kit for The Realm's people: flat-coloured polygons gathered part by part (hips, chest, head, limbs), turned into
one Blender object a part. Crisp facets, no textures, no subdivision; every colour is scattered a little from face to face.

Blender units are metres, Z up, a person faces -Y and their right hand is at -X. Everything is modelled at rest (limbs
hanging straight down) on the game's own skeleton (farm/character.ts), then posed for a picture by `Figure.build`.
"""
import math, random
import bpy  # (brings mathutils with it)
from mathutils import Vector as V, Matrix
from mathutils.bvhtree import BVHTree

PARTS = ["hips", "chest", "head", "uarmR", "farmR", "uarmL", "farmL", "thighR", "shinR", "thighL", "shinL"]
PARENT = {"hips": None, "chest": "hips", "head": "chest", "uarmR": "chest", "farmR": "uarmR", "uarmL": "chest", "farmL": "uarmL",
          "thighR": "hips", "shinR": "thighR", "thighL": "hips", "shinL": "thighL"}


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)) if isinstance(h, str) else tuple(h)


def mix(a, b, t):
    a, b = hexrgb(a), hexrgb(b)
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def dark(c, k=0.75):
    return tuple(v * k for v in hexrgb(c))


def light(c, k=0.2):
    return mix(c, (1, 0.98, 0.94), k)


def fleck(i, j):
    """true for about two faces in five, scattered: where the second shade goes"""
    return math.sin(i * 12.9898 + j * 78.233) * 43758.5453 % 1 < .36


def crease(i, j, s=0):
    """-1 to 1, scattered but always the same: how far a corner of crumpled cloth lies in or out"""
    return (math.sin(i * 37.719 + j * 91.173 + s * 17.31) * 24634.6345 % 1) * 2 - 1


def split(a, b, s, t, odd):
    """which way a four-cornered patch is cut in two, when the row over it is turned by `s` steps and the one under it by `t`: (first, second) as corner numbers"""
    first = s > t if abs(s - t) > .01 else odd
    return ((0, 1, 2), (0, 2, 3)) if first else ((0, 1, 3), (1, 2, 3))


def folds(rows):
    """how the patches of a limb fold about its lines. A limb is drawn along lines that run its whole length, every second one a ridge (bone or the crest of
    a muscle). rows: for each band a letter for each ridge: A, the planes on both sides open downward from the ridge; V, they close onto it"""
    def cut(i, j):
        w = rows[min(i, len(rows) - 1)]; up = w[(j + 1) // 2 % len(w)] == "A"; return up if j % 2 == 0 else not up
    return cut


def lerp(a, b, t):
    return a + (b - a) * t


def spow(v, e):
    return math.copysign(abs(v) ** e, v)


class Skel:
    """where the joints are"""
    def __init__(s, waist=1.0, neck=1.47, sh=0.19, shz=1.40, ua=0.29, fa=0.285, hip=0.09, hipz=0.90, th=0.42, ankle=0.08):
        s.waist, s.neck, s.sh, s.shz, s.ua, s.fa, s.hip, s.hipz, s.th, s.ankle = waist, neck, sh, shz, ua, fa, hip, hipz, th, ankle
        s.knee = hipz - th

    def pivots(s):
        P = {"hips": V((0, 0, s.waist)), "chest": V((0, 0, s.waist)), "head": V((0, 0, s.neck))}
        for k, sx in (("R", -1), ("L", 1)):
            P["uarm" + k] = V((sx * s.sh, 0, s.shz)); P["farm" + k] = V((sx * s.sh, 0, s.shz - s.ua))
            P["thigh" + k] = V((sx * s.hip, 0, s.hipz)); P["shin" + k] = V((sx * s.hip, 0, s.knee))
        return P


class Surf:
    """a body of rounded rings: rows of (z, half width, front depth, back depth[, centre y]). Angle 0 is the front, + toward the left hand (+X)"""
    def __init__(s, rows, e=0.86, hug=1.0):
        s.rows = sorted([tuple(r) + ((0,) if len(r) == 4 else ()) for r in rows]); s.e = e; s.hug = hug  # how closely what is laid on it lies

    def at(s, z):
        R = s.rows
        if z <= R[0][0]: return R[0][1:]
        for a, b in zip(R, R[1:]):
            if z <= b[0]:
                t = (z - a[0]) / (b[0] - a[0])
                return tuple(lerp(p, q, t) for p, q in zip(a[1:], b[1:]))
        return R[-1][1:]

    def p(s, deg, z, off=0.0):
        rx, rf, rb, cy = s.at(z); off *= s.hug
        a = math.radians(deg); sn, cs = math.sin(a), math.cos(a)
        d = rf if cs > 0 else rb
        return V((spow(sn, s.e) * (rx + off), cy - spow(cs, s.e) * (d + off), z))

    def n(s, deg, z):
        rx, rf, rb, _ = s.at(z)
        a = math.radians(deg); sn, cs = math.sin(a), math.cos(a)
        return V((sn / rx, -cs / (rf if cs > 0 else rb), 0)).normalized()


class Mesh:
    def __init__(m, seed=1):
        m.calm = set()
        m.faces = []  # (part, [points], rgb)
        m.part = "chest"; m.rng = random.Random(seed); m.xf = None; m.grain = 0.055; m.facet = 1.0; m.fixed = False  # fixed: the same facets whatever the size

    def on(m, part, xf=None):
        m.part, m.xf = part, xf
        return m

    def tint(m, c, k=None):
        k = m.grain if k is None else k
        d = m.rng.uniform(-k, k); w = m.rng.uniform(-k, k) * 0.25
        c = hexrgb(c)
        return tuple(max(0, min(1, v * (1 + d + q))) for v, q in zip(c, (w, 0, -w)))

    def shade(m, c, k=.11):
        """the neighbouring facet of the same cloth: a touch lighter or darker"""
        q = 1 + m.rng.uniform(-k, k) * m.facet; return tuple(min(1, v * q) for v in c)

    def poly(m, pts, c, k=None, raw=False):
        pts = [V(p) for p in pts]
        if m.xf is not None: pts = [m.xf @ p for p in pts]
        q = [p for i, p in enumerate(pts) if m.fixed or (p - pts[i - 1]).length > 1e-5]
        if len(q) < 3: return
        m.faces.append((m.part, q, hexrgb(c) if raw else m.tint(c, k)))
        if not m.facet: m.calm.add(len(m.faces) - 1)  # the big planes of a bare body

    def solid(m, faces, k=None):
        """faces [(points, colour)] of one closed solid: turned so that they all face outward"""
        F = [([V(p) for p in pts], c) for pts, c in faces]
        F = orient(F)
        for pts, c in F: m.poly(pts, c, k)

    def loft(m, rings, col, cap=(True, True), k=None, tri=True, turn=None, cut=None):
        """skin a stack of rings (each a list of points, all the same count). `col`: a colour, or f(row, column). `turn`: by ring, how many steps it is
        turned round; rows turned by half a step in turn give the big leaning triangles of cut stone in place of a grid. `cut(row, column)`: which way each patch folds, where that is chosen (see `folds`)"""
        f = col if callable(col) else (lambda i, j: col)
        n = len(rings[0]); F = []
        for i in range(len(rings) - 1):
            for j in range(n):
                a, b, c, d = rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j]
                cc = m.tint(f(i, j), k); c2 = m.shade(cc)
                if tri and (m.fixed or (V(a) + V(c) - V(b) - V(d)).length > 1e-4):
                    t1, t2 = split(a, b, *((turn[i], turn[i + 1]) if turn else (0, 0)), cut(i, j) if cut else (i + j) % 2); q = (a, b, c, d); F += [([q[x] for x in t1], cc), ([q[x] for x in t2], c2)]
                else: F.append(([a, b, c, d], cc))
        if cap[0]: F.append((list(reversed(rings[0])), m.tint(f(0, 0), k)))
        if cap[1]: F.append((list(rings[-1]), m.tint(f(len(rings) - 2, 0), k)))
        F = orient(F)
        for pts, c in F: m.poly(pts, c, raw=True)

    def weld(m, rings, bones, col, cap=(False, True), k=None, turn=None, cut=None):
        """one skin over a joint: a loft whose corners follow different parts. bones: for each ring a part, or one for each corner; a pair of parts is halfway between the two"""
        B = {}; key = lambda p: (round(p[0], 5), round(p[1], 5), round(p[2], 5))
        for r, b in zip(rings, bones):
            for j, p in enumerate(r): B[key(p)] = b[j] if isinstance(b, list) else b
        i0 = len(m.faces); m.loft(rings, col, cap=cap, k=k, turn=turn, cut=cut)
        for i in range(i0, len(m.faces)):
            _, pts, c = m.faces[i]; b = [B[key(p)] for p in pts]; m.faces[i] = (b[0] if all(x == b[0] for x in b) and isinstance(b[0], str) else tuple(b), pts, c)

    def sheet(m, grid, t, col, inner=None, k=None, away=None, turn=None):
        """a cloth or a plate: rows of points, given thickness `t` toward the inside (away from `away(p)`, a direction)"""
        f = col if callable(col) else (lambda i, j: col)
        R, C = len(grid), len(grid[0])
        G = [[V(p) for p in r] for r in grid]
        N = [[V((0, 0, 0)) for _ in range(C)] for _ in range(R)]
        for i in range(R - 1):
            for j in range(C - 1):
                nn = (G[i + 1][j + 1] - G[i][j]).cross(G[i + 1][j] - G[i][j + 1])
                for a, b in ((i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)): N[a][b] += nn
        mid = sum((p for r in G for p in r), V((0, 0, 0))) / (R * C)
        ref = away or (lambda p: V((p.x, p.y - 0.0, 0)))
        s = sum(N[i][j].normalized().dot(ref(G[i][j])) for i in range(R) for j in range(C))
        sg = 1 if s >= 0 else -1
        I = [[G[i][j] - N[i][j].normalized() * (sg * t) for j in range(C)] for i in range(R)]
        F = []
        for i in range(R - 1):
            for j in range(C - 1):
                q = [G[i][j], G[i][j + 1], G[i + 1][j + 1], G[i + 1][j]]
                c = m.tint(f(i, j), k); c2 = m.shade(c)
                tr = split(0, 0, *((turn[i], turn[i + 1]) if turn else (0, 0)), (i + j) % 2)
                F += [([q[a] for a in tr[0]], c), ([q[a] for a in tr[1]], c2)]
                ci = m.tint(inner or dark(f(i, j), 0.62), k)
                F.append(([I[i][j], I[i][j + 1], I[i + 1][j + 1], I[i + 1][j]], ci))
        rim = [(0, j) for j in range(C)] + [(i, C - 1) for i in range(1, R)] + [(R - 1, j) for j in range(C - 2, -1, -1)] + [(i, 0) for i in range(R - 2, 0, -1)]
        for (a, b), (c2, d) in zip(rim, rim[1:] + rim[:1]):
            F.append(([G[a][b], G[c2][d], I[c2][d], I[a][b]], light(f(min(a, R - 2), min(b, C - 2)), 0.08)))
        F = orient(F)
        for pts, c in F: m.poly(pts, c, raw=True)

    def box(m, size, at, c, taper=(1, 1), rot=None, k=None):
        """a block centred on `at`; the top (+Z) is scaled by `taper`"""
        sx, sy, sz = (v / 2 for v in size); at = V(at)
        r = rot or Matrix.Identity(3)
        q = lambda x, y, z: at + r @ V((x, y, z))
        b = [q(-sx, -sy, -sz), q(sx, -sy, -sz), q(sx, sy, -sz), q(-sx, sy, -sz)]
        t = [q(x * taper[0], y * taper[1], sz) for x, y in ((-sx, -sy), (sx, -sy), (sx, sy), (-sx, sy))]
        m.loft([b, t], c, k=k)

    def rod(m, a, b, r0, r1, c, n=6, k=None, spin=0.0, flat=1.0, up=None):
        """a straight tapered stick from a to b"""
        m.tube([a, b], [r0, r1], c, n, k, spin, flat, up)

    def tube(m, pts, rs, c, n=6, k=None, spin=0.0, flat=1.0, up=None, cap=(True, True)):
        """a bent tube through points, radius by point (0: a tip). `flat` squashes it along `up`"""
        pts = [V(p) for p in pts]; rings = []; u = V(up) if up else None
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if u is None: u = V((0, 0, 1)) if abs(d.z) < 0.9 else V((0, -1, 0))
            w = d.cross(u).normalized(); uu = w.cross(d).normalized(); 
            if not up: u = uu
            r = rs[i]
            rings.append([p + w * (math.cos(spin + 2 * math.pi * j / n) * r) + uu * (math.sin(spin + 2 * math.pi * j / n) * r * flat) for j in range(n)])
        m.loft(rings, c, cap=(cap[0] and rs[0] > 0, cap[1] and rs[-1] > 0), k=k)

    def lock(m, pts, nor, w, t, c, under=None, skew=0.0, k=None):
        """a lock of hair (or a tuft of fur): a flat diamond section along `pts`, `nor` the way out, w and t by point"""
        pts = [V(p) for p in pts]; n = len(pts); rings = []
        nn = nor if isinstance(nor, (list, tuple)) and isinstance(nor[0], (V, tuple, list)) else [nor] * n
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            o = V(nn[i]); o = (o - d * o.dot(d)).normalized(); s = d.cross(o)
            rings.append([p - s * w[i] / 2, p + s * (w[i] * skew) + o * t[i], p + s * w[i] / 2, p - o * (t[i] * 0.45)])
        un = under or dark(c, 0.68)
        c2 = dark(c, 0.86)
        m.loft(rings, lambda i, j: (c, c2, un, un)[j], cap=(True, True), k=k, tri=False)

    def gem(m, at, r, c, axis=(0, -1, 0), h=None, n=6, k=None):
        """a faceted stud: a low dome standing out along `axis`"""
        h = h or r * 0.6; ax = V(axis).normalized(); at = V(at)
        u = V((0, 0, 1)) if abs(ax.z) < 0.9 else V((1, 0, 0)); w = ax.cross(u).normalized(); u = w.cross(ax)
        ring = lambda q, z: [at + ax * z + (w * math.cos(2 * math.pi * j / n + 0.3) + u * math.sin(2 * math.pi * j / n + 0.3)) * q for j in range(n)]
        m.loft([ring(r, -h * 0.4), ring(r, h * 0.35), ring(r * 0.45, h)], c, k=k)


def orient(F):
    """make the faces of one solid (or an open tube) agree, facing out of its own middle"""
    # neighbours by shared edge, flood, then the signed volume says whether the whole is inside out
    key = lambda p: (round(p[0], 5), round(p[1], 5), round(p[2], 5))
    K = [[key(p) for p in pts] for pts, _ in F]
    E = {}
    for i, q in enumerate(K):
        for a, b in zip(q, q[1:] + q[:1]):
            if a != b: E.setdefault(frozenset((a, b)), []).append(i)
    flip = [None] * len(F); comp = []
    for s in range(len(F)):
        if flip[s] is not None: continue
        flip[s] = False; st = [s]; grp = [s]
        while st:
            i = st.pop(); q = K[i]
            di = {(a, b) for a, b in zip(q, q[1:] + q[:1])}
            for a, b in list(di):
                if a == b: continue
                for j in E[frozenset((a, b))]:
                    if j == i or flip[j] is not None: continue
                    qj = K[j]; dj = {(x, y) for x, y in zip(qj, qj[1:] + qj[:1])}
                    same = (a, b) in dj
                    flip[j] = flip[i] ^ same; st.append(j); grp.append(j)
        comp.append(grp)
    out = list(F)
    for grp in comp:
        mid = sum((V(p) for i in grp for p in F[i][0]), V((0, 0, 0))) / max(1, sum(len(F[i][0]) for i in grp))
        vol = 0
        for i in grp:
            p = [V(x) - mid for x in F[i][0]]
            if flip[i]: p.reverse()
            for a in range(1, len(p) - 1): vol += p[0].dot(p[a].cross(p[a + 1]))
        for i in grp:
            if flip[i] ^ (vol < 0): out[i] = (list(reversed(F[i][0])), F[i][1])
    return out


def placed(M, part, pts):
    """the corners of a face where the parts' matrices put them (see Mesh.weld)"""
    if isinstance(part, str): return [M[part] @ p for p in pts]
    return [M[b] @ p if isinstance(b, str) else (M[b[0]] @ p).lerp(M[b[1]] @ p, .5) for b, p in zip(part, pts)]
