"use strict";

/*
 * ICT/SMC-style price-action diagnostics.
 * These are candle-derived heuristics, not exchange order-book, institutional
 * flow, or verified resting-liquidity data.
 */
(() => {
  function analyse(input) {
    const rows=Array.isArray(input)?input.filter(c=>c&&[c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)): [];
    if(rows.length<30)return {ready:false,reason:"At least 30 completed candles are required for structure diagnostics."};
    const window=rows.slice(-30),last=window.at(-1),prior=window.slice(0,-1);
    const highs=prior.slice(-10).map(c=>c.high),lows=prior.slice(-10).map(c=>c.low);
    const swingHigh=Math.max(...highs),swingLow=Math.min(...lows);
    const earlierHigh=Math.max(...prior.slice(-20,-10).map(c=>c.high));
    const earlierLow=Math.min(...prior.slice(-20,-10).map(c=>c.low));
    const bullishBreak=last.close>swingHigh,bearishBreak=last.close<swingLow;
    const trendUp=swingHigh>earlierHigh&&swingLow>earlierLow;
    const trendDown=swingHigh<earlierHigh&&swingLow<earlierLow;
    const structure=bullishBreak?"Bullish BOS candidate":bearishBreak?"Bearish BOS candidate":trendUp?"Higher-high / higher-low structure":trendDown?"Lower-high / lower-low structure":"Range / unclear structure";
    const choch=bullishBreak&&trendDown?"Bullish CHoCH candidate":bearishBreak&&trendUp?"Bearish CHoCH candidate":"No clear CHoCH candidate";
    const liquiditySweep=last.high>swingHigh&&last.close<swingHigh?"Buy-side liquidity sweep candidate":
      last.low<swingLow&&last.close>swingLow?"Sell-side liquidity sweep candidate":"No recent sweep candidate";
    const gaps=[];
    for(let i=Math.max(2,window.length-8);i<window.length;i++){
      const older=window[i-2],current=window[i];
      if(current.low>older.high)gaps.push({type:"Bullish FVG candidate",low:older.high,high:current.low});
      if(current.high<older.low)gaps.push({type:"Bearish FVG candidate",low:current.high,high:older.low});
    }
    const body=last.close-last.open;
    const avgBody=prior.slice(-10).reduce((s,c)=>s+Math.abs(c.close-c.open),0)/10;
    const orderBlock= Math.abs(body)>avgBody*1.5
      ? (body>0?{type:"Bullish displacement candle candidate",low:last.open,high:last.close}:{type:"Bearish displacement candle candidate",low:last.close,high:last.open})
      : null;
    return {ready:true,structure,choch,liquiditySweep,swingHigh,swingLow,fairValueGaps:gaps.slice(-3),orderBlock,displacement:avgBody>0?Number((Math.abs(body)/avgBody).toFixed(2)):null,note:"Candle-only heuristic labels. No order book, broker feed, institutional positions or actual liquidity map is available."};
  }
  window.SUPER_ONE_ICT_SMC=Object.freeze({analyse});
})();