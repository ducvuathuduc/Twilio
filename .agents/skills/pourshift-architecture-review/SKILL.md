---
name: pourshift-architecture-review
description: Use to assess PourShift component boundaries, design changes, or provider selection against transaction invariants and maintained contracts. Skip direct implementation and live incidents.
---

# PourShift architecture review

- **Precondition** — A proposed boundary or architectural decision plus the current implementation and one concrete failure case.
- **Workflow** — Map authority and ownership, state, retries, timeout/missing-result semantics and evidence. Compare the smallest usable alternatives and show the impact on MVP, cost and reversibility.
- **References** — [ARCHITECTURE.md](../../../ARCHITECTURE.md), [001-repository.md](../../../docs/architecture/adr/001-repository.md), [transaction-protocol.md](../../../docs/specs/transaction-protocol.md)
- **Verification** — For claims about current behavior, use npm.cmd test on Windows or npm test elsewhere and cite the test. For a design only, record the acceptance case explicitly.
- **Failure handling** — When an assumption affects correctness or ownership, record it and block dependent changes until resolved.
- **Non-goals** — Provider provisioning, broad refactor and release sign-off.
