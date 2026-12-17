# Verification ledger

Windows, Node 22.23.5, npm 10.9.9, Codex CLI 0.172.0. Baseline independently reproduced before migration. No initial Git revision. The comparison uses source hashes and reruns without regenerating curated evidence. No paid inference, public deployment or PSTN request is part of these checks.

**Subsequent product work.** After independent structural sign-off, PS-04a changed only the application calendar guard and added a test plus an independent benchmark. The final application run passed 62/62 and the harness 8/8. The experimental [paired language gate](../002-language-safety/plan.md) still failed at this point. These results are separate from the structural comparison.

## Structural acceptance

| Check | Before | After |
|---|---|---|
| Application | `npm.cmd test` exit 0, 61/61 | 61/61 exit 0 before subsequent roadmap work. Two imports failed immediately after moves, then passed after path fixes. |
| Harness and orientation | Four tests passed | New missing gate, skill and old hook target failed first. Final 8/8 including negative hygiene tests and static orientation output. No untrusted shell command is executed. |
| Clean setup | Existing ws 8.23.2, Twilio 6.4.0 | Isolated ignored export, `npm.cmd ci --ignore-scripts --no-audit --no-fund` added 51 packages. Offline verify, demo and inspect exit 0. Earlier export had 7 harness tests, the final workspace includes one further anchor test. |
| Static graph and links | Independent graph found 17 production modules and no import cycle | `npm.cmd run check:docs`, `check:architecture`, `check:secrets`, `check:repo` and `verify` passed. Static ESM only. Computed dependencies and non-heading fragments require review. |
| Focused tests | Not split | Unit 17, contract 5, integration 18 all passed. They are subsets of the full application suite. |
| Transaction replay | 108 cases × 6, strict scores 108 / 6 / 102 / 108 / 84 / 106 | Identical VTE, A, B, B+, freshness-off and version-off scores. 18/18 recovery for VTE. No observed unauthorized, duplicate, stale or false success in VTE. |
| Language | V1 56/134 development and 7/28 positive, 0/28 negative held-out request reach. V2 47/84, 31/56, seen regression 78/84 | Same values, same frozen hash validation. Prior adverse guard regression passed. No new model inference. |
| Local operations | Demo and inspection paths listed by QA | Isolated new sample, West 10 v1 and East 13 v2 with one receipt. Local node server on free port 51725, recorded PID 28516, health and ready HTTP 200. Stopped that PID only. Security-stop, gateway admission, restore, MCP, ablation, lab, media and both audio-kit seeds passed. 64 WAVs and 308 frames preserved. |
| Release | Eight missing attestations, expected exit 1 | Still blocked independently of verification. No live provider, real PSTN, public host, hosted CI or deployment was exercised. |

Original semantic fixture digest `18f55746d93dfc00d4b2274513a4ba649958ceccc052c624bf6fcb24e6a5d934`. Original file hashes are in the manifest. Node warns that SQLite and VM modules are experimental. Linux and Windows CI use the same offline command, pinned action commits and no checkout credential persistence. A manual Linux artifact uses a Git path allowlist. This uncommitted checkout cannot reproduce git archive HEAD until a commit exists.

## Discovery and context experiment

Ran three fresh `codex.cmd debug prompt-input` CLI processes before changes and three after, using the same question covering eight routes. No model turn or prompt text was stored. This is a discovery measurement, not a timed human or model task. Global and local instruction text share the documented default 32 KiB ceiling, with no user/project byte override found. Local root guide is 4,624 bytes. Settings for the two project roles parsed with Python tomllib and were checked against 0.172.0 source. Project trust, actual role invocation and automatic native hook firing were not tested. Models and approval policy are inherited.

| Starting folder | Root guide before → after | Local skills | Serialized prompt bytes | Wall ms |
|---|---|---|---|---|
| root | yes → yes | 7 → 8 | 39,112 → 39,842 | 3,271 → 3,831 |
| src | no → yes | 0 → 8 | 35,086 → 39,857 | 2,846 → 2,753 |
| benchmarks | no → yes, plus scoped rules after | 0 → 8 | 35,098 → 41,016 | 2,623 → 2,907 |

A deterministic navigation probe loaded root AGENTS first and the context index only when the target string was missing. Targets were authorization contract, Twilio source, active transaction specification, latency runner, audio test, handoff, skill name and B+ result. The first and third share one authority. The first six targets were present within two reads before migration. The skill name and direct B+ result path were absent from both routers. After migration all eight were present in the root guide. Total guide reads across eight independent lookups went from 12 to 8. Raw bytes scanned went from 42,864 to 36,992 after trimming the first draft of the new guide (48,800). Path-string lookup alone cannot detect incorrect interpretation. The larger serialized prompts reflect restored instructions and additional skill metadata. Token use, incorrect model choices, live agent tool calls, time to complete a task, conflict-resolution quality and productivity gains were not measured. No claim of faster engineering follows from these probes.
