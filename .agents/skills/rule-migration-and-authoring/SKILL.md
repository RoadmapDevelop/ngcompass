---
name: rule-migration-and-authoring
description: >-
  Standardizes migrating the 48 built-in rules to self-contained RuleDefinition
  modules and authoring new rules with typed capabilities, fixtures, and
  hot-path discipline. Use during Epic 6 (ARC-26 through ARC-30) and
  docs/initiative/rule-expansion.md work.
---

# Rule Migration & Authoring

Playbook for migrating existing rules off legacy factories / `register-all.ts` and authoring new rules cleanly.

## 1. Vertical Slice First

Before batch-migrating a category (syntax TS, testing, template, style, type-aware, project-level), migrate **one representative rule** end-to-end and prove golden parity before repeating the pattern across the group.

## 2. Rule Ownership & Layout

Choose placement strictly by semantic ownership:

- `rules/shared/<domain>/` — genuinely framework-independent JS/TS rules with identical semantics, fixes, and false-positive behavior.
- `rules/angular/<domain>/` — Angular decorators, templates, signals, lifecycle, DI, SSR, RxJS-in-Angular, or sanitizer rules.

Follow the canonical rule layout in `docs/initiative/redesign/folder-structure.md` (≤300 physical lines per production file, strict `src/` vs `tests/` separation):

```text
# Production rule module (under packages/rules/src/ in Epic 6 -> src/rules/ in Epic 7)
<shared|angular>/<domain>/<rule-id>/
├── index.ts         # Public export of the RuleDefinition
├── rule.ts          # Self-contained RuleDefinition (meta, requirements, create)
└── options.ts       # Optional, when rule has non-trivial options/schema

# Tests and fixtures (strictly under top-level tests/)
tests/unit/rules/<shared|angular>/<domain>/<rule-id>.spec.ts
tests/fixtures/rules/<shared|angular>/<domain>/<rule-id>/
├── valid/
└── invalid/
```

## 3. Contract & Capability Discipline

1. **Preserve compatibility:** Keep the exact existing `id`, `defaultSeverity`, preset membership, Angular version gating (`minAngularVersion`), options schema compatibility, diagnostic message/location semantics, and deterministic fingerprint.
2. **Declare minimal capabilities:** Request only the narrowest `CapabilityToken`s actually needed (e.g., `typescriptAst` instead of `angularTypeChecker`). Mark non-essential capabilities `{ capability, optional: true }`.
3. **Pure & deterministic:** Rules must never read the filesystem, inspect environment variables, write to `console`, use global mutable state, or trigger their own file parsing.
4. **No manual central registration:** Export rules through domain index catalogs so `register-all.ts` and `recommendations.ts` can be eliminated cleanly in `ARC-30`.

## 4. Hot-Path Performance Rules

Built-in rules run as passive single-pass observers across large Angular repos. Inside visitor callbacks:

- Hoist regexes, `Set`s, and constant lookups to module scope.
- Prefer `Map` / `Set` over repeated linear scans; use classical `for` loops in hot loops.
- Avoid `Object.keys`, `Object.values`, `Object.entries`, `JSON.parse`, and `JSON.stringify` in per-node callbacks.
- Avoid unnecessary allocations and deep AST cloning.
- Make any local caches bounded with eviction.

## 5. Testing & Parity Verification

Every migrated or new rule must include:

- Positive (valid) cases, negative (invalid) cases, and edge cases (including relevant Angular syntax variants such as standalone vs NgModule, `@if`/`@for` vs `*ngIf`/`*ngFor`, signals).
- Tests exercising the rule through the public rule contract with real contexts (avoid mocking NgCompass-owned core types).
- Verification via focused test + full golden parity suite:
  ```bash
  pnpm --filter @ngcompass/rules vitest run
  pnpm test
  ```
- Confirm 1:1 diagnostic count, location, severity, and fingerprint parity against `ARC-01` golden snapshots before removing legacy shims.
