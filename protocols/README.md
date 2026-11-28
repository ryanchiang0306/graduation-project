# protocols — 各自的協定實作

每個協定一個資料夾,實作 [`core/protocol_base`](../core/README.md) 的介面。

| 資料夾 | 擁有者 | 狀態 |
|---|---|---|
| `cluster_dual_chain/` | ryanchiang | 待開始(階段 1 完成後) |
| `<協定 B 待定>/` | 組員 | **協定還沒選** |

## 鐵則

1. **不准改對方的協定資料夾。** 需要對方配合 → 開 issue tag 他
2. 只能透過 `ctx.substrate` 碰量子態,**不得自己存態向量**
3. 不得呼叫 `GET /reduced`
4. 不得新增事件類型,有新資訊塞進 `data` 欄位
5. 不得 import 另一個協定
6. 每個協定要附兩份測試:
   - `tests/test_<id>_ideal.py` — 理想無噪聲下雙方金鑰必須 100% 一致
   - `tests/test_<id>_intercept.py` — Eve 全程攔截時錯誤率落在論文預測範圍內

規則 2–5 由 `tools/check_contract.py` 在 CI 自動檢查。

完整介面見 [`../docs/10-contract.md`](../docs/10-contract.md) §6。
