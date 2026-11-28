# core — 共用程式

> ⚠️ **共用區。改動必須開 PR 並由對方 review。**
> 階段 1 兩人一起寫,不要一個人包。這是專題的數學核心,口試會分開問。

| 模組 | 負責什麼 |
|---|---|
| `qmath/` | 複數矩陣、張量積、子系統套閘、投影測量 + 塌縮 |
| `substrate/` | 量子基質。唯一持有聯合態的地方,跑在 PC1 port 9000 |
| `channel/` | 量子通道 WebSocket + Eve tap + 事件串流 |
| `protocol_base/` | 協定共用介面(`ProtocolSpec`、`LQKDProtocol`) |

## 硬規則

- `substrate` **不提供讀態向量的端點**。想知道內容只能 `measure`,而 `measure` 一定塌縮
- `GET /reduced` 只給 UI 畫圖,協定程式不准呼叫(`tools/check_contract.py` 會檢查)
- `qmath` 的每個函式都要有單元測試。么正性、機率歸一、塌縮後正交性都要測

介面定義見 [`../docs/10-contract.md`](../docs/10-contract.md)。
