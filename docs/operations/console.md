# PourShift operator console

The operator surface is an optional read-only listener attached to the gateway process. It opens a separate read-only connection to the same synthetic SQLite file and receives a bounded stream of redacted operational events. It cannot change an order, generate an approval, reset the desk or execute SQL supplied by a client.

## Start privately

1. Prepare a valid gateway environment with an explicit absolute `LEDGER_PATH`. Pick an unused `OPERATOR_PORT` different from the Voice port, e.g. 9091. Set `OPERATOR_TOKEN` separately to a new high-entropy random value (32–128 URL-safe characters). Keep it in a server secret store and a private password manager. Do not reuse the demo PIN or provider credentials.
2. Start the authorized process using `npm start` with the variables injected. Omit both operator variables to disable this surface. For local-only inspection of a seeded desk use `STOP_CALLS=1`. From the same host visit `http://127.0.0.1:9091/`. For a remote machine use an authorized loopback SSH tunnel with the same local and remote port. Do not open the port in Lightsail or proxy the console through Caddy.
3. Enter the operator token directly in the password field. The UI keeps the token in memory, refreshes the selected view every ten seconds while visible and clears it on Lock. Lock before leaving the device. The initial page and static assets contain no data. A browser with extensions, malware, or another host user is outside this boundary.
4. Overview shows local ledger readability, active sessions, attention counts and failure alerts. Orders shows the two sites and open slots. Transactions includes exact reference lookup. Call activity shows event types, locale and escalations. Audit distinguishes persisted before/after receipts from temporary observations. Readiness of Twilio, the public proxy or billing cannot be inferred from these views.

## HTTP contract

All routes below require a Bearer token in the Authorization header. GET only. Use the actual loopback host and port, with no query string, body or extra path.

| Route | Response |
|---|---|
| `/health`, `/ready` | Operator listener health and read-only ledger availability. Gateway readiness separately checks a write rollback. |
| `/api/overview` | Local ledger state, call intake, trial expiry and slots when configured, pending recovery, counts, eight latest changes and eight alerts |
| `/api/orders`, `/api/orders/East`, `/api/orders/West` | orders or one order, local hour, status, version and available hours |
| `/api/transactions`, `/api/transactions/2` | recent transactions or a single revision, approval, execution and receipt when present |
| `/api/receipts/2` | persisted receipt by positive integer revision |
| `/api/calls` | Recent sessions with up to twelve turn markers and the last 48 redacted events per session |
| `/api/audit` | up to sixty receipts plus redacted event history |

Errors carry `error.code`. Invalid shape 400, authentication 401, origin or host mismatch 403, unknown resource 404, wrong method 405, rate limit 429 with Retry-After and unavailable ledger 503. Maximum 24 connections, 20 failed authentications, 60 static requests and 180 authenticated requests per minute per listener. The in-memory journal keeps up to 240 events and 48 sessions for at most an hour. Session state disappears on restart. Only the durable receipt proves commit. The token grants desk-wide reads, unsuitable for multiple tenants. No call audio, spoken text, provider SID, PIN or credential belongs in the UI or audit sink.

Run `node --test tests/operator.test.mjs tests/gateway.test.mjs tests/recovery.test.mjs`. See [operator source](../../src/operator/server.mjs) and [AWS runbook](infrastructure.md).

## Reading an interruption

The ledger may be ready while the trial is busy, expired or exhausted. Open **Call activity** and expand the specific session. For Media Streams, “Clear sent” means a request was queued on the socket. “Playback acknowledged” requires a matching current mark. A cleared mark cannot count. “Receipt playback confirmed” clears the outstanding revision after a successful ledger read. These events describe delivery by the transport. They cannot establish audibility or comprehension.

The time breakdown covers the last detected voice frame through the endpoint decision, recognizer flush, semantic decision and first response packet queued by the gateway. It excludes device and return-path delay. Only bounded integer durations and enumerated transport labels are accepted. An unfinished receipt remains visible on **Overview** across restarts via the SQLite recovery marker, even after the transient session timeline expires. Never repeat a write when that warning is present.

With `VOICE_METRICS=1`, Twilio can send [stream status callbacks](https://www.twilio.com/docs/voice/twiml/stream#statuscallback). The private timeline displays the received event type. The gateway validates each request at its own URL and discards the raw provider error. It ignores duplicate reports and does not infer an active connection from a callback alone. An authenticated keypad entry, the approval mark and the receipt's own playback are separate events.
