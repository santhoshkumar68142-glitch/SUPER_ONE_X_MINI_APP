
"use strict";

/*
 * SUPER ONE X
 * Binary market research signals.
 * Broker DEMO data only; no signal feed is verified until terminal comparison.
 * No broker execution. No guaranteed accuracy or profit.
 */

const CONFIG = {
  REST_URL: "https://data-api.binance.vision",
  WS_URL: "wss://data-stream.binance.vision:443/ws/",
  DEFAULT_SYMBOL: "",
  DEFAULT_INTERVAL: "1m",
  HISTORY_LIMIT: 200,
  STALE_AFTER_MS: 15000,
  RECONNECT_BASE_DELAY_MS: 1000,
  RECONNECT_MAX_DELAY_MS: 30000,
  REST_RETRY_ATTEMPTS: 4,
  REST_RETRY_BASE_DELAY_MS: 1200,
  REST_RETRY_MAX_DELAY_MS: 10000,
  MAX_HISTORY_RECORDS: 50,
  CHECKPOINT_SECONDS: 35,
  FINAL_CHECK_SECONDS: 5,
  ENTRY_WINDOW_SECONDS: 5
};

const INTERVALS = {
  "1m": { milliseconds: 60000, label: "1 MIN" },
  "3m": { milliseconds: 180000, label: "3 MIN" },
  "5m": { milliseconds: 300000, label: "5 MIN" },
  "15m": { milliseconds: 900000, label: "15 MIN" },
  "30m": { milliseconds: 1800000, label: "30 MIN" },
  "1h": { milliseconds: 3600000, label: "1 HOUR" },
  "2h": { milliseconds: 7200000, label: "2 HOURS" },
  "4h": { milliseconds: 14400000, label: "4 HOURS" },
  "1d": { milliseconds: 86400000, label: "1 DAY" }
};

const state = {
  market: "binary",
  provider: "quotex",
  snapshotTimer: null,
  brokerPollTimer: null,
  symbol: CONFIG.DEFAULT_SYMBOL,
  interval: CONFIG.DEFAULT_INTERVAL,
  expirySeconds: 60,
  candles: [],
  chart: null,
  candleSeries: null,
  socket: null,
  reconnectTimer: null,
  reconnectAttempts: 0,
  socketGeneration: 0,
  clockTimer: null,
  staleTimer: null,
  history: [],
  pendingPaperSignal: null,
  lastSignalCandleTime: null,
  lastMessageTime: null,
  lastStreamMessageTime: null,
  streamConnectedAt: null,
  connected: false,
  supportedSymbols: [],
  loading: false,
  requestNumber: 0,
  catalogueRequestNumber: 0,
  scannerTimer: null,
  scannerRequestNumber: 0,
  scannerBusy: false,
  mtfBusy: false,
  mtfSignalBusy: false,
  mtfSignalResult: null,
  mtfSignalLastAttempt: 0,
  mtfSignalQueued: false,
  backtestBusy: false,
  strategyBusy: false
};

const $ = (id) => document.getElementById(id);

const FOREX_CURRENCIES = new Set(("AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF XPF YER ZAR ZMW ZWL").split(" "));
function isForexInstrument(item) {
  const raw = String(item?.symbol || item?.name || "").toUpperCase().trim();
  const compact = raw.replace(/[^A-Z]/g, "").replace(/OTC$/, "");
  if (compact.length !== 6) return false;
  const base = compact.slice(0, 3), quote = compact.slice(3, 6);
  return base !== quote && FOREX_CURRENCIES.has(base) && FOREX_CURRENCIES.has(quote);
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = String(value);
  const mirrors = { signalDirection:"homeSignalDirection", signalProbability:"homeSignalConfidence", entryWindow:"homeSignalEntryWindow", signalReason:"homeSignalReason", candleCountdown:"homeSignalCountdown" };
  const mirror = mirrors[id] ? $(mirrors[id]) : null;
  if (mirror) mirror.textContent = String(value);
  if (id === "signalDirection") {
    const card = $("homeSignalResult");
    if (card) card.dataset.direction = String(value).toUpperCase();
  }
}

function showNotice(message) {
  setText("assetInfo", message);
}

function formatPrice(value) {
  if (!Number.isFinite(Number(value))) return "--";

  const number = Number(value);

  return number.toLocaleString("en-US", {
    minimumFractionDigits: number < 1 ? 5 : 2,
    maximumFractionDigits: number < 1 ? 8 : 4
  });
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString("en-IN", {
    hour12: false
  });
}

function getIntervalMilliseconds() {
  return INTERVALS[state.interval]?.milliseconds || 60000;
}

function renderProviderHealth() {
  const healthApi = window.SUPER_ONE_DATA_HEALTH;
  if (!healthApi) return;
  const report = healthApi.evaluate({
    candles: state.candles,
    timeframeMs: getIntervalMilliseconds(),
    feedStatus: state.provider === "coinbase" ? "SNAPSHOT" : (state.feedStatus || "OFFLINE"),
    lastMessageTime: state.provider === "coinbase" ? state.lastMessageTime : state.lastStreamMessageTime,
    now: Date.now(),
    staleAfterMs: CONFIG.STALE_AFTER_MS
  });
  setText("providerHealthStatus", report.status);
  setText("providerHealthFreshness", report.freshness);
  setText("providerHealthCandles", report.completedCandles + " / " + report.totalCandles);
  setText("providerHealthGaps", String(report.gapCount));
  setText("providerHealthIssues", report.issues.length ? report.issues.join(" · ") : "No structural issues detected");
  const badge = $("providerHealthStatus");
  if (badge) {
    badge.style.color = report.status === "HEALTHY" ? "#00e6a0" :
      report.status === "DEGRADED" || report.status === "SNAPSHOT" ? "#ffc857" : "#ff647c";
  }
}

function setConnection(connected, message) {
  state.connected = connected;
  const statusMessage = String(message).toUpperCase();
  state.feedStatus = connected ? "LIVE" :
    statusMessage.includes("STREAM STARTING") || statusMessage.includes("WAITING FOR DATA") ? "CONNECTING" :
    statusMessage.includes("SNAPSHOT") ? "SNAPSHOT" :
    statusMessage.includes("STALE") ? "LIVE" : "OFFLINE";
  const snapshot = statusMessage.includes("SNAPSHOT");
  setText("connectionStatus", message);
  setText("marketStatus", connected ? "LIVE" : snapshot ? "SNAPSHOT" : "OFFLINE");
  const dot = $("connectionDot");
  if (dot) {
    dot.style.background = connected ? "#00e6a0" : snapshot ? "#ffc857" : "#ff496c";
    dot.style.boxShadow = connected ? "0 0 12px #00e6a0" : snapshot ? "0 0 12px #ffc857" : "0 0 12px #ff496c";
  }
  renderProviderHealth();
  if (!connected) {
    setText("signalDirection", "WAIT");
    setText("signalDescription", snapshot ? "REST snapshot only; no live candle stream" : "Live data is not confirmed");
    setText("signalProbability", "--/100");
    setText("entryWindow", "WAIT");
    setText("signalReason", snapshot ? "Snapshot data can support historical research, but live entry timing is unavailable." : "Waiting for a fresh verified market connection.");
    const result = $("signalResult");
    if (result) { result.classList.remove("call", "put"); result.classList.add("wait"); }
  }
}

async function fetchJSON(url) {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" }
  });

  if (!response.ok) {
    throw new Error("Market API returned HTTP " + response.status);
  }

  return response.json();
}

/* CHART */

function initializeChart() {
  const container = $("chart");

  if (!container || !window.LightweightCharts) {
    showChartError("Chart library unavailable. Check internet connection.");
    return;
  }

  try {
    state.chart = LightweightCharts.createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { color: "#080e19" },
        textColor: "#8292aa"
      },
      grid: {
        vertLines: { color: "#142035" },
        horzLines: { color: "#142035" }
      },
      rightPriceScale: { borderColor: "#1d2b43" },
      timeScale: {
        borderColor: "#1d2b43",
        timeVisible: true,
        secondsVisible: false
      },
      crosshair: {
        mode: LightweightCharts.CrosshairMode.Normal
      }
    });

    state.candleSeries = state.chart.addCandlestickSeries({
      upColor: "#00d99a",
      downColor: "#ff496c",
      borderUpColor: "#00d99a",
      borderDownColor: "#ff496c",
      wickUpColor: "#00d99a",
      wickDownColor: "#ff496c"
    });

    if (window.ResizeObserver) {
      const observer = new ResizeObserver(() => {
        if (!state.chart) return;

        state.chart.applyOptions({
          width: container.clientWidth,
          height: container.clientHeight
        });
      });

      observer.observe(container);
    }
  } catch (error) {
    console.error("Chart initialization failed:", error);
    showChartError("Unable to initialize chart.");
  }
}

function showChartError(message) {
  const placeholder = $("chartPlaceholder");

  if (placeholder) {
    placeholder.style.display = "flex";
    placeholder.textContent = message;
  }
}

function hideChartPlaceholder() {
  const placeholder = $("chartPlaceholder");
  if (placeholder) placeholder.style.display = "none";
}

function isBrokerProvider(provider = state.provider) {
  return provider === "quotex" || provider === "pocket_option";
}

function stopBrokerPolling() {
  if (state.brokerPollTimer) clearInterval(state.brokerPollTimer);
  state.brokerPollTimer = null;
}

function startBrokerPolling(symbol) {
  stopBrokerPolling();
  state.brokerPollTimer = setInterval(async () => {
    if (!isBrokerProvider() || state.symbol !== symbol || state.loading) return;
    await loadCandles();
    setConnection(false, "BROKER DATA NOT VERIFIED");
  }, 10000);
}

async function loadBrokerMarketCatalogue(requestId, broker) {
  const selector = $("assetSelect");
  const book = $("brokerBookSelect")?.value || "regular";
  const client = window.SUPER_ONE_BROKER_FEED;
  if (!client) { selector.innerHTML = '<option value="">Broker client unavailable</option>'; setConnection(false, "BROKER CLIENT UNAVAILABLE"); return; }
  stopSocket(); stopBrokerPolling();
  state.candles=[]; state.lastMessageTime=null; state.lastStreamMessageTime=null;
  if(state.candleSeries)state.candleSeries.setData([]);
  setConnection(false, "BROKER CATALOGUE CHECKING");
  setText("signalDirection","WAIT"); setText("signalProbability","--/100");
  setText("brokerFeedStatus", "CHECKING");
  try {
    const result = await client.catalogue(broker, book);
    if (requestId !== state.catalogueRequestNumber || broker !== state.provider) return;
    const instruments = Array.isArray(result.instruments) ? result.instruments.filter(item => item && item.active === true && item.book === book && typeof item.symbol === "string" && item.symbol.length > 0 && isForexInstrument(item)) : [];
    state.supportedSymbols = instruments.map(item => item.symbol);
    selector.replaceChildren();
    const brokerSelect = $("brokerInstrumentSelect"); if (brokerSelect) brokerSelect.replaceChildren();
    for (const item of instruments) {
      const option = document.createElement("option"); option.value = item.symbol; option.textContent = item.symbol + " · " + (item.label || book.toUpperCase()); selector.appendChild(option);
      if (brokerSelect) brokerSelect.appendChild(option.cloneNode(true));
    }
    setText("activePairs", instruments.length); setText("brokerInstrumentCount", instruments.length);
    setText("brokerFeedStatus", "NOT VERIFIED"); setText("brokerFeedMessage", result.message || "Provider catalogue received. Terminal comparison is still required.");
    const list = $("brokerInstrumentList");
    if (list) {
      list.replaceChildren();
      for (const item of instruments.slice(0,100)) { const row=document.createElement("div"); row.className="settings-row"; const name=document.createElement("strong"); name.textContent=item.symbol; const meta=document.createElement("span"); meta.textContent="PROVIDER RETURNED · NOT VERIFIED"; row.append(name,meta); list.appendChild(row); }
    }
    if (!instruments.length) {
      selector.innerHTML='<option value="">No active provider instruments</option>'; if(list)list.textContent="No active provider instruments returned for this book.";
      state.symbol=""; state.candles=[]; if(state.candleSeries)state.candleSeries.setData([]);
      setText("signalDirection","WAIT"); setText("signalReason","No active provider instruments were returned."); setConnection(false,"BROKER DATA NOT VERIFIED"); showChartError("No active broker instruments returned for this book."); return;
    }
    const preferred=instruments.some(item=>item.symbol===state.symbol)?state.symbol:instruments[0].symbol;
    state.symbol=preferred; selector.value=preferred; if(brokerSelect)brokerSelect.value=preferred;
    setText("assetInfo",instruments.length+" active "+book+" instruments returned by "+broker+". Broker status remains NOT VERIFIED.");
    await changeInstrument(preferred);
  } catch(error) {
    if(requestId!==state.catalogueRequestNumber)return;
    state.supportedSymbols=[]; selector.innerHTML='<option value="">Broker catalogue unavailable</option>';
    setText("brokerFeedStatus",error.status===401?"AUTH REQUIRED":error.status===503?"NOT CONFIGURED":"UNAVAILABLE");
    setText("brokerFeedMessage",error.message||"Broker catalogue unavailable."); setConnection(false,"BROKER DATA NOT VERIFIED"); showChartError(error.message||"Broker catalogue unavailable.");
  }
}

/* VERIFIED MARKET CATALOGUE */

