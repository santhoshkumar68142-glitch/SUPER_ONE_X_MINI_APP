"use strict";
(() => {
  const ema=(values,period)=>{
    if(values.length<period)return null;
    const k=2/(period+1);
    let value=values.slice(0,period).reduce((sum,n)=>sum+n,0)/period;
    for(let i=period;i<values.length;i++)value=values[i]*k+value*(1-k);
    return value;
  };
  function evaluate(input={}) {
    const candles=Array.isArray(input.candles)?input.candles.filter(c=>
      c&&c.closed===true&&[c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)&&
      c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&c.volume>=0
    ):[];
    if(candles.length<50)return {ready:false,direction:"WAIT",score:0,rsi:null,factors:[],reason:"At least 50 valid completed candles are required for EMA50 pre-advance analysis.",completedCandles:candles.length};
    const closes=candles.map(c=>c.close),last=candles.at(-1),previous=candles.at(-2);
    const e9=ema(closes,9),e21=ema(closes,21),e50=ema(closes,50);
    let gains=0,losses=0;
    for(let i=closes.length-14;i<closes.length;i++){const change=closes[i]-closes[i-1];if(change>0)gains+=change;else losses-=change;}
    const avgGain=gains/14,avgLoss=losses/14;
    const rsi=avgGain===0&&avgLoss===0?50:avgLoss===0?100:100-100/(1+avgGain/avgLoss);
    const baseline=candles.slice(-21,-1).reduce((sum,c)=>sum+c.volume,0)/20;
    const volumeConfirmed=baseline>0&&last.volume>=baseline*0.6;
    const checks=[
      {name:"EMA 9/21/50 alignment",call:e9>e21&&e21>e50,put:e9<e21&&e21<e50},
      {name:"Price momentum",call:last.close>previous.close&&last.close>e9,put:last.close<previous.close&&last.close<e9},
      {name:"RSI directional zone",call:rsi>=50&&rsi<=68,put:rsi>=32&&rsi<50}
    ];
    const call=checks.filter(x=>x.call).length,put=checks.filter(x=>x.put).length;
    let direction="WAIT",score=0;
    if(volumeConfirmed&&call===3&&call>put){direction="CALL";score=100;}
    else if(volumeConfirmed&&put===3&&put>call){direction="PUT";score=100;}
    const factors=direction==="WAIT"?[]:checks.filter(x=>x[direction==="CALL"?"call":"put"]).map(x=>x.name).concat("Relative volume confirmed");
    const reason=direction==="WAIT"
      ?(!volumeConfirmed?"Relative volume confirmation is missing; WAIT.":"Trend, momentum and RSI are not fully aligned; WAIT.")
      :"All directional factors and relative volume aligned on completed candles.";
    return {ready:true,direction,score,rsi:Number(rsi.toFixed(2)),factors,reason,completedCandles:candles.length,ema9:e9,ema21:e21,ema50:e50,relativeVolume:baseline>0?Number((last.volume/baseline).toFixed(2)):null};
  }
  const api=Object.freeze({evaluate});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_PRE_ADVANCE=api;
})();