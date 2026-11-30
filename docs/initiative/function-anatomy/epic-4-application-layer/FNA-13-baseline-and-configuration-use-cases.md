# FNA-13 — Refactor `src/application/baseline/` and `src/application/configuration/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Application Layer](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-02` |

## Context & Goal

Baseline matching/serialization and configuration validation/plugin loading contain deeply nested validation branches (nest=3–4) and 4–6 parameter signatures.

## Primary Hotspots

- `src/application/baseline/matching/apply.ts` — `applyBaseline` (66L, 4 params, nest=4)
- `src/application/baseline/serialization/format.ts` — `parseBaseline` (83L, nest=3)
- `src/application/configuration/health/checks/paths.ts` — `validatePaths` (85L, nest=3)
- `src/application/configuration/health/validator.ts` — `validateConfiguration` (48L, 6 params), `runSemanticChecks` (56L, 5 params)
- `src/application/configuration/plugin-loader.ts` — `loadSinglePlugin` (54L, 4 params, nest=4)

## Scope & Tasks

- [ ] Flatten validation and matching pipelines using guard clauses and cohesive pure predicates (`parseBaseline`, `applyBaseline`, `validatePaths`).
- [ ] Replace 4–6 parameter signatures in `validator.ts`, `apply.ts`, and `plugin-loader.ts` with typed domain objects.
- [ ] Keep boundary validation errors actionable and unchanged in user-facing wording.
- [ ] Remove all `baseline/` and `configuration/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Baseline file format, fingerprint matching, config schema validation, and plugin loading error messages remain 100% compatible.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `src/application/baseline/` and `src/application/configuration/`.
- [ ] Baseline and configuration unit/contract tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
