# Yardline system map

The local studio supports two application paths. [Business assistants](harness/manage/assistants-store.mjs) own versioned questions, approved replies and a voice. The [knowledge session](src/knowledge-session.mjs) pins one profile for the call, checks the rehearsal PIN before speech processing and cancels pending work on interruption. Exact matches stay local. For related questions the [matcher](src/knowledge.mjs) sends only approved vocabulary and shortlisted FAQ questions to OpenAI. Only a valid index can select a saved answer. No ledger or arbitrary model-generated speech is available to this path. A [hashed credential directory](harness/manage/access.mjs) selects the [organization workspace](harness/manage/workspaces.mjs). A one-use handset grant pins the saved assistant and activity stream. The physical machine and the underlying speech services are shared.

The [private management listener](harness/manage/server.mjs) handles Twilio resources and studio settings separately from the [read-only operator](src/operator/server.mjs). The public showcase uses fictional [examples](harness/manage/examples.mjs) and rendered audio only. The [public route manifest](src/phone-routes.mjs) selects dispatch or an isolated FAQ session by signed destination and optional keypad choice. A new configuration is effective on the next approved gateway deployment. The public profile rejects the persistent-desk sync worker. A separately authorized [post-call worker](src/post-call.mjs) can stage one approved synthetic dispatch receipt per call for a capped test portal. It is off by default. A separately configured private gateway uses the [receipt reader](src/receipt-store.mjs) and [durable delivery queue](src/business-sync.mjs) after the call commits. The signed [employee transfer](src/employee-transfer.mjs) is opt-in and disabled on the current public line.

## Dispatch application

One private Node ESM package serves a single synthetic dispatch desk. The operation moves one pending order to another available hour on the same service day. No real plant, payment, truck or customer system is connected. See [the repository decision](docs/architecture/adr/001-repository.md) and [product requirements](docs/product/requirements.md).

```mermaid
flowchart TD
  Phone["Twilio Voice"] --> Interface["server.mjs · signed HTTP and WS"]
  Interface --> Public["public-admission.mjs · isolated practice calls and durable quotas"]
  Interface --> Admission["trial-admission.mjs · optional private trial budget"]
  Interface --> Stream["media-call.mjs · cancellation and playback marks"]
  Stream <--> Speech["speech.mjs · Cartesia, optional Vietnamese Nova-3"]
  Stream --> Application["relay.mjs · session, clarification and keypad"]
  Application --> Squad["dispatch-squad.mjs · intake, lookup, scheduling, recovery"]
  Squad --> Domain
  Interface -->|"Conversation Relay alternative"| Application
  Application --> Model["reason.mjs · structured proposal"]
  Model --> Route["route.mjs → intent.mjs"]
  Application --> Domain["engine.mjs · authority and approval"]
  Domain --> Contract["adapters/contract.mjs"]
  SQLite["adapters/sqlite.mjs"] --> Contract
  File["adapters/json.mjs"] --> Contract
  Domain -. "default constructor" .-> SQLite
  SQLite --> DB[("One local ledger")]
  Inspector["inspect.mjs"] -->|"read only"| DB
  MCP["mcp.mjs · one revision"] --> Reader["receipt-store.mjs · site allowlist"]
  Feed["receipt-feed.mjs · revision cursor"] --> Reader
  Reader -->|"read only"| DB
  Feed --> Events["dispatch-events.mjs · committed events"]
```

## Entrypoints and ownership

