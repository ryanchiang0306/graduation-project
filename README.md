# 畢業專題:輕量級量子金鑰分配協定模擬與竊聽演示

用兩台一般電腦在內網模擬 **輕量級量子金鑰分配(LQKD)** 協定,並讓現場觀眾用手機扮演竊聽者 Eve,親手驗證「竊聽一定會被抓到」。

## 成員

| | 負責 |
|---|---|
| ryanchiang | 協定 A:`cluster_dual_chain`(四量子位元 cluster state 雙鏈) |
| (組員) | 協定 B:**待定** |
| 兩人共同 | `core/`、`web/src/ui/`、Eve 介面、demo |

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
| **PC1** | Alice | 製備 cluster state、解碼、驗錯、協調、隱私放大。另跑 Substrate 與 Eve 網頁 |
| **PC2** | Bob | 隨機選 KEY/CHECK 鏈、套 I/H、Z 基底測量、更新 control bit |
| **手機** | Eve | 掃 QR 連 PC1。每輪:放行 / 測量重送 / 丟棄 |

量子態由 **Substrate** 持有,量子通道上只傳 handle 與約化密度矩陣 `ρ_B = I/4`。
Eve 要取得任何資訊只能測量,而測量必然塌縮 —— 這是整個演示的立論基礎。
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
| [docs/40-decisions.md](docs/40-decisions.md) | 架構決策紀錄(為什麼這樣做) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | **協作規則 — 開工前先讀** |

## 參考文件

放在 [`references/`](references/README.md)，整理參考文獻、閱讀筆記、來源連結與可收錄的參考文件。

## 專題海報

放在 [`posters/`](posters/README.md)，集中保存我們的海報原始檔、預覽圖與印刷版。

## 開發環境

```powershell
# 後端
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

```powershell
# 前端
cd web
npm install
```

```powershell
# 設定 IP(複製後改成自己的區網 IP)
Copy-Item .env.example .env
```

## 現在的進度

階段 1(打底)**還沒開始**。目前只有計畫與規則文件。

待決:協定 B 選哪個、口試日期。

---

協作規則、分支命名、PR 流程一律見 [CONTRIBUTING.md](CONTRIBUTING.md)。
