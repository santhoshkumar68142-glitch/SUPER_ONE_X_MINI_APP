# SUPER ONE X — Forex Market Intelligence

SUPER ONE X is an existing Telegram Mini App being updated in place as a **Forex-only market-data and signal research platform**.

## Product scope

- Forex currency pairs only: majors and supported crosses returned by the active data source.
- BUY / SELL / WAIT labels. CALL and PUT are not used in the user interface.
- Large live candle chart, current price, OHLC values and candle countdown.
- Pre-next-candle analysis with entry timing, multi-timeframe checks and a model score.
- Scanner, candle diagnostics, strategy research, historical backtesting, paper history and alerts.
- No broker login, no Quotex or Pocket Option dependency, no broker order execution.
- Crypto, Binance, Coinbase, stocks, indices, metals, commodities and OTC instruments are excluded from the active app.

## Market-data architecture

Primary candidate integrated in the frontend: **BiQuote public Forex API and SignalR tick stream**.

- REST catalogue: `/api/active` and `/api/symbols`.
- Latest quote: `/api/{symbol}`.
- Historical OHLC: `/api/{symbol}/ohlc?interval=1m&limit=200`.
- Live ticks: SignalR hub at `/hubs/tick`, event `ReceiveTick`, subscription method `Subscribe`.
- No API key or signup is required according to the provider's current documentation.
- The feed is third-party, indicative aggregated third-party market data. It is not Quotex/Pocket Option terminal data, not an official exchange benchmark, and can be delayed, interrupted, incomplete or different from a broker's quote.
- The provider's terms permit use and display inside an app but prohibit reselling or redistributing the raw feed through a separate public API. A visible source credit is appreciated.
- The free service has no uptime SLA. Feed health, timestamps, candle structure and reconnect status must be checked continuously.

Provider documentation and terms:
- https://biquote.io/
- https://biquote.io/terms.html

## Signal rules and safeguards

- The UI displays BUY, SELL or WAIT.
- Internal direction constants may remain CALL/PUT for legacy calculation compatibility; they are translated to BUY/SELL before display.
- Signal engine requires a fresh live tick stream, at least 50 completed candles, a valid review phase, a minimum model score and aligned multi-timeframe Forex analysis.
- A REST snapshot alone never activates a live signal.
- Stale, invalid, missing or conflicting data forces WAIT.
- Model scores are confluence scores, not calibrated win probabilities. No accuracy, profit or outcome is guaranteed.
- Indicative Forex prices may differ from any binary broker, especially OTC books. The app does not claim broker-specific entry prices.

## Open-source and free-data research

- BiQuote: current primary live-feed integration; verify current endpoint behavior and terms before every production release.
- Dukascopy Node: https://github.com/Leo4815162342/dukascopy-node — open-source historical tick/candle downloader for research and backtesting; do not treat it as a live stream.
- SiftingIO: https://sifting.io/free-market-data-api — optional free Forex WebSocket candidate; account/key, coverage and redistribution terms must be checked before integration.
- Twelve Data: https://twelvedata.com/forex — historical and rate API candidate; free-tier limits and streaming permissions must be checked before integration.
- GitHub repositories are research inputs only. Check license, maintenance, dependencies, security and data-source permissions before reusing code. Do not blindly copy complete projects.

## Current implementation status

The frontend has an independent BiQuote Forex adapter, a Forex-only catalogue filter, REST OHLC normalization, SignalR tick subscription, tick-to-candle updates, reconnect handling, stale-feed gating and Forex-only scanner logic. The visible signal labels are BUY / SELL / WAIT.

**Not yet independently verified in a running Telegram session:** the provider's live connection, actual payload schema for every active symbol/timeframe, live candle boundary alignment, end-to-end signal behavior and deployed Worker release. Until those checks pass, do not claim that the app is production-ready. If the feed cannot be validated, the app must remain WAIT / UNAVAILABLE rather than fabricate data.

## Development

- Repository: `santhoshkumar68142-glitch/SUPER_ONE_X_MINI_APP`
- Active development branch: `development`
- Do not merge to `main` unless the owner explicitly asks.
- Build: `npm run build`
- Tests: `npm test`
- Build verification: `npm run verify:build`

The Telegram Worker remains a separate notification/deployment component. Keep bot tokens and API credentials in protected environment secrets; never place them in frontend code or public files.
