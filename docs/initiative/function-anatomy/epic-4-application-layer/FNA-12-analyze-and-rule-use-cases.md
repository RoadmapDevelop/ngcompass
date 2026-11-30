# FNA-12 — Refactor `src/application/use-cases/analyze/` and rule/init/cache use cases

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Application Layer](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-10` |

## Context & Goal

The `analyze` use-case steps contain the widest parameter lists in the repository (`runAnalysisStep` takes **13 parameters**, `applyBaselineStep` takes **8 parameters**), obscuring contracts and making unit testing cumbersome.

## Primary Hotspots

- `src/application/use-cases/analyze/steps.ts` — `runAnalysisStep` (59L, **13 params**)
- `src/application/use-cases/analyze/baseline.ts` — `applyBaselineStep` (55L, **8 params**)
- Remaining `use-cases/` handlers for `analyze`, `rules`, `cache`, and `init`.

## Scope & Tasks

- [ ] Replace 8–13 parameter signatures in `steps.ts` and `baseline.ts` with cohesive, strongly typed `readonly` input contracts (e.g., `AnalysisStepInput`, `BaselineStepInput`).
- [ ] Keep top-level use-case orchestrators at a single level of abstraction: validate → prepare → run → apply baseline → return result.
- [ ] Preserve the invariant that `applyBaseline` always executes strictly post-cache.
- [ ] Remove covered entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Identical analysis results, exit codes, cache behavior, and baseline suppression output.

## Acceptance Criteria (Definition of Done)

- [ ] Zero functions with >3 parameters remain in `use-cases/analyze/`, `rules`, `cache`, and `init`.
- [ ] Covered entries removed from legacy manifest.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
