# PourShift system map

One private Node ESM package serves a single synthetic dispatch desk. The operation moves one pending order to another available hour on the same service day. No real plant, payment, truck or customer system is connected. See [the repository decision](docs/architecture/adr/001-repository.md) and [product requirements](docs/product/requirements.md).

```mermaid
flowchart TD
  Phone["Twilio Voice"] --> Interface["server.mjs · signed HTTP and WS"]
  Interface --> Admission["trial-admission.mjs · optional private trial budget"]
  Interface --> Stream["media-call.mjs · cancellation and playback marks"]
  Stream <--> Speech["speech.mjs · Cartesia, optional Vietnamese Nova-3"]
  Stream --> Application["relay.mjs · session, clarification and keypad"]
  Interface -->|"Conversation Relay alternative"| Application
  Application --> Model["reason.mjs · structured proposal"]
  Model --> Route["route.mjs → intent.mjs"]
  Application --> Domain["engine.mjs · authority and approval"]
  Domain --> Contract["adapters/contract.mjs"]
  SQLite["adapters/sqlite.mjs"] --> Contract
  File["adapters/json.mjs"] --> Contract
  Domain -. "default constructor" .-> SQLite
  SQLite --> DB[("One local ledger")]
  Inspector["inspect.mjs and mcp.mjs"] -->|"read only"| DB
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

## Dependency and trust boundaries

Interfaces call application logic. Domain rules are independent of HTTP, Twilio, WebSockets, Cartesia and LLM SDKs. The current persistence default is an explicit exception to fully inverted storage construction. Production modules must not import tests, evaluation corpora or developer tools. The [static check](harness/repository.mjs) parses ESM requests without running modules. Computed imports require review.

New speech suspends approval immediately. Only authenticated, unexpired keypad input after complete readback can commit the current proposal. Recheck business version and slot under the same write boundary. Record one receipt, report only verified outcomes and recover by exact reference. A historical receipt does not promise that the schedule is unchanged. See [security](docs/security/threat-model.md) and [audio](docs/specs/audio-pipeline.md).

SQLite mode is synchronous. Burst tests use separate synthetic ledgers. No multi-tenant isolation, production SLO, live PSTN result or universal exactly-once guarantee is implied by an offline pass.
