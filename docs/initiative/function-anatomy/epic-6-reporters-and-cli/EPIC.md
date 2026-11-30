# Epic 6 — Reporters & CLI (`reporters`, `cli`)

- **Phase:** Phase 6
- **Status:** Open
- **Estimated Effort:** 2–3 dev-days
- **Parent Initiative:** [NgCompass Function Anatomy Initiative](../README.md)
- **Standards:** [docs/guides/anatomy-of-a-good-function.md](../../../guides/anatomy-of-a-good-function.md) · [GUIDELINES.md](../../../../GUIDELINES.md)

## Objective

Refactor the presentation and CLI boundary (`src/reporters/`: 39 files, 194 functions, 18 >30L, 14 >40L, max 238L; `src/cli/`: 14 files, 69 functions, 22 >30L, 12 >40L, max 241L) so reporters separate pure view-model preparation from rendering and CLI commands stay thin option-registration + delegation shells.

## Functional Parity Gate

> All 10 CLI commands, flags, exit codes, `stdout`/`stderr` separation, and Console/JSON/SARIF/HTML/diagram golden outputs remain 100% identical.

## Exit Criterion

Zero legacy debt entries remain in `tests/architecture/function-anatomy-exceptions.json` for `src/reporters/` and `src/cli/` (except any explicitly justified, reviewed permanent template exceptions).

## Tickets (3)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`FNA-19`](./FNA-19-console-and-html-reporters.md) | Refactor `src/reporters/console/`, `formatting/`, and `html/` | `M` | P1 | `FNA-02` | Open |
| [`FNA-20`](./FNA-20-json-sarif-and-diagram-reporters.md) | Refactor `src/reporters/reporters/` and `models/` | `S` | P1 | `FNA-02` | Open |
| [`FNA-21`](./FNA-21-cli-commands-and-option-wiring.md) | Refactor `src/cli/` command registration and action handlers | `M` | P1 | `FNA-12`, `FNA-14` | Open |

## Epic Verification Checklist

- [ ] All 3 child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] All `src/reporters/` and `src/cli/` entries removed from legacy manifest (or documented as permanent template exceptions).
- [ ] All CLI, Console, JSON, SARIF, and HTML contract tests pass with zero diff.
- [ ] Epic Exit Criterion verified.
