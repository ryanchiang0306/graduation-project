"""呼叫 Substrate 的 client。協定與 Channel 只透過這個碰量子態。

兩種實作,介面相同:
- LocalSubstrateClient:同一個 process 裡直接呼叫 Substrate(測試、單機模擬)
- HttpSubstrateClient :走 HTTP + Bearer token(兩台電腦的正式部署)

刻意沒有 reduced():/reduced 只給 UI 教學用,協定不得呼叫(契約 §1.5)。
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol, Sequence

import httpx
import numpy as np

from core.qmath import DTYPE, matrix_to_json

from . import errors
from .state import AllocResult, Substrate


@dataclass(frozen=True)
class Measured:
    outcome: tuple[int, ...]
    probability: float


class SubstrateClient(Protocol):
    role: str
    run_id: str | None

    def start_run(self, run_id: str) -> None: ...
    def end_run(self) -> None: ...
    def use_run(self, run_id: str) -> None: ...
    def alloc(self, round_: int, resource: str) -> AllocResult: ...
    def handoff(self, handles: Sequence[str], to: str) -> None: ...
    def gate(self, handles: Sequence[str], matrix: np.ndarray, label: str) -> None: ...
    def measure(self, handles: Sequence[str], basis: str) -> Measured: ...
    def prepare(self, handles: Sequence[str], state: np.ndarray) -> None: ...


class _RunMixin:
    run_id: str | None = None

    def use_run(self, run_id: str) -> None:
        self.run_id = run_id

    def _run(self) -> str:
        if self.run_id is None:
            raise RuntimeError("client 還沒設定 run_id")
        return self.run_id


class LocalSubstrateClient(_RunMixin):
    def __init__(self, substrate: Substrate, role: str) -> None:
        self._s = substrate
        self.role = role

    def start_run(self, run_id: str) -> None:
        self._s.start_run(self.role, run_id)
        self.run_id = run_id

    def end_run(self) -> None:
        self._s.end_run(self.role, self._run())

    def alloc(self, round_: int, resource: str) -> AllocResult:
        return self._s.alloc(self.role, self._run(), round_, resource)

    def handoff(self, handles: Sequence[str], to: str) -> None:
        self._s.handoff(self.role, self._run(), list(handles), to)

    def gate(self, handles: Sequence[str], matrix: np.ndarray, label: str) -> None:
        self._s.gate(self.role, self._run(), list(handles), matrix)

    def measure(self, handles: Sequence[str], basis: str) -> Measured:
        m = self._s.measure(self.role, self._run(), list(handles), basis)  # type: ignore[arg-type]
        return Measured(m.outcome, m.probability)

    def prepare(self, handles: Sequence[str], state: np.ndarray) -> None:
        self._s.prepare(self.role, self._run(), list(handles), state)


_STATUS = {
    400: errors.BadRequest,
    401: errors.Unauthorized,
    403: errors.Forbidden,
    404: errors.NotFound,
    409: errors.Conflict,
}


class HttpSubstrateClient(_RunMixin):
    def __init__(self, base_url: str, token: str, role: str, timeout: float = 10.0) -> None:
        self.role = role
        self._http = httpx.Client(
            base_url=base_url,
            headers={"Authorization": f"Bearer {token}"},
            timeout=timeout,
            trust_env=False,   # 內網直連,不走系統 proxy
        )

    def close(self) -> None:
        self._http.close()

    def _post(self, path: str, body: dict) -> dict:
        r = self._http.post(path, json={"v": 1, **body})
        if r.status_code != 200:
            try:
                msg = r.json().get("error", r.text)
            except ValueError:
                msg = r.text
            raise _STATUS.get(r.status_code, errors.SubstrateError)(msg)
        return r.json()

    def start_run(self, run_id: str) -> None:
        self._post("/run/start", {"run_id": run_id})
        self.run_id = run_id

    def end_run(self) -> None:
        self._post("/run/end", {"run_id": self._run()})

    def alloc(self, round_: int, resource: str) -> AllocResult:
        b = self._post("/alloc", {"run_id": self._run(), "round": round_, "resource": resource})
        return AllocResult(
            run_id=b["run_id"],
            handles=tuple(b["handles"]),
            alice_handles=tuple(b["alice_handles"]),
            bob_handles=tuple(b["bob_handles"]),
        )

    def handoff(self, handles: Sequence[str], to: str) -> None:
        self._post("/handoff", {"run_id": self._run(), "handles": list(handles), "to": to})

    def gate(self, handles: Sequence[str], matrix: np.ndarray, label: str) -> None:
        self._post("/gate", {
            "run_id": self._run(), "handles": list(handles),
            "matrix": matrix_to_json(matrix), "label": label,
        })

    def measure(self, handles: Sequence[str], basis: str) -> Measured:
        b = self._post("/measure", {"run_id": self._run(), "handles": list(handles), "basis": basis})
        return Measured(tuple(b["outcome"]), float(b["probability"]))

    def prepare(self, handles: Sequence[str], state: np.ndarray) -> None:
        v = np.asarray(state, dtype=DTYPE)
        self._post("/prepare", {
            "run_id": self._run(), "handles": list(handles),
            "state": [[float(z.real), float(z.imag)] for z in v],
        })
