"use strict";

/*
 * SUPER ONE X — Chronological out-of-sample score calibration.
 * A score is not a probability. Empirical hit rates are shown only when
 * the holdout bucket has enough observations.
 */
(() => {
  const BUCKETS = Object.freeze([
    { label: "0–49", min: 0, max: 49 },
    { label: "50–59", min: 50, max: 59 },
    { label: "60–69", min: 60, max: 69 },
    { label: "70–79", min: 70, max: 79 },
    { label: "80–89", min: 80, max: 89 },
    { label: "90–100", min: 90, max: 100 }
  ]);

  function wilson(successes, total, z = 1.96) {
    if (!Number.isInteger(total) || total <= 0) return null;
    const p = successes / total;
    const z2 = z * z;
    const denominator = 1 + z2 / total;
    const center = (p + z2 / (2 * total)) / denominator;
    const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total) / denominator;
    return { lower: Math.max(0, center - margin) * 100, upper: Math.min(1, center + margin) * 100 };
  }

  function evaluate(input, options = {}) {
    if (!Array.isArray(input)) throw new TypeError("Calibration observations must be an array.");
    const holdoutRatio = Number(options.holdoutRatio ?? 0.3);
    const minimumBucketSamples = Number(options.minimumBucketSamples ?? 20);
    if (!Number.isFinite(holdoutRatio) || holdoutRatio < 0.2 || holdoutRatio > 0.5) {
      throw new RangeError("Holdout ratio must be between 0.20 and 0.50.");
    }
    if (!Number.isInteger(minimumBucketSamples) || minimumBucketSamples < 5 || minimumBucketSamples > 1000) {
      throw new RangeError("Minimum bucket sample count must be between 5 and 1000.");
    }

    const observations = input.filter(item =>
      item && Number.isFinite(Number(item.entryTime)) &&
      Number.isFinite(Number(item.modelScore)) && Number(item.modelScore) >= 0 &&
      Number(item.modelScore) <= 100 && ["WIN", "LOSS", "DRAW"].includes(item.result)
    ).slice().sort((a, b) => Number(a.entryTime) - Number(b.entryTime));

    const decisive = observations.filter(item => item.result !== "DRAW");
    const splitIndex = Math.floor(decisive.length * (1 - holdoutRatio));
    const training = decisive.slice(0, splitIndex);
    const holdout = decisive.slice(splitIndex);
    const overallWins = holdout.filter(item => item.result === "WIN").length;
    const overallRate = holdout.length ? overallWins / holdout.length * 100 : null;

    const buckets = BUCKETS.map(bucket => {
      const inTrain = training.filter(item => Number(item.modelScore) >= bucket.min && Number(item.modelScore) <= bucket.max);
      const inTest = holdout.filter(item => Number(item.modelScore) >= bucket.min && Number(item.modelScore) <= bucket.max);
      const wins = inTest.filter(item => item.result === "WIN").length;
      const interval = wilson(wins, inTest.length);
      const qualified = inTest.length >= minimumBucketSamples;
      return Object.freeze({
        label: bucket.label,
        trainingSamples: inTrain.length,
        holdoutSamples: inTest.length,
        wins,
        losses: inTest.length - wins,
        observedHitRate: qualified ? Number((wins / inTest.length * 100).toFixed(2)) : null,
        confidenceInterval95: qualified ? {
          lower: Number(interval.lower.toFixed(2)),
          upper: Number(interval.upper.toFixed(2))
        } : null,
        qualified
      });
    });

    const adequate = training.length >= 30 && holdout.length >= 20;
    return Object.freeze({
      observations: observations.length,
      decisiveObservations: decisive.length,
      drawsExcluded: observations.length - decisive.length,
      trainingSamples: training.length,
      holdoutSamples: holdout.length,
      holdoutRatio,
      minimumBucketSamples,
      holdoutHitRate: !adequate || overallRate === null ? null : Number(overallRate.toFixed(2)),
      buckets: Object.freeze(buckets),
      status: adequate ? "OUT_OF_SAMPLE_EVALUATED" : "INSUFFICIENT_HISTORY",
      note: adequate
        ? "Chronological holdout only. Bucket hit rates are empirical historical outcomes, not forward probabilities. Broker payout, spread, slippage and execution are not modelled."
        : "Insufficient decisive observations for a meaningful chronological holdout. No calibrated probability is published."
    });
  }

  const api = Object.freeze({ evaluate, buckets: BUCKETS });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.SUPER_ONE_CALIBRATION = api;
})();
