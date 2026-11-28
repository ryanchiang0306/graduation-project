# 契約:封包 / 事件 / 協定介面

> 狀態:**草案 v0.3** — 架構已定案(2026-11-29),細節待階段 1 結束時凍結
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
| 矩陣 | row-major 的二維陣列,元素是複數 → `{"dim":4,"data":[[[re,im],...],...]}` |
| handle | qubit 的字串識別碼。規則見 §1.6 |
| **比率** | **不得用 float。** 一律 `{"num":3,"den":128}`(見下方「為什麼不准用 float」) |
| 位元 | 整數 `0` 或 `1`,不是 `true`/`false`、不是 `"0"` |
| 必填 | **所有欄位都必填。** 沒有值就填 `null`,不准省略欄位 |
| 未知欄位 | 收到不認識的欄位要**忽略**,不得報錯(方便往後擴充) |

### 為什麼不准用 float

古典通道訊息要算 HMAC(§3.2),而 HMAC 算的是序列化後的 bytes。
Python 的 `repr(0.1+0.2)` 和 JavaScript 的 `JSON.stringify(0.1+0.2)` 不保證一樣,
一不一樣就驗章失敗。所以:

- **錯誤率、效率這類比率** → `{"num":..., "den":...}` 兩個整數
- **振幅、矩陣元素** → 允許 float,但**只出現在不簽章的訊息裡**(量子封包、事件串流)
- 要顯示百分比 → 前端自己算 `num/den`,不要放進訊息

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
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "round":17, "resource":"cluster4" }

// response
{ "v":1, "handles":["q17.a1","q17.a2","q17.b1","q17.b2"], "n_qubits":4,
  "alice_handles":["q17.a1","q17.a2"], "bob_handles":["q17.b1","q17.b2"] }
```

qubit 名稱**不由呼叫方指定**,由資源定義決定(§1.6)。回應直接告訴你哪些屬於哪一側,
protocol 不用自己猜。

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

### 1.6 資源註冊與 handle 規則

#### 資源註冊介面

```python
# core/substrate/resources.py
import numpy as np
from dataclasses import dataclass
from typing import Callable

@dataclass(frozen=True)
class ResourceSpec:
    name: str                        # 小寫 snake_case,例 "cluster4"
    qubit_names: tuple[str, ...]     # ("a1", "a2", "b1", "b2") — 順序 = 張量積順序
    alice_qubits: tuple[str, ...]    # ("a1", "a2")
    bob_qubits:   tuple[str, ...]    # ("b1", "b2")
    build: Callable[[], np.ndarray]  # 回傳 2^n 維 complex128 向量
    description: str                 # 給 UI 顯示,例 "四量子位元 cluster state"

