
"use strict";

/*
 * SUPER ONE X — Public Market Data Providers
 * Provider adapters only. No broker execution.
 * Only use data from supported, verified public endpoints.
 */

const SUPER_ONE_PROVIDERS = (() => {
  const COINBASE_REST = "https://api.exchange.coinbase.com";
  const COINBASE_WS = "wss://advanced-trade-ws.coinbase.com";
  const BINANCE_REST = "https://data-api.binance.vision";
  const BINANCE_WS = "wss://data-stream.binance.vision:443/ws/";

  const BINANCE_INTERVALS = new Set([
    "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"
  ]);

  function normalizeCandle({
    provider,
    instrument,
    timeframe,
    timestamp,
    open,
    high,
    low,
    close,
    volume
  }) {
    const values = [open, high, low, close, volume].map(Number);

    if (
      !Number.isFinite(Number(timestamp)) ||
      values.some((value) => !Number.isFinite(value)) ||
      values[0] <= 0 ||
      values[1] < Math.max(values[0], values[3]) ||
      values[2] > Math.min(values[0], values[3]) ||
      values[4] < 0
    ) {
      throw new Error("Invalid candle received from " + provider);
    }

    return {
      provider,
      instrument,
      timeframe,
      timestamp: Number(timestamp),
      open: values[0],
      high: values[1],
      low: values[2],
      close: values[3],
      volume: values[4],
      receivedAt: Date.now()
    };
  }

  async function requestJSON(url) {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error("Provider HTTP " + response.status);
    }

    return response.json();
  }

  const Binance = {
    id: "binance",
    name: "Binance Public Market Data",

    async getProducts() {
      const data = await requestJSON(
        BINANCE_REST + "/api/v3/exchangeInfo?permissions=SPOT"
      );

      if (!Array.isArray(data.symbols)) {
        throw new Error("Invalid Binance product catalogue");
      }

      return data.symbols
        .filter((item) =>
          item.status === "TRADING" &&
          item.quoteAsset === "USDT" &&
          item.isSpotTradingAllowed !== false
        )
        .map((item) => ({
          provider: "binance",
          instrument: item.symbol,
          baseAsset: item.baseAsset,
          quoteAsset: item.quoteAsset
        }));
    },

    async getCandles(instrument, timeframe = "1m", limit = 200) {
      if (!BINANCE_INTERVALS.has(timeframe)) {
        throw new Error("Unsupported Binance timeframe: " + timeframe);
      }

      const url = new URL(BINANCE_REST + "/api/v3/klines");
      url.searchParams.set("symbol", instrument);
      url.searchParams.set("interval", timeframe);
      url.searchParams.set("limit", String(Math.min(1000, Math.max(1, limit))));

      const rows = await requestJSON(url.toString());

      if (!Array.isArray(rows)) {
        throw new Error("Invalid Binance candle response");
      }

      return rows.map((row) => normalizeCandle({
        provider: "binance",
        instrument,
        timeframe,
        timestamp: row[0],
        open: row[1],
        high: row[2],
        low: row[3],
        close: row[4],
        volume: row[5]
      }));
    },

    createCandleSocket(instrument, timeframe, callbacks = {}) {
      if (!BINANCE_INTERVALS.has(timeframe)) {
        throw new Error("Unsupported Binance WebSocket timeframe");
      }

      const stream =
        instrument.toLowerCase() + "@kline_" + timeframe;

      const socket = new WebSocket(BINANCE_WS + stream);

      socket.addEventListener("open", () => {
        callbacks.onStatus?.("LIVE");
      });

      socket.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(event.data);
          if (!message.k) return;

          const k = message.k;

          callbacks.onCandle?.({
            ...normalizeCandle({
              provider: "binance",
              instrument,
              timeframe,
              timestamp: k.t,
              open: k.o,
              high: k.h,
              low: k.l,
              close: k.c,
              volume: k.v
            }),
            closed: Boolean(k.x),
            closeTime: Number(k.T)
          });
        } catch (error) {
          callbacks.onError?.(error);
        }
      });

      socket.addEventListener("error", () => {
        callbacks.onStatus?.("ERROR");
      });

      socket.addEventListener("close", () => {
        callbacks.onStatus?.("DISCONNECTED");
      });

      return socket;
    }
  };

  const Coinbase = {
    id: "coinbase",
    name: "Coinbase Public Market Data",

    async getProducts() {
      const data = await requestJSON(
        COINBASE_REST + "/api/v3/brokerage/market/products"
      );

      if (!Array.isArray(data.products)) {
        throw new Error("Coinbase product catalogue unavailable");
      }

      return data.products
        .filter((item) =>
          item.product_type === "SPOT" &&
          item.status === "online" &&
          item.quote_currency_id === "USDT"
        )
        .map((item) => ({
          provider: "coinbase",
          instrument: item.product_id,
          baseAsset: item.base_currency_id,
          quoteAsset: item.quote_currency_id
        }));
    },

    async getCandles(instrument, granularity = 60, limit = 200) {
      const allowed = new Set([60, 300, 900, 3600, 21600, 86400]);

      if (!allowed.has(Number(granularity))) {
        throw new Error("Unsupported Coinbase candle granularity");
      }

      const end = new Date();
      const start = new Date(end.getTime() - Number(granularity) * Math.min(300, limit) * 1000);

      const url = new URL(
        COINBASE_REST +
        "/api/v3/brokerage/market/products/" +
        encodeURIComponent(instrument) +
        "/candles"
      );

      url.searchParams.set("start", String(Math.floor(start.getTime() / 1000)));
      url.searchParams.set("end", String(Math.floor(end.getTime() / 1000)));
      url.searchParams.set("granularity", String(granularity));
      url.searchParams.set("limit", String(Math.min(350, limit)));

      const data = await requestJSON(url.toString());

      if (!Array.isArray(data.candles)) {
        throw new Error("Coinbase candle response unavailable");
      }

      return data.candles
        .map((row) => normalizeCandle({
          provider: "coinbase",
          instrument,
          timeframe: String(granularity) + "s",
          timestamp: Number(row.start) * 1000,
          open: row.open,
          high: row.high,
          low: row.low,
          close: row.close,
          volume: row.volume
        }))
        .sort((a, b) => a.timestamp - b.timestamp);
    },

    createTickerSocket(instrument, callbacks = {}) {
      const socket = new WebSocket(COINBASE_WS);

      socket.addEventListener("open", () => {
        socket.send(JSON.stringify({
          type: "subscribe",
          product_ids: [instrument],
          channel: "ticker"
        }));

        callbacks.onStatus?.("LIVE");
      });

      socket.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.channel !== "ticker" || !Array.isArray(message.events)) {
            return;
          }

          for (const item of message.events) {
            for (const ticker of item.tickers || []) {
              callbacks.onTicker?.({
                provider: "coinbase",
                instrument: ticker.product_id,
                price: Number(ticker.price),
                timestamp: Date.now(),
                receivedAt: Date.now()
              });
            }
          }
        } catch (error) {
          callbacks.onError?.(error);
        }
      });

      socket.addEventListener("error", () => {
        callbacks.onStatus?.("ERROR");
      });

      socket.addEventListener("close", () => {
        callbacks.onStatus?.("DISCONNECTED");
      });

      return socket;
    }
  };

  return Object.freeze({
    Binance,
    Coinbase,
    normalizeCandle
  });
})();

window.SUPER_ONE_PROVIDERS = SUPER_ONE_PROVIDERS;
