# 契約:封包 / 事件 / 協定介面

> 狀態:**草案 v0.9.9** — 2026-12-10 拿掉後處理安全界限(最終長度 = raw key 長度)、暫停時可逐輪送與回看；KEY 抽樣輪號進公開事件 extra；待 LJLiu review
> 架構決定:**採用 Substrate 版**。理由見 [`40-decisions.md`](40-decisions.md) ADR-001。
> **凍結後任何改動都必須兩人同意並開 PR。** 這份檔案是兩人程式能對接的唯一依據。

欄位名稱使用 **snake_case 英文**；事件與訊息種類使用本文列出的點分名稱（例如 `run.started`），不得自行改名或本地化。
UI 顯示文字另見 `docs/20-ui-guide.md`。

---

## 0. 總則

| 原則 | 說明 |
|---|---|
| 版本欄位 | 每個訊息都帶 `v`(整數)。目前 `v = 1` |
| 時間 | `ts_ns`，Unix epoch 奈秒的**十進位字串**，避免超過 JavaScript 安全整數；例如 `"1795941900000000000"` |
| 複數 | 一律表示成 `[re, im]` 兩個 float。**不准用字串** |
| 矩陣 | row-major 的二維陣列,元素是複數 → `{"dim":4,"data":[[[re,im],...],...]}` |
| handle | qubit 的字串識別碼。規則見 §1.6 |
| **比率** | **不得用 float。** 一律 `{"num":3,"den":128}`(見下方「為什麼不准用 float」) |
| 位元 | 整數 `0` 或 `1`,不是 `true`/`false`、不是 `"0"` |
| 必填 | 本文型別列出的欄位必填；**只有宣告可為 null 的欄位**才可填 `null`。非 null 欄位缺值必須拒絕，不能任意補 null；`extra` 預設 `{}` |
| 未知欄位 | 收到不認識的欄位要**忽略**,不得報錯(方便往後擴充) |

### 為什麼不准用 float

古典通道訊息要算 HMAC(§3.2),而 HMAC 算的是序列化後的 bytes。
例如 Python JSON 將浮點數 `1.0` 輸出為 `1.0`，JavaScript 則輸出為 `1`；bytes 不同會導致驗章失敗。所以:

- **錯誤率、效率這類比率** → `{"num":..., "den":...}` 兩個整數
- **振幅、矩陣元素、測量機率** → 允許有限 float，出現在 Substrate API、量子封包或事件串流；不放入已認證古典訊息。禁止 NaN、Infinity
- 要顯示百分比 → 前端自己算 `num/den`,不要放進訊息

JSON 的一般整數限於 `-(2^53-1)` 至 `2^53-1`，不得傳浮點型別或 `-0` 到 MAC 訊息。更大的計數與時間使用十進位字串。Ratio 的 `den > 0`、`0 <= num <= den`；沒有樣本時不產生比率，依 §7 中止。

### 信任邊界

這是受信任模擬器下的教學模型。Alice／Bob 的後端持有各自紀錄；Substrate 持有聯合態；Channel 協調傳輸。Eve 手機只使用 tap，不能直接呼叫 Substrate、讀私有事件或取得 `CLASSICAL_MAC_KEY`。不得把 MAC 金鑰打包進前端或共用的 `.env` 輸出。

Substrate 必須依受認證的服務身分、active run、handle 所有權與傳輸階段授權操作；`run_id` 與可猜測 handle **不是授權憑證**。傳輸中的 Bob 側 handle 由 Channel 在 tap 期間操作，交付後才轉給 Bob；Alice 只能操作自己保留的部分。具體憑證發放與私有服務連線方式須在階段 1 定稿，未完成前不能宣稱 demo 的權限模型已生效。

此模型不抵抗主機管理者、模擬器記憶體或私有服務連線被攻陷；一般 LAN 封包也沒有未知量子態的不可複製性。公開密度矩陣與部分攻擊模擬不足以證明完整 QKD 安全。

---

## 1. Substrate API(量子基質)

Substrate 是唯一持有聯合態的地方。它只接受**物理上合法且已授權**的請求；本節為待實作的規格。

- 跑在 **PC1**,預設 port `9000`。是一個 Python 模組,不是額外一台機器
- Alice／Bob 的服務與 Channel 只拿到 **handle（字串編號）**，拿不到執行中的態向量；Eve 手機僅透過 tap 由 Channel 代為操作
- **沒有任何端點可以讀取執行中聯合態向量或複製未知態。** 測量依 Born rule 抽樣並更新狀態；對本徵態的測量不一定改變狀態
- Substrate 扮演的是**物理定律**,不是通訊的參與者。Demo 時要向觀眾明講這點

Base URL:`http://<SUBSTRATE_HOST>:<SUBSTRATE_PORT>`

### 1.0 認證、角色與保管權

每個請求帶 `Authorization: Bearer <token>`。token 由環境變數 `SUBSTRATE_TOKEN_ALICE`／`_BOB`／`_CHANNEL`／`_UI` 設定，四者互不相同；缺少或錯誤回 `401`。Eve 沒有 token。

| 角色 | 可呼叫 |
|---|---|
| `alice` | `/run/start`、`/run/end`、`/alloc`、`/handoff`（→ channel）、對自己保管的 handle `/gate`、`/measure` |
| `channel` | `/handoff`（→ bob）、對自己保管的 handle `/gate`、`/measure`、`/prepare` |
| `bob` | 對自己保管的 handle `/gate`、`/measure` |
| `ui` | `/reduced` |

每個 handle 同時只有一個保管者，只有保管者能操作，否則回 `403`：

