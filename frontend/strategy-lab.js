"use strict";

/* SUPER ONE X — expiry-aware strategy comparison laboratory. */
(() => {
  const SUPPORTED_EXPIRIES = [60, 120, 180, 300, 600];
  const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

  function ema(values, period) {
    if (values.length < period) return null;
    let value = average(values.slice(0, period));
    const factor = 2 / (period + 1);
    for (let i = period; i < values.length; i++) value = values[i] * factor + value * (1 - factor);
    return value;
  }

  function rsi(values, period = 14) {
    if (values.length <= period) return 50;
    let gains = 0, losses = 0;
    for (let i = values.length - period; i < values.length; i++) {
      const change = values[i] - values[i - 1];
      if (change > 0) gains += change;
      else losses -= change;
    }
    if (losses === 0) return gains === 0 ? 50 : 100;
    return 100 - 100 / (1 + (gains / period) / (losses / period));
  }

  function directionFor(name, history) {
    const closes = history.map(c => c.close);
    const last = history.at(-1), previous = history.at(-2);
    const fast = ema(closes, 9), slow = ema(closes, 21), momentum = rsi(closes);
    if (name === "trend") {
      if (fast > slow && momentum >= 50 && momentum <= 72) return "CALL";
      if (fast < slow && momentum >= 28 && momentum < 50) return "PUT";
    }
    if (name === "momentum") {
      if (momentum >= 58 && last.close > previous.close) return "CALL";
      if (momentum <= 42 && last.close < previous.close) return "PUT";
    }
    if (name === "breakout" && history.length >= 22) {
      const prior = history.slice(-21, -1);
      const high = Math.max(...prior.map(c => c.high));
      const low = Math.min(...prior.map(c => c.low));
      const volumeAverage = average(prior.map(c => c.volume));
      if (last.close > high && last.volume > volumeAverage * 1.15) return "CALL";
      if (last.close < low && last.volume > volumeAverage * 1.15) return "PUT";
    }
    return "WAIT";
  }

  function summarize(trades) {
    const wins = trades.filter(t => t.result === "WIN").length;
    const losses = trades.filter(t => t.result === "LOSS").length;
    const draws = trades.filter(t => t.result === "DRAW").length;
    const decided = wins + losses;
    let equity = 0, peak = 0, maxDrawdown = 0;
    for (const trade of trades) {
      if (trade.result === "WIN") equity += 1;
      else if (trade.result === "LOSS") equity -= 1;
      peak = Math.max(peak, equity);
      maxDrawdown = Math.max(maxDrawdown, peak - equity);
    }
    return {
      trades: trades.length, wins, losses, draws,
      winRate: decided ? wins / decided * 100 : null,
      netUnits: wins - losses,
      maxDrawdownUnits: maxDrawdown,
      results: trades.slice(-12).reverse()
    };
  }

  function compare(input, options = {}) {
    if (!Array.isArray(input)) throw new TypeError("Strategy candles must be an array.");
    const expirySeconds = Number(options.expirySeconds ?? 60);
    const timeframeSeconds = Number(options.timeframeSeconds ?? 60);
    if (!SUPPORTED_EXPIRIES.includes(expirySeconds)) throw new RangeError("Unsupported binary expiry. Choose 1, 2, 3, 5 or 10 minutes.");
    if (!Number.isFinite(timeframeSeconds) || timeframeSeconds <= 0 || expirySeconds % timeframeSeconds !== 0) {
      throw new RangeError("Selected expiry must be evenly divisible by the chart timeframe.");
    }

    const candles = input.filter(c =>
      c && [c.time, c.open, c.high, c.low, c.close, c.volume, c.closeTime].every(Number.isFinite) &&
      c.open > 0 && c.high >= Math.max(c.open, c.close) && c.low <= Math.min(c.open, c.close) &&
      c.low > 0 && c.volume >= 0 && c.closeTime < Date.now()
    ).sort((a, b) => a.time - b.time);

    const names = ["trend", "momentum", "breakout"];
    const trades = Object.fromEntries(names.map(name => [name, []]));
    const expiryCandles = expirySeconds / timeframeSeconds;

    for (let i = 50; i + expiryCandles < candles.length; i++) {
      const entryIndex = i + 1, targetIndex = i + expiryCandles;
      const signal = candles[i], entry = candles[entryIndex], target = candles[targetIndex];
      if (Number.isFinite(options.fromSignalTime) && signal.time < options.fromSignalTime) continue;
      if (target.time - signal.time !== expirySeconds || entry.time - signal.time !== timeframeSeconds) continue;
      let contiguous = true;
      for (let j = entryIndex; j <= targetIndex; j++) {
        if (candles[j].time - candles[j - 1].time !== timeframeSeconds) { contiguous = false; break; }
      }
      if (!contiguous) continue;

      const history = candles.slice(0, i + 1);
      for (const name of names) {
        const direction = directionFor(name, history);
        if (direction === "WAIT") continue;
        const result = target.close === entry.open ? "DRAW" :
          direction === "CALL" ? (target.close > entry.open ? "WIN" : "LOSS") :
          (target.close < entry.open ? "WIN" : "LOSS");
        trades[name].push({
          strategy: name, direction, result,
          signalTime: signal.time, entryTime: entry.time, exitTime: target.time,
          entryPrice: entry.open, exitPrice: target.close, expirySeconds, timeframeSeconds
        });
      }
    }

    const summaries = names.map(name => ({ name, ...summarize(trades[name]) }));
    const ranked = summaries.slice().sort((a, b) =>
      b.netUnits - a.netUnits ||
      (b.winRate ?? -1) - (a.winRate ?? -1) ||
      a.maxDrawdownUnits - b.maxDrawdownUnits ||
      b.trades - a.trades
    );
    const rankByName = new Map(ranked.map((item, index) => [item.name, index + 1]));
    const strategies = summaries.map(item => ({ ...item, rank: rankByName.get(item.name) }));
    return {
      candlesTested: candles.length, expirySeconds, timeframeSeconds,
      ranking: ranked.map(item => ({ name: item.name, rank: rankByName.get(item.name), netUnits: item.netUnits, winRate: item.winRate, trades: item.trades })),
      strategies,
      note: "Signals use completed history; entry is the next candle open and outcome is measured at the exact selected expiry candle close. Missing or non-contiguous target candles are skipped. Net units count each WIN as +1 and LOSS as -1, with DRAW as 0; this is not broker payout or account drawdown. No broker payout, execution, fees, spread, slippage or out-of-sample validation."
    };
  }

  function optimizeExpiries(input, options = {}) {
    if (!Array.isArray(input)) throw new TypeError("Expiry optimization candles must be an array.");
    const timeframeSeconds = Number(options.timeframeSeconds ?? 60);
    const holdoutRatio = Number(options.holdoutRatio ?? 0.3);
    const minimumTrainingTrades = Number(options.minimumTrainingTrades ?? 20);
    const minimumHoldoutTrades = Number(options.minimumHoldoutTrades ?? 10);
    if (!Number.isInteger(timeframeSeconds) || timeframeSeconds <= 0) throw new RangeError("A positive integer timeframe is required.");
    if (!Number.isFinite(holdoutRatio) || holdoutRatio < 0.2 || holdoutRatio > 0.5) throw new RangeError("Holdout ratio must be between 0.20 and 0.50.");
    if (!Number.isInteger(minimumTrainingTrades) || minimumTrainingTrades < 1 ||
        !Number.isInteger(minimumHoldoutTrades) || minimumHoldoutTrades < 1) {
      throw new RangeError("Minimum trade samples must be positive integers.");
    }
    const now = Date.now();
    const candles = input.filter(c =>
      c && [c.time,c.open,c.high,c.low,c.close,c.volume,c.closeTime].every(Number.isFinite) &&
      c.open > 0 && c.high >= Math.max(c.open,c.close) && c.low <= Math.min(c.open,c.close) &&
      c.low > 0 && c.volume >= 0 && c.closeTime < now
    ).slice().sort((a,b)=>a.time-b.time);
    const expiries = SUPPORTED_EXPIRIES.filter(value => value % timeframeSeconds === 0);
    if (!expiries.length) return {
      status:"NO_COMPATIBLE_EXPIRY", timeframeSeconds, candidates:[], selected:null,
      note:"No supported binary expiry can be represented exactly by this candle timeframe."
    };
    const splitIndex = Math.floor(candles.length * (1 - holdoutRatio));
    if (splitIndex < 60 || candles.length - splitIndex < 60) return {
      status:"INSUFFICIENT_HISTORY", timeframeSeconds, candlesTested:candles.length,
      candidates:[], selected:null,
      note:"More chronological candle history is required for separate training and holdout periods."
    };
    const trainingCandles = candles.slice(0,splitIndex);
    const holdoutCandles = candles.slice(Math.max(0,splitIndex-50));
    const holdoutStartTime = candles[splitIndex].time;
    const candidates = [];
    for (const expirySeconds of expiries) {
      const report = compare(trainingCandles,{expirySeconds,timeframeSeconds});
      for (const strategy of report.strategies) {
        candidates.push({
          expirySeconds,
          strategy:strategy.name,
          training:{
            trades:strategy.trades,wins:strategy.wins,losses:strategy.losses,draws:strategy.draws,
            winRate:strategy.winRate,netUnits:strategy.netUnits,maxDrawdownUnits:strategy.maxDrawdownUnits
          }
        });
      }
    }
    const qualified = candidates.filter(item=>item.training.trades>=minimumTrainingTrades);
    qualified.sort((a,b)=>
      b.training.netUnits-a.training.netUnits ||
      (b.training.winRate??-1)-(a.training.winRate??-1) ||
      a.training.maxDrawdownUnits-b.training.maxDrawdownUnits ||
      b.training.trades-a.training.trades
    );
    if (!qualified.length) return {
      status:"INSUFFICIENT_TRAINING",timeframeSeconds,candlesTested:candles.length,
      trainingCandles:trainingCandles.length,holdoutCandles:candles.length-splitIndex,
      candidates,selected:null,
      note:"No expiry/strategy combination reached the minimum training sample. No best expiry is published."
    };
    const best=qualified[0];
    const holdoutReport=compare(holdoutCandles,{
      expirySeconds:best.expirySeconds,timeframeSeconds,fromSignalTime:holdoutStartTime
    });
    const held=holdoutReport.strategies.find(item=>item.name===best.strategy);
    const holdout={
      trades:held.trades,wins:held.wins,losses:held.losses,draws:held.draws,
      winRate:held.winRate,netUnits:held.netUnits,maxDrawdownUnits:held.maxDrawdownUnits
    };
    const status=holdout.trades>=minimumHoldoutTrades?"OUT_OF_SAMPLE_CHECKED":"INSUFFICIENT_HOLDOUT";
    return {
      status,timeframeSeconds,candlesTested:candles.length,
      trainingCandles:trainingCandles.length,holdoutCandles:candles.length-splitIndex,
      holdoutStartTime,minimumTrainingTrades,minimumHoldoutTrades,
      candidates:candidates.sort((a,b)=>b.training.netUnits-a.training.netUnits),
      selected:{expirySeconds:best.expirySeconds,strategy:best.strategy,training:best.training,holdout},
      note:status==="OUT_OF_SAMPLE_CHECKED"
        ?"Expiry and strategy selected using the earlier training period only. The selected combination is reported on a later untouched chronological holdout. This is historical research, not a future win probability or broker payout simulation."
        :"The selected training candidate did not reach the minimum holdout sample. No reliable out-of-sample conclusion is published."
    };
  }

  window.SUPER_ONE_STRATEGY_LAB = Object.freeze({ compare, optimizeExpiries, supportedExpiries: SUPPORTED_EXPIRIES.slice() });
})();
