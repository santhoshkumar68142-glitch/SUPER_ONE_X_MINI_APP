"use strict";
(() => {
  function evaluate(input = {}) {
    const candles = Array.isArray(input.candles) ? input.candles.filter(c =>
      c && c.closed === true && [c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)
    ) : [];
    if (candles.length < 40) return { ready:false, direction:"WAIT", score:0, factors:[], reason:"At least 40 completed candles are required for pre-advance analysis." };
    const closes=candles.map(c=>c.close);
    const ema=(values,period)=>{if(values.length<period)return null;const k=2/(period+1);let v=values.slice(0,period).reduce((a,b)=>a+b,0)/period;for(let i=period;i<values.length;i++)v=values[i]*k+v*(1-k);return v;};
    const e9=ema(closes,9),e21=ema(closes,21),e50=ema(closes,50);
    const last=candles[candles.length-1],prev=candles[candles.length-2];
    let gains=0,losses=0;
    for(let i=closes.length-14;i<closes.length;i++){const d=closes[i]-closes[i-1];if(d>0)gains+=d;else losses-=d;}
    const avgGain=gains/14,avgLoss=losses/14;
    const rsi=avgLoss===0?100:100-100/(1+avgGain/avgLoss);
    const avgVol=candles.slice(-20).reduce((s,c)=>s+c.volume,0)/20;
    const checks=[
      {name:"EMA trend",call:e9>e21&&e21>e50,put:e9<e21&&e21<e50},
      {name:"Momentum",call:last.close>prev.close&&last.close>e9,put:last.close<prev.close&&last.close<e9},
      {name:"RSI zone",call:rsi>=50&&rsi<=68,put:rsi>=32&&rsi<=50},
      {name:"Volume",call:last.volume>=avgVol*.6,put:last.volume>=avgVol*.6}
    ];
    const call=checks.filter(x=>x.call).length,put=checks.filter(x=>x.put).length;
    let direction="WAIT",score=0;
    if(call>=3&&call>put){direction="CALL";score=Math.round(call/4*100);}
    if(put>=3&&put>call){direction="PUT";score=Math.round(put/4*100);}
    return {ready:true,direction,score,rsi:Number(rsi.toFixed(2)),factors:checks.filter(x=>direction==="CALL"?x.call:direction==="PUT"?x.put:false).map(x=>x.name),reason:direction==="WAIT"?"Pre-advance conditions are mixed; WAIT.":"Completed-candle factors aligned: "+checks.filter(x=>direction==="CALL"?x.call:x.put).map(x=>x.name).join(", ")+".",completedCandles:candles.length};
  }
  const api=Object.freeze({evaluate});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_PRE_ADVANCE=api;
})();