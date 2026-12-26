# SUPER ONE X — Current Architecture

## Product scope

SUPER ONE X is an existing, free-first Telegram Mini App for independent Forex market intelligence.

- Forex currency pairs only, limited to symbols actually returned by the provider.
- Visible signal labels: BUY / SELL / WAIT.
- No crypto, Binance, Coinbase, stocks, indices, metals, commodities or OTC instruments.
- No Quotex or Pocket Option dependency.
- No broker login and no trade execution.
- No synthetic or fabricated prices.

## Live data architecture

Primary integrated source: BiQuote public Forex API and SignalR stream.

- REST catalogue: `/api/active` and `/api/symbols?type=Forex&quotedWithinDays=7`.
- Latest quote: `/api/{symbol}?allowStale=false` for strict freshness checks.
- Historical candles: `/api/{symbol}/ohlc?interval=1m&limit=200`.
- Live tick hub: `/hubs/tick`, event `ReceiveTick`, method `Subscribe([symbol])`.
- Closed-candle event: `ReceiveCandle`, method `SubscribeCandles([symbol], interval)`.
- Supported intervals: 1m, 5m, 15m, 30m, 1h, 4h, 1d.

BiQuote quotes are indicative third-party MT5-derived prices. They can be delayed, interrupted, incomplete or wrong, and may differ from any broker. Display source attribution. A successful socket connection is not proof of live data; only fresh, valid ticks activate LIVE status. REST history is a snapshot and never simulates a live stream.

## Application modules

- Mobile-first Telegram Mini App UI.
- Forex-only instrument catalogue and selector.
- Large live candlestick chart and current price.
- Tick-to-candle updates and closed-candle handling.
- Provider health, freshness and stale-feed detection.
- BUY / SELL / WAIT signal engine.
- Entry timing and next-candle research.
- Multi-timeframe analysis and pair scanner.
- Strategy lab, historical backtesting and paper tracking.
- Signal history, notifications and Telegram alerts.

## Signal integrity

- Only provider-listed six-letter ISO currency pairs are accepted.
- Reject non-Forex symbols, invalid OHLC, stale/future ticks and mismatched candle identity.
- Use provider mid price for FX; FX volume may be zero, so tick volume is not real traded volume.
- Require fresh ticks, sufficient completed candles, valid candle boundaries, supported timeframe data and signal-quality checks.
- Stale, disconnected, closed-market, missing or conflicting data forces WAIT.
- Scores are technical confluence scores, not calibrated win probabilities.
- No accuracy or profit is guaranteed.

## Open-source and data-source policy

Evaluate GitHub code one project at a time. Check repository license, maintenance, dependency security and the separate license/terms of the underlying market data. A code license does not grant rights to redistribute market data.

Approved roles documented in `DATA_SOURCES.md`:
- BiQuote: integrated indicative live Forex candidate.
- Dukascopy Node: historical research only, subject to data terms.
- Twelve Data: not used to display public data under its free personal-use tier.
- Unofficial TradingView WebSocket scrapers: not deployed or redistributed.

Do not blindly copy complete repositories or introduce undocumented/paid dependencies.

## Deployment

- Frontend: HTML, CSS, JavaScript, Vite, Lightweight Charts.
- Hosting: Cloudflare Worker serves the built Mini App and Telegram alert endpoint.
- Secrets remain in protected deployment settings, never in frontend code.
- Repository: `santhoshkumar68142-glitch/SUPER_ONE_X_MINI_APP`.
- Development branch only; do not change `main`.

## Acceptance checks

The app is not production-verified until live ticks, price timestamps, candle boundaries, reconnects, stale handling, pair switching, supported intervals, BUY/SELL/WAIT display, alerts and the deployed Telegram Mini App are tested end to end. If any feed check fails, show WAIT / UNAVAILABLE rather than fabricated values.
