# ARC-17 — Extract WorkerSyntaxStrategy and standalone WorkerPool lifecycle

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Decompose the Execution Orchestrator](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-16` |

## Context & Goal

Worker lifecycle, task batching, cancellation, and cleanup should be cleanly encapsulated behind `WorkerSyntaxStrategy` and a dedicated `WorkerPool`.

## Scope & Tasks

- [x] Extract `WorkerSyntaxStrategy` delegating parallel syntax batches to a clean `WorkerPool`.
- [x] Ensure deterministic worker startup, `AbortSignal` cancellation, explicit `EventEmitter` listener cleanup, and graceful shutdown.
- [x] Ensure worker errors isolate cleanly without hanging the parent process.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Multi-worker diagnostic ordering remains deterministic and matches `ARC-01` golden output.
- Cold syntax-only parallel speed matches `ARC-02`.

## Guidelines Compliance (`GUIDELINES.md`)

- Keep files ≤300 lines and functions cohesive (`GUIDELINES.md` §3).

## Acceptance Criteria (Definition of Done)

- [x] Worker pool tests cover normal execution, worker crash recovery, and cancellation without leaked handles.
- [x] Golden parity and cold benchmark pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

