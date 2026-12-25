"use strict";
export function normalizeBrokerCandles(result, expected) {
  if (!result || result.status !== "NOT_VERIFIED" || result.feed_state !== "UNVERIFIED") throw new Error("Broker feed status is not explicitly UNVERIFIED; refusing the candle payload.");
  for (const key of ["broker","book","symbol","timeframe"]) if (result[key] !== expected[key]) throw new Error("Broker candle " + key + " does not match the selected instrument.");
  if (!Array.isArray(result.candles)) throw new Error("Broker candle response is missing its candle list.");
  const periods={"1m":60000,"2m":120000,"3m":180000,"5m":300000,"10m":600000,"15m":900000,"30m":1800000,"1h":3600000,"2h":7200000,"4h":14400000,"1d":86400000};
  const duration=periods[expected.timeframe]; if(!duration)throw new Error("Unsupported broker chart timeframe.");
  const candles=result.candles.map(item=>{
    const timestamp=Number(item.timestamp),open=Number(item.open),high=Number(item.high),low=Number(item.low),close=Number(item.close),volume=Number(item.volume);
    if(!Number.isSafeInteger(timestamp)||timestamp<=0||timestamp%duration!==0||![open,high,low,close,volume].every(Number.isFinite)||Math.min(open,high,low,close)<=0||volume<0||high<Math.max(open,close)||low>Math.min(open,close)||high<low)throw new Error("Broker candle failed OHLC or timestamp validation.");
    if(item.broker!==expected.broker||item.book!==expected.book||item.symbol!==expected.symbol||item.timeframe!==expected.timeframe)throw new Error("Broker candle identity mismatch.");
    return {time:Math.floor(timestamp/1000),timestamp,open,high,low,close,volume,closeTime:timestamp+duration-1,closed:item.closed===true,verified:false};
  }).sort((a,b)=>a.timestamp-b.timestamp);
  for(let i=1;i<candles.length;i++)if(candles[i].timestamp<=candles[i-1].timestamp)throw new Error("Broker candles contain duplicate timestamps.");
  return candles;
}
if(typeof window!=="undefined")window.SUPER_ONE_BROKER_MARKET=Object.freeze({normalize:normalizeBrokerCandles});
