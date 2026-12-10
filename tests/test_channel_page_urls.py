"""Channel /api/info 帶 Alice / Bob 畫面網址(監控畫面畫 QR code 用)。"""
from __future__ import annotations

from starlette.testclient import TestClient

from core.channel.events import EventHub
from core.channel.relay import ChannelCore
from core.channel.server import create_app
from core.channel.tap import EveTap
from core.substrate.client import HttpSubstrateClient
from core.substrate.resources import REGISTRY


def _app(info: dict):
    core = ChannelCore(HttpSubstrateClient("http://127.0.0.1:1", "s-channel", "channel"),
                       REGISTRY, EventHub(), EveTap(decision_timeout_ms=100))
    return create_app(core, {"alice": "c-alice", "bob": "c-bob"}, info)


def test_given_urls_are_reported_and_ports_hidden():
    c = TestClient(_app({"eve_url": "http://pc1:8080/eve", "alice_page_url": "http://pc1:8001/",
                         "bob_page_url": "http://pc1:8002/"}))
    j = c.get("/api/info").json()
    assert j["alice_page_url"] == "http://pc1:8001/" and j["bob_page_url"] == "http://pc1:8002/"


def test_bob_url_comes_from_peer_address_when_on_other_machine():
    """兩台電腦:PC1 不知道 PC2 的 IP,Bob 連上 /ws/peer 後才推得出來;沒連上前是 null。"""
    c = TestClient(_app({"alice_page_url": "http://pc1:8001/", "bob_port": 8002}))
    j = c.get("/api/info").json()
    assert j["bob_page_url"] is None and "bob_port" not in j
    with c.websocket_connect("/ws/peer", headers={"Authorization": "Bearer c-bob"}):
        # TestClient 的來源位址是 "testclient"(不是 loopback),等同 PC2 的 IP
        assert c.get("/api/info").json()["bob_page_url"] == "http://testclient:8002/"
