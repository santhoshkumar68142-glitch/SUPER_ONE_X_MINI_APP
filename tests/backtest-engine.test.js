import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis;
await import("../frontend/scanner-engine.js");
await import("../frontend/backtest-engine.js");

const backtest = globalThis.SUPER_ONE_BACKTEST;

test("backtest engine is exposed", () => {
  assert.equal(typeof backtest.run, "function");
  assert.equal(typeof backtest.evaluateDirection, "function");
});

test("CALL and PUT outcomes use the next candle open-to-close move", () => {
  assert.equal(backtest.evaluateDirection("CALL", { open: 100, close: 101 }), "WIN");
  assert.equal(backtest.evaluateDirection("CALL", { open: 100, close: 99 }), "LOSS");
  assert.equal(backtest.evaluateDirection("PUT", { open: 100, close: 99 }), "WIN");
  assert.equal(backtest.evaluateDirection("PUT", { open: 100, close: 101 }), "LOSS");
  assert.equal(backtest.evaluateDirection("CALL", { open: 100, close: 100 }), "DRAW");
});

test("backtest uses the following candle and reports evaluated outcomes", () => {
  const now = Date.now();
  const candles = Array.from({ length: 42 }, (_, index) => ({
    time: Math.floor((now - (42 - index) * 60000) / 1000),
    open: 100,
    high: 102,
    low: 98,
    close: 100,
    volume: 1000,
    closeTime: now - (42 - index) * 60000
  }));
  candles[40] = { ...candles[40], open: 100, close: 101 };
  candles[41] = { ...candles[41], open: 100, close: 99 };

  const result = backtest.run(candles, {
    analyse: history => ({
      direction: history.length === 40 ? "CALL" : "PUT",
      score: 65
    })
  });

  assert.equal(result.candlesTested, 42);
  assert.equal(result.totalSignals, 2);
  assert.equal(result.wins, 2);
  assert.equal(result.losses, 0);
  assert.equal(result.winRate, 100);
  assert.equal(result.trades[0].entryPrice, 100);
});

test("backtest returns no trades when history is insufficient", () => {
  const now = Date.now();
  const candles = Array.from({ length: 20 }, (_, index) => ({
    time: Math.floor((now - (20 - index) * 60000) / 1000),
    open: 100,
    high: 101,
    low: 99,
    close: 100,
    volume: 1000,
    closeTime: now - (20 - index) * 60000
  }));
  const result = backtest.run(candles, {
    analyse: () => ({ direction: "WAIT", score: 0 })
  });
  assert.equal(result.totalSignals, 0);
  assert.equal(result.winRate, null);
});
test("backtest engine rejects non-array input", () => {
  assert.throws(() => backtest.run(null), /must be an array/);
});

test("invalid next-candle prices are not counted as outcomes", () => {
  assert.equal(backtest.evaluateDirection("CALL", { open: 0, close: NaN }), "INVALID");
});

