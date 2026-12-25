"use strict";

const SUPER_ONE_DATA_HEALTH = (() => {
  function evaluate({
    candles = [],
    timeframeMs = 60000,
    feedStatus = "OFFLINE",
    lastMessageTime = null,
    now = Date.now(),
    staleAfterMs = 15000
  } = {}) {
    const issues = [];
    const rows = Array.isArray(candles) ? candles : [];
    const validInterval = Number.isFinite(timeframeMs) && timeframeMs > 0;
    let invalidCount = 0;
    let duplicateCount = 0;
    let outOfOrderCount = 0;
    let gapCount = 0;
    let previousTime = null;

    for (const candle of rows) {
      const time = Number(candle?.time);
      const values = [candle?.open, candle?.high, candle?.low, candle?.close, candle?.volume].map(Number);
      const [open, high, low, close, volume] = values;
      const valid = Number.isFinite(time) && time > 0 &&
        values.every(Number.isFinite) && open > 0 &&
        high >= Math.max(open, close) &&
        low <= Math.min(open, close) &&
        low > 0 && volume >= 0;
      if (!valid) {
        invalidCount++;
        continue;
      }
      if (previousTime !== null) {
        const delta = time - previousTime;
        if (delta === 0) duplicateCount++;
        else if (delta < 0) outOfOrderCount++;
        else if (validInterval && delta > timeframeMs / 1000 * 1.5) {
          gapCount += Math.max(1, Math.round(delta / (timeframeMs / 1000)) - 1);
        }
      }
      previousTime = time;
    }

    if (invalidCount) issues.push(invalidCount + " invalid candle(s)");
    if (duplicateCount) issues.push(duplicateCount + " duplicate timestamp(s)");
    if (outOfOrderCount) issues.push(outOfOrderCount + " out-of-order candle(s)");
    if (gapCount) issues.push(gapCount + " candle interval gap(s)");

    const completedCandles = rows.filter(candle => candle?.closed === true).length;
    const ageMs = Number.isFinite(lastMessageTime) ? Math.max(0, now - lastMessageTime) : null;
    const freshness = ageMs === null ? "NO LIVE UPDATE" :
      Math.round(ageMs / 1000) + "s ago";
    const source = String(feedStatus).toUpperCase();
    let status = "OFFLINE";

    if (source === "SNAPSHOT") status = "SNAPSHOT";
    else if (source === "LIVE" && (ageMs === null || ageMs > staleAfterMs)) status = "STALE";
    else if (source === "LIVE" && (invalidCount || duplicateCount || outOfOrderCount || gapCount)) status = "DEGRADED";
    else if (source === "LIVE") status = "HEALTHY";
    else if (source === "CONNECTING") status = "CONNECTING";

    if (status === "SNAPSHOT") issues.unshift("REST snapshot only; live stream unavailable");
    if (status === "STALE") issues.unshift("Live stream update is stale");
    if (status === "OFFLINE" && !issues.length) issues.push("No verified live stream");
    if (status === "HEALTHY" && !rows.length) status = "DEGRADED";

    return Object.freeze({
      status,
      freshness,
      ageMs,
      totalCandles: rows.length,
      completedCandles,
      invalidCount,
      duplicateCount,
      outOfOrderCount,
      gapCount,
      issues: Object.freeze(issues)
    });
  }

  return Object.freeze({ evaluate });
})();

if (typeof window !== "undefined") window.SUPER_ONE_DATA_HEALTH = SUPER_ONE_DATA_HEALTH;
if (typeof module !== "undefined" && module.exports) module.exports = SUPER_ONE_DATA_HEALTH;
