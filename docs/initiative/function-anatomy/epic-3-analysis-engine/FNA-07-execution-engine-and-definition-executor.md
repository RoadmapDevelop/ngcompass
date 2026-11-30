# FNA-07 — Refactor `src/analysis/execution/` and `src/analysis/analysis/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Analysis Engine](./EPIC.md) |
| **Size** | `L` |
| **Priority** | P0 |
| **Status** | Open |
| **Dependencies** | `FNA-04`, `FNA-05` |

## Context & Goal

`src/analysis/execution/` and `src/analysis/analysis/` contain the single-pass execution hot path and the highest nesting/length hotspots in the entire analyzer.

## Primary Hotspots

- `src/analysis/execution/single-pass-engine.ts` — `runSinglePassAnalysis` (215L, nest=3), `dispatchTemplateHandlers` (49L, 7 params, nest=5)
- `src/analysis/execution/definition-executor.ts` — `executeDefinitionsOnArtifacts` (126L, 4 params, nest=5)
- `src/analysis/analysis/kernel-runner.ts` — `runKernelAnalysis` (118L, nest=5)

## Scope & Tasks

- [ ] Decompose `runSinglePassAnalysis` into clearly named orchestration stages (listener setup, AST dispatch, template/style dispatch, teardown) while keeping the per-node dispatch loop flat and allocation-free.
- [ ] Replace `dispatchTemplateHandlers`'s 7-parameter signature with a single `TemplateDispatchContext` object and flatten its 5-level nesting with guard clauses.
- [ ] Decompose `executeDefinitionsOnArtifacts` and `runKernelAnalysis` into cohesive single-abstraction helpers (≤2 nesting levels).
- [ ] Remove `src/analysis/execution/` and `src/analysis/analysis/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Zero diagnostic ordering, count, or fingerprint changes; record before/after cold and warm benchmark numbers.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `src/analysis/execution/` and `src/analysis/analysis/`.
- [ ] Cold/warm benchmarks show zero regression; golden parity suite passes 100%.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
