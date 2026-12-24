
"use strict";

/*
 * SUPER ONE X — Public Market Data Providers
 * Public market data only. No broker execution.
 */

const SUPER_ONE_PROVIDERS = (() => {
  const BINANCE_REST = "https://data-api.binance.vision";
  const BINANCE_WS = "wss://data-stream.binance.vision:443/ws/";

  const COINBASE_REST = "https://api.exchange.coinbase.com";
  const COINBASE_WS = "wss://ws-feed.exchange.coinbase.com";

  const BINANCE_INTERVALS = new Set([
    "1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"
  ]);

  const COINBASE_GRANULARITIES = new Set([
    60, 300, 900, 3600, 21600, 86400
  ]);

  function normalizeCandle(data) {
    const values = [
      data.open, data.high, data.low, data.close, data.volume
    ].map(Number);

    if (
      !Number.isFinite(Number(data.timestamp)) ||
      values.some(value => !Number.isFinite(value)) ||
      values[0] <= 0 ||
      values[1] < Math.max(values[0], values[3]) ||
      values[2] > Math.min(values[0], values[3]) ||
      values[4] < 0
    ) {
      throw new Error("Invalid candle from " + data.provider);
    }

    return {
      provider: data.provider,
      instrument: data.instrument,
      timeframe: data.timeframe,
      timestamp: Number(data.timestamp),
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
        .filter(item =>
          item.status === "TRADING" &&
          item.quoteAsset === "USDT" &&
          item.isSpotTradingAllowed !== false
        )
        .map(item => ({
          provider: "binance",
          instrument: item.symbol,
          baseAsset: item.baseAsset,
          quoteAsset: item.quoteAsset
        }));
    },

    async getCandles(instrument, timeframe = "1m", limit = 200) {
      if (!BINANCE_INTERVALS.has(timeframe)) {
        throw new Error("Unsupported Binance timeframe");
      }

      const url = new URL(BINANCE_REST + "/api/v3/klines");
      url.searchParams.set("symbol", instrument);
      url.searchParams.set("interval", timeframe);
      url.searchParams.set(
        "limit",
        String(Math.min(1000, Math.max(1, limit)))
      );

      const rows = await requestJSON(url.toString());

      if (!Array.isArray(rows)) {
        throw new Error("Invalid Binance candle response");
      }

      return rows.map(row => normalizeCandle({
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
        callbacks.onStatus?.("CONNECTED");
      });

      socket.addEventListener("message", event => {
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
    name: "Coinbase Exchange Public Market Data",

    async getProducts() {
      const data = await requestJSON(
        COINBASE_REST + "/products"
      );

      if (!Array.isArray(data)) {
        throw new Error("Invalid Coinbase product catalogue");
      }

      return data
        .filter(item =>
          item.status === "online" &&
          item.quote_currency === "USDT" &&
          item.trading_disabled !== true
        )
        .map(item => ({
          provider: "coinbase",
          instrument: item.id,
          baseAsset: item.base_currency,
          quoteAsset: item.quote_currency
        }));
    },

    async getCandles(instrument, granularity = 60, limit = 200) {
      granularity = Number(granularity);

      if (!COINBASE_GRANULARITIES.has(granularity)) {
        throw new Error("Unsupported Coinbase granularity");
      }

      const safeLimit = Math.min(300, Math.max(1, Number(limit) || 200));
      const end = Math.floor(Date.now() / 1000);
      const start = end - granularity * safeLimit;

      const url = new URL(
        COINBASE_REST +
        "/products/" +
        encodeURIComponent(instrument) +
        "/candles"
      );

      url.searchParams.set("start", new Date(start * 1000).toISOString());
      url.searchParams.set("end", new Date(end * 1000).toISOString());
      url.searchParams.set("granularity", String(granularity));

      const rows = await requestJSON(url.toString());

      if (!Array.isArray(rows)) {
        throw new Error("Invalid Coinbase candle response");
      }

      return rows.map(row => normalizeCandle({
        provider: "coinbase",
        instrument,
        timeframe: granularity + "s",
        timestamp: Number(row[0]) * 1000,
        low: row[1],
        high: row[2],
        open: row[3],
        close: row[4],
        volume: row[5]
      })).sort((a, b) => a.timestamp - b.timestamp);
    },

    createTickerSocket(instrument, callbacks = {}) {
      const socket = new WebSocket(COINBASE_WS);

      socket.addEventListener("open", () => {
        socket.send(JSON.stringify({
          type: "subscribe",
          product_ids: [instrument],
          channels: ["ticker", "heartbeat"]
        }));
      });

      socket.addEventListener("message", event => {
        try {
          const message = JSON.parse(event.data);

          if (
            message.type === "ticker" &&
            message.product_id === instrument
          ) {
            callbacks.onTicker?.({
              provider: "coinbase",
              instrument,
              price: Number(message.price),
              timestamp: message.time
                ? Date.parse(message.time)
                : Date.now(),
              receivedAt: Date.now()
            });
          }

          if (message.type === "subscriptions") {
            callbacks.onStatus?.("LIVE");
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
