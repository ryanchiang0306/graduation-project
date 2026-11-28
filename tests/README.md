# tests

```powershell
pytest -q
```

## 必須有的測試

### core(階段 1,兩人一起寫)

- `test_qmath_unitary.py` — 閘矩陣么正性
- `test_qmath_tensor.py` — 張量積、子系統套閘
- `test_qmath_measure.py` — 投影測量:機率歸一、塌縮後重測結果相同
- `test_substrate_no_peek.py` — 確認沒有任何端點能讀態向量
- `test_substrate_collapse.py` — `measure` 一定塌縮

### 每個協定(各自寫)

- `test_<id>_ideal.py` — 理想無噪聲下,Alice 與 Bob 的最終金鑰必須 **100% 一致**
- `test_<id>_intercept.py` — Eve 全程攔截時,錯誤率落在論文預測範圍內
  (協定 A:論文 Table 3,每輪一致機率 ≤ 1/2)

這兩份是口試的主要證據,不要省。
