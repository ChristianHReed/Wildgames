"""
A person: the body, the clothes and the gear, each a small call. Everything lies on two measured surfaces: `body` (the
torso and hips, dressed) and `mantle` (the shoulders with the arms, for capes and fur), so straps, belts and plates sit
on what is under them instead of floating or cutting in.
"""
import math
from kit import *
from head import Head, hairline

LEATHER, DLEATHER, BRASS, STEEL, DSTEEL, CREAM, FUR = "#7a4a2a", "#4a2e1e", "#c49a45", "#8d98a1", "#5b6670", "#dccaa2", "#cdb48a"

TORSO = {  # (z, half width, front, back, centre y): lean and long, broad only at the chest
    "man": [(.80, .116, .080, .087, .005), (.90, .124, .083, .096, .005), (.98, .104, .074, .080, .003), (1.06, .096, .071, .071, 0), (1.17, .120, .087, .083, 0), (1.28, .153, .102, .095, .002),
            (1.36, .160, .096, .098, .008), (1.42, .136, .074, .086, .014), (1.46, .078, .055, .067, .016), (1.49, .048, .046, .051, .012)],
    "big": [(.80, .125, .087, .092, .005), (.90, .135, .090, .102, .005), (.98, .114, .082, .087, 0), (1.06, .106, .079, .078, 0), (1.17, .138, .099, .095, 0), (1.28, .175, .116, .107, .002),
            (1.36, .181, .108, .110, .008), (1.42, .153, .083, .097, .014), (1.46, .089, .061, .073, .016), (1.49, .055, .051, .056, .012)],
    "slim": [(.80, .108, .073, .079, .005), (.90, .114, .076, .087, .005), (.98, .094, .067, .074, .003), (1.06, .086, .064, .064, 0), (1.17, .107, .078, .077, 0), (1.28, .134, .090, .086, .002),
             (1.36, .141, .085, .088, .008), (1.42, .118, .066, .078, .014), (1.46, .069, .049, .060, .016), (1.49, .043, .041, .046, .012)],
    "woman": [(.80, .121, .078, .090, .008), (.90, .131, .081, .102, .010), (.98, .099, .068, .079, .006), (1.06, .074, .058, .060, 0), (1.12, .080, .065, .066, 0), (1.21, .109, .104, .078, 0), (1.27, .117, .108, .080, .002),
              (1.36, .125, .073, .081, .008), (1.42, .105, .057, .070, .014), (1.46, .060, .044, .053, .016), (1.49, .038, .037, .041, .012)],
}