def register(spec: ResourceSpec) -> None: ...
def get(name: str) -> ResourceSpec: ...
```

註冊時 Substrate 會驗證,不符就拋錯**不讓程式啟動**:

1. `build()` 回傳的向量長度 = `2 ** len(qubit_names)`
2. `‖ψ‖ = 1`(容差 `1e-12`)
3. dtype 是 `complex128`
4. `alice_qubits ∪ bob_qubits == qubit_names`,且**交集為空**
5. `name` 沒被註冊過(**不准覆寫別人的資源**)

註冊位置:各協定 package 的 `__init__.py`。**不准改別人註冊的資源。**

協定 A 的註冊範例:

```python
register(ResourceSpec(
    name="cluster4",
    qubit_names=("a1", "a2", "b1", "b2"),
    alice_qubits=("a1", "a2"),
    bob_qubits=("b1", "b2"),
    build=_build_cluster4,
    description="四量子位元 cluster state",
))
```

#### handle 格式

```
handle = "q" + str(round) + "." + qubit_name
例:q17.b1
```

- `round` 是十進位整數,**不補零**(`q7.b1`,不是 `q07.b1`)
- `qubit_name` 必須出現在該資源的 `qubit_names` 裡
- handle 在一個 run 裡唯一。跨 run 不保證唯一,所以每個請求都要帶 `run_id`

#### 哪些 handle 屬於哪一側

**由 `ResourceSpec` 決定,不准靠名稱開頭猜。**

之前的規則是「名稱以 `a` 開頭就是 Alice 側」—— 這個規則已廢除,因為組員取名 `alice1`
或 `qa` 就破功。改成由資源宣告,`POST /alloc` 的回應直接給 `alice_handles` 與
`bob_handles`。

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

| 欄位 | 說明 |
|---|---|
| `handles` | 這輪真的被送出去的 qubit。**不得包含 Alice 留著的 handle** |
| `gates_applied` | 這輪已套用的閘,給 UI 畫矩陣用 |
| `public_rho` | 約化密度矩陣,給 UI 顯示。協定邏輯不得讀 |
| `ts_ns` | 送出時間 |

**執行時強制檢查(不是 CI grep):** `core/channel` 在送出封包前比對
`ResourceSpec.bob_qubits`,`handles` 裡出現任何不屬於 Bob 側的 qubit 就
**拋例外並中止整個 run**。

```python
# core/channel/send.py
spec = resources.get(packet.resource)
allowed = {f"q{packet.round}.{n}" for n in spec.bob_qubits}
if not set(packet.handles) <= allowed:
    raise ContractViolation(
        f"封包含非 Bob 側 handle:{set(packet.handles) - allowed}")
```

對應測試:`tests/test_channel_no_alice_leak.py`。

---

## 3. 古典通道:已認證訊息

Alice ↔ Bob,雙向,帶 MAC。Eve 可讀、不可改。

### 3.1 訊息格式

```json
{
  "v": 1,
  "type": "classical",
  "run_id": "r-20261129T084500Z-a3f91c",
  "seq": 42,
  "from": "alice",
  "ts_ns": 1764300000000000000,
  "payload": { "kind": "announce.chains", "...": "..." },
  "mac": "hmac-sha256:9f2a1c..."
}
```

`from` ∈ `"alice"` | `"bob"`。

### 3.2 MAC 算法(兩邊必須完全一致)

**正規化規則:**

1. 取整個訊息物件,**移除 `mac` 欄位**
2. 序列化成 JSON:**key 依字典序排序**、**分隔符號無空白**(`,` 和 `:`)、不轉義非 ASCII
3. 編碼成 UTF-8 bytes
4. `HMAC-SHA256(key, bytes)`,key 是 `CLASSICAL_MAC_KEY` 的 UTF-8 bytes
5. 輸出 `"hmac-sha256:" + 小寫 hex`

**payload 裡不准出現 float**(§0)。這是為了讓 Python 和 JavaScript 序列化結果位元級相同。

Python:

```python
import hmac, hashlib, json

