"""Gera a marca tipográfica "R$" a partir da Plus Jakarta Sans ExtraBold.

Requisitos: pip install fonttools brotli
Uso: python scripts/build-mark.py
"""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / "public" / "fonts" / "plus-jakarta-sans-latin.woff2"
OUT = ROOT / "public" / "icons"

TILE = "#067A55"
GLYPH = "#F2FBF7"
WEIGHT = 800

font = instantiateVariableFont(TTFont(FONT), {"wght": WEIGHT}, inplace=False)
glyphs = font.getGlyphSet()
cmap = font.getBestCmap()

R_NAME = cmap[ord("R")]
DOLLAR_NAME = cmap[ord("$")]
R_ADVANCE = font["hmtx"][R_NAME][0]


def outline(char, x_offset=0.0):
    name = cmap[ord(char)]
    pen = SVGPathPen(glyphs)
    glyphs[name].draw(TransformPen(pen, (1, 0, 0, 1, x_offset, 0)))
    return pen.getCommands()


R_PATH = outline("R")

# Caixa visual dos dois glifos, em unidades da fonte.
LEFT, RIGHT_OF_DOLLAR = 66.0, 603.0
TOP, BOTTOM = 845.0, -100.0


def mark(target_width, track=0.0, stroke=0.0):
    dollar_x = R_ADVANCE + track
    x1 = dollar_x + RIGHT_OF_DOLLAR
    scale = target_width / (x1 - LEFT)
    # Centraliza pela caixa visual; a margem esquerda fixa desalinhava o maskable.
    tx = (64 - target_width) / 2 - scale * LEFT
    ty = 32 + scale * (TOP + BOTTOM) / 2
    weight = (
        f' stroke="{GLYPH}" stroke-width="{stroke}" stroke-linejoin="round"' if stroke else ""
    )
    return (
        f'<g transform="translate({tx:.3f} {ty:.3f}) scale({scale:.6f} {-scale:.6f})"'
        f' fill="{GLYPH}"{weight}><path d="{R_PATH} {outline("$", dollar_x)}"/></g>'
    )


def document(tile, target_width, track=0.0, stroke=0.0):
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" '
        'aria-label="Minhas Finanças">\n'
        f'  {tile}\n'
        f'  {mark(target_width, track, stroke)}\n'
        "</svg>\n"
    )


ROUNDED = f'<rect width="64" height="64" rx="14" fill="{TILE}"/>'
SQUARE = f'<rect width="64" height="64" fill="{TILE}"/>'

files = {
    "favicon.svg": document(ROUNDED, 52),
    "favicon-square.svg": document(SQUARE, 52),
    # safe zone do maskable: largura visual <= 40/64.
    "favicon-maskable.svg": document(SQUARE, 38),
    # 16/32px: par mais fechado e traço mais grosso para não borrar.
    "favicon-small.svg": document(ROUNDED, 56, track=-12, stroke=9),
}

for name, content in files.items():
    (OUT / name).write_text(content, encoding="utf-8")
    print(f"{name}: {len(content)} bytes")
