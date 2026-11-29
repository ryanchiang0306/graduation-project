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

    # Large semantic illustration replaces paragraphs about participant roles.
    p.text(65,354,'把複雜交給 Alice，讓 Bob 輕裝上陣。',45,teal,True,max_width=1070)
    p.text(65,419,'四量子位元，雙協定設計。',27,ink)
    draw_icon(p,'server',240,540,148,blue)
    draw_icon(p,'measure',960,540,148,teal)
    p.arrow(385,540,815,540,teal,3)
    draw_icon(p,'qubit',555,540,54,teal)
    draw_icon(p,'qubit',645,540,54,teal)
    p.text(600,479,'單向傳送 2 顆',22,teal,True,'center')
    p.text(600,594,'每組 4 量子位元，Alice 保留 2 顆',21,muted,align='center')
    p.text(240,625,'Alice',29,blue,True,'center')
    p.text(240,665,'製備・暫存・解碼',20,muted,align='center')
    p.text(960,625,'Bob',29,teal,True,'center')
    p.text(960,665,'I/H 操作・Z 量測',20,muted,align='center')

    # Benefits: one icon, one short headline, one line of support each.
    benefits=[
        (250,'chip','接收更精簡','不必製備・反射・重排'),
        (600,'send','傳輸更直接','Alice → Bob 單向傳送'),
        (950,'split','分工更聰明','複雜操作集中於 Alice'),
    ]
    for cx,icon,title,note in benefits:
        draw_icon(p,icon,cx,759,78,teal)
        p.text(cx,817,title,27,ink,True,'center')
        p.text(cx,858,note,20,muted,align='center')

    p.text(65,927,'兩套協定，各有巧思',31,ink,True)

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
    workflow(984,'01','案例表協定','公開紀錄判讀','含 Bell 量測情境',[
        ('measure','I/H + Z 量測','Bob'),
        ('log','公開操作紀錄','Bob'),
        ('grid','案例表解碼','Alice'),
        ('shield','抽樣檢查','雙方核對'),
    ],blue,soft)
    workflow(1250,'02','雙控制鏈協定','前次結果銜接','KEY / CHECK',[
        ('split','選鏈與量測','Bob'),
        ('chains','更新控制鏈','Bob'),
        ('rebuild','重建兩條鏈','Alice・依公開資訊'),
        ('double_check','兩階段檢查','CHECK → KEY 抽樣'),
    ],teal,pale)

    # One common outcome line replaces four branching boxes and crossing arrows.
    draw_icon(p,'check',210,1517,31,teal)
    p.text(239,1504,'通過：候選金鑰',20,ink)
    draw_icon(p,'abort',765,1517,31,muted)
    p.text(794,1504,'異常：中止',20,ink)

    # Promote this project's concrete design choices rather than the research field.
    draw_icon(p,'key',110,1624,92,teal)
    p.text(200,1554,'本專題亮點',18,teal,True)
    p.text(200,1587,'我們把量子分工，設計得更聰明。',35,ink,True,max_width=935)
    p.text(200,1639,'四量子位元 × 雙協定 × 單向傳輸',24,muted,max_width=935)
