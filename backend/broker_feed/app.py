"""Authenticated read-only API for broker market data.

Provider socket authentication is not terminal verification. Broker status
remains NOT_VERIFIED until catalogue and prices are compared with the broker UI.
"""
from __future__ import annotations

import os
import re
from datetime import datetime, timezone
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from .registry import registry
from .providers.validation import TIMEFRAME_SECONDS, validate_candles, validate_latest_candle_freshness

BROKERS = ("quotex", "pocket_option")
BOOKS = ("regular", "otc")
TIMEFRAMES = tuple(TIMEFRAME_SECONDS)
FOREX_CURRENCIES = set("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNH CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split())


def is_forex_symbol(symbol: str) -> bool:
    compact = re.sub(r"[^A-Z]", "", str(symbol or "").upper())
    if compact.endswith("OTC"):
        compact = compact[:-3]
    if len(compact) != 6:
        return False
    base, quote = compact[:3], compact[3:]
    return base != quote and base in FOREX_CURRENCIES and quote in FOREX_CURRENCIES


class ServiceHealth(BaseModel):
    ok: bool = True
    service: str = "SUPER_ONE_X broker feed gateway"
    mode: str = "READ_ONLY"
    broker_feeds: dict[str, str]
    timestamp: datetime


class CatalogueResponse(BaseModel):
    broker: str
    book: str
    status: Literal["NOT_VERIFIED", "LIVE", "DISCONNECTED", "STALE"]
    instruments: list[dict] = Field(default_factory=list)
    message: str


class Candle(BaseModel):
    model_config = ConfigDict(extra="forbid")
    broker: str
    book: str
    symbol: str
    timeframe: str
    timestamp: int = Field(gt=0, description="Unix timestamp in milliseconds")
    received_at: int = Field(gt=0, description="Unix timestamp in milliseconds")
    open: float = Field(gt=0)
    high: float = Field(gt=0)
    low: float = Field(gt=0)
    close: float = Field(gt=0)
    volume: float = Field(ge=0)
    closed: bool


def require_api_key(x_broker_feed_key: str | None = Header(default=None)) -> None:
    expected = os.getenv("BROKER_FEED_API_KEY", "").strip()
    if not expected:
        raise HTTPException(status_code=503, detail="Broker feed gateway is not configured")
    if not x_broker_feed_key or not __import__("hmac").compare_digest(x_broker_feed_key, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


app = FastAPI(
    title="SUPER ONE X Broker Feed Gateway",
    version="0.2.0",
    description="Read-only broker catalogue and candle gateway. No trade execution endpoints.",
    docs_url=None,
    redoc_url=None,
)


@app.on_event("shutdown")
async def shutdown_providers() -> None:
    await registry.close()


@app.get("/health", response_model=ServiceHealth)
async def health() -> ServiceHealth:
    return ServiceHealth(
        broker_feeds={name: registry.status(name) for name in BROKERS},
        timestamp=datetime.now(timezone.utc),
    )


@app.get("/v1/providers", dependencies=[Depends(require_api_key)])
async def providers() -> dict:
    return {
        "mode": "READ_ONLY",
        "providers": [
            {"id": name, "status": registry.status(name), "books": list(BOOKS)}
            for name in BROKERS
        ],
    }


@app.get("/v1/catalogue/{broker}/{book}", response_model=CatalogueResponse,
         dependencies=[Depends(require_api_key)])
async def catalogue(broker: str, book: str) -> CatalogueResponse:
    if broker not in BROKERS:
        raise HTTPException(status_code=404, detail="Unknown broker")
    if book not in BOOKS:
        raise HTTPException(status_code=404, detail="Unknown broker book")
    provider = await registry.get(broker)
    if provider is None:
        return CatalogueResponse(
            broker=broker, book=book, status=registry.status(broker),
            instruments=[], message="Provider is not authenticated; no symbols are fabricated.",
        )
    try:
        instruments = [item for item in await provider.get_catalogue(book) if item.get("book") == book and is_forex_symbol(item.get("symbol", ""))]
    except Exception:
        await registry.invalidate(broker)
        return CatalogueResponse(
            broker=broker, book=book, status="DISCONNECTED", instruments=[],
            message="Provider session failed and was discarded. The next request will establish a fresh demo session.",
        )
    return CatalogueResponse(
        broker=broker, book=book, status="NOT_VERIFIED", instruments=instruments,
        message="Provider-returned instruments only. Terminal price comparison is still required; signals remain WAIT.",
    )


@app.get("/v1/candles/{broker}/{book}/{symbol}", dependencies=[Depends(require_api_key)])
async def candles(
    broker: str,
    book: str,
    symbol: str,
    timeframe: str = Query(default="1m"),
    limit: int = Query(default=200, ge=1, le=1000),
) -> dict:
    if broker not in BROKERS or book not in BOOKS:
        raise HTTPException(status_code=404, detail="Unknown broker or book")
    if timeframe not in TIMEFRAMES:
        raise HTTPException(status_code=400, detail="Unsupported timeframe")
    if not symbol or len(symbol) > 64:
        raise HTTPException(status_code=400, detail="Invalid symbol")
    if not is_forex_symbol(symbol):
        raise HTTPException(status_code=404, detail="Only Forex currency pairs are supported")
    provider = await registry.get(broker)
    if provider is None:
        raise HTTPException(
            status_code=503,
            detail="Broker provider is not authenticated; refusing to return reference or fabricated candles",
        )
    try:
        catalogue_items = await provider.get_catalogue(book)
        if not any(item.get("symbol") == symbol and is_forex_symbol(item.get("symbol", "")) for item in catalogue_items):
            raise HTTPException(status_code=404, detail="Symbol is not in the provider-returned catalogue")
        items = await provider.get_candles(symbol, timeframe, limit)
    except HTTPException:
        raise
    except Exception:
        await registry.invalidate(broker)
        raise HTTPException(status_code=503, detail="Broker session failed and was discarded; retry after reconnect")
    if not items:
        raise HTTPException(status_code=503, detail="Provider returned no validated candles")
    if len(items) > limit:
        raise HTTPException(status_code=502, detail="Provider returned more candles than requested")
    expected_identity = {"broker": broker, "book": book, "symbol": symbol, "timeframe": timeframe}
    if any(any(item.get(key) != value for key, value in expected_identity.items()) for item in items):
        raise HTTPException(status_code=502, detail="Provider candle identity does not match the requested instrument")
    try:
        items = validate_candles(items, timeframe=timeframe)
        validate_latest_candle_freshness(items, timeframe=timeframe)
    except ValueError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {
        "broker": broker, "book": book, "symbol": symbol, "timeframe": timeframe,
        "status": "NOT_VERIFIED", "feed_state": "UNVERIFIED",
        "candles": [Candle(**item).model_dump() for item in items],
        "message": "Provider data received; do not treat as LIVE until matched against the broker terminal.",
    }


@app.get("/v1/capabilities", dependencies=[Depends(require_api_key)])
async def capabilities() -> dict:
    return {
        "read_only": True,
        "catalogue": True,
        "historical_candles": "provider_dependent",
        "live_stream": "provider_dependent",
        "order_execution": False,
        "account_mutation": False,
        "books": list(BOOKS),
        "timeframes": list(TIMEFRAMES),
    }