async function loadMarketCatalogue() {
  const selector = $("assetSelect");
  if (!selector) return;
  const requestId = ++state.catalogueRequestNumber;
  const providerId = state.provider;
  selector.innerHTML = '<option value="">Loading Forex pairs...</option>';
  if (!isBrokerProvider(providerId)) {
    selector.innerHTML = '<option value="">Forex broker provider required</option>';
    state.supportedSymbols = [];
    setConnection(false, "FOREX FEED UNAVAILABLE");
    setText("activePairs", "0");
    showNotice("Only provider-returned Forex currency pairs are supported. Crypto, stocks and commodities are disabled.");
    return;
  }
  if (isBrokerProvider(providerId)) {
    await loadBrokerMarketCatalogue(requestId, providerId);
    return;
  }
  const api = window.SUPER_ONE_PROVIDERS;
  if (!api) {
    selector.innerHTML = '<option value="">Provider unavailable</option>';
    setConnection(false, "PROVIDER UNAVAILABLE");
    showNotice("Market provider adapters did not load.");
    return;
  }
  const provider = providerId === "coinbase" ? api.Coinbase : api.Binance;
  for (let attempt = 0; attempt < CONFIG.REST_RETRY_ATTEMPTS; attempt++) {
    try {
      if (requestId !== state.catalogueRequestNumber || providerId !== state.provider) return;
      if (attempt > 0) {
        setConnection(false, "RETRYING INSTRUMENT CATALOGUE");
        showNotice("Provider catalogue retry " + (attempt + 1) + "/" + CONFIG.REST_RETRY_ATTEMPTS + "...");
      }
      const products = await provider.getProducts();
      if (requestId !== state.catalogueRequestNumber || providerId !== state.provider) return;
      if (!Array.isArray(products) || !products.length) throw new Error("No verified instruments returned by provider.");
      state.supportedSymbols = products.map(item => item.id);
      selector.innerHTML = "";
      products.forEach(item => {
        const option = document.createElement("option");
        option.value = item.id;
        option.textContent = item.id + " · " + item.quoteAsset;
        selector.appendChild(option);
      });
      const preferred = providerId === "binance" ? "BTCUSDT" : "BTC-USD";
      state.symbol = state.supportedSymbols.includes(preferred) ? preferred : state.supportedSymbols[0];
      selector.value = state.symbol;
      setText("activePairs", state.supportedSymbols.length);
      showNotice(providerId === "binance"
        ? "Binance Spot USDT catalogue verified. Live candle stream is available."
        : "Coinbase Exchange USD/USDT products verified. Candles are REST snapshots; no live candle stream is provided by this app.");
      if (state.symbol) await changeInstrument(state.symbol);
      return;
    } catch (error) {
      if (requestId !== state.catalogueRequestNumber || providerId !== state.provider) return;
      console.error("Catalogue attempt " + (attempt + 1) + " failed:", error);
      if (!window.SUPER_ONE_REST_RETRY.shouldRetry(attempt + 1, CONFIG.REST_RETRY_ATTEMPTS)) {
        selector.innerHTML = '<option value="">Market catalogue unavailable</option>';
        setConnection(false, "DATA UNAVAILABLE");
        showNotice((error.message || "Unable to load verified instruments.") + " Automatic retries exhausted. Try changing provider or reconnecting.");
        return;
      }
      const delay = window.SUPER_ONE_RECONNECT.delayForAttempt(attempt + 1, {
        baseDelayMs: CONFIG.REST_RETRY_BASE_DELAY_MS,
        maxDelayMs: CONFIG.REST_RETRY_MAX_DELAY_MS,
        jitterRatio: 0.15
      });
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

/* MARKET CATEGORY */

function handleMarketChange() {
  const selector = $("marketType");
  if (!selector) return;
  state.market = selector.value;
  if (isBrokerProvider() && state.market !== "binary") {
    state.market = "binary";
    selector.value = "binary";
    showNotice("Quotex and Pocket Option instruments are loaded through Binary Broker mode. SUPER ONE X supports Forex currency pairs only.");
    loadMarketCatalogue();
    return;
  }
  if (state.market === "binary" && isBrokerProvider()) { loadMarketCatalogue(); return; }
  if (state.market !== "crypto") {
    stopSocket();
    if (state.snapshotTimer) clearInterval(state.snapshotTimer);
    state.candles = [];
    state.pendingPaperSignal = null;
    state.lastMessageTime = null;
    state.lastStreamMessageTime = null;
    state.streamConnectedAt = null;
    renderProviderHealth();
    setConnection(false, "SOURCE UNAVAILABLE");
    setText("engineStatus", "STANDBY");
    setText("signalEngineStatus", "STANDBY");
    setText("chartAsset", "No supported instrument");
    setText("currentPrice", "--");
    showNotice("No verified provider feed is configured for this category. Forex, stocks and OTC remain unavailable.");
    showChartError("No verified data source for this market category.");
    return;
  }
  loadMarketCatalogue();
}

/* HISTORICAL CANDLES */

function normalizeKline(row) {
  return {
    time: Math.floor(Number(row[0]) / 1000),
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
    closeTime: Number(row[6]),
    closed: Number(row[6]) < Date.now()
  };
}

async function loadCandles() {
  if (!state.symbol || (state.market !== "crypto" && !isBrokerProvider())) return;
  const requestId = ++state.requestNumber;
  const selectedSymbol = state.symbol;
  const selectedInterval = state.interval;
  const selectedProvider = state.provider;
  state.loading = true;
  try {
    if (isBrokerProvider(selectedProvider)) {
      const broker = selectedProvider;
      const book = $("brokerBookSelect")?.value || "regular";
      const result = await window.SUPER_ONE_BROKER_FEED.candles(broker, book, selectedSymbol, selectedInterval, CONFIG.HISTORY_LIMIT);
      if (requestId !== state.requestNumber || selectedSymbol !== state.symbol || selectedInterval !== state.interval || selectedProvider !== state.provider) return;
      const candles = window.SUPER_ONE_BROKER_MARKET?.normalize(result, {broker, book, symbol:selectedSymbol, timeframe:selectedInterval});
      if (!Array.isArray(candles) || !candles.length) throw new Error("No validated broker candles returned yet. Wait for provider ticks or choose another instrument.");
      state.candles = candles;
      if (state.candleSeries) {
        state.candleSeries.setData(candles.map(c => ({time:c.time,open:c.open,high:c.high,low:c.low,close:c.close})));
        state.chart.timeScale().fitContent();
      }
      hideChartPlaceholder();
      state.lastMessageTime = Date.now();
      state.lastStreamMessageTime = null;
      renderProviderHealth();
      updateLatestCandle();
      setConnection(false, "BROKER DATA NOT VERIFIED");
      setText("engineStatus", "DATA RECEIVED · UNVERIFIED");
      setText("signalEngineStatus", "SIGNALS BLOCKED");
      setText("signalDirection", "WAIT");
      setText("signalDescription", "Broker candles loaded for chart research only.");
      setText("signalReason", "Broker terminal price comparison is incomplete. CALL/PUT generation remains disabled.");
      setText("brokerCandlePreview", candles.length + " broker candles loaded into the main chart · " + broker + " · " + book + " · NOT VERIFIED.");
      return;
    }
    const providerApi = window.SUPER_ONE_PROVIDERS;
    if (!providerApi) throw new Error("Provider adapter unavailable.");
    const provider = selectedProvider === "coinbase" ? providerApi.Coinbase : providerApi.Binance;
    let lastError = null;
    for (let attempt = 0; attempt < CONFIG.REST_RETRY_ATTEMPTS; attempt++) {
      if (requestId !== state.requestNumber || selectedSymbol !== state.symbol ||
          selectedInterval !== state.interval || selectedProvider !== state.provider) return;
      try {
        if (attempt > 0) {
          setConnection(false, "RETRYING MARKET SNAPSHOT " + (attempt + 1) + "/" + CONFIG.REST_RETRY_ATTEMPTS);
          showNotice("Market data request retry " + (attempt + 1) + "/" + CONFIG.REST_RETRY_ATTEMPTS + "...");
        }
        const candles = await provider.getCandles(selectedSymbol, selectedInterval, CONFIG.HISTORY_LIMIT);
        if (requestId !== state.requestNumber || selectedSymbol !== state.symbol ||
            selectedInterval !== state.interval || selectedProvider !== state.provider) return;
        if (!Array.isArray(candles) || !candles.length) throw new Error("No candle data returned.");
        const duration = getIntervalMilliseconds();
        state.candles = candles.map(item => ({
          time: item.time,
          open: item.open, high: item.high, low: item.low, close: item.close, volume: item.volume,
          closeTime: item.timestamp + duration - 1,
          closed: item.timestamp + duration <= Date.now()
        }));
        if (state.candleSeries) {
          state.candleSeries.setData(state.candles.map(c => ({time:c.time,open:c.open,high:c.high,low:c.low,close:c.close})));
          state.chart.timeScale().fitContent();
        }
        hideChartPlaceholder();
        state.lastMessageTime = Date.now();
        renderProviderHealth();
        updateLatestCandle();
        updateSignalAnalysis();
        setConnection(false, selectedProvider === "binance"
          ? "REST SNAPSHOT · STREAM STARTING"
          : "FOREX DEMO DATA NOT VERIFIED");
        setText("engineStatus", "ANALYZING");
        setText("signalEngineStatus", selectedProvider === "binance" ? "RULE-BASED" : "SNAPSHOT ONLY");
        return;
      } catch (error) {
        if (requestId !== state.requestNumber) return;
        lastError = error;
        console.error("Candle request attempt " + (attempt + 1) + " failed:", error);
        if (!window.SUPER_ONE_REST_RETRY.shouldRetry(attempt + 1, CONFIG.REST_RETRY_ATTEMPTS)) break;
        const delay = window.SUPER_ONE_RECONNECT.delayForAttempt(attempt + 1, {
          baseDelayMs: CONFIG.REST_RETRY_BASE_DELAY_MS,
          maxDelayMs: CONFIG.REST_RETRY_MAX_DELAY_MS,
          jitterRatio: 0.15
        });
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    if (requestId !== state.requestNumber) return;
    setConnection(false, "DATA UNAVAILABLE · RETRIES EXHAUSTED");
    showChartError("Market candles unavailable after automatic retries. No simulated data displayed.");
    showNotice((lastError?.message || "Market data unavailable.") + " Automatic retries exhausted. Change instrument or provider to retry.");
  } finally {
    if (requestId === state.requestNumber) state.loading = false;
  }
}

/* LIVE WEBSOCKET */

function stopSocket(preserveAttempts = false) {
  state.socketGeneration++;
  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }
  const socket = state.socket;
  state.socket = null;
  state.streamConnectedAt = null;
  if (!preserveAttempts) state.reconnectAttempts = 0;
  if (socket) {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try { socket.close(); } catch (error) {
      console.warn("Socket close cleanup failed:", error);
    }
  }
}

function scheduleSocketReconnect(reason = "CONNECTION LOST") {
  if (state.provider !== "binance" || !state.symbol || state.market !== "crypto") return;
  if (state.reconnectTimer) return;
  const policy = window.SUPER_ONE_RECONNECT;
  if (!policy) {
    setConnection(false, "RECONNECT POLICY UNAVAILABLE");
    return;
  }
  state.reconnectAttempts += 1;
  const delay = policy.delayForAttempt(state.reconnectAttempts, {
    baseDelayMs: CONFIG.RECONNECT_BASE_DELAY_MS,
    maxDelayMs: CONFIG.RECONNECT_MAX_DELAY_MS,
    jitterRatio: 0.2
  });
  const seconds = Math.max(1, Math.ceil(delay / 1000));
  setConnection(false, "RECONNECTING IN " + seconds + "s · TRY " + state.reconnectAttempts);
  setText("signalReason", reason + ". Reconnecting automatically with a capped backoff.");
  state.reconnectTimer = setTimeout(() => {
    state.reconnectTimer = null;
    connectSocket();
  }, delay);
}

function connectSocket() {
  stopSocket(true);
  if (state.provider !== "binance" || !state.symbol || state.market !== "crypto") return;
  const api = window.SUPER_ONE_PROVIDERS?.Binance;
  if (!api) {
    setConnection(false, "PROVIDER UNAVAILABLE");
    return;
  }
  const generation = state.socketGeneration;
  let socketRef = null;
  try {
    socketRef = api.createCandleSocket(state.symbol, state.interval, {
      onStatus(status) {
        if (generation !== state.socketGeneration) return;
        if (status === "CONNECTED") {
          state.streamConnectedAt = Date.now();
          setConnection(false, "STREAM CONNECTED · WAITING FOR DATA");
        }
        if (status === "ERROR" || status === "DISCONNECTED") {
          setConnection(false, "STREAM INTERRUPTED");
          scheduleSocketReconnect("Provider reported " + status.toLowerCase());
          try { socketRef?.close(); } catch (_) {}
        }
      },
      onCandle(candle) {
        if (generation !== state.socketGeneration || state.socket !== socketRef) return;
        state.lastMessageTime = Date.now();
        state.lastStreamMessageTime = state.lastMessageTime;
        state.streamConnectedAt = null;
        state.reconnectAttempts = 0;
        setConnection(true, "LIVE STREAM");
        receiveLiveCandle(candle);
      },
      onError(error) {
        if (generation !== state.socketGeneration) return;
        console.error("Legacy public market stream error:", error);
        scheduleSocketReconnect("WebSocket transport error");
        try { socketRef?.close(); } catch (_) {}
      }
    });
    state.socket = socketRef;
    socketRef.addEventListener("close", () => {
      if (generation !== state.socketGeneration || state.socket !== socketRef) return;
      state.socket = null;
      setConnection(false, "STREAM CLOSED");
      scheduleSocketReconnect("WebSocket closed");
    });
  } catch (error) {
    console.error("WebSocket creation failed:", error);
    state.socket = null;
    setConnection(false, "STREAM ERROR");
    scheduleSocketReconnect("WebSocket could not be created");
  }
}

function recoverStaleSocket(reason) {
  if (state.provider !== "binance" || state.market !== "crypto") return;
  setConnection(false, "DATA STALE");
  setText("signalReason", reason);
  const socket = state.socket;
  scheduleSocketReconnect(reason);
  if (socket) {
    try { socket.close(); } catch (error) {
      console.warn("Stale socket close failed:", error);
      if (state.socket === socket) state.socket = null;
    }
  }
}

function receiveLiveCandle(candle) {
  const last = state.candles[state.candles.length - 1];

  if (!last) {
    state.candles.push(candle);

  } else if (candle.time === last.time) {
    const wasClosed = last.closed;
    Object.assign(last, candle);

    if (!wasClosed && candle.closed) {
      handleClosedCandle(candle);
    }

  } else if (candle.time > last.time) {
    if (!last.closed) {
      last.closed = true;
      handleClosedCandle(last);
    }

    state.candles.push(candle);
    activatePaperSignal(candle);

    if (state.candles.length > CONFIG.HISTORY_LIMIT) {
      state.candles.shift();
    }

  } else {
    return;
  }

  if (state.candleSeries) {
    state.candleSeries.update({
      time: candle.time,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close
    });
  }

  hideChartPlaceholder();
  updateLatestCandle();
  renderProviderHealth();
  updateSignalAnalysis();
}

/* CANDLE DISPLAY */

function updateLatestCandle() {
  const candle = state.candles[state.candles.length - 1];
  if (!candle) return;

  setText("chartAsset", state.symbol + " · " + state.interval);
  setText("currentPrice", formatPrice(candle.close));
  setText("candleOpen", formatPrice(candle.open));
  setText("candleHigh", formatPrice(candle.high));
  setText("candleLow", formatPrice(candle.low));
  setText("candleClose", formatPrice(candle.close));

  const change = candle.close - candle.open;
  const percent = candle.open ? (change / candle.open) * 100 : 0;
  const priceChange = $("priceChange");

  if (priceChange) {
    priceChange.textContent =
      (change >= 0 ? "+" : "") + percent.toFixed(3) + "%";

    priceChange.style.color =
      change >= 0 ? "#00e6a0" : "#ff496c";
  }
}

/* INDICATORS */

function calculateEMA(values, period) {
  if (values.length < period) return null;

  const multiplier = 2 / (period + 1);

  let ema = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;

  for (let i = period; i < values.length; i++) {
    ema = values[i] * multiplier + ema * (1 - multiplier);
  }

  return ema;
}

function calculateRSI(values, period = 14) {
  if (values.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const difference = values[i] - values[i - 1];

    if (difference > 0) gains += difference;
    else losses += Math.abs(difference);
  }

  const averageGain = gains / period;
  const averageLoss = losses / period;

  if (averageLoss === 0) return 100;

  const relativeStrength = averageGain / averageLoss;
  return 100 - 100 / (1 + relativeStrength);
}

function calculateAverageVolume(candles, period = 20) {
  if (candles.length < period) return null;

  const values = candles.slice(-period).map((item) => item.volume);

  return values.reduce((sum, value) => sum + value, 0) / period;
}

/*
 * Transparent rule-based direction filter.
 * Scores are not statistically validated win probabilities.
 */

function analyseCandles() {
  const closed = state.candles.filter((item) => item.closed);

  if (closed.length < 40) {
    return {
      direction: "WAIT",
      score: 0,
      call: 50,
      put: 50,
      reason: "At least 40 completed candles are required."
    };
  }

  const closes = closed.map((item) => item.close);
  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const rsi = calculateRSI(closes, 14);

  const last = closed[closed.length - 1];
  const previous = closed[closed.length - 2];
  const averageVolume = calculateAverageVolume(closed, 20);

  if (ema9 === null || ema21 === null || rsi === null || !last || !previous) {
    return {
      direction: "WAIT",
      score: 0,
      call: 50,
      put: 50,
      reason: "Insufficient indicator data."
    };
  }

  const bullishTrend = ema9 > ema21;
  const bearishTrend = ema9 < ema21;
  const bullishMomentum = last.close > previous.close;
  const bearishMomentum = last.close < previous.close;
  const aboveFastEMA = last.close > ema9;
  const belowFastEMA = last.close < ema9;

  const volumeValid =
    averageVolume !== null &&
    last.volume >= averageVolume * 0.5;

  const trendStrength = Math.abs((ema9 - ema21) / ema21) * 100;

  let direction = "WAIT";
  let score = 0;
  let reason = "Trend and momentum are not sufficiently aligned.";

  if (
    bullishTrend &&
    bullishMomentum &&
    aboveFastEMA &&
    rsi >= 52 &&
    rsi <= 68 &&
    volumeValid
  ) {
    direction = "CALL";
    score = Math.min(
      75,
      55 +
      Math.min(trendStrength * 4, 10) +
      Math.min((rsi - 52) * 0.35, 5) +
      5
    );

    reason = "Bullish EMA alignment, positive momentum, RSI and volume checks passed.";

  } else if (
    bearishTrend &&
    bearishMomentum &&
    belowFastEMA &&
    rsi >= 32 &&
    rsi <= 48 &&
    volumeValid
  ) {
    direction = "PUT";
    score = Math.min(
      75,
      55 +
      Math.min(trendStrength * 4, 10) +
      Math.min((48 - rsi) * 0.35, 5) +
      5
    );

    reason = "Bearish EMA alignment, negative momentum, RSI and volume checks passed.";
  }

  const call = direction === "WAIT"
    ? 50
    : direction === "CALL"
      ? Math.round(score)
      : 100 - Math.round(score);
  const put = 100 - call;

  return {
    direction,
    score: Math.round(score),
    call,
    put,
    rsi: Number(rsi.toFixed(2)),
    ema9,
    ema21,
    reason
  };
}

/* CHECKPOINT AND ENTRY TIMING */

function getTimingState() {
  const candle = state.candles[state.candles.length - 1];
  if (!candle || !Number.isFinite(candle.time)) {
    return { remaining: null, elapsed: null, phase: "NO_DATA", entry: "WAIT", candleStart: null, candleEnd: null, timing: null };
  }

  const duration = getIntervalMilliseconds();
  const now = Date.now();
  const currentCandleStart = candle.time * 1000;
  const waitingForNextCandle = candle.closed === true;
  const candleStart = waitingForNextCandle ? currentCandleStart + duration : currentCandleStart;
  const candleEnd = candleStart + duration;

  // A closed candle is not proof that the next candle has arrived.
  // Never open an entry window until the provider sends that new candle.
  let result;
  if (waitingForNextCandle && now >= candleStart) {
    result = {
      phase: "WAITING_FOR_CANDLE",
      direction: "WAIT",
      elapsedSeconds: null,
      remainingSeconds: 0,
      untilStartSeconds: null,
      entryAllowed: false,
      reason: "Waiting for the provider's first update for the new candle."
    };
  } else {
    result = window.SUPER_ONE_ENTRY_TIMING?.evaluate({
      candleStartMs: candleStart,
      nowMs: now,
      durationMs: duration,
      expirySeconds: state.expirySeconds,
      feedStatus: state.provider === "binance" && state.connected ? "LIVE" : "SNAPSHOT",
      direction: "WAIT",
      score: 0
    }) || { phase: "NO_DATA", remainingSeconds: null, elapsedSeconds: null, untilStartSeconds: null };
  }

  const entry = result.phase === "ENTRY_WINDOW" ? "0-5 SEC"
    : result.phase === "CHECKPOINT" ? "PREPARE"
    : result.phase === "FINAL_CHECK" ? "NEXT OPEN" : "WAIT";

  return {
    remaining: result.remainingSeconds,
    untilStart: result.untilStartSeconds,
    elapsed: result.elapsedSeconds,
    phase: result.phase,
    entry,
    candleStart,
    candleEnd,
    timing: result
  };
}

function updatePreCandleDisplay(analysis = analyseCandles()) {
  const timing = getTimingState();

  if (timing.phase === "NO_DATA") {
    setText("preCandleCheckpoint", "NO DATA");
    setText("preCandleStatus", "WAIT");
    setText("preCandleNote", "Waiting for a valid candle timestamp and duration.");
    setText("candleCountdown", "--:--");
    setText("entryWindow", "WAIT");
    return;
  }

  const preparing = timing.phase === "PREPARING";
  const countdownSeconds = preparing ? timing.untilStart : timing.remaining;
  const displayTime = timing.phase === "PREPARING" || timing.phase === "WAITING_FOR_CANDLE" ? timing.candleStart : timing.candleEnd;
  if (Number.isFinite(displayTime)) setText("nextCandleTime", formatTime(displayTime));

  if (countdownSeconds === null || !Number.isFinite(countdownSeconds)) {
    setText("candleCountdown", "--:--");
  } else {
    const safeSeconds = Math.max(0, countdownSeconds);
    const minutes = Math.floor(safeSeconds / 60);
    const seconds = safeSeconds % 60;
    setText("candleCountdown", String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0"));
  }

  if (preparing) {
    setText("preCandleCheckpoint", "NEXT CANDLE");
    setText("preCandleStatus", "PREPARING");
    setText("preCandleNote", "Next candle opens in " + timing.untilStart + " seconds. No early entry window is active.");
    setText("entryWindow", "WAIT");
    return;
  }

  if (timing.phase === "WAITING_FOR_CANDLE") {
    setText("preCandleCheckpoint", "WAITING FOR OPEN");
    setText("preCandleStatus", "WAIT");
    setText("preCandleNote", "The previous candle closed. Waiting for the provider to confirm the new candle before starting entry timing.");
    setText("entryWindow", "WAIT");
    return;
  }

  if (timing.phase === "ENTRY_WINDOW") {
    setText("preCandleCheckpoint", "NEW CANDLE");
    setText("preCandleStatus", analysis.direction === "WAIT" ? "WAIT" : "ENTRY WINDOW");
    setText("preCandleNote", analysis.direction === "WAIT"
      ? "New candle opened, but no directional setup is confirmed. Wait."
      : "New candle has opened. The first 5 seconds are the defined entry observation window. Confirm your own platform price before acting.");
  } else if (timing.phase === "FINAL_CHECK") {
    setText("preCandleCheckpoint", "FINAL CHECK");
    setText("preCandleStatus", "WAIT FOR OPEN");
    setText("preCandleNote", "Final review: do not treat the closing candle as the next candle. Wait for the next candle to open.");
  } else if (timing.phase === "CHECKPOINT") {
    setText("preCandleCheckpoint", "≤ 35 SEC");
    setText("preCandleStatus", analysis.direction === "WAIT" ? "WAIT" : "PRE-CHECK");
    setText("preCandleNote", analysis.direction === "WAIT"
      ? "35-second checkpoint reached. Conditions are not aligned; remain on WAIT."
      : "35-second checkpoint reached. A preliminary direction is available, but wait for the next candle opening before considering entry.");
  } else if (timing.phase === "EXPIRED") {
    setText("preCandleCheckpoint", "EXPIRED");
    setText("preCandleStatus", "WAIT");
    setText("preCandleNote", "The candle timing window expired. Waiting for fresh candle data.");
  } else {
    setText("preCandleCheckpoint", timing.remaining + " SEC");
    setText("preCandleStatus", "MONITORING");
    setText("preCandleNote", "Monitoring the live candle. The 35-second checkpoint has not started yet.");
  }

  setText("entryWindow",
    timing.phase === "ENTRY_WINDOW" && analysis.direction !== "WAIT" ? "0-5 SEC"
      : timing.phase === "CHECKPOINT" && analysis.direction !== "WAIT" ? "NEXT OPEN"
      : timing.phase === "FINAL_CHECK" ? "WAIT OPEN" : "WAIT"
  );
}

function renderEntryTiming(analysis, timing) {
  const candle = state.candles[state.candles.length - 1];
  const result = window.SUPER_ONE_ENTRY_TIMING?.evaluate({
    candleStartMs: timing?.candleStart ?? NaN,
    nowMs: Date.now(),
    durationMs: getIntervalMilliseconds(),
    expirySeconds: state.expirySeconds,
    feedStatus: state.provider === "binance" && state.connected ? "LIVE" : "SNAPSHOT",
    direction: analysis.direction,
    score: analysis.score
  }) || timing?.timing;
  const finalResult = timing?.phase === "WAITING_FOR_CANDLE" ? timing.timing : result;
  if (!finalResult) return;
  setText("timingPhase", finalResult.phase.replaceAll("_", " "));
  setText("timingPhaseDetail", finalResult.phase.replaceAll("_", " "));
  setText("timingElapsed", finalResult.elapsedSeconds === undefined || finalResult.elapsedSeconds === null ? "-- SEC" : finalResult.elapsedSeconds + " SEC");
  setText("timingRemaining", finalResult.remainingSeconds === null ? "-- SEC" : finalResult.remainingSeconds + " SEC");
  setText("timingExpiry", state.expirySeconds / 60 + " MIN");
  setText("timingReason", finalResult.reason);
}

function renderICTDiagnostics(candles) {
 const result=window.SUPER_ONE_ICT_SMC?.analyse(candles);
 if(!result)return;
 setText("ictStatus",result.ready?"CANDLE HEURISTICS":"WAITING");
 if(!result.ready){setText("ictNote",result.reason);return;}
 const fmt=value=>Number.isFinite(value)?formatPrice(value):"--";
 setText("ictStructure",result.structure);
 setText("ictChoch",result.choch);
 setText("ictSweep",result.liquiditySweep);
 setText("ictDisplacement",result.displacement===null?"--":result.displacement+"× avg body");
 setText("ictSwingHigh",fmt(result.swingHigh));
 setText("ictSwingLow",fmt(result.swingLow));
 setText("ictOrderBlock",result.orderBlock?result.orderBlock.type+" · "+fmt(result.orderBlock.low)+"–"+fmt(result.orderBlock.high):"No displacement candidate");
 const list=$("ictFvgList");
 if(list){list.replaceChildren();if(!result.fairValueGaps.length){const p=document.createElement("p");p.className="empty-state";p.textContent="No recent three-candle imbalance candidate.";list.appendChild(p);}else result.fairValueGaps.forEach(zone=>{const p=document.createElement("p");p.className="settings-row";p.textContent=zone.type+" · "+fmt(zone.low)+"–"+fmt(zone.high);list.appendChild(p);});}
 setText("ictNote",result.note);
}

/* SIGNAL DISPLAY */

function renderBrokerSignalsBlocked() {
  const reason = isBrokerProvider()
    ? "Broker candles are for chart research only. CALL/PUT stays disabled until demo-terminal prices, timing and feed freshness are independently verified."
    : "The selected market does not have a verified signal feed. Remain on WAIT.";
  const result = $("signalResult");
  if (result) {
    result.classList.remove("call", "put");
    result.classList.add("wait");
  }
  setText("signalDirection", "WAIT");
  setText("signalDescription", "Signal generation is blocked for this data source.");
  setText("signalSymbol", "—");
  setText("signalProbability", "--/100");
  setText("callProbability", "0/100");
  setText("putProbability", "0/100");
  const callBar = $("callProbabilityBar");
  const putBar = $("putProbabilityBar");
  if (callBar) callBar.style.width = "0%";
  if (putBar) putBar.style.width = "0%";
  setText("signalReason", reason);
  setText("signalExpiry", state.expirySeconds / 60 + " MIN");
  setText("engineStatus", "WAITING FOR VERIFICATION");
  setText("signalEngineStatus", "SIGNALS BLOCKED");
  setText("predictionNote", reason);
  setText("preAdvanceDirection", "WAIT");
  setText("preAdvanceScore", "--");
  setText("preAdvanceRsi", "--");
  setText("preAdvanceReason", reason);
  setText("preCandleCheckpoint", "NOT VERIFIED");
  setText("preCandleStatus", "WAIT");
  setText("preCandleNote", reason);
  setText("entryWindow", "WAIT");
  setText("timingPhase", "NOT VERIFIED");
  setText("timingPhaseDetail", "NOT VERIFIED");
  setText("timingElapsed", "-- SEC");
  setText("timingRemaining", "-- SEC");
  setText("timingExpiry", state.expirySeconds / 60 + " MIN");
  setText("timingReason", reason);
}

function updateSignalAnalysis() {
  if (isBrokerProvider() || state.market !== "crypto") {
    renderBrokerSignalsBlocked();
    return;
  }

  const rawAnalysis = analyseCandles();
  const timing = getTimingState();
  const feedStatus = state.provider === "binance" && state.connected ? "LIVE" : "SNAPSHOT";
  const mtfFresh = state.mtfSignalResult && state.mtfSignalResult.symbol === state.symbol &&
    Date.now() - state.mtfSignalResult.checkedAt <= 120000;
  const mtfConfirmed = Boolean(mtfFresh && state.mtfSignalResult.direction !== "WAIT" &&
    state.mtfSignalResult.direction === rawAnalysis.direction);
  const quality = window.SUPER_ONE_SIGNAL_QUALITY?.evaluate({
    analysis: rawAnalysis,
    phase: timing.phase,
    feedStatus,
    feedAgeMs: state.lastMessageTime ? Date.now() - state.lastMessageTime : Infinity,
    candleCount: state.candles.filter(c => c.closed).length,
    minimumScore: window.SUPER_ONE_SETTINGS?.get().minimumScore || 60,
    mtfConfirmed
  }) || { direction: "WAIT", score: 0, reason: "Signal quality engine unavailable." };
  const analysis = { ...rawAnalysis, direction: quality.direction, score: quality.score };
  const preAdvance = window.SUPER_ONE_PRE_ADVANCE?.evaluate({ candles: state.candles });
  if (preAdvance) {
    setText("preAdvanceDirection", preAdvance.direction);
    setText("preAdvanceScore", preAdvance.ready ? preAdvance.score + "/100" : "--");
    setText("preAdvanceRsi", preAdvance.ready ? preAdvance.rsi : "--");
    setText("preAdvanceReason", preAdvance.reason);
  }

  let displayDirection = quality.direction;
  let description = "Quality-filtered directional setup";

  if (!state.connected) {
    displayDirection = "WAIT";
    description = "Waiting for live data";
  } else if (timing.phase === "MONITORING" || timing.phase === "PREPARING" || timing.phase === "EXPIRED" || timing.phase === "NO_DATA") {
    displayDirection = "WAIT";
    description = timing.phase === "EXPIRED" ? "Candle timing expired · waiting for fresh data" : timing.phase === "PREPARING" ? "Waiting for next candle open" : "Waiting for the 35-second checkpoint";
  } else if (analysis.direction === "WAIT") {
    description = "No confirmed directional setup";
  } else if (timing.phase === "CHECKPOINT") {
    description = "Preliminary direction · wait for next candle";
  } else if (timing.phase === "FINAL_CHECK") {
    description = "Final review · wait for next candle opening";
  } else if (timing.phase === "ENTRY_WINDOW") {
    description = "New candle entry observation window";
  }

  const result = $("signalResult");

  if (result) {
    result.classList.remove("call", "put", "wait");
    result.classList.add(displayDirection.toLowerCase());
  }

  setText("signalDirection", displayDirection);

  setText(
    "signalDescription",
    displayDirection === "WAIT" ? description : description
  );

  setText(
    "signalSymbol",
    displayDirection === "CALL" ? "↑" :
    displayDirection === "PUT" ? "↓" : "—"
  );

  setText(
    "signalProbability",
    displayDirection === "WAIT" ? "--/100" : analysis.score + "/100"
  );

  setText("callProbability", analysis.call + "/100");
  setText("putProbability", analysis.put + "/100");

  const callBar = $("callProbabilityBar");
  const putBar = $("putProbabilityBar");

  if (callBar) callBar.style.width = analysis.call + "%";
  if (putBar) putBar.style.width = analysis.put + "%";

  setText("signalReason", displayDirection === "WAIT" ? quality.reason : analysis.reason);

  setText("signalExpiry", state.expirySeconds / 60 + " MIN");
  setText("engineStatus", state.candles.filter(c => c.closed).length >= 50 ? "ANALYZING" : "WARMING UP");
  setText("signalEngineStatus", "RULE-BASED");

  setText(
    "predictionNote",
    "Model scores are not measured win probabilities. " + quality.reason + " RSI: " + (rawAnalysis.rsi ?? "--") + ". Completed candles only."
  );

  updatePreCandleDisplay(analysis);
  renderEntryTiming(analysis, timing);
  renderICTDiagnostics(state.candles.filter(c=>c.closed));
  window.dispatchEvent(new CustomEvent("super-one:analysis", { detail: {
    direction: displayDirection, score: analysis.score, phase: timing.phase,
    symbol: state.symbol, timeframe: state.interval, expirySeconds: state.expirySeconds,
    candleTime: state.candles[state.candles.length - 1]?.time ?? null,
    feedStatus: state.provider === "binance" && state.connected ? "LIVE" :
      state.provider === "coinbase" && String($("connectionStatus")?.textContent || "").includes("SNAPSHOT") ? "SNAPSHOT" : "STALE",
    feedAgeMs: state.lastMessageTime ? Date.now() - state.lastMessageTime : Infinity,
    candleCount: state.candles.filter(c => c.closed).length,
    mtfConfirmed,
    candles: state.candles.slice(-120)
  }}));
}

/* PAPER SIGNAL HISTORY */

function loadSavedHistory() {
  try {
    const stored = localStorage.getItem("super_one_x_history");
    state.history = stored ? JSON.parse(stored) : [];

    if (!Array.isArray(state.history)) state.history = [];
  } catch {
    state.history = [];
  }

  state.pendingPaperSignal = state.history.find(item => item && item.result === "PENDING" && ["WAITING_ENTRY", "ACTIVE"].includes(item.status)) || null;
  renderHistory();
  renderPerformance();
}

function saveHistory() {
  try {
    localStorage.setItem(
      "super_one_x_history",
      JSON.stringify(state.history.slice(0, CONFIG.MAX_HISTORY_RECORDS))
    );
  } catch (error) {
    console.warn("History could not be saved:", error);
  }
}

function cancelPendingPaperSignal(reason) {
  const pending = state.pendingPaperSignal;
  if (!pending) return;
  const record = state.history.find(item => item.id === pending.id);
  if (record) {
    record.status = "CANCELLED";
    record.result = "CANCELLED";
    record.cancelReason = reason;
  }
  state.pendingPaperSignal = null;
  saveHistory();
  renderHistory();
  renderPerformance();
}

function recordSignal(analysis, candle) {
  if (!window.SUPER_ONE_PAPER_TRACKER || !candle || state.pendingPaperSignal ||
      state.lastSignalCandleTime === candle.time) return;

  const mtfFresh = state.mtfSignalResult &&
    state.mtfSignalResult.symbol === state.symbol &&
    Date.now() - state.mtfSignalResult.checkedAt <= 120000;
  const mtfConfirmed = Boolean(mtfFresh &&
    state.mtfSignalResult.direction === analysis.direction);
  const timeframeSeconds = getIntervalMilliseconds() / 1000;
  const minimumScore = window.SUPER_ONE_SETTINGS?.get().minimumScore ?? 60;
  const eligibility = window.SUPER_ONE_PAPER_TRACKER.validateSignal({
    analysis,
    feedStatus: state.provider === "binance" && state.connected ? "LIVE" : "SNAPSHOT",
    feedAgeMs: state.lastMessageTime ? Date.now() - state.lastMessageTime : Infinity,
    candleCount: state.candles.filter(item => item.closed).length,
    mtfConfirmed,
    minimumScore,
    candle,
    expirySeconds: state.expirySeconds,
    timeframeSeconds
  });
  if (!eligibility.approved) return;

  const signal = window.SUPER_ONE_PAPER_TRACKER.createSignal({
    id: String(candle.time) + state.symbol + state.interval,
    symbol: state.symbol,
    timeframe: state.interval,
    direction: analysis.direction,
    score: analysis.score,
    candle,
    expirySeconds: state.expirySeconds,
    timeframeSeconds
  });
  if (!signal) return;

  state.lastSignalCandleTime = candle.time;
  state.pendingPaperSignal = signal;
  state.history.unshift(signal);
  state.history = state.history.slice(0, CONFIG.MAX_HISTORY_RECORDS);
  saveHistory();
  renderHistory();
  renderPerformance();
}

function activatePaperSignal(candle) {
  if (!state.pendingPaperSignal || !window.SUPER_ONE_PAPER_TRACKER) return;
  const updated = window.SUPER_ONE_PAPER_TRACKER.activateSignal(
    state.pendingPaperSignal,
    { ...candle, symbol: state.symbol, timeframe: state.interval }
  );
  if (updated === state.pendingPaperSignal) return;
  state.pendingPaperSignal = updated.status === "ACTIVE" ? updated : null;
  const record = state.history.find(item => item.id === updated.id);
  if (record) Object.assign(record, updated);
  saveHistory();
  renderHistory();
  renderPerformance();
}

function evaluatePaperSignal(candle) {
  const pending = state.pendingPaperSignal;
  if (!pending || !window.SUPER_ONE_PAPER_TRACKER) return;
  const evaluation = window.SUPER_ONE_PAPER_TRACKER.evaluateSignal(
    pending,
    { ...candle, symbol: state.symbol, timeframe: state.interval }
  );
  if (!evaluation.completed) return;
  state.pendingPaperSignal = null;
  const record = state.history.find(item => item.id === pending.id);
  if (record) Object.assign(record, evaluation.signal);
  saveHistory();
  renderHistory();
  renderPerformance();
}

function handleClosedCandle(candle) {
  evaluatePaperSignal(candle);
  const analysis = analyseCandles();
  recordSignal(analysis, candle);
}

function renderAlertHistory(rows){
  ["intelAlerts","alertsCentreList"].forEach(id=>{
    const target=$(id);if(!target)return;
    target.replaceChildren();
    if(!rows.length){const empty=document.createElement("p");empty.className="empty-state";empty.textContent="No qualifying signal alerts recorded.";target.appendChild(empty);return;}
    rows.slice(0,id==="alertsCentreList"?50:8).forEach(item=>{
      const row=document.createElement("div");row.className="scanner-result-row";
      row.style.display="grid";row.style.gridTemplateColumns="1fr .8fr 1fr";row.style.gap="8px";row.style.padding="11px 5px";row.style.borderBottom="1px solid #1d2b43";
      const symbol=document.createElement("strong");symbol.textContent=String(item.symbol||"UNKNOWN");
      const direction=document.createElement("span");direction.textContent=String(item.direction||"WAIT");direction.style.color=item.direction==="CALL"?"#00e6a0":"#ff496c";
      const detail=document.createElement("span");detail.textContent=String(item.timeframe||"--")+" · "+String(item.phase||"")+" · "+String(item.score??"--")+"/100";
      row.append(symbol,direction,detail);target.appendChild(row);
    });
  });
  setText("alertsCentreStatus",rows.length+" RECORDED");
}
function getHistoryFilters() {
  return {
    result: $("historyResultFilter")?.value || "ALL",
    expiry: $("historyExpiryFilter")?.value || "ALL",
    symbol: $("historySymbolFilter")?.value || ""
  };
}

function renderHistory() {
  const container = $("signalHistory");
  if (!container) return;
  const analytics = window.SUPER_ONE_PAPER_ANALYTICS;
  const filtered = analytics ? analytics.filter(state.history, getHistoryFilters()) : state.history;
  setText("historyCount", filtered.length + " / " + state.history.length + " RECORDS");
  container.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = state.history.length ? "No records match these filters." : "No paper signals recorded yet.";
    container.appendChild(empty);
    return;
  }
  filtered.slice(0, 50).forEach(item => {
    const row = document.createElement("article");
    row.className = "history-record";
    const top = document.createElement("div"); top.className = "history-record-top";
    const asset = document.createElement("strong"); asset.textContent = String(item.symbol || "UNKNOWN");
    const result = document.createElement("b"); result.textContent = String(item.result || "UNKNOWN");
    result.className = "history-result-" + String(item.result || "unknown").toLowerCase();
    top.append(asset, result);
    const meta = document.createElement("p"); meta.textContent =
      formatTime(Number(item.time || 0) * 1000) + " · " + String(item.direction || "--") +
      " · " + String(item.timeframe || "--") + " · " + (Number(item.expirySeconds || 0) / 60 || "--") + "m expiry";
    const prices = document.createElement("p"); prices.className = "history-record-prices";
    prices.textContent = "Entry " + (Number.isFinite(item.entryPrice) ? item.entryPrice : "waiting") +
      " → Exit " + (Number.isFinite(item.exitPrice) ? item.exitPrice : "--") +
      " · Score " + (Number.isFinite(Number(item.score)) ? Number(item.score) + "/100" : "--");
    row.append(top, meta, prices);
    if (item.cancelReason) {
      const reason = document.createElement("small"); reason.textContent = item.cancelReason; row.appendChild(reason);
    }
    container.appendChild(row);
  });
}

function renderPaperEquityChart(points) {
  const host = $("paperEquityChart");
  if (!host) return;
  host.replaceChildren();
  if (!points || !points.length) {
    const empty = document.createElement("p"); empty.className = "helper-text";
    empty.textContent = "Equity curve appears after settled paper results."; host.appendChild(empty); return;
  }
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 600 190");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Cumulative simulated paper units over settled results");
  const values = points.map(point => point.units);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const span = Math.max(1, max - min);
  const x = index => 18 + (points.length < 2 ? 282 : index * 564 / (points.length - 1));
  const y = value => 12 + (max - value) / span * 150;
  const zero = document.createElementNS(ns, "line");
  zero.setAttribute("x1","18"); zero.setAttribute("x2","582");
  zero.setAttribute("y1",String(y(0))); zero.setAttribute("y2",String(y(0)));
  zero.setAttribute("stroke","#52627a"); zero.setAttribute("stroke-dasharray","4 4");
  svg.appendChild(zero);
  const line = document.createElementNS(ns, "polyline");
  line.setAttribute("fill","none"); line.setAttribute("stroke","#19baff");
  line.setAttribute("stroke-width","3"); line.setAttribute("stroke-linejoin","round");
  line.setAttribute("stroke-linecap","round");
  line.setAttribute("points",points.map((point,index)=>x(index)+","+y(point.units)).join(" "));
  svg.appendChild(line);
  const last = points[points.length-1];
  const dot = document.createElementNS(ns,"circle");
  dot.setAttribute("cx",String(x(points.length-1))); dot.setAttribute("cy",String(y(last.units)));
  dot.setAttribute("r","4"); dot.setAttribute("fill","#00e6a0"); svg.appendChild(dot);
  host.appendChild(svg);
  const caption = document.createElement("p"); caption.className = "chart-caption";
  caption.textContent = "Latest cumulative result: " + (last.units > 0 ? "+" : "") + last.units +
    " simulated units · " + points.length + " settled trades";
  host.appendChild(caption);
}
function renderPaperBreakdownChart(hostId, rows, key) {
  const host = $(hostId); if (!host) return;
  host.replaceChildren();
  if (!rows || !rows.length) {
    const empty = document.createElement("p"); empty.className = "helper-text";
    empty.textContent = "Not enough records for this breakdown."; host.appendChild(empty); return;
  }
  rows.slice(0,8).forEach(item => {
    const row = document.createElement("div"); row.className = "analytics-bar-row";
    const label = document.createElement("span"); label.textContent = String(item[key]);
    const track = document.createElement("div"); track.className = "analytics-bar-track";
    const fill = document.createElement("div"); fill.className = "analytics-bar-fill";
    const rate = item.winRate === null ? 0 : item.winRate;
    fill.style.width = Math.max(0,Math.min(100,rate)) + "%"; track.appendChild(fill);
    const value = document.createElement("b");
    value.textContent = (item.winRate === null ? "--" : rate.toFixed(0)+"%") +
      " · " + (item.netUnits > 0 ? "+" : "") + item.netUnits + "u";
    row.append(label,track,value); host.appendChild(row);
  });
}
function exportFilteredHistory() {
  const analytics = window.SUPER_ONE_PAPER_ANALYTICS;
  const records = analytics ? analytics.filter(state.history,getHistoryFilters()) : state.history;
  if (!records.length) { showNotice("No matching paper records to export."); return; }
  const blob = new Blob(["\uFEFF",analytics.toCsv(records)],{type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "super-one-paper-history-" + new Date().toISOString().slice(0,10) + ".csv";
  document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  showNotice("Exported " + records.length + " filtered paper records as CSV.");
}
function renderPerformance() {
  const analytics = window.SUPER_ONE_PAPER_ANALYTICS;
  const summary = analytics ? analytics.summarize(state.history) : {
    total: state.history.length, wins: 0, losses: 0, draws: 0, pending: 0, cancelled: 0,
    winRate: null, netUnits: 0, maxDrawdownUnits: 0, byExpiry: [], bySymbol: [], byTimeframe: []
  };
  setText("totalSignals", summary.total);
  setText("totalWins", summary.wins);
  setText("totalLosses", summary.losses);
  setText("totalDraws", summary.draws);
  setText("totalPending", summary.pending);
  setText("totalCancelled", summary.cancelled);
  setText("winRate", summary.winRate === null ? "--%" : summary.winRate.toFixed(1) + "%");
  setText("paperNetUnits", (summary.netUnits > 0 ? "+" : "") + summary.netUnits);
  setText("paperDrawdown", summary.maxDrawdownUnits + " units");
  const expiryTarget = $("paperExpiryBreakdown");
  if (expiryTarget) {
    expiryTarget.replaceChildren();
    if (!summary.byExpiry.length) {
      const empty = document.createElement("p"); empty.className = "helper-text"; empty.textContent = "Expiry statistics appear after paper signals are recorded."; expiryTarget.appendChild(empty);
    } else summary.byExpiry.forEach(item => {
      const line = document.createElement("div"); line.className = "paper-breakdown-row";
      const label = document.createElement("span"); label.textContent = (Number(item.expirySeconds) / 60 || "Unknown") + "m expiry";
      const value = document.createElement("b"); value.textContent = item.total + " signals · " + (item.winRate === null ? "--" : item.winRate.toFixed(1) + "%") + " hit rate · " + (item.netUnits > 0 ? "+" : "") + item.netUnits + " units";
      line.append(label, value); expiryTarget.appendChild(line);
    });
  }
  renderPaperEquityChart(summary.equityCurve || []);
  renderPaperBreakdownChart("paperTimeframeChart",summary.byTimeframe,"timeframe");
  renderPaperBreakdownChart("paperAssetChart",summary.bySymbol,"symbol");
  setText("performanceNote",
    "Local paper records only. Hit rate excludes draws; net units = WIN +1 / LOSS -1 / DRAW 0. Drawdown is a historical unit-based peak-to-trough measure, not account P&L or broker payout.");
}

/* MULTI-PAIR SCANNER */

function renderScannerResults(result) {
  const container = $("scannerList");
  if (!container) return;

  container.innerHTML = "";

  if (!result.rows.length) {
    container.innerHTML = '<p class="empty-state">No supported pairs were returned.</p>';
    setText("scannerStatus", "NO RESULTS");
    return;
  }

  const rankedRows=window.SUPER_ONE_PAIR_RANKING?window.SUPER_ONE_PAIR_RANKING.rank(result.rows):result.rows;
  rankedRows.forEach((item) => {
    const row = document.createElement("div");
    row.className = "scanner-result-row";
    row.style.display = "grid";
    row.style.gridTemplateColumns = "1.1fr .9fr .8fr";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "11px 5px";
    row.style.borderBottom = "1px solid #1d2b43";
    row.style.fontSize = "11px";

    const symbol = document.createElement("strong");
    symbol.textContent = item.symbol;

    const direction = document.createElement("span");
    direction.textContent = item.direction === "UNAVAILABLE"
      ? "ERROR"
      : item.direction + (item.direction === "WAIT" ? "" : " BIAS");
    direction.style.color = item.direction === "CALL"
      ? "#00e6a0"
      : item.direction === "PUT"
        ? "#ff496c"
        : "#ffc857";

    const suitability = document.createElement("span");
    suitability.textContent = item.direction === "UNAVAILABLE"
      ? "--"
      : (Number.isFinite(item.rankScore) ? item.rankScore : item.suitability) + "/100";
    suitability.style.textAlign = "right";

    row.append(symbol, direction, suitability);
    container.appendChild(row);

    const detail = document.createElement("p");
    detail.className = "helper-text";
    detail.style.margin = "0 5px 8px";
    detail.textContent = item.direction === "UNAVAILABLE"
      ? item.reason
      : item.reason + " · " + (item.rankLabel||"") + " · ATR " + (item.atrPercent??"--") + "% · RSI " + (item.rsi ?? "--") +
        " · 24h quote volume " +
        Number(item.quoteVolume || 0).toLocaleString("en-US", {
          maximumFractionDigits: 0
        });
    container.appendChild(detail);
  });

  setText(
    "scannerStatus",
    result.available + "/" + result.scanned + " ANALYZED"
  );

  const timeframe = result.timeframe.toUpperCase();
  const scannedAt = new Date(result.scannedAt).toLocaleTimeString("en-IN", {
    hour12: false
  });

  setText(
    "scannerMeta",
    "Forex broker candle snapshot · " + timeframe +
    " · " + result.scanned + " pairs checked · " +
    result.failed + " unavailable · updated " + scannedAt +
    ". Not a Quotex/Pocket Option broker feed."
  );
}

async function runMarketScan() {
  if (state.provider !== "binance") {
    setText("scannerStatus", "SOURCE UNAVAILABLE");
    setText("scannerMeta", isBrokerProvider() ? "Broker scanner is disabled until terminal price verification and broker-native ranking are implemented." : "Forex-only scanner is waiting for a verified live broker feed. Crypto, stocks and commodities are disabled.");
    return;
  }
  const original = window.SUPER_ONE_SCANNER;
  if (!original) return;
  return original && (async () => {
    const button = $("scanNowButton");
    if (state.scannerBusy) return;
    state.scannerBusy = true;
    if (button) { button.disabled = true; button.textContent = "SCANNING..."; }
    setText("scannerStatus", "SCANNING");
    try {
      const result = await original.scan({supportedSymbols:state.supportedSymbols,timeframe:$("scannerTimeframe")?.value||"1m",limit:12});
      renderScannerResults(result);
    } catch(error) {
      setText("scannerStatus","SCAN ERROR");
      setText("scannerMeta",error.message||"Scanner unavailable.");
    } finally {
      state.scannerBusy=false;
      if(button){button.disabled=false;button.textContent="SCAN TOP SUPPORTED PAIRS";}
    }
  })();
}

function startScannerAutoRefresh() {
  if (state.scannerTimer) clearInterval(state.scannerTimer);
  state.scannerTimer = setInterval(() => {
    if (document.visibilityState === "visible") runMarketScan();
  }, 60000);
}

async function runSelectedPairMTF() {
  const button = $("runSelectedMtfButton");
  if (state.mtfSignalBusy) { state.mtfSignalQueued = true; return; }
  const requestedSymbol = state.symbol;
  if (state.provider !== "binance" || state.market !== "crypto" || !state.symbol) {
    state.mtfSignalResult = null;
    setText("selectedMtfStatus", "SOURCE UNAVAILABLE");
    setText("selectedMtfDetail", isBrokerProvider() ? "Broker MTF signal confirmation remains disabled until terminal price verification." : "Forex multi-timeframe confirmation remains WAIT until broker candles and live prices are verified against the DEMO terminal.");
    updateSignalAnalysis();
    return;
  }
  if (!window.SUPER_ONE_SCANNER?.analyseSymbolMultiTimeframe) {
    setText("selectedMtfStatus", "ENGINE UNAVAILABLE");
    return;
  }
  state.mtfSignalBusy = true;
  state.mtfSignalLastAttempt = Date.now();
  if (button) { button.disabled = true; button.textContent = "CHECKING 6 TIMEFRAMES..."; }
  setText("selectedMtfStatus", "CHECKING");
  setText("selectedMtfDetail", "Fetching completed candles for the selected instrument.");
  try {
    const result = await window.SUPER_ONE_SCANNER.analyseSymbolMultiTimeframe(state.symbol, ["1m","5m","15m","1h","4h","1d"]);
    if (result.symbol !== state.symbol) return;
    state.mtfSignalResult = { ...result, checkedAt: Date.now() };
    setText("selectedMtfDirection", result.direction);
    setText("selectedMtfAgreement", result.agreement + "% · " + result.alignedTimeframes.length + "/" + result.availableTimeframes);
    setText("selectedMtfStatus", result.direction === "WAIT" ? "NO CONSENSUS" : "CONFIRMED " + result.direction);
    setText("selectedMtfDetail", result.timeframes.map(x => x.timeframe.toUpperCase()+": "+x.direction).join(" · ") + ". Spot-candle consensus only; not broker confirmation.");
  } catch (error) {
    state.mtfSignalResult = null;
    setText("selectedMtfStatus", "MTF ERROR");
    setText("selectedMtfDetail", error.message || "Multi-timeframe data unavailable.");
  } finally {
    state.mtfSignalBusy = false;
    if (button) { button.disabled = false; button.textContent = "REFRESH SELECTED-PAIR MTF"; }
    if (state.mtfSignalQueued || requestedSymbol !== state.symbol) {
      state.mtfSignalQueued = false;
      runSelectedPairMTF();
    } else {
      updateSignalAnalysis();
    }
  }
}

/* MULTI-TIMEFRAME CONSENSUS */

function renderMultiTimeframeResults(result) {
  const container = $("mtfList");
  if (!container) return;

  container.innerHTML = "";

  result.rows.forEach(item => {
    const row = document.createElement("div");
    row.style.display = "grid";
    row.style.gridTemplateColumns = "1.1fr .9fr .8fr";
    row.style.alignItems = "center";
    row.style.gap = "8px";
    row.style.padding = "11px 5px";
    row.style.borderBottom = "1px solid #1d2b43";
    row.style.fontSize = "11px";

    const symbol = document.createElement("strong");
    symbol.textContent = item.symbol;

    const direction = document.createElement("span");
    direction.textContent = item.direction;
    direction.style.color = item.direction === "CALL"
      ? "#00e6a0"
      : item.direction === "PUT"
        ? "#ff496c"
        : "#ffc857";

    const agreement = document.createElement("span");
    agreement.textContent = item.availableTimeframes
      ? item.agreement + "% (" + item.alignedTimeframes.length + "/" + item.availableTimeframes + ")"
      : "NO DATA";
    agreement.style.textAlign = "right";

    row.append(symbol, direction, agreement);
    container.appendChild(row);

    const details = document.createElement("p");
    details.className = "helper-text";
    details.style.margin = "0 5px 8px";
    details.textContent = item.timeframes
      .map(timeframe => timeframe.timeframe.toUpperCase() + ": " + timeframe.direction)
      .join(" · ");
    container.appendChild(details);
  });

  setText("mtfStatus", result.scanned + " PAIRS CHECKED");
  setText(
    "mtfMeta",
    "Forex broker candle snapshot · " + result.timeframes.map(value => value.toUpperCase()).join(", ") +
    " · Updated " + new Date(result.scannedAt).toLocaleTimeString("en-IN", { hour12: false }) +
    ". Consensus requires at least four aligned timeframes; not a binary broker feed."
  );
}

async function runMultiTimeframeScan() {
  const button = $("mtfScanButton");
  if (state.provider !== "binance") {
    setText("mtfStatus", "SOURCE UNAVAILABLE");
    setText("mtfMeta", "Forex multi-timeframe scanner is waiting for verified broker candles. No crypto data is used.");
    return;
  }
  if (state.mtfBusy || !state.supportedSymbols.length || !window.SUPER_ONE_SCANNER) return;
  state.mtfBusy=true;
  if(button){button.disabled=true;button.textContent="ANALYSING TIMEFRAMES...";}
  setText("mtfStatus","ANALYSING");
  try {
    const result=await window.SUPER_ONE_SCANNER.scanMultiTimeframe({supportedSymbols:state.supportedSymbols,limit:6,timeframes:["1m","5m","15m","1h","4h","1d"]});
    renderMultiTimeframeResults(result);
  } catch(error) {
    setText("mtfStatus","ANALYSIS ERROR");setText("mtfMeta",error.message||"Multi-timeframe data unavailable.");
  } finally {
    state.mtfBusy=false;
    if(button){button.disabled=false;button.textContent="RUN MULTI-TIMEFRAME ANALYSIS";}
  }
}

/* HISTORICAL BACKTEST */

function renderBacktestResults(result) {
  setText("backtestTrades", result.totalSignals);
  setText("backtestWins", result.wins);
  setText("backtestLosses", result.losses);
  setText("backtestDraws", result.draws);
  setText(
    "backtestWinRate",
    result.winRate === null ? "--%" : result.winRate.toFixed(2) + "%"
  );
  setText(
    "backtestNote",
    result.candlesTested + " completed candles · " +
      (result.expirySeconds / 60) + "-minute expiry · " + result.note
  );
  setText("backtestStatus", "BACKTEST COMPLETE");

  const container = $("backtestRecentTrades");
  if (!container) return;
  container.innerHTML = "";

  if (!result.trades.length) {
    container.innerHTML = '<p class="empty-state">No CALL/PUT setups were found in the tested history.</p>';
    return;
  }

  result.trades.forEach(trade => {
    const row = document.createElement("div");
    row.style.display = "grid";
    row.style.gridTemplateColumns = "1.1fr .9fr .8fr";
    row.style.gap = "8px";
    row.style.padding = "10px 5px";
    row.style.borderBottom = "1px solid #1d2b43";
    row.style.fontSize = "11px";

    const time = document.createElement("span");
    time.textContent = formatTime(trade.entryTime * 1000);

    const direction = document.createElement("span");
    direction.textContent = trade.direction;
    direction.style.color = trade.direction === "CALL" ? "#00e6a0" : "#ff496c";

    const outcome = document.createElement("span");
    outcome.textContent = trade.result;
    outcome.style.textAlign = "right";
    outcome.style.color = trade.result === "WIN"
      ? "#00e6a0"
      : trade.result === "LOSS"
        ? "#ff496c"
        : "#ffc857";

    row.append(time, direction, outcome);
    container.appendChild(row);
  });
}

async function runHistoricalBacktest() {
  const button = $("runBacktestButton");
  const timeframe = $("backtestTimeframe")?.value || "1m";
  const expirySeconds = Number($("backtestExpiry")?.value || 60);
  const timeframeSeconds = Math.floor((INTERVALS[timeframe]?.milliseconds || 0) / 1000);
  if (state.backtestBusy) return;
  if (state.provider !== "binance" || state.market !== "crypto" || !state.symbol) {
    setText("backtestStatus", "SOURCE UNAVAILABLE");
    setText("backtestNote", "Forex backtesting is unavailable until verified broker DEMO historical candles are connected.");
    return;
  }
  if (!window.SUPER_ONE_BACKTEST || !window.SUPER_ONE_SCANNER) {
    setText("backtestStatus", "ENGINE ERROR");
    setText("backtestNote", "Backtest or analysis engine did not load.");
    return;
  }
  state.backtestBusy = true;
  if (button) { button.disabled = true; button.textContent = "TESTING HISTORICAL CANDLES..."; }
  setText("backtestStatus", "RUNNING");
  setText("backtestAsset", "Instrument: " + state.symbol + " · Timeframe: " +
    timeframe.toUpperCase() + " · Expiry: " + (expirySeconds / 60) + " MIN");
  try {
    const candles = await window.SUPER_ONE_PROVIDERS.Binance.getCandles(state.symbol, timeframe, 500);
    const duration = INTERVALS[timeframe].milliseconds;
    const normalized = candles.map(c => ({
      ...c,
      closeTime: c.timestamp + duration - 1,
      closed: c.timestamp + duration <= Date.now()
    }));
    const result = window.SUPER_ONE_BACKTEST.run(normalized, {
      expirySeconds,
      timeframeSeconds
    });
    renderBacktestResults(result);
  } catch (error) {
    setText("backtestStatus", "BACKTEST ERROR");
    setText("backtestNote", error.message || "Historical data unavailable.");
  } finally {
    state.backtestBusy = false;
    if (button) { button.disabled = false; button.textContent = "RUN HISTORICAL BACKTEST"; }
  }
}

async function runExpiryOptimization() {
  const button = $("runExpiryOptimizationButton");
  if (state.provider !== "binance" || state.market !== "crypto" || !state.symbol) {
    setText("expiryOptimizationStatus", "SOURCE UNAVAILABLE");
    setText("expiryOptimizationSummary", "Expiry research requires verified Forex DEMO historical candles.");
    return;
  }
  if (!window.SUPER_ONE_STRATEGY_LAB?.optimizeExpiries) {
    setText("expiryOptimizationStatus", "ENGINE UNAVAILABLE");
    return;
  }
  if (state.strategyBusy) return;
  state.strategyBusy = true;
  if (button) { button.disabled = true; button.textContent = "EVALUATING EXPIRY CANDIDATES..."; }
  setText("expiryOptimizationStatus", "RUNNING");
  setText("expiryOptimizationSummary", "Comparing compatible expiries on the earlier training segment and checking the selected combination on a later holdout.");
  try {
    const timeframeSeconds = INTERVALS[state.interval].milliseconds / 1000;
    const rows = await window.SUPER_ONE_PROVIDERS.Binance.getCandles(state.symbol, state.interval, 1000);
    const duration = INTERVALS[state.interval].milliseconds;
    const completed = rows.map(c => ({ ...c, closeTime: c.timestamp + duration - 1 }))
      .filter(c => c.closeTime < Date.now());
    const report = window.SUPER_ONE_STRATEGY_LAB.optimizeExpiries(completed, {
      timeframeSeconds, holdoutRatio: 0.3, minimumTrainingTrades: 20, minimumHoldoutTrades: 10
    });
    setText("expiryOptimizationStatus", report.status);
    const selected = report.selected;
    setText("expiryOptimizationSummary",
      selected
        ? state.symbol + " · " + state.interval.toUpperCase() + " · selected " +
          (selected.expirySeconds / 60) + "m · " + selected.strategy.toUpperCase() +
          " · training " + selected.training.trades + " trades / " +
          (selected.training.winRate === null ? "n/a" : selected.training.winRate.toFixed(1) + "%") +
          " · holdout " + selected.holdout.trades + " trades / " +
          (selected.holdout.winRate === null ? "n/a" : selected.holdout.winRate.toFixed(1) + "%") +
          ". " + report.note
        : state.symbol + " · " + state.interval.toUpperCase() + " · " + report.note);
    const host = $("expiryOptimizationResults");
    if (host) {
      host.replaceChildren();
      report.candidates.slice(0, 9).forEach((candidate, index) => {
        const row = document.createElement("div");
        row.className = "strategy-rank-row";
        const label = document.createElement("span");
        label.textContent = "#" + (index + 1) + " · " + (candidate.expirySeconds / 60) +
          "m · " + candidate.strategy.toUpperCase() + " · " + candidate.training.trades + " train";
        const metric = document.createElement("b");
        metric.textContent = (candidate.training.netUnits > 0 ? "+" : "") +
          candidate.training.netUnits + " units · " +
          (candidate.training.winRate === null ? "n/a" : candidate.training.winRate.toFixed(1) + "%");
        row.append(label, metric);
        host.appendChild(row);
      });
      if (!report.candidates.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = report.note;
        host.appendChild(empty);
      }
      if (selected) {
        const line = document.createElement("p");
        line.className = "helper-text";
        line.textContent = "Selected holdout result: " + selected.holdout.wins + " wins · " +
          selected.holdout.losses + " losses · " + selected.holdout.draws + " draws · " +
          (selected.holdout.netUnits > 0 ? "+" : "") + selected.holdout.netUnits + " net units.";
        host.appendChild(line);
      }
    }
  } catch (error) {
    setText("expiryOptimizationStatus", "OPTIMIZATION ERROR");
    setText("expiryOptimizationSummary", error.message || "Expiry optimization could not be completed.");
  } finally {
    state.strategyBusy = false;
    if (button) { button.disabled = false; button.textContent = "OPTIMIZE EXPIRY · OUT-OF-SAMPLE CHECK"; }
  }
}

async function runWalkForwardCalibration() {
  const button = $("runCalibrationButton");
  const timeframe = state.interval;
  const expirySeconds = Number($("strategyExpiry")?.value || 60);
  const timeframeSeconds = Math.floor((INTERVALS[timeframe]?.milliseconds || 0) / 1000);
  const status = $("calibrationStatus");
  if (state.provider !== "binance" || state.market !== "crypto" || !state.symbol) {
    setText("calibrationStatus", "SOURCE UNAVAILABLE");
    setText("calibrationSummary", "Calibration requires verified Forex DEMO historical candles.");
    return;
  }
  if (!window.SUPER_ONE_BACKTEST || !window.SUPER_ONE_CALIBRATION) {
    setText("calibrationStatus", "ENGINE UNAVAILABLE");
    return;
  }
  if (!Number.isFinite(timeframeSeconds) || timeframeSeconds <= 0 || expirySeconds % timeframeSeconds !== 0) {
    setText("calibrationStatus", "INCOMPATIBLE EXPIRY");
    setText("calibrationSummary", "Choose an expiry evenly divisible by the selected chart timeframe.");
    return;
  }
  if (state.strategyBusy) return;
  state.strategyBusy = true;
  if (button) { button.disabled = true; button.textContent = "EVALUATING HOLDOUT..."; }
  if (status) status.textContent = "RUNNING";
  setText("calibrationSummary", "Fetching historical candles and evaluating a chronological holdout. No live signal settings are changed.");
  try {
    const rows = await window.SUPER_ONE_PROVIDERS.Binance.getCandles(state.symbol, timeframe, 1000);
    const duration = INTERVALS[timeframe].milliseconds;
    const completed = rows.map(c => ({ ...c, closeTime: c.timestamp + duration - 1 }))
      .filter(c => c.closeTime < Date.now());
    const backtest = window.SUPER_ONE_BACKTEST.run(completed, {
      expirySeconds, timeframeSeconds, includeAllTrades: true
    });
    const report = window.SUPER_ONE_CALIBRATION.evaluate(backtest.trades, {
      holdoutRatio: 0.3, minimumBucketSamples: 20
    });
    setText("calibrationStatus", report.status);
    setText("calibrationSummary",
      state.symbol + " · " + timeframe.toUpperCase() + " · " + (expirySeconds / 60) +
      "m expiry · " + report.trainingSamples + " training outcomes · " +
      report.holdoutSamples + " held-out outcomes · " +
      (report.holdoutHitRate === null ? "No holdout hit rate" : report.holdoutHitRate.toFixed(2) + "% holdout hit rate") +
      " · " + report.drawsExcluded + " draws excluded. " + report.note);
    const host = $("calibrationBuckets");
    if (host) {
      host.replaceChildren();
      report.buckets.forEach(bucket => {
        const row = document.createElement("div");
        row.className = "strategy-rank-row";
        const label = document.createElement("span");
        label.textContent = bucket.label + " score · " + bucket.holdoutSamples +
          " holdout / " + bucket.trainingSamples + " train";
        const value = document.createElement("b");
        value.textContent = bucket.qualified
          ? bucket.observedHitRate.toFixed(1) + "% (" +
            bucket.confidenceInterval95.lower.toFixed(1) + "–" +
            bucket.confidenceInterval95.upper.toFixed(1) + "%)"
          : "INSUFFICIENT SAMPLE";
        row.append(label, value);
        host.appendChild(row);
      });
    }
  } catch (error) {
    setText("calibrationStatus", "CALIBRATION ERROR");
    setText("calibrationSummary", error.message || "Historical calibration could not be completed.");
  } finally {
    state.strategyBusy = false;
    if (button) { button.disabled = false; button.textContent = "RUN OUT-OF-SAMPLE CALIBRATION"; }
  }
}

async function runStrategyComparison(){
 const button=$("runStrategyButton");
 if(state.provider!=="binance"||state.market!=="crypto"||!state.symbol){
  setText("strategyStatus","SOURCE UNAVAILABLE");
  setText("strategyNote","Strategy Lab requires verified Forex DEMO candles; the current broker feed is not verified.");return;
 }
 if(!window.SUPER_ONE_STRATEGY_LAB){setText("strategyStatus","ENGINE ERROR");return;}
 if(state.strategyBusy)return;
 state.strategyBusy=true;
 if(button){button.disabled=true;button.textContent="COMPARING...";}
 setText("strategyStatus","RUNNING");
 setText("strategyInstrument",state.symbol+" · "+state.interval.toUpperCase()+" · "+(Number($("strategyExpiry")?.value||60)/60)+" MIN EXPIRY");
 setText("strategySource","Forex DEMO historical candles · NOT VERIFIED");
 try{
  const expirySelect=$("strategyExpiry");
  const expirySeconds=Number(expirySelect?.value||60);
  const timeframeSeconds=INTERVALS[state.interval].milliseconds/1000;
  const rows=await window.SUPER_ONE_PROVIDERS.Binance.getCandles(state.symbol,state.interval,500);
  const duration=INTERVALS[state.interval].milliseconds;
  const completed=rows.map(c=>({...c,closeTime:c.timestamp+duration-1})).filter(c=>c.closeTime<Date.now());
  const result=window.SUPER_ONE_STRATEGY_LAB.compare(completed,{expirySeconds,timeframeSeconds});
  const container=$("strategyResults");if(container){
   container.replaceChildren();
   const rankPanel=document.createElement("div");rankPanel.className="strategy-ranking";
   const rankTitle=document.createElement("strong");rankTitle.textContent="STRATEGY RANKING · NET SIMULATED UNITS";
   rankPanel.appendChild(rankTitle);
   result.ranking.forEach(item=>{
    const line=document.createElement("div");line.className="strategy-rank-row";
    const name=document.createElement("span");name.textContent="#"+item.rank+" "+({trend:"TREND CONTINUATION",momentum:"MOMENTUM CONFIRMATION",breakout:"VOLUME BREAKOUT"})[item.name];
    const net=document.createElement("b");net.textContent=(item.netUnits>0?"+":"")+item.netUnits+" units";
    line.append(name,net);rankPanel.appendChild(line);
   });
   container.appendChild(rankPanel);
   result.strategies.forEach(item=>{
    const row=document.createElement("section");row.className="strategy-result";
    const title=document.createElement("strong");title.textContent="#"+item.rank+" · "+({trend:"TREND CONTINUATION",momentum:"MOMENTUM CONFIRMATION",breakout:"VOLUME BREAKOUT"})[item.name];
    const stats=document.createElement("span");stats.textContent=item.trades+" trades · "+item.wins+" wins · "+item.losses+" losses · "+item.draws+" draws";
    const rate=document.createElement("b");rate.textContent=item.winRate===null?"No decided trades":item.winRate.toFixed(1)+"% directional hit rate";
    const risk=document.createElement("span");risk.className="strategy-risk";risk.textContent="Net simulated result: "+(item.netUnits>0?"+":"")+item.netUnits+" units · Max drawdown: "+item.maxDrawdownUnits+" units";
    row.append(title,stats,rate,risk);
    const details=document.createElement("details");details.className="strategy-trade-details";
    const summary=document.createElement("summary");summary.textContent="TRADE-BY-TRADE DETAILS · "+item.trades+" total · latest "+item.results.length;
    details.appendChild(summary);
    if(item.results.length){
     const list=document.createElement("div");list.className="strategy-trade-list";
     item.results.forEach(trade=>{
      const line=document.createElement("div");line.className="strategy-trade-row";
      const when=document.createElement("span");when.textContent=new Date(trade.entryTime * 1000).toLocaleString();
      const side=document.createElement("span");side.textContent=trade.direction+" · "+(trade.expirySeconds/60)+"m";
      const outcome=document.createElement("b");outcome.textContent=trade.result;
      outcome.className="trade-"+trade.result.toLowerCase();
      const prices=document.createElement("small");prices.textContent="Entry "+trade.entryPrice+" → Exit "+trade.exitPrice;
      line.append(when,side,outcome,prices);list.appendChild(line);
     });
     details.appendChild(list);
    }else{
     const empty=document.createElement("p");empty.className="helper-text";empty.textContent="No qualifying signals in this sample.";details.appendChild(empty);
    }
    row.appendChild(details);container.appendChild(row);
   });
  }
  setText("strategyStatus","COMPARISON COMPLETE");
  setText("strategyNote",result.candlesTested+" completed candles · "+result.note);
 }catch(error){setText("strategyStatus","COMPARISON ERROR");setText("strategyNote",error.message||"Historical strategy comparison failed.");}
 finally{state.strategyBusy=false;if(button){button.disabled=false;button.textContent="COMPARE STRATEGIES";}}
}

/* INSTRUMENT AND TIMEFRAME */

async function changeInstrument(symbol) {
  if (!symbol || !state.supportedSymbols.includes(symbol)) {
    showNotice("Select an instrument from the verified provider catalogue.");
    return;
  }
  cancelPendingPaperSignal("Instrument or chart timeframe changed before paper expiry.");
  state.symbol = symbol;
  state.mtfSignalResult = null;
  setText("selectedMtfDirection", "WAIT");
  setText("selectedMtfAgreement", "--");
  setText("selectedMtfStatus", "PENDING");
  setText("selectedMtfDetail", "Waiting for selected-pair timeframe confirmation.");
  setText("backtestAsset", "Selected instrument: " + symbol);
  state.candles = [];
  state.lastSignalCandleTime = null;
  state.lastMessageTime = null;
  stopSocket();
  stopBrokerPolling();
  if (state.snapshotTimer) { clearInterval(state.snapshotTimer); state.snapshotTimer = null; }
  setText("chartAsset", symbol + " · " + state.interval);
  setText("currentPrice", "--");
  setText("signalDirection", "WAIT");
  setText("signalProbability", "--/100");
  setText("callProbability", "50%");
  setText("putProbability", "50%");
  setText("entryWindow", "WAIT");
  setText("candleOpen", "--"); setText("candleHigh", "--"); setText("candleLow", "--"); setText("candleClose", "--");
  setConnection(false, "LOADING DATA");
  await loadCandles();
  if (isBrokerProvider()) {
    setText("selectedMtfStatus", "BROKER DATA · UNVERIFIED");
    setText("selectedMtfDetail", state.candles.length
      ? "Broker candles are displayed for research. Signals remain WAIT until terminal price comparison is completed."
      : "Waiting for the broker stream to build enough candles. The feed will be checked again automatically.");
    setConnection(false, "BROKER DATA NOT VERIFIED");
    startBrokerPolling(symbol);
    return;
  }
  if (!state.candles.length || state.market !== "crypto") return;
  if (state.provider === "binance") {
    connectSocket();
    runSelectedPairMTF();
  } else {
    setText("selectedMtfStatus", "SOURCE UNAVAILABLE");
    setText("selectedMtfDetail", "Forex MTF signal gating is disabled until verified broker candles are available.");
    setConnection(false, "FOREX DEMO DATA NOT VERIFIED");
    state.snapshotTimer = setInterval(async () => {
      if (state.provider !== "coinbase" || state.symbol !== symbol) return;
      await loadCandles();
      setConnection(false, "FOREX DEMO DATA NOT VERIFIED");
    }, 30000);
  }
}

async function changeTimeframe(interval) {
  if (!INTERVALS[interval]) return;
  if (state.provider === "coinbase" && !["1m","5m","15m","1h","4h","1d"].includes(interval)) {
    showNotice("Selected Forex broker does not provide " + interval + " candles. Choose 1m, 5m, 15m, 1h, 4h or 1d.");
    return;
  }
  state.interval = interval;
  document.querySelectorAll(".timeframe").forEach(button => {
    button.classList.toggle("active", button.dataset.timeframe === interval);
  });
  setText("signalExpiry", state.expirySeconds / 60 + " MIN");
  await changeInstrument(state.symbol);
}

/* CLOCK AND DATA FRESHNESS */

function startClock() {
  if (state.clockTimer) clearInterval(state.clockTimer);

  state.clockTimer = setInterval(() => {
    setText(
      "marketClock",
      new Date().toLocaleTimeString("en-IN", { hour12: false })
    );

    updateSignalAnalysis();
    if (state.provider === "binance" && state.connected && !state.mtfSignalBusy &&
        Date.now() - state.mtfSignalLastAttempt > 120000) {
      runSelectedPairMTF();
    }
  }, 1000);
}

function startStaleCheck() {
  if (state.staleTimer) clearInterval(state.staleTimer);

  state.staleTimer = setInterval(() => {
    const now = Date.now();
    if (state.provider === "binance" && state.feedStatus === "CONNECTING" &&
        state.streamConnectedAt && now - state.streamConnectedAt > CONFIG.STALE_AFTER_MS) {
      recoverStaleSocket("WebSocket connected but no first candle update arrived within the freshness window.");
      return;
    }

    if (state.provider === "binance" && state.lastStreamMessageTime) {
      const age = now - state.lastStreamMessageTime;
      renderProviderHealth();
      if (age > CONFIG.STALE_AFTER_MS && state.feedStatus === "LIVE") {
        recoverStaleSocket("Live candle updates stopped; the stream is being restarted.");
      }
      return;
    }

    renderProviderHealth();
  }, 3000);
}

/* READ-ONLY BROKER CATALOGUE */
async function loadBrokerCatalogue() {
  const broker = $("brokerProviderSelect")?.value || "quotex";
  const book = $("brokerBookSelect")?.value || "regular";
  const list = $("brokerInstrumentList");
  const client = window.SUPER_ONE_BROKER_FEED;
  setText("brokerFeedStatus", "CHECKING");
  setText("brokerFeedMessage", "Requesting provider-returned catalogue. Broker status remains NOT VERIFIED.");
  if (list) list.replaceChildren();
  if (!client) { setText("brokerFeedStatus", "CLIENT UNAVAILABLE"); return; }
  const button = $("loadBrokerCatalogueButton");
  if (button) { button.disabled = true; button.textContent = "LOADING CATALOGUE..."; }
  try {
    const result = await client.catalogue(broker, book);
    const instruments = Array.isArray(result.instruments) ? result.instruments.filter(item => item && item.active === true && item.book === book && isForexInstrument(item)) : [];
    setText("brokerFeedStatus", "NOT VERIFIED");
    setText("brokerInstrumentCount", String(instruments.length));
    setText("brokerFeedMessage", result.message || "Provider catalogue received; terminal comparison is still required.");
    if (!list) return;
    if (!instruments.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No provider-returned " + book.toUpperCase() + " instruments. No symbols have been fabricated.";
      list.appendChild(empty);
      return;
    }
    const instrumentSelect = $("brokerInstrumentSelect");
    if (instrumentSelect) instrumentSelect.replaceChildren();
    instruments.forEach(item => {
      const symbol = String(item.symbol || "");
      if (!symbol || symbol.length > 64) return;
      if (instrumentSelect) {
        const option = document.createElement("option");
        option.value = symbol;
        option.textContent = symbol;
        instrumentSelect.appendChild(option);
      }
      const row = document.createElement("div");
      row.className = "settings-row";
      const name = document.createElement("strong");
      name.textContent = symbol;
      const meta = document.createElement("span");
      meta.textContent = "PROVIDER RETURNED · NOT VERIFIED";
      row.append(name, meta);
      list.appendChild(row);
    });
  } catch (error) {
    setText("brokerFeedStatus", error.status === 401 ? "AUTH REQUIRED" : error.status === 503 ? "NOT CONFIGURED" : "UNAVAILABLE");
    setText("brokerFeedMessage", error.message || "Broker catalogue unavailable.");
    setText("brokerInstrumentCount", "0");
    if (list) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = error.message || "Broker catalogue unavailable.";
      list.appendChild(empty);
    }
  } finally {
    if (button) { button.disabled = false; button.textContent = "LOAD PROVIDER CATALOGUE"; }
  }
}

async function loadBrokerCandlePreview() {
  const broker = $("brokerProviderSelect")?.value || "quotex";
  const book = $("brokerBookSelect")?.value || "regular";
  const symbol = $("brokerInstrumentSelect")?.value || "";
  const timeframe = $("brokerTimeframeSelect")?.value || "1m";
  if (!symbol) { setText("brokerCandlePreview", "Choose a provider-returned instrument first."); return; }
  const button = $("loadBrokerCandlesButton");
  if (button) { button.disabled = true; button.textContent = "FETCHING..."; }
  setText("brokerCandlePreview", "Requesting broker-native candles. These remain unverified and are excluded from signals.");
  try {
    const result = await window.SUPER_ONE_BROKER_FEED.candles(broker, book, symbol, timeframe, 30);
    const candles = window.SUPER_ONE_BROKER_MARKET?.normalize(result, { broker, book, symbol, timeframe });
    setText("brokerFeedStatus", "NOT VERIFIED");
    if (!Array.isArray(candles) || !candles.length) { setText("brokerCandlePreview", result.message || "No validated broker candles returned."); return; }
    const latest = candles[candles.length - 1];
    const time = new Date(latest.timestamp).toLocaleString("en-IN");
    setText("brokerCandlePreview", candles.length + " validated provider candles · " + symbol + " · " + timeframe.toUpperCase() + " · latest O " + latest.open + " / H " + latest.high + " / L " + latest.low + " / C " + latest.close + " · " + time + " · STATUS NOT VERIFIED. This preview is not connected to the signal engine.");
  } catch (error) {
    setText("brokerFeedStatus", error.status === 401 ? "AUTH REQUIRED" : error.status === 503 ? "NOT CONFIGURED" : "UNAVAILABLE");
    setText("brokerCandlePreview", error.message || "Broker candles unavailable.");
  } finally {
    if (button) { button.disabled = false; button.textContent = "FETCH BROKER CANDLES (PREVIEW)"; }
  }
}

/* USER INTERACTIONS */

function loadTelegramWorkerSetting() {
  const input = $("telegramWorkerUrl");
  if (!input) return;
  let saved = "";
  try { saved = localStorage.getItem("super_one_worker_url") || ""; } catch {}
  if (!saved) saved = document.querySelector('meta[name="super-one-worker-url"]')?.content?.trim() || "";
  if (!saved && window.location?.hostname?.endsWith(".workers.dev")) saved = window.location.origin;
  if (saved) input.value = saved;
  setText("telegramSettingsStatus", saved ? "URL SAVED" : "NOT CONFIGURED");
}

function saveTelegramWorkerSetting() {
  const input = $("telegramWorkerUrl");
  const value = input?.value?.trim() || "";
  if (!value) {
    try { localStorage.removeItem("super_one_worker_url"); } catch {}
    setText("telegramSettingsStatus", "NOT CONFIGURED");
    setText("telegramDeliveryStatus", "NOT CONFIGURED");
    return;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
        parsed.search || parsed.hash || parsed.pathname !== "/") {
      throw new Error("Enter only the HTTPS Worker base URL, without a path or credentials.");
    }
    localStorage.setItem("super_one_worker_url", parsed.origin);
    input.value = parsed.origin;
    setText("telegramSettingsStatus", "URL SAVED");
    setText("telegramDeliveryStatus", "READY TO AUTHENTICATE");
  } catch (error) {
    setText("telegramSettingsStatus", "INVALID URL");
    showNotice(error.message || "Enter a valid HTTPS Worker URL.");
  }
}

function setupEventListeners() {
  const brokerLoadButton=$("loadBrokerCatalogueButton");
  $("loadBrokerCandlesButton")?.addEventListener("click", loadBrokerCandlePreview);
  brokerLoadButton?.addEventListener("click", loadBrokerCatalogue);
  $("brokerProviderSelect")?.addEventListener("change", () => {
    if(isBrokerProvider($("brokerProviderSelect").value)){
      state.provider=$("brokerProviderSelect").value;
      if(providerSelector)providerSelector.value=state.provider;
      state.market="binary";
      if(marketSelector)marketSelector.value="binary";
      loadMarketCatalogue();
    }
    setText("brokerFeedStatus", "NOT VERIFIED");
    setText("brokerInstrumentCount", "0");
    setText("brokerFeedMessage", "Load the selected broker's own provider catalogue. Regular and OTC are queried separately.");
    $("brokerInstrumentList")?.replaceChildren();
    $("brokerInstrumentSelect")?.replaceChildren();
    setText("brokerCandlePreview", "Load a provider catalogue before requesting candles.");
  });
  $("brokerBookSelect")?.addEventListener("change", () => {
    if(isBrokerProvider())loadMarketCatalogue();
    setText("brokerFeedStatus", "NOT VERIFIED");
    setText("brokerInstrumentCount", "0");
    setText("brokerFeedMessage", "Load the selected broker's own provider catalogue. No cross-market symbols are reused.");
    $("brokerInstrumentList")?.replaceChildren();
  });
  const providerSelector=$("providerSelect");
  const marketSelector=$("marketType");
  const assetSelector=$("assetSelect");
  if(providerSelector) providerSelector.addEventListener("change",()=>{
    state.provider=["quotex","pocket_option"].includes(providerSelector.value)?providerSelector.value:"quotex";
    const brokerMode=isBrokerProvider();
    state.market=brokerMode?"binary":"crypto";
    if(marketSelector)marketSelector.value=state.market;
    if(brokerMode&&$("brokerProviderSelect"))$("brokerProviderSelect").value=state.provider;
    stopSocket();
    stopBrokerPolling();
    state.requestNumber++;
    state.candles=[];
    state.lastMessageTime=null;
    state.lastStreamMessageTime=null;
    state.streamConnectedAt=null;
    setConnection(false,"LOADING PROVIDER");
    if(state.market==="crypto"||state.market==="binary") loadMarketCatalogue();
  });
  if(marketSelector) marketSelector.addEventListener("change",handleMarketChange);
  if(assetSelector) assetSelector.addEventListener("change",()=>changeInstrument(assetSelector.value));
  document.querySelectorAll(".timeframe").forEach(button=>button.addEventListener("click",()=>changeTimeframe(button.dataset.timeframe)));
  const scanButton=$("scanNowButton");if(scanButton)scanButton.addEventListener("click",runMarketScan);
  const mtfButton=$("mtfScanButton");if(mtfButton)mtfButton.addEventListener("click",runMultiTimeframeScan);
  const selectedMtfButton=$("runSelectedMtfButton");if(selectedMtfButton)selectedMtfButton.addEventListener("click",runSelectedPairMTF);
  const backtestButton=$("runBacktestButton");if(backtestButton)backtestButton.addEventListener("click",runHistoricalBacktest);
  const strategyButton=$("runStrategyButton");if(strategyButton)strategyButton.addEventListener("click",runStrategyComparison);
  const calibrationButton=$("runCalibrationButton");if(calibrationButton)calibrationButton.addEventListener("click",runWalkForwardCalibration);
  const expiryOptimizerButton=$("runExpiryOptimizationButton");if(expiryOptimizerButton)expiryOptimizerButton.addEventListener("click",runExpiryOptimization);
  $("exportHistoryButton")?.addEventListener("click",exportFilteredHistory);
  ["historyResultFilter","historyExpiryFilter","historySymbolFilter"].forEach(id=>{
    const control=$(id); if(!control)return;
    control.addEventListener(id==="historySymbolFilter"?"input":"change",renderHistory);
  });
  const expirySelect=$("binaryExpirySelect");
  if(expirySelect){
    const savedExpiry=window.SUPER_ONE_SETTINGS?.get().expirySeconds||60;
    state.expirySeconds=savedExpiry;expirySelect.value=String(savedExpiry);
    expirySelect.addEventListener("change",()=>{
      const value=Number(expirySelect.value);
      if([60,120,180,300,600].includes(value)){
        state.expirySeconds=value;
        window.SUPER_ONE_SETTINGS?.save({expirySeconds:value});
        setText("signalExpiry",value/60+" MIN");
      }
    });
  }
  const prefs=window.SUPER_ONE_SETTINGS;
  if(prefs){const saved=prefs.get();
    if($("alertToggle"))$("alertToggle").checked=saved.notifications;
    if($("soundToggle"))$("soundToggle").checked=saved.sound;
    if($("minimumScoreSelect"))$("minimumScoreSelect").value=String(saved.minimumScore);
    if($("providerSelect"))$("providerSelect").value=saved.provider;
    state.provider=saved.provider;
    state.market=isBrokerProvider(saved.provider)?"binary":"crypto";
    if($("marketType"))$("marketType").value=state.market;
    if(isBrokerProvider(saved.provider)&&$("brokerProviderSelect"))$("brokerProviderSelect").value=saved.provider;
    if($("binaryExpirySelect"))$("binaryExpirySelect").value=String(saved.expirySeconds||60);
    state.expirySeconds=saved.expirySeconds||60;
    $("alertToggle")?.addEventListener("change",e=>prefs.save({notifications:e.target.checked}));
    $("soundToggle")?.addEventListener("change",e=>prefs.save({sound:e.target.checked}));
    $("minimumScoreSelect")?.addEventListener("change",e=>prefs.save({minimumScore:Number(e.target.value)}));
    $("providerSelect")?.addEventListener("change",e=>prefs.save({provider:e.target.value}));
  }
  $("enableNotificationsButton")?.addEventListener("click",async()=>{
    const result=await window.SUPER_ONE_ALERTS.requestPermission();
    setText("alertStatus",result.permission.toUpperCase());
    if(result.permission==="granted"){prefs?.save({notifications:true});if($("alertToggle"))$("alertToggle").checked=true;}
  });
  window.addEventListener("super-one:alert-history",e=>renderAlertHistory(e.detail));
  window.addEventListener("offline", () => {
    setConnection(false, "NETWORK OFFLINE");
    showNotice("Device is offline. Market data will retry when network access returns.");
  });
  window.addEventListener("online", () => {
    if (!isBrokerProvider()) return;
    showNotice("Network restored. Reconnecting to the selected DEMO broker feed...");
    if (!state.supportedSymbols.length) loadMarketCatalogue();
    else changeInstrument(state.symbol);
  });
  renderAlertHistory(window.SUPER_ONE_ALERTS?.history()||[]);
  loadTelegramWorkerSetting();
  $("saveTelegramWorkerUrlButton")?.addEventListener("click", saveTelegramWorkerSetting);
}

/* START */

function initializeTelegramMiniApp() {
  const webApp = window.Telegram?.WebApp;
  if (!webApp) return false;
  try {
    webApp.ready();
    webApp.expand();
    webApp.setHeaderColor?.("#070a12");
    webApp.setBackgroundColor?.("#070a12");
    webApp.setBottomBarColor?.("#070a12");
    document.documentElement.classList.add("telegram-mini-app");
    return true;
  } catch (error) {
    console.warn("Telegram Mini App initialization was limited:", error);
    return false;
  }
}

async function startApplication() {
  initializeTelegramMiniApp();
  initializeChart();
  setupEventListeners();
  loadSavedHistory();
  startClock();
  startStaleCheck();

  setText("alertStatus", "BOT NOT CONNECTED");
  showNotice("Connecting to the selected DEMO broker Forex catalogue...");

  await loadMarketCatalogue();
  await runMarketScan();
  startScannerAutoRefresh();
}

document.addEventListener("DOMContentLoaded", () => {
  startApplication().catch((error) => {
    console.error("Application startup error:", error);
    setConnection(false, "STARTUP ERROR");
    showNotice("Application could not start. Check the browser console.");
  });
});
