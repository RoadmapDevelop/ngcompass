# FNA-20 — Refactor `src/reporters/reporters/` and `models/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Reporters & CLI](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-02` |

## Context & Goal

Complete `src/reporters/` by refactoring any remaining flagged functions in JSON, SARIF, rules, baseline, cache, config, and diagram reporters.

## Scope & Tasks

- [ ] Audit and refactor all remaining flagged functions under `src/reporters/reporters/` and `src/reporters/models/`.
- [ ] Keep pure serialization/mapping functions distinct from output-writing commands.
- [ ] Remove all remaining `src/reporters/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- JSON, SARIF, and diagram schemas and deterministic field ordering remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/reporters/` legacy debt entries remain in the exception manifest.
- [ ] JSON/SARIF golden contract tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
