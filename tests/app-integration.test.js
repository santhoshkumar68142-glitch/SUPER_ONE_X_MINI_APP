import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync("frontend/index.html", "utf8");
const main = fs.readFileSync("frontend/main.js", "utf8");
const config = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));

test("Vite HTML points to the module entry and required styles", () => {
  assert.ok(html.includes('src="./main.js"'));
  assert.ok(fs.existsSync("frontend/main.js"));
  assert.ok(fs.existsSync("frontend/style.css"));
});

test("every imported frontend module exists", () => {
  const imports = main.split("\n")
    .filter(line => line.startsWith('import "'))
    .map(line => line.slice(8, -2));
  assert.ok(imports.length >= 18);
  for (const src of imports) {
    assert.ok(fs.existsSync(path.join("frontend", src)), "Missing frontend module: " + src);
  }
});

test("dependent engines load before the main application module", () => {
  const imports = main.split("\n");
  const appIndex = imports.indexOf('import "./app.js";');
  assert.ok(appIndex > 0);
  for (const module of [
    "data-providers.js",
    "alert-engine.js",
    "calibration-engine.js",
    "strategy-lab.js",
    "backtest-engine.js"
  ]) {
    const index = imports.indexOf('import "./' + module + '";');
    assert.ok(index >= 0 && index < appIndex, module + " must load before app.js");
  }
});

test("required strategy, calibration, alert and settings controls are present", () => {
  for (const id of [
    "runStrategyButton",
    "runCalibrationButton",
    "runExpiryOptimizationButton",
    "saveTelegramWorkerUrlButton",
    "telegramWorkerUrl",
    "telegramDeliveryStatus",
    "providerHealthStatus"
  ]) {
    assert.ok(html.includes('id="' + id + '"'), "Missing UI control: " + id);
  }
});

test("Cloudflare serves the built Mini App and the Telegram Worker from one origin", () => {
  assert.equal(config.main, "backend/worker.js");
  assert.equal(config.assets.directory, "./frontend/dist");
  assert.equal(config.assets.binding, "ASSETS");
  assert.equal(config.assets.run_worker_first, true);
  assert.ok(config.secrets.required.includes("TELEGRAM_BOT_TOKEN"));
});
test("binary broker mode always clears stale crypto signals and displays WAIT until verified", () => {
  const app = fs.readFileSync("frontend/app.js", "utf8");
  assert.ok(app.includes("function renderBrokerSignalsBlocked()"));
  assert.ok(app.includes('setText("signalDirection", "WAIT")'));
  assert.ok(app.includes('setText("signalEngineStatus", "SIGNALS BLOCKED")'));
  assert.ok(app.includes("demo-terminal prices, timing and feed freshness are independently verified"));
  assert.ok(app.includes('if (isBrokerProvider() || state.market !== "crypto") {\n    renderBrokerSignalsBlocked();'));
});

test("Mini App exposes only binary DEMO broker providers and market mode",()=>{
 const source=fs.readFileSync("frontend/index.html","utf8");
 const provider=source.match(/<select id="providerSelect">([\\s\\S]*?)<\\/select>/)?.[1]||"";
 const market=source.match(/<select id="marketType">([\\s\\S]*?)<\\/select>/)?.[1]||"";
 assert.match(provider,/value="quotex"/);
 assert.match(provider,/value="pocket_option"/);
 assert.doesNotMatch(provider,/binance|coinbase/);
 assert.match(market,/value="binary"/);
 assert.doesNotMatch(market,/crypto|forex|stocks|commodities|indices|otc/);
});
test("broker candle preview uses strict identity and OHLC validation",()=>{
 const app=fs.readFileSync("frontend/app.js","utf8");
 assert.match(app,/SUPER_ONE_BROKER_MARKET\?\.normalize\(result, \{ broker, book, symbol, timeframe \}\)/);
});
