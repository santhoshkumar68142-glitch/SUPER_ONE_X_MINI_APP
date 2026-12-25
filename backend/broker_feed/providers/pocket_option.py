"""Read-only adapter for the unofficial Pocket Trader client.

The adapter only subscribes to market data and requests catalogue/history.
It never invokes order/deal/balance mutation methods.
"""
from __future__ import annotations

import asyncio
import os
import time
from typing import Any

from .base import ReadOnlyBrokerProvider
from .validation import TIMEFRAME_SECONDS, normalize_candle, validate_candles


def _value(item: Any, key: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(key, default)
    return getattr(item, key, default)


class PocketOptionProvider(ReadOnlyBrokerProvider):
    broker = "pocket_option"

    def __init__(self, client: Any | None = None):
        self.client = client
        self.connected = False
        self.authenticated = False
        self._auth_event = asyncio.Event()
        self._assets_event = asyncio.Event()
        self._history_events: dict[str, asyncio.Event] = {}
        self._history: dict[str, list[Any]] = {}
        self._catalogue: list[dict[str, Any]] = {}

    async def connect(self) -> bool:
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

        @self.client.on.success_auth
        async def _on_auth(_event: Any) -> None:
            self.authenticated = True
            self._auth_event.set()

        @self.client.on.update_assets
        async def _on_assets(items: Any) -> None:
            self._catalogue = self._normalize_assets(items)
            self._assets_event.set()

        @self.client.on.update_history_new_fast
        async def _on_history(event: Any) -> None:
            symbol = str(_value(_value(event, "asset", ""), "value", _value(event, "asset", "")))
            history = _value(event, "history", []) or []
            self._history[symbol] = list(history)
            waiter = self._history_events.get(symbol)
            if waiter:
                waiter.set()

        region = os.getenv("PO_REGION", "wss://demo-api-eu.po.market").strip()
        await self.client.connect(url=region, wait=True, wait_timeout=30)
        self.connected = True
        await self.client.emit.auth({
            "session": os.getenv("PO_SESSION", "").strip(),
            "isDemo": 1 if os.getenv("PO_IS_DEMO", "true").lower() == "true" else 0,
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
        await self.client.emit.get_assets()
        try:
            await asyncio.wait_for(self._assets_event.wait(), timeout=15)
        except asyncio.TimeoutError:
            # Authenticated socket without an asset catalogue is not a usable feed.
            return True
        return True

    def _normalize_assets(self, items: Any) -> list[dict[str, Any]]:
        rows = []
        for item in items or []:
            symbol = str(_value(item, "asset", _value(item, "symbol", "")))
            asset_id = _value(item, "id")
            label = str(_value(item, "label", symbol))
            if not symbol or asset_id is None:
                continue
            asset_type = str(_value(item, "type", ""))
            is_otc = symbol.lower().endswith("_otc")
            rows.append({
                "id": str(asset_id), "symbol": symbol, "label": label,
                "book": "otc" if is_otc else "regular",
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
        period = TIMEFRAME_SECONDS[timeframe]
        waiter = asyncio.Event()
        self._history_events[symbol] = waiter
        self._history.pop(symbol, None)
        await self.client.emit.get_candles({
            "asset": symbol, "period": period, "count": min(max(limit, 1), 1000),
        })
        try:
            await asyncio.wait_for(waiter.wait(), timeout=12)
        except asyncio.TimeoutError as exc:
            raise TimeoutError("Pocket Option did not return candle history") from exc
        raw = self._history.get(symbol, [])
        normalized = []
        for candle in raw:
            # Pocket Trader's history model uses [timestamp, open, high, low, close].
            if isinstance(candle, (list, tuple)) and len(candle) >= 5:
                candle = {
                    "timestamp": candle[0], "open": candle[1],
                    "high": candle[2], "low": candle[3], "close": candle[4],
                    "volume": candle[5] if len(candle) > 5 else 0,
                }
            normalized.append(normalize_candle(
                candle, broker=self.broker, book=item["book"],
                symbol=symbol, timeframe=timeframe,
            ))
        return validate_candles(normalized, timeframe=timeframe)

    async def close(self) -> None:
        if self.client is not None:
            try:
                await self.client.shutdown()
            except Exception:
                await self.client.disconnect()
        self.connected = False
        self.authenticated = False
