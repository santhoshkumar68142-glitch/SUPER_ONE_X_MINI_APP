# Current scope lock: Forex only

The active application must expose only Forex currency pairs returned by the selected Quotex DEMO or Pocket Option DEMO provider. Public crypto exchange feeds (including Binance and Coinbase), stocks, commodities and indices are disabled in the application path. Home layout priority is a large selected-pair candle chart followed by the live pre-advance signal and entry-timing panel. Broker feed status remains unverified until terminal comparison; never infer live status from a catalogue or candle-history response.

SUPER_ONE_X_MINI_APP — Architecture

1. Project Vision

SUPER_ONE_X is a free-first, mobile-first Telegram Mini App for binary market intelligence.

The platform combines verified market data, technical analysis, pre-candle predictions, live candle monitoring, entry timing, research, and historical strategy testing in one application.

2. Supported Binary Platforms

- Quotex
- Pocket Option

The application provides market analysis only. It does not execute broker trades.

Regular and OTC instruments must be displayed only when a verified data source supports them.

3. Application Pages

1. Home Dashboard
2. Live Signals
3. Pre-Advance Signals
4. Live Candle Analysis
5. Entry Timing
6. Multi-Timeframe Analysis
7. Pair Scanner
8. Candle Pattern Scanner
9. Technical Indicators
10. Support and Resistance
11. Volatility Scanner
12. AI Market Analysis
13. Strategy Lab
14. Backtesting
15. Paper Trading
16. Signal History
17. Performance Analytics
18. GitHub Research
19. Reddit Research
20. Notifications and Settings
21. Data Provider Status

Each module must have a separate mobile-friendly page.

4. Timeframes

Target timeframes:

- 1 minute
- 2 minutes
- 3 minutes
- 5 minutes
- 10 minutes
- 15 minutes
- 30 minutes
- 1 hour
- 4 hours
- 1 day

Only enable timeframes supported by reliable source data or correctly aggregated candles.

5. Signal Engine

Possible signal outputs:

- CALL
- PUT
- WAIT

Analysis inputs:

- Open, High, Low, Close and Volume
- RSI
- MACD
- EMA and SMA
- Bollinger Bands
- ATR and volatility
- Candle patterns
- Support and resistance
- Trend and momentum
- Multi-timeframe confirmation
- Market data freshness

Signals must include:

- Instrument
- Market and provider
- Selected timeframe
- Signal direction
- Signal generation time
- Suggested entry window
- Expiry
- Confidence estimate
- Supporting indicators
- Invalidation conditions
- Feed status

Confidence must be calibrated using historical testing. Never invent probability values.

6. Pre-Candle and Live Entry Intelligence

The engine should monitor the current candle continuously.

Before candle close, it evaluates the probability of the next candle moving upward or downward.

It should identify:

- Pre-candle checkpoint
- Possible next-candle direction
- Suitable entry window
- Remaining candle time
- Signal changes
- Signal invalidation
- Expiry suitability

If evidence is weak or contradictory, display WAIT.

Never promise that the next candle will move in a particular direction.

7. Data Source Architecture

Potential sources to investigate:

- Binance public market data
- Coinbase public market data
- Other verified free market-data APIs
- Quotex instrument and data sources
- Pocket Option instrument and data sources
- GitHub open-source projects
- Reddit community research

Each provider must have a separate adapter.

Normalize supported data into a common candle format.

Never mix different providers' candles without identifying the source.

Show LIVE, DELAYED or UNAVAILABLE status.

8. Backend Architecture

Planned backend:

- Cloudflare Workers
- Provider adapters
- Data normalization
- Signal engine
- Candle aggregation
- Signal validation
- Historical data storage where free storage is available
- API endpoints for the frontend

API secrets must never be placed in public frontend code.

9. Frontend Architecture

- HTML
- CSS
- JavaScript
- Vite
- Lightweight Charts

Requirements:

- Mobile-first interface
- Separate pages
- Responsive charts
- Fast navigation
- Touch-friendly controls
- Dark interface with neon accents
- Clear data-source indicators

10. Research and Strategy Lab

GitHub:

- Find useful open-source projects.
- Inspect licences and dependencies.
- Test indicator and scanner implementations.
- Adapt suitable code.

Reddit:

- Collect strategy ideas and trader experiences.
- Identify recurring analysis methods.
- Treat community claims as unverified.
- Test strategies using historical data.

11. Backtesting and Paper Trading

Required features:

- Historical candle testing
- Entry and expiry simulation
- Win/loss tracking
- Drawdown analysis
- Signal accuracy
- Results by timeframe
- Results by instrument
- Strategy comparison

Include realistic payout assumptions and avoid look-ahead bias.

12. Free-First Development Policy

- Prefer free and open-source tools.
- Prefer public APIs without paid subscriptions.
- Respect free-tier rate limits.
- Do not bypass provider restrictions.
- Do not introduce hidden paid dependencies.
- Mark unavailable features honestly.

13. Security and Reliability

- Never expose API secrets.
- Validate incoming market data.
- Detect stale or missing candles.
- Handle provider failures.
- Prevent duplicate signals.
- Record signal timestamps.
- Keep provider attribution visible.

14. Development Roadmap

Phase 1 — Architecture and research

Phase 2 — Verify free data sources

Phase 3 — Live market data integration

Phase 4 — Live candle charts

Phase 5 — Signal engine

Phase 6 — Pre-candle entry intelligence

Phase 7 — Multi-timeframe analysis

Phase 8 — Pair scanner and advanced indicators

Phase 9 — Backtesting and paper trading

Phase 10 — Telegram alerts

Phase 11 — Testing and deployment

15. Acceptance Criteria

The application is not considered ready until:

- Live data is verified.
- Candle timestamps and OHLC values are correct.
- Timeframes are correctly aligned.
- Signals use only available historical/current information.
- WAIT is displayed when data is insufficient.
- Entry windows and expiry are clearly distinguished.
- Backtesting avoids future-data leakage.
- Mobile pages work correctly.
- Provider failures are handled safely.
- No feature falsely claims live support.


16. Open-source broker feed gateway (planned)

The browser Mini App must not connect directly with broker credentials. A separate Python FastAPI service will host the read-only PyQuotex (Quotex) and Pocket Trader (Pocket Option) adapters and expose a normalized broker feed contract over authenticated HTTPS/WebSocket. The existing Cloudflare Worker remains the static-app and Telegram-alert host. Provider-specific catalogues and symbols remain isolated by broker and regular/OTC book. No adapter may expose trade execution methods. Broker sources remain NOT VERIFIED until the acceptance gates in BROKER_FEED_ADAPTER_PLAN.md pass.


## Binary-only signal data policy

The Mini App selects only Quotex DEMO or Pocket Option DEMO as broker data sources. Public spot exchange feeds are not valid substitutes for broker prices and are excluded from binary signal generation. Catalogue and candle previews remain NOT_VERIFIED until terminal-side comparison establishes instrument identity, book, timestamp alignment, OHLC integrity, freshness and reconnect behavior. The signal engine must remain WAIT while this verification gate is closed.
