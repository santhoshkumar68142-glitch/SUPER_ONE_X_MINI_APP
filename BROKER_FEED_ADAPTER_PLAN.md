# Current scope lock: Forex-only broker feeds

This adapter plan now applies only to Forex currency pairs returned by Quotex DEMO and Pocket Option DEMO. Binance/Coinbase reference feeds are not part of the active application and must not be used for pair catalogues, candle charts, scanners or signals. Provider-specific Forex symbols must be validated before display. A provider catalogue is not proof of a live feed; verify fresh ticks and candle timing against the corresponding DEMO terminal before enabling CALL/PUT. Until verification, expose WAIT / NOT VERIFIED only.

# Broker Feed Adapter Plan — Open-Source Route

Status: read-only adapter foundations implemented; live broker feeds and terminal verification remain outstanding.

## Objective

Maintain broker-specific, read-only Forex data adapters for Quotex DEMO and Pocket Option DEMO so the Mini App can consume each platform's own Forex catalogue, candles and live price stream. Do not use Binance/Coinbase or any other exchange feed in the active app. Never relabel unrelated market prices as broker prices.

No broker order execution, account balance access, deal creation, or trade management is in scope.

## Open-source projects evaluated

### Quotex — PyQuotex

- Repository: https://github.com/cleitonleonel/pyquotex
- License: MIT.
- Current package metadata specifies Python >=3.12 and <4.0.
- Exposes a Python WebSocket client and candle/history helpers; public examples include asset discovery and candle retrieval.
- The user's referenced historical-data project is https://github.com/usmanch96/quotex-historical-data. It is MIT-licensed and contains a patched PyQuotex copy with deep historical candle pagination and a CSV validation utility.
- This is an unofficial community integration. Quotex does not publish a supported developer API. Session/login challenges and protocol changes can interrupt the connection; the feed must fail closed rather than silently reuse stale candles.

### Pocket Option — Pocket Trader

- Repository: https://github.com/ALSHAWAFI/pocket-option-api
- License: MIT.
- Async Python Socket.IO client with reconnect/heartbeat support, typed event models, asset update events, live price updates and candle-related events.
- Its README documents a session ID and numeric user ID for authentication. These values are secrets and must remain server-side.
- The repository explicitly states that the platform protocol is undocumented and can change without notice. Its own documentation recommends development against a demo session first.

An older Sudip-T/pocketoption-api wrapper was reviewed but is not selected as the primary adapter.

## Runtime architecture

The current Cloudflare Worker hosts the static Mini App and Telegram alert endpoint. It is not the correct runtime for Python libraries that need long-lived Socket.IO/WebSocket sessions. Add a separate Python feed gateway service:

- backend/broker_feed/ — FastAPI service, lazy provider registry and normalized response contract.
- Quotex adapter — pinned PyQuotex client, read-only catalogue and candle methods.
- Pocket Option adapter — pinned Pocket Trader client, provider asset catalogue and tick-to-candle collection. It returns only already-built candles from authenticated ticks; it does not block a request waiting for a complete history window.
- Candle normalizer rejects malformed OHLC, invalid timestamps, duplicates and timeframe misalignment. Inactive/closed assets are filtered from both broker catalogues.
- Provider socket authentication does not mark a feed LIVE; the API deliberately returns NOT_VERIFIED until terminal comparison.
- Common normalized contract — provider, broker, book, symbol, timeframe, OHLCV, source timestamp, received timestamp, closed flag, connection state and source freshness.
- Frontend connects to the gateway over HTTPS/WebSocket. The gateway URL is configurable; broker credentials never reach the browser.
- Existing Cloudflare Worker remains responsible for static hosting and Telegram alert delivery.

The gateway must not expose library trading methods. Only explicit allowlisted data methods are called.

## Catalogue rules

Maintain separate catalogues for each broker and book:

- quotex_regular
- quotex_otc
- pocket_option_regular
- pocket_option_otc

Do not assume the same symbol ID or availability across brokers. Use each provider's returned instrument IDs and open/closed status. Never create a hardcoded fallback catalogue or infer OTC status solely from a symbol name. Current adapters require an OTC-marked provider symbol plus corroborating provider display/extra metadata; ambiguous instruments are omitted.

If the underlying library only returns an incomplete catalogue, show that exact limitation and do not claim full catalogue coverage.

## Secrets and configuration

Server-side environment variables only:

- QX_EMAIL and QX_PASSWORD (optional QX_SSID session token) for the current PyQuotex adapter.
- PO_SESSION, PO_UID, PO_REGION, and PO_IS_DEMO.
- BROKER_FEED_API_KEY to protect the gateway from public access.
- ALLOWED_ORIGINS for the deployed Mini App origin.

Never commit .env, session IDs, passwords, API keys or broker cookies. Never request credentials in chat. Prefer demo sessions for initial validation. Do not store credentials in localStorage or frontend settings.

## Verification gates before a broker can be labelled LIVE

1. Authentication succeeds and the library reports a connected/authorized state.
2. The instrument catalogue is fetched dynamically from that exact broker.
3. Each instrument is tagged with its provider-returned book and availability; no cross-broker symbol mapping.
4. Candle timestamps, timezone, timeframe spacing, OHLC geometry and duplicates are validated.
5. Live updates arrive with fresh timestamps and are matched to the selected symbol.
6. A sample of broker candles/ticks is compared against the corresponding broker terminal for the same symbol and time window.
7. Reconnect, stale-feed, missing-candle, market-closed and authentication-expired tests pass.
8. The Mini App shows LIVE only after all gates pass. Otherwise show SNAPSHOT, STALE, DISCONNECTED or NOT VERIFIED and force WAIT.

A library README or a successful socket connection alone is not proof that the feed matches the broker terminal.

## Implementation sequence

1. Build the FastAPI gateway contract, secret handling, health endpoint and tests.
2. Adapter modules are implemented and pinned to reviewed upstream commits; run mocked tests in CI.
3. Complete provider runtime compatibility checks and isolate SDKs if dependency constraints conflict.
4. Add normalized WebSocket delivery and stale-feed/reconnect protection.
5. Verify Pocket Option tick aggregation and Quotex candle freshness against demo terminals.
6. Connect the Mini App provider selector and broker-specific catalogue.
7. Run automated tests and compare live data against demo terminals before enabling broker signal gates.

## Current status

- Quotex live binary feed: NOT VERIFIED.
- Pocket Option live binary feed: NOT VERIFIED.
- Regular + OTC catalogues: NOT VERIFIED.
- Open-source integration route: IDENTIFIED; gateway and adapter foundations IMPLEMENTED; runtime compatibility and terminal comparison remain outstanding.
- No broker order execution is implemented or planned.
