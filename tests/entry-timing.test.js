import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};vm.runInNewContext(fs.readFileSync("frontend/entry-timing.js","utf8"),context);
const evaluate=context.window.SUPER_ONE_ENTRY_TIMING.evaluate;
test("entry window is strictly the first five seconds with fresh live data",()=>{
 const inside=evaluate({candleStartMs:1000,nowMs:5999,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:70});
 const outside=evaluate({candleStartMs:1000,nowMs:6000,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:70});
 assert.equal(inside.entryAllowed,true);assert.equal(outside.entryAllowed,false);
});
test("future candle never opens an early entry window",()=>{
 const r=evaluate({candleStartMs:10000,nowMs:9000,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:90});
 assert.equal(r.phase,"PREPARING");assert.equal(r.entryAllowed,false);
});
test("expired candle cannot authorize an entry",()=>{
 const r=evaluate({candleStartMs:0,nowMs:60000,durationMs:60000,feedStatus:"LIVE",direction:"PUT",score:90});
 assert.equal(r.phase,"EXPIRED");assert.equal(r.entryAllowed,false);
});
test("snapshot feed never authorizes an entry",()=>{
 const r=evaluate({candleStartMs:0,nowMs:3000,durationMs:60000,feedStatus:"SNAPSHOT",direction:"PUT",score:90});
 assert.equal(r.entryAllowed,false);assert.equal(r.direction,"WAIT");
});
test("checkpoint waits for candle open and expiry is whitelisted",()=>{
 const r=evaluate({candleStartMs:0,nowMs:30000,durationMs:60000,expirySeconds:999,feedStatus:"LIVE",direction:"PUT",score:80});
 assert.equal(r.phase,"CHECKPOINT");assert.equal(r.entryAllowed,false);assert.equal(r.expirySeconds,60);
});

test("preparing state exposes a positive countdown and never authorizes entry",()=>{
 const r=evaluate({candleStartMs:11000,nowMs:1000,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:95});
 assert.equal(r.phase,"PREPARING");assert.equal(r.untilStartSeconds,10);assert.equal(r.remainingSeconds,null);assert.equal(r.entryAllowed,false);
});
test("invalid minimum score cannot accidentally authorize an entry",()=>{
 const r=evaluate({candleStartMs:1000,nowMs:2000,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:95,minimumScore:NaN});
 assert.equal(r.entryAllowed,false);
});
test("scores above the supported 0-to-100 range are rejected",()=>{
 const r=evaluate({candleStartMs:1000,nowMs:2000,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:101});
 assert.equal(r.entryAllowed,false);
});
