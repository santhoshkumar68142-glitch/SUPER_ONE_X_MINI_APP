"use strict";

/*
 * SUPER ONE X — Expiry-aware historical binary-direction backtest.
 * Signals use completed history only; entry is the next candle open.
 * Exit is the exact candle close at the selected binary expiry.
 * This is a candle-price simulation, not a broker payout simulation.
 */

(() => {
  const SUPPORTED_EXPIRIES = Object.freeze([60, 120, 180, 300, 600]);

  function evaluateDirection(direction, candle) {
    const entryPrice = Number.isFinite(candle?.entryPrice)
      ? candle.entryPrice
      : candle?.open;
    if (!candle || !Number.isFinite(entryPrice) || entryPrice <= 0 ||
        !Number.isFinite(candle.close) || candle.close <= 0) {
      return "INVALID";
    }
    if (candle.close === entryPrice) return "DRAW";
    if (direction === "CALL") return candle.close > entryPrice ? "WIN" : "LOSS";
    if (direction === "PUT") return candle.close < entryPrice ? "WIN" : "LOSS";
    return "SKIP";
  }

  function run(input, options = {}) {
    if (!Array.isArray(input)) {
      throw new TypeError("Backtest candles must be an array.");
    }

    const expirySeconds = Number(options.expirySeconds ?? 60);
    const timeframeSeconds = Number(options.timeframeSeconds ?? 60);
    if (!SUPPORTED_EXPIRIES.includes(expirySeconds)) {
      throw new RangeError("Unsupported binary expiry. Choose 1, 2, 3, 5 or 10 minutes.");
    }
    if (!Number.isInteger(timeframeSeconds) || timeframeSeconds <= 0 ||
        expirySeconds % timeframeSeconds !== 0) {
      throw new RangeError("Selected timeframe cannot represent this expiry exactly. Choose a compatible timeframe or expiry.");
    }

    const now = Date.now();
    const candles = input.filter(candle =>
      candle &&
      Number.isFinite(candle.time) &&
      Number.isFinite(candle.open) && candle.open > 0 &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close) && candle.close > 0 &&
      Number.isFinite(candle.volume) &&
      Number.isFinite(candle.closeTime) &&
      candle.closeTime < now
    ).sort((a, b) => a.time - b.time);

    const scanner = typeof window !== "undefined"
      ? window.SUPER_ONE_SCANNER
      : null;
    const analyse = options.analyse || scanner?.analyseCandles;
    if (typeof analyse !== "function") {
      throw new Error("Signal analysis engine is unavailable.");
    }

    const expirySteps = expirySeconds / timeframeSeconds;
    const trades = [];
    for (let index = 39; index + expirySteps < candles.length; index += 1) {
      const history = candles.slice(0, index + 1);
      const analysis = analyse(history);
      if (!analysis || !["CALL", "PUT"].includes(analysis.direction)) continue;

      const signalCandle = candles[index];
      const entryCandle = candles[index + 1];
      const exitCandle = candles[index + expirySteps];
      const expectedEntryTime = signalCandle.time + timeframeSeconds;
      const expectedExitTime = expectedEntryTime + expirySeconds - timeframeSeconds;

      // Do not bridge missing candles or silently settle at a later candle.
      if (entryCandle.time !== expectedEntryTime ||
          exitCandle.time !== expectedExitTime) continue;

      const result = evaluateDirection(analysis.direction, {
        entryPrice: entryCandle.open,
        close: exitCandle.close
      });
      if (result === "INVALID" || result === "SKIP") continue;

      trades.push({
        signalTime: signalCandle.time,
        entryTime: entryCandle.time,
        exitTime: exitCandle.time + timeframeSeconds,
        direction: analysis.direction,
        modelScore: Number(analysis.score) || 0,
        entryPrice: entryCandle.open,
        exitPrice: exitCandle.close,
        expirySeconds,
        timeframeSeconds,
        result
      });
    }

    const wins = trades.filter(trade => trade.result === "WIN").length;
    const losses = trades.filter(trade => trade.result === "LOSS").length;
    const draws = trades.filter(trade => trade.result === "DRAW").length;
    const decisive = wins + losses;

    return {
      strategy: "EMA9 / EMA21 + RSI14 + volume",
      source: "Binance Public Spot historical candles",
      candlesTested: candles.length,
      expirySeconds,
      timeframeSeconds,
      totalSignals: trades.length,
      wins,
      losses,
      draws,
      winRate: decisive ? Number(((wins / decisive) * 100).toFixed(2)) : null,
      trades: (options.includeAllTrades === true ? trades : trades.slice(-50)).slice().reverse(),
      note: "Entry simulated at the next candle open; outcome measured against the exact candle close at " +
        (expirySeconds / 60) + "-minute expiry. Missing expiry candles are skipped. Excludes broker payout, fees, spread, slippage, execution and out-of-sample validation."
    };
  }

  const api = Object.freeze({ SUPPORTED_EXPIRIES, run, evaluateDirection });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.SUPER_ONE_BACKTEST = api;
})();
