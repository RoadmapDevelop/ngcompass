---
name: rule-migration-and-authoring
description: >-
  Standardizes authoring and maintaining self-contained RuleDefinition modules
  under src/rules/{angular,shared}/<domain>/<rule-id>/ with typed capabilities,
  fixtures, domain catalog registration, and hot-path discipline. Use when
  adding or updating rules (including docs/initiative/rule-expansion.md work).
---

# Rule Authoring & Maintenance

Playbook for authoring and maintaining self-contained `RuleDefinition` modules under `src/rules/` and registering them cleanly in domain catalogs.

## 1. Rule Ownership & Layout

Choose placement strictly by semantic ownership:

- `src/rules/shared/<domain>/<rule-id>/` — genuinely framework-independent JS/TS rules with identical semantics, fixes, and false-positive behavior.
- `src/rules/angular/<domain>/<rule-id>/` — Angular decorators, templates, signals, lifecycle, DI, SSR, RxJS-in-Angular, or sanitizer rules.

Follow the canonical rule layout in `docs/architecture.md` and `GUIDELINES.md §7–§8` (≤300 physical lines per production file, strict `src/` vs `tests/` separation):

```text
# Production rule module
src/rules/<shared|angular>/<domain>/<rule-id>/
├── index.ts         # Public export of the RuleDefinition
├── rule.ts          # Self-contained RuleDefinition (meta, requirements, create)
└── options.ts       # Optional, when rule has non-trivial options/schema

# Tests and fixtures (strictly under top-level tests/)
tests/unit/rules/<shared|angular>/<domain>/<rule-id>.spec.ts
tests/fixtures/rules/<shared|angular>/<domain>/<rule-id>/
├── valid/
└── invalid/
```

## 2. Catalog Registration

Export each new rule from its domain catalog `index.ts` (e.g., `src/rules/angular/<domain>/index.ts` or `src/rules/shared/index.ts`) and ensure it is wired into `src/rules/catalog.ts` (`builtinRules`). Recommendations and code examples are derived automatically from `rule.meta` in `src/rules/catalog.ts` — do not maintain separate parallel lookup tables.

## 3. Contract & Capability Discipline

1. **Preserve compatibility:** For existing rules, keep the exact `id`, `defaultSeverity`, preset membership, Angular version gating (`minAngularVersion`), options schema compatibility, diagnostic message/location semantics, and deterministic fingerprint.
2. **Declare minimal capabilities:** Request only the narrowest `CapabilityToken`s actually needed:
   - Core tokens (`src/core/index.ts`): `SOURCE_TEXT_CAPABILITY`, `TYPESCRIPT_AST_CAPABILITY`, `STYLE_AST_CAPABILITY`.
   - Angular tokens (`src/frameworks/angular/index.ts`): `ANGULAR_TEMPLATE_AST_CAPABILITY`, `ANGULAR_TYPE_CHECKER_CAPABILITY`, `ANGULAR_PROJECT_CAPABILITY`, `ANGULAR_COMPONENT_GRAPH_CAPABILITY`.
   - Prefer `TYPESCRIPT_AST_CAPABILITY` over `ANGULAR_TYPE_CHECKER_CAPABILITY` whenever syntax-level analysis suffices, and mark non-essential capabilities `{ capability, optional: true }`.
3. **Pure & deterministic:** Rules must never read the filesystem, inspect environment variables, write to `console`, use global mutable state, or trigger their own file parsing.

## 4. Hot-Path Performance Rules

Built-in rules run as passive single-pass observers across large Angular repos. Inside visitor callbacks:

- Hoist regexes, `Set`s, and constant lookups to module scope.
- Prefer `Map` / `Set` over repeated linear scans; use classical `for` loops in hot loops.
- Avoid `Object.keys`, `Object.values`, `Object.entries`, `JSON.parse`, and `JSON.stringify` in per-node callbacks.
- Avoid unnecessary allocations and deep AST cloning.
- Make any local caches bounded with eviction.

## 5. Testing & Parity Verification

Every new or updated rule must include:

- Positive (valid) cases, negative (invalid) cases, and edge cases (including relevant Angular syntax variants such as standalone vs NgModule, `@if`/`@for` vs `*ngIf`/`*ngFor`, signals).
- Tests exercising the rule through the public rule contract with real contexts (avoid mocking NgCompass-owned core types).
- Verification via focused unit test + full test suite:
  ```bash
  pnpm vitest run tests/unit/rules/<path>
  pnpm test
  ```
- For existing rule edits, confirm 1:1 diagnostic count, location, severity, and fingerprint parity against golden characterization snapshots.
