
"use strict";

/*
 * SUPER ONE X
 * Binary market research signals.
 * Initial verified feed: Binance public Spot crypto data.
 * No broker execution. No guaranteed accuracy or profit.
 */

const CONFIG = {
  REST_URL: "https://data-api.binance.vision",
  WS_URL: "wss://data-stream.binance.vision:443/ws/",
  DEFAULT_SYMBOL: "BTCUSDT",
  DEFAULT_INTERVAL: "1m",
  HISTORY_LIMIT: 200,
  STALE_AFTER_MS: 15000,
  RECONNECT_DELAY_MS: 4000,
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
  market: "crypto",
  symbol: CONFIG.DEFAULT_SYMBOL,
  interval: CONFIG.DEFAULT_INTERVAL,
  candles: [],
  chart: null,
  candleSeries: null,
  socket: null,
  reconnectTimer: null,
  clockTimer: null,
  staleTimer: null,
  history: [],
  pendingPaperSignal: null,
  lastSignalCandleTime: null,
  lastMessageTime: null,
  connected: false,
  supportedSymbols: [],
  loading: false,
  requestNumber: 0,
  scannerTimer: null,
  scannerRequestNumber: 0,
  scannerBusy: false,
  mtfBusy: false,
  backtestBusy: false
};

const $ = (id) => document.getElementById(id);

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = String(value);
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

function setConnection(connected, message) {
  state.connected = connected;

  setText("connectionStatus", message);
  setText("marketStatus", connected ? "LIVE" : "OFFLINE");

  const dot = $("connectionDot");

  if (dot) {
    dot.style.background = connected ? "#00e6a0" : "#ff496c";
    dot.style.boxShadow = connected
      ? "0 0 12px #00e6a0"
      : "0 0 12px #ff496c";
  }

  if (!connected) {
    setText("signalDirection", "WAIT");
    setText("signalDescription", "Live data is not confirmed");
    setText("signalProbability", "--%");
    setText("entryWindow", "WAIT");
    setText("signalReason", "Waiting for a fresh verified market connection.");

    const result = $("signalResult");
    if (result) {
      result.classList.remove("call", "put");
      result.classList.add("wait");
    }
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

/* VERIFIED MARKET CATALOGUE */

async function loadMarketCatalogue() {
  const selector = $("assetSelect");
  if (!selector) return;

  selector.innerHTML = '<option value="">Loading instruments...</option>';

  try {
    const result = await fetchJSON(
      CONFIG.REST_URL + "/api/v3/exchangeInfo?permissions=SPOT"
    );

    if (!Array.isArray(result.symbols)) {
      throw new Error("Invalid instrument catalogue.");
    }

    const available = result.symbols.filter((item) =>
      item.status === "TRADING" &&
      item.quoteAsset === "USDT" &&
      item.isSpotTradingAllowed !== false
    );

    const preferred = [
      "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT",
      "XRPUSDT", "DOGEUSDT", "ADAUSDT", "TRXUSDT",
      "LINKUSDT", "AVAXUSDT"
    ];

    available.sort((a, b) => {
      const ai = preferred.indexOf(a.symbol);
      const bi = preferred.indexOf(b.symbol);

      if (ai < 0 && bi < 0) return a.symbol.localeCompare(b.symbol);
      if (ai < 0) return 1;
      if (bi < 0) return -1;
      return ai - bi;
    });

    state.supportedSymbols = available.map((item) => item.symbol);

    selector.innerHTML = "";

    available.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.symbol;
      option.textContent = item.symbol;
      selector.appendChild(option);
    });

    state.symbol = state.supportedSymbols.includes(CONFIG.DEFAULT_SYMBOL)
      ? CONFIG.DEFAULT_SYMBOL
      : (state.supportedSymbols[0] || "");

    selector.value = state.symbol;

    setText("activePairs", state.supportedSymbols.length);

    showNotice(
      "Binance Spot instruments loaded. Only provider-supported USDT pairs are listed."
    );

    if (state.symbol) await changeInstrument(state.symbol);

  } catch (error) {
    console.error("Catalogue error:", error);

    selector.innerHTML =
      '<option value="">Market catalogue unavailable</option>';

    setConnection(false, "DATA UNAVAILABLE");
    showNotice("Unable to load verified instruments. Check connection.");
  }
}

