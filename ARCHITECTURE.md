# SUPER ONE X — Current Architecture

## Product scope

SUPER ONE X is a private, Forex-only Telegram Mini App for market-data research.

- Only currency-vs-currency Forex pairs supported by SiftingIO.
- Visible signal labels: BUY / SELL / WAIT.
- No crypto, Binance, Coinbase, stocks, indices, metals, commodities or OTC.
- No MT5 terminal/account/login, Quotex, Pocket Option, broker login or order execution.
- No mock or synthetic market prices.

## Market data

SiftingIO supplies aggregated indicative Forex bid/ask quotes, historical OHLCV and live FX WebSocket updates. The Cloudflare Worker keeps the SiftingIO API key private, authenticates the Telegram user, proxies REST requests and issues short-lived signed WebSocket tickets. The Free plan is individual/internal use only; Worker market-data routes must remain restricted to the authorized Telegram user ID list. Customer-facing display requires an eligible plan.

Active intervals: 1m, 5m, 15m, 30m, 1h, 1d. Do not expose 4h.

## Application modules

- Mobile-first separate-page workspace and bottom navigation.
- Forex pair selector and live chart.
- Live price, OHLC, candle countdown and provider health.
- Strict signal engine: EMA 9/21/50/100, RSI, ADX, ATR, candle body and close location.
- Multi-timeframe agreement and conservative scanner.
- Entry timing, signal history, alerts and paper results.
- Chronological backtest and walk-forward calibration.

## Signal integrity

- A socket connection alone is not LIVE; require a fresh tick timestamp.
- Use provider bid/ask midpoint for the chart.
- Only completed candles feed directional analysis.
- Stale, missing, malformed, future-dated, mismatched or conflicting data forces WAIT.
- Model scores are technical confluence scores, not win-rate probabilities.
- The 80–90% objective must be independently demonstrated on chronological holdout and forward paper results; it is not guaranteed.

## Deployment

- Frontend: Vite, JavaScript, CSS, Lightweight Charts.
- Backend: Cloudflare Worker.
- Secrets: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ALLOWED_TELEGRAM_USER_IDS, and SIFTINGIO_API_KEY in protected Worker secrets.
- Repository: santhoshkumar68142-glitch/SUPER_ONE_X_MINI_APP.
- Development branch only.

## Acceptance

Production readiness requires actual live ticks, valid candle history, supported intervals, pair switching, stale/reconnect behavior, MTF confirmation, signal timing, history, backtesting, Telegram alerts and deployment checks. A successful build is not proof of a live feed.
