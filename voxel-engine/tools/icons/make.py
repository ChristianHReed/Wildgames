"""Makes The Realm's icon font from map.txt, own.txt and colours.txt: game/icons.woff2, and game/icons.json (emoji or name: its character).

    pip install fonttools brotli skia-pathops
    npm install @phosphor-icons/core            (anywhere; pass its folder)
    python3 tools/icons/make.py <...>/node_modules/@phosphor-icons/core

Phosphor Icons (https://phosphoricons.com) are MIT, (c) Phosphor Icons. The icons in own.txt were drawn for this game.
The characters are private ones in plane 15, where no font of the system has anything, so nothing else can stand in for them.
"""
import json, re, sys
from pathlib import Path
import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.transform import Transform
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import SVGPath, parse_path

HERE = Path(__file__).parent; GAME = HERE.parent.parent / "game"; CORE = Path(sys.argv[1])
UPM, BOX, WIDE, LOW, FIRST = 1000, 1060, 1130, -170, 0xF5000
EDGE = 0.7   # how wide the dark edge is, on the 24 by 24 grid


def path(d):
    p = pathops.Path(); parse_path(d, p.getPen(glyphSet=None)); return p


def ring(n):
    x, y, rx, *r = n; ry = r[0] if r else rx
    return f"M{x - rx} {y}A{rx} {ry} 0 1 1 {x + rx} {y}A{rx} {ry} 0 1 1 {x - rx} {y}Z"


