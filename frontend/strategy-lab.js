"use strict";

/*
 * SUPER ONE X — Strategy comparison laboratory.
 * Uses only candles available at each decision point; outcome is next-candle
 * direction. This is exploratory research, not a broker payout simulation.
 */
(() => {
  const average = values => values.reduce((sum,value)=>sum+value,0)/values.length;
  function ema(values, period) {
    if(values.length<period)return null;
    let value=average(values.slice(0,period)),factor=2/(period+1);
    for(let i=period;i<values.length;i++)value=values[i]*factor+value*(1-factor);
    return value;
  }
  function rsi(values,period=14) {
    if(values.length<=period)return 50;
    let gains=0,losses=0;
    for(let i=values.length-period;i<values.length;i++){const change=values[i]-values[i-1];if(change>0)gains+=change;else losses-=change;}
    if(losses===0)return gains===0?50:100;
    return 100-100/(1+(gains/period)/(losses/period));
  }
  function directionFor(name,history) {
    const closes=history.map(c=>c.close),last=history.at(-1),previous=history.at(-2);
    const fast=ema(closes,9),slow=ema(closes,21),momentum=rsi(closes);
    if(name==="trend"){
      if(fast>slow&&momentum>=50&&momentum<=72)return "CALL";
      if(fast<slow&&momentum>=28&&momentum<50)return "PUT";
    }
    if(name==="momentum"){
      if(momentum>=58&&last.close>previous.close)return "CALL";
      if(momentum<=42&&last.close<previous.close)return "PUT";
    }
    if(name==="breakout"&&history.length>=22){
      const prior=history.slice(-21,-1),high=Math.max(...prior.map(c=>c.high)),low=Math.min(...prior.map(c=>c.low));
      const volumeAverage=average(prior.map(c=>c.volume));
      if(last.close>high&&last.volume>volumeAverage*1.15)return "CALL";
      if(last.close<low&&last.volume>volumeAverage*1.15)return "PUT";
    }
    return "WAIT";
  }
  function score(trades) {
    const wins=trades.filter(t=>t.result==="WIN").length;
    const losses=trades.filter(t=>t.result==="LOSS").length;
    const draws=trades.filter(t=>t.result==="DRAW").length;
    const decided=wins+losses;
    return {trades:trades.length,wins,losses,draws,winRate:decided?wins/decided*100:null,results:trades.slice(-20).reverse()};
  }
  function compare(input) {
    if(!Array.isArray(input))throw new TypeError("Strategy candles must be an array.");
    const candles=input.filter(c=>c&&[c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)&&c.closeTime< Date.now());
    const names=["trend","momentum","breakout"];
    const trades=Object.fromEntries(names.map(name=>[name,[]]));
    for(let i=50;i<candles.length-1;i++){
      const history=candles.slice(0,i+1),next=candles[i+1];
      for(const name of names){
        const direction=directionFor(name,history);
        if(direction==="WAIT")continue;
        const result=next.close===next.open?"DRAW":
          direction==="CALL"?(next.close>next.open?"WIN":"LOSS"):
          (next.close<next.open?"WIN":"LOSS");
        trades[name].push({strategy:name,direction,result,signalTime:candles[i].time,entryTime:next.time});
      }
    }
    return {candlesTested:candles.length,strategies:names.map(name=>({name,...score(trades[name])})),note:"Signals use past completed candles; outcome uses the next candle open-to-close direction. No broker payout, execution, fees, spread, slippage or out-of-sample validation."};
  }
  window.SUPER_ONE_STRATEGY_LAB=Object.freeze({compare});
})();