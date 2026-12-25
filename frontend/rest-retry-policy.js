"use strict";

const SUPER_ONE_REST_RETRY = (() => {
  function shouldRetry(attempt, maxAttempts) {
    const count = Number(attempt);
    const maximum = Number(maxAttempts);
    return Number.isInteger(count) && Number.isInteger(maximum) &&
      count >= 1 && count < maximum;
  }

  return Object.freeze({ shouldRetry });
})();

if (typeof window !== "undefined") window.SUPER_ONE_REST_RETRY = SUPER_ONE_REST_RETRY;
if (typeof module !== "undefined" && module.exports) module.exports = SUPER_ONE_REST_RETRY;
