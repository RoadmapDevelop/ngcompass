# Epic 3 — Analysis Engine (`analysis`)

- **Phase:** Phase 3
- **Status:** Done
- **Estimated Effort:** 4–6 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Refactor the largest and most complex module in the repository (`src/analysis/`: 130 files, 523 functions, 98 >30L, 68 >40L, 61 >3 params, 50 >2 nesting) into crisp, flat, single-abstraction functions without degrading cold, warm, or type-aware analysis throughput.

## Functional Parity Gate

> Every ticket must preserve 100% golden diagnostic parity and verify cold/warm/type-aware benchmark neutrality (`GUIDELINES.md` §8).

## Exit Criterion

Zero legacy debt entries remain in `tests/architecture/function-anatomy-exceptions.json` for `src/analysis/`, with benchmark parity confirmed across all execution modes.

## Tickets (5)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-07`](./FNA-07-execution-engine-and-definition-executor.md) | Refactor `src/analysis/execution/` and `src/analysis/analysis/` | `L` | P0 | `FNA-04`, `FNA-05` | Done |
| [`FNA-08`](./FNA-08-execution-strategies-and-child-runners.md) | Refactor `src/analysis/strategies/` | `M` | P1 | `FNA-07` | Done |
| [`FNA-09`](./FNA-09-artifact-stores-and-planning.md) | Refactor `src/analysis/artifacts/`, `planning/`, and `context/` | `M` | P1 | `FNA-06` | Done |
| [`FNA-10`](./FNA-10-coordinator-policies-and-aggregation.md) | Refactor `src/analysis/coordinator/`, `policies/`, `aggregation/`, and `workspace/` | `M` | P1 | `FNA-07`, `FNA-09` | Done |
| [`FNA-11`](./FNA-11-complexity-callgraph-and-project-analyzers.md) | Refactor `src/analysis/complexity/`, `callgraph/`, `project-graph/`, and `visualize/` | `M` | P1 | `FNA-02` | Done |

## Epic Verification Checklist

- [x] All 5 child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [x] All `src/analysis/` entries removed from legacy manifest.
- [x] Golden diagnostic parity and cold/warm/type-aware benchmark parity verified.
- [x] Epic Exit Criterion verified.
