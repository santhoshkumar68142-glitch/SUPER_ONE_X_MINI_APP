import test from "node:test";
import assert from "node:assert/strict";
globalThis.window=globalThis;
globalThis.SUPER_ONE_FOREX_PROVIDER={isForexSymbol:s=>/^[A-Z]{6}$/.test(s)&&!s.startsWith("BTC")};
await import("../frontend/scanner-engine.js");
const scanner=globalThis.SUPER_ONE_SCANNER;

test("strict Forex scanner exposes analysis and only documented timeframes",()=>{
 assert.equal(typeof scanner.scan,"function");
 assert.equal(typeof scanner.analyseCandles,"function");
 assert.deepEqual(scanner.TIMEFRAMES,["1m","5m","15m","30m","1h","1d"]);
});
test("EMA is seeded and rejects insufficient history",()=>{
 assert.equal(scanner.calculateEMA([1,2],3),null);
 assert.equal(scanner.calculateEMA([1,2,3,4,5],3),4);
});
test("RSI remains within its mathematical range",()=>{
 const values=Array.from({length:30},(_,i)=>100+i+Math.sin(i)*2);
 const value=scanner.calculateRSI(values,14);
 assert.ok(Number.isFinite(value)&&value>=0&&value<=100);
});
test("strict signal model waits for 100 completed candles",()=>{
 const now=Date.now();
 const candles=Array.from({length:99},(_,i)=>({open:1+i*.0001,high:1.001+i*.0001,low:.999+i*.0001,close:1.0005+i*.0001,volume:0,timestamp:now-(100-i)*60000}));
 const result=scanner.analyseCandles(candles);
 assert.equal(result.direction,"WAIT");
 assert.equal(result.score,0);
 assert.match(result.reason,/100 completed Forex candles/);
});
test("multi-timeframe consensus requires 80 percent aligned across at least four frames",()=>{
 const rows=["CALL","CALL","CALL","CALL","WAIT"].map((direction,i)=>({timeframe:["1m","5m","15m","1h","1d"][i],direction,score:direction==="CALL"?88:0}));
 const result=scanner.combineTimeframeResults(rows);
 assert.equal(result.direction,"CALL");
 assert.equal(result.agreement,80);
 assert.equal(result.alignedTimeframes.length,4);
});
test("mixed multi-timeframe readings remain WAIT",()=>{
 const rows=["CALL","CALL","PUT","PUT","WAIT"].map((direction,i)=>({timeframe:["1m","5m","15m","1h","1d"][i],direction,score:direction==="WAIT"?0:85}));
 const result=scanner.combineTimeframeResults(rows);
 assert.equal(result.direction,"WAIT");
 assert.equal(result.suitability,0);
});
test("selected-pair MTF rejects unsupported intervals before network access",async()=>{
 await assert.rejects(scanner.analyseSymbolMultiTimeframe("EURUSD",["1m","5m","15m","4h"]),/Use four or more supported Forex timeframes/);
});
test("selected-pair MTF rejects invalid symbols",async()=>{
 await assert.rejects(scanner.analyseSymbolMultiTimeframe("BTCUSDT",["1m","5m","15m","1h"]),/Only Forex currency pairs/);
});
