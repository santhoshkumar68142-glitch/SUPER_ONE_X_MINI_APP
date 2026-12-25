"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const average = values => values.reduce((a,b)=>a+b,0)/values.length;
  function ema(values, period) {
    if (values.length < period) return null;
    let value = average(values.slice(0,period)), k = 2/(period+1);
    for (let i=period;i<values.length;i++) value = values[i]*k+value*(1-k);
    return value;
  }
  function rsi(values, period=14) {
    if (values.length <= period) return null;
    let gain=0, loss=0;
    for(let i=values.length-period;i<values.length;i++){const d=values[i]-values[i-1];if(d>0)gain+=d;else loss-=d;}
    if(loss===0)return 100;
    return 100-100/(1+(gain/period)/(loss/period));
  }
  function analyse(candles) {
    const rows = Array.isArray(candles) ? candles.filter(c=>c && [c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)) : [];
    if(rows.length<30)return {ready:false,reason:"Need at least 30 valid completed candles."};
    const closes=rows.map(c=>c.close), last=rows.at(-1), prev=rows.at(-2);
    const e9=ema(closes,9),e21=ema(closes,21),e50=ema(closes,50);
    const rs=rsi(closes), typical=rows.slice(-20).map(c=>(c.high+c.low+c.close)/3);
    const mid=average(typical), variance=average(typical.map(v=>(v-mid)**2)), sd=Math.sqrt(variance);
    const tr=rows.slice(-14).map((c,i)=>Math.max(c.high-c.low,Math.abs(c.high-(rows[Math.max(0,rows.length-15+i)].close)),Math.abs(c.low-(rows[Math.max(0,rows.length-15+i)].close))));
    const atr=average(tr);
    const macdFast=ema(closes,12),macdSlow=ema(closes,26),macdLine=macdFast-macdSlow;
    const support=Math.min(...rows.slice(-20).map(c=>c.low)), resistance=Math.max(...rows.slice(-20).map(c=>c.high));
    const range=last.high-last.low, body=Math.abs(last.close-last.open);
    const patterns=[];
    if(range>0 && body/range<0.12)patterns.push("Doji-like candle");
    if(range>0 && (Math.min(last.open,last.close)-last.low)/range>0.6 && body/range<0.35)patterns.push("Lower-wick rejection");
    if(range>0 && (last.high-Math.max(last.open,last.close))/range>0.6 && body/range<0.35)patterns.push("Upper-wick rejection");
    if(last.close>last.open && prev.close<prev.open && last.close>prev.open && last.open<prev.close)patterns.push("Bullish engulfing");
    if(last.close<last.open && prev.close>prev.open && last.open>prev.close && last.close<prev.open)patterns.push("Bearish engulfing");
    const volumeAvg=average(rows.slice(-20).map(c=>c.volume));
    const volatilityPct=last.close ? atr/last.close*100 : 0;
    const trend=e9>e21 && e21>e50?"Bullish alignment":e9<e21 && e21<e50?"Bearish alignment":"Mixed / ranging";
    const swingHigh=rows.slice(-5).every((c,i,a)=>i===0||c.high>=a[i-1].high);
    const swingLow=rows.slice(-5).every((c,i,a)=>i===0||c.low<=a[i-1].low);
    return {ready:true,ema9:e9,ema21:e21,ema50:e50,rsi:rs,macd:macdLine,atr,volatilityPct,support,resistance,trend,patterns,volumeRatio:volumeAvg?last.volume/volumeAvg:0,bbUpper:mid+2*sd,bbLower:mid-2*sd,structure:swingHigh?"Recent higher-high sequence":swingLow?"Recent lower-low sequence":"No clear 5-candle swing sequence",lastClose:last.close};
  }
  function render(data) {
    if(!data.ready){["intelTrend","intelRsi","intelMacd","intelAtr","intelSupport","intelResistance","intelVolatility","intelPatterns","intelStructure"].forEach(id=>{if($(id))$(id).textContent="WAITING";});if($("intelNote"))$("intelNote").textContent=data.reason;return;}
    const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:6}):"--";
    const values={intelTrend:data.trend,intelRsi:fmt(data.rsi),intelMacd:fmt(data.macd),intelAtr:fmt(data.atr),intelSupport:fmt(data.support),intelResistance:fmt(data.resistance),intelVolatility:fmt(data.volatilityPct)+"%",intelPatterns:data.patterns.length?data.patterns.join(", "):"No listed pattern",intelStructure:data.structure};
    Object.entries(values).forEach(([id,value])=>{if($(id))$(id).textContent=value;});
    if($("intelNote"))$("intelNote").textContent="EMA 9/21/50, RSI 14, MACD line, ATR 14 and 20-candle range levels. ICT/SMC labels are descriptive swing-structure heuristics, not institutional order-flow data.";
  }
  window.addEventListener("super-one:analysis",event=>{const rows=(event.detail.candles||[]).filter(c=>c.closed);render(analyse(rows));});
  window.SUPER_ONE_INTELLIGENCE=Object.freeze({analyse});
})();