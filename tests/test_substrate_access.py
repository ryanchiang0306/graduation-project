"""權限:認證、角色、保管權、active run。走 HTTP,順便驗證狀態碼。"""
import numpy as np
import pytest

from core.qmath import H, matrix_to_json
from core.substrate.app import tokens_from_env
from tests.conftest import RUN, RUN2, auth, post

H_JSON = matrix_to_json(H)


def alloc(client, r=1, resource="cluster4"):
    res = post(client, "alice", "/alloc", round=r, resource=resource)
    assert res.status_code == 200, res.text
    return res.json()


def handoff(client, role, handles, to):
    return post(client, role, "/handoff", handles=handles, to=to)


# ---- 認證

def test_alloc_response_shape(client):
    body = alloc(client, 17)
    assert body == {
        "v": 1, "run_id": RUN,
        "handles": ["q17.a1", "q17.a2", "q17.b1", "q17.b2"], "n_qubits": 4,
        "alice_handles": ["q17.a1", "q17.a2"], "bob_handles": ["q17.b1", "q17.b2"],
    }


def test_missing_token_is_401(client):
    assert post(client, None, "/alloc", round=1, resource="cluster4").status_code == 401


def test_wrong_token_is_401(client):
    r = client.post("/alloc", json={"v": 1, "run_id": RUN, "round": 1, "resource": "cluster4"},
                    headers={"Authorization": "Bearer tok-eve"})
    assert r.status_code == 401


def test_eve_has_no_token():
    env = {"SUBSTRATE_TOKEN_ALICE": "a", "SUBSTRATE_TOKEN_EVE": "e", "SUBSTRATE_TOKEN_UI": " "}
    assert tokens_from_env(env) == {"alice": "a"}


def test_duplicate_tokens_rejected():
    with pytest.raises(ValueError):
        tokens_from_env({"SUBSTRATE_TOKEN_ALICE": "x", "SUBSTRATE_TOKEN_BOB": "x"})


# ---- 角色

@pytest.mark.parametrize("role", ["bob", "channel", "ui"])
def test_only_alice_allocs(client, role):
    assert post(client, role, "/alloc", round=1, resource="cluster4").status_code == 403


@pytest.mark.parametrize("role", ["bob", "channel", "ui"])
def test_only_alice_starts_runs(client, role):
    r = client.post("/run/start", json={"v": 1, "run_id": RUN2}, headers=auth(role))
    assert r.status_code == 403


def test_ui_cannot_measure(client):
    alloc(client)
    assert post(client, "ui", "/measure", handles=["q1.a1"], basis="Z").status_code == 403


# ---- 保管權

def test_bob_cannot_touch_before_delivery(client):
    alloc(client)
    assert post(client, "bob", "/measure", handles=["q1.b1"], basis="Z").status_code == 403
    assert post(client, "channel", "/measure", handles=["q1.b1"], basis="Z").status_code == 403


def test_custody_moves_alice_channel_bob(client):
    alloc(client)
    bob_side = ["q1.b1", "q1.b2"]
    assert post(client, "alice", "/gate", handles=["q1.b1"], matrix=H_JSON, label="H").status_code == 200
    assert handoff(client, "alice", bob_side, "channel").status_code == 200
    # 送出後 Alice 碰不到
    assert post(client, "alice", "/measure", handles=["q1.b1"], basis="Z").status_code == 403
    assert post(client, "channel", "/measure", handles=["q1.b1"], basis="Z").status_code == 200
    assert handoff(client, "channel", bob_side, "bob").status_code == 200
    # 交付後 Channel 碰不到
    assert post(client, "channel", "/measure", handles=["q1.b2"], basis="Z").status_code == 403
    assert post(client, "bob", "/measure", handles=bob_side, basis="Z").status_code == 200


def test_alice_handles_never_leave(client):
    alloc(client)
    assert handoff(client, "alice", ["q1.a1"], "channel").status_code == 403
    for role in ("bob", "channel"):
        assert post(client, role, "/measure", handles=["q1.a1"], basis="Z").status_code == 403


@pytest.mark.parametrize(
    "role, to",
    [("alice", "bob"), ("bob", "channel"), ("channel", "channel")],
)
def test_illegal_handoffs(client, role, to):
    alloc(client)
    r = handoff(client, role, ["q1.b1"], to)
    assert r.status_code in (400, 403)


def test_cannot_hand_back(client):
    alloc(client)
    handoff(client, "alice", ["q1.b1"], "channel")
    assert handoff(client, "alice", ["q1.b1"], "channel").status_code == 403


def test_prepare_only_by_channel(client):
    alloc(client)
    state = [[1, 0], [0, 0]]
    assert post(client, "alice", "/prepare", handles=["q1.a1"], state=state).status_code == 403
    handoff(client, "alice", ["q1.b1"], "channel")
    post(client, "channel", "/measure", handles=["q1.b1"], basis="Z")
    assert post(client, "channel", "/prepare", handles=["q1.b1"], state=state).status_code == 200


def test_prepare_on_entangled_is_409(client):
    alloc(client)
    handoff(client, "alice", ["q1.b1"], "channel")
    r = post(client, "channel", "/prepare", handles=["q1.b1"], state=[[1, 0], [0, 0]])
    assert r.status_code == 409


# ---- run / handle 範圍

def test_unknown_handle_is_404(client):
    alloc(client)
    assert post(client, "alice", "/measure", handles=["q9.a1"], basis="Z").status_code == 404


