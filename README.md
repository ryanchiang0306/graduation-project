# 畢業專題:輕量級量子金鑰分配協定模擬與竊聽演示

用兩台一般電腦在內網模擬 **輕量級量子金鑰分配(LQKD)** 協定,並讓現場觀眾用手機扮演竊聽者 Eve,觀察攔截測量造成的擾動與統計偵測結果。有限輪次不保證每次都偵測成功。

現有發表申請同意書登記題目為「量子金鑰加密應用」；本 README 標題是目前系統的工作名稱，正式海報、影片與報告題名需由兩人與指導教授確認一致。

## 成員

| | 負責 |
|---|---|
| ryanchiang | 協定 A:`cluster_dual_chain`(四量子位元 cluster state 雙鏈) |
| LJLiu | 協定 B:`case_chart`(兩方輕量化叢集態,案例表)（擁有權待與指導教授確認） |
| ryanchiang、LJLiu 共同 | `core/`、共用 UI 與 views、Eve 介面、測試整合、demo、海報與報告 |

## 架構

```
   ┌─────────────┐   matrix packet    ┌──────────┐    ┌─────────────┐
   │ Alice (PC1) │ ─────────────────► │  Channel │ ──►│  Bob (PC2)  │
   └──────┬──────┘                    │  + Eve   │    └──────┬──────┘
          │                           │   tap    │           │
          │   apply_gate / measure    └────┬─────┘           │
          └────────────►┌──────────────┐◄──┘◄────────────────┘
                        │  Substrate   │
                        │  持有聯合態  │   手機 Eve 掃 QR 連進 tap
                        └──────────────┘

          Alice ◄──────── 已認證古典通道 (MAC) ────────► Bob
                          Eve 可讀、不可改
```

| 機器 | 角色 | 負責 |
|---|---|---|
| **PC1** | Alice | 製備 cluster state、解碼、驗錯、協調、隱私放大。另跑 Substrate、Channel、Eve 網頁與 Stage |
| **PC2** | Bob | 隨機選 KEY/CHECK 鏈、套 I/H、Z 基底測量、更新 control bit |
| **手機** | Eve | 掃 QR 連 PC1。每輪:放行 / 測量重送 / 丟棄 |

量子態由 **Substrate** 持有,量子通道只傳 handle、資源識別與公開的教學資料，不傳聯合態向量。
協定 A 預期的製備態與 Alice/Bob 分割須以測試確認其初始約化密度矩陣為 `ρ_B = I₄/4`；這不是所有資源或測量後狀態都成立的通則。
Eve 的測量重送會執行投影測量與狀態更新；是否在本次執行被偵測，取決於策略、抽樣與統計結果。本專案是受信任模擬器中的教學演示，不是真實量子硬體或實際安全通訊系統。
為什麼這樣設計:[ADR-001](docs/40-decisions.md)。

## 技術棧

Python 3.12 + NumPy + FastAPI(後端) / Vite + React + TypeScript + Tailwind(前端)

## 文件

| 文件 | 內容 |
|---|---|
| [docs/00-plan.md](docs/00-plan.md) | 計畫書、範圍、階段分工、風險 |
| [docs/10-contract.md](docs/10-contract.md) | **封包 / 事件 / 協定介面契約** |
| [docs/20-ui-guide.md](docs/20-ui-guide.md) | UI 規則 |
| [docs/30-demo-runbook.md](docs/30-demo-runbook.md) | Demo 腳本與預期問答 |
| [docs/Demo開場簡報講稿.md](docs/Demo開場簡報講稿.md) | 簡報 24 頁的逐頁講稿與時間預算(說明約 8 分鐘 + 兩段 Demo,尚未計時演練) |
| [docs/Demo開場簡報流程.md](docs/Demo開場簡報流程.md) | 開場簡報頁序草稿(2026-12-09,簡報已拆成獨立頁面前寫的,部分描述已過時) |
| [docs/40-decisions.md](docs/40-decisions.md) | 架構決策紀錄(為什麼這樣做) |
| [docs/50-document-review.md](docs/50-document-review.md) | 文件核對結果、校方時程與待確認事項 |
| [CONTRIBUTING.md](CONTRIBUTING.md) | **協作規則 — 開工前先讀** |

## 參考文件

放在 [`references/`](references/README.md)，整理參考文獻、閱讀筆記、來源連結與可收錄的參考文件。

## 專題海報

放在 [`posters/`](posters/README.md)，集中保存我們的海報原始檔、預覽圖與印刷版。

## 開發環境

需要 Python 3.12+、Node.js 22+。

```powershell
# 後端
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

```powershell
# 前端(建置到 web/dist,三個 Python 伺服器直接提供畫面)
cd web
npm ci
npm run build
```

```powershell
# 設定 IP(複製後改成自己的區網 IP)
Copy-Item .env.example .env
```

### 啟動(Demo)

**雙擊 `demo.cmd` 就好。** 第一次會自動裝套件、建置前端,接著開好 Stage 和 Alice 畫面。
手機連同一個 Wi-Fi,掃 Stage 上的 QR code 就是 Eve。Windows 跳防火牆視窗按「允許」。

兩台電腦版:PC1 雙擊 `demo-pc1.cmd`,PC2 雙擊 `demo-pc2.cmd`,再輸入 PC1 視窗印出的 IP。

### 開場簡報

簡報是獨立的靜態頁面:**雙擊 [`deck/index.html`](deck/index.html)**,不用啟動 Demo、不用網路。
原始碼在 `web/src/deck/`;改完在 `web/` 跑 `npm run build:deck` 重建 `deck/`(建置結果有進 repo)。

要在 GitHub 上直接開:repo 管理員到 Settings → Pages → Source 選「GitHub Actions」,之後 `deck/` 有變動推上 main,
`.github/workflows/pages.yml` 就會只把 `deck/` 發布出去(網址公開,任何人有連結都看得到)。

細節與講稿見 [`docs/30-demo-runbook.md`](docs/30-demo-runbook.md)。

## 現在的進度

截至 2026-12-10：

- **階段 1** 全部完成：`core/qmath`、`core/substrate`、`core/channel`、`core/protocol_base`、`core/runtime`、`web/`（tokens、共用元件、四區塊版面、Stage/Eve/Alice/Bob 畫面）
- **協定 A** `cluster_dual_chain`：ideal（N≥1024 金鑰一致）、intercept（Table 3、必被抓）、真網路 e2e 測試全通過
- **協定 B** `case_chart`（兩方輕量化叢集態）：ideal 與 intercept 測試通過；Alice 畫面與 Stage 標題可切換協定
- **Demo 加強**：開場簡報（獨立頁面 `deck/index.html`）、Eve 多人（最後一按為準）、Eve 開/關、一鍵模式（教學/出金鑰）、連線自檢
- 後端 pytest、前端 vitest 都在 CI 跑，可單機或兩台電腦跑完整 demo

依已收錄的校方進度表：**2026-11-30** 繳交 3 分鐘影片、海報電子檔與發表前書面 PDF；**2026-12-11** 專題發表；**2026-12-14～12-23** 繳交發表後修正版與審核同意書。實際繳交與發表資格尚未核實，詳細要求見 [文件核對紀錄](docs/50-document-review.md)。

待決：協定 B `case_chart` 擁有權歸誰（待兩人與指導教授確認）、現場 Demo 跑 A、B 或兩個都跑（待演練後決定）、正式題名、後處理安全界限（目前為暫定公式，待指導教授確認）。

---

協作規則、分支命名、PR 流程一律見 [CONTRIBUTING.md](CONTRIBUTING.md)。
