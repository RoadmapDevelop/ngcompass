# ARC-23 — Wrap Oxc TS/JS, CSS, and Angular parsers as ArtifactProviders

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Analysis Artifact Store & Infrastructure Ports](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `ARC-22` |

## Context & Goal

Place existing language parsers (`@ngcompass/ast`) and Angular template/semantic providers behind `ArtifactProvider`s consumed via `AnalysisArtifactStore`.

## Scope & Tasks

- [x] Wrap Oxc TypeScript/JavaScript parser (`typescript.ast`), CSS parser (`style.ast`), and source reader (`source.text`) as reusable language `ArtifactProvider`s.
- [x] Connect `angularAdapter` providers (`angular.template.ast`, `angular.type-checker`, `angular.project`) into `AnalysisArtifactStore`.
- [x] Decompose `packages/planner/src/plan-building/builder.ts` (615 LOC) into cohesive ≤300-line capability-planning modules and remove it from the exception manifest.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- All AST streams, template ASTs, and planner capability plans produce identical tasks and diagnostics.
- Expensive artifacts (TypeChecker, project graph) are created ONLY when at least one active rule declares that capability.

## Guidelines Compliance (`GUIDELINES.md`)

- Share Angular ASTs, TypeScript programs, and computed facts across rules — never re-parse per rule (`GUIDELINES.md` §7).

## Acceptance Criteria (Definition of Done)

- [x] Syntax-only runs never instantiate TypeScript Program or Angular TypeChecker.
- [x] Golden parity (`ARC-01`) and benchmarks (`ARC-02`) pass.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

