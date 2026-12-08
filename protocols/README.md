# protocols — 各自的協定實作

每個協定一個資料夾,實作 [`core/protocol_base`](../core/README.md) 的介面。

協定 package 在 `__init__.py` 註冊資源並設 `PROTOCOL = <類別>`;`core/protocol_base/registry.py` 會自動載入。

| 資料夾 | 擁有者 | 狀態 |
|---|---|---|
| `cluster_dual_chain/` | ryanchiang | 已實作,ideal / intercept 測試通過 |
| `case_chart/` | ryanchiang | 協定 B(書面報告 §3.3 案例表協定),ideal / intercept 測試通過 |

## 鐵則

1. **不准改對方的協定資料夾。** 需要對方配合 → 開 issue tag 他
2. 只能透過 `ctx.substrate` 碰量子態,**不得自己存態向量**
3. 不得呼叫 `GET /reduced`
4. 不得新增事件類型,協定專屬資訊放 `data.extra`，且遵守事件訂閱者的資料權限
5. 不得 import 另一個協定
6. 每個協定要附兩份測試:
   - `tests/test_<id>_ideal.py` — 理想無噪聲下雙方金鑰必須 100% 一致
   - `tests/test_<id>_intercept.py` — Eve 全程攔截時錯誤率落在論文預測範圍內

`tools/check_contract.py` 目前只用靜態字樣檢查部分違規：`/reduced` 呼叫、跨協定 import、態向量命名與前端 hex 色碼。它不能完整證明規則 2–5，也尚未檢查事件種類；需要執行時驗證、測試與 review 補足。

資源的 `build()` 是註冊階段的例外：可建立初始態並交給 Substrate，協定執行時不得保存或取回聯合態。協定 A 最新論文與現有 `references/submitt.docx` 尚未確認為同一版本，勿混用流程、表格或安全界限。

完整介面見 [`../docs/10-contract.md`](../docs/10-contract.md) §6。
