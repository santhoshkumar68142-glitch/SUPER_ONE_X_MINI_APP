import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis;
globalThis.SUPER_ONE_FOREX_PROVIDER = { isForexSymbol: s => /^[A-Z]{3}[A-Z]{3}$/.test(s) && !s.startsWith("BTC") };
await import("../frontend/scanner-engine.js");

const scanner = globalThis.SUPER_ONE_SCANNER;

test("scanner engine is exposed for the application", () => {
  assert.equal(typeof scanner.scan, "function");
  assert.equal(typeof scanner.analyseCandles, "function");
});

test("EMA returns null when history is too short", () => {
  assert.equal(scanner.calculateEMA([1, 2], 3), null);
});

test("EMA calculates a simple seeded exponential average", () => {
  assert.equal(scanner.calculateEMA([1, 2, 3, 4, 5], 3), 4);
});

test("RSI stays inside its mathematical range", () => {
  const values = Array.from({ length: 30 }, (_, index) =>
    100 + index + Math.sin(index) * 2
  );
  const rsi = scanner.calculateRSI(values, 14);
  assert.ok(Number.isFinite(rsi));
  assert.ok(rsi >= 0 && rsi <= 100);
});

test("scanner returns WAIT until 40 completed candles exist", () => {
  const now = Date.now();
  const candles = Array.from({ length: 39 }, (_, index) => ({
    open: 100 + index,
    high: 102 + index,
    low: 99 + index,
    close: 101 + index,
    volume: 1000,
    timestamp: now - (40 - index) * 60000 - 60000
  }));
  const result = scanner.analyseCandles(candles);
  assert.equal(result.direction, "WAIT");
  assert.equal(result.score, 0);
  assert.match(result.reason, /40 valid Forex candles/);
});

test("scanner ignores the still-open candle", () => {
  const now = Date.now();
  const candles = Array.from({ length: 40 }, (_, index) => ({
    open: 100 + index,
    high: 102 + index,
    low: 99 + index,
    close: 101 + index,
    volume: 1000,
    timestamp: now - (40 - index) * 60000 - 60000
  }));
  candles.push({
    open: 140,
    high: 145,
    low: 139,
    close: 144,
    volume: 9000,
    timestamp: now + 60000
  });
  const result = scanner.analyseCandles(candles);
  assert.notEqual(result.reason, "At least 40 valid Forex candles are required.");
});

test("multi-timeframe consensus requires a majority of available Forex timeframes", () => {
  const aligned = ["CALL", "CALL", "CALL", "CALL", "WAIT", "PUT"].map((direction, index) => ({
    timeframe: ["1m", "5m", "15m", "1h", "4h", "1d"][index],
    direction,
    score: direction === "CALL" ? 65 : 0
  }));
  const result = scanner.combineTimeframeResults(aligned);
  assert.equal(result.direction, "CALL");
  assert.equal(result.agreement, 67);
  assert.equal(result.alignedTimeframes.length, 4);
});

test("mixed multi-timeframe readings remain WAIT", () => {
  const mixed = ["CALL", "CALL", "PUT", "PUT", "WAIT", "WAIT"].map((direction, index) => ({
    timeframe: ["1m", "5m", "15m", "1h", "4h", "1d"][index],
    direction,
    score: direction === "WAIT" ? 0 : 60
  }));
  const result = scanner.combineTimeframeResults(mixed);
  assert.equal(result.direction, "WAIT");
  assert.equal(result.suitability, 0);
});


test("selected-pair MTF rejects unsupported intervals before any network request",async()=>{await assert.rejects(scanner.analyseSymbolMultiTimeframe("EURUSD",["2m"]),/Unsupported Forex timeframe/);});
test("selected-pair MTF rejects invalid symbols",async()=>{await assert.rejects(scanner.analyseSymbolMultiTimeframe("BTCUSDT",["1m"]),/Only Forex currency pairs/);});
