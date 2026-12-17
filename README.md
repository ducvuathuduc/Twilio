# PourShift

[System map](ARCHITECTURE.md) · [Knowledge index](docs/index.md) · [Active work](docs/exec-plans/active/) · [Offline checks](harness/README.md)

**A jobsite calls to move West to noon. Halfway through the readback, the caller changes their mind. “Keep West. Move East to one PM.”** PourShift cancels the first approval, reads back the replacement, and writes one change only after the caller keys in its current code. A caller who hangs up too soon can recover the exact receipt after signing in again.

Track 1 candidate for the [Twilio Voice AI Hackathon](https://twilio.devpost.com/). The US test number routes to a restricted AWS Lightsail staging service. The [browser exercise](docs/evidence/voice/browser-real-02.json) used real Cartesia and OpenAI APIs with a synthetic voice and scripted keypad. An initial [Twilio Voice SDK call](docs/evidence/voice/rtc-trial-live.json) reached the signed gateway and authenticated, then stopped before the first change. A real PSTN transaction, independent judging rehearsal and public video remain unverified. No customer or plant system is connected.

## What Twilio does

Twilio receives the call and signs the HTTP request. The gateway returns **Connect/Stream** on a unique WebSocket route. Bidirectional [Media Streams](https://www.twilio.com/docs/voice/media-streams/websocket-messages) carry inbound speech, keypad events, outbound speech, playback marks and clear commands. PourShift cancels the obsolete approval before waiting for a new interpretation. A late mark from the cleared audio cannot authorize a write. The private operator can independently verify both orders and the receipt. [Call design](docs/specs/voice-agent.md) · [25 failure scenarios](docs/specs/voice-exceptions.md)

## Try it locally

Use Node 22.23.5 and `npm.cmd ci --ignore-scripts --no-audit --no-fund` on Windows. Use `npm` on Linux. Run `npm.cmd run verify` for the offline checks, then `npm.cmd run demo` and `npm.cmd run inspect` for a fresh synthetic ledger.

For a visual walkthrough, run `npm.cmd run replay`. Open `artifacts/pourshift-review.html` and use the arrow keys to see the original draft, interruption, replacement, recorded change and exact lookup. Each state comes from a separate read of the sample database. The caller, model, keypad and playback signals are simulated.

For an optional paid browser rehearsal, keep `OPENAI_API_KEY` and `CARTESIA_API_KEY` in your private environment or ignored `.env.local`. Run `npm.cmd run try:voice`, choose a temporary six-digit PIN if none is configured, then open the printed loopback URL. Only use sample data, with consent and headphones. The page requests the microphone after you opt in. The server starts speech processing after authentication. This tool creates an isolated ledger, has no phone dialer and is excluded from the deployment bundle.

* Say the two lines above, write down the new reference and listen to the entire corrected proposal. Approve only a correct readback. Verify that West stays at 10 AM and East moves from 11 AM to 1 PM.
* On a new connection enter the PIN, then press star, the reference, and pound. A lookup never replays an update. If a receipt was interrupted, the desk requires reconciliation before another change.
* Press pound for site and time selection. On the Media Streams and browser paths, `#3` toggles longer pauses and `#4` changes the speaking rate. Say “Please say that again” to request a new readback with a new code.

[View the V2 ledger](docs/evidence/releases/sample-v2.html) · [Replay results](benchmarks/RESULTS.md) · [English demo package](docs/hackathon/submission.md) · [Phase II evidence](docs/evidence/benchmarks/overview.md) · [Release blockers](docs/evidence/releases/phase-ii-6.md)

## Operator and voice paths

[Operator console](docs/operations/console.md) · [Model comparison](docs/evidence/language/models.md) · [90 audio pairs](docs/evidence/voice/cartesia.md) · [Release checks](docs/evidence/releases/phase-ii-6.md)

Set a private `OPERATOR_TOKEN` and `OPERATOR_PORT` together to enable the optional read-only dashboard at `http://127.0.0.1:<port>/`. It shows orders, calls, change history, reference lookup and audit events. Keep it behind loopback. The login token stays in memory. Do not expose it through Caddy.

The staging transport is `VOICE_TRANSPORT=cartesia`. It streams English and Spanish to Ink and uses Sonic for speech. Vietnamese can explicitly use `VI_STT=deepgram` and `DEEPGRAM_API` for Nova-3 on one bounded utterance. The local handset selects that option when its key is configured unless overridden. No provider retry is automatic. The unconfigured gateway defaults to Conversation Relay, which requires [separate onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding). English is primary. Spanish and Vietnamese remain experimental. [First runs, regressions and limitations](docs/evidence/language/models.md) · [Plan](docs/exec-plans/active/003-use-case-completion/plan.md)

## Historical Phase II

The new [voice path](docs/specs/voice-agent.md) compares bounded session state, an experimental multilingual parser and a structured model decision. The model cannot approve writes. A second local JSON adapter shares the SQLite transaction contract. An operator can retrieve scoped receipts via a local read-only MCP tool. No enterprise connector has been certified.

**The language release gate failed.** On 56 fresh annotated requests, the V2.1 router matched 31 labels, suggested 8 changes in 32 cases requiring no change, and correctly recovered 3 of 8 repairs. An independent approving-caller simulation held all 32 no-write cases. A further agreement audit found five unsafe proposals in 16 fresh negatives. We then guarded trailing clauses. Those same 16 no longer caused a proposal, but they are regression examples now. [Before](benchmarks/language/audit-before.json) · [After](benchmarks/language/audit-after.json) · [Methods](docs/evidence/language/evaluation.md).

The original [blind listening kit](docs/evidence/voice/listening.md) uses synthetic Windows voices and has no human ratings. See the current provider measurements above.

## Reproduce the result

Use Node **22.23.5** as tested and npm. Node prints an experimental warning for `node:sqlite`. On Windows, use these PowerShell commands. On macOS/Linux use `npm` in place of `npm.cmd`. No account or API key is needed for these checks. Clear any unrelated `LEDGER_PATH` override in the shell before using the sample inspector.

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test
npm.cmd run demo
npm.cmd run inspect
node src/inspect.mjs --html | Set-Content -Encoding utf8 dispatch-snapshot.html
npm.cmd run bench
node benchmarks/coverage.mjs
node benchmarks/coverage.mjs --holdout
node benchmarks/language/run.mjs --validate
node benchmarks/language/run.mjs --confirmatory
node benchmarks/language/adversarial.mjs
node benchmarks/lab.mjs
node benchmarks/security-gate.mjs
node benchmarks/adapter-mcp.mjs
node benchmarks/cartesia.mjs
node benchmarks/provider-smoke.mjs
```

The offline demo generates a fresh SQLite ledger under `.samples/` and records its ID in `.samples/latest`. It simulates model responses, caller text, playback, keypad and call changes. A new database connection retrieves the transaction after redial. The separate inspector opens the actual ledger read-only. Its HTML output is a point-in-time snapshot. The saved [example](docs/evidence/releases/sample-v2.html) comes from one local run, so IDs and timestamps will vary. The simple sample does not contact Twilio, OpenAI or a business system.

| Order | Before | After | Expected writes |
|---|---|---|---|
| West | 10:00, v1 | 10:00, v1 | None. The caller interrupts its readback. |
| East | 11:00, v1 | 13:00, v2 | One change, one receipt, reference 2 on this fresh fixture. |

Both orders are pending on one fixed synthetic service day, in the demo plant's local time. Initially noon, 1 PM and 2 PM are available. There is no real calendar, plant capacity promise or truck movement.

## Evidence map

* [Signed call and redial test](tests/gateway.test.mjs) starts a loopback server on an ephemeral port and signs synthetic POST and WebSocket handshakes. It sends an interrupted request, a corrected turn, playback evidence and keypad approval, then opens another call. SQLite is verified independently. The model transport is a fixture. No PSTN audio or public TLS is exercised.
* [V2 reasoning](src/reason.mjs) checks candidate actions against local evidence. The [original compiler](src/compiler.mjs) is retained for Phase I comparisons. [Relay](src/relay.mjs) cancels stale inference and requires readback evidence. [Transaction engine](src/engine.mjs) checks a fresh, single-use approval against the pending order and slot before committing both order and receipt.
* [VTE Transaction Replay Suite](docs/specs/benchmark.md) uses 108 pre-labelled cases across 18 families. On the measured local run, VTE passed 108/108, with 18/18 recovery cases and zero observed unauthorized, duplicate or stale effects. The stateful B proxy passed 102/108. Adding early invalidation on partial speech brought B to **108/108 as well**. These are event-policy comparisons. No superiority over an equally guarded baseline was shown.
* The [separate language check](benchmarks/coverage.mjs) counted 56/134 eligible development turns and **7/28 eligible held-out requests** reaching the model boundary. None of six held-out corrections got through. All 28 negative held-out examples stopped locally. The test double refuses every request. These are prefilter counts, with no measured model or speech accuracy. Free-form voice quality remains a release blocker.
* `node benchmarks/run.mjs --details` produces per-case observations. `node benchmarks/run.mjs --write` refreshes the replay report. Do not overwrite release evidence without preserving the prior run and configuration. The separate `--live-tools` experiment is billable and has **not run**. It is excluded from all default commands.

## Separate opt-in provider checks

The two lab commands above make no provider calls by default. The `--live` flag consumes real credits. Use a new scoped environment credential, never a key copied from a screenshot or chat. Set limits with the account owner before running. Do not enable overages. Keep output directories outside release artifacts.

* `node benchmarks/cartesia.mjs --live` runs the [Sonic and Ink experiment](docs/specs/audio-pipeline.md) using `CARTESIA_API_KEY`. The scoped lab reserves credits before each operation, limits audio to 30 seconds per sample, and runs sequentially. Review reservations and billing before any additional batch.
* `node benchmarks/provider-smoke.mjs --live` requires that credential and `OPENAI_API_KEY`. This smaller probe synthesizes a correction, transcribes it, asks the structured model for a proposal, synthesizes readback, then checks a second function-call interpretation. It stops on any mismatch. It runs at most two model requests with 256 output tokens each, two TTS requests and one STT request. Playback acknowledgement and keypad approval are simulated. Only an isolated in-memory synthetic order can change. It never dials a number. It reports usage without the transcript or approval digits.
* [Bounded probe result](docs/evidence/voice/provider-smoke-ii6.json) and [voice journey](benchmarks/use-cases/voice-journey.mjs) are separate experiments. Each live runner requires approval, scoped credentials, fresh accounting and a new output path where applicable. The lab budget is local to each process. Never assume that restarting a process resets the approved budget.

## Deployment runbook for an authorized operator

1. Use a dedicated synthetic environment with a Twilio Voice number, an approved transport, an authorized model project and a paid-usage limit. [Contest resources](https://twilio.devpost.com/resources) allow bidirectional Media Streams. Review [costs](docs/product/economics.md) and [security gates](docs/security/threat-model.md).
2. The deployment target is one **AWS Lightsail Linux instance in us-east-1**, running Node behind Caddy for public HTTPS and WSS. Use the [AWS runbook](docs/operations/infrastructure.md), [systemd unit](docs/operations/aws/pourshift.service) and [Caddy template](docs/operations/aws/Caddyfile). Keep port 8080 private. Do not scale replicas against independent SQLite files. GitHub verification does not deploy this service.
3. Supply only the runtime settings below to the server through a root-owned environment file outside the checkout. The [blank template](.env.example) lists names only and safe defaults. Keep local values in ignored `.env.local`. Never copy that file, AWS CLI credentials or lab keys into GitHub, the deployment bundle or an instance startup script. The app does not automatically load dotenv files. For an authorized local session use `node --env-file=.env.local src/server.mjs`.

| Name | Required value |
|---|---|
| `PUBLIC_ORIGIN` | Canonical public HTTPS origin, lower-case hostname with no trailing slash or path. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | Owning Twilio account and webhook validation token. |
| `DEMO_PIN` | Fresh six-digit string for this single synthetic dispatcher, shared only in authorized test instructions. |
| `OPENAI_API_KEY` | Scoped credential with Responses API access to `gpt-6.3-astra`. The separate comparison probe also needs `gpt-5.4-mini-2026-03-17`. |
| `LEDGER_PATH` | Use `/var/lib/pourshift/pourshift.sqlite` outside the release tree. Use the same path for independent inspection. Never point the sample at a production database. |
| `PORT` | Use 8080 to match the Caddy upstream. |
| `VOICE_TRANSPORT`, `CARTESIA_API_KEY` | Set the transport to `cartesia` and provide a server-only key for this Media Streams trial. |
| `STAGING_DESTINATION`, `STAGING_CALL_LIMIT`, `STAGING_UNTIL` | Configure all three for a private inbound trial. A US number in E.164, two to six admissions and an ISO UTC timestamp including milliseconds within 24 hours. The final admission permits lookup only. Never reuse a real ledger. |
| `STOP_CALLS` | Set to 1 to start with intake disabled. Use 0 only after performing the authorized rollout checks. |

4. Run `npm start` in the service. A fresh ledger is seeded at startup. A path that cannot open the database prevents startup. `GET /health` is a liveness signal only. Test a durable change in staging, restart, reopen with the inspector and match the same reference. Roll back to the previous validated build if a probe fails. Preserve the ledger and review pending outcomes before allowing new writes.
5. Check `GET /ready` on the persistent file. It probes a write and rolls back. A locked disk or stopped intake returns 503. SIGTERM/SIGINT stops new leases and terminates open sockets. Reconcile by reference after any uncertain outcome. Configure incoming Voice via HTTP POST to `PUBLIC_ORIGIN/voice`. The signed response supplies a unique `wss://host/relay/<nonce>` URL. Verify [onboarding](https://www.twilio.com/docs/voice/conversationrelay/onboarding), [events](https://www.twilio.com/docs/voice/twiml/connect/conversationrelay) and [signatures](https://www.twilio.com/docs/usage/security). Verify `tokensPlayed` on the actual line. Do not bypass failed playback checks.
6. Give each rehearsal a fresh, separately named ledger on the mount. Stop taking new calls before changing fixtures. Archive prior synthetic ledgers under restricted access. The deployed inspector must run with the explicit remote `LEDGER_PATH` on that host. A local sample is independent of a remote call.
7. Monitor lease capacity, denied approvals, call failures, disk health, model failures and spend. The prototype reserves at most 12 call IDs for four minutes each. Each has 16 final prompts and four socket connections at most. Test simultaneous judges and reset access before releasing the number. No live monitoring or human transfer service has been provisioned.

### Judge call after acceptance

Enter the separately supplied demo PIN by keypad. Say **“Move West to noon.”** Interrupt with **“Keep West. Move East to one PM.”** Note the new reference. Wait for the full readback, then enter its four digits. For a recovery check, end the call after approval. Redial, authenticate and press star, the reference number, then pound. Use the number actually spoken, since reference numbers advance with proposals. “Status” reads only the newest receipt across the fixture. A missing receipt calls for operator review, never another blind write. Compare the receipt suffix, order version and hour to the inspector.

## Release status and scope

The [submission draft](docs/hackathon/submission.md) is in English. Internal Vietnamese planning and research are indexed in [the decision log](docs/architecture/adr/decision-log.md) and [source ledger](docs/references/source-ledger.md). Translate any additional materials included in the final submission. Deploy, test and publish only after the [release checks](harness/README.md) pass. Keep access available through the full judging period. See [MIT license](LICENSE) for the original project files. Third-party software and linked research retain their respective licenses.
