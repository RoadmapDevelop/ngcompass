---
name: boundary-and-di-refactoring
description: >-
  Enforces NgCompass's modular-monolith boundaries, dependency inversion,
  framework-neutral analysis isolation, explicit dependency injection,
  orchestrator decomposition, and 300-line file-size limits. Use whenever
  refactoring modules, adding ports/adapters, or decomposing oversized files.
---

# Boundary & Dependency-Injection Refactoring

Playbook for preserving and evolving NgCompass's single-package modular monolith (`src/<module>/`) with strict one-way dependencies, explicit DI, and small cohesive files.

## 1. Module Dependency Rules

Follow the Allowed Dependency Matrix in `tests/architecture/boundary-matrix.ts` and the structural rules in `tests/architecture/structure-rules.spec.ts` and `GUIDELINES.md §3.1, §4–§5`.

Allowed direction (strictly one-way, zero cycles):

```text
core               -> (none)
languages          -> core
frameworks/angular -> core, languages
analysis           -> core, languages
rules              -> core, languages, frameworks/angular
infrastructure     -> core, analysis
reporters          -> core
integrations       -> core
application        -> core, analysis, languages, frameworks/angular, rules, infrastructure, reporters, integrations
cli                -> application, core, reporters, infrastructure
testing            -> core, analysis, languages, frameworks/angular, application
root (src/*.ts)    -> core, analysis, languages, frameworks/angular, rules, infrastructure, reporters, integrations, application, cli, testing
```

Forbidden imports and invariants (enforced by `tests/architecture/dependency-rules.spec.ts` and `tests/architecture/fake-framework-kernel.spec.ts`):

- `src/core/` importing any other NgCompass module, `node:fs`, or `@angular/*`.
- `src/analysis/` importing `src/rules/`, `src/frameworks/angular/`, `node:fs`, or any `@angular/*` package — `analysis` must remain framework-neutral (verified by `tests/architecture/fake-framework-kernel.spec.ts`).
- `src/rules/` importing `src/analysis/`, `src/application/`, `src/cli/`, or performing direct `node:fs` / `console.*` / process-global I/O.
- `src/reporters/` or `src/integrations/` reading the filesystem directly or importing `src/analysis/` or `src/infrastructure/` internals.
- Cross-module deep imports (reaching into another module's internal files instead of its public `index.ts` entry point).
- Legacy `@ngcompass/*` specifiers or module-level mutable singletons (e.g., `getGlobalRegistry`, `configureRuleExecutor`).

## 2. Dependency Injection & Safe Refactoring Pattern

1. **Define or extend the port contract in `src/core/` (or `src/analysis/` for analysis-layer ports) first** so callers depend on abstractions rather than concrete adapters.
2. **Wire concrete implementations in the composition root** (`src/application/` / `src/cli/`) via constructor or factory injection — never via module-level mutable globals.
3. **Preserve backward compatibility** for public entrypoints (`src/index.ts`, `src/node.ts`, `src/rules.ts`, `src/reporters.ts`, `src/testing.ts`) and all 10 CLI commands while refactoring internals.
4. **Prove isolation with targeted tests:**
   - Framework neutrality: `tests/architecture/fake-framework-kernel.spec.ts` exercises detection → planning → execution → normalized diagnostics with a fake `FrameworkAdapter` and zero Angular or built-in-rule imports.
   - Concurrency isolation: in-process concurrent analyses with different rule sets or configs must not leak state across runs.
   - Artifact & cache discipline: each file/project artifact is computed at most once per run, and cache keys/schemas invalidate deterministically on contract changes.

## 3. Decomposing Oversized Files (>300 Physical Lines)

Enforced by `tests/architecture/structure-rules.spec.ts` and `GUIDELINES.md §3.1`:

- Every handwritten production `.ts` file under `src/` must stay ≤300 physical lines.
- Extract **cohesive domain responsibilities** (e.g., `worker-pool.ts`, `timeout-policy.ts`, `retry-policy.ts`, `diagnostic-aggregator.ts`), never arbitrary line chunks.
- Never introduce grab-bag filenames (`utils.ts`, `helpers.ts`, `common.ts`, `manager.ts`).
- Keep tests and fixtures strictly under `tests/`, never inside `src/`.
- Prefer single-word domain directory names where clear; create a subfolder only when ≥2 files share that responsibility.
- Keep each module's `index.ts` curated as its explicit public surface; avoid leaking private internals through barrels.
- Keep routine functions ~5–25 lines with guard clauses and shallow nesting (≤2 levels where practical).

## 4. Verification

After every boundary or structural refactor:

```bash
pnpm build
pnpm typecheck
pnpm test
pnpm check:anatomy
pnpm validate:packages
```

Verify that:
- `tests/architecture/dependency-rules.spec.ts`, `tests/architecture/structure-rules.spec.ts`, and `tests/architecture/fake-framework-kernel.spec.ts` all pass with zero violations.
- Every newly created or modified production `.ts` file is ≤300 physical lines.
- Golden parity tests pass with zero unintended diffs.
