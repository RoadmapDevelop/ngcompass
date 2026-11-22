# Epic 4 — Decompose the Execution Orchestrator

- **Phase:** Phase 4
- **Status:** Todo
- **Estimated Effort:** 6–8 dev-days (3–4 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Break up the 857-line `orchestrator.ts` into a small, readable `AnalysisCoordinator`, pluggable `ExecutionStrategy` implementations, independent execution policies, and a dedicated `DiagnosticAggregator`.

## Functional Parity Gate

> Task scheduling, worker parallelism, type-aware chunking, memory protection, cancellation (`AbortSignal`), progress output, and aggregated diagnostics remain 100% equivalent.

## Exit Criterion

`AnalysisCoordinator` contains workflow coordination only (≤150 lines), every extracted module is ≤300 lines, and golden + benchmark parity holds.

## Tickets (5)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-16`](./ARC-16-execution-strategy-registry-and-in-process.md) | Define ExecutionStrategy contracts and extract InProcessSyntaxStrategy | `M` | P1 | `ARC-15` | Todo |
| [`ARC-17`](./ARC-17-extract-worker-syntax-strategy-and-pool.md) | Extract WorkerSyntaxStrategy and standalone WorkerPool lifecycle | `M` | P1 | `ARC-16` | Todo |
| [`ARC-18`](./ARC-18-extract-type-aware-and-project-strategies.md) | Extract TypeAwareProcessStrategy and ProjectAnalysisStrategy | `M` | P1 | `ARC-16` | Todo |
| [`ARC-19`](./ARC-19-extract-execution-policies-and-progress.md) | Extract Timeout, Retry, Memory, FailureIsolation policies and ProgressPublisher | `M` | P1 | `ARC-17`, `ARC-18` | Todo |
| [`ARC-20`](./ARC-20-thin-analysis-coordinator-and-aggregator.md) | Replace orchestrator.ts with thin AnalysisCoordinator and DiagnosticAggregator | `M` | P1 | `ARC-19` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

