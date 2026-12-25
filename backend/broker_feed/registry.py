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
        self.enabled_provider = os.getenv("BROKER_PROVIDER", "all").strip().lower() or "all"
        if self.enabled_provider not in {"all", "quotex", "pocket_option"}:
            raise RuntimeError("BROKER_PROVIDER must be all, quotex, or pocket_option")

    @staticmethod
    def configured(broker: str) -> bool:
        if broker == "quotex":
            demo_only = os.getenv("QX_IS_DEMO", "").strip().lower() in {"1", "true", "yes", "on"}
            return bool(
                demo_only
                and os.getenv("QX_EMAIL", "").strip()
                and os.getenv("QX_PASSWORD", "").strip()
            )
        if broker == "pocket_option":
            demo_only = os.getenv("PO_IS_DEMO", "true").strip().lower() in {"1", "true", "yes", "on"}
            region = os.getenv("PO_REGION", "wss://demo-api-eu.po.market").strip().lower()
            return bool(
                demo_only
                and region.startswith("wss://demo-api-")
                and region.endswith(".po.market")
                and os.getenv("PO_SESSION", "").strip()
                and os.getenv("PO_UID", "").strip()
            )
        return False

    def status(self, broker: str) -> str:
        if broker in self._locks and self.enabled_provider not in {"all", broker}:
            return "DISCONNECTED"
        return self._states.get(broker, "NOT_VERIFIED")

    async def get(self, broker: str) -> Any | None:
        if broker not in self._locks:
            return None
        if self.enabled_provider not in {"all", broker}:
            self._states[broker] = "DISCONNECTED"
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

    async def invalidate(self, broker: str) -> None:
        """Discard a failed provider session so the next request reconnects cleanly."""
        if broker not in self._locks:
            return
        async with self._locks[broker]:
            provider = self._providers.pop(broker, None)
            if provider is not None:
                try:
                    await provider.close()
                except Exception:
                    pass
            self._states[broker] = "DISCONNECTED"

    async def close(self) -> None:
        for broker, provider in list(self._providers.items()):
            try:
                await provider.close()
            finally:
                self._states[broker] = "DISCONNECTED"
        self._providers.clear()


registry = ProviderRegistry()
