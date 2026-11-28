# 畢業專題計畫書

> 狀態:**草案 v0.2**(2026-11-29)
> 技術棧與架構已定案(見 [`40-decisions.md`](40-decisions.md))、協定 B 未定案。
> 協定 B 定案前不要動 `protocols/` 底下任何實作。

---

## 1. 專題目標

用兩台一般電腦在內網上**模擬輕量級量子金鑰分配(LQKD)協定**,並讓現場觀眾用手機扮演竊聽者 Eve,親手驗證「竊聽一定會被抓到」。

成功的定義(三件事都要做到):

1. 兩台電腦跑完一次完整協定,雙方產生**一致的最終金鑰**
2. 手機 Eve 介入後,CHECK 鏈錯誤率明顯上升,協定**自動中止**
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

送出去的 qubit 是**糾纏態的一部分**。以協定 A 的 cluster state 為例,Alice 送出的兩顆單獨拿出來看,狀態就是論文 Eq.(16) 的

```
ρ_B = Tr_A(|C⟩⟨C|) = I₄ / 4
```

完全隨機、零資訊。關聯性不在那兩顆身上,而在聯合態裡。因此:

- **封包不可能裝「送出去那兩顆的態向量」** — 數學上不存在那個東西
- **不可以把完整聯合態塞進封包** — 那等於把 Alice 手上的 qubit 也送上網路。物理上錯誤,而且 Eve 一攔就全知,整個安全性 demo 就廢了

所以聯合態由 Substrate 持有,網路上傳的是:**qubit handle + 本輪套用的閘矩陣 + 可公開的 ρ**。

**Eve 攔截 = 必須呼叫 measure = 塌縮**,這才會產生可偵測的錯誤率。這是整個 demo 的立論基礎。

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
- `web/src/ui` 設計 tokens + 共用元件
- 四區塊版面骨架跑得起來(接假資料也行)

### 階段 2 — 各自協定(平行)

| 誰 | 負責 |
|---|---|
| ryanchiang | `protocols/cluster_dual_chain/` + `web/src/protocols/cluster_dual_chain/` |
| 組員 | `protocols/<待定>/` + `web/src/protocols/<待定>/` |

規則:**不准改對方的協定資料夾**。需要共用區改動 → 開 PR 請對方 review。

### 階段 3 — 收尾(**兩人一起做**)

- Eve 手機介面打磨
- Stage 投影畫面
- 效率比較圖表
- Demo 腳本演練(`docs/30-demo-runbook.md`)
- 口試文件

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
| Demo 現場協定跑太久 | 輪數 N 可調,現場用小 N(例如 64);另備預錄的完整大 N 結果 |
| 兩人 UI 做出來不一樣 | 兩協定吃**同一份事件 schema**,畫面差異只能來自資料。見 `docs/20-ui-guide.md` |
| 免費私有 repo 沒有 branch protection | 靠約定 + CI 把關;見 `CONTRIBUTING.md` |

## 10. 待決事項

| # | 項目 | 卡住誰 |
|---|---|---|
| 1 | **協定 B 選哪個** | 組員 + 指導教授 |
| 2 | 組員 GitHub 帳號(要發 collaborator 邀請) | ryanchiang |
| 3 | 口試 / demo 日期 | 指導教授 |

已定案的架構決策見 [`40-decisions.md`](40-decisions.md)。

---

## 參考文獻

1. C.-W. Yang, J.-Y. Chiang, C.-W. Kuo, *A dual-chain lightweight quantum key distribution protocol based on cluster states*(投稿 EPJ Quantum Technology,2026-11-28 版)
2. C.-W. Yang, *Encryption chain based on measurement result and its applications on semi-quantum key distribution protocol*, Sci. Rep. 12, 18381 (2022)
3. J. Lin, W.-H. Liao, *Lightweight quantum key distribution using single photons and chain structure*, Quantum Inf. Process. 24, 84 (2025)
4. M. Hein, J. Eisert, H. J. Briegel, *Multiparty entanglement in graph states*, Phys. Rev. A 69, 062311 (2004)
5. C. H. Bennett, G. Brassard, *Quantum Cryptography: Public Key Distribution and Coin Tossing*, IEEE Int. Conf. Computers, Systems and Signal Processing, 175–179 (1984)

> 論文 PDF 因版權不放進 repo。檔案位置請見組內雲端資料夾。
