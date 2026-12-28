"""Draws overview.svg. Run: python3 assets/gen_images.py

panel.png is a 2x screenshot of the real popup (popup/popup.html, 300px wide).
"""
from pathlib import Path

FONT = 'system-ui,-apple-system,sans-serif'
W, ZX, ZW, LX, GAP = 760, 16, 414, 452, 10   # canvas, zones, legend, spacing


def rect(x, y, w, h, fill, alpha=1, rx=3, stroke=None):
    s = f' stroke="{stroke}" stroke-width="1.5" stroke-opacity="0.6"' if stroke else ''
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" fill-opacity="{alpha}"{s}/>'


def txt(x, y, s, fill, size, weight='normal', anchor='start'):
    return (f'<text x="{x}" y="{y}" fill="{fill}" font-size="{size}" font-weight="{weight}" '
            f'text-anchor="{anchor}" font-family="{FONT}">{s}</text>')


def lines(y, color, widths):
    """A title bar, then thinner text bars."""
    out = [rect(ZX + 14, y + 10, widths[0], 9, color, .55)]
    return out + [rect(ZX + 14, y + 25 + 11 * i, w, 6, color, .22) for i, w in enumerate(widths[1:])]


def tiles(y, h, color, n):
    w = (ZW - 28 - 8 * (n - 1)) / n
    return [rect(round(ZX + 14 + i * (w + 8), 1), y + 9, round(w, 1), h - 18, color, .28) for i in range(n)]


AI, AD, WIKI, TRUST, PLAIN, IMG, SHOP = (
    '#ab7df6', '#ff5252', '#5b8def', '#3fae72', '#8a8aa0', '#26c6da', '#ff9800')

# height, colour, drawing, left marker, name, description
ZONES = [
    (50, AI,    lambda y: lines(y, AI, [130, 370, 300]),    False, 'AI answer',       '“Skip AI Overview” removes it'),
    (50, AD,    lambda y: lines(y, AD, [190, 340, 260]),    False, 'Sponsored',       '“Hide sponsored” removes it'),
    (50, WIKI,  lambda y: lines(y, WIKI, [170, 330, 240]),  True,  'Wikipedia',       '“Trusted sources first” puts it on top'),
    (50, TRUST, lambda y: lines(y, TRUST, [200, 310, 250]), True,  'Trusted sources', 'Next: reference, official, academic, news'),
    (50, PLAIN, lambda y: lines(y, PLAIN, [160, 340, 210]), False, 'Other results',   'Stay below, or filter them by domain'),
    (54, IMG,   lambda y: tiles(y, 54, IMG, 5),             False, 'Images',          '“Show images” turns the strip off'),
    (62, SHOP,  lambda y: tiles(y, 62, SHOP, 4),            False, 'Products',        '“Hide products” removes them (Google)'),
]

out, y = [], 56
for h, color, draw, marker, name, desc in ZONES:
    out.append(rect(ZX, y, ZW, h, color, .13, 5, color))
    if marker:   # same left bar as on the real page
        out.append(rect(ZX, y, 5, h, color, 1, 2))
    out += draw(y)
    mid = y + h // 2
    out += [rect(LX, mid - 19, 4, 38, color, .9, 2),
            txt(LX + 14, mid - 3, name, '#e0e0e0', 13, 600),
            txt(LX + 14, mid + 14, desc, '#9a9aac', 11.5)]
    y += h + GAP
H = y + 6

svg = [f'<svg width="{W}" height="{H}" viewBox="0 0 {W} {H}" xmlns="http://www.w3.org/2000/svg">',
       rect(0, 0, W, H, '#12121e', 1, 12),
       txt(W // 2, 34, 'What SearchLens does to a results page', '#00bcd4', 15, 600, 'middle'),
       *out, '</svg>']
Path(__file__).with_name('overview.svg').write_text('\n'.join(svg) + '\n', encoding='utf-8')
