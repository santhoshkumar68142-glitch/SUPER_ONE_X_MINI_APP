# Current product scope: Forex only

The app's active scope is restricted to provider-returned Forex currency pairs from Quotex DEMO and Pocket Option DEMO. Binance/Coinbase crypto, stocks, commodities and other market categories are disabled and must not be used by the app's UI, pair catalogue, scanner or signal engine. Public exchange adapters described in the historical notes below are legacy/reference implementation material only; they are not active app data sources. Do not display their data as Forex or broker prices. Broker data remains NOT VERIFIED until live quotes and candle timing are checked against the matching DEMO terminal.

SUPER_ONE_X — Data Sources and Provider Plan

1. Purpose

This document defines the external data sources for SUPER_ONE_X.

The project follows a free-first policy. Every source must be checked for availability, rate limits, licensing, attribution and permission for the intended use.

A website being free to visit does not automatically mean its data can be reused in a public application.

2. Crypto Market Data

Binance Public Market Data

Purpose:

- Live crypto prices
- OHLCV candles
- Historical candles
- WebSocket updates
- Supported trading pairs

Candidate endpoints:

- GET /api/v3/exchangeInfo
- GET /api/v3/klines
- GET /api/v3/ticker/price
- WebSocket kline streams

Status: PRIMARY CANDIDATE

Use public market-data endpoints only. Do not place trading orders.

Coinbase Advanced Trade Market Data

Purpose:

- Independent crypto price reference
- Candle data where supported
- WebSocket market updates
- Cross-source price comparison

Status: SECONDARY CANDIDATE

Verify public endpoint access, supported products and rate limits before integration.

Kraken Public Market Data

Purpose:

- Additional crypto price reference
- OHLC data
- Market ticker information

Status: OPTIONAL CANDIDATE

Verify interval support, data freshness and API limits.

3. Forex and Stock Data

Alpha Vantage

Purpose:

- Forex reference data
- Stock reference data
- Historical market analysis

Status: FREE-TIER CANDIDATE

Check current request limits, API-key requirements and external-display permissions.

Twelve Data

Purpose:

- Forex data
- Stock data
- Crypto data
- Historical time series

Status: RESTRICTED FREE-TIER CANDIDATE

Do not use in a public application until the plan's redistribution and display permissions are confirmed.

Other Public Providers

Investigate additional providers only when their free usage terms permit our intended application.

4. Quotex and Pocket Option

Purpose:

- Instrument catalogue
- Regular market instruments
- OTC instrument catalogue
- Supported price feeds
- Candle history, if available

Rules:

- Do not assume a broker's displayed asset list is a public API.
- Do not assume crypto prices equal broker OTC prices.
- Verify the exact instrument and data source.
- Keep Quotex and Pocket Option feeds separate.
- Never invent unavailable candles.
- Display UNAVAILABLE if a verified feed cannot be obtained.

Status: NOT YET VERIFIED

5. GitHub Research

Purpose:

- Open-source indicator libraries
- Candle pattern detection
- Technical analysis
- Signal engines
- Market scanners
- Backtesting frameworks
- Charting tools

Research rules:

- Inspect repository activity.
- Check licence compatibility.
- Review dependencies and security.
- Test code before integration.
- Preserve required licence notices.
- Never blindly copy an entire project.

Status: RESEARCH SOURCE

6. Reddit Research

Purpose:

- Trading strategy ideas
- Entry timing discussions
- Multi-timeframe methods
- Indicator combinations
- Trader experiences

Rules:

- Community claims are not verified facts.
- Do not treat upvotes as proof of profitability.
- Convert useful ideas into testable strategies.
- Backtest before considering implementation.
- Follow Reddit API and content-use rules.

Status: RESEARCH SOURCE

7. Backend and Hosting

Cloudflare Workers

Purpose:

- Secure backend endpoints
- Provider adapters
- Data normalization
- Signal calculations
- API-key protection
- Lightweight caching

Status: FREE-TIER CANDIDATE

Verify current free-tier quotas and runtime restrictions.

Never expose secret API keys in frontend JavaScript or public GitHub files.

8. Common Data Format

Every provider adapter should normalize supported candles into:

- provider
- market
- instrument
- timeframe
- timestamp
- open
- high
- low
- close
- volume
- received_at
- data_status

All timestamps must use a consistent UTC representation.

9. Provider Health Status

Every data source must report one of:

- LIVE
- DELAYED
- STALE
- UNAVAILABLE
- ERROR

The signal engine must not produce a live entry signal from stale or invalid data.

10. Multi-Source Validation

When multiple providers support the same instrument:

1. Compare timestamps.
2. Compare price differences.
3. Check candle boundaries.
4. Detect missing candles.
5. Identify provider disagreement.
6. Mark unreliable data.
7. Use WAIT when confirmation is insufficient.

