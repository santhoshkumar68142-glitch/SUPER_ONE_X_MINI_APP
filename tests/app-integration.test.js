import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync("frontend/index.html", "utf8");
const config = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));

test("every local script and stylesheet referenced by the Mini App exists", () => {
  const scripts = html.split("<script src=").slice(1).map(part => part.split('"')[1]).filter(Boolean);
  const localScripts = scripts.filter(src => !src.startsWith("http://") && !src.startsWith("https://"));
  for (const src of localScripts) {
    assert.ok(fs.existsSync(path.join("frontend", src)), "Missing frontend script: " + src);
  }
  assert.ok(fs.existsSync("frontend/style.css"));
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

test("dependent engines load before the main application script", () => {
  for (const script of [
    "data-providers.js",
    "alert-engine.js",
    "calibration-engine.js",
    "strategy-lab.js",
    "backtest-engine.js"
  ]) {
    assert.ok(html.indexOf(script) >= 0 && html.indexOf(script) < html.indexOf('src="app.js"'),
      script + " must load before app.js");
  }
});

test("Cloudflare serves the built Mini App and the Telegram Worker from one origin", () => {
  assert.equal(config.main, "backend/worker.js");
  assert.equal(config.assets.directory, "./frontend/dist");
  assert.equal(config.assets.binding, "ASSETS");
  assert.equal(config.assets.run_worker_first, true);
  assert.ok(config.secrets.required.includes("TELEGRAM_BOT_TOKEN"));
});
