# Demo broker gateway deployment

The Mini App's Cloudflare Worker is not a Python WebSocket runtime. Run the read-only FastAPI broker gateway as a separate long-lived container service.

## Deploy as two isolated services

The pinned clients have different Python/dependency requirements, so deploy two services rather than forcing both SDKs into one Python environment:

| Service | Dockerfile | Python | Runtime profile |
|---|---|---:|---|
| Quotex demo gateway | `Dockerfile.quotex` | 3.12 | `BROKER_PROVIDER=quotex` |
| Pocket Option demo gateway | `Dockerfile.pocket-option` | 3.11 | `BROKER_PROVIDER=pocket_option` |

Build from the repository root:

```bash
docker build -f backend/broker_feed/Dockerfile.quotex -t super-one-quotex-demo .
docker build -f backend/broker_feed/Dockerfile.pocket-option -t super-one-pocket-demo .
```

Run each container with its own long random `BROKER_FEED_API_KEY` and only its own DEMO credentials. Never put broker credentials or gateway keys in the frontend, Telegram bot, repository, or chat.

### Quotex service environment

- `BROKER_FEED_API_KEY`
- `QX_IS_DEMO=true` — mandatory explicit demo-only guard; missing/false is rejected
- `QX_EMAIL` — demo-account email
- `QX_PASSWORD` — demo-account password
- `QX_SSID` — optional demo session cookie/token

The adapter requires `QX_IS_DEMO=true` before constructing the client and sets the account mode to `PRACTICE` before connecting. Use credentials created for the DEMO account; the environment flag is an operator guard, not independent proof of account type. No order, balance, or account-mutation methods are called.

### Pocket Option service environment

- `BROKER_FEED_API_KEY`
- `PO_SESSION` — session created from the DEMO account
- `PO_UID` — numeric account user ID
- `PO_IS_DEMO=true` — mandatory; `false` is rejected
- `PO_REGION=wss://demo-api-eu.po.market` — demo endpoint only

The adapter rejects non-demo account mode and non-demo WebSocket hosts before opening a socket. After authentication it requests the read-only balance response and requires the provider's returned `isDemo=1` flag before treating the session as authenticated; a missing or live-mode response is rejected.

### Cloudflare Worker secrets / variables

Set these on the Worker (not in the browser):

- `QUOTEX_FEED_GATEWAY_URL` — HTTPS origin of the Quotex demo gateway
- `QUOTEX_FEED_API_KEY` — matching Quotex gateway key
- `POCKET_OPTION_FEED_GATEWAY_URL` — HTTPS origin of the Pocket Option demo gateway
- `POCKET_OPTION_FEED_API_KEY` — matching Pocket Option gateway key
- `TELEGRAM_BOT_TOKEN`
- `ALLOWED_TELEGRAM_USER_IDS`
- `ALLOWED_ORIGINS`

The older `BROKER_FEED_GATEWAY_URL` and `BROKER_FEED_API_KEY` variables remain as a single-gateway fallback. Prefer the provider-specific variables for the isolated containers above. The Telegram chat ID is only needed for alert delivery.

## Verification before signals

A successful socket authentication is not terminal verification. The API continues to return `NOT_VERIFIED` until provider catalogue, timestamps, OHLC values, tick freshness, reconnect behavior, and a sample of candles are compared against the matching broker DEMO terminal. Signals remain `WAIT` until this manual demo-terminal verification is completed.

The service is read-only. It does not expose broker trade execution or account mutation.
