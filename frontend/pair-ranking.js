"use strict";

/* Direction-aware ranking of verified provider-supplied spot instruments. */
(() => {
  const bounded = (value, fallback = 0) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : fallback;
  };
  function rank(rows) {
    if (!Array.isArray(rows)) throw new TypeError("Pair ranking expects an array.");
    return rows.map(row => {
      if (!row || row.direction === "UNAVAILABLE") return { ...row, rankScore: 0, rankLabel: "UNAVAILABLE" };
      if (row.direction === "WAIT") return { ...row, liquidityScore: 0, volatilityScore: 0,
        advancedPriceActionScore: null, rankScore: 0, rankLabel: "NO SETUP" };
      const trend = bounded(row.score);
      const suitability = bounded(row.suitability);
      const volume = Number(row.quoteVolume);
      const safeVolume = Number.isFinite(volume) && volume > 0 ? volume : 0;
      const liquidityScore = safeVolume > 1e9 ? 100 : safeVolume > 1e8 ? 85 :
        safeVolume > 1e7 ? 70 : safeVolume > 1e6 ? 50 : safeVolume > 0 ? 25 : 0;
      const volatility = row.atrPercent == null || row.atrPercent === "" ? NaN : Number(row.atrPercent);
      const volatilityScore = !Number.isFinite(volatility) || volatility < 0 ? 0 :
        volatility >= 0.03 && volatility <= 1.5 ? 100 :
        volatility > 0 && volatility <= 2.5 ? 60 : 20;
      const advanced = row.advancedIntel && row.advancedIntel.ready &&
        Number.isFinite(row.advancedIntel.score)
        ? bounded(row.advancedIntel.score) : null;
      const aligned = advanced !== null && row.advancedIntel.direction === row.direction;
      const opposed = advanced !== null && ["CALL", "PUT"].includes(row.advancedIntel.direction) &&
        row.advancedIntel.direction !== row.direction;
      const advancedAdjustment = advanced === null ? 0 : aligned ? advanced * 0.1 : opposed ? -advanced * 0.1 : 0;
      const rankScore = Math.max(0, Math.min(100, Math.round(
        suitability * 0.4 + trend * 0.2 + liquidityScore * 0.2 + volatilityScore * 0.1 + advancedAdjustment
      )));
      return { ...row, liquidityScore, volatilityScore, advancedPriceActionScore: advanced,
        advancedDirectionAligned: aligned, advancedAdjustment, rankScore,
        rankLabel: rankScore >= 75 ? "HIGHER SUITABILITY" :
          rankScore >= 55 ? "MODERATE SUITABILITY" : "LOW SUITABILITY" };
    }).sort((a, b) => (b.rankScore || 0) - (a.rankScore || 0));
  }
  window.SUPER_ONE_PAIR_RANKING = Object.freeze({ rank });
})();