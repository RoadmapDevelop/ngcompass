# Epic 8 — Product Extensions (Optional / Post-Core)

- **Phase:** Phase 8
- **Status:** Todo
- **Estimated Effort:** 10–15 dev-days (4–6 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Deliver high-value product capabilities enabled by the redesigned architecture — without modifying the analysis kernel — validating that the new extension points work in practice.

## Functional Parity Gate

> Purely additive capabilities; all existing CLI commands, default reporters, config formats, and rule behaviors remain 100% backward-compatible.

## Exit Criterion

Node API, Markdown/agent reporters, Git changed-files scopes, generated rule docs/schema, migration metadata, and external analyzer integrations ship cleanly via public extension contracts.

## Tickets (7)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-35`](./ARC-35-public-node-api.md) | Expose stable programmatic Node API (ngcompass/node) | `M` | P2 | `ARC-34` | Todo |
| [`ARC-36`](./ARC-36-markdown-and-agent-reporters.md) | Add Markdown and AI-agent-oriented reporters | `S` | P2 | `ARC-34` | Todo |
| [`ARC-37`](./ARC-37-git-changed-and-since-scopes.md) | Add --changed and --since <ref> Git analysis scopes | `M` | P2 | `ARC-34` | Todo |
| [`ARC-38`](./ARC-38-generated-rule-docs-and-config-schema.md) | Generate rule documentation, CLI catalog, and config JSON schema from RuleDefinition | `M` | P2 | `ARC-34` | Todo |
| [`ARC-39`](./ARC-39-angular-migration-recommendations-and-tiers.md) | Surface Angular migration commands and version compatibility tiers in diagnostics | `M` | P2 | `ARC-34` | Todo |
| [`ARC-40`](./ARC-40-external-analyzer-provider-and-dedup.md) | Define AnalyzerProvider contract and deterministic diagnostic deduplication | `M` | P2 | `ARC-34` | Todo |
| [`ARC-41`](./ARC-41-oxlint-and-angular-eslint-adapters.md) | Implement optional Oxlint and Angular ESLint integration adapters | `M` | P2 | `ARC-40` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

