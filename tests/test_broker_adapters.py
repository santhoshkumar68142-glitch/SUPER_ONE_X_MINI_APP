import asyncio
from types import SimpleNamespace

import pytest

from backend.broker_feed.providers.validation import normalize_candle, validate_candles, validate_latest_candle_freshness
from backend.broker_feed.providers.quotex import QuotexProvider
from backend.broker_feed.providers.pocket_option import PocketOptionProvider


def test_candle_normalizer_accepts_quotex_array_shape():
    # PyQuotex history parser shape: time, open, close, high, low.
    candle = normalize_candle(
        [1800000000, 1.10, 1.12, 1.13, 1.09],
        broker="quotex", book="regular", symbol="EURUSD", timeframe="1m",
    )
    assert candle["open"] == 1.10
    assert candle["close"] == 1.12
    assert candle["high"] == 1.13
    assert candle["low"] == 1.09


def test_candle_normalizer_rejects_bad_ohlc():
    with pytest.raises(ValueError, match="Malformed OHLC"):
        normalize_candle(
            {"time": 1800000000, "open": 1.2, "high": 1.1, "low": 1.0, "close": 1.15},
            broker="quotex", book="regular", symbol="EURUSD", timeframe="1m",
        )


def test_candle_normalizer_rejects_unaligned_timestamp():
    with pytest.raises(ValueError, match="aligned"):
        normalize_candle(
            {"time": 1800000001, "open": 1.1, "high": 1.2, "low": 1.0, "close": 1.15},
            broker="quotex", book="regular", symbol="EURUSD", timeframe="1m",
        )


def test_candle_validator_rejects_duplicate_timestamps():
    candle = normalize_candle(
        {"time": 1800000000, "open": 1.1, "high": 1.2, "low": 1.0, "close": 1.15},
        broker="quotex", book="regular", symbol="EURUSD", timeframe="1m",
    )
    with pytest.raises(ValueError, match="Duplicate"):
        validate_candles([candle, candle], timeframe="1m")


class FakeQuotex:
    def __init__(self):
        self.closed = False
        self.trade_methods_called = False

    def set_account_mode(self, mode):
        assert mode == "PRACTICE"

    async def connect(self):
        return True, "connected"

    async def check_connect(self):
        return True

    async def get_instruments(self):
        regular = ["1001", "EURUSD", "EUR/USD", None, None, None, None, None, None, None, None, None, None, None, True]
        otc = ["1002", "EURUSD_otc", "EUR/USD OTC", None, None, None, None, None, None, None, None, None, None, None, True]
        inactive = ["1003", "GBPUSD", "GBP/USD", None, None, None, None, None, None, None, None, None, None, None, False]
        return [regular, otc, inactive]

    async def get_candles(self, symbol, end_time, offset, period):
        return [{
            "time": 1800000000, "open": 1.1, "high": 1.2,
            "low": 1.0, "close": 1.15, "ticks": 20,
        }]

    async def close(self):
        self.closed = True


@pytest.mark.asyncio
async def test_quotex_catalogue_separates_provider_returned_books(monkeypatch):
    monkeypatch.setenv("QX_IS_DEMO", "true")
    provider = QuotexProvider(client=FakeQuotex())
    await provider.connect()
    regular = await provider.get_catalogue("regular")
    otc = await provider.get_catalogue("otc")
    assert [x["id"] for x in regular] == ["1001"]
    assert [x["id"] for x in otc] == ["1002"]
    assert (await provider.get_candles("EURUSD", "1m", 10))[0]["broker"] == "quotex"
    await provider.close()
    assert provider.client.closed


class FakeEvents:
    def __init__(self):
        self.handlers = {}

    def __getattr__(self, name):
        def register(handler=None):
            if handler is None:
                return lambda fn: self.handlers.setdefault(name, fn)
            self.handlers[name] = handler
            return None
        return register


class FakePocketEmit:
    def __init__(self, client):
        self.client = client

    async def auth(self, payload):
        assert payload["isDemo"] == 1
        await self.client.on.handlers["success_auth"](SimpleNamespace(id="ok"))

    async def get_balance(self):
        await self.client.on.handlers["update_balance"]({"isDemo": 1, "balance": 1000})

    async def get_assets(self):
        await self.client.on.handlers["update_assets"]([
            SimpleNamespace(id=1, asset="EURUSD", label="EUR/USD", type="currency", is_active=True),
            SimpleNamespace(id=2, asset="EURUSD_otc", label="EUR/USD OTC", type="currency", is_active=True),
            SimpleNamespace(id=3, asset="GBPUSD", label="GBP/USD", type="currency", is_active=False),
        ])

    async def subscribe_to_asset(self, asset):
        assert asset == "EURUSD"


