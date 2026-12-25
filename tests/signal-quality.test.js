import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};
vm.runInNewContext(fs.readFileSync("frontend/signal-quality.js","utf8"),context);
const engine=context.window.SUPER_ONE_SIGNAL_QUALITY;
test("quality filter rejects snapshot feeds",()=>{const r=engine.evaluate({analysis:{direction:"CALL",score:90},phase:"ENTRY_WINDOW",feedStatus:"SNAPSHOT",feedAgeMs:10,candleCount:100,mtfConfirmed:true});assert.equal(r.direction,"WAIT");assert.equal(r.approved,false);});
test("quality filter accepts fresh live checkpoint with sufficient score",()=>{const r=engine.evaluate({analysis:{direction:"PUT",score:75},phase:"CHECKPOINT",feedStatus:"LIVE",feedAgeMs:1000,candleCount:80,minimumScore:60,mtfConfirmed:true});assert.equal(r.direction,"PUT");assert.equal(r.approved,true);});
test("quality filter rejects stale data and low scores",()=>{const r=engine.evaluate({analysis:{direction:"CALL",score:55},phase:"ENTRY_WINDOW",feedStatus:"LIVE",feedAgeMs:20000,candleCount:80,minimumScore:60,mtfConfirmed:true});assert.equal(r.direction,"WAIT");assert.equal(r.reasons.length,2);});

test("quality filter requires matching multi-timeframe confirmation",()=>{const r=engine.evaluate({analysis:{direction:"CALL",score:80},phase:"ENTRY_WINDOW",feedStatus:"LIVE",feedAgeMs:500,candleCount:90,minimumScore:60,mtfConfirmed:false});assert.equal(r.direction,"WAIT");assert.ok(r.reasons.some(x=>x.includes("multi-timeframe")));});
