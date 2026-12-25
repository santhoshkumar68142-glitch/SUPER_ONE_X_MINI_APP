import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context = { window: {} };
vm.runInNewContext(fs.readFileSync("frontend/paper-tracker.js", "utf8"), context);
const tracker = context.window.SUPER_ONE_PAPER_TRACKER;

const candle = { time: 1000, open: 100, high: 102, low: 99, close: 101, closed: true };
const valid = {
  analysis: { direction: "CALL", score: 80 }, feedStatus: "LIVE", feedAgeMs: 500,
  candleCount: 80, mtfConfirmed: true, minimumScore: 60, candle,
  expirySeconds: 120, timeframeSeconds: 60
};

test("paper signal requires live, fresh, MTF-confirmed completed data", () => {
  assert.equal(tracker.validateSignal(valid).approved, true);
  assert.equal(tracker.validateSignal({...valid, feedStatus:"SNAPSHOT"}).approved, false);
  assert.equal(tracker.validateSignal({...valid, mtfConfirmed:false}).approved, false);
  assert.equal(tracker.validateSignal({...valid, candleCount:49}).approved, false);
  assert.equal(tracker.validateSignal({...valid, feedAgeMs:16000}).approved, false);
});

test("paper signal rejects unsupported or non-representable expiry", () => {
  assert.equal(tracker.validateSignal({...valid, expirySeconds:90}).approved, false);
  assert.equal(tracker.validateSignal({...valid, expirySeconds:60, timeframeSeconds:180}).approved, false);
});

test("paper signal activates only at the next candle open", () => {
  const signal = tracker.createSignal({id:"a",symbol:"BTCUSDT",timeframe:"1m",direction:"CALL",score:80,candle,expirySeconds:120,timeframeSeconds:60});
  const early = tracker.activateSignal(signal,{time:1000,open:101,closed:false,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(early.status,"WAITING_ENTRY");
  const active = tracker.activateSignal(signal,{time:1060,open:102,closed:false,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(active.status,"ACTIVE");
  assert.equal(active.entryPrice,102);
});

test("paper signal cancels if the next candle open was missed", () => {
  const signal = tracker.createSignal({id:"b",symbol:"BTCUSDT",timeframe:"1m",direction:"PUT",score:80,candle,expirySeconds:60,timeframeSeconds:60});
  const missed = tracker.activateSignal(signal,{time:1120,open:99,closed:false,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(missed.status,"CANCELLED");
});

test("expiry evaluation waits until the exact configured expiry candle", () => {
  const signal = tracker.createSignal({id:"c",symbol:"BTCUSDT",timeframe:"1m",direction:"CALL",score:80,candle,expirySeconds:120,timeframeSeconds:60});
  const active = tracker.activateSignal(signal,{time:1060,open:101,closed:false,symbol:"BTCUSDT",timeframe:"1m"});
  const first = tracker.evaluateSignal(active,{time:1060,close:103,closed:true,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(first.completed,false);
  const settled = tracker.evaluateSignal(active,{time:1120,close:104,closed:true,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(settled.completed,true);
  assert.equal(settled.signal.result,"WIN");
});

test("expiry evaluation handles PUT loss and equal-price draw", () => {
  const signal = tracker.createSignal({id:"d",symbol:"BTCUSDT",timeframe:"1m",direction:"PUT",score:80,candle,expirySeconds:60,timeframeSeconds:60});
  const active = tracker.activateSignal(signal,{time:1060,open:101,closed:false,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(tracker.evaluateSignal(active,{time:1060,close:102,closed:true,symbol:"BTCUSDT",timeframe:"1m"}).signal.result,"LOSS");
  assert.equal(tracker.evaluateSignal(active,{time:1060,close:101,closed:true,symbol:"BTCUSDT",timeframe:"1m"}).signal.result,"DRAW");
});

test("tracker ignores another symbol and cancels when exact expiry candle is skipped", () => {
  const signal = tracker.createSignal({id:"e",symbol:"BTCUSDT",timeframe:"1m",direction:"CALL",score:80,candle,expirySeconds:60,timeframeSeconds:60});
  const active = tracker.activateSignal(signal,{time:1060,open:101,closed:false,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(tracker.evaluateSignal(active,{time:1060,close:102,closed:true,symbol:"ETHUSDT",timeframe:"1m"}).completed,false);
  const skipped = tracker.evaluateSignal(active,{time:1120,close:102,closed:true,symbol:"BTCUSDT",timeframe:"1m"});
  assert.equal(skipped.signal.result,"CANCELLED");
});
