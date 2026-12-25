import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};vm.runInNewContext(fs.readFileSync("frontend/entry-timing.js","utf8"),context);
const evaluate=context.window.SUPER_ONE_ENTRY_TIMING.evaluate;
test("entry timing only opens during first five seconds with verified live data",()=>{
 const x=evaluate({candleStartMs:0,nowMs:3000,durationMs:60000,feedStatus:"LIVE",direction:"CALL",score:70});
 assert.equal(x.entryAllowed,true);assert.equal(x.direction,"CALL");
});
test("snapshot data never authorizes an entry window",()=>{
 const x=evaluate({candleStartMs:0,nowMs:3000,durationMs:60000,feedStatus:"SNAPSHOT",direction:"PUT",score:90});
 assert.equal(x.entryAllowed,false);assert.equal(x.direction,"WAIT");
});
test("checkpoint phase waits for candle open",()=>{
 const x=evaluate({candleStartMs:0,nowMs:30000,durationMs:60000,feedStatus:"LIVE",direction:"PUT",score:80});
 assert.equal(x.phase,"CHECKPOINT");assert.equal(x.entryAllowed,false);
});
