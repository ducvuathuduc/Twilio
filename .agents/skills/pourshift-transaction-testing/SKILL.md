---
name: pourshift-transaction-testing
description: Use to test deterministic PourShift write safety, approval scope, version conflicts, retry, receipt recovery, or idempotency. Skip microphone quality and generic provider research.
---

# PourShift transaction testing

- **Precondition** — A written invariant, synthetic seed and one expected change or refusal.
- **Workflow** — Reproduce at the normal entry path, fail the test, then isolate the minimum correction. Read the ledger with an independent connection. Assert the target row, preserved rows and receipt count.
- **References** — [transaction-protocol.md](../../../docs/specs/transaction-protocol.md), [engine.test.mjs](../../../tests/engine.test.mjs), [relay.test.mjs](../../../tests/relay.test.mjs)
- **Verification** — Run node --test tests/engine.test.mjs tests/relay.test.mjs then npm.cmd test on Windows or npm test elsewhere.
- **Failure handling** — Record the expected and actual state. Stop repeated checks when the same failure returns three times and preserve the fixture.
- **Non-goals** — Standing up live infrastructure, weakening the invariant or reusing production data.
