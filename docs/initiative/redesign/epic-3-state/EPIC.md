# Epic 3 — Remove Global Mutable State

- **Phase:** Phase 3
- **Status:** In Progress
- **Estimated Effort:** 3–4 dev-days (1–2 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Eliminate all global registries, global executors, and process-global mutable caches so multiple independent analyses can execute concurrently in the same Node process without state leakage.

## Functional Parity Gate

> All CLI runs, custom rule configs, presets, and worker threads produce identical results with zero hidden initialization ordering bugs.

## Exit Criterion

Zero global mutable execution state remains; two concurrent analyses with different rule sets and configs run in one process with complete isolation.

## Tickets (3)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-13`](./ARC-13-inject-rule-registry-remove-global.md) | Replace getGlobalRegistry() with injected RuleRegistry instances | `M` | P0 | `ARC-10`, `ARC-11` | Done |
| [`ARC-14`](./ARC-14-inject-rule-executor-remove-global.md) | Replace configureRuleExecutor() with constructor/factory injection | `S` | P0 | `ARC-13` | Done |
| [`ARC-15`](./ARC-15-session-scoped-caches-and-concurrency-test.md) | Scope run-level caches to AnalysisSession and add concurrent isolation tests | `M` | P0 | `ARC-13`, `ARC-14` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

