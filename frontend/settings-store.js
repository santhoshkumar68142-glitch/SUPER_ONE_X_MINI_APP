"use strict";
(() => {
  const KEY = "super_one_x_settings_v1";
  const defaults = Object.freeze({
    notifications: false, sound: false, provider: "binance",
    timeframe: "1m", market: "crypto", expirySeconds: 60,
    minimumScore: 60
  });
  const allowed = {
    provider: ["binance", "coinbase", "quotex", "pocket_option"],
    timeframe: ["1m","2m","3m","5m","10m","15m","30m","1h","4h","1d"],
    market: ["crypto","binary","forex","stocks","commodities","indices","otc"],
    expirySeconds: [60,120,180,300,600],
    minimumScore: [55,60,65,70,75,80]
  };
  function sanitize(value = {}) {
    const result = { ...defaults };
    for (const key of Object.keys(allowed)) {
      if (allowed[key].includes(value[key])) result[key] = value[key];
    }
    result.notifications = value.notifications === true;
    result.sound = value.sound === true;
    return result;
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return sanitize(raw ? JSON.parse(raw) : {});
    } catch { return { ...defaults }; }
  }
  let current = load();
  function save(patch) {
    current = sanitize({ ...current, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(current)); } catch {}
    window.dispatchEvent(new CustomEvent("super-one:settings", { detail: get() }));
    return get();
  }
  function get() { return { ...current }; }
  window.SUPER_ONE_SETTINGS = Object.freeze({ defaults, get, save, load });
})();