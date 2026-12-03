"""Substrate 的 HTTP 介面(契約 §1)。

認證:每個請求帶 `Authorization: Bearer <token>`,token 對應到角色
(alice / bob / channel / ui),由環境變數 SUBSTRATE_TOKEN_<ROLE> 設定。
Eve 的手機沒有 token,只能透過 Channel 的 tap 間接操作。

刻意關掉 /docs 與 /openapi.json:Swagger UI 會從 CDN 抓檔(違反 ADR-004),
而且多一個端點就多一個要解釋的面。
"""
from __future__ import annotations

import hmac
from typing import Any, Literal, Mapping

from fastapi import FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, StrictInt, StrictStr

from core.qmath import matrix_from_json, matrix_to_json, vector_from_json

from .errors import BadRequest, SubstrateError, Unauthorized
from .state import ROLES, Substrate

V = 1


class _Req(BaseModel):
    # 未知欄位忽略(契約 §0)
    model_config = ConfigDict(extra="ignore")
    v: StrictInt
    run_id: StrictStr


class RunReq(_Req):
    pass


class AllocReq(_Req):
    round: StrictInt
    resource: StrictStr


class HandoffReq(_Req):
    handles: list[StrictStr]
    to: Literal["channel", "bob"]


class GateReq(_Req):
    handles: list[StrictStr]
    matrix: dict[str, Any]
    label: StrictStr


class MeasureReq(_Req):
    handles: list[StrictStr]
    basis: Literal["Z", "X"]


class PrepareReq(_Req):
    handles: list[StrictStr]
    state: list[Any]


def tokens_from_env(env: Mapping[str, str]) -> dict[str, str]:
    """讀 SUBSTRATE_TOKEN_ALICE 等環境變數,回傳 role → token。空值的角色不啟用。"""
    out = {}
    for role in ROLES:
        tok = env.get(f"SUBSTRATE_TOKEN_{role.upper()}", "").strip()
        if tok:
            out[role] = tok
    if len(set(out.values())) != len(out):
        raise ValueError("不同角色的 SUBSTRATE_TOKEN_* 不可相同")
    return out


def create_app(substrate: Substrate, tokens: Mapping[str, str]) -> FastAPI:
    """tokens:role → token。"""
    role_tokens = [(r, t.encode("utf-8")) for r, t in tokens.items() if t]

    def caller_of(authorization: str | None) -> str:
        if not authorization or not authorization.startswith("Bearer "):
            raise Unauthorized("缺少 Authorization: Bearer <token>")
        got = authorization[len("Bearer "):].encode("utf-8")
        found = None
        for role, tok in role_tokens:  # 全部比完,不提早結束(避免時序洩漏)
            if hmac.compare_digest(got, tok):
                found = role
        if found is None:
            raise Unauthorized("token 無效")
        return found

    def check_v(v: int) -> None:
        if v != V:
            raise BadRequest(f"不支援的版本 v={v}")

    app = FastAPI(title="LQKD Substrate", docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(SubstrateError)
    async def _substrate_error(_: Request, exc: SubstrateError) -> JSONResponse:
        return JSONResponse({"v": V, "error": str(exc)}, status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        # 契約規定格式錯誤回 400,不是 FastAPI 預設的 422
        msgs = "; ".join(f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in exc.errors())
        return JSONResponse({"v": V, "error": msgs}, status_code=400)

    @app.post("/run/start")
    def run_start(req: RunReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        substrate.start_run(who, req.run_id)
        return {"v": V, "run_id": req.run_id, "ok": True}

    @app.post("/run/end")
    def run_end(req: RunReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        substrate.end_run(who, req.run_id)
        return {"v": V, "run_id": req.run_id, "ok": True}

    @app.post("/alloc")
    def alloc(req: AllocReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        r = substrate.alloc(who, req.run_id, req.round, req.resource)
        return {
            "v": V,
            "run_id": r.run_id,
            "handles": list(r.handles),
            "n_qubits": len(r.handles),
            "alice_handles": list(r.alice_handles),
            "bob_handles": list(r.bob_handles),
        }

    @app.post("/handoff")
    def handoff(req: HandoffReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        substrate.handoff(who, req.run_id, req.handles, req.to)
        return {"v": V, "run_id": req.run_id, "ok": True}

    @app.post("/gate")
    def gate(req: GateReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        try:
            u = matrix_from_json(req.matrix)
        except ValueError as e:
            raise BadRequest(str(e)) from None
        substrate.gate(who, req.run_id, req.handles, u)
        return {"v": V, "run_id": req.run_id, "ok": True}

    @app.post("/measure")
    def measure(req: MeasureReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        m = substrate.measure(who, req.run_id, req.handles, req.basis)
        return {
            "v": V,
            "run_id": req.run_id,
            "outcome": list(m.outcome),
            "probability": m.probability,
            "collapsed": True,
        }

    @app.post("/prepare")
    def prepare(req: PrepareReq, authorization: str | None = Header(None)) -> dict:
        who = caller_of(authorization)
        check_v(req.v)
        try:
            phi = vector_from_json(req.state)
        except ValueError as e:
            raise BadRequest(str(e)) from None
        substrate.prepare(who, req.run_id, req.handles, phi)
        return {"v": V, "run_id": req.run_id, "ok": True}

    @app.get("/reduced")
    def reduced(
        v: int,
        run_id: str,
        round: int,
        resource: str,
        authorization: str | None = Header(None),
    ) -> dict:
        who = caller_of(authorization)
        check_v(v)
        r = substrate.reduced(who, run_id, round, resource)
        return {
            "v": V,
            "run_id": run_id,
            "handles": list(r.handles),
            "rho": matrix_to_json(r.rho),
            "purity": r.purity,
        }

    return app