Do not combine unrelated instruments or different OTC feeds.

11. Free Usage Policy

- No paid API subscriptions.
- No paid data dependencies.
- No bypassing provider rate limits.
- No unauthorized scraping.
- No hidden paid services.
- Use free tiers only within their permitted terms.
- Mark restricted or unavailable features clearly.

12. Integration Order

Phase 1: Binance public crypto data.

Phase 2: Coinbase independent crypto data.

Phase 3: Additional verified crypto sources.

Phase 4: Forex and stock providers with suitable free permissions.

Phase 5: Quotex and Pocket Option instrument/feed investigation.

Phase 6: GitHub indicator and backtesting libraries.

Phase 7: Reddit strategy research.

Phase 8: Provider health monitoring and multi-source validation.

13. Final Acceptance Criteria

A provider is approved only when:

- Its endpoint is verified.
- Free access is confirmed.
- Intended application usage is permitted.
- Rate limits are documented.
- Data format is understood.
- Timestamp accuracy is checked.
- Failure handling is implemented.
- The source is clearly identified in the app.


Device alerts are opt-in and require browser notification permission. Signal alerts are gated to fresh Binance Spot WebSocket data and are not emitted from Coinbase REST snapshots. Alerts are research notices, not broker prices or trade instructions.

Cloudflare Worker exposes /health and /telegram-alert. Configure TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID and ALLOWED_TELEGRAM_USER_IDS as protected Worker secrets/variables, plus ALLOWED_ORIGINS. The Worker verifies Telegram Mini App initData HMAC, auth age, exact allowed origin and Telegram user allowlist. No alert API key is placed in the frontend.


13. Current Implemented Research Engines

- Strategy Lab compares trend continuation, momentum confirmation and volume breakout rules on completed Binance Spot candles.
- Market Intelligence computes EMA, RSI, MACD line, ATR, volatility, support/resistance and candle-pattern heuristics.
- ICT/SMC diagnostics identify candle-derived BOS/CHoCH candidates, swing levels, liquidity-sweep candidates, fair-value-gap candidates and displacement candles.
- Pair suitability ranking combines the scanner's rule score, suitability score, 24-hour quote-volume tier and ATR volatility tier. Completed-candle price-action diagnostics add a small bonus only when their CALL/PUT direction agrees with the scanner row; opposing evidence applies a penalty, neutral evidence adds neither, and WAIT rows stay unranked.
- Entry timing monitor labels monitoring, checkpoint, final-check and first-five-second observation phases.

All these engines operate on supported public Spot candle data. Their scores and labels are research heuristics, not calibrated probabilities, broker quotes, institutional order-flow evidence or proof of profitability. The live entry timing helper requires a fresh verified LIVE stream and does not authorize an entry on REST snapshots.

Current broker-feed status remains NOT VERIFIED. Quotex/Pocket Option regular and OTC instruments must remain unavailable until their exact feeds are independently verified.


14. Current signal quality and pre-advance modules

- Pre-advance model evaluates completed candle EMA alignment, momentum, RSI zone and relative volume. It returns a direction label and heuristic score, not a probability.
- Signal quality gates require a fresh Binance LIVE stream, at least 40 completed candles, the checkpoint/final-check/entry observation phase and the user's minimum model score.
- The multi-timeframe scanner evaluates completed Binance Spot candles across 1m, 5m, 15m, 1h, 4h and 1d. It ranks spot-market research conditions and does not validate a broker quote.
- Alerts Centre shows locally recorded qualifying events. Device notifications require permission and an active Mini App session; background notification delivery is not guaranteed.


15. Timing and quality safeguards

Pre-advance EMA50 requires at least 50 valid completed candles. Relative volume is measured against the preceding 20 completed candles. A zero-movement RSI lookback is treated as neutral. Entry timing rejects future and expired candle windows, with an observation window strictly shorter than five seconds. Binary expiry values are limited to 1, 2, 3, 5 and 10 minutes. Displayed model scores are confluence scores, not calibrated win probabilities.


16. Advanced price-action diagnostics

Pattern, support/resistance, breakout and possible fakeout labels are calculated from completed Binance Spot OHLCV candles. Invalid OHLC geometry, explicitly open candles and candles with a future close timestamp are excluded. ATR supplies a tolerance band; relative volume compares the latest completed candle with the prior 20 completed candles. A volume-backed breakout remains a candidate, not confirmed continuation; later retest/continuation validation is not yet implemented. The optional price-action score is a heuristic ranking input only and is not a calibrated probability or broker-feed confirmation.


17. Broker-feed verification research (reviewed 25 December 2026)

