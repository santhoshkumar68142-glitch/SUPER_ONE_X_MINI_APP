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
    const rows = await provider.getProducts(true);
    assert.deepEqual(rows.map(row => row.id), ["EURUSD", "GBPJPY"]);
  } finally {
    globalThis.fetch = original;
  }
});

test("catalogue fallback requests recently quoted symbols and filters asset classes", async () => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async url => {
    calls.push(String(url));
    if (calls.length === 1) return new Response("[]", { status: 200 });
    const parsed = new URL(String(url));
    assert.equal(parsed.pathname, "/api/symbols");
    assert.equal(parsed.searchParams.get("type"), "Forex");
    assert.equal(parsed.searchParams.get("quotedWithinDays"), "7");
    return new Response(JSON.stringify([
      { name: "EURUSD", type: "Forex" },
      { name: "BTCUSD", type: "Crypto" },
      { name: "XAUUSD", type: "Commodity" },
      { name: "GBPJPY", type: "Forex" }
    ]), { status: 200 });
  };
  try {
    const rows = await provider.getProducts(true);
    assert.deepEqual(rows.map(row => row.id), ["EURUSD", "GBPJPY"]);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("OHLC adapter normalizes provider candles and rejects unsupported symbols/timeframes", async () => {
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
    await assert.rejects(provider.getCandles("EURUSD", "3m", 100), /Unsupported Forex timeframe/);
  } finally {
    globalThis.fetch = original;
  }
});

test("live SignalR adapter subscribes to ticks and candle close events", async () => {
  const originalSignalR = globalThis.signalR;
  const handlers = new Map();
  const invoked = [];
  const hub = {
    on(name, callback) { handlers.set(name, callback); },
    onreconnecting(callback) { handlers.set("reconnecting", callback); },
    onreconnected(callback) { handlers.set("reconnected", callback); },
    onclose(callback) { handlers.set("close", callback); },
    async start() {},
    async invoke(method, ...args) { invoked.push([method, ...args]); },
    async stop() {}
  };
  globalThis.signalR = { HubConnectionBuilder: class {
    withUrl(url) { assert.equal(url, "https://biquote.io/hubs/tick"); return this; }
    withAutomaticReconnect() { return this; }
    build() { return hub; }
  }};
  const received = [];
  try {
    const socket = provider.createTickerSocket("EURUSD", "1m", {
      onTick: tick => received.push(tick),
      onCandle: candle => received.push(candle)
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(invoked, [
      ["Subscribe", ["EURUSD"]],
      ["SubscribeCandles", ["EURUSD"], "1m"]
    ]);
    handlers.get("ReceiveTick")({
      symbol: "EURUSD", bid: 1.1, ask: 1.1002, mid: 1.1001,
      timestamp: new Date().toISOString(), source: "test feed"
    });
    assert.equal(received[0].price, 1.1001);
    assert.equal(received[0].symbol, "EURUSD");
    socket.close();
  } finally {
    globalThis.signalR = originalSignalR;
  }
});
