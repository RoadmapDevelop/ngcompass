# FNA-17 — Refactor Angular template, style, and SSR rules

| Field | Value |
| --- | --- |
| **Epic** | [Epic 5 — Built-in Rules](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Done |
| **Dependencies** | `FNA-15` |

## Context & Goal

Template, style, and SSR rules contain some of the deepest AST nesting in `src/rules/` (up to nest=5 in `no-document-access`).

## Primary Hotspots

- `src/rules/angular/ssr/no-document-access/rule.ts` — `onNode` (70L, nest=5), `collectBrowserGuardVars` (39L, nest=5)
- `src/rules/angular/template/template-no-async-pipe-duplication/rule.ts` — `stringifyExpr` (72L)
- All other flagged functions under `src/rules/angular/template/`, `style/`, and `ssr/`.

## Scope & Tasks

- [ ] Flatten `no-document-access/rule.ts` (`onNode` and `collectBrowserGuardVars`) into pure, guard-claused domain predicates while keeping its two-stage Oxc → `isDomLibSymbol` structure intact.
- [ ] Decompose `stringifyExpr` in `template-no-async-pipe-duplication/rule.ts` by expression node kind.
- [ ] Refactor all remaining flagged functions in template, style, and SSR rule domains.
- [ ] Remove covered entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- 1:1 golden diagnostic parity across inline templates, external `templateUrl`, modern `@if`/`@for`, legacy `*ngIf`/`*ngFor`, and SSR fixtures.

## Acceptance Criteria (Definition of Done)

- [ ] Zero legacy manifest entries remain for template, style, and SSR rule domains.
- [ ] All rule unit tests and golden parity suites pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
