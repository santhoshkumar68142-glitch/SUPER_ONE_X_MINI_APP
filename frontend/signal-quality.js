"use strict";
(() => {
  function evaluate({analysis={},phase="MONITORING",feedStatus="STALE",feedAgeMs=Infinity,candleCount=0,minimumScore=80,mtfConfirmed=false,spreadPercent=Infinity,maxSpreadPercent=0.03}={}) {
    const direction=["CALL","PUT"].includes(analysis.direction)?analysis.direction:"WAIT";
    const score=Number(analysis.score);
    const threshold=Number.isFinite(Number(minimumScore))?Math.min(100,Math.max(0,Number(minimumScore))):80;
    const reasons=[];
    if(feedStatus!=="LIVE")reasons.push("Fresh live Forex tick stream is unavailable");
    if(!Number.isFinite(feedAgeMs)||feedAgeMs<0||feedAgeMs>15000)reasons.push("Market update is stale or has an invalid timestamp");
    if(!Number.isInteger(candleCount)||candleCount<50)reasons.push("Need at least 50 completed candles");
    if(!["CHECKPOINT","FINAL_CHECK","ENTRY_WINDOW"].includes(phase))reasons.push("Outside the pre-entry review window");
    if(mtfConfirmed!==true)reasons.push("Selected-pair multi-timeframe confirmation is missing or disagrees");
    if(!Number.isFinite(spreadPercent)||spreadPercent<0||spreadPercent>maxSpreadPercent)reasons.push("Bid/ask spread is unavailable or above the strict limit");
    if(direction==="WAIT")reasons.push("No directional setup");
    if(!Number.isFinite(score)||score<0||score>100||score<threshold)reasons.push("Model score is invalid or below the minimum filter");
    const approved=reasons.length===0;
    return {approved,direction:approved?direction:"WAIT",score:approved?score:0,minimumScore:threshold,reasons,reason:approved?"Quality gates passed on an indicative Forex feed; prices may differ from broker quotes.":reasons.join(". ")+ "."};
  }
  const api=Object.freeze({evaluate});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_SIGNAL_QUALITY=api;
})();