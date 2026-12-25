import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};vm.runInNewContext(fs.readFileSync("frontend/ict-smc-engine.js","utf8"),context);
const engine=context.window.SUPER_ONE_ICT_SMC;
test("ICT/SMC diagnostics report transparent candle-derived labels",()=>{
 const rows=Array.from({length:40},(_,i)=>({open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
 const result=engine.analyse(rows);assert.equal(result.ready,true);assert.ok(result.structure);assert.ok(result.note.includes("No order book"));
});
test("ICT/SMC requires sufficient candles",()=>assert.equal(engine.analyse([]).ready,false));