class FakePocket:
    def __init__(self):
        self.on = FakeEvents()
        self.emit = FakePocketEmit(self)
        self.disconnected = False

    async def connect(self, **kwargs):
        assert kwargs["wait"] is True

    async def shutdown(self):
        self.disconnected = True

    async def disconnect(self):
        self.disconnected = True


@pytest.mark.parametrize("demo_flag", ["true", "1", "yes", "on"])
@pytest.mark.asyncio
async def test_pocket_option_uses_live_asset_metadata_and_history_only(monkeypatch, demo_flag):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", demo_flag)
    fake = FakePocket()
    class FakeStorage:
        async def get_built_candles(self, asset, timeframe, count):
            from datetime import datetime, timezone
            return [SimpleNamespace(
                timestamp=datetime.fromtimestamp(1800000000, tz=timezone.utc),
                open=1.1, high=1.2, low=1.0, close=1.15, volume=12,
            )]
    class FakeCollector:
        def __init__(self): self.storage = FakeStorage()
    provider = PocketOptionProvider(
        client=fake, collector=FakeCollector(), asset_factory=lambda value: value,
    )
    await provider.connect()
    regular = await provider.get_catalogue("regular")
    otc = await provider.get_catalogue("otc")
    assert [x["id"] for x in regular] == ["1"]
    assert [x["id"] for x in otc] == ["2"]
    candles = await provider.get_candles("EURUSD", "1m", 10)
    assert candles[0]["high"] == 1.2
    assert candles[0]["close"] == 1.15
    await provider.close()
    assert fake.disconnected
    assert provider.demo_confirmed is False


def test_pocket_asset_enum_uses_provider_wire_value_for_otc_classification():
    import enum

    class BrokerAsset(str, enum.Enum):
        EURUSD = "EURUSD"
        EURUSD_OTC = "EURUSD_otc"

    provider = PocketOptionProvider(client=FakePocket(), collector=object(), asset_factory=lambda x: x)
    rows = provider._normalize_assets([
        SimpleNamespace(
            id=10, asset=BrokerAsset.EURUSD, label="EUR/USD",
            type="currency", extra_data=[], is_active=True,
        ),
        SimpleNamespace(
            id=11, asset=BrokerAsset.EURUSD_OTC, label="EUR/USD OTC",
            type="currency", extra_data=["otc"], is_active=True,
        ),
    ])
    assert [(row["symbol"], row["book"]) for row in rows] == [
        ("EURUSD", "regular"), ("EURUSD_otc", "otc"),
    ]


