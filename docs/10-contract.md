# 契約:封包 / 事件 / 協定介面

> 狀態:**草案 v0.2** — 架構已定案(2026-11-29),細節待階段 1 結束時凍結
> 架構決定:**採用 Substrate 版**。理由見 [`40-decisions.md`](40-decisions.md) ADR-001。
> **凍結後任何改動都必須兩人同意並開 PR。** 這份檔案是兩人程式能對接的唯一依據。

本文件所有欄位名稱、事件名稱、列舉值一律使用 **snake_case 英文**,不得本地化。
UI 顯示文字另見 `docs/20-ui-guide.md`。

---

## 0. 總則

| 原則 | 說明 |
|---|---|
| 版本欄位 | 每個訊息都帶 `v`(整數)。目前 `v = 1` |
| 時間 | `ts_ns`,Unix epoch 奈秒(整數) |
| 複數 | 一律表示成 `[re, im]` 兩個 float。**不准用字串** |
| 矩陣 | row-major 的二維陣列,元素是複數 → `[[[re,im], ...], ...]` |
| handle | qubit 的字串識別碼,格式 `q<round>.<name>`,例:`q17.b1` |
| 未知欄位 | 收到不認識的欄位要**忽略**,不得報錯(方便往後擴充) |

---

## 1. Substrate API(量子基質)

Substrate 是唯一持有聯合態的地方。它只接受**物理上合法**的請求。

- 跑在 **PC1**,預設 port `9000`。是一個 Python 模組,不是額外一台機器
- Alice / Bob / Eve 都只拿到 **handle(字串編號)**,拿不到態向量
- **沒有任何端點可以讀態向量。** 想知道內容只能 `measure`,而 `measure` 一定塌縮
- Substrate 扮演的是**物理定律**,不是通訊的參與者。Demo 時要向觀眾明講這點

Base URL:`http://<SUBSTRATE_HOST>:<SUBSTRATE_PORT>`

### 1.1 `POST /alloc` — 製備一組 qubit

```json
// request
{ "v":1, "run_id":"r-20261128-001", "round":17,
  "resource":"cluster4", "names":["a1","a2","b1","b2"] }

// response
{ "v":1, "handles":["q17.a1","q17.a2","q17.b1","q17.b2"], "n_qubits":4 }
```

`resource` 是已註冊的資源名稱,由各協定在啟動時註冊:

| resource | qubit 數 | 態 |
|---|---|---|
| `cluster4` | 4 | `½(\|0000⟩+\|0110⟩+\|1001⟩−\|1111⟩)` |
| `bell_phi_plus` | 2 | `(\|00⟩+\|11⟩)/√2` |
| `z0` | 1 | `\|0⟩` |

> 要加新資源 → 在 `core/substrate/resources.py` 註冊,並在此表補一列。

### 1.2 `POST /gate` — 套用閘矩陣

```json
// request
{ "v":1, "handles":["q17.b1","q17.b2"],
  "matrix": [[[0.7071,0],[0.7071,0],[0,0],[0,0]], "...4x4..."],
  "label":"H⊗I" }

// response
{ "v":1, "ok":true }
```

規則:

- `matrix` 的維度必須是 `2^len(handles)`,否則回 `400`
- Substrate 會檢查矩陣是否**么正(unitary)**,不是就回 `400`
- `label` 只給 UI 顯示用,不影響運算

### 1.3 `POST /measure` — 投影測量(會塌縮!)

```json
// request
{ "v":1, "handles":["q17.b1","q17.b2"], "basis":"Z" }

// response
{ "v":1, "outcome":[1,0], "probability":0.25, "collapsed":true }
```

規則:

- `basis` ∈ `"Z"` | `"X"`
- **呼叫後聯合態一定塌縮。** 沒有「偷看不塌縮」的 API
- 同一組 handle 重複測量會回同一結果(已塌縮)

### 1.4 `POST /prepare` — 重新製備(給 Eve 重送用)

```json
// request
{ "v":1, "handles":["q17.b1","q17.b2"], "state":[[1,0],[0,0],[0,0],[0,0]] }

// response
{ "v":1, "ok":true }
```

只能對**已塌縮**的 handle 呼叫。對還在糾纏中的 handle 呼叫要回 `409`。

### 1.5 `GET /reduced` — 約化密度矩陣(**教學用,禁止給協定邏輯用**)

```json
// response
{ "v":1, "handles":["q17.b1","q17.b2"],
  "rho":[[[0.25,0],"..."],"..."], "purity":0.25 }
```

