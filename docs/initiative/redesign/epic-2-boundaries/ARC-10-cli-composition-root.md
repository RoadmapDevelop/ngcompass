# ARC-10 — Build explicit CLI composition root (createNgCompass)

| Field | Value |
| --- | --- |
| **Epic** | [Epic 2 — Dependency Direction & First-Party Angular Adapter](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P0 |
| **Status** | Todo |
| **Dependencies** | `ARC-06`, `ARC-08`, `ARC-09` |

## Context & Goal

Currently `packages/cli` triggers implicit initialization (`registerAllBuiltinRules()`) and relies on globals inside `rules` and `engine`. Per `GUIDELINES.md` §5, dependencies must be constructed in a small, explicit composition root.

## Scope & Tasks

- [ ] Create `createNgCompass({ frameworks, registry, reporters, cache, ... })` application factory.
- [ ] Wire `packages/cli` commands (`analyze`, `rules`, `baseline`, `circular`, `complexity`, `graph`, `visualize`, `config`, `cache`, `init`) through the explicit composition root.
- [ ] Register `[angularAdapter]` and built-in reporters exclusively at the composition root.

## Functional Parity Requirements

> Existing ngcompass functionality must remain identical after this ticket.

- All 10 CLI commands behave identically (arguments, help output, exit codes, stdout/stderr, baseline behavior).

## Guidelines Compliance (`GUIDELINES.md`)

- Composition root is the only layer allowed to wire concrete implementations (`GUIDELINES.md` §5).
- Keep CLI command files clean and ≤300 lines where touched.

## Acceptance Criteria (Definition of Done)

- [ ] Application can be instantiated programmatically in tests with custom adapters, rules, and reporters without touching CLI code.
- [ ] All CLI contract tests in `ARC-01` pass.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
- [ ] PR checklist in [GUIDELINES.md](../../../../GUIDELINES.md#14-pull-request-checklist) satisfied.

