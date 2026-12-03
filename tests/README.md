# tests

後端 `pytest -q`;前端在 `web/` 跑 `npm test`(vitest,含同一組 MAC 測試向量與事件歸納)。
`test_network_e2e.py` 會真的開 HTTP/WebSocket 伺服器跑兩方流程。前端 fixture 用 `python tools/make_web_fixtures.py` 重產。

```powershell
pytest -q
```

## 必須有的測試

### core(階段 1，ryanchiang、LJLiu 一起寫)

- `test_qmath_unitary.py` — 閘矩陣么正性
- `test_qmath_tensor.py` — 張量積、子系統套閘
- `test_qmath_reduced.py` — 部分跡、密度矩陣的 trace／正半定性，以及協定 A 指定分割的初始約化態是否為 `I₄/4`
- `test_qmath_measure.py` — 投影測量：機率歸一，且同基底、無中間操作時重測結果相同
- `test_substrate_no_peek.py` — 確認沒有任何端點能讀態向量
- `test_substrate_collapse.py` — `measure` 依 Born rule 更新聯合態，包含本徵態不變與換基底的情況
- `test_substrate_access.py` — 拒絕跨 run／越權 handle 操作，Eve 不能直接存取 Substrate 或 `/reduced`
- `test_event_visibility.py` — Eve／Stage 收不到 raw key、未公開鏈別、control bit、私有結果或最終金鑰雜湊；補發也必須維持權限
- `test_resources_validate.py` — 資源註冊的 5 條驗證都會擋下來(契約 §1.6)
- `test_channel_no_alice_leak.py` — 封包含 Alice 側 handle 時必須拋 `ContractViolation`(契約 §2)
- `test_mac_vectors.py` — **固定測試向量**:寫死幾組訊息 + 金鑰 + 預期 hex(契約 §3.2)
  前端要有同一組向量的測試,**兩邊算出來必須完全一樣**
- `test_run_lifecycle.py` — 沒收到 `run.ack` 不准開始傳輸;重播的 `seq` 會被丟棄(契約 §3.3、§7)

### 每個協定(各自寫)

- `test_<id>_ideal.py` — 理想無噪聲下,Alice 與 Bob 的最終金鑰必須 **100% 一致**
- `test_<id>_intercept.py` — Eve 全程攔截時,錯誤率落在論文預測範圍內
  先固定論文版本、攻擊策略、輪次／位元計數方式與統計容許範圍；目前無可核對的雙鏈最新版全文，不預設「固定 50% QBER」或引用未核實的 Table 3。鏈式相關資料不得直接套用獨立樣本公式

理想情況的金鑰一致性測試須選擇足夠輪數與可產生正金鑰長度的已定案參數；樣本不足或安全界限給出非正長度時，正確結果是中止。不得為了讓 64 輪 demo 成功而跳過檢查。

這兩份是口試的主要證據,不要省。
