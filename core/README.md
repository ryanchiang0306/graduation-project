# core — 共用程式

> ⚠️ **共用區。改動必須開 PR 並由對方 review。**
> 階段 1 由 ryanchiang、LJLiu 一起寫。兩人都要理解數學核心與測試，並互相 review。

| 模組 | 負責什麼 | 啟動 |
|---|---|---|
| `qmath/` | 複數矩陣、張量積、子系統套閘、投影測量 + 塌縮 | — |
| `substrate/` | 量子基質。唯一持有聯合態的地方,PC1 port 9000 | `python -m core.substrate` |
| `channel/` | MAC、封包檢查、Eve tap、事件串流、`/ws/peer` 伺服器,PC1 port 8080 | `python -m core.channel` |
| `protocol_base/` | 協定介面、共用型別、後處理(Hamming 協調、Toeplitz 雜湊、暫定安全界限)、協定載入 | — |
| `runtime/` | 兩方共用流程(run.params → 傳輸 → 測試 → 後處理)、Alice/Bob 程式 | `python -m core.runtime alice\|bob\|all\|local` |

`python -m core.runtime all` 在單機開齊四個服務;`pc1` 開 PC1 的三個服務;都綁 0.0.0.0 並自動偵測區網 IP 給 Eve 的 QR。`local [N]` 不開網路,直接在記憶體跑一次並印結果。平常用 repo 根目錄的 `demo*.cmd` 啟動。

## 硬規則

- `substrate` **不提供讀態向量或複製未知態的端點**。測量必須依 Born rule 抽樣並更新聯合態；已是測量本徵態時，測量不一定改變狀態
- `GET /reduced` 僅供受限的教學檢視；協定與 Eve 不可呼叫。端點權限須靠執行時檢查，靜態工具僅檢查常見字樣
- `qmath` 的每個函式都要有單元測試。應測么正性、機率歸一、投影正交性，以及同基底且無中間操作時的重測一致性

介面定義見 [`../docs/10-contract.md`](../docs/10-contract.md)。
