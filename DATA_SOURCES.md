# Forex market-data source and operating policy

## Active source

The Mini App uses SiftingIO Forex API only. BiQuote and MT5-derived quotes have been removed from the active application. No MT5 terminal, account, login, or broker connection is required.

- Product overview: https://sifting.io/product/forex
- API docs: https://sifting.io/docs
- WebSocket protocol: https://sifting.io/docs/websocket
- Forex historical bars: https://sifting.io/docs/historical/forex
- Pricing and free-tier limits: https://sifting.io/pricing?market=forex

SiftingIO documents aggregated bid/ask quotes from multiple global liquidity and reference sources, live FX WebSocket updates, and historical OHLCV bars. Prices are indicative reference data and may differ from a broker's prices.

## Free-tier restriction

The free tier is $0 with no card, 10,000 REST requests/month, 60 requests/minute, one WebSocket connection and five symbol subscriptions. The provider describes Free as individual/internal, non-commercial use. The app's data endpoints are therefore restricted by the Cloudflare Worker to the authorized Telegram user ID list. Do not make this a public multi-user market-data service on the Free plan. Customer-facing display requires an eligible paid plan; raw-feed redistribution has separate restrictions.

## Supported active symbols

The selector starts with currency pairs listed in SiftingIO's Forex symbol catalogue. Metals such as XAUUSD/XAGUSD, crypto, stocks, indices, commodities and OTC labels are rejected. Each request is validated by the upstream API and unsupported pairs are reported unavailable.

## Active timeframes

The application uses only documented intervals: 1m, 5m, 15m, 30m, 1h and 1d. The provider's historical endpoint also documents 1w and 1mo, but these are not currently exposed in the signal UI. 4h is not supported and has been removed.

## API architecture

- REST history: /v1/hist/forex/{PAIR}/bars
- Latest quote probe: /v1/last/quote/forex/{PAIR}
- Live WebSocket: wss://stream.sifting.io/ws/v1, product fx
- Cloudflare Worker proxies requests and holds SIFTINGIO_API_KEY as a server secret.
- The browser never receives the provider API key.
- WebSocket tickets are short-lived and signed server-side; market routes validate Telegram Mini App initData and the authorized user ID.
- REST history is never used to fake live ticks. Only a fresh WebSocket tick activates LIVE status.

## Signal and data safeguards

- BUY / SELL / WAIT only.
- Completed candles only for analysis.
- Strict model: EMA 9/21/50/100 alignment, RSI, ADX, ATR/volatility and candle body/close-location filters.
- Multi-timeframe confirmation requires broad agreement; otherwise WAIT.
- Tick age, candle age, pair identity, timestamp, OHLC geometry and supported interval are validated.
- Scores are confluence scores, not win probabilities. The 80–90% objective is measured only with chronological out-of-sample and forward paper results; it is never assumed from a model score.
- No broker login, no trade execution, no OTC, no synthetic data.

## Request budget

Free tier is limited to 10,000 REST requests/month. Scanner is limited to five pairs and runs at a conservative interval; MTF checks are cached. Manual scans and repeated pair switching still consume quota. Monitor provider usage before increasing scan frequency.

## Release acceptance

Do not label the system production-verified until a private SiftingIO API key is configured as Worker secret SIFTINGIO_API_KEY; Telegram authentication and authorized-user allowlist pass; the actual EURUSD quote endpoint returns valid bid/ask and a fresh timestamp; the WebSocket returns fresh fx ticks; live ticks update the active candle; candle timestamps, intervals, stale checks and reconnects pass; pair switching, signal timing, MTF, scanner, history, backtest and alerts are checked in the deployed Telegram Mini App; and tests/build verification pass.

If a required data check fails, show WAIT / UNAVAILABLE.
