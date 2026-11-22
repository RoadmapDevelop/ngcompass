# ARC-20 — Replace orchestrator.ts with thin AnalysisCoordinator and DiagnosticAggregator

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Decompose the Execution Orchestrator](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-19` |

## Context & Goal

With strategies and policies extracted, replace the 857-line `orchestrator.ts` with a small `AnalysisCoordinator` and a deterministic `DiagnosticAggregator`.

## Scope & Tasks

- [ ] Implement `AnalysisCoordinator` (`createPlan` → `strategies.execute` → `aggregator.aggregate`) as an ordered, readable sequence of named steps (≤150 lines).
- [ ] Implement `DiagnosticAggregator` owning deterministic sorting, deduplication, summary stats, and stage timing metrics.
- [ ] Retire/remove the monolithic `orchestrator.ts` and remove it from the `ARC-03` 300-line exception manifest.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- End-to-end analysis results, stats, timing telemetry, and deterministic diagnostic order match `ARC-01` byte-for-byte.

## Guidelines Compliance (`GUIDELINES.md`)

- Keep orchestration functions readable as an ordered series of named steps (`GUIDELINES.md` §3.2).
- Remove `orchestrator.ts` from legacy >300 LOC exceptions.

## Acceptance Criteria (Definition of Done)

- [ ] `AnalysisCoordinator` contains zero worker, parser, or cache-driver implementation details.
- [ ] All golden (`ARC-01`), benchmark (`ARC-02`), and architecture (`ARC-03`) checks pass.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

