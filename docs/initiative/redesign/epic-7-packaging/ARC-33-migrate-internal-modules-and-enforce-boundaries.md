# ARC-33 — Move internal modules & tests into single package and enforce deep-import rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 7 — Single-Package Consolidation & Remaining Oversized Files](./EPIC.md) |
| **Size** | `L` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-32` |

## Context & Goal

Physical consolidation happens now that dependency boundaries are already proven in Epics 2–6. Enforce internal module boundaries so one npm package never degrades into a tangled monolith.

## Scope & Tasks

- [x] Move all 11 legacy packages into root `src/` following the exact mapping in [folder-structure.md](../folder-structure.md) §5 (`common` → `src/core`, `engine`+`planner`+`scanner` → `src/analysis` + `src/frameworks/angular` + `src/infrastructure`, `ast` → `src/languages` + `src/frameworks/angular`, `cache` → `src/core/ports` + `src/analysis/artifacts` + `src/infrastructure/cache`, `baseline`+`config` → `src/application`, `rules` → `src/rules`, `reporters` → `src/reporters`, `cli` → `src/cli` + `src/application`).
- [x] Consolidate all unit, integration, contract, regression, architecture, and performance tests and fixtures under top-level `tests/` per [folder-structure.md](../folder-structure.md) §2.
- [x] Upgrade `ARC-03` architecture tests to strictly enforce the Allowed Dependency Matrix in [folder-structure.md](../folder-structure.md) §4 (forbid deep imports across internal modules, forbid cycles, forbid `*.spec.ts`/fixtures inside `src/`, and verify `core`/`analysis` have zero Angular or `node:fs` imports).

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- 100% of existing tests, golden snapshots (`ARC-01`), and benchmarks (`ARC-02`) pass after consolidation.

## Guidelines Compliance (`GUIDELINES.md`)

- Strong separation between production code (`src/`), tests (`tests/`), and generated artifacts (`GUIDELINES.md` §10, §11).

## Acceptance Criteria (Definition of Done)

- [x] All architecture tests pass with zero allowlist entries.
- [x] Full test suite, typecheck, and golden parity pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