```
alloc 後：Alice 側 → alice（永遠不離開）；Bob 側 → alice（尚未送出）
/handoff：alice → channel（送上量子通道）→ bob（交付）。只能往前，Alice 側不能移交
```

錯誤回應一律 `{ "v":1, "error":"<訊息>" }`。狀態碼：格式錯誤 `400`、未認證 `401`、角色或保管權不符 `403`、handle／資源／round 不存在 `404`、run 不是 active 或狀態衝突 `409`。跨輪（跨 alloc）的聯合操作不支援，回 `400`。

### 1.1 `POST /alloc` — 製備一組 qubit

```json
// request
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "round":17, "resource":"cluster4" }

// response
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.a1","q17.a2","q17.b1","q17.b2"], "n_qubits":4,
  "alice_handles":["q17.a1","q17.a2"], "bob_handles":["q17.b1","q17.b2"] }
```

qubit 名稱**不由呼叫方指定**,由資源定義決定(§1.6)。回應直接告訴你哪些屬於哪一側,
protocol 不用自己猜。

### 1.2 `POST /gate` — 套用閘矩陣

```json
// request
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.b1"],
  "matrix": { "dim":2, "data":[[[0.7071067811865476,0],[0.7071067811865476,0]],[[0.7071067811865476,0],[-0.7071067811865476,0]]] },
  "label":"H" }

// response
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "ok":true }
```

規則:

- `matrix.dim` 必須是 `2^len(handles)`，`data` 必須是同大小方陣；元素必須有限，否則回 `400`
- Substrate 檢查 `max(abs(U†U-I)) <= 1e-12`，不是么正矩陣就回 `400`
- `label` 只給 UI 顯示用,不影響運算
- handles 不得重複；套閘的張量順序依 request 中的 handles 順序，基底採 big-endian（第一顆對應最高位）。未知／跨 run handle 拒絕，越權回 `403`

### 1.3 `POST /measure` — 投影測量與狀態更新

```json
// request
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.b1","q17.b2"], "basis":"Z" }

// response
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "outcome":[1,0], "probability":0.25, "collapsed":true }
```

規則:

- `basis` ∈ `"Z"` | `"X"`
- 使用對應基底的投影算符依 Born rule 抽樣，並正規化測後聯合態；`collapsed: true` 表示已執行投影更新，不保證向量與測前不同
- 同一組 handle 在**相同基底且沒有中間操作**時重測會回同一結果。換基底或先套閘可能改變結果
- X 基底 outcome `0`／`1` 分別對應 `|+⟩`／`|-⟩`；測後仍是 X 本徵態，不能直接當作 Z 基底 `|0⟩`／`|1⟩`
- 回傳機率是該次條件測量機率，只供有權的服務使用；Eve tap 不回傳它

### 1.4 `POST /prepare` — 重新製備(給 Eve 重送用)

```json
// request
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.b1","q17.b2"], "state":[[1,0],[0,0],[0,0],[0,0]] }

// response
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "ok":true }
```

僅供 Channel 的 Eve 重送操作，選定 handles 必須已完整以逐顆 Z／X 投影測量、與其餘系統分離，否則回 `409`。新態須為長度 `2^len(handles)` 的有限複數向量且歸一（容差 `1e-12`）；重置這些子系統不得改變其餘系統的條件態。`as_measured` 使用相同測量基底的本徵態，`random` 則在該基底均勻選位元後製備。

### 1.5 `GET /reduced` — 約化密度矩陣(**教學用,禁止給協定邏輯用**)

```json
// GET /reduced?v=1&run_id=r-20261129T084500Z-a3f91c&round=17&resource=cluster4
// response：以下 I₄/4 僅示範待驗證的協定 A 公開初始資源
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.b1","q17.b2"],
  "rho": { "dim":4, "data":[[[0.25,0],[0,0],[0,0],[0,0]],[[0,0],[0.25,0],[0,0],[0,0]],[[0,0],[0,0],[0.25,0],[0,0]],[[0,0],[0,0],[0,0],[0.25,0]]] }, "purity":0.25 }
```

> ⚠️ **這是 UI 教學端點。** 真實世界沒辦法從單一份拷貝量出 ρ。
> 協定邏輯與 Eve 不得呼叫；靜態工具只能找常見呼叫字樣，必須另有執行時權限檢查。
> 只回傳公開資源定義的 Bob 側初始約化態，不能接受任意 Alice／聯合 handles，也不回傳執行中測量結果所條件化的密度矩陣。它不是偷看執行中聯合態的端點。

量子封包的 `public_rho` 由受信任資源層建立公開初始快照，不能由協定呼叫 `/reduced` 取得，也不因 Eve／Bob 測量更新成含私有結果的條件態。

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
    build: Callable[[], np.ndarray]  # 初始態工廠；Substrate 呼叫，回傳 2^n 維 complex128 向量
    description: str                 # 給 UI 顯示,例 "四量子位元 cluster state"

