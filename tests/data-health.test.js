import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { window: {} };
vm.runInNewContext(fs.readFileSync("frontend/data-health.js", "utf8"), context);
const health = context.window.SUPER_ONE_DATA_HEALTH;
const baseCandles = Array.from({length:4}, (_, i) => ({
  time: 60000 * (i + 1), open:100, high:102, low:99, close:101,
  volume:500, closed:true
}));

test("provider health marks a fresh clean live stream healthy", () => {
  const report = health.evaluate({candles:baseCandles,timeframeMs:60000,feedStatus:"LIVE",lastMessageTime:100000,now:105000});
  assert.equal(report.status,"HEALTHY");
  assert.equal(report.completedCandles,4);
  assert.equal(report.gapCount,0);
});

test("provider health labels REST data as snapshot, not live", () => {
  const report = health.evaluate({candles:baseCandles,feedStatus:"SNAPSHOT",lastMessageTime:100000,now:105000});
  assert.equal(report.status,"SNAPSHOT");
  assert.match(report.issues[0],/REST snapshot only/);
});

test("provider health detects stale live updates", () => {
  const report = health.evaluate({candles:baseCandles,feedStatus:"LIVE",lastMessageTime:1000,now:20000,staleAfterMs:15000});
  assert.equal(report.status,"STALE");
});

test("provider health detects candle gaps and duplicates", () => {
  const candles = [baseCandles[0],baseCandles[2],baseCandles[2]];
  const report = health.evaluate({candles,timeframeMs:60000,feedStatus:"LIVE",lastMessageTime:100000,now:105000});
  assert.equal(report.status,"DEGRADED");
  assert.equal(report.gapCount,1);
  assert.equal(report.duplicateCount,1);
});

test("provider health detects malformed OHLC candles", () => {
  const candles = [...baseCandles,{time:300,open:100,high:98,low:99,close:101,volume:1,closed:true}];
  const report = health.evaluate({candles,timeframeMs:60000,feedStatus:"LIVE",lastMessageTime:100000,now:105000});
  assert.equal(report.status,"DEGRADED");
  assert.equal(report.invalidCount,1);
});

test("provider health handles missing and invalid input safely", () => {
  const report = health.evaluate({candles:null,timeframeMs:0,feedStatus:"OFFLINE"});
  assert.equal(report.status,"OFFLINE");
  assert.equal(report.totalCandles,0);
});
