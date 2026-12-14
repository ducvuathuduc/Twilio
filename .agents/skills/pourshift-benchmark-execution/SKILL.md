---
name: pourshift-benchmark-execution
description: Use to run, compare, or interpret PourShift benchmarks and ablations or define independent datasets with a fixed oracle, including B+. Skip ordinary unit-test tasks and unsupported live claims.
---

# PourShift benchmark execution

- **Precondition** — Named suite, fixture version, known comparison policy, runtime and permitted evidence layer.
- **Workflow** — Keep the oracle separate from the compiler, predeclare metrics, and rerun identical fixtures against all policies. Report case denominators, counts and uncertainty. Keep deterministic event, language, audio, live model and PSTN reports distinct.
- **References** — [AGENTS.md](../../../benchmarks/AGENTS.md), [benchmark.md](../../../docs/specs/benchmark.md), [RESULTS.md](../../../benchmarks/RESULTS.md)
- **Verification** — Run npm.cmd run bench on Windows or npm run bench elsewhere; use node benchmarks/coverage.mjs --holdout for the separate language run.
- **Failure handling** — Preserve previous reports. Record missing baselines, unexpected failures and NOT RUN scopes. Do not spend provider credits without authorization.
- **Non-goals** — Tuning by case ID, removing negatives, regenerating holdouts and extrapolating to production.
