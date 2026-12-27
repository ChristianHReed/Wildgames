"""Makes The Realm's icon font from map.txt and own.txt: game/icons.woff2, and game/icons.json (emoji or name: its character).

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


def glyph(icon):
    """the icon's glyph, drawn the first time it is asked for"""
    g = "i_" + re.sub(r"\W", "_", icon)
    if g in strings: return g
    where, _, name = icon.rpartition(":")
    p, size = phosphor(name, WEIGHT[where]) if where else own(drawn[icon])
    k = BOX / size; pen = T2CharStringPen(WIDE, None)
    p.draw(TransformPen(pen, Transform(k, 0, 0, -k, (WIDE - BOX) / 2, LOW + BOX)))
    order.append(g); strings[g] = pen.getCharString(); return g


def named(name, g):
    global code
    if name in table: sys.exit(f"{name} is there twice")
    c = kept.get(name)
    if c is None: c = code; code += 1
    table[name] = chr(c); chars[c] = g


# (a character for each emoji, also where two share a drawing: the game may tell them apart)
rows = [l.split() for l in (HERE / "map.txt").open() if l[0] != "#" and l.strip()]
for icon, *emojis in rows + [[i] for i in drawn if not any(r[0] == i for r in rows)]:
    parts = [p.split("#") for p in icon.split("/")]
    g = glyph(parts[0][0])
    if len(parts[0]) > 1:
        base = g + "_" + "_".join(c for _, c in parts); strings[base] = strings[g]; order.append(base)
        for _, c in parts:
            if c not in colours: colours.append(c)
        layers[base] = [(glyph(i), colours.index(c)) for i, c in parts]; g = base
    else:
        where, _, name = icon.rpartition(":"); named(name + ("-line" if where == "ph-r" else ""), g)
    for e in emojis: named(e, g)

fb = FontBuilder(UPM, isTTF=False); fb.setupGlyphOrder(order); fb.setupCharacterMap(chars)
fb.setupCFF("GameIcons", {"FullName": "Game Icons"}, strings, {})
fb.setupHorizontalMetrics({g: (WIDE, 0) for g in order}); fb.setupHorizontalHeader(ascent=930, descent=-220)
fb.setupNameTable({"familyName": "Game Icons", "styleName": "Regular"}); fb.setupOS2(sTypoAscender=930, sTypoDescender=-220, usWinAscent=930, usWinDescent=220); fb.setupPost()
fb.setupCOLR(layers, version=0); fb.setupCPAL([[tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,) for c in colours]])
fb.font.flavor = "woff2"; fb.save(GAME / "icons.woff2")
(GAME / "icons.json").write_text(json.dumps({**{e: chr(c) for e, c in kept.items()}, **table}, indent=0) + "\n")
print(f"{len(order) - 1} icons for {len(table)} names and emojis, {(GAME / 'icons.woff2').stat().st_size / 1024:.0f} kB")
