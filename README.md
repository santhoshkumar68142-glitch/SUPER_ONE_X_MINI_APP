# SUPER_ONE_X Mini App

Mobile-first Telegram Mini App for binary-market research and signal intelligence. Development is ongoing.

## Implemented modules

- Binance Spot crypto market catalogue, REST candle history and WebSocket candle updates.
- Coinbase Exchange product catalogue and REST candle snapshots. Coinbase is not labelled LIVE by this app.
- Live candle chart, OHLC display and candle countdown.
- Rule-based CALL / PUT / WAIT analysis using completed candles.
- Pre-advance next-candle direction model with transparent factor checks.
- Strict signal quality gates: fresh Binance LIVE stream, minimum completed history, review timing window and configurable minimum model score.
- Multi-pair scanner and multi-timeframe consensus scanner using supported Binance Spot intervals.
- Market Intelligence: EMA, RSI, MACD line, ATR, volatility, support/resistance and candle-pattern heuristics.
- ICT/SMC candle-derived diagnostics: BOS/CHoCH candidates, liquidity-sweep candidates, FVG candidates and displacement zones.
- Direction-aware pair suitability ranking and entry timing diagnostics. Advanced price-action evidence boosts aligned CALL/PUT research rows, penalizes opposing evidence, and leaves WAIT rows unranked.
- Strategy Lab, historical backtesting, paper signal history and performance summaries.
- Alerts Centre and opt-in device notifications.

## Data integrity

Binance Spot and Coinbase Exchange prices are crypto spot reference data. They are not Quotex or Pocket Option broker quotes. Broker feeds are NOT VERIFIED. OTC, Forex, stocks, commodities and indices remain unavailable until exact provider-supported instruments and feeds are independently verified. No synthetic feed is displayed.

Model scores are heuristic scores, not calibrated probabilities or guarantees. Backtests do not model broker payout, spread, slippage, execution latency or all real-world constraints. ICT/SMC outputs are candle-derived heuristics, not institutional order-flow data.

## Alerts

Device alerts require user permission, enabled notification settings, a fresh Binance WebSocket stream and qualifying signal conditions. The Alerts Centre stores local event history. Notifications operate while the Mini App is active; background delivery is not guaranteed. Telegram Worker delivery validates Telegram Mini App initData with the bot token, restricts Telegram user IDs and allowed origins, and requires server-side secrets. It is not considered deployed until the Worker is deployed and its HTTPS URL is configured in the frontend.

## Development

- Work on the `development` branch only.
- `main` is not modified by this workflow.
- Run `npm test`, JavaScript syntax checks and `npm run build` through GitHub Actions.
- No broker order execution.
- Free-first data and tooling; respect provider terms and rate limits.

## Disclaimer

Experimental research only. Signals can be wrong. No guaranteed accuracy, profitability or trading outcome.


Selected-pair MTF confirmation is refreshed automatically after instrument selection and every two minutes while a fresh Binance stream is connected. Primary CALL/PUT output remains WAIT until at least four supported completed-candle timeframes agree with the selected instrument's directional setup. This confirmation is based on Binance Spot reference candles, not a binary broker feed.


## Timing and signal-quality hardening

- Pre-advance analysis requires 50 valid completed candles because it uses EMA50. Incomplete and malformed candles are excluded.
- Relative volume is compared with the preceding 20 completed candles; volume is a confirmation gate, not a directional vote.
- RSI is neutral (50) when the lookback has no gains or losses.
- Entry timing rejects future candle starts and expired candle windows; the entry observation window is strictly the first five seconds.
- Binary expiry is restricted to 1, 2, 3, 5 or 10 minutes. Chart timeframe remains separate.
- CALL/PUT model scores are confluence scores out of 100, not calibrated probabilities.


## Advanced price-action diagnostics

- Completed-candle engulfing, doji, pin-bar, inside-bar and three-candle star candidates.
- ATR-tolerant support/resistance zones with simple touch counts.
- Breakout candidates require a close outside the prior 20-candle range; volume and candle-close position strengthen the candidate label. Wick reversals are labelled possible fakeouts.
- Price-action score is a heuristic ranking component only. A breakout is not confirmed by a later retest in this release, and these diagnostics never override live-feed, signal-quality or MTF gates.


## Telegram Worker deployment

Deploy `backend/worker.js` as a Cloudflare Worker. Configure:
- `TELEGRAM_BOT_TOKEN` as a Worker secret.
- `TELEGRAM_CHAT_ID` as a protected Worker variable/secret.
- `ALLOWED_TELEGRAM_USER_IDS` as comma-separated numeric Telegram user IDs.
- `ALLOWED_ORIGINS` as comma-separated exact HTTPS Mini App origins.

Set the deployed HTTPS Worker base URL in the `super-one-worker-url` meta tag in `frontend/index.html`. The frontend sends Telegram Mini App `initData`; it never contains the bot token or a separate alert API secret. The Worker verifies the HMAC signature, auth timestamp, user allowlist and origin before sending. Verify `/health` and test a signal from the Telegram Mini App. Live deployment and delivery still require the owner's Cloudflare and Telegram configuration.