> ⚠️ **這是 UI 教學端點。** 真實世界沒辦法從單一份拷貝量出 ρ。
> 任何協定實作呼叫這個端點 = 作弊,CI 會檢查並讓建置失敗。
> 它存在的唯一理由:在畫面上顯示 `ρ_B = I/4`,讓觀眾看到「傳輸中的 qubit 單看就是全隨機」。

---

## 2. 量子通道:矩陣封包

Alice → Channel → Bob,WebSocket,單向。

```json
{
  "v": 1,
  "type": "qpacket",
  "run_id": "r-20261128-001",
  "protocol": "cluster_dual_chain",
  "round": 17,
  "handles": ["q17.b1", "q17.b2"],
  "gates_applied": [
    { "label": "prepare cluster4", "matrix_ref": "cluster4" }
  ],
  "public_rho": { "dim": 4, "data": [[[0.25,0],"..."],"..."] },
  "ts_ns": 1764300000000000000
}
```

| 欄位 | 必填 | 說明 |
|---|---|---|
| `handles` | ✓ | 這輪真的被送出去的 qubit。**不得包含 Alice 留著的 handle** |
| `gates_applied` | ✓ | 這輪已套用的閘,給 UI 畫矩陣用 |
| `public_rho` | ✓ | 約化密度矩陣,給 UI 顯示。協定邏輯不得讀 |
| `ts_ns` | ✓ | 送出時間 |

**CI 會檢查:** `handles` 裡出現 Alice 側 handle(名稱以 `a` 開頭)就讓建置失敗。

---

## 3. 古典通道:已認證訊息

Alice ↔ Bob,雙向,帶 MAC。Eve 可讀、不可改。

```json
{
  "v": 1,
  "type": "classical",
  "run_id": "r-20261128-001",
  "seq": 42,
  "from": "alice",
  "mac": "hmac-sha256:9f2a...",
  "payload": { "kind": "announce.chains", "...": "..." }
}
```

`payload.kind` 由各協定自行定義,但**以下幾個是共用的**,UI 靠它們畫流程:

| kind | 由誰發 | 時機 |
|---|---|---|
| `run.params` | alice | 開跑前公布 N、門檻值等參數 |
| `transmission.complete` | bob | 全部輪次收完 |
| `announce.initial_settings` | bob | 公布初始 control bit |
| `announce.chains` | bob | 公布鏈分配 |
| `decode.complete` | alice | 解碼完成 |
| `disclose.check` | bob | 公布 CHECK 輪結果 |
| `test.check_result` | alice | 回報 CHECK 錯誤率 |
| `disclose.key_sample` | alice | 公布 KEY 抽樣 |
| `test.key_result` | bob | 回報 KEY 抽樣錯誤率 |
| `reconcile.syndrome` | alice | 協調資訊 |
| `verify.tag` | alice | 金鑰驗證 tag |
| `amplify.seed` | alice | 隱私放大種子 |
| `run.abort` | 任一方 | 中止,帶 `reason` |

---

## 4. Eve tap(手機)

手機 → Channel,WebSocket。

### 4.1 Channel → Eve:本輪有封包經過

```json
{ "v":1, "type":"tap.offer", "run_id":"...", "round":17,
  "n_qubits":2, "deadline_ms":3000, "control":true }
```

`control: true` 代表這支手機**握有控制權**,可以下決定;`false` 只能看。

### 4.2 Eve → Channel:決定

```json
{ "v":1, "type":"tap.decision", "run_id":"...", "round":17,
  "action":"measure_resend", "basis":"Z", "resend":"as_measured" }
```

| `action` | 說明 |
|---|---|
| `pass` | 放行,不動它 |
| `measure_resend` | 用 `basis` 測量(**會塌縮**),再按 `resend` 重新製備丟回去 |
| `block` | 丟掉封包(會造成雙方輪次對不上 → 中止) |

`resend` ∈ `"as_measured"`(照測到的結果重送) | `"random"`(隨機重送)。

### 4.3 Channel → Eve:結果回饋

```json
{ "v":1, "type":"tap.result", "round":17,
  "outcome":[1,0], "eve_guess_correct":null,
  "note":"已塌縮。你造成的擾動會進入錯誤率統計。" }
```

> `eve_guess_correct` 在測試階段結束後才會由 Channel 回填,避免提前洩漏。

### 4.4 控制權規則

- 同一個 run 只有 **一支**手機有 `control: true`
- 第一支連進來的拿到控制權
- 控制權持有者斷線 > 10 秒 → 自動移交給隊列中下一支
- 其他手機進唯讀模式,畫面上要明確標示「觀眾模式」

---

## 5. 事件串流(UI 唯一資料來源)

**這是讓兩個協定 UI 自動統一的關鍵。** 兩個協定都吐同一份事件,UI 不需要知道自己在跑哪個協定。

