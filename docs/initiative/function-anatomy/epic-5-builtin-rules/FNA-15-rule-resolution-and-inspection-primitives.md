# FNA-15 — Refactor `src/rules/resolution/`, `registry/`, `presets/`, and `inspection/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Built-in Rules](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-02` |

## Context & Goal

Refactoring rule resolution and shared inspection primitives first prevents duplicate helper extraction across individual rules in `FNA-16`–`FNA-18`.

## Primary Hotspots

- `src/rules/resolution/resolver.ts` — `resolveRules` (114L, nest=3)
- `src/rules/resolution/loader.ts` — `resolveExtendsChain` (40L, 4 params, nest=3)
- `src/rules/inspection/rxjs-patterns.ts` — `collectAllRxjsAliases` (42L, nest=5), `collectRxjsAliases` (33L, nest=4)

## Scope & Tasks

- [ ] Decompose `resolveRules` into clear, single-responsibility steps (preset expansion, override merge, version gating, deterministic sorting).
- [ ] Flatten `resolveExtendsChain` and replace its 4-parameter signature with a cohesive resolution context object.
- [ ] Flatten `collectAllRxjsAliases` and `collectRxjsAliases` in `src/rules/inspection/` using guard clauses and pure AST helpers.
- [ ] Remove `resolution/`, `registry/`, `presets/`, `models/`, and `inspection/` entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Rule resolution order, preset inheritance, severity overrides, and RxJS alias detection remain 100% identical.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for `resolution/`, `registry/`, `presets/`, `models/`, and `inspection/`.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
