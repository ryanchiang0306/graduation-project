"""V6: icon-led hierarchy; two straight workflows; concise project promotion."""
from poster_icons import draw_icon


def draw(p):
    ink='#142F43';teal='#087F8C';blue='#285E7B';muted='#587383'
    rule='#DCE7EB';white='#FFFFFF';pale='#F1F7F8';soft='#F5F8FA'
    p.rect(0,0,1200,1700,white)
    p.rect(65,45,46,5,teal)
    p.text(65,68,'逢甲大學 資訊工程學系',18,muted,True)
    p.text(1135,68,'115 學年度專題研究 / E1',18,muted,True,'right')
    p.text(65,109,'以四量子位元叢集態實現雙鏈式編碼',43,ink,True)
    p.text(65,165,'與逐回合量測判讀的輕量化量子金鑰分配協定',43,ink,True)
    p.text(67,229,'Lightweight Quantum Key Distribution Protocols Using Four-Qubit Cluster States',14,muted)
    p.text(67,249,'for Dual-Chain Encoding and Round Decoding of Measurement Results',14,muted)
    p.text(65,292,'學生｜劉隆進、江建瑩',20,ink,True)
    p.text(1135,292,'指導教授｜郭崇韋 老師',20,ink,True,'right')

    p.text(65,350,'把製備與解碼交給 Alice，兩套協定共用輕量接收端',34,ink,True)
    draw_icon(p,'server',112,477,84,blue)
    p.text(175,427,'Alice｜傳送端',26,blue,True)
    p.text(175,471,'製備 4 顆，保留 2 顆',21,ink)
    p.text(175,510,'暫存並解碼',18,muted)
    p.text(603,425,'單向傳送 2 顆',21,teal,True,'center')
    p.arrow(450,482,750,482,teal,3)
    draw_icon(p,'qubit',600,482,45,teal)
    draw_icon(p,'measure',816,477,78,teal)
    p.text(875,427,'Bob｜接收端',26,teal,True)
    p.text(875,471,'I/H 操作與 Z 量測',21,ink)
    p.text(875,510,'免製備、反射與重排',18,muted)

    p.text(65,593,'一套逐回合查表，一套讓前次結果決定下次操作',31,ink,True)

    def workflow(y,number,title,note,footnote,steps,color,background):
        p.rect(65,y,1070,232,background,radius=10)
        p.text(90,y+27,'協定 '+number,18,color,True)
        p.text(90,y+61,title,25,ink,True,max_width=155)
        p.text(90,y+107,note,17,muted,max_width=155)
        p.text(90,y+183,footnote,15,muted,max_width=155)
        p.line(270,y+26,270,y+206,rule,1)
        centers=[380,600,820,1040]
        cy=y+77
        for i,(cx,(icon,label,actor)) in enumerate(zip(centers,steps)):
            p.circle(cx,cy,49,white)
            draw_icon(p,icon,cx,cy,80,color)
            p.text(cx,y+139,label,22,ink,True,'center',190)
            p.text(cx,y+177,actor,17,muted,align='center',max_width=185)
            if i<3:p.arrow(cx+62,cy,centers[i+1]-62,cy,color,2)

    # Shared preparation is the large Alice→Bob graphic above both workflows.
    workflow(654,'01','案例表協定','各回合獨立解碼','含 Bell 量測情境',[
        ('measure','I/H + Z 量測','Bob'),
        ('log','公開操作紀錄','Bob'),
        ('grid','案例表解碼','Alice'),
        ('shield','抽樣檢查','雙方核對'),
    ],blue,soft)
    workflow(910,'02','雙控制鏈協定','兩條鏈分別更新','金鑰鏈 / 檢查鏈',[
        ('split','選鏈與量測','Bob'),
        ('chains','決定下次操作','Bob・依該鏈量測值'),
        ('rebuild','重建兩條鏈','Alice・依公開資訊'),
        ('double_check','兩階段檢查','CHECK → KEY 抽樣'),
    ],teal,pale)

    p.text(65,1174,'雙控制鏈｜檢查幾個受攻擊回合，能發現攔截重送？',32,ink,True)
    p.text(65,1225,'理論偵測率｜竊聽者以 Z 基底量測後重送，各受攻擊的檢查回合彼此獨立。',20,muted)
    left, right, top, bottom = 150, 685, 1310, 1488
    for percent in (0, 50, 100):
        y = bottom - (bottom-top)*percent/100
        p.line(left,y,right,y,rule,1)
        p.text(left-12,y-12,str(percent)+'%',16,muted,align='right')
    for c in (0,2,4,6,8):
        x = left+(right-left)*c/8
        p.text(x,1494,str(c),17,muted,align='center')
    p.text(415,1520,'受攻擊且已檢查的回合數',18,ink,align='center')
    for detection,color in ((0.50,teal),(0.25,"#A04F27")):
        previous = None
        for c in range(9):
            probability = 1-(1-detection)**c
            x = left+(right-left)*c/8
            y = bottom-(bottom-top)*probability
            if previous:
                p.line(*previous,x,y,color,3)
            p.circle(x,y,4,color)
            previous = (x,y)
    p.text(738,1282,'8 回合至少偵測一次的機率',23,ink,True)
    for y,color,label,value in ((1334,teal,'每回合攔截兩顆','99.61%'),
                               (1387,'#A04F27','每回合攔截一顆','89.99%')):
        p.line(739,y+15,767,y+15,color,4)
        p.text(780,y,label,20,ink)
        p.text(1130,y-3,value,24,color,True,'right')
    p.text(738,1450,'單回合偵測率分別為 50% 與 25%。',18,muted)
    p.text(738,1482,'兩種操作組合等機率，竊聽者無法預測。',18,muted)
    p.rect(65,1565,1070,102,pale,radius=10)
    draw_icon(p,'key',122,1616,62,teal)
    p.text(187,1580,'檢查異常就中止，通過才保留候選金鑰',26,ink,True)
    p.text(187,1624,'候選金鑰仍須經過資訊協調、金鑰驗證與隱私放大，才能用於後續通訊。',19,muted)



