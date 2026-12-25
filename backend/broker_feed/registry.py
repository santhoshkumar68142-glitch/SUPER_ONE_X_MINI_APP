"""Lazy provider registry. Connections are never reported as LIVE without terminal validation."""
from __future__ import annotations

import asyncio
import os
from typing import Any

from .providers.quotex import QuotexProvider
from .providers.pocket_option import PocketOptionProvider


class ProviderRegistry:
    def __init__(self) -> None:
        self._providers: dict[str, Any] = {}
        self._locks = {name: asyncio.Lock() for name in ("quotex", "pocket_option")}
        self._states = {name: "NOT_VERIFIED" for name in ("quotex", "pocket_option")}

    @staticmethod
    def configured(broker: str) -> bool:
        if broker == "quotex":
            return bool(os.getenv("QX_EMAIL", "").strip() and os.getenv("QX_PASSWORD", "").strip())
        if broker == "pocket_option":
            return bool(os.getenv("PO_SESSION", "").strip() and os.getenv("PO_UID", "").strip())
        return False

    def status(self, broker: str) -> str:
        return self._states.get(broker, "NOT_VERIFIED")

    async def get(self, broker: str) -> Any | None:
        if broker not in self._locks:
            return None
        if not self.configured(broker):
            self._states[broker] = "NOT_VERIFIED"
            return None
        async with self._locks[broker]:
            provider = self._providers.get(broker)
            if provider is not None and getattr(provider, "connected", False):
                return provider
            provider = QuotexProvider() if broker == "quotex" else PocketOptionProvider()
            try:
                await provider.connect()
            except Exception:
                self._states[broker] = "DISCONNECTED"
                try:
                    await provider.close()
                except Exception:
                    pass
                return None
            self._providers[broker] = provider
            # Authenticated socket is not equivalent to verified broker quotes.
            self._states[broker] = "NOT_VERIFIED"
            return provider

    async def close(self) -> None:
        for broker, provider in list(self._providers.items()):
            try:
                await provider.close()
            finally:
                self._states[broker] = "DISCONNECTED"
        self._providers.clear()


registry = ProviderRegistry()