def register(spec: ResourceSpec) -> None: ...
def get(name: str) -> ResourceSpec: ...
```

註冊時 Substrate 會驗證,不符就拋錯**不讓程式啟動**:

1. `build()` 回傳一維有限向量，長度 = `2 ** len(qubit_names)`；名稱及兩側清單都不得重複
2. `‖ψ‖ = 1`(容差 `1e-12`)
3. dtype 是 `complex128`
4. `alice_qubits ∪ bob_qubits == qubit_names`,且**交集為空**
5. `name` 沒被註冊過(**不准覆寫別人的資源**)

註冊位置:各協定 package 的 `__init__.py`。**不准改別人註冊的資源。**

`build()` 可建立公開的初始向量，僅將工廠交給 Substrate；這是初始化例外，協定執行流程仍不得持有或取回聯合態。註冊時與每次配置時都須驗證實際回傳向量；同一 `(run_id, round)` 只允許配置一次。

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

兩側歸屬由 ryanchiang、LJLiu 各自的資源宣告決定，不由 `a`／`b` 前綴猜測；`POST /alloc` 的回應直接給 `alice_handles` 與 `bob_handles`。

### 1.7 `POST /handoff` — 移交保管權

```json
// request（Alice 送出）
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.b1","q17.b2"], "to":"channel" }
// request（Channel 交付）
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "handles":["q17.b1","q17.b2"], "to":"bob" }

// response
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "ok":true }
```

只允許 alice → channel、channel → bob；呼叫者必須是目前保管者。handles 含 Alice 側 qubit 回 `403`。

### 1.8 `POST /run/start`、`POST /run/end` — run 範圍

```json
// request（兩者相同）
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c" }

// response
{ "v":1, "run_id":"r-20261129T084500Z-a3f91c", "ok":true }
```

只有 Alice 能呼叫。`/run/start` 釋放上一個 run 的全部 handle 並設為 active run（§7）；`run_id` 格式錯誤回 `400`，用過的 `run_id` 回 `409`（含已結束或被取代的）。`/run/end` 清掉該 run 的態。其他端點的 `run_id` 不是 active run 時回 `409`。已用 ID 目前只存在記憶體，Substrate 重啟後不保留。

---

## 2. 量子通道:矩陣封包

Alice → Channel → Bob,WebSocket,單向。

```json
{
  "v": 1,
  "type": "qpacket",
  "run_id": "r-20261129T084500Z-a3f91c",
  "protocol": "cluster_dual_chain",
  "resource": "cluster4",
  "round": 17,
  "handles": ["q17.b1", "q17.b2"],
  "gates_applied": [
    { "label": "prepare cluster4", "matrix": null }
  ],
  "public_rho": { "dim":4, "data":[[[0.25,0],[0,0],[0,0],[0,0]],[[0,0],[0.25,0],[0,0],[0,0]],[[0,0],[0,0],[0.25,0],[0,0]],[[0,0],[0,0],[0,0],[0.25,0]]] },
  "ts_ns": "1795941900000000000"
}
```

| 欄位 | 說明 |
|---|---|
| `handles` | 這輪真的被送出去的 qubit。**不得包含 Alice 留著的 handle** |
| `resource` | 已註冊資源名稱，必須與本 run 的 protocol spec 及該 round 的配置一致 |
| `gates_applied` | `GateRef[]`，只列已公開的資源製備資料，不能夾帶依私有位元決定的操作 |
| `public_rho` | 公開資源的 Bob 側初始約化態快照；協定邏輯不得讀，不能替換為測量後條件態 |
| `ts_ns` | 送出時間 |

**執行時強制檢查(不是 CI grep):** `core/channel` 在送出封包前比對
`ResourceSpec.bob_qubits`,`handles` 裡出現任何不屬於 Bob 側的 qubit 就
**拋例外並中止整個 run**。

還須拒絕重複／遺漏 handles、未知資源、重複輪次、錯誤 run，以及與 Substrate 配置紀錄不符的資源；以下片段僅示範「不洩漏 Alice handle」這一項。

```python
# core/channel/packet.py(PacketGuard.check)
spec = resources.get(packet.resource)
allowed = {f"q{packet.round}.{n}" for n in spec.bob_qubits}
if not set(packet.handles) <= allowed:
    raise ContractViolation(
        f"封包含非 Bob 側 handle:{set(packet.handles) - allowed}")
```

對應測試:`tests/test_channel_no_alice_leak.py`。

### 2.1 部署:Channel 的 `/ws/peer`(v0.6)

Alice、Bob 程式各用一條 WebSocket 連 `ws://<CHANNEL_HOST>:<CHANNEL_PORT>/ws/peer`,
`Authorization: Bearer <CHANNEL_TOKEN_ALICE|BOB>`(token 錯 → close 4401)。同一條連線承載:

| `type` | 方向 | 說明 |
|---|---|---|
| `classical` | 雙向 | §3 的已認證訊息,Channel 原樣轉給對方(對方未連線時先暫存)。**Channel 沒有 MAC 金鑰** |
| `run.begin` | alice → channel | `{run_id, protocol, resource, rounds_n}`;Channel 開新 run(PacketGuard、Substrate 保管權、事件序號、Eve 控制權) |
| `run.begin.ok` | channel → alice | 開好了才可送第一個 `qpacket` |
| `qpacket` | alice → channel → bob | §2 封包。Channel 做執行時檢查、交給 Eve tap、處理保管權後轉給 Bob |
| `qpacket.ack` | channel → alice | `{round, delivered}`;`delivered=false` 代表被 Eve 丟棄 |
| `event.publish` | 雙向 → channel | `{actor, event, round, data, private_fields, public_extra}`;`actor` 只能是自己或 `system` |
| `channel.error` | channel → 送出者 | `{reason:"contract_violation", detail, round?}`;收到者要中止 run |

Alice 每送一個 `qpacket` 都等 `qpacket.ack` 再送下一輪。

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
  "ts_ns": "1795941900000000000",
  "payload": { "kind": "run.abort", "reason": "operator_reset" },
  "mac": "hmac-sha256:<64 位小寫 hex，此處為格式示意>"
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

