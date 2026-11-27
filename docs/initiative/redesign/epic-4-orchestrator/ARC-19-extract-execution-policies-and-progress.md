# ARC-19 — Extract Timeout, Retry, Memory, FailureIsolation policies and ProgressPublisher

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Decompose the Execution Orchestrator](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-17`, `ARC-18` |

## Context & Goal

Cross-cutting execution policies (timeout, retries, runtime memory pressure handling, failure isolation, progress reporting) are interleaved across `orchestrator.ts`.

## Scope & Tasks

- [x] Extract cohesive, independently testable policy modules: `TimeoutPolicy`, `RetryPolicy`, `MemoryPolicy`, `FailureIsolationPolicy`, and `ProgressPublisher`.
- [x] Ensure `ProgressPublisher` emits structured progress events so CLI stderr spinners/bars stay outside the analysis kernel.
- [x] Add unit tests simulating timeout, retry exhaustion, high-memory triggers, and isolated rule crashes.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- CLI stderr progress output, retry/fallback behavior, and error reporting remain identical to existing behavior.

## Guidelines Compliance (`GUIDELINES.md`)

- Distinguish user/config errors, rule failures, and internal analyzer failures (`GUIDELINES.md` §9).
- Avoid over-abstracting trivial policies — keep each policy small and direct (`GUIDELINES.md` §1).

## Acceptance Criteria (Definition of Done)

- [x] All policy unit tests pass including failure/recovery edge cases.
- [x] No `console`/`stderr` spinner calls remain inside core analysis logic.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

