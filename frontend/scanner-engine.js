"use strict";

/*
 * SUPER ONE X — Multi-pair research scanner
 *
 * Data source: Binance public Spot market data only.
 * Results are spot-market directional research, not broker quotes,
 * binary-market execution signals, or calibrated win probabilities.
 */

(() => {
  const REST_URL = "https://data-api.binance.vision";
  const DEFAULT_LIMIT = 12;
  const CANDLE_LIMIT = 80;
  const REQUEST_CONCURRENCY = 4;

  function calculateEMA(values, period) {
    if (!Array.isArray(values) || values.length < period) return null;
    const multiplier = 2 / (period + 1);
    let ema = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
    for (let index = period; index < values.length; index += 1) {
      ema = values[index] * multiplier + ema * (1 - multiplier);
    }
    return ema;
  }

  function calculateRSI(values, period = 14) {
    if (!Array.isArray(values) || values.length <= period) return null;
    let gains = 0;
    let losses = 0;
    for (let index = values.length - period; index < values.length; index += 1) {
      const change = values[index] - values[index - 1];
      if (change > 0) gains += change;
      else losses += Math.abs(change);
    }
    const averageGain = gains / period;
    const averageLoss = losses / period;
    if (averageLoss === 0) return averageGain === 0 ? 50 : 100;
    const relativeStrength = averageGain / averageLoss;
    return 100 - 100 / (1 + relativeStrength);
  }

  function calculateATRPercent(candles, period = 14) {
    if (!Array.isArray(candles) || candles.length <= period) return null;
    const ranges = [];
    for (let index = candles.length - period; index < candles.length; index += 1) {
      const candle = candles[index];
      const previousClose = candles[index - 1].close;
      ranges.push(Math.max(
        candle.high - candle.low,
        Math.abs(candle.high - previousClose),
        Math.abs(candle.low - previousClose)
      ));
    }
    const atr = ranges.reduce((sum, value) => sum + value, 0) / ranges.length;
    const close = candles[candles.length - 1].close;
    return close > 0 ? (atr / close) * 100 : null;
  }

  function analyseCandles(input) {
    if (!Array.isArray(input)) throw new TypeError("Candles must be an array.");

    const now = Date.now();
    const candles = input.filter(candle =>
      candle &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close) &&
      Number.isFinite(candle.volume) &&
      candle.closeTime < now
    );

    if (candles.length < 40) {
      return {
        direction: "WAIT",
        score: 0,
        suitability: 0,
        rsi: null,
        atrPercent: null,
        reason: "At least 40 completed candles are required."
      };
    }

    const closes = candles.map(candle => candle.close);
    const ema9 = calculateEMA(closes, 9);
    const ema21 = calculateEMA(closes, 21);
    const rsi = calculateRSI(closes, 14);
    const atrPercent = calculateATRPercent(candles, 14);
    const last = candles[candles.length - 1];
    const previous = candles[candles.length - 2];
    const averageVolume = candles.slice(-21, -1)
      .reduce((sum, candle) => sum + candle.volume, 0) / 20;

    if (ema9 === null || ema21 === null || rsi === null || !previous) {
      return {
        direction: "WAIT",
        score: 0,
        suitability: 0,
        rsi,
        atrPercent,
        reason: "Indicator history is incomplete."
      };
    }

    const volumeValid = averageVolume > 0 && last.volume >= averageVolume * 0.5;
    const bullish = ema9 > ema21 &&
      last.close > previous.close &&
      last.close > ema9 &&
      rsi >= 52 && rsi <= 68 &&
      volumeValid;
    const bearish = ema9 < ema21 &&
      last.close < previous.close &&
      last.close < ema9 &&
      rsi >= 32 && rsi <= 48 &&
      volumeValid;

    const trendStrength = Math.abs((ema9 - ema21) / ema21) * 100;
    let direction = "WAIT";
    let score = 0;
    let reason = "Trend, momentum, RSI and volume are not sufficiently aligned.";

    if (bullish) {
      direction = "CALL";
      score = Math.min(75, 55 + Math.min(trendStrength * 4, 10) + Math.min((rsi - 52) * 0.35, 5) + 5);
      reason = "Bullish EMA alignment, momentum, RSI and volume checks passed.";
    } else if (bearish) {
      direction = "PUT";
      score = Math.min(75, 55 + Math.min(trendStrength * 4, 10) + Math.min((48 - rsi) * 0.35, 5) + 5);
      reason = "Bearish EMA alignment, momentum, RSI and volume checks passed.";
    }

    const volatilityScore = atrPercent === null
      ? 0
      : atrPercent >= 0.03 && atrPercent <= 1.5
        ? 15
        : atrPercent > 0 && atrPercent < 2.5
          ? 8
          : 0;
    const suitability = direction === "WAIT"
      ? 0
      : Math.min(100, Math.round(score * 0.8 + volatilityScore));

    return {
      direction,
      score: Math.round(score),
      suitability,
      rsi: Number(rsi.toFixed(2)),
      atrPercent: atrPercent === null ? null : Number(atrPercent.toFixed(4)),
      ema9,
      ema21,
      reason,
      advancedIntel: window.SUPER_ONE_ADVANCED_PATTERNS ? window.SUPER_ONE_ADVANCED_PATTERNS.analyse(candles) : null
    };
  }

  async function fetchJSON(url) {
    const response = await fetch(url, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) throw new Error("Binance HTTP " + response.status);
    return response.json();
  }

  async function mapWithConcurrency(items, limit, mapper) {
    const output = new Array(items.length);
    let cursor = 0;
    async function worker() {
      while (true) {
        const index = cursor;
        cursor += 1;
        if (index >= items.length) return;
        try {
          output[index] = await mapper(items[index], index);
        } catch (error) {
          output[index] = {
            symbol: items[index].symbol,
            timeframe: items[index].timeframe,
            direction: "UNAVAILABLE",
            score: 0,
            suitability: 0,
            reason: error.message || "Candle request failed."
          };
        }
      }
    }
    await Promise.all(Array.from(
      { length: Math.min(limit, items.length) },
      () => worker()
    ));
    return output;
  }

  async function scan(options = {}) {
    const supportedSymbols = Array.isArray(options.supportedSymbols)
      ? new Set(options.supportedSymbols)
      : null;
    const limit = Math.max(1, Math.min(30, Number(options.limit) || DEFAULT_LIMIT));
    const timeframe = options.timeframe || "1m";

    if (supportedSymbols && supportedSymbols.size === 0) {
      throw new Error("No verified Binance Spot instruments are available.");
    }

    const tickers = await fetchJSON(REST_URL + "/api/v3/ticker/24hr");
    if (!Array.isArray(tickers)) throw new Error("Invalid 24-hour ticker response.");

    const candidates = tickers
      .filter(item =>
        typeof item.symbol === "string" &&
        item.symbol.endsWith("USDT") &&
        (!supportedSymbols || supportedSymbols.has(item.symbol)) &&
        Number.isFinite(Number(item.quoteVolume)) &&
        Number(item.quoteVolume) > 0
      )
      .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))
      .slice(0, limit);

    if (!candidates.length) {
      throw new Error("No supported USDT Spot pairs were returned by Binance.");
    }

    const rows = await mapWithConcurrency(candidates, REQUEST_CONCURRENCY, async ticker => {
      const url = new URL(REST_URL + "/api/v3/klines");
      url.searchParams.set("symbol", ticker.symbol);
      url.searchParams.set("interval", timeframe);
      url.searchParams.set("limit", String(CANDLE_LIMIT));
      const raw = await fetchJSON(url.toString());
      if (!Array.isArray(raw)) throw new Error("Invalid candle response.");

      const candles = raw.map(row => ({
        time: Math.floor(Number(row[0]) / 1000),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
        closeTime: Number(row[6])
      }));

      const analysis = analyseCandles(candles);
      return {
        symbol: ticker.symbol,
        quoteVolume: Number(ticker.quoteVolume),
        lastPrice: Number(ticker.lastPrice),
        priceChangePercent: Number(ticker.priceChangePercent),
        timeframe,
        ...analysis,
        source: "BINANCE_SPOT",
        dataStatus: "REST_SNAPSHOT"
      };
    });

    const ranked = rows.sort((a, b) =>
      b.suitability - a.suitability ||
      b.quoteVolume - a.quoteVolume
    );

    return {
      source: "Binance Public Spot REST",
      marketType: "CRYPTO_SPOT_RESEARCH",
      timeframe,
      scanned: candidates.length,
      available: ranked.filter(row => row.direction !== "UNAVAILABLE").length,
      failed: ranked.filter(row => row.direction === "UNAVAILABLE").length,
      scannedAt: Date.now(),
      rows: ranked
    };
  }

  async function analyseSymbolMultiTimeframe(symbol, timeframes = ["1m","5m","15m","1h","4h","1d"]) {
    if (typeof symbol !== "string" || !/^[A-Z0-9]{5,20}$/.test(symbol)) throw new Error("Invalid Binance Spot symbol.");
    const allowed = new Set(["1m","3m","5m","15m","30m","1h","2h","4h","1d"]);
    if (!Array.isArray(timeframes) || !timeframes.length || timeframes.some(t => !allowed.has(t))) throw new Error("Unsupported timeframe.");
    const details = await mapWithConcurrency(timeframes, REQUEST_CONCURRENCY, async timeframe => {
      const url = new URL(REST_URL + "/api/v3/klines");
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("interval", timeframe);
      url.searchParams.set("limit", String(CANDLE_LIMIT));
      const raw = await fetchJSON(url.toString());
      if (!Array.isArray(raw)) throw new Error("Invalid candle response: " + timeframe);
      const candles = raw.map(row => ({time:Math.floor(Number(row[0])/1000),open:Number(row[1]),high:Number(row[2]),low:Number(row[3]),close:Number(row[4]),volume:Number(row[5]),closeTime:Number(row[6])}));
      return {timeframe,...analyseCandles(candles)};
    });
    return {symbol,...combineTimeframeResults(details),timeframes:details,source:"Binance Public Spot REST",dataStatus:"REST_SNAPSHOT",checkedAt:Date.now()};
  }

  function combineTimeframeResults(timeframeResults) {
    const valid = timeframeResults.filter(item =>
      item && item.direction !== "UNAVAILABLE"
    );
    const callCount = valid.filter(item => item.direction === "CALL").length;
    const putCount = valid.filter(item => item.direction === "PUT").length;
    const required = Math.max(4, Math.ceil(valid.length * 0.6));

    let direction = "WAIT";
    if (valid.length >= 4 && callCount >= required) direction = "CALL";
    else if (valid.length >= 4 && putCount >= required) direction = "PUT";

    const aligned = valid.filter(item => item.direction === direction);
    const averageScore = aligned.length
      ? aligned.reduce((sum, item) => sum + item.score, 0) / aligned.length
      : 0;
    const agreement = valid.length
      ? Math.round((aligned.length / valid.length) * 100)
      : 0;

    return {
      direction,
      agreement,
      suitability: direction === "WAIT"
        ? 0
        : Math.min(100, Math.round(averageScore * 0.75 + agreement * 0.25)),
      alignedTimeframes: aligned.map(item => item.timeframe),
      availableTimeframes: valid.length,
      requiredTimeframes: required
    };
  }

  async function scanMultiTimeframe(options = {}) {
    const supportedSymbols = Array.isArray(options.supportedSymbols)
      ? new Set(options.supportedSymbols)
      : null;
    const limit = Math.max(1, Math.min(12, Number(options.limit) || 6));
    const timeframes = Array.isArray(options.timeframes) && options.timeframes.length
      ? options.timeframes
      : ["1m", "5m", "15m", "1h", "4h", "1d"];
    const allowed = new Set(["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "1d"]);

    if (timeframes.some(timeframe => !allowed.has(timeframe))) {
      throw new Error("One or more selected timeframes are not supported by Binance.");
    }

    const tickers = await fetchJSON(REST_URL + "/api/v3/ticker/24hr");
    if (!Array.isArray(tickers)) throw new Error("Invalid 24-hour ticker response.");

    const candidates = tickers
      .filter(item =>
        typeof item.symbol === "string" &&
        item.symbol.endsWith("USDT") &&
        (!supportedSymbols || supportedSymbols.has(item.symbol)) &&
        Number(item.quoteVolume) > 0
      )
      .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))
      .slice(0, limit);

    if (!candidates.length) {
      throw new Error("No supported USDT Spot pairs were returned by Binance.");
    }

    const tasks = candidates.flatMap(ticker =>
      timeframes.map(timeframe => ({
        symbol: ticker.symbol,
        ticker,
        timeframe
      }))
    );

    const timeframeResults = await mapWithConcurrency(
      tasks,
      REQUEST_CONCURRENCY,
      async task => {
        const url = new URL(REST_URL + "/api/v3/klines");
        url.searchParams.set("symbol", task.symbol);
        url.searchParams.set("interval", task.timeframe);
        url.searchParams.set("limit", String(CANDLE_LIMIT));
        const raw = await fetchJSON(url.toString());
        if (!Array.isArray(raw)) throw new Error("Invalid candle response.");

        const candles = raw.map(row => ({
          time: Math.floor(Number(row[0]) / 1000),
          open: Number(row[1]),
          high: Number(row[2]),
          low: Number(row[3]),
          close: Number(row[4]),
          volume: Number(row[5]),
          closeTime: Number(row[6])
        }));

        return {
          symbol: task.symbol,
          timeframe: task.timeframe,
          ...analyseCandles(candles)
        };
      }
    );

    const rows = candidates.map(ticker => {
      const details = timeframeResults.filter(item => item.symbol === ticker.symbol);
      const consensus = combineTimeframeResults(details);
      return {
        symbol: ticker.symbol,
        quoteVolume: Number(ticker.quoteVolume),
        lastPrice: Number(ticker.lastPrice),
        priceChangePercent: Number(ticker.priceChangePercent),
        ...consensus,
        timeframes: details,
        source: "BINANCE_SPOT",
        dataStatus: "REST_SNAPSHOT"
      };
    }).sort((a, b) =>
      b.suitability - a.suitability ||
      b.agreement - a.agreement ||
      b.quoteVolume - a.quoteVolume
    );

    return {
      source: "Binance Public Spot REST",
      marketType: "CRYPTO_SPOT_RESEARCH",
      timeframes,
      scanned: candidates.length,
      scannedAt: Date.now(),
      rows
    };
  }

  const api = Object.freeze({
    scan,
    scanMultiTimeframe,
    analyseSymbolMultiTimeframe,
    combineTimeframeResults,
    analyseCandles,
    calculateEMA,
    calculateRSI,
    calculateATRPercent
  });

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (typeof window !== "undefined") {
    window.SUPER_ONE_SCANNER = api;
  }
})();