簽章與驗章前都先驗證 schema 與正規化輸入：物件 key 限 ASCII snake_case，值只允許 null、boolean、安全範圍整數、合法 Unicode 字串、陣列與普通物件；拒絕重複 key、孤立 surrogate、undefined、BigInt、NaN／Infinity。下列函式只展示已驗證資料的序列化與簽章，不取代輸入驗證。

Python:

```python
import hmac, hashlib, json

def canonical(msg: dict) -> bytes:
    body = {k: v for k, v in msg.items() if k != "mac"}
    return json.dumps(
        body, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode("utf-8")

def sign(msg: dict, key: bytes) -> str:
    return "hmac-sha256:" + hmac.new(key, canonical(msg), hashlib.sha256).hexdigest()

def verify(msg: dict, key: bytes) -> bool:
    # 一定要用 compare_digest,不准用 ==(時序攻擊)
    return hmac.compare_digest(msg.get("mac", ""), sign(msg, key))
```

TypeScript（交叉驗證與測試用；不可把共用 MAC 金鑰交給 Eve 或 Stage 前端）：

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
- 先驗證結構與 MAC，再更新 sequence／run 狀態；不可信訊息不得先改動本地計數
- 收到 `run_id` 不是當前 active run → **丟棄**，但經認證的 Alice `run.params` 可依 §7 啟動新 run
- 驗章失敗 → **丟棄並中止 run**,發 `run.abort`,`reason = "mac_verify_failed"`
- 重播／非 active run 的訊息靜默丟棄；驗章失敗的 active run 以獨立、有效簽章的 `run.abort` 通知對方，不回傳收到的錯誤內容
- 出現 sequence 缺口時先停止後續處理，重連補齊或依 §7 中止，不得跳過缺失的協定步驟

### 3.4 payload.kind

`payload.kind` 由各協定自行定義,但**以下幾個是共用的**,UI 靠它們畫流程:

| kind | 由誰發 | 時機 |
|---|---|---|
| `run.params` | alice | 開跑前公布 N、門檻值等參數 |
| `run.ack` | bob | 確認接受這個 run,Alice 收到才開始量子傳輸 |
| `run.pace` | alice | 只在量子傳輸期間(第 1 輪之前或兩輪之間):`{paused: true\|false}`。demo 暫停/繼續用,不是協定步驟:收方**不放進協定訊息佇列**;Bob 收到 `paused: true` 後停止倒數封包逾時(暫停上限 30 分鐘,超過以 `transport_timeout` 中止),收到 `false` 重新倒數。改速度不送訊息 |
| `transmission.complete` | bob | 全部輪次收完;`{rounds, announcements}`,`announcements` 是緊接著要送的公布訊息數 |
| `announce.initial_settings` | bob | 公布初始 control bit |
| `announce.chains` | bob | 公布鏈分配 |
| `decode.complete` | alice | 解碼完成 |
| `disclose.check` | bob | 公布 CHECK 輪結果 |
| `test.check_result` | alice | 回報 CHECK 錯誤率 |
| `disclose.key_sample` | alice | 公布 KEY 抽樣 |
| `test.key_result` | bob | 回報 KEY 抽樣錯誤率 |
| `reconcile.syndrome` | alice | 協調資訊 |
| `verify.tag` | alice | 金鑰驗證 tag `{seed, tag}` |
| `verify.result` | bob | `{ok}`;tag 不符時改送 `run.abort` |
| `amplify.seed` | alice | 隱私放大種子 `{seed, length}` |
| `run.complete` | bob | 雙方都算出最終金鑰,run 結束 |
| `run.abort` | 任一方 | 中止,帶 `reason` |

---

## 4. Eve tap(手機)

手機 → Channel,WebSocket `/ws/eve`(不用認證)。連上先收到 `{v:1, type:"tap.hello", conn_id, control, enabled, run_id}`;斷線重連帶 `?conn_id=` 可保留隊列位置。每個 `tap.decision` 回 `{v:1, type:"tap.ack", accepted, round}`。

### 4.1 Channel → Eve:本輪有封包經過

```json
{ "v":1, "type":"tap.offer", "run_id":"r-20261129T084500Z-a3f91c", "round":17,
  "n_qubits":2, "deadline_ms":3000, "control":true }
```

`control: true` 代表這支手機可以下決定;`false` 只能看(Eve 被關掉時)。

### 4.2 Eve → Channel:決定

```json
{ "v":1, "type":"tap.decision", "run_id":"r-20261129T084500Z-a3f91c", "round":17,
  "action":"measure_resend", "basis":"Z", "resend":"as_measured" }
```

| `action` | 說明 |
|---|---|
| `pass` | 放行,不動它 |
| `measure_resend` | 用 `basis` 執行投影測量並更新狀態，再按 `resend` 重新製備重送 |
| `block` | 丟掉封包(會造成雙方輪次對不上 → 中止) |

`resend` ∈ `"as_measured"`(照測到的結果重送) | `"random"`(隨機重送)。

`pass`／`block` 時 `basis`、`resend` 必須為 `null`；`measure_resend` 時兩者必須有有效值。決定只在當前 run／round、截止前、在線連線上接受；**同一輪可以有多個決定,最後一個生效**(後到的覆蓋先到的)。逾時沒人按視為 `pass`，遲到或重播決定丟棄。

收到該輪 offer 且仍在線的手機都按過 → 提早結束該輪,不等滿 deadline。沒有在線手機,或 Eve 被關掉時,直接放行不等。已結束的輪次不可重作。

### 4.3 Channel → Eve:結果回饋

