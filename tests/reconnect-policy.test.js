import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync("frontend/reconnect-policy.js", "utf8"), context);
const reconnect = context.window.SUPER_ONE_RECONNECT;

test("reconnect delay grows exponentially before reaching the cap", () => {
  const delays = [1,2,3,4,5].map(attempt =>
    reconnect.delayForAttempt(attempt,{baseDelayMs:1000,maxDelayMs:30000,jitterRatio:0,random:()=>0.5})
  );
  assert.deepEqual(delays,[1000,2000,4000,8000,16000]);
});

test("reconnect delay never exceeds the configured maximum", () => {
  const delay = reconnect.delayForAttempt(20,{baseDelayMs:1000,maxDelayMs:12000,jitterRatio:0,random:()=>0.5});
  assert.equal(delay,12000);
});

test("reconnect jitter remains within its configured bounds", () => {
  const low = reconnect.delayForAttempt(2,{baseDelayMs:1000,maxDelayMs:30000,jitterRatio:0.2,random:()=>0});
  const high = reconnect.delayForAttempt(2,{baseDelayMs:1000,maxDelayMs:30000,jitterRatio:0.2,random:()=>1});
  assert.equal(low,1600);
  assert.equal(high,2400);
});

test("invalid attempts and options fall back to safe bounded defaults", () => {
  const delay = reconnect.delayForAttempt(0,{baseDelayMs:-1,maxDelayMs:100,jitterRatio:2,random:()=>0.5});
  assert.equal(delay,1000);
});

test("reconnect delay handles random values outside zero-to-one range", () => {
  const low = reconnect.delayForAttempt(1,{baseDelayMs:1000,maxDelayMs:30000,jitterRatio:0.2,random:()=>-5});
  const high = reconnect.delayForAttempt(1,{baseDelayMs:1000,maxDelayMs:30000,jitterRatio:0.2,random:()=>5});
  assert.equal(low,800);
  assert.equal(high,1200);
});
