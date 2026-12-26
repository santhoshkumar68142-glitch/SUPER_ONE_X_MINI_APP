# Forex-only market-data plan

## Active scope

SUPER ONE X uses only real Forex currency pairs returned by an approved provider. The UI, catalogue, chart, scanner, MTF engine, signal engine, backtests and alerts must exclude crypto, Binance, Coinbase, stocks, indices, metals, commodities and OTC symbols.

Visible signal labels are BUY / SELL / WAIT. A stale, unavailable or unverified feed must return WAIT.

## Primary live source: BiQuote

Website and documentation:
- https://biquote.io/
- https://biquote.io/docs/
- Health: https://biquote.io/health

The public API documents:
- REST latest quote: GET /api/{symbol}
- REST active catalogue: GET /api/active
- Forex-filtered catalogue: GET /api/symbols?type=Forex&quotedWithinDays=7
- REST OHLC: GET /api/{symbol}/ohlc?interval=1m&limit=200
- SignalR: https://biquote.io/hubs/tick
- Tick event: ReceiveTick; subscribe with Subscribe([symbol])
- Closed-candle event: ReceiveCandle; subscribe with SubscribeCandles([symbol], interval)
- Supported candle intervals: 1m, 5m, 15m, 30m, 1h, 4h, 1d.

No API key or signup is required for documented read endpoints. SignalR pushes updates without REST polling. The feed is indicative third-party MT5-derived data, not broker-native or exchange-official pricing. It can be delayed, interrupted, incomplete or wrong, and has no uptime SLA. Display source attribution and continuously check marketState, stale, quoteAgeSeconds, timestamps and candle integrity.

BiQuote's docs note that FX last and volume may be zero; use mid (or bid/ask midpoint) as the price. Tick timestamps are UTC seconds. OHLC openTime is UTC and the current open bar is marked isOpen=true. Backfilled candles may use a different upstream price basis and should be marked separately.

## Source evaluation and permitted roles

### Dukascopy Node — historical research only

Project: https://github.com/Leo4815162342/dukascopy-node

The Node package downloads historical tick and candle datasets. Its source-code license is MIT, but that does not automatically grant rights to redistribute the underlying market data. Use it only in a controlled backend research/backtest workflow after checking Dukascopy's current data terms. It is not a browser live-stream adapter and must not be represented as the Mini App's live feed.

### Twelve Data — optional private testing only

Website: https://twelvedata.com/forex
Pricing: https://twelvedata.com/pricing

The free Basic plan advertises 800 API credits/day and limited trial WebSocket access. The provider's pricing page says individual Basic usage is personal/internal and data must not be shown outside the account owner or their organization. Therefore do not use the free Basic plan to serve live prices to Telegram Mini App users. Reconsider only if an appropriate commercial/public-display license is obtained.

### TradingView WebSocket scraper — do not integrate into the public app

Project: https://github.com/Tekyyy/tvscraper

The project describes itself as an unofficial TradingView WebSocket client and explicitly warns that TradingView terms restrict automated access and prohibit redistribution of market data. It may be reviewed as a private technical research reference, but do not deploy it as a shared Mini App data source or redistribute its feed.

### Other GitHub projects

GitHub indicator, chart, backtesting and data-normalization libraries may be evaluated individually. Check code license, maintenance, dependencies, security and the underlying data provider's separate license. A permissive code license does not grant rights to redistribute market data.

## Data normalization and validation

Every candle should carry:
- provider, instrument, timeframe
- UTC timestamp in milliseconds and chart time in seconds
- open, high, low, close, volume
- closeTime, closed, receivedAt, and backfilled state when known

Reject:
- non-Forex symbols or malformed symbols
- non-positive prices or invalid OHLC geometry
- duplicate/out-of-order timestamps
- future timestamps
- stale ticks or marketState=closed
- candles whose symbol/timeframe does not match the current selection

Do not treat a successful SignalR connection as proof of live prices. Only a fresh, valid tick should activate LIVE status. REST history is a snapshot and must never be used to simulate a live stream. On disconnect, stale data must force WAIT.

## Signal quality safeguards

BUY/SELL can be displayed only when:
- a fresh live provider tick has been received
- candle history is valid and has enough completed candles
- candle timestamps and boundaries are consistent
- supported multi-timeframe analysis is available and aligned
- the model score passes the configured threshold
- pre-entry timing is valid

Otherwise show WAIT. Scores are technical confluence scores, not calibrated win probabilities. Backtests must use chronological train/holdout separation and must not be presented as guaranteed future performance.

## Release acceptance

- Confirm the live catalogue contains only actual provider-returned six-letter Forex pairs.
- Confirm selected pairs receive fresh tick events and correct mid/bid/ask values.
- Compare REST OHLC with live chart candle boundaries.
- Verify tick-to-candle updates, reconnects, stale detection and symbol switching.
- Ensure only provider-supported timeframes are selectable.
- Verify no crypto or unrelated market request is made by the frontend or scanner.
- Verify BUY/SELL/WAIT consistently across Home, Signals, Scanner, MTF, History and Telegram alerts.
- Run automated tests and production build.
- Open the deployed Telegram Mini App and repeat checks on the deployed version.

## Development

- Repository: santhoshkumar68142-glitch/SUPER_ONE_X_MINI_APP
- Work on development branch only.
- Build: npm run build
- Tests: npm test
- Build verification: npm run verify:build
