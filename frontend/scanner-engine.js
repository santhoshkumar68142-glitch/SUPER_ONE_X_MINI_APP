"use strict";

/* Forex-only scanner powered by the independent BiQuote FX data adapter.
 * No crypto, stocks, indices, metals or commodities are queried.
 */
(() => {
  const TIMEFRAMES=["1m","5m","15m","30m","1h","4h","1d"];
  const CONCURRENCY=4;
  function ema(values,period){if(values.length<period)return null;let v=values.slice(0,period).reduce((a,b)=>a+b,0)/period;const k=2/(period+1);for(let i=period;i<values.length;i++)v=values[i]*k+v*(1-k);return v;}
  function rsi(values,period=14){if(values.length<=period)return null;let up=0,down=0;for(let i=values.length-period;i<values.length;i++){const d=values[i]-values[i-1];if(d>0)up+=d;else down+=Math.abs(d);}if(!down)return up?100:50;return 100-100/(1+up/down);}
  function analyseCandles(input){
    const now=Date.now(),candles=(Array.isArray(input)?input:[]).filter(c=>c&&Number.isFinite(c.open)&&Number.isFinite(c.high)&&Number.isFinite(c.low)&&Number.isFinite(c.close)&&Number.isFinite(c.timestamp)&&c.timestamp<now);
    if(candles.length<40)return{direction:"WAIT",score:0,suitability:0,rsi:null,atrPercent:null,reason:"At least 40 valid Forex candles are required."};
    const closes=candles.map(c=>c.close),fast=ema(closes,9),slow=ema(closes,21),momentum=rsi(closes,14),last=candles[candles.length-1],prev=candles[candles.length-2];
    let tr=0;for(let i=Math.max(1,candles.length-14);i<candles.length;i++){const c=candles[i],p=candles[i-1];tr+=Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close));}
    const atrPercent=last.close>0?(tr/Math.min(14,candles.length-1)/last.close)*100:null;
    const bull=fast>slow&&last.close>fast&&last.close>prev.close&&momentum>=52&&momentum<=70;
    const bear=fast<slow&&last.close<fast&&last.close<prev.close&&momentum>=30&&momentum<=48;
    const strength=Math.abs((fast-slow)/slow)*100;let direction="WAIT",score=0,reason="Trend, momentum and RSI are not aligned.";
    if(bull){direction="CALL";score=Math.min(82,56+Math.min(strength*4,12)+Math.min((momentum-52)*.35,6));reason="Bullish EMA structure, momentum and RSI confirmation.";}
    else if(bear){direction="PUT";score=Math.min(82,56+Math.min(strength*4,12)+Math.min((48-momentum)*.35,6));reason="Bearish EMA structure, momentum and RSI confirmation.";}
    const volatility=atrPercent!==null&&atrPercent>=.003&&atrPercent<=.8?12:atrPercent!==null&&atrPercent>0&&atrPercent<1.5?6:0;
    return{direction,score:Math.round(score),suitability:direction==="WAIT"?0:Math.min(100,Math.round(score*.85+volatility)),rsi:Number(momentum.toFixed(2)),atrPercent:atrPercent===null?null:Number(atrPercent.toFixed(5)),ema9:fast,ema21:slow,reason,source:"BIQUOTE_FX",dataStatus:"INDICATIVE_PROVIDER_DATA"};
  }
  async function mapLimit(items,limit,fn){const out=new Array(items.length);let cursor=0;await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(cursor<items.length){const i=cursor++;try{out[i]=await fn(items[i],i);}catch(e){out[i]={symbol:items[i],direction:"UNAVAILABLE",score:0,suitability:0,reason:e.message||"Forex candle request failed."};}}}));return out;}
  function combineTimeframeResults(rows){
    const valid=rows.filter(x=>x&&x.direction!=="UNAVAILABLE"),buys=valid.filter(x=>x.direction==="CALL").length,sells=valid.filter(x=>x.direction==="PUT").length;
    const required=Math.max(2,Math.ceil(valid.length*.6));let direction="WAIT";
    if(valid.length>=2&&buys>=required)direction="CALL";else if(valid.length>=2&&sells>=required)direction="PUT";
    const aligned=valid.filter(x=>x.direction===direction),agreement=valid.length?Math.round(aligned.length/valid.length*100):0;
    return{direction,agreement,suitability:direction==="WAIT"?0:Math.round(aligned.reduce((s,x)=>s+x.score,0)/aligned.length),alignedTimeframes:aligned.map(x=>x.timeframe),availableTimeframes:valid.length,requiredTimeframes:required};
  }
  function provider(){const p=window.SUPER_ONE_FOREX_PROVIDER;if(!p)throw new Error("Forex data provider is not loaded.");return p;}
  async function analyseSymbolMultiTimeframe(symbol,timeframes=TIMEFRAMES){
    if(!provider().isForexSymbol(symbol))throw new Error("Only Forex currency pairs are supported.");
    if(!Array.isArray(timeframes)||!timeframes.length||timeframes.some(t=>!TIMEFRAMES.includes(t)))throw new Error("Unsupported Forex timeframe.");
    const details=await mapLimit(timeframes,CONCURRENCY,async timeframe=>{const candles=await provider().getCandles(symbol,timeframe,100);const duration=({"1m":60000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"4h":14400000,"1d":86400000})[timeframe];const complete=candles.filter(c=>c.timestamp+duration<=Date.now());return{timeframe,...analyseCandles(complete)};});
    return{symbol,...combineTimeframeResults(details),timeframes:details,source:"BiQuote MT5-derived Forex feed",dataStatus:"INDICATIVE_PROVIDER_DATA",checkedAt:Date.now()};
  }
  async function scan(options={}){
    const symbols=Array.isArray(options.supportedSymbols)?options.supportedSymbols: (await provider().getProducts()).map(x=>x.id);
    const timeframe=TIMEFRAMES.includes(options.timeframe)?options.timeframe:"1m",limit=Math.max(1,Math.min(30,Number(options.limit)||12));
    const candidates=[...new Set(symbols)].filter(s=>provider().isForexSymbol(s)).slice(0,limit);
    if(!candidates.length)throw new Error("No active Forex pairs are available to scan.");
    const rows=await mapLimit(candidates,CONCURRENCY,async symbol=>{const candles=await provider().getCandles(symbol,timeframe,100);const duration=({"1m":60000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"4h":14400000,"1d":86400000})[timeframe];const complete=candles.filter(c=>c.timestamp+duration<=Date.now());const a=analyseCandles(complete);const last=candles[candles.length-1];return{symbol,timeframe,lastPrice:last?.close??null,...a};});
    rows.sort((a,b)=>b.suitability-a.suitability||b.score-a.score);
    return{source:"BiQuote MT5-derived indicative Forex feed",marketType:"FOREX",timeframe,scanned:candidates.length,available:rows.filter(x=>x.direction!=="UNAVAILABLE").length,failed:rows.filter(x=>x.direction==="UNAVAILABLE").length,scannedAt:Date.now(),rows};
  }
  async function scanMultiTimeframe(options={}){
    const symbols=Array.isArray(options.supportedSymbols)?options.supportedSymbols: (await provider().getProducts()).map(x=>x.id);
    const limit=Math.max(1,Math.min(12,Number(options.limit)||6)),timeframes=Array.isArray(options.timeframes)&&options.timeframes.length?options.timeframes:TIMEFRAMES;
    if(timeframes.some(t=>!TIMEFRAMES.includes(t)))throw new Error("Unsupported Forex timeframe in scanner.");
    const candidates=[...new Set(symbols)].filter(s=>provider().isForexSymbol(s)).slice(0,limit);
    const rows=await mapLimit(candidates,2,async symbol=>{const detail=await analyseSymbolMultiTimeframe(symbol,timeframes);return{symbol,...detail};});
    rows.sort((a,b)=>b.suitability-a.suitability||b.agreement-a.agreement);
    return{source:"BiQuote MT5-derived indicative Forex feed",marketType:"FOREX",timeframes,scanned:candidates.length,scannedAt:Date.now(),rows};
  }
  const api=Object.freeze({scan,scanMultiTimeframe,analyseSymbolMultiTimeframe,combineTimeframeResults,analyseCandles,calculateEMA:ema,calculateRSI:rsi});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_SCANNER=api;
})();
