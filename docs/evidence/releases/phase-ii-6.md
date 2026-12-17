# Phase II.6 · Release decision

**HOLD · 17 December 2026.** The public [repository](https://github.com/ducvuathuduc/Twilio) and MIT license exist. An AWS staging gateway and US phone number are configured. Public access to customer dispatch, a verified PSTN transaction and a release for judges are outside the evidence collected so far.

| Gate | Status and evidence | Independent owner still required |
|---|---|---|
| release-identity | Pending final reviewed SHA and release archive. [Plan](../../exec-plans/active/003-use-case-completion/plan.md) | Release reviewer |
| live-model-and-audio | Partial. [Model comparison](../language/models.md) and [synthetic audio](../voice/cartesia.md). No human listening results. | Linguistic QA |
| twilio-pstn | Waiting for a consenting inbound caller. Full account, approved profile, one US Voice number and POST webhook verified. The first [Voice SDK trial](../voice/rtc-trial-live.json) reached authentication and stopped before a change. No telephone destination. | Consenting external tester |
| persistent-deploy | Partial. One Lightsail host with attached IP, public TLS and [signed WSS probe](../voice/tls-gateway-probe.json). An isolated sample was readable across a service restart. Verify the final release, renewal and judge availability separately. [Operations](../../operations/infrastructure.md) | Infrastructure operator |
| security-review | Synthetic checks and independent engineering review. [Threat review](../security/review.md). Provider retention, caller isolation, account limits and the release configuration still need approval. | Independent security reviewer |
| spend-and-approval | Limited staging authorization. No auto-recharge, outbound calls, paid snapshots or overage changes. Reconcile the actual invoice and approve a separate judging window. | Account owner |
| judge-access | Private trial only. The rehearsal window, PIN and sample ledger are unsuitable for unrestricted judge access. [Instructions](../../hackathon/submission.md) | Judge proxy outside the development environment |
| submission-assets | Draft. Repository and license available. Public English video and tested number outstanding. | Submission reviewer |

The [Linux and Windows checks](https://github.com/ducvuathuduc/Twilio/actions/runs/49970131665) passed on a139974. The staging bundle built from its clean Git tree had SHA-256 `209bec6e6d3375ca3bf2108c24c9be4d08d84428f9a512cb7b53fdb4ce644e97`. The deployed gateway and engine matched the archive after restart. The authenticated staging desk showed West 10 v1, East 11 v1 and zero receipts. The separate WebRTC sample also retained both original orders. A successful deployment and a successful transaction remain independent checks.

The offline release command remains intentionally blocked. Never change an attestation on the strength of a mocked transport. The branch review is separate from release approval. Keep the submitted service available through 17 February 2027 at 08:00 ICT if a release is later approved.