Official broker documentation reviewed:
- Quotex Service Agreement defines its asset rate as determined by the company using information from central banks, trading floors and liquidity providers, and defines the quote flow as quotes displayed in its Trading Terminal. It does not provide a public developer API specification in the reviewed document: https://quotex.com/documents/en/Service_Agreement_QTX.pdf
- Pocket Option Public Offer describes its own paid quotation sources and states that other companies' quotes cannot be taken into account when considering disputes. It also describes its terminal's price calculation and execution model: https://pocketoption.com/en/public-offer

Independent data-vendor research (not broker APIs or broker endorsements):
- OTCharts advertises read-only Quotex and Pocket Option market-data books with its own API keys. Its published free tier is limited to one selected book, five instruments, 200 requests in the first month and no live streaming; live streams start on a paid tier. The vendor explicitly says it is not affiliated with either broker: https://otcharts.com/quotex-api and https://otcharts.com/pocket-option-api
- OTCFeed advertises platform-specific OTC candles and forming-candle streams. Its published free tier is 15 minutes delayed, three days of history, five pairs per day and 50 requests per day; live streams are on a paid tier. It explicitly says it is independent and not affiliated with Pocket Option: https://otcfeed.com/pocket-option-api

Decision:
- These vendors are independent data intermediaries, not official Quotex/Pocket Option APIs. Their product claims have not been independently matched against a logged-in broker terminal for every symbol, candle boundary, payout or quote.
- Delayed free-tier data cannot qualify a live binary entry. No third-party feed is enabled as LIVE in this app.
- Do not import vendor symbol lists into the selectable live market catalogue until the user has configured an approved key, the vendor's current plan and usage terms have been checked, and each instrument has passed timestamp/OHLC/price comparison against the corresponding broker terminal.
- Keep Quotex regular/OTC and Pocket Option regular/OTC as separate books. Never map one broker's symbol IDs or candles to the other.
- Until those checks are completed, broker feed status remains NOT VERIFIED and broker-specific CALL/PUT entry alerts remain blocked. Binance/Coinbase spot data is reference research only.

18. Calibration and expiry research safeguards

- The score calibration engine sorts historical outcomes chronologically, excludes draws from directional hit-rate denominators, separates earlier training observations from a later holdout and publishes score-bucket hit rates only when the minimum sample is met.
- Calibration results are empirical historical holdout rates, not forward probabilities. A 95% Wilson interval is displayed for qualified score buckets. Insufficient sample sizes produce no calibrated rate.
- The expiry optimizer selects a strategy/expiry combination on an earlier candle segment and evaluates only that selected combination on a later holdout segment. Compatible expiries depend on the selected candle timeframe.
- Current candle feeds do not contain broker tick-level entry prices. Therefore the app does not claim to optimize intrabar entry delay; its backtests use the next candle open and exact expiry candle close.
- These historical evaluations use Binance Spot reference candles until a broker-specific feed has been verified. They do not model broker payout, spread, fees, latency or execution.


19. Open-source broker adapter research (25 December 2026)

- Quotex candidate: cleitonleonel/pyquotex (MIT, Python >=3.12) provides an unofficial WebSocket client and candle/history helpers. The user's referenced usmanch96/quotex-historical-data repository is MIT and contains a patched PyQuotex historical downloader with candle-gap validation. These libraries require a server-side broker login/session and may be disrupted by undocumented protocol or login-challenge changes.
- Pocket Option candidate: ALSHAWAFI/pocket-option-api (MIT) provides an async Socket.IO client, typed asset and price events, candle-related events, reconnection and heartbeat support. It requires a session ID and user ID. Its README explicitly says the protocol is undocumented and may change without notice.
- The older Sudip-T/pocketoption-api wrapper was evaluated but is not the preferred Pocket Option adapter.
- These are unofficial open-source clients, not official broker APIs. Their existence does not prove feed accuracy, full instrument coverage or continuous availability.
- Implementation decision: create a separate read-only Python FastAPI gateway because the existing Cloudflare Worker is a static/JS Worker and cannot host these Python socket libraries as-is. Only allowlisted catalogue, candle and live-price methods may be exposed; all order/account/trade methods remain excluded.
- Keep Quotex regular/OTC and Pocket Option regular/OTC books separate. Do not hardcode fallback symbols or assume symbol IDs are portable. Only show provider-returned instruments.
- Credentials must be server-side environment secrets; never place passwords, session IDs, cookies or API keys in the frontend, Git history or chat.
- Broker feed status remains NOT VERIFIED until authentication, dynamic catalogue, OHLC/time alignment, freshness, reconnect handling and direct comparison against the matching broker terminal all pass. Until then broker-specific signal/entry gates remain blocked.
- See BROKER_FEED_ADAPTER_PLAN.md for the implementation sequence and acceptance gates.