```json
{ "v":1, "type":"tap.result", "run_id":"r-20261129T084500Z-a3f91c", "round":17,
  "outcome":[1,0], "eve_guess_correct":null,
  "note":"已執行投影測量並重送；測試階段將統計錯誤率。" }
```

> `eve_guess_correct` 僅能依已公開的測試結果回填；對未公開 KEY 位元始終為 `null`。最終金鑰與私有原始位元不得回傳。放行／丟棄時 `outcome` 為 `null`，`note` 依實際動作產生，不顯示「已塌縮」。

### 4.4 控制權規則(v0.8)

- 所有在線手機都能下決定,截止前**最後一個**合法決定生效(現場多人一起玩)
- 斷線在 `EVE_CONTROL_TIMEOUT_SEC`（預設 10 秒）內帶 `?conn_id=` 回來,沿用原本的連線 id;決定截止時間由 `EVE_DECISION_TIMEOUT_MS` 決定
- `tap.result` 廣播給所有在線手機

### 4.5 Eve 開/關(v0.8)

`POST /api/eve {"enabled": bool}`(Channel,不用認證,與 `/api/protocol` 同級)。關掉時每輪直接放行,手機收到
`{v:1, type:"tap.status", enabled:false}` 並進唯讀;再打開送 `enabled:true`。用途:跑大樣本拿金鑰時不用等手機。

`GET /api/health` → `{alice, bob, substrate, phones, eve_enabled}`,給 Stage 開場自檢;不含任何協定資料。

**雙方畫面 QR(v0.9.9)**:Channel `GET /api/info` 帶 `alice_page_url`、`bob_page_url`(`string | null`),監控畫面在 Eve 的
QR 下面畫成 QR code。啟動時給了就用;兩台電腦時 PC1 不知道 PC2 位址,`bob_page_url` 由 Bob 連進 `/ws/peer` 的來源 IP
加 `BOB_PORT` 推出,Bob 還沒連上(或從本機連)時為 `null`。只是網址,不含協定資料。

**Demo 控制在監控畫面(v0.9.3)**:開始、速度、暫停、逐輪全部在投影的監控畫面按。Channel `POST /api/run`、`POST /api/pace`
原封不動轉給同一台的 Alice 程式(Channel 啟動參數 `alice_url`),`GET /api/control` 轉回 Alice 的 `GET /api/status`;
**只准 Channel 那台機器自己呼叫**(判斷同 teach 串流),其他來源一律 `403`,手機與 PC2 按不到。Alice 的同名端點不變。
回看哪一輪改由監控畫面直接寫 Channel `/api/view`,Alice `/api/status` 的 `view` 改讀 Channel(連不到才用自己記的)。
不是協定步驟、不進事件串流;`/api/status` 本來就不含金鑰。

**逐輪(v0.9)**:Alice `POST /api/pace {"step": true}` 只在暫停中有效(否則 409),放行**一輪**後繼續暫停;連按不累積,
也不重送 `run.pace`(Bob 維持暫停狀態、不倒數逾時)。回看哪一輪只是畫面:Alice `POST /api/view {run_id, round|null}`
轉給 Channel 的同名端點,Channel `GET /api/info` 帶 `view_round`(run_id 不符時為 `null`),Alice `/api/status` 帶 `view`。
不是協定步驟、不進事件串流。

**初次示範(v0.9.8)**:Alice `POST /api/run` 帶 `paused: true` → run 一開始就是暫停狀態,**第 1 輪之前就停住**
(`run.ack` 之後、準備第 1 輪之前送 `run.pace {paused:true}`),每次 `/api/pace {step:true}` 送一輪,送完繼續停;
傳輸結束後的檢查與後處理不停。

**說明進行中(v0.9.5)**:任一台 Demo 畫面(監控、Alice、Bob、Stage)按 D → `POST /api/briefing {"on": bool}`
(Channel,不用認證,與 `/api/protocol` 同級;Alice / Bob 程式有同名端點轉送,連不到 Channel 回 502)。狀態留在 Channel
直到改報為止,不設逾時。Channel `GET /api/info` 與 Alice / Bob `GET /api/status` 都帶 `briefing: bool`,所有畫面(含手機 Eve)
據此整個蓋上「說明進行中...」。只是畫面狀態:不是協定步驟、不進事件串流、不擋任何 API、不暫停 run。

---

## 5. 事件串流(UI 唯一資料來源)

**兩個協定使用同一套事件 schema。** 共用 UI 依規格渲染，私有資料由伺服器依訂閱者身分過濾，不能把完整內部事件直接廣播。

WebSocket，Channel → Alice／Bob 各自受認證的私有訂閱，以及 Eve／Stage 的公開訂閱。端點 `/ws/events?stream=public|alice|bob|teach&run_id=&from_seq=`;私有串流要對應的 `CHANNEL_TOKEN_*`,瀏覽器不直接拿 token,而是連自己那台的 Alice／Bob 程式 `/ws/events`,由伺服器端轉接。run 換了或歷史已清除時先送 `{type:"stream.reset", run_id}`。同一名稱可有遮蔽欄位，但只有宣告 nullable 的欄位可以遮蔽為 `null`。

