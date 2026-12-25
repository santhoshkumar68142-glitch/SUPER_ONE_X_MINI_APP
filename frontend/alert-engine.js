"use strict";
(() => {
  const KEY = "super_one_x_alert_history_v1";
  let lastKey = "";
  let settings = window.SUPER_ONE_SETTINGS ? window.SUPER_ONE_SETTINGS.get() : { notifications: false, sound: false, minimumScore: 60 };
  function history() {
    try { const data = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(data) ? data.slice(0,50) : []; }
    catch { return []; }
  }
  function record(item) {
    const rows = history();
    rows.unshift({ ...item, recordedAt: Date.now() });
    try { localStorage.setItem(KEY, JSON.stringify(rows.slice(0,50))); } catch {}
    window.dispatchEvent(new CustomEvent("super-one:alert-history", { detail: rows.slice(0,50) }));
  }
  function notify(title, body) {
    if (!settings.notifications || !("Notification" in window) || Notification.permission !== "granted") return false;
    try { new Notification(title, { body, tag: "super-one-signal", silent: !settings.sound }); return true; }
    catch { return false; }
  }
  async function requestPermission() {
    if (!("Notification" in window)) return { supported: false, permission: "unsupported" };
    const permission = await Notification.requestPermission();
    return { supported: true, permission };
  }
  function process(detail = {}) {
    const { direction, phase, symbol, timeframe, score, feedStatus } = detail;
    if (!["CALL","PUT"].includes(direction) || !["CHECKPOINT","ENTRY_WINDOW"].includes(phase)) return;
    if (feedStatus !== "LIVE" || Number(score) < Number(settings.minimumScore || 60)) return;
    const key = [symbol,timeframe,phase,direction,detail.candleTime].join("|");
    if (key === lastKey) return;
    lastKey = key;
    const body = symbol + " · " + timeframe + " · " + phase.replace("_"," ") + " · score " + score + "/100. Confirm broker price independently.";
    record({ symbol, timeframe, direction, phase, score: Number(score), feedStatus });
    notify("SUPER ONE X · " + direction, body);
  }
  window.addEventListener("super-one:analysis", event => process(event.detail));
  window.addEventListener("super-one:settings", event => { settings = event.detail; });
  window.SUPER_ONE_ALERTS = Object.freeze({ requestPermission, history, process });
})();