"""Reference-inspired v2 poster layout, using original blue/copper colors."""


def draw(p):
    ink='#183B56';blue='#316D92';copper='#B97560';muted='#526F82'
    pale='#EDF4F8';rule='#CADCE7';warm='#FFF0E7';white='#FFFFFF'
    p.rect(0,0,1200,1700,white)
    p.rect(0,0,1200,275,'#DFEBF3')
    # Sparse four-node motifs echo the research resource, not software logos.
    for xs,ys in [([30,52,74,96],[73,49,73,49]),([1105,1128,1151,1174],[192,168,192,168])]:
        for i in range(3):p.line(xs[i],ys[i],xs[i+1],ys[i+1],'#BDCFDD',1.5)
        for x,y in zip(xs,ys):p.circle(x,y,8,'#F4F8FB','#BDCFDD')
    p.text(60,21,'逢甲大學 資訊工程學系',18,blue,True)
    p.text(1140,21,'115 學年度專題研究  |  E1',18,blue,True,'right')
    p.text(600,65,'以四量子位元叢集態實現雙鏈式編碼',44,ink,True,'center')
    p.text(600,120,'與逐回合量測判讀的輕量化量子金鑰分配協定',44,ink,True,'center')
    p.text(600,181,'Lightweight Quantum Key Distribution Protocols Using Four-Qubit Cluster States',15,blue,True,'center')
    p.text(600,202,'for Dual-Chain Encoding and Round Decoding of Measurement Results',15,blue,True,'center')
    p.wave()
    p.pill(81,260,130,'指導教授',copper,warm,20)
    p.text(229,262,'郭崇韋 老師',21,ink,True)
    p.pill(662,260,94,'學生',copper,warm,20)
    p.text(775,262,'劉隆進、江建瑩',21,ink,True)

    p.label(60,313,'摘要',115)
    p.lines(82,365,[
        '本研究以四量子位元叢集態為基礎，提出案例表與 KEY／CHECK 雙控制鏈兩種輕量化金鑰分配協定。',
        'Alice 負責量子態製備、暫存與解碼，Bob 僅需 I／H 操作與 Z 基底量測，並採 Alice 至 Bob 的單向傳輸。',
        '藉由量測關聯及逐回合操作銜接建立候選金鑰，並以理想電路、攻擊模型與資源計數分析協定特性。',
    ],size=21,leading=31,max_width=1050)

    # Main flow: one complete KEY/CHECK protocol, not a generic architecture.
    p.label(60,468,'協定流程',154)
    p.text(236,477,'KEY／CHECK 雙控制鏈：依前次結果決定下次操作',20,muted,True)
    p.box(55,541,108,52,['開始'],pale,21)
    p.box(200,531,190,73,['Alice 製備叢集態','保留 2 顆、傳送 2 顆'],pale,19)
    p.box(430,531,190,73,['Bob 隨機選擇','KEY 或 CHECK 鏈'],pale,19)
    p.box(660,531,190,73,['I／H 操作、Z 量測','更新該鏈控制位'],pale,19)
    p.decision(1000,568,176,102,['尚有','回合？'],20)
    for a,b in [(163,200),(390,430),(620,660),(850,912)]:p.arrow(a,568,b,568,ink,2.1)
    p.line(1000,517,1000,513,ink,2.1)
    p.line(1000,513,295,513,ink,2.1)
    p.arrow(295,513,295,531,ink,2.1)
    p.text(894,487,'是：下一回合',17,blue,True)
    p.arrow(1000,619,1000,670,ink,2.1)
    p.text(1016,642,'否',18,ink,True)

    p.box(875,670,240,108,['Bob 公開初始／檢查資訊','Alice 重建兩條鏈','依各回合操作解碼'],pale,18)
    p.decision(740,730,170,102,['CHECK','一致？'],19)
    p.box(425,692,190,76,['公開半數 KEY','進行第二次檢查'],pale,20)
    p.decision(290,730,170,102,['抽樣','一致？'],20)
    p.box(55,692,125,76,['保留候選','金鑰'],pale,20)
    p.arrow(875,730,825,730,ink,2.1)
    p.arrow(655,730,615,730,ink,2.1)
    p.text(625,700,'是',17,blue,True)
    p.arrow(425,730,375,730,ink,2.1)
    p.arrow(205,730,180,730,ink,2.1)
    p.text(184,699,'是',17,blue,True)
    p.box(493,800,175,42,['中止本次協定'],warm,20)
    p.line(740,781,740,821,copper,2)
    p.arrow(740,821,668,821,copper,2)
    p.text(753,786,'否',17,copper,True)
    p.line(290,781,290,821,copper,2)
    p.arrow(290,821,493,821,copper,2)
    p.text(304,786,'否',17,copper,True)
    p.text(600,861,'候選金鑰仍須經資訊協調、金鑰確認與隱私放大；通過有限抽樣不等於最終安全保證。',18,muted,align='center')
    p.line(60,902,1140,902,rule,1.5,dash=True)
    p.line(594,936,594,1618,rule,1.4,dash=True)

    # Left: method timeline. Paragraph lengths deliberately match the reference.
    p.label(60,931,'研究方法',154)
    p.line(80,1008,80,1468,'#9CB5C5',2.2)
    steps=[
        (997,'四量子位元資源與分工',[
            'Alice 製備叢集態並保留兩顆量子位元；',
            '另外兩顆單向傳給 Bob，接收後即可量測。',
        ]),
        (1131,'案例表：依公開操作紀錄解碼',[
            'Alice 依 Bob 公開的操作紀錄選擇量測，',
            '再利用案例表與古典轉換重建對應位元。',
        ]),
        (1265,'雙控制鏈：分流與逐回合銜接',[
            'KEY 用於候選金鑰，CHECK 用於安全檢查；',
            '各鏈依自己的前次結果更新下次 I／H 操作。',
        ]),
        (1399,'模擬驗證與安全分析',[
            '以 Qiskit 理想電路核對量測與解碼關聯，',
            '分析攻擊模型；後續納入雜訊與有限金鑰。',
        ]),
    ]
    for y,title,body in steps:
        p.circle(80,y+14,6,white,'#7E9DAF')
        p.text(108,y,title,23,blue,True,max_width=458)
        p.lines(108,y+39,body,20,31,ink,max_width=458)
    p.text(108,1503,'操作需求：單向傳輸、免重排、Bob 無須長期量子暫存。',16,muted,max_width=458)
    p.label(60,1532,'使用技術',154)
    for x,w,s in [(74,104,'Python'),(192,104,'Qiskit'),(310,104,'NumPy'),(428,126,'Matplotlib')]:
        p.pill(x,1587,w,s,blue,pale,19)

    # Right: three numbered figure groups, with honest theoretical captions.
    p.label(626,931,'理論分析',154)
    p.text(643,988,'1  叢集態的量測分布',22,blue,True)
    p.text(1138,993,'Z 基底',16,muted,align='right')
    base=1122
    for x,s in zip([698,818,938,1058],['0000','0110','1001','1111']):
        p.rect(x-29,base-78,58,78,blue,radius=3)
        p.text(x,base-106,'25%',19,blue,True,'center')
        p.text(x,base+7,s,18,ink,True,'center')
    p.line(651,base,1110,base,rule,1)
    p.text(885,1164,'▲ 圖 1  理論機率；m1 = m4，m2 = m3。',17,copper,True,'center')

    p.text(643,1206,'2  鏈式解碼與下回合操作',22,blue,True)
    mappings=[('IHHI',[('00','00','IHHI'),('01','10','HIIH'),('10','11','IHHI'),('11','01','HIIH')]),
              ('HIIH',[('00','00','IHHI'),('01','11','IHHI'),('10','01','HIIH'),('11','10','HIIH')])]
    for x,(operation,rows) in zip([640,900],mappings):
        p.rect(x,1246,242,27,pale,radius=3)
        p.text(x+121,1249,'本回合 '+operation,17,blue,True,'center')
        p.text(x+30,1280,'Alice',15,muted,True,'center')
        p.text(x+101,1280,'共同碼',15,muted,True,'center')
        p.text(x+190,1280,'下一回合',15,muted,True,'center')
        for i,(a,b,nxt) in enumerate(rows):
            y=1306+i*24
            if i%2==0:p.rect(x,y-1,242,24,'#F6F8FA')
            p.text(x+30,y,a,17,ink,align='center')
            p.text(x+101,y,b,17,ink,align='center')
            p.text(x+190,y,nxt,17,ink,align='center')
    p.text(885,1410,'▲ 表 1  共同碼兩位相同 → IHHI；不同 → HIIH。',17,copper,True,'center')

    p.text(643,1451,'3  抽樣條件與資源效率',22,blue,True)
    p.rect(640,1490,502,27,pale,radius=3)
    p.text(655,1494,'計數階段／抽樣設定',16,ink,True)
    p.text(1126,1494,'η = b/q',16,ink,True,'right')
    for i,(s,value) in enumerate([
        ('原始候選位元，尚未公開檢查','1/2'),
        ('案例表：α = 1/2，β = 0','1/4'),
        ('雙控制鏈：α = β = 1/2','1/8'),
    ]):
        y=1526+i*28
        p.text(655,y,s,18,ink)
        p.text(1126,y-2,value,21,blue,True,'right')
        if i<2:p.line(640,y+24,1142,y+24,rule,.8)
    p.text(640,1607,'b：保留位元；q：所用量子位元；α、β：抽樣比例。',15,muted)
    p.text(640,1628,'理想計數；尚未扣除資訊協調與隱私放大。',15,muted)
    p.line(60,1653,1140,1653,rule,1)
    p.text(60,1666,'資料來源：專題書面報告第 3~5 章。圖表為理論整理；完整實測統計尚待補齊。',15,muted)
    p.text(1140,1666,'2026.11  /  v2',15,muted,align='right')
