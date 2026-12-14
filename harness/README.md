# PourShift engineering checks

Start with [the context index](../docs/index.md) and [the engineering playbook](../AGENTS.md). Each checked-in skill is an original, local Markdown instruction file. No remote skill was installed. Each one declares its trigger and exclusion in metadata. The test checks those boundaries against eight positive and eight negative examples. Real Codex model selection has not been run as an experiment.

## Run locally

For a prepared checkout, run `npm.cmd run verify` for all portable offline checks. Use `npm.cmd run check:repo` for fast root, index, link, dependency, secret, skill and hook checks. `check:docs`, `check:architecture` and `check:secrets` are available separately. Targeted unit, contract and integration groups are smoke subsets. `npm.cmd test` remains the full application test suite. Check [the repository ADR](../docs/architecture/adr/001-repository.md) before changing dependency rules.

Run these commands from the workspace root with Node 22.23.5. Use `npm` in place of `npm.cmd` on macOS or Linux.

```powershell
node harness/gates.mjs secrets
node --test harness/gates.test.mjs harness/skill-routing.test.mjs
npm.cmd ci --ignore-scripts --no-audit --no-fund
npm.cmd test
npm.cmd run bench
node harness/gates.mjs release
```

The first five commands cover the core offline checks. CI also validates the language fixtures, runs the adversarial regression and tests emergency stop. A manual dispatch packages an offline review artifact for seven days using [upload-artifact](https://github.com/actions/upload-artifact). No hosted job ran here. Release is intentionally separate. It currently exits 1 because the committed evidence inventory is incomplete. It verifies explicit attestations only. It never dials, opens links, provisions services, runs paid models, changes trust or publishes.

## Evidence during engineering and release

| Checkpoint | How it is implemented |
|---|---|
| SessionStart | Repository Codex hook provides static orientation on startup, resume and compact. Requires Codex's ordinary repository trust and hook approval. The hook command is exercised in the local test. Actual invocation through a trusted Codex session was not attempted. |
| Task assignment / context checkpoint | Use the context index to select a skill and its minimum references. Record handoff using the engineering playbook. Checkpoint and task assignment are manual so they cannot cause background tool use. |
| Pre-tool / post-edit / pre-commit | Apply permissions in the current task. Use the secret checker before publication or commit and run targeted checks after editing. CI checks secrets and executes the harness tests and package tests. This workspace config installs only the orientation hook. |
| Release | A release owner reviews actual artifacts and records the attestation separately for the specific release. Run the release gate explicitly. Passing local or CI tests does not set evidence statuses. |

Codex CLI **0.172.0** was present locally. The repository hook uses only the documented SessionStart matcher and command fields. Its command reads no files or event data and produces static output. It does not change trust settings or use `onFailure`. [Official Codex hooks](https://learn.chatgpt.com/docs/hooks), [skill discovery](https://learn.chatgpt.com/docs/build-skills)

The scan catches selected credential forms and unexpected `.env` files, with a blank template allowed. Findings contain only relative path, line, and category. The scan excludes dependency, Git and generated local replay directories and does not inspect binary archives or secret stores. Manually check media and release archives for PINs, tokens, caller data and raw transcripts.

## Review the release

Copy the checked-in gate inventory to a private evidence file, retain its field names, and set each reviewed item to `{"status":"PASS","artifact":"redacted artifact ID","reviewer":"authorized evaluator"}` only after it passes. Run `node harness/gates.mjs release /path/to/reviewed-evidence.json`. Artifact review is manual. Keep PINs, secret values and private evidence out of public files. A nonzero exit blocks the requested release while leaving offline engineering checks usable.

| Required attestation | Artifact to review |
|---|---|
| release-identity | Selected version, immutable artifact digest, fixture hash, archived regression and benchmark runs. |
| live-model-and-audio | Authorized provider/model configuration, actual inference evidence and audio/listening results. Keep reported locale scope matched to tests. |
| twilio-pstn | Redacted actual call and redial checks, independent order and receipt observations. |
| persistent-deploy | Restart, recovery and volume evidence from published callback infrastructure, with human checks of network reachability. |
| security-review | Accepted findings, fixture-based authorization tests, sanitization, and review that credentials and caller data are absent. |
| spend-and-approval | Account owner, approved limits and budget through judgment, plus permission to deploy and publish. |
| judge-access | Verified dial-in and test instructions from outside the developer environment through the official judging end. |
| submission-assets | Public video, repository and detectable license, English materials, release linkage and signed-out checks. |
