# ARC-08 — Extract Angular workspace detection and project model behind angularAdapter

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Dependency Direction & First-Party Angular Adapter](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-07` |

## Context & Goal

Angular detection and project modeling currently live inside `packages/engine/src/context/project-context-builder.ts` (478 LOC), `packages/engine/src/context/angular-type-index.ts`, `packages/config/src/angular/`, and `packages/planner/src/resource-discovery/decorator-references.ts`.

## Scope & Tasks

- [ ] Create the first-party Angular adapter implementing `FrameworkAdapter<AngularProject>` (`id: "angular"`, `version: "1"`).
- [ ] Move/wrap Angular workspace detection (`angular.json`, `project.json`, Angular version detection) and project/component modeling behind `angularAdapter`.
- [ ] Decompose oversized `project-context-builder.ts` (478 LOC) into cohesive modules ≤300 lines each.
- [ ] Remove `project-context-builder.ts` from the 300-line exception manifest once decomposed.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Detected Angular version, projects, components, directives, pipes, services, and external template/style references match current behavior identically.
- All `project-context` rules and `visualize`/`graph`/`complexity`/`circular` commands produce identical output.

## Guidelines Compliance (`GUIDELINES.md`)

- Every new/refactored file ≤300 lines (`GUIDELINES.md` §3.1).
- Angular-specific types stay inside the Angular adapter boundary, never leaking into core.

## Acceptance Criteria (Definition of Done)

- [ ] `angularAdapter.detect()` and `angularAdapter.createProject()` pass integration tests on standalone, NgModule, and monorepo fixtures.
- [ ] Golden suite (`ARC-01`) passes with zero diffs.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

