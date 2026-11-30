# FNA-16 — Refactor Angular syntax, lifecycle, DI, and reactivity rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Built-in Rules](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-15` |

## Context & Goal

Apply `anatomy-of-a-good-function` and `rule-authoring-guidelines` to Angular syntax, lifecycle, dependency-injection, and signal/reactivity rules.

## Primary Hotspots

- `src/rules/angular/reactivity/signal-prefer-computed-over-sync-effect/rule.ts` — `classifyCall` (59L)
- All other flagged functions under `src/rules/angular/` for syntax, lifecycle, DI, and reactivity domains.

## Scope & Tasks

- [ ] Keep every rule's `create(context)` concise and readable as a linear pipeline; extract pure domain predicates (5–25 lines, ≤2 nesting).
- [ ] Promote any inspection primitive duplicated across 2–3+ rules into `src/rules/inspection/`.
- [ ] Verify hot-path compliance (module-scoped constants, no per-node `Object.keys`/`JSON.stringify`, no module-level mutable state).
- [ ] Remove covered rule entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- 1:1 diagnostic count, span, severity, message, and fingerprint parity on all golden snapshots and rule unit tests.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for covered Angular rule domains.
- [ ] All rule unit tests and golden parity suites pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
