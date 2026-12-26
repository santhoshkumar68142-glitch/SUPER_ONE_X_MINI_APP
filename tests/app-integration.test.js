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
    "forex-data-provider.js",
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
test("Mini App is Forex-only and uses independent live market data", () => {
  const app = fs.readFileSync("frontend/app.js", "utf8");
  assert.ok(app.includes('provider: "biquote"'));
  assert.ok(app.includes('market: "forex"'));
  assert.ok(app.includes('function receiveLiveTick(tick)'));
  assert.ok(app.includes('setText("signalDirection", displayDirection === "CALL" ? "BUY" : displayDirection === "PUT" ? "SELL" : "WAIT")'));
});
test("Mini App exposes only the independent Forex provider and Forex market mode",()=>{
 const source=fs.readFileSync("frontend/index.html","utf8");
 const provider=source.split('<select id="providerSelect">')[1]?.split("</select>")[0]||"";
 const market=source.split('<select id="marketType">')[1]?.split("</select>")[0]||"";
 assert.match(provider,/value="biquote"/);
 assert.doesNotMatch(provider,/quotex|pocket_option|binance|coinbase/i);
 assert.match(market,/value="forex"/);
 assert.doesNotMatch(market,/crypto|stocks|commodities|indices|otc/i);
});
test("BUY and SELL are the visible signal labels",()=>{
 const source=fs.readFileSync("frontend/index.html","utf8");
 assert.match(source,/BUY MODEL SCORE/);
 assert.match(source,/SELL MODEL SCORE/);
 assert.doesNotMatch(source,/CALL \/ PUT|CALL\/PUT/i);
});

test("broker candle preview uses strict identity and OHLC validation",()=>{
 const app=fs.readFileSync("frontend/app.js","utf8");
 assert.match(app,/SUPER_ONE_BROKER_MARKET\?\.normalize\(result, \{ broker, book, symbol, timeframe \}\)/);
});
