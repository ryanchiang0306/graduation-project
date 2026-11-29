"""V3 poster: equal treatment of the case-table and dual-chain protocols."""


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

    # Two equally sized workflows; each has its own decoding and checks.
    p.label(60,468,'協定流程',154)
    p.text(236,477,'共同資源：四量子位元叢集態；不同核心：案例表判讀／逐鏈銜接',19,muted,True)
    p.line(594,527,594,850,rule,1.2,dash=True)
    p.pill(65,520,495,'協定一｜案例表協定（非鏈式）',blue,pale,23)
    p.pill(630,520,510,'協定二｜KEY／CHECK 雙控制鏈',blue,pale,23)

    p.box(80,578,210,62,['Alice 製備叢集態','保留 S3/S4、傳 S1/S2'],pale,18)
    p.box(335,578,210,62,['Bob 隨機 I／H 操作','Z 量測並記錄結果'],pale,18)
    p.arrow(290,609,335,609,ink,2)
    p.arrow(440,640,440,674,ink,2)
    p.text(457,647,'全部量測後',14,muted)
    p.box(335,674,210,62,['Bob 公開各回合','I／H 操作紀錄'],pale,19)
    p.box(80,674,210,62,['Alice 依案例表','操作、量測與解碼'],pale,19)
    p.arrow(335,705,290,705,ink,2)
    p.arrow(185,736,185,753,ink,2)
    p.decision(185,797,180,88,['抽樣解碼結果','一致？'],18)
    p.box(350,757,195,38,['保留候選金鑰'],pale,19)
    p.box(350,817,195,38,['中止本次協定'],warm,19)
    p.line(275,797,307,797,ink,2)
    p.line(307,797,307,776,blue,2)
    p.arrow(307,776,350,776,blue,2)
    p.text(310,753,'是',16,blue,True)
    p.line(307,797,307,836,copper,2)
    p.arrow(307,836,350,836,copper,2)
    p.text(310,813,'否',16,copper,True)

    p.box(640,578,210,62,['Alice 每回合製備新態','保留 2 顆、傳送 2 顆'],pale,18)
    p.box(895,578,230,62,['Bob 逐回合選 KEY/CHECK','I／H、Z 量測並更新該鏈'],pale,17)
    p.arrow(850,609,895,609,ink,2)
    p.arrow(1010,640,1010,674,ink,2)
    p.text(1027,647,'全部回合後',14,muted)
    p.box(895,674,230,62,['Bob 公開初始操作','及 CHECK 位置、值'],pale,18)
    p.box(640,674,210,62,['Alice 重建兩條鏈','依各回合操作解碼'],pale,19)
    p.arrow(895,705,850,705,ink,2)
    p.arrow(745,736,745,753,ink,2)
    p.decision(745,797,210,88,['CHECK、KEY 抽樣','依序通過？'],17)
    p.box(915,757,210,38,['保留候選金鑰'],pale,19)
    p.box(915,817,210,38,['中止本次協定'],warm,19)
    p.line(850,797,879,797,ink,2)
    p.line(879,797,879,776,blue,2)
    p.arrow(879,776,915,776,blue,2)
    p.text(880,753,'是',16,blue,True)
    p.line(879,797,879,836,copper,2)
    p.arrow(879,836,915,836,copper,2)
    p.text(880,813,'否',16,copper,True)
    p.text(600,869,'兩者檢查後均須再做資訊協調、金鑰確認與隱私放大；雙控制鏈先檢查 CHECK，再抽驗半數 KEY。',17,muted,align='center')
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
        (1131,'協定一：依公開操作紀錄解碼',[
            'Alice 依 Bob 公開的操作紀錄選擇量測，',
            '再利用案例表與古典轉換重建對應位元。',
        ]),
        (1265,'協定二：分流與逐回合銜接',[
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

    # Right: theoretical decoding evidence for BOTH protocols, then efficiency.
    p.label(626,931,'理論分析',154)
    p.text(643,988,'1  協定一：案例表解碼',22,blue,True)
    p.rect(640,1023,502,25,pale,radius=3)
    p.text(677,1026,'Bob',16,ink,True,'center')
    p.text(777,1026,'Alice／量測',15,ink,True,'center')
    p.text(982,1026,'理論量測關聯',15,ink,True,'center')
    cases=[('II','II；Z',['m1 = m4','m2 = m3']),
           ('HI','IH；Z',['m2 = m3','m1 XOR m4 = m2']),
           ('IH','HI；Z',['m1 = m4','m2 XOR m3 = m1']),
           ('HH','HI；Bell',['Bell 標籤','對應 (m1, m2)'])]
    for i,(bob,alice,relations) in enumerate(cases):
        y=1050+i*32
        if i%2==0:p.rect(640,y-1,502,32,'#F6F8FA')
        p.text(677,y+4,bob,17,ink,True,'center')
        p.text(777,y+4,alice,16,ink,align='center')
        for j,s in enumerate(relations):p.text(982,y+j*16,s,14,ink,align='center')
    p.text(640,1185,'m1、m2 屬 Bob；m3、m4 屬 Alice；I/H 依粒子次序。',14,muted)

    p.text(643,1206,'2  協定二：鏈式解碼與下回合操作',22,blue,True)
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
    p.text(885,1410,'▲ 共同碼兩位相同 → IHHI；不同 → HIIH。',17,copper,True,'center')
    p.text(640,1432,'IHHI／HIIH 依 qA1、qA2、qB1、qB2 的粒子順序。',14,muted)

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
    p.text(1140,1666,'2026.11  /  v3',15,muted,align='right')
