# Forex-only market-data plan

## Active scope

SUPER ONE X uses only Forex currency pairs returned by the approved Forex data source. The UI, catalogue, chart, scanner, MTF engine, signal engine, backtests and alerts must exclude crypto, Binance, Coinbase, stocks, indices, metals, commodities and OTC symbols.

The app uses BUY / SELL / WAIT as its visible directional labels. A stale or unavailable feed must return WAIT.

## Primary live data candidate: BiQuote

Website: https://biquote.io/

Documentation currently advertises:
- REST latest tick: `GET /api/{symbol}`
- REST catalogue: `GET /api/active`, `GET /api/symbols`
- REST OHLC: `GET /api/{symbol}/ohlc?interval=1m&limit=100`
- SignalR stream: `https://biquote.io/hubs/tick`
- Event: `ReceiveTick`
- Subscribe invocation: `Subscribe([symbols])`
- Seven candle intervals: 1m, 5m, 15m, 30m, 1h, 4h and 1d
- No key or signup is required; current published REST limit is 15,000 requests/minute/IP.

Terms: https://biquote.io/terms.html

The provider terms allow use and display inside a product, including dashboards and bots. They prohibit reselling or redistributing the raw feed through a separate public API or bulk data product. They describe the data as indicative and potentially delayed, interrupted, incomplete or wrong, with no uptime SLA. Add the visible attribution “Market data by BiQuote”. Terms and quotas can change.

**Important:** a fresh SignalR tick means the provider stream is updating; it does not prove the quote is equal to Quotex, Pocket Option or another broker. Do not label the feed as broker-native, exchange-official or guaranteed tradable.

## Data normalization

Every candle must normalize to:
- provider, instrument, timeframe
- timestamp (UTC milliseconds) and chart time (UTC seconds)
- open, high, low, close, volume
- closeTime, closed, receivedAt

Reject:
- non-Forex symbols or malformed symbols
- non-positive prices
- invalid OHLC geometry
- duplicate or out-of-order timestamps
- future timestamps
- stale live ticks
- candles whose symbol/timeframe does not match the current selection

The current implementation should continue to mark provider status honestly: LIVE INDICATIVE, SNAPSHOT, STALE, UNAVAILABLE or ERROR. Never use REST history to simulate a live stream.

## Optional sources under evaluation

### Dukascopy historical data

- Project: https://github.com/Leo4815162342/dukascopy-node
- Open-source Node.js downloader for historical ticks and OHLC candles.
- Intended use: backtesting, historical validation and offline research.
- Not an approved real-time streaming source for live entry timing.
- Check current license and original data terms before redistributing stored data.

### SiftingIO

- Website: https://sifting.io/free-market-data-api
- Advertises a free Forex tier with REST and WebSocket, one WebSocket connection, five symbol subscriptions and 10,000 REST calls/month.
- Requires account/key.
- Optional secondary live-source candidate only after coverage, actual quote freshness, current free limits and redistribution terms are verified.

### Twelve Data

- Website: https://twelvedata.com/forex
- Advertises free Forex rates and historical data with published daily request limits.
- Candidate for historical/reference validation; do not assume free-tier streaming or public redistribution is included.
- Check current endpoint access and terms before integration.

## Open-source research policy

GitHub can provide indicator implementations, chart components, backtesting engines, data normalization and test fixtures. For every project:
1. Check license and attribution requirements.
2. Check maintenance, releases and issue activity.
3. Review dependencies and security.
4. Verify data source and rate limits.
5. Add tests before integrating.
6. Keep source attribution and license notices.
7. Do not copy a complete app blindly.

## Signal quality safeguards

BUY/SELL can be displayed only when:
- a live provider tick was received recently
- candle history is valid and has enough completed candles
- candle timestamps and boundaries are consistent
- 1m/5m/15m/1h/4h/1d analysis is available and aligned
- the model score passes the user-selected threshold
- the pre-entry timing phase is valid

Otherwise show WAIT. Scores are technical confluence scores, not calibrated win probabilities. Historical backtests must use chronological train/holdout separation and must not be presented as guaranteed future performance.

## Release acceptance

Before calling the app live or complete:
- Confirm the active Forex catalogue contains only real provider-returned six-letter currency pairs.
- Confirm a selected pair receives fresh tick events.
- Compare REST OHLC candles with the chart's candle boundaries.
- Verify tick-to-candle updates, reconnects, stale detection and symbol switching.
- Verify no crypto or unrelated market request is made by the frontend or scanner.
- Verify BUY/SELL/WAIT displays consistently across Home, Signals, Scanner, MTF, History and Telegram alerts.
- Run all automated tests and the production build.
- Open the deployed Telegram Mini App and repeat the checks on the deployed version.
