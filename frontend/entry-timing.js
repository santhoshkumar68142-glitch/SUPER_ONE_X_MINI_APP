"use strict";
(() => {
  const VALID_EXPIRIES = new Set([60, 120, 180, 300, 600]);
  function evaluate({
    candleStartMs, nowMs, durationMs, expirySeconds = 60,
    feedStatus = "STALE", direction = "WAIT", score = 0, minimumScore = 60
  } = {}) {
    if (![candleStartMs, nowMs, durationMs].every(Number.isFinite) || durationMs <= 0) {
      return { phase: "NO_DATA", direction: "WAIT", remainingSeconds: null, untilStartSeconds: null, entryAllowed: false, reason: "Valid candle timing is unavailable." };
    }
    const expiry = Number(expirySeconds);
    const validExpiry = VALID_EXPIRIES.has(expiry) ? expiry : 60;
    const threshold = Number(minimumScore);
    const thresholdValid = Number.isFinite(threshold) && threshold >= 0 && threshold <= 100;
    const safeThreshold = thresholdValid ? threshold : 60;
    const startDelta = candleStartMs - nowMs;
    if (startDelta > 0) {
      return { phase: "PREPARING", direction: "WAIT", elapsedSeconds: null, remainingSeconds: null,
        untilStartSeconds: Math.ceil(startDelta / 1000), expirySeconds: validExpiry, entryAllowed: false,
        reason: "The next candle has not opened yet." };
    }
    const elapsedMs = nowMs - candleStartMs;
    if (elapsedMs >= durationMs) {
      return { phase: "EXPIRED", direction: "WAIT", elapsedSeconds: Math.floor(elapsedMs / 1000),
        remainingSeconds: 0, untilStartSeconds: null, expirySeconds: validExpiry, entryAllowed: false,
        reason: "This candle timing window has expired. Wait for a fresh candle." };
    }
    const elapsed = Math.floor(elapsedMs / 1000);
    const remaining = Math.max(0, Math.ceil((candleStartMs + durationMs - nowMs) / 1000));
    let phase = "MONITORING";
    if (elapsedMs < 5000) phase = "ENTRY_WINDOW";
    else if (remaining <= 5) phase = "FINAL_CHECK";
    else if (remaining <= 35) phase = "CHECKPOINT";
    const live = feedStatus === "LIVE";
    const validDirection = direction === "CALL" || direction === "PUT";
    const numericScore = Number(score);
    const validScore = thresholdValid && Number.isFinite(numericScore) && numericScore >= safeThreshold && numericScore <= 100;
    const entryAllowed = live && phase === "ENTRY_WINDOW" && validDirection && validScore;
    const reason = !live ? "Live stream not verified." :
      !validDirection ? "No directional setup is confirmed." :
      phase !== "ENTRY_WINDOW" ? "Wait for the next candle opening window." :
      !validScore ? "Model score is below the configured baseline." :
      "Entry observation window is open; independently verify the binary broker quote.";
    return { phase, elapsedSeconds: elapsed, remainingSeconds: remaining, untilStartSeconds: null,
      expirySeconds: validExpiry, entryAllowed, direction: entryAllowed ? direction : "WAIT", reason };
  }
  window.SUPER_ONE_ENTRY_TIMING = Object.freeze({ evaluate });
})();