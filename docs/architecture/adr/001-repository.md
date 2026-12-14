# ADR 001 · Keep one npm application and group evidence by responsibility

Accepted 2026-12-14 ICT by the integration lead. Revisit before introducing a second release unit.

## Drivers

One private ESM package has two direct dependencies and 17 production modules. The HTTP entry reaches ten modules. There are no independent published packages. The gateway, transaction loop, inspection CLI and local MCP reader share a data contract. Moving source specifiers unnecessarily changes the input to file hashes, spawn paths and harnesses days before the first phone milestone. Separate owners are possible without separate repositories.

| Option | Isolation and ownership | Build and deploy | Navigation, risk and extensibility |
|---|---|---|---|
| A · Single package, internal modules | Node tests use temporary desks. Reviewers own boundaries by adapter, gateway and QA. | Retains npm ci, one lock, no compiler, one public service. | Short import graph, stable entrypoints. Enforce edges and separate research from specs now. |
| B · npm workspaces | Useful if the SDK or MCP has independent consumers, version ranges and release gates. | Adds manifests, packaging tests and publish contracts without a second deployable today. | Defer until a real consumer needs independent versioning or installation. |
| C · Multiple repositories | Appropriate when ownership requires separate credentials, deployment or legal controls. | Cross-repo contract releases, drift detection, independent CI, network and rollback risk. | Reject for the current single-desk prototype. Reopen if organizational isolation becomes mandatory. |

**Decision.** A. Preserve public paths in src and the flat tests glob. Keep the executable harness in its existing directory. Group audio, language and load by responsibility under benchmarks. Curated observations are cited with their fixture and runner. Keep generated data in ignored locations and release archives outside the checkout. Keep original claims accessible as history. No TS migration, workspace tooling, runtime framework or new dependency.

Use one [execution plan directory](../../exec-plans/) and one [knowledge index](../../index.md). Retain concise Codex pointers, focused skills and optional read-only review roles. Defer external SDD scaffolding until a measured coordination failure justifies its maintenance. The application still owns permissions, confirmation and outcomes. See [research](../../research/repository-engineering.md) and [runtime boundaries](../../../ARCHITECTURE.md).