@pytest.mark.asyncio
async def test_pocket_collector_returns_available_history_without_waiting_for_full_window(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")
    fake = FakePocket()
    class EmptyStorage:
        async def get_built_candles(self, asset, timeframe, count):
            return []
    class Collector:
        def __init__(self): self.storage = EmptyStorage()
        async def collect_candles(self, *args, **kwargs):
            raise AssertionError("HTTP candle requests must not wait for a full history window")
    provider = PocketOptionProvider(
        client=fake, collector=Collector(), asset_factory=lambda value: value,
    )
    await provider.connect()
    await provider.get_catalogue("regular")
    assert await provider.get_candles("EURUSD", "1m", 10) == []
    await provider.close()


@pytest.mark.asyncio
async def test_pocket_adapter_rejects_malformed_collector_candle(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")
    fake = FakePocket()
    class BadStorage:
        async def get_built_candles(self, asset, timeframe, count):
            from datetime import datetime, timezone
            return [SimpleNamespace(
                timestamp=datetime.fromtimestamp(1800000000, tz=timezone.utc),
                open=1.2, high=1.1, low=1.0, close=1.15, volume=1,
            )]
    class BadCollector:
        def __init__(self): self.storage = BadStorage()
    provider = PocketOptionProvider(
        client=fake, collector=BadCollector(), asset_factory=lambda value: value,
    )
    await provider.connect()
    await provider.get_catalogue("regular")
    with pytest.raises(ValueError, match="Malformed OHLC"):
        await provider.get_candles("EURUSD", "1m", 10)
    await provider.close()


@pytest.mark.asyncio
@pytest.mark.asyncio
async def test_pocket_option_closes_socket_when_demo_verification_request_fails(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")

    class BrokenBalanceEmit(FakePocketEmit):
        async def get_balance(self):
            raise RuntimeError("balance request failed")

    class BrokenBalancePocket(FakePocket):
        def __init__(self):
            super().__init__()
            self.emit = BrokenBalanceEmit(self)

    fake = BrokenBalancePocket()
    provider = PocketOptionProvider(client=fake, collector=object(), asset_factory=lambda value: value)
    with pytest.raises(RuntimeError, match="balance request failed"):
        await provider.connect()
    assert fake.disconnected is True
    assert provider.authenticated is False
    assert provider.demo_confirmed is False


@pytest.mark.asyncio
async def test_pocket_option_rejects_server_confirmed_live_account(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")

    class LiveBalanceEmit(FakePocketEmit):
        async def get_balance(self):
            await self.client.on.handlers["update_balance"]({"isDemo": 0, "balance": 1000})

    class LiveBalancePocket(FakePocket):
        def __init__(self):
            super().__init__()
            self.emit = LiveBalanceEmit(self)

    fake = LiveBalancePocket()
    provider = PocketOptionProvider(client=fake, collector=object(), asset_factory=lambda x: x)
    with pytest.raises(ConnectionError, match="did not confirm a DEMO account"):
        await provider.connect()
    assert fake.disconnected is True
    assert provider.authenticated is False
    assert provider.demo_confirmed is False


@pytest.mark.asyncio
async def test_pocket_option_rejects_live_account_mode_before_connect(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "false")
    fake = FakePocket()
    provider = PocketOptionProvider(client=fake, collector=object(), asset_factory=lambda x: x)
    with pytest.raises(RuntimeError, match="live-account mode is disabled"):
        await provider.connect()
    assert fake.disconnected is False


@pytest.mark.asyncio
async def test_pocket_option_rejects_non_demo_endpoint_before_connect(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")
    monkeypatch.setenv("PO_REGION", "wss://api-eu.po.market")
    fake = FakePocket()
    provider = PocketOptionProvider(client=fake, collector=object(), asset_factory=lambda x: x)
    with pytest.raises(RuntimeError, match="demo-api-"):
        await provider.connect()
    assert fake.disconnected is False


@pytest.mark.asyncio
async def test_pocket_option_includes_current_forming_candle(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")
    fake = FakePocket()
    from datetime import datetime, timezone
    completed = SimpleNamespace(
        timestamp=datetime.fromtimestamp(1800000000, tz=timezone.utc),
        open=1.1, high=1.2, low=1.0, close=1.15, volume=12,
    )
    forming = SimpleNamespace(
        timestamp=datetime.fromtimestamp(1800000060, tz=timezone.utc),
        open=1.15, high=1.18, low=1.14, close=1.17, volume=4,
    )
    class Builder:
        def get_current_candle(self): return forming
    class Storage:
        async def get_built_candles(self, asset, timeframe, count): return [completed]
        def get_candle_builder(self, asset, timeframe=60): return Builder()
    class Collector:
        def __init__(self): self.storage = Storage()
    provider = PocketOptionProvider(
        client=fake, collector=Collector(), asset_factory=lambda value: value,
    )
    await provider.connect()
    await provider.get_catalogue("regular")
    candles = await provider.get_candles("EURUSD", "1m", 10)
    assert len(candles) == 2
    assert candles[-1]["timestamp"] == 1800000060000
    assert candles[-1]["closed"] is False
    await provider.close()


def test_registry_rejects_pocket_option_live_mode_and_non_demo_region(monkeypatch):
    from backend.broker_feed.registry import ProviderRegistry
    monkeypatch.setenv("PO_SESSION", "session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "false")
    assert ProviderRegistry.configured("pocket_option") is False
    monkeypatch.setenv("PO_IS_DEMO", "true")
    monkeypatch.setenv("PO_REGION", "wss://api-eu.po.market")
    assert ProviderRegistry.configured("pocket_option") is False


def test_registry_can_be_locked_to_one_provider(monkeypatch):
    from backend.broker_feed.registry import ProviderRegistry
    monkeypatch.setenv("BROKER_PROVIDER", "quotex")
    registry = ProviderRegistry()
    assert registry.enabled_provider == "quotex"
    assert registry.status("pocket_option") == "DISCONNECTED"


@pytest.mark.asyncio
async def test_registry_invalidates_failed_provider_and_closes_session(monkeypatch):
    from backend.broker_feed.registry import ProviderRegistry

    monkeypatch.setenv("BROKER_PROVIDER", "all")
    registry = ProviderRegistry()

    class FailedProvider:
        def __init__(self):
            self.closed = False

        async def close(self):
            self.closed = True

    provider = FailedProvider()
    registry._providers["quotex"] = provider
    registry._states["quotex"] = "NOT_VERIFIED"

    await registry.invalidate("quotex")

    assert provider.closed is True
    assert "quotex" not in registry._providers
    assert registry.status("quotex") == "DISCONNECTED"


def test_latest_broker_candle_freshness_accepts_current_candle():
    now = 1_900_000_000_000
    candle = {"timestamp": now - 30_000}
    validate_latest_candle_freshness([candle], timeframe="1m", now_ms=now)


def test_latest_broker_candle_freshness_rejects_stale_candle():
    now = 1_900_000_000_000
    candle = {"timestamp": now - 121_000}
    with pytest.raises(ValueError, match="stale"):
        validate_latest_candle_freshness([candle], timeframe="1m", now_ms=now)


def test_latest_broker_candle_freshness_rejects_future_candle():
    now = 1_900_000_000_000
    candle = {"timestamp": now + 6_000}
    with pytest.raises(ValueError, match="future"):
        validate_latest_candle_freshness([candle], timeframe="1m", now_ms=now)


def test_latest_broker_candle_freshness_rejects_empty_feed():
    with pytest.raises(ValueError, match="No broker candles"):
        validate_latest_candle_freshness([], timeframe="1m", now_ms=1_900_000_000_000)


@pytest.mark.asyncio
async def test_pocket_option_aggregates_live_ticks_for_non_minute_timeframes(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")
    fake = FakePocket()
    from datetime import datetime, timezone
    class TickStorage:
        def __init__(self):
            self.requested = None
        async def get_candles(self, asset, timeframe=60, *, count=None):
            self.requested = (asset, timeframe, count)
            return [SimpleNamespace(
                timestamp=datetime.fromtimestamp(1800000000, tz=timezone.utc),
                open=1.1, high=1.25, low=1.05, close=1.2, volume=18,
            )]
        async def get_built_candles(self, asset, timeframe=60, count=None):
            raise AssertionError("Fixed 60-second builders must not be used for higher timeframes")
    storage = TickStorage()
    class Collector:
        def __init__(self): self.storage = storage
    provider = PocketOptionProvider(
        client=fake, collector=Collector(), asset_factory=lambda value: value,
    )
    await provider.connect()
    await provider.get_catalogue("regular")
    candles = await provider.get_candles("EURUSD", "5m", 25)
    assert storage.requested == ("EURUSD", 300, 25)
    assert len(candles) == 1
    assert candles[0]["timeframe"] == "5m"
    assert candles[0]["high"] == 1.25
    await provider.close()


@pytest.mark.asyncio
async def test_pocket_option_requests_native_history_before_live_tick_warmup(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")
    from datetime import datetime, timezone
    class HistoryPocketEmit(FakePocketEmit):
        async def get_candles(self, payload):
            assert payload == {"asset": "EURUSD", "timeframe": 300, "count": 20}
            await self.client.on.handlers["update_history_new_fast"](
                SimpleNamespace(
                    asset="EURUSD", period=300,
                    history=[[1800000000, 1.1, 1.2, 1.25, 1.0]],
                )
            )
    class HistoryPocket(FakePocket):
        def __init__(self):
            super().__init__()
            self.emit = HistoryPocketEmit(self)
    class EmptyTickStorage:
        async def get_candles(self, asset, timeframe=60, *, count=None):
            return []
    class Collector:
        def __init__(self): self.storage = EmptyTickStorage()
    fake = HistoryPocket()
    provider = PocketOptionProvider(
        client=fake, collector=Collector(), asset_factory=lambda value: value,
    )
    await provider.connect()
    await provider.get_catalogue("regular")
    candles = await provider.get_candles("EURUSD", "5m", 20)
    assert len(candles) == 1
    assert candles[0]["open"] == 1.1
    assert candles[0]["close"] == 1.2
    assert candles[0]["high"] == 1.25
    assert candles[0]["low"] == 1.0
    await provider.close()

@pytest.mark.asyncio
async def test_pocket_option_rejects_empty_active_catalogue_and_closes(monkeypatch):
    monkeypatch.setenv("PO_SESSION", "test-session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.setenv("PO_IS_DEMO", "true")

    class EmptyCatalogueEmit(FakePocketEmit):
        async def get_assets(self):
            await self.client.on.handlers["update_assets"]([])

    class EmptyCataloguePocket(FakePocket):
        def __init__(self):
            super().__init__()
            self.emit = EmptyCatalogueEmit(self)

    fake = EmptyCataloguePocket()
    provider = PocketOptionProvider(
        client=fake, collector=object(), asset_factory=lambda value: value,
    )
    with pytest.raises(ConnectionError, match="empty active asset catalogue"):
        await provider.connect()
    assert fake.disconnected is True
    assert provider.connected is False
    assert provider.authenticated is False



@pytest.mark.parametrize("demo_flag", ["false", "0", "no", ""])
@pytest.mark.asyncio
async def test_quotex_rejects_missing_or_live_mode_before_client_connect(monkeypatch, demo_flag):
    monkeypatch.setenv("QX_IS_DEMO", demo_flag)
    fake = FakeQuotex()
    provider = QuotexProvider(client=fake)
    with pytest.raises(RuntimeError, match="Quotex demo mode is mandatory"):
        await provider.connect()
    assert fake.closed is False


def test_registry_requires_explicit_quotex_demo_flag(monkeypatch):
    from backend.broker_feed.registry import ProviderRegistry

    monkeypatch.setenv("QX_EMAIL", "demo@example.invalid")
    monkeypatch.setenv("QX_PASSWORD", "test-only")
    monkeypatch.delenv("QX_IS_DEMO", raising=False)
    assert ProviderRegistry.configured("quotex") is False

    monkeypatch.setenv("QX_IS_DEMO", "false")
    assert ProviderRegistry.configured("quotex") is False

    monkeypatch.setenv("QX_IS_DEMO", "true")
    assert ProviderRegistry.configured("quotex") is True


@pytest.mark.asyncio
async def test_pocket_option_requires_explicit_demo_flag_before_connect(monkeypatch):
    monkeypatch.delenv("PO_IS_DEMO", raising=False)
    fake = FakePocket()
    provider = PocketOptionProvider(client=fake, collector=object(), asset_factory=lambda x: x)
    with pytest.raises(RuntimeError, match="live-account mode is disabled"):
        await provider.connect()
    assert fake.disconnected is False


def test_registry_requires_explicit_pocket_option_demo_flag(monkeypatch):
    from backend.broker_feed.registry import ProviderRegistry
    monkeypatch.setenv("PO_SESSION", "session")
    monkeypatch.setenv("PO_UID", "123")
    monkeypatch.delenv("PO_IS_DEMO", raising=False)
    assert ProviderRegistry.configured("pocket_option") is False
    monkeypatch.setenv("PO_IS_DEMO", "true")
    assert ProviderRegistry.configured("pocket_option") is True


def test_pocket_history_normalizer_accepts_documented_open_high_low_close_order():
    from backend.broker_feed.providers.pocket_option import _normalize_history_candle
    candle = _normalize_history_candle(
        [1800000000, 1.10, 1.25, 1.00, 1.20],
        broker="pocket_option", book="regular",
        symbol="EURUSD", timeframe="1m",
    )
    assert candle["open"] == 1.10
    assert candle["high"] == 1.25
    assert candle["low"] == 1.00
    assert candle["close"] == 1.20


def test_pocket_history_normalizer_rejects_invalid_or_ambiguous_ohlc_order():
    from backend.broker_feed.providers.pocket_option import _normalize_history_candle
    with pytest.raises(ValueError, match="no valid OHLC ordering"):
        _normalize_history_candle(
            [1800000000, 1.10, 1.00, 1.25, 1.20],
            broker="pocket_option", book="regular",
            symbol="EURUSD", timeframe="1m",
        )
