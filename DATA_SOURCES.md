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

Optional Cloudflare Worker exposes /health and protected /telegram-alert. Configure TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID and ALERT_API_KEY as secrets and ALLOWED_ORIGINS as a comma-separated variable. Never put ALERT_API_KEY in a public frontend bundle.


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
