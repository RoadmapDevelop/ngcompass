# ARC-03 — Automated dependency-cycle, forbidden-import, and 300-line CI checks

| Field | Value |
| --- | --- |
| **Epic** | [Epic 0 — Characterization, Parity & Safety Net](./EPIC.md) |
| **Size** | `S` |
| **Priority** | P0 |
| **Status** | Done |
| **Dependencies** | None |

## Context & Goal

Our repository audit identified 10 legacy source files over 300 lines and several cross-layer violations (`rules` importing `planner`/`fs`, `reporters` importing `fs`/`cache`, `engine` dynamically resolving `@ngcompass/rules`). Per `GUIDELINES.md` §12, we must block *new* violations immediately while tracking existing ones in a shrinking manifest.

## Scope & Tasks

- [x] Add an automated structure check scanning handwritten `.ts` source files (excluding `tests/`, `dist/`, `node_modules/`, fixtures, generated files) against the 300-physical-line review gate and blocking new grab-bag modules (`utils.ts`, `helpers.ts`, `common.ts`, `manager.ts`).
- [x] Seed a reviewed legacy exception manifest containing only the currently oversized files so no new >300-line files can be introduced and existing ones cannot grow.
- [x] Add architecture tests under `tests/architecture/` enforcing the Allowed Dependency Matrix in [folder-structure.md](../folder-structure.md) (checking for circular dependencies, forbidden cross-module imports, and `src/` vs `tests/` separation, with an explicit shrinking allowlist for existing violations to be cleared in Epics 2–5).
- [x] Wire checks into `pnpm test` / CI.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- Zero runtime or user-facing behavior changes; pure CI verification.

## Guidelines Compliance (`GUIDELINES.md`)

- Directly implements `GUIDELINES.md` §3.1 and §12 ("Suggested automated structure policy").
- Use existing repository tooling (Node/TypeScript/Vitest) without unnecessary new dependencies.

## Acceptance Criteria (Definition of Done)

- [x] CI fails immediately if any new handwritten production file exceeds 300 lines or if a new forbidden cross-layer import or dependency cycle is introduced.
- [x] All legacy exceptions and current known boundary leaks are explicitly listed in the manifest (`tests/architecture/legacy-exceptions.json`) with target epic/ticket references.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [x] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

