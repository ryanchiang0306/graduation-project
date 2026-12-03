"""契約 §3.2:固定測試向量。前端(web)讀同一份 tests/vectors/mac_vectors.json,兩邊必須一樣。"""
import json
from pathlib import Path

import pytest

from core.channel import mac

VECTORS = json.loads((Path(__file__).parent / "vectors" / "mac_vectors.json").read_text("utf-8"))


@pytest.mark.parametrize("v", VECTORS, ids=[f"v{i}" for i in range(len(VECTORS))])
def test_vector(v):
    assert mac.canonical(v["message"]).decode("utf-8") == v["canonical"]
    assert mac.sign(v["message"], v["key"].encode("utf-8")) == v["mac"]
    signed = {**v["message"], "mac": v["mac"]}
    assert mac.verify(signed, v["key"].encode("utf-8"))


def test_hardcoded_first_vector():
    # 防止有人連 json 一起改:第一組寫死在程式碼裡
    assert VECTORS[0]["mac"] == (
        "hmac-sha256:4537bcd3659a3cc9d250e55e3e57b92a4befcc14e2c8c7a517abea565f2db3af")


def test_mac_field_is_excluded():
    v = VECTORS[1]
    with_mac = {**v["message"], "mac": "hmac-sha256:whatever"}
    assert mac.canonical(with_mac) == mac.canonical(v["message"])


def test_tamper_detected():
    v = VECTORS[1]
    signed = {**v["message"], "mac": v["mac"]}
    signed["payload"] = {**signed["payload"], "chains": "KCKKK"}
    assert not mac.verify(signed, v["key"].encode())


def test_wrong_key_detected():
    v = VECTORS[0]
    assert not mac.verify({**v["message"], "mac": v["mac"]}, b"wrong")


@pytest.mark.parametrize(
    "bad",
    [
        {"x": 0.5},
        {"x": 1.0},
        {"x": 2**53},
        {"Bad": 1},
        {"x": "\ud800"},
        {"x": float("nan")},
        {"x": (1, 2)},
    ],
    ids=["float", "float-int", "unsafe-int", "uppercase-key", "lone-surrogate", "nan", "tuple"],
)
def test_rejects_unsignable(bad):
    with pytest.raises(mac.MacInputError):
        mac.canonical(bad)


def test_verify_returns_false_on_unsignable():
    assert not mac.verify({"x": 0.5, "mac": "hmac-sha256:00"}, b"k")


def test_loads_strict_rejects_duplicates_and_nan():
    with pytest.raises(mac.MacInputError):
        mac.loads_strict('{"a":1,"a":2}')
    with pytest.raises(mac.MacInputError):
        mac.loads_strict('{"a":NaN}')
    assert mac.loads_strict('{"a":[1,{"b":null}]}') == {"a": [1, {"b": None}]}
