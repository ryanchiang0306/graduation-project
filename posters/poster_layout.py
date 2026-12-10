"""V6: rebuilt from scratch around the school brief (abstract, architecture, flow, results).

Content source: docs/專題書面報告.pdf (ch.3 protocol, ch.4 analysis, ch.5 conclusion).
All numbers are theoretical results from the report; no simulated or measured data is shown.
"""
from build_poster import width_of

NAVY = '#13324B'
NAVY_L = '#E9EFF5'
TEAL = '#0B7A85'
TEAL_L = '#E2F1F2'
ORANGE = '#D2712A'
ORANGE_L = '#FBEDE2'
INK = '#1B2B38'
MUTED = '#5A6B78'
PANEL = '#F4F7FA'
RULE = '#D3DDE5'
WHITE = '#FFFFFF'
L, R = 60, 1140


def section(p, y, num, title, x=L, w=R-L):
    p.rect(x, y, 36, 36, TEAL, radius=6)
    p.text(x+18, y+7, num, 20, WHITE, True, 'center')
    p.text(x+50, y+2, title, 28, NAVY, True)
    p.line(x, y+46, x+w, y+46, RULE, 1.4)
    return y+60


def sup(p, x, y, base, exp, size, color, bold=False):
    """Draw base text then a raised superscript; returns end x."""
    x += p.text(x, y, base, size, color, bold)
    x += p.text(x+1, y-size*0.28, exp, size*0.62, color, bold)
    return x+1


def sub(p, x, y, base, s, size, color, bold=False):
    x += p.text(x, y, base, size, color, bold)
    x += p.text(x, y+size*0.42, s, size*0.62, color, bold)
    return x


def chip(p, x, y, w, h, label, fill, color, size=16, stroke=None):
    p.rect(x, y, w, h, fill, stroke, radius=h/2 if h < 40 else 8)
    p.text(x+w/2, y+(h-size)/2, label, size, color, True, 'center', w-10)


def tick(p, x, y, color):
    p.polyline([(x, y+7), (x+5, y+12), (x+14, y+1)], color, 3)


def cross(p, x, y, color):
    p.line(x+1, y+1, x+12, y+12, color, 2.6)
    p.line(x+12, y+1, x+1, y+12, color, 2.6)


