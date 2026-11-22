# ARC-15 — Scope run-level caches to AnalysisSession and add concurrent isolation tests

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Remove Global Mutable State](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-13`, `ARC-14` |

## Context & Goal

Audit and eliminate any remaining module-level mutable caches/maps across engine, planner, AST parsers, and rules so concurrent runs cannot cross-contaminate.

## Scope & Tasks

- [ ] Audit all module-level `Map`/`Set`/mutable variables across `engine`, `planner`, `ast`, `cache`, and `rules` (preserving read-only module-level constants and compiled `RegExp` caches).
- [ ] Introduce `AnalysisSession` owning per-run ephemeral caches and `AbortSignal` lifecycle, disposing cleanly at run completion.
- [ ] Add an integration test running two concurrent `analyze()` invocations in the same process with different rule sets, severities, and fixtures, asserting zero cross-leakage.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Single-run and warm-run performance match `ARC-02`; memory is released cleanly after each session.

## Guidelines Compliance (`GUIDELINES.md`)

- Keep read-only compiled regexes/constants at module scope for hot-path speed (`GUIDELINES.md` §8); scope mutable per-run state to `AnalysisSession`.

## Acceptance Criteria (Definition of Done)

- [ ] Concurrent dual-analysis isolation test passes reliably over repeated iterations.
- [ ] Peak memory does not grow across sequential runs in the same process.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