/* MARKET CATEGORY */

function handleMarketChange() {
  const selector = $("marketType");
  if (!selector) return;

  state.market = selector.value;

  if (state.market !== "crypto") {
    stopSocket();

    state.candles = [];
    state.pendingPaperSignal = null;
    state.lastMessageTime = null;

    setConnection(false, "SOURCE UNAVAILABLE");
    setText("engineStatus", "STANDBY");
    setText("signalEngineStatus", "STANDBY");
    setText("chartAsset", "No supported instrument");
    setText("currentPrice", "--");

    showNotice(
      "No verified live feed is configured for this category. Forex, stocks and OTC remain unavailable."
    );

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
  if (!state.symbol || state.market !== "crypto") return;

  const requestId = ++state.requestNumber;
  state.loading = true;

  try {
    const url =
      CONFIG.REST_URL +
      "/api/v3/klines?symbol=" +
      encodeURIComponent(state.symbol) +
      "&interval=" +
      encodeURIComponent(state.interval) +
      "&limit=" +
      CONFIG.HISTORY_LIMIT;

    const rows = await fetchJSON(url);

    if (requestId !== state.requestNumber) return;

    if (!Array.isArray(rows) || !rows.length) {
      throw new Error("No candle data returned.");
    }

    state.candles = rows.map(normalizeKline);

    if (state.candleSeries) {
      state.candleSeries.setData(
        state.candles.map((candle) => ({
          time: candle.time,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close
        }))
      );

      state.chart.timeScale().fitContent();
    }

    hideChartPlaceholder();

    state.lastMessageTime = Date.now();

    updateLatestCandle();
    updateSignalAnalysis();

    setConnection(false, "HISTORICAL SNAPSHOT");
    setText("engineStatus", "ANALYZING");
    setText("signalEngineStatus", "RULE-BASED");

  } catch (error) {
    if (requestId !== state.requestNumber) return;

    console.error("Candle loading error:", error);

    setConnection(false, "DATA ERROR");
    showChartError("Market candles unavailable. No simulated data displayed.");
    showNotice(error.message);

  } finally {
    if (requestId === state.requestNumber) state.loading = false;
  }
}

/* LIVE WEBSOCKET */

function stopSocket() {
  if (state.reconnectTimer) {
    clearTimeout(state.reconnectTimer);
    state.reconnectTimer = null;
  }

  if (state.socket) {
    state.socket.onopen = null;
    state.socket.onmessage = null;
    state.socket.onerror = null;
    state.socket.onclose = null;
    state.socket.close();
    state.socket = null;
  }
}

function connectSocket() {
  stopSocket();

  if (!state.symbol || state.market !== "crypto") return;

  const stream =
    state.symbol.toLowerCase() + "@kline_" + state.interval;

  let socket;

  try {
    socket = new WebSocket(CONFIG.WS_URL + stream);
  } catch (error) {
    console.error("WebSocket creation failed:", error);
    setConnection(false, "STREAM ERROR");
    return;
  }

  state.socket = socket;

  socket.onopen = () => {
    if (state.socket !== socket) return;

    state.lastMessageTime = null;
    setConnection(false, "STREAM CONNECTED · WAITING FOR DATA");
  };

  socket.onmessage = (event) => {
    if (state.socket !== socket) return;

    try {
      const message = JSON.parse(event.data);
      if (!message.k) return;

      const k = message.k;

      const candle = {
        time: Math.floor(Number(k.t) / 1000),
        open: Number(k.o),
        high: Number(k.h),
        low: Number(k.l),
        close: Number(k.c),
        volume: Number(k.v),
        closeTime: Number(k.T),
        closed: Boolean(k.x)
      };

      state.lastMessageTime = Date.now();
      setConnection(true, "LIVE STREAM");
      receiveLiveCandle(candle);

    } catch (error) {
      console.error("WebSocket message error:", error);
    }
  };

  socket.onerror = () => {
    if (state.socket === socket) {
      setConnection(false, "STREAM ERROR");
    }
  };

  socket.onclose = () => {
    if (state.socket !== socket) return;

    setConnection(false, "RECONNECTING");

    state.reconnectTimer = setTimeout(() => {
      connectSocket();
    }, CONFIG.RECONNECT_DELAY_MS);
  };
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

  if (!candle) {
    return {
      remaining: null,
      elapsed: null,
      phase: "NO_DATA",
      entry: "WAIT"
    };
  }

  const duration = getIntervalMilliseconds();
  const candleStart = candle.time * 1000;
  const candleEnd = candleStart + duration;

  const now = Date.now();
  const remaining = Math.max(0, Math.ceil((candleEnd - now) / 1000));
  const elapsed = Math.max(0, Math.floor((now - candleStart) / 1000));

  let phase = "MONITORING";
  let entry = "WAIT";

  if (elapsed <= CONFIG.ENTRY_WINDOW_SECONDS && elapsed >= 0) {
    phase = "ENTRY_WINDOW";
    entry = "0-5 SEC";
  } else if (remaining <= CONFIG.FINAL_CHECK_SECONDS) {
    phase = "FINAL_CHECK";
    entry = "NEXT OPEN";
  } else if (remaining <= CONFIG.CHECKPOINT_SECONDS) {
    phase = "CHECKPOINT";
    entry = "PREPARE";
  }

  return { remaining, elapsed, phase, entry, candleEnd };
}

function updatePreCandleDisplay(analysis = analyseCandles()) {
  const timing = getTimingState();

  if (timing.remaining === null) return;

  setText("nextCandleTime", formatTime(timing.candleEnd));

  const minutes = Math.floor(timing.remaining / 60);
  const seconds = timing.remaining % 60;

  setText(
    "candleCountdown",
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds).padStart(2, "0")
  );

  if (timing.phase === "ENTRY_WINDOW") {
    setText("preCandleCheckpoint", "NEW CANDLE");
    setText("preCandleStatus", analysis.direction === "WAIT" ? "WAIT" : "ENTRY WINDOW");

    setText(
      "preCandleNote",
      analysis.direction === "WAIT"
        ? "New candle opened, but no directional setup is confirmed. Wait."
        : "New candle has opened. The first 5 seconds are the defined entry observation window. Confirm your own platform price before acting."
    );

  } else if (timing.phase === "FINAL_CHECK") {
    setText("preCandleCheckpoint", "FINAL CHECK");
    setText("preCandleStatus", "WAIT FOR OPEN");
    setText(
      "preCandleNote",
      "Final review: do not treat the closing candle as the next candle. Wait for the next candle to open."
    );

  } else if (timing.phase === "CHECKPOINT") {
    setText("preCandleCheckpoint", "≤ 35 SEC");
    setText("preCandleStatus", analysis.direction === "WAIT" ? "WAIT" : "PRE-CHECK");
    setText(
      "preCandleNote",
      analysis.direction === "WAIT"
        ? "35-second checkpoint reached. Conditions are not aligned; remain on WAIT."
        : "35-second checkpoint reached. A preliminary direction is available, but wait for the next candle opening before considering entry."
    );

  } else {
    setText("preCandleCheckpoint", timing.remaining + " SEC");
    setText("preCandleStatus", "MONITORING");
    setText(
      "preCandleNote",
      "Monitoring the live candle. The 35-second checkpoint has not started yet."
    );
  }

  setText(
    "entryWindow",
    timing.phase === "ENTRY_WINDOW" && analysis.direction !== "WAIT"
      ? "0-5 SEC"
      : timing.phase === "CHECKPOINT" && analysis.direction !== "WAIT"
        ? "NEXT OPEN"
        : timing.phase === "FINAL_CHECK"
          ? "WAIT OPEN"
          : "WAIT"
  );
}

