# ARC-12 — End-to-end fake FrameworkAdapter architecture test

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Dependency Direction & First-Party Angular Adapter](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-11` |

## Context & Goal

Epic 2 exit criterion requires proof that the analysis kernel is truly framework-neutral and decoupled from built-in Angular rules.

## Scope & Tasks

- [ ] Create an in-memory fake `FrameworkAdapter` (e.g., `fake-lang` with a custom capability token, fake artifact provider, and 1 test rule).
- [ ] Run a full analysis end-to-end through the kernel using only core + analysis + fake adapter — without importing `@ngcompass/rules` or any Angular module.
- [ ] Verify detection, capability planning, artifact materialization, rule execution, cache namespacing, and normalized diagnostic reporting.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Pure verification test; no behavior change to Angular analysis.

## Guidelines Compliance (`GUIDELINES.md`)

- Lives in `tests/architecture/` per `GUIDELINES.md` §10.
- No mocking of domain logic — uses real kernel + real fake adapter.

## Acceptance Criteria (Definition of Done)

- [ ] Fake-adapter E2E architecture test passes in CI.
- [ ] Static import check (`ARC-03`) confirms `core` and `analysis` contain zero Angular or built-in-rule imports.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