def canonical(msg: dict) -> bytes:
    body = {k: v for k, v in msg.items() if k != "mac"}
    return json.dumps(
        body, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")

def sign(msg: dict, key: bytes) -> str:
    return "hmac-sha256:" + hmac.new(key, canonical(msg), hashlib.sha256).hexdigest()

def verify(msg: dict, key: bytes) -> bool:
    # 一定要用 compare_digest,不准用 ==(時序攻擊)
    return hmac.compare_digest(msg.get("mac", ""), sign(msg, key))
```

TypeScript(前端若要驗章):

```ts
// JSON.stringify 不會排序 key,必須自己來
function canonical(msg: Record<string, unknown>): string {
  const walk = (v: unknown): string => {
    if (v === null || typeof v !== "object") return JSON.stringify(v);
    if (Array.isArray(v)) return "[" + v.map(walk).join(",") + "]";
    const o = v as Record<string, unknown>;
    return "{" + Object.keys(o).sort()
      .map(k => JSON.stringify(k) + ":" + walk(o[k])).join(",") + "}";
  };
  const { mac, ...body } = msg;
  return walk(body);
}
```

對應測試:`tests/test_mac_vectors.py` —— 固定幾組訊息與金鑰,比對寫死的 hex。
前端也要有同一組測試向量,**兩邊算出來必須一樣**。

### 3.3 重播與順序

- `seq` 由**發送方**維護,每個 run 從 `1` 開始,每發一則 **+1**
- 收到 `seq <= 該發送方的上一個 seq` → **丟棄**(重播)
- 收到 `run_id` 不是當前 active run → **丟棄**
- 驗章失敗 → **丟棄並中止 run**,發 `run.abort`,`reason = "mac_verify_failed"`
- 丟棄的訊息不回應、不回報給對方(避免變成預言機)

### 3.4 payload.kind

`payload.kind` 由各協定自行定義,但**以下幾個是共用的**,UI 靠它們畫流程:

| kind | 由誰發 | 時機 |
|---|---|---|
| `run.params` | alice | 開跑前公布 N、門檻值等參數 |
| `run.ack` | bob | 確認接受這個 run,Alice 收到才開始量子傳輸 |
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

### `data` 型別定義(凍結)

後端用 Python dataclass、前端用 TS interface,**兩邊欄位名稱與型別必須一致**。
以 TS 為準:

```ts
// ---- 基礎型別 ----
type Bit      = 0 | 1;
type Basis    = "Z" | "X";
type Actor    = "alice" | "bob" | "eve" | "system";
type Complex  = [number, number];                      // [re, im]
type Matrix   = { dim: number; data: Complex[][] };
type Ratio    = { num: number; den: number };          // 不用 float
type GateRef  = { label: string; matrix: Matrix | null };

// ---- 信封 ----
interface EventEnvelope<E extends string, D> {
  v: 1;
  seq: number;
  run_id: string;
  protocol: string;
  event: E;
  round: number | null;        // 非輪次事件填 null
  actor: Actor;
  ts_ns: number;
  data: D;
}

// ---- 各事件的 data ----
interface RunStarted {
  params: { rounds_n: number; min_key_rounds: number; min_check_rounds: number;
            threshold_check: Ratio; threshold_key: Ratio };
  spec:   { id: string; display_name_zh: string; display_name_en: string;
            quantum_resource: string; qubits_prepared_per_round: number;
            qubits_sent_per_round: number; bits_per_round: number;
            lightweight_party: "alice" | "bob"; chains: string[] };
}

interface RoundPrepared {
  resource: string;
  handles: string[];
  alice_handles: string[];
  bob_handles: string[];
  matrix: GateRef;             // 製備用的閘(或 null,若直接寫入態)
}

interface PacketSent {
  handles: string[];
  public_rho: Matrix;
  gates_applied: GateRef[];
}

interface PacketTapped {
  action: "pass" | "measure_resend" | "block";
  basis: Basis | null;         // action != "measure_resend" 時為 null
  outcome: Bit[] | null;
  resend: "as_measured" | "random" | null;
  by_control: boolean;         // 是否由握有控制權的手機下的決定
}

interface RoundMeasured {
  chain: string;               // "KEY" | "CHECK" | 協定自訂
  control_bit: Bit;
  matrix: GateRef;             // 這輪實際套用的閘
  outcome: Bit[];              // 原始測量結果
  bits: Bit[];                 // 映射後的位元(Alice 側會與 outcome 不同)
}

interface ChainUpdated { chain: string; from: Bit; to: Bit }

interface AnnouncePublished { kind: string; summary: string }

interface TestResult {
  test: "check" | "key_sample";
  errors: number;              // Hamming 距離總和
  samples: number;             // 測了幾個位元
  rate: Ratio;                 // errors / samples
  threshold: Ratio;
  passed: boolean;
}

interface PostprocessStep {
  step: "reconcile" | "verify" | "amplify";
  detail: string;
  ok: boolean;
}

interface KeyFinal {
  length: number;
  fingerprint: string;         // SHA-256 前 16 hex,不是金鑰本身
  matched: boolean;
}

interface RunAborted { reason: string; at_round: number | null }
```

> `fingerprint` 刻意只放指紋 —— **最終金鑰不准進事件串流**,因為 Eve 的手機也訂閱這條串流。

協定專屬欄位放在 `data` 的 `extra` 子物件裡:

```ts
interface WithExtra { extra: Record<string, unknown> }
```

共用元件**只讀上面定義的欄位**,`extra` 只給協定自己的畫面用。

規則:

- `seq` **嚴格遞增**,從 `1` 開始,前端用它排序與補漏
- 前端斷線重連 → 帶 `?from_seq=N` 補發
- **協定不得新增事件類型。** 有新資訊放進 `data.extra`
- 所有欄位**必填**,沒值填 `null`
- 事件串流**不簽章**(所以允許 float),但也**不得含機密**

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

## 7. Run 生命週期

### `run_id` 格式

```
r-<YYYYMMDD>T<hhmmss>Z-<6 位小寫 hex>
例:r-20261129T084500Z-a3f91c
```

時間是 **UTC**。後面 6 位 hex 用密碼學隨機數,避免同一秒開兩個 run 撞號。

### 誰能開 run

**只有 Alice。** Bob 和 Eve 都不能發起。

### 流程

```
① Alice 產生 run_id
② Alice → Bob:  classical { kind: "run.params" },  seq = 1
③ Bob 驗章通過 → 設為 active run → 回 { kind: "run.ack" }
④ Alice 收到 ack → 才開始量子傳輸
⑤ 跑完 / 中止 → 這個 run_id 作廢
```

步驟 ④ 很重要:**沒收到 ack 不准開始傳 qubit**,否則 Bob 還沒準備好,輪次會對不上。

### 規則

- **同時只有一個 active run。** Alice 要開新的,必須先對舊的發 `run.abort`
- Bob / Eve 收到 `run_id` 不是 active run 的訊息 → 丟棄(§3.3)
- `run.params` 進來時:
  - Channel 把事件 `seq` 重設為 `1`
  - Substrate **釋放上一個 run 的所有 handle**
  - Eve 的控制權重新分配(第一支連上的拿到)
- **中止過的 run_id 不准重用**
- Run 結束後 Substrate 要清掉該 run 的態,不然記憶體會一直長

### 中止原因(`run.abort` 的 `reason`)

| reason | 誰發 | 時機 |
|---|---|---|
| `mac_verify_failed` | 任一方 | 驗章失敗 |
| `check_threshold_exceeded` | alice | CHECK 錯誤率超標 |
| `key_threshold_exceeded` | bob | KEY 抽樣錯誤率超標 |
| `insufficient_chain_rounds` | alice | 某條鏈輪數低於下限 |
| `round_index_mismatch` | 任一方 | 輪次對不上(封包遺失 / 被 Eve 丟棄) |
| `reconciliation_failed` | bob | 協調解碼失敗 |
| `verification_failed` | bob | 金鑰驗證 tag 不符 |
| `no_positive_key_length` | alice | 安全界限算出來 l ≤ 0 |
| `contract_violation` | system | 程式違反契約(例如封包含 Alice 側 handle) |
| `operator_reset` | alice | 現場按了重設 |

---

## 8. 環境變數

見 `.env.example`。所有 host/port 一律從環境變數讀,**不准寫死**。

---

## 變更紀錄

| 日期 | 版本 | 改了什麼 | 誰同意 |
|---|---|---|---|
| 2026-11-28 | v0.1 | 初版草案 | — |
| 2026-11-29 | v0.2 | 架構定案採用 Substrate 版(ADR-001) | ryanchiang |
| 2026-11-29 | v0.3 | 補上會讓兩人程式對不上的缺口:<br>§0 禁用 float、必填規則<br>§1.6 資源註冊介面與 handle 規則<br>§2 Alice handle 檢查改成執行時強制<br>§3.2 MAC 算法(正規化 + 程式碼 + 測試向量)<br>§3.3 重播與順序<br>§5 事件 `data` 型別定義<br>§7 Run 生命週期與中止原因 | ryanchiang |
