"""Authenticated, read-only API contract for broker market data.

Provider adapters are deliberately not marked LIVE until implemented and
validated against the corresponding broker terminal.
"""
from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

BROKERS = ("quotex", "pocket_option")
BOOKS = ("regular", "otc")
TIMEFRAMES = ("1m", "2m", "3m", "5m", "10m", "15m", "30m", "1h", "2h", "4h", "1d")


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
    version="0.1.0",
    description="Read-only broker catalogue and candle gateway. No trade execution endpoints.",
    docs_url=None,
    redoc_url=None,
)


@app.get("/health", response_model=ServiceHealth)
async def health() -> ServiceHealth:
    return ServiceHealth(
        broker_feeds={"quotex": "NOT_VERIFIED", "pocket_option": "NOT_VERIFIED"},
        timestamp=datetime.now(timezone.utc),
    )


@app.get("/v1/providers", dependencies=[Depends(require_api_key)])
async def providers() -> dict:
    return {
        "mode": "READ_ONLY",
        "providers": [
            {"id": "quotex", "status": "NOT_VERIFIED", "books": list(BOOKS)},
            {"id": "pocket_option", "status": "NOT_VERIFIED", "books": list(BOOKS)},
        ],
    }


@app.get("/v1/catalogue/{broker}/{book}", response_model=CatalogueResponse,
         dependencies=[Depends(require_api_key)])
async def catalogue(broker: str, book: str) -> CatalogueResponse:
    if broker not in BROKERS:
        raise HTTPException(status_code=404, detail="Unknown broker")
    if book not in BOOKS:
        raise HTTPException(status_code=404, detail="Unknown broker book")
    return CatalogueResponse(
        broker=broker,
        book=book,
        status="NOT_VERIFIED",
        instruments=[],
        message="Provider adapter is not connected. No symbols are fabricated.",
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
    raise HTTPException(
        status_code=503,
        detail="Broker adapter is not connected; refusing to return reference or fabricated candles",
    )


@app.get("/v1/capabilities", dependencies=[Depends(require_api_key)])
async def capabilities() -> dict:
    return {
        "read_only": True,
        "catalogue": True,
        "historical_candles": "adapter_pending",
        "live_stream": "adapter_pending",
        "order_execution": False,
        "account_mutation": False,
        "books": list(BOOKS),
        "timeframes": list(TIMEFRAMES),
    }
