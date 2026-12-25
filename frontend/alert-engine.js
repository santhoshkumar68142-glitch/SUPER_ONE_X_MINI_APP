"use strict";
(() => {
  const KEY = "super_one_x_alert_history_v1";
  const recentKeys = new Set();
  let settings = window.SUPER_ONE_SETTINGS
    ? window.SUPER_ONE_SETTINGS.get()
    : { notifications: false, sound: false, minimumScore: 60 };

  function history() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(data)
        ? data.filter(item => item && typeof item === "object").slice(0, 50)
        : [];
    } catch {
      return [];
    }
  }

  function record(item) {
    const rows = history();
    rows.unshift({ ...item, recordedAt: Date.now() });
    try {
      localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 50)));
    } catch {}
    window.dispatchEvent(new CustomEvent("super-one:alert-history", {
      detail: rows.slice(0, 50)
    }));
  }

  function notify(title, body) {
    if (!settings.notifications || !("Notification" in window) ||
        Notification.permission !== "granted") return false;
    try {
      new Notification(title, {
        body,
        tag: "super-one-signal",
        silent: !settings.sound
      });
      return true;
    } catch {
      return false;
    }
  }

  async function requestPermission() {
    if (!("Notification" in window)) {
      return { supported: false, permission: "unsupported" };
    }
    const permission = await Notification.requestPermission();
    return { supported: true, permission };
  }

  function process(detail = {}) {
    const {
      direction, phase, symbol, timeframe, score, feedStatus,
      feedAgeMs, candleCount, mtfConfirmed, candleTime
    } = detail;
    const numericScore = Number(score);
    const configuredThreshold = Number(settings.minimumScore);
    const threshold = Number.isFinite(configuredThreshold)
      ? Math.min(100, Math.max(0, configuredThreshold))
      : 60;

    if (!["CALL", "PUT"].includes(direction) ||
        !["CHECKPOINT", "FINAL_CHECK", "ENTRY_WINDOW"].includes(phase)) return false;
    if (typeof symbol !== "string" || !symbol.trim() ||
        typeof timeframe !== "string" || !timeframe.trim() ||
        !Number.isFinite(candleTime)) return false;

    const qualityInput = {
      analysis: { direction, score: numericScore },
      phase,
      feedStatus,
      feedAgeMs,
      candleCount,
      minimumScore: threshold,
      mtfConfirmed
    };
    const quality = window.SUPER_ONE_SIGNAL_QUALITY?.evaluate(qualityInput);
    const approved = quality
      ? quality.approved === true && quality.direction === direction
      : feedStatus === "LIVE" &&
        Number.isFinite(feedAgeMs) && feedAgeMs >= 0 && feedAgeMs <= 15000 &&
        Number.isInteger(candleCount) && candleCount >= 50 &&
        mtfConfirmed === true &&
        Number.isFinite(numericScore) && numericScore >= threshold && numericScore <= 100;

    if (!approved) return false;

    const key = [symbol, timeframe, phase, direction, candleTime].join("|");
    if (recentKeys.has(key)) return false;
    recentKeys.add(key);
    if (recentKeys.size > 200) {
      recentKeys.delete(recentKeys.values().next().value);
    }

    const body = symbol + " · " + timeframe + " · " +
      phase.replace("_", " ") + " · score " + numericScore +
      "/100. Confirm broker price independently.";
    record({
      symbol, timeframe, direction, phase, score: numericScore,
      feedStatus, feedAgeMs, candleCount, mtfConfirmed, candleTime
    });
    notify("SUPER ONE X · " + direction, body);
    return true;
  }

  window.addEventListener("super-one:analysis", event => process(event.detail));
  window.addEventListener("super-one:settings", event => {
    if (event.detail && typeof event.detail === "object") {
      settings = { ...settings, ...event.detail };
    }
  });
  window.SUPER_ONE_ALERTS = Object.freeze({ requestPermission, history, process });
})();