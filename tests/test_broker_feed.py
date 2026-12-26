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


def test_catalogue_route_uses_provider_instruments_without_claiming_live(client, monkeypatch):
    from backend.broker_feed import app as app_module

    class Provider:
        async def get_catalogue(self, book):
            return [{"id": "broker-id-1", "symbol": "EURUSD", "label": "EUR/USD",
                     "book": book, "active": True}]

    async def fake_get(_broker):
        return Provider()

    monkeypatch.setattr(app_module.registry, "get", fake_get)
    response = client.get(
        "/v1/catalogue/quotex/regular",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 200
    assert response.json()["instruments"][0]["id"] == "broker-id-1"
    assert response.json()["status"] == "NOT_VERIFIED"


def test_candle_route_uses_provider_data_but_keeps_unverified_status(client, monkeypatch):
    import time
    from backend.broker_feed import app as app_module

    class Provider:
        async def get_catalogue(self, book):
            return [{"id": "broker-id-1", "symbol": "EURUSD", "label": "EUR/USD",
                     "book": book, "active": True}]

        async def get_candles(self, symbol, timeframe, limit):
            now_ms = int(time.time() * 1000)
            stamp = (now_ms // 60000) * 60000
            return [{
                "broker": "quotex", "book": "regular", "symbol": symbol,
                "timeframe": timeframe, "timestamp": stamp, "received_at": now_ms,
                "open": 1.1, "high": 1.2, "low": 1.0, "close": 1.15,
                "volume": 10, "closed": False,
            }]

    async def fake_get(_broker):
        return Provider()

    monkeypatch.setattr(app_module.registry, "get", fake_get)
    response = client.get(
        "/v1/candles/quotex/regular/EURUSD?timeframe=1m&limit=5",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 200
    assert response.json()["status"] == "NOT_VERIFIED"
    assert response.json()["feed_state"] == "UNVERIFIED"
    assert len(response.json()["candles"]) == 1


def test_candle_route_rejects_duplicate_provider_timestamps(client, monkeypatch):
    import time
    from backend.broker_feed import app as app_module

    class Provider:
        async def get_catalogue(self, book):
            return [{"id": "broker-id-1", "symbol": "EURUSD", "label": "EUR/USD",
                     "book": book, "active": True}]

        async def get_candles(self, symbol, timeframe, limit):
            now_ms = int(time.time() * 1000)
            stamp = (now_ms // 60000) * 60000
            candle = {
                "broker": "quotex", "book": "regular", "symbol": symbol,
                "timeframe": timeframe, "timestamp": stamp, "received_at": now_ms,
                "open": 1.1, "high": 1.2, "low": 1.0, "close": 1.15,
                "volume": 10, "closed": False,
            }
            return [candle, dict(candle)]

    async def fake_get(_broker):
        return Provider()

    monkeypatch.setattr(app_module.registry, "get", fake_get)
    response = client.get(
        "/v1/candles/quotex/regular/EURUSD?timeframe=1m&limit=5",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 503
    assert "Duplicate" in response.json()["detail"]


def test_candle_route_rejects_provider_identity_mismatch(client, monkeypatch):
    import time
    from backend.broker_feed import app as app_module

    class Provider:
        async def get_catalogue(self, book):
            return [{"id": "broker-id-1", "symbol": "EURUSD", "label": "EUR/USD",
                     "book": book, "active": True}]

        async def get_candles(self, symbol, timeframe, limit):
            now_ms = int(time.time() * 1000)
            stamp = (now_ms // 60000) * 60000
            return [{
                "broker": "quotex", "book": "regular", "symbol": "GBPUSD",
                "timeframe": timeframe, "timestamp": stamp, "received_at": now_ms,
                "open": 1.1, "high": 1.2, "low": 1.0, "close": 1.15,
                "volume": 10, "closed": False,
            }]

    async def fake_get(_broker):
        return Provider()

    monkeypatch.setattr(app_module.registry, "get", fake_get)
    response = client.get(
        "/v1/candles/quotex/regular/EURUSD?timeframe=1m&limit=5",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 502
    assert "identity" in response.json()["detail"]



def test_catalogue_filters_non_forex_instruments(client, monkeypatch):
    from backend.broker_feed import app as app_module

    class Provider:
        async def get_catalogue(self, book):
            return [
                {"id": "1", "symbol": "EURUSD", "label": "EUR/USD", "book": book, "active": True},
                {"id": "2", "symbol": "BTCUSDT", "label": "BTC/USDT", "book": book, "active": True},
                {"id": "3", "symbol": "XAUUSD", "label": "Gold/USD", "book": book, "active": True},
                {"id": "4", "symbol": "EURUSD_otc", "label": "EUR/USD OTC", "book": book, "active": True},
            ]

    async def fake_get(_broker):
        return Provider()

    monkeypatch.setattr(app_module.registry, "get", fake_get)
    response = client.get("/v1/catalogue/quotex/regular", headers={"X-Broker-Feed-Key": "test-only-key"})
    assert response.status_code == 200
    assert [item["symbol"] for item in response.json()["instruments"]] == ["EURUSD", "EURUSD_otc"]


def test_candle_route_rejects_non_forex_symbols(client):
    response = client.get(
        "/v1/candles/quotex/regular/BTCUSDT?timeframe=1m",
        headers={"X-Broker-Feed-Key": "test-only-key"},
    )
    assert response.status_code == 404
    assert "Only Forex" in response.json()["detail"]
