# SUPER ONE X — Private Forex Intelligence Mini App

A private Telegram Mini App for live Forex market-data monitoring, BUY / SELL / WAIT research signals, candle analysis and paper validation.

## Scope

- Forex currency pairs only.
- BUY / SELL / WAIT labels.
- Live indicative Forex ticks, candle chart, price and candle countdown.
- Strict multi-indicator and multi-timeframe signal filters.
- Scanner, ICT/SMC diagnostics, strategy lab, backtesting, paper history and alerts.
- No MT5 app/account/login, no Quotex/Pocket Option, no broker order execution.
- Crypto, Binance, stocks, indices, metals, commodities and OTC are excluded.

## Data provider

SiftingIO Forex API: https://sifting.io/product/forex

The source provides aggregated indicative FX bid/ask quotes, WebSocket updates and historical OHLCV. It is not broker-specific pricing. The Cloudflare Worker keeps SIFTINGIO_API_KEY private and restricts data endpoints to the authorized Telegram user ID.

Important: SiftingIO Free is for individual/internal, non-commercial use, with 10,000 REST calls/month, 60 requests/minute, one WebSocket connection and five symbol subscriptions. Keep this Mini App private to the authorized account on the Free plan. Do not share market data publicly unless an eligible customer-facing plan is obtained.

## Timeframes

1m, 5m, 15m, 30m, 1h and 1d. The 4h option has been removed because it is not a documented SiftingIO Forex bar interval.

## Signal quality

The engine uses completed candles and strict EMA 9/21/50/100, RSI, ADX, ATR/volatility and candle-quality filters. Multi-timeframe agreement and a fresh live tick are required before BUY/SELL. The 80–90% goal is a validation target, not a promise. Model scores are not calibrated win probabilities; use chronological holdout and forward paper results.

## Setup

1. Create a SiftingIO account and generate a Forex API key: https://sifting.io/
2. In the Cloudflare Worker dashboard, add secret SIFTINGIO_API_KEY with that key.
3. Keep TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID and ALLOWED_TELEGRAM_USER_IDS as protected Worker secrets.
4. Open the Telegram Mini App from the configured bot.
5. Check the data-source status and wait for a fresh live tick before expecting a directional signal.

Never paste API keys into chat or frontend files.

## Development

- Repository: santhoshkumar68142-glitch/SUPER_ONE_X_MINI_APP
- Branch: development
- Tests: npm test
- Build: npm run build
- Production verification: npm run verify:build

A successful build does not prove that the external provider key, WebSocket or live ticks are working. Verify those in the deployed Telegram Mini App.
