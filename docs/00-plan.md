# 畢業專題計畫書

> 狀態:**草案 v0.3**(2026-11-29)，本次文件校正待 ryanchiang、LJLiu review。
> 技術棧與架構已定案(見 [`40-decisions.md`](40-decisions.md))、協定 B 未定案。
> 協定 B 定案前不要動 `protocols/` 底下任何實作。

成員：**ryanchiang、LJLiu**。現有同意書的登記題名為「量子金鑰加密應用」；本文件描述其中的 LQKD 模擬系統，正式對外題名待與指導教授確認。

---

## 1. 專題目標

用兩台一般電腦在內網上**模擬輕量級量子金鑰分配(LQKD)協定**,並讓現場觀眾用手機扮演竊聽者 Eve，觀察測量重送的擾動與抽樣偵測。有限樣本可能漏判，不承諾每次竊聽都會被抓到；模擬結果也不等於真實硬體系統的安全證明。

成功的定義(三件事都要做到):

1. 兩台電腦跑完一次完整協定,雙方產生**一致的最終金鑰**
2. 在指定攻擊策略與足夠樣本下，觀察 CHECK 鏈的擾動；實際錯誤率超過門檻時協定**自動中止**，並記錄多次執行的偵測率
3. 兩個協定並排比較,UI 完全一致,效率數據對得上論文

## 2. 範圍(不做減法版)

完整實作到最終金鑰,不停在 raw key:

- [ ] 量子基質(聯合態、閘運算、投影測量、塌縮)
- [ ] 矩陣封包傳輸(單向量子通道)
- [ ] 已認證古典通道(含 MAC)
- [ ] 協定 A 完整流程
- [ ] 協定 B 完整流程(協定待定)
- [ ] CHECK 鏈驗錯 + KEY 鏈抽樣驗錯
- [ ] 資訊協調(syndrome reconciliation)
- [ ] 金鑰驗證(universal-2 hash tag)
- [ ] 隱私放大(universal-2 hash)
- [ ] Eve 手機介面(攔截-重送、被動監聽)
- [ ] 投影大螢幕畫面(stage view)
- [ ] 效率比較圖表

## 3. 角色與機器

| 角色 | 跑在哪 | 說明 |
|---|---|---|
| **Alice** | PC1 | 量子參與者:製備態、單量子位元運算、Z 基底測量、暫存 qubit |
| **Bob** | PC2 | 輕量參與者:只做 I/H 運算 + Z 基底測量 + 古典位元運算 |
| **Eve** | 手機(多台) | 可讀公開訊息、可干擾量子通道;**不能**偽裝參與者或改認證訊息 |
| **Substrate** | PC1(可搬) | 量子基質。模擬物理定律,**不是參與者** |
| **Stage** | 投影機/第三螢幕 | 唯讀的 demo 大畫面 |

> Demo 時必須向觀眾明講:Substrate 是「物理定律的模擬器」,不是通訊的一方。它持有聯合態只是因為我們沒有真的光子。

## 4. 為什麼需要 Substrate(核心設計理由)

送出去的 qubit 是**糾纏態的一部分**。協定 A 草案預期 Alice 送出的兩顆具有以下初始約化態：

```
ρ_B = Tr_A(|C⟩⟨C|) = I₄ / 4
```

此等式是協定 A 預期製備態與指定分割的要求，須以最新版論文及部分跡測試確認；目前不能核實原稿的 Eq.(16) 編號。它只描述該初始子系統，不能推出整個協定或測量後的所有狀態都沒有資訊。因此:

- **封包不可能裝「送出去那兩顆的態向量」** — 數學上不存在那個東西
- **不可以把完整聯合態塞進封包** — 這會把模擬器內部表示暴露給接收端，繞過量子操作與資料權限模型

所以聯合態由 Substrate 持有,網路上傳的是:**qubit handle + 本輪套用的閘矩陣 + 可公開的 ρ**。

