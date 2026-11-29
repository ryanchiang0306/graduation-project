"""V5: benefits plus two protocol flowcharts, without a date or footer reserve."""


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

    # Both workflows retain equal space and explicit pass/fail branches.
    p.line(65,913,1135,913,rule,1.2)
    p.text(65,947,'同一個資源，兩種設計',34,ink,True)
    p.rect(65,1010,510,412,soft,radius=0)
    p.rect(625,1010,510,412,pale,radius=0)
    p.rect(65,1010,510,4,'#5A7290')
    p.rect(625,1010,510,4,teal)
    p.text(90,1032,'01',36,'#5A7290',True)
    p.text(168,1039,'案例表協定',30,ink,True)
    p.text(650,1032,'02',36,teal,True)
    p.text(728,1039,'雙控制鏈協定',30,ink,True)

    # Protocol 1: Bob publishes all operation records; Alice uses the case table.
    p.box(85,1091,215,62,['Alice 製備叢集態','保留 2 顆、傳送 2 顆'],white,19)
    p.box(335,1091,215,62,['Bob 隨機 I/H 操作','Z 量測並記錄結果'],white,19)
    p.arrow(300,1122,335,1122,ink,2)
    p.arrow(442,1153,442,1180,ink,2)
    p.box(335,1180,215,62,['Bob 公開各回合','I/H 操作紀錄'],white,20)
    p.box(85,1180,215,62,['Alice 依案例表','操作、量測與解碼'],white,20)
    p.arrow(335,1211,300,1211,ink,2)
    p.arrow(192,1242,192,1264,ink,2)
    p.decision(192,1308,200,88,['抽樣解碼結果','一致？'],19)
    p.box(350,1270,200,40,['保留候選金鑰'],white,20)
    p.box(350,1332,200,40,['中止本次協定'],'#FFF0E7',20)
    p.line(292,1308,320,1308,ink,2)
    p.line(320,1308,320,1290,teal,2)
    p.arrow(320,1290,350,1290,teal,2)
    p.text(321,1267,'是',16,teal,True)
    p.line(320,1308,320,1352,orange,2)
    p.arrow(320,1352,350,1352,orange,2)
    p.text(321,1329,'否',16,orange,True)
    p.text(90,1390,'依公開紀錄判讀；部分情境需 Bell 量測。',17,muted,max_width=460)

    # Protocol 2: each chain advances on its own prior results, then two checks.
    p.box(645,1091,210,62,['Alice 每回合製備新態','保留 2 顆、傳送 2 顆'],white,18)
    p.box(900,1091,215,62,['Bob 選 KEY/CHECK','I/H、Z 量測與鏈更新'],white,18)
    p.arrow(855,1122,900,1122,ink,2)
    p.arrow(1007,1153,1007,1180,ink,2)
    p.box(900,1180,215,62,['Bob 公開初始操作','及 CHECK 位置、值'],white,18)
    p.box(645,1180,210,62,['Alice 重建兩條鏈','依各回合操作解碼'],white,19)
    p.arrow(900,1211,855,1211,ink,2)
    p.arrow(750,1242,750,1264,ink,2)
    p.decision(750,1308,210,88,['CHECK、KEY 抽樣','依序通過？'],17)
    p.box(920,1270,195,40,['保留候選金鑰'],white,20)
    p.box(920,1332,195,40,['中止本次協定'],'#FFF0E7',20)
    p.line(855,1308,884,1308,ink,2)
    p.line(884,1308,884,1290,teal,2)
    p.arrow(884,1290,920,1290,teal,2)
    p.text(886,1267,'是',16,teal,True)
    p.line(884,1308,884,1352,orange,2)
    p.arrow(884,1352,920,1352,orange,2)
    p.text(886,1329,'否',16,orange,True)
    p.text(650,1390,'先檢查 CHECK，再公開半數 KEY 作檢查。',17,muted,max_width=460)

    # Published context does not transfer other protocols' performance claims.
    p.text(65,1460,'研究價值與前沿議題',30,ink,True)
    p.text(65,1510,'量子通訊的前沿，也包含「降低使用門檻」。',33,teal,True)
    p.lines(67,1565,[
        '輕量化金鑰分配與鏈式編碼，探索低能力接收端的量子通訊設計。',
        '本研究比較兩種解碼架構，關注安全檢查、量子資源與參與者負擔的取捨。',
    ],24,34,ink,max_width=1068)
    p.text(67,1650,'理想條件下的協定設計與分析；後續須納入雜訊、有限金鑰及硬體驗證。',18,muted)
