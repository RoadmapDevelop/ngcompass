# FNA-05 — Refactor `src/frameworks/angular/` graph builders and semantics

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Frameworks & Infrastructure Adapters](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-02` |

## Context & Goal

`src/frameworks/` has 66 functions across 13 files with 14 >30L, 10 >40L, 4 >3 params, and 6 >2 nesting levels (up to nest=5 in NgModule and import graph builders).

## Primary Hotspots

- `src/frameworks/angular/project/ngmodule-map-builder.ts` — `buildNgModuleMap` (74L, nest=5), `buildClassToFileMap` (nest=3)
- `src/frameworks/angular/project/import-graph-builder.ts` — `buildImportGraphs` (68L, nest=5)
- `src/frameworks/angular/project/component-graph-builder.ts` — `extractDecoratorAssetPaths` (49L, 4 params, nest=4), `buildComponentGraph` (48L, nest=3)
- `src/frameworks/angular/semantics/type-aware-context.ts` — `createTypeAwareAnalysisContext` (81L, 5 params), `loadTypeScriptProgram` (45L, 4 params)
- `src/frameworks/angular/semantics/angular-type-index.ts` — `createAngularTypeIndex` (93L factory)

## Scope & Tasks

- [ ] Flatten nesting in `ngmodule-map-builder.ts`, `import-graph-builder.ts`, and `component-graph-builder.ts` using guard clauses and single-purpose pure extraction helpers.
- [ ] Replace 4–5 parameter signatures in `type-aware-context.ts` and `extractDecoratorAssetPaths` with cohesive `readonly` input objects.
- [ ] Extract pure type-predicate helpers out of `createAngularTypeIndex` while preserving `WeakMap` memoization semantics and zero extra allocations.
- [ ] Remove all `src/frameworks/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Identical NgModule, import, and component graphs; identical `AngularTypeIndex` results and type-aware benchmark performance.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/frameworks/` entries remain in the legacy exception manifest.
- [ ] Type-aware and project-graph integration tests pass with zero regression.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
