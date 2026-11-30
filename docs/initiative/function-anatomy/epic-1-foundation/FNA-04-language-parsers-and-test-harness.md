# FNA-04 — Refactor `src/languages/` and `src/testing/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 1 — Foundation & Leaf Layers](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-02` |

## Context & Goal

`src/languages/` (65 functions: 6 >30L, 1 >40L, 2 >3 params, 1 >2 nesting) and `src/testing/` (6 functions: 1 >40L) are small, high-leverage targets. `src/languages/` sits directly on the AST parsing/visiting hot path, so refactoring must preserve zero-allocation traversal performance.

## Primary Hotspots

- `src/languages/context/analysis-context.ts` — `createAnalysisContext` (85L factory)
- `src/languages/visitor.ts` — `walkProgram` (37L, nest=5)
- `src/languages/analyzers/template-analyzer.ts` — `visitBlock` (36L, 4 params), `visitAttributes` (28L, 4 params)
- `src/testing/fake-framework.ts` — `createFakeFrameworkAdapter` (44L)

## Scope & Tasks

- [ ] Flatten `walkProgram` in `src/languages/visitor.ts` using guard clauses and cohesive child-traversal helpers without introducing per-node closure allocations.
- [ ] Group repeated traversal parameters in `template-analyzer.ts` (`visitBlock`, `visitAttributes`) into a single read-only visitor context object.
- [ ] Extract cohesive helpers from `createAnalysisContext` and `createFakeFrameworkAdapter`.
- [ ] Remove all `src/languages/` and `src/testing/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Zero diagnostic or AST traversal behavior changes; verify cold/warm benchmark parity on parser/visitor paths.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/languages/` and `src/testing/` entries remain in the legacy exception manifest.
- [ ] Benchmark parity confirmed for AST traversal.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