- Alice／Bob 只取得各自的私有測量與鏈紀錄，另加協定已公開的內容；不能把對方 raw key 傳給自己來解碼或驗證
- 公開訂閱的 `round.measured`、`chain.updated` 中，私有欄位填 `null`；公布鏈分配後只能公開鏈別，不能補發私有 KEY 結果。CHECK／KEY 抽樣只能公布已納入測試並從候選金鑰移除的位元
- Eve／Stage 不接收私有 control bit、依它決定的矩陣、未公開鏈別、raw key、最終金鑰或最終金鑰雜湊。重播與 `extra` 同樣要過濾；教學重播需另用不產生可用金鑰的資料
- **teach(v0.9.2)**:投影的監控畫面教學用,雙方的事件都不遮蔽(看得到 control bit、矩陣、量測結果、raw key 位元),讓觀眾看懂每一輪在做什麼。**只准 Channel 那台機器自己連**(本機迴路,或用本機 IP 連自己),其他來源一律 `4403`;手機 Eve 只能訂 `public`。teach 一樣不含最終金鑰。代價:投影畫面上看得到 raw key,這是 Demo 教學的取捨(2026-12-10 ryanchiang 決定)

```json
{
  "v": 1,
  "seq": 1024,
  "run_id": "r-20261129T084500Z-a3f91c",
  "protocol": "cluster_dual_chain",
  "event": "round.measured",
  "round": 17,
  "actor": "bob",
  "ts_ns": "1795941900000000000",
  "data": { "chain":null, "control_bit":null, "matrix":null, "outcome":null, "bits":null, "extra":{} }
}
```

### 事件清單（修訂草案，待凍結）

| event | actor | `data` 內容 |
|---|---|---|
| `run.started` | system | `params`、`spec` |
| `round.prepared` | alice | `resource`、`handles`、`matrix`(製備閘) |
| `packet.sent` | alice | `handles`、`public_rho`、`gates_applied` |
| `packet.tapped` | eve | `action`、`basis`、`outcome`、`resend` |
| `round.measured` | alice \| bob | `chain`、`control_bit`、`matrix`、`outcome`、`bits` |
| `chain.updated` | alice \| bob | `chain`、`from`、`to` |
| `announce.published` | alice \| bob | `kind`、`summary` |
| `test.result` | alice \| bob | `test`(`check`\|`key_sample`)、`errors`、`samples`、`rate`、`threshold`、`passed` |
| `postprocess.step` | alice \| bob | `step`(`reconcile`\|`verify`\|`amplify`)、`detail` |
| `key.final` | system | `length`、`matched`；公開事件不含金鑰指紋 |
| `run.aborted` | system | `reason`、`at_round` |

### `data` 型別定義（修訂草案，待凍結）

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
  ts_ns: string;              // Unix epoch 奈秒十進位字串
  data: D & { extra: Record<string, unknown> };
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
  matrix: GateRef;             // 無單一製備閘時保留 label，內層 matrix 為 null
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
  chain: string | null;        // 未公開且非所屬角色時為 null
  control_bit: Bit | null;
  matrix: GateRef | null;      // 私有操作不得由矩陣間接洩漏
  outcome: Bit[] | null;
  bits: Bit[] | null;
}

interface ChainUpdated { chain: string | null; from: Bit | null; to: Bit | null }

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
  matched: boolean;
}

interface RunAborted { reason: string; at_round: number | null }
```

> 公開最終金鑰的固定 SHA-256 指紋仍會洩漏資訊，短金鑰可被枚舉；因此公開 `key.final` 只顯示經已定案驗證流程得到的 `matched` 與長度。驗證 tag 的洩漏量須納入後處理安全界限。

協定專屬欄位放在 `data` 的 `extra` 子物件裡:

```ts
interface WithExtra { extra: Record<string, unknown> }
```

共用元件**只讀上面定義的欄位**,`extra` 只給協定自己的畫面用。

規則:

- `seq` 對每個 run／授權訂閱串流**嚴格遞增**，從 `1` 開始；不同角色的序號不得混用
- 前端斷線重連 → 帶 `?run_id=<id>&from_seq=N`，以相同權限補發 `seq > N` 的事件；不可跨角色或跨 run 補發。歷史已清除時要求重設畫面，不能混接新 run
- **協定不得新增事件類型。** 有新資訊放進 `data.extra`
- 所有宣告欄位必填，僅 nullable 欄位可為 `null`；`extra` 無資料填 `{}`
- 事件不使用古典通道 HMAC；私有訂閱仍須驗證身分與連線權限，公開訂閱不得含私密資料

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

    # ---- Alice ----
    def prepare_round(self, ctx: RunContext, round_idx: int) -> RoundResource: ...
    def decode(self, ctx: RunContext, announcements: list[dict]) -> None: ...
    def check_test(self, ctx: RunContext, disclosure: dict) -> TestResult: ...
    def key_sample(self, ctx: RunContext) -> dict: ...

    # ---- Bob ----
    def receive_round(self, ctx: RunContext, round_idx: int, packet: QPacket) -> None: ...
    def announcements(self, ctx: RunContext) -> list[dict]: ...
    def disclose_check(self, ctx: RunContext) -> dict: ...
    def key_sampling_test(self, ctx: RunContext, disclosure: dict) -> TestResult: ...

    # ---- 雙方 ----
    def raw_bits(self, ctx: RunContext) -> Bits: ...
```

協定只寫「本協定特有」的部分。`run.params`/`run.ack`、送封包、訊息順序、測試門檻判斷、
後處理、事件都由 `core/runtime` 統一處理,**兩個協定走完全相同的流程**。呼叫順序:

```
Alice                                   Bob
for i in 1..N: prepare_round(i)  ──►    receive_round(i, packet)
                                        announcements()       → transmission.complete + 公布訊息
decode(announcements)            → decode.complete
                                        disclose_check()      → disclose.check
check_test(disclosure)           → test.check_result
key_sample()                     → disclose.key_sample        (協定類別 key_sampling = False 時跳過這兩步,v0.9.6)
                                        key_sampling_test()   → test.key_result
raw_bits()                              raw_bits()
```

