# FNA-11 — Refactor `src/analysis/complexity/`, `callgraph/`, `project-graph/`, and `visualize/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 3 — Analysis Engine](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-02` |

## Context & Goal

The secondary analyzers (`complexity/`, `callgraph/`, `project-graph/`, `visualize/`) combine pure graph/metric algorithms with AST traversal and formatting. Separating pure metric/graph calculations from traversal makes them straightforward to read and unit-test independently.

## Scope & Tasks

- [ ] Audit and refactor all flagged functions in `src/analysis/complexity/`, `callgraph/`, `project-graph/`, and `visualize/`.
- [ ] Separate pure graph/complexity calculations from AST/file traversal and diagram data assembly.
- [ ] Eliminate >3-parameter signatures and flatten deeply nested loops/conditionals with guard clauses.
- [ ] Remove covered entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- `circular`, `complexity`, `graph`, and `visualize` CLI/programmatic outputs remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `complexity/`, `callgraph/`, `project-graph/`, and `visualize/`.
- [ ] All `src/analysis/` entries are now cleared from the legacy manifest.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
