# FNA-14 — Refactor `composition/`, `workers/`, and remaining use cases

| Field | Value |
| --- | --- |
| **Epic** | [Epic 4 — Application Layer](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-02` |

## Context & Goal

Complete the application layer by cleaning up the composition root (`src/application/composition/`), worker bootstrap (`src/application/workers/`), and secondary use cases (`circular`, `complexity`, `graph`, `visualize`, `config`).

## Scope & Tasks

- [ ] Audit and refactor all remaining flagged functions in `src/application/composition/`, `workers/`, and secondary `use-cases/`.
- [ ] Ensure the composition root cleanly wires ports/adapters without embedding business logic.
- [ ] Remove all remaining `src/application/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- All 10 CLI commands and worker bootstrap paths behave identically.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/application/` entries remain in the legacy exception manifest.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
