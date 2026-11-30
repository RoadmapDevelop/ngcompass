# FNA-10 — Refactor `src/analysis/coordinator/`, `policies/`, `aggregation/`, and `workspace/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Analysis Engine](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-07`, `FNA-09` |

## Context & Goal

Coordinator, execution policies, result aggregation, and workspace discovery form the orchestration backbone of `src/analysis/`. Functions here should read as flat, top-to-bottom orchestration steps with pure aggregation helpers cleanly separated.

## Scope & Tasks

- [ ] Audit and refactor all flagged functions in `src/analysis/coordinator/`, `policies/`, `aggregation/`, `models/`, and `workspace/`.
- [ ] Separate pure diagnostic sorting/deduplication/summary calculations from coordinator orchestration.
- [ ] Replace >3-parameter signatures with named `readonly` option/input types; flatten nesting to ≤2 levels.
- [ ] Remove covered entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Diagnostic ordering, summary metrics, workspace file discovery, and progress reporting remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `coordinator/`, `policies/`, `aggregation/`, `models/`, and `workspace/`.
- [ ] Golden characterization and workspace discovery tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
