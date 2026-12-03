"""沒有任何途徑能讀到執行中的態向量(ADR-001、契約 §1)。

新增端點或公開方法時,這份測試會擋下來,逼你回來想清楚有沒有洩漏。
"""
import inspect

from core.substrate import Substrate
from core.substrate.app import create_app
from tests.conftest import RUN, TOKENS, auth, post

EXPECTED_ROUTES = {
    ("POST", "/run/start"),
    ("POST", "/run/end"),
    ("POST", "/alloc"),
    ("POST", "/handoff"),
    ("POST", "/gate"),
    ("POST", "/measure"),
    ("POST", "/prepare"),
    ("GET", "/reduced"),
}

EXPECTED_PUBLIC = {
    "start_run", "end_run", "active_run",
    "alloc", "handoff", "gate", "measure", "prepare", "reduced",
}


def test_route_whitelist(sub):
    app = create_app(sub, TOKENS)
    routes = {
        (m, r.path)
        for r in app.routes
        for m in getattr(r, "methods", ()) or ()
        if m != "HEAD"
    }
    assert routes == EXPECTED_ROUTES


def test_no_docs_or_openapi(client):
    # Swagger UI 會抓 CDN,也會暴露介面全貌
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_substrate_public_surface():
    public = {n for n, _ in inspect.getmembers(Substrate) if not n.startswith("_")}
    assert public == EXPECTED_PUBLIC


def test_responses_carry_no_amplitudes(client):
    r = post(client, "alice", "/alloc", round=1, resource="cluster4").json()
    assert set(r) == {"v", "run_id", "handles", "n_qubits", "alice_handles", "bob_handles"}

    m = post(client, "alice", "/measure", handles=["q1.a1"], basis="Z").json()
    assert set(m) == {"v", "run_id", "outcome", "probability", "collapsed"}
    assert m["collapsed"] is True

    for path, body in [
        ("/gate", {"handles": ["q1.a2"], "label": "I",
                   "matrix": {"dim": 2, "data": [[[1, 0], [0, 0]], [[0, 0], [1, 0]]]}}),
        ("/handoff", {"handles": ["q1.b1"], "to": "channel"}),
    ]:
        assert set(post(client, "alice", path, **body).json()) == {"v", "run_id", "ok"}


def test_errors_carry_no_amplitudes(client):
    post(client, "alice", "/alloc", round=1, resource="cluster4")
    r = client.post("/prepare", json={"v": 1, "run_id": RUN, "handles": ["q1.a1"],
                                      "state": [[1, 0], [0, 0]]}, headers=auth("alice"))
    assert set(r.json()) == {"v", "error"}
