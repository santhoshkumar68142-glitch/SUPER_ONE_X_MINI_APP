"use strict";
(() => {
  function evaluate({analysis={},phase="MONITORING",feedStatus="STALE",feedAgeMs=Infinity,candleCount=0,minimumScore=60,mtfConfirmed=false}={}) {
    const direction=["CALL","PUT"].includes(analysis.direction)?analysis.direction:"WAIT";
    const reasons=[];
    if(feedStatus!=="LIVE")reasons.push("Verified live stream is unavailable");
    if(!Number.isFinite(feedAgeMs)||feedAgeMs>15000)reasons.push("Market update is stale");
    if(candleCount<40)reasons.push("Need at least 40 completed candles");
    if(!["CHECKPOINT","FINAL_CHECK","ENTRY_WINDOW"].includes(phase))reasons.push("Outside the pre-entry review window");
    if(mtfConfirmed!==true)reasons.push("Selected-pair multi-timeframe confirmation is missing or disagrees");
    if(direction==="WAIT")reasons.push("No directional setup");
    if(Number(analysis.score)<minimumScore)reasons.push("Model score below minimum filter");
    const approved=reasons.length===0;
    return {approved,direction:approved?direction:"WAIT",score:approved?Number(analysis.score):0,reasons,reason:approved?"Quality gates passed; independently verify the broker quote.":reasons.join(". ")+ "."};
  }
  const api=Object.freeze({evaluate});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_SIGNAL_QUALITY=api;
})();