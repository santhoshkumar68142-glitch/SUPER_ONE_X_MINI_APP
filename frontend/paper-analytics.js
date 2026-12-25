"use strict";

/* Pure analytics for locally recorded paper signals. */
(() => {
  const SETTLED = new Set(["WIN", "LOSS", "DRAW"]);
  const VALID_RESULTS = new Set(["WIN", "LOSS", "DRAW", "PENDING", "CANCELLED"]);

  function filter(records, options = {}) {
    if (!Array.isArray(records)) return [];
    const result = String(options.result || "ALL").toUpperCase();
    const expiry = options.expiry == null || options.expiry === "ALL" ? "ALL" : Number(options.expiry);
    const symbol = String(options.symbol || "").trim().toUpperCase();
    return records.filter(item => {
      if (!item || !VALID_RESULTS.has(String(item.result || "").toUpperCase())) return false;
      if (result !== "ALL" && String(item.result).toUpperCase() !== result) return false;
      if (expiry !== "ALL" && Number(item.expirySeconds) !== expiry) return false;
      if (symbol && !String(item.symbol || "").toUpperCase().includes(symbol)) return false;
      return true;
    });
  }

  function equityCurve(records) {
    const settled = Array.isArray(records) ? records.filter(item => item && SETTLED.has(item.result)).slice().sort((x,y) =>
      Number(x.exitTime ?? x.time ?? 0) - Number(y.exitTime ?? y.time ?? 0)
    ) : [];
    let units = 0;
    return settled.map(item => {
      if (item.result === "WIN") units++;
      if (item.result === "LOSS") units--;
      return { time: Number(item.exitTime ?? item.time ?? 0), units, result: item.result, symbol: item.symbol || "UNKNOWN" };
    });
  }
  function toCsv(records) {
    const columns = ["time","symbol","direction","timeframe","expirySeconds","score","result","status","signalPrice","entryPrice","exitPrice","entryTimeMs","targetCloseTimeMs","exitTime","cancelReason"];
    const escape = value => {
      const text = value == null ? "" : String(value);
      return /[",\\r\\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    const lines = [columns.join(",")];
    for (const item of Array.isArray(records) ? records : []) {
      if (item && typeof item === "object") lines.push(columns.map(key => escape(item[key])).join(","));
    }
    return lines.join("\\r\\n");
  }
  function summarize(records) {
    const rows = Array.isArray(records) ? records.filter(item => item && VALID_RESULTS.has(String(item.result || "").toUpperCase())) : [];
    const wins = rows.filter(item => item.result === "WIN").length;
    const losses = rows.filter(item => item.result === "LOSS").length;
    const draws = rows.filter(item => item.result === "DRAW").length;
    const pending = rows.filter(item => item.result === "PENDING").length;
    const cancelled = rows.filter(item => item.result === "CANCELLED").length;
    const decided = wins + losses;
    const chronological = rows.filter(item => SETTLED.has(item.result)).slice().sort((a,b) =>
      Number(a.exitTime ?? a.time ?? 0) - Number(b.exitTime ?? b.time ?? 0)
    );
    let equity = 0, peak = 0, maxDrawdownUnits = 0;
    for (const item of chronological) {
      if (item.result === "WIN") equity += 1;
      if (item.result === "LOSS") equity -= 1;
      peak = Math.max(peak, equity);
      maxDrawdownUnits = Math.max(maxDrawdownUnits, peak - equity);
    }
    const breakdown = (key, label) => {
      const groups = new Map();
      for (const item of rows) {
        const value = item[key] == null || item[key] === "" ? "UNKNOWN" : String(item[key]);
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value).push(item);
      }
      return Array.from(groups, ([value, items]) => {
        const w = items.filter(x => x.result === "WIN").length;
        const l = items.filter(x => x.result === "LOSS").length;
        const d = items.filter(x => x.result === "DRAW").length;
        return { [label]: value, total: items.length, wins: w, losses: l, draws: d,
          winRate: w + l ? w / (w + l) * 100 : null, netUnits: w - l };
      }).sort((a,b) => b.netUnits - a.netUnits || b.total - a.total);
    };
    return {
      total: rows.length, wins, losses, draws, pending, cancelled,
      decided, winRate: decided ? wins / decided * 100 : null,
      netUnits: wins - losses, maxDrawdownUnits,
      byExpiry: breakdown("expirySeconds", "expirySeconds"),
      bySymbol: breakdown("symbol", "symbol"),
      byTimeframe: breakdown("timeframe", "timeframe"),\n      equityCurve: equityCurve(rows)
    };
  }

  window.SUPER_ONE_PAPER_ANALYTICS = Object.freeze({ filter, summarize, equityCurve, toCsv });
})();
