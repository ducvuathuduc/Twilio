# Engineering debt

| Owner | Evidence and risk | Exit condition |
|---|---|---|
| Language | [Unseen requests](../evidence/language/evaluation.md) still cause incomplete interpretation. A model that agrees with the local parser is not independent verification. | New paired tests, independent evaluation with permitted real speech and scoped model usage. |
| Voice | [Audio](../specs/audio-pipeline.md) has synthetic playback but no live PSTN confirmation of exact normalization or interruptions. | Authorized staging and redial evidence on a persistent volume. |
| Platform | [Load](../evidence/performance/load.md) records blocking SQLite and a 12-lease intake cap. | Measure budget, persistence, event-loop and overload on the intended host before production scaling. |
| Security | [Review](../evidence/security/review.md) covers one synthetic desk only. | Scope every real principal and resource. Test isolation and revocation before customer data. |
| Architecture | [Storage constructor](../../src/engine.mjs) retains a SQLite default. | Extract construction into the entrypoint when an external adapter actually needs a separate release or runtime. |
| Release | [Attestations](../../harness/release-evidence.json) are incomplete. No reviewed Git commit existed at migration. | Obtain human approval and real evidence before changing the public release state. |
