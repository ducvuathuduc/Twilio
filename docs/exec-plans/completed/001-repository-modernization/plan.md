# 001 · Repository modernization

Owner: integration lead. Scope: reorganize documentation, measured experiments, policy and developer configuration in the existing npm ESM application. Do not change transaction behavior, publish, spend credits, migrate runtime frameworks, install packages beyond the locked clean-install test, or change global trust.

1. Inventory original paths, dependencies and authority. Verify against the untracked workspace, original ZIP hashes and [manifest](manifest.csv).
2. Reproduce the original 61 application tests, four harness tests, six replay policies, language scores and native instruction discovery. See [verification](verification.md).
3. Choose a single package, move knowledge before experiments, update links, script paths and CI. Compare the fixture and raw evidence digests, inspect disagreements and run offline gates.
4. Introduce scoped rules, context routes, read-only reviewers and lightweight checks. Reopen CLI prompts from three directories and commission an independent review.
5. Close this plan after review and route the next unblocked work through the active plan. [Task log](tasks.md) · [progress](progress.md).

**Rollback.** This checkout originally had no Git history. Keep a local snapshot of original code and documents plus hashes, including unchanged files. Before reversing a move, compare both endpoints with the manifest and check for subsequent edits. Restore individual originals only into vacant paths. If paths diverged, preserve both and reconcile manually. Reverse configuration, experiment and documentation batches in that order. Never restore a database from a code snapshot. Return the ignored audio directory and the two named release archives to their manifest paths only if still needed. Keep local Git metadata intact.