class Figure:
    def __init__(f, name, body="man", skel=None, seed=1, torso=None, neck=None, arm=1.0, leg=1.0, sh=None, thin=None):
        f.name, f.kind = name, body
        sh = {"man": .165, "big": .185, "slim": .147, "woman": .132}.get(body, .18); f.thin = thin or (1.0 if skel else .72); skel_ = skel if f.thin == 1 else None
        f.s = skel or Skel(sh=sh, hip={"woman": .070, "big": .078, "slim": .068}.get(body, .073))
        if sh: f.s.sh = sh
        f.m = Mesh(seed); f.body = Surf(torso or TORSO[body], hug=1.0 if skel_ else .66); f.neckr = neck or {"man": .046, "big": .053, "slim": .041, "woman": .035}[body]
        T = f.thin == 1; f.arm = arm * ({"big": 1.18} if T else {"man": .74, "big": .85, "slim": .64, "woman": .56}).get(body, .84 if T else 1); f.leg = leg * ({"big": 1.14} if T else {"man": .74, "big": .81, "slim": .67, "woman": .71}).get(body, .86 if T else 1)
        s = f.s; w = s.sh + .062 * f.arm; k = (s.shz - s.waist) / .4
        b = lambda z: f.body.at(z)
        f.mantle = Surf([(s.shz - .30 * k, w + .026, b(s.shz - .30 * k)[1] + .035, b(s.shz - .3 * k)[2] + .045), (s.shz - .16 * k, w + .024, b(s.shz - .16 * k)[1] + .025, b(s.shz - .16 * k)[2] + .035), (s.shz - .04 * k, w + .022, b(s.shz - .04 * k)[1] + .022, b(s.shz - .04 * k)[2] + .02),
                         (s.shz + .035 * k, w - .008, b(s.shz + .03 * k)[1] + .014, b(s.shz + .03 * k)[2] + .016), (s.shz + .075 * k, f.neckr + .080, f.neckr + .03, f.neckr + .045), (s.shz + .10 * k, f.neckr + .022, f.neckr + .014, f.neckr + .026)], e=.95, hug=1.0 if skel_ else .72)
        f.form = None; f.pose = {}; f.grow = 0.0; f.lift = 0.0

    # ───────── body ─────────
    def ring(f, z, off=0.0, n=12, surf=None, spin=0.0, warp=None):
        su = surf or f.body
        return [su.p(360 * j / n + spin, z, off + (warp(j, z) if warp else 0)) for j in range(n)]

    def torso(f, c, off=.008, z0=None, z1=None, col=None, n=12, part="chest", crumple=0.0):
        """the shirt or the bare chest, from the waist to the neck. crumple: how far (m) the cloth's corners lie in and out"""
        s = f.s; z0 = z0 or s.waist - .05; z1 = z1 or s.neck - .005; zs = [z0] + [r[0] for r in f.body.rows if z0 + .015 < r[0] < z1 - .01] + [z1]
        w = f.form; R = []; last = len(zs) - 1; push = lambda d, z: off + (.45 * w(d, z) if w else 0)
        if crumple:  # cloth hangs on the body's own lines (`bases.LINES`): big planes that answer each other left and right, then creases that do not
            from bases import LINES, paired
            L = [LINES[j] if j < 7 else 360 - LINES[12 - j] for j in range(12)]
            for i, z0_ in enumerate(zs):
                row = []; inner = 0 < i < last; gap = min(zs[i + 1] - z0_, z0_ - zs[i - 1]) if inner else 0
                for j, d in enumerate(L):
                    q = min(j, 12 - j); a = .62 * crease(i, q) + .38 * crease(i, j, 4) if q else .9; d += inner * (0 < q < 6) * (6 * crease(i, q, 7) * (1 if j < 7 else -1) + 3 * crease(i, j, 8)); z = z0_ + inner * gap * (.30 * crease(i, q, 9) + .10 * crease(i, j, 11)); row.append(f.body.p(d, z, push(d, z) + (max(-off * .6, crumple * a) if inner else 0)))
                R.append(row)
            f.m.on(part).loft(R, col or c, k=.07, cut=paired); return
        turn = [.5 * (i % 2) for i in range(len(zs))]
        for i, (z, t) in enumerate(zip(zs, turn)): R.append([f.body.p(360 * (j + t) / n, z, push(360 * (j + t) / n, z)) for j in range(n)])
        f.m.on(part).loft(R, col or c, turn=turn)

    def pelvis(f, c, off=.006):
        s = f.s; z = f.s.hipz
        f.m.on("hips").loft([[V((p.x * .55, p.y * .8, s.hipz - .115)) for p in f.ring(z - .06, 0)], f.ring(z - .06, off), f.ring(z, off), f.ring(s.waist - .02, off), f.ring(s.waist + .05, off * .5)], c)

    def _limb(f, part, rows, c, n=8, off=(0, 0), k=None, cap=(True, True), col=None):
        """rings hung from the joint of `part`: rows of (how far down, half width across, half depth[, x, y])"""
        p = f.s.pivots()[part]; sx = -1 if part.endswith("R") else 1; R = []
        for r in rows:
            d, rx, ry = r[:3]; ox, oy = ((tuple(r[3:5]) + (0,))[:2] if len(r) > 3 else (0, 0))
            R.append([p + V((sx * (ox + math.sin(2 * math.pi * (j + .5) / n) * rx), oy - math.cos(2 * math.pi * (j + .5) / n) * ry, -d)) for j in range(n)])
        f.m.on(part).loft(R, col or c, k=k, cap=cap)

    def limb(f, part, rows, c, **k): f._limb(part, [(r[0], r[1] * f.thin, r[2] * f.thin) + tuple(r[3:]) for r in rows], c, **k)

    def band(f, part, d, h, c, rx, ry, **k): f._band(part, d, h, c, rx * f.thin, ry * f.thin, **k)

    def arms(f, up, fore, puff=0.0, off=.0, sides="RL", cuff=None):
        """sleeves (or bare arms): the upper arm's colour and the forearm's"""
        s, a = f.s, f.arm; u, l = s.ua, s.fa
        for k in sides:
            P = puff; o = off
            f._limb("uarm" + k, [(-.046 * a, .026 * a, .036 * a, -.012, 0), (-.022 * a, .055 * a + o, .062 * a + o), (.03, .068 * a + o + P * .5, .070 * a + o + P * .5), (u * .40, .060 * a + o + P, .062 * a + o + P), (u * .75, .050 * a + o + P * .9, .053 * a + o + P * .9), (u + .012, .045 * a + o + P * .3, .048 * a + o + P * .3)], up)
            f._limb("farm" + k, [(-.03, .034 * a + o * .6 + P * .2, .036 * a + o * .6 + P * .2), (.016, .038 * a + o * .8 + P * .55, .041 * a + o * .8 + P * .55), (.05, .050 * a + o + P * .9, .052 * a + o + P * .9), (.13, .043 * a + o + P * .5, .046 * a + o + P * .5), (l * .70, .029 * a + o, .034 * a + o)], fore)

    def legs(f, up, low, puff=0.0, off=0.0, knee=None):
        s, a = f.s, f.leg; t = s.th
        for k in "RL":
            f._limb("thigh" + k, [(-.05, .080 * a, .088 * a, 0, .004), (.06, .088 * a + off + puff * .5, .094 * a + off + puff * .5), (t * .5, .076 * a + off + puff, .083 * a + off + puff), (t * .82, .061 * a + off + puff * .8, .066 * a + off + puff * .8), (t + .02, .056 * a + off, .060 * a + off)], up)
            L = s.knee
            f._limb("shin" + k, [(-.035, .054 * a + off, .060 * a + off), (.04, .054 * a + off, .058 * a + off), (L * .32, .057 * a + off, .064 * a + off, .002, .010), (L * .62, .044 * a + off, .050 * a + off, 0, .010), (L - s.ankle, .037 * a + off, .043 * a + off, 0, .010)], low)

    def boots(f, c, top=.30, sole=None, size=1.0, off=.012, toe=1.0, shaft=True, col2=None):
        """a foot and a boot shaft to `top` (m above the ground)"""
        s, a, m = f.s, f.leg, f.m; off *= f.thin ** 2; size *= .74 if f.thin < 1 else 1; toe *= 1.16 if f.thin < 1 else 1; sole = sole or dark(c, .5); col2 = col2 or dark(c, .88)
        for k in "RL":
            p = s.pivots()["shin" + k]; sx = -1 if k == "R" else 1; z0 = 0
            L = s.knee; m.on("shin" + k)
            if shaft:
                rows = [(L - top, .055 * a + off, .061 * a + off, 0, .006), (L - top * .72, .053 * a + off, .060 * a + off, 0, .009), (L - .135, .043 * a + off, .050 * a + off, 0, .008), (L - .085, .046 * a + off, .056 * a + off, 0, .006)]
                f._limb("shin" + k, rows, col=lambda i, j: c if i % 2 == 0 else col2, c=c)
            w = .050 * size; ln = .185 * size * toe; q = lambda x, y, z: V((p.x + sx * x, y, z))
            # the foot: cross sections from the heel to the toe
            H = [(.085, w * .72, .085), (.055, w * .95, .118), (.0, w * 1.0, .128), (-.055, w * 1.04, .092), (-ln * .62, w * 1.12, .066), (-ln * .92, w * .86, .046), (-ln * 1.05, w * .42, .028)]
            R = [[q(-ww + .004, y, .018), q(ww + .006, y, .018), q(ww * .96 + .006, y, h * .55 + .008), q(ww * .5, y, h), q(-ww * .55, y, h), q(-ww * .98, y, h * .55 + .008)] for y, ww, h in H]
            m.loft(R, lambda i, j: c if (i + j) % 3 else col2)
            S = [[q(-ww * 1.08, y * 1.03, .0), q(ww * 1.08 + .006, y * 1.03, .0), q(ww * 1.08 + .006, y * 1.03, .022), q(-ww * 1.08, y * 1.03, .022)] for y, ww, h in H]
            m.loft(S, sole)
            m.on("shin" + k); f._band("shin" + k, L - .105, .022, dark(c, .72), .053 * a + off, .062 * a + off, y=.006)

    def _band(f, part, d, h, c, rx, ry, y=0.0, n=8, jag=0.0, flare=0.0, tw=0.0):
        """a strap or a cuff round a limb, `d` below its joint and `h` tall"""
        p = f.s.pivots()[part]; sx = -1 if part.endswith("R") else 1
        N = n if not jag else n * 2
        def ring(dd, o, j0=0.0):
            return [p + V((sx * math.sin(2 * math.pi * (j + .5) / N) * (rx + o), y - math.cos(2 * math.pi * (j + .5) / N) * (ry + o), -dd + tw * math.sin(2 * math.pi * j / N) - (jag * (1 if j % 2 else 0) * f.m.rng.uniform(.7, 1.25) if j0 else 0))) for j in range(N)]
        f.m.on(part).loft([ring(d, -.004), ring(d, .004), ring(d + h, .004 + flare, 1), ring(d + h - .004, -.006 + flare * .6, 1)], c)

    def hands(f, c, fist="RL", glove=None, scale=1.10, tips=None, flat=False):
        """palm, four fingers and a thumb: loosely curled, or shut round a grip"""
        s, m = f.s, f.m; k0 = scale * (.88 if f.thin < 1 else 1) * (1 if f.kind in ("man", "big") else .84); g = glove or c
        for side in "RL":
            p = s.pivots()["farm" + side]; sx = -1 if side == "R" else 1; m.on("farm" + side)
            z = -s.fa + .075 * k0; q = lambda x, y, d: p + V((-sx * x * k0, y * k0 * (1.22 if hasattr(f, "race") else 1), z - d * k0))  # x toward the body, y - forward, d down
            m.loft([[q(-.017, -.026, -.02), q(.017, -.026, -.02), q(.017, .026, -.02), q(-.017, .026, -.02)], [q(-.021, -.040, .025), q(.019, -.040, .025), q(.019, .038, .025), q(-.021, .038, .025)], [q(-.020, -.045, .085), q(.012, -.045, .085), q(.012, .042, .085), q(-.020, .042, .085)]], g)
            shut = not flat
            for i in range(4):
                y = -.0345 + i * .0225; ln = (1, 1.08, 1.0, .82)[i]
                path = [(-.004, y, .074), (-.008, y, .108 * ln), (.016, y, .120 * ln), (.017, y * .96, .088)] if shut else [(-.006, y, .078), (-.007, y * 1.05, .112 * ln), (-.005, y * 1.09, .142 * ln), (.000, y * 1.10, .170 * ln)]
                w = .0122
                R = []
                for a, (px, py, pd) in enumerate(path):
                    d0 = V(path[min(a + 1, 3)]) - V(path[max(a - 1, 0)]); d0 = V((d0.x, 0, d0.z)).normalized(); nn = V((d0.z, 0, -d0.x)); t = w * ((1.05, .98, .90, .52)[a] if not shut else 1 if a < 3 else .72)
                    R.append([q(px + nn.x * t, py - w, pd + nn.z * t), q(px + nn.x * t, py + w, pd + nn.z * t), q(px - nn.x * t, py + w, pd - nn.z * t), q(px - nn.x * t, py - w, pd - nn.z * t)])
                m.loft(R, (lambda i_, j_, g=g: tips if (tips and i_ == 2) else g), tri=False)
            T = [(.004, -.036, .018), (.018, -.062, .050), (.028, -.056, .082), (.036, -.036, .102)] if shut else [(.002, -.030, .004), (.012, -.054, .030), (.018, -.070, .066), (.020, -.078, .094)]
            m.tube([q(*t) for t in T], [.0145 * k0, .0145 * k0, .0125 * k0, .008 * k0], g if not tips else g, n=5)

    # ───────── cloth ─────────
    def _clear(f, deg, z):
        """how far off the hips cloth must hang to pass outside the thighs, which stand wider than a lean waist"""
        s = f.s; base = hasattr(f, "race")
        if (f.thin == 1 and not base) or z > s.waist - (.012 * s.waist if base else 0): return 0
        b = f.body.at(max(z, s.hipz - .02)); a = math.radians(deg); sn2, front = math.sin(a) ** 2, math.cos(a) > 0; d = max(0, s.hipz - z)
        T = f.on['thigh'] if base else 0; wd = .102 if base else .100; need = sn2 * (s.hip + wd * f.leg + T + .05 * d - b[0]) + (1 - sn2) * (.114 * f.leg + T + (.05 * d if front else 0) - b[1 if front else 2])
        return max(0, need) * (min(1, (s.waist - z) / .12) if not base else min(1, (s.waist - z) / (s.waist - s.hipz + .02 * s.waist)) ** 1.4) / f.body.hug

    def skirt(f, c, top=None, hem=.52, flare=.06, n=16, jag=.05, off=.016, gap=None, rows=4, pleat=0.0, col=None, t=.008, lift=None, trim=None, part="hips", arc=(-180, 180), wob=.0, us=None, crumple=0.0):
        """a tunic's skirt, a kilt or a coat's: an open sheet from the waist to `hem`, cut in points `jag` deep. `gap`: half-angles left open at the front"""
        s, m = f.s, f.m; top = top or s.waist + .03; a0, a1 = arc
        if gap: a0, a1 = gap, 360 - gap
        full = not gap and arc == (-180, 180); N = n
        G = []; us = us or [i / rows for i in range(rows + 1)]; rows = len(us) - 1; turn = [.5 * (i % 2) if not (jag or lift or pleat) else 0 for i in range(rows + 1)]
        if us[-1] - us[-2] < .12: turn[-1] = turn[-2]  # (the border goes straight round)
        for i in range(rows + 1):
            u = us[i]; z = lerp(top, hem, u); r = []
            for j in range(N + 1):
                w = 1 if crumple and 0 < i < rows - (us[-1] - us[-2] < .12) and (full or 0 < j < N) else 0; z = lerp(top, hem, u) + w * .24 * crease(i, j % N, 9) * (top - hem) / rows
                deg = lerp(a0, a1, (j + turn[i] + w * .30 * crease(i, j % N, 7)) / N if full else (j + (turn[i] + w * .30 * crease(i, j, 7)) * (0 < j < N)) / N); zz = z
                if i == rows and jag: zz += (0 if (j % 2 == 0) else jag) * m.rng.uniform(.75, 1.2) if not full or j < N else 0
                if lift: zz += lift(deg) * u
                o = off + flare * u + (pleat * u * (1 if j % 2 else -1)) + (m.rng.uniform(-wob, wob) * u if 0 < j < N else 0)
                zb = max(z, s.hipz - .02); o += crumple * (.35 + .65 * crease(i, j % N)) if 0 < i < rows else 0
                o = max(o, f._clear(deg, z) + off)
                r.append(f.body.p(deg, zb, o) * 1.0 + V((0, 0, zz - zb)))
            if full: r[-1] = r[0].copy()
            G.append(r)
        fn = col or (lambda i, j: c)
        ff = (lambda i, j: trim if trim and i == rows - 1 else fn(i, j))
        m.on(part).sheet(G, t, ff, inner=dark(c, .5), turn=turn, k=.13 if crumple else None)

    def panel(f, c, w=.15, top=None, hem=.46, deg=0, trim=None, mark=None, off=.05, flare=.075, point=.07, rows=5, taper=1.0, tw=.013, marks=3, part="hips", t=.007):
        """a hanging strip (front panel, tabard, belt flap) with a border and marks laid on"""
        s, m = f.s, f.m; top = top or s.waist + .0
        def base(u): z = lerp(top, hem, u); return f.body.p(deg, max(z, s.hipz), max(off + flare * u, f._clear(deg, max(z, .62)) + off))
        a = math.radians(deg); side = V((math.cos(a), math.sin(a), 0)); out = V((math.sin(a), -math.cos(a), 0))
        def P(x, u, d=0.0):
            b = base(u); z = lerp(top, hem, u) + (abs(x) * point if u >= .999 else 0)
            return V((b.x, b.y, z)) + side * (x * w / 2 * lerp(1, taper, u)) + out * (d - .012 * x * x)
        G = [[P(x, i / rows) for x in (-1, -.5, 0, .5, 1)] for i in range(rows + 1)]
        G[-1] = [P(x, 1.0) for x in (-1, -.5, 0, .5, 1)]
        m.on(part).sheet(G, t, lambda i, j: c, away=lambda p: out)
        if trim:
            for sx in (-1, 1):
                E = [[P(sx * 1.0, i / rows, .003), P(sx * .80, i / rows, .004)] for i in range(rows + 1)]
                m.sheet(E, .006, trim, away=lambda p: out)
            e = lambda x, up: P(x, 1.0, .004) + V((0, 0, up))
            for sx in (-1, 1): m.sheet([[e(sx, tw * 1.9), e(0, tw * 1.9)], [e(sx, 0), e(0, 0)]], .005, trim, away=lambda p: out)
        if mark:
            kind, mc = mark
            for q in range(marks):
                u = .5 + .13 * q if kind == "chevron" else .74
                b = P(0, u, .007); r = w * .26
                if kind == "chevron":
                    for sx in (-1, 1): m.sheet([[b + side * sx * r + V((0, 0, .02)), b], [b + side * sx * r + V((0, 0, .004)), b + V((0, 0, -.017))]], .004, mc, away=lambda p: out)
                elif kind == "diamond" and q == 0:
                    for k in range(4):
                        d1 = [V((0, 0, 1)), side, V((0, 0, -1)), -side]; p1, p2 = d1[k], d1[(k + 1) % 4]
                        m.sheet([[b + p1 * r * 1.05, b + p2 * r * 1.05], [b + p1 * r * .6, b + p2 * r * .6]], .004, mc, away=lambda p: out)
                    m.poly([b + p * r * .28 + out * .002 for p in (V((0, 0, 1)), side, V((0, 0, -1)), -side)], mc)
                elif kind == "rune":
                    b = P(0, .40 + .17 * q, .008); h = .026
                    for A, B in [((0, h), (0, -h)), ((0, h * .8), (h * .7, h * .2)), ((0, h * .1), (h * .7, -h * .5))][:2 + (q % 2)]:
                        a_, b_ = b + side * A[0] + V((0, 0, A[1])), b + side * B[0] + V((0, 0, B[1])); m.rod(a_, b_, .0042, .0042, mc, 4)

    def cape(f, c, low=.17, off=.012, jag=.045, n=16, c2=None, neck=True, thick=.012, part="chest", trim=None, long_=1.0, gapf=0, skew=0.0, behind=0.0, narrow=(1, 1)):
        """a shoulder cape: a faceted cone over the shoulders with a pointed hem"""
        s, m = f.s, f.m; su = f.mantle; hi = s.shz + .095; zs = [hi, s.shz + .055, s.shz + .02, s.shz - .06, s.shz - low]; G = []
        for i, z in enumerate(zs):
            r = []
            for j in range(n + 1):
                deg = lerp(gapf, 360 - gapf, j / n) if gapf else 360 * j / n - 180; o = off + [.0, .006, .010, .014, .022][i] + ((.008 + .005 * i) if (i + j) % 2 and 0 < i else 0) + behind * min(1, i / 2) * max(0, min(1, .5 - 1.2 * math.cos(math.radians(deg))))
                zz = z + ((jag if j % 2 else 0) * m.rng.uniform(.7, 1.3) if i == len(zs) - 1 else 0) + skew * math.sin(math.radians(deg)) * i / 4
                p = su.p(deg, z, o); r.append(V((p.x * narrow[p.x > 0], p.y, zz)))
            r[-1] = r[-1] if gapf else r[0].copy(); G.append(r)
        m.on(part).sheet(G, thick, (lambda i, j: trim if trim and i == len(zs) - 2 else (c if (j + (i > 2)) % 2 else (c2 or dark(c, .84)))), inner=dark(c, .5))

    def cowl(f, c, r=.052, drop=0.0, lay=1.0):
        """thick folds of cloth round the neck (a scarf, or a hood laid down)"""
        s, m = f.s, f.m; n = 12
        for q, (zz, rr, th, tilt) in enumerate(((s.neck + .028 + drop, f.neckr + .030, r * .62, .010), (s.neck - .008 + drop, f.neckr + .062, r * .85, .022), (s.neck - .046 + drop, f.neckr + .100, r * .95, .032))):
            R = []
            for j in range(n):
                a = 2 * math.pi * j / n; d = V((math.sin(a), -math.cos(a), 0)); ct = V((d.x * rr * 1.12, d.y * rr * .92 + .014, zz + tilt * -d.y * -1 * .9 - tilt * .5 + (.006 if j % 2 else -.004)))
                R.append([ct + d * th * .55 + V((0, 0, -th * .35)), ct + d * th * .35 + V((0, 0, th * .45)), ct - d * th * .45 + V((0, 0, th * .55)), ct - d * th * .5 + V((0, 0, -th * .6))])
            m.on("chest").loft(R + [R[0]], lambda i, j: c if (i + j) % 3 else dark(c, .87), cap=(False, False))

    def hood_down(f, c, big=1.0):
        """a hood lying on the back"""
        s, m = f.s, f.m; m.on("chest"); y0 = f.mantle.at(s.shz)[2]
        q = lambda x, y, z: V((x * big, y0 + y * big - .02, s.shz + z * big))
        R = []
        for w, y, z, h in ((.115, .0, .095, .020), (.150, .030, .070, .042), (.140, .075, .018, .045), (.085, .080, -.055, .034), (.014, .064, -.125, .010)):
            R.append([q(-w, y - h * .6, z), q(-w * .62, y + h, z + h * .4), q(0, y + h * 1.35, z + h * .15), q(w * .62, y + h, z + h * .4), q(w, y - h * .6, z), q(0, y - h * .9, z - h)])
        m.loft(R, lambda i, j: c if (i + j) % 3 else dark(c, .84))

    def hood_up(f, h, c, peak=1.0, open_=1.0, lining=None):
        """a pointed hood over the head `h`, its rim standing round the face"""
        m = f.m.on("head"); g = h.g; lin = lining or dark(c, .45)
        prof = [  # rim, then back: (y, half width, bottom z, top z) of an arch at that depth
            (-11.2, 9.0, -3.5, 26.6), (-7.6, 10.8, -5.0, 28.6), (-1.0, 11.6, -6.0, 30.2), (6.0, 11.2, -6.0, 31.0), (12.0, 9.0, -6.0, 31.0), (17.0 * peak, 5.0, 2, 32.0), (23 * peak, .05, 24.0, 31.0)]
        G = []
        for i, (y, w, b, t) in enumerate(prof):
            mid = lerp(b, t, .55); L = [(-w * .80, b), (-w * 1.0, lerp(b, mid, .55)), (-w * .96, mid + (t - mid) * .32), (-w * .55, lerp(mid, t, .86)), (0, t + .9), (w * .55, lerp(mid, t, .86)), (w * .96, mid + (t - mid) * .32), (w * 1.0, lerp(b, mid, .55)), (w * .80, b)]
            G.append([g((x, y + (-.0 if i else (1.8 if z < 6 else -.8 * (z > 20)))  , z)) for x, z in L])
        m.sheet(G, .011, lambda i, j: (light(c, .1) if i == 0 else (c if (i + j) % 3 else dark(c, .86))), inner=lin, away=lambda p: p - g((0, 2, 12)))
        m.sheet([[G[i][0], G[i][-1]] for i in range(3, len(G))], .011, dark(c, .86), inner=lin, away=lambda p: V((0, 1, -.3)))

    def cloak(f, c, hem=.18, half=88, spread=.12, fold=.028, n=12, rows=6, jag=.05, t=.010, top=None, back=.05, c2=None, trim=None, one=None, col=None, off=.03):
        """a cloak hung from the shoulders behind: folds that deepen toward a pointed hem. `one`: only over one shoulder ("L" or "R")"""
        spread *= f.thin ** 2
        s, m = f.s, f.m; su = f.mantle; top = top or s.shz + .045; G = []; a0, a1 = 180 - half, 180 + half
        if one == "L": a0, a1 = 180 - half, 180 + 30
        if one == "R": a0, a1 = 180 - 30, 180 + half
        zlow = s.shz - .20
        for i in range(rows + 1):
            u = i / rows; z = lerp(top, hem, u ** 1.05); r = []
            for j in range(n + 1):
                deg = lerp(a0, a1, j / n); fo = fold * (.25 + u) * (1 if j % 2 else -1)
                p = su.p(deg, max(z, zlow), off + fo + spread * max(0, (zlow - z)) / (zlow - hem) * .9)
                zz = z + (jag * (1 if j % 2 else 0) * m.rng.uniform(.6, 1.3) if i == rows else m.rng.uniform(-.008, .008) * (i > 0))
                r.append(V((p.x, p.y + back * u, zz)))
            G.append(r)
        c2 = c2 or dark(c, .84)
        m.on("chest").sheet(G, t, col or (lambda i, j: (trim if trim and i == rows - 1 else (c if j % 2 else c2))), inner=dark(c, .55))

    def fur(f, c, low=.13, off=.0, size=1.0, c2=None, part="chest", back=0.0, gap=26, n=18, layers=2, spikes=12, side=None, jag=.045, lump=1.0):
        """a pelt over the shoulders: one thick lumpy mass, its edge torn into points; `back`: how much further it hangs behind. `side`: only one shoulder"""
        s, m = f.s, f.m; size *= f.thin; su = f.mantle; c2 = c2 or dark(c, .8); r = m.rng; m.on(part); g0, g1 = gap, 360 - gap
        if side == "L": g0, g1 = gap, 215
        if side == "R": g0, g1 = 145, 360 - gap
        for q in range(layers):
            up = q == layers - 1 and layers > 1; ln = low * (.42 if up else 1); th = (.050 if up else .034) * size; G = []
            Z = [(s.shz + .092, .012, 0), (s.shz + .074, .62, 0), (s.shz + .034, 1.0, .1), (s.shz + .034 - ln * .55, 1.0, .5), (s.shz + .034 - ln * 1.0, .75, 1.0)]
            for i, (z, o, bk) in enumerate(Z):
                row = []
                for j in range(n + 1):
                    d = lerp(g0, g1, j / n) + (r.uniform(-3, 3) if 0 < j < n else 0); b = max(0, -math.cos(math.radians(d))) ** 1.6 * back * bk * (.5 if up else 1)
                    zz = z - b + (r.uniform(-.012, .012) if i else 0) - (0 if i < 4 else (jag * size * r.uniform(.6, 1.4) if j % 2 else -.012))
                    p = su.p(d, max(z, s.shz - .16), off + th * o + (r.uniform(-.014, .018) * size * lump if 0 < i < 4 else 0)); row.append(V((p.x, p.y + b * .10, zz)))
                G.append(row)
            m.sheet(G, .024, lambda i, j: m.tint(c if r.random() < .68 else c2, .07) if i < 3 else m.tint(dark(c, .93), .08), inner=dark(c, .5), away=lambda p: V((p.x, p.y, .3)), k=.03)
        for j in range(spikes):
            d = lerp(g0 + 4, g1 - 4, j / max(1, spikes - 1)) + r.uniform(-5, 5); z = s.shz + r.uniform(-.02, .06); a = su.p(d, z, off + .035 * size); nn = su.n(d, z); L = .070 * size * r.uniform(.8, 1.3)
            m.lock([a - nn * .015 + V((0, 0, L * .4)), a + nn * .018 * size, a + nn * (.030 * size) + V((0, 0, -L))], nn + V((0, 0, .3)), [.034 * size, .050 * size, .004], [.008, .020 * size, .003], m.tint(c, .10), k=.03)

    # ───────── armour ─────────
    def pauldron(f, c, lames=3, side="RL", size=1.0, spike=0.0, trim=None, rivet=None, drop=.0, n=6, c2=None, tilt=30):
        """shoulder plates: a cap lying on the slope of the shoulder and narrow lames lapping down the arm"""
        s, m = f.s, f.m; c2 = c2 or dark(c, .86)
        for k in side:
            p = s.pivots()["uarm" + k]; sx = -1 if k == "R" else 1; a = f.arm * (1 + (size - 1) * .5); m.on("uarm" + k)
            for q in range(lames - 1, -1, -1):
                r0 = (.070 + .0045 * (lames - q)) * a + .014; z0 = .050 * a - q * .040 * a - drop; ln = .058 * a; G = []; ti = math.radians(lerp(tilt, 4, q / max(1, lames - 1)))
                for i, (rr, zz) in enumerate(((.16 if q == 0 else .86, z0 + (.034 if q == 0 else 0)), (.84 if q == 0 else .97, z0 - ln * .16), (1.08, z0 - ln * .70), (1.13, z0 - ln * 1.08))):
                    row = []
                    for j in range(n + 1):
                        A = 172 if q == 0 and i < 2 else (150 if q == 0 else 112); t = math.radians(lerp(-A, A, j / n)); e = (spike * (1 if j % 2 else -.15) if i == 3 else 0)
                        x = math.cos(t) * r0 * rr + .002 + max(0, e) * .6; z = zz - max(0, e) * .7 - (.012 if i == 3 and not spike and abs(j - n / 2) < .6 else 0); x, z = x * math.cos(ti) + z * math.sin(ti), z * math.cos(ti) - x * math.sin(ti)
                        row.append(p + V((sx * x, math.sin(t) * r0 * rr * 1.04, z + .010)))
                    G.append(row)
                m.sheet(G, .009, lambda i, j, q=q: (trim if trim and i == 2 else (light(c, .10) if i == 2 else (c if (j + q) % 2 else c2))), inner=dark(c, .4), away=lambda v: v - p)
                if rivet:
                    for j in (1, n - 1): m.gem(G[1][j] + (G[1][j] - p).normalized() * .002, .007, rivet, axis=G[1][j] - p, n=5)

    def cuirass(f, c, z0=None, z1=None, off=.020, ridge=.018, c2=None, back=True, n=14, trim=None, pec=0.0):
        """a breastplate with a keel down the middle (and a back plate), in big facets"""
        s, m = f.s, f.m; z0 = z0 or s.waist + .10; z1 = z1 or s.shz + .035; c2 = c2 or dark(c, .87)
        zs = [z0, lerp(z0, z1, .25), lerp(z0, z1, .5), lerp(z0, z1, .75), z1]; R = []
        for i, z in enumerate(zs):
            R.append([f.body.p(360 * j / n, z, off + (ridge if j == 0 else 0) * (1 - abs(i - 2) / 3) + (pec if i in (2, 3) and j in (1, 2, n - 1, n - 2) else 0)) for j in range(n)])
        R = [[p * 1.0 for p in f.ring(z0 + .004, 0, n)]] + R + [f.ring(z1 + .004, -.004, n)]
        m.on("chest").loft(R, lambda i, j: (trim if trim and i in (1, 5) else (c2 if fleck(i, j) else c)))

    def bracer(f, c, sides="RL", top=.045, bot=None, point=.03, off=.010, straps=None, plate=None, c2=None):
        s, a = f.s, f.arm; bot = bot or s.fa * .70; off *= f.thin
        for k in sides:
            p = s.pivots()["farm" + k]; sx = -1 if k == "R" else 1; n = 8; R = []
            for i, (d, r1, r2) in enumerate(((top, .052, .054), (lerp(top, bot, .5), .047, .050), (bot, .034, .039))):
                R.append([p + V((sx * math.sin(2 * math.pi * (j + .5) / n) * (r1 * a + off + .002), -math.cos(2 * math.pi * (j + .5) / n) * (r2 * a + off + .002), -d + (point if i == 0 and j in (1, 2) else 0))) for j in range(n)])
            R = [[lerp(q, p + V((0, 0, -top)), .22) for q in R[0]]] + R
            f.m.on("farm" + k).loft(R, lambda i, j: c if (i + j) % 2 else (c2 or dark(c, .86)))
            for u in (straps and (.2, .55, .9) or ()): f._band("farm" + k, lerp(top + .01, bot - .02, u), .014, straps, lerp(.051, .035, u) * a + off, lerp(.053, .040, u) * a + off)
            if plate:
                G = [[p + V((sx * (r * a + off + .012) * math.cos(t), math.sin(t) * (r * a + off + .012), -d + (.03 if i == 0 and j == 2 else 0))) for j, t in enumerate(math.radians(x) for x in (-80, -42, 0, 42, 80))] for i, (d, r) in enumerate(((top - .012, .056), (lerp(top, bot, .5), .050), (bot + .008, .040)))]
                f.m.sheet(G, .008, lambda i, j: plate if (i + j) % 2 else dark(plate, .86), away=lambda v: v - V((p.x, p.y, v.z)))

    def knee(f, c, sides="RL", size=1.0):
        s, a = f.s, f.leg
        for k in sides:
            p = s.pivots()["shin" + k]; m = f.m.on("shin" + k); w = .058 * a * size; y = -.060 * a - .012
            q = lambda x, yy, z: p + V((x, y + yy, z))
            m.solid([([q(-w, .035, .02), q(0, -.022, .012), q(0, -.004, .062 * size), ], c), ([q(w, .035, .02), q(0, -.004, .062 * size), q(0, -.022, .012)], dark(c, .9)), ([q(-w, .035, .02), q(0, .004, -.05 * size), q(0, -.022, .012)], dark(c, .84)),
                     ([q(w, .035, .02), q(0, -.022, .012), q(0, .004, -.05 * size)], dark(c, .78)), ([q(-w, .035, .02), q(0, -.004, .062 * size), q(w, .035, .02), q(0, .004, -.05 * size)], dark(c, .6))])

    def bootfur(f, c, z=None, jag=.045, h=.055, flare=.022, off=.022):
        """a shaggy cuff at the boot's top"""
        s, a = f.s, f.leg; z = z or .30
        for k in "RL":
            r = .057 * a + off
            f._band("shin" + k, s.knee - z - .012, h, dark(c, .84), r * .96, r * 1.04, y=.004, n=7, jag=jag, flare=flare * .8)
            f._band("shin" + k, s.knee - z - .034, h * .7, c, r, r * 1.05, y=.004, n=7, jag=jag * .8, flare=flare)

    def wraps(f, c, z0=.12, z1=.30, n=4, off=.012, part="shin", c2=None):
        s, a = f.s, f.leg
        for k in "RL":
            for i in range(n):
                z = lerp(z1, z0, i / n); u = i / n; h = (z1 - z0) / n
                f._band(part + k, s.knee - z, h * 1.02, c if i % 2 else (c2 or dark(c, .84)), lerp(.057, .042, u) * a + off, lerp(.064, .049, u) * a + off, y=.009, tw=.014 * (1 if i % 2 else -1), flare=.004)

    # ───────── leather ─────────
    def belt(f, c, z=None, h=.055, off=.03, buckle=None, bk="square", bs=.036, bcol=BRASS, part="hips", tilt=0.0, deg=0, n=16, low=None):
        """low(angle): how much further out the lower edge stands, where the hips widen under it"""
        s, m = f.s, f.m; h *= .5 + .5 * f.thin; bs *= f.thin; z = z or s.waist + .015; R = []
        for dz, o in ((-h / 2, -.006), (-h / 2, .006), (h / 2, .006), (h / 2, -.006)):
            R.append([f.body.p(360 * j / n, z, off + o + (low(360 * j / n) if low and dz < 0 else 0)) + V((0, 0, dz + tilt * math.sin(2 * math.pi * j / n))) for j in range(n)])
        m.on(part).loft(R, lambda i, j: c if i == 1 else dark(c, .72))
        if bk: f.buckle(f.body.p(deg, z, off + .010) + V((0, 0, tilt * math.sin(math.radians(deg)))), deg, bk, bs, bcol)

    def buckle(f, at, deg, kind, r, c):
        m = f.m; a = math.radians(deg); side = V((math.cos(a), math.sin(a), 0)); out = V((math.sin(a), -math.cos(a), 0)); up = V((0, 0, 1))
        if kind == "square":
            for x, z, w, h in ((-.8, 0, .28, 1), (.8, 0, .28, 1), (0, .8, 1, .28), (0, -.8, 1, .28)):
                P = lambda i, j, d: at + side * (x + i * w) * r + up * (z + j * h) * r * .86 + out * d
                m.loft([[P(-1, -1, -.004), P(1, -1, -.004), P(1, 1, -.004), P(-1, 1, -.004)], [P(-.8, -.8, .009), P(.8, -.8, .009), P(.8, .8, .009), P(-.8, .8, .009)]], c, tri=False)
            m.rod(at + out * .006 - side * r * .8, at + out * .008 - side * r * .0, r * .13, r * .1, dark(c, .85), 4)
        elif kind == "round":
            m.gem(at, r * 1.15, c, axis=out, h=.016, n=9); m.gem(at + out * .012, r * .62, dark(c, .62), axis=out, h=.008, n=8); m.gem(at + out * .017, r * .34, light(c, .25), axis=out, h=.010, n=6)
        elif kind == "diamond":
            m.gem(at, r * 1.2, c, axis=out, h=.014, n=8); b = at + out * .016
            q = [b + up * r * .8, b + side * r * .6, b - up * r * .8, b - side * r * .6]; t = b + out * .012
            m.solid([([q[i], q[(i + 1) % 4], t], "#a8402f" if i % 2 else "#8a3226") for i in range(4)] + [(q, "#8a3226")])

    def strap(f, c, a, b, w=.036, off=.02, n=9, part="chest", studs=None, buckle=None, surf=None, tck=.007, via=None):
        """a strap laid on the body from (angle, height) to (angle, height), the front way round"""
        su = surf or f.body; m = f.m.on(part); P = []
        for i in range(n + 1):
            u = i / n; d = lerp(a[0], b[0], u); z = lerp(a[1], b[1], u); P.append((su.p(d, z, off), su.n(d, z), d))
        G = []
        for i, (p, nn, d) in enumerate(P):
            t = (P[min(i + 1, n)][0] - P[max(i - 1, 0)][0]).normalized(); sd = nn.cross(t).normalized()
            G.append([p - sd * w / 2, p + nn * .003, p + sd * w / 2])
        m.sheet(G, tck, lambda i, j: c if (i // 2) % 2 else dark(c, .93), away=lambda p: V((p.x, p.y, 0)), k=.04)
        if studs:
            for i in range(1, n, 2): m.gem(P[i][0] + P[i][1] * .004, .0065, studs, axis=P[i][1], n=5)
        if buckle:
            i = int(n * buckle[0]); f.buckle(P[i][0] + P[i][1] * .008, P[i][2], "square", buckle[1], buckle[2] if len(buckle) > 2 else BRASS)

    def pouch(f, c, deg, z=None, w=.075, h=.085, d=.042, off=.036, part="hips", stud=BRASS, flap=None):
        w *= f.thin; h *= .5 + .5 * f.thin; d *= f.thin
        s, m = f.s, f.m; z = z or s.waist - .035; at = f.body.p(deg, max(z, s.hipz), off + d / 2); at.z = z
        n = f.body.n(deg, max(z, s.hipz)); side = V((-n.y, n.x, 0)); r = Matrix((side, n * -1, V((0, 0, 1)))).transposed()
        if r.determinant() < 0: r = Matrix((-side, n * -1, V((0, 0, 1)))).transposed()
        m.on(part).box((w, d, h), at, c, taper=(.86, .8), rot=r)
        m.box((w * 1.04, d * 1.16, h * .42), at + V((0, 0, h * .34)) + n * .003, flap or dark(c, .8), taper=(.86, .72), rot=r)
        if stud: m.gem(at + n * (d * .58) + V((0, 0, h * .14)), .009, stud, axis=n, n=6)

    # ───────── tools and arms ─────────
    def grip(f, side="R", pitch=0, roll=0):
        """the closed hand's middle: a frame whose Z runs along what it holds (forward)"""
        s = f.s; k0 = 1 if f.kind in ("man", "big") else .84; p = s.pivots()["farm" + side]; sx = -1 if side == "R" else 1
        o = p + V((-sx * .016 * k0, 0, -s.fa + .075 * k0 - .102 * k0))
        return Matrix.Translation(o) @ Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))) @ Matrix.Rotation(math.radians(pitch), 4, 'X') @ Matrix.Rotation(math.radians(roll), 4, 'Z')

    def hang(f, part, at, d, up=(0, -1, 0)):
        """a frame at `at` whose Z points along `d`"""
        z = V(d).normalized(); y = V(up); y = (y - z * y.dot(z)).normalized(); x = y.cross(z)
        return Matrix.Translation(V(at)) @ Matrix((x, y, z)).transposed().to_4x4()

    def sword(f, part, xf, L=.78, w=.052, blade="#c3cbd0", hilt=BRASS, grip="#4a2e1e", gl=.13, guard=.17, notch=False, sheath=None):
        m = f.m.on(part, xf); q = lambda x, y, z: V((x, y, z))
        m.tube([(0, 0, -gl * .62), (0, 0, 0), (0, 0, gl * .42)], [.014, .017, .015], grip, n=6)
        m.gem((0, 0, -gl * .68), .024, hilt, axis=(0, 0, -1), h=.026, n=6); m.gem((0, 0, -gl * .66), .024, dark(hilt, .85), axis=(0, 0, 1), h=.014, n=6)
        z0 = gl * .45
        m.loft([[q(-guard / 2, -.010, z0 + .012), q(-guard / 2, .010, z0 + .012), q(-guard / 2, .010, z0 + .030), q(-guard / 2, -.010, z0 + .030)], [q(0, -.017, z0 - .008), q(0, .017, z0 - .008), q(0, .017, z0 + .026), q(0, -.017, z0 + .026)], [q(guard / 2, -.010, z0 + .012), q(guard / 2, .010, z0 + .012), q(guard / 2, .010, z0 + .030), q(guard / 2, -.010, z0 + .030)]], hilt)
        if sheath:
            R = [[q(-w * .62 * k, 0, z), q(0, -.016 * k, z), q(w * .62 * k, 0, z), q(0, .016 * k, z)] for z, k in ((z0 + .02, 1.05), (z0 + L * .5, 1), (z0 + L * .93, .8), (z0 + L, .2))]
            m.loft(R, lambda i, j: sheath if i < 2 else hilt, tri=False); return
        lc, dc = light(blade, .25), dark(blade, .74)
        R = [[q(-w / 2 * k, 0, z), q(0, -.0075 * k, z), q(w / 2 * k, 0, z), q(0, .0075 * k, z)] for z, k in ((z0 + .02, 1), (z0 + L * .45, .92), (z0 + L * .86, .80), (z0 + L, .03))]
        m.loft(R, lambda i, j: (lc, dc, blade, dc)[j], tri=False, k=.03)

    def axe(f, part, xf, L=.72, head=1.0, c="#7e8a93", haft="#6b4226", two=False, back=.30, thick=1.0):
        m = f.m.on(part, xf)
        m.tube([(0, 0, -L * back), (0, .006, L * .2), (0, 0, L * (1 - back))], [.015 * thick, .017 * thick, .016 * thick], haft, n=6)
        m.gem((0, 0, -L * back), .021 * thick, c, axis=(0, 0, -1), h=.02 * thick, n=6)
        z = L * (1 - back) - .06; h = head
        for sx in ((1, -1) if two else (1,)):
            O = [(.0, .036), (.045, .030), (.10, .058), (.135, .085), (.150, .010), (.132, -.075), (.092, -.050), (.045, -.026), (0, -.034)]; mid = []
            F = []; pts = lambda d, e: [V((sx * x * h, d * (1 - min(1, x / .15)) + (0 if x < .13 else 0) + e, z + y * h)) for x, y in O]
            A, B = pts(-.020, 0), pts(.020, 0)
            edge = light(c, .45)
            I = [V((sx * x * h * .82, 0, z + y * h * .84)) for x, y in O]
            ia, ib = [V((p.x, -.013, p.z)) for p in I], [V((p.x, .013, p.z)) for p in I]; n = len(O)
            for i in range(n):
                j = (i + 1) % n; col = edge if O[i][0] > .09 and O[j][0] > .09 else c
                F += [([A[i], A[j], ia[j], ia[i]], col), ([B[i], B[j], ib[j], ib[i]], col), ([A[i], A[j], B[j], B[i]], col)]
            F += [(ia, dark(c, .82)), (ib, dark(c, .82))]
            m.solid(F, .04)
        m.box((.050, .046, .085 * h), (0, 0, z), dark(c, .75))

    def shield(f, part, xf, r=.31, c=("#7a4526", "#68391f"), rim="#8b959c", boss="#aab3b8", cross=True, n=14):
        m = f.m.on(part, xf); q = lambda a, rr, z: V((math.cos(a) * rr, math.sin(a) * rr, z)); F = []
        A = [2 * math.pi * j / n for j in range(n + 1)]; dome = lambda rr: .045 * (1 - (rr / r) ** 2)
        for i in range(n):
            a, b = A[i], A[i + 1]; cc = c[(i // 2) % 2]
            for r0, r1 in ((.06, r * .55), (r * .55, r * .93)):
                k = m.tint(cc if r0 < .1 else light(cc, .05), .06)
                F.append(([q(a, r0, dome(r0)), q(a, r1, dome(r1)), q(b, r1, dome(r1)), q(b, r0, dome(r0))], k)); F.append(([q(a, r0, dome(r0) - .016), q(a, r1, dome(r1) - .016), q(b, r1, dome(r1) - .016), q(b, r0, dome(r0) - .016)], dark(k, .7)))
        for p, k in F: m.poly(p if p[0].z > -1 else p, k, raw=True)
        R = []
        for a in A: R.append([q(a, r * .91, .004), q(a, r * .92, .022), q(a, r, .016), q(a, r, -.020), q(a, r * .91, -.020)])
        m.loft(R, lambda i, j: rim if i % 2 else dark(rim, .86), cap=(False, False))
        if cross:
            for k in range(4):
                a = math.pi / 2 * k + .0; d = q(a, 1, 0); w = q(a + math.pi / 2, .017, 0)
                m.loft([[d * rr + w + V((0, 0, dome(rr) - .004)), d * rr - w + V((0, 0, dome(rr) - .004)), d * rr - w + V((0, 0, dome(rr) + .010)), d * rr + w + V((0, 0, dome(rr) + .010))] for rr in (.05, r * .5, r * .93)], dark(rim, .9))
                for rr in (.14, .22): m.gem(d * (rr * r / .31) + V((0, 0, dome(rr) + .009)), .009, light(rim, .3), axis=(0, 0, 1), n=5)
        m.gem((0, 0, .044), .072, boss, axis=(0, 0, 1), h=.052, n=8)

    def dagger(f, part, xf, L=.2, sheath=None): f.sword(part, xf, L=L, w=.036, gl=.10, guard=.075, sheath=sheath)

    def quiver(f, at, d, c, n=7, fl=("#d9d2c0", "#8f3a2c"), part="chest", L=.46, r=.052, trim=BRASS):
        xf = f.hang(part, at, d); m = f.m.on(part, xf)
        m.loft([[V((math.cos(a) * k, math.sin(a) * k * .8, z)) for a in (2 * math.pi * j / 8 for j in range(8))] for z, k in ((0, r * .72), (L * .5, r * .9), (L, r * 1.08))], lambda i, j: c if (i + j) % 2 else dark(c, .85))
        for z in (L * .12, L * .9): m.loft([[V((math.cos(a) * k, math.sin(a) * k * .8, zz)) for a in (2 * math.pi * j / 8 for j in range(8))] for zz, k in ((z, r * (.80 + .3 * z / L)), (z + .03, r * (.83 + .3 * z / L)))], trim)
        for i in range(n):
            a = 2 * math.pi * i / n; o = V((math.cos(a) * r * .62, math.sin(a) * r * .5, 0)) if i else V((0, 0, 0)); tl = m.rng.uniform(.10, .19); t = V((o.x * 2.1, o.y * 1.8, L + tl))
            m.rod(o + V((0, 0, L * .8)), t, .0045, .0045, "#8a6338", 4); u = (t - o - V((0, 0, L * .8))).normalized()
            for k in range(3):
                b = 2 * math.pi * k / 3 + a; w = V((math.cos(b), math.sin(b), 0)) * .024; col = fl[i % len(fl)]
                P = [t - u * .085, t - u * .068 + w, t - u * .004 + w * 1.05, t]; m.poly(P, col); m.poly(list(reversed(P)), col)

    def bow(f, part, xf, H=1.25, c="#6e452a", deep=.26):
        m = f.m.on(part, xf); P, R = [], []
        for i in range(13):
            t = lerp(-1, 1, i / 12); a = abs(t); y = -deep * (1 - a ** 1.7) + (.055 * max(0, a - .82) / .18 * -1)
            P.append((0, y + deep, t * H / 2)); R.append(.021 - .013 * a if a > .1 else .017)
        m.tube(P, R, c, n=6, up=(1, 0, 0), flat=1.0)
        for sg in (-1, 1):
            m.box((.036, .075, .070), (0, -.004 + deep * .115, sg * H * .16), dark(c, .85), taper=(.6, .3)); m.box((.026, .050, .045), (0, deep * .60, sg * H * .36), dark(c, .85), taper=(.6, .3))
        m.tube([(0, deep - .046, -H / 2 + .02), (0, deep - .046, H / 2 - .02)], [.0028, .0028], "#e8dfca", n=4); m.tube([(0, -.002, -.06), (0, -.002, .06)], [.024, .024], dark(c, .62), n=6)

    def roll(f, at, L=.44, r=.075, c=("#5a3824", "#b98a4a"), part="chest", axis=(1, 0, 0)):
        xf = f.hang(part, at, axis); m = f.m.on(part, xf); n = 8; K = 9
        m.loft([[V((math.cos(2 * math.pi * j / n) * r, math.sin(2 * math.pi * j / n) * r, lerp(-L / 2, L / 2, i / K))) for j in range(n)] for i in range(K + 1)], lambda i, j: c[i % 2], tri=False)
        for sg in (-1, 1):
            z = sg * (L / 2 + .002)
            for k, q in ((.74, dark(c[0], .55)), (.52, light(c[0], .12)), (.30, dark(c[0], .5))): z += sg * .002; m.poly([V((math.cos(2 * math.pi * j / n) * r * k, math.sin(2 * math.pi * j / n) * r * k, z)) for j in range(n)][::sg], q)

    def book(f, part, xf, c, size=(.16, .045, .21)):
        m = f.m.on(part, xf); x, y, z = size
        m.box((x * .94, y * .74, z * .94), (.004, 0, 0), "#e3d6b4"); 
        for s_ in (-1, 1): m.box((x, y * .16, z), (0, s_ * y * .44, 0), c)
        m.box((y * .16, y, z), (-x / 2, 0, 0), dark(c, .8))

    # ───────── the picture ─────────
    def matrices(f):
        P = f.s.pivots(); D = f.pose; M = {}
        def rot(e): return Matrix.Rotation(math.radians(e[2]), 4, "Z") @ Matrix.Rotation(math.radians(e[1]), 4, "Y") @ Matrix.Rotation(math.radians(e[0]), 4, "X")
        for p in PARTS:
            e = D.get(p, (0, 0, 0)); r = rot(e) if not p.startswith("farm") else Matrix.Rotation(math.radians(e[3] if len(e) > 3 else 0), 4, "Z") @ Matrix.Rotation(math.radians(e[1]), 4, "Y") @ Matrix.Rotation(math.radians(e[0]), 4, "X") @ Matrix.Rotation(math.radians(e[2]), 4, "Z")
            L = Matrix.Translation(P[p]) @ r @ Matrix.Translation(-P[p])
            M[p] = (M[PARENT[p]] if PARENT[p] else Matrix.Translation((0, 0, f.lift))) @ L
        return M

    def tris(f): return sum(len(p) - 2 for _, p, _ in f.m.faces)

    def build(f, posed=True, shade=.62):
        """one Blender mesh of the whole figure, its colours on the faces"""
        import bpy
        k = getattr(f, "size", 1.0); M = f.matrices() if posed else {p: Matrix.Identity(4) for p in PARTS}; vs, fs, cs = [], [], []
        if posed:  # stand it on the ground, whatever the legs are doing
            low = min((q.z for p, pts, _ in f.m.faces if isinstance(p, str) and p.startswith("shin") for q in placed(M, p, pts)), default=0); D = Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -low)); M = {p: D @ x for p, x in M.items()}
        for part, pts, c in f.m.faces:
            fs.append(tuple(range(len(vs), len(vs) + len(pts)))); vs += [tuple(p) for p in placed(M, part, pts)]; cs.append(relief(part, pts, c) if shade else c)
        if shade: cs = painted(vs, fs, cs, soft=[p == "head" or i in f.m.calm for i, (p, _, _) in enumerate(f.m.faces)])
        me = bpy.data.meshes.new(f.name); me.from_pydata(vs, [], fs); me.update()
        at = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER"); lin = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4; buf = []
        for p, c in zip(me.polygons, cs): buf += [lin(c[0]), lin(c[1]), lin(c[2]), 1.0] * len(p.vertices)
        at.data.foreach_set("color", buf); me.polygons.foreach_set("use_smooth", [False] * len(me.polygons))
        return me