def own(steps):
    out = pathops.Path()
    for st in steps.split(" | "):
        kind, d = st.strip().split(" ", 1); cut = kind[0] == "-"; kind = kind.lstrip("-")
        p = path(ring([float(v) for v in d.split()]) if kind == "c" else d)
        if kind[0] == "s": p.stroke(float(kind[1:]), pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
        p.convertConicsToQuads(); p.simplify(fix_winding=True)
        out = pathops.op(out, p, pathops.PathOp.DIFFERENCE if cut else pathops.PathOp.UNION)
    return out, 24


def phosphor(name, weight):
    p = pathops.Path(); f = CORE / "assets" / weight / (f"{name}.svg" if weight == "regular" else f"{name}-{weight}.svg")
    svg = SVGPath.fromstring(re.sub(r'<rect width="256" height="256" fill="none"/>', "", f.read_text()).encode()); svg.draw(p.getPen(glyphSet=None))
    p.convertConicsToQuads(); p.simplify(fix_winding=True); return p, 256


drawn = dict(l.rstrip("\n").split(": ", 1) for l in (HERE / "own.txt").open() if l[0] != "#")
WEIGHT = {"ph": "fill", "ph-r": "regular", "ph-b": "bold"}
table, chars, order, layers, colours = {}, {}, [".notdef"], {}, []
# (a character once given stays: a friend's page or an old save may hold it)
kept = {e: ord(c) for e, c in json.loads((GAME / "icons.json").read_text()).items()} if (GAME / "icons.json").exists() else {}
code = max(kept.values(), default=FIRST - 1) + 1
strings = {".notdef": T2CharStringPen(WIDE, None).getCharString()}


shapes = {}


def shape(icon):
    """the icon's outline, on the 24 by 24 grid"""
    if icon not in shapes:
        where, _, name = icon.rpartition(":")
        p, size = phosphor(name, WEIGHT[where]) if where else own(drawn[icon])
        shapes[icon] = moved(p, Transform(24 / size, 0, 0, 24 / size, 0, 0))
    return shapes[icon]


def moved(p, t):
    q = pathops.Path(); p.draw(TransformPen(q.getPen(glyphSet=None), t)); return q


def solid(p):
    """without its holes"""
    q = pathops.Path()
    for c in p.contours: q = pathops.op(q, pathops.op(c, c, pathops.PathOp.UNION), pathops.PathOp.UNION)
    return q


def edged(p):
    """a little wider all round"""
    q = pathops.Path(p); q.stroke(2 * EDGE, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4); q.convertConicsToQuads(); q.simplify(fix_winding=True)
    return pathops.op(q, p, pathops.PathOp.UNION)


def area(points):
    n = [float(v) for v in points.split(",")]
    if len(n) == 4: n = [n[0], n[1], n[2], n[1], n[2], n[3], n[0], n[3]]
    return path("M" + "L".join(f"{x} {y}" for x, y in zip(n[::2], n[1::2])) + "Z")


def dark(c, by=0.3): return "".join(f"{round(int(c[i:i + 2], 16) * by):02x}" for i in (0, 2, 4))


def glyph(name, p):
    g = "i_" + re.sub(r"\W", lambda m: f"_{ord(m[0]):x}_", name)
    if g in strings: return g
    k = BOX / 24; pen = T2CharStringPen(WIDE, None)
    p.draw(TransformPen(pen, Transform(k, 0, 0, -k, (WIDE - BOX) / 2, LOW + BOX)))
    order.append(g); strings[g] = pen.getCharString(); return g


def painted(name, stack):
    """a glyph in colours: the shapes, one over the other"""
    base = glyph(name + "/plain", stack[-1][1] if len(stack) == 1 else stack[0][1])   # (where a font's colours don't show, its silhouette)
    for c, _ in stack:
        if c not in colours: colours.append(c)
    layers[base] = [(glyph(f"{name}/{i}", p), colours.index(c)) for i, (c, p) in enumerate(stack)]; return base


def coloured(name, icon, how):
    p, fill = shape(icon), how[0][1:]; full = solid(p)
    inner = next((h[1:] for h in how if h[0] == "~"), dark(fill, 0.4))
    stack = [(dark(fill), edged(full)), (inner, pathops.op(full, p, pathops.PathOp.DIFFERENCE)), (fill, p)]
    for h in how[1:]:
        if h[0] == "#": c, at = h[1:].split("@"); stack.append((c, pathops.op(p, area(at), pathops.PathOp.INTERSECTION)))
    empty = [h for h, (_, q) in zip(["edge", "holes", *how], stack) if not list(q.segments)]
    if any(h not in ("edge", "holes") for h in empty): sys.exit(f"colours.txt: {name} has nothing at {empty}")
    return painted(name, [(c, q) for c, q in stack if list(q.segments)])


def named(name, g):
    global code
    if name in table: sys.exit(f"{name} is there twice")
    c = kept.get(name)
    if c is None: c = code; code += 1
    table[name] = chr(c); chars[c] = g


paint = {k: how for k, *how in (l.split() for l in (HERE / "colours.txt").open() if l.strip() and not l.startswith("# "))}
used = set()
# (a character for each emoji, also where two share a drawing: the game may tell them apart)
rows = [l.split() for l in (HERE / "map.txt").open() if l[0] != "#" and l.strip()]
for icon, *emojis in rows + [[i] for i in drawn if not any(r[0] == i for r in rows)]:
    if "#" in icon:   # a swatch: its colours are the point of it
        parts = [p.split("#") for p in icon.split("/")]
        g = painted(icon, [("7d7468", edged(shape(parts[0][0]))), *((c, shape(i)) for i, c in parts)])
    else:
        if icon in paint: used.add(icon)
        g = coloured(icon, icon, paint[icon]) if icon in paint else glyph(icon, shape(icon))
        where, _, name = icon.rpartition(":"); named(name + ("-line" if where == "ph-r" else ""), g)
    for e in emojis:
        if e in paint: used.add(e)
        named(e, coloured(e, icon, paint[e]) if e in paint else g)
if set(paint) - used: sys.exit(f"colours.txt: nothing is called {set(paint) - used}")

fb = FontBuilder(UPM, isTTF=False); fb.setupGlyphOrder(order); fb.setupCharacterMap(chars)
fb.setupCFF("GameIcons", {"FullName": "Game Icons"}, strings, {})
fb.setupHorizontalMetrics({g: (WIDE, 0) for g in order}); fb.setupHorizontalHeader(ascent=930, descent=-220)
fb.setupNameTable({"familyName": "Game Icons", "styleName": "Regular"}); fb.setupOS2(sTypoAscender=930, sTypoDescender=-220, usWinAscent=930, usWinDescent=220); fb.setupPost()
fb.setupCOLR(layers, version=0); fb.setupCPAL([[tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,) for c in colours]])
fb.font.flavor = "woff2"; fb.save(GAME / "icons.woff2")
(GAME / "icons.json").write_text(json.dumps({**{e: chr(c) for e, c in kept.items()}, **table}, indent=0) + "\n")
print(f"{len(set(chars.values()))} icons for {len(table)} names and emojis, {(GAME / 'icons.woff2').stat().st_size / 1024:.0f} kB")
