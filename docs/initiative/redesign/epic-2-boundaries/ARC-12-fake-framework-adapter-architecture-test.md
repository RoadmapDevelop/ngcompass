# ARC-12 — End-to-end fake FrameworkAdapter architecture test

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Dependency Direction & First-Party Angular Adapter](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | `ARC-11` |

## Context & Goal

Epic 2 exit criterion requires proof that the analysis kernel is truly framework-neutral and decoupled from built-in Angular rules.

## Scope & Tasks

- [x] Create an in-memory fake `FrameworkAdapter` (`fake-lang` with custom capability tokens, fake artifact providers, and custom rules).
- [x] Run a full analysis end-to-end through the kernel (`runKernelAnalysis`) using only core + analysis + fake adapter — without importing `@ngcompass/rules` or any Angular module.
- [x] Verify detection, capability planning, artifact materialization deduplication, rule execution, cache namespacing, and normalized diagnostic reporting.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Pure verification test; no behavior change to Angular analysis.

## Guidelines Compliance (`GUIDELINES.md`)

- Lives in `tests/architecture/` per `GUIDELINES.md` §10.
- No mocking of domain logic — uses real kernel + real fake adapter.

## Acceptance Criteria (Definition of Done)

- [x] Fake-adapter E2E architecture test passes in CI.
- [x] Static import check (`ARC-03`) confirms `core` and `analysis` contain zero Angular or built-in-rule imports.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

