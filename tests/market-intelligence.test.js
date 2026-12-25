import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{addEventListener(){}}};
vm.runInNewContext(fs.readFileSync("frontend/market-intelligence.js","utf8"),context);
const api=context.window.SUPER_ONE_INTELLIGENCE;
function candles(n=80){return Array.from({length:n},(_,i)=>{const close=100+i*.5;return {open:close-.2,high:close+.4,low:close-.4,close,volume:100+i,closed:true};});}
test("market intelligence computes trend, levels and volatility",()=>{const result=api.analyse(candles());assert.equal(result.ready,true);assert.equal(result.trend,"Bullish alignment");assert.ok(result.support<result.resistance);assert.ok(result.rsi>=0&&result.rsi<=100);});
test("market intelligence refuses insufficient history",()=>{assert.equal(api.analyse(candles(10)).ready,false);});