**Eve 選測量重送時，Channel 必須請 Substrate 執行投影測量並更新狀態。** 放行不測量，丟棄則造成傳輸中止。測量不一定改變本徵態，擾動也不保證每次抽樣都會偵測到。Substrate 與服務間通訊是受信任模擬基礎設施；一般 LAN 上的封包不具有真正量子的物理保護。

## 5. 架構

```
   ┌─────────────┐   matrix packet    ┌──────────┐    ┌─────────────┐
   │ Alice (PC1) │ ─────────────────► │  Channel │ ──►│  Bob (PC2)  │
   └──────┬──────┘                    │  + Eve   │    └──────┬──────┘
          │                           │   tap    │           │
          │                           └────┬─────┘           │
          │   apply_gate / measure          │                 │
          └────────────►┌──────────────┐◄───┘◄────────────────┘
                        │  Substrate   │
                        │  持有聯合態  │   手機 Eve 掃 QR 連進 tap
                        └──────────────┘

          Alice ◄──────── 已認證古典通道 (MAC) ────────► Bob
                          Eve 可讀、不可改
```

## 6. 技術棧(定案)

| 層 | 選用 |
|---|---|
| 量子數學 | Python 3.12 + NumPy(複數矩陣、張量積、投影測量) |
| 後端 | FastAPI + WebSocket |
| 前端 | Vite + React + TypeScript + Tailwind CSS |
| 測試 | pytest(後端)、Vitest(前端) |
| CI | GitHub Actions |

## 7. 階段與分工

### 階段 1 — 打底(**兩人一起做,不可跳過**)

凍結契約與骨架。這段沒做完不要分頭跑,否則後面兩邊對不上、UI 也統一不了。

- `docs/10-contract.md` 封包/事件/協定介面定稿
- `core/qmath` 複數矩陣、張量積、投影測量(含單元測試)
- `core/substrate` 聯合態持有者
- `core/channel` WebSocket + Eve tap
- 已認證古典通道：MAC、跨語言測試向量、重播處理與 Run 生命週期
- `core/protocol_base` 協定共用介面與前後端事件型別；私有／公開資料權限
- `web/src/ui` 設計 tokens + 共用元件
- Alice／Bob／Eve／Stage 四種 view 的共用版面骨架跑得起來(接假資料也行)

共同完成是指 ryanchiang、LJLiu 分工實作、互相 review 並都能說明原理；不要求兩人同時編輯同一個檔案。

### 階段 2 — 各自協定(平行)

| 誰 | 負責 |
|---|---|
| ryanchiang | `protocols/cluster_dual_chain/` + `web/src/protocols/cluster_dual_chain/` |
| LJLiu | `protocols/<待定>/` + `web/src/protocols/<待定>/` |

規則:**不准改對方的協定資料夾**。需要共用區改動 → 開 PR 請對方 review。

### 階段 3 — 收尾(**兩人一起做**)

- Eve 手機介面打磨
- Stage 投影畫面
- 效率比較圖表
- Demo 腳本演練(`docs/30-demo-runbook.md`)
- 口試文件
- 正式海報、3 分鐘重點影片、書面報告、Turnitin 與校方繳交檢查（詳見下方時程）

資訊協調、金鑰驗證、隱私放大的演算法、參數、安全界限、洩漏量及有限長度處理尚未定稿。兩人必須先訂共同規格，再接各協定；不能把短輪次或零觀察錯誤直接當作已有安全的最終金鑰。

## 8. 內網部署鐵則

**不准依賴外網。** 學校內網常常連不出去,demo 當場爆掉來不及救。

- 字體、圖示、JS 套件全部打包進 bundle,**不走任何 CDN**
- 不在 runtime 抓任何外部 URL
- IP / port 全部走 `.env`,不寫死
- UI 上要顯示目前綁定的 IP,方便現場排查
- QR code 在本機產生,不用線上 QR 服務

預設 port:

| 服務 | Port |
|---|---|
| Alice app | 8001 |
| Bob app | 8002 |
| Eve 網頁 + Channel | 8080 |
| Substrate | 9000 |

## 9. 風險與對策

