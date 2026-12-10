"""Channel 伺服器(PC1,預設 port 8080)。

WebSocket 端點:
- /ws/peer    Alice / Bob 的程式連進來(Bearer token)。承載古典訊息、量子封包、事件發布
- /ws/events  事件訂閱。stream=public 不用認證;stream=alice|bob 要對應 token;
               stream=teach(雙方完整事件,監控畫面教學用)只准 Channel 這台機器自己連
- /ws/eve     手機 Eve 的 tap

HTTP:
- /api/info   綁定 IP、Eve / Alice / Bob 網址(給監控畫面畫 QR code)、下次要跑的協定(selected)
- /api/briefing  POST {on}:任一畫面按 D,所有畫面(監控 / Alice / Bob / 手機)蓋上「說明進行中...」,留到改報為止
- /api/protocol  POST {protocol}:切換下次要跑的協定(Stage / Alice 畫面點標題)
- /api/eve    POST {enabled}:Eve 開/關(出金鑰模式關掉,每輪不用等手機)
- /api/health 開場自檢:Alice/Bob 是否連上 Channel、Substrate 是否連得到、在線手機數
- 其他路徑    web/dist 的靜態檔(Stage 在 /、Eve 在 /eve)

Channel 沒有 CLASSICAL_MAC_KEY:它只轉送古典訊息,改不了也偽造不了。
"""
from __future__ import annotations

import asyncio
import hmac
import json
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from .events import EventError, EventHub
from .packet import ContractViolation, QPacket
from .relay import ChannelCore
from .tap import EveTap


def _same_machine(ws: WebSocket | Request) -> bool:
    """teach 串流與 Demo 控制:連線來自 Channel 這台機器自己(本機迴路,或用本機的內網 IP 連自己)。
    手機、PC2 的瀏覽器連不到:raw key 不會流到投影機以外的地方,觀眾也按不到開始/暫停。"""
    client = ws.client.host if ws.client else ""
    if client in ("127.0.0.1", "::1", "localhost"):
        return True
    server = ws.scope.get("server")
    return bool(server) and client == server[0]


WEB_DIST = Path(__file__).resolve().parents[2] / "web" / "dist"
# uvicorn 的 WebSocket 實作。sans-I/O 版比預設的舊版(websockets legacy,已棄用)每輪省約 3 成 CPU;
# 測試(tests/test_network_e2e.py)也是用這個。需要 uvicorn >= 0.35。
WS_IMPL = "websockets-sansio"


@dataclass
class _Peer:
    ws: WebSocket | None = None
    backlog: list[dict] = field(default_factory=list)   # 對方還沒連上時先存著


def _token_of(ws: WebSocket) -> str:
    auth = ws.headers.get("authorization", "")
    if auth.startswith("Bearer "):
        return auth[len("Bearer "):]
    return ws.query_params.get("token", "")


def _match(got: str, tokens: dict[str, str]) -> str | None:
    found = None
    for role, tok in tokens.items():
        if tok and hmac.compare_digest(got.encode(), tok.encode()):
            found = role
    return found


