import test from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis;
await import("../frontend/forex-data-provider.js");
const provider = globalThis.SUPER_ONE_FOREX_PROVIDER;

test("Forex adapter accepts only six-letter currency pairs", () => {
  assert.equal(provider.isForexSymbol("EURUSD"), true);
  assert.equal(provider.isForexSymbol("GBP/JPY"), true);
  assert.equal(provider.isForexSymbol("BTCUSDT"), false);
  assert.equal(provider.isForexSymbol("XAUUSD"), false);
  assert.equal(provider.isForexSymbol("EURUSD_OTC"), false);
});

test("catalogue returns only provider-listed Forex pairs", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /\/api\/active$/);
    return new Response(JSON.stringify(["EURUSD", "BTCUSDT", "XAUUSD", "GBP/JPY"]), { status: 200 });
  };
  try {
    const rows = await provider.getProducts();
    assert.deepEqual(rows.map(row => row.id), ["EURUSD", "GBPJPY"]);
  } finally {
    globalThis.fetch = original;
  }
});

test("OHLC adapter normalizes provider candles and rejects non-Forex symbols", async () => {
  const original = globalThis.fetch;
  const timestamp = Math.floor(Date.now() / 60000) * 60000 - 60000;
  globalThis.fetch = async url => {
    assert.match(String(url), /EURUSD\/ohlc\?interval=1m/);
    return new Response(JSON.stringify({ symbol: "EURUSD", interval: "1m", bars: [{
      openTime: new Date(timestamp).toISOString(), open: 1.1, high: 1.12, low: 1.09, close: 1.11, volume: 0, tickVolume: 35, isOpen: false
    }] }), { status: 200 });
  };
  try {
    const candles = await provider.getCandles("EURUSD", "1m", 100);
    assert.equal(candles.length, 1);
    assert.equal(candles[0].instrument, "EURUSD");
    assert.equal(candles[0].close, 1.11);
    assert.equal(candles[0].closed, true);
    assert.equal(candles[0].tickVolume, 35);
    await assert.rejects(provider.getCandles("BTCUSDT", "1m", 100), /Only six-letter Forex/);
  } finally {
    globalThis.fetch = original;
  }
});
