import test from "node:test";
import assert from "node:assert/strict";
import { createBrokerFeedClient } from "../frontend/broker-feed-client.js";

test("broker client refuses requests without Telegram Mini App initData", async () => {
  const client = createBrokerFeedClient({ storage: () => "https://worker.example.com", telegram: () => "" });
  await assert.rejects(() => client.providers(), /inside Telegram/);
});

test("broker client sends Telegram initData to the configured Worker", async () => {
  let captured;
  const client = createBrokerFeedClient({
    storage: () => "https://worker.example.com",
    telegram: () => "signed-init-data",
    fetchImpl: async (url, options) => { captured = { url, options }; return new Response(JSON.stringify({ status: "NOT_VERIFIED", instruments: [{ symbol: "EURUSD" }] }), { status: 200 }); }
  });
  const result = await client.catalogue("quotex", "regular");
  assert.equal(captured.url, "https://worker.example.com/broker-feed/v1/catalogue/quotex/regular");
  assert.equal(captured.options.method, "GET");
  assert.equal(captured.options.headers["X-Telegram-Init-Data"], "signed-init-data");
  assert.equal("X-Broker-Feed-Key" in captured.options.headers, false);
  assert.equal(result.status, "NOT_VERIFIED");
  assert.equal(result.instruments[0].symbol, "EURUSD");
});

test("broker client rejects unsupported broker paths before network access", async () => {
  let called = false;
  const client = createBrokerFeedClient({ storage: () => "https://worker.example.com", telegram: () => "signed-init-data", fetchImpl: async () => { called = true; return new Response("{}", { status: 200 }); } });
  await assert.rejects(() => client.catalogue("binance", "regular"), /Unsupported broker feed request/);
  assert.equal(called, false);
});

test("broker client surfaces Worker configuration errors", async () => {
  const client = createBrokerFeedClient({ storage: () => "https://worker.example.com", telegram: () => "signed-init-data", fetchImpl: async () => new Response(JSON.stringify({ error: "Broker feed gateway is not configured" }), { status: 503 }) });
  await assert.rejects(async () => client.providers(), error => error.status === 503 && /not configured/.test(error.message));
});