def create_app(
    core: ChannelCore,
    peer_tokens: dict[str, str],
    info: dict[str, Any] | None = None,
    web_dist: Path = WEB_DIST,
) -> FastAPI:
    """peer_tokens:{"alice": token, "bob": token}。"""
    app = FastAPI(title="LQKD Channel", docs_url=None, redoc_url=None, openapi_url=None)
    hub: EventHub = core.hub
    tap: EveTap = core.tap
    peers = {"alice": _Peer(), "bob": _Peer()}
    lock = asyncio.Lock()
    # 對方程式連進 /ws/peer 時的來源 IP:兩台電腦時 PC1 不知道 PC2 的位址,從這裡推 Bob 畫面網址(給 QR code)
    peer_host: dict[str, str | None] = {"alice": None, "bob": None}

    def page_url(role: str) -> str | None:
        """Alice / Bob 畫面網址(給監控畫面畫 QR code)。啟動時給了就用;否則用 Bob 連進來的 IP + bob_port。"""
        given = (info or {}).get(f"{role}_page_url")
        if given:
            return given
        host, port = peer_host.get(role), (info or {}).get(f"{role}_port")
        if not host or not port or host in ("127.0.0.1", "::1", "localhost"):
            return None
        return f"http://[{host}]:{port}/" if ":" in host else f"http://{host}:{port}/"

    async def to_peer(role: str, msg: dict) -> None:
        async with lock:
            p = peers[role]
            if p.ws is None:
                p.backlog.append(msg)
                return
        await p.ws.send_text(json.dumps(msg, ensure_ascii=False))

    # ------------------------------------------------------------ /ws/peer

    @app.websocket("/ws/peer")
    async def ws_peer(ws: WebSocket) -> None:
        role = _match(_token_of(ws), peer_tokens)
        if role is None:
            await ws.close(code=4401)
            return
        await ws.accept()
        peer_host[role] = ws.client.host if ws.client else None
        async with lock:
            peers[role].ws = ws
            backlog, peers[role].backlog = peers[role].backlog, []
        for m in backlog:
            await ws.send_text(json.dumps(m, ensure_ascii=False))
        other = "bob" if role == "alice" else "alice"
        try:
            while True:
                msg = json.loads(await ws.receive_text())
                t = msg.get("type") if isinstance(msg, dict) else None
                if t == "classical":
                    await to_peer(other, msg)
                elif t == "event.publish" and msg.get("actor") in (role, "system"):
                    try:
                        hub.publish(msg["event"], msg["actor"], msg.get("round"), msg["data"],
                                    frozenset(msg.get("private_fields") or ()),
                                    msg.get("public_extra"))
                    except (EventError, KeyError) as e:
                        await ws.send_json({"type": "channel.error", "reason": "contract_violation",
                                            "detail": f"事件不合法:{e}"})
                elif t == "run.begin" and role == "alice":
                    try:
                        await run_in_threadpool(core.begin_run, msg["run_id"], msg["protocol"],
                                                msg["resource"], int(msg["rounds_n"]))
                        await ws.send_json({"type": "run.begin.ok", "run_id": msg["run_id"]})
                    except (ContractViolation, KeyError, ValueError) as e:
                        await ws.send_json({"type": "channel.error",
                                            "reason": "contract_violation", "detail": str(e)})
                elif t == "qpacket" and role == "alice":
                    await _relay(ws, msg)
                else:
                    await ws.send_json({"type": "channel.error", "reason": "contract_violation",
                                        "detail": f"{role} 不能送 {t!r}"})
        except WebSocketDisconnect:
            pass
        finally:
            async with lock:
                if peers[role].ws is ws:
                    peers[role].ws = None

    async def _relay(ws: WebSocket, msg: dict) -> None:
        try:
            packet = QPacket.from_json(msg)
            result = await run_in_threadpool(core.transmit, packet)
        except ContractViolation as e:
            await ws.send_json({"type": "channel.error", "reason": "contract_violation",
                                "detail": str(e), "round": msg.get("round")})
            return
        except Exception as e:  # noqa: BLE001  Substrate 拒絕等
            await ws.send_json({"type": "channel.error", "reason": "contract_violation",
                                "detail": f"{type(e).__name__}: {e}", "round": msg.get("round")})
            return
        delivered = result.packet is not None
        if delivered:
            await to_peer("bob", result.packet.to_json())
        await ws.send_json({"type": "qpacket.ack", "round": packet.round, "delivered": delivered})

    # ------------------------------------------------------------ /ws/events

    @app.websocket("/ws/events")
    async def ws_events(ws: WebSocket) -> None:
        stream = ws.query_params.get("stream", "public")
        if stream in ("alice", "bob"):
            if _match(_token_of(ws), peer_tokens) != stream:
                await ws.close(code=4403)
                return
        elif stream == "teach":
            if not _same_machine(ws):
                await ws.close(code=4403)
                return
        elif stream != "public":
            await ws.close(code=4404)
            return
        await ws.accept()
        loop = asyncio.get_running_loop()
        q: asyncio.Queue[dict] = asyncio.Queue()

        def listener(env: dict) -> None:
            loop.call_soon_threadsafe(q.put_nowait, env)

        run_id = ws.query_params.get("run_id") or None
        try:
            from_seq = int(ws.query_params.get("from_seq", "0"))
        except ValueError:
            from_seq = 0
        backlog, cancel = hub.subscribe(stream, listener, run_id, from_seq)
        current = hub.run_id
        try:
            if backlog is None:
                await ws.send_json({"type": "stream.reset", "run_id": current})
                backlog = hub.history(stream)
            for env in backlog:
                await ws.send_json(env)
            while True:
                env = await q.get()
                if env["run_id"] != current:
                    current = env["run_id"]
                    await ws.send_json({"type": "stream.reset", "run_id": current})
                await ws.send_json(env)
        except (WebSocketDisconnect, RuntimeError):
            pass
        finally:
            cancel()

    # ------------------------------------------------------------ /ws/eve

    @app.websocket("/ws/eve")
    async def ws_eve(ws: WebSocket) -> None:
        await ws.accept()
        loop = asyncio.get_running_loop()

        def send(msg: dict) -> None:
            asyncio.run_coroutine_threadsafe(_safe_send(ws, msg), loop)

        cid = None
        try:
            want = int(ws.query_params.get("conn_id", "0"))
        except ValueError:
            want = 0
        if want and tap.reconnect(want, send):
            cid = want
        else:
            cid = tap.connect(send)
        await ws.send_json({"v": 1, "type": "tap.hello", "conn_id": cid,
                            "control": tap.can_control(cid), "enabled": tap.enabled,
                            "run_id": core.run_id})
        try:
            while True:
                msg = json.loads(await ws.receive_text())
                ok = tap.submit(cid, msg)
                await ws.send_json({"v": 1, "type": "tap.ack", "accepted": ok,
                                    "round": msg.get("round") if isinstance(msg, dict) else None})
        except (WebSocketDisconnect, json.JSONDecodeError):
            pass
        finally:
            tap.disconnect(cid)

    # ------------------------------------------------------------ HTTP

    # 下一次 run 要跑的協定。Stage(投影)與 Alice 畫面都能點標題切換,存在這裡讓兩邊同步;
    # 只影響「下次按開始」用哪個協定,不影響進行中的 run,也不是協定步驟
    protocols = list((info or {}).get("protocols") or [])
    selected = {"id": "cluster_dual_chain" if "cluster_dual_chain" in protocols
                else (protocols[0] if protocols else None)}

    # 暫停時回看哪一輪(Alice 畫面按「上一輪 / 下一輪」,轉來這裡讓監控畫面同步)。
    # 只是畫面要看哪一格,不是協定步驟;換了 run 就失效
    viewing: dict = {"run_id": None, "round": None}

    # 投影的監控畫面正停在說明頁(協定介紹、效能與安全性、總結):Alice / Bob / 手機顯示「Demo 說明進行中」。
    # 狀態一直留到監控畫面改報為止:不靠定時續報(瀏覽器會把背景分頁的計時器降速甚至凍結,續報會斷)。
    # 監控畫面關掉時會報 on:false;萬一當掉,Alice / Bob / 手機的遮罩上有「先關掉」可以自己收起來。
    # 只是畫面狀態,不是協定步驟、不進事件串流
    briefing = {"on": False}

    @app.get("/api/info")
    def api_info() -> JSONResponse:
        hidden = {"substrate_url", "alice_port", "bob_port"}
        public = {k: v for k, v in (info or {}).items() if k not in hidden}
        view_round = viewing["round"] if viewing["run_id"] == core.run_id else None
        return JSONResponse({**public, "run_id": core.run_id,
                             "alice_page_url": page_url("alice"), "bob_page_url": page_url("bob"),
                             "eve_controller": tap.controller(), "selected": selected["id"],
                             "eve_enabled": tap.enabled, "view_round": view_round,
                             "briefing": briefing["on"]})

    @app.post("/api/briefing")
    def api_briefing(body: dict | None = None) -> JSONResponse:
        on = (body or {}).get("on")
        if not isinstance(on, bool):
            return JSONResponse({"ok": False, "error": "on 必須是 true/false"}, status_code=400)
        briefing["on"] = on
        return JSONResponse({"ok": True, "briefing": on})

    @app.post("/api/view")
    def api_view(body: dict | None = None) -> JSONResponse:
        body = body or {}
        rid, rnd = body.get("run_id"), body.get("round")
        if rid is not None and not isinstance(rid, str):
            return JSONResponse({"ok": False, "error": "run_id 必須是字串"}, status_code=400)
        if rnd is not None and (not isinstance(rnd, int) or isinstance(rnd, bool) or rnd < 1):
            return JSONResponse({"ok": False, "error": "round 必須是正整數或 null"}, status_code=400)
        viewing.update(run_id=rid, round=rnd)
        return JSONResponse({"ok": True})

    @app.post("/api/eve")
    def api_eve(body: dict | None = None) -> JSONResponse:
        on = (body or {}).get("enabled")
        if not isinstance(on, bool):
            return JSONResponse({"ok": False, "error": "enabled 必須是 true/false"}, status_code=400)
        tap.set_enabled(on)
        return JSONResponse({"ok": True, "enabled": on})

    sub_url = (info or {}).get("substrate_url")
    sub_cache = {"at": 0.0, "ok": False}

    def substrate_ok() -> bool:
        # 只看連不連得到(任何 HTTP 回應都算);快取 3 秒,避免每個畫面輪詢都打一次
        if not sub_url:
            return True
        now = time.monotonic()
        if now - sub_cache["at"] > 3:
            try:
                httpx.get(f"{sub_url}/", timeout=0.5, trust_env=False)
                sub_cache["ok"] = True
            except httpx.HTTPError:
                sub_cache["ok"] = False
            sub_cache["at"] = now
        return bool(sub_cache["ok"])

    @app.get("/api/health")
    def api_health() -> JSONResponse:
        return JSONResponse({"alice": peers["alice"].ws is not None,
                             "bob": peers["bob"].ws is not None,
                             "substrate": substrate_ok(),
                             "phones": tap.phones(), "eve_enabled": tap.enabled})

    # ---- Demo 控制(開始、速度、暫停、逐輪):2026-12-10 起全部在投影的監控畫面按。
    # run 由 Alice 程式發起,這裡原封不動轉給同一台的 Alice(info["alice_url"]);只准本機呼叫。
    # 不是協定步驟、不進事件串流;Alice 的 /api/status 本來就不含金鑰
    alice_url = (info or {}).get("alice_url")

    async def to_alice(method: str, path: str, request: Request) -> JSONResponse:
        if not _same_machine(request):
            return JSONResponse({"ok": False, "error": "只能在 Channel 這台電腦操作"}, status_code=403)
        if not alice_url:
            return JSONResponse({"ok": False, "error": "Channel 不知道 Alice 在哪(缺 alice_url)"},
                                status_code=503)
        body = await request.body() if method == "POST" else None
        try:
            async with httpx.AsyncClient(trust_env=False, timeout=3.0) as c:
                r = await c.request(method, f"{alice_url}{path}", content=body,
                                    headers={"Content-Type": "application/json"})
            return JSONResponse(r.json(), status_code=r.status_code)
        except (httpx.HTTPError, ValueError):
            return JSONResponse({"ok": False, "error": "連不到 Alice"}, status_code=502)

    @app.get("/api/control")
    async def api_control(request: Request) -> JSONResponse:
        return await to_alice("GET", "/api/status", request)

    @app.post("/api/run")
    async def api_run(request: Request) -> JSONResponse:
        return await to_alice("POST", "/api/run", request)

    @app.post("/api/pace")
    async def api_pace(request: Request) -> JSONResponse:
        return await to_alice("POST", "/api/pace", request)

    @app.post("/api/protocol")
    def api_protocol(body: dict | None = None) -> JSONResponse:
        pid = (body or {}).get("protocol")
        if not isinstance(pid, str) or pid not in protocols:
            return JSONResponse({"ok": False, "error": f"未知協定 {pid}"}, status_code=400)
        selected["id"] = pid
        return JSONResponse({"ok": True, "selected": pid})

    if web_dist.is_dir():
        assets = web_dist / "assets"
        if assets.is_dir():
            app.mount("/assets", StaticFiles(directory=assets), name="assets")

        @app.get("/{path:path}")
        def spa(path: str) -> FileResponse:
            f = (web_dist / path).resolve()
            if path and f.is_file() and web_dist.resolve() in f.parents:
                return FileResponse(f)
            # index.html 不快取:前端重建後瀏覽器才會拿到新的 bundle(assets 檔名有雜湊,可以快取)
            return FileResponse(web_dist / "index.html", headers={"Cache-Control": "no-cache"})

    return app


async def _safe_send(ws: WebSocket, msg: dict) -> None:
    try:
        await ws.send_json(msg)
    except Exception:  # noqa: BLE001  手機已斷線
        pass

