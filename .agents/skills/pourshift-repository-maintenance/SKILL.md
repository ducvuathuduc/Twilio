---
name: pourshift-repository-maintenance
description: Use for PourShift repository migration, instruction routing, stale plans, duplicate specifications, broken links and dependency boundaries. Skip business logic changes and provider experiments.
---

# Maintain project structure

- **Precondition** — Identify current paths, ownership, Git status and baseline from [the index](../../../docs/index.md).
- **Workflow** — Trace consumers before moving a file. Record the mapping in the active plan, keep frozen datasets intact, update links and CI, and retire competing guidance.
- **References** — [Architecture](../../../ARCHITECTURE.md), [checks](../../../harness/README.md).
- **Verification** — With Node and npm, run `npm run check:repo` and `npm run verify`. For discovery changes inspect `codex debug prompt-input` from root and the relevant nested directory without saving private prompt contents.
- **Failure handling** — Identify the first changed consumer, fix it, then rerun. Report original failures separately. Never clobber unrelated files.
- **Non-goals** — Installing frameworks, changing global configuration, altering release evidence or making a public release.
