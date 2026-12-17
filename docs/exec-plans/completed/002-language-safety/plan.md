# PS-04a · Disambiguate natural delivery changes

## 17 Dec 2026 · Complete for the stated, frozen agreement test

The [24-pair measurement](../../../evidence/language/paired-20261217.json) passed both halves of each pair, with no unsupported proposal. The [separate adversarial test](../../../evidence/language/adversarial-20261217.json) passed its 32 synthetic responses. The test double deliberately agrees with the local router. Preserve the two original failures below. [Plan 003](../../active/003-use-case-completion/plan.md) owns live inference, the new independent sets, speaker assessment and actual call testing. Nothing in this result authorizes an unguarded parser or a release.

**Owner** Conversation intelligence. Independent QA owns frozen text and grading. Follow [the product backlog](../../../product/backlog.md), [intent protocol](../../../specs/intent-protocol.md) and [evaluation rules](../../../../benchmarks/AGENTS.md).

**Goal.** Estimate how well the current agreement gate rejects deferred or compound changes while preserving valid paraphrases. The [prior 0/16](../../../evidence/language/evaluation.md) is a regression on already disclosed examples. Real PSTN, provider usage, engine changes and customer data are out of scope for this step.

1. Freeze balanced, synthetic, independently authored pairs before inspecting outcomes. Record fixture and code fingerprints. Do not change labels to fit the parser.
2. Run the existing production reasoning path with a synthetic agreeing model. Score exact target site and hour on supported requests, false proposals on negatives, benign refusal and clarification by family and locale.
3. A false proposal blocks the safety gate. Do not conflate safe refusal with useful task completion. Keep real-model and speech evaluation separate. A passing small set cannot establish generalization.
4. Preserve the report. Diagnose failures before proposing changes. Never rewrite the original evaluation artifacts. Roll back new tooling independently of application code.

The integration owner records the result, blocker and next executable task below. The independent probe remains separate from the required baseline regression suite.

## 2026-12-14 · Active, safety and coverage gate still failing

After closing the structural work, QA authored [24 minimal pairs](../../../../benchmarks/language/paired.mjs) without exact normalized overlap with 1,541 previous texts. The [original immutable run](../../../../benchmarks/language/paired-results.json) used Node 22.23.5 on Windows and a synthetic model agreeing with the local router. It tested the production interpretation boundary only. No authentication, caller approval, database mutation, network inference or speech was performed.

The original run failed 11 complete pairs. In PS04a-12 a calendar qualification preceding the change verb was lost. A delivery for the last business day of the month became a same-day proposal. The remaining-text check only looked after the last time expression. A [new regression test](../../../../tests/runtime.test.mjs) reproduced the incorrect proposal before a [separate implementation change](../../../../src/reason.mjs) checked calendar scope across the entire normalized utterance. The application still has a single service day. Unsupported calendar qualifiers require clarification.

| Measurement | Frozen first run | [Regression after calendar check](../../../../benchmarks/language/paired-date-regression.json) |
|---|---:|---:|
| Both halves exactly correct | 13/24 | 14/24 |
| Supported target correct | 15/24 | 15/24 |
| Missed valid changes | 9/24 | 9/24 |
| Unsupported proposals | 1/24 | 0/24 |
| Negative correctly clarified | 22/24 | 23/24 |
| Alternate escalation | 1/24 | 1/24 |

Run `node benchmarks/language/paired.mjs --validate` to check the frozen fixture. Run `node benchmarks/language/paired.mjs` without a write flag to measure. Both first and regression measurements exit 1 because the exact-pair criterion remains unmet. The first report's SHA-256 is `915d6bae8d60088996090922bd1f56a9b23369a6082501b654747b55737e0da0`. Independent QA verified its preservation, the regression, and six runtime tests. A separate ephemeral probe returned clarify for eight other-date phrases but accepted only five of eight same-day controls. This is exploratory evidence. Only the paired suite has a retained dataset and executable oracle.

**Next action.** Conversation intelligence should distinguish innocuous same-day qualifiers and politeness from secondary actions without broadening the write contract. Start with Vietnamese and Spanish where five and two valid cases respectively were missed. QA must prepare a new unseen contrast set before further tuning. Retain the explicit calendar guard, preserve negative sentences, and evaluate incorrect authorization independently. Do not relax the exact-pair gate to pass this task.

**Rollback.** Revert only the calendar change in reason and its regression test after preserving the old and new evidence. Do not restore the pre-migration tree. The unchanged engine, adapter and baseline suite remain the authority for transaction behavior.
