"""Rebuild the Piñata logo files: python build_logo.py [brand_dir] [favicon_path]

Needs fontTools and macOS, whose Avenir Next Demi Bold is outlined into the wordmark and whose sips draws the PNG.
"""
import math
import subprocess
import sys
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTCollection

HERE = Path(__file__).resolve().parent
BRAND = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
FAVICON = Path(sys.argv[2]) if len(sys.argv) > 2 else HERE.parent.parent / "web" / "public" / "favicon.svg"

INK = "#13202E"
WHITE = "#FFFFFF"
COLORS = ["#FF7A1A", "#F0306A", "#FFC21A", "#7B3FE4", "#1FD3D9"]
STROKE = 18
FAVICON_STROKE = 24
CENTERLINE = "M6 30 C18 6 36 6 50 20 S82 34 94 10"
CUBICS = [((6, 30), (18, 6), (36, 6), (50, 20)), ((50, 20), (64, 34), (82, 34), (94, 10))]

FONT_FILE = "/System/Library/Fonts/Avenir Next.ttc"
FONT_INDEX = 2  # Demi Bold in Apple's collection
FONT_SIZE = 44
TEXT = "pinata"
GAP_EM = 12 / 44

TILDE_BOX = (-6, -6, 112, 52)
TILDE_BOTTOM = 39
ICON_VIEW = (-4, 0, 108, 40)


def fmt(v):
    return f"{v:.2f}".rstrip("0").rstrip(".")


def svg(view, body, title="Pinata"):
    x, y, w, h = view
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{fmt(x)} {fmt(y)} {fmt(w)} {fmt(h)}" '
            f'role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n')


