# Yardline operator console

## Management and public access

### Publish a phone route

1. Open Phone Numbers in the private manager. Select a Voice-capable number owned by the configured Twilio account and verify that its signed POST callback is the intended gateway. Choose dispatch, a single pinned assistant, or a keypad menu. Menu key 1 and no input select dispatch. Keys 2 through 8 can point to different saved assistant versions. A second invalid selection ends the call. Only deploy information intended for callers. Never use public practice PINs as customer verification.
2. Save the revision in the local manager. This stages an assignment. `node --env-file-if-exists=.env.local harness/manage/export-routes.mjs` checks the current Twilio inventory and writes a new private manifest under `.samples` for the saved revision. Supply the exact HTTPS `PUBLIC_ORIGIN` from the trusted server environment. The export refuses to overwrite an earlier version. It contains the selected knowledge, so keep it off the showcase and out of Git.
3. The operator must review the manifest and deploy it on the gateway host. Set `PUBLIC_VOICE_ROUTES` to the absolute restricted file path and `PUBLIC_VOICE_DESTINATION` to the primary E.164 number. List any additional approved numbers in `PUBLIC_VOICE_DESTINATIONS` separated by commas. The manifest must cover exactly this set. All routes share the configured total admission limits. Verify no active leases before switching. Verify the package, readiness, signed callbacks and actual number assignment afterward. The console's deployed indicator compares a local deployment acknowledgment with the saved version and manifest digest. It does not poll the remote service for drift.
4. For an approved employee transfer, configure a separate consenting E.164 destination on the gateway as `PUBLIC_VOICE_TRANSFER_TO` and enable the transfer flag only on authorized routes. The current deployment has neither. Test caller consent, staff availability and cost controls before activation. In an idle authenticated English session, press 0, wait for the full invitation, then press 1 to connect within eight seconds. Only the configured number is dialed. A failed or unanswered transfer ends with an availability message when enough time remains. A connected carrier leg cannot establish that a human answered. [Twilio Gather](https://www.twilio.com/docs/voice/twiml/gather) · [Dial](https://www.twilio.com/docs/voice/twiml/dial).

### Access boundaries

**Organization** creates a separate workspace with a one-time owner token. Save it securely before closing the dialog. **Members** issues expiring access, shows recent access events and revokes member tokens. Owners issue administrator, editor and viewer tokens. Administrators manage editors and viewers. Editors can edit assistants and files, run tests and launch calls. Viewers can read saved content and local call statistics. Only the original default-workspace owner can use Twilio, routing, API key management and CRM reconciliation. This remains a local shared-host tool. There is no SSO, user email delivery or independent cloud account provisioning.

The server derives each workspace from the bearer token. Member tokens are stored as hashes in the local access database. Separate assistant databases, version histories, call summaries and squad settings are selected by server-issued organization ID. The original owner retains the existing default desk. A new organization starts empty. Lock before switching workspaces. The local machine and filesystem owner remain trusted.

Open a saved business assistant with **Talk to assistant**. The handset launch is single-use, expires in 90 seconds and pins the chosen revision. Use the temporary code shown in the editor, not the dispatch PIN. A new launch supersedes any previous unused grant for that member. The handset checks revocation during the call. Old links containing a bare assistant ID are no longer accepted.

**Call Logs** and **Metrics** show a latency breakdown for local spoken turns during the current studio process. Endpoint detection, transcription completion, decision and first synthesized audio use gateway timers. This excludes network delivery and playback at the listener. Neither screen stores audio or transcripts.

**Monitors** applies workspace rules to local handset sessions on close. Set a threshold in milliseconds for call duration or the slowest measured reply, or enable a failure rule. An inclusive threshold creates at most one issue per rule per session. **Issues** and **Notifiers** share the latest 200 alerts and acknowledgment state. Rules are revision checked, stored separately for each organization and limited to 30. Editors and higher roles can edit rules or acknowledge alerts. Viewers can inspect them. These are in-app notifications only. The local console does not collect public caller activity.

The [private management service](../../harness/manage/server.mjs) runs in local studio mode via `npm.cmd run manage`. Its separate bearer token in `.samples/management-token.txt` rotates on launch. The management UI clears its token after 15 minutes and on lock. The server token stays valid until shutdown. Keep the file and the listener private. The gateway operator described below retains its read-only contract.

The management service lists Twilio resources, binds an eligible owned number to a configured HTTPS origin and manages Standard API keys. Number binding rechecks the routing version and the operator-entered SID. A key must be issued by this local manager and still have the managed name prefix to be revoked. A new secret appears only once. If a mutation times out, inspect the account in Twilio Console before deciding whether to retry. No credential is sent to the public showcase.

Squad changes apply to the local handset. The selected voice takes effect on the next connection. Schedule lookup reads the saved policy before each lookup. Direct English requests may use the optional faster model. Pending corrections use the standard model. The public gateway has a separately deployed policy. Public calls are isolated from each other and the persistent desk. The operator can observe the admission budget but receives no public session transcript or order stream.

The optional listener below is private. The [sample site builder](../../harness/showcase/build.mjs) shares the [view renderer](../../src/operator/desk.mjs), uses only a fresh offline scenario and omits the private client. The public desk has no token entry, live refresh or connection to this listener. Its call markers illustrate the scenario. Receipt IDs are read from the isolated sample database, and each new build has a new receipt.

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
| `/api/overview` | Both orders and open slots in the same ledger read as recovery and receipts, local ledger state, call intake, optional trial expiry and limits, counts, eight latest changes and eight alerts |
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

## Service cases and Boards

Open Management on the loopback port and select the local management token file. Choose **Assistants → New assistant**. Start blank or select a language and industry. Review the sample policy, then save. The saved version includes the private call language and industry. Restoring a version also restores its saved settings.

1. Choose **Talk to assistant** and open the private handset. Enter the short-lived code from Studio. Speak or select an approved question after playback ends.
2. When a question has no answer, the handset may suggest an editable category. Choose **Open service case** to send the category to the team. One request can be filed per grant. Keep the short case reference.
3. Open **Service cases** and search by reference, reason or assistant. The list shows up to 200 recent cases. Editors can claim a case and resolve their own assignments. Viewers have read-only access. The callback category records intent only. No call is placed.
4. **Boards** shows recent browser activity by assistant and time range. A restart clears the in-memory activity window. Case records survive a restart in the organization-specific SQLite file.

The public templates are fictional. A service case is a work item for staff. It does not itself reschedule appointments, issue refunds or change external accounts.

## Service operations · 25 December 2026

Use the private Studio on loopback. The **Tools** page lists the capabilities available to the signed-in workspace. **Staff phone** is restricted to admins and owners. Public sample pages do not grant operator access.

### Change a booking

1. Under **Service cases**, claim a case and open **Manage**. An administrator can add appointment times and capacity for the industry, then record a booking. Use cents for USD and EUR or whole đồng for VND. The payment field records an operator-supplied amount. It is not verification from a payment gateway.
2. Select another available time. Read the proposed change, check the confirmation and approve. The booking and audit trail share a SQLite transaction. Conflicting writes, expired proposals and stale approvals require a fresh review. No third-party calendar is connected.
3. Admins can request a partial or full refund within the paid balance and the configured review limit. Approval creates a pending staff request only. No payout API is called. Closing a case does not certify that funds were returned.

### HubSpot

A trusted operator can supply a private JSON file via YARDLINE_CASE_CONNECTORS_FILE. Its top-level keys are organization UUIDs or default. Each organization can have a hubspot entry containing account (string portal ID), token, dailyLimit (1–50) and queueOnly (boolean). Keep this file outside source and public assets. With only YARDLINE_CASE_HUBSPOT_ACCOUNT and HUBSPOT_SERVICE_KEY, the local default organization queues records and allows read-only checks. Automatic delivery stays off. Do not allocate overlapping quotas to the public practice line and Studio.

When enabled, the workspace worker checks the account, submits tasks and reads them back. A possible lost acknowledgment is treated as uncertain. Use Verify existing task to check the matching remote ID. Do not retry a create on an uncertain row. If local scheduling succeeds but enqueue fails, reopen the case details and queue the resolved record or refund review again.

### Incoming staff calls

Staff phone requires a server-side TWILIO_ACCOUNT_SID, YARDLINE_STAFF_API_KEY_SID, YARDLINE_STAFF_API_KEY_SECRET and YARDLINE_STAFF_CLIENT_ROUTES mapping each workspace to its own approved Client identity. The public gateway must pin this same identity via PUBLIC_VOICE_TRANSFER_CLIENTS and PUBLIC_VOICE_TRANSFER_ROUTES for the inbound number and assistant version. A phone route must also enable transfer. A loop back to an inbound number is rejected. Keep the browser online, wait for the caller to confirm, and answer on Staff phone. Use separate test and production credentials.

## Prepared Vietnamese speech

The private handset can reuse fixed stock audio for 29 public Vietnamese sample answers and generic guidance. The opt-in command node --env-file=.env.local harness/prepare-vi.mjs --live makes paid Cartesia requests and requires prior authorization. Audio stays in the ignored .samples/prepared-vi directory. The name binds the model, voice, speed and full text. Unknown text, other voices, slower speech and missing files use normal synthesis. No transcripts, customer-specific data, approval challenges or live account details are eligible. Restart the local handset with VI_STT=cartesia for the streaming path. The optional Deepgram path buffers an entire turn and uses different timing.

## Studio controls and prepared English speech

Owners and admins can enable local FAQ matching under Privacy and disable Composer activity storage for their workspace. Disabling it clears the in-memory chat summaries. Existing case records, call metrics and speech provider configuration are independent. Connections shows configured providers and related actions. Metrics filters recorded workspace samples.

To prepare the English catalog with prior paid inference approval, add `--english` after `--live` in the preparation command above. English uses a separate cache key to exclude earlier files generated with the Vietnamese speaker.
