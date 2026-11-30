# FNA-01 — AST function-anatomy audit script and baseline report

| Field | Value |
| --- | --- |
| **Epic** | [Epic 0 — Automated Audit, Ratchet & Exception Policy](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | None |

## Context & Goal

Before refactoring 1,663 functions across 531 files, we need an objective, repeatable measurement tool using the repository's existing TypeScript compiler API (`typescript`)—with zero new npm dependencies.

## Scope & Tasks

- [ ] Create `scripts/check-function-anatomy.mjs` (or `.ts`) that scans `src/**/*.ts` (excluding `tests/`, `dist/`, fixtures, generated files).
- [ ] Measure per block-bodied function/method/arrow-function:
  - Physical line count (review target: ≤30, gate: ≤40).
  - Parameter count (gate: ≤3).
  - Maximum control-flow nesting depth (`if`/`for`/`while`/`switch`/`try`, excluding nested function boundaries; gate: ≤2).
  - Cyclomatic complexity (target: ≤5, gate: ≤10).
  - Explicit return type annotation on exported functions (`GUIDELINES.md` §6).
- [ ] Support `--json` and human-readable summary table modes (grouped by top-level `src/` module).
- [ ] Add `pnpm check:anatomy` script in `package.json`.

## Functional Parity Requirements

- Zero runtime changes to `ngcompass` CLI or library exports.

## Guidelines Compliance

- Follow [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) and [GUIDELINES.md](../../../../GUIDELINES.md) §3.2, §12.
- Reuse existing `typescript` dependency; do not add new packages.

## Acceptance Criteria (Definition of Done)

- [ ] `pnpm check:anatomy` runs deterministically in <5 seconds across all of `src/`.
- [ ] Output accurately reproduces the module-level counts in [audit.md](../audit.md).
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