| Entry | Owner and contract |
|---|---|
| [npm start](src/server.mjs) | Platform validates POST /voice and WS signatures, leases and account binding. One public service, persistent private disk, [operations](docs/operations/infrastructure.md). No hosting configured here. |
| [Relay](src/relay.mjs) | Voice owns sequencing, locale switches, DTMF, playback evidence and cancellation. [Voice agent](docs/specs/voice-agent.md) |
| [Reasoning](src/reason.mjs) | Language owns scoped context, model agreement and [intent routing](docs/specs/intent-protocol.md). The original compiler remains available to reproduce the historical comparator. |
| [Engine](src/engine.mjs) | Transaction owner holds session authority and pending snapshot in RAM. The ledger owns revisions, availability, persisted changes and receipts. [Write rules](docs/specs/transaction-protocol.md) |
| [Adapter contract](src/adapters/contract.mjs) | Trusted local SQLite is the default. The file adapter is a single-writer alternative. The constructor still imports SQLite directly for compatibility. Inject a different adapter through the existing contract. |
| [Demo](src/demo.mjs), [inspector](src/inspect.mjs) and [MCP](src/mcp.mjs) | Local sample generator, read-only snapshot, separately launched scoped receipt reader. These do not represent separate released packages. |
| [Media Streams](src/media-call.mjs) and [playback](src/playback.mjs) | Explicit staging transport. Cartesia handles streaming recognition and synthesis. [Speech selection](src/speech.mjs) isolates optional Vietnamese transcription. |
| [Private browser handset](harness/handset/server.mjs) | Loopback development tool with its own ledger. Web Audio emits playback acknowledgments only for completed sources. It cannot submit events to the public gateway. |

## Two deployment boundaries

* The signed voice gateway owns the phone connection. The private operator remains on loopback. An English request for a specific historical reference is parsed separately before inference. A recovery hold still needs a new login, exact keypad lookup and receipt playback. Speech synthesis may reuse a successful socket only within a call. A new context ID is mandatory on every response. Abort, failure, idle timeout and hangup retire the socket.
* The [public sample](harness/showcase/build.mjs) precomputes synthetic scenarios and copies a closed set of files. It shares a pure event reducer and the view renderer. The [worker](harness/showcase/worker.mjs) has no credentials, database binding, inference route or write API. It serves only GET and HEAD. The optional [speech check](harness/voice-check.mjs) runs separately with local signatures and simulated playback. Its paid path needs explicit authorization.

Keep the single package until there is an independent adapter consumer or a need for separate deployment ownership. Use one ledger per isolated desk. Before allowing external writes, require an authenticated principal, a durable receiver cursor, atomic deduplication and reconciliation under a version mismatch or a lost acknowledgment. A source label is not a tenant isolation boundary.

## Dependency and trust boundaries

Interfaces call application logic. Domain rules are independent of HTTP, Twilio, WebSockets, Cartesia and LLM SDKs. The current persistence default is an explicit exception to fully inverted storage construction. Production modules must not import tests, evaluation corpora or developer tools. The [static check](harness/repository.mjs) parses ESM requests without running modules. Computed imports require review.

New speech suspends approval immediately. Only authenticated, unexpired keypad input after complete readback can commit the current proposal. Recheck business version and slot under the same write boundary. Record one receipt, report only verified outcomes and recover by exact reference. A historical receipt does not promise that the schedule is unchanged. See [security](docs/security/threat-model.md) and [audio](docs/specs/audio-pipeline.md).

SQLite mode is synchronous. Burst tests use separate synthetic ledgers. No multi-tenant isolation, production SLO, live PSTN result or universal exactly-once guarantee is implied by an offline pass.

## Customer care workspaces

An organization owns a separate assistant history, [service queue](harness/manage/cases.mjs) and browser session counters. The private launch grant binds a saved profile, locale, industry and authenticated member. Revisions preserve locale and industry with the profile. The caller can listen to approved topics or ask for help during an authenticated browser call. A local classifier suggests a category after a missed answer. Only explicit submission creates a service request. The call supplies no organization, assignee or approval authority.

Each request is idempotent within its organization. The transition from open to claimed uses the signed-in operator identity and revision. Only the claimant can resolve the case. No customer contact record, audio, transcript or outbound action is attached. The browser queue is independent of the public dispatch ledger and the HubSpot practice outbox. See [Studio operations](docs/operations/console.md) and [cross-industry evaluation](docs/research/customer-service-benchmark.md).
