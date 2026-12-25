SUPER_ONE_X_MINI_APP

Advanced All-in-One Binary Trading Intelligence Platform

SUPER_ONE_X is a mobile-first Telegram Mini App designed for binary market analysis and trading intelligence.

Core Modules

- Live Market Dashboard
- Quotex and Pocket Option Market Catalogue
- Pre-Advance CALL / PUT / WAIT Signals
- Live Candle Monitoring
- Multi-Timeframe Analysis
- Entry Timing and Expiry Analysis
- Multi-Asset Scanner
- Technical Indicators and Candle Patterns
- Market Trend and Volatility Analysis
- Strategy Builder
- Historical Backtesting
- Paper Trading
- Signal History and Performance Analytics
- Telegram Alerts
- GitHub and Reddit Strategy Research

Data Sources

- Binance Public Market Data
- Other verified free market-data providers
- Verified Quotex and Pocket Option instrument feeds
- Open-source GitHub projects
- Reddit trading research

Development Principles

- Free tools and free data sources wherever possible
- Mobile-first responsive design
- Separate pages for each major module
- No fabricated live data or signals
- Clear LIVE, DELAYED and UNAVAILABLE feed status
- Historical testing before strategy performance claims
- No automatic broker trade execution

Technology

- HTML, CSS and JavaScript
- Lightweight Charts
- Vite
- Cloudflare Workers (planned backend)

Disclaimer

Signals are experimental analysis estimates. They do not guarantee accuracy or profitability.


Development additions

- Opt-in device notification preferences and alert history.
- Alerts gated to fresh LIVE Binance WebSocket data.
- Technical diagnostics: EMA 9/21/50, RSI 14, MACD line, ATR 14, volatility, support/resistance, candle-pattern heuristics and swing structure.
- Optional Cloudflare Worker Telegram endpoint. Configure TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ALERT_API_KEY and ALLOWED_ORIGINS as Worker secrets/vars. Never commit secrets. A trusted server-side caller is required; do not expose ALERT_API_KEY in frontend code.


Latest research modules

- ICT/SMC candle-structure diagnostics: BOS/CHoCH candidates, liquidity-sweep candidates, FVG candidates and displacement zones.
- Pair suitability ranking with transparent trend, liquidity and volatility components.
- Live entry timing validation with monitoring/checkpoint/final-check/entry-window states.
- Binary expiry selection remains separate from chart timeframe.
- Strategy Lab compares trend, momentum and breakout rules on completed historical candles.

Limitations: Binance Spot and Coinbase Exchange data are crypto spot references, not Quotex/Pocket Option broker quotes. ICT/SMC outputs are candle-only heuristics. No OTC, Forex, stock, commodity or index feed is claimed as integrated. No live entry is allowed from a REST snapshot.\n\nCI validates unit tests, JavaScript syntax and the Vite production bundle on the development branch.
