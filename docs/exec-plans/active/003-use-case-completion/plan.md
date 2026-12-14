# 003 · Complete the dispatch journey

**Owner:** integration lead. Base 5e4bdb2, branch `phase-ii-6/use-case-completion`. Use [the current product scope](../../../product/requirements.md) and [the open safety plan](../002-language-safety/plan.md). Keep PS-04a open until all exact pairs pass. One synthetic desk, one change, no external dispatcher writes. No purchase, public deployment or automatic merge.

| Owner | Deliverable | Verification |
|---|---|---|
| QA | Freeze 300 independently labeled utterances and independent transaction tests before tuning | Distinct corpus and fixed digest, per-locale metrics, real SQLite reader and redial |
| Conversation intelligence | Ground model proposals in verified state | Reject unsupported scopes, ambiguity, invalid schema and stale results. Retain previous failure evidence |
| Model evaluation | Bounded actual inference on identical text | Up to 900 tournament requests, 256 output tokens each. Disclose usage, stops and sample size |
| Voice QA | Sonic → Ink and noise experiment | Sequential calls. Overall 10,000 estimated credit ceiling, 30 seconds per clip, no overage |
| Gateway | Explicit reauthentication and replay policy | Reproduce bare PIN and lost input first. Signed socket, playback, late result and exact lookup tests |
| Product | Authenticated, loopback-only operator console | Read-only queries, five views, redaction, validation and rate tests |
| Integration | AWS bundle, verification and PR | No sensitive files. Test deployment packaging, run offline gates and check PR CI. Real calls require provisioned inbound service |

## Milestones and boundaries

Baseline verified on main. Prior paired result 14/24. Trial account rechecked with zero Voice numbers. No PSTN experiment while this holds. Read-only AWS inventory found no Lightsail hosts in the target region. No paid resources authorized. Provider experiments use the existing credentials only in local processes. An admin balance query was unavailable. Keep the existing reservation policy and separate credit estimates from invoice data.

Revert application and operational changes as separate reviewed patches if necessary. Preserve all prior evaluation records, do not rewrite Git history, and never replace a ledger on rollback.

## Integration handoff · 14 Dec 2026

- Added a signed single-call Cartesia transport behind explicit selection, session-bound reconnect challenge, redacted desk events, private operator views, strict model decisions, deployment packaging and independent evidence. The separate trial-limited Relay route remains default. No caller identity or authority is restored from audio.
- Baseline 62 application tests, 10 harness tests, VTE and B+ both 108/108. Integrated `npm.cmd run verify` passed 92 application and 10 harness tests, with unchanged six replay scores. Inspected a fresh sample on a separate DB handle. Browser automation verified login, all five views, transaction lookup and lock against a seeded local desk. No real credentials or production DB were used in browser tests. The systemd installer passed shell syntax checks only.
- The initial application smoke stopped before verification in Phase II. The new measured [bounded smoke](../../../evidence/voice/provider-smoke-ii6.json) and [two-turn journey](../../../evidence/voice/journey-ii6.json) each recovered one synthetic transaction with real speech and inference APIs. No PSTN or human audio. An older run of the echo comparator remains below acceptance. [Model results](../../../evidence/language/models.md) include three failed OpenAI attempts, an interrupted rate-limited Groq trial and the separate PS-04a application probe. [Speech results](../../../evidence/voice/cartesia.md) document the poor VI result and matched voice follow-up.
- Attack surface checked by signed synthetic tests, host and origin restrictions, restricted operator schema and exact receipt reads. Remaining risks include false endpointing, permission isolation beyond one desk, incomplete replay provenance, STT quality, shared short codes and provider latency. No independent external security approval.
- Next owner: operator and voice QA. Authorize a staging host, enable eligible telephony and supply a consented inbound test before filming. Keep PS-04a open. Test new multilingual speech and held-out repairs before expanding the product claim. No automatic merge. See [release states](../../../evidence/releases/phase-ii-6.md).
