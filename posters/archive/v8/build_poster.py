"""Build the A1 research poster as an embedded-font PDF and editable SVG.

Source: docs/專題書面報告.pdf. All plotted quantities are theoretical.
Requires reportlab, pypdfium2 and Pillow; Windows Microsoft JhengHei + Cambria Math.
"""
from pathlib import Path
from html import escape
import argparse
import math
import json

from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, CMYKColor
import pypdfium2 as pdfium

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'posters'
TOPIC = '以四量子位元叢集態實現雙鏈式編碼與逐回合量測判讀的輕量化量子金鑰分配協定'
W, H = 1200, 1700
MM_W, MM_H = 594, 841
SCALE_X = MM_W / 25.4 * 72 / W
SCALE_Y = MM_H / 25.4 * 72 / H
PAPER = '#FFFFFF'
FONT_DIR = Path('C:/Windows/Fonts')
for name, file, idx in [('JH', 'msjh.ttc', 0), ('JHB', 'msjhbd.ttc', 0), ('MATH', 'cambria.ttc', 1)]:
    pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / file), subfontIndex=idx))
GLYPHS = {n: pdfmetrics.getFont(n).face.charToGlyph for n in ('JH', 'JHB', 'MATH')}
SVG_FAMILY = {'JH': 'Microsoft JhengHei, sans-serif', 'JHB': 'Microsoft JhengHei, sans-serif',
              'MATH': 'Cambria Math, serif'}
# Characters wrapped as a unit with the previous token (no line may start with them).
NO_START = set('，。、；：？！）」』%')


def print_color(value):
    """Use process CMYK in PDF; preserve screen RGB colors in editable SVG."""
    rgb = HexColor(value)
    k = 1-max(rgb.red, rgb.green, rgb.blue)
    if k >= 1:
        return CMYKColor(0, 0, 0, 1)
    return CMYKColor((1-rgb.red-k)/(1-k), (1-rgb.green-k)/(1-k), (1-rgb.blue-k)/(1-k), k)


def runs(text, bold):
    """Split text into (font, chunk) runs, falling back to Cambria Math for math glyphs."""
    base = 'JHB' if bold else 'JH'
    out = []
    for c in text:
        font = base if ord(c) in GLYPHS[base] or c == ' ' else 'MATH'
        if ord(c) not in GLYPHS[font]:
            raise ValueError(f'Missing glyph {c!r} in {text!r}')
        if out and out[-1][0] == font:
            out[-1][1] += c
        else:
            out.append([font, c])
    return out


def width_of(text, size, bold=False):
    return sum(pdfmetrics.stringWidth(s, f, size) for f, s in runs(text, bold))


def wrap(text, size, max_width, bold=False):
    tokens, buf = [], ''
    for c in text:
        if c.isascii() and c != ' ' and not (buf and not buf[-1].isascii()):
            buf += c
            continue
        if buf:
            tokens.append(buf); buf = ''
        if c in NO_START and tokens:
            tokens[-1] += c
        elif c.isascii() and c != ' ':
            buf = c
        else:
            tokens.append(c)
    if buf:
        tokens.append(buf)
    lines, cur = [], ''
    for t in tokens:
        if cur and width_of(cur+t, size, bold) > max_width:
            lines.append(cur.rstrip()); cur = t.lstrip()
        else:
            cur += t
    if cur:
        lines.append(cur.rstrip())
    return lines


