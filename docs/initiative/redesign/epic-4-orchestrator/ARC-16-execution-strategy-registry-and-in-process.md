# ARC-16 — Define ExecutionStrategy contracts and extract InProcessSyntaxStrategy

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Decompose the Execution Orchestrator](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-15` |

## Context & Goal

`packages/engine/src/execution/orchestrator.ts` (857 LOC) currently mixes workflow coordination with in-process execution, worker pooling, type-aware chunking, retries, memory checks, and aggregation.

## Scope & Tasks

- [ ] Define `ExecutionStrategy`, `ExecutionPlanSlice`, and `ExecutionStrategyRegistry` contracts.
- [ ] Extract `InProcessSyntaxStrategy` handling small/single-thread syntax execution using the single-pass engine.
- [ ] Add focused unit tests for strategy selection and in-process execution.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- In-process syntax analysis produces identical diagnostics and timing behavior.

## Guidelines Compliance (`GUIDELINES.md`)

- Each strategy lives in its own focused file ≤300 lines (`GUIDELINES.md` §3.1).
- Preserve hot-path single-pass execution without adding per-node indirection (`GUIDELINES.md` §8).

## Acceptance Criteria (Definition of Done)

- [ ] `InProcessSyntaxStrategy` passes unit & golden tests.
- [ ] Zero performance regression on syntax-only runs.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

