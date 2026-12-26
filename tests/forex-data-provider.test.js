import test from "node:test";
import assert from "node:assert/strict";

globalThis.window=globalThis;
globalThis.location={origin:"https://mini.test",protocol:"https:",host:"mini.test"};
globalThis.Telegram={WebApp:{initData:"signed-telegram-init-data"}};
await import("../frontend/forex-data-provider.js");
const provider=globalThis.SUPER_ONE_FOREX_PROVIDER;

test("SiftingIO adapter accepts currency pairs and rejects metals, crypto and OTC",()=>{
 assert.equal(provider.id,"siftingio");
 assert.equal(provider.isForexSymbol("EURUSD"),true);
 assert.equal(provider.isForexSymbol("GBP/JPY"),true);
 assert.equal(provider.isForexSymbol("BTCUSDT"),false);
 assert.equal(provider.isForexSymbol("XAUUSD"),false);
 assert.equal(provider.isForexSymbol("EURUSD_OTC"),false);
});

test("catalogue probes the real Forex quote endpoint and exposes only currency pairs",async()=>{
 const original=globalThis.fetch;let requested="";
 globalThis.fetch=async(url,options)=>{
  requested=String(url);
  assert.equal(options.headers.get("X-Telegram-Init-Data"),"signed-telegram-init-data");
  return new Response(JSON.stringify({s:"EURUSD",b:"1.1",a:"1.1002",t:Date.now()}),{status:200});
 };
 try{
  const rows=await provider.getProducts(true);
  assert.match(requested,/market-data\/v1\/last\/quote\/forex\/EURUSD$/);
  assert.ok(rows.length>=7);
  assert.ok(rows.every(row=>provider.isForexSymbol(row.id)));
  assert.equal(rows.some(row=>row.id==="XAUUSD"),false);
 }finally{globalThis.fetch=original;}
});

test("historical bars are normalized and unsupported timeframes are rejected",async()=>{
 const original=globalThis.fetch,timestamp=Math.floor(Date.now()/60000)*60000-60000;
 globalThis.fetch=async(url,options)=>{
  const parsed=new URL(String(url));
  assert.match(parsed.pathname,/market-data\/v1\/hist\/forex\/EURUSD\/bars$/);
  assert.equal(parsed.searchParams.get("interval"),"1m");
  assert.equal(parsed.searchParams.get("order"),"desc");
  assert.equal(options.headers.get("X-Telegram-Init-Data"),"signed-telegram-init-data");
  return new Response(JSON.stringify({meta:{symbol:"EURUSD",interval:"1m"},data:[{t:timestamp,o:1.1,h:1.12,l:1.09,c:1.11,v:0}]}),{status:200});
 };
 try{
  const candles=await provider.getCandles("EURUSD","1m",100);
  assert.equal(candles.length,1);
  assert.equal(candles[0].instrument,"EURUSD");
  assert.equal(candles[0].close,1.11);
  assert.equal(candles[0].provider,"siftingio");
  await assert.rejects(provider.getCandles("XAUUSD","1m",100),/Only six-letter Forex/);
  await assert.rejects(provider.getCandles("EURUSD","4h",100),/Unsupported SiftingIO Forex timeframe/);
 }finally{globalThis.fetch=original;}
});

test("live adapter obtains a short-lived Worker ticket and accepts only matching FX ticks",async()=>{
 const originalFetch=globalThis.fetch,OriginalWebSocket=globalThis.WebSocket;
 const calls=[];
 globalThis.fetch=async(url,options)=>{
  calls.push(String(url));
  assert.equal(options.headers.get("X-Telegram-Init-Data"),"signed-telegram-init-data");
  return new Response(JSON.stringify({ticket:"signed-ticket"}),{status:200});
 };
 class MockWebSocket{
  static OPEN=1;
  constructor(url){this.url=url;this.readyState=1;MockWebSocket.instance=this;setImmediate(()=>this.onopen?.());}
  send(){}
  close(){this.readyState=3;this.onclose?.({reason:"closed"});}
  emit(frame){this.onmessage?.({data:JSON.stringify(frame)});}
 }
 globalThis.WebSocket=MockWebSocket;
 const ticks=[],statuses=[];
 try{
  const socket=provider.createTickerSocket("EURUSD","1m",{onTick:x=>ticks.push(x),onStatus:x=>statuses.push(x)});
  await new Promise(resolve=>setImmediate(resolve));
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(MockWebSocket.instance.url,/market-stream\?ticket=signed-ticket/);
  MockWebSocket.instance.emit({f:"status",status:"CONNECTED"});
  MockWebSocket.instance.emit({f:"tick",class:"fx",s:"GBPUSD",b:1.2,a:1.2002,t:Date.now()});
  MockWebSocket.instance.emit({f:"tick",class:"fx",s:"EURUSD",b:1.1,a:1.1002,t:Date.now()});
  assert.deepEqual(statuses,["CONNECTING","CONNECTED"]);
  assert.equal(ticks.length,1);
  assert.equal(ticks[0].price,1.1001);
  assert.equal(calls[0],"https://mini.test/market-ticket");
  socket.close();
 }finally{globalThis.fetch=originalFetch;globalThis.WebSocket=OriginalWebSocket;}
});
