---
name: pourshift-release-verification
description: Use to verify or prepare a specific PourShift release's engineering and hackathon evidence gates. Skip deployment, public submission and broad architecture work unless separately requested and authorized.
---

# PourShift release verification

- **Precondition** — Named release and release evidence reviewed by the authorized operator.
- **Workflow** — Compare the commit, fixture and results. Check each proof path independently. Treat case-level replay and signed loopback as local evidence, and record missing live artifacts separately.
- **References** — [submission.md](../../../docs/hackathon/submission.md), [phase-ii.md](../../../docs/evidence/releases/phase-ii.md), [README.md](../../../harness/README.md)
- **Verification** — Run node harness/gates.mjs secrets and node harness/gates.mjs release with the reviewed evidence file.
- **Failure handling** — Leave pending evidence blocked. State the exact gates and next owner. Generated checks provide no authorization to publish.
- **Non-goals** — Creating credentials, external contact, provisioning, spending or publishing.
