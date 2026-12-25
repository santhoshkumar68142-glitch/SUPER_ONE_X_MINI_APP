"use strict";

/* Completed-candle price-action diagnostics. Heuristic research only; not broker signals. */
(() => {
  const finiteCandle = c => c && ["open","high","low","close","volume"].every(k => Number.isFinite(c[k])) &&
    c.high >= Math.max(c.open,c.close,c.low) && c.low <= Math.min(c.open,c.close,c.high) &&
    c.volume >= 0 && c.high > 0 && c.low > 0 &&
    c.open > 0 && c.close > 0;
  const avg = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
  function analyse(input) {
    const now=Date.now();
    const rows=Array.isArray(input)?input.filter(c=>finiteCandle(c)&&c.closed!==false&&
      (!Number.isFinite(c.closeTime)||c.closeTime<now)):[];
    if(rows.length<30)return {ready:false,reason:"Need 30 valid completed candles.",patterns:[],support:null,resistance:null,breakout:"WAIT",score:0};
    const last=rows.at(-1),prev=rows.at(-2),before=rows.at(-3),range=last.high-last.low,body=Math.abs(last.close-last.open);
    const tr=rows.slice(-14).map((c,i)=>Math.max(c.high-c.low,
      Math.abs(c.high-rows[Math.max(0,rows.length-15+i)].close),
      Math.abs(c.low-rows[Math.max(0,rows.length-15+i)].close)));
    const atr=avg(tr),patterns=[];
    if(range>0&&body/range<=0.1)patterns.push("DOJI");
    if(range>0&&body/range<=0.35&&(Math.min(last.open,last.close)-last.low)/range>=0.6)patterns.push("LOWER PIN BAR");
    if(range>0&&body/range<=0.35&&(last.high-Math.max(last.open,last.close))/range>=0.6)patterns.push("UPPER PIN BAR");
    if(last.high<prev.high&&last.low>prev.low)patterns.push("INSIDE BAR");
    if(last.close>last.open&&prev.close<prev.open&&last.close>=prev.open&&last.open<=prev.close)patterns.push("BULLISH ENGULFING");
    if(last.close<last.open&&prev.close>prev.open&&last.open>=prev.close&&last.close<=prev.open)patterns.push("BEARISH ENGULFING");
    const middleBody=Math.abs(prev.close-prev.open), firstBody=Math.abs(before.close-before.open);
    const middleRange=prev.high-prev.low;
    const middleSmall=middleRange>0&&middleBody/middleRange<=0.35;
    if(before.close<before.open&&middleSmall&&last.close>last.open&&last.close>(before.open+before.close)/2)patterns.push("MORNING STAR CANDIDATE");
    if(before.close>before.open&&middleSmall&&last.close<last.open&&last.close<(before.open+before.close)/2)patterns.push("EVENING STAR CANDIDATE");
    const prior=rows.slice(-21,-1),priorHigh=Math.max(...prior.map(c=>c.high)),priorLow=Math.min(...prior.map(c=>c.low));
    const baseVolume=avg(prior.map(c=>c.volume)),volumeRatio=baseVolume>0?last.volume/baseVolume:0;
    const tolerance=Math.max(atr*0.2,last.close*0.0005);
    const supportTouches=prior.filter(c=>Math.abs(c.low-priorLow)<=tolerance).length;
    const resistanceTouches=prior.filter(c=>Math.abs(c.high-priorHigh)<=tolerance).length;
    const support={level:priorLow,touches:supportTouches,zoneLow:priorLow-tolerance,zoneHigh:priorLow+tolerance};
    const resistance={level:priorHigh,touches:resistanceTouches,zoneLow:priorHigh-tolerance,zoneHigh:priorHigh+tolerance};
    let breakout="NONE",breakoutDirection="NONE";
    const closePosition=range>0?(last.close-last.low)/range:0.5;
    if(last.close>priorHigh+tolerance){breakoutDirection="UP";breakout=volumeRatio>=1.3&&closePosition>=0.7?"VOLUME-BACKED CANDIDATE":"UNCONFIRMED CANDIDATE";}
    else if(last.close<priorLow-tolerance){breakoutDirection="DOWN";breakout=volumeRatio>=1.3&&closePosition<=0.3?"VOLUME-BACKED CANDIDATE":"UNCONFIRMED CANDIDATE";}
    else if(last.high>priorHigh+tolerance&&last.close<=priorHigh){breakout="POSSIBLE UPSIDE FAKEOUT";breakoutDirection="UP";}
    else if(last.low<priorLow-tolerance&&last.close>=priorLow){breakout="POSSIBLE DOWNSIDE FAKEOUT";breakoutDirection="DOWN";}
    const bullishPatterns=["LOWER PIN BAR","BULLISH ENGULFING","MORNING STAR CANDIDATE"];
    const bearishPatterns=["UPPER PIN BAR","BEARISH ENGULFING","EVENING STAR CANDIDATE"];
    let bullishVotes=patterns.filter(p=>bullishPatterns.includes(p)).length;
    let bearishVotes=patterns.filter(p=>bearishPatterns.includes(p)).length;
    if(breakout==="VOLUME-BACKED CANDIDATE"||breakout==="UNCONFIRMED CANDIDATE"){
      if(breakoutDirection==="UP")bullishVotes++;
      if(breakoutDirection==="DOWN")bearishVotes++;
    } else if(breakout==="POSSIBLE UPSIDE FAKEOUT")bearishVotes++;
    else if(breakout==="POSSIBLE DOWNSIDE FAKEOUT")bullishVotes++;
    const direction=bullishVotes>bearishVotes?"CALL":bearishVotes>bullishVotes?"PUT":"WAIT";
    const volumePoints=volumeRatio>=1.3?20:0;
    const patternPoints=patterns.length?20:0;
    const breakoutPoints=breakout==="VOLUME-BACKED CANDIDATE"?40:breakout.includes("FAKEOUT")?15:0;
    const levelPoints=supportTouches>=2||resistanceTouches>=2?20:0;
    const score=Math.min(100,patternPoints+breakoutPoints+levelPoints+volumePoints);
    return {ready:true,patterns,direction,bullishVotes,bearishVotes,support,resistance,atr,volumeRatio:Number(volumeRatio.toFixed(2)),breakout,breakoutDirection,score,
      method:"Completed-candle OHLCV heuristic. Breakout labels are candidates; later retest/continuation is not yet validated."};
  }
  window.SUPER_ONE_ADVANCED_PATTERNS=Object.freeze({analyse});
  window.addEventListener("super-one:analysis",event=>{
    const result=analyse((event.detail&&event.detail.candles||[]).filter(c=>c.closed));
    const fmt=n=>Number.isFinite(n)?n.toLocaleString("en-US",{maximumFractionDigits:6}):"--";
    const set=(id,value)=>{const node=document.getElementById(id);if(node)node.textContent=value;};
    if(!result.ready){["advancedSupport","advancedResistance","advancedBreakout","advancedVolume","advancedPatterns"].forEach(id=>set(id,"WAITING"));set("advancedScore","--/100");return;}
    set("advancedSupport",fmt(result.support.zoneLow)+" – "+fmt(result.support.zoneHigh));
    set("advancedResistance",fmt(result.resistance.zoneLow)+" – "+fmt(result.resistance.zoneHigh));
    set("advancedBreakout",result.breakout);set("advancedVolume",result.volumeRatio+"x");
    set("advancedScore",result.score+"/100");set("advancedPatterns",result.patterns.join(", ")||"No listed pattern");
    set("advancedNote",result.method);
  });
})();