def relief(part, pts, c, k=.13):
    """a plane's own tone, from the way it faces on the resting body, so that the planes part from each other in any light: on a limb the outer ones are
    lighter and the inner ones darker, on the trunk and the head the front and back are lighter than the sides"""
    p = [V(q) for q in pts]; n = V((0, 0, 0)); q = part if isinstance(part, str) else next((b if isinstance(b, str) else b[1] for b in part if b != "chest"), "chest")
    for i in range(1, len(p) - 1): n += (p[i] - p[0]).cross(p[i + 1] - p[0])
    if n.length < 1e-12: return c
    n.normalize(); limb = q[:4] in ("uarm", "farm", "thig", "shin"); w = n.x * (1 if q[-1] == "L" else -1) * k - .03 - .03 * n.y if limb else (.35 - abs(n.x)) * k * (.5 if q == "head" else .8)
    return tuple(min(1, v * (1 + w + (.05 * n.z if limb else .09 * n.z))) for v in c)


def painted(vs, fs, cs, reach=.20, deep=.62, soft=None):
    """the shade painted into the colours: every facet darkened by how much of the open air near it is taken up by the rest"""
    from mathutils.bvhtree import BVHTree
    P = [V(v) for v in vs]; T = BVHTree.FromPolygons(P, fs); D = []; out = []
    for i in range(16): z = (i + .5) / 16; a = i * 2.39996; r = math.sqrt(1 - z * z); D.append(V((r * math.cos(a), r * math.sin(a), z)))
    for w, (q, c) in enumerate(zip(fs, cs)):
        p = [P[i] for i in q]; mid = sum(p, V((0, 0, 0))) / len(p); n = V((0, 0, 0))
        for i in range(1, len(p) - 1): n += (p[i] - p[0]).cross(p[i + 1] - p[0])
        if n.length < 1e-12: out.append(c); continue
        n.normalize(); R = V((0, 0, 1)).rotation_difference(n); hit = 0
        for d in D:
            d = R @ d; h = T.ray_cast(mid + n * .0015, d, reach)
            if h[0] is not None and h[3] > .010: hit += 1 - .6 * h[3] / reach
        c = tuple(v ** 1.10 for v in c); k = 1 - deep * (.40 if soft and soft[w] else 1) * (hit / 16) ** .85; k *= 1 + .06 * n.z  # (and the tops a little lighter than the undersides)
        out.append((c[0] * k ** .92, c[1] * k, c[2] * k ** .97))
    return [tuple(max(0, min(1, v)) for v in c) for c in out]


