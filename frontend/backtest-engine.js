"use strict";

/*
 * SUPER ONE X — Historical directional backtest
 *
 * Uses completed Binance Spot candles and the existing transparent
 * EMA/RSI/volume rule model. Entry is simulated at the next candle open;
 * result is evaluated at that candle close.
 *
 * This is not a binary broker payout simulation. Fees, spread, slippage,
 * broker execution and out-of-sample validation are not modelled.
 */

(() => {
  function evaluateDirection(direction, candle) {
    if (!candle || !Number.isFinite(candle.open) || !Number.isFinite(candle.close)) {
      return "INVALID";
    }
    if (candle.close === candle.open) return "DRAW";
    if (direction === "CALL") return candle.close > candle.open ? "WIN" : "LOSS";
    if (direction === "PUT") return candle.close < candle.open ? "WIN" : "LOSS";
    return "SKIP";
  }

  function run(input, options = {}) {
    if (!Array.isArray(input)) {
      throw new TypeError("Backtest candles must be an array.");
    }

    const now = Date.now();
    const candles = input.filter(candle =>
      candle &&
      Number.isFinite(candle.open) &&
      Number.isFinite(candle.high) &&
      Number.isFinite(candle.low) &&
      Number.isFinite(candle.close) &&
      Number.isFinite(candle.volume) &&
      Number.isFinite(candle.closeTime) &&
      candle.closeTime < now
    );

    const scanner = typeof window !== "undefined"
      ? window.SUPER_ONE_SCANNER
      : null;
    const analyse = options.analyse || scanner?.analyseCandles;

    if (typeof analyse !== "function") {
      throw new Error("Signal analysis engine is unavailable.");
    }

    const trades = [];
    for (let index = 39; index < candles.length - 1; index += 1) {
      const history = candles.slice(0, index + 1);
      const analysis = analyse(history);
      if (!analysis || !["CALL", "PUT"].includes(analysis.direction)) continue;

      const entryCandle = candles[index + 1];
      const result = evaluateDirection(analysis.direction, entryCandle);
      if (result === "INVALID" || result === "SKIP") continue;

      trades.push({
        signalTime: candles[index].time,
        entryTime: entryCandle.time,
        direction: analysis.direction,
        modelScore: Number(analysis.score) || 0,
        entryPrice: entryCandle.open,
        exitPrice: entryCandle.close,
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
      totalSignals: trades.length,
      wins,
      losses,
      draws,
      winRate: decisive ? Number(((wins / decisive) * 100).toFixed(2)) : null,
      trades: trades.slice(-50).reverse(),
      note: "Entry simulated at the next candle open; outcome measured at its close. Excludes broker payout, fees, spread, slippage and execution. Historical results are not a guarantee or out-of-sample validation."
    };
  }

  const api = Object.freeze({ run, evaluateDirection });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.SUPER_ONE_BACKTEST = api;
})();
