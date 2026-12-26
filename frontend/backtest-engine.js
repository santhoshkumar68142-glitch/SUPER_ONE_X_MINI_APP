"use strict";

/*
 * Forex-only expiry-aware historical backtest.
 * Input candles must come from the selected Forex provider; no crypto/exchange API is called.
 */
(() => {
  const SUPPORTED_EXPIRIES=Object.freeze([60,120,180,300,600]);
  function evaluateDirection(direction,candle){
    const entryPrice=Number.isFinite(candle?.entryPrice)?candle.entryPrice:candle?.open;
    if(!candle||!Number.isFinite(entryPrice)||entryPrice<=0||!Number.isFinite(candle.close)||candle.close<=0)return"INVALID";
    if(candle.close===entryPrice)return"DRAW";
    if(direction==="CALL")return candle.close>entryPrice?"WIN":"LOSS";
    if(direction==="PUT")return candle.close<entryPrice?"WIN":"LOSS";
    return"SKIP";
  }
  function run(input,options={}){
    if(!Array.isArray(input))throw new TypeError("Backtest candles must be an array.");
    const expirySeconds=Number(options.expirySeconds??60),timeframeSeconds=Number(options.timeframeSeconds??60);
    if(!SUPPORTED_EXPIRIES.includes(expirySeconds))throw new RangeError("Unsupported binary expiry. Choose 1, 2, 3, 5 or 10 minutes.");
    if(!Number.isInteger(timeframeSeconds)||timeframeSeconds<=0||expirySeconds%timeframeSeconds!==0)throw new RangeError("Selected timeframe cannot represent this expiry exactly.");
    const now=Date.now();
    const candles=input.filter(c=>c&&Number.isFinite(c.time)&&Number.isFinite(c.open)&&c.open>0&&Number.isFinite(c.high)&&Number.isFinite(c.low)&&Number.isFinite(c.close)&&c.close>0&&Number.isFinite(c.volume)&&Number.isFinite(c.closeTime)&&c.closeTime<now).sort((a,b)=>a.time-b.time);
    const scanner=typeof window!=="undefined"?window.SUPER_ONE_SCANNER:null;
    const analyse=options.analyse||scanner?.analyseCandles;
    if(typeof analyse!=="function")throw new Error("Forex signal analysis engine is unavailable.");
    const expirySteps=expirySeconds/timeframeSeconds,trades=[];
    for(let index=39;index+expirySteps<candles.length;index++){
      const analysis=analyse(candles.slice(0,index+1));
      if(!analysis||!["CALL","PUT"].includes(analysis.direction)||Number(analysis.score)<Number(options.minimumScore??80))continue;
      const signalCandle=candles[index],entryCandle=candles[index+1],exitCandle=candles[index+expirySteps];
      const expectedEntryTime=signalCandle.time+timeframeSeconds,expectedExitTime=expectedEntryTime+expirySeconds-timeframeSeconds;
      if(entryCandle.time!==expectedEntryTime||exitCandle.time!==expectedExitTime)continue;
      const result=evaluateDirection(analysis.direction,{entryPrice:entryCandle.open,close:exitCandle.close});
      if(result==="INVALID"||result==="SKIP")continue;
      trades.push({signalTime:signalCandle.time,entryTime:entryCandle.time,exitTime:exitCandle.time+timeframeSeconds,direction:analysis.direction,modelScore:Number(analysis.score)||0,entryPrice:entryCandle.open,exitPrice:exitCandle.close,expirySeconds,timeframeSeconds,result});
    }
    const wins=trades.filter(t=>t.result==="WIN").length,losses=trades.filter(t=>t.result==="LOSS").length,draws=trades.filter(t=>t.result==="DRAW").length,decisive=wins+losses;
    return{strategy:"EMA 9/21/50/100 + RSI + ADX + ATR + candle quality",source:"SiftingIO Forex historical candles",candlesTested:candles.length,expirySeconds,timeframeSeconds,totalSignals:trades.length,wins,losses,draws,winRate:decisive?Number((wins/decisive*100).toFixed(2)):null,trades:(options.includeAllTrades===true?trades:trades.slice(-50)).slice().reverse(),note:"Chronological candle simulation. Entry is next candle open; outcome is measured at the selected expiry close. This is not a broker payout simulation and excludes spread, slippage, execution and licensing differences."};
  }
  const api=Object.freeze({SUPPORTED_EXPIRIES,run,evaluateDirection});
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof window!=="undefined")window.SUPER_ONE_BACKTEST=api;
})();
