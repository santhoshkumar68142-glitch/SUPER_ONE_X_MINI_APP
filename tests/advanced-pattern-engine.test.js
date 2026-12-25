import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{addEventListener(){}}};
vm.runInNewContext(fs.readFileSync("frontend/advanced-pattern-engine.js","utf8"),context);
const api=context.window.SUPER_ONE_ADVANCED_PATTERNS;
function candles(n=60){return Array.from({length:n},(_,i)=>{const close=100+i*.03;return {open:close-.01,high:close+.05,low:close-.05,close,volume:100,closed:true};});}
test("advanced engine waits for insufficient history",()=>assert.equal(api.analyse(candles(29)).ready,false));
test("advanced engine returns zones and finite score for valid completed candles",()=>{const out=api.analyse(candles());assert.equal(out.ready,true);assert.ok(out.support.zoneLow<out.support.zoneHigh);assert.ok(out.resistance.zoneLow<out.resistance.zoneHigh);assert.ok(out.score>=0&&out.score<=100);});
test("incomplete and malformed candles are excluded",()=>{const rows=candles(31);rows[30].closed=false;rows[29].high=NaN;assert.equal(api.analyse(rows).ready,false);});
test("inside bar is identified using completed candles",()=>{const rows=candles();const p=rows.at(-2);rows[rows.length-1]={open:p.close,high:p.high-.01,low:p.low+.01,close:p.close,volume:100,closed:true};assert.ok(api.analyse(rows).patterns.includes("INSIDE BAR"));});
test("possible upside fakeout is not labelled as confirmed breakout",()=>{const rows=candles();const prior=rows.slice(-21,-1);const hi=Math.max(...prior.map(c=>c.high));const last=rows.at(-1);last.high=hi+1;last.close=hi-.1;last.open=hi-.2;last.low=hi-.3;last.volume=100;const out=api.analyse(rows);assert.equal(out.breakout,"POSSIBLE UPSIDE FAKEOUT");});
