import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync("frontend/rest-retry-policy.js", "utf8"), context);
const retry = context.window.SUPER_ONE_REST_RETRY;

test("REST retry policy permits retries before the attempt limit", () => {
  assert.equal(retry.shouldRetry(1,4),true);
  assert.equal(retry.shouldRetry(3,4),true);
});

test("REST retry policy stops at the configured attempt limit", () => {
  assert.equal(retry.shouldRetry(4,4),false);
  assert.equal(retry.shouldRetry(5,4),false);
});

test("REST retry policy rejects invalid attempt values", () => {
  assert.equal(retry.shouldRetry(0,4),false);
  assert.equal(retry.shouldRetry(-1,4),false);
  assert.equal(retry.shouldRetry(1.5,4),false);
  assert.equal(retry.shouldRetry(1,0),false);
});