def test_wrong_run_is_409(client):
    alloc(client)
    r = client.post("/measure", json={"v": 1, "run_id": RUN2, "handles": ["q1.a1"], "basis": "Z"},
                    headers=auth("alice"))
    assert r.status_code == 409


def test_round_allocated_once(client):
    alloc(client, 3)
    assert post(client, "alice", "/alloc", round=3, resource="cluster4").status_code == 409


def test_unknown_resource_is_404(client):
    assert post(client, "alice", "/alloc", round=1, resource="nope").status_code == 404


def test_new_run_releases_old_and_ids_cannot_be_reused(client):
    alloc(client)
    assert client.post("/run/start", json={"v": 1, "run_id": RUN2}, headers=auth("alice")).status_code == 200
    # 舊 run 的 handle 已釋放
    assert post(client, "alice", "/measure", handles=["q1.a1"], basis="Z").status_code == 409
    r = client.post("/measure", json={"v": 1, "run_id": RUN2, "handles": ["q1.a1"], "basis": "Z"},
                    headers=auth("alice"))
    assert r.status_code == 404
    # 舊 run_id 不准重用
    assert client.post("/run/start", json={"v": 1, "run_id": RUN}, headers=auth("alice")).status_code == 409


def test_end_run_clears_state(client, sub):
    alloc(client)
    assert post(client, "alice", "/run/end").status_code == 200
    assert sub.active_run is None
    assert post(client, "alice", "/measure", handles=["q1.a1"], basis="Z").status_code == 409


def test_cross_round_joint_op_rejected(client):
    alloc(client, 1)
    alloc(client, 2)
    assert post(client, "alice", "/measure", handles=["q1.a1", "q2.a1"], basis="Z").status_code == 400


# ---- /reduced

def test_reduced_only_for_ui(client):
    alloc(client, 5)
    for role in ("alice", "bob", "channel"):
        r = client.get("/reduced", params={"v": 1, "run_id": RUN, "round": 5, "resource": "cluster4"},
                       headers=auth(role))
        assert r.status_code == 403


def test_reduced_returns_initial_bob_rho_even_after_measurement(client):
    alloc(client, 5)
    post(client, "alice", "/measure", handles=["q5.a1", "q5.a2"], basis="Z")
    r = client.get("/reduced", params={"v": 1, "run_id": RUN, "round": 5, "resource": "cluster4"},
                   headers=auth("ui"))
    assert r.status_code == 200
    body = r.json()
    assert body["handles"] == ["q5.b1", "q5.b2"]
    rho = np.array([[complex(*z) for z in row] for row in body["rho"]["data"]])
    assert np.allclose(rho, np.eye(4) / 4)
    assert body["purity"] == pytest.approx(0.25)


def test_reduced_rejects_wrong_resource_for_round(client):
    alloc(client, 5)
    r = client.get("/reduced", params={"v": 1, "run_id": RUN, "round": 5, "resource": "zero1"},
                   headers=auth("ui"))
    assert r.status_code == 404


# ---- 格式

@pytest.mark.parametrize(
    "body",
    [
        {"v": 2, "run_id": RUN, "round": 1, "resource": "cluster4"},
        {"v": 1, "run_id": RUN, "round": "1", "resource": "cluster4"},
        {"v": 1, "run_id": RUN, "round": True, "resource": "cluster4"},
        {"v": 1, "run_id": RUN, "round": -1, "resource": "cluster4"},
        {"v": 1, "run_id": RUN, "resource": "cluster4"},
    ],
    ids=["v2", "round-str", "round-bool", "round-neg", "missing-round"],
)
def test_bad_alloc_body_is_400(client, body):
    assert client.post("/alloc", json=body, headers=auth("alice")).status_code == 400


def test_unknown_fields_ignored(client):
    r = post(client, "alice", "/alloc", round=1, resource="cluster4", future_field=123)
    assert r.status_code == 200


def test_bad_run_id_format_is_400(client):
    r = client.post("/run/start", json={"v": 1, "run_id": "r-1"}, headers=auth("alice"))
    assert r.status_code == 400


@pytest.mark.parametrize(
    "handles, matrix",
    [
        (["q1.a1"], matrix_to_json(np.array([[1, 1], [0, 1]]))),          # 非么正
        (["q1.a1", "q1.a2"], H_JSON),                                       # 維度不符
        (["q1.a1", "q1.a1"], matrix_to_json(np.eye(4))),                    # 重複
        (["q1.a1"], {"dim": 2, "data": [[[0.7071, 0], [0.7071, 0]], [[0.7071, 0], [-0.7071, 0]]]}),
    ],
    ids=["non-unitary", "dim-mismatch", "dup-handles", "rounded-h"],
)
def test_bad_gate_is_400(client, handles, matrix):
    alloc(client)
    assert post(client, "alice", "/gate", handles=handles, matrix=matrix, label="x").status_code == 400


def test_bad_basis_is_400(client):
    alloc(client)
    assert post(client, "alice", "/measure", handles=["q1.a1"], basis="Y").status_code == 400


def test_prepare_unnormalized_is_400(client):
    alloc(client)
    handoff(client, "alice", ["q1.b1"], "channel")
    post(client, "channel", "/measure", handles=["q1.b1"], basis="Z")
    r = post(client, "channel", "/prepare", handles=["q1.b1"], state=[[1, 0], [1, 0]])
    assert r.status_code == 400
