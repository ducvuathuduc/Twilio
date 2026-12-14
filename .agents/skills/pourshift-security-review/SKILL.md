---
name: pourshift-security-review
description: Use for defensive review of PourShift's own trust boundaries, secrets, access, data handling, or fail-closed behavior. Skip offensive testing, third-party probing, and unrelated release checks.
---

# PourShift security review

- **Precondition** — A named release or change, an authorized local synthetic fixture, and relevant trust boundaries.
- **Workflow** — Trace input to proposed intent and enforce ownership in the transaction layer. Review signatures, scopes, freshness, expiry, log redaction and storage. Describe findings and add defensive regression checks on owned fixtures.
- **References** — [threat-model.md](../../../docs/security/threat-model.md), [review.md](../../../docs/evidence/security/review.md), [server.mjs](../../../src/server.mjs)
- **Verification** — Run node harness/gates.mjs secrets and the local test suite; manually read changed paths. Secret scan only reports selected indicators.
- **Failure handling** — Record blocked checks and owner. Keep write access closed on any unresolved authority or data exposure issue.
- **Non-goals** — Exploit development, live attacks, provider probing or reading secret values.
