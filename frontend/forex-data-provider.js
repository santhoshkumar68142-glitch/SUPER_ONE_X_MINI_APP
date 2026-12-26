"use strict";

/* Independent Forex-only data adapter.
 * Primary source: BiQuote public MT5-derived indicative FX feed.
 * Quotes are not Quotex/Pocket Option prices and are not exchange-official.
 */
(() => {
  const BASE = "https://biquote.io";
  const CURRENCIES = new Set("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL".split(" "));
  const FALLBACK_CANDIDATES = "EURUSD GBPUSD USDJPY AUDUSD USDCAD USDCHF NZDUSD EURGBP EURJPY GBPJPY AUDJPY EURAUD EURCHF EURCAD GBPCHF GBPAUD GBPCAD AUDCAD AUDNZD CADJPY CHFJPY NZDJPY".split(" ");

  function symbolOf(item) {
    if (typeof item === "string") return item.toUpperCase().replace(/[^A-Z]/g, "");
    return String(item?.symbol || item?.ticker || item?.code || item?.name || item?.id || "").toUpperCase().replace(/[^A-Z]/g, "");
  }
  function isForexSymbol(symbol) {
    const s = String(symbol || "").replace(/[^A-Z]/g, "");
    return s.length === 6 && CURRENCIES.has(s.slice(0,3)) && CURRENCIES.has(s.slice(3,6)) && s.slice(0,3) !== s.slice(3,6);
  }
  async function request(path) {
    const response = await fetch(BASE + path, { method:"GET", cache:"no-store", headers:{Accept:"application/json"} });
    if (!response.ok) throw new Error("BiQuote HTTP " + response.status + " for " + path);
    return response.json();
  }
  function rowsOf(payload) {
    if (Array.isArray(payload)) return payload;
    if (Array.isArray(payload?.data)) return payload.data;
    if (Array.isArray(payload?.candles)) return payload.candles;
    if (Array.isArray(payload?.bars)) return payload.bars;
    if (Array.isArray(payload?.results)) return payload.results;
    if (Array.isArray(payload?.items)) return payload.items;
    if (Array.isArray(payload?.symbols)) return payload.symbols;
    if (Array.isArray(payload?.instruments)) return payload.instruments;
    if (Array.isArray(payload?.items)) return payload.items;
    if (payload && typeof payload === "object") return Object.entries(payload).map(([symbol,value]) => typeof value === "object" ? {symbol,...value} : {symbol});
    return [];
  }
  function timestampOf(value) {
    if (typeof value === "string" && !/^\d+(\.\d+)?$/.test(value)) return Date.parse(value);
    const n = Number(value);
    if (!Number.isFinite(n)) return NaN;
    return n < 1e12 ? n * 1000 : n;
  }
  function normalizeCandle(row, instrument, timeframe) {
    if (Array.isArray(row)) row = { timestamp: row[0], open: row[1], high: row[2], low: row[3], close: row[4], volume: row[5] ?? 0 };
    const timestamp = timestampOf(row.timestamp ?? row.time ?? row.ts ?? row.t ?? row.openTime ?? row.date);
    const open=Number(row.open ?? row.o), high=Number(row.high ?? row.h), low=Number(row.low ?? row.l), close=Number(row.close ?? row.c);
    const volume=Number(row.volume ?? row.v ?? 0);
    if (![timestamp,open,high,low,close,volume].every(Number.isFinite) || timestamp<=0 || Math.min(open,high,low,close)<=0 || volume<0 || high<Math.max(open,close) || low>Math.min(open,close) || high<low) return null;
    return {provider:"biquote",instrument,timeframe,timestamp:Math.floor(timestamp / 60000) * 60000, time:Math.floor(timestamp/1000),open,high,low,close,volume,tickVolume:Number(row.tickVolume ?? 0),isOpen:row.isOpen===true,closed:row.isOpen!==true,receivedAt:Date.now()};
  }
  async function getProducts() {
    let payload;
    try { payload = await request("/api/active"); }
    catch { payload = null; }
    let rows=rowsOf(payload);
    let symbols=[...new Set(rows.filter(item=>typeof item==="string"||!item?.type||String(item.type).toLowerCase()==="forex").map(symbolOf).filter(isForexSymbol))];
    if(!symbols.length){payload=await request("/api/symbols?type=Forex&quotedWithinDays=7");rows=rowsOf(payload);symbols=[...new Set(rows.filter(item=>typeof item==="string"||!item?.type||String(item.type).toLowerCase()==="forex").map(symbolOf).filter(isForexSymbol))];}
    if (!symbols.length) {
      const candidates=FALLBACK_CANDIDATES;
      const quotes=await Promise.all(candidates.map(async symbol=>{
        try { const q=await request("/api/"+symbol); const price=Number(q?.mid ?? q?.bid ?? q?.price); return Number.isFinite(price)&&price>0?symbol:null; }
        catch { return null; }
      }));
      symbols=quotes.filter(Boolean);
    }
    if (!symbols.length) throw new Error("BiQuote returned no active Forex currency pairs. No symbols were fabricated.");
    return symbols.sort().map(id=>({provider:"biquote",id,baseAsset:id.slice(0,3),quoteAsset:id.slice(3,6)}));
  }
  async function getCandles(instrument,timeframe="1m",limit=200) {
    const supported=new Set(["1m","5m","15m","30m","1h","4h","1d"]);
    if(!isForexSymbol(instrument)) throw new Error("Only six-letter Forex currency pairs are allowed.");
    if(!supported.has(timeframe)) throw new Error("Unsupported BiQuote timeframe: "+timeframe);
    const count=Math.min(500,Math.max(40,Number(limit)||200));
    const payload=await request("/api/"+encodeURIComponent(instrument)+"/ohlc?interval="+encodeURIComponent(timeframe)+"&limit="+count);
    const rows=rowsOf(payload);
    const candles=rows.map(row=>normalizeCandle(row,instrument,timeframe)).filter(Boolean).sort((a,b)=>a.timestamp-b.timestamp);
    const unique=[];
    for(const candle of candles) if(!unique.length||candle.timestamp>unique[unique.length-1].timestamp) unique.push(candle);
    if(!unique.length) throw new Error("BiQuote returned no valid "+timeframe+" candles for "+instrument+".");
    return unique;
  }
  async function getTick(instrument) {
    if(!isForexSymbol(instrument)) throw new Error("Only Forex currency pairs are allowed.");
    const tick=await request("/api/"+encodeURIComponent(instrument));
    const bid=Number(tick?.bid),ask=Number(tick?.ask),mid=Number(tick?.mid ?? tick?.price ?? (Number.isFinite(bid)&&Number.isFinite(ask)?(bid+ask)/2:NaN));
    const timestamp=timestampOf(tick?.timestamp ?? tick?.time ?? tick?.ts ?? tick?.updatedAt ?? Date.now());
    if(!Number.isFinite(mid)||mid<=0||!Number.isFinite(timestamp)) throw new Error("BiQuote tick payload is invalid.");
    return {provider:"biquote",instrument,bid:Number.isFinite(bid)?bid:null,ask:Number.isFinite(ask)?ask:null,price:mid,timestamp,receivedAt:Date.now()};
  }
  function createTickerSocket(instrument,timeframe="1m",callbacks={}) {
    if(!isForexSymbol(instrument)) throw new Error("Only Forex currency pairs are allowed.");
    const signalR=window.signalR;
    if(!signalR?.HubConnectionBuilder) throw new Error("SignalR client library did not load.");
    const hub=new signalR.HubConnectionBuilder().withUrl(BASE+"/hubs/tick").withAutomaticReconnect().build();
    let stopped=false;
    hub.on("ReceiveTick",tick=>{
      if(stopped||symbolOf(tick)!==instrument)return;
      const normalized={provider:"biquote",instrument,bid:Number(tick.bid),ask:Number(tick.ask),price:Number(tick.mid ?? (Number(tick.bid)+Number(tick.ask))/2),timestamp:timestampOf(tick.timestamp ?? tick.time ?? tick.ts ?? Date.now()),marketState:String(tick.marketState||"open").toLowerCase(),stale:tick.stale===true,quoteAgeSeconds:Number(tick.quoteAgeSeconds??0),receivedAt:Date.now()};
      if(normalized.stale||normalized.marketState==="closed"||normalized.quoteAgeSeconds>15){callbacks.onStatus?.("MARKET_CLOSED");return;}
      if(Number.isFinite(normalized.price)&&normalized.price>0&&Number.isFinite(normalized.timestamp))callbacks.onTick?.(normalized);
    });
    hub.on("ReceiveCandle",bar=>{
      if(stopped||symbolOf(bar)!==instrument||String(bar.interval||"")!==timeframe)return;
      const normalized=normalizeCandle({ ...bar, openTime:bar.openTime, isOpen:false },instrument,timeframe);
      if(normalized)callbacks.onCandle?.({...normalized,closed:true});
    });
    hub.onreconnecting(()=>callbacks.onStatus?.("RECONNECTING"));
    hub.onreconnected(async()=>{try{await hub.invoke("Subscribe",[instrument]);await hub.invoke("SubscribeCandles",[instrument],timeframe);callbacks.onStatus?.("CONNECTED");}catch(e){callbacks.onError?.(e);}});
    hub.onclose(error=>{if(!stopped){callbacks.onStatus?.("DISCONNECTED");if(error)callbacks.onError?.(error);}});
    hub.start().then(async()=>{await hub.invoke("Subscribe",[instrument]);await hub.invoke("SubscribeCandles",[instrument],timeframe);callbacks.onStatus?.("CONNECTED");}).catch(error=>{callbacks.onStatus?.("ERROR");callbacks.onError?.(error);});
    return {close(){stopped=true;hub.stop().catch(()=>{});}};
  }
  window.SUPER_ONE_FOREX_PROVIDER=Object.freeze({id:"biquote",name:"BiQuote MT5 Forex feed",getProducts,getCandles,getTick,createTickerSocket,isForexSymbol});
})();
