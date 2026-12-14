# Integration log

2026-12-14 ICT. Initial inventory identified one deployable, two direct dependencies and no Git directory. Fresh Codex prompt inspection from nested paths missed the project guide and skills. Initialized an empty local main branch with no templates, staging, commit or remote. Source code is not yet recorded in history. The release gate is independently blocked at eight attestations.

## Completed scope

**Before** the supplied root had 46 Markdown documents, loose evidence, two release archives, a chronological experiment directory and no Git root.

```text
.                         before
├── 46 Markdown files, package manifests, LICENSE, env template
├── src/, tests/, harness/, benchmarks/, phase2/, evidence/
├── .agents/, .codex/, .github/
└── two ZIPs, .samples/, node_modules/
```

```text
.                         after
├── AGENTS.md, ARCHITECTURE.md, README.md, LICENSE
├── package.json, package-lock.json, .env.example, .gitignore
├── src/                  unchanged in the structural batch
├── tests/                same runner with relocated imports
├── benchmarks/           baseline, audio, language, load, provider and recovery probes
├── docs/                 index, product, architecture/adr, specs, security, operations,
│                         engineering, evidence, research, references, hackathon, archive, exec-plans
├── harness/              mechanical policy and release gates
├── .agents/, .codex/, .github/
└── local only            .git/, artifacts/, .samples/, node_modules/
```

**Inventory.** [Manifest](manifest.csv) classifies 158 named files and a generated subtree of 918 files. Per-file metadata for the browser/audio subtree stays in the ignored local inventory. No credentials, cache contents or audio were needed to infer authority. 62 KEEP, 85 MOVE, one SUPERSEDE, six ARCHIVE and 922 local GENERATED entries. No byte-identical duplicates among the 154 non-generated files. The 92 relocated files comprise 55 under docs, 35 experiments under benchmarks and two ZIPs preserved in the sibling Twilio-releases directory. Audio and browser data moved together to ignored artifacts/audio. Four demo files remain under ignored .samples to preserve the existing CLI. Dependencies were excluded from ingestion.

The former context index was consolidated into [docs/index](../../../index.md). Historic transaction rules, original system design and red-team findings remain archived, linked to the current map. Phase II progress is a completed execution record. Former decision log and tech-stack analysis remain distinct. Research inputs from separate workstreams were consolidated into [one 144-URL ledger](../../../research/repository-engineering.md). Navigation-only indexes, inaccessible guesses and repeated links did not count. [OpenAI harness engineering](https://openai.com/index/harness-engineering/), [Codex instruction discovery](https://learn.chatgpt.com/docs/agent-configuration/agents-md), [Node module requests](https://nodejs.org/docs/latest-v22.x/api/vm.html) and [GitHub secure use](https://docs.github.com/en/actions/reference/security/secure-use) informed the principal checks.

**Decision.** [One deployable npm package](../../../architecture/adr/001-repository.md). No new runtime or development dependencies, extra framework, TypeScript rewrite or branch operations. The seven existing domain skills remain scoped. The new eighth skill addresses repository moves. Superpowers remains installed at user scope. Vendor installers, hosted servers, Playwright MCP and new planning frameworks were deferred. See [supply-chain review](../../../engineering/supply-chain.md) for provenance, configured MCP names, trust and external access limits.

**Independent review.** Reviewer F returned PASS on structural scope. Original ZIP paths and checksums matched all 152 code/document entries. All 17 production source files, the lockfile, frozen input and JSON results were unchanged. The historical benchmark runner and summary changed only the specification link. Reviewer identified a pre-existing out-of-range Phase I engine line link. Updated that historical reference to the extracted SQLite adapter. The [verification ledger](verification.md) records first failures as well as repairs.

**Limits.** Local Git initialization makes the repository discoverable but does not record a version. No commits, staging, remote operations, global config edits or releases. After this batch, [PS-04a](../../active/002-language-safety/plan.md) resumed the product roadmap independently. Any later behavior changes belong to that work.
