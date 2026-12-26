"use strict";

/*
 * SiftingIO Forex adapter.
 * The API key stays in the Cloudflare Worker secret; the browser never receives it.
 * Only currency-vs-currency pairs are exposed. Metal and non-FX products are rejected.
 */
(() => {
  const TIMEFRAMES = Object.freeze(["1m", "5m", "15m", "30m", "1h", "1d"]);
  const DURATIONS = Object.freeze({
    "1m": 60000, "5m": 300000, "15m": 900000,
    "30m": 1800000, "1h": 3600000, "1d": 86400000
  });
  const CURRENCIES = new Set(("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL").split(" "));
  const SYMBOLS = Object.freeze([
    "EURUSD","USDJPY","GBPUSD","AUDUSD","USDCAD","USDCHF","NZDUSD",
    "EURJPY","EURGBP","GBPJPY","EURAUD","AUDJPY","EURCHF","GBPCHF",
    "CHFJPY","AUDCAD","EURCAD","CADJPY","GBPCAD","NZDJPY"
  ]);
  const workerBase = () => window.location.origin;
  const initData = () => String(window.Telegram?.WebApp?.initData || "");
  const durationFor = timeframe => DURATIONS[timeframe] || 0;
  let productsCache = null;
  let productsCacheAt = 0;

  function isForexSymbol(value) {
    const symbol = String(value || "").toUpperCase().replace(/[^A-Z]/g, "");
    if (symbol.length !== 6) return false;
    const base = symbol.slice(0, 3), quote = symbol.slice(3, 6);
    return base !== quote && CURRENCIES.has(base) && CURRENCIES.has(quote);
  }

  async function request(path, options = {}) {
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");
    headers.set("X-Telegram-Init-Data", initData());
    const response = await fetch(workerBase() + path, {
      ...options, headers, cache: "no-store"
    });
    let data = null;
    try { data = await response.json(); } catch {}
    if (!response.ok) {
      throw new Error(data?.message || data?.error || "Forex data request failed (HTTP " + response.status + ").");
    }
    return data;
  }

  async function getProducts(force = false) {
    if (!force && productsCache && Date.now() - productsCacheAt < 900000) return productsCache;
    await request("/market-data/v1/last/quote/forex/EURUSD");
    productsCache = SYMBOLS.filter(isForexSymbol).map(id => ({
      id, provider: "siftingio", type: "Forex", name: id.slice(0, 3) + "/" + id.slice(3)
    }));
    productsCacheAt = Date.now();
    return productsCache;
  }

  async function getCandles(symbol, interval = "1m", limit = 200) {
    const pair = String(symbol || "").toUpperCase();
    if (!isForexSymbol(pair)) throw new Error("Only six-letter Forex currency pairs are supported.");
    if (!TIMEFRAMES.includes(interval)) throw new Error("Unsupported SiftingIO Forex timeframe: " + interval);
    const count = Math.max(50, Math.min(2000, Number(limit) || 200));
    const lookbackDays = ({
      "1m": 4, "5m": 12, "15m": 35, "30m": 65, "1h": 190, "1d": 750
    })[interval];
    const end = new Date();
    const start = new Date(end.getTime() - lookbackDays * 86400000);
    const params = new URLSearchParams({
      start: start.toISOString(),
      end: end.toISOString(),
      interval,
      order: "desc",
      limit: String(count)
    });
    const payload = await request("/market-data/v1/hist/forex/" + pair + "/bars?" + params.toString());
    if (payload?.meta?.symbol && String(payload.meta.symbol).toUpperCase() !== pair) {
      throw new Error("Provider returned candles for a different Forex pair.");
    }
    if (payload?.meta?.interval && payload.meta.interval !== interval) {
      throw new Error("Provider returned a different candle timeframe.");
    }
    const duration = durationFor(interval);
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const candles = rows.map(row => {
      const timestamp = Number(row.t);
      const open = Number(row.o), high = Number(row.h), low = Number(row.l), close = Number(row.c);
      if (!Number.isFinite(timestamp) || timestamp <= 0 ||
          ![open, high, low, close].every(Number.isFinite) ||
          open <= 0 || low <= 0 || high < Math.max(open, close) || low > Math.min(open, close)) return null;
      return {
        provider: "siftingio", instrument: pair, timeframe: interval,
        timestamp, time: Math.floor(timestamp / 1000),
        open, high, low, close, volume: Number(row.v) || 0,
        closed: timestamp + duration <= Date.now(), backfilled: true
      };
    }).filter(Boolean).sort((a, b) => a.timestamp - b.timestamp);
    const unique = [];
    for (const candle of candles) {
      if (!unique.length || candle.timestamp > unique[unique.length - 1].timestamp) unique.push(candle);
    }
    if (!unique.length) throw new Error("No valid " + interval + " Forex candles returned for " + pair + ".");
    return unique;
  }

  function createTickerSocket(symbol, timeframe = "1m", callbacks = {}) {
    const pair = String(symbol || "").toUpperCase();
    if (!isForexSymbol(pair)) throw new Error("Only Forex currency pairs can be streamed.");
    if (!TIMEFRAMES.includes(timeframe)) throw new Error("Unsupported Forex stream timeframe: " + timeframe);
    let stopped = false, socket = null, heartbeat = null;
    const handle = {
      close() {
        stopped = true;
        if (heartbeat) clearInterval(heartbeat);
        if (socket) {
          socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
          try { socket.close(1000, "Pair changed"); } catch {}
        }
      }
    };

    (async () => {
      try {
        callbacks.onStatus?.("CONNECTING");
        const ticket = await request("/market-ticket", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ symbol: pair })
        });
        if (stopped) return;
        const scheme = window.location.protocol === "https:" ? "wss:" : "ws:";
        const url = scheme + "//" + window.location.host + "/market-stream?ticket=" + encodeURIComponent(ticket.ticket);
        socket = new WebSocket(url);
        socket.onopen = () => {
          if (stopped) return;
          heartbeat = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ op: "ping" }));
          }, 60000);
        };
        socket.onmessage = event => {
          if (stopped) return;
          let frame;
          try { frame = JSON.parse(event.data); } catch { return; }
          if (frame.f === "status" && frame.status === "CONNECTED") {
            callbacks.onStatus?.("CONNECTED");
            return;
          }
          if (frame.f === "error") {
            callbacks.onError?.(new Error(frame.message || frame.code || "SiftingIO stream error"));
            return;
          }
          if (frame.f !== "tick" || frame.class !== "fx" || String(frame.s || "").toUpperCase() !== pair) return;
          const bid = Number(frame.b), ask = Number(frame.a);
          const price = Number.isFinite(bid) && bid > 0 && Number.isFinite(ask) && ask >= bid
            ? (bid + ask) / 2 : Number(frame.p);
          const timestamp = Number(frame.t);
          if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(timestamp)) return;
          const age = Date.now() - timestamp;
          if (age < -5000 || age > 15000) {
            callbacks.onStatus?.("STALE");
            return;
          }
          callbacks.onTick?.({
            provider: "siftingio", symbol: pair, price,
            bid: Number.isFinite(bid) ? bid : null,
            ask: Number.isFinite(ask) ? ask : null,
            timestamp, stale: false, quoteAgeSeconds: Math.max(0, age / 1000)
          });
        };
        socket.onerror = () => callbacks.onError?.(new Error("SiftingIO WebSocket transport error."));
        socket.onclose = event => {
          if (heartbeat) clearInterval(heartbeat);
          heartbeat = null;
          if (!stopped) callbacks.onStatus?.("DISCONNECTED", event.reason || "Stream closed");
        };
      } catch (error) {
        if (!stopped) {
          callbacks.onStatus?.("ERROR", error);
          callbacks.onError?.(error);
        }
      }
    })();
    return handle;
  }

  window.SUPER_ONE_FOREX_PROVIDER = Object.freeze({
    id: "siftingio", name: "SiftingIO Forex data",
    TIMEFRAMES, getProducts, getCandles, createTickerSocket, isForexSymbol
  });
})();
