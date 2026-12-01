# FNA-21 — Refactor `src/cli/` command registration and action handlers

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Reporters & CLI](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-12`, `FNA-14` |

## Context & Goal

`src/cli/commands/` currently packs 78–195 line inline `.action(async (options) => { ... })` closures directly inside 103–241 line `register*Command` functions. Separating option definition from named action handlers makes every CLI command immediately scannable and independently testable.

## Primary Hotspots

- `src/cli/commands/analyze.ts` — `registerAnalyzeCommand` (241L), inline action handler (195L)
- `src/cli/commands/circular.ts` — `registerCircularCommand` (125L), inline action handler (105L)
- `src/cli/commands/graph.ts` — `registerGraphCommand` (109L), inline action handler (89L)
- `src/cli/commands/complexity.ts` — `registerComplexityCommand` (103L), inline action handler (78L)
- Any remaining flagged functions across `src/cli/`.

## Scope & Tasks

- [ ] Extract every inline `.action(...)` closure into a named handler function (`executeAnalyzeCommand`, `executeCircularCommand`, etc.) with small helpers for option normalization, output formatting, and exit-code mapping.
- [ ] Keep `register*Command` focused strictly on declarative CLI flag/option registration (splitting option groups into clean helpers where helpful).
- [ ] Ensure business logic stays in `src/application/`, keeping `src/cli/` as a thin boundary adapter.
- [ ] Remove all `src/cli/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- All 10 CLI commands, flags, help output, exit codes, and `stdout`/`stderr` separation remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero `src/cli/` entries remain in the legacy exception manifest.
- [ ] All CLI contract and golden characterization tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