class Poster:
    def __init__(self, stem):
        self.stem = stem
        self.pdf = canvas.Canvas(str(OUT / f'{stem}.pdf'), pagesize=(MM_W/25.4*72, MM_H/25.4*72),
                                 pageCompression=1, initialFontName='JH')
        self.pdf.setTitle(TOPIC)
        self.pdf.setAuthor('劉隆進、江建瑩；指導教授：郭崇韋')
        self.pdf.setSubject('四量子位元叢集態的兩方輕量化金鑰分配協定；A1 直式研究海報')
        self.pdf.scale(SCALE_X, SCALE_Y)
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="594mm" height="841mm" viewBox="0 0 {W} {H}">',
                    f'<title>{TOPIC}</title>',
                    '<desc>依專題書面報告整理的 A1 海報；圖表皆為理論值，並非實測成果。</desc>']
        self.texts = []

    # ---- primitives -------------------------------------------------------
    def rect(self, x, y, w, h, fill=PAPER, stroke=None, radius=0, sw=1.2):
        p = self.pdf
        if fill:
            p.setFillColor(print_color(fill))
        p.setStrokeColor(print_color(stroke or fill or '#000000'))
        p.setLineWidth(sw)
        p.roundRect(x, H-y-h, w, h, radius, fill=bool(fill), stroke=bool(stroke))
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill or "none"}" '
                        f'stroke="{stroke or "none"}" stroke-width="{sw}"/>')

    def line(self, x1, y1, x2, y2, color, width=1.2, dash=None):
        p = self.pdf
        p.setStrokeColor(print_color(color)); p.setLineWidth(width); p.setLineCap(1)
        p.setDash(dash or [])
        p.line(x1, H-y1, x2, H-y2)
        p.setDash([])
        d = f' stroke-dasharray="{" ".join(map(str, dash))}"' if dash else ''
        self.svg.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" '
                        f'stroke-width="{width}" stroke-linecap="round"{d}/>')

    def polyline(self, pts, color, width=2, fill=None):
        path = self.pdf.beginPath()
        path.moveTo(pts[0][0], H-pts[0][1])
        for x, y in pts[1:]:
            path.lineTo(x, H-y)
        if fill:
            path.close()
            self.pdf.setFillColor(print_color(fill))
        self.pdf.setStrokeColor(print_color(color)); self.pdf.setLineWidth(width); self.pdf.setLineJoin(1)
        self.pdf.drawPath(path, fill=bool(fill), stroke=bool(color))
        s = ' '.join(f'{x:.2f},{y:.2f}' for x, y in pts)
        tag = 'polygon' if fill else 'polyline'
        self.svg.append(f'<{tag} points="{s}" fill="{fill or "none"}" stroke="{color or "none"}" '
                        f'stroke-width="{width}" stroke-linejoin="round"/>')

    def circle(self, x, y, r, fill, stroke=None, sw=1.5):
        p = self.pdf
        if fill:
            p.setFillColor(print_color(fill))
        p.setStrokeColor(print_color(stroke or fill)); p.setLineWidth(sw)
        p.circle(x, H-y, r, fill=bool(fill), stroke=bool(stroke))
        self.svg.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill or "none"}" '
                        f'stroke="{stroke or "none"}" stroke-width="{sw}"/>')

    def arrow(self, x1, y1, x2, y2, color, width=2.4, both=False, dash=None, head=11):
        self.line(x1, y1, x2, y2, color, width, dash)

        def tip(x, y, theta):
            pts = [(x, y), (x-head*math.cos(theta-.42), y-head*math.sin(theta-.42)),
                   (x-head*math.cos(theta+.42), y-head*math.sin(theta+.42))]
            self.polyline(pts, color, 1, fill=color)
        tip(x2, y2, math.atan2(y2-y1, x2-x1))
        if both:
            tip(x1, y1, math.atan2(y1-y2, x1-x2))

    # ---- text --------------------------------------------------------------
    def text(self, x, y, text, size=20, color='#1B2B38', bold=False, align='left', max_width=None):
        """y is the top of the em box (as in previous versions)."""
        width = width_of(text, size, bold)
        if max_width is not None and width > max_width + 0.1:
            raise ValueError(f'Text too wide ({width:.1f}/{max_width}): {text}')
        left = x - (width/2 if align == 'center' else width if align == 'right' else 0)
        assert left >= 20 and left+width <= W-20, (text, left, width)
        assert 0 <= y and y+size <= H-12, (text, y, size)
        p = self.pdf
        p.setFillColor(print_color(color))
        base = H-y-size*0.88
        cx = left
        spans = []
        for font, s in runs(text, bold):
            p.setFont(font, size)
            p.drawString(cx, base, s)
            fam = SVG_FAMILY[font]
            wt = 700 if font == 'JHB' else 400
            spans.append(f'<tspan x="{cx:.2f}" font-family="{fam}" font-weight="{wt}">{escape(s)}</tspan>')
            cx += pdfmetrics.stringWidth(s, font, size)
        self.svg.append(f'<text y="{y+size*0.88:.2f}" font-size="{size}" fill="{color}">{"".join(spans)}</text>')
        self.texts.append({'x': left, 'y': y, 'width': width, 'size': size, 'text': text})
        return width

    def para(self, x, y, text, size, max_width, leading=None, color='#1B2B38', bold=False):
        leading = leading or size*1.55
        lines = wrap(text, size, max_width, bold)
        for i, s in enumerate(lines):
            self.text(x, y+i*leading, s, size, color, bold, max_width=max_width)
        return y+len(lines)*leading

    def save(self):
        self.pdf.showPage(); self.pdf.save()
        self.svg.append('</svg>')
        (OUT/f'{self.stem}.svg').write_text('\n'.join(self.svg), encoding='utf-8')
        audit = ROOT/'tmp/pdfs/poster-qa'
        audit.mkdir(parents=True, exist_ok=True)
        (audit/'text-bounds.json').write_text(json.dumps(self.texts, ensure_ascii=False, indent=2), encoding='utf-8')


def build(stem):
    from poster_layout import draw
    p = Poster(stem)
    draw(p)
    p.save()
    return OUT/f'{stem}.pdf'


def render(pdf_path, dpi, target):
    doc = pdfium.PdfDocument(pdf_path)
    page = doc[0]
    page.render(scale=dpi/72).to_pil().save(target, dpi=(dpi, dpi), optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--group', default='')
    parser.add_argument('--dpi', type=int, default=300)
    parser.add_argument('--preview-only', action='store_true')
    args = parser.parse_args()
    stem = f'{args.group}-郭崇韋-{TOPIC}' if args.group else f'郭崇韋-{TOPIC}'
    pdf_path = build(stem)
    render(pdf_path, 70, OUT/'poster-preview.png')
    if not args.preview_only:
        render(pdf_path, args.dpi, OUT/'poster-300dpi.png')
    print(f'PDF: {pdf_path.name}; bytes: {pdf_path.stat().st_size}; A1 {MM_W} x {MM_H} mm')