| 風險 | 對策 |
|---|---|
| 學校內網擋 port / 裝置互相看不到 | 先在家用同一台 Wi-Fi 跑通,到學校只改 `.env`;備案:手機開熱點自建網路 |
| 多位教授同時掃 QR 搶著當 Eve | 只給**一個**控制權,其他自動變唯讀觀眾 |
| Demo 現場協定跑太久 | 輪數 N 可調，64 輪先展示流程；安全界限可能要求中止。另備參數足夠、可重現的大 N 結果 |
| 兩人 UI 做出來不一樣 | 兩協定吃**同一份事件 schema**,畫面差異只能來自資料。見 `docs/20-ui-guide.md` |
| 遠端未強制 review 或 CI | 確認 GitHub 方案與實際保護設定，並遵守 PR 約定；本次未核實遠端設定，見 `CONTRIBUTING.md` |

## 校方時程與共同交付

依 `references/1151專題進度表.pdf`（民國 115 年 = 2026 年）：

| 日期 | 兩人共同確認的交付 |
|---|---|
| 2026-11-14 前 | 發表申請審核同意書與抄襲比對結果紙本；期限已過，是否完成未核實 |
| 2026-11-30 前 | 3 分鐘專題重點影片、海報電子檔、發表前書面 PDF；原表明訂之後不接受抽換 |
| 2026-12-11（五） | 上午每組 20 分鐘：成果說明與 Demo 12 分鐘、提問 8 分鐘；下午海報至少一人現場解說 |
| 2026-12-14～12-23 | 依評審意見修正書面報告，繳交審核同意書紙本與發表後 PDF |

這是現有校方文件記載，尚未核實繳交紀錄或是否另有新公告。完整格式要求與原件差異見 [文件核對紀錄](50-document-review.md)。

## 10. 待決事項

| # | 項目 | 卡住誰 |
|---|---|---|
| 1 | **LJLiu 的協定 B 選哪個** | LJLiu + 指導教授，ryanchiang 配合介面確認 |
| 2 | LJLiu 的 GitHub 帳號與 collaborator 邀請狀態 | ryanchiang、LJLiu |
| 3 | 正式題名、實際分組時段／教室、繳交及發表資格 | ryanchiang、LJLiu + 指導教授／系辦 |
| 4 | 協定 A 的雙鏈最新版全文、態定義、分割、案例表與攻擊預測 | ryanchiang + 指導教授，LJLiu review 共用影響 |
| 5 | 後處理、安全參數與共同契約定稿 | ryanchiang、LJLiu |

已定案的架構決策見 [`40-decisions.md`](40-decisions.md)。

---

## 參考文獻

1. 協定 A 雙鏈稿，既有紀錄題名為 *A dual-chain lightweight quantum key distribution protocol based on cluster states*。最新全文、作者順序、版本日期與投稿狀態待作者確認；目前 `submitt.docx` 未呈現相同的雙鏈流程，不能以它核實這筆書目。
2. C.-W. Yang, *Encryption chain based on measurement result and its applications on semi-quantum key distribution protocol*, Scientific Reports 12, 18381 (2022). [出版頁](https://www.nature.com/articles/s41598-022-23135-7)
3. J. Lin, W.-H. Liao, *Lightweight quantum key distribution using single photons and chain structure*, Quantum Information Processing 24, 84 (2025). [出版頁](https://link.springer.com/article/10.1007/s11128-025-04702-z)
4. M. Hein, J. Eisert, H. J. Briegel, *Multiparty entanglement in graph states*, Physical Review A 69, 062311 (2004). [DOI](https://doi.org/10.1103/PhysRevA.69.062311)
5. C. H. Bennett, G. Brassard, *Quantum cryptography: Public key distribution and coin tossing*, Proceedings of the International Conference on Computers, Systems and Signal Processing, 175–179 (1984). [作者存檔](https://arxiv.org/abs/2003.06557)

> 第三方全文是否收錄依其授權判斷；未確認可散布的原文放組內雲端。校方資料與自有草稿已放 `references/`，見該目錄的清單與版本說明。公開書目已於 2026-11-29 核對出版頁，未公開稿仍待確認。
