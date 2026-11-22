# Epic 0 — Characterization, Parity & Safety Net

- **Phase:** Phase 0
- **Status:** In Progress
- **Estimated Effort:** 3–4 dev-days (1–2 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Lock down current observable behavior, performance baselines, and automated structure/architecture checks so every subsequent migration PR can prove zero functional regression.

## Functional Parity Gate

> Establishes the canonical behavioral baseline across all 10 CLI commands, all 48 built-in rules, and Console/JSON/SARIF/HTML outputs.

## Exit Criterion

Golden diagnostic/CLI/JSON/SARIF parity suites, cold/warm/memory benchmarks, and automated dependency-cycle + 300-line structure checks run green in CI.

## Tickets (3)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-01`](./ARC-01-golden-diagnostic-and-output-snapshots.md) | Golden diagnostic, CLI, JSON, and SARIF characterization suite | `M` | P0 | None | Done |
| [`ARC-02`](./ARC-02-performance-and-memory-benchmark-harness.md) | Cold, warm, type-aware, and peak-memory benchmark harness | `M` | P0 | `ARC-01` | Todo |
| [`ARC-03`](./ARC-03-architecture-and-structure-ci-checks.md) | Automated dependency-cycle, forbidden-import, and 300-line CI checks | `S` | P0 | None | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [x] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