def point(c, t):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = c
    u = 1 - t
    return (u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3,
            u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def split(c, t):
    p0, p1, p2, p3 = c
    a, b, cc = lerp(p0, p1, t), lerp(p1, p2, t), lerp(p2, p3, t)
    d, e = lerp(a, b, t), lerp(b, cc, t)
    f = lerp(d, e, t)
    return (p0, a, d, f), (f, e, cc, p3)


def sub(c, t0, t1):
    _, right = split(c, t0)
    if t1 >= 1:
        return right
    left, _ = split(right, (t1 - t0) / (1 - t0))
    return left


def arc_table(c, n=2000):
    pts = [point(c, i / n) for i in range(n + 1)]
    acc = [0.0]
    for a, b in zip(pts, pts[1:]):
        acc.append(acc[-1] + math.dist(a, b))
    return acc


TABLES = [arc_table(c) for c in CUBICS]
LENGTHS = [t[-1] for t in TABLES]
TOTAL = sum(LENGTHS)


def locate(s):
    for i, (table, length) in enumerate(zip(TABLES, LENGTHS)):
        if s <= length + 1e-9 or i == len(TABLES) - 1:
            n = len(table) - 1
            j = min(range(n + 1), key=lambda k: abs(table[k] - s))
            return i, j / n
        s -= length


def segment_path(s0, s1):
    (i0, t0), (i1, t1) = locate(s0), locate(s1)
    pieces = [sub(CUBICS[i0], t0, t1)] if i0 == i1 else [sub(CUBICS[i0], t0, 1), sub(CUBICS[i1], 0, t1)]
    d = f"M{fmt(pieces[0][0][0])} {fmt(pieces[0][0][1])}"
    for p in pieces:
        d += " C" + " ".join(f"{fmt(x)} {fmt(y)}" for x, y in p[1:])
    return d


def tilde_mono(color):
    return f'<path d="{CENTERLINE}" fill="none" stroke="{color}" stroke-width="{STROKE}" stroke-linecap="round"/>'


def tilde_segments(stroke):
    """Straight color joins; used where the S-curve cuts are too small to see."""
    r = stroke / 2
    parts = [f'<circle cx="6" cy="30" r="{r}" fill="{COLORS[0]}"/>',
             f'<circle cx="94" cy="10" r="{r}" fill="{COLORS[-1]}"/>']
    step = TOTAL / len(COLORS)
    for k, color in enumerate(COLORS):
        # each band overlaps the next a little so no hairline gap shows between colors
        end = min(TOTAL, (k + 1) * step + 0.4)
        parts.append(f'<path d="{segment_path(k * step, end)}" fill="none" stroke="{color}" stroke-width="{stroke}"/>')
    return "".join(parts)


R = STROKE / 2
S_CURVE_AMP = 2.4
S_CURVE_POINTS = 25


def at(s):
    i, t = locate(min(max(s, 0), TOTAL))
    p = point(CUBICS[i], t)
    q = point(CUBICS[i], min(t + 1e-3, 1)) if t < 1 else p
    o = point(CUBICS[i], max(t - 1e-3, 0))
    dx, dy = q[0] - o[0], q[1] - o[1]
    n = math.hypot(dx, dy)
    tx, ty = dx / n, dy / n
    return p, (tx, ty), (-ty, tx)


def edge(s, side):
    p, _, nrm = at(s)
    return (p[0] + nrm[0] * R * side, p[1] + nrm[1] * R * side)


def rail(s0, s1, side, steps=24):
    return [edge(s0 + (s1 - s0) * i / steps, side) for i in range(steps + 1)]


def s_curve(f):
    return S_CURVE_AMP * math.sin(math.pi * (1 - f)) if f * f < 1 else 0


def join(s, from_side):
    p, tan, nrm = at(s)
    pts = []
    for i in range(S_CURVE_POINTS):
        f = from_side * (1 - 2 * i / (S_CURVE_POINTS - 1))
        shift = s_curve(f)
        pts.append((p[0] + nrm[0] * R * f + tan[0] * shift, p[1] + nrm[1] * R * f + tan[1] * shift))
    return pts


def cap(s, from_side, direction):
    p, tan, nrm = at(s)
    base = math.atan2(nrm[1] * from_side, nrm[0] * from_side)
    pts = []
    for i in range(1, 16):
        a = base + direction * math.pi * i / 16
        pts.append((p[0] + R * math.cos(a), p[1] + R * math.sin(a)))
    return pts


def band(k):
    step = TOTAL / len(COLORS)
    s0, s1 = k * step, (k + 1) * step
    pts = rail(s0, s1, +1)
    pts += cap(s1, +1, -1) if k == len(COLORS) - 1 else join(s1, +1)[1:-1]
    pts += rail(s1, s0, -1)
    pts += cap(s0, -1, -1) if k == 0 else join(s0, -1)[1:-1]
    return "M" + " L".join(f"{fmt(x)} {fmt(y)}" for x, y in pts) + " Z"


def tilde_s_curve():
    # a hairline stroke in each band's own color hides antialiasing seams between bands
    return "".join(f'<path d="{band(k)}" fill="{c}" stroke="{c}" stroke-width="0.5" stroke-linejoin="round"/>'
                   for k, c in enumerate(COLORS))


font = TTCollection(FONT_FILE).fonts[FONT_INDEX]
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()
scale = FONT_SIZE / font["head"].unitsPerEm


def kerning(left, right):
    gpos = font["GPOS"].table if "GPOS" in font else None
    if not gpos:
        return 0
    total = 0
    for lookup in gpos.LookupList.Lookup:
        if lookup.LookupType != 2:
            continue
        for st in lookup.SubTable:
            if left not in st.Coverage.glyphs:
                continue
            if st.Format == 1:
                ps = st.PairSet[st.Coverage.glyphs.index(left)]
                for rec in ps.PairValueRecord:
                    if rec.SecondGlyph == right and rec.Value1:
                        total += getattr(rec.Value1, "XAdvance", 0) or 0
            elif st.Format == 2:
                c1 = st.ClassDef1.classDefs.get(left, 0)
                c2 = st.ClassDef2.classDefs.get(right, 0)
                v = st.Class1Record[c1].Class2Record[c2].Value1
                if v:
                    total += getattr(v, "XAdvance", 0) or 0
    return total


names = [cmap[ord(ch)] for ch in TEXT]
pen = SVGPathPen(glyphs)
bounds = BoundsPen(glyphs)
x = 0
n_left = n_right = None
for idx, name in enumerate(names):
    if idx == 2:
        n_left = x
    glyphs[name].draw(TransformPen(pen, (1, 0, 0, 1, x, 0)))
    glyphs[name].draw(TransformPen(bounds, (1, 0, 0, 1, x, 0)))
    x += glyphs[name].width
    if idx == 2:
        n_right = x
    if idx + 1 < len(names):
        x += kerning(name, names[idx + 1])
letters_d = pen.getCommands()
xmin, ymin, xmax, ymax = bounds.bounds

nb = BoundsPen(glyphs)
glyphs["n"].draw(nb)
x_height = nb.bounds[3]

tw = (n_right - n_left) * 1.2 * scale
k = tw / TILDE_BOX[2]
tcx = (n_left + n_right) / 2 * scale
t_bottom = -x_height * scale - GAP_EM * FONT_SIZE
t_tx = tcx - tw / 2 - TILDE_BOX[0] * k
t_ty = t_bottom - TILDE_BOTTOM * k

vx0 = min(xmin * scale, t_tx + (6 - STROKE / 2) * k)
vx1 = max(xmax * scale, t_tx + (94 + STROKE / 2) * k)
vy0 = t_ty + (10 - STROKE / 2) * k - 2
vy1 = -ymin * scale
pad = 2
NAME_VIEW = (vx0 - pad, vy0 - pad, vx1 - vx0 + 2 * pad, vy1 - vy0 + 2 * pad)


def wordmark(letter_color, tilde_svg):
    return svg(NAME_VIEW,
               f'<path d="{letters_d}" fill="{letter_color}" transform="scale({scale:.6f} {-scale:.6f})"/>'
               f'<g transform="translate({t_tx:.3f} {t_ty:.3f}) scale({k:.6f})">{tilde_svg}</g>')


def favicon():
    r = FAVICON_STROKE / 2
    x0, x1 = 6 - r, 94 + r
    side = x1 - x0 + 2
    cy = (10 - r + 30 + r) / 2
    view = f"{x0 - 1:.2f} {cy - side / 2:.2f} {side:.2f} {side:.2f}"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" role="img" aria-label="Pinata">'
            f'<title>Pinata</title>{tilde_segments(FAVICON_STROKE)}</svg>\n')


colored = tilde_s_curve()
files = {
    BRAND / "pinata-logo.svg": svg(ICON_VIEW, colored),
    BRAND / "pinata-logo-ink.svg": svg(ICON_VIEW, tilde_mono(INK)),
    BRAND / "pinata-logo-white.svg": svg(ICON_VIEW, tilde_mono(WHITE)),
    BRAND / "pinata-logo-name.svg": wordmark(INK, colored),
    BRAND / "pinata-logo-name-white.svg": wordmark(WHITE, colored),
    BRAND / "pinata-logo-name-ink.svg": wordmark(INK, tilde_mono(INK)),
    BRAND / "pinata-logo-name-mono-white.svg": wordmark(WHITE, tilde_mono(WHITE)),
    FAVICON: favicon(),
}
for path, content in files.items():
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)
    print(path)

# Unraid saves a container icon as <name>-icon.png whatever it downloads: an SVG there is served as a PNG and shows nothing.
icon = BRAND / "pinata-icon.png"
subprocess.run(["sips", "-s", "format", "png", "-z", "256", "256", str(FAVICON), "--out", str(icon)],
               check=True, stdout=subprocess.DEVNULL)
print(icon)
