"use strict";

/* Direction-aware ranking of verified provider-supplied spot instruments. */
(() => {
  function rank(rows) {
    if (!Array.isArray(rows)) throw new TypeError("Pair ranking expects an array.");
    return rows.map(row => {
      if (!row || row.direction === "UNAVAILABLE") return {...row,rankScore:0,rankLabel:"UNAVAILABLE"};
      if (row.direction === "WAIT") return {...row,liquidityScore:0,volatilityScore:0,advancedPriceActionScore:null,rankScore:0,rankLabel:"NO SETUP"};
      const trend = Number.isFinite(row.score) ? row.score : 0;
      const suitability = Number.isFinite(row.suitability) ? row.suitability : 0;
      const volume = Number(row.quoteVolume) || 0;
      const liquidityScore = volume > 1e9 ? 100 : volume > 1e8 ? 85 : volume > 1e7 ? 70 : volume > 1e6 ? 50 : volume > 0 ? 25 : 0;
      const volatility = Number(row.atrPercent);
      const volatilityScore = volatility === null || !Number.isFinite(volatility) ? 0 :
        volatility >= 0.03 && volatility <= 1.5 ? 100 : volatility > 0 && volatility <= 2.5 ? 60 : 20;
      const advanced = row.advancedIntel && row.advancedIntel.ready &&
        Number.isFinite(row.advancedIntel.score)
        ? Math.min(100, Math.max(0, row.advancedIntel.score)) : null;
      const aligned = advanced !== null && row.advancedIntel.direction === row.direction;
      const opposed = advanced !== null && ["CALL","PUT"].includes(row.advancedIntel.direction) &&
        row.advancedIntel.direction !== row.direction;
      const advancedAdjustment = advanced === null ? 0 : aligned ? advanced * 0.1 : opposed ? -advanced * 0.1 : 0;
      const rankScore = Math.max(0,Math.min(100,Math.round(suitability*0.4+trend*0.2+
        liquidityScore*0.2+volatilityScore*0.1+advancedAdjustment)));
      return {...row,liquidityScore,volatilityScore,advancedPriceActionScore:advanced,
        advancedDirectionAligned:aligned,advancedAdjustment,rankScore,
        rankLabel:rankScore>=75?"HIGHER SUITABILITY":rankScore>=55?"MODERATE SUITABILITY":"LOW SUITABILITY"};
    }).sort((a,b)=>(b.rankScore||0)-(a.rankScore||0));
  }
  window.SUPER_ONE_PAIR_RANKING=Object.freeze({rank});
})();
