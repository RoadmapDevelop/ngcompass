# ARC-33 — Move internal modules & tests into single package and enforce deep-import rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 7 — Single-Package Consolidation & Remaining Oversized Files](./EPIC.md) |
| **Size** | `L` |
| **Priority** | P1 |
| **Status** | Todo |
| **Dependencies** | `ARC-32` |

## Context & Goal

Physical consolidation happens now that dependency boundaries are already proven in Epics 2–6. Enforce internal module boundaries so one npm package never degrades into a tangled monolith.

## Scope & Tasks

- [ ] Move `common` → `src/core`, `engine`+`planner`+`scanner` → `src/analysis`, `ast` → `src/languages` + `src/frameworks/angular`, `cache` → `src/analysis` ports + infrastructure adapters, `baseline`+`config` → `src/application`, `rules` → `src/rules`, `reporters` → `src/reporters`, `cli` → `src/cli`.
- [ ] Move all unit/integration/contract/architecture/regression tests under `tests/` mirroring capabilities.
- [ ] Upgrade `ARC-03` architecture tests to forbid deep imports across internal modules (e.g., importing `../core/internal/...` instead of `../core`), forbid cycles, and verify `core`/`analysis` have zero Angular imports.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- 100% of existing tests, golden snapshots (`ARC-01`), and benchmarks (`ARC-02`) pass after consolidation.

## Guidelines Compliance (`GUIDELINES.md`)

- Strong separation between production code (`src/`), tests (`tests/`), and generated artifacts (`GUIDELINES.md` §10, §11).

## Acceptance Criteria (Definition of Done)

- [ ] All architecture tests pass with zero allowlist entries.
- [ ] Full test suite, typecheck, and golden parity pass.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