/* SIGNAL DISPLAY */

function updateSignalAnalysis() {
  if (state.market !== "crypto") return;

  const analysis = analyseCandles();
  const timing = getTimingState();

  let displayDirection = analysis.direction;
  let description = "Rule-based directional setup detected";

  if (!state.connected) {
    displayDirection = "WAIT";
    description = "Waiting for live data";
  } else if (timing.phase === "MONITORING") {
    displayDirection = "WAIT";
    description = "Waiting for the 35-second checkpoint";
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
    displayDirection === "WAIT" ? "--%" : analysis.score + "%"
  );

  setText("callProbability", analysis.call + "%");
  setText("putProbability", analysis.put + "%");

  const callBar = $("callProbabilityBar");
  const putBar = $("putProbabilityBar");

  if (callBar) callBar.style.width = analysis.call + "%";
  if (putBar) putBar.style.width = analysis.put + "%";

  setText(
    "signalReason",
    displayDirection === "WAIT"
      ? (timing.phase === "MONITORING"
        ? "Waiting for the pre-candle checkpoint or a confirmed setup. " + analysis.reason
        : analysis.reason)
      : analysis.reason
  );

  setText("signalExpiry", INTERVALS[state.interval]?.label || "--");
  setText("engineStatus", state.candles.length >= 40 ? "ANALYZING" : "WARMING UP");
  setText("signalEngineStatus", "RULE-BASED");

  setText(
    "predictionNote",
    "CALL/PUT values are rule-model scores, not measured win probabilities. RSI: " +
    (analysis.rsi ?? "--") +
    ". Scores are based on completed candles."
  );

  updatePreCandleDisplay(analysis);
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

function recordSignal(analysis, candle) {
  if (
    analysis.direction === "WAIT" ||
    state.lastSignalCandleTime === candle.time
  ) {
    return;
  }

  state.lastSignalCandleTime = candle.time;

  state.pendingPaperSignal = {
    id: String(candle.time) + state.symbol,
    time: candle.time,
    symbol: state.symbol,
    direction: analysis.direction,
    entryPrice: candle.close,
    result: "PENDING"
  };

  state.history.unshift(state.pendingPaperSignal);
  state.history = state.history.slice(0, CONFIG.MAX_HISTORY_RECORDS);

  saveHistory();
  renderHistory();
  renderPerformance();
}

function evaluatePaperSignal(candle) {
  const pending = state.pendingPaperSignal;

  if (!pending || candle.time <= pending.time) return;

  let result = "DRAW";

  if (
    pending.direction === "CALL" &&
    candle.close > pending.entryPrice
  ) {
    result = "WIN";
  } else if (
    pending.direction === "PUT" &&
    candle.close < pending.entryPrice
  ) {
    result = "WIN";
  } else if (candle.close !== pending.entryPrice) {
    result = "LOSS";
  }

  const record = state.history.find((item) => item.id === pending.id);

  if (record) {
    record.result = result;
    record.exitPrice = candle.close;
  }

  state.pendingPaperSignal = null;

  saveHistory();
  renderHistory();
  renderPerformance();
}

function handleClosedCandle(candle) {
  evaluatePaperSignal(candle);
  const analysis = analyseCandles();
  recordSignal(analysis, candle);
}

function renderHistory() {
  const container = $("signalHistory");
  if (!container) return;

  setText("historyCount", state.history.length + " RECORDS");

  if (!state.history.length) {
    container.innerHTML =
      '<p class="empty-state">No completed signal records yet.</p>';
    return;
  }

  container.innerHTML = "";

  state.history.slice(0, 20).forEach((item) => {
    const row = document.createElement("div");

    row.style.display = "grid";
    row.style.gridTemplateColumns = "1fr 1.2fr .8fr .8fr";
    row.style.gap = "5px";
    row.style.padding = "12px 5px";
    row.style.borderBottom = "1px solid #1d2b43";
    row.style.fontSize = "10px";

    const values = [
      formatTime(item.time * 1000),
      item.symbol,
      item.direction,
      item.result
    ];

    values.forEach((value, index) => {
      const cell = document.createElement("span");
      cell.textContent = value;

      if (index === 2) {
        cell.style.color = item.direction === "CALL" ? "#00e6a0" : "#ff496c";
      }

      if (index === 3) {
        cell.style.color =
          item.result === "WIN" ? "#00e6a0" :
          item.result === "LOSS" ? "#ff496c" : "#ffc857";
      }

      row.appendChild(cell);
    });

    container.appendChild(row);
  });
}

function renderPerformance() {
  const evaluated = state.history.filter(
    (item) => item.result === "WIN" || item.result === "LOSS"
  );

  const wins = evaluated.filter((item) => item.result === "WIN").length;
  const losses = evaluated.filter((item) => item.result === "LOSS").length;

  const rate = evaluated.length ? (wins / evaluated.length) * 100 : null;

  setText("totalSignals", evaluated.length);
  setText("totalWins", wins);
  setText("totalLosses", losses);
  setText("winRate", rate === null ? "--%" : rate.toFixed(1) + "%");

  setText(
    "performanceNote",
    "Paper direction test based on subsequent Binance candle closes. It does not represent broker payout or binary-market execution."
  );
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

  result.rows.forEach((item) => {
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
      : item.suitability + "/100";
    suitability.style.textAlign = "right";

    row.append(symbol, direction, suitability);
    container.appendChild(row);

    const detail = document.createElement("p");
    detail.className = "helper-text";
    detail.style.margin = "0 5px 8px";
    detail.textContent = item.direction === "UNAVAILABLE"
      ? item.reason
      : item.reason + " RSI " + (item.rsi ?? "--") +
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
    "Binance Spot REST snapshot · " + timeframe +
    " · " + result.scanned + " pairs checked · " +
    result.failed + " unavailable · updated " + scannedAt +
    ". Not a Quotex/Pocket Option broker feed."
  );
}

async function runMarketScan() {
  const button = $("scanNowButton");
  const timeframeSelector = $("scannerTimeframe");

  if (state.scannerBusy) return;

  if (
    state.market !== "crypto" ||
    !Array.isArray(state.supportedSymbols) ||
    !state.supportedSymbols.length
  ) {
    setText("scannerStatus", "SOURCE UNAVAILABLE");
    setText(
      "scannerMeta",
      "Multi-pair scanning is available only for verified Binance Spot crypto instruments."
    );
    return;
  }

  if (!window.SUPER_ONE_SCANNER) {
    setText("scannerStatus", "ENGINE ERROR");
    setText("scannerMeta", "Scanner engine did not load. Check the application build.");
    return;
  }

  const requestId = ++state.scannerRequestNumber;
  state.scannerBusy = true;

  if (button) {
    button.disabled = true;
    button.textContent = "SCANNING...";
  }
  setText("scannerStatus", "SCANNING");
  setText("scannerMeta", "Checking high-volume supported pairs using completed candles...");

  try {
    const result = await window.SUPER_ONE_SCANNER.scan({
      supportedSymbols: state.supportedSymbols,
      timeframe: timeframeSelector?.value || "1m",
      limit: 12
    });

    if (requestId !== state.scannerRequestNumber) return;
    renderScannerResults(result);

  } catch (error) {
    if (requestId !== state.scannerRequestNumber) return;
    console.error("Multi-pair scanner error:", error);
    setText("scannerStatus", "SCAN ERROR");
    setText("scannerMeta", error.message || "Market scan failed. No substitute data was generated.");
    const container = $("scannerList");
    if (container) {
      container.innerHTML = '<p class="empty-state">Scanner data unavailable. Retry after the provider responds.</p>';
    }

  } finally {
    if (requestId === state.scannerRequestNumber) {
      state.scannerBusy = false;
      if (button) {
        button.disabled = false;
        button.textContent = "SCAN TOP SUPPORTED PAIRS";
      }
    }
  }
}

function startScannerAutoRefresh() {
  if (state.scannerTimer) clearInterval(state.scannerTimer);
  state.scannerTimer = setInterval(() => {
    if (document.visibilityState === "visible") runMarketScan();
  }, 60000);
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
    "Binance Spot snapshot · " + result.timeframes.map(value => value.toUpperCase()).join(", ") +
    " · Updated " + new Date(result.scannedAt).toLocaleTimeString("en-IN", { hour12: false }) +
    ". Consensus requires at least four aligned timeframes; not a binary broker feed."
  );
}

async function runMultiTimeframeScan() {
  const button = $("mtfScanButton");

  if (state.mtfBusy) return;

  if (
    state.market !== "crypto" ||
    !state.supportedSymbols.length ||
    !window.SUPER_ONE_SCANNER
  ) {
    setText("mtfStatus", "SOURCE UNAVAILABLE");
    setText("mtfMeta", "Verified Binance Spot instruments and scanner engine are required.");
    return;
  }

  state.mtfBusy = true;
  if (button) {
    button.disabled = true;
    button.textContent = "ANALYSING TIMEFRAMES...";
  }
  setText("mtfStatus", "ANALYSING");

  try {
    const result = await window.SUPER_ONE_SCANNER.scanMultiTimeframe({
      supportedSymbols: state.supportedSymbols,
      limit: 6,
      timeframes: ["1m", "5m", "15m", "1h", "4h", "1d"]
    });
    renderMultiTimeframeResults(result);

  } catch (error) {
    console.error("Multi-timeframe analysis error:", error);
    setText("mtfStatus", "ANALYSIS ERROR");
    setText("mtfMeta", error.message || "Multi-timeframe data unavailable.");
    const container = $("mtfList");
    if (container) {
      container.innerHTML = '<p class="empty-state">No multi-timeframe results. Retry when provider data is available.</p>';
    }

  } finally {
    state.mtfBusy = false;
    if (button) {
      button.disabled = false;
      button.textContent = "RUN MULTI-TIMEFRAME ANALYSIS";
    }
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
    result.candlesTested + " completed candles tested. " + result.note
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

  if (state.backtestBusy) return;

  if (state.market !== "crypto" || !state.symbol) {
    setText("backtestStatus", "SOURCE UNAVAILABLE");
    setText("backtestNote", "Select a verified Binance Spot crypto instrument first.");
    return;
  }

  if (!window.SUPER_ONE_BACKTEST || !window.SUPER_ONE_SCANNER) {
    setText("backtestStatus", "ENGINE ERROR");
    setText("backtestNote", "Backtest or signal analysis engine did not load.");
    return;
  }

  state.backtestBusy = true;
  if (button) {
    button.disabled = true;
    button.textContent = "TESTING HISTORICAL CANDLES...";
  }
  setText("backtestStatus", "RUNNING");
  setText("backtestAsset", "Instrument: " + state.symbol + " · Timeframe: " + timeframe.toUpperCase());

  try {
    const url = CONFIG.REST_URL +
      "/api/v3/klines?symbol=" + encodeURIComponent(state.symbol) +
      "&interval=" + encodeURIComponent(timeframe) +
      "&limit=500";
    const rows = await fetchJSON(url);

    if (!Array.isArray(rows)) {
      throw new Error("Invalid historical candle response.");
    }

    const candles = rows.map(normalizeKline);
    const result = window.SUPER_ONE_BACKTEST.run(candles);
    renderBacktestResults(result);

  } catch (error) {
    console.error("Historical backtest error:", error);
    setText("backtestStatus", "BACKTEST ERROR");
    setText("backtestNote", error.message || "Historical data unavailable.");
    const container = $("backtestRecentTrades");
    if (container) {
      container.innerHTML = '<p class="empty-state">Backtest could not complete. No results were fabricated.</p>';
    }

  } finally {
    state.backtestBusy = false;
    if (button) {
      button.disabled = false;
      button.textContent = "RUN HISTORICAL BACKTEST";
    }
  }
}

/* INSTRUMENT AND TIMEFRAME */

async function changeInstrument(symbol) {
  if (!symbol || !state.supportedSymbols.includes(symbol)) {
    showNotice("Select an instrument from the verified catalogue.");
    return;
  }

  state.symbol = symbol;
  setText("backtestAsset", "Selected instrument: " + symbol);
  state.candles = [];
  state.pendingPaperSignal = null;
  state.lastSignalCandleTime = null;
  state.lastMessageTime = null;

  stopSocket();

  setText("chartAsset", symbol + " · " + state.interval);
  setText("currentPrice", "--");
  setText("signalDirection", "WAIT");
  setText("signalProbability", "--%");
  setText("callProbability", "50%");
  setText("putProbability", "50%");
  setText("entryWindow", "WAIT");

  setText("candleOpen", "--");
  setText("candleHigh", "--");
  setText("candleLow", "--");
  setText("candleClose", "--");

  setConnection(false, "LOADING DATA");

  await loadCandles();

  if (state.candles.length && state.market === "crypto") {
    connectSocket();
  }
}

async function changeTimeframe(interval) {
  if (!INTERVALS[interval]) return;

  state.interval = interval;

  document.querySelectorAll(".timeframe").forEach((button) => {
    button.classList.toggle(
      "active",
      button.dataset.timeframe === interval
    );
  });

  setText("signalExpiry", INTERVALS[interval].label);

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
  }, 1000);
}

