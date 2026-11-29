"""V4: spacious, value-led poster. Field context: Yang 2022; Lin & Liao 2025."""


def draw(p):
    ink='#142F43';teal='#087F8C';muted='#557080';rule='#D7E3E8'
    pale='#F1F7F8';soft='#F6F8FA';orange='#BF704B';white='#FFFFFF'
    p.rect(0,0,1200,1700,white)
    p.rect(65,45,48,5,teal)
    p.text(65,69,'逢甲大學 資訊工程學系',19,muted,True)
    p.text(1135,69,'115 學年度專題研究  /  E1',19,muted,True,'right')
    p.text(65,116,'以四量子位元叢集態實現雙鏈式編碼',43,ink,True)
    p.text(65,172,'與逐回合量測判讀的輕量化量子金鑰分配協定',43,ink,True)
    p.text(67,239,'Lightweight Quantum Key Distribution Protocols Using Four-Qubit Cluster States',15,muted)
    p.text(67,259,'for Dual-Chain Encoding and Round Decoding of Measurement Results',15,muted)
    p.text(65,306,'學生｜劉隆進、江建瑩',21,ink,True)
    p.text(1135,306,'指導教授｜郭崇韋 老師',21,ink,True,'right')

    p.text(65,377,'讓量子通訊的接收端，更輕量。',59,teal,True)
    p.text(68,463,'用四量子位元叢集態，探索兩種金鑰分配設計。',27,ink)

    # Shared role diagram: four dots denote resources, not a deployed device.
    p.text(65,535,'4',91,teal,True)
    p.text(138,557,'量子位元',29,ink,True)
    p.text(138,598,'兩種協定的共同資源',19,muted)
    p.rect(398,536,294,116,soft,radius=0)
    p.text(421,550,'Alice',29,ink,True)
    p.text(421,594,'製備、暫存與解碼',22,ink)
    for x,y,fill in [(618,562,teal),(638,562,teal),(618,582,white),(638,582,white)]:
        p.circle(x,y,5,fill,teal)
    p.arrow(716,585,805,585,teal,2.6)
    p.text(760,550,'單向',18,teal,True,'center')
    p.text(760,611,'傳送 2 顆',17,muted,align='center')
    p.rect(830,536,305,116,pale,radius=0)
    p.text(853,550,'Bob',29,teal,True)
    p.text(853,594,'I／H 操作 ＋ Z 量測',23,ink)

    # Open columns with generous gutters instead of the reference timeline.
    features=[
        (65,'01','接收端更精簡',[
            'Bob 不需製備量子態，',
            '也不需反射或重排粒子；',
            '以 I/H 與 Z 量測參與。',
        ]),
        (435,'02','單向傳輸',[
            '量子位元由 Alice 送往 Bob，',
            '不需往返傳送，讓量子傳輸',
            '的路徑安排更直接。',
        ]),
        (805,'03','複雜工作集中處理',[
            '製備、暫存與解碼交給 Alice，',
            '將量子設備能力的主要需求',
            '集中在能力較強的一端。',
        ]),
    ]
    for x,num,title,body in features:
        p.text(x,701,num,18,orange,True)
        p.text(x,736,title,29,ink,True,max_width=330)
        p.lines(x,785,body,21,33,muted,max_width=330)

    # Two protocols retain equal space, explained through purpose and benefit.
    p.line(65,913,1135,913,rule,1.2)
    p.text(65,947,'同一個資源，兩種設計',34,ink,True)
    p.rect(65,1010,510,277,soft,radius=0)
    p.rect(625,1010,510,277,pale,radius=0)
    p.rect(65,1010,510,4,'#5A7290')
    p.rect(625,1010,510,4,teal)
    p.text(90,1032,'01',36,'#5A7290',True)
    p.text(168,1039,'案例表協定',30,ink,True)
    p.text(650,1032,'02',36,teal,True)
    p.text(728,1039,'雙控制鏈協定',30,ink,True)
    p.text(90,1100,'把量測關聯，整理成可判讀的規則。',23,ink,True,max_width=460)
    p.text(650,1100,'把上一回合的結果，接到下一回合。',23,ink,True,max_width=460)
    p.text(90,1150,'操作紀錄 → 案例判讀 → 抽樣檢查',21,'#5A7290',True,max_width=460)
    p.text(650,1150,'KEY/CHECK 分流 → 各鏈更新 → 檢查',20,teal,True,max_width=460)
    p.lines(90,1203,[
        '特色：解碼規則清楚，便於逐情境核對。',
        'Alice 的部分情境需使用 Bell 量測。',
    ],20,31,muted,max_width=460)
    p.lines(650,1203,[
        '特色：分開管理金鑰與檢查回合。',
        '用 I/H、Z 量測與古典轉換銜接解碼。',
    ],20,31,muted,max_width=460)

    # Published context does not transfer other protocols' performance claims.
    p.text(65,1341,'研究價值與前沿議題',32,ink,True)
    p.text(65,1399,'量子通訊的前沿，也包含「降低使用門檻」。',33,teal,True)
    p.lines(67,1461,[
        '輕量化金鑰分配與鏈式編碼，持續探索受限操作下的量子通訊設計。',
        '本研究以四量子位元叢集態，比較兩種解碼架構與資源分工。',
    ],23,35,ink,max_width=1068)
    p.text(67,1548,'研究定位｜協定設計與理想條件分析；後續須納入雜訊、有限金鑰及硬體驗證。',18,muted)
    p.line(65,1628,1135,1628,rule,1.2)
    p.text(1135,1650,'E1 / 2026.11',14,muted,align='right')
