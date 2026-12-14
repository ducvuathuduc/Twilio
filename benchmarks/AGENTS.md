# Frozen benchmark rules

This scope supplements [the root playbook](../AGENTS.md). Read [the benchmark contract](../docs/specs/benchmark.md) and [evaluation index](../docs/evidence/benchmarks/overview.md) first.

- Keep authored scenarios, human labels, historical fingerprints and adverse observations immutable. Treat opened holdouts as regression data.
- Independent QA owns new labels and freezes them before model or runtime evaluation. Never supply the answer, adjudication or case ID to the interpreter.
- Compare against B+ on the same backend and approved inputs. Check actual effects and receipt history separately from language labels.
- Use only synthetic, isolated ledgers. Save new local output under ignored `artifacts/`. Promote only reviewed, sanitized evidence with provenance.
- Run `npm run bench`, `node benchmarks/language/run.mjs --validate` and the affected offline runner. Recheck hashes and inspect failures. Avoid `--write` on curated reports.
- Default checks never request paid inference or make calls. Do not turn on live flags without approved accounts, limits and an explicit stop condition.