WebSocket,Channel → 所有前端(Alice / Bob / Eve / Stage)。

```json
{
  "v": 1,
  "seq": 1024,
  "run_id": "r-20261128-001",
  "protocol": "cluster_dual_chain",
  "event": "round.measured",
  "round": 17,
  "actor": "bob",
  "ts_ns": 1764300000000000000,
  "data": { "...": "每個 event 自己的欄位" }
}
```

### 事件清單(凍結)

| event | actor | `data` 內容 |
|---|---|---|
| `run.started` | system | `params`(N、門檻、protocol spec) |
| `round.prepared` | alice | `resource`、`handles`、`matrix`(製備閘) |
| `packet.sent` | alice | `handles`、`public_rho`、`gates_applied` |
| `packet.tapped` | eve | `action`、`basis`、`outcome`、`resend` |
| `round.measured` | alice \| bob | `chain`、`control_bit`、`matrix`、`outcome`、`bits` |
| `chain.updated` | alice \| bob | `chain`、`from`、`to` |
| `announce.published` | alice \| bob | `kind`、`summary` |
| `test.result` | alice \| bob | `test`(`check`\|`key_sample`)、`error_rate`、`threshold`、`passed` |
| `postprocess.step` | alice \| bob | `step`(`reconcile`\|`verify`\|`amplify`)、`detail` |
| `key.final` | system | `length`、`fingerprint`、`matched` |
| `run.aborted` | system | `reason`、`at_round` |

規則:

- `seq` **嚴格遞增**,前端用它排序與補漏
- 前端斷線重連 → 帶 `?from_seq=N` 補發
- **協定不得新增事件類型。** 有新資訊放進 `data` 裡
- `data` 裡協定專屬的欄位可自由定義,但前端共用元件只讀上表列出的欄位

---

## 6. 協定介面(Python)

每個協定 = `protocols/<id>/` 底下一個 package,實作 `core.protocol_base` 的介面。

```python
# core/protocol_base/spec.py
@dataclass(frozen=True)
class ProtocolSpec:
    id: str                          # "cluster_dual_chain"
    display_name_zh: str
    display_name_en: str
    quantum_resource: str            # "cluster4"
    qubits_prepared_per_round: int
    qubits_sent_per_round: int
    bits_per_round: int
    lightweight_party: Literal["alice", "bob"]
    chains: tuple[str, ...]          # ("KEY", "CHECK")
    reference: str                   # 論文出處
```

```python
# core/protocol_base/protocol.py
class LQKDProtocol(Protocol):
    spec: ClassVar[ProtocolSpec]

    # ---- Alice 側 ----
    def prepare_round(self, ctx: RunContext, round_idx: int) -> RoundResource:
        """製備本輪資源,回傳全部 handle 與要送出去的 handle。"""

    def decode_round(self, ctx: RunContext, round_idx: int,
                     announced: Announcement) -> BitBlock:
        """用公布的古典資訊解碼本輪,回傳位元區塊。"""

    # ---- Bob 側 ----
    def receive_round(self, ctx: RunContext, round_idx: int,
                      packet: QPacket) -> BobRecord:
        """選鏈、讀 control bit、套閘、Z 基底測量、更新鏈。"""

    # ---- 公布與測試 ----
    def announce_after_transmission(self, ctx: RunContext) -> Announcement: ...
    def check_test(self, ctx: RunContext) -> TestResult: ...
    def key_sampling_test(self, ctx: RunContext) -> TestResult: ...

    # ---- 後處理 ----
    def build_raw_strings(self, ctx: RunContext) -> tuple[Bits, Bits]: ...
    def postprocess(self, ctx: RunContext, x: Bits, y: Bits) -> FinalKey: ...
```

硬規則:

1. 協定**只能**透過 `ctx.substrate` 碰量子態,不得自己存態向量
2. 協定**不得**呼叫 `GET /reduced`
3. 協定**不得**新增事件類型,只能往 `data` 塞欄位
4. 協定**不得** import 另一個協定的 package
5. 每個協定都要附一份 `tests/test_<id>_ideal.py`:理想無噪聲下,雙方金鑰必須 100% 一致
6. 每個協定都要附一份 `tests/test_<id>_intercept.py`:Eve 全程攔截時,錯誤率必須落在論文預測範圍內

---

## 7. 環境變數

見 `.env.example`。所有 host/port 一律從環境變數讀,**不准寫死**。

---

## 變更紀錄

| 日期 | 版本 | 改了什麼 | 誰同意 |
|---|---|---|---|
| 2026-11-28 | v0.1 | 初版草案 | — |
