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

  window.SUPER_ONE_STRATEGY_LAB = Object.freeze({ compare, supportedExpiries: SUPPORTED_EXPIRIES.slice() });
})();
