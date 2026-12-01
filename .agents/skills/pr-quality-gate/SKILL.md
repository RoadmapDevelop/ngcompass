---
name: pr-quality-gate
description: >-
  Performs a structured pre-commit and pre-PR self-audit against GUIDELINES.md
  section 14, repository coding standards, file-size limits, boundary rules,
  compatibility contracts, and commit conventions. Use before committing or
  completing any ticket or pull request.
---

# PR Quality Gate

Run this checklist before creating a commit or declaring a ticket or PR complete.

## 1. Automated Verification Commands

Run all required checks and confirm every command exits `0`:

```bash
pnpm build
pnpm typecheck
pnpm test
pnpm check:anatomy
pnpm validate:packages
```

For release-sensitive, CLI, or packaging changes, also run:

```bash
pnpm prerelease:check
```

## 2. Diff & File-Size Audit

Inspect `git status` and `git diff --stat`:

- **Focused diff:** Only files related to the single ticket/concern are modified. No stray generated files, debug logs, or unrelated formatting churn.
- **Folder structure & boundaries (`tests/architecture/boundary-matrix.ts`, `GUIDELINES.md §4–§5`):** Confirm every new/moved file sits in its canonical target folder, new tests/fixtures live under `tests/` (never inside production `src/`), cross-module imports target public `index.ts` entry points only, and all imports obey the Allowed Dependency Matrix.
- **≤300 physical lines gate (`GUIDELINES.md` §3.1):** Verify line counts of every new or modified handwritten production `.ts` file. If any file exceeds 300 lines, decompose it or document an explicit reviewer-approved exception rationale.
- **No grab-bag modules:** No newly added `utils.ts`, `helpers.ts`, `common.ts`, or `manager.ts` catch-alls.

## 3. TypeScript & Domain Hygiene (`GUIDELINES.md` §6, §9)

Scan changed production `.ts` files for:

- Zero `any` usages and no unjustified `as` casts or `!` non-null assertions.
- Explicit return types on all exported functions and public contracts.
- ESM relative imports in `.ts` source files include `.js` extensions.
- `readonly` applied to immutable fields/arrays; typed `Result<T>` / discriminated unions used for expected domain failures instead of throwing for control flow.
- No silently swallowed errors and no blanket eslint/ts/coverage suppressions.
- No `process.exit` outside CLI command-layer code; no `console.*` or direct `node:fs` inside `core`, `rules`, `analysis` domain logic, or `reporters`.

## 4. Compatibility, Cache & Performance Audit (`GUIDELINES.md` §8, §11)

- **CLI / Schema / Rule parity:** Golden characterization suite passes with zero unexpected diagnostic, JSON, SARIF, HTML, or exit-code diffs.
- **Cache schema version bump:** If `RuleResult`, planner task shape, task ID inputs, or serialized cache payloads changed, verify the corresponding cache/plan schema version was bumped and cache invalidation tests cover it.
- **Baseline invariant:** `applyBaseline` remains strictly post-cache.
- **Hot-path benchmarks:** If parser, traversal, caching, planner, worker, or engine code changed, confirm before/after benchmark evidence (`pnpm benchmark:compare`) and diagnostic parity are recorded.

## 5. Documentation & Commit Message

- Update relevant docs if observable behavior or architecture changed.
- Format commit messages using Conventional Commits matching repository history (`feat(...)`, `fix(...)`, `refactor(...)`, `test(...)`, `docs(...)`, `chore(...)`), lowercase imperative subject, no trailing period.
