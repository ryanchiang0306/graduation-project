"""Build the A1 research poster as an embedded-font PDF and editable SVG.

Source: docs/專題書面報告.pdf. All plotted quantities are theoretical.
Requires reportlab, pypdfium2 and Pillow; Windows Microsoft JhengHei fonts.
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
INK = '#183B56'
TEAL = '#316D92'
GOLD = '#B97560'
MUTED = '#526F82'
PALE = '#EDF4F8'
PAPER = '#FFFFFF'
RULE = '#CADCE7'
FONT_DIR = Path('C:/Windows/Fonts')
for name, file in [('JH', 'msjh.ttc'), ('JHB', 'msjhbd.ttc')]:
    pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / file), subfontIndex=0))


def print_color(value):
    """Use process CMYK in PDF; preserve screen RGB colors in editable SVG."""
    rgb=HexColor(value)
    k=1-max(rgb.red,rgb.green,rgb.blue)
    if k >= 1:
        return CMYKColor(0,0,0,1)
    return CMYKColor((1-rgb.red-k)/(1-k), (1-rgb.green-k)/(1-k),
                     (1-rgb.blue-k)/(1-k), k)


class Poster:
    def __init__(self, stem):
        self.stem = stem
        self.pdf = canvas.Canvas(str(OUT / f'{stem}.pdf'), pagesize=(MM_W/25.4*72, MM_H/25.4*72), pageCompression=1, initialFontName='JH')
        self.pdf.setTitle(TOPIC)
        self.pdf.setAuthor('劉隆進、江建瑩；指導教授：郭崇韋')
        self.pdf.setSubject('四量子位元叢集態的兩方輕量化金鑰分配協定；A1 直式研究海報')
        self.pdf.scale(SCALE_X, SCALE_Y)
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="594mm" height="841mm" viewBox="0 0 {W} {H}">',
                    f'<title>{TOPIC}</title>',
                    '<desc>依專題書面報告整理的 A1 海報；圖表為理論值，並非實測成果。</desc>']
        self.texts = []

    def rect(self, x, y, w, h, fill=PAPER, stroke=None, radius=0, stroke_width=1):
        p = self.pdf
        p.setFillColor(print_color(fill))
        p.setStrokeColor(print_color(stroke or fill))
        p.setLineWidth(stroke_width)
        p.roundRect(x, H-y-h, w, h, radius, fill=1, stroke=bool(stroke))
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke or "none"}" stroke-width="{stroke_width}"/>')

    def line(self, x1, y1, x2, y2, color=RULE, width=1.2, dash=False):
        p = self.pdf
        p.setStrokeColor(print_color(color)); p.setLineWidth(width)
        p.setDash([5, 5] if dash else [])
        p.line(x1, H-y1, x2, H-y2)
        p.setDash([])
        self.svg.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{width}"'+(' stroke-dasharray="5 5"' if dash else '')+'/>')

    def circle(self, x, y, r, fill=TEAL, stroke=None, stroke_width=1):
        p = self.pdf
        p.setFillColor(print_color(fill)); p.setStrokeColor(print_color(stroke or fill))
        p.setLineWidth(stroke_width)
        p.circle(x, H-y, r, fill=1, stroke=bool(stroke))
        self.svg.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke or "none"}" stroke-width="{stroke_width}"/>')

    def polygon(self, points, fill=PALE, stroke=None, stroke_width=1):
        path=self.pdf.beginPath()
        path.moveTo(points[0][0],H-points[0][1])
        for x,y in points[1:]: path.lineTo(x,H-y)
        path.close()
        self.pdf.setFillColor(print_color(fill))
        self.pdf.setStrokeColor(print_color(stroke or fill))
        self.pdf.setLineWidth(stroke_width)
        self.pdf.drawPath(path,fill=1,stroke=bool(stroke))
        pts=' '.join(f'{x},{y}' for x,y in points)
        self.svg.append(f'<polygon points="{pts}" fill="{fill}" stroke="{stroke or "none"}" stroke-width="{stroke_width}"/>')

    def wave(self):
        path=self.pdf.beginPath();path.moveTo(0,H-241)
        path.curveTo(360,H-180,790,H-292,1200,H-236)
        path.lineTo(1200,H-275);path.lineTo(0,H-275);path.close()
        self.pdf.setFillColor(print_color(PAPER))
        self.pdf.drawPath(path,fill=1,stroke=0)
        self.svg.append('<path d="M0 241 C360 180 790 292 1200 236 L1200 275 L0 275 Z" fill="#FFFFFF"/>')

    def label(self,x,y,text,w=154):
        self.rect(x,y,w,38,'#477D96',radius=19)
        self.text(x+w/2,y+4,text,23,PAPER,True,'center',w-12)

    def box(self,x,y,w,h,lines,fill=PALE,size=20):
        self.rect(x,y,w,h,fill,radius=7)
        lead=size+7
        start=y+(h-len(lines)*lead+7)/2-2
        for i,s in enumerate(lines):self.text(x+w/2,start+i*lead,s,size,INK,True,'center',w-10)

    def decision(self,x,y,w,h,lines,size=18):
        self.polygon([(x,y-h/2),(x+w/2,y),(x,y+h/2),(x-w/2,y)],'#FFF0E7',RULE)
        lead=size+5
        for i,s in enumerate(lines):self.text(x,y-len(lines)*lead/2+i*lead-1,s,size,INK,True,'center')

    def text(self, x, y, text, size=23, color=INK, bold=False, align='left', max_width=None):
        font = 'JHB' if bold else 'JH'
        width = pdfmetrics.stringWidth(text, font, size)
        if max_width is not None and width > max_width + 0.1:
            raise ValueError(f'Text too wide ({width:.1f}/{max_width}): {text}')
        missing = [c for c in text if ord(c) not in pdfmetrics.getFont(font).face.charToGlyph]
        if missing:
            raise ValueError(f'Missing glyphs: {missing!r}')
        left = x - (width/2 if align == 'center' else width if align == 'right' else 0)
        assert left >= 25 and left+width <= W-25, (text,left,width)
        assert 0 <= y and y+size <= H-15, (text,y,size)
        p = self.pdf
        p.setFont(font, size); p.setFillColor(print_color(color))
        p.drawString(left, H-y-size, text)
        self.svg.append(f'<text x="{left:.3f}" y="{y+size}" font-family="Microsoft JhengHei, Noto Sans CJK TC, sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" fill="{color}">{escape(text)}</text>')
        self.texts.append({'x':left,'y':y,'width':width,'size':size,'text':text})

    def lines(self, x, y, lines, size=22, leading=33, color=INK, bold=False, max_width=510):
        for i, s in enumerate(lines):
            self.text(x,y+i*leading,s,size,color,bold,max_width=max_width)

    def arrow(self, x1, y1, x2, y2, color=TEAL, width=2.8, both=False, dash=False):
        self.line(x1,y1,x2,y2,color,width,dash)
        def head(x,y,theta):
            a=10
            for sign in [-1,1]:
                self.line(x,y,x-a*math.cos(theta+sign*.48),y-a*math.sin(theta+sign*.48),color,width)
        head(x2,y2,math.atan2(y2-y1,x2-x1))
        if both: head(x1,y1,math.atan2(y1-y2,x1-x2))

    def section(self, x,y,num,title,width=520):
        self.text(x,y,num,20,TEAL,True)
        self.text(x+44,y-4,title,30,INK,True)
        self.line(x,y+43,x+width,y+43,TEAL,1.7)

    def pill(self,x,y,w,text,color=TEAL,fill=PALE,size=19):
        self.rect(x,y,w,33,fill,radius=8)
        self.text(x+w/2,y+3,text,size,color,True,'center',w-10)

    def save(self):
        self.pdf.showPage();self.pdf.save()
        self.svg.append('</svg>')
        (OUT/f'{self.stem}.svg').write_text('\n'.join(self.svg),encoding='utf-8')
        audit=ROOT/'tmp/pdfs/poster-qa'
        audit.mkdir(parents=True,exist_ok=True)
        (audit/'text-bounds.json').write_text(json.dumps(self.texts,ensure_ascii=False,indent=2),encoding='utf-8')


def build(stem):
    from poster_layout import draw
    p=Poster(stem)
    draw(p)
    p.save()
    return OUT/f'{stem}.pdf'


def render(pdf_path, dpi, target):
    doc=pdfium.PdfDocument(pdf_path)
    page=doc[0]
    page.render(scale=dpi/72).to_pil().save(target,dpi=(dpi,dpi),optimize=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--group',default='')
    parser.add_argument('--dpi',type=int,default=300)
    args=parser.parse_args()
    stem=f'{args.group}-郭崇韋-{TOPIC}' if args.group else f'郭崇韋-{TOPIC}'
    pdf_path=build(stem)
    render(pdf_path,70,OUT/'poster-preview.png')
    render(pdf_path,args.dpi,OUT/'poster-300dpi.png')
    print(f'PDF: {pdf_path.name}; bytes: {pdf_path.stat().st_size}; A1 {MM_W} x {MM_H} mm')
