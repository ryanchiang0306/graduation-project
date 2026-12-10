# CLAUDE.md

給 Claude 看的。動手前讀完這份。

## 這是什麼專題

兩台電腦在內網模擬**輕量級量子金鑰分配(LQKD)協定**,觀眾用手機掃 QR code 扮演竊聽者 Eve,
現場驗證「竊聽一定會被抓到」。逢甲大學資工系畢業專題,兩人一組(ryanchiang、LJL)。兩人都已在 repo 有寫入權。

| 機器 | 角色 |
|---|---|
| PC1 | Alice + Substrate(port 9000)+ Channel/Eve 網頁(8080) |
| PC2 | Bob |
| 手機 | Eve,三個按鈕:放行 / 測量重送 / 丟棄 |

## 溝通

**簡短、清楚、先講結論。** 不要長篇分析、不要一堆比較表。回覆用繁體中文。

## 動手前必讀

依序:

1. [`docs/10-contract.md`](docs/10-contract.md) — **封包 / 事件 / 協定介面契約。這是最重要的一份**
2. [`docs/40-decisions.md`](docs/40-decisions.md) — 架構決策與理由
3. [`CONTRIBUTING.md`](CONTRIBUTING.md) — 擁有權與 PR 規則
4. [`docs/20-ui-guide.md`](docs/20-ui-guide.md) — 寫前端才要讀
5. [`docs/00-plan.md`](docs/00-plan.md) — 範圍與階段分工

## 已經定案,不要再提議改

這幾件事討論過了,**不要重新提案,也不要「順手優化」掉**:

- **量子態由 `core/substrate` 持有,量子通道只傳 handle + `ρ = I/4`。**
  曾經考慮過封包夾完整 16 維態向量,已否決(理由見 ADR-001:違背論文設定、抓包會露)。
  不要再建議把態向量放進封包
- **Substrate 沒有讀態向量的端點。** 想知道內容只能 `measure`,而 `measure` 一定塌縮。
  這是「不可複製」在模擬裡的實作方式,不是缺功能
- **兩個協定吃同一份事件 schema。** 畫面差異只能來自資料,不能來自新版面
- **技術棧**:Python 3.12 + NumPy + FastAPI / Vite + React + TypeScript + Tailwind
- **不依賴外網。** 不准加 CDN、不准 runtime 抓外部 URL、不准用線上 QR 服務。
  字體圖示全部打包進 bundle

## 硬規則

### 契約

- 改 `docs/10-contract.md` 要在檔案底部的變更紀錄加一列
- 比率一律 `{"num":3,"den":128}`,**payload 不准出現 float**(HMAC 序列化在 Python/JS 間不一致)
- 事件的所有欄位必填,沒值填 `null`,不准省略
- 協定專屬欄位只能放 `data.extra`
- **最終金鑰不准進事件串流**(Eve 的手機訂閱同一條)
- 判斷 handle 屬於哪一側:看 `ResourceSpec`,**不准靠名稱開頭猜**

### 擁有權

| 區域 | 誰的 |
|---|---|
| `core/`、`web/src/ui/`、`docs/10-contract.md`、`docs/20-ui-guide.md` | **共用** |
| `protocols/cluster_dual_chain/`、`web/src/protocols/cluster_dual_chain/` | ryanchiang |
| `protocols/<協定B>/`、`web/src/protocols/<協定B>/` | 組員(LJL) |
| `references/`、`posters/` | 共用資料夾,各自加自己的東西,記得在 README 的表格登記 |

**不准改對方的協定資料夾。**

`references/` 放參考文獻筆記與連結(論文原文仍放雲端,只留連結)。
`posters/` 放海報原始檔與 PDF。

### 協定實作

1. 只能透過 `ctx.substrate` 碰量子態,不得自己存態向量
2. 不得呼叫 `GET /reduced`(那是 UI 教學端點)
3. 不得新增事件類型
4. 不得 import 另一個協定
5. 每個協定要附 `test_<id>_ideal.py`(金鑰 100% 一致)和 `test_<id>_intercept.py`

### git

- 分支 `feat/<誰>/<主題>`
- Conventional Commits(`feat:` / `fix:` / `docs:` / `test:` / `chore:`)
- 不准 commit `.env`、論文 PDF、任何金鑰
- commit 訊息結尾加 `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`

## 目前進度

> 更新日期:2026-12-09

### 做完了

