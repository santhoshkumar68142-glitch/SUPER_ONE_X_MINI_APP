"use strict";

/* Read-only Quotex / Pocket Option catalogue client.
 * Telegram initData is forwarded only to the same-origin/configured Worker.
 * Broker API keys never enter the browser.
 */
export function createBrokerFeedClient({ fetchImpl = (...args) => fetch(...args), storage = () => {
  try { return localStorage.getItem("super_one_worker_url") || ""; } catch { return ""; }
}, telegram = () => window.Telegram?.WebApp?.initData || "" } = {}) {
  function baseUrl() {
    const saved = String(storage() || "").trim();
    const meta = typeof document !== "undefined" ? (document.querySelector('meta[name="super-one-worker-url"]')?.content?.trim() || "") : "";
    const configured = saved || meta;
    if (configured) {
      const parsed = new URL(configured);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) {
        throw new Error("Worker URL must be an HTTPS origin only.");
      }
      return parsed.origin;
    }
    if (window.location?.hostname?.endsWith(".workers.dev")) return window.location.origin;
    throw new Error("Worker URL is not configured in Settings.");
  }

  async function request(path, params = {}) {
    if (!/^v1\/(providers|catalogue\/(quotex|pocket_option)\/(regular|otc)|candles\/(quotex|pocket_option)\/(regular|otc)\/[A-Za-z0-9._-]{1,64})$/.test(path)) {
      throw new Error("Unsupported broker feed request.");
    }
    const initData = String(telegram() || "");
    if (!initData) throw new Error("Open this app inside Telegram to authenticate broker feed access.");
    const url = new URL("/broker-feed/" + path, baseUrl());
    for (const key of ["timeframe", "limit"]) {
      if (params[key] !== undefined) url.searchParams.set(key, String(params[key]));
    }
    const response = await fetchImpl(url.toString(), {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json", "X-Telegram-Init-Data": initData }
    });
    let data;
    try { data = await response.json(); } catch { throw new Error("Broker feed returned invalid JSON."); }
    if (!response.ok) {
      const message = data?.detail || data?.error || ("Broker feed HTTP " + response.status);
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return data;
  }

  return Object.freeze({
    providers: () => request("v1/providers"),
    catalogue: (broker, book) => request("v1/catalogue/" + broker + "/" + book),
    candles: (broker, book, symbol, timeframe = "1m", limit = 200) =>
      request("v1/candles/" + broker + "/" + book + "/" + encodeURIComponent(symbol), { timeframe, limit })
  });
}

const client = createBrokerFeedClient();
if (typeof window !== "undefined") window.SUPER_ONE_BROKER_FEED = client;