def stand(f, arms=16, bend=20, wide=5, turn=16, twist=0, R=None, L=None, head=(0, 0, 0), step=0, free="L", ease=1.0, yaw=7, lean=0):
    """an easy standing pose: arms a little out and bent, feet apart. R, L: (out, forward, elbow bend, twist[, forearm turned out])"""
    r, l = (tuple([q[0] * (.70 if q[2] < 60 else 1)]) + tuple(q[1:]) for q in (R or (arms, 0, bend, twist), L or (arms, 0, bend, twist))); wide += 1.5
    f.pose = {"uarmR": (-r[1], r[0], 0), "farmR": (-r[2], -r[0] * (r[2] > 60), -r[3], -(r[4] if len(r) > 4 else 0)), "uarmL": (-l[1], -l[0], 0), "farmL": (-l[2], l[0] * (l[2] > 60), l[3], (l[4] if len(l) > 4 else 0)),
              "thighR": (-step, wide, -turn), "shinR": (step * .6, -wide * .6, 0), "thighL": (step, -wide, turn), "shinL": (step * .4 if step else 0, wide * .6, 0), "head": (head[0] - lean * .6, head[1], head[2] + yaw * .5 * (1 if free == "L" else -1)), "chest": (lean, 0, -yaw * (1 if free == "L" else -1))}
    # the weight on one leg; the other a little forward, its knee bent and its foot turned out
    if not step:
        s = 1 if free == "L" else -1; o = "R" if free == "L" else "L"; t, k = f.pose["thigh" + free], f.pose["shin" + free]
        f.pose["thigh" + free] = (t[0] - 5 * ease, t[1] * (1 + .15 * ease), t[2] + s * 16 * ease); f.pose["shin" + free] = (k[0] + 5 * ease, k[1] * (1 + .15 * ease), 0)
        t = f.pose["thigh" + o]; f.pose["thigh" + o] = (t[0] + 3 * ease, t[1] * .8, t[2]); f.pose["shin" + o] = (-3 * ease, f.pose["shin" + o][1] * .8, 0)
    a = math.radians(wide); f.lift = -(1 - math.cos(a)) * f.s.hipz * .9