- GitHub 私有 repo:`ryanchiang0306/graduation-project`
- 計畫、契約(**v0.9.3**)、UI 規則(v0.5)、demo 腳本、決策紀錄
- `tools/check_contract.py` + GitHub Actions CI(後端 pytest/ruff、前端 tsc/vitest/build)
- **階段 1 全部**:`core/qmath`、`core/substrate`、`core/channel`(MAC、封包檢查、Eve tap、事件串流、`/ws/peer` 伺服器)、
  `core/protocol_base`(介面、型別、後處理)、`core/runtime`(兩方流程、Alice/Bob 程式)、`web/`(tokens、共用元件、四區塊版面、Stage/Eve/Alice/Bob 畫面)
- **協定 A** `cluster_dual_chain`:ideal(N≥1024 金鑰一致)、intercept(Table 3、必被抓)、真網路 e2e 測試都通過
- **協定 B** `case_chart`(兩方輕量化叢集態,案例表):依專題書面報告 §3.3 表 3.1,由 ryanchiang 實作;ideal(N≥1024 金鑰一致)、intercept 測試通過。Alice 畫面與 Stage 標題可切換協定
- **Demo 加強**:開場簡報(獨立頁面 `deck/index.html`,原始碼 `web/src/deck/`,`npm run build:deck` 重建;不在 Stage 裡。2026-12-10 起兩個協定的流程/安全/效率/比較都在簡報裡,順序:前情提要 → 協定一 → Demo ① → 協定二 → Demo ② → 總結)、監控畫面字最小 30px、鏈式協定逐輪說明(teach 串流,只給 Channel 本機)、Eve 多人最後一按為準、Eve 開/關、一鍵模式(教學/出金鑰)、連線自檢。**Demo 控制(開始/速度/暫停/逐輪/換協定)全部在監控畫面**,Alice 畫面只看不按。流程見 `docs/30-demo-runbook.md`(v0.4)
- `qmath` 慣例:qubit 索引 0 = 張量積最左 = 最高位元,容差 `1e-12`

啟動:雙擊 `demo.cmd`(單機)或 `demo-pc1.cmd` / `demo-pc2.cmd`(兩台)。底層是 `start.ps1` → `python -m core.runtime all|pc1|bob`。

### 還沒做 / 要注意

- **LJL 還沒 review** 契約 v0.5–v0.8、UI 規則 v0.4–v0.5 與 `core/`、`web/src/ui/` 的共用程式
- **後處理已不套安全界限**(2026-12-10 決定,契約 v0.9):最終長度 = raw key 長度,小輪數也出金鑰。原暫定公式 `final_length` 還在但 runtime 不呼叫
- 協定 B 已有 `case_chart` 實作,但 `CONTRIBUTING.md` 擁有權表寫協定 B 歸 LJL、`protocols/README.md` 寫 `case_chart` 歸 ryanchiang,兩邊不一致;`README.md`、`docs/00-plan.md` 也還寫「協定 B 待定」
- **發表日 2026-12-11(五)**:每組 20 分鐘(成果+Demo 12 分、提問 8 分)
- 階段 3:效率比較圖表(UI 規則 §8 尚未定規格)

### 待決(不要自己決定)

| 項目 | 卡住誰 |
|---|---|
| 協定 B 是否就定 `case_chart`、擁有權歸誰 | 兩人 + 指導教授 |
| 現場 Demo 跑 A、B 或兩個都跑 | 兩人演練後決定 |
| 分組時段與教室 | 校方 |

### 契約已知還沒補的洞

第一類(會讓兩人程式對不上)已補完。還沒處理:

- **第二類**:寫得像鐵則但擋不住的規則
  - 「協定不得自己存態向量」—— CI 只是 grep 變數名,換名字就過
  - hex 色碼檢查漏掉 `rgb()`、Tailwind `bg-[#fff]`、色名
- **第三類**:無法判斷有沒有做到
  - 「精美」從頭到尾沒定義
  - 「錯誤率落在論文預測範圍內」沒給數字
  - 「階段 1 兩人一起寫」沒有判定方式

## 常用指令

```powershell
python tools/check_contract.py
```

```powershell
pytest -q
```

```powershell
Copy-Item .env.example .env
```

## 論文

協定 A 出自 Yang, Chiang, Kuo,*A dual-chain lightweight quantum key distribution
protocol based on cluster states*(投稿 EPJ Quantum Technology,2026-11-28 版)。

關鍵式子:

- cluster state:`|C⟩ = ½(|0000⟩+|0110⟩+|1001⟩−|1111⟩)`,順序 `qA1,qA2,qB1,qB2`
- Bob 的閘:`s=0 → H⊗I`,`s=1 → I⊗H`;控制位元更新 `s_next = b1⊕b2`
- Alice 的映射:`R0(a1,a2)=(a1⊕a2, a1)`,`R1(a1,a2)=(a2, a1⊕a2)`
- 效率:`η_prep → 1/8`,`η_tx → 1/4`

**論文 PDF 不在 repo 裡**(版權 + 檔案大),在組內雲端。
