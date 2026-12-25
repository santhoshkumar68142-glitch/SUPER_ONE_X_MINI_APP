import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const context={window:{}};
vm.runInNewContext(fs.readFileSync("frontend/strategy-lab.js","utf8"),context);
const lab=context.window.SUPER_ONE_STRATEGY_LAB;
function sample(count=160){
 const rows=[];let close=100;
 for(let i=0;i<count;i++){
  const open=close;close+=i%37<19?0.8:-0.65;
  rows.push({time:i,open,high:Math.max(open,close)+.2,low:Math.min(open,close)-.2,close,volume:100+(i%11)*8,closeTime:Date.now()-1000000+(i*1000)});
 }
 return rows;
}
test("strategy lab compares three strategies on historical candles",()=>{
 const result=lab.compare(sample());
 assert.equal(result.strategies.length,3);
 assert.ok(result.candlesTested>=50);
 for(const row of result.strategies){assert.ok(row.trades>=0);assert.equal(row.wins+row.losses+row.draws,row.trades);}
});
test("strategy lab rejects non-array input",()=>assert.throws(()=>lab.compare(null),/array/));
test("strategy lab does not test an unclosed final candle",()=>{
 const rows=sample();rows[rows.length-1].closeTime=Date.now()+60000;
 const result=lab.compare(rows);assert.equal(result.candlesTested,rows.length-1);
});
