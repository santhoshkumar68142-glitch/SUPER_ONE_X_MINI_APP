import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync("frontend/calibration-engine.js", "utf8"), context);
const engine = context.window.SUPER_ONE_CALIBRATION;

function observations(count = 100) {
  return Array.from({ length: count }, (_, index) => ({
    entryTime: index + 1,
    modelScore: 60 + (index % 4) * 10,
    result: index % 3 === 0 ? "WIN" : index % 3 === 1 ? "LOSS" : "DRAW"
  }));
}

test("calibration uses chronological training and holdout partitions", () => {
  const result = engine.evaluate(observations(100), { holdoutRatio: 0.3, minimumBucketSamples: 5 });
  assert.equal(result.trainingSamples + result.holdoutSamples, 67);
  assert.equal(result.status, "OUT_OF_SAMPLE_EVALUATED");
  assert.equal(result.drawsExcluded, 33);
});

test("draws are excluded from directional hit-rate denominator", () => {
  const rows = [
    { entryTime: 1, modelScore: 70, result: "WIN" },
    { entryTime: 2, modelScore: 70, result: "DRAW" },
    { entryTime: 3, modelScore: 70, result: "LOSS" }
  ];
  const result = engine.evaluate(rows, { holdoutRatio: 0.5, minimumBucketSamples: 5 });
  assert.equal(result.decisiveObservations, 2);
  assert.equal(result.drawsExcluded, 1);
});

test("small holdout buckets never publish an empirical rate", () => {
  const rows = observations(30).map((item, index) => ({ ...item, modelScore: 75, result: index % 2 ? "WIN" : "LOSS" }));
  const result = engine.evaluate(rows, { minimumBucketSamples: 20 });
  const bucket = result.buckets.find(item => item.label === "70–79");
  assert.equal(bucket.qualified, false);
  assert.equal(bucket.observedHitRate, null);
  assert.equal(bucket.confidenceInterval95, null);
});

test("invalid observations and unsupported outcomes are excluded", () => {
  const rows = observations(60).concat([
    { entryTime: 100, modelScore: 120, result: "WIN" },
    { entryTime: 101, modelScore: 70, result: "PENDING" },
    { entryTime: NaN, modelScore: 70, result: "WIN" }
  ]);
  const result = engine.evaluate(rows);
  assert.equal(result.observations, 60);
});

test("invalid holdout configuration is rejected", () => {
  assert.throws(() => engine.evaluate([], { holdoutRatio: 0.1 }), /Holdout ratio/);
  assert.throws(() => engine.evaluate([], { minimumBucketSamples: 2 }), /Minimum bucket/);
});

test("insufficient history is explicitly reported", () => {
  const result = engine.evaluate(observations(20));
  assert.equal(result.status, "INSUFFICIENT_HISTORY");
  assert.equal(result.holdoutHitRate, null);
});
