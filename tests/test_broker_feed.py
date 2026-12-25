import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.broker_feed.app import app


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setenv("BROKER_FEED_API_KEY", "test-only-key")
    return TestClient(app)


def test_health_is_public_and_marks_brokers_unverified(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["mode"] == "READ_ONLY"
    assert body["broker_feeds"] == {
        "quotex": "NOT_VERIFIED",
        "pocket_option": "NOT_VERIFIED",
    }


def test_protected_routes_reject_missing_key(client):
    response = client.get("/v1/providers")
    assert response.status_code == 401


def test_protected_routes_accept_valid_key(client):
    response = client.get("/v1/providers", headers={"X-Broker-Feed-Key": "test-only-key"})
    assert response.status_code == 200
    assert response.json()["mode"] == "READ_ONLY"


@pytest.mark.parametrize("broker", ["quotex", "pocket_option"])
@pytest.mark.parametrize("book", ["regular", "otc"])
def test_catalogue_never_fabricates_symbols(client, broker, book):
    response = client.get(
        f"/v1/catalogue/{broker}/{book}",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "NOT_VERIFIED"
    assert body["instruments"] == []


def test_unknown_broker_and_book_are_rejected(client):
    headers = {"X-Broker-Feed-Key": "test-only-key"}
    assert client.get("/v1/catalogue/fake/regular", headers=headers).status_code == 404
    assert client.get("/v1/catalogue/quotex/futures", headers=headers).status_code == 404


def test_candles_fail_closed_until_provider_is_connected(client):
    response = client.get(
        "/v1/candles/quotex/regular/EURUSD?timeframe=1m",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 503
    assert "fabricated" in response.json()["detail"]


def test_invalid_timeframe_is_rejected(client):
    response = client.get(
        "/v1/candles/pocket_option/otc/EURUSD_OTC?timeframe=7m",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 400


def test_capabilities_explicitly_disable_execution(client):
    response = client.get("/v1/capabilities", headers={"X-Broker-Feed-Key": "test-only-key"})
    assert response.status_code == 200
    body = response.json()
    assert body["read_only"] is True
    assert body["order_execution"] is False
    assert body["account_mutation"] is False