def draw(p):
    p.rect(0, 0, 1200, 1700, WHITE)

    # ── Header band (only dark area; the page itself stays white) ──────────
    p.rect(0, 0, 1200, 272, NAVY)
    p.rect(0, 272, 1200, 6, TEAL)
    p.text(L, 30, '逢甲大學 資訊工程學系  ·  115 學年度專題研究', 18, '#9CC3D0', True)
    chip(p, 1060, 24, 80, 36, 'E1', TEAL, WHITE, 22)
    p.text(L, 70, '以四量子位元叢集態實現雙鏈式編碼', 44, WHITE, True)
    p.text(L, 124, '與逐回合量測判讀的輕量化量子金鑰分配協定', 44, WHITE, True)
    p.text(L+2, 184, 'Lightweight Quantum Key Distribution Protocols Using Four-Qubit Cluster States', 16, '#B8D0DB')
    p.text(L+2, 204, 'for Dual-Chain Encoding and Round Decoding of Measurement Results', 16, '#B8D0DB')
    x = p.text(L, 236, '學生', 19, '#9CC3D0', True)
    x = L+x+12+p.text(L+x+12, 236, '劉隆進、江建瑩', 20, WHITE, True)
    x += 40
    x += p.text(x, 236, '指導教授', 19, '#9CC3D0', True)
    p.text(x+12, 236, '郭崇韋 老師', 20, WHITE, True)
    # Decorative 4-qubit motif: two kept by Alice (filled), two sent to Bob (hollow).
    pts = [(1000, 96), (1100, 96), (1000, 176), (1100, 176)]
    for i in range(4):
        for j in range(i+1, 4):
            p.line(*pts[i], *pts[j], '#3E6A86', 2)
    for i, (cx, cy) in enumerate(pts):
        p.circle(cx, cy, 16, '#7FC4CB' if i < 2 else NAVY, '#7FC4CB', 3)

    # Research outputs (v11): journal submission, conference paper, NSTC project.
    OX = 716
    p.line(OX-16, 182, OX-16, 258, '#3E6A86', 2)
    p.text(OX, 178, '研究成果', 16, '#7FC4CB', True)
    for i, (key, val) in enumerate([('期刊', 'EPJ Quantum Technology（投稿中）'),
                                    ('研討會', 'CISC 2026 全國資訊安全會議（論文獲獎）'),
                                    ('計畫', '國科會大專學生研究計畫 115-2813-C-035-157-E')]):
        yy = 201+i*21
        p.text(OX, yy, key, 15, '#9CC3D0', True)
        p.text(OX+58, yy, val, 15, WHITE, True, max_width=R-OX-58)

    # ── 01 摘要 + 02 核心資源 ─────────────────────────────────────────────
    y0 = 298
    y = section(p, y0, '1', '摘要', L, 500)
    p.para(L, y, '本研究以四量子位元叢集態為共同資源，提出兩種兩方輕量化量子金鑰分配協定：'
           '「案例表協定」與「KEY／CHECK 雙控制鏈協定」。量子態的製備、暫存與解碼集中在 Alice；'
           '能力受限的 Bob 只需 I／H 操作與 Z 基底量測，量子位元僅由 Alice 單向傳給 Bob。'
           '我們推導兩種協定的編碼規則與正確性，並分析集體攻擊、截取重送攻擊與特洛伊木馬攻擊。',
           19, 500, 30)

    X2 = 600
    y = section(p, y0, '2', '核心資源：四量子位元叢集態', X2, R-X2)
    p.rect(X2, y, R-X2, 180, TEAL_L, radius=8)
    p.text((X2+R)/2, y+20, '|C⟩ = ½ ( |0000⟩ + |0110⟩ + |1001⟩ − |1111⟩ )', 24, NAVY, True, 'center')
    # qubits row
    qy = y+96
    for cx, lab, col in [(690, 'qA1', NAVY), (760, 'qA2', NAVY), (980, 'qB1', TEAL), (1050, 'qB2', TEAL)]:
        p.circle(cx, qy, 17, col)
        p.text(cx, qy-9, lab[-1], 15, WHITE, True, 'center')
    p.line(690, qy, 760, qy, NAVY, 3)
    p.line(980, qy, 1050, qy, TEAL, 3)
    p.arrow(800, qy, 938, qy, TEAL, 3)
    p.text(869, qy-30, '傳送', 16, TEAL, True, 'center')
    p.text(725, qy+28, 'Alice 保留', 18, NAVY, True, 'center')
    p.text(1015, qy+28, 'Bob 接收', 18, TEAL, True, 'center')
    p.text((X2+R)/2, y+148, '每回合 4 顆粒子 → 雙方共享 2 個原始位元', 17, MUTED, False, 'center')

    # ── 03 系統架構 ───────────────────────────────────────────────────────
    y = section(p, 560, '3', '系統架構：把量子負擔留給 Alice')
    top, bot = y, y+220
    # Alice card
    p.rect(L, top, 320, bot-top, NAVY_L, radius=8)
    p.rect(L, top, 320, 6, NAVY)
    p.text(L+22, top+20, 'Alice', 30, NAVY, True)
    chip(p, L+130, top+24, 160, 30, '量子能力完整', NAVY, WHITE, 16)
    for i, s in enumerate(['製備四粒子叢集態', '暫存尚未量測的粒子', 'I／H 閘、Z 基底量測',
                           'Bell 量測（案例表協定）', '古典解碼、重建控制鏈']):
        yy = top+72+i*29
        p.rect(L+24, yy+7, 8, 8, NAVY)
        p.text(L+44, yy, s, 18, INK)
    # Bob card
    BX = 820
    p.rect(BX, top, R-BX, bot-top, TEAL_L, radius=8)
    p.rect(BX, top, R-BX, 6, TEAL)
    p.text(BX+22, top+20, 'Bob', 30, TEAL, True)
    chip(p, BX+110, top+24, 160, 30, '量子能力受限', TEAL, WHITE, 16)
    for i, s in enumerate(['I／H 單量子位元操作', 'Z 基底量測']):
        yy = top+72+i*29
        tick(p, BX+22, yy+3, TEAL)
        p.text(BX+44, yy, s, 18, INK, True)
    for i, s in enumerate(['不需製備量子態', '不需反射或重排粒子', '不需長時間量子記憶']):
        yy = top+72+(i+2)*29
        cross(p, BX+23, yy+4, '#9AA8B3')
        p.text(BX+44, yy, s, 18, MUTED)
    # Channels
    qy = top+52
    p.text(600, top+12, '量子通道（單向，不可信）', 18, TEAL, True, 'center')
    p.arrow(396, qy, 804, qy, TEAL, 4, head=16)
    for cx in (560, 600):
        p.circle(cx, qy, 10, WHITE, TEAL, 3)
    # Eve taps the quantum channel only
    p.line(680, qy, 680, qy+30, ORANGE, 2.4, dash=[6, 5])
    chip(p, 620, qy+30, 120, 34, 'Eve 竊聽', ORANGE_L, ORANGE, 17, ORANGE)
    p.text(608, qy+38, '攔截、量測、重送', 15, ORANGE, False, 'right')
    cy = bot-50
    p.text(600, cy-34, '認證古典通道（雙向，可被竊聽）', 18, NAVY, True, 'center')
    p.arrow(396, cy, 804, cy, NAVY, 3, both=True, head=14)
    p.text(600, cy+12, '公開操作紀錄、CHECK 位置與檢查值', 16, MUTED, False, 'center')

    # ── 04 協定流程 ───────────────────────────────────────────────────────
    y = section(p, 860, '4', '協定流程：同一資源，兩種解碼架構')
    top, bot = y, y+372
    CW = 525
    AX, BXC = L, R-CW
    for x, col in [(AX, NAVY), (BXC, TEAL)]:
        p.rect(x, top, CW, bot-top, PANEL, radius=8)
        p.rect(x, top, CW, 6, col)

    # Card A: case table
    chip(p, AX+20, top+22, 40, 40, 'A', NAVY, WHITE, 22)
    p.text(AX+74, top+24, '案例表協定', 26, NAVY, True)
    p.text(AX+22, top+74, 'Bob 公開每回合的操作，Alice 查表決定自己的操作與解碼', 16, MUTED)
    fy = top+100
    steps = ['Bob 隨機 I／H\n並 Z 量測', 'Bob 公開\n各回合操作', 'Alice 查表\n操作、量測']
    sw, gap = 142, 29
    for i, s in enumerate(steps):
        sx = AX+22+i*(sw+gap)
        p.rect(sx, fy, sw, 52, WHITE, RULE, radius=8)
        for j, t in enumerate(s.split('\n')):
            p.text(sx+sw/2, fy+5+j*22, t, 16, INK, True, 'center', sw-8)
        if i < 2:
            p.arrow(sx+sw+3, fy+26, sx+sw+gap-3, fy+26, NAVY, 2, head=9)
    # Table 3.1 / 4.2 condensed
    ty = fy+66
    cols = [(AX+22, 92), (AX+114, 150), (AX+264, 239)]
    heads = ['Bob 操作', 'Alice 操作', '量測關聯（解碼依據）']
    rows = [('I⊗I', 'I⊗I，Z 量測', 'm1 = m4，m2 = m3'),
            ('H⊗I', 'I⊗H，Z 量測', 'm2 = m3，m1 ⊕ m4 = m2'),
            ('I⊗H', 'H⊗I，Z 量測', 'm1 = m4，m2 ⊕ m3 = m1'),
            ('H⊗H', 'Bell 量測', 'Bell 標籤 = (m1, m2)')]
    p.rect(AX+22, ty, CW-44, 32, NAVY, radius=4)
    for (cx, cw), h in zip(cols, heads):
        p.text(cx+10, ty+7, h, 16, WHITE, True, max_width=cw-12)
    for r, row in enumerate(rows):
        ry = ty+32+r*34
        p.rect(AX+22, ry, CW-44, 34, WHITE if r % 2 == 0 else '#EDF2F6')
        for (cx, cw), v in zip(cols, row):
            p.text(cx+10, ry+7, v, 17, INK, cx == cols[0][0], max_width=cw-12)
    p.text(AX+22, ty+32+4*34+12, 'm1、m2：Bob 讀值　m3、m4：Alice 讀值', 15, MUTED)

    # Card B: dual control chains
    chip(p, BXC+20, top+22, 40, 40, 'B', TEAL, WHITE, 22)
    p.text(BXC+74, top+24, 'KEY／CHECK 雙控制鏈協定', 26, TEAL, True)
    p.text(BXC+22, top+74, '兩條鏈各自用上一回合的共同編碼 K，決定下一回合操作', 16, MUTED)
    chains = [('KEY', ORANGE, ['IHHI', 'HIIH', 'HIIH', 'IHHI'], ['10', '01', '11', '00']),
              ('CHECK', NAVY, ['HIIH', 'IHHI', 'IHHI', 'HIIH'], ['00', '11', '01', '10'])]
    for k, (name, col, ops, ks) in enumerate(chains):
        cy = top+112+k*78
        chip(p, BXC+22, cy+4, 82, 30, name, col, WHITE, 16)
        for i, (op, kv) in enumerate(zip(ops, ks)):
            nx = BXC+128+i*98
            p.rect(nx, cy, 70, 38, WHITE, col, radius=6, sw=2)
            p.text(nx+35, cy+9, op, 17, INK, True, 'center')
            p.text(nx+35, cy+44, f'K={kv}', 14, MUTED, False, 'center')
            if i < 3:
                p.arrow(nx+74, cy+19, nx+94, cy+19, col, 2, head=8)
    ry = top+274
    p.rect(BXC+22, ry, CW-44, 30, WHITE, RULE, radius=6)
    p.text(BXC+CW/2, ry+6, 'K 兩位元相同 → 下回合 IHHI；不同 → HIIH', 16, INK, True, 'center')
    fy = ry+42
    flow = ['公開初始操作', 'Alice 重建兩鏈', '比對 CHECK', '抽驗半數 KEY']
    widths = [width_of(s, 15, True)+22 for s in flow]
    g = (CW-44-sum(widths))/3
    sx = BXC+22
    for i, (s, w) in enumerate(zip(flow, widths)):
        chip(p, sx, fy, w, 32, s, TEAL if i == 3 else WHITE, WHITE if i == 3 else TEAL, 15, TEAL)
        if i < 3:
            p.arrow(sx+w+4, fy+16, sx+w+g-4, fy+16, TEAL, 2, head=8)
        sx += w+g

    # ── 05 數據成果（理論分析） ──────────────────────────────────────────
    y = section(p, 1310, '5', '分析成果（理想條件下的理論值）')
    top, bot = y, y+200
    PW, PG = 340, 30
    xs = [L, L+PW+PG, L+2*(PW+PG)]
    for x in xs:
        p.rect(x, top, PW, bot-top, PANEL, radius=8)

    # Panel 1: intercept-resend detection curve P_D = 1-(1/2)^c
    x = xs[0]
    p.text(x+20, top+16, '截取重送攻擊：偵測率', 19, NAVY, True)
    ex = sub(p, x+20, top+46, 'P', 'D', 18, ORANGE, True)
    sup(p, ex+4, top+46, ' = 1 − (1/2)', 'c', 18, ORANGE, True)
    gx0, gx1, gy0, gy1 = x+60, x+318, top+160, top+82
    p.line(gx0, gy0, gx1, gy0, MUTED, 1.4)
    p.line(gx0, gy0, gx0, gy1-4, MUTED, 1.4)
    for v, lab in [(0, '0'), (0.5, '50%'), (1, '100%')]:
        yy = gy0-(gy0-gy1)*v
        p.text(gx0-6, yy-7, lab, 13, MUTED, False, 'right')
        if v:
            p.line(gx0, yy, gx1, yy, RULE, 1, dash=[3, 4])
    cmax = 10
    pts = [(gx0+(gx1-gx0)*c/cmax, gy0-(gy0-gy1)*(1-0.5**c)) for c in range(cmax+1)]
    p.polyline(pts, ORANGE, 3)
    for c, (px, py) in enumerate(pts):
        p.circle(px, py, 3.6, ORANGE)
        if c % 5 == 0:
            p.text(px, gy0+5, str(c), 13, MUTED, False, 'center')
    p.text((gx0+gx1)/2, gy0+22, '檢查回合數 c', 13, MUTED, False, 'center')
    p.text(pts[5][0], pts[5][1]+10, '96.9%', 15, ORANGE, True, 'center')
    p.text(pts[10][0]-6, pts[10][1]+10, '99.9%', 15, ORANGE, True, 'right')

    # Panel 2: three attacks
    x = xs[1]
    p.text(x+20, top+16, '三種攻擊的分析結論', 19, NAVY, True)
    items = [('集體攻擊', 'I(K:E) = 0', '不擾動，就拿不到金鑰資訊'),
             ('截取重送', 'P  → 1', '逃過機率每回合減半'),
             ('特洛伊木馬', '無回傳路徑', '單向傳輸，粒子不回傳')]
    for i, (name, res, note) in enumerate(items):
        yy = top+50+i*50
        chip(p, x+20, yy, 96, 28, name, WHITE, NAVY, 15, NAVY)
        if res.startswith('P '):
            ex = sub(p, x+128, yy+2, 'P', 'D', 19, TEAL, True)
            p.text(ex+2, yy+2, '→ 1', 19, TEAL, True)
        else:
            p.text(x+128, yy+2, res, 19, TEAL, True)
        p.text(x+128, yy+30, note, 14, MUTED, max_width=PW-140)

    # Panel 3: resource efficiency bars (table 4.5)
    x = xs[2]
    p.text(x+20, top+16, '資源效率', 19, NAVY, True)
    sub(p, x+108, top+18, 'η = b / q', '', 17, MUTED)
    p.text(x+20, top+44, '保留位元 b ÷ 使用量子位元 q', 14, MUTED)
    bars = [('原始候選位元', 1/2, '1/2', MUTED), ('A 案例表（一次檢查）', 1/4, '1/4', NAVY),
            ('B 雙控制鏈（兩階段檢查）', 1/8, '1/8', TEAL)]
    for i, (lab, v, s, col) in enumerate(bars):
        yy = top+70+i*44
        p.text(x+20, yy, lab, 15, INK, True)
        bw = 250*v/0.5
        p.rect(x+20, yy+22, bw, 16, col, radius=3)
        p.text(x+28+bw, yy+19, s, 17, col, True)

    # ── 結論 strip ────────────────────────────────────────────────────────
    sy = bot+16
    p.rect(L, sy, R-L, 1676-sy, TEAL_L, radius=8)
    p.rect(L, sy, 8, 1676-sy, TEAL, radius=0)
    p.text(L+28, sy+14, '結論', 22, TEAL, True)
    end = p.para(L+100, sy+14, '兩種協定都讓 Bob 只需 I／H 與 Z 量測、無需量子記憶或重排粒子；'
                 '案例表協定簡化量測關聯的判讀，雙控制鏈協定則把金鑰生成與安全檢查分流管理，並支援延後解碼。',
                 18, R-L-130, 28, INK)
    p.text(L+100, end+2, '限制：分析建立於理想、無雜訊條件；後續將納入通道雜訊、有限金鑰長度與實驗驗證。', 15, MUTED)
