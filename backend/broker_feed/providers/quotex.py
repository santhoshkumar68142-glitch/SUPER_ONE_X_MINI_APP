"""Read-only adapter for the unofficial PyQuotex client.

Only catalogue and candle methods are used. No trading methods are called.
"""
from __future__ import annotations

import os
import time
from typing import Any

from .base import ReadOnlyBrokerProvider
from .validation import TIMEFRAME_SECONDS, normalize_candle, validate_candles


class QuotexProvider(ReadOnlyBrokerProvider):
    broker = "quotex"

    def __init__(self, client: Any | None = None):
        self.client = client
        self.connected = False
        self._catalogue: list[dict[str, Any]] = []

    async def connect(self) -> bool:
        # This application is permanently demo-only. Require an explicit operator
        # assertion before even constructing or connecting the broker client.
        demo_setting = os.getenv("QX_IS_DEMO", "").strip().lower()
        if demo_setting not in {"1", "true", "yes", "on"}:
            raise RuntimeError("Quotex demo mode is mandatory; set QX_IS_DEMO=true and use DEMO credentials")
        if self.client is None:
            email = os.getenv("QX_EMAIL", "").strip()
            password = os.getenv("QX_PASSWORD", "").strip()
            if not email or not password:
                raise RuntimeError("QX_EMAIL and QX_PASSWORD are required")
            try:
                from pyquotex.stable_api import Quotex
            except ImportError as exc:
                raise RuntimeError("Install the pinned broker adapter requirements") from exc
            self.client = Quotex(email=email, password=password, lang="en")
            ssid = os.getenv("QX_SSID", "").strip()
            if ssid:
                self.client.set_session("Quotex/1.0", ssid=ssid)
        self.client.set_account_mode("PRACTICE")
        ok, reason = await self.client.connect()
        self.connected = bool(ok and await self.client.check_connect())
        if not self.connected:
            raise ConnectionError(f"Quotex connection was not authenticated: {reason}")
        return True

    async def get_catalogue(self, book: str) -> list[dict[str, Any]]:
        if book not in ("regular", "otc"):
            raise ValueError("Unknown book")
        if not self.connected:
            return []
        instruments = await self.client.get_instruments()
        rows: list[dict[str, Any]] = []
        for item in instruments or []:
            if not isinstance(item, (list, tuple)) or len(item) < 15:
                continue
            asset_id, symbol = str(item[0]), str(item[1])
            label = str(item[2]).replace("\n", " ").strip()
            if not asset_id or not symbol or not label:
                continue
            # Do not list closed/inactive assets as selectable instruments.
            if not bool(item[14]):
                continue
            # The symbol and internal ID both come from the broker's live instrument record.
            symbol_marks_otc = symbol.lower().endswith("_otc")
            label_marks_otc = "otc" in label.lower()
            # Require both the provider's actual instrument identity and its display metadata.
            if symbol_marks_otc != label_marks_otc:
                continue
            actual_book = "otc" if symbol_marks_otc and label_marks_otc else "regular"
            if actual_book != book:
                continue
            rows.append({
                "id": asset_id, "symbol": symbol, "label": label,
                "book": actual_book, "active": bool(item[14]),
                "source": "quotex_instrument_record",
            })
        self._catalogue = [item for item in self._catalogue if item["book"] != book] + rows
        return rows

    async def get_candles(self, symbol: str, timeframe: str, limit: int) -> list[dict[str, Any]]:
        if not self.connected:
            raise ConnectionError("Quotex is disconnected")
        if timeframe not in TIMEFRAME_SECONDS:
            raise ValueError("Unsupported timeframe")
        known = {item["symbol"]: item for item in self._catalogue}
        if symbol not in known:
            raise ValueError("Symbol is not in the live Quotex catalogue")
        period = TIMEFRAME_SECONDS[timeframe]
        raw = await self.client.get_candles(
            symbol, time.time(), period * min(max(limit, 1), 1000), period,
        )
        normalized = [
            normalize_candle(
                candle, broker=self.broker, book=known[symbol]["book"],
                symbol=symbol, timeframe=timeframe,
            )
            for candle in (raw or [])
        ]
        return validate_candles(normalized, timeframe=timeframe)

    async def close(self) -> None:
        if self.client is not None:
            await self.client.close()
        self.connected = False
