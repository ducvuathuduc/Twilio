# Phase II.6 · Release decision

**HOLD.** The public [repository](https://github.com/ducvuathuduc/Twilio) and MIT license exist. This branch has synthetic dispatch data, live API experiments and signed local transport tests. It has no verified Twilio PSTN call, no authorized production dispatch integration and no public deployment. These are distinct acceptance layers.

| Gate | Status and evidence | Independent owner still required |
|---|---|---|
| release-identity | Pending final reviewed SHA and release archive. [Plan](../../exec-plans/active/003-use-case-completion/plan.md) | Release reviewer |
| live-model-and-audio | Partial. [Model comparison](../language/models.md) and [synthetic audio](../voice/cartesia.md). No human listening results. | Linguistic QA |
| twilio-pstn | Blocked. Account rechecked as Trial, zero Voice numbers. No calls attempted. [Resources](https://twilio.devpost.com/resources) | Consenting external tester |
| persistent-deploy | Blocked. No Lightsail instance, attached static IP, disk or instance snapshot in the target region. [Staging steps](../../operations/infrastructure.md) | Infrastructure operator |
| security-review | Local tests only. [Threat review](../security/review.md). Verify TLS, private access, retention and budget on staging. | Independent security reviewer |
| spend-and-approval | Limited tests authorized. No new subscription, infrastructure or overage approved. | Account owner |
| judge-access | Blocked on telephony and hosting. [Instructions](../../hackathon/submission.md) | Judge proxy outside the development environment |
| submission-assets | Draft. Repository and license available. Public English video and tested number outstanding. | Submission reviewer |

The offline release command remains intentionally blocked. Never change an attestation on the strength of a mocked transport. The branch review is separate from release approval. Keep the submitted service available through 17 February 2027 at 08:00 ICT if a release is later approved.