function startStaleCheck() {
  if (state.staleTimer) clearInterval(state.staleTimer);

  state.staleTimer = setInterval(() => {
    if (!state.lastMessageTime || !state.connected) return;

    const age = Date.now() - state.lastMessageTime;

    if (age > CONFIG.STALE_AFTER_MS) {
      setConnection(false, "DATA STALE");
      setText("signalReason", "Live market updates stopped. Waiting for fresh data.");
    }
  }, 3000);
}

/* USER INTERACTIONS */

function setupEventListeners() {
  const marketSelector = $("marketType");
  const assetSelector = $("assetSelect");

  if (marketSelector) {
    marketSelector.addEventListener("change", handleMarketChange);
  }

  if (assetSelector) {
    assetSelector.addEventListener("change", () => {
      changeInstrument(assetSelector.value);
    });
  }

  document.querySelectorAll(".timeframe").forEach((button) => {
    button.addEventListener("click", () => {
      changeTimeframe(button.dataset.timeframe);
    });
  });

  const scanButton = $("scanNowButton");
  if (scanButton) scanButton.addEventListener("click", runMarketScan);

  const mtfButton = $("mtfScanButton");
  if (mtfButton) mtfButton.addEventListener("click", runMultiTimeframeScan);

  const backtestButton = $("runBacktestButton");
  if (backtestButton) backtestButton.addEventListener("click", runHistoricalBacktest);
}

/* START */

async function startApplication() {
  initializeChart();
  setupEventListeners();
  loadSavedHistory();
  startClock();
  startStaleCheck();

  setText("alertStatus", "BOT NOT CONNECTED");
  showNotice("Connecting to Binance public market data...");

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
