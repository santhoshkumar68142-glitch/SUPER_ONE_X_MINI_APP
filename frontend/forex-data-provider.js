"use strict";

/* Independent BiQuote Forex feed. Indicative MT5-derived prices only.
 * Not Quotex/Pocket Option quotes. Read-only; no orders are submitted.
 */
(() => {
  const BASE="https://biquote.io";
  const CURRENCIES=new Set("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split(" "));
  const TIMEFRAMES=new Set(["1m","5m","15m","30m","1h","4h","1d"]);
  let productCache=null,productCacheAt=0;
  function isForexSymbol(value){
    const s=String(value||"").toUpperCase().replace(/[^A-Z]/g,"");
    return s.length===6&&CURRENCIES.has(s.slice(0,3))&&CURRENCIES.has(s.slice(3,6))&&s.slice(0,3)!==s.slice(3,6);
  }
  function symbolOf(row){return String(typeof row==="string"?row:(row?.name||row?.symbol||row?.ticker||row?.code||"")).toUpperCase().replace(/[^A-Z]/g,"");}
  async function request(path){
    const response=await fetch(BASE+path,{headers:{Accept:"application/json"},cache:"no-store"});
    if(!response.ok){let detail="";try{const data=await response.json();detail=data.message||data.error||"";}catch(_){}throw new Error(detail||"BiQuote HTTP "+response.status+" ("+path+")");}
    return response.json();
  }
  function rowsOf(data){
    if(Array.isArray(data))return data;
    for(const key of ["items","symbols","data","results","instruments","bars","candles"])if(Array.isArray(data?.[key]))return data[key];
    return [];
  }
  function timeMs(value){
    if(typeof value==="string"&&!/^\d+(\.\d+)?$/.test(value))return Date.parse(value);
    const n=Number(value);return Number.isFinite(n)?(n<1e12?n*1000:n):NaN;
  }
  async function getProducts(force=false){
    if(!force&&productCache&&Date.now()-productCacheAt<180000)return productCache;
    let data;
    try{data=await request("/api/active");}
    catch(error){data=await request("/api/symbols?type=Forex&quotedWithinDays=7");}
    let rows=rowsOf(data);
    let products=[...new Set(rows.filter(row=>typeof row==="string"||!row?.type||String(row.type).toLowerCase()==="forex").map(symbolOf).filter(isForexSymbol))].sort().map(id=>({id,provider:"biquote",type:"Forex"}));
    if(!products.length){
      data=await request("/api/symbols?type=Forex&quotedWithinDays=7");
      rows=rowsOf(data);
      products=[...new Set(rows.filter(row=>typeof row==="string"||!row?.type||String(row.type).toLowerCase()==="forex").map(symbolOf).filter(isForexSymbol))].sort().map(id=>({id,provider:"biquote",type:"Forex"}));
    }
    if(!products.length)throw new Error("BiQuote returned no Forex currency pairs. No symbols were fabricated.");
    productCache=products;productCacheAt=Date.now();return products;
  }
  async function getCandles(symbol,interval="1m",limit=200){
    if(!isForexSymbol(symbol))throw new Error("Only six-letter Forex currency pairs are supported.");
    if(!TIMEFRAMES.has(interval))throw new Error("Unsupported Forex timeframe: "+interval);
    const count=Math.max(1,Math.min(500,Number(limit)||200));
    const data=await request("/api/"+encodeURIComponent(symbol)+"/ohlc?interval="+encodeURIComponent(interval)+"&limit="+count);
    const bars=rowsOf(data);
    const candles=bars.map(bar=>{
      const timestamp=timeMs(bar.openTime??bar.timestamp??bar.time);
      const open=Number(bar.open),high=Number(bar.high),low=Number(bar.low),close=Number(bar.close);
      if(!Number.isFinite(timestamp)||![open,high,low,close].every(Number.isFinite)||open<=0||high<Math.max(open,close)||low>Math.min(open,close)||low<=0)return null;
      return{provider:"biquote",instrument:symbol,timeframe:interval,timestamp,time:Math.floor(timestamp/1000),open,high,low,close,volume:Number(bar.tickVolume??bar.volume??0),tickVolume:Number(bar.tickVolume??0),isOpen:bar.isOpen===true,closed:bar.isOpen!==true,backfilled:bar.backfilled===true};
    }).filter(Boolean).sort((a,b)=>a.timestamp-b.timestamp);
    const unique=[];for(const candle of candles)if(!unique.length||candle.timestamp>unique[unique.length-1].timestamp)unique.push(candle);
    if(!unique.length)throw new Error("No valid "+interval+" Forex candles returned for "+symbol+".");
    return unique;
  }
  function createTickerSocket(symbol,timeframe="1m",callbacks={}){
    if(!isForexSymbol(symbol))throw new Error("Only Forex currency pairs can be streamed.");
    if(!TIMEFRAMES.has(timeframe))throw new Error("Unsupported Forex stream timeframe: "+timeframe);
    const signalR=window.signalR;
    if(!signalR?.HubConnectionBuilder)throw new Error("SignalR client did not load. Check network and reload.");
    const hub=new signalR.HubConnectionBuilder().withUrl(BASE+"/hubs/tick").withAutomaticReconnect([0,2000,5000,10000,20000]).build();
    let stopped=false;
    hub.on("ReceiveCandle",bar=>{
      if(stopped||String(bar?.symbol||"").toUpperCase()!==symbol||String(bar?.interval||"")!==timeframe)return;
      const timestamp=timeMs(bar.openTime);
      const open=Number(bar.open),high=Number(bar.high),low=Number(bar.low),close=Number(bar.close);
      if(!Number.isFinite(timestamp)||![open,high,low,close].every(Number.isFinite))return;
      callbacks.onCandle?.({provider:"biquote",instrument:symbol,timeframe,timestamp,open,high,low,close,volume:Number(bar.tickVolume||bar.volume||0),closed:true,backfilled:bar.backfilled===true});
    });
    hub.on("ReceiveTick",tick=>{
      if(stopped||symbolOf(tick)!==symbol)return;
      const price=Number(tick.mid??(Number(tick.bid)+Number(tick.ask))/2);
      const timestamp=timeMs(tick.timestamp??tick.time??Date.now());
      const age=Number(tick.quoteAgeSeconds??0);
      if(tick.marketState==="closed"){callbacks.onStatus?.("MARKET_CLOSED");return;}
      if(tick.stale===true||age>15){callbacks.onStatus?.("STALE");return;}
      if(!Number.isFinite(price)||price<=0||!Number.isFinite(timestamp))return;
      callbacks.onTick?.({provider:"biquote",symbol,price,bid:Number(tick.bid),ask:Number(tick.ask),timestamp,source:tick.source||"BiQuote MT5-derived feed",stale:false,quoteAgeSeconds:age});
    });
    hub.onreconnecting(error=>{if(!stopped)callbacks.onStatus?.("RECONNECTING",error);});
    hub.onreconnected(async()=>{if(stopped)return;try{await hub.invoke("Subscribe",[symbol]);await hub.invoke("SubscribeCandles",[symbol],timeframe);callbacks.onStatus?.("CONNECTED");}catch(error){callbacks.onError?.(error);}});
    hub.onclose(error=>{if(!stopped){callbacks.onStatus?.("DISCONNECTED",error);if(error)callbacks.onError?.(error);}});
    hub.start().then(()=>hub.invoke("Subscribe",[symbol])).then(()=>hub.invoke("SubscribeCandles",[symbol],timeframe)).then(()=>{if(!stopped)callbacks.onStatus?.("CONNECTED");}).catch(error=>{if(!stopped){callbacks.onStatus?.("ERROR",error);callbacks.onError?.(error);}});
    return{close(){stopped=true;hub.stop().catch(()=>{});}};
  }
  window.SUPER_ONE_FOREX_PROVIDER=Object.freeze({id:"biquote",name:"BiQuote indicative Forex feed",getProducts,getCandles,createTickerSocket,isForexSymbol});
})();
