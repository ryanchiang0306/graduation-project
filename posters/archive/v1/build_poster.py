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
INK = '#173548'
TEAL = '#087F83'
GOLD = '#B17A24'
MUTED = '#506977'
PALE = '#EAF5F3'
PAPER = '#FFFFFF'
RULE = '#CDDDE0'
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

    def rect(self, x, y, w, h, fill=PAPER, stroke=None, radius=0):
        p = self.pdf
        p.setFillColor(print_color(fill))
        p.setStrokeColor(print_color(stroke or fill))
        p.setLineWidth(1)
        p.roundRect(x, H-y-h, w, h, radius, fill=1, stroke=bool(stroke))
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke or "none"}"/>')

    def line(self, x1, y1, x2, y2, color=RULE, width=1.2, dash=False):
        p = self.pdf
        p.setStrokeColor(print_color(color)); p.setLineWidth(width)
        p.setDash([5, 5] if dash else [])
        p.line(x1, H-y1, x2, H-y2)
        p.setDash([])
        self.svg.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{width}"'+(' stroke-dasharray="5 5"' if dash else '')+'/>')

    def circle(self, x, y, r, fill=TEAL, stroke=None):
        p = self.pdf
        p.setFillColor(print_color(fill)); p.setStrokeColor(print_color(stroke or fill))
        p.circle(x, H-y, r, fill=1, stroke=bool(stroke))
        self.svg.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" stroke="{stroke or "none"}"/>')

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
    p=Poster(stem)
    p.rect(0,0,W,H)
    p.rect(0,0,W,260,'#F0F7F5')
    p.rect(60,48,5,37,TEAL)
    p.text(81,50,'逢甲大學  資訊工程學系',23,TEAL,True)
    p.text(1140,53,'115 學年度專題研究',19,MUTED,align='right')
    p.text(60,94,'以四量子位元叢集態實現雙鏈式編碼',46,INK,True)
    p.text(60,151,'與逐回合量測判讀的輕量化量子金鑰分配協定',46,INK,True)
    p.text(63,216,'Lightweight Quantum Key Distribution Protocols Using Four-Qubit Cluster States',16,TEAL,True)
    p.text(63,237,'for Dual-Chain Encoding and Round Decoding of Measurement Results',16,TEAL,True)
    p.text(60,276,'學生：劉隆進、江建瑩',23,INK,True)
    p.text(1140,276,'指導教授：郭崇韋 老師',23,INK,True,'right')

    # Shared physical resource and asymmetry of participants.
    p.rect(60,312,1080,296,PAPER,RULE,15)
    p.text(85,330,'共用架構',27,INK,True)
    p.pill(790,329,320,'4 量子位元  /  2 種協定',size=20)
    p.rect(85,385,300,142,PALE,radius=10)
    p.text(107,400,'Alice',30,TEAL,True)
    p.text(107,443,'製備叢集態、保留兩顆',21,max_width=260)
    p.text(107,479,'暫存、操作、解碼與量測',21,max_width=260)
    p.rect(815,385,300,142,'#FAF3E5',radius=10)
    p.text(837,400,'Bob',30,GOLD,True)
    p.text(837,443,'接收另外兩顆量子位元',21,max_width=260)
    p.text(837,479,'只需 I／H 操作與 Z 量測',21,max_width=260)
    p.text(600,377,'單向量子通道',21,TEAL,True,'center')
    p.arrow(410,423,790,423)
    for x in [540,590]: p.circle(x,423,8,'#FFFFFF',TEAL)
    p.pill(496,453,208,'Eve：攻擊分析',color=GOLD,fill='#FAF3E5',size=20)
    p.arrow(600,453,600,434,GOLD,2,dash=True)
    p.arrow(410,516,790,516,MUTED,2,both=True,dash=True)
    p.text(600,532,'已認證的古典通道',20,MUTED,align='center')
    p.text(600,568,'|C〉 = (|0000〉 + |0110〉 + |1001〉 - |1111〉) / 2',23,INK,align='center')

    # Left column.
    p.section(60,632,'01','研究動機與目標')
    p.lines(60,690,[
        '在量子資源有限的情境下，將複雜工作集中',
        '於 Alice，降低 Bob 的設備需求，並以量測',
        '關聯建立共享的候選金鑰。',
    ],size=22,leading=33)
    p.pill(60,807,164,'單向傳輸',size=20)
    p.pill(238,807,164,'免量子重排',size=20)
    p.pill(416,807,164,'Bob 即測',size=20)

    p.section(60,878,'02','兩種協定，兩種解碼方式')
    p.text(60,939,'A  案例表協定',25,TEAL,True)
    p.lines(60,979,[
        'Bob 公開各回合操作紀錄；Alice 依案例表',
        '選擇操作、量測及古典轉換，重建 Bob 位元。',
    ],size=22,leading=33)
    for x,w,s in [(60,145,'公開紀錄'),(232,145,'案例解碼'),(404,176,'抽樣檢查')]:
        p.rect(x,1064,w,43,PALE,radius=6)
        p.text(x+w/2,1072,s,20,TEAL,True,'center')
    p.arrow(210,1086,226,1086,width=1.6)
    p.arrow(382,1086,398,1086,width=1.6)
    p.text(60,1128,'B  KEY／CHECK 雙控制鏈協定',25,TEAL,True)
    p.lines(60,1169,[
        '分開管理金鑰與檢查回合；各鏈以前次結果',
        '決定下次 I／H 操作，Alice 最後重建兩條鏈。',
    ],size=22,leading=33)
    p.rect(60,1254,520,43,'#F1F6F8',radius=6)
    p.text(78,1262,'相同位元 → IHHI',20,INK,True)
    p.text(562,1262,'不同位元 → HIIH',20,INK,True,'right')
    p.text(60,1308,'IHHI／HIIH 依 qA1、qA2、qB1、qB2 排列。',17,MUTED)

    # Right column: theoretical ideal distribution, explicitly labeled.
    p.section(620,632,'03','Qiskit 模擬與理論驗證')
    p.lines(620,690,[
        '製備叢集態 → 套用 I／H → 量測與解碼',
        '以理想電路檢查關聯、位元順序及鏈式銜接。',
    ],size=22,leading=33)
    p.text(620,774,'全部以 Z 基底量測：理想機率',22,INK,True)
    y0=944
    for x,label in zip([681,810,939,1068],['0000','0110','1001','1111']):
        p.rect(x-35,y0-105,70,105,TEAL,radius=4)
        p.text(x,y0-139,'25%',20,TEAL,True,'center')
        p.text(x,y0+10,label,20,INK,True,'center')
    p.line(642,y0,1110,y0,INK,1)
    p.text(620,989,'關聯：m1 = m4，m2 = m3；依粒子位置排序。',19,MUTED)
    p.text(620,1018,'此圖由叢集態推導；不是有限次抽樣的實測值。',19,MUTED)

    p.section(620,1072,'04','抽樣安排與資源效率')
    p.text(620,1128,'η = b / q = (1 - α)(1 - β) / 2',24,TEAL,True)
    p.rect(620,1180,520,38,PALE,radius=5)
    p.text(637,1185,'計數階段／抽樣設定',19,INK,True)
    p.text(1122,1185,'效率 η',19,INK,True,'right')
    rows=[('原始候選位元（尚未公開檢查）','1/2'),
          ('案例表：α = 1/2，β = 0','1/4'),
          ('雙控制鏈：α = β = 1/2','1/8')]
    for i,(s,v) in enumerate(rows):
        y=1230+i*39
        p.text(637,y,s,20,max_width=420)
        p.text(1122,y-2,v,23,TEAL,True,'right')
        if i<2:p.line(620,y+32,1140,y+32)
    p.lines(620,1351,[
        'b：檢查後保留位元；q：所用全部量子位元。',
        'α、β：兩階段公開檢查比例。以上為理想計數，',
        '抽樣設定不同；尚未扣除資訊協調與隱私放大。',
    ],size=18,leading=28)

    # Synthesis: do not advertise incomplete proofs or unfilled experiments.
    p.section(60,1380,'05','安全分析與研究限制',width=520)
    p.lines(60,1441,[
        '分析集體攻擊、截取重送與特洛伊木馬攻擊。',
        '若單次偵測率為 p，且 c 個檢查回合獨立、',
        '均受攻擊，至少發現一次異常的機率為：',
    ],size=21,leading=32)
    formula='P(偵測) = 1 - (1 - p)'
    p.text(60,1545,formula,29,TEAL,True)
    exponent_x=60+pdfmetrics.stringWidth(formula,'JHB',29)+2
    p.text(exponent_x,1541,'c',18,TEAL,True)
    p.text(60,1590,'有限抽樣不保證每次偵測成功。',19,MUTED)

    p.rect(620,1460,520,160,PALE,radius=10)
    p.text(642,1476,'研究重點',25,TEAL,True)
    p.lines(642,1517,[
        '以案例表與雙控制鏈，整理量測關聯與解碼。',
        '目前分析以理想、無雜訊條件為基礎；後續',
        '須納入裝置誤差、有限金鑰及實測驗證。',
    ],size=20,leading=29,max_width=475)
    p.line(60,1640,1140,1640,RULE,1)
    p.text(60,1654,'資料來源：專題書面報告，第 3~5 章（圖表為理論整理；尚無完整實測統計）。',16,MUTED)
    p.text(1140,1654,'2026.11',16,MUTED,align='right')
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