共用型別(`core/protocol_base/types.py`):

| 型別 | 欄位 |
|---|---|
| `RunContext` | `run_id`、`role`、`params: RunParams`、`substrate: SubstrateClient`、`events: EventSink`、`rng`、`state: dict`(協定自己的古典紀錄) |
| `RoundResource` | `round`、`resource`、`handles`、`alice_handles`、`bob_handles`、`prep_label` |
| `TestResult` | `test`(`check`\|`key_sample`)、`errors`、`samples`、`threshold: Ratio`;`rate`、`passed` 由這些算出 |
| `RunParams` | `rounds_n`、`min_key_rounds`(≥2)、`min_check_rounds`(≥1)、`threshold_check`、`threshold_key`、`security` |
| `SecurityParams` | `t_ver`、`eps_pe_log2`、`eps_pa_log2`(皆為整數,ε = 2^-x) |
| `AbortRun` | 例外,`reason`(§7 清單)、`detail`、`at_round` |
| `Bits` | `list[int]`,每個元素 0／1 |

### 6.1 後處理(runtime 共用,v0.6)

1. **協調**:Alice 送 Hamming 症候群 `reconcile.syndrome {n, syndrome}`(第 j 欄 = j+1 的二進位),Bob 修正至多 1 位元錯誤;洩漏 `leak_ec` = 症候群長度
2. **驗證**:Alice 送 Toeplitz 雜湊 `verify.tag {seed, tag}`(長度 `t_ver`);Bob 比對,不符 → `verification_failed`
3. **長度**(v0.9 起**不套安全界限**):`l = n_raw`(公開抽查的位元本來就不在 raw key 裡)。
   `n_raw = 0` → `no_positive_key_length`。錯誤率超標仍由 CHECK / KEY 門檻中止。
   原本的暫定公式 `l = ⌊n_raw·(1−h2(e_u)) − leak_ec − t_ver − 2·(eps_pa_log2−1)⌋` 留在 `postprocess.final_length`,runtime 不呼叫
4. **隱私放大**:Alice 送 `amplify.seed {seed, length}`,雙方各自算 Toeplitz 雜湊得最終金鑰;Bob 回 `run.complete`

種子都是 hex 字串(密碼學隨機數)。最終金鑰只留在雙方本地,不進事件、不進 `/api/status`。

硬規則:

1. 協定**只能**透過 `ctx.substrate` 碰量子態,不得自己存態向量
2. 協定**不得**呼叫 `GET /reduced`
3. 協定**不得**新增事件類型，專屬欄位放 `data.extra` 並遵守可見性規則
4. 協定**不得** import 另一個協定的 package
5. 每個協定都要附一份 `tests/test_<id>_ideal.py`:理想無噪聲下,雙方金鑰必須 100% 一致
6. 每個協定都要附一份 `tests/test_<id>_intercept.py`:Eve 全程攔截時,錯誤率必須落在論文預測範圍內

`raw_bits()` 只回傳本地結果。實際兩台電腦各自只持有自己的 raw key，不得將 Alice／Bob 的兩串 raw key 一起送到同一端；以已認證訊息交換 syndrome、驗證 tag 與公開種子。

v0.6 起以上介面與型別依實作定稿;v0.9 起不套安全界限。

---

## 7. Run 生命週期

### `run_id` 格式

```
r-<YYYYMMDD>T<hhmmss>Z-<6 位小寫 hex>
例:r-20261129T084500Z-a3f91c
```

時間是 **UTC**。後面 6 位 hex 用密碼學隨機數降低碰撞；Alice 必須檢查已使用 ID 並在碰撞時重新產生，不能把 24-bit 隨機尾碼視為保證唯一或授權憑證。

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
- Bob 收到經認證的 Alice `run.params` 可接受未使用的新 ID，前提是沒有其他 active run；Eve 只依 Channel 通知切換，不能發起。其餘非 active run 訊息丟棄
- Alice 驗證 `run.ack` 的 MAC、發送者、run_id 與參數接受狀態後才開始傳輸；逾時／斷線中止，不無限等待
- **只有經認證並接受的新 `run.params`** 才可初始化：
  - Channel 為新 run 的各授權串流從 `seq = 1` 開始；重播 params 不重設序號
  - Substrate **釋放上一個 run 的所有 handle**
  - Eve 的控制權重新分配(第一支連上的拿到)
- **完成或中止過的 run_id 都不准重用**；重新啟動也須保留足夠的已用 ID 紀錄以拒絕舊 params 重播，儲存方式待階段 1 定稿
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
| `no_positive_key_length` | alice | raw key 為空(v0.9 起不再因安全界限中止) |
| `contract_violation` | system | 程式違反契約(例如封包含 Alice 側 handle) |
| `operator_reset` | alice | 現場按了重設 |
| `transport_timeout` | 任一方 | 等待 ack、封包、必要訊息或補發逾時／連線中斷 |

`system` 條件由 Channel 內部觸發，轉成 `run.aborted` 事件，並請 Alice 發送已認證 `run.abort`；不能偽造 `from: system` 的古典訊息。逾時:古典訊息等待 30 秒(`PartyService.timeout`)、`qpacket.ack` 30 秒;Eve 決定依 `EVE_DECISION_TIMEOUT_MS`。斷線即 `transport_timeout`,不自動重連續跑。

---

## 8. 環境變數

