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

  function deliverTelegram(detail) {
    if (typeof document === "undefined" || typeof fetch !== "function") return;
    let endpoint = "";
    try { endpoint = localStorage.getItem("super_one_worker_url") || ""; } catch {}
    if (!endpoint) endpoint = document.querySelector('meta[name="super-one-worker-url"]')?.content?.trim() || "";
    if (!endpoint && window.location?.hostname?.endsWith(".workers.dev")) endpoint = window.location.origin;
    const initData = window.Telegram?.WebApp?.initData;
    const status = document.getElementById("telegramDeliveryStatus");
    const note = document.getElementById("telegramDeliveryNote");
    if (!endpoint) { if(status)status.textContent="NOT CONFIGURED"; if(note)note.textContent="Deploy the Worker and configure its HTTPS URL in the super-one-worker-url meta tag."; return; }
    if (!initData) { if(status)status.textContent="OPEN IN TELEGRAM"; if(note)note.textContent="Telegram delivery requires an authenticated Telegram Mini App session."; return; }
    let target;
    try { target=new URL(endpoint); if(target.protocol!=="https:")throw new Error("HTTPS required"); }
    catch { if(status)status.textContent="INVALID WORKER URL"; return; }
    if(status)status.textContent="SENDING";
    const base=target.origin;
    fetch(base+"/telegram-alert",{method:"POST",headers:{"Content-Type":"application/json","X-Telegram-Init-Data":initData},
      body:JSON.stringify({direction:detail.direction,symbol:detail.symbol,timeframe:detail.timeframe,expirySeconds:Number(detail.expirySeconds||60),score:Number(detail.score)})})
      .then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok||data.ok!==true)throw new Error(data.error||"Delivery failed");if(status)status.textContent="DELIVERED";if(note)note.textContent="Telegram alert delivered by the configured Worker.";})
      .catch(error=>{if(status)status.textContent="DELIVERY FAILED";if(note)note.textContent=error.message||"Telegram delivery failed.";});
  }

  function process(detail = {}) {
    const {
      direction, phase, symbol, timeframe, score, feedStatus,
      feedAgeMs, candleCount, mtfConfirmed, candleTime, expirySeconds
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

    const visibleDirection = direction === "CALL" ? "BUY" : "SELL";
    const body = symbol + " · " + timeframe + " · " +
      phase.replace("_", " ") + " · score " + numericScore +
      "/100. Indicative Forex data; broker prices may differ.";
    record({
      symbol, timeframe, direction, phase, score: numericScore,
      feedStatus, feedAgeMs, candleCount, mtfConfirmed, candleTime
    });
    notify("SUPER ONE X · " + visibleDirection, body);
    deliverTelegram({ direction: visibleDirection, symbol, timeframe, expirySeconds, score: numericScore });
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