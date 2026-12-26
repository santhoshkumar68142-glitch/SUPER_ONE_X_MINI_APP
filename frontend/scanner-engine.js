"use strict";

/* Forex-only scanner using provider-supported completed OHLC bars. */
(() => {
  const TIMEFRAMES = ["1m","5m","15m","30m","1h","1d"];
  const DURATIONS = {"1m":60,"5m":300,"15m":900,"30m":1800,"1h":3600,"1d":86400};
  const CONCURRENCY = 3;

  function ema(values, period) {
    if (values.length < period) return null;
    let value = values.slice(0, period).reduce((sum, item) => sum + item, 0) / period;
    const k = 2 / (period + 1);
    for (let i = period; i < values.length; i++) value = values[i] * k + value * (1 - k);
    return value;
  }
  function rsi(values, period = 14) {
    if (values.length <= period) return null;
    let gain = 0, loss = 0;
    for (let i = values.length - period; i < values.length; i++) {
      const change = values[i] - values[i - 1];
      if (change > 0) gain += change; else loss -= change;
    }
    if (loss === 0) return gain ? 100 : 50;
    return 100 - 100 / (1 + gain / loss);
  }
  function atr(candles, period = 14) {
    if (candles.length <= period) return null;
    const ranges = [];
    for (let i = candles.length - period; i < candles.length; i++) {
      const current = candles[i], previous = candles[i - 1];
      ranges.push(Math.max(current.high - current.low, Math.abs(current.high - previous.close), Math.abs(current.low - previous.close)));
    }
    return ranges.reduce((a,b)=>a+b,0) / ranges.length;
  }
  function adx(candles, period = 14) {
    if (candles.length < period * 2 + 1) return null;
    let plus = 0, minus = 0, tr = 0;
    for (let i = candles.length - period; i < candles.length; i++) {
      const c = candles[i], p = candles[i - 1];
      const up = c.high - p.high, down = p.low - c.low;
      if (up > down && up > 0) plus += up;
      if (down > up && down > 0) minus += down;
      tr += Math.max(c.high-c.low,Math.abs(c.high-p.close),Math.abs(c.low-p.close));
    }
    if (!tr) return 0;
    const pdi = 100 * plus / tr, mdi = 100 * minus / tr;
    return pdi + mdi ? 100 * Math.abs(pdi-mdi)/(pdi+mdi) : 0;
  }
  function analyseCandles(input) {
    const candles = (Array.isArray(input) ? input : []).filter(c =>
      c && Number.isFinite(c.open) && Number.isFinite(c.high) &&
      Number.isFinite(c.low) && Number.isFinite(c.close) &&
      Number.isFinite(c.timestamp) && c.timestamp < Date.now() &&
      c.low > 0 && c.high >= Math.max(c.open,c.close) && c.low <= Math.min(c.open,c.close)
    );
    if (candles.length < 100) return {
      direction:"WAIT", score:0, suitability:0, rsi:null, adx:null, atrPercent:null,
      reason:"At least 100 completed Forex candles are required for the strict model."
    };
    const closes = candles.map(c=>c.close);
    const fast = ema(closes,9), mid = ema(closes,21), slow = ema(closes,50), long = ema(closes,100);
    const momentum = rsi(closes,14), volatility = atr(candles,14), trend = adx(candles,14);
    const last = candles[candles.length-1], previous = candles[candles.length-2];
    const range = Math.max(last.high-last.low, last.close*1e-8);
    const body = Math.abs(last.close-last.open);
    const closeLocation = (last.close-last.low)/range;
    const bodyRatio = body/range;
    const atrPercent = volatility && last.close ? volatility/last.close*100 : null;
    if (![fast,mid,slow,long,momentum,volatility,trend,atrPercent].every(Number.isFinite)) {
      return {direction:"WAIT",score:0,suitability:0,rsi:momentum,adx:trend,atrPercent,reason:"Indicator history is incomplete."};
    }
    const bullish = fast>mid && mid>slow && slow>long && last.close>fast &&
      last.close>previous.close && momentum>=53 && momentum<=68 &&
      closeLocation>=0.68 && bodyRatio>=0.35;
    const bearish = fast<mid && mid<slow && slow<long && last.close<fast &&
      last.close<previous.close && momentum>=32 && momentum<=47 &&
      closeLocation<=0.32 && bodyRatio>=0.35;
    const volatilityOK = atrPercent>=0.002 && atrPercent<=0.45;
    const trendOK = trend>=18;
    let direction="WAIT", score=0;
    const reasons=[];
    if (!volatilityOK) reasons.push("volatility outside the preferred range");
    if (!trendOK) reasons.push("trend strength below ADX 18");
    if (bullish && volatilityOK && trendOK) {
      direction="CALL";
      score=Math.min(96,72+(trend-18)*0.65+(momentum-53)*0.45+bodyRatio*5);
    } else if (bearish && volatilityOK && trendOK) {
      direction="PUT";
      score=Math.min(96,72+(trend-18)*0.65+(47-momentum)*0.45+bodyRatio*5);
    } else {
      if (!bullish && !bearish) reasons.push("EMA 9/21/50/100, momentum and candle close do not align");
    }
    return {
      direction, score:Math.round(score), suitability:direction==="WAIT"?0:Math.round(score),
      rsi:Number(momentum.toFixed(2)), adx:Number(trend.toFixed(2)),
      atrPercent:Number(atrPercent.toFixed(5)), ema9:fast,ema21:mid,ema50:slow,ema100:long,
      reason:direction==="WAIT"?(reasons.join("; ")||"No strict directional setup."):"EMA stack, ADX, RSI, ATR and candle-body confirmation passed.",
      source:"SIFTINGIO_FX",dataStatus:"PROVIDER_CANDLES"
    };
  }
  async function mapLimit(items, limit, fn) {
    const out=new Array(items.length);let cursor=0;
    await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{
      while(cursor<items.length){const i=cursor++;try{out[i]=await fn(items[i],i);}catch(error){out[i]={symbol:items[i],direction:"UNAVAILABLE",score:0,suitability:0,reason:error.message||"Forex candle request failed."};}}
    }));
    return out;
  }
  function combineTimeframeResults(rows) {
    const valid=rows.filter(x=>x&&x.direction!=="UNAVAILABLE"&&x.direction!=="WAIT");
    const buys=valid.filter(x=>x.direction==="CALL").length,sells=valid.filter(x=>x.direction==="PUT").length;
    const required=Math.max(3,Math.ceil(rows.length*0.8));
    let direction="WAIT";
    if(rows.length>=4&&buys>=required)direction="CALL";
    else if(rows.length>=4&&sells>=required)direction="PUT";
    const aligned=valid.filter(x=>x.direction===direction);
    return{direction,agreement:rows.length?Math.round(aligned.length/rows.length*100):0,
      suitability:direction==="WAIT"?0:Math.round(aligned.reduce((sum,x)=>sum+x.score,0)/aligned.length),
      alignedTimeframes:aligned.map(x=>x.timeframe),availableTimeframes:rows.filter(x=>x.direction!=="UNAVAILABLE").length,
      requiredTimeframes:required};
  }
  function provider(){const p=window.SUPER_ONE_FOREX_PROVIDER;if(!p)throw new Error("Forex data provider is not loaded.");return p;}
  async function analyseSymbolMultiTimeframe(symbol,timeframes=TIMEFRAMES) {
    if(!provider().isForexSymbol(symbol))throw new Error("Only Forex currency pairs are supported.");
    if(!Array.isArray(timeframes)||timeframes.length<4||timeframes.some(t=>!TIMEFRAMES.includes(t)))throw new Error("Use four or more supported Forex timeframes.");
    const details=await mapLimit(timeframes,CONCURRENCY,async timeframe=>{
      const candles=await provider().getCandles(symbol,timeframe,120);
      const complete=candles.filter(c=>c.closed===true);
      return{timeframe,...analyseCandles(complete)};
    });
    return{symbol,...combineTimeframeResults(details),timeframes:details,source:"SiftingIO aggregated Forex data",dataStatus:"PROVIDER_CANDLES",checkedAt:Date.now()};
  }
  async function scan(options={}) {
    const symbols=Array.isArray(options.supportedSymbols)?options.supportedSymbols:(await provider().getProducts()).map(x=>x.id);
    const timeframe=TIMEFRAMES.includes(options.timeframe)?options.timeframe:"1m";
    const limit=Math.max(1,Math.min(5,Number(options.limit)||5));
    const candidates=[...new Set(symbols)].filter(s=>provider().isForexSymbol(s)).slice(0,limit);
    if(!candidates.length)throw new Error("No active Forex pairs are available to scan.");
    const rows=await mapLimit(candidates,CONCURRENCY,async symbol=>{
      const candles=await provider().getCandles(symbol,timeframe,120);
      const a=analyseCandles(candles.filter(c=>c.closed===true));
      return{symbol,timeframe,lastPrice:candles[candles.length-1]?.close??null,...a};
    });
    rows.sort((a,b)=>b.suitability-a.suitability||b.score-a.score);
    return{source:"SiftingIO Forex data",marketType:"FOREX",timeframe,scanned:candidates.length,
      available:rows.filter(x=>x.direction!=="UNAVAILABLE").length,
      failed:rows.filter(x=>x.direction==="UNAVAILABLE").length,scannedAt:Date.now(),rows};
  }
  async function scanMultiTimeframe(options={}) {
    const symbols=Array.isArray(options.supportedSymbols)?options.supportedSymbols:(await provider().getProducts()).map(x=>x.id);
    const limit=Math.max(1,Math.min(5,Number(options.limit)||5));
    const timeframes=Array.isArray(options.timeframes)&&options.timeframes.length?options.timeframes:TIMEFRAMES.slice(0,5);
    if(timeframes.length<4||timeframes.some(t=>!TIMEFRAMES.includes(t)))throw new Error("Use four or more supported Forex timeframes.");
    const candidates=[...new Set(symbols)].filter(s=>provider().isForexSymbol(s)).slice(0,limit);
    const rows=await mapLimit(candidates,1,async symbol=>({symbol,...await analyseSymbolMultiTimeframe(symbol,timeframes)}));
    rows.sort((a,b)=>b.suitability-a.suitability||b.agreement-a.agreement);
    return{source:"SiftingIO Forex data",marketType:"FOREX",timeframes,scanned:candidates.length,scannedAt:Date.now(),rows};
  }
  const api=Object.freeze({scan,scanMultiTimeframe,analyseSymbolMultiTimeframe,combineTimeframeResults,analyseCandles,calculateEMA:ema,calculateRSI:rsi,TIMEFRAMES});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_SCANNER=api;
})();