見 `.env.example`。所有 host/port 一律從環境變數讀,**不准寫死**。

環境中的門檻字串須以十進位精確解析為 Ratio（例如 `0.125` → `{num:1,den:8}`），不可先轉二進位 float 再簽章。環境檔是開發範例，部署時只把 Alice／Bob 需要的 MAC 金鑰交給兩端私有服務。

---

## 變更紀錄

| 日期 | 版本 | 改了什麼 | 誰同意 |
|---|---|---|---|
| 2026-11-28 | v0.1 | 初版草案 | — |
| 2026-11-29 | v0.2 | 架構定案採用 Substrate 版(ADR-001) | ryanchiang |
| 2026-11-29 | v0.3 | 補上會讓兩人程式對不上的缺口:<br>§0 禁用 float、必填規則<br>§1.6 資源註冊介面與 handle 規則<br>§2 Alice handle 檢查改成執行時強制<br>§3.2 MAC 算法(正規化 + 程式碼 + 測試向量)<br>§3.3 重播與順序<br>§5 事件 `data` 型別定義<br>§7 Run 生命週期與中止原因 | ryanchiang |
| 2026-11-29 | v0.4 | 校正奈秒字串、run_id／矩陣格式、測量語意、資源欄位、MAC 輸入限制；補角色權限、公開事件遮蔽、移除公開指紋、run 啟動例外與本地後處理；明列未定稿型別及安全參數 | 待 ryanchiang、LJLiu review |
| 2026-12-03 | v0.5 | §1.0 Substrate 認證（Bearer token）、角色與保管權；§1.7 `/handoff`；§1.8 `/run/start`、`/run/end`；統一錯誤格式與狀態碼 | 待 LJLiu review |
| 2026-12-03 | v0.6 | §2.1 Channel `/ws/peer` 部署協定；§3.4 補 `verify.result`、`run.complete` 與欄位；§4、§5 訂閱端點；§6 介面與共用型別依實作定稿、§6.1 後處理（安全界限暫定）；§7 逾時 | 待 LJLiu review |
| 2026-12-03 | v0.7 | §3.4 新增 `run.pace`(傳輸中暫停/繼續,收方不放進協定佇列、暫停期間不計封包逾時) | 待 LJLiu review |
| 2026-12-11 | v0.9.9 | §4.5 `/api/info` 加 `alice_page_url`、`bob_page_url`(監控畫面畫雙方畫面 QR;Bob 的由 `/ws/peer` 來源 IP 推) | 待 ryanchiang review |
| 2026-12-11 | v0.9.8 | §3.4 `run.pace` 也可在第 1 輪之前送;§4.5 補「初次示範」:`paused: true` 開始時第 1 輪之前就停住,第 1 輪也要 `/api/pace {step:true}` 才送 | 待 ryanchiang review |
| 2026-12-11 | v0.9.7 | §4.5 `POST /api/run` 可帶 `paused: bool`(「初次示範」模式):run 一開始就是暫停狀態,每送完一輪停住,`/api/pace {step:true}` 才送下一輪;傳輸結束後的檢查與後處理不停 | 待 ryanchiang review |
| 2026-12-11 | v0.9.6 | `THRESHOLD_CHECK` 預設 0 → 0.25(CHECK 錯誤率**超過** 25% 才中止,兩個協定都適用);協定類別可寫 `key_sampling = False`,runtime 跳過 `key_sample` / `key_sampling_test`(不送 `disclose.key_sample`、`test.key_result`,沒有 `key_sample` 的 `test.result`,KEY 輪全部留作金鑰)。目前只有 `case_chart` 關掉,`cluster_dual_chain` 照舊抽一半 | 待 ryanchiang review |
| 2026-12-11 | v0.9.5 | §4.5「說明進行中」改成任一畫面按 D 切換、所有畫面一起蓋住;Alice / Bob 程式新增轉送用的 `POST /api/briefing`;監控畫面不再進來就報 `briefing:false` | 待 ryanchiang review |
| 2026-12-10 | v0.9.4 | `disclose.key_sample` 的 `announce.published` 事件 `extra` 帶 `indices`(公開抽樣的 KEY 輪號,古典通道本來就公開;不含位元),監控畫面的位元對照用來標「抽 / 留」;沒有新事件、沒有改欄位 | 待 LJLiu review |
| 2026-12-10 | v0.9.3 | §4.5 Demo 控制搬到監控畫面:Channel `/api/run`、`/api/pace`、`/api/control` 轉給 Alice(只准本機);`/api/status` 的 `view` 讀 Channel | 待 LJLiu review |
| 2026-12-10 | v0.9.2 | §5 新增 `teach` 串流(雙方完整事件,只准 Channel 本機訂閱,給監控畫面逐步說明);§4.5 說明頁搬到開場簡報,監控畫面只報 `briefing:false` | 待 LJLiu review |
| 2026-12-10 | v0.9.1 | §4.5 新增「說明中」:`POST /api/briefing {on}`,`/api/info` 與 `/api/status` 帶 `briefing` | 待 ryanchiang review |
| 2026-12-10 | v0.9 | §6.1 拿掉安全界限(`l = n_raw`),`no_positive_key_length` 只剩 raw key 為空;§4.5 暫停時逐輪送(`/api/pace {step}`)與回看(`/api/view`、`view_round`) | 待 LJLiu review |
| 2026-12-09 | v0.8 | §4 Eve 改成多支手機都能按、截止前最後一個決定生效,全部按過提早結束;新增 §4.5 Eve 開/關(`/api/eve`、`tap.status`)與 `/api/health` | 待 LJLiu review |
