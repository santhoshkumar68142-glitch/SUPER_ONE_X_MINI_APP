import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};vm.runInNewContext(fs.readFileSync("frontend/signal-quality.js","utf8"),context);
const engine=context.window.SUPER_ONE_SIGNAL_QUALITY;
const base={analysis:{direction:"CALL",score:80},phase:"ENTRY_WINDOW",feedStatus:"LIVE",feedAgeMs:500,candleCount:80,minimumScore:80,mtfConfirmed:true,spreadPercent:0.001};
test("quality filter rejects snapshot feeds",()=>assert.equal(engine.evaluate({...base,feedStatus:"SNAPSHOT"}).direction,"WAIT"));
test("quality filter approves only fresh, complete, MTF-confirmed signals",()=>{const r=engine.evaluate(base);assert.equal(r.direction,"CALL");assert.equal(r.approved,true);});
test("quality filter requires matching MTF confirmation",()=>assert.equal(engine.evaluate({...base,mtfConfirmed:false}).direction,"WAIT"));
test("quality filter rejects stale and negative feed age",()=>{assert.equal(engine.evaluate({...base,feedAgeMs:20000}).direction,"WAIT");assert.equal(engine.evaluate({...base,feedAgeMs:-1}).direction,"WAIT");});
test("quality filter rejects insufficient history and invalid model scores",()=>{assert.equal(engine.evaluate({...base,candleCount:49}).direction,"WAIT");assert.equal(engine.evaluate({...base,analysis:{direction:"CALL",score:120}}).direction,"WAIT");});
test("quality filter rejects unsupported phases and minimum score",()=>{assert.equal(engine.evaluate({...base,phase:"MONITORING"}).direction,"WAIT");assert.equal(engine.evaluate({...base,minimumScore:90}).direction,"WAIT");});

test("quality filter rejects missing or excessive bid/ask spread",()=>{assert.equal(engine.evaluate({...base,spreadPercent:Infinity}).direction,"WAIT");assert.equal(engine.evaluate({...base,spreadPercent:0.2}).direction,"WAIT");});
