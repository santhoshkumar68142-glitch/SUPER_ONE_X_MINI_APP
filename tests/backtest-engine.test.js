import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis;
await import("../frontend/scanner-engine.js");
await import("../frontend/backtest-engine.js");

const backtest = globalThis.SUPER_ONE_BACKTEST;

function makeCandles(count, timeframeSeconds = 60) {
  const now = Date.now();
  const stepMs = timeframeSeconds * 1000;
  const start = Math.floor((now - (count + 2) * stepMs) / stepMs) * timeframeSeconds;
  return Array.from({ length: count }, (_, index) => ({
    time: start + index * timeframeSeconds,
    open: 100,
    high: 102,
    low: 98,
    close: 100,
    volume: 1000,
    closeTime: (start + (index + 1) * timeframeSeconds) * 1000 - 1
  }));
}

test("backtest engine is exposed with supported expiry values", () => {
  assert.equal(typeof backtest.run, "function");
  assert.equal(typeof backtest.evaluateDirection, "function");
  assert.deepEqual(backtest.SUPPORTED_EXPIRIES, [60, 120, 180, 300, 600]);
});

test("CALL and PUT outcomes compare expiry close with entry open", () => {
  assert.equal(backtest.evaluateDirection("CALL", { entryPrice: 100, close: 101 }), "WIN");
  assert.equal(backtest.evaluateDirection("CALL", { entryPrice: 100, close: 99 }), "LOSS");
  assert.equal(backtest.evaluateDirection("PUT", { entryPrice: 100, close: 99 }), "WIN");
  assert.equal(backtest.evaluateDirection("PUT", { entryPrice: 100, close: 101 }), "LOSS");
  assert.equal(backtest.evaluateDirection("CALL", { entryPrice: 100, close: 100 }), "DRAW");
});

test("one-minute expiry settles on the next candle close", () => {
  const candles = makeCandles(42);
  candles[40] = { ...candles[40], open: 100, close: 101 };
  candles[41] = { ...candles[41], open: 101, close: 102 };
  const result = backtest.run(candles, {
    expirySeconds: 60,
    timeframeSeconds: 60,
    analyse: history => ({
      direction: history.length === 40 ? "CALL" : "PUT",
      score: 85
    })
  });
  assert.equal(result.candlesTested, 42);
  assert.equal(result.totalSignals, 2);
  assert.equal(result.wins, 1);
  assert.equal(result.losses, 1);
  assert.equal(result.trades.at(-1).entryPrice, 100);
  assert.equal(result.trades.at(-1).exitPrice, 101);
});

test("two-minute expiry compares entry open with candle close two minutes later", () => {
  const candles = makeCandles(44);
  candles[40] = { ...candles[40], open: 105, close: 106 };
  candles[41] = { ...candles[41], open: 106, close: 99 };
  candles[42] = { ...candles[42], open: 99, close: 100 };
  const result = backtest.run(candles, {
    expirySeconds: 120,
    timeframeSeconds: 60,
    analyse: history => history.length === 40
      ? { direction: "CALL", score: 85 }
      : { direction: "WAIT", score: 0 }
  });
  assert.equal(result.totalSignals, 1);
  assert.equal(result.trades[0].entryPrice, 105);
  assert.equal(result.trades[0].exitPrice, 99);
  assert.equal(result.trades[0].result, "LOSS");
  assert.equal(result.trades[0].exitTime - result.trades[0].entryTime, 120);
});

test("five-minute chart supports five-minute expiry with exact close", () => {
  const candles = makeCandles(43, 300);
  candles[40] = { ...candles[40], open: 200, close: 201 };
  candles[41] = { ...candles[41], open: 201, close: 202 };
  const result = backtest.run(candles, {
    expirySeconds: 300,
    timeframeSeconds: 300,
    analyse: history => history.length === 40
      ? { direction: "CALL", score: 85 }
      : { direction: "WAIT", score: 0 }
  });
  assert.equal(result.totalSignals, 1);
  assert.equal(result.trades[0].entryPrice, 200);
  assert.equal(result.trades[0].exitPrice, 201);
  assert.equal(result.trades[0].result, "WIN");
});

test("backtest skips signals when exact expiry candle is missing", () => {
  const candles = makeCandles(44);
  candles.splice(41, 1);
  const result = backtest.run(candles, {
    expirySeconds: 120,
    timeframeSeconds: 60,
    analyse: history => history.length === 40
      ? { direction: "CALL", score: 85 }
      : { direction: "WAIT", score: 0 }
  });
  assert.equal(result.totalSignals, 0);
});

test("backtest rejects expiry and timeframe combinations it cannot represent", () => {
  assert.throws(() => backtest.run([], { expirySeconds: 90, timeframeSeconds: 60 }), /Unsupported binary expiry/);
  assert.throws(() => backtest.run([], { expirySeconds: 60, timeframeSeconds: 300 }), /cannot represent this expiry/);
});

test("backtest returns no trades when history is insufficient", () => {
  const candles = makeCandles(20);
  const result = backtest.run(candles, { analyse: () => ({ direction: "WAIT", score: 0 }) });
  assert.equal(result.totalSignals, 0);
  assert.equal(result.winRate, null);
});

test("backtest engine rejects non-array input", () => {
  assert.throws(() => backtest.run(null), /must be an array/);
});

test("invalid entry or expiry prices are not counted as outcomes", () => {
  assert.equal(backtest.evaluateDirection("CALL", { entryPrice: 0, close: 101 }), "INVALID");
  assert.equal(backtest.evaluateDirection("CALL", { entryPrice: 100, close: NaN }), "INVALID");
});
