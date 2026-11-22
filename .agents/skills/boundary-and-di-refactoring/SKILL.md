---
name: boundary-and-di-refactoring
description: >-
  Enforces NgCompass's target modular-monolith boundaries, dependency inversion,
  framework adapter extraction, global-state removal, orchestrator decomposition,
  and 300-line file-size splits. Use during Epics 1-5 and Epic 7 (ARC-04 through
  ARC-25, ARC-31 through ARC-34).
---

# Boundary & Dependency-Injection Refactoring

Playbook for moving NgCompass from coupled packages and globals to a clean modular monolith without breaking runtime behavior.

## 1. Target Dependency Rules

Follow the canonical directory layout and Allowed Dependency Matrix in `docs/initiative/redesign/folder-structure.md`.

Allowed direction (strictly one-way, zero cycles):

```text
cli (entrypoints)
  -> application (use cases, config, baseline, composition root, node api)
  -> analysis (coordinator, planner, strategies, policies, artifacts, execution, workspace, aggregation)
  -> core (diagnostics, rule contracts, capability tokens, framework contracts, ports, errors)

languages -> core
frameworks/angular -> core, languages
rules/{shared,angular} -> core, languages, frameworks/angular
infrastructure -> core, analysis (port contracts only)
reporters -> core result contracts only
integrations -> core
```

Forbidden imports (must never be introduced):

- `core` importing any other NgCompass module, infrastructure, or framework.
- `analysis` / `engine` importing built-in rules (`@ngcompass/rules`) or any `@angular/*` / framework-specific module (including dynamic path resolution of worker files inside `rules`).
- `rules` importing `planner`, `cli`, or performing direct `node:fs` / `console` / process-global I/O.
- `reporters` reading the filesystem directly or importing `@ngcompass/cache` or analysis internals.
- Cross-module deep imports (reaching into another module's `src/`, `dist/`, or private folders instead of its public entry point).

## 2. Safe Incremental Migration Pattern

1. **Introduce the new contract or port first** alongside existing code.
2. **Bridge with a thin compatibility adapter/shim** so existing callers and all 10 CLI commands remain green.
3. **Wire dependencies in the composition root** (`cli` / application factory) via constructor or factory injection instead of globals (`getGlobalRegistry`, `configureRuleExecutor`, module-level mutable singletons).
4. **Prove isolation with targeted tests:**
   - Epic 2: fake `FrameworkAdapter` test exercising detection → planning → execution → normalized diagnostics with zero Angular/built-in-rule imports.
   - Epic 3: concurrent in-process test running two independent analyses with different rule sets/configs without state leakage.
   - Epic 5: artifact deduplication (each file/project artifact computed at most once per run) and cache-invalidation mutation tests.
5. **Remove legacy shims only after all callers are migrated** and golden parity passes.

## 3. Decomposing Oversized Files (>300 Physical Lines)

When splitting any file from `docs/initiative/redesign/audit.md` §4 (or preventing a new violation):

- Extract **cohesive domain responsibilities** (e.g., `worker-pool.ts`, `timeout-policy.ts`, `retry-policy.ts`, `diagnostic-aggregator.ts`), never arbitrary line chunks.
- Avoid creating vague grab-bags (`utils.ts`, `helpers.ts`, `common.ts`, `manager.ts`, `types.ts` catch-alls).
- Prefer single-word domain directory names where clear; create a capability folder only when ≥2 files share that responsibility.
- Keep `src/index.ts` curated as the explicit public surface; avoid leaking private internals through barrels.
- Keep routine functions ~5–25 lines with guard clauses and shallow nesting (≤2 levels where practical).

## 4. Verification

After every boundary refactor:

```bash
pnpm build
pnpm typecheck
pnpm test
pnpm validate:packages
```

Verify that:
- Zero new circular dependencies or forbidden cross-module imports exist.
- Every newly created or modified production `.ts` file is ≤300 physical lines (and check off shrunk files in the legacy oversized manifest once `ARC-03` lands).
- Golden parity tests pass with zero unintended diffs.
