"""Alice 程式(PC1:8001)與 Bob 程式(PC2:8002)。

    python -m core.runtime alice
    python -m core.runtime bob

兩者都:
- 連到 Channel 的 /ws/peer(古典訊息、量子封包、事件)
- 用自己的 token 呼叫 Substrate
- 提供網頁(web/dist 的 alice / bob 畫面)與 /ws/events(轉接 Channel 的私有串流)

Alice 另外有 POST /api/run 開始一次 run、POST /api/pace 在 run 中改速度或暫停、
POST /api/protocol 切換下次要跑的協定(轉給 Channel 保存,Stage 畫面也看得到);
Bob 一直在背景等 run.params。
"""
from __future__ import annotations

import asyncio
import os
import threading
from dataclasses import asdict
from pathlib import Path
from typing import Any

import httpx
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from websockets.asyncio.client import connect as ws_connect

from core.channel.classical import ClassicalSession
from core.protocol_base.registry import load_protocols
from core.protocol_base.types import Ratio, RunParams, SecurityParams
from core.substrate.client import HttpSubstrateClient

from .net import WsPeerLink
from .pace import MAX_DELAY_MS, Pacer
from .party import Outcome, run_alice, run_bob, wait_for_params

WEB_DIST = Path(__file__).resolve().parents[2] / "web" / "dist"


def params_from_env(env: dict[str, str], rounds_n: int | None = None) -> RunParams:
    return RunParams(
        rounds_n=rounds_n or int(env.get("ROUNDS_N", "1024")),
        min_key_rounds=int(env.get("MIN_KEY_ROUNDS", "2")),
        min_check_rounds=int(env.get("MIN_CHECK_ROUNDS", "1")),
        threshold_check=Ratio.parse(env.get("THRESHOLD_CHECK", "0.25")),   # 超過 25% 才中止
        threshold_key=Ratio.parse(env.get("THRESHOLD_KEY", "0")),
        security=SecurityParams(
            t_ver=int(env.get("SEC_T_VER", "32")),
            eps_pe_log2=int(env.get("SEC_EPS_PE_LOG2", "32")),
            eps_pa_log2=int(env.get("SEC_EPS_PA_LOG2", "32")),
        ),
    )


