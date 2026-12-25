"use strict";
(() => {
  const EXPIRIES = Object.freeze([60, 120, 180, 300, 600]);

  function validateSignal({
    analysis = {}, feedStatus = "STALE", feedAgeMs = Infinity,
    candleCount = 0, mtfConfirmed = false, minimumScore = 60,
    candle = null, expirySeconds = 60, timeframeSeconds = 60
  } = {}) {
    const reasons = [];
    const score = Number(analysis.score);
    const threshold = Number(minimumScore);
    if (!["CALL", "PUT"].includes(analysis.direction)) reasons.push("No directional setup");
    if (!Number.isFinite(score) || score < 0 || score > 100 || !Number.isFinite(threshold) || score < threshold) reasons.push("Model score is invalid or below threshold");
    if (feedStatus !== "LIVE") reasons.push("Fresh live feed is required");
    if (!Number.isFinite(feedAgeMs) || feedAgeMs < 0 || feedAgeMs > 15000) reasons.push("Feed is stale");
    if (!Number.isInteger(candleCount) || candleCount < 50) reasons.push("At least 50 completed candles are required");
    if (mtfConfirmed !== true) reasons.push("Matching multi-timeframe confirmation is required");
    if (!candle || candle.closed !== true || !Number.isFinite(candle.time) || !Number.isFinite(candle.close)) reasons.push("A valid completed signal candle is required");
    if (!EXPIRIES.includes(expirySeconds)) reasons.push("Unsupported binary expiry");
    if (!Number.isInteger(timeframeSeconds) || timeframeSeconds < 1 || expirySeconds % timeframeSeconds !== 0) reasons.push("Selected chart timeframe cannot represent this expiry exactly");
    return { approved: reasons.length === 0, reasons, reason: reasons.length ? reasons.join(". ") + "." : "Paper signal gates passed." };
  }

  function createSignal({ id, symbol, timeframe, direction, score, candle, expirySeconds, timeframeSeconds }) {
    if (!id || !symbol || !timeframe || !candle || !Number.isFinite(candle.time)) return null;
    const entryTimeMs = candle.time * 1000 + timeframeSeconds * 1000;
    return {
      id, time: candle.time, symbol, timeframe, direction, score,
      signalPrice: candle.close, entryTimeMs,
      targetCloseTimeMs: entryTimeMs + expirySeconds * 1000,
      expirySeconds, timeframeSeconds, entryPrice: null,
      status: "WAITING_ENTRY", result: "PENDING"
    };
  }

  function activateSignal(signal, candle) {
    if (!signal || signal.status !== "WAITING_ENTRY" || !candle ||
        signal.symbol !== candle.symbol || signal.timeframe !== candle.timeframe ||
        candle.closed === true || !Number.isFinite(candle.time) || !Number.isFinite(candle.open)) return signal;
    const startMs = candle.time * 1000;
    if (startMs < signal.entryTimeMs) return signal;
    if (startMs > signal.entryTimeMs) return { ...signal, status: "CANCELLED", result: "CANCELLED", cancelReason: "Next candle open was missed." };
    return { ...signal, entryPrice: candle.open, status: "ACTIVE" };
  }

  function evaluateSignal(signal, candle) {
    if (!signal || signal.status !== "ACTIVE" || !candle ||
        signal.symbol !== candle.symbol || signal.timeframe !== candle.timeframe ||
        candle.closed !== true || !Number.isFinite(candle.time) || !Number.isFinite(candle.close)) {
      return { signal, completed: false };
    }
    const candleEndMs = candle.time * 1000 + signal.timeframeSeconds * 1000;
    if (candleEndMs < signal.targetCloseTimeMs) return { signal, completed: false };
    if (candleEndMs !== signal.targetCloseTimeMs) {
      const cancelled = { ...signal, status: "CANCELLED", result: "CANCELLED", cancelReason: "Exact expiry candle was not available." };
      return { signal: cancelled, completed: true };
    }
    let result = "DRAW";
    if (signal.direction === "CALL" && candle.close > signal.entryPrice) result = "WIN";
    else if (signal.direction === "PUT" && candle.close < signal.entryPrice) result = "WIN";
    else if (candle.close !== signal.entryPrice) result = "LOSS";
    return { signal: { ...signal, status: "SETTLED", result, exitPrice: candle.close, exitTime: candle.time }, completed: true };
  }

  const api = Object.freeze({ EXPIRIES, validateSignal, createSignal, activateSignal, evaluateSignal });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.SUPER_ONE_PAPER_TRACKER = api;
})();
