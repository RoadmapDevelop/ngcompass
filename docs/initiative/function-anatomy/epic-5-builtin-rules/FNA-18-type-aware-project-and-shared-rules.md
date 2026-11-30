# FNA-18 — Refactor type-aware, project-level, and shared rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Built-in Rules](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-15` |

## Context & Goal

Complete `src/rules/` by refactoring all remaining flagged functions in type-aware, RxJS, security, performance, architecture/project-level, and `src/rules/shared/` rules.

## Scope & Tasks

- [ ] Enforce crisp two-stage structure (Stage 1: Oxc syntax pre-filter function → Stage 2: semantic `TypeChecker`/`AngularTypeIndex` verification function) in all refactored type-aware rules.
- [ ] Flatten deeply nested binding/teardown checks with guard clauses and cohesive helpers.
- [ ] Refactor all remaining flagged functions in `src/rules/shared/` and remaining `src/rules/angular/` domains.
- [ ] Remove all remaining `src/rules/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- 1:1 golden diagnostic parity across all 48 built-in rules and zero regression in type-aware analysis benchmarks.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/rules/` entries remain in the legacy exception manifest.
- [ ] All rule unit tests, anti-heuristic fixtures, and golden parity suites pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
