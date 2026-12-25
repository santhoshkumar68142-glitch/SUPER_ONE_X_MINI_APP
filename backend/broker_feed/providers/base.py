"""Provider contracts. No order or account mutation methods belong here."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class ReadOnlyBrokerProvider(ABC):
    broker: str

    @abstractmethod
    async def get_catalogue(self, book: str) -> list[dict[str, Any]]:
        """Return only instruments reported by the connected broker."""

    @abstractmethod
    async def get_candles(
        self, symbol: str, timeframe: str, limit: int
    ) -> list[dict[str, Any]]:
        """Return validated broker-native candles."""

    @abstractmethod
    async def close(self) -> None:
        """Close provider sockets and release session resources."""
