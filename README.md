# Forex-only product scope (current requirement)

SUPER ONE X is being updated in-place for Forex currency pairs only. Quotex DEMO and Pocket Option DEMO provider-returned Forex pairs are the only intended instruments. Crypto, Binance, Coinbase, stocks, commodities, indices and unrelated markets are disabled in the app UI, catalogue, scanner and signal flow. The selected pair's large live candle chart is the primary Home view, with pre-next-candle CALL/PUT/WAIT, countdown, entry window and confidence displayed below it. A provider catalogue or historical candle response is not proof of a live verified feed; signals must remain WAIT until live ticks/candles are independently matched with the same broker DEMO terminal.

# SUPER_ONE_X Mini App

Mobile-first Telegram Mini App for binary-market research and signal intelligence. Development is ongoing.

## Implemented modules

- Quotex DEMO and Pocket Option DEMO provider selection, with broker-native catalogues and read-only candle preview. Coinbase is not labelled LIVE by this app.
- Live candle chart, OHLC display and candle countdown.
- Broker CALL/PUT generation is deliberately hard-gated to WAIT. Existing candle-analysis modules are research-only and are not connected to Quotex/Pocket Option signals.
- Pre-advance and indicator models are available as research diagnostics only; they do not authorize binary broker entries.
- Strict signal quality gates: fresh Binance LIVE stream, minimum completed history, review timing window and configurable minimum model score.
- Optional multi-pair and multi-timeframe research scanners use Binance Spot reference candles only; they are not broker catalogues, OTC data or binary entry confirmation.
- Market Intelligence: EMA, RSI, MACD line, ATR, volatility, support/resistance and candle-pattern heuristics.
- ICT/SMC candle-derived diagnostics: BOS/CHoCH candidates, liquidity-sweep candidates, FVG candidates and displacement zones.
- Direction-aware pair suitability ranking and entry timing diagnostics. Advanced price-action evidence boosts aligned CALL/PUT research rows, penalizes opposing evidence, and leaves WAIT rows unranked.
- Strategy Lab, historical backtesting, paper signal history and performance summaries.
- Alerts Centre and opt-in device notifications.

## Current signal activation status

The app currently supports broker-native DEMO catalogue and candle-preview requests, subject to the separately deployed gateway and Telegram authentication. Those candles are labelled NOT VERIFIED and are for chart/research display only. The signal engine intentionally returns WAIT in Quotex/Pocket Option mode. A passing software test, SDK import, container build or authenticated socket is not proof of quote accuracy. Before any broker CALL/PUT implementation can be enabled, the same DEMO instrument, candle boundaries, timestamps, OHLC values, tick freshness and reconnect behavior must be compared against the broker's own DEMO terminal and recorded as verified. No such terminal verification is claimed in this repository.

## Data integrity

The product UI is binary-broker-only: Quotex DEMO and Pocket Option DEMO. Broker feeds remain NOT VERIFIED until the selected demo account's terminal prices, timestamps and candle boundaries are independently compared. Public spot feeds are not broker quotes and are not used for binary signals. OTC is available only when the selected broker returns an active OTC instrument. No synthetic feed is displayed.

Model scores are heuristic scores, not calibrated probabilities or guarantees. Backtests do not model broker payout, spread, slippage, execution latency or all real-world constraints. ICT/SMC outputs are candle-derived heuristics, not institutional order-flow data.

## Alerts

Device alerts require user permission, enabled notification settings, a fresh Binance WebSocket stream and qualifying signal conditions. The Alerts Centre stores local event history. Notifications operate while the Mini App is active; background delivery is not guaranteed. Telegram Worker delivery validates Telegram Mini App initData with the bot token, restricts Telegram user IDs and allowed origins, and requires server-side secrets. It is not considered deployed until the Worker is deployed and its HTTPS URL is configured in the frontend.

## Development

- Work on the `development` branch only.
- `main` is not modified by this workflow.
- Run `npm test`, JavaScript syntax checks, `npm run build` and `npm run verify:build` through GitHub Actions.
- No broker order execution.
- Free-first data and tooling; respect provider terms and rate limits.

## Disclaimer

Experimental research only. Signals can be wrong. No guaranteed accuracy, profitability or trading outcome.


The selected-pair MTF panel can calculate a Binance Spot research consensus when that source is available. It is not used to verify Quotex/Pocket Option prices. In broker DEMO mode, primary CALL/PUT output remains WAIT regardless of any public-spot consensus until broker feed verification is independently completed and a separate broker-native signal gate is implemented.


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


## Model validation and expiry research

- Walk-forward calibration separates chronological training and holdout outcomes. It reports empirical score-bucket hit rates only when the held-out sample is large enough, with 95% Wilson intervals. Scores are not forward probabilities.
- Expiry optimization selects a strategy/expiry combination using earlier candles and checks the selected combination on a later holdout. It only evaluates expiries compatible with the selected chart timeframe.
- Intrabar entry-delay optimization is not claimed because the current public candle feeds do not provide the required broker tick-level data. Backtests use the next candle open and exact expiry candle close.
- These tests currently use Binance Spot reference candles, not Quotex or Pocket Option quotes.

## Broker feed research status

Quotex and Pocket Option do not expose a public developer API specification in the official documents reviewed. Independent vendors advertise read-only platform-specific data, but their free tiers do not provide the live streams needed for live entry alerts. OTCharts documents five instruments and 200 requests in its first month with no free live stream; OTCFeed documents a 15-minute delayed free tier. Neither vendor is affiliated with the brokers. No third-party broker feed is enabled as LIVE until keys, terms, catalogue, timestamp alignment and prices have been independently verified against the broker terminal.

