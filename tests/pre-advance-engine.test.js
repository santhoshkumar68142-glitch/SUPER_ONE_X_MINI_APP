import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};
vm.runInNewContext(fs.readFileSync("frontend/pre-advance-engine.js","utf8"),context);
const engine=context.window.SUPER_ONE_PRE_ADVANCE;
const candles=Array.from({length:60},(_,i)=>({open:100+i,high:102+i,low:99+i,close:101+i,volume:1000,closed:true}));
test("pre-advance requires 50 valid completed candles for EMA50",()=>{
 assert.equal(engine.evaluate({candles:candles.slice(0,49)}).ready,false);
 assert.equal(engine.evaluate({candles}).ready,true);
});
test("pre-advance ignores incomplete or malformed candles",()=>{
 const rows=[...candles];rows[59]={...rows[59],closed:false};
 assert.equal(engine.evaluate({candles:rows}).completedCandles,59);
});
test("flat prices produce neutral RSI rather than false overbought",()=>{
 const flat=Array.from({length:60},()=>({open:100,high:100,low:100,close:100,volume:1000,closed:true}));
 assert.equal(engine.evaluate({candles:flat}).rsi,50);
});
test("pre-advance requires independent relative-volume confirmation",()=>{
 const rows=candles.map(c=>({...c}));rows[59].volume=0;
 const result=engine.evaluate({candles:rows});
 assert.equal(result.direction,"WAIT");
 assert.match(result.reason,/volume confirmation/i);
});
