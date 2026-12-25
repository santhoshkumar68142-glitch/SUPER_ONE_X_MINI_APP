import test from "node:test";
import assert from "node:assert/strict";
import quality from "../frontend/signal-quality.js";
test("quality filter rejects snapshot feeds",()=>{const r=quality.evaluate({analysis:{direction:"CALL",score:90},phase:"ENTRY_WINDOW",feedStatus:"SNAPSHOT",feedAgeMs:10,candleCount:100});assert.equal(r.direction,"WAIT");assert.equal(r.approved,false);});
test("quality filter requires fresh live feed and checkpoint",()=>{const r=quality.evaluate({analysis:{direction:"PUT",score:75},phase:"CHECKPOINT",feedStatus:"LIVE",feedAgeMs:1000,candleCount:80,minimumScore:60});assert.equal(r.direction,"PUT");assert.equal(r.approved,true);});
test("quality filter rejects stale data and low scores",()=>{const r=quality.evaluate({analysis:{direction:"CALL",score:55},phase:"ENTRY_WINDOW",feedStatus:"LIVE",feedAgeMs:20000,candleCount:80,minimumScore:60});assert.equal(r.direction,"WAIT");assert.equal(r.reasons.length,2);});