Sources: [Quotex Service Agreement](https://quotex.com/documents/en/Service_Agreement_QTX.pdf), [Pocket Option Public Offer](https://pocketoption.com/en/public-offer), [OTCharts Quotex](https://otcharts.com/quotex-api), [OTCharts Pocket Option](https://otcharts.com/pocket-option-api), [OTCFeed Pocket Option](https://otcfeed.com/pocket-option-api).


## One-click Cloudflare deployment

The manual GitHub Actions workflow builds and tests the app, then deploys both the static Mini App and Telegram Worker to one Cloudflare Worker origin using `wrangler.jsonc`.

Add these GitHub Actions repository secrets, then set the repository Actions variable `CLOUDFLARE_DEPLOY_ENABLED` to `true` when you are ready to deploy. A push to `development` will run the deployment workflow. Leave the variable unset or set it to `false` to keep deployment disabled:
- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with Workers Scripts edit permission.
- `CLOUDFLARE_ACCOUNT_ID` — Cloudflare account ID.
- `TELEGRAM_BOT_TOKEN` — Telegram bot token.
- `TELEGRAM_CHAT_ID` — destination chat ID.
- `ALLOWED_TELEGRAM_USER_IDS` — comma-separated numeric Telegram user IDs permitted to receive alerts.

The workflow uploads the Telegram values as encrypted Worker secrets; they are not written into the frontend build. The deployed app and Worker share the same `.workers.dev` origin, which the Worker accepts as same-origin. If the frontend is hosted on a separate domain, set `ALLOWED_ORIGINS` in Cloudflare to the exact HTTPS frontend origin.

After a successful deployment, open the Worker URL ending in `.workers.dev`. The Settings page can save a Worker base URL on the device; the same-origin Worker URL is auto-detected. Configure the deployed Mini App as the Telegram bot's Mini App URL and test `/health` and an authenticated alert. Telegram bot setup, Cloudflare account secrets and the Telegram Mini App menu configuration must be supplied by the repository owner.


### Telegram bot creation and menu setup

The Telegram bot has **not yet been created through BotFather or connected**. Follow [TELEGRAM_BOT_SETUP.md](TELEGRAM_BOT_SETUP.md) to create it, configure the deployed Mini App URL, add protected secrets and test alert delivery.

Never paste the bot token into the frontend, a public repository file, or this chat. Add it only as the protected GitHub Actions secret so the deployment workflow can upload it to Cloudflare.


## Open-source broker feed integration

The selected implementation route is documented in [BROKER_FEED_ADAPTER_PLAN.md](BROKER_FEED_ADAPTER_PLAN.md). The FastAPI gateway now has lazy read-only adapters for PyQuotex and Pocket Trader, provider-backed catalogue requests, candle normalization/validation, immutable upstream commit pins and mocked tests. Quotex catalogue/candle access uses the provider's own instrument records. Pocket Option uses its authenticated asset catalogue and tick-to-candle collector; the upstream package does not document a stable historical-candle request contract. OTC classification requires both the returned instrument identity and corroborating provider metadata. Both clients remain unofficial and require server-side credentials. **Both feeds remain NOT VERIFIED** until authenticated data is compared with the matching broker demo terminal. Binance/Coinbase remain reference-only sources. No broker order execution is in scope.

Optional broker dependencies are pinned separately under `backend/broker_feed/providers/`. Do not install both SDKs into one runtime until their Python dependency compatibility is verified; the gateway's base CI does not install broker SDKs or require private broker credentials. Set `QX_EMAIL` and `QX_PASSWORD` for Quotex, or `PO_SESSION`, `PO_UID`, `PO_REGION` and `PO_IS_DEMO` for Pocket Option, only in the broker gateway's server environment. Also set `BROKER_FEED_API_KEY`. Never commit credentials or paste them into chat.


### Secure broker-feed proxy

The Cloudflare Worker includes a read-only `/broker-feed/*` proxy for the separate FastAPI gateway. Configure `BROKER_FEED_GATEWAY_URL` and `BROKER_FEED_API_KEY` as Worker-side settings/secrets in Cloudflare; the API key is never sent to the browser. The proxy requires a valid Telegram Mini App `initData`, an allowlisted Telegram user, an approved origin, GET-only methods and a strict route allowlist. It forwards only provider, catalogue and candle read routes. Until the gateway URL, server key and Telegram bot configuration are installed, broker requests intentionally return unavailable. The proxy does not make either broker feed LIVE or verified.


## Broker catalogue and candle preview UI

The Home page includes separate Quotex/Pocket Option selectors and independent Regular/OTC catalogue requests. The browser sends Telegram Mini App `initData` to the Cloudflare Worker; the gateway API key remains server-side. Only provider-returned instruments are displayed. A read-only candle preview can request provider-native candles for a selected returned symbol, but it is explicitly marked NOT VERIFIED and is not connected to the chart, scanner, paper tracker or CALL/PUT signal engine. The panel requires a deployed Worker, configured broker gateway URL/API key, Telegram bot token and allowlisted Telegram user. Missing configuration fails closed with an explanatory status.


## Binary DEMO-only operating mode

The Mini App defaults to Quotex DEMO. Pocket Option DEMO is the only alternative provider. Market selection is restricted to Binary Broker Instruments. All directional output remains WAIT until the exact broker DEMO feed is independently checked against the matching broker terminal. The app does not place broker orders and must not be used with real-account credentials.
