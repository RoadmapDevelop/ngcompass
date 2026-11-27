# ARC-14 — Replace configureRuleExecutor() with constructor/factory injection

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Remove Global Mutable State](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-13` |

## Context & Goal

Audit finding: `packages/engine/src/execution/rule-executor.ts` stores a module-level `currentExecutor` mutated via `configureRuleExecutor()` from workers and startup.

## Scope & Tasks

- [x] Convert rule execution binding to constructor/factory injection (explicitly passed to runner/strategies/workers).
- [x] Remove `configureRuleExecutor()` and module-level mutable executor references from `packages/engine/src/execution/rule-executor.ts`.
- [x] Update worker initialization to construct its own scoped executor per worker instance.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- In-process and worker rule execution produce identical diagnostics and error handling.

## Guidelines Compliance (`GUIDELINES.md`)

- Eliminate hidden initialization order and module-level mutable state (`GUIDELINES.md` §3.2, §5).

## Acceptance Criteria (Definition of Done)

- [x] Zero references to `configureRuleExecutor` or module-level mutable executor remain.
- [x] All worker and engine tests pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

