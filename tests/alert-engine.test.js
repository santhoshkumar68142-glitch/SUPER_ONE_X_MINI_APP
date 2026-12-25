import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const listeners = {};
const store = new Map();
class CustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}
const window = {
  SUPER_ONE_SETTINGS: {
    get: () => ({ notifications: false, sound: false, minimumScore: 60 })
  },
  addEventListener: (name, fn) => (listeners[name] ??= []).push(fn),
  dispatchEvent: event => (listeners[event.type] || []).forEach(fn => fn(event))
};
const context = {
  window,
  localStorage: {
    getItem: key => store.get(key) || null,
    setItem: (key, value) => store.set(key, value)
  },
  CustomEvent
};
vm.runInNewContext(fs.readFileSync("frontend/alert-engine.js", "utf8"), context);
const alerts = window.SUPER_ONE_ALERTS;
const base = {
  direction: "CALL",
  phase: "ENTRY_WINDOW",
  symbol: "BTCUSDT",
  timeframe: "1m",
  score: 80,
  feedStatus: "LIVE",
  feedAgeMs: 500,
  candleCount: 80,
  mtfConfirmed: true,
  candleTime: 12345
};

test("alert engine records only fully quality-approved live signals", () => {
  assert.equal(alerts.process({ ...base, feedStatus: "SNAPSHOT" }), false);
  assert.equal(alerts.process(base), true);
  assert.equal(alerts.history().length, 1);
});

test("alert engine de-duplicates the same candle signal", () => {
  assert.equal(alerts.process(base), false);
  assert.equal(alerts.history().length, 1);
});

test("alert engine rejects missing MTF confirmation", () => {
  assert.equal(alerts.process({ ...base, mtfConfirmed: false, candleTime: 12346 }), false);
});

test("alert engine rejects stale or invalid feed age", () => {
  assert.equal(alerts.process({ ...base, feedAgeMs: 16000, candleTime: 12347 }), false);
  assert.equal(alerts.process({ ...base, feedAgeMs: -1, candleTime: 12348 }), false);
});

test("alert engine requires at least 50 completed candles", () => {
  assert.equal(alerts.process({ ...base, candleCount: 49, candleTime: 12349 }), false);
});

test("alert engine rejects malformed and out-of-range alert data", () => {
  assert.equal(alerts.process({ ...base, candleTime: null }), false);
  assert.equal(alerts.process({ ...base, score: 120, candleTime: 12350 }), false);
  assert.equal(alerts.process({ ...base, phase: "MONITORING", candleTime: 12351 }), false);
});

test("alert engine accepts the final review phase when all gates pass", () => {
  assert.equal(alerts.process({ ...base, phase: "FINAL_CHECK", candleTime: 12352 }), true);
});
