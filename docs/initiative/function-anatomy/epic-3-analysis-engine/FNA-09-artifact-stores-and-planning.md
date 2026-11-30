# FNA-09 — Refactor `src/analysis/artifacts/`, `planning/`, and `context/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Analysis Engine](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-06` |

## Context & Goal

Artifact stores (`createCachedArtifactStore` 236L, `createAnalysisArtifactStore` 205L), task planning, and session context builders have monolithic closure factories and multi-parameter signatures.

## Primary Hotspots

- `src/analysis/artifacts/cached-artifact-store.ts` — `createCachedArtifactStore` (236L factory)
- `src/analysis/artifacts/artifact-store.ts` — `createAnalysisArtifactStore` (205L factory)
- `src/analysis/planning/` & `src/analysis/context/` functions exceeding 30L, 3 params, or 2 nesting levels.

## Scope & Tasks

- [ ] Extract cohesive module-private helpers (cache lookup, compute-once memoization, metrics recording, invalidation) out of `createCachedArtifactStore` and `createAnalysisArtifactStore`.
- [ ] Group planning/context parameter lists >3 into typed domain contracts.
- [ ] Preserve session isolation (zero module-level mutable state).
- [ ] Remove `src/analysis/artifacts/`, `planning/`, and `context/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Compute-once artifact guarantees, cache-hit metrics, and concurrent session isolation remain 100% intact.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `artifacts/`, `planning/`, and `context/`.
- [ ] Artifact invalidation and concurrency tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