class PartyService:
    """一個參與者的背景服務。測試也直接用這個類別。"""

    def __init__(self, role: str, env: dict[str, str], protocols: dict[str, type] | None = None,
                 timeout: float = 30.0) -> None:
        self.role = role
        self.env = env
        self.protocols = protocols if protocols is not None else load_protocols()
        self.timeout = timeout
        self.channel_url = f"ws://{env['CHANNEL_HOST']}:{env['CHANNEL_PORT']}"
        self.token = env[f"CHANNEL_TOKEN_{role.upper()}"]
        self.substrate = HttpSubstrateClient(
            f"http://{env['SUBSTRATE_HOST']}:{env['SUBSTRATE_PORT']}",
            env[f"SUBSTRATE_TOKEN_{role.upper()}"], role)
        self.session = ClassicalSession(role, env["CLASSICAL_MAC_KEY"].encode("utf-8"))
        self.link = WsPeerLink(f"{self.channel_url}/ws/peer", self.token, role)
        self.last: Outcome | None = None
        self.progress = 0
        self.view: dict[str, Any] = {"run_id": None, "round": None}   # 暫停時回看哪一輪(只是畫面)
        self.busy = threading.Lock()
        self.pacer = Pacer()
        self._stop = threading.Event()

    # ---- Alice
    def start_run(self, protocol_id: str, rounds_n: int | None, delay_ms: int | None = None,
                  paused: bool = False) -> bool:
        """paused=True(「初次示範」模式):一開始就暫停,第 1 輪也要按「下一輪」才送;之後每送完一輪停住。"""
        if not self.busy.acquire(blocking=False):
            return False
        proto = self.protocols[protocol_id]
        params = params_from_env(self.env, rounds_n)
        if delay_ms is None:
            delay_ms = int(self.env.get("ROUND_DELAY_MS", "0"))
        self.pacer = Pacer(min(max(delay_ms, 0), MAX_DELAY_MS) / 1000)
        if paused:
            self.pacer.set(paused=True)
        pacer = self.pacer

        def work() -> None:
            try:
                self.progress = 0
                self.last = run_alice(proto(), self.link, self.substrate, self.session, params,
                                      self.timeout, on_round=self._on_round, round_delay=pacer)
            finally:
                self.busy.release()

        threading.Thread(target=work, daemon=True, name="alice-run").start()
        return True

    # ---- 下一次要跑的協定:存在 Channel,Stage 與 Alice 畫面都能切換(兩邊同步)
    def _channel_http(self) -> str:
        return self.channel_url.replace("ws://", "http://", 1)

    def _channel_info(self) -> dict[str, Any]:
        try:
            r = httpx.get(f"{self._channel_http()}/api/info", timeout=1.0, trust_env=False)
            data = r.json()
        except (httpx.HTTPError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    def selected_protocol(self, info: dict[str, Any] | None = None) -> str | None:
        pid = (self._channel_info() if info is None else info).get("selected")
        return pid if pid in self.protocols else None

    def select_protocol(self, pid: str) -> bool:
        try:
            r = httpx.post(f"{self._channel_http()}/api/protocol", json={"protocol": pid},
                           timeout=2.0, trust_env=False)
        except httpx.HTTPError:
            return False
        return r.status_code == 200

    def set_eve(self, enabled: bool) -> bool:
        """一鍵模式用:轉給 Channel 的 /api/eve(Alice 畫面跟 Channel 不同 origin)。"""
        try:
            r = httpx.post(f"{self._channel_http()}/api/eve", json={"enabled": enabled},
                           timeout=2.0, trust_env=False)
        except httpx.HTTPError:
            return False
        return r.status_code == 200

    def set_briefing(self, on: bool) -> bool:
        """按 D「說明進行中」:轉給 Channel 的 /api/briefing,所有畫面一起蓋住 / 收起來。"""
        try:
            r = httpx.post(f"{self._channel_http()}/api/briefing", json={"on": on},
                           timeout=2.0, trust_env=False)
        except httpx.HTTPError:
            return False
        return r.status_code == 200

    def set_view(self, run_id: str | None, round_: int | None) -> bool:
        """暫停時「上一輪 / 下一輪」回看哪一輪:轉給 Channel,讓投影的監控畫面跟著看同一輪。"""
        self.view = {"run_id": run_id, "round": round_}
        try:
            r = httpx.post(f"{self._channel_http()}/api/view", json={"run_id": run_id, "round": round_},
                           timeout=2.0, trust_env=False)
        except httpx.HTTPError:
            return False
        return r.status_code == 200

    def set_pace(self, delay_ms: int | None, paused: bool | None) -> None:
        """run 進行中改速度或暫停;沒在跑時只是記下來(下次開始會用新的 delay_ms)。"""
        self.pacer.set(None if delay_ms is None else min(max(delay_ms, 0), MAX_DELAY_MS) / 1000,
                       paused)

    def _on_round(self, i: int) -> None:
        self.progress = i

    # ---- Bob
    def serve_forever(self) -> None:
        while not self._stop.is_set() and not self.link.closed:
            payload = wait_for_params(self.link, self.session, timeout=1.0)
            if payload is None:
                continue
            proto = self.protocols.get(str(payload.get("protocol")))
            if proto is None:
                continue
            with self.busy:
                self.last = run_bob(proto(), self.link, self.substrate, self.session, payload,
                                    self.timeout)

    def stop(self) -> None:
        self._stop.set()
        self.link.close()

    def status(self) -> dict[str, Any]:
        last = None
        if self.last is not None:
            last = {k: v for k, v in asdict(self.last).items() if k != "key"}
            last["key_length"] = len(self.last.key) if self.last.key else 0
        info = self._channel_info()
        return {"role": self.role, "running": self.busy.locked(), "progress": self.progress,
                "protocols": sorted(self.protocols), "last": last,
                "selected": self.selected_protocol(info) if self.role == "alice" else None,
                # 投影的監控畫面正在說明頁:這台顯示「Demo 說明進行中」(連不到 Channel 當作沒有)
                "briefing": info.get("briefing") is True,
                "pace": self.pacer.to_json() if self.role == "alice" else None,
                # 回看哪一輪以 Channel 為準(監控畫面直接改 Channel);連不到才用自己記的
                "view": ({"run_id": info.get("run_id"), "round": info.get("view_round")} if info
                         else self.view) if self.role == "alice" else None}


def create_app(service: PartyService, web_dist: Path = WEB_DIST) -> FastAPI:
    app = FastAPI(title=f"LQKD {service.role}", docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/api/info")
    def info() -> JSONResponse:
        return JSONResponse({"role": service.role,
                             "eve_url": service.channel_url.replace("ws://", "http://", 1) + "/eve"})

    @app.post("/api/briefing")
    def briefing(body: dict | None = None) -> JSONResponse:
        on = (body or {}).get("on")
        if not isinstance(on, bool):
            return JSONResponse({"ok": False, "error": "on 必須是 true/false"}, status_code=400)
        if not service.set_briefing(on):
            return JSONResponse({"ok": False, "error": "連不到 Channel"}, status_code=502)
        return JSONResponse({"ok": True, "briefing": on})

    @app.get("/api/status")
    def status() -> JSONResponse:
        return JSONResponse(service.status())

    if service.role == "alice":
        @app.post("/api/run")
        def start(body: dict | None = None) -> JSONResponse:
            body = body or {}
            pid = body.get("protocol") or service.selected_protocol() or sorted(service.protocols)[0]
            n = body.get("rounds_n")
            delay = body.get("delay_ms")
            if pid not in service.protocols:
                return JSONResponse({"ok": False, "error": f"未知協定 {pid}"}, status_code=400)
            if n is not None and (not isinstance(n, int) or isinstance(n, bool) or n < 1):
                return JSONResponse({"ok": False, "error": "rounds_n 必須是正整數"},
                                    status_code=400)
            if delay is not None and (not isinstance(delay, int) or isinstance(delay, bool)
                                      or not 0 <= delay <= MAX_DELAY_MS):
                return JSONResponse({"ok": False, "error": f"delay_ms 必須是 0–{MAX_DELAY_MS} 的整數"},
                                    status_code=400)
            paused = body.get("paused")
            if paused is not None and not isinstance(paused, bool):
                return JSONResponse({"ok": False, "error": "paused 必須是 true / false"}, status_code=400)
            ok = service.start_run(pid, n, delay, bool(paused))
            return JSONResponse({"ok": ok, "error": None if ok else "已有 run 在進行"},
                                status_code=200 if ok else 409)

        @app.post("/api/protocol")
        def protocol(body: dict | None = None) -> JSONResponse:
            pid = (body or {}).get("protocol")
            if not isinstance(pid, str) or pid not in service.protocols:
                return JSONResponse({"ok": False, "error": f"未知協定 {pid}"}, status_code=400)
            if service.busy.locked():
                return JSONResponse({"ok": False, "error": "執行中不能切換協定"}, status_code=409)
            if not service.select_protocol(pid):
                return JSONResponse({"ok": False, "error": "連不到 Channel"}, status_code=502)
            return JSONResponse({"ok": True, "selected": pid})

        @app.post("/api/eve")
        def eve(body: dict | None = None) -> JSONResponse:
            on = (body or {}).get("enabled")
            if not isinstance(on, bool):
                return JSONResponse({"ok": False, "error": "enabled 必須是 true/false"},
                                    status_code=400)
            if not service.set_eve(on):
                return JSONResponse({"ok": False, "error": "連不到 Channel"}, status_code=502)
            return JSONResponse({"ok": True, "enabled": on})

        @app.post("/api/pace")
        def pace(body: dict | None = None) -> JSONResponse:
            body = body or {}
            delay = body.get("delay_ms")
            paused = body.get("paused")
            if delay is not None and (not isinstance(delay, int) or isinstance(delay, bool)
                                      or not 0 <= delay <= MAX_DELAY_MS):
                return JSONResponse({"ok": False, "error": f"delay_ms 必須是 0–{MAX_DELAY_MS} 的整數"},
                                    status_code=400)
            if paused is not None and not isinstance(paused, bool):
                return JSONResponse({"ok": False, "error": "paused 必須是 true / false"}, status_code=400)
            step = body.get("step")
            if step is not None and not isinstance(step, bool):
                return JSONResponse({"ok": False, "error": "step 必須是 true / false"}, status_code=400)
            service.set_pace(delay, paused)
            if step and not service.pacer.step():
                return JSONResponse({"ok": False, "error": "暫停中才能一輪一輪送",
                                     "pace": service.pacer.to_json()}, status_code=409)
            return JSONResponse({"ok": True, "error": None, "pace": service.pacer.to_json()})

        @app.post("/api/view")
        def view(body: dict | None = None) -> JSONResponse:
            body = body or {}
            rid, rnd = body.get("run_id"), body.get("round")
            if rid is not None and not isinstance(rid, str):
                return JSONResponse({"ok": False, "error": "run_id 必須是字串"}, status_code=400)
            if rnd is not None and (not isinstance(rnd, int) or isinstance(rnd, bool) or rnd < 1):
                return JSONResponse({"ok": False, "error": "round 必須是正整數或 null"}, status_code=400)
            if not service.set_view(rid, rnd):
                return JSONResponse({"ok": False, "error": "連不到 Channel"}, status_code=502)
            return JSONResponse({"ok": True})

    @app.websocket("/ws/events")
    async def events(ws: WebSocket) -> None:
        """轉接 Channel 的私有串流。token 留在伺服器端,不進瀏覽器。"""
        await ws.accept()
        q = ws.query_params
        # stream=public(例如在這台開 /stage)只轉公開串流,不帶 token,避免私有資料上投影
        stream = "public" if q.get("stream") == "public" else service.role
        url = (f"{service.channel_url}/ws/events?stream={stream}"
               f"&run_id={q.get('run_id', '')}&from_seq={q.get('from_seq', '0')}")
        headers = {} if stream == "public" else {"Authorization": f"Bearer {service.token}"}
        try:
            async with ws_connect(url, additional_headers=headers, proxy=None) as up:
                async def pump_up() -> None:
                    async for m in up:
                        await ws.send_text(m if isinstance(m, str) else m.decode())

                async def watch_down() -> None:
                    while True:
                        await ws.receive_text()

                done, pending = await asyncio.wait(
                    [asyncio.create_task(pump_up()), asyncio.create_task(watch_down())],
                    return_when=asyncio.FIRST_COMPLETED)
                for t in pending:
                    t.cancel()
                for t in done:
                    t.exception()   # 瀏覽器關分頁是正常的,取走例外免得印出一大串
        except (WebSocketDisconnect, OSError):
            pass

    if web_dist.is_dir():
        if (web_dist / "assets").is_dir():
            app.mount("/assets", StaticFiles(directory=web_dist / "assets"), name="assets")

        @app.get("/{path:path}")
        def spa(path: str) -> FileResponse:
            f = (web_dist / path).resolve()
            if path and f.is_file() and web_dist.resolve() in f.parents:
                return FileResponse(f)
            # index.html 不快取:前端重建後瀏覽器才會拿到新的 bundle(assets 檔名有雜湊,可以快取)
            return FileResponse(web_dist / "index.html", headers={"Cache-Control": "no-cache"})

    return app


def main(role: str) -> None:
    import sys

    import uvicorn
    from dotenv import load_dotenv

    from core.channel.server import WS_IMPL
    from core.protocol_base.registry import ROOT

    load_dotenv(ROOT / ".env")
    env = dict(os.environ)
    up = role.upper()
    need = [f"{up}_HOST", f"{up}_PORT", "CHANNEL_HOST", "CHANNEL_PORT", "SUBSTRATE_HOST",
            "SUBSTRATE_PORT", f"SUBSTRATE_TOKEN_{up}", f"CHANNEL_TOKEN_{up}", "CLASSICAL_MAC_KEY"]
    missing = [k for k in need if not env.get(k)]
    if missing:
        sys.exit(f"缺少環境變數:{', '.join(missing)}(請先 Copy-Item .env.example .env)")
    try:
        service = PartyService(role, env)
    except (OSError, TimeoutError) as e:
        sys.exit(f"連不到 PC1 的 Channel({env['CHANNEL_HOST']}:{env['CHANNEL_PORT']}):{e}"
                 "請確認 PC1 已經啟動、IP 沒打錯、PC1 防火牆有按「允許」、兩台在同一個 Wi-Fi。")
    from .allinone import lan_ip

    print(f"{role} 已連上 Channel({env['CHANNEL_HOST']})。畫面 http://{lan_ip()}:{env[f'{up}_PORT']}/"
          "  關閉:按 Ctrl+C", flush=True)
    if role == "bob":
        threading.Thread(target=service.serve_forever, daemon=True, name="bob-serve").start()
    uvicorn.run(create_app(service), host=env.get("DEMO_BIND", "0.0.0.0"), port=int(env[f"{up}_PORT"]),
                log_level="warning", ws=WS_IMPL)
