# ARC-18 — Extract TypeAwareProcessStrategy and ProjectAnalysisStrategy

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Decompose the Execution Orchestrator](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-16` |

## Context & Goal

Type-aware chunked TypeScript Program execution and cross-file/project-level rules (`project-context`, graph/complexity/circular) currently share orchestration code in `orchestrator.ts`.

## Scope & Tasks

- [x] Extract `TypeAwareProcessStrategy` encapsulating chunked program execution, memory guards, and process/worker isolation for type-aware tasks.
- [x] Extract `ProjectAnalysisStrategy` encapsulating project-scoped rules and cross-file analyzers.
- [x] Ensure both strategies declare the capability classes they handle so the planner routes work cleanly.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Type-aware diagnostics, project-context diagnostics, and peak memory match `ARC-01` and `ARC-02`.

## Guidelines Compliance (`GUIDELINES.md`)

- Keep type-aware failure isolation intact so a crash in one chunk does not corrupt unrelated diagnostics (`GUIDELINES.md` §9).

## Acceptance Criteria (Definition of Done)

- [x] Integration tests verify type-aware chunking, failure isolation, and project-level rules.
- [x] Peak memory on type-aware benchmark stays within baseline budget.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

