"use strict";

const SUPER_ONE_RECONNECT = (() => {
  function delayForAttempt(attempt, options = {}) {
    const base = Number.isFinite(options.baseDelayMs) && options.baseDelayMs > 0
      ? options.baseDelayMs : 1000;
    const maximum = Number.isFinite(options.maxDelayMs) && options.maxDelayMs >= base
      ? options.maxDelayMs : 30000;
    const jitter = Number.isFinite(options.jitterRatio)
      ? Math.min(0.5, Math.max(0, options.jitterRatio)) : 0.2;
    const random = typeof options.random === "function" ? options.random : Math.random;
    const count = Math.max(1, Math.floor(Number(attempt) || 1));
    const exponential = Math.min(maximum, base * Math.pow(2, Math.min(30, count - 1)));
    const sample = Math.min(1, Math.max(0, Number(random()) || 0));
    const factor = 1 - jitter + (2 * jitter * sample);
    return Math.max(1, Math.min(maximum, Math.round(exponential * factor)));
  }

  return Object.freeze({ delayForAttempt });
})();

if (typeof window !== "undefined") window.SUPER_ONE_RECONNECT = SUPER_ONE_RECONNECT;
if (typeof module !== "undefined" && module.exports) module.exports = SUPER_ONE_RECONNECT;
