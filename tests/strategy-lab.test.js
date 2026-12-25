import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync("frontend/strategy-lab.js", "utf8"), context);
const lab = context.window.SUPER_ONE_STRATEGY_LAB;

function sample(count = 160, step = 60) {
  const rows = [];
  let close = 100;
  for (let i = 0; i < count; i++) {
    const open = close;
    close += i % 37 < 19 ? 0.8 : -0.65;
    rows.push({
      time: i * step, open, high: Math.max(open, close) + 0.2,
      low: Math.min(open, close) - 0.2, close, volume: 100 + (i % 11) * 8,
      closeTime: Date.now() - 1000000 + (i * 1000)
    });
  }
  return rows;
}

test("strategy lab compares three strategies with expiry metadata", () => {
  const result = lab.compare(sample(), { expirySeconds: 60, timeframeSeconds: 60 });
  assert.equal(result.strategies.length, 3);
  assert.ok(result.candlesTested >= 50);
  assert.equal(result.expirySeconds, 60);
  for (const row of result.strategies) {
    assert.ok(row.trades >= 0);
    assert.equal(row.wins + row.losses + row.draws, row.trades);
    for (const trade of row.results) assert.equal(trade.expirySeconds, 60);
  }
});

test("2-minute expiry settles at the exact second candle close", () => {
  const rows = sample(160, 60);
  const result = lab.compare(rows, { expirySeconds: 120, timeframeSeconds: 60 });
  const trade = result.strategies.flatMap(s => s.results).find(t => t.expirySeconds === 120);
  assert.ok(trade);
  assert.equal(trade.exitTime - trade.signalTime, 120);
  assert.equal(trade.entryTime - trade.signalTime, 60);
});

test("5-minute candles support a 10-minute expiry", () => {
  const result = lab.compare(sample(100, 300), { expirySeconds: 600, timeframeSeconds: 300 });
  assert.equal(result.timeframeSeconds, 300);
  assert.equal(result.expirySeconds, 600);
  for (const row of result.strategies) for (const trade of row.results) {
    assert.equal(trade.exitTime - trade.signalTime, 600);
  }
});

test("strategy lab rejects incompatible expiry and timeframe", () => {
  assert.throws(() => lab.compare(sample(), { expirySeconds: 120, timeframeSeconds: 300 }), /divisible/);
});

test("strategy lab rejects unsupported expiry", () => {
  assert.throws(() => lab.compare(sample(), { expirySeconds: 90, timeframeSeconds: 30 }), /Unsupported binary expiry/);
});

test("strategy lab rejects non-array input", () => assert.throws(() => lab.compare(null), /array/));

test("strategy lab does not test an unclosed final candle", () => {
  const rows = sample();
  rows[rows.length - 1].closeTime = Date.now() + 60000;
  const result = lab.compare(rows);
  assert.equal(result.candlesTested, rows.length - 1);
});

test("strategy lab skips a missing expiry candle instead of settling late", () => {
  const rows = sample();
  rows.splice(80, 1);
  const result = lab.compare(rows, { expirySeconds: 120, timeframeSeconds: 60 });
  for (const row of result.strategies) {
    for (const trade of row.results) assert.equal(trade.exitTime - trade.signalTime, 120);
  }
});
