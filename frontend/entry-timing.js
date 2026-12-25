"use strict";

/* Deterministic candle-clock and entry checkpoint helper. */
(() => {
  function evaluate({candleStartMs,nowMs,durationMs,expirySeconds=60,feedStatus="STALE",direction="WAIT",score=0}={}) {
    if(![candleStartMs,nowMs,durationMs].every(Number.isFinite)||durationMs<=0)return {phase:"NO_DATA",direction:"WAIT",remainingSeconds:null,entryAllowed:false,reason:"Valid candle timing is unavailable."};
    const elapsed=Math.max(0,Math.floor((nowMs-candleStartMs)/1000));
    const remaining=Math.max(0,Math.ceil((candleStartMs+durationMs-nowMs)/1000));
    let phase="MONITORING";
    if(elapsed<=5)phase="ENTRY_WINDOW";
    else if(remaining<=5)phase="FINAL_CHECK";
    else if(remaining<=35)phase="CHECKPOINT";
    const live=feedStatus==="LIVE";
    const validDirection=["CALL","PUT"].includes(direction);
    const entryAllowed=live&&phase==="ENTRY_WINDOW"&&validDirection&&Number(score)>=60;
    return {phase,elapsedSeconds:elapsed,remainingSeconds:remaining,expirySeconds,entryAllowed,
      direction:entryAllowed?direction:"WAIT",
      reason:!live?"Live stream not verified.":!validDirection?"No directional setup is confirmed.":phase!=="ENTRY_WINDOW"?"Wait for the next candle opening window.":Number(score)<60?"Model score is below the configured baseline.":"Entry observation window is open; independently verify the binary broker quote."};
  }
  window.SUPER_ONE_ENTRY_TIMING=Object.freeze({evaluate});
})();