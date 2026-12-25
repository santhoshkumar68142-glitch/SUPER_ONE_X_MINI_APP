import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context={window:{}};
vm.runInNewContext(fs.readFileSync("frontend/paper-analytics.js","utf8"),context);
const analytics=context.window.SUPER_ONE_PAPER_ANALYTICS;
const rows=[
 {id:"a",symbol:"BTCUSDT",timeframe:"1m",expirySeconds:60,result:"WIN",time:1,exitTime:2},
 {id:"b",symbol:"BTCUSDT",timeframe:"1m",expirySeconds:60,result:"LOSS",time:2,exitTime:3},
 {id:"c",symbol:"ETHUSDT",timeframe:"5m",expirySeconds:300,result:"DRAW",time:3,exitTime:4},
 {id:"d",symbol:"ETHUSDT",timeframe:"5m",expirySeconds:300,result:"PENDING",time:4},
 {id:"e",symbol:"BTCUSDT",timeframe:"1m",expirySeconds:120,result:"CANCELLED",time:5}
];

test("paper analytics counts every result status and computes directional hit rate",()=>{
 const s=analytics.summarize(rows);
 assert.equal(s.total,5);assert.equal(s.wins,1);assert.equal(s.losses,1);
 assert.equal(s.draws,1);assert.equal(s.pending,1);assert.equal(s.cancelled,1);
 assert.equal(s.decided,2);assert.equal(s.winRate,50);
 assert.equal(s.netUnits,0);
});

test("paper analytics computes chronological maximum drawdown in units",()=>{
 const s=analytics.summarize([
  {result:"WIN",time:1},{result:"WIN",time:2},{result:"LOSS",time:3},
  {result:"LOSS",time:4},{result:"WIN",time:5}
 ]);
 assert.equal(s.maxDrawdownUnits,2);
});

test("paper analytics breaks down by expiry, asset and timeframe",()=>{
 const s=analytics.summarize(rows);
 assert.equal(s.byExpiry.length,3);
 assert.ok(s.byExpiry.some(x=>x.expirySeconds==="60"&&x.total===2));
 assert.ok(s.bySymbol.some(x=>x.symbol==="BTCUSDT"&&x.total===3));
 assert.ok(s.byTimeframe.some(x=>x.timeframe==="5m"&&x.total===2));
});

test("history filters combine result, expiry and asset",()=>{
 assert.equal(analytics.filter(rows,{result:"WIN",expiry:60,symbol:"btc"}).map(x=>x.id).join(","),"a");
 assert.equal(analytics.filter(rows,{result:"ALL",expiry:"ALL",symbol:"eth"}).map(x=>x.id).join(","),"c,d");
});

test("history filter excludes malformed records and accepts all results",()=>{
 assert.equal(analytics.filter([...rows,{result:"BROKEN"}]).length,5);
 assert.equal(analytics.filter(null).length,0);
 assert.equal(analytics.filter(rows,{result:"PENDING"}).length,1);
});

test("empty analytics return safe zero statistics",()=>{
 const s=analytics.summarize([]);
 assert.equal(s.total,0);assert.equal(s.winRate,null);assert.equal(s.netUnits,0);
 assert.equal(s.maxDrawdownUnits,0);
});

test("equity curve is chronological and ignores pending and cancelled records",()=>{
 const curve=analytics.equityCurve([
  {result:"LOSS",exitTime:3},{result:"PENDING",time:4},
  {result:"WIN",exitTime:1},{result:"CANCELLED",time:2}
 ]);
 assert.equal(curve.length,2);
 assert.equal(curve[0].units,1);
 assert.equal(curve[1].units,0);
});
test("CSV export includes stable headers and safely escapes CSV fields",()=>{
 const csv=analytics.toCsv([{time:1,symbol:'BTC,"TEST" PAIR',direction:"CALL",result:"WIN"}]);
 assert.ok(csv.startsWith("time,symbol,direction"));
 assert.ok(csv.includes('"BTC,""TEST"" PAIR"'));
 assert.ok(csv.includes("CALL"));
});
test("CSV export handles empty and invalid collections",()=>{
 assert.equal(analytics.toCsv([]).split("\\r\\n").length,1);
 assert.equal(analytics.toCsv(null).split("\\r\\n").length,1);
});
