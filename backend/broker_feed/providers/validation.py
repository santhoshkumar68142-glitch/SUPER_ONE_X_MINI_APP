"""Shared broker candle normalization and integrity checks."""
from __future__ import annotations

import math
import time
from typing import Any

TIMEFRAME_SECONDS = {
    "1m": 60, "2m": 120, "3m": 180, "5m": 300, "10m": 600,
    "15m": 900, "30m": 1800, "1h": 3600, "2h": 7200,
    "4h": 14400, "1d": 86400,
}


def _number(value: Any, field: str) -> float:
    result = float(value)
    if not math.isfinite(result):
        raise ValueError(f"Invalid {field}")
    return result


def normalize_candle(
    raw: Any, *, broker: str, book: str, symbol: str, timeframe: str,
    received_at: int | None = None,
) -> dict[str, Any]:
    """Normalize dict/list candles; timestamps are returned in milliseconds."""
    if timeframe not in TIMEFRAME_SECONDS:
        raise ValueError("Unsupported timeframe")
    if isinstance(raw, dict):
        timestamp = raw.get("timestamp", raw.get("time", raw.get("at")))
        opened = raw.get("open", raw.get("o"))
        high = raw.get("high", raw.get("h"))
        low = raw.get("low", raw.get("l"))
        close = raw.get("close", raw.get("c"))
        volume = raw.get("volume", raw.get("ticks", raw.get("v", 0)))
    elif isinstance(raw, (list, tuple)) and len(raw) >= 5:
        timestamp, opened, close, high, low = raw[:5]
        volume = raw[5] if len(raw) > 5 else 0
    else:
        raise ValueError("Unsupported candle payload")

    stamp = int(float(timestamp))
    if stamp <= 0:
        raise ValueError("Invalid candle timestamp")
    if stamp < 10_000_000_000:
        stamp *= 1000
    o, h, l, c = (
        _number(opened, "open"), _number(high, "high"),
        _number(low, "low"), _number(close, "close"),
    )
    v = _number(volume or 0, "volume")
    if min(o, h, l, c) <= 0 or v < 0:
        raise ValueError("OHLC must be positive and volume non-negative")
    if h < max(o, c) or l > min(o, c) or h < l:
        raise ValueError("Malformed OHLC range")
    period_ms = TIMEFRAME_SECONDS[timeframe] * 1000
    if stamp % period_ms:
        raise ValueError("Candle timestamp is not aligned to timeframe")
    now_ms = int(time.time() * 1000)
    received = received_at or now_ms
    return {
        "broker": broker, "book": book, "symbol": symbol,
        "timeframe": timeframe, "timestamp": stamp,
        "received_at": received, "open": o, "high": h,
        "low": l, "close": c, "volume": v,
        "closed": stamp + period_ms <= now_ms,
    }



def validate_latest_candle_freshness(
    candles: list[dict[str, Any]], *, timeframe: str,
    now_ms: int | None = None, max_age_periods: int = 2,
) -> None:
    """Reject stale or materially future-dated broker data before serving it."""
    if timeframe not in TIMEFRAME_SECONDS:
        raise ValueError("Unsupported timeframe")
    if not candles:
        raise ValueError("No broker candles available")
    if max_age_periods < 1:
        raise ValueError("max_age_periods must be positive")
    current = int(now_ms if now_ms is not None else time.time() * 1000)
    latest = max(int(item["timestamp"]) for item in candles)
    period_ms = TIMEFRAME_SECONDS[timeframe] * 1000
    age_ms = current - latest
    if age_ms < -5_000:
        raise ValueError("Latest broker candle timestamp is in the future")
    if age_ms > period_ms * max_age_periods:
        raise ValueError("Latest broker candle is stale for the selected timeframe")


def validate_candles(candles: list[dict[str, Any]], *, timeframe: str) -> list[dict[str, Any]]:
    """Reject duplicates, non-monotonic timestamps, and invalid candle spacing."""
    if timeframe not in TIMEFRAME_SECONDS:
        raise ValueError("Unsupported timeframe")
    ordered = sorted(candles, key=lambda item: item["timestamp"])
    seen: set[int] = set()
    previous = 0
    for candle in ordered:
        stamp = int(candle["timestamp"])
        if stamp in seen or stamp <= previous:
            raise ValueError("Duplicate or non-monotonic candle timestamp")
        if stamp % (TIMEFRAME_SECONDS[timeframe] * 1000):
            raise ValueError("Candle timestamp is not aligned to timeframe")
        seen.add(stamp)
        previous = stamp
    return ordered
