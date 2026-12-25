"""Read-only adapter for the unofficial Pocket Trader client.

The adapter only subscribes to market data and requests catalogue/history.
It never invokes order/deal/balance mutation methods.
"""
from __future__ import annotations

import asyncio
import os
import time
from typing import Any
from urllib.parse import urlsplit

from .base import ReadOnlyBrokerProvider
from .validation import TIMEFRAME_SECONDS, normalize_candle, validate_candles


def _value(item: Any, key: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(key, default)
    return getattr(item, key, default)


def _enum_text(value: Any) -> str:
    """Use enum wire values, not Python's display form (for example Asset.EURUSD)."""
    return str(getattr(value, "value", value)).strip()


def _normalize_history_candle(
    raw: Any, *, broker: str, book: str, symbol: str, timeframe: str,
) -> dict[str, Any]:
    """Accept only an unambiguous valid OHLC ordering from native history arrays.

    SDK documentation examples use time/open/high/low/close, while some
    compatible feeds use time/open/close/high/low. Validate both instead
    of silently assigning incorrect prices.
    """
    if not isinstance(raw, (list, tuple)) or len(raw) < 5:
        return normalize_candle(
            raw, broker=broker, book=book, symbol=symbol, timeframe=timeframe,
        )

    timestamp, opened = raw[0], raw[1]
    volume = raw[5] if len(raw) > 5 else 0
    candidates = (
        {"timestamp": timestamp, "open": opened, "close": raw[2],
         "high": raw[3], "low": raw[4], "volume": volume},
        {"timestamp": timestamp, "open": opened, "high": raw[2],
         "low": raw[3], "close": raw[4], "volume": volume},
    )
    valid: list[dict[str, Any]] = []
    for candidate in candidates:
        try:
            valid.append(normalize_candle(
                candidate, broker=broker, book=book, symbol=symbol,
                timeframe=timeframe,
            ))
        except (TypeError, ValueError, OverflowError):
            continue

    if not valid:
        raise ValueError("Pocket Option history array has no valid OHLC ordering")
    if len(valid) == 2:
        comparable = ("timestamp", "open", "high", "low", "close", "volume")
        if any(valid[0][key] != valid[1][key] for key in comparable):
            raise ValueError("Pocket Option history array has ambiguous OHLC ordering")
    return valid[0]


class PocketOptionProvider(ReadOnlyBrokerProvider):
    broker = "pocket_option"

    def __init__(self, client: Any | None = None, collector: Any | None = None, asset_factory: Any | None = None):
        self.client = client
        self.collector = collector
        self.asset_factory = asset_factory
        self.connected = False
        self.authenticated = False
        self.demo_confirmed = False
        self._auth_event = asyncio.Event()
        self._demo_event = asyncio.Event()
        self._assets_event = asyncio.Event()
        self._history_events: dict[str, asyncio.Event] = {}
        self._history: dict[str, list[Any]] = {}
        self._catalogue: list[dict[str, Any]] = {}

    async def connect(self) -> bool:
        # This application is permanently demo-only. Reject an explicit live-mode
        # setting and non-demo Socket.IO endpoints before creating a client/socket.
        demo_setting = os.getenv("PO_IS_DEMO", "").strip().lower()
        demo_only = demo_setting in {"1", "true", "yes", "on"}
        if not demo_only:
            raise RuntimeError("Pocket Option live-account mode is disabled; set PO_IS_DEMO=true")
        region = os.getenv("PO_REGION", "wss://demo-api-eu.po.market").strip()
        parsed_region = urlsplit(region)
        host = (parsed_region.hostname or "").lower()
        if parsed_region.scheme != "wss" or not host.startswith("demo-api-") or not host.endswith(".po.market"):
            raise RuntimeError("Pocket Option adapter accepts demo-api-*.po.market endpoints only")
        if self.client is None:
            session = os.getenv("PO_SESSION", "").strip()
            uid = os.getenv("PO_UID", "").strip()
            if not session or not uid:
                raise RuntimeError("PO_SESSION and PO_UID are required")
            try:
                from pocket_trader import PocketOptionClient
            except ImportError as exc:
                raise RuntimeError("Install the pinned broker adapter requirements") from exc
            self.client = PocketOptionClient(reconnection=True)
        if self.collector is None:
            try:
                from pocket_trader import Asset, FastCandleCollector
            except ImportError as exc:
                raise RuntimeError("Install the pinned broker adapter requirements") from exc
            self.asset_factory = self.asset_factory or Asset
            self.collector = FastCandleCollector(self.client)
        elif self.asset_factory is None:
            self.asset_factory = lambda value: value

        @self.client.on.success_auth
        async def _on_auth(_event: Any) -> None:
            self.authenticated = True
            self._auth_event.set()

        @self.client.on.update_balance
        async def _on_balance(event: Any) -> None:
            # The broker's own balance response carries isDemo. Do not trust
            # the outgoing auth flag alone as proof of a demo-account session.
            mode = _value(event, "is_demo", _value(event, "isDemo"))
            try:
                self.demo_confirmed = int(mode) == 1
            except (TypeError, ValueError):
                self.demo_confirmed = False
            self._demo_event.set()

        @self.client.on.update_assets
        async def _on_assets(items: Any) -> None:
            self._catalogue = self._normalize_assets(items)
            self._assets_event.set()

        @self.client.on.update_history_new_fast
        async def _on_history(event: Any) -> None:
            raw_asset = _value(event, "asset", "")
            symbol = str(_value(raw_asset, "value", raw_asset))
            period = int(_value(event, "period", 60) or 60)
            history_key = f"{symbol}:{period}"
            history = _value(event, "history", []) or []
            self._history[history_key] = list(history)
            waiter = self._history_events.get(history_key)
            if waiter:
                waiter.set()

        await self.client.connect(url=region, wait=True, wait_timeout=30)
        self.connected = True
        await self.client.emit.auth({
            "session": os.getenv("PO_SESSION", "").strip(),
            "isDemo": int(demo_only),
            "uid": int(os.getenv("PO_UID", "0")),
            "platform": 2,
            "isFastHistory": True,
            "isOptimized": True,
        })
        try:
            await asyncio.wait_for(self._auth_event.wait(), timeout=15)
        except asyncio.TimeoutError as exc:
            await self.close()
            raise ConnectionError("Pocket Option authentication was not confirmed") from exc
        # Request the read-only account balance so the provider returns its
        # authoritative account-mode flag for this authenticated session.
        get_balance = getattr(self.client.emit, "get_balance", None)
        if not callable(get_balance):
            await self.close()
            raise RuntimeError("Pocket Option SDK does not expose read-only demo-mode verification")
        try:
            await get_balance()
        except Exception:
            await self.close()
            raise
        try:
            await asyncio.wait_for(self._demo_event.wait(), timeout=15)
        except asyncio.TimeoutError as exc:
            await self.close()
            raise ConnectionError("Pocket Option did not confirm the account demo mode") from exc
        if not self.demo_confirmed:
            await self.close()
            raise ConnectionError("Pocket Option server did not confirm a DEMO account; session rejected")
        self.authenticated = True
        await self.client.emit.get_assets()
        try:
            await asyncio.wait_for(self._assets_event.wait(), timeout=15)
        except asyncio.TimeoutError as exc:
            # An authenticated socket without a provider catalogue is not a usable
            # market-data session. Tear it down so the registry can retry cleanly.
            await self.close()
            raise ConnectionError("Pocket Option asset catalogue was not received") from exc
        if not self._catalogue:
            await self.close()
            raise ConnectionError("Pocket Option returned an empty active asset catalogue")
        return True

    def _normalize_assets(self, items: Any) -> list[dict[str, Any]]:
        rows = []
        for item in items or []:
            symbol = _enum_text(_value(item, "asset", _value(item, "symbol", "")))
            asset_id = _value(item, "id")
            label = _enum_text(_value(item, "label", symbol))
            if not symbol or asset_id is None:
                continue
            # Never expose closed/inactive instruments as selectable market data.
            if not bool(_value(item, "is_active", False)):
                continue
            asset_type = _enum_text(_value(item, "type", ""))
            symbol_marks_otc = symbol.lower().endswith("_otc")
            extra_data = _value(item, "extra_data", []) or []
            metadata_text = f"{label} {asset_type} {extra_data}".lower()
            metadata_marks_otc = "otc" in metadata_text
            # An OTC suffix alone is insufficient; require corroborating provider metadata.
            if symbol_marks_otc != metadata_marks_otc:
                continue
            rows.append({
                "id": str(asset_id), "symbol": symbol, "label": label,
                "book": "otc" if symbol_marks_otc and metadata_marks_otc else "regular",
                "active": bool(_value(item, "is_active", False)),
                "asset_type": asset_type,
                "source": "pocket_option_update_assets",
            })
        return rows

    async def get_catalogue(self, book: str) -> list[dict[str, Any]]:
        if book not in ("regular", "otc"):
            raise ValueError("Unknown book")
        if not self.connected or not self.authenticated:
            return []
        return [item for item in self._catalogue if item["book"] == book]

    async def get_candles(self, symbol: str, timeframe: str, limit: int) -> list[dict[str, Any]]:
        if not self.connected or not self.authenticated:
            raise ConnectionError("Pocket Option is not authenticated")
        if timeframe not in TIMEFRAME_SECONDS:
            raise ValueError("Unsupported timeframe")
        item = next((x for x in self._catalogue if x["symbol"] == symbol), None)
        if item is None:
            raise ValueError("Symbol is not in the live Pocket Option catalogue")
        if not item.get("active", False):
            raise ValueError("Pocket Option instrument is inactive")
        period = TIMEFRAME_SECONDS[timeframe]
        asset = self.asset_factory(symbol)
        await self.client.emit.subscribe_to_asset(asset)
        count = min(max(limit, 1), 1000)
        history_key = f"{symbol}:{period}"
        # Request the broker's own historical candles once per symbol/timeframe.
        # The SDK emits update_history_new_fast asynchronously; live ticks are
        # aggregated separately and take precedence for overlapping timestamps.
        request_history = getattr(self.client.emit, "get_candles", None)
        if history_key not in self._history and callable(request_history):
            waiter = self._history_events.setdefault(history_key, asyncio.Event())
            waiter.clear()
            await request_history({"asset": symbol, "timeframe": period, "count": count})
            try:
                await asyncio.wait_for(waiter.wait(), timeout=8)
            except asyncio.TimeoutError:
                # A missing history response is not fabricated; live tick candles
                # can still be returned and will warm up naturally.
                pass

        storage = getattr(self.collector, "storage", None)
        if storage is None:
            raise RuntimeError("Pocket Option candle storage is unavailable")
        aggregate = getattr(storage, "get_candles", None)
        if callable(aggregate):
            live_candles = await aggregate(asset, timeframe=period, count=count)
        else:
            # Compatibility fallback for test doubles / older SDK builds.
            built = getattr(storage, "get_built_candles", None)
            if not callable(built):
                raise RuntimeError("Pocket Option tick aggregation is unavailable")
            live_candles = await built(asset, timeframe=period, count=count)
            if period == 60:
                builder_factory = getattr(storage, "get_candle_builder", None)
                if callable(builder_factory):
                    builder = builder_factory(asset, timeframe=period)
                    current_candle = builder.get_current_candle()
                    if current_candle is not None:
                        live_candles = [*live_candles, current_candle]

        # Normalize provider history first, then overlay the freshest tick-built
        # candle for any timestamp shared by both sources.
        normalized_by_timestamp: dict[int, dict[str, Any]] = {}
        raw_candles = [*self._history.get(history_key, []), *(live_candles or [])]
        for candle in raw_candles:
            # Pocket Trader history events may contain compact OHLC arrays
            # [timestamp, open, close, high, low, volume], while tick storage
            # commonly returns candle objects. Preserve both native formats.
            if isinstance(candle, (list, tuple)):
                raw_candle = candle
            else:
                timestamp = _value(candle, "timestamp", _value(candle, "time", _value(candle, "at")))
                if hasattr(timestamp, "timestamp"):
                    timestamp = timestamp.timestamp()
                raw_candle = {
                    "timestamp": timestamp,
                    "open": _value(candle, "open", _value(candle, "o")),
                    "high": _value(candle, "high", _value(candle, "h")),
                    "low": _value(candle, "low", _value(candle, "l")),
                    "close": _value(candle, "close", _value(candle, "c")),
                    "volume": _value(candle, "volume", _value(candle, "ticks", 0)),
                }
            normalized = _normalize_history_candle(
                raw_candle, broker=self.broker, book=item["book"],
                symbol=symbol, timeframe=timeframe,
            )
            normalized_by_timestamp[normalized["timestamp"]] = normalized
        return validate_candles(list(normalized_by_timestamp.values()), timeframe=timeframe)

    async def close(self) -> None:
        if self.client is not None:
            try:
                await self.client.shutdown()
            except Exception:
                await self.client.disconnect()
        self.connected = False
        self.authenticated = False
        self.demo_confirmed = False
